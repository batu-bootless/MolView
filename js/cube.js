/*
 * Hacim verisi (.cube): ayrıştırma, yazma, aritmetik, kesit ve eş-yükselti çizgileri.
 *
 * Biçim: iki açıklama satırı; atom sayısı + başlangıç noktası; üç eksen satırı (nokta sayısı + adım vektörü);
 * atom satırları (Z, yük, x, y, z); veriler x dış, z iç döngüde. Atom sayısı negatifse atomlardan sonra bir
 * orbital kimliği satırı gelir. Eksen nokta sayısı negatifse birimler Å'dur; içeride her şey bohr'dur.
 * DOM kullanmaz; birim testleri doğrudan sınar.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const BOHR_ANG = 0.529177210903;

  /** Hızlı sayı tarayıcı: metindeki sayıları sırayla okur (Fortran D üssü dahil). */
  function scanner(text, pos = 0) {
    let i = pos;
    const n = text.length;
    return {
      get pos() { return i; },
      next() {
        while (i < n) {
          const c = text.charCodeAt(i);
          if (c === 32 || c === 9 || c === 10 || c === 13) i++;
          else break;
        }
        if (i >= n) return NaN;
        const s = i;
        while (i < n) {
          const c = text.charCodeAt(i);
          if (c === 32 || c === 9 || c === 10 || c === 13) break;
          i++;
        }
        let tok = text.slice(s, i);
        if (tok.indexOf('D') >= 0 || tok.indexOf('d') >= 0) tok = tok.replace(/[dD]/, 'E');
        return Number(tok);
      },
    };
  }

  function lineEnd(text, i) {
    const j = text.indexOf('\n', i);
    return j < 0 ? text.length : j + 1;
  }

  /** .cube metnini ayrıştırır → {title, comment, origin, axes, n, atoms, data(Float32Array), ids}. */
  function parse(text) {
    if (typeof text !== 'string' || text.length < 20) throw new Error('Hacim dosyası boş ya da kısa');
    const e1 = lineEnd(text, 0);
    const e2 = lineEnd(text, e1);
    const title = text.slice(0, e1).replace(/\r?\n$/, '');
    const comment = text.slice(e1, e2).replace(/\r?\n$/, '');
    // Başlık satırları: sayılar satır satır okunur (5. sütun isteğe bağlı: değer sayısı)
    let p = e2;
    const readLine = () => {
      const e = lineEnd(text, p);
      const parts = text.slice(p, e).trim().split(/\s+/).map((t) => Number(t.replace(/[dD]/, 'E')));
      p = e;
      return parts;
    };
    const l3 = readLine();
    let nat = l3[0];
    const nval = Number.isInteger(l3[4]) && l3[4] > 0 ? l3[4] : 1;
    if (!Number.isInteger(nat) || l3.length < 4) throw new Error('Hacim dosyası başlığı geçersiz');
    const withIds = nat < 0;
    nat = Math.abs(nat);
    const origin = [l3[1], l3[2], l3[3]];
    const n = [];
    const axes = [];
    let ang = false;
    for (let k = 0; k < 3; k++) {
      const l = readLine();
      if (l.length < 4 || !Number.isInteger(l[0]) || l[0] === 0) throw new Error('Hacim dosyası eksen satırı geçersiz');
      if (l[0] < 0) ang = true;
      n.push(Math.abs(l[0]));
      axes.push([l[1], l[2], l[3]]);
    }
    const sc = ang ? 1 / BOHR_ANG : 1;
    if (ang) {
      for (let k = 0; k < 3; k++) origin[k] *= sc;
      for (const a of axes) for (let k = 0; k < 3; k++) a[k] *= sc;
    }
    const atoms = [];
    for (let i = 0; i < nat; i++) {
      const l = readLine();
      if (l.length < 5) throw new Error('Hacim dosyası atom satırı geçersiz');
      atoms.push({ z: Math.round(l[0]), charge: l[1], x: l[2] * sc, y: l[3] * sc, zc: l[4] * sc });
    }
    const sca = scanner(text, p);
    let ids = null;
    let per = nval;
    if (withIds) {
      const m = sca.next();
      if (!Number.isInteger(m) || m < 1) throw new Error('Hacim dosyası orbital kimlikleri geçersiz');
      ids = [];
      for (let i = 0; i < m; i++) ids.push(sca.next());
      per = m;
    }
    const total = n[0] * n[1] * n[2];
    if (!(total > 0) || total > 2e8) throw new Error('Hacim dosyası boyutu geçersiz');
    // Birden çok değerli dosyada ilk küme alınır (her nokta için per değer)
    const data = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const v = sca.next();
      if (!Number.isFinite(v)) throw new Error(`Hacim dosyası erken bitti (${i}/${total} değer)`);
      data[i] = v;
      for (let k = 1; k < per; k++) sca.next();
    }
    return { title, comment, origin, axes, n, atoms, data, ids, nsets: per };
  }

  function fmtE(v) {
    if (!Number.isFinite(v)) v = 0;
    const s = v.toExponential(5).toUpperCase(); // 1.23450E+0 → 1.23450E+00
    const m = /^(-?\d\.\d+)E([+-])(\d+)$/.exec(s);
    const t = m ? `${m[1]}E${m[2]}${m[3].padStart(2, '0')}` : s;
    return t.padStart(13);
  }
  const f6 = (v) => v.toFixed(6).padStart(12);

  /** Küpü metne yazar (satırda 6 değer, z iç döngü). */
  function write(c) {
    const out = [];
    out.push(String(c.title || 'MolView').slice(0, 80), String(c.comment || '').slice(0, 80));
    out.push(`${String(c.atoms.length).padStart(5)}${f6(c.origin[0])}${f6(c.origin[1])}${f6(c.origin[2])}`);
    for (let k = 0; k < 3; k++) out.push(`${String(c.n[k]).padStart(5)}${f6(c.axes[k][0])}${f6(c.axes[k][1])}${f6(c.axes[k][2])}`);
    for (const a of c.atoms) out.push(`${String(a.z).padStart(5)}${f6(a.charge)}${f6(a.x)}${f6(a.y)}${f6(a.zc)}`);
    const nz = c.n[2];
    const d = c.data;
    let line = '';
    let cnt = 0;
    for (let i = 0; i < d.length; i++) {
      line += fmtE(d[i]);
      cnt++;
      if (cnt === 6 || (i + 1) % nz === 0) { out.push(line); line = ''; cnt = 0; }
    }
    if (line) out.push(line);
    return `${out.join('\n')}\n`;
  }

  /** İki küp aynı ızgarada mı (nokta sayısı, başlangıç ve eksenler ±tol bohr). */
  function sameGrid(a, b, tol = 1e-4) {
    if (!a || !b) return false;
    for (let k = 0; k < 3; k++) {
      if (a.n[k] !== b.n[k]) return false;
      if (Math.abs(a.origin[k] - b.origin[k]) > tol) return false;
      for (let j = 0; j < 3; j++) if (Math.abs(a.axes[k][j] - b.axes[k][j]) > tol) return false;
    }
    return true;
  }

  const OPS = {
    sub: (x, y) => x - y,
    add: (x, y) => x + y,
    mul: (x, y) => x * y,
  };

  /** Küp aritmetiği: 'sub' | 'add' | 'mul' (iki küp), 'scale' (tek küp, k), 'square', 'abs'. */
  function combine(a, b, op, { k = 1, title, comment } = {}) {
    const unary = op === 'scale' || op === 'square' || op === 'abs';
    if (!unary && !sameGrid(a, b)) throw new Error('Küpler aynı ızgarada değil: aynı hesaptan ve aynı çözünürlükte üretilmiş olmalı');
    const d = new Float32Array(a.data.length);
    if (op === 'scale') for (let i = 0; i < d.length; i++) d[i] = k * a.data[i];
    else if (op === 'square') for (let i = 0; i < d.length; i++) d[i] = a.data[i] * a.data[i];
    else if (op === 'abs') for (let i = 0; i < d.length; i++) d[i] = Math.abs(a.data[i]);
    else {
      const f = OPS[op];
      if (!f) throw new Error(`Bilinmeyen işlem: ${op}`);
      for (let i = 0; i < d.length; i++) d[i] = f(a.data[i], b.data[i]);
    }
    return {
      title: title || a.title, comment: comment || a.comment, origin: a.origin.slice(), axes: a.axes.map((x) => x.slice()),
      n: a.n.slice(), atoms: a.atoms.map((x) => ({ ...x })), data: d, ids: null, nsets: 1,
    };
  }

  /** Hacim elemanı (bohr³): eksen vektörlerinin karma çarpımı. */
  function voxel(c) {
    const [a, b, e] = c.axes;
    return Math.abs(a[0] * (b[1] * e[2] - b[2] * e[1]) - a[1] * (b[0] * e[2] - b[2] * e[0]) + a[2] * (b[0] * e[1] - b[1] * e[0]));
  }

  /** En küçük, en büyük, Σv·dV, Σv²·dV; mask verilirse yalnız sıfırdan farklı noktalar. */
  function stats(c, { nonzero = false } = {}) {
    let lo = Infinity; let hi = -Infinity; let s = 0; let s2 = 0; let cnt = 0;
    const d = c.data;
    for (let i = 0; i < d.length; i++) {
      const v = d[i];
      if (nonzero && v === 0) continue;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
      s += v;
      s2 += v * v;
      cnt++;
    }
    const dv = voxel(c);
    return { min: cnt ? lo : 0, max: cnt ? hi : 0, integral: s * dv, integralSq: s2 * dv, count: cnt, voxel: dv };
  }

  function inv3(m) {
    const [a, b, c] = m;
    const det = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    if (Math.abs(det) < 1e-14) throw new Error('Küp eksenleri tekil');
    const r = [
      [(b[1] * c[2] - b[2] * c[1]) / det, (a[2] * c[1] - a[1] * c[2]) / det, (a[1] * b[2] - a[2] * b[1]) / det],
      [(b[2] * c[0] - b[0] * c[2]) / det, (a[0] * c[2] - a[2] * c[0]) / det, (a[2] * b[0] - a[0] * b[2]) / det],
      [(b[0] * c[1] - b[1] * c[0]) / det, (a[1] * c[0] - a[0] * c[1]) / det, (a[0] * b[1] - a[1] * b[0]) / det],
    ];
    return r;
  }

  /** Bir noktadaki değer (bohr), üç doğrusal ara değerleme; ızgara dışında 0. */
  function sampler(c) {
    // Konum = origin + i·a0 + j·a1 + k·a2 → (i, j, k) = (p − origin)·A⁻¹ (A satırları eksenler)
    const A = c.axes;
    const Ai = inv3(A);
    const [nx, ny, nz] = c.n;
    const d = c.data;
    const o = c.origin;
    return (x, y, z) => {
      const px = x - o[0]; const py = y - o[1]; const pz = z - o[2];
      const fi = px * Ai[0][0] + py * Ai[1][0] + pz * Ai[2][0];
      const fj = px * Ai[0][1] + py * Ai[1][1] + pz * Ai[2][1];
      const fk = px * Ai[0][2] + py * Ai[1][2] + pz * Ai[2][2];
      if (fi < 0 || fj < 0 || fk < 0 || fi > nx - 1 || fj > ny - 1 || fk > nz - 1) return 0;
      const i0 = Math.min(nx - 2, Math.floor(fi)); const j0 = Math.min(ny - 2, Math.floor(fj)); const k0 = Math.min(nz - 2, Math.floor(fk));
      const u = fi - i0; const v = fj - j0; const w = fk - k0;
      const idx = (i, j, k) => (i * ny + j) * nz + k;
      if (nx < 2 || ny < 2 || nz < 2) return d[idx(Math.round(fi), Math.round(fj), Math.round(fk))] || 0;
      const c000 = d[idx(i0, j0, k0)]; const c001 = d[idx(i0, j0, k0 + 1)];
      const c010 = d[idx(i0, j0 + 1, k0)]; const c011 = d[idx(i0, j0 + 1, k0 + 1)];
      const c100 = d[idx(i0 + 1, j0, k0)]; const c101 = d[idx(i0 + 1, j0, k0 + 1)];
      const c110 = d[idx(i0 + 1, j0 + 1, k0)]; const c111 = d[idx(i0 + 1, j0 + 1, k0 + 1)];
      const c00 = c000 * (1 - w) + c001 * w; const c01 = c010 * (1 - w) + c011 * w;
      const c10 = c100 * (1 - w) + c101 * w; const c11 = c110 * (1 - w) + c111 * w;
      return (c00 * (1 - v) + c01 * v) * (1 - u) + (c10 * (1 - v) + c11 * v) * u;
    };
  }

  /**
   * Eş-değer yüzeyindeki değerler: base küpünün iso düzeyini kestiği ızgara kenarlarında map küpü ara değerlenir.
   * isos: bir ya da iki düzey (±). Dönen {min, max, mean, n}; yüzey yoksa null.
   */
  function onSurface(base, isos, map) {
    const [nx, ny, nz] = base.n;
    const d = base.data;
    const same = sameGrid(base, map);
    const f = same ? null : sampler(map);
    const A = base.axes; const o = base.origin; const m = map.data;
    const steps = [ny * nz, nz, 1];
    let lo = Infinity; let hi = -Infinity; let sum = 0; let n = 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
      const q = (i * ny + j) * nz + k;
      const v = d[q];
      for (let e = 0; e < 3; e++) {
        if ((e === 0 ? i + 1 >= nx : e === 1 ? j + 1 >= ny : k + 1 >= nz)) continue;
        const r = q + steps[e];
        const w = d[r];
        for (const iso of isos) {
          if ((v - iso) * (w - iso) > 0 || v === w) continue;
          const t = (iso - v) / (w - v);
          let x;
          if (same) x = m[q] + t * (m[r] - m[q]);
          else {
            const g = [i, j, k]; g[e] += t;
            x = f(...[0, 1, 2].map((c) => o[c] + g[0] * A[0][c] + g[1] * A[1][c] + g[2] * A[2][c]));
          }
          if (x < lo) lo = x;
          if (x > hi) hi = x;
          sum += x; n++;
        }
      }
    }
    return n ? { min: lo, max: hi, mean: sum / n, n } : null;
  }

  const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : null; };

  /** Üç atomdan düzlem (bohr): merkez = üçünün ortalaması, u = 1→2 yönü, v düzlemde u'ya dik. */
  function planeFromPoints(p1, p2, p3) {
    const u = norm3(sub3(p2, p1));
    if (!u) throw new Error('Düzlem için seçilen atomlar çakışıyor');
    const nrm = norm3(cross3(sub3(p2, p1), sub3(p3, p1)));
    if (!nrm) throw new Error('Seçilen üç atom aynı doğru üzerinde: düzlem tanımsız');
    const v = cross3(nrm, u);
    const c = [(p1[0] + p2[0] + p3[0]) / 3, (p1[1] + p2[1] + p3[1]) / 3, (p1[2] + p2[2] + p3[2]) / 3];
    return { center: c, u, v, normal: nrm };
  }

  /** Eksen düzlemi: 'xy' | 'xz' | 'yz', normal yönünde offset (bohr), merkez küpün ortası. */
  function planeFromAxis(c, axis, offset = 0) {
    const mid = [0, 1, 2].map((k) => c.origin[k] + 0.5 * ((c.n[0] - 1) * c.axes[0][k] + (c.n[1] - 1) * c.axes[1][k] + (c.n[2] - 1) * c.axes[2][k]));
    const E = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
    if (!/^(xy|xz|yz)$/.test(axis)) throw new Error('Geçersiz eksen düzlemi');
    const u = E[axis[0]]; const v = E[axis[1]];
    const nrm = cross3(u, v);
    const center = [mid[0] + offset * nrm[0], mid[1] + offset * nrm[1], mid[2] + offset * nrm[2]];
    return { center, u, v, normal: nrm };
  }

  /** Dik vektörden düzlem (küpün ortasından geçer), normal yönünde offset (bohr). */
  function planeFromNormal(c, vec, offset = 0) {
    const normal = norm3(vec);
    if (!normal) throw new Error('Düzleme dik vektör sıfır olamaz');
    const center = planeFromAxis(c, 'xy').center.map((x, k) => x + offset * normal[k]);
    const ref = Math.abs(normal[2]) > 0.95 ? [1, 0, 0] : [0, 0, 1];
    const v = norm3(sub3(ref, normal.map((x) => x * dot3(ref, normal))));
    const u = cross3(v, normal);
    return { center, u, v, normal };
  }

  /** Düzlemde kare kesit: half (bohr) yarı genişlik, res nokta. Değerler satır satır (j dış, i iç). */
  function slice(c, plane, { half = null, res = 160 } = {}) {
    const f = sampler(c);
    let h = half;
    if (!(h > 0)) {
      // Küpün köşegeninin yarısı ile atomların düzleme izdüşümünün yayılımı arasında makul bir değer
      const ext = [0, 1, 2].map((k) => Math.abs((c.n[0] - 1) * c.axes[0][k] + (c.n[1] - 1) * c.axes[1][k] + (c.n[2] - 1) * c.axes[2][k]));
      h = 0.5 * Math.min(ext[0] || Infinity, ext[1] || Infinity, ext[2] || Infinity);
      if (!Number.isFinite(h)) h = 8;
    }
    const n = Math.max(8, Math.min(600, Math.round(res)));
    const vals = new Float32Array(n * n);
    const step = (2 * h) / (n - 1);
    for (let j = 0; j < n; j++) {
      const b = -h + j * step;
      for (let i = 0; i < n; i++) {
        const a = -h + i * step;
        const x = plane.center[0] + a * plane.u[0] + b * plane.v[0];
        const y = plane.center[1] + a * plane.u[1] + b * plane.v[1];
        const z = plane.center[2] + a * plane.u[2] + b * plane.v[2];
        vals[j * n + i] = f(x, y, z);
      }
    }
    // Atomların düzlem koordinatları (düzleme uzaklığı 1 bohr'dan az olanlar işaretlenir)
    const atoms = c.atoms.map((at, k) => {
      const r = sub3([at.x, at.y, at.zc], plane.center);
      return { k, z: at.z, a: dot3(r, plane.u), b: dot3(r, plane.v), dist: Math.abs(dot3(r, plane.normal)) };
    });
    return { n, half: h, step, values: vals, atoms, plane };
  }

  /** Marching squares: bir düzey için çizgi parçaları [[x1,y1,x2,y2], …] (ızgara dizin birimi). */
  function contour(values, n, level) {
    const segs = [];
    const at = (i, j) => values[j * n + i];
    const lerp = (a, b) => (Math.abs(b - a) < 1e-30 ? 0.5 : (level - a) / (b - a));
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < n - 1; i++) {
        const v0 = at(i, j); const v1 = at(i + 1, j); const v2 = at(i + 1, j + 1); const v3 = at(i, j + 1);
        let idx = 0;
        if (v0 > level) idx |= 1;
        if (v1 > level) idx |= 2;
        if (v2 > level) idx |= 4;
        if (v3 > level) idx |= 8;
        if (idx === 0 || idx === 15) continue;
        const e = {
          b: () => [i + lerp(v0, v1), j],
          r: () => [i + 1, j + lerp(v1, v2)],
          t: () => [i + lerp(v3, v2), j + 1],
          l: () => [i, j + lerp(v0, v3)],
        };
        const add = (p, q) => { const a = e[p](); const b = e[q](); segs.push([a[0], a[1], b[0], b[1]]); };
        const mid = (v0 + v1 + v2 + v3) / 4;
        switch (idx) {
          case 1: case 14: add('l', 'b'); break;
          case 2: case 13: add('b', 'r'); break;
          case 3: case 12: add('l', 'r'); break;
          case 4: case 11: add('r', 't'); break;
          case 6: case 9: add('b', 't'); break;
          case 7: case 8: add('l', 't'); break;
          case 5: if (mid > level) { add('l', 't'); add('b', 'r'); } else { add('l', 'b'); add('r', 't'); } break;
          case 10: if (mid > level) { add('l', 'b'); add('r', 't'); } else { add('l', 't'); add('b', 'r'); } break;
          default: break;
        }
      }
    }
    return segs;
  }

  /**
   * Eş-yükselti düzeyleri: toplam 2·count tane. İşaretli veride ± dizi; yoğunlukta 0,001 ardından 2, 4, 8 × 10ⁿ
   * (en büyük değer çekirdekte çok sivri olduğundan ölçü alınmaz); yerleşim işlevinde ve indirgenmiş gradyanda eşit aralık.
   */
  function contourLevels(kind, { count = 8 } = {}) {
    if (kind === 'orbital' || kind === 'spin' || kind === 'diff') {
      const base = [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5].slice(0, count);
      return [...base.map((x) => -x).reverse(), ...base];
    }
    if (kind === 'lap' || kind === 'shield' || kind === 'signl2') {
      const top = { lap: 20, shield: 50, signl2: 0.2 }[kind];
      const base = Array.from({ length: count }, (_, i) => +(top / 2.5 ** i).toPrecision(2)).reverse();
      return [...base.map((x) => -x).reverse(), ...base];
    }
    const n = 2 * count;
    if (kind === 'elf' || kind === 'rdg') return Array.from({ length: n }, (_, i) => +(((i + 1) * (kind === 'elf' ? 1 : 2)) / (n + 1)).toFixed(3));
    if (kind === 'esp' || kind === 'esp_mapped') {
      const base = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1].slice(0, count);
      return [...base.map((x) => -x).reverse(), ...base];
    }
    return Array.from({ length: n }, (_, i) => (i ? +([8, 2, 4][i % 3] * 10 ** (Math.floor((i - 1) / 3) - 3)).toPrecision(1) : 0.001));
  }

  /** Dosya adından küp öğesi: cube-homo.cube → homo, cube-a_homom1.cube → a:homo-1, cube-lumop2 → lumo+2. */
  function itemFromName(name) {
    const m = /^cube-(.+)\.cube$/.exec(String(name || ''));
    if (!m) return null;
    let s = m[1];
    const pre = /^(a|b)_(.*)$/.exec(s);
    let spin = '';
    if (pre) { spin = `${pre[1]}:`; s = pre[2]; }
    if (/^mo_\d+$/.test(s)) return `${spin}mo:${s.slice(3)}`;
    const o = /^(homo|lumo)(?:([mp])(\d+))?$/.exec(s);
    if (o) return `${spin}${o[1]}${o[2] ? (o[2] === 'm' ? '-' : '+') + o[3] : ''}`;
    if (/^(density|density_a|density_b|spin|esp|esp_mapped|lap|elf|rdg|signl2)$/.test(s)) return s;
    if (/^shield_\d+$/.test(s)) return s.replace('_', ':');
    if (/^calc_[\w-]+$/.test(s)) return s;
    return null;
  }
  function nameFromItem(item) {
    return `cube-${String(item).replace(/:/g, '_').replace(/\+/g, 'p').replace(/-/g, 'm')}.cube`;
  }
  /** Öğenin türü: orbital | density | spin | esp | esp_mapped | lap | elf | rdg | signl2 | shield | calc. */
  function kindOf(item) {
    if (/^(density|spin|esp|esp_mapped|lap|elf|rdg|signl2)$/.test(item)) return item;
    if (/^density_[ab]$/.test(item)) return 'density';
    if (/^shield:/.test(item)) return 'shield';
    if (/^calc_/.test(item)) return 'calc';
    return 'orbital';
  }
  const ITEM_RE = /^(?:(a|b):)?(homo|lumo)([+-]\d{1,3})?$|^(?:(a|b):)?mo:(\d{1,5})$|^(density|density_a|density_b|spin|esp|esp_mapped|lap|elf|rdg|signl2|cavity|shield:\d{1,4})$/;

  /** Türkçe etiket: HOMO, LUMO+1, α HOMO−2, MO 7, Elektron yoğunluğu … */
  function itemLabel(item, lang = 'tr') {
    const en = lang === 'en';
    const fixed = {
      density: en ? 'Electron density' : 'Elektron yoğunluğu',
      spin: en ? 'Spin density' : 'Spin yoğunluğu',
      esp: en ? 'Electrostatic potential' : 'Elektrostatik potansiyel',
      esp_mapped: en ? 'ESP on density surface' : 'Yoğunluk yüzeyinde ESP',
      density_a: en ? 'α density' : 'α yoğunluğu',
      density_b: en ? 'β density' : 'β yoğunluğu',
      lap: en ? 'Laplacian of the density' : 'Yoğunluğun Laplasyeni',
      elf: en ? 'Electron localization (ELF)' : 'Elektron yerleşimi (ELF)',
      rdg: en ? 'Reduced density gradient' : 'İndirgenmiş yoğunluk gradyanı',
      signl2: en ? 'sign(λ₂)·ρ' : 'işaret(λ₂)·ρ',
      cavity: en ? 'Solvent cavity' : 'Çözücü kovuğu',
    };
    if (fixed[item]) return fixed[item];
    if (/^shield:\d+$/.test(item)) return en ? `NMR shielding density, atom ${item.slice(7)}` : `NMR perdeleme yoğunluğu, atom ${item.slice(7)}`;
    const m = ITEM_RE.exec(item);
    if (!m) return item;
    const sp = m[1] || m[4];
    const pre = sp ? (sp === 'a' ? 'α ' : 'β ') : '';
    if (m[2]) return `${pre}${m[2].toUpperCase()}${m[3] ? (m[3][0] === '-' ? '−' : '+') + m[3].slice(1) : ''}`;
    return `${pre}MO ${Number(m[5]) + 1}`;
  }

  /** Atom sırası 0'dan; küpteki atomlar Å cinsinden [[sym? z, x, y, z]]. */
  function atomsAng(c) {
    return c.atoms.map((a) => [a.z, a.x * BOHR_ANG, a.y * BOHR_ANG, a.zc * BOHR_ANG]);
  }

  const api = {
    parse, write, sameGrid, combine, stats, voxel, sampler, onSurface, slice, contour, contourLevels, planeFromPoints, planeFromAxis, planeFromNormal,
    itemFromName, nameFromItem, kindOf, itemLabel, atomsAng, ITEM_RE, BOHR_ANG,
  };
  M3D.Cube = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
