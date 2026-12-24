'use strict';
/*
 * Hesap ekranı › Kristal (uçtan uca), sahte motorla (tests/e2e/fake-qm.js; sonuçlar gerçek motorun çıktısı):
 *  - birim hücre: hazır yapı, sahnedeki CIF, süper hücre, ilkel hücre, nanotüp, dosya; 3B hücre çizgileri
 *  - doğrulama, iş tanımı, Bantlar sekmesi (bant + durum yoğunluğu grafiği, ipucu, ayrıştırma), hal denklemi, spinli bantlar
 *  - İngilizce metinler; konsol hatası yok
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { launch, waitForTitle, idle } = require('./harness');

const FAKE = path.join(__dirname, 'fake-qm.js');
const SHOT = process.env.MOLVIEW_SHOTS || '';
const sum = (win) => win.locator('.calc-pbc-sum').innerText();
const msgs = async (win) => (await win.locator('.calc-msgs').innerText()).trim();
const getModel = (win) => win.evaluate(() => M3D.calcCtl.getModel());
const setModel = (win, m) => win.evaluate((x) => M3D.calcCtl.setModel(x), m);
const shot = (win, name) => (SHOT ? win.screenshot({ path: path.join(SHOT, `${name}.png`) }) : null);
async function build(win, key, els, a) {
  await win.selectOption('[data-pbc="proto"]', key);
  if (els) await win.fill('[data-pbc="els"]', els);
  if (a) await win.fill('[data-pbc="a"]', String(a));
  await win.click('[data-pbc="build"]');
}
async function run(win) {
  const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
  assert.ok(r && r.id, JSON.stringify(r));
  await win.waitForFunction((i) => M3D.calcCtl.jobs().some((j) => j.id === i && /^(done|error|cancelled|interrupted)$/.test(j.status)), r.id, { timeout: 60000 });
  const st = await win.evaluate((i) => M3D.calcCtl.jobs().find((j) => j.id === i), r.id);
  assert.equal(st.status, 'done', JSON.stringify(st.error));
  await win.evaluate((id) => M3D.calcCtl.open(id), r.id);
  return r.id;
}
const tab = (win, name) => win.locator('#calc-results [role="tab"]', { hasText: name }).click();

describe('Hesap ekranı: kristal', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '15' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 900 });
    await ctx.win.click('[data-view="calc"]');
    await ctx.win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
  });
  after(async () => ctx && ctx.app.close());

  it('kristal işi seçilince molekül alanları gizlenir, hücre istenir; hazır yapı kurulur', async () => {
    const { win } = ctx;
    await win.selectOption('#calc-job', 'pbc');
    assert.ok(await win.locator('.calc-pbc').isVisible());
    assert.equal(await win.locator('.calc-form .calc-field:has-text("Çokluk")').first().isVisible(), false);
    assert.equal(await win.locator('.calc-form .calc-field:has-text("Çözücü modeli")').first().isVisible(), false);
    assert.match(await msgs(win), /Birim hücre yok/);
    assert.ok(await win.locator('#calc-run').isDisabled());
    const m = await getModel(win);
    assert.deepEqual([m.method, m.xc, m.disp], ['dft', 'pbe', 'none']);
    await build(win, 'diamond', 'Si', 5.431);
    assert.match(await sum(win), /^Si2? · 2 atom · Yüzey merkezli kübik · uzay grubu Fd-3m · nokta grubu m-?3m \(48 işlem\)/);
    assert.match(await sum(win), /2[.,]33 g\/cm³/);
    assert.equal(await msgs(win), '');
    assert.equal(await win.locator('#calc-run').isDisabled(), false);
    await shot(win, 'kurulum');
  });

  it('hücre işlemleri: geleneksel, süper hücre, ilkel hücre; elle k ağı ve bant yolu', async () => {
    const { win } = ctx;
    await win.click('[data-pbc="conventional"]');
    assert.match(await sum(win), /8 atom/);
    assert.match(await msgs(win), /İlkel hücre 2 atomlu/);
    await win.click('[data-pbc="primitive"]');
    assert.match(await sum(win), /· 2 atom/);
    await win.fill('[aria-label="Süper hücre c yönü"]', '1');
    await win.click('[data-pbc="super"]');
    assert.match(await sum(win), /· 8 atom/);
    await win.click('[data-pbc="primitive"]');
    assert.match(await sum(win), /· 2 atom/);
    assert.equal(await msgs(win), '');
    await setModel(win, { pbcDensity: 'custom', pbcK: '4 4 4', pbcPath: 'Γ – Q9' });
    assert.match(await msgs(win), /bilinmeyen nokta/);
    await win.click('[data-pbc="path"]');
    assert.equal(await msgs(win), '');
    assert.match(await win.locator('.calc-pbc-set').innerText(), /4 × 4 × 4 k noktası/);
    const u = await win.evaluate(() => { const c = M3D.calcCtl.crystal(); return { v: M3D.Crystal.volume(c), n: c.atoms.length }; });
    assert.ok(Math.abs(u.v - 5.431 ** 3 / 4) < 0.01 && u.n === 2);
  });

  it('bantlar: grafik, bant aralığı, ipucu, ayrıştırma ve enerji aralığı', async () => {
    const { win } = ctx;
    await run(win);
    assert.match(await win.locator('#calc-results').innerText(), /Bant aralığı \(dolaylı\)/);
    await shot(win, 'ozet');
    await win.locator('#calc-results button:has-text("Bantlara git")').click();
    await win.waitForSelector('.band-plot svg');
    const text = await win.locator('#calc-results').innerText();
    assert.match(text, /0,6\d+ eV/);
    assert.match(text, /değerlik bandı tepesi Γ/);
    assert.match(text, /4 × 4 × 4/);
    const svg = win.locator('.band-plot svg');
    assert.ok((await svg.innerHTML()).includes('Γ'));
    await svg.scrollIntoViewIfNeeded();
    const box = await svg.boundingBox();
    await win.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
    assert.match(await win.locator('.band-tip').innerText(), /k = \([^)]*\)\s*Bant \d+: [−\d]/);
    await shot(win, 'bantlar');
    await win.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.5);
    assert.match(await win.locator('.band-tip').innerText(), /Toplam: /);
    assert.equal(await win.locator('.calc-band-legend input').count(), 3);
    await win.selectOption('[data-band="mode"]', 'el');
    assert.equal(await win.locator('.calc-band-legend input').count(), 1);
    await win.fill('[data-band="lo"]', '-5');
    await win.press('[data-band="lo"]', 'Tab');
    assert.ok(!(await svg.innerHTML()).includes('>−10<'));
  });

  it('spinli hesap ve hal denklemi', async () => {
    const { win } = ctx;
    await win.evaluate(() => M3D.calcCtl.newCalc && M3D.calcCtl.newCalc());
    await build(win, 'bcc', 'Fe', 2.87);
    await setModel(win, { jobType: 'pbc', pbcSpin: 'free', pbcDensity: 'dense', pbcMoments: '' });
    assert.match(await msgs(win), /başlangıç momentleri/);
    await win.fill('[data-key="pbcMoments"]', 'Fe 2.5');
    await win.press('[data-key="pbcMoments"]', 'Tab');
    assert.equal(await msgs(win), '');
    await run(win);
    await tab(win, 'Özet');
    assert.match(await win.locator('#calc-results').innerText(), /Manyetik moment/);
    await tab(win, 'Bantlar');
    assert.match(await win.locator('#calc-results').innerText(), /metalik/);
    assert.ok((await win.locator('.band-plot svg').innerHTML()).includes('stroke-dasharray'));
    await win.locator('.band-plot svg').scrollIntoViewIfNeeded();
    await shot(win, 'demir');
    await build(win, 'diamond', 'Si', 5.431);
    await setModel(win, { jobType: 'pbc', pbcSpin: 'none', pbcMoments: '', pbcDensity: 'normal', pbcRelax: 'cell', pbcBands: false, pbcDos: false });
    await run(win);
    await tab(win, 'Özet');
    assert.match(await win.locator('#calc-results').innerText(), /Yığın modülü \(B₀\)/);
    await tab(win, 'Bantlar');
    const t = await win.locator('#calc-results').innerText();
    assert.match(t, /Birch–Murnaghan/);
    assert.match(t, /GPa/);
    await win.locator('#calc-results h4:has-text("Hal denklemi")').scrollIntoViewIfNeeded();
    await shot(win, 'hal');
    await win.locator('#calc-results button:has-text("Bu hücreyle yeni hesap")').click();
    const c = await win.evaluate(() => ({ m: M3D.calcCtl.getModel(), v: M3D.Crystal.volume(M3D.calcCtl.crystal()) }));
    assert.equal(c.m.pbcRelax, 'none');
    assert.ok(Math.cbrt(4 * c.v) > 5.44 && Math.cbrt(4 * c.v) < 5.49, `${Math.cbrt(4 * c.v)}`);
  });

  it('katman ve nanotüp: boşluk yönünde tek k noktası', async () => {
    const { win } = ctx;
    await setModel(win, { pbcBands: true, pbcDos: true });
    await build(win, 'graphene');
    assert.match(await sum(win), /2 atom/);
    assert.match(await win.locator('.calc-pbc-set').innerText(), /\d+ × \d+ × 1 k noktası/);
    await shot(win, 'grafen');
    await win.evaluate(() => { for (const d of document.querySelectorAll('.calc-pbc details')) d.open = true; });
    await win.fill('[aria-label="Nanotüp n"]', '6');
    await win.fill('[aria-label="Nanotüp m"]', '0');
    await win.click('[data-pbc="tube"]');
    assert.match(await sum(win), /24 atom/);
    assert.match(await win.locator('.calc-pbc-set').innerText(), /\d+ × 1 × 1 k noktası/);
    await shot(win, 'nanotup');
  });

  it('dosyadan hücre: POSCAR', async () => {
    const { win } = ctx;
    await win.locator('.calc-pbc input[type="file"]').setInputFiles({ name: 'POSCAR', mimeType: 'text/plain', buffer: Buffer.from('LiF\n4.03\n0 .5 .5\n.5 0 .5\n.5 .5 0\nLi F\n1 1\nDirect\n0 0 0\n.5 .5 .5\n') });
    await win.waitForFunction(() => /FLi|LiF/.test(document.querySelector('.calc-pbc-sum').textContent));
    assert.equal(await msgs(win), '');
  });

  it('İngilizce metinler ve temiz konsol', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await idle(win);
    await win.click('[data-view="calc"]');
    const out = [];
    const grab = async (sel) => out.push(...await win.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => e.offsetParent !== null).flatMap((r) => [r.innerText, ...[r, ...r.querySelectorAll('[title], [aria-label], [placeholder]')].flatMap((e) => ['title', 'aria-label', 'placeholder'].map((x) => e.getAttribute(x) || '')), ...[...r.querySelectorAll('option, optgroup')].map((o) => o.label), ...[...r.querySelectorAll('svg text')].map((x) => x.textContent)]).flatMap((x) => x.split('\n')), sel));
    await win.selectOption('#calc-job', 'pbc');
    await grab('.calc-msgs');
    await build(win, 'diamond', 'Si', 5.431);
    await win.evaluate(() => { for (const d of document.querySelectorAll('.calc-pbc details')) d.open = true; });
    const P = { jobType: 'pbc', method: 'dft', xc: 'pbe', disp: 'none', pbcBasis: 'gth-dzvp-molopt-sr', pbcSpin: 'none', pbcMoments: '', pbcRelax: 'none', pbcBands: true, pbcDos: true, pbcPath: '', pbcSmear: 0, charge: 0 };
    for (const m of [P, { ...P, pbcSpin: 'fixed', pbcMoments: 'Ni:3', pbcSmear: 0.1 }, { ...P, pbcSpin: 'free', pbcMoments: 'x' }, { ...P, pbcSpin: 'free' }, { ...P, xc: 'hse06' }, { ...P, charge: 1 }, { ...P, pbcPath: 'Γ' }, { ...P, pbcPath: 'Γ – Q9' }, { ...P, pbcPoints: 1 }, { ...P, pbcSmear: 9 }, { ...P, pbcDensity: 'custom', pbcK: 'a' }, { ...P, pbcRelax: 'atoms' }]) {
      await setModel(win, { pbcDensity: 'normal', pbcPoints: 30, ...m });
      await win.waitForTimeout(60);
      await grab('.calc-pbc');
      await grab('.calc-msgs');
      await grab('#calc-est');
    }
    await setModel(win, { ...P, pbcDensity: 'normal', pbcPoints: 30 });
    for (const k of await win.evaluate(() => [...document.querySelectorAll('[data-pbc="proto"] option')].map((o) => o.value))) { await build(win, k); await win.waitForTimeout(40); await grab('.calc-pbc-sum'); await grab('.calc-msgs'); }
    for (const i of [0, 1, 2]) {
      const id = await win.evaluate((n) => { const j = M3D.calcCtl.jobs()[n]; return j && j.id; }, i);
      if (!id) break;
      await win.evaluate((x) => M3D.calcCtl.open(x), id);
      await win.waitForTimeout(150);
      await grab('#calc-results');
      for (const t of ['Summary', 'Bands']) { await tab(win, t); await win.waitForTimeout(100); await grab('#calc-results'); }
      { await win.evaluate(() => { for (const d of document.querySelectorAll('#calc-results details')) d.open = true; }); await grab('#calc-results'); }
    }
    const bad = [...new Set(out)].filter((x) => /[çğışöüÇĞİŞÖÜ]|\b(hacim|atom konum|bakışım|metalik|bant|hibrit|kesme|yerel|nokta|nokta grubu|uzay grubu|ör\.)\b/i.test(x) && !/Schr|Bloch/.test(x));
    assert.deepEqual(bad, []);
    assert.ok(out.some((x) => /Band gap \(indirect\)/.test(x)));
    assert.deepEqual(ctx.errors, []);
  });
});
