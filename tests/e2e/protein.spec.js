'use strict';
/* Protein analizi kartı: dizi, etkileşimler, Ramachandran, bağlanma cebi (hemoglobin, internetsiz). */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle, search } = require('./harness');

describe('Protein analizi', { timeout: 600000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => ctx && ctx.app.close());

  it('küçük molekülde kart gizli, proteinde görünür', async () => {
    const { win } = ctx;
    assert.equal(await win.$eval('#protein-card', (c) => c.hidden), true);
    await search(win, 'Hemoglobin');
    await waitForTitle(win, 'Hemoglobin');
    await idle(win);
    assert.equal(await win.$eval('#protein-card', (c) => c.hidden), false);
  });

  it('dizi: 4 zincir, 574 harf; harfe tıklayınca kalıntı seçilir', async () => {
    const { win } = ctx;
    assert.deepEqual(await win.$$eval('.seq-head b', (b) => b.map((x) => x.textContent)), ['Zincir A', 'Zincir B', 'Zincir C', 'Zincir D']);
    assert.equal(await win.$$eval('.seq-r', (b) => b.length), 574);
    await win.click('.seq-r[data-r="86"]');
    assert.match(await win.textContent('#seq-sel'), /His87 \(A\)/);
    assert.equal(await win.$eval('.seq-r[data-r="86"]', (b) => b.classList.contains('on')), true);
    await win.click('[data-clear-sel]');
    assert.equal(await win.$eval('#seq-sel', (b) => b.hidden), true);
  });

  it('etkileşimler: H-bağı ve tuz köprüsü listelenir', async () => {
    const { win } = ctx;
    await win.click('[data-pa="ix"]');
    await win.click('[data-ix="hbond"]');
    await win.click('[data-ix="salt"]');
    const n = await win.$$eval('.pa-list li', (l) => l.length);
    assert.ok(n > 20, `satır: ${n}`);
    await win.selectOption('[data-ix-scope]', 'all');
    const all = Number((await win.textContent('label:has([data-ix="hbond"]) .muted')).trim());
    assert.ok(all > 800, `tüm H-bağları: ${all}`);
    await win.click('[data-ix="hbond"]');
    await win.click('[data-ix="salt"]');
  });

  it('Ramachandran: φ/ψ\'si olan her kalıntı için bir nokta', async () => {
    const { win } = ctx;
    await win.click('[data-pa="rama"]');
    assert.equal(await win.$$eval('.rama circle', (c) => c.length), 566);
    assert.match(await win.textContent('.rama-legend'), /Tercih edilen %(8\d|9\d)/);
  });

  it('bağlanma cebi: HEM tablosu dolu, His87 metal koordinasyonu', async () => {
    const { win } = ctx;
    await win.click('[data-pa="pocket"]');
    assert.match(await win.$eval('[data-pocket-lig]', (s) => s.selectedOptions[0].textContent), /HEM/);
    const rows = await win.$$eval('.pa-table tbody tr', (r) => r.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
    assert.ok(rows.length > 10, `satır: ${rows.length}`);
    assert.match(rows[0], /^His87 A.*Metal koordinasyonu/);
    await win.click('[data-prow="0"]');
    await win.selectOption('[data-pocket-cut]', '6');
    assert.ok((await win.$$eval('.pa-table tbody tr', (r) => r.length)) > rows.length);
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
