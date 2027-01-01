/*
 * Kolektif değişkenler (saf; DOM yok). Girdi yörünge kareleri: xyz Float32Array (Å), box 9 sayı ya da null.
 *
 *   DEFS                              tanım listesi: kimlik, ad, birim, periyot, seçim ve ayarlar, tanım cümlesi, kaynak yazılım gerekmez
 *   resolve(top, metin)               seçim dili → atom dizinleri (boş ya da anlaşılmayan seçim hata verir)
 *   compile(top, tanım, { ref })      → { label, unit, periodic, atoms, eval(kare) → sayı }
 *   unwrapper(top, atomlar)           kutu sınırında bölünen molekülleri bağları izleyerek birleştirir
 *   features(top, tanım, { ref })     temel bileşen ve zaman gecikmeli bileşen çözümlemesinin girdi dizisi
 *   pca(X, F, n, k) · tica(X, F, n, gecikme, k)     izdüşümler, açıklanan pay, zaman ölçekleri
 *   expression(metin, adlar)          kullanıcı tanımlı değişken: yalnız aritmetik; kod çalıştırılmaz
 *   register(tanım)                   yeni değişken türü ekler (belge: docs/serbest-enerji.md, geliştirici bölümü)
 *
 * Açılar ve burulmalar derece; burulma −180…180 aralığında periyodiktir. Kutu varsa uzaklıklar en yakın görüntüyle ölçülür.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const IO = () => M3D.FelIO || (typeof require === 'function' ? require('./fel-io.js') : null);
  const SEL = () => M3D.Selection || (typeof require === 'function' ? require('./selection.js') : null);
  const fail = (m, c = 'E_CV') => { throw new (IO().FelError)(m, c); };
  const DEG = 180 / Math.PI;
  const MAX_PAIRS = 4e6;
  const MAX_FEATURES = 900;

  /* ---------- seçim ---------- */
  function resolve(top, text, label = 'Seçim') {
    if (Array.isArray(text) || ArrayBuffer.isView(text)) {
      const l = [...new Set(Array.from(text))].sort((a, b) => a - b);
      if (!l.length || l.some((i) => !Number.isInteger(i) || i < 0 || i >= top.atoms.length)) fail(`${label}: atom numarası geçersiz.`, 'E_SELECTION');
      return Int32Array.from(l);
    }
    const s = String(text == null ? '' : text).trim();
    if (!s) fail(`${label}: seçim boş.`, 'E_SELECTION');
    const r = SEL().query(top.atoms, s);
    if (!r) fail(`${label}: "${s}" anlaşılamadı. Örnek: "ad CA", "zincir A ve kalıntı 3-20", "no 5+7+9", "ligand".`, 'E_SELECTION');
    if (!r.length) fail(`${label}: "${s}" hiçbir atomu seçmiyor.`, 'E_SELECTION');
    return Int32Array.from(r);
  }

  /* ---------- kutu ---------- */
  function shift(h, d) { // yerinde en yakın görüntü
    if (!h[3] && !h[6] && !h[7]) { d[0] -= h[0] * Math.round(d[0] / h[0]); d[1] -= h[4] * Math.round(d[1] / h[4]); d[2] -= h[8] * Math.round(d[2] / h[8]); return d; }
    const r = IO().minImage(d, h); d[0] = r[0]; d[1] = r[1]; d[2] = r[2];
    return d;
  }
  /** Seçilen atomların bulunduğu moleküller için (çocuk, ana) sırası. */
  function unwrapper(top, atoms) {
    const n = top.atoms.length;
    const seen = new Uint8Array(n);
    const order = []; const frags = [];
    for (const s of atoms) {
      if (seen[s]) continue;
      const q = [s]; seen[s] = 1;
      for (let k = 0; k < q.length; k++) for (const j of top.atoms[q[k]].bonds) if (!seen[j]) { seen[j] = 1; order.push(j, q[k]); q.push(j); }
      frags.push(Int32Array.from(q));
    }
    const ord = Int32Array.from(order);
    const big = frags.length > 1 && frags.length <= 64 ? frags : null; // çok zincirli yapı: parçalar ilk parçanın yakınına gelir
    const d = [0, 0, 0];
    return (f) => {
      if (!f.box) return f;
      const x = f.xyz;
      for (let k = 0; k < ord.length; k += 2) {
        const a = 3 * ord[k]; const b = 3 * ord[k + 1];
        d[0] = x[a] - x[b]; d[1] = x[a + 1] - x[b + 1]; d[2] = x[a + 2] - x[b + 2];
        shift(f.box, d);
        x[a] = x[b] + d[0]; x[a + 1] = x[b + 1] + d[1]; x[a + 2] = x[b + 2] + d[2];
      }
      if (big) {
        const c0 = mean3(x, big[0]);
        for (let k = 1; k < big.length; k++) {
          const c = mean3(x, big[k]);
          d[0] = c[0] - c0[0]; d[1] = c[1] - c0[1]; d[2] = c[2] - c0[2];
          shift(f.box, d);
          const m = [c0[0] + d[0] - c[0], c0[1] + d[1] - c[1], c0[2] + d[2] - c[2]];
          if (Math.abs(m[0]) + Math.abs(m[1]) + Math.abs(m[2]) > 1e-6) for (const i of big[k]) { x[3 * i] += m[0]; x[3 * i + 1] += m[1]; x[3 * i + 2] += m[2]; }
        }
      }
      return f;
    };
  }
  function mean3(x, idx, w) {
    let a = 0; let b = 0; let c = 0; let s = 0;
    for (let k = 0; k < idx.length; k++) { const i = 3 * idx[k]; const q = w ? w[k] : 1; a += q * x[i]; b += q * x[i + 1]; c += q * x[i + 2]; s += q; }
    return [a / s, b / s, c / s];
  }

  /* ---------- en iyi çakıştırma (birim dördey) ---------- */
  const K4 = new Float64Array(16); const V4 = new Float64Array(16);
  /** mob (xyz, idx) → ref (merkezlenmiş 3n) dönmesi. out.R 9 sayı, out.c merkez, döndürdüğü: RMSD. */
  function fit(ref, x, idx, out, w) {
    const n = idx.length;
    const c = mean3(x, idx, w);
    let g = 0; let W = 0;
    let xx = 0, xy = 0, xz = 0, yx = 0, yy = 0, yz = 0, zx = 0, zy = 0, zz = 0;
    for (let k = 0; k < n; k++) {
      const i = 3 * idx[k]; const q = w ? w[k] : 1;
      const a = x[i] - c[0]; const b = x[i + 1] - c[1]; const e = x[i + 2] - c[2];
      const p = ref[3 * k]; const r = ref[3 * k + 1]; const s = ref[3 * k + 2];
      g += q * (a * a + b * b + e * e + p * p + r * r + s * s); W += q;
      xx += q * a * p; xy += q * a * r; xz += q * a * s; yx += q * b * p; yy += q * b * r; yz += q * b * s; zx += q * e * p; zy += q * e * r; zz += q * e * s;
    }
    const m = [xx + yy + zz, yz - zy, zx - xz, xy - yx, xx - yy - zz, xy + yx, zx + xz, -xx + yy - zz, yz + zy, -xx - yy + zz];
    const A = K4; let t = 0;
    for (let i = 0; i < 4; i++) for (let j = i; j < 4; j++) { A[4 * i + j] = m[t]; A[4 * j + i] = m[t]; t++; }
    const V = V4; V.fill(0); V[0] = V[5] = V[10] = V[15] = 1;
    for (let sweep = 0; sweep < 30; sweep++) {
      let off = 0; for (let i = 0; i < 3; i++) for (let j = i + 1; j < 4; j++) off += A[4 * i + j] ** 2;
      if (off < 1e-20 * (g * g + 1e-30)) break;
      for (let i = 0; i < 3; i++) for (let j = i + 1; j < 4; j++) {
        const aij = A[4 * i + j];
        if (Math.abs(aij) < 1e-300) continue;
        const th = (A[5 * j] - A[5 * i]) / (2 * aij);
        const tt = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const cc = 1 / Math.sqrt(tt * tt + 1); const ss = tt * cc;
        for (let k = 0; k < 4; k++) { const u = A[4 * k + i]; const v = A[4 * k + j]; A[4 * k + i] = cc * u - ss * v; A[4 * k + j] = ss * u + cc * v; }
        for (let k = 0; k < 4; k++) { const u = A[4 * i + k]; const v = A[4 * j + k]; A[4 * i + k] = cc * u - ss * v; A[4 * j + k] = ss * u + cc * v; }
        for (let k = 0; k < 4; k++) { const u = V[4 * k + i]; const v = V[4 * k + j]; V[4 * k + i] = cc * u - ss * v; V[4 * k + j] = ss * u + cc * v; }
      }
    }
    let b = 0; for (let i = 1; i < 4; i++) if (A[5 * i] > A[5 * b]) b = i;
    if (out) {
      const [q0, q1, q2, q3] = [V[b], V[4 + b], V[8 + b], V[12 + b]];
      out.c = c;
      out.R = [q0 * q0 + q1 * q1 - q2 * q2 - q3 * q3, 2 * (q1 * q2 - q0 * q3), 2 * (q1 * q3 + q0 * q2), 2 * (q1 * q2 + q0 * q3), q0 * q0 - q1 * q1 + q2 * q2 - q3 * q3, 2 * (q2 * q3 - q0 * q1), 2 * (q1 * q3 - q0 * q2), 2 * (q2 * q3 + q0 * q1), q0 * q0 - q1 * q1 - q2 * q2 + q3 * q3];
    }
    return Math.sqrt(Math.max(0, (g - 2 * A[5 * b]) / W));
  }
  function centered(x, idx, w) {
    const c = mean3(x, idx, w); const r = new Float64Array(3 * idx.length);
    for (let k = 0; k < idx.length; k++) for (let j = 0; j < 3; j++) r[3 * k + j] = x[3 * idx[k] + j] - c[j];
    return { r, c };
  }
  const refXYZ = (top, ctx, what) => {
    if (ctx && ctx.ref) return ctx.ref;
    if (!top.hasXYZ) fail(`${what}: başvuru yapısı gerekli; topoloji dosyasında konum yok. Başvuru olarak bir kare seçin.`, 'E_REFERENCE');
    return Float32Array.from(top.atoms.flatMap((a) => [a.x, a.y, a.z]));
  };
  const masses = (top, idx) => Float64Array.from(idx, (i) => top.atoms[i].mass);
  const P = (d, k, v) => { const q = d.params && d.params[k]; const x = typeof v === 'number' ? Number(q == null || q === '' ? v : q) : q == null || q === '' ? v : q; if (typeof v === 'number' && !Number.isFinite(x)) fail(`${k}: sayı olmalı.`); return x; };
  const diff = (a, b, box) => { const d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; return box ? shift(box, d) : d; };

  const centerOf = (top, idx, d) => (idx.length === 1 ? (x) => [x[3 * idx[0]], x[3 * idx[0] + 1], x[3 * idx[0] + 2]] : P(d, 'center', 'mass') === 'mass' ? ((w) => (x) => mean3(x, idx, w))(masses(top, idx)) : (x) => mean3(x, idx));

  /** İki grubun atom çiftleri; aynı ya da komşu kalıntılar istenirse atlanır. */
  function pairs(top, A, B, skip) {
    const same = A.length === B.length && A.every((v, i) => v === B[i]);
    const out = [];
    const res = (i) => top.atoms[i];
    for (const i of A) for (const j of B) {
      if (i === j || (same && j < i)) continue;
      const a = res(i); const b = res(j);
      if (skip >= 0 && a.resn && b.resn && a.chain === b.chain && Math.abs(a.resi - b.resi) <= skip) continue;
      out.push(i, j);
      if (out.length > 2 * MAX_PAIRS) fail('Atom çifti sayısı çok fazla; seçimi daraltın (ör. "ve ağır" ya da "ad CA").', 'E_LIMIT');
    }
    if (!out.length) fail('Ölçülecek atom çifti kalmadı; seçimleri gözden geçirin.', 'E_SELECTION');
    return Int32Array.from(out);
  }
  function eachPair(pr, f, fn) {
    const x = f.xyz; const h = f.box; const d = [0, 0, 0];
    for (let k = 0; k < pr.length; k += 2) {
      const a = 3 * pr[k]; const b = 3 * pr[k + 1];
      d[0] = x[a] - x[b]; d[1] = x[a + 1] - x[b + 1]; d[2] = x[a + 2] - x[b + 2];
      if (h) shift(h, d);
      fn(Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]), k >> 1);
    }
  }
  const dihedral = (a, b, c, d, box) => {
    const u = diff(b, a, box); const v = diff(c, b, box); const w = diff(d, c, box);
    const p = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const q = [v[1] * w[2] - v[2] * w[1], v[2] * w[0] - v[0] * w[2], v[0] * w[1] - v[1] * w[0]];
    const m = Math.hypot(...v);
    return Math.atan2(m * (u[0] * q[0] + u[1] * q[1] + u[2] * q[2]), p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) * DEG;
  };

  /* ---------- tanımlar ---------- */
  const sel = (id, label, def = '', hint = '') => ({ id, label, def, hint });
  const CENTER = { id: 'center', label: 'Merkez', type: 'choice', def: 'mass', options: [['mass', 'Kütle merkezi'], ['geom', 'Geometrik merkez']] };
  const num = (id, label, def, min, max, step) => ({ id, label, type: 'number', def, min, max, step });
  const DEFS = [
    {
      id: 'rmsd', name: 'RMSD', group: 'Yapı', unit: 'Å', sels: [sel('a', 'Ölçülen atomlar', 'protein ve ad N+CA+C+O'), sel('fit', 'Hizalama atomları', '', 'boşsa ölçülen atomlar')],
      params: [{ id: 'ref', label: 'Başvuru', type: 'choice', def: 'top', options: [['top', 'Topolojideki yapı'], ['frame', 'Seçilen kare']] }, num('frame', 'Başvuru karesi', 1, 1)],
      about: 'Her kare önce hizalama atomlarıyla başvuruya çakıştırılır, sonra ölçülen atomların ortalama karesel sapması alınır.',
      make(top, d, ctx) {
        const A = resolve(top, d.sels.a, 'Ölçülen atomlar');
        const F = d.sels.fit && String(d.sels.fit).trim() ? resolve(top, d.sels.fit, 'Hizalama atomları') : A;
        if (F.length < 3) fail('Hizalama için en az üç atom gerekir.');
        const ref = refXYZ(top, ctx, 'RMSD');
        const rf = centered(ref, F);
        if (F === A || (F.length === A.length && F.every((v, i) => v === A[i]))) return { atoms: A, eval: (f) => fit(rf.r, f.xyz, F) };
        const ra = new Float64Array(3 * A.length); for (let k = 0; k < A.length; k++) for (let j = 0; j < 3; j++) ra[3 * k + j] = ref[3 * A[k] + j] - rf.c[j];
        const o = {};
        return {
          atoms: Int32Array.from(new Set([...A, ...F])),
          eval(f) {
            fit(rf.r, f.xyz, F, o);
            const { R, c } = o; const x = f.xyz; let s = 0;
            for (let k = 0; k < A.length; k++) {
              const i = 3 * A[k]; const p = x[i] - c[0]; const q = x[i + 1] - c[1]; const r = x[i + 2] - c[2];
              s += (R[0] * p + R[1] * q + R[2] * r - ra[3 * k]) ** 2 + (R[3] * p + R[4] * q + R[5] * r - ra[3 * k + 1]) ** 2 + (R[6] * p + R[7] * q + R[8] * r - ra[3 * k + 2]) ** 2;
            }
            return Math.sqrt(s / A.length);
          },
        };
      },
    },
    {
      id: 'rg', name: 'Dönme yarıçapı', short: 'Rg', group: 'Yapı', unit: 'Å', sels: [sel('a', 'Atomlar', 'protein')], params: [{ ...CENTER, label: 'Ağırlık', options: [['mass', 'Kütle'], ['geom', 'Eşit']] }],
      about: 'Atomların ağırlıklı merkeze uzaklıklarının karesel ortalaması.',
      make(top, d) {
        const A = resolve(top, d.sels.a, 'Atomlar'); const w = P(d, 'center', 'mass') === 'mass' ? masses(top, A) : Float64Array.from(A, () => 1); const W = w.reduce((s, v) => s + v, 0);
        return { atoms: A, eval(f) { const c = mean3(f.xyz, A, w); let s = 0; for (let k = 0; k < A.length; k++) { const i = 3 * A[k]; s += w[k] * ((f.xyz[i] - c[0]) ** 2 + (f.xyz[i + 1] - c[1]) ** 2 + (f.xyz[i + 2] - c[2]) ** 2); } return Math.sqrt(s / W); } };
      },
    },
    {
      id: 'distance', name: 'Uzaklık', group: 'Uzaklık', unit: 'Å', sels: [sel('a', '1. grup'), sel('b', '2. grup')], params: [CENTER],
      about: 'İki grubun merkezleri arasındaki uzaklık. Tek atom seçilirse atom uzaklığıdır.',
      make(top, d) { const A = resolve(top, d.sels.a, '1. grup'); const B = resolve(top, d.sels.b, '2. grup'); const a = centerOf(top, A, d); const b = centerOf(top, B, d); return { atoms: Int32Array.from(new Set([...A, ...B])), eval: (f) => Math.hypot(...diff(a(f.xyz), b(f.xyz), f.box)) }; },
    },
    {
      id: 'mindist', name: 'En kısa uzaklık', group: 'Uzaklık', unit: 'Å', sels: [sel('a', '1. grup'), sel('b', '2. grup')], params: [],
      about: 'İki grubun atomları arasındaki en kısa uzaklık.',
      make(top, d) { const A = resolve(top, d.sels.a, '1. grup'); const B = resolve(top, d.sels.b, '2. grup'); const pr = pairs(top, A, B, -1); return { atoms: Int32Array.from(new Set([...A, ...B])), eval(f) { let m = Infinity; eachPair(pr, f, (r) => { if (r < m) m = r; }); return m; } }; },
    },
    {
      id: 'ligdist', name: 'Ligand – protein uzaklığı', group: 'Uzaklık', unit: 'Å', sels: [sel('a', 'Ligand', 'ligand'), sel('b', 'Cep atomları', '', 'ör. "kalıntı 80-120 ve ad CA"')], params: [CENTER],
      about: 'Ligandın merkezi ile seçilen cep atomlarının merkezi arasındaki uzaklık.',
      make: (top, d) => byId('distance').make(top, d),
    },
    {
      id: 'angle', name: 'Açı', group: 'Açı', unit: '°', range: [0, 180], sels: [sel('a', '1. atom ya da grup'), sel('b', 'Köşe'), sel('c', '3. atom ya da grup')], params: [CENTER],
      about: 'Köşedeki açı; gruplarda merkezler kullanılır.',
      make(top, d) {
        const S = ['a', 'b', 'c'].map((k, i) => resolve(top, d.sels[k], ['1. grup', 'Köşe', '3. grup'][i])); const [a, b, c] = S.map((s) => centerOf(top, s, d));
        return { atoms: Int32Array.from(new Set(S.flatMap((s) => [...s]))), eval(f) { const q = b(f.xyz); const u = diff(a(f.xyz), q, f.box); const v = diff(c(f.xyz), q, f.box); return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v))))) * DEG; } };
      },
    },
    {
      id: 'dihedral', name: 'Burulma açısı', group: 'Açı', unit: '°', periodic: [-180, 180], sels: [sel('a', '1. atom ya da grup'), sel('b', '2.'), sel('c', '3.'), sel('d', '4.')], params: [CENTER],
      about: 'Dört noktanın burulma açısı, −180° ile 180° arasında periyodik.',
      make(top, d) { const S = ['a', 'b', 'c', 'd'].map((k, i) => resolve(top, d.sels[k], `${i + 1}. atom`)); const [a, b, c, e] = S.map((s) => centerOf(top, s, d)); return { atoms: Int32Array.from(new Set(S.flatMap((s) => [...s]))), eval: (f) => dihedral(a(f.xyz), b(f.xyz), c(f.xyz), e(f.xyz), f.box) }; },
    },
    {
      id: 'contacts', name: 'Temas sayısı', group: 'Temas', unit: '', sels: [sel('a', '1. grup', 'protein ve ağır'), sel('b', '2. grup', 'ligand ve ağır')], params: [num('cut', 'Kesme (Å)', 4.5, 1, 20, 0.1), num('skip', 'Atlanan komşu kalıntı', 0, -1, 10, 1)],
      about: 'Kesme uzaklığından yakın atom çiftlerinin sayısı. Aynı zincirde seçilen sayıdan yakın kalıntılar sayılmaz.',
      make(top, d) { const A = resolve(top, d.sels.a, '1. grup'); const B = resolve(top, d.sels.b, '2. grup'); const c = P(d, 'cut', 4.5); const pr = pairs(top, A, B, P(d, 'skip', 0)); return { atoms: Int32Array.from(new Set([...A, ...B])), eval(f) { let n = 0; eachPair(pr, f, (r) => { if (r < c) n++; }); return n; } }; },
    },
    {
      id: 'native', name: 'Doğal temas oranı', short: 'Q', group: 'Temas', unit: '', range: [0, 1], sels: [sel('a', '1. grup', 'protein ve ağır'), sel('b', '2. grup', 'protein ve ağır')],
      params: [num('cut', 'Başvuruda kesme (Å)', 4.5, 1, 20, 0.1), num('skip', 'Atlanan komşu kalıntı', 3, -1, 10, 1), num('beta', 'Yumuşaklık β (1/Å)', 5, 0.1, 50, 0.1), num('lambda', 'Esneme λ', 1.8, 1, 3, 0.05), { id: 'ref', label: 'Başvuru', type: 'choice', def: 'top', options: [['top', 'Topolojideki yapı'], ['frame', 'Seçilen kare']] }, num('frame', 'Başvuru karesi', 1, 1)],
      about: 'Başvuru yapısındaki temasların korunma payı: Q = ortalama 1 / (1 + exp(β (r − λ r₀))). İki durumlu sistemde açık ve kapalı başvurularla iki ayrı Q tanımlanabilir.',
      make(top, d, ctx) {
        const A = resolve(top, d.sels.a, '1. grup'); const B = resolve(top, d.sels.b, '2. grup'); const ref = refXYZ(top, ctx, 'Doğal temas'); const c = P(d, 'cut', 4.5);
        const all = pairs(top, A, B, P(d, 'skip', 3)); const keep = []; const r0 = [];
        eachPair(all, { xyz: ref, box: null }, (r, k) => { if (r < c) { keep.push(all[2 * k], all[2 * k + 1]); r0.push(r); } });
        if (!keep.length) fail('Başvuru yapısında kesme uzaklığından yakın temas yok; kesmeyi büyütün.');
        const pr = Int32Array.from(keep); const be = P(d, 'beta', 5); const la = P(d, 'lambda', 1.8);
        return { atoms: Int32Array.from(new Set(keep)), note: `${r0.length} doğal temas`, eval(f) { let s = 0; eachPair(pr, f, (r, k) => { s += 1 / (1 + Math.exp(be * (r - la * r0[k]))); }); return s / r0.length; } };
      },
    },
    {
      id: 'coordination', name: 'Koordinasyon sayısı', group: 'Temas', unit: '', sels: [sel('a', 'Merkez atomlar'), sel('b', 'Çevre atomlar')], params: [num('r0', 'r₀ (Å)', 3, 0.5, 20, 0.1), num('n', 'n', 6, 2, 30, 1), num('m', 'm', 12, 4, 60, 1)],
      about: 'Yumuşak anahtar fonksiyonu: s = Σ (1 − (r/r₀)ⁿ) / (1 − (r/r₀)ᵐ).',
      make(top, d) {
        const A = resolve(top, d.sels.a, 'Merkez atomlar'); const B = resolve(top, d.sels.b, 'Çevre atomlar'); const r0 = P(d, 'r0', 3); const n = P(d, 'n', 6); const m = P(d, 'm', 12);
        if (!(m > n) || !(n > 0) || !(r0 > 0)) fail('Anahtar fonksiyonunda m > n > 0 ve r₀ > 0 olmalı.');
        const pr = pairs(top, A, B, -1);
        return { atoms: Int32Array.from(new Set([...A, ...B])), eval(f) { let s = 0; eachPair(pr, f, (r) => { const q = r / r0; s += Math.abs(q - 1) < 1e-6 ? n / m : (1 - q ** n) / (1 - q ** m); }); return s; } };
      },
    },
    {
      id: 'hbonds', name: 'Hidrojen bağı sayısı', group: 'Temas', unit: '', sels: [sel('a', '1. grup', 'protein'), sel('b', '2. grup', 'ligand')], params: [num('cut', 'Verici–alıcı uzaklığı (Å)', 3.5, 2, 6, 0.1), num('angle', 'En küçük D–H···A açısı (°)', 150, 90, 180, 1)],
      about: 'N, O ya da S üstünde hidrojen taşıyan verici ile N, O, S alıcısı arasında; uzaklık ve açı ölçütü birlikte sağlanmalı. Her iki yön sayılır.',
      make(top, d) {
        const A = resolve(top, d.sels.a, '1. grup'); const B = resolve(top, d.sels.b, '2. grup');
        const pol = (i) => ['N', 'O', 'S'].includes(top.atoms[i].elem);
        const hs = (i) => top.atoms[i].bonds.filter((j) => top.atoms[j].elem === 'H');
        if (!top.atoms.some((a) => a.elem === 'H')) fail('Yapıda hidrojen atomu yok; hidrojen bağı açıyla ölçülemez. Hidrojenli topoloji seçin ya da temas sayısı kullanın.');
        if (!top.bonds.length) fail('Topolojide bağ bilgisi yok; hidrojenin hangi atoma bağlı olduğu bilinmiyor. PSF, PRMTOP ya da konumlu bir topoloji seçin.');
        const same = A.length === B.length && A.every((v, i) => v === B[i]);
        const tri = [];
        const add = (D, C) => { for (const i of D) { if (!pol(i)) continue; const h = hs(i); if (h.length) for (const j of C) if (j !== i && pol(j) && !top.atoms[i].bonds.includes(j)) { for (const k of h) tri.push(i, k, j); if (tri.length > 3 * MAX_PAIRS) fail('Verici–alıcı çifti sayısı çok fazla; seçimi daraltın.', 'E_LIMIT'); } } };
        add(A, B); if (!same) add(B, A);
        if (!tri.length) fail('Seçimlerde verici–alıcı çifti yok.', 'E_SELECTION');
        const T = Int32Array.from(tri); const c = P(d, 'cut', 3.5); const cos = Math.cos(P(d, 'angle', 150) / DEG);
        const at = (x, i) => [x[3 * i], x[3 * i + 1], x[3 * i + 2]];
        return {
          atoms: Int32Array.from(new Set([...A, ...B])), note: `${T.length / 3} olası çift`,
          eval(f) {
            let n = 0; const x = f.xyz;
            for (let k = 0; k < T.length; k += 3) {
              const D = at(x, T[k]); const X = at(x, T[k + 2]); const r = diff(D, X, f.box);
              if (r[0] * r[0] + r[1] * r[1] + r[2] * r[2] > c * c) continue;
              const H = at(x, T[k + 1]); const u = diff(D, H, f.box); const v = diff(X, H, f.box);
              if ((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v)) <= cos) n++;
            }
            return n;
          },
        };
      },
    },
    {
      id: 'path_s', name: 'Yol değişkeni: ilerleme s', short: 's', group: 'Yol', unit: '', sels: [sel('a', 'Ölçülen atomlar', 'protein ve ad N+CA+C+O')], params: [{ id: 'frames', label: 'Başvuru kareleri', type: 'text', def: '', hint: 'ör. 1, 250, 500, 750, 1000' }, num('lambda', 'λ (1/Å²; 0 = otomatik)', 0, 0, 1e4, 0.1)], path: true,
      about: 'Başvuru yapılarının sırası üzerinde ilerleme: s = Σ i·exp(−λ dᵢ) / Σ exp(−λ dᵢ), dᵢ = başvuru i ile ortalama karesel sapma.',
      make: (top, d, ctx) => pathCV(top, d, ctx, 's'),
    },
    {
      id: 'path_z', name: 'Yol değişkeni: uzaklık z', short: 'z', group: 'Yol', unit: 'Å²', sels: [sel('a', 'Ölçülen atomlar', 'protein ve ad N+CA+C+O')], params: [{ id: 'frames', label: 'Başvuru kareleri', type: 'text', def: '', hint: 'ör. 1, 250, 500, 750, 1000' }, num('lambda', 'λ (1/Å²; 0 = otomatik)', 0, 0, 1e4, 0.1)], path: true,
      about: 'Yoldan sapma: z = −(1/λ) ln Σ exp(−λ dᵢ).',
      make: (top, d, ctx) => pathCV(top, d, ctx, 'z'),
    },
    {
      id: 'pca', name: 'Temel bileşen (PCA)', short: 'PC', group: 'Boyut indirgeme', unit: '', projection: true, sels: [sel('a', 'Atomlar', 'ad CA')], params: [{ id: 'features', label: 'Girdi', type: 'choice', def: 'cart', options: [['cart', 'Hizalanmış konumlar'], ['tors', 'Omurga burulmaları (sin, cos)'], ['dist', 'Atom çifti uzaklıkları']] }, num('component', 'Bileşen', 1, 1, 10, 1)],
      about: 'En büyük varyanslı yönlere izdüşüm. Boyut indirgemedir, tek başına serbest enerji vermez; yüzey, izdüşümün olasılığından kestirilir.',
    },
    {
      id: 'tica', name: 'Zaman gecikmeli bileşen (TICA)', short: 'tIC', group: 'Boyut indirgeme', unit: '', projection: true, sels: [sel('a', 'Atomlar', 'ad CA')], params: [{ id: 'features', label: 'Girdi', type: 'choice', def: 'tors', options: [['tors', 'Omurga burulmaları (sin, cos)'], ['dist', 'Atom çifti uzaklıkları'], ['cart', 'Hizalanmış konumlar']] }, num('component', 'Bileşen', 1, 1, 10, 1), num('lag', 'Gecikme (kare)', 10, 1, 1e6, 1)],
      about: 'En yavaş değişen doğrusal bileşimlere izdüşüm. Zamanca sıralı, yansız yörünge ister.',
    },
    { id: 'column', name: 'Dosyadaki sütun', group: 'Kullanıcı', unit: '', sels: [], params: [{ id: 'field', label: 'Sütun', type: 'field', def: '' }, { id: 'unit', label: 'Birim', type: 'text', def: '' }, { id: 'period', label: 'Periyot', type: 'choice', def: '', options: [['', 'Yok'], ['rad', '−π … π'], ['deg', '−180 … 180']] }], external: true, about: 'Yüklenen sütunlu dosyadan (COLVAR, xvg, CSV) okunur; satır sayısı kare sayısıyla aynı olmalıdır.' },
    { id: 'expression', name: 'Kullanıcı formülü', group: 'Kullanıcı', unit: '', sels: [], params: [{ id: 'expr', label: 'Formül', type: 'text', def: 'cv1 - cv2', hint: 'cv1, cv2 … tanımlı değişkenler; + − * / ^, sin cos sqrt exp ln abs min max' }, { id: 'unit', label: 'Birim', type: 'text', def: '' }], expression: true, about: 'Öbür değişkenlerden aritmetik bileşim. Yalnız sayılar ve listedeki fonksiyonlar kabul edilir.' },
  ];
  const byId = (id) => DEFS.find((x) => x.id === id) || fail(`Bilinmeyen değişken türü: ${id}`);
  function register(def) {
    if (!def || !/^[a-z][a-z0-9_]{1,30}$/.test(def.id || '') || typeof def.make !== 'function' || !def.name) fail('Değişken tanımında kimlik, ad ve make fonksiyonu olmalı.');
    if (DEFS.some((x) => x.id === def.id)) fail(`Bu kimlik zaten var: ${def.id}`);
    DEFS.push({ group: 'Kullanıcı', unit: '', sels: [], params: [], about: '', ...def });
  }

  /** Birim çevirisi: uzunluk nm istenirse 0,1 ile çarpılır. */
  function compile(top, d, ctx = {}) {
    const def = byId(d.type);
    if (!def.make) fail(`${def.name}: kare kare hesaplanmaz.`);
    const c = def.make(top, { ...d, sels: d.sels || {} }, ctx);
    const nm = ctx.length === 'nm' && /^Å/.test(def.unit);
    const k = nm ? (def.unit === 'Å²' ? 0.01 : 0.1) : 1;
    return { id: d.id, type: def.id, label: d.label || def.short || def.name, unit: nm ? def.unit.replace('Å', 'nm') : def.unit, periodic: def.periodic || null, range: def.range || null, atoms: c.atoms, note: c.note || null, eval: k === 1 ? c.eval : (f) => k * c.eval(f) };
  }

  /* ---------- yol değişkeni ---------- */
  function pathCV(top, d, ctx, which) {
    const A = resolve(top, d.sels.a, 'Ölçülen atomlar');
    const refs = ctx.refs;
    if (!refs || refs.length < 3) fail('Yol değişkeni için en az üç başvuru karesi verin (ör. "1, 250, 500").', 'E_REFERENCE');
    const R = refs.map((x) => centered(x, A).r);
    let la = P(d, 'lambda', 0);
    if (!(la > 0)) {
      let m = 0; const all = Int32Array.from({ length: A.length }, (_v, i) => i);
      for (let i = 1; i < R.length; i++) m += fit(R[i - 1], R[i], all) ** 2;
      m /= R.length - 1;
      if (!(m > 1e-6)) fail('Başvuru yapıları birbirinin aynısı.');
      la = 2.3 / m;
    }
    return {
      atoms: A, note: `λ = ${la.toPrecision(4)} 1/Å², ${R.length} başvuru`,
      eval(f) {
        const e = R.map((r) => -la * fit(r, f.xyz, A) ** 2);
        const m = Math.max(...e); let s = 0; let w = 0;
        e.forEach((v, i) => { const q = Math.exp(v - m); s += (i + 1) * q; w += q; });
        return which === 's' ? s / w : -(m + Math.log(w)) / la;
      },
    };
  }

  /* ---------- özellik dizileri ---------- */
  const resAtoms = (top) => { const m = new Map(); for (const a of top.atoms) { const k = `${a.chain}|${a.resi}|${a.resn}`; if (!m.has(k)) m.set(k, { key: k, chain: a.chain, resi: a.resi, resn: a.resn, at: {} }); const r = m.get(k); if (r.at[a.atom] == null) r.at[a.atom] = a.index; } return [...m.values()]; };
  /** Omurga (φ, ψ, ω), ilk yan zincir burulması (χ1) ve küçük moleküldeki dönebilen bağlar. */
  function torsions(top, { small = true } = {}) {
    const out = []; const R = resAtoms(top);
    const near = (i, j) => top.atoms[i].bonds.includes(j) || !top.bonds.length;
    R.forEach((r, k) => {
      const p = R[k - 1]; const n = R[k + 1]; const a = r.at; const tag = `${r.resn} ${r.resi}${r.chain ? `:${r.chain}` : ''}`;
      const put = (kind, l) => { if (l.every((x) => x != null)) out.push({ kind, label: `${kind} ${tag}`, atoms: l, res: r.key }); };
      if (a.N != null && a.CA != null && a.C != null) {
        const pc = p && p.at.C != null && near(p.at.C, a.N) ? p.at : null; const nn = n && n.at.N != null && near(n.at.N, a.C) ? n.at : null;
        if (pc) put('φ', [pc.C, a.N, a.CA, a.C]);
        if (nn) put('ψ', [a.N, a.CA, a.C, nn.N]);
        if (pc) put('ω', [pc.CA != null ? pc.CA : pc.CH3, pc.C, a.N, a.CA]);
        if (a.CB != null) { const g = ['CG', 'CG1', 'OG', 'OG1', 'SG'].map((x) => a[x]).find((x) => x != null); if (g != null) put('χ1', [a.N, a.CA, a.CB, g]); }
      }
    });
    if (small && !out.length && top.atoms.length <= 400) {
      const B = top.atoms.map((a) => a.bonds);
      const ring = (i, j) => { const q = [i]; const s = new Set([i]); while (q.length) { const u = q.pop(); for (const v of B[u]) { if ((u === i && v === j) || s.has(v)) continue; if (v === j) return true; s.add(v); q.push(v); } } return false; };
      for (const [i, j] of top.bonds) {
        if (top.atoms[i].elem === 'H' || top.atoms[j].elem === 'H' || B[i].length < 2 || B[j].length < 2 || ring(i, j)) continue;
        const pick = (c, o) => B[c].filter((x) => x !== o).sort((x, y) => (top.atoms[y].elem !== 'H') - (top.atoms[x].elem !== 'H') || top.atoms[y].mass - top.atoms[x].mass || x - y)[0];
        const a = pick(i, j); const b = pick(j, i);
        if (top.atoms[a].elem === 'H' && top.atoms[b].elem === 'H' && B[i].filter((x) => top.atoms[x].elem === 'H').length === 3) continue;
        const nm = (x) => (top.atoms[x].resn ? top.atoms[x].atom : `${top.atoms[x].elem}${x + 1}`);
        out.push({ kind: 'τ', label: `${nm(a)}–${nm(i)}–${nm(j)}–${nm(b)}`, atoms: [a, i, j, b] });
      }
    }
    return out;
  }

  /** PCA / TICA girdisi: { n, labels, fill(kare, out) }; konumlar sonradan hizalanır (cart). */
  function features(top, d, ctx = {}) {
    const kind = P(d, 'features', d.type === 'tica' ? 'tors' : 'cart');
    const A = resolve(top, d.sels.a, 'Atomlar');
    if (kind === 'cart') {
      if (A.length < 3) fail('Hizalama için en az üç atom gerekir.');
      if (3 * A.length > MAX_FEATURES) fail(`${A.length} atom çok fazla (en çok ${MAX_FEATURES / 3}); "ad CA" gibi dar bir seçim kullanın.`, 'E_LIMIT');
      const ref = ctx.ref || (top.hasXYZ ? refXYZ(top, ctx, 'PCA') : null);
      let r = ref ? centered(ref, A).r : null; const o = {};
      return {
        kind, n: 3 * A.length, atoms: A, labels: Array.from(A).flatMap((i) => ['x', 'y', 'z'].map((c) => `${top.atoms[i].atom}${top.atoms[i].resi || i + 1} ${c}`)),
        fill(f, out, at) {
          if (!r) r = centered(f.xyz, A).r;
          fit(r, f.xyz, A, o); const { R, c } = o;
          for (let k = 0; k < A.length; k++) { const i = 3 * A[k]; const p = f.xyz[i] - c[0]; const q = f.xyz[i + 1] - c[1]; const s = f.xyz[i + 2] - c[2]; out[at + 3 * k] = R[0] * p + R[1] * q + R[2] * s; out[at + 3 * k + 1] = R[3] * p + R[4] * q + R[5] * s; out[at + 3 * k + 2] = R[6] * p + R[7] * q + R[8] * s; }
        },
      };
    }
    if (kind === 'tors') {
      const on = new Set(A);
      const T = torsions(top).filter((t) => (t.kind === 'φ' || t.kind === 'ψ' || t.kind === 'τ') && t.atoms.slice(1, 3).some((i) => on.has(i)));
      if (!T.length) fail('Seçimde omurga burulması yok; başka bir girdi türü seçin.');
      if (2 * T.length > MAX_FEATURES) fail('Burulma sayısı çok fazla; seçimi daraltın.', 'E_LIMIT');
      const g = (x, i) => [x[3 * i], x[3 * i + 1], x[3 * i + 2]];
      return { kind, n: 2 * T.length, atoms: Int32Array.from(new Set(T.flatMap((t) => t.atoms))), labels: T.flatMap((t) => [`cos ${t.label}`, `sin ${t.label}`]), fill(f, out, at) { T.forEach((t, k) => { const v = dihedral(...t.atoms.map((i) => g(f.xyz, i)), f.box) / DEG; out[at + 2 * k] = Math.cos(v); out[at + 2 * k + 1] = Math.sin(v); }); } };
    }
    const pr = []; for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) { const a = top.atoms[A[i]]; const b = top.atoms[A[j]]; if (!(a.resn && a.chain === b.chain && Math.abs(a.resi - b.resi) < 3 && A.length > 8)) pr.push(A[i], A[j]); }
    if (!pr.length) fail('Uzaklık çifti kalmadı; daha çok atom seçin.');
    if (pr.length / 2 > MAX_FEATURES) fail(`${pr.length / 2} uzaklık çok fazla (en çok ${MAX_FEATURES}); seçimi daraltın.`, 'E_LIMIT');
    const Q = Int32Array.from(pr);
    return { kind, n: Q.length / 2, atoms: A, labels: Array.from({ length: Q.length / 2 }, (_v, k) => `${top.atoms[Q[2 * k]].atom}${top.atoms[Q[2 * k]].resi || Q[2 * k] + 1}–${top.atoms[Q[2 * k + 1]].atom}${top.atoms[Q[2 * k + 1]].resi || Q[2 * k + 1] + 1}`), fill(f, out, at) { eachPair(Q, f, (r, k) => { out[at + k] = r; }); } };
  }

  /* ---------- simetrik özdeğer (Householder + QL) ---------- */
  /** a: n×n simetrik (değişir). → { values (büyükten küçüğe), vectors[k] Float64Array } */
  function eigh(a, n, k = n) {
    const z = a; const d = new Float64Array(n); const e = new Float64Array(n);
    for (let i = n - 1; i > 0; i--) {
      const l = i - 1; let h = 0;
      if (l > 0) {
        let sc = 0; for (let q = 0; q <= l; q++) sc += Math.abs(z[i * n + q]);
        if (sc === 0) e[i] = z[i * n + l];
        else {
          for (let q = 0; q <= l; q++) { z[i * n + q] /= sc; h += z[i * n + q] ** 2; }
          let f = z[i * n + l]; const g = f >= 0 ? -Math.sqrt(h) : Math.sqrt(h);
          e[i] = sc * g; h -= f * g; z[i * n + l] = f - g; f = 0;
          for (let j = 0; j <= l; j++) { z[j * n + i] = z[i * n + j] / h; let s = 0; for (let q = 0; q <= j; q++) s += z[j * n + q] * z[i * n + q]; for (let q = j + 1; q <= l; q++) s += z[q * n + j] * z[i * n + q]; e[j] = s / h; f += e[j] * z[i * n + j]; }
          const hh = f / (h + h);
          for (let j = 0; j <= l; j++) { const u = z[i * n + j]; const v = e[j] - hh * u; e[j] = v; for (let q = 0; q <= j; q++) z[j * n + q] -= u * e[q] + v * z[i * n + q]; }
        }
      } else e[i] = z[i * n + l];
      d[i] = h;
    }
    d[0] = 0; e[0] = 0;
    for (let i = 0; i < n; i++) {
      if (d[i]) for (let j = 0; j < i; j++) { let g = 0; for (let q = 0; q < i; q++) g += z[i * n + q] * z[q * n + j]; for (let q = 0; q < i; q++) z[q * n + j] -= g * z[q * n + i]; }
      d[i] = z[i * n + i]; z[i * n + i] = 1; for (let j = 0; j < i; j++) { z[j * n + i] = 0; z[i * n + j] = 0; }
    }
    for (let i = 1; i < n; i++) e[i - 1] = e[i];
    e[n - 1] = 0;
    for (let l = 0; l < n; l++) {
      for (let it = 0; ; it++) {
        let m = l; for (; m < n - 1; m++) { const dd = Math.abs(d[m]) + Math.abs(d[m + 1]); if (Math.abs(e[m]) <= 2.3e-16 * dd) break; }
        if (m === l) break;
        if (it > 60) fail('Özdeğer hesabı yakınsamadı.');
        let g = (d[l + 1] - d[l]) / (2 * e[l]); let r = Math.hypot(g, 1);
        g = d[m] - d[l] + e[l] / (g + (g >= 0 ? r : -r));
        let s = 1; let c = 1; let p = 0; let i = m - 1;
        for (; i >= l; i--) {
          let f = s * e[i]; const b = c * e[i]; r = Math.hypot(f, g); e[i + 1] = r;
          if (r === 0) { d[i + 1] -= p; e[m] = 0; break; }
          s = f / r; c = g / r; g = d[i + 1] - p; r = (d[i] - g) * s + 2 * c * b; p = s * r; d[i + 1] = g + p; g = c * r - b;
          for (let q = 0; q < n; q++) { f = z[q * n + i + 1]; z[q * n + i + 1] = s * z[q * n + i] + c * f; z[q * n + i] = c * z[q * n + i] - s * f; }
        }
        if (r === 0 && i >= l) continue;
        d[l] -= p; e[l] = g; e[m] = 0;
      }
    }
    const ord = Array.from(d.keys()).sort((x, y) => d[y] - d[x]).slice(0, k);
    return { values: ord.map((i) => d[i]), vectors: ord.map((i) => { const v = new Float64Array(n); for (let q = 0; q < n; q++) v[q] = z[q * n + i]; return v; }), all: Float64Array.from(d).sort().reverse() };
  }
  /** İşaret: en büyük bileşen artı olsun (yinelenebilir sonuç). */
  const orient = (v) => { let b = 0; for (let i = 1; i < v.length; i++) if (Math.abs(v[i]) > Math.abs(v[b]) + 1e-12) b = i; if (v[b] < 0) for (let i = 0; i < v.length; i++) v[i] = -v[i]; return v; };
  function project(X, F, n, mean, vec) { const s = new Float64Array(F); for (let t = 0; t < F; t++) { let q = 0; const o = t * n; for (let i = 0; i < n; i++) q += (X[o + i] - mean[i]) * vec[i]; s[t] = q; } return s; }

  function pca(X, F, n, k = 3) {
    if (F < 3) fail('PCA için en az üç kare gerekir.');
    const mean = new Float64Array(n); for (let t = 0; t < F; t++) for (let i = 0; i < n; i++) mean[i] += X[t * n + i];
    for (let i = 0; i < n; i++) mean[i] /= F;
    const C = new Float64Array(n * n); const r = new Float64Array(n);
    for (let t = 0; t < F; t++) { for (let i = 0; i < n; i++) r[i] = X[t * n + i] - mean[i]; for (let i = 0; i < n; i++) { const a = r[i]; if (a) for (let j = i; j < n; j++) C[i * n + j] += a * r[j]; } }
    for (let i = 0; i < n; i++) for (let j = i; j < n; j++) { const v = C[i * n + j] / (F - 1); C[i * n + j] = v; C[j * n + i] = v; }
    let total = 0; for (let i = 0; i < n; i++) total += C[i * n + i];
    const E = eigh(C, n, Math.min(k, n));
    const vectors = E.vectors.map(orient);
    return { mean, vectors, values: E.values, explained: E.values.map((v) => (total > 0 ? v / total : 0)), proj: vectors.map((v) => project(X, F, n, mean, v)) };
  }

  /** Tersinir TICA: C₀ ve C_τ zaman yönü bakımından simetrik kurulur; gecikme kare cinsinden. */
  function tica(X, F, n, lag, k = 3, parts = null) {
    const L = Math.round(lag); const P0 = parts && parts.length ? parts : [0]; const at = [];
    P0.forEach((a, i) => { const e = i + 1 < P0.length ? P0[i + 1] : F; for (let t = a; t + L < e; t++) at.push(t); });
    const m = at.length;
    if (!(L >= 1) || m < 20) fail(`Gecikme (${lag} kare) yörüngeye göre çok uzun; ${F} kare var.`);
    const mean = new Float64Array(n);
    for (const t of at) for (let i = 0; i < n; i++) mean[i] += X[t * n + i] + X[(t + L) * n + i];
    for (let i = 0; i < n; i++) mean[i] /= 2 * m;
    const C0 = new Float64Array(n * n); const Ct = new Float64Array(n * n); const a = new Float64Array(n); const b = new Float64Array(n);
    for (const t of at) {
      for (let i = 0; i < n; i++) { a[i] = X[t * n + i] - mean[i]; b[i] = X[(t + L) * n + i] - mean[i]; }
      for (let i = 0; i < n; i++) { const p = a[i]; const q = b[i]; for (let j = i; j < n; j++) { C0[i * n + j] += p * a[j] + q * b[j]; Ct[i * n + j] += p * b[j] + q * a[j]; } }
    }
    for (let i = 0; i < n; i++) for (let j = i; j < n; j++) { const u = C0[i * n + j] / (2 * m); const v = Ct[i * n + j] / (2 * m); C0[i * n + j] = C0[j * n + i] = u; Ct[i * n + j] = Ct[j * n + i] = v; }
    const E = eigh(C0, n);
    const keep = E.values.map((v, i) => [v, i]).filter(([v]) => v > 1e-8 * E.values[0]).map((x) => x[1]); // doğrusal bağımlı özellikler atılır
    const r = keep.length;
    const W = keep.map((i) => { const s = 1 / Math.sqrt(E.values[i]); return E.vectors[i].map((v) => v * s); });
    const M = new Float64Array(r * r); const tmp = new Float64Array(n);
    for (let j = 0; j < r; j++) { for (let i = 0; i < n; i++) { let s = 0; for (let q = 0; q < n; q++) s += Ct[i * n + q] * W[j][q]; tmp[i] = s; } for (let i = 0; i <= j; i++) { let s = 0; for (let q = 0; q < n; q++) s += W[i][q] * tmp[q]; M[i * r + j] = M[j * r + i] = s; } }
    const S = eigh(M, r, Math.min(k, r));
    const vectors = S.vectors.map((u) => { const v = new Float64Array(n); for (let i = 0; i < r; i++) for (let q = 0; q < n; q++) v[q] += u[i] * W[i][q]; return orient(v); });
    return { mean, vectors, values: S.values, rank: r, timescales: S.values.map((v) => (v > 0 && v < 1 ? -L / Math.log(v) : null)), proj: vectors.map((v) => project(X, F, n, mean, v)) };
  }

  /* ---------- kullanıcı formülü ---------- */
  const FN = { sin: [1, Math.sin], cos: [1, Math.cos], tan: [1, Math.tan], sqrt: [1, Math.sqrt], exp: [1, Math.exp], ln: [1, Math.log], log10: [1, Math.log10], abs: [1, Math.abs], rad: [1, (v) => v / DEG], deg: [1, (v) => v * DEG], min: [2, Math.min], max: [2, Math.max], atan2: [2, Math.atan2] };
  /** → fn(sayılar dizisi) ; names: geçerli değişken adları. Metin hiçbir zaman kod olarak çalıştırılmaz. */
  function expression(text, names) {
    const s = String(text || '').replace(/−/g, '-').replace(/·|×/g, '*');
    if (!s.trim()) fail('Formül boş.');
    if (s.length > 400) fail('Formül çok uzun.');
    const tk = s.match(/\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+|[A-Za-z_][A-Za-z0-9_]*|[-+*/^(),;]|\S/g) || [];
    let p = 0; const used = new Set();
    const bad = (t) => fail(t === ',' ? 'Formülde ondalık için nokta kullanın (1.5); virgül yalnız min, max ve atan2 değerlerini ayırır.' : `Formülde anlaşılmayan parça: "${t == null ? 'sonu eksik' : t}".`);
    const eat = (t) => { if (tk[p] !== t) bad(tk[p]); p++; };
    function atom() {
      const t = tk[p++];
      if (t == null) bad();
      if (/^[\d.]/.test(t)) { const v = Number(t); if (!Number.isFinite(v)) bad(t); return () => v; }
      if (t === '(') { const e = sum(); eat(')'); return e; }
      if (t === '-') { const e = pow(); return (v) => -e(v); }
      if (t === '+') return pow();
      if (!/^[A-Za-z_]/.test(t)) bad(t);
      if (t === 'pi') return () => Math.PI;
      if (tk[p] === '(') {
        const f = Object.prototype.hasOwnProperty.call(FN, t) ? FN[t] : null;
        if (!f) bad(t);
        p++; const args = [sum()];
        while (tk[p] === ',' || tk[p] === ';') { p++; args.push(sum()); }
        eat(')');
        if (args.length !== f[0]) fail(`"${t}" fonksiyonu ${f[0]} değer ister.`);
        return f[0] === 1 ? (v) => f[1](args[0](v)) : (v) => f[1](args[0](v), args[1](v));
      }
      const i = names.indexOf(t);
      if (i < 0) bad(t);
      used.add(i);
      return (v) => v[i];
    }
    function pow() { const a = atom(); if (tk[p] === '^') { p++; const b = pow(); return (v) => a(v) ** b(v); } return a; }
    function mul() { let a = pow(); while (tk[p] === '*' || tk[p] === '/') { const o = tk[p++]; const l = a; const r = pow(); a = o === '*' ? (v) => l(v) * r(v) : (v) => l(v) / r(v); } return a; }
    function sum() { let a = mul(); while (tk[p] === '+' || tk[p] === '-') { const o = tk[p++]; const l = a; const r = mul(); a = o === '+' ? (v) => l(v) + r(v) : (v) => l(v) - r(v); } return a; }
    const f = sum();
    if (p < tk.length) bad(tk[p]);
    return Object.assign(f, { uses: [...used] });
  }

  /** Periyodik farkı en kısa yoldan alır. */
  const wrap = (d, per) => (per ? d - (per[1] - per[0]) * Math.round(d / (per[1] - per[0])) : d);
  /** Dairesel ortalama (periyodik) ya da düz ortalama; ağırlıklı. */
  function mean(y, per, w) {
    if (!per) { let s = 0; let q = 0; for (let i = 0; i < y.length; i++) { const k = w ? w[i] : 1; s += k * y[i]; q += k; } return s / q; }
    const L = per[1] - per[0]; let a = 0; let b = 0;
    for (let i = 0; i < y.length; i++) { const k = w ? w[i] : 1; const t = ((y[i] - per[0]) / L) * 2 * Math.PI; a += k * Math.cos(t); b += k * Math.sin(t); }
    const t = Math.atan2(b, a) / (2 * Math.PI);
    return per[0] + L * (t < 0 ? t + 1 : t);
  }

  M3D.FelCV = { DEFS, byId, register, resolve, compile, unwrapper, fit, centered, mean3, pairs, dihedral, torsions, features, eigh, pca, tica, expression, wrap, mean, MAX_FEATURES };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.FelCV;
})(typeof window !== 'undefined' ? window : globalThis);
