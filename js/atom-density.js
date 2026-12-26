/*
 * Küresel serbest atom elektron yoğunluğu, X ışını saçılma çarpanlarının ters Fourier dönüşümünden.
 *
 * f₀(s) = c + Σᵢ aᵢ·exp(−bᵢ s²),  s = sinθ/λ (Å⁻¹);  f(q) = ∫ρ(r) e^{iq·r} dV,  q = 4πs.
 * Gauss terimi aᵢ·exp(−bᵢ q²/16π²) ⇒ αᵢ = 4π²/bᵢ ve
 *
 *     ρ(r) = Σᵢ aᵢ (4π/bᵢ)^{3/2} · exp(−4π² r² / bᵢ)      [e/Å³]
 *
 * Sabit c terimi noktasal olduğundan en dar Gauss'a katılır: böylece ∫ρ dV = Σaᵢ + c = Z tam çıkar.
 * Bu, küresel ortalama serbest atom yoğunluğudur (bağlanma etkisi yoktur); Hirshfeld ağırlığı ve
 * prokristal yoğunluğu için kullanılan standart yaklaşımdır. Değerler oran olarak kullanıldığından
 * kuyruk biçiminin etkisi büyük ölçüde sadeleşir; yine de mutlak yoğunluk bir yaklaşımdır.
 *
 * Saf işlevler, DOM yok: tarayıcıda ve testte aynı.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const FF = M3D.XrayFF || (typeof require !== 'undefined' ? require('./xray-ff.js') : null);

  const cache = new Map();
  const EPS = 1e-6;            // e/Å³ — bu katkının altındaki terim kesilir
  const B_POINT = 0.05;        // Å² — bundan dar (ya da negatif) terim noktasal sayılır, c ile toplanır

  /** Elementin Gauss açılımı: {A, k, z, rcut} — ρ(r) = Σ A·exp(−k r²), rcut: katkının yok sayıldığı yarıçap. */
  function coefs(el) {
    const hit = cache.get(el);
    if (hit !== undefined) return hit;
    const v = FF && FF.coef ? FF.coef(el) : null;
    if (!v) { cache.set(el, null); return null; }
    const a = v.slice(0, 5);
    const b = v.slice(6, 11);
    // Çok dar ya da negatif b'li terimler (uyumun nokta terimleri) sabit c ile birlikte toplanır:
    // f₀'da sabit gibi davranırlar, gerçek bir kabuk değildirler (ör. karbonda b = −0,000294).
    let point = v[5];
    const keep = [];
    for (let i = 0; i < 5; i++) {
      if (b[i] <= B_POINT) point += a[i];
      else if (a[i] !== 0) keep.push(i);
    }
    // Nokta terimi en dar Gauss'a katılır: ∫ρ dV = Σaᵢ + c = Z korunur
    if (keep.length) {
      let narrow = keep[0];
      for (const i of keep) if (b[i] < b[narrow]) narrow = i;
      a[narrow] += point;
      point = 0;
    }
    const A = []; const k = [];
    for (const i of keep) {
      A.push(a[i] * Math.pow((4 * Math.PI) / b[i], 1.5));
      k.push((4 * Math.PI * Math.PI) / b[i]);
    }
    let rcut = 0;
    for (let i = 0; i < A.length; i++) {
      if (Math.abs(A[i]) <= EPS) continue;
      rcut = Math.max(rcut, Math.sqrt(Math.log(Math.abs(A[i]) / EPS) / k[i]));
    }
    let z = point;
    for (const i of keep) z += a[i];
    const out = { A: Float64Array.from(A), k: Float64Array.from(k), z, rcut };
    cache.set(el, out);
    return out;
  }

  /** ρ(r) [e/Å³]; element tabloda yoksa NaN. */
  function rho(el, r) {
    const c = coefs(el);
    if (!c) return NaN;
    const r2 = r * r;
    let s = 0;
    for (let i = 0; i < c.A.length; i++) s += c.A[i] * Math.exp(-c.k[i] * r2);
    return s;
  }

  /** ρ ve türevleri: {rho, d1} — d1 = dρ/dr² (zincir kuralı için; ∇ρ = 2·d1·r⃗). */
  function rhoD(el, r2) {
    const c = coefs(el);
    if (!c) return { rho: NaN, d1: NaN, d2: NaN };
    let s = 0; let d1 = 0; let d2 = 0;
    for (let i = 0; i < c.A.length; i++) {
      const e = c.A[i] * Math.exp(-c.k[i] * r2);
      s += e; d1 -= c.k[i] * e; d2 += c.k[i] * c.k[i] * e;
    }
    return { rho: s, d1, d2 };
  }

  /** Toplam elektron sayısı (∫ρ dV); nötr atomda Z. */
  const electrons = (el) => (coefs(el) ? coefs(el).z : NaN);
  /** Katkının yok sayıldığı yarıçap (Å). */
  const cutoff = (el) => (coefs(el) ? coefs(el).rcut : 0);

  /**
   * Atom kümesi için yoğunluk toplayıcı. atoms: [{el, x, y, z}] ya da [[el, x, y, z]] (Å).
   * Hücre listesiyle uzaktaki atomlar atlanır. İsteğe bağlı grad/hess analitiktir.
   */
  function sum(atoms, opts) {
    const list = atoms.map((a) => (Array.isArray(a) ? { el: a[0], x: a[1], y: a[2], z: a[3] } : a))
      .filter((a) => coefs(a.el));
    const rc = list.reduce((m, a) => Math.max(m, cutoff(a.el)), 0) || 1;
    const cell = Math.max(1.5, rc / 2);
    const grid = new Map();
    const key = (i, j, k) => `${i},${j},${k}`;
    list.forEach((a, i) => {
      const kk = key(Math.floor(a.x / cell), Math.floor(a.y / cell), Math.floor(a.z / cell));
      if (!grid.has(kk)) grid.set(kk, []);
      grid.get(kk).push(i);
    });
    const span = Math.ceil(rc / cell);
    const near = (x, y, z) => {
      const ci = Math.floor(x / cell); const cj = Math.floor(y / cell); const ck = Math.floor(z / cell);
      const out = [];
      for (let i = -span; i <= span; i++) for (let j = -span; j <= span; j++) for (let k = -span; k <= span; k++) {
        const b = grid.get(key(ci + i, cj + j, ck + k));
        if (b) out.push(...b);
      }
      return out;
    };
    const at = (x, y, z) => {
      let s = 0;
      for (const i of near(x, y, z)) {
        const a = list[i];
        const r2 = (a.x - x) ** 2 + (a.y - y) ** 2 + (a.z - z) ** 2;
        const c = coefs(a.el);
        if (r2 > c.rcut * c.rcut) continue;
        for (let t = 0; t < c.A.length; t++) s += c.A[t] * Math.exp(-c.k[t] * r2);
      }
      return s;
    };
    /** ρ, ∇ρ ve Hessian (analitik): {rho, g:[3], h:[6] (xx,yy,zz,xy,xz,yz)}. */
    const full = (x, y, z) => {
      let s = 0; const g = [0, 0, 0]; const h = [0, 0, 0, 0, 0, 0];
      for (const i of near(x, y, z)) {
        const a = list[i];
        const dx = x - a.x; const dy = y - a.y; const dz = z - a.z;
        const r2 = dx * dx + dy * dy + dz * dz;
        const c = coefs(a.el);
        if (r2 > c.rcut * c.rcut) continue;
        const d = rhoD(a.el, r2);
        s += d.rho;
        g[0] += 2 * d.d1 * dx; g[1] += 2 * d.d1 * dy; g[2] += 2 * d.d1 * dz;
        // ∂²/∂x∂y = 4·d²ρ/d(r²)²·x·y + 2·dρ/d(r²)·δ
        h[0] += 4 * d.d2 * dx * dx + 2 * d.d1;
        h[1] += 4 * d.d2 * dy * dy + 2 * d.d1;
        h[2] += 4 * d.d2 * dz * dz + 2 * d.d1;
        h[3] += 4 * d.d2 * dx * dy;
        h[4] += 4 * d.d2 * dx * dz;
        h[5] += 4 * d.d2 * dy * dz;
      }
      return { rho: s, g, h };
    };
    return { at, full, atoms: list, rcut: rc, ...(opts || {}) };
  }

  M3D.AtomDensity = { coefs, rho, rhoD, electrons, cutoff, sum, EPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.AtomDensity;
})(typeof window !== 'undefined' ? window : globalThis);
