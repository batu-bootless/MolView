/*
 * Etkileşim diyagramının 2B yerleşimi (saf hesap, DOM yok; Node testleri de kullanır).
 * Uzunluk birimi ligandın bağ boyudur (1 = bir bağ), y ekrandaki gibi aşağı artar.
 *
 *   molblock(ligand)                 çizim motoruna verilecek mol metni ({ text, keep })
 *   coords(ligand, atoms2D, keep)    ligand atomlarının 2B konumları (motor yoksa 3B izdüşüm)
 *   place(input)                     { labels, lines, symbols, box }
 *
 * Yöntem: etiketler, 3B'deki yönleri gözetilerek ligandın çevresine dizilir; örtüşme, çizgi kesişmesi ve bağların
 * üstünden geçme cezalıdır, konumlar sırayla iyileştirilir. Rastlantı yoktur: aynı girdi hep aynı çizimi verir.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const need = (key, file) => M3D[key] || (typeof require === 'function' ? require(file) : null);
  const X = () => need('IxDetect', './ix-detect.js');

  // Ölçüler (bağ boyu biriminde); ekran çizimi de bunları kullanır
  const SIZE = { font: 0.4, labelH: 0.62, padX: 0.16, char: 0.245, symbol: 0.31, gap: 0.16, atomFont: 0.42 };

  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const mul = (a, k) => [a[0] * k, a[1] * k];
  const len = (a) => Math.hypot(a[0], a[1]);
  const unit = (a) => { const l = len(a); return l > 1e-9 ? [a[0] / l, a[1] / l] : [1, 0]; };
  const mean = (P) => { const n = P.length || 1; let x = 0; let y = 0; for (const p of P) { x += p[0]; y += p[1]; } return [x / n, y / n]; };

  /* ---------- 2B konumlar ---------- */
  /** Metaller çıkarılmış mol metni; keep: metindeki sıra → ligand atomu */
  function molblock(L, Build = need('Build', './builder3d.js')) {
    const keep = L.elems.map((_, i) => i).filter((i) => !X().metalEl(L.elems[i]));
    const at = new Map(keep.map((i, k) => [i, k]));
    const m = {
      title: 'Ligand',
      atoms: keep.map((i) => ({ el: L.elems[i], x: L.xyz[i][0], y: L.xyz[i][1], z: L.xyz[i][2], charge: L.charges[i] || 0 })),
      bonds: L.bonds.filter((b) => at.has(b.a) && at.has(b.b)).map((b) => ({ a: at.get(b.a), b: at.get(b.b), o: b.o === 1.5 ? 4 : b.o })),
    };
    return { text: keep.length ? Build.toMolblock(m) : '', keep };
  }

  /** 3B konumların en geniş yüzeyine izdüşümü */
  function project(xyz) {
    const n = xyz.length || 1;
    const c = [0, 1, 2].map((k) => xyz.reduce((s, p) => s + p[k], 0) / n);
    const Q = xyz.map((p) => [p[0] - c[0], p[1] - c[1], p[2] - c[2]]);
    const M = [0, 1, 2].map((a) => [0, 1, 2].map((b) => Q.reduce((s, p) => s + p[a] * p[b], 0)));
    const power = (skip) => {
      let v = [0.71, 0.53, 0.46];
      for (let k = 0; k < 200; k++) {
        let w = M.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
        if (skip) { const d = w[0] * skip[0] + w[1] * skip[1] + w[2] * skip[2]; w = w.map((x, i) => x - d * skip[i]); }
        const l = Math.hypot(...w);
        if (l < 1e-9) { const t = skip && Math.abs(skip[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]; if (!skip) return t; const d = t[0] * skip[0] + t[1] * skip[1]; const u = t.map((x, i) => x - d * skip[i]); const q = Math.hypot(...u); return u.map((x) => x / q); }
        v = w.map((x) => x / l);
      }
      return v;
    };
    const u = power(null);
    const v = power(u);
    return Q.map((p) => [p[0] * u[0] + p[1] * u[1] + p[2] * u[2], p[0] * v[0] + p[1] * v[1] + p[2] * v[2]]);
  }

  /**
   * atoms2D: çizim motorunun atomları [{x,y}] (y yukarı) ya da null. Dönen konumlarda ortalama bağ boyu 1'dir.
   */
  function coords(L, atoms2D, keep) {
    const n = L.elems.length;
    let P;
    if (atoms2D && atoms2D.length === keep.length) {
      P = Array(n).fill(null);
      keep.forEach((i, k) => { P[i] = [atoms2D[k].x, -atoms2D[k].y]; });
    } else P = project(L.xyz).map((p) => [p[0], -p[1]]);
    const len0 = L.bonds.filter((b) => P[b.a] && P[b.b]).map((b) => len(sub(P[b.a], P[b.b]))).filter((d) => d > 1e-3).sort((a, b) => a - b);
    const unitLen = len0.length ? len0[Math.floor(len0.length / 2)] : atoms2D ? 1 : 1.5;
    P = P.map((p) => p && mul(p, 1 / unitLen));
    // Metaller: birden çok komşusu varsa ortalarına, tekse dışa doğru
    for (let i = 0; i < n; i++) {
      if (P[i]) continue;
      const nb = L.bonds.filter((b) => b.a === i || b.b === i).map((b) => (b.a === i ? b.b : b.a)).filter((j) => P[j]);
      if (nb.length > 1) P[i] = mean(nb.map((j) => P[j]));
      else if (nb.length) { const c = mean(P.filter(Boolean)); P[i] = add(P[nb[0]], mul(unit(sub(P[nb[0]], c)), 1.3)); }
      else P[i] = P.some(Boolean) ? add(mean(P.filter(Boolean)), [0, 0]) : [i * 1.5, 0];
    }
    const c = mean(P);
    return P.map((p) => sub(p, c));
  }

  /* ---------- Geometri ---------- */
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const hit = (a, b, c, d) => { const p = cross(a, b, c); const q = cross(a, b, d); const r = cross(c, d, a); const s = cross(c, d, b); return p * q < -1e-9 && r * s < -1e-9; };
  function segDist(p, a, b) { const d = sub(b, a); const l2 = d[0] * d[0] + d[1] * d[1]; const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l2)) : 0; return Math.hypot(p[0] - a[0] - t * d[0], p[1] - a[1] - t * d[1]); }
  // Kutu: merkez c, yarı ölçüler hw, hh
  const boxPoint = (c, hw, hh, p) => Math.hypot(Math.max(0, Math.abs(p[0] - c[0]) - hw), Math.max(0, Math.abs(p[1] - c[1]) - hh));
  function boxSeg(c, hw, hh, a, b) {
    // Liang–Barsky
    let t0 = 0;
    let t1 = 1;
    const d = sub(b, a);
    for (const [p, q] of [[-d[0], a[0] - c[0] + hw], [d[0], c[0] + hw - a[0]], [-d[1], a[1] - c[1] + hh], [d[1], c[1] + hh - a[1]]]) {
      if (Math.abs(p) < 1e-12) { if (q < 0) return false; continue; }
      const r = q / p;
      if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
    }
    return true;
  }
  /** Merkezden to noktasına giden doğrunun kutu kenarını kestiği yer */
  function edge(c, hw, hh, to) {
    const d = sub(to, c);
    if (Math.abs(d[0]) < 1e-9 && Math.abs(d[1]) < 1e-9) return c;
    const k = Math.min(hw / (Math.abs(d[0]) || 1e-9), hh / (Math.abs(d[1]) || 1e-9));
    return add(c, mul(d, Math.min(1, k)));
  }
  const labelSize = (text, font = 1) => ({ w: (String(text).length * SIZE.char + 2 * SIZE.padX) * font, h: SIZE.labelH * font });

  /* ---------- 3B'den 2B'ye yön ---------- */
  /** Kalıntıya yakın ligand atomlarıyla ağırlıklı doğrusal eşleme: 3B noktanın çizimdeki yaklaşık yeri */
  function mapper(xyz, P) {
    return (q, scale = 4.5) => {
      const W = xyz.map((x) => Math.exp(-((x[0] - q[0]) ** 2 + (x[1] - q[1]) ** 2 + (x[2] - q[2]) ** 2) / (scale * scale)));
      const m = Math.max(...W);
      if (!(m > 0)) return mean(P);
      const w = W.map((v) => v / m);
      const s = w.reduce((a, b) => a + b, 0);
      const cx = [0, 1, 2].map((k) => xyz.reduce((a, x, i) => a + w[i] * x[k], 0) / s);
      const cp = [0, 1].map((k) => P.reduce((a, p, i) => a + w[i] * p[k], 0) / s);
      const A = [[0.6, 0, 0], [0, 0.6, 0], [0, 0, 0.6]];                    // küçük düzenleme: düz ligandda da tekil olmaz
      const B = [[0, 0], [0, 0], [0, 0]];
      xyz.forEach((x, i) => { const d = [x[0] - cx[0], x[1] - cx[1], x[2] - cx[2]]; for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) A[a][b] += w[i] * d[a] * d[b]; for (let b = 0; b < 2; b++) B[a][b] += w[i] * d[a] * (P[i][b] - cp[b]); } });
      const det = A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
      const inv = [
        [A[1][1] * A[2][2] - A[1][2] * A[2][1], A[0][2] * A[2][1] - A[0][1] * A[2][2], A[0][1] * A[1][2] - A[0][2] * A[1][1]],
        [A[1][2] * A[2][0] - A[1][0] * A[2][2], A[0][0] * A[2][2] - A[0][2] * A[2][0], A[0][2] * A[1][0] - A[0][0] * A[1][2]],
        [A[1][0] * A[2][1] - A[1][1] * A[2][0], A[0][1] * A[2][0] - A[0][0] * A[2][1], A[0][0] * A[1][1] - A[0][1] * A[1][0]],
      ].map((r) => r.map((v) => v / det));
      const d = [q[0] - cx[0], q[1] - cx[1], q[2] - cx[2]];
      const r = [0, 1, 2].map((a) => inv[a][0] * d[0] + inv[a][1] * d[1] + inv[a][2] * d[2]);
      return [cp[0] + r[0] * B[0][0] + r[1] * B[1][0] + r[2] * B[2][0], cp[1] + r[0] * B[0][1] + r[1] * B[1][1] + r[2] * B[2][1]];
    };
  }

  /* ---------- Yerleştirme ---------- */
  const lineId = (c) => `${c.group}|${c.anchor.kind}:${c.anchor.i}`;

  /** Temasların çizimdeki çizgileri: aynı kalıntı ile aynı halka/atom/amit tek çizgi, türleri yan yana */
  function linesOf(contacts, order) {
    const map = new Map();
    for (const c of contacts) {
      const id = lineId(c);
      let l = map.get(id);
      if (!l) map.set(id, (l = { id, group: c.group, anchor: c.anchor, types: [], parts: new Set() }));
      if (!l.types.includes(c.type)) l.types.push(c.type);
      l.parts.add(c.part);
    }
    const out = [...map.values()];
    out.forEach((l) => { if (order) l.types.sort((a, b) => order.indexOf(a) - order.indexOf(b)); l.part = l.parts.has('bb') && l.parts.has('sc') ? 'both' : l.parts.has('bb') ? 'bb' : l.parts.has('sc') ? 'sc' : ''; delete l.parts; });
    return out;
  }

  /** Bağlanma yerinin çizimdeki noktası */
  function anchorPoint(L, P, a) {
    if (a.kind === 'ring') return mean(L.rings[a.i].map((i) => P[i]));
    if (a.kind === 'amide') return P[L.amides[a.i][0]];
    return P[a.i];
  }

  /**
   * input: {
   *   ligand (IxDetect.analyze().ligand), P (2B konumlar), groups, contacts (çizilecekler),
   *   xyzOf(group) → [x,y,z] kalıntının ligand yanındaki noktası (isteğe bağlı),
   *   labels: { key: metin }, font: yazı çarpanı, fixed: { labels: {key:[x,y]}, symbols: {`${çizgi}|${tür}`:[dx,dy]} },
   *   named: Set (harfi yazılan ligand atomları), order: tür sırası
   * }
   */
  function place(input) {
    // Simgeler ya da etiketler üst üste binerse uzaklıklar açılıp yeniden denenir; en az örtüşen yerleşim kalır
    let best = null;
    for (const spread of [1, 1.22, 1.5]) {
      const r = arrange(input, spread);
      if (!best || r.overlap < best.overlap - 0.5) best = r;
      if (best.overlap < 1) break;
    }
    return best;
  }

  function arrange(input, spread) {
    const { ligand: L, P, groups, contacts, xyzOf, order = null, font = 1 } = input;
    const fixed = { labels: {}, symbols: {}, ...(input.fixed || {}) };
    const text = input.labels || {};
    const lines = linesOf(contacts, order);
    const segs = L.bonds.map((b) => [P[b.a], P[b.b], b.a, b.b]);
    const centre = mean(P);
    const map = P.length >= 3 ? mapper(L.xyz, P) : null;
    const R = SIZE.symbol * font;
    const byGroup = new Map(groups.map((g) => [g.key, []]));
    for (const l of lines) { l.at = anchorPoint(L, P, l.anchor); byGroup.get(l.group)?.push(l); }
    const own = (l) => (l.anchor.kind === 'ring' ? new Set(L.rings[l.anchor.i]) : new Set([l.anchor.kind === 'amide' ? L.amides[l.anchor.i][0] : l.anchor.i]));
    lines.forEach((l) => { l.own = own(l); l.ideal = (2.25 + 0.9 * font * l.types.length + (l.anchor.kind === 'ring' ? 0.8 : 0)) * spread; });

    /* --- aday yerler ve ligandla ilgili (değişmeyen) cezaları --- */
    const items = groups.map((g) => {
      const S = labelSize(text[g.key] || g.label, font);
      const mine = byGroup.get(g.key);
      const base = mine.length ? mean(mine.map((l) => l.at)) : g.near !== undefined && P[g.near] ? P[g.near] : centre;
      const q = xyzOf && map ? xyzOf(g) : null;
      let dir = null;
      let pull = 0;
      if (q) { const m = sub(map(q), base); pull = Math.min(1, len(m) / 1.2); dir = unit(m); }
      const out = sub(base, centre);
      if (!dir || pull < 0.25) { dir = unit(len(out) > 0.2 ? out : [0, -1]); pull = Math.max(pull, 0.35); }
      return { g, hw: S.w / 2, hh: S.h / 2, lines: mine, base, dir, pull, c: fixed.labels[g.key] || null, locked: !!fixed.labels[g.key], cand: null };
    });
    const clear = 0.72;
    const statics = (it, c) => {
      let s = 0;
      for (const p of P) { const d = boxPoint(c, it.hw, it.hh, p); if (d < clear) s += 25 + 60 * (clear - d); }
      for (const [a, b] of segs) if (boxSeg(c, it.hw + 0.12, it.hh + 0.12, a, b)) s += 40;
      const v = sub(c, it.base);
      const u = unit(v);
      s += 3.2 * it.pull * (1 - (u[0] * it.dir[0] + u[1] * it.dir[1]));
      if (!it.lines.length) { const d = len(v); s += 0.9 * Math.abs(d - 2.9 * spread) + 0.6; }
      for (const l of it.lines) {
        const d = len(sub(c, l.at));
        s += d < l.ideal ? 1.6 * (l.ideal - d) ** 2 : 0.55 * (d - l.ideal);
        const e = edge(c, it.hw, it.hh, l.at);
        let k = 0;
        for (const [a, b, i, j] of segs) if (!(l.own.has(i) && l.own.has(j)) && !(l.own.has(i) && l.anchor.kind !== 'ring') && !(l.own.has(j) && l.anchor.kind !== 'ring') && hit(l.at, e, a, b)) k++;
        s += 2.6 * k;
        P.forEach((p, i) => { if (!l.own.has(i) && segDist(p, l.at, e) < 0.28) s += 1.4; });
      }
      return s + 0.05 * len(sub(c, centre));
    };
    for (const it of items) {
      if (it.locked) continue;
      const C = [];
      for (let r = 1.4; r <= 12; r += r < 6 ? 0.4 : 0.8) {
        const n = Math.max(24, Math.min(72, Math.round(r * 11)));
        for (let k = 0; k < n; k++) { const t = (2 * Math.PI * k) / n; const c = [it.base[0] + r * Math.cos(t), it.base[1] + 0.92 * r * Math.sin(t)]; C.push([statics(it, c), c]); }
      }
      C.sort((a, b) => a[0] - b[0]);
      it.cand = C.slice(0, 260);
    }
    /* --- etiketler arası cezalar --- */
    const pair = (it, c, o) => {
      if (!o.c) return 0;
      let s = 0;
      const gx = Math.abs(c[0] - o.c[0]) - it.hw - o.hw;
      const gy = Math.abs(c[1] - o.c[1]) - it.hh - o.hh;
      const gap = 0.24 * font;
      if (gx < gap && gy < gap) s += 90 + 20 * Math.min(gap - gx, gap - gy);
      for (const l of it.lines) {
        const e = edge(c, it.hw, it.hh, l.at);
        if (boxSeg(o.c, o.hw + 0.08, o.hh + 0.08, l.at, e)) s += 11;
        for (const m of o.lines) if (m.at !== l.at && hit(l.at, e, m.at, edge(o.c, o.hw, o.hh, m.at))) s += 3.4;
      }
      for (const m of o.lines) if (boxSeg(c, it.hw + 0.08, it.hh + 0.08, m.at, edge(o.c, o.hw, o.hh, m.at))) s += 11;
      return s;
    };
    const best = (it) => {
      let b = null;
      let v = Infinity;
      for (const [s, c] of it.cand) {
        if (s >= v) break;                                                  // adaylar sıralı: gerisi daha kötü
        let t = s;
        for (const o of items) { if (o !== it) t += pair(it, c, o); if (t >= v) break; }
        if (t < v) { v = t; b = c; }
      }
      return b;
    };
    const seq = items.filter((it) => !it.locked).sort((a, b) => b.lines.length - a.lines.length || a.g.d - b.g.d || (a.g.key < b.g.key ? -1 : 1));
    for (const it of seq) it.c = best(it);
    for (let k = 0; k < 8; k++) {
      let moved = false;
      for (const it of seq) { const c = best(it); if (c && (c[0] !== it.c[0] || c[1] !== it.c[1])) { it.c = c; moved = true; } }
      if (!moved) break;
    }
    const at = new Map(items.map((it) => [it.g.key, it]));

    /* --- simgeler: çizgi üzerinde, birbirine ve yazılara değmeden --- */
    const named = input.named || new Set();
    const spots = [];
    const start = (l, to) => {
      if (l.anchor.kind !== 'atom') return l.at;
      const d = named.has(l.anchor.i) ? 0.36 : 0.14;
      return add(l.at, mul(unit(sub(to, l.at)), Math.min(d, len(sub(to, l.at)) / 3)));
    };
    const work = lines.filter((l) => at.get(l.group)?.c).map((l) => {
      const it = at.get(l.group);
      const e = edge(it.c, it.hw, it.hh, l.at);
      const s = start(l, it.c);
      return { l, it, s, e, u: unit(sub(e, s)), d: len(sub(e, s)) };
    });
    const step = 2.25 * R;
    const slot = (w, t, side) => { const n = w.l.types.length; const m = [-w.u[1], w.u[0]]; const c = add(add(w.s, mul(w.u, w.d * t)), mul(m, side)); return w.l.types.map((_, k) => add(c, mul(w.u, (n - 1 > 0 ? (k - (n - 1) / 2) : 0) * step))); };
    const cost = (w, pts, t, side, skip) => {
      let s = 5 * (t - 0.58) ** 2 + 0.8 * Math.abs(side);
      for (const p of pts) {
        for (const it of items) if (it.c) { const d = boxPoint(it.c, it.hw, it.hh, p); if (d < R + 0.06) s += 30 + 20 * (R + 0.06 - d); }
        P.forEach((q, i) => { const d = len(sub(p, q)); const lim = R + (named.has(i) ? 0.24 : 0.1); if (d < lim) s += 12 + 12 * (lim - d); });
        for (const [a, b] of segs) { const d = segDist(p, a, b); if (d < R + 0.06) s += 7 + 14 * (R + 0.06 - d); }
        for (const o of spots) if (o.w !== w && o.w !== skip) { const d = len(sub(p, [o.x, o.y])); if (d < 2.15 * R) s += 25 + 30 * (2.15 * R - d); }
        for (const o of work) if (o !== w) { const d = segDist(p, o.s, o.e); if (d < R * 0.9) s += 1.1; }
      }
      return s;
    };
    const grid = [];
    for (let t = 0.2; t <= 0.921; t += 0.04) for (const side of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.15, -1.15, 1.55, -1.55]) grid.push([t, side]);
    const put = (w) => {
      let v = Infinity;
      let b = null;
      for (const [t, side] of grid) { const pts = slot(w, t, side); const s = cost(w, pts, t, side); if (s < v - 1e-9) { v = s; b = pts; } }
      for (let k = spots.length - 1; k >= 0; k--) if (spots[k].w === w) spots.splice(k, 1);
      b.forEach((p, k) => spots.push({ w, k, x: p[0], y: p[1] }));
    };
    const wseq = work.slice().sort((a, b) => b.l.types.length - a.l.types.length || a.d - b.d || (a.l.id < b.l.id ? -1 : 1));
    for (let r = 0; r < 3; r++) wseq.forEach(put);

    const symbols = [];
    const outLines = work.map((w) => {
      const mine = spots.filter((q) => q.w === w).sort((a, b) => a.k - b.k);
      const pts = mine.map((q) => { const type = w.l.types[q.k]; const id = `${w.l.id}|${type}`; const m = fixed.symbols[id]; const p = m ? [q.x + m[0], q.y + m[1]] : [q.x, q.y]; symbols.push({ id, line: w.l.id, type, x: p[0], y: p[1], home: [q.x, q.y] }); return p; });
      return { id: w.l.id, group: w.l.group, anchor: w.l.anchor, at: w.l.at, part: w.l.part, types: w.l.types, pts };
    });
    const labels = items.filter((it) => it.c).map((it) => ({ key: it.g.key, text: text[it.g.key] || it.g.label, x: it.c[0], y: it.c[1], w: it.hw * 2, h: it.hh * 2, moved: it.locked }));
    return { labels, lines: outLines, symbols, box: bounds(P, labels, symbols), overlap: overlaps(P, segs, labels, symbols, R, named) };
  }

  /** Örtüşme ölçüsü: 0 = hiçbir simge, etiket ve ligand birbirine değmiyor */
  function overlaps(P, segs, labels, symbols, R, named) {
    let s = 0;
    symbols.forEach((q, i) => {
      const p = [q.x, q.y];
      for (let j = i + 1; j < symbols.length; j++) { const d = Math.hypot(symbols[j].x - q.x, symbols[j].y - q.y); if (d < 1.95 * R) s += 1 + (1.95 * R - d) / R; }
      for (const l of labels) if (boxPoint([l.x, l.y], l.w / 2, l.h / 2, p) < R * 0.9) s += 1.5;
      P.forEach((a, k) => { if (named.has(k) && len(sub(p, a)) < R + 0.16) s += 1.2; });
      for (const [a, b] of segs) if (segDist(p, a, b) < R * 0.8) { s += 0.5; break; }
    });
    labels.forEach((l, i) => {
      for (let j = i + 1; j < labels.length; j++) if (Math.abs(l.x - labels[j].x) < (l.w + labels[j].w) / 2 && Math.abs(l.y - labels[j].y) < (l.h + labels[j].h) / 2) s += 3;
      for (const [a, b] of segs) if (boxSeg([l.x, l.y], l.w / 2, l.h / 2, a, b)) { s += 2; break; }
    });
    return s;
  }

  function bounds(P, labels, symbols) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    const take = (x, y, w, h) => { b[0] = Math.min(b[0], x - w); b[1] = Math.min(b[1], y - h); b[2] = Math.max(b[2], x + w); b[3] = Math.max(b[3], y + h); };
    P.forEach((p) => take(p[0], p[1], 0.5, 0.5));
    labels.forEach((l) => take(l.x, l.y, l.w / 2, l.h / 2));
    symbols.forEach((s) => take(s.x, s.y, SIZE.symbol, SIZE.symbol));
    return Number.isFinite(b[0]) ? b : [-2, -2, 2, 2];
  }

  /**
   * Çizginin geçtiği noktalar: bağlanma yeri → simgeler → etiketin kenarı. Etiket ya da simge taşınınca yeniden hesaplanır.
   */
  function route(line, label, named) {
    const last = line.pts.length ? line.pts[line.pts.length - 1] : line.at;
    const first = line.pts.length ? line.pts[0] : [label.x, label.y];
    const e = edge([label.x, label.y], label.w / 2, label.h / 2, last);
    let s = line.at;
    if (line.anchor.kind === 'atom') s = add(line.at, mul(unit(sub(first, line.at)), Math.min(named?.has(line.anchor.i) ? 0.36 : 0.14, len(sub(first, line.at)) / 3)));
    return [s, ...line.pts, e];
  }
  /** Noktalardan geçen yumuşak eğri (SVG yolu); k: birim → piksel */
  function curve(pts, k = 1, closed = false) {
    const f = (v) => (v * k).toFixed(2);
    if (pts.length < 2) return '';
    const n = pts.length;
    const at = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = at(i - 1);
      const b = at(i);
      const c = at(i + 1);
      const e = at(i + 2);
      const q = 1 / 6;
      d += `C${f(b[0] + (c[0] - a[0]) * q)} ${f(b[1] + (c[1] - a[1]) * q)} ${f(c[0] - (e[0] - b[0]) * q)} ${f(c[1] - (e[1] - b[1]) * q)} ${f(c[0])} ${f(c[1])}`;
    }
    return closed ? `${d}Z` : d;
  }

  M3D.IxLayout = { SIZE, molblock, coords, project, place, route, curve, linesOf, lineId, anchorPoint, labelSize, mapper, bounds, overlaps, edge, boxSeg, boxPoint, segDist };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.IxLayout;
})(typeof window !== 'undefined' ? window : globalThis);
