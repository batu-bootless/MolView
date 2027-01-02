'use strict';
// Yayın şekli penceresi: basılı ölçü, biçem, şekil denetimi ve çok panelli kayıt (js/fig-style.js, js/fig-panel.js)
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle } = require('./harness');
const FIG = require('../../js/fig-style.js');

/** Sayfada gerçek bir grafik kurar (pencere menüsü bu grafik üzerinden açılır). */
const PLOT = `(() => {
  const el = document.createElement('div');
  el.id = 'deneme-grafik';
  el.style.cssText = 'position:fixed;left:20px;bottom:20px;width:420px;height:280px;z-index:5';
  document.body.append(el);
  const x = Array.from({ length: 40 }, (_, i) => i * 0.5);
  const ser = (k, f) => ({ name: 'Eğri ' + k, x, y: x.map(f) });
  M3D.Plot.create(el, { xLabel: 'Süre', yLabel: 'Enerji (kJ/mol)', title: 'Deneme',
    series: [ser(1, (v) => Math.sin(v)), ser(2, (v) => Math.cos(v)), ser(3, (v) => Math.sin(v / 2))] });
  return el.querySelector('canvas') ? 'ok' : 'yok';
})()`;

describe('Yayın şekli', { timeout: 180000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true });
    ctx.win.setDefaultTimeout(15000);
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    assert.equal(await ctx.win.evaluate(PLOT), 'ok');
    // Kaydetme: dosya yazmak yerine içeriği yakala
    await ctx.win.evaluate(() => {
      window.__kayit = [];
      M3D.Plot.host.save = (data, name, kind) => { window.__kayit.push({ name, kind, len: (data && data.length) || 0, text: typeof data === 'string' ? data.slice(0, 400) : '' }); return null; };
    });
  });
  after(async () => { if (ctx) await ctx.app.close(); });

  const openMenu = () => ctx.win.evaluate(() => {
    const c = document.querySelector('#deneme-grafik canvas');
    const r = c.getBoundingClientRect();
    c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: r.left + 40, clientY: r.top + 40 }));
  });

  it('grafik menüsünden açılır; ölçü basılı genişlikten kurulur', async () => {
    const { win } = ctx;
    await openMenu();
    await win.waitForSelector('.plot-menu [data-plot="figure"]');
    await win.click('.plot-menu [data-plot="figure"]');
    await win.waitForSelector('dialog.fig-dlg');
    const note = await win.textContent('[data-fig="size"]');
    assert.match(note, /85 × \d+ mm/, `ölçü satırı: ${note}`);
    assert.match(note, /600 nokta\/inç/);
    assert.match(note, /taban yazı 8 punto/);
    // Genişlik değişince piksel sayısı da değişir
    const px = (t) => Number(/· (\d+) × \d+ piksel/.exec(t)[1]);
    const tek = px(note);
    await win.selectOption('[data-fig="profile"]', 'cift');
    const gen = await win.textContent('[data-fig="size"]');
    assert.match(gen, /174 × \d+ mm/);
    assert.ok(px(gen) > tek, 'çift sütunda daha çok piksel');
    await win.selectOption('[data-fig="dpi"]', '300');
    assert.ok(px(await win.textContent('[data-fig="size"]')) < px(gen), '300 nokta/inç daha az piksel');
    await win.selectOption('[data-fig="profile"]', 'tek');
    await win.selectOption('[data-fig="dpi"]', '600');
  });

  it('şekil denetimi eksikleri sayıyla söyler', async () => {
    const { win } = ctx;
    const rows = () => win.$$eval('.fig-check li', (all) => all.map((li) => [li.dataset.check, li.className, li.textContent]));
    const list = await rows();
    const ids = list.map((r) => r[0]);
    for (const id of ['yazi', 'cizgi', 'renk-sayisi', 'renk-korlugu', 'eksen-x', 'eksen-y', 'gosterge']) assert.ok(ids.includes(id), `${id} denetimi yok`);
    const x = list.find((r) => r[0] === 'eksen-x');
    assert.match(x[1], /fig-check-uyari/, 'birimsiz yatay eksen uyarı vermeli');
    assert.match(x[2], /Süre/);
    const y = list.find((r) => r[0] === 'eksen-y');
    assert.match(y[1], /fig-check-iyi/, 'birimli dikey eksen geçmeli');
    assert.match(list.find((r) => r[0] === 'yazi')[2], /punto/);
  });

  it('biçem grafiğe uygulanır ve geri alınabilir', async () => {
    const { win } = ctx;
    const state = () => win.evaluate(() => {
      const p = document.querySelector('#deneme-grafik .plot').__plot;
      const o = p.options();
      return { font: o.fontSize, grid: o.grid, colors: (o.series || []).map((s) => s.color || null), fmt: Object.keys(p.format()).length };
    });
    const before = await state();
    await win.click('[data-fig-act="apply"]');
    await win.waitForFunction(() => document.querySelector('[data-fig="applied"]').textContent.includes('uygulandı'));
    const after = await state();
    assert.notEqual(after.font, before.font, 'yazı boyu basılı ölçüye göre değişir');
    assert.equal(after.grid, 'none');
    assert.deepEqual(after.colors, FIG.PALETTE.slice(0, 3));
    await win.click('[data-fig-act="undo"]');
    await win.waitForFunction(() => document.querySelector('[data-fig="applied"]').textContent.includes('geri alındı'));
    assert.deepEqual(await state(), before);
  });

  it('tek grafik SVG olarak basılı ölçüde kaydedilir', async () => {
    const { win } = ctx;
    await win.selectOption('[data-fig="format"]', 'svg');
    await win.click('[data-fig-act="save"]');
    await win.waitForFunction(() => window.__kayit.length === 1);
    const r = await win.evaluate(() => window.__kayit[0]);
    assert.match(r.name, /\.svg$/);
    assert.equal(r.kind, 'text');
    assert.match(r.text, /^<svg /);
    assert.match(r.text, /width="240\.94pt"/, `punto genişliği: ${r.text.slice(0, 160)}`);
  });

  it('paneller toplanır, harflenir ve tek şekil olarak kaydedilir', async () => {
    const { win } = ctx;
    await openMenu();
    await win.click('.plot-menu [data-plot="figure"]');
    await win.waitForSelector('dialog.fig-dlg');
    await win.click('[data-fig-act="add"]');
    await win.waitForSelector('.fig-panel-row');
    assert.equal(await win.$$eval('.fig-panel-row', (r) => r.length), 1);
    await win.click('[data-fig-act="add"]');
    assert.equal(await win.$$eval('.fig-panel-row', (r) => r.length), 1, 'aynı grafik iki kez eklenmez');
    // İkinci bir grafik kurup onu da ekle
    await win.evaluate(() => {
      const el = document.createElement('div');
      el.id = 'deneme-grafik-2';
      el.style.cssText = 'position:fixed;right:20px;bottom:20px;width:420px;height:280px;z-index:5';
      document.body.append(el);
      const x = Array.from({ length: 30 }, (_, i) => i);
      M3D.Plot.create(el, { xLabel: 'Adım', yLabel: 'RMS (Å)', title: 'İkinci', series: [{ name: 'a', x, y: x.map((v) => v * 0.1) }] });
      M3D.FigPanel.add(document.querySelector('#deneme-grafik-2 .plot').__plot);
    });
    await win.click('[data-fig-act="add"]'); // yeniden çizdirir
    assert.equal(await win.$$eval('.fig-panel-row', (r) => r.length), 2);
    assert.deepEqual(await win.$$eval('.fig-panel-row b', (all) => all.map((b) => b.textContent)), ['a', 'b']);
    const note = await win.textContent('[data-fig="size"]');
    assert.match(note, /85 × \d+ mm/, 'çok panelde de genişlik seçilen sütun');

    await win.selectOption('[data-fig="format"]', 'svg');
    await win.click('[data-fig-act="save"]');
    await win.waitForFunction(() => window.__kayit.length === 2);
    const r = await win.evaluate(() => window.__kayit[1]);
    assert.match(r.name, /^sekil\.svg$/);
    assert.ok(r.len > 2000, `çok panelli SVG küçük kaldı: ${r.len}`);
    const full = await win.evaluate(() => window.__kayit[1].name);
    assert.ok(full.endsWith('.svg'));
    const svgCount = await win.evaluate(() => {
      const p = document.querySelector('#deneme-grafik .plot').__plot;
      const c = M3D.FigStyle.compose(M3D.FigPanel.panels(), { plan: M3D.FigStyle.plan({ profile: 'tek' }), cols: 2 });
      return { svg: (c.svg().match(/<svg /g) || []).length, harf: /">a<\/text>/.test(c.svg()) && /">b<\/text>/.test(c.svg()), cols: c.cols };
    });
    assert.equal(svgCount.svg, 3, 'dış çerçeve + iki panel');
    assert.ok(svgCount.harf, 'panel harfleri yazılır');
  });

  it('çok panelli şekil TIFF olarak da kaydedilir', async () => {
    const { win } = ctx;
    await openMenu();
    await win.click('.plot-menu [data-plot="figure"]');
    await win.waitForSelector('dialog.fig-dlg');
    await win.selectOption('[data-fig="format"]', 'tiff');
    await win.selectOption('[data-fig="dpi"]', '300');
    await win.click('[data-fig-act="save"]');
    await win.waitForFunction(() => window.__kayit.length === 3, null, { timeout: 30000 });
    const r = await win.evaluate(() => window.__kayit[2]);
    assert.match(r.name, /\.tif{1,2}$/);
    assert.equal(r.kind, 'bytes');
    assert.ok(r.len > 20000, `TIFF küçük: ${r.len}`);
    // Tuval basılı ölçüdeki piksel sayısına getirilir: 85 mm, 300 nokta/inç → ~1004 px
    const w = await win.evaluate(() => {
      const p = M3D.FigStyle.plan({ profile: 'tek', dpi: 300 });
      const c = M3D.FigStyle.compose(M3D.FigPanel.panels(), { plan: p, cols: 2 });
      return { cv: c.canvas(document, p.px[0] / p.layout[0]).width, hedef: p.px[0] };
    });
    assert.ok(Math.abs(w.cv - w.hedef) <= 4, `tuval ${w.cv}, beklenen ${w.hedef}`);
  });

  it('konsolda hata yok', async () => {
    assert.deepEqual(ctx.errors.filter((e) => !/DevTools|Autofill/.test(e)), []);
  });
});
