'use strict';
/*
 * Hesap ekranı › Yüksek doğruluklu yöntemler (uçtan uca), sahte motorla (tests/e2e/fake-qm.js; sonuç örnekleri gerçek
 * motordan):
 *  - korelasyonlu yöntem: donmuş çekirdek, temel set karşılaştırma ve kendi temel seti; sonuç sekmesi
 *  - Orbitaller sekmesinden aktif uzay seçimi → CASSCF kurulumu, başlangıç orbitallerinin kopyalanması, durum tablosu
 *  - BSSE: parçalar, sonuç tablosu; bileşik enerji: termokimya; iyonlaşma: fotoelektron; kırık simetri: J
 *  - İngilizce dilde yeni metinler çevrilir; konsol hatası yok
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { launch, waitForTitle, idle } = require('./harness');

const FAKE = path.join(__dirname, 'fake-qm.js');
const FX = require('../fixtures/qm/corr-results.json');
const BASE = { solvent: { model: 'none' }, charge: 0, mult: 1, disp: 'none' };
const WATER = [['O', 0, 0, 0.1173], ['H', 0, 0.7572, -0.4692], ['H', 0, -0.7572, -0.4692]];

const text = (win) => win.locator('#calc-results').innerText();
const setModel = (win, m) => win.evaluate((x) => M3D.calcCtl.setModel(x), m);
const setMol = (win, atoms, title) => win.evaluate(([a, t]) => M3D.calcCtl.setMolecule({ atoms: a, title: t }, { charge: 0, mult: 1 }), [atoms, title]);
const tab = (win, name) => win.locator('#calc-results [role="tab"]', { hasText: name }).first().click();
async function run(win, model) {
  if (model) assert.deepEqual((await setModel(win, model)).errors, []);
  const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
  assert.ok(r && r.id, JSON.stringify(r));
  await win.waitForFunction((i) => M3D.calcCtl.jobs().some((j) => j.id === i && /^(done|error|cancelled|interrupted)$/.test(j.status)), r.id, { timeout: 60000 });
  const st = await win.evaluate((i) => M3D.calcCtl.jobs().find((j) => j.id === i), r.id);
  assert.equal(st.status, 'done', JSON.stringify(st.error));
  await win.evaluate((id) => M3D.calcCtl.open(id), r.id);
  return r.id;
}

describe('Hesap ekranı: yüksek doğruluklu yöntemler', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '15' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 900 });
    await ctx.win.click('[data-view="calc"]');
    await ctx.win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
    await setMol(ctx.win, WATER, 'Su');
  });
  after(async () => ctx && ctx.app.close());

  it('CCSD(T): alanlar, temel set karşılaştırma, kendi temel seti, sonuç', async () => {
    const { win } = ctx;
    await setModel(win, { ...BASE, jobType: 'sp', method: 'gfn2' });
    assert.equal(await win.locator('[data-key="corrFc"]:visible').count(), 0);
    assert.deepEqual((await setModel(win, { ...BASE, jobType: 'sp', method: 'ccsd(t)', basis: 'cc-pvdz' })).errors, []);
    assert.ok(await win.locator('[data-key="corrFc"]').isVisible());
    assert.equal(await win.locator('[data-key="corrFcN"]').isVisible(), false);
    await win.selectOption('[data-key="corrFc"]', 'custom');
    assert.ok(await win.locator('[data-key="corrFcN"]').isVisible());
    await win.selectOption('[data-key="corrFc"]', 'auto');
    // Karşılaştırma penceresi: süzme ve seçme
    await win.click('.calc-basis-tools button:has-text("Setleri karşılaştır")');
    const dlg = win.locator('dialog[open], [role="dialog"]:visible').last();
    await dlg.locator('input[type="search"], input[type="text"]').first().fill('aug-cc-pvtz');
    const row = dlg.locator('.calc-basis-table tbody tr', { hasText: 'aug-cc-pVTZ' }).first();
    assert.match(await row.innerText(), /\b92\b/, 'suda 92 fonksiyon');
    await row.locator('button').first().click();
    assert.equal(await win.evaluate(() => M3D.calcCtl.getModel().basis), 'aug-cc-pvtz');
    await setModel(win, { basis: 'cc-pvdz' });
    // Kendi temel seti: hatalı metin kaydedilemez, doğru metin yöntemi etiketler
    await win.click('.calc-basis-tools button:has-text("Kendi temel setim")');
    await win.fill('.calc-basis-dlg .calc-basis-text', 'O S\nbozuk');
    assert.ok(await win.locator('button:has-text("Kullan"):visible').last().isDisabled());
    await win.fill('.calc-basis-dlg .calc-basis-text', 'BASIS "ao basis" SPHERICAL PRINT\nO    S\n  130.70932 0.15432897\n  23.808861 0.53532814\n  6.4436083 0.44463454\nO  SP\n  5.0331513 -0.09996723 0.15591627\n  1.1695961 0.39951283 0.60768372\n  0.3803890 0.70011547 0.39195739\nEND');
    assert.match(await win.locator('.calc-basis-prev').innerText(), /O\s+2s 1p\s+5/);
    await win.locator('button:has-text("Kullan"):visible').last().click();
    assert.match(await win.locator('.calc-basis-tools').innerText(), /Kendi temel setiniz: O/);
    await setModel(win, { basisText: '' });
    await run(win);
    assert.match(await text(win), /CCSD\(T\) · korelasyon −0,214269 Eₕ · T1 = 0,0059/);
    await win.click('#calc-results button:has-text("Ayrıntılara git")');
    const t = await text(win);
    assert.match(t, /Üçlü uyarılma katkısı \(T\)\s+−0,00303649 Eₕ/);
    assert.match(t, /tek belirleyicili başlangıç bu molekül için uygun görünüyor/);
  });

  it('aktif uzay: HF orbitallerinden seçim → CASSCF; başlangıç orbitalleri kopyalanır; durum tablosu', async () => {
    const { win } = ctx;
    await setMol(win, FX.casscf.atoms, 'Eten');
    const hf = await run(win, { ...BASE, jobType: 'sp', method: 'hf', basis: 'cc-pvdz' });
    await tab(win, 'Orbitaller');
    assert.match(await win.locator('.calc-cas-pick').innerText(), /orbitalleri işaretleyin/);
    await win.check('[data-active="8"]');
    await win.check('[data-active="9"]');
    assert.match(await win.locator('.calc-cas-pick').innerText(), /Aktif uzay: 2 orbital, 2 elektron/);
    await win.click('.calc-cas-pick button:has-text("CASSCF kur")');
    const m = await win.evaluate(() => M3D.calcCtl.getModel());
    assert.deepEqual([m.jobType, m.casSelect, m.casNel, m.casStart.id, m.basis], ['casscf', 'list', 2, hf, 'cc-pvdz']);
    assert.match(m.casOrbs, /^8(-|, )9$/);
    assert.ok(await win.locator('.calc-cas').isVisible());
    assert.match(await win.locator('.calc-cas').innerText(), /Aktif uzay \(2,2\) · 4 determinant/);
    assert.match(await win.locator('.calc-cas-start').innerText(), /Başlangıç orbitalleri/);
    // Bu uzayda en çok üç tekli durum var
    await win.fill('[data-key="casStates"]', '4');
    await win.press('[data-key="casStates"]', 'Tab');
    await win.waitForFunction(() => /en çok 3 durum var/.test(document.querySelector('.calc-msgs').textContent));
    await win.fill('[data-key="casStates"]', '3');
    await win.press('[data-key="casStates"]', 'Tab');
    const id = await run(win);
    const rec = await win.evaluate((i) => window.desktop.qm.get(i), id);
    assert.equal(rec.job.startFrom, hf);
    assert.deepEqual(rec.job.steps[0].options.orbitals, [8, 9]);
    assert.ok(rec.files.includes('start.h5'), 'dalga işlevi yeni işin klasöründe');
    await tab(win, 'Aktif uzay');
    const rows = await win.locator('.calc-cas-table tbody tr').allInnerTexts();
    assert.equal(rows.length, 3);
    assert.match(rows[0], /^Taban\s+−78,05490190/);
    assert.match(rows[1], /8,408\s+147,5\s+0,4835/);
    assert.equal(await win.locator('.calc-occ-svg svg rect').count(), 2);
    // Doğal orbital yüzeyi numarayla
    await win.click('.calc-cas-orbs button >> nth=0');
    await win.waitForFunction(() => /Orbitaller|Yüzeyler/.test((document.querySelector('#calc-results [role="tab"][aria-selected="true"]') || {}).textContent || ''));
  });

  it('BSSE: tek parçada uyarı; dimerde parçalar ve sonuç', async () => {
    const { win } = ctx;
    await setMol(win, WATER, 'Su');
    let v = await setModel(win, { ...BASE, jobType: 'bsse', method: 'ri-mp2', basis: 'cc-pvdz' });
    assert.match(v.errors.map((e) => e.msg).join(), /tek parça görünüyor/);
    await setMol(win, FX.bsse.atoms, 'Su dimeri');
    v = await setModel(win, { jobType: 'bsse', method: 'ri-mp2', basis: 'cc-pvdz' });
    assert.deepEqual(v.errors, []);
    await win.click('.calc-frag-box button:has-text("Kendiliğinden bul")');
    assert.equal(await win.locator('.calc-frag-row').count(), 2);
    assert.equal(await win.locator('.calc-frag-row input[type="text"]').first().inputValue(), '1-3');
    await run(win);
    assert.match(await text(win), /ΔE\(düzeltilmiş\) −3,93 kcal\/mol · BSSE 3,46 kcal\/mol/);
    await tab(win, 'Etkileşim');
    assert.match(await win.locator('[data-key="dE_cp"]').innerText(), /−3,93 kcal\/mol/);
    const rows = await win.locator('.calc-bsse-table tbody tr').allInnerTexts();
    assert.equal(rows.length, 2);
    assert.match(rows[0], /^H2O\s+1-3\s+0 · 1/);
    assert.match(await text(win), /BSSE, etkileşim enerjisinin dörtte birinden büyük/);
  });

  it('bileşik enerji, iyonlaşma ve kırık simetri sonuçları', async () => {
    const { win } = ctx;
    await setMol(win, WATER, 'Su');
    await run(win, { ...BASE, jobType: 'composite', method: 'dft', xc: 'b3lyp', basis: 'def2-svp', cbsScheme: 'dt' });
    await tab(win, 'Bileşik enerji');
    assert.match(await win.locator('[data-key="dHf"]').innerText(), /−55,6 kcal\/mol/);
    assert.equal(await win.locator('.calc-cbs-table tbody tr').count(), 3);
    await tab(win, 'Termokimya');
    assert.match(await text(win), /298,15/);

    await run(win, { ...BASE, jobType: 'ipea', method: 'ccsd', basis: '6-31g', ipN: 3, eaN: 1 });
    await tab(win, 'İyonlaşma');
    assert.equal(await win.locator('.calc-ipea-table').first().locator('tbody tr').count(), 3);
    assert.match(await text(win), /ΔSCF \(HF\): 10,978 eV/);
    assert.ok(await win.locator('#calc-results [aria-label="Fotoelektron spektrumu"]').count());

    await setMol(win, FX.bs.atoms, 'Uzatılmış H2');
    await run(win, { ...BASE, jobType: 'bs', method: 'dft', xc: 'b3lyp', basis: 'def2-svp', bsStart: 'flip', bsFlip: '2' });
    await tab(win, 'Kırık simetri');
    assert.match(await win.locator('[data-key="J"]').innerText(), /J = −4[.\s]?572,2 cm⁻¹\s*antiferromanyetik/);
  });

  it('İngilizce: yeni bölümler ve sonuçlar çevrilir', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await idle(win);
    await win.click('[data-view="calc"]');
    await win.waitForFunction(() => M3D.calcCtl && M3D.calcCtl.jobs().length >= 7, null, { timeout: 15000 });
    const jobs = await win.evaluate(() => M3D.calcCtl.jobs());
    const titles = [...jobs.map((j) => j.title).filter(Boolean), 'Su', 'Eten'];
    const out = [];
    const grab = async (sel) => out.push(...await win.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null).flatMap((r) => [r.innerText, ...[r, ...r.querySelectorAll('[title], [aria-label], [placeholder]')].flatMap((e) => ['title', 'aria-label', 'placeholder'].map((a) => e.getAttribute(a) || ''))]).flatMap((x) => x.split('\n')), sel));
    const setups = [
      [FX.casscf.atoms, { jobType: 'casscf', method: 'hf', basis: 'cc-pvdz', casSelect: 'window', casNel: 4, casNcas: 4, casStates: 2, casStart: null }],
      [FX.casscf.atoms, { jobType: 'casscf', method: 'hf', basis: 'cc-pvdz', casSelect: 'avas', casAvas: 'Fe 3d' }],
      [WATER, { jobType: 'ipea', method: 'ccsd', basis: '6-31g', ipN: 3, eaN: 1 }],
      [WATER, { jobType: 'sp', method: 'ccsd(t)', basis: 'cc-pvdz', corrFc: 'custom', rel: 'none' }],
      [WATER, { jobType: 'composite', method: 'dft', xc: 'b3lyp', basis: 'def2-svp', cbsScheme: 'mp2-d' }],
      [FX.bsse.atoms, { jobType: 'bsse', method: 'ri-mp2', basis: 'cc-pvdz', frags: [{ atoms: '1-3', charge: 0, mult: 1 }, { atoms: '3-6', charge: 0, mult: 1 }] }],
      [FX.bs.atoms, { jobType: 'bs', method: 'dft', xc: 'b3lyp', basis: 'def2-svp', bsStart: 'flip', bsFlip: '' }],
      [FX.bs.atoms, { jobType: 'bs', method: 'dft', xc: 'b3lyp', basis: 'def2-svp', bsStart: 'fragments', frags: [{ atoms: '1', charge: 0, mult: 2 }, { atoms: '2', charge: 0, mult: 2, flip: true }] }],
    ];
    for (const [atoms, m] of setups) {
      await setMol(win, atoms, 'Test');
      await setModel(win, { ...BASE, ...m });
      await win.waitForTimeout(60);
      await grab('.calc-sub, .calc-corr-fc, .calc-basis-tools, .calc-msgs');
    }
    for (const b of ['Compare sets', 'My own basis set']) {
      await setModel(win, { ...BASE, jobType: 'sp', method: 'hf', basis: 'cc-pvdz' });
      await win.click(`.calc-basis-tools button:has-text("${b}")`);
      await win.waitForTimeout(100);
      await grab('.calc-basis-dlg');
      await win.keyboard.press('Escape');
    }
    const seen = new Set();
    for (const j of jobs) {
      const kind = /CCSD\(T\)/.test(j.label) && j.jobType === 'sp' ? 'corr' : j.jobType;
      if (seen.has(kind)) continue;
      seen.add(kind);
      await win.evaluate((id) => M3D.calcCtl.open(id), j.id);
      await win.click('#calc-results [role=tab][data-tab="summary"]');
      await grab('#calc-results');
      const el = win.locator('#calc-results [role=tab][data-tab="corr"]:visible');
      if (await el.count()) { await el.click(); await win.waitForTimeout(80); await grab('#calc-results'); }
      const orb = win.locator('#calc-results [role=tab][data-tab="orb"]:visible');
      if (await orb.count()) { await orb.click(); await win.waitForTimeout(80); await grab('#calc-results'); }
    }
    assert.ok(seen.size >= 7, [...seen].join());
    const all = out.join('\n');
    for (const re of [/First ionization energy \(vertical\)/, /Leading configurations/, /Counterpoise method/, /Standard enthalpy of formation/, /atom 3 is in more than one fragment/, /Broken-symmetry energy/]) assert.match(all, re);
    const left = [...new Set(all.split('\n').map((x) => x.trim()).filter((x) => /[çğıöşüÇĞİÖŞÜ]/.test(x) && !titles.some((q) => x === q || x.includes(` ${q}`) || x.startsWith(`${q} `))))];
    assert.deepEqual(left, [], `çevrilmemiş metin: ${left.join(' | ')}`);
  });

  it('konsol hatası yok', () => {
    assert.deepEqual(ctx.errors.filter((e) => !/net::|ERR_INTERNET|Failed to load resource/.test(e)), []);
  });
});
