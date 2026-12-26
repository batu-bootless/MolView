'use strict';
/*
 * Hesap ekranı › elektronik yapı sekmeleri (uçtan uca), sahte motorla (tests/e2e/fake-qm.js):
 *  - HF tek nokta, ek özelliklerle (Hirshfeld, CM5, MK, Wiberg, IBO, hacim, kavramsal DFT) → Orbitaller, Yüzeyler,
 *    Yükler ve bağlar, Elektrik sekmeleri görünür
 *  - Orbitaller: düzeye tıklayınca küp işi çalışır, orbital yüzeyi sahnede çizilir; eş-değer değişince sahne güncellenir
 *  - Yüzeyler: yoğunluk + ESP haritası üretilir, renk çubuğu görünür; küp aritmetiği yeni hacim verisi ekler; 2B kontur çizilir
 *  - Yükler ve bağlar: şemalar, toplam satırı, sahnede etiket ve renk; rapora yük tablosu
 *  - Elektrik: çok kutuplar, hacim, kavramsal DFT; sahnede dipol oku
 *  - Su dimerinde hidrojen bağı tablosu ve sahnede gösterim
 *  - Kutuplanabilirlik ve kararlılık iş türleri; kararsız referansta R→U geçişi (MOLVIEW_QM_FAKE_UNSTABLE)
 *  - İngilizce arayüzde yeni sekmeler çevrilir
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { launch, waitForTitle, idle } = require('./harness');

const FAKE = path.join(__dirname, 'fake-qm.js');
const waitStatus = (win, id, status, timeout = 90000) =>
  win.waitForFunction(([i, s]) => M3D.calcCtl.jobs().some((j) => j.id === i && j.status === s), [id, status], { timeout });
const tab = (win, key) => win.click(`#calc-results [role=tab][data-tab="${key}"]`);
const tabs = (win) => win.evaluate(() => [...document.querySelectorAll('#calc-results [role=tab]')].map((t) => t.dataset.tab));
const scene = (win) => win.evaluate(() => M3D.calcCtl.scene());
const DIMER = [
  ['O', -1.551007, -0.114520, 0.0], ['H', -1.934259, 0.762503, 0.0], ['H', -0.599677, 0.040712, 0.0],
  ['O', 1.350625, 0.111469, 0.0], ['H', 1.680398, -0.373741, -0.758561], ['H', 1.680398, -0.373741, 0.758561],
];
const PROPS = ['hirshfeld', 'cm5', 'mk', 'mayer', 'wiberg', 'ibo', 'multipoles', 'orbital_character', 'volume', 'cdft', 'qtaim'];

async function runJob(win, model) {
  await win.evaluate((m) => M3D.calcCtl.setModel(m), model);
  const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
  assert.ok(r && r.id, JSON.stringify(r));
  await waitStatus(win, r.id, 'done');
  await win.evaluate((id) => M3D.calcCtl.open(id), r.id);
  await win.evaluate(() => M3D.calcCtl.results().setTab('summary'));
  await win.locator('#calc-results .calc-summary').waitFor({ timeout: 15000 });
  return r.id;
}

describe('Hesap ekranı: orbitaller, yüzeyler, yükler ve elektrik', { timeout: 400000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '40' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 900 });
    await ctx.win.click('[data-view="calc"]');
    await ctx.win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
  });
  after(async () => ctx && ctx.app.close());

  it('Özellikler kutusu ab initio yöntemde görünür; HF işi biter ve yeni sekmeler gelir', async () => {
    const { win } = ctx;
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'gfn2', jobType: 'sp' }));
    assert.ok(!(await win.locator('#calc-props').isVisible()), 'yarı-ampirikte özellik kutusu gizli');
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'hf', basis: 'sto-3g' }));
    assert.ok(await win.locator('#calc-props').isVisible(), 'HF\'de özellik kutusu görünür');
    await win.locator('#calc-props > summary').click();
    await win.locator('[data-prop="hirshfeld"]').check();
    assert.ok((await win.evaluate(() => M3D.calcCtl.getModel().props)).includes('hirshfeld'), 'onay kutusu modele yazılır');
    await runJob(win, { method: 'hf', basis: 'sto-3g', jobType: 'sp', props: PROPS, cubes: false });
    const t = await tabs(win);
    for (const k of ['summary', 'orb', 'surf', 'charges', 'elec', 'log']) assert.ok(t.includes(k), `sekme ${k} (${t})`);
    const job = await win.evaluate(() => window.desktop.qm.get(M3D.calcCtl.currentId()).then((r) => r.job));
    const props = job.steps[job.steps.length - 1].options.properties;
    for (const k of ['hirshfeld', 'cm5', 'mk', 'wiberg', 'ibo', 'volume', 'cdft']) assert.ok(props.includes(k), `iş tanımında ${k}`);
  });

  it('Orbitaller: düzeye tıklayınca orbital yüzeyi çizilir; eş-değer değişince sahne güncellenir', async () => {
    const { win } = ctx;
    await tab(win, 'orb');
    await win.locator('.calc-levels-svg [data-item="homo"]').first().waitFor({ timeout: 10000 });
    const rows = await win.locator('#calc-results .calc-orb-table tbody tr').count();
    assert.ok(rows >= 6, `orbital satırı (${rows})`);
    await win.locator('.calc-levels-svg [data-item="homo"]').first().click();
    await win.waitForFunction(() => M3D.calcCtl.scene().shapes > 0, null, { timeout: 30000 });
    let s = await scene(win);
    const homo = s.surfaces.find((x) => /homo/.test(x.key));
    assert.ok(homo, JSON.stringify(s.surfaces));
    assert.equal(homo.kind, 'orbital');
    assert.equal(s.shapes, 2, 'işaretli orbital: iki faz yüzeyi');
    assert.ok(await win.locator('#calc-results .calc-orb-table tr.sel[data-item="homo"]').count(), 'seçili satır vurgulu');
    // API ile LUMO
    const r = await win.evaluate(() => M3D.calcCtl.showOrbital('lumo'));
    assert.ok(r.ok, JSON.stringify(r));
    assert.ok(Number.isFinite(r.eV));
    // Yüzeyler sekmesinde eş-değer
    await tab(win, 'surf');
    const row = win.locator('#calc-results .calc-surf-row[data-name="cube-lumo.cube"]');
    await row.waitFor({ timeout: 10000 });
    const iso0 = (await scene(win)).surfaces.find((x) => /lumo/.test(x.key)).iso;
    await row.locator('input[type=number]').first().fill('0.08');
    await row.locator('input[type=number]').first().dispatchEvent('change');
    await win.waitForFunction((a) => M3D.calcCtl.scene().surfaces.some((x) => /lumo/.test(x.key) && Math.abs(x.iso - 0.08) < 1e-9 && x.iso !== a), iso0, { timeout: 5000 });
    await row.locator('select').first().selectOption('wire');
    s = await scene(win);
    assert.equal(s.surfaces.find((x) => /lumo/.test(x.key)).style, 'wire');
  });

  it('Yüzeyler: yoğunluk ve ESP haritası üretilir, renk çubuğu görünür; küp aritmetiği ve 2B kontur', async () => {
    const { win } = ctx;
    const box = win.locator('#calc-results .calc-cube-choices');
    await box.waitFor({ timeout: 10000 });
    for (const v of ['density', 'esp_mapped']) {
      const cb = box.locator(`input[value="${v}"]`);
      if (!(await cb.isChecked())) await cb.check();
    }
    await win.locator('#calc-results button:has-text("Üret")').click();
    await win.locator('#calc-results .calc-esp-bar').waitFor({ timeout: 30000 });
    await win.waitForFunction(() => M3D.calcCtl.scene().surfaces.some((x) => x.map), null, { timeout: 10000 });
    const esp = (await scene(win)).surfaces.find((x) => x.map);
    assert.equal(esp.kind, 'esp_mapped');
    const ticks = await win.locator('#calc-results .calc-esp-ticks').innerText();
    assert.match(ticks, /kcal\/mol/);
    // Küp aritmetiği: HOMO − LUMO
    const ar = win.locator('#calc-results .calc-arith');
    await ar.locator('select').nth(0).selectOption('cube-homo.cube');
    await ar.locator('select').nth(1).selectOption('sub');
    await ar.locator('select').nth(2).selectOption('cube-lumo.cube');
    const before = await win.locator('#calc-results .calc-surf-row').count();
    await ar.locator('button').click();
    await win.waitForFunction((n) => document.querySelectorAll('#calc-results .calc-surf-row').length > n, before, { timeout: 10000 });
    // 2B kontur (xz düzlemi)
    const cp = win.locator('#calc-results .calc-contour-panel');
    await cp.locator('select').nth(0).selectOption('cube-homo.cube');
    await cp.locator('select').nth(1).selectOption('xz');
    await cp.locator('button:has-text("Çiz")').click();
    await win.waitForFunction(() => document.querySelectorAll('#calc-results .calc-contour svg path').length > 3, null, { timeout: 10000 });
  });

  it('Yükler ve bağlar: şemalar, toplam, sahnede etiket ve renk; rapora yük tablosu', async () => {
    const { win } = ctx;
    await tab(win, 'charges');
    const head = await win.locator('#calc-results .calc-q-table thead').innerText();
    for (const k of ['Mulliken', 'Löwdin', 'Hirshfeld', 'CM5', 'MK']) assert.match(head, new RegExp(k), `${k} sütunu`);
    const sum = await win.locator('#calc-results .calc-q-table tr.sum').innerText();
    assert.match(sum, /Toplam/);
    assert.doesNotMatch(sum, /−0,0000/);
    const text = await win.locator('#calc-results').innerText();
    assert.match(text, /Bağ dereceleri/);
    assert.match(text, /Wiberg/);
    assert.match(text, /Yerelleşmiş bağ orbitalleri/);
    assert.match(text, /ESP uydurma kalitesi/);
    const panel = win.locator('#calc-results .calc-elec-tab');
    await panel.locator('label:has-text("Etiketler") input').check();
    await panel.locator('label:has-text("Renkler") input').check();
    await win.waitForFunction(() => { const s = M3D.calcCtl.scene(); return s.labels > 0 && s.colored > 0; }, null, { timeout: 5000 });
    await win.locator('#calc-results .calc-q-legend').waitFor({ timeout: 5000 });
    await win.locator('#calc-results button[title="Yük tablosunu rapora blok olarak ekle"]').click();
    await win.waitForFunction(() => M3D.Report && /CM5/.test(M3D.Report.getAll().map((r) => r.html).join('')), null, { timeout: 10000 });
  });

  it('Elektrik: çok kutuplar, hacim, kavramsal DFT ve dipol oku', async () => {
    const { win } = ctx;
    await tab(win, 'elec');
    const text = await win.locator('#calc-results').innerText();
    for (const re of [/Kuadrupol/i, /Moleküler hacim/, /Kavramsal DFT/, /Fukui/]) assert.match(text, re);
    const before = (await scene(win)).extra;
    await win.locator('#calc-results label:has-text("Sahnede ok") input').check();
    await win.waitForFunction((n) => M3D.calcCtl.scene().extra > n, before, { timeout: 5000 });
  });

  it('Yoğunluk topolojisi: kritik nokta tablosu, sahnede küreler ve bağ yolları', async () => {
    const { win } = ctx;
    await tab(win, 'elec');
    const text = await win.locator('#calc-results').innerText();
    assert.match(text, /Yoğunluk topolojisi \(QTAIM\)/);
    // Kafein: 24 çekirdek, 25 bağ, 2 halka → Poincaré–Hopf toplamı 1 (uyarı yok)
    assert.match(text, /Çekirdek 24 · bağ 25 · halka 2 · kafes 0; Poincaré–Hopf toplamı 1\./);
    assert.doesNotMatch(text, /Poincaré–Hopf toplamı 1 değil/);
    const kinds = await win.locator('#qt-table tbody tr th').allInnerTexts();
    assert.equal(kinds.length, 27, '25 bağ + 2 halka kritik noktası');
    assert.equal(kinds.filter((t) => /Bağ \(3,−1\)/.test(t)).length, 25);
    assert.equal(kinds.filter((t) => /Halka \(3,\+1\)/.test(t)).length, 2);
    const first = await win.locator('#qt-table tbody tr').first().innerText();
    assert.match(first, /Bağ \(3,−1\)/);
    assert.match(first, /[A-Z][a-z]?\d+–[A-Z][a-z]?\d+/);
    const before = (await scene(win)).extra;
    await win.locator('#calc-results label:has-text("Kritik noktalar") input').check();
    await win.waitForFunction((n) => M3D.calcCtl.scene().extra >= n + 2, before, { timeout: 5000 });
    const withPoints = (await scene(win)).extra;
    await win.locator('#calc-results label:has-text("Bağ yolları") input').check();
    await win.waitForFunction((n) => M3D.calcCtl.scene().extra > n, withPoints, { timeout: 5000 });
    assert.equal(await win.locator('#qt-csv').count(), 1, 'Topoloji CSV düğmesi');
    await win.locator('#calc-results label:has-text("Kritik noktalar") input').uncheck();
    await win.locator('#calc-results label:has-text("Bağ yolları") input').uncheck();
    await win.waitForFunction((n) => M3D.calcCtl.scene().extra === n, before, { timeout: 5000 });
  });

  it('Mol orbital_goster ve rapor blokları (orbital görüntüsü, yük tablosu)', async () => {
    const { win } = ctx;
    const r = await win.evaluate(() => M3D.assistTools.orbital_goster({ hangi: 'HOMO-1' }));
    assert.ok(!r.hata, JSON.stringify(r));
    assert.equal(r.orbital, 'HOMO-1');
    assert.ok(Number.isFinite(r.enerji_eV));
    assert.equal(r.doluluk, 2);
    assert.ok(Number.isFinite(r.homo_lumo_araligi_eV) && r.homo_lumo_araligi_eV > 0);
    assert.match(r.yuzey, /gösteriliyor/);
    assert.ok(Array.isArray(r.atom_katkilari) && r.atom_katkilari.length, 'atom katkıları');
    await win.waitForFunction(() => { const n = M3D.Cube.nameFromItem('homo-1'); return M3D.calcCtl.scene().surfaces.some((x) => x.key.endsWith(`|${n}`)); }, null, { timeout: 15000 });
    const bad = await win.evaluate(() => M3D.assistTools.orbital_goster({ hangi: 'xyz' }));
    assert.ok(bad.hata, 'tanınmayan orbital hata verir');
    const mo = await win.evaluate(() => M3D.assistTools.orbital_goster({ hangi: 'MO 3' }));
    assert.equal(mo.indeks, 3, JSON.stringify(mo));
    await win.evaluate(() => M3D.assistTools.orbital_goster({ hangi: 'HOMO-1' }));
    const orb = await win.evaluate(() => M3D.calcCtl.reportElecBlock('orbital'));
    const png = /<img src="(data:image\/png;base64,[^"]+)"/.exec(orb);
    assert.ok(png && png[1].length > 5000, 'orbital görüntüsü PNG olarak gelir');
    assert.match(orb, /HOMO−1/);
    assert.match(orb, /HOMO–LUMO/);
    const q = await win.evaluate(() => M3D.calcCtl.reportElecBlock('charges'));
    for (const k of ['Mulliken', 'Hirshfeld', 'CM5', 'MK']) assert.match(q, new RegExp(k));
    // Rapor ekranının Ekle şeridinde "Hesap verisi" listesi
    await win.evaluate(() => { const b = document.querySelector('#rp-tp-insert [data-pop="calc"]'); b.click(); });
    for (const c of ['ins:calcOrbital', 'ins:calcCharges']) assert.ok(await win.locator(`#rp-pop [data-cmd="${c}"]`).count(), `liste öğesi ${c}`);
    await win.evaluate(() => document.querySelector('#rp-tp-insert [data-pop="calc"]').click());
  });

  it('Mol hesap_kur: kutuplanabilirlik iş türü ve ek özellikler', async () => {
    const { win } = ctx;
    const r = await win.evaluate(() => M3D.assistTools.hesap_kur({ is_turu: 'kutuplanabilirlik', yontem: 'HF', temel_set: 'STO-3G', ozellikler: ['Hirshfeld', 'kavramsal DFT'], hacim_verisi: 'evet' }));
    assert.ok(!r.hata, JSON.stringify(r));
    const m = await win.evaluate(() => M3D.calcCtl.getModel());
    assert.equal(m.jobType, 'polar');
    assert.ok(m.props.includes('hirshfeld') && m.props.includes('cdft') && m.props.includes('mayer'), JSON.stringify(m.props));
    assert.equal(m.cubes, true);
    const e = await win.evaluate(() => M3D.assistTools.hesap_kur({ ozellikler: ['uçan halı'] }));
    assert.match(e.hata, /Özellik tanınmadı/);
    await win.evaluate(() => M3D.calcCtl.setModel({ jobType: 'sp', cubes: false }));
  });

  it('Su dimeri: hidrojen bağı tablosu ve sahnede kesikli çizgi', async () => {
    const { win } = ctx;
    await win.evaluate((atoms) => M3D.calcCtl.setMolecule({ atoms, title: 'Su dimeri' }, { charge: 0, mult: 1 }), DIMER);
    await runJob(win, { method: 'hf', basis: 'sto-3g', jobType: 'sp', props: ['mayer', 'multipoles', 'orbital_character'] });
    await tab(win, 'charges');
    const t = await win.locator('#calc-results').innerText();
    assert.match(t, /O1–H3···O4/);
    const before = (await scene(win)).extra;
    await win.locator('#calc-results label:has-text("Sahnede göster") input').check();
    await win.waitForFunction((n) => M3D.calcCtl.scene().extra > n, before, { timeout: 5000 });
  });

  it('Kutuplanabilirlik iş türü: α, dinamik α ve β; Özet\'te ⟨α⟩', async () => {
    const { win } = ctx;
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'hf', basis: 'sto-3g', jobType: 'polar', polarBeta: true, polarGamma: false, polarWaves: '1064, 532' }));
    assert.ok(await win.locator('#calc-polar').isVisible(), 'kutuplanabilirlik ayarları görünür');
    const id = await runJob(win, {});
    const job = await win.evaluate((i) => window.desktop.qm.get(i).then((r) => r.job), id);
    assert.equal(job.steps[0].type, 'polar');
    assert.deepEqual(job.steps[0].options.wavelengths_nm, [1064, 532]);
    assert.equal(job.steps[0].options.beta, true);
    assert.ok(await win.locator('#calc-results .calc-summary tr[data-key="alpha"]').count(), 'Özet satırı ⟨α⟩');
    await tab(win, 'elec');
    const text = await win.locator('#calc-results').innerText();
    assert.match(text, /1064/);
    assert.match(text, /532/);
    assert.match(text, /β/);
  });

  it('Optik dönme: seçenek, tablo, dağılım eğrisi, Özet satırı', async () => {
    const { win } = ctx;
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'dft', xc: 'b3lyp', disp: 'none', basis: 'aug-cc-pvdz', jobType: 'polar', polarBeta: false, polarWaves: '' }));
    assert.equal(await win.locator('#calc-optrot-waves').isVisible(), false);
    await win.check('#calc-optrot');
    await win.locator('#calc-optrot-waves').waitFor({ state: 'visible', timeout: 5000 });
    const id = await runJob(win, {});
    const job = await win.evaluate((i) => window.desktop.qm.get(i).then((r) => r.job), id);
    assert.equal(job.steps[0].options.optrot, true);
    assert.match(await win.locator('#calc-results .calc-summary tr[data-key="optrot"]').innerText(), /Optik dönme \[α\] \(589,3 nm\)\s+−?-?\d/);
    await tab(win, 'elec');
    assert.equal(await win.locator('#calc-results .calc-optrot tbody tr').count(), 5);
    await win.locator('#calc-results .calc-optrot-plot svg, #calc-results .calc-optrot-plot canvas').first().waitFor({ timeout: 5000 });
    assert.doesNotMatch(await win.locator('#calc-results').innerText(), /(^|\s)(null|undefined|NaN)(\s|$)/);
    if (process.env.MOLVIEW_SHOTS) { await win.locator('#calc-results .calc-optrot').scrollIntoViewIfNeeded(); await win.screenshot({ path: require('node:path').join(process.env.MOLVIEW_SHOTS, 'optik-donme.png') }); }
    await win.evaluate(() => M3D.calcCtl.setModel({ polarRot: false }));
  });

  it('Kararlılık iş türü: kararlı çözüm Özet\'te yazılır', async () => {
    const { win } = ctx;
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'hf', basis: 'sto-3g', jobType: 'stable' }));
    assert.ok(await win.locator('#calc-stable').isVisible(), 'kararlılık ayarları görünür');
    await runJob(win, {});
    const row = await win.locator('#calc-results .calc-summary tr[data-key="stab"]').innerText();
    assert.match(row, /kararlı/i);
  });

  it('İngilizce arayüzde yeni sekmeler ve kurulum alanları çevrilir', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await idle(win);
    await win.click('[data-view="calc"]');
    await win.waitForFunction(() => M3D.calcCtl.jobs().some((j) => j.status === 'done'), null, { timeout: 30000 });
    const done = await win.evaluate(() => M3D.calcCtl.jobs().filter((j) => j.status === 'done').map((j) => ({ id: j.id, title: j.title })));
    const first = done[done.length - 1];
    await win.evaluate((i) => M3D.calcCtl.open(i), first.id);
    await win.locator('#calc-results .calc-summary').waitFor({ timeout: 15000 });
    const titles = done.map((j) => j.title).filter(Boolean);
    const leftovers = [];
    for (const k of ['orb', 'surf', 'charges', 'elec']) {
      await tab(win, k);
      await win.waitForTimeout(200);
      const text = await win.locator('#calc-pane').innerText();
      for (const s of text.split('\n').map((x) => x.trim())) {
        if (/[çğıöşüÇĞİÖŞÜ]/.test(s) && !titles.some((t) => s.includes(t)) && !/Löwdin/.test(s)) leftovers.push(`${k}: ${s}`);
      }
    }
    assert.deepEqual([...new Set(leftovers)], [], `çevrilmemiş metin: ${[...new Set(leftovers)].join(' | ')}`);
    const tabText = await win.locator('#calc-results [role=tablist]').innerText();
    for (const re of [/Orbitals/, /Surfaces/, /Charges/, /Electric/]) assert.match(tabText, re);
  });

  it('konsol hatası yok', () => {
    assert.deepEqual(ctx.errors.filter((e) => !/net::|ERR_INTERNET|Failed to load resource/.test(e)), []);
  });
});

describe('Hesap ekranı: kararsız referans (R→U)', { timeout: 200000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '30', MOLVIEW_QM_FAKE_UNSTABLE: '1' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.click('[data-view="calc"]');
  });
  after(async () => ctx && ctx.app.close());

  it('kararsız çözümden kararlı çözüme geçiş Özet\'te uyarıyla yazılır', async () => {
    const { win } = ctx;
    await runJob(win, { method: 'hf', basis: 'sto-3g', jobType: 'stable' });
    const row = await win.locator('#calc-results .calc-summary tr[data-key="stab"]').innerText();
    assert.match(row, /R→U|kısıtsız/i);
    assert.ok(ctx.errors.filter((e) => !/net::|ERR_INTERNET|Failed to load resource/.test(e)).length === 0, ctx.errors.join('\n'));
  });
});
