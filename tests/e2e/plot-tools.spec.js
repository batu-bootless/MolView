'use strict';
// Grafik "Çözümle" penceresi: uydurma, tepe etiketleri, türev, integral, düzleştirme, iki imleç
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { launch, waitForTitle, idle } = require('./harness');

const env = { MOLVIEW_QM_FAKE_DRIVER: path.join(__dirname, 'fake-qm.js'), MOLVIEW_QM_FAKE_DELAY: '15' };

/** Hesap ekranında titreşim işi çalıştırır; spektrum grafiği gelir. */
async function runFreq(win) {
  await win.click('[data-view="calc"]');
  await win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
  await win.evaluate(() => M3D.calcCtl.setModel({ jobType: 'optfreq', method: 'gfn2', charge: 0, mult: 1 }));
  await win.waitForFunction(() => !document.querySelector('#calc-run').disabled, null, { timeout: 60000 });
  await win.click('#calc-run');
  await win.waitForFunction(() => M3D.calcCtl.jobs().some((j) => j.status === 'done'), null, { timeout: 120000 });
  await win.click('#calc-results [role=tab][data-tab="vib"]');
  await win.waitForSelector('#calc-results .calc-spec-plot canvas', { timeout: 20000 });
}

describe('Grafikte çözümleme', { timeout: 300000 }, () => {
  it('menüden açılır; uydurma, tepe, türev, integral ve imleçler grafiğe eklenir', async () => {
    const ctx = await launch({ offline: true, env });
    try {
      await waitForTitle(ctx.win, 'Kafein');
      await idle(ctx.win);
      const { win } = ctx;
      await runFreq(win);
      // Sağ tık menüsünde "Çözümle" vardır
      await win.evaluate(() => {
        const c = document.querySelector('#calc-results .calc-spec-plot canvas');
        c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 200, clientY: 200 }));
      });
      await win.waitForSelector('.plot-menu [data-plot="tools"]');
      await win.click('.plot-menu [data-plot="tools"]');
      const dlg = win.locator('dialog.plot-tools-dlg');
      await dlg.waitFor({ timeout: 5000 });
      assert.match(await win.textContent('#pt-out'), /Nokta/);
      assert.match(await win.textContent('#pt-out'), /Eğri altındaki alan/);

      // Gauss uydurma: denklem ve R² yazılır, grafiğe eğri eklenir
      await win.selectOption('#pt-kind', 'gauss');
      await win.click('#pt-fit');
      await win.waitForSelector('#pt-out .pt-fit');
      const fit = await win.textContent('#pt-out .pt-fit');
      assert.match(fit, /R²/);
      assert.match(await win.textContent('#pt-out .pt-eq'), /exp\(/);
      const plotOf = "document.querySelector('#calc-results .calc-spec-plot .plot').__plot";
      const names = () => win.evaluate(`(${plotOf}.options().series || []).filter((s) => s.derived).map((s) => s.name)`);
      assert.ok((await names()).some((n) => /^Uydurma: Gauss/.test(n)), JSON.stringify(await names()));

      // Tepeler: tabloya yazılır ve grafikte etiketli nokta olur
      await win.click('#pt-peaks');
      await win.waitForSelector('#pt-out .pt-peaks tbody tr');
      assert.ok(await win.locator('#pt-out .pt-peaks tbody tr').count() >= 1);
      assert.ok((await names()).includes('Tepeler'));
      const labels = await win.evaluate(`(${"document.querySelector('#calc-results .calc-spec-plot .plot').__plot"}.options().series.find((s) => s.tag === 'peak') || {}).labels`);
      assert.ok(Array.isArray(labels) && labels.length >= 1);

      // Türev, integral, düzleştirme
      await win.click('#pt-deriv');
      await win.click('#pt-integ');
      await win.click('#pt-smooth');
      const after = await names();
      ['Türev', 'Birikimli integral'].forEach((n) => assert.ok(after.includes(n), JSON.stringify(after)));
      assert.ok(after.some((n) => /^Düzleştirilmiş/.test(n)), JSON.stringify(after));

      // İki imleç: aralık istatistiği ve dikey çizgiler
      await win.fill('#pt-x1', '500');
      await win.fill('#pt-x2', '2000');
      await win.press('#pt-x2', 'Enter');
      await win.waitForFunction(() => /İmleçler arası/.test(document.querySelector('#pt-out').textContent));
      const cur = await names();
      assert.ok(cur.includes('Birinci imleç') && cur.includes('İkinci imleç'), JSON.stringify(cur));
      const nPts = await win.evaluate(() => {
        const r = [...document.querySelectorAll('#pt-out .calc-kv tr')].map((x) => [x.cells[0].textContent, x.cells[1].textContent]);
        return Object.fromEntries(r);
      });
      assert.match(nPts['İmleçler arası Δx'], /1[\s.]?500/);

      // Temizleme çözümleme eğrilerini kaldırır, kendi eğrilerini bırakır
      await win.click('#pt-clear');
      assert.deepEqual(await names(), []);
      const own = await win.evaluate("document.querySelector('#calc-results .calc-spec-plot .plot').__plot.options().series.length");
      assert.ok(own >= 1);
      await win.evaluate(() => document.querySelector('dialog.plot-tools-dlg').close());
      assert.deepEqual(ctx.errors, []);
    } finally { await ctx.app.close(); }
  });
});
