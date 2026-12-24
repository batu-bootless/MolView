/*
 * Bant yapısı + durum yoğunluğu (DOS) grafiği: iki pano tek enerji ekseni paylaşır (sıfır: değerlik bandı tepesi ya da Fermi düzeyi).
 *
 *   const p = M3D.BandPlot.create(kapsayıcı, veri, seçenekler) → {update(seçenekler), svg(w, h), bandsCSV(), dosCSV(), destroy()}
 *   veri: {bands {x, k, marks, E[spin][k][bant]}, dos {w, E, groups, proj, cap}, ref_eV, gap, metal}  (enerjiler eV)
 *   seçenekler: {lo, hi, sigma, mode 'l'|'el'|'site'|'none', hidden: Set, height}
 *
 * figure() saf bir işlevdir (SVG metni verir); dışa aktarma ve birim testleri onu kullanır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const PL = () => M3D.Plot || (typeof require === 'function' ? require('./plot.js') : null);
  const T = (tr, en) => (M3D.I18N && M3D.I18N.lang === 'en' ? en : tr);

  // Renk körlüğü denetiminden geçmiş sıra; altıdan çok grup "Diğer"de toplanır
  const COLORS = ['#2563eb', '#d97706', '#0d9488', '#6d28d9', '#ca8a04', '#be185d'];
  const OTHER = '#94a3b8';
  const SPIN = ['#1e293b', '#64748b']; // bantlar mürekkep renginde: renkler yalnız DOS gruplarını gösterir; ↓ kesik çizgili
  const MAX_GROUPS = COLORS.length;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (v, d) => PL().fmtNum(v, d);
  const show = (v, d) => fmt(v, d).replace('-', '−');

  /** İzdüşüm grupları: {key, label, idx: [grup no], color, weight}. mode: 'l' element + orbital, 'el' element, 'site' atom kümesi + orbital. */
  function grouping(dos, mode = 'l') {
    if (!dos || !dos.groups || mode === 'none') return [];
    const out = new Map();
    dos.groups.forEach((g, i) => {
      const key = mode === 'el' ? g.el : mode === 'site' ? `${g.el}${g.atoms[0]} ${g.l}` : `${g.el} ${g.l}`;
      const label = mode === 'site' ? `${g.el}${g.atoms.length > 1 ? ` (${g.atoms.slice(0, 3).join(', ')}${g.atoms.length > 3 ? '…' : ''})` : g.atoms[0]} ${g.l}` : key;
      if (!out.has(key)) out.set(key, { key, label, idx: [], weight: 0 });
      out.get(key).idx.push(i);
    });
    const list = [...out.values()];
    dos.proj.forEach((sp, s) => sp.forEach((k, n) => k.forEach((b, j) => { if (dos.E[s][n][j] == null) return; for (const q of list) for (const i of q.idx) q.weight += dos.w[n] * b[i]; })));
    if (list.length > MAX_GROUPS) {
      const keep = new Set(list.slice().sort((a, b) => b.weight - a.weight).slice(0, MAX_GROUPS - 1));
      const rest = list.filter((q) => !keep.has(q));
      const other = { key: '__other', label: T('Diğer', 'Other'), idx: rest.flatMap((q) => q.idx), weight: rest.reduce((s, q) => s + q.weight, 0), color: OTHER };
      const main = list.filter((q) => keep.has(q));
      main.forEach((q, i) => { q.color = COLORS[i]; });
      return [...main, other];
    }
    list.forEach((q, i) => { q.color = COLORS[i]; });
    return list;
  }

  /** Gauss genişletmeli durum yoğunluğu (durum/eV, hücre başına). Enerji ekseni ref'e göre. */
  function curves(dos, ref, { lo, hi, sigma = 0.1, n = 601, groups = [] } = {}) {
    const step = (hi - lo) / (n - 1);
    const e = Array.from({ length: n }, (_, i) => lo + i * step);
    const ns = dos.E.length;
    const total = Array.from({ length: ns }, () => new Float64Array(n));
    const part = groups.map(() => Array.from({ length: ns }, () => new Float64Array(n)));
    const c = dos.cap / (sigma * Math.sqrt(2 * Math.PI));
    const cut = 5 * sigma;
    dos.E.forEach((sp, s) => sp.forEach((k, q) => k.forEach((ev, b) => {
      if (ev == null) return;
      const x = ev - ref;
      const a = Math.max(0, Math.ceil((x - cut - lo) / step));
      const z = Math.min(n - 1, Math.floor((x + cut - lo) / step));
      if (a > z) return;
      const pr = dos.proj && dos.proj[s] && dos.proj[s][q] ? dos.proj[s][q][b] : null;
      const w = pr ? groups.map((g) => g.idx.reduce((t, i) => t + (pr[i] || 0), 0)) : [];
      for (let i = a; i <= z; i++) {
        const d = (e[i] - x) / sigma;
        const y = c * dos.w[q] * Math.exp(-0.5 * d * d);
        total[s][i] += y;
        for (let g = 0; g < w.length; g++) part[g][s][i] += y * w[g];
      }
    })));
    return { e, total, part };
  }

  /** Bant yolunun kesintisiz parçaları: [[ilk, son], …] (parça başında x yinelenir). */
  function pieces(bands) {
    const out = [];
    let a = 0;
    for (let i = 1; i <= bands.x.length; i++) if (i === bands.x.length || bands.x[i] - bands.x[i - 1] < 1e-9) { out.push([a, i - 1]); a = i; }
    return out;
  }
  /** Aynı yerdeki özel noktalar birleşir: U|K. */
  function ticks(marks) {
    const out = [];
    for (const m of marks) {
      const last = out[out.length - 1];
      if (last && Math.abs(last.x - m.x) < 1e-9) { if (last.label !== m.label) last.label += `|${m.label}`; } else out.push({ x: m.x, label: m.label });
    }
    return out;
  }
  const niceName = (s) => (/^-?[\d.,/;]+$/.test(s) ? '' : s.replace(/(\D)(\d)$/, (_, a, b) => a + '₀₁₂₃₄₅₆₇₈₉'[b]));

  /** Bir enerjinin yoldaki yeri: {i, x} ya da null. */
  function locate(bands, spin, eV) {
    let best = null;
    bands.E[spin].forEach((row, i) => { for (const v of row) if (v != null && Math.abs(v - eV) < 2e-3 && !best) best = { i, x: bands.x[i] }; });
    return best;
  }

  /** Görünür enerji aralığı: boş bant tepesi ve derin iç bantlar kırpılır. */
  function range(data) {
    const v = [];
    for (const src of [data.bands, data.dos]) if (src) src.E.forEach((s) => s.forEach((k) => k.forEach((x) => { if (x != null) v.push(x - data.ref_eV); })));
    if (!v.length) return { lo: -10, hi: 10 };
    const lo = v.reduce((a, b) => (b > -14 ? Math.min(a, b) : a), 0); // −14 eV altındaki iç bantlar çerçeveye girmez
    const hi = v.reduce((a, b) => Math.max(a, b), 0);
    return { lo: Math.floor(Math.max(-14, lo - 1)), hi: Math.ceil(Math.min(Math.max(8, data.gap ? data.gap.value_eV + 4 : 8), hi + 0.5)) };
  }

  /** Çizim: {svg, box: {bands, dos, y0, y1, lo, hi}, groups, dosMax}. */
  function figure(data, o = {}) {
    const w = o.width || 620;
    const H = o.height || 380;
    const auto = range(data);
    const lo = Number.isFinite(o.lo) ? o.lo : auto.lo;
    const hi = Number.isFinite(o.hi) && o.hi > lo ? o.hi : Math.max(lo + 1, auto.hi);
    const ink = { text: '#16202f', muted: '#5b687d', line: '#d8e0ea', bg: '#ffffff', font: 'system-ui, sans-serif', ...(o.theme || {}) };
    const groups = grouping(data.dos, o.mode || 'l');
    const shown = groups.filter((g) => !(o.hidden && o.hidden.has(g.key)));
    const legend = [];
    if (o.legend) {
      if (data.bands && data.bands.E.length > 1) legend.push({ label: T('spin ↑', 'spin ↑'), color: SPIN[0] }, { label: T('spin ↓', 'spin ↓'), color: SPIN[1], dash: '5 3' });
      if (data.dos) legend.push({ label: T('Toplam DOS', 'Total DOS'), color: ink.muted }, ...shown);
    }
    const top = 12 + (legend.length ? 18 : 0);
    const L = 56;
    const R = 12;
    const B = data.bands ? 28 : 40;
    const y0 = H - (data.dos ? 40 : B);
    const y1 = top;
    const inner = w - L - R;
    const gapW = data.bands && data.dos ? 12 : 0;
    const wb = data.bands ? (data.dos ? Math.round((inner - gapW) * 0.66) : inner) : 0;
    const bx = data.bands ? { x0: L, x1: L + wb } : null;
    const dx = data.dos ? { x0: L + wb + gapW, x1: w - R } : null;
    const Y = (e) => y0 - ((e - lo) / (hi - lo)) * (y0 - y1);
    const f1 = (v) => (Math.round(v * 10) / 10).toString();
    const s = [];
    const txt = (x, y, t, a = {}) => s.push(`<text x="${f1(x)}" y="${f1(y)}" fill="${a.fill || ink.muted}" font-size="${a.size || 11}" text-anchor="${a.anchor || 'middle'}"${a.weight ? ` font-weight="${a.weight}"` : ''}${a.rot ? ` transform="rotate(${a.rot} ${f1(x)} ${f1(y)})"` : ''}>${esc(t)}</text>`);
    const uid = `bp${(figure.n = (figure.n || 0) + 1)}`;
    s.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" font-family="${esc(ink.font)}" role="img" aria-label="${esc(o.ariaLabel || T('Bant yapısı ve durum yoğunluğu', 'Band structure and density of states'))}">`);
    s.push(`<rect width="${w}" height="${H}" fill="${ink.bg}"/>`);
    let lx = L;
    for (const g of legend) {
      s.push(`<line x1="${f1(lx)}" x2="${f1(lx + 16)}" y1="10" y2="10" stroke="${g.color}" stroke-width="2.4"${g.dash ? ` stroke-dasharray="${g.dash}"` : ''}/>`);
      txt(lx + 21, 14, g.label, { anchor: 'start', fill: ink.text });
      lx += 34 + g.label.length * 6.4;
    }
    // Ortak enerji ekseni
    const tk = PL().niceTicks(lo, hi, 7);
    const dec = PL().decimalsFor(tk.step);
    for (const t of tk.ticks) {
      if (t < lo - 1e-9 || t > hi + 1e-9) continue;
      for (const p of [bx, dx]) if (p) s.push(`<line x1="${p.x0}" x2="${p.x1}" y1="${f1(Y(t))}" y2="${f1(Y(t))}" stroke="${ink.line}" stroke-width="1"/>`);
      txt(L - 7, Y(t) + 4, show(t, dec), { anchor: 'end' });
    }
    txt(14, (y0 + y1) / 2, data.metal ? 'E − E(Fermi) (eV)' : 'E − E(VBM) (eV)', { rot: -90, size: 11.5 });
    s.push(`<defs>${bx ? `<clipPath id="${uid}b"><rect x="${bx.x0}" y="${y1}" width="${bx.x1 - bx.x0}" height="${y0 - y1}"/></clipPath>` : ''}${dx ? `<clipPath id="${uid}d"><rect x="${dx.x0}" y="${y1}" width="${dx.x1 - dx.x0}" height="${y0 - y1}"/></clipPath>` : ''}</defs>`);

    let X = null;
    if (bx) {
      const b = data.bands;
      const xm = b.x[b.x.length - 1] || 1;
      X = (v) => bx.x0 + (v / xm) * (bx.x1 - bx.x0);
      const tick = ticks(b.marks);
      let prev = -Infinity;
      for (const t of tick) {
        s.push(`<line x1="${f1(X(t.x))}" x2="${f1(X(t.x))}" y1="${y1}" y2="${y0}" stroke="${ink.line}" stroke-width="1.2"/>`);
        const name = niceNameOf(t.label);
        const half = name.length * 3.4;
        if (X(t.x) - half > prev + 3) { txt(X(t.x), y0 + 16, name, { size: 12, fill: ink.text }); prev = X(t.x) + half; }
      }
      const pc = pieces(b);
      s.push(`<g clip-path="url(#${uid}b)" fill="none" stroke-linejoin="round">`);
      for (let sp = b.E.length - 1; sp >= 0; sp--) {
        const nb = Math.max(...b.E[sp].map((r) => r.length));
        let d = '';
        for (let j = 0; j < nb; j++) {
          for (const [a, z] of pc) {
            let pen = false;
            let vis = false;
            let part = '';
            for (let i = a; i <= z; i++) {
              const v = b.E[sp][i][j];
              if (v == null) { pen = false; continue; }
              const e = v - data.ref_eV;
              if (e > lo && e < hi) vis = true;
              part += `${pen ? 'L' : 'M'}${f1(X(b.x[i]))} ${f1(Math.max(-4000, Math.min(4000, Y(e))))}`;
              pen = true;
            }
            if (vis) d += part;
          }
        }
        s.push(`<path data-spin="${sp}" d="${d}" stroke="${SPIN[sp]}" stroke-width="1.6"${sp ? ' stroke-dasharray="5 3"' : ''}/>`);
      }
      s.push('</g>');
      s.push(`<rect x="${bx.x0}" y="${y1}" width="${bx.x1 - bx.x0}" height="${y0 - y1}" fill="none" stroke="${ink.muted}" stroke-width="0.8" opacity="0.6"/>`);
    }
    let dosMax = 0;
    let cv = null;
    if (dx) {
      cv = curves(data.dos, data.ref_eV, { lo, hi, sigma: o.sigma || 0.1, groups: shown });
      const polar = cv.total.length > 1;
      dosMax = Math.max(1e-6, ...cv.total.map((t) => t.reduce((a, b) => Math.max(a, b), 0))) * 1.05;
      const mid = polar ? (dx.x0 + dx.x1) / 2 : dx.x0;
      const sc = (polar ? (dx.x1 - dx.x0) / 2 : dx.x1 - dx.x0) / dosMax;
      const XD = (v, sp) => mid + (sp ? -1 : 1) * v * sc;
      const line = (arr, sp) => cv.e.map((e, i) => `${i ? 'L' : 'M'}${f1(XD(arr[i], sp))} ${f1(Y(e))}`).join('');
      // Grup eğrisi: durumun olmadığı yerde çizgi kesilir (eksen üstünde renkli çizgiler birikmesin)
      const broken = (arr, sp) => { const on = arr.map((q) => q > 0.004 * dosMax); return cv.e.map((e, i) => (on[i] || on[i - 1] || on[i + 1] ? `${i && (on[i - 1] || on[i] || on[i - 2]) ? 'L' : 'M'}${f1(XD(arr[i], sp))} ${f1(Y(e))}` : '')).join(''); };
      s.push(`<g clip-path="url(#${uid}d)">`);
      cv.total.forEach((t, sp) => {
        const l = line(t, sp);
        s.push(`<path d="${l}L${f1(mid)} ${f1(Y(hi))}L${f1(mid)} ${f1(Y(lo))}Z" fill="${ink.muted}" opacity="0.13"/><path data-dos="total" d="${l}" fill="none" stroke="${ink.muted}" stroke-width="1.4"/>`);
      });
      shown.forEach((g, i) => cv.part[i].forEach((t, sp) => s.push(`<path data-dos="${esc(g.key)}" d="${broken(t, sp)}" fill="none" stroke="${g.color}" stroke-width="1.8" stroke-linejoin="round"/>`)));
      if (polar) s.push(`<line x1="${f1(mid)}" x2="${f1(mid)}" y1="${y1}" y2="${y0}" stroke="${ink.muted}" stroke-width="0.8"/>`);
      s.push('</g>');
      s.push(`<rect x="${dx.x0}" y="${y1}" width="${dx.x1 - dx.x0}" height="${y0 - y1}" fill="none" stroke="${ink.muted}" stroke-width="0.8" opacity="0.6"/>`);
      let dt = PL().niceTicks(0, dosMax, polar ? 2 : 3);
      for (let n = 3; n < 8 && !dt.ticks.some((q) => q > 0 && q <= dosMax); n++) dt = PL().niceTicks(0, dosMax, n);
      const dd = PL().decimalsFor(dt.step);
      for (const t of dt.ticks) if (t <= dosMax) for (const sp of polar && t ? [0, 1] : [0]) txt(Math.max(dx.x0 + 4, XD(t, sp)), y0 + 14, fmt(t, dd), { size: 10.5 });
      if (polar) { txt((mid + dx.x1) / 2, y1 + 13, '↑', { size: 13, fill: ink.text }); txt((mid + dx.x0) / 2, y1 + 13, '↓', { size: 13, fill: ink.text }); }
      txt((dx.x0 + dx.x1) / 2, y0 + 30, T('DOS (durum/eV)', 'DOS (states/eV)'), { size: 11.5 });
    }
    // Sıfır çizgisi ve bant uçları
    if (lo < 0 && hi > 0) for (const p of [bx, dx]) if (p) s.push(`<line data-zero="1" x1="${p.x0}" x2="${p.x1}" y1="${f1(Y(0))}" y2="${f1(Y(0))}" stroke="${ink.text}" stroke-width="1" stroke-dasharray="4 3" opacity="0.75"/>`);
    if (bx && data.gap) {
      const g = data.gap;
      const ends = [[g.vbm_eV, g.vbm_spin || 0], [g.cbm_eV, g.cbm_spin || 0]].map(([e, sp]) => ({ e: e - data.ref_eV, at: locate(data.bands, sp, e) }));
      for (const q of ends) if (q.at && q.e >= lo && q.e <= hi) s.push(`<circle data-edge="1" cx="${f1(X(q.at.x))}" cy="${f1(Y(q.e))}" r="4.5" fill="${ink.text}" stroke="${ink.bg}" stroke-width="2"/>`);
      const px = Y(0) - Y(g.value_eV);
      if (px > 20 && g.value_eV < hi) {
        const t = `Eg = ${fmt(g.value_eV, 2)} eV`;
        const cx = (bx.x0 + bx.x1) / 2;
        const ww = t.length * 6.6 + 10;
        s.push(`<rect x="${f1(cx - ww / 2)}" y="${f1((Y(0) + Y(g.value_eV)) / 2 - 9)}" width="${f1(ww)}" height="18" rx="4" fill="${ink.bg}" opacity="0.88"/>`);
        txt(cx, (Y(0) + Y(g.value_eV)) / 2 + 4, t, { size: 12, fill: ink.text, weight: 600 });
      }
    }
    s.push('</svg>');
    return { svg: s.join(''), box: { bands: bx, dos: dx, y0, y1, lo, hi, width: w, height: H }, groups, shown, curves: cv, dosMax };
  }
  const niceNameOf = (label) => label.split('|').map(niceName).filter(Boolean).join('|');

  /* ---------- Etkileşimli bileşen ---------- */
  function create(container, data, opts = {}) {
    const doc = container.ownerDocument;
    const wrap = doc.createElement('div');
    wrap.className = 'band-plot';
    const holder = doc.createElement('div');
    const cross = doc.createElement('div');
    cross.className = 'band-cross';
    cross.hidden = true;
    const dot = doc.createElement('div');
    dot.className = 'band-dot';
    dot.hidden = true;
    const tip = doc.createElement('div');
    tip.className = 'plot-tip band-tip';
    tip.hidden = true;
    wrap.append(holder, cross, dot, tip);
    container.append(wrap);
    let o = { height: 380, ...opts };
    let fig = null;
    let width = 0;
    const theme = () => {
      const g = (n, d) => { try { return root.getComputedStyle(wrap).getPropertyValue(n).trim() || d; } catch { return d; } };
      return { text: g('--text', '#16202f'), muted: g('--muted', '#5b687d'), line: g('--line', '#d8e0ea'), bg: g('--ink-0', '#ffffff') };
    };
    function draw() {
      width = Math.max(300, Math.round(wrap.clientWidth || 620));
      fig = figure(data, { ...o, width, theme: theme() });
      holder.innerHTML = fig.svg; // yalnız figure() çıktısı; metinler esc() ile kaçırılır
      hide();
    }
    function hide() { cross.hidden = dot.hidden = tip.hidden = true; }
    function place(x, y, lines) {
      tip.textContent = '';
      for (const [c, t] of lines) {
        const r = doc.createElement('div');
        if (c) { const q = doc.createElement('span'); q.className = 'calc-layer-dot'; q.style.background = c; r.append(q); }
        r.append(t);
        tip.append(r);
      }
      tip.hidden = false;
      const tw = tip.offsetWidth;
      tip.style.left = `${x + 14 + tw > width ? Math.max(0, x - tw - 12) : x + 14}px`;
      tip.style.top = `${Math.max(0, Math.min(o.height - tip.offsetHeight, y - 14))}px`;
    }
    function move(ev) {
      const r = holder.getBoundingClientRect();
      const x = (ev.clientX - r.left) * (width / (r.width || width));
      const y = ev.clientY - r.top;
      const { bands: b, dos: d, y0, y1, lo, hi } = fig.box;
      if (y < y1 || y > y0) { hide(); return; }
      const E = lo + ((y0 - y) / (y0 - y1)) * (hi - lo);
      if (b && x >= b.x0 && x <= b.x1) {
        const B = data.bands;
        const xm = B.x[B.x.length - 1] || 1;
        const t = ((x - b.x0) / (b.x1 - b.x0)) * xm;
        let i = 0;
        B.x.forEach((v, j) => { if (Math.abs(v - t) < Math.abs(B.x[i] - t)) i = j; });
        let best = null;
        B.E.forEach((s, sp) => s[i].forEach((v, j) => { if (v != null && (!best || Math.abs(v - data.ref_eV - E) < Math.abs(best.e - E))) best = { e: v - data.ref_eV, j, sp }; }));
        if (!best) { hide(); return; }
        const px = b.x0 + (B.x[i] / xm) * (b.x1 - b.x0);
        const py = y0 - ((best.e - lo) / (hi - lo)) * (y0 - y1);
        Object.assign(cross.style, { left: `${px}px`, top: `${y1}px`, width: '1px', height: `${y0 - y1}px` });
        Object.assign(dot.style, { left: `${px}px`, top: `${py}px`, background: SPIN[best.sp] });
        cross.hidden = false;
        dot.hidden = py < y1 || py > y0;
        const m = B.marks.find((q) => Math.abs(q.x - B.x[i]) < 1e-4);
        place(px, y, [[null, `${m && niceName(m.label) ? `${niceName(m.label)} · ` : ''}k = (${B.k[i].map((v) => show(v, 3)).join('; ')})`],
          [null, `${T('Bant', 'Band')} ${best.j + 1}${B.E.length > 1 ? (best.sp ? ' ↓' : ' ↑') : ''}: ${show(best.e, 3)} eV`]]);
      } else if (d && x >= d.x0 && x <= d.x1) {
        const c = fig.curves;
        const i = Math.max(0, Math.min(c.e.length - 1, Math.round(((E - lo) / (hi - lo)) * (c.e.length - 1))));
        Object.assign(cross.style, { left: `${d.x0}px`, top: `${y}px`, width: `${d.x1 - d.x0}px`, height: '1px' });
        cross.hidden = false;
        dot.hidden = true;
        const val = (a) => a.map((t) => fmt(t[i], 2)).join(' / ');
        place(x, y, [[null, `${show(c.e[i], 2)} eV`], ['#5b687d', `${T('Toplam', 'Total')}: ${val(c.total)}`], ...fig.shown.map((g, j) => [g.color, `${g.label}: ${val(c.part[j])}`])]);
      } else hide();
    }
    holder.addEventListener('mousemove', move);
    holder.addEventListener('mouseleave', hide);
    let ro = null;
    if (typeof root.ResizeObserver === 'function') { ro = new root.ResizeObserver(() => { if (Math.abs((wrap.clientWidth || width) - width) > 2) draw(); }); ro.observe(wrap); }
    draw();
    return {
      update(n) { o = { ...o, ...n }; draw(); },
      options: () => ({ ...o, lo: fig.box.lo, hi: fig.box.hi }),
      groups: () => fig.groups,
      svg: (w = 760, H = 460) => figure(data, { ...o, width: w, height: H, legend: true }).svg,
      bandsCSV: () => bandsCSV(data),
      dosCSV: () => dosCSV(data, { ...o, lo: fig.box.lo, hi: fig.box.hi }),
      destroy() { if (ro) ro.disconnect(); wrap.remove(); },
    };
  }

  function bandsCSV(data) {
    const b = data.bands;
    const head = ['x', 'k1', 'k2', 'k3', 'nokta'];
    b.E.forEach((s, sp) => { const n = Math.max(...s.map((r) => r.length)); for (let j = 0; j < n; j++) head.push(`${b.E.length > 1 ? (sp ? 'asagi_' : 'yukari_') : 'bant_'}${j + 1} (eV)`); });
    const rows = [head.join(',')];
    b.x.forEach((x, i) => {
      const m = b.marks.find((q) => Math.abs(q.x - x) < 1e-9);
      rows.push([x.toFixed(6), ...b.k[i].map((v) => v.toFixed(6)), m ? m.label.replace(/,/g, ' ') : '', ...b.E.flatMap((s) => s[i].map((v) => (v == null ? '' : (v - data.ref_eV).toFixed(4))))].join(','));
    });
    return `${rows.join('\n')}\n`;
  }
  function dosCSV(data, o = {}) {
    const g = grouping(data.dos, o.mode || 'l');
    const r = { ...range(data), ...(Number.isFinite(o.lo) ? { lo: o.lo } : {}), ...(Number.isFinite(o.hi) ? { hi: o.hi } : {}) };
    const c = curves(data.dos, data.ref_eV, { ...r, sigma: o.sigma || 0.1, n: 1201, groups: g });
    const sp = c.total.length > 1 ? [' yukari', ' asagi'] : [''];
    const rows = [['E (eV)', ...sp.map((s) => `toplam${s}`), ...g.flatMap((q) => sp.map((s) => `"${q.label}${s}"`))].join(',')];
    c.e.forEach((e, i) => rows.push([e.toFixed(4), ...c.total.map((t) => t[i].toFixed(5)), ...c.part.flatMap((p) => p.map((t) => t[i].toFixed(5)))].join(',')));
    return `${rows.join('\n')}\n`;
  }

  M3D.BandPlot = { create, figure, curves, grouping, range, ticks, pieces, bandsCSV, dosCSV, COLORS };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.BandPlot;
})(typeof window !== 'undefined' ? window : globalThis);
