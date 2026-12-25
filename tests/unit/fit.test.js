'use strict';
// Eğri uydurma, tepe, türev, integral ve düzleştirme (js/fit.js)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const F = require('../../js/fit.js');

const near = (a, b, t) => assert.ok(Math.abs(a - b) <= t, `${a} ≠ ${b} (±${t})`);
const grid = (n, h, x0 = 0) => Array.from({ length: n }, (_, i) => x0 + i * h);
function rnd(seed = 3) { let s = seed >>> 0; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 - 0.5; }; }

test('doğru ve polinom: katsayılar tam, gürültüde R² yüksek', () => {
  const x = grid(40, 0.25);
  const lin = F.linear(x, x.map((v) => 3 * v - 1));
  near(lin.a, 3, 1e-9);
  near(lin.b, -1, 1e-9);
  near(lin.r2, 1, 1e-12);
  assert.equal(lin.text, 'y = 3·x − 1');
  const p2 = F.poly(x, x.map((v) => 2 * v * v - 3 * v + 1), 2);
  [1, -3, 2].forEach((c, i) => near(p2.c[i], c, 1e-8));
  assert.equal(p2.text, 'y = 1 − 3·x + 2·x^2');
  const p3 = F.poly(x, x.map((v) => v ** 3 - 2 * v), 3);
  near(p3.c[3], 1, 1e-7);
  near(p3.rmse, 0, 1e-7);
  // Gürültülü doğru: eğim korunur, R² 1'in biraz altında
  const r = rnd();
  const noisy = F.linear(x, x.map((v) => 3 * v - 1 + 0.2 * r()));
  near(noisy.a, 3, 0.05);
  assert.ok(noisy.r2 > 0.99 && noisy.r2 < 1);
  assert.ok(noisy.r2adj <= noisy.r2);
  assert.equal(F.poly([1, 2], [1, 2], 5).deg, 1); // nokta sayısı dereceyi sınırlar
  assert.equal(F.linear([1], [1]), null);
});

test('üstel ve kuvvet uydurma', () => {
  const x = grid(40, 0.25);
  const e = F.exponential(x, x.map((v) => 2.5 * Math.exp(-0.7 * v)));
  near(e.a, 2.5, 1e-6);
  near(e.k, -0.7, 1e-6);
  near(e.halfLife, Math.log(2) / 0.7, 1e-5);
  const p = F.power(x.slice(1), x.slice(1).map((v) => 2 * v ** 1.5));
  near(p.a, 2, 1e-8);
  near(p.n, 1.5, 1e-8);
  assert.equal(F.exponential([0, 1, 2], [1, -1, 1]), null); // işaret değişirse uydurulmaz
  assert.equal(F.power([-1, 1, 2], [1, 1, 1]), null);
});

test('Gauss ve Lorentz tepesi: genlik, yer, genişlik ve alan', () => {
  const x = grid(120, 0.1);
  const g = F.gauss(x, x.map((v) => 1.2 + 4 * Math.exp(-((v - 5) ** 2) / (2 * 0.8 * 0.8))));
  near(g.A, 4, 1e-6);
  near(g.x0, 5, 1e-6);
  near(g.w, 0.8, 1e-6);
  near(g.y0, 1.2, 1e-6);
  near(g.fwhm, 2 * Math.sqrt(2 * Math.log(2)) * 0.8, 1e-5);
  near(g.area, 4 * 0.8 * Math.sqrt(2 * Math.PI), 1e-4);
  near(g.r2, 1, 1e-9);
  const l = F.lorentz(x, x.map((v) => 0.5 + 3 / (((v - 4) ** 2) / (0.6 * 0.6) + 1)));
  near(l.A, 3, 1e-6);
  near(l.x0, 4, 1e-6);
  near(l.fwhm, 1.2, 1e-5);
  near(l.area, 3 * 0.6 * Math.PI, 1e-4);
  // Taban çizgisi kapalıyken y0 sıfır kalır
  const g0 = F.gauss(x, x.map((v) => 4 * Math.exp(-((v - 5) ** 2) / (2 * 0.8 * 0.8))), { baseline: false });
  assert.equal(g0.y0, 0);
  near(g0.A, 4, 1e-6);
  assert.equal(F.fit('gauss', x, x.map(() => 0)).kind, 'gauss');
  assert.equal(F.fit('yok', x, x), null);
});

test('tepe bulma: yer, belirginlik ve yarı yükseklik genişliği', () => {
  const x = grid(400, 0.05);
  const y = x.map((v) => 3 * Math.exp(-((v - 4) ** 2) / (2 * 0.3 * 0.3)) + 1 * Math.exp(-((v - 12) ** 2) / (2 * 0.5 * 0.5)) + 0.05 * Math.exp(-((v - 8) ** 2) / 0.02));
  const all = F.peaks(x, y);
  assert.ok(all.length >= 3);
  const big = F.peaks(x, y, { prominence: 0.5 });
  assert.equal(big.length, 2);
  near(big[0].x, 4, 0.05);
  near(big[1].x, 12, 0.05);
  near(big[0].prominence, 3, 0.01);
  near(big[0].fwhm, 2.3548 * 0.3, 0.05);
  assert.equal(F.peaks(x, y, { n: 1 })[0].x, big[0].x);
  assert.equal(F.peaks(x, y, { min: 2 }).length, 1);
});

test('türev, integral ve alan', () => {
  const x = grid(100, 0.1);
  const d = F.derivative(x, x.map((v) => v * v));
  near(d[50], 2 * x[50], 1e-9);
  const d2 = F.derivative(x, x.map((v) => v * v), { order: 2 });
  near(d2[50], 2, 1e-8);
  // Eşit olmayan aralık
  const xu = [0, 0.1, 0.35, 0.8, 1.6];
  const du = F.derivative(xu, xu.map((v) => 3 * v + 2));
  du.forEach((v) => near(v, 3, 1e-9));
  near(F.integral(x, x.map((v) => v)), (x[x.length - 1] ** 2) / 2, 1e-6);
  const cum = F.integral(x, x.map(() => 2), { cumulative: true });
  near(cum[cum.length - 1], 2 * x[x.length - 1], 1e-9);
  near(F.area(x, x.map(() => 1), 1, 3), 2, 1e-9); // dikdörtgen
  near(F.area([5, 3, 1, 0], [2, 2, 2, 2], 0.5, 4), 7, 1e-9); // azalan x: uçtaki parçalar da sayılır
  const s = F.stats(x, x.map((v) => v), 2, 4);
  near(s.min, 2, 0.1);
  near(s.max, 4, 0.1);
  near(s.mean, 3, 0.05);
  assert.equal(F.stats(x, x, 100, 200), null);
});

test('düzleştirme: gürültü azalır, tepe korunur', () => {
  const x = grid(200, 0.05);
  const pure = x.map((v) => Math.exp(-((v - 5) ** 2) / (2 * 0.5 * 0.5)));
  const r = rnd(17);
  const noisy = pure.map((v) => v + 0.05 * r());
  const sg = F.smooth(noisy, { window: 11 });
  const err = (a) => Math.sqrt(a.reduce((s, v, i) => s + (v - pure[i]) ** 2, 0) / a.length);
  assert.ok(err(sg) < err(noisy) / 1.8, `${err(sg)} < ${err(noisy)}`);
  near(Math.max(...sg), 1, 0.05); // Savitzky–Golay tepeyi bastırmaz
  const mean = F.smooth(noisy, { window: 11, kind: 'mean' });
  assert.ok(err(mean) < err(noisy));
  assert.ok(Math.max(...mean) < Math.max(...sg) + 1e-9); // kayan ortalama tepeyi düşürür
  assert.deepEqual(F.smooth([1, 2], { window: 5 }), [1, 2]);
  assert.equal(F.smooth(pure, { window: 4 }).length, pure.length);
});
