'use strict';
/* Kristal çekirdeği: hücre cebiri, süper/ilkel/geleneksel hücre, kafes türü, bant yolu, bakışım, nanotüp. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../js/cod');
const K = require('../../js/crystal');

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const lat = (a, b, c, alpha = 90, beta = 90, gamma = 90) => K.latticeOf({ a, b, c, alpha, beta, gamma });
const half = (...v) => [0, 1, 2].map((k) => v.reduce((s, x) => s + x[k], 0) / 2);
const neg = (v) => v.map((x) => -x);
/** Merkezli örgünün ilkel vektörleri (geleneksel hücreden). */
const centred = (L, t) => {
  const [a, b, c] = L;
  if (t === 'I') return [half(neg(a), b, c), half(a, neg(b), c), half(a, b, neg(c))];
  if (t === 'F') return [half(b, c), half(a, c), half(a, b)];
  if (t === 'C') return [half(a, neg(b)), half(a, b), c];
  return L;
};
const one = (L) => ({ lattice: L, atoms: [['Po', 0, 0, 0]], dim: 3 });
/** Aynı örgünün rastgele başka bir tabanı (kafes türü tabandan bağımsız bulunmalı). */
const scramble = ([a, b, c]) => { const x = a.map((v, k) => v + b[k]); const y = b.map((v, k) => v + 2 * c[k]); return [x, y, c.map((v, k) => v - x[k])]; };

const LATTICES = [
  ['CUB', lat(4, 4, 4)], ['FCC', centred(lat(5.4, 5.4, 5.4), 'F')], ['BCC', centred(lat(2.87, 2.87, 2.87), 'I')],
  ['TET', lat(4, 4, 5.5)], ['BCT1', centred(lat(5, 5, 3.7), 'I')], ['BCT2', centred(lat(3.8, 3.8, 9.5), 'I')],
  ['ORC', lat(4, 5, 6.3)], ['ORCF1', centred(lat(4, 7, 9), 'F')], ['ORCF2', centred(lat(5, 5.6, 6.3), 'F')],
  ['ORCF3', centred(lat(1 / Math.sqrt(1 / 49 + 1 / 81), 7, 9), 'F')], ['ORCI', centred(lat(4, 5, 6.3), 'I')], ['ORCC', centred(lat(4, 6.5, 5), 'C')],
  ['HEX', lat(3.2, 3.2, 5.2, 90, 90, 120)], ['RHL1', lat(5, 5, 5, 60.7, 60.7, 60.7)], ['RHL2', lat(4.7, 4.7, 4.7, 100, 100, 100)],
  ['MCL', lat(5, 6, 7, 90, 103, 90)], ['MCLC1', centred(lat(10, 4, 6, 90, 105, 90), 'C')], ['MCLC3', centred(lat(4, 10, 7, 90, 112, 90), 'C')], ['MCLC5', centred(lat(9.5, 10, 5, 90, 65, 90), 'C')],
  ['TRI1b', lat(4, 5, 6, 97, 99, 103)], ['TRI1a', lat(4, 5, 6, 80, 75, 70)],
];

test('hücre sabitleri ↔ vektörler ve ters örgü', () => {
  const c = K.cellOf(lat(4, 5, 6, 80, 95, 110));
  [['a', 4], ['b', 5], ['c', 6], ['alpha', 80], ['beta', 95], ['gamma', 110]].forEach(([k, v]) => near(c[k], v, 1e-9));
  const L = lat(4, 5, 6, 80, 95, 110);
  const G = K.reciprocal(L);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) near(G[i][0] * L[j][0] + G[i][1] * L[j][1] + G[i][2] * L[j][2], i === j ? 2 * Math.PI : 0, 1e-9);
  assert.throws(() => lat(4, 4, 4, 30, 30, 170), /hacim/);
});

test('kafes türü: 14 Bravais örgüsü ve alt türleri, taban seçiminden bağımsız', () => {
  for (const [want, L] of LATTICES) {
    for (const B of [L, scramble(L)]) {
      const s = K.standard(one(B));
      assert.equal(s.variant, want);
      near(K.volume(s.crystal), Math.abs(K.det(L)), 1e-6);
      assert.ok(K.det(s.crystal.lattice) > 0, `${want} sağ elli`);
    }
  }
});

test('bant yolu: bütün noktalar birinci Brillouin bölgesinin yüzeyinde (Γ dışında), yol yalnız tanımlı noktalardan', () => {
  for (const [want, L] of LATTICES) {
    const s = K.standard(one(L));
    const R = K.reciprocal(s.crystal.lattice);
    const G = [];
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) if (i || j || k) G.push(K.comb([i, j, k], R));
    for (const [name, f] of Object.entries(s.points)) {
      if (name === 'Γ') continue;
      const k = K.comb(f, R);
      const d0 = Math.hypot(...k);
      const d = Math.min(...G.map((g) => Math.hypot(k[0] - g[0], k[1] - g[1], k[2] - g[2])));
      assert.ok(Math.abs(d - d0) < 1e-5 * d0, `${want} ${name}: ${d} ${d0}`);
    }
    for (const seg of s.path) for (const n of seg) assert.ok(s.points[n], `${want} ${n}`);
  }
});

test('ilkel ve geleneksel hücre: elmas 2 ↔ 8 atom, süper hücreden geri dönüş', () => {
  const si = K.prototype('diamond', { els: ['Si'], a: 5.431 });
  assert.equal(si.atoms.length, 2);
  const conv = K.conventional(si);
  assert.equal(conv.atoms.length, 8);
  const k = K.cellOf(conv.lattice);
  [k.a, k.b, k.c].forEach((v) => near(v, 5.431, 1e-6));
  const big = K.supercell(conv, [2, 1, 3]);
  assert.equal(big.atoms.length, 48);
  near(K.volume(big), 6 * 5.431 ** 3, 1e-6);
  const p = K.primitive(big);
  assert.equal(p.atoms.length, 2);
  near(K.volume(p), 5.431 ** 3 / 4, 1e-6);
  near(K.distance(p, p.atoms[0].slice(1), p.atoms[1].slice(1)), 5.431 * Math.sqrt(3) / 4, 1e-6);
  assert.equal(K.standard(big).variant, 'FCC');
  assert.throws(() => K.supercell(conv, [20, 20, 20]), /en çok/);
});

test('hazır yapılar: atom sayısı, kafes türü, nokta grubu', () => {
  const want = {
    diamond: [2, 'FCC', 'm-3m', 48], zincblende: [2, 'FCC', '-43m', 24], rocksalt: [2, 'FCC', 'm-3m', 48], cscl: [2, 'CUB', 'm-3m', 48], fcc: [1, 'FCC', 'm-3m', 48],
    bcc: [1, 'BCC', 'm-3m', 48], hcp: [2, 'HEX', '6/mmm', 24], wurtzite: [4, 'HEX', '6mm', 12], perovskite: [5, 'CUB', 'm-3m', 48], fluorite: [3, 'FCC', 'm-3m', 48],
    rutile: [6, 'TET', '4/mmm', 16], graphene: [2, 'HEX2', '6/mmm', 24], hbn: [2, 'HEX2', '-6m2', 12], mos2: [3, 'HEX2', '-6m2', 12],
  };
  for (const p of K.PROTOTYPES) {
    const c = K.prototype(p.key);
    const s = K.standard(c);
    const y = K.symmetry(c);
    assert.deepEqual([c.atoms.length, s.variant, y.pointGroup, y.order], want[p.key], p.key);
    assert.equal(s.crystal.atoms.length, c.atoms.length, p.key);
  }
  near(K.cellOf(K.prototype('rocksalt', { els: ['Mg', 'O'], a: 4.21 }).lattice).a, 4.21 / Math.SQRT2, 1e-9);
});

test('düzlem örgüleri: tür ve Brillouin sınırı', () => {
  const L2 = (a, b, g) => [[a, 0, 0], [b * Math.cos(g * Math.PI / 180), b * Math.sin(g * Math.PI / 180), 0], [0, 0, 20]];
  for (const [want, L] of [['SQ2', L2(4, 4, 90)], ['REC2', L2(3.3, 4.6, 90)], ['HEX2', L2(2.46, 2.46, 60)], ['CRE2', L2(4, 4, 75)], ['CRE2', L2(4, 4, 104)], ['CRE2', [[3, 0, 0], [1.5, 4, 0], [0, 0, 20]]], ['OBL2', L2(3, 4, 77)]]) {
    const s = K.standard({ lattice: L, atoms: [['C', 0, 0, 0.5]], dim: 2 });
    assert.equal(s.variant, want);
    near(s.crystal.atoms[0][3], 0.5, 1e-9);
    if (want === 'OBL2') continue;
    const R = K.reciprocal(s.crystal.lattice);
    for (const [name, f] of Object.entries(s.points)) {
      if (name === 'Γ') continue;
      const k = K.comb(f, R);
      const d0 = Math.hypot(...k);
      let d = Infinity;
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (i || j) { const g = K.comb([i, j, 0], R); d = Math.min(d, Math.hypot(k[0] - g[0], k[1] - g[1])); }
      near(d, d0, 1e-6);
    }
  }
});

test('bant yolu metni: çözümleme, elle nokta, hata', () => {
  const s = K.standard(K.prototype('diamond'));
  const txt = K.pathText(s.path);
  assert.match(txt, /^Γ–X–W–K–Γ–L/);
  const p = K.parsePath(txt, s.points);
  assert.deepEqual(p.segments.map((x) => x.map((q) => q.label)), s.path);
  const q = K.parsePath('L-G-X | 0,0,1/2 – Γ', s.points);
  assert.equal(q.error, '');
  assert.deepEqual(q.segments[0].map((x) => x.label), ['L', 'Γ', 'X']);
  assert.deepEqual(q.segments[1][0].k, [0, 0, 0.5]);
  assert.match(K.parsePath('Γ–Q9', s.points).error, /Q9/);
  assert.match(K.parsePath('Γ', s.points).error, /en az iki/);
});

test('CIF: okuma, yazma, gidiş dönüş', () => {
  const c = K.conventional(K.prototype('rocksalt', { els: ['Na', 'Cl'], a: 5.64 }));
  assert.equal(c.atoms.length, 8);
  const back = K.fromCif(K.toCif(c));
  assert.equal(back.atoms.length, 8);
  near(K.volume(back), 5.64 ** 3, 1e-2);
  assert.equal(K.symmetry(back).pointGroup, 'm-3m');
  assert.equal((K.toCif(c, { edges: true }).match(/^(Na|Cl)\d+ /gm) || []).length, 27);
  assert.throws(() => K.fromCif('data_x\n'), /hücre/);
});

test('nanotüp: atom sayısı, yarıçap, bağ uzunluğu, sonlu tüpte hidrojenler', () => {
  for (const [n, m, atoms] of [[5, 5, 20], [10, 0, 40], [6, 4, 152], [4, 2, 56]]) {
    const t = K.nanotube(n, m);
    assert.equal(t.atoms.length, atoms, `(${n},${m})`);
    near(t.radius, 1.42 * Math.sqrt(3 * (n * n + n * m + m * m)) / (2 * Math.PI), 1e-9);
    const xyz = K.cart(t);
    const counts = xyz.map((a) => [-1, 0, 1].reduce((sum, k) => sum + xyz.filter((b) => { const d = Math.hypot(a[1] - b[1] - k * t.period, a[2] - b[2], a[3] - b[3]); return d > 0.1 && d < 1.55; }).length, 0));
    assert.ok(counts.every((c) => c === 3), `(${n},${m}) her atom üç bağlı`);
  }
  assert.equal(K.nanotube(5, 5).metallic, true);
  assert.equal(K.nanotube(10, 0).metallic, false);
  const f = K.nanotube(5, 5, { cells: 3, caps: true });
  assert.ok(f.atoms.filter((a) => a[0] === 'H').length === 20);
  const heavy = f.atoms.filter((a) => a[0] !== 'H');
  const bonds = (a) => f.atoms.filter((b) => b !== a && Math.hypot(a[1] - b[1], a[2] - b[2], a[3] - b[3]) < 1.6).length;
  assert.ok(heavy.every((a) => bonds(a) === 3));
  assert.throws(() => K.nanotube(1, 1), /Nanotüp/);
});

test('hücre kenarları: 12 çizgi, köşegen uçlar', () => {
  const e = K.edges(lat(3, 4, 5));
  assert.equal(e.length, 12);
  near(e.reduce((s, [a, b]) => s + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), 0), 4 * 12, 1e-9);
});
