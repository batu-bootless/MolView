'use strict';
// Tablo grafikleri: dağılım + regresyon, histogram, kutu, korelasyon haritası, sütun istatistikleri; noktadan molekül açma
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle } = require('./harness');

describe('Tablo grafikleri', { timeout: 300000 }, () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-tablografik-'));
  const mols = path.join(userData, 'moller.csv');
  fs.writeFileSync(mols, 'Ad,SMILES,Doz,Yanit\nEtanol,CCO,1,2.125\nAspirin,CC(=O)Oc1ccccc1C(=O)O,2,4.125\nMetanol,CO,3,6.125\nPropanol,CCCO,4,8.125\nBenzen,c1ccccc1,5,10.125\nFenol,Oc1ccccc1,6,\n');
  const metin = path.join(userData, 'metin.csv');
  fs.writeFileSync(metin, 'Renk,Koku\nsari,yok\nmavi,var\n');
  let ctx; let win;
  before(async () => { ctx = await launch({ offline: true, userData }); win = ctx.win; await idle(win); await waitForTitle(win, 'kafein'); });
  after(async () => { if (ctx) await ctx.app.close(); fs.rmSync(userData, { recursive: true, force: true }); });
  const info = () => win.textContent('dialog.table-chart-dlg .tc-info');

  it('dağılım: bağıntı, regresyon denklemi ve sütun istatistikleri; boş hücre atlanır', async () => {
    await win.click('.view-switch [data-view="table"]');
    assert.equal(await win.isDisabled('#table-charts'), true, 'boş tabloda düğme kapalı');
    await win.setInputFiles('#table-file', mols);
    await win.waitForFunction(() => !document.querySelector('#table-charts').disabled);
    await win.click('#table-charts');
    await win.waitForSelector('dialog.table-chart-dlg .tc-plot canvas');
    assert.deepEqual(await win.$$eval('#tc-x option', (o) => o.map((x) => x.textContent)), ['Doz', 'Yanit'], 'metin sütunları listede yok');
    const t = await info();
    assert.match(t, /n = 5 /);
    assert.match(t, /Pearson r = 1(,0+)? /);
    assert.match(t, /R² = 1/);
    const rows = await win.$$eval('.tc-stat-tbl tbody tr', (r) => r.map((x) => [...x.children].map((c) => c.textContent)));
    assert.deepEqual(rows[0].slice(0, 4), ['Doz', '6', '0', '3,5']);
    assert.deepEqual(rows[1].slice(0, 4), ['Yanit', '5', '1', '6,125'], 'üç haneli ondalık binlik sanılmaz');
  });

  it('histogram, kutu grafiği ve korelasyon haritası çizilir', async () => {
    await win.selectOption('#tc-kind', 'hist');
    assert.match(await info(), /6 satır · \d+ aralık/);
    await win.fill('#tc-bins', '2');
    await win.dispatchEvent('#tc-bins', 'change');
    assert.match(await info(), /6 satır · 2 aralık \(elle\)/);
    assert.equal(await win.isVisible('#tc-y'), false);
    const ink = () => win.$eval('.tc-canvas', (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 200 || d[i + 1] < 200) n++; return n; });
    await win.selectOption('#tc-kind', 'box');
    assert.equal(await win.getAttribute('.tc-canvas', 'aria-label'), 'Sütunların kutu grafiği');
    assert.ok((await ink()) > 300);
    await win.selectOption('#tc-scale', 'shared');
    assert.doesNotMatch(await info(), /kendi ölçeğinde/);
    await win.selectOption('#tc-kind', 'corr');
    assert.ok((await ink()) > 1000);
  });

  it('istatistikler kendi sayfasına yazılır', async () => {
    const once = await win.evaluate(() => M3D.table.sheets.length);
    await win.click('#tc-sheet');
    await win.waitForFunction((n) => M3D.table.sheets.length === n + 1, once);
    assert.ok(await win.evaluate(() => M3D.table.sheets.some((s) => /^Sütun istatistikleri/.test(s.name) && s.count === 2)));
  });

  it('noktaya tıklayınca pencere kapanır ve o satırın molekülü açılır', async () => {
    await win.evaluate(() => { document.querySelector('dialog.table-chart-dlg')?.close(); M3D.table.activate(M3D.table.sheets.find((s) => s.kind === 'mol').id); });
    await win.waitForFunction(() => M3D.table.sheet.kind === 'mol' && M3D.table.viewCount() === 6);
    await win.click('#table-charts');
    await win.waitForSelector('dialog.table-chart-dlg .tc-plot .plot');
    assert.match(await info(), /Noktaya tıklayınca/);
    await win.evaluate(() => document.querySelector('.tc-plot .plot').__plot.pick(0, 4));
    await win.waitForFunction(() => !document.querySelector('dialog.table-chart-dlg'));
    await waitForTitle(win, 'benz');
  });

  it('sayısal sütun yoksa açıklama gösterilir', async () => {
    await win.click('.view-switch [data-view="table"]');
    await win.setInputFiles('#table-file', metin);
    await win.waitForFunction(() => M3D.table.sheet.name === 'metin');
    await win.click('#table-charts');
    assert.match(await win.textContent('dialog.table-chart-dlg'), /sayısal sütun yok/);
    await win.click('dialog.table-chart-dlg button:has-text("Kapat")');
  });
});
