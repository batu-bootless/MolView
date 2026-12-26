'use strict';
/*
 * Hesap ekranı › analiz araçları (uçtan uca), sahte motorla (tests/e2e/fake-qm.js): grafik menüsü ve özellikleri,
 * yol boyunca özellik grafikleri, titreşim araçları, yüzey ve atom özellikleri, spektrum düzenleyici.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { launch, waitForTitle, idle } = require('./harness');

const FAKE = path.join(__dirname, 'fake-qm.js');
const RES = '#calc-results';
const tab = (win, key) => win.click(`${RES} [role=tab][data-tab="${key}"]`);
const run = async (win, model, timeout = 90000) => {
  await win.evaluate((m) => M3D.calcCtl.setModel(m), model);
  const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
  assert.ok(r && r.id, JSON.stringify(r));
  await win.waitForFunction((id) => M3D.calcCtl.jobs().some((j) => j.id === id && (j.status === 'done' || j.status === 'error')), r.id, { timeout });
  await win.evaluate((id) => M3D.calcCtl.open(id), r.id);
  return r.id;
};

const scene = (win) => win.evaluate(() => M3D.calcCtl.scene());

describe('Hesap ekranı: analiz araçları', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '15' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1440, height: 900 });
    await ctx.win.click('[data-view="calc"]');
    await ctx.win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
  });
  after(async () => ctx && ctx.app.close());

  it('grafik: dikdörtgenle yakınlaştırma, kaydırma, geri alma, özellikler, eğri gizleme, veri kaydı', async () => {
    const { win } = ctx;
    await run(win, { method: 'gfn2', jobType: 'optfreq', charge: 0, mult: 1 });
    await tab(win, 'vib');
    const cv = win.locator(`${RES} .calc-spec-plot canvas`);
    await cv.scrollIntoViewIfNeeded();
    const zoom = () => win.evaluate(() => M3D.calcCtl.results().vibState().vib.zoom);
    const b = await cv.boundingBox();
    const drag = async (x0, y0, x1, y1) => { await win.mouse.move(b.x + x0, b.y + y0); await win.mouse.down(); await win.mouse.move(b.x + (x0 + x1) / 2, b.y + (y0 + y1) / 2); await win.mouse.move(b.x + x1, b.y + y1); await win.mouse.up(); };
    await drag(120, 40, 260, 120);
    const z1 = await zoom();
    assert.ok(z1 && z1.hi > z1.lo && z1.yhi > z1.ylo, `x ve y aralığı (${JSON.stringify(z1)})`);
    await win.keyboard.down('Shift');
    await drag(150, 60, 200, 60);
    await win.keyboard.up('Shift');
    const z2 = await zoom();
    assert.ok(Math.abs((z2.hi - z2.lo) - (z1.hi - z1.lo)) < 1e-6 && Math.abs(z2.lo - z1.lo) > 1, `kaydırma aralığı korur (${JSON.stringify(z2)})`);
    const menu = async (key) => { await cv.click({ button: 'right', position: { x: 200, y: 60 } }); await win.locator('.plot-menu').waitFor(); if (key) await win.click(`.plot-menu [data-plot="${key}"]`); };
    await menu('undo');
    const z3 = await zoom();
    assert.ok(Math.abs(z3.lo - z1.lo) < 1e-6 && Math.abs(z3.ylo - z1.ylo) < 1e-6, 'geri alma önceki pencereye döner');
    await menu('full');
    assert.equal(await zoom(), null);
    await menu('props');
    await win.fill('.plot-props [data-prop="title"]', 'Kafein IR');
    await win.fill('.plot-props [data-prop="xMin"]', '500');
    await win.locator('.plot-props [data-prop="xMin"]').dispatchEvent('change');
    await win.selectOption('.plot-props [data-prop="grid"]', 'xy');
    await win.click('.plot-props [data-prop-act="ok"]');
    // Görünüm yeniden çizimden sonra da sürer (sekme değişimi)
    await tab(win, 'thermo');
    await tab(win, 'vib');
    await cv.scrollIntoViewIfNeeded();
    const got = await win.evaluate(async () => {
      const out = {};
      M3D.Plot.host.save = (data, name) => { out.name = name; out.data = data; };
      const c = document.querySelector('#calc-results .calc-spec-plot canvas');
      c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 }));
      document.querySelector('.plot-menu [data-plot="svg"]').click();
      return out;
    });
    assert.match(got.data, />Kafein IR</);
    assert.equal(got.name, 'kafein-ir.svg');
    const axis = await win.evaluate((svg) => [...svg.matchAll(/text-anchor="middle"[^>]*hanging"[^>]*>([\d,.]+)</g)].map((m) => Number(m[1].replace(',', '.'))), got.data);
    assert.ok(Math.min(...axis) >= 500, `x ekseni 500'den başlar (${axis})`);
    const csv = await win.evaluate(() => new Promise((resolve) => {
      M3D.Plot.host.save = (data) => resolve(data);
      const c = document.querySelector('#calc-results .calc-spec-plot canvas');
      c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 }));
      document.querySelector('.plot-menu [data-plot="data"]').click();
      const set = (k, v) => { document.querySelector(`.plot-data [data-exp="${k}"]`).value = v; };
      set('lo', '1000'); set('hi', '1100'); set('step', '10');
      document.querySelector('.plot-data [data-exp-act="save"]').click();
    }));
    const col = csv.trim().split('\n').slice(1).map((r) => r.split(',')[0]).filter(Boolean).map(Number);
    assert.deepEqual([col[0], col[1], col[10]], [1000, 1010, 1100]);
  });

  it('iyileştirme: gradyan grafiği; dinamik: uzaklık, dihedral ve açısal momentum grafikleri', async () => {
    const { win } = ctx;
    await tab(win, 'steps');
    await win.locator(`${RES} .calc-grad-plot canvas`).waitFor({ timeout: 10000 });
    const track = async (type, atoms) => {
      await win.evaluate(() => { const d = document.querySelector('#calc-results details.calc-track'); d.open = true; });
      await win.selectOption(`${RES} [data-track="type"]`, type);
      if (atoms) await win.fill(`${RES} [data-track="atoms"]`, atoms);
      await win.click(`${RES} [data-track="add"]`);
    };
    await track('distance', '1 2');
    await win.locator(`${RES} [data-track-unit="Å"] canvas`).waitFor({ timeout: 10000 });
    await run(win, { method: 'gfn2', jobType: 'md', charge: 0, mult: 1 });
    await tab(win, 'path');
    await win.locator(`${RES} details.calc-track`).waitFor({ timeout: 10000 });
    await track('distance', '1 2');
    await track('dihedral', '1 2 3 4');
    await track('x:L');
    await win.locator(`${RES} [data-track-unit="ħ"] canvas`).waitFor({ timeout: 10000 });
    assert.equal(await win.locator(`${RES} .calc-track-chip`).count(), 3);
    await track('dihedral', '1 2 3');
    assert.match(await win.locator(`${RES} .calc-track .calc-note`).first().innerText(), /4 atom/);
    // Sekme değişince eklenenler durur
    await tab(win, 'summary');
    await tab(win, 'path');
    await win.locator(`${RES} [data-track-unit="°"] canvas`).waitFor({ timeout: 10000 });
  });

  it('2B tarama: 3B enerji yüzeyi döner, düğüm geometriyi açar, kaydedilir', async () => {
    const { win } = ctx;
    await run(win, { method: 'gfn2', jobType: 'scan', scanMode: 'rigid', scanCoords: [
      { type: 'distance', atoms: [0, 1], start: 1.2, end: 2.0, points: 5 }, { type: 'angle', atoms: [0, 1, 2], start: 90, end: 130, points: 4 }] });
    await tab(win, 'path');
    await win.click(`${RES} [data-scan-view="3d"]`);
    const cv = win.locator(`${RES} .calc-surf3d canvas`);
    await cv.scrollIntoViewIfNeeded();
    const b = await cv.boundingBox();
    const px = () => win.evaluate(() => document.querySelector('#calc-results .calc-surf3d canvas').toDataURL().length);
    const p0 = await px();
    await win.mouse.move(b.x + 200, b.y + 150); await win.mouse.down(); await win.mouse.move(b.x + 260, b.y + 170, { steps: 3 }); await win.mouse.up();
    assert.notEqual(await px(), p0, 'sürükleyince döndü');
    for (const v of ['wire', 'bars', 'both']) await win.selectOption(`${RES} [data-scan-opt="style"]`, v);
    // Bir düğüme rastlayana dek ızgara boyunca tıkla
    let cap = '';
    for (let y = 60; y < b.height - 60 && !/Å · .*°/.test(cap); y += 14) for (let x = 80; x < b.width - 120 && !/Å · .*°/.test(cap); x += 28) {
      await win.mouse.click(b.x + x, b.y + y);
      cap = await win.evaluate(() => (document.querySelector('.calc-pl-caption') || {}).textContent || '');
    }
    assert.match(cap, /Å · .*° · ΔE/);
  });

  it('titreşim: elle yer değiştirme, dipol türevi oku; GIF, MP4 ve PNG kareleri', async () => {
    const { win } = ctx;
    await run(win, { method: 'gfn2', jobType: 'optfreq', charge: 0, mult: 1 });
    await tab(win, 'vib');
    await win.locator(`${RES} .calc-modes tbody tr`).nth(3).click();
    await win.check(`${RES} [data-vib="dipole"]`);
    await win.evaluate(() => { document.querySelector('#calc-results .calc-vib-shift').open = true; });
    await win.locator(`${RES} [data-vib="shift"]`).evaluate((el) => { el.value = '0.4'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    assert.match(await win.locator('.calc-pl-caption').innerText(), /Mod 4 · .*\+0,40 Å/);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-anim-'));
    await ctx.app.evaluate(({ dialog }, d) => { dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: `${d}/${String(o.defaultPath).split(/[\\/]/).pop()}` }); }, dir);
    await win.click(`${RES} [data-vib="shift-xyz"]`);
    const save = async (sel, format, extra = {}) => {
      await win.click(sel);
      const d = win.locator('dialog.calc-anim-dlg');
      await d.waitFor();
      await d.locator('[data-anim="format"]').selectOption(format);
      for (const [k, v] of Object.entries(extra)) await d.locator(`[data-anim="${k}"]`).fill(String(v));
      await d.locator('[data-anim="save"]').click();
      await d.waitFor({ state: 'detached', timeout: 30000 });
    };
    await save(`${RES} [data-vib="save"]`, 'gif', { period: 8, width: 240 });
    await save(`${RES} [data-vib="save"]`, 'png', { period: 8, width: 240 });
    const types = await win.evaluate(() => M3D.GIF.videoTypes());
    if (types.includes('mp4')) await save(`${RES} [data-vib="save"]`, 'mp4', { period: 8, width: 240, reps: 1 });
    assert.match(await win.locator('.calc-pl-caption').innerText(), /\+0,40 Å/, 'kayıttan sonra elle ayarlanan yapı geri gelir');
    await win.click('#calc-vib-play');
    await win.click('#calc-vib-play');
    await tab(win, 'steps');
    await save('[data-player="save"]', 'xyz', { step: 2 });
    await save('[data-player="save"]', 'gif', { width: 240 });
    const got = fs.readdirSync(dir).sort((x, y) => fs.statSync(path.join(dir, x)).mtimeMs - fs.statSync(path.join(dir, y)).mtimeMs);
    const read = (re) => fs.readFileSync(path.join(dir, got.find((x) => re.test(x))));
    assert.deepEqual(got.map((x) => x.split('.').pop()), ['xyz', 'gif', 'zip', ...(types.includes('mp4') ? ['mp4'] : []), 'xyz', 'gif'], got.join(', '));
    assert.equal(read(/mod4\.gif$/).toString('latin1', 0, 6), 'GIF89a');
    assert.equal(read(/zip$/).toString('latin1', 0, 2), 'PK');
    if (types.includes('mp4')) { const m = read(/mp4$/); assert.equal(m.toString('latin1', 4, 8), 'ftyp'); assert.equal(m.readUInt32BE(m.indexOf('stsz') + 12), 8, 'periyottaki 8 kare de yazıldı'); }
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('yüzeyler: perdeleme yoğunluğu, giydirme ve renk ölçeği, tek lob, kesme, elle ızgara, kovuk, 3B kontur', async () => {
    const { win } = ctx;
    await run(win, { method: 'dft', functional: 'b3lyp', basis: '6-31g*', jobType: 'nmr', charge: 0, mult: 1 });
    await tab(win, 'surf');
    const box = win.locator(`${RES} .calc-cube-choices`);
    await box.waitFor();
    for (const v of await box.locator('input').evaluateAll((a) => a.map((x) => x.value))) await box.locator(`input[value="${v}"]`).setChecked(['homo', 'density', 'rdg', 'cavity'].includes(v));
    await win.selectOption(`${RES} select[aria-label="Izgara çözünürlüğü"]`, 'custom');
    await win.fill(`${RES} [data-surf=spacing]`, '0.7');
    assert.match(await win.locator(`${RES} [data-surf=grid-note]`).innerText(), /milyon nokta/);
    await win.selectOption(`${RES} [data-surf=shield]`, '1');
    // Satırlar belirir belirmez (küpler henüz yüklenirken) kullanıcı yoğunluğu da açar: seçimi ezilmez
    await win.evaluate((q) => {
      const mo = new MutationObserver(() => {
        const cb = document.querySelector(`${q} .calc-surf-row[data-name="cube-density.cube"] input[type=checkbox]`);
        if (cb) { mo.disconnect(); cb.click(); }
      });
      mo.observe(document.querySelector(q), { childList: true, subtree: true });
    }, RES);
    await win.click(`${RES} button:has-text("Üret")`);
    const row = (n) => win.locator(`${RES} .calc-surf-row[data-name="${n}"]`);
    await row('cube-shield_1.cube').waitFor({ timeout: 40000 });
    await win.locator(`${RES} .calc-cavity`).waitFor();
    await row('cube-shield_1.cube').locator('.calc-surf-range').waitFor(); // son küp de yüklendi
    assert.deepEqual(await win.evaluate(() => M3D.calcCtl.scene().surfaces.map((x) => x.kind).sort()), ['density', 'orbital']);
    assert.ok(await row('cube-homo.cube').locator('input[type=checkbox]').isChecked());
    await row('cube-density.cube').locator('input[type=checkbox]').uncheck();
    // Tek lob
    await win.waitForFunction(() => M3D.calcCtl.scene().shapes === 2);
    await row('cube-homo.cube').locator('[data-surf=lobe]').selectOption('pos');
    await win.waitForFunction(() => M3D.calcCtl.scene().shapes === 1);
    // Yoğunluk yüzeyi perdeleme yoğunluğuyla renklenir; aralık yüzeydeki değerlerden gelir ve elle değişir
    await row('cube-homo.cube').locator('input[type=checkbox]').uncheck();
    await row('cube-density.cube').locator('input[type=checkbox]').check();
    await row('cube-density.cube').locator('[data-surf=map]').selectOption('cube-shield_1.cube');
    await win.waitForFunction(() => { const s = M3D.calcCtl.scene().surfaces[0]; return s && s.range && s.range[0] === -s.range[1] && s.range[2] === 'rwb'; });
    assert.match(await row('cube-density.cube').locator('.calc-map-stats').innerText(), /Yüzeyde en az -.*en çok 0/);
    await row('cube-density.cube').locator('[data-surf=hi]').fill('0.03');
    await row('cube-density.cube').locator('[data-surf=hi]').press('Tab');
    await win.waitForFunction(() => M3D.calcCtl.scene().surfaces[0].range[1] === 0.03);
    // Zayıf etkileşim yüzeyi kendiliğinden λ₂ işaretiyle renklenir
    await row('cube-density.cube').locator('input[type=checkbox]').uncheck();
    await row('cube-rdg.cube').locator('input[type=checkbox]').check();
    await win.waitForFunction(() => { const s = M3D.calcCtl.scene().surfaces[0]; return s && s.kind === 'rdg' && s.range && s.range[0] === -0.04 && s.range[2] === 'bwr'; });
    // Kesme
    const slab = (await scene(win)).slab;
    await win.locator(`${RES} [data-clip=near]`).evaluate((el) => { el.value = '50'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await win.waitForFunction((n) => { const s = M3D.calcCtl.scene(); return s.clip && s.slab.near > n && Math.abs(s.slab.near) < 0.01; }, slab.near);
    await win.click(`${RES} .calc-clip button`);
    await win.waitForFunction((n) => M3D.calcCtl.scene().slab.near === n, slab.near);
    // Kovuk
    await win.check(`${RES} [data-cavity=on]`);
    for (const st of ['points', 'wire', 'transparent', 'solid']) {
      await win.selectOption(`${RES} [data-cavity=style]`, st);
      await win.waitForFunction((x) => { const c = M3D.calcCtl.scene().cavity; return c && c.style === x && c.shapes > 0; }, st);
    }
    await win.selectOption(`${RES} [data-cavity=color]`, 'charge');
    await win.locator(`${RES} .calc-cavity .calc-map-bar`).waitFor();
    await win.uncheck(`${RES} [data-cavity=on]`);
    // Kontur düzlemi: dik vektör, elle düzeyler, 3B sahne
    await win.selectOption(`${RES} select[aria-label="Kesit alınacak hacim verisi"]`, 'cube-homo.cube');
    await win.selectOption(`${RES} select[aria-label="Kesit düzlemi"]`, 'normal');
    await win.fill(`${RES} [data-contour=normal]`, '1,0,1');
    await win.fill(`${RES} [data-contour=levels]`, '±0.02 ±0.1');
    await win.check(`${RES} [data-contour=in3d]`);
    await win.waitForFunction(() => { const p = M3D.calcCtl.scene().plane; return p && p.segs > 10 && p.shapes >= 5; });
    assert.ok(await win.locator(`${RES} .calc-contour svg`).count());
    await win.fill(`${RES} [data-contour=levels]`, 'abc');
    await win.click(`${RES} .calc-contour-panel button:has-text("Çiz")`);
    await win.locator(`${RES} .calc-contour-panel`).getByText('Eş değer listesi sayılardan').waitFor();
    await win.uncheck(`${RES} [data-contour=in3d]`);
  });

  it('atom ve bağ özellikleri: NMR kayması rengi, elle aralık, H toplama, bağ etiketleri, kuvvet ve dipol okları', async () => {
    const { win } = ctx;
    await run(win, { method: 'dft', functional: 'b3lyp', basis: '6-31g*', jobType: 'nmr', charge: 0, mult: 1, props: ['hirshfeld', 'wiberg', 'multipoles', 'cdft'] });
    await tab(win, 'charges');
    const P = `${RES} .calc-props3d`;
    await win.selectOption(`${P} [data-prop=key]`, 'nmr:shift');
    await win.check(`${P} [data-prop=labels]`);
    await win.check(`${P} [data-prop=colors]`);
    await win.waitForFunction(() => { const s = M3D.calcCtl.scene(); return s.atomLabels && s.atomColors && new Set(s.atomColors).size > 2; });
    const c0 = (await scene(win)).atomColors;
    await win.selectOption(`${P} [data-prop=range]`, 'manual');
    await win.fill(`${P} [data-prop=hi]`, '5');
    await win.press(`${P} [data-prop=hi]`, 'Tab');
    await win.waitForFunction((c) => JSON.stringify(M3D.calcCtl.scene().atomColors) !== c, JSON.stringify(c0));
    await win.selectOption(`${P} [data-prop=key]`, 'hirshfeld');
    await win.check(`${P} [data-prop=fold]`);
    await win.waitForFunction(() => M3D.calcCtl.scene().atomLabels.filter((x) => x == null).length === 10);
    await win.check(`${P} [data-prop=bondLabels]`);
    await win.check(`${P} [data-prop=bondColors]`);
    await win.waitForFunction(() => M3D.calcCtl.scene().bonds === 15);
    await win.check(`${P} [data-prop=bondH]`);
    await win.waitForFunction(() => M3D.calcCtl.scene().bonds === 25);
    await tab(win, 'elec');
    await win.locator(`${RES} label:has-text("Sahnede ok") input`).check();
    await win.selectOption(`${RES} [data-mu=origin]`, 'centroid');
    await win.check(`${RES} [data-mu=flip]`);
    await win.waitForFunction(() => { const d = M3D.calcCtl.scene().dipole; return d && d.origin === 'centroid' && d.flip; });
    await run(win, { method: 'gfn2', jobType: 'optfreq', charge: 0, mult: 1 });
    await tab(win, 'charges');
    await win.check(`${P} [data-prop=forces]`);
    await win.waitForFunction(() => M3D.calcCtl.scene().vectors > 5);
  });

  it('çoklu spektrum: iki hesap ve deney dosyası tek grafikte; ağırlık, Boltzmann payı, birleşik eğri, kayıt', async () => {
    const { win } = ctx;
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'hf', basis: 'sto-3g', jobType: 'freq' }));
    await run(win, { method: 'hf', basis: 'sto-3g', jobType: 'freq' });
    await run(win, { method: 'hf', basis: '3-21g', jobType: 'freq' });
    await tab(win, 'vib');
    await win.locator(`${RES} button:has-text("Spektrumları birleştir")`).click();
    const D = win.locator('.calc-specmix-dlg');
    await D.locator('canvas').waitFor({ timeout: 15000 });
    assert.equal(await D.locator('.calc-mix-row').count(), 1);
    await D.locator('[data-mix-o="add"]').selectOption('*');
    await win.waitForFunction(() => document.querySelectorAll('.calc-mix-row').length >= 2);
    const n = await D.locator('.calc-mix-row').count();
    assert.match(await D.locator('.calc-mix-pct').first().textContent(), /%/);
    await D.locator('[data-mix="weight"]').first().fill('3');
    await D.locator('[data-mix="weight"]').first().dispatchEvent('change');
    assert.equal((await D.locator('.calc-mix-pct').first().textContent()).trim(), `${(300 / (n + 2)).toFixed(1).replace('.', ',')} %`);
    await D.locator('[data-mix-o="file"]').setInputFiles({ name: 'deney.csv', mimeType: 'text/csv', buffer: Buffer.from(`cm-1,abs\n${Array.from({ length: 300 }, (_, i) => `${600 + 10 * i},${Math.exp(-(((i - 100) / 6) ** 2)).toFixed(5)}`).join('\n')}\n`) });
    await win.waitForFunction((k) => document.querySelectorAll('.calc-mix-row').length === k + 1, n);
    assert.match(await D.locator('[role=status]').textContent(), /benzerliği: -?\d/);
    await D.locator('[data-mix-o="boltzmann"]').click();
    const w = await D.locator('[data-mix="weight"]').evaluateAll((a) => a.map((x) => Number(x.value)));
    assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-3, w.join(' '));
    const file = path.join(ctx.dir || require('node:os').tmpdir(), 'spektrumlar.csv');
    await ctx.app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, file);
    await D.locator('.calc-export button:has-text("CSV")').click();
    await win.waitForTimeout(500);
    const csv = require('node:fs').readFileSync(file, 'utf8');
    assert.match(csv.split('\n')[0], /Birleşik/);
    await D.locator('button:has-text("Kapat")').click();
    await win.waitForFunction(() => !document.querySelector('.calc-specmix-dlg'));
  });

  it('izotopologlar: ²H ve ¹³C kümeleri yan yana; kayma ve ZPE farkı, ortak spektrum, CSV', async () => {
    const { win } = ctx;
    await run(win, { method: 'hf', basis: 'sto-3g', jobType: 'freq' });
    await tab(win, 'vib');
    const C = win.locator(`${RES} .calc-iso-cmp`);
    await C.locator('summary').click();
    await C.locator('[data-iso="H"]').click();
    await C.locator('.calc-iso-table').waitFor({ timeout: 20000 });
    await C.locator('[data-iso="text"]').fill('C:13');
    await C.locator('[data-iso="add"]').click();
    await win.waitForFunction(() => document.querySelectorAll('.calc-iso-cmp .calc-iso-table thead th').length === 6);
    const row = await C.locator('.calc-iso-table tbody tr').nth(await C.locator('.calc-iso-table tbody tr').count() - 2).locator('td').allTextContents();
    assert.match(row[2], /^−/, `ağır izotopta ZPE düşer (${row})`);
    const names = await win.evaluate(() => document.querySelectorAll('.calc-iso-cmp canvas').length);
    assert.equal(names, 1);
    const got = await win.evaluate(() => new Promise((resolve) => {
      const b = [...document.querySelectorAll('.calc-iso-cmp .calc-export button')].find((x) => x.textContent === 'CSV');
      resolve(!!b);
    }));
    assert.ok(got);
    await C.locator('.calc-track-chip button').first().click();
    await win.waitForFunction(() => document.querySelectorAll('.calc-iso-cmp .calc-iso-table thead th').length === 4);
  });
});
