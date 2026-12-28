/*
 * Hesap penceresi: Hesap düğmesi ekranı ayrı bir uygulama penceresinde açar; kurulum sekmeleri, hesap, sonuçlar,
 * grafik ve 3B etkileşimi orada çalışır; pencere kapanınca hesap sürer; ekran ana pencereye alınıp geri ayrılabilir.
 */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launch, waitForTitle, idle, search } = require('./harness');

const env = { MOLVIEW_QM_FAKE_DRIVER: path.join(__dirname, 'fake-qm.js'), MOLVIEW_QM_FAKE_DELAY: '120' };
const jobsDone = (win, n) => win.waitForFunction((k) => M3D.calcCtl.jobs().filter((j) => j.status === 'done').length >= k, n, { timeout: 60000 });
const winInfo = (app) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => /hesap\.html$/.test(w.webContents.getURL())).map((w) => ({ visible: w.isVisible(), menu: w.isMenuBarVisible() })));

describe('Hesap penceresi', () => {
  let ctx;
  let cw;
  const cwErrors = [];
  before(async () => {
    ctx = await launch({ offline: true, windows: true, env });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => { if (ctx) await ctx.app.close(); });

  async function openCalc(sel = '.view-switch [data-view="calc"]') {
    const wait = ctx.app.waitForEvent('window', { timeout: 20000 });
    await ctx.win.click(sel);
    const w = await wait;
    w.on('pageerror', (e) => cwErrors.push(e.message));
    w.on('console', (m) => { if (m.type() === 'error') cwErrors.push(m.text()); });
    await w.waitForSelector('#calc-pane.in-window #calc-run', { timeout: 20000 });
    return w;
  }

  it('Hesapla düğmesi ayrı pencere açar; ana pencerede 3B görünüm kalır', async () => {
    const { win, app } = ctx;
    cw = await openCalc();
    assert.match(cw.url(), /^molview:\/\/app\/hesap\.html$/);
    await cw.waitForFunction(() => document.title === 'Kafein — Hesap', null, { timeout: 10000 });
    assert.equal(await win.$eval('#stage', (s) => s.dataset.view), '3d');
    assert.equal(await win.locator('#calc-pane').count(), 0);
    assert.deepEqual(await winInfo(app), [{ visible: true, menu: false }]);
    const box = await cw.$eval('#calc-viewer canvas', (c) => { const r = c.getBoundingClientRect(); return { w: r.width, h: r.height }; });
    assert.ok(box.w > 300 && box.h > 300, JSON.stringify(box));
    assert.match(await cw.textContent('.calc-win-sum'), /Kafein.*Geometri iyileştirme.*GFN2/);
  });

  it('kurulum sekmeleri: yalnız seçili bölüm görünür, boş sekmeler gizlenir', async () => {
    assert.equal(await cw.isVisible('#calc-job'), true);
    assert.equal(await cw.isVisible('#calc-method'), false);
    assert.equal(await cw.isVisible('#calc-ctab-props'), false, 'GFN2\'de özellik sekmesi yok');
    await cw.click('#calc-ctab-method');
    assert.equal(await cw.isVisible('#calc-method'), true);
    assert.equal(await cw.isVisible('#calc-job'), false);
    await cw.selectOption('#calc-method', 'dft');
    assert.equal(await cw.isVisible('#calc-basis'), true);
    assert.equal(await cw.isVisible('#calc-ctab-props'), true);
    await cw.click('#calc-ctab-solv');
    await cw.selectOption('#calc-solv-model', { index: 1 });
    assert.equal(await cw.isVisible('#calc-solv-name'), true);
    await cw.focus('#calc-ctab-solv');
    await cw.keyboard.press('ArrowLeft');
    assert.equal(await cw.getAttribute('#calc-ctab-method', 'aria-selected'), 'true');
    await cw.click('#calc-reset');
    assert.match(await cw.textContent('.calc-win-sum'), /GFN2/);
    assert.equal(await cw.isVisible('#cw-toast'), true, 'ileti hesap penceresinde görünür');
    assert.equal(await ctx.win.isVisible('#toast'), false);
  });

  it('hesap pencerede koşar, canlı biter; sonuç sekmeleri ve grafik ipucu çalışır', async () => {
    const { win } = ctx;
    await cw.click('#calc-ctab-job');
    await cw.focus('#calc-job');
    await cw.keyboard.press('Control+Enter');
    await jobsDone(win, 1);
    await cw.waitForSelector('#calc-tab-steps', { timeout: 15000 });
    await cw.click('#calc-tab-steps');
    const cv = cw.locator('#calc-results canvas').first();
    await cv.waitFor({ state: 'visible' });
    const b = await cv.boundingBox();
    const tip = () => cw.evaluate(() => [...document.querySelectorAll('#calc-results [class*="tip"]')].some((t) => !t.hidden && t.textContent.trim()));
    let seen = false;
    for (let k = 1; k < 40 && !seen; k++) { await cw.mouse.move(b.x + b.width * (k / 40), b.y + b.height * (0.2 + 0.6 * ((k * 7) % 10) / 10)); seen = await tip(); }
    assert.ok(seen, 'grafik ipucu fareyle görünür');
  });

  it('3B görüntüleyici fareyle döner ve bırakınca durur', async () => {
    const view = () => ctx.win.evaluate(() => { const c = M3D.calcCtl.viewer ? M3D.calcCtl.viewer() : null; return c ? c.getView().slice(4) : null; });
    const v0 = await view();
    assert.ok(v0, 'görüntüleyici erişilebilir');
    const b = await cw.locator('#calc-viewer canvas').boundingBox();
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    await cw.mouse.move(x, y);
    await cw.mouse.down();
    await cw.mouse.move(x + 60, y + 20, { steps: 5 });
    await cw.mouse.up();
    const v1 = await view();
    assert.notDeepEqual(v1, v0);
    await cw.mouse.move(x - 90, y - 60, { steps: 5 });
    assert.deepEqual(await view(), v1, 'düğme bırakıldıktan sonra dönmemeli');
  });

  it('pencere gizlenince hesap sürer; bittiği ana pencerede bildirilir ve pencere anında geri gelir', async () => {
    const { win, app } = ctx;
    await cw.fill('#calc-maxcycles', '150'); // aynı hesabın yinelenmesi sorulmasın
    await cw.click('#calc-run');
    await win.waitForFunction(() => M3D.calcCtl.jobs().length === 2, null, { timeout: 15000 });
    await cw.keyboard.press('Control+w');
    await win.waitForFunction(() => !M3D.calcWindow.isShown(), null, { timeout: 5000 });
    assert.equal((await winInfo(app))[0].visible, false);
    await win.waitForSelector('#sb-jobs:not([hidden])', { timeout: 5000 });
    await jobsDone(win, 2);
    await win.waitForSelector('#sb-jobs', { state: 'hidden', timeout: 5000 });
    await win.waitForFunction(() => /Hesap: Kafein — Bitti/.test(document.querySelector('#toast').textContent), null, { timeout: 10000 });
    await win.click('.view-switch [data-view="calc"]');
    await win.waitForFunction(() => M3D.calcWindow.isShown(), null, { timeout: 5000 });
    assert.equal((await winInfo(app))[0].visible, true);
    assert.equal(await cw.locator('.calc-job').count(), 2);
  });

  it('Sahneye al sonucu ana pencerede açar; sahnede yeni molekül varsa Hesapla onu alır', async () => {
    const { win } = ctx;
    const n = await win.evaluate(() => M3D.viewer.overlays.length);
    await cw.locator('#calc-results .btn.primary', { hasText: 'Sahneye al' }).click();
    await win.waitForFunction((k) => M3D.viewer.overlays.length === k + 1, n, { timeout: 10000 });
    await search(win, 'Aspirin');
    await waitForTitle(win, 'Aspirin');
    await idle(win);
    await win.click('.view-switch [data-view="calc"]');
    await cw.waitForFunction(() => /Aspirin/.test(document.querySelector('.calc-win-sum').textContent), null, { timeout: 10000 });
  });

  it('kılavuz penceresi ve Esc hesap penceresinde çalışır', async () => {
    await cw.click('#calc-guide-open');
    await cw.waitForSelector('dialog.calc-guide-dlg[open]');
    await cw.keyboard.press('Escape');
    await cw.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 5000 });
  });

  it('sonuç tablosu, günlükte arama ve grafik kaydı hesap penceresinde çalışır', async () => {
    const { win, app } = ctx;
    await cw.click('#calc-table');
    await cw.waitForFunction(() => /^2 hesap$/.test((document.querySelector('.calc-jt-status') || {}).textContent || ''), null, { timeout: 15000 });
    assert.equal(await win.locator('.calc-table-dlg').count(), 0, 'tablo ana pencerede açılmaz');
    await cw.focus('.calc-jt-sort[data-col="E"]');
    await cw.keyboard.press('Enter');
    assert.equal(await cw.evaluate(() => document.activeElement.dataset.col), 'E', 'sıralayınca odak başlıkta kalır');
    await cw.click('.calc-table-dlg button:has-text("Tabloyu kopyala")');
    await cw.waitForFunction(() => /Tablo panoya kopyalandı/.test(document.body.textContent), null, { timeout: 5000 });
    assert.equal((await app.evaluate(({ clipboard }) => clipboard.readText())).trim().split('\n').length, 3);
    await cw.locator('.calc-table-dlg tbody .link-btn').first().click();
    await cw.waitForSelector('.calc-table-dlg', { state: 'detached' });
    // Günlük: Ctrl+F odağı arama alanına götürür, eşleşme bu pencerede vurgulanır
    await cw.click('#calc-results [role=tab][data-tab="log"]');
    await cw.waitForFunction(() => /bitti/.test(document.querySelector('.calc-log-text').textContent), null, { timeout: 10000 });
    await cw.evaluate(() => document.activeElement && document.activeElement.blur());
    await cw.keyboard.press('Control+f');
    await cw.waitForFunction(() => document.activeElement.classList.contains('calc-find-q'), null, { timeout: 5000 });
    await cw.keyboard.type('BİTTİ');
    assert.match(await cw.textContent('.calc-find-n'), /^1 \/ \d+$/);
    assert.equal(await cw.evaluate(() => { const n = CSS.highlights.get('calc-find-now'); return n ? [...n][0].toString() : null; }), 'bitti');
    // Grafik penceresi: boyut hesabı ve dosya
    await cw.click('#calc-tab-steps');
    await cw.locator('#calc-results canvas').first().click({ button: 'right' });
    await cw.click('.plot-menu [data-plot="image"]');
    const file = path.join(os.tmpdir(), `molview-pencere-${process.pid}.tif`);
    fs.rmSync(file, { force: true });
    await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, file);
    await cw.click('.plot-dlg [data-img-act="save"]');
    await cw.waitForSelector('.plot-dlg', { state: 'detached', timeout: 15000 });
    for (let k = 0; k < 100 && !(fs.existsSync(file) && fs.statSync(file).size > 8); k++) await new Promise((r) => setTimeout(r, 100));
    assert.equal(fs.readFileSync(file).toString('latin1', 0, 2), 'II');
    fs.rmSync(file, { force: true });
  });

  it('ana pencereye yerleştirilir, tercih saklanır ve yeniden ayrılır', async () => {
    const { win, app } = ctx;
    await cw.click('#calc-dock');
    await win.waitForSelector('.stage[data-view="calc"] #calc-pane:not(.in-window) #calc-run', { timeout: 10000 });
    await win.waitForFunction(() => M3D.calcCtl.jobs().length === 2);
    assert.deepEqual(await winInfo(app), []);
    assert.equal(await win.isVisible('#calc-method'), true, 'ana pencerede bölümler alt alta');
    await win.click('.view-switch [data-view="3d"]');
    await win.click('.view-switch [data-view="calc"]');
    assert.equal(await win.$eval('#stage', (s) => s.dataset.view), 'calc');
    cw = await openCalc('#calc-undock');
    assert.equal(await win.$eval('#stage', (s) => s.dataset.view), '3d', 'ana pencere sahneye döner');
    assert.equal(await cw.locator('.calc-job').count(), 2);
  });

  it('ana pencere yenilenince hesap penceresi kapanır, sonra yeniden açılır', async () => {
    const { win, app } = ctx;
    await win.evaluate(() => localStorage.removeItem('molview.windows'));
    await win.reload();
    await waitForTitle(win, ''); // açık sekme yeniden yüklemede geri gelir
    await idle(win);
    assert.deepEqual(await winInfo(app), []);
    cw = await openCalc();
    await cw.waitForFunction(() => document.querySelectorAll('.calc-job').length === 2, null, { timeout: 10000 });
  });

  it('İngilizce arayüzde pencere de İngilizcedir', async () => {
    const { win } = ctx;
    // Yenileme, evaluate yanıtı döndükten sonra başlar (yoksa yanıt giden sayfayla birlikte kaybolabilir)
    await win.evaluate(async () => { await window.desktop.setSettings({ language: 'en' }); setTimeout(() => location.reload(), 50); });
    await win.waitForFunction(() => M3D.I18N && M3D.I18N.lang === 'en' && M3D.viewer && M3D.viewer.model, null, { timeout: 30000 });
    await idle(win);
    cw = await openCalc();
    await cw.waitForFunction(() => /Calculation$/.test(document.title), null, { timeout: 10000 });
    const tabs = await cw.$$eval('.calc-ctabs button:not([hidden])', (b) => b.map((x) => x.textContent));
    assert.deepEqual(tabs, ['Job type', 'Method', 'Solvent', 'System', 'Advanced']);
    assert.equal(await cw.textContent('#calc-run'), 'Start');
  });

  it('iki pencerede de konsol hatası yok', () => {
    assert.deepEqual(ctx.errors, []);
    assert.deepEqual(cwErrors, []);
  });
});
