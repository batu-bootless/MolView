/*
 * Cep (bağlanma bölgesi) bulucu — saf hesap, DOM yok; Node'daki birim testleri de kullanır.
 *
 *   find(atoms, opts)              → [{ rank, center, volume, extent, min, max, points, buried, residues }]
 *   fromLigand(atoms, idx, opts)   → bağlı bir ligandın çevresinden bölge
 *   fromResidues(atoms, keys, opts)→ seçilen kalıntılardan bölge
 *   box(site, opts)                → arama kutusu { cx, cy, cz, sx, sy, sz }
 *   grid(atoms, opts)              → { occ, buried, nx, ny, nz, step, origin } (testler ve görselleştirme için)
 *
 * Yöntem (gömülülük taraması): protein atomlarının van der Waals + sonda yarıçapı içindeki ızgara noktaları
 * "dolu" sayılır; boş noktalarda yedi doğrultuda (üç eksen + dört köşegen) iki yönde de protein görülüyorsa
 * o nokta o doğrultuda gömülüdür. Beş ve üstü doğrultuda gömülü noktalar cebi oluşturur, komşuluk
 * kümelemesiyle ayrılır ve hacme göre sıralanır. (Levitt & Banaszak 1992; Hendlich, Rippmann & Barnickel 1997
 * ile aynı ölçüt; kod bizim.)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const need = (key, file) => M3D[key] || (typeof require === 'function' ? require(file) : null);
  const X = () => need('IxDetect', './ix-detect.js');

  const VDW_FALLBACK = { H: 1.1, C: 1.7, N: 1.55, O: 1.52, F: 1.47, P: 1.8, S: 1.8, CL: 1.75, BR: 1.85, I: 1.98, SE: 1.9, ZN: 1.39, MG: 1.73, NA: 2.27, K: 2.75, CA: 2.31, FE: 1.8, MN: 1.8, CU: 1.4 };
  const WATER = new Set(['HOH', 'WAT', 'DOD', 'H2O', 'SOL', 'TIP3']);
  const EL = (a) => String(a.elem || a.el || '').trim().toUpperCase();
  const RESN = (a) => String(a.resn || '').trim().toUpperCase();
  const isH = (a) => EL(a) === 'H' || EL(a) === 'D';
  const vdw = (a) => {
    const ix = X();
    const t = ix && ix.VDW ? ix.VDW : null;
    const e = EL(a);
    return (t && (t[e] || t[e[0] + e.slice(1).toLowerCase()])) || VDW_FALLBACK[e] || 1.7;
  };
  const resKey = (a) => `${a.chain || 'A'}|${a.resi}|${a.inscode || a.icode || ''}`;

  // Yedi tarama doğrultusu: üç eksen + dört küp köşegeni
  const DIRS = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 1], [1, 1, -1], [1, -1, 1], [-1, 1, 1]];

  /** Protein atomlarını ızgaraya işler ve her boş noktanın gömülülüğünü sayar. */
  function grid(atoms, { step = 0.8, probe = 1.4, margin = 3, reach = 10, region = null } = {}) {
    const heavy = atoms.filter((a) => !isH(a) && !WATER.has(RESN(a)));
    if (!heavy.length) throw new Error('Yapıda ağır atom yok.');
    let mnx = Infinity; let mny = Infinity; let mnz = Infinity;
    let mxx = -Infinity; let mxy = -Infinity; let mxz = -Infinity;
    for (const a of heavy) {
      if (a.x < mnx) mnx = a.x; if (a.y < mny) mny = a.y; if (a.z < mnz) mnz = a.z;
      if (a.x > mxx) mxx = a.x; if (a.y > mxy) mxy = a.y; if (a.z > mxz) mxz = a.z;
    }
    if (region) { // yalnız belli bir kutu taranır (hız)
      mnx = Math.max(mnx, region.min.x); mny = Math.max(mny, region.min.y); mnz = Math.max(mnz, region.min.z);
      mxx = Math.min(mxx, region.max.x); mxy = Math.min(mxy, region.max.y); mxz = Math.min(mxz, region.max.z);
    }
    const origin = { x: mnx - margin, y: mny - margin, z: mnz - margin };
    const nx = Math.max(3, Math.ceil((mxx + margin - origin.x) / step) + 1);
    const ny = Math.max(3, Math.ceil((mxy + margin - origin.y) / step) + 1);
    const nz = Math.max(3, Math.ceil((mxz + margin - origin.z) / step) + 1);
    const n = nx * ny * nz;
    if (n > 40e6) throw new Error('Tarama ızgarası çok büyük; bölgeyi daraltın.');
    const occ = new Uint8Array(n);
    const at = (i, j, k) => (i * ny + j) * nz + k;
    // doluluk: her atomun çevresindeki küp taranır
    for (const a of heavy) {
      const r = vdw(a) + probe;
      const r2 = r * r;
      const i0 = Math.max(0, Math.floor((a.x - r - origin.x) / step));
      const i1 = Math.min(nx - 1, Math.ceil((a.x + r - origin.x) / step));
      const j0 = Math.max(0, Math.floor((a.y - r - origin.y) / step));
      const j1 = Math.min(ny - 1, Math.ceil((a.y + r - origin.y) / step));
      const k0 = Math.max(0, Math.floor((a.z - r - origin.z) / step));
      const k1 = Math.min(nz - 1, Math.ceil((a.z + r - origin.z) / step));
      for (let i = i0; i <= i1; i++) {
        const dx = origin.x + i * step - a.x;
        const dx2 = dx * dx;
        for (let j = j0; j <= j1; j++) {
          const dy = origin.y + j * step - a.y;
          const dxy2 = dx2 + dy * dy;
          if (dxy2 > r2) continue;
          for (let k = k0; k <= k1; k++) {
            const dz = origin.z + k * step - a.z;
            if (dxy2 + dz * dz <= r2) occ[at(i, j, k)] = 1;
          }
        }
      }
    }
    // gömülülük: her doğrultuda çizgi taraması (ileri/geri tek geçiş)
    const buried = new Uint8Array(n);
    const before = new Uint8Array(Math.max(nx, ny, nz) * 2);
    for (const [dx, dy, dz] of DIRS) {
      const stepLen = step * Math.sqrt(dx * dx + dy * dy + dz * dz);
      const maxSteps = Math.max(1, Math.round(reach / stepLen));
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
        // yalnız çizgi başlangıçları: bir önceki nokta ızgara dışında
        const pi = i - dx; const pj = j - dy; const pk = k - dz;
        if (pi >= 0 && pi < nx && pj >= 0 && pj < ny && pk >= 0 && pk < nz) continue;
        // çizgiyi topla
        let li = i; let lj = j; let lk = k;
        const idxs = [];
        while (li >= 0 && li < nx && lj >= 0 && lj < ny && lk >= 0 && lk < nz) {
          idxs.push(at(li, lj, lk));
          li += dx; lj += dy; lk += dz;
        }
        const m = idxs.length;
        if (m > before.length) continue;
        let last = -1e9;
        for (let t = 0; t < m; t++) {
          if (occ[idxs[t]]) { last = t; before[t] = 0; } else before[t] = (t - last) <= maxSteps ? 1 : 0;
        }
        last = 1e9;
        for (let t = m - 1; t >= 0; t--) {
          if (occ[idxs[t]]) last = t;
          else if (before[t] && (last - t) <= maxSteps) buried[idxs[t]]++;
        }
      }
    }
    return { occ, buried, nx, ny, nz, step, origin, at };
  }

  /** Komşu (6 yönlü) gömülü noktaları kümeler, hacme göre sıralar. */
  function find(atoms, opts = {}) {
    const o = { step: 0.8, probe: 1.4, margin: 3, reach: 10, minBuried: 5, minVolume: 50, max: 10, lining: 5, ...opts };
    const g = grid(atoms, o);
    const { nx, ny, nz, step, origin, buried, occ } = g;
    const n = nx * ny * nz;
    const seen = new Uint8Array(n);
    const sites = [];
    const stack = new Int32Array(n);
    for (let start = 0; start < n; start++) {
      if (seen[start] || occ[start] || buried[start] < o.minBuried) continue;
      let top = 0;
      stack[top++] = start;
      seen[start] = 1;
      const pts = [];
      let bsum = 0;
      while (top > 0) {
        const cur = stack[--top];
        const k = cur % nz;
        const j = ((cur - k) / nz) % ny;
        const i = ((cur - k) / nz - j) / ny;
        pts.push(cur);
        bsum += buried[cur];
        const push = (ii, jj, kk) => {
          if (ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz) return;
          const q = (ii * ny + jj) * nz + kk;
          if (seen[q] || occ[q] || buried[q] < o.minBuried) return;
          seen[q] = 1;
          stack[top++] = q;
        };
        push(i + 1, j, k); push(i - 1, j, k); push(i, j + 1, k); push(i, j - 1, k); push(i, j, k + 1); push(i, j, k - 1);
      }
      const volume = pts.length * step * step * step;
      if (volume < o.minVolume) continue;
      let sx = 0; let sy = 0; let sz = 0;
      let mnx = Infinity; let mny = Infinity; let mnz = Infinity;
      let mxx = -Infinity; let mxy = -Infinity; let mxz = -Infinity;
      const coords = [];
      for (const p of pts) {
        const k = p % nz;
        const j = ((p - k) / nz) % ny;
        const i = ((p - k) / nz - j) / ny;
        const x = origin.x + i * step;
        const y = origin.y + j * step;
        const z = origin.z + k * step;
        coords.push({ x, y, z });
        sx += x; sy += y; sz += z;
        if (x < mnx) mnx = x; if (y < mny) mny = y; if (z < mnz) mnz = z;
        if (x > mxx) mxx = x; if (y > mxy) mxy = y; if (z > mxz) mxz = z;
      }
      const c = pts.length;
      sites.push({
        center: { x: +(sx / c).toFixed(3), y: +(sy / c).toFixed(3), z: +(sz / c).toFixed(3) },
        volume: +volume.toFixed(1),
        count: c,
        buried: +(bsum / c).toFixed(2),
        min: { x: mnx, y: mny, z: mnz },
        max: { x: mxx, y: mxy, z: mxz },
        extent: { x: +(mxx - mnx + step).toFixed(2), y: +(mxy - mny + step).toFixed(2), z: +(mxz - mnz + step).toFixed(2) },
        points: coords,
      });
    }
    sites.sort((a, b) => b.volume - a.volume);
    const out = sites.slice(0, o.max);
    out.forEach((s, i) => {
      s.rank = i + 1;
      s.residues = liningResidues(atoms, s.points, o.lining);
    });
    return out;
  }

  /** Cep noktalarının `cut` Å çevresindeki kalıntılar (en yakın uzaklıkla birlikte). */
  function liningResidues(atoms, points, cut = 5) {
    const cell = Math.max(cut, 4);
    const map = new Map();
    const gk = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    for (const p of points) {
      const k = gk(p.x, p.y, p.z);
      let b = map.get(k);
      if (!b) map.set(k, (b = []));
      b.push(p);
    }
    const best = new Map();
    for (const a of atoms) {
      if (isH(a)) continue;
      const ci = Math.floor(a.x / cell);
      const cj = Math.floor(a.y / cell);
      const ck = Math.floor(a.z / cell);
      let d2 = Infinity;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        const b = map.get(`${ci + i},${cj + j},${ck + k}`);
        if (!b) continue;
        for (const p of b) {
          const v = (p.x - a.x) ** 2 + (p.y - a.y) ** 2 + (p.z - a.z) ** 2;
          if (v < d2) d2 = v;
        }
      }
      if (d2 > cut * cut) continue;
      const key = resKey(a);
      const d = Math.sqrt(d2);
      const cur = best.get(key);
      if (!cur || d < cur.d) best.set(key, { key, chain: a.chain || 'A', resi: a.resi, resn: RESN(a), d: +d.toFixed(2), het: !!a.hetflag || !!a.het });
    }
    return [...best.values()].sort((a, b) => a.d - b.d);
  }

  /** Bağlı bir ligandın (atom dizinleri) çevresinden bölge. */
  function fromLigand(atoms, idx, { lining = 4.5 } = {}) {
    const list = (Array.isArray(idx) ? idx : [...idx]).map((i) => (typeof i === 'number' ? atoms[i] : i)).filter(Boolean);
    if (!list.length) throw new Error('Ligand atomu seçilmedi.');
    return siteOfAtoms(atoms, list, lining, 'ligand');
  }
  /** Seçilen kalıntılardan (anahtar listesi) bölge. */
  function fromResidues(atoms, keys, { lining = 4.5 } = {}) {
    const want = new Set([].concat(keys));
    const list = atoms.filter((a) => want.has(resKey(a)) && !isH(a));
    if (!list.length) throw new Error('Seçilen kalıntı bulunamadı.');
    return siteOfAtoms(atoms, list, lining, 'residues');
  }
  function siteOfAtoms(atoms, list, lining, source) {
    let sx = 0; let sy = 0; let sz = 0;
    let mnx = Infinity; let mny = Infinity; let mnz = Infinity;
    let mxx = -Infinity; let mxy = -Infinity; let mxz = -Infinity;
    for (const a of list) {
      sx += a.x; sy += a.y; sz += a.z;
      if (a.x < mnx) mnx = a.x; if (a.y < mny) mny = a.y; if (a.z < mnz) mnz = a.z;
      if (a.x > mxx) mxx = a.x; if (a.y > mxy) mxy = a.y; if (a.z > mxz) mxz = a.z;
    }
    const c = list.length;
    const keys = new Set(list.map(resKey));
    return {
      rank: 0, source,
      center: { x: +(sx / c).toFixed(3), y: +(sy / c).toFixed(3), z: +(sz / c).toFixed(3) },
      min: { x: mnx, y: mny, z: mnz },
      max: { x: mxx, y: mxy, z: mxz },
      extent: { x: +(mxx - mnx).toFixed(2), y: +(mxy - mny).toFixed(2), z: +(mxz - mnz).toFixed(2) },
      volume: null,
      points: list.map((a) => ({ x: a.x, y: a.y, z: a.z })),
      residues: liningResidues(atoms.filter((a) => !keys.has(resKey(a))), list.map((a) => ({ x: a.x, y: a.y, z: a.z })), lining),
    };
  }

  /**
   * Arama kutusu: bölgenin sınırlarına her yönde `pad` Å eklenir (motorun kendi autobox kuralıyla aynı),
   * kenar `minSize`–`maxSize` arasına sıkıştırılır ve 0,5 Å'ya yuvarlanır.
   */
  function box(site, { pad = 4, minSize = 12, maxSize = 40 } = {}) {
    const clamp = (v) => Math.min(maxSize, Math.max(minSize, Math.round((v + 2 * pad) * 2) / 2));
    return {
      cx: +(((site.min.x + site.max.x) / 2)).toFixed(2),
      cy: +(((site.min.y + site.max.y) / 2)).toFixed(2),
      cz: +(((site.min.z + site.max.z) / 2)).toFixed(2),
      sx: clamp(site.max.x - site.min.x),
      sy: clamp(site.max.y - site.min.y),
      sz: clamp(site.max.z - site.min.z),
    };
  }

  M3D.Pocket = { find, grid, box, fromLigand, fromResidues, liningResidues, DIRS, vdw };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Pocket;
})(typeof window !== 'undefined' ? window : globalThis);
