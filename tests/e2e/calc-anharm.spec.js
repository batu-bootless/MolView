'use strict';
/*
 * Hesap ekranı › Anharmonik titreşim ve vibronik spektrum (uçtan uca), sahte motorla (gerçek sürücü çıktıları):
 *  - kurulumda bölümler iş türüyle açılır; alanlar iş tanımına geçer; doğrulama ve şablon
 *  - anharmonik: iki eğrili IR, bant tablosu, süzgeç, satırdan titreşim, dönme sabitleri, termokimya karşılaştırması
 *  - vibronik: soğurma ve yayın, birim ve bant seçimi, geçişler, mod tablosu, Duschinsky haritası, CSV
 *  - VCD: iki işaretli spektrum, ayna eşi, deneyle benzerlik, izotopla yeniden hesap
 *  - İngilizce dilde yeni metinler çevrilir; konsol hatası yok
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { launch, waitForTitle, idle } = require('./harness');

const FAKE = path.join(__dirname, 'fake-qm.js');
const FX = require('../fixtures/qm/vib-results.json');
const DFT = { method: 'dft', xc: 'cam-b3lyp', basis: 'def2-svp', disp: 'none', solvent: { model: 'none' }, charge: 0, mult: 1, convergence: 'tight' };
const MX = require('../fixtures/qm/vcd-methyloxirane.json');
const SHOTS = process.env.MOLVIEW_SHOTS;

async function run(win, model) {
  const v = await win.evaluate((m) => M3D.calcCtl.setModel(m), model);
  assert.deepEqual(v.errors, []);
  const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
  assert.ok(r && r.id, JSON.stringify(r));
  await win.waitForFunction((i) => M3D.calcCtl.jobs().some((j) => j.id === i && j.status === 'done'), r.id, { timeout: 90000 });
  await win.evaluate((id) => M3D.calcCtl.open(id), r.id);
  return r.id;
}
const text = (win, sel = '#calc-results') => win.locator(sel).innerText();
const put = (win, atoms, title) => win.evaluate(([a, t]) => M3D.calcCtl.setMolecule({ atoms: a, title: t }, { charge: 0, mult: 1 }), [atoms, title]);

describe('Hesap ekranı: anharmonik titreşim ve vibronik spektrum', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '30' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 900 });
    await ctx.win.click('[data-view="calc"]');
    await ctx.win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
    await put(ctx.win, FX.h2co.atoms, 'Formaldehit');
  });
  after(async () => ctx && ctx.app.close());

  it('kurulum: bölümler iş türüyle açılır, alanlar iş tanımına geçer', async () => {
    const { win } = ctx;
    let v = await win.evaluate((d) => M3D.calcCtl.setModel({ ...d, jobType: 'vpt2' }), DFT);
    assert.deepEqual(v.errors, []);
    assert.ok(await win.locator('[data-key="vpMin"]').isVisible());
    assert.ok(await win.locator('#calc-isotopes').isVisible(), 'izotop alanı');
    assert.ok(await win.locator('#calc-fscale').isHidden(), 'ölçek çarpanı anharmonikte yok');
    await win.fill('[data-key="vpMin"]', '250');
    await win.press('[data-key="vpMin"]', 'Tab');
    assert.equal(await win.evaluate(() => M3D.calcCtl.getModel().vpMin), 250);
    // Anharmonik terimlerin düzeyi: seçim modele yazılır, açıklama değişir; yarı deneysel yöntemde gizlenir
    assert.equal(await win.locator('[data-key="vpField"]').inputValue(), 'auto');
    await win.selectOption('[data-key="vpField"]', 'gfn2');
    assert.equal(await win.evaluate(() => M3D.calcCtl.getModel().vpField), 'gfn2');
    assert.match(await win.locator('[data-show="vpt2"]').innerText(), /türevler GFN2 ile hesaplanacak/);
    await win.evaluate(() => M3D.calcCtl.setModel({ ...M3D.calcCtl.getModel(), method: 'gfn2', vpField: 'auto' }));
    assert.ok(await win.locator('[data-key="vpField"]').isHidden());
    v = await win.evaluate(() => M3D.calcCtl.setModel({ convergence: 'normal' }));
    assert.match(JSON.stringify(v.warnings), /Sıkı ölçüt/);
    await win.evaluate((d) => M3D.calcCtl.setModel({ ...d, jobType: 'vibronic', vpMin: 0 }), DFT);
    assert.ok(await win.locator('[data-key="vpMin"]').isHidden());
    assert.ok(await win.locator('[data-key="vbRoot"]').isVisible());
    assert.ok(await win.locator('[data-key="vbCharge"]').isHidden());
    await win.selectOption('[data-key="vbFinal"]', 'charge');
    assert.ok(await win.locator('[data-key="vbCharge"]').isVisible());
    assert.equal(await win.getAttribute('[data-key="vbCharge"]', 'placeholder'), '1');
    assert.equal(await win.getAttribute('[data-key="vbMult"]', 'placeholder'), '2');
    assert.ok(await win.locator('[data-key="vbRoot"]').isHidden());
    await win.fill('[data-key="vbMult"]', '1');
    await win.press('[data-key="vbMult"]', 'Tab');
    assert.ok(await win.locator('#calc-run').isDisabled(), 'elektron sayısıyla bağdaşmayan çokluk');
    await win.evaluate(() => M3D.calcCtl.setModel({ template: 'vibronic' }));
    const m = await win.evaluate(() => M3D.calcCtl.getModel());
    assert.deepEqual([m.jobType, m.vbFinal, m.vbModel, m.vbMult], ['vibronic', 'excited', 'vg', null]);
  });

  it('anharmonik: IR, bant tablosu, süzgeç, titreşim, dönme sabitleri', async () => {
    const { win } = ctx;
    await run(win, { ...DFT, xc: 'b3lyp', jobType: 'vpt2' });
    assert.match(await text(win), /Anharmonik titreşim: ν₄ 1864 → 1839 cm⁻¹; ZPE 16,65 → 16,43 kcal\/mol/);
    await win.click('#calc-results .calc-td-sum button:has-text("Ayrıntılara git")');
    await win.locator('.calc-anharm-plot canvas').first().waitFor({ timeout: 15000 });
    const all = await win.locator('.calc-bands tbody tr').count();
    assert.ok(all > 10 && all < 27, `${all} satır (zayıf bantlar gizli)`);
    assert.match(await text(win, '.calc-bands'), /ν₂ \+ ν₃/);
    assert.match(await text(win, '.calc-anharm-tab'), /Fermi rezonansı\s+ν₆ ≈ ν₂ \+ ν₃/);
    await win.selectOption('.calc-anharm-tab [aria-label="Bant türü"]', 'fund');
    await win.waitForFunction(() => document.querySelectorAll('.calc-bands tbody tr').length === 6);
    await win.click('.calc-bands tbody tr[data-band="ν₄"]');
    await win.waitForFunction(() => M3D.calcCtl.frames().vib);
    assert.match(await win.evaluate(() => M3D.calcCtl.frames().vibLabel), /ν₄ · 18\d\d,\d cm⁻¹/);
    assert.equal(await win.locator('.calc-bands tr.on').count(), 1);
    assert.equal(await win.locator('.calc-rotc tbody tr').count(), 3);
    assert.match(await text(win, '.calc-anharm-tab'), /Termokimya düzeltmeleri/);
    assert.doesNotMatch(await text(win, '.calc-anharm-tab'), /null|NaN|undefined/);
    if (SHOTS) for (const [f, q] of [['anharm-grafik', '.calc-anharm-plot'], ['anharm-tablo', '.calc-bands'], ['anharm-donme', '.calc-rotc']]) { await win.locator(q).first().scrollIntoViewIfNeeded(); await win.waitForTimeout(200); await win.screenshot({ path: path.join(SHOTS, `${f}.png`) }); }
    await win.click('#calc-results [role="tab"]:has-text("Titreşimler")');
    await win.waitForFunction(() => document.querySelectorAll('.calc-modes tbody tr').length === 6);
    assert.equal(await win.evaluate(() => M3D.calcCtl.frames().vib), false, 'sekme değişince titreşim durur');
  });

  it('vibronik: iki bant, birim, geçişler, mod tablosu, Duschinsky haritası', async () => {
    const { win } = ctx;
    await put(win, FX.glyoxal.atoms, 'Glioksal');
    await run(win, { ...DFT, xc: 'b3lyp', jobType: 'vibronic', vbModel: 'ah', vbHt: true });
    assert.match(await text(win), /Vibronik spektrum: 0–0 2,40 eV; Soğurma \d+ nm; Yayın \d+ nm/);
    await win.click('#calc-results .calc-td-sum button:has-text("Ayrıntılara git")');
    await win.locator('.calc-vibronic-plot canvas').first().waitFor({ timeout: 15000 });
    const t = await text(win, '.calc-vibronic-tab');
    assert.doesNotMatch(t, /null|NaN|undefined/);
    assert.match(t, /Işınımsal ömür\s+22\.?830 ns/);
    assert.match(t, /Dikey soğurma/);
    assert.match(await text(win, '.calc-vlines tbody tr:nth-child(1)'), /0–0\s+19327\s+517,4\s+0\s+23,82/);
    await win.waitForFunction(() => document.querySelector('.calc-dusch canvas')?.dataset.ready === '1');
    const box = await win.locator('.calc-dusch canvas').boundingBox();
    // İlk satır ve sütun: her iki durumun en yumuşak modu (burulma)
    await win.locator('.calc-dusch canvas').hover({ position: { x: 48 + (box.width - 96) / 24, y: 8 + (box.height - 48) / 24 } });
    assert.match(await text(win, '.calc-dusch p'), /Son durum 1: 267,3 cm⁻¹ · Taban durum 1: 150,2 cm⁻¹ · J² = [01],\d{3}/);
    await win.locator('.calc-vibronic-tab tr[data-vmode]').first().click();
    await win.waitForFunction(() => M3D.calcCtl.frames().vib);
    if (SHOTS) {
      for (const [f, q] of [['vibronik-grafik', '.calc-vibronic-plot'], ['vibronik-harita', '.calc-dusch']]) { await win.locator(q).first().scrollIntoViewIfNeeded(); await win.waitForTimeout(200); await win.screenshot({ path: path.join(SHOTS, `${f}.png`) }); }
    }
    await win.selectOption('.calc-vibronic-tab [aria-label="Gösterilen bant"]', 'emission');
    await win.waitForFunction(() => /18252/.test(document.querySelector('.calc-vlines tbody tr').textContent));
    await win.selectOption('.calc-vibronic-tab [aria-label="Eksen birimi"]', 'ev');
    assert.equal(await win.inputValue('.calc-vibronic-tab [aria-label="Eksen birimi"]'), 'ev');
  });

  it('fotoelektron bandı', async () => {
    const { win } = ctx;
    await put(win, FX.water.atoms, 'Su');
    await run(win, { ...DFT, xc: 'b3lyp', jobType: 'vibronic', vbFinal: 'charge', vbModel: 'ah', vbTemp: 0 });
    assert.match(await text(win), /0–0 12,51 eV; İyonlaşma 12,51 eV/);
    await win.click('#calc-results [role="tab"]:has-text("Vibronik")');
    const t = await text(win, '.calc-vibronic-tab');
    assert.match(t, /yük 1, çokluk 2/);
    assert.match(t, /Fotoelektron bandı/);
    assert.equal(await win.locator('.calc-vibronic-tab [aria-label="Gösterilen bant"]').count(), 0);
  });

  it('Raman lazeri ve ROA: kurulum, spektrum, saçılma geometrisi, izotop', async () => {
    const { win } = ctx;
    await put(win, MX.atoms, 'Metiloksiran');
    await win.evaluate((d) => M3D.calcCtl.setModel({ ...d, xc: 'b3lyp', jobType: 'optfreq', raman: false, vcd: false }), DFT);
    assert.ok(await win.locator('#calc-raman-nm').isHidden());
    await win.locator('#calc-roa').scrollIntoViewIfNeeded();
    await win.locator('#calc-roa').check();
    assert.equal(await win.getAttribute('#calc-raman-nm', 'placeholder'), '532');
    await win.fill('#calc-raman-nm', '20');
    await win.press('#calc-raman-nm', 'Tab');
    assert.match(JSON.stringify(await win.evaluate(() => M3D.calcCtl.setModel({}).errors)), /200–100000 nm/);
    await win.fill('#calc-raman-nm', '532');
    await win.press('#calc-raman-nm', 'Tab');
    await run(win, { roa: true });
    await win.click('#calc-results [role=tab][data-tab="vib"]');
    await win.selectOption('#calc-results [aria-label="Spektrum türü"]', 'roa');
    await win.locator('.calc-spec-plot [aria-label*="ROA"]').first().waitFor({ timeout: 10000 });
    assert.match(await text(win, '.calc-modes thead'), /ROA \(10⁻⁴ Å⁴\/amu\)/);
    assert.match(await text(win, '.calc-modes tr[data-mode="16"]'), /-213,24/);
    assert.match(await text(win, '.calc-spec'), /532,0 nm lazer dalga boyunda/);
    await win.selectOption('#calc-results [aria-label="Saçılma geometrisi"]', 'right');
    assert.equal(await win.evaluate(() => M3D.calcCtl.results().vibState().vib.roaGeom), 'right');
    if (SHOTS) { await win.locator('.calc-spec-plot').scrollIntoViewIfNeeded(); await win.waitForTimeout(200); await win.screenshot({ path: path.join(SHOTS, 'roa.png') }); }
    // İzotopologda Raman ve ROA saçılma tensörlerinden yeniden hesaplanır
    const cmp = win.locator('#calc-results .calc-iso-cmp');
    await cmp.locator('summary').click();
    await cmp.locator('[data-iso="H"]').click();
    await cmp.locator('.calc-iso-table').waitFor();
    assert.ok(await cmp.locator('option[value="roa"]').count() > 0);
  });

  it('anharmonik Raman ve VCD: spektrum türü ve tablo sütunları', async () => {
    const { win } = ctx;
    await put(win, FX.h2co.atoms, 'Formaldehit');
    await win.evaluate((d) => M3D.calcCtl.setModel({ ...d, xc: 'b3lyp', jobType: 'vpt2', roa: false, ramanNm: null }), DFT);
    assert.ok(await win.locator('#calc-raman').isVisible() && await win.locator('#calc-vcd').isVisible());
    assert.ok(await win.locator('#calc-roa').isHidden());
    await run(win, { raman: true, vcd: true });
    await win.click('#calc-results [role="tab"]:has-text("Anharmonik")');
    assert.match(await text(win, '.calc-bands thead'), /Raman \(Å⁴\/amu\)\s+R \(10⁻⁴⁴ esu²·cm²\)/);
    const one = win.locator('.calc-spec select[aria-label="Spektrum türü"]').first();
    await one.selectOption('raman');
    await win.locator('.calc-anharm-plot [aria-label*="Raman"]').first().waitFor({ timeout: 10000 });
    if (SHOTS) { await win.locator('.calc-anharm-plot').scrollIntoViewIfNeeded(); await win.waitForTimeout(200); await win.screenshot({ path: path.join(SHOTS, 'anharm-raman.png') }); }
    await win.evaluate(() => M3D.calcCtl.setModel({ raman: false, vcd: false }));
  });

  it('VCD: iki işaretli spektrum, ayna eşi, deneyle benzerlik, izotop', async () => {
    const { win } = ctx;
    await put(win, MX.atoms, 'Metiloksiran');
    await win.evaluate((d) => M3D.calcCtl.setModel({ ...d, xc: 'b3lyp', jobType: 'optfreq' }), DFT);
    await win.locator('#calc-vcd').scrollIntoViewIfNeeded();
    await win.locator('#calc-vcd').check();
    assert.equal(await win.evaluate(() => M3D.calcCtl.getModel().vcd), true);
    await run(win, { vcd: true });
    await win.click('#calc-results [role=tab][data-tab="vib"]');
    await win.selectOption('#calc-results [aria-label="Spektrum türü"]', 'vcd');
    await win.locator('.calc-spec-plot canvas[aria-label*="VCD"], .calc-spec-plot [aria-label*="VCD"]').first().waitFor({ timeout: 10000 });
    assert.match(await text(win, '.calc-modes thead'), /R \(10⁻⁴⁴ esu²·cm²\)/);
    assert.match(await text(win, '.calc-modes tr[data-mode="5"]'), /23,66/);
    // Deneysel eğri: hesaplanan spektrumun ayna eşi
    const csv = await win.evaluate(() => {
      const fd = M3D.CalcVib.extractFreq(M3D.calcCtl.results().current());
      const s = M3D.CalcVib.spectrumSeries(fd, { ...M3D.calcCtl.results().vibState().vib, mirror: true }).list[0];
      return `dalga sayısı (cm-1);dA\n${s.x.map((x, i) => `${x};${s.y[i]}`).filter((_, i) => s.x[i] > 700 && s.x[i] < 1600).join('\n')}`;
    });
    await win.setInputFiles('#calc-results input[type=file][aria-label="Deneysel spektrum dosyası"]', { name: 'deney-vcd.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await win.locator('.calc-vcd-match').waitFor({ timeout: 10000 });
    assert.match(await text(win, '.calc-vcd-match'), /benzerlik: -1,00 .*ayna eşiyle uyumlu/);
    if (SHOTS) { await win.locator('.calc-spec-plot').scrollIntoViewIfNeeded(); await win.waitForTimeout(200); await win.screenshot({ path: path.join(SHOTS, 'vcd-deney.png') }); }
    await win.locator('.calc-spec label:has-text("Ayna eşi") input').check();
    await win.waitForFunction(() => /benzerlik: 1,00/.test(document.querySelector('.calc-vcd-match').textContent));
    assert.match(await text(win, '.calc-vcd-match'), /ayna eşiyle uyumlu/);
    await win.locator('.calc-spec label:has-text("Ayna eşi") input').uncheck();
    await win.locator('#calc-results button', { hasText: /^Deneyseli kaldır$/ }).click();
    if (SHOTS) { await win.locator('.calc-spec-plot').scrollIntoViewIfNeeded(); await win.waitForTimeout(200); await win.screenshot({ path: path.join(SHOTS, 'vcd.png') }); }
    const r = await win.evaluate(() => M3D.assistTools.spektrum_goster({ tur: 'VCD', id: '' }));
    assert.equal(r.tur, 'VCD');
    assert.ok(r.tepeler.some((p) => p.siddet < 0) && r.tepeler.some((p) => p.siddet > 0), JSON.stringify(r));
  });

  it('İngilizce: kurulum ve sonuç metinleri çevrilir, konsol hatası yok', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await idle(win);
    await win.click('[data-view="calc"]');
    await win.waitForFunction(() => M3D.calcCtl && M3D.calcCtl.jobs().length >= 3, null, { timeout: 15000 });
    const jobs = await win.evaluate(() => M3D.calcCtl.jobs());
    const titles = jobs.map((j) => j.title).filter(Boolean);
    const out = [];
    await put(win, FX.h2co.atoms, 'Formaldehit');
    for (const [type, cls, extra] of [['vpt2', '.calc-anharm-tab', {}], ['vibronic', '.calc-vibronic-tab', { vbFinal: 'charge' }], ['vibronic', '.calc-vibronic-tab', { vbFinal: 'excited', vbModel: 'ah' }]]) {
      await win.evaluate(([d, jt, x]) => M3D.calcCtl.setModel({ ...d, jobType: jt, ...x }), [DFT, type, extra]);
      out.push(await win.locator('.calc-form').first().innerText());
      const list = jobs.filter((j) => j.jobType === type);
      await win.evaluate((i) => M3D.calcCtl.open(i), list[extra.vbFinal === 'excited' ? list.length - 1 : 0].id);
      await win.click('#calc-results [role=tab][data-tab="summary"]');
      out.push(await text(win));
      await win.click('#calc-results .calc-td-sum button');
      await win.locator(cls).waitFor({ timeout: 15000 });
      await win.waitForTimeout(300);
      out.push(await text(win));
    }
    await put(win, MX.atoms, 'Metiloksiran');
    await win.evaluate((d) => M3D.calcCtl.setModel({ ...d, jobType: 'freq', vcd: true }), DFT);
    out.push(await win.locator('.calc-form').first().innerText());
    await win.evaluate((i) => M3D.calcCtl.open(i), jobs.find((j) => j.jobType === 'optfreq').id);
    await win.click('#calc-results [role=tab][data-tab="vib"]');
    await win.locator('.calc-spec-plot').waitFor({ timeout: 15000 });
    await win.waitForTimeout(300);
    out.push(await text(win));
    let all = out.join('\n');
    for (const t of titles) all = all.split(t).join('');
    const left = [...new Set(all.split('\n').map((l) => l.trim()).filter((l) => /[çğıöşüÇĞİÖŞÜ]/.test(l)))];
    assert.deepEqual(left, []);
    if (SHOTS) await win.screenshot({ path: path.join(SHOTS, 'vibronik-en.png') });
    assert.deepEqual(ctx.errors || [], []);
  });
});
