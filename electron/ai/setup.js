'use strict';
/*
 * Kurulum sırasında Mol modellerini indirme penceresi (MolView.exe --mol-kurulum).
 * Kurulum programı, dosyaları kopyaladıktan sonra kullanıcı onaylarsa uygulamayı bu kipte başlatır ve
 * bitmesini bekler. Uygulamanın kendi indiricisi kullanılır (çok bağlantılı, kaldığı yerden sürer,
 * sistem vekil sunucu ayarlarına uyar). Pencere kapatılırsa ya da bir model inmezse bekleyen liste
 * (pending.js) kalır; MolView açılışta arka planda sürdürür.
 */
const path = require('node:path');
const pending = require('./pending');

const NAMES = { arama: 'Belge araması', cokhizli: 'Çok hızlı model', hafif: 'Hafif model' };

function runSetup({ app, BrowserWindow, ai, log, icon }) {
  // Aynı anda normal MolView açılırsa aynı dosyaya iki süreç yazmasın
  if (!app.requestSingleInstanceLock()) { app.quit(); return; }
  let win = null;
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

  app.whenReady().then(async () => {
    const userData = app.getPath('userData');
    // Yalnızca eksik olanlar: bir sohbet modeli (ör. Hafif) zaten varsa yeniden model indirilmez
    const ids = ai.setupNeeded();
    if (!ids.length) { log.info('[asistan] kurulum: modeller zaten var, indirme gerekmiyor'); app.quit(); return; }
    const rows = ids.map((id) => {
      const e = ai.entryById(id);
      const ok = ai.installed(e);
      return { id, name: NAMES[id] || id, size: e.size, state: ok ? 'ok' : 'wait', phase: '', done: 0, total: e.size, speed: 0 };
    });
    pending.add(userData, rows.filter((r) => r.state !== 'ok').map((r) => r.id));

    win = new BrowserWindow({
      width: 560, height: 410, resizable: false, maximizable: false, fullscreenable: false,
      title: 'MolView: Mol hazırlanıyor', icon, show: false, autoHideMenuBar: true,
      backgroundColor: '#f5f7fa',
      webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    win.removeMenu();
    let closing = false;
    let finished = false;
    win.on('close', () => {
      // "Sonra indir" ya da pencereyi kapatma: indirme durur, yarım dosya ve bekleyen liste kalır
      closing = true;
      if (!finished) for (const r of rows) ai.cancel(r.id);
    });
    win.on('closed', () => {
      win = null;
      // Durdurulan indirmeler ilerlemeyi diske yazsın, sonra çık (kurulum programı beklemede)
      Promise.race([ai.waitAll(), new Promise((r) => setTimeout(r, 4000))]).finally(() => app.quit());
    });
    win.once('ready-to-show', () => { win.show(); win.focus(); });
    await win.loadFile(path.join(__dirname, 'setup.html'));

    let timer = null;
    const view = (extra = {}) => ({ rows: rows.map(({ id, ...r }) => r), dir: ai.modelsDir(), ...extra });
    const push = (extra) => {
      if (!win || win.isDestroyed()) return;
      win.webContents.executeJavaScript(`window.update(${JSON.stringify(view(extra))})`).catch(() => {});
    };
    const schedule = () => { if (!timer) timer = setTimeout(() => { timer = null; push(); }, 250); };
    push();

    for (const r of rows) {
      if (closing) break;
      if (r.state === 'ok') continue;
      r.state = 'run';
      r.phase = 'download';
      push();
      const res = await new Promise((resolve) => {
        try {
          const s = ai.startDownload(r.id, {
            onProgress: (p) => {
              if (p.phase === 'done') return;
              Object.assign(r, { phase: p.phase, done: p.done || 0, total: p.total || r.size, speed: p.speed || 0 });
              schedule();
            },
            onEnd: resolve,
          });
          if (s.already) resolve({ ok: true });
          else if (s.busy) resolve({ error: 'Bu model zaten indiriliyor.' });
        } catch (err) {
          resolve({ error: String(err.message || err) });
        }
      });
      if (res.ok) { r.state = 'ok'; pending.remove(userData, r.id); }
      else if (res.cancelled) { r.state = 'wait'; break; }
      else { r.state = 'error'; r.error = res.error; log.warn(`[kurulum] ${r.id} indirilemedi: ${res.error}`); }
      push();
    }
    if (closing) return;
    finished = true;
    const ok = rows.every((r) => r.state === 'ok');
    push({ done: true, ok });
    if (ok) setTimeout(() => { if (win) win.close(); }, 1500);
  });
}

module.exports = { runSetup };
