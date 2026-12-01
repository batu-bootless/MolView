/*
 * Protein analizi (saf hesap, DOM yok; Node'daki birim testleri de kullanır).
 * Girdi: 3Dmol atom nesneleri ya da aynı alanlara sahip düz nesneler
 *   { x, y, z, elem, atom (ad), resn, resi, chain, inscode?, hetflag, ss?, index }
 *
 *   residues(atoms)              polimer kalıntıları (amino asit + nükleotit), dosya sırasıyla
 *   chains(residues)             zincir başına dizi
 *   phiPsi(residues)             omurga φ/ψ açıları + Ramachandran bölgesi
 *   hbonds(atoms, opts)          hidrojen bağları (geometrik: verici···alıcı ≤ 3,5 Å)
 *   saltBridges(atoms, opts)     tuz köprüleri (Asp/Glu ↔ Lys/Arg/His ≤ 4 Å)
 *   ligandInstances(atoms)       ligand örnekleri (HEM A 142 …)
 *   pocket(atoms, ligand, opts)  ligandın çevresindeki kalıntılar ve etkileşim türleri
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const AMINO_ONE = {
    ALA: 'A', ARG: 'R', ASN: 'N', ASP: 'D', CYS: 'C', GLN: 'Q', GLU: 'E', GLY: 'G', HIS: 'H', ILE: 'I',
    LEU: 'L', LYS: 'K', MET: 'M', PHE: 'F', PRO: 'P', SER: 'S', THR: 'T', TRP: 'W', TYR: 'Y', VAL: 'V',
    SEC: 'U', PYL: 'O', MSE: 'M', HSD: 'H', HSE: 'H', HSP: 'H', HID: 'H', HIE: 'H', HIP: 'H', CYX: 'C',
  };
  const NUCLEIC_ONE = { DA: 'A', DT: 'T', DG: 'G', DC: 'C', DU: 'U', A: 'A', U: 'U', G: 'G', C: 'C', I: 'I' };
  const WATER = new Set(['HOH', 'WAT', 'DOD', 'H2O', 'SOL', 'TIP', 'TIP3']);

  const resn = (a) => String(a.resn || '').trim().toUpperCase();
  const elem = (a) => String(a.elem || '').trim().toUpperCase();
  const name = (a) => String(a.atom || '').trim().toUpperCase();
  const resKey = (a) => `${a.chain}|${a.resi}|${a.inscode || ''}`;
  const isWater = (a) => WATER.has(resn(a));
  const isH = (a) => elem(a) === 'H' || elem(a) === 'D';
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  /* ---------- Uzaysal ızgara: komşu araması O(n) ---------- */
  class Grid {
    constructor(points, cell = 4) {
      this.cell = cell;
      this.map = new Map();
      for (const p of points) {
        const k = this.key(p.x, p.y, p.z);
        let bucket = this.map.get(k);
        if (!bucket) this.map.set(k, (bucket = []));
        bucket.push(p);
      }
    }
    key(x, y, z) {
      const c = this.cell;
      return `${Math.floor(x / c)},${Math.floor(y / c)},${Math.floor(z / c)}`;
    }
    /** p noktasına r'den yakın noktalar (r ≤ hücre boyu) */
    near(p, r) {
      const c = this.cell;
      const cx = Math.floor(p.x / c);
      const cy = Math.floor(p.y / c);
      const cz = Math.floor(p.z / c);
      const out = [];
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          for (let k = -1; k <= 1; k++) {
            const bucket = this.map.get(`${cx + i},${cy + j},${cz + k}`);
            if (!bucket) continue;
            for (const q of bucket) if (q !== p && dist(p, q) <= r) out.push(q);
          }
        }
      }
      return out;
    }
  }

  /* ---------- Kalıntılar ve diziler ---------- */
  function residues(atoms) {
    const list = [];
    const byKey = new Map();
    for (const a of atoms) {
      const rn = resn(a);
      if (!rn || isWater(a)) continue;
      const amino = AMINO_ONE[rn];
      const nucleic = NUCLEIC_ONE[rn];
      if (!amino && !nucleic) continue;
      if (a.hetflag && rn !== 'MSE' && rn !== 'SEC' && rn !== 'PYL') continue; // serbest amino asit ligandı
      const k = resKey(a);
      let r = byKey.get(k);
      if (!r) {
        r = {
          key: k,
          chain: a.chain,
          resi: a.resi,
          icode: a.inscode || '',
          resn: rn,
          letter: amino || nucleic,
          kind: amino ? 'protein' : 'nucleic',
          ss: '',
          atoms: {},
          all: [],
        };
        byKey.set(k, r);
        list.push(r);
      }
      r.all.push(a);
      const n = name(a);
      if (!(n in r.atoms)) r.atoms[n] = a;
      if (n === 'CA' && a.ss) r.ss = a.ss;
    }
    // Aynı zincirde sırayla gelen kalıntılar: her birine dizideki yerini ver
    list.forEach((r, i) => (r.i = i));
    return list;
  }

  function chains(res) {
    const out = [];
    let cur = null;
    for (const r of res) {
      if (!cur || cur.chain !== r.chain || cur.kind !== r.kind) {
        cur = { chain: r.chain, kind: r.kind, residues: [] };
        out.push(cur);
      }
      cur.residues.push(r);
    }
    for (const c of out) c.sequence = c.residues.map((r) => r.letter).join('');
    return out;
  }

  /* ---------- φ/ψ ve Ramachandran ---------- */
  function dihedral(a, b, c, d) {
    const b0 = [a.x - b.x, a.y - b.y, a.z - b.z];
    const b1 = [c.x - b.x, c.y - b.y, c.z - b.z];
    const b2 = [d.x - c.x, d.y - c.y, d.z - c.z];
    const n1 = Math.hypot(b1[0], b1[1], b1[2]);
    const e = [b1[0] / n1, b1[1] / n1, b1[2] / n1];
    const d0 = b0[0] * e[0] + b0[1] * e[1] + b0[2] * e[2];
    const d2 = b2[0] * e[0] + b2[1] * e[1] + b2[2] * e[2];
    const v = [b0[0] - d0 * e[0], b0[1] - d0 * e[1], b0[2] - d0 * e[2]];
    const w = [b2[0] - d2 * e[0], b2[1] - d2 * e[1], b2[2] - d2 * e[2]];
    const x = v[0] * w[0] + v[1] * w[1] + v[2] * w[2];
    const cx = [e[1] * v[2] - e[2] * v[1], e[2] * v[0] - e[0] * v[2], e[0] * v[1] - e[1] * v[0]];
    const y = cx[0] * w[0] + cx[1] * w[1] + cx[2] * w[2];
    return (Math.atan2(y, x) * 180) / Math.PI;
  }

  const peptideBonded = (prev, cur) =>
    prev && cur && prev.chain === cur.chain && prev.atoms.C && cur.atoms.N && dist(prev.atoms.C, cur.atoms.N) < 2.0;

  /*
   * Yaklaşık Ramachandran bölgeleri (Lovell vd. 2003 genel durum dağılımına göre sadeleştirilmiş):
   *   favored: αR, β (geniş), αL çekirdekleri    allowed: bunların çevresi    outlier: geri kalan
   * Glisin her iki yarıda serbest dolaştığı için ayrı tutulur (aykırı sayılmaz).
   */
  function region(phi, psi, rn) {
    if (rn === 'GLY') return 'glycine';
    const inBeta = phi <= -45 && phi >= -180 && (psi >= 90 || psi <= -165);
    const inAlphaR = phi >= -160 && phi <= -20 && psi >= -80 && psi <= 0;
    const inAlphaL = phi >= 40 && phi <= 90 && psi >= 0 && psi <= 90;
    if (inBeta || inAlphaR || inAlphaL) return 'favored';
    const leftHalf = phi <= -25 && (psi >= 40 || psi <= -150 || (psi >= -120 && psi <= 40));
    const bridge = phi <= -40 && psi > 0 && psi < 90; // köprü bölgesi
    const alphaLWide = phi >= 25 && phi <= 120 && psi >= -40 && psi <= 120;
    const epsilon = phi >= 45 && phi <= 120 && (psi >= 150 || psi <= -150); // ε bölgesi (seyrek ama izinli)
    if (leftHalf || bridge || alphaLWide || epsilon) return 'allowed';
    return 'outlier';
  }

  function phiPsi(res) {
    const out = [];
    for (let i = 0; i < res.length; i++) {
      const r = res[i];
      if (r.kind !== 'protein') continue;
      const { N, CA, C } = r.atoms;
      if (!N || !CA || !C) continue;
      const prev = peptideBonded(res[i - 1], r) ? res[i - 1] : null;
      const next = peptideBonded(r, res[i + 1]) ? res[i + 1] : null;
      if (!prev || !next) continue; // zincir uçları ve kopukluklar: φ ya da ψ tanımsız
      const phi = dihedral(prev.atoms.C, N, CA, C);
      const psi = dihedral(N, CA, C, next.atoms.N);
      out.push({ res: r, phi, psi, region: region(phi, psi, r.resn) });
    }
    return out;
  }

  function ramachandranSummary(points) {
    const n = points.filter((p) => p.region !== 'glycine').length;
    const count = (k) => points.filter((p) => p.region === k).length;
    return {
      total: points.length,
      scored: n,
      favored: count('favored'),
      allowed: count('allowed'),
      outliers: count('outlier'),
      glycine: count('glycine'),
    };
  }

  /* ---------- Etkileşimler ---------- */
  const SC_DONORS = {
    ARG: ['NE', 'NH1', 'NH2'], ASN: ['ND2'], GLN: ['NE2'], HIS: ['ND1', 'NE2'], LYS: ['NZ'],
    SER: ['OG'], THR: ['OG1'], TYR: ['OH'], TRP: ['NE1'], CYS: ['SG'],
  };
  const SC_ACCEPTORS = {
    ASP: ['OD1', 'OD2'], GLU: ['OE1', 'OE2'], ASN: ['OD1'], GLN: ['OE1'], HIS: ['ND1', 'NE2'],
    SER: ['OG'], THR: ['OG1'], TYR: ['OH'], MET: ['SD'],
  };
  const ACIDIC = { ASP: ['OD1', 'OD2'], GLU: ['OE1', 'OE2'] };
  const BASIC = { LYS: ['NZ'], ARG: ['NE', 'NH1', 'NH2'], HIS: ['ND1', 'NE2'] };
  const AROMATIC_RING = {
    PHE: ['CG', 'CD1', 'CD2', 'CE1', 'CE2', 'CZ'],
    TYR: ['CG', 'CD1', 'CD2', 'CE1', 'CE2', 'CZ'],
    TRP: ['CD2', 'CE2', 'CE3', 'CZ2', 'CZ3', 'CH2'],
    HIS: ['CG', 'ND1', 'CD2', 'CE1', 'NE2'],
  };
  const isPolymer = (a) => !a.hetflag && (AMINO_ONE[resn(a)] || NUCLEIC_ONE[resn(a)]);
  const isLigand = (a) => a.hetflag && !isWater(a) && !AMINO_ONE[resn(a)];

  function hbondRole(a) {
    const e = elem(a);
    if (e !== 'N' && e !== 'O' && e !== 'S') return null;
    const rn = resn(a);
    const n = name(a);
    if (isLigand(a)) return e === 'S' ? null : { donor: true, acceptor: true }; // H'siz ligandda ikisi de olabilir
    if (!AMINO_ONE[rn]) return e === 'S' ? null : { donor: e === 'N', acceptor: true }; // nükleotit: kaba
    if (n === 'N') return { donor: rn !== 'PRO', acceptor: false, backbone: true };
    if (n === 'O' || n === 'OXT') return { donor: false, acceptor: true, backbone: true };
    const d = (SC_DONORS[rn] || []).includes(n);
    const ac = (SC_ACCEPTORS[rn] || []).includes(n);
    return d || ac ? { donor: d, acceptor: ac } : null;
  }

  function residueOrder(atoms) {
    const order = new Map();
    let i = 0;
    for (const a of atoms) {
      const k = resKey(a);
      if (!order.has(k)) order.set(k, i++);
    }
    return order;
  }

  /**
   * Hidrojen bağları: verici (N/O/S) ··· alıcı (N/O/S) 2,5–3,5 Å. Hidrojen konumu kullanılmaz (PDB'lerin
   * çoğunda yok); aynı kalıntı içi ve komşu kalıntıların omurga–omurga çiftleri sayılmaz.
   * scope: 'all' | 'ligand' (yalnızca bir ucu ligand olanlar)
   */
  function hbonds(atoms, { maxDist = 3.5, minDist = 2.5, scope = 'all' } = {}) {
    const polar = [];
    for (const a of atoms) {
      if (isH(a) || isWater(a)) continue;
      const role = hbondRole(a);
      if (role) polar.push({ a, role, x: a.x, y: a.y, z: a.z });
    }
    const grid = new Grid(polar, Math.max(4, maxDist));
    const order = residueOrder(atoms);
    const out = [];
    for (const p of polar) {
      for (const q of grid.near(p, maxDist)) {
        const a = p.a;
        const b = q.a;
        if (a.index >= b.index) continue; // her çift bir kez
        const ka = resKey(a);
        const kb = resKey(b);
        if (ka === kb && a.chain === b.chain) continue;
        const la = isLigand(a);
        const lb = isLigand(b);
        if (scope === 'ligand' && !la && !lb) continue;
        if (la && lb && ka === kb) continue;
        if (p.role.backbone && q.role.backbone && a.chain === b.chain && Math.abs(order.get(ka) - order.get(kb)) <= 1) continue;
        const ok = (p.role.donor && q.role.acceptor) || (q.role.donor && p.role.acceptor);
        if (!ok) continue;
        const d = dist(a, b);
        if (d < minDist) continue;
        out.push({ a, b, d, type: 'hbond', ligand: la || lb });
      }
    }
    return out.sort((x, y) => x.d - y.d);
  }

  /** Tuz köprüleri: asidik (Asp/Glu karboksil O) ↔ bazik (Lys/Arg/His N) ≤ 4 Å; kalıntı çifti başına en kısa. */
  function saltBridges(atoms, { maxDist = 4.0 } = {}) {
    const acid = [];
    const base = [];
    for (const a of atoms) {
      if (!isPolymer(a)) continue;
      const rn = resn(a);
      const n = name(a);
      if ((ACIDIC[rn] || []).includes(n)) acid.push(a);
      else if ((BASIC[rn] || []).includes(n)) base.push(a);
    }
    const grid = new Grid(base, Math.max(4, maxDist));
    const best = new Map();
    for (const a of acid) {
      for (const b of grid.near(a, maxDist)) {
        const d = dist(a, b);
        const id = `${resKey(a)}~${resKey(b)}`;
        const cur = best.get(id);
        if (!cur || d < cur.d) best.set(id, { a, b, d, type: 'salt' });
      }
    }
    return [...best.values()].sort((x, y) => x.d - y.d);
  }

  /* ---------- Ligandlar ve bağlanma cebi ---------- */
  function ligandInstances(atoms) {
    const map = new Map();
    for (const a of atoms) {
      if (!isLigand(a) || isH(a)) continue;
      const k = resKey(a);
      let L = map.get(k);
      if (!L) map.set(k, (L = { key: k, resn: resn(a), chain: a.chain, resi: a.resi, atoms: [] }));
      L.atoms.push(a);
    }
    return [...map.values()].map((L) => ({ ...L, ion: L.atoms.length === 1 })).sort((x, y) => y.atoms.length - x.atoms.length || (x.key < y.key ? -1 : 1));
  }

  // Ligand halkaları (5–6 üyeli, C/N/O/S): π istiflenmesi için ağırlık merkezleri
  function ligandRings(latoms) {
    const pos = new Map(latoms.map((a, i) => [a.index, i]));
    const adj = latoms.map(() => []);
    // 3Dmol bağ listesi varsa onu, yoksa mesafeyi kullan
    latoms.forEach((a, i) => {
      if (Array.isArray(a.bonds) && a.bonds.length && pos.size === latoms.length) {
        for (const j of a.bonds) if (pos.has(j)) adj[i].push(pos.get(j));
      } else {
        latoms.forEach((b, j) => {
          if (j !== i && dist(a, b) < 1.9) adj[i].push(j);
        });
      }
    });
    const rings = [];
    const seen = new Set();
    const walk = (start, cur, path) => {
      if (path.length > 6) return;
      for (const nx of adj[cur]) {
        if (nx === start && path.length >= 5) {
          const id = [...path].sort((x, y) => x - y).join(',');
          if (!seen.has(id)) {
            seen.add(id);
            rings.push(path.slice());
          }
        } else if (!path.includes(nx) && nx > start) {
          path.push(nx);
          walk(start, nx, path);
          path.pop();
        }
      }
    };
    for (let i = 0; i < latoms.length; i++) walk(i, i, [i]);
    return rings.map((r) => plane(r.map((i) => latoms[i])));
  }

  // Halkanın ağırlık merkezi ve düzlem normali (ilk üç atomdan değil, karşılıklı atomlardan: daha kararlı)
  function plane(list) {
    const c = centroid(list);
    const a = list[0];
    const b = list[Math.floor(list.length / 3)];
    const d = list[Math.floor((2 * list.length) / 3)];
    const u = [a.x - c.x, a.y - c.y, a.z - c.z];
    const v = [b.x - d.x, b.y - d.y, b.z - d.z];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    return { ...c, n: [n[0] / len, n[1] / len, n[2] / len] };
  }

  // İki halka arasındaki istiflenme: paralel (≤ 30°, merkezler ≤ 5,5 Å) ya da T biçimli (≥ 60°, ≤ 5,0 Å)
  function stacked(r1, r2) {
    const d = dist(r1, r2);
    const cos = Math.abs(r1.n[0] * r2.n[0] + r1.n[1] * r2.n[1] + r1.n[2] * r2.n[2]);
    const ang = (Math.acos(Math.min(1, cos)) * 180) / Math.PI;
    return (ang <= 30 && d <= 5.5) || (ang >= 60 && d <= 5.0);
  }

  function centroid(list) {
    const n = list.length;
    return {
      x: list.reduce((s, a) => s + a.x, 0) / n,
      y: list.reduce((s, a) => s + a.y, 0) / n,
      z: list.reduce((s, a) => s + a.z, 0) / n,
    };
  }

  const METALS = new Set(['FE', 'ZN', 'MG', 'CA', 'MN', 'CU', 'CO', 'NI', 'NA', 'K', 'CD', 'HG']);
  const HYDROPHOBIC = new Set(['ALA', 'VAL', 'LEU', 'ILE', 'MET', 'PHE', 'TRP', 'PRO', 'TYR', 'CYS']);

  /**
   * Ligandın cutoff (Å) içindeki kalıntılar: en kısa mesafe, en yakın atom çifti, etkileşim türleri.
   * Türler: H-bağı (polar···polar ≤ 3,5), iyonik (yüklü yan zincir···ligand N/O ≤ 4), hidrofobik
   * (yan zincir C/S···ligand C ≤ 4), π istiflenmesi (aromatik halka merkezleri ≤ 5,5), metal (iyon ≤ 2,8).
   */
  function pocket(atoms, ligand, { cutoff = 4.5 } = {}) {
    const latoms = ligand.atoms.filter((a) => !isH(a));
    const lset = new Set(latoms);
    const others = atoms.filter((a) => !isH(a) && !lset.has(a) && !isWater(a) && (isPolymer(a) || isLigand(a)));
    const grid = new Grid(others, Math.max(4, cutoff));
    const rings = latoms.length > 4 ? ligandRings(latoms) : [];
    const rows = new Map();
    for (const l of latoms) {
      for (const a of grid.near(l, cutoff)) {
        const k = resKey(a);
        let row = rows.get(k);
        if (!row) {
          row = { key: k, chain: a.chain, resi: a.resi, resn: resn(a), polymer: !!isPolymer(a), d: Infinity, pair: null, types: new Set(), atoms: [] };
          rows.set(k, row);
        }
        const d = dist(l, a);
        if (d < row.d) {
          row.d = d;
          row.pair = [a, l];
        }
        if (!row.atoms.includes(a)) row.atoms.push(a);
        const ea = elem(a);
        const el = elem(l);
        const role = hbondRole(a);
        if (role && (el === 'N' || el === 'O') && d <= 3.5) row.types.add('H-bağı');
        const rn = resn(a);
        const n = name(a);
        // İyonik: asidik yan zincir O ↔ ligand N, bazik yan zincir N ↔ ligand O (karboksilat/fosfat)
        if (d <= 4.0 && (((ACIDIC[rn] || []).includes(n) && el === 'N') || ((BASIC[rn] || []).includes(n) && el === 'O'))) row.types.add('İyonik');
        if (ea === 'C' && el === 'C' && d <= 4.0 && HYDROPHOBIC.has(rn) && !['C', 'CA'].includes(n)) row.types.add('Hidrofobik');
        // Metal iyonu (tek atomlu ligand ya da hem demiri gibi metal) ile N/O/S arası ≤ 2,8 Å
        const metal = (x) => METALS.has(elem(x));
        if (d <= 2.8 && ((metal(l) && ['N', 'O', 'S'].includes(ea)) || (metal(a) && ['N', 'O', 'S'].includes(el)))) row.types.add('Metal koordinasyonu');
      }
    }
    // π istiflenmesi: aromatik yan zincir halkası ile ligand halkası merkezleri
    for (const row of rows.values()) {
      const ringNames = AROMATIC_RING[row.resn];
      if (!ringNames || !rings.length) continue;
      const ra = row.atoms.length ? atoms.filter((a) => resKey(a) === row.key && ringNames.includes(name(a))) : [];
      if (ra.length < 5) continue;
      const rr = plane(ra);
      if (rings.some((r) => stacked(r, rr))) row.types.add('π istiflenmesi');
    }
    return [...rows.values()]
      .map((r) => ({ ...r, types: [...r.types] }))
      .sort((x, y) => x.d - y.d);
  }

  function toCSV(rows, threeToName = (x) => x) {
    const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
    const head = ['Zincir', 'Kalıntı', 'No', 'Ad', 'En kısa mesafe (Å)', 'Kalıntı atomu', 'Ligand atomu', 'Etkileşim'];
    const lines = [head.map(q).join(';')];
    for (const r of rows) {
      lines.push(
        [r.chain, r.resn, r.resi, threeToName(r.resn), r.d.toFixed(2).replace('.', ','), name(r.pair[0]), name(r.pair[1]), r.types.join(', ')]
          .map(q)
          .join(';'),
      );
    }
    return '﻿' + lines.join('\r\n') + '\r\n'; // BOM: Excel Türkçe karakterleri doğru açsın
  }

  M3D.Protein = {
    AMINO_ONE, Grid, residues, chains, dihedral, phiPsi, region, ramachandranSummary,
    hbonds, saltBridges, ligandInstances, pocket, toCSV, resKey, name, resn,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Protein;
})(typeof window !== 'undefined' ? window : globalThis);
