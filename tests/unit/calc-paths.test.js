'use strict';
/*
 * Tepkime yolları ve dinamik (js/calc-paths.js): atom listesi okuma, iç koordinat ölçümü, iş tanımına giden
 * seçenekler (calc-setup buildSpec ile), doğrulama, sonuçtan ve canlı olaylardan yol verisi, enerji diyagramı,
 * taramadan engelli dönücü girdisi.
 */
const test = require('node:test');
const assert = require('node:assert/strict');

require('../../js/data/basis-table.js');
require('../../js/data/isotopes.js');
require('../../js/qm-units.js');
require('../../js/thermo.js');
require('../../js/calc-data.js');
const S = require('../../js/calc-setup.js');
const P = require('../../js/calc-paths.js');
require('../../js/builder3d.js');
const { validateJob } = require('../../electron/qm/jobs');

const WATER = { atoms: [['O', 0, 0, 0.1173], ['H', 0, 0.7572, -0.4692], ['H', 0, -0.7572, -0.4692]], charge: 0, mult: 1, title: 'Su' };
const ETHANE = { atoms: [['C', 0, 0, 0.7646], ['C', 0, 0, -0.7646], ['H', 1.0188, 0, 1.1604], ['H', -0.5094, 0.8823, 1.1604],
  ['H', -0.5094, -0.8823, 1.1604], ['H', -1.0188, 0, -1.1604], ['H', 0.5094, -0.8823, -1.1604], ['H', 0.5094, 0.8823, -1.1604]], charge: 0, mult: 1, title: 'Etan' };
const model = (o) => ({ ...S.defaultModel(), method: 'gfn2', ...o });
const msgs = (v) => v.errors.map((e) => e.msg).join(' | ');

test('parseAtoms: 1 tabanlı liste, aralık, hatalar', () => {
  assert.deepEqual(P.parseAtoms('1 2,3', 5).atoms, [0, 1, 2]);
  assert.deepEqual(P.parseAtoms('2-4', 5).atoms, [1, 2, 3]);
  assert.match(P.parseAtoms('1 9', 5).error, /9\. atom yok/);
  assert.match(P.parseAtoms('1 1', 5).error, /iki kez/);
  assert.match(P.parseAtoms('a', 5).error, /atom numarası değil/);
  assert.match(P.parseAtoms('', 5).error, /girilmedi/);
  assert.equal(P.atomsText([0, 3]), '1 4');
});

test('measure: uzaklık, açı, dihedral', () => {
  assert.ok(Math.abs(P.measure(WATER.atoms, 'distance', [0, 1]) - 0.9572) < 1e-3);
  assert.ok(Math.abs(P.measure(WATER.atoms, 'angle', [1, 0, 2]) - 2 * Math.atan2(0.7572, 0.5865) * 180 / Math.PI) < 1e-6);
  // Etan çapraz: H2–C0–C1–H5 = 180°
  assert.ok(Math.abs(Math.abs(P.measure(ETHANE.atoms, 'dihedral', [2, 0, 1, 5])) - 180) < 0.01);
  assert.ok(Math.abs(Math.abs(P.measure(ETHANE.atoms, 'dihedral', [2, 0, 1, 6])) - 60) < 0.05);
});

test('buildSpec: tarama, geçiş durumu, bant, IRC ve MD adımları ve seçenekleri', () => {
  const coord = { type: 'dihedral', atoms: [2, 0, 1, 5], start: '', end: 120, points: 4 };
  let sp = S.buildSpec(model({ jobType: 'scan', scanCoords: [coord], scanMode: 'rigid', constraints: [{ type: 'distance', atoms: [0, 1], value: 1.54 }] }), ETHANE);
  assert.deepEqual(sp.steps.map((x) => x.type), ['scan']);
  const o = sp.steps[0].options;
  assert.equal(o.mode, 'rigid');
  assert.deepEqual(o.coordinates, [{ type: 'dihedral', atoms: [2, 0, 1, 5], end: 120, points: 4 }]);
  assert.deepEqual(o.constraints, [{ type: 'distance', atoms: [0, 1], value: 1.54 }]);
  validateJob(sp);

  sp = S.buildSpec(model({ jobType: 'ts', tsHessian: 'each' }), WATER);
  assert.deepEqual(sp.steps.map((x) => x.type), ['ts', 'freq']);
  assert.equal(sp.steps[0].options.ts_hessian, 'each');
  assert.equal(sp.steps[1].level, '@prev');

  const prod = { atoms: WATER.atoms.map((a) => [a[0], a[1], a[2] * 1.1, a[3]]), title: 'ürün' };
  sp = S.buildSpec(model({ jobType: 'neb', nebProduct: prod, nebImages: 9, nebSpring: 0.2, nebClimbing: false }), WATER);
  assert.deepEqual(sp.steps.map((x) => x.type), ['neb', 'ts', 'freq']);
  assert.equal(sp.steps[0].options.images, 9);
  assert.equal(sp.steps[0].options.spring, 0.2);
  assert.equal(sp.steps[0].options.climbing, false);
  assert.equal(sp.steps[0].options.product.length, 3);
  validateJob(sp);

  sp = S.buildSpec(model({ jobType: 'irc', ircDirection: 'forward', ircMaxpoints: 40, ircStep: 0.05, ircPathFreqs: 5 }), WATER);
  assert.deepEqual(sp.steps[0].options, { direction: 'forward', maxpoints: 40, stepsize: 0.05, path_freqs: 5, etemp: 300 });

  sp = S.buildSpec(model({ jobType: 'md', mdThermostat: 'none', mdTime: 500, mdStep: 0.25, mdSeed: 7 }), WATER);
  const m = sp.steps[0].options;
  assert.equal(m.thermostat, 'none');
  assert.equal(m.time_fs, 500);
  assert.equal(m.timestep_fs, 0.25);
  assert.equal(m.seed, 7);
  assert.equal(m.mts, 'auto');
  assert.equal(S.buildSpec(model({ jobType: 'md', mdMts: false }), WATER).steps[0].options.mts, 1);

  // İyileştirmede kısıt
  sp = S.buildSpec(model({ jobType: 'opt', constraints: [{ type: 'atom', atoms: [0, 1] }] }), WATER);
  assert.deepEqual(sp.steps[0].options.constraints, [{ type: 'atom', atoms: [0, 1], value: null }]);
  // Tek noktada kısıt gitmez
  sp = S.buildSpec(model({ jobType: 'sp', constraints: [{ type: 'atom', atoms: [0] }] }), WATER);
  assert.equal(sp.steps[0].options.constraints, undefined);
});

test('validate: tarama, bant, MD ve kısıt hataları', () => {
  let v = S.validate(model({ jobType: 'scan' }), ETHANE);
  assert.match(msgs(v), /Taranacak koordinat eklenmedi/);
  v = S.validate(model({ jobType: 'scan', scanCoords: [{ type: 'dihedral', atoms: [2, 0, 1], end: 120, points: 5 }] }), ETHANE);
  assert.match(msgs(v), /4 atom gerekir/);
  v = S.validate(model({ jobType: 'scan', scanCoords: [{ type: 'distance', atoms: [0, 1], end: 3, points: 30 }, { type: 'angle', atoms: [2, 0, 1], end: 150, points: 30 }] }), ETHANE);
  assert.match(msgs(v), /en çok 400 nokta/);
  v = S.validate(model({ jobType: 'scan', scanCoords: [{ type: 'distance', atoms: [0, 1], end: 50, points: 5 }] }), ETHANE);
  assert.match(msgs(v), /0,3–30 Å/);
  v = S.validate(model({ jobType: 'scan', scanCoords: [{ type: 'distance', atoms: [0, 1], end: 2.5, points: 5 }] }), ETHANE);
  assert.equal(v.errors.length, 0, msgs(v));

  v = S.validate(model({ jobType: 'neb' }), WATER);
  assert.match(msgs(v), /Ürün yapısı seçilmedi/);
  v = S.validate(model({ jobType: 'neb', nebProduct: { atoms: [['H', 0, 0, 0], ['O', 0, 0, 1], ['H', 0, 1, 0]] } }), WATER);
  assert.match(msgs(v), /aynı sırada/);

  v = S.validate(model({ jobType: 'md', mdTime: 1e6, mdStep: 0.5 }), WATER);
  assert.match(msgs(v), /200 000 adım/);
  v = S.validate(model({ jobType: 'md', mdStep: 2 }), WATER);
  assert.ok(v.warnings.some((w) => w.code === 'W_MD_STEP'));

  v = S.validate(model({ jobType: 'opt', constraints: [{ type: 'angle', atoms: [0, 1], value: 90 }] }), WATER);
  assert.match(msgs(v), /3 atom gerekir/);
  v = S.validate(model({ jobType: 'opt', constraints: [{ type: 'angle', atoms: [1, 0, 2], value: 190 }] }), WATER);
  assert.match(msgs(v), /0° ile 180°/);
  v = S.validate(model({ jobType: 'optfreq', constraints: [{ type: 'atom', atoms: [0] }] }), WATER);
  assert.ok(v.warnings.some((w) => w.code === 'W_CONS_FREQ'));
});

test('estimate: yol işleri tek noktadan pahalı, nokta sayısıyla artar', () => {
  const base = S.estimate(model({ jobType: 'sp' }), ETHANE, { threads: 4 }).seconds;
  const s10 = S.estimate(model({ jobType: 'scan', scanCoords: [{ type: 'dihedral', atoms: [2, 0, 1, 5], end: 120, points: 10 }] }), ETHANE, { threads: 4 }).seconds;
  const s40 = S.estimate(model({ jobType: 'scan', scanCoords: [{ type: 'dihedral', atoms: [2, 0, 1, 5], end: 120, points: 40 }] }), ETHANE, { threads: 4 }).seconds;
  assert.ok(s10 > base && s40 > s10 * 2, `${base} ${s10} ${s40}`);
  const md = S.estimate(model({ jobType: 'md', mdTime: 2000 }), ETHANE, { threads: 4 }).seconds;
  const md2 = S.estimate(model({ jobType: 'md', mdTime: 4000 }), ETHANE, { threads: 4 }).seconds;
  assert.ok(md2 > md * 1.5);
  // Çoklu zaman adımı temel setli yöntemde süreyi kısaltır, GFN2'de değiştirmez
  const dft = { jobType: 'md', mdTime: 2000, method: 'dft', xc: 'b3lyp', basis: 'def2-svp' };
  const sec = (o) => S.estimate(model(o), ETHANE, { threads: 4 }).seconds;
  assert.ok(sec({ ...dft, mdMts: false }) > 3 * sec(dft));
  assert.equal(sec({ jobType: 'md', method: 'gfn2', mdMts: false }), sec({ jobType: 'md', method: 'gfn2' }));
});

test('şablon: yapıya özgü alanlar kullanıcı şablonuna girmez, ayarlar girer', () => {
  const m = model({ jobType: 'md', mdTemp: 400, mdThermostat: 'berendsen', constraints: [{ type: 'atom', atoms: [0] }], scanCoords: [{ type: 'distance', atoms: [0, 1], end: 2, points: 3 }] });
  const t = S.cleanUserTemplate({ name: 'MD 400 K', setup: S.pickSetup(m) });
  assert.equal(t.setup.mdTemp, 400);
  assert.equal(t.setup.mdThermostat, 'berendsen');
  assert.equal(t.setup.constraints, undefined);
  assert.equal(t.setup.scanCoords, undefined);
  const back = S.applyTemplate(S.defaultModel(), t);
  assert.equal(back.mdTemp, 400);
  assert.deepEqual(back.constraints, []);
});

const recOf = (steps, result, events = []) => ({ state: { id: 'c1', status: result ? 'done' : 'running' }, job: { molecule: WATER, steps: steps.map((type) => ({ type })) }, result, events });

test('extractPath: sonuçtan ve canlı olaylardan', () => {
  const scan = { mode: 'rigid', axes: [{ type: 'distance', atoms: [0, 1], start: 0.9, end: 1.1, points: 3, values: [0.9, 1.0, 1.1] }], energies_Eh: [[-1], [-1.01], [-1.005]], rel_kcal: [[6.27], [0], [3.1]], order: [[0, 0], [1, 0], [2, 0]], measured: [], converged: [true, true, true], min: [1, 0], max: [0, 0], barrier_kcal: 6.27, trajectory: 'scan.xyz' };
  let p = P.extractPath(recOf(['scan'], { steps: [{ type: 'scan', scan }] }));
  assert.equal(p.kind, 'scan');
  assert.ok(p.done);
  assert.equal(p.trajectory, 'scan.xyz');
  p = P.extractPath(recOf(['scan'], null, [{ ev: 'scan', point: 1, total: 3, i: 0, j: 0, E: -1, values: [0.9], converged: true, xyz: WATER.atoms.map((a) => a.slice(1)) }]));
  assert.equal(p.done, false);
  assert.equal(p.live.length, 1);
  assert.equal(p.live[0].atoms[0][0], 'O');
  p = P.extractPath(recOf(['md'], null, [{ ev: 'md', step: 10, total: 100, t_fs: 5, T: 300, Epot: -5, Ekin: 0.001, Etot: -4.999, rmsd: 0.01, xyz: WATER.atoms.map((a) => a.slice(1)) }]));
  assert.equal(p.kind, 'md');
  assert.deepEqual(p.T_K, [300]);
  assert.equal(P.extractPath(recOf(['opt'], { steps: [{ type: 'opt' }] })), null);
  const neb = { images: 5, highest: 3, rel_kcal: [0, 10, 40, 48, 30, 15, 14], s_ang: [0, 1, 2, 3, 4, 5, 6], trajectory: 'neb.xyz' };
  p = P.extractPath(recOf(['neb', 'ts', 'freq'], { steps: [{ type: 'neb', neb }, { type: 'ts', converged: true }, { type: 'freq' }] }));
  assert.equal(p.kind, 'neb');
  assert.equal(p.ts.type, 'ts');
});

test('rotorFromScan: dönen grup ve sürekli açı dizisi', () => {
  const vals = [180, 210, 240, 270, 300];
  const scan = { mode: 'relaxed', axes: [{ type: 'dihedral', atoms: [2, 0, 1, 5], start: 180, end: 300, points: 5, values: vals }],
    energies_Eh: vals.map((v) => [0.0023 * (1 - Math.cos(3 * v * Math.PI / 180))]), rel_kcal: vals.map(() => [0]),
    order: vals.map((_, i) => [i, 0]), measured: [180, -150, -120, -90, -60].map((v, i) => ({ i, j: 0, values: [v] })), converged: vals.map(() => true), min: [0, 0], max: [2, 0] };
  const r = P.rotorFromScan({ kind: 'scan', done: true, ...scan }, ETHANE.atoms);
  assert.deepEqual(r.phi, [0, 30, 60, 90, 120]);
  assert.deepEqual(r.axis, [0, 1]);
  assert.deepEqual([...r.top].sort((a, b) => a - b), [1, 5, 6, 7]);
  assert.match(P.rotorFromScan({ kind: 'scan', done: true, ...scan, axes: [{ ...scan.axes[0], type: 'angle' }] }, ETHANE.atoms).error, /dihedral/);
});

test('diagramSVG: seviyeler, ‡ işareti ve ΔG‡/ΔGᵣ', () => {
  const svg = P.diagramSVG([{ label: 'R', value: 0, kind: 'min' }, { label: 'TS1', value: 21.4, kind: 'ts' }, { label: 'P', value: -5.2, kind: 'min' }], { unit: 'kcal/mol', title: 'Deneme <a>' });
  assert.match(svg, /^<svg /);
  assert.match(svg, /TS1 ‡/);
  assert.match(svg, /ΔG‡ = 21,4 kcal\/mol/);
  assert.match(svg, /ΔGᵣ = −?-?5,2 kcal\/mol/);
  assert.match(svg, /Deneme &lt;a&gt;/);
  assert.match(P.diagramSVG([], {}), /Seviye yok/);
});

test('kabschRmsd: döndürülmüş kopya sıfır', () => {
  const rot = ETHANE.atoms.map((a) => [a[0], a[2] + 1, -a[1], a[3] - 2]);
  assert.ok(P.kabschRmsd(ETHANE.atoms, rot) < 1e-6);
  const moved = ETHANE.atoms.map((a, i) => (i === 2 ? [a[0], a[1] + 0.8, a[2], a[3]] : a));
  assert.ok(P.kabschRmsd(ETHANE.atoms, moved) > 0.05);
});
