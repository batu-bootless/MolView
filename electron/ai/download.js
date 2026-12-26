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

// Diske yazılamadı (dolu, izin yok…): yeniden denenmez, nedeni açıkça söylenir
function diskError(err) {
  if (err && err.fatal) return err;
  const code = err && err.code;
  if (code === 'ENOSPC') return fatal('Diskte yer kalmadı; model dosyası yazılamıyor. Sürücüde yer açıp yeniden İndir deyin, kaldığı yerden sürer.');
  return fatal(`Model dosyası diske yazılamadı (${code || (err && err.message) || err}).`);
}

// promise'i süre sınırı ve iptal ile yarıştır (takılan bağlantıda sonsuza dek beklenmesin)
function guard(promise, { ms, signal, onTimeout }) {
  return new Promise((resolve, reject) => {
    let t = null;
    const cleanup = () => { if (t) clearTimeout(t); if (signal) signal.removeEventListener('abort', onAbort); };
    const onAbort = () => { cleanup(); reject(abortError()); };
    if (signal) {
      // Durdur, söz verilen işlem başladıktan hemen sonra basıldıysa: sözün kendi hatası da yutulur,
      // yoksa iptal hatası sahipsiz kalır (unhandledRejection)
      if (signal.aborted) { promise.then(() => {}, () => {}); reject(abortError()); return; }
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
        if (!out.write(buf)) {
          // Disk dolarsa 'drain' hiç gelmez: hata da beklenir (yoksa indirme sonsuza dek takılır)
          await new Promise((r, j) => {
            const ok = () => { out.off('error', bad); r(); };
            const bad = (err) => { out.off('drain', ok); j(diskError(err)); };
            out.once('drain', ok);
            out.once('error', bad);
          });
        }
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
  const partSize = async () => { try { return (await fsp.stat(`${dest}.part`)).size; } catch { return 0; } };
  for (let attempt = 0; ; attempt++) {
    const before = await partSize();
    try {
      return await download(url, dest, opts);
    } catch (e) {
      if (e.name === 'AbortError' || e.fatal) throw e;
      if ((await partSize()) > before) attempt = 0; // ilerleme olduysa deneme sayacı baştan
      if (attempt >= backoff.length) throw e;
      const wait = backoff[attempt];
      if (opts.onProgress) opts.onProgress({ phase: 'retry', attempt: attempt + 1, max: backoff.length, wait, message: String(e.message || e) });
      await sleep(wait * 1000, opts.signal);
    }
  }
}

/* ---------- Çok bağlantılı, parçalı indirme ----------
 * Dosya CHUNK boyutunda parçalara bölünür; CONNECTIONS bağlantı aynı anda sıradaki parçaları indirir.
 * - Bir bağlantı takılırsa (SEG_STALL_MS veri yok) yalnızca o parça kaldığı yerden yeniden istenir;
 *   diğerleri sürer. Deneme sayısı sınırsızdır; ancak IDLE_FAIL_MS boyunca hiç veri gelmezse durur.
 * - İlerleme <dosya>.part.json'a yazılır: uygulama kapansa da kaldığı yerden sürer. Eski tek bağlantılı
 *   yarım dosya (.part, json yok) baştan ardışık kısım olarak sayılır.
 * - SHA-256, baştan kesintisiz inen kısım büyüdükçe arka planda hesaplanır (yeniden denemelerde dosya
 *   baştan okunmaz). Yönlendirilen indirme adresi saklanır, süresi dolarsa asıl adres yeniden çözülür.
 * - Sunucu parçalı indirmeyi desteklemiyorsa tek bağlantılı indirmeye düşer. */
const CHUNK = 16 * 1024 * 1024;
const CONNECTIONS = 4;
const SEG_STALL_MS = 20000;
const IDLE_FAIL_MS = 5 * 60 * 1000;
const SEG_BACKOFF_S = [1, 2, 4, 8, 15, 30];

async function readState(file, size, chunk, n) {
  try {
    const s = JSON.parse(await fsp.readFile(file, 'utf8'));
    if (s && s.size === size && s.chunk === chunk && Array.isArray(s.done) && s.done.length === n) {
      return s.done.map((v) => Math.max(0, Math.floor(Number(v) || 0)));
    }
  } catch { /* durum dosyası yok ya da bozuk */ }
  return null;
}

async function downloadParallel(url, dest, opts = {}) {
  const {
    size, sha256, fetch: fetchImpl = globalThis.fetch, signal, onProgress,
    connections = CONNECTIONS, chunkSize = CHUNK, stallMs = SEG_STALL_MS, idleMs = IDLE_FAIL_MS, backoff = SEG_BACKOFF_S,
    resolveUrl = null, // (url) → Promise<yönlendirilen adres | null>; parçalar her seferinde asıl sunucuya uğramasın
  } = opts;
  if (!size || size <= chunkSize || connections < 2) return downloadWithRetry(url, dest, opts);
  if (typeof fetchImpl !== 'function') throw new Error('İndirme için ağ işlevi yok');
  if (signal && signal.aborted) throw abortError();
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  const part = `${dest}.part`;
  const stateFile = `${part}.json`;
  const n = Math.ceil(size / chunkSize);
  const len = (i) => Math.min(chunkSize, size - i * chunkSize);

  let partSize = -1;
  try { partSize = (await fsp.stat(part)).size; } catch { /* yok */ }
  if (partSize > size) { await fsp.rm(part, { force: true }); partSize = -1; }
  let done = partSize >= 0 ? await readState(stateFile, size, chunkSize, n) : null;
  if (!done) {
    const have = Math.max(0, partSize);
    done = Array.from({ length: n }, (_, i) => Math.max(0, Math.min(len(i), have - i * chunkSize)));
  }
  for (let i = 0; i < n; i++) done[i] = Math.min(done[i], len(i), Math.max(0, partSize - i * chunkSize));
  const fh = await fsp.open(part, partSize >= 0 ? 'r+' : 'w+');

  let total = done.reduce((s, v) => s + v, 0);
  let lastByteAt = Date.now();
  let dirty = false;
  let failure = null;
  let cdnUrl = null; // yönlendirme sonrası indirme adresi
  let resolving = null;
  const refreshCdn = () => {
    if (!resolveUrl || resolving) return resolving;
    resolving = Promise.resolve()
      .then(() => resolveUrl(url))
      .then((u) => { if (u && u !== url) cdnUrl = u; }, () => {})
      .finally(() => { resolving = null; });
    return resolving;
  };
  const inner = new AbortController();
  const onOuter = () => inner.abort();
  if (signal) {
    signal.addEventListener('abort', onOuter, { once: true });
    // Durdur, klasör ve yarım dosya hazırlanırken basıldıysa olay kaçmıştır: bağlantılar hiç açılmadan durur
    if (signal.aborted) inner.abort();
  }

  // --- Sıralı özet: baştan kesintisiz inen kısım ---
  const hash = crypto.createHash('sha256');
  let hashed = 0;
  let hashing = null;
  let hashError = null;
  const hbuf = Buffer.allocUnsafe(4 * 1024 * 1024);
  const prefix = () => {
    let p = 0;
    for (let i = 0; i < n; i++) { if (done[i] < len(i)) return p + done[i]; p += len(i); }
    return p;
  };
  const pumpHash = () => {
    if (hashing) return hashing;
    hashing = (async () => {
      try {
        for (;;) {
          const target = prefix();
          if (hashed >= target || hashError) break;
          const { bytesRead } = await fh.read(hbuf, 0, Math.min(hbuf.length, target - hashed), hashed);
          if (!bytesRead) throw new Error('Yarım dosya okunamadı');
          hash.update(hbuf.subarray(0, bytesRead));
          hashed += bytesRead;
        }
      } catch (e) { hashError = hashError || e; }
    })().finally(() => { hashing = null; });
    return hashing;
  };

  // Kayıtlar sıraya girer: bitişte süren bir kayıt, silinen durum dosyasını geri yazmasın
  let saving = Promise.resolve();
  const saveState = () => {
    saving = saving.then(async () => {
      if (!dirty) return;
      dirty = false;
      const tmp = `${stateFile}.tmp`;
      try {
        await fsp.writeFile(tmp, JSON.stringify({ size, chunk: chunkSize, done }));
        await fsp.rename(tmp, stateFile);
      } catch { dirty = true; }
    });
    return saving;
  };

  // --- İlerleme ---
  let lastT = Date.now();
  let lastBytes = total;
  let speed = 0;
  let downloading = true;
  const tick = () => {
    if (!onProgress) return;
    const now = Date.now();
    const dt = (now - lastT) / 1000;
    if (dt >= 1) { speed = (total - lastBytes) / dt; lastBytes = total; lastT = now; }
    if (!downloading) onProgress({ phase: 'verify', done: hashed, total: size });
    else if (now - lastByteAt > 10000) onProgress({ phase: 'retry', done: total, total: size, attempt: 0, max: 0, message: 'Bağlantı yavaş ya da koptu' });
    else onProgress({ phase: 'download', done: total, total: size, speed });
  };
  const progressTimer = setInterval(tick, PROGRESS_MS);
  const stateTimer = setInterval(saveState, 2000);

  // --- Parçalar ---
  let cursor = 0;
  const take = () => {
    for (; cursor < n; cursor++) if (done[cursor] < len(cursor)) return cursor++;
    return -1;
  };
  const stop = () => failure || abortError();

  async function getChunk(i) {
    let attempt = 0;
    let expired = 0;
    while (done[i] < len(i)) {
      if (inner.signal.aborted) throw stop();
      const start = i * chunkSize + done[i];
      const end = i * chunkSize + len(i) - 1;
      const before = done[i];
      const useUrl = cdnUrl || url;
      const ac = new AbortController();
      const onAll = () => ac.abort();
      inner.signal.addEventListener('abort', onAll, { once: true });
      try {
        const res = await guard(fetchImpl(useUrl, { headers: { Range: `bytes=${start}-${end}` }, signal: ac.signal, redirect: 'follow' }),
          { ms: stallMs, signal: inner.signal, onTimeout: () => ac.abort() });
        if (res.status === 200) {
          ac.abort();
          const e = new Error('Sunucu parçalı indirmeyi desteklemiyor');
          e.noRange = true;
          throw e;
        }
        if (res.status !== 206) {
          ac.abort();
          // İmzalı adresin süresi doldu: asıl adres yeniden çözülür. Asıl adres de süresi dolmuş adrese yönlendirebilir
          // (başka bir bağlantı az önce yenilemeyi başlattıysa), bu yüzden yönlendirilmiş yanıtlar da birkaç kez yeniden denenir.
          const redirected = useUrl !== url || (res.url && res.url !== url);
          if (redirected && res.status >= 400 && res.status < 500 && res.status !== 404 && expired < 4) {
            expired++;
            cdnUrl = null;
            await refreshCdn();
            continue;
          }
          const msg = `Sunucu yanıtı: ${res.status}`;
          throw res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429 ? fatal(msg) : new Error(msg);
        }
        const cr = res.headers && res.headers.get && res.headers.get('content-range');
        if (cr && !cr.startsWith(`bytes ${start}-`)) { ac.abort(); throw new Error('Sunucu yanlış aralık gönderdi'); }
        if (res.url && res.url !== url) cdnUrl = res.url;
        if (!res.body) throw new Error('Boş yanıt');
        const reader = res.body.getReader();
        try {
          while (done[i] < len(i)) {
            const { value, done: eof } = await guard(reader.read(), { ms: stallMs, signal: inner.signal, onTimeout: () => ac.abort() });
            if (eof) break;
            let buf = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
            const room = len(i) - done[i];
            if (buf.length > room) buf = buf.subarray(0, room);
            try {
              await fh.write(buf, 0, buf.length, i * chunkSize + done[i]);
            } catch (err) {
              throw diskError(err);
            }
            done[i] += buf.length;
            total += buf.length;
            lastByteAt = Date.now();
            dirty = true;
          }
        } finally {
          reader.cancel().catch(() => {});
        }
        void res; // yanıt nesnesi akış bitene dek canlı kalsın
        if (done[i] < len(i)) throw new Error('Bağlantı erken kapandı');
      } catch (e) {
        if (inner.signal.aborted) throw stop();
        if (e.fatal || e.noRange) throw e;
        if (done[i] > before) attempt = 0;
        if (Date.now() - lastByteAt > idleMs) throw new Error(`İnternet bağlantısı yok ya da çok yavaş (${Math.round(idleMs / 60000)} dakikadır veri gelmedi). Yeniden İndir dediğinizde kaldığı yerden sürer.`);
        const wait = backoff[Math.min(attempt, backoff.length - 1)];
        attempt++;
        await sleep(wait * 1000, inner.signal).catch(() => { throw stop(); });
      } finally {
        inner.signal.removeEventListener('abort', onAll);
        ac.abort();
      }
    }
  }

  async function worker() {
    for (let i = take(); i >= 0; i = take()) {
      await getChunk(i);
      pumpHash();
    }
  }

  const cleanup = async () => {
    clearInterval(progressTimer);
    clearInterval(stateTimer);
    if (signal) signal.removeEventListener('abort', onOuter);
    hashError = hashError || (downloading ? new Error('durdu') : null);
    while (hashing) await hashing; // eslint-disable-line no-await-in-loop
  };

  pumpHash(); // var olan yarım dosyanın özeti indirmeyle birlikte hesaplanır
  await refreshCdn();
  const remaining = done.filter((v, i) => v < len(i)).length;
  await Promise.all(Array.from({ length: Math.min(connections, remaining) }, () => worker().catch((e) => {
    if (!failure) { failure = e; inner.abort(); }
  })));

  if (failure) {
    downloading = true;
    await cleanup();
    await saveState();
    await fh.close().catch(() => {});
    if (failure.noRange) {
      await fsp.rm(stateFile, { force: true });
      await fsp.rm(part, { force: true });
      return downloadWithRetry(url, dest, opts);
    }
    if (signal && signal.aborted) throw abortError();
    throw failure;
  }

  // Tüm parçalar indi: kalan özet tamamlanır
  downloading = false;
  try {
    for (;;) {
      if (signal && signal.aborted) throw abortError();
      await pumpHash();
      if (hashError) throw hashError;
      if (hashed >= size) break;
      if (hashed >= prefix()) throw new Error(`Dosya eksik indi (${hashed} / ${size} bayt)`);
    }
  } catch (e) {
    clearInterval(progressTimer);
    clearInterval(stateTimer);
    if (signal) signal.removeEventListener('abort', onOuter);
    dirty = true;
    await saveState();
    await fh.close().catch(() => {});
    throw e;
  }
  clearInterval(progressTimer);
  clearInterval(stateTimer);
  if (signal) signal.removeEventListener('abort', onOuter);
  await saving;
  await fh.close();
  const hex = hash.digest('hex');
  if (sha256 && hex !== sha256) {
    await fsp.rm(part, { force: true });
    await fsp.rm(stateFile, { force: true });
    throw fatal('Dosya doğrulanamadı (SHA-256 uyuşmuyor); bozuk indirme silindi, yeniden deneyin.');
  }
  await fsp.rename(part, dest);
  await fsp.rm(stateFile, { force: true });
  await fsp.rm(`${stateFile}.tmp`, { force: true });
  if (onProgress) onProgress({ phase: 'done', done: size, total: size });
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

module.exports = { download, downloadWithRetry, downloadParallel, importFile, isGguf };
