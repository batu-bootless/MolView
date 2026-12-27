/*
 * Dilim (yüzey) kurucu: Miller düzleminden dilim, vakum, sonlandırma seçimi, yüzey bölgeleri ve adsorpsiyon.
 *
 * Kristal biçimi js/crystal.js ile aynıdır: { lattice: [a, b, c] (satır vektörleri, Å),
 * atoms: [[element, x, y, z] (kesirli)], dim, title }.
 *
 * Yüzey hücresi: (hkl) düzleminde iki örgü vektörü ile düzleme en yakın üçüncü vektör, tamsayı
 * katsayılarla bulunur (genişletilmiş Öklit). Kaynak: tanım gereği h·u + k·v + l·w = 0 olan örgü
 * noktaları (hkl) düzlemindedir; bu çözüm kümesinin bir tabanı aranır.
 *
 * Saf hesap: DOM yok, ağ yok (tests/unit/slab.test.js).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const X = () => M3D.Crystal || (typeof require === 'function' ? require('./crystal.js') : null);

  const MAX_ATOMS = 5000;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => Math.sqrt(dot(a, a));
  const unit = (a) => { const n = norm(a); return n > 1e-12 ? a.map((x) => x / n) : [0, 0, 1]; };
  const comb = (u, L) => [0, 1, 2].map((k) => u[0] * L[0][k] + u[1] * L[1][k] + u[2] * L[2][k]);
  const det = (L) => dot(L[0], cross(L[1], L[2]));
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const scl = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const wrap = (x) => { const w = x - Math.floor(x); return w > 1 - 1e-9 ? 0 : w; };
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t; } return a; };

  /** Genişletilmiş Öklit: a·x + b·y = gcd(a, b); [x, y] döner. */
  function extGcd(a, b) {
    if (b === 0) return [1, 0];
    if (a === 0) return [0, 1];
    let [old_r, r] = [a, b];
    let [old_s, s] = [1, 0];
    let [old_t, t] = [0, 1];
    while (r !== 0) {
      const q = Math.floor(old_r / r);
      [old_r, r] = [r, old_r - q * r];
      [old_s, s] = [s, old_s - q * s];
      [old_t, t] = [t, old_t - q * t];
    }
    return [old_s, old_t];
  }

  function inverse3(L) {
    const v = det(L);
    if (!(Math.abs(v) > 1e-12)) throw new Error('Hücre vektörleri doğrusal bağımlı');
    const c = [cross(L[1], L[2]), cross(L[2], L[0]), cross(L[0], L[1])];
    return [0, 1, 2].map((i) => [0, 1, 2].map((j) => c[j][i] / v));
  }

  /**
   * (hkl) için tamsayı taban: C = [c1, c2, c3]; c1 ve c2 düzlemin içinde, c3 düzlemden dışarı.
   * Taban, kristal örgüsünün bir alt örgüsü değil tam örgüsüdür (|det C| = 1).
   */
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  function basis(h, k, l, L) {
    h = Math.round(h); k = Math.round(k); l = Math.round(l);
    if (!(h || k || l)) throw new Error('Miller dizinleri sıfır olamaz');
    const g = gcd(gcd(h, k), l) || 1;
    h /= g; k /= g; l /= g;
    const z = [h === 0, k === 0, l === 0];
    if ((z[0] && z[1]) || (z[0] && z[2]) || (z[1] && z[2])) {
      // iki dizin sıfır: eksenlerden biri yüzey normali
      if (!z[0]) return { C: [[0, 1, 0], [0, 0, 1], [h > 0 ? 1 : -1, 0, 0]], hkl: [h, k, l] };
      if (!z[1]) return { C: [[0, 0, 1], [1, 0, 0], [0, k > 0 ? 1 : -1, 0]], hkl: [h, k, l] };
      return { C: [[1, 0, 0], [0, 1, 0], [0, 0, l > 0 ? 1 : -1]], hkl: [h, k, l] };
    }
    let [p, q] = extGcd(k, l);
    const kl = gcd(k, l) || 1;
    const c2 = [0, l / kl, -k / kl];
    const c1of = (pp, qq) => [pp * k + qq * l, -pp * h, -qq * h];
    // c1'i c2'ye dikleştir: iç çarpımı en küçük yapan tamsayı kaydırma (hücre daha az eğik olur).
    // Örgü verilirse iç çarpım gerçek ölçüyle, verilmezse birim ölçüyle hesaplanır.
    const met = (v) => (L ? comb(v, L) : v);
    const k1 = dot3(met(c1of(p, q)), met(c2));
    const k2 = dot3(met(c1of(l, -k)), met(c2));
    if (Math.abs(k2) > 1e-10) {
      const i = -Math.round(k1 / k2);
      p += i * l; q -= i * k;
    }
    const n1 = p * k + q * l;
    const [x, y] = extGcd(n1, h);               // n1·x + h·y = 1
    const c3 = [y, x * p, x * q];
    return { C: [c1of(p, q), c2, c3], hkl: [h, k, l] };
  }

  /** Tamsayı taban değişimiyle yeni hücreyi ve içindeki atomları kurar. */
  function retile(c, C) {
    const L = c.lattice;
    const M = C.map((r) => comb(r, L));            // yeni örgü (satır vektörleri)
    const n = Math.abs(Math.round(det(M) / det(L)));
    if (!(n >= 1)) throw new Error('Yüzey hücresi kurulamadı');
    const Minv = inverse3(M);
    const toNew = (cart) => [0, 1, 2].map((j) => cart[0] * Minv[0][j] + cart[1] * Minv[1][j] + cart[2] * Minv[2][j]);
    const out = [];
    const seen = new Set();
    const R = 2 + Math.ceil(Math.cbrt(n));
    for (const at of c.atoms) {
      const base = comb([at[1], at[2], at[3]], L);
      for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let m = -R; m <= R; m++) {
        const f = toNew(add(base, comb([i, j, m], L))).map(wrap);
        const key = `${at[0]}|${f.map((x) => Math.round(x * 1e4)).join(',')}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push([at[0], f[0], f[1], f[2]]);
      }
    }
    if (out.length !== c.atoms.length * n) {
      // yuvarlama yüzünden kaçan ya da çift sayılan atom olabilir: daha kaba anahtarla yeniden dene
      const uniq = [];
      const s2 = new Set();
      for (const a of out) {
        const key = `${a[0]}|${[a[1], a[2], a[3]].map((x) => Math.round(wrap(x) * 1e3)).join(',')}`;
        if (s2.has(key)) continue;
        s2.add(key); uniq.push(a);
      }
      return { lattice: M, atoms: uniq, count: n };
    }
    return { lattice: M, atoms: out, count: n };
  }

  /** Örgüyü yüzey normalinin +z olduğu sağ elli bir çerçeveye döndürür. */
  function orient(L) {
    const nz = unit(cross(L[0], L[1]));
    const ex = unit(L[0]);
    const ey = unit(cross(nz, ex));
    const R = [ex, ey, nz];                         // satırlar: yeni eksenler
    const turn = (v) => R.map((e) => dot(v, e));
    const out = L.map(turn);
    return { lattice: out, turn };
  }

  /**
   * (hkl) yüzeyinden dilim kurar.
   * layers: yinelenen katman sayısı, vacuum: Å cinsinden boşluk, shift: sonlandırma kaydırması (kesirli),
   * center: dilimi kutunun ortasına koyar, orient: yüzey normalini z yapar.
   */
  function slab(c, o = {}) {
    const h = Math.round(o.h ?? 1); const k = Math.round(o.k ?? 0); const l = Math.round(o.l ?? 0);
    const layers = Math.max(1, Math.round(o.layers ?? 3));
    const vacuum = Math.max(0, Number(o.vacuum ?? 12));
    const shift = Number(o.shift || 0);
    if ((c.dim || 3) !== 3) throw new Error('Dilim için üç boyutlu bir hücre gerekir');
    const { C, hkl } = basis(h, k, l, c.lattice);
    const one = retile(c, C);
    const total = one.atoms.length * layers;
    if (total > MAX_ATOMS) throw new Error(`Dilimde ${total} atom olur; en çok ${MAX_ATOMS}`);
    // sonlandırma kaydırması + katman yinelemesi
    const atoms = [];
    for (let i = 0; i < layers; i++) {
      for (const a of one.atoms) atoms.push([a[0], a[1], a[2], (wrap(a[3] + shift) + i) / layers]);
    }
    let L = [one.lattice[0], one.lattice[1], scl(one.lattice[2], layers)];
    // vakum: atomların kapladığı kalınlığa eklenir (iki yüzey arasındaki boşluk tam vacuum olur)
    const nz = unit(cross(L[0], L[1]));
    const sgn = Math.sign(dot(L[2], nz) || 1);
    const cart = atoms.map((a) => comb([a[1], a[2], a[3]], L));
    const hgt = cart.map((v) => dot(v, nz) * sgn);
    const t = Math.max(...hgt) - Math.min(...hgt);  // atomların kapladığı kalınlık (Å)
    const c3 = scl(nz, (t + vacuum) * sgn);
    L = [L[0], L[1], c3];
    let out = { lattice: L, atoms: [], dim: 3, title: `${c.title || 'Kristal'} (${hkl.join('')})` };
    const Minv = inverse3(L);
    const frac = (v) => [0, 1, 2].map((j) => v[0] * Minv[0][j] + v[1] * Minv[1][j] + v[2] * Minv[2][j]);
    const low = Math.min(...hgt);
    const shiftZ = (o.center === false ? -low : vacuum / 2 - low) * sgn;
    out.atoms = cart.map((v, i) => {
      const f = frac(add(v, scl(nz, shiftZ)));
      return [atoms[i][0], wrap(f[0]), wrap(f[1]), f[2]];
    });
    if (o.orient !== false) {
      const r = orient(out.lattice);
      out = { ...out, lattice: r.lattice };
    }
    const area = norm(cross(out.lattice[0], out.lattice[1]));
    return { ...out, hkl, layers, vacuum, thickness: t, area, perLayer: one.atoms.length, dTotal: Math.abs(dot(one.lattice[2], nz)) };
  }

  /**
   * Bir yinelenen katman içindeki ayrık sonlandırmalar: kesirli kaydırma değerleri.
   * Her değer, o yükseklikteki atom düzleminin hemen altından kesen bir yüzey verir.
   */
  function terminations(c, o = {}) {
    const { C } = basis(o.h ?? 1, o.k ?? 0, o.l ?? 0, c.lattice);
    const one = retile(c, C);
    const tol = Number(o.tol ?? 0.02);
    const zs = [];
    for (const a of one.atoms) {
      const z = wrap(a[3]);
      if (!zs.some((x) => Math.abs(x.z - z) < tol || Math.abs(x.z - z) > 1 - tol)) zs.push({ z, els: new Set([a[0]]) });
      else zs.find((x) => Math.abs(x.z - z) < tol || Math.abs(x.z - z) > 1 - tol).els.add(a[0]);
    }
    zs.sort((a, b) => a.z - b.z);
    return zs.map((x, i) => ({ index: i, z: x.z, shift: wrap(1 - x.z), elements: [...x.els].sort() }));
  }

  /** Dilimin üst yüzeyindeki atomlar (kartezyen), z yönüne göre. */
  function topAtoms(s, tol = 0.6) {
    const L = s.lattice;
    const nz = unit(cross(L[0], L[1]));
    const pts = s.atoms.map((a, i) => ({ i, el: a[0], p: comb([a[1], a[2], a[3]], L) }));
    const hgt = pts.map((p) => dot(p.p, nz));
    const top = Math.max(...hgt);
    return pts.filter((p, i) => top - hgt[i] <= tol);
  }

  /**
   * Yüzey bölgeleri: üst (atomun tepesi), köprü (iki komşu arası) ve çukur (üç komşunun ortası).
   * Kartezyen noktalar döner; yükseklik adsorpsiyonda eklenir.
   */
  function sites(s, o = {}) {
    const tol = Number(o.tol ?? 0.6);
    const rMax = Number(o.neighbour ?? 3.2);
    const top = topAtoms(s, tol);
    const L = s.lattice;
    // komşuluk için yan hücrelerdeki görüntüler de sayılır
    const img = [];
    for (const p of top) {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) img.push({ i: p.i, el: p.el, p: add(p.p, add(scl(L[0], i), scl(L[1], j))) });
    }
    const inCell = (v) => {
      const f = [0, 1, 2].map((j) => v[0] * inv[0][j] + v[1] * inv[1][j] + v[2] * inv[2][j]);
      return f[0] >= -1e-6 && f[0] < 1 - 1e-6 && f[1] >= -1e-6 && f[1] < 1 - 1e-6;
    };
    const inv = inverse3(L);
    const out = top.map((p) => ({ kind: 'üst', p: p.p, atoms: [p.i], el: p.el }));
    const near = [];
    for (let i = 0; i < img.length; i++) {
      for (let j = i + 1; j < img.length; j++) {
        const d = norm(sub(img[i].p, img[j].p));
        if (d > 0.3 && d <= rMax) near.push([i, j, d]);
      }
    }
    for (const [i, j] of near) {
      const p = scl(add(img[i].p, img[j].p), 0.5);
      if (inCell(p)) out.push({ kind: 'köprü', p, atoms: [img[i].i, img[j].i] });
    }
    for (const [i, j] of near) {
      for (let m = 0; m < img.length; m++) {
        if (m === i || m === j) continue;
        if (norm(sub(img[i].p, img[m].p)) <= rMax && norm(sub(img[j].p, img[m].p)) <= rMax && m > j) {
          const p = scl(add(add(img[i].p, img[j].p), img[m].p), 1 / 3);
          if (inCell(p)) out.push({ kind: 'çukur', p, atoms: [img[i].i, img[j].i, img[m].i] });
        }
      }
    }
    // aynı noktaya düşenleri ayıkla
    const seen = new Set();
    const uniq = [];
    for (const x of out) {
      const key = `${x.kind}|${x.p.map((v) => Math.round(v * 20)).join(',')}`;
      if (seen.has(key)) continue;
      seen.add(key); uniq.push(x);
    }
    return uniq;
  }

  /**
   * Adsorbatı dilimin üstüne koyar.
   * ads: { atoms: [{el, x, y, z}] } ya da [[el, x, y, z]]; height: Å, site: sites() öğesi ya da {x, y},
   * anchor: adsorbatın yüzeye bakan atomunun dizini (yoksa en alttaki atom).
   */
  function adsorb(s, ads, o = {}) {
    const list = (ads.atoms || ads).map((a) => (Array.isArray(a) ? { el: a[0], x: a[1], y: a[2], z: a[3] } : { ...a }));
    if (!list.length) throw new Error('Adsorbatta atom yok');
    const L = s.lattice;
    const nz = unit(cross(L[0], L[1]));
    const height = Number(o.height ?? 2.0);
    const site = o.site && o.site.p ? o.site.p : o.site;
    if (!site) throw new Error('Adsorpsiyon bölgesi verilmedi');
    const anchor = Number.isInteger(o.anchor) ? o.anchor : list.reduce((best, a, i, arr) => (dot([a.x, a.y, a.z], nz) < dot([arr[best].x, arr[best].y, arr[best].z], nz) ? i : best), 0);
    const base = [list[anchor].x, list[anchor].y, list[anchor].z];
    const target = add(site, scl(nz, height));
    const d = sub(target, base);
    const moved = list.map((a) => [a.el, a.x + d[0], a.y + d[1], a.z + d[2]]);
    const Minv = inverse3(L);
    const frac = (v) => [0, 1, 2].map((j) => v[0] * Minv[0][j] + v[1] * Minv[1][j] + v[2] * Minv[2][j]);
    const atoms = s.atoms.concat(moved.map((a) => { const f = frac([a[1], a[2], a[3]]); return [a[0], wrap(f[0]), wrap(f[1]), f[2]]; }));
    if (atoms.length > MAX_ATOMS) throw new Error(`Yapıda ${atoms.length} atom olur; en çok ${MAX_ATOMS}`);
    return { ...s, atoms, title: `${s.title || 'Dilim'} + ${o.name || 'adsorbat'}` };
  }

  /** Kartezyen atomlar (görüntüleme ve kaydetme için). */
  function cartesian(s) {
    return s.atoms.map((a) => { const p = comb([a[1], a[2], a[3]], s.lattice); return { el: a[0], x: p[0], y: p[1], z: p[2] }; });
  }

  /** Dilimin yüzey enerjisi için gereken büyüklükler: alan ve birim hücre başına atom sayısı. */
  function info(s) {
    const area = norm(cross(s.lattice[0], s.lattice[1]));
    const counts = {};
    for (const a of s.atoms) counts[a[0]] = (counts[a[0]] || 0) + 1;
    return { area, atoms: s.atoms.length, counts, thickness: s.thickness ?? null, vacuum: s.vacuum ?? null };
  }

  const api = { basis, extGcd, retile, slab, terminations, sites, topAtoms, adsorb, cartesian, info, MAX_ATOMS };
  M3D.Slab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  void X;
})(typeof window !== 'undefined' ? window : globalThis);
