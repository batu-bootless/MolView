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

  it('açılıştan sonra yüklenir: 160 bin+ yapı, ilgili kategorilere "(PubChem)" alt bölümleri', async () => {
    const { win } = ctx;
    await win.waitForSelector('#library[data-xl="ready"]', { timeout: 60000 });
    const n = Number((await win.textContent('#library-count')).replace(/\D/g, ''));
    assert.ok(n > 160000, `sayaç ${n}`);
    // Ayrı bir "genişletilmiş" kategorisi yok; kategori sayısı aynı kalır
    const cats = await win.$$eval('#library > .lib-cat', (c) => c.map((x) => x.querySelector('summary').textContent.trim()));
    assert.equal(cats.length, 8, cats.join(' | '));
    // Doğal Ürünler: önce çekirdek alt bölümler, sonra PubChem alt bölümleri (alkaloit, flavonoit…)
    const natural = await win.evaluateHandle(() => [...document.querySelectorAll('#library > .lib-cat')].find((d) => /^Doğal Ürünler/.test(d.querySelector('summary').textContent)));
    await natural.evaluate((d) => d.querySelector('summary').click());
    await win.waitForFunction((d) => d.querySelectorAll('.lib-group').length > 20, natural);
    const titles = await natural.evaluate((d) => [...d.querySelectorAll('.lib-group')].map((g) => ({ t: g.querySelector('summary').textContent, xl: g.classList.contains('lib-xl') })));
    const firstXl = titles.findIndex((g) => g.xl);
    assert.ok(firstXl > 0 && titles.slice(firstXl).every((g) => g.xl), 'PubChem alt bölümleri sonda');
    const xlTitles = titles.filter((g) => g.xl).map((g) => g.t);
    for (const re of [/^Alkaloitler \(PubChem/, /^Flavonoitler/, /^Glikozitler/, /^Terpenoitler/])
      assert.ok(xlTitles.some((t) => re.test(t)), `${re} yok: ${xlTitles.join(' | ')}`);
    // Bir PubChem alt bölümü açılınca öğeler çizilir
    await natural.evaluate((d) => d.querySelector('.lib-group.lib-xl > summary').click());
    await win.waitForFunction((d) => d.querySelectorAll('.lib-group.lib-xl[open] .lib-item').length > 100, natural);
    await natural.evaluate((d) => {
      d.querySelector('.lib-group.lib-xl[open] > summary').click();
      d.querySelector('summary').click();
    });
    // Steroitler (PubChem) Biyokimya altında; İlaçlar altında Antibiyotikler (PubChem)
    const where = await win.evaluate(() => {
      const out = {};
      window.M3D.LIBRARY.forEach((c) => c.groups.forEach((g) => g.xl && (out[g.title.replace(/ \(PubChem.*$/, '')] = c.title)));
      return out;
    });
    assert.equal(where['Steroitler'], 'Biyokimya');
    assert.equal(where['Antibiyotikler'], 'İlaçlar');
    assert.equal(where['Aroma ve koku bileşenleri'], 'Gıda Kimyası');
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
