/*
 * Yörünge (moleküler dinamik) çözümlemesi — saf hesap, DOM yok.
 *
 *   runningMean(y, w)                 → kayan ortalama (pencere w, kenarlarda kısalır)
 *   cumulativeMean(y)                 → birikimli ortalama
 *   blockError(y, { max })            → [{ size, blocks, sem }] blok ortalama hatası ve plateau kestirimi
 *   stats(y, { from })                → { n, mean, sd, sem, tau, nEff }
 *   equilibration(y)                  → { index, kept, reason } dengeye geliş noktası (en çok etkin örnek)
 *   autocorr(y, maxLag)               → { lag, c, tau } normalleştirilmiş otokorelasyon ve tümlevli süre
 *   rmsf(frames, { align, ref })      → atom başına karekök dalgalanma (Å)
 *   rdf(frames, { a, b, cell, rmax, bins, symbols }) → { r, g, n } radyal dağılım
 *   rmsdMatrix(frames, { stride, align, mask }) → { n, idx, m } ikili RMSD matrisi (Å)
 *
 * frames: [[[el, x, y, z], …], …] (her kare aynı atom dizilişinde).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const A = () => M3D.Align;
  const fin = (x) => Number.isFinite(x);
  const mean = (v) => v.reduce((a, b) => a + b, 0) / (v.length || 1);

  function runningMean(y, w = 10) {
    const n = y.length;
    const k = Math.max(1, Math.min(n, Math.round(w)));
    const out = new Array(n);
    let s = 0;
    const q = [];
    for (let i = 0; i < n; i++) {
      q.push(y[i]);
      s += y[i];
      if (q.length > k) s -= q.shift();
      out[i] = s / q.length;
    }
    return out;
  }

  function cumulativeMean(y) {
    let s = 0;
    return y.map((v, i) => { s += v; return s / (i + 1); });
  }

  /** Blok ortalama: blok büyüdükçe standart hata, bağıntılar söndükçe bir plateaya oturur. */
  function blockError(y, { max = 0 } = {}) {
    const n = y.length;
    const out = [];
    const top = max || Math.floor(n / 4);
    for (let size = 1; size <= Math.max(1, top); size = size < 4 ? size + 1 : Math.ceil(size * 1.4)) {
      const nb = Math.floor(n / size);
      if (nb < 4) break;
      const av = [];
      for (let b = 0; b < nb; b++) av.push(mean(y.slice(b * size, (b + 1) * size)));
      const m = mean(av);
      const v = av.reduce((a, x) => a + (x - m) ** 2, 0) / (nb - 1);
      out.push({ size, blocks: nb, sem: Math.sqrt(v / nb) });
    }
    return out;
  }

  /** Otokorelasyon ve tümlevli bağıntı süresi (ilk sıfır geçişine kadar toplanır). */
  function autocorr(y, maxLag = 0) {
    const n = y.length;
    const m = mean(y);
    const d = y.map((v) => v - m);
    const v0 = d.reduce((a, x) => a + x * x, 0) / n;
    const L = Math.max(1, Math.min(n - 2, maxLag || Math.floor(n / 2)));
    const c = [1];
    for (let k = 1; k <= L; k++) {
      let s = 0;
      for (let i = 0; i + k < n; i++) s += d[i] * d[i + k];
      c.push(v0 > 0 ? s / (n - k) / v0 : 0);
    }
    let tau = 0.5;
    for (let k = 1; k < c.length; k++) {
      if (c[k] <= 0) break;
      tau += c[k];
    }
    return { lag: c.map((_, k) => k), c, tau };
  }

  function stats(y, { from = 0 } = {}) {
    const v = y.slice(from).filter(fin);
    const n = v.length;
    if (!n) return { n: 0, mean: null, sd: null, sem: null, tau: null, nEff: 0 };
    const m = mean(v);
    const sd = n > 1 ? Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1)) : 0;
    const tau = n > 8 ? autocorr(v).tau : 0.5;
    const nEff = Math.max(1, n / Math.max(1, 2 * tau));
    return { n, mean: m, sd, sem: sd / Math.sqrt(nEff), tau, nEff };
  }

  /**
   * Dengeye geliş: baştan atılan her kesim için etkin örnek sayısı hesaplanır, en çoğunu veren seçilir
   * (Chodera 2016'daki ölçütle aynı düşünce).
   */
  function equilibration(y) {
    const n = y.length;
    if (n < 12) return { index: 0, kept: n, reason: 'kısa dizi' };
    let best = { index: 0, nEff: -1 };
    const step = Math.max(1, Math.floor(n / 60));
    for (let i = 0; i <= Math.floor(n * 0.7); i += step) {
      const s = stats(y, { from: i });
      if (s.nEff > best.nEff) best = { index: i, nEff: s.nEff };
    }
    return { index: best.index, kept: n - best.index, nEff: best.nEff, reason: best.index ? 'etkin örnek en çok' : 'baştan dengede' };
  }

  const xyz = (f) => f.map((a) => [a[1], a[2], a[3]]);
  const pts = (f) => f.map((a) => ({ x: a[1], y: a[2], z: a[3] })); // js/align.js {x,y,z} ister
  const ap = (T, p) => { const q = A().applyPoint(T, p); return { x: q.x, y: q.y, z: q.z }; };

  /** Atom başına karekök dalgalanma; align: her kareyi ortalama yapıya oturtur. */
  function rmsf(frames, { align = true, ref = null, mask = null } = {}) {
    if (!frames || frames.length < 2) return [];
    const nAt = frames[0].length;
    const use = mask || frames[0].map((_, i) => i);
    let P = frames.map(pts);
    const centerOf = (list) => Array.from({ length: nAt }, (_, i) => ({ x: mean(list.map((q) => q[i].x)), y: mean(list.map((q) => q[i].y)), z: mean(list.map((q) => q[i].z)) }));
    if (use.length < 3) return new Array(nAt).fill(0);
    if (align) {
      let target = ref ? pts(ref) : P[0];
      for (let it = 0; it < 3; it++) { // ortalama yapı oturdukça yinelenir
        P = P.map((q) => { const T = A().superpose(use.map((i) => q[i]), use.map((i) => target[i])); return q.map((p) => ap(T, p)); });
        target = centerOf(P);
      }
    }
    const avg = centerOf(P);
    return Array.from({ length: nAt }, (_, i) => Math.sqrt(mean(P.map((q) => (q[i].x - avg[i].x) ** 2 + (q[i].y - avg[i].y) ** 2 + (q[i].z - avg[i].z) ** 2))));
  }

  /**
   * Radyal dağılım işlevi g(r). cell verilirse [a,b,c] kenarlı dik kutuda en yakın görüntü kuralıyla,
   * verilmezse sonlu küme sayımı (yoğunluk, atomların sınır kutusu + rmax payından kestirilir).
   */
  function rdf(frames, { a = null, b = null, cell = null, rmax = 8, bins = 100 } = {}) {
    if (!frames || !frames.length) return { r: [], g: [], n: [] };
    const el = frames[0].map((x) => String(x[0]));
    const idxA = el.map((e, i) => [e, i]).filter(([e]) => !a || e === a).map(([, i]) => i);
    const eb = b || a; // b verilmezse a–a
    const idxB = el.map((e, i) => [e, i]).filter(([e]) => !eb || e === eb).map(([, i]) => i);
    if (!idxA.length || !idxB.length) return { r: [], g: [], n: [] };
    const dr = rmax / bins;
    const hist = new Array(bins).fill(0);
    const same = a === eb;
    let pairs = 0;
    for (const f of frames) {
      const P = xyz(f);
      for (const i of idxA) for (const j of idxB) {
        if (same && j <= i) continue;
        if (!same && i === j) continue;
        let d = 0;
        for (let k = 0; k < 3; k++) {
          let x = P[i][k] - P[j][k];
          if (cell) x -= cell[k] * Math.round(x / cell[k]);
          d += x * x;
        }
        d = Math.sqrt(d);
        pairs += 1;
        const q = Math.floor(d / dr);
        if (q < bins) hist[q] += 1;
      }
    }
    const V = cell ? cell[0] * cell[1] * cell[2] : boxOf(frames, rmax);
    const nf = frames.length;
    const nA = idxA.length;
    const nB = idxB.length;
    const norm = same ? (nA * (nA - 1)) / 2 : nA * nB;
    const r = [];
    const g = [];
    const nInt = [];
    let acc = 0;
    for (let q = 0; q < bins; q++) {
      const r0 = q * dr;
      const r1 = r0 + dr;
      const shell = (4 / 3) * Math.PI * (r1 ** 3 - r0 ** 3);
      const ideal = (norm / V) * shell * nf;
      r.push((r0 + r1) / 2);
      g.push(ideal > 0 ? hist[q] / ideal : 0);
      acc += hist[q] / nf / nA;
      nInt.push(same ? acc * 2 : acc);
    }
    return { r, g, n: nInt, pairs: pairs / nf, volume: V };
  }

  /** Sonlu kümede kaba hacim: atomların sınır kutusu + rmax payı. */
  function boxOf(frames, pad) {
    const P = xyz(frames[0]);
    const lo = [0, 1, 2].map((k) => Math.min(...P.map((p) => p[k])));
    const hi = [0, 1, 2].map((k) => Math.max(...P.map((p) => p[k])));
    return [0, 1, 2].reduce((v, k) => v * (hi[k] - lo[k] + pad), 1);
  }

  /** İkili RMSD matrisi (üst üçgen doldurulur, simetrik döner). */
  function rmsdMatrix(frames, { stride = 1, align = true, mask = null, max = 200 } = {}) {
    const idx = [];
    const s = Math.max(1, Math.round(stride), Math.ceil(frames.length / max));
    for (let i = 0; i < frames.length; i += s) idx.push(i);
    const P = idx.map((i) => pts(frames[i]));
    const use = mask || (frames[0] || []).map((_, i) => i);
    const n = idx.length;
    const m = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const pi = use.map((k) => P[i][k]);
        const pj = use.map((k) => P[j][k]);
        const d = align && use.length >= 3 ? A().superpose(pi, pj).rmsd : Math.sqrt(mean(pi.map((p, k) => (p.x - pj[k].x) ** 2 + (p.y - pj[k].y) ** 2 + (p.z - pj[k].z) ** 2)));
        m[i][j] = d;
        m[j][i] = d;
      }
    }
    return { n, idx, m };
  }

  const api = { runningMean, cumulativeMean, blockError, autocorr, stats, equilibration, rmsf, rdf, rmsdMatrix };
  M3D.Traj = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
