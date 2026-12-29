/*
 * Ligand hazırlama (saf hesap, DOM yok; Node'daki birim testleri de kullanır).
 * Yerleştirmeye girecek ligandın protonasyon durumu ve özeti. 3B yapı üretimi chem-core'da (to3D),
 * PDBQT yazımı dock-prep'te; burada pH'a göre mikro-tür ve mol dosyası düzenlemesi var.
 *
 *   parse(molblock)                → { atoms, bonds, title, program, comment }
 *   write(mol)                     → V2000 mol dosyası (M  CHG bloğuyla)
 *   microstate(molblock, pH)       → { sites:[{ i, kind, group, pka, label, fraction, ionized }], charge }
 *   protonate(molblock, { pH })    → { molblock, charge, changes:[…], sites }
 *   summary(molblock)              → { atoms, heavy, hbd, hba, charge, mass }
 *
 * Yerleştirme motorunun öntanımlı skorlaması elektrostatik kullanmaz; protonasyonun etkisi atom türleri
 * üzerindendir: COO⁻ yalnız alıcı, NH₃⁺ üç verici (polar hidrojen → HD). Bu yüzden doğru mikro-tür önemlidir.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const need = (key, file) => M3D[key] || (typeof require === 'function' ? require(file) : null);
  const PK = () => need('Pka', './pka.js');

  const MASS = { H: 1.008, B: 10.81, C: 12.011, N: 14.007, O: 15.999, F: 18.998, Si: 28.086, P: 30.974, S: 32.06, Cl: 35.45, Se: 78.97, Br: 79.904, I: 126.90 };

  /* ---------- mol dosyası ---------- */
  function parse(molblock) {
    const lines = String(molblock).split(/\r?\n/);
    if (lines.length < 4) throw new Error('Yapı okunamadı.');
    const na = parseInt(lines[3].slice(0, 3), 10);
    const nb = parseInt(lines[3].slice(3, 6), 10);
    if (!(na > 0)) throw new Error('Yapıda atom yok.');
    const atoms = [];
    for (let i = 0; i < na; i++) {
      const l = lines[4 + i] || '';
      atoms.push({
        x: parseFloat(l.slice(0, 10)) || 0,
        y: parseFloat(l.slice(10, 20)) || 0,
        z: parseFloat(l.slice(20, 30)) || 0,
        el: (l.slice(31, 34).trim() || 'C'),
        charge: 0,
      });
    }
    const bonds = [];
    for (let i = 0; i < nb; i++) {
      const l = lines[4 + na + i] || '';
      const a = parseInt(l.slice(0, 3), 10) - 1;
      const b = parseInt(l.slice(3, 6), 10) - 1;
      const order = parseInt(l.slice(6, 9), 10) || 1;
      if (a >= 0 && b >= 0 && a < na && b < na) bonds.push({ a, b, order });
    }
    for (const l of lines) {
      const m = /^M {2}CHG\s+(\d+)(.*)$/.exec(l);
      if (!m) continue;
      const parts = m[2].trim().split(/\s+/).map(Number);
      for (let i = 0; i + 1 < parts.length; i += 2) if (atoms[parts[i] - 1]) atoms[parts[i] - 1].charge = parts[i + 1];
    }
    return { atoms, bonds, title: lines[0] || '', program: lines[1] || '', comment: lines[2] || '' };
  }

  const f10 = (v) => v.toFixed(4).padStart(10);
  const i3 = (v) => String(v).padStart(3);
  function write(mol) {
    const out = [mol.title || '', mol.program || '  MolView', mol.comment || ''];
    out.push(i3(mol.atoms.length) + i3(mol.bonds.length) + '  0  0  0  0  0  0  0  0999 V2000');
    for (const a of mol.atoms) out.push(f10(a.x) + f10(a.y) + f10(a.z) + ' ' + a.el.padEnd(3) + ' 0  0  0  0  0  0  0  0  0  0  0  0');
    for (const b of mol.bonds) out.push(i3(b.a + 1) + i3(b.b + 1) + i3(b.order) + '  0  0  0  0');
    const charged = mol.atoms.map((a, i) => [i + 1, a.charge | 0]).filter(([, c]) => c !== 0);
    for (let i = 0; i < charged.length; i += 8) {
      const part = charged.slice(i, i + 8);
      out.push('M  CHG' + i3(part.length) + part.map(([n, c]) => i3(n) + i3(c)).join(''));
    }
    out.push('M  END');
    return out.join('\n') + '\n';
  }

  /* ---------- yardımcılar ---------- */
  const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
  const nrm = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
  function neighbourList(mol) {
    const adj = mol.atoms.map(() => []);
    for (const b of mol.bonds) { adj[b.a].push(b.b); adj[b.b].push(b.a); }
    return adj;
  }
  /** Atoma eklenecek hidrojenin yeri: komşu yönlerinin bileşkesinin tersi (sp³ 4. köşe, sp² 3. köşe) */
  function hydrogenSpot(mol, i, adj) {
    const a = mol.atoms[i];
    const len = a.el === 'O' ? 0.97 : a.el === 'S' ? 1.34 : 1.01;
    let sum = { x: 0, y: 0, z: 0 };
    for (const j of adj[i]) {
      const v = nrm(sub(mol.atoms[j], a));
      sum = { x: sum.x + v.x, y: sum.y + v.y, z: sum.z + v.z };
    }
    let dir = Math.hypot(sum.x, sum.y, sum.z) > 1e-6 ? nrm({ x: -sum.x, y: -sum.y, z: -sum.z }) : { x: 0, y: 0, z: 1 };
    if (adj[i].length === 1) {
      // tek komşu: 109,5°'lik bir yön seç (bağ ekseninde kalmasın)
      const w = nrm(sub(mol.atoms[adj[i][0]], a));
      const t = Math.abs(w.x) < 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
      const p = nrm({ x: w.y * t.z - w.z * t.y, y: w.z * t.x - w.x * t.z, z: w.x * t.y - w.y * t.x });
      const c = Math.cos(109.5 * Math.PI / 180);
      const s = Math.sin(109.5 * Math.PI / 180);
      dir = nrm({ x: w.x * c + p.x * s, y: w.y * c + p.y * s, z: w.z * c + p.z * s });
    }
    return { x: +(a.x + dir.x * len).toFixed(4), y: +(a.y + dir.y * len).toFixed(4), z: +(a.z + dir.z * len).toFixed(4) };
  }

  /* ---------- mikro-tür ---------- */
  /** pH'ta iyonlaşma payı > 0,5 olan merkezler (Pka kural tabanlı kestirimi). */
  function microstate(molblock, pH = 7.4) {
    const Pka = PK();
    if (!Pka) throw new Error('pKa modülü yüklü değil.');
    const g = Pka.graph(molblock);
    // pKa'sı pH'a çok yakın merkezlerde iki tür de yarı yarıya bulunur; yerleştirmede nötr tür
    // kullanılır ve merkez "sınırda" diye bildirilir (kullanıcı elle değiştirebilir).
    const EDGE = 0.6;
    const sites = Pka.sites(g).map((s) => {
      const fraction = Pka.fraction(s, pH);
      return {
        i: s.i, kind: s.kind, group: s.group, pka: s.pka, label: s.label, fraction,
        ionized: fraction >= EDGE, borderline: fraction > 1 - EDGE && fraction < EDGE,
      };
    });
    let charge = g.atoms.reduce((acc, a) => acc + (a.charge || 0), 0);
    for (const s of sites) if (s.ionized) charge += s.kind === 'asit' ? -1 : 1;
    return { sites, charge, pH };
  }

  /**
   * pH'a göre mol dosyasını protonlar/deprotonlar: asit merkezlerinden bir hidrojen alınır (yük −1),
   * baz merkezlerine bir hidrojen eklenir (yük +1). Var olan yükler korunur.
   */
  function protonate(molblock, { pH = 7.4 } = {}) {
    const ms = microstate(molblock, pH);
    const mol = parse(molblock);
    const changes = [];
    const removeIdx = new Set();
    const addList = [];
    const adj = neighbourList(mol);
    for (const s of ms.sites) {
      if (!s.ionized) continue;
      const a = mol.atoms[s.i];
      if (!a) continue;
      if (s.kind === 'asit') {
        if ((a.charge | 0) < 0) continue; // zaten iyonlaşmış
        const h = adj[s.i].find((j) => mol.atoms[j].el === 'H' && !removeIdx.has(j));
        if (h == null) { changes.push({ i: s.i, group: s.group, note: 'açık hidrojen yok, yük verildi' }); }
        else removeIdx.add(h);
        a.charge = (a.charge | 0) - 1;
        changes.push({ i: s.i, group: s.group, kind: 'asit', pka: s.pka, label: s.label, from: 0, to: -1 });
      } else {
        if ((a.charge | 0) > 0) continue;
        addList.push({ on: s.i, at: hydrogenSpot(mol, s.i, adj) });
        a.charge = (a.charge | 0) + 1;
        changes.push({ i: s.i, group: s.group, kind: 'baz', pka: s.pka, label: s.label, from: 0, to: 1 });
      }
    }
    if (!removeIdx.size && !addList.length) return { molblock: write(mol), charge: ms.charge, changes, sites: ms.sites };
    // hidrojen çıkar: atomları yeniden numarala
    const keep = mol.atoms.map((_, i) => !removeIdx.has(i));
    const map = [];
    let n = 0;
    for (let i = 0; i < mol.atoms.length; i++) map.push(keep[i] ? n++ : -1);
    const next = {
      title: mol.title, program: mol.program, comment: mol.comment,
      atoms: mol.atoms.filter((_, i) => keep[i]),
      bonds: mol.bonds.filter((b) => keep[b.a] && keep[b.b]).map((b) => ({ a: map[b.a], b: map[b.b], order: b.order })),
    };
    // hidrojen ekle (sona)
    for (const h of addList) {
      next.atoms.push({ x: h.at.x, y: h.at.y, z: h.at.z, el: 'H', charge: 0 });
      next.bonds.push({ a: map[h.on], b: next.atoms.length - 1, order: 1 });
    }
    return { molblock: write(next), charge: ms.charge, changes, sites: ms.sites };
  }

  /** Ligand özeti: atom/ağır atom sayısı, verici/alıcı sayısı, yük, kütle. */
  function summary(molblock) {
    const mol = parse(molblock);
    const adj = neighbourList(mol);
    let heavy = 0;
    let hbd = 0;
    let hba = 0;
    let mass = 0;
    mol.atoms.forEach((a, i) => {
      mass += MASS[a.el] || 0;
      if (a.el === 'H') {
        const p = adj[i][0];
        if (p != null && (mol.atoms[p].el === 'N' || mol.atoms[p].el === 'O')) hbd++;
        return;
      }
      heavy++;
      if (a.el === 'N' || a.el === 'O') hba++;
    });
    return {
      atoms: mol.atoms.length,
      heavy,
      hbd,
      hba,
      charge: mol.atoms.reduce((s, a) => s + (a.charge | 0), 0),
      mass: +mass.toFixed(2),
    };
  }

  /** Aynı yapının başka konformeri: koordinatlar girdi atom sırasıyla değiştirilir. */
  function withCoords(molblock, coords) {
    const mol = parse(molblock);
    if (!Array.isArray(coords) || coords.length !== mol.atoms.length) throw new Error('Koordinat sayısı atom sayısına uymuyor.');
    mol.atoms.forEach((a, i) => {
      a.x = +Number(coords[i][0]).toFixed(4);
      a.y = +Number(coords[i][1]).toFixed(4);
      a.z = +Number(coords[i][2]).toFixed(4);
    });
    return write(mol);
  }

  M3D.PrepLigand = { parse, write, microstate, protonate, summary, hydrogenSpot, withCoords };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.PrepLigand;
})(typeof window !== 'undefined' ? window : globalThis);
