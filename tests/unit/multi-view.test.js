'use strict';
/* Yapıları yan yana karşılaştırma (js/multi-view.js): bölme düzeni, birebir çakıştırma, ortak ölçüm. */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const MV = require('../../js/multi-view.js');
const A = require('../../js/align.js');

const mol = (list) => list.map(([elem, x, y, z]) => ({ elem, x, y, z }));
// Hidrojen peroksit benzeri dört atom + iki ağır atom
const ref = mol([['C', 0, 0, 0], ['C', 1.5, 0, 0], ['O', 2.1, 1.2, 0], ['N', -0.6, -1.1, 0.8], ['H', 2.9, 1.1, 0.4], ['H', -0.4, 0.6, -0.8]]);

describe('Yan yana karşılaştırma', () => {
  it('bölme düzeni', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 9].map(MV.gridOf), [[1, 1], [1, 1], [1, 2], [1, 3], [2, 2], [2, 3], [2, 3], [3, 3], [3, 3]]);
  });

  it('aynı sıradaki yapı birebir oturtulur; hidrojenler eşlemeye girmez', () => {
    const c = Math.cos(1.1), s = Math.sin(1.1);
    const other = ref.map((a) => ({ elem: a.elem.toLowerCase(), x: c * a.x - s * a.y + 3, y: s * a.x + c * a.y - 2, z: a.z + 5 }));
    other[4].x += 1; // hidrojen oynadı: ağır atomların uyumu değişmez
    const f = MV.fitSame(ref, other);
    assert.equal(f.n, 4);
    assert.ok(f.rmsd < 1e-6);
    A.applyTransform(other, f);
    for (let i = 0; i < 4; i++) assert.ok(Math.hypot(other[i].x - ref[i].x, other[i].y - ref[i].y, other[i].z - ref[i].z) < 1e-6);
  });

  it('element sırası farklıysa eşlenmez; üçten az atom oturtulmaz', () => {
    assert.equal(MV.fitSame(ref, [ref[1], ref[0], ref[3], ref[2], ref[4], ref[5]]), null);
    assert.equal(MV.fitSame(ref, ref.slice(0, 5)), null);
    assert.equal(MV.fitSame(ref.slice(0, 2), ref.slice(0, 2)), null);
  });

  it('seçilen atomların ölçüsü', () => {
    assert.deepEqual(MV.measure(ref, []), null);
    assert.equal(MV.measure(ref, [0, 9]), null);
    assert.equal(MV.measure(ref, [2]).text, 'O3');
    const d = MV.measure(ref, [0, 1]);
    assert.equal(d.kind, 'distance');
    assert.equal(d.text, 'C1–C2 1,500 Å');
    assert.equal(MV.measure(ref, [0, 1, 2]).kind, 'angle');
    assert.ok(Math.abs(MV.measure(ref, [0, 1, 2]).value - 116.565) < 0.01);
    assert.equal(MV.measure(ref, [3, 0, 1, 2]).kind, 'dihedral');
  });
});
