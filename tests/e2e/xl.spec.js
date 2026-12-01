'use strict';
/*
 * Genişletilmiş kütüphane (PubChem, 150 bin+): arka planda yüklenir, kütüphanede ve süzgeçte
 * görünür, internet yokken yerel 3B ile açılır, SMILES'tan tanınır, yapı aramasına eklenebilir.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle, search } = require('./harness');

// Genişletilmiş kütüphanedeki Smilagenin (CID 91439), farklı yazılmış SMILES
const SMILAGENIN = 'O[C@H]1CC[C@]2(C)[C@H]3CC[C@@]4(C)[C@@H](C[C@@H]5O[C@]6(CC[C@@H](C)CO6)[C@@H](C)[C@@H]54)[C@@H]3CC[C@@H]2C1';

describe('Genişletilmiş kütüphane', { timeout: 900000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => ctx && ctx.app.close());

  it('açılıştan sonra yüklenir: 160 bin+ yapı ve yeni kategori', async () => {
    const { win } = ctx;
    await win.waitForSelector('.lib-cat.lib-xl', { timeout: 60000 });
    const n = Number((await win.textContent('#library-count')).replace(/\D/g, ''));
    assert.ok(n > 160000, `sayaç ${n}`);
    await win.click('.lib-cat.lib-xl > summary');
    const groups = await win.$$eval('.lib-cat.lib-xl .lib-group', (g) => g.length);
    assert.ok(groups > 100, `grup ${groups}`);
  });

  it('süzgeçte bulunur ve internet yokken yerel 3B ile açılır', async () => {
    const { win } = ctx;
    await win.fill('#library-filter', 'smilagenin');
    await win.waitForSelector('#lib-results .lib-item[data-key="cid:91439"]');
    await win.click('#lib-results .lib-item[data-key="cid:91439"]');
    await waitForTitle(win, 'Smilagenin', 90000);
    await idle(win);
    assert.match(await win.textContent('#info .eyebrow'), /PubChem \(3B yerelde\) · CID 91439/);
    await win.fill('#library-filter', '');
  });

  it('Türkçe adla arama kutusundan da açılır (sözlük genişletilmiş kütüphaneyi kapsar)', async () => {
    const { win } = ctx;
    await search(win, 'Toripriston');
    await waitForTitle(win, 'Toripriston', 90000);
    await idle(win);
    assert.match(await win.textContent('#info .eyebrow'), /CID 3086344/);
  });

  it('internet yokken farklı yazılmış SMILES genişletilmiş kütüphanede tanınır', async () => {
    const { win } = ctx;
    await win.selectOption('#search-mode', 'smiles');
    await search(win, SMILAGENIN);
    await waitForTitle(win, 'Smilagenin', 90000);
    await idle(win);
    await win.selectOption('#search-mode', 'auto');
    assert.match(await win.textContent('#info .eyebrow'), /CID 91439/);
  });

  it('yapı araması genişletilmiş kütüphaneyi de kapsar (isteğe bağlı dizin)', async () => {
    const { win } = ctx;
    await win.click('[data-tab="search"]');
    await win.waitForSelector('#ss-xl-row:not([hidden])');
    await win.check('#ss-xl');
    await win.waitForFunction(() => /Hazır:/.test(document.querySelector('#ss-xl-note').textContent), null, { timeout: 600000 });
    await win.click('[data-smarts="O=C1CCN1"]');
    await win.waitForFunction(() => /sonuç.*β-Laktam/.test(document.querySelector('#ss-status').textContent), null, { timeout: 60000 });
    const total = Number((await win.textContent('#ss-status')).match(/^([\d.]+)/)[1].replace(/\./g, ''));
    assert.ok(total > 150, `β-laktam: ${total}`);
    const keys = await win.$$eval('#ss-results .lib-item', (b) => b.map((x) => x.dataset.key));
    assert.ok(keys.length >= 100);
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
