/*
 * Gauss tipi orbital (GTO) değerlendirici: temel fonksiyonlar, molekül orbitalleri ve elektron yoğunluğu.
 *
 * Kabuk: { l, pure, center: [x,y,z] bohr, exps: [], coefs: [] }  — katsayılar normalize ilkel fonksiyonlar
 * içindir; daraltılmış fonksiyon ayrıca birime normalize edilir (dosyadaki küme zaten normalize ise etkisiz).
 * Kartezyen bileşenler tek tek birim normlu; küresel bileşenler gerçek katı harmonikler (Condon–Shortley
 * evresiz; d+1 ∝ xz, d−1 ∝ yz, d+2 ∝ x²−y², d−2 ∝ xy).
 *
 * Bileşen sırası kabuk başına `order` ile verilir: kartezyen için [lx,ly,lz] üçlüleri, küresel için m
 * değerleri. Hazır sıralar: ORDERS.gaussian (biçimlendirilmiş ara dosya), ORDERS.molden.
 *
 * makeBasis(shells, orderName) → basis;   evalAO(basis, x, y, z, out) → out (nbf değer)
 * gridFor(atoms, {spacing, pad}) → {origin, axes, n};   gridQuality(atoms, 'coarse'|'medium'|'fine') → sürücüyle aynı ızgara
 * evalGrid(basis, grid, {mo | density | moSet}) → Float32Array;   overlap / kinetic(basis) → nbf×nbf (analitik)
 * DOM kullanmaz; iş parçacığında (js/cube-worker.js) ve birim testlerinde doğrudan çalışır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const dfact = (n) => { let r = 1; for (let k = n; k > 1; k -= 2) r *= k; return r; }; // (−1)!! = 1
  const fact = (n) => { let r = 1; for (let k = 2; k <= n; k++) r *= k; return r; };
  const binom = (n, k) => (k < 0 || k > n ? 0 : fact(n) / (fact(k) * fact(n - k)));

  /** l kabuğunun kartezyen üçlüleri (sözlük sırası: xx, xy, xz, yy, yz, zz). */
  function cartList(l) {
    const out = [];
    for (let lx = l; lx >= 0; lx--) for (let ly = l - lx; ly >= 0; ly--) out.push([lx, ly, l - lx - ly]);
    return out;
  }
  const C = (s) => s.split(' ').map((t) => [...t].reduce((a, ch) => { a['xyz'.indexOf(ch)]++; return a; }, [0, 0, 0]));

  const ORDERS = {
    gaussian: {
      cart: { 0: [[0, 0, 0]], 1: C('x y z'), 2: C('xx yy zz xy xz yz'), 3: C('xxx yyy zzz xyy xxy xxz xzz yzz yyz xyz'), 4: C('zzzz yzzz yyzz yyyz yyyy xzzz xyzz xyyz xyyy xxzz xxyz xxyy xxxz xxxy xxxx') },
    },
    molden: {
      cart: { 0: [[0, 0, 0]], 1: C('x y z'), 2: C('xx yy zz xy xz yz'), 3: C('xxx yyy zzz xyy xxy xxz xzz yzz yyz xyz'), 4: C('xxxx yyyy zzzz xxxy xxxz xyyy yyyz xzzz yzzz xxyy xxzz yyzz xxyz xyyz xyzz') },
    },
  };
  // Küresel: m = 0, +1, −1, +2, −2, … (iki biçimde de); p kabuğu küresel istense de x, y, z
  const pureOrder = (l) => { const o = [0]; for (let m = 1; m <= l; m++) o.push(m, -m); return o; };

  /** Gerçek katı harmonik r^l·S_lm'in tek terimli açılımı: [{e:[a,b,c], c}] (normalize edilmemiş). */
  function solidHarmonic(l, m) {
    const am = Math.abs(m);
    const vm = m < 0 ? 0.5 : 0;
    const terms = new Map();
    for (let t = 0; t <= Math.floor((l - am) / 2); t++) {
      for (let u = 0; u <= t; u++) {
        for (let v = vm; v <= Math.floor(am / 2 - vm) + vm + 1e-9; v += 1) {
          const c = (-1) ** (t + v - vm) * 0.25 ** t * binom(l, t) * binom(l - t, am + t) * binom(t, u) * binom(am, Math.round(2 * v));
          if (!c) continue;
          const e = [2 * t + am - 2 * (u + v), 2 * (u + v), l - 2 * t - am].map((x) => Math.round(x));
          const k = e.join(',');
          terms.set(k, (terms.get(k) || 0) + c);
        }
      }
    }
    return [...terms].filter(([, c]) => Math.abs(c) > 1e-14).map(([k, c]) => ({ e: k.split(',').map(Number), c }));
  }

  /** <x^a|x^b> oranı: l için normalize edilmiş radyal kısım altında (lx = l bileşeni birim normlu). */
  function monoOverlap(a, b, l) {
    let r = 1;
    for (let k = 0; k < 3; k++) {
      const s = a[k] + b[k];
      if (s % 2) return 0;
      r *= dfact(s - 1);
    }
    return r / dfact(2 * l - 1);
  }

  function normalizePoly(terms, l) {
    let n2 = 0;
    for (const p of terms) for (const q of terms) n2 += p.c * q.c * monoOverlap(p.e, q.e, l);
    const s = 1 / Math.sqrt(n2);
    return terms.map((p) => ({ e: p.e, c: p.c * s }));
  }

  /** Kabuk bileşenlerinin çok terimlileri (sıra biçime göre). */
  function components(l, pure, orderName) {
    const ord = ORDERS[orderName] || ORDERS.gaussian;
    if (!pure || l < 2) {
      const list = l === 1 && pure ? C('x y z') : (ord.cart[l] || cartList(l));
      return list.map((e) => normalizePoly([{ e, c: 1 }], l));
    }
    return pureOrder(l).map((m) => normalizePoly(solidHarmonic(l, m), l));
  }

  /** İlkel normlar ve daraltma normu dahil katsayılar. */
  function radialCoefs(l, exps, coefs) {
    const prim = exps.map((a, i) => coefs[i] * (2 * a / Math.PI) ** 0.75 * (4 * a) ** (l / 2) / Math.sqrt(dfact(2 * l - 1)));
    let n2 = 0;
    for (let i = 0; i < exps.length; i++) {
      for (let j = 0; j < exps.length; j++) {
        const a = exps[i];
        const b = exps[j];
        n2 += coefs[i] * coefs[j] * (2 * Math.sqrt(a * b) / (a + b)) ** (l + 1.5);
      }
    }
    const s = n2 > 0 ? 1 / Math.sqrt(n2) : 1;
    return prim.map((c) => c * s);
  }

  /**
   * @param {Array<{l:number, pure:boolean, center:number[], exps:number[], coefs:number[]}>} shells
   * @param {'gaussian'|'molden'} orderName
   */
  function makeBasis(shells, orderName = 'gaussian') {
    const out = [];
    let off = 0;
    for (const sh of shells) {
      const comps = components(sh.l, !!sh.pure, orderName);
      const amin = Math.min(...sh.exps);
      out.push({
        l: sh.l, pure: !!sh.pure, center: sh.center.slice(), exps: Float64Array.from(sh.exps),
        rc: Float64Array.from(radialCoefs(sh.l, sh.exps, sh.coefs)), comps, off, atom: sh.atom,
        // Bu yarıçapın ötesinde en yaygın ilkel < 1e-12 (polinom çarpanıyla birlikte kabaca)
        r2cut: (27.6 + 2 * sh.l * 2.3) / amin,
      });
      off += comps.length;
    }
    return { shells: out, nbf: off, order: orderName };
  }

  /** ∫(x−A)^i (x−B)^j exp(−a(x−A)² − b(x−B)²) dx (Gauss çarpım kuramı + iki terimli açılım). */
  function overlap1D(i, j, a, b, A, B) {
    const p = a + b;
    const P = (a * A + b * B) / p;
    const pa = P - A;
    const pb = P - B;
    let s = 0;
    for (let k = 0; k <= i; k++) {
      const ck = binom(i, k) * pa ** (i - k);
      if (!ck) continue;
      for (let m = 0; m <= j; m++) {
        const n = k + m;
        if (n % 2) continue;
        s += ck * binom(j, m) * pb ** (j - m) * dfact(n - 1) / (2 * p) ** (n / 2);
      }
    }
    return s * Math.sqrt(Math.PI / p) * Math.exp(-(a * b / p) * (A - B) ** 2);
  }

  /** Kinetik enerji 1B çarpanı: −½ ⟨i| d²/dx² |j⟩ (sağdaki fonksiyonun ikinci türevi, üç örtüşme terimiyle). */
  function kinetic1D(i, j, a, b, A, B) {
    let t = -2 * b * (2 * j + 1) * overlap1D(i, j, a, b, A, B) + 4 * b * b * overlap1D(i, j + 2, a, b, A, B);
    if (j >= 2) t += j * (j - 1) * overlap1D(i, j - 2, a, b, A, B);
    return -0.5 * t;
  }

  /**
   * Tek elektronlu matris (nbf×nbf, satır öncelikli; analitik): 'S' örtüşme, 'T' kinetik enerji.
   * Örtüşme içe aktarılan dalga fonksiyonunun denetimi (CᵀSC = I, iz(PS) = N) ve Mulliken nüfus çözümlemesi
   * için; kinetik enerji virial oranı (−V/T) için.
   */
  function oneElectron(basis, kind = 'S') {
    const kin = kind === 'T';
    const n = basis.nbf;
    const M = new Float64Array(n * n);
    const sh = basis.shells;
    for (let I = 0; I < sh.length; I++) {
      const A = sh[I];
      for (let J = I; J < sh.length; J++) {
        const B = sh[J];
        const d2 = (A.center[0] - B.center[0]) ** 2 + (A.center[1] - B.center[1]) ** 2 + (A.center[2] - B.center[2]) ** 2;
        // Bloğun tamamı ihmal edilebilecek kadar küçükse atla
        let tiny = true;
        for (const a of A.exps) for (const b of B.exps) if ((a * b / (a + b)) * d2 < 60) tiny = false;
        if (tiny) continue;
        const blk = new Float64Array(A.comps.length * B.comps.length);
        for (let i = 0; i < A.exps.length; i++) {
          for (let j = 0; j < B.exps.length; j++) {
            const a = A.exps[i];
            const b = B.exps[j];
            if ((a * b / (a + b)) * d2 > 60) continue;
            const w = A.rc[i] * B.rc[j];
            const cache = new Map();
            const one = (ex, fx) => {
              const key = `${ex[0]},${ex[1]},${ex[2]};${fx[0]},${fx[1]},${fx[2]}`;
              let v = cache.get(key);
              if (v == null) {
                const s = [0, 1, 2].map((k) => overlap1D(ex[k], fx[k], a, b, A.center[k], B.center[k]));
                if (!kin) v = s[0] * s[1] * s[2];
                else {
                  const t = [0, 1, 2].map((k) => kinetic1D(ex[k], fx[k], a, b, A.center[k], B.center[k]));
                  v = t[0] * s[1] * s[2] + s[0] * t[1] * s[2] + s[0] * s[1] * t[2];
                }
                cache.set(key, v);
              }
              return v;
            };
            for (let p = 0; p < A.comps.length; p++) {
              for (let q = 0; q < B.comps.length; q++) {
                let v = 0;
                for (const tp of A.comps[p]) for (const tq of B.comps[q]) v += tp.c * tq.c * one(tp.e, tq.e);
                blk[p * B.comps.length + q] += w * v;
              }
            }
          }
        }
        for (let p = 0; p < A.comps.length; p++) {
          for (let q = 0; q < B.comps.length; q++) {
            const v = blk[p * B.comps.length + q];
            M[(A.off + p) * n + B.off + q] = v;
            M[(B.off + q) * n + A.off + p] = v;
          }
        }
      }
    }
    return M;
  }
  const overlap = (basis) => oneElectron(basis, 'S');
  const kinetic = (basis) => oneElectron(basis, 'T');

  /** iz(P·M): yoğunluk matrisi P ile tek elektronlu matrisin izi (ör. elektron sayısı, kinetik enerji). */
  function traceProduct(P, M) {
    let t = 0;
    for (let i = 0; i < P.length; i++) t += P[i] * M[i];
    return t;
  }

  /** Orbitallerden yoğunluk matrisi: Σ occ·c·cᵀ (nbf×nbf). mos: [{c, occ}]. */
  function densityMatrix(mos, nbf) {
    const P = new Float64Array(nbf * nbf);
    for (const o of mos) {
      if (!(o.occ > 0)) continue;
      const c = o.c;
      for (let i = 0; i < nbf; i++) {
        const ci = o.occ * c[i];
        if (!ci) continue;
        const row = i * nbf;
        for (let j = 0; j < nbf; j++) P[row + j] += ci * c[j];
      }
    }
    return P;
  }

  /** Bir noktada bütün temel fonksiyonlar (bohr). */
  function evalAO(basis, x, y, z, out) {
    out = out || new Float64Array(basis.nbf);
    const pw = [new Float64Array(9), new Float64Array(9), new Float64Array(9)];
    for (const sh of basis.shells) {
      const dx = x - sh.center[0];
      const dy = y - sh.center[1];
      const dz = z - sh.center[2];
      const r2 = dx * dx + dy * dy + dz * dz;
      if (r2 > sh.r2cut) { for (let k = 0; k < sh.comps.length; k++) out[sh.off + k] = 0; continue; }
      let R = 0;
      for (let i = 0; i < sh.exps.length; i++) {
        const ar = sh.exps[i] * r2;
        if (ar < 46) R += sh.rc[i] * Math.exp(-ar);
      }
      if (sh.l === 0) { out[sh.off] = R; continue; }
      pw[0][0] = 1; pw[1][0] = 1; pw[2][0] = 1;
      for (let k = 1; k <= sh.l; k++) { pw[0][k] = pw[0][k - 1] * dx; pw[1][k] = pw[1][k - 1] * dy; pw[2][k] = pw[2][k - 1] * dz; }
      for (let k = 0; k < sh.comps.length; k++) {
        let v = 0;
        for (const t of sh.comps[k]) v += t.c * pw[0][t.e[0]] * pw[1][t.e[1]] * pw[2][t.e[2]];
        out[sh.off + k] = R * v;
      }
    }
    return out;
  }

  /** Atomların çevresinde düzgün ızgara (bohr). atoms: [[Z|sym, x, y, z] bohr]. */
  function gridFor(atomsBohr, { spacing = 0.25, pad = 4.0, maxPoints = 4e6 } = {}) {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const a of atomsBohr) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[k + 1]); hi[k] = Math.max(hi[k], a[k + 1]); }
    let h = spacing;
    let n;
    for (;;) {
      n = [0, 1, 2].map((k) => Math.max(2, Math.ceil((hi[k] - lo[k] + 2 * pad) / h) + 1));
      if (n[0] * n[1] * n[2] <= maxPoints) break;
      h *= 1.1;
    }
    const origin = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2 - ((n[k] - 1) * h) / 2);
    return { origin, axes: [[h, 0, 0], [0, h, 0], [0, 0, h]], n, spacing: h };
  }

  // Hesap sürücüsünün küp ızgarası ile aynı (props/cubes.py make_grid): aynı köken, aralık ve nokta sayısı;
  // böylece burada üretilen küpler motorun küpleriyle aritmetikte birleşebilir.
  const QUALITY = { coarse: { h: 0.40, max: 300000 }, medium: { h: 0.25, max: 1200000 }, fine: { h: 0.15, max: 3500000 }, custom: { h: 0.2, max: 5000000 } };
  const MARGIN = 6.0;

  /** atoms: [[Z|sym, x, y, z] bohr]; quality: 'coarse' | 'medium' | 'fine'; spacing ile aralık elle verilebilir. */
  function gridQuality(atomsBohr, quality = 'medium', { spacing, margin = MARGIN } = {}) {
    const q = QUALITY[quality];
    if (!q) throw new Error(`Bilinmeyen ızgara çözünürlüğü: ${quality}`);
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const a of atomsBohr) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[k + 1]); hi[k] = Math.max(hi[k], a[k + 1]); }
    const ext = [0, 1, 2].map((k) => hi[k] - lo[k] + 2 * margin);
    let h = spacing || q.h;
    let n = ext.map((e) => Math.ceil(e / h) + 1);
    const tot = n[0] * n[1] * n[2];
    if (tot > q.max) {
      h *= (tot / q.max) ** (1 / 3);
      n = ext.map((e) => Math.ceil(e / h) + 1);
    }
    return { origin: lo.map((v) => v - margin), axes: [[h, 0, 0], [0, h, 0], [0, 0, h]], n, spacing: h };
  }

  /**
   * Izgarada değer: what = {mo: Float64Array(nbf)} (tek orbital), {density: Float64Array(nbf*nbf)} (yoğunluk
   * matrisi, tam), ya da {moSet: [{c, occ}]} (dolu orbitallerden yoğunluk). Veri x dış, z iç döngüde.
   * evalGridMany aynı ızgarada birden çok isteği tek geçişte çözer (temel fonksiyonlar nokta başına bir kez).
   */
  function evalGridMany(basis, grid, whats, onProgress) {
    const [nx, ny, nz] = grid.n;
    const outs = whats.map(() => new Float32Array(nx * ny * nz));
    const ao = new Float64Array(basis.nbf);
    const nbf = basis.nbf;
    const tmp = new Float64Array(nbf);
    let idx = 0;
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) {
        for (let k = 0; k < nz; k++) {
          const x = grid.origin[0] + i * grid.axes[0][0] + j * grid.axes[1][0] + k * grid.axes[2][0];
          const y = grid.origin[1] + i * grid.axes[0][1] + j * grid.axes[1][1] + k * grid.axes[2][1];
          const z = grid.origin[2] + i * grid.axes[0][2] + j * grid.axes[1][2] + k * grid.axes[2][2];
          evalAO(basis, x, y, z, ao);
          for (let w = 0; w < whats.length; w++) {
            const what = whats[w];
            let v = 0;
            if (what.mo) {
              const c = what.mo;
              for (let m = 0; m < nbf; m++) v += c[m] * ao[m];
            } else if (what.moSet) {
              for (const o of what.moSet) {
                let s = 0;
                const c = o.c;
                for (let m = 0; m < nbf; m++) s += c[m] * ao[m];
                v += o.occ * s * s;
              }
            } else if (what.density) {
              const D = what.density;
              for (let m = 0; m < nbf; m++) {
                if (ao[m] === 0) { tmp[m] = 0; continue; }
                let s = 0;
                const row = m * nbf;
                for (let q = 0; q < nbf; q++) s += D[row + q] * ao[q];
                tmp[m] = s;
              }
              for (let m = 0; m < nbf; m++) v += ao[m] * tmp[m];
            }
            outs[w][idx] = v;
          }
          idx++;
        }
      }
      if (onProgress) onProgress((i + 1) / nx);
    }
    return outs;
  }
  const evalGrid = (basis, grid, what, onProgress) => evalGridMany(basis, grid, [what], onProgress)[0];

  /** Alt üçgen (satır satır: 11, 21, 22, 31, …) → tam simetrik matris. */
  function lowerToFull(v, n) {
    const out = new Float64Array(n * n);
    let p = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { out[i * n + j] = v[p]; out[j * n + i] = v[p]; p++; }
    return out;
  }

  /**
   * Hacim nesnesi (js/cube.js biçimi): atomlar [[sym|Z, x, y, z] Å].
   * @returns {{title, comment, origin, axes, n, atoms, data}}
   */
  function toCube(grid, data, atomsAng, zOf, { title = 'MolView', comment = '' } = {}) {
    const B = 0.529177210903;
    return {
      title, comment, origin: grid.origin.slice(), axes: grid.axes.map((a) => a.slice()), n: grid.n.slice(),
      atoms: atomsAng.map((a) => { const z = typeof a[0] === 'number' ? a[0] : zOf(a[0]); return { z, charge: z, x: a[1] / B, y: a[2] / B, zc: a[3] / B }; }),
      data,
    };
  }

  const api = {
    makeBasis, evalAO, overlap, kinetic, oneElectron, traceProduct, densityMatrix, gridFor, gridQuality, evalGrid, evalGridMany,
    lowerToFull, toCube, solidHarmonic, components, ORDERS, cartList, QUALITY,
  };
  M3D.GTO = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
