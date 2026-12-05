/*
 * Model dosyası indirme ve içe aktarma: kaldığı yerden sürdürme (HTTP Range), boyut + SHA-256 doğrulama,
 * yarım dosya (.part) yalnızca doğrulama geçince asıl ada taşınır. fetch dışarıdan verilir
 * (ana süreçte Electron net.fetch → sistem vekil sunucu ayarlarını kullanır; testte yerel sunucu).
 */
'use strict';
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const PROGRESS_MS = 250;
const STALL_MS = 45000; // bu süre veri gelmezse bağlantı takılmış sayılır
const BACKOFF_S = [2, 5, 10, 20, 30, 30, 60, 60]; // yeniden deneme bekleme süreleri (kaldığı yerden sürer)

function abortError() {
  const e = new Error('İndirme durduruldu');
  e.name = 'AbortError';
  return e;
}

// Yeniden denenmeyecek hatalar (doğrulama, boyut, istemci hatası)
function fatal(msg) {
  const e = new Error(msg);
  e.fatal = true;
  return e;
}

// promise'i süre sınırı ve iptal ile yarıştır (takılan bağlantıda sonsuza dek beklenmesin)
function guard(promise, { ms, signal, onTimeout }) {
  return new Promise((resolve, reject) => {
    let t = null;
    const cleanup = () => { if (t) clearTimeout(t); if (signal) signal.removeEventListener('abort', onAbort); };
    const onAbort = () => { cleanup(); reject(abortError()); };
    if (signal) {
      if (signal.aborted) { reject(abortError()); return; }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    if (ms) t = setTimeout(() => { cleanup(); if (onTimeout) onTimeout(); reject(new Error('Bağlantı yanıt vermiyor (veri gelmedi)')); }, ms);
    promise.then((v) => { cleanup(); resolve(v); }, (e) => { cleanup(); reject(e); });
  });
}

// Var olan dosyanın (yarım indirme) özetini akışla hesapla; hash nesnesini döndür
async function hashExisting(file, hash, { signal, onProgress, total } = {}) {
  let done = 0;
  let last = 0;
  await new Promise((resolve, reject) => {
    const rs = fs.createReadStream(file, { highWaterMark: 4 * 1024 * 1024 });
    const onAbort = () => { rs.destroy(abortError()); };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    rs.on('data', (b) => {
      hash.update(b);
      done += b.length;
      const now = Date.now();
      if (onProgress && now - last > PROGRESS_MS) { last = now; onProgress({ phase: 'verify', done, total }); }
    });
    rs.on('error', (e) => { if (signal) signal.removeEventListener('abort', onAbort); reject(e); });
    rs.on('end', () => { if (signal) signal.removeEventListener('abort', onAbort); resolve(); });
  });
  return done;
}

/**
 * url → dest. { size, sha256, fetch, signal, onProgress({phase:'download'|'verify', done, total, speed}) }
 * Dönüş: dest. Hata: boyut/özet uyuşmazlığı, ağ hatası, AbortError.
 */
async function download(url, dest, { size, sha256, fetch: fetchImpl = globalThis.fetch, signal, onProgress, stallMs = STALL_MS } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('İndirme için ağ işlevi yok');
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  const part = `${dest}.part`;
  const hash = crypto.createHash('sha256');
  let have = 0;
  try {
    const st = await fsp.stat(part);
    if (size && st.size > size) await fsp.rm(part, { force: true });
    else have = st.size;
  } catch { /* yarım dosya yok */ }
  if (have > 0) have = await hashExisting(part, hash, { signal, onProgress, total: size });

  if (!size || have < size) {
    const headers = have > 0 ? { Range: `bytes=${have}-` } : {};
    // İç iptal: dış iptal ya da takılma bekçisi isteği keser
    const inner = new AbortController();
    const onOuter = () => inner.abort();
    if (signal) { if (signal.aborted) throw abortError(); signal.addEventListener('abort', onOuter, { once: true }); }
    const res = await guard(fetchImpl(url, { headers, signal: inner.signal, redirect: 'follow' }), { ms: stallMs, signal, onTimeout: () => inner.abort() })
      .catch((e) => { if (signal) signal.removeEventListener('abort', onOuter); throw e; });
    if (have > 0 && res.status === 200) {
      // Sunucu kaldığı yerden vermedi: baştan başla
      if (signal) signal.removeEventListener('abort', onOuter);
      inner.abort();
      await fsp.rm(part, { force: true });
      return download(url, dest, { size, sha256, fetch: fetchImpl, signal, onProgress, stallMs });
    }
    if (res.status === 416 && have > 0) {
      // Yarım dosya sunucudakinden farklı/büyük: baştan
      if (signal) signal.removeEventListener('abort', onOuter);
      await fsp.rm(part, { force: true });
      throw new Error('Yarım dosya geçersizdi; baştan indirilecek');
    }
    if (!(res.status === 200 || res.status === 206)) {
      if (signal) signal.removeEventListener('abort', onOuter);
      const msg = `Sunucu yanıtı: ${res.status}`;
      throw res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429 ? fatal(msg) : new Error(msg);
    }
    if (!res.body) { if (signal) signal.removeEventListener('abort', onOuter); throw new Error('Boş yanıt'); }
    const out = fs.createWriteStream(part, { flags: have > 0 ? 'a' : 'w' });
    const outDone = new Promise((resolve, reject) => { out.on('finish', resolve); out.on('error', reject); });
    let done = have;
    let last = 0;
    let lastBytes = done;
    let lastT = Date.now();
    let speed = 0;
    const reader = res.body.getReader();
    try {
      for (;;) {
        if (signal && signal.aborted) throw abortError();
        const { value, done: end } = await guard(reader.read(), { ms: stallMs, signal, onTimeout: () => inner.abort() });
        if (end) break;
        const buf = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
        hash.update(buf);
        done += buf.length;
        if (size && done > size) throw fatal('Dosya beklenenden büyük');
        if (!out.write(buf)) await new Promise((r) => out.once('drain', r));
        const now = Date.now();
        if (now - last > PROGRESS_MS) {
          const dt = (now - lastT) / 1000;
          if (dt >= 1) { speed = (done - lastBytes) / dt; lastBytes = done; lastT = now; }
          last = now;
          if (onProgress) onProgress({ phase: 'download', done, total: size || 0, speed });
        }
      }
    } catch (e) {
      try { reader.cancel().catch(() => {}); } catch { /* yoksay */ }
      inner.abort();
      out.end();
      await outDone.catch(() => {});
      if (signal && signal.aborted) throw abortError();
      throw e;
    } finally {
      if (signal) signal.removeEventListener('abort', onOuter);
    }
    out.end();
    await outDone;
    void res; // yanıt nesnesi akış bitene dek canlı kalsın (çöp toplayıcı ağ akışını erken kapatmasın)
    have = done;
  }
  if (size && have !== size) throw new Error(`Dosya eksik indi (${have} / ${size} bayt)`);
  const hex = hash.digest('hex');
  if (sha256 && hex !== sha256) {
    await fsp.rm(part, { force: true });
    throw fatal('Dosya doğrulanamadı (SHA-256 uyuşmuyor); bozuk indirme silindi, yeniden deneyin.');
  }
  await fsp.rename(part, dest);
  if (onProgress) onProgress({ phase: 'done', done: have, total: size || have });
  return dest;
}

// İptal edilebilir bekleme
function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) { reject(abortError()); return; }
    const t = setTimeout(() => { if (signal) signal.removeEventListener('abort', onAbort); resolve(); }, ms);
    const onAbort = () => { clearTimeout(t); reject(abortError()); };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * download() + bağlantı koparsa / takılırsa kaldığı yerden otomatik yeniden deneme.
 * onProgress ayrıca {phase:'retry', attempt, max, wait, message} alır.
 */
async function downloadWithRetry(url, dest, opts = {}) {
  const backoff = opts.backoff || BACKOFF_S;
  for (let attempt = 0; ; attempt++) {
    try {
      return await download(url, dest, opts);
    } catch (e) {
      if (e.name === 'AbortError' || e.fatal || attempt >= backoff.length) throw e;
      const wait = backoff[attempt];
      if (opts.onProgress) opts.onProgress({ phase: 'retry', attempt: attempt + 1, max: backoff.length, wait, message: String(e.message || e) });
      await sleep(wait * 1000, opts.signal);
    }
  }
}

// GGUF dosyası mı? (ilk 4 bayt "GGUF")
async function isGguf(file) {
  const fh = await fsp.open(file, 'r');
  try {
    const b = Buffer.alloc(4);
    await fh.read(b, 0, 4, 0);
    return b.toString('latin1') === 'GGUF';
  } finally {
    await fh.close();
  }
}

/**
 * Elle getirilen model dosyasını içe aktar: kopyalarken özet hesaplanır; katalogdaki bir modelle
 * eşleşmezse kopya silinir. match(sha256) → katalog girdisi | null. Dönüş: { entry, dest }.
 */
async function importFile(src, dir, { match, signal, onProgress } = {}) {
  if (!(await isGguf(src))) throw new Error('Seçilen dosya bir model dosyası (GGUF) değil.');
  const st = await fsp.stat(src);
  await fsp.mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `.import-${process.pid}-${Date.now()}.part`);
  const hash = crypto.createHash('sha256');
  let done = 0;
  let last = 0;
  try {
    await new Promise((resolve, reject) => {
      const rs = fs.createReadStream(src, { highWaterMark: 8 * 1024 * 1024 });
      const ws = fs.createWriteStream(tmp);
      const fail = (e) => { rs.destroy(); ws.destroy(); reject(e); };
      const onAbort = () => fail(abortError());
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
      rs.on('data', (b) => {
        hash.update(b);
        done += b.length;
        const now = Date.now();
        if (onProgress && now - last > PROGRESS_MS) { last = now; onProgress({ phase: 'import', done, total: st.size }); }
        if (!ws.write(b)) { rs.pause(); ws.once('drain', () => rs.resume()); }
      });
      rs.on('error', fail);
      ws.on('error', fail);
      rs.on('end', () => ws.end());
      ws.on('finish', () => { if (signal) signal.removeEventListener('abort', onAbort); resolve(); });
    });
    const hex = hash.digest('hex');
    const entry = match ? match(hex) : null;
    if (!entry) throw new Error('Bu dosya desteklenen modellerden biri değil (doğrulama özeti eşleşmedi).');
    const dest = path.join(dir, entry.file);
    await fsp.rm(dest, { force: true });
    await fsp.rename(tmp, dest);
    if (onProgress) onProgress({ phase: 'done', done, total: st.size });
    return { entry, dest };
  } catch (e) {
    await fsp.rm(tmp, { force: true }).catch(() => {});
    throw e;
  }
}

module.exports = { download, downloadWithRetry, importFile, isGguf };
