'use strict';
/*
 * Hesap raporu (uçtan uca zincir): kurulum → hesap → "Hesap raporu" → Rapor ekranında numaralı belge → PDF.
 * Sahte motor gerçek sürücü çıktılarını verir. Her iş türünün raporu kendi tablolarını ve şekillerini taşır.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { launch, waitForTitle, idle } = require('./harness');

const FAKE = path.join(__dirname, 'fake-qm.js');
const H2CO = require('../fixtures/qm/vib-results.json').h2co.atoms;
const DFT = { method: 'dft', xc: 'b3lyp', basis: 'def2-svp', disp: 'd3bj', solvent: { model: 'none' }, charge: 0, mult: 1, convergence: 'normal' };
const SHOTS = process.env.MOLVIEW_SHOTS;

async function run(win, model) {
  await win.evaluate(() => document.querySelector('[data-view="calc"]').click());
  const v = await win.evaluate((m) => M3D.calcCtl.setModel(m), model);
  assert.deepEqual(v.errors, []);
  const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
  assert.ok(r && r.id, JSON.stringify(r));
  await win.waitForFunction((i) => M3D.calcCtl.jobs().some((j) => j.id === i && j.status === 'done'), r.id, { timeout: 90000 });
  await win.evaluate((id) => M3D.calcCtl.open(id), r.id);
  await win.locator('#calc-results button:has-text("Hesap raporu")').click();
  await win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'report' && document.querySelector('#rp-editor, .rp-editor') && document.querySelector('.rp-editor h2'), null, { timeout: 30000 });
  return r.id;
}
const stubSave = (app, file) => app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, file);
async function waitFile(file, ms = 60000) {
  const t0 = Date.now();
  for (let last = -1; Date.now() - t0 < ms;) {
    const n = fs.existsSync(file) ? fs.statSync(file).size : -1;
    if (n > 0 && n === last) return;
    last = n;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`dosya yazılmadı: ${file}`);
}
const doc = (win) => win.evaluate(() => {
  const e = document.querySelector('.rp-editor');
  return { text: e.innerText, h2: [...e.querySelectorAll('h2')].map((x) => x.textContent), h3: [...e.querySelectorAll('h3')].map((x) => x.textContent), caps: [...e.querySelectorAll('figcaption')].map((x) => x.textContent), imgs: [...e.querySelectorAll('figure img')].map((i) => [i.naturalWidth, i.src.length]) };
});

describe('Hesap raporu', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '20' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 900 });
    await ctx.win.click('[data-view="calc"]');
    await ctx.win.evaluate((a) => M3D.calcCtl.setMolecule({ atoms: a, title: 'Formaldehit' }, { charge: 0, mult: 1 }), H2CO);
  });
  after(async () => ctx && ctx.app.close());

  it('hesap yokken şablon galerisi nedenini yazar', async () => {
    const { win } = ctx;
    await win.evaluate(() => { document.querySelector('[data-view="report"]').click(); M3D.Report.showGallery(); });
    await win.waitForFunction(() => /Tamamlanmış bir hesap yok/.test((document.querySelector('[data-tpl="hesap"]') || {}).textContent || ''), null, { timeout: 30000 });
  });

  it('kur → hesapla → rapor: kapak, bölümler, tablolar, spektrum, kaynakça, özet kimliği', async () => {
    const { win } = ctx;
    const id = await run(win, { ...DFT, jobType: 'optfreq', solvent: { model: 'smd', name: 'water' } });
    const d = await doc(win);
    const job = await win.evaluate((i) => M3D.calcCtl.jobs().find((j) => j.id === i), id);
    assert.deepEqual(d.h2.map((x) => x.replace(/^\d+\. /, '')), ['Özet', 'Hesaplanan yapı', 'Yöntem', 'Sonuçlar', 'Uyarılar ve geçerlilik', 'Kaynakça', 'Yeniden üretilebilirlik', 'Onay']);
    assert.deepEqual(d.h2.map((x) => parseInt(x, 10)), [1, 2, 3, 4, 5, 6, 7, 8]);
    for (const s of ['Geometri iyileştirme', 'Termokimya', 'Titreşimler', 'Atom yükleri']) assert.ok(d.h3.some((x) => x.includes(s)), `${s}: ${d.h3.join(' | ')}`);
    assert.ok(d.caps.some((x) => /Formaldehit/.test(x)) && d.caps.some((x) => /IR/.test(x)) && d.caps.some((x) => /İyileştirme boyunca enerji/.test(x)), d.caps.join(' | '));
    assert.ok(d.imgs.length >= 3 && d.imgs.every(([w, n]) => w >= 900 && n > 5000), JSON.stringify(d.imgs));
    for (const s of ['Hesap Raporu', 'Belge no', 'B3LYP-D3(BJ)/def2-SVP', 'SMD · Su', 'Gibbs', job.hash, id, 'doi: 10.1021/jp810292n', 'İmza']) assert.ok(d.text.includes(s), s);
    assert.doesNotMatch(d.text, /undefined|NaN|\[object/);
    if (SHOTS) {
      fs.writeFileSync(path.join(SHOTS, 'rapor.html'), await win.evaluate(() => document.querySelector('.rp-editor').innerHTML));
      await win.screenshot({ path: path.join(SHOTS, 'rapor.png') });
    }
  });

  it('PDF: çok sayfalı belge kaydedilir', async () => {
    const { app, win } = ctx;
    const file = path.join(SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'molview-hesap-rapor-')), 'hesap-raporu.pdf');
    await stubSave(app, file);
    await win.click('#rp-pdf');
    await waitFile(file, 60000);
    const buf = fs.readFileSync(file);
    assert.equal(buf.toString('latin1', 0, 5), '%PDF-');
    assert.ok((buf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length >= 3 || buf.length > 200000, `${buf.length}`);
  });

  it('yeniden oluşturulan rapor eskisinin üzerine yazmaz', async () => {
    const { win } = ctx;
    const before2 = await win.evaluate(() => M3D.Report.count());
    await win.evaluate(() => document.querySelector('[data-view="calc"]').click());
    await win.locator('#calc-results button:has-text("Hesap raporu")').click();
    await win.waitForFunction((n) => M3D.Report.count() === n + 1, before2, { timeout: 30000 });
  });

  for (const [jobType, more, h3, cap] of [
    ['td', {}, /Uyarılmış durumlar/, /UV-Vis/],
    ['nmr', {}, /Manyetik özellikler/, null],
    ['epr', { charge: 1, mult: 2 }, /Manyetik özellikler/, null],
    ['vpt2', { convergence: 'tight' }, /Titreşim spektroskopisi/, null],
    ['vibronic', { convergence: 'tight' }, /Titreşim spektroskopisi/, null],
    ['casscf', {}, null, null],
  ]) {
    it(`iş türü: ${jobType}`, async () => {
      const { win } = ctx;
      await win.evaluate((m) => M3D.calcCtl.setModel(m), { charge: 0, mult: 1 });
      await run(win, { ...DFT, ...more, jobType });
      const d = await doc(win);
      if (h3) assert.ok(d.h3.some((x) => h3.test(x)), d.h3.join(' | '));
      if (cap) assert.ok(d.caps.some((x) => cap.test(x)), d.caps.join(' | '));
      assert.ok(d.h2.some((x) => /Kaynakça/.test(x)));
      assert.doesNotMatch(d.text, /undefined|NaN|\[object/);
      if (SHOTS) fs.writeFileSync(path.join(SHOTS, `rapor-${jobType}.html`), await win.evaluate(() => document.querySelector('.rp-editor').innerHTML));
    });
  }

  it('konsol hatası yok', () => assert.deepEqual(ctx.errors || [], []));
});
