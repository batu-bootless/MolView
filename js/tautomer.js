/*
 * Tautomer sayımı ve sıralaması (saf hesap, DOM yok).
 *
 *   enumerate(g, {max, depth})  → [{ atoms, bonds, moves, key }]  (ilk öğe girdi yapısıdır)
 *   score(t)                    → { total, terms } — kural tabanlı bağıl kararlılık (kcal/mol düzeyi)
 *   rank(list)                  → paya göre sıralı [{ …, score, rel, weight, label }]
 *   rankByEnergy(list, E, T)    → kuantum kimyası enerjileriyle (Hartree) yeniden sıralama
 *   dominant(list)              → en yüksek paylı tautomer
 *   key(t)                      → bakışımı da hesaba katan karşılaştırma anahtarı
 *   toMolblock(t, name)         → V2000 mol dosyası
 *
 * Sayım, eşlenik yol üstünde 1,3 ve 1,5 proton göçlerini uygular: D–X=A → D=X–A(H) ve
 * D–X=Y–Z=A → D=X–Y=Z–A(H). Halkalar Kekulé biçiminde (tek/çift almaşık) verilmelidir;
 * 1,5 bağ düzeni taşıyan aromatik bağlarda göç denenmez.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const R_KCAL = 0.0019872041;
  const HARTREE_KCAL = 627.509474;
  const HET = new Set(['N', 'O', 'S', 'Se']);

  const clone = (t) => ({
    atoms: t.atoms.map((a) => ({ ...a })),
    bonds: t.bonds.map((b) => ({ ...b })),
    moves: (t.moves || []).slice(),
  });

  const adjacency = (t) => {
    const adj = t.atoms.map(() => []);
    t.bonds.forEach((b, k) => { adj[b.a].push({ j: b.b, k }); adj[b.b].push({ j: b.a, k }); });
    return adj;
  };
  const orderOf = (t, adj, i, j) => { const e = adj[i].find((x) => x.j === j); return e ? t.bonds[e.k].order : 0; };
  const bondIndex = (adj, i, j) => { const e = adj[i].find((x) => x.j === j); return e ? e.k : -1; };

  /** Bir atomun hidrojen sayısı (örtük + açık). */
  const hOf = (t, adj, i) => (t.atoms[i].h || 0) + adj[i].filter((e) => t.atoms[e.j].el === 'H').length;

  /**
   * Verici: hidrojenli hetero atom ya da (keto–enol için) hidrojenli karbon.
   * Alıcı: eşlenik yolun ucundaki çift bağlı atom. Karbon ucu olan göçler mv.carbon ile işaretlenir;
   * carbon=false verilirse bu göçler elenir, yalnız hetero atomlar arası proton değişimi kalır.
   */
  function moves(t, { carbon = true } = {}) {
    const adj = adjacency(t);
    const out = [];
    const n = t.atoms.length;
    const mark = (o) => { o.carbon = t.atoms[o.path[0]].el === 'C' || t.atoms[o.path[o.path.length - 1]].el === 'C'; return o; };
    for (let d = 0; d < n; d++) {
      const donorHet = HET.has(t.atoms[d].el);
      const donorC = carbon && t.atoms[d].el === 'C';
      if (!donorHet && !donorC) continue;
      if (hOf(t, adj, d) < 1) continue;
      // 1,3: d–x=a
      for (const e1 of adj[d]) {
        const x = e1.j;
        if (t.atoms[x].el === 'H' || t.bonds[e1.k].order !== 1) continue;
        for (const e2 of adj[x]) {
          const a = e2.j;
          if (a === d || t.bonds[e2.k].order !== 2) continue;
          if (!HET.has(t.atoms[a].el) && t.atoms[a].el !== 'C') continue;
          if (donorC && !HET.has(t.atoms[a].el)) continue;        // karbondan karbona göç sayılmaz
          out.push(mark({ path: [d, x, a], bonds: [e1.k, e2.k], kind: '1,3' }));
        }
      }
      // 1,5: d–x=y–z=a
      for (const e1 of adj[d]) {
        const x = e1.j;
        if (t.atoms[x].el === 'H' || t.bonds[e1.k].order !== 1) continue;
        for (const e2 of adj[x]) {
          const y = e2.j;
          if (y === d || t.bonds[e2.k].order !== 2) continue;
          for (const e3 of adj[y]) {
            const z = e3.j;
            if (z === x || t.bonds[e3.k].order !== 1 || t.atoms[z].el === 'H') continue;
            for (const e4 of adj[z]) {
              const a = e4.j;
              if (a === y || a === d || t.bonds[e4.k].order !== 2) continue;
              if (!HET.has(t.atoms[a].el) && t.atoms[a].el !== 'C') continue;
              if (donorC && !HET.has(t.atoms[a].el)) continue;
              out.push(mark({ path: [d, x, y, z, a], bonds: [e1.k, e2.k, e3.k, e4.k], kind: '1,5' }));
            }
          }
        }
      }
    }
    return carbon ? out : out.filter((m) => !m.carbon);     // yalnız hetero atomlar arası göç
  }

  /** Bir göçü uygula: proton vericiden alıcıya, bağ düzenleri boyunca yer değiştirir. */
  function apply(t, mv) {
    const out = clone(t);
    const adj = adjacency(out);
    const d = mv.path[0];
    const a = mv.path[mv.path.length - 1];
    const explicit = adj[d].find((e) => out.atoms[e.j].el === 'H');
    if (out.atoms[d].h > 0) {
      out.atoms[d].h--;                                   // örtük hidrojen: sayaçlar değişir
      out.atoms[a].h = (out.atoms[a].h || 0) + 1;
    } else if (explicit) {
      out.bonds[explicit.k] = { ...out.bonds[explicit.k], a, b: explicit.j };  // açık hidrojen: bağ taşınır
      place(out, explicit.j, a);                          // ve yeni komşusunun yanına konur
    } else return null;
    mv.bonds.forEach((k) => { out.bonds[k] = { ...out.bonds[k], order: out.bonds[k].order === 1 ? 2 : 1 }; });
    out.moves.push({ from: d, to: a, kind: mv.kind });
    return out;
  }

  /** Taşınan hidrojeni alıcı atomun komşularından uzağa, 1 Å öteye yerleştirir. */
  function place(t, hIdx, host) {
    const a = t.atoms[host];
    const hs = t.atoms[hIdx];
    if (![a.x, a.y, a.z, hs.x, hs.y, hs.z].every((v) => Number.isFinite(v))) return;
    const adj = adjacency(t);
    let vx = 0; let vy = 0; let vz = 0; let n = 0;
    for (const e of adj[host]) {
      if (e.j === hIdx) continue;
      const b = t.atoms[e.j];
      const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1;
      vx += (b.x - a.x) / d; vy += (b.y - a.y) / d; vz += (b.z - a.z) / d; n++;
    }
    let len = Math.hypot(vx, vy, vz);
    if (!n || len < 1e-6) { vx = 0; vy = 0; vz = 1; len = 1; }        // komşusuz ya da bakışımlı: eksen yönü
    const k = -1.0 / len;                                            // komşuların tersine 1 Å
    hs.x = a.x + vx * k; hs.y = a.y + vy * k; hs.z = a.z + vz * k;
  }

  /** Morgan benzeri değişmezlerle bakışıma duyarsız anahtar. */
  function key(t) {
    const adj = adjacency(t);
    const n = t.atoms.length;
    let inv = t.atoms.map((a, i) => `${a.el}|${a.charge || 0}|${hOf(t, adj, i)}|${adj[i].reduce((s, e) => s + t.bonds[e.k].order, 0)}`);
    for (let r = 0; r < 4; r++) {
      const next = inv.map((v, i) => `${v}(${adj[i].map((e) => `${t.bonds[e.k].order}:${inv[e.j]}`).sort().join(',')})`);
      const map = new Map();
      [...new Set(next)].sort().forEach((v, idx) => map.set(v, String(idx)));
      inv = next.map((v) => map.get(v));
      if (new Set(inv).size === n) break;
    }
    const atomKey = t.atoms.map((a, i) => `${a.el}${a.charge || 0}h${hOf(t, adj, i)}#${inv[i]}`).sort().join(';');
    const bondKey = t.bonds.filter((b) => t.atoms[b.a].el !== 'H' && t.atoms[b.b].el !== 'H')
      .map((b) => [inv[b.a], inv[b.b]].sort().join('-') + '=' + b.order).sort().join(';');
    return `${atomKey}|${bondKey}`;
  }

  /** Bütün tautomerleri sayar (genişlik öncelikli, yinelenenler atılır). */
  function enumerate(g, { max = 64, depth = 4, carbon = true } = {}) {
    const start = { atoms: g.atoms.map((a) => ({ ...a })), bonds: g.bonds.map((b) => ({ ...b })), moves: [] };
    const seen = new Map([[key(start), start]]);
    const out = [start];
    let front = [start];
    for (let d = 0; d < depth && out.length < max; d++) {
      const next = [];
      for (const t of front) {
        for (const mv of moves(t, { carbon })) {
          const nt = apply(t, mv);
          if (!nt) continue;
          const k = key(nt);
          if (seen.has(k)) continue;
          nt.key = k;
          seen.set(k, nt);
          out.push(nt);
          next.push(nt);
          if (out.length >= max) break;
        }
        if (out.length >= max) break;
      }
      front = next;
      if (!front.length) break;
    }
    start.key = key(start);
    return out;
  }

  /* ---------------- Kural tabanlı kararlılık ---------------- */

  // Katkılar kcal/mol düzeyindedir; eksi değer kararlı demektir.
  const TERMS = {
    aromatik: -11.0,          // aromatik halka başına
    karbonil: -9.5,           // C=O
    tiyokarbonil: -3.0,       // C=S
    amit: -5.0,               // N–C=O düzeni (imidik aside göre)
    'imin C=N': -1.0,
    'enol C=C': 0.0,
    'iç hidrojen bağı': -2.5,
    'yük ayrımı': 14.0,
    'bitişik aynı yük': 6.0,
    'eşlenik kesilmesi': 12.0, // eşlenik zinciri kesen doymuş karbon
    'eşlenik enol': -4.0,      // C=C ile C=O'nun eşlenmesi
  };

  function score(t) {
    const adj = adjacency(t);
    const terms = {};
    const bump = (k, v = 1) => { terms[k] = (terms[k] || 0) + TERMS[k] * v; };
    // aromatik halkalar (Kekulé: 6 üyeli, almaşık bağlı, ya da 5 üyeli heteroaromatik)
    for (const r of ringsOf(t, adj)) {
      if (r.length !== 5 && r.length !== 6) continue;
      let dbl = 0; let het = 0; let sp3 = 0;
      for (let i = 0; i < r.length; i++) {
        const a = r[i]; const b = r[(i + 1) % r.length];
        if (orderOf(t, adj, a, b) === 2) dbl++;
        if (HET.has(t.atoms[a].el)) het++;
        const sum = adj[a].reduce((s, e) => s + t.bonds[e.k].order, 0);
        if (t.atoms[a].el === 'C' && sum <= r.length - 2 && !adj[a].some((e) => t.bonds[e.k].order === 2)) sp3++;
      }
      if (r.length === 6 && dbl === 3) bump('aromatik');
      else if (r.length === 5 && dbl === 2 && het >= 1 && sp3 === 0) bump('aromatik');
    }
    for (const b of t.bonds) {
      if (b.order !== 2) continue;
      const [p, q] = [t.atoms[b.a], t.atoms[b.b]];
      const pair = `${p.el}${q.el}`;
      if (pair === 'CO' || pair === 'OC') {
        const c = p.el === 'C' ? b.a : b.b;
        const amide = adj[c].some((e) => t.atoms[e.j].el === 'N' && t.bonds[e.k].order === 1);
        bump('karbonil');
        if (amide) bump('amit');
      } else if (pair === 'CS' || pair === 'SC') bump('tiyokarbonil');
      else if (pair === 'CN' || pair === 'NC') bump('imin C=N');
      else if (pair === 'CC') bump('enol C=C');
    }
    // iç hidrojen bağı: hidrojenli hetero atom ile alıcı hetero atom arası üç/dört bağ
    for (let i = 0; i < t.atoms.length; i++) {
      if (!HET.has(t.atoms[i].el) || hOf(t, adj, i) < 1) continue;
      for (let j = 0; j < t.atoms.length; j++) {
        if (i === j || !HET.has(t.atoms[j].el) || hOf(t, adj, j) > 0) continue;
        const d = graphDistance(t, adj, i, j);
        if ((d === 3 || d === 4) && adj[j].some((e) => t.bonds[e.k].order === 2)) { bump('iç hidrojen bağı'); break; }
      }
    }
    // eşlenik zincirini kesen doymuş karbon (karbon tautomerlerinin bedeli)
    for (let i = 0; i < t.atoms.length; i++) {
      const a = t.atoms[i];
      if (a.el !== 'C' || hOf(t, adj, i) < 1) continue;
      if (adj[i].some((e) => t.bonds[e.k].order === 2)) continue;
      const unsat = adj[i].filter((e) => t.atoms[e.j].el !== 'H' && adj[e.j].some((f) => t.bonds[f.k].order === 2)).length;
      if (unsat >= 2) bump('eşlenik kesilmesi');
    }
    // C=C ile C=O arasında tek bağ: eşlenik enol
    for (const b of t.bonds) {
      if (b.order !== 2 || t.atoms[b.a].el !== 'C' || t.atoms[b.b].el !== 'C') continue;
      for (const end of [b.a, b.b]) {
        const conj = adj[end].some((e) => t.bonds[e.k].order === 1 && t.atoms[e.j].el === 'C'
          && adj[e.j].some((f) => t.bonds[f.k].order === 2 && t.atoms[t.bonds[f.k].a === e.j ? t.bonds[f.k].b : t.bonds[f.k].a].el === 'O'));
        if (conj) { bump('eşlenik enol'); break; }
      }
    }
    const pos = t.atoms.filter((a) => (a.charge || 0) > 0).length;
    const neg = t.atoms.filter((a) => (a.charge || 0) < 0).length;
    if (pos && neg) bump('yük ayrımı', Math.min(pos, neg));
    const total = Object.values(terms).reduce((s, v) => s + v, 0);
    return { total: Math.round(total * 100) / 100, terms };
  }

  function graphDistance(t, adj, i, j) {
    const seen = new Set([i]);
    let front = [i];
    let d = 0;
    while (front.length && d < 8) {
      const next = [];
      d++;
      for (const u of front) for (const e of adj[u]) {
        if (t.atoms[e.j].el === 'H' || seen.has(e.j)) continue;
        if (e.j === j) return d;
        seen.add(e.j);
        next.push(e.j);
      }
      front = next;
    }
    return Infinity;
  }

  /** Halka bulma: bağ kaldırıp en kısa yol (pka.js ile aynı yaklaşım). */
  function ringsOf(t, adj) {
    const found = new Map();
    t.bonds.forEach((b, k) => {
      if (t.atoms[b.a].el === 'H' || t.atoms[b.b].el === 'H') return;
      const prev = new Map([[b.a, -1]]);
      const q = [b.a];
      let hit = false;
      while (q.length && !hit) {
        const u = q.shift();
        for (const e of adj[u]) {
          if (e.k === k || t.atoms[e.j].el === 'H' || prev.has(e.j)) continue;
          prev.set(e.j, u);
          if (e.j === b.b) { hit = true; break; }
          q.push(e.j);
        }
      }
      if (!hit) return;
      const path = [b.b];
      let x = b.b;
      while (x !== b.a) { x = prev.get(x); path.push(x); }
      if (path.length < 3 || path.length > 8) return;
      const kk = [...path].sort((p, r) => p - r).join(',');
      if (!found.has(kk)) found.set(kk, path);
    });
    return [...found.values()];
  }

  /** Kural tabanlı sıralama: Boltzmann paylarıyla. */
  function rank(list, { T = 298.15 } = {}) {
    const withScore = list.map((t) => ({ ...t, score: score(t) }));
    const min = Math.min(...withScore.map((x) => x.score.total));
    const w = withScore.map((x) => Math.exp(-(x.score.total - min) / (R_KCAL * T)));
    const sum = w.reduce((s, v) => s + v, 0) || 1;
    return withScore
      .map((x, i) => ({ ...x, rel: Math.round((x.score.total - min) * 100) / 100, weight: w[i] / sum }))
      .sort((p, q) => q.weight - p.weight);
  }

  /** Kuantum kimyası enerjileriyle sıralama (Hartree girdisi, kcal/mol bağıl çıktı). */
  function rankByEnergy(list, energies, { T = 298.15 } = {}) {
    const e = list.map((_, i) => (Number.isFinite(energies[i]) ? energies[i] : null));
    const ok = e.filter((v) => v != null);
    if (!ok.length) return rank(list, { T });
    const min = Math.min(...ok);
    const rel = e.map((v) => (v == null ? null : (v - min) * HARTREE_KCAL));
    const w = rel.map((v) => (v == null ? 0 : Math.exp(-v / (R_KCAL * T))));
    const sum = w.reduce((s, v) => s + v, 0) || 1;
    return list
      .map((t, i) => ({ ...t, score: score(t), rel: rel[i] == null ? null : Math.round(rel[i] * 100) / 100, weight: w[i] / sum, source: 'kuantum' }))
      .sort((p, q) => q.weight - p.weight);
  }

  const dominant = (list) => rank(list)[0] || null;

  /** V2000 mol dosyası (örtük hidrojenler yazılmaz). */
  function toMolblock(t, name = 'tautomer') {
    const pad = (v, w) => String(v).padStart(w);
    const num = (v) => v.toFixed(4).padStart(10);
    const lines = [name, '  MolView', '', `${pad(t.atoms.length, 3)}${pad(t.bonds.length, 3)}  0  0  0  0  0  0  0  0999 V2000`];
    for (const a of t.atoms) lines.push(`${num(a.x || 0)}${num(a.y || 0)}${num(a.z || 0)} ${(a.el + '  ').slice(0, 3)} 0  0  0  0  0  0  0  0  0  0  0  0`);
    for (const b of t.bonds) lines.push(`${pad(b.a + 1, 3)}${pad(b.b + 1, 3)}${pad(Math.round(b.order), 3)}  0  0  0  0`);
    const chg = t.atoms.map((a, i) => [i + 1, a.charge || 0]).filter(([, c]) => c);
    for (let i = 0; i < chg.length; i += 8) {
      const part = chg.slice(i, i + 8);
      lines.push(`M  CHG${pad(part.length, 3)}${part.map(([k, c]) => `${pad(k, 4)}${pad(c, 4)}`).join('')}`);
    }
    lines.push('M  END');
    return lines.join('\n');
  }

  const api = { enumerate, moves, apply, place, key, score, rank, rankByEnergy, dominant, toMolblock, ringsOf, graphDistance, TERMS };
  M3D.Tautomer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
