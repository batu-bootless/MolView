/* Yapı ağacı (fonksiyonel gruplar, ağaç verisi) ve yön küpü dönüşümleri. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../js/shape.js');
const Tree = require('../../js/scene-tree.js');
const Cube = require('../../js/view-cube.js');

/** Bağ listesinden atomlar: mol('CCO', [[0,1],[1,2]]) → { elem, index, bonds, bondOrder } */
function mol(elems, bonds) {
  const at = elems.map((elem, index) => ({ elem, index, bonds: [], bondOrder: [] }));
  for (const [i, j, o = 1] of bonds) { at[i].bonds.push(j); at[i].bondOrder.push(o); at[j].bonds.push(i); at[j].bondOrder.push(o); }
  return at;
}
const names = (at) => Tree.groups(at).map((g) => g.name).sort();

test('fonksiyonel gruplar', () => {
  // Asetik asit, metil asetat, asetamit
  assert.deepEqual(names(mol(['C', 'C', 'O', 'O', 'H'], [[0, 1], [1, 2, 2], [1, 3], [3, 4]])), ['Karboksilik asit']);
  assert.deepEqual(names(mol(['C', 'C', 'O', 'O', 'C'], [[0, 1], [1, 2, 2], [1, 3], [3, 4]])), ['Ester']);
  assert.deepEqual(names(mol(['C', 'C', 'O', 'N'], [[0, 1], [1, 2, 2], [1, 3]])), ['Amit']);
  // Etanol, dimetil eter, aseton, asetonitril, metilamin, klorometan
  assert.deepEqual(names(mol(['C', 'C', 'O', 'H'], [[0, 1], [1, 2], [2, 3]])), ['Hidroksil']);
  assert.deepEqual(names(mol(['C', 'O', 'C'], [[0, 1], [1, 2]])), ['Eter']);
  assert.deepEqual(names(mol(['C', 'C', 'O', 'C'], [[0, 1], [1, 2, 2], [1, 3]])), ['Keton']);
  assert.deepEqual(names(mol(['C', 'C', 'N'], [[0, 1], [1, 2, 3]])), ['Nitril']);
  assert.deepEqual(names(mol(['C', 'N', 'H', 'H'], [[0, 1], [1, 2], [1, 3]])), ['Amin']);
  assert.deepEqual(names(mol(['C', 'Cl'], [[0, 1]])), ['Halojen']);
  // Üre
  assert.deepEqual(names(mol(['C', 'O', 'N', 'N'], [[0, 1, 2], [0, 2], [0, 3]])), ['Üre']);
});

test('pirol azotu amin sayılmaz, anilin sayılır', () => {
  const pyrrole = mol(['N', 'C', 'C', 'C', 'C', 'H'], [[0, 1], [1, 2, 2], [2, 3], [3, 4, 2], [4, 0], [0, 5]]);
  assert.deepEqual(names(pyrrole), []);
  const aniline = mol(['C', 'C', 'C', 'C', 'C', 'C', 'N'], [[0, 1, 2], [1, 2], [2, 3, 2], [3, 4], [4, 5, 2], [5, 0], [0, 6]]);
  assert.deepEqual(names(aniline), ['Amin']);
});

test('küçük molekül ağacı: halkalar, gruplar, elementler; ayrı parçalar bileşen olur', () => {
  const aniline = mol(['C', 'C', 'C', 'C', 'C', 'C', 'N'], [[0, 1, 2], [1, 2], [2, 3, 2], [3, 4], [4, 5, 2], [5, 0], [0, 6]]);
  const m = Tree.model(aniline, { isMacro: false });
  assert.deepEqual(m.map((n) => n.id), ['rings', 'groups', 'elements']);
  assert.deepEqual(m[0].kids()[0].atoms.slice().sort(), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(m[2].kids().map((k) => [k.label, k.count]), [['C', 6], ['N', 1]]);
  const salt = Tree.model(mol(['Na', 'Cl'], []), { isMacro: false });
  assert.equal(salt[0].id, 'parts');
  assert.deepEqual(salt[0].kids().map((k) => k.label), ['Na', 'Cl']);
});

test('protein ağacı: zincir → kalıntı, ligand, iyon, su', () => {
  const at = [
    { elem: 'N', resn: 'GLY', chain: 'A', resi: 1 }, { elem: 'C', resn: 'GLY', chain: 'A', resi: 1 }, { elem: 'N', resn: 'ALA', chain: 'A', resi: 2 },
    { elem: 'N', resn: 'SER', chain: 'B', resi: 1 },
    { elem: 'C', resn: 'HEM', chain: 'A', resi: 90, hetflag: true }, { elem: 'N', resn: 'HEM', chain: 'A', resi: 90, hetflag: true },
    { elem: 'Na', resn: 'NA', chain: 'A', resi: 91, hetflag: true }, { elem: 'O', resn: 'HOH', chain: 'A', resi: 101, hetflag: true },
  ];
  const m = Tree.model(at, { isMacro: true });
  assert.deepEqual(m.map((n) => [n.id, n.count]), [['chains', 2], ['lig', 1], ['ion', 1], ['water', 1]]);
  const [a, b] = m[0].kids();
  assert.deepEqual([a.label, a.count, a.atoms, b.count], ['A', 2, [0, 1, 2], 1]);
  assert.deepEqual(a.kids().map((r) => r.label), ['GLY1', 'ALA2']);
  assert.deepEqual(m[1].kids()[0].atoms, [4, 5]);
});

test('yön küpü: kuaterniyon CSS dönüşümüne çevrilir', () => {
  const S = Math.SQRT1_2;
  const nums = (q) => Cube.cssMatrix(q).slice(9, -1).split(',').map(Number);
  assert.deepEqual(nums([0, 0, 0, 1]), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  // x çevresinde 90°: sahnede y → z (izleyiciye). Küpün üst yüzü (CSS −y) izleyiciye bakmalı
  const m = nums([S, 0, 0, S]);
  assert.ok(Math.abs(-m[6] - 1) < 1e-4, `üst yüz izleyicide: ${m}`);
  // Köşe bakışı: yukarı yön birim ve bakışa dik
  for (const s of [[1, 1, 1], [-1, 1, 1], [1, -1, -1]]) {
    const [back, up] = Cube.iso(...s);
    assert.ok(Math.abs(Math.hypot(...up) - 1) < 1e-9 && Math.abs(back.reduce((t, x, i) => t + x * up[i], 0)) < 1e-9 && up[1] > 0);
  }
});
