/*
 * Protein hazırlama (saf hesap, DOM yok; Node'daki birim testleri de kullanır).
 * Yerleştirme için reseptör: zincir/altloc seçimi, su ve yabancı grupların ayıklanması, pH'a göre kalıntı
 * durumları ve POLAR HİDROJEN yerleştirme. Apolar hidrojen eklenmez (yerleştirme motoru onları birleştirir).
 *
 *   parse(pdbText)            → { atoms, models }  PDB satırlarını alanlara ayırır
 *   toPdb(atoms)              → PDB metni (seriler yeniden numaralanır)
 *   inspect(pdbText)          → { chains, altlocs, waters, hetero, metals, missing, gaps, polarH }
 *   states(atoms, opts)       → kalıntı durumları [{ key, resn, state, charge }]
 *   addPolarH(atoms, opts)    → eklenen hidrojen atomları
 *   prepare(pdbText, opts)    → { pdb, log, states, counts }
 *
 * Neden polar hidrojen: motor bir ağır atomu ancak komşusunda polar hidrojen (HD) varsa H-bağı VERİCİSİ
 * sayar; hidrojensiz reseptörde omurga N–H, Lys, Arg, Trp, Ser/Thr/Tyr bağları skora hiç girmez.
 * Geometri standart değerlerden: N–H 1,01 Å; O–H 0,97 Å; S–H 1,34 Å; sp² düzlemsel, sp³ 109,5°.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const WATER = new Set(['HOH', 'WAT', 'DOD', 'H2O', 'SOL', 'TIP3']);
  const METALS = new Set(['NA', 'MG', 'K', 'CA', 'MN', 'FE', 'ZN', 'CO', 'NI', 'CU', 'CD', 'HG']);
  const AMINO = new Set(['ALA', 'ARG', 'ASN', 'ASP', 'CYS', 'GLN', 'GLU', 'GLY', 'HIS', 'ILE', 'LEU', 'LYS',
    'MET', 'PHE', 'PRO', 'SER', 'THR', 'TRP', 'TYR', 'VAL', 'MSE', 'SEC', 'HID', 'HIE', 'HIP', 'HSD', 'HSE', 'HSP', 'CYX']);
  // Kalıntıların beklenen ağır atomları (eksik yan zincir denetimi)
  const EXPECTED = {
    ALA: ['N', 'CA', 'C', 'O', 'CB'],
    ARG: ['N', 'CA', 'C', 'O', 'CB', 'CG', 'CD', 'NE', 'CZ', 'NH1', 'NH2'],
    ASN: ['N', 'CA', 'C', 'O', 'CB', 'CG', 'OD1', 'ND2'],
    ASP: ['N', 'CA', 'C', 'O', 'CB', 'CG', 'OD1', 'OD2'],
    CYS: ['N', 'CA', 'C', 'O', 'CB', 'SG'],
    GLN: ['N', 'CA', 'C', 'O', 'CB', 'CG', 'CD', 'OE1', 'NE2'],
    GLU: ['N', 'CA', 'C', 'O', 'CB', 'CG', 'CD', 'OE1', 'OE2'],
    GLY: ['N', 'CA', 'C', 'O'],
    HIS: ['N', 'CA', 'C', 'O', 'CB', 'CG', 'ND1', 'CD2', 'CE1', 'NE2'],
    ILE: ['N', 'CA', 'C', 'O', 'CB', 'CG1', 'CG2', 'CD1'],
    LEU: ['N', 'CA', 'C', 'O', 'CB', 'CG', 'CD1', 'CD2'],
    LYS: ['N', 'CA', 'C', 'O', 'CB', 'CG', 'CD', 'CE', 'NZ'],
    MET: ['N', 'CA', 'C', 'O', 'CB', 'CG', 'SD', 'CE'],
    PHE: ['N', 'CA', 'C', 'O', 'CB', 'CG', 'CD1', 'CD2', 'CE1', 'CE2', 'CZ'],
    PRO: ['N', 'CA', 'C', 'O', 'CB', 'CG', 'CD'],
    SER: ['N', 'CA', 'C', 'O', 'CB', 'OG'],
    THR: ['N', 'CA', 'C', 'O', 'CB', 'OG1', 'CG2'],
    TRP: ['N', 'CA', 'C', 'O', 'CB', 'CG', 'CD1', 'CD2', 'NE1', 'CE2', 'CE3', 'CZ2', 'CZ3', 'CH2'],
    TYR: ['N', 'CA', 'C', 'O', 'CB', 'CG', 'CD1', 'CD2', 'CE1', 'CE2', 'CZ', 'OH'],
    VAL: ['N', 'CA', 'C', 'O', 'CB', 'CG1', 'CG2'],
  };
  EXPECTED.MSE = ['N', 'CA', 'C', 'O', 'CB', 'CG', 'SE', 'CE'];
  const HIS_NAMES = new Set(['HIS', 'HID', 'HIE', 'HIP', 'HSD', 'HSE', 'HSP']);

  /* ---------- küçük vektör işlemleri ---------- */
  const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
  const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
  const mul = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const len = (a) => Math.sqrt(dot(a, a));
  const nrm = (a) => { const l = len(a) || 1; return mul(a, 1 / l); };
  const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  /** w'ye dik birim taban (e1, e2) */
  function basis(w) {
    const t = Math.abs(w.x) < 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
    const e1 = nrm(cross(w, t));
    return [e1, cross(w, e1)];
  }
  /** merkeze bağlı tek komşuya göre, açı θ ve burulma φ ile hidrojen yönü */
  function dirAt(center, neighbour, theta, phi, ref) {
    const w = nrm(sub(neighbour, center));
    let e1;
    let e2;
    if (ref) {
      const r = sub(ref, neighbour);
      const perp = sub(r, mul(w, dot(r, w)));
      if (len(perp) > 1e-6) { e1 = nrm(perp); e2 = cross(w, e1); } else [e1, e2] = basis(w);
    } else [e1, e2] = basis(w);
    const p = add(mul(e1, Math.cos(phi)), mul(e2, Math.sin(phi)));
    return nrm(add(mul(w, Math.cos(theta)), mul(p, Math.sin(theta))));
  }
  const RAD = Math.PI / 180;

  /* ---------- PDB okuma/yazma ---------- */
  const trim = (s) => s.trim();
  function parse(pdbText) {
    const atoms = [];
    let models = 0;
    let stop = false;
    for (const line of String(pdbText).split(/\r?\n/)) {
      const rec = line.slice(0, 6).trim();
      if (rec === 'MODEL') { models++; if (models > 1) stop = true; continue; }
      if (rec === 'ENDMDL') { stop = true; continue; }
      if (stop) continue;
      if (rec !== 'ATOM' && rec !== 'HETATM') continue;
      const x = parseFloat(line.slice(30, 38));
      const y = parseFloat(line.slice(38, 46));
      const z = parseFloat(line.slice(46, 54));
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      const name = trim(line.slice(12, 16));
      let el = trim(line.slice(76, 78)).toUpperCase();
      if (!el) el = guessElement(name);
      atoms.push({
        rec,
        het: rec === 'HETATM',
        serial: parseInt(line.slice(6, 11), 10) || atoms.length + 1,
        name,
        alt: line.slice(16, 17).trim(),
        resn: trim(line.slice(17, 20)).toUpperCase(),
        chain: line.slice(21, 22).trim() || 'A',
        resi: parseInt(line.slice(22, 26), 10) || 0,
        icode: line.slice(26, 27).trim(),
        x, y, z,
        occ: parseFloat(line.slice(54, 60)),
        b: parseFloat(line.slice(60, 66)),
        el,
      });
    }
    return { atoms, models: Math.max(1, models) };
  }
  // Atom adından element (PDB adlandırması: ilk iki karakter, rakamlar atılır)
  function guessElement(name) {
    const n = String(name).replace(/[^A-Za-z]/g, '').toUpperCase();
    if (!n) return 'C';
    if (n.length >= 2 && METALS.has(n.slice(0, 2))) return n.slice(0, 2);
    if (/^(CL|BR|SE|ZN|FE|MG|MN|CU|NA|CA|CD|CO|NI|HG)/.test(n) && name.trim().length >= 2 && !/^[HCNOSP]/.test(name.trim())) return n.slice(0, 2);
    return n[0];
  }
  const num = (v, w, d) => (Number.isFinite(v) ? v : 0).toFixed(d).padStart(w);
  function atomLine(a, serial) {
    const el = (a.el || 'C').toUpperCase();
    const nm = a.name.length >= 4 || el.length === 2 ? a.name.padEnd(4).slice(0, 4) : (' ' + a.name).padEnd(4);
    return (a.het ? 'HETATM' : 'ATOM  ') +
      String(serial).padStart(5) + ' ' + nm + (a.alt || ' ').padEnd(1) +
      a.resn.padStart(3).slice(0, 3) + ' ' + (a.chain || 'A').slice(0, 1) +
      String(a.resi).padStart(4) + (a.icode || ' ').padEnd(1) + '   ' +
      num(a.x, 8, 3) + num(a.y, 8, 3) + num(a.z, 8, 3) +
      num(Number.isFinite(a.occ) ? a.occ : 1, 6, 2) + num(Number.isFinite(a.b) ? a.b : 0, 6, 2) +
      '          ' + (el.length === 2 ? el[0] + el[1].toLowerCase() : ' ' + el);
  }
  function toPdb(atoms) {
    const out = [];
    let serial = 0;
    let prev = null;
    for (const a of atoms) {
      if (prev && (prev.chain !== a.chain) && !prev.het) out.push('TER   ' + String(++serial).padStart(5));
      out.push(atomLine(a, ++serial));
      prev = a;
    }
    out.push('END');
    return out.join('\n') + '\n';
  }

  /* ---------- yardımcılar ---------- */
  const key = (a) => `${a.chain}|${a.resi}|${a.icode || ''}`;
  const isWater = (a) => WATER.has(a.resn);
  const isH = (a) => a.el === 'H' || a.el === 'D';
  const isMetal = (a) => METALS.has(a.el);
  function byResidue(atoms) {
    const map = new Map();
    for (const a of atoms) {
      const k = key(a);
      let r = map.get(k);
      if (!r) map.set(k, (r = { key: k, resn: a.resn, chain: a.chain, resi: a.resi, icode: a.icode, atoms: [], by: new Map() }));
      r.atoms.push(a);
      r.by.set(a.name, a);
    }
    return map;
  }
  /** Ağır atomlar arasında uzaklığa dayalı komşuluk (hücreli arama) */
  function neighbours(heavy, cut = 1.95) {
    const cell = 2.2;
    const grid = new Map();
    const gk = (p) => `${Math.floor(p.x / cell)},${Math.floor(p.y / cell)},${Math.floor(p.z / cell)}`;
    heavy.forEach((a, i) => {
      const k = gk(a);
      let b = grid.get(k);
      if (!b) grid.set(k, (b = []));
      b.push(i);
    });
    const out = heavy.map(() => []);
    heavy.forEach((a, i) => {
      const cx = Math.floor(a.x / cell);
      const cy = Math.floor(a.y / cell);
      const cz = Math.floor(a.z / cell);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const b = grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
        if (!b) continue;
        for (const j of b) {
          if (j <= i) continue;
          const o = heavy[j];
          const lim = (a.el === 'S' || o.el === 'S' || a.el === 'SE' || o.el === 'SE') ? 2.35 : cut;
          if (dist(a, o) <= lim) { out[i].push(j); out[j].push(i); }
        }
      }
    });
    return out;
  }

  /* ---------- inceleme ---------- */
  function inspect(pdbText) {
    const { atoms, models } = parse(pdbText);
    const chains = new Map();
    const hetero = new Map();
    const altlocs = new Set();
    let waters = 0;
    let polarH = 0;
    const metals = [];
    for (const a of atoms) {
      if (a.alt) altlocs.add(a.alt);
      if (isWater(a)) { if (a.name === 'O' || a.el === 'O') waters++; continue; }
      if (isMetal(a) && a.het) { metals.push({ el: a.el, chain: a.chain, resi: a.resi }); continue; }
      if (a.het && !AMINO.has(a.resn)) { hetero.set(a.resn, (hetero.get(a.resn) || 0) + 1); continue; }
      if (isH(a)) { polarH++; continue; }
      let c = chains.get(a.chain);
      if (!c) chains.set(a.chain, (c = { id: a.chain, atoms: 0, residues: new Set() }));
      c.atoms++;
      c.residues.add(key(a));
    }
    // eksik yan zincir atomları ve zincir kopuklukları
    const res = byResidue(atoms.filter((a) => !isWater(a) && !isH(a)));
    const missing = [];
    const gaps = [];
    const ordered = [...res.values()].filter((r) => AMINO.has(r.resn));
    for (const r of ordered) {
      const want = EXPECTED[r.resn === 'HSD' || r.resn === 'HID' || r.resn === 'HIE' || r.resn === 'HIP' || r.resn === 'HSE' || r.resn === 'HSP' ? 'HIS' : (r.resn === 'CYX' ? 'CYS' : r.resn)];
      if (!want) continue;
      const lack = want.filter((n) => !r.by.has(n));
      if (lack.length) missing.push({ key: r.key, resn: r.resn, resi: r.resi, chain: r.chain, missing: lack });
    }
    for (let i = 1; i < ordered.length; i++) {
      const a = ordered[i - 1];
      const b = ordered[i];
      if (a.chain !== b.chain) continue;
      const c = a.by.get('C');
      const n = b.by.get('N');
      if (c && n && dist(c, n) > 2.0) gaps.push({ chain: a.chain, from: a.resi, to: b.resi, d: +dist(c, n).toFixed(2) });
    }
    return {
      models,
      chains: [...chains.values()].map((c) => ({ id: c.id, atoms: c.atoms, residues: c.residues.size })),
      altlocs: [...altlocs].sort(),
      waters,
      hetero: [...hetero.entries()].map(([resn, count]) => ({ resn, count })).sort((a, b) => b.count - a.count),
      metals,
      missing,
      gaps,
      polarH,
    };
  }

  /* ---------- kalıntı durumları (pH) ---------- */
  /**
   * pH'a göre durum: ASP/GLU yüklü (pH > 4,5), LYS/ARG yüklü, CYS nötr (pH < 8; disülfit ise CYX),
   * HIS tautomeri çevreye göre (pH < 6,5 ise HIP). opts.states ile kalıntı tek tek değiştirilebilir.
   */
  function states(atoms, opts = {}) {
    const pH = Number.isFinite(opts.pH) ? opts.pH : 7.4;
    const force = opts.states || {};
    const heavy = atoms.filter((a) => !isH(a));
    const res = byResidue(heavy);
    const list = [];
    // disülfit
    const sg = heavy.filter((a) => a.name === 'SG');
    const ss = new Set();
    for (let i = 0; i < sg.length; i++) for (let j = i + 1; j < sg.length; j++) {
      if (dist(sg[i], sg[j]) < 2.5) { ss.add(key(sg[i])); ss.add(key(sg[j])); }
    }
    const polar = heavy.filter((a) => a.el === 'O' || a.el === 'N'); // kristal suları da H-bağı eşidir
    for (const r of res.values()) {
      const base = HIS_NAMES.has(r.resn) ? 'HIS' : (r.resn === 'CYX' ? 'CYS' : r.resn);
      if (!AMINO.has(r.resn)) continue;
      let state = base;
      let charge = 0;
      if (base === 'ASP') { state = pH > 4.0 ? 'ASP' : 'ASH'; charge = state === 'ASP' ? -1 : 0; }
      else if (base === 'GLU') { state = pH > 4.4 ? 'GLU' : 'GLH'; charge = state === 'GLU' ? -1 : 0; }
      else if (base === 'LYS') { state = pH < 10.5 ? 'LYS' : 'LYN'; charge = state === 'LYS' ? 1 : 0; }
      else if (base === 'ARG') { state = pH < 12.5 ? 'ARG' : 'ARN'; charge = state === 'ARG' ? 1 : 0; }
      else if (base === 'CYS') {
        if (ss.has(r.key)) { state = 'CYX'; charge = 0; } else { state = pH < 8.3 ? 'CYS' : 'CYM'; charge = state === 'CYS' ? 0 : -1; }
      } else if (base === 'HIS') {
        state = hisState(r, polar, pH);
        charge = state === 'HIP' ? 1 : 0;
      }
      if (force[r.key]) { state = force[r.key]; charge = chargeOf(state); }
      list.push({ key: r.key, chain: r.chain, resi: r.resi, resn: r.resn, state, charge });
    }
    return list;
  }
  function chargeOf(state) {
    if (state === 'HIP' || state === 'LYS' || state === 'ARG') return state === 'HIP' ? 1 : 1;
    if (state === 'ASP' || state === 'GLU' || state === 'CYM') return -1;
    return 0;
  }
  /** His tautomeri: hangi azot çevresinde alıcı bulursa onu verici yapmak daha iyidir */
  function hisState(r, polar, pH) {
    const nd1 = r.by.get('ND1');
    const ne2 = r.by.get('NE2');
    if (!nd1 || !ne2) return 'HIE';
    const score = (n) => {
      let s = 0;
      for (const p of polar) {
        if (key(p) === r.key) continue;
        const d = dist(n, p);
        if (d < 3.5 && d > 2.2) s += 3.5 - d;
      }
      return s;
    };
    const sd = score(nd1);
    const se = score(ne2);
    if (pH < 6.0 && sd > 0.3 && se > 0.3) return 'HIP';
    return sd > se + 0.15 ? 'HID' : 'HIE';
  }

  /* ---------- polar hidrojen ---------- */
  const NH = 1.01;
  const OH = 0.97;
  const SH = 1.34;
  /**
   * Polar hidrojenleri yerleştirir. atoms: ağır atomlar (H'siz). stateMap: key → durum.
   * Dönebilen O–H/S–H/N–H₃ için 30°'lik tarama yapılır; en çok hidrojen bağı veren açı seçilir.
   */
  function addPolarH(atoms, opts = {}) {
    const heavy = atoms.filter((a) => !isH(a));
    const res = byResidue(heavy);
    const stateMap = new Map((opts.states || states(heavy, opts)).map((s) => [s.key, s.state]));
    const nb = neighbours(heavy);
    const idx = new Map(heavy.map((a, i) => [a, i]));
    // alıcı adayları (hidrojen bağı taraması için): O ve N
    const acceptors = heavy.filter((a) => a.el === 'O' || a.el === 'N' || a.el === 'S');
    const out = [];
    const mk = (parent, name, p) => ({
      rec: parent.het ? 'HETATM' : 'ATOM', het: parent.het, serial: 0, name, alt: '',
      resn: parent.resn, chain: parent.chain, resi: parent.resi, icode: parent.icode,
      x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), occ: 1, b: 0, el: 'H', polar: true, on: parent.name,
    });
    // Hidrojen bağı puanı: verici–alıcı 2,3–3,6 Å ve hidrojen alıcı yönünde (D–H···A ≳ 120°).
    // Eşik yerine sürekli puan: tarama her zaman en iyi yöne kayar, ızgara adımında sıçrama olmaz.
    function hbScore(donor, hpos) {
      let s = 0;
      for (const a of acceptors) {
        if (a === donor) continue;
        const dd = dist(donor, a);
        if (dd < 2.3 || dd > 3.6) continue;
        const c = dot(nrm(sub(hpos, donor)), nrm(sub(a, donor))); // 1: tam hizalı
        if (c <= 0.34) continue; // ~70°'den fazla sapma: katkısız
        s += (3.6 - dd) * c * c;
      }
      return s;
    }
    /** Dönebilen tek hidrojen: açı θ, 12 adım tarama (ref varsa düzlemsel seçenekler önce) */
    function rotatableH(center, neighbour, theta, length, ref, steps) {
      let best = null;
      const n = steps || 24;
      for (let i = 0; i < n; i++) {
        const phi = (2 * Math.PI * i) / n;
        const p = add(center, mul(dirAt(center, neighbour, theta, phi, ref), length));
        const s = hbScore(center, p) + (ref && (i === n / 2) ? 0.05 : 0); // eşitlikte anti konum
        if (!best || s > best.s) best = { s, p };
      }
      return best.p;
    }
    function sp2H(center, n1, n2, length) {
      const d = nrm(mul(add(nrm(sub(n1, center)), nrm(sub(n2, center))), -1));
      return add(center, mul(d, length));
    }
    /** sp² NH₂: komşunun düzleminde ±120° */
    function sp2H2(center, neighbour, planeRef, length) {
      const w = nrm(sub(neighbour, center));
      let normal = planeRef ? cross(sub(planeRef, neighbour), w) : null;
      if (!normal || len(normal) < 1e-6) normal = basis(w)[0];
      const q = nrm(cross(nrm(normal), w));
      const c = Math.cos(120 * RAD);
      const s = Math.sin(120 * RAD);
      return [
        add(center, mul(nrm(add(mul(w, c), mul(q, s))), length)),
        add(center, mul(nrm(add(mul(w, c), mul(q, -s))), length)),
      ];
    }
    /** NH₃⁺: üç hidrojen, 109,5°, 120° aralıklı; en iyi burulma seçilir */
    function nh3(center, neighbour, length) {
      let best = null;
      for (let i = 0; i < 24; i++) {
        const phi = (2 * Math.PI * i) / 24;
        const ps = [0, 1, 2].map((k) => add(center, mul(dirAt(center, neighbour, 109.5 * RAD, phi + k * 120 * RAD), length)));
        const s = ps.reduce((acc, p) => acc + hbScore(center, p), 0);
        if (!best || s > best.s) best = { s, ps };
      }
      return best.ps;
    }
    const prevC = new Map(); // kalıntı → önceki kalıntının C atomu
    const ordered = [...res.values()];
    for (let i = 1; i < ordered.length; i++) {
      const a = ordered[i - 1];
      const b = ordered[i];
      if (a.chain !== b.chain) continue;
      const c = a.by.get('C');
      const n = b.by.get('N');
      if (c && n && dist(c, n) <= 2.0) prevC.set(b.key, c);
    }

    for (const r of res.values()) {
      const state = stateMap.get(r.key) || (HIS_NAMES.has(r.resn) ? 'HIE' : r.resn);
      if (isWater(r.atoms[0])) {
        if (opts.waterH) {
          const o = r.by.get('O') || r.atoms[0];
          // iki hidrojen: en iyi yöne bir tane, ötekisi 104,5° ile taranır
          const h1 = rotatableH(o, { x: o.x + 1, y: o.y, z: o.z }, 90 * RAD, OH, null, 24);
          const h2 = (() => {
            let best = null;
            const w = nrm(sub(h1, o));
            const [e1, e2] = basis(w);
            for (let i = 0; i < 12; i++) {
              const phi = (2 * Math.PI * i) / 12;
              const p = add(o, mul(nrm(add(mul(w, Math.cos(104.5 * RAD)), mul(add(mul(e1, Math.cos(phi)), mul(e2, Math.sin(phi))), Math.sin(104.5 * RAD)))), OH));
              const s = hbScore(o, p);
              if (!best || s > best.s) best = { s, p };
            }
            return best.p;
          })();
          out.push(mk(o, 'H1', h1), mk(o, 'H2', h2));
        }
        continue;
      }
      if (!AMINO.has(r.resn)) continue; // yabancı grup/ligand: burada H eklenmez
      const g = (n) => r.by.get(n);
      // omurga N–H
      const N = g('N');
      const CA = g('CA');
      if (N && CA && r.resn !== 'PRO') {
        const c = prevC.get(r.key);
        if (c) out.push(mk(N, 'H', sp2H(N, c, CA, NH)));
        // öncesi olmayan kalıntı (zincir başı ya da kopukluk sonrası) serbest N ucu sayılır
        else for (const [i, p] of nh3(N, CA, NH).entries()) out.push(mk(N, `H${i + 1}`, p));
      }
      const base = HIS_NAMES.has(r.resn) ? 'HIS' : (r.resn === 'CYX' ? 'CYS' : r.resn);
      switch (base) {
        case 'SER': { const o = g('OG'); const cb = g('CB'); if (o && cb) out.push(mk(o, 'HG', rotatableH(o, cb, 109.5 * RAD, OH, g('CA')))); break; }
        case 'THR': { const o = g('OG1'); const cb = g('CB'); if (o && cb) out.push(mk(o, 'HG1', rotatableH(o, cb, 109.5 * RAD, OH, g('CA')))); break; }
        case 'TYR': { const o = g('OH'); const cz = g('CZ'); if (o && cz) out.push(mk(o, 'HH', rotatableH(o, cz, 109.5 * RAD, OH, g('CE1'), 2))); break; }
        case 'CYS': { const s = g('SG'); const cb = g('CB'); if (state !== 'CYX' && state !== 'CYM' && s && cb) out.push(mk(s, 'HG', rotatableH(s, cb, 96 * RAD, SH, g('CA')))); break; }
        case 'LYS': {
          const nz = g('NZ'); const ce = g('CE');
          if (nz && ce) {
            const ps = nh3(nz, ce, NH);
            if (state === 'LYN') out.push(mk(nz, 'HZ1', ps[0]), mk(nz, 'HZ2', ps[1]));
            else ps.forEach((p, i) => out.push(mk(nz, `HZ${i + 1}`, p)));
          }
          break;
        }
        case 'ARG': {
          const ne = g('NE'); const cd = g('CD'); const cz = g('CZ');
          if (ne && cd && cz) out.push(mk(ne, 'HE', sp2H(ne, cd, cz, NH)));
          const nh1 = g('NH1'); const nh2 = g('NH2');
          if (nh1 && cz) sp2H2(nh1, cz, ne || nh2, NH).forEach((p, i) => out.push(mk(nh1, `HH1${i + 1}`, p)));
          if (nh2 && cz && state !== 'ARN') sp2H2(nh2, cz, ne || nh1, NH).forEach((p, i) => out.push(mk(nh2, `HH2${i + 1}`, p)));
          break;
        }
        case 'ASN': { const n = g('ND2'); const cg = g('CG'); if (n && cg) sp2H2(n, cg, g('OD1'), NH).forEach((p, i) => out.push(mk(n, `HD2${i + 1}`, p))); break; }
        case 'GLN': { const n = g('NE2'); const cd = g('CD'); if (n && cd) sp2H2(n, cd, g('OE1'), NH).forEach((p, i) => out.push(mk(n, `HE2${i + 1}`, p))); break; }
        case 'TRP': { const n = g('NE1'); if (n && g('CD1') && g('CE2')) out.push(mk(n, 'HE1', sp2H(n, g('CD1'), g('CE2'), NH))); break; }
        case 'HIS': {
          const nd1 = g('ND1'); const ne2 = g('NE2');
          if (nd1 && (state === 'HID' || state === 'HIP') && g('CG') && g('CE1')) out.push(mk(nd1, 'HD1', sp2H(nd1, g('CG'), g('CE1'), NH)));
          if (ne2 && (state === 'HIE' || state === 'HIP') && g('CD2') && g('CE1')) out.push(mk(ne2, 'HE2', sp2H(ne2, g('CD2'), g('CE1'), NH)));
          break;
        }
        case 'ASP': { const o = g('OD2'); const cg = g('CG'); if (state === 'ASH' && o && cg) out.push(mk(o, 'HD2', rotatableH(o, cg, 109.5 * RAD, OH, g('OD1'), 2))); break; }
        case 'GLU': { const o = g('OE2'); const cd = g('CD'); if (state === 'GLH' && o && cd) out.push(mk(o, 'HE2', rotatableH(o, cd, 109.5 * RAD, OH, g('OE1'), 2))); break; }
        default: break;
      }
      void idx; void nb;
    }
    return out;
  }

  /* ---------- hazırlama ---------- */
  /**
   * opts: { chain:'*'|'A'|['A','B'], altloc:'first'|'highest', waters:'drop'|'keep'|'pocket',
   *         pocket:{ center, radius }, hetero:'drop'|'keep', keepLigand:'03P', keepMetals:true,
   *         pH:7.4, addH:true, waterH:true, states:{key:state} }
   */
  function prepare(pdbText, opts = {}) {
    const o = {
      chain: '*', altloc: 'highest', waters: 'drop', hetero: 'drop', keepMetals: true,
      pH: 7.4, addH: true, waterH: true, ...opts,
    };
    const { atoms } = parse(pdbText);
    const log = [];
    const counts = { input: atoms.length, waters: 0, hetero: 0, altloc: 0, hydrogens: 0, kept: 0, chains: 0 };
    const chains = o.chain === '*' || !o.chain ? null : new Set([].concat(o.chain));
    let kept = [];
    const dropped = new Map();
    for (const a of atoms) {
      if (isWater(a)) {
        counts.waters++;
        const inPocket = o.waters === 'pocket' && o.pocket && dist(a, o.pocket.center) <= (o.pocket.radius || 8);
        if (o.waters === 'keep' || inPocket) kept.push(a);
        continue;
      }
      if (isMetal(a) && a.het) { if (o.keepMetals !== false) kept.push(a); else dropped.set(a.el, (dropped.get(a.el) || 0) + 1); continue; }
      if (a.het && !AMINO.has(a.resn)) {
        counts.hetero++;
        if (o.hetero === 'keep' || (o.keepLigand && a.resn === o.keepLigand)) kept.push(a);
        else dropped.set(a.resn, (dropped.get(a.resn) || 0) + 1);
        continue;
      }
      if (chains && !chains.has(a.chain)) continue;
      kept.push(a);
    }
    // altloc: 'first' → yalnız boş ya da ilk harf; 'highest' → en yüksek işgalli
    if (o.altloc !== 'all') {
      const best = new Map();
      for (const a of kept) {
        if (!a.alt) continue;
        const k = `${key(a)}|${a.name}`;
        const cur = best.get(k);
        const occ = Number.isFinite(a.occ) ? a.occ : 0;
        if (!cur || (o.altloc === 'highest' ? occ > cur.occ : a.alt < cur.alt)) best.set(k, { alt: a.alt, occ });
      }
      const before = kept.length;
      kept = kept.filter((a) => !a.alt || best.get(`${key(a)}|${a.name}`).alt === a.alt);
      counts.altloc = before - kept.length;
      for (const a of kept) if (a.alt) a.alt = '';
    }
    // var olan hidrojenler atılır; polar olanları kendimiz koyarız (tutarlı geometri)
    const hadH = kept.some(isH);
    kept = kept.filter((a) => !isH(a));
    const st = states(kept, o);
    let hs = [];
    if (o.addH !== false) {
      hs = addPolarH(kept, { ...o, states: st });
      counts.hydrogens = hs.length;
    }
    // hidrojenleri bağlı oldukları atomdan hemen sonra yaz (okunur PDB)
    const byParent = new Map();
    for (const h of hs) {
      const k = `${key(h)}|${h.on}`;
      let list = byParent.get(k);
      if (!list) byParent.set(k, (list = []));
      list.push(h);
    }
    const final = [];
    for (const a of kept) {
      final.push(a);
      const list = byParent.get(`${key(a)}|${a.name}`);
      if (list) for (const h of list) final.push(h);
    }
    counts.kept = final.length;
    counts.chains = new Set(final.filter((a) => !a.het).map((a) => a.chain)).size;
    // günlük
    if (chains) log.push(`Zincir: ${[...chains].join(', ')}`);
    if (counts.waters) log.push(o.waters === 'keep' ? `${counts.waters} su tutuldu` : o.waters === 'pocket' ? `${counts.waters} sudan cebe yakın olanlar tutuldu` : `${counts.waters} su atıldı`);
    if (dropped.size) log.push(`Atılan gruplar: ${[...dropped.entries()].map(([k, v]) => `${k} (${v} atom)`).join(', ')}`);
    if (counts.altloc) log.push(`${counts.altloc} alternatif konum atıldı (${o.altloc === 'highest' ? 'en yüksek işgal tutuldu' : 'ilk harf tutuldu'})`);
    if (hadH) log.push('Dosyadaki hidrojenler yenilendi');
    if (counts.hydrogens) log.push(`${counts.hydrogens} polar hidrojen eklendi (pH ${o.pH})`);
    const special = st.filter((s) => s.state !== s.resn && !(HIS_NAMES.has(s.resn) && s.state === 'HIE'));
    if (special.length) log.push(`Durumu değişen kalıntılar: ${special.slice(0, 12).map((s) => `${s.resn}${s.resi}→${s.state}`).join(', ')}${special.length > 12 ? ` (+${special.length - 12})` : ''}`);
    return { pdb: toPdb(final), atoms: final, log, states: st, counts };
  }

  M3D.PrepProtein = { parse, toPdb, inspect, states, addPolarH, prepare, EXPECTED, WATER, METALS, guessElement };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.PrepProtein;
})(typeof window !== 'undefined' ? window : globalThis);
