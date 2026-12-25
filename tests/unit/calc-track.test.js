'use strict';
/* Yol boyunca özellikler (js/calc-track.js). */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const T = require('../../js/calc-track.js');
const near = (a, b, t = 1e-9) => assert.ok(Math.abs(a - b) < t, `${a} ≈ ${b}`);

const frame = (phi, r = 1) => {
  const p = (phi * Math.PI) / 180;
  return [['H', r, 0, 0], ['O', 0, 0, 0], ['O', 0, 0, 1.4], ['H', Math.cos(p), Math.sin(p), 1.4]];
};

describe('Yol boyunca özellikler', () => {
  it('uzaklık ve açı', () => {
    const v = T.values([frame(0, 1), frame(0, 1.5), null], { type: 'distance', atoms: [0, 1] });
    near(v[0], 1); near(v[1], 1.5); assert.ok(Number.isNaN(v[2]));
    near(T.values([frame(0)], { type: 'angle', atoms: [0, 1, 2] })[0], 90, 1e-6);
  });
  it('dihedral ±180° sınırında sıçramaz', () => {
    const v = T.values([170, 176, 182, 190].map((x) => frame(x)), { type: 'dihedral', atoms: [0, 1, 2, 3] });
    const s = Math.sign(v[0]);
    for (let i = 0; i < 4; i++) near(v[i] - v[0], s * [0, 6, 12, 20][i], 1e-6);
  });
  it('RMSD ve dönme yarıçapı ötelemeden etkilenmez', () => {
    const f = frame(60);
    const g = f.map((a) => [a[0], a[1] + 3, a[2] - 1, a[3] + 2]);
    const r = T.values([f, g], { type: 'rmsd', atoms: [] });
    near(r[1], 0, 1e-6);
    const q = T.values([f, g], { type: 'rgyr', atoms: [] });
    near(q[0], q[1], 1e-9);
    assert.ok(q[0] > 0.5);
  });
  it('tepkime kuvveti: parabolde −2s (eşit aralıklı olmayan noktalarda da)', () => {
    const s = [-2, -1, -0.4, 0, 0.7, 1.5];
    const F = T.reactionForce(s, s.map((x) => x * x));
    for (let i = 1; i < s.length - 1; i++) near(F[i], -2 * s[i], 1e-9);
  });
});
