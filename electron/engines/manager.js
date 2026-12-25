/*
 * Hesap motoru paketi yöneticisi — isteğe bağlı indirilen kuantum kimya motorlarını kurar, doğrular,
 * günceller ve kaldırır.
 *
 * Electron'a bağımlı DEĞİLDİR (birim testleri sahte paket ve yerel sunucuyla doğrudan sınar); ana süreç
 * userData, ağ işlevi ve manifestle örnekler (electron/engines/index.js).
 *
 * Disk düzeni (<dir> = userData/engines):
 *   <dir>/<packVersion>/            açılmış paket (python, ikililer, LICENSES, molview-ready.json)
 *   <dir>/downloads/<dosya>.part     yarım indirme (kaldığı yerden sürer)
 *   <dir>/.kurulum-<n>/              açılmakta olan paket; sınama geçince <packVersion> adını alır
 * Kurulum aşamaları: download → verify → extract → unpack → selftest → ready.
 * Yarım kurulum hiçbir zaman "hazır" görünmez: hazır işareti (molview-ready.json) en son, adlandırmadan
 * sonra yazılır.
 */
'use strict';
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { EventEmitter } = require('node:events');

const READY = 'molview-ready.json';
const HEADROOM = 300 * 1024 * 1024; // açma ve geçici dosyalar için pay

function platformKey(platform = process.platform, arch = process.arch) {
  const os = platform === 'win32' ? 'win' : platform === 'darwin' ? 'mac' : platform === 'linux' ? 'linux' : null;
  const a = arch === 'x64' ? 'x64' : arch === 'arm64' ? 'arm64' : null;
  return os && a ? `${os}-${a}` : null;
}

function pythonIn(dir, platform = process.platform) {
  return platform === 'win32' ? path.join(dir, 'python.exe') : path.join(dir, 'bin', 'python');
}

function gb(n) {
  return (n / 1024 ** 3).toFixed(1).replace('.', ',');
}

function err(code, message, extra = {}) {
  const e = new Error(message);
  e.code = code;
  Object.assign(e, extra);
  return e;
}

async function sha256File(file, { signal, onProgress } = {}) {
  const total = (await fsp.stat(file)).size;
  const h = crypto.createHash('sha256');
  let done = 0;
  let last = 0;
  await new Promise((resolve, reject) => {
    const s = fs.createReadStream(file, { highWaterMark: 4 * 1024 * 1024 });
    const onAbort = () => s.destroy(err('ABORT', 'Kurulum durduruldu'));
    if (signal) {
      if (signal.aborted) return onAbort();
      signal.addEventListener('abort', onAbort, { once: true });
    }
    s.on('data', (c) => {
      h.update(c);
      done += c.length;
      const now = Date.now();
      if (onProgress && now - last > 250) { last = now; onProgress({ phase: 'verify', done, total }); }
    });
    s.on('error', reject);
    s.on('end', resolve);
  });
  return h.digest('hex');
}

async function dirSize(dir) {
  let total = 0;
  const stack = [dir];
  while (stack.length) {
    const d = stack.pop();
    let ents = [];
    try { ents = await fsp.readdir(d, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) { try { total += (await fsp.lstat(p)).size; } catch { /* yoksay */ } }
    }
  }
  return total;
}

class EngineManager extends EventEmitter {
  /**
   * @param {object} o
   * @param {string} o.dir           paket kök klasörü (userData/engines)
   * @param {object|null} o.manifest {packVersion, minPack, driver, assets:{<plat>:{file,url,sha256,size,unpacked,packVersion?}}}
   *                                 dosyadaki packVersion yalnız o platformda yenilenen paketin sürümüdür (ötekiler yeniden kurmaz)
   * @param {string} o.driverDir     hesap sürücüsü klasörü (run.py)
   * @param {Function} [o.download]  (url, dest, opts) → Promise; varsayılan electron/ai/download.downloadParallel
   * @param {Function} [o.fetch]     ağ işlevi (indirmeye geçirilir)
   * @param {Function} [o.resolveUrl]
   * @param {Function} [o.freeBytes] (dir) → bayt | null
   * @param {Function} [o.command]   (kind, dir) → [exe, args]  kind: 'selftest' | 'capabilities' | 'unpack'
   * @param {string} [o.platform] [o.arch]
   * @param {string} [o.tar]         tar programı
   * @param {object} [o.log]
   * @param {Function} [o.busy]      () → süren hesap var mı (varken eski paketin klasörü silinmez)
   * @param {string|null} [o.bundled] uygulamayla gelen paket arşivi (kurulumla birlikte; ilk açılışta kendiliğinden kurulur)
   */
  constructor(o) {
    super();
    this.dir = o.dir;
    this.manifest = o.manifest || null;
    this.driverDir = o.driverDir;
    this.downloadFn = o.download || require('../ai/download').downloadParallel;
    this.fetch = o.fetch;
    this.resolveUrl = o.resolveUrl || null;
    this.freeBytes = o.freeBytes || (() => null);
    this.platform = o.platform || process.platform;
    this.arch = o.arch || process.arch;
    this.tar = o.tar || defaultTar(this.platform);
    this.commandFn = o.command || null;
    this.log = o.log || { info() {}, warn() {} };
    this.job = null; // { ac, phase, progress, child }
    this.capCache = null;
    this.lastError = null;
    this.bundled = o.bundled || null;
    this.busy = o.busy || (() => false);
    this.autoRunning = false;
  }

  /** Uygulamayla gelen arşiv (varsa ve bu bilgisayarın paketiyse). */
  bundledArchive() {
    const a = this.asset();
    if (!this.bundled || !a) return null;
    try { return fs.statSync(this.bundled).size === a.size ? this.bundled : null; } catch { return null; }
  }

  /**
   * İlk açılışta (ya da uygulama güncellemesi daha yeni bir paket getirdiğinde) uygulamayla gelen arşivden
   * kendiliğinden kurar. Aynı arşiv iki kez başarısız olduysa yeniden denemez (Ayarlar'dan elle kurulabilir).
   */
  autoInstall() {
    if (this.job || process.env.MOLVIEW_ENGINE_PYTHON) return { skipped: 'busy' };
    const file = this.bundledArchive();
    if (!file) return { skipped: 'nobundle' };
    const st = this.status();
    if (st.state === 'ready' && !st.updateAvailable) {
      // Hesap sürerken yenilenen paketin eskisi o sırada bırakılmıştı: şimdi kaldır
      if (st.installed) this._cleanup(st.installed.version, null).catch(() => {});
      return { skipped: 'ready' };
    }
    const a = this.asset();
    const mark = path.join(this.dir, '.otomatik-kurulum.json');
    let prev = {};
    try { prev = JSON.parse(fs.readFileSync(mark, 'utf8')) || {}; } catch { /* yok */ }
    if (prev.sha256 === a.sha256 && prev.failures >= 2) return { skipped: 'failed' };
    const r = this.install({ source: 'file', file, auto: true });
    if (!r.started) return { skipped: 'busy' };
    this.autoRunning = true;
    this.once('end', (e) => {
      this.autoRunning = false;
      try {
        fs.mkdirSync(this.dir, { recursive: true });
        const failures = e && e.error ? (prev.sha256 === a.sha256 ? (prev.failures || 0) : 0) + 1 : 0;
        fs.writeFileSync(mark, JSON.stringify({ sha256: a.sha256, failures, at: new Date().toISOString(), error: (e && e.error) || null }));
      } catch { /* yoksay */ }
    });
    return { started: true, promise: r.promise };
  }

  plat() { return platformKey(this.platform, this.arch); }

  /** Bu bilgisayar için geçerli paket sürümü (platformun kendi sürümü varsa o). */
  packVersion() {
    const a = this.asset();
    return (a && a.packVersion) || (this.manifest && this.manifest.packVersion) || null;
  }

  asset() {
    const m = this.manifest;
    return (m && m.assets && m.assets[this.plat()]) || null;
  }

  python(dir) { return pythonIn(dir, this.platform); }

  command(kind, dir) {
    if (this.commandFn) return this.commandFn(kind, dir);
    const py = this.python(dir);
    const run = path.join(this.driverDir, 'run.py');
    if (kind === 'selftest') return [py, ['-I', run, '--selftest']];
    if (kind === 'selftest-full') return [py, ['-I', run, '--selftest', '--full']];
    if (kind === 'capabilities') return [py, ['-I', run, '--capabilities']];
    if (kind === 'unpack') {
      if (this.platform === 'win32') {
        const exe = path.join(dir, 'Scripts', 'conda-unpack.exe');
        return fs.existsSync(exe) ? [exe, []] : null;
      }
      const script = path.join(dir, 'bin', 'conda-unpack');
      return fs.existsSync(script) ? [py, [script]] : null;
    }
    throw new Error(`bilinmeyen komut: ${kind}`);
  }

  /** Kurulu paket: {version, dir, info} — hazır işareti olan en yeni sürüm klasörü. */
  installed() {
    let names = [];
    try { names = fs.readdirSync(this.dir); } catch { return null; }
    const vers = names.filter((n) => /^\d+$/.test(n)).map(Number).sort((a, b) => b - a);
    for (const v of vers) {
      const d = path.join(this.dir, String(v));
      try {
        const info = JSON.parse(fs.readFileSync(path.join(d, READY), 'utf8'));
        if (fs.existsSync(this.python(d))) return { version: v, dir: d, info };
      } catch { /* hazır değil */ }
    }
    return null;
  }

  /** Hesap için kullanılacak Python (kurulu ve uyumlu paket yoksa null). */
  pythonPath() {
    if (process.env.MOLVIEW_ENGINE_PYTHON) return process.env.MOLVIEW_ENGINE_PYTHON;
    const inst = this.installed();
    if (!inst) return null;
    const min = (this.manifest && this.manifest.minPack) || 0;
    return inst.version >= min ? this.python(inst.dir) : null;
  }

  /** Paketteki bir ikili (xtb, mopac) — hızlı kart Mac'te bunu kullanır. */
  binary(name) {
    const inst = this.installed();
    if (!inst) return null;
    const cands = this.platform === 'win32'
      ? [path.join(inst.dir, 'Library', 'bin', `${name}.exe`)]
      : [path.join(inst.dir, 'bin', name)];
    return cands.find((c) => fs.existsSync(c)) || null;
  }

  shareDir(name) {
    const inst = this.installed();
    if (!inst) return null;
    const cands = this.platform === 'win32'
      ? [path.join(inst.dir, 'Library', 'share', name), path.join(inst.dir, 'share', name)]
      : [path.join(inst.dir, 'share', name)];
    return cands.find((c) => fs.existsSync(c)) || null;
  }

  status() {
    const asset = this.asset();
    const inst = this.installed();
    const m = this.manifest || {};
    const out = {
      platform: this.plat(),
      available: !!asset,
      packVersion: this.packVersion(),
      download: asset ? { size: asset.size, unpacked: asset.unpacked || null, file: asset.file } : null,
      installed: inst ? { version: inst.version, path: inst.dir, installedAt: inst.info.installedAt || null, size: inst.info.size || null } : null,
      external: !!process.env.MOLVIEW_ENGINE_PYTHON,
      job: this.job ? { phase: this.job.phase, progress: this.job.progress || null, auto: !!this.job.auto } : null,
      bundled: !!this.bundledArchive(),
      error: this.lastError,
    };
    if (this.job) out.state = 'installing';
    else if (out.external) out.state = 'ready';
    else if (inst && inst.version >= (m.minPack || 0)) out.state = 'ready';
    else if (inst) out.state = 'outdated';
    else if (!asset) out.state = 'unavailable';
    else out.state = 'none';
    out.updateAvailable = !!(inst && asset && out.packVersion && inst.version < out.packVersion);
    return out;
  }

  _phase(phase, progress) {
    if (!this.job) return;
    this.job.phase = phase;
    this.job.progress = progress || null;
    this.emit('progress', { phase, ...(progress || {}) });
  }

  _run(cmd, { timeoutMs = 10 * 60 * 1000, cwd } = {}) {
    const [exe, args, extraEnv] = cmd;
    return new Promise((resolve, reject) => {
      const env = { ...process.env, ...(extraEnv || {}) };
      delete env.PYTHONPATH;
      delete env.PYTHONHOME;
      env.OMP_NUM_THREADS = '1';
      const child = spawn(exe, args, { cwd, env, windowsHide: true });
      if (this.job) this.job.child = child;
      let out = '';
      let errTxt = '';
      child.stdout.on('data', (d) => { out += d; if (out.length > 2e6) out = out.slice(-2e6); });
      child.stderr.on('data', (d) => { errTxt += d; if (errTxt.length > 2e5) errTxt = errTxt.slice(-2e5); });
      const t = setTimeout(() => { try { child.kill(); } catch { /* yoksay */ } }, timeoutMs);
      child.on('error', (e) => { clearTimeout(t); reject(e); });
      child.on('close', (code, signal) => {
        clearTimeout(t);
        if (this.job && this.job.child === child) this.job.child = null;
        resolve({ code, signal, out, err: errTxt });
      });
    });
  }

  _aborted() {
    if (this.job && this.job.ac.signal.aborted) throw err('ABORT', 'Kurulum durduruldu');
  }

  _checkSpace(needDownload) {
    const asset = this.asset();
    fs.mkdirSync(this.dir, { recursive: true });
    const need = needDownload + ((asset && asset.unpacked) || (asset ? asset.size * 4 : 0)) + HEADROOM;
    const free = this.freeBytes(this.dir);
    if (free != null && free < need) {
      throw err('E_DISK', `Diskte yeterli yer yok: hesap motorları için ${gb(need)} GB gerekiyor, ${gb(free)} GB boş.`);
    }
  }

  /**
   * Kurulumu başlatır (arka planda). source: 'net' (manifestteki adresten) | 'file' (elle getirilen arşiv).
   * İlerleme 'progress', sonuç 'end' olayıyla gelir: {ok} | {cancelled} | {error, code}.
   */
  install({ source = 'net', file = null, auto = false } = {}) {
    if (this.job) return { busy: true };
    const asset = this.asset();
    if (!asset) throw err('E_UNAVAILABLE', 'Bu bilgisayar için hesap motoru paketi yok.');
    const ac = new AbortController();
    this.job = { ac, phase: 'start', progress: null, child: null, auto };
    this.lastError = null;
    const work = path.join(this.dir, `.kurulum-${Date.now()}`);
    const p = (async () => {
      try {
        let archive = file;
        if (source === 'file') {
          if (!file) throw err('E_INPUT', 'Paket dosyası seçilmedi.');
          this._checkSpace(0);
          this._phase('verify', { done: 0, total: asset.size });
          const sum = await sha256File(file, { signal: ac.signal, onProgress: (x) => this._phase('verify', x) });
          if (sum !== asset.sha256) throw err('E_PACKFILE', 'Bu dosya bu bilgisayar için hesap motoru paketi değil ya da bozuk (doğrulama tutmadı).');
        } else {
          const dl = path.join(this.dir, 'downloads');
          archive = path.join(dl, asset.file);
          let have = 0;
          try { have = fs.statSync(`${archive}.part`).size; } catch { /* yok */ }
          this._checkSpace(Math.max(0, asset.size - have));
          this._phase('download', { done: have, total: asset.size });
          await this.downloadFn(asset.url, archive, {
            size: asset.size, sha256: asset.sha256, signal: ac.signal, fetch: this.fetch, resolveUrl: this.resolveUrl,
            onProgress: (x) => this._phase(x.phase === 'done' ? 'verify' : x.phase || 'download', x),
          });
        }
        this._aborted();
        // Açma: geçici klasöre; sistem tar'ı (Windows 10+ tar.exe .tar.gz açar)
        await fsp.rm(work, { recursive: true, force: true });
        await fsp.mkdir(work, { recursive: true });
        this._phase('extract');
        const tx = await this._run([this.tar, ['-xzf', archive, '-C', work]], { timeoutMs: 30 * 60 * 1000 });
        this._aborted();
        if (tx.code !== 0) throw err('E_EXTRACT', `Paket açılamadı: ${(tx.err || '').trim().slice(-300) || `çıkış kodu ${tx.code}`}`);
        if (!fs.existsSync(this.python(work))) throw err('E_PACKFILE', 'Paket beklenen düzende değil (Python bulunamadı).');
        // Yol düzeltme (conda-unpack): başarısızsa sınama karar verir
        const un = this.command('unpack', work);
        if (un) {
          this._phase('unpack');
          const r = await this._run(un, { timeoutMs: 10 * 60 * 1000, cwd: work });
          if (r.code !== 0) this.log.warn(`[motor] yol düzeltme uyarısı: ${(r.err || '').slice(-300)}`);
        }
        this._aborted();
        // Öz sınama
        this._phase('selftest');
        const st = await this._run(this.command('selftest', work), { timeoutMs: 5 * 60 * 1000 });
        this._aborted();
        let res = null;
        try { res = JSON.parse(st.out.trim().split('\n').pop()); } catch { /* aşağıda */ }
        if (!res || !res.ok) {
          const why = res ? (res.tests || []).filter((t) => !t.ok).map((t) => `${t.name}: ${t.error || `${t.value} ≠ ${t.ref}`}`).join('; ') : (st.err || '').trim().slice(-400);
          throw err('E_SELFTEST', `Hesap motoru sınaması başarısız: ${why || 'bilinmeyen neden'}`);
        }
        // Yerine koy: aynı sürüm klasörü varsa (bozuk/yarım) önce kaldır
        const ver = this.packVersion() || 1;
        const final = path.join(this.dir, String(ver));
        await fsp.rm(final, { recursive: true, force: true });
        await fsp.rename(work, final);
        const size = await dirSize(final);
        await fsp.writeFile(path.join(final, READY), JSON.stringify({ packVersion: ver, sha256: asset.sha256, installedAt: new Date().toISOString(), size, selftest: res.tests }, null, 1));
        // Eski sürümler ve indirilen arşiv
        await this._cleanup(ver, source === 'net' ? archive : null);
        this.capCache = null;
        this.job = null;
        this.emit('end', { ok: true });
      } catch (e) {
        await fsp.rm(work, { recursive: true, force: true }).catch(() => {});
        const cancelled = e.name === 'AbortError' || e.code === 'ABORT' || ac.signal.aborted;
        this.job = null;
        if (cancelled) this.emit('end', { cancelled: true });
        else {
          this.lastError = { code: e.code || 'E_INSTALL', message: String(e.message || e) };
          this.log.warn(`[motor] kurulum başarısız: ${this.lastError.message}`);
          this.emit('end', { error: this.lastError.message, code: this.lastError.code });
        }
      }
    })();
    this.job.promise = p;
    return { started: true, promise: p };
  }

  cancel() {
    if (!this.job) return false;
    this.job.ac.abort();
    if (this.job.child) { try { this.job.child.kill(); } catch { /* yoksay */ } }
    return true;
  }

  async _cleanup(keep, archive) {
    let names = [];
    try { names = await fsp.readdir(this.dir); } catch { return; }
    const busy = this.busy();
    for (const n of names) {
      // Süren hesap eski paketin Python'unu kullanıyor olabilir: o klasör sonraki açılışta silinir
      if ((/^\d+$/.test(n) && Number(n) !== keep && !busy) || n.startsWith('.kurulum-')) {
        await fsp.rm(path.join(this.dir, n), { recursive: true, force: true }).catch(() => {});
      }
    }
    if (archive) {
      await fsp.rm(archive, { force: true }).catch(() => {});
      await fsp.rm(`${archive}.part`, { force: true }).catch(() => {});
      await fsp.rm(`${archive}.part.json`, { force: true }).catch(() => {});
    }
  }

  async uninstall() {
    if (this.job) throw err('E_BUSY', 'Kurulum sürerken kaldırılamaz.');
    const names = await fsp.readdir(this.dir).catch(() => []);
    for (const n of names) await fsp.rm(path.join(this.dir, n), { recursive: true, force: true }).catch(() => {});
    this.capCache = null;
    this.lastError = null;
    return { ok: true };
  }

  /** Sürücünün yetenek raporu (önbellekli). Kurulu paket yoksa null. */
  async capabilities({ refresh = false } = {}) {
    if (this.capCache && !refresh) return this.capCache;
    const py = this.pythonPath();
    if (!py) return null;
    const cmd = this.commandFn ? this.commandFn('capabilities', path.dirname(path.dirname(py))) : [py, ['-I', path.join(this.driverDir, 'run.py'), '--capabilities']];
    const r = await this._run(cmd, { timeoutMs: 120000 });
    try {
      this.capCache = JSON.parse(r.out.trim().split('\n').pop());
    } catch {
      this.capCache = null;
    }
    return this.capCache;
  }
}

function defaultTar(platform) {
  if (platform === 'win32') {
    const sys = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
    if (fs.existsSync(sys)) return sys;
  }
  return 'tar';
}

module.exports = { EngineManager, platformKey, pythonIn, sha256File, READY };
