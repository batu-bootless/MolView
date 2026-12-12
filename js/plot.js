/*
 * Ortak grafik bileşeni (tuval). Hesap ekranındaki enerji, SCF ve ileride spektrum grafikleri bunu kullanır.
 *
 *   const p = M3D.Plot.create(kapsayıcı, {
 *     xLabel, yLabel, series: [{ name, x: [], y: [], color?, markers?, dash? }],
 *     yLog?, invertX?, xFormat?, yFormat?, highlight?: {s, i}, onPick?: (s, i) => {}, ariaLabel?
 *   });
 *   p.update(seçenekler) · p.setHighlight(s, i) · p.toSVG() · p.toPNG(ölçek) · p.toCSV() · p.destroy()
 *
 * Renkler sayfanın CSS değişkenlerinden okunur (--text, --muted, --line, --accent, --ink-0), böylece tema ile
 * uyumludur. Fare ile en yakın nokta, tıklayınca onPick; klavyede ←/→ noktalar arasında gezer, Enter seçer.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const PALETTE = ['--accent', '#d97706', '#0f766e', '#be185d', '#6d28d9', '#475569'];
  const PAD = { l: 62, r: 14, t: 12, b: 40 };

  /** "Güzel" eksen aralıkları (1, 2, 2,5, 5 × 10ⁿ). */
  function niceTicks(lo, hi, count = 5) {
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { lo: 0, hi: 1, step: 0.2, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1] };
    if (lo === hi) {
      const d = Math.abs(lo) > 1e-12 ? Math.abs(lo) * 0.05 : 1;
      lo -= d;
      hi += d;
    }
    const span = hi - lo;
    const raw = span / Math.max(1, count);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / mag;
    const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
    const a = Math.floor(lo / step + 1e-9) * step;
    const b = Math.ceil(hi / step - 1e-9) * step;
    const ticks = [];
    const dec = decimalsFor(step) + 2;
    const n = Math.round((b - a) / step);
    for (let k = 0; k <= n; k++) {
      const v = Number((a + k * step).toFixed(dec));
      ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    }
    return { lo: ticks[0], hi: ticks[ticks.length - 1], step, ticks };
  }

  function decimalsFor(step) {
    if (!(step > 0)) return 0;
    return Math.max(0, Math.min(8, -Math.floor(Math.log10(step) + 1e-9)));
  }

  /** Dil biçimli sayı (tr: virgül, en: nokta); −0 yazılmaz. */
  function fmtNum(v, dec) {
    if (!Number.isFinite(v)) return '—';
    const loc = (M3D.I18N && M3D.I18N.locale) || 'tr-TR';
    const s = v.toLocaleString(loc, { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: false });
    return /^-0([.,]0*)?$/.test(s) ? s.slice(1) : s;
  }

  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  const pow10 = (n) => `10${String(n).split('').map((c) => SUP[c] || c).join('')}`;

  function cssVar(el, name, fallback) {
    try {
      const v = getComputedStyle(el).getPropertyValue(name).trim();
      return v || fallback;
    } catch {
      return fallback;
    }
  }

  function create(container, opts = {}) {
    const doc = container.ownerDocument;
    const wrap = doc.createElement('div');
    wrap.className = 'plot';
    const canvas = doc.createElement('canvas');
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    const tip = doc.createElement('div');
    tip.className = 'plot-tip';
    tip.hidden = true;
    wrap.append(canvas, tip);
    container.append(wrap);

    let o = { ...opts };
    let layout = null; // son çizimin ölçekleri
    let hover = null; // {s, i}
    let hl = opts.highlight || null;

    const colors = () => ({
      text: cssVar(wrap, '--text', '#16202f'),
      muted: cssVar(wrap, '--muted', '#5b687d'),
      line: cssVar(wrap, '--line', '#d8e0ea'),
      bg: cssVar(wrap, '--ink-0', '#ffffff'),
      series: (k, s) => s.color || (PALETTE[k % PALETTE.length].startsWith('--') ? cssVar(wrap, PALETTE[k % PALETTE.length], '#2563eb') : PALETTE[k % PALETTE.length]),
    });

    function data() {
      const out = [];
      for (const s of o.series || []) {
        const pts = [];
        const n = Math.min((s.x || []).length, (s.y || []).length);
        for (let i = 0; i < n; i++) {
          let y = Number(s.y[i]);
          const x = Number(s.x[i]);
          if (o.yLog) y = y > 0 ? Math.log10(y) : NaN;
          if (Number.isFinite(x) && Number.isFinite(y)) pts.push({ x, y, i });
        }
        out.push(pts);
      }
      return out;
    }

    function compute(w, h) {
      const pts = data();
      let xlo = Infinity; let xhi = -Infinity; let ylo = Infinity; let yhi = -Infinity;
      for (const ps of pts) {
        for (const p of ps) {
          if (p.x < xlo) xlo = p.x;
          if (p.x > xhi) xhi = p.x;
          if (p.y < ylo) ylo = p.y;
          if (p.y > yhi) yhi = p.y;
        }
      }
      const empty = !Number.isFinite(xlo);
      if (empty) { xlo = 0; xhi = 1; ylo = 0; yhi = 1; }
      if (o.xMin != null) xlo = o.xMin;
      if (o.xMax != null) xhi = o.xMax;
      const xt = o.integerX ? intTicks(xlo, xhi) : niceTicks(xlo, xhi, Math.max(2, Math.floor((w - PAD.l - PAD.r) / 80)));
      const yt = o.yLog ? logTicks(ylo, yhi) : niceTicks(ylo, yhi, Math.max(2, Math.floor((h - PAD.t - PAD.b) / 42)));
      const pw = Math.max(10, w - PAD.l - PAD.r);
      const ph = Math.max(10, h - PAD.t - PAD.b);
      const sx = (x) => PAD.l + (o.invertX ? (xt.hi - x) : (x - xt.lo)) / (xt.hi - xt.lo || 1) * pw;
      const sy = (y) => PAD.t + (yt.hi - y) / (yt.hi - yt.lo || 1) * ph;
      return { pts, xt, yt, sx, sy, w, h, pw, ph, empty };
    }

    function intTicks(lo, hi) {
      const span = Math.max(1, hi - lo);
      const step = Math.max(1, niceTicks(0, span, 6).step);
      const st = Math.ceil(step);
      const a = Math.floor(lo / st) * st;
      const b = Math.max(a + st, Math.ceil(hi / st) * st);
      const ticks = [];
      for (let v = a; v <= b; v += st) ticks.push(v);
      return { lo: a, hi: b, step: st, ticks };
    }

    function logTicks(lo, hi) {
      let a = Math.floor(lo);
      let b = Math.ceil(hi);
      if (a === b) { a -= 1; b += 1; }
      const span = b - a;
      const st = span > 12 ? 3 : span > 6 ? 2 : 1;
      const ticks = [];
      for (let v = a; v <= b; v += st) ticks.push(v);
      return { lo: a, hi: b, step: st, ticks, log: true };
    }

    const xLabelOf = (v, L) => (o.xFormat ? o.xFormat(v) : fmtNum(v, o.integerX ? 0 : decimalsFor(L.xt.step)));
    const yLabelOf = (v, L) => (o.yLog ? pow10(Math.round(v)) : o.yFormat ? o.yFormat(v) : fmtNum(v, decimalsFor(L.yt.step)));

    /** Çizim komutları: hem tuval hem SVG aynı listeden üretilir. */
    function scene(L, c) {
      const cmds = [];
      const { xt, yt, sx, sy } = L;
      // Izgara ve eksen etiketleri
      for (const v of yt.ticks) {
        const y = sy(v);
        cmds.push({ t: 'line', x1: PAD.l, y1: y, x2: PAD.l + L.pw, y2: y, c: c.line, w: 1 });
        cmds.push({ t: 'text', x: PAD.l - 6, y, s: yLabelOf(v, L), c: c.muted, a: 'end', b: 'middle' });
      }
      for (const v of xt.ticks) {
        const x = sx(v);
        cmds.push({ t: 'line', x1: x, y1: PAD.t + L.ph, x2: x, y2: PAD.t + L.ph + 4, c: c.muted, w: 1 });
        cmds.push({ t: 'text', x, y: PAD.t + L.ph + 7, s: xLabelOf(v, L), c: c.muted, a: 'middle', b: 'top' });
      }
      cmds.push({ t: 'line', x1: PAD.l, y1: PAD.t + L.ph, x2: PAD.l + L.pw, y2: PAD.t + L.ph, c: c.muted, w: 1 });
      cmds.push({ t: 'line', x1: PAD.l, y1: PAD.t, x2: PAD.l, y2: PAD.t + L.ph, c: c.muted, w: 1 });
      if (o.xLabel) cmds.push({ t: 'text', x: PAD.l + L.pw / 2, y: L.h - 4, s: o.xLabel, c: c.text, a: 'middle', b: 'bottom' });
      if (o.yLabel) cmds.push({ t: 'text', x: 12, y: PAD.t + L.ph / 2, s: o.yLabel, c: c.text, a: 'middle', b: 'top', rot: -90 });
      // Seriler
      (o.series || []).forEach((s, k) => {
        const ps = L.pts[k];
        if (!ps || !ps.length) return;
        const col = c.series(k, s);
        cmds.push({ t: 'path', pts: ps.map((p) => [sx(p.x), sy(p.y)]), c: col, w: 2, dash: s.dash || null });
        if (s.markers !== false && ps.length <= 400) {
          for (const p of ps) cmds.push({ t: 'dot', x: sx(p.x), y: sy(p.y), r: 3, c: col, fill: c.bg });
        }
      });
      // Vurgulanan nokta
      const mark = (q, ring) => {
        if (!q || !L.pts[q.s]) return;
        const p = L.pts[q.s].find((pp) => pp.i === q.i);
        if (!p) return;
        const col = c.series(q.s, o.series[q.s]);
        cmds.push({ t: 'dot', x: sx(p.x), y: sy(p.y), r: ring ? 6 : 5, c: col, fill: ring ? 'none' : col, w: 2 });
      };
      mark(hl, false);
      if (hover && (!hl || hover.s !== hl.s || hover.i !== hl.i)) mark(hover, true);
      // Gösterge (birden çok seri)
      const named = (o.series || []).filter((s) => s.name);
      if (named.length > 1) {
        let x = PAD.l + 8;
        (o.series || []).forEach((s, k) => {
          if (!s.name) return;
          cmds.push({ t: 'line', x1: x, y1: PAD.t + 9, x2: x + 16, y2: PAD.t + 9, c: c.series(k, s), w: 2, dash: s.dash || null });
          cmds.push({ t: 'text', x: x + 20, y: PAD.t + 9, s: s.name, c: c.text, a: 'start', b: 'middle' });
          x += 30 + s.name.length * 6.5;
        });
      }
      if (L.empty && o.emptyText) cmds.push({ t: 'text', x: PAD.l + L.pw / 2, y: PAD.t + L.ph / 2, s: o.emptyText, c: c.muted, a: 'middle', b: 'middle' });
      return cmds;
    }

    const FONT = '11px "IBM Plex Sans", "Segoe UI", system-ui, sans-serif';

    function draw() {
      const w = Math.max(120, wrap.clientWidth || 320);
      const h = Math.max(100, wrap.clientHeight || 200);
      const dpr = Math.min(3, root.devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
      }
      const g = canvas.getContext('2d');
      if (!g) return;
      layout = compute(w, h);
      const c = colors();
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      paint(g, scene(layout, c));
      canvas.setAttribute('aria-label', o.ariaLabel || [o.yLabel, o.xLabel].filter(Boolean).join(' – ') || 'Grafik');
    }

    function paint(g, cmds) {
      g.font = FONT;
      for (const k of cmds) {
        if (k.t === 'line') {
          g.strokeStyle = k.c; g.lineWidth = k.w; g.setLineDash(k.dash || []);
          g.beginPath(); g.moveTo(Math.round(k.x1) + 0.5, Math.round(k.y1) + 0.5); g.lineTo(Math.round(k.x2) + 0.5, Math.round(k.y2) + 0.5); g.stroke();
        } else if (k.t === 'path') {
          g.strokeStyle = k.c; g.lineWidth = k.w; g.lineJoin = 'round'; g.setLineDash(k.dash || []);
          g.beginPath();
          k.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
          g.stroke();
          g.setLineDash([]);
        } else if (k.t === 'dot') {
          g.beginPath(); g.arc(k.x, k.y, k.r, 0, Math.PI * 2);
          if (k.fill && k.fill !== 'none') { g.fillStyle = k.fill; g.fill(); }
          g.strokeStyle = k.c; g.lineWidth = k.w || 1.5; g.stroke();
        } else if (k.t === 'text') {
          g.fillStyle = k.c; g.textAlign = k.a === 'end' ? 'right' : k.a === 'middle' ? 'center' : 'left';
          g.textBaseline = k.b === 'top' ? 'top' : k.b === 'bottom' ? 'bottom' : 'middle';
          if (k.rot) {
            g.save(); g.translate(k.x, k.y); g.rotate((k.rot * Math.PI) / 180); g.fillText(k.s, 0, 0); g.restore();
          } else g.fillText(k.s, k.x, k.y);
        }
      }
    }

    const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

    function toSVG(w = 640, h = 360) {
      const L = compute(w, h);
      const c = colors();
      const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="IBM Plex Sans, Segoe UI, sans-serif" font-size="11">`,
        `<rect width="100%" height="100%" fill="${esc(c.bg)}"/>`];
      for (const k of scene(L, c)) {
        if (k.t === 'line') parts.push(`<line x1="${k.x1.toFixed(1)}" y1="${k.y1.toFixed(1)}" x2="${k.x2.toFixed(1)}" y2="${k.y2.toFixed(1)}" stroke="${esc(k.c)}" stroke-width="${k.w}"${k.dash ? ` stroke-dasharray="${k.dash.join(' ')}"` : ''}/>`);
        else if (k.t === 'path') parts.push(`<polyline fill="none" stroke="${esc(k.c)}" stroke-width="${k.w}" stroke-linejoin="round"${k.dash ? ` stroke-dasharray="${k.dash.join(' ')}"` : ''} points="${k.pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}"/>`);
        else if (k.t === 'dot') parts.push(`<circle cx="${k.x.toFixed(1)}" cy="${k.y.toFixed(1)}" r="${k.r}" fill="${esc(k.fill || 'none')}" stroke="${esc(k.c)}" stroke-width="${k.w || 1.5}"/>`);
        else if (k.t === 'text') {
          const anchor = k.a === 'end' ? 'end' : k.a === 'middle' ? 'middle' : 'start';
          const base = k.b === 'top' ? 'hanging' : k.b === 'bottom' ? 'auto' : 'middle';
          const tr = k.rot ? ` transform="rotate(${k.rot} ${k.x.toFixed(1)} ${k.y.toFixed(1)})"` : '';
          parts.push(`<text x="${k.x.toFixed(1)}" y="${k.y.toFixed(1)}" fill="${esc(k.c)}" text-anchor="${anchor}" dominant-baseline="${base}"${tr}>${esc(k.s)}</text>`);
        }
      }
      parts.push('</svg>');
      return parts.join('\n');
    }

    function toPNG(scale = 2, w = 640, h = 360) {
      const cv = doc.createElement('canvas');
      cv.width = w * scale;
      cv.height = h * scale;
      const g = cv.getContext('2d');
      const c = colors();
      g.scale(scale, scale);
      g.fillStyle = c.bg;
      g.fillRect(0, 0, w, h);
      paint(g, scene(compute(w, h), c));
      return cv.toDataURL('image/png');
    }

    /** Seriler yan yana; ondalık ayırıcı nokta (hesap tablolarına doğrudan girer). */
    function toCSV() {
      const ss = o.series || [];
      const head = [];
      ss.forEach((s, k) => head.push(`"${(o.xLabel || 'x').replace(/"/g, '""')}${ss.length > 1 ? ` (${s.name || k + 1})` : ''}"`, `"${(s.name || o.yLabel || 'y').replace(/"/g, '""')}"`));
      const n = Math.max(0, ...ss.map((s) => Math.min((s.x || []).length, (s.y || []).length)));
      const rows = [head.join(',')];
      for (let i = 0; i < n; i++) {
        const r = [];
        for (const s of ss) {
          r.push(i < s.x.length ? String(s.x[i]) : '', i < s.y.length ? String(s.y[i]) : '');
        }
        rows.push(r.join(','));
      }
      return rows.join('\n') + '\n';
    }

    function nearest(mx, my) {
      if (!layout) return null;
      let best = null;
      layout.pts.forEach((ps, s) => {
        for (const p of ps) {
          const d = Math.hypot(layout.sx(p.x) - mx, layout.sy(p.y) - my);
          if (d < 28 && (!best || d < best.d)) best = { s, i: p.i, d, p };
        }
      });
      return best;
    }

    function showTip(q) {
      if (!q) { tip.hidden = true; return; }
      const s = o.series[q.s];
      const xv = s.x[q.i];
      const yv = s.y[q.i];
      const xs = o.tipX ? o.tipX(xv, q.i) : `${o.xLabel ? `${o.xLabel}: ` : ''}${o.xFormat ? o.xFormat(xv) : fmtNum(xv, o.integerX ? 0 : 3)}`;
      const ys = o.tipY ? o.tipY(yv, q.i, q.s) : `${s.name || o.yLabel || ''}: ${o.yLog ? Number(yv).toExponential(2) : o.yFormat ? o.yFormat(yv) : fmtNum(yv, 4)}`;
      tip.textContent = '';
      const a = doc.createElement('div'); a.textContent = xs;
      const b = doc.createElement('div'); b.textContent = ys;
      tip.append(a, b);
      tip.hidden = false;
      const px = layout.sx(Number(xv));
      const py = layout.sy(o.yLog ? Math.log10(yv) : Number(yv));
      const tw = tip.offsetWidth || 120;
      tip.style.left = `${Math.max(2, Math.min(layout.w - tw - 2, px + 10))}px`;
      tip.style.top = `${Math.max(2, py - 40)}px`;
    }

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      const q = nearest(e.clientX - r.left, e.clientY - r.top);
      const changed = (q && (!hover || hover.s !== q.s || hover.i !== q.i)) || (!q && hover);
      hover = q ? { s: q.s, i: q.i } : null;
      canvas.style.cursor = q && o.onPick ? 'pointer' : 'default';
      if (changed) { draw(); showTip(hover); }
    });
    canvas.addEventListener('mouseleave', () => { hover = null; tip.hidden = true; draw(); });
    canvas.addEventListener('click', (e) => {
      const r = canvas.getBoundingClientRect();
      const q = nearest(e.clientX - r.left, e.clientY - r.top);
      if (q && o.onPick) { hl = { s: q.s, i: q.i }; draw(); o.onPick(q.s, q.i); }
    });
    canvas.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter'].includes(e.key)) return;
      const s = hl ? hl.s : 0;
      const ps = layout && layout.pts[s];
      if (!ps || !ps.length) return;
      e.preventDefault();
      let k = hl ? ps.findIndex((p) => p.i === hl.i) : ps.length - 1;
      if (e.key === 'ArrowLeft') k = Math.max(0, k - 1);
      if (e.key === 'ArrowRight') k = Math.min(ps.length - 1, k + 1);
      if (e.key === 'Home') k = 0;
      if (e.key === 'End') k = ps.length - 1;
      hl = { s, i: ps[Math.max(0, k)].i };
      draw();
      showTip(hl);
      if (o.onPick) o.onPick(hl.s, hl.i);
    });
    canvas.addEventListener('blur', () => { tip.hidden = true; });

    let ro = null;
    if (root.ResizeObserver) {
      ro = new root.ResizeObserver(() => draw());
      ro.observe(wrap);
    }
    draw();

    return {
      el: wrap,
      canvas,
      update(next) { o = { ...o, ...next }; if (next && 'highlight' in next) hl = next.highlight; draw(); },
      setHighlight(s, i) { hl = s == null ? null : { s, i }; draw(); },
      redraw: draw,
      toSVG, toPNG, toCSV,
      destroy() { if (ro) ro.disconnect(); wrap.remove(); },
    };
  }

  const api = { create, niceTicks, decimalsFor, fmtNum };
  M3D.Plot = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
