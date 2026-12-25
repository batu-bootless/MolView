/*
 * Eğri uydurma ve dizi işlemleri (saf hesap, DOM yok).
 *
 *   linear(x, y)                     → { a, b, f, r2, rmse, text }   y = a·x + b
 *   poly(x, y, deg)                  → { c: [c0…cn], f, r2, rmse, text }
 *   exponential(x, y)                → { a, k, f, r2, … }            y = a·e^{k·x}
 *   power(x, y)                      → { a, n, f, r2, … }            y = a·xⁿ
 *   gauss(x, y, {baseline})          → { A, x0, w, y0, f, fwhm, r2, … }
 *   lorentz(x, y, {baseline})        → { A, x0, w, y0, f, fwhm, r2, … }
 *   fit(kind, x, y, opts)            → yukarıdakilerden biri
 *   peaks(x, y, {min, prominence, n}) → [{ x, y, index, prominence, fwhm }]
 *   derivative(x, y, {order})        → y′ (merkezî fark, eşit olmayan aralıkta da)
 *   integral(x, y, {cumulative})     → birikimli ya da toplam yamuk alanı
 *   smooth(y, {window, kind, x})     → kayan ortalama ya da Savitzky–Golay (ikinci derece)
 *   area(x, y, a, b)                 → [a, b] aralığının yamuk alanı
 *   stats(x, y, a, b)                → aralığın en büyük/küçük/ortalama değerleri
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const fin = (v) => Number.isFinite(v);
  const sum = (v) => v.reduce((a, b) => a + b, 0);

  /** Gauss elemesi (kısmi pivotlu); A·x = b. */
  function solve(A, b) {
    const n = b.length;
    const M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-14) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c] / M[c][c];
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map((r, i) => r[n] / r[i]);
  }

  /** Uyum iyiliği: R², düzeltilmiş R², RMSE. */
  function quality(y, yhat, p) {
    const m = sum(y) / y.length;
    const ss = sum(y.map((v, i) => (v - yhat[i]) ** 2));
    const tot = sum(y.map((v) => (v - m) ** 2));
    const n = y.length;
    return {
      r2: tot > 0 ? 1 - ss / tot : 1,
      r2adj: tot > 0 && n > p ? 1 - (ss / (n - p)) / (tot / (n - 1)) : null,
      rmse: Math.sqrt(ss / Math.max(1, n)),
      ss,
      n,
    };
  }

  const clean = (x, y) => {
    const X = [];
    const Y = [];
    for (let i = 0; i < Math.min(x.length, y.length); i++) if (fin(x[i]) && fin(y[i])) { X.push(x[i]); Y.push(y[i]); }
    return [X, Y];
  };
  const num = (v, d = 4) => {
    if (!fin(v)) return '—';
    const a = Math.abs(v);
    const s = a !== 0 && (a < 1e-3 || a >= 1e5)
      ? v.toExponential(Math.max(1, d - 2)).replace(/e\+?/, '·10^')
      : String(Number(v.toFixed(d)));
    return (M3D.I18N && M3D.I18N.lang === 'en' ? s : s.replace('.', ',')).replace(/-/g, '−');
  };
  const sgn = (v, d) => (v < 0 ? ' − ' : ' + ') + num(Math.abs(v), d);

  /** En küçük kareler polinomu (derece deg). */
  function poly(x, y, deg = 2) {
    const [X, Y] = clean(x, y);
    const d = Math.max(1, Math.min(Math.round(deg), 8, X.length - 1));
    if (X.length < d + 1) return null;
    // Sayısal kararlılık için x ortalanır ve ölçeklenir
    const mx = sum(X) / X.length;
    const sx = Math.max(1e-12, Math.max(...X.map((v) => Math.abs(v - mx))) || 1);
    const u = X.map((v) => (v - mx) / sx);
    const A = [];
    const b = [];
    for (let i = 0; i <= d; i++) {
      A.push(Array.from({ length: d + 1 }, (_, j) => sum(u.map((v) => v ** (i + j)))));
      b.push(sum(u.map((v, k) => v ** i * Y[k])));
    }
    const cu = solve(A, b);
    if (!cu) return null;
    const f = (v) => cu.reduce((a, c, i) => a + c * ((v - mx) / sx) ** i, 0);
    const q = quality(Y, X.map(f), d + 1);
    // Katsayıları özgün x değişkenine çevir (binom açılımı)
    const c = new Array(d + 1).fill(0);
    const binom = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1); return r; };
    for (let i = 0; i <= d; i++) for (let k = 0; k <= i; k++) c[k] += cu[i] * binom(i, k) * (1 / sx) ** i * (-mx) ** (i - k);
    const text = c.map((v, i) => (i === 0 ? num(v) : `${sgn(v)}·x${i > 1 ? `^${i}` : ''}`)).join('');
    return { kind: 'poly', deg: d, c, f, ...q, text: `y = ${text}` };
  }

  function linear(x, y) {
    const p = poly(x, y, 1);
    if (!p) return null;
    const [b, a] = p.c;
    return { ...p, kind: 'linear', a, b, text: `y = ${num(a)}·x${sgn(b)}` };
  }

  /** y = a·e^{k·x}: işareti bir olan değerlerde log alıp doğru uydurulur, sonra tek Gauss–Newton turu. */
  function exponential(x, y) {
    const [X, Y] = clean(x, y);
    const s = Y.every((v) => v > 0) ? 1 : Y.every((v) => v < 0) ? -1 : 0;
    if (!s || X.length < 3) return null;
    const p = poly(X, Y.map((v) => Math.log(s * v)), 1);
    if (!p) return null;
    let a = s * Math.exp(p.c[0]);
    let k = p.c[1];
    for (let it = 0; it < 30; it++) { // ağırlıksız en küçük kareler
      const J = X.map((v) => [Math.exp(k * v), a * v * Math.exp(k * v)]);
      const r = X.map((v, i) => Y[i] - a * Math.exp(k * v));
      const A = [[sum(J.map((j) => j[0] * j[0])), sum(J.map((j) => j[0] * j[1]))], [sum(J.map((j) => j[1] * j[0])), sum(J.map((j) => j[1] * j[1]))]];
      const g = [sum(J.map((j, i) => j[0] * r[i])), sum(J.map((j, i) => j[1] * r[i]))];
      const d = solve(A, g);
      if (!d || !d.every(fin)) break;
      a += d[0];
      k += d[1];
      if (Math.abs(d[0]) < 1e-12 * (Math.abs(a) + 1) && Math.abs(d[1]) < 1e-12 * (Math.abs(k) + 1)) break;
    }
    const f = (v) => a * Math.exp(k * v);
    const q = quality(Y, X.map(f), 2);
    const half = k < 0 ? Math.log(2) / -k : null;
    return { kind: 'exponential', a, k, f, ...q, halfLife: half, text: `y = ${num(a)}·e^(${num(k)}·x)` };
  }

  /** y = a·xⁿ (yalnız pozitif x ve y). */
  function power(x, y) {
    const [X, Y] = clean(x, y);
    const ok = X.every((v) => v > 0) && Y.every((v) => v > 0);
    if (!ok || X.length < 3) return null;
    const p = poly(X.map(Math.log), Y.map(Math.log), 1);
    if (!p) return null;
    const a = Math.exp(p.c[0]);
    const n = p.c[1];
    const f = (v) => a * v ** n;
    return { ...quality(Y, X.map(f), 2), kind: 'power', a, n, f, text: `y = ${num(a)}·x^(${num(n)})` }; // quality'nin n'i üstelin üstüne yazmasın
  }

  const G = (v, A, x0, w, y0) => y0 + A * Math.exp(-((v - x0) ** 2) / (2 * w * w));
  const L = (v, A, x0, w, y0) => y0 + (A * w * w) / ((v - x0) ** 2 + w * w);

  /** Gauss ya da Lorentz tepesi: kaba kestirim + Levenberg–Marquardt. */
  function peakFit(kind, x, y, { baseline = true } = {}) {
    const [X, Y] = clean(x, y);
    if (X.length < 5) return null;
    const f0 = kind === 'gauss' ? G : L;
    let y0 = baseline ? Math.min(...Y) : 0;
    const ip = Y.indexOf(Math.max(...Y));
    let A = Y[ip] - y0;
    let x0 = X[ip];
    const span = Math.max(...X) - Math.min(...X);
    let w = span / 10 || 1;
    // Yarı yükseklikte genişlikten ilk kestirim
    const half = y0 + A / 2;
    let lo = X[0];
    let hi = X[X.length - 1];
    for (let i = ip; i > 0; i--) if (Y[i] < half) { lo = X[i]; break; }
    for (let i = ip; i < X.length; i++) if (Y[i] < half) { hi = X[i]; break; }
    if (hi > lo) w = kind === 'gauss' ? (hi - lo) / 2.3548 : (hi - lo) / 2;
    let p = [A, x0, w, y0];
    const np = baseline ? 4 : 3;
    let lam = 1e-3;
    let best = sum(Y.map((v, i) => (v - f0(X[i], ...p)) ** 2));
    for (let it = 0; it < 200; it++) {
      const J = X.map((v) => {
        const h = p.map((q) => Math.max(1e-7, Math.abs(q) * 1e-6));
        return Array.from({ length: np }, (_, k) => {
          const q = p.slice();
          q[k] += h[k];
          return (f0(v, ...q) - f0(v, ...p)) / h[k];
        });
      });
      const r = X.map((v, i) => Y[i] - f0(v, ...p));
      const A2 = Array.from({ length: np }, (_, i) => Array.from({ length: np }, (_, j) => sum(J.map((q) => q[i] * q[j])) + (i === j ? lam * sum(J.map((q) => q[i] * q[i])) : 0)));
      const g = Array.from({ length: np }, (_, i) => sum(J.map((q, k) => q[i] * r[k])));
      const d = solve(A2, g);
      if (!d || !d.every(fin)) break;
      const q = p.slice();
      for (let k = 0; k < np; k++) q[k] += d[k];
      q[2] = Math.abs(q[2]) || 1e-6;
      const ss = sum(Y.map((v, i) => (v - f0(X[i], ...q)) ** 2));
      if (ss < best) { p = q; const gain = best - ss; best = ss; lam = Math.max(1e-9, lam / 3); if (gain < 1e-14 * (best + 1)) break; }
      else lam = Math.min(1e7, lam * 4);
    }
    [A, x0, w, y0] = p;
    const f = (v) => f0(v, A, x0, w, y0);
    const fwhm = kind === 'gauss' ? 2 * Math.sqrt(2 * Math.log(2)) * Math.abs(w) : 2 * Math.abs(w);
    const areaUnder = kind === 'gauss' ? A * Math.abs(w) * Math.sqrt(2 * Math.PI) : A * Math.abs(w) * Math.PI;
    const text = kind === 'gauss'
      ? `y = ${num(y0)} + ${num(A)}·exp(−(x${sgn(-x0)})²/(2·${num(Math.abs(w))}²))`
      : `y = ${num(y0)} + ${num(A)}·${num(w * w)}/((x${sgn(-x0)})² + ${num(w * w)})`;
    return { kind, A, x0, w: Math.abs(w), y0, f, fwhm, area: areaUnder, ...quality(Y, X.map(f), np), text };
  }

  const gauss = (x, y, o) => peakFit('gauss', x, y, o);
  const lorentz = (x, y, o) => peakFit('lorentz', x, y, o);

  const KINDS = [
    { key: 'linear', label: 'Doğru', fn: (x, y) => linear(x, y) },
    { key: 'poly2', label: 'İkinci derece', fn: (x, y) => poly(x, y, 2) },
    { key: 'poly3', label: 'Üçüncü derece', fn: (x, y) => poly(x, y, 3) },
    { key: 'poly4', label: 'Dördüncü derece', fn: (x, y) => poly(x, y, 4) },
    { key: 'exponential', label: 'Üstel', fn: (x, y) => exponential(x, y) },
    { key: 'power', label: 'Kuvvet', fn: (x, y) => power(x, y) },
    { key: 'gauss', label: 'Gauss', fn: (x, y, o) => gauss(x, y, o) },
    { key: 'lorentz', label: 'Lorentz', fn: (x, y, o) => lorentz(x, y, o) },
  ];
  function fit(kind, x, y, o) {
    const k = KINDS.find((q) => q.key === kind);
    return k ? k.fn(x, y, o) : null;
  }

  /** Tepe bulma: yerel en büyükler, belirginlik (prominence) süzgeciyle. */
  function peaks(x, y, { min = null, prominence = 0, n = 0, width = 1 } = {}) {
    const [X, Y] = clean(x, y);
    const out = [];
    for (let i = width; i < Y.length - width; i++) {
      let top = true;
      for (let k = 1; k <= width; k++) if (!(Y[i] >= Y[i - k] && Y[i] >= Y[i + k]) || (Y[i] === Y[i - k] && Y[i] === Y[i + k])) { top = false; break; }
      if (!top) continue;
      if (min != null && Y[i] < min) continue;
      let l = Y[i];
      for (let k = i; k >= 0; k--) { if (Y[k] > Y[i]) break; l = Math.min(l, Y[k]); }
      let r = Y[i];
      for (let k = i; k < Y.length; k++) { if (Y[k] > Y[i]) break; r = Math.min(r, Y[k]); }
      const prom = Y[i] - Math.max(l, r);
      if (prom < prominence) continue;
      const half = Y[i] - prom / 2;
      let a = X[0];
      let b = X[X.length - 1];
      for (let k = i; k > 0; k--) if (Y[k] <= half) { a = X[k] + ((half - Y[k]) * (X[k + 1] - X[k])) / ((Y[k + 1] - Y[k]) || 1); break; }
      for (let k = i; k < X.length - 1; k++) if (Y[k] <= half) { b = X[k - 1] + ((half - Y[k - 1]) * (X[k] - X[k - 1])) / ((Y[k] - Y[k - 1]) || 1); break; }
      out.push({ x: X[i], y: Y[i], index: i, prominence: prom, fwhm: Math.abs(b - a) });
    }
    out.sort((p, q) => q.prominence - p.prominence);
    return n > 0 ? out.slice(0, n).sort((p, q) => p.x - q.x) : out.sort((p, q) => p.x - q.x);
  }

  /** Merkezî fark türevi (eşit olmayan aralıkta da doğru). */
  function derivative(x, y, { order = 1 } = {}) {
    const n = Math.min(x.length, y.length);
    if (n < 3) return y.map(() => 0);
    const d = new Array(n);
    for (let i = 0; i < n; i++) {
      if (i === 0) d[i] = (y[1] - y[0]) / ((x[1] - x[0]) || 1);
      else if (i === n - 1) d[i] = (y[i] - y[i - 1]) / ((x[i] - x[i - 1]) || 1);
      else {
        const h1 = x[i] - x[i - 1];
        const h2 = x[i + 1] - x[i];
        d[i] = (h1 * h1 * y[i + 1] + (h2 * h2 - h1 * h1) * y[i] - h2 * h2 * y[i - 1]) / ((h1 * h2 * (h1 + h2)) || 1);
      }
    }
    return order > 1 ? derivative(x, d, { order: order - 1 }) : d;
  }

  function area(x, y, a = null, b = null) {
    const lo = a == null ? -Infinity : Math.min(a, b);
    const hi = b == null ? Infinity : Math.max(a, b);
    let s = 0;
    for (let i = 1; i < Math.min(x.length, y.length); i++) {
      const x0 = x[i - 1];
      const x1 = x[i];
      if (Math.max(x0, x1) < lo || Math.min(x0, x1) > hi) continue; // x azalan sırada da olabilir
      const p0 = Math.max(Math.min(x0, x1), lo);
      const p1 = Math.min(Math.max(x0, x1), hi);
      const t0 = (p0 - x0) / ((x1 - x0) || 1);
      const t1 = (p1 - x0) / ((x1 - x0) || 1);
      const y0 = y[i - 1] + (y[i] - y[i - 1]) * t0;
      const y1 = y[i - 1] + (y[i] - y[i - 1]) * t1;
      s += ((y0 + y1) / 2) * (p1 - p0);
    }
    return s;
  }

  function integral(x, y, { cumulative = false } = {}) {
    if (!cumulative) return area(x, y);
    let s = 0;
    return y.map((v, i) => { if (i) s += ((y[i - 1] + v) / 2) * (x[i] - x[i - 1]); return s; });
  }

  /** Kayan ortalama ya da Savitzky–Golay (ikinci derece, eşit aralık varsayar). */
  function smooth(y, { window: w = 5, kind = 'savgol' } = {}) {
    const n = y.length;
    let m = Math.max(3, Math.round(w));
    if (m % 2 === 0) m += 1;
    const half = (m - 1) / 2;
    if (n < m) return y.slice();
    if (kind === 'mean') return y.map((_, i) => { const a = Math.max(0, i - half); const b = Math.min(n - 1, i + half); let s = 0; for (let k = a; k <= b; k++) s += y[k]; return s / (b - a + 1); });
    // Savitzky–Golay katsayıları (ikinci derece): c_j = (3m² − 7 − 20j²) / 4 / (m(m²−4)/3)
    const norm = (m * (m * m - 4)) / 3;
    const c = [];
    for (let j = -half; j <= half; j++) c.push((3 * m * m - 7 - 20 * j * j) / 4 / norm);
    return y.map((v, i) => {
      if (i < half || i >= n - half) return v;
      let s = 0;
      for (let j = -half; j <= half; j++) s += c[j + half] * y[i + j];
      return s;
    });
  }

  function stats(x, y, a = null, b = null) {
    const lo = a == null ? -Infinity : Math.min(a, b);
    const hi = b == null ? Infinity : Math.max(a, b);
    const v = [];
    for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] >= lo && x[i] <= hi && fin(y[i])) v.push(y[i]);
    if (!v.length) return null;
    const m = sum(v) / v.length;
    return { n: v.length, min: Math.min(...v), max: Math.max(...v), mean: m, sd: v.length > 1 ? Math.sqrt(sum(v.map((q) => (q - m) ** 2)) / (v.length - 1)) : 0, area: area(x, y, a, b) };
  }

  const api = { linear, poly, exponential, power, gauss, lorentz, fit, KINDS, peaks, derivative, integral, area, smooth, stats, solve, num };
  M3D.Fit = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
