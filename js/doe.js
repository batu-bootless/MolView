/*
 * Deney tasarımı (DoE) ve Bayesçi deney optimizasyonu (saf hesap, DOM yok).
 *
 *   Tasarımlar — hepsi { runs: [{ad: değer}], coded: [[-1…1]], factors, kind, note } döndürür
 *     full(factors, {levels, replicates, center, seed})   tam çarpanlı (2 ya da 3 düzey)
 *     fractional(factors, {runs})                         kesirli çarpanlı 2^(k−p), üreteçleriyle
 *     plackettBurman(factors)                             tarama tasarımı (8, 12, 16, 20 deney)
 *     centralComposite(factors, {alpha, center, face})    merkezi birleşik (yanıt yüzeyi)
 *     boxBehnken(factors, {center})                       Box–Behnken
 *     latinHypercube(factors, n, {seed})                  Latin hiperküp örneklemesi
 *
 *   Çözümleme
 *     designMatrix(coded, terms)        → X (sabit terim + ana etkiler + etkileşimler + kare terimler)
 *     regress(X, y)                     → { beta, r2, adj, se, t, residuals, predict }
 *     effects(coded, y, {interactions}) → ana etki ve etkileşim büyüklükleri, Pareto sırası
 *     anova(X, y, labels)               → her terim için SS, df, MS, F, p ve artık
 *     surface(fit, terms, i, j, …)      → yanıt yüzeyi ızgarası
 *     optimum(fit, terms, factors, …)   → kutu içinde en iyi kestirim
 *
 *   Bayesçi optimizasyon (Gauss süreci)
 *     gp(X, y, {kernel, lengthScale, noise, amplitude}) → { predict(Xs) → {mean, sd}, logml }
 *     fitGP(X, y, opts)                 → uzunluk ölçeği ve gürültü için en büyük olabilirlik taraması
 *     suggest(space, data, {n, kind, xi, seed}) → sıradaki deneyler (sürekli + kategorik, toplu öneri)
 *
 * Etkenler: { name, type: 'sayisal' | 'kategorik', low, high, levels: [] }.
 * Kodlanmış değer −1…+1 arasındadır; kategorik etken her düzey için bir gösterge sütunu açar.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const num = (v, d = 0) => (fin(v) ? v : d);

  /** Yinelenebilir rastgelelik (mulberry32). */
  function rng(seed = 1) {
    let a = (Math.trunc(seed) || 1) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const isCat = (f) => f && (f.type === 'kategorik' || Array.isArray(f.levels));
  const levelsOf = (f) => (isCat(f) ? (f.levels || []).map(String) : []);

  /** Kodlanmış değeri (−1…1) gerçek değere çevirir. */
  function decode(f, c) {
    if (isCat(f)) {
      const L = levelsOf(f);
      if (!L.length) return '';
      const i = Math.min(L.length - 1, Math.max(0, Math.round(((c + 1) / 2) * (L.length - 1))));
      return L[i];
    }
    const lo = num(f.low, -1);
    const hi = num(f.high, 1);
    return lo + ((c + 1) / 2) * (hi - lo);
  }
  const encode = (f, v) => {
    if (isCat(f)) {
      const L = levelsOf(f);
      const i = Math.max(0, L.indexOf(String(v)));
      return L.length > 1 ? (2 * i) / (L.length - 1) - 1 : 0;
    }
    const lo = num(f.low, -1);
    const hi = num(f.high, 1);
    return hi === lo ? 0 : (2 * (num(v) - lo)) / (hi - lo) - 1;
  };

  /** Kodlanmış satırlardan tasarım nesnesi. */
  function build(factors, coded, kind, note, { seed = 0, randomize = false, replicates = 1 } = {}) {
    let rowsC = [];
    for (let r = 0; r < Math.max(1, Math.trunc(replicates)); r++) rowsC = rowsC.concat(coded.map((x) => x.slice()));
    if (randomize) {
      const rand = rng(seed || 7);
      for (let i = rowsC.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [rowsC[i], rowsC[j]] = [rowsC[j], rowsC[i]]; }
    }
    const runs = rowsC.map((row, i) => {
      const o = { '#': i + 1 };
      factors.forEach((f, k) => { o[f.name] = decode(f, row[k]); });
      return o;
    });
    return { factors, coded: rowsC, runs, kind, note: note || '' };
  }

  /* ---------------- Tasarımlar ---------------- */

  /** Tam çarpanlı: her etkenin her düzeyi. levels 2 ya da 3. */
  function full(factors, { levels = 2, replicates = 1, center = 0, randomize = false, seed = 0 } = {}) {
    if (!factors.length) throw new Error('En az bir etken gerekir');
    const lv = (f) => (isCat(f) ? levelsOf(f).map((_, i, a) => (a.length > 1 ? (2 * i) / (a.length - 1) - 1 : 0)) : levels === 3 ? [-1, 0, 1] : [-1, 1]);
    let coded = [[]];
    for (const f of factors) {
      const next = [];
      for (const row of coded) for (const v of lv(f)) next.push([...row, v]);
      coded = next;
    }
    if (coded.length > 4096) throw new Error('Tasarım çok büyük; etken ya da düzey sayısını azaltın');
    for (let i = 0; i < Math.max(0, Math.trunc(center)); i++) coded.push(factors.map(() => 0));
    return build(factors, coded, 'tam', `${factors.length} etken · ${levels} düzey`, { replicates, randomize, seed });
  }

  // Standart üreteçler (Box–Hunter): 2^(k−p) tasarımları
  const GENERATORS = {
    '4|8': [[1, 2, 3]], '5|16': [[1, 2, 3, 4]], '5|8': [[1, 2, 3], [1, 2, 4]],
    '6|16': [[1, 2, 3], [2, 3, 4]], '6|8': [[1, 2], [1, 3], [2, 3]],
    '7|16': [[1, 2, 3], [1, 2, 4], [1, 3, 4]], '7|8': [[1, 2], [1, 3], [2, 3], [1, 2, 3]],
    '8|16': [[2, 3, 4], [1, 3, 4], [1, 2, 4], [1, 2, 3]],
  };

  /** Kesirli çarpanlı 2^(k−p). runs verilmezse en küçük uygun tasarım seçilir. */
  function fractional(factors, { runs = 0, replicates = 1, center = 0, randomize = false, seed = 0 } = {}) {
    const k = factors.length;
    if (k < 3) throw new Error('Kesirli tasarım için en az üç etken gerekir');
    const want = runs || (k <= 4 ? 8 : k <= 8 ? 16 : 32);
    const key = `${k}|${want}`;
    const gens = GENERATORS[key];
    if (!gens) {
      if (2 ** k <= want) return full(factors, { replicates, center, randomize, seed });
      throw new Error(`${k} etken için ${want} deneylik kesirli tasarım tanımlı değil`);
    }
    const base = Math.log2(want);                       // bağımsız etken sayısı
    let coded = [[]];
    for (let i = 0; i < base; i++) {
      const next = [];
      for (const row of coded) for (const v of [-1, 1]) next.push([...row, v]);
      coded = next;
    }
    const rows = coded.map((row) => {
      const out = row.slice();
      for (const g of gens) out.push(g.reduce((p, idx) => p * row[idx - 1], 1));
      return out.slice(0, k);
    });
    for (let i = 0; i < Math.max(0, Math.trunc(center)); i++) rows.push(factors.map(() => 0));
    const note = gens.map((g, i) => `${factors[base + i] ? factors[base + i].name : `F${base + i + 1}`} = ${g.map((x) => (factors[x - 1] ? factors[x - 1].name : `F${x}`)).join('·')}`).join(', ');
    return build(factors, rows, 'kesirli', `2^(${k}−${k - base}) · ${note}`, { replicates, randomize, seed });
  }

  // Plackett–Burman ilk satırları
  const PB = {
    8: [1, 1, 1, -1, 1, -1, -1],
    12: [1, 1, -1, 1, 1, 1, -1, -1, -1, 1, -1],
    16: [1, 1, 1, 1, -1, 1, -1, 1, 1, -1, -1, 1, -1, -1, -1],
    20: [1, 1, -1, -1, 1, 1, 1, 1, -1, 1, -1, 1, -1, -1, -1, -1, 1, 1, -1],
  };

  /** Plackett–Burman tarama tasarımı: etken sayısından bir büyük deney sayısına yuvarlanır. */
  function plackettBurman(factors, { randomize = false, seed = 0 } = {}) {
    const k = factors.length;
    const n = [8, 12, 16, 20].find((x) => x - 1 >= k);
    if (!n) throw new Error('Plackett–Burman en çok 19 etken içindir');
    const first = PB[n];
    const rows = [];
    for (let i = 0; i < n - 1; i++) {
      const row = [];
      for (let j = 0; j < n - 1; j++) row.push(first[(j - i + (n - 1) * 2) % (n - 1)]);
      rows.push(row.slice(0, k));
    }
    rows.push(new Array(k).fill(-1));
    return build(factors, rows, 'plackett-burman', `${n} deney · ${k} etken`, { randomize, seed });
  }

  /** Merkezi birleşik tasarım: çarpanlı köşeler + eksen noktaları + merkez. */
  function centralComposite(factors, { center = 3, face = false, alpha = null, randomize = false, seed = 0 } = {}) {
    const k = factors.length;
    if (k < 2) throw new Error('Merkezi birleşik tasarım için en az iki etken gerekir');
    const cube = (k <= 4 ? full(factors, {}) : fractional(factors, { runs: 2 ** Math.max(3, k - 1) })).coded;
    const a = face ? 1 : num(alpha, 0) > 0 ? alpha : cube.length ** 0.25;      // döndürülebilir: (2^k)^(1/4)
    const rows = cube.map((r) => r.slice());
    for (let i = 0; i < k; i++) for (const s of [-a, a]) { const row = new Array(k).fill(0); row[i] = s; rows.push(row); }
    for (let i = 0; i < Math.max(1, Math.trunc(center)); i++) rows.push(new Array(k).fill(0));
    const d = build(factors, rows, 'merkezi-birlesik', face ? 'yüz ortası' : 'döndürülebilir', { randomize, seed });
    d.alpha = a;
    return d;
  }

  /** Box–Behnken: ikişer etkenin köşeleri, öteki etkenler merkezde. */
  function boxBehnken(factors, { center = 3, randomize = false, seed = 0 } = {}) {
    const k = factors.length;
    if (k < 3) throw new Error('Box–Behnken için en az üç etken gerekir');
    const rows = [];
    for (let i = 0; i < k; i++) {
      for (let j = i + 1; j < k; j++) {
        for (const a of [-1, 1]) for (const b of [-1, 1]) { const row = new Array(k).fill(0); row[i] = a; row[j] = b; rows.push(row); }
      }
    }
    for (let i = 0; i < Math.max(1, Math.trunc(center)); i++) rows.push(new Array(k).fill(0));
    return build(factors, rows, 'box-behnken', `${rows.length} deney`, { randomize, seed });
  }

  /** Latin hiperküp: her etken n dilime bölünür, her dilim bir kez kullanılır. */
  function latinHypercube(factors, n = 10, { seed = 1, center = false } = {}) {
    const k = factors.length;
    const N = Math.max(2, Math.trunc(n));
    if (!k) throw new Error('En az bir etken gerekir');
    const rand = rng(seed);
    const rows = Array.from({ length: N }, () => new Array(k).fill(0));
    for (let c = 0; c < k; c++) {
      const order = Array.from({ length: N }, (_, i) => i);
      for (let i = N - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      for (let r = 0; r < N; r++) {
        const u = center ? 0.5 : rand();
        rows[r][c] = 2 * ((order[r] + u) / N) - 1;
      }
    }
    return build(factors, rows, 'latin-hiperkup', `${N} nokta`, {});
  }

  /* ---------------- Doğrusal model ---------------- */

  /** Terim listesi: sabit, ana etkiler, ikili etkileşimler ve (istenirse) kare terimleri. */
  function terms(factors, { interactions = true, quadratic = false } = {}) {
    const out = [{ label: 'sabit', cols: [] }];
    factors.forEach((f, i) => out.push({ label: f.name, cols: [i] }));
    if (interactions) for (let i = 0; i < factors.length; i++) for (let j = i + 1; j < factors.length; j++) out.push({ label: `${factors[i].name}·${factors[j].name}`, cols: [i, j] });
    if (quadratic) factors.forEach((f, i) => { if (!isCat(f)) out.push({ label: `${f.name}²`, cols: [i, i] }); });
    return out;
  }

  const designMatrix = (coded, ts) => coded.map((row) => ts.map((t) => t.cols.reduce((p, c) => p * num(row[c]), 1)));

  /** En küçük kareler (normal denklemler, kısmi pivotlu eleme). */
  function regress(X, y) {
    const n = X.length;
    const p = X[0] ? X[0].length : 0;
    if (!n || !p || y.length !== n) throw new Error('Veri boyutları uyuşmuyor');
    const A = Array.from({ length: p }, () => new Array(p).fill(0));
    const b = new Array(p).fill(0);
    for (let i = 0; i < n; i++) {
      for (let r = 0; r < p; r++) {
        b[r] += X[i][r] * y[i];
        for (let c = 0; c < p; c++) A[r][c] += X[i][r] * X[i][c];
      }
    }
    const inv = invert(A);
    if (!inv) throw new Error('Model çözülemedi: sütunlar bağımlı (tasarım bu terimleri ayıramıyor)');
    const beta = inv.map((row) => row.reduce((s, v, j) => s + v * b[j], 0));
    const pred = X.map((row) => row.reduce((s, v, j) => s + v * beta[j], 0));
    const res = y.map((v, i) => v - pred[i]);
    const mean = y.reduce((s, v) => s + v, 0) / n;
    const sst = y.reduce((s, v) => s + (v - mean) ** 2, 0);
    const sse = res.reduce((s, v) => s + v * v, 0);
    const df = n - p;                                   // doymuş tasarımda 0: hata kestirilemez
    const s2 = df > 0 ? sse / df : 0;
    const se = inv.map((row, i) => Math.sqrt(Math.max(0, row[i] * s2)));
    return {
      beta, r2: sst > 0 ? 1 - sse / sst : null, adj: sst > 0 && df > 0 ? 1 - (sse / df) / (sst / (n - 1)) : null,
      se, t: beta.map((v, i) => (se[i] > 0 ? v / se[i] : null)), residuals: res, sse, sst, df, n, p, inv,
      predict: (row) => row.reduce((s, v, j) => s + v * beta[j], 0),
    };
  }

  /** Kare matrisin tersi (Gauss–Jordan). Tekil matriste null. */
  function invert(A) {
    const n = A.length;
    const M = A.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
    for (let c = 0; c < n; c++) {
      let piv = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      if (Math.abs(M[piv][c]) < 1e-12) return null;
      [M[c], M[piv]] = [M[piv], M[c]];
      const d = M[c][c];
      for (let j = 0; j < 2 * n; j++) M[c][j] /= d;
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c];
        if (!f) continue;
        for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j];
      }
    }
    return M.map((row) => row.slice(n));
  }

  /* --- F dağılımı kuyruğu (düzenlenmiş eksik beta) --- */
  function betacf(a, b, x) {
    const EPS = 3e-14;
    const qab = a + b; const qap = a + 1; const qam = a - 1;
    let c = 1; let d = 1 - (qab * x) / qap;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= 200; m++) {
      const m2 = 2 * m;
      let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30;
      c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30;
      d = 1 / d; h *= d * c;
      aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30;
      c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < EPS) break;
    }
    return h;
  }
  const gammaln = (x) => {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x; let t = x + 5.5;
    t -= (x + 0.5) * Math.log(t);
    let s = 1.000000000190015;
    for (let j = 0; j < 6; j++) s += c[j] / ++y;
    return -t + Math.log((2.5066282746310005 * s) / x);
  };
  function betai(a, b, x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(gammaln(a + b) - gammaln(a) - gammaln(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
  }
  /** F dağılımının sağ kuyruğu: P(F > f). */
  const fTail = (f, d1, d2) => (f > 0 && d1 > 0 && d2 > 0 ? betai(d2 / 2, d1 / 2, d2 / (d2 + d1 * f)) : 1);

  /** Varyans çözümlemesi: her terim için kareler toplamı, F ve p. */
  function anova(coded, y, ts) {
    const X = designMatrix(coded, ts);
    const full0 = regress(X, y);
    const rows = [];
    for (let t = 1; t < ts.length; t++) {
      const keep = ts.filter((_, i) => i !== t);
      let sse2 = null;
      try { sse2 = regress(designMatrix(coded, keep), y).sse; } catch { sse2 = null; }
      const ss = sse2 == null ? null : Math.max(0, sse2 - full0.sse);
      const ms = full0.df > 0 ? full0.sse / full0.df : 0;
      // Hata serbestlik derecesi yoksa ya da artık sıfırsa F anlamlı değildir
      const F = ss == null || full0.df <= 0 ? null : ms > 1e-12 * Math.max(1, full0.sst) ? ss / ms : null;
      rows.push({ label: ts[t].label, ss, df: 1, ms: ss, F, p: F != null ? fTail(F, 1, full0.df) : null, beta: full0.beta[t], effect: 2 * full0.beta[t] });
    }
    const ssModel = full0.sst - full0.sse;
    const dfModel = ts.length - 1;
    const Fm = dfModel > 0 && full0.df > 0 && full0.sse > 1e-12 * Math.max(1, full0.sst) ? (ssModel / dfModel) / (full0.sse / full0.df) : null;
    return {
      rows, fit: full0, model: { ss: ssModel, df: dfModel, F: Fm, p: Fm != null ? fTail(Fm, dfModel, full0.df) : null },
      error: { ss: full0.sse, df: full0.df, ms: full0.df > 0 ? full0.sse / full0.df : null }, total: { ss: full0.sst, df: full0.n - 1 },
      saturated: full0.df <= 0,
      r2: full0.r2, adj: full0.adj,
    };
  }

  /** Ana etkiler ve etkileşimler, büyüklüğe göre sıralı (Pareto). */
  function effects(coded, y, opts = {}) {
    const factors = opts.factors || coded[0].map((_, i) => ({ name: `F${i + 1}` }));
    const ts = terms(factors, { interactions: opts.interactions !== false, quadratic: !!opts.quadratic });
    const a = anova(coded, y, ts);
    const sorted = [...a.rows].sort((x, z) => Math.abs(z.effect) - Math.abs(x.effect));
    return { terms: ts, anova: a, pareto: sorted };
  }

  /** Yanıt yüzeyi ızgarası: i ve j etkenleri değişir, ötekiler sabit (kodlanmış). */
  function surface(fit, ts, i, j, { n = 25, fixed = null } = {}) {
    const k = Math.max(...ts.flatMap((t) => t.cols), 0) + 1;
    const base = fixed ? fixed.slice() : new Array(k).fill(0);
    const axis = Array.from({ length: n }, (_, t) => -1 + (2 * t) / (n - 1));
    const z = axis.map((yv) => axis.map((xv) => {
      const row = base.slice();
      row[i] = xv; row[j] = yv;
      return fit.predict(ts.map((t) => t.cols.reduce((p, c) => p * row[c], 1)));
    }));
    return { x: axis, y: axis, z };
  }

  /** Kutu içinde en iyi kestirim (kaba ızgara + yerel arama). */
  function optimum(fit, ts, factors, { maximize = true, grid = 11 } = {}) {
    const k = factors.length;
    const sign = maximize ? 1 : -1;
    const value = (row) => sign * fit.predict(ts.map((t) => t.cols.reduce((p, c) => p * row[c], 1)));
    let best = new Array(k).fill(0);
    let bestV = value(best);
    const steps = Array.from({ length: grid }, (_, i) => -1 + (2 * i) / (grid - 1));
    const walk = (row, d) => {
      if (d === k) { const v = value(row); if (v > bestV) { bestV = v; best = row.slice(); } return; }
      for (const s of steps) { row[d] = s; walk(row, d + 1); }
    };
    if (k <= 4) walk(new Array(k).fill(0), 0);
    for (let it = 0; it < 60; it++) {                      // yerel iyileştirme
      let moved = false;
      for (let d = 0; d < k; d++) {
        for (const h of [0.25, 0.05, 0.01]) {
          for (const s of [1, -1]) {
            const row = best.slice();
            row[d] = Math.max(-1, Math.min(1, row[d] + s * h));
            const v = value(row);
            if (v > bestV + 1e-12) { bestV = v; best = row; moved = true; }
          }
        }
      }
      if (!moved) break;
    }
    const at = {};
    factors.forEach((f, i) => { at[f.name] = decode(f, best[i]); });
    return { coded: best, at, value: sign * bestV };
  }

  /* ---------------- Gauss süreci ve Bayesçi öneri ---------------- */

  const sqdist = (a, b) => a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0);
  const KERNELS = {
    rbf: (r2, l) => Math.exp(-r2 / (2 * l * l)),
    matern: (r2, l) => { const r = (Math.sqrt(5 * r2) / l); return (1 + r + (r * r) / 3) * Math.exp(-r); },
  };

  /** Cholesky ayrışması (A = L·Lᵀ). Pozitif tanımlı değilse null. */
  function chol(A) {
    const n = A.length;
    const L = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= i; j++) {
        let s = A[i][j];
        for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
        if (i === j) { if (s <= 0) return null; L[i][i] = Math.sqrt(s); } else L[i][j] = s / L[j][j];
      }
    }
    return L;
  }
  const cholSolve = (L, b) => {
    const n = L.length;
    const z = new Array(n).fill(0);
    for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i][k] * z[k]; z[i] = s / L[i][i]; }
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) { let s = z[i]; for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k]; x[i] = s / L[i][i]; }
    return x;
  };

  /** Gauss süreci (sabit ortalama = y ortalaması). */
  function gp(X, y, { kernel = 'matern', lengthScale = 0.5, noise = 1e-3, amplitude = null } = {}) {
    const n = X.length;
    if (!n || y.length !== n) throw new Error('Gauss süreci için veri yok');
    const kf = KERNELS[kernel] || KERNELS.matern;
    const mean = y.reduce((s, v) => s + v, 0) / n;
    const dy = y.map((v) => v - mean);
    const amp = amplitude != null ? amplitude : Math.max(1e-12, dy.reduce((s, v) => s + v * v, 0) / Math.max(1, n - 1));
    const K = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => amp * kf(sqdist(X[i], X[j]), lengthScale) + (i === j ? noise * amp + 1e-10 : 0)));
    const L = chol(K);
    if (!L) throw new Error('Gauss süreci çözülemedi; gürültüyü artırın');
    const alpha = cholSolve(L, dy);
    let logdet = 0;
    for (let i = 0; i < n; i++) logdet += 2 * Math.log(L[i][i]);
    const logml = -0.5 * dy.reduce((s, v, i) => s + v * alpha[i], 0) - 0.5 * logdet - (n / 2) * Math.log(2 * Math.PI);
    return {
      mean, amp, lengthScale, noise, kernel, logml,
      predict(Xs) {
        const out = Xs.map((x) => {
          const ks = X.map((xi) => amp * kf(sqdist(x, xi), lengthScale));
          const m = mean + ks.reduce((s, v, i) => s + v * alpha[i], 0);
          const v = cholSolve(L, ks);
          const varr = Math.max(1e-12, amp * kf(0, lengthScale) - ks.reduce((s, w, i) => s + w * v[i], 0));
          return { mean: m, sd: Math.sqrt(varr) };
        });
        return { mean: out.map((o) => o.mean), sd: out.map((o) => o.sd) };
      },
    };
  }

  /** Uzunluk ölçeği ve gürültü için en büyük olabilirlik taraması. */
  function fitGP(X, y, { kernel = 'matern', scales = null, noises = [1e-4, 1e-3, 1e-2, 5e-2] } = {}) {
    const ls = scales || [0.1, 0.2, 0.35, 0.5, 0.75, 1, 1.5, 2.5];
    let best = null;
    for (const l of ls) {
      for (const nz of noises) {
        try {
          const m = gp(X, y, { kernel, lengthScale: l, noise: nz });
          if (!best || m.logml > best.logml) best = m;
        } catch { /* bu ayarda çözülemedi */ }
      }
    }
    if (!best) throw new Error('Gauss süreci uydurulamadı');
    return best;
  }

  const PHI = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
  const phi = (z) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
  function erf(x) {                                       // Abramowitz–Stegun 7.1.26
    const s = x < 0 ? -1 : 1;
    const a = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * a);
    const p = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
    return s * (1 - p * Math.exp(-a * a));
  }
  /** Beklenen iyileşme (en büyütme için). */
  function ei(mean, sd, best, xi = 0.01) {
    if (!(sd > 1e-12)) return 0;
    const z = (mean - best - xi) / sd;
    return (mean - best - xi) * PHI(z) + sd * phi(z);
  }
  const ucb = (mean, sd, kappa = 2) => mean + kappa * sd;

  /**
   * Sıradaki deneyleri önerir. space: etken listesi; data: { runs: [{etken: değer}], y: [] }.
   * kind: 'ei' (beklenen iyileşme) ya da 'ucb'. Toplu öneride "sabit yalan" kullanılır.
   */
  function suggest(space, data, { n = 1, kind = 'ei', xi = 0.01, kappa = 2, maximize = true, seed = 1, candidates = 4000 } = {}) {
    const rows = (data.runs || []).map((r) => space.map((f) => encode(f, r[f.name])));
    const ys = (data.y || []).map((v) => (maximize ? num(v) : -num(v)));
    if (rows.length !== ys.length || !rows.length) throw new Error('Önce ölçülmüş deney sonuçları gerekir');
    if (rows.length < 3) throw new Error('En az üç sonuç gerekir');
    const model = fitGP(rows, ys);
    const rand = rng(seed);
    const cats = space.map((f) => (isCat(f) ? levelsOf(f).map((_, i, a) => (a.length > 1 ? (2 * i) / (a.length - 1) - 1 : 0)) : null));
    const draw = () => space.map((f, i) => (cats[i] ? cats[i][Math.floor(rand() * cats[i].length)] : rand() * 2 - 1));
    const out = [];
    const X = rows.slice();
    const Y = ys.slice();
    for (let s = 0; s < Math.max(1, Math.trunc(n)); s++) {
      const m = s === 0 ? model : fitGP(X, Y, { kernel: model.kernel });
      const best = Math.max(...Y);
      const pool = Array.from({ length: Math.max(200, Math.trunc(candidates)) }, draw);
      const pr = m.predict(pool);
      let bi = 0; let bv = -Infinity;
      for (let i = 0; i < pool.length; i++) {
        const v = kind === 'ucb' ? ucb(pr.mean[i], pr.sd[i], kappa) : ei(pr.mean[i], pr.sd[i], best, xi);
        if (v > bv) { bv = v; bi = i; }
      }
      const x = pool[bi];
      const at = {};
      space.forEach((f, i) => { at[f.name] = decode(f, x[i]); });
      out.push({ coded: x, at, score: bv, mean: maximize ? pr.mean[bi] : -pr.mean[bi], sd: pr.sd[bi] });
      X.push(x);
      Y.push(pr.mean[bi]);                                 // sabit yalan: öneriyi kestirimle doldur
    }
    return { model, suggestions: out };
  }

  /** Tasarımı tablo satırlarına çevirir (başlık + satırlar). */
  function toTable(design, { response = 'Yanıt' } = {}) {
    const head = ['#', ...design.factors.map((f) => f.name), response];
    const rows = design.runs.map((r) => [r['#'], ...design.factors.map((f) => r[f.name]), '']);
    return { head, rows };
  }

  const api = {
    rng, decode, encode, isCat, levelsOf, build,
    full, fractional, plackettBurman, centralComposite, boxBehnken, latinHypercube, GENERATORS, PB,
    terms, designMatrix, regress, invert, anova, effects, surface, optimum, fTail, betai,
    gp, fitGP, chol, cholSolve, ei, ucb, PHI, erf, suggest, toTable,
  };
  M3D.DoE = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
