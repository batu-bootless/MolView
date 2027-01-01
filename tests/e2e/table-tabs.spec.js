'use strict';
// Tablo sayfaları: ekleme, adlandırma, taşıma, kapatma/geri alma, saklama; "Tabloya kaydet" düğmeleri; süren hesabın kendi sayfasına yazması
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle } = require('./harness');

const sheets = (win) => win.evaluate(() => M3D.table.sheets.map((s) => [s.name, s.kind, s.count]));
const tab = (n) => `#table-tabs .tb-item:nth-child(${n})`;
const heads = (win) => win.$$eval('#table-rows .thead .tcell', (c) => c.map((x) => x.textContent));
const rows = (win) => win.$$eval('#table-rows .trow:not(.thead)', (r) => r.map((x) => [...x.querySelectorAll('.tcell')].map((c) => c.textContent)));

describe('Tablo sayfaları', { timeout: 300000 }, () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-tablolar-'));
  const csv = path.join(userData, 'deney.csv');
  fs.writeFileSync(csv, 'Zaman,Sicaklik,Not\n1,"12,5",a\n2,"3,25",b\n10,"-7,0",c\n');
  const mols = path.join(userData, 'moller.csv');
  fs.writeFileSync(mols, 'Ad,SMILES,IC50\nAspirin,CC(=O)Oc1ccccc1C(=O)O,120\nKafein,CN1C=NC2=C1C(=O)N(C(=O)N2C)C,9\nEtanol,CCO,1500\n');
  let ctx; let win;
  const start = async () => { ctx = await launch({ offline: true, userData }); win = ctx.win; await idle(win); await waitForTitle(win, 'kafein'); };
  before(start);
  after(async () => { if (ctx) await ctx.app.close(); fs.rmSync(userData, { recursive: true, force: true }); });

  it('molekül listesi ilk sayfaya, sayı tablosu veri sayfasına açılır; sayılar sayı gibi sıralanır', async () => {
    await win.click('.view-switch [data-view="table"]');
    assert.deepEqual(await sheets(win), [['Sayfa 1', 'mol', 0]]);
    await win.setInputFiles('#table-file', mols);
    await win.waitForFunction(() => /3 satır içe aktarıldı/.test(document.querySelector('#table-status').textContent));
    await win.setInputFiles('#table-file', csv);
    await win.waitForFunction(() => M3D.table.sheets.length === 2);
    assert.deepEqual(await sheets(win), [['moller', 'mol', 3], ['deney', 'data', 3]]);
    assert.deepEqual(await heads(win), ['Zaman', 'Sicaklik', 'Not']);
    await win.click('#table-rows .thead [data-sort="src:Sicaklik"]');
    assert.deepEqual((await rows(win)).map((r) => r[1]), ['-7,0', '3,25', '12,5']);
    await win.click('#table-rows .thead [data-sort="src:Zaman"]');
    await win.click('#table-rows .thead [data-sort="src:Zaman"]');
    assert.deepEqual((await rows(win)).map((r) => r[0]), ['10', '2', '1']);
    assert.equal(await win.isVisible('#table-compute'), false, 'veri sayfasında özellik hesabı yok');
    await win.click(`${tab(1)} .tb-tab`);
    assert.equal(await win.isVisible('#table-compute'), true);
    await win.click('#table-rows .thead [data-sort="src:IC50"]');
    assert.deepEqual((await rows(win)).map((r) => r[0]), ['Kafein', 'Aspirin', 'Etanol']);
  });

  it('bilgi panelindeki değerler "Kaydedilen veriler" sayfasına satır olur; ikinci kayıt günceller', async () => {
    await win.waitForSelector('#rd-props [data-to-table]');
    await win.click('#rd-props [data-to-table]');
    await win.waitForFunction(() => M3D.table.sheets.length === 3);
    await win.click('#rd-props [data-to-table]');
    await win.waitForTimeout(200);
    assert.deepEqual((await sheets(win))[2], ['Kaydedilen veriler', 'mol', 1]);
    assert.match(await win.textContent('#toast'), /“Kaydedilen veriler” sayfası güncellendi/);
    await win.click(`${tab(3)} .tb-tab`);
    const h = await heads(win);
    const r = (await rows(win))[0];
    assert.equal(r[0], 'Kafein');
    assert.match(r[h.indexOf('Mol kütlesi (g/mol)')], /^194,19/);
    assert.equal(r[h.indexOf('Formül')], 'C8H10N4O2');
  });

  it('sayfa ekleme, yeniden adlandırma, taşıma, kapatma ve geri açma', async () => {
    await win.click('#table-tabs .tb-add');
    assert.equal((await sheets(win)).length, 4);
    await win.dblclick(`${tab(4)} .tb-tab`);
    await win.fill('#table-tabs .tb-input', 'Denemeler');
    await win.press('#table-tabs .tb-input', 'Enter');
    assert.equal((await sheets(win))[3][0], 'Denemeler');
    await win.focus(`${tab(4)} .tb-tab`);
    await win.keyboard.press('Control+Shift+ArrowLeft');
    assert.deepEqual((await sheets(win)).map((s) => s[0]), ['moller', 'deney', 'Denemeler', 'Kaydedilen veriler']);
    await win.click(`${tab(3)} .tb-x`); // boş sayfa iz bırakmadan kapanır
    await win.click(`${tab(2)} .tb-x`);
    assert.deepEqual((await sheets(win)).map((s) => s[0]), ['moller', 'Kaydedilen veriler']);
    assert.match(await win.textContent('#toast'), /“deney” sayfası kapatıldı/);
    await win.click(`${tab(1)} .tb-tab`, { button: 'right' });
    await win.click('.tb-menu button:has-text("Kapatılan sayfayı geri aç")');
    await win.waitForFunction(() => M3D.table.sheets.length === 3);
    assert.deepEqual((await sheets(win))[1], ['deney', 'data', 3]);
  });

  it('satır ve sütun silme, temizleme geri alınabilir', async () => {
    await win.click('#table-rows .thead [data-sort="src:Not"]', { button: 'right' });
    await win.click('.tb-menu button:has-text("Sütunu sil")');
    assert.deepEqual(await heads(win), ['Zaman', 'Sicaklik']);
    await win.click('#table-rows .trow:not(.thead)', { button: 'right' });
    await win.click('.tb-menu button:has-text("Satırı sil")');
    assert.equal((await rows(win)).length, 2);
    await win.click('#table-clear');
    assert.deepEqual((await sheets(win))[1], ['deney', 'mol', 0]);
    await win.click(`${tab(1)} .tb-tab`, { button: 'right' });
    await win.click('.tb-menu button:has-text("Kapatılan sayfayı geri aç")');
    await win.waitForFunction(() => M3D.table.sheets.some((s) => s.kind === 'data' && s.count === 2));
  });

  it('özellik hesabı sürerken başka sayfaya geçilirse sonuç kendi sayfasına yazılır', async () => {
    await win.click(`${tab(1)} .tb-tab`);
    await win.evaluate(() => { document.querySelector('#table-compute').click(); M3D.table.activate(M3D.table.sheets.at(-1).id); });
    await win.waitForFunction(() => !document.querySelector('#table-tabs .tb-item.busy'), null, { timeout: 90000 });
    assert.notEqual(await win.evaluate(() => M3D.table.sheets.findIndex((s) => s.active)), 0);
    await win.click(`${tab(1)} .tb-tab`);
    assert.match(await win.textContent('#table-status'), /3 molekül hesaplandı/);
    assert.ok((await heads(win)).includes('QED'));
  });

  it('sayfalar, sıraları ve kapatılanlar yeniden açılışta geri gelir', async () => {
    const was = await sheets(win);
    await ctx.app.close();
    await start();
    await win.click('.view-switch [data-view="table"]');
    await win.waitForFunction((n) => M3D.table.sheets.length === n, was.length);
    assert.deepEqual((await sheets(win)).map((s) => s[0]), was.map((s) => s[0]));
    for (let i = 0; i < 50 && !(await heads(win)).includes('QED'); i++) await win.waitForTimeout(200); // yavaş makinede çizim sayfa listesinden sonra gelir
    assert.ok((await heads(win)).includes('QED'), 'etkin sayfa hesaplanmış hâliyle açılır');
    assert.deepEqual((await rows(win)).map((r) => r[0]), ['Kafein', 'Aspirin', 'Etanol'], 'sıralama korunur');
    await win.click(`${tab(1)} .tb-tab`, { button: 'right' });
    assert.equal(await win.locator('.tb-menu button:has-text("Kapatılan sayfayı geri aç"):enabled').count(), 0);
    await win.keyboard.press('Escape');
    // Kaydedilen satırdan molekül açılır
    const k = was.findIndex((s) => s[0] === 'Kaydedilen veriler') + 1;
    await win.click(`${tab(k)} .tb-tab`);
    await win.waitForFunction(() => document.querySelectorAll('#table-rows .trow:not(.thead)').length === 1);
    await win.click('#table-rows .trow:not(.thead) .tcell:nth-child(2)');
    await win.waitForFunction(() => document.querySelector('#stage').dataset.view === '3d');
    await waitForTitle(win, 'kafein');
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
