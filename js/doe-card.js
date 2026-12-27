/*
 * "Deney tasarımı" penceresi: tasarım kurma (tam/kesirli çarpanlı, Plackett–Burman, merkezi birleşik,
 * Box–Behnken, Latin hiperküp), tablodaki sonuçların çözümlemesi (etki, ANOVA, yanıt yüzeyi, en iyi nokta)
 * ve Bayesçi deney önerisi. Hesap: js/doe.js (saf), grafik js/plot.js.
 *
 *   M3D.DoECard.open({ doc, data(), sheet(g), save(data, ad, tür), toast, title() })
 *     data() → { head: [], body: [[]] } (tablo ekranındaki sayfa)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const D = () => M3D.DoE;
  const en = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (tr) => (en() && M3D.I18N ? M3D.I18N.t(tr) : tr);
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const fmt = (v, d = 3) => {
    if (!fin(v)) return '—';
    const P = M3D.Plot;
    const a = Math.abs(v);
    if (a !== 0 && (a < 1e-3 || a >= 1e5)) return P ? P.fmtExp(v, 3) : v.toExponential(3);
    return P ? P.fmtNum(v, d) : v.toFixed(d);
  };
  const KINDS = [
    ['tam', 'Tam çarpanlı'], ['kesirli', 'Kesirli çarpanlı'], ['pb', 'Plackett–Burman tarama'],
    ['ccd', 'Merkezi birleşik'], ['bb', 'Box–Behnken'], ['lhs', 'Latin hiperküp'],
  ];
  const toNum = (v) => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    const t = String(v ?? '').trim().replace(/\s/g, '').replace(',', '.');
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  };

  function h(tag, attrs, ...kids) {
    const n = root.document.createElement(tag);
    for (const [k, x] of Object.entries(attrs || {})) {
      if (k === 'text') n.textContent = x;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), x);
      else if (k === 'checked' || k === 'disabled' || k === 'value') n[k] = x;
      else if (x !== false && x != null) n.setAttribute(k, x === true ? '' : x);
    }
    n.append(...kids.flat().filter((x) => x != null && x !== false));
    return n;
  }

  let dlg = null;

  function open(o) {
    if (dlg) { dlg.show(); return dlg; }
    const doc = root.document;
    const S = {
      tab: 'design',
      factors: [{ name: 'A', type: 'sayisal', low: 0, high: 1, levels: '' }, { name: 'B', type: 'sayisal', low: 0, high: 1, levels: '' }],
      kind: 'tam', levels: 2, replicates: 1, center: null, randomize: true, seed: 1, runs: 0, points: 12, response: T('Yanıt'),
      // çözümleme ve öneri
      cols: [], resp: '', quad: false, inter: true, maximize: true, n: 3, acq: 'ei',
    };
    let design = null;
    let fit = null;
    let anova = null;
    let best = null;
    let tips = null;
    // Merkez noktası: yanıt yüzeyi tasarımlarında varsayılan üç, çarpanlı tasarımlarda sıfır
    const centerOf = () => (S.center == null ? (S.kind === 'ccd' || S.kind === 'bb' ? 3 : 0) : S.center);

    const close = () => { dlg.close(); dlg.remove(); dlg = null; };
    dlg = h('dialog', { class: 'calc-input-dlg doe-dlg', 'aria-label': T('Deney tasarımı') });
    const head = h('div', { class: 'calc-dlg-head' }, h('h3', { text: T('Deney tasarımı') }),
      h('div', { class: 'calc-dlg-tools' }, h('button', { type: 'button', class: 'btn ghost small', text: T('Kapat'), onclick: close })));
    const tabs = h('div', { class: 'calc-kin-tabs', role: 'tablist' });
    const pane = h('div', { class: 'calc-kin-pane' });
    const body = h('div', { class: 'calc-dlg-body' }, tabs, pane);
    dlg.append(head, body);
    dlg.addEventListener('close', () => { dlg = null; });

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

    /* ---------------- Tasarım ---------------- */

    const designOut = h('div', { class: 'calc-kin-out', id: 'doe-preview', role: 'status', 'aria-live': 'polite' });

    const factorList = () => S.factors.map((f, i) => h('div', { class: 'doe-frow' },
      h('input', { type: 'text', value: f.name, 'aria-label': T('Etken adı'), onchange: (e) => { f.name = e.target.value.trim() || `F${i + 1}`; e.target.value = f.name; make(); } }),
      sel(f.type, [['sayisal', T('Sayısal')], ['kategorik', T('Kategorik')]], (v) => { f.type = v; render(); make(); }, T('Tür')),
      f.type === 'kategorik'
        ? h('input', { type: 'text', class: 'doe-levels', value: f.levels, placeholder: T('düzeyler, virgülle'), 'aria-label': T('Düzeyler'), onchange: (e) => { f.levels = e.target.value; make(); } })
        : h('span', { class: 'doe-range' },
          numIn(f.low, (v) => { f.low = v; make(); }, { step: '0.1', 'aria-label': `${f.name} ${T('alt')}` }),
          numIn(f.high, (v) => { f.high = v; make(); }, { step: '0.1', 'aria-label': `${f.name} ${T('üst')}` })),
      h('button', { type: 'button', class: 'btn ghost small', text: '✕', title: T('Kaldır'), 'aria-label': T('Kaldır'), disabled: S.factors.length < 2, onclick: () => { S.factors.splice(i, 1); render(); make(); } })));

    const asFactors = () => S.factors.map((f) => (f.type === 'kategorik'
      ? { name: f.name, type: 'kategorik', levels: String(f.levels || '').split(',').map((x) => x.trim()).filter(Boolean) }
      : { name: f.name, low: Number(f.low), high: Number(f.high) }));

    function make() {
      designOut.textContent = '';
      design = null;
      const F = asFactors();
      const bad = F.find((f) => f.levels && f.levels.length < 2);
      if (bad) { designOut.append(h('p', { class: 'calc-msg bad', text: `${T('Kategorik etkende en az iki düzey gerekir')}: ${bad.name}` })); return; }
      const common = { replicates: S.replicates, center: centerOf(), randomize: S.randomize, seed: S.seed };
      try {
        const Dn = D();
        if (S.kind === 'tam') design = Dn.full(F, { ...common, levels: S.levels });
        else if (S.kind === 'kesirli') design = Dn.fractional(F, { ...common, runs: S.runs || 0 });
        else if (S.kind === 'pb') design = Dn.plackettBurman(F, { randomize: S.randomize, seed: S.seed });
        else if (S.kind === 'ccd') design = Dn.centralComposite(F, { ...common, face: S.levels === 2 ? false : true });
        else if (S.kind === 'bb') design = Dn.boxBehnken(F, { ...common });
        else design = Dn.latinHypercube(F, S.points, { seed: S.seed });
      } catch (err) {
        designOut.append(h('p', { class: 'calc-msg bad', text: String(err.message || err) }));
        return;
      }
      const t = D().toTable(design, { response: S.response });
      designOut.dataset.runs = String(design.runs.length);
      const note = design.alpha ? `${T(design.note)} · α = ${fmt(design.alpha, 3)}` : T(design.note);
      designOut.append(h('p', { class: 'calc-note', id: 'doe-note', text: `${design.runs.length} ${T('deneyler')} · ${note}` }));
      const show = t.rows.slice(0, 60);
      designOut.append(h('div', { class: 'doe-tablewrap' }, h('table', { class: 'calc-table' },
        h('thead', {}, h('tr', {}, t.head.map((x) => h('th', { text: x, 'data-noi18n': true })))),
        h('tbody', {}, show.map((r) => h('tr', {}, r.map((v, i) => h('td', {
          class: i === 0 || fin(v) ? 'num' : '',
          text: typeof v === 'number' ? fmt(v, Number.isInteger(v) ? 0 : 4) : String(v), 'data-noi18n': true,
        }))))))));
      if (t.rows.length > show.length) designOut.append(h('p', { class: 'calc-note muted', text: `${T('İlk')} ${show.length} ${T('satır gösteriliyor')}` }));
    }

    const designCSV = () => {
      const t = D().toTable(design, { response: S.response });
      return [t.head.join(','), ...t.rows.map((r) => r.join(','))].join('\n');
    };

    /* ---------------- Çözümleme ---------------- */

    const anaOut = h('div', { class: 'calc-kin-out', id: 'doe-analysis', role: 'status', 'aria-live': 'polite' });
    const plotBox = h('div', { class: 'calc-kin-plot' });

    /** Tablodan etken ve yanıt sütunlarını okur. */
    function readTable() {
      const src = o.data() || { head: [], body: [] };
      const head = src.head || [];
      const body = (src.body || []).filter((r) => r && r.length);
      const numeric = head.map((_, c) => body.length > 0 && body.every((r) => r[c] === '' || r[c] == null || toNum(r[c]) != null));
      return { head, body, numeric };
    }

    function buildModel() {
      const { head, body, numeric } = readTable();
      const ri = head.indexOf(S.resp);
      const cols = S.cols.map((name) => head.indexOf(name)).filter((i) => i >= 0);
      if (ri < 0 || !cols.length) return null;
      const rows = body.filter((r) => toNum(r[ri]) != null && cols.every((c) => r[c] != null && String(r[c]).trim() !== ''));
      if (rows.length < 3) return null;
      const factors = cols.map((c) => {
        if (numeric[c]) {
          const vals = rows.map((r) => toNum(r[c]));
          return { name: head[c], low: Math.min(...vals), high: Math.max(...vals) };
        }
        return { name: head[c], type: 'kategorik', levels: [...new Set(rows.map((r) => String(r[c])))] };
      });
      const coded = rows.map((r) => factors.map((f, k) => D().encode(f, numeric[cols[k]] ? toNum(r[cols[k]]) : r[cols[k]])));
      const y = rows.map((r) => toNum(r[ri]));
      return { factors, coded, y, rows, head, cols, ri };
    }

    function analyse() {
      anaOut.textContent = '';
      fit = null; anova = null; best = null;
      const m = buildModel();
      if (!m) { anaOut.append(h('p', { class: 'calc-msg bad', text: T('En az üç satır, bir yanıt sütunu ve bir etken sütunu seçin.') })); paintPlot(); return; }
      const ts = D().terms(m.factors, { interactions: S.inter, quadratic: S.quad });
      if (ts.length > m.coded.length) {
        anaOut.append(h('p', { class: 'calc-msg bad', text: `${T('Terim sayısı deney sayısını aşıyor')}: ${ts.length} > ${m.coded.length}` }));
        paintPlot(); return;
      }
      try {
        anova = D().anova(m.coded, m.y, ts);
        fit = anova.fit;
      } catch (err) { anaOut.append(h('p', { class: 'calc-msg bad', text: String(err.message || err) })); paintPlot(); return; }
      best = D().optimum(fit, ts, m.factors, { maximize: S.maximize });
      anaOut.append(h('p', { class: 'calc-note', text: `${m.coded.length} ${T('deneyler')} · R² = ${fmt(anova.r2, 4)}${anova.adj != null ? ` · ${T('düzeltilmiş')} R² = ${fmt(anova.adj, 4)}` : ''}` }));
      if (anova.saturated) anaOut.append(h('p', { class: 'calc-msg warn', text: T('Terim sayısı deney sayısına eşit: hata kestirilemiyor, p değeri verilemez.') }));
      const sorted = [...anova.rows].sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
      const top = Math.max(...sorted.map((r) => Math.abs(r.effect)), 1e-12);
      anaOut.append(h('h4', { text: T('Etkiler (Pareto)') }),
        h('div', { class: 'doe-pareto', id: 'doe-pareto' }, sorted.map((r) => h('div', { class: 'doe-bar' },
          h('span', { class: 'doe-bar-l', text: r.label, 'data-noi18n': true }),
          h('span', { class: 'doe-bar-t' }, h('i', { style: `width:${(Math.abs(r.effect) / top) * 100}%`, class: r.p != null && r.p < 0.05 ? 'on' : '' })),
          h('span', { class: 'doe-bar-v', text: fmt(r.effect, 3) }),
          h('span', { class: 'doe-bar-p', text: r.p == null ? '—' : `p = ${fmt(r.p, 4)}` })))));
      anaOut.append(h('h4', { text: T('Varyans çözümlemesi') }),
        h('table', { class: 'calc-table', id: 'doe-anova' },
          h('thead', {}, h('tr', {}, [T('Terim'), T('Kareler toplamı'), 'F', 'p'].map((x) => h('th', { text: x })))),
          h('tbody', {}, [
            ...anova.rows.map((r) => h('tr', {}, h('th', { text: r.label, 'data-noi18n': true }), h('td', { class: 'num', text: fmt(r.ss, 4) }), h('td', { class: 'num', text: r.F == null ? '—' : fmt(r.F, 2) }), h('td', { class: 'num', text: r.p == null ? '—' : fmt(r.p, 4) }))),
            h('tr', {}, h('th', { text: T('Model') }), h('td', { class: 'num', text: fmt(anova.model.ss, 4) }), h('td', { class: 'num', text: anova.model.F == null ? '—' : fmt(anova.model.F, 2) }), h('td', { class: 'num', text: anova.model.p == null ? '—' : fmt(anova.model.p, 4) })),
            h('tr', {}, h('th', { text: T('Artık') }), h('td', { class: 'num', text: fmt(anova.error.ss, 4) }), h('td', { class: 'num', text: `${T('sd')} ${anova.error.df}` }), h('td', {})),
          ])));
      const at = Object.entries(best.at).map(([k, v]) => `${k} = ${typeof v === 'number' ? fmt(v, 3) : v}`).join(' · ');
      anaOut.append(h('h4', { text: S.maximize ? T('Kestirilen en yüksek yanıt') : T('Kestirilen en düşük yanıt') }),
        h('p', { class: 'calc-note', id: 'doe-opt', text: `${fmt(best.value, 4)} @ ${at}`, 'data-noi18n': true }),
        h('p', { class: 'calc-note muted', text: T('Kestirim yalnız denenen aralık içinde geçerlidir; uç noktada çıkan en iyi, aralığın dışına işaret edebilir.') }));
      paintPlot(m, ts);
    }

    function paintPlot(m, ts) {
      plotBox.textContent = '';
      if (S.tab !== 'analysis' || !fit || !m) return;
      const nums = m.factors.map((f, i) => (D().isCat(f) ? -1 : i)).filter((i) => i >= 0);
      if (nums.length >= 2) {
        const [i, j] = nums;
        const levels = [-1, -0.5, 0, 0.5, 1];
        const s = D().surface(fit, ts, i, j, { n: 25 });
        const series = levels.map((lv) => {
          const row = s.y.reduce((bestIdx, v, k) => (Math.abs(v - lv) < Math.abs(s.y[bestIdx] - lv) ? k : bestIdx), 0);
          return { name: `${m.factors[j].name} = ${fmt(D().decode(m.factors[j], s.y[row]), 2)}`, x: s.x.map((c) => D().decode(m.factors[i], c)), y: s.z[row], markers: false };
        });
        M3D.Plot.create(plotBox, { xLabel: m.factors[i].name, yLabel: S.resp, series, key: 'doe-surface', ariaLabel: T('Yanıt yüzeyi') });
      } else {
        const pred = m.coded.map((r) => fit.predict(ts.map((t) => t.cols.reduce((p, c) => p * r[c], 1))));
        M3D.Plot.create(plotBox, {
          xLabel: T('ölçülen'), yLabel: T('kestirilen'),
          series: [{ name: T('deneyler'), x: m.y, y: pred, line: false, markers: true },
            { name: T('birebir'), x: [Math.min(...m.y), Math.max(...m.y)], y: [Math.min(...m.y), Math.max(...m.y)], markers: false, dash: M3D.Plot.DASHES.dash, pickable: false }],
          key: 'doe-fit', ariaLabel: T('Ölçülen ve kestirilen'),
        });
      }
    }

    /* ---------------- Bayesçi öneri ---------------- */

    const bayOut = h('div', { class: 'calc-kin-out', id: 'doe-tips', role: 'status', 'aria-live': 'polite' });

    function suggest() {
      bayOut.textContent = '';
      tips = null;
      const m = buildModel();
      if (!m) { bayOut.append(h('p', { class: 'calc-msg bad', text: T('En az üç satır, bir yanıt sütunu ve bir etken sütunu seçin.') })); return; }
      const runs = m.rows.map((r) => Object.fromEntries(m.factors.map((f, k) => [f.name, D().isCat(f) ? String(r[m.cols[k]]) : toNum(r[m.cols[k]])])));
      try {
        tips = D().suggest(m.factors, { runs, y: m.y }, { n: S.n, kind: S.acq, maximize: S.maximize, seed: S.seed });
      } catch (err) { bayOut.append(h('p', { class: 'calc-msg bad', text: String(err.message || err) })); return; }
      bayOut.append(h('p', { class: 'calc-note', text: `${m.rows.length} ${T('sonuçtan')} ${tips.suggestions.length} ${T('deney önerisi')} · ${S.acq === 'ei' ? T('beklenen iyileşme') : T('üst güven sınırı')}` }));
      bayOut.append(h('table', { class: 'calc-table', id: 'doe-tip-table' },
        h('thead', {}, h('tr', {}, h('th', { text: '#' }), m.factors.map((f) => h('th', { text: f.name, 'data-noi18n': true })), h('th', { text: `${T('kestirim')} ± sd` }))),
        h('tbody', {}, tips.suggestions.map((s, i) => h('tr', {},
          h('th', { text: String(i + 1), 'data-noi18n': true }),
          m.factors.map((f) => h('td', { class: 'num', text: typeof s.at[f.name] === 'number' ? fmt(s.at[f.name], 3) : String(s.at[f.name]), 'data-noi18n': true })),
          h('td', { class: 'num', text: `${fmt(s.mean, 3)} ± ${fmt(s.sd, 3)}` }))))));
      bayOut.append(h('p', { class: 'calc-note muted', text: T('Öneriler Gauss süreci kestirimine dayanır: hem iyi görünen hem de az denenmiş bölgeler seçilir.') }));
    }

    /* ---------------- Sütun seçimi ---------------- */

    function columnPicker() {
      const { head, numeric, body } = readTable();
      if (!head.length || !body.length) return h('p', { class: 'calc-msg bad', text: T('Tablo ekranında satır yok: önce tasarımı tabloya yazın ve sonuçları doldurun.') });
      const index = (x) => x === '#' || x === 'No';                       // sıra sütunu etken değildir
      if (!S.resp || !head.includes(S.resp)) {
        const nums = head.filter((x, i) => numeric[i] && !index(x));       // yanıt genelde son sayısal sütundur
        S.resp = nums.length ? nums[nums.length - 1] : head[head.length - 1];
      }
      if (!S.cols.length) {
        S.cols = head.filter((x, i) => x !== S.resp && !index(x) && (numeric[i] || new Set(body.map((r) => String(r[i]))).size <= 6)).slice(0, 4);
      }
      return h('div', { class: 'doe-cols' },
        h('label', {}, h('span', { text: T('Yanıt sütunu') }), (() => { const s2 = sel(S.resp, head.filter((x, i) => numeric[i]).map((x) => [x, x]), (v) => { S.resp = v; S.cols = S.cols.filter((c) => c !== v); render(); }, T('Yanıt sütunu')); s2.id = 'doe-resp'; return s2; })()),
        h('fieldset', { class: 'doe-colset' }, h('legend', { text: T('Etken sütunları') }),
          head.filter((x) => x !== S.resp).map((x) => h('label', { class: 'doe-chk' },
            h('input', { type: 'checkbox', 'data-col': x, checked: S.cols.includes(x), onchange: (e) => { S.cols = e.target.checked ? [...S.cols, x] : S.cols.filter((c) => c !== x); } }),
            h('span', { text: x, 'data-noi18n': true })))));
    }

    /* ---------------- Çizim ---------------- */

    function render() {
      tabs.textContent = '';
      for (const [id, label] of [['design', T('Tasarım')], ['analysis', T('Çözümleme')], ['bayes', T('Bayesçi öneri')]]) {
        tabs.append(h('button', {
          type: 'button', class: `btn ghost small${S.tab === id ? ' on' : ''}`, role: 'tab', 'aria-selected': S.tab === id, text: label, 'data-tab': id,
          onclick: () => { S.tab = id; render(); },
        }));
      }
      pane.textContent = '';
      if (S.tab === 'design') {
        pane.append(
          h('h4', { text: T('Etkenler') }),
          h('div', { class: 'doe-factors' }, factorList()),
          h('button', { type: 'button', class: 'btn ghost small', text: `+ ${T('Etken ekle')}`, onclick: () => { S.factors.push({ name: String.fromCharCode(65 + S.factors.length), type: 'sayisal', low: 0, high: 1, levels: '' }); render(); make(); } }),
          h('div', { class: 'calc-kin-opts' },
            h('label', {}, h('span', { text: T('Tasarım') }), (() => { const s2 = sel(S.kind, KINDS.map(([v, t]) => [v, T(t)]), (v) => { S.kind = v; render(); make(); }, T('Tasarım')); s2.id = 'doe-kind'; return s2; })()),
            S.kind === 'tam' ? h('label', {}, h('span', { text: T('Düzey') }), sel(String(S.levels), [['2', '2'], ['3', '3']], (v) => { S.levels = Number(v); make(); }, T('Düzey'))) : null,
            S.kind === 'kesirli' ? h('label', {}, h('span', { text: T('Deney sayısı') }), sel(String(S.runs), [['0', T('en küçük')], ['8', '8'], ['16', '16']], (v) => { S.runs = Number(v); make(); }, T('Deney sayısı'))) : null,
            S.kind === 'lhs' ? h('label', {}, h('span', { text: T('Nokta') }), numIn(S.points, (v) => { S.points = v; make(); }, { min: '3', max: '200', step: '1' })) : null,
            ['tam', 'kesirli', 'ccd', 'bb'].includes(S.kind) ? h('label', {}, h('span', { text: T('Merkez noktası') }), numIn(centerOf(), (v) => { S.center = Math.max(0, v); make(); }, { min: '0', max: '10', step: '1' })) : null,
            ['tam', 'kesirli'].includes(S.kind) ? h('label', {}, h('span', { text: T('Yineleme') }), numIn(S.replicates, (v) => { S.replicates = Math.max(1, v); make(); }, { min: '1', max: '10', step: '1' })) : null,
            h('label', {}, h('span', { text: T('Tohum') }), numIn(S.seed, (v) => { S.seed = v; make(); }, { min: '1', max: '99999', step: '1' })),
            h('label', { class: 'calc-kin-chk' }, h('input', { type: 'checkbox', checked: S.randomize, onchange: (e) => { S.randomize = e.target.checked; make(); } }), h('span', { text: T('Sırayı karıştır') })),
            h('label', {}, h('span', { text: T('Yanıt sütunu adı') }), h('input', { type: 'text', value: S.response, 'aria-label': T('Yanıt sütunu adı'), onchange: (e) => { S.response = e.target.value.trim() || T('Yanıt'); make(); } }))),
          designOut,
          h('div', { class: 'calc-kin-foot' },
            h('button', {
              type: 'button', class: 'btn primary small', id: 'doe-to-table', text: T('Tabloya yaz'),
              onclick: () => {
                if (!design) { o.toast(T('Önce tasarımı kurun.'), 'error'); return; }
                const t = D().toTable(design, { response: S.response });
                o.sheet({ origin: `doe|${design.kind}`, name: `${T('Deney tasarımı')} (${design.kind})`, head: t.head, rows: t.rows });
              },
            }),
            h('button', { type: 'button', class: 'btn ghost small', text: T('CSV kaydet'), onclick: () => (design ? o.save(designCSV(), 'deney-tasarimi.csv', 'text') : o.toast(T('Önce tasarımı kurun.'), 'error')) })));
        make();
      } else if (S.tab === 'analysis') {
        pane.append(columnPicker(),
          h('div', { class: 'calc-kin-opts' },
            h('label', { class: 'calc-kin-chk' }, h('input', { type: 'checkbox', checked: S.inter, onchange: (e) => { S.inter = e.target.checked; } }), h('span', { text: T('Etkileşimler') })),
            h('label', { class: 'calc-kin-chk' }, h('input', { type: 'checkbox', checked: S.quad, onchange: (e) => { S.quad = e.target.checked; } }), h('span', { text: T('Kare terimleri') })),
            h('label', {}, h('span', { text: T('Amaç') }), sel(S.maximize ? 'max' : 'min', [['max', T('En büyüğü ara')], ['min', T('En küçüğü ara')]], (v) => { S.maximize = v === 'max'; }, T('Amaç'))),
            h('button', { type: 'button', class: 'btn primary small', id: 'doe-run', text: T('Çözümle'), onclick: () => analyse() })),
          plotBox, anaOut,
          h('div', { class: 'calc-kin-foot' },
            h('button', {
              type: 'button', class: 'btn ghost small', text: T('CSV kaydet'),
              onclick: () => {
                if (!anova) { o.toast(T('Önce çözümleyin.'), 'error'); return; }
                const lines = [['terim', 'katsayi', 'etki', 'kareler_toplami', 'F', 'p'].join(',')]
                  .concat(anova.rows.map((r) => [r.label, r.beta, r.effect, r.ss, r.F ?? '', r.p ?? ''].join(',')));
                o.save(lines.join('\n'), 'etki-cozumlemesi.csv', 'text');
              },
            })));
      } else {
        pane.append(columnPicker(),
          h('div', { class: 'calc-kin-opts' },
            h('label', {}, h('span', { text: T('Amaç') }), sel(S.maximize ? 'max' : 'min', [['max', T('En büyüğü ara')], ['min', T('En küçüğü ara')]], (v) => { S.maximize = v === 'max'; }, T('Amaç'))),
            h('label', {}, h('span', { text: T('Öneri sayısı') }), numIn(S.n, (v) => { S.n = Math.max(1, Math.min(10, v)); }, { min: '1', max: '10', step: '1' })),
            h('label', {}, h('span', { text: T('Ölçüt') }), sel(S.acq, [['ei', T('Beklenen iyileşme')], ['ucb', T('Üst güven sınırı')]], (v) => { S.acq = v; }, T('Ölçüt'))),
            h('label', {}, h('span', { text: T('Tohum') }), numIn(S.seed, (v) => { S.seed = v; }, { min: '1', max: '99999', step: '1' })),
            h('button', { type: 'button', class: 'btn primary small', id: 'doe-suggest', text: T('Öner'), onclick: () => suggest() })),
          bayOut,
          h('div', { class: 'calc-kin-foot' },
            h('button', {
              type: 'button', class: 'btn ghost small', id: 'doe-tips-table', text: T('Tabloya yaz'),
              onclick: () => {
                if (!tips) { o.toast(T('Önce öneri alın.'), 'error'); return; }
                const names = Object.keys(tips.suggestions[0].at);
                o.sheet({
                  origin: 'doe|oneri', name: T('Deney önerileri'),
                  head: ['#', ...names, T('kestirim'), 'sd'],
                  rows: tips.suggestions.map((s, i) => [i + 1, ...names.map((n) => s.at[n]), s.mean, s.sd]),
                });
              },
            })));
      }
    }

    render();
    (doc.body).append(dlg);
    dlg.showModal();
    return dlg;
  }

  M3D.DoECard = { open, KINDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.DoECard;
})(typeof window !== 'undefined' ? window : globalThis);
