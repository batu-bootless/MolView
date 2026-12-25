'use strict';
// Görünüm hesabı (js/view-fx.js): ara görünüm, döndürme, tur, yan yana stereo eşlemesi
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../../js/view-fx.js');

const near = (a, b, e = 1e-9) => { assert.equal(a.length, b.length); a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < e, `${a} ≠ ${b}`)); };
const A = [1, 2, 3, 50, 0, 0, 0, 1];
const B = [-1, 0, 3, 110, 0, 1, 0, 0];

test('ara görünüm: uçlar aynen, dönme birim ve kısa yaydan, uzaklık logaritmik', () => {
  near(V.mixView(A, B, 0), A);
  near(V.mixView(A, B, 1), B);
  const m = V.mixView(A, B, 0.5);
  near(m.slice(0, 3), [0, 1, 3]);
  assert.ok(Math.abs(150 - m[3] - Math.sqrt(100 * 40)) < 1e-9);
  near(m.slice(4), [0, Math.SQRT1_2, 0, Math.SQRT1_2]); // 180° dönmenin yarısı: 90°
  near(V.slerp([0, 0, 0, 1], [0, 0, 0, -1], 0.3), [0, 0, 0, 1]); // aynı dönme, ters işaret
});

test('ekran ekseninde döndürme: dört kez 90° başa döner; tam dönüşte kareler eşit aralıklı', () => {
  let v = [0, 0, 0, 10, 0.5, 0.5, 0.5, 0.5];
  const q0 = v.slice(4);
  for (let i = 0; i < 4; i++) v = V.turnView(v, 'y', 90);
  near(v.slice(4).map((x) => -x), q0, 1e-9); // 360°: kuaterniyon işaret değiştirir, dönme aynıdır
  near(V.turnView([0, 0, 0, 0, 0, 0, 0, 1], 'y', 90).slice(4), [0, Math.SQRT1_2, 0, Math.SQRT1_2]);
  const t = V.turntable(A, 'y', 36);
  assert.equal(t.length, 36);
  near(t[0], A);
  const ang = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(a.slice(4).reduce((s, x, i) => s + x * b[4 + i], 0)))) * 180) / Math.PI;
  for (let i = 0; i < 36; i++) assert.ok(Math.abs(ang(t[i], t[(i + 1) % 36]) - 10) < 1e-6, `kare ${i}`);
});

test('tur: duraklar bekletilir, döngüde ilk görünüm yinelenmez', () => {
  const t = V.tour([A, B], { move: 5, hold: 3 });
  assert.equal(t.length, 3 + 5 + 3);
  near(t[0], A); near(t[2], A); near(t[10], B);
  const L = V.tour([A, B], { move: 5, hold: 3, loop: true });
  assert.ok(L.length > t.length);
  assert.notDeepEqual(L[L.length - 1], L[0]);
  assert.deepEqual(V.tour([], {}), []);
  assert.equal(V.tour([A], { hold: 4 }).length, 4);
});

test('yan yana stereo: her yarının ortası görüntünün ortasıdır; molekül yarıya sığar', () => {
  assert.deepEqual(V.sideXY({ x: -0.5, y: 0.2 }), { x: 0, y: 0.2 });
  assert.deepEqual(V.sideXY({ x: 0.5, y: 0 }, 1.5), { x: 0, y: 0 });
  assert.equal(V.sideFit(800, 600), 1.5);
  assert.equal(V.sideFit(2000, 600), 1);
});
