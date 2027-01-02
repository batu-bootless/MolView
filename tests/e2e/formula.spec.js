'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle, search, reportView } = require('./harness');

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

  it('görünüm düğmeleri grubu hiçbir görünümde sahnedeki düğmeleri örtmez (dar ve geniş pencere)', async () => {
    const { win, app } = ctx;
    const covered = () => win.evaluate(() => {
      const vs = document.querySelector('.view-switch').getBoundingClientRect();
      const out = [];
      for (const el of document.querySelectorAll('#stage button, #stage select, #stage input')) {
        if (el.closest('.view-switch')) continue;
        const b = el.getBoundingClientRect();
        if (!b.width || getComputedStyle(el).visibility === 'hidden') continue;
        if (b.left < vs.right && b.right > vs.left && b.top < vs.bottom && b.bottom > vs.top) out.push(el.id || el.dataset.fmode || el.className);
      }
      return out;
    });
    for (const [w, h] of [[1100, 760], [1280, 860], [1440, 900]]) {
      await app.evaluate(({ BrowserWindow }, [w, h]) => { const b = BrowserWindow.getAllWindows()[0]; b.unmaximize(); b.setContentSize(w, h); }, [w, h]);
      for (const view of ['3d', 'split', '2d', 'table', 'report']) {
        // Rapor üst çubukta (Çalışma Alanı'nın yanında); diğerleri görünüm anahtarında
        if (view === 'report') await reportView(win); else await win.click(`:is(.view-switch, .rb-views) [data-view="${view}"]`);
        await win.waitForTimeout(250);
        assert.deepEqual(await covered(), [], `${w}×${h} ${view}`);
      }
    }
    await win.click('.view-switch [data-view="split"]');
  });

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
