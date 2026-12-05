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

function abortError() {
  const e = new Error('İndirme durduruldu');
  e.name = 'AbortError';
  return e;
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
async function download(url, dest, { size, sha256, fetch: fetchImpl = globalThis.fetch, signal, onProgress } = {}) {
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
    const res = await fetchImpl(url, { headers, signal, redirect: 'follow' });
    if (have > 0 && res.status === 200) {
      // Sunucu kaldığı yerden vermedi: baştan başla
      await fsp.rm(part, { force: true });
      return download(url, dest, { size, sha256, fetch: fetchImpl, signal, onProgress });
    }
    if (!(res.status === 200 || res.status === 206)) throw new Error(`Sunucu yanıtı: ${res.status}`);
    if (!res.body) throw new Error('Boş yanıt');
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
        const { value, done: end } = await reader.read();
        if (end) break;
        const buf = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
        hash.update(buf);
        done += buf.length;
        if (size && done > size) throw new Error('Dosya beklenenden büyük');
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
      try { reader.cancel(); } catch { /* yoksay */ }
      out.end();
      await outDone.catch(() => {});
      if (signal && signal.aborted) throw abortError();
      throw e;
    }
    out.end();
    await outDone;
    have = done;
  }
  if (size && have !== size) throw new Error(`Dosya boyutu uyuşmuyor (${have} / ${size} bayt)`);
  const hex = hash.digest('hex');
  if (sha256 && hex !== sha256) {
    await fsp.rm(part, { force: true });
    throw new Error('Dosya doğrulanamadı (SHA-256 uyuşmuyor); bozuk indirme silindi, yeniden deneyin.');
  }
  await fsp.rename(part, dest);
  if (onProgress) onProgress({ phase: 'done', done: have, total: size || have });
  return dest;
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

module.exports = { download, importFile, isGguf };
