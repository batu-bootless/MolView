/*
 * Enerji çerçeveleri: kristalde komşu molekül çiftlerinin etkileşim enerjisi ve bunun üç boyutlu
 * gösterimi. Merkez molekülün çevresindeki moleküller temas uzaklığına göre seçilir, bakışımla
 * denk olanlar (aynı uzaklık imzası) tek satırda birleştirilir; her çift için tekil nokta hesabı
 * yapılır ve etkileşim enerjisi E(AB) − E(A) − E(B) olarak bulunur. Çizimde kütle merkezleri
 * arasına, kalınlığı |E| ile ölçekli silindirler konur: paketlenmenin hangi yönde güçlü olduğu
 * doğrudan görünür.
 *
 *   M. J. Turner, S. P. Thomas, M. W. Shi, D. Jayatilaka, M. A. Spackman,
 *   Chem. Commun. 51, 3735 (2015), doi:10.1039/C4CC09074H — enerji çerçevesi gösterimi.
 *
 * Not: temel set üst üste binme hatası (BSSE) düzeltilmez; enerjiler göreli karşılaştırma içindir.
 * Saf işlevler, DOM yok.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const H = M3D.Hirshfeld || (typeof require !== 'undefined' ? require('./hirshfeld.js') : null);
  const EH_KJ = 2625.499639479;      // Eh → kJ/mol

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  /**
   * Merkez molekülün komşu çiftleri.
   * @param {{atoms:Array, centroid:number[]}} pick merkez molekül
   * @param {Array} mols bloktaki bütün moleküller (H.molecules çıktısı)
   * @param {{touch?:number, max?:number}} [opts] touch: en kısa atom-atom uzaklığı sınırı (Å)
   * @returns {Array} [{mol, R, closest, contacts, formula, key, mult, index}]
   */
  function pairs(pick, mols, opts = {}) {
    const touch = opts.touch == null ? 4.0 : opts.touch;
    const out = [];
    for (const m of mols) {
      if (m === pick) continue;
      let closest = Infinity; let contacts = 0;
      for (const a of pick.atoms) for (const b of m.atoms) {
        const d = dist(a, b);
        if (d < closest) closest = d;
        if (d < touch) contacts++;
      }
      if (!(closest < touch)) continue;
      const R = Math.hypot(...[0, 1, 2].map((k) => m.centroid[k] - pick.centroid[k]));
      // Bakışım imzası: kütle merkezi uzaklığı + en kısa altı atom-atom uzaklığı
      const ds = [];
      for (const a of pick.atoms) for (const b of m.atoms) ds.push(dist(a, b));
      ds.sort((x, y) => x - y);
      const key = [R, ...ds.slice(0, 6)].map((x) => x.toFixed(2)).join('|');
      out.push({ mol: m, R, closest, contacts, formula: m.formula, key, mult: 1 });
    }
    out.sort((a, b) => a.R - b.R);
    // Denk çiftleri birleştir
    const byKey = new Map();
    for (const p of out) {
      const q = byKey.get(p.key);
      if (q) { q.mult++; q.all.push(p); } else { p.all = [p]; byKey.set(p.key, p); }
    }
    const rows = [...byKey.values()];
    rows.forEach((r, i) => { r.index = i; });
    return opts.max ? rows.slice(0, opts.max) : rows;
  }

  /** İş tanımı: tekil nokta. atoms → [[el, x, y, z]] */
  function spec(atoms, level, title, charge = 0, mult = 1) {
    return {
      molecule: { atoms: atoms.map((a) => [a.el, a.x, a.y, a.z]), charge, mult, title },
      steps: [{ type: 'sp', level }],
    };
  }

  /** Bir çiftin işleri: ikili (ve gerekiyorsa komşu molekülün tekil hesabı). */
  function jobs(pick, pair, level, name = 'çift') {
    const both = pick.atoms.concat(pair.mol.atoms);
    const list = [{ role: 'dimer', spec: spec(both, level, `${name} · ikili`) }];
    if (pair.formula !== pick.formula) list.push({ role: 'other', spec: spec(pair.mol.atoms, level, `${name} · komşu`) });
    return list;
  }

  /** Merkez molekülün tekil hesabı. */
  function monomerJob(pick, level, name = 'merkez') {
    return spec(pick.atoms, level, `${name} · tek molekül`);
  }

  /** E(AB) − E(A) − E(B) (kJ/mol). Enerjiler Hartree. */
  function interaction(eAB, eA, eB) {
    if (![eAB, eA, eB].every(Number.isFinite)) return null;
    return (eAB - eA - eB) * EH_KJ;
  }

  /**
   * Kafes enerjisi kestirimi: Σ mult·E/2 (molekül başına, kJ/mol).
   * Kesilen yarıçap dışındaki çiftler sayılmadığı için alt sınırdır.
   */
  function lattice(rows) {
    const known = rows.filter((r) => Number.isFinite(r.energy));
    if (!known.length) return null;
    return { value: known.reduce((t, r) => t + r.mult * r.energy, 0) / 2, pairs: known.length, missing: rows.length - known.length };
  }

  /**
   * Çizim: kütle merkezleri arasında silindirler. Kalınlık |E| ile ölçekli.
   * @param {Array} rows [{mol, energy}] (energy kJ/mol; çekici < 0)
   * @param {{centroid:number[]}} pick
   * @param {{scale?:number, min?:number, cut?:number}} [opts] scale: Å/(kJ/mol)
   */
  function shapes(rows, pick, opts = {}) {
    const scale = opts.scale == null ? 0.004 : opts.scale;
    const min = opts.min == null ? 0.02 : opts.min;
    const cut = opts.cut == null ? 1 : opts.cut;                 // |E| eşiği (kJ/mol)
    const out = [];
    for (const r of rows) {
      if (!Number.isFinite(r.energy) || Math.abs(r.energy) < cut) continue;
      for (const q of r.all || [r]) {
        out.push({
          start: { x: pick.centroid[0], y: pick.centroid[1], z: pick.centroid[2] },
          end: { x: q.mol.centroid[0], y: q.mol.centroid[1], z: q.mol.centroid[2] },
          radius: Math.max(min, Math.abs(r.energy) * scale),
          color: r.energy < 0 ? '#2563eb' : '#be123c',          // çekici mavi, itici kırmızı
          energy: r.energy,
        });
      }
    }
    return out;
  }

  /** Çift tablosu için CSV. */
  function csv(rows, pick) {
    const out = ['# Enerji çerçevesi', `# merkez molekül,${pick ? pick.formula : ''}`,
      'no,komşu,çokluk,merkez uzaklığı (Å),en kısa temas (Å),E (kJ/mol)'];
    for (const r of rows) {
      out.push([r.index + 1, r.formula, r.mult, r.R.toFixed(3), r.closest.toFixed(3),
        Number.isFinite(r.energy) ? r.energy.toFixed(2) : ''].join(','));
    }
    return out.join('\n');
  }

  M3D.Frameworks = { pairs, jobs, monomerJob, spec, interaction, lattice, shapes, csv, EH_KJ };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Frameworks;
})(typeof window !== 'undefined' ? window : globalThis);
