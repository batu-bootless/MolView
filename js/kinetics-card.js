/*
 * "Kinetik" penceresi: bitmiş frekans hesaplarından hız sabiti (geçiş durumu kuramı, tünelleme),
 * k(T) eğrisi ve Arrhenius–Eyring uydurması, mikrokanonik k(E) ve kinetik model çözümü.
 * Hesap: js/kinetics.js (saf), termokimya js/thermo.js, grafik js/plot.js.
 *
 *   M3D.KineticsCard.open({ h, modal, toast, save, records, load, report, unit })
 *     records: [{ id, label }] bitmiş hesaplar · load(id) → kayıt · report(html, başlık)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const K = () => M3D.Kinetics;
  const V = () => M3D.CalcVib;
  const en = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (tr) => (en() && M3D.I18N ? M3D.I18N.t(tr) : tr);
  const HARTREE_KCAL = 627.5094740631;
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);

  /** Sayı biçimi: çok küçük ve çok büyük değerler üstel yazılır (js/plot.js biçimleyicisi). */
  function fmt(v, d = 2) {
    if (!fin(v)) return '—';
    const P = M3D.Plot;
    const a = Math.abs(v);
    if (a !== 0 && (a < 1e-3 || a >= 1e5)) return P ? P.fmtExp(v, 3) : v.toExponential(3);
    return P ? P.fmtNum(v, d) : v.toFixed(d);
  }
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** Hesap kaydından kinetik türü. Frekans adımı yoksa null. */
  function speciesFrom(rec, name) {
    const v = V();
    const fd = v && rec ? v.extractFreq(rec) : null;
    if (!fd) return null;
    const s = v.defaultSettings(fd);
    const pos = fd.freqs.filter((f) => f > 0);
    const neg = fd.freqs.filter((f) => f < 0).map((f) => Math.abs(f));
    const masses = fd.masses || M3D.Thermo.massesFor(fd.symbols, fd.isotopes);
    const E0 = fd.thermo && fin(Number(fd.thermo.E0)) ? Number(fd.thermo.E0) : Number(fd.energy.total_Eh);
    if (!fin(E0)) return null;
    return {
      name: name || '', E0, freqs: pos, imag: neg.length ? Math.max(...neg) : 0, nimag: neg.length,
      masses, coords: fd.atoms.map((a) => [a[1], a[2], a[3]]), sigma: s.symNumber, mult: fd.mult,
      label: fd.label || '', scale: s.freqScale, T: s.temperature, atoms: fd.atoms.length,
    };
  }

  function open(o) {
    const h = o.h;
    const m = o.modal('calc-kin-dlg', T('Kinetik çözümleme'));
    const cands = (o.records || []).slice(0, 300);
    const cache = new Map();
    const S = {
      tab: 'rate',
      reactants: [], ts: null, products: [],
      tunel: 'wigner', standart: 'gaz', T: 298.15, T1: 250, T2: 500, steps: 11, scale: 1, qrrho: false,
      // model
      scheme: 'A -> B ; k=0.2\nB -> C ; k=0.05', c0: {}, tEnd: 60, points: 200, expText: '', expSpecies: '',
      // RRKM
      rrR: null, rrTS: null, rrE0: null, rrDE: 20, rrMax: 20000, rrSigma: 1,
    };
    if (cands.length) { S.reactants = [cands[0].id]; S.ts = (cands[1] || cands[0]).id; S.rrR = cands[0].id; S.rrTS = (cands[1] || cands[0]).id; }
    let rateRows = [];       // k(T) satırları
    let fits = null;
    let sim = null;          // { t, c, species }
    let fit = null;          // deneysel uydurma
    let rrk = null;

    const body = m.body;
    const tabs = h('div', { class: 'calc-kin-tabs', role: 'tablist' });
    const pane = h('div', { class: 'calc-kin-pane' });
    body.append(tabs, pane);

    const opt = (v, t) => h('option', { value: v, text: t });
    const sel = (value, list, onchange, label) => {
      const s = h('select', { 'aria-label': label || '', onchange: (e) => onchange(e.target.value) }, list.map(([v, t]) => opt(v, t)));
      s.value = value;
      return s;
    };
    const numIn = (value, onchange, attrs = {}) => h('input', {
      type: 'number', class: 'calc-num', value: String(value), ...attrs,
      onchange: (e) => { const n = Number(String(e.target.value).replace(',', '.')); onchange(fin(n) ? n : value); },
    });
    const candList = () => cands.map((c) => [c.id, c.label]);
    const labelOf = (id) => (cands.find((c) => c.id === id) || {}).label || id;

    async function species(id) {
      if (!id) return null;
      if (cache.has(id)) return cache.get(id);
      let sp = null;
      try {
        const rec = await o.load(id);
        sp = rec ? speciesFrom(rec, labelOf(id)) : null;
      } catch { sp = null; }
      cache.set(id, sp);
      return sp;
    }

    /* ---------------- Hız sabiti ---------------- */

    function rateInputs() {
      const sideRow = (key, i) => {
        const list = S[key];
        return h('div', { class: 'calc-rxn-row' },
          sel(list[i], candList(), (v) => { list[i] = v; compute(); }, T('Hesap')),
          h('button', {
            type: 'button', class: 'btn ghost small', text: '✕', title: T('Kaldır'), 'aria-label': T('Kaldır'),
            onclick: () => { list.splice(i, 1); render(); compute(); },
          }));
      };
      const side = (key, title) => h('div', { class: 'calc-rxn-side' },
        h('h4', { text: title }),
        S[key].map((_, i) => sideRow(key, i)),
        h('button', {
          type: 'button', class: 'btn ghost small', text: `+ ${T('Ekle')}`, title,
          onclick: () => { S[key].push(cands[0] ? cands[0].id : ''); render(); compute(); },
        }));
      return h('div', { class: 'calc-kin-pick' },
        side('reactants', T('Girenler')),
        h('div', { class: 'calc-rxn-side' }, h('h4', { text: T('Geçiş durumu') }),
          h('div', { class: 'calc-rxn-row' }, sel(S.ts || '', candList(), (v) => { S.ts = v; compute(); }, T('Geçiş durumu')))),
        side('products', T('Ürünler')));
    }

    const out = h('div', { class: 'calc-kin-out', role: 'status', 'aria-live': 'polite' });
    const plotBox = h('div', { class: 'calc-kin-plot' });
    let plot = null;

    async function compute() {
      const Kn = K();
      out.textContent = '';
      rateRows = []; fits = null;
      const rs = (await Promise.all(S.reactants.map(species))).filter(Boolean);
      const ts = await species(S.ts);
      const ps = (await Promise.all(S.products.map(species))).filter(Boolean);
      const miss = [];
      if (S.reactants.length !== rs.length) miss.push(T('Girenler'));
      if (S.ts && !ts) miss.push(T('Geçiş durumu'));
      if (S.products.length !== ps.length) miss.push(T('Ürünler'));
      if (miss.length) out.append(h('p', { class: 'calc-msg bad', text: `${T('Frekans hesabı olmayan seçim var')}: ${miss.join(', ')}` }));
      if (!rs.length || !ts) { paintPlot(); return; }
      const args = { girdiler: rs, gecis: ts, urunler: ps, tunel: S.tunel, standart: S.standart, scale: S.scale, qrrho: S.qrrho };
      let now = null;
      try { now = Kn.tst({ ...args, T: S.T }); } catch (err) { out.append(h('p', { class: 'calc-msg bad', text: String(err.message || err) })); paintPlot(); return; }
      const n = Math.max(2, Math.min(60, Math.trunc(S.steps)));
      const temps = Array.from({ length: n }, (_, i) => S.T1 + ((S.T2 - S.T1) * i) / (n - 1));
      rateRows = Kn.curve(temps, args);
      fits = { ar: Kn.arrhenius(rateRows), ey: Kn.eyring(rateRows) };
      // Ters yön ve denge
      let rev = null; let dGr = null;
      if (ps.length) {
        try {
          rev = Kn.tst({ girdiler: ps, gecis: ts, urunler: rs, T: S.T, tunel: S.tunel, standart: S.standart, scale: S.scale, qrrho: S.qrrho });
          const gp = ps.reduce((a, sp) => a + Kn.gibbs(sp, S.T, { scale: S.scale, qrrho: S.qrrho }).G, 0);
          const gr = rs.reduce((a, sp) => a + Kn.gibbs(sp, S.T, { scale: S.scale, qrrho: S.qrrho }).G, 0);
          dGr = gp - gr;
        } catch { rev = null; }
      }
      paintRate(now, rev, dGr, ts, [...rs, ...ps, ts]);
      paintPlot();
      return now;
    }

    function paintRate(now, rev, dGr, ts, all) {
      const rows = [
        [`ΔG‡ (${fmt(S.T, 2)} K)`, `${fmt(now.dG_kcal)} kcal/mol`],
        ['ΔH‡', `${fmt(now.dH_kcal)} kcal/mol`],
        ['ΔS‡', `${fmt(now.dS_cal)} cal/(mol·K)`],
        [T('Tünelleme κ'), fmt(now.kappa, 3)],
        [`k (${now.birim})`, fmt(now.k)],
      ];
      const half = K().halfLife(now.k, now.mertebe, 1);
      if (half != null) rows.push([T('Yarı ömür (1 M başlangıç)'), `${fmt(half)} s`]);
      if (rev) {
        rows.push([`k${T('geri')} (${rev.birim})`, fmt(rev.k)]);
        if (fin(dGr)) rows.push([T('Denge sabiti K'), fmt(Math.exp((-dGr * 627.5094740631 * 4184) / (8.31446261815324 * S.T)))]);
      }
      if (fits && fits.ar) rows.push([T('Arrhenius: A · Eₐ'), `${fmt(fits.ar.A)} ${fits.ar.birim} · ${fmt(fits.ar.Ea_kcal)} kcal/mol (r² ${fmt(fits.ar.r2, 4)})`]);
      if (fits && fits.ey) rows.push([T('Eyring: ΔH‡ · ΔS‡'), `${fmt(fits.ey.dH_kcal)} kcal/mol · ${fmt(fits.ey.dS_cal)} cal/(mol·K)`]);
      out.append(h('table', { class: 'calc-table' }, h('tbody', {}, rows.map(([k2, v2]) => h('tr', {}, h('th', { text: k2 }), h('td', { class: 'num', text: v2 }))))));
      if (!ts.nimag) out.append(h('p', { class: 'calc-msg warn', text: T('Geçiş durumu seçiminde sanal frekans yok: bu yapı bir geçiş durumu olmayabilir.') }));
      else if (ts.nimag > 1) out.append(h('p', { class: 'calc-msg warn', text: `${T('Geçiş durumunda birden çok sanal frekans var')}: ${ts.nimag}` }));
      if (S.tunel === 'eckart' && !S.products.length) out.append(h('p', { class: 'calc-msg warn', text: T('Eckart düzeltmesi için ürün gerekir; şimdilik Wigner kullanıldı.') }));
      const labels = new Set(all.map((x) => x.label).filter(Boolean));
      if (labels.size > 1) out.append(h('p', { class: 'calc-msg warn', text: T('Seçilen hesaplar farklı yöntemlerle yapılmış; enerjiler karşılaştırılamaz.') }));
    }

    function paintPlot() {
      plotBox.textContent = '';
      plot = null;
      if (S.tab === 'rate') {
        if (rateRows.length < 2) return;
        const x = rateRows.map((r) => 1000 / r.T);
        const series = [{ name: `k (${rateRows[0].birim})`, x, y: rateRows.map((r) => r.k), markers: true }];
        if (S.tunel !== 'yok') series.push({ name: T('tünellemesiz'), x, y: rateRows.map((r) => r.k / r.kappa), dash: M3D.Plot.DASHES.dash, markers: false });
        plot = M3D.Plot.create(plotBox, { xLabel: '1000/T (1/K)', yLabel: `k (${rateRows[0].birim})`, yLog: true, series, key: 'kinetik-k', ariaLabel: T('Hız sabiti grafiği') });
      } else if (S.tab === 'model') {
        if (!sim) return;
        const series = sim.species.map((s, i) => ({ name: s, x: sim.t, y: sim.c.map((row) => row[i]), markers: false }));
        if (fit && fit.exp) {
          series.push({ name: `${fit.species} (${T('deney')})`, x: fit.exp.map((p) => p.t), y: fit.exp.map((p) => p.c), line: false, markers: true, pickable: false });
        }
        plot = M3D.Plot.create(plotBox, { xLabel: T('zaman (s)'), yLabel: T('derişim (mol/L)'), series, key: 'kinetik-model', ariaLabel: T('Derişim–zaman grafiği') });
      } else if (rrk) {
        const rows = rrk.rows.filter((r) => r.k > 0);
        if (rows.length < 2) return;
        plot = M3D.Plot.create(plotBox, {
          xLabel: 'E (cm⁻¹)', yLabel: 'k(E) (1/s)', yLog: true,
          series: [{ name: 'k(E)', x: rows.map((r) => r.E), y: rows.map((r) => r.k), markers: false }],
          key: 'kinetik-rrkm', ariaLabel: T('Mikrokanonik hız grafiği'),
        });
      }
    }

    function rateCSV() {
      const head = ['T_K', 'k', 'kappa', 'dG_kcal', 'dH_kcal', 'dS_cal'];
      const lines = [head.join(',')].concat(rateRows.map((r) => [r.T, r.k, r.kappa, r.dG_kcal, r.dH_kcal, r.dS_cal].map((v) => (fin(v) ? v : '')).join(',')));
      return lines.join('\n');
    }

    function rateReport() {
      const trs = rateRows.map((r) => `<tr><td class="num">${fmt(r.T, 1)}</td><td class="num">${fmt(r.kappa, 3)}</td><td class="num">${fmt(r.dG_kcal)}</td><td class="num">${fmt(r.k)}</td></tr>`).join('');
      const eqn = `${S.reactants.map((id) => esc(labelOf(id))).join(' + ')} → [${esc(labelOf(S.ts))}]‡${S.products.length ? ` → ${S.products.map((id) => esc(labelOf(id))).join(' + ')}` : ''}`;
      const f = fits && fits.ar ? `<p class="rp-meta">Arrhenius: A = ${fmt(fits.ar.A)} ${esc(fits.ar.birim)}, Eₐ = ${fmt(fits.ar.Ea_kcal)} kcal/mol (r² = ${fmt(fits.ar.r2, 4)})</p>` : '';
      return `<h2>${esc(T('Hız sabiti'))}</h2><p><b>${eqn}</b></p>`
        + `<table class="rp-kv"><thead><tr><th>T (K)</th><th>κ</th><th>ΔG‡ (kcal/mol)</th><th>k (${esc(rateRows[0] ? rateRows[0].birim : '')})</th></tr></thead><tbody>${trs}</tbody></table>${f}`;
    }

    /* ---------------- Kinetik model ---------------- */

    const modelOut = h('div', { class: 'calc-kin-out', role: 'status', 'aria-live': 'polite' });
    const c0Box = h('div', { class: 'calc-kin-c0' });

    function parsed() {
      return K().parseModel(S.scheme.replace(/(\d),(\d)/g, '$1.$2'));
    }

    let c0Keys = '';
    function c0Inputs() {
      const mo = parsed();
      const keys = mo.species.join('|');
      if (keys === c0Keys && c0Box.firstChild) return mo;      // tür listesi aynı: girdiler yerinde kalır
      c0Keys = keys;
      c0Box.textContent = '';
      for (const s of mo.species) {
        if (!fin(S.c0[s])) S.c0[s] = 0;
        c0Box.append(h('label', { class: 'calc-kin-c0i' }, h('span', { text: s, 'data-noi18n': true }),
          numIn(S.c0[s], (v) => { S.c0[s] = Math.max(0, v); }, { min: '0', step: '0.1', 'aria-label': `${T('Başlangıç derişimi')} ${s}` })));
      }
      if (!mo.species.length) c0Box.append(h('p', { class: 'calc-note', text: T('Önce tepkime yazın.') }));
      return mo;
    }

    function parseExp(text) {
      const rows = [];
      for (const line of String(text || '').split(/\r?\n/)) {
        const p = line.trim().replace(/;/g, ',').split(/[,\s\t]+/).filter(Boolean).map((x) => Number(x.replace(',', '.')));
        if (p.length >= 2 && fin(p[0]) && fin(p[1])) rows.push({ t: p[0], c: p[1] });
      }
      return rows.sort((a, b) => a.t - b.t);
    }

    function solve() {
      const Kn = K();
      modelOut.textContent = '';
      sim = null; fit = null;
      const mo = parsed();
      for (const e of mo.errors) modelOut.append(h('p', { class: 'calc-msg warn', text: e }));
      if (!mo.reactions.length) { modelOut.append(h('p', { class: 'calc-msg bad', text: T('Çözülecek tepkime yok.') })); paintPlot(); return; }
      if (!mo.species.some((s) => S.c0[s] > 0)) { modelOut.append(h('p', { class: 'calc-msg bad', text: T('En az bir türün başlangıç derişimi sıfırdan büyük olmalı.') })); paintPlot(); return; }
      const opts = { c0: S.c0, tEnd: S.tEnd, points: Math.max(10, Math.min(1000, Math.trunc(S.points))) };
      try { sim = Kn.simulate(mo, opts); } catch (err) { modelOut.append(h('p', { class: 'calc-msg bad', text: String(err.message || err) })); paintPlot(); return; }
      const last = sim.c[sim.c.length - 1];
      const rows = sim.species.map((s, i) => [s, fmt(S.c0[s], 4), fmt(last[i], 4), fmt(Math.max(...sim.c.map((r) => r[i])), 4)]);
      modelOut.append(h('table', { class: 'calc-table' },
        h('thead', {}, h('tr', {}, [T('Tür'), T('Başlangıç (mol/L)'), T('Son (mol/L)'), T('En yüksek (mol/L)')].map((x) => h('th', { text: x })))),
        h('tbody', {}, rows.map((r) => h('tr', {}, h('th', { text: r[0], 'data-noi18n': true }), r.slice(1).map((v) => h('td', { class: 'num', text: v })))))));
      const conc = {};
      sim.species.forEach((s, i) => { conc[s] = last[i]; });
      const fx = Kn.flux(mo, conc);
      modelOut.append(h('h4', { text: `${T('Akı')} (t = ${fmt(S.tEnd, 2)} s)` }),
        h('table', { class: 'calc-table' },
          h('thead', {}, h('tr', {}, [T('Tepkime'), T('Hız (mol/(L·s))'), T('Pay')].map((x) => h('th', { text: x })))),
          h('tbody', {}, fx.map((r) => h('tr', {}, h('th', { text: r.reaction, 'data-noi18n': true }), h('td', { class: 'num', text: fmt(r.rate) }), h('td', { class: 'num', text: `%${fmt(r.share * 100, 1)}` }))))));
      if (mo.reactions.length <= 12 && mo.species.length <= 12) {
        try {
          const se = Kn.sensitivity(mo, opts);
          modelOut.append(h('h4', { text: T('Duyarlılık (d ln c / d ln k, son an)') }),
            h('table', { class: 'calc-table' },
              h('thead', {}, h('tr', {}, h('th', { text: T('Tepkime') }), se.species.map((s) => h('th', { text: s, 'data-noi18n': true })))),
              h('tbody', {}, se.rows.map((r) => h('tr', {}, h('th', { text: r.reaction, 'data-noi18n': true }), r.values.map((v) => h('td', { class: 'num', text: fmt(v, 3) })))))));
        } catch { /* duyarlılık hesaplanamadı: çözüm yine de gösterilir */ }
      }
      paintPlot();
    }

    function runFit() {
      const Kn = K();
      const rows = parseExp(S.expText);
      const mo = parsed();
      if (rows.length < 3) { modelOut.append(h('p', { class: 'calc-msg bad', text: T('En az üç deneysel nokta gerekir (her satırda zaman ve derişim).') })); return; }
      const sp = S.expSpecies || mo.species[0];
      try {
        const r = Kn.fitRates(mo, { species: sp, rows }, { c0: S.c0 });
        fit = { ...r, exp: rows, species: sp };
        // Uydurulan sabitleri metne yaz
        const lines = S.scheme.split(/\r?\n/);
        r.k.forEach((x) => {
          const i = lines.findIndex((l) => l.trim() === x.label.trim());
          if (i >= 0) lines[i] = `${x.label.replace(/;.*$/, '').trim()} ; k=${x.k.toPrecision(4)}`;
        });
        S.scheme = lines.join('\n');
        render();
        solve();
        modelOut.append(h('p', { class: 'calc-msg good', text: `${T('Uydurma bitti')}: ${r.k.map((x) => `k = ${fmt(x.k, 4)}`).join(', ')} · r² = ${fmt(r.r2, 4)}` }));
      } catch (err) {
        modelOut.append(h('p', { class: 'calc-msg bad', text: String(err.message || err) }));
      }
    }

    function modelCSV() {
      if (!sim) return '';
      return [['t_s', ...sim.species].join(',')].concat(sim.t.map((t, i) => [t, ...sim.c[i]].join(','))).join('\n');
    }

    /* ---------------- RRKM ---------------- */

    const rrOut = h('div', { class: 'calc-kin-out', role: 'status', 'aria-live': 'polite' });

    async function runRRKM() {
      const Kn = K();
      rrOut.textContent = '';
      rrk = null;
      const a = await species(S.rrR);
      const b = await species(S.rrTS);
      if (!a || !b) { rrOut.append(h('p', { class: 'calc-msg bad', text: T('Seçimlerden birinde frekans hesabı yok.') })); paintPlot(); return; }
      let E0 = S.rrE0;
      if (!fin(E0) || E0 <= 0) {
        const ga = Kn.gibbs(a, 298.15, {}); const gb = Kn.gibbs(b, 298.15, {});
        E0 = (gb.E0K - ga.E0K) * HARTREE_KCAL * 349.7550881;      // kcal/mol → cm⁻¹
        S.rrE0 = Math.max(0, Math.round(E0));
        render();
      }
      rrk = Kn.rrkm({ freqs: a.freqs, freqsTS: b.freqs, E0: S.rrE0, sigma: Math.max(1, Math.trunc(S.rrSigma)), dE: Math.max(1, Math.trunc(S.rrDE)), Emax: Math.max(S.rrE0 + 1000, S.rrMax) });
      const span = Math.max(S.rrE0, 2000);
      const pick = [0.25, 0.5, 1, 2, 4].map((f) => Math.round(S.rrE0 + f * span));
      const at = (E) => (rrk.rows.find((r) => r.E >= E) || {}).k;
      rrOut.append(h('p', { class: 'calc-note', text: `${T('Engel')} E₀ = ${fmt(S.rrE0, 0)} cm⁻¹ (${fmt(S.rrE0 / 349.7550881, 2)} kcal/mol)` }),
        h('table', { class: 'calc-table' },
          h('thead', {}, h('tr', {}, h('th', { text: 'E (cm⁻¹)' }), h('th', { text: 'k(E) (1/s)' }))),
          h('tbody', {}, pick.map((E) => h('tr', {}, h('th', { text: String(E), 'data-noi18n': true }), h('td', { class: 'num', text: fmt(at(E)) }))))));
      rrOut.append(h('p', { class: 'calc-note muted', text: T('Harmonik doğrudan sayım (Beyer–Swinehart); dönme ve engelli dönüş katkıları sayılmaz.') }));
      paintPlot();
    }

    /* ---------------- Çizim ---------------- */

    function render() {
      tabs.textContent = '';
      for (const [id, label] of [['rate', T('Hız sabiti')], ['model', T('Kinetik model')], ['rrkm', T('Mikrokanonik (RRKM)')]]) {
        tabs.append(h('button', {
          type: 'button', class: `btn ghost small${S.tab === id ? ' on' : ''}`, role: 'tab', 'aria-selected': S.tab === id, text: label,
          onclick: () => { S.tab = id; render(); if (id === 'rate') compute(); else paintPlot(); },
        }));
      }
      pane.textContent = '';
      if (S.tab === 'rate') {
        pane.append(rateInputs(),
          h('div', { class: 'calc-kin-opts' },
            h('label', {}, h('span', { text: T('Tünelleme') }), sel(S.tunel, [['yok', T('Yok')], ['wigner', 'Wigner'], ['eckart', 'Eckart']], (v) => { S.tunel = v; compute(); }, T('Tünelleme'))),
            h('label', {}, h('span', { text: T('Standart durum') }), sel(S.standart, [['gaz', T('Gaz, 1 atm')], ['cozelti', T('Çözelti, 1 M')]], (v) => { S.standart = v; compute(); }, T('Standart durum'))),
            h('label', {}, h('span', { text: T('Sıcaklık (K)') }), numIn(S.T, (v) => { S.T = v > 0 ? v : S.T; compute(); }, { min: '1', max: '5000', step: '10' })),
            h('label', {}, h('span', { text: T('Frekans ölçeği') }), numIn(S.scale, (v) => { S.scale = v > 0 ? v : 1; compute(); }, { min: '0.5', max: '1.2', step: '0.01' })),
            h('label', {}, h('span', { text: T('Aralık (K)') }), h('span', { class: 'calc-kin-pair' },
              numIn(S.T1, (v) => { S.T1 = v; compute(); }, { min: '1', step: '10', 'aria-label': T('Aralık başlangıcı (K)') }),
              numIn(S.T2, (v) => { S.T2 = v; compute(); }, { min: '1', step: '10', 'aria-label': T('Aralık sonu (K)') }))),
            h('label', {}, h('span', { text: T('Nokta') }), numIn(S.steps, (v) => { S.steps = v; compute(); }, { min: '2', max: '60', step: '1' })),
            h('label', { class: 'calc-kin-chk' }, h('input', { type: 'checkbox', checked: S.qrrho, onchange: (e) => { S.qrrho = e.target.checked; compute(); } }), h('span', { text: T('Yarı-sert rotor (düşük frekans düzeltmesi)') }))),
          out, plotBox,
          h('div', { class: 'calc-kin-foot' },
            h('button', { type: 'button', class: 'btn ghost small', text: T('CSV kaydet'), onclick: () => (rateRows.length ? o.save(rateCSV(), 'hiz-sabiti.csv', 'text') : o.toast(T('Önce hesaplayın.'), 'error')) }),
            o.report ? h('button', { type: 'button', class: 'btn ghost small', text: T('Rapora ekle'), onclick: () => (rateRows.length ? o.report(rateReport(), T('Hız sabiti')) : o.toast(T('Önce hesaplayın.'), 'error')) }) : null,
            h('button', {
              type: 'button', class: 'btn ghost small', text: T('Modele aktar'),
              onclick: async () => {
                const now = rateRows.find((r) => Math.abs(r.T - S.T) < 1e-6) || rateRows[0];
                if (!now) { o.toast(T('Önce hesaplayın.'), 'error'); return; }
                const A = S.reactants.map((id, i) => `R${i + 1}`).join(' + ') || 'R1';
                const P = S.products.length ? S.products.map((id, i) => `P${i + 1}`).join(' + ') : 'P1';
                S.scheme = `${A} -> ${P} ; k=${now.k.toPrecision(4)}`;
                S.c0 = {}; S.tab = 'model'; render(); c0Inputs();
                o.toast(T('Hız sabiti modele yazıldı.'), 'ok');
              },
            })));
        compute();
      } else if (S.tab === 'model') {
        const ta = h('textarea', {
          class: 'calc-kin-scheme', rows: '6', spellcheck: 'false', 'data-noi18n': true,
          'aria-label': T('Tepkime şeması'), onchange: (e) => { S.scheme = e.target.value; c0Inputs(); },
        });
        ta.value = S.scheme;
        const expTa = h('textarea', { class: 'calc-kin-exp', rows: '4', spellcheck: 'false', 'data-noi18n': true, 'aria-label': T('Deneysel noktalar'), onchange: (e) => { S.expText = e.target.value; } });
        expTa.value = S.expText;
        const mo = parsed();
        pane.append(
          h('p', { class: 'calc-note', text: T('Her satır bir tepkime: "2A + B -> C ; k=1e3". Tersinir için "<=>" ve "kr=…". Birimler mol/L ve saniye.') }),
          ta,
          h('h4', { text: T('Başlangıç derişimleri (mol/L)') }), c0Box,
          h('div', { class: 'calc-kin-opts' },
            h('label', {}, h('span', { text: T('Süre (s)') }), numIn(S.tEnd, (v) => { S.tEnd = v > 0 ? v : S.tEnd; }, { min: '0.001', step: '1' })),
            h('label', {}, h('span', { text: T('Nokta') }), numIn(S.points, (v) => { S.points = v; }, { min: '10', max: '1000', step: '10' })),
            h('button', { type: 'button', class: 'btn primary small', text: T('Çöz'), onclick: () => solve() })),
          plotBox, modelOut,
          h('h4', { text: T('Deneysel eğriye uydurma') }),
          h('p', { class: 'calc-note', text: T('Her satıra zaman ve derişim yazın; seçilen türün eğrisi hız sabitleri değiştirilerek uydurulur.') }),
          expTa,
          h('div', { class: 'calc-kin-opts' },
            h('label', {}, h('span', { text: T('Tür') }), sel(S.expSpecies || (mo.species[0] || ''), mo.species.map((s) => [s, s]), (v) => { S.expSpecies = v; }, T('Tür'))),
            h('button', { type: 'button', class: 'btn small', text: T('Uydur'), onclick: () => runFit() })),
          h('div', { class: 'calc-kin-foot' },
            h('button', { type: 'button', class: 'btn ghost small', text: T('CSV kaydet'), onclick: () => (sim ? o.save(modelCSV(), 'kinetik-model.csv', 'text') : o.toast(T('Önce çözün.'), 'error')) }),
            o.report ? h('button', {
              type: 'button', class: 'btn ghost small', text: T('Rapora ekle'),
              onclick: () => {
                if (!sim) { o.toast(T('Önce çözün.'), 'error'); return; }
                const last = sim.c[sim.c.length - 1];
                const trs = sim.species.map((s, i) => `<tr><th>${esc(s)}</th><td class="num">${fmt(S.c0[s], 4)}</td><td class="num">${fmt(last[i], 4)}</td></tr>`).join('');
                o.report(`<h2>${esc(T('Kinetik model'))}</h2><pre class="rp-pre">${esc(S.scheme)}</pre>`
                  + `<table class="rp-kv"><thead><tr><th>${esc(T('Tür'))}</th><th>${esc(T('Başlangıç (mol/L)'))}</th><th>${esc(T('Son (mol/L)'))} (t = ${fmt(S.tEnd, 2)} s)</th></tr></thead><tbody>${trs}</tbody></table>`, T('Kinetik model'));
              },
            }) : null));
        c0Inputs();
        paintPlot();
      } else {
        pane.append(
          h('div', { class: 'calc-kin-opts' },
            h('label', {}, h('span', { text: T('Tepkiyen') }), sel(S.rrR || '', candList(), (v) => { S.rrR = v; }, T('Tepkiyen'))),
            h('label', {}, h('span', { text: T('Geçiş durumu') }), sel(S.rrTS || '', candList(), (v) => { S.rrTS = v; }, T('Geçiş durumu'))),
            h('label', {}, h('span', { text: 'E₀ (cm⁻¹)' }), numIn(fin(S.rrE0) ? S.rrE0 : 0, (v) => { S.rrE0 = v; }, { min: '0', step: '100' })),
            h('label', {}, h('span', { text: T('Adım (cm⁻¹)') }), numIn(S.rrDE, (v) => { S.rrDE = v; }, { min: '1', max: '200', step: '5' })),
            h('label', {}, h('span', { text: T('Üst sınır (cm⁻¹)') }), numIn(S.rrMax, (v) => { S.rrMax = v; }, { min: '1000', step: '1000' })),
            h('label', {}, h('span', { text: T('Yol sayısı σ') }), numIn(S.rrSigma, (v) => { S.rrSigma = v; }, { min: '1', max: '20', step: '1' })),
            h('button', { type: 'button', class: 'btn primary small', text: T('Hesapla'), onclick: () => runRRKM() })),
          rrOut, plotBox);
        paintPlot();
      }
    }

    render();
    m.open();
    return { dlg: m.dlg, close: m.close, state: S, compute, solve, runRRKM };
  }

  M3D.KineticsCard = { open, speciesFrom, fmt };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.KineticsCard;
})(typeof window !== 'undefined' ? window : globalThis);
