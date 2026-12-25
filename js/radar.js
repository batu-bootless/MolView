/*
 * İlaç benzerliği radar grafiği: altı özelliğin ağızdan alınan ilaçlarda sık görülen aralıkla karşılaştırılması.
 *
 *   axes({ logP, mw, tpsa, logS, fsp3, rotatable }) → [{ key, label, value, lo, hi, unit, r (0…1), state: 'in'|'low'|'high'|null }]
 *   svg(axes, { size, title, t }) → bağımsız SVG metni
 *
 * Aralıklar: A. Daina, O. Michielin, V. Zoete, Sci. Rep. 7, 42717 (2017): logP −0,7…5; kütle 150…500 g/mol; TPSA 20…130 Å²;
 * log S −6'dan düşük değil; Fsp³ 0,25…1; en çok 9 dönebilen bağ. Aralığın alt ucu LO, üst ucu HI yarıçapına düşer.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const LO = 0.3;
  const HI = 0.76;
  const AXES = [
    { key: 'logP', label: 'Yağ severlik', short: 'logP', lo: -0.7, hi: 5, unit: '', d: 2 },
    { key: 'mw', label: 'Büyüklük', short: 'MK', lo: 150, hi: 500, unit: 'g/mol', d: 0 },
    { key: 'tpsa', label: 'Kutupluluk', short: 'TPSA', lo: 20, hi: 130, unit: 'Å²', d: 0 },
    { key: 'logS', label: 'Çözünmezlik', short: '−log S', lo: 0, hi: 6, unit: '', d: 2, neg: true },
    { key: 'fsp3', label: 'Düzlemsellik', short: '1 − Fsp³', lo: 0, hi: 0.75, unit: '', d: 2, comp: true },
    { key: 'rotatable', label: 'Esneklik', short: 'Dönebilen bağ', lo: 0, hi: 9, unit: '', d: 0 },
  ];

  function axes(v) {
    return AXES.map((a) => {
      const raw = v[a.key];
      if (!Number.isFinite(raw)) return { ...a, value: null, r: null, state: null };
      const value = a.neg ? -raw : a.comp ? 1 - raw : raw;
      const f = (value - a.lo) / (a.hi - a.lo);
      const r = Math.max(0.04, Math.min(1, LO + (HI - LO) * f));
      return { ...a, value, r, state: value < a.lo - 1e-9 ? 'low' : value > a.hi + 1e-9 ? 'high' : 'in' };
    });
  }

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function svg(list, { size = 300, title = '', t = (x) => x, fmt = (x, d) => x.toFixed(d) } = {}) {
    const w = size * 1.34;
    const hgt = size * 1.02;
    const cx = w / 2;
    const cy = hgt / 2;
    const R = size * 0.39;
    const n = list.length;
    const at = (i, r) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / n; return [cx + R * r * Math.cos(a), cy + R * r * Math.sin(a)]; };
    const p = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
    const ring = (r) => `M${list.map((_, i) => p(at(i, r))).join('L')}Z`;
    const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w.toFixed(0)} ${hgt.toFixed(0)}" width="${w.toFixed(0)}" height="${hgt.toFixed(0)}" role="img" aria-label="${esc(title)}" font-family="'IBM Plex Sans', 'Segoe UI', sans-serif">`];
    out.push(`<path d="${ring(HI)}${ring(LO)}" fill="#16a34a" fill-opacity="0.14" fill-rule="evenodd" stroke="none"/>`);
    out.push(`<path d="${ring(1)}" fill="none" stroke="#cbd5e1"/><path d="${ring(HI)}" fill="none" stroke="#86bf9b" stroke-dasharray="4 3"/><path d="${ring(LO)}" fill="none" stroke="#86bf9b" stroke-dasharray="4 3"/>`);
    list.forEach((_, i) => out.push(`<path d="M${p([cx, cy])}L${p(at(i, 1))}" stroke="#dbe2ea"/>`));
    const known = list.map((a, i) => ({ a, i })).filter((x) => x.a.r != null);
    if (known.length > 2) out.push(`<path d="M${known.map((x) => p(at(x.i, x.a.r))).join('L')}Z" fill="#2563eb" fill-opacity="0.16" stroke="#2563eb" stroke-width="2" stroke-linejoin="round"/>`);
    list.forEach((a, i) => {
      const val = a.value == null ? '—' : `${fmt(a.value, a.d)}${a.unit ? ` ${a.unit}` : ''}`;
      const range = `${fmt(a.lo, a.lo % 1 ? 1 : 0)}–${fmt(a.hi, a.hi % 1 ? 2 : 0)}`;
      const word = a.state === 'low' ? t('aralığın altında') : a.state === 'high' ? t('aralığın üstünde') : a.state === 'in' ? t('aralıkta') : t('hesaplanamadı');
      const [x, y] = at(i, 1.13);
      const anchor = Math.abs(x - cx) < 4 ? 'middle' : x > cx ? 'start' : 'end';
      const up = y < cy - R * 0.9 ? -12 : y > cy + R * 0.9 ? 10 : 0;
      const off = a.state === 'low' || a.state === 'high';
      out.push(`<g data-axis="${a.key}" data-state="${a.state || ''}"><title>${esc(`${t(a.label)} (${t(a.short)}): ${val} · ${t('önerilen')} ${range} · ${word}`)}</title>`);
      if (a.r != null) { const [px, py] = at(i, a.r); out.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="12" fill="transparent"/><circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.5" fill="${off ? '#b45309' : '#2563eb'}" stroke="#fff" stroke-width="2"/>`); }
      out.push(`<text x="${x.toFixed(1)}" y="${(y + up).toFixed(1)}" text-anchor="${anchor}" font-size="12" font-weight="600" fill="#1f2937">${esc(t(a.label))}</text>`);
      out.push(`<text x="${x.toFixed(1)}" y="${(y + up + 14).toFixed(1)}" text-anchor="${anchor}" font-size="11" fill="#475569">${off ? '▲ ' : ''}${esc(`${t(a.short)} ${val}`)}</text></g>`);
    });
    out.push('</svg>');
    return out.join('');
  }

  const api = { AXES, axes, svg, LO, HI };
  M3D.Radar = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
