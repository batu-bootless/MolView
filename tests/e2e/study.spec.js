'use strict';
// Yakınsama çalışması: basamaklar sırayla hesaplanır, farklar ve sınır kestirimi, kuruluma uygulama
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { launch, waitForTitle, idle } = require('./harness');

describe('Yakınsama çalışması', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: path.join(__dirname, 'fake-qm.js'), MOLVIEW_QM_FAKE_DELAY: '10' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => ctx && ctx.app.close());

  it('temel set merdiveni: üç hesap, azalan farklar, sınır kestirimi ve en ucuz basamak', async () => {
    const { win } = ctx;
    await win.click('[data-view="calc"]');
    await win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
    await win.evaluate(() => M3D.calcCtl.setModel({ jobType: 'sp', method: 'dft', xc: 'b3lyp', basis: 'def2-svp' }));
    await win.waitForFunction(() => !document.querySelector('#calc-run').disabled, null, { timeout: 60000 });
    await win.click('#calc-study');
    await win.waitForSelector('.calc-study-dlg');
    const steps = await win.$$eval('.study-step', (n) => n.map((x) => x.textContent.trim()));
    assert.deepEqual(steps, ['def2-SVP', 'def2-TZVP', 'def2-QZVP']);
    await win.click('#study-start');
    await win.waitForFunction(() => /^Bitti/.test(document.querySelector('#study-status').textContent), null, { timeout: 180000 });
    const rows = await win.$$eval('.study-list tbody tr', (r) => r.map((x) => [...x.cells].map((c) => c.textContent.trim())));
    assert.equal(rows.length, 3);
    const num = (s) => parseFloat(s.replace('−', '-').replace(/\./g, '').replace(',', '.'));
    const d = rows.map((r) => Math.abs(num(r[2])));
    assert.ok(d[0] > d[1] && d[1] > d[2], JSON.stringify(d)); // sınıra fark basamakla küçülür
    assert.ok(d[0] > 30 && d[2] < 1, JSON.stringify(d));
    const note = await win.textContent('.study-note');
    assert.match(note, /Sınır kestirimi:/);
    assert.match(note, /Yeten en ucuz basamak: def2-QZVP/);
    assert.equal(await win.evaluate(() => M3D.calcCtl.jobs().filter((j) => /def2/.test(j.title)).length), 3);
    // Hedef gevşetilince daha ucuz basamak yeter
    await win.selectOption('#study-target', '3');
    await win.waitForFunction(() => /def2-TZVP/.test(document.querySelector('.study-best').textContent));
    await win.click('#study-apply');
    await win.waitForFunction(() => /Kuruluma uygulandı/.test(document.querySelector('#toast').textContent));
    assert.equal(await win.evaluate(() => M3D.calcCtl.model().basis), 'def2-tzvp');
    assert.equal(await win.$$eval('.calc-study-dlg', (n) => n.length), 0);
    assert.deepEqual(ctx.errors, []);
  });
});
