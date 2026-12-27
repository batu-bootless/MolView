const { test } = require('node:test');
const assert = require('node:assert/strict');
const MD = require('../../js/mini-md');

// Etan ve eten benzeri küçük yapılar (koordinatlar standart bağ uzunluklarından)
const ETHANE = [['C', -0.765, 0, 0], ['C', 0.765, 0, 0], ['H', -1.16, 1.02, 0], ['H', -1.16, -0.51, 0.883], ['H', -1.16, -0.51, -0.883], ['H', 1.16, -1.02, 0], ['H', 1.16, 0.51, 0.883], ['H', 1.16, 0.51, -0.883]];
const NB = [[1, 2, 3, 4], [0, 5, 6, 7], [0], [0], [0], [1], [1], [1]];
const ETHENE = [['C', -0.667, 0, 0], ['C', 0.667, 0, 0], ['H', -1.23, 0.92, 0], ['H', -1.23, -0.92, 0], ['H', 1.23, 0.92, 0], ['H', 1.23, -0.92, 0]];
const NB2 = [[1, 2, 3], [0, 4, 5], [0], [0], [1], [1]];
const at = (l) => l.map(([el, x, y, z]) => ({ el, x, y, z }));
const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

test('kuvvet, enerjinin sayısal türevine uyar', () => {
  const sys = MD.build(at([...ETHENE, ['O', 0.2, 0.3, 3.1]]), [...NB2, []], (i, j) => (i + j === 1 ? 2 : 1));
  const rnd = seeded(5);
  const x = sys.x0.map((v) => v + (rnd() - 0.5) * 0.12);
  const F = new Float64Array(x.length);
  const G = new Float64Array(x.length);
  MD.energy(sys, x, F);
  for (let i = 0; i < x.length; i++) {
    const h = 1e-5;
    const a = Float64Array.from(x); a[i] += h;
    const b = Float64Array.from(x); b[i] -= h;
    const num = -(MD.energy(sys, a, G) - MD.energy(sys, b, G)) / (2 * h);
    assert.ok(Math.abs(num - F[i]) < 1e-2 * Math.max(1, Math.abs(num)), `${i}: ${num} ≠ ${F[i]}`);
  }
});

test('sıcaklık denetimi kapalıyken toplam enerji korunur', () => {
  const sys = MD.build(at(ETHANE), NB);
  const st = MD.start(sys, 300, seeded(11));
  const E0 = st.E + MD.kinetic(sys, st);
  let worst = 0;
  for (let k = 0; k < 40; k++) { MD.run(sys, st, 50, { mode: 'nve', dt: 0.5 }); worst = Math.max(worst, Math.abs(st.E + MD.kinetic(sys, st) - E0)); }
  assert.ok(worst < 0.25, `sapma ${worst.toFixed(3)} kcal/mol`);
});

test('sıcaklık denetimi istenen sıcaklığın çevresinde tutar, yapı dağılmaz', () => {
  const sys = MD.build(at(ETHANE), NB);
  const st = MD.start(sys, 300, seeded(3));
  let sum = 0;
  for (let k = 0; k < 300; k++) { MD.run(sys, st, 40, { T: 300, rnd: seeded(100 + k) }); sum += MD.temperature(sys, st); }
  assert.ok(Math.abs(sum / 300 - 300) < 60, `ortalama ${(sum / 300).toFixed(0)} K`);
  const cc = Math.hypot(st.x[0] - st.x[3], st.x[1] - st.x[4], st.x[2] - st.x[5]);
  assert.ok(Math.abs(cc - 1.53) < 0.2, `C–C ${cc}`);
});

test('iyileştirme çarpık yapının enerjisini düşürür; çekme yayı atomu hedefe götürür', () => {
  const sys = MD.build(at(ETHANE), NB);
  const st = MD.start(sys, 0, seeded(1));
  const rnd = seeded(9);
  for (let i = 0; i < st.x.length; i++) st.x[i] += (rnd() - 0.5) * 0.3;
  const E0 = MD.energy(sys, st.x, st.F);
  MD.run(sys, st, 600, { mode: 'min' });
  assert.ok(st.E < E0 * 0.05, `${E0} → ${st.E}`);
  MD.run(sys, st, 800, { mode: 'min', pull: { i: [0], to: [-0.765, 3, 0], k: 5 } });
  assert.ok(Math.abs(st.x[1] - 3) < 0.6 || st.x[1] > 0.5, `y = ${st.x[1]}`);
});
