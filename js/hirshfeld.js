/*
 * Hirshfeld yüzeyi ve moleküller arası temas çözümlemesi (kristalde paketlenme).
 *
 * Ağırlık işlevi: w(r) = ρ_molekül(r) / [ρ_molekül(r) + ρ_komşular(r)]; yüzey w = 0,5'tir — yani
 * uzayın, elektron yoğunluğuna merkez molekülün katkısının komşuların katkısına eşit olduğu sınırı.
 * Yoğunluklar küresel serbest atom yoğunluklarıdır (js/atom-density.js).
 *   M. A. Spackman, D. Jayatilaka, CrystEngComm 11, 19 (2009), doi:10.1039/B818330A
 *   J. J. McKinnon, D. Jayatilaka, M. A. Spackman, Chem. Commun. 3814 (2007), doi:10.1039/B704980C
 *
 * Yüzeyin her köşesinde:
 *   dᵢ — en yakın iç çekirdeğe uzaklık, dₑ — en yakın dış çekirdeğe uzaklık,
 *   d_norm = (dᵢ − rᵢ)/rᵢ + (dₑ − rₑ)/rₑ  (r: van der Waals yarıçapları) — kırmızı: temas vdW toplamından kısa.
 * (dᵢ, dₑ) ikililerinin alan ağırlıklı iki boyutlu histogramı "parmak izi"dir; her köşenin iç/dış
 * element çifti temas yüzdelerini verir.
 *
 * Saf işlevler, DOM yok: tarayıcıda ve testte aynı.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const AD = M3D.AtomDensity || (typeof require !== 'undefined' ? require('./atom-density.js') : null);
  const IM = M3D.IsoMesh || (typeof require !== 'undefined' ? require('./iso-mesh.js') : null);
  const ST = M3D.Steric || (typeof require !== 'undefined' ? require('./steric.js') : null);
  const BOHR = 0.529177210903;

  const norm = (a) => (Array.isArray(a) ? { el: a[0], x: a[1], y: a[2], z: a[3] } : a);
  const vdw = (el) => (ST && ST.vdw ? ST.vdw(el) : 2.0);

  /** Atom listesini ızgaraya ekler (yalnız kendi kesme yarıçapı içindeki noktalara). */
  function accumulate(data, atoms, n, origin, step) {
    for (const a of atoms) {
      const c = AD.coefs(a.el);
      if (!c) continue;
      const rc = c.rcut; const rc2 = rc * rc;
      const i0 = Math.max(0, Math.ceil((a.x - rc - origin[0]) / step));
      const i1 = Math.min(n[0] - 1, Math.floor((a.x + rc - origin[0]) / step));
      const j0 = Math.max(0, Math.ceil((a.y - rc - origin[1]) / step));
      const j1 = Math.min(n[1] - 1, Math.floor((a.y + rc - origin[1]) / step));
      const k0 = Math.max(0, Math.ceil((a.z - rc - origin[2]) / step));
      const k1 = Math.min(n[2] - 1, Math.floor((a.z + rc - origin[2]) / step));
      const m = c.A.length;
      for (let i = i0; i <= i1; i++) {
        const dx = origin[0] + i * step - a.x;
        for (let j = j0; j <= j1; j++) {
          const dy = origin[1] + j * step - a.y;
          const dxy = dx * dx + dy * dy;
          if (dxy > rc2) continue;
          let q = (i * n[1] + j) * n[2];
          for (let k = k0; k <= k1; k++) {
            const dz = origin[2] + k * step - a.z;
            const r2 = dxy + dz * dz;
            if (r2 > rc2) continue;
            let s = 0;
            for (let t = 0; t < m; t++) s += c.A[t] * Math.exp(-c.k[t] * r2);
            data[q + k] += s;
          }
        }
      }
    }
  }

  /** En yakın atom arayıcı (hücre listesi): (x, y, z) → {d, i}. */
  function nearest(atoms, cell = 2.5) {
    const grid = new Map();
    const key = (i, j, k) => `${i},${j},${k}`;
    atoms.forEach((a, i) => {
      const kk = key(Math.floor(a.x / cell), Math.floor(a.y / cell), Math.floor(a.z / cell));
      if (!grid.has(kk)) grid.set(kk, []);
      grid.get(kk).push(i);
    });
    return (x, y, z) => {
      const ci = Math.floor(x / cell); const cj = Math.floor(y / cell); const ck = Math.floor(z / cell);
      let bd = Infinity; let bi = -1;
      for (let r = 0; r <= 8; r++) {
        for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
          if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue;   // yalnız yeni kabuk
          for (const t of grid.get(key(ci + i, cj + j, ck + k)) || []) {
            const a = atoms[t];
            const e = (a.x - x) ** 2 + (a.y - y) ** 2 + (a.z - z) ** 2;
            if (e < bd) { bd = e; bi = t; }
          }
        }
        // Bulunan en yakın, taranan kabuğun garanti ettiği yarıçaptan küçükse durulabilir
        if (bi >= 0 && Math.sqrt(bd) <= (r - 1) * cell) break;
      }
      return { d: Math.sqrt(bd), i: bi };
    };
  }

  /**
   * Hirshfeld yüzeyi.
   * @param {Array} inside merkez molekülün atomları [{el,x,y,z}] (Å)
   * @param {Array} outside komşu atomlar (süper hücreden; merkez molekül dışındakiler)
   * @param {{step?:number, margin?:number, iso?:number, maxPoints?:number}} [opts]
   */
  function surface(inside, outside, opts = {}) {
    const inn = inside.map(norm).filter((a) => AD.coefs(a.el));
    const out = outside.map(norm).filter((a) => AD.coefs(a.el));
    if (!inn.length) throw new Error('Merkez molekülde atom yok');
    const iso = opts.iso == null ? 0.5 : opts.iso;
    const margin = opts.margin == null ? 2.6 : opts.margin;
    let step = opts.step == null ? 0.15 : opts.step;
    const lo = [0, 1, 2].map((k) => Math.min(...inn.map((a) => [a.x, a.y, a.z][k])) - margin);
    const hi = [0, 1, 2].map((k) => Math.max(...inn.map((a) => [a.x, a.y, a.z][k])) + margin);
    const count = (s) => lo.map((l, k) => Math.ceil((hi[k] - l) / s) + 1);
    const maxPoints = opts.maxPoints || 4e6;
    while (count(step).reduce((a, b) => a * b, 1) > maxPoints) step *= 1.1;
    const n = count(step);
    const total = n[0] * n[1] * n[2];
    const rin = new Float32Array(total);
    const rout = new Float32Array(total);
    accumulate(rin, inn, n, lo, step);
    accumulate(rout, out, n, lo, step);
    const w = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const s = rin[i] + rout[i];
      w[i] = s > 1e-9 ? rin[i] / s : 0;     // hiçbir atomun erişmediği yerde yüzey kapansın
    }
    const field = { n, origin: lo, step, data: w };
    const m = IM.mesh(field, iso);
    const areas = IM.vertexAreas(m);
    const nin = nearest(inn); const nout = out.length ? nearest(out) : null;
    const di = new Float64Array(m.nv); const de = new Float64Array(m.nv); const dn = new Float64Array(m.nv);
    const diEl = new Array(m.nv); const deEl = new Array(m.nv);
    for (let v = 0; v < m.nv; v++) {
      const x = m.positions[v * 3]; const y = m.positions[v * 3 + 1]; const z = m.positions[v * 3 + 2];
      const a = nin(x, y, z);
      di[v] = a.d; diEl[v] = a.i >= 0 ? inn[a.i].el : '';
      if (nout) {
        const b = nout(x, y, z);
        de[v] = b.d; deEl[v] = b.i >= 0 ? out[b.i].el : '';
      } else { de[v] = Infinity; deEl[v] = ''; }
      const ri = vdw(diEl[v]); const re = vdw(deEl[v] || diEl[v]);
      dn[v] = Number.isFinite(de[v]) ? (di[v] - ri) / ri + (de[v] - re) / re : (di[v] - ri) / ri;
    }
    let wsum = 0;
    for (let i = 0; i < total; i++) wsum += w[i];
    const weightVolume = wsum * step * step * step;        // ∫w dV — Hirshfeld hacmi (ağırlıklar uzayı tam böler)
    const vol = m.volume;
    const glob = m.area > 0 ? Math.cbrt(36 * Math.PI * vol * vol) / m.area : 0;
    return {
      mesh: m, areas, di, de, dnorm: dn, diEl, deEl, iso, step, n, origin: lo,
      area: m.area, volume: vol, weightVolume, globularity: glob, closed: m.closed,
      field, rin, rout, inside: inn, outside: out,
      /** d_norm aralığı (renk ölçeği için). */
      dnormRange: dn.length ? [Math.min(...dn), Math.max(...dn)] : [0, 0],
    };
  }

  /** Küp kaydı (.cube biçimi, bohr): görüntüleme hattına verilir. İsteğe göre w, d_norm ya da yoğunluk. */
  function cubeOf(surf, what = 'w') {
    const total = surf.n[0] * surf.n[1] * surf.n[2];
    let data = surf.field.data;
    if (what === 'rin' || what === 'rout' || what === 'pro') {
      data = new Float32Array(total);
      for (let i = 0; i < total; i++) data[i] = what === 'rin' ? surf.rin[i] : what === 'rout' ? surf.rout[i] : surf.rin[i] + surf.rout[i];
    }
    const titles = { w: 'Hirshfeld ağırlığı', rin: 'molekül yoğunluğu', rout: 'komşu yoğunluğu', pro: 'prokristal yoğunluğu' };
    return {
      title: titles[what] || 'Hirshfeld', comment: '',
      origin: surf.origin.map((x) => x / BOHR),
      axes: [0, 1, 2].map((k) => [0, 1, 2].map((e) => (e === k ? surf.step / BOHR : 0))),
      n: surf.n.slice(), atoms: [], data, ids: null, nsets: 1,
    };
  }

  /**
   * Parmak izi: (dᵢ, dₑ) ikililerinin alan ağırlıklı histogramı.
   * @returns {{bin:number, lo:number, size:number, counts:Float64Array, total:number, max:number}}
   */
  function fingerprint(di, de, areas, opts = {}) {
    const bin = opts.bin || 0.01;
    const lo = opts.lo == null ? 0.4 : opts.lo;
    const hiv = opts.hi == null ? 3.0 : opts.hi;
    const size = Math.max(1, Math.round((hiv - lo) / bin));
    const counts = new Float64Array(size * size);
    let total = 0;
    for (let v = 0; v < di.length; v++) {
      if (!Number.isFinite(de[v])) continue;
      const a = areas ? areas[v] : 1;
      total += a;
      const i = Math.floor((di[v] - lo) / bin); const j = Math.floor((de[v] - lo) / bin);
      if (i < 0 || j < 0 || i >= size || j >= size) continue;
      counts[i * size + j] += a;
    }
    let max = 0;
    for (const c of counts) if (c > max) max = c;
    return { bin, lo, hi: lo + size * bin, size, counts, total, max };
  }

  /** Element çifti başına temas yüzdesi: [{pair:'O···H', inner, outer, area, percent}] (azalan). */
  function contacts(diEl, deEl, areas) {
    const map = new Map();
    let total = 0;
    for (let v = 0; v < diEl.length; v++) {
      const a = areas ? areas[v] : 1;
      if (!deEl[v]) continue;
      total += a;
      const key = `${diEl[v]}|${deEl[v]}`;
      map.set(key, (map.get(key) || 0) + a);
    }
    const rows = [...map.entries()].map(([k, area]) => {
      const [inner, outer] = k.split('|');
      return { pair: `${inner}···${outer}`, inner, outer, area, percent: total > 0 ? (100 * area) / total : 0 };
    });
    rows.sort((a, b) => b.area - a.area);
    return rows;
  }

  /**
   * Köşelerde eğrilik: şekil dizini S ve eğrilik C (yüzey w'nin seviye kümesi olarak).
   * k₁, k₂: şekil işlecinin özdeğerleri; S = (2/π)·arctan((k₂+k₁)/(k₂−k₁)), C = (2/π)·ln√((k₁²+k₂²)/2).
   */
  function curvature(surf) {
    const fin = AD.sum(surf.inside);
    const fout = AD.sum(surf.outside);
    const S = new Float64Array(surf.mesh.nv);
    const C = new Float64Array(surf.mesh.nv);
    const K1 = new Float64Array(surf.mesh.nv);
    const K2 = new Float64Array(surf.mesh.nv);
    for (let v = 0; v < surf.mesh.nv; v++) {
      const x = surf.mesh.positions[v * 3]; const y = surf.mesh.positions[v * 3 + 1]; const z = surf.mesh.positions[v * 3 + 2];
      const a = fin.full(x, y, z); const b = fout.full(x, y, z);
      const s = a.rho + b.rho;
      if (!(s > 1e-12)) continue;
      // w = a/(a+b);  ∇w = (b·∇a − a·∇b)/s²
      const g = [0, 1, 2].map((i) => (b.rho * a.g[i] - a.rho * b.g[i]) / (s * s));
      // Hessian: ∂²w = [b·∂²a − a·∂²b]/s² − 2[(b∇a − a∇b)⊗∇s]_sym/s³ ... açık biçim:
      const H = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      const idx = [[0, 3, 4], [3, 1, 5], [4, 5, 2]];
      for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) {
        const ha = a.h[idx[p][q]]; const hb = b.h[idx[p][q]];
        const dsp = a.g[p] + b.g[p]; const dsq = a.g[q] + b.g[q];
        H[p][q] = (b.rho * ha - a.rho * hb + b.g[q] * a.g[p] - a.g[q] * b.g[p]) / (s * s)
          - ((b.rho * a.g[p] - a.rho * b.g[p]) * dsq + (b.rho * a.g[q] - a.rho * b.g[q]) * dsp) / (s * s * s);
      }
      const gn = Math.hypot(g[0], g[1], g[2]);
      if (!(gn > 1e-12)) continue;
      const nvec = g.map((t) => t / gn);
      // Şekil işleci: P·H·P / |∇w| (P = I − n nᵀ); özdeğerlerinden biri sıfırdır
      const P = [[1 - nvec[0] * nvec[0], -nvec[0] * nvec[1], -nvec[0] * nvec[2]],
        [-nvec[1] * nvec[0], 1 - nvec[1] * nvec[1], -nvec[1] * nvec[2]],
        [-nvec[2] * nvec[0], -nvec[2] * nvec[1], 1 - nvec[2] * nvec[2]]];
      const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) {
        let t = 0;
        for (let r = 0; r < 3; r++) for (let u = 0; u < 3; u++) t += P[p][r] * H[r][u] * P[u][q];
        M[p][q] = -t / gn;                       // dışa bakan normale göre
      }
      // İz ve ikinci dereceden değişmez (sıfır özdeğer çıkarılır): k₁ + k₂ = tr, k₁k₂ = (tr² − tr(M²))/2
      const tr = M[0][0] + M[1][1] + M[2][2];
      let tr2 = 0;
      for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) tr2 += M[p][q] * M[q][p];
      const det2 = (tr * tr - tr2) / 2;
      const disc = Math.max(0, tr * tr / 4 - det2);
      const k1 = tr / 2 - Math.sqrt(disc); const k2 = tr / 2 + Math.sqrt(disc);
      K1[v] = k1; K2[v] = k2;
      S[v] = k2 - k1 > 1e-12 ? (2 / Math.PI) * Math.atan((k2 + k1) / (k2 - k1)) : 0;
      C[v] = (2 / Math.PI) * Math.log(Math.sqrt((k1 * k1 + k2 * k2) / 2) || 1e-12);
    }
    return { shape: S, curved: C, k1: K1, k2: K2 };
  }

  /**
   * Prokristal boşlukları: hücredeki bütün atomların yoğunluğu eşiğin altında kalan bölge.
   * Hacim doğrudan ızgara sayımıyla bulunur ve yalnız hücrenin içindeki noktalar sayılır (eğik
   * hücrede sınırlayıcı kutunun köşeleri hücre dışındadır): kesirli koordinatı [0,1) olanlar.
   * @param {Array} atoms hücre ve çevresindeki atomlar (Å)
   * @param {{lattice?:number[][], lo?:number[], hi?:number[]}} box örgü vektörleri ya da hazır kutu
   * @param {{iso?:number, step?:number, cellVolume?:number}} [opts] iso: e/bohr³ (varsayılan 0,002)
   */
  function voids(atoms, box, opts = {}) {
    const list = atoms.map(norm).filter((a) => AD.coefs(a.el));
    const isoAu = opts.iso == null ? 0.002 : opts.iso;
    const iso = isoAu / (BOHR * BOHR * BOHR);          // e/bohr³ → e/Å³
    let step = opts.step || 0.2;
    const L = box.lattice || null;
    let lo; let hi; let inv = null;
    if (L) {
      // Örgü vektörlerinin sınırlayıcı kutusu ve kesirli koordinat dönüşümü
      lo = [0, 1, 2].map((k) => Math.min(0, L[0][k], L[1][k], L[2][k], L[0][k] + L[1][k], L[0][k] + L[2][k], L[1][k] + L[2][k], L[0][k] + L[1][k] + L[2][k]));
      hi = [0, 1, 2].map((k) => Math.max(0, L[0][k], L[1][k], L[2][k], L[0][k] + L[1][k], L[0][k] + L[2][k], L[1][k] + L[2][k], L[0][k] + L[1][k] + L[2][k]));
      const d = L[0][0] * (L[1][1] * L[2][2] - L[1][2] * L[2][1]) - L[0][1] * (L[1][0] * L[2][2] - L[1][2] * L[2][0]) + L[0][2] * (L[1][0] * L[2][1] - L[1][1] * L[2][0]);
      inv = [[(L[1][1] * L[2][2] - L[1][2] * L[2][1]) / d, (L[0][2] * L[2][1] - L[0][1] * L[2][2]) / d, (L[0][1] * L[1][2] - L[0][2] * L[1][1]) / d],
        [(L[1][2] * L[2][0] - L[1][0] * L[2][2]) / d, (L[0][0] * L[2][2] - L[0][2] * L[2][0]) / d, (L[0][2] * L[1][0] - L[0][0] * L[1][2]) / d],
        [(L[1][0] * L[2][1] - L[1][1] * L[2][0]) / d, (L[0][1] * L[2][0] - L[0][0] * L[2][1]) / d, (L[0][0] * L[1][1] - L[0][1] * L[1][0]) / d]];
    } else {
      lo = box.lo.slice(); hi = box.hi.slice();
    }
    const count = (s) => lo.map((l, k) => Math.ceil((hi[k] - l) / s) + 1);
    while (count(step).reduce((a, b) => a * b, 1) > (opts.maxPoints || 6e6)) step *= 1.1;
    const n = count(step);
    const total = n[0] * n[1] * n[2];
    const data = new Float32Array(total);
    accumulate(data, list, n, lo, step);
    // Boşluk: yoğunluk eşiğin altında. Eşyüzey için işareti çeviririz (iç = eşiğin üstü).
    const flip = new Float32Array(total);
    for (let i = 0; i < total; i++) flip[i] = iso - data[i];
    const m = IM.mesh({ n, origin: lo, step, data: flip }, 0);
    // Hacim doğrudan ızgara sayımıyla: yalnız hücrenin içindeki noktalar
    let inside = 0; let cellPts = 0;
    for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
      const x = lo[0] + i * step; const y = lo[1] + j * step; const z = lo[2] + k * step;
      if (inv) {
        const fa = x * inv[0][0] + y * inv[1][0] + z * inv[2][0];
        const fb = x * inv[0][1] + y * inv[1][1] + z * inv[2][1];
        const fc = x * inv[0][2] + y * inv[1][2] + z * inv[2][2];
        if (fa < 0 || fa >= 1 || fb < 0 || fb >= 1 || fc < 0 || fc >= 1) continue;
      }
      cellPts++;
      if (data[(i * n[1] + j) * n[2] + k] < iso) inside++;
    }
    const dv = step * step * step;
    const volume = inside * dv;
    const cell = opts.cellVolume || cellPts * dv;
    return { mesh: m, volume, area: m.area, fraction: cell > 0 ? volume / cell : 0, iso: isoAu, step, n, origin: lo, data };
  }

  /* ---------- Kristalden küme ---------- */

  // Kovalent yarıçaplar (Å): bağ kurma eşiği 1,25·(rᵢ+rⱼ)
  const COV = {
    H: 0.31, He: 0.28, Li: 1.28, Be: 0.96, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57, Ne: 0.58,
    Na: 1.66, Mg: 1.41, Al: 1.21, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02, Ar: 1.06, K: 2.03, Ca: 1.76,
    Sc: 1.70, Ti: 1.60, V: 1.53, Cr: 1.39, Mn: 1.39, Fe: 1.32, Co: 1.26, Ni: 1.24, Cu: 1.32, Zn: 1.22,
    Ga: 1.22, Ge: 1.20, As: 1.19, Se: 1.20, Br: 1.20, Kr: 1.16, Rb: 2.20, Sr: 1.95, Y: 1.90, Zr: 1.75,
    Nb: 1.64, Mo: 1.54, Ru: 1.46, Rh: 1.42, Pd: 1.39, Ag: 1.45, Cd: 1.44, In: 1.42, Sn: 1.39, Sb: 1.39,
    Te: 1.38, I: 1.39, Xe: 1.40, Cs: 2.44, Ba: 2.15, La: 2.07, W: 1.62, Re: 1.51, Os: 1.44, Ir: 1.41,
    Pt: 1.36, Au: 1.36, Hg: 1.32, Tl: 1.45, Pb: 1.46, Bi: 1.48,
  };
  const cov = (el) => COV[el] || 1.5;

  /** Atom kümesini bağlara göre moleküllere ayırır → [{idx, centroid, formula, els}]. */
  function molecules(atoms, factor = 1.25) {
    const n = atoms.length;
    const cell = 3.2;
    const grid = new Map();
    const key = (i, j, k) => `${i},${j},${k}`;
    atoms.forEach((a, i) => {
      const kk = key(Math.floor(a.x / cell), Math.floor(a.y / cell), Math.floor(a.z / cell));
      if (!grid.has(kk)) grid.set(kk, []);
      grid.get(kk).push(i);
    });
    const seen = new Uint8Array(n);
    const out = [];
    for (let s = 0; s < n; s++) {
      if (seen[s]) continue;
      const idx = [s]; seen[s] = 1;
      const stack = [s];
      while (stack.length) {
        const i = stack.pop(); const a = atoms[i];
        const ci = Math.floor(a.x / cell); const cj = Math.floor(a.y / cell); const ck = Math.floor(a.z / cell);
        for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) {
          for (const j of grid.get(key(ci + p, cj + q, ck + r)) || []) {
            if (seen[j]) continue;
            const b = atoms[j];
            const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
            if (d > 0.1 && d < factor * (cov(a.el) + cov(b.el))) { seen[j] = 1; idx.push(j); stack.push(j); }
          }
        }
      }
      const c = [0, 1, 2].map((k) => idx.reduce((t, i) => t + [atoms[i].x, atoms[i].y, atoms[i].z][k], 0) / idx.length);
      const count = {};
      for (const i of idx) count[atoms[i].el] = (count[atoms[i].el] || 0) + 1;
      const formula = Object.keys(count).sort((x, y) => (x === 'C' ? -2 : x === 'H' ? -1 : 0) - (y === 'C' ? -2 : y === 'H' ? -1 : 0) || x.localeCompare(y))
        .map((e) => e + (count[e] > 1 ? count[e] : '')).join('');
      out.push({ idx, centroid: c, formula, els: count, atoms: idx.map((i) => atoms[i]) });
    }
    return out;
  }

  /**
   * Kristal hücresinden merkez molekül + komşular.
   * @param {{lattice:number[][], atoms:Array}} c kesirli koordinatlı kristal
   * @param {{reps?:number, at?:number[], radius?:number, index?:number}} [opts]
   * @returns {{inside, outside, molecules, pick, center, block}}
   */
  function cluster(c, opts = {}) {
    const L = c.lattice;
    const reps = opts.reps == null ? 2 : Math.max(1, Math.round(opts.reps));
    const block = [];
    for (let i = -reps; i <= reps; i++) for (let j = -reps; j <= reps; j++) for (let k = -reps; k <= reps; k++) {
      for (const a of c.atoms) {
        const f = [a[1] + i, a[2] + j, a[3] + k];
        block.push({ el: a[0], x: f[0] * L[0][0] + f[1] * L[1][0] + f[2] * L[2][0], y: f[0] * L[0][1] + f[1] * L[1][1] + f[2] * L[2][1], z: f[0] * L[0][2] + f[1] * L[1][2] + f[2] * L[2][2] });
      }
    }
    const mols = molecules(block, opts.factor);
    const center = opts.at || [0, 1, 2].map((k) => 0.5 * (L[0][k] + L[1][k] + L[2][k]));
    // Blok kenarında kesilmiş molekülleri atla: bütün atomları kenardan bir hücre içeride olanlar tamdır
    const pad = Math.max(...L.map((v) => Math.hypot(...v)));
    const lo = [0, 1, 2].map((k) => Math.min(...block.map((a) => [a.x, a.y, a.z][k])) + pad);
    const hi = [0, 1, 2].map((k) => Math.max(...block.map((a) => [a.x, a.y, a.z][k])) - pad);
    const whole = (m) => m.atoms.every((a) => [a.x, a.y, a.z].every((v, k) => v >= lo[k] && v <= hi[k]));
    const full = mols.filter(whole);
    const pool = full.length ? full : mols;
    let pick = opts.index != null && mols[opts.index] ? mols[opts.index]
      : pool.reduce((best, m) => {
        const d = Math.hypot(m.centroid[0] - center[0], m.centroid[1] - center[1], m.centroid[2] - center[2]);
        return !best || d < best.d ? { m, d } : best;
      }, null).m;
    const radius = opts.radius == null ? 12 : opts.radius;
    const near = (a) => Math.hypot(a.x - pick.centroid[0], a.y - pick.centroid[1], a.z - pick.centroid[2]) < radius;
    const mine = new Set(pick.idx);
    return { inside: pick.atoms, outside: block.filter((a, i) => !mine.has(i) && near(a)), molecules: mols, pick, center, block };
  }

  /** Parmak izi ve temas tablosu için CSV. */
  function csv(surf, rows) {
    const out = ['# Hirshfeld yüzeyi'];
    out.push(`alan (Å²),${surf.area.toFixed(2)}`);
    out.push(`hacim (Å³),${surf.volume.toFixed(2)}`);
    out.push(`küresellik,${surf.globularity.toFixed(4)}`);
    out.push('');
    out.push('iç,dış,alan (Å²),yüzde');
    for (const r of rows) out.push(`${r.inner},${r.outer},${r.area.toFixed(3)},${r.percent.toFixed(2)}`);
    return out.join('\n');
  }

  M3D.Hirshfeld = { surface, cubeOf, fingerprint, contacts, curvature, voids, csv, nearest, vdw, molecules, cluster, cov };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Hirshfeld;
})(typeof window !== 'undefined' ? window : globalThis);
