'use strict';
/*
 * Hesap ekranı › Konformer araması (uçtan uca), sahte motorla (tests/e2e/fake-qm.js):
 *  - kurulum: bölüm iş türüyle açılır; alanlar yönteme göre; kimya motoru başlangıçları işe eklenir
 *  - tablo, satır seçince 3B yapı değişir, çakıştırma katmanı, sahneye alma
 *  - sıcaklık ve ağırlık türü değişince paylar yeniden hesaplanır; topluluk ortalamalı IR, UV-Vis ve NMR
 *  - İngilizce dilde yeni metinler çevrilir; konsol hatası yok
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { launch, waitForTitle, idle } = require('./harness');

const FAKE = path.join(__dirname, 'fake-qm.js');
const BASE = { jobType: 'conformers', solvent: { model: 'none' }, charge: 0, mult: 1 };
const GFN2 = { ...BASE, method: 'gfn2' };
const DFT = { ...BASE, method: 'dft', xc: 'b3lyp', basis: 'def2-svp', disp: 'none' };
const ETHANOL = [['C', -1.1686, -0.4004, 0], ['C', 0, 0.5526, 0], ['O', 1.1936, -0.2215, 0], ['H', -2.109, 0.151, 0], ['H', -1.129, -1.0366, 0.8849],
  ['H', -1.129, -1.0366, -0.8849], ['H', -0.0459, 1.201, 0.8844], ['H', -0.0459, 1.201, -0.8844], ['H', 1.9287, 0.3957, 0]];

const text = (win) => win.locator('#calc-results').innerText();
const setModel = (win, m) => win.evaluate((x) => M3D.calcCtl.setModel(x), m);
async function run(win, model) {
  const v = await setModel(win, model);
  assert.deepEqual(v.errors, []);
  const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
  assert.ok(r && r.id, JSON.stringify(r));
  await win.waitForFunction((i) => M3D.calcCtl.jobs().some((j) => j.id === i && j.status === 'done'), r.id, { timeout: 90000 });
  await win.evaluate((id) => M3D.calcCtl.open(id), r.id);
  return r.id;
}
const share = (win, row) => win.locator(`.calc-conf-table tbody tr:nth-child(${row}) .calc-conf-bar + span`).innerText();

describe('Hesap ekranı: konformer araması', { timeout: 300000 }, () => {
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

  it('kurulum: alanlar yönteme göre açılır; doğrulama', async () => {
    const { win } = ctx;
    await setModel(win, { ...GFN2, jobType: 'sp' });
    assert.equal(await win.locator('.calc-conf:visible').count(), 0);
    assert.deepEqual((await setModel(win, GFN2)).errors, []);
    assert.ok(await win.locator('.calc-conf').isVisible());
    assert.match(await win.locator('.calc-conf').innerText(), /Yaklaşık 1 dönebilir bağ\. Yapılar önce kuvvet alanıyla elenir/);
    assert.equal(await win.locator('[data-key="cfRefine"]').isVisible(), false, 'GFN2 düzeyinde ayrı inceltme yok');
    assert.equal(await win.locator('[data-key="cfNmr"]').isVisible(), false);
    await setModel(win, DFT);
    assert.ok(await win.locator('[data-key="cfRefine"]').isVisible());
    await win.locator('[data-key="cfUv"]').check();
    assert.ok(await win.locator('[data-key="cfStates"]').isVisible());
    await win.selectOption('[data-key="cfWeights"]', 'G');
    assert.ok(await win.locator('[data-key="cfFreq"]').isDisabled(), 'G ağırlığı frekansı zorunlu kılar');
    assert.ok(await win.locator('[data-key="cfFreq"]').isChecked());
    await win.fill('[data-key="cfWindow"]', '0');
    await win.press('[data-key="cfWindow"]', 'Tab');
    await win.waitForFunction(() => /Enerji penceresi 0,1–100/.test(document.querySelector('.calc-msgs').textContent));
    assert.ok(await win.locator('#calc-run').isDisabled());
  });

  it('GFN2 araması: başlangıçlar, özet, tablo, satır seçimi', async () => {
    const { win } = ctx;
    const id = await run(win, { ...GFN2, cfWindow: 6, cfUv: false, cfWeights: 'E' });
    const seeds = await win.evaluate(async (i) => ((await window.desktop.qm.get(i)).job.steps[0].options.seeds || []).length, id);
    assert.ok(seeds >= 1, `kimya motorundan başlangıç: ${seeds}`);
    const again = await win.evaluate(() => M3D.calcCtl.submit());
    assert.equal(again.duplicate, id, 'aynı arama tanınır');
    assert.match(await text(win), /Konformerler: 3 konformer \(\d+ başlangıçtan\); en kararlının payı % 5\d, ikincisi 0,60 kcal\/mol yukarıda/);
    await win.click('#calc-results button:has-text("Konformerlere git")');
    const rows = await win.locator('.calc-conf-table tbody tr').allInnerTexts();
    assert.equal(rows.length, 3, JSON.stringify(rows));
    assert.match(rows[0], /^1\s+0,00\s+1\s+5\d,\d\s+0,00\s+180/);
    assert.match(rows[1], /^2\s+0,60\s+2\s+4\d,\d\s+0,70\s+120/);
    assert.equal(await win.locator('.calc-pl-label').innerText(), 'Kare 1/3');
    await win.click('[data-conf-row="2"]');
    await win.waitForFunction(() => document.querySelector('.calc-pl-label').textContent === 'Kare 3/3' && document.querySelector('[data-conf-row="2"]').classList.contains('sel'));
    assert.match(await win.locator('.calc-pl-caption').innerText(), /Konformer 3 · ΔE = 1,90 kcal\/mol/);
    // Enerji grafiği: seçim tabloyla ortak, ok tuşlarıyla gezilir
    const picked = (i) => win.waitForFunction((k) => document.querySelector(`[data-conf-row="${k}"]`).classList.contains('sel') && document.activeElement.closest('.calc-conf-energy'), i, { timeout: 5000 });
    await win.locator('.calc-conf-energy canvas').focus();
    await win.keyboard.press('ArrowLeft');
    await picked(1);
    await win.keyboard.press('Home');
    await picked(0);
    await win.keyboard.press('End');
    await picked(2);
    await win.locator('.calc-conf-tab details summary').click();
    assert.match(await win.locator('.calc-conf-stages').innerText(), /Kuvvet alanı ön elemesi\s+GFN-FF\s+\d+\s+5\s+\d+ yinelenen/);
  });

  it('çakıştırma katmanı ve sahneye alma', async () => {
    const { win } = ctx;
    await win.locator('[data-conf="overlay"]').check();
    // Etanolde çizilen bağlar: C–C, C–O, O–H; üç konformer → 9 çubuk
    await win.waitForFunction(() => M3D.calcCtl.scene().extra === 9, null, { timeout: 10000 });
    await win.locator('[data-conf-row="2"] input[type=checkbox]').uncheck();
    await win.waitForFunction(() => M3D.calcCtl.scene().extra === 6, null, { timeout: 10000 });
    await win.locator('[data-conf="overlay"]').uncheck();
    await win.waitForFunction(() => M3D.calcCtl.scene().extra === 0, null, { timeout: 10000 });
    await win.click('[data-conf-row="1"] button:has-text("Sahneye al")');
    await win.waitForFunction(() => /konformer 2/.test(document.querySelector('#mol-title, .mol-title, h1')?.textContent || document.body.textContent), null, { timeout: 15000 });
    await win.click('[data-view="calc"]');
  });

  it('konformerler yan yana: birlikte dönen bölmeler, dihedral karşılaştırması', async () => {
    const { win } = ctx;
    await win.locator('.calc-conf-tab button', { hasText: 'Yan yana göster' }).click();
    await win.waitForFunction(() => { const a = M3D.MultiView.active; return a && a.state().shown.length === 3; }, null, { timeout: 20000 });
    const s = await win.evaluate(() => M3D.MultiView.active.state());
    assert.equal(s.shown[0].rmsd, null);
    // Sahte motorda konformerler yalnız hidroksil hidrojeninde ayrılır: ağır atomlar üst üste
    assert.ok(s.shown.slice(1).every((x) => Number.isFinite(x.rmsd) && x.rmsd < 0.01), JSON.stringify(s.shown.map((x) => x.rmsd)));
    // Aynı H–O–C–C dihedrali her bölmede ayrı ölçülür
    const model = await win.evaluate(() => M3D.MultiView.active.cells()[0].selectedAtoms({}).map((a) => a.elem));
    assert.equal(model.length, 9);
    await win.evaluate(() => { const a = M3D.MultiView.active; const at = a.cells()[0].selectedAtoms({}); const O = at.findIndex((x) => x.elem === 'O'); const bonded = (i, el) => at.findIndex((x, j) => j !== i && x.elem === el && Math.hypot(x.x - at[i].x, x.y - at[i].y, x.z - at[i].z) < 1.65); const H = bonded(O, 'H'); const C1 = bonded(O, 'C'); const C2 = at.findIndex((x, j) => j !== C1 && x.elem === 'C'); for (const i of [H, O, C1, C2]) a.pick(i); });
    const deg = await win.$$eval('.mv-cap .mv-meas', (x) => x.map((e) => Math.abs(parseFloat(/([-−]?\d+,\d)°/.exec(e.textContent)[1].replace('−', '-').replace(',', '.')))));
    assert.equal(deg.length, 3);
    assert.equal(new Set(deg.map((d) => Math.round(d / 10))).size >= 2, true, String(deg));
    await win.locator('.mv-dialog button', { hasText: 'Kapat' }).click();
    await win.waitForSelector('.mv-dialog', { state: 'detached' });
  });

  it('sıcaklık ve ağırlık türü payları değiştirir; topluluk IR, UV-Vis ve NMR', async () => {
    const { win } = ctx;
    await run(win, { ...DFT, cfUv: true, cfNmr: true, cfNmrJ: true, cfIr: true, cfRaman: true, cfWeights: 'G' });
    await win.click('#calc-results [role=tab][data-tab="conf"]');
    const rows = await win.locator('.calc-conf-table tbody tr').allInnerTexts();
    assert.match(rows[0], /^1\s+0,60\s+0,00\s+2\s+/, 'G sıralaması gauş biçimini başa alır');
    const g0 = await share(win, 1);
    await win.selectOption('[data-conf="basis"]', 'E');
    await win.waitForFunction((v) => document.querySelector('.calc-conf-table tbody tr .calc-conf-bar + span').textContent !== v, g0);
    const e0 = await share(win, 1);
    await win.selectOption('[data-conf="basis"]', 'G');
    await win.fill('[data-conf="T"]', '500');
    await win.press('[data-conf="T"]', 'Tab');
    await win.waitForFunction(() => /bu sıcaklıkta ağırlıklar elektronik enerjiden alındı/.test(document.querySelector('#calc-results').textContent));
    assert.notEqual(await share(win, 1), e0);
    await win.locator('.calc-conf-plot canvas, .calc-conf-plot svg').first().waitFor({ timeout: 15000 });
    assert.match(await text(win), /Ortalama bütün konformerlerle \(3\) alındı/);
    await win.locator('[data-conf="each"]').check();
    for (const kind of ['raman', 'uv']) {
      await win.selectOption('[data-conf="kind"]', kind);
      await win.waitForFunction((k) => document.querySelector('.calc-conf-plot canvas')?.getAttribute('aria-label')?.includes(k) || document.querySelector('.calc-conf-plot')?.innerHTML.includes(k), kind === 'uv' ? 'UV-Vis' : 'Raman');
    }
    assert.match(await text(win), /Akiral molekül: ayna eşi/);
    assert.equal(await win.locator('[data-conf="kind"] option[value="ecd"]').count(), 0);
    await win.selectOption('[data-conf="kind"]', 'nmr');
    await win.locator('.calc-conf-nmr .calc-nmr-plot canvas, .calc-conf-nmr .calc-nmr-plot svg').first().waitFor({ timeout: 15000 });
    assert.equal(await win.locator('.calc-conf-nmr .calc-nmr-sig tbody tr').count(), 3);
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
    const grab = async () => {
      out.push(await text(win));
      out.push(...await win.evaluate(() => [...document.querySelectorAll('#calc-results [title], #calc-results [aria-label], .calc-conf [title], .calc-conf [aria-label]')].flatMap((e) => [e.getAttribute('title') || '', e.getAttribute('aria-label') || ''])));
    };
    await win.evaluate((atoms) => M3D.calcCtl.setMolecule({ atoms, title: 'Etanol' }, { charge: 0, mult: 1 }), ETHANOL);
    for (const [m, dft] of [[GFN2, false], [{ ...DFT, cfUv: true, cfNmr: true, cfWeights: 'G' }, true]]) {
      await setModel(win, m);
      out.push(await win.locator('.calc-conf').innerText(), await win.locator('.calc-msgs').innerText());
      await win.evaluate((i) => M3D.calcCtl.open(i), jobs.find((j) => /B3LYP/.test(j.label) === dft && j.jobType === 'conformers').id);
      await win.click('#calc-results [role=tab][data-tab="summary"]');
      await grab();
      await win.click('#calc-results [role=tab][data-tab="conf"]');
      await win.locator('.calc-conf-table').waitFor({ timeout: 15000 });
      await win.locator('.calc-conf-tab details summary').first().click();
      if (dft) {
        await win.fill('[data-conf="T"]', '400');
        await win.press('[data-conf="T"]', 'Tab');
        await win.locator('.calc-conf-stages').waitFor({ timeout: 5000 }); // yeniden çizimde açık kalır
        for (const k of ['ir', 'raman', 'uv', 'nmr']) { await win.selectOption('[data-conf="kind"]', k); await win.waitForTimeout(200); await grab(); }
      }
      await win.locator('[data-conf="overlay"]').check();
      await win.waitForTimeout(300);
      await grab();
      out.push(await win.locator('.calc-pl-caption').innerText());
    }
    const all = out.join('\n');
    for (const re of [/Conformers: 3 conformers \(from \d+ starts\)/, /Force-field pre-screening/, /Conformational entropy/, /Ensemble-averaged spectrum/, /About 1 rotatable bond/]) assert.match(all, re);
    const left = [...new Set(all.split('\n').map((x) => x.trim()).filter((x) => /[çğıöşüÇĞİÖŞÜ]/.test(x.replace(/Pyykkö/g, '')) && !titles.some((t) => x.includes(t))))];
    assert.deepEqual(left, [], `çevrilmemiş metin: ${left.join(' | ')}`);
  });

  it('konsol hatası yok', () => {
    assert.deepEqual(ctx.errors.filter((e) => !/net::|ERR_INTERNET|Failed to load resource/.test(e)), []);
  });
});
