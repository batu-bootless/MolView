/* Nokta grubu tespiti, simetrileştirme ve titreşim modu simetri etiketleri.
 *
 * Yöntem: kütle merkezine taşınır; aday dönme eksenleri (asal eksenler, atom vektörleri, aynı kabuktaki
 * atom çiftlerinin orta noktaları, komşu üçlülerin düzlem normalleri) ve aday ayna düzlemleri (asal eksenler,
 * aynı kabuktaki atom çiftlerinin farkları) toleranslı olarak sınanır; bulunan işlemlerden Schoenflies
 * akış şemasıyla grup belirlenir. Simetrileştirme grup işlemleri üzerinden ortalamadır.
 * Atomlar: [{el|elem|symbol, x, y, z}] ya da [[el, x, y, z]] (Å).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const TH = () => M3D.Thermo || (typeof require === 'function' ? require('./thermo.js') : null);

  /* ---------- küçük doğrusal cebir ---------- */
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => Math.sqrt(dot(a, a));
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const unit = (a) => { const n = norm(a); return n > 1e-12 ? [a[0] / n, a[1] / n, a[2] / n] : null; };
  const apply = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  const mul = (a, b) => {
    const r = new Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
    return r;
  };
  const transpose = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
  const det3 = (m) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const frob = (a, b) => { let s = 0; for (let i = 0; i < 9; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); };

  function rotation(u, theta) {
    const c = Math.cos(theta), s = Math.sin(theta), t = 1 - c;
    const [x, y, z] = u;
    return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
  }
  function reflection(n) {
    const [x, y, z] = n;
    return [1 - 2 * x * x, -2 * x * y, -2 * x * z, -2 * x * y, 1 - 2 * y * y, -2 * y * z, -2 * x * z, -2 * y * z, 1 - 2 * z * z];
  }
  const improper = (u, n) => mul(reflection(u), rotation(u, (2 * Math.PI) / n));
  const INV = [-1, 0, 0, 0, -1, 0, 0, 0, -1];

  /** 3×3 simetrik matris için Jacobi özdeğer çözümü; özdeğerler artan sırada. */
  function eigSym3(A) {
    const a = A.slice();
    let v = I3.slice();
    for (let sweep = 0; sweep < 50; sweep++) {
      let off = a[1] * a[1] + a[2] * a[2] + a[5] * a[5];
      if (off < 1e-22) break;
      for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
        const apq = a[p * 3 + q];
        if (Math.abs(apq) < 1e-15) continue;
        const app = a[p * 3 + p], aqq = a[q * 3 + q];
        const th = (aqq - app) / (2 * apq);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1), s = t * c;
        const J = I3.slice();
        J[p * 3 + p] = c; J[q * 3 + q] = c; J[p * 3 + q] = s; J[q * 3 + p] = -s;
        const na = mul(mul(transpose(J), a), J);
        for (let i = 0; i < 9; i++) a[i] = na[i];
        v = mul(v, J);
      }
    }
    const vals = [a[0], a[4], a[8]];
    const vecs = [0, 1, 2].map((k) => [v[k], v[3 + k], v[6 + k]]);
    const idx = [0, 1, 2].sort((i, j) => vals[i] - vals[j]);
    return { values: idx.map((i) => vals[i]), vectors: idx.map((i) => vecs[i]) };
  }

  /* ---------- atomlar ---------- */
  function normAtoms(atoms) {
    return (atoms || []).map((a) => {
      if (Array.isArray(a)) return { el: String(a[0]), r: [Number(a[1]), Number(a[2]), Number(a[3])] };
      return { el: String(a.el || a.elem || a.symbol || a.element || 'X'), r: [Number(a.x), Number(a.y), Number(a.z)] };
    }).map((a) => ({ el: a.el.charAt(0).toUpperCase() + a.el.slice(1).toLowerCase(), r: a.r }));
  }
  function massesOf(els) {
    const th = TH();
    try { if (th && th.massesFor) return th.massesFor(els); } catch { /* bilinmeyen öğe */ }
    return els.map(() => 1);
  }

  /** Öğe ve merkeze uzaklığa göre sıralı kabuklar: işlem uzaklığı korur, eşleme yalnızca aynı kabukta aranır. */
  function makeMatcher(els, pos, tol) {
    const byEl = new Map();
    pos.forEach((p, i) => {
      if (!byEl.has(els[i])) byEl.set(els[i], []);
      byEl.get(els[i]).push({ i, d: norm(p) });
    });
    for (const list of byEl.values()) list.sort((a, b) => a.d - b.d);
    /** p'ye tol içinde en yakın aynı öğeli atom; yoksa -1 */
    function find(el, p) {
      const list = byEl.get(el);
      if (!list) return -1;
      const d = norm(p);
      let lo = 0, hi = list.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].d < d - tol) lo = m + 1; else hi = m; }
      let best = -1, bd = tol;
      for (let k = lo; k < list.length && list[k].d <= d + tol; k++) {
        const q = pos[list[k].i];
        const dd = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
        if (dd <= bd) { bd = dd; best = list[k].i; }
      }
      return best;
    }
    /** İşlem simetri işlemiyse permütasyon dizisi, değilse null */
    function perm(m) {
      const out = new Array(pos.length);
      const used = new Uint8Array(pos.length);
      for (let i = 0; i < pos.length; i++) {
        const j = find(els[i], apply(m, pos[i]));
        if (j < 0 || used[j]) return null;
        used[j] = 1;
        out[i] = j;
      }
      return out;
    }
    return { find, perm, byEl };
  }

  /** Yönü işaretten bağımsız tekilleştiren eksen toplayıcı (yakın adaylar ağırlıklı ortalanır). */
  function axisSet(cosTol) {
    const list = [];
    return {
      add(v, w = 1) {
        let u = unit(v);
        if (!u) return;
        for (const a of list) {
          const d = dot(a.u, u);
          if (Math.abs(d) > cosTol) {
            const s = d < 0 ? -1 : 1;
            a.sum = [a.sum[0] + s * u[0] * w, a.sum[1] + s * u[1] * w, a.sum[2] + s * u[2] * w];
            a.u = unit(a.sum);
            return;
          }
        }
        list.push({ u, sum: u.map((x) => x * w) });
      },
      get list() { return list.map((a) => a.u); },
    };
  }

  /* ---------- tespit ---------- */
  const ORDER_MAX = 8;
  const GROUP_ORDER = (g) => {
    const fixed = { C1: 1, Cs: 2, Ci: 2, T: 12, Td: 24, Th: 24, O: 24, Oh: 48, I: 60, Ih: 120 };
    if (fixed[g] != null) return fixed[g];
    const m = /^([CDS])(\d+)([hvd]?)$/.exec(g);
    if (!m) return null;
    const n = +m[2];
    if (m[1] === 'S') return n;
    if (m[1] === 'C') return m[3] ? 2 * n : n;
    return m[3] ? 4 * n : 2 * n;
  };

  /**
   * Nokta grubu. opts: {tol (Å, 0.1)}.
   * Döner: {group, order, sigma, center, ops:[{m, kind, axis, n, perm}], linear, atoms, axes:{main}}
   */
  function detect(atomsIn, opts = {}) {
    const tol = opts.tol != null ? Number(opts.tol) : 0.1;
    const atoms = normAtoms(atomsIn);
    const N = atoms.length;
    const els = atoms.map((a) => a.el);
    if (!N) return { group: 'C1', order: 1, sigma: 1, ops: [], center: [0, 0, 0], linear: false };
    const mass = massesOf(els);
    const M = mass.reduce((s, x) => s + x, 0);
    const center = [0, 1, 2].map((k) => atoms.reduce((s, a, i) => s + mass[i] * a.r[k], 0) / M);
    const pos = atoms.map((a) => sub(a.r, center));
    if (N === 1) return { group: 'Kh', order: Infinity, sigma: 1, ops: [], center, linear: false, pos, els };

    // eylemsizlik tensörü
    const I = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    pos.forEach((p, i) => {
      const m = mass[i], r2 = dot(p, p);
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) I[a * 3 + b] += m * ((a === b ? r2 : 0) - p[a] * p[b]);
    });
    const eig = eigSym3(I);
    const match = makeMatcher(els, pos, tol);
    const ops = [];
    const pushOp = (m, kind, axis, n) => {
      const p = match.perm(m);
      if (p) ops.push({ m, kind, axis, n, perm: p });
      return !!p;
    };
    const hasInv = !!match.perm(INV);

    // doğrusal mı? (bütün atomlar asal eksen üzerinde)
    const ax0 = eig.vectors[0];
    const linear = pos.every((p) => norm(cross(p, ax0)) < tol);
    if (linear) {
      const group = hasInv ? 'D∞h' : 'C∞v';
      return { group, order: Infinity, sigma: hasInv ? 2 : 1, ops: [], center, linear: true, axes: { main: ax0 }, pos, els, perms: [] };
    }

    // aday eksenler
    const maxR = Math.max(...pos.map(norm), 1e-6);
    const axes = axisSet(0.9995);
    // asal eksenler yalnızca dejenere değilse anlamlıdır (küresel/simetrik topaçta keyfi yöndedir)
    const ev = eig.values, scale = Math.max(Math.abs(ev[2]), 1e-9);
    const distinct = [0, 1, 2].filter((k) => [0, 1, 2].every((m) => m === k || Math.abs(ev[m] - ev[k]) > 1e-3 * scale));
    distinct.forEach((k) => axes.add(eig.vectors[k]));
    pos.forEach((p) => { if (norm(p) > tol) axes.add(p); });
    const shellPairs = [];
    for (const list of match.byEl.values()) {
      for (let a = 0; a < list.length; a++) {
        for (let b = a + 1; b < list.length && list[b].d - list[a].d <= tol; b++) {
          shellPairs.push([list[a].i, list[b].i]);
          if (shellPairs.length > 40000) break;
        }
      }
    }
    for (const [i, j] of shellPairs) {
      const mid = [(pos[i][0] + pos[j][0]) / 2, (pos[i][1] + pos[j][1]) / 2, (pos[i][2] + pos[j][2]) / 2];
      if (norm(mid) > tol / 2) axes.add(mid);
    }
    // komşu üçlülerin normalleri (beşli/üçlü halka merkezlerinden geçen eksenler)
    for (const list of match.byEl.values()) {
      if (list.length < 3) continue;
      for (let a = 0; a < list.length; a++) {
        const pa = pos[list[a].i];
        const near = [];
        for (let b = 0; b < list.length; b++) {
          if (b === a || Math.abs(list[b].d - list[a].d) > tol) continue;
          near.push({ i: list[b].i, d: norm(sub(pos[list[b].i], pa)) });
        }
        near.sort((x, y) => x.d - y.d);
        const k = near.slice(0, 4);
        for (let x = 0; x < k.length; x++) for (let y = x + 1; y < k.length; y++) {
          const nrm = cross(sub(pos[k[x].i], pa), sub(pos[k[y].i], pa));
          if (norm(nrm) > 1e-6) axes.add(nrm);
        }
      }
    }

    // dönme eksenleri ve mertebeleri
    const rot = [];
    for (const u of axes.list) {
      for (let n = ORDER_MAX; n >= 2; n--) {
        if (match.perm(rotation(u, (2 * Math.PI) / n))) { rot.push({ u, n }); break; }
      }
    }
    // aday düzlemler
    const planes = axisSet(0.9995);
    distinct.forEach((k) => planes.add(eig.vectors[k]));
    rot.forEach((r) => planes.add(r.u));
    for (const [i, j] of shellPairs) planes.add(sub(pos[i], pos[j]));
    const mirrors = planes.list.filter((nv) => match.perm(reflection(nv)));

    // ana eksen
    const nmax = rot.reduce((m, r) => Math.max(m, r.n), 1);
    let group, main = null;
    const c3 = rot.filter((r) => r.n === 3 || r.n === 6).length;
    if (c3 >= 2) {
      // kübik / ikosahedral
      if (rot.some((r) => r.n === 5)) group = hasInv ? 'Ih' : 'I';
      else if (rot.some((r) => r.n === 4)) group = hasInv ? 'Oh' : 'O';
      else group = hasInv ? 'Th' : mirrors.length >= 6 ? 'Td' : 'T';
      main = (rot.find((r) => r.n === 5) || rot.find((r) => r.n === 4) || rot.find((r) => r.n === 3) || rot[0]).u;
    } else if (nmax === 1) {
      group = mirrors.length ? 'Cs' : hasInv ? 'Ci' : 'C1';
      if (mirrors.length) main = mirrors[0];
    } else {
      // en yüksek mertebeli eksen; C2 mertebesinde, öteki C2'lere dik olan seçilir (D2 ailesinde fark etmez)
      const cands = rot.filter((r) => r.n === nmax);
      let pick = cands[0];
      if (nmax === 2 && cands.length > 1) {
        // en çok atomdan geçen C2'yi ana eksen yap (Mulliken: z en çok atomdan geçer)
        const onAxis = (u) => pos.filter((p) => norm(cross(p, u)) < tol).length;
        pick = cands.slice().sort((a, b) => onAxis(b.u) - onAxis(a.u))[0];
      }
      main = pick.u;
      const n = nmax;
      const perpC2 = rot.filter((r) => r.n % 2 === 0 && Math.abs(dot(r.u, main)) < 0.05).length;
      const sigmaH = mirrors.some((m) => Math.abs(dot(m, main)) > 0.995);
      const sigmaV = mirrors.filter((m) => Math.abs(dot(m, main)) < 0.05).length;
      if (perpC2 >= (n === 2 ? 2 : 1)) {
        group = sigmaH ? `D${n}h` : sigmaV >= n ? `D${n}d` : `D${n}`;
      } else if (sigmaH) group = `C${n}h`;
      else if (sigmaV >= 1) group = `C${n}v`;
      else if (match.perm(improper(main, 2 * n))) group = `S${2 * n}`;
      else group = `C${n}`;
    }

    // grup işlemlerinin tamamı (kapanış)
    const gens = [I3];
    rot.forEach((r) => { for (let k = 1; k < r.n; k++) gens.push(rotation(r.u, (2 * Math.PI * k) / r.n)); });
    mirrors.forEach((m) => gens.push(reflection(m)));
    if (hasInv) gens.push(INV);
    if (/^S\d+$/.test(group) && main) {
      const n2 = parseInt(group.slice(1), 10);
      for (let k = 1; k < n2; k++) gens.push(mul(k % 2 ? reflection(main) : I3, rotation(main, (2 * Math.PI * k) / n2)));
    }
    const full = closure(gens, GROUP_ORDER(group) || 120);
    for (const m of full) {
      const p = match.perm(m);
      if (p) ops.push({ m, perm: p, ...describe(m) });
    }
    const sigma = TH() ? TH().symmetryNumber(group) : 1;
    return { group, order: GROUP_ORDER(group), sigma, ops, center, linear: false, axes: { main, principal: eig.vectors }, pos, els, tol, mirrors: mirrors.length, rotations: rot };
  }

  function closure(gens, limit) {
    const out = [];
    const has = (m) => out.some((o) => frob(o, m) < 0.05);
    for (const g of gens) if (!has(g)) out.push(g);
    let grew = true;
    while (grew && out.length <= limit * 2) {
      grew = false;
      const n = out.length;
      for (let i = 0; i < n && out.length <= limit * 2; i++) {
        for (let j = 0; j < n; j++) {
          const p = mul(out[i], out[j]);
          if (!has(p)) { out.push(p); grew = true; }
        }
      }
    }
    return out;
  }

  /** İşlemin türü: det, dönme açısı (derece), eksen (dönme ekseni ya da ayna normali) */
  function describe(m) {
    const d = det3(m) > 0 ? 1 : -1;
    const tr = m[0] + m[4] + m[8];
    const c = Math.max(-1, Math.min(1, (tr - d) / 2)); // proper: 1+2cosθ ; improper: -1+2cosθ
    const theta = Math.round((Math.acos(c) * 180) / Math.PI);
    // eksen: proper için (m - mᵀ) ya da (m + I) özvektörü; improper için -m'nin ekseni
    const R = d > 0 ? m : m.map((x) => -x);
    let axis = [R[7] - R[5], R[2] - R[6], R[3] - R[1]];
    if (norm(axis) < 1e-6) {
      // θ = 0 ya da 180°: (R + I)/2 sütunlarından en büyüğü
      const S = [R[0] + 1, R[1], R[2], R[3], R[4] + 1, R[5], R[6], R[7], R[8] + 1];
      const cols = [[S[0], S[3], S[6]], [S[1], S[4], S[7]], [S[2], S[5], S[8]]];
      axis = cols.sort((a, b) => norm(b) - norm(a))[0];
    }
    // θ, S_n açısıdır (σ: 0°, i: 180°, S4: 90°, S6: 60°, S3: 120°)
    const kind = d > 0 ? (theta === 0 ? 'E' : 'C') : theta === 180 ? 'i' : theta === 0 ? 'σ' : 'S';
    return { det: d, theta, kind, axis: unit(axis) || [0, 0, 1] };
  }

  /* ---------- simetrileştirme ---------- */
  /**
   * Geometriyi bulunan grubun işlemleri üzerinden ortalayarak tam simetrik yapar.
   * Döner: {atoms ([{el,x,y,z}] girdi sırasıyla), group, rmsd (Å), maxShift}
   */
  function symmetrize(atomsIn, opts = {}) {
    const tol = opts.tol != null ? Number(opts.tol) : 0.1;
    const orig = normAtoms(atomsIn);
    let cur = orig.map((a) => a.r.slice());
    let info = null;
    const els = orig.map((a) => a.el);
    for (let it = 0; it < 6; it++) {
      info = detect(cur.map((r, i) => [els[i], ...r]), { tol: it === 0 ? tol : Math.min(tol, 0.05) + 1e-3 });
      if (info.linear) {
        const u = info.axes.main;
        cur = info.pos.map((p) => { const s = dot(p, u); return [s * u[0] + info.center[0], s * u[1] + info.center[1], s * u[2] + info.center[2]]; });
        break;
      }
      const ops = info.ops;
      if (!ops.length) break;
      const pos = info.pos;
      const next = pos.map(() => [0, 0, 0]);
      for (const op of ops) {
        const mt = transpose(op.m);
        for (let i = 0; i < pos.length; i++) {
          const q = apply(mt, pos[op.perm[i]]);
          next[i][0] += q[0]; next[i][1] += q[1]; next[i][2] += q[2];
        }
      }
      const k = ops.length;
      let change = 0;
      cur = next.map((p, i) => {
        const r = [p[0] / k + info.center[0], p[1] / k + info.center[1], p[2] / k + info.center[2]];
        change = Math.max(change, norm(sub(r, cur[i])));
        return r;
      });
      if (change < 1e-10) break;
    }
    let ss = 0, mx = 0;
    cur.forEach((r, i) => { const d = norm(sub(r, orig[i].r)); ss += d * d; mx = Math.max(mx, d); });
    return {
      atoms: cur.map((r, i) => ({ el: els[i], x: r[0], y: r[1], z: r[2] })),
      group: info ? info.group : 'C1',
      rmsd: Math.sqrt(ss / Math.max(1, cur.length)),
      maxShift: mx,
    };
  }

  /** Geometrinin grup işlemlerinden en büyük sapması (Å): tam simetrikte ≈ 0 */
  function deviation(atomsIn, info) {
    const atoms = normAtoms(atomsIn);
    const g = info || detect(atoms.map((a) => [a.el, ...a.r]));
    if (!g.ops || !g.ops.length) return 0;
    let mx = 0;
    for (const op of g.ops) {
      for (let i = 0; i < g.pos.length; i++) mx = Math.max(mx, norm(sub(apply(op.m, g.pos[i]), g.pos[op.perm[i]])));
    }
    return mx;
  }

  /* ---------- karakter tabloları ---------- */
  // Sınıf: [ad, boyut, det, θ(°), etiket]. etiket: 'par' (ekseni/normali ana eksene paralel), 'perp' (dik),
  // 'more' / 'less' (aynı türden iki sınıf: ekseninde/düzleminde daha çok ya da az atom bulunan).
  // Eksen yerleşimi: z ana eksen; düzlemsel C2v'de molekül düzlemi yz (σv'), düzlemsel D2h'de x düzleme dik.
  const TABLES = {
    C1: { classes: [['E', 1, 1, 0]], irreps: { A: [1] } },
    Cs: { classes: [['E', 1, 1, 0], ['σh', 1, -1, 0]], irreps: { "A'": [1, 1], "A''": [1, -1] } },
    Ci: { classes: [['E', 1, 1, 0], ['i', 1, -1, 180]], irreps: { Ag: [1, 1], Au: [1, -1] } },
    C2: { classes: [['E', 1, 1, 0], ['C2', 1, 1, 180]], irreps: { A: [1, 1], B: [1, -1] } },
    C3: { classes: [['E', 1, 1, 0], ['2C3', 2, 1, 120]], irreps: { A: [1, 1], E: [2, -1] } },
    C2v: {
      classes: [['E', 1, 1, 0], ['C2', 1, 1, 180], ['σv(xz)', 1, -1, 0, 'xz'], ["σv'(yz)", 1, -1, 0, 'yz']],
      irreps: { A1: [1, 1, 1, 1], A2: [1, 1, -1, -1], B1: [1, -1, 1, -1], B2: [1, -1, -1, 1] },
    },
    C3v: { classes: [['E', 1, 1, 0], ['2C3', 2, 1, 120], ['3σv', 3, -1, 0]], irreps: { A1: [1, 1, 1], A2: [1, 1, -1], E: [2, -1, 0] } },
    C4v: {
      classes: [['E', 1, 1, 0], ['2C4', 2, 1, 90], ['C2', 1, 1, 180], ['2σv', 2, -1, 0, 'more'], ['2σd', 2, -1, 0, 'less']],
      irreps: { A1: [1, 1, 1, 1, 1], A2: [1, 1, 1, -1, -1], B1: [1, -1, 1, 1, -1], B2: [1, -1, 1, -1, 1], E: [2, 0, -2, 0, 0] },
    },
    C2h: {
      classes: [['E', 1, 1, 0], ['C2', 1, 1, 180], ['i', 1, -1, 180], ['σh', 1, -1, 0]],
      irreps: { Ag: [1, 1, 1, 1], Bg: [1, -1, 1, -1], Au: [1, 1, -1, -1], Bu: [1, -1, -1, 1] },
    },
    D2: {
      classes: [['E', 1, 1, 0], ['C2(z)', 1, 1, 180, 'z'], ['C2(y)', 1, 1, 180, 'y'], ['C2(x)', 1, 1, 180, 'x']],
      irreps: { A: [1, 1, 1, 1], B1: [1, 1, -1, -1], B2: [1, -1, 1, -1], B3: [1, -1, -1, 1] },
    },
    D3: { classes: [['E', 1, 1, 0], ['2C3', 2, 1, 120], ['3C2', 3, 1, 180]], irreps: { A1: [1, 1, 1], A2: [1, 1, -1], E: [2, -1, 0] } },
    D2h: {
      classes: [['E', 1, 1, 0], ['C2(z)', 1, 1, 180, 'z'], ['C2(y)', 1, 1, 180, 'y'], ['C2(x)', 1, 1, 180, 'x'], ['i', 1, -1, 180], ['σ(xy)', 1, -1, 0, 'z'], ['σ(xz)', 1, -1, 0, 'y'], ['σ(yz)', 1, -1, 0, 'x']],
      irreps: {
        Ag: [1, 1, 1, 1, 1, 1, 1, 1], B1g: [1, 1, -1, -1, 1, 1, -1, -1], B2g: [1, -1, 1, -1, 1, -1, 1, -1], B3g: [1, -1, -1, 1, 1, -1, -1, 1],
        Au: [1, 1, 1, 1, -1, -1, -1, -1], B1u: [1, 1, -1, -1, -1, -1, 1, 1], B2u: [1, -1, 1, -1, -1, 1, -1, 1], B3u: [1, -1, -1, 1, -1, 1, 1, -1],
      },
    },
    D2d: {
      classes: [['E', 1, 1, 0], ['2S4', 2, -1, 90], ['C2', 1, 1, 180, 'par'], ["2C2'", 2, 1, 180, 'perp'], ['2σd', 2, -1, 0]],
      irreps: { A1: [1, 1, 1, 1, 1], A2: [1, 1, 1, -1, -1], B1: [1, -1, 1, 1, -1], B2: [1, -1, 1, -1, 1], E: [2, 0, -2, 0, 0] },
    },
    D3h: {
      classes: [['E', 1, 1, 0], ['2C3', 2, 1, 120], ['3C2', 3, 1, 180], ['σh', 1, -1, 0], ['2S3', 2, -1, 120], ['3σv', 3, -1, 0]],
      irreps: { "A1'": [1, 1, 1, 1, 1, 1], "A2'": [1, 1, -1, 1, 1, -1], "E'": [2, -1, 0, 2, -1, 0], "A1''": [1, 1, 1, -1, -1, -1], "A2''": [1, 1, -1, -1, -1, 1], "E''": [2, -1, 0, -2, 1, 0] },
    },
    D3d: {
      classes: [['E', 1, 1, 0], ['2C3', 2, 1, 120], ['3C2', 3, 1, 180], ['i', 1, -1, 180], ['2S6', 2, -1, 60], ['3σd', 3, -1, 0]],
      irreps: { A1g: [1, 1, 1, 1, 1, 1], A2g: [1, 1, -1, 1, 1, -1], Eg: [2, -1, 0, 2, -1, 0], A1u: [1, 1, 1, -1, -1, -1], A2u: [1, 1, -1, -1, -1, 1], Eu: [2, -1, 0, -2, 1, 0] },
    },
    D4h: {
      classes: [['E', 1, 1, 0], ['2C4', 2, 1, 90], ['C2', 1, 1, 180, 'par'], ["2C2'", 2, 1, 180, 'more'], ["2C2''", 2, 1, 180, 'less'], ['i', 1, -1, 180], ['2S4', 2, -1, 90], ['σh', 1, -1, 0, 'par'], ['2σv', 2, -1, 0, 'more'], ['2σd', 2, -1, 0, 'less']],
      irreps: {
        A1g: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], A2g: [1, 1, 1, -1, -1, 1, 1, 1, -1, -1], B1g: [1, -1, 1, 1, -1, 1, -1, 1, 1, -1], B2g: [1, -1, 1, -1, 1, 1, -1, 1, -1, 1], Eg: [2, 0, -2, 0, 0, 2, 0, -2, 0, 0],
        A1u: [1, 1, 1, 1, 1, -1, -1, -1, -1, -1], A2u: [1, 1, 1, -1, -1, -1, -1, -1, 1, 1], B1u: [1, -1, 1, 1, -1, -1, 1, -1, -1, 1], B2u: [1, -1, 1, -1, 1, -1, 1, -1, 1, -1], Eu: [2, 0, -2, 0, 0, -2, 0, 2, 0, 0],
      },
    },
    D6h: {
      classes: [['E', 1, 1, 0], ['2C6', 2, 1, 60], ['2C3', 2, 1, 120], ['C2', 1, 1, 180, 'par'], ["3C2'", 3, 1, 180, 'more'], ["3C2''", 3, 1, 180, 'less'], ['i', 1, -1, 180], ['2S3', 2, -1, 120], ['2S6', 2, -1, 60], ['σh', 1, -1, 0, 'par'], ['3σd', 3, -1, 0, 'less'], ['3σv', 3, -1, 0, 'more']],
      irreps: {
        A1g: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], A2g: [1, 1, 1, 1, -1, -1, 1, 1, 1, 1, -1, -1], B1g: [1, -1, 1, -1, 1, -1, 1, -1, 1, -1, 1, -1], B2g: [1, -1, 1, -1, -1, 1, 1, -1, 1, -1, -1, 1],
        E1g: [2, 1, -1, -2, 0, 0, 2, 1, -1, -2, 0, 0], E2g: [2, -1, -1, 2, 0, 0, 2, -1, -1, 2, 0, 0],
        A1u: [1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1], A2u: [1, 1, 1, 1, -1, -1, -1, -1, -1, -1, 1, 1], B1u: [1, -1, 1, -1, 1, -1, -1, 1, -1, 1, -1, 1], B2u: [1, -1, 1, -1, -1, 1, -1, 1, -1, 1, 1, -1],
        E1u: [2, 1, -1, -2, 0, 0, -2, -1, 1, 2, 0, 0], E2u: [2, -1, -1, 2, 0, 0, -2, 1, 1, -2, 0, 0],
      },
    },
    Td: {
      classes: [['E', 1, 1, 0], ['8C3', 8, 1, 120], ['3C2', 3, 1, 180], ['6S4', 6, -1, 90], ['6σd', 6, -1, 0]],
      irreps: { A1: [1, 1, 1, 1, 1], A2: [1, 1, 1, -1, -1], E: [2, -1, 2, 0, 0], T1: [3, 0, -1, 1, -1], T2: [3, 0, -1, -1, 1] },
    },
    Oh: {
      classes: [['E', 1, 1, 0], ['8C3', 8, 1, 120], ["6C2", 6, 1, 180, 'less'], ['6C4', 6, 1, 90], ["3C2=C4²", 3, 1, 180, 'more'], ['i', 1, -1, 180], ['6S4', 6, -1, 90], ['8S6', 8, -1, 60], ['3σh', 3, -1, 0], ['6σd', 6, -1, 0]],
      irreps: {
        A1g: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], A2g: [1, 1, -1, -1, 1, 1, -1, 1, 1, -1], Eg: [2, -1, 0, 0, 2, 2, 0, -1, 2, 0], T1g: [3, 0, -1, 1, -1, 3, 1, 0, -1, -1], T2g: [3, 0, 1, -1, -1, 3, -1, 0, -1, 1],
        A1u: [1, 1, 1, 1, 1, -1, -1, -1, -1, -1], A2u: [1, 1, -1, -1, 1, -1, 1, -1, -1, 1], Eu: [2, -1, 0, 0, 2, -2, 0, 1, -2, 0], T1u: [3, 0, -1, 1, -1, -3, -1, 0, 1, 1], T2u: [3, 0, 1, -1, -1, -3, 1, 0, 1, -1],
      },
    },
  };

  /** Grubun işlemlerini tablo sınıflarına eşler: op indeksi → sınıf indeksi; eşlenemezse null */
  function classMap(info) {
    const T = TABLES[info.group];
    if (!T || !info.ops || !info.ops.length) return null;
    const ops = info.ops;
    const pos = info.pos;
    const tol = info.tol || 0.1;
    const main = info.axes.main;
    // eşlenik sınıflar (sayısal)
    const cls = new Array(ops.length).fill(-1);
    const classes = [];
    const findOp = (m) => ops.findIndex((o) => frob(o.m, m) < 0.05);
    for (let i = 0; i < ops.length; i++) {
      if (cls[i] >= 0) continue;
      const members = new Set([i]);
      for (const g of ops) {
        const j = findOp(mul(mul(g.m, ops[i].m), transpose(g.m)));
        if (j >= 0) members.add(j);
      }
      const id = classes.length;
      members.forEach((j) => { cls[j] = id; });
      classes.push([...members]);
    }
    const onCount = (op) => {
      if (op.kind === 'σ') return pos.filter((p) => Math.abs(dot(p, op.axis)) < tol).length;
      return pos.filter((p) => norm(cross(p, op.axis)) < tol).length;
    };
    // eksen adları (z ana eksen; düzlemsel moleküllerde x düzleme dik)
    const planarNormal = info.axes.principal && pos.every((p) => Math.abs(dot(p, info.axes.principal[2])) < tol) ? info.axes.principal[2] : null;
    const axisName = (u) => {
      if (main && Math.abs(dot(u, main)) > 0.95) return 'z';
      if (planarNormal && Math.abs(dot(u, planarNormal)) > 0.95) return 'x';
      return null;
    };
    const used = new Set();
    const map = new Array(ops.length).fill(-1);
    const pending = T.classes.map((c, k) => ({ c, k }));
    // aynı türden adaylar
    const groupsByKey = new Map();
    pending.forEach(({ c, k }) => {
      const key = `${c[2]}|${c[3]}|${c[1]}`;
      if (!groupsByKey.has(key)) groupsByKey.set(key, []);
      groupsByKey.get(key).push(k);
    });
    for (const [key, ks] of groupsByKey) {
      const [d, th, size] = key.split('|').map(Number);
      const cand = classes.map((m, id) => ({ id, m })).filter(({ id, m }) => !used.has(id) && m.length === size && ops[m[0]].det === d && Math.abs(ops[m[0]].theta - th) <= 2);
      if (cand.length < ks.length) return null;
      if (ks.length === 1 && cand.length === 1) { used.add(cand[0].id); cand[0].m.forEach((j) => { map[j] = ks[0]; }); continue; }
      // ayırt etme
      const assign = (k, c) => { used.add(c.id); c.m.forEach((j) => { map[j] = k; }); };
      const tagOf = (k) => T.classes[k][4];
      const rep = (c) => ops[c.m[0]];
      let rest = cand.slice();
      for (const k of ks) {
        const tag = tagOf(k);
        let pick = null;
        if (tag === 'par' || tag === 'perp') {
          pick = rest.find((c) => (tag === 'par') === (Math.abs(dot(rep(c).axis, main)) > 0.95));
        } else if (tag === 'x' || tag === 'y' || tag === 'z') {
          pick = rest.find((c) => axisName(rep(c).axis) === tag) || null;
          if (!pick && tag === 'y') pick = rest.find((c) => axisName(rep(c).axis) == null) || null;
          if (!pick && tag === 'x') pick = rest.find((c) => axisName(rep(c).axis) == null) || null;
        } else if (tag === 'xz' || tag === 'yz') {
          // C2v: σv'(yz) molekül düzlemi (düzlemsel), değilse daha çok atom içeren düzlem
          const sorted = rest.slice().sort((a, b) => onCount(rep(b)) - onCount(rep(a)));
          const yz = planarNormal ? rest.find((c) => Math.abs(dot(rep(c).axis, planarNormal)) > 0.95) || sorted[0] : sorted[0];
          pick = tag === 'yz' ? yz : rest.find((c) => c !== yz);
        } else if (tag === 'more' || tag === 'less') {
          const sorted = rest.filter((c) => Math.abs(dot(rep(c).axis, main)) < 0.95 || rep(c).kind !== 'C').sort((a, b) => onCount(rep(b)) - onCount(rep(a)));
          pick = tag === 'more' ? sorted[0] : sorted[sorted.length - 1];
        } else pick = rest[0];
        if (!pick) return null;
        assign(k, pick);
        rest = rest.filter((c) => c !== pick);
      }
    }
    if (map.some((x) => x < 0)) return null;
    return { table: T, map };
  }

  /**
   * Titreşim modlarının indirgenemez gösterim etiketleri.
   * modes: [[dx,dy,dz]×N] dizisi (her mod için; kartezyen), freqs: cm⁻¹ (dejenere grupları bulmak için).
   * Döner: etiket dizisi (bulunamayanlar null) ya da tablo yoksa null.
   */
  function modeLabels(atomsIn, modes, freqs, opts = {}) {
    const info = opts.info || detect(atomsIn, opts);
    const cm = classMap(info);
    if (!cm || !modes || !modes.length) return null;
    const ops = info.ops;
    const N = info.pos.length;
    const h = ops.length;
    // modu işlemle dönüştür: (g·d)_{perm(i)} = R d_i
    const applyMode = (op, d) => {
      const out = new Array(N);
      for (let i = 0; i < N; i++) out[op.perm[i]] = apply(op.m, d[i]);
      return out;
    };
    const flat = (d) => d.flat();
    const vdot = (a, b) => a.reduce((s, x, k) => s + x * b[k], 0);
    // dejenere kümeler
    const order = modes.map((_, i) => i);
    const sets = [];
    const dtol = opts.degTol != null ? opts.degTol : 1.0;
    for (const i of order) {
      const last = sets[sets.length - 1];
      if (last && freqs && Math.abs(Math.abs(freqs[i]) - Math.abs(freqs[last[last.length - 1]])) < dtol && last.length < 5) last.push(i);
      else sets.push([i]);
    }
    const labels = new Array(modes.length).fill(null);
    const irr = Object.entries(cm.table.irreps);
    for (const set of sets) {
      // ortonormal taban (Gram–Schmidt)
      const basis = [];
      for (const i of set) {
        let v = flat(modes[i]);
        for (const b of basis) { const c = vdot(v, b); v = v.map((x, k) => x - c * b[k]); }
        const n = Math.sqrt(vdot(v, v));
        if (n > 1e-8) basis.push(v.map((x) => x / n));
      }
      if (!basis.length) continue;
      const chi = ops.map((op) => basis.reduce((s, b) => {
        const gb = flat(applyMode(op, chunk(b)));
        return s + vdot(gb, b);
      }, 0));
      // indirgeme
      const found = [];
      for (const [name, ch] of irr) {
        let s = 0;
        for (let g = 0; g < h; g++) s += chi[g] * ch[cm.map[g]];
        const n = s / h;
        const r = Math.round(n);
        if (r > 0 && Math.abs(n - r) < 0.3) for (let k = 0; k < r; k++) found.push({ name, dim: ch[0] });
      }
      const dimSum = found.reduce((s, f) => s + f.dim, 0);
      if (dimSum !== basis.length) continue;
      if (found.length === 1) set.forEach((i) => { labels[i] = found[0].name; });
      else if (found.every((f) => f.dim === 1) && found.length === set.length) {
        // rastlantısal dejenerelik: her mod tek tek
        set.forEach((i) => {
          const one = modeLabels(atomsIn, [modes[i]], null, { info, degTol: -1 });
          labels[i] = one ? one[0] : null;
        });
      }
    }
    return labels;
    function chunk(v) { const out = []; for (let i = 0; i < N; i++) out.push([v[3 * i], v[3 * i + 1], v[3 * i + 2]]); return out; }
  }

  M3D.Symmetry = { detect, symmetrize, deviation, modeLabels, classMap, TABLES, GROUP_ORDER, eigSym3 };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Symmetry;
})(typeof window !== 'undefined' ? window : globalThis);
