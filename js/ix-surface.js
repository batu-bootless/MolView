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

  /* ---------- Çizimdeki karşılıkları (uzunluk birimi: bağ boyu) ---------- */
  /** Çözücü lekesinin yarıçapı: açık alanın karekökü */
  const haloRadius = (open) => (open < 1 ? 0 : 0.15 * Math.sqrt(open));

  /**
   * Cep çizgisi. P: ligandın 2B konumları; open/free: atom başına açık alan. Ligandın çevresinde sabit uzaklıkta giden
   * yumuşak eğrinin, yakınındaki atomları gömülü olan parçaları döner: [{ pts: [[x,y]…], closed }].
   */
  function pocketPaths(P, open, free, { offset = 1.25, soft = 0.4, reach = 1.6, limit = 0.22, step = 0.2, min = 2.2 } = {}) {
    if (!P.length || !free.some((f, i) => f > open[i] + 1)) return [];
    const pad = offset + soft * 3 + 0.6;
    const xs = P.map((p) => p[0]);
    const ys = P.map((p) => p[1]);
    const x0 = Math.min(...xs) - pad;
    const y0 = Math.min(...ys) - pad;
    const nx = Math.ceil((Math.max(...xs) + pad - x0) / step) + 1;
    const ny = Math.ceil((Math.max(...ys) + pad - y0) / step) + 1;
    const F = new Float64Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * step;
      const y = y0 + j * step;
      let s = 0;
      for (const p of P) { const d = Math.hypot(x - p[0], y - p[1]); if (d < pad + 1.5) s += Math.exp(-d / soft); }
      F[j * nx + i] = s > 0 ? -soft * Math.log(s) - offset : 9;
    }
    const loops = isoLoops(F, nx, ny).map((L) => L.map(([i, j]) => [x0 + i * step, y0 + j * step]));
    const area = (L) => { let a = 0; for (let k = 0; k < L.length; k++) { const p = L[k]; const q = L[(k + 1) % L.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2); };
    const inside = (p, L) => { let c = false; for (let a = 0, b = L.length - 1; a < L.length; b = a++) if ((L[a][1] > p[1]) !== (L[b][1] > p[1]) && p[0] < ((L[b][0] - L[a][0]) * (p[1] - L[a][1])) / (L[b][1] - L[a][1]) + L[a][0]) c = !c; return c; };
    const outer = loops.filter((L) => L.length > 12 && !loops.some((o) => o !== L && area(o) > area(L) && inside(L[0], o)));
    const out = [];
    for (const raw of outer) {
      const L = resample(raw, 0.25);
      const n = L.length;
      const share = L.map((p) => { let o = 0; let f = 0; P.forEach((q, i) => { const d2 = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; const w = Math.exp(-d2 / (reach * reach)); o += w * open[i]; f += w * free[i]; }); return f > 1e-6 ? o / f : 1; });
      const mean = share.map((_, k) => { let s = 0; for (let d = -4; d <= 4; d++) s += share[(k + d + n) % n]; return s / 9; });
      const keep = mean.map((v) => v < limit);
      // Kısa boşluklar kapanır, kısa parçalar atılır
      const runs = (flag) => { const r = []; const s0 = keep.findIndex((v, k) => v !== keep[(k - 1 + n) % n]); if (s0 < 0) return keep[0] === flag ? [[0, n]] : []; for (let k = 0; k < n;) { const a = (s0 + k) % n; let m = 0; while (m < n && keep[(a + m) % n] === keep[a]) m++; if (keep[a] === flag) r.push([a, m]); k += m; } return r; };
      for (const [a, m] of runs(false)) if (m * 0.25 < 1.2) for (let k = 0; k < m; k++) keep[(a + k) % n] = true;
      for (const [a, m] of runs(true)) {
        if (m === n) { out.push({ pts: smooth(L, true), closed: true }); break; }
        if (m * 0.25 < min) continue;
        out.push({ pts: smooth(Array.from({ length: m }, (_, k) => L[(a + k) % n]), false), closed: false });
      }
    }
    return out;
  }

  /** Eşdeğer (F = 0) kapalı eğriler, ızgara biriminde */
  function isoLoops(F, nx, ny) {
    const seg = new Map();
    const id = (i, j, h) => (h ? 1 : 0) + 2 * (j * nx + i);
    const pt = new Map();
    const cut = (i, j, h) => {
      const k = id(i, j, h);
      if (!pt.has(k)) { const a = F[j * nx + i]; const b = h ? F[j * nx + i + 1] : F[(j + 1) * nx + i]; const t = a / (a - b); pt.set(k, h ? [i + t, j] : [i, j + t]); }
      return k;
    };
    const link = (a, b) => { (seg.get(a) || seg.set(a, []).get(a)).push(b); (seg.get(b) || seg.set(b, []).get(b)).push(a); };
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = F[j * nx + i] < 0;
      const b = F[j * nx + i + 1] < 0;
      const c = F[(j + 1) * nx + i + 1] < 0;
      const d = F[(j + 1) * nx + i] < 0;
      const e = [];
      if (a !== b) e.push(cut(i, j, true));
      if (b !== c) e.push(cut(i + 1, j, false));
      if (c !== d) e.push(cut(i, j + 1, true));
      if (d !== a) e.push(cut(i, j, false));
      if (e.length === 2) link(e[0], e[1]);
      else if (e.length === 4) { link(e[0], a ? e[3] : e[1]); link(e[2], a ? e[1] : e[3]); }
    }
    const loops = [];
    const used = new Set();
    for (const s of seg.keys()) {
      if (used.has(s)) continue;
      const L = [];
      let cur = s;
      let prev = -1;
      while (cur !== undefined && !used.has(cur)) { used.add(cur); L.push(pt.get(cur)); const nxt = seg.get(cur).find((k) => k !== prev && !used.has(k)); prev = cur; cur = nxt; }
      loops.push(L);
    }
    return loops;
  }
  function resample(L, d) {
    const S = [0];
    for (let k = 1; k <= L.length; k++) { const a = L[k - 1]; const b = L[k % L.length]; S.push(S[k - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const total = S[L.length];
    const n = Math.max(8, Math.round(total / d));
    const out = [];
    let k = 0;
    for (let q = 0; q < n; q++) { const s = (q * total) / n; while (S[k + 1] < s) k++; const t = (s - S[k]) / (S[k + 1] - S[k] || 1); const a = L[k]; const b = L[(k + 1) % L.length]; out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
    return out;
  }
  function smooth(L, closed) {
    let A = L;
    for (let r = 0; r < 6; r++) {
      const n = A.length;
      A = A.map((p, k) => { if (!closed && (k === 0 || k === n - 1)) return p; const a = A[(k - 1 + n) % n]; const b = A[(k + 1) % n]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
    }
    return A.filter((_, k) => k % 2 === 0 || (!closed && k === A.length - 1));
  }

  M3D.IxSurface = { exposure, sphere, PROBE, haloRadius, pocketPaths, isoLoops };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.IxSurface;
})(typeof window !== 'undefined' ? window : globalThis);
