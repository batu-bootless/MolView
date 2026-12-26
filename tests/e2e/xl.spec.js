'use strict';
/*
 * Genişletilmiş kütüphane (27 milyon): diskten okunur, kütüphanede ve süzgeçte görünür,
 * internet yokken yerel 3B ile açılır, SMILES'tan tanınır, yapı araması hazırlıksız tarar.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle, search } = require('./harness');

// Genişletilmiş kütüphanedeki Smilagenin (CID 91439), farklı yazılmış SMILES
const SMILAGENIN = 'O[C@H]1CC[C@]2(C)[C@H]3CC[C@@]4(C)[C@@H](C[C@@H]5O[C@]6(CC[C@@H](C)CO6)[C@@H](C)[C@@H]54)[C@@H]3CC[C@@H]2C1';

describe('Genişletilmiş kütüphane', { timeout: 900000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, xl: true }); // bu paket genişletilmiş kütüphaneyi sınar
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => ctx && ctx.app.close());

  it('açılışta hazır: 25 milyon+ yapı, ilgili kategorilere diğerleri gibi alt bölümler', async () => {
    const { win } = ctx;
    await win.waitForSelector('#library[data-xl="ready"]', { timeout: 120000 });
    const n = Number((await win.textContent('#library-count')).replace(/\D/g, ''));
    assert.ok(n >= 25000000, `sayaç ${n}`);
    // Genişletilmiş kütüphane karbonsuz bileşiklerle "Anorganik Kimya" kategorisini de ekler (9 kategori)
    const cats = await win.$$eval('#library > .lib-cat', (c) => c.map((x) => x.querySelector('summary').textContent.trim()));
    assert.equal(cats.length, 9, cats.join(' | '));
    assert.ok(cats.some((t) => /^Anorganik Kimya/.test(t)), `Anorganik Kimya yok: ${cats.join(' | ')}`);
    // Doğal Ürünler: çekirdek alt bölümlerin ardından alkaloit, flavonoit… (çok parçalılar tek başlık altında)
    const natural = await win.evaluateHandle(() => [...document.querySelectorAll('#library > .lib-cat')].find((d) => /^Doğal Ürünler/.test(d.querySelector('summary').textContent)));
    await natural.evaluate((d) => d.querySelector('summary').click());
    await win.waitForFunction((d) => d.querySelectorAll('.lib-section').length > 0, natural);
    const titles = await natural.evaluate((d) => [...d.querySelectorAll('.lib-group > summary, .lib-section > summary')].map((s) => s.textContent.trim()));
    for (const re of [/^Alkaloitler/, /^Flavonoitler ve polifenoller/, /^Glikozitler ve saponinler/, /^Terpenoitler ve diğer doğal ürünler/, /^Makrolitler ve poliketitler/])
      assert.ok(titles.some((t) => re.test(t)), `${re} yok: ${titles.join(' | ')}`);
    assert.ok(titles.every((t) => !/pubchem/i.test(t)), titles.join(' | '));
    // Eklenen bölümler diğerleriyle aynı renkte
    const colors = await natural.evaluate((d) => [...new Set([...d.querySelectorAll('.lib-group > summary, .lib-section > summary')].map((s) => getComputedStyle(s).color))]);
    assert.equal(colors.length, 1, `renkler: ${colors}`);
    // Bölüm açılınca alt bölümler, alt bölüm açılınca öğeler çizilir
    const sec = await natural.evaluateHandle((d) => d.querySelector('.lib-section'));
    await sec.evaluate((s) => s.querySelector('summary').click());
    await win.waitForFunction((s) => s.querySelectorAll('.lib-group').length >= 6, sec);
    await sec.evaluate((s) => s.querySelector('.lib-group > summary').click());
    await win.waitForFunction((s) => s.querySelectorAll('.lib-item').length > 100, sec, { timeout: 30000 });
    await sec.evaluate((s) => {
      s.querySelector('.lib-group[open] > summary').click();
      s.querySelector('summary').click();
    });
    await natural.evaluate((d) => d.querySelector('summary').click());
    // Aynı adlı alt bölümler birleşir (İlaçlar › Antibiyotikler tek bölüm, sayısı arttı); sınıflar doğru kategoride
    const where = await win.evaluate(() => {
      const out = {};
      for (const c of window.M3D.LIBRARY)
        for (const g of c.groups) (out[(g.sec || g.title).replace(/ \(.*$/, '')] ||= []).push({ c: c.title, n: g.items.length + (g.xr ? g.xr[1] - g.xr[0] : 0) });
      return out;
    });
    assert.equal(where['Antibiyotikler'].length, 1);
    assert.ok(where['Antibiyotikler'][0].c === 'İlaçlar' && where['Antibiyotikler'][0].n > 200, JSON.stringify(where['Antibiyotikler']));
    assert.ok(where['Steroitler'].every((g) => g.c === 'Biyokimya') && where['Steroitler'].length >= 3);
    assert.equal(where['Aroma ve koku bileşenleri'][0].c, 'Gıda Kimyası');
  });

  it('süzgeçte bulunur ve internet yokken yerel 3B ile açılır', async () => {
    const { win } = ctx;
    await win.fill('#library-filter', 'smilagenin');
    await win.waitForSelector('#lib-results .lib-item[data-key="cid:91439"]');
    await win.click('#lib-results .lib-item[data-key="cid:91439"]');
    await waitForTitle(win, 'Smilagenin', 90000);
    await idle(win);
    assert.match(await win.textContent('#info .eyebrow'), /Bileşik veritabanı \(3B yerelde\) · No 91439/);
    await win.fill('#library-filter', '');
  });

  it('Türkçe adla arama kutusundan da açılır (sözlük genişletilmiş kütüphaneyi kapsar)', async () => {
    const { win } = ctx;
    await search(win, 'Toripriston');
    await waitForTitle(win, 'Toripriston', 90000);
    await idle(win);
    assert.match(await win.textContent('#info .eyebrow'), /No 3086344/);
  });

  it('internet yokken farklı yazılmış SMILES genişletilmiş kütüphanede tanınır', async () => {
    const { win } = ctx;
    await win.selectOption('#search-mode', 'smiles');
    await search(win, SMILAGENIN);
    await waitForTitle(win, 'Smilagenin', 90000);
    await idle(win);
    await win.selectOption('#search-mode', 'auto');
    assert.match(await win.textContent('#info .eyebrow'), /No 91439/);
  });

  it('yapı araması genişletilmiş kütüphaneyi hazırlıksız tarar (alt yapı ve benzerlik)', async () => {
    const { win } = ctx;
    await win.click('[data-tab="search"]');
    await win.waitForSelector('#ss-xl-row:not([hidden])');
    assert.equal(await win.isChecked('#ss-xl'), true, 'genişletilmiş kütüphane öntanımlı açık');
    assert.match(await win.textContent('#ss-xl-note'), /Hazırlık gerekmez/);
    // β-laktam halkası: çekirdek kütüphanenin sonuçları hemen, genişletilmiş kütüphaneninkiler tarandıkça
    const t0 = Date.now();
    await win.click('[data-smarts="O=C1CCN1"]');
    await win.waitForFunction(() => /sonuç/.test(document.querySelector('#ss-status').textContent), null, { timeout: 60000 });
    const ilk = Date.now() - t0;
    assert.ok(ilk < 30000, `ilk sonuçlar ${ilk} ms`);
    await win.waitForFunction(() => document.querySelectorAll('#ss-results .lib-item').length >= 300, null, { timeout: 300000 });
    const keys = await win.$$eval('#ss-results .lib-item', (b) => b.map((x) => x.dataset.key));
    assert.ok(keys.length >= 300 && new Set(keys).size === keys.length);
    // Sonuçlar gerçekten β-laktam içerir (kimya motoruyla kesin denetim)
    const smis = await win.evaluate(async (ks) => {
      const out = [];
      for (const k of ks.slice(0, 8)) {
        const cid = Number(k.slice(4));
        const it = await window.M3D.XL.get(cid);
        out.push(it ? await window.M3D.XL.smiles(it.row) : null);
      }
      return out;
    }, keys.filter((k) => k.startsWith('cid:')).slice(0, 8));
    const ok = await win.evaluate(async (list) => window.M3D.ChemEngine.verifySub('O=C1CCN1', list), smis.filter(Boolean));
    assert.equal(ok.length, smis.filter(Boolean).length, `β-laktam doğrulaması: ${JSON.stringify(smis)}`);
    // Benzerlik: kendi yapısı en üstte, puanlar Tanimoto
    await win.click('[data-ssmode="sim"]');
    await win.fill('#ss-query', 'CC(=O)Oc1ccccc1C(=O)O');
    await win.press('#ss-query', 'Enter');
    await win.waitForFunction(() => /sonuç/.test(document.querySelector('#ss-status').textContent) && !/taranıyor/.test(document.querySelector('#ss-status').textContent), null, { timeout: 600000 });
    const hints = await win.$$eval('#ss-results .lib-hint', (b) => b.map((x) => x.textContent.trim()));
    assert.ok(hints.length >= 10, `benzerlik sonuçları: ${hints.length}`);
    assert.ok(/^%(9\d|100)$/.test(hints[0]), `en benzer: ${hints[0]}`);
    await win.click('[data-ssmode="sub"]');
  });

  it('arama ve gezinme bellek yüklemeden çalışır (diskten okunur)', async () => {
    const { win } = ctx;
    await win.click('[data-tab="library"]');
    const t = await win.evaluate(async () => {
      const X = window.M3D.XL;
      const t0 = performance.now();
      const r = await X.search('metil', 50);
      const t1 = performance.now();
      const rows = await X.rows(1000000, 1000050);
      const t2 = performance.now();
      const one = await X.get(rows[7].cid);
      return { arama: t1 - t0, satir: t2 - t1, cid: performance.now() - t2, n: r.nStarts, ad: one && one.display, bellek: performance.memory ? performance.memory.usedJSHeapSize : 0 };
    });
    assert.ok(t.n > 100 && t.ad, JSON.stringify(t));
    assert.ok(t.arama < 4000 && t.satir < 2000 && t.cid < 3000, JSON.stringify(t));
  });

  it('arayüzde yabancı marka adı yok (görünen metin, ipuçları, yer tutucular)', async () => {
    const { win } = ctx;
    await win.click('[data-tab="library"]');
    const text = await win.evaluate(() => {
      const attrs = [...document.querySelectorAll('[title], [placeholder], [aria-label]')]
        .map((e) => [e.title, e.placeholder, e.getAttribute('aria-label')].join(' '));
      const options = [...document.querySelectorAll('option')].map((o) => o.textContent);
      return [document.body.innerText, ...attrs, ...options].join('\n');
    });
    const brand = /pubchem|rcsb|cactus|rdkit|openchemlib|ketcher|3dmol|wikidata|drugbank|electron|chromium/i;
    const hit = text.split('\n').filter((l) => brand.test(l));
    assert.deepEqual(hit, []);
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
