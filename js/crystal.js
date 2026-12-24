/*
 * Kristal yapılar: hücre cebiri, süper hücre, ilkel hücre, kafes türü, bakışım, bant yolu, hazır yapılar, nanotüp.
 *
 * Yapı biçimi: { lattice: [a, b, c] (satır vektörleri, Å), atoms: [[element, x, y, z], …] (kesirli), dim: 3 | 2 | 1,
 * title, spaceGroup }. dim 2'de c, dim 1'de b ve c boşluk yönüdür.
 *
 * Bant yolu: W. Setyawan, S. Curtarolo, Comput. Mater. Sci. 49, 299 (2010). Yüksek simetri noktaları, standart ilkel
 * hücrenin ters örgü vektörleri cinsinden kesirlidir; standard() atomları bu hücreye taşır.
 *
 * Saf hesap: DOM yok, ağ yok (tests/unit/crystal.test.js).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const TOL = 0.02; // Å; aynı atom/örgü noktası sayma sınırı
  const RAD = Math.PI / 180;
  const MAX_ATOMS = 5000;

  /* ---------- Vektör ve matris ---------- */
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => Math.sqrt(dot(a, a));
  const comb = (u, L) => [0, 1, 2].map((k) => u[0] * L[0][k] + u[1] * L[1][k] + u[2] * L[2][k]); // u · L (satır düzeni)
  const det = (L) => dot(L[0], cross(L[1], L[2]));
  const mul = (A, B) => A.map((r) => comb(r, B));
  const neg = (v) => v.map((x) => -x);
  function inverse(L) {
    const v = det(L);
    if (!(Math.abs(v) > 1e-9)) throw new Error('Hücre vektörleri doğrusal bağımlı');
    const c = [cross(L[1], L[2]), cross(L[2], L[0]), cross(L[0], L[1])];
    return [0, 1, 2].map((i) => [0, 1, 2].map((j) => c[j][i] / v));
  }
  /** Ters örgü vektörleri (2π çarpanlı, satır). */
  function reciprocal(L) {
    const I = inverse(L);
    return [0, 1, 2].map((i) => [0, 1, 2].map((j) => 2 * Math.PI * I[j][i]));
  }
  const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b) / (norm(a) * norm(b))))) / RAD;
  const wrap = (x) => { const w = x - Math.floor(x); return w > 1 - 1e-6 ? 0 : w; };
  const near = (x) => x - Math.round(x);
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };

  /** Hücre sabitlerinden örgü vektörleri: a ∥ x, b xy düzleminde. */
  function latticeOf({ a, b, c, alpha = 90, beta = 90, gamma = 90 }) {
    if (![a, b, c].every((v) => v > 0)) throw new Error('Hücre boyları pozitif olmalı');
    const clean = (v) => (Math.abs(v) < 1e-12 ? 0 : v);
    const ca = Math.cos(alpha * RAD);
    const cb = Math.cos(beta * RAD);
    const cg = Math.cos(gamma * RAD);
    const sg = Math.sin(gamma * RAD);
    const x = cb;
    const y = (ca - cb * cg) / sg;
    const z2 = 1 - x * x - y * y;
    if (!(z2 > 1e-6)) throw new Error('Hücre açıları bir hacim oluşturmuyor');
    return [[a, 0, 0], [clean(b * cg), b * sg, 0], [clean(c * x), clean(c * y), c * Math.sqrt(z2)]];
  }
  function cellOf(L) {
    return { a: norm(L[0]), b: norm(L[1]), c: norm(L[2]), alpha: angle(L[1], L[2]), beta: angle(L[0], L[2]), gamma: angle(L[0], L[1]) };
  }
  const volume = (c) => Math.abs(det(c.lattice));
  const cart = (c) => c.atoms.map((a) => [a[0], ...comb([a[1], a[2], a[3]], c.lattice)]);

  /** Kartezyen atomlardan kesirli yapı. */
  function fromCart(lattice, atoms, extra = {}) {
    const I = inverse(lattice);
    return { dim: 3, ...extra, lattice, atoms: atoms.map((a) => [a[0], ...comb([a[1], a[2], a[3]], I)]) };
  }
  const periodic = (c) => [0, 1, 2].map((k) => k < (c.dim || 3));

  /** Aynı yere düşen atomları tekler, periyodik yönlerde [0, 1) içine alır. */
  function tidy(c) {
    const per = periodic(c);
    const out = [];
    for (const a of c.atoms) {
      const f = [a[1], a[2], a[3]].map((x, k) => (per[k] ? wrap(x) : x));
      if (!out.some((b) => b[0] === a[0] && distance(c, [b[1], b[2], b[3]], f) < TOL)) out.push([a[0], ...f]);
    }
    return { ...c, atoms: out };
  }
  /** İki kesirli konum arasındaki en kısa (periyodik) uzaklık; eğik hücrede komşu hücreler de denenir. */
  function distance(c, f, g) {
    const per = periodic(c);
    const d = [0, 1, 2].map((k) => (per[k] ? near(g[k] - f[k]) : g[k] - f[k]));
    let best = Infinity;
    const R = (k) => (per[k] ? [-1, 0, 1] : [0]);
    for (const i of R(0)) for (const j of R(1)) for (const k of R(2)) best = Math.min(best, norm(comb([d[0] + i, d[1] + j, d[2] + k], c.lattice)));
    return best;
  }

  /* ---------- CIF ---------- */
  function fromCif(text) {
    const C = M3D.COD;
    const s = C.cifSummary(text);
    if (!s.cell) throw new Error('CIF dosyasında hücre sabitleri yok');
    const full = C.expandCrystal(text);
    const sites = full ? C.parseSites(full) : [];
    if (!sites.length) throw new Error('CIF dosyasında atom konumu yok');
    const title = s.mineral || s.nameCommon || s.nameSystematic || s.formulaSum || '';
    const c = tidy({ lattice: latticeOf(s.cell), atoms: sites.map((x) => [x.el, x.x, x.y, x.z]), dim: 3, title, spaceGroup: s.spaceGroup || '' });
    if (c.atoms.length > MAX_ATOMS) throw new Error(`Hücrede ${c.atoms.length} atom var; en çok ${MAX_ATOMS}`);
    return c;
  }
  /** P1 CIF metni; edges: hücre kenarındaki atomların eş kopyaları da yazılır (gösterim). */
  function toCif(c, { edges = false } = {}) {
    const k = cellOf(c.lattice);
    const n = (v, d = 5) => v.toFixed(d);
    const per = periodic(c);
    const L = [`data_${String(c.title || 'kristal').replace(/[^A-Za-z0-9_-]+/g, '_') || 'kristal'}`,
      `_cell_length_a ${n(k.a)}`, `_cell_length_b ${n(k.b)}`, `_cell_length_c ${n(k.c)}`,
      `_cell_angle_alpha ${n(k.alpha, 4)}`, `_cell_angle_beta ${n(k.beta, 4)}`, `_cell_angle_gamma ${n(k.gamma, 4)}`,
      "_symmetry_space_group_name_H-M 'P 1'", 'loop_', '_symmetry_equiv_pos_as_xyz', "'x, y, z'",
      'loop_', '_atom_site_label', '_atom_site_type_symbol', '_atom_site_fract_x', '_atom_site_fract_y', '_atom_site_fract_z'];
    const count = {};
    for (const [el, x, y, z] of c.atoms) {
      const reps = [[x, y, z]];
      if (edges) for (let i = 0; i < 3; i++) if (per[i]) for (const r of reps.slice()) if (r[i] < 1e-3) reps.push(r.map((v, j) => (j === i ? v + 1 : v)));
      for (const r of reps) L.push(`${el}${(count[el] = (count[el] || 0) + 1)} ${el} ${n(r[0], 6)} ${n(r[1], 6)} ${n(r[2], 6)}`);
    }
    return `${L.join('\n')}\n`;
  }

  /* ---------- Öteki dosya biçimleri ---------- */
  /** POSCAR/CONTCAR (element adları 6. satırda). */
  function fromPoscar(text) {
    const L = String(text).split(/\r?\n/);
    const nums = (l) => String(l || '').trim().split(/\s+/).map(Number);
    const scale = nums(L[1])[0];
    let lat = [2, 3, 4].map((i) => nums(L[i]).slice(0, 3));
    if (!Number.isFinite(scale) || !scale || lat.some((v) => v.length !== 3 || v.some((x) => !Number.isFinite(x)))) throw new Error('POSCAR hücresi okunamadı');
    const f = scale > 0 ? scale : Math.cbrt(-scale / Math.abs(det(lat)));
    lat = lat.map((v) => v.map((x) => x * f));
    const names = String(L[5] || '').trim().split(/\s+/).map((w) => w.replace(/[_/].*$/, ''));
    const n = nums(L[6]);
    if (!names.every((w) => /^[A-Z][a-z]?$/.test(w)) || n.length !== names.length || n.some((v) => !Number.isInteger(v))) throw new Error('POSCAR element satırı okunamadı');
    let i = 7;
    if (/^\s*s/i.test(L[i])) i += 1;
    const isCart = /^\s*[ck]/i.test(L[i]);
    i += 1;
    const I = inverse(lat);
    const atoms = [];
    names.forEach((el, k) => { for (let j = 0; j < n[k]; j++, i++) {
      const v = nums(L[i]).slice(0, 3);
      if (v.length !== 3 || v.some((x) => !Number.isFinite(x))) throw new Error('POSCAR atom satırı okunamadı');
      atoms.push([el, ...(isCart ? comb(v.map((x) => x * f), I) : v)]);
    } });
    return tidy({ lattice: lat, atoms, dim: 3, title: String(L[0] || '').trim().slice(0, 60), spaceGroup: '' });
  }
  /** Hücreli XYZ: açıklama satırında Lattice="…" ve isteğe bağlı pbc="T T F". */
  function fromExtXyz(text) {
    const L = String(text).split(/\r?\n/);
    const n = parseInt(L[0], 10);
    const m = /Lattice\s*=\s*"([^"]+)"/i.exec(L[1] || '');
    if (!m) throw new Error('XYZ dosyasında hücre (Lattice) yok');
    const v = m[1].trim().split(/\s+/).map(Number);
    if (v.length !== 9 || v.some((x) => !Number.isFinite(x))) throw new Error('XYZ hücresi okunamadı');
    const pbc = /pbc\s*=\s*"([^"]+)"/i.exec(L[1] || '');
    const flag = pbc ? pbc[1].trim().split(/\s+/).map((x) => /^(t|1)/i.test(x)) : [true, true, true];
    const dim = flag[0] && flag[1] && flag[2] ? 3 : flag[0] && flag[1] ? 2 : flag[0] ? 1 : 0;
    if (!dim || flag.slice(dim).some(Boolean)) throw new Error('Periyodik yönler a, ab ya da abc olmalı');
    const atoms = L.slice(2, 2 + n).map((l) => { const w = l.trim().split(/\s+/); return [w[0].slice(0, 1).toUpperCase() + w[0].slice(1).toLowerCase(), Number(w[1]), Number(w[2]), Number(w[3])]; });
    if (!n || atoms.length !== n || atoms.some((a) => !/^[A-Z][a-z]?$/.test(a[0]) || a.slice(1).some((x) => !Number.isFinite(x)))) throw new Error('XYZ atom satırı okunamadı');
    return tidy(fromCart([v.slice(0, 3), v.slice(3, 6), v.slice(6, 9)], atoms, { dim, title: '', spaceGroup: '' }));
  }
  /** Dosya metninden yapı: CIF, hücreli XYZ ya da POSCAR (içerikten tanınır). */
  function fromText(text, name = '') {
    const t = String(text || '');
    const c = /_cell_length_a/i.test(t) ? fromCif(t) : /Lattice\s*=/i.test(t.slice(0, 4000)) ? fromExtXyz(t) : fromPoscar(t);
    if (c.atoms.length > MAX_ATOMS) throw new Error(`Hücrede ${c.atoms.length} atom var; en çok ${MAX_ATOMS}`);
    return { ...c, title: c.title || String(name).replace(/\.[^.]+$/, '') };
  }

  /* ---------- Süper hücre ---------- */
  function supercell(c, reps) {
    const r = [0, 1, 2].map((k) => (k < (c.dim || 3) ? Math.max(1, Math.round(Number(reps[k]) || 1)) : 1));
    const total = c.atoms.length * r[0] * r[1] * r[2];
    if (total > MAX_ATOMS) throw new Error(`Süper hücrede ${total} atom olur; en çok ${MAX_ATOMS}`);
    const atoms = [];
    for (let i = 0; i < r[0]; i++) for (let j = 0; j < r[1]; j++) for (let k = 0; k < r[2]; k++) for (const a of c.atoms) atoms.push([a[0], (a[1] + i) / r[0], (a[2] + j) / r[1], (a[3] + k) / r[2]]);
    return { ...c, lattice: c.lattice.map((v, k) => v.map((x) => x * r[k])), atoms };
  }

  /* ---------- İndirgeme ---------- */
  /** En kısa örgü vektörleri (yineleyen indirgeme); fixed: değişmeyecek (boşluk) yönler. */
  function reduce(L, dim = 3) {
    let B = L.map((v) => v.slice());
    const free = [0, 1, 2].slice(0, dim);
    for (let it = 0; it < 200; it++) {
      let changed = false;
      for (const i of free) {
        const others = free.filter((k) => k !== i);
        const cand = others.length === 2 ? [[1, 0], [0, 1], [1, 1], [1, -1]] : others.length === 1 ? [[1]] : [];
        for (const w of cand) {
          const u = [0, 1, 2].map((k) => others.reduce((s, o, n) => s + w[n] * B[o][k], 0));
          const m = Math.round(dot(B[i], u) / dot(u, u));
          if (!m) continue;
          const v = B[i].map((x, k) => x - m * u[k]);
          if (norm(v) < norm(B[i]) - 1e-7) { B[i] = v; changed = true; }
        }
      }
      if (!changed) break;
    }
    const s = free.map((k) => B[k]).sort((a, b) => norm(a) - norm(b));
    B = B.map((v, k) => (k < dim ? s[k] : v));
    return rightHanded(B, dim);
  }
  function rightHanded(B, dim = 3) {
    if (det(B) > 0) return B;
    return dim === 3 ? B.map(neg) : [neg(B[0]), ...B.slice(1)]; // düşük boyutta boşluk yönü korunur
  }

  /** Yapıyı kendine götüren saf ötelemeler (kesirli; ilk öğe 0). */
  function translations(c) {
    const by = {};
    for (const a of c.atoms) (by[a[0]] = by[a[0]] || []).push([a[1], a[2], a[3]]);
    const rare = Object.values(by).sort((x, y) => x.length - y.length)[0];
    const per = periodic(c);
    const out = [[0, 0, 0]];
    for (const g of rare.slice(1)) {
      const t = [0, 1, 2].map((k) => (per[k] ? wrap(g[k] - rare[0][k]) : g[k] - rare[0][k]));
      if (per.some((p, k) => !p && Math.abs(t[k]) * norm(c.lattice[k]) > TOL)) continue;
      if (maps(c, by, null, t)) out.push(t);
    }
    return out;
  }
  /** W (tamsayı, satır düzeni) ve t her atomu aynı elementten bir atoma götürüyor mu. */
  function maps(c, by, W, t) {
    for (const list of Object.values(by)) {
      for (const f of list) {
        const g = (W ? comb(f, W) : f).map((x, k) => x + t[k]);
        if (!list.some((h) => distance(c, h, g) < TOL)) return false;
      }
    }
    return true;
  }

  /** İlkel hücre (en kısa vektörlü). */
  function primitive(c) {
    const dim = c.dim || 3;
    const T = translations(tidy(c));
    const n = T.length;
    const base = tidy(c);
    if (n === 1) return relattice(base, reduce(base.lattice, dim));
    const v0 = Math.abs(det(c.lattice)) / n;
    const vac = c.lattice.slice(dim);
    const list = [];
    for (const t of T) {
      const R = (k) => (k < dim ? [-1, 0, 1] : [0]);
      for (const i of R(0)) for (const j of R(1)) for (const k of R(2)) {
        const v = comb([t[0] + i, t[1] + j, t[2] + k], c.lattice);
        if (norm(v) > 0.3) list.push(v);
      }
    }
    list.sort((x, y) => norm(x) - norm(y));
    const ok = (B) => Math.abs(Math.abs(det(B)) - v0) < 0.02 * v0;
    const lim = Math.min(list.length, 60);
    let found = null;
    const search = (pick, from) => {
      if (found) return;
      if (pick.length === dim) { const B = [...pick, ...vac]; if (ok(B)) found = B; return; }
      for (let i = from; i < lim && !found; i++) search([...pick, list[i]], i + 1);
    };
    search([], 0);
    if (!found) return base;
    return relattice(base, reduce(found, dim));
  }
  /** Aynı kristali başka (eş ya da alt örgü) hücre vektörleriyle yazar. */
  function relattice(c, B) {
    const M = mul(c.lattice, inverse(B));
    return tidy({ ...c, lattice: B, atoms: c.atoms.map((a) => [a[0], ...comb([a[1], a[2], a[3]], M)]) });
  }

  /* ---------- Örgü bakışımı ---------- */
  /** Örgüyü kendine götüren tamsayı matrisler (satır düzeni: yeni_i = Σ W_ij b_j); dim < 3'te boşluk yönü ayrı tutulur. */
  function latticeOps(B, dim = 3) {
    const G = B.map((u) => B.map((v) => dot(u, v)));
    const tol = (i, j) => 0.012 * Math.sqrt(G[i][i] * G[j][j]);
    const rows = [0, 1, 2].map((i) => {
      const out = [];
      const R = (k) => (dim === 3 || (k < dim) === (i < dim) ? [-1, 0, 1] : [0]);
      for (const a of R(0)) for (const b of R(1)) for (const c of R(2)) {
        const v = comb([a, b, c], B);
        if (Math.abs(dot(v, v) - G[i][i]) < tol(i, i)) out.push([[a, b, c], v]);
      }
      return out;
    });
    const ops = [];
    for (const r0 of rows[0]) for (const r1 of rows[1]) {
      if (Math.abs(dot(r0[1], r1[1]) - G[0][1]) > tol(0, 1)) continue;
      for (const r2 of rows[2]) {
        if (Math.abs(dot(r0[1], r2[1]) - G[0][2]) > tol(0, 2) || Math.abs(dot(r1[1], r2[1]) - G[1][2]) > tol(1, 2)) continue;
        ops.push([r0[0], r1[0], r2[0]]);
      }
    }
    return ops;
  }
  const trace = (W) => W[0][0] + W[1][1] + W[2][2];
  const orderOf = (W) => ({ 3: 1, 2: 6, 1: 4, 0: 3, '-1': 2 })[trace(W) * Math.round(det(W))];
  /** Dönme ekseni: en kısa tamsayı vektör u, u·W = u. */
  function axisOf(W) {
    const s = Math.round(det(W));
    const P = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    let Q = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const R = W.map((r) => r.map((x) => x * s));
    for (let k = 0; k < orderOf(W); k++) { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) P[i][j] += Q[i][j]; Q = mul(Q, R); }
    const v = P.find((r) => r.some((x) => Math.round(x))).map(Math.round);
    const g = gcd(gcd(v[0], v[1]), v[2]) || 1;
    const u = v.map((x) => x / g);
    const lead = u.find((x) => x);
    return lead < 0 ? u.map((x) => 0 - x) : u;
  }

  const SYSTEM_TR = { cubic: 'Kübik', hexagonal: 'Altıgen', tetragonal: 'Dörtgen', rhombohedral: 'Rombohedral', orthorhombic: 'Ortorombik', monoclinic: 'Monoklinik', triclinic: 'Triklinik' };
  const TYPE_TR = {
    CUB: 'Basit kübik', FCC: 'Yüzey merkezli kübik', BCC: 'Hacim merkezli kübik', TET: 'Basit dörtgen', BCT: 'Hacim merkezli dörtgen',
    ORC: 'Basit ortorombik', ORCF: 'Yüzey merkezli ortorombik', ORCI: 'Hacim merkezli ortorombik', ORCC: 'Taban merkezli ortorombik',
    HEX: 'Altıgen', RHL: 'Rombohedral', MCL: 'Basit monoklinik', MCLC: 'Taban merkezli monoklinik', TRI: 'Triklinik',
    SQ2: 'Kare (2B)', HEX2: 'Altıgen (2B)', REC2: 'Dikdörtgen (2B)', CRE2: 'Merkezli dikdörtgen (2B)', OBL2: 'Eğik (2B)', LIN: 'Tek boyutlu',
  };

  /** Kafes türü ve geleneksel hücre. B: ilkel örgü vektörleri. Dönüş: {type, system, conv, prim} (vektörler Å, aynı yönelim). */
  function bravais(B0) {
    const B = reduce(B0);
    const v0 = Math.abs(det(B));
    const ops = latticeOps(B).filter((W) => Math.round(det(W)) === 1);
    const axes = { 2: [], 3: [], 4: [], 6: [] };
    for (const W of ops) {
      const o = orderOf(W);
      if (o < 2) continue;
      const u = axisOf(W);
      if (!axes[o].some((x) => x.every((q, k) => q === u[k]))) axes[o].push(u);
    }
    const V = (u) => comb(u, B);
    const vectors = [];
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) for (let k = -4; k <= 4; k++) if (i || j || k) vectors.push(V([i, j, k]));
    vectors.sort((a, b) => norm(a) - norm(b));
    const inLattice = (v) => comb(v, inverse(B)).every((x) => Math.abs(near(x)) < 0.03);
    const perp = (c) => vectors.filter((v) => Math.abs(dot(v, c)) < 0.01 * norm(v) * norm(c));
    const half = (...vs) => [0, 1, 2].map((k) => vs.reduce((s, v) => s + v[k], 0) / 2);
    const ratio = (C) => Math.round(Math.abs(det(C)) / v0);
    const len = (a, b) => norm(a) - norm(b);
    const fin = (type, system, conv) => {
      const [a, b, c] = conv;
      const P = {
        FCC: () => [half(b, c), half(a, c), half(a, b)], BCC: () => [half(neg(a), b, c), half(a, neg(b), c), half(a, b, neg(c))],
        ORCC: () => [half(a, neg(b)), half(a, b), c], MCLC: () => [half(a, b), half(neg(a), b), c],
      };
      P.ORCF = P.FCC; P.ORCI = P.BCT = P.BCC;
      return { type, system, conv, prim: P[type] ? P[type]() : conv };
    };
    if (axes[4].length === 3) {
      const C = axes[4].map(V);
      return fin({ 1: 'CUB', 2: 'BCC', 4: 'FCC' }[ratio(C)], 'cubic', C);
    }
    if (axes[6].length === 1) {
      const c = V(axes[6][0]);
      const p = perp(c);
      const a = p[0];
      const b = p.find((v) => Math.abs(angle(a, v) - 120) < 1);
      return fin('HEX', 'hexagonal', [a, b, c]);
    }
    if (axes[4].length === 1) {
      const c = V(axes[4][0]);
      const p = perp(c);
      const a = p[0];
      const b = p.find((v) => Math.abs(angle(a, v) - 90) < 1);
      return fin(ratio([a, b, c]) === 2 ? 'BCT' : 'TET', 'tetragonal', [a, b, c]);
    }
    if (axes[3].length === 1) {
      const W = ops.find((w) => orderOf(w) === 3);
      const I = inverse(B);
      for (const v of vectors) {
        const u = comb(v, I).map(Math.round);
        const v1 = V(comb(u, W));
        const v2 = V(comb(comb(u, W), W));
        if (Math.abs(Math.abs(det([v, v1, v2])) - v0) < 0.02 * v0) return fin('RHL', 'rhombohedral', [v, v1, v2]);
      }
    }
    if (axes[2].length === 3) {
      let C = axes[2].map(V).sort(len);
      const r = ratio(C);
      if (r === 4) return fin('ORCF', 'orthorhombic', C);
      if (r === 2) {
        if (inLattice(half(...C))) return fin('ORCI', 'orthorhombic', C);
        const k = [0, 1, 2].find((x) => inLattice(half(...C.filter((_, y) => y !== x))));
        C = [...C.filter((_, y) => y !== k), C[k]];
        return fin('ORCC', 'orthorhombic', C);
      }
      return fin('ORC', 'orthorhombic', C);
    }
    if (axes[2].length === 1) {
      const a = V(axes[2][0]);
      const p = perp(a);
      const area = v0 * (ratio([a, p[0], p.find((v) => norm(cross(p[0], v)) > 0.05 * norm(p[0]) * norm(v))])) / norm(a);
      const pairOk = (b, c) => Math.abs(norm(cross(b, c)) - area) < 0.02 * area;
      const centred = p.find((v) => inLattice(half(a, v)));
      const b = centred || p[0];
      let c = p.find((v) => pairOk(b, v));
      if (angle(b, c) > 90) c = neg(c);
      return fin(centred ? 'MCLC' : 'MCL', 'monoclinic', [a, b, c]);
    }
    // Triklinik: ters örgü açılarının hepsi geniş ya da hepsi dar olacak biçimde
    let R = reduce(reciprocal(B));
    const signs = [[1, 1, 1], [1, 1, -1], [1, -1, 1], [-1, 1, 1]].map((s) => R.map((v, k) => v.map((x) => x * s[k])));
    const ang = (r) => [angle(r[1], r[2]), angle(r[0], r[2]), angle(r[0], r[1])];
    R = signs.find((r) => ang(r).every((x) => x >= 90 - 1e-6)) || signs.find((r) => ang(r).every((x) => x <= 90 + 1e-6)) || R;
    const obtuse = ang(R).every((x) => x >= 90 - 1e-6);
    const k = ang(R).indexOf(obtuse ? Math.min(...ang(R)) : Math.max(...ang(R)));
    R = [...R.filter((_, i) => i !== k), R[k]];
    return fin('TRI', 'triclinic', reciprocal(R));
  }

  /* ---------- Bant yolu ---------- */
  const H = 0.5;
  const Q = 0.25;
  const path = (s) => s.split('|').map((x) => x.trim().split(/\s+/));
  /** Kafes türü ve geleneksel hücreden {variant, points, path}. */
  function specialPoints(br) {
    const { type, conv, prim } = br;
    const [a, b, c] = conv.map(norm);
    const al = angle(conv[1], conv[2]) * RAD;
    const cos = Math.cos(al);
    const s2 = Math.sin(al) ** 2;
    const eq = (x, y) => Math.abs(x - y) < 1e-3 * Math.max(Math.abs(x), Math.abs(y), 1e-9);
    const mk = (variant, points, p) => ({ variant, points: { Γ: [0, 0, 0], ...points }, path: path(p) });
    if (type === 'CUB') return mk('CUB', { M: [H, H, 0], R: [H, H, H], X: [0, H, 0] }, 'Γ X M Γ R X | M R');
    if (type === 'FCC') return mk('FCC', { K: [0.375, 0.375, 0.75], L: [H, H, H], U: [0.625, Q, 0.625], W: [H, Q, 0.75], X: [H, 0, H] }, 'Γ X W K Γ L U W L K | U X');
    if (type === 'BCC') return mk('BCC', { H: [H, -H, H], P: [Q, Q, Q], N: [0, 0, H] }, 'Γ H N Γ P H | P N');
    if (type === 'TET') return mk('TET', { A: [H, H, H], M: [H, H, 0], R: [0, H, H], X: [0, H, 0], Z: [0, 0, H] }, 'Γ X M Γ Z R A Z | X R | M A');
    if (type === 'BCT') {
      if (c < a) {
        const n = (1 + c * c / (a * a)) / 4;
        return mk('BCT1', { M: [-H, H, H], N: [0, H, 0], P: [Q, Q, Q], X: [0, 0, H], Z: [n, n, -n], Z1: [-n, 1 - n, n] }, 'Γ X M Γ Z P N Z1 M | X P');
      }
      const n = (1 + a * a / (c * c)) / 4;
      const z = a * a / (2 * c * c);
      return mk('BCT2', { N: [0, H, 0], P: [Q, Q, Q], Σ: [-n, n, n], Σ1: [n, 1 - n, -n], X: [0, 0, H], Y: [-z, z, H], Y1: [H, H, -z], Z: [H, H, -H] }, 'Γ X Y Σ Γ Z Σ1 N P Y1 Z | X P');
    }
    if (type === 'ORC') return mk('ORC', { R: [H, H, H], S: [H, H, 0], T: [0, H, H], U: [H, 0, H], X: [H, 0, 0], Y: [0, H, 0], Z: [0, 0, H] }, 'Γ X S Y Γ Z U R T Z | Y T | U X | S R');
    if (type === 'ORCF') {
      const [A, B, C] = [1 / (a * a), 1 / (b * b), 1 / (c * c)];
      if (A >= B + C || eq(A, B + C)) {
        const z = (1 + B / A - C / A) / 4;
        const n = (1 + B / A + C / A) / 4;
        const pts = { A: [H, H + z, z], A1: [H, H - z, 1 - z], L: [H, H, H], T: [1, H, H], X: [0, n, n], X1: [1, 1 - n, 1 - n], Y: [H, 0, H], Z: [H, H, 0] };
        return eq(A, B + C) ? mk('ORCF3', pts, 'Γ Y T Z Γ X A1 Y | X A Z | L Γ') : mk('ORCF1', pts, 'Γ Y T Z Γ X A1 Y | T X1 | X A Z | L Γ');
      }
      const n = (1 + B / A - C / A) / 4;
      const d = (1 + A / B - C / B) / 4;
      const f = (1 + B / C - A / C) / 4;
      return mk('ORCF2', { C: [H, H - n, 1 - n], C1: [H, H + n, n], D: [H - d, H, 1 - d], D1: [H + d, H, d], L: [H, H, H], H: [1 - f, H - f, H], H1: [f, H + f, H], X: [0, H, H], Y: [H, 0, H], Z: [H, H, 0] },
        'Γ Y C D X Γ Z D1 H C | C1 Z | X H1 | H Y | L Γ');
    }
    if (type === 'ORCI') {
      const z = (1 + a * a / (c * c)) / 4;
      const n = (1 + b * b / (c * c)) / 4;
      const d = (b * b - a * a) / (4 * c * c);
      const m = (a * a + b * b) / (4 * c * c);
      return mk('ORCI', { L: [-m, m, H - d], L1: [m, -m, H + d], L2: [H - d, H + d, -m], R: [0, H, 0], S: [H, 0, 0], T: [0, 0, H], W: [Q, Q, Q], X: [-z, z, z], X1: [z, 1 - z, -z], Y: [n, -n, n], Y1: [1 - n, n, -n], Z: [H, H, -H] },
        'Γ X L T W R X1 Z Γ Y S W | L1 Y | Y1 Z');
    }
    if (type === 'ORCC') {
      const z = (1 + a * a / (b * b)) / 4;
      return mk('ORCC', { A: [z, z, H], A1: [-z, 1 - z, H], R: [0, H, H], S: [0, H, 0], T: [-H, H, H], X: [z, z, 0], X1: [-z, 1 - z, 0], Y: [-H, H, 0], Z: [0, 0, H] }, 'Γ X S R A Z Γ Y X1 A1 T Y | Z T');
    }
    if (type === 'HEX') return mk('HEX', { A: [0, 0, H], H: [1 / 3, 1 / 3, H], K: [1 / 3, 1 / 3, 0], L: [H, 0, H], M: [H, 0, 0] }, 'Γ M K Γ A L H A | L M | K H');
    if (type === 'RHL') {
      if (al < Math.PI / 2) {
        const n = (1 + 4 * cos) / (2 + 4 * cos);
        const v = 0.75 - n / 2;
        return mk('RHL1', { B: [n, H, 1 - n], B1: [H, 1 - n, n - 1], F: [H, H, 0], L: [H, 0, 0], L1: [0, 0, -H], P: [n, v, v], P1: [1 - v, 1 - v, 1 - n], P2: [v, v, n - 1], Q: [1 - v, v, 0], X: [v, 0, -v], Z: [H, H, H] },
          'Γ L B1 | B Z Γ X | Q F P1 Z | L P');
      }
      const n = 1 / (2 * Math.tan(al / 2) ** 2);
      const v = 0.75 - n / 2;
      return mk('RHL2', { F: [H, -H, 0], L: [H, 0, 0], P: [1 - v, -v, 1 - v], P1: [v, v - 1, v - 1], Q: [n, n, n], Q1: [1 - n, -n, -n], Z: [H, -H, H] }, 'Γ P Z Q Γ F P1 Q1 L Z');
    }
    if (type === 'MCL') {
      const n = (1 - b * cos / c) / (2 * s2);
      const v = H - n * c * cos / b;
      return mk('MCL', { A: [H, H, 0], C: [0, H, H], D: [H, 0, H], D1: [H, 0, -H], E: [H, H, H], H: [0, n, 1 - v], H1: [0, 1 - n, v], H2: [0, n, -v], M: [H, n, 1 - v], M1: [H, 1 - n, v], M2: [H, n, -v], X: [0, H, 0], Y: [0, 0, H], Y1: [0, 0, -H], Z: [H, 0, 0] },
        'Γ Y H C E M1 A X H1 | M D Z | Y D');
    }
    if (type === 'MCLC') {
      const R = reciprocal(prim);
      const kg = angle(R[0], R[1]);
      if (kg >= 90 - 1e-3) {
        const z = (2 - b * cos / c) / (4 * s2);
        const n = H + 2 * z * c * cos / b;
        const psi = 0.75 - a * a / (4 * b * b * s2);
        const f = psi + (0.75 - psi) * b * cos / c;
        const pts = { N: [H, 0, 0], N1: [0, -H, 0], F: [1 - z, 1 - z, 1 - n], F1: [z, z, n], F2: [-z, -z, 1 - n], I: [f, 1 - f, H], I1: [1 - f, f - 1, H], L: [H, H, H], M: [H, 0, H], X: [1 - psi, psi - 1, 0], X1: [psi, 1 - psi, 0], X2: [psi - 1, -psi, 0], Y: [H, H, 0], Y1: [-H, -H, 0], Z: [0, 0, H] };
        return eq(kg, 90) ? mk('MCLC2', pts, 'Γ Y F L I | I1 Z F1 | N Γ M') : mk('MCLC1', pts, 'Γ Y F L I | I1 Z F1 | Y X1 | X Γ N | M Γ');
      }
      const k = b * cos / c + b * b * s2 / (a * a);
      if (k <= 1 || eq(k, 1)) {
        const m = (1 + b * b / (a * a)) / 4;
        const d = b * c * cos / (2 * a * a);
        const z = m - Q + (1 - b * cos / c) / (4 * s2);
        const n = H + 2 * z * c * cos / b;
        const f = 1 + z - 2 * m;
        const psi = n - 2 * d;
        const pts = { F: [1 - f, 1 - f, 1 - psi], F1: [f, f - 1, psi], F2: [1 - f, -f, 1 - psi], H: [z, z, n], H1: [1 - z, -z, 1 - n], H2: [-z, -z, 1 - n], I: [H, -H, H], M: [H, 0, H], N: [H, 0, 0], N1: [0, -H, 0], X: [H, -H, 0], Y: [m, m, d], Y1: [1 - m, -m, -d], Y2: [-m, -m, -d], Y3: [m, m - 1, d], Z: [0, 0, H] };
        return eq(k, 1) ? mk('MCLC4', pts, 'Γ Y F H Z I | H1 Y1 X Γ N | M Γ') : mk('MCLC3', pts, 'Γ Y F H Z I F1 | H1 Y1 X Γ N | M Γ');
      }
      const z = (b * b / (a * a) + (1 - b * cos / c) / s2) / 4;
      const n = H + 2 * z * c * cos / b;
      const m = n / 2 + b * b / (4 * a * a) - b * c * cos / (2 * a * a);
      const v = 2 * m - z;
      const w = (4 * v - 1 - b * b * s2 / (a * a)) * c / (2 * b * cos);
      const d = z * c * cos / b + w / 2 - Q;
      const r = 1 - z * a * a / (b * b);
      return mk('MCLC5', { F: [v, v, w], F1: [1 - v, 1 - v, 1 - w], F2: [v, v - 1, w], H: [z, z, n], H1: [1 - z, -z, 1 - n], H2: [-z, -z, 1 - n], I: [r, 1 - r, H], I1: [1 - r, r - 1, H], L: [H, H, H], M: [H, 0, H], N: [H, 0, 0], N1: [0, -H, 0], X: [H, -H, 0], Y: [m, m, d], Y1: [1 - m, -m, -d], Y2: [-m, -m, -d], Y3: [m, m - 1, d], Z: [0, 0, H] },
        'Γ Y F L I | I1 Z H F1 | H1 Y1 X Γ N | M Γ');
    }
    const R = reciprocal(prim);
    const p = 'X Γ Y | L Γ Z | N Γ M | R Γ';
    return angle(R[0], R[1]) >= 90 - 1e-6
      ? mk('TRI1a', { L: [H, H, 0], M: [0, H, H], N: [H, 0, H], R: [H, H, H], X: [H, 0, 0], Y: [0, H, 0], Z: [0, 0, H] }, p)
      : mk('TRI1b', { L: [H, -H, 0], M: [0, 0, H], N: [-H, -H, H], R: [0, -H, H], X: [0, -H, 0], Y: [H, 0, 0], Z: [-H, 0, H] }, p);
  }

  /** Düzlem örgüsü (dim 2). */
  function planar(L0) {
    const L = reduce(L0, 2);
    let [a, b] = L;
    if (dot(a, b) > 0) b = neg(b);
    const g = angle(a, b);
    const same = Math.abs(norm(a) - norm(b)) < 0.005 * norm(a);
    const done = (type, A, B, points, p) => {
      const prim = rightHanded([A, B, L[2]], 2);
      const flip = prim[0] !== A; // a yönü çevrildiyse kesirli k'nin ilk bileşeni de çevrilir
      return { type, system: '2B', prim, conv: prim, variant: type, points: { Γ: [0, 0, 0], ...(flip ? Object.fromEntries(Object.entries(points).map(([k, v]) => [k, [0 - v[0], v[1], v[2]]])) : points) }, path: path(p) };
    };
    if (same && Math.abs(g - 120) < 0.5) return done('HEX2', a, b, { M: [H, 0, 0], K: [1 / 3, 1 / 3, 0] }, 'Γ M K Γ');
    if (same && Math.abs(g - 90) < 0.5) return done('SQ2', a, b, { X: [H, 0, 0], M: [H, H, 0] }, 'Γ X M Γ');
    if (Math.abs(g - 90) < 0.5) return done('REC2', a, b, { X: [H, 0, 0], S: [H, H, 0], Y: [0, H, 0] }, 'Γ X S Y Γ');
    // Merkezli dikdörtgen: eşit iki kenar ya da a ⟂ (a + 2b)
    const pair = same ? [a, b] : Math.abs(2 * dot(a, b) + dot(a, a)) < 0.01 * dot(a, a) ? [b, a.map((x, k) => x + b[k])] : null;
    if (pair) {
      const plus = pair[0].map((x, k) => x + pair[1][k]);
      const minus = pair[0].map((x, k) => x - pair[1][k]);
      const [A, B] = norm(plus) < norm(minus) ? pair : [pair[0], neg(pair[1])]; // kısa köşegen A + B
      const z = (1 + (Math.min(norm(plus), norm(minus)) / Math.max(norm(plus), norm(minus))) ** 2) / 4;
      return done('CRE2', A, B, { X: [z, z, 0], S: [0, H, 0], X1: [-z, 1 - z, 0], Y: [-H, H, 0] }, 'Γ X S X1 Y Γ');
    }
    return done('OBL2', a, b, { X: [H, 0, 0], S: [H, H, 0], Y: [0, H, 0] }, 'Γ X S Y Γ');
  }

  /** Standart ilkel hücre ve bant yolu: {crystal, type, variant, label, system, conv, points, path}. */
  function standard(c) {
    const dim = c.dim || 3;
    const p = primitive(c);
    let br;
    if (dim === 3) { br = bravais(p.lattice); Object.assign(br, specialPoints(br)); } else if (dim === 2) br = planar(p.lattice);
    else br = { type: 'LIN', variant: 'LIN', system: '1B', prim: p.lattice, conv: p.lattice, points: { Γ: [0, 0, 0], X: [H, 0, 0] }, path: [['Γ', 'X']] };
    const crystal = relattice(p, dim === 3 ? rightHanded(br.prim) : br.prim);
    return { crystal, type: br.type, variant: br.variant, label: TYPE_TR[br.type], system: SYSTEM_TR[br.system] || TYPE_TR[br.type], conv: br.conv, points: br.points, path: br.path };
  }
  /** Geleneksel hücre (kübik elmas için 8 atomlu hücre gibi). */
  function conventional(c) {
    if ((c.dim || 3) !== 3) return standard(c).crystal;
    const s = standard(c);
    const B = rightHanded(s.conv);
    const n = Math.max(1, Math.round(Math.abs(det(B)) / volume(s.crystal)));
    if (n === 1) return relattice(s.crystal, B);
    const atoms = [];
    const p = s.crystal;
    const I = inverse(B);
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) {
      for (const a of p.atoms) {
        const f = comb(comb([a[1] + i, a[2] + j, a[3] + k], p.lattice), I);
        if (f.every((x) => x > -1e-4 && x < 1 - 1e-4)) atoms.push([a[0], ...f]);
      }
    }
    return tidy({ ...c, lattice: B, atoms });
  }

  const pathText = (p) => p.map((s) => s.join('–')).join(' | ');
  /** 'Γ–X–W | K–Γ' ya da '0.5,0,0 – Γ' → {segments: [[{label, k}]], error}. */
  function parsePath(text, points) {
    const segments = [];
    for (const part of String(text || '').split('|')) {
      const names = part.trim().split(/\s*[–—>→]\s*|\s+-\s+|(?<=[A-Za-zΓΣ0-9])-(?=[A-Za-zΓΣ])|\s+/).filter(Boolean);
      if (!names.length) continue;
      const seg = [];
      for (const raw of names) {
        const n = /^(g|gamma|Γ)$/i.test(raw) ? 'Γ' : raw.replace(/₁/g, '1').replace(/₂/g, '2').replace(/₃/g, '3');
        const nums = raw.split(/[,;]/).map((x) => (/^-?\d+\/\d+$/.test(x) ? Number(x.split('/')[0]) / Number(x.split('/')[1]) : Number(x)));
        if (points[n]) seg.push({ label: n, k: points[n].slice() });
        else if (nums.length === 3 && nums.every(Number.isFinite)) seg.push({ label: raw, k: nums });
        else return { segments: [], error: `Bant yolunda bilinmeyen nokta: ${raw}` };
      }
      if (seg.length < 2) return { segments: [], error: 'Bant yolunun her parçasında en az iki nokta olmalı' };
      segments.push(seg);
    }
    return segments.length ? { segments, error: '' } : { segments, error: 'Bant yolu boş' };
  }

  /* ---------- Kristalin nokta grubu ---------- */
  const PG = { // [-1, m, -4, -3, -6 | 2, 3, 4, 6] işlem sayıları
    '1': '00000|0000', '-1': '10000|0000', '2': '00000|1000', m: '01000|0000', '2/m': '11000|1000', '222': '00000|3000', mm2: '02000|1000', mmm: '13000|3000',
    '4': '00000|1020', '-4': '00200|1000', '4/m': '11200|1020', '422': '00000|5020', '4mm': '04000|1020', '-42m': '02200|3000', '4/mmm': '15200|5020',
    '3': '00000|0200', '-3': '10020|0200', '32': '00000|3200', '3m': '03000|0200', '-3m': '13020|3200',
    '6': '00000|1202', '-6': '01002|0200', '6/m': '11022|1202', '622': '00000|7202', '6mm': '06000|1202', '-6m2': '04002|3200', '6/mmm': '17022|7202',
    '23': '00000|3800', 'm-3': '13080|3800', '432': '00000|9860', '-43m': '06600|3800', 'm-3m': '19680|9860',
  };
  const PG_BY = Object.fromEntries(Object.entries(PG).map(([k, v]) => [v, k]));
  /** {order, pointGroup, centro}: ilkel hücrede yapıyı kendine götüren işlemler. */
  function symmetry(c) {
    const p = primitive(c);
    const by = {};
    for (const a of p.atoms) (by[a[0]] = by[a[0]] || []).push([a[1], a[2], a[3]]);
    const rare = Object.values(by).sort((x, y) => x.length - y.length)[0];
    const n = { '-1': 0, m: 0, '-4': 0, '-3': 0, '-6': 0, 2: 0, 3: 0, 4: 0, 6: 0 };
    let order = 0;
    for (const W of latticeOps(p.lattice, p.dim || 3)) {
      const f0 = comb(rare[0], W);
      if (!rare.some((g) => { const t = g.map((x, k) => x - f0[k]); return maps(p, by, W, t); })) continue;
      order += 1;
      const s = Math.round(det(W));
      const o = orderOf(W);
      if (s === 1) { if (o > 1) n[o] += 1; } else n[{ 1: '-1', 2: 'm', 3: '-3', 4: '-4', 6: '-6' }[o]] += 1;
    }
    const key = `${n['-1']}${n.m}${n['-4']}${n['-3']}${n['-6']}|${n[2]}${n[3]}${n[4]}${n[6]}`;
    return { order, pointGroup: PG_BY[key] || '', centro: n['-1'] > 0 };
  }

  /* ---------- Hazır yapılar ---------- */
  const PROTOTYPES = [
    { key: 'diamond', label: 'Elmas (C, Si, Ge)', dim: 3, els: ['Si'], a: 5.431, sg: 'Fd-3m', cell: (a) => [[0, a / 2, a / 2], [a / 2, 0, a / 2], [a / 2, a / 2, 0]], sites: [[0, 0, 0, 0], [0, 0.25, 0.25, 0.25]] },
    { key: 'zincblende', label: 'Çinko sülfür (GaAs, ZnS)', dim: 3, els: ['Ga', 'As'], a: 5.653, sg: 'F-43m', cell: (a) => [[0, a / 2, a / 2], [a / 2, 0, a / 2], [a / 2, a / 2, 0]], sites: [[0, 0, 0, 0], [1, 0.25, 0.25, 0.25]] },
    { key: 'rocksalt', label: 'Kaya tuzu (NaCl, LiF, MgO)', dim: 3, els: ['Li', 'F'], a: 4.026, sg: 'Fm-3m', cell: (a) => [[0, a / 2, a / 2], [a / 2, 0, a / 2], [a / 2, a / 2, 0]], sites: [[0, 0, 0, 0], [1, 0.5, 0.5, 0.5]] },
    { key: 'cscl', label: 'Sezyum klorür (CsCl)', dim: 3, els: ['Cs', 'Cl'], a: 4.123, sg: 'Pm-3m', cell: (a) => [[a, 0, 0], [0, a, 0], [0, 0, a]], sites: [[0, 0, 0, 0], [1, 0.5, 0.5, 0.5]] },
    { key: 'fcc', label: 'Yüzey merkezli kübik (Al, Cu)', dim: 3, els: ['Al'], a: 4.05, sg: 'Fm-3m', cell: (a) => [[0, a / 2, a / 2], [a / 2, 0, a / 2], [a / 2, a / 2, 0]], sites: [[0, 0, 0, 0]] },
    { key: 'bcc', label: 'Hacim merkezli kübik (Na, Fe)', dim: 3, els: ['Na'], a: 4.291, sg: 'Im-3m', cell: (a) => [[-a / 2, a / 2, a / 2], [a / 2, -a / 2, a / 2], [a / 2, a / 2, -a / 2]], sites: [[0, 0, 0, 0]] },
    { key: 'hcp', label: 'Sıkı altıgen (Mg, Ti)', dim: 3, els: ['Mg'], a: 3.209, c: 5.211, sg: 'P6_3/mmc', cell: (a, c) => [[a, 0, 0], [-a / 2, a * Math.sqrt(3) / 2, 0], [0, 0, c]], sites: [[0, 1 / 3, 2 / 3, 0.25], [0, 2 / 3, 1 / 3, 0.75]] },
    { key: 'wurtzite', label: 'Vurtzit (ZnO, GaN)', dim: 3, els: ['Zn', 'O'], a: 3.25, c: 5.207, sg: 'P6_3mc', cell: (a, c) => [[a, 0, 0], [-a / 2, a * Math.sqrt(3) / 2, 0], [0, 0, c]], sites: [[0, 1 / 3, 2 / 3, 0], [0, 2 / 3, 1 / 3, 0.5], [1, 1 / 3, 2 / 3, 0.382], [1, 2 / 3, 1 / 3, 0.882]] },
    { key: 'perovskite', label: 'Perovskit (SrTiO₃)', dim: 3, els: ['Sr', 'Ti', 'O'], a: 3.905, sg: 'Pm-3m', cell: (a) => [[a, 0, 0], [0, a, 0], [0, 0, a]], sites: [[0, 0, 0, 0], [1, 0.5, 0.5, 0.5], [2, 0.5, 0.5, 0], [2, 0.5, 0, 0.5], [2, 0, 0.5, 0.5]] },
    { key: 'fluorite', label: 'Florit (CaF₂)', dim: 3, els: ['Ca', 'F'], a: 5.463, sg: 'Fm-3m', cell: (a) => [[0, a / 2, a / 2], [a / 2, 0, a / 2], [a / 2, a / 2, 0]], sites: [[0, 0, 0, 0], [1, 0.25, 0.25, 0.25], [1, 0.75, 0.75, 0.75]] },
    { key: 'rutile', label: 'Rutil (TiO₂)', dim: 3, els: ['Ti', 'O'], a: 4.594, c: 2.959, sg: 'P4_2/mnm', cell: (a, c) => [[a, 0, 0], [0, a, 0], [0, 0, c]], sites: [[0, 0, 0, 0], [0, 0.5, 0.5, 0.5], [1, 0.305, 0.305, 0], [1, 0.695, 0.695, 0], [1, 0.195, 0.805, 0.5], [1, 0.805, 0.195, 0.5]] },
    { key: 'graphene', label: 'Grafen (tek katman)', dim: 2, els: ['C'], a: 2.461, c: 15, cell: (a, c) => [[a, 0, 0], [-a / 2, a * Math.sqrt(3) / 2, 0], [0, 0, c]], sites: [[0, 1 / 3, 2 / 3, 0.5], [0, 2 / 3, 1 / 3, 0.5]] },
    { key: 'hbn', label: 'Altıgen bor nitrür (tek katman)', dim: 2, els: ['B', 'N'], a: 2.504, c: 15, cell: (a, c) => [[a, 0, 0], [-a / 2, a * Math.sqrt(3) / 2, 0], [0, 0, c]], sites: [[0, 1 / 3, 2 / 3, 0.5], [1, 2 / 3, 1 / 3, 0.5]] },
    { key: 'mos2', label: 'MoS₂ (tek katman)', dim: 2, els: ['Mo', 'S'], a: 3.16, c: 18, cell: (a, c) => [[a, 0, 0], [-a / 2, a * Math.sqrt(3) / 2, 0], [0, 0, c]], sites: [[0, 1 / 3, 2 / 3, 0.5], [1, 2 / 3, 1 / 3, 'z+'], [1, 2 / 3, 1 / 3, 'z-']], half: 1.56 },
  ];
  const PROTOTYPE = Object.fromEntries(PROTOTYPES.map((p) => [p.key, p]));
  /** Hazır yapıdan ilkel hücre. els: element listesi, a/c: örgü sabitleri (Å; c dim 2'de boşluk dahil hücre yüksekliği). */
  function prototype(key, { els, a, c } = {}) {
    const p = PROTOTYPE[key];
    if (!p) throw new Error('Bilinmeyen kristal yapısı');
    const A = Number(a) || p.a;
    const C = Number(c) || (p.c ? (p.dim === 3 ? p.c * (A / p.a) : p.c) : 0);
    if (!(A > 1 && A < 100) || (p.c && !(C > 1 && C < 200))) throw new Error('Örgü sabiti 1–100 Å arasında olmalı');
    const E = p.els.map((e, i) => (els && els[i]) || e);
    const z = (v) => (v === 'z+' ? 0.5 + p.half / C : v === 'z-' ? 0.5 - p.half / C : v);
    return { lattice: p.cell(A, C), atoms: p.sites.map((s) => [E[s[0]], s[1], s[2], z(s[3])]), dim: p.dim, title: formula(p.sites.map((s) => [E[s[0]]])), spaceGroup: p.sg || '' };
  }
  function formula(atoms) {
    const n = {};
    for (const a of atoms) n[a[0]] = (n[a[0]] || 0) + 1;
    const g = Object.values(n).reduce(gcd, 0) || 1;
    return Object.entries(n).map(([e, k]) => e + (k / g > 1 ? k / g : '')).join('');
  }

  /**
   * (n, m) nanotüp. bond: bağ uzunluğu (Å), cells: öteleme hücresi sayısı, els: ['C','C'] ya da ['B','N'],
   * vacuum: tüpler arası boşluk. Dönüş dim 1 kristal (eksen a = x yönü) + {radius, period, nAtoms, metallic}.
   */
  function nanotube(n, m, { bond = 1.42, cells = 1, els = ['C', 'C'], vacuum = 12, caps = false } = {}) {
    n = Math.round(n); m = Math.round(m); cells = Math.max(1, Math.round(cells));
    if (!(n >= 1 && m >= 0 && n >= m && n + m >= 3 && n <= 60)) throw new Error('Nanotüp için n ≥ m ≥ 0, n + m ≥ 3 ve n ≤ 60 olmalı');
    const a0 = bond * Math.sqrt(3);
    const a1 = [a0 * Math.sqrt(3) / 2, a0 / 2];
    const a2 = [a0 * Math.sqrt(3) / 2, -a0 / 2];
    const Ch = [n * a1[0] + m * a2[0], n * a1[1] + m * a2[1]];
    const L = Math.hypot(...Ch);
    const d = gcd(2 * n + m, 2 * m + n);
    const t1 = (2 * m + n) / d;
    const t2 = -(2 * n + m) / d;
    const T = [t1 * a1[0] + t2 * a2[0], t1 * a1[1] + t2 * a2[1]];
    const period = Math.hypot(...T);
    const N = (2 * (n * n + n * m + m * m)) / d; // altıgen sayısı
    if (2 * N * cells > MAX_ATOMS) throw new Error(`Nanotüpte ${2 * N * cells} atom olur; en çok ${MAX_ATOMS}`);
    const R = L / (2 * Math.PI);
    const uc = [];
    const lim = n + Math.abs(t1) + m + Math.abs(t2) + 2;
    for (let i = -lim; i <= lim; i++) for (let j = -lim; j <= lim; j++) for (let s = 0; s < 2; s++) {
      const p = [i * a1[0] + j * a2[0] + (s ? (a1[0] + a2[0]) / 3 : 0), i * a1[1] + j * a2[1] + (s ? (a1[1] + a2[1]) / 3 : 0)];
      const u = (p[0] * Ch[0] + p[1] * Ch[1]) / (L * L);
      const v = (p[0] * T[0] + p[1] * T[1]) / (period * period);
      if (u > -1e-7 && u < 1 - 1e-7 && v > -1e-7 && v < 1 - 1e-7) uc.push([els[s], Math.max(0, v), 2 * Math.PI * u]);
    }
    if (uc.length !== 2 * N) throw new Error('Nanotüp kurulamadı');
    const W = 2 * R + Math.max(3, vacuum);
    const len = period * cells;
    const xyz = [];
    for (let k = 0; k < cells; k++) for (const [e, v, th] of uc) xyz.push([e, (v + k) * period, W / 2 + R * Math.cos(th), W / 2 + R * Math.sin(th)]);
    const info = { radius: R, period, nAtoms: xyz.length, metallic: (n - m) % 3 === 0, title: `(${n},${m}) nanotüp` };
    if (caps) return { ...info, atoms: capTube(xyz, bond, W / 2) };
    return { ...fromCart([[len, 0, 0], [0, W, 0], [0, 0, W]], xyz, { dim: 1, title: info.title }), ...info };
  }
  /** Açık uçlardaki eksik komşular hidrojenle doyurulur (sonlu tüp). */
  function capTube(xyz, bond, mid) {
    const out = xyz.map((a) => a.slice());
    const drop = new Set();
    const nb = (i) => xyz.map((_, j) => j).filter((j) => j !== i && !drop.has(j) && Math.hypot(xyz[i][1] - xyz[j][1], xyz[i][2] - xyz[j][2], xyz[i][3] - xyz[j][3]) < bond * 1.25);
    for (let round = 0; round < 3; round++) xyz.forEach((_, i) => { if (!drop.has(i) && nb(i).length < 2) drop.add(i); });
    const H1 = [];
    xyz.forEach((a, i) => {
      if (drop.has(i)) return;
      const k = nb(i);
      if (k.length !== 2) return;
      const v = [1, 2, 3].map((c) => 2 * a[c] - xyz[k[0]][c] - xyz[k[1]][c]);
      const r = Math.hypot(...v) || 1;
      H1.push(['H', a[1] + (1.09 * v[0]) / r, a[2] + (1.09 * v[1]) / r, a[3] + (1.09 * v[2]) / r]);
    });
    const all = [...out.filter((_, i) => !drop.has(i)), ...H1];
    const x0 = all.reduce((s, a) => s + a[1], 0) / all.length;
    return all.map(([e, x, y, z]) => [e, x - x0, y - mid, z - mid]);
  }

  /** Yoğunluk (g/cm³); masses: {element: amu}. */
  function density(c, masses) {
    const m = c.atoms.reduce((s, a) => s + (masses[a[0]] || 0), 0);
    return (m * 1.66053906660) / volume(c);
  }
  /** Hücre çizgileri: 12 kenarın [uç, uç] kartezyen çiftleri. */
  function edges(L) {
    const P = (i, j, k) => comb([i, j, k], L);
    const out = [];
    for (const [i, j] of [[0, 0], [0, 1], [1, 0], [1, 1]]) out.push([P(0, i, j), P(1, i, j)], [P(i, 0, j), P(i, 1, j)], [P(i, j, 0), P(i, j, 1)]);
    return out;
  }

  M3D.Crystal = {
    latticeOf, cellOf, volume, density, reciprocal, inverse, det, comb, cart, fromCart, tidy, distance, fromCif, toCif, fromPoscar, fromExtXyz, fromText, supercell, reduce, primitive, conventional, standard,
    bravais, specialPoints, latticeOps, symmetry, parsePath, pathText, PROTOTYPES, prototype, nanotube, edges, formula, TYPE_TR, SYSTEM_TR, MAX_ATOMS,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Crystal;
})(typeof window !== 'undefined' ? window : globalThis);
