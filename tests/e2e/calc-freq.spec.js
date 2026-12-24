'use strict';
/*
 * Hesap ekranı › frekans, termokimya ve çözücü (uçtan uca), sahte motorla (tests/e2e/fake-qm.js):
 *  - çözücü modeli seçici yönteme göre süzülür (yarı-ampirikte SMD yok, ab initio'da var); çözücü araması
 *  - İyileştirme + frekans işi → Özet'te ZPE/H/G satırları; Titreşimler sekmesi: 3N−6 mod, satıra tıklayınca animasyon,
 *    IR spektrumu çizilir, deneysel spektrum içe aktarılır, mod tablosu ve spektrum rapora eklenir
 *  - Termokimya sekmesi: sıcaklık değişince G güncellenir; izotop (D) → Hessian dosyasından frekanslar yeniden çözülür
 *  - Tepkime hesaplayıcısı açılır, denkleşme denetimi ve ΔG yazılır
 *  - sanal frekanslı sonuç (MOLVIEW_QM_FAKE_IMAG): uyarı kartı, "Moddan it ve yeniden iyileştir" yeni iş açar
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launch, waitForTitle, idle } = require('./harness');

const FAKE = path.join(__dirname, 'fake-qm.js');
const jobs = (win) => win.evaluate(() => M3D.calcCtl.jobs().map((j) => ({ id: j.id, status: j.status, title: j.title, label: j.label })));
const waitStatus = (win, id, status, timeout = 90000) =>
  win.waitForFunction(([i, s]) => M3D.calcCtl.jobs().some((j) => j.id === i && j.status === s), [id, status], { timeout });
const tab = (win, key) => win.click(`#calc-results [role=tab][data-tab="${key}"]`);
const optionValues = (win, sel) => win.evaluate((s) => [...document.querySelectorAll(`${s} option`)].map((o) => o.value), sel);
const cellText = (win, sel) => win.evaluate((s) => (document.querySelector(s) || {}).textContent || '', sel);

describe('Hesap ekranı: frekans ve termokimya', { timeout: 300000 }, () => {
  let ctx;
  let jobId;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '60' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 900 });
  });
  after(async () => ctx && ctx.app.close());

  it('çözücü modeli yönteme göre süzülür; çözücü araması listeyi daraltır', async () => {
    const { win } = ctx;
    await win.click('[data-view="calc"]');
    await win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'gfn2', jobType: 'optfreq', charge: 0, mult: 1 }));
    const semi = await optionValues(win, '#calc-solv-model');
    assert.ok(semi.includes('alpb') && semi.includes('gbsa'), `yarı-ampirik modeller (${semi})`);
    assert.ok(!semi.includes('smd') && !semi.includes('cpcm'), `SMD/C-PCM yarı-ampirikte yok (${semi})`);
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'hf', basis: 'sto-3g' }));
    const ab = await optionValues(win, '#calc-solv-model');
    for (const k of ['pcm', 'cpcm', 'smd', 'ddcosmo']) assert.ok(ab.includes(k), `${k} ab initio'da var (${ab})`);
    assert.ok(!ab.includes('alpb'), 'ALPB ab initio\'da yok');
    await win.selectOption('#calc-solv-model', 'smd');
    await win.locator('#calc-solv-name').waitFor({ state: 'visible', timeout: 5000 });
    const all = (await optionValues(win, '#calc-solv-name')).length;
    await win.fill('#calc-solv-search', 'metanol');
    await win.waitForFunction((n) => document.querySelectorAll('#calc-solv-name option').length < n, all, { timeout: 5000 });
    const hits = await win.evaluate(() => [...document.querySelectorAll('#calc-solv-name option')].map((o) => o.textContent));
    assert.ok(hits.some((t) => /Metanol/.test(t)), `aramada Metanol (${hits.slice(0, 5)})`);
    await win.press('#calc-solv-search', 'Enter');
    const md = await win.evaluate(() => M3D.calcCtl.getModel().solvent);
    assert.equal(md.model, 'smd');
    assert.equal(md.name, 'methanol');
    // Frekans ayarları kutusu yalnızca frekanslı iş türlerinde görünür
    assert.ok(await win.locator('#calc-freq').isVisible(), 'frekans ayarları görünür');
    await win.evaluate(() => M3D.calcCtl.setModel({ jobType: 'sp' }));
    assert.ok(!(await win.locator('#calc-freq').isVisible()), 'tek noktada frekans ayarları gizli');
  });

  it('İyileştirme + frekans: iş biter; Özet\'te ZPE, H, G ve ortam satırları', async () => {
    const { win } = ctx;
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'gfn2', jobType: 'optfreq', solvent: { model: 'alpb', name: 'water' }, temperature: 298.15, qrrho: true }));
    const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
    assert.ok(r && r.id, JSON.stringify(r));
    jobId = r.id;
    await waitStatus(win, jobId, 'done');
    await win.evaluate((id) => M3D.calcCtl.open(id), jobId);
    await win.locator('#calc-results .calc-summary tr[data-key="G"]').waitFor({ timeout: 15000 });
    for (const k of ['zpe', 'H', 'G', 'solv']) {
      assert.ok(await win.locator(`#calc-results .calc-summary tr[data-key="${k}"]`).count(), `özet satırı ${k}`);
    }
    const text = await win.locator('#calc-results').innerText();
    assert.match(text, /İyileştirme \+ frekans/);
    assert.match(text, /ALPB · Su/);
    assert.ok(await win.locator('#calc-results [role=tab][data-tab="vib"]').count(), 'Titreşimler sekmesi');
    assert.ok(await win.locator('#calc-results [role=tab][data-tab="thermo"]').count(), 'Termokimya sekmesi');
  });

  it('Titreşimler: 3N−6 mod; satıra tıklayınca animasyon başlar; IR spektrumu çizilir', async () => {
    const { win } = ctx;
    await tab(win, 'vib');
    const rows = win.locator('#calc-results .calc-modes tbody tr');
    await rows.first().waitFor({ timeout: 15000 });
    assert.equal(await rows.count(), 3 * 24 - 6, 'kafein: 66 mod');
    await rows.nth(10).click();
    await win.waitForFunction(() => M3D.calcCtl.frames() && M3D.calcCtl.frames().vib === true, null, { timeout: 10000 });
    assert.equal(await rows.nth(10).getAttribute('aria-selected'), 'true');
    const fr = await win.evaluate(() => M3D.calcCtl.frames());
    assert.match(fr.vibLabel || '', /11/, `oynayan mod etiketi (${JSON.stringify(fr)})`);
    // Klavye: aşağı ok bir sonraki modu seçer
    await rows.nth(10).press('ArrowDown');
    await win.waitForFunction(() => document.querySelector('#calc-results .calc-modes tr[data-mode="11"]').getAttribute('aria-selected') === 'true', null, { timeout: 5000 });
    // Durdur / Oynat düğmesi
    await win.click('#calc-vib-play');
    await win.waitForFunction(() => !M3D.calcCtl.frames().vib, null, { timeout: 5000 });
    await win.click('#calc-vib-play');
    await win.waitForFunction(() => M3D.calcCtl.frames().vib === true, null, { timeout: 5000 });
    // Spektrum tuvali boyanmış olmalı (boş olmayan piksel)
    const painted = await win.evaluate(() => {
      const c = document.querySelector('#calc-results .calc-spec-plot canvas');
      if (!c || !c.width) return false;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
      return n > 500;
    });
    assert.ok(painted, 'IR spektrumu çizildi');
    // Raman seçeneği bu hesapta (Raman istenmedi) yok ya da veri yok uyarısı verir; ölçek önerisi düğmesi var
    const vibText = await win.locator('#calc-results').innerText();
    assert.match(vibText, /cm⁻¹/);
    assert.match(vibText, /km\/mol/);
  });

  it('deneysel spektrum (CSV) hesaplananla üst üste çizilir ve kaldırılabilir', async () => {
    const { win } = ctx;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-spec-'));
    const file = path.join(dir, 'deney-ir.csv');
    const lines = ['dalga sayısı;soğurma'];
    for (let x = 400; x <= 3600; x += 4) lines.push(`${x};${(Math.exp(-((x - 1700) ** 2) / 800) + 0.5 * Math.exp(-((x - 3000) ** 2) / 2000)).toFixed(5).replace('.', ',')}`);
    fs.writeFileSync(file, lines.join('\n'));
    await win.setInputFiles('#calc-results input[type=file][aria-label="Deneysel spektrum dosyası"]', file);
    await win.waitForFunction(() => /deneysel:/.test(document.querySelector('#calc-results').textContent), null, { timeout: 10000 });
    assert.ok(await win.locator('#calc-results button', { hasText: /^Deneyseli kaldır$/ }).count(), 'kaldır düğmesi');
    const exp = await win.evaluate(() => { const e = M3D.calcCtl.results().vibState().vib.exp; return e && { n: e.x.length, ymax: Math.max(...e.y), x0: Math.min(...e.x) }; });
    assert.ok(exp && exp.n > 700, `deneysel seri (${JSON.stringify(exp)})`);
    assert.ok(Math.abs(exp.ymax - 1) < 1e-9, 'en büyük değere göre normalleştirildi');
    assert.equal(exp.x0, 400);
    await win.locator('#calc-results button', { hasText: /^Deneyseli kaldır$/ }).click();
    await win.waitForFunction(() => !/deneysel:/.test(document.querySelector('#calc-results').textContent), null, { timeout: 5000 });
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('Termokimya: sıcaklık değişince G güncellenir; izotop (D) frekansları Hessian\'dan yeniden çözer', async () => {
    const { win } = ctx;
    await tab(win, 'thermo');
    const gSel = '#calc-results .calc-thermo-tables tr[data-key="G"]';
    await win.locator(gSel).waitFor({ timeout: 10000 });
    const g298 = await cellText(win, gSel);
    const t = win.locator('#calc-results .calc-thermo-form input[aria-label="Sıcaklık (K)"]');
    await t.fill('400');
    await t.dispatchEvent('change');
    await win.waitForFunction(([s, old]) => (document.querySelector(s) || {}).textContent !== old, [gSel, g298], { timeout: 10000 });
    const g400 = await cellText(win, gSel);
    assert.notEqual(g400, g298);
    assert.match(await win.locator('#calc-results .calc-thermo-tables').innerText(), /T = 400,00 K/);
    // Aralık dışı değer reddedilir, önceki değer geri gelir
    await t.fill('0');
    await t.dispatchEvent('change');
    assert.equal(await t.inputValue(), '400');
    // İzotop: bütün hidrojenler döteryum → frekanslar düşer (hessian.npy okunur)
    const before = await win.evaluate(() => Array.from(M3D.calcCtl.results().freqData().freqs));
    const iso = win.locator('#calc-results input[aria-label="İzotoplar"]');
    await iso.fill('H:2');
    await iso.dispatchEvent('change');
    await win.waitForFunction(() => {
      const s = M3D.calcCtl.results().vibState && M3D.calcCtl.results().vibState();
      return s && s.isoFreqs && s.isoFreqs.freqs;
    }, null, { timeout: 15000 });
    const after2 = await win.evaluate(() => Array.from(M3D.calcCtl.results().vibState().isoFreqs.freqs));
    assert.equal(after2.length, before.length);
    const maxBefore = Math.max(...before);
    const maxAfter = Math.max(...after2);
    assert.ok(maxAfter < maxBefore * 0.8, `C–H → C–D gerilmesi düşer (${maxBefore.toFixed(1)} → ${maxAfter.toFixed(1)})`);
    // Titreşimler sekmesi izotoplu frekansları gösterir; ayarlara dönünce eski hal
    await tab(win, 'vib');
    assert.match(await win.locator('#calc-results').innerText(), /izotop/i);
    await tab(win, 'thermo');
    await win.locator('#calc-results button', { hasText: /^Hesaptaki ayarlara dön$/ }).click();
    await win.waitForFunction(([s, old]) => (document.querySelector(s) || {}).textContent === old, [gSel, g298], { timeout: 10000 });
    assert.equal(await win.evaluate(() => M3D.calcCtl.results().vibState().isoFreqs || null), null);
  });

  it('Rapora ekle: termokimya ve titreşim tabloları, spektrum görüntüsü', async () => {
    const { win } = ctx;
    await win.locator('#calc-results .calc-thermo button', { hasText: /^Rapora ekle$/ }).click();
    await win.waitForFunction(() => M3D.Report && M3D.Report.hasContent(), null, { timeout: 10000 });
    await win.click('[data-view="calc"]');
    await win.evaluate((id) => M3D.calcCtl.open(id), jobId);
    await tab(win, 'vib');
    await win.locator('#calc-results .calc-modes tbody tr').first().waitFor({ timeout: 10000 });
    await win.locator('#calc-results button[title="Titreşim tablosunu rapora blok olarak ekle"]').click();
    await win.click('[data-view="calc"]');
    await win.evaluate((id) => M3D.calcCtl.open(id), jobId);
    await tab(win, 'vib');
    await win.locator('#calc-results .calc-spec-plot canvas').waitFor({ timeout: 10000 });
    await win.locator('#calc-results button[title="Spektrum görüntüsünü rapora ekle"]').click();
    await win.waitForFunction(() => /<img/.test(M3D.Report.getAll().map((r) => r.html).join('')), null, { timeout: 10000 });
    const html = await win.evaluate(() => M3D.Report.getAll().map((r) => r.html).join('\n'));
    assert.match(html, /Termokimya/);
    assert.match(html, /Gibbs/);
    assert.match(html, /Titreşim/);
    assert.match(html, /data:image\/png;base64/);
    assert.match(html, new RegExp(jobId));
    // Rapor düzenleyicisi Ekle › Veri blokları: açık hesap olmasa da son frekans hesabından
    await win.evaluate(() => M3D.calcCtl.results().clear());
    const blocks = await win.evaluate(async () => ({
      thermo: await M3D.calcCtl.reportFreqBlock('thermo'),
      modes: await M3D.calcCtl.reportFreqBlock('modes'),
      spectrum: await M3D.calcCtl.reportFreqBlock('spectrum'),
    }));
    assert.match(blocks.thermo, /Gibbs serbest enerjisi/);
    assert.match(blocks.modes, /66 mod/);
    assert.match(blocks.spectrum, /<img src="data:image\/png;base64,/);
    for (const b of Object.values(blocks)) assert.match(b, new RegExp(jobId));
  });

  it('Tepkime hesaplayıcısı: denklem, ΔE/ΔH/ΔG ve denkleşme denetimi', async () => {
    const { win } = ctx;
    await win.click('[data-view="calc"]');
    await win.evaluate((id) => M3D.calcCtl.open(id), jobId);
    await tab(win, 'thermo');
    await win.locator('#calc-results button', { hasText: /^Tepkime hesaplayıcı…$/ }).click();
    const dlg = win.locator('dialog.calc-rxn-dlg');
    await dlg.waitFor({ timeout: 10000 });
    await win.waitForFunction(() => /Denklem denkleşmiş/.test((document.querySelector('dialog.calc-rxn-dlg .calc-rxn-out') || {}).textContent || ''), null, { timeout: 10000 });
    const text = await dlg.innerText();
    assert.match(text, /C8H10N4O2\s+→\s+C8H10N4O2/);
    assert.match(text, /ΔG/);
    assert.match(text, /0,00 kcal\/mol/);
    // Katsayı 2 → denkleşmez
    await dlg.locator('.calc-rxn-side').nth(1).locator('input[aria-label="Katsayı"]').fill('2');
    await dlg.locator('.calc-rxn-side').nth(1).locator('input[aria-label="Katsayı"]').dispatchEvent('change');
    await win.waitForFunction(() => /denkleşmemiş/.test(document.querySelector('dialog.calc-rxn-dlg .calc-rxn-out').textContent), null, { timeout: 10000 });
    assert.match(await dlg.innerText(), /C \+8/);
    await dlg.locator('.calc-actions button', { hasText: /^Kapat$/ }).click();
    await win.waitForFunction(() => !document.querySelector('dialog.calc-rxn-dlg'));
  });

  it('Mol araçları: spektrum_goster ve tepkime_enerjisi', async () => {
    const { win } = ctx;
    const sp = await win.evaluate(() => M3D.assistTools.spektrum_goster({ tur: 'IR', id: '' }));
    assert.equal(sp.kimlik, jobId, JSON.stringify(sp));
    assert.ok(Array.isArray(sp.tepeler) && sp.tepeler.length > 0, JSON.stringify(sp));
    await win.waitForFunction(() => document.querySelector('#calc-results [role=tab][data-tab="vib"]').getAttribute('aria-selected') === 'true', null, { timeout: 10000 });
    const te = await win.evaluate((id) => M3D.assistTools.tepkime_enerjisi({ girenler: [id], urunler: [id] }), jobId);
    assert.ok(te && te.denklesmis === true, JSON.stringify(te));
    assert.match(te.dG || '', /kcal\/mol/);
    const bad = await win.evaluate(() => M3D.assistTools.tepkime_enerjisi({ girenler: ['c-yok'], urunler: [] }));
    assert.ok(bad.hata, JSON.stringify(bad));
  });

  it('başlangıç Hessian\'ı: hesaplama aralığı ve bitmiş frekans hesabından alma', async () => {
    const { win } = ctx;
    await win.evaluate(() => M3D.calcCtl.setModel({ jobType: 'opt' }));
    assert.ok(await win.locator('#calc-opt-hessian').isVisible());
    await win.selectOption('#calc-opt-hessian', 'each');
    await win.locator('#calc-opt-hessian-every').waitFor({ state: 'visible', timeout: 5000 });
    await win.selectOption('#calc-opt-hessian', 'previous');
    await win.locator('#calc-hess-from').waitFor({ state: 'visible', timeout: 5000 });
    assert.ok(await win.locator('#calc-run').isDisabled(), 'kaynak seçilmeden başlatılamaz');
    await win.selectOption('#calc-hess-from', jobId);
    await win.waitForFunction(() => !document.querySelector('#calc-run').disabled, null, { timeout: 5000 });
    const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
    await waitStatus(win, r.id, 'done');
    const job = await win.evaluate((i) => window.desktop.qm.get(i).then((x) => x.job), r.id);
    assert.equal(job.hessianFrom, jobId);
    assert.equal(job.steps[0].options.opt_hessian, 'previous');
    // İlk tahmin: aynı molekülün bitmiş HF/DFT hesabı yoksa seçici bunu söyler ve hesap başlatılamaz
    await win.evaluate(() => M3D.calcCtl.setModel({ optHessian: 'auto', method: 'hf', basis: 'sto-3g', guess: 'read' }));
    await win.locator('#calc-guess-from').waitFor({ state: 'attached', timeout: 5000 });
    assert.match(await win.locator('#calc-guess-from').textContent(), /bitmiş HF ya da DFT hesabı yok/);
    assert.ok(await win.locator('#calc-run').isDisabled());
    await win.evaluate((id) => { M3D.calcCtl.setModel({ guess: 'auto', method: 'gfn2', jobType: 'optfreq' }); return M3D.calcCtl.open(id); }, jobId);
  });

  it('İngilizce arayüzde Titreşimler ve Termokimya sekmeleri ile çözücü seçici çevrilir', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await waitForTitle(win, 'Caffeine');
    await idle(win);
    await win.click('[data-view="calc"]');
    await win.waitForFunction(() => M3D.calcCtl.jobs().length >= 1, null, { timeout: 15000 });
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'dft', xc: 'b3lyp', basis: 'def2-svp', jobType: 'optfreq', solvent: { model: 'smd', name: 'water' } }));
    await win.evaluate((id) => M3D.calcCtl.open(id), jobId);
    const titles = (await jobs(win)).map((j) => j.title).filter(Boolean);
    const leftovers = async () => {
      const text = await win.locator('#calc-pane').innerText();
      return text.split('\n').map((x) => x.trim()).filter((x) => /[çğıöşüÇĞİÖŞÜ]/.test(x) && !titles.some((t) => x.includes(t)));
    };
    await tab(win, 'summary');
    await win.locator('#calc-results .calc-summary tr[data-key="G"]').waitFor({ timeout: 10000 });
    assert.match(await win.locator('#calc-results').innerText(), /Gibbs|free energy/i);
    assert.deepEqual(await leftovers(), [], 'Özet');
    await tab(win, 'vib');
    await win.locator('#calc-results .calc-modes tbody tr').first().waitFor({ timeout: 10000 });
    const vt = await win.locator('#calc-results').innerText();
    assert.match(vt, /Vibrational modes/);
    assert.match(vt, /Spectrum/);
    assert.deepEqual(await leftovers(), [], 'Titreşimler');
    await tab(win, 'thermo');
    await win.locator('#calc-results .calc-thermo-tables tr[data-key="G"]').waitFor({ timeout: 10000 });
    assert.match(await win.locator('#calc-results').innerText(), /Gibbs free energy \(G\)/);
    assert.deepEqual(await leftovers(), [], 'Termokimya');
  });

  it('konsol hatası yok', () => {
    assert.deepEqual(ctx.errors.filter((e) => !/net::|ERR_INTERNET|Failed to load resource/.test(e)), []);
  });
});

describe('Hesap ekranı: sanal frekans', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '40', MOLVIEW_QM_FAKE_IMAG: '1' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 900 });
  });
  after(async () => ctx && ctx.app.close());

  it('sanal frekans kartı; "Moddan it ve yeniden iyileştir" itilmiş geometriyle yeni iş açar', async () => {
    const { win } = ctx;
    await win.click('[data-view="calc"]');
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'gfn2', jobType: 'optfreq', charge: 0, mult: 1, solvent: { model: 'none' } }));
    const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
    await waitStatus(win, r.id, 'done');
    await win.evaluate((id) => M3D.calcCtl.open(id), r.id);
    const sumRow = win.locator('#calc-results .calc-summary tr[data-key="imag"]');
    await sumRow.waitFor({ timeout: 15000 });
    assert.match(await sumRow.innerText(), /1/);
    // Özet'teki kart Titreşimler'e götürür
    await win.locator('#calc-results button', { hasText: /^Titreşimlere git$/ }).click();
    const card = win.locator('#calc-results .calc-imag');
    await card.waitFor({ timeout: 10000 });
    assert.match(await card.innerText(), /250/);
    assert.ok(await win.locator('#calc-results .calc-modes tr.imag').count() === 1, 'tabloda bir sanal satır');
    const before = await win.evaluate(async (id) => M3D.CalcResults.finalAtoms(await window.desktop.qm.get(id)), r.id);
    await card.locator('button', { hasText: /^Moddan it ve yeniden iyileştir$/ }).click();
    await win.waitForFunction((id) => M3D.calcCtl.jobs().some((j) => j.id !== id), r.id, { timeout: 15000 });
    const next = (await jobs(win)).find((j) => j.id !== r.id);
    assert.match(next.title, /mod 1 \(\+\)/);
    const rec = await win.evaluate((id) => window.desktop.qm.get(id), next.id);
    assert.equal(rec.job.steps[0].type, 'opt');
    assert.equal(rec.job.steps[1].type, 'freq');
    const moved = rec.job.molecule.atoms.map((a, i) => Math.hypot(a[1] - before[i][1], a[2] - before[i][2], a[3] - before[i][3]));
    const maxMove = Math.max(...moved);
    assert.ok(maxMove > 0.01 && maxMove <= 0.1 + 1e-4, `en büyük yer değiştirme 0,1 Å içinde (${maxMove})`);
    await waitStatus(win, next.id, 'done');
  });

  it('konsol hatası yok', () => {
    assert.deepEqual(ctx.errors.filter((e) => !/net::|ERR_INTERNET|Failed to load resource/.test(e)), []);
  });
});
