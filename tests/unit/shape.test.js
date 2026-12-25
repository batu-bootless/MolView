'use strict';
// Geometri şekilleri (js/shape.js): düzgün çokyüzlüler, τ ölçütleri, halka büzülmesi ve düzlemler
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../../js/shape.js');

const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} ≠ ${b} ± ${e}`);
const complex = (m, l, V, d) => [{ el: m, x: 0, y: 0, z: 0 }, ...V.map((v, i) => { const L = Math.hypot(...v); const r = Array.isArray(d) ? d[i] : d; return { el: l, x: (v[0] / L) * r, y: (v[1] / L) * r, z: (v[2] / L) * r }; })];
const OCT = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const TET = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];

test('düzgün oktahedron ve tetrahedron: bozulma sıfır, hacim formülde', () => {
  const o = G.coordination(complex('Ti', 'O', OCT, 2), 0);
  assert.equal(o.cn, 6); assert.equal(o.shape.name, 'Oktahedral'); assert.equal(o.faces.length, 8);
  near(o.volume, (4 / 3) * 8, 1e-9); near(o.distortion, 0, 1e-12); near(o.elongation, 1, 1e-9); near(o.variance, 0, 1e-9); near(o.econ, 6, 1e-6); near(o.shape.rms, 0, 1e-6);
  const t = G.coordination(complex('Zn', 'S', TET, 2.34), 0);
  assert.equal(t.shape.name, 'Tetrahedral'); assert.equal(t.faces.length, 4);
  near(t.tau4, 1, 1e-6); near(t.tau4p, 1, 1e-6); near(t.elongation, 1, 1e-9); near(t.variance, 0, 1e-6);
});

test('τ₄ ve τ₅ uçları; uzamış oktahedronda ölçütler elle hesaplananla aynı', () => {
  const sq = G.coordination(complex('Pt', 'Cl', [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0]], 2.3), 0);
  near(sq.tau4, 0, 1e-9); assert.equal(sq.shape.name, 'Kare düzlem'); assert.equal(sq.volume, 0);
  const tbp = G.coordination(complex('Fe', 'C', [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-0.5, Math.sqrt(3) / 2, 0], [-0.5, -Math.sqrt(3) / 2, 0]], 1.8), 0);
  near(tbp.tau5, 1, 1e-9); assert.equal(tbp.shape.name, 'Üçgen çift piramit');
  const spy = G.coordination(complex('V', 'O', [[0, 0, 1], [1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0]], 1.9), 0);
  near(spy.tau5, 0, 1e-9); assert.equal(spy.shape.name, 'Kare piramit');
  const jt = G.coordination(complex('Cu', 'O', OCT, [1.95, 1.95, 1.95, 1.95, 2.4, 2.4]), 0);
  const av = (4 * 1.95 + 2 * 2.4) / 6;
  near(jt.distortion, (4 * (av - 1.95) + 2 * (2.4 - av)) / 6 / av, 1e-12);
  const l0 = Math.cbrt((0.75 * (4 / 3)) * 1.95 * 1.95 * 2.4);
  near(jt.elongation, (4 * (1.95 / l0) ** 2 + 2 * (2.4 / l0) ** 2) / 6, 1e-9);
  near(jt.variance, 0, 1e-9); assert.ok(jt.econ < 5.3 && jt.econ > 4);
});

test('komşu bulma: metal–metal sayılmaz, su hidrojeni sayılmaz, kovalent merkez de çalışır', () => {
  const cell = [];
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) cell.push({ el: (i + j + k) % 2 ? 'Cl' : 'Na', x: 2.82 * i, y: 2.82 * j, z: 2.82 * k });
  const c = cell.findIndex((a) => !a.x && !a.y && !a.z);
  const r = G.coordination(cell, c);
  assert.equal(r.cn, 6); assert.ok(r.neighbors.every((n) => n.el === 'Cl')); assert.equal(r.shape.name, 'Oktahedral');
  const aq = [...complex('Mg', 'O', OCT, 2.08), { el: 'H', x: 2.66, y: 0.77, z: 0 }, { el: 'H', x: 2.66, y: -0.77, z: 0 }];
  assert.equal(G.coordination(aq, 0).cn, 6);
  const ch4 = complex('C', 'H', TET, 1.09);
  assert.equal(G.coordination(ch4, 0).shape.name, 'Tetrahedral');
});

test('küp ve ikosahedron yüzleri', () => {
  const cube = G.coordination(complex('Cs', 'Cl', G.IDEAL[8][1][1], 3.57), 0);
  assert.equal(cube.shape.name, 'Küp'); assert.equal(cube.faces.length, 6); assert.ok(cube.faces.every((f) => f.ids.length === 4));
  near(cube.volume, (8 / (3 * Math.sqrt(3))) * 3.57 ** 3, 1e-6);
  const ico = G.coordination(complex('W', 'Si', G.IDEAL[12][0][1], 2.6), 0);
  assert.equal(ico.faces.length, 20); near(ico.elongation, 1, 1e-6); near(ico.variance, 0, 1e-3);
});

const chair = (s = 1) => Array.from({ length: 6 }, (_, j) => [1.45 * Math.cos((j * Math.PI) / 3), 1.45 * Math.sin((j * Math.PI) / 3), s * (j % 2 ? -0.25 : 0.25)]);
const pucker = (N, Q, phi, m = 2, r = 1.4) => Array.from({ length: N }, (_, j) => [r * Math.cos((2 * Math.PI * j) / N), r * Math.sin((2 * Math.PI * j) / N), Math.sqrt(2 / N) * Q * Math.cos((phi * Math.PI) / 180 + (2 * Math.PI * m * j) / N)]);

test('halka büzülmesi: sandalye, kayık, burulmuş kayık, zarf, burulmuş, düzlemsel', () => {
  const c = G.puckering(chair());
  assert.equal(c.name, 'Sandalye'); near(c.Q, 0.25 * Math.sqrt(6), 1e-9); near(Math.min(c.theta, 180 - c.theta), 0, 1e-6); near(c.q[2], 0, 1e-9);
  const b = G.puckering(pucker(6, 0.7, 0));
  assert.equal(b.name, 'Kayık'); near(b.theta, 90, 1e-6); near(b.q[2], 0.7, 1e-9); near(b.phi[2] % 180, 0, 1e-6);
  assert.equal(G.puckering(pucker(6, 0.7, 90)).name, 'Burulmuş kayık');
  const e = G.puckering(pucker(5, 0.4, 0));
  assert.equal(e.name, 'Zarf'); near(e.Q, 0.4, 1e-9); assert.equal(e.flap, 0);
  assert.equal(G.puckering(pucker(5, 0.4, 72)).name, 'Zarf');
  assert.equal(G.puckering(pucker(5, 0.4, 90)).name, 'Burulmuş (yarı sandalye)');
  assert.equal(G.puckering(pucker(6, 0.02, 0)).name, 'Düzlemsel');
  // Yarı sandalye (siklohekzen): dört atom düzlemde, ikisi zıt yönlerde
  const half = pucker(6, 0, 0).map((p, j) => [p[0], p[1], j === 0 ? 0.35 : j === 1 ? -0.35 : 0]);
  assert.equal(G.puckering(half).name, 'Yarı sandalye');
});

test('halkalar: naftalinde iki altılı, kübanda altı dörtlü, doğrusal zincirde yok', () => {
  const naph = Array.from({ length: 10 }, () => []);
  for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [4, 6], [6, 7], [7, 8], [8, 9], [9, 5]]) { naph[a].push(b); naph[b].push(a); }
  assert.deepEqual(G.rings(naph).map((r) => r.length), [6, 6]);
  const cube = Array.from({ length: 8 }, (_, i) => [i ^ 1, i ^ 2, i ^ 4]);
  assert.deepEqual(G.rings(cube).map((r) => r.length), [4, 4, 4, 4, 4, 4]);
  assert.deepEqual(G.rings([[1], [0, 2], [1]]), []);
});

test('düzlemler: istiflenmiş ve dik benzen çiftleri', () => {
  const flat = (z) => Array.from({ length: 6 }, (_, j) => [1.39 * Math.cos((j * Math.PI) / 3), 1.39 * Math.sin((j * Math.PI) / 3), z]);
  const a = G.plane(flat(0));
  near(Math.abs(a.normal[2]), 1, 1e-9); near(a.rms, 0, 1e-9);
  const b = G.plane(flat(3.5).map((p) => [p[0] + 1.6, p[1], p[2]]));
  const p = G.planePair(a, b);
  near(p.angle, 0, 1e-6); near(p.height, 3.5, 1e-9); near(p.slip, 1.6, 1e-9); near(p.dist, Math.hypot(3.5, 1.6), 1e-9); assert.equal(p.kind, 'Kaymış istiflenme');
  const t = G.plane(flat(0).map((q) => [q[2], q[0], q[1] + 4.96]));
  assert.equal(G.planePair(a, t).kind, 'T biçimli (kenar–yüz)'); near(G.planePair(a, t).angle, 90, 1e-6);
});
