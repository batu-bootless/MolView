'use strict';
// Yakınsama panosu: ölçüt ÷ eşik grafiği, hedefe uzaklık, tanı ve kuruluma uygulanan öneriler
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { launch, waitForTitle, idle } = require('./harness');

const env = (stall) => ({ MOLVIEW_QM_FAKE_DRIVER: path.join(__dirname, 'fake-qm.js'), MOLVIEW_QM_FAKE_DELAY: '15', ...(stall ? { MOLVIEW_QM_FAKE_STALL: '1' } : {}) });

async function runOpt(win) {
  await win.click('[data-view="calc"]');
  await win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
  await win.evaluate(() => M3D.calcCtl.setModel({ jobType: 'opt', method: 'gfn2' }));
  await win.waitForFunction(() => !document.querySelector('#calc-run').disabled, null, { timeout: 60000 });
  await win.click('#calc-run');
  await win.waitForFunction(() => M3D.calcCtl.jobs().some((j) => j.status === 'done'), null, { timeout: 120000 });
  await win.click('#calc-results [role=tab][data-tab="steps"]');
  await win.waitForSelector('#calc-results .calc-conv .calc-advice', { timeout: 20000 });
}

describe('Yakınsama panosu', { timeout: 300000 }, () => {
  it('düzgün yakınsayan iyileştirmede oran grafiği, uzaklık ve SCF özeti', async () => {
    const ctx = await launch({ offline: true, env: env(false) });
    try {
      await waitForTitle(ctx.win, 'Kafein');
      await idle(ctx.win);
      const { win } = ctx;
      await runOpt(win);
      const aria = await win.$$eval('.calc-conv [role="img"]', (n) => n.map((x) => x.getAttribute('aria-label')));
      assert.match(aria[0], /eşiğine oranı/);
      assert.match(aria[1], /kaç basamak uzakta/);
      assert.equal(await win.$$eval('#calc-results .calc-conv .calc-plot', (n) => n.length), 2); // oranlar + hedefe uzaklık
      const state = await win.textContent('#calc-results .calc-conv .conv-state');
      assert.ok(['Yakınsıyor', 'Yakınsadı', 'Yavaş'].includes(state), state);
      const txt = await win.textContent('#calc-results .calc-conv .calc-advice');
      assert.match(txt, /İyileştirme: /);
      assert.deepEqual(ctx.errors, []);
    } finally { await ctx.app.close(); }
  });

  it('duraksayan iyileştirmede tanı ve öneri düğmesi kurulumu değiştirir', async () => {
    const ctx = await launch({ offline: true, env: env(true) });
    try {
      await waitForTitle(ctx.win, 'Kafein');
      await idle(ctx.win);
      const { win } = ctx;
      await runOpt(win);
      assert.equal(await win.textContent('#calc-results .calc-conv .conv-state'), 'Duraksadı');
      assert.match(await win.textContent('#calc-results .calc-conv .calc-advice'), /neredeyse hiç küçülmüyor/);
      const keys = await win.$$eval('#calc-results .calc-advice [data-advice]', (b) => b.map((x) => x.dataset.advice));
      assert.deepEqual(keys, ['hessianEach', 'scfTight', 'grid', 'looser']);
      // Hedefe uzaklık düşmüyor: son iki döngünün farkı küçük
      const d = await win.evaluate(() => {
        const r = M3D.Converge.ratios(M3D.CalcResults.extractOpt(M3D.calcCtl.current().events, null, null).cycles, M3D.CalcData.OPT_CRITERIA.normal);
        return [r[r.length - 2].distance, r[r.length - 1].distance];
      });
      assert.ok(Math.abs(d[0] - d[1]) < 0.02 && d[1] > 1, JSON.stringify(d));
      await win.click('#calc-results .calc-advice [data-advice="hessianEach"]');
      await win.waitForFunction(() => /Öneri kuruluma uygulandı/.test(document.querySelector('#toast').textContent));
      assert.equal(await win.inputValue('#calc-opt-hessian'), 'each');
      
      assert.deepEqual(ctx.errors, []);
    } finally { await ctx.app.close(); }
  });
});
