'use strict';
/* Çoklu yapı sahnesi: ekleme, çakıştırma (RMSD), gizleme, etkin yapma, kaldırma (internetsiz). */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle, search } = require('./harness');

const rmsd = (text) => Number(text.match(/RMSD ([\d,]+) Å/)[1].replace(',', '.'));

describe('Sahne ve çakıştırma', { timeout: 600000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => ctx && ctx.app.close());

  async function add(q) {
    const { win } = ctx;
    const before = await win.$$eval('.scene-row[data-ov]', (r) => r.length);
    await win.fill('#search-input', q);
    await win.click('#search-add');
    await win.waitForFunction((n) => document.querySelectorAll('.scene-row[data-ov]').length === n + 1, before, { timeout: 90000 });
    await idle(win);
  }

  async function align(n) {
    const { win } = ctx;
    await win.click('#scene-align');
    await win.waitForFunction((k) => document.querySelectorAll('.scene-row small').length === k, n, { timeout: 90000 });
    return win.$$eval('.scene-row small', (s) => s.map((x) => x.textContent));
  }

  it('tek yapıdayken sahne kartı gizli', async () => {
    assert.equal(await ctx.win.$eval('#scene-card', (c) => c.hidden), true);
  });

  it('küçük moleküller: aspirin + salisilik asit ortak alt yapıyla çakışır', async () => {
    const { win } = ctx;
    await search(win, 'aspirin');
    await waitForTitle(win, 'Aspirin');
    await idle(win);
    await add('salisilik asit');
    assert.equal(await win.$eval('#scene-card', (c) => c.hidden), false);
    assert.equal((await win.textContent('#scene-count')).trim(), '2 yapı');
    const [res] = await align(1);
    assert.match(res, /10 ortak ağır atom/);
    assert.ok(rmsd(res) < 1, res);
  });

  it('yeni bir yapı açılınca sahne sıfırlanır', async () => {
    const { win } = ctx;
    await search(win, 'pdb:1MBN');
    await idle(win);
    assert.equal(await win.$eval('#scene-card', (c) => c.hidden), true);
  });

  it('proteinler: 1MBN ↔ 1A6M miyoglobin RMSD < 2 Å; hemoglobin de homolog zincirden', async () => {
    await add('pdb:1A6M');
    await add('pdb:4HHB');
    const res = await align(2);
    assert.ok(rmsd(res[0]) < 2, res[0]);
    assert.match(res[0], /15\d\/15\d Cα/);
    assert.ok(rmsd(res[1]) < 2, res[1]);
  });

  it('gizle / göster, etkin yap, kaldır', async () => {
    const { win } = ctx;
    // Satırlar: 1A6M, 4HHB (kimlikler oturum boyunca artar; sıraya göre seçilir)
    await win.click('.scene-row[data-ov] [data-act="vis"] >> nth=1');
    assert.deepEqual(await win.$$eval('.scene-row[data-ov]', (r) => r.map((x) => x.classList.contains('off'))), [false, true]);
    await win.click('.scene-row[data-ov] [data-act="promote"] >> nth=0');
    await idle(win);
    assert.match(await win.textContent('#info .eyebrow'), /1A6M/);
    const names = await win.$$eval('.scene-name', (n) => n.map((x) => x.textContent.trim().slice(0, 4)));
    assert.deepEqual(names, ['1A6M', '1MBN', '4HHB']);
    // Gizli yapı etkin yapma sonrasında da gizli kalır
    assert.equal(await win.$$eval('.scene-row.off', (r) => r.length), 1);
    await win.click('.scene-row[data-ov] [data-act="remove"] >> nth=0');
    assert.equal(await win.$$eval('.scene-row[data-ov]', (r) => r.length), 1);
    await win.click('#scene-clear');
    assert.equal(await win.$eval('#scene-card', (c) => c.hidden), true);
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
