/*
 * Çalışma alanı belge dizini — projelerin adı, dossier bilgileri, notları ve raporları parçalara
 * bölünür; anahtar sözcük araması (BM25, Türkçe uyumlu) her zaman, anlamsal arama (metin gömme)
 * arama modeli kuruluysa yapılır, iki sıralama karşılıklı sıra füzyonuyla birleştirilir.
 * Tamamen yereldir; önbellek çalışma alanının .molview-data klasöründe tutulur.
 */
'use strict';
const fsp = require('node:fs/promises');
const path = require('node:path');

const CHUNK = 800;
const OVERLAP = 150;
const K1 = 1.2;
const B = 0.75;
const RRF = 60;
const CACHE_VERSION = 1;
const QUERY_PREFIX = 'Instruct: Given a search query, retrieve relevant passages from chemical project documents\nQuery: ';

const FOLD = { ç: 'c', ğ: 'g', ı: 'i', i̇: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
const STOP = new Set(['ve', 'ile', 'bir', 'bu', 'su', 'da', 'de', 'icin', 'olan', 'olarak', 'gibi', 'ki', 'mi', 'mu',
  'ne', 'veya', 'ya', 'en', 'cok', 'daha', 'her', 'the', 'and', 'of', 'to', 'in', 'is', 'for', 'on', 'a', 'an']);

// Türkçe büyük/küçük harf + aksan katlama
function fold(s) {
  return String(s || '').toLocaleLowerCase('tr').replace(/[çğıöşüâîû]|i̇/g, (c) => FOLD[c] || c);
}

// Sözcüklere ayır; Türkçe eklemeli yapı için ilk 5 harf kökü (F5) — basit ve etkili.
// CAS numaraları (58-08-2) bütün olarak da eklenir.
function tokenize(s) {
  const f = fold(s);
  const out = [];
  for (const cas of f.match(/\b\d{2,7}-\d{2}-\d\b/g) || []) out.push(cas);
  for (const w of f.match(/[a-z0-9]+/g) || []) {
    if (w.length < 2 || STOP.has(w)) continue;
    out.push(/^\d+$/.test(w) ? w : w.slice(0, 5));
  }
  return out;
}

// HTML → düz metin; başlıklar bölüm adı olarak ayrılır
function htmlSections(html) {
  const s = String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<img\b[^>]*>/gi, ' ')
    .replace(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi, (_m, t) => `\n\u0001${t.replace(/<[^>]*>/g, '')}\u0002\n`)
    .replace(/<\/(p|div|li|tr|h[4-6]|table|ul|ol|blockquote)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' · ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const sections = [];
  let cur = { title: '', text: '' };
  for (const part of s.split(/(\u0001[^\u0002]*\u0002)/)) {
    const h = part.match(/^\u0001([^\u0002]*)\u0002$/);
    if (h) {
      if (cur.text.trim()) sections.push(cur);
      cur = { title: h[1].replace(/\s+/g, ' ').trim(), text: '' };
    } else cur.text += part;
  }
  if (cur.text.trim()) sections.push(cur);
  return sections.map((x) => ({ title: x.title, text: x.text.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim() }));
}

// Uzun metni örtüşen parçalara böl (cümle/satır sınırında kesmeye çalışır)
function splitText(text) {
  const t = String(text || '').trim();
  if (t.length <= CHUNK) return t ? [t] : [];
  const out = [];
  let i = 0;
  while (i < t.length) {
    let end = Math.min(t.length, i + CHUNK);
    if (end < t.length) {
      const win = t.slice(i + CHUNK * 0.6, end);
      const cut = Math.max(win.lastIndexOf('\n'), win.lastIndexOf('. '));
      if (cut > 0) end = i + Math.floor(CHUNK * 0.6) + cut + 1;
    }
    out.push(t.slice(i, end).trim());
    if (end >= t.length) break;
    i = Math.max(end - OVERLAP, i + 1);
  }
  return out.filter(Boolean);
}

// Proje JSON'undan aranabilir parçalar: [{section, text}]
function projectChunks(json) {
  const chunks = [];
  const meta = json.meta && typeof json.meta === 'object' ? json.meta : {};
  const head = [
    json.name && `Proje: ${json.name}`,
    json.docNo && `Belge no: ${json.docNo}`,
    ...Object.entries(meta).filter(([, v]) => typeof v === 'string' && v.trim()).map(([k, v]) => `${k}: ${v}`),
    json.primary && json.primary.entry && json.primary.entry.name && `Molekül: ${json.primary.entry.name}`,
    ...(Array.isArray(json.overlays) ? json.overlays.map((o) => o && o.entry && o.entry.name).filter(Boolean).map((n) => `Ek molekül: ${n}`) : []),
  ].filter(Boolean).join('\n');
  if (head) chunks.push({ section: 'Proje bilgileri', text: head });
  if (typeof json.notes === 'string' && json.notes.trim()) {
    for (const t of splitText(json.notes)) chunks.push({ section: 'Notlar', text: t });
  }
  const reports = Array.isArray(json.reports) ? json.reports : (json.report && typeof json.report === 'object' ? [json.report] : []);
  reports.forEach((r, i) => {
    if (!r || typeof r.html !== 'string') return;
    const rname = (typeof r.name === 'string' && r.name.trim()) || `Rapor ${i + 1}`;
    for (const sec of htmlSections(r.html)) {
      for (const t of splitText(sec.text)) chunks.push({ section: sec.title ? `${rname} › ${sec.title}` : rname, text: t, report: i });
    }
  });
  return chunks;
}

const f32ToB64 = (v) => Buffer.from(new Float32Array(v).buffer).toString('base64');
const b64ToF32 = (s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };

function cosine(a, b) {
  let d = 0; let na = 0; let nb = 0;
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? d / Math.sqrt(na * nb) : 0;
}

class DocIndex {
  /** cacheFile: önbellek yolu (null → yalnız bellekte); embed(texts) → Promise<vectors> | null */
  constructor({ cacheFile = null, embed = null } = {}) {
    this.cacheFile = cacheFile;
    this.embed = embed;
    this.docs = new Map(); // id → {modified, name, docNo, folder, chunks:[{section,text,report,tokens,len,v}]}
    this.loaded = false;
    this.df = new Map();
    this.N = 0;
    this.avgLen = 1;
    this.dirty = false;
  }

  async _loadCache() {
    if (this.loaded) return;
    this.loaded = true;
    if (!this.cacheFile) return;
    try {
      const j = JSON.parse(await fsp.readFile(this.cacheFile, 'utf8'));
      if (j.version !== CACHE_VERSION || !j.docs) return;
      for (const [id, d] of Object.entries(j.docs)) {
        this.docs.set(id, {
          ...d,
          chunks: d.chunks.map((c) => ({ ...c, tokens: tokenize(`${c.section} ${c.text}`), v: c.v ? b64ToF32(c.v) : null })),
        });
      }
    } catch { /* önbellek yok ya da bozuk: baştan */ }
  }

  async save() {
    if (!this.cacheFile || !this.dirty) return;
    const docs = {};
    for (const [id, d] of this.docs) {
      docs[id] = { modified: d.modified, name: d.name, docNo: d.docNo, folder: d.folder,
        chunks: d.chunks.map((c) => ({ section: c.section, text: c.text, report: c.report, ...(c.v ? { v: f32ToB64(c.v) } : {}) })) };
    }
    await fsp.mkdir(path.dirname(this.cacheFile), { recursive: true });
    const tmp = `${this.cacheFile}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify({ version: CACHE_VERSION, docs }), 'utf8');
    await fsp.rename(tmp, this.cacheFile);
    this.dirty = false;
  }

  /** records: [{id, modified, name, docNo, folder}], readJson(id) → Promise<object> */
  async update(records, readJson) {
    await this._loadCache();
    const seen = new Set();
    for (const r of records) {
      if (!r || !r.id) continue;
      seen.add(r.id);
      const old = this.docs.get(r.id);
      const mod = String(r.modified || '');
      if (old && old.modified === mod) {
        if (old.name !== r.name || old.folder !== (r.folder || '') || old.docNo !== (r.docNo || '')) {
          Object.assign(old, { name: r.name, docNo: r.docNo || '', folder: r.folder || '' });
          this.dirty = true;
        }
        continue;
      }
      let json;
      try { json = await readJson(r.id); } catch { continue; }
      const chunks = projectChunks(json || {}).map((c) => ({ ...c, tokens: tokenize(`${c.section} ${c.text}`), v: null }));
      // Değişmeyen parçaların vektörlerini koru
      if (old) {
        const prev = new Map(old.chunks.filter((c) => c.v).map((c) => [`${c.section}\u0000${c.text}`, c.v]));
        for (const c of chunks) c.v = prev.get(`${c.section}\u0000${c.text}`) || null;
      }
      this.docs.set(r.id, { modified: mod, name: r.name || '', docNo: r.docNo || '', folder: r.folder || '', chunks });
      this.dirty = true;
    }
    for (const id of [...this.docs.keys()]) if (!seen.has(id)) { this.docs.delete(id); this.dirty = true; }
    this._stats();
    return this.stats();
  }

  _stats() {
    this.df = new Map();
    let n = 0; let total = 0;
    for (const d of this.docs.values()) {
      for (const c of d.chunks) {
        n++;
        c.len = c.tokens.length;
        total += c.len;
        for (const t of new Set(c.tokens)) this.df.set(t, (this.df.get(t) || 0) + 1);
      }
    }
    this.N = n;
    this.avgLen = n ? total / n : 1;
  }

  stats() {
    let chunks = 0; let vectors = 0;
    for (const d of this.docs.values()) for (const c of d.chunks) { chunks++; if (c.v) vectors++; }
    return { projects: this.docs.size, chunks, vectors };
  }

  /** Vektörü eksik parçaları gömer (süre sınırıyla; kalan sonraki çağrıya). Dönüş: gömülen sayı */
  async embedPending({ budgetMs = 20000, batch = 8, signal } = {}) {
    if (!this.embed) return 0;
    const todo = [];
    for (const d of this.docs.values()) for (const c of d.chunks) if (!c.v) todo.push(c);
    const t0 = Date.now();
    let n = 0;
    for (let i = 0; i < todo.length; i += batch) {
      if ((signal && signal.aborted) || Date.now() - t0 > budgetMs) break;
      const part = todo.slice(i, i + batch);
      const vecs = await this.embed(part.map((c) => `${c.section}\n${c.text}`));
      if (!vecs) break;
      part.forEach((c, k) => { if (vecs[k]) { c.v = Float32Array.from(vecs[k]); n++; } });
      this.dirty = true;
    }
    return n;
  }

  _bm25(qTokens, filter) {
    const scores = [];
    const terms = [...new Set(qTokens)];
    for (const [id, d] of this.docs) {
      if (filter && !filter(d)) continue;
      d.chunks.forEach((c, ci) => {
        let s = 0;
        for (const t of terms) {
          let tf = 0;
          for (const x of c.tokens) if (x === t) tf++;
          if (!tf) continue;
          const df = this.df.get(t) || 0;
          const idf = Math.log(1 + (this.N - df + 0.5) / (df + 0.5));
          s += idf * ((tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * c.len) / this.avgLen)));
        }
        if (s > 0) scores.push({ id, ci, s });
      });
    }
    return scores.sort((a, b) => b.s - a.s);
  }

  /** query → [{id, name, docNo, folder, section, text, score, report}] */
  async search(query, { limit = 6, folder = '', projectId = null } = {}) {
    await this._loadCache();
    const target = projectId ? this.docs.get(projectId) : null;
    const docsFilter = projectId ? ((d) => d === target)
      : folder ? ((d) => d.folder === folder || d.folder.startsWith(`${folder}/`)) : null;
    const ranked = new Map(); // key → rrf
    const bm = this._bm25(tokenize(query), docsFilter).slice(0, 50);
    bm.forEach((x, r) => ranked.set(`${x.id}\u0000${x.ci}`, 1 / (RRF + r + 1)));
    let usedVectors = false;
    if (this.embed) {
      let qv = null;
      try { const v = await this.embed([QUERY_PREFIX + query]); qv = v && v[0]; } catch { qv = null; }
      if (qv) {
        const sims = [];
        for (const [id, d] of this.docs) {
          if (docsFilter && !docsFilter(d)) continue;
          d.chunks.forEach((c, ci) => { if (c.v) sims.push({ id, ci, s: cosine(qv, c.v) }); });
        }
        sims.sort((a, b) => b.s - a.s);
        if (sims.length) usedVectors = true;
        sims.slice(0, 50).forEach((x, r) => {
          const k = `${x.id}\u0000${x.ci}`;
          ranked.set(k, (ranked.get(k) || 0) + 1 / (RRF + r + 1));
        });
      }
    }
    const out = [...ranked.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([k, score]) => {
      const [id, ci] = k.split('\u0000');
      const d = this.docs.get(id);
      const c = d.chunks[Number(ci)];
      return { id, name: d.name, docNo: d.docNo, folder: d.folder, section: c.section, text: c.text, report: c.report, score: Number(score.toFixed(4)) };
    });
    return { results: out, semantic: usedVectors };
  }
}

module.exports = { DocIndex, tokenize, fold, htmlSections, splitText, projectChunks, cosine };
