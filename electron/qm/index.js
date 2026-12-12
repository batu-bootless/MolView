'use strict';
/**
 * Hesap işleri — ana süreç bağlantısı (IPC qm:*).
 *
 * İş klasörleri çalışma alanının .molview-data/calcs/ klasöründedir; böylece hesaplar projelerle
 * birlikte yedeklenir ve taşınır. Sürücü, kurulu motor paketinin Python'uyla çalışır.
 *
 * Testler için: MOLVIEW_TEST + MOLVIEW_QM_FAKE_DRIVER → sürücü yerine bu Node betiği çalışır.
 */
const path = require('node:path');
const fs = require('node:fs/promises');
const { JobQueue, isValidId } = require('./jobs');

const TPL_MAX = 100;
const TPL_MAX_BYTES = 256 * 1024;
/** Şablonları süzer: kimlik u-…, ad 1–80 karakter, kurulum düz nesne; en çok TPL_MAX tane. */
function cleanTemplates(list) {
  const out = [];
  const seen = new Set();
  for (const t of list) {
    if (!t || typeof t !== 'object') continue;
    const id = typeof t.id === 'string' ? t.id : '';
    const name = typeof t.name === 'string' ? t.name.trim().slice(0, 80) : '';
    if (!/^u-[\w-]{1,60}$/.test(id) || !name || seen.has(id)) continue;
    if (!t.setup || typeof t.setup !== 'object' || Array.isArray(t.setup)) continue;
    seen.add(id);
    out.push({ id, name, desc: typeof t.desc === 'string' ? t.desc.slice(0, 300) : '', setup: t.setup });
    if (out.length >= TPL_MAX) break;
  }
  return out;
}

let queue = null;

function register({ ipcMain, app, shell, dialog, getWin, getSettings, getWorkspaceDir, logActivity, engines, log }) {
  const fake = process.env.MOLVIEW_TEST && process.env.MOLVIEW_QM_FAKE_DRIVER;
  const driverRun = () => {
    const d = app && app.isPackaged ? path.join(process.resourcesPath, 'qm-driver') : path.join(__dirname, '..', '..', 'engines', 'driver');
    return path.join(d, 'run.py');
  };
  const command = (jobPath, { aux = false } = {}) => {
    const tail = aux ? ['--aux', jobPath] : [jobPath];
    if (fake) return [process.execPath, [fake, ...tail], { ELECTRON_RUN_AS_NODE: '1' }];
    const m = engines.getManager();
    const py = m && m.pythonPath();
    if (!py) return null;
    return [py, ['-I', driverRun(), ...tail], {}];
  };

  queue = new JobQueue({
    baseDir: () => path.join(getWorkspaceDir(), '.molview-data', 'calcs'),
    command,
    resources: () => engines.resources(getSettings()),
    app: app && app.getVersion ? app.getVersion() : '',
    user: () => (getSettings().userName || ''),
  });

  const send = (ch, payload) => {
    const w = getWin();
    if (w && !w.isDestroyed()) w.webContents.send(ch, payload);
  };
  // Olaylar arayüze tek kanaldan gider; SCF olayları saniyede en çok ~10 kez
  const lastScf = new Map();
  queue.on('progress', ({ id, ev }) => {
    if (ev.ev === 'scf') {
      const now = Date.now();
      if (now - (lastScf.get(id) || 0) < 100) return;
      lastScf.set(id, now);
    }
    send('qm-progress', { kind: 'event', id, ev });
  });
  queue.on('update', (row) => send('qm-progress', { kind: 'update', row }));
  queue.on('aux', ({ id, ev }) => send('qm-progress', { kind: 'aux', id, ev }));
  queue.on('removed', ({ id }) => send('qm-progress', { kind: 'removed', id }));
  queue.on('log', (t) => log && log.warn && log.warn(`[hesap] ${t}`));
  queue.on('submitted', ({ id, title, label }) => logActivity && logActivity({ type: 'calc', action: 'submit', title, detail: label, ref: { calc: id } }));
  queue.on('finished', async ({ id, status, error }) => {
    lastScf.delete(id);
    if (!logActivity) return;
    let title = '';
    let label = '';
    try { const st = await queue._state(id); title = (st && st.title) || ''; label = (st && st.label) || ''; } catch { /* yoksay */ }
    const action = status === 'done' ? 'done' : status === 'cancelled' ? 'cancel' : 'error';
    logActivity({ type: 'calc', action, title, detail: action === 'error' && error ? `${label} · ${error.code}` : label, ref: { calc: id } });
  });

  const wrap = (fn) => async (_e, ...args) => {
    try { return await fn(...args); } catch (e) { return { error: String(e.message || e), code: e.code || 'E_INTERNAL' }; }
  };
  const idOk = (id) => {
    if (!isValidId(id)) throw Object.assign(new Error('Geçersiz hesap kimliği'), { code: 'E_INPUT' });
    return id;
  };

  ipcMain.handle('qm:submit', wrap((spec) => queue.submit(spec)));
  ipcMain.handle('qm:cancel', wrap((id) => queue.cancel(idOk(id))));
  ipcMain.handle('qm:resume', wrap((id) => queue.resume(idOk(id))));
  ipcMain.handle('qm:list', wrap(() => queue.list()));
  // Kullanıcı hesap şablonları (userData/calc-templates.json): bilgisayara özgüdür, çalışma alanından bağımsız
  const tplPath = () => path.join(app.getPath('userData'), 'calc-templates.json');
  ipcMain.handle('qm:templates', wrap(async () => {
    try {
      const list = JSON.parse(await fs.readFile(tplPath(), 'utf8'));
      return cleanTemplates(Array.isArray(list) ? list : []);
    } catch (e) {
      if (e.code === 'ENOENT') return [];
      throw Object.assign(new Error('Şablon dosyası okunamadı'), { code: 'E_INPUT' });
    }
  }));
  ipcMain.handle('qm:saveTemplates', wrap(async (list) => {
    if (!Array.isArray(list)) throw Object.assign(new Error('Geçersiz şablon listesi'), { code: 'E_INPUT' });
    const clean = cleanTemplates(list);
    const text = JSON.stringify(clean);
    if (text.length > TPL_MAX_BYTES) throw Object.assign(new Error('Şablon listesi çok büyük'), { code: 'E_INPUT' });
    const tmp = `${tplPath()}.${process.pid}.tmp`;
    await fs.writeFile(tmp, text, 'utf8');
    await fs.rename(tmp, tplPath());
    return { ok: true, count: clean.length };
  }));
  ipcMain.handle('qm:get', wrap((id, opts) => queue.get(idOk(id), opts || {})));
  ipcMain.handle('qm:delete', wrap((id) => queue.delete(idOk(id))));
  ipcMain.handle('qm:move', wrap((id, dir) => queue.move(idOk(id), dir)));
  ipcMain.handle('qm:readFile', wrap((id, name, opts) => queue.readFile(idOk(id), name, opts || {})));
  ipcMain.handle('qm:cubes', wrap((id, req) => queue.runAux(idOk(id), req)));
  ipcMain.handle('qm:cancelCubes', wrap((id) => queue.cancelAux(idOk(id))));
  ipcMain.handle('qm:openFolder', wrap(async (id) => {
    const dir = queue.dirOf(idOk(id));
    if (!process.env.MOLVIEW_TEST) await shell.openPath(dir);
    return dir;
  }));
  ipcMain.handle('qm:saveFile', wrap(async (id, name) => {
    const text = await queue.readFile(idOk(id), name, { encoding: 'base64', maxBytes: 200 * 1024 * 1024 });
    const r = await dialog.showSaveDialog(getWin(), { defaultPath: name });
    if (r.canceled || !r.filePath) return { canceled: true };
    await require('node:fs/promises').writeFile(r.filePath, Buffer.from(text, 'base64'));
    return { path: r.filePath };
  }));
  ipcMain.handle('qm:status', wrap(async () => {
    const m = engines.getManager();
    return { ready: !!fake || !!(m && m.pythonPath()), running: queue.runningCount(), queued: queue.queue.length };
  }));
  queue.init().catch(() => {});
  return queue;
}

function getQueue() {
  return queue;
}

module.exports = { cleanTemplates, register, getQueue };
