'use strict';
/* Serbest enerji kestiricileri: çözümlemeli sonuçlar ve bağımsız yazılımlarla karşılaştırma. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const IO = require('../../js/fel-io.js');
const C = require('../../js/fel-core.js');
const { rng } = require('../../js/map.js');

const DIR = path.join(__dirname, '../fixtures/fel');
const txt = (n) => fs.readFileSync(path.join(DIR, n), 'utf8');
const T = 300; const kT = C.KB * T;
const E = (id) => C.ESTIMATORS[id];
/** Ters birikimli dağılımla düzgün aralıklı örnek: rastgele gürültü yok, sonuç çözümlemeliyle karşılaştırılır. */
function quantiles(p, lo, hi, n) {
  const M = 200000; const c = new Float64Array(M + 1);
  for (let i = 0; i < M; i++) c[i + 1] = c[i] + p(lo + ((i + 0.5) * (hi - lo)) / M);
  const out = new Float64Array(n); let k = 0;
  for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n) * c[M]; while (c[k + 1] < t) k++; out[i] = lo + ((k + (t - c[k]) / (c[k + 1] - c[k])) * (hi - lo)) / M; }
  return out;
}
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

test('1B Gauss dağılımı: yüzey k_BT·x²/2σ² parabolüdür, yoğunluk 1\'e integre olur', () => {
  const s = 0.5; const x = quantiles((v) => Math.exp((-v * v) / (2 * s * s)), -2.5, 2.5, 200000);
  const axes = [C.axis({ lo: -2, hi: 2, n: 81 })];
  const r = E('histogram').estimate({ cvs: [x], axes, T, minCount: 20 });
  const i0 = 40; assert.ok(Math.abs(axes[0].centers[i0]) < 1e-9);
  assert.equal(r.F[i0], 0);
  for (let i = 0; i < 81; i++) { const c = axes[0].centers[i]; if (Math.abs(c) <= 1.5) assert.ok(Math.abs(r.F[i] - (kT * c * c) / (2 * s * s)) < 0.06, `${c}: ${r.F[i]}`); }
  assert.ok(Math.abs(r.P.reduce((a, v) => a + v, 0) * axes[0].width - 1) < 1e-9);
  assert.match(r.formula, /ln p/);
});

test('örneklenmemiş aralık NaN kalır: sıfır ya da sonsuz değil', () => {
  const r = E('histogram').estimate({ cvs: [Float64Array.of(0.1, 0.1, 0.2, 2.9, 2.9)], axes: [C.axis({ lo: 0, hi: 3, n: 3 })], T });
  assert.ok(Number.isNaN(r.F[1]));
  assert.equal(r.F[0], 0);
  assert.ok(Math.abs(r.F[2] - kT * Math.log(3 / 2)) < 1e-9);
  const m = E('histogram').estimate({ cvs: [Float64Array.of(0.1, 0.1, 0.2, 2.9, 2.9)], axes: [C.axis({ lo: 0, hi: 3, n: 3 })], T, minCount: 3 });
  assert.ok(Number.isNaN(m.F[2])); // en az kare sayısının altı da maskelenir
});

test('aralık genişliği sonucu değiştirmez: yoğunluk kullanılır', () => {
  const x = quantiles((v) => Math.exp(-v * v), -3, 3, 50000);
  const f = (n) => { const r = E('histogram').estimate({ cvs: [x], axes: [C.axis({ lo: -3, hi: 3, n })], T }); return r.P[Math.floor(n / 2)]; };
  assert.ok(Math.abs(f(31) - 1 / Math.sqrt(Math.PI)) < 0.01 && Math.abs(f(61) - f(31)) < 0.01);
});

test('2B Gauss karışımı: iki kuyu, doğru yerde ve doğru enerji farkıyla', () => {
  const r = rng(4); const n = 120000; const a = new Float64Array(n); const b = new Float64Array(n);
  for (let i = 0; i < n; i++) { const k = r() < 0.75; a[i] = (k ? -1 : 1) + 0.3 * gauss(r); b[i] = (k ? 0.5 : -0.5) + 0.3 * gauss(r); }
  const axes = [C.axis({ lo: -2.5, hi: 2.5, n: 50 }), C.axis({ lo: -2, hi: 2, n: 40 })];
  const q = E('histogram').estimate({ cvs: [a, b], axes, T });
  const at = (x, y) => q.F[C.bin(axes[0], x) * 40 + C.bin(axes[1], y)];
  assert.ok(at(-1, 0.5) < 0.25);
  assert.ok(Math.abs(at(1.01, -0.51) - at(-1.01, 0.51) - kT * Math.log(3)) < 0.25);
});

test('periyodik burulma: ±180° tek kuyudur, sınırda kopma yok', () => {
  const r = rng(9); const y = Float64Array.from({ length: 50000 }, () => { const v = 180 + 20 * gauss(r); return v > 180 ? v - 360 : v; });
  const axes = [C.autoAxis(y, { n: 72, periodic: [-180, 180] })];
  const q = E('histogram').estimate({ cvs: [y], axes, T });
  assert.ok(axes[0].periodic);
  assert.ok(Math.abs(q.F[0] - q.F[71]) < 0.2);
  assert.ok(Number.isNaN(q.F[36]));
  assert.equal(C.bin(axes[0], 180), 0); // +180 ile −180 aynı noktadır
  assert.equal(C.bin(axes[0], 540), 0);
});

test('ağırlıklı histogram: sapma enerjisiyle yansız yüzey geri gelir; N_eff doğru', () => {
  // U₀ = harmonik (kuvvet sabiti 20) ; örnekler U₀ + sapma dağılımından
  const V = (x) => 6 * x; const x = quantiles((v) => Math.exp(-(10 * v * v + V(v)) / kT), -4, 4, 200000);
  const axes = [C.axis({ lo: -1, hi: 0.6, n: 32 })];
  const q = E('weighted').estimate({ cvs: [x], axes, T, logw: x.map((v) => V(v) / kT), minCount: 20 });
  const i0 = C.bin(axes[0], 0.01);
  axes[0].centers.forEach((c, i) => assert.ok(Math.abs(q.F[i] - q.F[i0] - 10 * (c * c - axes[0].centers[i0] ** 2)) < 0.12, `${c} ${q.F[i]}`));
  const w = C.normalizeWeights({ cvs: [[1, 2, 3, 4]], w: [1, 1, 2, 0] });
  assert.ok(Math.abs(w.ess - 16 / 6) < 1e-12);
  // Çok büyük üs taşmaz
  const big = C.normalizeWeights({ cvs: [[1, 2]], logw: [5000, 5000 + Math.log(3)] });
  assert.ok(Math.abs(big.w[1] - 0.75) < 1e-9);
  for (const [o, re] of [[{ w: [1, NaN] }, /sayı değil/], [{ w: [1, -1] }, /eksi/], [{ w: [0, 0] }, /sıfır/], [{ w: [1] }, /farklı/], [{}, /verilmedi/]]) assert.throws(() => C.normalizeWeights({ cvs: [[1, 2]], ...o }), re);
  const one = E('weighted').estimate({ cvs: [Float64Array.from({ length: 200 }, (_v, i) => i / 200)], axes: [C.axis({ lo: 0, hi: 1, n: 5 })], T, w: Float64Array.from({ length: 200 }, (_v, i) => (i ? 1e-6 : 1)) });
  assert.ok(one.notes.some((k) => k.code === 'ESS') && one.notes.some((k) => k.code === 'DOMINANT'));
});

const ref = JSON.parse(txt('fes.json'));
const grid41 = () => C.axis({ lo: -2.46, hi: 2.46, n: 41 });
test('iyi ayarlı metadinamik 2B: bağımsız yazılımın tepe toplamıyla aynı', () => {
  const hills = IO.hills(txt('HILLS2D'));
  const r = E('metad').estimate({ hills, axes: [grid41(), grid41()], T });
  assert.equal(r.gamma, 8);
  // Karşılaştırma dosyasında birinci değişken hızlı döner
  let d = 0; for (let i = 0; i < 41; i++) for (let j = 0; j < 41; j++) { const v = r.F[i * 41 + j]; d = Math.max(d, Math.abs((Number.isNaN(v) ? ref.fes2d[0] : v) - ref.fes2d[j * 41 + i])); }
  assert.ok(d < 2e-3, `en büyük fark ${d}`);
});

test('olağan metadinamik, periyodik değişken; genişlik matrisli tepeler', () => {
  const w = (2 * Math.PI) / 60;
  const h1 = IO.hills(txt('HILLS1D'));
  const r = E('metad').estimate({ hills: h1, axes: [C.axis({ lo: -Math.PI - w / 2, hi: Math.PI - w / 2, n: 60, periodic: [-Math.PI, Math.PI] })], T });
  assert.equal(r.gamma, null);
  const d = r.F.reduce((m, v, i) => Math.max(m, Math.abs(v - ref.fes1d[i])), 0);
  assert.ok(d < 2e-3, `1B fark ${d}`);
  assert.ok(r.notes.some((n) => n.code === 'PLAIN'));
  // Eğik (genişlik matrisli) tepeler: karşılaştırma yazılımının ızgarasız, doğrudan sapma toplamıyla.
  // (Onun ızgaralı toplama aracı eğik çekirdekleri baş eksen boyunca kestiği için ölçüt olarak kullanılmaz.)
  const h2 = IO.hills(txt('HILLSCOV')); const c = IO.table(txt('COLVARCOV')); const S = C.hillSet(h2); let m = 0;
  for (let t = 0; t < c.n; t++) { const tm = c.cols[0][t]; if (tm % 20 === 0) continue; let v = 0; for (let k = 0; k < h2.n && h2.time[k] < tm; k++) v += S.at(k, c.cols[1][t], c.cols[2][t]); m = Math.max(m, Math.abs(0.9 * v - c.cols[3][t])); }
  assert.ok(m < 1e-6, `matris fark ${m}`);
  const ax = grid41(); const q = E('metad').estimate({ hills: h2, axes: [ax, ax], T }); // ızgara toplamı nokta toplamıyla aynı
  const at = (i, j) => { let v = 0; for (let k = 0; k < h2.n; k++) v -= S.at(k, ax.centers[i], ax.centers[j]); return v; };
  assert.ok(Math.abs((q.F[12 * 41 + 20] - q.F[16 * 41 + 24]) - (at(12, 20) - at(16, 24))) < 1e-9);
});

test('kare ağırlıkları: V(s,t) ve c(t) bağımsız yazılımınkiyle aynı', () => {
  const hills = IO.hills(txt('HILLS2D')); const col = IO.table(txt('COLVAR2D'));
  const g = (n) => col.cols[col.fields.indexOf(n)];
  const ax = () => C.axis({ lo: -3, hi: 3, n: 300 });
  const r = C.metadWeights({ hills, T, cvs: [g('p.x'), g('p.y')], time: g('time'), axes: [ax(), ax()] });
  const rb = g('metad.rbias'); const b = g('metad.bias');
  let n = 0;
  for (let t = 0; t < col.n; t++) { if (g('time')[t] % 10 === 0) continue; n++; assert.ok(Math.abs(r.logw[t] * kT - rb[t]) < 0.02, `kare ${t}: ${r.logw[t] * kT} ${rb[t]} (V ${b[t]})`); }
  assert.ok(n > 150);
});

test('sapma çarpanı eksik ya da geçersizse zamana bağlı ağırlık verilmez', () => {
  const h1 = IO.hills(txt('HILLS1D'));
  assert.throws(() => C.metadWeights({ hills: h1, T, cvs: [[0]], time: [0], axes: [C.axis({ n: 10, periodic: [-Math.PI, Math.PI] })] }), /iyi ayarlı/);
  assert.throws(() => E('metad').estimate({ hills: h1, axes: [C.axis({ n: 10, periodic: [-Math.PI, Math.PI] })], T, biasf: 0.5 }), /büyük olmalı/);
  // Ham yükseklik seçeneği: F = −γ/(γ−1)·V
  const h = { names: ['x'], periodic: [null], time: [0], centers: [[0]], sigma: [[1]], height: [2], biasf: 5, n: 1, kernel: 'gaussian' };
  const f = (convention) => Math.max(...E('metad').estimate({ hills: h, axes: [C.axis({ lo: -3, hi: 3, n: 61 })], T, convention }).F.filter(Number.isFinite));
  assert.ok(Math.abs(f('raw') / f('scaled') - 1.25) < 1e-9);
});

const U = JSON.parse(txt('umbrella.json'));
const exact = (x) => 10 * (x * x - 1) ** 2 + 3 * x;
const windows = () => U.centers.map((c, i) => ({ name: `w${i + 1}`, center: [c], k: [U.k], s: [Float64Array.from(U.s[i])] }));
test('MBAR: pencere serbest enerjileri bağımsız kitaplıkla aynı', () => {
  const r = E('mbar').estimate({ windows: windows(), axes: [C.axis({ lo: -1.8, hi: 1.8, n: 45 })], T });
  assert.equal(r.converged, true);
  r.f.forEach((v, i) => assert.ok(Math.abs(v - U.f_mbar[i]) < 1e-5, `${i}: ${v} ${U.f_mbar[i]}`));
});
test('WHAM ve MBAR bilinen çift kuyuyu geri verir, birbirleriyle uyuşur', () => {
  const axes = [C.axis({ lo: -1.8, hi: 1.8, n: 45 })];
  const w = E('wham').estimate({ windows: windows(), axes, T, minCount: 20 }); const m = E('mbar').estimate({ windows: windows(), axes, T, minCount: 20 });
  assert.equal(w.converged, true);
  const lo = Math.min(...axes[0].centers.map(exact)); let s = 0; let n = 0;
  axes[0].centers.forEach((c, i) => { if (Number.isNaN(w.F[i])) return; n++; s += (w.F[i] - (exact(c) - lo)) ** 2; assert.ok(Math.abs(w.F[i] - m.F[i]) < 0.5, `WHAM–MBAR ${c}: ${w.F[i]} ${m.F[i]}`); });
  assert.ok(n > 30 && Math.sqrt(s / n) < 0.6, `karesel ortalama hata ${Math.sqrt(s / n)} kJ/mol`);
  assert.ok(w.diagnostics.overlap.connected);
});
test('şemsiye: yay sabiti eksikse, sıcaklık farklıysa durur; kopuk pencere bildirilir', () => {
  const axes = [C.axis({ lo: -1.8, hi: 1.8, n: 45 })]; const W = windows();
  const bad = W.map((w, i) => (i === 3 ? { ...w, k: [] } : w));
  assert.match(E('wham').validate({ windows: bad, axes, T })[0].msg, /w4: yay sabiti eksik/);
  assert.match(E('mbar').validate({ windows: W.map((w) => ({ ...w, T: 310 })), axes, T })[0].msg, /310 K/);
  const gap = E('wham').estimate({ windows: [W[0], W[1], W[11], W[12]], axes, T });
  assert.ok(gap.notes.some((n) => n.code === 'GAP' && n.level === 'error'));
});
test('periyodik şemsiye: pencere ±180° sınırını aşar', () => {
  const F = (x) => 5 * Math.cos((x * Math.PI) / 180); const k = 0.02; const axes = [C.axis({ n: 36, periodic: [-180, 180] })];
  const W = Array.from({ length: 18 }, (_v, i) => { const c = -180 + 20 * i; const d = (x) => { let u = x - c; u -= 360 * Math.round(u / 360); return u; }; return { center: [c], k: [k], s: [quantiles((x) => Math.exp(-(F(x) + 0.5 * k * d(x) ** 2) / kT), -180, 180, 3000)] }; });
  const r = E('wham').estimate({ windows: W, axes, T });
  axes[0].centers.forEach((c, i) => assert.ok(Math.abs(r.F[i] - (F(c) + 5 * Math.cos((5 * Math.PI) / 180))) < 0.15, `${c}: ${r.F[i]} ${F(c) + 5}`));
});

test('ABF: 1B ve 2B ortalama kuvvet integrali bilinen yüzeyi verir; parçalı bölge bildirilir', () => {
  const a = C.axis({ lo: -2, hi: 2, n: 80 });
  const r = E('abf').estimate({ axes: [a], grad: Array.from(a.centers, (x) => [40 * x * (x * x - 1) + 3]), T });
  const f = Array.from(a.centers, exact); const lo = Math.min(...f);
  a.centers.forEach((c, i) => assert.ok(Math.abs(r.F[i] - (f[i] - lo)) < 0.15, `${c}`));
  const p = C.axis({ n: 48, periodic: [-180, 180] }); const g = (x, y) => 6 * Math.cos((x * Math.PI) / 180) + 4 * Math.sin((y * Math.PI) / 180) * Math.cos((x * Math.PI) / 180);
  const grad = []; for (const x of p.centers) for (const y of p.centers) grad.push([(g(x + 0.01, y) - g(x - 0.01, y)) / 0.02, (g(x, y + 0.01) - g(x, y - 0.01)) / 0.02]);
  const q = E('abf').estimate({ axes: [p, p], grad, T }); let m = Infinity; for (const x of p.centers) for (const y of p.centers) m = Math.min(m, g(x, y));
  let e = 0; for (let i = 0; i < 48; i++) for (let j = 0; j < 48; j++) e = Math.max(e, Math.abs(q.F[i * 48 + j] - (g(p.centers[i], p.centers[j]) - m)));
  assert.ok(e < 0.1, `2B hata ${e}`);
  const s = E('abf').estimate({ axes: [a], grad: Array.from(a.centers, () => [1]), count: Array.from({ length: 80 }, (_v, i) => (i > 30 && i < 40 ? 0 : 50)), T });
  assert.ok(s.notes.some((n) => n.code === 'SPLIT') && Number.isNaN(s.F[60]));
});

test('tek değişkene indirgeme: 2B yüzeyin izdüşümü doğrudan 1B yüzeyle aynı', () => {
  const r = rng(2); const a = Float64Array.from({ length: 20000 }, () => gauss(r)); const b = a.map((v) => v * 0.5 + gauss(r));
  const axes = [C.axis({ lo: -5, hi: 5, n: 40 }), C.axis({ lo: -6, hi: 6, n: 40 })];
  const m = C.marginal(E('histogram').estimate({ cvs: [a, b], axes, T }), 0); const d = E('histogram').estimate({ cvs: [a], axes: [axes[0]], T });
  for (let i = 0; i < 40; i++) if (!Number.isNaN(d.F[i])) assert.ok(Math.abs(m.F[i] - d.F[i]) < 1e-6);
});

test('girdi denetimi: sıcaklık, boş aralık ve kare kalmaması', () => {
  const axes = [C.axis({ lo: 0, hi: 1, n: 4 })];
  assert.match(E('histogram').validate({ cvs: [Float64Array.of(1)], axes, T: 0 })[0].msg, /Sıcaklık gerekli/);
  assert.match(E('histogram').validate({ cvs: [new Float64Array(0)], axes, T })[0].msg, /kare kalmadı/);
  assert.throws(() => E('histogram').estimate({ cvs: [Float64Array.of(5, 6)], axes, T }), /aralıkta hiç kare yok/);
  assert.throws(() => C.axis({ lo: 1, hi: 1, n: 4 }), /aralığı geçersiz/);
});
