'use strict';
/*
 * Yayın sahnesi (uçtan uca): koyu yuvarlak geçişli zemin, ekran pikseliyle çizilen ana çizgi, yayın biçemi
 * (kalın kurdele, beyaz karbonlu ligand) ve saydam yüzeyde cam malzeme.
 *   js/view-menus.js   "Yayın sahnesi (koyu)" ve "Yayın biçemi" (kip menüsü)
 *   js/render-fx.js    edge (ana çizgi) ve vig (sahne zemini) geçişleri
 *   js/viewer.js       'sahne' zemini, pub durumu
 *   js/render-material.js  cam: saydam örgü derinliğe yazmaz, kenarda örtücülük
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { ribbon, ROOT, launch, waitForTitle, idle, viewerHash } = require('./harness');

const PDB = path.join(ROOT, 'tests/fixtures/ix-3poz.pdb');

describe('Yayın sahnesi', { timeout: 300000 }, () => {
  let ctx;
  const ev = (fn, arg) => ctx.win.evaluate(fn, arg);
  before(async () => {
    ctx = await launch({ offline: true });
    await idle(ctx.win);
    await ctx.win.setInputFiles('#file-input', PDB);
    await waitForTitle(ctx.win, 'ix-3poz');
    await idle(ctx.win);
  });
  after(async () => { if (ctx) await ctx.app.close(); });

  /** Sahnenin görünen görüntüsünden bir noktanın parlaklığı (0–255); x, y: 0–1. */
  const lum = (x, y) => ev(([px, py]) => {
    const { canvas } = M3D.viewer.capture({ copy: true });
    const g = canvas.getContext('2d') || (() => { const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height; const k = c.getContext('2d'); k.drawImage(canvas, 0, 0); return k; })();
    const d = g.getImageData(Math.floor(px * (canvas.width - 1)), Math.floor(py * (canvas.height - 1)), 1, 1).data;
    return 0.2126 * d[0] + 0.7152 * d[1] + 0.0722 * d[2];
  }, [x, y]);
  /** Ligand (su ve iyon dışı yabancı grup) karbonunun ve bir kurdele atomunun 3B biçemi. */
  const styles = () => ev(() => {
    const m = M3D.viewer.v.getModel();
    const lig = m.selectedAtoms({}).find((a) => a.hetflag && a.elem === 'C' && a.resn !== 'HOH');
    const prot = m.selectedAtoms({}).find((a) => !a.hetflag && a.atom === 'CA');
    return { lig: lig && lig.style.stick && lig.style.stick.colorscheme, thick: prot && prot.style.cartoon && prot.style.cartoon.thickness };
  });

  it('kip menüsündeki "Yayın sahnesi (koyu)" zemini, çizgiyi ve biçemi birlikte kurar', async () => {
    const { win } = ctx;
    assert.deepEqual(await styles(), { lig: 'greenCarbon', thick: undefined }, 'başlangıçta kitaplığın biçemi');
    await ribbon(win, 'mode');
    await win.waitForSelector('.ts-pop-mode:not([hidden])');
    await win.click('.ts-pop button:has-text("Yayın sahnesi (koyu)")');
    await idle(win);
    const s = await ev(() => {
      const v = M3D.viewer;
      return { bg: v.state.bg, fx: v.state.fx, pub: v.state.pub, color: v.state.color, rep: v.state.rep, edge: v.rfx.edge() };
    });
    assert.deepEqual(s, { bg: 'sahne', fx: 'both', pub: true, color: 'chain', rep: 'cartoon', edge: true });
    assert.deepEqual(await styles(), { lig: 'whiteCarbon', thick: 0.7 });
    // Yuvarlak geçiş: kenar ortadan koyu, ikisi de koyu tonda
    const edge = await lum(0.005, 0.005);
    const mid = await lum(0.5, 0.015);
    assert.ok(edge < mid && mid < 90, `zemin: köşe ${edge}, üst orta ${mid}`);
    await win.keyboard.press('Escape');
  });

  it('ana çizgi ekran uzayında çizilir ve koyuluğu ayarlanır', async () => {
    const { win } = ctx;
    const on = await viewerHash(win);
    await ev(() => M3D.viewer.rfx.set({ edgeStrength: 0 }, { keep: false }));
    await idle(win);
    const off = await viewerHash(win);
    assert.notEqual(on, off, 'çizgi görüntüyü değiştirmedi');
    assert.equal(await ev(() => M3D.viewer.rfx.edge()), false);
    await ev(() => M3D.viewer.rfx.set({ edgeStrength: 85 }, { keep: false }));
    await idle(win);
    assert.equal(await viewerHash(win), on, 'aynı ayar aynı görüntüyü verir');
  });

  it('"Yayın biçemi" kapatılınca kurdele ve ligand kitaplığın biçemine döner', async () => {
    const { win } = ctx;
    await ribbon(win, 'mode');
    await win.waitForSelector('.ts-pop-mode:not([hidden])');
    await win.click('.ts-pop button[role="checkbox"]:has-text("Yayın biçemi")');
    await idle(win);
    assert.equal(await ev(() => M3D.viewer.state.pub), false);
    assert.deepEqual(await styles(), { lig: 'greenCarbon', thick: undefined });
    await win.keyboard.press('Escape');
    await ev(() => M3D.viewer.set({ pub: true }));
    await idle(win);
  });

  it('saydam yüzey camdır: derinliğe yazmaz, "Mat" malzemede kitaplığın ayarı döner', async () => {
    const { win } = ctx;
    await ev(() => M3D.viewer.set({ surface: 'MS', surfaceOpacity: 0.4 }));
    await win.waitForFunction(() => M3D.viewer.surf.id != null && document.querySelector('#loading').hidden, null, { timeout: 60000 });
    await idle(win);
    const dw = () => ev(() => {
      const out = [];
      const seen = new Set();
      (function walk(o) {
        if (!o || seen.has(o)) return;
        seen.add(o);
        for (const m of [].concat(o.material || [])) if (m && m.transparent && m.opacity < 0.995) out.push(m.depthWrite);
        for (const c of o.children || []) walk(c);
      })(M3D.viewer.v.scene);
      return out;
    });
    const glass = await dw();
    assert.ok(glass.length > 0 && glass.every((x) => x === false), `cam: ${glass}`);
    await ev(() => { M3D.viewer.quality.set({ material: 'mat' }, { keep: false }); M3D.viewer.v.render(); });
    await idle(win);
    const plain = await dw();
    assert.ok(plain.length > 0 && plain.every((x) => x === true), `mat: ${plain}`);
    await ev(() => { M3D.viewer.quality.set({ material: 'parlak' }, { keep: false }); M3D.viewer.set({ surface: 'none' }); });
    await idle(win);
  });

  it('"Yayın sahnesi ve cam yüzey": her zincire yumuşak cam zarf, kapatılınca şekiller kalkar', async () => {
    const { win } = ctx;
    const chains = await ev(() => new Set(M3D.viewer.atoms.filter((a) => !a.hetflag && !/^(H|D)$/.test(a.elem)).map((a) => a.chain)).size);
    await ribbon(win, 'mode');
    await win.waitForSelector('.ts-pop-mode:not([hidden])');
    const before = await viewerHash(win);
    await win.click('.ts-pop button:has-text("Yayın sahnesi ve cam yüzey")');
    await win.waitForFunction(() => Array.isArray(M3D.viewer.surf.id) && document.querySelector('#loading').hidden, null, { timeout: 60000 });
    await idle(win);
    const s = await ev(() => {
      const v = M3D.viewer;
      const mats = [];
      for (const sh of v.surf.id) {
        const seen = new Set();
        (function walk(o) {
          if (!o || seen.has(o)) return;
          seen.add(o);
          for (const m of [].concat(o.material || [])) if (m && typeof m.opacity === 'number') mats.push({ op: m.opacity, dw: m.depthWrite, side: m.side });
          for (const c of o.children || []) walk(c);
        })(sh.shapeObj);
      }
      return { surface: v.state.surface, op: v.state.surfaceOpacity, shapes: v.surf.id.length, mats, select: document.querySelector('#surface-type').value };
    });
    assert.equal(s.surface, 'GLASS');
    assert.equal(s.op, 0.5);
    assert.equal(s.select, 'GLASS', 'paneldeki yüzey seçicisi eşitlenir');
    assert.equal(s.shapes, chains, 'zincir başına bir zarf');
    assert.ok(s.mats.length >= chains && s.mats.every((m) => m.op > 0.1 && m.op < 0.25 && m.dw === false && m.side === 0), JSON.stringify(s.mats));
    assert.notEqual(await viewerHash(win), before, 'cam yüzey görüntüyü değiştirmedi');
    await win.keyboard.press('Escape');
    // Opaklık değişince zarf yeniden kurulur; kapatılınca şekiller kalkar
    await ev(() => M3D.viewer.set({ surfaceOpacity: 1 }));
    await win.waitForFunction(() => Array.isArray(M3D.viewer.surf.id) && document.querySelector('#loading').hidden, null, { timeout: 60000 });
    await ev(() => M3D.viewer.set({ surface: 'none' }));
    await idle(win);
    const left = await ev(() => ({ id: M3D.viewer.surf.id, shapes: M3D.viewer.v.shapes.filter(Boolean).length }));
    assert.deepEqual(left, { id: null, shapes: 0 });
  });

  it('zemin seçicisinde ve ayarlarda "Sahne" vardır; açık zemine dönülebilir', async () => {
    const { win } = ctx;
    assert.equal(await win.locator('[data-bg="sahne"]').count(), 1);
    assert.equal(await win.locator('select[name="background"] option[value="sahne"]').count(), 1);
    await ev(() => M3D.viewer.set({ bg: 'celik' }));
    await idle(win);
    assert.ok((await lum(0.005, 0.005)) > 60, 'çelik zemin açık');
    assert.deepEqual(ctx.errors, []);
  });
});
