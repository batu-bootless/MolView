'use strict';
/* Konformer araması (js/calc-conformers.js): seçenekler, doğrulama, maliyet, şablon süzme; Boltzmann matematiği,
 * topluluk spektrumu = ağırlıklı toplam, NMR ortalaması, CSV ve XYZ okuma; kimya motorundan başlangıçlar. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('../../js/data/basis-table.js');
require('../../js/data/isotopes.js');
require('../../js/qm-units.js');
require('../../js/thermo.js');
const SP = require('../../js/spectrum.js');
const XE = require('../../js/calc-excited.js');
const C = require('../../js/calc-conformers.js');
const S = require('../../js/calc-setup.js');
const D = require('../../js/calc-data.js');
const RM = require('../../js/qm-io/route-map.js');
const { validateJob } = require('../../electron/qm/jobs');

const BUTANE = { atoms: [['C', 0, 0, 0], ['C', 1.268, 0.857, 0], ['C', 2.537, 0, 0], ['C', 3.805, 0.857, 0], ['H', -0.9, 0.62, 0], ['H', 0, -0.64, 0.89], ['H', 0, -0.64, -0.89], ['H', 1.27, 1.5, 0.88], ['H', 1.27, 1.5, -0.88],
  ['H', 2.54, -0.64, 0.88], ['H', 2.54, -0.64, -0.88], ['H', 4.7, 0.23, 0], ['H', 3.8, 1.5, 0.89], ['H', 3.8, 1.5, -0.89]], charge: 0, mult: 1, title: 'Bütan' };
const model = (o = {}) => ({ ...S.defaultModel(), jobType: 'conformers', method: 'gfn2', charge: 0, mult: 1, ...o });
const DFT = { method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-svp' };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} ≠ ${b} (±${tol})`);

/** İki konformerli örnek sonuç. */
function record({ achiral = true, T = 298.15 } = {}) {
  const Eh = 627.5094740631;
  const row = (id, dE, dG, g, k) => ({
    id, E_Eh: -10 + dE / Eh, dE_kcal: dE, G_Eh: -9.9 + dG / Eh, dG_kcal: dG, g, weight: 0.5, rmsd: k * 0.7, imaginary: 0, dihedrals: [180 - 115 * k],
    ir: { freqs_cm: [-20, 500 + 50 * k, 1500], ir_kmmol: [1, 20, 40 + 10 * k], raman_activity: [1, 3, 4], vcd_rot: [0, 10 - 25 * k, -4] },
    uv: [{ E_eV: 5 + 0.4 * k, f: 0.1, R: 5 }, { E_eV: 6.5, f: 0.3 + 0.1 * k, R: -3 * (k + 1) }],
    nmr: { shieldings: [{ atom: 0, el: 'C', iso: 170 + 4 * k, iso_avg: 170 + 4 * k, dia: 200, para: -30, principal: [1, 2, 3], aniso: 1 }, { atom: 1, el: 'H', iso: 30, iso_avg: 29 + k, dia: 25, para: 5, principal: [1, 2, 3], aniso: 1 }, { atom: 2, el: 'H', iso: 28, iso_avg: 29 + k, dia: 25, para: 3, principal: [1, 2, 3], aniso: 1 }],
      couplings: [{ i: 1, j: 2, nbonds: 2, J_Hz: -10, J_avg: -10 - 2 * k, K_SI: -0.8325 }] },
  });
  return { state: { id: 'x' }, result: { steps: [{ type: 'conformers', method_label: 'GFN2', atoms: [['C', 0, 0, 0], ['H', 1.1, 0, 0], ['H', -0.4, 1, 0]],
    conformers: { list: [row(1, 0, 0, 1, 0), row(2, 0.6, 0.3, 2, 1)], file: 'conformers.xyz', temperature: T, weights: 'E', achiral, starts: 9, rotors: [{ bond: [0, 1], atoms: [2, 0, 1, 1] }], stages: [], nmr: { refs: { H: { sigma: 31.7, delta: 0 } }, level_key: 'hf/sto-3g' } } }] } };
}

test('seçenekler: varsayılan, DFT inceltmesi, spektrumlar', () => {
  assert.deepEqual(C.stepOptions(model(), 'conformers'), { max_start: 200, window: 6, max_keep: 50, rmsd: 0.25, temperature: 298.15, rings: true, weights: 'E' });
  assert.deepEqual(C.stepOptions(model(), 'opt'), {});
  const o = C.stepOptions(model({ ...DFT, cfRefine: 'sp', cfTop: 5, cfRaman: true, cfUv: true, cfNmr: true, cfNmrJ: true, cfStates: 20, cfAmide: true, cfRings: false }), 'conformers');
  assert.deepEqual(o, { max_start: 200, window: 6, max_keep: 50, rmsd: 0.25, temperature: 298.15, rings: false, weights: 'E', amide: true, top: 5, refine: 'sp', freq: true, spectra: ['raman', 'uv', 'nmr'], nstates: 20, nmr_j: true });
  assert.deepEqual(C.stepOptions(model({ ...DFT, cfVcd: true }), 'conformers').spectra, ['vcd']);
  assert.equal(C.stepOptions(model({ ...DFT, cfVcd: true }), 'conformers').freq, true);
  // Yarı-ampirik düzeyde yalnız IR ortalanır; G ağırlığı frekans ister
  assert.deepEqual(C.stepOptions(model({ cfIr: true, cfUv: true, cfNmr: true }), 'conformers').spectra, ['ir']);
  assert.equal(C.stepOptions(model({ cfWeights: 'G' }), 'conformers').freq, true);
});

test('iş tanımı sürücü denetiminden geçer; doğrulama iletileri', () => {
  const spec = S.buildSpec(model(DFT), BUTANE);
  assert.deepEqual(spec.steps.map((s) => s.type), ['conformers']);
  assert.equal(spec.steps[0].options.refine, 'opt');
  assert.doesNotThrow(() => validateJob(spec));
  assert.deepEqual(S.validate(model(), BUTANE).errors, []);
  const e = (o, mol = BUTANE) => S.validate(model(o), mol).errors.map((x) => x.msg).join('|');
  assert.match(e({ cfMax: 0 }), /Başlangıç yapısı sayısı 1–5000 aralığında tam sayı olmalı/);
  assert.match(e({ cfRmsd: '' }), /RMSD eşiği 0,01–2/);
  assert.match(e({ cfUv: true }), /HF ya da DFT düzeyi gerektirir/);
  assert.match(e({ ...DFT, xc: 'r2scan', cfNmr: true }), /meta-GGA/);
  const w = S.validate(model(), { atoms: [['O', 0, 0, 0.117], ['H', 0, 0.757, -0.467], ['H', 0, -0.757, -0.467]], charge: 0, mult: 1 }).warnings.map((x) => x.code);
  assert.ok(w.includes('W_CONF_RIGID'), 'su katı');
});

test('dönebilir bağ sayımı ve süre tahmini', () => {
  assert.equal(C.rotorCount(BUTANE.atoms), 1);
  const benzene = Array.from({ length: 12 }, (_, k) => { const r = k < 6 ? 1.39 : 2.48; const t = (Math.PI * (k % 6)) / 3; return [k < 6 ? 'C' : 'H', r * Math.cos(t), r * Math.sin(t), 0]; });
  assert.equal(C.rotorCount(benzene), 0);
  const t = (o) => S.estimate(model(o), BUTANE, { threads: 4 }).seconds;
  assert.ok(t({}) > 0 && t({ ...DFT }) > t({ ...DFT, cfRefine: 'sp' }), 'iyileştirme tek noktadan uzun');
  assert.ok(t({ ...DFT, cfWeights: 'G' }) > t(DFT), 'frekans süreyi artırır');
});

test('şablonlar geçerli; kullanıcı şablonu süzülür', () => {
  for (const id of ['conf-gfn2', 'conf-dft']) {
    const m = S.applyTemplate(model(), D.TEMPLATES.find((x) => x.id === id));
    assert.deepEqual(S.validate(m, BUTANE).errors, [], id);
  }
  const c = S.cleanUserTemplate({ name: 'x', setup: { jobType: 'conformers', cfMax: 1e9, cfTop: 4, cfRefine: 'rm -rf', cfWeights: 'G', cfRings: 'evet' } }).setup;
  assert.deepEqual([c.cfMax, c.cfTop, c.cfRefine, c.cfWeights, c.cfRings], [undefined, 4, undefined, 'G', undefined]);
});

test('Boltzmann: ağırlık, ortalama, serbest enerji ve entropi', () => {
  const b = C.boltzmann([3, 3.7], 298.15, [1, 2]);
  const f = 2 * Math.exp(-0.7 / (1.987204259e-3 * 298.15));
  near(b.w[1], f / (1 + f), 1e-12);
  near(b.dG, -1.987204259e-3 * 298.15 * Math.log(1 + f), 1e-12);
  near(b.S, -1.987204259 * (b.w[0] * Math.log(b.w[0]) + b.w[1] * Math.log(b.w[1] / 2)), 1e-9);
  near(C.boltzmann([0, 5], 1).w[0], 1, 1e-12);
});

test('ağırlık türü: G yalnız hesaplandığı sıcaklıkta geçerli', () => {
  const xd = C.extract(record());
  assert.equal(C.weightsOf(xd, { basis: 'G' }).basis, 'G');
  assert.equal(C.weightsOf(xd, { basis: 'G', T: 350 }).basis, 'E');
  near(C.weightsOf(xd, { basis: 'G' }).w[1], C.boltzmann([0, 0.3], 298.15, [1, 2]).w[1], 1e-6);
  near(C.weightsOf(xd, { T: 350 }).w[1], C.boltzmann([0, 0.6], 350, [1, 2]).w[1], 1e-6);
});

test('topluluk spektrumu tek tek spektrumların ağırlıklı toplamıdır', () => {
  const xd = C.extract(record({ achiral: false }));
  const w = [0.7, 0.3];
  const L = xd.c.list;
  const ir = C.average(xd, 'ir', w, { fwhm: 12 });
  const one = (r) => SP.broaden([1, 2].map((k) => ({ x: r.ir.freqs_cm[k], y: SP.irEpsilon(r.ir.ir_kmmol[k]) })), { shape: 'lorentz', fwhm: 12, xmin: 0, xmax: ir.x[ir.x.length - 1], step: 1 }).y;
  const [a, b] = L.map(one);
  for (let i = 0; i < ir.x.length; i += 37) near(ir.y[i], 0.7 * a[i] + 0.3 * b[i], 1e-9, `IR ${i}`);
  assert.equal(ir.sticks.length, 4, 'sanal mod çizilmez');
  for (const kind of ['uv', 'ecd']) {
    const r = C.average(xd, kind, w, { sigma: 0.3 });
    const o = { sigma: 0.3, xmin: r.x[0], xmax: r.x[r.x.length - 1], points: r.x.length };
    const y = L.map((q) => XE[kind === 'uv' ? 'uvvis' : 'ecd'](q.uv.map((s) => ({ E_eV: s.E_eV, f: s.f, R_velocity: s.R })), o).y);
    const m = Math.max(...Array.from(r.y, Math.abs));
    for (let i = 0; i < r.x.length; i += 41) near(r.y[i], 0.7 * y[0][i] + 0.3 * y[1][i], 1e-9 * m, `${kind} ${i}`);
  }
});

test('akiral molekülde ECD yok; eksik spektrumlu konformerde paylar yeniden ölçeklenir', () => {
  assert.equal(C.extract(record()).has.ecd, false);
  assert.equal(C.extract(record({ achiral: false })).has.ecd, true);
  const rec = record();
  delete rec.result.steps[0].conformers.list[1].uv;
  const xd = C.extract(rec);
  const r = C.average(xd, 'uv', [0.7, 0.3]);
  near(r.coverage, 0.7, 1e-12);
  assert.deepEqual(r.parts.map((p) => p.w), [1]);
});

test('NMR ortalaması: değişim ortalamalı perdeleme ve J', () => {
  const n = C.averageNmr(C.extract(record()), [0.75, 0.25]);
  near(n.shieldings[0].iso, 171, 1e-9);
  near(n.shieldings[1].iso, 29.25, 1e-9);
  near(n.shieldings[2].iso, 29.25, 1e-9);
  near(n.couplings[0].J_Hz, -10.5, 1e-9);
  near(n.couplings[0].K_SI, -0.8325 * 1.05, 1e-9);
  assert.deepEqual([n.level_key, n.n, n.refs.H.sigma], ['hf/sto-3g', 2, 31.7]);
});

test('CSV, özet satırı, XYZ okuma, çakıştırma katmanı', () => {
  const xd = C.extract(record());
  const csv = C.conformersCSV(xd, C.weightsOf(xd)).split('\n');
  assert.match(csv[0], /^konformer,E_Eh,dE_kcal_mol,G_Eh,dG_kcal_mol,dejenerelik,agirlik,RMSD_A,"H3–C1–H2–H2"$/);
  assert.match(csv[2], /^2,-9\.99904\d+,0\.6,/);
  assert.match(C.summaryLine(xd, 'kcal/mol'), /^2 konformer \(9 başlangıçtan\); en kararlının payı % 58, ikincisi 0,60 kcal\/mol yukarıda$/);
  const fr = C.parseXYZ('3\nkonformer 1\nC 0 0 0\nH 1 0 0\nH 0 1 0\n3\nkonformer 2\nC 0 0 1\nH 1 0 1\nH 0 1 1\n', 3);
  assert.deepEqual(fr.length === 2 && fr[1][2], ['H', 0, 1, 1]);
  const ov = C.overlayOf({ symbols: ['C', 'O', 'H', 'H'], xyz: [[0, 0, 0], [1.42, 0, 0], [1.8, 0.88, 0], [-0.4, 1, 0]] }, [[['C', 0, 0, 0], ['O', 1.42, 0, 0], ['H', 1.8, 0.88, 0], ['H', -0.4, 1, 0]]], [0]);
  assert.deepEqual(ov[0].bonds, [[0, 1], [1, 2]], 'karbona bağlı H çizilmez');
});

test('harici program girdisi: karşılığı olmayan iş türü tek noktaya dönüşmez', () => {
  for (const jobType of ['conformers', 'neb', 'epr', 'md', 'casscf']) assert.ok(RM.modelToRoute(model({ ...DFT, jobType })).unsupported.some((u) => /iş türü/.test(u.msg)), jobType);
  assert.ok(!RM.modelToRoute(model({ ...DFT, disp: 'none', jobType: 'optfreq' })).unsupported.length);
});

test('kimya motorundan başlangıç yapıları: atom sırası ve bağlar korunur', { skip: !fs.existsSync(path.join(__dirname, '../../vendor/openchemlib/openchemlib.js')) }, async () => {
  const Core = require('../../js/chem-core.js');
  const OCL = await import('../../vendor/openchemlib/openchemlib.js');
  OCL.Resources.register(JSON.parse(fs.readFileSync(path.join(__dirname, '../../vendor/openchemlib/resources.json'), 'utf8')));
  const { molblock } = Core.to3D(OCL, 'CCCCCO');
  const L = molblock.split('\n');
  const n = parseInt(L[3].slice(0, 3), 10);
  const nb = parseInt(L[3].slice(3, 6), 10);
  const bonds = L.slice(4 + n, 4 + n + nb).map((l) => [parseInt(l.slice(0, 3), 10) - 1, parseInt(l.slice(3, 6), 10) - 1]);
  const el = L.slice(4, 4 + n).map((l) => l.slice(31, 34).trim());
  const r = Core.conformers(OCL, molblock, { count: 12 });
  assert.ok(r.coords.length > 3, `${r.coords.length} konformer`);
  for (const x of r.coords) {
    assert.equal(x.length, n);
    for (const [a, b] of bonds) {
      const d = Math.hypot(...[0, 1, 2].map((k) => x[a][k] - x[b][k]));
      const h = el[a] === 'H' || el[b] === 'H';
      assert.ok(d > (h ? 0.85 : 1.3) && d < (h ? 1.2 : 1.65), `${el[a]}${a}–${el[b]}${b} ${d}`);
    }
  }
});

test('VCD ortalaması: akiral toplulukta yok, kiralde dönme şiddetleri paylarıyla toplanır', () => {
  assert.equal(C.extract(record()).has.vcd, false);
  const xd = C.extract(record({ achiral: false }));
  assert.equal(xd.has.vcd, true);
  const r = C.average(xd, 'vcd', [0.75, 0.25], { fwhm: 10, scale: 1 });
  assert.equal(r.xUnit, 'cm-1');
  const f = 4e-44 / 9.184e-39;
  const want = f * (0.75 * (500 * 10 - 1500 * 4) + 0.25 * (550 * -15 - 1500 * 4));
  near(r.sticks.reduce((a, s) => a + s.y, 0), want, 1e-9);
  const at = (x) => r.y[Math.round(x)];
  assert.ok(at(500) > 0 && at(550) < 0 && at(1500) < 0, 'işaretler korunur');
  assert.match(S.validate(model({ ...DFT, cfVcd: true, hessian: 'numeric' }), BUTANE).errors.map((x) => x.msg).join('|'), /VCD analitik ikinci türev/);
});

test('enerji grafiği serileri: tabloyla aynı birim, eksik ΔG boş kalır', () => {
  const list = [{ id: 1, dE_kcal: 0, dG_kcal: 0 }, { id: 2, dE_kcal: 0.6, dG_kcal: null }, { id: 3, dE_kcal: 1.9, dG_kcal: 1.5 }];
  const e = C.energySeries(list, false, 1);
  assert.deepEqual(e.map((s) => [s.name, s.x, s.y]), [['ΔE', [1, 2, 3], [0, 0.6, 1.9]]]);
  const g = C.energySeries(list, true, 4.184);
  assert.deepEqual(g.map((s) => s.name), ['ΔE', 'ΔG']);
  near(g[0].y[2], 1.9 * 4.184, 1e-12);
  assert.ok(Number.isNaN(g[1].y[1]), 'frekansı olmayan konformer 0 sayılmaz');
});
