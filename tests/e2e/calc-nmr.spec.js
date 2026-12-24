'use strict';
/*
 * Hesap ekranı › NMR ve EPR (uçtan uca), sahte motorla (tests/e2e/fake-qm.js):
 *  - kurulumda bölümler iş türüyle açılır; doğrulama ve şablon
 *  - NMR → sekme: spektrum, sinyal tablosu (etanol: q, s, t), sinyale tıklayınca 3B vurgu, ¹³C, referans, J tablosu
 *  - deneysel spektrum üst üste; NICS, duygunluk, dört kutup; özet satırı
 *  - EPR → spektrum, g ve A tabloları, toz görünümü
 *  - İngilizce dilde yeni metinler çevrilir; konsol hatası yok
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { launch, waitForTitle, idle } = require('./harness');

const FAKE = path.join(__dirname, 'fake-qm.js');
const DFT = { method: 'dft', xc: 'b3lyp', basis: 'pcsseg-1', disp: 'none', solvent: { model: 'none' }, charge: 0, mult: 1 };
const ETHANOL = [['C', -1.1686, -0.4004, 0], ['C', 0, 0.5526, 0], ['O', 1.1936, -0.2215, 0], ['H', -2.109, 0.151, 0], ['H', -1.129, -1.0366, 0.8849],
  ['H', -1.129, -1.0366, -0.8849], ['H', -0.0459, 1.201, 0.8844], ['H', -0.0459, 1.201, -0.8844], ['H', 1.9287, 0.3957, 0]];

async function run(win, model) {
  const v = await win.evaluate((m) => M3D.calcCtl.setModel(m), model);
  assert.deepEqual(v.errors, []);
  const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
  assert.ok(r && r.id, JSON.stringify(r));
  await win.waitForFunction((i) => M3D.calcCtl.jobs().some((j) => j.id === i && j.status === 'done'), r.id, { timeout: 90000 });
  await win.evaluate((id) => M3D.calcCtl.open(id), r.id);
  return r.id;
}
const text = (win) => win.locator('#calc-results').innerText();

describe('Hesap ekranı: NMR ve EPR', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '30' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 900 });
    await ctx.win.click('[data-view="calc"]');
    await ctx.win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
    await ctx.win.evaluate((atoms) => M3D.calcCtl.setMolecule({ atoms, title: 'Etanol' }, { charge: 0, mult: 1 }), ETHANOL);
  });
  after(async () => ctx && ctx.app.close());

  it('kurulum: bölümler iş türüyle açılır; doğrulama', async () => {
    const { win } = ctx;
    await win.evaluate((d) => M3D.calcCtl.setModel({ ...d, jobType: 'sp' }), DFT);
    assert.equal(await win.locator('.calc-mag:visible').count(), 0);
    let v = await win.evaluate((d) => M3D.calcCtl.setModel({ ...d, jobType: 'nmr' }), DFT);
    assert.deepEqual(v.errors, []);
    assert.equal(await win.locator('.calc-mag:visible').count(), 1);
    await win.selectOption('[data-key="nmrJ"]', 'none');
    assert.ok(await win.locator('[data-key="nmrJMode"]').isDisabled(), 'J yokken terim seçimi kapalı');
    v = await win.evaluate(() => M3D.calcCtl.setModel({ xc: 'r2scan' }));
    assert.match(JSON.stringify(v.errors), /meta-GGA ya da VV10/);
    v = await win.evaluate((d) => M3D.calcCtl.setModel({ ...d, jobType: 'epr' }), DFT);
    assert.match(JSON.stringify(v.errors), /çiftleşmemiş elektron/);
    assert.ok(await win.locator('#calc-run').isDisabled());
    assert.ok(await win.locator('[data-key="eprG"]').isVisible());
  });

  it('NMR: spektrum, sinyal tablosu, vurgu, çekirdek ve referans değişimi', async () => {
    const { win } = ctx;
    await run(win, { ...DFT, jobType: 'nmr', nmrJ: 'HC', nmrNics: true, nmrChi: true, nmrEfg: true });
    assert.match(await text(win), /NMR: ¹H δ 1,20 … 3,70 ppm; ¹³C δ 18,0 … 58,0 ppm/);
    await win.click('#calc-results .calc-td-sum button:has-text("Spektruma git")');
    await win.locator('#calc-results .calc-nmr-plot canvas, #calc-results .calc-nmr-plot svg').first().waitFor({ timeout: 15000 });
    const rows = await win.locator('.calc-nmr-sig tbody tr').allInnerTexts();
    assert.equal(rows.length, 3, JSON.stringify(rows));
    assert.match(rows[0], /3,70\s+2H\s+q\s+7,0/);
    assert.match(rows[1], /2,60\s+1H\s+geniş s/);
    assert.match(rows[2], /1,20\s+3H\s+t\s+7,0/);
    assert.match(await win.locator('.calc-nmr-line').innerText(), /¹H NMR \(400 MHz\) δ 3,70 \(q, J = 7,0 Hz, 2H\)/);
    await win.click('.calc-nmr-sig tbody tr:nth-child(3)');
    await win.waitForFunction(() => document.querySelector('.calc-nmr-sig tr.sel')?.dataset.atoms === '3 4 5' && M3D.calcCtl.scene().extra === 3);
    // Yavaş değişim: OH üçlü olur
    await win.selectOption('[data-mag="exchange"]', 'normal');
    await win.waitForFunction(() => /t/.test(document.querySelector('.calc-nmr-sig tbody tr:nth-child(2) td:nth-child(3)').textContent));
    // Kullanıcı referansı
    await win.fill('[data-mag="ref"]', '32.7');
    await win.press('[data-mag="ref"]', 'Tab');
    await win.waitForFunction(() => /2,20/.test(document.querySelector('.calc-nmr-sig tbody tr:nth-child(3) th').textContent));
    await win.fill('[data-mag="ref"]', '');
    await win.press('[data-mag="ref"]', 'Tab');
    await win.selectOption('[data-mag="nuc"]', 'C');
    await win.waitForFunction(() => document.querySelectorAll('.calc-nmr-sig tbody tr').length === 2);
    const t = await text(win);
    for (const re of [/¹³C NMR spektrumu/, /101 MHz/, /Si\(CH₃\)₄/, /J eşleşmeleri \(28\)/, /NICS\(1\)zz/, /-?−?29,27/, /Manyetik duygunluk/, /33,3 × 10⁻⁶ cm³\/mol/, /¹⁷O3/, /10,200/]) assert.match(t, re);
    await win.locator('.calc-det .calc-check input').check();
    await win.waitForFunction(() => M3D.calcCtl.scene().labels === 9);
  });

  it('ölçek: doğrusal ölçekleme eşleşen düzeyde sunulur ve kaymaları değiştirir', async () => {
    const { win } = ctx;
    assert.equal(await win.locator('[data-mag="scale"]').count(), 0, 'pcSseg-1 için yayımlanmış katsayı yok');
    await run(win, { ...DFT, jobType: 'nmr', basis: 'def2-tzvp', solvent: { model: 'smd', name: 'chloroform' }, nmrJ: 'none' });
    await win.click('#calc-results [role=tab][data-tab="mag"]');
    const first = () => win.locator('.calc-nmr-sig tbody tr:first-child th').innerText();
    assert.equal(await first(), '3,70');
    await win.selectOption('[data-mag="scale"]', 'scaled');
    await win.waitForFunction(() => /Doğrusal ölçekleme: δ = \(σ − 31,95\)/.test(document.querySelector('#calc-results').textContent));
    assert.equal(await first(), '3,66'); // (31,7 − 3,7 − 31,9475) / −1,0774
    assert.match(await text(win), /Benassi, J\. Comput\. Chem\. 2017/);
    await win.selectOption('[data-mag="scale"]', '');
    await win.waitForFunction(() => document.querySelector('.calc-nmr-sig tbody tr:first-child th').textContent === '3,70');
  });

  it('deneysel spektrum üst üste çizilir', async () => {
    const { win } = ctx;
    const csv = 'ppm,siddet\n' + Array.from({ length: 200 }, (_, i) => `${i},${Math.exp(-((i - 58) ** 2))}`).join('\n');
    await win.setInputFiles('#calc-results input[type=file]', { name: 'deney.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await win.waitForFunction(() => /deneysel: deney/.test(document.querySelector('#calc-results').textContent), null, { timeout: 10000 });
    await win.click('#calc-results button:has-text("Deneyseli kaldır")');
    await win.waitForFunction(() => !/deneysel: deney/.test(document.querySelector('#calc-results').textContent));
  });

  it('EPR: spektrum, g ve A tabloları, toz görünümü', async () => {
    const { win } = ctx;
    await run(win, { ...DFT, jobType: 'epr', charge: 1, mult: 2, basis: 'iglo-iii', eprG: true, eprA: true, eprEfg: true });
    await win.click('#calc-results [role=tab][data-tab="summary"]');
    assert.match(await text(win), /EPR: g = 2,0051; en büyük A: ¹³C1 90,0 MHz/);
    await win.click('#calc-results [role=tab][data-tab="mag"]');
    await win.locator('#calc-results .calc-epr-plot canvas, #calc-results .calc-epr-plot svg').first().waitFor({ timeout: 15000 });
    assert.equal(await win.locator('.calc-hfc tbody tr').count(), 9);
    assert.match(await win.locator('.calc-gt').innerText(), /2,00890/);
    await win.selectOption('[data-mag="epr"]', 'powder');
    await win.waitForFunction(() => /En güçlü 4 çekirdeğin/.test(document.querySelector('#calc-results').textContent), null, { timeout: 15000 });
    await win.selectOption('[data-mag="band"]', '94');
    await win.locator('#calc-results .calc-epr-plot canvas, #calc-results .calc-epr-plot svg').first().waitFor({ timeout: 15000 });
  });

  it('Mol: spektrum_goster NMR sinyallerini ve EPR değerlerini döner', async () => {
    const { win } = ctx;
    const n = await win.evaluate(() => M3D.assistTools.spektrum_goster({ tur: '1H NMR', id: '' }));
    assert.equal(n.cekirdek, 'H', JSON.stringify(n));
    assert.ok(n.sinyaller.length >= 1 && n.sinyaller.every((s) => Number.isFinite(s.ppm) && s.sayi >= 1), JSON.stringify(n.sinyaller));
    assert.equal(await win.evaluate(() => M3D.calcCtl.results().getTab()), 'mag');
    const c = await win.evaluate(() => M3D.assistTools.spektrum_goster({ tur: '13C NMR', id: '' }));
    assert.equal(c.cekirdek, 'C');
    const e = await win.evaluate(() => M3D.assistTools.spektrum_goster({ tur: 'EPR', id: '' }));
    assert.ok(e.g > 1.9 && e.g < 2.1 && e.asiri_ince_yapi_MHz.length, JSON.stringify(e));
  });

  it('İngilizce: kurulum ve sonuç metinleri çevrilir', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await idle(win);
    await win.click('[data-view="calc"]');
    await win.waitForFunction(() => M3D.calcCtl && M3D.calcCtl.jobs().length >= 2, null, { timeout: 15000 });
    const jobs = await win.evaluate(() => M3D.calcCtl.jobs());
    const titles = jobs.map((j) => j.title).filter(Boolean);
    const out = [];
    await win.evaluate((atoms) => M3D.calcCtl.setMolecule({ atoms, title: 'Etanol' }, { charge: 0, mult: 1 }), ETHANOL);
    for (const type of ['nmr', 'epr']) {
      await win.evaluate(([d, jt]) => M3D.calcCtl.setModel({ ...d, jobType: jt }), [DFT, type]);
      await win.evaluate((i) => M3D.calcCtl.open(i), jobs.find((j) => j.jobType === type && !/def2-tzvp/i.test(j.label)).id);
      await win.click('#calc-results [role=tab][data-tab="summary"]');
      out.push(await text(win));
      await win.click('#calc-results [role=tab][data-tab="mag"]');
      await win.locator('#calc-results .calc-mag-tab').waitFor({ timeout: 15000 });
      if (type === 'epr') await win.selectOption('[data-mag="epr"]', 'powder');
      await win.waitForTimeout(300);
      out.push(await text(win), await win.locator('.calc-mag:visible').innerText(), await win.locator('.calc-msgs').innerText());
      out.push(...await win.evaluate(() => [...document.querySelectorAll('#calc-results [title], #calc-results [aria-label], .calc-mag [title], .calc-mag [aria-label]')].map((e) => `${e.getAttribute('title') || ''} ${e.getAttribute('aria-label') || ''}`)));
      if (type === 'nmr') {
        await win.selectOption('[data-mag="nuc"]', 'C');
        out.push(await text(win));
        await win.evaluate((i) => M3D.calcCtl.open(i), jobs.find((j) => /def2-tzvp/i.test(j.label)).id);
        await win.click('#calc-results [role=tab][data-tab="mag"]');
        await win.selectOption('[data-mag="scale"]', 'scaled');
        await win.waitForFunction(() => /Linear scaling: δ = .*Benassi, J\. Comput/.test(document.querySelector('#calc-results').textContent), null, { timeout: 8000 });
        out.push(await text(win));
      }
    }
    const all = out.join('\n');
    for (const re of [/Hyperfine tensors/, /Magnetic susceptibility/, /J couplings \(28\)/, /¹H NMR spectrum/, /Frozen solution, powder/]) assert.match(all, re);
    const left = [...new Set(all.split('\n').map((x) => x.trim()).filter((x) => /[çğıöşüÇĞİÖŞÜ]/.test(x.replace(/Pyykkö/g, '')) && !titles.some((t) => x.includes(t))))];
    assert.deepEqual(left, [], `çevrilmemiş metin: ${left.join(' | ')}`);
  });

  it('konsol hatası yok', () => {
    assert.deepEqual(ctx.errors.filter((e) => !/net::|ERR_INTERNET|Failed to load resource/.test(e)), []);
  });
});
