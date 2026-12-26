/*
 * Kütüphane haritalama: çok boyutlu tanımlayıcı/parmak izi matrisinden iki boyutlu harita.
 *
 * Saf hesap (DOM yok, rastgelelik tohumlu ve belirlenimci):
 *   standardize(m)              → sütunları ortalaması 0, sapması 1 yapar → { x, mean, sd }
 *   pca(m, {k, scale})          → { scores, loadings, eigen, explained } (güç yinelemesi + sönümleme)
 *   kmeans(pts, k, {seed})      → { labels, centers, inertia, iterations } (k-ortalamalar++, tohumlu)
 *   silhouette(pts, labels)     → küme ayrışma ölçüsü (−1…1)
 *   distances(pts)              → simetrik Öklit uzaklık matrisi
 *   mds(d, {k})                 → klasik çok boyutlu ölçekleme (çift merkezleme + güç yinelemesi)
 *   bounds(pts) / normalize(pts)→ çizim için kutu ve [0,1] ölçeği
 *
 * Kaynaklar: K. Pearson, Philos. Mag. 2, 559 (1901) — temel bileşenler; D. Arthur, S. Vassilvitskii,
 * SODA 2007, 1027 — k-ortalamalar++; W. S. Torgerson, Psychometrika 17, 401 (1952) — klasik ÇBÖ;
 * P. J. Rousseeuw, J. Comput. Appl. Math. 20, 53 (1987) — siluet.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);

  /** Tohumlu rastgele sayı (mulberry32): aynı tohum aynı sonucu verir. */
  function rng(seed = 1) {
    let a = (seed >>> 0) || 1;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function standardize(m) {
    const n = m.length;
    const p = n ? m[0].length : 0;
    const mean = new Array(p).fill(0);
    const sd = new Array(p).fill(0);
    for (let j = 0; j < p; j += 1) {
      let s = 0;
      for (let i = 0; i < n; i += 1) s += m[i][j];
      mean[j] = s / Math.max(1, n);
      let v = 0;
      for (let i = 0; i < n; i += 1) v += (m[i][j] - mean[j]) ** 2;
      sd[j] = Math.sqrt(v / Math.max(1, n - 1)) || 1;
    }
    return { x: m.map((row) => row.map((v, j) => (v - mean[j]) / sd[j])), mean, sd };
  }

  /** Simetrik matrisin en büyük özdeğeri ve özvektörü (güç yinelemesi). */
  function power(mat, { iters = 500, tol = 1e-10, seed = 7 } = {}) {
    const p = mat.length;
    const r = rng(seed);
    let v = new Array(p).fill(0).map(() => r() - 0.5);
    let norm = Math.hypot(...v) || 1;
    v = v.map((x) => x / norm);
    let lam = 0;
    for (let t = 0; t < iters; t += 1) {
      const w = new Array(p).fill(0);
      for (let i = 0; i < p; i += 1) { let s = 0; for (let j = 0; j < p; j += 1) s += mat[i][j] * v[j]; w[i] = s; }
      norm = Math.hypot(...w);
      if (!(norm > 1e-300)) return { value: 0, vector: v };
      const nv = w.map((x) => x / norm);
      const diff = Math.hypot(...nv.map((x, i) => x - v[i]));
      const dif2 = Math.hypot(...nv.map((x, i) => x + v[i]));
      v = nv;
      lam = norm;
      if (Math.min(diff, dif2) < tol) break;
    }
    let s = 0;
    for (let i = 0; i < p; i += 1) { let t2 = 0; for (let j = 0; j < p; j += 1) t2 += mat[i][j] * v[j]; s += v[i] * t2; }
    return { value: s, vector: v };
  }

  const covariance = (x) => {
    const n = x.length;
    const p = n ? x[0].length : 0;
    const c = Array.from({ length: p }, () => new Array(p).fill(0));
    for (let i = 0; i < n; i += 1) for (let a = 0; a < p; a += 1) { const xa = x[i][a]; for (let b = a; b < p; b += 1) c[a][b] += xa * x[i][b]; }
    for (let a = 0; a < p; a += 1) for (let b = a; b < p; b += 1) { const v = c[a][b] / Math.max(1, n - 1); c[a][b] = v; c[b][a] = v; }
    return c;
  };

  /** Temel bileşenler: scores (n×k), loadings (k×p), explained (açıklanan oran). */
  function pca(m, { k = 2, scale = true, seed = 7 } = {}) {
    const rows = (m || []).filter((r) => Array.isArray(r) && r.every(fin));
    if (rows.length < 2 || !rows[0].length) return { scores: [], loadings: [], eigen: [], explained: [], n: rows.length };
    const st = scale ? standardize(rows) : { x: rows.map((r) => [...r]), mean: rows[0].map((_, j) => rows.reduce((s, r) => s + r[j], 0) / rows.length), sd: rows[0].map(() => 1) };
    if (!scale) st.x = st.x.map((r) => r.map((v, j) => v - st.mean[j]));
    let c = covariance(st.x);
    const total = c.reduce((s, row, i) => s + row[i], 0) || 1;
    const loadings = [];
    const eigen = [];
    const kk = Math.min(k, st.x[0].length, rows.length - 1);
    for (let t = 0; t < kk; t += 1) {
      const { value, vector } = power(c, { seed: seed + t });
      if (!(value > 1e-12)) break;
      loadings.push(vector);
      eigen.push(value);
      c = c.map((row, i) => row.map((v, j) => v - value * vector[i] * vector[j]));   // sönümleme
    }
    // Sönen bileşen (veri bir doğru üstünde) sıfırla doldurulur: harita yine iki boyutlu çizilir
    const scores = st.x.map((row) => {
      const v = loadings.map((u) => row.reduce((s, x, j) => s + x * u[j], 0));
      while (v.length < k) v.push(0);
      return v;
    });
    return { scores, loadings, eigen, explained: eigen.map((v) => v / total), mean: st.mean, sd: st.sd, n: rows.length };
  }

  const dist2 = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 1) s += (a[i] - b[i]) ** 2; return s; };

  /** k-ortalamalar++ (tohumlu): labels, centers, inertia. */
  function kmeans(pts, k = 3, { seed = 1, iters = 100 } = {}) {
    const n = pts.length;
    if (!n) return { labels: [], centers: [], inertia: 0, iterations: 0 };
    const kk = Math.max(1, Math.min(Math.floor(k), n));
    const r = rng(seed);
    const centers = [pts[Math.floor(r() * n) % n].slice()];
    while (centers.length < kk) {
      const d = pts.map((p) => Math.min(...centers.map((c) => dist2(p, c))));
      const tot = d.reduce((s, x) => s + x, 0);
      let t = r() * tot;
      let pick = d.findIndex((x) => (t -= x) <= 0);
      if (pick < 0) pick = d.indexOf(Math.max(...d));
      centers.push(pts[pick].slice());
    }
    const labels = new Array(n).fill(0);
    let it = 0;
    for (; it < iters; it += 1) {
      let moved = false;
      for (let i = 0; i < n; i += 1) {
        let bi = 0;
        let bd = Infinity;
        for (let c = 0; c < centers.length; c += 1) { const d = dist2(pts[i], centers[c]); if (d < bd) { bd = d; bi = c; } }
        if (labels[i] !== bi) { labels[i] = bi; moved = true; }
      }
      const sums = centers.map(() => new Array(pts[0].length).fill(0));
      const cnt = centers.map(() => 0);
      for (let i = 0; i < n; i += 1) { cnt[labels[i]] += 1; for (let j = 0; j < pts[0].length; j += 1) sums[labels[i]][j] += pts[i][j]; }
      for (let c = 0; c < centers.length; c += 1) if (cnt[c]) centers[c] = sums[c].map((s) => s / cnt[c]);
      if (!moved) break;
    }
    const inertia = pts.reduce((s, p, i) => s + dist2(p, centers[labels[i]]), 0);
    return { labels, centers, inertia, iterations: it };
  }

  /** Siluet: her noktanın kendi kümesine yakınlığı ile en yakın öteki kümeye uzaklığının oranı. */
  function silhouette(pts, labels) {
    const k = Math.max(...labels) + 1;
    if (k < 2 || pts.length < 3) return 0;
    const groups = Array.from({ length: k }, () => []);
    labels.forEach((l, i) => groups[l].push(i));
    let total = 0;
    let n = 0;
    for (let i = 0; i < pts.length; i += 1) {
      const own = groups[labels[i]];
      if (own.length < 2) continue;
      const a = own.filter((j) => j !== i).reduce((s, j) => s + Math.sqrt(dist2(pts[i], pts[j])), 0) / (own.length - 1);
      let b = Infinity;
      for (let c = 0; c < k; c += 1) {
        if (c === labels[i] || !groups[c].length) continue;
        const m = groups[c].reduce((s, j) => s + Math.sqrt(dist2(pts[i], pts[j])), 0) / groups[c].length;
        if (m < b) b = m;
      }
      if (!Number.isFinite(b)) continue;
      total += (b - a) / Math.max(a, b);
      n += 1;
    }
    return n ? total / n : 0;
  }

  const distances = (pts) => pts.map((p) => pts.map((q) => Math.sqrt(dist2(p, q))));

  /** Klasik çok boyutlu ölçekleme: uzaklık matrisinden k boyutlu gömme. */
  function mds(d, { k = 2, seed = 7 } = {}) {
    const n = d.length;
    if (n < 2) return { points: d.map(() => new Array(k).fill(0)), eigen: [] };
    const rowM = d.map((row) => row.reduce((s, x) => s + x * x, 0) / n);
    const all = rowM.reduce((s, x) => s + x, 0) / n;
    let b = d.map((row, i) => row.map((x, j) => -0.5 * (x * x - rowM[i] - rowM[j] + all)));
    const pts = Array.from({ length: n }, () => []);
    const eigen = [];
    for (let t = 0; t < k; t += 1) {
      const { value, vector } = power(b, { seed: seed + t });
      const s = Math.sqrt(Math.max(value, 0));
      eigen.push(value);
      for (let i = 0; i < n; i += 1) pts[i].push(vector[i] * s);
      b = b.map((row, i) => row.map((v, j) => v - value * vector[i] * vector[j]));
    }
    return { points: pts, eigen };
  }

  function bounds(pts) {
    if (!pts.length) return { lo: [0, 0], hi: [1, 1] };
    const p = pts[0].length;
    const lo = new Array(p).fill(Infinity);
    const hi = new Array(p).fill(-Infinity);
    for (const q of pts) for (let j = 0; j < p; j += 1) { if (q[j] < lo[j]) lo[j] = q[j]; if (q[j] > hi[j]) hi[j] = q[j]; }
    return { lo, hi };
  }

  /** Noktaları [0,1]² kutusuna oturtur (en-boy oranı korunur). */
  function normalize(pts) {
    const { lo, hi } = bounds(pts);
    const span = Math.max(...lo.map((v, j) => hi[j] - v), 1e-9);
    return pts.map((q) => q.map((v, j) => (v - lo[j]) / span));
  }

  const api = { rng, standardize, power, covariance, pca, kmeans, silhouette, distances, mds, bounds, normalize };
  M3D.MolMap = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
