'use strict';
/* İşleme ayarları, ızgara adımı, ölçek çubuğu, derinlik; taşıma aracının dönüşümleri; sahne araçları; ölçekler; paneller. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../../js/render-fx.js');
const Q = require('../../js/render-quality.js');
const M = require('../../js/move-tool.js')._;
const St = require('../../js/stage-tools.js');
const In = require('../../js/inspector.js');
const D = require('../../js/dock-layout.js');

test('işleme ayarları sınırlanır, bozuk değer varsayılana döner', () => {
  assert.deepEqual(R.clean(null), R.DEF);
  const c = R.clean({ bloom: true, bloomPasses: 999, bloomThreshold: -3, bloomStrength: 'x', dof: 'evet', grid: false, zırva: 1 });
  assert.deepEqual([c.bloom, c.bloomPasses, c.bloomThreshold, c.bloomStrength, c.dof, c.grid, 'zırva' in c], [true, 20, 0, 1, false, false, false]);
  for (const [k, [a, b, s]] of Object.entries(R.RANGE)) assert.ok(a < b && s > 0 && R.DEF[k] >= a && R.DEF[k] <= b, k);
  const all = R.PAGES.flatMap((p) => p[3].map((r) => r[0]));
  for (const k of all.filter((k) => k[0] !== '@' && k[0] !== '#')) assert.ok(k in R.DEF, k);
  // '#' önekli satırlar görüntü kalitesi ayarlarıdır (js/render-quality.js)
  for (const k of all.filter((k) => k[0] === '#')) assert.ok(k.slice(1) in Q.DEF, k);
});

test('ızgara adımı ve ölçek çubuğu 1-2-5 dizisindedir', () => {
  assert.equal(R.niceStep(40), 0.5);
  assert.equal(R.niceStep(10), 2);
  assert.equal(R.niceStep(0.5), 50);
  assert.equal(R.niceStep(0), 1);
  assert.deepEqual(R.scaleBar(40), { len: 2, px: 80, text: '2 Å' });
  assert.deepEqual(R.scaleBar(10), { len: 10, px: 100, text: '1 nm' });
  assert.equal(R.scaleBar(1000).text, '0,1 Å');
  assert.equal(R.scaleBar(1000, 600, 'en-US').text, '0.5 Å');
  assert.equal(R.scaleBar(NaN), null);
  for (const px of [0.02, 0.3, 3, 17, 88, 400]) { const s = R.scaleBar(px); assert.ok(s.px <= 130 && s.px > 40, `${px}: ${s.px}`); }
});

test('derinlik dokusu uzaklığa çevrilir', () => {
  assert.ok(Math.abs(R.linearDepth(0, 1, 800) - 1) < 1e-9);
  assert.ok(Math.abs(R.linearDepth(1, 1, 800) - 800) < 1e-6);
  const z = 150; // çizicinin yazdığı derinlik
  const d = 0.5 * ((800 + 1) / (800 - 1) + 1 - (2 * 800 * 1) / ((800 - 1) * z));
  assert.ok(Math.abs(R.linearDepth(d, 1, 800) - z) < 1e-6);
});

test('4×4 ters matris', () => {
  const m = [1, 2, 0, 0, 0, 1, 3, 0, 4, 0, 1, 0, 5, 6, 7, 1];
  const i = R.inv4(m);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += m[k * 4 + r] * i[c * 4 + k]; assert.ok(Math.abs(s - (r === c ? 1 : 0)) < 1e-9, `${r},${c}`); }
  assert.equal(R.inv4(new Array(16).fill(0)), null);
});

test('taşıma: dönme uzunluğu korur, merkez yerinde kalır, yakalama yuvarlar', () => {
  const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} ≠ ${b}`));
  near(M.applyT(M.rigid([1, 1, 0], [0, 0, 1], 90), [2, 1, 0]), [1, 2, 0]);
  near(M.applyT(M.rigid([1, 1, 0], [0, 3, 0], 137), [1, 1, 0]), [1, 1, 0]);
  near(M.applyT(M.rigid([0, 0, 0], [1, 0, 0], 0, [1, 2, 3]), [1, 1, 1]), [2, 3, 4]);
  assert.equal(M.snapOf(0.62, 0.25), 0.5);
  assert.equal(M.snapOf(0.62, 0), 0.62);
});

test('bükme: dönebilen bağlar ve taşınan taraf', () => {
  // Bütan zinciri (0-1-2-3) ve 3'e bağlı üçlü halka (3-4-5)
  const nb = [[1], [0, 2], [1, 3], [2, 4, 5], [3, 5], [4, 3]];
  assert.deepEqual(M.side(nb, 1, 2).slice().sort(), [2, 3, 4, 5].filter((x) => M.side(nb, 1, 2).includes(x)));
  assert.equal(M.side(nb, 3, 4), null, 'halka bağı');
  const r = M.rotatable(nb, () => 1, () => false).map((x) => [x.a, x.b]);
  assert.deepEqual(r, [[1, 2], [2, 3]], 'uçtaki bağ ve halka bağları dönmez');
  assert.deepEqual(M.rotatable(nb, (i, j) => (i + j === 3 ? 2 : 1), () => false).map((x) => [x.a, x.b]), [[2, 3]], 'çift bağ dönmez');
});

test('sahne araçları: saklanan düzen doğrulanır; ipuçlarının resmi vardır', () => {
  const fs = require('fs');
  const path = require('path');
  const c = St.clean({ filter: false, left: ['select', 'select', '<b>', 3, 'box'], right: 'x', tip: -4 });
  assert.deepEqual([c.filter, c.quick, c.left, c.tip], [false, true, ['select', 'box'], 0]);
  assert.ok(Array.isArray(c.right) && c.right.length > 1, 'bozuk liste varsayılana döner');
  assert.deepEqual(St.clean({ left: ['select', 'yok'] }, (k) => k === 'select').left, ['select']);
  assert.equal(St.TIPS.length, 8);
  for (const [id] of St.TIPS) assert.ok(fs.existsSync(path.join(__dirname, '..', '..', 'assets', 'tips', `${id}.webp`)), id);
});

test('hidrofobiklik ölçekleri: 20 amino asit, bilinen değerler, eş adlar', () => {
  assert.ok(In.SCALES.length >= 6);
  for (const s of In.SCALES) { assert.equal(s.v.length, 20, s.id); assert.ok(s.v.every(Number.isFinite), s.id); assert.ok(s.w === 1 || s.w === -1); }
  assert.deepEqual([In.hydro('kd', 'ILE'), In.hydro('kd', 'ARG'), In.hydro('hw', 'TRP')], [4.5, -4.5, -3.4]);
  assert.equal(In.hydro('kd', 'MSE'), In.hydro('kd', 'MET'));
  assert.equal(In.hydro('kd', 'HEM'), null);
});

test('panel düzeni: bozuk kayıt varsayılana döner', () => {
  const d = D.clean(null);
  assert.deepEqual([d.left, d.right, d.hist, d.assets, d.anim], ['doc', 'insp', true, true, true]);
  const c = D.clean({ left: 'zırva', right: 'info', hist: false, assets: 'x', unpin: { left: true, baska: true } });
  assert.deepEqual([c.left, c.right, c.hist, c.assets, c.unpin], ['doc', 'info', false, true, { left: true }]);
});
