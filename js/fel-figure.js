/*
 * Serbest enerji çizimleri (tuval + vektör; ek kitaplık yok). Çizim önce komut listesine dönüşür, aynı liste ekrana,
 * PNG'ye ve SVG'ye yazılır; böylece dışa aktarılan şekil ekrandakinin aynısıdır.
 *
 *   build(kind, o, w, h) → { cmds, hit }          saf: kind = 'map' | 'surface' | 'profile' | 'states' | 'atlas' | 'kde'
 *   create(kapsayıcı, { kind, …o, onPick, onView }) → { update, toSVG, toPNG, view, destroy }
 *
 *   o: { panels:[{ title, r, points, frame, selected, path, color }], unit:{ name, k }, max, levels, palette, isolines, isolabels,
 *        cells, basins, outlines, minima, caption, floor, mesh, light, cap, labels, az, el, zoom, cards, rates, letters }
 *   r: js/fel-session.js çözümlemesi. Örneklenmemiş aralık hiçbir kipte doldurulmaz; "cap" seçilirse tavanda gösterilir ve
 *   şeklin altına yazılır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const LOC = () => (M3D.I18N && M3D.I18N.locale) || 'tr-TR';
  const PL = () => M3D.Plot || (typeof require === 'function' ? require('./plot.js') : null);
  const INK = '#16202f'; const MUTED = '#475569'; const GRID = '#cbd5e1'; const PATH = '#c81e1e';
  const tr = (s) => (s && M3D.I18N && M3D.I18N.t ? M3D.I18N.t(s) : s);

  /* ---------- renk ölçekleri ---------- */
  const STOPS = {
    yayin: [[38, 52, 148], [41, 98, 200], [44, 148, 222], [74, 192, 205], [120, 206, 140], [190, 220, 92], [246, 218, 70], [250, 168, 52], [238, 102, 44], [206, 42, 38], [140, 14, 28]],
    buz: [[30, 58, 138], [59, 130, 196], [125, 190, 226], [222, 238, 246], [253, 240, 180], [250, 190, 90], [232, 110, 60], [176, 30, 44]],
    mavi: [[8, 48, 107], [33, 113, 181], [107, 174, 214], [189, 215, 231], [239, 246, 253]],
    fark: [[33, 76, 160], [92, 140, 205], [176, 203, 232], [238, 240, 243], [238, 240, 243], [244, 196, 170], [222, 120, 88], [168, 32, 40]],
    gri: [[30, 41, 59], [100, 116, 139], [180, 190, 203], [241, 245, 249]],
  };
  const PALETTES = [['yayin', 'Yayın (mavi → kırmızı)'], ['buz', 'Mavi – sarı – kırmızı'], ['mavi', 'Tek renk (mavi)'], ['gri', 'Gri tonlama']];
  function color(name, f) {
    const s = STOPS[name] || STOPS.yayin; const t = Math.max(0, Math.min(1, f)) * (s.length - 1); const i = Math.min(s.length - 2, Math.floor(t)); const u = t - i;
    return [0, 1, 2].map((k) => Math.round(s[i][k] + (s[i + 1][k] - s[i][k]) * u));
  }
  const css = (c, m = 1) => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v * m)))).join(',')})`;
  /** Düzey listesi: 1, 2, 2,5, 5 katlı adım; en büyük değer son düzeyin içinde kalır. */
  function levelsFor(max, want = 12) {
    const raw = Math.max(1e-9, max) / want; const p = 10 ** Math.floor(Math.log10(raw)); const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw * 0.999); const n = Math.max(1, Math.ceil(max / step - 1e-9)); return { step, n, max: n * step };
  }

  /* ---------- kontur ---------- */
  /** Aralık merkezlerindeki değerlerden çizim ağı: kenarlara yarım aralık (periyodikte karşı kenar) eklenir. */
  function lattice(r, F, k = 1) {
    const [a, b] = r.axes; const ext = (ax) => (ax.periodic ? [ax.centers[0] - ax.width, ...ax.centers, ax.centers[ax.n - 1] + ax.width] : [ax.lo, ...ax.centers, ax.hi]);
    const ix = (ax, i) => (i < 0 ? (ax.periodic ? ax.n - 1 : 0) : i >= ax.n ? (ax.periodic ? 0 : ax.n - 1) : i); const nx = a.n + 2; const ny = b.n + 2; const V = new Float64Array(nx * ny);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) V[i * ny + j] = F[ix(a, i - 1) * b.n + ix(b, j - 1)] * k;
    return { x: ext(a), y: ext(b), nx, ny, V, lo: [a.lo, b.lo], hi: [a.hi, b.hi] };
  }
  /** Ağ hücresinin üçgenleri: dört köşe doluysa orta nokta ile dört üçgen, üç köşe doluysa bir üçgen, yoksa boş. */
  function cellTris(L, i, j) {
    const at = (p, q) => [L.x[p], L.y[q], L.V[p * L.ny + q]]; const c = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; const ok = c.filter((p) => !Number.isNaN(p[2]));
    if (ok.length === 4) { const m = [(c[0][0] + c[2][0]) / 2, (c[0][1] + c[2][1]) / 2, (c[0][2] + c[1][2] + c[2][2] + c[3][2]) / 4]; return { full: true, c, tris: [0, 1, 2, 3].map((k) => [c[k], c[(k + 1) % 4], m]) }; }
    return ok.length === 3 ? { full: false, c: ok, tris: [ok] } : null;
  }
  const cut = (p, q, v) => { const t = (v - p[2]) / (q[2] - p[2]); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, v]; };
  /** Çokgenin değeri ≥ v (ya da ≤ v) olan parçası. */
  function clip(P, v, above) { const o = []; const on = (p) => (above ? p[2] >= v : p[2] <= v); for (let k = 0; k < P.length; k++) { const a = P[k]; const b = P[(k + 1) % P.length]; if (on(a)) o.push(a); if (on(a) !== on(b)) o.push(cut(a, b, v)); } return o; }
  /** {F ≥ v} bölgesi: bitişik dolu hücreler şerit olarak birleştirilir, sınır hücreleri kırpılır. */
  function region(L, v) {
    const out = [];
    for (let i = 0; i < L.nx - 1; i++) {
      let run = -1; const flush = (j) => { if (run >= 0) { out.push([[L.x[i], L.y[run]], [L.x[i + 1], L.y[run]], [L.x[i + 1], L.y[j]], [L.x[i], L.y[j]]]); run = -1; } };
      for (let j = 0; j < L.ny - 1; j++) {
        const T = cellTris(L, i, j); if (!T) { flush(j); continue; }
        if (T.full && T.c.every((p) => p[2] >= v)) { if (run < 0) run = j; continue; }
        flush(j); for (const t of T.tris) { const p = clip(t, v, true); if (p.length > 2) out.push(orient(p)); }
      }
      flush(L.ny - 1);
    }
    return out;
  }
  const orient = (p) => { let s = 0; for (let k = 0; k < p.length; k++) { const a = p[k]; const b = p[(k + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s < 0 ? p.slice().reverse() : p; };
  /** Eş değer çizgileri: parçalar uç uca eklenir. */
  function isoline(L, v) {
    const seg = []; const eps = 1e-12;
    for (let i = 0; i < L.nx - 1; i++) for (let j = 0; j < L.ny - 1; j++) { const T = cellTris(L, i, j); if (!T) continue; for (const t of T.tris) { const h = []; for (let k = 0; k < 3; k++) { const a = t[k]; const b = t[(k + 1) % 3]; if ((a[2] >= v) !== (b[2] >= v) && Math.abs(a[2] - b[2]) > eps) h.push(cut(a, b, v)); } if (h.length === 2) seg.push(h); } }
    const sx = 1e7 / (L.x[L.nx - 1] - L.x[0]); const sy = 1e7 / (L.y[L.ny - 1] - L.y[0]); const key = (p) => `${Math.round(p[0] * sx)},${Math.round(p[1] * sy)}`; const M = new Map(); const add = (k, s) => { if (!M.has(k)) M.set(k, []); M.get(k).push(s); };
    const used = new Uint8Array(seg.length); seg.forEach((s, n) => { const a = key(s[0]); const b = key(s[1]); if (a === b) { used[n] = 1; return; } add(a, n); add(b, n); }); const lines = [];
    const grow = (line, tail) => { for (;;) { const p = tail ? line[line.length - 1] : line[0]; const n = (M.get(key(p)) || []).find((q) => !used[q]); if (n == null) return; used[n] = 1; const s = seg[n]; const o = key(s[0]) === key(p) ? s[1] : s[0]; if (tail) line.push(o); else line.unshift(o); } };
    for (let n = 0; n < seg.length; n++) { if (used[n]) continue; used[n] = 1; const l = [seg[n][0], seg[n][1]]; grow(l, true); grow(l, false); lines.push(l); }
    return lines;
  }
  /** Hiçbir üçgene girmeyen yalnız hücreler (komşusu örneklenmemiş) kendi alanı kadar boyanır ki görünmez kalmasın. */
  function lonely(r, F) {
    const [a, b] = r.axes; const L = lattice(r, F); const out = [];
    for (let i = 0; i < a.n; i++) for (let j = 0; j < b.n; j++) { const v = F[i * b.n + j]; if (Number.isNaN(v)) continue; let hit = false; for (let p = 0; p < 2 && !hit; p++) for (let q = 0; q < 2 && !hit; q++) { const c = cellTris(L, i + p, j + q); if (c && (c.full || c.c.some((z) => z[0] === a.centers[i] && z[1] === b.centers[j]))) hit = true; } if (!hit) out.push({ i, j, v }); }
    return out;
  }

  /* ---------- komut yardımcıları ---------- */
  /** Adım tam sayıya oturmuyorsa (2,5 gibi) bir basamak daha gösterilir; −0 yazılmaz. */
  const decs = (s) => { const d = PL().decimalsFor(s); const on = (n) => Math.abs(s * 10 ** n - Math.round(s * 10 ** n)) < 1e-6 * s * 10 ** n; return !on(d) && on(d + 1) ? d + 1 : d; };
  const fmt = (v, step) => { const d = step ? decs(step) : 2; return PL().fmtNum(Math.abs(v) < 0.5 * 10 ** -d ? 0 : v, d); };
  const ticks = (lo, hi, n) => { const T = PL().niceTicks(lo, hi, n); return { step: T.step, at: T.ticks.filter((v) => v >= lo - 1e-9 * (hi - lo) && v <= hi + 1e-9 * (hi - lo)) }; };
  /** Periyodik açı ekseninde 60/90 derecelik işaretler. */
  function axisTicks(ax, lo, hi, px) { const n = Math.max(2, Math.floor(px / 58)); if (ax.unit === '°' && hi - lo > 100) { const s = [30, 60, 90, 180].find((v) => (hi - lo) / v <= n) || 180; const at = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + 1e-6; v += s) at.push(v); return { step: s, at }; } return ticks(lo, hi, n); }
  const label = (ax) => `${tr(ax.label)}${ax.unit ? ` (${ax.unit})` : ''}`;
  class List {
    constructor() { this.c = []; }
    line(a, b, c = MUTED, w = 1, dash = null) { this.c.push({ t: 'path', d: [[a, b]], stroke: c, w, dash }); }
    path(d, o) { if (d.length) this.c.push({ t: 'path', d, ...o }); }
    text(s, x, y, o = {}) { if (s !== '' && s != null) this.c.push({ t: 'text', s: String(s), x, y, a: 'middle', c: MUTED, size: 11, ...o }); }
    dot(x, y, r, fill, stroke = INK, w = 1) { this.c.push({ t: 'dot', x, y, r, fill, stroke, w }); }
    clip(x, y, w, h) { this.c.push({ t: 'clip', x, y, w, h }); }
    end() { this.c.push({ t: 'end' }); }
    box(x, y, w, h, o) { this.c.push({ t: 'box', x, y, w, h, ...o }); }
    image(href, x, y, w, h) { this.c.push({ t: 'image', href, x, y, w, h }); }
    /** Yay biçiminde ok: denetim noktası, ortadan o kadar kaydırılır. */
    bow(a, b, off, c, w = 1.5, size = 7) { const m = [(a[0] + b[0]) / 2 + off[0], (a[1] + b[1]) / 2 + off[1]]; const P = []; for (let i = 0; i <= 20; i++) { const t = i / 20; P.push([0, 1].map((d) => (1 - t) ** 2 * a[d] + 2 * t * (1 - t) * m[d] + t * t * b[d])); } this.path([P.slice(0, 20)], { stroke: c, w }); this.head(b, Math.atan2(b[1] - P[18][1], b[0] - P[18][0]), c, size); }
    arrow(a, b, c, w = 1.5, size = 7) { const g = Math.atan2(b[1] - a[1], b[0] - a[0]); this.line(a, [b[0] - size * 0.6 * Math.cos(g), b[1] - size * 0.6 * Math.sin(g)], c, w); this.head(b, g, c, size); }
    head(b, g, c, size = 7) { this.c.push({ t: 'path', d: [[b, [b[0] - size * Math.cos(g - 0.42), b[1] - size * Math.sin(g - 0.42)], [b[0] - size * Math.cos(g + 0.42), b[1] - size * Math.sin(g + 0.42)]]], fill: c, close: true }); }
  }
  const wrapText = (s, n) => { const o = ['']; for (const w of String(s).split(' ')) { if ((`${o[o.length - 1]} ${w}`).trim().length > n && o[o.length - 1]) o.push(w); else o[o.length - 1] = `${o[o.length - 1]} ${w}`.trim(); } return o; };
  /** Alt yazı: yöntem, sıcaklık, sıfır noktası her şekilde yer alır. */
  function caption(D, o, w, h) { if (!o.caption) return 0; const L = wrapText(o.caption, Math.max(30, Math.floor((w - 20) / 5.1))).slice(0, w < 420 ? 6 : 3); L.forEach((s, i) => D.text(s, 10, h - 8 - (L.length - 1 - i) * 13, { a: 'start', size: 10, c: '#64748b' })); return L.length * 13 + 6; }
  function colorbar(D, o, lv, x, y, h, pal, inv = false) {
    const n = lv.n; const bh = h / n; for (let k = 0; k < n; k++) { const f = (k + 0.5) / n; D.path([[[x, y + h - (k + 1) * bh], [x + 14, y + h - (k + 1) * bh], [x + 14, y + h - k * bh], [x, y + h - k * bh]]], { fill: css(color(pal, inv ? 1 - f : f)), close: true }); }
    D.path([[[x, y], [x + 14, y], [x + 14, y + h], [x, y + h]]], { stroke: MUTED, w: 0.8, close: true }); const skip = Math.ceil(n / Math.max(2, Math.floor(h / 20)));
    for (let k = 0; k <= n; k += skip) { const yy = y + h - k * bh; D.line([x + 14, yy], [x + 18, yy], MUTED, 1); D.text(fmt(k * lv.step - (o.offset || 0), lv.step), x + 21, yy, { a: 'start', size: 10.5 }); }
    D.text(tr(o.barLabel || o.unit.name), x + 7, y - 13, { size: 11, c: INK });
  }
  const unitOf = (o) => o.unit || { name: 'kJ/mol', k: 1 };
  const finiteMax = (r, k) => { let m = 0; for (const v of r.F) if (v > m) m = v; return m * k; };
  const topOf = (o) => { const k = unitOf(o).k; return o.max || Math.max(0.1, ...o.panels.map((p) => finiteMax(p.r, k))); };

  /** Periyodik eksende yol parçalarını sınırda böler. */
  function splitPath(pts, axes) { const out = [[]]; pts.forEach((p, i) => { if (i) { const q = pts[i - 1]; if (axes.some((a, d) => a.periodic && Math.abs(p[d] - q[d]) > a.period / 2)) { const sh = p.map((v, d) => (axes[d].periodic ? v - axes[d].period * Math.round((v - q[d]) / axes[d].period) : v)); out[out.length - 1].push(sh); out.push([q.map((v, d) => (axes[d].periodic ? v - axes[d].period * Math.round((v - p[d]) / axes[d].period) : v))]); } } out[out.length - 1].push(p); }); return out.filter((s) => s.length > 1); }
  function smoothLine(P) { if (P.length < 4) return P; let q = P; for (let it = 0; it < 2; it++) { const o = [q[0]]; for (let i = 0; i < q.length - 1; i++) { const a = q[i]; const b = q[i + 1]; o.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]); } o.push(q[q.length - 1]); q = o; } return q; }

  /* ---------- 2B harita ---------- */
  /** Dolgu ve çizgiler; P: veri → ekran. Hem haritada hem 3B yüzeyin tabanında kullanılır. */
  function fillMap(D, r, F, o, lv, P, pal, { lines = true, labels = false, dash = null, alpha = 1, inv = false } = {}) {
    const k = unitOf(o).k; const L = lattice(r, F, k); const col = (f) => css(color(pal, inv ? 1 - f : f)); const [a, b] = r.axes; const at = (v) => Math.max(0, Math.min(lv.n - 1, Math.floor(v / lv.step)));
    if (o.cells) { // ham aralıklar: hiçbir ara değer hesaplanmaz
      const by = Array.from({ length: lv.n }, () => []); for (let i = 0; i < a.n; i++) for (let j = 0; j < b.n; j++) { const v = F[i * b.n + j]; if (!Number.isNaN(v)) { const x = a.lo + i * a.width; const y = b.lo + j * b.width; by[at(v * k)].push([P(x, y), P(x + a.width, y), P(x + a.width, y + b.width), P(x, y + b.width)]); } } by.forEach((d, q) => D.path(d, { fill: col((q + 0.5) / lv.n), close: true, alpha }));
    } else {
      for (let q = 0; q < lv.n; q++) { const d = region(L, q ? q * lv.step : -1e300); if (!d.length) break; D.path(d.map((p) => p.map((z) => P(z[0], z[1]))), { fill: col((q + 0.5) / lv.n), close: true, alpha }); }
      const one = Array.from({ length: lv.n }, () => []); for (const c of lonely(r, F)) { const x = a.lo + c.i * a.width; const y = b.lo + c.j * b.width; one[at(c.v * k)].push([P(x, y), P(x + a.width, y), P(x + a.width, y + b.width), P(x, y + b.width)]); } one.forEach((d, q) => D.path(d, { fill: col((q + 0.5) / lv.n), close: true, alpha }));
    }
    if (!lines) return L;
    for (let q = 1; q < lv.n; q++) { const l = isoline(L, q * lv.step); if (!l.length) continue; D.path(l.map((p) => p.map((z) => P(z[0], z[1]))), { stroke: 'rgba(15,23,42,0.55)', w: 0.7, dash }); if (labels && q % 2 === 0) { const big = l.reduce((m, p) => (p.length > m.length ? p : m), l[0]); if (big.length > 24) { const m = big[Math.floor(big.length / 3)]; const s = P(m[0], m[1]); D.text(fmt(q * lv.step, lv.step), s[0], s[1], { size: 9, c: INK, halo: 'rgba(255,255,255,0.85)' }); } } }
    return L;
  }
  function outline(r, F, b, cutoff) { const G = new Float64Array(F.length); for (let i = 0; i < F.length; i++) G[i] = r.label[i] === b.id && !Number.isNaN(F[i]) ? F[i] - b.F : cutoff * 2.2; return isoline(lattice(r, G), cutoff); }

  function mapPanel(D, p, o, lv, R, pal) {
    const r = p.r; const [ax, ay] = r.axes; const V = p.zoom || o.zoomTo || { x: [ax.lo, ax.hi], y: [ay.lo, ay.hi] }; const [x0, x1] = V.x; const [y0, y1] = V.y; const S = (x, y) => [R.x + ((x - x0) / (x1 - x0)) * R.w, R.y + R.h - ((y - y0) / (y1 - y0)) * R.h]; const k = unitOf(o).k; const F = r.F;
    D.path([[[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]]], { fill: '#fff', close: true }); D.clip(R.x, R.y, R.w, R.h);
    fillMap(D, r, F, o, lv, S, pal, { lines: o.isolines !== false && !o.density && !o.offset, labels: o.isolabels, inv: !!o.density });
    if (p.points && o.points) { const n = p.points[0].length; const st = Math.max(1, Math.ceil(n / 4000)); const d = []; for (let t = 0; t < n; t += st) { const s = S(p.points[0][t], p.points[1][t]); d.push(s); } D.c.push({ t: 'dots', p: d, r: 1.3, fill: p.color || 'rgba(15,23,42,0.45)' }); }
    if (o.outlines && r.basins) for (const b of r.basins) { const l = outline(r, F, b, o.outlineCut || 2 * (r.kT || 2.5)); D.path(l.map((q) => q.map((z) => S(z[0], z[1]))), { stroke: INK, w: 1.3, dash: [5, 3] }); }
    if (p.path) for (const q of Array.isArray(p.path[0][0]) ? p.path : [p.path]) { const parts = splitPath(q, r.axes); parts.forEach((s, i) => { const l = smoothLine(s).map((z) => S(z[0], z[1])); D.path([l], { stroke: '#fff', w: 4, alpha: 0.75 }); D.path([l], { stroke: PATH, w: 2 }); for (const f of i === parts.length - 1 ? [0.5, 1] : [0.5]) { const m = Math.max(1, Math.round(f * (l.length - 1))); D.head(l[m], Math.atan2(l[m][1] - l[Math.max(0, m - 2)][1], l[m][0] - l[Math.max(0, m - 2)][0]), PATH, 9); } }); }
    if (o.minima !== false && r.basins) for (const b of r.basins) { const s = S(...b.at); D.dot(s[0], s[1], 3.4, '#fff', INK, 1.4); if (o.names !== false) D.text(p.names ? p.names[b.id] : b.name, s[0] + (s[0] > R.x + R.w - 26 ? -9 : 9), s[1] - 10 < R.y + 9 ? s[1] + 12 : s[1] - 10, { size: 13, bold: true, c: INK, halo: 'rgba(255,255,255,0.9)', a: s[0] > R.x + R.w - 26 ? 'end' : 'start' }); }
    if (p.selected) { const s = S(...p.selected); D.line([s[0], R.y], [s[0], R.y + R.h], 'rgba(200,30,30,0.55)', 1, [4, 3]); D.line([R.x, s[1]], [R.x + R.w, s[1]], 'rgba(200,30,30,0.55)', 1, [4, 3]); D.dot(s[0], s[1], 5, 'rgba(255,255,255,0.25)', PATH, 2); }
    if (p.frame) { const s = S(...p.frame); D.dot(s[0], s[1], 5.5, '#f59e0b', INK, 1.6); }
    D.end(); D.path([[[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]]], { stroke: INK, w: 1, close: true });
    const Tx = axisTicks(ax, x0, x1, R.w); const Ty = axisTicks(ay, y0, y1, R.h); for (const v of Tx.at) { const s = S(v, y0); D.line(s, [s[0], s[1] + 4], INK, 1); D.text(fmt(v, Tx.step), s[0], s[1] + 13); } for (const v of Ty.at) { const s = S(x0, v); D.line(s, [s[0] - 4, s[1]], INK, 1); D.text(fmt(v, Ty.step), s[0] - 7, s[1], { a: 'end' }); }
    D.text(label(ax), R.x + R.w / 2, R.y + R.h + 30, { size: 12, c: INK }); D.text(label(ay), R.x - 40, R.y + R.h / 2, { size: 12, c: INK, rot: -90 });
    return { S, inv: (sx, sy) => [x0 + ((sx - R.x) / R.w) * (x1 - x0), y0 + ((R.y + R.h - sy) / R.h) * (y1 - y0)], R, view: { x: [x0, x1], y: [y0, y1] }, k };
  }
  /** Üstte ve sağda tek değişkenli dağılımlar. */
  function marginals(D, list, R, V, colors, size) {
    for (const d of [0, 1]) { let m = 0; for (const c of list) for (const v of c[d].p) if (v > m) m = v; if (!(m > 0)) continue; list.forEach((c, n) => { const L = []; for (let i = 0; i < c[d].x.length; i++) { const x = c[d].x[i]; const [lo, hi] = d ? V.y : V.x; if (x < lo || x > hi) continue; const f = (x - lo) / (hi - lo); const g = (c[d].p[i] / m) * (size - 6); L.push(d ? [R.x + R.w + 4 + g, R.y + R.h - f * R.h] : [R.x + f * R.w, R.y - 4 - g]); } if (L.length < 2) return; const base = d ? [[R.x + R.w + 4, L[L.length - 1][1]], [R.x + R.w + 4, L[0][1]]] : [[L[L.length - 1][0], R.y - 4], [L[0][0], R.y - 4]]; D.path([[...L, ...base]], { fill: colors[n], alpha: 0.16, close: true }); D.path([L], { stroke: colors[n], w: 1.7 }); }); }
  }
  /** Panoların yerleşimi: en büyük pano alanını veren sütun sayısı. */
  function grid(n, w, h, ar) { let best = null; for (let c = 1; c <= n; c++) { const rws = Math.ceil(n / c); const pw = w / c; const ph = h / rws; const s = Math.min(pw, ph * ar); if (!best || s > best.s + 1e-6) best = { c, r: rws, pw, ph, s }; } return best; }
  const LET = 'ABCDEFGHIJKLMNOP';

  function buildMap(o, w, h) {
    const D = new List(); const pal = o.palette || 'yayin'; const P = o.panels; const cap = caption(D, o, w, h); const lv = o.density ? levelsFor(o.max || 1, o.levels || 10) : levelsFor(topOf(o), o.levels || 12); const mg = o.marginals && P.length === 1 ? 54 : 0; const bar = 66; const G = grid(P.length, w - bar, h - cap, 1.25); const hits = []; const many = P.length > 1; const small = G.pw < 260;
    P.forEach((p, i) => {
      const cx = (i % G.c) * G.pw; const cy = Math.floor(i / G.c) * G.ph; const top = (p.title || many ? 24 : 12) + mg; let pw = G.pw - 62 - 12 - mg; let ph = G.ph - top - 42; const square = p.r.axes[0].periodic && p.r.axes[1].periodic; const ar = square ? 1 : 1.5; if (pw > ph * ar) pw = ph * ar; if (ph > pw * 1.25) ph = pw * 1.25;
      const R = { x: cx + 54 + Math.max(0, (G.pw - 74 - mg - pw) / 2), y: cy + top + Math.max(0, (G.ph - top - 42 - ph) / 2), w: Math.max(40, pw), h: Math.max(40, ph) }; const m = mapPanel(D, p, small ? { ...o, names: o.names !== false && !small } : o, lv, R, pal);
      if (p.title || many) D.text(`${many && o.letters !== false ? `${LET[i]}   ` : ''}${p.title || ''}`, R.x, R.y - 12 - mg, { a: 'start', size: 13, bold: true, c: p.color || INK }); if (mg && p.curves) marginals(D, [p.curves], R, m.view, [p.color || '#2563eb'], mg); hits.push({ i, ...m });
    });
    const bh = Math.min(h - cap - 70, 340); colorbar(D, o, lv, w - bar + 12, Math.max(34, (h - cap - bh) / 2), bh, pal, !!o.density);
    return { cmds: D.c, hits, levels: lv };
  }

  /* ---------- 3B yüzey ---------- */
  function projector(az, el) { const a = (az * Math.PI) / 180; const e = (el * Math.PI) / 180; const ca = Math.cos(a); const sa = Math.sin(a); const ce = Math.cos(e); const se = Math.sin(e); return (x, y, z) => { const u = x * ca - y * sa; const v = x * sa + y * ca; return [u, v * se - z * ce, v * ce + z * se]; }; }
  function surfacePanel(D, p, o, lv, B, pal) {
    const r = p.r; const [ax, ay] = r.axes; const k = unitOf(o).k; const flat = !!o.flat; const small = !flat && Math.min(B.w, B.h * 1.3) < 330; /* küçük pano: yazılar seyrelir, kutu büyür */ const V = projector(o.az == null ? -37 : o.az, o.el == null ? 27 : o.el); const floor = o.floor !== false && !flat; const Hz = flat ? 0 : (o.height || 0.62); const gap = floor ? 0.5 : 0; const zf = flat ? 0 : -Hz - gap; const zs = (v) => (flat ? 0 : -Hz + 2 * Hz * Math.min(1, v / lv.max)); const nx = (x) => (2 * (x - ax.lo)) / (ax.hi - ax.lo) - 1; const ny = (y) => 1 - (2 * (y - ay.lo)) / (ay.hi - ay.lo);
    // Ölçek: kutunun sekiz köşesi alana sığar
    const C = []; for (const a of [-1, 1]) for (const b of [-1, 1]) for (const z of [zf, Hz]) C.push(V(a, b, z)); const x0 = Math.min(...C.map((c) => c[0])); const x1 = Math.max(...C.map((c) => c[0])); const y0 = Math.min(...C.map((c) => c[1])); const y1 = Math.max(...C.map((c) => c[1])); const s = Math.min((B.w - (small ? 84 : 104)) / (x1 - x0), (B.h - (small ? 58 : 84)) / (y1 - y0)) * (o.zoom || 1); const ox = B.x + B.w / 2 + 10 - (s * (x0 + x1)) / 2; const oy = B.y + (B.h - (small ? 30 : 44)) / 2 - (s * (y0 + y1)) / 2;
    const S = (x, y, z) => { const q = V(x, y, z); return [ox + s * q[0], oy + s * q[1], q[2]]; }; const pt = (x, y, v) => S(nx(x), ny(y), zs(v));
    const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; const dep = cs.map(([a, b]) => V(a, b, 0)[2]); const far = dep.indexOf(Math.min(...dep)); const near = (far + 2) % 4; const poly = (q, st) => D.path([q.map((z) => S(...z))], st);
    // Zemin ve arka duvarlar
    poly(cs.map(([a, b]) => [a, b, zf]), { fill: '#fff', stroke: '#94a3b8', w: 1, close: true });
    const Tz = ticks(0, lv.max, small ? 2 : 5); if (!flat) for (const n of [(far + 1) % 4, (far + 3) % 4]) { const a = cs[far]; const b = cs[n]; poly([[...a, zf], [...b, zf], [...b, Hz], [...a, Hz]], { fill: '#f8fafc', stroke: GRID, w: 0.8, close: true }); for (const v of Tz.at) poly([[...a, zs(v)], [...b, zs(v)]], { stroke: '#e2e8f0', w: 0.8 }); }
    if (floor || flat) fillMap(D, r, r.F, { ...o, cells: false }, lv, (x, y) => { const q = S(nx(x), ny(y), zf); return [q[0], q[1]]; }, pal, { lines: true, dash: flat ? [4, 3] : null });
    const edge = (q) => q.map((z) => [z[0], z[1]]);
    if (!flat) {
      // Yüzey: bant sınırlarında kesilmiş hücreler, arkadan öne
      const st = Math.max(1, Math.ceil(Math.max(ax.n, ay.n) / 110)); const rr = st > 1 ? thin(r, st) : r; const L = lattice(rr, rr.F, k); const faces = []; const light = o.light ? [-0.45, -0.35, 0.82] : null; const X = L.x.map(nx); const Y = L.y.map(ny);
      if (o.cap) for (let i = 0; i < L.V.length; i++) if (Number.isNaN(L.V[i])) L.V[i] = lv.max;
      for (let i = 0; i < L.nx - 1; i++) for (let j = 0; j < L.ny - 1; j++) {
        const T = cellTris(L, i, j); if (!T) continue; const q = T.c.map((c) => S(nx(c[0]), ny(c[1]), zs(c[2]))); const d = q.reduce((a, c) => a + c[2], 0) / q.length; let lo = Infinity; let hi = -Infinity; for (const c of T.c) { if (c[2] < lo) lo = c[2]; if (c[2] > hi) hi = c[2]; } let m = 1;
        if (light) { const a = T.c[0]; const b = T.c[1]; const e = T.c[T.c.length - 1]; const u = [nx(b[0]) - nx(a[0]), ny(b[1]) - ny(a[1]), zs(b[2]) - zs(a[2])]; const w1 = [nx(e[0]) - nx(a[0]), ny(e[1]) - ny(a[1]), zs(e[2]) - zs(a[2])]; const n = [u[1] * w1[2] - u[2] * w1[1], u[2] * w1[0] - u[0] * w1[2], u[0] * w1[1] - u[1] * w1[0]]; const l = Math.hypot(...n) || 1; m = 0.78 + 0.3 * Math.abs((n[0] * light[0] + n[1] * light[1] + n[2] * light[2]) / l); }
        const b0 = Math.max(0, Math.min(lv.n - 1, Math.floor(lo / lv.step))); const b1 = Math.max(b0, Math.min(lv.n - 1, Math.ceil(hi / lv.step) - 1)); const bands = [];
        if (b0 === b1) bands.push([b0, [edge(q)]]); else for (let b = b0; b <= b1; b++) { const g = []; for (const t of T.tris) { let c = b > b0 ? clip(t, b * lv.step, true) : t; if (b < b1 && c.length > 2) c = clip(c, (b + 1) * lv.step, false); if (c.length > 2) g.push(c.map((z) => { const e = S(nx(z[0]), ny(z[1]), zs(z[2])); return [e[0], e[1]]; })); } if (g.length) bands.push([b, g]); }
        faces.push({ d, bands, m, q: edge(q) });
      }
      void X; void Y; faces.sort((a, b) => a.d - b.d); for (const f of faces) { for (const [b, g] of f.bands) { const c = css(color(pal, (b + 0.5) / lv.n), f.m); D.path(g, { fill: c, stroke: c, w: 0.5, close: true }); } if (o.mesh !== false) D.path([f.q], { stroke: 'rgba(15,23,42,0.22)', w: 0.5, close: true }); }
    }
    // Eksenler: önde kalan kenarlarda
    const fc = cs[near]; const yE = fc[1]; const xE = fc[0]; const tick = (a, b, sgn, tx, al) => { const q = S(...a); const e = S(...b); const dx = e[0] - q[0]; const dy = e[1] - q[1]; const l = Math.hypot(dx, dy) || 1; D.line([q[0], q[1]], [q[0] + (dx / l) * 5, q[1] + (dy / l) * 5], MUTED, 1); D.text(tx, q[0] + (dx / l) * 15, q[1] + (dy / l) * 15, { a: al, size: 10.5 }); };
    const tw0 = small ? s * 0.9 : B.w * 0.55; const Tx = axisTicks(ax, ax.lo, ax.hi, tw0); const Ty = axisTicks(ay, ay.lo, ay.hi, tw0); for (const v of Tx.at) tick([nx(v), yE, zf], [nx(v), yE * 1.2, zf], 1, fmt(v, Tx.step), 'middle'); for (const v of Ty.at) tick([xE, ny(v), zf], [xE * 1.2, ny(v), zf], 1, fmt(v, Ty.step), 'middle');
    const names = []; const name = (a, b, t) => { const q = S(...a); const e = S(...b); const dx = e[0] - q[0]; const dy = e[1] - q[1]; const l = Math.hypot(dx, dy) || 1; const tw = t.length * 6.4 + 8; const X = q[0] + (dx / l) * (small ? 32 : 44); const Y = q[1] + (dy / l) * (small ? 30 : 40); names.push([X - tw / 2, Y - 9, tw, 18]); D.text(t, X, Y, { size: 12, c: INK }); }; name([0, yE, zf], [0, yE * 1.3, zf], label(ax)); name([xE, 0, zf], [xE * 1.3, 0, zf], label(ay));
    if (!flat) { const side = [(far + 1) % 4, (far + 3) % 4].map((n) => [n, S(...cs[n], 0)[0]]).sort((a, b) => a[1] - b[1])[0][0]; const c = cs[side]; for (const v of Tz.at) { const q = S(...c, zs(v)); D.line([q[0], q[1]], [q[0] - 5, q[1]], MUTED, 1); D.text(fmt(v, Tz.step), q[0] - 8, q[1], { a: 'end', size: 10.5 }); } const a = S(...c, -Hz); const b = S(...c, Hz); D.line([a[0], a[1]], [b[0], b[1]], MUTED, 1); if (!small) D.text(`${tr('Serbest enerji')} (${unitOf(o).name})`, a[0] - 38, (a[1] + b[1]) / 2, { rot: -90, size: 12, c: INK }); }
    const vAt = (c) => r.F[c] * k;
    if (p.path) for (const q of Array.isArray(p.path[0][0]) ? p.path : [p.path]) for (const sg of splitPath(q, r.axes)) { const val = (z) => { const i = Math.max(0, Math.min(ax.n - 1, Math.floor((z[0] - ax.lo) / ax.width))); const j = Math.max(0, Math.min(ay.n - 1, Math.floor((z[1] - ay.lo) / ay.width))); return vAt(i * ay.n + j); }; const l = sg.map((z) => { const v = val(z); const e = pt(z[0], z[1], Number.isFinite(v) ? v : 0); return [e[0], e[1] - 1.5]; }); D.path([l], { stroke: '#fff', w: 3.6, alpha: 0.8 }); D.path([l], { stroke: PATH, w: 1.8 }); }
    if (!flat && o.labels !== false && r.basins) r.basins.slice(0, o.maxLabels || 6).forEach((b, n) => { const q = pt(b.at[0], b.at[1], b.F * k); const t = S(nx(b.at[0]), ny(b.at[1]), Hz); const y = t[1] - 16 - (n % 2) * 15; D.arrow([q[0], y + 9], [q[0], q[1]], INK, 1.2, 7); D.text(small ? b.name : `${o.names !== false ? `${b.name}: ` : ''}ΔG = ${fmt(b.dG == null ? b.F * k : b.dG * k, 0.01)}`, q[0], y, { size: 11.5, bold: true, c: INK, halo: 'rgba(255,255,255,0.9)' }); });
    for (const [q, c] of [[p.selected, PATH], [p.frame, '#f59e0b']]) if (q) { const i = Math.floor((q[0] - ax.lo) / ax.width); const j = Math.floor((q[1] - ay.lo) / ay.width); const v = i >= 0 && j >= 0 && i < ax.n && j < ay.n ? vAt(i * ay.n + j) : NaN; const e = pt(q[0], q[1], Number.isFinite(v) ? v : 0); D.dot(e[0], e[1], 5, c, '#fff', 1.6); }
    const pick = (sx, sy) => { let best = null; for (let i = 0; i < ax.n; i++) for (let j = 0; j < ay.n; j++) { const v = vAt(i * ay.n + j); if (Number.isNaN(v)) continue; const e = pt(ax.centers[i], ay.centers[j], v); const d = Math.hypot(e[0] - sx, e[1] - sy) - 4 * e[2]; if (Math.hypot(e[0] - sx, e[1] - sy) < 14 && (!best || d < best.d)) best = { d, at: [ax.centers[i], ay.centers[j]], cell: i * ay.n + j }; } return best; };
    return { pick, pt, S, nx, ny, zf, s, R: B, names };
  }
  /** Çok sık ızgarada 3B çizim için seyreltme (yalnız görüntü; değerler ve seçim özgün ızgaradan). */
  function thin(r, st) { const ax = r.axes.map((a) => { const c = []; for (let i = Math.floor(st / 2); i < a.n; i += st) c.push(a.centers[i]); return { ...a, centers: c, n: c.length, width: a.width * st }; }); const F = new Float64Array(ax[0].n * ax[1].n); let q = 0; for (let i = Math.floor(st / 2); i < r.axes[0].n; i += st) for (let j = Math.floor(st / 2); j < r.axes[1].n; j += st) F[q++] = r.F[i * r.axes[1].n + j]; return { ...r, axes: ax, F }; }
  function buildSurface(o, w, h) {
    const D = new List(); const pal = o.palette || 'yayin'; const cap = caption(D, o, w, h); const lv = levelsFor(topOf(o), o.levels || 12); const bar = 66; const P = o.panels; const G = grid(P.length, w - bar, h - cap, 1.15); const hits = []; const many = P.length > 1;
    P.forEach((p, i) => { const B = { x: (i % G.c) * G.pw, y: Math.floor(i / G.c) * G.ph + (p.title || many ? 14 : 0), w: G.pw, h: G.ph - (p.title || many ? 14 : 0) }; const m = surfacePanel(D, p, many ? { ...o, labels: o.labels && G.pw > 380 } : o, lv, B, pal); if (p.title || many) D.text(`${many && o.letters !== false ? `${LET[i]}   ` : ''}${p.title || ''}`, B.x + 14, B.y + 4, { a: 'start', size: 13, bold: true, c: INK }); hits.push({ i, ...m }); });
    const bh = Math.min(h - cap - 70, 340); colorbar(D, o, lv, w - bar + 12, Math.max(34, (h - cap - bh) / 2), bh, pal);
    return { cmds: D.c, hits, levels: lv };
  }

  /* ---------- 1B profil ---------- */
  function buildProfile(o, w, h) {
    const D = new List(); const k = unitOf(o).k; const cap = caption(D, o, w, h); const P = o.panels; const ax = P[0].r.axes[0]; let top = o.max || 0; if (!o.max) for (const p of P) { for (let i = 0; i < p.r.F.length; i++) { const v = p.r.F[i] * k; if (v > top) top = v; } } const T = ticks(0, top * 1.1 || 1, Math.max(3, Math.floor(h / 60))); const ymax = Math.max(top * 1.12, 0.1); const strip = o.density !== false ? Math.min(70, h * 0.17) : 0; const R = { x: 62, y: 26, w: w - 84, h: h - cap - 26 - 44 - strip }; const V = o.zoomTo ? o.zoomTo.x : [ax.lo, ax.hi]; const S = (x, v) => [R.x + ((x - V[0]) / (V[1] - V[0])) * R.w, R.y + R.h - (v / ymax) * R.h]; const Tx = axisTicks(ax, V[0], V[1], R.w);
    for (const v of T.at) { const s = S(V[0], v); D.line(s, [R.x + R.w, s[1]], '#e2e8f0', 1); D.text(fmt(v, T.step), R.x - 7, s[1], { a: 'end' }); } for (const v of Tx.at) { const s = S(v, 0); D.line([s[0], R.y + R.h + strip], [s[0], R.y + R.h + strip + 4], INK, 1); D.text(fmt(v, Tx.step), s[0], R.y + R.h + strip + 13); }
    D.clip(R.x, R.y - 20, R.w, R.h + strip + 20); const pal = o.colors || ['#1d4ed8', '#d97706', '#0f766e', '#be185d', '#6d28d9', '#475569'];
    P.forEach((p, n) => {
      const r = p.r; const c = p.color || pal[n % pal.length]; const a = r.axes[0]; const runs = []; let run = null; for (let i = 0; i < a.n; i++) { if (Number.isNaN(r.F[i])) { run = null; continue; } if (!run) runs.push(run = []); run.push(i); }
      if (P.length === 1 && r.label) { let b0 = -2; let s0 = 0; for (let i = 0; i <= a.n; i++) { const b = i < a.n ? r.label[i] : -3; if (b !== b0) { if (b0 >= 0) { const x = S(a.lo + s0 * a.width, 0)[0]; const e = S(a.lo + i * a.width, 0)[0]; D.path([[[x, R.y], [e, R.y], [e, R.y + R.h], [x, R.y + R.h]]], { fill: b0 % 2 ? '#f1f5f9' : '#e8eef7', alpha: 0.75, close: true }); } b0 = b; s0 = i; } } }
      const sd = r.boot && r.boot.sd; if (sd) for (const q of runs) { const u = q.filter((i) => !Number.isNaN(sd[i])); if (u.length > 1) D.path([[...u.map((i) => S(a.centers[i], (r.F[i] + 1.96 * sd[i]) * k)), ...u.slice().reverse().map((i) => S(a.centers[i], Math.max(0, r.F[i] - 1.96 * sd[i]) * k))]], { fill: c, alpha: 0.18, close: true }); }
      D.path(runs.filter((q) => q.length > 1).map((q) => q.map((i) => S(a.centers[i], r.F[i] * k))), { stroke: c, w: 2.2 }); for (const q of runs) if (q.length === 1) { const s = S(a.centers[q[0]], r.F[q[0]] * k); D.dot(s[0], s[1], 2, c, c); }
      if (strip && r.P) { let m = 0; for (const v of r.P) if (v > m) m = v; const y0 = R.y + R.h + strip; const g = []; for (let i = 0; i < a.n; i++) if (r.P[i] > 0) { const x = S(a.lo + i * a.width, 0)[0]; const e = S(a.lo + (i + 1) * a.width, 0)[0]; const H = (r.P[i] / m) * (strip - 12); g.push([[x, y0], [x, y0 - H], [e, y0 - H], [e, y0]]); } D.path(g, { fill: c, alpha: P.length > 1 ? 0.25 : 0.4, close: true }); }
      if (P.length === 1 && r.basins) {
        for (const q of (o.barriers === false ? [] : (r.pairs || []).filter((z) => z.barrier != null && Math.abs(z.a - z.b) >= 1).slice(0, 3))) { const A1 = r.basins[q.a]; const B1 = r.basins[q.b]; const t = S(q.top[0], (A1.F + q.barrier) * k); const u = S(q.top[0], A1.F * k); void B1; D.line([S(A1.at[0], 0)[0], u[1]], u, '#94a3b8', 1, [3, 3]); D.arrow(u, t, PATH, 1.3, 7); D.arrow(t, u, PATH, 1.3, 7); D.text(`${tr('engel')} ${A1.name}→${r.basins[q.b].name} = ${fmt(q.barrier * k, 0.1)}`, t[0], t[1] - 11, { size: 11, c: PATH, halo: 'rgba(255,255,255,0.9)' }); }
        for (const b of r.basins) { const s = S(b.at[0], b.F * k); D.dot(s[0], s[1], 4, '#fff', INK, 1.6); D.text(b.name, s[0], s[1] + (s[1] > R.y + R.h - 20 ? -13 : 14), { size: 13, bold: true, c: INK, halo: 'rgba(255,255,255,0.9)' }); }
      }
      for (const [q, e] of [[p.selected, PATH], [p.frame, '#f59e0b']]) if (q) { const x = S(q[0], 0)[0]; D.line([x, R.y], [x, R.y + R.h + strip], e, 1.4, [5, 3]); }
    });
    D.end(); D.path([[[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h + strip], [R.x, R.y + R.h + strip]]], { stroke: INK, w: 1, close: true }); if (strip) { D.line([R.x, R.y + R.h], [R.x + R.w, R.y + R.h], '#94a3b8', 1); D.text(tr('Olasılık yoğunluğu'), R.x + 6, R.y + R.h + 10, { a: 'start', size: 10 }); }
    D.text(label(ax), R.x + R.w / 2, R.y + R.h + strip + 31, { size: 12, c: INK }); D.text(`${tr('Serbest enerji')} (${unitOf(o).name})`, 16, R.y + R.h / 2, { rot: -90, size: 12, c: INK });
    if (P.length > 1) legend(D, P.map((p, n) => [p.title, p.color || pal[n % pal.length]]), R.x + 8, R.y - 14, R.w);
    return { cmds: D.c, hits: [{ i: 0, R: { x: R.x, y: R.y, w: R.w, h: R.h + strip }, inv: (sx) => [V[0] + ((sx - R.x) / R.w) * (V[1] - V[0])], view: { x: V } }] };
  }
  function legend(D, L, x, y, w) { let u = x; for (const [s, c] of L) { const n = String(s || '').length * 6.3 + 30; if (u + n > x + w && u > x) { u = x; y += 15; } D.line([u, y], [u + 16, y], c, 3); D.text(s, u + 21, y, { a: 'start', size: 11.5, c: INK }); u += n; } return y; }

  /* ---------- yapılı şekiller ---------- */
  function card(D, c, x, y, w, h, o) {
    D.box(x, y, w, h, { fill: '#fff', stroke: '#cbd5e1', r: 8 }); const ih = h - 38; if (c.image) { const s = Math.min((w - 8) / (c.iw || 1), ih / (c.ih || 1)); const a = (c.iw || 1) * s; const b = (c.ih || 1) * s; D.image(c.image, x + (w - a) / 2, y + 4 + (ih - b) / 2, a, b); } else D.text(c.note || tr('yapı yok'), x + w / 2, y + ih / 2, { size: 10 });
    D.text(c.title, x + w / 2, y + h - 25, { size: 13, bold: true, c: INK }); D.text(c.sub || '', x + w / 2, y + h - 10, { size: 10.5 }); void o;
  }
  /** Harita ortada, temsilci yapılar iki yanda; kılavuz çizgileri minimumlara gider. */
  function buildAtlas(o, w, h) {
    const C = o.cards || []; const D = new List(); const cap = caption(D, o, w, h); const pal = o.palette || 'yayin'; const lv = levelsFor(topOf(o), o.levels || 12); const p = o.panels[0]; const r = p.r; const cw = Math.min(190, w * 0.19); const mid = (r.axes[0].lo + r.axes[0].hi) / 2; const order = C.map((c, i) => ({ c, i, b: r.basins[c.basin] })).filter((q) => q.b).sort((a, b) => a.b.at[0] - b.b.at[0]); const nl = Math.ceil(order.length / 2); void mid; const left = order.slice(0, nl).sort((a, b) => b.b.at[1] - a.b.at[1]); const right = order.slice(nl).sort((a, b) => b.b.at[1] - a.b.at[1]);
    const area = { x: cw + 20, w: w - 2 * cw - 40 }; let pw = area.w - 62 - 58; let ph = h - cap - 74; if (pw > ph * 1.35) pw = ph * 1.35; if (ph > pw * 1.2) ph = pw * 1.2; const R = { x: area.x + 56 + (area.w - 114 - pw) / 2, y: 20 + (h - cap - 74 - ph) / 2, w: pw, h: ph }; const m = mapPanel(D, p, o, lv, R, pal); colorbar(D, o, lv, R.x + R.w + 14, R.y + 20, Math.max(60, R.h - 30), pal);
    for (const [L, sd] of [[left, 0], [right, 1]]) { const n = L.length; if (!n) continue; const ch = Math.min((h - cap - 16 - 8 * (n - 1)) / n, cw * 1.15); const y0 = (h - cap - n * ch - 8 * (n - 1)) / 2; L.forEach((q, i) => { const x = sd ? w - cw - 8 : 8; const y = y0 + i * (ch + 8); const a = [sd ? x : x + cw, y + ch / 2]; const b = m.S(...q.b.at); D.path([[a, b]], { stroke: '#fff', w: 3, alpha: 0.7 }); D.line(a, b, PATH, 1.3, [5, 4]); card(D, q.c, x, y, cw, ch, o); }); }
    return { cmds: D.c, hits: [{ i: 0, ...m }], levels: lv };
  }
  /** Eğik düzlemde yüzey, üstünde durumların yapıları ve payları; geçişler çift yönlü oklarla. */
  function buildStates(o, w, h) {
    const C = o.cards || []; const D = new List(); const cap = caption(D, o, w, h); const pal = o.palette || 'yayin'; const lv = levelsFor(topOf(o), o.levels || 12); const n = Math.max(1, C.length); const cw = Math.min(200, (w - 90) / n - 10); const ch = Math.min(h * 0.36, cw * 1.12); const B = { x: 10, y: ch + 6, w: w - 84, h: h - cap - ch - 6 }; const p = o.panels[0]; const r = p.r; const m = surfacePanel(D, { ...p, path: null }, { ...o, flat: true, el: o.el == null ? 34 : Math.max(18, o.el), az: o.az == null ? -28 : o.az, floor: false }, lv, B, pal);
    const at = (b) => { const q = m.S(m.nx(b.at[0]), m.ny(b.at[1]), 0); return [q[0], q[1]]; }; for (const b of r.basins) { const l = outline(r, r.F, b, 2 * (r.kT || 2.5)); D.path(l.map((q) => q.map((z) => { const e = m.S(m.nx(z[0]), m.ny(z[1]), 0); return [e[0], e[1]]; })), { stroke: '#fff', w: 1.6, dash: [6, 4] }); }
    const busy = r.basins.map((b) => { const s = at(b); return [s[0] - 12, s[1] - 22, 40, 34]; }).concat(m.names); const clash = (q) => busy.some((z) => q[0] < z[0] + z[2] && z[0] < q[0] + q[2] && q[1] < z[1] + z[3] && z[1] < q[1] + q[3]);
    for (const q of (o.rates || []).filter((z) => r.basins[z.a] && r.basins[z.b]).slice(0, 6)) { const a = at(r.basins[q.a]); const b = at(r.basins[q.b]); const g = Math.atan2(b[1] - a[1], b[0] - a[0]); const nX = -Math.sin(g); const nY = Math.cos(g); const pad = 16; const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const block = r.basins.find((z, n) => { if (n === q.a || n === q.b) return false; const s = at(z); const t = ((s[0] - a[0]) * (b[0] - a[0]) + (s[1] - a[1]) * (b[1] - a[1])) / len ** 2; return t > 0.05 && t < 0.95 && Math.abs((s[0] - a[0]) * nX + (s[1] - a[1]) * nY) < 18; }); const bend = block ? Math.min(60, 0.24 * len) * ((at(block)[0] - a[0]) * nX + (at(block)[1] - a[1]) * nY > 0 ? -1 : 1) : 0; for (const [u, v, s] of [[a, b, 4], [b, a, -4]]) { const e = Math.atan2(v[1] - u[1], v[0] - u[0]); const A1 = [u[0] + pad * Math.cos(e) + nX * s, u[1] + pad * Math.sin(e) + nY * s]; const B1 = [v[0] - pad * Math.cos(e) + nX * s, v[1] - pad * Math.sin(e) + nY * s]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 2 * pad + 6) { if (bend) D.bow(A1, B1, [nX * bend, nY * bend], INK, 1.6, 8); else D.arrow(A1, B1, INK, 1.6, 8); } } const bw = Math.max(...q.text.map((t) => t.length)) * 5.9 + 6; const bh = q.text.length * 13 + 2; let box = null; for (const d of [10, 26, 42, 58, 76, 96]) { for (const t of [0.5, 0.62, 0.38, 0.75, 0.25]) { for (const s of [1, -1]) { const w4 = 2 * t * (1 - t); const x = a[0] + (b[0] - a[0]) * t + nX * bend * w4; const y = a[1] + (b[1] - a[1]) * t + nY * bend * w4; const z = [x - bw / 2, s > 0 ? y + d : y - d - bh, bw, bh]; if (!box && !clash(z)) box = z; } } } box = box || [(a[0] + b[0] - bw) / 2, (a[1] + b[1]) / 2 + 10, bw, bh]; busy.push(box); D.box(box[0], box[1], bw, bh, { fill: 'rgba(255,255,255,0.88)', stroke: '#cbd5e1', r: 4 }); q.text.forEach((t, i) => D.text(t, box[0] + bw / 2, box[1] + 8 + i * 13, { size: 10.5, c: INK })); }
    const L = C.map((c) => ({ c, b: r.basins[c.basin] })).filter((q) => q.b).map((q) => ({ ...q, s: at(q.b) })).sort((a, b) => a.s[0] - b.s[0]); const tot = L.length * (cw + 10) - 10; L.forEach((q, i) => { const x = Math.max(6, (w - 70 - tot) / 2) + i * (cw + 10); D.line([x + cw / 2, ch + 2], q.s, PATH, 1.4, [5, 4]); });
    for (const q of L) { D.dot(q.s[0], q.s[1], 4, '#fff', INK, 1.6); D.text(q.b.name, q.s[0] + 9, q.s[1] - 9, { size: 13, bold: true, c: INK, halo: 'rgba(255,255,255,0.9)', a: 'start' }); } L.forEach((q, i) => card(D, q.c, Math.max(6, (w - 70 - tot) / 2) + i * (cw + 10), 4, cw, ch, o));
    const bh = Math.min(h - cap - ch - 60, 260); colorbar(D, o, lv, w - 54, ch + 40, Math.max(50, bh), pal); return { cmds: D.c, hits: [{ i: 0, ...m }], levels: lv };
  }
  /** Koşulların yoğunluk eğrileri üst üste: çizgiler %90, %70, %50 ve %30 kütleyi çevreler; üstte ve sağda tek değişkenli dağılımlar. */
  function buildKde(o, w, h) {
    const D = new List(); const cap = caption(D, o, w, h); const P = o.panels; const [ax, ay] = P[0].r.axes; const pal = o.colors || ['#1d4ed8', '#d97706', '#0f766e', '#be185d', '#6d28d9', '#475569']; const mg = Math.min(90, h * 0.17); const ly = 14; let pw = w - 62 - mg - 20; const ph = h - cap - ly - 14 - mg - 46; if (pw > ph * 1.6) pw = ph * 1.6; const R = { x: 62 + Math.max(0, (w - 62 - mg - 20 - pw) / 2), y: ly + 14 + mg, w: pw, h: ph }; const V = o.zoomTo || { x: [ax.lo, ax.hi], y: [ay.lo, ay.hi] }; const S = (x, y) => [R.x + ((x - V.x[0]) / (V.x[1] - V.x[0])) * R.w, R.y + R.h - ((y - V.y[0]) / (V.y[1] - V.y[0])) * R.h];
    const Tx = axisTicks(ax, ...V.x, R.w); const Ty = axisTicks(ay, ...V.y, R.h); for (const v of Tx.at) { const s = S(v, V.y[0]); D.line([s[0], R.y], s, '#eef2f7', 1); D.line(s, [s[0], s[1] + 4], INK, 1); D.text(fmt(v, Tx.step), s[0], s[1] + 13); } for (const v of Ty.at) { const s = S(V.x[0], v); D.line(s, [R.x + R.w, s[1]], '#eef2f7', 1); D.line(s, [s[0] - 4, s[1]], INK, 1); D.text(fmt(v, Ty.step), s[0] - 7, s[1], { a: 'end' }); }
    D.clip(R.x, R.y, R.w, R.h); P.forEach((p, n) => { const c = p.color || pal[n % pal.length]; const G = p.kde; const v = Array.from(G.p).sort((a, b) => b - a); const tot = v.reduce((a, b) => a + b, 0); const at = []; for (const f of [0.9, 0.7, 0.5, 0.3]) { let s = 0; let i = 0; while (i < v.length && s < f * tot) s += v[i++]; at.push(v[Math.max(0, i - 1)]); } const L = lattice({ axes: [ax, ay] }, G.p); at.forEach((t, i) => { D.path(region(L, t).map((q) => q.map((z) => S(z[0], z[1]))), { fill: c, alpha: 0.1, close: true }); D.path(isoline(L, t).map((q) => q.map((z) => S(z[0], z[1]))), { stroke: c, w: i === 3 ? 2 : 1.3 }); }); });
    D.end(); D.path([[[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]]], { stroke: INK, w: 1, close: true }); marginals(D, P.map((p) => p.curves), R, V, P.map((p, n) => p.color || pal[n % pal.length]), mg); legend(D, P.map((p, n) => [p.title, p.color || pal[n % pal.length]]), R.x, ly, R.w + mg); D.text(label(ax), R.x + R.w / 2, R.y + R.h + 31, { size: 12, c: INK }); D.text(label(ay), R.x - 42, R.y + R.h / 2, { size: 12, c: INK, rot: -90 });
    return { cmds: D.c, hits: [{ i: 0, R, S, inv: (sx, sy) => [V.x[0] + ((sx - R.x) / R.w) * (V.x[1] - V.x[0]), V.y[0] + ((R.y + R.h - sy) / R.h) * (V.y[1] - V.y[0])], view: V }] };
  }
  /** Değişken çiftleri: köşegende tek değişkenli profil, altında ikili yüzey; aynı renk ölçeği. o.cells[i][j] = çözümleme, o.names */
  function buildMatrix(o, w, h) {
    const D = new List(); const cap = caption(D, o, w, h); const n = o.names.length; const pal = o.palette || 'yayin'; const k = unitOf(o).k; let top = o.max || 0; if (!o.max) for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (o.cells[i][j]) top = Math.max(top, finiteMax(o.cells[i][j], k)); const lv = levelsFor(top || 1, o.levels || 10); const L = 64; const B = 42; const cw = (w - L - 74) / n; const ch = (h - cap - B - 18) / n; const hits = [];
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
      const r = o.cells[i][j]; const R = { x: L + j * cw, y: 14 + i * ch, w: cw - 12, h: ch - 12 }; const box = [[[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]]]; D.path(box, { fill: '#fff', close: true }); if (!r) { D.text('…', R.x + R.w / 2, R.y + R.h / 2); continue; } const ax = r.axes[0]; const X = (v) => R.x + ((v - ax.lo) / (ax.hi - ax.lo)) * R.w; D.clip(R.x, R.y, R.w, R.h);
      if (i === j) { const m = Math.max(1e-9, finiteMax(r, k)) * 1.1; const Y = (v) => R.y + R.h - (v / m) * (R.h - 6) - 3; const runs = []; let q = null; for (let c = 0; c < ax.n; c++) { if (Number.isNaN(r.F[c])) { q = null; continue; } if (!q) runs.push(q = []); q.push([X(ax.centers[c]), Y(r.F[c] * k)]); } D.path(runs.filter((z) => z.length > 1), { stroke: '#1d4ed8', w: 1.8 }); } else { const ay = r.axes[1]; const Y = (v) => R.y + R.h - ((v - ay.lo) / (ay.hi - ay.lo)) * R.h; fillMap(D, r, r.F, o, lv, (x, y) => [X(x), Y(y)], pal, { lines: o.isolines !== false }); hits.push({ i, j, R, pair: [j, i] }); }
      D.end(); D.path(box, { stroke: o.on && o.on[0] === j && o.on[1] === i ? PATH : INK, w: o.on && o.on[0] === j && o.on[1] === i ? 2 : 0.9, close: true });
      if (i === n - 1) { const T = axisTicks(ax, ax.lo, ax.hi, R.w); for (const v of T.at) { D.line([X(v), R.y + R.h], [X(v), R.y + R.h + 3], INK, 1); D.text(fmt(v, T.step), X(v), R.y + R.h + 12, { size: 9.5, a: X(v) > R.x + R.w - 4 ? 'end' : X(v) < R.x + 4 ? 'start' : 'middle' }); } D.text(o.names[j], R.x + R.w / 2, R.y + R.h + 28, { size: 11, c: INK }); }
      if (j === 0 && i > 0) { const ay = r.axes[1]; const T = axisTicks(ay, ay.lo, ay.hi, R.h); for (const v of T.at) { const y = R.y + R.h - ((v - ay.lo) / (ay.hi - ay.lo)) * R.h; D.line([R.x - 3, y], [R.x, y], INK, 1); D.text(fmt(v, T.step), R.x - 6, y, { a: 'end', size: 9.5 }); } } if (j === 0) D.text(o.names[i], 12, R.y + R.h / 2, { rot: -90, size: 11, c: INK });
    }
    colorbar(D, o, lv, w - 54, 34, Math.min(h - cap - 90, 300), pal); return { cmds: D.c, hits, levels: lv, matrix: true };
  }
  const STATE = ['#1d4ed8', '#d97706', '#0f766e', '#be185d', '#6d28d9', '#a16207', '#0e7490', '#4d7c0f'];
  /** Kare dizisi: her değişken bir şerit; noktalar havza rengindedir, dikey çizgi gösterilen kare. */
  function buildSeries(o, w, h) {
    const D = new List(); const S = o.series; const n = S.cvs[0].values.length; const k = S.cvs.length; const L = 62; const R = { x: L, w: w - L - 10 }; const B = 18; const H = (h - B - 4) / k; const X = (t) => R.x + ((t + 0.5) / n) * R.w; const st = Math.max(1, Math.ceil(n / Math.max(600, R.w * 2.2)));
    S.cvs.forEach((c, q) => {
      const y0 = 2 + q * H; let lo = Infinity; let hi = -Infinity; if (c.periodic) [lo, hi] = c.periodic; else { for (const v of c.values) { if (v < lo) lo = v; if (v > hi) hi = v; } } if (!(hi > lo)) hi = lo + 1; const Y = (v) => y0 + H - 6 - ((v - lo) / (hi - lo)) * (H - 10); D.path([[[R.x, y0], [R.x + R.w, y0], [R.x + R.w, y0 + H - 3], [R.x, y0 + H - 3]]], { fill: '#fff', stroke: GRID, w: 1, close: true });
      const by = new Map(); for (let t = 0; t < n; t += st) { const g = S.state ? S.state[t] : 0; if (!by.has(g)) by.set(g, []); by.get(g).push([X(t), Y(c.values[t])]); } for (const [g, p] of by) D.c.push({ t: 'dots', p, r: 0.9, fill: g < 0 ? '#cbd5e1' : STATE[g % STATE.length] });
      const T = ticks(lo, hi, Math.max(2, Math.floor(H / 20))); for (const v of T.at) if (Y(v) > y0 + 4 && Y(v) < y0 + H - 6) D.text(fmt(v, T.step), R.x - 5, Y(v), { a: 'end', size: 9.5 }); D.text(c.short || c.label, 8, y0 + H / 2, { rot: -90, size: 10, c: INK });
    });
    for (const a of S.starts || []) if (a) D.line([X(a - 0.5), 2], [X(a - 0.5), h - B - 3], '#0f172a', 1, [3, 3]); const tv = (t) => (S.time ? S.time[Math.max(0, Math.min(n - 1, t))] : S.frames[Math.max(0, Math.min(n - 1, t))] + 1); const one = (S.starts || [0]).length <= 1; const m = Math.max(3, Math.floor(R.w / 110)); for (let i = 0; i <= m; i++) { const t = Math.round((i / m) * (n - 1)); const v = S.time && one ? tv(t) : S.frames[t] + 1; D.text(Number(v).toLocaleString(LOC(), { maximumFractionDigits: 1 }), X(t), h - 9, { size: 9.5, a: i === 0 ? 'start' : i === m ? 'end' : 'middle' }); } D.text(S.time && one ? 'ps' : tr('kare'), 8, h - 9, { a: 'start', size: 9.5 });
    if (o.at != null && o.at >= 0) { D.line([X(o.at), 2], [X(o.at), h - B - 3], PATH, 1.4); }
    return { cmds: D.c, hits: [{ i: 0, R: { x: R.x, y: 0, w: R.w, h }, frame: (x) => Math.max(0, Math.min(n - 1, Math.round(((x - R.x) / R.w) * n - 0.5))) }] };
  }
  const KINDS = { matrix: buildMatrix, series: buildSeries, map: buildMap, surface: buildSurface, profile: buildProfile, atlas: buildAtlas, states: buildStates, kde: buildKde };
  function build(kind, o, w, h) { return KINDS[kind]({ ...o, unit: unitOf(o) }, w, h); }

  /* ---------- çıktı ---------- */
  const FONT = '"IBM Plex Sans", "Segoe UI", system-ui, sans-serif';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function svg(cmds, w, h, bg = '#fff') {
    const f = (v) => (Math.round(v * 10) / 10).toString(); const out = [`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="IBM Plex Sans, Segoe UI, Arial, sans-serif">`]; let id = 0; if (bg) out.push(`<rect width="100%" height="100%" fill="${bg}"/>`);
    for (const c of cmds) {
      const al = c.alpha != null ? ` opacity="${c.alpha}"` : '';
      if (c.t === 'path') out.push(`<path d="${c.d.map((p) => `M${p.map((q) => `${f(q[0])} ${f(q[1])}`).join('L')}${c.close ? 'Z' : ''}`).join('')}" fill="${c.fill || 'none'}"${c.stroke ? ` stroke="${c.stroke}" stroke-width="${c.w || 1}" stroke-linejoin="round"${c.dash ? ` stroke-dasharray="${c.dash.join(' ')}"` : ''}` : ''}${al}/>`);
      else if (c.t === 'text') out.push(`<text x="${f(c.x)}" y="${f(c.y)}" font-size="${c.size}" fill="${c.c}" text-anchor="${c.a}" dominant-baseline="central"${c.bold ? ' font-weight="600"' : ''}${c.rot ? ` transform="rotate(${c.rot} ${f(c.x)} ${f(c.y)})"` : ''}${c.halo ? ` stroke="${c.halo}" stroke-width="3" paint-order="stroke" stroke-linejoin="round"` : ''}>${esc(c.s)}</text>`);
      else if (c.t === 'dot') out.push(`<circle cx="${f(c.x)}" cy="${f(c.y)}" r="${c.r}" fill="${c.fill}" stroke="${c.stroke}" stroke-width="${c.w}"/>`);
      else if (c.t === 'dots') out.push(`<path d="${c.p.map((q) => `M${f(q[0] - c.r)} ${f(q[1])}h${2 * c.r}`).join('')}" stroke="${c.fill}" stroke-width="${2 * c.r}" fill="none"/>`);
      else if (c.t === 'clip') { id++; out.push(`<clipPath id="c${id}"><rect x="${f(c.x)}" y="${f(c.y)}" width="${f(c.w)}" height="${f(c.h)}"/></clipPath><g clip-path="url(#c${id})">`); } else if (c.t === 'end') out.push('</g>');
      else if (c.t === 'box') out.push(`<rect x="${f(c.x)}" y="${f(c.y)}" width="${f(c.w)}" height="${f(c.h)}" rx="${c.r || 0}" fill="${c.fill}" stroke="${c.stroke}"/>`);
      else if (c.t === 'image') out.push(`<image x="${f(c.x)}" y="${f(c.y)}" width="${f(c.w)}" height="${f(c.h)}" href="${esc(c.href)}"/>`);
    }
    return `${out.join('\n')}\n</svg>`;
  }
  function paint(g, cmds, images) {
    g.lineJoin = 'round'; g.textBaseline = 'middle';
    for (const c of cmds) {
      if (c.alpha != null) g.globalAlpha = c.alpha;
      if (c.t === 'path') { g.beginPath(); for (const p of c.d) { for (let i = 0; i < p.length; i++) if (i) g.lineTo(p[i][0], p[i][1]); else g.moveTo(p[i][0], p[i][1]); if (c.close) g.closePath(); } if (c.fill) { g.fillStyle = c.fill; g.fill(); } if (c.stroke) { g.strokeStyle = c.stroke; g.lineWidth = c.w || 1; g.setLineDash(c.dash || []); g.stroke(); if (c.dash) g.setLineDash([]); } } else if (c.t === 'text') {
        g.font = `${c.bold ? '600 ' : ''}${c.size}px ${FONT}`; g.textAlign = c.a === 'end' ? 'right' : c.a === 'start' ? 'left' : 'center'; if (c.rot) { g.save(); g.translate(c.x, c.y); g.rotate((c.rot * Math.PI) / 180); } const x = c.rot ? 0 : c.x; const y = c.rot ? 0 : c.y; if (c.halo) { g.strokeStyle = c.halo; g.lineWidth = 3; g.strokeText(c.s, x, y); } g.fillStyle = c.c; g.fillText(c.s, x, y); if (c.rot) g.restore();
      } else if (c.t === 'dot') { g.beginPath(); g.arc(c.x, c.y, c.r, 0, 2 * Math.PI); g.fillStyle = c.fill; g.fill(); g.strokeStyle = c.stroke; g.lineWidth = c.w; g.stroke(); } else if (c.t === 'dots') { g.fillStyle = c.fill; for (const q of c.p) g.fillRect(q[0] - c.r, q[1] - c.r, 2 * c.r, 2 * c.r); } else if (c.t === 'clip') { g.save(); g.beginPath(); g.rect(c.x, c.y, c.w, c.h); g.clip(); } else if (c.t === 'end') g.restore(); else if (c.t === 'box') { g.beginPath(); if (g.roundRect) g.roundRect(c.x, c.y, c.w, c.h, c.r || 0); else g.rect(c.x, c.y, c.w, c.h); g.fillStyle = c.fill; g.fill(); g.strokeStyle = c.stroke; g.lineWidth = 1; g.stroke(); } else if (c.t === 'image') { const im = images && images.get(c.href); if (im && im.complete && im.naturalWidth) g.drawImage(im, c.x, c.y, c.w, c.h); }
      if (c.alpha != null) g.globalAlpha = 1;
    }
  }

  /* ---------- etkileşimli bileşen ---------- */
  function create(container, opts) {
    const doc = container.ownerDocument; const wrap = doc.createElement('div'); wrap.className = 'fel-figure'; const cv = doc.createElement('canvas'); cv.tabIndex = 0; cv.setAttribute('role', 'img'); const tip = doc.createElement('div'); tip.className = 'fel-tip'; tip.hidden = true; tip.dataset.noi18n = ''; wrap.append(cv, tip); container.append(wrap);
    let o = { ...opts }; let last = null; let drag = null; let raf = 0; const images = new Map();
    const dims = () => [Math.max(200, wrap.clientWidth || 600), Math.max(o.kind === 'series' ? 64 : 160, wrap.clientHeight || 420)];
    const is3D = () => o.kind === 'surface' || o.kind === 'states';
    function draw() {
      raf = 0; const [w, h] = dims(); const dpr = Math.min(3, root.devicePixelRatio || 1); if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = `${w}px`; cv.style.height = `${h}px`; }
      const g = cv.getContext('2d'); if (!g || !(o.series || o.cells2 || (o.names && o.cells) || (o.panels && o.panels.length))) { last = null; if (g) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); } return; }
      last = build(o.kind, o, w, h); for (const c of last.cmds) if (c.t === 'image' && !images.has(c.href)) { const im = new root.Image(); im.onload = () => queue(); im.src = c.href; images.set(c.href, im); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); paint(g, last.cmds, images); cv.setAttribute('aria-label', o.ariaLabel || 'Serbest enerji grafiği');
    }
    const queue = () => { if (!raf) raf = root.requestAnimationFrame ? root.requestAnimationFrame(draw) : (draw(), 0); };
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; const inR = (R, x, y) => x >= R.x && x <= R.x + R.w && y >= R.y && y <= R.y + R.h;
    function locate(x, y) {
      if (!last) return null; const H = last.hits.find((q) => inR(q.R, x, y)); if (!H) return null; if (H.frame) return { t: H.frame(x) }; if (H.pair) return { pair: H.pair }; const r = o.panels[H.i].r; if (H.pick) { const q = H.pick(x, y); return q ? { panel: H.i, at: q.at, cell: q.cell, F: r.F[q.cell] } : null; }
      const at = H.inv(x, y); const ix = r.axes.map((a, d) => { let v = at[d]; if (a.period) v -= a.period * Math.floor((v - a.lo) / a.period); return Math.floor((v - a.lo) / a.width); }); if (ix.some((v, d) => v < 0 || v >= r.axes[d].n)) return null; const cell = r.axes.length === 2 ? ix[0] * r.axes[1].n + ix[1] : ix[0]; return { panel: H.i, at, cell, F: r.F[cell] };
    }
    function hover(e) {
      const [x, y] = pos(e); const q = locate(x, y); tip.hidden = !q || !!q.pair; if (!q || q.pair) return; if (q.t != null) { tip.textContent = `${tr('kare')} ${o.series.frames[q.t] + 1}${o.series.time ? ` · ${fmt(o.series.time[q.t], 0.1)} ps` : ''} · ${o.series.cvs.map((c) => `${c.label} ${fmt(c.values[q.t], 0.01)}`).join(' · ')}`; tip.style.left = `${Math.max(4, Math.min(dims()[0] - tip.offsetWidth - 6, x + 12))}px`; tip.style.top = '4px'; return; } const r = o.panels[q.panel].r; const k = unitOf(o).k; const L = r.axes.map((a, d) => `${tr(a.label)} ${fmt(q.at[d], a.width)}${a.unit ? ` ${a.unit}` : ''}`); L.push(Number.isNaN(q.F) ? tr('örneklenmedi') : o.what ? `${o.what} ${fmt(q.F * k - (o.offset || 0), 0.01)} ${unitOf(o).name}` : o.density ? `p = ${Number(r.P[q.cell]).toExponential(2)}` : `F = ${fmt(q.F * k, 0.01)} ${unitOf(o).name}`); if (r.N) L.push(`${Math.round(r.N[q.cell])} ${tr('kare')}`); if (!o.what && r.boot && r.boot.sd && !Number.isNaN(r.boot.sd[q.cell]) && !Number.isNaN(q.F)) L.push(`± ${fmt(1.96 * r.boot.sd[q.cell] * k, 0.01)} (%95)`);
      tip.textContent = L.join(' · '); const [w] = dims(); tip.style.left = `${Math.max(4, Math.min(w - tip.offsetWidth - 6, x + 14))}px`; tip.style.top = `${Math.max(4, y - 34)}px`;
    }
    const full = () => { const r = o.panels[0].r; return { x: [r.axes[0].lo, r.axes[0].hi], y: r.axes[1] ? [r.axes[1].lo, r.axes[1].hi] : [0, 1] }; };
    const clampV = (v) => { const f = full(); const q = (a, b) => { const s = Math.min(a[1] - a[0], b[1] - b[0]); let lo = Math.max(b[0], a[0]); if (lo + s > b[1]) lo = b[1] - s; return [lo, lo + s]; }; return { x: q(v.x, f.x), y: q(v.y, f.y) }; };
    cv.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; drag = { x: e.clientX, y: e.clientY, az: o.az == null ? (o.kind === 'states' ? -28 : -37) : o.az, el: o.el == null ? (o.kind === 'states' ? 34 : 27) : o.el, V: o.zoomTo, moved: false }; try { cv.setPointerCapture(e.pointerId); } catch { /* sentetik olay */ } });
    cv.addEventListener('pointermove', (e) => {
      if (!drag) { hover(e); return; } if (o.kind === 'series') { const q = locate(...pos(e)); if (q && o.onPick) o.onPick(q); return; } const dx = e.clientX - drag.x; const dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 3) drag.moved = true; if (!drag.moved) return; tip.hidden = true;
      if (is3D()) { o.az = drag.az - dx * 0.45; o.el = Math.max(5, Math.min(89, drag.el + dy * 0.4)); queue(); } else if (drag.V && last) { const H = last.hits[0]; const sx = ((drag.V.x[1] - drag.V.x[0]) * dx) / H.R.w; const sy = ((drag.V.y[1] - drag.V.y[0]) * dy) / H.R.h; o.zoomTo = clampV({ x: drag.V.x.map((v) => v - sx), y: drag.V.y.map((v) => v + sy) }); queue(); }
    });
    const up = (e) => { if (!drag) return; const d = drag; drag = null; if (d.moved) { if (o.onView) o.onView({ az: o.az, el: o.el, zoom: o.zoom }); return; } if (e.type === 'pointercancel') return; const q = locate(...pos(e)); if (q && o.onPick) o.onPick(q); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { tip.hidden = true; }); cv.addEventListener('dblclick', () => { o.az = null; o.el = null; o.zoom = 1; o.zoomTo = null; queue(); });
    cv.addEventListener('wheel', (e) => { if (o.kind === 'series' || o.kind === 'matrix') return; e.preventDefault(); const f = Math.exp(e.deltaY * 0.0013); if (o.kind === 'series' || o.kind === 'matrix') return; if (is3D()) { o.zoom = Math.max(0.5, Math.min(4, (o.zoom || 1) / f)); queue(); return; } const [x, y] = pos(e); const H = last && last.hits.find((q) => inR(q.R, x, y)); if (!H || !H.inv) return; const at = H.inv(x, y); const F = full(); const V = o.zoomTo || F; const z = (a, c, b) => { const g = Math.max((b[1] - b[0]) / 40, Math.min(b[1] - b[0], (a[1] - a[0]) * f)); const t = (c - a[0]) / (a[1] - a[0]); return [c - t * g, c + (1 - t) * g]; }; const n = clampV({ x: z(V.x, at[0], F.x), y: at.length > 1 ? z(V.y, at[1], F.y) : F.y }); o.zoomTo = n.x[1] - n.x[0] > 0.999 * (F.x[1] - F.x[0]) ? null : n; queue(); }, { passive: false });
    cv.addEventListener('keydown', (e) => { const d = { ArrowLeft: [6, 0], ArrowRight: [-6, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key]; if (!d || !is3D()) return; e.preventDefault(); o.az = (o.az == null ? -37 : o.az) + d[0]; o.el = Math.max(5, Math.min(89, (o.el == null ? 27 : o.el) + d[1])); queue(); });
    let ro = null; if (root.ResizeObserver) { ro = new root.ResizeObserver(() => queue()); ro.observe(wrap); } draw();
    const size = (w, h) => (w && h ? [w, h] : dims());
    async function ready() { await Promise.all([...images.values()].map((im) => (im.complete ? null : new Promise((r) => { im.onload = r; im.onerror = r; })))); }
    return {
      el: wrap, canvas: cv, update(n) { o = { ...o, ...n }; queue(); }, draw, options: () => o, hits: () => (last ? last.hits : []),
      toSVG(w, h) { const [a, b] = size(w, h); return svg(build(o.kind, o, a, b).cmds, a, b); },
      async toPNG(scale = 3, w, h) { await ready(); const [a, b] = size(w, h); const c = doc.createElement('canvas'); c.width = Math.round(a * scale); c.height = Math.round(b * scale); const g = c.getContext('2d'); g.scale(scale, scale); g.fillStyle = '#fff'; g.fillRect(0, 0, a, b); paint(g, build(o.kind, o, a, b).cmds, images); return c.toDataURL('image/png'); },
      destroy() { if (ro) ro.disconnect(); wrap.remove(); },
    };
  }

  M3D.FelFigure = { STATE, build, create, svg, paint, color, css, PALETTES, levelsFor, lattice, region, isoline, clip, lonely, splitPath, grid };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.FelFigure;
})(typeof window !== 'undefined' ? window : globalThis);
