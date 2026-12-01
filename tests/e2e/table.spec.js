'use strict';
/*
 * Toplu analiz tablosu: CSV/Excel/SDF içe aktarma, ilaç benzerliği/uyarı/çözünürlük hesabı,
 * sıralama ve süzme, CSV/Excel/SDF/PDF dışa aktarma, satırdan 3B'de açma.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle } = require('./harness');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-tablo-'));
const CSV = path.join(tmp, 'liste.csv');
fs.writeFileSync(
  CSV,
  'Ad,SMILES\nAspirin,CC(=O)Oc1ccccc1C(=O)O\nKafein,CN1C=NC2=C1C(=O)N(C(=O)N2C)C\nParasetamol,CC(=O)Nc1ccc(O)cc1\nBenzen,c1ccccc1\nEtanol,CCO\nBenzokinon,O=C1C=CC(=O)C=C1\n',
);
async function stubSave(app, file) {
  await app.evaluate(({ dialog }, f) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: f });
  }, file);
}
async function waitFile(file, timeout = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (fs.existsSync(file) && fs.statSync(file).size > 0) return fs.readFileSync(file);
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`dosya yazılmadı: ${file}`);
}

describe('Toplu analiz tablosu', { timeout: 600000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.click('[data-view="table"]');
    await ctx.win.waitForSelector('.stage[data-view="table"] .table-pane');
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('CSV içe aktarılır, başlık satırı dışlanır, adlar ayrışır', async () => {
    const { win } = ctx;
    await win.setInputFiles('#table-file', CSV);
    await win.waitForFunction(() => /satır içe aktarıldı/.test(document.querySelector('#table-status').textContent), null, { timeout: 15000 });
    const rows = await win.$$eval('#table-rows .trow:not(.thead)', (r) => r.length);
    assert.equal(rows, 6, `satır ${rows}`);
    const firstName = await win.$eval('#table-rows .trow:not(.thead) .tcell', (c) => c.textContent);
    assert.equal(firstName, 'Aspirin');
  });

  it('özellikler hesaplanır (QED, logS, uyarılar dolu)', async () => {
    const { win } = ctx;
    await win.click('#table-compute');
    await win.waitForFunction(() => /molekül hesaplandı/.test(document.querySelector('#table-status').textContent), null, { timeout: 120000 });
    // QED sütununa göre sırala, aspirin değerini doğrula
    const vals = await win.evaluate(() => {
      const head = [...document.querySelectorAll('#table-rows .thead .tcell')].map((c) => c.dataset.sort);
      const qi = head.indexOf('qed');
      const rows = [...document.querySelectorAll('#table-rows .trow:not(.thead)')];
      const out = {};
      for (const r of rows) {
        const cells = r.querySelectorAll('.tcell');
        out[cells[0].textContent] = cells[qi].textContent;
      }
      return out;
    });
    const asp = Number(vals['Aspirin'].replace(',', '.'));
    assert.ok(asp > 0.5 && asp < 0.6, `aspirin QED ${vals['Aspirin']}`);
    // Benzokinon PAINS uyarısı (warn hücresi)
    const painsWarn = await win.evaluate(() => {
      const head = [...document.querySelectorAll('#table-rows .thead .tcell')].map((c) => c.dataset.sort);
      const pi = head.indexOf('pains');
      const r = [...document.querySelectorAll('#table-rows .trow:not(.thead)')].find((x) => x.querySelector('.tcell').textContent === 'Benzokinon');
      return r ? r.querySelectorAll('.tcell')[pi].textContent : null;
    });
    assert.equal(painsWarn, 'var', 'benzokinon PAINS');
  });

  it('süzgeç: öncü benzeri (QED ≥ 0,5)', async () => {
    const { win } = ctx;
    await win.selectOption('#table-filter-preset', 'lead');
    await win.waitForFunction(() => /\/ 6 satır gösteriliyor/.test(document.querySelector('#table-status').textContent), null, { timeout: 5000 });
    const shown = await win.$$eval('#table-rows .trow:not(.thead)', (r) => r.length);
    assert.ok(shown >= 1 && shown < 6, `süzülen ${shown}`);
    await win.selectOption('#table-filter-preset', '');
  });

  it('CSV, Excel ve SDF dışa aktarılır', async () => {
    const { win, app } = ctx;
    for (const [fmt, ext, sig] of [['csv', 'csv', null], ['xlsx', 'xlsx', 'PK'], ['sdf', 'sdf', null]]) {
      const f = path.join(tmp, `cikti.${ext}`);
      await stubSave(app, f);
      await win.click('#table-export');
      await win.waitForSelector('#table-export-dialog[open]');
      await win.click(`[data-texp="${fmt}"]`);
      const buf = await waitFile(f);
      if (sig) assert.equal(buf.toString('ascii', 0, 2), sig, `${ext} imza`);
      assert.ok(buf.length > 50, `${ext} boyu ${buf.length}`);
    }
  });

  it('satıra çift tıklayınca molekül 3B’de açılır', async () => {
    const { win } = ctx;
    await win.click('#table-rows .trow:not(.thead)'); // ilk satır (Aspirin ya da sıralı ilk)
    await win.waitForFunction(() => document.querySelector('.stage').dataset.view === '3d', null, { timeout: 30000 });
    await idle(win);
    assert.ok((await win.textContent('#info')).length > 10);
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
