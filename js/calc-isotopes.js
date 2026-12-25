/*
 * İzotopolog karşılaştırması: birkaç izotop kümesinin frekansları, kaymaları, sıfır nokta enerjileri ve spektrumları.
 * Frekanslar hesaptaki ikinci türevlerden yeniden çözülür (yeni kuantum hesabı gerekmez); modlar kütle ağırlıklı
 * vektörlerin örtüşmesiyle eşlenir, bu yüzden sırası değişen modların kayması da doğru yazılır.
 *
 * Saf işlevler: matchModes(A, B), compare(fd, sets, bin, {T}), csv(cmp), series(cmp, fd, kind, opts).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const need = (g, f) => M3D[g] || (typeof require === 'function' ? require(f) : null);
  const V = () => need('CalcVib', './calc-vib.js');
  const SP = () => need('Spectrum', './spectrum.js');
  const U = () => need('QMUnits', './qm-units.js');
  const T = (tr, en) => (M3D.I18N && M3D.I18N.lang === 'en' ? en : tr);
  const MAX_SETS = 6;
  const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  const sup = (n) => String(n).replace(/\d/g, (d) => SUP[d]);

  /** İzotop kümesinin okunur adı: bir elementin bütün atomları aynıysa "²H", değilse "²H (3, 4)". */
  function labelOf(map, symbols) {
    const by = new Map();
    for (const [i, A] of Object.entries(map || {})) {
      const k = `${symbols[i]}|${A}`;
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(Number(i));
    }
    if (!by.size) return T('doğal', 'natural');
    return [...by].map(([k, idx]) => {
      const [el, A] = k.split('|');
      const all = symbols.filter((s) => s === el).length;
      return `${sup(A)}${el}${idx.length < all ? ` (${idx.map((i) => i + 1).sort((a, b) => a - b).join(', ')})` : all > 1 ? sub(all) : ''}`;
    }).join(' · ');
  }
  const sub = (n) => String(n).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[d]);

  /** Kütle ağırlıklı, birim boydaki mod vektörleri. */
  function weighted(modes, masses) {
    return modes.map((m) => {
      const v = new Float64Array(3 * masses.length);
      let n = 0;
      m.forEach((p, a) => { const w = Math.sqrt(masses[a]); for (let c = 0; c < 3; c++) { v[3 * a + c] = p[c] * w; n += v[3 * a + c] ** 2; } });
      const k = n > 0 ? 1 / Math.sqrt(n) : 0;
      return v.map((x) => x * k);
    });
  }

  /** A[i] → B[j] eşlemesi: örtüşme karesi en büyük çiftten başlanır. Dönen {map, overlap}. */
  function matchModes(A, B) {
    const pairs = [];
    A.forEach((a, i) => B.forEach((b, j) => {
      let s = 0;
      for (let k = 0; k < a.length; k++) s += a[k] * b[k];
      if (s * s > 1e-3) pairs.push([s * s, i, j]);
    }));
    pairs.sort((p, q) => q[0] - p[0]);
    const map = new Array(A.length).fill(-1);
    const overlap = new Array(A.length).fill(0);
    const used = new Set();
    for (const [s, i, j] of pairs) if (map[i] < 0 && !used.has(j)) { map[i] = j; overlap[i] = s; used.add(j); }
    // Eşleşmeyen kalırsa sırayla
    const free = B.map((_, j) => j).filter((j) => !used.has(j));
    map.forEach((j, i) => { if (j < 0 && free.length) map[i] = free.shift(); });
    return { map, overlap };
  }

  /**
   * sets: [{map: {atom: A}, name?}]. Dönen {base, sets}: her küme {label, freqs, ir, vcd, raman, roa, match, overlap, ZPE, G};
   * match[i]: temel hesabın i. modunun karşılığı. bin: CalcVib.loadBin çıktısı.
   */
  function compare(fd, sets, bin, { T: temp } = {}) {
    const s0 = V().defaultSettings(fd);
    if (temp) s0.temperature = temp;
    const TH = need('Thermo', './thermo.js');
    const m0 = fd.masses || TH.massesFor(fd.symbols, fd.isotopes);
    const hm = TH.harmonic(fd.atoms.map((a) => [a[1], a[2], a[3]]), bin.hessian, m0);
    const unflat = (m) => Array.from({ length: fd.n }, (_, a) => [m[3 * a], m[3 * a + 1], m[3 * a + 2]]);
    const Q0 = weighted(hm.modes.map(unflat), m0);
    const one = (map, name) => {
      const r = V().recompute(fd, { ...s0, isotopes: map }, bin);
      const same = !r.recomputedModes;
      const mt = same ? { map: fd.freqs.map((_, i) => i), overlap: fd.freqs.map(() => 1) } : matchModes(Q0, weighted(r.modes, r.masses));
      return { label: name || labelOf(map, fd.symbols), isotopes: map, freqs: r.freqs, ir: r.ir, vcd: r.vcd, raman: same ? fd.raman : r.raman || null, roa: same ? fd.roa : r.roa || null, match: mt.map, overlap: mt.overlap, ZPE: r.thermo.ZPE, G: r.thermo.G, E0: r.thermo.E0 };
    };
    return { base: one(fd.isotopes || {}), sets: sets.map((s) => one(s.map, s.name)), T: s0.temperature };
  }

  function csv(cmp) {
    const q = (t) => `"${String(t).replace(/"/g, '""')}"`;
    const head = ['mode', q(`${cmp.base.label} (cm-1)`), ...cmp.sets.flatMap((s) => [q(`${s.label} (cm-1)`), q(`${s.label} shift (cm-1)`)])];
    const rows = cmp.base.freqs.map((f, i) => [i + 1, f.toFixed(3), ...cmp.sets.flatMap((s) => { const g = s.freqs[s.match[i]]; return [g.toFixed(3), (g - f).toFixed(3)]; })]);
    const k = U().HARTREE_KCAL || 627.5094740631;
    rows.push(['ZPE (kcal/mol)', (cmp.base.ZPE * k).toFixed(4), ...cmp.sets.flatMap((s) => [(s.ZPE * k).toFixed(4), ((s.ZPE - cmp.base.ZPE) * k).toFixed(4)])]);
    return `${[head, ...rows].map((r) => r.join(',')).join('\n')}\n`;
  }

  /** Aynı eksende genişletilmiş spektrumlar. */
  function series(cmp, kind, { fwhm = 10, scale = 1 } = {}) {
    const all = [cmp.base, ...cmp.sets].map((s) => ({ s, st: V().sticksFor({ freqs: s.freqs, [kind]: s[kind] }, kind, { scale, irMode: 'eps' }) })).filter((x) => x.st.length);
    if (!all.length) return [];
    const xmax = Math.max(...all.flatMap((x) => x.st.map((p) => p.x))) + 200;
    return all.map(({ s, st }) => { const c = SP().broaden(st, { shape: 'lorentz', fwhm, xmin: 0, xmax, step: 1 }); return { name: s.label, x: Array.from(c.x), y: Array.from(c.y), markers: false }; });
  }

  /** Titreşimler sekmesinin kartı. env: vibEnv + selectMode(i). */
  function card(env) {
    const { h, fd } = env;
    const fmt = U().fmt;
    const st = (env.st.isoCmp = env.st.isoCmp || { sets: [], open: false, kind: 'ir', text: '' });
    const body = h('div', { class: 'calc-iso-body' });
    const el = h('details', { class: 'calc-sub calc-iso-cmp', open: st.open }, h('summary', { text: 'İzotopolog karşılaştırması' }), body);
    let plot = null;
    el.addEventListener('toggle', () => { st.open = el.open; if (el.open && st.sets.length && !st.cmp) solve(); });
    const input = h('input', { type: 'text', class: 'calc-iso', value: st.text, placeholder: 'ör. H:2 ya da 3:2, 1:18', 'aria-label': 'Karşılaştırılacak izotoplar', 'data-iso': 'text', spellcheck: 'false', maxlength: '400' });
    const status = h('p', { class: 'calc-note muted', role: 'status', 'aria-live': 'polite' });
    const chips = h('div', { class: 'calc-track-chips' });
    const out = h('div', {});
    const quick = ['H', 'C', 'N', 'O'].filter((s) => fd.symbols.includes(s)).map((s) => [s, { H: 2, C: 13, N: 15, O: 18 }[s]]);

    function add(text) {
      st.text = text;
      if (st.sets.length >= MAX_SETS) { env.toast(T(`En çok ${MAX_SETS} küme karşılaştırılır.`, `At most ${MAX_SETS} sets.`), 'error'); return; }
      const p = M3D.CalcSetup.parseIsotopes(text, fd.symbols);
      if (p.errors.length || !Object.keys(p.map).length) { env.toast(`İzotop: ${p.errors[0] || T('en az bir atom yazın', 'enter at least one atom')}`, 'error'); return; }
      const key = JSON.stringify(Object.entries(p.map).sort());
      if (st.sets.some((s) => JSON.stringify(Object.entries(s.map).sort()) === key)) return;
      st.sets.push({ map: p.map });
      st.text = '';
      input.value = '';
      solve();
    }
    async function solve() {
      if (!st.sets.length) { st.cmp = null; paint(); return; }
      status.className = 'calc-note muted';
      status.textContent = 'Frekanslar yeniden çözülüyor…';
      try {
        const bin = await V().loadBin(env);
        const ts = env.st.thermo && env.st.thermo.settings;
        st.cmp = compare(fd, st.sets, bin, { T: ts && ts.temperature });
        status.textContent = '';
      } catch (e) {
        st.sets.pop();
        status.className = 'calc-note warn';
        status.textContent = String((e && e.message) || e);
      }
      paint();
    }
    function paint() {
      chips.textContent = '';
      st.sets.forEach((s, i) => chips.append(h('span', { class: 'calc-track-chip' }, labelOf(s.map, fd.symbols), h('button', { type: 'button', text: '×', title: 'Kaldır', 'aria-label': `${labelOf(s.map, fd.symbols)}: kaldır`, onclick: () => { st.sets.splice(i, 1); solve(); } }))));
      if (plot) { plot.destroy(); plot = null; }
      out.textContent = '';
      const c = st.cmp;
      if (!c || !c.sets.length) return;
      const k = U().HARTREE_KCAL || 627.5094740631;
      const f1 = (v) => (v < 0 ? `${fmt(-v, 1)}i` : fmt(v, 1));
      const sgn = (v, d) => { const r = Number(v.toFixed(d)); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${fmt(Math.abs(r), d)}`; };
      const tb = h('tbody', {}, c.base.freqs.map((f, i) => h('tr', { tabindex: '0', onclick: () => env.selectMode && env.selectMode(i) }, h('td', { class: 'num', text: String(i + 1) }), h('td', { class: 'num', text: f1(f) }),
        c.sets.flatMap((s) => { const g = s.freqs[s.match[i]]; return [h('td', { class: 'num', text: f1(g) }), h('td', { class: 'num muted', title: s.overlap[i] < 0.5 ? T('Bu mod izotopla karışıyor; eşleme yaklaşıktır', 'This mode mixes on substitution; the match is approximate') : null, text: `${sgn(g - f, 1)}${s.overlap[i] < 0.5 ? ' *' : ''}` })]; }))));
      const foot = (label, get, d) => h('tr', { class: 'total' }, h('th', { text: label }), h('td', { class: 'num', text: fmt(get(c.base) * k, d) }), c.sets.flatMap((s) => [h('td', { class: 'num', text: fmt(get(s) * k, d) }), h('td', { class: 'num', text: sgn((get(s) - get(c.base)) * k, d) })]));
      tb.append(foot('ZPE (kcal/mol)', (s) => s.ZPE, 2), foot(T(`G − E₀ (kcal/mol, ${fmt(c.T, 2)} K)`, `G − E₀ (kcal/mol, ${fmt(c.T, 2)} K)`), (s) => s.G - s.E0, 2));
      out.append(h('div', { class: 'calc-modes-wrap' }, h('table', { class: 'calc-table calc-iso-table', 'aria-label': 'İzotopolog karşılaştırması' },
        h('thead', {}, h('tr', {}, h('th', { class: 'num', text: 'Mod' }), h('th', { class: 'num', text: `${c.base.label} (cm⁻¹)` }), c.sets.flatMap((s) => [h('th', { class: 'num', text: s.label }), h('th', { class: 'num', text: 'Kayma' })]))), tb)));
      if (c.sets.some((s) => s.overlap.some((v) => v < 0.5))) out.append(h('p', { class: 'calc-note muted', text: T('* Bu mod izotop değişince başka modlarla karışıyor: eşleme yaklaşıktır.', '* This mode mixes with others on substitution: the match is approximate.') }));
      const kinds = ['ir', 'raman', 'vcd', 'roa'].filter((x) => [c.base, ...c.sets].every((s) => s[x]));
      if (kinds.length && M3D.Plot) {
        if (!kinds.includes(st.kind)) st.kind = kinds[0];
        const holder = h('div', { class: 'calc-plot calc-spec-plot' });
        const seg = h('select', { class: 'table-select', 'aria-label': 'Spektrum türü', onchange: () => { st.kind = seg.value; draw(); } }, kinds.map((x) => h('option', { value: x, text: { ir: 'IR', raman: 'Raman', vcd: 'VCD', roa: 'ROA' }[x], selected: x === st.kind })));
        const draw = () => {
          const vs = env.st.vib || {};
          const o = { key: 'iso-cmp', xLabel: 'Dalga sayısı (cm⁻¹)', yLabel: { ir: 'ε (L mol⁻¹ cm⁻¹)', raman: 'Raman aktivitesi', vcd: 'Δε (L mol⁻¹ cm⁻¹)', roa: 'Iᴿ − Iᴸ (10⁻⁴ Å⁴/amu · cm)' }[st.kind], invertX: st.kind === 'ir' || st.kind === 'vcd', yMin: st.kind === 'ir' || st.kind === 'raman' ? 0 : undefined, zoom: true, series: series(c, st.kind, { fwhm: vs.fwhm || 10, scale: vs.scale || 1 }), ariaLabel: 'İzotopolog spektrumları' };
          if (plot) plot.update(o); else plot = M3D.Plot.create(holder, o);
        };
        out.append(kinds.length > 1 ? h('label', { class: 'calc-unit' }, 'Spektrum ', seg) : '', holder);
        draw();
        if (env.addPlot) env.addPlot(plot);
      }
      out.append(h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Dışa aktar:' }), h('button', { type: 'button', class: 'btn ghost small', text: 'CSV', onclick: () => env.saveOutput && env.saveOutput(csv(c), `${env.base}-izotopologlar.csv`, 'text') }),
        plot ? h('button', { type: 'button', class: 'btn ghost small', text: 'PNG', onclick: () => env.saveOutput && plot && env.saveOutput(plot.toPNG(2), `${env.base}-izotopologlar.png`, 'dataurl') }) : null));
    }
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(input.value); } });
    input.addEventListener('input', () => { st.text = input.value; });
    body.append(h('div', { class: 'calc-row' }, input, h('button', { type: 'button', class: 'btn ghost small', text: '+ Küme ekle', 'data-iso': 'add', onclick: () => add(input.value) }),
      quick.map(([s, A]) => h('button', { type: 'button', class: 'btn ghost small', text: `${sup(A)}${s}`, title: T(`Bütün ${s} atomları ${sup(A)}${s}`, `All ${s} atoms ${sup(A)}${s}`), 'data-iso': s, onclick: () => add(`${s}:${A}`) }))), chips, status, out,
    h('p', { class: 'calc-note muted', text: 'Frekanslar bu hesabın ikinci türevlerinden yeniden çözülür; yeni hesap gerekmez.' }));
    if (st.open && st.sets.length) { if (st.cmp) paint(); else solve(); }
    return el;
  }

  M3D.CalcIsotopes = { labelOf, matchModes, weighted, compare, csv, series, card };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcIsotopes;
})(typeof window !== 'undefined' ? window : globalThis);
