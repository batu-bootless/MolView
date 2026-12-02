'use strict';
/* Analitik kartı (kütle spektrumu, addükt, ppm) ve laboratuvar hesaplayıcıları. */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle, search } = require('./harness');

describe('Analitik ve hesaplayıcılar', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => ctx && ctx.app.close());

  it('kafein için analitik kartı: monoizotopik kütle, izotop deseni, addüktler', async () => {
    const { win } = ctx;
    await win.waitForSelector('#analytics-card:not([hidden]) .ms-chart');
    const body = await win.textContent('#analytics-body');
    assert.match(body, /194,07|194,08/, 'monoizotopik kütle');
    const adducts = await win.$$eval('#analytics-body .adduct-table tr', (r) => r.length);
    assert.ok(adducts >= 10, `addükt ${adducts}`);
    const bars = await win.$$eval('#analytics-body .ms-chart line', (l) => l.length);
    assert.ok(bars >= 2, 'izotop çubukları');
  });

  it('ppm hatası hesaplanır', async () => {
    const { win } = ctx;
    await win.fill('#ppm-measured', '195.0885');
    await win.waitForFunction(() => /ppm/.test(document.querySelector('#ppm-out').textContent), null, { timeout: 5000 });
    const out = await win.textContent('#ppm-out');
    assert.match(out, /\+\d/, 'pozitif ppm');
  });

  it('makromolekülde analitik kartı gizlenir', async () => {
    const { win } = ctx;
    await search(win, 'Hemoglobin');
    await waitForTitle(win, 'Hemoglobin', 60000);
    await idle(win);
    assert.equal(await win.$eval('#analytics-card', (c) => c.hidden), true);
  });

  it('hesaplayıcılar: molarite ve tampon', async () => {
    const { win } = ctx;
    await search(win, 'kafein');
    await waitForTitle(win, 'Kafein', 30000);
    await idle(win);
    await win.waitForSelector('#analytics-card:not([hidden])');
    await win.click('#open-calc');
    await win.waitForSelector('#calc-dialog[open]');
    await win.fill('#calc-form [name="mass"]', '5.844');
    await win.fill('#calc-form [name="mw"]', '58.44');
    await win.fill('#calc-form [name="volume"]', '1');
    await win.waitForFunction(() => /mol\/L/.test(document.querySelector('#calc-result').textContent), null, { timeout: 5000 });
    assert.match(await win.textContent('#calc-result'), /0,1 mol\/L/);
    await win.click('#calc-tabs [data-calc="buffer"]');
    await win.fill('#calc-form [name="pKa"]', '4.76');
    await win.fill('#calc-form [name="acid"]', '0.1');
    await win.fill('#calc-form [name="base"]', '0.2');
    await win.waitForFunction(() => /pH =/.test(document.querySelector('#calc-result').textContent), null, { timeout: 5000 });
    assert.match(await win.textContent('#calc-result'), /pH = 5,0[56]/);
    await win.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
