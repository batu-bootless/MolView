'use strict';
/* Newman izdüşümü (js/newman.js): açılar, dihedrallerle tutarlılık, konformasyon adları. */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const B = require('../../js/builder3d.js');
const N = require('../../js/newman.js');

/** CH₃–CH₂–CH₂–CH₃ iskeleti kurucuyla: metan → etan → propan → bütan. */
function butane() {
  let m = B.addHydrogens(B.addAtom(B.empty('bütan'), -1, 'C').model);
  const me = { atoms: [['C', 0, 0, 0], ['H', -1, 0, 0]], bonds: [[0, 1, 1]], anchor: 0, leaving: 1 };
  for (let k = 0; k < 3; k++) {
    const last = m.atoms.map((a, i) => (a.el === 'C' ? i : -1)).filter((i) => i >= 0).pop();
    const hyd = B.neighbors(m, last).find((i) => m.atoms[i].el === 'H');
    const r = B.attachFragment(m, hyd, me);
    m = B.addHydrogens(r.model, r.added);
  }
  const cs = m.atoms.map((a, i) => (a.el === 'C' ? i : -1)).filter((i) => i >= 0);
  const ends = cs.filter((i) => B.neighbors(m, i).filter((j) => m.atoms[j].el === 'C').length === 1);
  const chain = [ends[0]];
  while (chain.length < 4) chain.push(B.neighbors(m, chain[chain.length - 1]).find((j) => m.atoms[j].el === 'C' && !chain.includes(j)));
  return { m, chain };
}
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(((a - b + 540) % 360) - 180) < tol, `${a} ≠ ${b}`);

describe('Newman izdüşümü', () => {
  const { m: m0, chain: [a, b, c, d] } = butane();

  it('ön–arka açısı dihedral açının kendisidir (işaretiyle)', () => {
    assert.equal(B.formula(m0), 'C4H10');
    for (const phi of [-120, -65, 0, 30, 60, 117.5, 180]) {
      const m = B.setDihedral(m0, a, b, c, d, phi);
      const p = N.project(m, b, c);
      assert.equal(p.front.length, 3);
      assert.equal(p.back.length, 3);
      for (const q of N.pairs(p)) near(q.angle, B.dihedral(m, q.i, b, c, q.l), 1e-6);
      near(N.pairs(p).find((q) => q.i === a && q.l === d).angle, phi, 1e-6);
      assert.ok(Math.abs(p.length - B.distance(m, b, c)) < 1e-9);
    }
  });

  it('öteki uçtan bakınca açılar aynı kalır', () => {
    const m = B.setDihedral(m0, a, b, c, d, 47);
    near(N.pairs(N.project(m, c, b)).find((q) => q.i === d && q.l === a).angle, 47);
  });

  it('en ağır grup yukarıdadır; hidrojenler tabloda sonda', () => {
    const p = N.project(B.setDihedral(m0, a, b, c, d, 60), b, c);
    assert.equal(p.front[0].i, a);
    assert.equal(p.front[0].label, 'CH₃');
    near(p.front[0].angle, 0);
    assert.equal(p.back.filter((x) => x.label === 'H').length, 2);
    const q = N.pairs(p);
    assert.equal(q.length, 9);
    assert.deepEqual([q[0].a, q[0].b], ['CH₃', 'CH₃']);
    assert.deepEqual([q[8].a, q[8].b], ['H', 'H']);
  });

  it('konformasyon adları', () => {
    const at = (phi) => N.project(B.setDihedral(m0, a, b, c, d, phi), b, c);
    assert.match(N.shape(at(180)), /^Çapraz/);
    assert.match(N.shape(at(60)), /^Çapraz/);
    assert.match(N.shape(at(0)), /^Örtük/);
    assert.match(N.shape(at(30)), /^Ara/);
    assert.deepEqual([0, 60, -60, 120, 180, -179].map((x) => N.klyne(x).split(' ')[0]), ['sinperiplanar', 'sinklinal', 'sinklinal', 'antiklinal', 'antiperiplanar', 'antiperiplanar']);
  });

  it('dönebilen bağlar önce; uç bağlar ve doğrusal uçlar listeye girmez', () => {
    const l = N.bondList(m0);
    assert.equal(l.length, 3); // üç C–C bağı
    assert.ok(l.every((x) => !x.ring && x.order === 1));
    // halka: siklopropan benzeri üçgen + dış metil hidrojeni yok → halka bağı işaretli
    const ring = B.addHydrogens({ title: '', atoms: [[0, 0], [1.5, 0], [0.75, 1.3]].map(([x, y]) => ({ el: 'C', x, y, z: 0, charge: 0 })), bonds: [{ a: 0, b: 1, o: 1 }, { a: 1, b: 2, o: 1 }, { a: 0, b: 2, o: 1 }] });
    assert.equal(ring.atoms.length, 9);
    assert.ok(N.bondList(ring).every((x) => x.ring));
    // asetilen: komşular eksen üzerinde, izdüşüm yok
    const hcch = { title: '', atoms: [['H', 0], ['C', 1.06], ['C', 2.26], ['H', 3.32]].map(([el, x]) => ({ el, x, y: 0, z: 0, charge: 0 })), bonds: [{ a: 0, b: 1, o: 1 }, { a: 1, b: 2, o: 3 }, { a: 2, b: 3, o: 1 }] };
    assert.equal(N.bondList(hcch).length, 0);
  });

  it('SVG: üç ön, üç arka bağ; ad ve numara; örtük konumda yazılar ayrılır', () => {
    const s = N.svg(N.project(B.setDihedral(m0, a, b, c, d, 60), b, c));
    assert.equal((s.match(/<line /g) || []).length, 6);
    assert.equal((s.match(/class="nf"/g) || []).length, 3);
    assert.equal((s.match(/>CH₃</g) || []).length, 2);
    assert.equal((s.match(/class="nn"/g) || []).length, 6);
    assert.ok(s.includes(`class="nn" text-anchor="middle" dominant-baseline="central">${a + 1}</text>`));
    assert.ok(!N.svg(N.project(m0, b, c), { numbers: false }).includes('class="nn"'));
    // örtük konum: aynı yöndeki ön ve arka yazılar ayrılır, hepsi çerçevenin içindedir
    const e = N.svg(N.project(B.setDihedral(m0, a, b, c, d, 0), b, c));
    const at = [...e.matchAll(/<text x="([\d.]+)" y="([\d.]+)" class="(n[bf])"/g)].map((q) => [Number(q[1]), Number(q[2])]);
    assert.equal(at.length, 6);
    for (let i = 0; i < 6; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]) > 34, 'yazılar üst üste');
    for (const q of e.matchAll(/<text x="([\d.]+)" y="([\d.]+)"/g)) assert.ok(Math.min(q[1], q[2]) > 10 && Math.max(q[1], q[2]) < 330);
  });
});
