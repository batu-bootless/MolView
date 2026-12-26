'use strict';
/**
 * Hesap motorları — ana süreç bağlantısı.
 *
 * Motor paketi (Python + kuantum kimya bileşenleri) arşiv olarak uygulamayla gelir (resources/qm-engine) ve
 * ilk açılışta kendiliğinden kullanıcı klasörüne kurulur. Arşiv yoksa Ayarlar'dan indirilir ya da elle
 * getirilen arşivden kurulur. Uygulama yalnızca hesap sürücüsünü (qm-driver) ve hangi paketin
 * hangi adreste olduğunu söyleyen engines/manifest.json'ı taşır.
 *
 * Testler için ortam değişkenleri:
 *   MOLVIEW_ENGINES_DIR       kurulum klasörü (varsayılan userData/engines)
 *   MOLVIEW_ENGINES_MANIFEST  manifest yolu (varsayılan uygulama içindeki engines/manifest.json)
 *   MOLVIEW_ENGINES_FILE      "Paket dosyasından kur" seçim penceresi yerine bu dosya
 *   MOLVIEW_ENGINE_PYTHON     kurulu paket yerine bu Python (geliştirici)
 *   MOLVIEW_ENGINES_BUNDLED   uygulamayla gelen arşiv yerine bu dosya (test)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EngineManager } = require('./manager');
const { freeBytes } = require('../update-paths');

let manager = null;

function appRoot() {
  return path.join(__dirname, '..', '..');
}

function readManifest() {
  const p = process.env.MOLVIEW_ENGINES_MANIFEST || path.join(appRoot(), 'engines', 'manifest.json');
  try {
    const m = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (!m || typeof m !== 'object' || !m.assets) return null;
    // Testte yerel arşiv adresi manifest klasörüne göre yazılabilir
    for (const a of Object.values(m.assets)) {
      if (a && a.url && !/^[a-z]+:\/\//i.test(a.url)) a.url = new URL(`file://${path.resolve(path.dirname(p), a.url)}`).href;
    }
    return m;
  } catch {
    return null;
  }
}

function driverDir(app) {
  if (app && app.isPackaged) return path.join(process.resourcesPath, 'qm-driver');
  return path.join(appRoot(), 'engines', 'driver');
}

/** Kaynak varsayılanları: iş parçacığı = çekirdek − 1 (en çok 8), bellek = RAM'in yarısı (en çok 32 GB). */
function resourceDefaults() {
  const cores = Math.max(1, (os.cpus() || []).length || 1);
  const threads = Math.max(1, Math.min(8, cores - 1));
  const memMB = Math.max(1000, Math.min(32768, Math.floor(os.totalmem() / 1024 / 1024 / 2)));
  return { cores, threads, memMB, totalMB: Math.floor(os.totalmem() / 1024 / 1024) };
}

/** Ayarlardan etkin kaynaklar (0 = kendiliğinden). */
function resources(settings) {
  const d = resourceDefaults();
  const s = settings || {};
  const threads = s.qmThreads > 0 ? Math.min(s.qmThreads, d.cores) : d.threads;
  const memMB = s.qmMemMB > 0 ? Math.min(s.qmMemMB, d.totalMB) : d.memMB;
  return { threads, memMB, jobs: Math.max(1, Math.min(4, s.qmJobs || 1)), tempDir: s.qmTempDir || '' };
}

/** file:// adresli test manifesti için basit kopyalayıcı (indirme işlevi yerine). */
async function fileDownload(url, dest, opts) {
  const src = new URL(url);
  const from = decodeURIComponent(src.pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  const { sha256File } = require('./manager');
  await fs.promises.mkdir(path.dirname(dest), { recursive: true });
  const total = fs.statSync(from).size;
  if (opts.onProgress) opts.onProgress({ phase: 'download', done: 0, total });
  await fs.promises.copyFile(from, dest);
  if (opts.signal && opts.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
  if (opts.sha256) {
    const sum = await sha256File(dest, { signal: opts.signal });
    if (sum !== opts.sha256) {
      await fs.promises.rm(dest, { force: true });
      throw new Error('İndirilen dosya doğrulanamadı (sha256 uyuşmuyor)');
    }
  }
  if (opts.onProgress) opts.onProgress({ phase: 'done', done: total, total });
}

function register({ ipcMain, app, net, dialog, shell, getWin, getSettings, log }) {
  const dir = process.env.MOLVIEW_ENGINES_DIR || path.join(app.getPath('userData'), 'engines');
  const manifest = readManifest();
  const { downloadParallel } = require('../ai/download');

  // Yönlendirilen indirme adresi (tek HEAD isteği) — parçalar her seferinde asıl sunucuya uğramasın
  const resolveUrl = (u) => new Promise((resolve) => {
    let settled = false;
    let req = null;
    const finish = (v) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { if (req) req.abort(); } catch { /* yoksay */ }
      resolve(v);
    };
    const timer = setTimeout(() => finish(null), 15000);
    try {
      req = net.request({ url: u, method: 'HEAD', redirect: 'manual' });
      req.on('redirect', (_s, _m, to) => finish(to || null));
      req.on('response', (res) => { res.on('data', () => {}); res.on('error', () => {}); finish(null); });
      req.on('error', () => finish(null));
      req.end();
    } catch { finish(null); }
  });

  // Uçtan uca testlerde gerçek Python yerine sahte sürücü (Node betiği) çalışır
  const fake = process.env.MOLVIEW_TEST && process.env.MOLVIEW_ENGINES_FAKE_DRIVER;
  const command = fake ? (kind, d) => (kind === 'unpack' ? null : [process.execPath, [fake, kind, d], { ELECTRON_RUN_AS_NODE: '1' }]) : null;

  const asset = manifest && manifest.assets && manifest.assets[require('./manager').platformKey()];
  const bundled = process.env.MOLVIEW_ENGINES_BUNDLED
    || (app.isPackaged && asset ? path.join(process.resourcesPath, 'qm-engine', asset.file) : null);

  manager = new EngineManager({
    dir,
    manifest,
    bundled,
    driverDir: driverDir(app),
    command,
    download: (url, dest, opts) => (/^file:/i.test(url) ? fileDownload(url, dest, opts) : downloadParallel(url, dest, opts)),
    fetch: (u, o) => net.fetch(u, o),
    resolveUrl,
    freeBytes,
    // Sıra yöneticisi motorlardan sonra kurulur: soru sorulduğu anda bakılır
    busy: () => { const q = require('../qm').getQueue(); return !!q && q.active(); },
    log: { info: (t) => log && log.info && log.info(t), warn: (t) => log && log.warn && log.warn(t) },
  });

  const send = (ch, payload) => {
    const w = getWin();
    if (w && !w.isDestroyed()) w.webContents.send(ch, payload);
  };
  // İlerleme en çok saniyede ~5 kez gönderilir; evre değişimi hemen gider
  let lastSent = 0;
  let lastPhase = '';
  manager.on('progress', (p) => {
    const now = Date.now();
    if (p.phase === lastPhase && now - lastSent < 200) return;
    lastSent = now;
    lastPhase = p.phase;
    send('engines:progress', p);
  });
  manager.on('end', (r) => {
    lastPhase = '';
    send('engines:progress', { phase: 'end', ...r, status: manager.status() });
  });

  /** Ayarlardaki öğrenmeli kuvvet alanı modeli; arayüze yalnız adı ve seçili olduğu bilgisi gider. */
  const mlModelInfo = () => {
    const st = getSettings();
    if (!st.qmMlModel) return { selected: false };
    let exists = true;
    try { fs.accessSync(st.qmMlModel); } catch { exists = false; }
    return { selected: true, exists, name: st.qmMlModelName || path.basename(st.qmMlModel), backend: st.qmMlBackend || 'auto' };
  };

  const withResources = (st) => ({ ...st, resources: resources(getSettings()), defaults: resourceDefaults(), mlModel: mlModelInfo() });

  ipcMain.handle('engines:status', () => withResources(manager.status()));
  ipcMain.handle('engines:capabilities', async (_e, opts) => {
    try { return await manager.capabilities(opts || {}); } catch { return null; }
  });
  ipcMain.handle('engines:install', async (_e, opts) => {
    const o = opts || {};
    try {
      if (o.source === 'file') {
        let file = process.env.MOLVIEW_ENGINES_FILE || null;
        if (!file) {
          const r = await dialog.showOpenDialog(getWin(), {
            title: getSettings().language === 'en' ? 'Choose the engine package file' : 'Hesap motoru paket dosyasını seçin',
            properties: ['openFile'],
            filters: [{ name: getSettings().language === 'en' ? 'Engine package' : 'Motor paketi', extensions: ['gz', 'tgz'] }],
          });
          if (r.canceled || !r.filePaths.length) return { canceled: true };
          file = r.filePaths[0];
        }
        const r = manager.install({ source: 'file', file });
        return { started: !!r.started, busy: !!r.busy };
      }
      const r = manager.install({ source: 'net' });
      return { started: !!r.started, busy: !!r.busy };
    } catch (e) {
      return { error: String(e.message || e), code: e.code || 'E_INSTALL' };
    }
  });
  ipcMain.handle('engines:cancel', () => manager.cancel());
  ipcMain.handle('engines:uninstall', async () => {
    try { return await manager.uninstall(); } catch (e) { return { error: String(e.message || e), code: e.code || 'E_UNINSTALL' }; }
  });
  ipcMain.handle('engines:open-dir', async () => {
    const inst = manager.installed();
    const target = inst ? inst.dir : dir;
    try { fs.mkdirSync(target, { recursive: true }); } catch { /* yoksay */ }
    if (shell && !process.env.MOLVIEW_TEST) await shell.openPath(target);
    return target;
  });
  // Öğrenmeli kuvvet alanı modeli: kullanıcı kendi model klasörünü gösterir (ağırlık uygulamayla gelmez)
  ipcMain.handle('engines:choose-model', async () => {
    const en = getSettings && getSettings().language === 'en';
    let dirPath = process.env.MOLVIEW_ML_MODEL_DIR || null; // deneme: pencere açmadan hazır klasör
    if (!dirPath) {
      const r = await dialog.showOpenDialog(getWin(), {
        title: en ? 'Choose the model folder' : 'Model klasörünü seçin',
        properties: ['openDirectory'],
      });
      if (r.canceled || !r.filePaths.length) return null;
      dirPath = r.filePaths[0];
    }
    let names = [];
    try { names = fs.readdirSync(dirPath).slice(0, 2000); } catch {
      return { error: en ? 'Folder cannot be read.' : 'Klasör okunamadı.' };
    }
    let desc = {};
    if (names.includes('mlpot.json')) {
      try { desc = JSON.parse(fs.readFileSync(path.join(dirPath, 'mlpot.json'), 'utf8')) || {}; } catch { desc = {}; }
    }
    const onnx = names.some((n) => n.toLowerCase().endsWith('.onnx'));
    if (!onnx && !(desc.import && desc.factory)) {
      return { error: en
        ? 'No model found in this folder: it needs an .onnx file, or an mlpot.json describing how to load it.'
        : 'Bu klasörde model bulunamadı: ya bir .onnx dosyası ya da yüklemeyi anlatan bir mlpot.json gerekir.' };
    }
    return {
      path: dirPath,
      backend: desc.import && desc.factory ? 'ase' : 'onnx',
      name: String(desc.name || path.basename(dirPath)).slice(0, 80),
      license: desc.license ? String(desc.license).slice(0, 200) : '',
    };
  });

  ipcMain.handle('engines:choose-temp', async () => {
    const r = await dialog.showOpenDialog(getWin(), { properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths.length) return null;
    // Kurulum klasörü her güncellemede silinip yeniden yazılır: geçici klasör oraya konamaz
    const safety = require('../data-safety');
    if (safety.isInside(r.filePaths[0], safety.currentInstallDir(app))) {
      const en = getSettings && getSettings().language === 'en';
      await dialog.showMessageBox(getWin(), { type: 'warning', message: en ? 'This folder is inside the MolView installation folder, which is deleted on every update. Choose another folder.' : 'Bu klasör MolView’in kurulu olduğu klasörün içinde ve her güncellemede silinir. Başka bir klasör seçin.' });
      return null;
    }
    return r.filePaths[0];
  });

  // İlk açılışta uygulamayla gelen paketten kendiliğinden kurulum (pencere açıldıktan biraz sonra)
  if (!(process.env.MOLVIEW_TEST && !process.env.MOLVIEW_ENGINES_BUNDLED)) {
    Promise.resolve(app.whenReady()).then(() => setTimeout(() => {
      try {
        const r = manager.autoInstall();
        if (r.started && log && log.info) log.info('[motor] uygulamayla gelen paket kuruluyor');
      } catch (e) { if (log && log.warn) log.warn(`[motor] kendiliğinden kurulum başlamadı: ${e.message}`); }
    }, Number(process.env.MOLVIEW_ENGINES_AUTO_DELAY || 4000)));
  }

  return manager;
}

function getManager() {
  return manager;
}

/** Yalnızca testler için: ana süreç dışında yöneticiyi elle bağlar. */
function setManager(m) {
  manager = m;
}

module.exports = { register, getManager, setManager, resources, resourceDefaults, readManifest };
