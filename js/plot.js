/*
 * Ortak grafik bileşeni (tuval). Hesap ekranındaki enerji, SCF ve ileride spektrum grafikleri bunu kullanır.
 *
 *   const p = M3D.Plot.create(kapsayıcı, {
 *     xLabel, yLabel, series: [{ name, x: [], y: [], color?, markers?, line?, dash?, sticks?, pickable?, width? }],
 *     yLog?, invertX?, xMin?, xMax?, yMin?, yMax?, xFormat?, yFormat?, highlight?: {s, i}, onPick?: (s, i) => {},
 *     zoom?: false (yakınlaştırmayı kapatır), onZoom?: ({lo, hi, ylo?, yhi?}|null) => {}, key?, ariaLabel?
 *   });
 *   (kapsayıcı öğenin __plot özelliği de bu nesneyi verir)
 *   p.update(seçenekler) · p.setHighlight(s, i) · p.setZoom({lo, hi}|null) · p.zoom() · p.toSVG() · p.toPNG(ölçek)
 *   · p.toCanvas(ölçek, en, boy) · p.toEPS(en, boy, {width, gray}) · p.toCSV({lo, hi, step, visible}) · p.undoZoom() · p.format() · p.setFormat({…}|null) · p.destroy()
 *
 * Fare: yatay sürükleme x aralığını, çapraz sürükleme dikdörtgeni yakınlaştırır; Shift ile sürükleme kaydırır; çift tık
 * bütününü gösterir; göstergedeki ada tıklamak eğriyi gizler. Sağ tık ya da köşedeki düğme grafik menüsünü açar
 * (js/plot-props.js): yakınlaştırmayı geri alma, görünüm özellikleri, veri ve görüntü kaydı. Kullanıcının verdiği görünüm
 * (başlık, eksen, renk…) açık hesap ve grafik adına göre oturum boyunca saklanır; varsayılan yapılanlar kalıcıdır.
 *
 * markers: false yalnız çizgi, line: false yalnız nokta çizer. Çizginin noktaları MARKER_GAP pikselden sık ise işaretlenmez
 * (yakınlaştırınca ya da özellikler penceresinden istenince görünür). barWidth: sticks çizgisinin x birimiyle genişliği
 * (histogram: komşu çubuklar arasında 2 px boşluk kalır). sticks: her nokta tabandan (0) değere dikey çizgi
 * (hesaplanmış spektrum çizgileri). pickable: false olan seri fareyle seçilmez (ör. genişletilmiş zarf ya da deneysel spektrum).
 *
 * Renkler sayfanın CSS değişkenlerinden okunur (--text, --muted, --line, --accent, --ink-0), böylece tema ile
 * uyumludur. Fare ile en yakın nokta, tıklayınca onPick; klavyede ←/→ noktalar arasında gezer, Enter seçer.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const PALETTE = ['--accent', '#d97706', '#0f766e', '#be185d', '#6d28d9', '#475569'];
  const DASHES = { solid: null, dash: [6, 4], dot: [2, 3], dashdot: [8, 3, 2, 3] };
  const FONT_SIZE = 11;
  const DEFAULTS_KEY = 'molview.plot.defaults';
  const FORMAT_MAX = 300;
  /** Uygulamanın bağladığı yerler: {save(data, name, 'text'|'dataurl'), copy(text), scope() → açık hesabın kimliği} */
  const host = { save: null, copy: null, scope: null };
  const formats = new Map(); // "kapsam|grafik" → kullanıcının verdiği görünüm
  let defaults = null;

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

  /** Tuvale ve SVG'ye yazılan metin (eksen adı, seri adı) sayfadaki gibi çevrilmez; burada çevrilir. */
  const tr = (s) => (s && M3D.I18N && M3D.I18N.t ? M3D.I18N.t(s) : s);

  /** Dil biçimli sayı (tr: virgül, en: nokta); −0 yazılmaz. */
  function fmtNum(v, dec) {
    if (!Number.isFinite(v)) return '—';
    const loc = (M3D.I18N && M3D.I18N.locale) || 'tr-TR';
    const s = v.toLocaleString(loc, { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: false });
    return /^-0([.,]0*)?$/.test(s) ? s.slice(1) : s;
  }

  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  const pow10 = (n) => `10${String(n).split('').map((c) => SUP[c] || c).join('')}`;

  /** Üstel gösterim: 1,25×10⁻³ */
  function fmtExp(v, dec = 2) {
    if (!Number.isFinite(v)) return '—';
    if (v === 0) return '0';
    const [m, e] = v.toExponential(dec).split('e');
    return `${fmtNum(Number(m), dec)}×${pow10(Number(e))}`;
  }

  /** Kalıcı görünüm varsayılanları (yalnız her grafiğe uyanlar): {grid, bg, fontSize, width, legend}. */
  function getDefaults() {
    if (!defaults) {
      try { defaults = JSON.parse(root.localStorage.getItem(DEFAULTS_KEY)) || {}; } catch { defaults = {}; }
    }
    return defaults;
  }
  function setDefaults(d) {
    defaults = {};
    for (const k of ['grid', 'bg', 'fontSize', 'width', 'legend']) if (d && d[k] != null && d[k] !== '') defaults[k] = d[k];
    try {
      if (Object.keys(defaults).length) root.localStorage.setItem(DEFAULTS_KEY, JSON.stringify(defaults));
      else root.localStorage.removeItem(DEFAULTS_KEY);
    } catch { /* depolama kapalı */ }
    return defaults;
  }

  const seriesKey = (s, k) => s.name || `#${k}`;
  /** Sığmayan eksen adı ortaya en yakın boşluktan iki satıra bölünür (max: bir satıra sığan harf sayısı). */
  function wrapTitle(s, max) {
    const cuts = s.length > max ? [...s.matchAll(/ /g)].map((m) => m.index) : [];
    if (!cuts.length) return s ? [s] : [];
    const c = cuts.reduce((a, b) => (Math.abs(b - s.length / 2) < Math.abs(a - s.length / 2) ? b : a));
    return [s.slice(0, c), s.slice(c + 1)];
  }
  const MARKER_GAP = 7;
  /** Görünen n nokta pw piksele sığıyorsa işaretlenir; kullanıcı açtıysa ya da çizgi yoksa sıklığa bakılmaz. */
  const showsMarkers = (s, n, pw) => s.markers !== false && n <= 2000 && (s.line === false || !!s.allMarkers || n * MARKER_GAP <= pw);

  /**
   * Grafik seçeneklerine kullanıcının görünümünü uygular; seri sırası ve sayısı değişmez.
   * f: {title, xLabel, yLabel, xMin, xMax, yMin, yMax, invertX, invertY, grid, bg, fontSize, width, legend, xDec, yDec, xExp, yExp,
   *     series: {ad: {color, width, dash, markers, hidden}}}
   */
  function withFormat(o, f, d = {}) {
    const q = { ...d, ...(f || {}) };
    const own = q.series || {};
    const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
    return {
      ...o,
      title: q.title || o.title || '', xLabel: q.xLabel || o.xLabel, yLabel: q.yLabel || o.yLabel,
      invertX: q.invertX == null ? o.invertX : q.invertX, invertY: !!q.invertY,
      grid: q.grid || 'y', bg: q.bg || '', fontSize: Math.max(7, Math.min(28, num(q.fontSize) || FONT_SIZE)), legend: (q.legend == null ? o.legend : q.legend) !== false,
      xDec: num(q.xDec), yDec: num(q.yDec), xExp: !!q.xExp, yExp: !!q.yExp,
      fix: { xMin: num(q.xMin), xMax: num(q.xMax), yMin: num(q.yMin), yMax: num(q.yMax) },
      series: (o.series || []).map((s, k) => {
        const w = own[seriesKey(s, k)] || {};
        const r = { ...s };
        if (q.width && !s.sticks && s.line !== false) r.width = Number(q.width);
        if (w.color) r.color = w.color;
        if (w.width) r.width = Number(w.width);
        if (w.dash && w.dash in DASHES) r.dash = DASHES[w.dash];
        if (w.markers != null && !s.sticks) { r.markers = w.markers; r.allMarkers = w.markers; }
        if (w.hidden) r.hidden = true;
        return r;
      }),
    };
  }

  /** Eğriyi eşit aralıklı x değerlerinde okur (doğrusal ara değerleme; veri aralığının dışı boş). */
  function resample(s, xs) {
    const n = Math.min((s.x || []).length, (s.y || []).length);
    const pts = [];
    for (let i = 0; i < n; i++) if (Number.isFinite(Number(s.x[i])) && Number.isFinite(Number(s.y[i]))) pts.push([Number(s.x[i]), Number(s.y[i])]);
    pts.sort((a, b) => a[0] - b[0]);
    let k = 0;
    return xs.map((x) => {
      if (!pts.length || x < pts[0][0] - 1e-9 || x > pts[pts.length - 1][0] + 1e-9) return null;
      while (k < pts.length - 2 && pts[k + 1][0] < x) k++;
      while (k > 0 && pts[k][0] > x) k--;
      if (pts.length === 1) return pts[0][1];
      const [x0, y0] = pts[k]; const [x1, y1] = pts[k + 1];
      return x1 === x0 ? y0 : y0 + ((y1 - y0) * Math.max(0, Math.min(1, (x - x0) / (x1 - x0))));
    });
  }

  const csvCell = (t) => `"${String(t).replace(/"/g, '""')}"`;

  /**
   * Serileri CSV'ye yazar. step verilirse sürekli eğriler ortak x sütununda bu adımla okunur, çizgi (sticks) ve nokta serileri
   * kendi noktalarıyla ayrı sütunlarda kalır; lo/hi aralığın dışını atar; visible yalnız görünen serileri yazar.
   */
  function seriesCSV(o, { lo = null, hi = null, step = null, visible = false } = {}) {
    const all = (o.series || []).map((s, k) => ({ s, k })).filter((q) => !(visible && q.s.hidden));
    const many = (o.series || []).length > 1;
    const inside = (x) => (lo == null || x >= lo - 1e-9) && (hi == null || x <= hi + 1e-9);
    const cols = [];
    const curve = (s) => step > 0 && !s.sticks && s.line !== false;
    const cont = all.filter((q) => curve(q.s));
    if (cont.length) {
      const vals = cont.flatMap((q) => q.s.x.map(Number).filter(Number.isFinite));
      let a = lo; let b = hi;
      if (a == null) { a = Infinity; for (const v of vals) if (v < a) a = v; }
      if (b == null) { b = -Infinity; for (const v of vals) if (v > b) b = v; }
      const n = Math.min(200000, Math.floor((b - a) / step + 1e-6));
      const xs = Array.from({ length: Math.max(0, n) + 1 }, (_, i) => Number((a + i * step).toPrecision(12)));
      cols.push([csvCell(o.xLabel || 'x'), xs]);
      for (const { s } of cont) cols.push([csvCell(s.name || o.yLabel || 'y'), resample(s, xs).map((v) => (v == null ? '' : Number(v.toPrecision(10))))]);
    }
    for (const { s, k } of all) {
      if (curve(s)) continue;
      const n = Math.min((s.x || []).length, (s.y || []).length);
      const at = [];
      for (let i = 0; i < n; i++) if (inside(Number(s.x[i])) || (lo == null && hi == null)) at.push(i);
      cols.push([csvCell(`${o.xLabel || 'x'}${many ? ` (${s.name || k + 1})` : ''}`), at.map((i) => s.x[i])], [csvCell(s.name || o.yLabel || 'y'), at.map((i) => s.y[i])]);
    }
    let len = 0;
    for (const c of cols) if (c[1].length > len) len = c[1].length;
    const rows = [cols.map((c) => c[0]).join(',')];
    for (let i = 0; i < len; i++) rows.push(cols.map((c) => (i < c[1].length ? String(c[1][i]) : '')).join(','));
    return rows.join('\n') + '\n';
  }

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
    const more = doc.createElement('button');
    more.type = 'button';
    more.className = 'plot-more';
    more.textContent = '⋯';
    more.title = 'Grafik menüsü (sağ tık da açar)';
    more.setAttribute('aria-label', 'Grafik menüsü');
    more.setAttribute('aria-haspopup', 'menu');
    wrap.append(more);
    container.append(wrap);

    let raw = { ...opts };
    const fkey = () => `${(host.scope && host.scope()) || ''}|${raw.key || raw.ariaLabel || ''}|${raw.key ? '' : raw.yLabel || ''}`;
    const format = () => formats.get(fkey()) || null;
    const fresh = () => { o = withFormat(raw, format(), getDefaults()); };
    let o = null;
    fresh();
    let PAD = { l: 62, r: 14, t: 12, b: 40 };
    const undo = []; // önceki yakınlaştırmalar
    let layout = null; // son çizimin ölçekleri
    let hover = null; // {s, i}
    let hl = opts.highlight || null;
    let zoomRange = null; // {lo, hi, ylo?, yhi?}: yakınlaştırma (y: çizilen değer, logaritmik eksende üs)
    let drag = null; // {x0, x1, y0, y1, pan?}: sürükleme (tuval pikseli)

    const colors = () => ({
      text: cssVar(wrap, '--text', '#16202f'),
      muted: cssVar(wrap, '--muted', '#5b687d'),
      line: cssVar(wrap, '--line', '#d8e0ea'),
      bg: o.bg || cssVar(wrap, '--ink-0', '#ffffff'),
      series: (k, s) => s.color || (PALETTE[k % PALETTE.length].startsWith('--') ? cssVar(wrap, PALETTE[k % PALETTE.length], '#2563eb') : PALETTE[k % PALETTE.length]),
    });

    function data() {
      const out = [];
      for (const s of o.series || []) {
        const pts = [];
        const n = s.hidden ? 0 : Math.min((s.x || []).length, (s.y || []).length);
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

    /** Gösterge yerleşimi (birden çok adlı seri): sığmayan adlar alt satıra geçer. → [{k, s, x, row}] */
    function legend(w, forFile = false) {
      const named = (o.series || []).map((s, k) => ({ s, k })).filter((q) => q.s.name && !(forFile && q.s.hidden));
      if (named.length < 2 || !o.legend) return [];
      const kf = o.fontSize / FONT_SIZE;
      let x = PAD.l + 8; let row = 0;
      return named.map(({ s, k }) => {
        const len = 20 + tr(s.name).length * 6.5 * kf;
        if (x > PAD.l + 8 && x + len > w - PAD.r) { x = PAD.l + 8; row++; }
        const q = { k, s, x, row, len, h: 15 * kf };
        x += len + 10;
        return q;
      });
    }

    function compute(w, h, forFile = false) {
      const pts = data();
      const kf = o.fontSize / FONT_SIZE;
      PAD = { l: Math.round(62 * kf), r: 14, t: 12 + (o.title ? Math.round(o.fontSize * 1.25) + 8 : 0), b: Math.round(40 * kf) };
      const fix = o.fix;
      let xlo = Infinity; let xhi = -Infinity; let ylo = Infinity; let yhi = -Infinity;
      for (const ps of pts) {
        for (const p of ps) {
          if (p.x < xlo) xlo = p.x;
          if (p.x > xhi) xhi = p.x;
        }
      }
      if (o.xMin != null) xlo = o.xMin;
      if (o.xMax != null) xhi = o.xMax;
      if (fix.xMin != null) xlo = fix.xMin;
      if (fix.xMax != null) xhi = fix.xMax;
      if (zoomRange) { xlo = zoomRange.lo; xhi = zoomRange.hi; }
      const exactX = zoomRange || fix.xMin != null || fix.xMax != null;
      // y ölçeği görünen x aralığındaki noktalardan
      (o.series || []).forEach((s, k) => {
        for (const p of pts[k] || []) {
          if (p.x < Math.min(xlo, xhi) || p.x > Math.max(xlo, xhi)) continue;
          if (p.y < ylo) ylo = p.y;
          if (p.y > yhi) yhi = p.y;
          if (s.sticks && !o.yLog && ylo > 0) ylo = 0;
        }
      });
      const empty = !Number.isFinite(xlo) || !Number.isFinite(ylo);
      if (empty) {
        if (!Number.isFinite(xlo)) { xlo = 0; xhi = 1; }
        ylo = 0; yhi = 1;
      }
      if (o.yMin != null && !o.yLog) ylo = Math.min(ylo, o.yMin);
      if (o.yMax != null && !o.yLog) yhi = o.yMax;
      // Gösterge yazısı en yüksek pikin üstüne binmesin
      else if (!o.yLog) { const lg = legend(w, forFile); if (lg.length) yhi += (yhi - ylo) * ((lg[lg.length - 1].row * 15 * kf + 22 * kf) / Math.max(60, h - PAD.t - PAD.b)); }
      // Elle verilen y sınırları ve dikdörtgenle yakınlaştırma olduğu gibi uygulanır
      const log = (v) => (o.yLog ? (v > 0 ? Math.log10(v) : null) : v);
      const y0 = zoomRange && zoomRange.ylo != null ? zoomRange.ylo : fix.yMin != null ? log(fix.yMin) : null;
      const y1 = zoomRange && zoomRange.yhi != null ? zoomRange.yhi : fix.yMax != null ? log(fix.yMax) : null;
      if (y0 != null) ylo = y0;
      if (y1 != null) yhi = y1;
      if (!(yhi > ylo)) { if (y1 != null && y0 == null) ylo = yhi - 1; else yhi = ylo + 1; }
      const xt = o.integerX ? intTicks(xlo, xhi) : niceTicks(xlo, xhi, Math.max(2, Math.floor((w - PAD.l - PAD.r) / (80 * kf))));
      const yt = o.yLog ? logTicks(ylo, yhi) : niceTicks(ylo, yhi, Math.max(2, Math.floor((h - PAD.t - PAD.b) / (42 * kf))));
      if (y0 != null) yt.lo = ylo;
      if (y1 != null) yt.hi = yhi;
      if (y0 != null || y1 != null) yt.ticks = yt.ticks.filter((v) => v >= yt.lo - 1e-9 * yt.step && v <= yt.hi + 1e-9 * yt.step);
      // Uzun eksen değerleri (ondalık ya da üstel gösterim) kırpılmasın
      const longest = Math.max(0, ...yt.ticks.map((v) => yLabelOf(v, { yt }).length));
      const yTitle = wrapTitle(o.yLabel ? tr(o.yLabel) : '', (h - PAD.t - PAD.b + 20) / (5.2 * kf));
      PAD.l = Math.min(Math.round(w * 0.45), Math.max(PAD.l, Math.round((longest * 6.1 + (yTitle.length > 1 ? 34 : 26)) * kf)));
      const pw = Math.max(10, w - PAD.l - PAD.r);
      const ph = Math.max(10, h - PAD.t - PAD.b);
      // Yakınlaştırmada eksen tam seçilen aralıktır (güzel sayılara yuvarlanmaz)
      if (exactX) { xt.lo = Math.min(xlo, xhi); xt.hi = Math.max(xlo, xhi); xt.ticks = xt.ticks.filter((v) => v >= xt.lo - 1e-9 && v <= xt.hi + 1e-9); }
      const sx = (x) => PAD.l + (o.invertX ? (xt.hi - x) : (x - xt.lo)) / (xt.hi - xt.lo || 1) * pw;
      const sy = (y) => PAD.t + (o.invertY ? y - yt.lo : yt.hi - y) / (yt.hi - yt.lo || 1) * ph;
      const ix = (px) => (o.invertX ? xt.hi - ((px - PAD.l) / pw) * (xt.hi - xt.lo) : xt.lo + ((px - PAD.l) / pw) * (xt.hi - xt.lo));
      const iy = (py) => (o.invertY ? yt.lo + ((py - PAD.t) / ph) * (yt.hi - yt.lo) : yt.hi - ((py - PAD.t) / ph) * (yt.hi - yt.lo));
      return { pts, xt, yt, sx, sy, ix, iy, w, h, pw, ph, empty, exactX, forFile, yTitle };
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

    const xLabelOf = (v, L) => (o.xExp ? fmtExp(v, o.xDec ?? 1) : o.xDec != null ? fmtNum(v, o.xDec) : o.xFormat ? o.xFormat(v) : fmtNum(v, o.integerX ? 0 : decimalsFor(L.xt.step)));
    const yLabelOf = (v, L) => (o.yLog ? (Number.isInteger(v) ? pow10(v) : fmtExp(10 ** v, o.yDec ?? 1)) : o.yExp ? fmtExp(v, o.yDec ?? 1) : o.yDec != null ? fmtNum(v, o.yDec) : o.yFormat ? o.yFormat(v) : fmtNum(v, decimalsFor(L.yt.step)));

    /** Görünen aralıktaki noktalar (çizgi kenara dek sürsün diye komşularıyla). */
    function visible(L, ps) {
      let a = 0;
      let b = ps.length - 1;
      if (L.exactX) {
        const out = (p) => p.x < Math.min(L.xt.lo, L.xt.hi) || p.x > Math.max(L.xt.lo, L.xt.hi);
        while (a < ps.length - 1 && out(ps[a + 1]) && out(ps[a])) a++;
        while (b > a && out(ps[b - 1]) && out(ps[b])) b--;
      }
      return ps.slice(a, b + 1);
    }

    /** Çizim komutları: hem tuval hem SVG aynı listeden üretilir. */
    function scene(L, c) {
      const cmds = [];
      const { xt, yt, sx, sy } = L;
      // Izgara ve eksen etiketleri
      for (const v of yt.ticks) {
        const y = sy(v);
        if (o.grid !== 'none') cmds.push({ t: 'line', x1: PAD.l, y1: y, x2: PAD.l + L.pw, y2: y, c: c.line, w: 1 });
        cmds.push({ t: 'text', x: PAD.l - 6, y, s: yLabelOf(v, L), c: c.muted, a: 'end', b: 'middle' });
      }
      for (const v of xt.ticks) {
        const x = sx(v);
        if (o.grid === 'xy') cmds.push({ t: 'line', x1: x, y1: PAD.t, x2: x, y2: PAD.t + L.ph, c: c.line, w: 1 });
        cmds.push({ t: 'line', x1: x, y1: PAD.t + L.ph, x2: x, y2: PAD.t + L.ph + 4, c: c.muted, w: 1 });
        cmds.push({ t: 'text', x, y: PAD.t + L.ph + 7, s: xLabelOf(v, L), c: c.muted, a: 'middle', b: 'top' });
      }
      cmds.push({ t: 'line', x1: PAD.l, y1: PAD.t + L.ph, x2: PAD.l + L.pw, y2: PAD.t + L.ph, c: c.muted, w: 1 });
      cmds.push({ t: 'line', x1: PAD.l, y1: PAD.t, x2: PAD.l, y2: PAD.t + L.ph, c: c.muted, w: 1 });
      if (o.title) cmds.push({ t: 'text', x: PAD.l + L.pw / 2, y: 8, s: tr(o.title), c: c.text, a: 'middle', b: 'top', k: 1.25, bold: true });
      if (o.xLabel) cmds.push({ t: 'text', x: PAD.l + L.pw / 2, y: L.h - 4, s: tr(o.xLabel), c: c.text, a: 'middle', b: 'bottom' });
      L.yTitle.forEach((s, i, all) => cmds.push({ t: 'text', x: all.length > 1 ? 3 + i * 13 * (o.fontSize / FONT_SIZE) : 12, y: PAD.t + L.ph / 2, s, c: c.text, a: 'middle', b: 'top', rot: -90 }));
      // Seriler (çizim alanına kırpılır)
      cmds.push({ t: 'clip', x: PAD.l, y: PAD.t - 6, w: L.pw, h: L.ph + 6 });
      const base = o.yLog ? yt.lo : Math.max(yt.lo, Math.min(yt.hi, 0));
      const xa = Math.min(xt.lo, xt.hi);
      const xb = Math.max(xt.lo, xt.hi);
      const dots = []; // kenardaki noktalar yarım kalmasın diye kırpma alanının dışında çizilir
      (o.series || []).forEach((s, k) => {
        const ps = L.pts[k];
        if (!ps || !ps.length) return;
        const col = c.series(k, s);
        if (s.sticks) {
          for (const p of ps) {
            if (p.x < xa || p.x > xb) continue;
            const on = hl && hl.s === k && hl.i === p.i;
            const bar = s.barWidth ? Math.max(1.5, Math.abs(sx(p.x + s.barWidth / 2) - sx(p.x - s.barWidth / 2)) - 2) : 0;
            if (bar) { if (p.y !== 0) cmds.push({ t: 'line', x1: sx(p.x), y1: sy(base), x2: sx(p.x), y2: sy(p.y), c: col, w: on ? bar + 2 : bar }); continue; }
            cmds.push({ t: 'line', x1: sx(p.x), y1: sy(base), x2: sx(p.x), y2: sy(p.y), c: col, w: on ? 3 : (s.width || 1.5) });
          }
          return;
        }
        const vis = visible(L, ps);
        if (s.line !== false) cmds.push({ t: 'path', pts: vis.map((p) => [sx(p.x), sy(p.y)]), c: col, w: s.width || 2, dash: s.dash || null });
        if (showsMarkers(s, vis.length, L.pw)) {
          for (const p of vis) if (p.x >= xa && p.x <= xb && p.y >= yt.lo && p.y <= yt.hi) dots.push({ t: 'dot', x: sx(p.x), y: sy(p.y), r: 3, c: col, fill: c.bg });
        }
        // Noktaya yazılan etiket (ör. tepe yerleri)
        if (Array.isArray(s.labels)) {
          for (const p of vis) {
            const lab = s.labels[p.i];
            if (lab == null || lab === '' || p.x < xa || p.x > xb) continue;
            dots.push({ t: 'text', x: sx(p.x), y: sy(p.y) - 8, s: String(lab), c: col, a: 'middle', b: 'bottom', k: 0.9 });
          }
        }
      });
      cmds.push({ t: 'unclip' }, ...dots);
      if (drag && !drag.pan && !L.forFile && Math.abs(drag.x1 - drag.x0) > 3) {
        const box = twoWay(drag);
        cmds.push({ t: 'rect', x: Math.min(drag.x0, drag.x1), y: box ? Math.min(drag.y0, drag.y1) : PAD.t, w: Math.abs(drag.x1 - drag.x0), h: box ? Math.abs(drag.y1 - drag.y0) : L.ph, c: c.series(0, {}), a: 0.12 });
      }
      // Vurgulanan nokta
      const mark = (q, ring) => {
        if (!q || !L.pts[q.s]) return;
        const p = L.pts[q.s].find((pp) => pp.i === q.i);
        if (!p) return;
        if (p.x < xa || p.x > xb) return;
        const col = c.series(q.s, o.series[q.s]);
        cmds.push({ t: 'dot', x: sx(p.x), y: sy(p.y), r: ring ? 6 : 5, c: col, fill: ring ? 'none' : col, w: 2 });
      };
      mark(hl, false);
      if (hover && (!hl || hover.s !== hl.s || hover.i !== hl.i)) mark(hover, true);
      // Gösterge (birden çok seri)
      for (const { k, s, x, row, h: rh } of legend(L.w, L.forFile)) {
        const y = PAD.t + 9 + rh * row;
        cmds.push({ t: 'line', x1: x, y1: y, x2: x + 16, y2: y, c: s.hidden ? c.line : c.series(k, s), w: 2, dash: s.dash || null });
        cmds.push({ t: 'text', x: x + 20, y, s: tr(s.name), c: s.hidden ? c.muted : c.text, a: 'start', b: 'middle', strike: !!s.hidden });
      }
      if (L.empty && o.emptyText) cmds.push({ t: 'text', x: PAD.l + L.pw / 2, y: PAD.t + L.ph / 2, s: tr(o.emptyText), c: c.muted, a: 'middle', b: 'middle' });
      return cmds;
    }

    const font = (k = {}) => `${k.bold ? '600 ' : ''}${Math.round(o.fontSize * (k.k || 1) * 10) / 10}px "IBM Plex Sans", "Segoe UI", system-ui, sans-serif`;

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
      if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, w, h); }
      paint(g, scene(layout, c));
      canvas.setAttribute('aria-label', o.ariaLabel || [o.yLabel, o.xLabel].filter(Boolean).join(' – ') || 'Grafik');
    }

    function paint(g, cmds) {
      g.font = font();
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
        } else if (k.t === 'clip') {
          g.save(); g.beginPath(); g.rect(k.x, k.y, k.w, k.h); g.clip();
        } else if (k.t === 'unclip') {
          g.restore(); g.font = font();
        } else if (k.t === 'rect') {
          g.save(); g.globalAlpha = k.a; g.fillStyle = k.c; g.fillRect(k.x, k.y, k.w, k.h); g.restore();
        } else if (k.t === 'text') {
          g.fillStyle = k.c; g.textAlign = k.a === 'end' ? 'right' : k.a === 'middle' ? 'center' : 'left';
          g.textBaseline = k.b === 'top' ? 'top' : k.b === 'bottom' ? 'bottom' : 'middle';
          if (k.k || k.bold) g.font = font(k);
          if (k.strike) {
            const tw = g.measureText(k.s).width;
            g.strokeStyle = k.c; g.lineWidth = 1; g.setLineDash([]);
            g.beginPath(); g.moveTo(k.x, k.y); g.lineTo(k.x + tw, k.y); g.stroke();
          }
          if (k.rot) {
            g.save(); g.translate(k.x, k.y); g.rotate((k.rot * Math.PI) / 180); g.fillText(k.s, 0, 0); g.restore();
          } else g.fillText(k.s, k.x, k.y);
          if (k.k || k.bold) g.font = font();
        }
      }
    }

    const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

    function toSVG(w = 640, h = 360) {
      const L = compute(w, h, true);
      const c = colors();
      const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="IBM Plex Sans, Segoe UI, sans-serif" font-size="${o.fontSize}">`,
        `<rect width="100%" height="100%" fill="${esc(c.bg)}"/>`];
      let clipN = 0;
      for (const k of scene(L, c)) {
        if (k.t === 'clip') {
          clipN++;
          parts.push(`<clipPath id="pc${clipN}"><rect x="${k.x.toFixed(1)}" y="${k.y.toFixed(1)}" width="${k.w.toFixed(1)}" height="${k.h.toFixed(1)}"/></clipPath><g clip-path="url(#pc${clipN})">`);
        } else if (k.t === 'unclip') parts.push('</g>');
        else if (k.t === 'rect') continue;
        else if (k.t === 'line') parts.push(`<line x1="${k.x1.toFixed(1)}" y1="${k.y1.toFixed(1)}" x2="${k.x2.toFixed(1)}" y2="${k.y2.toFixed(1)}" stroke="${esc(k.c)}" stroke-width="${k.w}"${k.dash ? ` stroke-dasharray="${k.dash.join(' ')}"` : ''}/>`);
        else if (k.t === 'path') parts.push(`<polyline fill="none" stroke="${esc(k.c)}" stroke-width="${k.w}" stroke-linejoin="round"${k.dash ? ` stroke-dasharray="${k.dash.join(' ')}"` : ''} points="${k.pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}"/>`);
        else if (k.t === 'dot') parts.push(`<circle cx="${k.x.toFixed(1)}" cy="${k.y.toFixed(1)}" r="${k.r}" fill="${esc(k.fill || 'none')}" stroke="${esc(k.c)}" stroke-width="${k.w || 1.5}"/>`);
        else if (k.t === 'text') {
          const anchor = k.a === 'end' ? 'end' : k.a === 'middle' ? 'middle' : 'start';
          const base = k.b === 'top' ? 'hanging' : k.b === 'bottom' ? 'auto' : 'middle';
          const tr = k.rot ? ` transform="rotate(${k.rot} ${k.x.toFixed(1)} ${k.y.toFixed(1)})"` : '';
          parts.push(`<text x="${k.x.toFixed(1)}" y="${k.y.toFixed(1)}" fill="${esc(k.c)}" text-anchor="${anchor}" dominant-baseline="${base}"${k.k ? ` font-size="${(o.fontSize * k.k).toFixed(1)}"` : ''}${k.bold ? ' font-weight="600"' : ''}${tr}>${esc(k.s)}</text>`);
        }
      }
      parts.push('</svg>');
      return parts.join('\n');
    }

    function toCanvas(scale = 2, w = 640, h = 360) {
      const cv = doc.createElement('canvas');
      cv.width = Math.round(w * scale);
      cv.height = Math.round(h * scale);
      const g = cv.getContext('2d');
      const c = colors();
      g.scale(scale, scale);
      g.fillStyle = c.bg;
      g.fillRect(0, 0, w, h);
      paint(g, scene(compute(w, h, true), c));
      return cv;
    }
    const toPNG = (scale, w, h) => toCanvas(scale, w, h).toDataURL('image/png');
    /** Vektör EPS: w × h yerleşimi, width nokta (1/72 inç) genişliğe ölçeklenir. */
    const toEPS = (w, h, q = {}) => M3D.ImageIO.vectorEPS(scene(compute(w, h, true), colors()), { w, h, fontSize: o.fontSize, title: o.title || o.ariaLabel || o.yLabel, ...q });

    /** Seriler yan yana; ondalık ayırıcı nokta (hesap tablolarına doğrudan girer). */
    const toCSV = (q) => seriesCSV(q ? o : raw, q);

    function nearest(mx, my) {
      if (!layout) return null;
      let best = null;
      const xa = Math.min(layout.xt.lo, layout.xt.hi);
      const xb = Math.max(layout.xt.lo, layout.xt.hi);
      layout.pts.forEach((ps, s) => {
        const ser = (o.series || [])[s] || {};
        if (ser.pickable === false) return;
        for (const p of ps) {
          if (p.x < xa || p.x > xb) continue;
          const px = layout.sx(p.x);
          const py = layout.sy(p.y);
          let d;
          if (ser.sticks) {
            // Çizgide farenin çizgi boyunca herhangi bir yükseklikte olması yeter (çizginin üstünde kalırsa uzaklık eklenir)
            const top = Math.min(py, layout.sy(0));
            d = Math.hypot(px - mx, my < top ? top - my : 0);
            const half = ser.barWidth ? Math.abs(layout.sx(p.x + ser.barWidth / 2) - px) : 0;
            if (half && Math.abs(px - mx) <= half) d = my < top ? top - my : 0;
            if (d > 10) continue;
          } else d = Math.hypot(px - mx, py - my);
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

    const inPlot = (mx) => layout && mx >= PAD.l && mx <= PAD.l + layout.pw;
    const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    /** Sürükleme belirgin biçimde dikeyse dikdörtgen, değilse yalnız x aralığı seçilir. */
    const twoWay = (d) => Math.abs(d.y1 - d.y0) > Math.max(18, 0.1 * layout.ph);
    const clampX = (px) => Math.max(PAD.l, Math.min(PAD.l + layout.pw, px));
    const clampY = (py) => Math.max(PAD.t, Math.min(PAD.t + layout.ph, py));
    canvas.addEventListener('mousedown', (e) => {
      if (o.zoom === false || e.button !== 0) return;
      const [mx, my] = at(e);
      if (!inPlot(mx)) return;
      drag = { x0: mx, x1: mx, y0: clampY(my), y1: clampY(my) };
      if (e.shiftKey) {
        const { xt, yt } = layout;
        drag.pan = { from: zoomRange ? { ...zoomRange } : null, lo: xt.lo, hi: xt.hi, ylo: yt.lo, yhi: yt.hi, kx: (xt.hi - xt.lo) / layout.pw * (o.invertX ? -1 : 1), ky: (yt.hi - yt.lo) / layout.ph * (o.invertY ? -1 : 1) };
        canvas.style.cursor = 'grabbing';
        e.preventDefault();
      }
    });
    function panTo(d) {
      const p = d.pan;
      const dx = (d.x1 - d.x0) * p.kx; const dy = (d.y1 - d.y0) * p.ky;
      zoomRange = { lo: p.lo - dx, hi: p.hi - dx, ylo: p.ylo + dy, yhi: p.yhi + dy, y: o.yLabel };
    }
    const endDrag = (e) => {
      if (!drag) return false;
      const d = drag;
      drag = null;
      if (d.pan) {
        canvas.style.cursor = 'default';
        if (Math.hypot(d.x1 - d.x0, d.y1 - d.y0) <= 3) { zoomRange = d.pan.from; draw(); return false; }
        undo.push(d.pan.from);
        draw();
        if (o.onZoom) o.onZoom({ ...zoomRange });
        return true;
      }
      if (Math.abs(d.x1 - d.x0) <= 3) { draw(); return false; }
      const a = layout.ix(clampX(d.x0));
      const b = layout.ix(clampX(d.x1));
      const z = { lo: Math.min(a, b), hi: Math.max(a, b) };
      if (twoWay(d)) {
        const p = layout.iy(d.y0); const q = layout.iy(d.y1);
        Object.assign(z, { ylo: Math.min(p, q), yhi: Math.max(p, q), y: o.yLabel });
      } else if (zoomRange && zoomRange.ylo != null) Object.assign(z, { ylo: zoomRange.ylo, yhi: zoomRange.yhi, y: o.yLabel });
      setZoom(z, true);
      if (e) e.preventDefault();
      return true;
    };
    let suppressClick = false;
    const onUp = (e) => {
      if (!drag) return;
      if (endDrag(e)) { suppressClick = true; setTimeout(() => { suppressClick = false; }, 0); }
    };
    if (root.addEventListener) root.addEventListener('mouseup', onUp);
    canvas.addEventListener('dblclick', () => { if (o.zoom !== false && zoomRange) setZoom(null, true); });
    /** user: kullanıcının kendi yakınlaştırması (geri alınabilir). y aralığı başka bir niceliğe aitse düşülür. */
    function setZoom(rng, user = false) {
      if (user) { undo.push(zoomRange); if (undo.length > 50) undo.shift(); }
      const ok = (a, b) => Number.isFinite(a) && Number.isFinite(b) && b > a;
      zoomRange = rng && ok(rng.lo, rng.hi) ? { lo: rng.lo, hi: rng.hi } : null;
      if (zoomRange && ok(rng.ylo, rng.yhi) && (rng.y == null || rng.y === o.yLabel)) Object.assign(zoomRange, { ylo: rng.ylo, yhi: rng.yhi, y: o.yLabel });
      draw();
      if (o.onZoom) o.onZoom(zoomRange ? { ...zoomRange } : null);
    }
    function undoZoom() { if (undo.length) setZoom(undo.pop()); }
    /** Kullanıcının görünümü: birleştirir (null: grafiğin kendi görünümüne döner). */
    function setFormat(f) {
      const k = fkey();
      if (!f) formats.delete(k);
      else {
        formats.delete(k);
        formats.set(k, { ...f });
        while (formats.size > FORMAT_MAX) formats.delete(formats.keys().next().value);
      }
      fresh();
      draw();
    }
    function toggleSeries(k, hidden) {
      const s = (raw.series || [])[k];
      if (!s) return;
      const f = format() || {};
      const key = seriesKey(s, k);
      const own = { ...(f.series || {}) };
      own[key] = { ...(own[key] || {}), hidden: hidden == null ? !(own[key] && own[key].hidden) : !!hidden };
      setFormat({ ...f, series: own });
    }
    const legendAt = (mx, my) => (layout ? legend(layout.w).find((q) => mx >= q.x - 3 && mx <= q.x + q.len && Math.abs(my - (PAD.t + 9 + q.h * q.row)) <= q.h / 2) : null);
    const openMenu = (x, y) => { if (M3D.PlotProps) M3D.PlotProps.menu(api, { x, y }); };
    canvas.addEventListener('contextmenu', (e) => {
      if (!M3D.PlotProps) return;
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      openMenu(e.clientX || r.left + 20, e.clientY || r.top + 20);
    });
    more.addEventListener('click', () => { const r = more.getBoundingClientRect(); openMenu(r.left, r.bottom + 2); });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      if (drag) { drag.x1 = e.clientX - r.left; drag.y1 = clampY(e.clientY - r.top); if (drag.pan) panTo(drag); draw(); return; }
      const q = nearest(e.clientX - r.left, e.clientY - r.top);
      const changed = (q && (!hover || hover.s !== q.s || hover.i !== q.i)) || (!q && hover);
      hover = q ? { s: q.s, i: q.i } : null;
      canvas.style.cursor = (q && o.onPick) || legendAt(e.clientX - r.left, e.clientY - r.top) ? 'pointer' : 'default';
      if (changed) { draw(); showTip(hover); }
    });
    canvas.addEventListener('mouseleave', () => { hover = null; tip.hidden = true; draw(); });
    canvas.addEventListener('click', (e) => {
      if (suppressClick) return;
      const r = canvas.getBoundingClientRect();
      const lg = legendAt(e.clientX - r.left, e.clientY - r.top);
      if (lg) { toggleSeries(lg.k); return; }
      const q = nearest(e.clientX - r.left, e.clientY - r.top);
      if (q && o.onPick) { hl = { s: q.s, i: q.i }; draw(); o.onPick(q.s, q.i); }
    });
    canvas.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && undo.length) { e.preventDefault(); undoZoom(); return; }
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

    const api = {
      el: wrap,
      canvas,
      update(next) {
        raw = { ...raw, ...next };
        fresh();
        if (zoomRange && zoomRange.y != null && zoomRange.y !== o.yLabel) zoomRange = { lo: zoomRange.lo, hi: zoomRange.hi };
        if (next && 'highlight' in next) hl = next.highlight;
        draw();
      },
      /** Noktayı fareyle tıklanmış gibi seçer. */
      pick(s, i) { hl = { s, i }; draw(); if (o.onPick) o.onPick(s, i); },
      setHighlight(s, i) { hl = s == null ? null : { s, i }; draw(); },
      setZoom,
      zoom: () => (zoomRange ? { ...zoomRange } : null),
      undoZoom, canUndo: () => undo.length > 0, resetZoom: () => setZoom(null, true),
      format: () => ({ ...(format() || {}) }), setFormat, toggleSeries,
      options: () => o, raw: () => raw,
      markersShown: (k) => { const s = (o.series || [])[k]; const ps = layout && layout.pts[k]; return !!s && !s.sticks && !!ps && showsMarkers(s, visible(layout, ps).length, layout.pw); },
      axes: () => (layout ? { x: [layout.xt.lo, layout.xt.hi], y: o.yLog ? [10 ** layout.yt.lo, 10 ** layout.yt.hi] : [layout.yt.lo, layout.yt.hi] } : null),
      redraw: draw,
      toSVG, toPNG, toCanvas, toEPS, toCSV,
      destroy() { if (ro) ro.disconnect(); if (root.removeEventListener) root.removeEventListener('mouseup', onUp); wrap.remove(); },
    };
    wrap.__plot = api; // kapsayıcıdan grafiğe erişim (menü, çözümleme penceresi, testler)
    return api;
  }

  const api = { create, niceTicks, decimalsFor, fmtNum, fmtExp, withFormat, showsMarkers, wrapTitle, resample, seriesCSV, seriesKey, getDefaults, setDefaults, DASHES, PALETTE, host };
  M3D.Plot = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
