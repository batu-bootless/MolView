/*
 * MolView çalışma alanı (proje kütüphanesi) çekirdeği.
 *
 * Electron'a bağımlı DEĞİLDİR: yalnızca bir taban dizin alır ve Node fs/crypto
 * ile çalışır. Böylece birim testleri geçici bir dizinde doğrudan require edip
 * sınayabilir. Ana süreç (electron/main.js) bu sınıfı çözülmüş çalışma klasörüyle
 * örnekler ve IPC'ye bağlar.
 *
 * Disk düzeni:
 *   <dir>/catalog.json            -> hızlı listeleme önbelleği (türetilir)
 *   <dir>/projects/<id>.molview   -> proje JSON'u (ad + dossier meta gömülü)
 *   <dir>/projects/<id>.png       -> küçük önizleme (isteğe bağlı)
 *
 * Kaynak gerçeklik .molview dosyalarıdır; catalog.json önbellektir ve kayıp ya da
 * tutarsızsa projects/ taranarak yeniden kurulur (harici ekleme/silmeye dayanıklı).
 */
'use strict';
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const MAX_BYTES = 200 * 1024 * 1024; // proje dosyası üst sınırı (main ile aynı)
const STATUS = ['taslak', 'incelemede', 'onaylandı', 'arşiv'];
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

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

// Dışa aktarma dosya adı için güvenli taban (dosya adları id'dir; bu yalnızca kolaylık).
function safeBase(name) {
  const base = String(name || '')
    .replace(/\.molview$/i, '')
    .replace(/[^\p{L}\p{N} ._-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return base || 'proje';
}

// Proje JSON metninden ad + meta + kayıt tarihi çıkar (dosya üst verisi çağıran tarafça eklenir).
function recordFromProject(text) {
  const json = JSON.parse(text);
  if (!json || json.format !== 'molview-project') throw new Error('MolView projesi değil');
  return {
    name: (json.name && String(json.name).slice(0, 140)) || 'Adsız proje',
    meta: validMeta(json.meta),
    created: typeof json.saved === 'string' ? json.saved : null,
  };
}

// Kayıt, serbest metin sorgusuyla eşleşiyor mu (ad + tüm dossier alanları).
function matchQuery(record, q) {
  const query = String(q || '').trim().toLowerCase();
  if (!query) return true;
  const m = (record && record.meta) || {};
  const hay = [
    record && record.name,
    m.substance, m.cas, m.code, m.owner, m.description,
    Array.isArray(m.tags) ? m.tags.join(' ') : '',
  ].filter(Boolean).join(' ').toLowerCase();
  return hay.includes(query);
}

// Kayıtları sırala: 'name' (TR), 'status', aksi halde değişiklik tarihine göre (yeni→eski).
function sortRecords(list, key) {
  const a = Array.isArray(list) ? list.slice() : [];
  const mod = (r) => (r && typeof r.modified === 'number' ? r.modified : 0);
  if (key === 'name') {
    a.sort((x, y) => String(x.name || '').localeCompare(String(y.name || ''), 'tr'));
  } else if (key === 'status') {
    const si = (r) => STATUS.indexOf((r.meta && r.meta.status) || 'taslak');
    a.sort((x, y) => si(x) - si(y) || mod(y) - mod(x));
  } else {
    a.sort((x, y) => mod(y) - mod(x));
  }
  return a;
}

/* ---------- Çalışma alanı sınıfı ---------- */

class Workspace {
  constructor(dir) {
    if (!dir || typeof dir !== 'string') throw new Error('Çalışma klasörü yolu gerekli');
    this.dir = dir;
    this.projectsDir = path.join(dir, 'projects');
    this.catalogPath = path.join(dir, 'catalog.json');
    fs.mkdirSync(this.projectsDir, { recursive: true });
  }

  _proj(id) { return path.join(this.projectsDir, `${id}.molview`); }
  _thumb(id) { return path.join(this.projectsDir, `${id}.png`); }

  async _writeAtomic(file, data) {
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    await fsp.writeFile(tmp, data);
    await fsp.rename(tmp, file);
  }

  async _projectIds() {
    let names = [];
    try { names = await fsp.readdir(this.projectsDir); } catch { return []; }
    return names
      .filter((n) => n.endsWith('.molview'))
      .map((n) => n.slice(0, -'.molview'.length))
      .filter(isValidId);
  }

  async _readCatalog() {
    try { return JSON.parse(await fsp.readFile(this.catalogPath, 'utf8')); } catch { return null; }
  }

  async _writeCatalog(list) {
    await this._writeAtomic(this.catalogPath, JSON.stringify(list, null, 0));
  }

  async _record(id) {
    const p = this._proj(id);
    const [stat, text] = await Promise.all([fsp.stat(p), fsp.readFile(p, 'utf8')]);
    let base;
    try { base = recordFromProject(text); } catch { base = { name: 'Adsız proje', meta: validMeta(), created: null }; }
    let thumb = null;
    try { await fsp.access(this._thumb(id)); thumb = `${id}.png`; } catch { /* önizleme yok */ }
    return { id, file: `${id}.molview`, name: base.name, meta: base.meta, created: base.created, modified: stat.mtimeMs, size: stat.size, thumb };
  }

  async _upsert(id) {
    const rec = await this._record(id);
    const cat = (await this._readCatalog()) || [];
    const i = cat.findIndex((r) => r && r.id === id);
    if (i >= 0) cat[i] = rec; else cat.push(rec);
    await this._writeCatalog(cat);
    return rec;
  }

  // projects/ taranarak catalog.json yeniden kurulur.
  async rebuild() {
    const ids = await this._projectIds();
    const list = [];
    for (const id of ids) { try { list.push(await this._record(id)); } catch { /* bozuk dosya atlanır */ } }
    await this._writeCatalog(list);
    return list;
  }

  // Katalog, diskteki dosyalarla tutarlıysa onu, değilse yeniden kurulanı döndürür.
  async list() {
    const ids = await this._projectIds();
    const cat = await this._readCatalog();
    if (!Array.isArray(cat)) return this.rebuild();
    const catIds = cat.map((r) => r && r.id).filter(Boolean);
    const same = catIds.length === ids.length && new Set(ids).size === new Set([...ids, ...catIds]).size;
    return same ? cat : this.rebuild();
  }

  async info() {
    const list = await this.list();
    return { dir: this.dir, count: list.length };
  }

  async read(id) {
    if (!isValidId(id)) throw new Error('Geçersiz proje kimliği');
    return fsp.readFile(this._proj(id), 'utf8');
  }

  async _writeThumb(id, thumbDataUrl) {
    if (thumbDataUrl === undefined) return; // dokunma
    if (!thumbDataUrl) { try { await fsp.unlink(this._thumb(id)); } catch { /* yok */ } return; }
    const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(thumbDataUrl));
    if (!m) return;
    await this._writeAtomic(this._thumb(id), Buffer.from(m[1], 'base64'));
  }

  // Yeni proje veya mevcut projeyi güncelle. id yoksa üretilir. Dosyaya ad+meta gömülür.
  async save({ id, name, text, meta, thumbDataUrl } = {}) {
    if (typeof text !== 'string' || !text) throw new Error('Proje içeriği boş');
    if (Buffer.byteLength(text, 'utf8') > MAX_BYTES) throw new Error('Proje çok büyük (200 MB sınırı).');
    let json;
    try { json = JSON.parse(text); } catch { throw new Error('Proje içeriği geçerli JSON değil'); }
    if (!json || json.format !== 'molview-project') throw new Error('MolView projesi değil');
    const pid = isValidId(id) ? id : crypto.randomUUID();
    if (name != null) json.name = String(name).slice(0, 140);
    else if (!json.name) json.name = 'Adsız proje';
    json.meta = validMeta(meta != null ? meta : json.meta);
    await this._writeAtomic(this._proj(pid), JSON.stringify(json));
    await this._writeThumb(pid, thumbDataUrl);
    return this._upsert(pid);
  }

  // Dosya içindeki JSON'u okuyup kısmi alanları (name/meta) güncelle, katalogu tazele.
  async _patch(id, patch) {
    if (!isValidId(id)) throw new Error('Geçersiz proje kimliği');
    const text = await fsp.readFile(this._proj(id), 'utf8');
    const json = JSON.parse(text);
    if (patch.name !== undefined) json.name = String(patch.name || '').slice(0, 140) || 'Adsız proje';
    if (patch.meta !== undefined) json.meta = validMeta(patch.meta);
    await this._writeAtomic(this._proj(id), JSON.stringify(json));
    return this._upsert(id);
  }

  rename({ id, name }) { return this._patch(id, { name }); }
  updateMeta({ id, meta }) { return this._patch(id, { meta }); }

  async duplicate(id) {
    if (!isValidId(id)) throw new Error('Geçersiz proje kimliği');
    const json = JSON.parse(await fsp.readFile(this._proj(id), 'utf8'));
    json.name = `${(json.name && String(json.name)) || 'Proje'} (kopya)`.slice(0, 140);
    json.saved = new Date().toISOString();
    const nid = crypto.randomUUID();
    await this._writeAtomic(this._proj(nid), JSON.stringify(json));
    try { await fsp.copyFile(this._thumb(id), this._thumb(nid)); } catch { /* önizleme yok */ }
    return this._upsert(nid);
  }

  async delete(id) {
    if (!isValidId(id)) throw new Error('Geçersiz proje kimliği');
    await fsp.unlink(this._proj(id)).catch(() => {});
    await fsp.unlink(this._thumb(id)).catch(() => {});
    const cat = (await this._readCatalog()) || [];
    await this._writeCatalog(cat.filter((r) => r && r.id !== id));
    return true;
  }

  // Dış bir .molview metnini çalışma alanına yeni proje olarak al.
  async importText(text, name) {
    return this.save({ text, name: name || null });
  }
}

module.exports = { Workspace, STATUS, isValidId, validMeta, safeBase, recordFromProject, matchQuery, sortRecords, MAX_BYTES };
