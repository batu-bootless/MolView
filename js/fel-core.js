/*
 * Serbest enerji kestiricileri (saf; DOM ve ağ yok). İç birimler: enerji kJ/mol, sıcaklık K.
 * F(s) = −k_B T ln p(s) + C; p(s) olasılık YOĞUNLUĞUDUR (aralık genişliğine bölünür), en düşük değer 0'a kaydırılır.
 * Örneklenmemiş aralık NaN'dır: "örneklenmedi" demektir, sonsuz engel demek değildir. Kestirici ham sonuç verir, düzleştirmez.
 *
 *   axis({lo, hi, n, periodic}) · autoAxis(y, {n, periodic})       ızgara ekseni
 *   ESTIMATORS[id] = { id, name, needs, validate(girdi), estimate(girdi), diagnostics(girdi, sonuç) }
 *     histogram   yansız yörünge                     { cvs, axes, T, minCount }
 *     weighted    ağırlıklı histogram                + logw | w
 *     metad       tepe toplamı (iyi ayarlı/olağan)   { hills, axes, T, biasf, convention }
 *     metadrw     metadinamik karelerini ağırlıklandırma
 *     wham        şemsiye örnekleme, yinelemeli      { windows:[{s:[…], center, k, T}], axes, T }
 *     mbar        şemsiye örnekleme, histogramsız
 *     abf         ortalama kuvvet ızgarası           { axes, grad, count }
 *   Sonuç: { F, P, N, axes, T, method, ess, samples, notes[], formula }; 2B dizilerde indis = i·n_y + j
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const IO = () => M3D.FelIO || (typeof require === 'function' ? require('./fel-io.js') : null);
  const KB = 0.00831446261815324; // kJ/mol/K
  const KCAL = 4.184;
  const fail = (m, c = 'E_INPUT') => { throw new (IO().FelError)(m, c); };
  const finite = (v) => typeof v === 'number' && Number.isFinite(v);

  /* ---------- ızgara ---------- */
  function axis({ lo, hi, n, periodic = null }) {
    n = Math.round(n);
    if (periodic) { lo = lo == null ? periodic[0] : lo; hi = hi == null ? periodic[1] : hi; }
    if (!finite(lo) || !finite(hi) || !(hi > lo)) fail('Izgara aralığı geçersiz: alt sınır üst sınırdan küçük olmalı.');
    if (!(n >= 2) || n > 2000) fail('Aralık sayısı 2–2000 olmalı.');
    const full = !!periodic && Math.abs(hi - lo - (periodic[1] - periodic[0])) < 1e-6 * (periodic[1] - periodic[0]);
    const w = (hi - lo) / n;
    const c = new Float64Array(n); for (let i = 0; i < n; i++) c[i] = lo + (i + 0.5) * w;
    return { lo, hi, n, width: w, centers: c, periodic: full ? periodic : null, period: periodic ? periodic[1] - periodic[0] : 0 };
  }
  /** Veriye göre eksen: %0,0 dışlama yapılmaz, uçlara yarım aralık pay bırakılır. */
  function autoAxis(y, { n = 50, periodic = null, lo = null, hi = null } = {}) {
    if (periodic) return axis({ lo, hi, n, periodic });
    let a = Infinity; let b = -Infinity; for (const v of y) if (finite(v)) { if (v < a) a = v; if (v > b) b = v; }
    if (!(b >= a)) fail('Değişkende geçerli değer yok.');
    const p = b > a ? (b - a) / (2 * (n - 1)) : Math.abs(a) * 0.01 || 0.5;
    return axis({ lo: lo == null ? a - p : lo, hi: hi == null ? b + p : hi, n });
  }
  /** Değerin aralığı; dışarıdaysa −1. Periyodik eksende değer temel aralığa taşınır. */
  function bin(ax, v) {
    if (!finite(v)) return -1;
    if (ax.period) v -= ax.period * Math.floor((v - ax.lo) / ax.period);
    const i = Math.floor((v - ax.lo) / ax.width);
    return i >= 0 && i < ax.n ? i : v === ax.hi ? ax.n - 1 : -1;
  }
  const sizeOf = (axes) => axes.reduce((s, a) => s * a.n, 1);
  const cell = (axes) => axes.reduce((s, a) => s * a.width, 1);
  function index(axes, cvs, t) { let k = 0; for (let d = 0; d < axes.length; d++) { const b = bin(axes[d], cvs[d][t]); if (b < 0) return -1; k = k * axes[d].n + b; } return k; }
  function bins(axes, cvs) { const n = cvs[0].length; const o = new Int32Array(n); for (let t = 0; t < n; t++) o[t] = index(axes, cvs, t); return o; }
  const nodeOf = (axes, k) => (axes.length === 1 ? [axes[0].centers[k]] : [axes[0].centers[Math.floor(k / axes[1].n)], axes[1].centers[k % axes[1].n]]);

  /* ---------- sayısal yardımcılar ---------- */
  function logsumexp(a) { let m = -Infinity; for (let i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; if (!Number.isFinite(m)) return m; let s = 0; for (let i = 0; i < a.length; i++) s += Math.exp(a[i] - m); return m + Math.log(s); }
  const checkT = (T) => { if (!(T > 0) || T > 1e5) fail('Sıcaklık gerekli: kelvin cinsinden sıfırdan büyük bir değer girin.', 'E_TEMPERATURE'); };
  /** Olasılık kütlesi → F; en düşük 0. minCount altındaki aralıklar maskelenir. */
  function fromMass(mass, N, axes, T, minCount) {
    const kT = KB * T; const vol = cell(axes);
    let tot = 0; for (const v of mass) tot += v;
    if (!(tot > 0)) fail('Seçilen aralıkta hiç kare yok; ızgara sınırlarını genişletin.', 'E_EMPTY');
    const P = new Float64Array(mass.length); const F = new Float64Array(mass.length).fill(NaN);
    let m = Infinity;
    for (let i = 0; i < mass.length; i++) { P[i] = mass[i] / tot / vol; if (mass[i] > 0 && (!N || N[i] >= minCount)) { F[i] = -kT * Math.log(P[i]); if (F[i] < m) m = F[i]; } }
    if (!Number.isFinite(m)) fail(`Hiçbir aralıkta ${minCount} ya da daha çok kare yok; en az sayıyı ya da aralık sayısını azaltın.`, 'E_EMPTY');
    for (let i = 0; i < F.length; i++) F[i] -= m;
    return { F, P, zero: m };
  }
  const checkCVs = (o) => {
    if (!o.cvs || !o.cvs.length || o.cvs.length > 2) fail('Bir ya da iki değişken gerekli.');
    if (o.cvs.some((c) => c.length !== o.cvs[0].length)) fail('Değişkenlerin kare sayısı farklı.');
    if (!o.cvs[0].length) fail('Çözümlenecek kare kalmadı; atılan bölümü azaltın.', 'E_EMPTY');
    if (!o.axes || o.axes.length !== o.cvs.length) fail('Her değişken için bir eksen gerekli.');
  };

  /* ---------- yansız ve ağırlıklı histogram ---------- */
  function normalizeWeights(o) {
    const n = o.cvs[0].length;
    const src = o.logw || o.w;
    if (!src) fail('Ağırlık verilmedi.', 'E_WEIGHTS');
    if (src.length !== n) fail(`Ağırlık sayısı (${src.length}) kare sayısından (${n}) farklı.`, 'E_WEIGHTS');
    const l = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const v = Number(src[i]);
      if (Number.isNaN(v) || v === Infinity) fail(`Ağırlık ${i + 1} sayı değil.`, 'E_WEIGHTS');
      if (o.logw) l[i] = v; else { if (v < 0) fail(`Ağırlık ${i + 1} eksi; ağırlıklar sıfır ya da artı olmalı.`, 'E_WEIGHTS'); l[i] = v > 0 ? Math.log(v) : -Infinity; }
    }
    const z = logsumexp(l);
    if (!Number.isFinite(z)) fail('Bütün ağırlıklar sıfır.', 'E_WEIGHTS');
    const w = new Float64Array(n); let q = 0; let mx = 0;
    for (let i = 0; i < n; i++) { w[i] = Math.exp(l[i] - z); q += w[i] * w[i]; if (w[i] > mx) mx = w[i]; }
    return { w, ess: 1 / q, max: mx };
  }
  function histogram(o) {
    checkCVs(o); checkT(o.T);
    const size = sizeOf(o.axes); const N = new Float64Array(size); const mass = o.weights ? new Float64Array(size) : N;
    const b = o.bins || bins(o.axes, o.cvs); let out = 0; let lost = 0;
    for (let t = 0; t < b.length; t++) { if (b[t] < 0) { out++; if (o.weights) lost += o.weights[t]; continue; } N[b[t]]++; if (o.weights) mass[b[t]] += o.weights[t]; }
    const r = fromMass(mass, N, o.axes, o.T, Math.max(1, o.minCount || 1));
    return { ...r, N, axes: o.axes, T: o.T, samples: b.length, outside: out, outsideWeight: lost, bins: b };
  }
  const occupancy = (o, r) => { let occ = 0; let thin = 0; for (const v of r.N) { if (v > 0) occ++; if (v > 0 && v < 10) thin++; } return { occupied: occ / r.N.length, sparse: occ ? thin / occ : 1 }; };
  const diagHist = (o, r) => {
    const n = []; const q = occupancy(o, r);
    if (r.outside) n.push({ level: 'warn', code: 'RANGE', msg: `${r.outside} kare (%${((100 * r.outside) / r.samples).toFixed(1)}) ızgara aralığının dışında kaldı ve sayılmadı.` });
    if (q.sparse > 0.5) n.push({ level: 'warn', code: 'SPARSE', msg: `Dolu aralıkların %${Math.round(100 * q.sparse)}'inde 10'dan az kare var; aralık sayısını azaltın ya da örneklemeyi uzatın.` });
    return { ...q, notes: n };
  };

  /* ---------- metadinamik ---------- */
  const CUT = 6.25; // kesilen Gauss çekirdeğinin sınırı: ½(Δs/σ)²
  const STRETCH = 1 / (1 - Math.exp(-CUT));
  function hillSet(h, axes) {
    const D = h.centers.length;
    if (D > 2) fail('En çok iki değişkenli tepe dosyası çözümlenir; yan değişkenleri dışarıda bırakan bir toplam alın.', 'E_UNSUPPORTED');
    if (axes && axes.length !== D) fail('Eksen sayısı tepe dosyasındaki değişken sayısıyla aynı olmalı.');
    const per = h.centers.map((_c, d) => (h.periodic[d] ? h.periodic[d][1] - h.periodic[d][0] : 0));
    const stretched = /stretched/i.test(h.kernel);
    // Genişlik matrisi: köşegen ya da Cholesky çarpanından ters kovaryans
    const inv = h.sigma ? h.sigma.map((s) => s.map((v) => 1 / (v * v))) : null;
    let I2 = null;
    if (!inv) { const g = (i, j) => h.cov.find((c) => c.i === i && c.j === j).v; if (D === 1) I2 = [g(0, 0).map((v) => 1 / (v * v))]; else { const a = g(0, 0); const b = g(1, 0); const c = g(1, 1); I2 = [new Float64Array(h.n), new Float64Array(h.n), new Float64Array(h.n)]; for (let k = 0; k < h.n; k++) { const xx = a[k] * a[k]; const xy = a[k] * b[k]; const yy = b[k] * b[k] + c[k] * c[k]; const det = xx * yy - xy * xy; I2[0][k] = yy / det; I2[1][k] = xx / det; I2[2][k] = -xy / det; } } }
    const A = inv || I2; const X = h.centers; const H = h.height;
    /** k. tepenin (x, y) noktasındaki değeri. */
    return {
      D, per,
      at(k, x, y) {
        let u = x - X[0][k]; if (per[0]) u -= per[0] * Math.round(u / per[0]);
        let e = u * u * A[0][k];
        if (D === 2) { let v = y - X[1][k]; if (per[1]) v -= per[1] * Math.round(v / per[1]); e += v * v * A[1][k]; if (I2) e += 2 * u * v * I2[2][k]; }
        e *= 0.5;
        if (e >= CUT) return 0;
        return H[k] * (stretched ? STRETCH * (Math.exp(-e) - 1) + 1 : Math.exp(-e));
      },
      /** Izgara üstünde tepe toplamı; from…to arası eklenir. */
      add(G, ax, from, to) {
        const [a, b] = ax;
        for (let k = from; k < to; k++) {
          const rx = Math.sqrt(2 * CUT / (I2 && D === 2 ? A[0][k] - (I2[2][k] * I2[2][k]) / A[1][k] : A[0][k]));
          const ry = D === 2 ? Math.sqrt(2 * CUT / (I2 ? A[1][k] - (I2[2][k] * I2[2][k]) / A[0][k] : A[1][k])) : 0;
          for (let i = 0; i < a.n; i++) {
            let u = a.centers[i] - X[0][k]; if (per[0]) u -= per[0] * Math.round(u / per[0]);
            if (Math.abs(u) > rx) continue;
            if (D === 1) { G[i] += this.at(k, a.centers[i]); continue; }
            for (let j = 0; j < b.n; j++) { let v = b.centers[j] - X[1][k]; if (per[1]) v -= per[1] * Math.round(v / per[1]); if (Math.abs(v) <= ry) G[i * b.n + j] += this.at(k, a.centers[i], b.centers[j]); }
          }
        }
      },
    };
  }
  /** Dosyadaki yükseklikler: iyi ayarlı koşuda γ/(γ−1) ile çarpılmış yazılır (convention 'scaled'); ham ise 'raw'. */
  function metaScale(o) {
    const g = o.biasf == null ? o.hills.biasf : o.biasf;
    const conv = o.convention || 'scaled';
    if (g != null && !(g === 1 || g === -1 || g > 1)) fail('Sapma çarpanı 1\'den büyük olmalı.', 'E_BIASF');
    const wt = g > 1;
    return { gamma: wt ? g : null, toF: wt ? (conv === 'raw' ? g / (g - 1) : 1) : 1, toV: wt ? (conv === 'raw' ? 1 : (g - 1) / g) : 1, conv };
  }
  function metad(o) {
    checkT(o.T);
    const h = o.hills; const S = hillSet(h, o.axes); const q = metaScale(o);
    const G = new Float64Array(sizeOf(o.axes));
    const to = Math.min(h.n, o.upTo || h.n);
    const snaps = []; const every = o.snapshots ? Math.max(1, Math.floor(to / o.snapshots)) : 0;
    let done = 0;
    const F = () => { const f = new Float64Array(G.length); let m = Infinity; for (let i = 0; i < G.length; i++) { f[i] = -q.toF * G[i]; if (f[i] < m) m = f[i]; } for (let i = 0; i < f.length; i++) f[i] -= m; return f; };
    while (done < to) { const n = every ? Math.min(to, done + every) : to; S.add(G, o.axes, done, n); done = n; if (every) snaps.push({ hills: done, time: h.time[done - 1], F: F() }); if (o.onStep) o.onStep(done / to); }
    const f = F();
    // Hiç tepe düşmemiş bölge örneklenmemiştir
    for (let i = 0; i < G.length; i++) if (G[i] === 0) f[i] = NaN;
    const kT = KB * o.T; let z = 0; const P = new Float64Array(G.length);
    for (let i = 0; i < f.length; i++) if (!Number.isNaN(f[i])) z += Math.exp(-f[i] / kT);
    for (let i = 0; i < f.length; i++) P[i] = Number.isNaN(f[i]) ? 0 : Math.exp(-f[i] / kT) / z / cell(o.axes);
    return { F: f, P, N: null, axes: o.axes, T: o.T, samples: to, gamma: q.gamma, snapshots: snaps, convention: q.conv };
  }
  /**
   * Metadinamik karelerinin yansız ağırlıkları. mode:
   *   'rct'   ln w = β[V(s_t, t) − c(t)],  e^{βc(t)} = ∫e^{γβV/(γ−1)} / ∫e^{βV/(γ−1)}   (zamana bağlı sapma)
   *   'final' ln w = β V(s_t, t_son)                                                    (son sapma durağan varsayılır)
   */
  function metadWeights(o) {
    checkT(o.T);
    const h = o.hills; const q = metaScale(o); const S = hillSet(h); const n = o.cvs[0].length; const kT = KB * o.T;
    const axes = o.axes; const lw = new Float64Array(n);
    const y = (t) => (S.D === 2 ? o.cvs[1][t] : 0);
    if (o.mode === 'final') {
      for (let t = 0; t < n; t++) { let v = 0; for (let k = 0; k < h.n; k++) v += S.at(k, o.cvs[0][t], y(t)); lw[t] = (v * q.toV) / kT; if (o.onStep && (t & 255) === 0) o.onStep(t / n); }
      return { logw: lw, c: null };
    }
    if (!o.time) fail('Zamana bağlı ağırlıklandırma için karelerin zamanı gerekli.', 'E_TIME');
    if (!q.gamma) fail('Zamana bağlı ağırlık c(t) iyi ayarlı metadinamik içindir (sapma çarpanı > 1). Olağan metadinamikte son sapma seçeneğini kullanın.', 'E_BIASF');
    const G = new Float64Array(sizeOf(axes)); const ct = new Float64Array(h.n + 1); const g = q.gamma;
    const a = new Float64Array(G.length); const b = new Float64Array(G.length);
    const stride = Math.max(1, Math.floor(h.n / 2000)); let last = 0; const at = [0];
    for (let k = 0; k < h.n; k += stride) {
      const e = Math.min(h.n, k + stride); S.add(G, axes, k, e);
      for (let i = 0; i < G.length; i++) { const v = (G[i] * q.toV) / kT; a[i] = (g / (g - 1)) * v; b[i] = v / (g - 1); }
      const c = logsumexp(a) - logsumexp(b);
      for (let m = k + 1; m <= e; m++) ct[m] = last + ((c - last) * (m - k)) / (e - k);
      last = c; at.push(e); if (o.onStep) o.onStep((0.5 * e) / h.n);
    }
    // Kareden önce bırakılmış tepeler: zaman sıralı ilerlenir, kare başına yalnız yakın tepeler toplanır
    let m = 0;
    for (let t = 0; t < n; t++) { while (m < h.n && h.time[m] < o.time[t] - 1e-9) m++; let v = 0; const x = o.cvs[0][t]; const z = y(t); for (let k = 0; k < m; k++) v += S.at(k, x, z); lw[t] = (v * q.toV) / kT - ct[m]; if (o.onStep && (t & 255) === 0) o.onStep(0.5 + (0.5 * t) / n); }
    return { logw: lw, c: ct.map((v) => v * kT) };
  }

  /* ---------- şemsiye örnekleme ---------- */
  function checkWindows(o) {
    const W = o.windows || [];
    if (W.length < 2) fail('Şemsiye örnekleme için en az iki pencere gerekir.', 'E_WINDOW');
    const D = o.axes.length;
    W.forEach((w, i) => {
      const nm = w.name || `Pencere ${i + 1}`;
      if (!w.center || w.center.length !== D || !w.center.every(finite)) fail(`${nm}: merkez eksik.`, 'E_WINDOW');
      if (!w.k || w.k.length !== D || !w.k.every((v) => v > 0)) fail(`${nm}: yay sabiti eksik. Yay sabiti olmadan yüzey hesaplanmaz.`, 'E_WINDOW');
      if (!w.s || w.s.length !== D || !w.s[0].length || w.s.some((c) => c.length !== w.s[0].length)) fail(`${nm}: örnek yok.`, 'E_WINDOW');
      if (w.T != null && Math.abs(w.T - o.T) > 0.5) fail(`${nm}: sıcaklık ${w.T} K, çözümleme ${o.T} K. Farklı sıcaklıklar birlikte çözümlenmez.`, 'E_TEMPERATURE');
    });
    return W;
  }
  /** Yay sapması / k_BT: ½k(s − s₀)² (factor: yazılımın ½ kullanıp kullanmadığı). */
  const biasAt = (w, x, axes, kT, half = 0.5) => { let e = 0; for (let d = 0; d < x.length; d++) { let u = x[d] - w.center[d]; const L = axes[d].period; if (L) u -= L * Math.round(u / L); e += half * w.k[d] * u * u; } return e / kT; };
  const overlapOf = (W, axes) => { // komşu pencerelerin histogram örtüşmesi: Σ min(p_i, p_j)
    const H = W.map((w) => { const h = new Float64Array(sizeOf(axes)); let n = 0; for (const b of bins(axes, w.s)) if (b >= 0) { h[b]++; n++; } return h.map((v) => (n ? v / n : 0)); });
    const M = W.map((_w, i) => W.map((_x, j) => { let s = 0; for (let k = 0; k < H[i].length; k++) s += Math.min(H[i][k], H[j][k]); return s; }));
    // Bağlantı: örtüşme eşiğinin üstündeki çiftlerden tek parça oluşmalı
    const seen = new Set([0]); const q = [0]; while (q.length) { const i = q.pop(); M[i].forEach((v, j) => { if (v > 0.01 && !seen.has(j)) { seen.add(j); q.push(j); } }); }
    const best = M.map((r, i) => Math.max(...r.filter((_v, j) => j !== i)));
    return { matrix: M, connected: seen.size === W.length, weakest: Math.min(...best), lonely: W.map((_w, i) => i).filter((i) => !seen.has(i)) };
  };
  const diagUmbrella = (o) => {
    const q = overlapOf(o.windows, o.axes); const notes = [];
    if (!q.connected) notes.push({ level: 'error', code: 'GAP', msg: `Pencereler örtüşmüyor: ${q.lonely.map((i) => o.windows[i].name || i + 1).join(', ')} öbürlerinden kopuk. Aradaki serbest enerji farkı belirlenemez; ara pencere ekleyin.` });
    else if (q.weakest < 0.05) notes.push({ level: 'warn', code: 'OVERLAP', msg: `En zayıf komşu örtüşmesi %${(100 * q.weakest).toFixed(1)}; bu bölgede belirsizlik büyüktür, ara pencere ekleyin ya da yay sabitini küçültün.` });
    return { overlap: q, notes };
  };
  function wham(o) {
    checkT(o.T); const W = checkWindows(o); const kT = KB * o.T; const ax = o.axes; const S = sizeOf(ax); const K = W.length;
    const half = o.half === false ? 1 : 0.5;
    const N = new Float64Array(S); const nk = new Float64Array(K); let out = 0;
    W.forEach((w, k) => { for (const b of bins(ax, w.s)) { if (b >= 0) { N[b]++; nk[k]++; } else out++; } });
    if (nk.some((v) => !v)) fail('Bazı pencerelerin bütün örnekleri ızgara dışında; aralığı genişletin.', 'E_RANGE');
    const on = []; for (let b = 0; b < S; b++) if (N[b] > 0) on.push(b);
    const U = W.map((w) => { const u = new Float64Array(on.length); on.forEach((b, i) => { u[i] = biasAt(w, nodeOf(ax, b), ax, kT, half); }); return u; });
    const L = W.map((_w, k) => Math.log(nk[k])); const ln = on.map((b) => Math.log(N[b]));
    const f = new Float64Array(o.f0 || K); const lp = new Float64Array(on.length); const tmp = new Float64Array(K); const t2 = new Float64Array(on.length);
    const tol = o.tol || 1e-7; const max = o.maxIter || 100000; let it = 0; let err = Infinity;
    for (; it < max && err > tol; it++) {
      for (let i = 0; i < on.length; i++) { for (let k = 0; k < K; k++) tmp[k] = L[k] + f[k] - U[k][i]; lp[i] = ln[i] - logsumexp(tmp); }
      err = 0; let f0 = 0;
      for (let k = 0; k < K; k++) { for (let i = 0; i < on.length; i++) t2[i] = lp[i] - U[k][i]; let v = -logsumexp(t2); if (k === 0) f0 = v; v -= f0; err = Math.max(err, Math.abs(v - f[k])); f[k] = v; }
      if (o.onStep && (it & 127) === 0) o.onStep(Math.min(0.99, Math.log(Math.max(err, tol)) / Math.log(tol)));
    }
    const mass = new Float64Array(S); const z = logsumexp(lp); on.forEach((b, i) => { mass[b] = Math.exp(lp[i] - z); });
    const r = fromMass(mass, N, ax, o.T, Math.max(1, o.minCount || 1));
    return { ...r, N, axes: ax, T: o.T, samples: nk.reduce((a, b) => a + b, 0), outside: out, iterations: it, converged: err <= tol, residual: err * kT, f: Array.from(f, (v) => v * kT) };
  }
  /** MBAR: önce yinelemeli, sonra Newton adımı; ağırlıklar ızgara olmadan bulunur, yüzey ağırlıklı histogramdır. */
  function mbar(o) {
    checkT(o.T); const W = checkWindows(o); const kT = KB * o.T; const ax = o.axes; const K = W.length; const half = o.half === false ? 1 : 0.5;
    const D = ax.length; const n = W.reduce((s, w) => s + w.s[0].length, 0);
    if (n * K > 6e7) fail(`Örnek × pencere sayısı çok büyük (${n} × ${K}); örnekleri seyreltin ya da histogramlı yöntemi kullanın.`, 'E_LIMIT');
    const all = Array.from({ length: D }, () => new Float64Array(n)); let p = 0;
    for (const w of W) { for (let d = 0; d < D; d++) all[d].set(w.s[d], p); p += w.s[0].length; }
    const u = W.map((w) => { const r = new Float64Array(n); const x = new Array(D); for (let i = 0; i < n; i++) { for (let d = 0; d < D; d++) x[d] = all[d][i]; r[i] = biasAt(w, x, ax, kT, half); } return r; });
    const Nk = W.map((w) => w.s[0].length); const L = Nk.map(Math.log);
    let f = o.f0 ? Float64Array.from(o.f0) : new Float64Array(K); const den = new Float64Array(n); const tmp = new Float64Array(K);
    const denom = (g) => { for (let i = 0; i < n; i++) { for (let k = 0; k < K; k++) tmp[k] = L[k] + g[k] - u[k][i]; den[i] = logsumexp(tmp); } };
    const self = () => { const g = new Float64Array(K); const a = new Float64Array(n); for (let k = 0; k < K; k++) { for (let i = 0; i < n; i++) a[i] = -u[k][i] - den[i]; g[k] = -logsumexp(a); } const z = g[0]; for (let k = 0; k < K; k++) g[k] -= z; return g; };
    const grad = (g) => { denom(g); const P = new Float64Array(K); for (let k = 0; k < K; k++) { let s = 0; for (let i = 0; i < n; i++) s += Math.exp(L[k] + g[k] - u[k][i] - den[i]); P[k] = s - Nk[k]; } return P; };
    const norm = (v) => Math.sqrt(v.reduce((s, x) => s + x * x, 0)) / n;
    const tol = o.tol || 1e-9; let it = 0; let gn;
    for (; it < 20; it++) { denom(f); f = self(); }
    let G = grad(f); gn = norm(G);
    for (; it < (o.maxIter || 500) && gn > tol; it++) {
      // Hessian: Σ W_ki (δ − W_li); k = 0 sabit
      const m = K - 1; const H = new Float64Array(m * m); const row = new Float64Array(K);
      for (let i = 0; i < n; i++) { for (let k = 0; k < K; k++) row[k] = Math.exp(L[k] + f[k] - u[k][i] - den[i]); for (let a = 1; a < K; a++) { const r = row[a]; if (r < 1e-12) continue; for (let b = 1; b < K; b++) H[(a - 1) * m + b - 1] -= r * row[b]; H[(a - 1) * m + a - 1] += r; } }
      const dx = solve(H, Array.from(G).slice(1), m);
      let ok = false;
      if (dx) { const t = f.slice(); for (let k = 1; k < K; k++) t[k] -= dx[k - 1]; const Gt = grad(t); const q = norm(Gt); if (q < gn) { f = t; G = Gt; gn = q; ok = true; } }
      if (!ok) { denom(f); const g = self(); const d = Math.max(...g.map((v, k) => Math.abs(v - f[k]))); f = g; G = grad(f); const q = norm(G); if (d < 1e-12) { gn = q; break; } gn = q; }
      if (o.onStep) o.onStep(Math.min(0.99, Math.log(Math.max(gn, tol)) / Math.log(tol)));
    }
    denom(f);
    const lw = new Float64Array(n); for (let i = 0; i < n; i++) lw[i] = -den[i];
    const q = normalizeWeights({ cvs: all, logw: lw });
    const h = histogram({ cvs: all, axes: ax, T: o.T, weights: q.w, minCount: o.minCount });
    return { ...h, ess: q.ess, weights: q.w, iterations: it, converged: gn <= Math.max(tol, 1e-7), residual: gn, f: Array.from(f, (v) => v * kT) };
  }
  function solve(A, b, n) {
    A = A.slice(); b = b.slice();
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r * n + c]) > Math.abs(A[p * n + c])) p = r;
      if (Math.abs(A[p * n + c]) < 1e-14) return null;
      if (p !== c) { for (let k = 0; k < n; k++) { const t = A[c * n + k]; A[c * n + k] = A[p * n + k]; A[p * n + k] = t; } const t = b[c]; b[c] = b[p]; b[p] = t; }
      for (let r = c + 1; r < n; r++) { const q = A[r * n + c] / A[c * n + c]; if (q) { for (let k = c; k < n; k++) A[r * n + k] -= q * A[c * n + k]; b[r] -= q * b[c]; } }
    }
    for (let r = n - 1; r >= 0; r--) { for (let k = r + 1; k < n; k++) b[r] -= A[r * n + k] * b[k]; b[r] /= A[r * n + r]; }
    return b;
  }

  /* ---------- ABF: ortalama kuvvetin integrali ---------- */
  function abf(o) {
    checkT(o.T);
    const ax = o.axes; const D = ax.length; const S = sizeOf(ax); const min = Math.max(1, o.minCount || 1);
    const on = new Uint8Array(S); let seen = 0; for (let i = 0; i < S; i++) { on[i] = !o.count || o.count[i] >= min ? 1 : 0; seen += on[i]; }
    if (!seen) fail('Yeterli örneği olan aralık yok.', 'E_EMPTY');
    const F = new Float64Array(S).fill(NaN); const notes = [];
    if (D === 1) {
      const n = ax[0].n; let parts = 0; let acc = 0;
      // Periyodik eksende tur toplamı sıfır olmalı; kalan, aralıklara eşit dağıtılır
      let corr = 0;
      if (ax[0].periodic && seen === n) { let s = 0; for (let i = 0; i < n; i++) s += o.grad[i][0]; corr = s / n; if (Math.abs(corr) > 1e-9) notes.push({ level: 'info', code: 'LOOP', msg: `Tur boyunca ortalama kuvvet artığı ${Math.abs(corr * n * ax[0].width).toFixed(2)} kJ/mol; eşit dağıtıldı.` }); }
      for (let i = 0; i < n; i++) { if (!on[i]) continue; if (i === 0 || !on[i - 1]) { parts++; if (parts > 1) break; acc = 0; } else acc += 0.5 * (o.grad[i][0] + o.grad[i - 1][0] - 2 * corr) * ax[0].width; F[i] = acc; }
      if (parts > 1) notes.push({ level: 'warn', code: 'SPLIT', msg: 'Örneklenen bölge parçalı; yalnız ilk parça integre edildi, parçalar arasındaki fark belirlenemez.' });
    } else {
      // En küçük kareler: komşu düğüm farkları ortalama gradyana uydurulur (eşlenik gradyan)
      const [nx, ny] = [ax[0].n, ax[1].n]; const E = [];
      const edge = (a, b, d) => { if (on[a] && on[b]) E.push([a, b, 0.5 * (o.grad[a][d] + o.grad[b][d]) * ax[d].width, 1 / ax[d].width ** 2]); };
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = i * ny + j; if (i + 1 < nx) edge(a, a + ny, 0); else if (ax[0].periodic) edge(a, j, 0); if (j + 1 < ny) edge(a, a + 1, 1); else if (ax[1].periodic) edge(a, i * ny, 1); }
      const par = Int32Array.from({ length: S }, (_v, i) => i); const root1 = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
      for (const e of E) par[root1(e[0])] = root1(e[1]);
      const cnt = new Map(); for (let i = 0; i < S; i++) if (on[i]) { const r = root1(i); cnt.set(r, (cnt.get(r) || 0) + 1); }
      const main = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0][0];
      if (cnt.size > 1) notes.push({ level: 'warn', code: 'SPLIT', msg: `Örneklenen bölge ${cnt.size} parça; en büyüğü integre edildi, parçalar arasındaki fark belirlenemez.` });
      const use = E.filter((e) => root1(e[0]) === main);
      const mul = (x, y) => { y.fill(0); for (const [a, b, , w] of use) { const q = w * (x[b] - x[a]); y[b] += q; y[a] -= q; } };
      const x = new Float64Array(S); const r = new Float64Array(S); for (const [a, b, g, w] of use) { r[b] += w * g; r[a] -= w * g; }
      const p = r.slice(); const Ap = new Float64Array(S); let rr = r.reduce((s, v) => s + v * v, 0); const stop = rr * 1e-20;
      for (let it = 0; it < 20 * S && rr > stop && rr > 0; it++) { mul(p, Ap); let pa = 0; for (let i = 0; i < S; i++) pa += p[i] * Ap[i]; const al = rr / pa; let nr = 0; for (let i = 0; i < S; i++) { x[i] += al * p[i]; r[i] -= al * Ap[i]; nr += r[i] * r[i]; } const be = nr / rr; rr = nr; for (let i = 0; i < S; i++) p[i] = r[i] + be * p[i]; }
      for (let i = 0; i < S; i++) if (on[i] && root1(i) === main) F[i] = x[i];
      let e2 = 0; for (const [a, b, g] of use) e2 += (x[b] - x[a] - g) ** 2; notes.push({ level: 'info', code: 'CURL', msg: `İntegral artığı (karesel ortalama): ${Math.sqrt(e2 / Math.max(1, use.length)).toFixed(3)} kJ/mol.` });
    }
    let m = Infinity; for (const v of F) if (v < m) m = v;
    const kT = KB * o.T; let z = 0; for (let i = 0; i < S; i++) { F[i] -= m; if (!Number.isNaN(F[i])) z += Math.exp(-F[i] / kT); }
    return { F, P: F.map((v) => (Number.isNaN(v) ? 0 : Math.exp(-v / kT) / z / cell(ax))), N: o.count ? Float64Array.from(o.count) : null, axes: ax, T: o.T, samples: o.count ? o.count.reduce((a, b) => a + b, 0) : 0, notes };
  }

  /* ---------- kestirici kaydı ---------- */
  const wrapEst = (e) => ({
    ...e,
    estimate(o) { const r = e.run(o); const d = e.diagnostics ? e.diagnostics(o, r) : { notes: [] }; return { ...r, method: e.id, formula: e.formula, diagnostics: d, notes: [...(r.notes || []), ...(d.notes || [])] }; },
    validate(o) { try { e.check(o); return []; } catch (x) { return [{ level: 'error', code: x.code || 'E_INPUT', msg: x.message }]; } },
  });
  const LIST = [
    { id: 'histogram', name: 'Boltzmann histogramı (yansız yörünge)', short: 'Yansız histogram', needs: 'Yansız yörünge', formula: 'F(s) = −k_BT ln p(s) + C;  p(s) = N_i / (N Δs)', check: (o) => { checkCVs(o); checkT(o.T); }, run: histogram, diagnostics: diagHist },
    {
      id: 'weighted', name: 'Ağırlıklı histogram', short: 'Ağırlıklı histogram', needs: 'Yörünge + kare ağırlığı ya da sapma enerjisi', formula: 'p(s) = Σ w_t δ(s − s_t) / Σ w_t;  w_t = exp(V_t / k_BT);  N_eff = (Σw)² / Σw²',
      check: (o) => { checkCVs(o); checkT(o.T); normalizeWeights(o); },
      run: (o) => { const q = normalizeWeights(o); return { ...histogram({ ...o, weights: q.w }), ess: q.ess, maxWeight: q.max, weights: q.w }; },
      diagnostics: (o, r) => { const d = diagHist(o, r); const f = r.ess / r.samples; if (r.ess < 50 || f < 0.01) d.notes.push({ level: 'warn', code: 'ESS', msg: `Etkin örnek sayısı çok düşük (${r.ess.toFixed(0)} / ${r.samples}); sonuç birkaç kareye bağlı.` }); if (r.maxWeight > 0.1) d.notes.push({ level: 'warn', code: 'DOMINANT', msg: `Tek bir kare toplam ağırlığın %${(100 * r.maxWeight).toFixed(0)}'ini taşıyor.` }); return d; },
    },
    { id: 'metad', name: 'Metadinamik: tepe toplamı', short: 'Metadinamik (tepe toplamı)', needs: 'HILLS dosyası', formula: 'F(s) = −(γ / (γ − 1)) V(s, t_son) + C;  olağan metadinamikte F(s) = −V(s) + C', check: (o) => { checkT(o.T); hillSet(o.hills, o.axes); metaScale(o); }, run: metad, diagnostics: diagMeta },
    { id: 'metadrw', name: 'Metadinamik: kareleri ağırlıklandırma', short: 'Metadinamik (ağırlıklandırma)', needs: 'HILLS + değişkenlerin zaman dizisi', formula: 'w_t = exp{[V(s_t, t) − c(t)] / k_BT}', check: (o) => { checkCVs(o); checkT(o.T); metaScale(o); }, run: (o) => { const m = metadWeights({ ...o, cvs: o.biasCvs || o.cvs, axes: o.biasAxes || o.axes }); const q = normalizeWeights({ cvs: o.cvs, logw: m.logw }); return { ...histogram({ ...o, weights: q.w }), ess: q.ess, maxWeight: q.max, weights: q.w, c: m.c, gamma: metaScale(o).gamma }; }, diagnostics: (o, r) => byId('weighted').diagnostics(o, r) },
    { id: 'wham', name: 'Şemsiye örnekleme: WHAM', short: 'WHAM', needs: 'Pencere listesi + pencere başına değişken dizisi', formula: 'p_i = Σ_k n_ki / Σ_k N_k exp(f_k − U_k(s_i)/k_BT);  exp(−f_k) = Σ_i p_i exp(−U_k(s_i)/k_BT)', check: (o) => { checkT(o.T); checkWindows(o); }, run: wham, diagnostics: (o, r) => { const d = diagUmbrella(o); if (!r.converged) d.notes.push({ level: 'error', code: 'ITER', msg: `Yineleme yakınsamadı (artık ${r.residual.toExponential(1)} kJ/mol).` }); return { ...d, ...occupancy(o, r) }; } },
    { id: 'mbar', name: 'Şemsiye örnekleme: MBAR', short: 'MBAR', needs: 'Pencere listesi + pencere başına değişken dizisi', formula: 'exp(−f_k) = Σ_n exp(−u_k(x_n)) / Σ_l N_l exp(f_l − u_l(x_n))', check: (o) => { checkT(o.T); checkWindows(o); }, run: mbar, diagnostics: (o, r) => { const d = diagUmbrella(o); if (!r.converged) d.notes.push({ level: 'error', code: 'ITER', msg: 'MBAR denklemleri yakınsamadı.' }); return { ...d, ...occupancy(o, r) }; } },
    { id: 'abf', name: 'ABF: ortalama kuvvet integrali', short: 'ABF', needs: 'Gradyan ve sayım ızgaraları', formula: 'F(s) = ∫ ⟨∂U/∂s⟩ ds', check: (o) => { checkT(o.T); if (!o.grad) fail('Gradyan dosyası gerekli.'); }, run: abf, diagnostics: (o, r) => ({ notes: [], ...(r.N ? occupancy(o, r) : {}) }) },
  ];
  function diagMeta(o, r) {
    const h = o.hills; const notes = []; const n = r.samples; const f = Math.max(1, Math.floor(n * 0.1));
    const avg = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += h.height[i]; return s / (b - a); };
    const ratio = avg(n - f, n) / avg(0, f);
    if (!r.gamma) notes.push({ level: 'warn', code: 'PLAIN', msg: 'Olağan (ayarsız) metadinamik: sapma durulmaz, yüzey son tepelerin çevresinde salınır. Kesin değer olarak değil, keşif sonucu olarak okuyun.' });
    else if (ratio > 0.3) notes.push({ level: 'warn', code: 'HEIGHT', msg: `Son tepelerin yüksekliği ilklerin %${Math.round(100 * ratio)}'i; sapma henüz durulmamış.` });
    return { heightRatio: ratio, notes };
  }
  const ESTIMATORS = {}; for (const e of LIST) ESTIMATORS[e.id] = wrapEst(e);
  const byId = (id) => ESTIMATORS[id] || fail(`Bilinmeyen kestirici: ${id}`);

  /** İki boyutlu yüzeyden tek değişkenli yüzey: öbür eksen üzerinden olasılık toplanır. */
  function marginal(r, d) {
    const [a, b] = r.axes; const n = r.axes[d].n; const m = new Float64Array(n); const N = r.N ? new Float64Array(n) : null;
    for (let i = 0; i < a.n; i++) for (let j = 0; j < b.n; j++) { const k = i * b.n + j; const q = d === 0 ? i : j; m[q] += r.P[k] * r.axes[1 - d].width; if (N) N[q] += r.N[k]; }
    const kT = KB * r.T; const F = m.map((v) => (v > 0 ? -kT * Math.log(v) : NaN)); let z = Infinity; for (const v of F) if (v < z) z = v;
    return { axes: [r.axes[d]], P: m, N, F: F.map((v) => v - z), T: r.T };
  }

  M3D.FelCore = { KB, KCAL, axis, autoAxis, bin, bins, nodeOf, sizeOf, cell, logsumexp, histogram, normalizeWeights, hillSet, metad, metadWeights, wham, mbar, abf, overlapOf, biasAt, marginal, fromMass, solve, ESTIMATORS, byId };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.FelCore;
})(typeof window !== 'undefined' ? window : globalThis);
