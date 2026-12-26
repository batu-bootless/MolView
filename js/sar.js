/*
 * SAR araçları: eşleşmiş molekül çiftleri, R-grup ayrıştırma, aktivite uçurumları, iskelet gruplama.
 *
 * Saf hesap (DOM yok, kimya kitaplığı yok): girdi molekül çizgesidir (molblock'tan okunur), çıktı
 * yine çizge/parça listesidir. Parçaların kanonik yazımı (SMILES) çağıran tarafta yapılır — iş
 * parçacığındaki kimya motoru parça molblock'unu kanonik SMILES'a çevirir, bu modül eşleştirmeyi,
 * gruplamayı ve istatistiği yapar.
 *
 *   parse(molblock)                  → { atoms:[{el,charge}], bonds:[{a,b,order}] }
 *   ringBonds(g)                     → Set(bağ sırası)  (halkada olmayan bağ = köprü)
 *   cuts(g, {maxR})                  → [{ bond, core:[sıra], r:[sıra], attachCore, attachR }]
 *   block(g, idx, attach, title)     → parça molblock'u (bağlanma yerinde yıldız atomu)
 *   murcko(g)                        → iskelet atom sıraları (halkalar + bağlayıcılar)
 *   pairs(items, {maxPairs})         → eşleşmiş moleküler çiftler [{ i, j, core, rA, rB, delta }]
 *   transforms(pairs, {minCount})    → dönüşüm özeti [{ from, to, n, mean, sd, min, max }]
 *   cliffs(pairs, {minDelta})        → aktivite uçurumları (benzer yapı, uzak değer)
 *   groups(items, key)               → iskelet/çekirdek grupları [{ key, rows, mean, n }]
 *   rgroupTable(items, core)         → bir çekirdeğin R-grup tablosu
 *
 * Kaynak: J. Hussain, C. Rea, "Computationally efficient algorithm to identify matched molecular
 * pairs (MMPs) in large data sets", J. Chem. Inf. Model. 50, 339 (2010), doi:10.1021/ci900450m.
 * Murcko iskeleti: G. W. Bemis, M. A. Murcko, J. Med. Chem. 39, 2887 (1996), doi:10.1021/jm9602928.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const CHG = { 1: 3, 2: 2, 3: 1, 5: -1, 6: -2, 7: -3 };

  /** V2000 molblock → çizge. Koordinat gerekmez; yük M CHG satırlarından da okunur. */
  function parse(text) {
    const lines = String(text || '').split(/\r?\n/);
    const ci = lines.findIndex((l) => /V2000\s*$/.test(l));
    if (ci < 0) return null;
    const na = parseInt(lines[ci].slice(0, 3), 10);
    const nb = parseInt(lines[ci].slice(3, 6), 10);
    if (!(na > 0)) return null;
    const atoms = [];
    const bonds = [];
    for (let i = 0; i < na; i += 1) {
      const l = lines[ci + 1 + i] || '';
      atoms.push({
        el: (l.slice(31, 34) || '').trim() || 'C',
        x: parseFloat(l.slice(0, 10)) || 0, y: parseFloat(l.slice(10, 20)) || 0, z: parseFloat(l.slice(20, 30)) || 0,
        charge: CHG[parseInt(l.slice(36, 39), 10)] || 0,
      });
    }
    for (let i = 0; i < nb; i += 1) {
      const l = lines[ci + 1 + na + i] || '';
      const a = parseInt(l.slice(0, 3), 10) - 1;
      const b = parseInt(l.slice(3, 6), 10) - 1;
      if (atoms[a] && atoms[b]) bonds.push({ a, b, order: parseInt(l.slice(6, 9), 10) || 1 });
    }
    for (let i = ci + 1 + na + nb; i < lines.length; i += 1) {
      const l = lines[i] || '';
      if (l.startsWith('M  END')) break;
      if (l.startsWith('M  CHG')) {
        const t = l.slice(9).trim().split(/\s+/).map(Number);
        for (let k = 0; k + 1 < t.length; k += 2) if (atoms[t[k] - 1]) atoms[t[k] - 1].charge = t[k + 1];
      }
    }
    return { atoms, bonds };
  }

  const adjacency = (g) => {
    const adj = g.atoms.map(() => []);
    g.bonds.forEach((b, k) => { adj[b.a].push({ to: b.b, bond: k }); adj[b.b].push({ to: b.a, bond: k }); });
    return adj;
  };

  /** Halkada olan bağların sırası: köprü olmayan bağlar (Tarjan). */
  function ringBonds(g) {
    const adj = adjacency(g);
    const disc = new Array(g.atoms.length).fill(-1);
    const low = new Array(g.atoms.length).fill(0);
    const bridge = new Set();
    let t = 0;
    for (let s = 0; s < g.atoms.length; s += 1) {
      if (disc[s] >= 0) continue;
      const stack = [{ v: s, parent: -1, i: 0 }];
      disc[s] = low[s] = t++;
      while (stack.length) {
        const top = stack[stack.length - 1];
        if (top.i < adj[top.v].length) {
          const e = adj[top.v][top.i++];
          if (e.bond === top.parent) continue;
          if (disc[e.to] < 0) {
            disc[e.to] = low[e.to] = t++;
            stack.push({ v: e.to, parent: e.bond, i: 0 });
          } else low[top.v] = Math.min(low[top.v], disc[e.to]);
        } else {
          stack.pop();
          const up = stack[stack.length - 1];
          if (up) {
            low[up.v] = Math.min(low[up.v], low[top.v]);
            if (low[top.v] > disc[up.v]) bridge.add(top.parent);
          }
        }
      }
    }
    const out = new Set();
    g.bonds.forEach((_, k) => { if (!bridge.has(k)) out.add(k); });
    return out;
  }

  /** Bir bağ kesildiğinde ortaya çıkan iki parça (bağlı bileşenler). */
  function split(g, cut) {
    const adj = adjacency(g);
    const side = new Array(g.atoms.length).fill(-1);
    const seeds = [g.bonds[cut].a, g.bonds[cut].b];
    seeds.forEach((s, n) => {
      if (side[s] >= 0) return;
      const q = [s];
      side[s] = n;
      while (q.length) {
        const v = q.pop();
        for (const e of adj[v]) if (e.bond !== cut && side[e.to] < 0) { side[e.to] = n; q.push(e.to); }
      }
    });
    if (side.includes(-1)) return null;              // parçalı girdi
    const a = [];
    const b = [];
    side.forEach((s, i) => (s === 0 ? a : b).push(i));
    return a.length && b.length ? [a, b] : null;
  }

  /**
   * Tek kesimli parçalama: halkada olmayan tek bağlar kesilir. Büyük parça çekirdek, küçüğü R grubu.
   * maxR: R grubundaki en çok ağır atom; minCore: çekirdekte en az ağır atom.
   */
  function cuts(g, { maxR = 16, minCore = 3 } = {}) {
    if (!g || !g.atoms.length) return [];
    const ring = ringBonds(g);
    const out = [];
    g.bonds.forEach((b, k) => {
      if (ring.has(k) || b.order !== 1) return;
      if (g.atoms[b.a].el === 'H' || g.atoms[b.b].el === 'H') return;
      const parts = split(g, k);
      if (!parts) return;
      const [p, q] = parts[0].length >= parts[1].length ? parts : [parts[1], parts[0]];
      if (q.length > maxR || p.length < minCore) return;
      const inP = new Set(p);
      out.push({
        bond: k, core: p, r: q,
        attachCore: inP.has(b.a) ? b.a : b.b,
        attachR: inP.has(b.a) ? b.b : b.a,
      });
    });
    return out;
  }

  const F = (v) => {
    const s = (Math.round(v * 10000) / 10000).toFixed(4);
    return s.padStart(10, ' ');
  };

  /** Atom sıralarından molblock; attach verilirse o atoma bağlı bir yıldız (*) atomu eklenir. */
  function block(g, idx, attach = null, title = 'parça') {
    const list = [...idx].sort((a, b) => a - b);
    const map = new Map(list.map((a, i) => [a, i]));
    const atoms = list.map((a) => g.atoms[a]);
    const bonds = g.bonds.filter((b) => map.has(b.a) && map.has(b.b)).map((b) => ({ a: map.get(b.a), b: map.get(b.b), order: b.order }));
    if (attach != null && map.has(attach)) {
      atoms.push({ el: '*', x: 0, y: 0, z: 0, charge: 0 });
      bonds.push({ a: map.get(attach), b: atoms.length - 1, order: 1 });
    }
    const head = `${title}\n  MolView\n\n${String(atoms.length).padStart(3)}${String(bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000\n`;
    const at = atoms.map((a) => `${F(a.x)}${F(a.y)}${F(a.z)} ${(a.el + '  ').slice(0, 3)} 0  0  0  0  0  0  0  0  0  0  0  0\n`).join('');
    const bo = bonds.map((b) => `${String(b.a + 1).padStart(3)}${String(b.b + 1).padStart(3)}${String(b.order).padStart(3)}  0  0  0  0\n`).join('');
    const chg = atoms.map((a, i) => (a.charge ? `M  CHG  1 ${String(i + 1).padStart(3)} ${String(a.charge).padStart(3)}\n` : '')).join('');
    return `${head}${at}${bo}${chg}M  END\n`;
  }

  /** Murcko iskeleti: halka dışındaki uç zincirler soyulur; halkalar ve bağlayıcılar kalır. */
  function murcko(g) {
    if (!g || !g.atoms.length) return [];
    const ring = ringBonds(g);
    const inRing = new Set();
    g.bonds.forEach((b, k) => { if (ring.has(k)) { inRing.add(b.a); inRing.add(b.b); } });
    if (!inRing.size) return [];
    const keep = new Set(g.atoms.map((_, i) => i));
    let changed = true;
    while (changed) {
      changed = false;
      const deg = new Map([...keep].map((i) => [i, 0]));
      for (const b of g.bonds) if (keep.has(b.a) && keep.has(b.b)) { deg.set(b.a, deg.get(b.a) + 1); deg.set(b.b, deg.get(b.b) + 1); }
      for (const i of [...keep]) {
        if (inRing.has(i) || deg.get(i) > 1) continue;
        keep.delete(i);
        changed = true;
      }
    }
    return [...keep].sort((a, b) => a - b);
  }

  /* ---------- Eşleşmiş çiftler ---------- */
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);

  /**
   * items: [{ i, name, value, frags: [{ core, r, n }] }] — core/r kanonik yazım (çağıran üretir).
   * Aynı çekirdeği paylaşan iki molekül bir çifttir; en büyük ortak çekirdek seçilir.
   */
  function pairs(items, { maxPairs = 20000 } = {}) {
    const byCore = new Map();
    items.forEach((it, idx) => {
      for (const f of it.frags || []) {
        if (!byCore.has(f.core)) byCore.set(f.core, []);
        byCore.get(f.core).push({ idx, r: f.r, n: f.n });
      }
    });
    const best = new Map();                       // "i|j" → en büyük çekirdekli çift
    for (const [core, list] of byCore) {
      if (list.length < 2 || list.length > 400) continue;
      for (let a = 0; a < list.length; a += 1) {
        for (let b = a + 1; b < list.length; b += 1) {
          if (list[a].idx === list[b].idx || list[a].r === list[b].r) continue;
          const [x, y] = list[a].idx < list[b].idx ? [list[a], list[b]] : [list[b], list[a]];
          const key = `${x.idx}|${y.idx}`;
          const size = core.length;
          const old = best.get(key);
          if (old && old.size >= size) continue;
          const A = items[x.idx];
          const B = items[y.idx];
          best.set(key, {
            size, core, i: A.i, j: B.i, nameA: A.name, nameB: B.name, rA: x.r, rB: y.r,
            valueA: A.value, valueB: B.value,
            delta: fin(A.value) && fin(B.value) ? B.value - A.value : null,
          });
        }
      }
      if (best.size > maxPairs) break;
    }
    return [...best.values()].sort((p, q) => (Math.abs(q.delta ?? 0) - Math.abs(p.delta ?? 0)) || q.size - p.size);
  }

  /** Dönüşüm özeti: aynı R→R' değişimini yapan bütün çiftlerin ortalaması. */
  function transforms(list, { minCount = 2 } = {}) {
    const by = new Map();
    for (const p of list) {
      if (p.delta == null) continue;
      const fwd = p.rA <= p.rB;
      const key = fwd ? `${p.rA}»${p.rB}` : `${p.rB}»${p.rA}`;
      const d = fwd ? p.delta : -p.delta;
      if (!by.has(key)) by.set(key, { from: fwd ? p.rA : p.rB, to: fwd ? p.rB : p.rA, vals: [] });
      by.get(key).vals.push(d);
    }
    const out = [];
    for (const t of by.values()) {
      const n = t.vals.length;
      if (n < minCount) continue;
      const mean = t.vals.reduce((s, x) => s + x, 0) / n;
      const sd = n > 1 ? Math.sqrt(t.vals.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1)) : 0;
      out.push({ from: t.from, to: t.to, n, mean, sd, min: Math.min(...t.vals), max: Math.max(...t.vals) });
    }
    return out.sort((a, b) => Math.abs(b.mean) - Math.abs(a.mean) || b.n - a.n);
  }

  /** Aktivite uçurumları: eşleşmiş çiftlerde değer farkı eşiği aşanlar (yapı neredeyse aynı). */
  function cliffs(list, { minDelta = 1 } = {}) {
    return list.filter((p) => p.delta != null && Math.abs(p.delta) >= minDelta)
      .map((p) => ({ ...p, cliff: Math.abs(p.delta) }))
      .sort((a, b) => b.cliff - a.cliff);
  }

  /** Anahtara (iskelet ya da çekirdek) göre gruplar; değer ortalaması ve yayılımıyla. */
  function groups(items, key = 'scaffold') {
    const by = new Map();
    items.forEach((it, idx) => {
      const k = it[key] || '';
      if (!k) return;
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(idx);
    });
    const out = [];
    for (const [k, rows] of by) {
      const vals = rows.map((i) => items[i].value).filter(fin);
      const mean = vals.length ? vals.reduce((s, x) => s + x, 0) / vals.length : null;
      const sd = vals.length > 1 ? Math.sqrt(vals.reduce((s, x) => s + (x - mean) ** 2, 0) / (vals.length - 1)) : 0;
      out.push({ key: k, rows, n: rows.length, values: vals.length, mean, sd, min: vals.length ? Math.min(...vals) : null, max: vals.length ? Math.max(...vals) : null });
    }
    return out.sort((a, b) => b.n - a.n || String(a.key).localeCompare(String(b.key)));
  }

  /** Bir çekirdeğin R-grup tablosu: o çekirdeği taşıyan moleküller ve R grupları. */
  function rgroupTable(items, core) {
    const rows = [];
    items.forEach((it) => {
      const f = (it.frags || []).find((x) => x.core === core);
      if (f) rows.push({ i: it.i, name: it.name, r: f.r, value: it.value });
    });
    return rows.sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity) || String(a.r).localeCompare(String(b.r)));
  }

  const api = { parse, ringBonds, cuts, split, block, murcko, pairs, transforms, cliffs, groups, rgroupTable };
  M3D.SAR = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
