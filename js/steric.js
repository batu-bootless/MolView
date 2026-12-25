/*
 * Sterik çözümleme (saf hesap; arayüz js/shape-cards.js):
 *
 *   buriedVolume({ atoms, center, axis, radius, scale, mesh, hydrogens }) → gömülü hacim (%V_bur), çeyrekler ve sterik harita
 *   coneAngle({ atoms, apex })   → tam koni açısı: tepeden bakınca bütün atom kürelerini saran en küçük koni
 *   tolman({ groups, apex, axis }) → Tolman koni açısı (sübstitüent başına yarı açıların ortalaması)
 *   solidAngle({ atoms, apex })  → katı açı, eşdeğer koni açısı ve kaplama yüzdesi
 *   sterimol({ atoms, from, to }) → L, B1, B5 (Å) ve yöneyleri
 *   fragment(komşular, i, j)     → i–j bağının j yanındaki atomlar (bağ halkadaysa null)
 *
 * atoms: [{ el, x, y, z }]. Yarıçaplar: Bondi (1964), ana grup için Mantina ve ark. (2009); H 1,10 Å (Rowland ve Taylor 1996).
 * Yöntemler: Tolman, Chem. Rev. 1977, 77, 313; Verloop ve ark. 1976 (Sterimol, L'ye 0,40 Å eklenir); Poater ve ark.,
 * Eur. J. Inorg. Chem. 2009, 1759 (%V_bur: 3,5 Å küre, yarıçaplar × 1,17, H'ler hariç); Allen ve ark., J. Comput. Chem. 2013, 34, 1189.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const VDW = {
    H: 1.10, He: 1.40, Li: 1.81, Be: 1.53, B: 1.92, C: 1.70, N: 1.55, O: 1.52, F: 1.47, Ne: 1.54, Na: 2.27, Mg: 1.73, Al: 1.84, Si: 2.10, P: 1.80, S: 1.80, Cl: 1.75, Ar: 1.88,
    K: 2.75, Ca: 2.31, Ga: 1.87, Ge: 2.11, As: 1.85, Se: 1.90, Br: 1.83, Kr: 2.02, Rb: 3.03, Sr: 2.49, In: 1.93, Sn: 2.17, Sb: 2.06, Te: 2.06, I: 1.98, Xe: 2.16,
    Cs: 3.43, Ba: 2.68, Tl: 1.96, Pb: 2.02, Bi: 2.07, Ni: 1.63, Cu: 1.40, Zn: 1.39, Pd: 1.63, Ag: 1.72, Cd: 1.58, Pt: 1.72, Au: 1.66, Hg: 1.55, U: 1.86,
  };
  const vdw = (el) => VDW[el] || 2.0;
  const DEG = 180 / Math.PI;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => Math.hypot(a[0], a[1], a[2]);
  const unit = (a) => { const n = norm(a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
  const xyz = (a) => (Array.isArray(a) ? a : [a.x, a.y, a.z]);
  /** z yönüne dik, sağ elli x ve y. ref verilirse x onun izdüşümüdür. */
  function frame(z, ref) {
    let x = ref ? sub(ref, z.map((t) => t * dot(ref, z))) : null;
    if (!x || norm(x) < 1e-3) x = cross(Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0], z);
    x = unit(x);
    return [x, cross(z, x)];
  }

  /**
   * center: metalin yeri; axis: metalden liganda birim yöney (yoksa ligand atomlarının ortasına).
   * Harita metalden liganda bakar: x sağa, y yukarı; değer o noktada küre içindeki yüzeyin metale göre yüksekliği (Å, metale doğru +).
   */
  function buriedVolume(o) {
    const c = xyz(o.center);
    const R = o.radius || 3.5;
    const k = o.scale || 1.17;
    const h = o.mesh || 0.1;
    const list = o.atoms.filter((a) => o.hydrogens || a.el !== 'H').map((a) => ({ p: sub(xyz(a), c), r: vdw(a.el) * k })).filter((a) => norm(a.p) < R + a.r);
    let z = o.axis ? unit(o.axis) : null;
    if (!z) { const s = [0, 0, 0]; for (const a of o.atoms) { const p = sub(xyz(a), c); for (let i = 0; i < 3; i++) s[i] += p[i]; } z = norm(s) > 1e-6 ? unit(s) : [0, 0, 1]; }
    // Bakış metalden liganda: harita düzleminin yukarısı e2, sağı e1; metale yakın yüzey "yüksek"
    const [e2, e1] = frame(z, o.up);
    const L = list.map((a) => [dot(a.p, e1), dot(a.p, e2), -dot(a.p, z), a.r * a.r]);
    const n = Math.floor(R / h);
    const N = 2 * n + 1;
    const map = new Float32Array(N * N).fill(NaN);
    const q = [[0, 0], [0, 0], [0, 0], [0, 0]]; // çeyrek: gömülü, toplam (sağ üst, sol üst, sol alt, sağ alt)
    let hit = 0;
    let tot = 0;
    for (let iy = -n; iy <= n; iy++) {
      const y = iy * h;
      for (let ix = -n; ix <= n; ix++) {
        const x = ix * h;
        const rr = R * R - x * x - y * y;
        if (rr < 0) continue;
        const zm = Math.sqrt(rr);
        // Bu sütundaki atomların z aralıkları birleştirilir: örgü noktası yerine tam uzunluk
        const seg = [];
        for (const a of L) {
          const d = a[3] - (a[0] - x) ** 2 - (a[1] - y) ** 2;
          if (d <= 0) continue;
          const s = Math.sqrt(d);
          const lo = Math.max(-zm, a[2] - s);
          const hi = Math.min(zm, a[2] + s);
          if (hi > lo) seg.push([lo, hi]);
        }
        seg.sort((a, b) => a[0] - b[0]);
        let len = 0;
        let end = -Infinity;
        for (const [lo, hi] of seg) { if (hi <= end) continue; len += hi - Math.max(lo, end); end = hi; }
        if (seg.length) map[(iy + n) * N + ix + n] = end;
        hit += len;
        tot += 2 * zm;
        const wx = ix === 0 ? [0.5, 0.5] : ix > 0 ? [1, 0] : [0, 1];
        const wy = iy === 0 ? [0.5, 0.5] : iy > 0 ? [1, 0] : [0, 1];
        const w = [wx[0] * wy[0], wx[1] * wy[0], wx[1] * wy[1], wx[0] * wy[1]];
        for (let i = 0; i < 4; i++) { q[i][0] += w[i] * len; q[i][1] += w[i] * 2 * zm; }
      }
    }
    const V = (4 / 3) * Math.PI * R ** 3;
    return {
      percent: tot ? (100 * hit) / tot : 0, volume: tot ? (V * hit) / tot : 0, free: tot ? V * (1 - hit / tot) : V, radius: R, scale: k,
      quadrants: ['KD', 'KB', 'GB', 'GD'].map((name, i) => ({ name, percent: q[i][1] ? (100 * q[i][0]) / q[i][1] : 0 })),
      map: { n: N, h, R, values: map }, axes: { x: e1, y: e2, z }, center: c,
    };
  }

  /* ---------- koni açısı ---------- */
  const angle = (a, b) => Math.atan2(norm(cross(a, b)), dot(a, b));
  /** Tepeye göre yön ve yarı açı; tepe bir atomun içindeyse null. */
  function rays(atoms, apex) {
    const c = xyz(apex);
    const out = [];
    for (let i = 0; i < atoms.length; i++) {
      const p = sub(xyz(atoms[i]), c);
      const d = norm(p);
      const r = atoms[i].r || vdw(atoms[i].el);
      if (d <= r + 1e-9) return null;
      out.push({ m: [p[0] / d, p[1] / d, p[2] / d], b: Math.asin(r / d), i });
    }
    return out;
  }
  const covers = (cone, s, eps = 1e-7) => angle(cone.n, s.m) + s.b <= cone.a + eps;
  function cone2(p, q) {
    const t = angle(p.m, q.m);
    if (t + q.b <= p.b) return { n: p.m, a: p.b };
    if (t + p.b <= q.b) return { n: q.m, a: q.b };
    const a = (t + p.b + q.b) / 2;
    const from = a - p.b;
    const w = unit(sub(q.m, p.m.map((x) => x * Math.cos(t))));
    return { n: p.m.map((x, i) => x * Math.cos(from) + w[i] * Math.sin(from)), a };
  }
  /** Üç küreye birden değen koniler: |M⁻¹(cos α·cos β + sin α·sin β)| = 1. */
  function cone3(p, q, r) {
    const D = dot(p.m, cross(q.m, r.m));
    if (Math.abs(D) < 1e-9) return [];
    const C = [cross(q.m, r.m), cross(r.m, p.m), cross(p.m, q.m)].map((v) => v.map((x) => x / D)); // M⁻¹ sütunları
    const mul = (v) => [0, 1, 2].map((k) => C[0][k] * v[0] + C[1][k] * v[1] + C[2][k] * v[2]);
    const u = mul([Math.cos(p.b), Math.cos(q.b), Math.cos(r.b)]);
    const v = mul([Math.sin(p.b), Math.sin(q.b), Math.sin(r.b)]);
    const A = dot(u, u);
    const B = dot(u, v);
    const E = dot(v, v);
    // (A−E)/2·cos 2α + B·sin 2α = 1 − (A+E)/2
    const amp = Math.hypot((A - E) / 2, B);
    const rhs = 1 - (A + E) / 2;
    if (amp < 1e-14 || Math.abs(rhs) > amp * (1 + 1e-12)) return [];
    const ph = Math.atan2(B, (A - E) / 2);
    const d = Math.acos(Math.max(-1, Math.min(1, rhs / amp)));
    const out = [];
    for (const two of [ph + d, ph - d]) {
      for (const k of [0, 1]) {
        let a = two / 2 + k * Math.PI;
        a -= 2 * Math.PI * Math.floor(a / (2 * Math.PI));
        if (a > Math.PI) continue;
        const n = u.map((x, i) => x * Math.cos(a) + v[i] * Math.sin(a));
        const c = { n: unit(n), a };
        if ([p, q, r].every((s) => Math.abs(angle(c.n, s.m) + s.b - a) < 1e-6)) out.push(c);
      }
    }
    return out;
  }
  /** En çok dört kürelik kümenin en küçük konisi ve onu belirleyenler. */
  function basisOf(S) {
    let best = null;
    const tryCone = (c, base) => { if ((!best || c.a < best.a - 1e-12) && S.every((s) => covers(c, s))) best = { ...c, base }; };
    for (const s of S) tryCone({ n: s.m, a: s.b }, [s]);
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) tryCone(cone2(S[i], S[j]), [S[i], S[j]]);
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) for (let k = j + 1; k < S.length; k++) for (const c of cone3(S[i], S[j], S[k])) tryCone(c, [S[i], S[j], S[k]]);
    return best;
  }
  function coneAngle({ atoms, apex }) {
    const R = rays(atoms, apex);
    if (!R || !R.length) return null;
    let cone = { n: R[0].m, a: R[0].b, base: [R[0]] };
    for (let it = 0; it < 500; it++) {
      let far = null;
      let worst = 1e-7;
      for (const s of R) { const e = angle(cone.n, s.m) + s.b - cone.a; if (e > worst) { worst = e; far = s; } }
      if (!far) return { angle: 2 * cone.a * DEG, axis: cone.n, atoms: cone.base.map((s) => s.i) };
      const next = basisOf([...cone.base, far]);
      if (!next) return { angle: 360, axis: cone.n, atoms: [] }; // atomlar tepeyi her yandan sarıyor
      cone = next;
    }
    return { angle: 2 * cone.a * DEG, axis: cone.n, atoms: cone.base.map((s) => s.i) };
  }
  /** groups: sübstitüentlerin atom listeleri; θ = (2/n)·Σ θᵢ/2, θᵢ/2 en çok 180°. */
  function tolman({ groups, apex, axis }) {
    const z = unit(axis);
    const half = [];
    for (const g of groups) {
      const R = rays(g, apex);
      if (!R || !R.length) return null;
      half.push(Math.min(Math.PI, Math.max(...R.map((s) => angle(z, s.m) + s.b))));
    }
    return half.length ? { angle: ((2 * half.reduce((s, x) => s + x, 0)) / half.length) * DEG, half: half.map((x) => x * DEG) } : null;
  }
  function solidAngle({ atoms, apex }, count = 20000) {
    const R = rays(atoms, apex);
    if (!R) return null;
    const cs = R.map((s) => Math.cos(s.b));
    let hit = 0;
    const gold = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const z = 1 - (2 * i + 1) / count;
      const r = Math.sqrt(1 - z * z);
      const x = r * Math.cos(gold * i);
      const y = r * Math.sin(gold * i);
      for (let j = 0; j < R.length; j++) { const m = R[j].m; if (m[0] * x + m[1] * y + m[2] * z >= cs[j]) { hit++; break; } }
    }
    const f = hit / count;
    return { sr: 4 * Math.PI * f, percent: 100 * f, cone: 2 * Math.acos(1 - 2 * f) * DEG };
  }

  /* ---------- Sterimol ---------- */
  /** i–j bağı kesilince j yanında kalan atomlar; bağ halkadaysa null. */
  function fragment(nb, i, j) {
    const seen = new Set([j]);
    const queue = [j];
    while (queue.length) {
      const a = queue.pop();
      for (const b of nb[a] || []) {
        if (a === j && b === i) continue;
        if (b === i) return null;
        if (!seen.has(b)) { seen.add(b); queue.push(b); }
      }
    }
    return [...seen];
  }
  /** atoms: sübstitüentin atomları; from: bağlandığı atomun (H) yeri, to: sübstitüentin ilk atomu. */
  function sterimol({ atoms, from, to, correction = 0.4 }) {
    const o = xyz(from);
    const ax = unit(sub(xyz(to), o));
    const [e1, e2] = frame(ax);
    const P = atoms.map((a) => { const p = sub(xyz(a), o); return { l: dot(p, ax), x: dot(p, e1), y: dot(p, e2), r: vdw(a.el) }; });
    let L = -Infinity;
    let iL = 0;
    let B5 = -Infinity;
    let i5 = 0;
    P.forEach((p, i) => {
      if (p.l + p.r > L) { L = p.l + p.r; iL = i; }
      const w = Math.hypot(p.x, p.y) + p.r;
      if (w > B5) { B5 = w; i5 = i; }
    });
    const width = (t) => { const c = Math.cos(t); const s = Math.sin(t); let m = -Infinity; for (const p of P) { const w = p.x * c + p.y * s + p.r; if (w > m) m = w; } return m; };
    let t1 = 0;
    let B1 = Infinity;
    const STEP = Math.PI / 360;
    for (let k = 0; k < 720; k++) { const w = width(k * STEP); if (w < B1) { B1 = w; t1 = k * STEP; } }
    for (let lo = t1 - STEP, hi = t1 + STEP, k = 0; k < 60; k++) { // üçe bölme: iki komşu adım arasında en küçük
      const a = lo + (hi - lo) / 3;
      const b = hi - (hi - lo) / 3;
      if (width(a) < width(b)) hi = b; else lo = a;
      const m = (lo + hi) / 2;
      if (width(m) < B1) { B1 = width(m); t1 = m; }
    }
    const p5 = P[i5];
    const h5 = Math.hypot(p5.x, p5.y);
    const u5 = h5 > 1e-6 ? [p5.x / h5, p5.y / h5] : [Math.cos(t1 + Math.PI / 2), Math.sin(t1 + Math.PI / 2)];
    const dir = (a, b) => [0, 1, 2].map((k) => a * e1[k] + b * e2[k]);
    // B1 yönünde değen atomun boyuna yeri: ok oradan çizilir
    const c1 = Math.cos(t1);
    const s1 = Math.sin(t1);
    const at1 = P.reduce((m, p) => (p.x * c1 + p.y * s1 + p.r > m.x * c1 + m.y * s1 + m.r ? p : m));
    return { L: L + correction, Lraw: L, B1, B5, axis: ax, u1: dir(c1, s1), u5: dir(u5[0], u5[1]), at1: at1.l, at5: p5.l, origin: o, atoms: { L: iL, B5: i5 } };
  }

  M3D.Steric = { VDW, vdw, buriedVolume, coneAngle, tolman, solidAngle, fragment, sterimol, frame };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Steric;
})(typeof window !== 'undefined' ? window : globalThis);
