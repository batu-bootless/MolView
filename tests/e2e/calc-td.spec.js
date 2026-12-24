'use strict';
/*
 * Hesap ekranı › uyarılmış durumlar (uçtan uca), sahte motorla (tests/e2e/fake-qm.js):
 *  - kurulumda uyarılmış durum bölümü iş türüyle açılır; yönteme ve hedefe göre alanlar değişir; doğrulama
 *  - dikey uyarılmalar → Uyarılmış durumlar sekmesi: UV-Vis grafiği, durum tablosu, çizgiye tıklayınca seçim,
 *    NTO ve Δρ düğmeleri sahneye yüzey koyar; özet satırı
 *  - rotasyonel şiddetli sonuç → ECD seçeneği
 *  - S1 iyileştirmesi → emisyon kartı
 *  - İngilizce dilde yeni metinler çevrilir; konsol hatası yok
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { launch, waitForTitle, idle } = require('./harness');

const FAKE = path.join(__dirname, 'fake-qm.js');
const waitStatus = (win, id, status, timeout = 90000) =>
  win.waitForFunction(([i, s]) => M3D.calcCtl.jobs().some((j) => j.id === i && j.status === s), [id, status], { timeout });
const tab = (win, key) => win.click(`#calc-results [role=tab][data-tab="${key}"]`);
const DFT = { method: 'dft', xc: 'cam-b3lyp', basis: 'def2-svp', disp: 'none', solvent: { model: 'none' } };

async function run(win, model) {
  await win.evaluate((m) => M3D.calcCtl.setModel(m), model);
  const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
  assert.ok(r && r.id, JSON.stringify(r));
  await waitStatus(win, r.id, 'done');
  await win.evaluate((id) => M3D.calcCtl.open(id), r.id);
  return r.id;
}

describe('Hesap ekranı: uyarılmış durumlar', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '30', MOLVIEW_QM_FAKE_CHIRAL: '1' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 900 });
    await ctx.win.click('[data-view="calc"]');
    await ctx.win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
  });
  after(async () => ctx && ctx.app.close());

  it('kurulum: bölüm iş türüyle açılır; yöntem ve hedefe göre alanlar; doğrulama', async () => {
    const { win } = ctx;
    await win.evaluate((d) => M3D.calcCtl.setModel({ ...d, jobType: 'sp' }), DFT);
    assert.equal(await win.locator('.calc-td').isVisible(), false, 'tek noktada gizli');
    let v = await win.evaluate((d) => M3D.calcCtl.setModel({ ...d, jobType: 'td', tdKind: 'auto', tdStates: 10, tdTarget: 'vertical' }), DFT);
    assert.ok(await win.locator('.calc-td').isVisible(), 'uyarılmış durumlarda görünür');
    assert.equal(v.errors.length, 0, JSON.stringify(v.errors));
    assert.equal(await win.locator('.calc-td [aria-label="İyileştirilecek durum"]').isVisible(), false);
    await win.selectOption('.calc-td [aria-label="Hedef"]', 'opt');
    await win.locator('.calc-td [aria-label="İyileştirilecek durum"]').waitFor({ state: 'visible', timeout: 5000 });
    v = await win.evaluate(() => M3D.calcCtl.setModel({ tdKind: 'eom-ccsd', tdTarget: 'vertical' }));
    assert.ok(v.errors.some((e) => /Hartree–Fock referansı gerektirir/.test(e.msg)), JSON.stringify(v.errors));
    assert.equal(await win.locator('.calc-td [aria-label="Doğal geçiş orbitali (durum sayısı)"]').isVisible(), false, 'korelasyonlu yöntemde NTO yok');
    v = await win.evaluate(() => M3D.calcCtl.setModel({ tdKind: 'auto', tdStates: 0 }));
    assert.ok(v.errors.some((e) => /Durum sayısı 1–50 olmalı/.test(e.msg)), JSON.stringify(v.errors));
    const disabled = await win.locator('#calc-run').isDisabled();
    assert.ok(disabled, 'hatalıyken Başlat kapalı');
    v = await win.evaluate(() => M3D.calcCtl.setModel({ tdStates: 6 }));
    assert.equal(v.errors.length, 0, JSON.stringify(v.errors));
  });

  it('spin–yörünge eşleşmesi: seçenek, tablo, fosforesans ömrü, karışımlı düzeyler', async () => {
    const { win } = ctx;
    let v = await win.evaluate((d) => M3D.calcCtl.setModel({ ...d, jobType: 'td', tdKind: 'tddft', tdStates: 3, tdSoc: true, tdTarget: 'vertical', tdDensity: '', tdNto: 0 }), DFT);
    assert.ok(v.errors.some((e) => /TDA/.test(e.msg)), JSON.stringify(v.errors));
    assert.ok(await win.locator('.calc-td [data-key="tdSoc"]').isChecked());
    v = await win.evaluate(() => M3D.calcCtl.setModel({ tdKind: 'tda' }));
    assert.equal(v.errors.length, 0, JSON.stringify(v.errors));
    await run(win, { ...DFT, jobType: 'td', tdKind: 'tda', tdStates: 3, tdSoc: true, tdTarget: 'vertical', tdNto: 0 });
    await tab(win, 'td');
    const card = win.locator('#calc-results .calc-soc-card');
    await card.waitFor({ timeout: 10000 });
    const text = await card.innerText();
    assert.match(text, /Işımalı ömür \(ortalama\)\s+38,70 ms/);
    assert.match(text, /S0 – T1\s+60,00\s+42,43\s+0,00\s+42,43/);
    assert.equal(await card.locator('.calc-soc').first().locator('tbody tr').count(), 6, 'yalnız sıfırdan farklı tekli–üçlü çiftler');
    await card.locator('summary:has-text("karışımlı düzeyler")').click();
    assert.match(await card.innerText(), /T1\s%99,9, S1\s%0,1/);
    if (process.env.MOLVIEW_SHOTS) await card.screenshot({ path: path.join(process.env.MOLVIEW_SHOTS, 'soc.png') });
    await win.evaluate(() => M3D.calcCtl.setModel({ tdSoc: false }));
  });

  it('dikey uyarılmalar: UV-Vis, durum tablosu, seçim, NTO ve Δρ yüzeyleri, özet', async () => {
    const { win } = ctx;
    await run(win, { ...DFT, jobType: 'td', tdKind: 'tddft', tdStates: 6, tdSpin: 'singlet', tdTarget: 'vertical', tdNto: 2, tdDensity: '1' });
    const summary = await win.locator('#calc-results').innerText();
    assert.match(summary, /Uyarılmış durumlar: S1 3,90 eV; en şiddetli/);
    await win.click('#calc-results .calc-td-sum button:has-text("Spektruma git")');
    await win.locator('#calc-results .calc-td-plot canvas, #calc-results .calc-td-plot svg').first().waitFor({ timeout: 15000 });
    const rows = await win.locator('#calc-results .calc-td-table tbody tr').count();
    assert.equal(rows, 6);
    const text = await win.locator('#calc-results').innerText();
    assert.match(text, /UV-Vis spektrumu/);
    assert.match(text, /H → L/);
    assert.match(text, /TDDFT · R referans · tekli/);
    await win.click('#calc-results .calc-td-table tbody tr[data-state="S3"]');
    await win.waitForFunction(() => document.querySelector('#calc-results .calc-td-table tr.sel')?.dataset.state === 'S3');
    // NTO: iki yüzey (delik + parçacık)
    await win.click('#calc-results .calc-td-table tr[data-state="S1"] button:has-text("NTO")');
    await win.waitForFunction(() => M3D.calcCtl.scene().surfaces.length === 2, null, { timeout: 20000 });
    let s = await win.evaluate(() => M3D.calcCtl.scene());
    assert.ok(s.surfaces.some((x) => /nto-S1-hole/.test(x.key)) && s.surfaces.some((x) => /nto-S1-particle/.test(x.key)), JSON.stringify(s.surfaces.map((x) => x.key)));
    assert.match(await win.locator('#calc-results .calc-td-surf').innerText(), /S1: delik/);
    // Δρ
    await win.click('#calc-results .calc-td-table tr[data-state="S1"] button:has-text("Δρ")');
    await win.waitForFunction(() => M3D.calcCtl.scene().surfaces.length === 1 && /td-diff-S1/.test(M3D.calcCtl.scene().surfaces[0].key), null, { timeout: 20000 });
    await win.click('#calc-results .calc-td-surf button:has-text("Yüzeyi gizle")');
    await win.waitForFunction(() => M3D.calcCtl.scene().surfaces.length === 0, null, { timeout: 5000 });
    // eV ekseni
    await win.selectOption('#calc-results [aria-label="Yatay eksen"]', 'eV');
    assert.match(await win.locator('#calc-results').innerText(), /Enerji \(eV\)|UV-Vis/);
  });

  it('Mol: spektrum_goster UV-Vis geçişlerini döner ve sekmeyi açar', async () => {
    const { win } = ctx;
    await win.evaluate(() => M3D.calcCtl.results().setTab('summary'));
    const r = await win.evaluate(() => M3D.assistTools.spektrum_goster({ tur: 'UV-Vis', id: '' }));
    assert.equal(r.tur, 'UV-Vis', JSON.stringify(r));
    assert.ok(r.gecisler.length >= 1 && r.gecisler.every((g) => g.nm > 50 && g.eV > 0), JSON.stringify(r.gecisler));
    assert.match(r.gecisler.map((g) => g.gecis).join(' '), /H(−\d+)? → L/);
    assert.equal(await win.evaluate(() => M3D.calcCtl.results().getTab()), 'td');
  });

  it('ECD: rotasyonel şiddetli sonuçta seçenek ve hız/uzunluk ayarı', async () => {
    const { win } = ctx;
    await run(win, { ...DFT, jobType: 'td', tdKind: 'tddft', tdStates: 5, tdNto: 0, tdDensity: '', tdTarget: 'vertical' });
    await tab(win, 'td');
    await win.locator('#calc-results [aria-label="Spektrum türü"]').waitFor({ timeout: 15000 });
    await win.selectOption('#calc-results [aria-label="Spektrum türü"]', 'ecd');
    await win.locator('#calc-results [aria-label="Ayar"]').waitFor({ timeout: 5000 });
    const text = await win.locator('#calc-results').innerText();
    assert.match(text, /ECD spektrumu/);
    assert.match(text, /R hız/);
    await win.selectOption('#calc-results [aria-label="Ayar"]', 'length');
    await win.locator('#calc-results .calc-td-plot canvas, #calc-results .calc-td-plot svg').first().waitFor({ timeout: 5000 });
  });

  it('S1 iyileştirmesi: emisyon kartı', async () => {
    const { win } = ctx;
    await run(win, { ...DFT, jobType: 'td', tdKind: 'tda', tdStates: 3, tdTarget: 'opt', tdOptRoot: 1, tdNto: 1 });
    await tab(win, 'td');
    await win.locator('#calc-results .calc-card').first().waitFor({ timeout: 15000 });
    const card = await win.locator('#calc-results .calc-card').first().innerText();
    assert.match(card, /Uyarılmış durum iyileştirmesi/);
    assert.match(card, /Stokes kayması/);
    assert.match(card, /Dikey emisyon/);
  });

  it('İngilizce: kurulum bölümü ve sekme çevrilir', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await waitForTitle(win, 'Caffeine');
    await idle(win);
    await win.click('[data-view="calc"]');
    await win.waitForFunction(() => M3D.calcCtl && M3D.calcCtl.jobs().length >= 3, null, { timeout: 15000 });
    await win.evaluate((d) => M3D.calcCtl.setModel({ ...d, jobType: 'td', tdKind: 'auto', tdStates: 6, tdTarget: 'opt' }), DFT);
    const job = (await win.evaluate(() => M3D.calcCtl.jobs())).find((j) => j.status === 'done' && j.jobType === 'td');
    await win.evaluate((i) => M3D.calcCtl.open(i), job.id);
    await tab(win, 'td');
    await win.locator('#calc-results .calc-td-table').waitFor({ timeout: 15000 });
    const text = [await win.locator('.calc-td').innerText(), await win.locator('#calc-results').innerText()].join('\n');
    assert.match(text, /Excited states/);
    assert.match(text, /Number of states/);
    const titles = (await win.evaluate(() => M3D.calcCtl.jobs())).map((j) => j.title).filter(Boolean);
    const leftovers = text.split('\n').map((x) => x.trim()).filter((x) => /[çğıöşüÇĞİÖŞÜ]/.test(x) && !titles.some((t) => x.includes(t)));
    assert.deepEqual(leftovers, [], `çevrilmemiş metin: ${leftovers.join(' | ')}`);
  });

  it('İngilizce: spin–yörünge kartı ve seçeneği çevrilir', async () => {
    const { win } = ctx;
    const jobs = (await win.evaluate(() => M3D.calcCtl.jobs())).filter((j) => j.status === 'done' && j.jobType === 'td');
    for (const j of jobs) {
      await win.evaluate((i) => M3D.calcCtl.open(i), j.id);
      await tab(win, 'td');
      await win.locator('#calc-results .calc-td-table').waitFor({ timeout: 15000 });
      if (await win.locator('#calc-results .calc-soc-card').count()) break;
    }
    await win.evaluate(() => { for (const d of document.querySelectorAll('#calc-results .calc-soc-card details')) d.open = true; M3D.calcCtl.setModel({ tdSoc: true, tdTarget: 'vertical' }); });
    const text = [await win.locator('.calc-td').innerText(), await win.locator('#calc-results .calc-soc-card').innerText()].join('\n');
    assert.match(text, /Radiative lifetime/);
    assert.deepEqual(text.split('\n').filter((x) => /[çğıöşüÇĞİÖŞÜ]/.test(x)), []);
    await win.evaluate(() => M3D.calcCtl.setModel({ tdSoc: false }));
  });

  it('konsol hatası yok', () => {
    assert.deepEqual(ctx.errors.filter((e) => !/net::|ERR_INTERNET|Failed to load resource/.test(e)), []);
  });
});
