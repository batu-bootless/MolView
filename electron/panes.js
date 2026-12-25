/*
 * Ekran pencereleri: Hesap (hesap.html) ve Rapor (rapor.html) kendi uygulama penceresinde açılır.
 *
 * Pencereler boş birer kabuktur; içeriklerini ana pencerenin betikleri taşır ve yönetir (js/pane-window.js). Kapatma
 * düğmesi pencereyi yalnız gizler: süren hesap, açık sonuç, yazılan rapor olduğu gibi kalır. Yer ve boyut
 * userData'daki küçük bir dosyada saklanır.
 */
'use strict';
const path = require('path');

const SCREENS = {
  calc: { page: 'hesap.html', file: 'hesap-penceresi.json', title: ['Hesap', 'Calculation'], size: [1360, 880], min: [860, 560] },
  report: { page: 'rapor.html', file: 'rapor-penceresi.json', title: ['Rapor', 'Report'], size: [1320, 940], min: [640, 460] },
};

/** Pencerenin açılacağı yer: kayıtlı yer hâlâ takılı bir ekrandaysa o, değilse ana pencerenin ekranının ortası. */
function placeWindow(def, saved, area, displayFor) {
  const width = Math.min(def.size[0], area.width);
  const height = Math.min(def.size[1], area.height);
  const s = saved && saved.bounds;
  if (s && [s.x, s.y, s.width, s.height].every(Number.isFinite) && s.width >= 200 && s.height >= 150) {
    const a = displayFor(s);
    const seen = Math.min(s.x + s.width, a.x + a.width) - Math.max(s.x, a.x) > 200 && s.y >= a.y - 10 && s.y < a.y + a.height - 100;
    if (seen) return { x: s.x, y: s.y, width: s.width, height: s.height };
  }
  return { width, height, x: Math.round(area.x + (area.width - width) / 2), y: Math.round(area.y + (area.height - height) / 2) };
}

/**
 * @param {object} o { app, screen, shell, ipcMain, safety, origin ('molview://app'), root, getWin(), isEn() }
 */
function createPanes({ app, screen, shell, ipcMain, safety, origin, root, getWin, isEn }) {
  const panes = Object.entries(SCREENS).map(([kind, d]) => ({ kind, ...d, url: `${origin}/${d.page}`, win: null }));
  const alive = (p) => !!(p && p.win && !p.win.isDestroyed());
  const byKind = (kind) => panes.find((p) => p.kind === kind);
  const byUrl = (url) => panes.find((p) => p.url === url);
  const main = () => { const w = getWin(); return w && !w.isDestroyed() ? w : null; };
  const store = (p) => path.join(app.getPath('userData'), p.file);
  const saved = (p) => { try { return safety.readJsonSafeSync(store(p)).data || null; } catch { return null; } };
  // Ekran penceresi ana pencereyi bütünüyle örtse de canlandırmalar ve ilerleme durmasın
  const throttle = () => { const w = main(); if (w) w.webContents.setBackgroundThrottling(!panes.some((p) => alive(p) && p.win.isVisible())); };

  /** Ana pencerenin window.open isteği: izin ve pencere seçenekleri; başka adres ya da zaten açık pencere için null. */
  function allow(url) {
    const p = byUrl(url);
    if (!p || alive(p)) return null;
    const w = main();
    const area = (w ? screen.getDisplayMatching(w.getBounds()) : screen.getPrimaryDisplay()).workArea;
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        ...placeWindow(p, saved(p), area, (b) => screen.getDisplayMatching(b).workArea),
        minWidth: p.min[0],
        minHeight: p.min[1],
        show: false,
        title: p.title[isEn() ? 1 : 0],
        backgroundColor: '#eef1f6',
        autoHideMenuBar: true,
        icon: path.join(root, 'build', 'icon.png'),
        webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: false },
      },
    };
  }

  function attach(child, url) {
    const p = byUrl(url);
    if (!p) return;
    p.win = child;
    // Windows/Linux: menü kısayolları (Home, Ctrl+O…) bu penceredeki alanlara karışmasın
    if (process.platform !== 'darwin') child.removeMenu();
    const w = main();
    if (w) w.webContents.setBackgroundThrottling(false);
    const max = !!(saved(p) || {}).maximized;
    const remember = () => {
      if (child.isDestroyed()) return;
      try { safety.writeJsonSafeSync(store(p), { bounds: child.getNormalBounds(), maximized: child.isMaximized() }); } catch { /* önemsiz */ }
    };
    child.once('ready-to-show', () => { if (max) child.maximize(); child.show(); });
    child.on('close', (e) => {
      remember();
      const m = main();
      if (child.reallyClose || !m) return;
      e.preventDefault();
      child.hide();
      throttle();
      m.webContents.send('panewin', { kind: p.kind, state: 'hidden' });
      m.focus();
    });
    child.on('closed', () => { if (p.win === child) p.win = null; });
    child.webContents.setWindowOpenHandler((d) => {
      if (/^https?:\/\//.test(d.url)) shell.openExternal(d.url);
      return { action: 'deny' };
    });
    child.webContents.on('will-navigate', (e, to) => {
      if (to === p.url) return;
      e.preventDefault();
      if (/^https?:\/\//.test(to)) shell.openExternal(to);
    });
  }

  function destroy(p) {
    const w = p && p.win;
    if (p) p.win = null;
    if (!w || w.isDestroyed()) return;
    w.reallyClose = true;
    w.close();
  }

  ipcMain.handle('panewin:show', (_e, kind) => {
    const p = byKind(kind);
    if (!alive(p)) return false;
    const w = main();
    if (w) w.webContents.setBackgroundThrottling(false);
    if (p.win.isMinimized()) p.win.restore();
    p.win.show();
    p.win.focus();
    return true;
  });
  ipcMain.handle('panewin:hide', (_e, kind) => { const p = byKind(kind); if (alive(p)) p.win.close(); return true; });
  ipcMain.handle('panewin:destroy', (_e, kind) => { destroy(byKind(kind)); throttle(); return true; });
  ipcMain.handle('panewin:main', () => {
    const w = main();
    if (!w) return false;
    if (w.isMinimized()) w.restore();
    w.focus();
    return true;
  });

  return {
    allow, attach,
    owns: (url) => !!byUrl(url),
    /** Odaktaki ekran penceresi (kaydet/aç pencereleri onun önünde açılır). */
    focused: () => { const p = panes.find((x) => alive(x) && x.win.isFocused()); return p ? p.win : null; },
    focusedKind: () => { const p = panes.find((x) => alive(x) && x.win.isFocused()); return p ? p.kind : null; },
    get: (kind) => { const p = byKind(kind); return alive(p) ? p.win : null; },
    /** Çıkışta pencereler gizlenmez, gerçekten kapanır; çıkıştan vazgeçilirse eski davranışa döner. */
    closing: (on) => { for (const p of panes) if (alive(p)) p.win.reallyClose = !!on; },
    destroyAll: () => { for (const p of panes) destroy(p); },
  };
}

module.exports = { createPanes, placeWindow, SCREENS };
