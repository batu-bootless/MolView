/*
 * Çözücü kutusu: çözünen molekülün çevresini hedef yoğunlukta çözücüyle doldurur, iyon ekler.
 *
 * Kutu dik açılıdır ve periyodiktir; çakışma denetimi en yakın görüntüye göre yapılır. Yerleştirme
 * belirlenimcidir: aynı tohum aynı kutuyu verir.
 *
 * Molekül sayısı: N = ρ·V·N_A/M. ρ g/cm³, V Å³ alınırsa N = ρ · V · 0,602214 / M olur
 * (1 g/cm³ = 0,602214 Da/Å³).
 *
 * Saf hesap: DOM yok, ağ yok (tests/unit/solvent-box.test.js).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const AMU_PER_CM3 = 0.6022140762;              // 1 g/cm³ → Da/Å³
  const MAX_ATOMS = 20000;

  /** Yaygın çözücüler: yoğunluk 25 °C, g/cm³; kütle g/mol. */
  const SOLVENTS = [
    { key: 'su', name: 'Su', smiles: 'O', density: 0.997, mass: 18.015, eps: 78.4 },
    { key: 'metanol', name: 'Metanol', smiles: 'CO', density: 0.791, mass: 32.042, eps: 32.6 },
    { key: 'etanol', name: 'Etanol', smiles: 'CCO', density: 0.789, mass: 46.069, eps: 24.5 },
    { key: 'asetonitril', name: 'Asetonitril', smiles: 'CC#N', density: 0.786, mass: 41.053, eps: 35.7 },
    { key: 'aseton', name: 'Aseton', smiles: 'CC(C)=O', density: 0.784, mass: 58.080, eps: 20.5 },
    { key: 'dmso', name: 'Dimetil sülfoksit', smiles: 'CS(C)=O', density: 1.100, mass: 78.133, eps: 46.8 },
    { key: 'dmf', name: 'Dimetilformamit', smiles: 'CN(C)C=O', density: 0.944, mass: 73.095, eps: 37.2 },
    { key: 'thf', name: 'Tetrahidrofuran', smiles: 'C1CCOC1', density: 0.889, mass: 72.107, eps: 7.4 },
    { key: 'diklorometan', name: 'Diklorometan', smiles: 'ClCCl', density: 1.326, mass: 84.933, eps: 8.9 },
    { key: 'kloroform', name: 'Kloroform', smiles: 'ClC(Cl)Cl', density: 1.489, mass: 119.378, eps: 4.7 },
    { key: 'toluen', name: 'Toluen', smiles: 'Cc1ccccc1', density: 0.865, mass: 92.141, eps: 2.4 },
    { key: 'benzen', name: 'Benzen', smiles: 'c1ccccc1', density: 0.874, mass: 78.114, eps: 2.3 },
    { key: 'hekzan', name: 'n-Hekzan', smiles: 'CCCCCC', density: 0.655, mass: 86.178, eps: 1.9 },
    { key: 'siklohekzan', name: 'Siklohekzan', smiles: 'C1CCCCC1', density: 0.779, mass: 84.162, eps: 2.0 },
    { key: 'dietil-eter', name: 'Dietil eter', smiles: 'CCOCC', density: 0.713, mass: 74.123, eps: 4.2 },
    { key: 'etil-asetat', name: 'Etil asetat', smiles: 'CCOC(C)=O', density: 0.902, mass: 88.106, eps: 6.0 },
    { key: 'dioksan', name: '1,4-Dioksan', smiles: 'C1COCCO1', density: 1.033, mass: 88.106, eps: 2.2 },
    { key: 'asetik-asit', name: 'Asetik asit', smiles: 'CC(O)=O', density: 1.049, mass: 60.052, eps: 6.2 },
    { key: 'piridin', name: 'Piridin', smiles: 'c1ccncc1', density: 0.982, mass: 79.102, eps: 12.4 },
    { key: 'nitrometan', name: 'Nitrometan', smiles: 'C[N+](=O)[O-]', density: 1.137, mass: 61.040, eps: 36.6 },
  ];
  const solvent = (k) => SOLVENTS.find((s) => s.key === k || s.name === k) || null;

  /** Yaygın iyonlar (tek atomlu). */
  const IONS = [
    { key: 'Na+', el: 'Na', charge: 1, name: 'Sodyum' },
    { key: 'K+', el: 'K', charge: 1, name: 'Potasyum' },
    { key: 'Li+', el: 'Li', charge: 1, name: 'Lityum' },
    { key: 'Ca2+', el: 'Ca', charge: 2, name: 'Kalsiyum' },
    { key: 'Mg2+', el: 'Mg', charge: 2, name: 'Magnezyum' },
    { key: 'Cl-', el: 'Cl', charge: -1, name: 'Klorür' },
    { key: 'Br-', el: 'Br', charge: -1, name: 'Bromür' },
    { key: 'I-', el: 'I', charge: -1, name: 'İyodür' },
  ];

  const VDW = { H: 1.10, C: 1.70, N: 1.55, O: 1.52, F: 1.47, P: 1.80, S: 1.80, Cl: 1.75, Br: 1.85, I: 1.98, Si: 2.10, B: 1.92, Na: 2.27, K: 2.75, Li: 1.82, Ca: 2.31, Mg: 1.73 };
  const vdw = (el) => VDW[el] || 1.80;

  function rng(seed) {
    let s = (Math.round(Number(seed) || 0) % 2147483647) || 11;
    if (s < 0) s += 2147483646;
    return () => { s = (s * 48271) % 2147483647; return (s - 1) / 2147483646; };
  }

  const at = (a) => (Array.isArray(a) ? { el: a[0], x: a[1], y: a[2], z: a[3] } : { el: a.el || a.elem, x: a.x, y: a.y, z: a.z });
  const list = (m) => ((m && m.atoms ? m.atoms : m) || []).map(at);

  /** Molekülün ağırlık merkezi (atom sayısına göre). */
  function centroid(atoms) {
    const n = atoms.length || 1;
    return atoms.reduce((s, a) => [s[0] + a.x / n, s[1] + a.y / n, s[2] + a.z / n], [0, 0, 0]);
  }

  /** Rastgele dönme (birim dörtlü); r: 0–1 üreten işlev. */
  function rotation(r) {
    const u1 = r(); const u2 = r(); const u3 = r();
    const s1 = Math.sqrt(1 - u1); const s2 = Math.sqrt(u1);
    const q = [s1 * Math.sin(2 * Math.PI * u2), s1 * Math.cos(2 * Math.PI * u2), s2 * Math.sin(2 * Math.PI * u3), s2 * Math.cos(2 * Math.PI * u3)];
    const [x, y, z, w] = q;
    return [
      [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
      [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
      [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ];
  }
  const apply = (R, v) => [R[0][0] * v[0] + R[0][1] * v[1] + R[0][2] * v[2], R[1][0] * v[0] + R[1][1] * v[1] + R[1][2] * v[2], R[2][0] * v[0] + R[2][1] * v[1] + R[2][2] * v[2]];

  /** Hedef yoğunluk ve hacimden molekül sayısı. */
  function count({ density, mass, volume }) {
    const d = Number(density); const m = Number(mass); const v = Number(volume);
    if (!(d > 0) || !(m > 0) || !(v > 0)) throw new Error('Yoğunluk, kütle ve hacim pozitif olmalı');
    return Math.max(0, Math.round((d * v * AMU_PER_CM3) / m));
  }

  /** Çözünenin kapladığı yere göre kutu ölçüleri (Å). */
  function boxFor(solute, o = {}) {
    const pad = Number(o.padding ?? 10);
    const atoms = list(solute);
    if (!atoms.length) return [2 * pad, 2 * pad, 2 * pad];
    const lo = [0, 1, 2].map((k) => Math.min(...atoms.map((a) => [a.x, a.y, a.z][k] - vdw(a.el))));
    const hi = [0, 1, 2].map((k) => Math.max(...atoms.map((a) => [a.x, a.y, a.z][k] + vdw(a.el))));
    const size = [0, 1, 2].map((k) => hi[k] - lo[k] + 2 * pad);
    return o.cubic === false ? size : size.map(() => Math.max(...size));
  }

  /**
   * Kutuyu doldurur.
   *  solute: çözünen (atom listesi; boş olabilir), solventMol: çözücü molekülünün atomları,
   *  box: [a, b, c] Å ya da yok (çözünene göre hesaplanır), target: molekül sayısı
   *  (yoksa density + mass'tan bulunur), ions: [{el, charge, n}], minDist: çakışma payı (0–1 arası
   *  van der Waals çarpanı), seed: tohum.
   */
  function fill(o = {}) {
    const solute = list(o.solute || []);
    const mol = list(o.solventMol || []);
    if (!mol.length) throw new Error('Çözücü molekülünün geometrisi gerekli');
    const box = (o.box && o.box.length === 3 ? o.box : boxFor(solute, o)).map((x) => Number(x));
    if (!box.every((x) => x > 1)) throw new Error('Kutu ölçüleri geçersiz');
    const V = box[0] * box[1] * box[2];
    const target = o.target != null ? Math.max(0, Math.round(Number(o.target))) : count({ density: o.density, mass: o.mass, volume: V });
    const scale = Math.min(1, Math.max(0.2, Number(o.minDist ?? 0.62)));   // van der Waals çarpanı
    const r = rng(o.seed ?? 11);
    const ions = (o.ions || []).flatMap((x) => Array.from({ length: Math.max(0, Math.round(x.n || 0)) }, () => ({ el: x.el, charge: x.charge || 0 })));

    // çözüneni kutunun ortasına taşı
    const c0 = centroid(solute);
    const mid = [box[0] / 2, box[1] / 2, box[2] / 2];
    const placed = solute.map((a) => ({ el: a.el, x: a.x - c0[0] + mid[0], y: a.y - c0[1] + mid[1], z: a.z - c0[2] + mid[2], part: 'çözünen' }));

    // hücre listesi (en yakın görüntüye göre çakışma denetimi)
    const cut = 4.0;
    const nc = box.map((L) => Math.max(1, Math.floor(L / cut)));
    const cell = new Map();
    const idx = (p) => {
      const i = [0, 1, 2].map((k) => ((Math.floor((p[k] / box[k]) * nc[k]) % nc[k]) + nc[k]) % nc[k]);
      return `${i[0]},${i[1]},${i[2]}`;
    };
    const push = (a) => { const k = idx([a.x, a.y, a.z]); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(a); };
    for (const a of placed) push(a);
    const near = (p) => {
      const out = [];
      const i0 = [0, 1, 2].map((k) => Math.floor((p[k] / box[k]) * nc[k]));
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const i = [i0[0] + dx, i0[1] + dy, i0[2] + dz].map((v, k) => ((v % nc[k]) + nc[k]) % nc[k]);
        const l = cell.get(`${i[0]},${i[1]},${i[2]}`);
        if (l) out.push(...l);
      }
      return out;
    };
    const image = (d, L) => d - L * Math.round(d / L);
    const clash = (p, el) => {
      for (const b of near(p)) {
        const dx = image(p[0] - b.x, box[0]); const dy = image(p[1] - b.y, box[1]); const dz = image(p[2] - b.z, box[2]);
        const d2 = dx * dx + dy * dy + dz * dz;
        const lim = scale * (vdw(el) + vdw(b.el));
        if (d2 < lim * lim) return true;
      }
      return false;
    };

    // aday noktalar: hafif bozulmuş ızgara, belirlenimci karıştırma
    const mc = centroid(mol);
    const local = mol.map((a) => [a.x - mc[0], a.y - mc[1], a.z - mc[2]]);
    // ızgara aralığı hedef sayıdan gelir: molekül başına düşen hacmin kenarı
    const rad = Math.max(0.8, Math.max(...local.map((v) => Math.hypot(v[0], v[1], v[2]))));
    const minStep = Math.max(1.8, 0.9 * (2 * rad + 1.2));
    let step = Math.max(minStep, (V / Math.max(1, target)) ** (1 / 3));
    let g = box.map((L) => Math.max(1, Math.round(L / step)));
    for (let it = 0; it < 6 && g[0] * g[1] * g[2] < 1.35 * target; it++) {
      step = Math.max(minStep * 0.82, step * 0.88);
      g = box.map((L) => Math.max(1, Math.round(L / step)));
      if (step <= minStep * 0.83) break;
    }
    const pts = [];
    for (let i = 0; i < g[0]; i++) for (let j = 0; j < g[1]; j++) for (let k = 0; k < g[2]; k++) {
      pts.push([(i + 0.5) * (box[0] / g[0]), (j + 0.5) * (box[1] / g[1]), (k + 0.5) * (box[2] / g[2])]);
    }
    for (let i = pts.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pts[i], pts[j]] = [pts[j], pts[i]]; }

    let n = 0;
    const jitter = Math.min(0.6, step * 0.12);
    /** Verilen noktaya rastgele döndürülmüş bir molekül koymayı dener. */
    const tryPut = (base, spread) => {
      const R = rotation(r);
      const p0 = [0, 1, 2].map((k) => base[k] + (r() - 0.5) * 2 * spread);
      const cand = local.map((v, i) => { const w = apply(R, v); return { el: mol[i].el, p: [p0[0] + w[0], p0[1] + w[1], p0[2] + w[2]] }; });
      if (cand.some((c) => clash(c.p, c.el))) return false;
      for (const c of cand) {
        const a = { el: c.el, x: c.p[0], y: c.p[1], z: c.p[2], part: 'çözücü' };
        placed.push(a); push(a);
      }
      n++;
      return true;
    };
    for (const base of pts) {
      if (n >= target) break;
      for (let tries = 0; tries < 8; tries++) if (tryPut(base, jitter)) break;
    }
    // ızgara yetmezse rastgele noktalarla sürdür (düzlemsel moleküller ızgaraya zor oturur)
    const extra = Math.max(0, target - n);
    for (let t = 0; n < target && t < 400 * extra + 2000; t++) {
      tryPut([r() * box[0], r() * box[1], r() * box[2]], 0);
    }
    // iyonlar: boş kalan ızgara noktalarına
    let placedIons = 0;
    for (const ion of ions) {
      let done = false;
      for (const base of pts) {
        const p = [base[0], base[1], base[2]];
        if (clash(p, ion.el)) continue;
        const a = { el: ion.el, x: p[0], y: p[1], z: p[2], charge: ion.charge, part: 'iyon' };
        placed.push(a); push(a); placedIons++; done = true; break;
      }
      if (!done) break;
    }
    if (placed.length > MAX_ATOMS) throw new Error(`Kutuda ${placed.length} atom olur; en çok ${MAX_ATOMS}`);
    const mass = Number(o.mass) || 0;
    return {
      atoms: placed,
      lattice: [[box[0], 0, 0], [0, box[1], 0], [0, 0, box[2]]],
      box,
      volume: V,
      solvent: n,
      target,
      ions: placedIons,
      filled: target ? n / target : 1,
      density: mass ? (n * mass) / (V * AMU_PER_CM3) : null,
      title: o.title || 'Çözücü kutusu',
    };
  }

  /** Çözünenin yükünü dengeleyen karşı iyon sayısı. */
  function neutralize(charge, o = {}) {
    const q = Math.round(Number(charge) || 0);
    const cation = o.cation || 'Na+';
    const anion = o.anion || 'Cl-';
    const c = IONS.find((x) => x.key === cation) || IONS[0];
    const a = IONS.find((x) => x.key === anion) || IONS[5];
    if (q === 0) return [];
    if (q > 0) return [{ el: a.el, charge: a.charge, n: Math.ceil(q / Math.abs(a.charge)) }];
    return [{ el: c.el, charge: c.charge, n: Math.ceil(-q / c.charge) }];
  }

  /** Derişimden iyon sayısı: n = c[M] · V[Å³] · 6,02214e-4. */
  function ionCount(molar, volume) {
    const c = Number(molar); const v = Number(volume);
    if (!(c >= 0) || !(v > 0)) return 0;
    return Math.round(c * v * 6.02214076e-4);
  }

  /** Kutuyu XYZ metnine çevirir (ilk satır atom sayısı, ikinci satır hücre). */
  function toXyz(b) {
    const head = `Lattice="${b.box[0].toFixed(4)} 0 0 0 ${b.box[1].toFixed(4)} 0 0 0 ${b.box[2].toFixed(4)}" Properties=species:S:1:pos:R:3 ${b.title || ''}`.trim();
    const lines = b.atoms.map((a) => `${a.el} ${a.x.toFixed(4)} ${a.y.toFixed(4)} ${a.z.toFixed(4)}`);
    return `${b.atoms.length}\n${head}\n${lines.join('\n')}\n`;
  }

  const api = { SOLVENTS, solvent, IONS, VDW, vdw, count, boxFor, fill, neutralize, ionCount, toXyz, rng, rotation, centroid, AMU_PER_CM3, MAX_ATOMS };
  M3D.SolventBox = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
