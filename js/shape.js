/*
 * Geometri şekilleri (saf hesap; arayüz js/shape-cards.js):
 *
 *   coordination(atoms, i, { max }) → komşular, çokyüzlü (yüzler, hacim), en yakın ideal biçim ve bozulma ölçütleri
 *   rings(komşular)                 → en kısa halkalar (atom dizinleri sırayla)
 *   puckering(noktalar)             → Cremer–Pople büzülme değişkenleri ve konformasyon adı
 *   plane(noktalar)                 → en iyi düzlem: orta, normal, sapmalar
 *   planePair(a, b)                 → iki düzlem arası açı, merkez uzaklığı, dik uzaklık, kayma, istiflenme türü
 *
 * Ölçütler: τ₄ (Yang 2007) ve τ₄′ (Okuniewski 2015), τ₅ (Addison 1984), uzunluk bozulma indeksi (Baur 1974),
 * kuadratik uzama ve açı varyansı (Robinson 1971), etkin eşgüdüm sayısı (Hoppe 1979), büzülme (Cremer ve Pople 1975).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const DEG = 180 / Math.PI;
  const P3 = (a) => (Array.isArray(a) ? a : [a.x, a.y, a.z]);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const unit = (a) => { const n = len(a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
  const mean = (L) => L.reduce((s, x) => s + x, 0) / (L.length || 1);
  const angleOf = (a, b) => Math.atan2(len(cross(a, b)), dot(a, b)) * DEG;

  // Cordero ve ark. 2008 (Å), Z = 1…96
  const COV = [0.31, 0.28, 1.28, 0.96, 0.84, 0.76, 0.71, 0.66, 0.57, 0.58, 1.66, 1.41, 1.21, 1.11, 1.07, 1.05, 1.02, 1.06, 2.03, 1.76, 1.70, 1.60, 1.53, 1.39, 1.39, 1.32, 1.26, 1.24, 1.32, 1.22, 1.22, 1.20,
    1.19, 1.20, 1.20, 1.16, 2.20, 1.95, 1.90, 1.75, 1.64, 1.54, 1.47, 1.46, 1.42, 1.39, 1.45, 1.44, 1.42, 1.39, 1.39, 1.38, 1.39, 1.40, 2.44, 2.15, 2.07, 2.04, 2.03, 2.01, 1.99, 1.98, 1.98, 1.96,
    1.94, 1.92, 1.92, 1.89, 1.90, 1.87, 1.87, 1.75, 1.70, 1.62, 1.51, 1.44, 1.41, 1.36, 1.36, 1.32, 1.45, 1.46, 1.48, 1.40, 1.50, 1.50, 2.60, 2.21, 2.15, 2.06, 2.00, 1.96, 1.90, 1.87, 1.80, 1.69];
  const SYM = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm'.split(' ');
  const Z = new Map(SYM.map((s, i) => [s, i + 1]));
  const cov = (el) => COV[(Z.get(el) || 6) - 1] || 1.5;
  const NONMETAL = new Set('H He B C N O F Ne Si P S Cl Ar Ge As Se Br Kr Te I Xe At Rn'.split(' '));
  const isMetal = (el) => Z.has(el) && !NONMETAL.has(el);

  /* ---------- eşgüdüm ---------- */
  const s3 = Math.sqrt(3);
  const ringOf = (n, z, r = 1, off = 0) => Array.from({ length: n }, (_, k) => [r * Math.cos((2 * Math.PI * k) / n + off), r * Math.sin((2 * Math.PI * k) / n + off), z]);
  const PHI = (1 + Math.sqrt(5)) / 2;
  const perm3 = (list) => list.flatMap(([a, b, c]) => [[a, b, c], [c, a, b], [b, c, a]]);
  const signs = (v) => { let out = [v]; for (let k = 0; k < 3; k++) if (v[k]) out = out.concat(out.map((p) => p.map((x, i) => (i === k ? -x : x)))); return out; };
  const IDEAL = {
    2: [['Doğrusal', [[0, 0, 1], [0, 0, -1]]], ['Açısal', [[0, 0, 1], [Math.sin(2.0944), 0, Math.cos(2.0944)]]]],
    3: [['Üçgen düzlem', ringOf(3, 0)], ['Üçgen piramit', ringOf(3, -0.36, 1)], ['T biçimli', [[0, 0, 1], [0, 0, -1], [1, 0, 0]]]],
    4: [['Tetrahedral', [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]], ['Kare düzlem', ringOf(4, 0)], ['Tahterevalli', [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-0.5, s3 / 2, 0]]], ['Üçgen piramit', [[0, 0, 1], ...ringOf(3, 0)]]],
    5: [['Üçgen çift piramit', [[0, 0, 1], [0, 0, -1], ...ringOf(3, 0)]], ['Kare piramit', [[0, 0, 1], ...ringOf(4, -0.27)]]],
    6: [['Oktahedral', [[0, 0, 1], [0, 0, -1], ...ringOf(4, 0)]], ['Üçgen prizma', [...ringOf(3, 0.7638), ...ringOf(3, -0.7638)]], ['Beşgen piramit', [[0, 0, 1], ...ringOf(5, 0)]]],
    7: [['Beşgen çift piramit', [[0, 0, 1], [0, 0, -1], ...ringOf(5, 0)]], ['Şapkalı oktahedron', [[0, 0, 1], ...ringOf(3, 0.27, 0.963), ...ringOf(3, -0.65, 0.76, Math.PI / 3)]], ['Şapkalı üçgen prizma', [[1, 0, 0], [0.12, 0.76, 0.64], [0.12, -0.76, 0.64], [0.12, 0.76, -0.64], [0.12, -0.76, -0.64], [-0.77, 0, 0.64], [-0.77, 0, -0.64]]]],
    8: [['Kare antiprizma', [...ringOf(4, 0.5946), ...ringOf(4, -0.5946, 1, Math.PI / 4)]], ['Küp', signs([1, 1, 1])], ['Üçgen yüzlü onikiyüzlü', [[0.6, 0, 0.8], [-0.6, 0, 0.8], [0, 0.6, -0.8], [0, -0.6, -0.8], [0.94, 0, -0.34], [-0.94, 0, -0.34], [0, 0.94, 0.34], [0, -0.94, 0.34]]], ['Altıgen çift piramit', [[0, 0, 1], [0, 0, -1], ...ringOf(6, 0)]]],
    9: [['Üç şapkalı üçgen prizma', [...ringOf(3, 0, 1, Math.PI / 3), ...ringOf(3, 0.9), ...ringOf(3, -0.9)]], ['Şapkalı kare antiprizma', [[0, 0, 1], ...ringOf(4, 0.4, 0.93), ...ringOf(4, -0.6, 0.8, Math.PI / 4)]]],
    12: [['İkosahedron', perm3([[0, 1, PHI], [0, -1, PHI], [0, 1, -PHI], [0, -1, -PHI]])], ['Küboktahedron', perm3([[0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]])], ['Antiküboktahedron', [...ringOf(6, 0), ...ringOf(3, Math.SQRT2, 1, Math.PI / 6), ...ringOf(3, -Math.SQRT2, 1, Math.PI / 6)]]],
  };
  const angles = (V) => { const out = []; for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) out.push(angleOf(V[i], V[j])); return out.sort((a, b) => a - b); };
  /** En yakın ideal biçim: sıralı açı listelerinin karekök ortalama farkı (°). */
  function shapeOf(V) {
    const mine = angles(V);
    const list = (IDEAL[V.length] || []).map(([name, pts]) => { const t = angles(pts); return { name, rms: Math.sqrt(mean(mine.map((x, i) => (x - t[i]) ** 2))) }; });
    return list.sort((a, b) => a.rms - b.rms);
  }

  /** Dışbükey kabuk (az köşeli): yüzler, köşeleri dışarıdan bakınca saat yönünün tersine sıralı. */
  function hull(V) {
    const n = V.length;
    const faces = new Map();
    if (n < 4) return [];
    const c = [0, 1, 2].map((k) => mean(V.map((v) => v[k])));
    const size = Math.max(...V.map((v) => len(sub(v, c)))) || 1;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
      const m = cross(sub(V[j], V[i]), sub(V[k], V[i]));
      const L = len(m);
      if (L < 1e-9 * size * size) continue;
      const u = m.map((x) => x / L);
      let pos = 0;
      let neg = 0;
      const on = [];
      for (let t = 0; t < n; t++) { const d = dot(u, sub(V[t], V[i])); if (Math.abs(d) < 0.02 * size) on.push(t); else if (d > 0) pos++; else neg++; }
      if (pos && neg) continue;
      if (!pos && !neg) return []; // hepsi aynı düzlemde
      const key = on.join(',');
      if (!faces.has(key)) faces.set(key, { ids: on, normal: pos ? u.map((x) => -x) : u });
    }
    return [...faces.values()].map((f) => {
      const o = [0, 1, 2].map((k) => mean(f.ids.map((i) => V[i][k])));
      const e1 = unit(sub(V[f.ids[0]], o));
      const e2 = cross(f.normal, e1);
      const ang = (i) => { const d = sub(V[i], o); return Math.atan2(dot(d, e2), dot(d, e1)); };
      return { normal: f.normal, ids: f.ids.slice().sort((a, b) => ang(a) - ang(b)) };
    });
  }
  function hullVolume(V, faces) {
    let v = 0;
    for (const f of faces) for (let k = 1; k < f.ids.length - 1; k++) v += dot(V[f.ids[0]], cross(V[f.ids[k]], V[f.ids[k + 1]]));
    return Math.abs(v) / 6;
  }

  /** Merkez atomun komşuları: ametaller (yoksa hepsi); uzaklıklarda büyük bir sıçrama varsa orada kesilir. */
  function neighbors(atoms, i, max = 0) {
    const c = P3(atoms[i]);
    const metal = isMetal(atoms[i].el);
    const all = [];
    for (let j = 0; j < atoms.length; j++) {
      if (j === i) continue;
      const v = sub(P3(atoms[j]), c);
      if (Math.abs(v[0]) > 5 || Math.abs(v[1]) > 5 || Math.abs(v[2]) > 5) continue;
      const d = len(v);
      const lim = max || (metal ? 1.32 : 1.2) * (cov(atoms[i].el) + cov(atoms[j].el));
      if (d > 0.4 && d <= lim) all.push({ j, v, d, el: atoms[j].el });
    }
    let L = metal ? all.filter((x) => !isMetal(x.el)) : all;
    if (!L.length) L = all;
    // Metale bağlı olmayan hidrojenler (su, amin) sayılmaz: komşusu olan bir atoma metalden daha yakınsa çıkar
    if (metal) L = L.filter((x) => x.el !== 'H' || !L.some((y) => y.el !== 'H' && len(sub(x.v, y.v)) < 1.25));
    L.sort((a, b) => a.d - b.d);
    if (!max) for (let k = 3; k < L.length; k++) if (L[k].d / L[k - 1].d > 1.35) { L = L.slice(0, k); break; }
    return L.slice(0, 24);
  }

  const REG = { // düzgün çokyüzlüde merkez–köşe uzaklığı ile hacim ve yüz/ayrıt açıları
    Tetrahedral: { vol: (8 * s3) / 27, angle: 109.47122, m: 6 },
    Oktahedral: { vol: 4 / 3, angle: 90, m: 12 },
    'Küp': { vol: 8 / (3 * s3), angle: 70.52878, m: 12 },
    'İkosahedron': { vol: 2.536150710, angle: 63.43495, m: 30 },
    'Küboktahedron': { vol: (5 * Math.SQRT2) / 3, angle: 60, m: 24 },
  };
  function coordination(atoms, i, { max = 0 } = {}) {
    const nb = neighbors(atoms, i, max);
    const n = nb.length;
    const out = { center: i, neighbors: nb, cn: n, faces: [], volume: 0, shape: null, shapes: [] };
    if (!n) return out;
    const d = nb.map((x) => x.d);
    const av = mean(d);
    out.mean = av;
    out.min = d[0];
    out.maxd = d[n - 1];
    out.distortion = mean(d.map((x) => Math.abs(x - av) / av));
    // Etkin eşgüdüm sayısı: ağırlıklı ortalama uzunluğa göre (yakınsayana kadar yinelenir)
    let lw = d[0];
    for (let k = 0; k < 30; k++) {
      const w = d.map((x) => Math.exp(1 - (x / lw) ** 6));
      const next = d.reduce((s, x, t) => s + x * w[t], 0) / w.reduce((s, x) => s + x, 0);
      const done = Math.abs(next - lw) < 1e-6;
      lw = next;
      if (done) break;
    }
    out.econ = d.reduce((s, x) => s + Math.exp(1 - (x / lw) ** 6), 0);
    if (n < 2) return out;
    const V = nb.map((x) => x.v);
    out.shapes = shapeOf(V);
    out.shape = out.shapes[0] || null;
    const A = angles(V);
    const top = A.slice().reverse();
    if (n === 4) {
      const [b, a] = [top[0], top[1]];
      out.tau4 = (360 - (a + b)) / (360 - 2 * 109.47122);
      out.tau4p = (b - a) / (360 - 109.47122) + (180 - b) / (180 - 109.47122);
    }
    if (n === 5) out.tau5 = (top[0] - top[1]) / 60;
    if (n >= 4) {
      out.faces = hull(V);
      out.volume = hullVolume(V, out.faces);
      const reg = out.shape && REG[out.shape.name];
      if (reg && out.volume > 0) {
        const l0 = Math.cbrt(out.volume / reg.vol);
        out.elongation = mean(d.map((x) => (x / l0) ** 2));
        const near = A.slice(0, reg.m);
        out.variance = near.reduce((s, x) => s + (x - reg.angle) ** 2, 0) / (reg.m - 1);
      }
    }
    return out;
  }

  /* ---------- halkalar ---------- */
  /** Her bağ için o bağdan geçen en kısa halka; aynı atom kümesi bir kez. */
  function rings(nb, { max = 8, limit = 200 } = {}) {
    const out = new Map();
    for (let a = 0; a < nb.length && out.size < limit; a++) {
      for (const b of nb[a]) {
        if (b < a) continue;
        // a'dan b'ye, a–b bağı kullanılmadan bütün en kısa yollar
        const prev = new Map([[a, null]]);
        const level = new Map([[a, 0]]);
        let layer = [a];
        for (let depth = 1; depth < max && !prev.has(b) && layer.length; depth++) {
          const next = [];
          for (const u of layer) {
            for (const w of nb[u]) {
              if (u === a && w === b) continue;
              if (!level.has(w)) { level.set(w, depth); prev.set(w, [u]); next.push(w); } else if (level.get(w) === depth) prev.get(w).push(u);
            }
          }
          layer = next;
        }
        if (!prev.has(b)) continue;
        let paths = [[b]];
        while (paths.length && paths[0].at(-1) !== a) paths = paths.flatMap((p) => prev.get(p.at(-1)).map((u) => [...p, u])).slice(0, 12);
        for (const ring of paths) {
          const key = ring.slice().sort((x, y) => x - y).join(',');
          if (ring.length > 2 && !out.has(key)) out.set(key, ring);
        }
      }
    }
    return [...out.values()].sort((x, y) => x.length - y.length || Math.min(...x) - Math.min(...y));
  }

  function puckering(points) {
    const P = points.map(P3);
    const N = P.length;
    if (N < 4) return null;
    const c = [0, 1, 2].map((k) => mean(P.map((p) => p[k])));
    const R = P.map((p) => sub(p, c));
    const s1 = [0, 0, 0];
    const s2 = [0, 0, 0];
    R.forEach((r, j) => { const t = (2 * Math.PI * j) / N; for (let k = 0; k < 3; k++) { s1[k] += r[k] * Math.sin(t); s2[k] += r[k] * Math.cos(t); } });
    const n = unit(cross(s1, s2));
    const z = R.map((r) => dot(r, n));
    const Q = Math.sqrt(z.reduce((s, x) => s + x * x, 0));
    const q = {};
    const phi = {};
    for (let m = 2; m <= Math.floor((N - 1) / 2); m++) {
      let a = 0;
      let b = 0;
      z.forEach((x, j) => { const t = (2 * Math.PI * m * j) / N; a += x * Math.cos(t); b -= x * Math.sin(t); });
      a *= Math.sqrt(2 / N);
      b *= Math.sqrt(2 / N);
      q[m] = Math.hypot(a, b);
      phi[m] = (Math.atan2(b, a) * DEG + 360) % 360;
    }
    if (N % 2 === 0) q[N / 2] = z.reduce((s, x, j) => s + (j % 2 ? -x : x), 0) / Math.sqrt(N);
    const out = { n: N, Q, q, phi, z, normal: n, center: c, name: '', flap: -1 };
    if (N === 6) out.theta = Math.acos(Math.max(-1, Math.min(1, Q > 1e-9 ? q[3] / Q : 1))) * DEG;
    if (Q < 0.1) { out.name = 'Düzlemsel'; return out; }
    /** φ'nin adım katına (0) ya da iki kat arasının ortasına (1) yakınlığı. */
    const phase = (f, step) => { const t = ((f % step) + step) % step; return Math.min(t, step - t) < step / 4 ? 0 : 1; };
    if (N === 4) out.name = 'Kelebek (bükük)';
    if (N === 5) {
      out.name = phase(phi[2], 36) === 0 ? 'Zarf' : 'Burulmuş (yarı sandalye)';
      if (out.name === 'Zarf') out.flap = P.map((_, j) => [plane(P.filter((__, k) => k !== j)).rms, j]).sort((a, b) => a[0] - b[0])[0][1];
    }
    if (N === 6) {
      const t = Math.min(out.theta, 180 - out.theta);
      if (t < 27) out.name = 'Sandalye';
      else if (t > 72) out.name = phase(phi[2], 60) === 0 ? 'Kayık' : 'Burulmuş kayık';
      else out.name = phase(phi[2], 60) === 0 ? 'Zarf' : 'Yarı sandalye';
      if (out.name === 'Zarf') out.flap = P.map((_, j) => [plane(P.filter((__, k) => k !== j)).rms, j]).sort((a, b) => a[0] - b[0])[0][1];
    }
    if (N > 6) out.name = 'Büzülmüş';
    return out;
  }

  /* ---------- düzlemler ---------- */
  /** En iyi düzlem: kovaryans dizeyinin en küçük özdeğerli yöneyi (Jacobi). */
  function plane(points) {
    const P = points.map(P3);
    const c = [0, 1, 2].map((k) => mean(P.map((p) => p[k])));
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const p of P) { const d = sub(p, c); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[i][j] += d[i] * d[j]; }
    const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (let it = 0; it < 60; it++) {
      let p = 0;
      let q = 1;
      for (const [i, j] of [[0, 2], [1, 2]]) if (Math.abs(A[i][j]) > Math.abs(A[p][q])) { p = i; q = j; }
      if (Math.abs(A[p][q]) < 1e-14) break;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
      const t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const co = 1 / Math.sqrt(t * t + 1);
      const si = t * co;
      for (let k = 0; k < 3; k++) { const a = A[k][p]; const b = A[k][q]; A[k][p] = co * a - si * b; A[k][q] = si * a + co * b; }
      for (let k = 0; k < 3; k++) { const a = A[p][k]; const b = A[q][k]; A[p][k] = co * a - si * b; A[q][k] = si * a + co * b; }
      for (let k = 0; k < 3; k++) { const a = V[k][p]; const b = V[k][q]; V[k][p] = co * a - si * b; V[k][q] = si * a + co * b; }
    }
    const e = [A[0][0], A[1][1], A[2][2]];
    const m = e.indexOf(Math.min(...e));
    let n = unit([V[0][m], V[1][m], V[2][m]]);
    if (n[2] < -1e-9 || (Math.abs(n[2]) < 1e-9 && n[1] < 0)) n = n.map((x) => -x);
    const dev = P.map((p) => dot(sub(p, c), n));
    return { center: c, normal: n, dev, rms: Math.sqrt(mean(dev.map((x) => x * x))), radius: Math.max(...P.map((p) => len(sub(p, c)))) };
  }
  function planePair(a, b) {
    const t = angleOf(a.normal, b.normal);
    const angle = Math.min(t, 180 - t);
    const v = sub(b.center, a.center);
    const dist = len(v);
    const h1 = Math.abs(dot(v, a.normal));
    const h2 = Math.abs(dot(v, b.normal));
    const height = (h1 + h2) / 2;
    const slip = Math.sqrt(Math.max(0, dist * dist - h1 * h1));
    const kind = angle < 30 && dist < 4.6 && height > 2.8 && height < 4.1 ? (slip < 1 ? 'Yüz yüze istiflenme' : 'Kaymış istiflenme') : angle > 60 && dist < 5.6 ? 'T biçimli (kenar–yüz)' : '';
    return { angle, dist, height, slip, kind };
  }

  M3D.Shape = { coordination, neighbors, shapeOf, hull, hullVolume, rings, puckering, plane, planePair, isMetal, cov, IDEAL };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Shape;
})(typeof window !== 'undefined' ? window : globalThis);
