'use strict';
/* Yüzey araçları (js/calc-surfaces.js) ve küp işlevleri (js/cube.js onSurface, planeFromNormal). */
const test = require('node:test');
const assert = require('node:assert/strict');
global.M3D = { QMUnits: require('../../js/qm-units.js') };
const C = (global.M3D.Cube = require('../../js/cube.js'));
const S = require('../../js/calc-surfaces.js');

/** f(x, y, z) [bohr] ile küp. */
function cube(f, n = 41, half = 5) {
  const h = (2 * half) / (n - 1);
  const data = new Float32Array(n * n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) data[(i * n + j) * n + k] = f(-half + i * h, -half + j * h, -half + k * h);
  return { title: '', comment: '', origin: [-half, -half, -half], axes: [[h, 0, 0], [0, h, 0], [0, 0, h]], n: [n, n, n], atoms: [], data };
}

test('onSurface: küre yüzeyinde z\'nin en azı/en çoğu ±R; aynı ve farklı ızgarada', () => {
  const r = cube((x, y, z) => 4 - Math.hypot(x, y, z)); // iso 1 → R = 3
  for (const map of [cube((x, y, z) => z), cube((x, y, z) => z, 31, 6)]) {
    const s = C.onSurface(r, [1], map);
    assert.ok(Math.abs(s.min + 3) < 0.02 && Math.abs(s.max - 3) < 0.02, JSON.stringify(s));
    assert.ok(Math.abs(s.mean) < 0.02);
  }
  assert.equal(C.onSurface(r, [100], r), null);
  // İki lob: ±1 düzeyleri
  const p = cube((x) => x);
  const two = C.onSurface(p, [1, -1], p);
  assert.ok(Math.abs(two.min + 1) < 1e-6 && Math.abs(two.max - 1) < 1e-6);
});

test('planeFromNormal: dik ve birim eksenler, kayma normal yönünde', () => {
  const c = cube(() => 0, 5);
  for (const n of [[0, 0, 2], [1, 1, 0], [1, -2, 3]]) {
    const p = C.planeFromNormal(c, n, 1.5);
    const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
    for (const [a, b, v] of [[p.u, p.v, 0], [p.u, p.normal, 0], [p.v, p.normal, 0], [p.u, p.u, 1], [p.v, p.v, 1], [p.center, p.normal, 1.5]]) assert.ok(Math.abs(dot(a, b) - v) < 1e-9);
    // u × v = normal (sağ el)
    const x = [p.u[1] * p.v[2] - p.u[2] * p.v[1], p.u[2] * p.v[0] - p.u[0] * p.v[2], p.u[0] * p.v[1] - p.u[1] * p.v[0]];
    x.forEach((e, i) => assert.ok(Math.abs(e - p.normal[i]) < 1e-9));
  }
  assert.throws(() => C.planeFromNormal(c, [0, 0, 0]));
});

test('paletteColor: uçlar, 0\'da orta renk (asimetrik aralık), aralık dışı kırpılır', () => {
  const P = S.PALETTES.rwb.stops;
  assert.deepEqual(S.paletteColor('rwb', -1, -1, 3), P[0]);
  assert.deepEqual(S.paletteColor('rwb', 0, -1, 3), P[1]);
  assert.deepEqual(S.paletteColor('rwb', 9, -1, 3), P[2]);
  assert.deepEqual(S.paletteColor('seq', 2, 1, 3), S.PALETTES.seq.stops[1]);
  assert.match(S.scaleCSS('rwb', -1, 3), /25\.0%/);
});

test('parseLevels: ± yazımı, ondalık virgül, ayraçlar; bozuk girdi null', () => {
  assert.deepEqual(S.parseLevels('±0.05 0.1; 0,2'), [-0.05, 0.05, 0.1, 0.2]);
  assert.deepEqual(S.parseLevels('+/-1e-3, 0'), [-0.001, 0, 0.001]);
  assert.equal(S.parseLevels('0.1 abc'), null);
});

test('kovuk: uzaklık alanının sıfır yüzeyi küre; en yakın öğenin rengi; altıgen alanları', () => {
  const atoms = [['O', 0, 0, 0], ['H', 0, 0, 1.2]];
  const f = S.cavityField(atoms, [1.5, 1.2], 0.25);
  const B = C.BOHR_ANG;
  const s = C.sampler(f);
  assert.ok(Math.abs(s(1.5 / B, 0, 0)) < 0.03);
  assert.ok(Math.abs(s(0, 0, 2.4 / B)) < 0.03);
  assert.ok(s(0, 0, 0.6 / B) > 0.5);
  const pts = [[1.5, 0, 0], [-1.5, 0, 0], [0, 0, 2.4]];
  const near = S.nearestIndex(pts);
  assert.equal(near(1.4, 0.2, 0), 0);
  assert.equal(near(0, 0.3, 2.2), 2);
  const m = S.discs(pts, [[1, 0, 0], [-1, 0, 0], [0, 0, 1]], [1, 1, 1], [1, 2, 3].map(() => ({ r: 1, g: 0, b: 0 })));
  assert.equal(m.vertexArr.length, 21);
  assert.equal(m.faceArr.length, 3 * 18);
  const parts = S.chunks(m, 10);
  assert.equal(parts.reduce((n, p) => n + p.faceArr.length, 0), m.faceArr.length);
  assert.ok(parts.every((p) => p.vertexArr.length <= 10 && Math.max(...p.faceArr) < p.vertexArr.length && p.colorArr.length === p.vertexArr.length));
});

test('planeScene: çizgiler düzlemde ve doğru düzeyde, dolgu ağı isteğe bağlı', () => {
  const c = cube((x, y) => Math.hypot(x, y));
  const sl = C.slice(c, C.planeFromAxis(c, 'xy', 1), { res: 81 });
  const sc = S.planeScene(sl, [2], { fill: true });
  assert.ok(sc.segs > 20 && sc.mesh && sc.corners.length === 4);
  for (const p of sc.lines.vertexArr) {
    assert.ok(Math.abs(p.z - C.BOHR_ANG) < 1e-6);
    assert.ok(Math.abs(Math.hypot(p.x, p.y) / C.BOHR_ANG - 2) < 0.08);
  }
  assert.equal(S.planeScene(sl, [50]).lines, null);
});

test('küp öğe adları: yeni öğeler dosya adından geri okunur, türleri ve etiketleri var', () => {
  for (const [it, kind] of [['density_a', 'density'], ['density_b', 'density'], ['lap', 'lap'], ['elf', 'elf'], ['rdg', 'rdg'], ['signl2', 'signl2'], ['shield:12', 'shield']]) {
    assert.equal(C.itemFromName(C.nameFromItem(it)), it);
    assert.equal(C.kindOf(it), kind);
    assert.ok(C.ITEM_RE.test(it));
    for (const l of ['tr', 'en']) assert.notEqual(C.itemLabel(it, l), it);
  }
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../electron/qm/jobs.js'), 'utf8');
  assert.ok(src.includes(C.ITEM_RE.source), 'electron/qm/jobs.js aynı öğeleri kabul eder');
  const gen = require('../../js/cube-gen.js');
  assert.equal(gen.ITEM_RE.source, C.ITEM_RE.source);
});

test('içe aktarılan dalga fonksiyonunda α ve β yoğunluğu: toplam ve fark', () => {
  const gen = require('../../js/cube-gen.js');
  const occ = (items, src) => Object.fromEntries(gen.plan(src, items).map((j) => [j.it, j.what.moSet.reduce((s, o) => s + o.occ, 0)]));
  const mo = (o) => ({ c: [1], occ: o });
  assert.deepEqual(occ(['density_a', 'density_b'], { alpha: [mo(2), mo(1), mo(0)], beta: [] }), { density_a: 2, density_b: 1 });
  assert.deepEqual(occ(['density_a', 'density_b'], { alpha: [mo(1), mo(1)], beta: [mo(1), mo(0)] }), { density_a: 2, density_b: 1 });
  assert.throws(() => gen.plan({ alpha: [mo(2)], beta: [] }, ['elf']), /hesap motoruyla/);
});
