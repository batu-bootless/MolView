/*
 * Yakınsama çalışması penceresi: seçilen ayarı basamak basamak artıran tek nokta hesapları dizisi,
 * enerji ve fark grafiği, sınıra uzatma ve hedef duyarlığa yeten en ucuz seçenek.
 *
 *   M3D.CalcStudy.open({ h, modal, toast, model, molecule, crystal, submit, watch, get, unit, plot, save, toTable, apply })
 *     submit(patch, label)  → { id } (hesabı başlatır)
 *     watch(id, cb)         → iş bitince cb({ E, seconds, error }); durdurmak için dönen işlevi çağır
 *     apply(patch)          → seçilen basamağı kuruluma uygular
 *
 * Hesaplar sırayla çalışır; "Durdur" kalanları iptal eder (başlamış hesabı değil).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const C = () => M3D.ConvStudy;
  const U = () => M3D.QMUnits;
  const TARGETS = [
    { v: 0.1, label: '0,1 kcal/mol (çok sıkı)' },
    { v: 0.5, label: '0,5 kcal/mol (kimyasal doğruluk altı)' },
    { v: 1, label: '1 kcal/mol (kimyasal doğruluk)' },
    { v: 3, label: '3 kcal/mol (kaba)' },
  ];

  function open(env) {
    const { h, toast } = env;
    const S = C();
    const kinds = S.KINDS.filter((k) => (['kpoints', 'cutoff'].includes(k.key) ? !!env.crystal : !env.crystal || k.key === 'basis'));
    if (!kinds.length) { toast('Bu kurulum için yakınsama çalışması yok.', 'error'); return null; }
    const st = { kind: kinds[0].key, target: 1, points: [], running: false, stop: false, order: [] };
    const m = env.modal('calc-study-dlg', 'Yakınsama çalışması');
    const kindSel = h('select', { id: 'study-kind', 'aria-label': 'Değiştirilen ayar', onchange: () => { st.kind = kindSel.value; reset(); } },
      kinds.map((k) => h('option', { value: k.key, text: k.label })));
    const targetSel = h('select', { id: 'study-target', 'aria-label': 'Hedef duyarlık', onchange: () => { st.target = Number(targetSel.value); paint(); } },
      TARGETS.map((t) => h('option', { value: String(t.v), text: t.label, selected: t.v === 1 })));
    const list = h('div', { class: 'study-steps' });
    const startBtn = h('button', { type: 'button', class: 'btn primary', id: 'study-start', text: 'Başlat', onclick: () => run() });
    const stopBtn = h('button', { type: 'button', class: 'btn ghost', id: 'study-stop', text: 'Durdur', hidden: true, onclick: () => { st.stop = true; status('Durduruluyor…'); } });
    const statusEl = h('span', { class: 'muted', id: 'study-status', role: 'status', 'aria-live': 'polite' });
    const table = h('div', { class: 'study-table' });
    const plotBox = h('div', { class: 'calc-plot small study-plot' });
    const note = h('div', { class: 'study-note' });
    const tools = h('div', { class: 'calc-export', hidden: true },
      h('button', { type: 'button', class: 'btn ghost small', id: 'study-apply', text: 'Seçileni kuruluma uygula', onclick: () => applyBest() }),
      env.toTable ? h('button', { type: 'button', class: 'btn ghost small', id: 'study-table', text: 'Tabloya kaydet', onclick: () => toTable() }) : null,
      h('button', { type: 'button', class: 'btn ghost small', id: 'study-csv', text: 'CSV', onclick: () => env.save(csv(), 'yakinsama-calismasi.csv', 'text') }));
    m.body.append(
      h('div', { class: 'study-row' }, h('label', { for: 'study-kind', text: 'Değiştirilen ayar' }), kindSel, h('label', { for: 'study-target', text: 'Hedef duyarlık' }), targetSel, startBtn, stopBtn, statusEl),
      h('p', { class: 'calc-note muted', id: 'study-desc' }), list, table, plotBox, note, tools);
    let plot = null;
    const status = (t) => { statusEl.textContent = t; };

    function reset() {
      st.points = [];
      st.order = S.steps(st.kind, env.model(), { crystal: env.crystal || null });
      m.body.querySelector('#study-desc').textContent = (S.KIND[st.kind] || {}).desc || '';
      list.textContent = '';
      for (const s of st.order) {
        list.append(h('label', { class: 'calc-check study-step' },
          h('input', { type: 'checkbox', checked: true, 'data-step': s.key }), ` ${s.label}`));
      }
      paint();
    }
    const picked = () => st.order.filter((s) => { const b = list.querySelector(`[data-step="${CSS.escape(s.key)}"]`); return !b || b.checked; });

    async function run() {
      if (st.running) return;
      const steps = picked();
      if (steps.length < 2) { toast('En az iki basamak seçin.', 'error'); return; }
      st.running = true;
      st.stop = false;
      st.points = [];
      startBtn.disabled = true;
      stopBtn.hidden = false;
      for (const [i, s] of steps.entries()) {
        if (st.stop) break;
        status(`${i + 1}/${steps.length} · ${s.label} hesaplanıyor…`);
        const row = { ...s, E: null, error: null, seconds: null };
        st.points.push(row);
        paint();
        try {
          const r = await env.submit(s.patch, s.label);
          if (!r || r.error) throw new Error((r && r.error) || 'Hesap başlatılamadı');
          const out = await env.watch(r.id);
          row.id = r.id;
          if (out && out.error) row.error = out.error;
          else { row.E = out ? out.E : null; row.seconds = out ? out.seconds : null; }
        } catch (e) { row.error = (e && e.message) || String(e); }
        paint();
      }
      st.running = false;
      startBtn.disabled = false;
      stopBtn.hidden = true;
      const done = st.points.filter((p) => Number.isFinite(p.E)).length;
      status(st.stop ? `Durduruldu · ${done} basamak bitti` : `Bitti · ${done} basamak`);
      tools.hidden = done < 2;
      paint();
    }

    function result() { return S.analyze(st.points, { target: st.target }); }

    function paint() {
      const r = result();
      table.textContent = '';
      note.textContent = '';
      if (!st.points.length) { if (plot) { plot.destroy(); plot = null; } plotBox.hidden = true; return; }
      table.append(h('table', { class: 'calc-table study-list' },
        h('thead', {}, h('tr', {}, h('th', { text: 'Basamak' }), h('th', { class: 'num', text: 'E (Eₕ)' }), h('th', { class: 'num', text: 'Sınıra fark (kcal/mol)' }), h('th', { class: 'num', text: 'Önceki basamağa fark' }), h('th', { class: 'num', text: 'Süre' }))),
        h('tbody', {}, r.rows.map((x) => h('tr', { class: r.best && x.key === r.best.key ? 'best' : null },
          h('th', { scope: 'row', 'data-noi18n': true, text: x.label }),
          h('td', { class: 'num', text: Number.isFinite(x.E) ? U().fmt(x.E, 8) : x.error ? '—' : '…' }),
          h('td', { class: `num${x.ok ? ' ok' : ''}`, text: x.dLimit == null ? '' : U().fmt(x.dLimit, 2) }),
          h('td', { class: 'num muted', text: x.dPrev == null ? '' : U().fmt(x.dPrev, 2) }),
          h('td', { class: 'num muted', text: x.seconds == null ? '' : U().fmt(x.seconds, 1) }))))));
      const bad = st.points.filter((p) => p.error);
      if (bad.length) note.append(h('p', { class: 'calc-msg error', text: `${bad.length} basamak hata verdi: ${bad[0].error}` }));
      const ok = r.rows.filter((x) => Number.isFinite(x.E));
      if (ok.length >= 2) {
        plotBox.hidden = false;
        if (plot) plot.destroy();
        plot = M3D.Plot.create(plotBox, {
          xLabel: 'Basamak', yLabel: 'sınıra fark (kcal/mol)', integerX: true, ariaLabel: 'Her basamağın sınır enerjisine farkı',
          xFormat: (v) => (Number.isInteger(v) && ok[v - 1] ? ok[v - 1].label : ''),
          series: [
            { name: 'Sınıra fark', x: ok.map((_, i) => i + 1), y: ok.map((x) => x.dLimit) },
            { name: 'Hedef', x: ok.map((_, i) => i + 1), y: ok.map(() => st.target), color: '#64748b', dash: [6, 4], markers: false, pickable: false },
            { name: 'Hedef (−)', x: ok.map((_, i) => i + 1), y: ok.map(() => -st.target), color: '#64748b', dash: [6, 4], markers: false, pickable: false },
          ],
        });
      }
      if (r.limit) note.append(h('p', {}, h('b', { text: 'Sınır kestirimi: ' }), h('span', { 'data-noi18n': true, text: `${U().fmt(r.limit.E, 8)} Eₕ` }), h('span', { class: 'muted', text: ` · ${r.limit.note}` })));
      if (r.best) {
        note.append(h('p', { class: 'study-best' }, h('b', { text: 'Yeten en ucuz basamak: ' }), h('span', { 'data-noi18n': true, text: r.best.label }),
          h('span', { class: 'muted', text: ` · sınıra fark ${U().fmt(r.best.dLimit, 2)} kcal/mol` })));
      } else if (ok.length >= 2) {
        note.append(h('p', { class: 'muted', text: 'Hiçbir basamak hedefin altına inmedi; daha büyük bir basamak ya da daha gevşek bir hedef gerekir.' }));
      }
      if (r.converged) note.append(h('p', { class: 'muted', text: 'Son iki basamak hedefin altında: bu ayar yakınsamış sayılır.' }));
    }

    function applyBest() {
      const r = result();
      const pick = r.best || st.points.filter((p) => Number.isFinite(p.E)).pop();
      if (!pick) { toast('Uygulanacak basamak yok.', 'error'); return; }
      env.apply(pick.patch);
      toast(`Kuruluma uygulandı: ${pick.label}`, 'info');
      m.close();
    }

    const head = ['basamak', 'E_Eh', 'sinira_fark_kcal', 'onceki_fark_kcal', 'sure_s'];
    const rowsOf = () => result().rows.map((x) => [x.label, x.E, x.dLimit, x.dPrev, x.seconds]);
    const csv = () => [head.join(','), ...rowsOf().map((r) => r.map((v) => (v == null ? '' : typeof v === 'number' ? v : `"${String(v).replace(/"/g, '""')}"`)).join(','))].join('\n');
    const toTable = () => env.toTable({ title: `Yakınsama çalışması · ${(S.KIND[st.kind] || {}).label || st.kind}`, head, rows: rowsOf() });

    reset();
    m.open();
    return { kinds: kinds.map((k) => k.key), steps: () => st.order.map((s) => s.key), run, result, close: () => m.close(), el: m.dlg };
  }

  const api = { open, TARGETS };
  M3D.CalcStudy = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
