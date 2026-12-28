/*
 * Etkileşim diyagramının sahnesi (saf hesap): tanıma, yüzey ve yerleşimi bir araya getirir.
 *   prepare(atoms, ligandIdx, settings)      → { result, mol: { text, keep }, open, free } ya da null
 *   compose(prep, atoms, mol2d, settings)    → çizilecek sahne (mol2d: Formula2D.parseMolblock çıktısı ya da null)
 *   relayout(scene, { hidden, fixed })       → türler gizlenince ya da etiket taşınınca çizgi ve simgeleri yeniden yerleştirir
 *   settings: { limits, types, waters, labelForm: 'auto'|'short'|'chain', pocket, font, target, xy: Map }
 * Atomlar IxDetect ile aynı biçimdedir; hiçbir işlev atom listesini değiştirmez.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const need = (key, file) => M3D[key] || (typeof require === 'function' ? require(file) : null);
  const X = () => need('IxDetect', './ix-detect.js');
  const SF = () => need('IxSurface', './ix-surface.js');
  const LY = () => need('IxLayout', './ix-layout.js');
  const D = () => need('IxDraw', './ix-draw.js');

  function prepare(atoms, ligandIdx, settings = {}) {
    const result = X().analyze(atoms, ligandIdx, { limits: settings.limits || {}, types: settings.types || {} });
    if (!result) return null;
    const L = result.ligand;
    const e = SF().exposure(atoms, ligandIdx, { skip: new Set(result.groups.filter((g) => g.linked && g.kind === 'ligand').flatMap((g) => g.atoms)) });
    const at = new Map(e.idx.map((v, k) => [v, k]));
    const pick = (list) => L.atoms.map((i) => list[at.get(i)] || 0);
    return { result, mol: LY().molblock(L), open: pick(e.open), free: pick(e.free) };
  }

  /** Etiket metni: zincir harfi yalnız gerekince (aynı ad ve numara iki zincirde) ya da istenince yazılır */
  function labelTexts(groups, form = 'auto') {
    const count = new Map();
    groups.forEach((g) => count.set(g.label, (count.get(g.label) || 0) + 1));
    return Object.fromEntries(groups.map((g) => {
      const chain = String(g.chain || '').trim();
      const add = chain && !/\(/.test(g.label) && (form === 'chain' || (form === 'auto' && count.get(g.label) > 1));
      return [g.key, add ? `${g.label} ${chain}` : g.label];
    }));
  }

  /**
   * P'yi Q'ya en çok benzeyecek biçimde döndürür (gerekirse aynalar); ölçek değişmez. sub verilirse eşleme yalnız o
   * noktalarla yapılır; move: sonuç Q'nun üzerine taşınır (yoksa ağırlık merkezi 0'dadır).
   */
  function orient(P, Q, { sub = null, move = false } = {}) {
    const id = sub || P.map((_, i) => i);
    const n = id.length;
    if (n < 1) return P;
    const mean = (A) => id.reduce((s, i) => [s[0] + A[i][0] / n, s[1] + A[i][1] / n], [0, 0]);
    const p0 = mean(P);
    const q0 = mean(Q);
    const fit = (m) => { let c = 0; let s = 0; for (const i of id) { const x = m * (P[i][0] - p0[0]); const y = P[i][1] - p0[1]; const u = Q[i][0] - q0[0]; const v = Q[i][1] - q0[1]; c += x * u + y * v; s += x * v - y * u; } return { m, r: Math.hypot(c, s), t: Math.atan2(s, c) }; };
    const a = fit(1);
    const b = fit(-1);
    const f = b.r > a.r * 1.0001 ? b : a;
    const c = Math.cos(f.t);
    const s = Math.sin(f.t);
    const o = move ? q0 : [0, 0];
    return P.map((p) => { const x = f.m * (p[0] - p0[0]); const y = p[1] - p0[1]; return [x * c - y * s + o[0], x * s + y * c + o[1]]; });
  }

  function compose(prep, atoms, mol2d, settings = {}) {
    const { result: r, mol } = prep;
    const L = { ...r.ligand };
    const good = mol2d && mol2d.atoms.length === mol.keep.length && mol2d.atoms.every((a, k) => a.el === L.elems[mol.keep[k]]);
    if (good) {
      // Çizim motorunun çift bağ düzeni (halkada tek–çift sırası) alınır; metal bağları bizden kalır
      const inside = new Set(mol.keep);
      L.bonds = [
        ...mol2d.bonds.map((b) => ({ a: mol.keep[b.a], b: mol.keep[b.b], o: b.order === 4 ? 1.5 : b.order })),
        ...L.bonds.filter((b) => !inside.has(b.a) || !inside.has(b.b)).map((b) => ({ ...b, metal: true })),
      ];
    }
    let P = LY().coords(L, good ? mol2d.atoms : null, mol.keep);
    // xy: önceki çizimdeki yerler (atom → [x, y]) korunur; target: atomların 3B görünümdeki yerleri (çizim ona döndürülür)
    const kept = settings.xy ? L.atoms.map((i) => settings.xy.get(i) || null) : [];
    const known = kept.map((p, i) => (p ? i : -1)).filter((i) => i >= 0);
    if (known.length) {
      if (known.length < P.length) P = orient(P, kept, { sub: known, move: true });
      for (const i of known) P[i] = kept[i];
    } else if (settings.target) P = orient(P, settings.target);
    const wet = settings.waters !== false;
    const groups = r.groups.filter((g) => wet || g.kind !== 'water');
    const keys = new Set(groups.map((g) => g.key));
    const contacts = r.contacts.filter((c) => keys.has(c.group));
    const pos = new Map(atoms.map((a) => [a.index, a]));
    const near = new Map(groups.map((g) => {
      const ids = contacts.filter((c) => c.group === g.key).flatMap((c) => c.ra || []);
      const list = (ids.length ? ids : g.atoms).map((i) => pos.get(i)).filter(Boolean);
      let best = null;
      if (!ids.length) list.forEach((a) => L.xyz.forEach((q, i) => { const d = Math.hypot(a.x - q[0], a.y - q[1], a.z - q[2]); if (!best || d < best.d) best = { d, i, p: [a.x, a.y, a.z] }; }));
      return [g.key, { i: best?.i, p: best ? best.p : ['x', 'y', 'z'].map((k) => list.reduce((s, a) => s + a[k], 0) / (list.length || 1)) }];
    }));
    const scene = {
      ligand: L, P, named: D().namedAtoms(L), contacts, groupCount: groups.length,
      groups: groups.map((g) => ({ ...g, near: near.get(g.key).i, at: near.get(g.key).p })),
      labels: labelTexts(groups, settings.labelForm), font: settings.font || 1,
      open: prep.open, free: prep.free,
      halo: r.groups.length ? prep.open.map(SF().haloRadius) : prep.open.map(() => 0), // tek başına molekülde açıklık anlamsızdır
      pocket: settings.pocket === false ? [] : SF().pocketPaths(P, prep.open, prep.free),
    };
    return relayout(scene, { fixed: settings.fixed, hidden: settings.hidden });
  }

  /** Gizli türlerin çizgisi düşer; keep: etiketler oldukları yerde kalır */
  function relayout(scene, { hidden = null, fixed = null, keep = false } = {}) {
    const f = { labels: { ...(fixed?.labels || {}) }, symbols: fixed?.symbols || {} };
    if (keep) for (const l of scene.place.labels) f.labels[l.key] = f.labels[l.key] || [l.x, l.y];
    const off = hidden || new Set();
    const visible = scene.contacts.filter((c) => !off.has(c.type) && !(c.part === 'bb' && off.has('bb')) && !(c.part === 'sc' && off.has('sc')));
    scene.place = LY().place({
      ligand: scene.ligand, P: scene.P, groups: scene.groups, contacts: visible, xyzOf: (g) => g.at, labels: scene.labels,
      font: scene.font, fixed: f, named: scene.named, order: Object.keys(D().STYLE),
    });
    scene.rows = D().legendRows(scene, Object.keys(D().STYLE));
    return scene;
  }

  /** Temas listesi (CSV ve tablo) */
  function table(scene, tr = (s) => s) {
    const by = new Map(scene.groups.map((g) => [g.key, g]));
    const L = scene.ligand;
    const names = (list) => list.map((i) => L.names[i] || `${L.elems[i]}${i + 1}`).join('·');
    return scene.contacts.map((c) => {
      const g = by.get(c.group);
      const a = c.anchor;
      return {
        type: tr(D().STYLE[c.type].name), group: scene.labels[g.key] || g.label, chain: g.chain || '',
        ligand: a.kind === 'ring' ? names(L.rings[a.i]) : a.kind === 'amide' ? names(L.amides[a.i]) : names([a.i]),
        d: c.d, angle: Number.isFinite(c.angle) ? c.angle : null, part: c.part, n: c.n || 1,
      };
    });
  }

  M3D.IxScene = { prepare, compose, relayout, orient, labelTexts, table };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.IxScene;
})(typeof window !== 'undefined' ? window : globalThis);
