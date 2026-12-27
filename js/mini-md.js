/*
 * Görsel benzetim: yapının sahnede canlı hareketi. Bağ, açı, düzlem, burulma ve itme-çekme terimleriyle yalın bir
 * kuvvet alanı; denge değerleri başlangıç geometrisinden alınır. Hız-Verlet adımı, Langevin sıcaklık denetimi ya da
 * sürtünmeli iyileştirme. Nicel sonuç vermez: enerji ve özellik için Hesap ekranı kullanılır.
 *
 *   build(atoms, komşular)       → sistem (atoms: { el, x, y, z }; komşular: dizin listeleri; order(i, j) bağ derecesi)
 *   energy(sys, x, F)            → potansiyel (kcal/mol), F'ye kuvveti yazar
 *   run(sys, durum, n, { T, dt, mode, pull })   n adım ilerletir
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const KB = 0.0019872041; // kcal/mol/K
  const ACC = 4.184e-4; // kcal/mol/Å/akb → Å/fs²
  const MASS = { H: 1.008, B: 10.8, C: 12.011, N: 14.007, O: 15.999, F: 18.998, Si: 28.09, P: 30.97, S: 32.06, Cl: 35.45, Br: 79.9, I: 126.9 };
  const VDW = { H: 1.1, C: 1.7, N: 1.55, O: 1.52, F: 1.47, P: 1.8, S: 1.8, Cl: 1.75, Br: 1.85, I: 1.98 };
  const CUT = 7;

  function build(atoms, nb, order = () => 1) {
    const n = atoms.length;
    const x = new Float64Array(3 * n);
    atoms.forEach((a, i) => { x[3 * i] = a.x; x[3 * i + 1] = a.y; x[3 * i + 2] = a.z; });
    const d = (i, j) => Math.hypot(x[3 * i] - x[3 * j], x[3 * i + 1] - x[3 * j + 1], x[3 * i + 2] - x[3 * j + 2]);
    const mass = Float64Array.from(atoms, (a) => (a.el === 'H' ? 3 : MASS[a.el] || 40)); // ağırlaştırılmış H: 1 fs adım kararlı
    const bonds = [];
    const angles = [];
    const tors = [];
    const planes = [];
    const excl = new Set();
    const near14 = new Set();
    const key = (i, j) => (i < j ? i * n + j : j * n + i);
    for (let i = 0; i < n; i++) {
      for (const j of nb[i]) if (j > i) { bonds.push([i, j, Math.min(4, Math.max(0.7, d(i, j))), order(i, j) >= 2 ? 550 : 330]); excl.add(key(i, j)); }
      const l = nb[i];
      for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) {
        const [u, v] = [l[a], l[b]];
        const c = (d(i, u) ** 2 + d(i, v) ** 2 - d(u, v) ** 2) / (2 * d(i, u) * d(i, v) || 1);
        angles.push([u, i, v, Math.acos(Math.max(-1, Math.min(1, c))), atoms[u].el === 'H' && atoms[v].el === 'H' ? 35 : 55]);
        excl.add(key(u, v));
      }
      if (l.length === 3) {
        const h = height(x, i, l[0], l[1], l[2]);
        if (Math.abs(h) < 0.15) planes.push([i, l[0], l[1], l[2], 60]);
      }
    }
    for (const [i, j] of bonds) for (const a of nb[i]) for (const b of nb[j]) {
      if (a === j || b === i || a === b) continue;
      near14.add(key(a, b));
      const k = order(i, j);
      const k1 = k === 2 || k === 4 ? 6 : k === 1 ? 0.25 : 0;
      if (k1) tors.push([a, i, j, b, dihedral(x, a, i, j, b), k1]);
    }
    const eps = Float64Array.from(atoms, (a) => (a.el === 'H' ? 0.02 : 0.09));
    const rad = Float64Array.from(atoms, (a) => VDW[a.el] || 2);
    return { n, x0: x, mass, bonds, angles, tors, planes, excl, near14, eps, rad, key, pairs: null, pairsAt: null };
  }
  const get = (x, i) => [x[3 * i], x[3 * i + 1], x[3 * i + 2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function height(x, i, a, b, c) {
    const n = cross(sub(get(x, b), get(x, a)), sub(get(x, c), get(x, a)));
    const l = Math.hypot(...n);
    return l > 1e-6 ? dot(sub(get(x, i), get(x, a)), n) / l : 0;
  }
  function dihedral(x, a, i, j, b) {
    const b1 = sub(get(x, i), get(x, a));
    const b2 = sub(get(x, j), get(x, i));
    const b3 = sub(get(x, b), get(x, j));
    const n1 = cross(b1, b2);
    const n2 = cross(b2, b3);
    return Math.atan2(dot(cross(n1, n2), b2) / (Math.hypot(...b2) || 1), dot(n1, n2));
  }

  /** Bağsız çiftler: hücre listesi; atomlar 1 Å'dan fazla yer değiştirince yenilenir. */
  function pairs(sys, x) {
    if (sys.pairs) {
      let ok = true;
      for (let i = 0; i < sys.n && ok; i++) ok = (x[3 * i] - sys.pairsAt[3 * i]) ** 2 + (x[3 * i + 1] - sys.pairsAt[3 * i + 1]) ** 2 + (x[3 * i + 2] - sys.pairsAt[3 * i + 2]) ** 2 < 0.8;
      if (ok) return sys.pairs;
    }
    const R = CUT + 2;
    const cell = new Map();
    const at = (i) => [0, 1, 2].map((k) => Math.floor(x[3 * i + k] / R));
    for (let i = 0; i < sys.n; i++) { const k = at(i).join(); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); }
    const out = [];
    for (let i = 0; i < sys.n; i++) {
      const [a, b, c] = at(i);
      for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) for (const j of cell.get(`${a + p},${b + q},${c + r}`) || []) {
        if (j <= i || sys.excl.has(sys.key(i, j))) continue;
        if ((x[3 * i] - x[3 * j]) ** 2 + (x[3 * i + 1] - x[3 * j + 1]) ** 2 + (x[3 * i + 2] - x[3 * j + 2]) ** 2 < R * R) out.push(i, j, sys.near14.has(sys.key(i, j)) ? 1 : 0);
      }
    }
    sys.pairs = Int32Array.from(out);
    sys.pairsAt = Float64Array.from(x);
    return sys.pairs;
  }

  function energy(sys, x, F) {
    F.fill(0);
    let E = 0;
    const push = (i, f, s) => { F[3 * i] += s * f[0]; F[3 * i + 1] += s * f[1]; F[3 * i + 2] += s * f[2]; };
    for (const [i, j, r0, k] of sys.bonds) {
      const v = sub(get(x, i), get(x, j));
      const r = Math.hypot(...v) || 1e-6;
      E += k * (r - r0) ** 2;
      const g = (-2 * k * (r - r0)) / r;
      push(i, v, g);
      push(j, v, -g);
    }
    for (const [a, i, b, t0, k] of sys.angles) {
      const u = sub(get(x, a), get(x, i));
      const v = sub(get(x, b), get(x, i));
      const [lu, lv] = [Math.hypot(...u) || 1e-6, Math.hypot(...v) || 1e-6];
      const c = Math.max(-0.999999, Math.min(0.999999, dot(u, v) / (lu * lv)));
      const t = Math.acos(c);
      E += k * (t - t0) ** 2;
      const g = (2 * k * (t - t0)) / Math.sqrt(1 - c * c);
      const fa = [0, 1, 2].map((m) => g * (v[m] / (lu * lv) - (c * u[m]) / (lu * lu)));
      const fb = [0, 1, 2].map((m) => g * (u[m] / (lu * lv) - (c * v[m]) / (lv * lv)));
      push(a, fa, 1);
      push(b, fb, 1);
      push(i, fa, -1);
      push(i, fb, -1);
    }
    for (const [i, a, b, c, k] of sys.planes) {
      const [pa, pb, pc, p] = [get(x, a), get(x, b), get(x, c), get(x, i)];
      const e1 = sub(pb, pa);
      const e2 = sub(pc, pa);
      const n = cross(e1, e2);
      const l = Math.hypot(...n);
      if (l < 1e-6) continue;
      const w = sub(p, pa);
      const h = dot(w, n) / l;
      E += k * h * h;
      const u = n.map((v) => v / l);
      const m = sub(w, u.map((v) => v * h)); // düzlemdeki bileşen: kuvvet üç komşuya ağırlık merkezine göre dağılır
      const d11 = dot(e1, e1); const d12 = dot(e1, e2); const d22 = dot(e2, e2);
      const D = d11 * d22 - d12 * d12 || 1;
      const wb = (d22 * dot(m, e1) - d12 * dot(m, e2)) / D;
      const wc = (d11 * dot(m, e2) - d12 * dot(m, e1)) / D;
      const f = u.map((v) => -2 * k * h * v);
      push(i, f, 1);
      push(b, f, -wb);
      push(c, f, -wc);
      push(a, f, -(1 - wb - wc));
    }
    for (const [a, i, j, b, p0, k] of sys.tors) {
      const b1 = sub(get(x, i), get(x, a));
      const b2 = sub(get(x, j), get(x, i));
      const b3 = sub(get(x, b), get(x, j));
      const m = cross(b1, b2);
      const n = cross(b2, b3);
      const [mm, nn, l2] = [dot(m, m), dot(n, n), Math.hypot(...b2)];
      if (mm < 1e-6 || nn < 1e-6) continue;
      const p = Math.atan2(dot(cross(m, n), b2) / l2, dot(m, n));
      E += k * (1 - Math.cos(p - p0));
      const g = k * Math.sin(p - p0);
      const fa = m.map((v) => (g * l2 * v) / mm);
      const fb = n.map((v) => (-g * l2 * v) / nn);
      const s = dot(b1, b2) / (l2 * l2);
      const t = dot(b3, b2) / (l2 * l2);
      const c = [0, 1, 2].map((q) => -s * fa[q] + t * fb[q]);
      push(a, fa, 1);
      push(b, fb, 1);
      push(i, [0, 1, 2].map((q) => -fa[q] + c[q]), 1);
      push(j, [0, 1, 2].map((q) => -fb[q] - c[q]), 1);
    }
    const P = pairs(sys, x);
    for (let q = 0; q < P.length; q += 3) {
      const i = P[q];
      const j = P[q + 1];
      const dx = x[3 * i] - x[3 * j];
      const dy = x[3 * i + 1] - x[3 * j + 1];
      const dz = x[3 * i + 2] - x[3 * j + 2];
      const r2 = dx * dx + dy * dy + dz * dz;
      if (r2 > CUT * CUT) continue;
      const k14 = P[q + 2] ? 0.5 : 1;
      const e = Math.sqrt(sys.eps[i] * sys.eps[j]) * k14;
      const rm = (sys.rad[i] + sys.rad[j]) * (P[q + 2] ? 0.85 : 1);
      const lim = 0.55 * rm; // çok yakın atomlarda kuvvet sınırlanır (kötü başlangıç yapısı dağılmasın)
      const soft = Math.max(r2, lim * lim);
      const s6 = (rm * rm / soft) ** 3;
      const c6 = (rm / CUT) ** 6;
      const f0 = ((c6 * c6 - c6) * 12 * e) / CUT; // kesme uzaklığında kuvvet ve enerji sürekli
      const r = Math.sqrt(soft);
      E += e * (s6 * s6 - 2 * s6) - e * (c6 * c6 - 2 * c6) + f0 * (r - CUT);
      if (r2 < lim * lim) { const g = ((12 * e * (s6 * s6 - s6)) / soft - f0 / r); E += g * 0.5 * (soft - r2); }
      const g = (12 * e * (s6 * s6 - s6)) / soft - f0 / r;
      F[3 * i] += g * dx; F[3 * i + 1] += g * dy; F[3 * i + 2] += g * dz;
      F[3 * j] -= g * dx; F[3 * j + 1] -= g * dy; F[3 * j + 2] -= g * dz;
    }
    return E;
  }

  function gauss(rnd) { return Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()); }
  function start(sys, T = 300, rnd = Math.random) {
    const v = new Float64Array(3 * sys.n);
    for (let i = 0; i < 3 * sys.n; i++) v[i] = gauss(rnd) * Math.sqrt((KB * T * ACC) / sys.mass[Math.floor(i / 3)]);
    const st = { x: Float64Array.from(sys.x0), v, F: new Float64Array(3 * sys.n), E: 0, t: 0 };
    calm(sys, st);
    st.E = energy(sys, st.x, st.F);
    return st;
  }
  /** Kütle merkezi hızı sıfırlanır: yapı sahneden kayıp gitmez. */
  function calm(sys, st) {
    const p = [0, 0, 0];
    let M = 0;
    for (let i = 0; i < sys.n; i++) { M += sys.mass[i]; for (let k = 0; k < 3; k++) p[k] += sys.mass[i] * st.v[3 * i + k]; }
    for (let i = 0; i < sys.n; i++) for (let k = 0; k < 3; k++) st.v[3 * i + k] -= p[k] / M;
  }
  const kinetic = (sys, st) => { let s = 0; for (let i = 0; i < 3 * sys.n; i++) s += sys.mass[Math.floor(i / 3)] * st.v[i] ** 2; return s / (2 * ACC); };
  const temperature = (sys, st) => (2 * kinetic(sys, st)) / (Math.max(1, 3 * sys.n - 3) * KB); // kütle merkezi duruyor

  /** mode: 'nve' | 'md' (sıcaklık denetimli) | 'min' (sürtünmeli iyileştirme). pull: { i: [..], to: [x, y, z], k } */
  function run(sys, st, n, { T = 300, dt = 1, mode = 'md', pull = null, rnd = Math.random } = {}) {
    const { x, v, F } = st;
    const force = () => {
      st.E = energy(sys, x, F);
      if (!pull) return;
      const c = [0, 1, 2].map((k) => pull.i.reduce((s, i) => s + x[3 * i + k], 0) / pull.i.length);
      const g = [0, 1, 2].map((k) => pull.k * (pull.to[k] - c[k]));
      const len = Math.hypot(...g);
      const m = len > 60 ? 60 / len : 1;
      for (const i of pull.i) for (let k = 0; k < 3; k++) F[3 * i + k] += (g[k] * m) / pull.i.length;
    };
    if (pull || st.pulled) force();
    st.pulled = !!pull;
    for (let s = 0; s < n; s++) {
      for (let i = 0; i < 3 * sys.n; i++) {
        v[i] += (0.5 * dt * ACC * F[i]) / sys.mass[Math.floor(i / 3)];
        const step = v[i] * dt;
        x[i] += Math.abs(step) > 0.2 ? Math.sign(step) * 0.2 : step;
      }
      force();
      for (let i = 0; i < 3 * sys.n; i++) v[i] += (0.5 * dt * ACC * F[i]) / sys.mass[Math.floor(i / 3)];
      if (mode === 'md') {
        const c1 = Math.exp(-0.005 * dt);
        for (let i = 0; i < 3 * sys.n; i++) v[i] = c1 * v[i] + Math.sqrt(((1 - c1 * c1) * KB * T * ACC) / sys.mass[Math.floor(i / 3)]) * gauss(rnd);
      } else if (mode === 'min') {
        let P = 0;
        for (let i = 0; i < 3 * sys.n; i++) P += F[i] * v[i];
        for (let i = 0; i < 3 * sys.n; i++) v[i] *= P < 0 ? 0 : 0.98;
      }
      st.t += dt;
    }
    if (mode !== 'nve') calm(sys, st);
    return st;
  }

  M3D.MiniMD = { build, energy, start, run, kinetic, temperature, KB };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.MiniMD;
})(typeof window !== 'undefined' ? window : globalThis);
