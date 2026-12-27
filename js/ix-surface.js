/*
 * Etkileşim diyagramının yüzey bilgisi (saf hesap; Node testleri de kullanır).
 *   exposure(atoms, ligandIdx)      ligand atomlarının çözücüye açık alanı (Å²): tek başına (free) ve çevresi varken (open)
 *   pocketPaths(P2, share, opts)    2B çizimde ligandın gömülü yanını çevreleyen açık eğriler
 *   haloRadius(open)                çözücü lekesinin yarıçapı (bağ boyu biriminde)
 * Alan: Shrake ve Rupley 1973 (J. Mol. Biol. 79, 351), 1,4 Å sonda; su sayılmaz.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const need = (key, file) => M3D[key] || (typeof require === 'function' ? require(file) : null);
  const X = () => need('IxDetect', './ix-detect.js');
  const PR = () => need('Protein', './protein.js');
  const PROBE = 1.4;

  // Küre üzerinde eşit dağılmış noktalar (altın açı)
  function sphere(n) {
    const out = [];
    const g = Math.PI * (3 - Math.sqrt(5));
    for (let k = 0; k < n; k++) { const z = 1 - (2 * k + 1) / n; const r = Math.sqrt(1 - z * z); out.push([r * Math.cos(g * k), r * Math.sin(g * k), z]); }
    return out;
  }

  const EL = (a) => { const s = String(a.elem || a.el || '').trim(); const e = s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : ''; return e === 'D' ? 'H' : e; };
  const WATER = /^(HOH|WAT|DOD|H2O|SOL|TIP\d?|SPC)$/;

  /**
   * Dönen: { idx: ligandın ağır atomlarının indexleri, free: [Å²], open: [Å²] }. Aynı girdi hep aynı sonucu verir.
   */
  function exposure(atoms, ligandIdx, { points = 194, skip = null } = {}) {
    const rad = (e) => X().VDW[e] || 1.8;
    const mine = new Set(ligandIdx);
    const lig = atoms.filter((a) => mine.has(a.index) && EL(a) !== 'H').map((a) => ({ x: a.x, y: a.y, z: a.z, r: rad(EL(a)) + PROBE, id: a.index, mine: true }));
    const R = 2 * (2.1 + PROBE);
    const box = lig.reduce((b, a) => [Math.min(b[0], a.x), Math.min(b[1], a.y), Math.min(b[2], a.z), Math.max(b[3], a.x), Math.max(b[4], a.y), Math.max(b[5], a.z)], [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    const env = [];
    for (const a of atoms) {
      if (mine.has(a.index) || a.x < box[0] - R || a.x > box[3] + R || a.y < box[1] - R || a.y > box[4] + R || a.z < box[2] - R || a.z > box[5] + R) continue;
      const e = EL(a);
      if (e === 'H' || WATER.test(PR().resn(a)) || skip?.has(a.index)) continue;
      env.push({ x: a.x, y: a.y, z: a.z, r: rad(e) + PROBE, mine: false });
    }
    const grid = new (PR().Grid)([...lig, ...env], R);
    const S = sphere(points);
    const free = [];
    const open = [];
    for (const a of lig) {
      const near = grid.near(a, R).filter((q) => Math.hypot(q.x - a.x, q.y - a.y, q.z - a.z) < a.r + q.r);
      const own = near.filter((q) => q.mine);
      const out = near.filter((q) => !q.mine);
      const inside = (list, x, y, z) => list.some((q) => (x - q.x) ** 2 + (y - q.y) ** 2 + (z - q.z) ** 2 < q.r * q.r);
      let f = 0;
      let o = 0;
      for (const s of S) {
        const x = a.x + a.r * s[0];
        const y = a.y + a.r * s[1];
        const z = a.z + a.r * s[2];
        if (inside(own, x, y, z)) continue;
        f++;
        if (!inside(out, x, y, z)) o++;
      }
      const area = (4 * Math.PI * a.r * a.r) / points;
      free.push(f * area);
      open.push(o * area);
    }
    return { idx: lig.map((a) => a.id), free, open };
  }

  M3D.IxSurface = { exposure, sphere, PROBE };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.IxSurface;
})(typeof window !== 'undefined' ? window : globalThis);
