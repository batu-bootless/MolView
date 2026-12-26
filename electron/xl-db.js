/*
 * Genişletilmiş kütüphane (27 milyon molekül): diskten okuyan arama motoru (Node; arayüzden bağımsız).
 *
 * Adlar, dizin ve CID'ler belleğe alınmaz: data/pack/xl-*.bin dosyalarından yalnız gereken baytlar okunur
 * (işletim sisteminin dosya önbelleği hızlandırır). Bellekte yalnız sözcük tablosu durur.
 * Biçim: tools/xl/paketle.js. Adlar İngilizce saklanır, Türkçesi js/translit.js ile türetilir.
 *
 *   const db = open(klasör)
 *   db.meta                                   sınıflar ve gruplar
 *   db.rows(a, b) → [[satır, cid, tr, en], …]
 *   db.find(q) → satır kaydı | null           tam ad (Türkçe ya da İngilizce, normalize)
 *   db.search(q, limit, { count, contains })  → { starts, contains, nStarts, nContains, capped }
 *   db.byCid([cid, …]) → [kayıt | null, …]
 *   db.smiles(satır) → SMILES
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { trName, trToken } = require('../js/translit');

const ASCII_ONLY = /^[\x20-\x7e]*$/;
/** js/sources.js normalizeKey ile aynı; token=true ise boşluklar kırpılmaz (sözcük parçaları için). */
function normalizeKey(s, token = false) {
  s = String(s);
  s = ASCII_ONLY.test(s)
    ? s.toLowerCase().replace(/['`]/g, '')
    : s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'`]/g, '');
  s = s.replace(/\s+/g, ' ');
  return token ? s : s.trim();
}

// Ad → parçalar: harf dizisi | 3+ basamaklı sayı | aradaki her şey
const TOKEN_RE = /\p{L}+|\d{3,}|(?:[^\p{L}\d]|(?<!\d)\d{1,2}(?!\d))+/gu;
const PIECE_RE = /\p{L}{2,}|\d{3,}/gu; // dizini olan sorgu parçaları
const hasPostings = (w) => /^(?:\p{L}{2,}|\d{3,})$/u.test(w);

const START_CAP = 50000; // çok yaygın sözcüklerde sayım bu kadarda durur ("50.000+"); dizin okuması kısalır
const CONTAINS_CAP = 50000; // geniş sorgularda içeren satırların sayımı bu kadarda durur
const VERIFY_CAP = 50000; // çok parçalı sorgularda ad okuyarak doğrulanan en çok satır
const POOL = 3000; // başı eşleşenlerden sıralamaya girenler

// Birden çok dosyaya bölünmüş bayt dizisi; konumla okunur. Küçük okumalar 64 KB'lık bloklarla önbelleklenir.
class Parts {
  constructor(dir, prefix, sizes) {
    this.fds = sizes.map((_, i) => fs.openSync(path.join(dir, `${prefix}${i}.bin`), 'r'));
    this.start = [0];
    for (const s of sizes) this.start.push(this.start[this.start.length - 1] + s);
    this.length = this.start[sizes.length];
    this.cache = new Map();
  }
  read(from, to) {
    const out = Buffer.allocUnsafe(to - from);
    let at = 0;
    for (let i = 0; i < this.fds.length && at < out.length; i++) {
      if (from + at >= this.start[i + 1]) continue;
      const n = Math.min(out.length - at, this.start[i + 1] - from - at);
      const got = fs.readSync(this.fds[i], out, at, n, from + at - this.start[i]);
      if (got !== n) throw new Error('Kütüphane dosyası eksik okundu.');
      at += n;
    }
    return out;
  }
  // [from, to) aralığını önbellekli bloklardan verir
  slice(from, to) {
    const B = 65536;
    const a = Math.floor(from / B);
    const b = Math.floor((to - 1) / B);
    if (a === b) {
      let k = this.cache.get(a);
      if (!k) {
        k = this.read(a * B, Math.min(this.length, (a + 1) * B));
        if (this.cache.size >= 1024) this.cache.delete(this.cache.keys().next().value); // en çok 64 MB
        this.cache.set(a, k);
      }
      return k.subarray(from - a * B, to - a * B);
    }
    return this.read(from, to);
  }
  close() {
    for (const f of this.fds) fs.closeSync(f);
    this.fds = [];
  }
}

function readVarints(b, n, cumulative) {
  const out = cumulative ? new Float64Array(n + 1) : new Uint32Array(n);
  let p = 0;
  for (let i = 0; i < n; i++) {
    let v = 0;
    let s = 1;
    let x;
    do {
      x = b[p++];
      v += (x & 127) * s;
      s *= 128;
    } while (x & 128);
    if (cumulative) out[i + 1] = out[i] + v;
    else out[i] = v;
  }
  return out;
}

// '\n' / 0 ile ayrılmış kayıtların başları
function starts(b, sep, n) {
  const o = new Uint32Array(n + 1);
  for (let i = 1, p = 0; i < n; i++) {
    p = b.indexOf(sep, p) + 1;
    o[i] = p;
  }
  o[n] = b.length + (sep === 10 ? 1 : 0);
  return o;
}

/** SMILES parçaları (xl-s{p}.bin): her parça meta.shard satır, zstd ile sıkıştırılmış düz metin. */
function openSmiles(dir, meta) {
  const f = new Parts(dir, 'xl-s', meta.smi);
  const at = [0];
  for (const n of meta.smiLen) at.push(at[at.length - 1] + n);
  return { read: (i) => zlib.zstdDecompressSync(f.read(at[i], at[i + 1])), close: () => f.close() };
}

// Parmak izleri: satır başına 8 bayt (56 bitlik çevre damgası + farklı çevre sayısı); yoksa null
function openFp(dir, meta) {
  if (!Array.isArray(meta.fp) || !meta.fp.length) return null;
  const f = new Parts(dir, 'xl-f', meta.fp);
  return {
    read: (i) => {
      const at = 8 * i * meta.shard;
      return f.read(at, Math.min(at + 8 * meta.shard, f.length));
    },
    close: () => f.close(),
  };
}

function open(dir) {
  const readPak = (name) => zlib.gunzipSync(fs.readFileSync(path.join(dir, `${name}.pak`)));
  const meta = JSON.parse(readPak('xl').toString('utf8'));
  if (meta.v !== 5) throw new Error('Genişletilmiş kütüphane biçimi uyuşmuyor.');
  const N = meta.total;
  const V = meta.words;
  const voc = readPak('xl-voc');
  if (voc.toString('latin1', 0, 4) !== 'XLV4') throw new Error('Sözcük tablosu okunamadı.');
  const sec = [];
  for (let i = 0, p = 20; i < 4; i++) {
    const n = voc.readUInt32LE(4 + 4 * i);
    sec.push(voc.subarray(p, p + n));
    p += n;
  }
  const [text, norm, lens, rpos] = sec;
  const textAt = starts(text, 10, V);
  const normAt = starts(norm, 0, V);
  const postAt = readVarints(lens, V, true); // sözcük v → [postAt[v-1], postAt[v])
  const rowAt = readVarints(rpos, Math.ceil(N / meta.rowStep), true);
  const STEP = meta.rowStep;
  const tok = new Parts(dir, 'xl-t', meta.tok);
  const post = new Parts(dir, 'xl-p', meta.post);
  const cid = new Parts(dir, 'xl-c', meta.cid);

  const words = new Map(); // sözcük no → { text, tr, en } (kullanıldıkça çözülür)
  function word(v) {
    let w = words.get(v);
    if (!w) {
      const n = norm.toString('utf8', normAt[v - 1], normAt[v] - 1);
      const k = n.indexOf('\u0001');
      w = { text: text.toString('utf8', textAt[v - 1], textAt[v] - 1), tr: k < 0 ? n : n.slice(0, k), en: k < 0 ? n : n.slice(k + 1) };
      if (words.size > 200000) words.clear();
      words.set(v, w);
    }
    return w;
  }

  // Satırın sözcük numaraları. Ardışık satırlar için bloğun içindeki yer saklanır.
  let blk = { i: -1, b: null, at: null };
  function block(i) {
    if (blk.i !== i) {
      const b = tok.slice(rowAt[i], rowAt[i + 1]);
      const at = new Uint32Array(STEP + 1);
      let k = 0;
      for (let p = 0; p < b.length; p++) if (b[p] === 0) at[++k] = p + 1;
      blk = { i, b, at };
    }
    return blk;
  }
  function tokens(row) {
    const { b, at } = block(Math.floor(row / STEP));
    const r = row % STEP;
    const out = [];
    for (let p = at[r], e = at[r + 1] - 1; p < e;) {
      let v = 0;
      let s = 1;
      let x;
      do {
        x = b[p++];
        v += (x & 127) * s;
        s *= 128;
      } while (x & 128);
      out.push(v);
    }
    return out;
  }
  const rowBytes = (row) => {
    const { at } = block(Math.floor(row / STEP));
    return at[(row % STEP) + 1] - at[row % STEP] - 1;
  };
  const enName = (row) => tokens(row).map((v) => word(v).text).join('');
  const tidy = (s) => (/^\s|\s\s|\s$/.test(s) ? s.replace(/\s+/g, ' ').trim() : s);
  function normOf(row) {
    let tr = '';
    let en = '';
    for (const v of tokens(row)) {
      const w = word(v);
      tr += w.tr;
      en += w.en;
    }
    return { tr: tidy(tr), en };
  }
  const cidOf = (row) => cid.slice(row * 4, row * 4 + 4).readInt32LE(0);
  function item(row) {
    const en = enName(row);
    return [row, cidOf(row), trName(en), en];
  }

  /* ---------- sözcük arama ---------- */
  // Sözcük tablosunda parçayı içeren sözcükler: [no, tür] — tür 0 tam, 1 başı, 2 içi
  function matchWords(piece, { left = true, right = true } = {}) {
    const needle = Buffer.from(piece);
    const out = [];
    let v = 1;
    for (let p = norm.indexOf(needle); p >= 0; p = norm.indexOf(needle, p + 1)) {
      let hi = V;
      if (normAt[v] <= p) { // ikili arama: p'yi içeren sözcük
        while (v < hi) {
          const mid = (v + hi) >> 1;
          if (normAt[mid] > p) hi = mid;
          else v = mid + 1;
        }
      }
      const atStart = p === normAt[v - 1] || norm[p - 1] === 1;
      const c = norm[p + needle.length];
      const atEnd = c === 0 || c === 1;
      if (postAt[v] === postAt[v - 1]) continue; // dizini olmayan parça
      // Çevirisi birden çok parçaya bölünen sözcükler (demir(ii)) sınır koşuluna takılmaz
      if ((!left && !atStart) || (!right && !atEnd)) {
        if (!/[^\p{L}\d\u0001]/u.test(norm.toString('utf8', normAt[v - 1], normAt[v] - 1))) continue;
      }
      const kind = atStart ? (atEnd ? 0 : 1) : 2;
      const l = out.length && out[out.length - 1];
      if (l && l[0] === v) l[1] = Math.min(l[1], kind);
      else out.push([v, kind]);
    }
    return out;
  }
  const df = (list) => list.reduce((n, [v]) => n + postAt[v] - postAt[v - 1], 0);

  // Satır işaretleri: her aramada yeni damga; dizi yeniden kullanılır
  let marks = null;
  let stamp = 0;
  function newStamp(k = 1) {
    if (!marks || stamp + k > 250) {
      if (marks) marks.fill(0);
      else marks = new Uint8Array(N);
      stamp = 0;
    }
    stamp += k;
    return stamp - k + 1;
  }
  // Sözcüğün satırları: fn(satır, adBununlaBaşlıyor) → false dönerse durur
  function eachRow(v, fn) {
    const b = post.read(postAt[v - 1], postAt[v]);
    let row = -1;
    for (let p = 0; p < b.length;) {
      let x = b[p++];
      if (x > 127) {
        let s = 128;
        let y;
        x &= 127;
        do {
          y = b[p++];
          x += (y & 127) * s;
          s *= 128;
        } while (y & 128);
      }
      row += Math.floor(x / 2);
      if (fn(row, x & 1) === false) return false;
    }
    return true;
  }

  /**
   * Bütün parçaları içeren satırlar, artan sırayla (en seyrek parçadan başlayarak kesişim).
   * Satır dizisi yerine işaret dizisi kullanılır: çok geniş sorgularda da bellek sabit kalır.
   */
  function* candidates(lists) {
    lists.sort((a, b) => df(a) - df(b));
    const s = newStamp(lists.length);
    let val = s - 1;
    for (let i = 0; i < lists.length; i++) {
      if (i && df(lists[i - 1]) < 500) break; // az aday kaldı: doğrulama daha ucuz
      val = s + i;
      let n = 0;
      const cur = val;
      if (!i) for (const [v] of lists[i]) eachRow(v, (r) => { marks[r] = cur; });
      else for (const [v] of lists[i]) eachRow(v, (r) => { if (marks[r] === cur - 1) { marks[r] = cur; n++; } });
      if (i && !n) return;
    }
    for (let r = marks.indexOf(val); r >= 0; r = marks.indexOf(val, r + 1)) yield r;
  }
  function pieces(q) {
    const L = [...q.matchAll(PIECE_RE)].map((m) => ({ p: m[0], left: m.index === 0, right: m.index + m[0].length === q.length }));
    return L.sort((a, b) => b.p.length - a.p.length).slice(0, 6);
  }

  /** Tam ad eşleşmesi. */
  function find(q) {
    q = normalizeKey(q);
    if (!q) return null;
    const L = pieces(q);
    if (!L.length) return findShort(q);
    const lists = L.map((x) => matchWords(x.p, { left: false, right: false }));
    if (lists.some((l) => !l.length)) return null;
    const starting = /^(?:\p{L}{2,}|\d{3})/u.test(q);
    const nTok = (q.match(TOKEN_RE) || []).length;
    lists.sort((a, b) => df(a) - df(b));
    let rows = [];
    if (L.length === 1 && starting) {
      for (const [v] of lists[0]) eachRow(v, (r, first) => { if (first) rows.push(r); });
      rows.sort((a, b) => a - b);
    } else rows = candidates(lists.slice(0, 4));
    for (const r of rows) {
      if (rowBytes(r) > nTok * 4 + 4) continue;
      const n = normOf(r);
      if (n.tr === q || n.en === q) return item(r);
    }
    return null;
  }

  // Dizini olmayan kısa sorgular (ör. "c60", "2,4-"): adı bununla başlayan satırlar. İlk sözcüğü
  // sorguyla uyuşan satırlar bütün adlar üzerinde taranır (≈0,3 sn).
  function scanStart(q, limit, exact) {
    const ok = new Uint8Array(V + 1);
    const qb = Buffer.from(q);
    // norm[a…] ile sorgunun ortak başı: biri ötekinin başıysa sözcük uygundur
    const fits = (a) => {
      let k = 0;
      while (k < qb.length && norm[a + k] === qb[k]) k++;
      return k === qb.length || norm[a + k] <= 1;
    };
    for (let v = 1; v <= V; v++) {
      const a = normAt[v - 1];
      if (fits(a)) ok[v] = 1;
      else if (norm[a] === qb[0] || norm[a] > 127 || qb[0] > 127) {
        const e = norm.subarray(a, normAt[v]).indexOf(1);
        if (e >= 0 && fits(a + e + 1)) ok[v] = 1;
      } else if (postAt[v] !== postAt[v - 1]) { // çevirisi başka harfle başlayan sözcükler
        for (let p = a + 1; norm[p]; p++) if (norm[p] === 1) { if (fits(p + 1)) ok[v] = 1; break; }
      }
    }
    const rows = [];
    const B = 1 << 24;
    let row = 0;
    let fresh = true;
    let v = 0;
    let s = 1;
    for (let at = 0; at < tok.length && rows.length < limit; at += B) {
      const b = tok.read(at, Math.min(tok.length, at + B));
      for (let p = 0; p < b.length; p++) {
        const x = b[p];
        if (fresh) {
          v += (x & 127) * s;
          if (x & 128) { s *= 128; continue; }
          fresh = false;
          if (ok[v]) {
            const n = normOf(row);
            if (exact ? n.tr === q || n.en === q : n.tr.startsWith(q) || n.en.startsWith(q)) {
              rows.push(row);
              if (rows.length >= limit) break;
            }
          }
          if (v === 0) { row++; fresh = true; s = 1; continue; }
        }
        // satır sonu: sıfır bayt (varint'in içinde sıfır bayt olmaz)
        const e = b.indexOf(0, p);
        if (e < 0) { p = b.length; break; }
        p = e;
        row++;
        fresh = true;
        v = 0;
        s = 1;
      }
    }
    return rows;
  }
  function findShort(q) {
    if (q.length > 12) return null;
    const r = scanStart(q, 1, true);
    return r.length ? item(r[0]) : null;
  }

  // Başı eşleşenler: kısa ad önce, sonra alfabetik
  function rank(rows, limit) {
    const L = rows.map((r) => [r, normOf(r).tr]);
    L.sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[0] - b[0]));
    return L.slice(0, limit).map((x) => x[0]);
  }

  // Son aramaların sonucu saklanır: geri silip yeniden yazınca ya da aynı metne dönünce beklenmez
  const recent = new Map();
  function search(q0, limit = 300, opts = {}) {
    const key = `${limit}|${opts.count === false ? 0 : 1}|${opts.contains === false ? 0 : 1}|${q0}`;
    if (recent.has(key)) { const v = recent.get(key); recent.delete(key); recent.set(key, v); return v; }
    const out = search0(q0, limit, opts);
    recent.set(key, out);
    if (recent.size > 48) recent.delete(recent.keys().next().value);
    return out;
  }
  function search0(q0, limit = 300, { count = true, contains = true } = {}) {
    const q = normalizeKey(q0);
    const none = { starts: [], contains: [], nStarts: 0, nContains: 0, capped: false };
    if (!q) return none;
    const L = pieces(q);
    if (!L.length) {
      const rows = q.length <= 12 ? scanStart(q, count ? POOL : limit, false) : [];
      return { ...none, starts: rank(rows, limit).map(item), nStarts: rows.length, capped: rows.length >= POOL };
    }
    const st = [];
    const ct = [];
    let nS = 0;
    let nC = 0;
    let capped = false;
    if (L.length === 1 && L[0].p === q) {
      // Tek sözcük: sözcük tablosu yeter, adlar okunmaz
      const list = matchWords(q);
      list.sort((a, b) => a[1] - b[1] || normAt[a[0]] - normAt[a[0] - 1] - (normAt[b[0]] - normAt[b[0] - 1]) || a[0] - b[0]);
      const s = newStamp();
      for (const [v, kind] of list) {
        if (kind === 2 || capped) break;
        const go = eachRow(v, (r, first) => {
          if (!first || marks[r] === s) return true;
          marks[r] = s;
          nS++;
          if (st.length < POOL) st.push(r);
          if (nS >= START_CAP) capped = true;
          return !capped && (count || nS < limit);
        });
        if (!go) break;
      }
      if (contains && !capped) {
        for (const [v] of list) {
          const go = eachRow(v, (r) => {
            if (marks[r] === s) return true;
            marks[r] = s;
            nC++;
            if (ct.length < limit) ct.push(r);
            if (nC >= CONTAINS_CAP) capped = true;
            return !capped && (count || nC < limit);
          });
          if (!go) break;
        }
      }
    } else {
      const lists = L.map((x) => matchWords(x.p, x));
      if (lists.some((l) => !l.length)) return none;
      let seen = 0;
      for (const r of candidates(lists)) {
        if (++seen > VERIFY_CAP) { capped = true; break; }
        const n = normOf(r);
        if (n.tr.startsWith(q) || n.en.startsWith(q)) {
          nS++;
          if (st.length < POOL) st.push(r);
          if (nS >= START_CAP) { capped = true; break; }
        } else if (contains && (n.tr.includes(q) || n.en.includes(q))) {
          nC++;
          if (ct.length < limit) ct.push(r);
        }
        if (!count && nS >= limit) break;
      }
    }
    return { starts: rank(st, limit).map(item), contains: ct.slice(0, limit).map(item), nStarts: nS, nContains: nC, capped };
  }

  /* ---------- CID → satır ---------- */
  let cidBuf = null;
  let cidTimer = null;
  function rowOf(c) {
    if (!(c > 0)) return -1;
    if (!cidBuf) {
      const b = cid.read(0, cid.length);
      cidBuf = new Int32Array(b.buffer, b.byteOffset, N);
    }
    clearTimeout(cidTimer);
    cidTimer = setTimeout(() => { cidBuf = null; }, 60000); // kullanılmayınca belleği bırak
    if (cidTimer.unref) cidTimer.unref();
    return cidBuf.indexOf(c);
  }

  // SMILES parçaları: son birkaçı bellekte
  const smi = openSmiles(dir, meta);
  const shards = new Map();
  function smiles(row) {
    const i = Math.floor(row / meta.shard);
    let s = shards.get(i);
    if (!s) {
      const b = smi.read(i);
      s = { b, at: starts(b, 10, Math.min(meta.shard, N - i * meta.shard)) };
      if (shards.size >= 4) shards.delete(shards.keys().next().value);
      shards.set(i, s);
    }
    const k = row - i * meta.shard;
    return s.b.toString('latin1', s.at[k], s.at[k + 1] - 1);
  }

  return {
    meta,
    total: N,
    item,
    rows(a, b) {
      const out = [];
      for (let r = Math.max(0, a); r < Math.min(N, b); r++) out.push(item(r));
      return out;
    },
    byRow: (list) => list.map((r) => (r >= 0 && r < N ? item(r) : null)),
    byCid: (list) => list.map((c) => { const r = rowOf(Number(c)); return r < 0 ? null : item(r); }),
    rowOf,
    cidOf,
    find,
    search,
    smiles,
    close() {
      clearTimeout(cidTimer);
      tok.close();
      post.close();
      cid.close();
      smi.close();
    },
  };
}

module.exports = { open, openSmiles, openFp, normalizeKey, TOKEN_RE, hasPostings, trToken };
