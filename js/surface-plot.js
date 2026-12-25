/*
 * İki değişkenli veri için döndürülen 3B yüzey grafiği (tuval; ek kitaplık gerektirmez).
 *
 *   const p = M3D.SurfacePlot.create(kapsayıcı, {
 *     x: [], y: [], z: [[…]] (z[i][j] = f(x[i], y[j]); null boşluk), xLabel, yLabel, zLabel,
 *     style: 'fill'|'wire'|'both'|'bars', color(f) → css (0–1), points?, invertZ?, zFormat?, selected?: [i, j], onPick?(i, j), ariaLabel?
 *   });
 *   p.update({...}) · p.view({az, el, zoom}) · p.toPNG(ölçek) · p.toSVG() · p.toCSV() · p.destroy()
 *
 * Sürükleme döndürür, tekerlek yakınlaştırır, çift tık ilk görünüme döner, tıklama en yakın düğümü seçer.
 * Çizim ressam yöntemiyle yapılır: dörtgenler gözden uzaklığa göre arkadan öne sıralanır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const PL = () => M3D.Plot || (typeof require === 'function' ? require('./plot.js') : null);
  const VIEW = { az: -52, el: 28, zoom: 1 };

  /** Ardışık, tek renk tonlu ölçek (açık → koyu mavi). */
  function sequential(f) {
    const a = [222, 235, 247]; const m = [66, 146, 198]; const b = [8, 48, 107];
    const t = Math.max(0, Math.min(1, f));
    const [p, q, u] = t < 0.5 ? [a, m, t * 2] : [m, b, t * 2 - 1];
    return `rgb(${p.map((c, i) => Math.round(c + (q[i] - c) * u)).join(',')})`;
  }

  /** Birim küpteki noktayı ekrana izdüşürür: az (z çevresinde), el (yatay eksende) derece; → [x, y, derinlik]. */
  function project(p, view) {
    const a = (view.az * Math.PI) / 180; const e = (view.el * Math.PI) / 180;
    const x = p[0] * Math.cos(a) - p[1] * Math.sin(a);
    const y = p[0] * Math.sin(a) + p[1] * Math.cos(a);
    const z = p[2];
    // Göz: +y yönünden, el kadar yukarıdan bakar
    return [x, y * Math.sin(e) - z * Math.cos(e), y * Math.cos(e) + z * Math.sin(e)];
  }

  function range(list) {
    let lo = Infinity; let hi = -Infinity;
    for (const v of list) if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
    if (!Number.isFinite(lo)) return [0, 1];
    return lo === hi ? [lo - 0.5, hi + 0.5] : [lo, hi];
  }

  /**
   * Çizim listesi (saf): {quads, bars, axes, nodes} ekran birimlerinde (−1…1 dolayı), arkadan öne sıralı.
   */
  function geometry(o, view) {
    const [x0, x1] = range(o.x); const [y0, y1] = range(o.y);
    const all = o.z.flat().map((v) => (v == null ? NaN : v));
    const [z0, z1] = range(all);
    const H = 0.62;                                         // yükseklik / taban oranı
    const nx = (v) => (2 * (v - x0)) / (x1 - x0) - 1;
    const ny = (v) => (2 * (v - y0)) / (y1 - y0) - 1;
    const nz = (v) => { const f = (v - z0) / (z1 - z0); return H * (2 * (o.invertZ ? 1 - f : f) - 1); };
    const N = o.x.length; const M = o.y.length;
    const P = (i, j) => { const v = o.z[i] && o.z[i][j]; return v == null || !Number.isFinite(v) ? null : [nx(o.x[i]), ny(o.y[j]), nz(v)]; };
    const nodes = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const p = P(i, j);
      if (p) { const q = project(p, view); nodes.push({ i, j, x: q[0], y: q[1], d: q[2], v: o.z[i][j], f: (o.z[i][j] - z0) / (z1 - z0) }); }
    }
    const faces = [];
    const face = (pts, f, i, j, shade = 1) => { const q = pts.map((p) => project(p, view)); faces.push({ pts: q.map((p) => [p[0], p[1]]), d: q.reduce((s, p) => s + p[2], 0) / q.length, f, i, j, shade }); };
    if (o.style === 'bars') {
      const wx = N > 1 ? 0.8 / (N - 1) : 0.5; const wy = M > 1 ? 0.8 / (M - 1) : 0.5;
      const base = o.invertZ ? H : -H;
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
        const p = P(i, j);
        if (!p) continue;
        const f = (o.z[i][j] - z0) / (z1 - z0);
        const [a, b, c, d] = [p[0] - wx, p[0] + wx, p[1] - wy, p[1] + wy];
        const [lo, hi] = [Math.min(base, p[2]), Math.max(base, p[2])];
        const up = p[2];
        face([[a, c, up], [b, c, up], [b, d, up], [a, d, up]], f, i, j, 1);
        face([[a, c, lo], [b, c, lo], [b, c, hi], [a, c, hi]], f, i, j, 0.82);
        face([[a, d, lo], [b, d, lo], [b, d, hi], [a, d, hi]], f, i, j, 0.82);
        face([[a, c, lo], [a, d, lo], [a, d, hi], [a, c, hi]], f, i, j, 0.68);
        face([[b, c, lo], [b, d, lo], [b, d, hi], [b, c, hi]], f, i, j, 0.68);
      }
    } else {
      for (let i = 0; i < N - 1; i++) for (let j = 0; j < M - 1; j++) {
        const c = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
        const v = [o.z[i][j], o.z[i + 1][j], o.z[i + 1][j + 1], o.z[i][j + 1]];
        const ok = c.map((p, k) => (p ? k : -1)).filter((k) => k >= 0);
        if (ok.length < 3) continue;
        const f = ok.reduce((s, k) => s + (v[k] - z0) / (z1 - z0), 0) / ok.length;
        face(ok.map((k) => c[k]), f, i, j);
      }
    }
    faces.sort((a, b) => a.d - b.d);
    // Taban çerçevesi ve gözden uzak köşeye göre dikey eksen
    const zb = -H;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const base = corners.map(([a, b]) => project([a, b, zb], view));
    const front = base.reduce((m, p, k) => (p[2] > base[m][2] ? k : m), 0); // gözün önündeki köşe
    const left = base.reduce((m, p, k) => (p[0] < base[m][0] ? k : m), 0);
    const [cl, cf] = [corners[left], corners[front]];
    const xSide = cf[1]; const ySide = cf[0];                // x ekseni y = xSide kenarında, y ekseni x = ySide kenarında
    return {
      faces, nodes, x: [x0, x1], y: [y0, y1], z: [z0, z1],
      frame: corners.map(([a, b], k) => [project([a, b, zb], view), project([...corners[(k + 1) % 4], zb], view)]),
      xAxis: (v) => project([nx(v), xSide, zb], view), xOut: xSide,
      yAxis: (v) => project([ySide, ny(v), zb], view), yOut: ySide,
      zAxis: (v) => project([cl[0], cl[1], nz(v)], view), H,
      out: (axis, v, d) => (axis === 'x' ? project([nx(v), xSide * (1 + d), zb], view) : project([ySide * (1 + d), ny(v), zb], view)),
    };
  }

  function create(container, opts) {
    const doc = container.ownerDocument;
    const wrap = doc.createElement('div');
    wrap.className = 'plot surface-plot';
    const canvas = doc.createElement('canvas');
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    const tip = doc.createElement('div');
    tip.className = 'plot-tip';
    tip.hidden = true;
    wrap.append(canvas, tip);
    container.append(wrap);
    let o = { style: 'both', ...opts };
    let view = { ...VIEW, ...(opts.view || {}) };
    let last = null;
    let drag = null;
    let hover = null;
    const tr = (s) => (s && M3D.I18N && M3D.I18N.t ? M3D.I18N.t(s) : s);
    const colorOf = () => o.color || sequential;
    const fz = (v) => (o.zFormat ? o.zFormat(v) : PL().fmtNum(v, 2));

    /** Çizim komutları (tuval ve SVG ortak). */
    function scene(w, h) {
      const g = geometry(o, view);
      const barW = 74;
      const k = Math.min((w - barW - 60) / 2.95, (h - 70) / 2.35) * view.zoom;
      const cx = (w - barW) / 2 + 6; const cy = h / 2;
      const S = (p) => [cx + p[0] * k, cy + p[1] * k];
      const cmds = [];
      const line = (a, b, c, lw = 1) => cmds.push({ t: 'line', a: S(a), b: S(b), c, w: lw });
      const text = (s, x, y, a = 'middle', c = '#475569') => cmds.push({ t: 'text', s, x, y, a, c });
      for (const [a, b] of g.frame) line(a, b, '#94a3b8');
      const ticks = (r, n) => PL().niceTicks(r[0], r[1], n);
      const inside = (T, r) => T.ticks.filter((v) => v >= r[0] - 1e-9 && v <= r[1] + 1e-9);
      for (const ax of ['x', 'y']) {
        const T = ticks(g[ax], 4);
        for (const v of inside(T, g[ax])) {
          const a = g[`${ax}Axis`](v); const b = g.out(ax, v, 0.05); const c = S(g.out(ax, v, 0.18));
          line(a, b, '#64748b');
          text(PL().fmtNum(v, PL().decimalsFor(T.step)), c[0], c[1]);
        }
        const m = S(g.out(ax, (g[ax][0] + g[ax][1]) / 2, 0.52));
        text(tr(o[`${ax}Label`]), m[0], m[1], 'middle', '#16202f');
      }
      const Tz = ticks(g.z, 4);
      line(g.zAxis(g.z[0]), g.zAxis(g.z[1]), '#64748b');
      const zBase = Math.max(S(g.zAxis(g.z[0]))[1], S(g.zAxis(g.z[1]))[1]); // taban sayısı yatay eksenin sayısıyla çakışmasın
      for (const v of inside(Tz, g.z)) {
        const p = S(g.zAxis(v));
        cmds.push({ t: 'line', a: p, b: [p[0] - 5, p[1]], c: '#64748b', w: 1 });
        text(PL().fmtNum(v, PL().decimalsFor(Tz.step)), p[0] - 8, Math.min(p[1], zBase - 7), 'end');
      }
      const col = colorOf();
      const wire = o.style === 'wire';
      for (const f of g.faces) cmds.push({ t: 'poly', pts: f.pts.map(S), fill: wire ? 'rgba(255,255,255,0.75)' : shade(col(f.f), f.shade), stroke: wire ? col(f.f) : o.style === 'fill' ? null : 'rgba(15,23,42,0.45)', w: wire ? 1.4 : 0.7 });
      if (o.points && o.style !== 'bars') for (const n of g.nodes.slice().sort((a, b) => a.d - b.d)) { const p = S([n.x, n.y]); cmds.push({ t: 'dot', x: p[0], y: p[1], r: 2.5, fill: '#fff', stroke: '#16202f' }); }
      const mark = (q, fill) => { const n = q && g.nodes.find((m) => m.i === q[0] && m.j === q[1]); if (n) { const p = S([n.x, n.y]); cmds.push({ t: 'dot', x: p[0], y: p[1], r: 6, fill, stroke: '#16202f', w: 2 }); } };
      mark(o.selected, '#f59e0b');
      if (hover) mark(hover, 'rgba(255,255,255,0.6)');
      // Renk çubuğu
      const bx = w - barW + 14; const by = 28; const bh = Math.max(40, h - 70);
      for (let i = 0; i < 48; i++) cmds.push({ t: 'poly', pts: [[bx, by + (bh * i) / 48], [bx + 12, by + (bh * i) / 48], [bx + 12, by + (bh * (i + 1)) / 48 + 0.6], [bx, by + (bh * (i + 1)) / 48 + 0.6]], fill: col(1 - (i + 0.5) / 48), stroke: null });
      text(fz(g.z[1]), bx + 16, by + 5, 'start');
      text(fz(g.z[0]), bx + 16, by + bh - 5, 'start');
      text(tr(o.zLabel), w - 6, 12, 'end', '#16202f');
      last = { g, S };
      return cmds;
    }

    function shade(c, s) {
      if (s === 1) return c;
      const m = /rgb\((\d+),(\d+),(\d+)\)/.exec(c);
      return m ? `rgb(${[1, 2, 3].map((k) => Math.round(m[k] * s)).join(',')})` : c;
    }

    function paint(g, cmds) {
      g.lineJoin = 'round';
      g.font = '11px "IBM Plex Sans", "Segoe UI", system-ui, sans-serif';
      g.textBaseline = 'middle';
      for (const k of cmds) {
        if (k.t === 'line') { g.strokeStyle = k.c; g.lineWidth = k.w; g.beginPath(); g.moveTo(...k.a); g.lineTo(...k.b); g.stroke(); } else if (k.t === 'poly') {
          g.beginPath();
          k.pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
          g.closePath();
          if (k.fill) { g.fillStyle = k.fill; g.fill(); }
          if (k.stroke || k.fill) { g.strokeStyle = k.stroke || k.fill; g.lineWidth = k.stroke ? k.w : 0.6; g.stroke(); }
        } else if (k.t === 'dot') { g.beginPath(); g.arc(k.x, k.y, k.r, 0, 2 * Math.PI); g.fillStyle = k.fill; g.fill(); g.strokeStyle = k.stroke; g.lineWidth = k.w || 1; g.stroke(); } else { g.fillStyle = k.c; g.textAlign = k.a === 'end' ? 'right' : k.a === 'start' ? 'left' : 'center'; g.fillText(k.s, k.x, k.y); }
      }
    }

    const dims = () => [Math.max(240, wrap.clientWidth || 560), Math.max(180, wrap.clientHeight || 380)];
    function draw() {
      const [w, h] = dims();
      const dpr = Math.min(3, root.devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      }
      const g = canvas.getContext('2d');
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = '#fff';
      g.fillRect(0, 0, w, h);
      paint(g, scene(w, h));
      canvas.setAttribute('aria-label', o.ariaLabel || 'Yüzey grafiği');
    }

    function nearest(mx, my) {
      if (!last) return null;
      let best = null;
      for (const n of last.g.nodes) {
        const p = last.S([n.x, n.y]);
        const d = Math.hypot(p[0] - mx, p[1] - my) - n.d * 2; // üst üste binince öndeki
        if (d < 22 && (!best || d < best.d)) best = { n, d, p };
      }
      return best;
    }
    const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; drag = { x: e.clientX, y: e.clientY, view: { ...view }, moved: false }; try { canvas.setPointerCapture(e.pointerId); } catch { /* sentetik olay */ } });
    canvas.addEventListener('pointermove', (e) => {
      if (drag) {
        const dx = e.clientX - drag.x; const dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) > 3) drag.moved = true;
        if (drag.moved) { view.az = drag.view.az - dx * 0.5; view.el = Math.max(-89, Math.min(89, drag.view.el + dy * 0.5)); tip.hidden = true; hover = null; draw(); }
        return;
      }
      const q = nearest(...at(e));
      const key = q ? [q.n.i, q.n.j] : null;
      if (String(key) === String(hover)) return;
      hover = key;
      canvas.style.cursor = q && o.onPick ? 'pointer' : 'grab';
      draw();
      tip.hidden = !q;
      if (q) {
        tip.textContent = `${PL().fmtNum(o.x[q.n.i], 2)} · ${PL().fmtNum(o.y[q.n.j], 2)} · ${fz(q.n.v)}`;
        tip.style.left = `${Math.max(2, Math.min(dims()[0] - 150, q.p[0] + 10))}px`;
        tip.style.top = `${Math.max(2, q.p[1] - 32)}px`;
      }
    });
    const up = (e) => {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (d.moved) { if (o.onView) o.onView({ ...view }); return; }
      if (e.type === 'pointercancel') return;
      const q = nearest(...at(e));
      if (q && o.onPick) { o.selected = [q.n.i, q.n.j]; draw(); o.onPick(q.n.i, q.n.j); }
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', () => { if (drag) return; hover = null; tip.hidden = true; draw(); });
    canvas.addEventListener('dblclick', () => { view = { ...VIEW }; draw(); if (o.onView) o.onView({ ...view }); });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.zoom = Math.max(0.4, Math.min(5, view.zoom * Math.exp(-e.deltaY * 0.0012))); draw(); if (o.onView) o.onView({ ...view }); }, { passive: false });
    canvas.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [5, 0], ArrowRight: [-5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key];
      if (!d) return;
      e.preventDefault();
      view.az += d[0]; view.el = Math.max(-89, Math.min(89, view.el + d[1]));
      draw();
    });

    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    function toSVG() {
      const [w, h] = dims();
      const f = (v) => v.toFixed(1);
      const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="IBM Plex Sans, Segoe UI, sans-serif" font-size="11"><rect width="100%" height="100%" fill="#fff"/>`];
      for (const k of scene(w, h)) {
        if (k.t === 'line') out.push(`<line x1="${f(k.a[0])}" y1="${f(k.a[1])}" x2="${f(k.b[0])}" y2="${f(k.b[1])}" stroke="${k.c}" stroke-width="${k.w}"/>`);
        else if (k.t === 'poly') out.push(`<polygon points="${k.pts.map((p) => `${f(p[0])},${f(p[1])}`).join(' ')}" fill="${k.fill || 'none'}" stroke="${k.stroke || k.fill || 'none'}" stroke-width="${k.stroke ? k.w : 0.6}" stroke-linejoin="round"/>`);
        else if (k.t === 'dot') out.push(`<circle cx="${f(k.x)}" cy="${f(k.y)}" r="${k.r}" fill="${k.fill}" stroke="${k.stroke}" stroke-width="${k.w || 1}"/>`);
        else out.push(`<text x="${f(k.x)}" y="${f(k.y)}" fill="${k.c}" text-anchor="${k.a}" dominant-baseline="middle">${esc(k.s)}</text>`);
      }
      return `${out.join('\n')}\n</svg>`;
    }
    function toPNG(scale = 2) {
      const [w, h] = dims();
      const c = doc.createElement('canvas');
      c.width = w * scale; c.height = h * scale;
      const g = c.getContext('2d');
      g.scale(scale, scale);
      g.fillStyle = '#fff';
      g.fillRect(0, 0, w, h);
      paint(g, scene(w, h));
      return c.toDataURL('image/png');
    }
    const toCSV = () => `${['x', 'y', 'z'].map((k) => `"${String(o[`${k}Label`] || k).replace(/"/g, '""')}"`).join(',')}\n${o.x.flatMap((x, i) => o.y.map((y, j) => [x, y, o.z[i][j] == null ? '' : o.z[i][j]].join(','))).join('\n')}\n`;

    let ro = null;
    if (root.ResizeObserver) { ro = new root.ResizeObserver(() => draw()); ro.observe(wrap); }
    draw();
    return {
      el: wrap, canvas,
      update(n) { o = { ...o, ...n }; draw(); },
      view: (v) => { if (v) { view = { ...view, ...v }; draw(); } return { ...view }; },
      nodeAt: (i, j) => { const n = last && last.g.nodes.find((q) => q.i === i && q.j === j); return n ? last.S([n.x, n.y]) : null; },
      toPNG, toSVG, toCSV, redraw: draw,
      destroy() { if (ro) ro.disconnect(); wrap.remove(); },
    };
  }

  M3D.SurfacePlot = { create, geometry, project, sequential };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.SurfacePlot;
})(typeof window !== 'undefined' ? window : globalThis);
