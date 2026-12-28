/* Diyagramda 2B çizim (js/ix-edit.js): düzlem eşlemesi ve boş yön */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../../js/ix-edit.js');

const scene = (P, Q) => ({ P, ligand: { xyz: Q, atoms: P.map((_, i) => i) } });

test('2B nokta, ligandın 3B düzlemine düşer', () => {
  // z = 0 düzlemindeki kare: 2B (x, y) → 3B (x, −y, 0)
  const P = [[0, 0], [2, 0], [2, 2], [0, 2]];
  const Q = [[0, 0, 0], [2, 0, 0], [2, -2, 0], [0, -2, 0]];
  const p = E.place(scene(P, Q), [1, 1]);
  assert.ok(Math.hypot(p[0] - 1, p[1] + 1, p[2]) < 1e-6, p.join(','));
});

test('eğik düzlemde de atomların kendi yerleri çıkar', () => {
  const P = [[0, 0], [1, 0], [0, 1], [1, 1]];
  const Q = P.map(([x, y]) => [x, -y, 0.5 * x + 0.25 * y]);
  for (let i = 0; i < P.length; i++) {
    const p = E.place(scene(P, Q), P[i]);
    assert.ok(Math.hypot(p[0] - Q[i][0], p[1] - Q[i][1], p[2] - Q[i][2]) < 1e-6, `${i}: ${p.join(',')}`);
  }
});

test('tek atomlu yapıda kayma ile yerleştirir', () => {
  const p = E.place(scene([[1, 1]], [[5, 5, 5]]), [2, 0]);
  assert.deepEqual(p.map((x) => Math.round(x * 100) / 100), [6, 6, 5]);
});

test('yeni atom, komşuların tersi yönde ve bağ boyu uzaklıkta durur', () => {
  const at = [
    { elem: 'C', x: 0, y: 0, z: 0, bonds: [1] },
    { elem: 'C', x: -1.5, y: 0, z: 0, bonds: [0] },
  ];
  const p = E.freeSpot({ viewer: { atoms: at } }, 0, 'O');
  assert.ok(p[0] > 1.3 && p[0] < 1.5, p.join(','));
  assert.ok(Math.abs(p[1]) < 1e-9 && Math.abs(p[2]) < 1e-9);
});

test('pivot sıfırlanır', () => {
  E.pivot = 4;
  assert.equal(E.pivot, 4);
  E.reset();
  assert.equal(E.pivot, -1);
});
