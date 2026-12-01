'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle } = require('./harness');

describe('Açılış', { timeout: 180000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch();
  });
  after(async () => ctx && ctx.app.close());

  it('pencere MolView adıyla açılır ve kafein çevrimdışı paketten yüklenir', async () => {
    const { app, win } = ctx;
    await waitForTitle(win, 'Kafein');
    assert.equal(await win.title(), 'MolView');
    assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle()), 'MolView');
    assert.match(await win.textContent('#info .eyebrow'), /çevrimdışı kopya/);
    assert.match(win.url(), /^molview:\/\/app\//);
  });

  it('kütüphane sayacı 10.000 yapının üstünde', async () => {
    const n = Number((await ctx.win.textContent('#library-count')).replace(/\D/g, ''));
    assert.ok(n >= 10000, `sayaç: ${n}`);
  });

  it('Türkçe uygulama menüsü', async () => {
    const menu = await ctx.app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.map((i) => i.label));
    for (const m of ['Dosya', 'Düzen', 'Görünüm', 'Yardım']) assert.ok(menu.includes(m), menu.join(','));
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
