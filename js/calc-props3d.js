/*
 * Atom ve bağ özelliklerinin 3B yapıda gösterimi: yük, spin, NMR kayması/perdelemesi, Fukui işlevleri, aşırı ince yapı,
 * kuvvet ve bağ değerliği atom rengi ve etiketi olarak; bağ uzunluğu ve bağ derecesi bağ rengi ve etiketi olarak;
 * kuvvet okları; dipol okunun ölçeği, başlangıcı, yönü ve rengi.
 *
 * Saf işlevler: atomProps, bondProps, foldHydrogens, rangeOf, layers, vectorArrows, dipoleArrow (DOM'suz sınanır).
 * state (sekme durumu): {key, labels, colors, fold, digits, range: 'auto'|'sym'|'manual', lo, hi, palette,
 *   bond, bondLabels, bondColors, bondH, forces, forceScale, mu: {scale, origin, color, flip}}
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const need = (g, f) => M3D[g] || (typeof require === 'function' ? require(f) : null);
  const SF = () => need('CalcSurfaces', './calc-surfaces.js');
  const EL = () => need('CalcElec', './calc-elec.js');
  const LY = () => need('CalcLayers', './calc-layers.js');
  const fmt = (v, d) => need('QMUnits', './qm-units.js').fmt(v, d);
  const T = (tr, en) => (M3D.I18N && M3D.I18N.lang === 'en' ? en : tr);

  const defaults = () => ({
    key: null, labels: false, colors: false, fold: false, digits: null, range: 'auto', lo: null, hi: null, palette: 'rwb',
    bond: 'length', bondLabels: false, bondColors: false, bondH: false, forces: false, forceScale: 1,
    mu: { scale: 0.6, origin: 'charge', color: '#7c3aed', flip: false },
  });

  const FUKUI = [['f_plus', 'f⁺ (nükleofil saldırısı)'], ['f_minus', 'f⁻ (elektrofil saldırısı)'], ['f_zero', 'f⁰ (radikal saldırısı)'], ['dual', 'İkili tanımlayıcı Δf'], ['omega_local_eV', 'Yerel elektrofilisite (eV)']];
  /** Bu hesapta bulunan atom özellikleri: [{key, group, label, unit, digits, values, sum?}] (değer yoksa null). */
  function atomProps(ed, result) {
    const out = [];
    if (!ed || !ed.symbols || !ed.symbols.length) return out;
    const n = ed.symbols.length;
    const add = (key, group, label, unit, digits, values, more = {}) => {
      if (Array.isArray(values) && values.length === n && values.some((v) => Number.isFinite(v))) out.push({ key, group, label, unit, digits, values: values.map((v) => (Number.isFinite(v) ? v : null)), ...more });
    };
    for (const s of EL().chargeSchemes(ed.charges)) add(s.key, 'Atom yükleri', s.label, 'e', 3, ed.charges[s.key], { sum: true, note: s.note });
    for (const k of Object.keys(ed.spinDensity || {})) add(`spin:${k}`, 'Spin yoğunluğu', `Spin (${(EL().SCHEMES.find((s) => s.key === k) || { label: k }).label})`, 'e', 3, ed.spinDensity[k], { sum: true });
    const steps = (result && result.steps) || [];
    const last = (k) => { for (let i = steps.length - 1; i >= 0; i--) if (steps[i] && steps[i][k]) return steps[i][k]; return null; };
    const nmr = last('nmr');
    if (nmr && Array.isArray(nmr.shieldings)) {
      const iso = new Array(n).fill(null); const an = new Array(n).fill(null); const sh = new Array(n).fill(null);
      for (const s of nmr.shieldings) { iso[s.atom] = s.iso; an[s.atom] = s.aniso; }
      const MG = M3D.CalcMagnetic;
      if (MG && MG.shifts) for (const el of new Set(ed.symbols)) for (const [a, d] of MG.shifts(nmr, el, {})) sh[a] = d;
      add('nmr:shift', 'NMR', 'Kimyasal kayma δ', 'ppm', 2, sh);
      add('nmr:iso', 'NMR', 'İzotropik perdeleme σ', 'ppm', 1, iso);
      add('nmr:aniso', 'NMR', 'Perdeleme anizotropisi Δσ', 'ppm', 1, an);
    }
    const epr = last('epr');
    if (epr && Array.isArray(epr.hfc)) {
      const a = new Array(n).fill(null);
      for (const x of epr.hfc) if (Number.isInteger(x.atom)) a[x.atom] = x.iso_MHz;
      add('epr:iso', 'EPR', 'Aşırı ince yapı A(izo)', 'MHz', 1, a);
    }
    const f = ed.cdft && ed.cdft.fukui;
    if (f) for (const [k, l] of FUKUI) add(`fukui:${k}`, 'Kavramsal DFT', l, k === 'omega_local_eV' ? 'eV' : '', 3, f[k]);
    for (const k of Object.keys(ed.valence || {})) add(`val:${k}`, 'Bağ değerliği', k === 'mayer' ? 'Mayer' : k === 'wiberg' ? 'Wiberg' : k, '', 2, ed.valence[k]);
    const g = gradientOf(result);
    if (g && g.length === n) add('force', 'Kuvvet', 'Kuvvetin büyüklüğü', 'mEh/bohr', 2, g.map((x) => 1000 * Math.hypot(...x)));
    return out;
  }
  /** Son adımın Kartezyen gradyanı (Eh/bohr) ya da null. */
  function gradientOf(result) {
    const s = (result && result.steps) || [];
    for (let i = s.length - 1; i >= 0; i--) if (s[i] && Array.isArray(s[i].gradient_EhBohr) && s[i].gradient_EhBohr.length) return s[i].gradient_EhBohr;
    return null;
  }

  /** Bağ özellikleri: [{key, label, unit, digits, rows: [{i, j, v}]}]. */
  function bondProps(ed) {
    const out = [];
    if (!ed || !ed.atoms || ed.atoms.length < 2) return out;
    const d = (i, j) => Math.hypot(...[1, 2, 3].map((k) => ed.atoms[i][k] - ed.atoms[j][k]));
    const geo = LY().bonds(ed.atoms).map(([i, j]) => [Math.min(i, j), Math.max(i, j)]);
    const rows = EL().bondRows(ed, { min: 0.3 });
    const pairs = new Map([...geo, ...rows.map((r) => [r.i, r.j])].map(([i, j]) => [`${i}-${j}`, [i, j]]));
    out.push({ key: 'length', label: 'Bağ uzunluğu', unit: 'Å', digits: 3, rows: [...pairs.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([i, j]) => ({ i, j, v: d(i, j) })) });
    for (const [k, l] of [['mayer', 'Mayer bağ derecesi'], ['wiberg', 'Wiberg bağ derecesi']]) {
      const list = rows.filter((r) => Number.isFinite(r[k])).map((r) => ({ i: r.i, j: r.j, v: r[k] }));
      if (list.length) out.push({ key: k, label: l, unit: '', digits: 2, rows: list });
    }
    return out;
  }

  /** H değerlerini bağlı oldukları ağır atoma ekler; H'ler null olur. */
  function foldHydrogens(values, atoms) {
    const v = values.slice();
    const nb = atoms.map(() => []);
    for (const [i, j] of LY().bonds(atoms)) { nb[i].push(j); nb[j].push(i); }
    atoms.forEach((a, i) => {
      if (a[0] !== 'H' || v[i] == null) return;
      const heavy = nb[i].filter((j) => atoms[j][0] !== 'H');
      if (!heavy.length) return;
      const d = (j) => Math.hypot(...[1, 2, 3].map((k) => atoms[i][k] - atoms[j][k]));
      const to = heavy.sort((p, q) => d(p) - d(q))[0];
      v[to] = (v[to] || 0) + values[i];
      v[i] = null;
    });
    return v;
  }

  /** Renk aralığı. auto: işaretli değerlerde ±en büyük, değilse en az … en çok; sym: ±en büyük; manual: lo … hi. */
  function rangeOf(values, { range = 'auto', lo = null, hi = null } = {}) {
    if (range === 'manual' && Number.isFinite(lo) && Number.isFinite(hi) && hi > lo) return [lo, hi];
    const v = values.filter((x) => Number.isFinite(x));
    if (!v.length) return [-1, 1];
    const a = Math.min(...v); const b = Math.max(...v);
    const nice = (x) => { const p = 10 ** (Math.floor(Math.log10(x)) - 1); return +(Math.ceil(x / p - 1e-9) * p).toPrecision(3); };
    if (range === 'sym' || (a < 0 && b > 0)) { const m = nice(Math.max(Math.abs(a), Math.abs(b), 1e-6)); return [-m, m]; }
    return b - a > 1e-9 ? [a, b] : [a - Math.max(1e-6, Math.abs(a) * 0.01), b + Math.max(1e-6, Math.abs(b) * 0.01)];
  }
  const hex = (c) => `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}`;
  const paletteFor = (st, lo, hi) => (lo < 0 && hi > 0 ? (st.palette === 'seq' ? 'rwb' : st.palette) : st.palette === 'rwb' ? 'seq' : st.palette);

  const hasH = (r, atoms) => atoms[r.i][0] === 'H' || atoms[r.j][0] === 'H';
  /** Ağır atomlar arasında bağ varsa H bağları yalnız istenince gösterilir (sayılar küçük molekülü örter). */
  const bondRowsOf = (b, atoms, withH) => { const heavy = withH ? [] : b.rows.filter((r) => !hasH(r, atoms)); return heavy.length ? heavy : b.rows; };

  /** Sahneye gidecek katmanlar: {charges: {labels, colors} | null, bonds: {labels, colors} | null}. */
  function layers(st, props, bonds, atoms) {
    const out = { charges: null, bonds: null, range: null, bondRange: null };
    const p = props.find((x) => x.key === st.key) || props[0];
    if (p && (st.labels || st.colors)) {
      const v = st.fold && p.sum ? foldHydrogens(p.values, atoms) : p.values;
      const [lo, hi] = rangeOf(v, st);
      const pal = paletteFor(st, lo, hi);
      const d = st.digits == null ? p.digits : st.digits;
      out.range = { lo, hi, palette: pal, unit: p.unit, digits: d };
      out.charges = { labels: st.labels ? v.map((x) => (x == null ? null : fmt(x, d))) : null, colors: st.colors ? v.map((x) => (x == null ? '#cbd5e1' : hex(SF().paletteColor(pal, x, lo, hi)))) : null };
    }
    const b = bonds.find((x) => x.key === st.bond) || bonds[0];
    if (b && b.rows.length && (st.bondLabels || st.bondColors)) {
      const rows = bondRowsOf(b, atoms, st.bondH);
      const [lo, hi] = rangeOf(rows.map((r) => r.v), {});
      out.bondRange = { lo, hi, palette: 'seq', unit: b.unit, digits: b.digits };
      out.bonds = rows.map((r) => ({ i: r.i, j: r.j, label: st.bondLabels ? fmt(r.v, b.digits) : null, color: st.bondColors ? hex(SF().paletteColor('seq', r.v, lo, hi)) : null }));
    }
    return out;
  }

  /** Atom başına kuvvet okları (−gradyan): en büyüğü 1,5 Å · scale; ihmal edilebilir olanlar çizilmez. */
  function vectorArrows(atoms, grad, scale = 1) {
    const n = grad.map((g) => Math.hypot(...g));
    const m = Math.max(...n);
    if (!(m > 1e-7)) return [];
    return grad.map((g, i) => ({ i, start: atoms[i].slice(1, 4), end: g.map((x, k) => atoms[i][k + 1] - (x / m) * 1.5 * scale) })).filter((_, i) => n[i] > 0.02 * m);
  }

  const ORIGINS = [['charge', 'Çekirdek yükü merkezi'], ['centroid', 'Geometrik merkez'], ['zero', 'Koordinat başlangıcı']];
  /** Dipol oku: opts {scale Å/D, origin, flip (artıdan eksiye)}; ok orta noktasından değil başlangıçtan çizilir. */
  function dipoleArrow(atoms, mu, { scale = 0.6, origin = 'charge', flip = false } = {}) {
    if (!Array.isArray(mu) || mu.length !== 3) return null;
    const m = Math.hypot(...mu);
    if (!(m > 1e-3)) return null;
    const c = origin === 'zero' ? [0, 0, 0] : origin === 'centroid' ? [1, 2, 3].map((k) => atoms.reduce((s, a) => s + a[k], 0) / Math.max(1, atoms.length)) : EL().chargeCenter(atoms);
    const L = Math.min(12, Math.max(0.6, scale * m)) * (flip ? -1 : 1);
    return { start: c, end: c.map((x, k) => x + (L * mu[k]) / m), total: m };
  }

  /* ---------- Denetimler ---------- */
  /** Atom ve bağ özelliği kartı. api: {sync(), rerender()}. */
  function card(env, st, props, bonds, api) {
    const { h } = env;
    const box = h('div', { class: 'calc-props3d' });
    if (!st.key || !props.some((p) => p.key === st.key)) st.key = (props.find((p) => p.key === 'cm5') || props.find((p) => p.key === 'npa') || props[0] || {}).key || null;
    const p = props.find((x) => x.key === st.key);
    const upd = (key, val, redraw = true) => { st[key] = val; api.sync(); if (redraw) api.rerender(); };
    const check = (key, label, title) => h('label', { class: 'calc-check', title: title || null }, h('input', { type: 'checkbox', checked: !!st[key], 'data-prop': key, onchange: (e) => upd(key, e.target.checked) }), h('span', { text: label }));
    const select = (key, label, list) => h('select', { class: 'table-select', 'aria-label': label, 'data-prop': key, onchange: (e) => upd(key, e.target.value) }, list.map(([v, t]) => h('option', { value: v, text: t, selected: v === st[key] })));
    if (p) {
      const groups = new Map();
      for (const x of props) { if (!groups.has(x.group)) groups.set(x.group, []); groups.get(x.group).push(x); }
      const sel = h('select', { class: 'table-select', 'aria-label': 'Sahnede gösterilecek atom özelliği', 'data-prop': 'key', onchange: (e) => { st.lo = st.hi = null; if (st.range === 'manual') st.range = 'auto'; upd('key', e.target.value); } },
        [...groups].map(([g, list]) => h('optgroup', { label: g }, list.map((x) => h('option', { value: x.key, text: x.label, selected: x.key === st.key })))));
      box.append(h('div', { class: 'calc-row' }, h('label', { class: 'calc-unit' }, 'Sahnede ', sel), check('labels', 'Etiketler'), check('colors', 'Renkler'), p.sum ? check('fold', 'H\'leri ağır atoma topla', 'Hidrojenlerin değeri bağlı oldukları atoma eklenir') : null));
      const L = layers({ ...st, colors: true }, props, [], env.ed.atoms).range;
      if (st.colors) {
        const num = (key, label) => h('input', { type: 'number', step: 'any', class: 'calc-num', 'aria-label': label, 'data-prop': key, value: String(+L[key].toPrecision(4)), onchange: (e) => { const v = Number(e.target.value); if (Number.isFinite(v) && (key === 'lo' ? v < L.hi : v > L.lo)) { st.lo = L.lo; st.hi = L.hi; upd(key, v); } else api.rerender(); } });
        box.append(h('div', { class: 'calc-row' }, h('label', { class: 'calc-unit' }, 'Aralık ', select('range', 'Renk aralığı', [['auto', 'Otomatik'], ['sym', 'Simetrik'], ['manual', 'Elle']])),
          st.range === 'manual' ? h('label', { class: 'calc-unit' }, 'En az ', num('lo', 'Renk ölçeğinin alt sınırı')) : null, st.range === 'manual' ? h('label', { class: 'calc-unit' }, 'En çok ', num('hi', 'Renk ölçeğinin üst sınırı')) : null,
          h('label', { class: 'calc-unit' }, 'Renk ölçeği ', select('palette', 'Renk ölçeği', Object.entries(SF().PALETTES).map(([k, x]) => [k, x.label])))));
        box.append(h('div', { class: 'calc-q-legend' }, SF().colorBar(h, { palette: L.palette, lo: L.lo, hi: L.hi, unit: L.unit, digits: L.digits })));
      }
    }
    if (bonds.length) {
      box.append(h('div', { class: 'calc-row' }, h('label', { class: 'calc-unit' }, 'Bağlarda ', select('bond', 'Sahnede gösterilecek bağ özelliği', bonds.map((b) => [b.key, b.label]))), check('bondLabels', 'Bağ değerleri'), check('bondColors', 'Bağ rengi'),
        bonds.some((b) => bondRowsOf(b, env.ed.atoms, false).length < b.rows.length) ? check('bondH', 'X–H bağları da', 'Hidrojenle yapılan bağların değeri de gösterilir') : null));
      if (st.bondColors) { const r = layers({ ...st, labels: false, colors: false }, [], bonds, env.ed.atoms).bondRange; box.append(h('div', { class: 'calc-q-legend' }, SF().colorBar(h, { palette: r.palette, lo: r.lo, hi: r.hi, unit: r.unit, digits: r.digits }))); }
    }
    if (gradientOf(env.rec.result)) {
      const sc = h('input', { type: 'range', min: '0.2', max: '4', step: '0.1', value: String(st.forceScale), 'aria-label': 'Kuvvet oklarının ölçeği', oninput: (e) => { st.forceScale = Number(e.target.value); api.sync(); } });
      box.append(h('div', { class: 'calc-row' }, check('forces', 'Kuvvet okları'), st.forces ? h('label', { class: 'calc-unit' }, 'Ölçek ', sc) : null));
    }
    return box;
  }

  /** Dipol okunun ayarları. */
  function dipoleControls(env, st, api) {
    const { h } = env;
    const m = st.mu;
    return h('div', { class: 'calc-row calc-mu-ctl' },
      h('label', { class: 'calc-unit' }, 'Ölçek ', h('input', { type: 'number', class: 'calc-num', min: '0.1', max: '5', step: '0.1', value: String(m.scale), 'aria-label': 'Dipol okunun ölçeği (Å/D)', 'data-mu': 'scale', onchange: (e) => { const v = Number(e.target.value); if (v >= 0.1 && v <= 5) m.scale = v; api.sync(); } }), ' Å/D'),
      h('label', { class: 'calc-unit' }, 'Başlangıç ', h('select', { class: 'table-select', 'aria-label': 'Dipol okunun başlangıcı', 'data-mu': 'origin', onchange: (e) => { m.origin = e.target.value; api.sync(); } }, ORIGINS.map(([v, t]) => h('option', { value: v, text: t, selected: v === m.origin })))),
      h('label', { class: 'calc-check', title: T('Kimyacı uzlaşımı: ok artı uçtan eksi uca', 'Chemist convention: arrow from positive to negative end') }, h('input', { type: 'checkbox', checked: m.flip, 'data-mu': 'flip', onchange: (e) => { m.flip = e.target.checked; api.sync(); } }), h('span', { text: 'Artıdan eksiye' })),
      h('input', { type: 'color', value: m.color, 'aria-label': 'Dipol okunun rengi', 'data-mu': 'color', oninput: (e) => { m.color = e.target.value; api.sync(); } }));
  }

  /* ---------- Yoğunluk topolojisi (QTAIM) ---------- */
  const BOHR = 0.529177210903;
  const CP_KIND = {
    bond: { label: 'Bağ (3,−1)', color: '#be123c', radius: 0.12 },
    ring: { label: 'Halka (3,+1)', color: '#b45309', radius: 0.12 },
    cage: { label: 'Kafes (3,+3)', color: '#15803d', radius: 0.12 },
    nucleus: { label: 'Çekirdek (3,−3)', color: '#1d4ed8', radius: 0.1 },
  };
  const cpName = (k) => (CP_KIND[k] || {}).label || k;
  /** Kritik noktanın bağlandığı atomların adı: "O1–H2". */
  function cpAtoms(cp, symbols) {
    if (!Array.isArray(cp.atoms) || cp.atoms.length !== 2) return '';
    return cp.atoms.map((i) => (i >= 0 && symbols && symbols[i] ? `${symbols[i]}${i + 1}` : '?')).join('–');
  }
  /** Tablo satırları (atom birimi); bağ, halka ve kafes noktaları — çekirdekler atlanır. */
  function qtaimRows(q, symbols) {
    if (!q || !Array.isArray(q.points)) return [];
    const order = { bond: 0, ring: 1, cage: 2 };
    return q.points.filter((c) => c.type in order).map((c) => ({
      type: c.type, kind: cpName(c.type), atoms: cpAtoms(c, symbols),
      rho: c.rho, laplacian: c.laplacian, ellipticity: c.ellipticity == null ? null : c.ellipticity,
      G: c.G, V: c.V, H: c.H, ratio: c.G > 1e-12 ? Math.abs(c.V) / c.G : null,
      path: c.path_length == null ? null : c.path_length * BOHR,
      distance: c.distance == null ? null : c.distance * BOHR,
      xyz: (c.xyz || []).map((t) => t * BOHR),
    })).sort((x, y) => order[x.type] - order[y.type] || y.rho - x.rho);
  }
  /** Kritik nokta tablosu CSV'si. */
  function qtaimCSV(q, symbols) {
    const rows = qtaimRows(q, symbols);
    const head = ['tur', 'atomlar', 'x_ang', 'y_ang', 'z_ang', 'rho_au', 'laplasyen_au', 'eliptiklik', 'G_au', 'V_au', 'H_au', 'V_G', 'yol_ang', 'uzaklik_ang'];
    const num = (v) => (v == null || !Number.isFinite(v) ? '' : String(+v.toPrecision(8)));
    const txt = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    return [head.join(','), ...rows.map((r) => [txt(r.kind), txt(r.atoms), ...r.xyz.map(num), num(r.rho), num(r.laplacian), num(r.ellipticity), num(r.G), num(r.V), num(r.H), num(r.ratio), num(r.path), num(r.distance)].join(','))].join('\n');
  }
  /** Sahne katmanı: kritik nokta küreleri ve bağ yolu çizgileri (Å). st {points, paths, labels}. */
  function qtaimScene(q, st = {}) {
    if (!q || !Array.isArray(q.points)) return null;
    const pts = [];
    if (st.points !== false) {
      for (const c of q.points) {
        const k = CP_KIND[c.type];
        if (!k || c.type === 'nucleus') continue;
        pts.push({ center: (c.xyz || []).map((t) => t * BOHR), color: k.color, radius: k.radius, label: st.labels ? fmt(c.rho, 3) : null });
      }
    }
    const lines = [];
    if (st.paths) {
      for (const p of q.paths || []) {
        const xs = (p.points || []).map((t) => t.map((u) => u * BOHR));
        for (let i = 1; i < xs.length; i += 1) lines.push({ start: xs[i - 1], end: xs[i] });
      }
    }
    if (!pts.length && !lines.length) return null;
    return { points: pts, lines };
  }

  const api = { defaults, atomProps, bondProps, gradientOf, foldHydrogens, rangeOf, layers, vectorArrows, dipoleArrow, card, dipoleControls, qtaimRows, qtaimCSV, qtaimScene, cpName, cpAtoms, CP_KIND };
  M3D.CalcProps3D = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
