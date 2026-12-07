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

  it('görünüm düğmeleri grubu hiçbir görünümde sahnedeki düğmeleri örtmez (dar ve geniş pencere)', async () => {
    const { win, app } = ctx;
    const covered = () => win.evaluate(() => {
      const sw = document.querySelector('.view-switch');
      const vs = sw.getBoundingClientRect();
      const st = document.getElementById('stage').getBoundingClientRect();
      const out = [];
      // Grup tek sıradır ve sahnenin içinde kalır; düğme yazıları kaymaz, seçili düğme görünür
      if (vs.height > 40) out.push(`grup iki sıra (${Math.round(vs.height)}px)`);
      if (vs.right > st.right + 0.5) out.push('grup sahneden taşıyor');
      for (const b of sw.querySelectorAll('button')) {
        if (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1) out.push(`yazı taşıyor: ${b.dataset.view}`);
      }
      const p = sw.querySelector('[aria-pressed="true"]').getBoundingClientRect();
      if (p.left < vs.left - 0.5 || p.right > vs.right + 0.5) out.push('seçili düğme görünmüyor');
      for (const el of document.querySelectorAll('#stage button, #stage select, #stage input')) {
        if (el.closest('.view-switch')) continue;
        const b = el.getBoundingClientRect();
        if (!b.width || getComputedStyle(el).visibility === 'hidden') continue;
        if (b.left < vs.right && b.right > vs.left && b.top < vs.bottom && b.bottom > vs.top) out.push(el.id || el.dataset.fmode || el.className);
      }
      return out;
    });
    // [genişlik, yükseklik, arayüz büyütmesi]: 1184'te kütüphane açıkken sahne en dar (düğmeler sıkışır);
    // 960 ×1.25 çekmece düzeninde grup sahneye sığmaz (yatayda kayar)
    for (const [w, h, zoom] of [[1100, 760, 1], [1184, 800, 1], [1280, 860, 1], [1440, 900, 1], [960, 760, 1.25]]) {
      await app.evaluate(({ BrowserWindow }, [w, h, zoom]) => {
        const b = BrowserWindow.getAllWindows()[0];
        b.webContents.setZoomFactor(zoom);
        b.unmaximize();
        b.setContentSize(w, h);
      }, [w, h, zoom]);
      await win.waitForTimeout(250);
      for (const view of ['3d', 'split', '2d', 'table', 'report', 'protocol']) {
        // Büyütülmüş arayüzde fare konumları ölçeklenir: düğmeye doğrudan basılır
        if (zoom === 1) await win.click(`.view-switch [data-view="${view}"]`);
        else await win.evaluate((v) => document.querySelector(`.view-switch [data-view="${v}"]`).click(), view);
        await win.waitForTimeout(250);
        assert.deepEqual(await covered(), [], `${w}×${h} ×${zoom} ${view}`);
      }
    }
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(1));
    await win.click('.view-switch [data-view="split"]');
  });

  it('görünüm değişince formül çubuğu bir sonraki kareyi beklemeden düğme grubunun altına iner', async () => {
    const { win, app } = ctx;
    // Kütüphane açıkken bu genişlikte formül çubuğu tam "Kenetlenme" düğmesinin altına düşer
    await app.evaluate(({ BrowserWindow }) => { const b = BrowserWindow.getAllWindows()[0]; b.unmaximize(); b.setContentSize(1240, 820); });
    await win.waitForTimeout(250);
    await win.click('.view-switch [data-view="3d"]');
    await win.waitForTimeout(250);
    const hit = await win.evaluate(() => {
      document.querySelector('.view-switch [data-view="split"]').click();
      const b = document.querySelector('[data-fmode="condensed"]').getBoundingClientRect();
      const el = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return el && (el.dataset.fmode || el.dataset.view || el.className);
    });
    assert.equal(hit, 'condensed');
    await win.click('[data-fmode="condensed"]');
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
