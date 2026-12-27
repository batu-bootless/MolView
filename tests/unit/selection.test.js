'use strict';
/* Seçim çekirdeği: süzgeçler, düzeyler, komşuluk ve sorgular. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../js/shape.js');
require('../../js/scene-tree.js');
const S = require('../../js/selection.js');

/** Asetik asit, su ve ayrı bir metan: yalnız element ve bağ. */
function mol(elems, bonds, xyz = []) {
  const at = elems.map((elem, index) => ({ elem, index, x: (xyz[index] || [index * 1.5])[0], y: (xyz[index] || [0, 0])[1] || 0, z: 0, bonds: [], bondOrder: [] }));
  for (const [i, j, o = 1] of bonds) { at[i].bonds.push(j); at[i].bondOrder.push(o); at[j].bonds.push(i); at[j].bondOrder.push(o); }
  return at;
}
// Etilbenzen: halka 0–5, CH2 6, CH3 7; ardından ayrı H2O (8–10)
const phet = mol(['C', 'C', 'C', 'C', 'C', 'C', 'C', 'C', 'O', 'H', 'H'], [[0, 1, 2], [1, 2], [2, 3, 2], [3, 4], [4, 5, 2], [5, 0], [0, 6], [6, 7], [8, 9], [8, 10]]);

/** İki zincirli küçük protein: A 1–2 (GLY, SER), B 1 (LYS), ligand LIG 9, su HOH 20. */
function prot() {
  const l = [
    ['N', 'N', 'GLY', 1, 'A'], ['CA', 'C', 'GLY', 1, 'A'], ['C', 'C', 'GLY', 1, 'A'], ['O', 'O', 'GLY', 1, 'A'],
    ['N', 'N', 'SER', 2, 'A'], ['CA', 'C', 'SER', 2, 'A'], ['CB', 'C', 'SER', 2, 'A'], ['OG', 'O', 'SER', 2, 'A'],
    ['CA', 'C', 'LYS', 1, 'B'], ['NZ', 'N', 'LYS', 1, 'B'],
    ['C1', 'C', 'LIG', 9, 'A', 1], ['O1', 'O', 'LIG', 9, 'A', 1], ['O', 'O', 'HOH', 20, 'A', 1], ['ZN', 'Zn', 'ZN', 30, 'A', 1],
  ];
  const at = l.map(([atom, elem, resn, resi, chain, het], index) => ({ atom, elem, resn, resi, chain, hetflag: !!het, index, x: index * 2, y: 0, z: 0, bonds: [], bondOrder: [] }));
  for (const [i, j] of [[0, 1], [1, 2], [2, 3], [2, 4], [4, 5], [5, 6], [6, 7], [8, 9], [10, 11]]) { at[i].bonds.push(j); at[j].bonds.push(i); at[i].bondOrder.push(1); at[j].bondOrder.push(1); }
  return at;
}
const P = prot();

test('küçük molekülde süzgeçler', () => {
  assert.deepEqual(S.expand(phet, 6, 'atom'), [6]);
  assert.deepEqual(S.expand(phet, 6, 'bond', 7), [6, 7]);
  assert.deepEqual(S.expand(phet, 2, 'ring'), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(S.expand(phet, 7, 'ring'), [], 'halkada olmayan atom süzgece uymaz');
  assert.deepEqual(S.expand(phet, 7, 'molecule'), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(S.expand(phet, 9, 'molecule'), [8, 9, 10]);
  assert.deepEqual(S.expand(phet, 0, 'residue'), []);
});

test('proteinde süzgeçler', () => {
  assert.deepEqual(S.expand(P, 7, 'residue'), [4, 5, 6, 7]);
  assert.deepEqual(S.expand(P, 7, 'sidechain'), [6, 7]);
  assert.deepEqual(S.expand(P, 7, 'backbone'), [4, 5]);
  assert.deepEqual(S.expand(P, 0, 'chain'), [0, 1, 2, 3, 4, 5, 6, 7], 'ligand ve su zincire girmez');
  assert.deepEqual(S.expand(P, 10, 'ligand'), [10, 11]);
  assert.deepEqual(S.expand(P, 12, 'ligand'), []);
  assert.deepEqual(S.expand(P, 12, 'water'), [12]);
});

test('üst ve alt düzey', () => {
  let s = S.level(P, [6], 1);
  assert.deepEqual(s, [4, 5, 6, 7], 'atom → kalıntı');
  s = S.level(P, s, 1);
  assert.deepEqual(s, [0, 1, 2, 3, 4, 5, 6, 7], 'kalıntı → zincir');
  assert.equal(S.level(P, s, 1).length, P.length, 'son basamak: tümü');
  assert.deepEqual(S.level(P, [4, 5, 6, 7], -1), [6, 7], 'kalıntı → yan zincir');
  assert.deepEqual(S.level(phet, [2], 1), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(S.level(phet, [], 1), []);
});

test('benzer atomlar ve çevre', () => {
  assert.deepEqual(S.similar(phet, [9]), [9, 10]);
  assert.deepEqual(S.similar(phet, [7]), [7], 'CH3 ile CH2 aynı değildir');
  assert.deepEqual(S.near(P, [0], 4.1), [0, 1, 2]);
});

test('sorgular: Türkçe ve İngilizce, birleştirme, parantez', () => {
  const q = (t, ctx) => S.query(P, t, ctx);
  assert.deepEqual(q('zincir A ve kalıntı 2'), [4, 5, 6, 7]);
  assert.deepEqual(q('chain A and resi 1-2'), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(q('kalıntı 1 zincir B'), [8, 9], 'bağlaç yazılmazsa "ve"');
  assert.deepEqual(q('SER ya da LYS'), [4, 5, 6, 7, 8, 9]);
  assert.deepEqual(q('zincir A ve değil omurga ve değil su ve değil ligand ve değil metal'), [6, 7]);
  assert.deepEqual(q('(zincir B ya da su) ve element O'), [12]);
  assert.deepEqual(q('4,1 Å ligand'), S.near(P, [10, 11], 4.1));
  assert.deepEqual(q('4.1 å içinde ligand'), S.near(P, [10, 11], 4.1));
  assert.deepEqual(q('CA'), [1, 5, 8], 'atom adı');
  assert.deepEqual(q('SER2'), [4, 5, 6, 7]);
  assert.deepEqual(q('ligand'), [10, 11], 'tek atomlu iyon ligand sayılmaz');
  assert.deepEqual(q('iyon'), [13]);
  assert.deepEqual(q('seçim ve element C', { sel: [0, 1, 2] }), [1, 2]);
  assert.deepEqual(S.query(phet, 'halka'), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(S.query(phet, 'O9'), [8], 'element ve sıra no');
});

test('anlaşılmayan sorgu null döner', () => {
  for (const t of ['', 'zincir', 'kalıntı', 'zırva', '(zincir A', 'zincir A)', '5 Å']) assert.equal(S.query(P, t), null, t);
});

test('seçimin kısa adı', () => {
  assert.deepEqual([S.describe(P, []).n, S.describe(P, [4, 5, 6, 7]).text, S.describe(P, [4, 5, 6, 7]).unit], [0, 'SER 2', 'kalıntı']);
  assert.deepEqual([S.describe(P, [4, 5]).n, S.describe(P, [4, 5]).unit], [2, 'atom']);
  assert.equal(S.label(phet, 8), 'O9');
});
