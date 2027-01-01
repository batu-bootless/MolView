/*
 * Bileşik kaydının "İlaç ve tıbbi bilgiler" ve "Spektral bilgi" bölümlerini getirir ve önbelleğe alır.
 *
 * Ağ isteği ana süreçten yapılır (sayfanın içerik güvenliği kurallarına takılmaz) ve sonuç
 * userData/onbellek altında saklanır: bir kez bakılan bileşik internetsizken de açılır.
 *   onbellek/bilgi/<tür>-<no>.json     kayıt bölümü (JSON)
 *   onbellek/gorsel/<sha256>.<uzantı>  spektrum görselleri (telifli olabilir: yeniden dağıtılmaz,
 *                                      yalnız kullanıcının kendi bilgisayarında tutulur)
 * Toplam boyut üst sınırı aşılınca en eski dosyalar silinir (LRU). Kurulum klasörüne hiç yazılmaz.
 *
 *   register({ ipcMain, app, net, log, getSettings }) → { get, image, clear, size }
 * IPC: facts:get {cid, kind, refresh} · facts:image {url} · facts:clear · facts:size
 */
'use strict';
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const BASE = process.env.MOLVIEW_FACTS_BASE || 'https://pubchem.ncbi.nlm.nih.gov';
const HEADINGS = {
  drug: 'Drug and Medication Information',
  spectra: 'Spectral Information',
};
const MAX_JSON = 24 * 1024 * 1024;        // tek kayıt bölümü
const MAX_IMAGE = 8 * 1024 * 1024;        // tek görsel
const IMAGE_HOST = 'pubchem.ncbi.nlm.nih.gov';          // kayıtlardaki görsel adreslerinin sunucusu
const IMAGE_PATH = /^\/(image|rest\/pug_view\/data\/key)\//;  // yalnız görsel uçları
const TIMEOUT = 20000;
const FRESH_DAYS = 30;                    // bu süreden eski önbellek tazelenir
const MIN_GAP = 400;                      // iki istek arası en az bekleme (ms)
const DEFAULT_CAP = 250 * 1024 * 1024;    // önbellek üst sınırı
const EXT = { 'image/png': '.png', 'image/svg+xml': '.svg', 'image/svg': '.svg', 'image/jpeg': '.jpg', 'image/gif': '.gif' };

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const isCid = (v) => Number.isInteger(Number(v)) && Number(v) > 0 && Number(v) < 1e12;

function register({ ipcMain, app, net, log = () => {}, getSettings = () => ({}) }) {
  const root = () => path.join(app.getPath('userData'), 'onbellek');
  const dirOf = (what) => path.join(root(), what);
  let last = 0;
  let chain = Promise.resolve();

  async function ensure(dir) { await fsp.mkdir(dir, { recursive: true }); }

  /** İstekleri sıraya dizer ve aralarına en az MIN_GAP koyar (kaynağa kibar davranış). */
  function queued(fn) {
    const run = chain.then(async () => {
      const wait = Math.max(0, MIN_GAP - (Date.now() - last));
      if (wait) await new Promise((r) => setTimeout(r, wait));
      try { return await fn(); } finally { last = Date.now(); }
    });
    chain = run.catch(() => {});
    return run;
  }

  const fetcher = (url, opts) => (net && net.fetch ? net.fetch(url, opts) : fetch(url, opts));

  async function download(url, limit) {
    return queued(async () => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
      try {
        const res = await fetcher(url, { signal: ctrl.signal, headers: { accept: '*/*' } });
        if (!res.ok) {
          const e = new Error(res.status === 404 ? 'Bu bileşik için kayıt yok.' : `Kaynak yanıt vermedi (${res.status}).`);
          e.status = res.status;
          throw e;
        }
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > limit) throw new Error('Gelen veri beklenenden büyük.');
        return { buf, type: String(res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase() };
      } finally { clearTimeout(timer); }
    });
  }

  /* ------------------------------------------------------------------ önbellek */

  async function readCache(file) {
    try {
      const st = await fsp.stat(file);
      const text = await fsp.readFile(file, 'utf8');
      return { text, mtime: st.mtimeMs };
    } catch { return null; }
  }

  async function writeCache(file, data) {
    try {
      await ensure(path.dirname(file));
      const tmp = `${file}.${process.pid}.tmp`;
      await fsp.writeFile(tmp, data);
      await fsp.rename(tmp, file);
    } catch (e) { log(`önbelleğe yazılamadı: ${e.message}`); }
  }

  /** Dosyaları tarar; boyut ve en eski kullanım sırasını verir. */
  async function scan() {
    const out = [];
    for (const what of ['bilgi', 'gorsel']) {
      let names = [];
      try { names = await fsp.readdir(dirOf(what)); } catch { names = []; }
      for (const n of names) {
        if (n.endsWith('.tmp')) continue;
        const file = path.join(dirOf(what), n);
        try { const st = await fsp.stat(file); if (st.isFile()) out.push({ file, size: st.size, at: st.mtimeMs }); } catch { /* atla */ }
      }
    }
    return out;
  }

  async function size() {
    const files = await scan();
    return { bytes: files.reduce((a, f) => a + f.size, 0), count: files.length, dir: root() };
  }

  /** Üst sınır aşıldıysa en eskiden başlayarak siler. */
  async function trim() {
    const cap = Number(getSettings().factsCacheMB || 0) > 0 ? Number(getSettings().factsCacheMB) * 1024 * 1024 : DEFAULT_CAP;
    const files = await scan();
    let total = files.reduce((a, f) => a + f.size, 0);
    if (total <= cap) return 0;
    files.sort((a, b) => a.at - b.at);
    let removed = 0;
    for (const f of files) {
      if (total <= cap * 0.9) break;
      try { await fsp.unlink(f.file); total -= f.size; removed += 1; } catch { /* atla */ }
    }
    return removed;
  }

  async function clear() {
    let n = 0;
    for (const f of await scan()) { try { await fsp.unlink(f.file); n += 1; } catch { /* atla */ } }
    return { removed: n };
  }

  /* ------------------------------------------------------------------ bölümler ve görseller */

  async function get({ cid, kind, refresh } = {}) {
    const heading = HEADINGS[String(kind)];
    if (!heading) throw new Error('Bilinmeyen bölüm.');
    if (!isCid(cid)) throw new Error('Geçersiz bileşik numarası.');
    const file = path.join(dirOf('bilgi'), `${kind}-${Number(cid)}.json`);
    const cached = await readCache(file);
    const stale = !cached || Date.now() - cached.mtime > FRESH_DAYS * 864e5;
    if (cached && !stale && !refresh) {
      try { return { json: JSON.parse(cached.text), fromCache: true, fetchedAt: cached.mtime }; } catch { /* bozuksa yeniden getirilir */ }
    }
    if (getSettings().online === false && !refresh) {
      if (cached) { try { return { json: JSON.parse(cached.text), fromCache: true, fetchedAt: cached.mtime, offline: true }; } catch { /* düş */ } }
      const e = new Error('Çevrimiçi kaynaklar Ayarlar\'da kapalı.');
      e.offline = true;
      throw e;
    }
    const url = `${BASE}/rest/pug_view/data/compound/${Number(cid)}/JSON?heading=${encodeURIComponent(heading)}`;
    let got;
    try {
      got = await download(url, MAX_JSON);
    } catch (e) {
      if (cached) { try { return { json: JSON.parse(cached.text), fromCache: true, fetchedAt: cached.mtime, warning: e.message }; } catch { /* düş */ } }
      throw e;
    }
    const text = got.buf.toString('utf8');
    let json;
    try { json = JSON.parse(text); } catch { throw new Error('Kaynaktan beklenen veri gelmedi.'); }
    if (json && json.Fault) throw new Error('Bu bileşik için kayıt yok.');
    await writeCache(file, text);
    await trim();
    return { json, fromCache: false, fetchedAt: Date.now() };
  }

  /* Görsel yalnız kayıt kaynağının görsel ucundan alınır; adres her zaman temel adrese göre kurulur,
     böylece kayıttaki adres başka bir sunucuyu gösteriyorsa istek oraya gitmez. */
  async function image({ url } = {}) {
    const u = String(url || '');
    let parsed = null;
    try { parsed = new URL(u); } catch { throw new Error('Geçersiz adres.'); }
    if (!/^https?:$/i.test(parsed.protocol)) throw new Error('Bu adresten görsel alınmaz.');
    if (!IMAGE_PATH.test(parsed.pathname)) throw new Error('Bu adresten görsel alınmaz.');
    const base = new URL(BASE);
    const sameHost = parsed.hostname.toLowerCase() === base.hostname.toLowerCase();
    if (!sameHost && parsed.hostname.toLowerCase() !== IMAGE_HOST) throw new Error('Bu adresten görsel alınmaz.');
    const target = sameHost ? u : `${base.origin}${parsed.pathname}${parsed.search}`;
    const key = sha(u);
    let names = [];
    try { names = await fsp.readdir(dirOf('gorsel')); } catch { names = []; }
    const hit = names.find((n) => n.startsWith(key) && !n.endsWith('.tmp'));
    if (hit) {
      const file = path.join(dirOf('gorsel'), hit);
      try {
        const buf = await fsp.readFile(file);
        await fsp.utimes(file, new Date(), new Date()).catch(() => {});
        return { bytes: buf, mime: mimeOf(path.extname(hit)), fromCache: true };
      } catch { /* yeniden indirilir */ }
    }
    if (getSettings().online === false) {
      const e = new Error('Çevrimiçi kaynaklar Ayarlar\'da kapalı.');
      e.offline = true;
      throw e;
    }
    const got = await download(target, MAX_IMAGE);
    if (!/^image\//.test(got.type)) throw new Error('Gelen veri görsel değil.');
    await writeCache(path.join(dirOf('gorsel'), key + (EXT[got.type] || '.png')), got.buf);
    await trim();
    return { bytes: got.buf, mime: got.type, fromCache: false };
  }

  const mimeOf = (ext) => Object.keys(EXT).find((m) => EXT[m] === ext) || 'image/png';

  /* ------------------------------------------------------------------ IPC */

  if (ipcMain) {
    ipcMain.handle('facts:get', (_e, opts) => get(opts || {}));
    ipcMain.handle('facts:image', async (_e, opts) => {
      const r = await image(opts || {});
      return { mime: r.mime, bytes: r.bytes, fromCache: r.fromCache };
    });
    ipcMain.handle('facts:clear', () => clear());
    ipcMain.handle('facts:size', () => size());
  }
  return { get, image, clear, size, trim, scan, BASE, HEADINGS };
}

module.exports = { register, HEADINGS, BASE };
