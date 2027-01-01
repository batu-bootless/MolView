'use strict';
/* Yüzey çözümlemesi: bilinen yüzeylerde minimum, havza, geçit, yol, belirsizlik ve geçiş sayımı. */
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../js/fel-core.js');
const A = require('../../js/fel-analysis.js');
const T_ = require('../../js/traj.js');
const { rng } = require('../../js/map.js');
const T = 300; const kT = C.KB * T;
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

/** İşlevden yüzey: NaN dönen yer örneklenmemiştir. */
function surface(axes, f) {
  const S = C.sizeOf(axes); const F = new Float64Array(S); let m = Infinity;
  for (let k = 0; k < S; k++) { F[k] = f(...C.nodeOf(axes, k)); if (F[k] < m) m = F[k]; }
  let z = 0; for (let k = 0; k < S; k++) { F[k] -= m; if (!Number.isNaN(F[k])) z += Math.exp(-F[k] / kT); }
  const P = F.map((v) => (Number.isNaN(v) ? 0 : Math.exp(-v / kT) / z / C.cell(axes)));
  return { F, P, N: P.map((v) => Math.round(v * C.cell(axes) * 1e5)), axes, T };
}
const dw = (x) => 10 * (x * x - 1) ** 2 + 2 * x; // çift kuyu
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} ≠ ${b}`);

test('1B çift kuyu: iki aday minimum, fark ve engel çözümlemeli değerde', () => {
  const ax = [C.axis({ lo: -1.7, hi: 1.7, n: 341 })]; const r = surface(ax, dw);
  const B = A.basins(r);
  assert.equal(B.list.length, 2);
  // F' = 40x(x²−1) + 2 = 0
  const root = (a, b) => { const g = (x) => 40 * x * (x * x - 1) + 2; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (g(a) * g(m) <= 0) b = m; else a = m; } return (a + b) / 2; };
  const x1 = root(-1.5, -0.8); const x2 = root(0.5, 1.2); const xt = root(-0.3, 0.3);
  near(B.list[0].at[0], x1, 0.006); near(B.list[1].at[0], x2, 0.006); near(B.list[1].F, dw(x2) - dw(x1), 0.01);
  const p = A.path(r, B.list[0].cell, B.list[1].cell);
  near(p.forward, dw(xt) - dw(x1), 0.01); near(p.reverse, dw(xt) - dw(x2), 0.01);
  // Havza farkı minimum farkından ayrı büyüklüktür: bölge üzerinden integral
  let a = 0; let b = 0; for (const x of ax[0].centers) { const w = Math.exp(-dw(x) / kT); if (x < xt) a += w; else b += w; }
  near(B.list[1].dG, -kT * Math.log(b / a), 0.02); near(B.list[0].population + B.list[1].population, 1, 1e-9);
  assert.deepEqual(B.list.map((q) => q.name), ['I', 'II']);
});

test('sığ çukur k_BT altında kalırsa komşusuna katılır, eşik küçülünce ayrılır', () => {
  const ax = [C.axis({ lo: -2, hi: 2, n: 400 })]; const r = surface(ax, (x) => 5 * x * x + 0.8 * Math.cos(8 * x));
  assert.ok(A.basins(r, { minDepth: 0.1 }).list.length >= 2);
  assert.equal(A.basins(r, { minDepth: 2.5 }).list.length, 1);
  near(A.basins(r, { minDepth: 2.5 }).list[0].population, 1, 1e-9);
});

test('2B: üç havza, engel yolu en alçak geçitten geçer', () => {
  const ax = [C.axis({ lo: -2, hi: 2, n: 81 }), C.axis({ lo: -2, hi: 2, n: 81 })];
  // (−1,0) ile (1,0) arasında düz yol yüksek (12), alttaki (0,−1.2) üzerinden dolambaç alçak
  const w = (x, y, a, b, d, s) => -d * Math.exp(-((x - a) ** 2 + (y - b) ** 2) / (2 * s * s));
  const f = (x, y) => w(x, y, -1, 0, 25, 0.4) + w(x, y, 1, 0, 23, 0.4) + w(x, y, 0, -1.2, 15, 0.5) + 0.4 * (x * x + y * y);
  const r = surface(ax, f); const B = A.basins(r);
  assert.equal(B.list.length, 3);
  near(B.list[0].at[0], -1, 0.06); near(B.list[1].at[0], 1, 0.06); near(B.list[2].at[1], -1.18, 0.08);
  const p = A.path(r, B.list[0].cell, B.list[1].cell);
  assert.ok(Math.min(...p.points.map((q) => q[1])) < -0.55, 'yol alttaki geçitten dolaşır');
  // En küçük en büyük: aynı değer kaba kuvvetle (eşik altında kalan bölgenin bağlantısı)
  const conn = (lim) => { const seen = new Set([B.list[0].cell]); const q = [B.list[0].cell]; while (q.length) for (const n of A.neighbors(ax, q.pop())) if (!seen.has(n) && r.F[n] <= lim) { seen.add(n); q.push(n); } return seen.has(B.list[1].cell); };
  assert.ok(conn(p.barrier + 1e-9) && !conn(p.barrier - 1e-6));
  const pr = A.pairs(r, B); assert.equal(pr.length, 3); near(pr[0].barrier, p.forward, 1e-9); near(pr[0].dFmin, B.list[1].F, 1e-12);
});

test('örneklenmemiş bölgeyle ayrılan havzalar arasında engel verilmez', () => {
  const ax = [C.axis({ lo: -2, hi: 2, n: 80 })]; const r = surface(ax, (x) => (Math.abs(x) < 0.3 ? NaN : dw(x)));
  const B = A.basins(r); assert.equal(B.list.length, 2);
  const p = A.pairs(r, B)[0]; assert.equal(p.barrier, null); assert.equal(p.path, null);
});

test('periyodik eksen: ±180°\'deki havza tektir, yol sınırdan geçer', () => {
  const ax = [C.axis({ n: 72, periodic: [-180, 180] }), C.axis({ n: 72, periodic: [-180, 180] })]; const rad = Math.PI / 180;
  const r = surface(ax, (x, y) => 8 * Math.cos(x * rad) + 6 * Math.cos(2 * y * rad));
  const B = A.basins(r); assert.equal(B.list.length, 2); // y = ±90, x = 180
  B.list.forEach((b) => { assert.ok(Math.abs(Math.abs(b.at[0]) - 177.5) < 0.1); assert.equal(b.edge, false); });
  near(B.list[0].population, 0.5, 1e-6);
  near(A.path(r, B.list[0].cell, B.list[1].cell).forward, 12 * Math.cos(0) * (1 + Math.cos(5 * rad)) / 2, 0.1);
  const q = A.nearest([[170, -178, 10], [0, 0, 0]], ax, [-179, 0], { k: 2 }); assert.deepEqual(q.map((x) => x.frame), [1, 0]);
});

test('kenara dayanan minimum işaretlenir', () => {
  const B = A.basins(surface([C.axis({ lo: 0, hi: 3, n: 30 })], (x) => 5 * x)); assert.equal(B.list[0].edge, true);
});

/** İki durumlu Markov zinciri + Gauss: bilinen hız ve fark. */
function chain(n, pab, pba, seed) { const r = rng(seed); const x = new Float64Array(n); let s = 0; let c = 0; for (let t = 0; t < n; t++) { if (r() < (s ? pba : pab)) { s ^= 1; c++; } x[t] = (s ? 1 : -1) + 0.2 * gauss(r); } return { x, c }; }
test('geçişler: sayı gerçek sayıyla, kalma süresi ve %95 aralık bilinen hızla uyuşur', () => {
  const { x, c } = chain(60000, 0.004, 0.012, 3); const ax = [C.axis({ lo: -2, hi: 2, n: 60 })];
  const r = C.ESTIMATORS.histogram.estimate({ cvs: [x], axes: ax, T }); const B = A.basins(r, { minDepth: kT }); assert.equal(B.list.length, 2);
  const up = x.reduce((a, v) => a + (v > 0), 0); near(B.list[1].dG, -kT * Math.log(up / (x.length - up)), 0.03); near(B.list[1].dG, kT * Math.log(3), 0.8);
  const q = A.transitions(r.bins, r, B, { dt: 2 }); // 2 ps/kare
  near(q.total, c, c * 0.04);
  const ab = q.list.find((l) => l.from === 0); near(ab.tau, 2 / 0.004, 90); assert.ok(ab.tauLo < 500 && ab.tauHi > 500);
  assert.equal(A.transitions(r.bins, r, B, {}).list[0].rate, null); // zaman yoksa hız yok
});

test('blok önyüklemesi: tohumla yinelenir, aralık bağımsız yinelemelerin saçılmasıyla uyumlu', () => {
  const ax = [C.axis({ lo: -2, hi: 2, n: 40 })]; const mk = (seed) => { const { x } = chain(8000, 0.02, 0.05, seed); const o = { cvs: [x], axes: ax, T }; const r = C.ESTIMATORS.histogram.estimate(o); return { o: { ...o, bins: r.bins }, r, B: A.basins(r, { minDepth: kT }) }; };
  const a = mk(1); const bs = A.blockSize(a.o.cvs, ax); near(bs.tau, 1 / 0.07, 4, 'ilişki süresi');
  const b1 = A.drain(A.bootstrap(a.o, a.r, a.B, { n: 200, block: bs.block * 3, seed: 7 })); const b2 = A.drain(A.bootstrap(a.o, a.r, a.B, { n: 200, block: bs.block * 3, seed: 7 }));
  assert.deepEqual(b1.dG, b2.dG);
  const runs = []; for (let s = 10; s < 50; s++) { const q = mk(s); if (q.B.list.length === 2) runs.push(q.B.list[1].dG); } const m = runs.reduce((x, y) => x + y, 0) / runs.length; const sd = Math.sqrt(runs.reduce((x, y) => x + (y - m) ** 2, 0) / runs.length);
  assert.ok(b1.dG[1].sd > sd * 0.5 && b1.dG[1].sd < sd * 2, `${b1.dG[1].sd} / ${sd}`);
  assert.ok(b1.dG[1].lo < a.B.list[1].dG && b1.dG[1].hi > a.B.list[1].dG);
  // Tek kareler bağımsız sayılsaydı aralık belirgin dar çıkardı
  assert.ok(A.drain(A.bootstrap(a.o, a.r, a.B, { n: 200, block: 1, seed: 7 })).dG[1].sd < b1.dG[1].sd / 2);
});

test('yakınsama: kısa örnek tam örnekten uzak, yarılar karşılaştırılır, aralık taraması minimumu yeniden bulur', () => {
  const { x } = chain(20000, 0.01, 0.02, 5); const ax = [C.axis({ lo: -2, hi: 2, n: 50 })]; const o = { cvs: [x], axes: ax, T }; const r = C.ESTIMATORS.histogram.estimate(o); o.bins = r.bins; const B = A.basins(r, { minDepth: kT });
  const d = A.drift(o, r, B); assert.equal(d.length, 10); near(d[9].rms, 0, 1e-9); assert.ok(d[0].rms > d[8].rms);
  const h = A.halves(o, r, B); assert.ok(h.rms > 0 && h.rms < 1.5 && h.dG.length === 2);
  const s = A.binScan(o, B, { minDepth: kT }); assert.ok(s.every((q) => q.found === 4 && q.spread < 1));
  near(A.tauOf(x, 2000), T_.autocorr(Array.from(x), 2000).tau, 1e-9);
});

test('temsilci kare, düzleştirme ve yoğunluk eğrisi', () => {
  assert.deepEqual(A.medoid([[0, 1, 4], [1, 0, 2], [4, 2, 0]]), { index: 1, mean: 1.5, diversity: 14 / 6 });
  const ax = [C.axis({ lo: -2, hi: 2, n: 80 })]; const r = surface(ax, (x) => (x > 1.8 ? NaN : dw(x))); const s = A.smooth(r, 1.5);
  assert.equal(s.smoothed, 1.5); assert.ok(Number.isNaN(s.F[79]) && Number.isNaN(s.F[78])); // düzleştirme boşluğu doldurmaz
  const g = rng(1); const y = Float64Array.from({ length: 4000 }, () => gauss(g)); const k = A.kde(y, { lo: -5, hi: 5, n: 200 });
  near(k.p.reduce((a, v) => a + v, 0) * 0.05, 1, 1e-3); near(k.p[100], 1 / Math.sqrt(2 * Math.PI), 0.03); assert.ok(k.bw > 0);
});
