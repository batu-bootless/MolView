/*
 * MolView masaüstü ana süreci (Electron).
 *  - Arayüzü molview://app/ özel protokolüyle yükler (yerel veri paketine fetch çalışsın diye)
 *  - Türkçe uygulama menüsü, dosya açma/kaydetme diyalogları
 *  - Dosya ilişkilendirme: .pdb/.sdf… ve .molview proje dosyasına çift tıklayınca uygulamada açılır
 *  - Proje kaydetme, kapatırken kaydedilmemiş değişiklik uyarısı, PDF rapor (printToPDF)
 *  - Güvenlik: contextIsolation + sandbox, dış bağlantılar varsayılan tarayıcıda açılır
 */
'use strict';
const { app, BrowserWindow, Menu, dialog, ipcMain, shell, protocol, net, nativeTheme, utilityProcess, safeStorage, screen } = require('electron');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs/promises');

// Geçici klasör yoksa (0.32.1 kurulumunun bitişinde açılan uygulama silinmiş bir klasörü gösteriyordu)
// kullanıcının olağan geçici klasörüne dönülür
if (process.platform === 'win32') {
  try {
    const fsSync = require('node:fs');
    if (!fsSync.existsSync(os.tmpdir())) {
      const d = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Temp');
      fsSync.mkdirSync(d, { recursive: true });
      process.env.TEMP = d;
      process.env.TMP = d;
    }
  } catch { /* yoksay */ }
}
const { pathToFileURL } = require('node:url');
const log = require('electron-log/main');
const { Workspace, isValidId: validWsId, templateList: wsTemplates, DATA_DIR: WS_DATA_DIR } = require('./workspace');
const { ActivityLog, projectSaveEvent } = require('./activity');
const safety = require('./data-safety');
const { createPanes } = require('./panes');
const docstore = require('./docstore');
const plugins = require('./plugins');
const { createXlHost } = require('./xl-host');

const APP_ROOT = path.join(__dirname, '..');
const SCHEME = 'molview';
const START_URL = `${SCHEME}://app/index.html`;
const OPENABLE = ['molview', 'pdb', 'ent', 'sdf', 'sd', 'mol', 'mol2', 'xyz', 'cif', 'mmcif', 'pqr', 'gro'];
const MAX_FILE_BYTES = 200 * 1024 * 1024;

// Testler (ve taşınabilir kurulumlar) ayrı bir kullanıcı veri klasörü kullanabilir
if (process.env.MOLVIEW_USER_DATA) app.setPath('userData', process.env.MOLVIEW_USER_DATA);

// Hata günlüğü: userData/logs/main.log (Yardım › Günlük klasörünü aç); yakalanmamış hatalar da yazılır
log.transports.file.resolvePathFn = () => path.join(app.getPath('userData'), 'logs', 'main.log');
log.transports.file.maxSize = 2 * 1024 * 1024;
log.transports.console.level = process.env.MOLVIEW_TEST ? false : 'info';
log.errorHandler.startCatching({ showDialog: false });

// Ekran kartı engelli/eksik bilgisayarlarda (sanal makine, Uzak Masaüstü, eski sürücü)
// WebGL'in yazılımsal çizime (SwiftShader) düşebilmesi için. İçerik yalnızca yereldir.
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

// Genişletilmiş kütüphane: ada göre arama ayrı iş parçacığında, dosyalar diskten okunur
const xlHost = createXlHost({ root: APP_ROOT, log });
ipcMain.handle('xl:call', (_e, op, args) => xlHost.call(String(op), args));

let win = null;
// Ayrı pencerede açılan ekranlar (Hesap, Rapor)
const panes = createPanes({ app, screen, shell, ipcMain, safety, origin: `${SCHEME}://app`, root: APP_ROOT, getWin: () => win, isEn: () => settings.language === 'en' });
// Kaydet/aç pencereleri, istek hangi pencereden geldiyse onun önünde açılır
const dialogWin = () => panes.focused() || win;
let splash = null; // açılış ekranı (ana pencere hazır olana dek görünür)
let splashShownAt = 0;
let pendingPath = fileFromArgv(process.argv);
let dirty = false; // arayüz bildirir: kaydedilmemiş proje değişikliği var mı
let forceClose = false;
const writable = new Set(); // kullanıcının kaydet penceresinde seçtiği / açtığı yollar (yeniden yazılabilir)

function fileFromArgv(argv) {
  const args = argv.slice(app.isPackaged ? 1 : 2);
  return args.find((a) => !a.startsWith('-') && OPENABLE.includes(path.extname(a).slice(1).toLowerCase())) || null;
}

async function readStructureFile(filePath) {
  const stat = await fs.stat(filePath);
  if (stat.size > MAX_FILE_BYTES) throw new Error('Dosya çok büyük (200 MB sınırı).');
  writable.add(filePath);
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
  return () => {
    if (!win || win.isDestroyed()) return;
    // Mac'te menü çubuğu ortaktır: hesap ya da rapor penceresindeyken seçilen sahne eylemi ana pencereyi öne getirir
    if (panes.focusedKind() && action === 'tab:close') { panes.focused().close(); return; } // Mac: Cmd+W öndeki pencereyi kapatır
    const own = { calc: /^calc-/, report: /^(report-|save-project$|export-pdf$)/ }[panes.focusedKind()];
    if (own && !own.test(action)) win.focus();
    win.webContents.send('menu', action);
  };
}

// Menü etiketleri: arayüz dili İngilizceyse çevrilir (arayüzün geri kalanı js/i18n.js ile)
const MENU_EN = {
  Dosya: 'File', 'Çalışma alanı…': 'Workspace…', 'Aç (yapı dosyası ya da proje)…': 'Open (structure file or project)…', 'Molekül ara': 'Search molecule',
  'Projeyi kaydet': 'Save project', 'Projeyi farklı kaydet…': 'Save project as…', 'Dışa aktar (PNG, STL, GLB, PDF)…': 'Export (PNG, STL, GLB, PDF)…',
  'Harici hesap dosyasını içe aktar…': 'Import external calculation file…', 'Biçim dönüştürücü…': 'Format converter…', 'PDF raporu…': 'PDF report…', 'Görüntüyü PNG olarak kaydet…': 'Save image as PNG…', 'Yapıyı dışa aktar…': 'Export structure…',
  Kapat: 'Close', Çıkış: 'Exit', 'Yeni sekme': 'New tab', 'Sekmeyi kapat': 'Close tab', 'Kapatılan sekmeyi geri aç': 'Reopen closed tab', 'Sonraki sekme': 'Next tab', 'Önceki sekme': 'Previous tab', Düzen: 'Edit', 'Geri al': 'Undo', Yinele: 'Redo', Kes: 'Cut', Kopyala: 'Copy', Yapıştır: 'Paste',
  'Tümünü seç': 'Select all', 'Ayarlar…': 'Settings…', Görünüm: 'View', '3B görünüm': '3D view', '2B formül': '2D formula',
  '3B + 2B yan yana': '3D + 2D side by side', 'Çizim tahtası': 'Drawing board', 'Hesap': 'Calculation', 'Görünümü sıfırla': 'Reset view',
  'Otomatik döndür': 'Auto-rotate', 'Kütüphane panelini göster/gizle': 'Show/hide library panel', 'Tam ekran': 'Full screen',
  'Arayüzü büyüt': 'Zoom in interface', 'Arayüzü küçült': 'Zoom out interface', 'Arayüz boyutunu sıfırla': 'Reset interface zoom',
  'Yeniden yükle': 'Reload', 'Geliştirici araçları': 'Developer tools', Yardım: 'Help', 'Klavye kısayolları': 'Keyboard shortcuts', 'Hesap kılavuzu': 'Calculation guide',
  'Güncellemeleri denetle…': 'Check for updates…', 'Lisanslar ve kaynaklar': 'Licenses and sources', 'Günlük klasörünü aç': 'Open log folder',
  'Hata bildir…': 'Report a problem…', 'MolView hakkında': 'About MolView',
  Oluştur: 'Build', 'Yeni molekül': 'New molecule', 'Element…': 'Element…', 'Halka…': 'Ring…', 'Grup ya da ligand…': 'Group or ligand…',
  'Amino asit ya da nükleozit…': 'Amino acid or nucleoside…', 'Bağı değiştir': 'Modify bond', 'Açıyı değiştir': 'Modify angle', 'Dihedrali değiştir': 'Modify dihedral',
  'Hidrojenleri tamamla': 'Complete hydrogens', 'Hidrojenleri sil': 'Remove hydrogens', 'Atom sil': 'Delete atom', 'Yapıyı temizle (kuvvet alanı)': 'Clean structure (force field)',
  'Ayna görüntüsü': 'Mirror image', 'Simetri ve nokta grubu…': 'Symmetry and point group…', 'Koordinat tabloları…': 'Coordinate tables…', 'Newman izdüşümü…': 'Newman projection…', 'Dikdörtgenle atom seç': 'Select atoms with a rectangle', 'Yapıları yan yana karşılaştır…': 'Compare structures side by side…',
  Hesapla: 'Calculate', 'Hesap kurulumu…': 'Calculation setup…', 'Tek nokta enerji': 'Single-point energy', 'Geometri iyileştirme': 'Geometry optimization',
  'İyileştirme ve frekans': 'Optimization and frequencies', 'Uyarılmış durumlar (UV-Vis)': 'Excited states (UV-Vis)', NMR: 'NMR', 'Geçiş durumu': 'Transition state', 'Konformer araması': 'Conformer search',
  Sonuçlar: 'Results', Özet: 'Summary', Adımlar: 'Steps', Titreşimler: 'Vibrations', Termokimya: 'Thermochemistry', Yüzeyler: 'Surfaces', Orbitaller: 'Orbitals', 'Yükler ve bağlar': 'Charges and bonds', 'UV-Vis ve ECD': 'UV-Vis and ECD', 'NMR ve EPR': 'NMR and EPR',
  'Bütün hesaplar…': 'All calculations…', 'Sonuç tablosu…': 'Results table…', 'Kinetik…': 'Kinetics…', Pencere: 'Window', 'Hesap penceresi': 'Calculation window', 'Rapor penceresi': 'Report window', 'Hesabı ana pencereye yerleştir / ayır': 'Dock / undock calculation', 'Raporu ana pencereye yerleştir / ayır': 'Dock / undock report',
  'Alana yakınlaş': 'Zoom to area', 'Seçime yakınlaş': 'Zoom to selection', 'Bu görünümü sakla': 'Save this view', 'Kayıtlı görünümler…': 'Saved views…', 'Video ya da GIF kaydet…': 'Save video or GIF…',
  'Bilgi panelini göster/gizle': 'Show/hide info panel', 'Simge durumuna küçült': 'Minimize',
};
const L = (tr) => (settings.language === 'en' && MENU_EN[tr]) || tr;
const isEn = () => settings.language === 'en'; // ana süreçteki iletiler ve kayıt başlıkları için

// Dosya / Düzen / Oluştur / Görünüm / Hesapla / Sonuçlar / Pencere / Yardım menüleri: hem uygulama menüsü hem de Mac'teki pencere içi menü çubuğu bunu kullanır
function menuTemplate() {
  const isMac = process.platform === 'darwin';
  return [
    {
      label: L('Dosya'),
      submenu: [
        { label: L('Çalışma alanı…'), accelerator: 'CmdOrCtrl+Shift+O', click: menuAction('workspace') },
        { type: 'separator' },
        { label: L('Aç (yapı dosyası ya da proje)…'), accelerator: 'CmdOrCtrl+O', click: menuAction('open') },
        { label: L('Molekül ara'), accelerator: 'CmdOrCtrl+F', click: menuAction('focus-search') },
        { type: 'separator' },
        { label: L('Yeni sekme'), accelerator: 'CmdOrCtrl+T', click: menuAction('tab:new') },
        { label: L('Sekmeyi kapat'), accelerator: 'CmdOrCtrl+W', click: menuAction('tab:close') },
        { label: L('Kapatılan sekmeyi geri aç'), accelerator: 'CmdOrCtrl+Shift+T', click: menuAction('tab:reopen') },
        { type: 'separator' },
        { label: L('Projeyi kaydet'), accelerator: 'CmdOrCtrl+S', click: menuAction('save-project') },
        { label: L('Projeyi farklı kaydet…'), accelerator: 'CmdOrCtrl+Shift+S', click: menuAction('save-project-as') },
        { type: 'separator' },
        { label: L('Dışa aktar (PNG, STL, GLB, PDF)…'), accelerator: 'CmdOrCtrl+Shift+E', click: menuAction('export-dialog') },
        { label: L('PDF raporu…'), accelerator: 'CmdOrCtrl+P', click: menuAction('export-pdf') },
        { label: L('Görüntüyü PNG olarak kaydet…'), click: menuAction('save-image') },
        { label: L('Yapıyı dışa aktar…'), accelerator: 'CmdOrCtrl+E', click: menuAction('export-structure') },
        { type: 'separator' },
        isMac ? { role: 'close', label: L('Kapat'), accelerator: 'Cmd+Shift+W' } : { role: 'quit', label: L('Çıkış') },
      ],
    },
    {
      label: L('Düzen'),
      submenu: [
        { role: 'undo', label: L('Geri al') },
        { role: 'redo', label: L('Yinele') },
        { type: 'separator' },
        { role: 'cut', label: L('Kes') },
        { role: 'copy', label: L('Kopyala') },
        { role: 'paste', label: L('Yapıştır') },
        { role: 'selectAll', label: L('Tümünü seç') },
        { type: 'separator' },
        { label: L('Ayarlar…'), accelerator: 'CmdOrCtrl+,', click: menuAction('settings') },
      ],
    },
    {
      label: L('Oluştur'),
      submenu: [
        { label: L('Yeni molekül'), accelerator: 'CmdOrCtrl+N', click: menuAction('edit:new') },
        { type: 'separator' },
        { label: L('Element…'), click: menuAction('pick:element') },
        { label: L('Halka…'), click: menuAction('pick:ring') },
        { label: L('Grup ya da ligand…'), click: menuAction('pick:group') },
        { label: L('Amino asit ya da nükleozit…'), click: menuAction('pick:residue') },
        { type: 'separator' },
        { label: L('Bağı değiştir'), click: menuAction('tool:bond') },
        { label: L('Açıyı değiştir'), click: menuAction('tool:angle') },
        { label: L('Dihedrali değiştir'), click: menuAction('tool:dihedral') },
        { type: 'separator' },
        { label: L('Hidrojenleri tamamla'), click: menuAction('edit:addh') },
        { label: L('Hidrojenleri sil'), click: menuAction('edit:remh') },
        { label: L('Atom sil'), click: menuAction('tool:delete') },
        { label: L('Yapıyı temizle (kuvvet alanı)'), click: menuAction('edit:clean') },
        { label: L('Dikdörtgenle atom seç'), click: menuAction('tool:box') },
        { label: L('Ayna görüntüsü'), click: menuAction('mirror') },
        { type: 'separator' },
        { label: L('Simetri ve nokta grubu…'), click: menuAction('edit:sym') },
        { label: L('Koordinat tabloları…'), click: menuAction('coord-tables') },
        { label: L('Newman izdüşümü…'), click: menuAction('newman') },
        { label: L('Çizim tahtası'), accelerator: 'CmdOrCtrl+4', click: menuAction('view-draw') },
      ],
    },
    {
      label: L('Görünüm'),
      submenu: [
        { label: L('3B görünüm'), accelerator: 'CmdOrCtrl+1', click: menuAction('view-3d') },
        { label: L('2B formül'), accelerator: 'CmdOrCtrl+2', click: menuAction('view-2d') },
        { label: L('3B + 2B yan yana'), accelerator: 'CmdOrCtrl+3', click: menuAction('view-split') },
        { label: L('Yapıları yan yana karşılaştır…'), click: menuAction('multi-view') },
        { type: 'separator' },
        { label: L('Görünümü sıfırla'), accelerator: 'Home', click: menuAction('reset') },
        { label: L('Otomatik döndür'), accelerator: 'CmdOrCtrl+D', click: menuAction('spin') },
        { label: L('Alana yakınlaş'), click: menuAction('zoom-area') },
        { label: L('Seçime yakınlaş'), click: menuAction('zoom-selection') },
        { label: L('Bu görünümü sakla'), click: menuAction('save-view') },
        { label: L('Kayıtlı görünümler…'), click: menuAction('pick:views') },
        { label: L('Video ya da GIF kaydet…'), click: menuAction('movie') },
        { type: 'separator' },
        { role: 'togglefullscreen', label: L('Tam ekran') },
        { role: 'zoomIn', label: L('Arayüzü büyüt') },
        { role: 'zoomOut', label: L('Arayüzü küçült') },
        { role: 'resetZoom', label: L('Arayüz boyutunu sıfırla') },
        { type: 'separator' },
        { role: 'reload', label: L('Yeniden yükle') },
        { role: 'toggleDevTools', label: L('Geliştirici araçları') },
      ],
    },
    {
      label: L('Hesapla'),
      submenu: [
        { label: L('Hesap kurulumu…'), accelerator: 'CmdOrCtrl+5', click: menuAction('calc-setup') },
        { type: 'separator' },
        { label: L('Tek nokta enerji'), click: menuAction('calc-job:sp') },
        { label: L('Geometri iyileştirme'), click: menuAction('calc-job:opt') },
        { label: L('İyileştirme ve frekans'), click: menuAction('calc-job:optfreq') },
        { label: L('Uyarılmış durumlar (UV-Vis)'), click: menuAction('calc-job:td') },
        { label: L('NMR'), click: menuAction('calc-job:nmr') },
        { label: L('Geçiş durumu'), click: menuAction('calc-job:ts') },
        { label: L('Konformer araması'), click: menuAction('calc-job:conformers') },
        { type: 'separator' },
        { label: L('Harici hesap dosyasını içe aktar…'), click: menuAction('calc-import') },
        { label: L('Biçim dönüştürücü…'), click: menuAction('calc-convert') },
        { label: L('Hesap kılavuzu'), click: menuAction('calc-guide') },
      ],
    },
    {
      label: L('Sonuçlar'),
      submenu: [
        { label: L('Özet'), click: menuAction('calc-tab:summary') },
        { label: L('Adımlar'), click: menuAction('calc-tab:steps') },
        { label: L('Titreşimler'), click: menuAction('calc-tab:vib') },
        { label: L('Termokimya'), click: menuAction('calc-tab:thermo') },
        { label: L('Orbitaller'), click: menuAction('calc-tab:orb') },
        { label: L('Yüzeyler'), click: menuAction('calc-tab:surf') },
        { label: L('Yükler ve bağlar'), click: menuAction('calc-tab:charges') },
        { label: L('UV-Vis ve ECD'), click: menuAction('calc-tab:td') },
        { label: L('NMR ve EPR'), click: menuAction('calc-tab:mag') },
        { type: 'separator' },
        { label: L('Sonuç tablosu…'), click: menuAction('calc-table') },
        { label: L('Kinetik…'), click: menuAction('calc-kinetics') },
        { label: L('Bütün hesaplar…'), click: menuAction('calc-all') },
      ],
    },
    {
      label: L('Pencere'),
      submenu: [
        { label: L('Hesap penceresi'), click: menuAction('view-calc') },
        { label: L('Rapor penceresi'), click: menuAction('view-report') },
        { label: L('Betik konsolu…'), accelerator: 'CmdOrCtrl+Shift+B', click: menuAction('script-console') },
        { type: 'separator' },
        { label: L('Hesabı ana pencereye yerleştir / ayır'), click: menuAction('calc-dock') },
        { label: L('Raporu ana pencereye yerleştir / ayır'), click: menuAction('report-dock') },
        { type: 'separator' },
        { label: L('Sonraki sekme'), accelerator: 'Ctrl+Tab', click: menuAction('tab:next') },
        { label: L('Önceki sekme'), accelerator: 'Ctrl+Shift+Tab', click: menuAction('tab:prev') },
        { type: 'separator' },
        { label: L('Kütüphane panelini göster/gizle'), accelerator: 'CmdOrCtrl+L', click: menuAction('toggle-library') },
        { label: L('Bilgi panelini göster/gizle'), accelerator: 'CmdOrCtrl+Shift+L', click: menuAction('toggle-info') },
        { type: 'separator' },
        { role: 'minimize', label: L('Simge durumuna küçült') },
      ],
    },
    {
      label: L('Yardım'),
      submenu: [
        { label: L('Klavye kısayolları'), accelerator: 'F1', click: menuAction('shortcuts') },
        { label: L('Güncellemeleri denetle…'), click: () => checkForUpdates(true) },
        { type: 'separator' },
        { label: L('Lisanslar ve kaynaklar'), click: menuAction('licenses') },
        { label: L('Günlük klasörünü aç'), click: () => shell.openPath(path.dirname(log.transports.file.getFile().path)) },
        { label: L('Hata bildir…'), click: () => shell.openExternal(issueURL()) },
        { type: 'separator' },
        {
          label: L('MolView hakkında'),
          click: () =>
            dialog.showMessageBox(win, {
              type: 'info',
              title: L('MolView hakkında'),
              message: `MolView ${app.getVersion()}`,
              detail:
                (settings.language === 'en'
                  ? '3D molecule viewer for organic chemistry and biochemistry.\n\nOpen-source components and data sources: Help › Licenses and sources.'
                  : 'Organik kimya ve biyokimya için 3B molekül görüntüleyici.\n\nAçık kaynak bileşenler ve veri kaynakları: Yardım › Lisanslar ve kaynaklar.'),
            }),
        },
      ],
    },
  ];
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  return Menu.buildFromTemplate([...(isMac ? [{ role: 'appMenu' }] : []), ...menuTemplate()]);
}

// Mac'te menüler ekranın üst kenarındaki sistem çubuğunda durur, pencerede görünmez. Windows'taki gibi
// pencerenin sol üstünde de bulunsun diye arayüz aynı menüleri bir çubukta gösterir; tıklanınca yerel alt menü açılır.
function inAppMenu() {
  return process.platform === 'darwin' || process.env.MOLVIEW_INAPP_MENU === '1';
}
const menuBarLabels = () => (inAppMenu() ? menuTemplate().map((m) => m.label) : null);

/* ---------- Ayarlar (userData/settings.json) ---------- */
const SETTINGS_DEFAULTS = {
  language: 'tr', // 'tr' | 'en'
  smallRep: 'ballstick',
  macroRep: 'cartoon',
  background: 'celik', // geçişli zemin ('celik', 'mavi') ya da düz renk (#rrggbb)
  look: 3, // görünüm sürümü: 2 = araç şeritli düzen (0.45), 3 = panelli ana pencere (0.53)
  showH: true,
  startup: 'Kafein', // boş: açılışta molekül yok
  newTab: true, // yeni molekül yeni sekmede açılır
  restoreTabs: true, // açılışta önceki sekmeler geri gelir
  online: true,
  checkUpdates: true,
  xl: true, // genişletilmiş kütüphane (27 milyon molekül)
  compName: '',
  compAddr: '',
  compPhone: '',
  compEmail: '',
  compEmergency: '114',
  compLogo: '', // data URL (şirket logosu)
  pluginTrust: '', // güven verilen eklentiler: JSON { eklenti: betiğin SHA-256 özeti }
  workspaceDir: '', // boş: userData/workspace (çalışma alanı proje kütüphanesi)
  workspaceOnStart: true, // açılışta çalışma alanı boş değilse yöneticiyi göster
  docPattern: 'MV-{YYYY}-{NNNN}', // belge numarası deseni ({YYYY} yıl, {YY} kısa yıl, {NNNN} sıra)
  userName: '', // raporlarda "Hazırlayan"
  aiTier: '', // yerel asistan seviyesi: '' (otomatik) | 'cokhizli' | 'hafif' | 'dengeli' | 'guclu'
  aiGpu: true, // ekran kartı varsa kullan
  aiMode: 'hizli', // 'hizli' | 'derin' (derin düşünme)
  aiBackend: 'yerel', // 'yerel' (internetsiz, bu bilgisayarda) | 'internet' (ücretsiz bulut model kataloğu, kullanıcının anahtarıyla)
  aiModelsDir: '', // boş: kurulum sürücüsü (C: dışına kurulumda) ya da userData/models
  qmThreads: 0, // hesap iş parçacığı (0: kendiliğinden, çekirdek − 1, en çok 8)
  qmMemMB: 0, // hesap bellek sınırı MB (0: kendiliğinden, RAM'in yarısı, en çok 32 GB)
  qmJobs: 1, // aynı anda çalışan hesap sayısı (1–4)
  qmTempDir: '', // boş: hesap klasörü içinde
  qmExtPath: '', // harici kuantum programının yürütülebilir dosyası (boş: ayarlanmamış)
  qmExtArgs: '{input}', // komut kalıbı; {input} girdi dosyası, {base} uzantısız adı
  qmMlModel: '', // öğrenmeli kuvvet alanı modelinin klasörü (boş: seçilmedi; ağırlık kullanıcınındır)
  qmMlModelName: '', // modelin görünen adı (tanım dosyasından ya da klasör adından)
  qmMlBackend: 'auto', // 'auto' | 'ase' | 'onnx'
};
const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');
let settings = { ...SETTINGS_DEFAULTS };

function loadSettings() {
  // Asıl dosya bozuksa (yarım yazılmış) .yedek kullanılır: çalışma alanı yolu ve ayarlar sıfırlanmasın
  const { data, from } = safety.readJsonSafeSync(SETTINGS_FILE());
  settings = { ...SETTINGS_DEFAULTS, ...(data || {}) };
  // Varsayılan 3B zemin değişti: eski varsayılanla (beyaz) kaydedilmiş ayarlar bir kez yenisine geçer, başka renkler kalır
  if (data && ((!data.look && data.background === '#ffffff') || ((data.look || 0) < 3 && data.background === 'mavi'))) settings.background = SETTINGS_DEFAULTS.background;
  settings.look = SETTINGS_DEFAULTS.look;
  if (from === 'backup') {
    log.warn('settings.json okunamadı; yedekten (settings.json.yedek) geri yüklendi');
    try { safety.writeJsonSafeSync(SETTINGS_FILE(), settings); } catch { /* yoksay */ }
  }
  // Test: genişletilmiş kütüphaneyi (3M) yalnızca onu sınayan pakette yükle; diğer E2E paketleri
  // her açılışta 3M yüklemesin (zayıf CI sunucusunda açılış yavaşlamasın). Gerçek uygulama görmez.
  if (process.env.MOLVIEW_NO_XL) settings.xl = false;
}

async function saveSettings(patch) {
  const next = { ...settings };
  for (const [k, v] of Object.entries(patch || {})) if (k in SETTINGS_DEFAULTS && typeof v === typeof SETTINGS_DEFAULTS[k]) next[k] = v;
  if (!['tr', 'en'].includes(next.language)) next.language = 'tr';
  if (!['', 'cokhizli', 'hafif', 'dengeli', 'guclu'].includes(next.aiTier)) next.aiTier = '';
  if (!['hizli', 'derin'].includes(next.aiMode)) next.aiMode = 'hizli';
  if (!['yerel', 'internet'].includes(next.aiBackend)) next.aiBackend = 'yerel';
  next.qmThreads = Math.max(0, Math.min(256, Math.floor(next.qmThreads) || 0));
  next.qmMemMB = Math.max(0, Math.min(4 * 1024 * 1024, Math.floor(next.qmMemMB) || 0));
  next.qmJobs = Math.max(1, Math.min(4, Math.floor(next.qmJobs) || 1));
  next.pluginTrust = String(next.pluginTrust || '').slice(0, 20000);
  next.qmExtPath = String(next.qmExtPath || '').slice(0, 1000);
  next.qmExtArgs = String(next.qmExtArgs || '').replace(/[\r\n]+/g, ' ').slice(0, 500) || '{input}';
  next.qmMlModel = String(next.qmMlModel || '').slice(0, 1000);
  next.qmMlModelName = String(next.qmMlModelName || '').replace(/[\r\n]+/g, ' ').slice(0, 80);
  if (!['auto', 'ase', 'onnx'].includes(next.qmMlBackend)) next.qmMlBackend = 'auto';
  const langChanged = next.language !== settings.language;
  settings = next;
  // Geçici dosyaya yazılıp yerine konur, aynısı .yedek olarak da saklanır (yarım kalan yazım ayarları silmesin)
  safety.writeJsonSafeSync(SETTINGS_FILE(), settings);
  if (langChanged) {
    Menu.setApplicationMenu(buildMenu());
    if (win) win.webContents.send('menu-bar', menuBarLabels());
  }
  return settings;
}

/* ---------- Veri güvenliği (bkz. data-safety.js) ---------- */
// Kurulum klasörü (Windows): güncelleme eski sürümü kaldırırken bu klasörü bütünüyle siler
const installDir = () => safety.currentInstallDir(app);
const inInstallDir = (dir) => !!dir && !!installDir() && safety.isInside(dir, installDir());
const installDirWarning = () => (isEn()
  ? 'This folder is inside the folder MolView is installed in. That folder is deleted and rewritten on every update, so data there would be lost. Choose another folder.'
  : 'Bu klasör MolView’in kurulu olduğu klasörün içinde. O klasör her güncellemede silinip yeniden yazılır; içindeki veriler kaybolur. Başka bir klasör seçin.');
let rescued = null; // açılışta kurulum klasöründen dışarı taşınan klasörler (kullanıcıya bildirilir)

// Ayarlardaki çalışma alanı / model / geçici klasör kurulum klasörünün içindeyse dışarı taşınır
function rescueDataFromInstallDir() {
  const inst = installDir();
  if (!inst) return;
  const r = safety.rescueFromInstallDir(settings, inst);
  if (Object.keys(r.patch).length) {
    settings = { ...settings, ...r.patch };
    try { safety.writeJsonSafeSync(SETTINGS_FILE(), settings); } catch (e) { log.warn('Ayarlar yazılamadı:', e && e.message); }
  }
  for (const m of r.moved) log.warn(`Kurulum klasöründeki veri dışarı taşındı (${m.key}): ${m.from} → ${m.to}`);
  for (const f of r.failed) log.warn(`Kurulum klasöründeki veri taşınamadı (${f.key}): ${f.from} ${f.error || ''}`);
  if (r.moved.length || r.failed.length) rescued = r;
}

function reportRescued() {
  if (!rescued || !win || process.env.MOLVIEW_TEST) return;
  const en = isEn();
  const name = (k) => ({ workspaceDir: en ? 'Workspace' : 'Çalışma alanı', aiModelsDir: en ? 'AI models' : 'Yapay zekâ modelleri' }[k] || k);
  const lines = [
    ...rescued.moved.map((m) => `${name(m.key)}: ${m.from} → ${m.to}`),
    ...rescued.failed.map((f) => `${name(f.key)}: ${f.from} (${en ? 'could not be moved, move it yourself' : 'taşınamadı, lütfen kendiniz taşıyın'})`),
  ];
  const anyFailed = rescued.failed.length > 0;
  rescued = null;
  dialog.showMessageBox(win, {
    type: anyFailed ? 'warning' : 'info',
    title: en ? 'Your data was moved to a safe place' : 'Verileriniz güvenli bir yere taşındı',
    message: en ? 'These folders were inside the MolView installation folder, which is deleted on every update:' : 'Bu klasörler, her güncellemede silinen MolView kurulum klasörünün içindeydi:',
    detail: `${lines.join('\n')}\n\n${en ? 'They now live outside the installation folder and are kept across updates.' : 'Artık kurulum klasörünün dışında duruyorlar ve güncellemelerde korunurlar.'}`,
  }).catch(() => {});
}

// Arayüz deposunun (localStorage) yedeği: önyükleme betiği (preload) açılışta eksik kayıtları buradan geri yazar
const STORE_BACKUP_FILE = () => path.join(app.getPath('userData'), 'arayuz-deposu.json');
ipcMain.on('store:backup-read', (e) => {
  try { e.returnValue = safety.cleanStore(safety.readJsonSafeSync(STORE_BACKUP_FILE()).data); } catch { e.returnValue = {}; }
});
function writeStoreBackup(snap) {
  const clean = safety.cleanStore(snap);
  if (!Object.keys(clean).length) return; // boş depo dolu yedeğin üzerine yazılmaz
  try { safety.writeJsonSafeSync(STORE_BACKUP_FILE(), clean); } catch (err) { log.warn('Arayüz deposu yedeklenemedi:', err && err.message); }
}
// Açık molekül sekmeleri ve tablo sayfaları: userData/sekmeler, userData/tablolar (electron/docstore.js)
docstore.register({ ipcMain, app, log, allowed: (e) => !!win && !win.isDestroyed() && e.sender === win.webContents });
// Eklentiler: userData/eklentiler (yalnız okunur; betiği arayüzdeki betik iş parçacığı çalıştırır)
plugins.register({ ipcMain, app, log, shell, allowed: (e) => !!win && !win.isDestroyed() && e.sender === win.webContents });
ipcMain.on('store:backup-write', (e, snap) => {
  if (!win || win.isDestroyed() || e.sender !== win.webContents) return;
  writeStoreBackup(snap);
});
const STORE_SNAPSHOT_JS = `(() => { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(${JSON.stringify(safety.STORE_PREFIX)})) o[k] = localStorage.getItem(k); } } catch (e) { /* yoksay */ } return o; })()`;
// Güncellemeden hemen önce: depo yedeklenir ve bekleyen yazımlar diske işlenir
async function secureStoreNow() {
  if (win && !win.isDestroyed()) {
    try {
      const snap = await Promise.race([win.webContents.executeJavaScript(STORE_SNAPSHOT_JS, false), new Promise((r) => setTimeout(() => r(null), 3000))]);
      if (snap) writeStoreBackup(snap);
    } catch { /* yoksay */ }
    // Açık sekmeler ve tablo sayfaları da yazılır (kurulum programı uygulamayı zorla kapatabilir)
    try {
      await Promise.race([win.webContents.executeJavaScript('window.M3D && M3D.flushDocs ? M3D.flushDocs() : null', false), new Promise((r) => setTimeout(r, 4000))]);
    } catch { /* yoksay */ }
  }
  flushStorage();
}
function flushStorage() {
  try { require('electron').session.defaultSession.flushStorageData(); } catch { /* yoksay */ }
}

// Çalışma alanı boş açıldıysa (ör. ayarlar sıfırlandıysa) bilinen yerlerde önceki çalışma alanı aranır
const WS_IGNORED_FILE = () => path.join(app.getPath('userData'), 'sorulmayan-calisma-alanlari.json');
async function offerPreviousWorkspace() {
  if (process.env.MOLVIEW_TEST && !process.env.MOLVIEW_FIND_WS) return;
  if (!win || win.isDestroyed()) return;
  try {
    const ws = getWorkspace();
    if ((await ws.list()).length) return;
    const ignored = new Set(((safety.readJsonSafeSync(WS_IGNORED_FILE()).data || {}).dirs || []).map((d) => String(d).toLowerCase()));
    const get = (k) => { try { return app.getPath(k); } catch { return ''; } };
    const cands = safety.workspaceCandidates({ userData: app.getPath('userData'), installDir: installDir(), documents: get('documents'), desktop: get('desktop'), tempDir: os.tmpdir() });
    const found = safety.findWorkspaces(cands, { current: ws.dir, dataDir: WS_DATA_DIR }).filter((w) => !ignored.has(w.dir.toLowerCase()) && !inInstallDir(w.dir));
    if (!found.length) return;
    const best = found[0];
    log.info(`Önceki çalışma alanı bulundu: ${best.dir} (${best.projects} proje)`);
    const en = isEn();
    const r = await dialog.showMessageBox(win, {
      type: 'question',
      buttons: en ? ['Open this workspace', 'Not now', 'Don’t ask again'] : ['Bu çalışma alanını aç', 'Şimdi değil', 'Bir daha sorma'],
      defaultId: 0,
      cancelId: 1,
      title: en ? 'Previous workspace found' : 'Önceki çalışma alanı bulundu',
      message: en ? 'Your current workspace is empty, but an earlier MolView workspace was found:' : 'Şu anki çalışma alanınız boş, ama daha önceki bir MolView çalışma alanı bulundu:',
      detail: `${best.dir}\n${en ? `${best.projects}${best.projects >= 500 ? '+' : ''} projects` : `${best.projects}${best.projects >= 500 ? '+' : ''} proje`}${found.length > 1 ? `\n\n${en ? 'Others' : 'Diğerleri'}:\n${found.slice(1, 4).map((w) => `${w.dir} (${w.projects})`).join('\n')}` : ''}`,
    });
    if (r.response === 0) {
      let dir = best.dir;
      // Geçici bir yerdeyse (yarım kalmış güncelleme) önce kalıcı bir yere taşınır
      if (safety.isTransientLocation(dir)) {
        const base = installDir() || path.join(app.getPath('userData'), 'kurtarilan');
        const target = safety.siblingDir(installDir() || path.join(base, 'x'), en ? 'MolView Workspace (recovered)' : 'MolView Çalışma Alanı (kurtarılan)');
        if (target) {
          try {
            require('node:fs').renameSync(dir, target);
          } catch {
            require('node:fs').cpSync(dir, target, { recursive: true, errorOnExist: true });
          }
          log.info(`Kurtarılan çalışma alanı taşındı: ${dir} → ${target}`);
          dir = target;
        }
      }
      await saveSettings({ workspaceDir: dir });
      logActivity({ type: 'workspace', action: 'restore', title: dir });
      if (win && !win.isDestroyed()) win.webContents.send('menu', 'workspace');
    } else if (r.response === 2) {
      const list = [...ignored, ...found.map((w) => w.dir.toLowerCase())];
      safety.writeJsonSafeSync(WS_IGNORED_FILE(), { dirs: [...new Set(list)].slice(-50) });
    }
  } catch (e) {
    log.warn('Önceki çalışma alanı aranamadı:', e && e.message);
  }
}

/* ---------- Hata bildirimi ve güncelleme ---------- */
function issueURL() {
  const body = [
    settings.language === 'en' ? '**What happened?**' : '**Ne oldu?**',
    '',
    '',
    settings.language === 'en' ? '**Steps to reproduce**' : '**Nasıl tekrarlanır?**',
    '',
    '',
    '---',
    `MolView ${app.getVersion()} · Electron ${process.versions.electron} · ${process.platform} ${os.release()} (${process.arch})`,
  ].join('\n');
  return `https://github.com/batu-bootless/MolView/issues/new?body=${encodeURIComponent(body)}`;
}

/* ---------- Güncelleme dosyalarının yeri (bkz. update-paths.js) ---------- */
const { updateBaseDir, oldUpdateDirs, writableDir, freeBytes, requiredBytes, isNoSpace } = require('./update-paths');
const { repoOf, pageUrl, latestRelease, isMissingUpdate, shortError } = require('./update-check');
const driveOf = (p) => path.parse(path.resolve(p)).root;
const localAppData = () => process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
const gb = (n) => (n / 1024 ** 3).toFixed(1).replace('.', ',');

let updater = null;
let updateBase = null; // güncellemenin indirildiği/açıldığı klasörün kökü (null: varsayılan yerler)
let updateTemp = null; // kurulum programının geçici klasörü
function useUpdateTemp() {
  if (!updateTemp || !writableDir(updateTemp)) return;
  // Kurulum programı ana süreçten başlatılır ve ortam değişkenlerini devralır; NSIS geçici klasörü
  // (paketin açıldığı yer) TMP/TEMP'ten gelir.
  process.env.TMP = updateTemp;
  process.env.TEMP = updateTemp;
}
// a > b ise pozitif (yalnızca x.y.z sayısal karşılaştırma)
function cmpVersion(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}

const updateRepo = () => repoOf(require('../package.json'));

/** Güncelleme yapılamadı: nedeni ve elle indirme yolu. */
async function updateProblem(message, msg) {
  if (!win) return;
  const isEn = settings.language === 'en';
  const r = await dialog.showMessageBox(win, {
    type: 'warning',
    buttons: isEn ? ['Open download page', 'Close'] : ['İndirme sayfasını aç', 'Kapat'],
    defaultId: 0,
    cancelId: 1,
    title: isEn ? 'Updates' : 'Güncellemeler',
    message,
    detail: `${isEn
      ? 'Check your internet connection and try again from the Help menu, or install the new version from the download page. Your projects and settings are kept.'
      : 'İnternet bağlantınızı denetleyip Yardım menüsünden yeniden deneyin ya da yeni sürümü indirme sayfasından kurun. Projeleriniz ve ayarlarınız korunur.'}${msg ? `\n\n${isEn ? 'Details' : 'Ayrıntı'}: ${shortError(msg)}` : ''}`,
  });
  if (r.response === 0) shell.openExternal(pageUrl(updateRepo()));
}

/* ---------- macOS: uygulamanın kendini güncellemesi (bkz. mac-update.js) ---------- */
// Apple geliştirici sertifikası olmadığı için hazır güncelleyici çalışmaz; güncelleme elle yapılır:
// sürümdeki latest-mac.yml okunur, .dmg indirilip özeti doğrulanır, paket yerine taşınır.
// Kurulum yapılamıyorsa (salt okunur yer, geçici kopya, güncelleme dosyası yok) indirme sayfası açılır.
const MacUp = require('./mac-update');
let macBusy = false;
const macDir = () => path.join(app.getPath('userData'), 'guncelleme');

/** Dış komut (hdiutil, ditto, xattr); hata iletisi komutun kendi çıktısından okunur. */
function runTool(cmd, args) {
  const { execFile } = require('node:child_process');
  return new Promise((ok, no) => {
    execFile(cmd, args, { timeout: 30 * 60 * 1000, maxBuffer: 1 << 20 }, (e, stdout, stderr) => {
      if (e) no(new Error(`${cmd}: ${shortError(String(stderr || '').trim() || e.message)}`));
      else ok({ stdout });
    });
  });
}

/** Sürümdeki latest-mac.yml'den bu işlemcinin dosyası: { url, sha512, size }. */
async function macUpdateFile(tag) {
  const repo = updateRepo();
  const res = await net.fetch(MacUp.ymlUrl(repo, tag), { headers: { 'User-Agent': 'MolView' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} (${MacUp.YML_NAME})`);
  const file = MacUp.pickFile(MacUp.parseYml(await res.text()), process.arch);
  if (!file) throw new Error(`${MacUp.YML_NAME}: bu işlemci için dosya yok (${process.arch}).`);
  return { ...file, url: MacUp.assetUrl(repo, tag, file.url) };
}

/** İndir, doğrula, kur ve istenirse yeniden başlat. */
async function installMacUpdate(version, file) {
  const isEn = settings.language === 'en';
  const notify = (p) => win && win.webContents.send('updater', p);
  const appPath = MacUp.appPathOf(process.execPath);
  const dir = macDir();
  const dest = path.join(dir, `MolView-${version}-${process.arch}.dmg`);
  const lack = MacUp.spaceCheck({ size: file.size, dlDir: dir, appDir: path.dirname(appPath), free: freeBytes });
  if (lack) {
    log.warn(`Güncelleme için yer yetersiz: ${lack.dir} boş ${lack.free}, gerekli ${lack.need}`);
    return dialog.showMessageBox(win, {
      type: 'warning',
      title: isEn ? 'Not enough space' : 'Yeterli alan yok',
      message: isEn ? `Not enough free space for MolView ${version}.` : `MolView ${version} için yeterli boş alan yok.`,
      detail: isEn
        ? `About ${gb(lack.need)} GB is needed in ${lack.dir}; ${gb(lack.free)} GB is free. Free up some space and check for updates again (Help menu).`
        : `${lack.dir} için yaklaşık ${gb(lack.need)} GB gerekiyor; ${gb(lack.free)} GB boş. Biraz yer açıp Yardım menüsünden güncellemeleri yeniden denetleyin.`,
    });
  }
  notify({ state: 'downloading', version });
  try {
    await MacUp.downloadDmg({
      fetch: (u, o) => net.fetch(u, o),
      url: file.url,
      dest,
      sha512: file.sha512,
      size: file.size,
      onProgress: (percent) => notify({ state: 'progress', percent }),
    });
    notify({ state: 'installing', version });
    await MacUp.installApp({ dmg: dest, appPath, run: runTool });
  } catch (e) {
    const msg = String((e && e.message) || e);
    log.warn('Güncelleme kurulamadı (macOS):', msg);
    notify({ state: 'idle' });
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    return updateProblem(isNoSpace(msg)
      ? (isEn ? 'The update could not be installed: not enough disk space.' : 'Güncelleme kurulamadı: diskte yeterli alan yok.')
      : (isEn ? 'The update could not be installed.' : 'Güncelleme kurulamadı.'), msg);
  }
  await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  notify({ state: 'idle' });
  log.info('Güncelleme kuruldu (macOS):', version);
  const r = await dialog.showMessageBox(win, {
    type: 'info',
    buttons: isEn ? ['Restart now', 'Later'] : ['Şimdi yeniden başlat', 'Sonra'],
    defaultId: 0,
    cancelId: 1,
    title: isEn ? 'Update installed' : 'Güncelleme kuruldu',
    message: isEn ? `MolView ${version} is installed.` : `MolView ${version} kuruldu.`,
    detail: isEn
      ? 'The new version opens when the app restarts. Your projects and settings are kept.'
      : 'Yeni sürüm uygulama yeniden başlayınca açılır. Projeleriniz ve ayarlarınız korunur.',
  });
  if (r.response === 0) {
    app.relaunch({ execPath: '/usr/bin/open', args: ['-n', appPath] });
    setImmediate(() => app.quit());
  }
}

async function checkForUpdatesMac(manual) {
  const isEn = settings.language === 'en';
  const info = (message, detail = '') => win && dialog.showMessageBox(win, { type: 'info', title: isEn ? 'Updates' : 'Güncellemeler', message, detail });
  const notify = (payload) => win && win.webContents.send('updater', payload);
  if (macBusy) return manual && info(isEn ? 'An update is already being downloaded.' : 'Güncelleme zaten indiriliyor.');
  if (manual) notify({ state: 'checking' });
  try {
    const rel = await latestRelease({ fetch: (u, o) => net.fetch(u, o), repo: updateRepo() });
    const latest = rel.version;
    if (latest && rel.mac && cmpVersion(latest, app.getVersion()) > 0) {
      let file = null;
      let why = MacUp.blockReason({});
      if (!why) {
        try { file = await macUpdateFile(rel.tag); } catch (e) { why = 'nofile'; log.warn('Mac güncelleme dosyası okunamadı:', String((e && e.message) || e)); }
      }
      const reason = {
        translocated: isEn
          ? 'The app is running from a temporary copy, so it cannot replace itself: move MolView to the Applications folder and open it from there.'
          : 'Uygulama geçici bir kopyadan çalışıyor, bu yüzden kendini değiştiremiyor: MolView’i Uygulamalar klasörüne taşıyıp oradan açın.',
        readonly: isEn
          ? 'The folder the app is in is not writable, so it cannot update itself.'
          : 'Uygulamanın bulunduğu klasör yazılabilir değil, bu yüzden kendini güncelleyemiyor.',
        nofile: isEn ? 'This release has no file that can be installed automatically.' : 'Bu sürümde kendiliğinden kurulabilen dosya yok.',
        unknown: isEn ? 'The application bundle could not be found.' : 'Uygulama paketi bulunamadı.',
      }[why] || '';
      const manual2 = isEn
        ? 'Download the .dmg file for your Mac from the download page, open it and drag MolView into Applications (replace the old one). Your projects and settings are kept.'
        : 'İndirme sayfasından Mac’inize uygun .dmg dosyasını indirip açın ve MolView’i Uygulamalar klasörüne sürükleyin (eskisinin yerine). Projeleriniz ve ayarlarınız korunur.';
      const r = await dialog.showMessageBox(win, {
        type: 'info',
        buttons: file
          ? (isEn ? ['Update and restart', 'Download page', 'Later'] : ['Güncelle ve yeniden başlat', 'İndirme sayfası', 'Sonra'])
          : (isEn ? ['Download', 'Later'] : ['İndir', 'Sonra']),
        defaultId: 0,
        cancelId: file ? 2 : 1,
        title: isEn ? 'Update available' : 'Yeni sürüm var',
        message: isEn ? `MolView ${latest} is available (you have ${app.getVersion()}).` : `MolView ${latest} yayınlandı (sizdeki: ${app.getVersion()}).`,
        detail: file
          ? (isEn
            ? `The new version (about ${gb(file.size)} GB) is downloaded, checked and installed in place of this one; the app then restarts. Your projects and settings are kept.`
            : `Yeni sürüm (yaklaşık ${gb(file.size)} GB) indirilir, doğrulanır ve bunun yerine kurulur; sonra uygulama yeniden başlar. Projeleriniz ve ayarlarınız korunur.`)
          : `${reason}\n\n${manual2}`,
      });
      if (file && r.response === 0) {
        macBusy = true;
        try { await installMacUpdate(latest, file); } finally { macBusy = false; }
      } else if (r.response === (file ? 1 : 0)) shell.openExternal(rel.url);
    } else if (manual && latest && !rel.mac && cmpVersion(latest, app.getVersion()) > 0) {
      info(
        isEn ? 'The update files have not been published yet.' : 'Güncelleme dosyaları henüz yayımlanmamış.',
        isEn
          ? `MolView ${latest} is being published; its Mac files are still being uploaded. Check for updates again from the Help menu in a few minutes.`
          : `MolView ${latest} yayımlanıyor; Mac dosyaları sunucuya yükleniyor. Birkaç dakika sonra Yardım menüsünden güncellemeleri yeniden denetleyin.`,
      );
    } else if (manual) {
      info(isEn ? `MolView is up to date (${app.getVersion()}).` : `MolView güncel (${app.getVersion()}).`);
    }
  } catch (e) {
    const msg = String((e && e.message) || e);
    log.warn('Güncelleme denetlenemedi (macOS):', msg);
    if (manual) updateProblem(isEn ? 'Could not check for updates.' : 'Güncelleme denetlenemedi.', msg);
  }
}

function checkForUpdates(manual) {
  const isEn = () => settings.language === 'en';
  const info = (message, detail = '') => win && dialog.showMessageBox(win, { type: 'info', title: isEn() ? 'Updates' : 'Güncellemeler', message, detail });
  const notify = (payload) => win && win.webContents.send('updater', payload);
  const spaceDetail = (dir, need, free) => {
    const drive = driveOf(dir).replace(/\\$/, '');
    if (isEn()) return `Drive ${drive} has ${gb(free)} GB free${need ? `; about ${gb(need)} GB is needed to download and install the update` : ''}.\nFree up some space on ${drive} and check for updates again (Help menu).`;
    return `${drive} sürücüsünde ${gb(free)} GB boş alan var${need ? `; güncellemeyi indirip kurmak için yaklaşık ${gb(need)} GB gerekiyor` : ''}.\n${drive} sürücüsünde biraz yer açıp güncellemeleri yeniden denetleyin (Yardım menüsü).`;
  };
  if (!app.isPackaged || process.env.MOLVIEW_TEST) return manual && info(isEn() ? 'Updates are not checked in the development build.' : 'Geliştirme sürümünde güncelleme denetlenmez.');
  if (process.platform === 'darwin') return checkForUpdatesMac(manual);
  if (process.env.PORTABLE_EXECUTABLE_DIR) {
    return manual && info(
      isEn() ? 'The portable version does not update itself.' : 'Taşınabilir sürüm kendini güncellemez.',
      isEn() ? 'Download the new version from the releases page, or use the installer for automatic updates.' : 'Yeni sürümü sürümler sayfasından indirin ya da otomatik güncelleme için kurulum sürümünü kullanın.',
    );
  }
  if (!updater) {
    updater = require('electron-updater').autoUpdater;
    updater.logger = log;
    // İndirme, boş alan denetlendikten sonra elle başlatılır (update-available).
    updater.autoDownload = false;
    updater.autoInstallOnAppQuit = true;
    // Paketlenmiş büyük veri değiştiğinde parçalı (differential) indirme çok sayıda küçük istekle
    // çok yavaşlayıp takılabiliyor; tek parça tam indirme daha güvenilir.
    updater.disableDifferentialDownload = true;
    updateBase = updateBaseDir({ localAppData: localAppData() });
    if (updateBase) {
      // İndirme önbelleği: <updateBase>\molview-updater (varsayılanı %LOCALAPPDATA%).
      Object.defineProperty(updater.app, 'baseCachePath', { configurable: true, get: () => updateBase });
      updateTemp = path.join(updateBase, 'gecici');
      log.info('Güncelleme klasörü:', updateBase);
      // Daha önce C:'ye yarım kalmış indirme varsa yer açmak için silinir.
      fs.rm(path.join(localAppData(), `${require('../package.json').name}-updater`), { recursive: true, force: true }).catch(() => {});
      // Önceki sürümlerin güncelleme klasörü (adı kurulum klasörüyle başlıyordu, kurulum programı kendini kapatıyordu)
      for (const d of oldUpdateDirs()) if (path.resolve(d) !== path.resolve(updateBase)) fs.rm(d, { recursive: true, force: true }).catch(() => {});
      app.on('will-quit', useUpdateTemp);
    }
    const workDir = () => updateBase || localAppData();
    updater.on('update-available', async (i) => {
      const need = requiredBytes(i && i.files);
      const free = need ? freeBytes(workDir()) : null;
      if (free != null && free < need) {
        log.warn(`Güncelleme için yer yetersiz: ${workDir()} boş ${free}, gerekli ${need}`);
        const r = await dialog.showMessageBox(win, {
          type: 'warning',
          buttons: isEn() ? ['Try anyway', 'Cancel'] : ['Yine de dene', 'Vazgeç'],
          defaultId: 1,
          cancelId: 1,
          title: isEn() ? 'Not enough space' : 'Yeterli alan yok',
          message: isEn() ? `Not enough free space for MolView ${i.version}.` : `MolView ${i.version} için yeterli boş alan yok.`,
          detail: spaceDetail(workDir(), need, free),
        });
        if (r.response !== 0) return notify({ state: 'idle' });
      }
      updater.fetching = true;
      updater.next = i.version;
      notify({ state: 'downloading', version: i.version });
      updater.downloadUpdate().catch(() => {}); // hatalar 'error' olayıyla gelir
    });
    updater.on('download-progress', (p) => notify({ state: 'progress', percent: Math.max(0, Math.min(100, Math.round((p && p.percent) || 0))) }));
    updater.on('update-not-available', () => {
      if (updater.manual) info(isEn() ? `MolView is up to date (${app.getVersion()}).` : `MolView güncel (${app.getVersion()}).`);
    });
    updater.on('error', (e) => {
      const msg = String((e && e.message) || e);
      const fetching = !!updater.fetching; // indirme mi, yalnız denetim mi yarıda kaldı
      updater.fetching = false;
      log.warn(fetching ? 'Güncelleme indirilemedi:' : 'Güncelleme denetlenemedi:', msg);
      if (fetching) notify({ state: 'idle' });
      if (isNoSpace(msg)) {
        const free = freeBytes(workDir());
        return info(
          isEn() ? 'The update could not be downloaded: not enough disk space.' : 'Güncelleme indirilemedi: diskte yeterli alan yok.',
          free != null ? spaceDetail(workDir(), 0, free) : '',
        );
      }
      if (isMissingUpdate(msg)) {
        return updater.manual && info(
          isEn() ? 'The update files have not been published yet.' : 'Güncelleme dosyaları henüz yayımlanmamış.',
          isEn()
            ? "This happens while a new version's installer files are still being uploaded. Check for updates again from the Help menu in a few minutes."
            : 'Yeni sürümün kurulum dosyaları sunucuya yüklenirken bu ileti çıkar. Birkaç dakika sonra Yardım menüsünden güncellemeleri yeniden denetleyin.',
        );
      }
      // Geçici sunucu ya da ağ hatası: kullanıcıya söylemeden önce bir kez daha denenir
      if (!fetching && updater.retries > 0) {
        updater.retries -= 1;
        updater.retrying = true;
        setTimeout(() => { updater.retrying = false; runUpdateCheck(); }, 4000);
        return undefined;
      }
      // İndirme başladığında "hazır olunca haber verilecek" denmişti: yarıda kalırsa da söylenir
      if (fetching) return updateProblem(isEn() ? 'The update could not be downloaded.' : 'Güncelleme indirilemedi.', msg);
      if (updater.manual) updateProblem(isEn() ? 'Could not check for updates.' : 'Güncelleme denetlenemedi.', msg);
      return undefined;
    });
    updater.on('update-downloaded', async (i) => {
      updater.fetching = false;
      notify({ state: 'ready', version: i.version });
      const r = await dialog.showMessageBox(win, {
        type: 'info',
        buttons: isEn() ? ['Restart and update', 'Later'] : ['Yeniden başlat ve güncelle', 'Sonra'],
        defaultId: 0,
        cancelId: 1,
        title: isEn() ? 'Update ready' : 'Güncelleme hazır',
        message: isEn() ? `MolView ${i.version} has been downloaded.` : `MolView ${i.version} indirildi.`,
        detail: isEn()
          ? 'MolView will close, the update will be installed and MolView will open again by itself (this can take 1–2 minutes). Your projects and settings are kept. If you choose Later, it is installed the next time you close MolView.'
          : 'MolView kapanır, güncelleme kurulur ve MolView kendiliğinden yeniden açılır (1–2 dakika sürebilir). Projeleriniz ve ayarlarınız korunur. "Sonra" derseniz MolView’i bir sonraki kapatışınızda kurulur.',
      });
      if (r.response === 0) {
        forceClose = true;
        // Yapay zekâ motoru (kurulum klasöründeki node.exe) dosyaları kilitlemesin: kurulumdan önce kapanır
        await ai.shutdown().catch(() => {});
        // Arayüz deposu yedeklenir ve diske işlenir: kurulum programı uygulamayı zorla kapatsa da veri kaybolmasın
        await secureStoreNow();
        useUpdateTemp();
        updater.quitAndInstall();
      }
    });
  }
  // Süren bir denetim ya da indirme varken ikincisi başlatılmaz; elle istenen denetimin sonucu her zaman gösterilir
  if (updater.fetching) {
    if (manual) notify({ state: 'downloading', version: updater.next });
    return undefined;
  }
  updater.manual = !!manual || !!(updater.busy && updater.manual);
  if (manual) notify({ state: 'checking' });
  if (updater.busy) return undefined;
  updater.busy = true;
  updater.retries = 1;
  runUpdateCheck();
  return undefined;
}

function runUpdateCheck() {
  updater.checkForUpdates().catch(() => {}).finally(() => { if (!updater.retrying) updater.busy = false; });
}

/* ---------- Açılış ekranı (splash) ---------- */
const SPLASH_MIN_MS = 900; // en az bu kadar görünür kalsın ki bir anlık yanıp sönmesin

function createSplash() {
  if (process.env.MOLVIEW_TEST) return; // E2E paketlerinde ekstra pencere açılmasın
  try {
    splash = new BrowserWindow({
      width: 540,
      height: 360,
      transparent: true,
      frame: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      focusable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      center: true,
      backgroundColor: '#00000000',
      title: 'MolView',
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, javascript: false },
    });
    splash.once('ready-to-show', () => {
      if (!splash || splash.isDestroyed()) return;
      splashShownAt = Date.now();
      splash.show();
    });
    splash.loadFile(path.join(__dirname, 'splash.html'));
    // Güvenlik ağı: ana pencere hazır sinyali gelmezse açılış ekranı ekranda takılı kalmasın
    setTimeout(closeSplash, 20000);
  } catch (e) {
    log.warn('Açılış ekranı açılamadı:', e && e.message);
    splash = null;
  }
}

function closeSplash() {
  if (!splash) return;
  const done = () => {
    if (splash && !splash.isDestroyed()) splash.close();
    splash = null;
  };
  const elapsed = Date.now() - splashShownAt;
  if (splashShownAt && elapsed < SPLASH_MIN_MS) setTimeout(done, SPLASH_MIN_MS - elapsed);
  else done();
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
    closeSplash();
    setTimeout(reportRescued, 1500);
    setTimeout(offerPreviousWorkspace, Number(process.env.MOLVIEW_FIND_WS_MS) || 5000);
  });
  win.on('closed', () => { win = null; panes.destroyAll(); });
  if (qmJobs) qmJobs.reopen();
  // Çıkıştan vazgeçildi: hesap ve rapor pencereleri yok edilmez, gizlenir
  const keepPanes = () => panes.closing(false);
  let stopJobs = false; // hesap ancak pencere gerçekten kapanırken durdurulur
  win.on('close', (e) => {
    // Süren hesap: kapatmak hesabı iptal eder (arka planda çalışmaya devam desteklenmez)
    if (!forceClose && qmJobs && qmJobs.runningCount() > 0 && !process.env.MOLVIEW_TEST) {
      const en = isEn();
      const r = dialog.showMessageBoxSync(win, {
        type: 'warning',
        buttons: en ? ['Cancel the calculation and close', 'Keep working'] : ['Hesabı iptal et ve kapat', 'Vazgeç'],
        defaultId: 1,
        cancelId: 1,
        title: en ? 'Calculation running' : 'Hesap sürüyor',
        message: en ? 'A calculation is still running.' : 'Süren bir hesap var.',
        detail: en ? 'Closing MolView cancels it. Finished steps and the log are kept.' : 'MolView kapanırsa hesap iptal edilir. Biten adımlar ve günlük korunur.',
      });
      if (r === 1) { keepPanes(); e.preventDefault(); return; }
      stopJobs = true;
    }
    if (!dirty || forceClose || process.env.MOLVIEW_TEST) { // testlerde uyarı penceresi açılmaz
      if (stopJobs) qmJobs.shutdown({ waitMs: 3000 });
      return;
    }
    const r = dialog.showMessageBoxSync(win, {
      type: 'warning',
      buttons: en ? ['Save', 'Close without saving', 'Cancel'] : ['Kaydet', 'Kaydetmeden kapat', 'İptal'],
      defaultId: 0,
      cancelId: 2,
      title: en ? 'Unsaved changes' : 'Kaydedilmemiş değişiklikler',
      message: en ? 'There are changes not saved to a project.' : 'Projeye kaydedilmemiş değişiklikler var.',
      detail: settings.restoreTabs === false
        ? (en ? 'Do you want to save before closing? Open tabs with unsaved changes are kept and come back the next time you start MolView.' : 'Kapatmadan önce kaydetmek ister misiniz? Kaydedilmemiş değişikliği olan sekmeler saklanır ve MolView’i yeniden açtığınızda geri gelir.')
        : (en ? 'Do you want to save before closing? Open tabs are kept as they are and come back the next time you start MolView.' : 'Kapatmadan önce kaydetmek ister misiniz? Açık sekmeler olduğu gibi saklanır ve MolView’i yeniden açtığınızda geri gelir.'),
    });
    if (r === 1) { // kaydetmeden kapat
      if (stopJobs) qmJobs.shutdown({ waitMs: 3000 });
      return;
    }
    keepPanes();
    e.preventDefault();
    if (r === 2) stopJobs = false;
    if (r === 0) win.webContents.send('menu', 'save-and-close');
  });

  // Dış bağlantılar (PubChem/RCSB sayfaları) sistem tarayıcısında açılır
  win.webContents.setWindowOpenHandler(({ url }) => {
    const pane = panes.allow(url);
    if (pane) return pane;
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('did-create-window', (child, d) => { if (d) panes.attach(child, d.url); });
  // Ana pencere yeniden yüklenir ya da kapanırsa hesap ve rapor pencerelerinin betikleri de gider
  win.webContents.on('did-start-navigation', (d) => { if (d.isMainFrame && !d.isSameDocument) panes.destroyAll(); });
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
      { name: 'Kuantum hesap dosyaları', extensions: ['log', 'out', 'fchk', 'fch', 'molden', 'wfn', 'cube', 'cub', 'gjf', 'com', 'gjc'] },
      { name: 'Tüm dosyalar', extensions: ['*'] },
    ],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  app.addRecentDocument(r.filePaths[0]);
  return readStructureFile(r.filePaths[0]);
});

// Daha önce kaydedilmiş / açılmış bir dosyanın üzerine yazma (Ctrl+S); başka yollara yazılamaz
ipcMain.handle('file:write', async (_e, { filePath, text }) => {
  if (!writable.has(filePath)) throw new Error('Bu konuma yazma izni yok; "Farklı kaydet" kullanın.');
  await fs.writeFile(filePath, String(text ?? ''), 'utf8');
  app.addRecentDocument(filePath);
  return filePath;
});

ipcMain.handle('menu:bar', () => menuBarLabels());
ipcMain.handle('menu:popup', (e, { index, x, y } = {}) => {
  const m = inAppMenu() && menuTemplate()[index];
  if (!m) return null;
  const items = m.submenu.filter((i) => i.type !== 'separator').map((i) => i.label);
  if (process.env.MOLVIEW_TEST) return items; // testlerde yerel menü açılmaz, içeriği döner
  const z = e.sender.getZoomFactor(); // arayüz büyütülmüşse konum pencere birimine çevrilir
  const at = (v) => Math.max(0, Math.round((Number.isFinite(v) ? v : 0) * z));
  return new Promise((resolve) => {
    Menu.buildFromTemplate(m.submenu).popup({ window: BrowserWindow.fromWebContents(e.sender) || win, x: at(x), y: at(y), callback: () => resolve(items) });
  });
});
ipcMain.handle('settings:get', () => settings);
ipcMain.handle('settings:set', (_e, patch) => saveSettings(patch));

// Arayüzdeki hatalar (window.onerror, yakalanmamış söz reddi) ana günlüğe
ipcMain.on('log:renderer', (_e, { level, message, stack, source }) => {
  const fn = level === 'warn' ? log.warn : level === 'info' ? log.info : log.error;
  fn('[arayüz]', String(message || '').slice(0, 2000), source ? `(${String(source).slice(0, 300)})` : '', stack ? `\n${String(stack).slice(0, 4000)}` : '');
});
ipcMain.handle('log:path', () => log.transports.file.getFile().path);

ipcMain.handle('app:set-dirty', (_e, value) => {
  dirty = !!value;
});

ipcMain.handle('app:close', () => {
  forceClose = true;
  if (win) win.close();
});

// PDF rapor: HTML geçici dosyaya yazılır, görünmez pencerede açılır ve A4 PDF'e basılır
// PDF altbilgisi: düz metin (en çok 160 karakter), HTML kaçışlı
const footerText = (t) => String(typeof t === 'string' && t.trim() ? t : 'MolView raporu').slice(0, 160)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Rapor çıktıları: varsayılan klasör projenin çalışma alanındaki klasörüdür; "proje klasörüne kaydet"
// (direct) iletişim kutusu açmadan yalnız o klasöre, yalnız .pdf/.docx/.html olarak ve üzerine yazmadan yazar.
const DIRECT_EXT = new Set(['.pdf', '.docx', '.html']);
const cleanName = (n, fallback) => path.basename(String(n || '')).replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150) || fallback;
async function projectDir(wsId) {
  if (typeof wsId !== 'string' || !wsId) return null;
  try { return path.dirname(await getWorkspace().absPath(wsId)); } catch { return null; }
}
async function uniquePath(dir, name) {
  const ext = path.extname(name);
  const base = name.slice(0, name.length - ext.length);
  let p = path.join(dir, name);
  for (let i = 2; i < 1000; i++) {
    try { await fs.access(p); } catch { return p; }
    p = path.join(dir, `${base} (${i})${ext}`);
  }
  throw new Error('Uygun dosya adı bulunamadı');
}
async function targetPath({ defaultName, fallback, wsId, direct, title, filters }) {
  const name = cleanName(defaultName, fallback);
  const pdir = await projectDir(wsId);
  if (direct) {
    if (!pdir) throw new Error('Proje klasörü bulunamadı');
    if (!DIRECT_EXT.has(path.extname(name).toLowerCase())) throw new Error('Bu dosya türü proje klasörüne doğrudan kaydedilemez');
    return uniquePath(pdir, name);
  }
  const r = await dialog.showSaveDialog(dialogWin(), { title, defaultPath: path.join(pdir || app.getPath('documents'), name), filters });
  return r.canceled || !r.filePath ? null : r.filePath;
}
// Kenar boşlukları (mm): Dar · Normal · Geniş — rapor editöründeki sayfa yapısıyla aynı
const PDF_MARGINS = { narrow: 12.7, normal: 18, wide: 25.4 };

// Kaydedilen her dosya işlem geçmişine "dışa aktarma" olarak girer (PDF, Word, Excel, PNG, STL, SDF…)
function exportEvent(filePath, wsId) {
  const ext = path.extname(filePath).slice(1).toLowerCase().replace(/[^a-z0-9]/g, '') || 'dosya';
  return { type: 'export', action: ext, title: path.basename(filePath), detail: path.dirname(filePath), ref: typeof wsId === 'string' && wsId ? { project: wsId } : undefined };
}
ipcMain.handle('pdf:export', async (_e, { html, defaultName, footer, page, wsId, direct }) => {
  const filePath = await targetPath({ defaultName, fallback: 'molview-rapor.pdf', wsId, direct, title: 'PDF raporu kaydet', filters: [{ name: 'PDF belgesi', extensions: ['pdf'] }] });
  if (!filePath) return null;
  const pg = page && typeof page === 'object' ? page : {};
  const mm = PDF_MARGINS[pg.margin] || null;
  const inch = (v) => Math.round((v / 25.4) * 1000) / 1000;
  const tmp = path.join(os.tmpdir(), `molview-rapor-${process.pid}-${Date.now()}.html`);
  await fs.writeFile(tmp, String(html), 'utf8');
  const pdfWin = new BrowserWindow({
    show: false,
    width: 900,
    height: 1200,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false },
  });
  try {
    await pdfWin.loadFile(tmp);
    const pdf = await pdfWin.webContents.printToPDF({
      pageSize: 'A4',
      landscape: pg.orient === 'landscape',
      printBackground: true,
      margins: mm ? { top: inch(mm), bottom: inch(mm + 4), left: inch(mm), right: inch(mm) } : { top: 0.5, bottom: 0.6, left: 0.5, right: 0.5 },
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate:
        '<div style="width:100%;font:8px sans-serif;color:#888;padding:0 12mm;display:flex;justify-content:space-between">' +
        `<span>${footerText(footer)}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
    });
    await fs.writeFile(filePath, pdf);
    logActivity(exportEvent(filePath, wsId));
    return filePath;
  } finally {
    pdfWin.destroy();
    fs.unlink(tmp).catch(() => {});
  }
});

ipcMain.handle('file:save', async (_e, { defaultName, text, dataUrl, bytes, filters, title, wsId, direct }) => {
  const filePath = await targetPath({ defaultName, fallback: 'molekul', wsId, direct, title: title || 'Kaydet', filters: filters || [{ name: 'Tüm dosyalar', extensions: ['*'] }] });
  if (!filePath) return null;
  writable.add(filePath);
  if (bytes) {
    await fs.writeFile(filePath, Buffer.from(bytes));
  } else if (dataUrl) {
    const b64 = String(dataUrl).split(',')[1] || '';
    await fs.writeFile(filePath, Buffer.from(b64, 'base64'));
  } else {
    await fs.writeFile(filePath, String(text ?? ''), 'utf8');
  }
  logActivity(exportEvent(filePath, wsId));
  return filePath;
});

// Rapor editöründeki "Yapıştır" düğmesi: odaktaki alana panodan yapıştırır (arayüz panoyu okuyamaz)
// Rapor kendi penceresindeyse istek yine ana pencereden gelir; yapıştırma raporun penceresine gider
ipcMain.handle('edit:paste', (e, kind) => { const w = kind ? panes.get(String(kind)) : null; (w ? w.webContents : e.sender).paste(); return true; });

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

/* ---------- Çalışma alanı (proje kütüphanesi; diskte gerçek klasörler) ---------- */
let workspace = null;
let workspaceDirCache = null;
function resolveWorkspaceDir() {
  return settings.workspaceDir || path.join(app.getPath('userData'), 'workspace');
}
function getWorkspace() {
  const dir = resolveWorkspaceDir();
  if (!workspace || workspaceDirCache !== dir) {
    // Silinen proje/klasör çöp kutusuna gider (geri alınabilir); testlerde kalıcı silinir
    const trash = process.env.MOLVIEW_TEST ? null : (p) => shell.trashItem(p);
    workspace = new Workspace(dir, { docPattern: settings.docPattern, trash });
    workspaceDirCache = dir;
  }
  workspace.setDocPattern(settings.docPattern);
  return workspace;
}
const wsCall = (fn) => async (_e, ...args) => fn(getWorkspace(), ...args);

/* ---------- İşlem geçmişi (çalışma klasöründe .molview-data/activity) ---------- */
let activityLog = null;
let activityDir = null;
function getActivity() {
  const dir = path.join(getWorkspace().dir, WS_DATA_DIR, 'activity');
  if (!activityLog || activityDir !== dir) { activityLog = new ActivityLog(dir); activityDir = dir; }
  return activityLog;
}
// Olayı yaz; açık pencereye bildir (geçmiş sekmesi açıksa yenilenir). Hata işlemi durdurmaz.
async function logActivity(ev) {
  try {
    const e = await getActivity().append(ev, { user: settings.userName || '' });
    if (e && win && !win.isDestroyed()) win.webContents.send('activity', e);
    return e;
  } catch (err) {
    log.warn('İşlem geçmişi yazılamadı:', err && err.message);
    return null;
  }
}
ipcMain.handle('activity:log', (_e, ev) => logActivity(ev).then((e) => !!e));
ipcMain.handle('activity:list', (_e, opts) => getActivity().list(opts && typeof opts === 'object' ? opts : {}));
ipcMain.handle('activity:counts', (_e, year) => getActivity().counts(year));
ipcMain.handle('activity:years', () => getActivity().years());
// Çalışma alanı işlemi + geçmiş kaydı: önce işlem yapılır, başarılıysa olay yazılır
const wsLogged = (fn, toEvent) => async (_e, ...args) => {
  const ws = getWorkspace();
  const before = toEvent.length > 2 ? await ws.list().catch(() => []) : null;
  const out = await fn(ws, ...args);
  const evs = [].concat(toEvent(out, args, before) || []);
  for (const ev of evs.slice(0, 50)) logActivity(ev);
  return out;
};
const recName = (list, id) => { const r = (list || []).find((x) => x.id === id); return r ? r.name : ''; };
const folderTitle = (rel) => String(rel || '').split('/').filter(Boolean).pop() || (isEn() ? 'Workspace' : 'Çalışma alanı');

ipcMain.handle('workspace:info', wsCall((ws) => ws.info()));
ipcMain.handle('workspace:list', wsCall((ws) => ws.list()));
ipcMain.handle('workspace:tree', wsCall((ws) => ws.tree()));
ipcMain.handle('workspace:templates', (_e, lang) => wsTemplates(lang === 'en' ? 'en' : 'tr'));
ipcMain.handle('workspace:read', wsCall((ws, id) => ws.read(id)));
ipcMain.handle('workspace:thumb', async (_e, id) => {
  if (!validWsId(id)) return null;
  try {
    const buf = await fs.readFile(getWorkspace().thumbPath(id));
    return `data:image/png;base64,${buf.toString('base64')}`;
  } catch { return null; }
});
ipcMain.handle('workspace:save', wsLogged((ws, opts) => ws.save(opts || {}), (rec, [opts]) => projectSaveEvent(rec, !(opts && opts.id))));
ipcMain.handle('workspace:rename', wsLogged((ws, opts) => ws.rename(opts || {}), (rec) => ({ type: 'project', action: 'rename', title: rec && rec.name, ref: { project: rec && rec.id } })));
ipcMain.handle('workspace:updateMeta', wsLogged((ws, opts) => ws.updateMeta(opts || {}), (rec) => ({ type: 'project', action: 'meta', title: rec && rec.name, detail: rec && rec.meta ? rec.meta.status : '', ref: { project: rec && rec.id } })));
ipcMain.handle('workspace:duplicate', wsLogged((ws, id) => ws.duplicate(id), (rec) => ({ type: 'project', action: 'duplicate', title: rec && rec.name, ref: { project: rec && rec.id } })));
ipcMain.handle('workspace:delete', wsLogged((ws, id) => ws.delete(id), (_o, [id], before) => ({ type: 'project', action: 'delete', title: recName(before, id) || id })));
ipcMain.handle('workspace:moveProjects', wsLogged((ws, opts) => ws.moveProjects(opts && opts.ids, opts && opts.target),
  (_o, [opts], before) => (Array.isArray(opts && opts.ids) ? opts.ids : []).map((id) => ({ type: 'project', action: 'move', title: recName(before, id), detail: folderTitle(opts.target), ref: { project: id } }))));
ipcMain.handle('workspace:createFolder', wsLogged((ws, opts) => ws.createFolder(opts && opts.parent, opts && opts.name), (_o, [opts]) => ({ type: 'folder', action: 'create', title: opts && opts.name, detail: folderTitle(opts && opts.parent) })));
ipcMain.handle('workspace:renameFolder', wsLogged((ws, opts) => ws.renameFolder(opts && opts.folder, opts && opts.name), (_o, [opts]) => ({ type: 'folder', action: 'rename', title: opts && opts.name, detail: folderTitle(opts && opts.folder) })));
ipcMain.handle('workspace:moveFolder', wsLogged((ws, opts) => ws.moveFolder(opts && opts.folder, opts && opts.target), (_o, [opts]) => ({ type: 'folder', action: 'move', title: folderTitle(opts && opts.folder), detail: folderTitle(opts && opts.target) })));
ipcMain.handle('workspace:deleteFolder', wsLogged((ws, folder) => ws.deleteFolder(folder), (_o, [folder]) => ({ type: 'folder', action: 'delete', title: folderTitle(folder) })));
ipcMain.handle('workspace:applyTemplate', wsLogged((ws, opts) => ws.applyTemplate(opts && opts.parent, opts && opts.key, opts && opts.name, opts && opts.lang === 'en' ? 'en' : 'tr'),
  (_o, [opts]) => ({ type: 'folder', action: 'template', title: (opts && opts.name) || '', detail: folderTitle(opts && opts.parent) })));
ipcMain.handle('workspace:reveal', async (_e, id) => {
  if (!validWsId(id)) return false;
  try { shell.showItemInFolder(await getWorkspace().absPath(id)); return true; } catch { return false; }
});
ipcMain.handle('workspace:openFolder', async (_e, folder) => {
  const abs = await getWorkspace().absFolder(folder || '');
  return shell.openPath(abs);
});
ipcMain.handle('workspace:openDir', () => shell.openPath(getWorkspace().dir));

// Klasör seçimi: boş değil ve çalışma alanı değilse (ör. "Belgeler"), içinde alt klasör önerilir;
// aksi halde seçilen klasörün tüm alt klasörleri çalışma alanında görünürdü.
ipcMain.handle('workspace:setDir', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Çalışma klasörü seç',
    defaultPath: getWorkspace().dir,
    properties: ['openDirectory', 'createDirectory'],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  let dir = r.filePaths[0];
  if (inInstallDir(dir)) {
    await dialog.showMessageBox(win, { type: 'warning', title: isEn() ? 'Workspace folder' : 'Çalışma klasörü', message: installDirWarning() });
    return null;
  }
  let entries = [];
  try { entries = (await fs.readdir(dir)).filter((n) => !n.startsWith('.')); } catch { entries = []; }
  const isWorkspace = await fs.stat(path.join(dir, WS_DATA_DIR)).then(() => true, () => false);
  if (entries.length && !isWorkspace) {
    const en = isEn();
    const sub = en ? 'MolView Workspace' : 'MolView Çalışma Alanı';
    const c = await dialog.showMessageBox(win, {
      type: 'question',
      buttons: en ? ['Create subfolder', 'Use this folder', 'Cancel'] : ['Alt klasör oluştur', 'Bu klasörü kullan', 'Vazgeç'],
      defaultId: 0,
      cancelId: 2,
      title: en ? 'Workspace folder' : 'Çalışma klasörü',
      message: en ? 'This folder already contains other files.' : 'Bu klasörde başka dosyalar var.',
      detail: en
        ? `Every subfolder of the workspace folder appears as a project folder. Create the workspace in a "${sub}" subfolder?`
        : `Çalışma klasörünün tüm alt klasörleri proje klasörü olarak görünür. Çalışma alanı "${sub}" adlı bir alt klasörde oluşturulsun mu?`,
    });
    if (c.response === 2) return null;
    if (c.response === 0) {
      dir = path.join(dir, sub);
      await fs.mkdir(dir, { recursive: true });
    }
  }
  await saveSettings({ workspaceDir: dir });
  return getWorkspace().info();
});

// Dış .molview dosyalarını çalışma alanına (seçili klasöre) al
ipcMain.handle('workspace:import', async (_e, folder) => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Çalışma alanına proje al',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'MolView projesi', extensions: ['molview'] }],
  });
  if (r.canceled || !r.filePaths.length) return { count: 0 };
  const ws = getWorkspace();
  let count = 0;
  for (const fp of r.filePaths) {
    try {
      const stat = await fs.stat(fp);
      if (stat.size > MAX_FILE_BYTES) continue;
      const text = await fs.readFile(fp, 'utf8');
      const rec = await ws.importText(text, path.basename(fp).replace(/\.molview$/i, ''), folder || '');
      count++;
      logActivity({ type: 'project', action: 'import', title: (rec && rec.name) || path.basename(fp), ref: { project: rec && rec.id } });
    } catch { /* bir dosya atlanır */ }
  }
  return { count };
});

// Hesap motorları (isteğe bağlı indirilen kuantum kimya paketi)
require('./engines').register({ ipcMain, app, net, dialog, shell, getWin: () => win, getSettings: () => settings, log });

// Hesap işleri (Hesap ekranı): kuyruk, iptal, sürdürme; iş klasörleri çalışma alanında
const qmJobs = require('./qm').register({
  ipcMain, app, shell, dialog, getWin: () => win, getDialogWin: dialogWin, getSettings: () => settings,
  getWorkspaceDir: () => getWorkspace().dir, logActivity, engines: require('./engines'), log,
});

// Yarı-ampirik kuantum hesap (xtb) köprüsü — paketle gelen ikili yoksa motor paketindeki kullanılır
require('./xtb').register(ipcMain, app);

// Bileşik kaydının ilaç ve spektral bölümleri (getirme + userData/onbellek)
require('./facts').register({ ipcMain, app, net, getSettings: () => settings, log: (t) => log.warn(`[bilgi] ${t}`) });

// Laboratuvar protokolleri (userData/protokoller.json)
require('./protocols').register({ ipcMain, app, dialog, getWin: () => win, log: (t) => log.warn(`[protokol] ${t}`) });

// Yapay zekâ asistanı Mol: internetsiz (model bir kez indirilir ya da içe aktarılır) ya da internetli (kullanıcının anahtarıyla)
const ai = require('./ai').register({
  ipcMain, app, utilityProcess, net, dialog, shell, safeStorage, log,
  getWin: () => win,
  getSettings: () => settings,
  setSettings: (patch) => saveSettings(patch),
  getWorkspace,
  wsDataDir: WS_DATA_DIR,
});

/* ---------- Yaşam döngüsü ---------- */
if (process.argv.includes('--mol-denetle')) {
  // Kurulum programı: indirilecek Mol modeli var mı? Çıkış kodu: 0 yok, 1 Belge araması, 2 model, 3 ikisi
  app.whenReady().then(() => {
    loadSettings();
    let code = 0;
    try {
      const need = ai.setupNeeded();
      code = (need.includes('arama') ? 1 : 0) | (need.some((id) => id !== 'arama') ? 2 : 0);
      log.info(`[asistan] kurulum denetimi: ${need.join(', ') || 'eksik yok'}`);
    } catch (e) {
      log.warn(`[asistan] kurulum denetimi: ${e.message}`);
    }
    app.exit(code);
  });
} else if (process.argv.includes('--mol-kurulum')) {
  // Kurulum programı: Mol modellerini indirme penceresi (bkz. build/installer.nsh)
  loadSettings(); // seçilen model klasörü
  require('./ai/setup').runSetup({ app, BrowserWindow, ai, log, icon: path.join(APP_ROOT, 'build', 'icon.png') });
} else if (!app.requestSingleInstanceLock()) {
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
    loadSettings();
    rescueDataFromInstallDir();
    log.info(`MolView ${app.getVersion()} başladı · Electron ${process.versions.electron} · ${process.platform} ${os.release()}`);
    nativeTheme.themeSource = 'light';
    protocol.handle(SCHEME, async (req) => {
      const { pathname } = new URL(req.url);
      const rel = decodeURIComponent(pathname).replace(/^\/+/, '') || 'index.html';
      const full = path.normalize(path.join(APP_ROOT, rel));
      if (full !== APP_ROOT && !full.startsWith(APP_ROOT + path.sep)) {
        return new Response('Erişim engellendi', { status: 403 });
      }
      // Genişletilmiş kütüphane dosyaları arşiv dışında durur (app.asar.unpacked)
      const file = /[\\/]data[\\/]pack[\\/]xl[-.]/.test(full) ? xlHost.real(full) : full;
      const resp = await net.fetch(pathToFileURL(file).toString());
      // Çapraz köken yalıtımı (SharedArrayBuffer → kenetlenme motorunun çok iş parçacıklı WebAssembly'si).
      // Uygulamanın dış istekleri (bileşik/protein veritabanları) CORS olduğundan require-corp ile çalışır.
      const headers = new Headers(resp.headers);
      // Betik iş parçacığı kullanıcı betiğini derler: kod üretimine yalnız bu dosyada izin verilir,
      // buna karşılık ağ ve başka kaynak yükleme kapatılır. Arayüzün kendi ilkesi (index.html) sıkı kalır.
      if (rel === 'js/script-worker.js') headers.set('Content-Security-Policy', "default-src 'none'; script-src 'self' 'unsafe-eval'; connect-src 'none'");
      headers.set('Cross-Origin-Opener-Policy', 'same-origin');
      headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
      headers.set('Cross-Origin-Resource-Policy', 'same-origin');
      return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers });
    });
    createSplash();
    createWindow();
    // Açılıştan biraz sonra sessizce güncelleme denetimi (yalnızca kurulum sürümü)
    if (settings.checkUpdates) setTimeout(() => checkForUpdates(false), 8000);
    // Yarıda kalmış bir güncellemeden artan klasörler (GB'larca yer tutabilir)
    if (process.platform === 'darwin' && app.isPackaged) setTimeout(() => MacUp.cleanupLeftovers({ appPath: MacUp.appPathOf(process.execPath), downloadDir: macDir() }).catch(() => {}), 12000);
    // Kurulumda seçilip inmemiş Mol modelleri arka planda kaldığı yerden sürer
    setTimeout(() => {
      ai.resumePending();
      // Mol modelini arka planda yükle (taşıma/indirme başlamadıysa): pencere açılınca hazır olur
      setTimeout(() => ai.warmInBackground(), 2000);
    }, Number(process.env.MOLVIEW_AI_RESUME_MS) || 6000);
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  // Uygulama kapanırken hesap ve rapor pencereleri gizlenmez, gerçekten kapanır
  app.on('before-quit', () => panes.closing(true));
  // Arayüz deposunda bekleyen yazımlar kapanışta diske işlenir
  app.on('before-quit', flushStorage);
  // Süren hesap süreçleri uygulamayla birlikte sonlanır (ayrı süreç grubu kendiliğinden ölmez)
  app.on('will-quit', () => { if (qmJobs && qmJobs.runningCount()) qmJobs.shutdown({ waitMs: 0 }); });
}
