'use strict';
// Yörünge çözümlemesi: ortalama, blok hatası, denge, otokorelasyon, RMSF, g(r), RMSD haritası (js/traj.js)
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../js/align.js');
const T = require('../../js/traj.js');

const near = (a, b, t) => assert.ok(Math.abs(a - b) <= t, `${a} ≠ ${b} (±${t})`);
/** Yinelenebilir sözde rastgele (xorshift). */
function rnd(seed = 7) {
  let s = seed >>> 0;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

test('kayan ve birikimli ortalama', () => {
  assert.deepEqual(T.runningMean([1, 2, 3, 4], 2), [1, 1.5, 2.5, 3.5]);
  assert.deepEqual(T.cumulativeMean([2, 4, 6]), [2, 3, 4]);
  assert.deepEqual(T.runningMean([5], 10), [5]);
});

test('bağımsız gürültüde blok hatası blok boyuyla değişmez, bağıntılıda büyür', () => {
  const r = rnd(11);
  const white = Array.from({ length: 4000 }, () => gauss(r));
  const b = T.blockError(white);
  const sem1 = b[0].sem;
  near(sem1, 1 / Math.sqrt(4000), 0.004);
  const big = b[b.length - 1].sem;
  assert.ok(big / sem1 < 2.2, `${big} / ${sem1}`);
  // AR(1): art arda gelen değerler bağıntılı → tek adımlık hata gerçeği küçük gösterir
  let x = 0;
  const ar = Array.from({ length: 4000 }, () => { x = 0.9 * x + gauss(r); return x; });
  const b2 = T.blockError(ar);
  assert.ok(b2[b2.length - 1].sem > 3 * b2[0].sem, JSON.stringify([b2[0].sem, b2[b2.length - 1].sem]));
  assert.ok(b2.every((q) => q.blocks >= 4 && q.size * q.blocks <= 4000));
});

test('otokorelasyon: AR(1) süresi 1/(1−φ) mertebesinde; etkin örnek azalır', () => {
  const r = rnd(5);
  let x = 0;
  const phi = 0.8;
  const ar = Array.from({ length: 20000 }, () => { x = phi * x + gauss(r); return x; });
  const a = T.autocorr(ar, 200);
  near(a.c[1], phi, 0.03);
  near(a.c[5], phi ** 5, 0.05);
  near(a.tau, (1 + phi) / (2 * (1 - phi)), 1.2); // τ_int ≈ (1+φ)/2(1−φ) = 4,5
  const s = T.stats(ar);
  assert.ok(s.nEff < ar.length / 5, String(s.nEff));
  near(s.sem, s.sd / Math.sqrt(s.nEff), 1e-12);
  assert.equal(T.stats([]).n, 0);
});

test('dengeye geliş: baştaki sönümü atar', () => {
  const r = rnd(3);
  const y = Array.from({ length: 600 }, (_, i) => (i < 150 ? 20 * Math.exp(-i / 30) : 0) + gauss(r));
  const e = T.equilibration(y);
  assert.ok(e.index >= 60 && e.index <= 220, String(e.index));
  assert.equal(e.kept, 600 - e.index);
  near(T.stats(y, { from: e.index }).mean, 0, 0.25);
  assert.equal(T.equilibration([1, 2, 3]).index, 0);
});

test('RMSF: duran atom sıfır, titreyen atom genliğini verir; döndürme etkilemez', () => {
  const amp = 0.3;
  const frames = Array.from({ length: 60 }, (_, k) => {
    const t = (2 * Math.PI * k) / 60;
    return [['C', 0, 0, 0], ['C', 1.5, 0, 0], ['C', 0, 1.5, 0], ['C', 0, 0, 1.5], ['C', 1.5, 1.5, 0], ['H', 3, amp * Math.cos(t), amp * Math.sin(t)]];
  });
  const mask = [0, 1, 2, 3, 4]; // çakıştırma yalnız duran atomlardan
  const f = T.rmsf(frames, { mask });
  assert.ok(f.slice(0, 5).every((v) => v < 1e-6), JSON.stringify(f));
  near(f[5], amp, 1e-6);
  // Oynak atom da çakıştırmaya girerse dalgalanmanın bir bölümü dönmeye gider
  const all = T.rmsf(frames);
  assert.ok(all[5] < f[5] && all[5] > 0.05, JSON.stringify(all));
  // Her kareyi döndürmek sonucu değiştirmez (çakıştırma)
  const rot = frames.map((fr, k) => fr.map(([e, x, y, z]) => { const a = k * 0.2; return [e, x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z]; }));
  const f2 = T.rmsf(rot, { mask });
  f.forEach((v, i) => near(f2[i], v, 1e-6));
  assert.deepEqual(T.rmsf([frames[0]]), []);
});

test('g(r): düzgün dağılmış gazda 1 civarı, kafes atomlarında kabuklar', () => {
  const r = rnd(9);
  const L = 20;
  const N = 400;
  const frames = Array.from({ length: 8 }, () => Array.from({ length: N }, () => ['Ar', r() * L, r() * L, r() * L]));
  const g = T.rdf(frames, { a: 'Ar', cell: [L, L, L], rmax: 8, bins: 40 });
  const mid = g.g.slice(10, 35);
  near(mid.reduce((a, b) => a + b, 0) / mid.length, 1, 0.08);
  // Basit kübik kafes: ilk kabuk d = 2,5 Å'da
  const d = 2.5;
  const n = 6;
  const cells = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) cells.push(['Ar', i * d, j * d, k * d]);
  const gl = T.rdf([cells], { a: 'Ar', cell: [n * d, n * d, n * d], rmax: 6, bins: 120 });
  const first = gl.g.findIndex((v, i) => v > 1 && gl.g[i + 1] < v && i > 2); // ilk kabuk
  near(gl.r[first], d, 0.06);
  assert.ok(gl.g[first] > 20, String(gl.g[first])); // kafeste keskin kabuk
  near(gl.n[gl.r.findIndex((x) => x > d + 0.1)], 6, 0.3); // basit kübikte altı en yakın komşu
  // b verilmezse yalnız a–a çiftleri sayılır, öteki elementler karışmaz
  const mixed = cells.flatMap((p) => [p, ['H', p[1] + 0.3, p[2], p[3]]]);
  assert.deepEqual(T.rdf([mixed], { a: 'Ar', cell: [n * d, n * d, n * d], rmax: 6, bins: 120 }).g, gl.g);
  assert.deepEqual(T.rdf([], {}).r, []);
  assert.deepEqual(T.rdf(frames, { a: 'Xe' }).g, []);
});

test('RMSD haritası: köşegen sıfır, simetrik, uzak kareler büyük', () => {
  const frames = Array.from({ length: 12 }, (_, k) => [['C', 0, 0, 0], ['O', 1.2 + k * 0.05, 0, 0], ['O', -1.2 - k * 0.05, 0, 0]]);
  const { n, idx, m } = T.rmsdMatrix(frames, { stride: 2 });
  assert.equal(n, 6);
  assert.deepEqual(idx, [0, 2, 4, 6, 8, 10]);
  for (let i = 0; i < n; i++) assert.equal(m[i][i], 0);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) near(m[i][j], m[j][i], 1e-12);
  assert.ok(m[0][5] > m[0][1], `${m[0][5]} > ${m[0][1]}`);
  assert.equal(T.rmsdMatrix(frames, { max: 4 }).n, 4);
});
