/* E2E yardımcıları: MolView masaüstü uygulamasını Playwright ile başlatır ve sürer. */
'use strict';
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const { _electron: electron } = require('playwright-core');

const ROOT = path.join(__dirname, '..', '..');
const ELECTRON = require(path.join(ROOT, 'node_modules/electron'));
const IGNORED_CONSOLE = /GL Driver|GPU stall|Autofill|DevTools/;

async function launch({ offline = false, args = [], userData: keep = null, xl = false, windows = false, env: extraEnv = {} } = {}) {
  // Her çalıştırma temiz bir kullanıcı veri klasörüyle başlar (son açılanlar, ayarlar, tek örnek kilidi);
  // userData verilirse o klasör kullanılır ve silinmez (yeniden başlatma testleri)
  // xl=false (varsayılan): genişletilmiş kütüphane (3M) yüklenmez — açılış hızlı, CI'da kaynak dostu.
  // Yalnızca genişletilmiş kütüphaneyi sınayan paket xl:true geçer.
  const userData = keep || fs.mkdtempSync(path.join(os.tmpdir(), 'molview-userdata-'));
  const env = { ...process.env, MOLVIEW_TEST: '1', MOLVIEW_USER_DATA: userData, ...extraEnv };
  if (!xl) env.MOLVIEW_NO_XL = '1';
  // Hesap ve Rapor ekranlarını sınayan paketler onları ana pencerede sürer; ayrı pencereleri calc-window.spec.js ve
  // report-window.spec.js sınar
  if (!windows) env.MOLVIEW_EMBED_PANES = '1';
  // Yavaş/yüklü CI makinelerinde Electron bazen başlatmada takılır; geçici başlatma
  // hatalarında bir kez daha denenir ki bütün paket boşuna kırmızıya düşmesin.
  const launchOpts = { executablePath: ELECTRON, args: ['--no-sandbox', ROOT, ...args], cwd: ROOT, env, timeout: 120000 };
  let app;
  for (let attempt = 1; ; attempt++) {
    try {
      app = await electron.launch(launchOpts);
      break;
    } catch (e) {
      if (attempt >= 3 || !/Timeout|Target page|crashed|closed|ECONNREFUSED/i.test(String(e))) throw e;
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  if (!keep) app.on('close', () => fs.rmSync(userData, { recursive: true, force: true }));
  if (offline) {
    // İnternet yokmuş gibi: bütün http(s) istekleri iptal edilir (uygulama dosyaları molview:// ile gelir)
    await app.evaluate(({ session }) => {
      session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (_d, cb) => cb({ cancel: true }));
    });
  }
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  win.on('console', (m) => {
    if (m.type() !== 'error' || IGNORED_CONSOLE.test(m.text())) return;
    // İnternetsiz kipte engellenen istekler beklenen durumdur
    if (offline && /ERR_BLOCKED_BY_CLIENT/.test(m.text())) return;
    errors.push(`console: ${m.text()}`);
  });
  return { app, win, errors };
}

const lower = (s) => String(s).toLocaleLowerCase('tr');

async function waitForTitle(win, text, timeout = 60000) {
  await win.waitForFunction(
    (t) => (document.querySelector('#info h2')?.textContent || '').toLocaleLowerCase('tr').includes(t),
    lower(text),
    { timeout },
  );
}

/**
 * Yeni pencere düzeninde açılışta Belge ağacı ve Denetçi görünür. Kütüphaneyi ve bilgi kartlarını sınayan paketler için
 * kullanıcının yapacağı gibi o sekmelere geçilir; { panels: false } verilirse düzen açıldığı gibi kalır.
 */
async function idle(win, { panels = true } = {}) {
  await ready(win);
  if (!panels || (await win.$('dialog[open]'))) return; // açık pencere arkadaki sekmeleri kapatır
  for (const id of ['#tab-library', '#tab-info']) {
    if ((await win.isVisible(id).catch(() => false)) && (await win.getAttribute(id, 'aria-selected')) !== 'true') await win.click(id);
  }
}

async function ready(win) {
  // #loading HTML'de gizli başlar; betikler (sayfa sonunda) çalışmadan önce de gizli görünür.
  // Bu yüzden uygulama betiğinin kurulumunu bitirmesi (M3D.calcCtl, app.js'in son adımlarından) de beklenir.
  await win.waitForFunction(() => document.readyState === 'complete' && window.M3D && M3D.project && M3D.calcCtl &&
    document.querySelector('#loading').hidden, null, { timeout: 90000 });
}

async function search(win, query) {
  await win.fill('#search-input', query);
  await win.press('#search-input', 'Enter');
}

// Sahne alanının kırpılmış görüntüsü: öğe görüntüsü "durgunluk" bekler, molekül dönerken bu hiç olmaz
async function viewerHash(win) {
  const clip = await win.locator('#viewer').boundingBox();
  return crypto.createHash('md5').update(await win.screenshot({ clip })).digest('hex');
}

/** Dosya yazılıp bitene kadar bekler (dosya belirir belirmez okumak boş ya da yarım içerik döndürebilir). */
async function waitFile(file, timeout = 30000) {
  const t0 = Date.now();
  let last = -1;
  while (Date.now() - t0 < timeout) {
    const size = fs.existsSync(file) ? fs.statSync(file).size : -1;
    if (size > 0 && size === last) return fs.readFileSync(file);
    last = size;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`dosya yazılmadı: ${file}`);
}

/** Süresi `ms` olan görünüm geçişini bekler: süre dolduktan sonraki ilk karede geçiş tamamlanmıştır (yavaş makinede kareler gecikir). */
async function glide(win, ms = 700) {
  await win.waitForTimeout(ms);
  await win.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

/** Çalışma alanı düğmesinin okundaki menüden Rapor, Protokol ya da Dosya aç. */
async function docsMenu(win, id) {
  if (!(await win.isVisible('#docs-menu'))) await win.click('#open-docs');
  await win.click(id);
}
const reportView = (win) => docsMenu(win, '#open-report');
const protocolView = (win) => docsMenu(win, '#open-protocol');

// Ayarlar penceresi bölümlere ayrıldı: alanına dokunmadan önce bölümünü aç
async function settingsTab(win, page) {
  await win.click(`#st-tab-${page}`);
  await win.waitForSelector(`#st-page-${page}:not([hidden])`);
}

/** Şerit düğmesi: sekmesini açar, sonra tıklar; dar pencerede "»" menüsüne geçmişse oradan. */
async function ribbon(win, key) {
  const at = `#ts-${key}`;
  if (!(await win.isVisible(at))) {
    const tab = await win.$eval(at, (b) => { const p = b.closest('.rb-panel'); return p ? p.dataset.rb : null; });
    if (tab && (await win.isVisible(`#rb-tab-${tab}`))) await win.click(`#rb-tab-${tab}`);
  }
  if (await win.isVisible(at)) { await win.click(at); return; }
  await win.click('#ts-more');
  await win.waitForSelector('.ts-pop .ts-more-item');
  const title = await win.getAttribute(at, 'title');
  await win.click(`.ts-pop .ts-more-item:has-text("${title.split(/: | \(/)[0]}")`);
}

module.exports = { ribbon, ROOT, launch, waitForTitle, idle, search, viewerHash, waitFile, glide, docsMenu, reportView, protocolView, settingsTab };
