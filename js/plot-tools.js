/*
 * Grafik çözümleme penceresi: eğri uydurma, tepe etiketleri, türev, integral, düzleştirme ve iki imleç.
 *
 *   M3D.PlotTools.open(plot)     "Çözümle" penceresini açar (js/plot-props.js menüsünden)
 *   M3D.PlotTools.clear(plot)    eklenen çözümleme eğrilerini kaldırır
 *   M3D.PlotTools.has(plot)      grafikte çözümleme katmanı var mı
 *
 * Eklenen eğriler grafiğin kendi serileri olarak çizilir (derived: true); kaydetme, CSV ve görüntü
 * çıktıları onları da içerir. Pencere grafiğin bulunduğu belgede kurulur (hesap ayrı pencerede olabilir).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const PL = () => M3D.Plot;
  const F = () => M3D.Fit;
  const COLORS = { fit: '#be185d', deriv: '#0f766e', integ: '#6d28d9', smooth: '#d97706', peak: '#b91c1c', cursor: '#64748b' };

  const docOf = (plot) => plot.el.ownerDocument;
  const layerOf = (plot) => plot.el.closest('dialog') || docOf(plot).body;
  const fmt = (v, d = 4) => (M3D.Fit ? M3D.Fit.num(v, d) : String(v));

  function maker(doc) {
    return (tag, attrs, ...kids) => {
      const e = doc.createElement(tag);
      for (const [k, v] of Object.entries(attrs || {})) {
        if (v == null || v === false) continue;
        if (k === 'text') e.textContent = v;
        else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else if (k === 'value' || k === 'checked' || k === 'selected' || k === 'disabled') e[k] = v;
        else e.setAttribute(k, v === true ? '' : v);
      }
      for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid);
      return e;
    };
  }

  /** Grafiğin kendi (çözümleme olmayan) serileri. */
  const base = (plot) => (plot.raw().series || []).filter((s) => !s.derived);
  const derived = (plot) => (plot.options().series || []).filter((s) => s.derived);
  const has = (plot) => derived(plot).length > 0;

  function setDerived(plot, list) {
    plot.update({ series: [...base(plot), ...list] });
  }
  function addDerived(plot, s) {
    const keep = derived(plot).filter((q) => q.tag !== s.tag);
    setDerived(plot, [...keep, s]);
  }
  function dropDerived(plot, tag) {
    setDerived(plot, derived(plot).filter((q) => q.tag !== tag));
  }
  const clear = (plot) => setDerived(plot, []);

  /** Pencere içinde seçilen eğrinin (x, y) verisi, istenirse aralıkla sınırlı. */
  function dataOf(plot, k, range) {
    const s = base(plot)[k];
    if (!s) return { x: [], y: [] };
    const X = [];
    const Y = [];
    for (let i = 0; i < Math.min(s.x.length, s.y.length); i++) {
      if (!Number.isFinite(s.x[i]) || !Number.isFinite(s.y[i])) continue;
      if (range && (s.x[i] < range[0] || s.x[i] > range[1])) continue;
      X.push(s.x[i]);
      Y.push(s.y[i]);
    }
    return { x: X, y: Y, name: s.name || 'Eğri' };
  }

  function open(plot) {
    const doc = docOf(plot);
    const h = maker(doc);
    const st = { k: 0, kind: 'linear', range: null, prom: 0, win: 9, peaks: [], last: null };
    const names = base(plot).map((s, i) => s.name || `Eğri ${i + 1}`);
    if (!names.length) return null;

    const dlg = h('dialog', { class: 'calc-input-dlg plot-dlg plot-tools-dlg', 'aria-label': 'Grafiği çözümle' });
    const body = h('div', { class: 'calc-dlg-body' });
    const close = () => dlg.close();
    dlg.addEventListener('close', () => dlg.remove());
    dlg.append(h('div', { class: 'calc-dlg-head' }, h('h3', { text: 'Çözümle' }),
      h('button', { type: 'button', class: 'btn ghost small', text: 'Kapat', onclick: close })), body);

    const out = h('div', { class: 'plot-tools-out', id: 'pt-out', role: 'status' });
    const sel = h('select', { id: 'pt-series', 'aria-label': 'Çözümlenecek eğri', onchange: () => { st.k = Number(sel.value); st.peaks = []; say(); } },
      names.map((n, i) => h('option', { value: String(i), text: n, selected: i === st.k })));
    const xa = h('input', { type: 'text', inputmode: 'decimal', class: 'plot-num', id: 'pt-x1', 'aria-label': 'Birinci imleç', placeholder: 'baş', onchange: () => range() });
    const xb = h('input', { type: 'text', inputmode: 'decimal', class: 'plot-num', id: 'pt-x2', 'aria-label': 'İkinci imleç', placeholder: 'son', onchange: () => range() });
    const parse = (t) => { const v = Number(String(t || '').trim().replace(',', '.')); return Number.isFinite(v) ? v : null; };

    function range() {
      const a = parse(xa.value);
      const b = parse(xb.value);
      st.range = a != null && b != null ? [Math.min(a, b), Math.max(a, b)] : null;
      cursors();
      say();
    }

    /** İki imleci dikey çizgi olarak çizer ve aradaki farkları yazar. */
    function cursors() {
      if (!st.range) { dropDerived(plot, 'cursor1'); dropDerived(plot, 'cursor2'); return; }
      const ax = plot.axes();
      const lo = ax ? ax.y[0] : 0;
      const hi = ax ? ax.y[1] : 1;
      [0, 1].forEach((k) => addDerived(plot, {
        name: k ? 'İkinci imleç' : 'Birinci imleç', tag: `cursor${k + 1}`, derived: true, color: COLORS.cursor, dash: [4, 4], markers: false, pickable: false,
        x: [st.range[k], st.range[k]], y: [lo, hi],
      }));
    }

    const kinds = h('select', { id: 'pt-kind', 'aria-label': 'Uydurulacak eğri', onchange: () => { st.kind = kinds.value; } },
      F().KINDS.map((q) => h('option', { value: q.key, text: q.label, selected: q.key === st.kind })));
    const prom = h('input', { type: 'text', inputmode: 'decimal', class: 'plot-num', id: 'pt-prom', 'aria-label': 'En küçük tepe belirginliği', placeholder: 'kendiliğinden' });
    const win = h('input', { type: 'number', min: '3', max: '101', step: '2', class: 'plot-num', id: 'pt-window', value: String(st.win), 'aria-label': 'Düzleştirme penceresi' });

    /** Çözümleme sonucunu pencerede yazar. */
    function say(extra) {
      out.textContent = '';
      const d = dataOf(plot, st.k, st.range);
      const s = F().stats(d.x, d.y);
      if (s) {
        out.append(h('table', { class: 'calc-table calc-kv' }, h('tbody', {},
          [['Nokta', String(s.n)], ['En küçük · en büyük', `${fmt(s.min)} · ${fmt(s.max)}`], ['Ortalama ± sapma', `${fmt(s.mean)} ± ${fmt(s.sd)}`],
            ['Eğri altındaki alan', fmt(s.area)],
            st.range ? ['İmleçler arası Δx', fmt(st.range[1] - st.range[0])] : null,
            st.range ? ['İmleçlerdeki Δy', fmt(valueAt(d, st.range[1]) - valueAt(d, st.range[0]))] : null]
            .filter(Boolean).map(([k, v]) => h('tr', {}, h('th', { text: k }), h('td', { class: 'num', text: v }))))));
      }
      if (extra) out.append(extra);
    }
    const valueAt = (d, x) => {
      let best = 0;
      for (let i = 1; i < d.x.length; i++) if (Math.abs(d.x[i] - x) < Math.abs(d.x[best] - x)) best = i;
      return d.y[best];
    };

    /** Uydurma: eğri grafiğe eklenir, denklem ve R² yazılır. */
    function runFit() {
      const d = dataOf(plot, st.k, st.range);
      const r = F().fit(st.kind, d.x, d.y);
      if (!r) { say(h('p', { class: 'calc-msg warn', text: 'Bu veriye bu eğri uydurulamadı.' })); return; }
      st.last = { kind: 'fit', r, d };
      const lo = Math.min(...d.x);
      const hi = Math.max(...d.x);
      const n = 200;
      const x = Array.from({ length: n + 1 }, (_, i) => lo + ((hi - lo) * i) / n);
      addDerived(plot, { name: `Uydurma: ${(F().KINDS.find((q) => q.key === st.kind) || {}).label}`, tag: 'fit', derived: true, color: COLORS.fit, markers: false, width: 2, pickable: false, x, y: x.map(r.f) });
      const rows = [['Denklem', r.text], ['R²', fmt(r.r2, 6)], r.r2adj != null ? ['Düzeltilmiş R²', fmt(r.r2adj, 6)] : null, ['RMSE', fmt(r.rmse)]];
      if (r.fwhm) rows.push(['Yarı yükseklikte genişlik', fmt(r.fwhm)], ['Tepe yeri', fmt(r.x0)], ['Tepe alanı', fmt(r.area)]);
      if (r.halfLife) rows.push(['Yarılanma', fmt(r.halfLife)]);
      say(h('table', { class: 'calc-table calc-kv pt-fit' }, h('tbody', {}, rows.filter(Boolean).map(([k, v]) => h('tr', {}, h('th', { text: k }), h('td', { class: k === 'Denklem' ? 'pt-eq' : 'num', text: v }))))));
    }

    function runPeaks() {
      const d = dataOf(plot, st.k, st.range);
      const p = parse(prom.value);
      const span = Math.max(...d.y) - Math.min(...d.y);
      const list = F().peaks(d.x, d.y, { prominence: p != null ? p : span * 0.05, n: 25 });
      st.peaks = list;
      st.last = { kind: 'peaks', list, d };
      // Yalnız en belirgin birkaç tepe etiketlenir; kalabalık eksende yazılar üst üste binmesin
      const top = new Set([...list].sort((a, b) => b.prominence - a.prominence).slice(0, 8));
      const lab = (v) => fmt(v, Math.abs(v) >= 100 ? 0 : 2);
      addDerived(plot, { name: 'Tepeler', tag: 'peak', derived: true, color: COLORS.peak, line: false, markers: true, pickable: false, labels: list.map((q) => (top.has(q) ? lab(q.x) : '')), x: list.map((q) => q.x), y: list.map((q) => q.y) });
      say(list.length
        ? h('table', { class: 'calc-table pt-peaks' },
          h('thead', {}, h('tr', {}, ['x', 'y', 'Belirginlik', 'Genişlik'].map((t) => h('th', { text: t })))),
          h('tbody', {}, list.map((q) => h('tr', {}, [fmt(q.x), fmt(q.y), fmt(q.prominence), fmt(q.fwhm)].map((t) => h('td', { class: 'num', text: t }))))))
        : h('p', { class: 'muted', text: 'Tepe bulunamadı.' }));
    }

    function runDeriv(order) {
      const d = dataOf(plot, st.k, st.range);
      const y = F().derivative(d.x, d.y, { order });
      st.last = { kind: 'deriv', d: { x: d.x, y }, order };
      addDerived(plot, { name: order > 1 ? 'İkinci türev' : 'Türev', tag: 'deriv', derived: true, color: COLORS.deriv, markers: false, pickable: false, x: d.x, y });
      say(h('p', { class: 'calc-note muted', text: order > 1 ? 'İkinci türev eklendi; sıfır geçişleri dönüm noktalarıdır.' : 'Türev eklendi; sıfır geçişleri yerel en büyük ve en küçüklerdir.' }));
    }

    function runIntegral() {
      const d = dataOf(plot, st.k, st.range);
      const y = F().integral(d.x, d.y, { cumulative: true });
      st.last = { kind: 'integ', d: { x: d.x, y } };
      addDerived(plot, { name: 'Birikimli integral', tag: 'integ', derived: true, color: COLORS.integ, markers: false, pickable: false, x: d.x, y });
      say(h('p', { class: 'calc-note muted', text: `Toplam alan: ${fmt(y[y.length - 1])}` }));
    }

    function runSmooth() {
      const d = dataOf(plot, st.k, null);
      const w = Math.max(3, Number(win.value) || 9);
      st.win = w;
      const y = F().smooth(d.y, { window: w, kind: 'savgol' });
      st.last = { kind: 'smooth', d: { x: d.x, y } };
      addDerived(plot, { name: `Düzleştirilmiş (${w})`, tag: 'smooth', derived: true, color: COLORS.smooth, markers: false, width: 2, pickable: false, x: d.x, y });
      say(h('p', { class: 'calc-note muted', text: 'İkinci dereceden kayan uydurma (Savitzky–Golay) ile düzleştirildi; tepe yükseklikleri korunur.' }));
    }

    /** Son çözümlemenin eğrisini ya da tepe listesini Tablo ekranına yazar. */
    function toTable() {
      const host = PL().host;
      if (!host.toTable) return;
      const o = plot.options();
      const title = o.title || o.ariaLabel || o.yLabel || 'Grafik';
      const L = st.last;
      if (L && L.kind === 'peaks') {
        host.toTable({ title: `${title} · tepeler`, head: [o.xLabel || 'x', o.yLabel || 'y', 'Belirginlik', 'Genişlik'], rows: L.list.map((q) => [q.x, q.y, q.prominence, q.fwhm]) });
        return;
      }
      const d = L ? L.d : dataOf(plot, st.k, st.range);
      const head = [o.xLabel || 'x', L && L.kind === 'fit' ? 'uydurma' : o.yLabel || 'y'];
      const rows = L && L.kind === 'fit' ? d.x.map((x) => [x, L.r.f(x)]) : d.x.map((x, i) => [x, d.y[i]]);
      host.toTable({ title: `${title} · çözümleme`, head, rows });
    }

    body.append(
      h('div', { class: 'plot-tools-row' }, h('label', { for: 'pt-series', text: 'Eğri' }), sel,
        h('label', { for: 'pt-x1', text: 'İmleçler' }), xa, h('span', { text: '–' }), xb,
        h('button', { type: 'button', class: 'btn ghost small', id: 'pt-clear-range', text: 'Aralığı kaldır', onclick: () => { xa.value = ''; xb.value = ''; range(); } })),
      h('div', { class: 'plot-tools-row' }, h('label', { for: 'pt-kind', text: 'Uydurma' }), kinds,
        h('button', { type: 'button', class: 'btn', id: 'pt-fit', text: 'Uydur', onclick: runFit })),
      h('div', { class: 'plot-tools-row' }, h('label', { for: 'pt-prom', text: 'Tepe belirginliği' }), prom,
        h('button', { type: 'button', class: 'btn ghost small', id: 'pt-peaks', text: 'Tepeleri bul', onclick: runPeaks })),
      h('div', { class: 'plot-tools-row' },
        h('button', { type: 'button', class: 'btn ghost small', id: 'pt-deriv', text: 'Türev', onclick: () => runDeriv(1) }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'pt-deriv2', text: 'İkinci türev', onclick: () => runDeriv(2) }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'pt-integ', text: 'İntegral', onclick: runIntegral }),
        h('label', { for: 'pt-window', text: 'Düzleştirme' }), win,
        h('button', { type: 'button', class: 'btn ghost small', id: 'pt-smooth', text: 'Düzleştir', onclick: runSmooth })),
      out,
      h('div', { class: 'plot-tools-row end' },
        PL().host.toTable ? h('button', { type: 'button', class: 'btn ghost small', id: 'pt-to-table', text: 'Eğriyi tabloya kaydet', onclick: toTable }) : null,
        h('button', { type: 'button', class: 'btn ghost small', id: 'pt-clear', text: 'Çözümlemeyi temizle', onclick: () => { clear(plot); st.last = null; st.peaks = []; say(); } })),
    );
    say();
    layerOf(plot).append(dlg);
    dlg.show(); // kipsiz: pencere açıkken grafiğe bakılabilir, yakınlaştırılabilir
    return dlg;
  }

  M3D.PlotTools = { open, clear, has };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.PlotTools;
})(typeof window !== 'undefined' ? window : globalThis);
