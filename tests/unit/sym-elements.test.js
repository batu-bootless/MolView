'use strict';
// Simetri öğeleri (js/sym-elements.js): bilinen nokta gruplarının eksen ve düzlem sayıları
const test = require('node:test');
const assert = require('node:assert/strict');
global.M3D = global.M3D || {};
const S = require('../../js/symmetry.js');
const E = require('../../js/sym-elements.js');

const ring = (el, n, r, z = 0, off = 0) => Array.from({ length: n }, (_, i) => [el, r * Math.cos((2 * Math.PI * i) / n + off), r * Math.sin((2 * Math.PI * i) / n + off), z]);
const MOL = {
  C2v: [['O', 0, 0, 0.1], ['H', 0.76, 0, -0.48], ['H', -0.76, 0, -0.48]],
  C3v: [['N', 0, 0, 0.12], ...ring('H', 3, 0.94, -0.26)],
  D6h: [...ring('C', 6, 1.39), ...ring('H', 6, 2.48)],
  Td: [['C', 0, 0, 0], ['H', 0.63, 0.63, 0.63], ['H', -0.63, -0.63, 0.63], ['H', -0.63, 0.63, -0.63], ['H', 0.63, -0.63, -0.63]],
  Oh: [['S', 0, 0, 0], ['F', 1.56, 0, 0], ['F', -1.56, 0, 0], ['F', 0, 1.56, 0], ['F', 0, -1.56, 0], ['F', 0, 0, 1.56], ['F', 0, 0, -1.56]],
  D3d: [['C', 0, 0, 0.77], ['C', 0, 0, -0.77], ...ring('H', 3, 1.02, 1.16), ...ring('H', 3, 1.02, -1.16, Math.PI / 3)],
  C2h: [['C', 0.67, 0, 0], ['C', -0.67, 0, 0], ['Cl', 1.6, 1.4, 0], ['Cl', -1.6, -1.4, 0], ['H', 1.2, -0.93, 0], ['H', -1.2, 0.93, 0]],
  C4v: [['I', 0, 0, 0.1], ['F', 0, 0, -1.7], ...ring('F', 4, 1.87, 0.25)],
  Cs: [['O', 0, 0, 0], ['H', 0.96, 0, 0], ['Cl', -0.6, 1.57, 0]],
  D2d: [['C', 0, 0, 0], ['C', 0, 0, 1.31], ['C', 0, 0, -1.31], ['H', 0.93, 0, 1.87], ['H', -0.93, 0, 1.87], ['H', 0, 0.93, -1.87], ['H', 0, -0.93, -1.87]],
};
const sum = (g) => { const info = S.detect(MOL[g]); assert.equal(info.group, g); const e = E.elements(info); return e.groups.map((x) => `${x.ids.length} ${x.label}`); };

test('eksen, düzlem ve merkez sayıları karakter tablolarındaki gibidir', () => {
  assert.deepEqual(sum('C2v'), ['1 C₂', '2 σᵥ']);
  assert.deepEqual(sum('C3v'), ['1 C₃', '3 σᵥ']);
  assert.deepEqual(sum('D6h'), ['1 C₆', '6 C₂', '1 σₕ', '3 σᵥ', '3 σd', '1 i']);
  assert.deepEqual(sum('C4v'), ['1 C₄', '2 σᵥ', '2 σd']);
  assert.deepEqual(sum('Td'), ['4 C₃', '3 C₂, S₄', '6 σd']);
  assert.deepEqual(sum('Oh'), ['3 C₄', '4 C₃, S₆', '6 C₂', '3 σₕ', '6 σd', '1 i']);
  assert.deepEqual(sum('D3d'), ['1 C₃, S₆', '3 C₂', '3 σd', '1 i']);
  assert.deepEqual(sum('C2h'), ['1 C₂', '1 σₕ', '1 i']);
  assert.deepEqual(sum('Cs'), ['1 σ']);
  assert.deepEqual(sum('D2d'), ['1 C₂, S₄ (ana eksen)', '2 C₂', '2 σd']);
});

test('doğrusal molekül: sonsuz mertebeli eksen; CO₂ merkezli, CO değil', () => {
  const a = E.elements(S.detect([['O', 0, 0, 1.16], ['C', 0, 0, 0], ['O', 0, 0, -1.16]]));
  assert.equal(a.axes[0].n, Infinity); assert.equal(a.inversion, true); assert.equal(a.planes.length, 1);
  const b = E.elements(S.detect([['O', 0, 0, 1.13], ['C', 0, 0, 0]]));
  assert.equal(b.inversion, false); assert.equal(b.planes.length, 0);
});

test('öğeler molekülü kendine götürür: eksen kütle merkezinden geçer, düzlem normali birimdir', () => {
  const info = S.detect(MOL.C3v);
  const e = E.elements(info);
  assert.ok(Math.abs(Math.abs(e.axes[0].dir[2]) - 1) < 1e-6);
  for (const p of e.planes) { assert.ok(Math.abs(Math.hypot(...p.normal) - 1) < 1e-9); assert.ok(Math.abs(p.normal[2]) < 1e-6); }
});
