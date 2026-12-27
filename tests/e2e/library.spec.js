'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle } = require('./harness');

describe('Kütüphane paneli', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch();
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => ctx && ctx.app.close());

  it('başlangıçta hiçbir öğe çizilmez (tembel çizim)', async () => {
    assert.equal(await ctx.win.$$eval('.lib-item', (b) => b.length), 0);
  });

  it('her kategoriden bir öğe çevrimdışı paketten açılır', async () => {
    const { win } = ctx;
    const cats = await win.$$eval('.lib-cat > summary', (s) => s.map((x) => x.textContent.trim().replace(/\s*[\d.]+$/, '')));
    assert.equal(cats.length, 8);
    for (let i = 0; i < cats.length; i++) {
      const cat = win.locator('.lib-cat').nth(i);
      await cat.locator(':scope > summary').click();
      const group = cat.locator('.lib-group').first();
      await group.locator(':scope > summary').click();
      const item = group.locator('.lib-item').first();
      const name = await item.getAttribute('data-q');
      await item.click();
      await waitForTitle(win, name.slice(0, 6));
      await idle(win);
      assert.match(await win.textContent('#info .eyebrow'), /çevrimdışı kopya/, `${cats[i]}: ${name}`);
      assert.equal(await win.$$eval('.lib-item.active', (b) => b.length), 1, 'açılan öğe vurgulanmalı');
      await cat.locator(':scope > summary').click();
    }
  });

  it('süzgeç düz sonuç listesi verir ve sonuçtan molekül açılır', async () => {
    const { win } = ctx;
    await win.fill('#library-filter', 'kinaz');
    await win.waitForSelector('#lib-results:not([hidden]) .lib-item');
    const n = Number((await win.textContent('.lib-results-count')).replace(/\D/g, '').slice(0, 5));
    assert.ok(n >= 20, `sonuç: ${n}`);
    await win.fill('#library-filter', 'aspirin');
    await win.waitForSelector('#lib-results .lib-item[data-q="Aspirin"]');
    await win.click('#lib-results .lib-item[data-q="Aspirin"]');
    await waitForTitle(win, 'Aspirin');
    await win.fill('#library-filter', '');
    await win.waitForSelector('#lib-results', { state: 'hidden' });
  });

  it('son açılanlar listesi tıklanınca yükler', async () => {
    const { win } = ctx;
    await win.click('#recent [data-recent]:has-text("Kafein")');
    await waitForTitle(win, 'Kafein');
  });

  it('kutu gizlenip yeniden açılınca eski hâliyle gelir (kaydırma, açık bölümler, sekme)', async () => {
    const { app, win } = ctx;
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1440, 900));
    await win.waitForFunction(() => innerWidth > 1180);
    const cat = win.locator('.lib-cat').nth(1);
    await cat.locator(':scope > summary').click();
    await cat.locator('.lib-group').first().locator(':scope > summary').click();
    await win.waitForFunction(() => {
      const p = document.querySelector('#library-panel');
      return p.scrollHeight > p.clientHeight + 400;
    });
    const before = await win.evaluate(() => {
      const p = document.querySelector('#library-panel');
      p.scrollTop = 400;
      return { scroll: p.scrollTop, open: document.querySelectorAll('#library details[open]').length };
    });
    // Gizle düğmesi yapışık üst şeritte: kaydırılmış listede de görünür, tıklamak kaydırmayı bozmaz
    await win.click('#toggle-library');
    await win.waitForFunction(() => getComputedStyle(document.querySelector('#library-panel')).visibility === 'hidden');
    assert.ok(await win.isVisible('#lib-reopen'));
    await win.click('#lib-reopen');
    await win.waitForFunction(() => document.querySelector('#library-panel').getBoundingClientRect().x >= 0);
    await win.waitForTimeout(300); // kayma bitsin
    const after = await win.evaluate(() => {
      const p = document.querySelector('#library-panel');
      return { scroll: p.scrollTop, open: document.querySelectorAll('#library details[open]').length };
    });
    assert.deepEqual(after, before);
    assert.equal(await win.getAttribute('#tab-library', 'aria-selected'), 'true');
    await win.evaluate(() => { document.querySelector('#library-panel').scrollTop = 0; });
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
