/*
 * Çoklu spektrum düzenleyicisi: birkaç hesabın ve deney dosyasının spektrumu tek grafikte; ad, ağırlık, x kayması,
 * y kayması, renk, çizgi biçimi, enerjiden Boltzmann payı, birleşik eğri ve deneyle benzerlik.
 *
 * Saf işlevler: kindsOf(rec), curveOf(rec, kind, opts), experiment(text, name, kind), interp, combine(curves),
 * boltzmannWeights(species, basis, T), layout(rows, opts) → {series, combined, match}.
 * open(ctx): pencere; ctx = {h, modal, toast, save, report, records: [{id, label}], load(id) → kayıt, start: {id, kind}}.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const need = (g, f) => M3D[g] || (typeof require === 'function' ? require(f) : null);
  const SP = () => need('Spectrum', './spectrum.js');
  const V = () => need('CalcVib', './calc-vib.js');
  const XE = () => need('CalcExcited', './calc-excited.js');
  const CF = () => need('CalcConformers', './calc-conformers.js');
  const MG = () => need('CalcMagnetic', './calc-magnetic.js');
  const NS = () => need('NmrSim', './nmr-sim.js');
  const fmt = (v, d) => need('QMUnits', './qm-units.js').fmt(v, d);
  const T = (tr, en) => (M3D.I18N && M3D.I18N.lang === 'en' ? en : tr);

  // base: hesap ve birleştirme ekseni
  const KINDS = {
    ir: { label: 'IR', base: 'cm-1', x: 'Dalga sayısı (cm⁻¹)', y: 'ε (L mol⁻¹ cm⁻¹)', invert: true, vib: true },
    raman: { label: 'Raman', base: 'cm-1', x: 'Dalga sayısı (cm⁻¹)', y: 'Raman aktivitesi', vib: true },
    vcd: { label: 'VCD', base: 'cm-1', x: 'Dalga sayısı (cm⁻¹)', y: 'Δε (L mol⁻¹ cm⁻¹)', invert: true, vib: true, signed: true },
    roa: { label: 'ROA', base: 'cm-1', x: 'Dalga sayısı (cm⁻¹)', y: 'Iᴿ − Iᴸ (10⁻⁴ Å⁴/amu · cm)', vib: true, signed: true },
    uv: { label: 'UV-Vis', base: 'eV', x: 'Enerji (eV)', y: 'ε (L mol⁻¹ cm⁻¹)' },
    ecd: { label: 'ECD', base: 'eV', x: 'Enerji (eV)', y: 'Δε (L mol⁻¹ cm⁻¹)', signed: true },
  };
  /** NMR türleri 'nmr:H' biçimindedir. */
  const kindInfo = (k) => (/^nmr:/.test(k) ? { label: `${k.slice(4)} NMR`, base: 'ppm', x: 'δ (ppm)', y: 'Bağıl şiddet', invert: true, nmr: k.slice(4) } : KINDS[k]);
  const defaults = () => ({ fwhm: 12, sigma: 0.3, lw: 2, mhz: 400, scale: 1, unit: 'nm', normalize: false, stack: 0, individual: true, combined: true, basis: 'G', T: 298.15 });
  const MAX_ROWS = 16;

  /** Kayıtta bulunan spektrum türleri. */
  function kindsOf(rec) {
    const out = [];
    const fd = V().extractFreq(rec);
    if (fd) for (const k of ['ir', 'raman', 'vcd', 'roa']) if (V().sticksFor(fd, k).some((s) => s.y !== 0)) out.push(k);
    const xd = XE().extract(rec);
    if (xd && xd.done && xd.states) { if (xd.states.some((s) => s.f > 0)) out.push('uv'); if (xd.states.some((s) => Number.isFinite(s.R_velocity) && s.R_velocity !== 0)) out.push('ecd'); }
    const cf = CF() && CF().extract(rec);
    if (cf && cf.has) for (const k of ['ir', 'raman', 'vcd', 'uv', 'ecd']) if (cf.has[k]) out.push(k);
    const mg = MG() && MG().extract(rec);
    if (mg && mg.kind === 'nmr') for (const el of new Set((mg.nmr.shieldings || []).map((s) => s.el))) if (MG().shifts(mg.nmr, el, {}).size) out.push(`nmr:${el}`);
    return [...new Set(out)];
  }

  /** Genişletilmiş eğri: {x artan, y} taban biriminde; tür yoksa null. */
  function curveOf(rec, kind, o = {}) {
    const opt = { ...defaults(), ...o };
    const k = kindInfo(kind);
    if (!k) return null;
    if (k.nmr) {
      const xd = MG().extract(rec);
      if (!xd || xd.kind !== 'nmr' || !MG().shifts(xd.nmr, k.nmr, {}).size) return null;
      const { sys } = MG().systemOf(xd, k.nmr, { average: 'rotor', exchange: 'decoupled', decouple: k.nmr === 'H' ? [] : ['H'] });
      const c = NS().curve(NS().lines(sys, { mhz: opt.mhz }), { lw: opt.lw });
      return ascending(Array.from(c.x), Array.from(c.y));
    }
    const cf = CF() && CF().extract(rec);
    if (cf && cf.has && cf.has[kind]) {
      const W = CF().weightsOf(cf, { T: opt.T });
      const c = CF().average(cf, kind, W.w, { fwhm: opt.fwhm, sigma: opt.sigma, scale: opt.scale });
      return c ? ascending(Array.from(c.x), Array.from(c.y)) : null;
    }
    if (k.vib) {
      const fd = V().extractFreq(rec);
      const st = V().sticksFor(fd, kind, { scale: opt.scale, irMode: 'eps' });
      if (!st.length) return null;
      const c = SP().broaden(st, { shape: 'lorentz', fwhm: opt.fwhm, xmin: 0, xmax: Math.max(...st.map((s) => s.x)) + 200, step: 1 });
      return { x: Array.from(c.x), y: Array.from(c.y) };
    }
    const xd = XE().extract(rec);
    if (!xd || !xd.states) return null;
    const c = (kind === 'ecd' ? XE().ecd : XE().uvvis)(xd.states, { sigma: opt.sigma, points: 1500 });
    return c.sticks.length ? { x: Array.from(c.x), y: Array.from(c.y) } : null;
  }

  function ascending(x, y) {
    const i = x.map((_, k) => k).filter((k) => Number.isFinite(x[k]) && Number.isFinite(y[k])).sort((a, b) => x[a] - x[b]);
    return { x: i.map((k) => x[k]), y: i.map((k) => y[k]) };
  }

  /** Deney dosyası → taban biriminde eğri. */
  function experiment(text, name, kind) {
    const k = kindInfo(kind);
    if (k.nmr) { const e = MG().readExperiment(text, name, 'ppm'); return { ...ascending(e.x, e.y), title: e.name }; }
    const sp = SP().parseSpectrum(text, name);
    const from = !sp.xUnit || sp.xGuessed ? (k.vib ? 'cm-1' : SP().guessUnit(sp.x)) : sp.xUnit;
    const keep = sp.x.map((_, i) => i).filter((i) => Number.isFinite(sp.x[i]) && Number.isFinite(sp.y[i]) && (from === k.base || sp.x[i] > 0));
    const c = ascending(keep.map((i) => SP().convertX(sp.x[i], from, k.base)), keep.map((i) => sp.y[i]));
    if (c.x.length < 2 || !c.y.some((v) => v !== 0)) throw new Error(T('dosyada spektrum verisi yok', 'no spectrum data in the file'));
    return { ...c, title: sp.title || name };
  }

  /** Doğrusal ara değerleme; aralık dışı 0. x artan. */
  function interp(c, xs, shift = 0) {
    let j = 0;
    const n = c.x.length;
    return xs.map((x0) => {
      const x = x0 - shift;
      if (!(n > 1) || x < c.x[0] || x > c.x[n - 1]) return 0;
      while (j < n - 2 && c.x[j + 1] < x) j++;
      const w = c.x[j + 1] > c.x[j] ? (x - c.x[j]) / (c.x[j + 1] - c.x[j]) : 0;
      return c.y[j] + w * (c.y[j + 1] - c.y[j]);
    });
  }

  /** Ağırlıklı birleşik eğri Σ wᵢ yᵢ / Σ wᵢ: [{curve, weight, shift}] → {x, y}; ağırlık toplamı 0 ise null. */
  function combine(list, points = 3000) {
    const use = list.filter((r) => r.curve && r.weight > 0);
    const W = use.reduce((s, r) => s + r.weight, 0);
    if (!use.length || !(W > 0)) return null;
    const lo = Math.min(...use.map((r) => r.curve.x[0] + (r.shift || 0)));
    const hi = Math.max(...use.map((r) => r.curve.x[r.curve.x.length - 1] + (r.shift || 0)));
    const x = Array.from({ length: points }, (_, i) => lo + ((hi - lo) * i) / (points - 1));
    const y = new Array(points).fill(0);
    for (const r of use) interp(r.curve, x, r.shift || 0).forEach((v, i) => { y[i] += (r.weight / W) * v; });
    return { x, y };
  }

  /**
   * Enerjiden Boltzmann payları. species: [CalcVib.speciesOf çıktısı ya da null]; basis: 'G' | 'H' | 'E0' | 'E'.
   * Dönen {w: [toplamı 1, enerjisi olmayanlar null], problem: null | 'missing' | 'formula' | 'level'}.
   */
  function boltzmannWeights(species, basis = 'G', temp = 298.15) {
    const val = (s) => (!s ? null : basis === 'E' ? s.E0 : s.thermo ? { G: s.thermo.G, H: s.thermo.H, E0: s.thermo.E_0K }[basis] : null);
    const e = species.map(val);
    const ok = e.filter((v) => Number.isFinite(v));
    if (!ok.length) return { w: e.map(() => null), problem: 'missing' };
    const m = Math.min(...ok);
    const kT = (0.001987204259 * temp) / 627.5094740631; // Eh
    const raw = e.map((v) => (Number.isFinite(v) ? Math.exp(-(v - m) / kT) : null));
    const Z = raw.reduce((s, v) => s + (v || 0), 0);
    const known = species.filter((s, i) => raw[i] != null);
    const problem = new Set(known.map((s) => JSON.stringify(Object.entries(s.counts || {}).sort()) + s.charge)).size > 1 ? 'formula'
      : new Set(known.map((s) => `${s.label}|${s.solvent}`)).size > 1 ? 'level' : ok.length < e.length ? 'missing' : null;
    return { w: raw.map((v) => (v == null ? null : v / Z)), problem };
  }

  /** Grafik serileri. rows: [{on, name, curve, exp, weight, shift, offset, color, dash}]. */
  function layout(rows, kind, o = {}) {
    const opt = { ...defaults(), ...o };
    const k = kindInfo(kind);
    const nm = k.base === 'eV' && opt.unit === 'nm';
    const maxOf = (y) => { let m = 0; for (const v of y) m = Math.max(m, Math.abs(v)); return m; };
    const on = rows.filter((r) => r.on && r.curve);
    const calc = on.filter((r) => !r.exp);
    const mix = calc.length ? combine(calc) : null;
    // Ortak yükseklik: birleşik eğri (varsa) ya da en yüksek hesaplanan; deney ve ölçeklenen eğriler buna getirilir
    const ref = opt.normalize ? 1 : Math.max(mix ? maxOf(mix.y) : 0, ...(opt.individual || !mix ? calc.map((r) => maxOf(r.curve.y)) : [])) || 1;
    const toX = (x) => (nm ? SP().convertX(x, 'eV', 'nm') : x);
    const put = (c, shift, factor, off) => {
      const p = c.x.map((x, i) => [x + shift, c.y[i] * factor + off]).filter(([x]) => !nm || x > 0.05);
      return { x: p.map((q) => toX(q[0])), y: p.map((q) => q[1]) };
    };
    const series = [];
    const step = opt.stack * ref;
    let level = 0;
    on.forEach((r) => {
      if (!r.exp && !opt.individual) return;
      const m = maxOf(r.curve.y) || 1;
      const f = r.exp || opt.normalize ? ref / m : 1;
      series.push({ name: r.name, ...put(r.curve, r.shift || 0, f, (r.offset || 0) * ref + level * step), color: r.color || undefined, dash: r.dash && r.dash.length ? r.dash : undefined, markers: false, pickable: true, width: 1.6 });
      level++;
    });
    if (mix && opt.combined && calc.length > 1) {
      const f = opt.normalize ? 1 / (maxOf(mix.y) || 1) : 1;
      series.push({ name: T('Birleşik', 'Combined'), ...put(mix, 0, f, level * step), color: '#0f172a', markers: false, width: 2.4 });
    }
    const e = on.find((r) => r.exp);
    const one = mix || null;
    const match = one && e ? SP().overlap(one, { x: e.curve.x.map((x) => x + (e.shift || 0)), y: e.curve.y }) : null;
    return { series, combined: mix, match, xLabel: nm ? 'Dalga boyu (nm)' : k.x, yLabel: opt.normalize || (e && !calc.length) ? 'Bağıl şiddet' : k.y, invertX: !!k.invert, yMin: k.signed || rows.some((r) => r.offset < 0) ? undefined : 0 };
  }

  /** Rapor bölümü. names: grafikteki eğrilerin adları. */
  function reportBlock(png, label, names = []) {
    const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const title = esc(T(`${label} spektrumları`, `${label} spectra`));
    return `<h2>${title}</h2><p><img src="${esc(png)}" alt="${title}" style="max-width:100%"></p><p class="rp-meta">${names.map(esc).join('; ')}</p><p><br></p>`;
  }

  const DASH = { solid: [], dash: [6, 4], dot: [2, 3] };
  /** Renkler: sabit sıra (seri kaldırılınca ötekiler boyanmaz). */
  const COLORS = ['#2563eb', '#d97706', '#0f766e', '#be185d', '#6d28d9', '#475569'];

  /** Pencere. */
  async function open(ctx) {
    const { h } = ctx;
    const st = { kind: null, rows: [], o: defaults() };
    let made = 0;
    let plot = null;
    const m = ctx.modal('calc-specmix-dlg', 'Spektrumları birleştir');
    const cache = new Map();
    const get = async (id) => { if (!cache.has(id)) cache.set(id, Promise.resolve(ctx.load(id)).catch(() => null)); return cache.get(id); };
    const first = await get(ctx.start.id);
    const kinds = first ? kindsOf(first) : [];
    if (!kinds.length) { ctx.toast('Bu hesapta spektrum yok.', 'error'); return null; }
    const want = ctx.start.kind && kinds.find((k) => k === ctx.start.kind);
    st.kind = want || kinds[0];
    const holder = h('div', { class: 'calc-plot calc-spec-plot' });
    const list = h('div', { class: 'calc-mix-list' });
    const note = h('p', { class: 'calc-note', role: 'status', 'aria-live': 'polite' });
    const ctl = h('div', { class: 'calc-row' });
    const newRow = (x) => ({ on: true, weight: 1, shift: 0, offset: 0, dash: 'solid', color: COLORS[made++ % COLORS.length], ...x });
    const labelOf = (id) => (ctx.records.find((r) => r.id === id) || { label: id }).label;
    async function addJob(id) {
      if (st.rows.length >= MAX_ROWS) { ctx.toast(T(`En çok ${MAX_ROWS} spektrum eklenir.`, `At most ${MAX_ROWS} spectra.`), 'error'); return false; }
      const rec = await get(id);
      if (!rec || !kindsOf(rec).includes(st.kind)) return false;
      st.rows.push(newRow({ id, rec, name: labelOf(id) }));
      return true;
    }
    const compute = () => { for (const r of st.rows) if (!r.exp) r.curve = curveOf(r.rec, st.kind, st.o); };

    function draw() {
      const L = layout(st.rows.map((r) => ({ ...r, dash: DASH[r.dash] })), st.kind, st.o);
      if (!L.series.length) { if (plot) { plot.destroy(); plot = null; } holder.textContent = ''; holder.append(h('p', { class: 'muted', text: 'Gösterilecek spektrum yok.' })); } else {
        const o = { key: `specmix-${st.kind}`, xLabel: L.xLabel, yLabel: L.yLabel, invertX: L.invertX, yMin: L.yMin, series: L.series, zoom: true, ariaLabel: 'Birleştirilmiş spektrumlar' };
        if (!plot) { holder.textContent = ''; plot = M3D.Plot.create(holder, o); } else plot.update(o);
      }
      note.textContent = L.match == null ? '' : T(`Birleşik eğrinin deneyle benzerliği: ${fmt(L.match, 3)} (1 tam uyum)`, `Similarity of the combined curve to experiment: ${fmt(L.match, 3)} (1 = perfect match)`);
    }
    const redraw = (again) => { if (again) compute(); draw(); };

    function rowsUI() {
      list.textContent = '';
      const W = st.rows.filter((r) => !r.exp && r.on).reduce((s, r) => s + r.weight, 0);
      st.rows.forEach((r, i) => {
        const num = (key, label, step, unit) => h('label', { class: 'calc-unit', title: label }, `${unit} `, h('input', { type: 'number', class: 'calc-num', step, value: String(+Number(r[key]).toPrecision(5)), 'aria-label': `${r.name}: ${label}`, 'data-mix': key, onchange: (e) => { const v = Number(e.target.value); if (Number.isFinite(v) && (key !== 'weight' || v >= 0)) r[key] = v; if (key === 'weight') rowsUI(); redraw(); } }));
        list.append(h('div', { class: 'calc-mix-row' },
          h('input', { type: 'checkbox', checked: r.on, 'aria-label': `${r.name}: göster`, 'data-mix': 'on', onchange: (e) => { r.on = e.target.checked; rowsUI(); redraw(); } }),
          h('input', { type: 'color', value: r.color, 'aria-label': `${r.name}: renk`, oninput: (e) => { r.color = e.target.value; redraw(); } }),
          h('input', { type: 'text', class: 'calc-input', value: r.name, 'aria-label': 'Eğrinin adı', 'data-mix': 'name', oninput: (e) => { r.name = e.target.value; redraw(); } }),
          r.exp ? h('span', { class: 'muted', text: 'deneysel' }) : num('weight', 'Ağırlık', '0.05', 'Ağırlık'),
          r.exp ? null : h('span', { class: 'muted calc-mix-pct', text: r.on && W > 0 ? `${fmt((100 * r.weight) / W, 1)} %` : '—' }),
          num('shift', T('x kayması', 'x shift'), 'any', 'Δx'), num('offset', T('y kayması (yüksekliğin katı)', 'y offset (fraction of the height)'), '0.1', 'Δy'),
          h('select', { class: 'table-select', 'aria-label': `${r.name}: ${T('çizgi biçimi', 'line style')}`, onchange: (e) => { r.dash = e.target.value; redraw(); } }, [['solid', 'Düz'], ['dash', 'Kesikli'], ['dot', 'Noktalı']].map(([v, t]) => h('option', { value: v, text: t, selected: v === r.dash }))),
          h('button', { type: 'button', class: 'btn ghost small', text: '✕', title: 'Kaldır', 'aria-label': `${r.name}: kaldır`, onclick: () => { st.rows.splice(i, 1); rowsUI(); redraw(); } })));
      });
    }

    async function controls() {
      ctl.textContent = '';
      const k = kindInfo(st.kind);
      const num = (key, label, min, step) => h('label', { class: 'calc-unit' }, `${label} `, h('input', { type: 'number', class: 'calc-num', min: String(min), step: String(step), value: String(st.o[key]), 'aria-label': label, 'data-mix-o': key, onchange: (e) => { const v = Number(e.target.value); if (v >= min) { st.o[key] = v; redraw(true); } } }));
      const chk = (key, label) => h('label', { class: 'calc-check' }, h('input', { type: 'checkbox', checked: st.o[key], 'data-mix-o': key, onchange: (e) => { st.o[key] = e.target.checked; redraw(); } }), h('span', { text: label }));
      const kindSel = h('select', { class: 'table-select', 'aria-label': 'Spektrum türü', 'data-mix-o': 'kind', onchange: async (e) => {
        st.kind = e.target.value;
        const keep = st.rows.filter((r) => !r.exp && kindsOf(r.rec).includes(st.kind));
        const lost = st.rows.length - keep.length;
        st.rows = keep;
        if (lost) ctx.toast(T(`${lost} eğri bu türde verisi olmadığı için kaldırıldı.`, `${lost} curve(s) without this type of data were removed.`), 'info');
        await controls(); rowsUI(); redraw(true);
      } }, kinds.map((x) => h('option', { value: x, text: kindInfo(x).label, selected: x === st.kind })));
      const cands = [];
      for (const r of ctx.records) { const rec = await get(r.id); if (rec && kindsOf(rec).includes(st.kind)) cands.push(r); }
      const addSel = h('select', { class: 'table-select', 'aria-label': 'Eklenecek hesap', 'data-mix-o': 'add', onchange: async (e) => { if (e.target.value === '*') { for (const c of cands) if (!st.rows.some((r) => r.id === c.id)) await addJob(c.id); } else await addJob(e.target.value); e.target.value = ''; rowsUI(); redraw(true); } },
        h('option', { value: '', text: '+ Hesap ekle…' }), cands.length > 1 ? h('option', { value: '*', text: T(`Hepsi (${cands.length})`, `All (${cands.length})`) }) : null, cands.map((c) => h('option', { value: c.id, text: c.label })));
      const file = h('input', { type: 'file', accept: '.jdx,.dx,.jcamp,.csv,.txt,.tsv', multiple: true, hidden: true, 'aria-label': 'Deneysel spektrum dosyası', 'data-mix-o': 'file' });
      file.addEventListener('change', async () => {
        for (const f of file.files) {
          try { const e = experiment(await f.text(), f.name, st.kind); st.rows.push(newRow({ exp: true, curve: { x: e.x, y: e.y }, name: e.title || f.name, dash: 'dash' })); } catch (e) { ctx.toast(`${f.name}: ${(e && e.message) || e}`, 'error'); }
        }
        file.value = '';
        rowsUI(); redraw();
      });
      const basis = h('select', { class: 'table-select', 'aria-label': 'Ağırlık enerjisi', 'data-mix-o': 'basis', onchange: (e) => { st.o.basis = e.target.value; } }, [['G', 'G'], ['H', 'H'], ['E0', 'E₀'], ['E', 'E']].map(([v, t]) => h('option', { value: v, text: t, selected: v === st.o.basis })));
      ctl.append(...[h('label', { class: 'calc-unit' }, 'Tür ', kindSel), addSel, h('button', { type: 'button', class: 'btn ghost small', text: '+ Deney dosyası…', onclick: () => file.click() }), file,
        k.vib ? num('fwhm', 'Genişlik (cm⁻¹)', 1, 1) : k.nmr ? num('lw', 'Genişlik (Hz)', 0.1, 0.5) : num('sigma', 'σ (eV)', 0.05, 0.05), k.vib ? num('scale', 'Frekans ölçeği', 0.5, 0.001) : null, k.nmr ? num('mhz', '¹H MHz', 40, 100) : null,
        k.base === 'eV' ? h('select', { class: 'table-select', 'aria-label': 'x ekseni', 'data-mix-o': 'unit', onchange: (e) => { st.o.unit = e.target.value; redraw(); } }, ['nm', 'eV'].map((u) => h('option', { value: u, text: u, selected: u === st.o.unit }))) : null,
        num('stack', 'Üst üste kaydır', 0, 0.1), chk('individual', 'Tek tek'), chk('combined', 'Birleşik'), chk('normalize', 'En büyük tepe 1'),
        h('span', { class: 'calc-unit' }, 'Boltzmann ', basis, h('button', { type: 'button', class: 'btn ghost small', text: 'Ağırlıkları hesapla', title: '298,15 K\'de seçilen enerjiye göre paylar; aynı molekülün konformerleri için', 'data-mix-o': 'boltzmann', onclick: () => {
          const rows = st.rows.filter((r) => !r.exp && r.on);
          const B = boltzmannWeights(rows.map((r) => V().speciesOf(r.rec)), st.o.basis, st.o.T);
          rows.forEach((r, i) => { if (B.w[i] != null) r.weight = B.w[i]; else if (B.problem !== 'missing' || B.w.some((x) => x != null)) r.weight = 0; });
          if (B.problem) ctx.toast({ missing: T('Seçilen enerji bazı hesaplarda yok; frekans hesabı ya da E seçeneği gerekir.', 'The chosen energy is missing in some calculations; run frequencies or choose E.'), formula: T('Moleküller aynı değil: Boltzmann payları anlamlı olmaz.', 'The molecules differ: Boltzmann weights are not meaningful.'), level: T('Hesaplar farklı düzeyde: enerjiler karşılaştırılamaz.', 'The calculations use different levels: the energies cannot be compared.') }[B.problem], 'error');
          rowsUI(); redraw();
        } }))].filter(Boolean));
    }

    const saveAs = async (k) => {
      if (!plot) return;
      const n = `spektrumlar-${st.kind.replace(':', '-')}.${k}`;
      if (k === 'png') await ctx.save(plot.toPNG(2), n, 'dataurl'); else await ctx.save(k === 'svg' ? plot.toSVG() : plot.toCSV(), n, 'text');
    };
    m.body.append(ctl, list, holder, note, h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Spektrumu kaydet:' }), ['png', 'svg', 'csv'].map((k) => h('button', { type: 'button', class: 'btn ghost small', text: k.toUpperCase(), onclick: () => saveAs(k) })),
      ctx.report ? h('button', { type: 'button', class: 'btn ghost small', text: 'Rapora ekle', onclick: () => { if (plot) ctx.report(plot.toPNG(2), kindInfo(st.kind).label, st.rows.filter((r) => r.on).map((r) => r.name)); } }) : null),
    h('p', { class: 'calc-note muted', text: 'Birleşik eğri, görünen hesapların ağırlıklı ortalamasıdır. Deneysel eğri en yüksek tepeye göre ölçeklenir ve ortalamaya girmez.' }));
    m.dlg.addEventListener('close', () => { if (plot) plot.destroy(); plot = null; });
    m.open();
    await addJob(ctx.start.id);
    await controls();
    rowsUI();
    redraw(true);
    return { ...m, state: () => ({ kind: st.kind, o: { ...st.o }, rows: st.rows.map((r) => ({ name: r.name, on: r.on, exp: !!r.exp, weight: r.weight, shift: r.shift, n: r.curve ? r.curve.x.length : 0 })), series: plot ? layout(st.rows.map((r) => ({ ...r, dash: DASH[r.dash] })), st.kind, st.o).series.map((s) => s.name) : [] }) };
  }

  M3D.CalcSpecMix = { KINDS, kindInfo, defaults, kindsOf, curveOf, experiment, interp, combine, boltzmannWeights, layout, reportBlock, open };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcSpecMix;
})(typeof window !== 'undefined' ? window : globalThis);
