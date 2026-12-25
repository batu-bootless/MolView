/*
 * Harmonik titreşim çözümlemesi ve termokimya (arayüzde anında yeniden hesap).
 *
 * Sürücüdeki engines/driver/molview_qm/props/vib.py ve props/thermo.py ile birebir aynı formüller ve
 * sabitler (CODATA 2018). tests/unit/thermo.test.js iki uygulamayı Python'un ürettiği örnek dosyayla
 * (tests/fixtures/qm/thermo_fixture.json) eşitler.
 *
 *  - thermo(): T, P, simetri sayısı, ölçek çarpanları ve yarı-RRHO değişince termokimya (frekanslar aynı)
 *  - harmonic(): izotop değişince Hessian'dan frekansları, modları ve IR yoğunluklarını yeniden çıkarır
 *  - parseNpy(): hesabın yazdığı hessian.npy / apt.npy dosyalarını okur
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  // ---- Sabitler (units.py ile aynı) ----
  const PLANCK = 6.62607015e-34; // J s
  const BOLTZMANN = 1.380649e-23; // J/K
  const AVOGADRO = 6.02214076e23;
  const LIGHT = 299792458.0; // m/s
  const AMU = 1.66053906660e-27; // kg
  const HARTREE_J = 4.3597447222071e-18;
  const BOHR_ANG = 0.529177210903;
  const BOHR_M = 0.529177210903e-10;
  const ATM = 101325.0;
  const CAL = 4.184;
  const HBAR = 1.054571817e-34;
  const ELEMENTARY = 1.602176634e-19;
  const EPS0 = 8.8541878128e-12;
  const HARTREE_KCAL = 627.5094740631;
  const AU2CM = Math.sqrt(HARTREE_J / (AMU * BOHR_M * BOHR_M)) / (2 * Math.PI) / LIGHT * 1e-2;
  const IR_KMMOL = AVOGADRO * Math.PI / (3 * LIGHT * LIGHT) * ELEMENTARY * ELEMENTARY / (4 * Math.PI * EPS0 * AMU) / 1000.0;

  const LINDEP = 1e-7;
  const ROT_ATOM_GHZ = 1e8;
  const LINEAR_TOL = 1e-3;
  const SIGN_TOL = 1e-6; // gösterim yönü: en büyük bileşenin bu kadar yakınındaki ilk bileşen artı
  const BAV_DEFAULT = 1e-44;
  const FREQ0_DEFAULT = 100.0;
  /** Tarayıcıda Hessian'dan yeniden çözümlemenin üst sınırı (3N boyutlu köşegenleştirme). */
  const MAX_ATOMS_JS = 200;

  // ---- Simetrik özdeğer çözümü (Householder üçgenleme + örtük QL; artan sırada) ----
  /**
   * a: n×n simetrik matris (satır dizisi ya da düz dizi). Dönüş: {values, vectors}; vectors[i][j] =
   * j. özvektörün i. bileşeni (sütunlar özvektördür, numpy.linalg.eigh gibi).
   */
  function eigh(a, n) {
    if (n == null) n = a.length;
    const V = new Array(n);
    const flat = !Array.isArray(a[0]) && !(a[0] instanceof Float64Array);
    for (let i = 0; i < n; i++) {
      V[i] = new Float64Array(n);
      for (let j = 0; j < n; j++) V[i][j] = flat ? a[i * n + j] : a[i][j];
    }
    const d = new Float64Array(n);
    const e = new Float64Array(n);
    if (n === 0) return { values: d, vectors: V };
    // tred2
    for (let j = 0; j < n; j++) d[j] = V[n - 1][j];
    for (let i = n - 1; i > 0; i--) {
      let scale = 0;
      let h = 0;
      for (let k = 0; k < i; k++) scale += Math.abs(d[k]);
      if (scale === 0) {
        e[i] = d[i - 1];
        for (let j = 0; j < i; j++) {
          d[j] = V[i - 1][j];
          V[i][j] = 0;
          V[j][i] = 0;
        }
      } else {
        for (let k = 0; k < i; k++) {
          d[k] /= scale;
          h += d[k] * d[k];
        }
        let f = d[i - 1];
        let g = Math.sqrt(h);
        if (f > 0) g = -g;
        e[i] = scale * g;
        h -= f * g;
        d[i - 1] = f - g;
        for (let j = 0; j < i; j++) e[j] = 0;
        for (let j = 0; j < i; j++) {
          f = d[j];
          V[j][i] = f;
          g = e[j] + V[j][j] * f;
          for (let k = j + 1; k <= i - 1; k++) {
            g += V[k][j] * d[k];
            e[k] += V[k][j] * f;
          }
          e[j] = g;
        }
        f = 0;
        for (let j = 0; j < i; j++) {
          e[j] /= h;
          f += e[j] * d[j];
        }
        const hh = f / (h + h);
        for (let j = 0; j < i; j++) e[j] -= hh * d[j];
        for (let j = 0; j < i; j++) {
          f = d[j];
          g = e[j];
          for (let k = j; k <= i - 1; k++) V[k][j] -= f * e[k] + g * d[k];
          d[j] = V[i - 1][j];
          V[i][j] = 0;
        }
      }
      d[i] = h;
    }
    for (let i = 0; i < n - 1; i++) {
      V[n - 1][i] = V[i][i];
      V[i][i] = 1.0;
      const h = d[i + 1];
      if (h !== 0) {
        for (let k = 0; k <= i; k++) d[k] = V[k][i + 1] / h;
        for (let j = 0; j <= i; j++) {
          let g = 0;
          for (let k = 0; k <= i; k++) g += V[k][i + 1] * V[k][j];
          for (let k = 0; k <= i; k++) V[k][j] -= g * d[k];
        }
      }
      for (let k = 0; k <= i; k++) V[k][i + 1] = 0;
    }
    for (let j = 0; j < n; j++) {
      d[j] = V[n - 1][j];
      V[n - 1][j] = 0;
    }
    V[n - 1][n - 1] = 1.0;
    e[0] = 0;
    // tql2
    for (let i = 1; i < n; i++) e[i - 1] = e[i];
    e[n - 1] = 0;
    let f = 0;
    let tst1 = 0;
    const eps = 2 ** -52;
    for (let l = 0; l < n; l++) {
      tst1 = Math.max(tst1, Math.abs(d[l]) + Math.abs(e[l]));
      let m = l;
      while (m < n) {
        if (Math.abs(e[m]) <= eps * tst1) break;
        m++;
      }
      if (m > l) {
        let iter = 0;
        do {
          if (++iter > 200) throw new Error('Özdeğer çözümü yakınsamadı');
          let g = d[l];
          let p = (d[l + 1] - g) / (2 * e[l]);
          let r = Math.hypot(p, 1);
          if (p < 0) r = -r;
          d[l] = e[l] / (p + r);
          d[l + 1] = e[l] * (p + r);
          const dl1 = d[l + 1];
          let h = g - d[l];
          for (let i = l + 2; i < n; i++) d[i] -= h;
          f += h;
          p = d[m];
          let c = 1;
          let c2 = c;
          let c3 = c;
          const el1 = e[l + 1];
          let s = 0;
          let s2 = 0;
          for (let i = m - 1; i >= l; i--) {
            c3 = c2;
            c2 = c;
            s2 = s;
            g = c * e[i];
            h = c * p;
            r = Math.hypot(p, e[i]);
            e[i + 1] = s * r;
            s = e[i] / r;
            c = p / r;
            p = c * d[i] - s * g;
            d[i + 1] = h + s * (c * g + s * d[i]);
            for (let k = 0; k < n; k++) {
              h = V[k][i + 1];
              V[k][i + 1] = s * V[k][i] + c * h;
              V[k][i] = c * V[k][i] - s * h;
            }
          }
          p = (-s * s2 * c3 * el1 * e[l]) / dl1;
          e[l] = s * p;
          d[l] = c * p;
        } while (Math.abs(e[l]) > eps * tst1);
      }
      d[l] += f;
      e[l] = 0;
    }
    for (let i = 0; i < n - 1; i++) {
      let k = i;
      let p = d[i];
      for (let j = i + 1; j < n; j++) {
        if (d[j] < p) {
          k = j;
          p = d[j];
        }
      }
      if (k !== i) {
        d[k] = d[i];
        d[i] = p;
        for (let j = 0; j < n; j++) {
          const t = V[j][i];
          V[j][i] = V[j][k];
          V[j][k] = t;
        }
      }
    }
    return { values: d, vectors: V };
  }

  // ---- .npy okuyucu (hesabın yazdığı Hessian ve dipol türevleri) ----
  function toBytes(src) {
    if (src instanceof Uint8Array) return src;
    if (src instanceof ArrayBuffer) return new Uint8Array(src);
    if (ArrayBuffer.isView(src)) return new Uint8Array(src.buffer, src.byteOffset, src.byteLength);
    if (typeof src === 'string') {
      // base64 (qm:readFile {encoding:'base64'})
      if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(src, 'base64'));
      const bin = atob(src);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    throw new Error('npy: tanınmayan veri');
  }

  /** {shape, data: Float64Array, fortran} — yalnız sayısal küçük-uçlu türler (f8, f4, i8, i4). */
  function parseNpy(src) {
    const b = toBytes(src);
    if (b.length < 10 || b[0] !== 0x93 || String.fromCharCode(...b.slice(1, 6)) !== 'NUMPY') throw new Error('npy: geçersiz dosya');
    const major = b[6];
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let hlen;
    let off;
    if (major === 1) {
      hlen = dv.getUint16(8, true);
      off = 10;
    } else if (major === 2 || major === 3) {
      hlen = dv.getUint32(8, true);
      off = 12;
    } else throw new Error(`npy: desteklenmeyen sürüm ${major}`);
    let header = '';
    for (let i = 0; i < hlen; i++) header += String.fromCharCode(b[off + i]);
    const descr = (/'descr'\s*:\s*'([^']+)'/.exec(header) || [])[1];
    const fortran = /'fortran_order'\s*:\s*True/.test(header);
    const shapeTxt = (/'shape'\s*:\s*\(([^)]*)\)/.exec(header) || [])[1];
    if (!descr || shapeTxt == null) throw new Error('npy: başlık okunamadı');
    const shape = shapeTxt.split(',').map((s) => s.trim()).filter(Boolean).map(Number);
    const count = shape.reduce((p, v) => p * v, 1);
    const start = off + hlen;
    const data = new Float64Array(count);
    const kinds = { '<f8': [8, (o) => dv.getFloat64(o, true)], '<f4': [4, (o) => dv.getFloat32(o, true)],
      '<i8': [8, (o) => Number(dv.getBigInt64(o, true))], '<i4': [4, (o) => dv.getInt32(o, true)] };
    const kind = kinds[descr === '|f8' ? '<f8' : descr];
    if (!kind) throw new Error(`npy: desteklenmeyen veri türü ${descr}`);
    if (start + count * kind[0] > b.length) throw new Error('npy: dosya eksik');
    for (let i = 0; i < count; i++) data[i] = kind[1](start + i * kind[0]);
    if (fortran && shape.length > 1) {
      // Sütun öncelikli → satır öncelikli
      const out = new Float64Array(count);
      const strides = shape.map((_, i) => shape.slice(0, i).reduce((p, v) => p * v, 1));
      const idx = new Array(shape.length).fill(0);
      for (let r = 0; r < count; r++) {
        let src2 = 0;
        for (let k = 0; k < shape.length; k++) src2 += idx[k] * strides[k];
        out[r] = data[src2];
        for (let k = shape.length - 1; k >= 0; k--) {
          if (++idx[k] < shape[k]) break;
          idx[k] = 0;
        }
      }
      return { shape, data: out, fortran: false };
    }
    return { shape, data, fortran };
  }

  // ---- Geometri yardımcıları ----
  const coordsBohr = (coordsAng) => coordsAng.map((c) => [c[0] / BOHR_ANG, c[1] / BOHR_ANG, c[2] / BOHR_ANG]);

  function centerOfMass(m, x) {
    let mt = 0;
    const c = [0, 0, 0];
    for (let a = 0; a < m.length; a++) {
      mt += m[a];
      for (let k = 0; k < 3; k++) c[k] += m[a] * x[a][k];
    }
    return c.map((v) => v / mt);
  }

  /** Kütle merkezine göre eylemsizlik tensörü (amu·Bohr²). */
  function inertia(m, x) {
    const c = centerOfMass(m, x);
    const im = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let a = 0; a < m.length; a++) {
      const r = [x[a][0] - c[0], x[a][1] - c[1], x[a][2] - c[2]];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) im[i][j] += m[a] * r[i] * r[j];
    }
    const tr = im[0][0] + im[1][1] + im[2][2];
    return im.map((row, i) => row.map((v, j) => (i === j ? tr : 0) - v));
  }

  /** A ≥ B ≥ C (GHz); sıfır moment için sonsuz. x: Bohr. */
  function rotationalConstantsGHz(m, x) {
    const e = Array.from(eigh(inertia(m, x), 3).values).sort((p, q) => p - q).map((v) => (Math.abs(v) < 1e-9 ? 0 : v));
    const unit = HBAR / (4 * Math.PI * AMU * BOHR_M * BOHR_M);
    return e.map((v) => (v === 0 ? Infinity : (unit / v) * 1e-9));
  }

  function rotorType(rot) {
    if (rot.every((v) => v > ROT_ATOM_GHZ)) return 'atom';
    if (rot[0] > ROT_ATOM_GHZ && rot[1] - rot[2] < LINEAR_TOL) return 'linear';
    return 'nonlinear';
  }

  /** Kütle ağırlıklı öteleme ve dönme vektörleri (3N uzunlukta). */
  function trVectors(m, x, rtype) {
    const n = m.length;
    const c = centerOfMass(m, x);
    const r = x.map((p) => [p[0] - c[0], p[1] - c[1], p[2] - c[2]]);
    const sm = m.map(Math.sqrt);
    const vecs = [];
    for (let k = 0; k < 3; k++) {
      const v = new Float64Array(3 * n);
      for (let a = 0; a < n; a++) v[3 * a + k] = sm[a];
      vecs.push(v);
    }
    if (rtype === 'atom') return vecs;
    const { vectors } = eigh(inertia(m, x), 3);
    // numpy: axes[:, ::-1] — en büyük momentli eksen önce
    const ax = [2, 1, 0].map((j) => [vectors[0][j], vectors[1][j], vectors[2][j]]);
    const [ex, ey, ez] = ax;
    const rx = new Float64Array(3 * n);
    const ry = new Float64Array(3 * n);
    const rz = new Float64Array(3 * n);
    for (let a = 0; a < n; a++) {
      const cx = r[a][0] * ex[0] + r[a][1] * ex[1] + r[a][2] * ex[2];
      const cy = r[a][0] * ey[0] + r[a][1] * ey[1] + r[a][2] * ey[2];
      const cz = r[a][0] * ez[0] + r[a][1] * ez[1] + r[a][2] * ez[2];
      for (let k = 0; k < 3; k++) {
        rx[3 * a + k] = sm[a] * (cy * ez[k] - cz * ey[k]);
        ry[3 * a + k] = sm[a] * (cz * ex[k] - cx * ez[k]);
        rz[3 * a + k] = sm[a] * (cx * ey[k] - cy * ex[k]);
      }
    }
    vecs.push(rx, ry);
    if (rtype !== 'linear') vecs.push(rz);
    return vecs;
  }

  /** (N,N,3,3) ya da (3N,3N) Hessian → simetrik 3N×3N satır dizisi. */
  function asMatrix(hess) {
    const shape = hess.shape;
    const data = hess.data;
    let dim;
    let get;
    if (shape.length === 4) {
      const nat = shape[0];
      dim = 3 * nat;
      get = (i, j) => {
        const A = Math.floor(i / 3);
        const x = i % 3;
        const B = Math.floor(j / 3);
        const y = j % 3;
        return data[((A * nat + B) * 3 + x) * 3 + y];
      };
    } else if (shape.length === 2 && shape[0] === shape[1]) {
      dim = shape[0];
      get = (i, j) => data[i * dim + j];
    } else throw new Error('Hessian boyutu tanınmadı');
    const h = new Array(dim);
    for (let i = 0; i < dim; i++) h[i] = new Float64Array(dim);
    for (let i = 0; i < dim; i++) for (let j = 0; j < dim; j++) h[i][j] = 0.5 * (get(i, j) + get(j, i));
    return h;
  }

  /** Modlar için gösterim yönü: en büyük bileşene (toleranslı) yakın ilk bileşen artı işaretli. */
  function signOf(vec) {
    let mx = 0;
    for (let i = 0; i < vec.length; i++) mx = Math.max(mx, Math.abs(vec[i]));
    for (let i = 0; i < vec.length; i++) {
      if (Math.abs(vec[i]) >= mx - SIGN_TOL) return vec[i] < 0 ? -1 : 1;
    }
    return 1;
  }

  /**
   * Harmonik çözümleme (vib.py harmonic ile aynı).
   * coordsAng: [[x,y,z]…] Å; hess: {shape, data} Eh/Bohr²; masses: amu.
   * Dönüş: {freqs, normMode, modes, reducedMass, forceConst, eig, rotor, rotConst, nImag}
   * normMode/modes: mod başına 3N uzunlukta Float64Array.
   */
  function harmonic(coordsAng, hess, masses, project = true) {
    const m = Array.from(masses, Number);
    const n = m.length;
    if (coordsAng.length !== n) throw new Error('Kütle ve koordinat sayısı uyuşmuyor');
    const x = coordsBohr(coordsAng);
    const rot = rotationalConstantsGHz(m, x);
    const rtype = rotorType(rot);
    if (n === 1) {
      return { freqs: new Float64Array(0), normMode: [], modes: [], reducedMass: new Float64Array(0), forceConst: new Float64Array(0),
        eig: new Float64Array(0), rotor: rtype, rotConst: rot, nImag: 0 };
    }
    const h = asMatrix(hess);
    const dim = 3 * n;
    if (h.length !== dim) throw new Error('Hessian boyutu atom sayısıyla uyuşmuyor');
    const w = new Float64Array(dim);
    for (let a = 0; a < n; a++) for (let k = 0; k < 3; k++) w[3 * a + k] = 1 / Math.sqrt(m[a]);
    const hm = h.map((row, i) => row.map((v, j) => v * w[i] * w[j]));
    let k;
    let v; // v[i][q]: q. modun 3N bileşeni (sütun)
    if (project) {
      // Öteleme/dönme vektörlerini dikleştir (değiştirilmiş Gram–Schmidt; numpy QR ile aynı alt uzay)
      const q = [];
      for (const t of trVectors(m, x, rtype)) {
        const u = Float64Array.from(t);
        for (const b of q) {
          let dot = 0;
          for (let i = 0; i < dim; i++) dot += u[i] * b[i];
          for (let i = 0; i < dim; i++) u[i] -= dot * b[i];
        }
        let nrm = 0;
        for (let i = 0; i < dim; i++) nrm += u[i] * u[i];
        nrm = Math.sqrt(nrm);
        if (nrm > 1e-12) q.push(u.map((val) => val / nrm));
      }
      const p = new Array(dim);
      for (let i = 0; i < dim; i++) {
        p[i] = new Float64Array(dim);
        for (let j = 0; j < dim; j++) {
          let s = i === j ? 1 : 0;
          for (const b of q) s -= b[i] * b[j];
          p[i][j] = s;
        }
      }
      const pe = eigh(p, dim);
      const keep = [];
      for (let j = 0; j < dim; j++) if (pe.values[j] > LINDEP) keep.push(j);
      const nb = keep.length;
      const B = new Array(dim); // dim × nb
      for (let i = 0; i < dim; i++) B[i] = Float64Array.from(keep, (j) => pe.vectors[i][j]);
      // hb = Bᵀ hm B
      const hmB = new Array(dim);
      for (let i = 0; i < dim; i++) {
        hmB[i] = new Float64Array(nb);
        for (let l = 0; l < dim; l++) {
          const hv = hm[i][l];
          if (hv === 0) continue;
          const bl = B[l];
          for (let c = 0; c < nb; c++) hmB[i][c] += hv * bl[c];
        }
      }
      const hb = new Array(nb);
      for (let r = 0; r < nb; r++) {
        hb[r] = new Float64Array(nb);
        for (let i = 0; i < dim; i++) {
          const bir = B[i][r];
          if (bir === 0) continue;
          for (let c = 0; c < nb; c++) hb[r][c] += bir * hmB[i][c];
        }
      }
      for (let r = 0; r < nb; r++) for (let c = r + 1; c < nb; c++) hb[r][c] = hb[c][r] = 0.5 * (hb[r][c] + hb[c][r]);
      const he = eigh(hb, nb);
      k = he.values;
      v = new Array(dim);
      for (let i = 0; i < dim; i++) {
        v[i] = new Float64Array(nb);
        for (let r = 0; r < nb; r++) {
          const bir = B[i][r];
          if (bir === 0) continue;
          for (let c = 0; c < nb; c++) v[i][c] += bir * he.vectors[r][c];
        }
      }
    } else {
      const he = eigh(hm, dim);
      k = he.values;
      v = he.vectors;
    }
    const nm = k.length;
    const dyne = (1e-2 * HARTREE_J) / (BOHR_M * BOHR_M);
    const freqs = new Float64Array(nm);
    const red = new Float64Array(nm);
    const fc = new Float64Array(nm);
    const normMode = [];
    const modes = [];
    let nImag = 0;
    for (let qi = 0; qi < nm; qi++) {
      freqs[qi] = Math.sign(k[qi]) * Math.sqrt(Math.abs(k[qi])) * AU2CM;
      if (freqs[qi] < 0) nImag++;
      const nmv = new Float64Array(dim);
      let ss = 0;
      for (let i = 0; i < dim; i++) {
        nmv[i] = w[i] * v[i][qi];
        ss += nmv[i] * nmv[i];
      }
      red[qi] = 1 / ss;
      const len = Math.sqrt(ss);
      const md = nmv.map((val) => val / len);
      const sg = signOf(md);
      if (sg < 0) {
        for (let i = 0; i < dim; i++) {
          md[i] = -md[i];
          nmv[i] = -nmv[i];
        }
      }
      normMode.push(nmv);
      modes.push(md);
      fc[qi] = red[qi] * k[qi] * dyne;
    }
    return { freqs, normMode, modes, reducedMass: red, forceConst: fc, eig: Float64Array.from(k), rotor: rtype, rotConst: rot, nImag };
  }

  /** APT {shape:[N,3,3], data} — apt[A,x,y] = ∂μ_y/∂R_Ax (e) — ile mod başına IR yoğunluğu (km/mol). */
  function irIntensities(normMode, apt) {
    const p = apt.data || apt;
    const dim = p.length / 3;
    return Float64Array.from(normMode, (q) => {
      let s = 0;
      for (let t = 0; t < 3; t++) {
        let dq = 0;
        for (let i = 0; i < dim; i++) dq += q[i] * p[i * 3 + t];
        s += dq * dq;
      }
      return IR_KMMOL * s;
    });
  }

  /**
   * VCD dönme şiddetleri (10⁻⁴⁴ esu²·cm²): R = ½ (∂μ/∂Q)·(∂μ_mag/∂Q̇). aat[A,x,y] = ∂μ_mag,y/∂Ṙ_Ax (a.b.);
   * sürücüdeki props/vcd.py ile aynı.
   */
  const VCD_ROT = (0.5 / 1822.888486209) * 7.2973525693e-3 * 2.541746473e-18 ** 2 * 1e44;
  function rotationalStrengths(normMode, apt, aat) {
    const p = apt.data || apt;
    const g = aat.data || aat;
    return Float64Array.from(normMode, (q) => {
      let s = 0;
      for (let t = 0; t < 3; t++) {
        let a = 0;
        let b = 0;
        for (let i = 0; i < p.length / 3; i++) { a += q[i] * p[i * 3 + t]; b += q[i] * g[i * 3 + t]; }
        s += a * b;
      }
      return VCD_ROT * s;
    });
  }

  /**
   * Raman aktivitesi (Å⁴/amu), depolarizasyon ve ROA değişmezleri [αG', β(G')², β(A)²] (10⁻⁴ Å⁴/amu).
   * tens: {shape: [3N, 9 | 45], data} = ∂(α, G', A)/∂R; omega: lazer frekansı (Eh). Sürücüdeki props/roa.py ile aynı.
   */
  function scattering(normMode, tens, omega = 0) {
    const p = tens.shape[1];
    const d = tens.data;
    const k2 = BOHR_ANG ** 2;
    const roa = p === 45 ? [] : null;
    const act = [];
    const depol = [];
    for (const q of normMode) {
      const t = new Float64Array(p);
      for (let i = 0; i < q.length; i++) for (let j = 0; j < p; j++) t[j] += q[i] * d[i * p + j];
      const tr = t[0] + t[4] + t[8];
      const a = (tr / 3) * k2;
      const g2 = 0.5 * ((t[0] - t[4]) ** 2 + (t[4] - t[8]) ** 2 + (t[8] - t[0]) ** 2 + 6 * (t[1] ** 2 + t[5] ** 2 + t[2] ** 2)) * k2 * k2;
      const den = 45 * a * a + 4 * g2;
      act.push(45 * a * a + 7 * g2);
      depol.push(den > 1e-14 ? (3 * g2) / den : 0);
      if (!roa) continue;
      let ag = 0;
      let ba = 0;
      const trG = t[9] + t[13] + t[17];
      for (let i = 0; i < 9; i++) ag += t[i] * t[9 + i];
      for (const [i, c, e, s] of LEVI) for (let b = 0; b < 3; b++) ba += s * t[3 * i + b] * t[18 + 9 * c + 3 * e + b];
      const f = ((k2 * k2) / 137.035999084) * 1e4;
      roa.push([((tr * trG) / 9) * f, 0.5 * (3 * ag - tr * trG) * f, 0.5 * omega * ba * f]);
    }
    return { act, depol, roa };
  }
  const LEVI = [[0, 1, 2, 1], [1, 2, 0, 1], [2, 0, 1, 1], [0, 2, 1, -1], [2, 1, 0, -1], [1, 0, 2, -1]];

  // ---- Termokimya (thermo.py ile aynı) ----
  const FIXED_SIGMA = { C1: 1, Ci: 1, Cs: 1, Coov: 1, 'C∞v': 1, SO3: 1, Kh: 1, Dooh: 2, 'D∞h': 2, T: 12, Td: 12, Th: 12, O: 24, Oh: 24, I: 60, Ih: 60 };

  function symmetryNumber(group) {
    const g = String(group || 'C1');
    if (FIXED_SIGMA[g] != null) return FIXED_SIGMA[g];
    const digits = g.replace(/\D/g, '');
    const n = digits ? parseInt(digits, 10) : 1;
    if (g[0] === 'C') return n;
    if (g[0] === 'D') return 2 * n;
    if (g[0] === 'S') return Math.max(1, Math.floor(n / 2));
    return 1;
  }

  function num(v, def) {
    if (v == null || v === '') return def;
    const x = Number(v);
    return Number.isFinite(x) ? x : NaN;
  }

  /**
   * Termokimya. opts: {mult, temperature, pressure_atm, sym_number, qrrho, qrrho_enthalpy, freq0, bav,
   * freq_scale, zpe_scale} (result.json'daki thermo_options ile aynı anahtarlar).
   * Enerjiler Eh, S/Cv/Cp Eh/K (molekül başına).
   */
  function thermo(e0, freqsCm, masses, coordsAng, opts = {}) {
    const T = num(opts.temperature, 298.15);
    const Patm = num(opts.pressure_atm != null ? opts.pressure_atm : opts.pressure, 1.0);
    const P = Patm * ATM;
    if (!(T > 0)) throw new Error('Sıcaklık sıfırdan büyük olmalı');
    if (!(P > 0)) throw new Error('Basınç sıfırdan büyük olmalı');
    const sigma = num(opts.sym_number, 1);
    if (!(sigma >= 1)) throw new Error('Simetri sayısı en az 1 olmalı');
    const mult = Math.trunc(num(opts.mult, 1));
    const qrrho = !!opts.qrrho;
    const qrrhoH = !!opts.qrrho_enthalpy;
    const freq0 = num(opts.freq0, FREQ0_DEFAULT);
    const bav = num(opts.bav, BAV_DEFAULT);
    const fscale = num(opts.freq_scale, 1.0);
    const zscale = num(opts.zpe_scale, num(opts.freq_scale, 1.0));
    const kB = BOLTZMANN;
    const h = PLANCK;
    const c = LIGHT;
    const R = kB / HARTREE_J;
    const m = Array.from(masses, Number);
    const x = coordsBohr(coordsAng);
    const out = { T, P_atm: Patm, sym_number: sigma, mult, E0: e0, qrrho, qrrho_enthalpy: qrrhoH, freq0, bav, freq_scale: fscale, zpe_scale: zscale };
    const parts = {};
    parts.elec = { E: 0, H: 0, S: R * Math.log(Math.max(1, mult)), Cv: 0, Cp: 0 };
    const mtot = m.reduce((s, v) => s + v, 0) * AMU;
    const qTr = (2 * Math.PI * mtot * kB * T / (h * h)) ** 1.5 * kB * T / P;
    parts.trans = { E: 1.5 * R * T, H: 2.5 * R * T, S: R * (2.5 + Math.log(qTr)), Cv: 1.5 * R, Cp: 2.5 * R };
    const rot = rotationalConstantsGHz(m, x);
    const rtype = m.length > 1 ? rotorType(rot) : 'atom';
    out.rotor = rtype;
    out.rot_const_ghz = rot.map((v) => (Number.isFinite(v) ? v : null));
    if (rtype === 'atom') parts.rot = { E: 0, H: 0, S: 0, Cv: 0, Cp: 0 };
    else if (rtype === 'linear') {
      const qRot = kB * T / (sigma * h * rot[1] * 1e9);
      parts.rot = { E: R * T, H: R * T, S: R * (1 + Math.log(qRot)), Cv: R, Cp: R };
    } else {
      const prod = rot[0] * 1e9 * (rot[1] * 1e9) * (rot[2] * 1e9);
      const qRot = (kB * T / h) ** 1.5 * Math.sqrt(Math.PI) / (sigma * Math.sqrt(prod));
      parts.rot = { E: 1.5 * R * T, H: 1.5 * R * T, S: R * (1.5 + Math.log(qRot)), Cv: 1.5 * R, Cp: 1.5 * R };
    }
    const f = Array.from(freqsCm, Number);
    const pos = f.filter((v) => v > 0);
    out.n_modes_used = pos.length;
    out.n_imag_excluded = f.filter((v) => v < 0).length;
    const toK = 100 * c * h / kB;
    let zpe = 0;
    let eVib = 0;
    let sVib = 0;
    let cv = 0;
    for (const nu of pos) {
      const thF = nu * fscale * toK;
      const thZ = nu * zscale * toK;
      const rt = thF / T;
      const ex = Math.exp(-rt);
      const zi = 0.5 * R * thZ;
      let si = R * (rt * ex / (1 - ex) - Math.log(1 - ex));
      let ei = zi + R * thF * ex / (1 - ex);
      const ci = R * (ex * rt * rt / ((1 - ex) * (1 - ex)));
      if (qrrho || qrrhoH) {
        const fs = nu * fscale;
        const wq = 1 / (1 + (freq0 / fs) ** 4);
        if (qrrho) {
          let mu = h / (8 * Math.PI * Math.PI * fs * c * 100);
          mu = mu * bav / (mu + bav);
          const sFree = R * (0.5 + 0.5 * Math.log(8 * Math.PI ** 3 * mu * kB * T / (h * h)));
          si = wq * si + (1 - wq) * sFree;
        }
        if (qrrhoH) ei = wq * ei + (1 - wq) * 0.5 * R * T;
      }
      zpe += zi;
      eVib += ei;
      sVib += si;
      cv += ci;
    }
    parts.vib = { E: eVib, H: eVib, S: sVib, Cv: cv, Cp: cv };
    for (const p of Object.values(parts)) p.G = p.H - T * p.S;
    out.parts = parts;
    const tot = {};
    for (const key of ['E', 'H', 'S', 'Cv', 'Cp', 'G']) tot[key] = Object.values(parts).reduce((s, p) => s + p[key], 0);
    out.ZPE = zpe;
    out.E_0K = e0 + zpe;
    out.U = e0 + tot.E;
    out.H = e0 + tot.H;
    out.G = e0 + tot.G;
    out.S = tot.S;
    out.Cv = tot.Cv;
    out.Cp = tot.Cp;
    out.corr = { zpe, U: tot.E, H: tot.H, G: tot.G };
    return out;
  }

  /** Atom kütleleri: varsayılan izotoplar, isotopes = {atom sırası (0'dan): kütle numarası}. */
  function massesFor(symbols, isotopes) {
    const I = M3D.ISOTOPES || (typeof require === 'function' ? require('./data/isotopes.js') : null);
    if (!I) throw new Error('İzotop tablosu yüklenmedi');
    const out = symbols.map((s) => {
      const v = I.defaultMass(s);
      if (v == null) throw new Error(`${s} için izotop kütlesi tanımlı değil`);
      return v;
    });
    for (const [k, A] of Object.entries(isotopes || {})) {
      const i = Number(k);
      if (!Number.isInteger(i) || i < 0 || i >= symbols.length) throw new Error(`İzotop seçimi: ${i + 1}. atom yok`);
      const v = I.massOf(symbols[i], A);
      if (v == null) throw new Error(`${A}${symbols[i]} izotopu tabloda yok`);
      out[i] = v;
    }
    return out;
  }


  /* ---------- Engelli dönücü (Pitzer–Gwinn) ---------- */
  /** Küçük doğrusal sistem çözücüsü (kısmi pivotlu Gauss). */
  function solveLin(A, b) {
    const n = b.length;
    const M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-300) throw new Error('Tekil sistem');
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c] / M[c][c];
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map((r, i) => r[n] / r[i]);
  }

  /**
   * Burulma potansiyelinin periyodik Fourier uydurması. phiDeg: açılar (°), V: enerjiler (herhangi bir birim).
   * Tarama tam turun (360°) bir tam bölenini kapsamalıdır (ör. 120° ya da 360°); uç noktalar aynı açıya denk gelirse biri atılır.
   * @returns {{m, order, coef, V(φ°), d2(φ°), min, max}} m: potansiyelin tekrar katı (360/kapsam)
   */
  function torsionFit(phiDeg, V, { order } = {}) {
    const pts = phiDeg.map((p, i) => [Number(p), Number(V[i])]).filter(([p, v]) => Number.isFinite(p) && Number.isFinite(v));
    if (pts.length < 3) throw new Error('Burulma potansiyeli için en az 3 nokta gerekir');
    const lo = Math.min(...pts.map((q) => q[0]));
    const hi = Math.max(...pts.map((q) => q[0]));
    const span = hi - lo;
    const m = Math.round(360 / span);
    if (!(m >= 1) || Math.abs(span - 360 / m) > 2) throw new Error('Tarama tam turun bir tam bölenini kapsamalı (ör. 120°, 180° ya da 360°)');
    const per = 360 / m;
    const uniq = [];
    for (const [p, v] of pts) {
      const ph = ((p - lo) % per + per) % per;
      if (!uniq.some((u) => Math.abs(u[0] - ph) < 1e-6 || Math.abs(Math.abs(u[0] - ph) - per) < 1e-6)) uniq.push([ph + lo, v]);
    }
    const K = Math.max(1, Math.min(order || 8, Math.floor((uniq.length - 1) / 2)));
    const basis = (phi) => {
      const t = (phi * Math.PI / 180) * m;
      const row = [1];
      for (let k = 1; k <= K; k++) row.push(Math.cos(k * t), Math.sin(k * t));
      return row;
    };
    const nb = 2 * K + 1;
    const A = Array.from({ length: nb }, () => new Array(nb).fill(0));
    const b = new Array(nb).fill(0);
    for (const [p, v] of uniq) {
      const r = basis(p);
      for (let i = 0; i < nb; i++) { b[i] += r[i] * v; for (let j = 0; j < nb; j++) A[i][j] += r[i] * r[j]; }
    }
    for (let i = 1; i < nb; i++) A[i][i] += 1e-12;
    const coef = solveLin(A, b);
    const Vf = (phi) => basis(phi).reduce((s, x, i) => s + x * coef[i], 0);
    const d2 = (phi) => {
      const t = (phi * Math.PI / 180) * m;
      let s = 0;
      for (let k = 1; k <= K; k++) s -= (k * m) ** 2 * (coef[2 * k - 1] * Math.cos(k * t) + coef[2 * k] * Math.sin(k * t));
      return s; // V''(φ) (birim/rad²)
    };
    let min = { phi: lo, V: Infinity };
    let max = { phi: lo, V: -Infinity };
    for (let i = 0; i < 3600; i++) {
      const ph = i / 10;
      const v = Vf(ph);
      if (v < min.V) min = { phi: ph, V: v };
      if (v > max.V) max = { phi: ph, V: v };
    }
    return { m, order: K, coef, V: Vf, d2, min, max, points: uniq.length };
  }

  /** Eksen çevresinde dönen üst grubun indirgenmiş eylemsizlik momenti I(2,1) (amu·Å²). top: dönen atomların sıraları, axis: [b, c]. */
  function reducedInertia(masses, coordsAng, top, axis) {
    const [ib, ic] = axis;
    const pb = coordsAng[ib];
    const pc = coordsAng[ic];
    const u = [pc[0] - pb[0], pc[1] - pb[1], pc[2] - pb[2]];
    const L = Math.hypot(...u);
    if (!(L > 1e-6)) throw new Error('Dönme ekseni tanımsız');
    const e = u.map((x) => x / L);
    const perp2 = (p) => {
      const d = [p[0] - pb[0], p[1] - pb[1], p[2] - pb[2]];
      const t = d[0] * e[0] + d[1] * e[1] + d[2] * e[2];
      return d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - t * t;
    };
    const inTop = new Set(top);
    let I1 = 0;
    let I2 = 0;
    coordsAng.forEach((p, i) => { const v = masses[i] * perp2(p); if (inTop.has(i)) I1 += v; else I2 += v; });
    if (!(I1 > 0) || !(I2 > 0)) throw new Error('Dönen grup ya da gövde boş');
    return { I: (I1 * I2) / (I1 + I2), Itop: I1, Ibody: I2 };
  }

  /**
   * Pitzer–Gwinn engelli dönücü düzeltmesi: burulma modunun kuantum harmonik katkısı, klasik engelli dönücü / klasik
   * harmonik oranıyla çarpılır (Pitzer & Gwinn 1942; Truhlar 1991, J. Comput. Chem. 12, 266).
   * fit: torsionFit sonucu (V Eh cinsinden), I: indirgenmiş eylemsizlik momenti (amu·Å²), sigma: iç dönme simetri sayısı
   * (varsayılan fit.m), nuCm: harmonik frekans (verilmezse potansiyelin en düşük noktasındaki eğrilikten).
   * @returns farklar (Eh, Eh/K): {dU, dH, dS, dG, dCv, nuCm, ratio, free, harmonic, barrierEh, sigma}
   */
  function hinderedRotor(fit, I, { T = 298.15, sigma, nuCm } = {}) {
    if (!(T > 0)) throw new Error('Sıcaklık sıfırdan büyük olmalı');
    const sg = sigma || fit.m;
    const Ikg = I * AMU * 1e-20;
    const EhJ = HARTREE_J;
    const k2 = fit.d2(fit.min.phi) * EhJ; // J/rad²
    let nu = nuCm;
    if (!(nu > 0)) {
      if (!(k2 > 0)) throw new Error('Potansiyelin en düşük noktasında eğrilik pozitif değil');
      nu = Math.sqrt(k2 / Ikg) / (2 * Math.PI) / (LIGHT * 100);
    }
    const nuHz = nu * LIGHT * 100;
    const N = 1440;
    const lnRatio = (t) => {
      const kT = BOLTZMANN * t;
      let integ = 0;
      for (let i = 0; i < N; i++) integ += Math.exp(-(fit.V(i * 360 / N) - fit.min.V) * EhJ / kT);
      integ *= 2 * Math.PI / N;
      const qhr = Math.sqrt(2 * Math.PI * Ikg * kT) / PLANCK * integ / sg;
      const qho = kT / (PLANCK * nuHz);
      return Math.log(qhr / qho);
    };
    const R = BOLTZMANN / HARTREE_J;
    const dT = Math.max(1e-3, T * 1e-4);
    const f0 = lnRatio(T);
    const fp = lnRatio(T + dT);
    const fm = lnRatio(T - dT);
    const d1 = (fp - fm) / (2 * dT);
    const dd = (fp - 2 * f0 + fm) / (dT * dT);
    const dU = R * T * T * d1;
    const dS = R * f0 + dU / T;
    const dG = -R * T * f0;
    const dCv = R * (2 * T * d1 + T * T * dd);
    // Karşılaştırma: serbest dönücü ve harmonik osilatör (kuantum) entropileri
    const x = PLANCK * nuHz / (BOLTZMANN * T);
    const sHO = R * (x / (Math.exp(x) - 1) - Math.log(1 - Math.exp(-x)));
    const qFree = Math.sqrt(2 * Math.PI * Ikg * BOLTZMANN * T) / PLANCK * 2 * Math.PI / sg;
    const sFree = R * (Math.log(qFree) + 0.5);
    return { dU, dH: dU, dS, dG, dCv, nuCm: nu, ratio: Math.exp(f0), sigma: sg, barrierEh: fit.max.V - fit.min.V, S_ho: sHO, S_free: sFree, S_hr: sHO + dS, T };
  }

  // ---- Birimler (mol başına) ----
  const perMol = {
    kcal: (eh) => eh * HARTREE_KCAL,
    kj: (eh) => eh * HARTREE_KCAL * CAL,
    calMolK: (ehK) => (ehK * HARTREE_J * AVOGADRO) / CAL,
    jMolK: (ehK) => ehK * HARTREE_J * AVOGADRO,
  };

  M3D.Thermo = {
    CONST: { PLANCK, BOLTZMANN, AVOGADRO, LIGHT, AMU, HARTREE_J, BOHR_ANG, BOHR_M, ATM, CAL, AU2CM, IR_KMMOL, HARTREE_KCAL },
    LINDEP, ROT_ATOM_GHZ, LINEAR_TOL, BAV_DEFAULT, FREQ0_DEFAULT, MAX_ATOMS_JS,
    eigh, parseNpy, inertia, rotationalConstantsGHz, rotorType, trVectors, asMatrix, harmonic, irIntensities, rotationalStrengths, scattering,
    symmetryNumber, thermo, massesFor, perMol, torsionFit, reducedInertia, hinderedRotor,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Thermo;
})(typeof window !== 'undefined' ? window : globalThis);
