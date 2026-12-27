/*
 * İşleme efektleri (js/render-fx.js): parlama (bloom), alan derinliği, zemin ızgarası, gölge ve ölçek çubuğu.
 * Efekt kapalıyken görüntü efekt hiç açılmamış gibidir; PNG kaydı da efektleri içerir.
 */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { ribbon, launch, waitForTitle, idle, glide, settingsTab } = require('./harness');

describe('İşleme efektleri', () => {
  let ctx;
  let win;
  before(async () => {
    ctx = await launch({ offline: true });
    win = ctx.win;
    await waitForTitle(win, 'Kafein');
    await idle(win, { panels: false });
    // Zemin ve gölge makineye göre kendiliğinden açılabilir: deneme her makinede aynı yerden başlasın
    await win.evaluate(() => M3D.viewer.rfx.set({ grid: false, shadow: false, bloom: false, dof: false }));
    await glide(win, 400);
  });
  after(async () => { if (ctx) await ctx.app.close(); });

  /** Sahnenin görüntüsünü sayfada saklar; önceki bir görüntüyle farkını (kanal başına ortalama, en büyük) verir. */
  const keep = (name, opt = {}) => win.evaluate(async ([n, o]) => {
    const img = new Image();
    img.src = M3D.viewer.screenshot(o);
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    (window.__t = window.__t || {})[n] = { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data };
    return [c.width, c.height];
  }, [name, opt]);
  const diff = (a, b) => win.evaluate(([p, q]) => {
    const [x, y] = [window.__t[p].d, window.__t[q].d];
    if (x.length !== y.length) return { mean: Infinity };
    let s = 0; let m = 0; let up = 0; let down = 0;
    for (let i = 0; i < x.length; i++) { const v = y[i] - x[i]; s += Math.abs(v); if (Math.abs(v) > m) m = Math.abs(v); if (v > 3) up++; else if (v < -3) down++; }
    return { mean: s / x.length, max: m, up, down };
  }, [a, b]);
  /** Molekülün dışında, atomların yakınındaki zemin noktaları: kaçı aydınlandı, kaçı aynı kaldı. */
  const halo = (a, b) => win.evaluate(([p, q]) => {
    const [S, D] = [window.__t[p], window.__t[q]];
    const same = (i, j) => [0, 1, 2].every((c) => Math.abs(S.d[i + c] - S.d[j + c]) <= 1);
    let up = 0; let all = 0;
    for (let y = 0; y < S.h; y += 2) {
      const edge = 4 * (y * S.w + 3); // satırın başı: yalnız zemin
      for (let x = 20; x < S.w - 20; x += 2) {
        const i = 4 * (y * S.w + x);
        if (!same(i, edge)) continue;
        all++;
        if (D.d[i] + D.d[i + 1] + D.d[i + 2] > S.d[i] + S.d[i + 1] + S.d[i + 2] + 9) up++;
      }
    }
    return { up, all };
  }, [a, b]);

  it('efektler kullanılabilir (WebGL2)', async () => {
    const r = await win.evaluate(() => ({ ok: M3D.viewer.rfx.available, why: M3D.viewer.rfx.reason }));
    assert.deepEqual(r, { ok: true, why: '' });
  });

  it('parlama: şerit düğmesi açar, parlak bölgelerin çevresi aydınlanır, kapanınca görüntü aynıdır', async () => {
    await keep('sade');
    await ribbon(win, 'p-bloom');
    assert.equal(await win.getAttribute('#ts-p-bloom', 'aria-pressed'), 'true');
    await win.evaluate(() => M3D.viewer.rfx.set({ bloomThreshold: 0.3, bloomStrength: 2 }));
    await glide(win, 300);
    await keep('parlak');
    const d = await diff('sade', 'parlak');
    assert.ok(d.max > 12 && d.up > 2000, JSON.stringify(d));
    assert.ok(d.down < d.up * 0.02, `parlama karartmaz: ${JSON.stringify(d)}`);
    const h = await halo('sade', 'parlak');
    assert.ok(h.up > 200 && h.up < h.all / 2, `ışık çevreye taşar, bütün zemini ağartmaz: ${JSON.stringify(h)}`);
    // Güç artınca etki artar, eşik yükselince azalır
    await win.evaluate(() => M3D.viewer.rfx.set({ bloomStrength: 0.5 }));
    await keep('zayif');
    assert.ok((await diff('sade', 'zayif')).mean < d.mean);
    await win.evaluate(() => M3D.viewer.rfx.set({ bloomStrength: 2, bloomThreshold: 0.95 }));
    await keep('esik');
    assert.ok((await diff('sade', 'esik')).mean < d.mean / 2);
    await ribbon(win, 'p-bloom');
    await glide(win, 300);
    await keep('sade2');
    const e = await diff('sade', 'sade2');
    assert.ok(e.max <= 1, `kapanınca aynı: ${JSON.stringify(e)}`);
  });

  it('zemin ızgarası, gölge ve alan derinliği görüntüyü değiştirir; kapanınca iz bırakmaz', async () => {
    for (const k of ['grid', 'shadow', 'dof']) {
      await win.evaluate((q) => M3D.viewer.rfx.set({ [q]: true, ...(q === 'dof' ? { dofStrength: 90, dofFocus: 0 } : {}) }), k);
      await glide(win, 300);
      await keep(k);
      const d = await diff('sade', k);
      assert.ok(d.mean > 0.05 && d.max > 8, `${k}: ${JSON.stringify(d)}`);
      await win.evaluate((q) => M3D.viewer.rfx.set({ [q]: false }), k);
      await glide(win, 200);
    }
    await keep('sade3');
    assert.ok((await diff('sade', 'sade3')).max <= 1);
  });

  it('rapor görüntüsünde zemin çizilmez, kâğıt beyaz kalır', async () => {
    await win.evaluate(() => M3D.viewer.rfx.set({ grid: true, shadow: true }));
    await keep('kagit', { paper: true });
    const c = await win.evaluate(() => { const S = window.__t.kagit; const p = (x, y) => [...S.d.slice(4 * (y * S.w + x), 4 * (y * S.w + x) + 3)]; return [p(3, 3), p(S.w - 4, S.h - 4), p(S.w >> 1, S.h - 4)]; });
    assert.deepEqual(c, [[255, 255, 255], [255, 255, 255], [255, 255, 255]]);
    await win.evaluate(() => M3D.viewer.rfx.set({ grid: false, shadow: false }));
  });

  it('ölçek çubuğu yakınlaştıkça küçülür, gizlenebilir', async () => {
    const len = () => win.evaluate(() => { const e = document.querySelector('#scale-bar'); const m = /([\d.,]+)\s*(Å|nm)/.exec(e.textContent); return m ? Number(m[1].replace(',', '.')) * (m[2] === 'nm' ? 10 : 1) : null; });
    const a = await len();
    assert.ok(a > 0, String(a));
    for (let i = 0; i < 4; i++) { await win.click('#btn-zin'); await glide(win, 350); }
    const b = await len();
    assert.ok(b < a, `${a} → ${b}`);
    await win.click('#btn-scale');
    assert.equal(await win.isVisible('#scale-bar'), false);
    await win.click('#btn-scale');
    assert.ok(await win.isVisible('#scale-bar'));
    await win.click('#btn-reset');
    await glide(win, 1100);
  });

  it('Ayarlar › İşleme: aynı değerleri gösterir, Sıfırla varsayılana döndürür', async () => {
    await ribbon(win, 'rfx');
    await win.waitForSelector('#st-page-isleme:not([hidden])');
    await settingsTab(win, 'gorunum').catch(() => {});
    await settingsTab(win, 'isleme');
    const v = () => win.evaluate(() => { const o = M3D.viewer.rfx.opts; return [o.bloom, o.bloomPasses, o.bloomThreshold, o.bloomStrength]; });
    assert.notDeepEqual((await v()).slice(1), [5, 0.55, 1], 'önceki denemede değişti');
    await win.click('#rfx-reset');
    assert.deepEqual(await v(), [false, 5, 0.55, 1]);
    await win.keyboard.press('Escape');
  });

  it('konsol hatası yok', () => assert.deepEqual(ctx.errors, []));
});
