'use strict';
/*
 * Kenetlenme çalışma alanı (uçtan uca): çapraz köken yalıtımı, reseptör + ligand seçimi,
 * Vina WebAssembly çalıştırma, poz tablosu ve 3B gösterim. İnternetsiz (SMILES ligand).
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { launch, idle } = require('./harness');

const FIXTURE = path.join(__dirname, '..', 'fixtures', 'receptor-mini.pdb');

describe('Moleküler kenetlenme', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true });
    await idle(ctx.win);
  });
  after(async () => ctx && ctx.app.close());

  it('uygulama çapraz köken yalıtımlı (SharedArrayBuffer kullanılabilir)', async () => {
    const coi = await ctx.win.evaluate(() => ({ iso: self.crossOriginIsolated, sab: typeof SharedArrayBuffer }));
    assert.equal(coi.iso, true, 'crossOriginIsolated');
    assert.equal(coi.sab, 'function', 'SharedArrayBuffer');
  });

  it('kenetlenme görünümü açılır, kendi 3B görüntüleyicisini kurar', async () => {
    const { win } = ctx;
    await win.click('[data-view="dock"]');
    await win.waitForSelector('#dock-viewer canvas', { timeout: 20000 });
    assert.equal(await win.$eval('#stage', (s) => s.dataset.view), 'dock');
  });

  it('reseptör ve ligand ile kenetlenir, enerjili poz üretir', async () => {
    const { win } = ctx;
    // reseptör: küçük PDB sabit dosyası
    await win.setInputFiles('#dock-receptor-file', FIXTURE);
    await win.waitForFunction(() => /atom/.test(document.querySelector('#dock-receptor-status').textContent), null, { timeout: 60000 });
    // ligand: SMILES (etanol — hızlı)
    await win.click('#dock-ligand-text-btn');
    await win.fill('#dock-ligand-input', 'CCO');
    await win.click('#dock-ligand-add');
    await win.waitForFunction(() => document.querySelector('#dock-ligand-status').textContent.trim() !== 'Seçilmedi', null, { timeout: 5000 });
    // hızlı mod
    await win.selectOption('#dock-exh', '1');
    // çalıştır
    await win.click('#dock-run');
    await win.waitForSelector('#dock-poses table tbody tr', { timeout: 180000 });
    // enerji = her satırın 2. hücresi (1. hücre poz numarası)
    const energies = await win.$$eval('#dock-poses tbody tr td:nth-child(2)', (tds) => tds.map((t) => t.textContent.trim()));
    assert.ok(energies.length >= 1, `en az bir poz (${energies.length})`);
    // en iyi poz sayısal bir bağlanma enerjisi (kcal/mol)
    assert.match(energies[0], /-?\d/, `enerji sayısal: ${energies[0]}`);
    // dışa aktar düğmesi etkin
    assert.equal(await win.$eval('#dock-export', (b) => b.disabled), false, 'dışa aktar etkin');
  });

  it('pozlar tablosundan seçim yapılır', async () => {
    const { win } = ctx;
    const rows = await win.$$('#dock-poses tbody tr');
    if (rows.length > 1) {
      await rows[1].click();
      assert.ok(await win.$eval('#dock-poses tbody tr:nth-child(2)', (t) => t.classList.contains('sel')), 'ikinci poz seçili');
    }
  });

  it('seçili poz katmanlı hesaba alınır: ligand yüksek katmanda', async () => {
    const { win } = ctx;
    await win.click('#dock-calc');
    await win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
    const m = await win.evaluate(() => M3D.calcCtl.getModel());
    assert.equal(m.layersOn, true);
    assert.ok(m.layHigh.length > 0);
    const mol = await win.evaluate(() => M3D.calcCtl.molecule());
    assert.ok(mol.natoms > 12, String(mol.natoms));
    assert.match(await win.locator('.calc-layer-sum').innerText(), /Yüksek: \d+ atom/);
    await win.click('[data-view="dock"]');
  });

  it('konsolda hata yok', async () => {
    assert.deepEqual(ctx.errors, [], ctx.errors.join('\n'));
  });
});
