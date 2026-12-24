'use strict';
/*
 * Hesap ekranı › Katmanlı hesap ve dış nokta yükler (uçtan uca), sahte motorla (tests/e2e/fake-qm.js):
 *  - katman atama (3B seçim, elle yazma, çevre), kesilen bağ, 3B önizleme, doğrulama, iş tanımı, Katmanlar sekmesi
 *  - nokta yük listesi; şablon değişince katmanların kapanması
 *  - protein cebinden küme: ligand yüksek katmanda, Cα atomları dondurulmuş
 *  - İngilizce metinler; konsol hatası yok
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { launch, waitForTitle, idle, search } = require('./harness');

const FAKE = path.join(__dirname, 'fake-qm.js');
const BASE = { solvent: { model: 'none' }, charge: 0, mult: 1, disp: 'none', method: 'dft', xc: 'b3lyp', basis: 'sto-3g', jobType: 'opt' };
const BUTANOL = (() => {
  const t = (109.47 / 2) * Math.PI / 180;
  const atoms = ['C', 'C', 'C', 'C', 'O'].map((e, i) => [e, i * 1.54 * Math.sin(t), i % 2 ? 0.88 : 0, 0]);
  const H = (i, x, y, z) => { const n = 1.09 / Math.hypot(x, y, z); atoms.push(['H', atoms[i][1] + x * n, atoms[i][2] + y * n, atoms[i][3] + z * n]); };
  for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1; H(i, 0, 0.58 * s, 0.82); H(i, 0, 0.58 * s, -0.82); }
  H(0, -0.94, 0.33, 0);
  H(4, 0.94, 0.33, 0);
  return atoms;
})();

const getModel = (win) => win.evaluate(() => M3D.calcCtl.getModel());
const text = (win) => win.locator('#calc-results').innerText();
async function run(win) {
  const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
  assert.ok(r && r.id, JSON.stringify(r));
  await win.waitForFunction((i) => M3D.calcCtl.jobs().some((j) => j.id === i && /^(done|error|cancelled|interrupted)$/.test(j.status)), r.id, { timeout: 60000 });
  const st = await win.evaluate((i) => M3D.calcCtl.jobs().find((j) => j.id === i), r.id);
  assert.equal(st.status, 'done', JSON.stringify(st.error));
  await win.evaluate((id) => M3D.calcCtl.open(id), r.id);
  return r.id;
}

describe('Hesap ekranı: katmanlı hesap', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '15' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 900 });
    await ctx.win.click('[data-view="calc"]');
    await ctx.win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
    await ctx.win.evaluate((a) => M3D.calcCtl.setMolecule({ atoms: a, title: 'Bütanol' }, { charge: 0, mult: 1 }), BUTANOL);
    await ctx.win.evaluate((m) => M3D.calcCtl.setModel(m), BASE);
  });
  after(async () => ctx && ctx.app.close());

  it('kutu açılınca katman alanları gelir, çözücü seçimi katman bölümüne geçer', async () => {
    const { win } = ctx;
    const body = win.locator('.calc-layer-body');
    assert.equal(await body.isVisible(), false);
    await win.check('[data-key="layersOn"]');
    assert.ok(await body.isVisible());
    assert.equal(await win.locator('.calc-form .calc-field:has-text("Çözücü modeli")').isVisible(), false);
    assert.match(await win.locator('.calc-msgs').innerText(), /Yüksek katmana en az bir atom alın/);
    assert.ok(await win.locator('#calc-run').isDisabled());
  });

  it('atomları yaz, çevreyi ekle; kesilen bağ ve özet güncellenir', async () => {
    const { win } = ctx;
    const hi = win.locator('[data-key="layHigh"]');
    await hi.fill('5, 15');
    await hi.press('Tab');
    assert.match(await win.locator('.calc-msgs').innerText(), /katman \(3 atom\)|^$/);
    await win.fill('[aria-label="Çevre yarıçapı (Å)"]', '1.6');
    await win.locator('[data-layer="layHigh"] button:has-text("Çevresini ekle")').click();
    assert.equal(await hi.inputValue(), '4, 5, 12, 13, 15');
    assert.match(await win.locator('.calc-layer-sum').innerText(), /Yüksek: 5 atom[\s\S]*Düşük: 10 atom/);
    assert.match(await win.locator('.calc-layer-body').innerText(), /Kesilen bağlar[^\n]*C4–C3/);
    assert.equal((await win.locator('.calc-msgs').innerText()).trim(), '');
    assert.equal(await win.locator('#calc-run').isDisabled(), false);
    assert.match(await win.locator('#calc-est').innerText(), /Tahmini/);
  });

  it('elektronik gömmeyle çalışır; Katmanlar sekmesi enerji bileşenlerini ve bağ atomunu gösterir', async () => {
    const { win } = ctx;
    await win.selectOption('[data-key="layEmbed"]', 'charge');
    await run(win);
    assert.match(await text(win), /Katmanlar \(atom\)\s*5 \/ 15/);
    await win.locator('#calc-results [role="tab"]', { hasText: 'Katmanlar' }).click();
    const t = await text(win);
    assert.match(t, /Yüksek katman, yüksek düzey/);
    assert.match(t, /Yük–yük etkileşimi/);
    assert.match(t, /12 nokta yükün alanında/);
    assert.match(t, /0,7039/);
    const job = await win.evaluate(async () => M3D.calcCtl.current().job);
    assert.deepEqual(job.steps[0].level.oniom.high, [4, 5, 12, 13, 15]);
    assert.equal(job.steps[0].level.oniom.embed, 'charge');
  });

  it('şablon katmanları kapatır; nokta yükler iş tanımına girer', async () => {
    const { win } = ctx;
    await win.evaluate(() => M3D.calcCtl.setModel({ template: 'accurate-sp' }));
    assert.equal((await getModel(win)).layersOn, false);
    await win.evaluate((m) => M3D.calcCtl.setModel(m), { ...BASE, jobType: 'sp' });
    await win.locator('.calc-points summary').click();
    const ta = win.locator('[data-key="points"]');
    await ta.fill('0 0 6 1\n0 0 7');
    await ta.press('Tab');
    assert.match(await win.locator('.calc-msgs').innerText(), /2\. satır/);
    await ta.fill('0 0 6 1\n0 0 7 -0,5');
    await ta.press('Tab');
    assert.match(await win.locator('.calc-points').innerText(), /2 yük, toplam 0,5/);
    await run(win);
    const job = await win.evaluate(async () => M3D.calcCtl.current().job);
    assert.deepEqual(job.steps[0].options.point_charges, [[0, 0, 6, 1], [0, 0, 7, -0.5]]);
  });

  it('protein cebinden küme: ligand yüksek katman, Cα atomları yerinde', async () => {
    const { win } = ctx;
    await win.click('[data-view="mol"], [data-view="3d"]').catch(() => {});
    await search(win, '1STP');
    await win.waitForFunction(() => !document.querySelector('#protein-card').hidden, null, { timeout: 60000 });
    await idle(win);
    await win.evaluate(() => { document.querySelector('#pa-tabs [data-pa="pocket"]').click(); });
    await win.waitForSelector('[data-pocket-calc]', { state: 'attached' });
    await win.evaluate(() => document.querySelector('[data-pocket-calc]').click());
    await win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
    const m = await getModel(win);
    assert.equal(m.layersOn, true);
    assert.equal(m.jobType, 'sp');
    assert.equal(m.constraints[0].type, 'atom');
    assert.equal(m.layCharge, -1);
    const mol = await win.evaluate(() => M3D.calcCtl.molecule());
    assert.ok(mol.natoms > 250 && mol.natoms < 400, String(mol.natoms));
    assert.match(await win.locator('.calc-layer-sum').innerText(), /Yüksek: 31 atom/);
  });

  it('İngilizce metinler ve temiz konsol', async () => {
    const { win } = ctx;
    if (process.env.MOLVIEW_SHOT) await win.screenshot({ path: `${process.env.MOLVIEW_SHOT}-cep.png` });
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await idle(win);
    await win.click('[data-view="calc"]');
    const out = [];
    const grab = async (sel) => out.push(...await win.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent !== null).flatMap((r) => [r.innerText, ...[r, ...r.querySelectorAll('[title], [aria-label], [placeholder]')].flatMap((e) => ['title', 'aria-label', 'placeholder'].map((x) => e.getAttribute(x) || ''))]).flatMap((x) => x.split('\n')), sel));
    const LAY = { ...BASE, layersOn: true, layHigh: '4, 5, 12, 13, 15' };
    for (const m of [LAY, { ...LAY, layMid: '3, 10, 11' }, { ...LAY, layHigh: '4-5', layMid: '5' }, { ...LAY, layHigh: '4, 5, 12, 13' }, { ...LAY, layHigh: '' }, { ...LAY, jobType: 'td' },
      { ...LAY, method: 'gfn2', layEmbed: 'charge' }, { ...LAY, layMult: 2 }, { ...BASE, points: '0 0 7' }, { ...BASE, points: '0 0 7 1' }, { ...BASE, points: '' }]) {
      await win.evaluate(([a, x]) => { M3D.calcCtl.setMolecule({ atoms: a, title: 'Butanol' }, { charge: 0, mult: 1 }); M3D.calcCtl.setModel({ layMid: '', layMult: null, layCharge: null, constraints: [], layEmbed: 'mech', layersOn: false, points: '', ...x }); }, [BUTANOL, m]);
      await win.waitForTimeout(60);
      await win.evaluate(() => { const d = document.querySelector('.calc-points'); if (d) d.open = true; });
      await grab('.calc-layers');
      await grab('.calc-points');
      await grab('.calc-msgs');
    }
    const job = await win.evaluate(() => M3D.calcCtl.jobs().slice(-1)[0] && M3D.calcCtl.jobs().find((j) => /ONIOM/.test(j.label || j.method_label || '')));
    if (job) {
      await win.evaluate((id) => M3D.calcCtl.open(id), job.id);
      await win.locator('#calc-results [role="tab"]', { hasText: 'Layers' }).click();
      await grab('.calc-layers-tab');
    }
    const bad = [...new Set(out)].filter((x) => /[çğışöüÇĞİŞÖÜ]|\b(katman|yük|atom numara|geri kalan)\b/i.test(x));
    assert.deepEqual(bad, []);
    assert.ok(out.some((x) => /High: 5 atoms/.test(x)));
    assert.ok(job, 'katmanlı iş listede yok');
    assert.deepEqual(ctx.errors, []);
  });
});
