'use strict';
// Yakınsama çalışması: basamaklar, farklar, sınıra uzatma (js/conv-study.js)
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../js/calc-data.js');
const S = require('../../js/conv-study.js');

const near = (a, b, t = 1e-6) => assert.ok(Math.abs(a - b) <= t, `${a} ≠ ${b}`);

test('temel set basamakları açık ayarın ailesinden gelir', () => {
  const def2 = S.steps('basis', { basis: 'def2-tzvp' });
  assert.deepEqual(def2.map((s) => s.key), ['def2-svp', 'def2-tzvp', 'def2-qzvp']);
  assert.deepEqual(def2.map((s) => s.label), ['def2-SVP', 'def2-TZVP', 'def2-QZVP']);
  assert.ok(def2[0].cost < def2[2].cost);
  const cc = S.steps('basis', { basis: 'aug-cc-pvtz' });
  assert.deepEqual(cc.map((s) => s.X), [2, 3, 4]);
  assert.deepEqual(cc[1].patch, { basis: 'aug-cc-pvtz' });
  assert.equal(S.steps('basis', {})[0].key, 'def2-svp'); // ailesi bilinmeyen ayar def2 merdivenine düşer
});

test('ızgara, k noktası ve kesme basamakları', () => {
  assert.deepEqual(S.steps('grid', { grid: 3 }).map((s) => s.patch.grid), [2, 3, 4, 5]);
  const k = S.steps('kpoints', { pbcK: '3 3 2' });
  assert.deepEqual(k.map((s) => s.key), ['3x3x2', '4x4x3', '5x5x4', '6x6x5']);
  assert.deepEqual(k[0].patch, { pbcDensity: 'custom', pbcK: '3 3 2' });
  assert.ok(k[0].cost < k[3].cost);
  // Hücre verilince k ağı hücre kenarıyla ters orantılı başlar
  assert.deepEqual(S.kmesh({}, { cell: { a: 4, b: 4, c: 20 } }), [5, 5, 1]); // uzun eksende daha seyrek
  assert.deepEqual(S.steps('cutoff', { pbcQuality: 'fast' }).map((s) => s.key), ['fast', 'normal', 'fine']);
  assert.deepEqual(S.steps('cutoff', { pbcQuality: 'fine' }).map((s) => s.key), ['normal', 'fine']);
  assert.deepEqual(S.steps('yok', {}), []);
});

test('Helgaker X⁻³ uzatması ve Aitken kestirimi', () => {
  // E(X) = E∞ + A·X⁻³ verisinden E∞ tam olarak geri çıkar
  const Einf = -76.4321;
  const A = 0.5;
  const pts = [2, 3, 4].map((X) => ({ key: `X${X}`, label: `X${X}`, X, E: Einf + A / X ** 3, cost: X }));
  const c = S.cbs(pts);
  assert.equal(c.kind, 'helgaker');
  near(c.E, Einf, 1e-9);
  assert.match(c.note, /X⁻³/);
  // Kardinal sayısız, geometrik yakınsayan dizide Aitken
  const g = [0, 1, 2, 3].map((i) => ({ key: `g${i}`, E: -10 + 0.4 * Math.pow(0.25, i), cost: i + 1 }));
  const a = S.cbs(g);
  assert.equal(a.kind, 'aitken');
  near(a.E, -10, 1e-9);
  assert.equal(S.cbs([{ key: 'a', E: 1 }]), null);
  assert.equal(S.cbs([{ key: 'a', E: 1 }, { key: 'b', E: 2 }, { key: 'c', E: 4 }]), null); // uzaklaşan dizi
});

test('çözümleme: sınıra fark, hedefi tutan en ucuz basamak, yakınsama kararı', () => {
  const Einf = -76;
  const pts = [2, 3, 4].map((X) => ({ key: `X${X}`, label: `X${X}`, X, E: Einf + 1 / X ** 3, cost: X ** 3 }));
  const r = S.analyze(pts, { target: 1 });
  near(r.limit.E, Einf, 1e-9);
  // X=2: 1/8 Eh = 78 kcal/mol
  near(r.rows[0].dLimit, (1 / 8) * 627.509474063, 1e-6);
  assert.deepEqual(r.rows.map((x) => x.ok), [false, false, false]);
  assert.equal(r.best, null);
  assert.equal(r.converged, false);
  near(r.rows[1].dPrev, (1 / 27 - 1 / 8) * 627.509474063, 1e-6);
  // Gevşek hedefte en ucuz (en düşük maliyetli) uyan basamak seçilir
  const r2 = S.analyze(pts, { target: 100 });
  assert.equal(r2.best.key, 'X2');
  assert.equal(r2.converged, true);
  // Verilen başvuru enerjisine göre fark
  const r3 = S.analyze(pts, { target: 1, ref: pts[2].E });
  assert.equal(r3.rows[2].dLimit, 0);
  assert.equal(r3.best.key, 'X4');
  // Eksik enerji satırı boş kalır
  const r4 = S.analyze([{ key: 'a', E: -1, cost: 1 }, { key: 'b', E: null, cost: 2 }], { target: 1 });
  assert.equal(r4.rows[1].dLimit, null);
  assert.equal(S.analyze([]).rows.length, 0);
});
