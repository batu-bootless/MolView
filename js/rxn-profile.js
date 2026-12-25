/*
 * Tepkime enerji profili (saf hesap ve SVG; DOM yok).
 *
 *   metrics(levels)              → { barriers, span, overall, top, rate }  engeller ve toplam
 *   layout(paths, opts)          → { W, H, paths: [{ name, color, items: [{x0,x1,y,level}] }], scale }
 *   svg(paths, opts)             → çok yollu, çok basamaklı diyagramın SVG metni
 *   csv(paths, opts)             → yol, basamak, etiket, tür, değer ve bir öncekine göre fark
 *   normalize(paths)             → eksik alanları tamamlanmış kopya
 *
 * paths: [{ name, color?, levels: [{ label, value, kind: 'min'|'ts', note? }] }]
 * Değerler ilk yolun ilk seviyesine göre verilmiş sayılardır (çizim bunları olduğu gibi kullanır).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const COLORS = ['#1d4ed8', '#b45309', '#0f766e', '#be185d', '#6d28d9', '#475569'];
  const fin = (v) => Number.isFinite(v);
  const U = () => M3D.QMUnits || (typeof require === 'function' ? require('./qm-units.js') : null);
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function normalize(paths) {
    return (paths || []).map((p, i) => ({
      name: p.name || `Yol ${i + 1}`,
      color: p.color || COLORS[i % COLORS.length],
      levels: (p.levels || []).map((l, k) => ({
        label: l.label || `${k + 1}`,
        value: fin(l.value) ? l.value : NaN,
        kind: l.kind === 'ts' ? 'ts' : 'min',
        note: l.note || '',
      })),
    }));
  }

  /**
   * Engeller ve özetler. Engel: bir geçiş durumunun kendinden önceki en son minimumdan farkı.
   * span: en yüksek geçiş durumu ile ondan önceki en düşük minimum arasındaki fark (hız belirleyen aralık).
   */
  function metrics(levels) {
    const L = (levels || []).filter((l) => fin(l.value));
    if (!L.length) return { barriers: [], span: null, overall: null, top: null, rate: null };
    const barriers = [];
    let lastMin = L[0].kind === 'ts' ? null : L[0];
    let lastMinIdx = 0;
    L.forEach((l, k) => {
      if (l.kind === 'ts') {
        if (lastMin) barriers.push({ from: lastMin.label, at: l.label, index: k, value: l.value - lastMin.value, back: null });
      } else {
        const b = barriers[barriers.length - 1];
        if (b && b.back == null && k > b.index) b.back = L[b.index].value - l.value;
        lastMin = l;
        lastMinIdx = k;
      }
    });
    const tss = L.filter((l) => l.kind === 'ts');
    const top = tss.length ? tss.reduce((m, l) => (l.value > m.value ? l : m), tss[0]) : null;
    // Hız belirleyen aralık: her geçiş durumu ile kendinden önceki en düşük minimum arasındaki en büyük fark
    let span = null;
    let rate = null;
    L.forEach((l, i) => {
      if (l.kind !== 'ts') return;
      let lo = null;
      for (let k = i - 1; k >= 0; k--) if (L[k].kind !== 'ts' && (lo == null || L[k].value < lo.value)) lo = L[k];
      if (!lo) lo = L[0];
      const d = l.value - lo.value;
      if (span == null || d > span) { span = d; rate = { ts: l.label, from: lo.label, value: d }; }
    });
    return { barriers, span, overall: L[L.length - 1].value - L[0].value, top: top ? top.value : null, rate, lastMinIdx };
  }

  /** Yolların yerleşimi: ilk seviye ortaktır, basamaklar eşit aralıklıdır. */
  function layout(paths, opts = {}) {
    const P = normalize(paths).filter((p) => p.levels.length);
    const W = opts.width || 760;
    const H = opts.height || 460;
    const pad = { l: 66, r: 18, t: opts.title ? 46 : 22, b: P.length > 1 ? 70 : 54 };
    const steps = Math.max(1, ...P.map((p) => p.levels.length));
    const vals = P.flatMap((p) => p.levels.map((l) => l.value)).filter(fin);
    const lo = Math.min(0, ...vals);
    const hi = Math.max(0, ...vals);
    const span = hi - lo || 1;
    const top = pad.t + 16;
    const bot = H - pad.b;
    const y = (v) => bot - ((v - lo) / span) * (bot - top);
    const slot = (W - pad.l - pad.r) / steps;
    const bar = Math.min(96, slot * 0.52);
    const out = P.map((p) => ({
      name: p.name,
      color: p.color,
      items: p.levels.map((l, k) => {
        const x0 = pad.l + slot * k + (slot - bar) / 2;
        return { x0, x1: x0 + bar, y: fin(l.value) ? y(l.value) : null, level: l, step: k };
      }),
    }));
    return { W, H, pad, slot, bar, lo, hi, y, steps, paths: out };
  }

  function svg(paths, opts = {}) {
    const L = layout(paths, opts);
    const unit = opts.unit || 'kcal/mol';
    const dec = opts.decimals != null ? opts.decimals : 1;
    const qname = opts.quantity || 'ΔG';
    const fmt = (v) => (U() ? U().fmt(v, dec) : v.toFixed(dec).replace('.', ','));
    const { W, H, pad } = L;
    let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Inter, Segoe UI, sans-serif">`;
    out += `<rect width="${W}" height="${H}" fill="#ffffff"/>`;
    if (opts.title) out += `<text x="${W / 2}" y="28" text-anchor="middle" font-size="16" font-weight="600" fill="#111827">${esc(opts.title)}</text>`;
    if (!L.paths.length) return `${out}<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="#6b7280">Seviye yok</text></svg>`;
    // Eksen ve sıfır çizgisi
    out += `<line x1="${pad.l - 12}" y1="${pad.t}" x2="${pad.l - 12}" y2="${H - pad.b + 8}" stroke="#9ca3af"/>`;
    out += `<text transform="translate(18 ${(pad.t + H - pad.b) / 2}) rotate(-90)" text-anchor="middle" font-size="12" fill="#374151">${esc(qname)} (${esc(unit)})</text>`;
    const y0 = L.y(0);
    out += `<line x1="${pad.l - 12}" y1="${y0}" x2="${W - pad.r}" y2="${y0}" stroke="#e5e7eb" stroke-dasharray="3 5"/>`;
    out += `<text x="${pad.l - 16}" y="${y0 + 4}" text-anchor="end" font-size="11" fill="#6b7280">0</text>`;
    // Yollar
    const drawn = new Map(); // basamak → yazılmış etiketlerin y değerleri (üst üste binmesin)
    L.paths.forEach((p, pi) => {
      const off = (pi - (L.paths.length - 1) / 2) * 4; // çakışan seviyeler ayrışsın
      p.items.forEach((it, k) => {
        if (it.y == null) return;
        const prev = p.items[k - 1];
        if (prev && prev.y != null) out += `<line x1="${(prev.x1 + off).toFixed(1)}" y1="${(prev.y + off).toFixed(1)}" x2="${(it.x0 + off).toFixed(1)}" y2="${(it.y + off).toFixed(1)}" stroke="${p.color}" stroke-width="1.2" stroke-dasharray="5 4" opacity="0.8"/>`;
        out += `<line x1="${(it.x0 + off).toFixed(1)}" y1="${(it.y + off).toFixed(1)}" x2="${(it.x1 + off).toFixed(1)}" y2="${(it.y + off).toFixed(1)}" stroke="${p.color}" stroke-width="3.2" stroke-linecap="round"${it.level.kind === 'ts' ? ' stroke-dasharray="10 3"' : ''}/>`;
        const taken = drawn.get(k) || [];
        const base = it.y + off;
        const tries = [base - 8, base + 15, base - 21, base + 28, base - 34, base + 41];
        const free = (v) => v >= pad.t + 10 && v <= H - pad.b - 6 && !taken.some((q) => Math.abs(q - v) < 12);
        const ty = tries.find(free) != null ? tries.find(free) : base - 8;
        taken.push(ty);
        drawn.set(k, taken);
        out += `<text x="${(it.x0 + L.bar / 2 + off).toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="600" fill="${L.paths.length > 1 ? p.color : '#111827'}">${esc(fmt(it.level.value))}</text>`;
        if (pi === 0 || L.paths.length === 1) out += `<text x="${(it.x0 + L.bar / 2).toFixed(1)}" y="${H - pad.b + 20}" text-anchor="middle" font-size="11.5" fill="#374151">${esc(it.level.label)}${it.level.kind === 'ts' ? ' ‡' : ''}</text>`;
      });
      // Engel okları
      const m = metrics(p.items.map((q) => q.level));
      for (const b of m.barriers) {
        const it = p.items[b.index];
        const prevMin = [...p.items.slice(0, b.index)].reverse().find((q) => q.level.kind !== 'ts' && q.y != null);
        if (!it || it.y == null || !prevMin) continue;
        const x = (it.x0 + off) - 7;
        out += `<line x1="${x.toFixed(1)}" y1="${(prevMin.y + off).toFixed(1)}" x2="${x.toFixed(1)}" y2="${(it.y + off).toFixed(1)}" stroke="${p.color}" stroke-width="1" opacity="0.65" marker-end="url(#rp-ar)"/>`;
        out += `<text x="${(x - 4).toFixed(1)}" y="${((it.y + prevMin.y) / 2 + off).toFixed(1)}" text-anchor="end" font-size="10.5" fill="${p.color}">${esc(fmt(b.value))}</text>`;
      }
    });
    out += `<defs><marker id="rp-ar" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L8 4 L0 8 z" fill="#6b7280"/></marker></defs>`;
    // Gösterge ve özet
    if (L.paths.length > 1) {
      let x = pad.l;
      const yl = H - 16;
      for (const p of L.paths) {
        out += `<line x1="${x}" y1="${yl - 4}" x2="${x + 18}" y2="${yl - 4}" stroke="${p.color}" stroke-width="3"/>`;
        out += `<text x="${x + 23}" y="${yl}" font-size="11.5" fill="#374151">${esc(p.name)}</text>`;
        x += 34 + String(p.name).length * 6.4;
      }
    } else {
      const m = metrics(L.paths[0].items.map((i) => i.level));
      const notes = [];
      if (m.rate) notes.push(`${qname}‡ = ${fmt(m.rate.value)} ${unit}`);
      if (m.overall != null) notes.push(`${qname}ᵣ = ${fmt(m.overall)} ${unit}`);
      if (notes.length) out += `<text x="${W - pad.r}" y="${H - 14}" text-anchor="end" font-size="12" fill="#374151">${esc(notes.join('   '))}</text>`;
    }
    return `${out}</svg>`;
  }

  function csv(paths, opts = {}) {
    const P = normalize(paths);
    const unit = opts.unit || 'kcal/mol';
    const rows = [['Yol', 'Basamak', 'Etiket', 'Tür', `Değer (${unit})`, `Bir öncekine göre (${unit})`]];
    for (const p of P) {
      p.levels.forEach((l, k) => {
        const prev = k ? p.levels[k - 1].value : null;
        rows.push([p.name, String(k + 1), l.label, l.kind === 'ts' ? 'geçiş durumu' : 'minimum', fin(l.value) ? String(l.value) : '', k && fin(l.value) && fin(prev) ? String(l.value - prev) : '']);
      });
      const m = metrics(p.levels);
      if (m.rate) rows.push([p.name, '', 'Engel (hız belirleyen)', '', String(m.rate.value), '']);
      if (m.overall != null) rows.push([p.name, '', 'Tepkime enerjisi', '', String(m.overall), '']);
    }
    return rows.map((r) => r.map((c) => (/[",;\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');
  }

  const api = { COLORS, normalize, metrics, layout, svg, csv };
  M3D.RxnProfile = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
