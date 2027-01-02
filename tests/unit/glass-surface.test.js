'use strict';
// Cam yüzey: zincir kümeleri, damla yoğunluğu ve ızgara (js/glass-surface.js)
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../../js/glass-surface.js');

const at = (x, y, z, o = {}) => ({ x, y, z, elem: 'C', chain: 'A', resn: 'ALA', hetflag: false, ...o });

test('cam yüzey: makromolekülde zincir başına küme; su, yabancı grup ve hidrojen dışarıda', () => {
  const atoms = [
    ...[0, 1, 2, 3, 4].map((i) => at(i, 0, 0, { chain: 'A' })),
    ...[0, 1, 2, 3].map((i) => at(i, 5, 0, { chain: 'B' })),
    at(0, 0, 1, { chain: 'A', elem: 'H' }),
    at(9, 9, 9, { chain: 'A', resn: 'HOH', hetflag: true, elem: 'O' }),
    at(8, 8, 8, { chain: 'A', resn: 'HEM', hetflag: true }),
    at(7, 7, 7, { chain: 'C' }), // dörtten az atomlu zincir: zarf çizilmez
  ];
  const g = G.groups(atoms, true);
  assert.deepEqual(g.map((x) => [x.key, x.atoms.length]), [['A', 5], ['B', 4]]);
  // Küçük molekülde bütün ağır atomlar tek küme; süzgeç uygulanır
  const small = G.groups(atoms, false, (a) => a.chain !== 'B');
  assert.equal(small.length, 1);
  assert.equal(small[0].atoms.length, 5 + 2 + 1); // A'nın beşi, su oksijeni, yabancı grup, C zinciri
});

test('cam yüzey: tek atomun zarfı tam van der Waals yarıçapındadır', () => {
  const a = [at(0, 0, 0)];
  const R = G.radius('C');
  assert.equal(R, 1.7);
  assert.ok(Math.abs(G.value(a, [R, 0, 0]) - 1) < 1e-12);
  assert.ok(G.value(a, [R - 0.2, 0, 0]) > 1 && G.value(a, [R + 0.2, 0, 0]) < 1);
  assert.equal(G.radius('Xx'), 1.8, 'tanınmayan element');
});

test('cam yüzey: ızgara küp dosyası sırasındadır ve doğrudan toplamla eşleşir', () => {
  const atoms = [at(0, 0, 0), at(1.5, 0.3, -0.4, { elem: 'N' }), at(-1.2, 1.1, 0.7, { elem: 'O' })];
  const d = G.grid(atoms, { spacing: 0.5, pad: 4 });
  const [nx, ny, nz] = d.n;
  assert.equal(d.data.length, nx * ny * nz);
  assert.equal(d.spacing, 0.5);
  for (const [i, j, k] of [[8, 9, 10], [5, 12, 7], [11, 8, 9], [0, 0, 0]]) {
    const p = [d.origin[0] + i * d.spacing, d.origin[1] + j * d.spacing, d.origin[2] + k * d.spacing];
    const want = G.value(atoms, p);
    const got = d.data[(i * ny + j) * nz + k];
    // Kesme: her atomun katkısı 0,01'in altındaysa atlanır
    assert.ok(Math.abs(got - want) <= 0.01 * atoms.length + 1e-6, `${i},${j},${k}: ${got} ~ ${want}`);
  }
  // Kutu atomları her yönde pad kadar aşar
  assert.ok(d.origin[0] <= -1.2 - 4 + 1e-9 && d.origin[0] + (nx - 1) * d.spacing >= 1.5 + 4 - 1e-9);
});

test('cam yüzey: sık atomlu bölgede zarf dışa doğru şişer ve yumuşar', () => {
  const cluster = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) cluster.push(at(i * 1.5, j * 1.5, k * 1.5));
  // Kümenin dış yüzünden 1,7 Å uzakta (tek atomun yüzeyi) yoğunluk hâlâ 1'in üstündedir
  assert.ok(G.value(cluster, [2.25, 2.25, 4.5 + 1.7]) > 1);
  // Atomlar arasındaki boşluklar dolar: iki atomun ortası da içeride kalır
  assert.ok(G.value(cluster, [0.75, 0.75, 0.75]) > 1);
});

test('cam yüzey: büyük yapıda ızgara sınırlanır, aralık büyür', () => {
  const far = [at(0, 0, 0), at(200, 200, 200)];
  const d = G.grid(far, { spacing: 0.5, maxPoints: 1e5 });
  assert.ok(d.n[0] * d.n[1] * d.n[2] <= 1.3e5, String(d.n));
  assert.ok(d.spacing > 0.5);
  assert.equal(G.grid([], {}), null);
  assert.equal(G.grid(far, { blob: 0.3 }), null, 'damla üssü negatif olmalı');
});

test('cam yüzey: renk beyaza doğru açılır', () => {
  assert.equal(G.tint('#000000', 0), '#000000');
  assert.equal(G.tint('#000000', 1), '#ffffff');
  assert.equal(G.tint('#ca932e', 0.5), '#e5c997');
  assert.equal(G.tint(0x102030, 0), '#102030');
  assert.equal(G.tint('bozuk', 0), '#9fb7d9');
});
