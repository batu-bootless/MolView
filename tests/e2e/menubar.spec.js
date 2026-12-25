'use strict';
/*
 * Pencere içi menü çubuğu (Mac): Dosya, Düzen, Oluştur… Yardım pencerenin sol üstünde yan yana,
 * tıklanınca ilgili menü açılır, ok tuşlarıyla gezilir, dil değişince adlar çevrilir.
 * Mac dışında çubuk oluşturulmaz (Windows'ta menü zaten pencerede). Linux'taki testte Mac davranışı
 * MOLVIEW_INAPP_MENU=1 ile açılır.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle } = require('./harness');

const labels = (win) => win.evaluate(() => [...document.querySelectorAll('#menubar button')].map((b) => b.textContent));

describe('Pencere içi menü çubuğu', { timeout: 600000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_INAPP_MENU: '1' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => {
    if (ctx) await ctx.app.close().catch(() => {});
  });

  it('menüler sol üstte yan yana; uygulama alanı pencereye sığar', async () => {
    const { win } = ctx;
    await win.waitForSelector('#menubar button', { timeout: 15000 });
    assert.deepEqual(await labels(win), ['Dosya', 'Düzen', 'Oluştur', 'Görünüm', 'Hesapla', 'Sonuçlar', 'Pencere', 'Yardım']);
    const g = await win.evaluate(() => {
      const bar = document.querySelector('#menubar').getBoundingClientRect();
      const first = document.querySelector('#menubar button').getBoundingClientRect();
      const top = document.querySelector('.topbar').getBoundingClientRect();
      const app = document.querySelector('.app').getBoundingClientRect();
      return { barTop: bar.top, firstLeft: first.left, topbarTop: top.top, barBottom: bar.bottom, appBottom: app.bottom, h: innerHeight, sw: document.scrollingElement.scrollHeight };
    });
    assert.equal(g.barTop, 0);
    assert.ok(g.firstLeft < 20, `ilk menü solda: ${g.firstLeft}`);
    assert.ok(g.topbarTop >= g.barBottom - 1, 'üst çubuk menünün altında');
    assert.ok(g.appBottom <= g.h + 1, `uygulama pencereye sığar: ${g.appBottom} / ${g.h}`);
    assert.ok(g.sw <= g.h + 1, 'sayfa kaymaz');
  });

  it('menü adına tıklayınca o menü açılır (Görünüm → 3B görünüm, 2B formül…)', async () => {
    const { win } = ctx;
    const items = await win.evaluate(() => window.desktop.menuBar.popup(3, 0, 0));
    for (const s of ['3B görünüm', '2B formül', '3B + 2B yan yana', 'Tam ekran']) assert.ok(items.includes(s), s);
    const file = await win.evaluate(() => window.desktop.menuBar.popup(0, 0, 0));
    for (const s of ['Çalışma alanı…', 'Projeyi kaydet', 'PDF raporu…']) assert.ok(file.includes(s), s);
    const build = await win.evaluate(() => window.desktop.menuBar.popup(2, 0, 0));
    for (const s of ['Yeni molekül', 'Halka…', 'Dihedrali değiştir', 'Çizim tahtası']) assert.ok(build.includes(s), s);
    const calc = await win.evaluate(() => window.desktop.menuBar.popup(4, 0, 0));
    for (const s of ['Hesap kurulumu…', 'Geometri iyileştirme', 'Hesap kılavuzu']) assert.ok(calc.includes(s), s);
    await win.click('#menubar button[data-menu="2"]');
    await win.waitForFunction(() => document.querySelector('#menubar button[data-menu="2"]').getAttribute('aria-expanded') === 'false', null, { timeout: 10000 });
  });

  it('ok tuşlarıyla menü adları arasında gezilir', async () => {
    const { win } = ctx;
    await win.focus('#menubar button[data-menu="0"]');
    await win.keyboard.press('ArrowRight');
    assert.equal(await win.evaluate(() => document.activeElement.dataset.menu), '1');
    await win.keyboard.press('ArrowLeft');
    await win.keyboard.press('ArrowLeft');
    assert.equal(await win.evaluate(() => document.activeElement.dataset.menu), '7');
    assert.equal(await win.evaluate(() => [...document.querySelectorAll('#menubar button')].filter((b) => b.tabIndex === 0).length), 1);
  });

  it('dil İngilizce olunca menü adları çevrilir', async () => {
    const { win } = ctx;
    await win.evaluate(() => window.desktop.setSettings({ language: 'en' }));
    await win.waitForFunction(() => document.querySelector('#menubar button').textContent === 'File', null, { timeout: 10000 });
    assert.deepEqual(await labels(win), ['File', 'Edit', 'Build', 'View', 'Calculate', 'Results', 'Window', 'Help']);
    await win.evaluate(() => window.desktop.setSettings({ language: 'tr' }));
    await win.waitForFunction(() => document.querySelector('#menubar button').textContent === 'Dosya', null, { timeout: 10000 });
  });
});

describe('Mac dışında pencere içi menü çubuğu yok', { timeout: 600000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
  });
  after(async () => {
    if (ctx) await ctx.app.close().catch(() => {});
  });
  it('çubuk oluşturulmaz, uygulama tam yükseklikte', async () => {
    const { win } = ctx;
    assert.equal(await win.evaluate(() => window.desktop.menuBar.get()), null);
    assert.equal(await win.locator('#menubar').count(), 0);
    assert.equal(await win.evaluate(() => document.body.classList.contains('has-menubar')), false);
  });
});
