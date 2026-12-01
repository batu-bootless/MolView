/*
 * MolView masaüstü ana süreci (Electron).
 *  - Arayüzü molview://app/ özel protokolüyle yükler (yerel veri paketine fetch çalışsın diye)
 *  - Türkçe uygulama menüsü, dosya açma/kaydetme diyalogları
 *  - Dosya ilişkilendirme: .pdb/.sdf… dosyasına çift tıklayınca uygulamada açılır
 *  - Güvenlik: contextIsolation + sandbox, dış bağlantılar varsayılan tarayıcıda açılır
 */
'use strict';
const { app, BrowserWindow, Menu, dialog, ipcMain, shell, protocol, net, nativeTheme } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');

const APP_ROOT = path.join(__dirname, '..');
const SCHEME = 'molview';
const START_URL = `${SCHEME}://app/index.html`;
const OPENABLE = ['pdb', 'ent', 'sdf', 'sd', 'mol', 'mol2', 'xyz', 'cif', 'mmcif', 'pqr', 'gro'];
const MAX_FILE_BYTES = 200 * 1024 * 1024;

// Testler (ve taşınabilir kurulumlar) ayrı bir kullanıcı veri klasörü kullanabilir
if (process.env.MOLVIEW_USER_DATA) app.setPath('userData', process.env.MOLVIEW_USER_DATA);

// Ekran kartı engelli/eksik bilgisayarlarda (sanal makine, Uzak Masaüstü, eski sürücü)
// WebGL'in yazılımsal çizime (SwiftShader) düşebilmesi için. İçerik yalnızca yereldir.
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

let win = null;
let pendingPath = fileFromArgv(process.argv);

function fileFromArgv(argv) {
  const args = argv.slice(app.isPackaged ? 1 : 2);
  return args.find((a) => !a.startsWith('-') && OPENABLE.includes(path.extname(a).slice(1).toLowerCase())) || null;
}

async function readStructureFile(filePath) {
  const stat = await fs.stat(filePath);
  if (stat.size > MAX_FILE_BYTES) throw new Error('Dosya çok büyük (200 MB sınırı).');
  return { name: path.basename(filePath), text: await fs.readFile(filePath, 'utf8'), path: filePath };
}

async function sendOpenFile(filePath) {
  if (!win) return;
  try {
    win.webContents.send('open-file', await readStructureFile(filePath));
    app.addRecentDocument(filePath);
  } catch (e) {
    dialog.showErrorBox('Dosya açılamadı', `${filePath}\n\n${e.message}`);
  }
}

function menuAction(action) {
  return () => win && win.webContents.send('menu', action);
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: 'Dosya',
      submenu: [
        { label: 'Yapı dosyası aç…', accelerator: 'CmdOrCtrl+O', click: menuAction('open') },
        { label: 'Molekül ara', accelerator: 'CmdOrCtrl+F', click: menuAction('focus-search') },
        { type: 'separator' },
        { label: 'Görüntüyü PNG olarak kaydet…', accelerator: 'CmdOrCtrl+Shift+S', click: menuAction('save-image') },
        { label: 'Yapıyı dışa aktar…', accelerator: 'CmdOrCtrl+E', click: menuAction('export-structure') },
        { type: 'separator' },
        isMac ? { role: 'close', label: 'Kapat' } : { role: 'quit', label: 'Çıkış' },
      ],
    },
    {
      label: 'Düzen',
      submenu: [
        { role: 'undo', label: 'Geri al' },
        { role: 'redo', label: 'Yinele' },
        { type: 'separator' },
        { role: 'cut', label: 'Kes' },
        { role: 'copy', label: 'Kopyala' },
        { role: 'paste', label: 'Yapıştır' },
        { role: 'selectAll', label: 'Tümünü seç' },
      ],
    },
    {
      label: 'Görünüm',
      submenu: [
        { label: '3B görünüm', accelerator: 'CmdOrCtrl+1', click: menuAction('view-3d') },
        { label: '2B formül', accelerator: 'CmdOrCtrl+2', click: menuAction('view-2d') },
        { label: '3B + 2B yan yana', accelerator: 'CmdOrCtrl+3', click: menuAction('view-split') },
        { label: 'Çizim tahtası', accelerator: 'CmdOrCtrl+4', click: menuAction('view-draw') },
        { type: 'separator' },
        { label: 'Görünümü sıfırla', accelerator: 'Home', click: menuAction('reset') },
        { label: 'Otomatik döndür', accelerator: 'CmdOrCtrl+D', click: menuAction('spin') },
        { label: 'Kütüphane panelini göster/gizle', accelerator: 'CmdOrCtrl+L', click: menuAction('toggle-library') },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Tam ekran' },
        { role: 'zoomIn', label: 'Arayüzü büyüt' },
        { role: 'zoomOut', label: 'Arayüzü küçült' },
        { role: 'resetZoom', label: 'Arayüz boyutunu sıfırla' },
        { type: 'separator' },
        { role: 'reload', label: 'Yeniden yükle' },
        { role: 'toggleDevTools', label: 'Geliştirici araçları' },
      ],
    },
    {
      label: 'Yardım',
      submenu: [
        { label: 'Klavye kısayolları', accelerator: 'F1', click: menuAction('shortcuts') },
        { type: 'separator' },
        { label: 'PubChem', click: () => shell.openExternal('https://pubchem.ncbi.nlm.nih.gov/') },
        { label: 'RCSB Protein Data Bank', click: () => shell.openExternal('https://www.rcsb.org/') },
        { type: 'separator' },
        {
          label: 'MolView hakkında',
          click: () =>
            dialog.showMessageBox(win, {
              type: 'info',
              title: 'MolView hakkında',
              message: `MolView ${app.getVersion()}`,
              detail:
                'Organik kimya ve biyokimya için 3B molekül görüntüleyici.\n\n' +
                'Veriler: PubChem (NCBI), RCSB Protein Data Bank, NCI CACTUS.\n' +
                'Görselleştirme: 3Dmol.js (BSD-3).\n\n' +
                `Electron ${process.versions.electron} · Chromium ${process.versions.chrome}`,
            }),
        },
      ],
    },
  ];
  return Menu.buildFromTemplate(template);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 620,
    backgroundColor: '#ffffff',
    title: 'MolView',
    show: false,
    icon: path.join(APP_ROOT, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  win.once('ready-to-show', () => {
    win.maximize();
    win.show();
  });
  win.on('closed', () => (win = null));

  // Dış bağlantılar (PubChem/RCSB sayfaları) sistem tarayıcısında açılır
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`${SCHEME}://`)) {
      e.preventDefault();
      if (/^https?:\/\//.test(url)) shell.openExternal(url);
    }
  });

  Menu.setApplicationMenu(buildMenu());
  win.loadURL(START_URL);
}

/* ---------- IPC ---------- */
ipcMain.handle('file:open', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Yapı dosyası aç',
    properties: ['openFile'],
    filters: [
      { name: 'Molekül yapı dosyaları', extensions: OPENABLE },
      { name: 'Tüm dosyalar', extensions: ['*'] },
    ],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  app.addRecentDocument(r.filePaths[0]);
  return readStructureFile(r.filePaths[0]);
});

ipcMain.handle('file:save', async (_e, { defaultName, text, dataUrl, filters }) => {
  const r = await dialog.showSaveDialog(win, {
    title: 'Kaydet',
    defaultPath: path.join(app.getPath('documents'), defaultName || 'molekul'),
    filters: filters || [{ name: 'Tüm dosyalar', extensions: ['*'] }],
  });
  if (r.canceled || !r.filePath) return null;
  if (dataUrl) {
    const b64 = String(dataUrl).split(',')[1] || '';
    await fs.writeFile(r.filePath, Buffer.from(b64, 'base64'));
  } else {
    await fs.writeFile(r.filePath, String(text ?? ''), 'utf8');
  }
  return r.filePath;
});

ipcMain.handle('file:pending', async () => {
  if (!pendingPath) return null;
  const p = pendingPath;
  pendingPath = null;
  try {
    return await readStructureFile(p);
  } catch (e) {
    dialog.showErrorBox('Dosya açılamadı', `${p}\n\n${e.message}`);
    return null;
  }
});

ipcMain.handle('app:info', () => ({
  version: app.getVersion(),
  electron: process.versions.electron,
  chrome: process.versions.chrome,
  platform: process.platform,
}));

/* ---------- Yaşam döngüsü ---------- */
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    const f = fileFromArgv(argv);
    if (f) sendOpenFile(f);
  });

  // macOS: Finder'dan dosya açma
  app.on('open-file', (e, filePath) => {
    e.preventDefault();
    if (win) sendOpenFile(filePath);
    else pendingPath = filePath;
  });

  app.whenReady().then(() => {
    nativeTheme.themeSource = 'light'; // menüler ve diyaloglar da açık temada
    protocol.handle(SCHEME, (req) => {
      const { pathname } = new URL(req.url);
      const rel = decodeURIComponent(pathname).replace(/^\/+/, '') || 'index.html';
      const full = path.normalize(path.join(APP_ROOT, rel));
      if (full !== APP_ROOT && !full.startsWith(APP_ROOT + path.sep)) {
        return new Response('Erişim engellendi', { status: 403 });
      }
      return net.fetch(pathToFileURL(full).toString());
    });
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
