/*
 * Kenetlenme hazırlığı (saf işlevler): molekül → AutoDock PDBQT. Vina atom türlerine ve ligand için
 * burulma ağacına (ROOT/BRANCH) göre yazar. Yükler 0 kabul edilir (Vina öntanımlı skorlama elektrostatiği
 * kullanmaz). Aromatiklik ve H-bağı akseptörlüğü RDKit ile algılanır; koordinatlar ve elementler molblock'tan.
 *
 *   DockPrep.parseMolblock(mol) → { atoms:[{el,x,y,z}], bonds:[{a,b,order}] }
 *   DockPrep.atomTypes(RD, molblock) → [AutoDock türü, …]  (molblock atom sırasıyla)
 *   DockPrep.ligandPDBQT(RD, molblock, { name }) → { pdbqt, torsions, atomMap }
 *   DockPrep.receptorPDBQT(RD, molblock) → { pdbqt, atomCount }
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  function parseMolblock(mol) {
    const lines = String(mol).split(/\r?\n/);
    const counts = lines[3];
    const na = parseInt(counts.slice(0, 3), 10);
    const nb = parseInt(counts.slice(3, 6), 10);
    const atoms = [];
    for (let i = 0; i < na; i++) {
      const l = lines[4 + i];
      atoms.push({ x: parseFloat(l.slice(0, 10)), y: parseFloat(l.slice(10, 20)), z: parseFloat(l.slice(20, 30)), el: l.slice(31, 34).trim() });
    }
    const bonds = [];
    for (let i = 0; i < nb; i++) {
      const l = lines[4 + na + i];
      bonds.push({ a: parseInt(l.slice(0, 3), 10) - 1, b: parseInt(l.slice(3, 6), 10) - 1, order: parseInt(l.slice(6, 9), 10) || 1 });
    }
    return { atoms, bonds };
  }

  // RDKit ile aromatik atom ve H-bağı akseptörü indekslerini çıkar (molblock atom sırasıyla)
  function perceive(RD, molblock) {
    const m = RD.get_mol(molblock, JSON.stringify({ removeHs: false, sanitize: true }));
    if (!m) throw new Error('Yapı okunamadı.');
    try {
      const matchSet = (smarts) => {
        const q = RD.get_qmol(smarts);
        const raw = m.get_substruct_matches(q);
        q.delete();
        const out = new Set();
        if (raw && raw !== '{}') for (const hit of JSON.parse(raw)) for (const a of hit.atoms || []) out.add(a);
        return out;
      };
      return {
        aromatic: matchSet('[a]'),
        acceptor: matchSet('[$([O;!$([OX2](C)C=O);!$(O=N)]),$([#7;!$([nX3]);!$([NX3]C=O);!$([NX4]);!$([N]=*)]),$([#16X2;!$(S=O)])]'),
        donorH: matchSet('[#1][#7,#8]'), // polar H (N-H, O-H)
      };
    } finally {
      m.delete();
    }
  }

  // Dönebilen bağlar: tek, halka dışı, iki ucu da uçsuz (en az bir ağır komşu daha), amid C-N hariç
  function rotatableBonds(RD, molblock) {
    const m = RD.get_mol(molblock, JSON.stringify({ removeHs: false }));
    try {
      const q = RD.get_qmol('[!$(*#*)&!D1&!$(C(F)(F)F)&!$(C(Cl)(Cl)Cl)&!$(C(Br)(Br)Br)&!$([CD3](=[N,O,S])-!@[#7,O,S!D1])&!$([#7,O,S!D1]-!@[CD3]=[N,O,S])&!$([CD3](=[N+])-!@[#7!D1])&!$([#7!D1]-!@[CD3]=[N+])]-!@[!$(*#*)&!D1&!$(C(F)(F)F)&!$(C(Cl)(Cl)Cl)&!$(C(Br)(Br)Br)]');
      const raw = m.get_substruct_matches(q);
      q.delete();
      const out = [];
      if (raw && raw !== '{}') for (const hit of JSON.parse(raw)) if (hit.atoms && hit.atoms.length === 2) out.push([hit.atoms[0], hit.atoms[1]]);
      return out;
    } finally {
      m.delete();
    }
  }

  function atomTypes(RD, molblock) {
    const { atoms, bonds } = parseMolblock(molblock);
    const per = perceive(RD, molblock);
    const neigh = atoms.map(() => []);
    for (const b of bonds) {
      neigh[b.a].push(b.b);
      neigh[b.b].push(b.a);
    }
    return atoms.map((at, i) => {
      const el = at.el;
      if (el === 'H') return per.donorH.has(i) ? 'HD' : 'H';
      if (el === 'C') return per.aromatic.has(i) ? 'A' : 'C';
      if (el === 'N') return per.acceptor.has(i) ? 'NA' : 'N';
      if (el === 'O') return per.acceptor.has(i) ? 'OA' : 'O';
      if (el === 'S') return per.acceptor.has(i) ? 'SA' : 'S';
      return el; // F, Cl, Br, I, P, metaller…
    });
  }

  const f = (n, w, d = 3) => n.toFixed(d).padStart(w);
  function pdbqtLine(serial, name, resn, resi, x, y, z, type, charge = 0, chain = 'A') {
    const atomName = (name.length < 4 ? ' ' + name : name).padEnd(4).slice(0, 4);
    return (
      'ATOM  ' +
      String(serial).padStart(5) +
      ' ' +
      atomName +
      ' ' +
      resn.padEnd(3).slice(0, 3) +
      ' ' + (chain || 'A').slice(0, 1) +
      String(resi).padStart(4) +
      '    ' +
      f(x, 8) +
      f(y, 8) +
      f(z, 8) +
      '  0.00  0.00    ' +
      charge.toFixed(3).padStart(6) +
      ' ' +
      type.padEnd(2)
    );
  }

  // Ligand: burulma ağacı. Dönebilen bağlar çıkarılıp rijit parçalara ayrılır; en büyük parça ROOT.
  function ligandPDBQT(RD, molblock, { name = 'LIG' } = {}) {
    const { atoms, bonds } = parseMolblock(molblock);
    const types = atomTypes(RD, molblock);
    // AutoDock: apolar hidrojenler birleştirilir (yazılmaz, dönebilen bağ sayılmaz)
    const keep = atoms.map((a, i) => types[i] !== 'H');
    // Ağır-atom derecesi (apolar H sayılmaz): uçta kalan metil/amin dönüşleri etkin burulma değildir
    const heavyDeg = atoms.map(() => 0);
    for (const b of bonds) {
      if (keep[b.a] && keep[b.b]) {
        heavyDeg[b.a]++;
        heavyDeg[b.b]++;
      }
    }
    const rot = rotatableBonds(RD, molblock).filter(([a, b]) => keep[a] && keep[b] && heavyDeg[a] >= 2 && heavyDeg[b] >= 2);
    const rotKey = new Set(rot.map(([a, b]) => (a < b ? `${a}_${b}` : `${b}_${a}`)));
    // Rijit parça grafiği: yalnızca tutulan atomlar, dönebilen bağlar hariç komşuluk
    const adj = atoms.map(() => []);
    for (const b of bonds) {
      if (!keep[b.a] || !keep[b.b]) continue;
      const key = b.a < b.b ? `${b.a}_${b.b}` : `${b.b}_${b.a}`;
      if (!rotKey.has(key)) {
        adj[b.a].push(b.b);
        adj[b.b].push(b.a);
      }
    }
    // Bağlı bileşenler (rijit parçalar) — yalnızca tutulan atomlar
    const frag = atoms.map(() => -1);
    let nf = 0;
    for (let i = 0; i < atoms.length; i++) {
      if (!keep[i] || frag[i] >= 0) continue;
      const stack = [i];
      frag[i] = nf;
      while (stack.length) {
        const u = stack.pop();
        for (const v of adj[u]) if (frag[v] < 0) {
          frag[v] = nf;
          stack.push(v);
        }
      }
      nf++;
    }
    // Parça büyüklükleri; ROOT = en çok ağır atomlu parça
    const size = new Array(nf).fill(0);
    for (let i = 0; i < atoms.length; i++) if (keep[i] && frag[i] >= 0) size[frag[i]]++;
    let rootFrag = 0;
    for (let k = 1; k < nf; k++) if (size[k] > size[rootFrag]) rootFrag = k;
    // Parçalar arası dönebilen bağ kenarları
    const fedges = []; // { fa, fb, a, b }
    for (const [a, b] of rot) if (frag[a] !== frag[b]) fedges.push({ fa: frag[a], fb: frag[b], a, b });

    let serial = 0;
    const atomMap = new Array(atoms.length).fill(0); // molblock indeksi → PDBQT serisi
    const visitedFrag = new Set();
    const atomLine = (i) => {
      serial++;
      atomMap[i] = serial;
      return pdbqtLine(serial, atoms[i].el, name, 1, atoms[i].x, atoms[i].y, atoms[i].z, types[i]);
    };
    // Bir parçayı ve altındaki tüm dalları yazar. AutoDock kuralı: bir dalın bağlanma atomu (ca)
    // o dalın İLK yazılan atomu olmalı; böylece BRANCH'in ikinci numarası (serial+1) ENDBRANCH ile
    // tutarlı olur. entry verilirse o atom önce yazılır.
    function emitFragInto(lines, fk, entry) {
      visitedFrag.add(fk);
      const order = [];
      if (entry != null && frag[entry] === fk) order.push(entry);
      for (let i = 0; i < atoms.length; i++) if (frag[i] === fk && i !== entry) order.push(i);
      for (const i of order) lines.push(atomLine(i));
      for (const e of fedges) {
        let child = null;
        let pa = null;
        let ca = null;
        if (e.fa === fk && !visitedFrag.has(e.fb)) [child, pa, ca] = [e.fb, e.a, e.b];
        else if (e.fb === fk && !visitedFrag.has(e.fa)) [child, pa, ca] = [e.fa, e.b, e.a];
        if (child != null) {
          // serial = şu ana dek yazılan atom sayısı; çocuğun ilk atomu (ca) serial+1 alacak
          const head = `BRANCH ${String(atomMap[pa]).padStart(3)} ${String(serial + 1).padStart(3)}`;
          lines.push(head);
          emitFragInto(lines, child, ca);
          lines.push(`ENDBRANCH ${String(atomMap[pa]).padStart(3)} ${String(atomMap[ca]).padStart(3)}`);
        }
      }
    }
    // ROOT parçası (atomları ROOT/ENDROOT arasında), sonra ROOT'tan çıkan dallar
    visitedFrag.add(rootFrag);
    const rootAtoms = [];
    for (let i = 0; i < atoms.length; i++) if (frag[i] === rootFrag) rootAtoms.push(atomLine(i));
    const body = ['ROOT', ...rootAtoms, 'ENDROOT'];
    for (const e of fedges) {
      let child = null;
      let pa = null;
      let ca = null;
      if (e.fa === rootFrag && !visitedFrag.has(e.fb)) [child, pa, ca] = [e.fb, e.a, e.b];
      else if (e.fb === rootFrag && !visitedFrag.has(e.fa)) [child, pa, ca] = [e.fa, e.b, e.a];
      if (child != null) {
        const head = `BRANCH ${String(atomMap[pa]).padStart(3)} ${String(serial + 1).padStart(3)}`;
        const sub = [];
        emitFragInto(sub, child, ca);
        body.push(head, ...sub, `ENDBRANCH ${String(atomMap[pa]).padStart(3)} ${String(atomMap[ca]).padStart(3)}`);
      }
    }
    // AutoDock PDBQT: TORSDOF dosyanın SON satırıdır (ROOT/BRANCH yapısından sonra)
    const pdbqt = `REMARK  MolView ligand\n${body.join('\n')}\nTORSDOF ${fedges.length}\n`;
    return { pdbqt, torsions: fedges.length, atomMap };
  }

  /* ---------- Reseptör ---------- */
  // Protein PDB → PDBQT. Polar hidrojenler (N–H, O–H) HD olarak yazılır: motor bir ağır atomu ancak
  // komşusunda HD varsa H-bağı VERİCİSİ sayar (kaynak: model.cpp assign_types/bonded_to_HD). S–H standart
  // polar hidrojenler HD yazılır (motorun tür tablosunda HS/NS/OS yok: HS yazılırsa çözümleyici çöker).
  // Apolar (C–H) hidrojenler birleştirilir.
  const AROM_C = {
    PHE: new Set(['CG', 'CD1', 'CD2', 'CE1', 'CE2', 'CZ']),
    TYR: new Set(['CG', 'CD1', 'CD2', 'CE1', 'CE2', 'CZ']),
    TRP: new Set(['CG', 'CD1', 'CD2', 'CE2', 'CE3', 'CZ2', 'CZ3', 'CH2']),
    HIS: new Set(['CG', 'CD2', 'CE1']),
  };
  for (const alias of ['HID', 'HIE', 'HIP', 'HSD', 'HSE', 'HSP']) AROM_C[alias] = AROM_C.HIS;
  AROM_C.TRP.add('CH2');
  const HIS_N = new Set(['ND1', 'NE2']);
  const HIS_RES = new Set(['HIS', 'HID', 'HIE', 'HIP', 'HSD', 'HSE', 'HSP']);
  const WATER_RES = new Set(['HOH', 'WAT', 'DOD', 'H2O', 'SOL', 'TIP3']);
  const RECEPTOR_METALS = new Set(['NA', 'MG', 'K', 'CA', 'MN', 'FE', 'ZN', 'CO', 'NI', 'CU', 'CD', 'HG']);
  function receptorType(resn, atomName, el) {
    if (el === 'C') return (AROM_C[resn] && AROM_C[resn].has(atomName)) ? 'A' : 'C';
    if (el === 'N') return HIS_RES.has(resn) && HIS_N.has(atomName) ? 'NA' : 'N';
    if (el === 'O') return 'OA';
    if (el === 'S') return 'SA';
    return el;
  }
  /** H atomlarının bağlı olduğu ağır atomu bulur (hücreli arama, ≤ 1,35 Å) */
  function attachHydrogens(heavy, hydro) {
    const cell = 1.6;
    const grid = new Map();
    const gk = (p) => `${Math.floor(p.x / cell)},${Math.floor(p.y / cell)},${Math.floor(p.z / cell)}`;
    heavy.forEach((a, i) => {
      const k = gk(a);
      let b = grid.get(k);
      if (!b) grid.set(k, (b = []));
      b.push(i);
    });
    const out = [];
    for (const h of hydro) {
      const cx = Math.floor(h.x / cell);
      const cy = Math.floor(h.y / cell);
      const cz = Math.floor(h.z / cell);
      let best = -1;
      let bd = 1.35;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const b = grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
        if (!b) continue;
        for (const j of b) {
          const a = heavy[j];
          const d = Math.hypot(a.x - h.x, a.y - h.y, a.z - h.z);
          if (d < bd) { bd = d; best = j; }
        }
      }
      out.push({ h, parent: best });
    }
    return out;
  }
  /**
   * receptorPDBQT(pdbText, opts) → { pdbqt, atomCount, donors, hydrogens }
   * opts: { excludeLigand, keepMetals, keepWaters, keepHetero }
   * donors: HD taşıyan ağır atom sayısı (hazırlığın işe yaradığının ölçüsü).
   */
  /** PDB metnindeki atomları ağır/hidrojen olarak ayırır (reseptör ve esnek yan zincir yazıcıları kullanır). */
  function parseReceptorAtoms(pdbText, { excludeLigand = null, keepMetals = true, keepWaters = false } = {}) {
    const heavy = [];
    const hydro = [];
    for (const line of String(pdbText).split(/\r?\n/)) {
      const rec = line.slice(0, 6).trim();
      if (rec !== 'ATOM' && rec !== 'HETATM') continue;
      const resn = line.slice(17, 20).trim().toUpperCase();
      const water = WATER_RES.has(resn);
      if (water && !keepWaters) continue;
      if (excludeLigand && resn === excludeLigand) continue;
      const atomName = line.slice(12, 16).trim();
      let el = line.slice(76, 78).trim().toUpperCase();
      if (!el) el = atomName.replace(/[^A-Za-z]/g, '').slice(0, 1);
      const x = parseFloat(line.slice(30, 38));
      const y = parseFloat(line.slice(38, 46));
      const z = parseFloat(line.slice(46, 54));
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      const isHet = rec === 'HETATM';
      const metal = RECEPTOR_METALS.has(el);
      if (isHet && metal && !keepMetals) continue;
      const rec2 = {
        name: atomName, resn, el,
        resi: parseInt(line.slice(22, 26), 10) || 1,
        chain: line.slice(21, 22).trim() || 'A',
        x, y, z, het: isHet, metal, water,
      };
      if (el === 'H' || el === 'D') hydro.push(rec2); else heavy.push(rec2);
    }
    return { heavy, hydro };
  }

  const resKey = (a) => `${a.chain}|${a.resi}`;
  const BACKBONE = new Set(['N', 'C', 'O', 'OXT', 'OT1', 'OT2']);

  function receptorPDBQT(pdbText, { excludeLigand = null, keepMetals = true, keepWaters = false, keepHetero = false, flexResidues = null } = {}) {
    const { heavy, hydro } = parseReceptorAtoms(pdbText, { excludeLigand, keepMetals, keepWaters });
    const flex = new Set(flexResidues || []);
    const links = attachHydrogens(heavy, hydro);
    const hOf = heavy.map(() => []);
    for (const { h, parent } of links) if (parent >= 0 && /^[NOS]$/.test(heavy[parent].el)) hOf[parent].push(h);
    const out = [];
    let serial = 0;
    let atomCount = 0;
    let donors = 0;
    let hydrogens = 0;
    heavy.forEach((a, i) => {
      // yabancı gruplar (kofaktör, başka ligand) yalnız istenince girer; metal ve su ayrı seçeneklerle
      if (a.het && !a.metal && !a.water && !keepHetero && !isAminoResn(a.resn)) return;
      // esnek seçilen kalıntıların yan zinciri (CA'dan sonrası) esnek dosyaya yazılır, burada atlanır
      if (flex.size && flex.has(resKey(a)) && !BACKBONE.has(a.name)) return;
      const type = a.metal ? (a.el.length === 2 ? a.el[0] + a.el[1].toLowerCase() : a.el) : receptorType(a.resn, a.name, a.el);
      serial++;
      atomCount++;
      out.push(pdbqtLine(serial, a.name, a.resn, a.resi, a.x, a.y, a.z, type, 0, a.chain));
      const hs = hOf[i];
      if (hs.length) {
        if (a.el === 'N' || a.el === 'O') donors++;
        for (const h of hs) {
          serial++;
          atomCount++;
          hydrogens++;
          out.push(pdbqtLine(serial, h.name || 'H', a.resn, a.resi, h.x, h.y, h.z, 'HD', 0, a.chain));
        }
      }
    });
    return { pdbqt: `REMARK  MolView receptor\n${out.join('\n')}\nTER\n`, atomCount, donors, hydrogens };
  }

  /* ---------------- esnek yan zincirler ---------------- */

  /**
   * Seçilen kalıntıların yan zincirleri için esnek PDBQT: her kalıntı BEGIN_RES/END_RES bloğu,
   * kökü CA (yerinde duran atom), yan zincir CA-CB bağından başlayan iç içe BRANCH'ler.
   * Halka bağları (His/Phe/Tyr/Trp/Pro) ve uçta kalan metil/metilen dönmez. TORSDOF yazılmaz:
   * motor kalıntı bloğunda bu etiketi kabul etmez.
   * Reseptör dosyası aynı kalıntılar için `flexResidues` ile yazılmalı (iki dosyada atom yinelenmez).
   */
  function flexPDBQT(pdbText, keys, { max = 6 } = {}) {
    const { heavy, hydro } = parseReceptorAtoms(pdbText, { keepWaters: false });
    const links = attachHydrogens(heavy, hydro);
    const hOf = heavy.map(() => []);
    for (const { h, parent } of links) if (parent >= 0) hOf[parent].push(h);
    const byRes = new Map();
    heavy.forEach((a, i) => {
      const k = resKey(a);
      if (!byRes.has(k)) byRes.set(k, []);
      byRes.get(k).push(i);
    });
    const out = [];
    const residues = [];
    const notes = [];
    let serial = 0;
    let torsions = 0;
    for (const key of [...new Set(keys || [])].slice(0, max)) {
      const idxs = byRes.get(key);
      if (!idxs) { notes.push(`${key}: kalıntı bulunamadı`); continue; }
      const resn = heavy[idxs[0]].resn;
      if (!isAminoResn(resn)) { notes.push(`${key}: amino asit değil`); continue; }
      const ca = idxs.find((i) => heavy[i].name === 'CA');
      if (ca == null) { notes.push(`${key}: CA atomu yok`); continue; }
      const side = idxs.filter((i) => i !== ca && !BACKBONE.has(heavy[i].name));
      if (!side.length) { notes.push(`${resn} ${key}: dönebilen yan zincir yok`); continue; }
      const nodes = [ca, ...side];
      const pos = new Map(nodes.map((i, n) => [i, n]));
      // bağlar: ağır atomlar arasında 1,95 Å'a kadar
      const adj = nodes.map(() => []);
      for (let a = 0; a < nodes.length; a++) for (let b = a + 1; b < nodes.length; b++) {
        const A = heavy[nodes[a]];
        const B = heavy[nodes[b]];
        const d2 = (A.x - B.x) ** 2 + (A.y - B.y) ** 2 + (A.z - B.z) ** 2;
        if (d2 <= 1.95 * 1.95) { adj[a].push(b); adj[b].push(a); }
      }
      // halka bağı: bağ koparılınca iki uç hâlâ birbirine ulaşıyorsa
      const inRing = (a, b) => {
        const seen = new Set([a]);
        const st = [a];
        while (st.length) {
          const u = st.pop();
          for (const v of adj[u]) {
            if ((u === a && v === b) || (u === b && v === a)) continue;
            if (v === b) return true;
            if (!seen.has(v)) { seen.add(v); st.push(v); }
          }
        }
        return false;
      };
      // CA'dan ağaç
      const parent = new Array(nodes.length).fill(-1);
      const order = [0];
      const seen = new Set([0]);
      for (let qi = 0; qi < order.length; qi++) {
        const u = order[qi];
        for (const v of adj[u]) if (!seen.has(v)) { seen.add(v); parent[v] = u; order.push(v); }
      }
      const kids = nodes.map(() => []);
      for (let v = 1; v < nodes.length; v++) if (parent[v] >= 0) kids[parent[v]].push(v);
      const polarH = (n) => (/^[NOS]$/.test(heavy[nodes[n]].el) ? hOf[nodes[n]] : []);
      const subtreeSize = (n) => {
        let c = 0;
        const st = [...kids[n]];
        while (st.length) { const u = st.pop(); c += 1 + polarH(u).length; st.push(...kids[u]); }
        return c + polarH(n).length;
      };
      // dönebilen bağ: halka dışı ve çocuk tarafında yazılacak başka atom var
      const rot = (n) => parent[n] >= 0 && !inRing(parent[n], n) && subtreeSize(n) > 0;
      const lines = [];
      const num = new Map();
      const writeAtom = (n) => {
        const a = heavy[nodes[n]];
        serial++;
        num.set(n, serial);
        lines.push(pdbqtLine(serial, a.name, a.resn, a.resi, a.x, a.y, a.z, receptorType(a.resn, a.name, a.el), 0, a.chain));
        for (const h of polarH(n)) {
          serial++;
          lines.push(pdbqtLine(serial, h.name || 'H', a.resn, a.resi, h.x, h.y, h.z, 'HD', 0, a.chain));
        }
      };
      /** Bir grubu (dönmeyen bağlarla bağlı atomlar) yazar, sonra alt dalları açar. */
      const writeGroup = (nList) => {
        const stack = [...nList];
        const group = [];
        while (stack.length) {
          const n = stack.shift();
          group.push(n);
          for (const c of kids[n]) if (!rot(c)) stack.push(c);
        }
        for (const n of group) writeAtom(n);
        for (const n of group) {
          for (const c of kids[n]) {
            if (!rot(c)) continue;
            torsions++;
            const head = num.get(n);
            const branchLines = [];
            const mark = lines.length;
            writeGroup([c]);
            branchLines.push(...lines.splice(mark));
            lines.push(`BRANCH ${String(head).padStart(3)} ${String(num.get(c)).padStart(3)}`);
            lines.push(...branchLines);
            lines.push(`ENDBRANCH ${String(head).padStart(3)} ${String(num.get(c)).padStart(3)}`);
          }
        }
      };
      const before = torsions;
      const start = lines.length;
      writeGroup([0]);
      // ROOT: ilk grup (CA ve dönmeyen komşuları), gerisi dallarda
      const body = lines.splice(start);
      const firstBranch = body.findIndex((l) => l.startsWith('BRANCH'));
      const rootPart = firstBranch < 0 ? body : body.slice(0, firstBranch);
      const rest = firstBranch < 0 ? [] : body.slice(firstBranch);
      const tag = `${resn} ${heavy[ca].chain}${String(heavy[ca].resi).padStart(4)}`;
      out.push(`BEGIN_RES ${tag}`, 'ROOT', ...rootPart, 'ENDROOT', ...rest, `END_RES ${tag}`);
      residues.push({ key, resn, chain: heavy[ca].chain, resi: heavy[ca].resi, torsions: torsions - before });
    }
    if (!residues.length) throw new Error(`Esnek yan zincir yazılamadı${notes.length ? ': ' + notes.join('; ') : '.'}`);
    return { pdbqt: `REMARK  MolView flex\n${out.join('\n')}\n`, residues, torsions, notes, atoms: serial };
  }

  const AMINO_RESN = new Set(['ALA', 'ARG', 'ASN', 'ASP', 'CYS', 'CYX', 'GLN', 'GLU', 'GLY', 'HIS', 'HID', 'HIE',
    'HIP', 'HSD', 'HSE', 'HSP', 'ILE', 'LEU', 'LYS', 'MET', 'MSE', 'PHE', 'PRO', 'SEC', 'SER', 'THR', 'TRP', 'TYR', 'VAL',
    'DA', 'DT', 'DG', 'DC', 'DU', 'A', 'U', 'G', 'C']);
  const isAminoResn = (r) => AMINO_RESN.has(r);

  M3D.DockPrep = { parseMolblock, perceive, rotatableBonds, atomTypes, ligandPDBQT, receptorPDBQT, flexPDBQT, parseReceptorAtoms, pdbqtLine, receptorType, attachHydrogens, resKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.DockPrep;
})(typeof window !== 'undefined' ? window : globalThis);
