'use strict';
/* Atom ve bağ özelliklerinin 3B gösterimi (js/calc-props3d.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
global.M3D = global.M3D || {};
M3D.QMUnits = require('../../js/qm-units.js');
M3D.Cube = require('../../js/cube.js');
const E = require('../../js/calc-elec.js');
M3D.CalcMagnetic = require('../../js/calc-magnetic.js');
const P = require('../../js/calc-props3d.js');

const CH3OH = [['C', 0, 0, 0], ['O', 1.42, 0, 0], ['H', -0.36, 1.03, 0], ['H', -0.36, -0.51, 0.89], ['H', -0.36, -0.51, -0.89], ['H', 1.74, 0.91, 0]];
const REC = { result: { steps: [{
  ok: true, atoms: CH3OH, charges: { mulliken: [-0.2, -0.6, 0.15, 0.13, 0.12, 0.4], cm5: [-0.1, -0.5, 0.1, 0.1, 0.1, 0.3] }, spin_density: { mulliken: [0.7, 0.3, 0, 0, 0, 0] },
  bond_orders: { wiberg: [[0, 1, 0.95], [0, 2, 0.97], [1, 5, 0.85]] }, valence: { wiberg: [3.9, 2, 1, 1, 1, 1] }, cdft: { fukui: { f_plus: [0.1, 0.2, 0.1, 0.1, 0.1, 0.4], dual: [0.1, -0.2, 0, 0, 0, 0.1] } },
  nmr: { shieldings: [{ atom: 0, el: 'C', iso: 130, aniso: 60 }, { atom: 2, el: 'H', iso: 28.4, aniso: 5 }], refs: { C: { sigma: 184, delta: 0 }, H: { sigma: 31.7, delta: 0 } } },
  gradient_EhBohr: [[0.01, 0, 0], [-0.005, 0, 0], [0, 0.00001, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0.004]],
}] } };
const ed = () => E.extractElec(REC);

test('atomProps: bulunan özellikler, eksik atomlar null, toplanabilenler işaretli', () => {
  const p = P.atomProps(ed(), REC.result);
  const by = Object.fromEntries(p.map((x) => [x.key, x]));
  assert.deepEqual(p.map((x) => x.key), ['mulliken', 'cm5', 'spin:mulliken', 'nmr:shift', 'nmr:iso', 'nmr:aniso', 'fukui:f_plus', 'fukui:dual', 'val:wiberg', 'force']);
  assert.ok(by.cm5.sum && by['spin:mulliken'].sum && !by['nmr:iso'].sum);
  assert.deepEqual(by['nmr:shift'].values.map((v) => v && Math.round(v * 10) / 10), [54, null, 3.3, null, null, null]);
  assert.ok(Math.abs(by.force.values[0] - 10) < 1e-9);
});

test('foldHydrogens: toplam korunur, H değerleri bağlı atoma geçer', () => {
  const v = P.foldHydrogens(REC.result.steps[0].charges.mulliken, CH3OH);
  assert.deepEqual(v.slice(2), [null, null, null, null]);
  assert.ok(Math.abs(v[0] - 0.2) < 1e-12 && Math.abs(v[1] + 0.2) < 1e-12);
});

test('rangeOf: otomatik işaretli veride simetrik, işaretsizde en az–en çok; elle ve simetrik', () => {
  assert.deepEqual(P.rangeOf([-0.2, 0.333]), [-0.34, 0.34]);
  assert.deepEqual(P.rangeOf([1, 3, null]), [1, 3]);
  assert.deepEqual(P.rangeOf([1, 3], { range: 'sym' }), [-3, 3]);
  assert.deepEqual(P.rangeOf([1, 3], { range: 'manual', lo: 0, hi: 5 }), [0, 5]);
  const [a, b] = P.rangeOf([2, 2]);
  assert.ok(a < 2 && b > 2);
});

test('layers: etiket ve renkler, H toplama, bağ uzunluğu ve derecesi', () => {
  const e = ed();
  const props = P.atomProps(e, REC.result);
  const bonds = P.bondProps(e);
  assert.deepEqual(bonds.map((b) => b.key), ['length', 'wiberg']);
  assert.equal(bonds[0].rows.length, 5);
  assert.ok(Math.abs(bonds[0].rows[0].v - 1.42) < 1e-9);
  const st = { ...P.defaults(), key: 'mulliken', labels: true, colors: true, fold: true, bond: 'length', bondLabels: true, bondColors: true };
  const L = P.layers(st, props, bonds, CH3OH);
  assert.equal(L.charges.labels[2], null);
  assert.match(L.charges.labels[0], /0,200/);
  assert.ok(L.charges.colors.every((c) => /^#[0-9a-f]{6}$/.test(c)));
  assert.notEqual(L.charges.colors[0], L.charges.colors[1]);
  // Ağır atomlar arasında bağ varken X–H bağları istenince gösterilir
  assert.deepEqual(L.bonds.map((b) => b.label), ['1,420']);
  assert.equal(P.layers({ ...st, bondH: true }, props, bonds, CH3OH).bonds.length, 5);
  const H2O = [['O', 0, 0, 0], ['H', 0.96, 0, 0], ['H', -0.24, 0.93, 0]];
  assert.equal(P.layers(st, [], [{ key: 'length', unit: 'Å', digits: 3, rows: [{ i: 0, j: 1, v: 0.96 }, { i: 0, j: 2, v: 0.96 }] }], H2O).bonds.length, 2, 'yalnız X–H bağı olan molekülde hepsi');
  assert.equal(P.layers(P.defaults(), props, bonds, CH3OH).charges, null);
});

test('vectorArrows: kuvvet −gradyan yönünde, en büyüğü 1,5 Å, küçükler atılır', () => {
  const a = P.vectorArrows(CH3OH, REC.result.steps[0].gradient_EhBohr);
  assert.deepEqual(a.map((x) => x.i), [0, 1, 5]);
  assert.ok(Math.abs(a[0].end[0] + 1.5) < 1e-9 && a[1].end[0] > CH3OH[1][1]);
  assert.deepEqual(P.vectorArrows(CH3OH, CH3OH.map(() => [0, 0, 0])), []);
});

test('dipoleArrow: başlangıç, ölçek ve yön seçenekleri; varsayılan eski okla aynı', () => {
  const mu = [1, 0, 1];
  const d = P.dipoleArrow(CH3OH, mu);
  const o = E.dipoleArrow(CH3OH, mu);
  d.end.forEach((x, k) => assert.ok(Math.abs(x - o.end[k]) < 1e-9));
  assert.deepEqual(P.dipoleArrow(CH3OH, mu, { origin: 'zero' }).start, [0, 0, 0]);
  const f = P.dipoleArrow(CH3OH, mu, { origin: 'zero', flip: true, scale: 1 });
  assert.ok(Math.abs(f.end[0] + 1) < 1e-9 && Math.abs(f.end[2] + 1) < 1e-9);
  assert.equal(P.dipoleArrow(CH3OH, [0, 0, 0]), null);
});

/* ---------- Yoğunluk topolojisi (QTAIM) ---------- */
const BOHR = 0.529177210903;
const QT = {
  unit: 'au',
  counts: { nucleus: 3, bond: 2, ring: 1, cage: 0 },
  poincare_hopf: 2,
  points: [
    { type: 'nucleus', signature: -3, atom: 0, xyz: [0, 0, 0], rho: 290, laplacian: -1.2e5, G: 1, V: -2, H: -1 },
    { type: 'bond', signature: -1, atoms: [0, 1], xyz: [1 / BOHR, 0, 0], rho: 0.3555, laplacian: -1.9395, ellipticity: 0.024, G: 0.0632, V: -0.6117, H: -0.5485, path_length: 2 / BOHR, distance: 1.98 / BOHR },
    { type: 'bond', signature: -1, atoms: [0, 5], xyz: [0, 2 / BOHR, 0], rho: 0.02, laplacian: 0.087, ellipticity: 0.1, G: 0.0201, V: -0.0205, H: -0.0004, path_length: 3 / BOHR, distance: 3 / BOHR },
    { type: 'ring', signature: 1, xyz: [0, 0, 1 / BOHR], rho: 0.0197, laplacian: 0.1687, G: 0.012, V: -0.0098, H: 0.0022 },
  ],
  paths: [{ atoms: [0, 1], points: [[0, 0, 0], [0.5 / BOHR, 0, 0], [1 / BOHR, 0, 0]] }],
};

test('qtaimRows: çekirdekler atlanır, ρ büyükten küçüğe sıralanır, uzunluklar Å olur', () => {
  const rows = P.qtaimRows(QT, ['C', 'O', 'H', 'H', 'H', 'H']);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r) => r.type), ['bond', 'bond', 'ring']);
  assert.equal(rows[0].atoms, 'C1–O2');
  assert.ok(Math.abs(rows[0].path - 2) < 1e-9 && Math.abs(rows[0].distance - 1.98) < 1e-9);
  assert.ok(Math.abs(rows[0].xyz[0] - 1) < 1e-9);
  assert.ok(Math.abs(rows[0].ratio - 0.6117 / 0.0632) < 1e-9);  // |V|/G
  assert.equal(rows[2].atoms, '');
  assert.equal(rows[2].kind, 'Halka (3,+1)');
  assert.equal(P.qtaimRows(null, []).length, 0);
});

test('qtaimCSV: başlık ve satır sayısı, sayılar nokta ayraçlı', () => {
  const csv = P.qtaimCSV(QT, ['C', 'O', 'H', 'H', 'H', 'H']).split('\n');
  assert.equal(csv.length, 4);
  assert.ok(csv[0].startsWith('tur,atomlar,x_ang'));
  assert.ok(csv[0].endsWith('yol_ang,uzaklik_ang'));
  assert.ok(csv[1].startsWith('"Bağ (3,−1)",C1–O2,'));      // virgüllü metin tırnaklanır
  assert.equal(csv[1].replace(/"[^"]*"/g, 'x').split(',').length, csv[0].split(',').length);
  assert.ok(/0\.3555/.test(csv[1]));
});

test('qtaimScene: çekirdek çizilmez, yollar çizgilere ayrılır, Å dönüşümü yapılır', () => {
  const s = P.qtaimScene(QT, { points: true, paths: true, labels: true });
  assert.equal(s.points.length, 3);              // iki bağ + bir halka
  assert.ok(Math.abs(s.points[0].center[0] - 1) < 1e-9);
  assert.equal(s.points[0].color, P.CP_KIND.bond.color);
  assert.ok(s.points[0].label);
  assert.equal(s.lines.length, 2);               // üç noktalı yol → iki parça
  assert.ok(Math.abs(s.lines[1].end[0] - 1) < 1e-9);
  const only = P.qtaimScene(QT, { points: true, paths: false });
  assert.equal(only.lines.length, 0);
  assert.equal(P.qtaimScene(QT, { points: false, paths: false }), null);
  assert.equal(P.qtaimScene(null, { points: true }), null);
});
