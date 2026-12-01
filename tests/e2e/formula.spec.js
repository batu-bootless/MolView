'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle, search } = require('./harness');

describe('2B formül görünümü', { timeout: 240000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch();
    await waitForTitle(ctx.win, 'Kafein');
  });
  after(async () => ctx && ctx.app.close());

  for (const view of ['2d', 'split']) {
    it(`${view} görünümünde dört mod çizilir`, async () => {
      const { win } = ctx;
      await win.click(`[data-view="${view}"]`);
      for (const [mode, svgs] of [['condensed', 1], ['full', 1], ['skeletal', 1], ['table', 2]]) {
        await win.click(`[data-fmode="${mode}"]`);
        await win.waitForFunction((n) => document.querySelectorAll('#formula-paper svg').length === n, svgs, { timeout: 20000 });
      }
      assert.equal(await win.$eval('#formula-note', (n) => n.hidden), true, 'kafein gerçek 2B koordinatla çizilmeli');
    });
  }

  it('açık formül etiketleri: kafeinde CH₃ grupları', async () => {
    const { win } = ctx;
    await win.click('[data-fmode="condensed"]');
    const labels = await win.$$eval('#formula-paper svg text', (t) => t.map((x) => x.textContent).join(' '));
    assert.ok((labels.match(/CH3|H3C/g) || []).length >= 3, labels);
  });

  it('protein açılınca 2B düğmeleri pasif ve görünüm 3B\'ye döner', async () => {
    const { win } = ctx;
    await search(win, 'Hemoglobin');
    await waitForTitle(win, 'Hemoglobin');
    await idle(win);
    assert.equal(await win.$eval('#stage', (s) => s.dataset.view), '3d');
    assert.equal(await win.$eval('[data-view="2d"]', (b) => b.disabled), true);
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
