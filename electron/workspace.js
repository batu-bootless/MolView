/*
 * MolView çalışma alanı (proje kütüphanesi) çekirdeği — sürüm 2: gerçek klasörler.
 *
 * Electron'a bağımlı DEĞİLDİR: yalnızca bir taban dizin alır ve Node fs/crypto ile
 * çalışır. Böylece birim testleri geçici bir dizinde doğrudan require edip sınayabilir.
 * Ana süreç (electron/main.js) bu sınıfı çözülmüş çalışma klasörüyle örnekler, çöp
 * kutusu işlevini (shell.trashItem) enjekte eder ve IPC'ye bağlar.
 *
 * Disk düzeni (şirketin dosyalama düzeniyle uyumlu; Windows Gezgini'nde aynen görünür):
 *   <dir>/Müşteri A/Aspirin/MV-2026-0001 Aspirin.molview   -> proje (kimlik + belge no gömülü)
 *   <dir>/.molview-data/workspace.json                       -> { version, counters }
 *   <dir>/.molview-data/catalog.json                         -> hızlı listeleme önbelleği (türetilir)
 *   <dir>/.molview-data/thumbs/<id>.png                      -> küçük önizlemeler
 *
 * Kaynak gerçeklik klasörlerdeki .molview dosyalarıdır. Katalog önbellektir: her
 * listelemede klasörler taranır, değişmeyen dosyalar önbellekten gelir; Gezgin'den
 * taşınan, kopyalanan, eklenen ya da silinen projeler kendiliğinden uzlaştırılır
 * (kimliksiz dosyaya kimlik yazılır, kopyalanmış dosya yeni kimlik + belge no alır).
 */
'use strict';
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const MAX_BYTES = 200 * 1024 * 1024; // proje dosyası üst sınırı (main ile aynı)
const STATUS = ['taslak', 'incelemede', 'onaylandı', 'arşiv'];
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DATA_DIR = '.molview-data';
const EXT = '.molview';
const MAX_DEPTH = 8; // klasör derinliği
const MAX_ENTRIES = 20000; // taramada en çok girdi (yanlış klasör seçimine karşı)
const DEFAULT_PATTERN = 'MV-{YYYY}-{NNNN}';
const SKIP_DIRS = new Set(['$recycle.bin', 'system volume information', 'node_modules']);
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const BAD_CHARS = /[<>:"/\\|?*\u0000-\u001f]/;

/* ---------- Saf yardımcılar (birim testi için ayrıca dışa aktarılır) ---------- */

function isValidId(id) {
  return typeof id === 'string' && ID_RE.test(id);
}

// Dossier üst verisini normalleştir: yalnızca bilinen alanlar, kırpılmış, durum beyaz listede.
function validMeta(m) {
  const o = m && typeof m === 'object' ? m : {};
  const s = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const tags = Array.isArray(o.tags)
    ? [...new Set(o.tags.map((t) => s(t, 40)).filter(Boolean))].slice(0, 20)
    : [];
  return {
    substance: s(o.substance, 140),
    cas: s(o.cas, 20),
    code: s(o.code, 60),
    owner: s(o.owner, 80),
    status: STATUS.includes(o.status) ? o.status : 'taslak',
    tags,
    description: s(o.description, 2000),
  };
}

// Dosya adı için güvenli taban (harf, rakam, boşluk, . _ -); Windows sondaki nokta/boşluğu sevmez.
function safeBase(name) {
  const base = String(name || '')
    .replace(/\.molview$/i, '')
    .replace(/[^\p{L}\p{N} ._-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .replace(/[. ]+$/, '');
  return base || 'proje';
}

// Belge numarası deseni: {YYYY} yıl, {YY} iki haneli yıl, {N…} sıra (N sayısı kadar hane).
function cleanPattern(p) {
  const s = String(p || '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').trim().slice(0, 40);
  if (!s) return DEFAULT_PATTERN;
  return /\{N+\}/.test(s) ? s : `${s}-{NNNN}`;
}

function formatDocNo(pattern, year, n) {
  const p = cleanPattern(pattern);
  return p
    .replace(/\{YYYY\}/g, String(year))
    .replace(/\{YY\}/g, String(year).slice(-2))
    .replace(/\{(N+)\}/g, (_m, ns) => String(n).padStart(ns.length, '0'));
}

// Desendeki yıl ve sıra alanlarını yakalayan düzenli ifade (sayacı mevcut numaralarla eşitlemek için)
function docNoParser(pattern) {
  const p = cleanPattern(pattern);
  let yearGroup = 0;
  let nGroup = 0;
  let g = 0;
  const src = p.replace(/\{YYYY\}|\{YY\}|\{N+\}|[.*+?^${}()|[\]\\]/g, (t) => {
    if (t === '{YYYY}') { g++; if (!yearGroup) yearGroup = g; return '(\\d{4})'; }
    if (t === '{YY}') { g++; if (!yearGroup) yearGroup = -g; return '(\\d{2})'; }
    if (/^\{N+\}$/.test(t)) { g++; if (!nGroup) nGroup = g; return '(\\d+)'; }
    return `\\${t}`;
  });
  const re = new RegExp(`^${src}$`);
  return (docNo) => {
    const m = re.exec(String(docNo || ''));
    if (!m || !nGroup) return null;
    let year = 'all';
    if (yearGroup > 0) year = m[yearGroup];
    else if (yearGroup < 0) year = `20${m[-yearGroup]}`;
    return { year, n: Number(m[nGroup]) };
  };
}

// Klasör adı denetimi (yeni oluşturma/yeniden adlandırma): Windows kurallarıyla uyumlu.
function validFolderName(name) {
  const s = String(name == null ? '' : name).replace(/\s+/g, ' ').trim();
  if (!s) throw new Error('Klasör adı boş olamaz.');
  if (s.length > 80) throw new Error('Klasör adı en çok 80 karakter olabilir.');
  if (BAD_CHARS.test(s)) throw new Error('Klasör adında şu karakterler kullanılamaz: < > : " / \\ | ? *');
  if (s === '.' || s === '..' || s.startsWith('.')) throw new Error('Klasör adı nokta ile başlayamaz.');
  if (/[.]$/.test(s)) throw new Error('Klasör adı nokta ile bitemez.');
  if (RESERVED.test(s)) throw new Error('Bu ad işletim sistemince ayrılmıştır; başka bir ad seçin.');
  return s;
}

// Arayüzden gelen göreli klasör yolu ('' = kök): ayırıcılar '/', kök dışına çıkış yok.
function normRel(rel) {
  if (rel == null || rel === '' || rel === '/') return '';
  if (typeof rel !== 'string') throw new Error('Geçersiz klasör yolu');
  const segs = rel.split(/[\\/]+/).filter(Boolean);
  for (const s of segs) {
    if (s === '.' || s === '..' || /[<>:"|?*\u0000-\u001f]/.test(s)) throw new Error('Geçersiz klasör yolu');
  }
  return segs.join('/');
}

const parentRel = (rel) => (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '');
const baseRel = (rel) => (rel.includes('/') ? rel.slice(rel.lastIndexOf('/') + 1) : rel);
const isInside = (rel, folder) => folder === '' || rel === folder || rel.startsWith(`${folder}/`);

// Proje JSON metninden ad + meta + kimlik + belge no çıkar (dosya üst verisi çağıran tarafça eklenir).
function baseFromJson(json) {
  return {
    id: isValidId(json.id) ? json.id : null,
    docNo: typeof json.docNo === 'string' ? json.docNo.slice(0, 60) : '',
    name: (json.name && String(json.name).slice(0, 140)) || 'Adsız proje',
    meta: validMeta(json.meta),
    created: typeof json.saved === 'string' ? json.saved : null,
    ...reportInfo(json),
  };
}

// Projedeki raporlar: yeni biçim reports:[{name, html…}], eski biçim report:{html}
function reportInfo(json) {
  // Boş rapor (yalnız boş paragraflar) sayılmaz; resim ve tablo içerik sayılır
  const has = (r) => !!(r && typeof r === 'object' && typeof r.html === 'string'
    && r.html.replace(/<(img|table|hr)\b/gi, 'x<').replace(/<[^>]*>/g, '').replace(/&nbsp;|\s/g, ''));
  const list = Array.isArray(json.reports) ? json.reports.filter(has) : (has(json.report) ? [json.report] : []);
  const names = list.slice(0, 30).map((r, i) => (typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 80) : `Rapor ${i + 1}`));
  // Çalışma alanının Raporlar bölümü için kısa özet (içerik yok): kimlik, ad, durum, revizyon, tarih, şablon
  const s = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const reports = list.slice(0, 30).map((r, i) => ({
    id: typeof r.id === 'string' && /^[\w-]{4,64}$/.test(r.id) ? r.id : '',
    name: names[i],
    status: STATUS.includes(r.status) ? r.status : 'taslak',
    rev: s(r.rev, 12) || '00',
    updated: s(r.updated, 40),
    template: s(r.template, 40),
  }));
  return { hasReport: list.length > 0, reportCount: list.length, reportNames: names, reports };
}

function recordFromProject(text) {
  const json = JSON.parse(text);
  if (!json || json.format !== 'molview-project') throw new Error('MolView projesi değil');
  return baseFromJson(json);
}

// Kayıt, serbest metin sorgusuyla eşleşiyor mu (ad, belge no, klasör ve tüm dossier alanları).
function matchQuery(record, q) {
  const query = String(q || '').trim().toLocaleLowerCase('tr');
  if (!query) return true;
  const m = (record && record.meta) || {};
  const hay = [
    record && record.name, record && record.docNo, record && record.folder,
    m.substance, m.cas, m.code, m.owner, m.description,
    Array.isArray(m.tags) ? m.tags.join(' ') : '',
  ].filter(Boolean).join(' ').toLocaleLowerCase('tr');
  return hay.includes(query);
}

// Kayıtları sırala: 'name' (TR), 'docNo', 'status', aksi halde değişiklik tarihine göre (yeni→eski).
function sortRecords(list, key) {
  const a = Array.isArray(list) ? list.slice() : [];
  const mod = (r) => (r && typeof r.modified === 'number' ? r.modified : 0);
  if (key === 'name') {
    a.sort((x, y) => String(x.name || '').localeCompare(String(y.name || ''), 'tr'));
  } else if (key === 'docNo') {
    a.sort((x, y) => String(x.docNo || '').localeCompare(String(y.docNo || ''), 'tr', { numeric: true }));
  } else if (key === 'status') {
    const si = (r) => STATUS.indexOf((r.meta && r.meta.status) || 'taslak');
    a.sort((x, y) => si(x) - si(y) || mod(y) - mod(x));
  } else {
    a.sort((x, y) => mod(y) - mod(x));
  }
  return a;
}

/* ---------- Kurumsal klasör şablonları (markasız; arayüz diline göre Türkçe/İngilizce) ---------- */
const MONTHS = {
  tr: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
const under = (n, list) => [n, ...list.map((s) => `${n}/${s}`)];
const TEMPLATES = {
  departman: {
    needsName: false,
    tr: { label: 'Departmanlar', description: 'Ar-Ge, Kalite Kontrol, Mevzuat ve Uygunluk, Üretim, Arşiv',
      folders: () => ['Ar-Ge', 'Kalite Kontrol', 'Mevzuat ve Uygunluk', 'Üretim', 'Arşiv'] },
    en: { label: 'Departments', description: 'R&D, Quality Control, Regulatory Affairs, Production, Archive',
      folders: () => ['R&D', 'Quality Control', 'Regulatory Affairs', 'Production', 'Archive'] },
  },
  madde: {
    needsName: true,
    tr: { label: 'Madde kayıt dossier\'ı (KKDİK/REACH)', description: 'Madde adıyla bir klasör ve kayıt dosyasının 10 bölümü', nameLabel: 'Madde adı',
      folders: (n) => under(n, [
        '01 Genel Bilgiler ve Tanımlama', '02 Sınıflandırma ve Etiketleme', '03 Üretim, Kullanım ve Maruziyet',
        '04 Fiziksel-Kimyasal Özellikler', '05 Çevresel Akıbet', '06 Ekotoksikolojik Bilgiler',
        '07 Toksikolojik Bilgiler', '08 Analitik Yöntemler', '09 GBF ve Etiket', '10 Kimyasal Güvenlik Raporu']) },
    en: { label: 'Substance registration dossier (REACH)', description: 'A folder named after the substance with the 10 dossier sections', nameLabel: 'Substance name',
      folders: (n) => under(n, [
        '01 General Information and Identification', '02 Classification and Labelling', '03 Manufacture, Use and Exposure',
        '04 Physicochemical Properties', '05 Environmental Fate', '06 Ecotoxicological Information',
        '07 Toxicological Information', '08 Analytical Methods', '09 SDS and Label', '10 Chemical Safety Report']) },
  },
  arge: {
    needsName: true,
    tr: { label: 'Ar-Ge projesi', description: 'Literatür, tasarım ve modelleme, sentez, analiz, raporlar', nameLabel: 'Proje adı',
      folders: (n) => under(n, ['01 Literatür', '02 Tasarım ve Modelleme', '03 Sentez', '04 Analiz ve Karakterizasyon', '05 Raporlar']) },
    en: { label: 'R&D project', description: 'Literature, design and modelling, synthesis, analysis, reports', nameLabel: 'Project name',
      folders: (n) => under(n, ['01 Literature', '02 Design and Modelling', '03 Synthesis', '04 Analysis and Characterisation', '05 Reports']) },
  },
  musteri: {
    needsName: true,
    tr: { label: 'Müşteri dosyası', description: 'Teklifler, numuneler, analiz raporları, yazışmalar, sözleşmeler', nameLabel: 'Müşteri adı',
      folders: (n) => under(n, ['Teklifler', 'Numuneler', 'Analiz Raporları', 'Yazışmalar', 'Sözleşmeler']) },
    en: { label: 'Customer file', description: 'Quotations, samples, analysis reports, correspondence, contracts', nameLabel: 'Customer name',
      folders: (n) => under(n, ['Quotations', 'Samples', 'Analysis Reports', 'Correspondence', 'Contracts']) },
  },
  kkyil: {
    needsName: true,
    defaultName: () => String(new Date().getFullYear()),
    tr: { label: 'Kalite kontrol arşivi (yıl/ay)', description: 'Yıl klasörü ve içinde 12 ay', nameLabel: 'Yıl',
      folders: (n) => under(n, MONTHS.tr.map((m, i) => `${String(i + 1).padStart(2, '0')} ${m}`)) },
    en: { label: 'Quality control archive (year/month)', description: 'A year folder with the 12 months inside', nameLabel: 'Year',
      folders: (n) => under(n, MONTHS.en.map((m, i) => `${String(i + 1).padStart(2, '0')} ${m}`)) },
  },
};
const tplLang = (t, lang) => (lang === 'en' ? t.en : t.tr);

function templateList(lang) {
  return Object.entries(TEMPLATES).map(([key, t]) => {
    const l = tplLang(t, lang);
    return {
      key,
      label: l.label,
      description: l.description,
      needsName: !!t.needsName,
      nameLabel: l.nameLabel || '',
      defaultName: t.defaultName ? t.defaultName() : '',
    };
  });
}

/* ---------- Çalışma alanı sınıfı ---------- */

class Workspace {
  constructor(dir, opts = {}) {
    if (!dir || typeof dir !== 'string') throw new Error('Çalışma klasörü yolu gerekli');
    this.dir = path.resolve(dir);
    this.dataDir = path.join(this.dir, DATA_DIR);
    this.thumbsDir = path.join(this.dataDir, 'thumbs');
    this.catalogPath = path.join(this.dataDir, 'catalog.json');
    this.statePath = path.join(this.dataDir, 'workspace.json');
    this.pattern = cleanPattern(opts.docPattern);
    this.trash = typeof opts.trash === 'function' ? opts.trash : null;
    this.now = typeof opts.now === 'function' ? opts.now : () => new Date();
    fs.mkdirSync(this.thumbsDir, { recursive: true });
    this._cat = null; // Map id -> kayıt
    this._state = null;
    this._q = Promise.resolve();
    this._ready = null;
  }

  setDocPattern(p) { this.pattern = cleanPattern(p); }

  // Tüm işlemler sırayla çalışır (katalog yazımları çakışmasın); ilk işlemden önce göç yapılır.
  _run(fn) {
    const p = this._q.then(() => this._init()).then(fn);
    this._q = p.catch(() => {});
    return p;
  }

  _init() {
    if (!this._ready) this._ready = this._migrateV1().catch(() => {});
    return this._ready;
  }

  _abs(rel) {
    const abs = path.join(this.dir, ...String(rel || '').split('/').filter(Boolean));
    const r = path.relative(this.dir, abs);
    if (r.startsWith('..') || path.isAbsolute(r)) throw new Error('Geçersiz yol');
    return abs;
  }
  _thumb(id) { return path.join(this.thumbsDir, `${id}.png`); }

  async _writeAtomic(file, data) {
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    await fsp.writeFile(tmp, data);
    await fsp.rename(tmp, file);
  }

  /* ----- Durum (belge no sayaçları) ----- */
  async _loadState() {
    if (this._state) return this._state;
    try { this._state = JSON.parse(await fsp.readFile(this.statePath, 'utf8')); } catch { this._state = null; }
    if (!this._state || typeof this._state !== 'object') this._state = { version: 2, counters: {} };
    if (!this._state.counters || typeof this._state.counters !== 'object') this._state.counters = {};
    return this._state;
  }
  async _saveState() { await this._writeAtomic(this.statePath, JSON.stringify(this._state)); }

  _counterKey() {
    return /\{YY(YY)?\}/.test(this.pattern) ? String(this.now().getFullYear()) : 'all';
  }

  async _nextDocNo(used) {
    const st = await this._loadState();
    const key = this._counterKey();
    const year = key === 'all' ? this.now().getFullYear() : Number(key);
    let n = Number(st.counters[key]) || 0;
    let docNo;
    do { n++; docNo = formatDocNo(this.pattern, year, n); } while (used && used.has(docNo));
    st.counters[key] = n;
    await this._saveState();
    return docNo;
  }

  /* ----- Katalog ----- */
  async _loadCat() {
    if (this._cat) return this._cat;
    let list = null;
    try { list = JSON.parse(await fsp.readFile(this.catalogPath, 'utf8')); } catch { list = null; }
    this._cat = new Map();
    if (Array.isArray(list)) for (const r of list) if (r && isValidId(r.id) && typeof r.path === 'string') this._cat.set(r.id, r);
    return this._cat;
  }
  async _saveCat() { await this._writeAtomic(this.catalogPath, JSON.stringify([...this._cat.values()])); }

  _usedDocNos(exceptId) {
    const s = new Set();
    for (const r of this._cat.values()) if (r.docNo && r.id !== exceptId) s.add(r.docNo);
    return s;
  }

  /* ----- Tarama ----- */
  async _scan() {
    const folders = [];
    const files = [];
    let entries = 0;
    const walk = async (rel, depth) => {
      let list;
      try { list = await fsp.readdir(this._abs(rel), { withFileTypes: true }); } catch { return; }
      for (const d of list) {
        if (++entries > MAX_ENTRIES) return;
        if (d.name.startsWith('.') || d.name.endsWith('.tmp')) continue;
        const r = rel ? `${rel}/${d.name}` : d.name;
        if (d.isDirectory()) {
          if (SKIP_DIRS.has(d.name.toLowerCase()) || depth >= MAX_DEPTH) continue;
          folders.push(r);
          await walk(r, depth + 1);
        } else if (d.isFile() && d.name.toLowerCase().endsWith(EXT)) {
          try {
            const st = await fsp.stat(this._abs(r));
            files.push({ rel: r, mtime: st.mtimeMs, size: st.size });
          } catch { /* yarışta silinmiş */ }
        }
      }
    };
    await walk('', 0);
    folders.sort((a, b) => a.localeCompare(b, 'tr'));
    files.sort((a, b) => a.rel.localeCompare(b.rel, 'tr'));
    return { folders, files };
  }

  _makeRecord(id, rel, base, st, thumbs) {
    return {
      id,
      path: rel,
      folder: parentRel(rel),
      file: baseRel(rel),
      name: base.name,
      docNo: base.docNo || '',
      meta: base.meta,
      created: base.created,
      modified: st.mtime,
      size: st.size,
      thumb: thumbs ? thumbs.has(id) : false,
      hasReport: !!base.hasReport,
      reportCount: base.reportCount || 0,
      reportNames: Array.isArray(base.reportNames) ? base.reportNames : [],
      reports: Array.isArray(base.reports) ? base.reports : [],
    };
  }

  // Klasörleri tara, katalogla uzlaştır (değişmeyen dosyalar okunmaz), sayaçları eşitle.
  async _sync() {
    const old = await this._loadCat();
    const byPath = new Map([...old.values()].map((r) => [r.path, r]));
    const { folders, files } = await this._scan();
    let thumbs = new Set();
    try { thumbs = new Set((await fsp.readdir(this.thumbsDir)).filter((n) => n.endsWith('.png')).map((n) => n.slice(0, -4))); } catch { /* yok */ }

    const next = new Map();
    const usedDoc = new Set();
    const pending = []; // kimlik/belge no yazılacak dosyalar
    let changed = old.size !== files.length;
    // Üç geçiş: (1) değişmeyen dosyalar önbellekten, (2) yerinde düzenlenenler (aynı yol), (3) yeni,
    // taşınmış ya da Gezgin'de kopyalanmış dosyalar. Böylece asıl dosya kimliğini her zaman korur;
    // kimliği zaten alınmış bir kopya yeni kimlik ve yeni belge numarası alır.
    const fresh = [];
    const edited = [];
    for (const f of files) {
      const prev = byPath.get(f.rel);
      // Eski önbellek kayıtlarında rapor özeti yok (reports): bir kez yeniden okunur
      if (prev && Array.isArray(prev.reports) && prev.modified === f.mtime && prev.size === f.size && !next.has(prev.id) && !(prev.docNo && usedDoc.has(prev.docNo))) {
        next.set(prev.id, { ...prev, thumb: thumbs.has(prev.id), folder: parentRel(f.rel), file: baseRel(f.rel) });
        if (prev.docNo) usedDoc.add(prev.docNo);
      } else if (prev) edited.push(f);
      else fresh.push(f);
    }
    for (const f of [...edited, ...fresh]) {
      changed = true;
      if (f.size > MAX_BYTES) continue;
      let text;
      let base;
      try { text = await fsp.readFile(this._abs(f.rel), 'utf8'); base = recordFromProject(text); } catch { continue; } // proje değil
      let id = base.id;
      let rewrite = false;
      if (!id || next.has(id)) {
        const copied = !!id;
        id = crypto.randomUUID();
        rewrite = true;
        if (copied) base.docNo = '';
      }
      if (!base.docNo || usedDoc.has(base.docNo)) { base.docNo = ''; rewrite = true; }
      if (base.docNo) usedDoc.add(base.docNo);
      const rec = this._makeRecord(id, f.rel, base, f, thumbs);
      next.set(id, rec);
      if (rewrite) pending.push({ rec, text });
    }
    // Eksik kimlik/belge no'ları dosyalara yaz (sıra korunur, numaralar çakışmaz)
    this._cat = next;
    for (const { rec, text } of pending) {
      try {
        const json = JSON.parse(text);
        json.id = rec.id;
        if (!rec.docNo) rec.docNo = await this._nextDocNo(usedDoc);
        usedDoc.add(rec.docNo);
        json.docNo = rec.docNo;
        const abs = this._abs(rec.path);
        await this._writeAtomic(abs, JSON.stringify(json));
        const st = await fsp.stat(abs);
        rec.modified = st.mtimeMs;
        rec.size = st.size;
      } catch { /* salt okunur dosya: bellekte kimlikle kalır */ }
    }
    await this._syncCounters();
    // Sahipsiz önizlemeleri temizle
    for (const t of thumbs) if (!next.has(t)) fsp.unlink(this._thumb(t)).catch(() => {});
    if (changed || pending.length) await this._saveCat();
    return { folders, projects: [...next.values()].map((r) => ({ ...r })) };
  }

  // Sayaç, klasörlerdeki en büyük belge numarasının gerisinde kalmasın
  async _syncCounters() {
    const st = await this._loadState();
    const parse = docNoParser(this.pattern);
    let dirty = false;
    for (const r of this._cat.values()) {
      const p = parse(r.docNo);
      if (p && p.n > (Number(st.counters[p.year]) || 0)) { st.counters[p.year] = p.n; dirty = true; }
    }
    if (dirty) await this._saveState();
  }

  async _resolve(id) {
    if (!isValidId(id)) throw new Error('Geçersiz proje kimliği');
    await this._loadCat();
    let rec = this._cat.get(id);
    if (!rec || !fs.existsSync(this._abs(rec.path))) {
      await this._sync();
      rec = this._cat.get(id);
    }
    if (!rec) throw new Error('Proje bulunamadı (taşınmış ya da silinmiş olabilir).');
    return rec;
  }

  async _folderExists(rel) {
    try { return (await fsp.stat(this._abs(rel))).isDirectory(); } catch { return false; }
  }

  // Klasörde çakışmayan dosya adı: "MV-2026-0001 Aspirin.molview", gerekirse " (2)"
  _uniqueFile(folderRel, base, exceptRel) {
    for (let i = 1; i < 1000; i++) {
      const name = `${base}${i > 1 ? ` (${i})` : ''}${EXT}`;
      const rel = folderRel ? `${folderRel}/${name}` : name;
      if (rel === exceptRel) return rel;
      if (exceptRel && rel.toLowerCase() === String(exceptRel).toLowerCase()) return rel; // yalnızca harf büyüklüğü
      if (!fs.existsSync(this._abs(rel))) return rel;
    }
    throw new Error('Uygun dosya adı bulunamadı');
  }
  _fileBase(docNo, name) { return safeBase(`${docNo ? `${docNo} ` : ''}${safeBase(name)}`); }

  async _writeThumb(id, thumbDataUrl) {
    if (thumbDataUrl === undefined) return; // dokunma
    if (!thumbDataUrl) { await fsp.unlink(this._thumb(id)).catch(() => {}); return; }
    const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(thumbDataUrl));
    if (!m) return;
    await this._writeAtomic(this._thumb(id), Buffer.from(m[1], 'base64'));
  }

  // JSON'u yaz; ad/belge no değiştiyse dosya adı da güncellenir. Kaydı döndürür.
  async _writeProject(rec, json, { folder } = {}) {
    const folderRel = folder != null ? folder : rec.folder;
    const wanted = this._uniqueFile(folderRel, this._fileBase(json.docNo, json.name), rec && rec.path);
    const abs = this._abs(wanted);
    await fsp.mkdir(path.dirname(abs), { recursive: true });
    await this._writeAtomic(abs, JSON.stringify(json));
    if (rec && rec.path && rec.path !== wanted) {
      const oldAbs = this._abs(rec.path);
      if (oldAbs.toLowerCase() !== abs.toLowerCase()) await fsp.unlink(oldAbs).catch(() => {});
    }
    const st = await fsp.stat(abs);
    const out = this._makeRecord(json.id, wanted, baseFromJson(json), { mtime: st.mtimeMs, size: st.size }, null);
    out.thumb = fs.existsSync(this._thumb(json.id));
    this._cat.set(json.id, out);
    await this._saveCat();
    return { ...out }; // iç katalog nesnesi dışarı sızmaz
  }

  /* ----- v1 düzeninden göç: projects/<id>.molview → köke okunur adla ----- */
  async _migrateV1() {
    const st = await this._loadState();
    const oldDir = path.join(this.dir, 'projects');
    let names = [];
    try { names = await fsp.readdir(oldDir); } catch { names = []; }
    const ids = names.filter((n) => n.endsWith(EXT)).map((n) => n.slice(0, -EXT.length)).filter(isValidId);
    if (!ids.length) {
      if (!st.version || st.version < 2) { st.version = 2; await this._saveState(); }
      return;
    }
    await this._loadCat();
    const items = [];
    for (const id of ids) {
      try {
        const text = await fsp.readFile(path.join(oldDir, `${id}${EXT}`), 'utf8');
        const json = JSON.parse(text);
        if (!json || json.format !== 'molview-project') continue;
        items.push({ id, json, saved: typeof json.saved === 'string' ? json.saved : '' });
      } catch { /* bozuk dosya yerinde kalır */ }
    }
    items.sort((a, b) => a.saved.localeCompare(b.saved));
    const used = new Set();
    for (const it of items) {
      const json = it.json;
      json.id = it.id;
      if (!json.docNo) json.docNo = await this._nextDocNo(used);
      used.add(json.docNo);
      json.name = (json.name && String(json.name).slice(0, 140)) || 'Adsız proje';
      json.meta = validMeta(json.meta);
      const rel = this._uniqueFile('', this._fileBase(json.docNo, json.name), null);
      await this._writeAtomic(this._abs(rel), JSON.stringify(json));
      const png = path.join(oldDir, `${it.id}.png`);
      try { await fsp.rename(png, this._thumb(it.id)); } catch { await fsp.copyFile(png, this._thumb(it.id)).catch(() => {}); }
      await fsp.unlink(path.join(oldDir, `${it.id}${EXT}`)).catch(() => {});
      await fsp.unlink(png).catch(() => {});
    }
    await fsp.unlink(path.join(this.dir, 'catalog.json')).catch(() => {});
    try { if (!(await fsp.readdir(oldDir)).length) await fsp.rmdir(oldDir); } catch { /* boş değil */ }
    st.version = 2;
    await this._saveState();
    this._cat = null;
  }

  /* ---------- Dışa açılan API ---------- */

  tree() { return this._run(() => this._sync()); }
  list() { return this._run(async () => (await this._sync()).projects); }
  rebuild() {
    return this._run(async () => {
      this._cat = new Map();
      await fsp.unlink(this.catalogPath).catch(() => {});
      return (await this._sync()).projects;
    });
  }

  info() {
    return this._run(async () => {
      const t = await this._sync();
      return { dir: this.dir, count: t.projects.length, folders: t.folders.length, pattern: this.pattern };
    });
  }

  read(id) {
    return this._run(async () => {
      const rec = await this._resolve(id);
      return fsp.readFile(this._abs(rec.path), 'utf8');
    });
  }

  absPath(id) { return this._run(async () => this._abs((await this._resolve(id)).path)); }
  absFolder(rel) { return this._run(async () => this._abs(normRel(rel))); }
  thumbPath(id) { if (!isValidId(id)) throw new Error('Geçersiz proje kimliği'); return this._thumb(id); }

  // Yeni proje veya mevcut projeyi güncelle. Yeni projeye kimlik + belge no verilir ve
  // seçili klasöre (folder) yazılır; dosyaya ad + meta + kimlik + belge no gömülür.
  save({ id, name, text, meta, thumbDataUrl, folder } = {}) {
    return this._run(async () => {
      if (typeof text !== 'string' || !text) throw new Error('Proje içeriği boş');
      if (Buffer.byteLength(text, 'utf8') > MAX_BYTES) throw new Error('Proje çok büyük (200 MB sınırı).');
      let json;
      try { json = JSON.parse(text); } catch { throw new Error('Proje içeriği geçerli JSON değil'); }
      if (!json || json.format !== 'molview-project') throw new Error('MolView projesi değil');
      await this._loadCat();
      if (name != null) json.name = String(name).slice(0, 140) || 'Adsız proje';
      else if (!json.name) json.name = 'Adsız proje';
      json.meta = validMeta(meta != null ? meta : json.meta);

      let rec = null;
      if (isValidId(id)) { try { rec = await this._resolve(id); } catch { rec = null; } }
      if (rec) {
        json.id = rec.id;
        json.docNo = rec.docNo || json.docNo || '';
        if (!json.docNo) json.docNo = await this._nextDocNo(this._usedDocNos(rec.id));
        await this._writeThumb(rec.id, thumbDataUrl);
        return this._writeProject(rec, json);
      }
      // Yeni kayıt: dosyadaki kimlik/belge no başka projede kullanılmıyorsa korunur
      const targetFolder = normRel(folder);
      if (targetFolder && !(await this._folderExists(targetFolder))) throw new Error('Hedef klasör bulunamadı.');
      const ownId = isValidId(id) ? id : json.id;
      json.id = isValidId(ownId) && !this._cat.has(ownId) ? ownId : crypto.randomUUID();
      const used = this._usedDocNos(null);
      json.docNo = typeof json.docNo === 'string' && json.docNo && !used.has(json.docNo) ? json.docNo.slice(0, 60) : await this._nextDocNo(used);
      if (!json.saved) json.saved = new Date().toISOString();
      await this._writeThumb(json.id, thumbDataUrl);
      return this._writeProject({ folder: targetFolder, path: null }, json, { folder: targetFolder });
    });
  }

  // Dosya içindeki JSON'u okuyup kısmi alanları (name/meta) güncelle, katalogu tazele.
  _patch(id, patch) {
    return this._run(async () => {
      const rec = await this._resolve(id);
      const json = JSON.parse(await fsp.readFile(this._abs(rec.path), 'utf8'));
      json.id = rec.id;
      json.docNo = rec.docNo || json.docNo || '';
      if (patch.name !== undefined) json.name = String(patch.name || '').slice(0, 140) || 'Adsız proje';
      if (patch.meta !== undefined) json.meta = validMeta(patch.meta);
      return this._writeProject(rec, json);
    });
  }

  rename({ id, name } = {}) { return this._patch(id, { name }); }
  updateMeta({ id, meta } = {}) { return this._patch(id, { meta }); }

  // Kopya yeni bir belgedir: yeni kimlik ve yeni belge numarası alır, aynı klasöre yazılır.
  duplicate(id) {
    return this._run(async () => {
      const rec = await this._resolve(id);
      const json = JSON.parse(await fsp.readFile(this._abs(rec.path), 'utf8'));
      json.name = `${(json.name && String(json.name)) || 'Proje'} (kopya)`.slice(0, 140);
      json.saved = new Date().toISOString();
      json.id = crypto.randomUUID();
      json.docNo = await this._nextDocNo(this._usedDocNos(null));
      await fsp.copyFile(this._thumb(rec.id), this._thumb(json.id)).catch(() => {});
      return this._writeProject({ folder: rec.folder, path: null }, json, { folder: rec.folder });
    });
  }

  // Silme: varsa çöp kutusuna (geri alınabilir), yoksa kalıcı.
  delete(id) {
    return this._run(async () => {
      const rec = await this._resolve(id);
      const abs = this._abs(rec.path);
      if (this.trash) await this.trash(abs);
      else await fsp.unlink(abs).catch(() => {});
      await fsp.unlink(this._thumb(rec.id)).catch(() => {});
      this._cat.delete(rec.id);
      await this._saveCat();
      return true;
    });
  }

  // Dış bir .molview metnini çalışma alanına (isteğe bağlı klasöre) yeni proje olarak al.
  importText(text, name, folder) { return this.save({ text, name: name || null, folder: folder || '' }); }

  /* ----- Klasör işlemleri ----- */

  // Projeleri bir klasöre taşı (dosyalar gerçekten taşınır).
  moveProjects(ids, target) {
    return this._run(async () => {
      const t = normRel(target);
      if (t && !(await this._folderExists(t))) throw new Error('Hedef klasör bulunamadı.');
      let moved = 0;
      for (const id of Array.isArray(ids) ? ids : []) {
        const rec = await this._resolve(id);
        if (rec.folder === t) continue;
        const name = baseRel(rec.path).replace(/\.molview$/i, '');
        const dest = this._uniqueFile(t, name, null);
        await fsp.rename(this._abs(rec.path), this._abs(dest));
        rec.path = dest;
        rec.folder = t;
        rec.file = baseRel(dest);
        moved++;
      }
      await this._saveCat();
      return { moved };
    });
  }

  createFolder(parent, name) {
    return this._run(async () => {
      const p = normRel(parent);
      const n = validFolderName(name);
      if (p && !(await this._folderExists(p))) throw new Error('Üst klasör bulunamadı.');
      const rel = p ? `${p}/${n}` : n;
      if (fs.existsSync(this._abs(rel))) throw new Error('Bu adda bir klasör zaten var.');
      await fsp.mkdir(this._abs(rel));
      return rel;
    });
  }

  _rebaseRecords(from, to) {
    for (const r of this._cat.values()) {
      if (isInside(r.path, from) && r.path !== from) {
        r.path = to + r.path.slice(from.length);
        r.folder = parentRel(r.path);
      }
    }
  }

  renameFolder(rel, name) {
    return this._run(async () => {
      const r = normRel(rel);
      if (!r) throw new Error('Kök klasör yeniden adlandırılamaz.');
      if (!(await this._folderExists(r))) throw new Error('Klasör bulunamadı.');
      const n = validFolderName(name);
      const p = parentRel(r);
      const dest = p ? `${p}/${n}` : n;
      if (dest === r) return r;
      if (fs.existsSync(this._abs(dest)) && dest.toLowerCase() !== r.toLowerCase()) throw new Error('Bu adda bir klasör zaten var.');
      await this._loadCat();
      await fsp.rename(this._abs(r), this._abs(dest));
      this._rebaseRecords(r, dest);
      await this._saveCat();
      return dest;
    });
  }

  moveFolder(rel, target) {
    return this._run(async () => {
      const r = normRel(rel);
      const t = normRel(target);
      if (!r) throw new Error('Kök klasör taşınamaz.');
      if (isInside(t, r)) throw new Error('Klasör kendi içine taşınamaz.');
      if (parentRel(r) === t) return r;
      if (!(await this._folderExists(r))) throw new Error('Klasör bulunamadı.');
      if (t && !(await this._folderExists(t))) throw new Error('Hedef klasör bulunamadı.');
      const dest = t ? `${t}/${baseRel(r)}` : baseRel(r);
      if (fs.existsSync(this._abs(dest))) throw new Error('Hedefte aynı adda bir klasör var.');
      await this._loadCat();
      await fsp.rename(this._abs(r), this._abs(dest));
      this._rebaseRecords(r, dest);
      await this._saveCat();
      return dest;
    });
  }

  // Yalnızca boş klasör silinir (içinde yalnızca boş alt klasörler olabilir).
  deleteFolder(rel) {
    return this._run(async () => {
      const r = normRel(rel);
      if (!r) throw new Error('Kök klasör silinemez.');
      const abs = this._abs(r);
      if (!(await this._folderExists(r))) throw new Error('Klasör bulunamadı.');
      const hasFiles = async (dir) => {
        for (const d of await fsp.readdir(dir, { withFileTypes: true })) {
          if (!d.isDirectory()) return true;
          if (await hasFiles(path.join(dir, d.name))) return true;
        }
        return false;
      };
      if (await hasFiles(abs)) throw new Error('Klasör boş değil; önce içindeki projeleri taşıyın ya da silin.');
      if (this.trash) await this.trash(abs);
      else await fsp.rm(abs, { recursive: true, force: true });
      return true;
    });
  }

  // Şablondan klasör yapısı kur; var olan klasörlere dokunulmaz. Kök klasörün yolunu döndürür.
  applyTemplate(parent, key, name, lang) {
    return this._run(async () => {
      const t = TEMPLATES[key];
      if (!t) throw new Error('Bilinmeyen şablon');
      const p = normRel(parent);
      if (p && !(await this._folderExists(p))) throw new Error('Üst klasör bulunamadı.');
      const n = t.needsName ? validFolderName(name || (t.defaultName ? t.defaultName() : '')) : '';
      const list = tplLang(t, lang).folders(n);
      for (const f of list) {
        const rel = p ? `${p}/${f}` : f;
        normRel(rel);
        await fsp.mkdir(this._abs(rel), { recursive: true });
      }
      const first = t.needsName ? n : '';
      return { root: first ? (p ? `${p}/${first}` : first) : p, created: list.length };
    });
  }
}

module.exports = {
  Workspace, STATUS, TEMPLATES, DEFAULT_PATTERN, MAX_BYTES, DATA_DIR,
  baseFromJson, isValidId, validMeta, safeBase, recordFromProject, matchQuery, sortRecords,
  cleanPattern, formatDocNo, docNoParser, validFolderName, normRel, templateList,
};
