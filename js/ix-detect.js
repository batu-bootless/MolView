/*
 * Etkileşim tanıma (saf hesap, DOM yok; Node'daki birim testleri de kullanır).
 * Seçilen ligand ile çevresindeki her şey (protein, nükleik asit, su, iyon, öbür ligandlar) arasındaki
 * temasları geometriden bulur. Enerji hesaplanmaz.
 *
 *   analyze(atoms, ligandIdx, opts)  { ligand, groups, contacts } — aşağıda ayrıntısı var
 *   ligands(atoms, seçim)            diyagramı çizilecek parçalar (seçim boşsa bütün belgeden)
 *   LIMITS, TYPES                    varsayılan sınırlar (Å, derece) ve türler
 *
 * Yöntem: Jubb ve ark. 2017 (J. Mol. Biol. 429, 365) ile yayımlanan atom türleri ve geometrik ölçütler; yazılım
 * bağımsızdır. Halka ve amit ölçütleri iki kristal yapıda (3POZ, 3S8L) yayımlanmış diyagramlarla karşılaştırılıp
 * seçildi (docs/etkilesim-diyagrami.md).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const need = (key, file) => M3D[key] || (typeof require === 'function' ? require(file) : null);
  const PR = () => need('Protein', './protein.js');
  const CL = () => need('CalcLayers', './calc-layers.js');
  const BD = () => need('Build', './builder3d.js');

  /* ---------- Türler ve sınırlar ---------- */
  // Sıra, açıklama kutusundaki sıradır. on: varsayılanda çizilir.
  const TYPES = {
    clash: { on: true }, hbond: { on: true }, halogen: { on: true }, ionic: { on: true }, metal: { on: true }, carbonyl: { on: true },
    cationPi: { on: true, ring: true }, carbonPi: { on: true, ring: true }, donorPi: { on: true, ring: true }, halogenPi: { on: true, ring: true },
    sulfurPi: { on: true, ring: true }, piPi: { on: true, ring: true }, amidePi: { on: true, ring: true }, amideAmide: { on: true },
    hydrophobic: { on: false }, aromatic: { on: false }, polar: { on: false },
  };
  const LIMITS = {
    pocket: 4.75,          // etiketlenen çevre
    hbond: 3.5, hbondAngle: 90, hbondNoH: true, // hidrojen yazılı değilse yalnız uzaklıktan
    halogenGap: 0.1, halogenAngle: 120,
    ionic: 4.0,
    metal: 2.8,
    carbonyl: 3.6,
    ringAtom: 6.0, ringAtomAngle: 30, // atom–halka (karbon, katyon, donör, halojen, kükürt)
    piPi: 6.0,
    amidePi: 6.0, amideAmide: 6.0,    // amit karbonundan
    clash: 0.45,                      // van der Waals örtüşmesi
    hydrophobic: 4.5, aromatic: 4.0, polar: 3.5,
  };

  const VDW = { H: 1.2, B: 1.92, C: 1.7, N: 1.55, O: 1.52, F: 1.47, Si: 2.1, P: 1.8, S: 1.8, Cl: 1.75, As: 1.85, Se: 1.9, Br: 1.85, Te: 2.06, I: 1.98 };
  const COV = { H: 0.31, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02, Se: 1.2, Br: 1.2, I: 1.39 };
  const NONMETAL = new Set('H D He B C N O F Ne Si P S Cl Ar As Se Br Kr Te I Xe At'.split(' '));
  const HALOGEN = new Set(['Cl', 'Br', 'I']);

  /* ---------- Kalıntı şablonları ---------- */
  const w = (s) => new Set(s.split(' '));
  const AA = {
    ARG: { don: w('NE NH1 NH2'), pos: w('NE NH1 NH2'), noH: w('CZ') },
    ASN: { don: w('ND2'), acc: w('OD1'), noH: w('CG'), amide: ['CG', 'OD1', 'ND2'] },
    ASP: { acc: w('OD1 OD2'), neg: w('OD1 OD2'), noH: w('CG') },
    CYS: { don: w('SG'), acc: w('SG') },
    GLN: { don: w('NE2'), acc: w('OE1'), noH: w('CD'), amide: ['CD', 'OE1', 'NE2'] },
    GLU: { acc: w('OE1 OE2'), neg: w('OE1 OE2'), noH: w('CD') },
    HIS: { don: w('ND1 NE2'), acc: w('ND1 NE2'), pos: w('ND1 NE2'), rings: [['CG', 'ND1', 'CE1', 'NE2', 'CD2']] },
    LYS: { don: w('NZ'), pos: w('NZ') },
    MET: { acc: w('SD'), sulfur: w('SD') },
    MSE: { acc: w('SE'), sulfur: w('SE') },
    PHE: { rings: [['CG', 'CD1', 'CE1', 'CZ', 'CE2', 'CD2']] },
    SER: { don: w('OG'), acc: w('OG') },
    THR: { don: w('OG1'), acc: w('OG1') },
    TRP: { don: w('NE1'), rings: [['CG', 'CD1', 'NE1', 'CE2', 'CD2'], ['CD2', 'CE2', 'CZ2', 'CH2', 'CZ3', 'CE3']] },
    TYR: { don: w('OH'), acc: w('OH'), rings: [['CG', 'CD1', 'CE1', 'CZ', 'CE2', 'CD2']] },
    ALA: {}, GLY: {}, ILE: {}, LEU: {}, PRO: {}, VAL: {},
  };
  const AA_ALIAS = { HSD: 'HIS', HSE: 'HIS', HSP: 'HIS', HID: 'HIS', HIE: 'HIS', HIP: 'HIS', CYX: 'CYS', CYM: 'CYS', ASH: 'ASP', GLH: 'GLU', LYN: 'LYS' };
  const HYDROPHOBE = { ALA: 'CB', VAL: 'CB CG1 CG2', LEU: 'CB CG CD1 CD2', ILE: 'CB CG1 CG2 CD1', MET: 'CB CG SD CE', MSE: 'CB CG CE', PHE: 'CB CG CD1 CD2 CE1 CE2 CZ', TYR: 'CB CG CD1 CD2 CE1 CE2', TRP: 'CB CG CD2 CE3 CZ2 CZ3 CH2', PRO: 'CB CG', LYS: 'CB CG CD', ARG: 'CB CG', GLN: 'CB', GLU: 'CB', THR: 'CG2', HIS: 'CB' };
  const PEPTIDE = w('N CA C O OXT H HN H1 H2 H3 HA HA2 HA3 HXT');
  const PURINE = [['C4', 'C5', 'N7', 'C8', 'N9'], ['N1', 'C2', 'N3', 'C4', 'C5', 'C6']];
  const PYRIMIDINE = [['N1', 'C2', 'N3', 'C4', 'C5', 'C6']];
  const BASE = {
    A: { don: w('N6'), acc: w('N1 N3 N7'), rings: PURINE }, G: { don: w('N1 N2'), acc: w('O6 N3 N7'), rings: PURINE }, I: { don: w('N1'), acc: w('O6 N3 N7'), rings: PURINE },
    C: { don: w('N4'), acc: w('N3 O2'), rings: PYRIMIDINE }, U: { don: w('N3'), acc: w('O2 O4'), rings: PYRIMIDINE }, T: { don: w('N3'), acc: w('O2 O4'), rings: PYRIMIDINE },
  };
  const NA_BACK = /^(P|OP[123]|O[123]P|[OC][2345]['*]|C1['*]|O2['*]|H.*['*]|HO.*)$/;

  /* ---------- Küçük araçlar ---------- */
  const EL = (a) => { const s = String(a.elem || a.el || '').trim(); const e = s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : ''; return e === 'D' ? 'H' : e; };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const deg = (c) => (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
  const mean = (P) => { const n = P.length || 1; let x = 0; let y = 0; let z = 0; for (const p of P) { x += p.x; y += p.y; z += p.z; } return { x: x / n, y: y / n, z: z / n }; };
  const angle = (a, b, c) => { const u = sub(a, b); const v = sub(c, b); return deg(dot(u, v) / (len(u) * len(v) || 1)); };
  const acute = (n, v) => deg(Math.abs(dot(n, v)) / (len(n) * len(v) || 1));       // eksenle yapılan dar açı
  const metalEl = (e) => !!e && !NONMETAL.has(e);
  const vdw = (e) => VDW[e] || 1.8;
  const cov = (e) => COV[e] || 1.4;

  /** Halka düzleminin normali (Newell): atom sırasına ve küçük bükülmelere dayanıklı */
  function normal(P) {
    const c = mean(P);
    let n = [0, 0, 0];
    for (let i = 0; i < P.length; i++) { const k = cross(sub(P[i], c), sub(P[(i + 1) % P.length], c)); n = [n[0] + k[0], n[1] + k[1], n[2] + k[2]]; }
    const l = len(n) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  }
  const flat = (P, tol) => { const c = mean(P); const n = normal(P); return P.every((p) => Math.abs(dot(n, sub(p, c))) <= tol); };

  /* ---------- Kirişsiz halkalar (3–8 üyeli) ---------- */
  function ringsOf(nb, max = 8) {
    const out = [];
    const seen = new Set();
    const n = nb.length;
    const walk = (s, path, on) => {
      const cur = path[path.length - 1];
      for (const x of nb[cur]) {
        if (x === s && path.length > 2) {
          if (path[1] > cur) continue;                                      // ters yönü bir kez
          // Kiriş varsa halka ikiye bölünür: en küçükler alınır
          let chord = false;
          for (let i = 0; i < path.length && !chord; i++) for (let j = i + 2; j < path.length; j++) if (!(i === 0 && j === path.length - 1) && nb[path[i]].includes(path[j])) { chord = true; break; }
          const id = path.slice().sort((a, b) => a - b).join(',');
          if (!chord && !seen.has(id)) { seen.add(id); out.push(path.slice()); }
        } else if (x > s && !on.has(x) && path.length < max) { path.push(x); on.add(x); walk(s, path, on); on.delete(x); path.pop(); }
      }
    };
    for (let i = 0; i < n; i++) if (nb[i].length > 1) walk(i, [i], new Set([i]));
    return out;
  }

  /** Bağ mertebeleri bilinen molekülde aromatik halkalar: düzlemsel, 5–7 üyeli, 4n+2 π elektronu */
  function aromaticRings(m, nb, rings) {
    const dbl = m.atoms.map(() => []);
    m.bonds.forEach((b) => { if (b.o === 2) { dbl[b.a].push(b.b); dbl[b.b].push(b.a); } });
    const inRing = new Set(rings.filter((r) => r.length <= 7).flat());
    return rings.filter((r) => {
      if (r.length < 5 || r.length > 7) return false;
      if (m.bonds.filter((b) => b.o === 1.5 && r.includes(b.a) && r.includes(b.b)).length === r.length) return true;
      let pi = 0;
      for (const i of r) {
        const e = m.atoms[i].el;
        const q = m.atoms[i].charge || 0;
        if (dbl[i].length) {
          const t = dbl[i][0];
          if (r.includes(t) || (inRing.has(i) && inRing.has(t) && rings.some((x) => x.includes(i) && x.includes(t) && x.length <= 7))) pi += 1;
          else if (m.atoms[t].el === 'C') pi += 1;                          // porfirin: halka dışı C=C sisteme katılır
          else if (e !== 'C') return false;                                 // halkadaki S=O, P=O
        } else if (e === 'N' || e === 'O' || e === 'S' || e === 'Se') { if (nb[i].length > 3 || (e !== 'N' && nb[i].length > 2)) return false; pi += 2; }
        else if (e === 'C' && q < 0) pi += 2;
        else if (e === 'C' && q > 0) pi += 0;
        else return false;
      }
      return (pi - 2) % 4 === 0 && flat(r.map((i) => m.atoms[i]), 0.16);
    });
  }

  /* ---------- Bağ mertebeli molekül (şablonu olmayan her parça) ---------- */
  /**
   * list: 3Dmol atomları (hidrojenler dahil). Dönen: { atoms: ağır atomlar (src: list'teki yeri), bonds, nb, hyd: her ağır
   * atomun yazılı hidrojenleri }. Dosyada bağ mertebesi varsa o, yoksa uzunluk ve açılardan bulunan kullanılır.
   */
  function molecule(list) {
    const heavy = [];
    const H = [];
    list.forEach((a, i) => (EL(a) === 'H' ? H : heavy).push(i));
    const src = heavy.map((i) => list[i]);
    const at = new Map(src.map((a, k) => [a, k]));
    const byIndex = new Map(src.map((a, k) => [a.index, k]));
    const Build = BD();
    let m;
    const written = src.some((a) => Array.isArray(a.bondOrder) && a.bondOrder.some((o) => o > 1));
    if (written) {
      m = { atoms: src.map((a) => ({ el: EL(a), x: +a.x, y: +a.y, z: +a.z, charge: Math.round(+(a.formalCharge || a.properties?.charge || 0)) || 0 })), bonds: [] };
      src.forEach((a, k) => (a.bonds || []).forEach((j, q) => { const t = byIndex.get(j); if (t !== undefined && t > k) m.bonds.push({ a: k, b: t, o: +a.bondOrder[q] || 1 }); }));
    } else {
      const names = src.map((a) => PR().name(a));
      m = src.length > 1 && src.length <= 1200 ? CL().perceiveBonds(Build.fromAtoms(src.map((a) => ({ el: EL(a), x: +a.x, y: +a.y, z: +a.z }))), names) : { atoms: src.map((a) => ({ el: EL(a), x: +a.x, y: +a.y, z: +a.z, charge: 0 })), bonds: src.length > 1200 ? linkFar(src) : [] };
    }
    m.atoms.forEach((a, k) => { a.src = heavy[k]; });
    const nb = m.atoms.map(() => []);
    m.bonds.forEach((b) => { nb[b.a].push(b.b); nb[b.b].push(b.a); });
    m.atoms.forEach((a, k) => { if (a.el === 'S' && !a.charge && nb[k].length === 3 && nb[k].every((j) => m.atoms[j].el === 'C')) a.charge = 1; }); // sülfonyum
    const hyd = m.atoms.map(() => []);
    for (const i of H) {
      const h = list[i];
      let best = -1;
      let d = 1.45;
      src.forEach((a, k) => { const r = dist(a, h); if (r < d) { d = r; best = k; } });
      if (best >= 0) hyd[best].push(h);
    }
    return { atoms: m.atoms, bonds: m.bonds, nb, hyd, src, at, hasH: H.length > 0 };
  }
  function linkFar(src) {
    const g = new (PR().Grid)(src.map((a, i) => ({ x: a.x, y: a.y, z: a.z, i, e: EL(a) })), 3.2);
    const out = [];
    src.forEach((a, i) => { for (const q of g.near({ x: a.x, y: a.y, z: a.z }, 3.2)) if (q.i > i && dist(a, q) < cov(EL(a)) + cov(q.e) + 0.4) out.push({ a: i, b: q.i, o: 1 }); });
    return out;
  }

  /* ---------- Atom türleri ---------- */
  const blank = () => ({ don: false, acc: false, pos: false, neg: false, xdon: false, hydro: false, carbO: false, carbC: false, ch: false, sulfur: false, metal: false, arom: false, part: '', h: null });

  /** Şablonu olmayan parça: bağ mertebesinden */
  function genericTypes(M, set, part) {
    const Build = BD();
    const { atoms: A, nb, hyd } = M;
    const rings = ringsOf(nb);
    const arom = aromaticRings(M, nb, rings);
    const inArom = new Set(arom.flat());
    const order = new Map();
    M.bonds.forEach((b) => { order.set(`${b.a},${b.b}`, b.o); order.set(`${b.b},${b.a}`, b.o); });
    const ord = (i, j) => order.get(`${i},${j}`) || 0;
    const nH = (i) => (M.hasH ? hyd[i].length : Math.max(0, Build.implicitH({ atoms: A, bonds: M.bonds }, i) || 0));
    const oxo = (i) => nb[i].filter((j) => A[j].el === 'O' && nb[j].length === 1);
    const dblO = (i) => oxo(i).filter((j) => ord(i, j) === 2);
    const pull = (i) => nb[i].some((j) => ['C', 'S', 'P'].includes(A[j].el) && nb[j].some((k) => k !== i && ord(j, k) === 2 && ['O', 'S', 'N'].includes(A[k].el)));
    const acid = (i) => ['C', 'S', 'P', 'Cl', 'As', 'Se'].includes(A[i].el) && dblO(i).length > 0 && oxo(i).some((j) => ord(i, j) === 1);
    const pos = new Set();
    A.forEach((a, i) => {
      if (a.el === 'C' && !inArom.has(i)) {                                 // amidin, guanidin
        const N = nb[i].filter((j) => A[j].el === 'N');
        if (N.length >= 2 && N.some((j) => ord(i, j) === 2) && !N.some((j) => inArom.has(j))) N.forEach((j) => { if (!nb[j].some((k) => k !== i && A[k].el === 'C' && dblO(k).length)) pos.add(j); });
      }
      if ((a.el === 'N' || a.el === 'S') && (a.charge || 0) > 0 && !oxo(i).length) pos.add(i);
      if (a.el === 'N' && !inArom.has(i) && nb[i].length && nb[i].length <= 3 && nb[i].every((j) => A[j].el === 'C' && ord(i, j) === 1 && !inArom.has(j) && !nb[j].some((k) => ord(j, k) >= 2))) pos.add(i);
    });
    for (const r of arom) if (r.length === 5) {                             // tek halkalı imidazol
      const N = r.filter((i) => A[i].el === 'N');
      if (N.length === 2 && r.filter((i) => A[i].el === 'C').length === 3 && !nb[N[0]].includes(N[1]) && r.every((i) => arom.filter((q) => q.includes(i)).length === 1)) N.forEach((i) => pos.add(i));
    }
    A.forEach((a, i) => {
      const t = blank();
      const h = nH(i);
      const e = a.el;
      t.part = part;
      t.arom = inArom.has(i);
      t.h = M.hasH ? hyd[i] : null;
      t.metal = metalEl(e);
      if (t.metal) t.pos = true;
      if (e === 'N') {
        t.don = h > 0;
        const amine = !inArom.has(i) && nb[i].every((j) => ord(i, j) === 1);
        if ((a.charge || 0) > 0) t.acc = false;
        else if (inArom.has(i)) t.acc = nb[i].length === 2 && h === 0;
        else t.acc = amine ? nb[i].length + h <= 3 && !pull(i) && !nb[i].some((j) => inArom.has(j)) : true;
        t.pos = pos.has(i);
        if (t.pos && !M.hasH && nb[i].length < 4) t.don = true;             // fizyolojik pH'ta protonlu amin
      } else if (e === 'O') {
        t.acc = true;
        t.don = h > 0;
        t.neg = nb[i].length === 1 && nb[i].some(acid);
        t.carbO = nb[i].length === 1 && A[nb[i][0]].el === 'C' && ord(i, nb[i][0]) === 2 && !acid(nb[i][0]);
      } else if (e === 'S') {
        t.don = h > 0;
        t.acc = nb[i].length <= 2 && !inArom.has(i);
        t.hydro = nb[i].length === 2 && nb[i].every((j) => A[j].el === 'C');
        t.sulfur = nb[i].length === 2 && nb[i].every((j) => A[j].el === 'C') && !inArom.has(i);
        t.pos = pos.has(i);
        t.neg = nb[i].length === 1 && (a.charge || 0) < 0;
      } else if (e === 'F') {
        t.acc = nb[i].length === 1 && A[nb[i][0]].el === 'C' && nb[nb[i][0]].filter((j) => ['F', 'Cl', 'Br', 'I'].includes(A[j].el)).length === 1;
        t.neg = nb[i].length === 0;
      } else if (HALOGEN.has(e)) {
        t.xdon = nb[i].length === 1 && A[nb[i][0]].el === 'C';
        t.hydro = t.xdon;
        if (!nb[i].length) { t.neg = true; t.acc = true; }                  // halojenür iyonu
      } else if (e === 'C') {
        t.ch = h > 0;
        t.hydro = !nb[i].some((j) => ['N', 'O', 'F'].includes(A[j].el));
        t.carbC = dblO(i).length > 0 && !acid(i);
      }
      set.set(M.src[i], t);
    });
    const amides = [];
    A.forEach((a, i) => {
      if (a.el !== 'C' || nb[i].length !== 3 || inArom.has(i)) return;
      const O = dblO(i)[0];
      const N = nb[i].find((j) => A[j].el === 'N' && ord(i, j) === 1);
      if (O === undefined || N === undefined || !nb[i].some((j) => j !== O && j !== N && A[j].el === 'C')) return;
      amides.push({ atoms: [M.src[i], M.src[O], M.src[N]], c: M.src[i], part });
    });
    return { rings: arom.map((r) => ({ atoms: r.map((i) => M.src[i]), part })), amides };
  }

  /** Bir kalıntının atom adından atoma sözlüğü (ilk konum) */
  function named(list) { const o = {}; for (const a of list) { const n = PR().name(a); if (!(n in o)) o[n] = a; } return o; }

  /**
   * Kalıntı ya da ligandın atom türlerini, halkalarını ve amitlerini verir. next: zincirdeki sonraki kalıntının N'i.
   */
  function typeUnit(u, set) {
    const P = PR();
    const res = AA_ALIAS[u.resn] || u.resn;
    const nm = named(u.atoms);
    const peptide = nm.N && nm.CA && nm.C && nm.O;
    const rings = [];
    const amides = [];
    const withH = (list) => { const H = list.filter((a) => EL(a) === 'H'); return { any: H.length > 0, of: (a) => H.filter((h) => dist(h, a) < 1.45) }; };
    if (u.kind === 'water') {
      const H = withH(u.atoms);
      for (const a of u.atoms) if (EL(a) !== 'H') { const t = blank(); t.don = t.acc = EL(a) === 'O'; t.part = ''; t.h = H.any ? H.of(a) : null; t.water = true; set.set(a, t); }
      return { rings, amides };
    }
    if (peptide && AA[res]) {
      const T = AA[res];
      const H = withH(u.atoms);
      const hyd = new Set((HYDROPHOBE[res] || '').split(' '));
      const ringNames = new Set((T.rings || []).flat());
      for (const a of u.atoms) {
        const e = EL(a);
        if (e === 'H') continue;
        const n = P.name(a);
        const t = blank();
        t.part = PEPTIDE.has(n) ? 'bb' : 'sc';
        t.h = H.any ? H.of(a) : null;
        if (n === 'N') t.don = res !== 'PRO';
        else if (n === 'O' || n === 'OXT') { t.acc = true; if (nm.OXT) t.neg = true; else t.carbO = n === 'O'; }
        else if (n === 'C') t.carbC = !nm.OXT;
        else {
          t.don = !!T.don?.has(n) && !u.bridged?.has(a);                     // disülfit kükürdünün hidrojeni yok
          t.acc = !!T.acc?.has(n);
          t.pos = !!T.pos?.has(n);
          t.neg = !!T.neg?.has(n);
          t.sulfur = !!T.sulfur?.has(n);
          t.arom = ringNames.has(n);
          t.hydro = hyd.has(n);
          if (T.amide) { t.carbC = n === T.amide[0]; t.carbO = n === T.amide[1]; }
        }
        t.ch = e === 'C' && n !== 'C' && !T.noH?.has(n) && !(t.arom && ['CG', 'CD2', 'CE2', 'CZ'].includes(n) && (n === 'CG' || (res === 'TRP' && n !== 'CZ') || (res === 'TYR' && n === 'CZ')));
        set.set(a, t);
      }
      for (const r of T.rings || []) if (r.every((n) => nm[n])) rings.push({ atoms: r.map((n) => nm[n]), part: 'sc' });
      if (u.next) amides.push({ atoms: [nm.C, nm.O, u.next], c: nm.C, part: 'bb' });
      if (T.amide && T.amide.every((n) => nm[n])) amides.push({ atoms: T.amide.map((n) => nm[n]), c: nm[T.amide[0]], part: 'sc' });
      return { rings, amides };
    }
    const base = BASE[u.resn.replace(/^D(?=[ACGTUI]$)/, '')];
    const sugar = nm["C1'"] || nm['C1*'];
    if (base && sugar) {
      const H = withH(u.atoms);
      const ringNames = new Set(base.rings.flat());
      for (const a of u.atoms) {
        const e = EL(a);
        if (e === 'H') continue;
        const n = P.name(a);
        const t = blank();
        t.part = NA_BACK.test(n) ? 'bb' : 'sc';
        t.h = H.any ? H.of(a) : null;
        if (/^(OP[123]|O[123]P)$/.test(n)) { t.acc = true; t.neg = true; }
        else if (/^O[2345]['*]$/.test(n)) { t.acc = true; t.don = /^O2/.test(n) || (/^O[35]/.test(n) && !u.atoms.some((b) => EL(b) === 'P' && dist(a, b) < 1.9) && !u.next); }
        else { t.don = !!base.don?.has(n); t.acc = !!base.acc?.has(n); }
        t.arom = ringNames.has(n);
        t.ch = e === 'C' && (t.part === 'bb' || ['C2', 'C5', 'C6', 'C7', 'C8'].includes(n) && !(u.resn.endsWith('G') && n === 'C2'));
        t.hydro = e === 'C' && ['C5', 'C7'].includes(n) && !['A', 'G', 'I'].includes(u.resn.replace(/^D/, ''));
        set.set(a, t);
      }
      for (const r of base.rings) if (r.every((n) => nm[n])) rings.push({ atoms: r.map((n) => nm[n]), part: 'sc' });
      return { rings, amides };
    }
    // Şablonu olmayan kalıntı, ligand, eş etken, iyon: bağ mertebesinden; peptit omurgası varsa omurga atomları adından
    const M = molecule(u.atoms);
    const out = genericTypes(M, set, '');
    if (peptide || u.polymer) {
      for (const a of u.atoms) {
        const t = set.get(a);
        if (!t) continue;
        t.part = peptide ? (PEPTIDE.has(P.name(a)) ? 'bb' : 'sc') : NA_BACK.test(P.name(a)) ? 'bb' : 'sc';
      }
      out.rings.forEach((r) => { r.part = 'sc'; });
      out.amides.forEach((q) => { q.part = set.get(q.c)?.part || ''; });
      if (peptide && u.next) {                                             // zincirde N komşu kalıntıdadır
        const tn = set.get(nm.N);
        if (tn) { tn.acc = false; tn.pos = false; }
        if (!out.amides.some((q) => q.c === nm.C)) out.amides.push({ atoms: [nm.C, nm.O, u.next], c: nm.C, part: 'bb' });
        const to = set.get(nm.O);
        const tc = set.get(nm.C);
        if (to) { to.neg = false; to.carbO = true; to.don = false; }
        if (tc) { tc.carbC = true; tc.ch = false; }
      }
    }
    return out;
  }

  /* ---------- Kalıntılara ayırma ---------- */
  const WATER = new Set(['HOH', 'WAT', 'DOD', 'H2O', 'SOL', 'TIP', 'TIP3', 'TIP4', 'TIP5', 'SPC']);
  function units(atoms) {
    const P = PR();
    const map = new Map();
    for (const a of atoms) {
      const k = P.resKey(a);
      let u = map.get(k);
      if (!u || u.resn !== P.resn(a)) {
        const id = u ? `${k}|${P.resn(a)}` : k;                            // aynı numarayı taşıyan iki ayrı kalıntı
        u = map.get(id);
        if (!u) {
          const rn = P.resn(a);
          map.set(id, (u = { key: id, resn: rn, chain: a.chain ?? '', resi: a.resi ?? '', icode: a.inscode || '', atoms: [], kind: WATER.has(rn) ? 'water' : 'other', next: null, polymer: false }));
        }
      }
      u.atoms.push(a);
    }
    const list = [...map.values()].flatMap((u) => (u.resn ? [u] : molecules(u)));
    // Zincir bağları: C–N (peptit), O3'–P (nükleik asit)
    const near = new P.Grid([], 2.2);
    const starts = [];
    for (const u of list) {
      const nm = named(u.atoms);
      if (nm.N && nm.CA) starts.push({ x: nm.N.x, y: nm.N.y, z: nm.N.z, u, a: nm.N, kind: 'N' });
      if (nm.P && (nm["O5'"] || nm['O5*'])) starts.push({ x: nm.P.x, y: nm.P.y, z: nm.P.z, u, a: nm.P, kind: 'P' });
    }
    const grid = starts.length ? new P.Grid(starts, 2.2) : near;
    for (const u of list) {
      const nm = named(u.atoms);
      const tail = nm.C && nm.O ? [nm.C, 'N'] : (nm["O3'"] || nm['O3*']) ? [nm["O3'"] || nm['O3*'], 'P'] : null;
      if (!tail) continue;
      const hit = grid.near({ x: tail[0].x, y: tail[0].y, z: tail[0].z }, 1.85).find((q) => q.u !== u && q.kind === tail[1]);
      if (hit) { u.next = hit.a; u.polymer = hit.u.polymer = true; }
    }
    const sg = list.flatMap((u) => u.atoms.filter((a) => EL(a) === 'S' && P.name(a) === 'SG').map((a) => ({ u, a })));
    sg.forEach((p, i) => sg.slice(0, i).forEach((q) => { if (dist(p.a, q.a) < 2.4) [p, q].forEach((x) => (x.u.bridged = x.u.bridged || new Set()).add(x.a)); }));
    // Amit ucu (NH2) gibi peptit olmayan N'e bağlı son kalıntı
    for (const u of list) {
      if (u.next || u.kind === 'water') continue;
      const nm = named(u.atoms);
      if (!(nm.C && nm.CA && nm.O) || nm.OXT) continue;
      const cap = list.find((v) => v !== u && v.atoms.length <= 6 && v.kind !== 'water' && v.atoms.some((a) => EL(a) === 'N' && dist(a, nm.C) < 1.6));
      if (cap) u.next = cap.atoms.find((a) => EL(a) === 'N' && dist(a, nm.C) < 1.6);
    }
    for (const u of list) {
      const known = AA[AA_ALIAS[u.resn] || u.resn] || BASE[u.resn.replace(/^D(?=[ACGTUI]$)/, '')];
      if (known && !u.atoms.some((a) => a.hetflag && u.resn !== 'MSE')) u.polymer = true;
      if (u.kind !== 'water') u.kind = u.polymer ? 'residue' : isIon(u) ? 'ion' : 'ligand';
    }
    return list;
  }

  // Kalıntı adı olmayan yapı (mol, xyz, kristal): bağlı atom kümeleri ayrı moleküldür, adı formülüdür
  function molecules(u) {
    const e = u.atoms.map(EL);
    const g = new (PR().Grid)(u.atoms.map((a, i) => ({ x: a.x, y: a.y, z: a.z, i })), 3.2);
    const up = e.map((_, i) => i);
    const find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    const byIndex = new Map(u.atoms.map((a, i) => [a.index, i]));
    const written = u.atoms.some((a) => Array.isArray(a.bonds) && a.bonds.length);
    u.atoms.forEach((a, i) => {
      if (written) { for (const j of a.bonds || []) { const k = byIndex.get(j); if (k !== undefined) up[find(k)] = find(i); } return; }
      for (const q of g.near({ x: a.x, y: a.y, z: a.z }, 3.2)) if (q.i > i && dist(a, q) < cov(e[i]) + cov(e[q.i]) + (e[i] === 'H' || e[q.i] === 'H' ? 0.25 : 0.4)) up[find(q.i)] = find(i);
    });
    const parts = new Map();
    u.atoms.forEach((a, i) => { const k = find(i); if (!parts.has(k)) parts.set(k, []); parts.get(k).push(a); });
    const count = new Map();
    const out = [...parts.values()].map((A, k) => {
      const n = {};
      A.forEach((a) => { const x = EL(a); n[x] = (n[x] || 0) + 1; });
      const hill = Object.keys(n).sort((x, y) => (x === 'C' ? -2 : y === 'C' ? 2 : 0) || (n.C ? (x === 'H' ? -1 : y === 'H' ? 1 : 0) : 0) || (x < y ? -1 : 1));
      const f = hill.map((x) => x + (n[x] > 1 ? n[x] : '')).join('');
      count.set(f, (count.get(f) || 0) + 1);
      return { ...u, key: `${u.key}|m${k}`, atoms: A, formula: f, resi: count.get(f), kind: f === 'H2O' ? 'water' : 'other' };
    });
    out.forEach((x) => { if (count.get(x.formula) === 1) x.resi = ''; });
    return out;
  }
  const isIon = (u) => { const h = u.atoms.filter((a) => EL(a) !== 'H'); return h.length === 1 && (metalEl(EL(h[0])) || ['F', 'Cl', 'Br', 'I'].includes(EL(h[0]))); };

  /* ---------- Diyagramı çizilecek parçalar ---------- */
  /** Birbirine bağlı kalıntı kümeleri (peptit ligand, glikan, çok parçalı ligand tek çizimde) */
  function fragments(list, sameChain = false) {
    const P = PR();
    const pts = [];
    list.forEach((u, k) => u.atoms.forEach((a) => { const e = EL(a); if (!u.formula && e !== 'H' && !metalEl(e)) pts.push({ x: a.x, y: a.y, z: a.z, k, e }); }));
    const g = new P.Grid(pts, 2.6);
    const up = list.map((_, i) => i);
    const find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    for (const p of pts) for (const q of g.near(p, 2.6)) if (q.k > p.k && (!sameChain || list[p.k].chain === list[q.k].chain) && dist(p, q) < cov(p.e) + cov(q.e) + 0.3) up[find(q.k)] = find(p.k);
    const out = new Map();
    list.forEach((u, i) => { const r = find(i); if (!out.has(r)) out.set(r, []); out.get(r).push(u); });
    return [...out.values()];
  }

  /**
   * Çizilecek parçalar. seçim: atom indexleri (boş olabilir). Seçim varsa: içinde ligand varsa o ligandlar, yoksa seçilen
   * kalıntılar. Seçim yoksa belgedeki bütün ligandlar; hiç yoksa kısa zincirler (peptit, iplik); o da yoksa molekülün kendisi.
   * Dönen: [{ atoms: index[], label, size }] büyükten küçüğe.
   */
  function ligands(atoms, picked) {
    const all = units(atoms);
    const pick = picked && picked.length ? new Set(picked) : null;
    const make = (frags) => distinct(frags.map((f) => {
      const A = f.flatMap((u) => u.atoms);
      const h = A.filter((a) => EL(a) !== 'H').length;
      const names = f.map((u) => label(u));
      return { atoms: A.map((a) => a.index), units: f, label: names.length > 2 ? `${names[0]}–${names[names.length - 1]}` : names.join('–'), chain: String(f[0].chain ?? '').trim(), size: h };
    }).sort((a, b) => b.size - a.size || (a.label < b.label ? -1 : a.label > b.label ? 1 : a.chain < b.chain ? -1 : 1)));
    // Yalnız başına su ve tek atomlu iyon, ancak seçilirse çizilir
    if (pick) {
      const hit = all.filter((u) => u.atoms.some((a) => pick.has(a.index)));
      const lig = hit.filter((u) => u.kind === 'ligand');
      const use = lig.length ? lig : hit.filter((u) => u.kind !== 'water').length ? hit.filter((u) => u.kind !== 'water') : hit;
      return make(fragments(lig.length ? grow(all, use) : use));
    }
    const other = all.filter((u) => u.kind === 'ligand');
    const poly = all.filter((u) => u.polymer);
    if (!poly.length) {
      const f = fragments(all.filter((u) => u.kind !== 'water'));
      return make(f.length ? f : fragments(all));
    }
    const chainSize = new Map();                                           // eksik döngüyle kopmuş zincir parçası ligand sayılmaz
    poly.forEach((u) => chainSize.set(u.chain, (chainSize.get(u.chain) || 0) + 1));
    const covalent = new Set();                                            // zincire bağlı şeker, lipit, değişmiş kalıntı
    const frag = fragments(all.filter((u) => u.kind !== 'water' && u.kind !== 'ion'), true); // başka zincire kovalent bağlı ligand ayrı parçadır
    const out = [];
    for (const f of frag) {
      const l = f.filter((u) => u.kind === 'ligand');
      const p = f.filter((u) => u.polymer);
      if (!p.length) out.push(f);
      else if (chainSize.get(p[0].chain) <= 15 && poly.length > p.length * 2) out.push(f);   // kısa peptit ya da iplik ligandı
      else l.forEach((u) => covalent.add(u));
    }
    if (covalent.size) fragments([...covalent]).forEach((f) => out.push(f));
    if (!out.length && !other.length) return [];
    return make(out);
  }
  // Aynı adı taşıyan kopyalar zincir harfiyle ayrılır
  function distinct(list) {
    const n = new Map();
    list.forEach((l) => n.set(l.label, (n.get(l.label) || 0) + 1));
    list.forEach((l) => { if (n.get(l.label) > 1 && l.chain) l.label += ` (${l.chain})`; });
    return list;
  }
  // Seçilen ligandın bağlı olduğu öbür ligand parçaları da alınır (çok kalıntılı ligand)
  function grow(all, use) {
    const lig = all.filter((u) => u.kind === 'ligand');
    return fragments(lig).filter((f) => f.some((u) => use.includes(u))).flat();
  }
  const label = (u) => `${u.resn || u.formula || '?'}${u.resi === '' || u.resi === undefined ? '' : ` ${u.resi}${u.icode || ''}`}`;

  /* ---------- Çözümleme ---------- */
  /**
   * atoms: bütün atomlar ({x,y,z,elem,atom,resn,resi,chain,inscode,hetflag,index}); ligandIdx: ligandın atom indexleri.
   * Dönen:
   *   ligand   { atoms (ağır atomların kaynakları), bonds [{a,b,o}], charges, rings [[sıra]], amides [[c,o,n]] }
   *   groups   [{ key, resn, resi, icode, chain, kind: residue|water|ion|ligand, d, label, atoms }] uzaklığa göre
   *   contacts [{ type, group (key), anchor: { kind: atom|ring|amide, i | atoms }, d, angle, part: bb|sc|'', la, ra }]
   */
  function analyze(atoms, ligandIdx, opts = {}) {
    const P = PR();
    const L = { ...LIMITS, ...(opts.limits || {}) };
    const want = (t) => (opts.types ? opts.types[t] !== false && (opts.types[t] || TYPES[t].on) : TYPES[t].on);
    const mine = new Set(ligandIdx);
    const ligAtoms = atoms.filter((a) => mine.has(a.index));
    if (!ligAtoms.length) return null;
    const M = molecule(ligAtoms);
    if (!M.src.length) return null;
    const all = units(atoms);
    // Çevre: ligandın kutusu + en uzun menzil
    const reach = Math.max(L.pocket, L.ringAtom, L.piPi, L.amidePi, L.amideAmide, L.hbond, L.ionic) + 3;
    const box = M.src.reduce((b, a) => [Math.min(b[0], a.x), Math.min(b[1], a.y), Math.min(b[2], a.z), Math.max(b[3], a.x), Math.max(b[4], a.y), Math.max(b[5], a.z)], [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    const close = (a, r) => a.x > box[0] - r && a.x < box[3] + r && a.y > box[1] - r && a.y < box[4] + r && a.z > box[2] - r && a.z < box[5] + r;
    const set = new Map();
    const lRings = [];
    const lAmides = [];
    const groups = [];
    const cell = Math.max(L.pocket, 5);
    const lgrid = new P.Grid(M.src.map((a, i) => ({ x: a.x, y: a.y, z: a.z, i })), cell);
    const lone = all.filter((u) => u.atoms.some((a) => mine.has(a.index)));
    // Ligand tek parça ve şablonsuzsa bağ mertebeleri bir kez bulunur
    // Çok kalıntılı ligandda bağlar bütün molekülden okunur; bilinen kalıntıların atom türleri şablondan gelir
    const whole = new Map();
    const chem = genericTypes(M, whole, '');
    const ringIds = new Set();
    const ringOnce = (list) => list.forEach((q) => { const k = q.atoms.map((a) => a.index).sort((a, b) => a - b).join(); if (!ringIds.has(k)) { ringIds.add(k); lRings.push(q); } });
    const amideOnce = (list) => list.forEach((q) => { if (q.atoms.every((a) => mine.has(a.index)) && !lAmides.some((x) => x.c === q.c)) lAmides.push(q); });
    whole.forEach((t, a) => set.set(a, t));
    ringOnce(chem.rings);
    amideOnce(chem.amides);
    for (const u of lone) {
      const nm = named(u.atoms);
      if (!(AA[AA_ALIAS[u.resn] || u.resn] && nm.N && nm.CA && nm.C && nm.O) && !(BASE[u.resn.replace(/^D(?=[ACGTUI]$)/, '')] && (nm["C1'"] || nm['C1*']))) continue;
      const g = typeUnit({ ...u, atoms: u.atoms.filter((a) => mine.has(a.index)) }, set);
      ringOnce(g.rings);
      amideOnce(g.amides);
    }
    // Bütün yapıyı değil, yakındaki kalıntıları türle
    const rRings = [];
    const rAmides = [];
    for (const u of all) {
      const rest = u.atoms.filter((a) => !mine.has(a.index));
      if (!rest.length || !rest.some((a) => close(a, reach))) continue;
      let d = Infinity;
      for (const a of rest) {
        if (EL(a) === 'H' || !close(a, L.pocket)) continue;
        for (const q of lgrid.near({ x: a.x, y: a.y, z: a.z }, L.pocket)) d = Math.min(d, dist(a, q));
      }
      if (d > L.pocket) continue;
      const g = { key: u.key, resn: u.resn, resi: u.resi, icode: u.icode, chain: u.chain, kind: u.kind, d, label: label(u), atoms: rest.map((a) => a.index), heavy: rest.filter((a) => EL(a) !== 'H'), linked: false };
      groups.push(g);
      const t = typeUnit({ ...u, atoms: rest }, set);
      t.rings.forEach((r) => rRings.push({ ...r, g }));
      t.amides.forEach((q) => rAmides.push({ ...q, g }));
    }
    const pos = new Map(M.src.map((a, i) => [a, i]));
    const ringOf = (r) => ({ ...r, c: mean(r.atoms), n: normal(r.atoms) });
    const LR = lRings.map(ringOf);
    const RR = rRings.map(ringOf);
    const LA = lAmides;
    const contacts = new Map();
    const add = (type, g, anchor, part, d, ang, la, ra) => {
      if (!want(type)) return;
      const id = `${type}|${g.key}|${anchor.kind}:${anchor.i}|${part}`;
      const cur = contacts.get(id);
      const c = { type, group: g.key, anchor, part, d, angle: ang, la: la.map((a) => a.index), ra: ra.map((a) => a.index), n: (cur?.n || 0) + 1 };
      if (!cur || d < cur.d) contacts.set(id, c); else cur.n += 1;
    };
    const atomAt = (a) => ({ kind: 'atom', i: pos.get(a) });
    const ringAt = (k) => ({ kind: 'ring', i: k });
    const amideAt = (k) => ({ kind: 'amide', i: k });

    /* --- atom–atom --- */
    const reachAA = Math.max(L.hbond, L.ionic, L.hydrophobic, L.carbonyl, L.metal, L.polar, L.aromatic, 4.2);
    const agrid = new P.Grid(M.src.map((a) => ({ x: a.x, y: a.y, z: a.z, a })), Math.max(reachAA, 4.5));
    // Kovalent bağlı ligand: bağın iki ucu ve komşuları temas sayılmaz
    const linkedL = new Set();
    const linkedR = new Set();
    const tied = new Set();
    for (const g of groups) for (const a of g.heavy) for (const q of agrid.near({ x: a.x, y: a.y, z: a.z }, 2.4)) {
      const ea = EL(a);
      const eb = EL(q.a);
      if (metalEl(ea) || metalEl(eb) || g.kind === 'water' || dist(a, q) > cov(ea) + cov(eb) + 0.3) continue;
      g.linked = true;
      tied.add(a);
      const i = pos.get(q.a);
      [i, ...M.nb[i]].forEach((k) => linkedL.add(M.src[k]));
      [a, ...g.heavy.filter((b) => b !== a && dist(a, b) < cov(ea) + cov(EL(b)) + 0.3)].forEach((b) => linkedR.add(b));
    }
    // Aynı metale bağlı iki atom birbirine temas etmez, metal üzerinden bağlıdır
    const near = [...M.src, ...groups.flatMap((g) => g.heavy)];
    const metals = near.filter((a) => metalEl(EL(a)));
    const shells = new Map();
    for (const m of metals) for (const a of near) if (a !== m && ['N', 'O', 'S', 'Se'].includes(EL(a)) && dist(a, m) <= (EL(a) === 'N' || EL(a) === 'O' ? 2.6 : 2.8)) shells.set(a, (shells.get(a) || new Set()).add(m));
    const sameShell = (a, b) => { const x = shells.get(a); const y = shells.get(b); if (!x || !y) return false; for (const m of x) if (y.has(m)) return true; return false; };
    // Hidrojen bağı: yazılı hidrojen varsa açı da aranır; yoksa uzaklık yeter (ayarlanabilir)
    const hb = (d, a) => {
      const t = set.get(d);
      if (t.h) { let best = 0; for (const h of t.h) best = Math.max(best, angle(d, h, a)); return best >= L.hbondAngle ? best : null; }
      return L.hbondNoH ? NaN : null;
    };
    const neighborOf = (a) => { const i = pos.get(a); if (i !== undefined) return M.src[M.nb[i][0]]; return null; };
    for (const g of groups) for (const r of g.heavy) {
      const tr = set.get(r);
      if (!tr) continue;
      const er = EL(r);
      for (const q of agrid.near({ x: r.x, y: r.y, z: r.z }, Math.max(reachAA, 4.2))) {
        const l = q.a;
        const tl = set.get(l);
        if (!tl) continue;
        const el = EL(l);
        const d = dist(l, r);
        if (tied.has(r) || (linkedL.has(l) && linkedR.has(r)) || sameShell(l, r)) continue;
        const sum = vdw(el) + vdw(er);
        const at = atomAt(l);
        const part = tr.part;
        // Metal bağı
        const coord = (tr.metal && (tl.acc || tl.neg || ['N', 'O', 'S'].includes(el))) || (tl.metal && (tr.acc || tr.neg || (['N', 'O', 'S'].includes(er) && !(tr.don && !tr.acc))));
        if (coord && d <= L.metal) { add('metal', g, at, part, d, null, [l], [r]); continue; }
        if (tr.metal || tl.metal) { if (((tr.pos && tl.neg) || (tr.neg && tl.pos)) && d <= L.ionic) add('ionic', g, at, part, d, null, [l], [r]); continue; }
        if (sum - d >= L.clash) add('clash', g, at, part, d, null, [l], [r]);
        if (d <= L.hbond && ((tl.don && tr.acc) || (tl.acc && tr.don))) {
          const a1 = tl.don && tr.acc ? hb(l, r) : null;
          const a2 = tr.don && tl.acc ? hb(r, l) : null;
          if (a1 !== null || a2 !== null) add('hbond', g, at, part, d, a1 !== null && !Number.isNaN(a1) ? a1 : a2 !== null && !Number.isNaN(a2) ? a2 : null, [l], [r]);
        }
        if (d <= L.ionic && ((tl.pos && tr.neg) || (tl.neg && tr.pos))) add('ionic', g, at, part, d, null, [l], [r]);
        if (d <= sum + L.halogenGap) {
          if (tl.xdon && tr.acc) { const k = neighborOf(l); const th = k ? angle(k, l, r) : 180; if (th >= L.halogenAngle) add('halogen', g, at, part, d, th, [l], [r]); }
          else if (tr.xdon && tl.acc) { const k = g.heavy.find((b) => b !== r && dist(b, r) < 2.3); const th = k ? angle(k, r, l) : 180; if (th >= L.halogenAngle) add('halogen', g, at, part, d, th, [l], [r]); }
        }
        if (d <= L.carbonyl && ((tl.carbO && tr.carbC) || (tl.carbC && tr.carbO))) add('carbonyl', g, at, part, d, null, [l], [r]);
        if (d <= L.hydrophobic && tl.hydro && tr.hydro) add('hydrophobic', g, at, part, d, null, [l], [r]);
        if (d <= L.aromatic && tl.arom && tr.arom) add('aromatic', g, at, part, d, null, [l], [r]);
        if (d <= L.polar && ((tl.don && tr.acc) || (tl.acc && tr.don))) add('polar', g, at, part, d, null, [l], [r]);
      }
    }

    /* --- atom–halka: ligand halkası ↔ çevre atomu, çevre halkası ↔ ligand atomu --- */
    const kindOf = (a, t) => (t.water || t.arom ? null : t.pos ? 'cationPi' : t.don ? 'donorPi' : t.xdon ? 'halogenPi' : t.sulfur ? 'sulfurPi' : EL(a) === 'C' && t.ch ? 'carbonPi' : null);
    LR.forEach((r, k) => {
      for (const g of groups) for (const a of g.heavy) {
        const t = set.get(a);
        const kind = t && kindOf(a, t);
        if (!kind || linkedR.has(a)) continue;
        const d = dist(a, r.c);
        if (d > L.ringAtom) continue;
        const th = acute(r.n, sub(a, r.c));
        if (th <= L.ringAtomAngle) add(kind, g, ringAt(k), t.part, d, th, r.atoms, [a]);
      }
    });
    for (const r of RR) {
      M.src.forEach((a) => {
        const t = set.get(a);
        const kind = t && kindOf(a, t);
        if (!kind || linkedL.has(a)) return;
        const d = dist(a, r.c);
        if (d > L.ringAtom) return;
        const th = acute(r.n, sub(a, r.c));
        if (th <= L.ringAtomAngle) add(kind, r.g, atomAt(a), r.part, d, th, [a], r.atoms);
      });
    }
    /* --- halka–halka, amit–halka, amit–amit --- */
    LR.forEach((r, k) => {
      for (const q of RR) { const d = dist(r.c, q.c); if (d <= L.piPi) add('piPi', q.g, ringAt(k), q.part, d, acute(r.n, q.n), r.atoms, q.atoms); }
      for (const q of rAmides) { const d = dist(r.c, q.c); if (d <= L.amidePi) add('amidePi', q.g, ringAt(k), q.part, d, null, r.atoms, q.atoms); }
    });
    LA.forEach((m, k) => {
      for (const q of RR) { const d = dist(m.c, q.c); if (d <= L.amidePi) add('amidePi', q.g, amideAt(k), q.part, d, null, m.atoms, q.atoms); }
      for (const q of rAmides) { const d = dist(m.c, q.c); if (d <= L.amideAmide) add('amideAmide', q.g, amideAt(k), q.part, d, null, m.atoms, q.atoms); }
    });

    // Ligandla bağ yapan metalin uzaktaki atomlara iyonik çizgisi gereksizdir
    const bound = new Set([...contacts.values()].filter((c) => c.type === 'metal').map((c) => c.group));
    for (const [id, c] of contacts) if (c.type === 'ionic' && bound.has(c.group)) contacts.delete(id);

    const rank = Object.fromEntries(Object.keys(TYPES).map((t, i) => [t, i]));
    groups.sort((a, b) => a.d - b.d || (a.key < b.key ? -1 : 1));
    const order = new Map(groups.map((g, i) => [g.key, i]));
    return {
      ligand: {
        atoms: M.src.map((a) => a.index), elems: M.atoms.map((a) => a.el), charges: M.atoms.map((a) => a.charge || 0), bonds: M.bonds.map((b) => ({ a: b.a, b: b.b, o: b.o || 1 })),
        xyz: M.src.map((a) => [a.x, a.y, a.z]), rings: LR.map((r) => r.atoms.map((a) => pos.get(a))), amides: LA.map((q) => q.atoms.map((a) => pos.get(a))), hasH: M.hasH, hydrogens: M.hyd.map((h) => h.length), hAtoms: M.hyd.map((h) => h.map((a) => a.index)),
        names: M.src.map((a) => P.name(a)), units: lone.map(label),
      },
      groups: groups.map(({ heavy, ...g }) => g),
      contacts: [...contacts.values()].sort((a, b) => order.get(a.group) - order.get(b.group) || rank[a.type] - rank[b.type] || a.d - b.d),
    };
  }

  M3D.IxDetect = { analyze, ligands, units, molecule, ringsOf, aromaticRings, normal, TYPES, LIMITS, VDW, label, metalEl, elemOf: EL };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.IxDetect;
})(typeof window !== 'undefined' ? window : globalThis);
