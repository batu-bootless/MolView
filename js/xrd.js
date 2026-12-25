/*
 * Kristal çözümlemesi (saf hesap): CIF'teki atom yerleri ve ısıl titreşim tensörleri, ısıl elipsoit eksenleri,
 * örgü düzlemleri (Miller) ve benzetimli X ışını toz kırınım deseni.
 *
 *   sites(cif)                      → [{ el, label, f:[x,y,z] kesirli, occ, U (kartezyen 3×3, Å²) | null, aniso }]  birim hücrenin tümü
 *   ellipsoid(U, olasılık)          → { axes:[e1,e2,e3], r:[r1,r2,r3] (Å), ok }
 *   dSpacing(L, hkl), planeAngle(L, a, b), planeInCell(L, hkl, n) → hücre kutusuyla kesişen çokgen (kartezyen köşeler)
 *   powder({ lattice, sites, lambda, from, to, B }) → { peaks:[{h,k,l,d,tt,I,mult,F2}], ... }
 *   pattern(peaks, { from, to, step, fwhm, eta, lambda2 }) → { x, y }
 *
 * Şiddet: I ∝ m·|F|²·LP, LP = (1 + cos² 2θ)/(sin² θ·cos θ). Anormal saçılma, soğurma, tercihli yönelim yoktur.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const FF = () => M3D.XrayFF;
  const RAD = Math.PI / 180;
  const LAMBDA = [
    ['CuKa1', 'Cu Kα₁', 1.54056, 1.54439], ['CuKa', 'Cu Kα (ortalama)', 1.54184], ['MoKa1', 'Mo Kα₁', 0.7093, 0.71359], ['CoKa1', 'Co Kα₁', 1.78897, 1.79285],
    ['FeKa1', 'Fe Kα₁', 1.93604, 1.93998], ['CrKa1', 'Cr Kα₁', 2.2897, 2.29361], ['AgKa1', 'Ag Kα₁', 0.55941, 0.5638],
  ];

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.sqrt(dot(a, a));
  const wrap = (x) => { const w = x - Math.floor(x); return w > 1 - 2e-3 || w < 2e-3 ? 0 : w; };
  const num = (v) => { if (v == null) return NaN; const m = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(String(v).trim()); return m ? parseFloat(m[0]) : NaN; };
  /** Ters örgü vektörleri (2π'siz, satır): |a*h + b*k + c*l| = 1/d. */
  function recip(L) {
    const v = dot(L[0], cross(L[1], L[2]));
    return [cross(L[1], L[2]), cross(L[2], L[0]), cross(L[0], L[1])].map((r) => r.map((x) => x / v));
  }
  const gvec = (R, h) => [0, 1, 2].map((k) => h[0] * R[0][k] + h[1] * R[1][k] + h[2] * R[2][k]);

  /* ---------- Atom yerleri ve ısıl titreşim ---------- */
  function sites(cif) {
    const C = M3D.COD;
    const text = String(cif || '');
    const cell = C.cifSummary(text).cell;
    if (!cell) return [];
    const L = M3D.Crystal.latticeOf(cell);
    const N = recip(L).map(len); // a*, b*, c*
    const loops = C.cifLoops(text);
    const pos = loops.find((b) => b.headers.some((h) => /_atom_site_fract_x/i.test(h)));
    if (!pos) return [];
    const col = (b, re) => b.headers.findIndex((h) => re.test(h));
    const ani = loops.find((b) => b.headers.some((h) => /_atom_site_aniso_(U|B)_11/i.test(h)));
    const aniso = new Map();
    if (ani) {
      const isB = !ani.headers.some((h) => /_aniso_U_11/i.test(h));
      const il = col(ani, /_aniso_label/i);
      const ix = ['11', '22', '33', '12', '13', '23'].map((s) => col(ani, new RegExp(`_aniso_${isB ? 'B' : 'U'}_${s}$`, 'i')));
      for (const r of ani.rows) {
        const u = ix.map((i) => num(r[i]) / (isB ? 8 * Math.PI ** 2 : 1));
        if (u.every(Number.isFinite)) aniso.set(String(r[il]), [[u[0], u[3], u[4]], [u[3], u[1], u[5]], [u[4], u[5], u[2]]]);
      }
    }
    const c = { x: col(pos, /_fract_x/i), y: col(pos, /_fract_y/i), z: col(pos, /_fract_z/i), t: col(pos, /_type_symbol/i), l: col(pos, /_atom_site_label/i), o: col(pos, /_occupancy/i), u: col(pos, /_U_iso_or_equiv/i), b: col(pos, /_B_iso_or_equiv/i) };
    let ops = C.parseSymops(text);
    if (!ops.length) ops = ['x,y,z'];
    ops = ops.map((op) => op.split(',').map(C.parseSymComponent));
    const out = [];
    const metric = (U) => { // U* (kesirli) → kartezyen
      const M = [0, 1, 2].map((i) => [0, 1, 2].map((j) => { let s = 0; for (let k = 0; k < 3; k++) for (let l = 0; l < 3; l++) s += L[k][i] * U[k][l] * L[l][j]; return s; }));
      return M;
    };
    // Aynı elementin aynı yere düşen kopyaları bir kez sayılır (0,02'lik kutularda aranır)
    const bins = new Map();
    const taken = (el, g) => {
      const b = g.map((x) => Math.floor(x * 50));
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        const L2 = bins.get(`${el} ${(b[0] + i + 50) % 50} ${(b[1] + j + 50) % 50} ${(b[2] + k + 50) % 50}`);
        if (L2 && L2.some((q) => [0, 1, 2].every((t) => { const d = q[t] - g[t]; return Math.abs(d - Math.round(d)) < 3e-3; }))) return true;
      }
      const key = `${el} ${b.join(' ')}`;
      if (!bins.has(key)) bins.set(key, []);
      bins.get(key).push(g);
      return false;
    };
    for (const r of pos.rows) {
      const el = C.elementOf(c.t >= 0 ? r[c.t] : r[c.l]);
      const f = [num(r[c.x]), num(r[c.y]), num(r[c.z])];
      if (!el || !f.every(Number.isFinite)) continue;
      const label = c.l >= 0 ? String(r[c.l]) : el;
      const occ = c.o >= 0 && Number.isFinite(num(r[c.o])) ? num(r[c.o]) : 1;
      const A = aniso.get(label);
      const iso = c.u >= 0 && Number.isFinite(num(r[c.u])) ? num(r[c.u]) : c.b >= 0 && Number.isFinite(num(r[c.b])) ? num(r[c.b]) / (8 * Math.PI ** 2) : null;
      const star = A ? A.map((q, i) => q.map((u, j) => u * N[i] * N[j])) : null; // <Δxᵢ Δxⱼ>
      for (const op of ops) {
        const g = op.map((q) => wrap(q[0] * f[0] + q[1] * f[1] + q[2] * f[2] + q[3]));
        if (taken(el, g)) continue; // özel konum ya da hücre kenarındaki eş kopya
        let U = iso != null ? [[iso, 0, 0], [0, iso, 0], [0, 0, iso]] : null;
        if (star) {
          const R = op;
          U = metric([0, 1, 2].map((i) => [0, 1, 2].map((j) => { let s = 0; for (let k = 0; k < 3; k++) for (let l = 0; l < 3; l++) s += R[i][k] * star[k][l] * R[j][l]; return s; })));
        }
        out.push({ el: el === 'D' ? 'H' : el, label, f: g, occ, U, aniso: !!star });
      }
    }
    return out;
  }

  /** Simetrik 3×3 matrisin öz değerleri (artan) ve öz vektörleri: Jacobi dönmeleri. */
  function eigen3(M) {
    const A = M.map((r) => r.slice());
    const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (let n = 0; n < 40; n++) {
      let p = 0; let q = 1;
      if (Math.abs(A[0][2]) > Math.abs(A[p][q])) { p = 0; q = 2; }
      if (Math.abs(A[1][2]) > Math.abs(A[p][q])) { p = 1; q = 2; }
      if (Math.abs(A[p][q]) < 1e-14) break;
      const t = 0.5 * Math.atan2(2 * A[p][q], A[q][q] - A[p][p]);
      const c = Math.cos(t); const s = Math.sin(t);
      for (let k = 0; k < 3; k++) { const x = A[k][p]; const y = A[k][q]; A[k][p] = c * x - s * y; A[k][q] = s * x + c * y; }
      for (let k = 0; k < 3; k++) { const x = A[p][k]; const y = A[q][k]; A[p][k] = c * x - s * y; A[q][k] = s * x + c * y; }
      for (let k = 0; k < 3; k++) { const x = V[k][p]; const y = V[k][q]; V[k][p] = c * x - s * y; V[k][q] = s * x + c * y; }
    }
    return [0, 1, 2].map((i) => ({ value: A[i][i], vector: [V[0][i], V[1][i], V[2][i]] })).sort((a, b) => a.value - b.value);
  }
  /** Üç boyutlu normal dağılımda verilen olasılığı içeren yarıçap (σ birimi): %50 → 1,5382. */
  function probabilityScale(p) {
    const erf = (x) => { // Simpson: yeterince duyarlı (1e-7)
      const n = 200; const h = x / n; let s = 1 + Math.exp(-x * x);
      for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * Math.exp(-((i * h) ** 2));
      return ((2 / Math.sqrt(Math.PI)) * s * h) / 3;
    };
    const cdf = (r) => erf(r / Math.SQRT2) - Math.sqrt(2 / Math.PI) * r * Math.exp((-r * r) / 2);
    let lo = 0; let hi = 8;
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (cdf(m) < p) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  function ellipsoid(U, p = 0.5) {
    const e = eigen3(U);
    const k = probabilityScale(p);
    return { axes: e.map((x) => x.vector), r: e.map((x) => k * Math.sqrt(Math.max(0, x.value))), ok: e.every((x) => x.value > 0), rms: e.map((x) => Math.sqrt(Math.max(0, x.value))) };
  }

  /**
   * Hücresi doldurulmuş (reps kez tekrarlanmış) P1 CIF: simetri işlemleri uygulanır, ısıl titreşimler korunur.
   * edges: hücre kenarındaki atomların karşı kenardaki kopyaları da yazılır.
   */
  function expandCif(cif, reps = [1, 1, 1], { edges = true, title = 'kristal' } = {}) {
    const C = M3D.COD;
    const cell = C.cifSummary(cif).cell;
    const S = sites(cif);
    if (!cell || !S.length) throw new Error('CIF dosyasında hücre ya da atom konumu yok');
    const total = S.length * reps[0] * reps[1] * reps[2];
    if (total > M3D.Crystal.MAX_ATOMS) throw new Error(`Süper hücrede ${total} atom olur; en çok ${M3D.Crystal.MAX_ATOMS}`);
    const big = { ...cell, a: cell.a * reps[0], b: cell.b * reps[1], c: cell.c * reps[2] };
    const L = M3D.Crystal.latticeOf(big);
    const R = recip(L);
    const N = R.map(len);
    const Ucif = (U) => [[0, 0], [1, 1], [2, 2], [0, 1], [0, 2], [1, 2]].map(([i, j]) => { let s = 0; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) s += R[i][a] * U[a][b] * R[j][b]; return s / (N[i] * N[j]); });
    const head = [`data_${title.replace(/[^A-Za-z0-9_-]+/g, '_') || 'kristal'}`, ...['a', 'b', 'c'].map((k) => `_cell_length_${k} ${big[k].toFixed(5)}`), ...['alpha', 'beta', 'gamma'].map((k) => `_cell_angle_${k} ${cell[k].toFixed(4)}`),
      "_symmetry_space_group_name_H-M 'P 1'", 'loop_', '_symmetry_equiv_pos_as_xyz', "'x, y, z'", 'loop_', '_atom_site_label', '_atom_site_type_symbol', '_atom_site_fract_x', '_atom_site_fract_y', '_atom_site_fract_z', '_atom_site_occupancy', '_atom_site_U_iso_or_equiv'];
    const ani = ['loop_', '_atom_site_aniso_label', ...['11', '22', '33', '12', '13', '23'].map((s) => `_atom_site_aniso_U_${s}`)];
    const count = {};
    const rows = []; const arows = [];
    for (let i = 0; i < reps[0]; i++) for (let j = 0; j < reps[1]; j++) for (let k = 0; k < reps[2]; k++) for (const s of S) {
      const f = [(s.f[0] + i) / reps[0], (s.f[1] + j) / reps[1], (s.f[2] + k) / reps[2]];
      const all = [f];
      if (edges) for (let q = 0; q < 3; q++) if (f[q] < 1e-6) for (const r of all.slice()) all.push(r.map((x, t) => (t === q ? 1 : x)));
      for (const r of all) {
        const name = `${s.el}${(count[s.el] = (count[s.el] || 0) + 1)}`;
        rows.push(`${name} ${s.el} ${r.map((x) => x.toFixed(6)).join(' ')} ${s.occ.toFixed(4)} ${s.U ? ((s.U[0][0] + s.U[1][1] + s.U[2][2]) / 3).toFixed(6) : '?'}`);
        if (s.aniso) arows.push(`${name} ${Ucif(s.U).map((x) => x.toFixed(6)).join(' ')}`);
      }
    }
    return `${[...head, ...rows, ...(arows.length ? [...ani, ...arows] : [])].join('\n')}\n`;
  }

  /* ---------- Örgü düzlemleri ---------- */
  const dSpacing = (L, hkl) => 1 / len(gvec(recip(L), hkl));
  function planeAngle(L, a, b) {
    const R = recip(L);
    const A = gvec(R, a); const B = gvec(R, b);
    return Math.acos(Math.min(1, Math.abs(dot(A, B)) / (len(A) * len(B)))) / RAD;
  }
  /** hx + ky + lz = n düzleminin [0, reps] hücre kutusuyla kesişimi: kartezyen köşeler (sıralı) ya da null. */
  function planeInCell(L, hkl, n = 1, reps = [1, 1, 1]) {
    const val = (f) => hkl[0] * f[0] + hkl[1] * f[1] + hkl[2] * f[2] - n;
    const pts = [];
    const put = (f) => { if (!pts.some((q) => Math.hypot(q[0] - f[0], q[1] - f[1], q[2] - f[2]) < 1e-6)) pts.push(f); };
    for (let axis = 0; axis < 3; axis++) for (let m = 0; m < 4; m++) {
      const a = [0, 0, 0]; const o = [0, 1, 2].filter((k) => k !== axis);
      a[o[0]] = m & 1 ? reps[o[0]] : 0; a[o[1]] = m & 2 ? reps[o[1]] : 0;
      const b = a.slice(); b[axis] = reps[axis];
      const va = val(a); const vb = val(b);
      if (Math.abs(va) < 1e-9) put(a);
      if (Math.abs(vb) < 1e-9) put(b);
      if (va * vb < -1e-18) { const t = va / (va - vb); put(a.map((x, k) => x + t * (b[k] - x))); }
    }
    if (pts.length < 3) return null;
    const P = pts.map((f) => [0, 1, 2].map((k) => f[0] * L[0][k] + f[1] * L[1][k] + f[2] * L[2][k]));
    const nrm = gvec(recip(L), hkl); const nl = len(nrm); const u = nrm.map((x) => x / nl);
    const c = [0, 1, 2].map((k) => P.reduce((s, p) => s + p[k], 0) / P.length);
    const e1 = (() => { const v = P[0].map((x, k) => x - c[k]); const l = len(v); return v.map((x) => x / l); })();
    const e2 = cross(u, e1);
    const ang = (p) => { const v = p.map((x, k) => x - c[k]); return Math.atan2(dot(v, e2), dot(v, e1)); };
    return { points: P.sort((a, b) => ang(a) - ang(b)), normal: u, center: c };
  }
  /** Kutunun içinden geçen bütün n değerleri. */
  function planeOrders(hkl, reps = [1, 1, 1]) {
    let lo = 0; let hi = 0;
    hkl.forEach((h, k) => { if (h < 0) lo += h * reps[k]; else hi += h * reps[k]; });
    const out = [];
    for (let n = Math.ceil(lo); n <= Math.floor(hi); n++) out.push(n);
    return out;
  }

  /* ---------- Toz kırınımı ---------- */
  const MAX_WORK = 6e7;
  /**
   * Yansımalar. sites: sites() çıktısı ya da [{el, f, occ, U|null}]. B: dosyada titreşim yoksa kullanılacak eş yönlü B (Å²).
   * Çok büyük hücrede iş sınırı aşılırsa üst açı düşürülür (sonuçta to).
   */
  function powder({ lattice: L, sites: S, lambda = 1.54056, from = 5, to = 90, B = 0.5, floor = 1e-4 }) {
    const R = recip(L);
    const vol = Math.abs(dot(L[0], cross(L[1], L[2])));
    const missing = [...new Set(S.filter((s) => !FF().has(s.el)).map((s) => s.el))];
    const at = S.filter((s) => FF().has(s.el));
    const top = Math.min(to, 179.9);
    let smax = Math.sin((top / 2) * RAD) / lambda;
    const count = (s) => (2 / 3) * Math.PI * (2 * s) ** 3 * vol; // yarım küredeki hkl sayısı
    let cut = top;
    while (count(smax) * at.length > MAX_WORK) { smax *= 0.95; cut = (2 * Math.asin(Math.min(1, smax * lambda))) / RAD; }
    const smin = Math.sin((Math.max(0.1, from) / 2) * RAD) / lambda;
    const gmax = 2 * smax;
    const lim = L.map((v) => Math.floor(gmax * len(v) + 1e-6));
    // Aynı elementin aynı titreşimli atomları için çarpan bir kez hesaplanır
    const els = [...new Set(at.map((a) => a.el))];
    const el = at.map((a) => els.indexOf(a.el));
    const occ = at.map((a) => (a.occ == null ? 1 : a.occ));
    const biso = at.map((a) => (a.U ? null : B));
    const uiso = at.map((a) => (a.U && !a.aniso ? a.U[0][0] : null));
    const found = new Map();
    for (let h = 0; h <= lim[0]; h++) for (let k = h ? -lim[1] : 0; k <= lim[1]; k++) for (let l = h || k ? -lim[2] : 1; l <= lim[2]; l++) {
      const g = gvec(R, [h, k, l]);
      const g2 = dot(g, g);
      const s = Math.sqrt(g2) / 2;
      if (s > smax || s < smin) continue;
      const f = els.map((e) => FF().f0(e, s));
      let re = 0; let im = 0;
      for (let a = 0; a < at.length; a++) {
        const p = 2 * Math.PI * (h * at[a].f[0] + k * at[a].f[1] + l * at[a].f[2]);
        const U = at[a].U;
        const dw = biso[a] != null ? biso[a] * s * s : uiso[a] != null ? 8 * Math.PI ** 2 * uiso[a] * s * s
          : 2 * Math.PI ** 2 * (g[0] * (U[0][0] * g[0] + 2 * U[0][1] * g[1] + 2 * U[0][2] * g[2]) + g[1] * (U[1][1] * g[1] + 2 * U[1][2] * g[2]) + g[2] * U[2][2] * g[2]);
        const w = occ[a] * f[el[a]] * Math.exp(-dw);
        re += w * Math.cos(p); im += w * Math.sin(p);
      }
      const F2 = re * re + im * im;
      const th = Math.asin(s * lambda);
      const I = (2 * F2 * (1 + Math.cos(2 * th) ** 2)) / (Math.sin(th) ** 2 * Math.cos(th));
      const key = Math.round(g2 * 1e6); // aynı d
      let slot = found.get(key) || found.get(key - 1) || found.get(key + 1);
      if (!slot) { slot = { h, k, l, d: 1 / Math.sqrt(g2), tt: (2 * th) / RAD, I: 0, mult: 0, F2: 0, forms: [] }; found.set(key, slot); }
      slot.I += I; slot.mult += 2;
      if (F2 > 1e-3 * at.length) slot.forms.push([h, k, l, F2]);
      if (F2 > slot.F2) slot.F2 = F2;
    }
    let list = [...found.values()];
    const max = Math.max(0, ...list.map((p) => p.I));
    list = list.filter((p) => p.I > max * floor).sort((a, b) => a.tt - b.tt);
    const ops = M3D.Crystal.latticeOps(L);
    for (const p of list) { p.raw = p.I; p.I = (100 * p.I) / max; p.other = families(p.forms, ops); const main = p.other.length ? p.other[0].split(' ').map(Number) : null; if (main) [p.h, p.k, p.l] = main; delete p.forms; }
    return { peaks: list, lambda, from, to: cut, cut: cut < top - 1e-6, missing, natoms: at.length, noU: at.every((a) => !a.U) };
  }
  /** Aynı açıya düşen, örgü bakışımıyla birbirine dönmeyen yansıma aileleri (ör. kübikte 333 ve 511). */
  function families(forms, ops) {
    const seen = new Set();
    const out = [];
    for (const [h, k, l] of forms) {
      if (seen.has(`${h} ${k} ${l}`)) continue;
      const orbit = ops.map((W) => W.map((r) => r[0] * h + r[1] * k + r[2] * l));
      for (const o of orbit) { seen.add(o.join(' ')); seen.add(o.map((x) => -x || 0).join(' ')); }
      out.push(nicest(orbit).join(' '));
    }
    return out;
  }
  /** Ailenin adı: eksi indisi az, büyükten küçüğe dizili üyesi. */
  function nicest(orbit) {
    const score = (v) => v.filter((x) => x < 0).length * 100 + (v[0] < v[1] ? 10 : 0) + (v[1] < v[2] ? 1 : 0) - v[0] * 1e-3;
    return orbit.flatMap((v) => [v, v.map((x) => -x || 0)]).sort((a, b) => score(a) - score(b))[0];
  }

  /**
   * Sürekli desen: sözde-Voigt (eta Lorentz payı). fwhm: tepe genişliği (° 2θ). lambda2: Kα₂ dalga boyu (şiddeti Kα₁'in yarısı).
   */
  function pattern(peaks, { from = 5, to = 90, step = 0.02, fwhm = 0.15, eta = 0.5, lambda = 1.54056, lambda2 = null } = {}) {
    const n = Math.max(2, Math.min(40000, Math.round((to - from) / step) + 1));
    const x = Array.from({ length: n }, (_, i) => from + (i * (to - from)) / (n - 1));
    const y = new Float64Array(n);
    const dx = (to - from) / (n - 1);
    const add = (c, A) => {
      const w = fwhm / 2;
      const G = Math.LN2 / (w * w);
      const cut = Math.max(6 * fwhm, 25 * w * Math.sqrt(eta));
      const a = Math.max(0, Math.floor((c - cut - from) / dx)); const b = Math.min(n - 1, Math.ceil((c + cut - from) / dx));
      for (let i = a; i <= b; i++) { const d = x[i] - c; const q = d * d; y[i] += A * (eta / (1 + q / (w * w)) + (1 - eta) * Math.exp(-G * q)); }
    };
    for (const p of peaks) {
      add(p.tt, p.I);
      if (lambda2) { const s = lambda2 / (2 * p.d); if (s < 1) add((2 * Math.asin(s)) / RAD, p.I / 2); }
    }
    const m = Math.max(...y) || 1;
    return { x, y: Array.from(y, (v) => (100 * v) / m) };
  }

  const api = { LAMBDA, sites, eigen3, probabilityScale, ellipsoid, expandCif, recip, dSpacing, planeAngle, planeInCell, planeOrders, powder, pattern };
  M3D.Xrd = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
