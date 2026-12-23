/*
 * NMR spin sistemi ve EPR benzetimi (saf hesap; arayüz js/calc-magnetic.js).
 *
 * NMR
 *   Hamiltonyen (dönen çerçeve, Hz): H = Σ νᵢ I_z,i + Σ J_ij Iᵢ·Iⱼ (aynı tür çekirdekler, tam kuantum);
 *   farklı tür çekirdek (ör. ¹⁹F, ³¹P) zayıf eşleşme kabul edilir (J I_z S_z): alt sistem her S durumunda
 *   ayrıca çözülür. Eşdeğer grup (ör. CH₃) toplam spinine ayrılır (bileşik parçacık), böylece 3 spinlik
 *   grup I = 3/2 (bir kez) ve I = 1/2 (iki kez) olarak girer; sonuç aynıdır, matris küçülür.
 *   Birbirine bağlı küme en çok 10 spin (ya da eşdeğer boyut) ise tam çözülür, daha büyükse birinci derece.
 *   Şiddet: |⟨a|I₋|b⟩|²; toplam, çekirdek sayısına eşit.
 * EPR
 *   Çözelti: g_iso ve A_iso ile (ikinci derece düzeltmeli) hiperince yapı; donmuş çözelti/toz: g ve A
 *   tensörleriyle yönelim ortalaması (birinci derece, A_eff(n) = |A·g·n| / g_eff).
 *   B = hν / (g μB) − Σ m A / (g μB).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  // γ/2π (MHz/T); işaretli (NMR duyarlılığı ve J işareti için)
  const GAMMA = {
    H: 42.577478518, Li: 16.548, B: 13.663, C: 10.7084, N: -4.316, O: -5.772, F: 40.078, Na: 11.262, Al: 11.103, Si: -8.465,
    P: 17.235, S: 3.27, Cl: 4.176, Se: 8.157, Br: 10.704, Sn: -15.966, I: 8.578, Pt: 9.2922,
  };
  const MASS = { H: 1, Li: 7, B: 11, C: 13, N: 15, O: 17, F: 19, Na: 23, Al: 27, Si: 29, P: 31, S: 33, Cl: 35, Se: 77, Br: 79, Sn: 119, I: 127, Pt: 195 };
  const HALF = new Set(['H', 'C', 'N', 'F', 'Si', 'P', 'Se', 'Sn', 'Pt']);
  /** Spin ½ izotopunun doğal bolluğu düşük elementler: yarılmaları yalnız zayıf uydu çizgilerdir, çizilmez. */
  const RARE = new Set(['C', 'N', 'Si', 'Se', 'Sn', 'Pt']);
  const COV_R = { H: 0.31, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02, Se: 1.2, Br: 1.2, I: 1.39 };
  const PLANCK = 6.62607015e-34;
  const MU_B = 9.2740100783e-24;
  const G_E = 2.00231930436256;
  const MT_PER_GHZ = (PLANCK * 1e12) / MU_B; // B (mT) = 71,447… · ν(GHz) / g
  const MT_PER_MHZ = MT_PER_GHZ / 1000;
  const MAX_SPINS = 10;
  const MAX_BLOCK = 300;

  /* ---------- Simetrik özdeğer çözücü (Householder + örtük QL) ---------- */
  /** a: n×n satır öncelikli Float64Array (bozulur). Dönüş: {w, v}; v'nin sütunları özvektör. */
  function eigSym(a, n) {
    const z = a;
    const d = new Float64Array(n);
    const e = new Float64Array(n);
    for (let i = n - 1; i > 0; i--) {
      const l = i - 1;
      let h = 0;
      if (l > 0) {
        let scale = 0;
        for (let k = 0; k <= l; k++) scale += Math.abs(z[i * n + k]);
        if (scale === 0) e[i] = z[i * n + l];
        else {
          for (let k = 0; k <= l; k++) { z[i * n + k] /= scale; h += z[i * n + k] ** 2; }
          let f = z[i * n + l];
          let g = f >= 0 ? -Math.sqrt(h) : Math.sqrt(h);
          e[i] = scale * g;
          h -= f * g;
          z[i * n + l] = f - g;
          f = 0;
          for (let j = 0; j <= l; j++) {
            z[j * n + i] = z[i * n + j] / h;
            g = 0;
            for (let k = 0; k <= j; k++) g += z[j * n + k] * z[i * n + k];
            for (let k = j + 1; k <= l; k++) g += z[k * n + j] * z[i * n + k];
            e[j] = g / h;
            f += e[j] * z[i * n + j];
          }
          const hh = f / (h + h);
          for (let j = 0; j <= l; j++) {
            f = z[i * n + j];
            g = e[j] - hh * f;
            e[j] = g;
            for (let k = 0; k <= j; k++) z[j * n + k] -= f * e[k] + g * z[i * n + k];
          }
        }
      } else e[i] = z[i * n + l];
      d[i] = h;
    }
    d[0] = 0;
    e[0] = 0;
    for (let i = 0; i < n; i++) {
      if (d[i]) {
        for (let j = 0; j < i; j++) {
          let g = 0;
          for (let k = 0; k < i; k++) g += z[i * n + k] * z[k * n + j];
          for (let k = 0; k < i; k++) z[k * n + j] -= g * z[k * n + i];
        }
      }
      d[i] = z[i * n + i];
      z[i * n + i] = 1;
      for (let j = 0; j < i; j++) { z[j * n + i] = 0; z[i * n + j] = 0; }
    }
    for (let i = 1; i < n; i++) e[i - 1] = e[i];
    e[n - 1] = 0;
    for (let l = 0; l < n; l++) {
      for (let iter = 0; ; iter++) {
        let m = l;
        for (; m < n - 1; m++) {
          const dd = Math.abs(d[m]) + Math.abs(d[m + 1]);
          if (Math.abs(e[m]) <= 1e-15 * dd || e[m] === 0) break;
        }
        if (m === l) break;
        if (iter > 60) break;
        let g = (d[l + 1] - d[l]) / (2 * e[l]);
        let r = Math.hypot(g, 1);
        g = d[m] - d[l] + e[l] / (g + (g >= 0 ? r : -r));
        let s = 1;
        let c = 1;
        let p = 0;
        let i = m - 1;
        for (; i >= l; i--) {
          let f = s * e[i];
          const b = c * e[i];
          r = Math.hypot(f, g);
          e[i + 1] = r;
          if (r === 0) { d[i + 1] -= p; e[m] = 0; break; }
          s = f / r;
          c = g / r;
          g = d[i + 1] - p;
          r = (d[i] - g) * s + 2 * c * b;
          p = s * r;
          d[i + 1] = g + p;
          g = c * r - b;
          for (let k = 0; k < n; k++) {
            f = z[k * n + i + 1];
            z[k * n + i + 1] = s * z[k * n + i] + c * f;
            z[k * n + i] = c * z[k * n + i] - s * f;
          }
        }
        if (r === 0 && i >= l) continue;
        d[l] -= p;
        e[l] = g;
        e[m] = 0;
      }
    }
    return { w: d, v: z };
  }

  /* ---------- Molekül çizgesi ---------- */
  function bondsOf(symbols, xyz) {
    const n = symbols.length;
    const nb = Array.from({ length: n }, () => []);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const r = Math.hypot(xyz[i][0] - xyz[j][0], xyz[i][1] - xyz[j][1], xyz[i][2] - xyz[j][2]);
        if (r < 1.25 * ((COV_R[symbols[i]] || 1.3) + (COV_R[symbols[j]] || 1.3))) { nb[i].push(j); nb[j].push(i); }
      }
    }
    return nb;
  }
  /** Topolojik eşdeğerlik sınıfları (komşuluk inceltmesi): aynı sınıf = aynı kimyasal çevre. */
  function topoClasses(symbols, nb) {
    let c = symbols.map((s, i) => `${s}${nb[i].length}`);
    const index = (keys) => { const u = [...new Set(keys)].sort(); return keys.map((k) => u.indexOf(k)); };
    let id = index(c);
    for (let it = 0; it < symbols.length; it++) {
      c = id.map((v, i) => `${String(v).padStart(4, '0')}|${nb[i].map((j) => id[j]).sort((a, b) => a - b).join(',')}`);
      const next = index(c);
      if (new Set(next).size === new Set(id).size) return next;
      id = next;
    }
    return id;
  }
  function inRing(nb, a) {
    // a'nın bir komşusundan başka bir komşusuna a'dan geçmeden ulaşılabiliyorsa halkadadır
    for (const s of nb[a]) {
      const seen = new Set([a, s]);
      const q = [s];
      while (q.length) {
        const u = q.pop();
        for (const v of nb[u]) {
          if (v === a) { if (u !== s) return true; continue; }
          if (!seen.has(v)) { seen.add(v); q.push(v); }
        }
      }
    }
    return false;
  }
  /** Aynı ağır atoma bağlı, dönmeyle eşdeğerleşen hidrojenler (XH₃; mode 'chain' ise halka dışı XH₂ de). */
  function rotorGroups(symbols, nb, mode) {
    const out = [];
    if (mode === 'none') return out;
    symbols.forEach((s, a) => {
      if (s === 'H') return;
      for (const el of ['H', 'F']) {
        const h = nb[a].filter((j) => symbols[j] === el && nb[j].length === 1);
        if (h.length === 3 && nb[a].length === 4) out.push(h);
        else if (el === 'H' && mode === 'chain' && h.length === 2 && nb[a].length === 4 && !inRing(nb, a)) out.push(h);
      }
    });
    return out;
  }
  /** N, O, S'ye bağlı (değişebilen) hidrojen mi? */
  const isExchangeable = (symbols, nb, i) => symbols[i] === 'H' && nb[i].some((j) => ['O', 'N', 'S'].includes(symbols[j]));

  /**
   * Hesap sonucundan spin sistemi. data: {symbols, xyz, shifts: Map|obj atom→ppm, couplings: [{i,j,J_Hz}]}.
   * opts: nucleus ('H'), average ('rotor' | 'chain' | 'none'), exchange ('decoupled' | 'normal' | 'hidden'), decouple: ['H'…],
   * enriched (true: ¹³C, ¹⁵N… %100 sayılır; varsayılan doğal bolluk)
   * Dönüş: {groups: [{el, atoms, ppm, observed, exchange}], J: grup×grup (Hz)}
   */
  function spinSystem(data, opts = {}) {
    const nuc = opts.nucleus || 'H';
    const avg = opts.average || 'rotor';
    const exch = opts.exchange || 'decoupled';
    const dec = new Set(opts.decouple || (nuc === 'H' ? [] : ['H']));
    // Doğal bolluk: ¹³C, ¹⁵N, ²⁹Si… başka çekirdekleri de birbirini de görünür biçimde yarmaz
    const rare = opts.enriched ? new Set() : RARE;
    const { symbols, xyz } = data;
    const nb = data.neighbours || bondsOf(symbols, xyz);
    const cls = topoClasses(symbols, nb);
    const shift = {};
    for (const [k, v] of data.shifts instanceof Map ? data.shifts : Object.entries(data.shifts || {})) if (Number.isFinite(v)) shift[Number(k)] = v;
    const rot = rotorGroups(symbols, nb, avg);
    const rotOf = new Map();
    rot.forEach((g) => g.forEach((a) => rotOf.set(a, g)));
    // Kimyasal kayma ortalaması: aynı topolojik sınıf ('none' ise yalnız kendi değeri)
    const ppmOf = (a) => {
      if (avg === 'none') return shift[a];
      const same = symbols.map((_, i) => i).filter((i) => cls[i] === cls[a] && shift[i] != null);
      return same.reduce((s, i) => s + shift[i], 0) / same.length;
    };
    const couplable = new Set((data.couplings || []).flatMap((c) => [c.i, c.j]));
    const groups = [];
    const done = new Set();
    symbols.forEach((el, a) => {
      if (done.has(a)) return;
      const observed = el === nuc;
      if (!observed && !(HALF.has(el) && couplable.has(a) && !dec.has(el) && !rare.has(el))) return;
      if (observed && shift[a] == null) return;
      const ex = isExchangeable(symbols, nb, a);
      if (ex && exch === 'hidden') return;
      const atoms = rotOf.get(a) || [a];
      atoms.forEach((x) => done.add(x));
      groups.push({ el, atoms, ppm: observed ? ppmOf(a) : null, observed, exchange: ex, cls: cls[a] });
    });
    const n = groups.length;
    const J = Array.from({ length: n }, () => new Float64Array(n));
    const at = new Map();
    groups.forEach((g, k) => g.atoms.forEach((a) => at.set(a, k)));
    const cnt = Array.from({ length: n }, () => new Uint16Array(n));
    for (const c of data.couplings || []) {
      const p = at.get(c.i);
      const q = at.get(c.j);
      if (p == null || q == null || p === q || !Number.isFinite(c.J_Hz)) continue;
      if (rare.has(nuc) && groups[p].observed && groups[q].observed) continue;
      if (exch !== 'normal' && (groups[p].exchange || groups[q].exchange)) continue;
      J[p][q] += c.J_Hz; J[q][p] += c.J_Hz; cnt[p][q]++; cnt[q][p]++;
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (cnt[i][j]) J[i][j] /= cnt[i][j];
    return { nucleus: nuc, groups, J };
  }

  /* ---------- Kesin çözüm ---------- */
  const binom = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return Math.round(r); };
  /** n özdeş spin-½ → [{I, mult}] */
  function compose(n) {
    const out = [];
    for (let k = 0; 2 * k <= n; k++) out.push({ I: n / 2 - k, mult: binom(n, k) - binom(n, k - 1) });
    return out;
  }
  function product(lists) { return lists.reduce((acc, l) => acc.flatMap((a) => l.map((x) => [...a, x])), [[]]); }

  /** Bileşik spinlerin tam spektrumu. spins: [{I, nu}], J: dizi. add(ν, şiddet) çağrılır. */
  function solveExact(spins, J, scale, add) {
    const k = spins.length;
    const dims = spins.map((s) => Math.round(2 * s.I + 1));
    const total = dims.reduce((a, b) => a * b, 1);
    const Mmax = spins.reduce((a, s) => a + s.I, 0);
    const blocks = Array.from({ length: Math.round(2 * Mmax) + 1 }, () => []);
    const pos = new Int32Array(total);
    const m = new Float64Array(total * k);
    const stride = new Array(k);
    let st = 1;
    for (let i = k - 1; i >= 0; i--) { stride[i] = st; st *= dims[i]; }
    for (let s = 0; s < total; s++) {
      let M = 0;
      for (let i = 0; i < k; i++) { const d = Math.floor(s / stride[i]) % dims[i]; m[s * k + i] = spins[i].I - d; M += spins[i].I - d; }
      const b = blocks[Math.round(Mmax - M)];
      pos[s] = b.length;
      b.push(s);
    }
    const lower = (I, mm) => Math.sqrt(Math.max(0, I * (I + 1) - mm * (mm - 1))); // ⟨m−1|I₋|m⟩
    const eig = blocks.map((b) => {
      const n = b.length;
      const a = new Float64Array(n * n);
      for (let r = 0; r < n; r++) {
        const s = b[r];
        let e = 0;
        for (let i = 0; i < k; i++) {
          const mi = m[s * k + i];
          e += spins[i].nu * mi;
          for (let j = i + 1; j < k; j++) {
            const Jij = J[i][j];
            if (!Jij) continue;
            const mj = m[s * k + j];
            e += Jij * mi * mj;
            // I₋(i) I₊(j)
            if (mi > -spins[i].I && mj < spins[j].I) {
              const t = s + stride[i] - stride[j];
              const v = 0.5 * Jij * lower(spins[i].I, mi) * lower(spins[j].I, mj + 1);
              a[r * n + pos[t]] = v;
              a[pos[t] * n + r] = v;
            }
          }
        }
        a[r * n + r] = e;
      }
      return { n, ...eigSym(a, n) };
    });
    for (let q = 0; q + 1 < blocks.length; q++) {
      const up = blocks[q];
      const A = eig[q];
      const B = eig[q + 1];
      // T = I₋ · V_üst (alt blok × üst özvektör), sonra V_altᵀ · T
      const T = new Float64Array(B.n * A.n);
      for (let r = 0; r < A.n; r++) {
        const s = up[r];
        for (let i = 0; i < k; i++) {
          const mi = m[s * k + i];
          if (mi <= -spins[i].I) continue;
          const c = lower(spins[i].I, mi);
          const t = pos[s + stride[i]];
          for (let x = 0; x < A.n; x++) T[t * A.n + x] += c * A.v[r * A.n + x];
        }
      }
      for (let y = 0; y < B.n; y++) {
        const row = new Float64Array(A.n);
        for (let t = 0; t < B.n; t++) {
          const c = B.v[t * B.n + y];
          if (Math.abs(c) < 1e-12) continue;
          for (let x = 0; x < A.n; x++) row[x] += c * T[t * A.n + x];
        }
        for (let x = 0; x < A.n; x++) { const p = row[x] * row[x]; if (p > 1e-9) add(A.w[x] - B.w[y], p * scale); }
      }
    }
  }

  /** Birinci derece: her grup komşularının 2nI+1 yarılmasıyla ayrılır. */
  function firstOrderLines(sys, idx, nu, add) {
    for (const g of idx) {
      let lines = [[nu[g], sys.groups[g].atoms.length]];
      for (let h = 0; h < sys.groups.length; h++) {
        const Jgh = sys.J[g][h];
        if (h === g || Math.abs(Jgh) < 0.05) continue;
        const n = sys.groups[h].atoms.length;
        const next = [];
        for (const [f, w] of lines) for (let k = 0; k <= n; k++) next.push([f + Jgh * (n / 2 - k), (w * binom(n, k)) / 2 ** n]);
        lines = merge(next, 0.02);
        if (lines.length > 2048) lines = merge(lines, 0.2);
      }
      for (const [f, w] of lines) add(f, w, g);
    }
  }
  function merge(list, tol) {
    list.sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const [f, w] of list) {
      const l = out[out.length - 1];
      if (l && f - l[0] < tol) { l[0] = (l[0] * l[1] + f * w) / (l[1] + w); l[1] += w; } else out.push([f, w]);
    }
    return out;
  }

  /** Eşleşmeyle bağlı kümeler (|J| > eşik); yalnız gözlenen çekirdek grupları arasında. */
  function clusters(sys, thr = 0.1) {
    const obs = sys.groups.map((_, i) => i).filter((i) => sys.groups[i].observed);
    const seen = new Set();
    const out = [];
    for (const a of obs) {
      if (seen.has(a)) continue;
      const c = [a];
      seen.add(a);
      for (let q = 0; q < c.length; q++) for (const b of obs) if (!seen.has(b) && Math.abs(sys.J[c[q]][b]) > thr) { seen.add(b); c.push(b); }
      out.push(c);
    }
    return out;
  }

  /**
   * Spektrum çizgileri. opts: mhz (¹H frekansı, MHz), mode ('auto' | 'first'), thr (Hz).
   * Dönüş: {lines: [{ppm, hz, int, group|null, cluster}], sf (gözlenen çekirdek MHz), clusters: [{groups, spins, exact}]}
   */
  function lines(sys, opts = {}) {
    const mhz = Number(opts.mhz) > 0 ? Number(opts.mhz) : 400;
    const sf = Math.abs((mhz * (GAMMA[sys.nucleus] || GAMMA.H)) / GAMMA.H);
    const out = [];
    const info = [];
    clusters(sys, opts.thr).forEach((c, ci) => {
      const spinsN = c.reduce((s, g) => s + sys.groups[g].atoms.length, 0);
      const mid = c.reduce((s, g) => s + sys.groups[g].ppm, 0) / c.length;
      const nu = {};
      c.forEach((g) => { nu[g] = (sys.groups[g].ppm - mid) * sf; });
      const top = c.reduce((d, g) => d * (sys.groups[g].atoms.length + 1), 1);
      const exact = opts.mode !== 'first' && c.length > 1 && (spinsN <= MAX_SPINS || top <= 2 ** MAX_SPINS) && blockSize(c.map((g) => sys.groups[g].atoms.length)) <= MAX_BLOCK;
      const acc = [];
      if (!exact) {
        firstOrderLines(sys, c, nu, (f, w, g) => acc.push([f, w, g]));
        for (const [f, w, g] of acc) out.push({ ppm: mid + f / sf, hz: mid * sf + f, int: w, group: g, cluster: ci });
      } else {
        // Farklı tür çekirdeklerin durumları: her biri kaymaları J·m kadar öteler
        const het = sys.groups.map((_, i) => i).filter((h) => !sys.groups[h].observed && c.some((g) => Math.abs(sys.J[g][h]) > 0.05));
        const states = product(het.map((h) => { const n = sys.groups[h].atoms.length; return Array.from({ length: n + 1 }, (_, k) => ({ h, m: n / 2 - k, w: binom(n, k) / 2 ** n })); }));
        const combos = product(c.map((g) => compose(sys.groups[g].atoms.length)));
        const norm = 1 / 2 ** (spinsN - 1);
        const Jc = c.map((a) => c.map((b) => sys.J[a][b]));
        for (const s of states) {
          const off = c.map((g) => nu[g] + s.reduce((x, t) => x + sys.J[g][t.h] * t.m, 0));
          const w = s.reduce((x, t) => x * t.w, 1);
          for (const cb of combos) {
            const mult = cb.reduce((x, t) => x * t.mult, 1);
            const use = cb.map((t, i) => i).filter((i) => cb[i].I > 0);
            if (!use.length) continue;
            solveExact(use.map((i) => ({ I: cb[i].I, nu: off[i] })), use.map((i) => use.map((j) => Jc[i][j])), norm * w * mult, (f, p) => acc.push([f, p]));
          }
        }
        for (const [f, w] of merge(acc, 0.01)) if (w > 1e-5) out.push({ ppm: mid + f / sf, hz: mid * sf + f, int: w, group: nearest(c, nu, f), cluster: ci });
      }
      info.push({ groups: c, spins: spinsN, exact });
    });
    out.sort((a, b) => a.ppm - b.ppm);
    return { lines: out, sf, mhz, clusters: info };
  }
  const nearest = (c, nu, f) => c.reduce((b, g) => (Math.abs(nu[g] - f) < Math.abs(nu[b] - f) ? g : b), c[0]);
  /** Toplam M = 0 (ya da ½) bloğunun boyutu. */
  function blockSize(ns) {
    let p = [1];
    for (const n of ns) { const q = new Array(p.length + n).fill(0); p.forEach((v, i) => { for (let k = 0; k <= n; k++) q[i + k] += v; }); p = q; }
    return Math.max(...p);
  }

  /** Lorentz çizgileriyle eğri. opts: lw (yarı yükseklikte tam genişlik, Hz), xmin, xmax (ppm). */
  function curve(res, opts = {}) {
    const lw = Math.max(0.05, Number(opts.lw) || 1) / res.sf; // ppm
    const xs = res.lines.map((l) => l.ppm);
    const lo0 = xs.length ? Math.min(...xs) : 0;
    const hi0 = xs.length ? Math.max(...xs) : 10;
    const pad = Math.max(0.3, (hi0 - lo0) * 0.05, 20 * lw);
    const lo = opts.xmin != null ? opts.xmin : lo0 - pad;
    const hi = opts.xmax != null ? opts.xmax : hi0 + pad;
    // Izgara: eşit aralıklı taban + her çizginin çevresinde sık noktalar
    const set = [];
    const base = 1200;
    for (let i = 0; i <= base; i++) set.push(lo + ((hi - lo) * i) / base);
    const off = [0, 0.15, 0.3, 0.5, 0.75, 1.1, 1.6, 2.4, 4, 7, 12];
    const centers = merge(res.lines.map((l) => [l.ppm, l.int]), lw * 0.15).map((c) => c[0]).slice(0, 1800);
    for (const c of centers) for (const o of off) { if (c + o * lw <= hi) set.push(c + o * lw); if (o && c - o * lw >= lo) set.push(c - o * lw); }
    set.sort((a, b) => a - b);
    const x = set.filter((v, i) => i === 0 || v - set[i - 1] > lw * 0.02);
    const y = new Float64Array(x.length);
    const g2 = (lw / 2) ** 2;
    const amp = lw / 2 / Math.PI;
    for (const l of res.lines) for (let i = 0; i < x.length; i++) { const d = x[i] - l.ppm; y[i] += (l.int * amp) / (d * d + g2); }
    return { x: Float64Array.from(x), y };
  }

  /* ---------- Sinyal listesi ---------- */
  const MULT = ['s', 'd', 't', 'q', 'quint', 'sext', 'sept'];
  /** Her kimyasal çevre için: δ, çekirdek sayısı, birinci derece çokluk ve J değerleri. */
  function signals(sys, thr = 0.5) {
    const by = new Map();
    sys.groups.forEach((g, i) => {
      if (!g.observed) return;
      const key = `${g.cls}|${g.ppm.toFixed(4)}`;
      if (!by.has(key)) by.set(key, { ppm: g.ppm, groups: [], atoms: [], exchange: g.exchange });
      const s = by.get(key);
      s.groups.push(i);
      s.atoms.push(...g.atoms);
    });
    const out = [];
    for (const s of by.values()) {
      const g = s.groups[0];
      const own = new Set(s.groups);
      // Aynı J'li komşu gruplar birleşir (0,3 Hz içinde)
      const js = [];
      sys.groups.forEach((h, k) => {
        const v = Math.abs(sys.J[g][k]);
        if (k === g || own.has(k) || v < thr) return;
        const f = js.find((x) => Math.abs(x.J - v) < 0.3 && x.el === h.el);
        if (f) { f.J = (f.J * f.n + v * h.atoms.length) / (f.n + h.atoms.length); f.n += h.atoms.length; } else js.push({ J: v, n: h.atoms.length, el: h.el });
      });
      js.sort((a, b) => b.J - a.J);
      const mult = !js.length ? 's' : js.length > 3 || js.some((x) => x.n > 6) ? 'm' : js.map((x) => MULT[x.n]).join('');
      out.push({ ppm: s.ppm, n: s.atoms.length, atoms: s.atoms.slice().sort((a, b) => a - b), mult, J: js, exchange: s.exchange, groups: s.groups });
    }
    return out.sort((a, b) => b.ppm - a.ppm);
  }
  /** Makale biçiminde satır: "¹H NMR (400 MHz) δ 3,65 (q, J = 7,0 Hz, 2H), …" */
  function reportLine(sig, { nucleus = 'H', mhz = 400, solvent = '', fmt = (v, d) => v.toFixed(d) } = {}) {
    const sup = String(MASS[nucleus] || '').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
    const sf = Math.abs((mhz * GAMMA[nucleus]) / GAMMA.H);
    const parts = sig.map((s) => {
      if (nucleus !== 'H') return fmt(s.ppm, 1) + (s.n > 1 ? ` (${s.n}${nucleus})` : '');
      const mult = s.exchange && s.mult === 's' ? 'br s' : s.mult;
      const j = s.J.length && s.mult !== 'm' ? `, J = ${s.J.map((x) => fmt(x.J, 1)).join(', ')} Hz` : '';
      return `${fmt(s.ppm, 2)} (${mult}${j}, ${s.n}H)`;
    });
    return `${sup}${nucleus} NMR (${fmt(sf, 0)} MHz${solvent ? `, ${solvent}` : ''}) δ ${parts.join(', ')}`;
  }

  /* ---------- EPR ---------- */
  /** Eşdeğer çekirdek grupları: A değerleri tolerans içinde ve aynı topolojik sınıftakiler ortalanır. */
  function eprGroups(hfc, cls) {
    const by = new Map();
    for (const h of hfc) {
      const k = `${h.el}|${cls ? cls[h.atom] : h.atom}`;
      if (!by.has(k)) by.set(k, { el: h.el, I: h.I, isotope: h.isotope, atoms: [], sum: 0 });
      const g = by.get(k);
      g.atoms.push(h.atom);
      g.sum += h.iso_MHz;
    }
    return [...by.values()].map((g) => ({ el: g.el, I: g.I, isotope: g.isotope, atoms: g.atoms, A: g.sum / g.atoms.length })).sort((a, b) => Math.abs(b.A) - Math.abs(a.A));
  }
  /** n eşdeğer I spininin M dağılımı: [[M, ağırlık]] (ağırlık toplamı 1). */
  function levels(n, I) {
    let p = new Map([[0, 1]]);
    const d = Math.round(2 * I + 1);
    for (let k = 0; k < n; k++) {
      const q = new Map();
      for (const [M, w] of p) for (let i = 0; i < d; i++) { const x = Math.round(2 * (M + I - i)) / 2; q.set(x, (q.get(x) || 0) + w / d); }
      p = q;
    }
    return [...p];
  }
  /**
   * Çözelti (izotropik) EPR. p: {g, groups: [{A (MHz), I, atoms}], ghz, lw (mT, tepe–tepe), shape, minA (MHz)}
   * Dönüş: {x (mT), y (türev), lines: [{B, int}], center}
   */
  function eprIsotropic(p) {
    const ghz = Number(p.ghz) > 0 ? Number(p.ghz) : 9.5;
    const B0 = (MT_PER_GHZ * ghz) / p.g;
    let list = [[0, 1]];
    for (const g of p.groups || []) {
      const a = (g.A * MT_PER_MHZ) / p.g;
      if (Math.abs(g.A) < (p.minA != null ? p.minA : 0.3)) continue;
      const n = g.atoms.length;
      const next = [];
      for (const [b, w] of list) {
        for (const [M, wm] of levels(n, g.I)) {
          // ikinci derece: −a²/(2B₀)·[K(K+1) − M²]; eşdeğer grupta ortalama K(K+1) = n I(I+1) alınır
          next.push([b - a * M - ((a * a) / (2 * B0)) * (n * g.I * (g.I + 1) - M * M), w * wm]);
        }
      }
      list = merge(next, 1e-4);
      if (list.length > 6000) list = merge(list, 2e-3);
    }
    const ln = list.map(([b, w]) => ({ B: B0 + b, int: w }));
    return { ...eprCurve(ln, p), lines: ln, center: B0 };
  }
  /** Birinci türev eğrisi. lw: tepe–tepe genişlik (mT). */
  function eprCurve(ln, p) {
    const lw = Math.max(0.002, Number(p.lw) || 0.05);
    const lo0 = Math.min(...ln.map((l) => l.B));
    const hi0 = Math.max(...ln.map((l) => l.B));
    const pad = Math.max(8 * lw, (hi0 - lo0) * 0.08);
    const lo = lo0 - pad;
    const hi = hi0 + pad;
    const n = Math.max(1000, Math.min(12000, Math.ceil((hi - lo) / (lw / 8))));
    const h = (hi - lo) / (n - 1);
    const hist = new Float64Array(n);
    for (const l of ln) { const t = (l.B - lo) / h; const i = Math.floor(t); if (i >= 0 && i + 1 < n) { hist[i] += l.int * (1 - (t - i)); hist[i + 1] += l.int * (t - i); } }
    // Çekirdek: Gauss (varsayılan) ya da Lorentz türevi
    const gauss = p.shape !== 'lorentz';
    const w = Math.ceil((lw * (gauss ? 4 : 30)) / h);
    const ker = new Float64Array(2 * w + 1);
    const s = lw / 2;              // Gauss: tepe–tepe = 2σ
    const g = (lw * Math.sqrt(3)) / 2; // Lorentz: yarı genişlik
    for (let i = -w; i <= w; i++) {
      const x = i * h;
      ker[i + w] = gauss ? (-x / (s * s)) * Math.exp((-x * x) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI)) : (-2 * x * g) / Math.PI / (x * x + g * g) ** 2;
    }
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) if (hist[i]) { const v = hist[i]; const a = Math.max(0, i - w); const b = Math.min(n - 1, i + w); for (let j = a; j <= b; j++) y[j] += v * ker[j - i + w]; }
    const x = new Float64Array(n);
    let m = 0;
    for (let i = 0; i < n; i++) { x[i] = lo + i * h; m = Math.max(m, Math.abs(y[i])); }
    if (m) for (let i = 0; i < n; i++) y[i] /= m;
    return { x, y };
  }
  const mv = (A, v) => [0, 1, 2].map((i) => A[i][0] * v[0] + A[i][1] * v[1] + A[i][2] * v[2]);
  const mtv = (A, v) => [0, 1, 2].map((i) => A[0][i] * v[0] + A[1][i] * v[1] + A[2][i] * v[2]);
  /**
   * Toz (donmuş çözelti) EPR. p: {g: 3×3, nuclei: [{A: 3×3 (MHz), I}], ghz, lw, points, maxNuclei}
   * En güçlü maxNuclei çekirdek açıkça, kalanların katkısı çizgi genişliğine (ikinci moment) eklenir.
   */
  function eprPowder(p) {
    const ghz = Number(p.ghz) > 0 ? Number(p.ghz) : 9.5;
    const N = Math.max(200, Math.min(20000, p.points || 3000));
    const norm = (A) => Math.sqrt(A.flat().reduce((s, v) => s + v * v, 0));
    const nuc = (p.nuclei || []).slice().sort((a, b) => norm(b.A) - norm(a.A));
    const strong = nuc.slice(0, p.maxNuclei || 4).filter((x) => norm(x.A) > 1);
    const weak = nuc.filter((x) => !strong.includes(x));
    const combos = product(strong.map((x) => levels(1, x.I)));
    const ln = [];
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let k = 0; k < N; k++) {
      const z = 1 - (k + 0.5) / N; // yarım küre yeter (B → −B simetrisi)
      const r = Math.sqrt(1 - z * z);
      const n = [r * Math.cos(k * ga), r * Math.sin(k * ga), z];
      const gn = mtv(p.g, n);
      const ge = Math.hypot(...gn);
      const u = gn.map((v) => v / ge);
      const B0 = (MT_PER_GHZ * ghz) / ge;
      const a = strong.map((x) => (Math.hypot(...mv(x.A, u)) * MT_PER_MHZ) / ge);
      for (const c of combos) ln.push({ B: B0 - c.reduce((s, [M], i) => s + a[i] * M, 0), int: c.reduce((s, [, w]) => s * w, 1) / N });
    }
    let extra = 0;
    for (const x of weak) extra += ((norm(x.A) ** 2 / 3) * x.I * (x.I + 1)) / 3;
    const lwEff = Math.sqrt((Number(p.lw) || 0.3) ** 2 + (2 * Math.sqrt(extra) * MT_PER_MHZ / G_E) ** 2);
    return { ...eprCurve(ln, { ...p, lw: lwEff }), lwEff, used: strong.length, folded: weak.length };
  }

  M3D.NmrSim = {
    GAMMA, MASS, HALF, RARE, G_E, MT_PER_GHZ, MT_PER_MHZ, MAX_SPINS, eigSym, bondsOf, topoClasses, rotorGroups, isExchangeable, spinSystem, compose, clusters,
    lines, curve, signals, reportLine, eprGroups, eprIsotropic, eprPowder,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.NmrSim;
})(typeof window !== 'undefined' ? window : globalThis);
