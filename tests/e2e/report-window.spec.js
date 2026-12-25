/*
 * Rapor penceresi: Rapor düzenleyicisi ayrı bir uygulama penceresinde açılır; yazma, biçim, resim, bul-değiştir, pano,
 * kaydetme ve kısayollar orada çalışır; ana pencere 3B görünümde kalır; pencere kapanınca yazılan rapor kaybolmaz.
 */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launch, waitForTitle, idle } = require('./harness');

const keep = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-rapor-pencere-'));
const menu = (app, action) => app.evaluate(({ BrowserWindow }, a) => BrowserWindow.getAllWindows().find((w) => /index\.html$/.test(w.webContents.getURL())).webContents.send('menu', a), action);
const wins = (app) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => /rapor\.html$/.test(w.webContents.getURL())).map((w) => ({ visible: w.isVisible(), menu: w.isMenuBarVisible() })));

describe('Rapor penceresi', { timeout: 300000 }, () => {
  let ctx;
  let rw;
  const rwErrors = [];
  before(async () => {
    ctx = await launch({ offline: true, windows: true, userData: keep });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => {
    if (ctx) await ctx.app.close().catch(() => {});
    fs.rmSync(keep, { recursive: true, force: true });
  });

  async function openReport(act = () => menu(ctx.app, 'view-report')) {
    const wait = ctx.app.waitForEvent('window', { timeout: 20000 });
    await act();
    const w = await wait;
    w.on('pageerror', (e) => rwErrors.push(e.message));
    w.on('console', (m) => { if (m.type() === 'error') rwErrors.push(m.text()); });
    await w.waitForSelector('#report-pane.in-window', { timeout: 20000 });
    return w;
  }
  const html = () => rw.evaluate(() => document.querySelector('#rp-editor').innerHTML);
  async function select(text) {
    assert.ok(await rw.evaluate((t) => {
      const ed = document.querySelector('#rp-editor');
      ed.focus();
      const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const i = n.data.indexOf(t);
        if (i < 0) continue;
        const r = document.createRange();
        r.setStart(n, i); r.setEnd(n, i + t.length);
        const s = getSelection();
        s.removeAllRanges(); s.addRange(r);
        return true;
      }
      return false;
    }, text), text);
    await rw.waitForTimeout(120);
  }

  it('Rapor ayrı pencerede şablon galerisiyle açılır; ana pencerede 3B görünüm kalır', async () => {
    const { win, app } = ctx;
    rw = await openReport();
    assert.match(rw.url(), /^molview:\/\/app\/rapor\.html$/);
    await rw.waitForFunction(() => document.querySelector('[data-tpl="analiz"] .rp-mini-doc h1')?.textContent === 'Analiz Raporu', null, { timeout: 30000 });
    assert.equal(await rw.isVisible('#rp-gallery'), true);
    assert.equal(await win.$eval('#stage', (s) => s.dataset.view), '3d');
    assert.equal(await win.locator('#report-pane').count(), 0);
    assert.deepEqual(await wins(app), [{ visible: true, menu: false }]);
    assert.equal(await rw.title(), 'Rapor');
  });

  it('şablondan rapor: ilk yönerge seçili gelir, yazılır ve biçimlenir', async () => {
    await rw.click('[data-tpl="analiz"] .rp-card-page');
    await rw.waitForFunction(() => document.querySelector('#rp-editor h1')?.textContent === 'Analiz Raporu', null, { timeout: 30000 });
    await rw.waitForFunction(() => document.title === 'Analiz raporu — Rapor', null, { timeout: 5000 });
    assert.match(await rw.evaluate(() => getSelection().toString()), /^\[.*\]$/);
    await rw.keyboard.type('Numune B-42 incelendi, sonuç uygun.');
    await select('B-42');
    await rw.click('#rp-tabs [data-tab="home"]');
    await rw.click('#rp-tp-home [data-cmd="bold"]');
    assert.match(await html(), /<b>B-42<\/b>/);
    await rw.waitForFunction(() => document.querySelector('#rp-tp-home [data-cmd="bold"]').getAttribute('aria-pressed') === 'true', null, { timeout: 5000 });
    await select('sonuç uygun');
    await rw.selectOption('#rp-tp-home [data-sel="font"]', 'Georgia');
    await rw.waitForFunction(() => /font-family: Georgia[^"]*">sonuç uygun</.test(document.querySelector('#rp-editor').innerHTML), null, { timeout: 5000 });
    await select('incelendi');
    await rw.click('#rp-tp-home [data-pop="color"]');
    await rw.click('#rp-pop [data-color="C53030"]');
    await rw.waitForFunction(() => /color:[^"]*">incelendi</.test(document.querySelector('#rp-editor').innerHTML), null, { timeout: 5000 });
    // Açılır kutu, pencerenin başka yerine basınca kapanır
    await rw.click('#rp-tp-home [data-pop="color"]');
    await rw.waitForSelector('#rp-pop:not([hidden])');
    await rw.mouse.click(10, 500);
    await rw.waitForSelector('#rp-pop', { state: 'hidden', timeout: 5000 });
  });

  it('bul ve değiştir vurgusu bu pencerededir; Ctrl+F çalışır', async () => {
    await rw.focus('#rp-editor');
    await rw.keyboard.press('Control+f');
    await rw.waitForSelector('#rp-find:not([hidden])');
    await rw.fill('#rp-find-q', 'uygun');
    await rw.waitForFunction(() => /^1 \/ \d+$/.test(document.querySelector('#rp-find-count').textContent), null, { timeout: 5000 });
    assert.equal(await rw.evaluate(() => [...CSS.highlights.get('rp-find-cur')][0].toString().toLocaleLowerCase('tr')), 'uygun');
    await rw.keyboard.press('Escape');
    await rw.waitForSelector('#rp-find', { state: 'hidden' });
  });

  it('araç çubuğu iki satırda kalır, katlanır ve sekmeyle geçici açılır; seçim saklanır', async () => {
    const top = () => rw.evaluate(() => Math.round(document.querySelector('#rp-scroll').getBoundingClientRect().top));
    await rw.setViewportSize({ width: 1320, height: 860 });
    for (const t of ['file', 'home', 'insert', 'table', 'layout', 'mol', 'view']) {
      await rw.click(`#rp-tabs [data-tab="${t}"]`);
      assert.ok((await top()) <= 72, `${t}: ${await top()} px`);
    }
    await rw.click('#rp-tabs [data-tab="home"]');
    await rw.click('#rp-fold');
    assert.ok((await top()) <= 38, 'katlanınca yalnız başlık satırı kalır');
    assert.equal(await rw.isVisible('#rp-tp-home'), false);
    await rw.click('#rp-tabs [data-tab="layout"]');
    assert.equal(await rw.isVisible('#rp-tp-layout [data-cmd="orient:landscape"]'), true, 'sekmeye basınca düğmeler açılır');
    assert.ok((await top()) <= 38, 'sayfa aşağı kaymaz');
    await rw.click('#rp-scroll', { position: { x: 20, y: 400 } });
    assert.equal(await rw.isVisible('#rp-tp-layout'), false);
    assert.equal(await ctx.win.evaluate(() => JSON.parse(localStorage.getItem('molview.report.fold'))), true);
    await rw.dblclick('#rp-tabs [data-tab="home"]');
    assert.equal(await rw.isVisible('#rp-tp-home'), true, 'çift tıklama şeridi geri getirir');
    assert.equal(await rw.selectOption('#rp-tp-home [data-sel="style"]', 'p').then((v) => v[0]), 'p');
  });

  it('panodan yapıştırma düğmesi ve dosyadan resim', async () => {
    const { app } = ctx;
    await rw.evaluate(() => {
      const ed = document.querySelector('#rp-editor');
      const p = document.createElement('p');
      p.innerHTML = '<br>';
      ed.append(p);
      ed.focus();
      const r = document.createRange();
      r.setStart(p, 0);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
    });
    await rw.waitForTimeout(120);
    await app.evaluate(({ clipboard }) => clipboard.writeText('panodan gelen satır'));
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => /rapor/.test(w.webContents.getURL())).focus());
    await rw.click('#rp-tp-home [data-cmd="paste"]');
    await rw.waitForFunction(() => /panodan gelen satır/.test(document.querySelector('#rp-editor').innerText), null, { timeout: 8000 });
    const n = await rw.locator('#rp-editor img').count();
    await rw.click('#rp-tabs [data-tab="insert"]');
    const chooser = rw.waitForEvent('filechooser', { timeout: 10000 });
    await rw.click('#rp-tp-insert [data-cmd="image"]');
    await (await chooser).setFiles(path.join(__dirname, '..', '..', 'build', 'icon.png'));
    await rw.waitForFunction((k) => document.querySelectorAll('#rp-editor img').length === k + 1, n, { timeout: 10000 });
  });

  it('Ctrl+S: proje formu ana pencerede açılır, kaydedince rapor penceresine dönülür', async () => {
    const { win, app } = ctx;
    await rw.focus('#rp-editor');
    await rw.keyboard.press('Control+s');
    await win.waitForSelector('#dossier-dialog[open]', { timeout: 15000 });
    await win.fill('#dossier-name', 'Pencere denemesi');
    await win.click('#dossier-save');
    await rw.waitForFunction(() => /^Kaydedildi/.test(document.querySelector('#rp-savestate').textContent), null, { timeout: 15000 });
    await win.waitForFunction(() => M3D.reportWindow.isShown(), null, { timeout: 5000 });
    assert.equal((await wins(app))[0].visible, true);
    const rel = await win.evaluate(async () => (await window.desktop.workspace.list()).find((r) => r.id === M3D.project.state.id).path);
    const saved = JSON.parse(fs.readFileSync(path.join(keep, 'workspace', rel), 'utf8'));
    assert.match(saved.reports[0].html, /<b>B-42<\/b>/);
    // İkinci kayıt soru sormadan üzerine yazar
    await rw.focus('#rp-editor');
    await rw.keyboard.type('Ek satır.');
    await rw.waitForFunction(() => /Kaydedilmedi|değişiklik/i.test(document.querySelector('#rp-savestate').textContent), null, { timeout: 5000 });
    await rw.keyboard.press('Control+s');
    await rw.waitForFunction(() => /^Kaydedildi/.test(document.querySelector('#rp-savestate').textContent), null, { timeout: 15000 });
    assert.equal(await win.locator('#dossier-dialog[open]').count(), 0);
  });

  it('pencere kapanınca rapor kaybolmaz; yeniden açılınca kaldığı yerden sürer', async () => {
    const { win, app } = ctx;
    const before = await html();
    await rw.keyboard.press('Control+w');
    await win.waitForFunction(() => !M3D.reportWindow.isShown(), null, { timeout: 5000 });
    assert.equal((await wins(app))[0].visible, false);
    await menu(app, 'view-report');
    await win.waitForFunction(() => M3D.reportWindow.isShown(), null, { timeout: 5000 });
    assert.equal(await html(), before);
    assert.equal(await rw.getAttribute('#report-pane', 'data-mode'), 'edit');
  });

  it('PDF raporun kendisinden üretilir', async () => {
    const { app } = ctx;
    const file = path.join(keep, 'rapor.pdf');
    await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, file);
    await rw.click('#rp-pdf');
    for (let k = 0; k < 150 && !(fs.existsSync(file) && fs.statSync(file).size > 1000); k++) await new Promise((r) => setTimeout(r, 200));
    assert.equal(fs.readFileSync(file).toString('latin1', 0, 5), '%PDF-');
    await rw.waitForSelector('#cw-busy', { state: 'hidden', timeout: 10000 });
  });

  it('ana pencereye yerleştirilir ve yeniden ayrılır; metin korunur', async () => {
    const { win, app } = ctx;
    await menu(app, 'report-dock');
    await win.waitForSelector('.stage[data-view="report"] #report-pane:not(.in-window) #rp-editor', { timeout: 10000 });
    assert.deepEqual(await wins(app), []);
    assert.match(await win.innerText('#rp-editor'), /B-42/);
    rw = await openReport(() => menu(app, 'report-dock'));
    assert.equal(await win.$eval('#stage', (s) => s.dataset.view), '3d');
    assert.match(await rw.innerText('#rp-editor'), /B-42/);
    await rw.focus('#rp-editor');
    await rw.keyboard.type('Yeniden ayrıldı. ');
    assert.match(await html(), /Yeniden ayrıldı\./);
  });

  it('proje açılınca pencere kendiliğinden çıkmaz; ana pencere yenilenince kapanır', async () => {
    const { win, app } = ctx;
    await win.reload();
    await waitForTitle(win, 'Kafein');
    await idle(win);
    assert.deepEqual(await wins(app), []);
    // Çalışma alanında proje varken pencere açılışta kendiliğinden gelir
    await win.waitForSelector('#workspace-dialog[open]', { timeout: 30000 });
    await win.locator('#workspace-dialog [data-id] h4, #workspace-dialog [data-id] .ws-name').first().dblclick();
    await win.waitForFunction(() => M3D.project.state.id && M3D.Report.count() === 1, null, { timeout: 20000 });
    assert.deepEqual(await wins(app), []);
    rw = await openReport();
    await rw.waitForFunction(() => /B-42/.test(document.querySelector('#rp-editor').innerText), null, { timeout: 10000 });
  });

  it('iki pencerede de konsol hatası yok', () => {
    assert.deepEqual(ctx.errors, []);
    assert.deepEqual(rwErrors, []);
  });
});
