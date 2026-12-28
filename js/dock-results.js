/*
 * Yerleştirme sonuçları (saf hesap, DOM yok; Node'daki birim testleri de kullanır).
 * Skor bir TAHMİNDİR: deneysel bağlanma afinitesi ya da biyolojik etkinlik değildir.
 *
 *   poseAtoms(pdbqt)                        → [{ serial, name, type, x, y, z }]
 *   poseToMolblock(molblock, pose, atomMap) → poz koordinatlı mol dosyası (bağlar korunur,
 *                                             apolar hidrojenler yerel çerçeveyle geri konur)
 *   automorphisms(elements, bonds)          → çizge özeşlemeleri (simetrik gruplar)
 *   rmsd(A, B, { bonds, elements, match })  → 'order' | 'element' | 'graph' eşleme ile RMSD
 *   cluster(poses, { cut })                 → kümeler (A, B, C…) ve temsilciler
 *   efficiency(energy, heavy)               → ligand verimi (kcal/mol / ağır atom)
 *   summarize(poses, opts)                  → tablo satırları
 *   toCsv(rows)                             → CSV metni
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const need = (key, file) => M3D[key] || (typeof require === 'function' ? require(file) : null);
  const AL = () => need('Align', './align.js');
  const PL = () => need('PrepLigand', './prep-ligand.js');

  /* ---------------- poz okuma ---------------- */
  /** PDBQT poz bloğundaki atomlar (sütunlar: seri 7-11, ad 13-16, x/y/z 31-54, tür 78-79). */
  function poseAtoms(pdbqt) {
    const out = [];
    for (const line of String(pdbqt || '').split(/\r?\n/)) {
      if (!/^(ATOM|HETATM)/.test(line)) continue;
      out.push({
        serial: parseInt(line.slice(6, 11), 10),
        name: line.slice(12, 16).trim(),
        resn: line.slice(17, 20).trim(),
        x: parseFloat(line.slice(30, 38)),
        y: parseFloat(line.slice(38, 46)),
        z: parseFloat(line.slice(46, 54)),
        type: line.slice(77, 79).trim(),
      });
    }
    return out;
  }
  const isHydrogenType = (t) => t === 'HD' || t === 'HS' || t === 'H';
  /** Pozun ağır atomları (kümeleme ve RMSD için). */
  const poseHeavy = (pdbqt) => poseAtoms(pdbqt).filter((a) => !isHydrogenType(a.type));

  /**
   * Poz koordinatlarını hazırlanmış ligand mol dosyasına yazar: bağlar, mertebeler ve yükler korunur.
   * PDBQT'de olmayan apolar hidrojenler, bağlı olduğu ağır atomun yerel çerçevesi taşınarak konur.
   */
  function poseToMolblock(molblock, posePdbqt, atomMap) {
    const Lig = PL();
    const Align = AL();
    if (!Lig) throw new Error('Ligand modülü yüklü değil.');
    const mol = Lig.parse(molblock);
    const atoms = poseAtoms(posePdbqt);
    const bySerial = new Map(atoms.map((a) => [a.serial, a]));
    const next = mol.atoms.map((a) => ({ ...a }));
    const moved = new Array(mol.atoms.length).fill(false);
    let missing = 0;
    mol.atoms.forEach((a, i) => {
      const s = atomMap ? atomMap[i] : 0;
      const p = s ? bySerial.get(s) : null;
      if (!p) { if (s) missing++; return; }
      next[i].x = p.x; next[i].y = p.y; next[i].z = p.z;
      moved[i] = true;
    });
    // apolar hidrojenler: komşu ağır atomun çevresi (eski → yeni) katı dönüşümle taşınır
    const adj = mol.atoms.map(() => []);
    for (const b of mol.bonds) { adj[b.a].push(b.b); adj[b.b].push(b.a); }
    mol.atoms.forEach((a, i) => {
      if (moved[i] || a.el !== 'H') return;
      const parent = adj[i].find((j) => moved[j]);
      if (parent == null) return;
      // yerel çerçeve: ana atomdan başlayıp eşlenmiş komşulara doğru genişler (metil için ikinci kabuk gerekir)
      const ref = [parent];
      const seen = new Set([i, parent]);
      const queue = [parent];
      while (queue.length && ref.length < 6) {
        const u = queue.shift();
        for (const j of adj[u]) {
          if (seen.has(j)) continue;
          seen.add(j);
          if (!moved[j]) continue;
          ref.push(j);
          queue.push(j);
          if (ref.length >= 6) break;
        }
      }
      if (ref.length >= 3 && Align) {
        const P = ref.map((j) => ({ x: mol.atoms[j].x, y: mol.atoms[j].y, z: mol.atoms[j].z }));
        const Q = ref.map((j) => ({ x: next[j].x, y: next[j].y, z: next[j].z }));
        const q = Align.applyPoint(Align.superpose(P, Q), { x: a.x, y: a.y, z: a.z });
        next[i].x = +q.x.toFixed(4); next[i].y = +q.y.toFixed(4); next[i].z = +q.z.toFixed(4);
      } else {
        // tek bağ ucunda: ana atomun yer değiştirmesi kadar kaydır
        const d = [next[parent].x - mol.atoms[parent].x, next[parent].y - mol.atoms[parent].y, next[parent].z - mol.atoms[parent].z];
        next[i].x = +(a.x + d[0]).toFixed(4); next[i].y = +(a.y + d[1]).toFixed(4); next[i].z = +(a.z + d[2]).toFixed(4);
      }
      moved[i] = true;
    });
    return { molblock: Lig.write({ ...mol, atoms: next }), moved: moved.filter(Boolean).length, missing };
  }

  /* ---------------- simetri ve RMSD ---------------- */
  /**
   * Çizge özeşlemeleri: aynı elementten ve aynı komşuluk sınıfından atomların yer değiştirmesi
   * (benzen halkasının dönmesi, metil hidrojenleri, karboksilat oksijenleri…).
   * Önce Weisfeiler-Lehman renk arıtması, sonra geri izlemeli eşleme; sayı `cap` ile sınırlı.
   * Komşuluk korunur, bağ mertebesi eşlenmez: aromatik halka tek/çift yazılmış olsa da simetrik sayılır.
   */
  function automorphisms(elements, bonds, { cap = 2000, budgetMs = 1000 } = {}) {
    const n = elements.length;
    const adj = Array.from({ length: n }, () => []);
    for (const b of bonds) {
      if (b.a == null || b.b == null) continue;
      adj[b.a].push({ j: b.b, order: b.order || 1 });
      adj[b.b].push({ j: b.a, order: b.order || 1 });
    }
    let color = elements.map((e, i) => `${e}|${adj[i].length}`);
    for (let it = 0; it < Math.min(8, n); it++) {
      const next = color.map((c, i) => `${c}#${adj[i].map((e) => `${color[e.j]}~${e.order}`).sort().join(',')}`);
      const uniq = new Map();
      const packed = next.map((c) => { if (!uniq.has(c)) uniq.set(c, String(uniq.size)); return uniq.get(c); });
      if (packed.join('|') === color.join('|')) break;
      color = packed;
    }
    const sameColor = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => j).filter((j) => color[j] === color[i]));
    const neigh = adj.map((l) => new Set(l.map((e) => e.j)));
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => sameColor[a].length - sameColor[b].length);
    const perms = [];
    const map = new Array(n).fill(-1);
    const used = new Array(n).fill(false);
    const t0 = Date.now();
    (function walk(k) {
      if (perms.length >= cap || Date.now() - t0 > budgetMs) return;
      if (k === n) { perms.push(map.slice()); return; }
      const i = order[k];
      for (const j of sameColor[i]) {
        if (used[j]) continue;
        let ok = true;
        for (let m = 0; m < k && ok; m++) {
          const p = order[m];
          if (neigh[i].has(p) !== neigh[j].has(map[p])) ok = false;
        }
        if (!ok) continue;
        map[i] = j;
        used[j] = true;
        walk(k + 1);
        used[j] = false;
        map[i] = -1;
      }
    }(0));
    return perms.length ? perms : [Array.from({ length: n }, (_, i) => i)];
  }

  const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
  /** Aynı sıradaki atomların RMSD'si (motorun üst sınırı ile aynı tanım). */
  function rmsdInOrder(A, B) {
    if (!A.length || A.length !== B.length) throw new Error('Atom sayıları eşleşmiyor.');
    let s = 0;
    for (let i = 0; i < A.length; i++) s += dist2(A[i], B[i]);
    return Math.sqrt(s / A.length);
  }
  /** Her atomu kendi elementinden en uygun eşle eşler (Macar yöntemi; en iyi atama). */
  function rmsdBest(A, B, elements) {
    if (A.length !== B.length) throw new Error('Atom sayıları eşleşmiyor.');
    const els = elements || A.map((a, i) => a.el || a.type || `${i}`);
    const groups = new Map();
    els.forEach((e, i) => { if (!groups.has(e)) groups.set(e, []); groups.get(e).push(i); });
    let total = 0;
    for (const idx of groups.values()) {
      const m = idx.length;
      const cost = idx.map((i) => idx.map((j) => dist2(A[i], B[j])));
      total += hungarian(cost).reduce((s, j, i) => s + cost[i][j], 0);
      if (m === 0) continue;
    }
    return Math.sqrt(total / A.length);
  }
  /** Kare maliyet matrisinde en küçük toplamlı atama (Macar yöntemi, O(n³)). */
  function hungarian(cost) {
    const n = cost.length;
    if (!n) return [];
    const INF = Infinity;
    const u = new Array(n + 1).fill(0);
    const v = new Array(n + 1).fill(0);
    const p = new Array(n + 1).fill(0);
    const way = new Array(n + 1).fill(0);
    for (let i = 1; i <= n; i++) {
      p[0] = i;
      let j0 = 0;
      const minv = new Array(n + 1).fill(INF);
      const usedCol = new Array(n + 1).fill(false);
      do {
        usedCol[j0] = true;
        const i0 = p[j0];
        let delta = INF;
        let j1 = 0;
        for (let j = 1; j <= n; j++) {
          if (usedCol[j]) continue;
          const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
          if (minv[j] < delta) { delta = minv[j]; j1 = j; }
        }
        for (let j = 0; j <= n; j++) {
          if (usedCol[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
        }
        j0 = j1;
      } while (p[j0] !== 0);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
    }
    const res = new Array(n).fill(0);
    for (let j = 1; j <= n; j++) res[p[j] - 1] = j - 1;
    return res;
  }

  /**
   * RMSD. match: 'order' (atom sırası aynı), 'element' (aynı elementten en iyi eşleme),
   * 'graph' (yalnız çizge özeşlemeleri: kimyasal olarak doğru simetri düzeltmesi).
   */
  function rmsd(A, B, { match = 'graph', elements = null, bonds = null, cap = 2000 } = {}) {
    if (match === 'order' || (match === 'graph' && !bonds)) return match === 'order' ? rmsdInOrder(A, B) : rmsdBest(A, B, elements);
    if (match === 'element') return rmsdBest(A, B, elements);
    const perms = automorphisms(elements || A.map(() => 'C'), bonds, { cap });
    let best = Infinity;
    for (const perm of perms) {
      let s = 0;
      for (let i = 0; i < A.length; i++) s += dist2(A[i], B[perm[i]]);
      const v = Math.sqrt(s / A.length);
      if (v < best) best = v;
    }
    return best;
  }

  /* ---------------- kümeleme ve tablo ---------------- */
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  /**
   * Önder kümeleme: pozlar enerjiye göre sıralanır, her poz RMSD'si `cut` altındaki ilk kümeye girer,
   * yoksa yeni küme açar. Küme temsilcisi en iyi skorlu pozdur.
   */
  function cluster(poses, { cut = 2, match = 'graph', elements = null, bonds = null } = {}) {
    const items = poses.map((p, i) => ({
      i,
      energy: p.energy == null ? Infinity : p.energy,
      atoms: p.atoms || poseHeavy(p.pdbqt || ''),
    }));
    const sorted = [...items].sort((a, b) => a.energy - b.energy);
    const clusters = [];
    for (const it of sorted) {
      let found = null;
      for (const c of clusters) {
        let d;
        try { d = rmsd(it.atoms, c.rep.atoms, { match, elements, bonds }); } catch { d = Infinity; }
        if (d < cut) { found = c; it.rmsdToRep = +d.toFixed(2); break; }
      }
      if (found) found.members.push(it.i);
      else clusters.push({ label: LETTERS[clusters.length % 26], rep: it, members: [it.i] });
    }
    const of = new Map();
    clusters.forEach((c) => c.members.forEach((i) => of.set(i, c.label)));
    return {
      clusters: clusters.map((c) => ({ label: c.label, best: c.rep.i, energy: c.rep.energy, size: c.members.length, members: c.members })),
      labelOf: (i) => of.get(i) || '-',
    };
  }

  /** Ligand verimi: skor / ağır atom sayısı (kcal/mol başına ağır atom). Tahmindir. */
  const efficiency = (energy, heavy) => (energy == null || !heavy ? null : +(energy / heavy).toFixed(3));

  /**
   * Tablo satırları: poz, skor (tahmin), RMSD alt/üst sınırı, küme, ligand verimi, terimler,
   * kutu kenarına uzaklık ve uyarılar.
   */
  /**
   * Burulma cezası = bildirilen skor − (moleküller arası + molekül içi).
   * Motor bunu ayrı bir REMARK olarak yazmayabilir; o durumda skordan çıkarılır.
   */
  function torsionalTerm(p) {
    if (p.interIntra == null) return null;
    const base = p.confIndependent != null ? p.confIndependent : p.energy;
    if (base == null) return null;
    return +(base - p.interIntra).toFixed(3);
  }

  function summarize(poses, { heavy = 0, box = null, cut = 2, elements = null, bonds = null, match = 'graph', conformer = null } = {}) {
    const cl = cluster(poses, { cut, match, elements, bonds });
    return poses.map((p, i) => {
      const atoms = p.atoms || poseHeavy(p.pdbqt || '');
      const warn = [];
      let edge = null;
      if (box && atoms.length) {
        const half = { x: box.sx / 2, y: box.sy / 2, z: box.sz / 2 };
        edge = Math.min(...atoms.flatMap((a) => [
          half.x - Math.abs(a.x - box.cx), half.y - Math.abs(a.y - box.cy), half.z - Math.abs(a.z - box.cz),
        ]));
        edge = +edge.toFixed(2);
        if (edge < 0) warn.push('poz kutunun dışına taşıyor');
        else if (edge < 1) warn.push('poz kutu kenarına 1 Å’dan yakın: kutuyu büyütüp yineleyin');
      }
      return {
        pose: p.index != null ? p.index : i + 1,
        score: p.energy,
        rmsdLb: p.rmsdLb,
        rmsdUb: p.rmsdUb,
        cluster: cl.labelOf(i),
        efficiency: efficiency(p.energy, heavy || atoms.length),
        inter: p.inter,
        intra: p.intra,
        torsional: torsionalTerm(p),
        unbound: p.unbound,
        edge,
        conformer,
        warnings: warn,
      };
    });
  }

  const CSV_COLS = [
    ['pose', 'Poz'], ['score', 'Skor (kcal/mol, tahmin)'], ['rmsdLb', 'RMSD alt sınır (Å)'],
    ['rmsdUb', 'RMSD üst sınır (Å)'], ['cluster', 'Küme'], ['efficiency', 'Ligand verimi'],
    ['inter', 'Moleküller arası'], ['intra', 'Molekül içi'], ['torsional', 'Burulma cezası'],
    ['edge', 'Kutu kenarına uzaklık (Å)'], ['conformer', 'Konformer'],
  ];
  /** CSV: ondalık ayırıcı nokta, alan ayırıcı virgül; başlıkta skorun tahmin olduğu yazar. */
  function toCsv(rows, { columns = CSV_COLS } = {}) {
    const esc = (v) => {
      if (v == null) return '';
      const s = Array.isArray(v) ? v.join('; ') : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const head = columns.map(([, t]) => esc(t)).join(',');
    const body = rows.map((r) => columns.map(([k]) => esc(r[k])).join(','));
    return [head, ...body].join('\n') + '\n';
  }

  M3D.DockResults = {
    poseAtoms, poseHeavy, poseToMolblock, torsionalTerm, automorphisms, rmsd, rmsdInOrder, rmsdBest,
    hungarian, cluster, efficiency, summarize, toCsv, CSV_COLS,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.DockResults;
})(typeof window !== 'undefined' ? window : globalThis);
