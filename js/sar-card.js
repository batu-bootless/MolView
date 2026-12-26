/*
 * "SAR" penceresi: tablodaki molekül listesinden eşleşmiş moleküler çiftler, dönüşüm özeti,
 * aktivite uçurumları ve iki boyutlu kütüphane haritası.
 * Hesap: js/sar.js (saf, eşleştirme), js/map.js (saf, PCA/k-ortalamalar), parçalama kimya
 * iş parçacığında (ChemEngine.sarPrepare).
 *
 *   M3D.SARCard.open({ data(), engine, pick(ids), open(id), toast, save, sheet, title })
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const nf = (x, d = 2) => (Number.isFinite(x) ? x.toLocaleString(M3D.I18N && M3D.I18N.lang === 'en' ? 'en' : 'tr', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−') : '—');
  const COLORS = ['#2563eb', '#d97706', '#0f766e', '#be185d', '#6d28d9', '#65a30d', '#0891b2', '#b91c1c'];
  const MAX_ROWS = 2000;          // bundan çok satırda parçalama çok uzun sürer
  const PLOT = { w: 460, h: 340, pad: 38 };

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
    const SAR = M3D.SAR;
    const MAP = M3D.MolMap;
    const S = { tab: 'pairs', value: '', k: 3, minDelta: 1, busy: false, color: 'cluster' };
    let src = { columns: [], rows: [] };
    let prep = [];        // [{ key, scaffold, frags }]
    let items = [];       // SAR girdisi
    let pairs = [];
    let trans = [];
    let map = null;       // { pts, labels, explained, ids }
    let sel = null;       // seçim dikdörtgeni (veri koordinatında)
    let cv = null;

    const stat = h('p', { class: 'pa-note', id: 'sar-stat', 'data-noi18n': true });
    const note = h('p', { class: 'pa-note', id: 'sar-note' });
    const busy = h('p', { class: 'pa-note', id: 'sar-busy', hidden: true, text: 'Hesaplanıyor…' });
    const body = h('div', { class: 'sar-body' });
    const tick = () => new Promise((res) => root.requestAnimationFrame(() => root.setTimeout(res, 0)));

    const valueOf = (r) => (S.value && Number.isFinite(r.values[S.value]) ? r.values[S.value] : null);
    const valueLabel = () => ((src.columns.find((c) => c.key === S.value) || {}).label || '');

    /* ---------- Hesap ---------- */
    async function analyse() {
      src = o.data();
      if (!S.value || !src.columns.some((c) => c.key === S.value)) S.value = (src.columns[0] || {}).key || '';
      const rows = src.rows.filter((r) => r.input);
      if (!rows.length) { note.textContent = T('Tabloda yapısı olan satır yok: SMILES sütunu olan bir liste içe aktarın.'); return; }
      if (rows.length > MAX_ROWS) { note.textContent = `${T('En çok')} ${MAX_ROWS} ${T('satır çözümlenir; süzgeçle daraltın.')}`; return; }
      S.busy = true; busy.hidden = false; note.textContent = ''; await tick();
      try {
        const r = await o.engine.sarPrepare(rows.map((x) => ({ key: String(x.id), input: x.input })));
        prep = r.items || [];
      } catch (err) {
        S.busy = false; busy.hidden = true;
        note.textContent = `${T('Yapılar çözümlenemedi')}: ${err.message || err}`;
        return;
      }
      const byKey = new Map(prep.map((p) => [p.key, p]));
      items = rows.map((x, i) => {
        const p = byKey.get(String(x.id)) || {};
        return { i: x.id, name: x.name || `#${x.id}`, value: valueOf(x), scaffold: p.scaffold || '', frags: p.frags || [], row: i };
      });
      pairs = SAR.pairs(items);
      trans = SAR.transforms(pairs, { minCount: 2 });
      buildMap();
      S.busy = false; busy.hidden = true;
      stats(); render();
    }

    function buildMap() {
      const cols = src.columns.map((c) => c.key);
      const ok = src.rows.filter((r) => r.input && cols.every((k) => Number.isFinite(r.values[k])));
      if (cols.length < 2 || ok.length < 3) { map = null; return; }
      const m = ok.map((r) => cols.map((k) => r.values[k]));
      const p = MAP.pca(m, { k: 2 });
      if (!p.scores.length || !p.scores[0] || p.scores[0].length < 2) { map = null; return; }
      const km = MAP.kmeans(p.scores, S.k, { seed: 11 });
      map = {
        pts: p.scores, labels: km.labels, explained: p.explained, ids: ok.map((r) => r.id), names: ok.map((r) => r.name),
        values: ok.map((r) => valueOf(r)), silhouette: MAP.silhouette(p.scores, km.labels), columns: cols,
      };
    }

    function stats() {
      const n = items.length;
      const withVal = items.filter((x) => Number.isFinite(x.value)).length;
      const parts = [`${n} ${T('molekül')}`, `${pairs.length} ${T('eşleşmiş çift')}`, `${trans.length} ${T('dönüşüm')}`,
        `${SAR.groups(items).length} ${T('iskelet')}`, `${withVal} ${T('değerli satır')}`];
      if (map) parts.push(`${T('harita')} %${nf(100 * (map.explained[0] + (map.explained[1] || 0)), 0)} ${T('açıklanan')}`);
      stat.textContent = parts.join(' · ');
    }

    /* ---------- Harita çizimi ---------- */
    function drawMap() {
      if (!cv || !map) return;
      const dpr = Math.min(2, root.devicePixelRatio || 1);
      cv.width = PLOT.w * dpr; cv.height = PLOT.h * dpr;
      cv.style.width = `${PLOT.w}px`; cv.style.height = `${PLOT.h}px`;
      const g = cv.getContext('2d');
      g.scale(dpr, dpr);
      const css = getComputedStyle(doc.body);
      g.fillStyle = css.getPropertyValue('--card') || '#ffffff';
      g.fillRect(0, 0, PLOT.w, PLOT.h);
      const xs = map.pts.map((p) => p[0]);
      const ys = map.pts.map((p) => p[1]);
      const lo = [Math.min(...xs), Math.min(...ys)];
      const hi = [Math.max(...xs), Math.max(...ys)];
      const sx = (v) => PLOT.pad + ((v - lo[0]) / Math.max(1e-9, hi[0] - lo[0])) * (PLOT.w - PLOT.pad - 14);
      const sy = (v) => PLOT.h - 26 - ((v - lo[1]) / Math.max(1e-9, hi[1] - lo[1])) * (PLOT.h - 40);
      const ink = css.getPropertyValue('--ink') || '#0f172a';
      g.strokeStyle = ink; g.globalAlpha = 0.45; g.lineWidth = 1;
      g.beginPath(); g.moveTo(PLOT.pad - 0.5, 10); g.lineTo(PLOT.pad - 0.5, PLOT.h - 25.5); g.lineTo(PLOT.w - 10, PLOT.h - 25.5); g.stroke();
      g.globalAlpha = 1;
      const vals = map.values.filter(Number.isFinite);
      const vlo = vals.length ? Math.min(...vals) : 0;
      const vhi = vals.length ? Math.max(...vals) : 1;
      const pickSet = sel ? new Set(selected()) : null;
      map.pts.forEach((p, i) => {
        const inSel = !pickSet || pickSet.includes === undefined ? null : null;
        g.beginPath();
        g.arc(sx(p[0]), sy(p[1]), 4, 0, Math.PI * 2);
        if (S.color === 'value' && Number.isFinite(map.values[i])) {
          const t = (map.values[i] - vlo) / Math.max(1e-9, vhi - vlo);
          const c = M3D.CalcSurfaces ? M3D.CalcSurfaces.paletteColor('seq', t, 0, 1) : [37, 99, 235];
          g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
        } else g.fillStyle = COLORS[map.labels[i] % COLORS.length];
        g.globalAlpha = pickSet && !pickSet.has(map.ids[i]) ? 0.25 : 0.9;
        g.fill();
        g.globalAlpha = 1;
        if (pickSet && pickSet.has(map.ids[i])) { g.strokeStyle = '#0f172a'; g.lineWidth = 1.5; g.stroke(); }
        void inSel;
      });
      if (sel) {
        g.strokeStyle = '#0f172a'; g.globalAlpha = 0.7; g.setLineDash([4, 3]); g.lineWidth = 1;
        g.strokeRect(sx(Math.min(sel.x0, sel.x1)), sy(Math.max(sel.y0, sel.y1)), Math.abs(sx(sel.x1) - sx(sel.x0)), Math.abs(sy(sel.y1) - sy(sel.y0)));
        g.setLineDash([]); g.globalAlpha = 1;
      }
      g.fillStyle = ink; g.font = '11px system-ui, sans-serif'; g.textAlign = 'right';
      g.fillText(`${T('1. bileşen')} (%${nf(100 * map.explained[0], 0)}) →`, PLOT.w - 12, PLOT.h - 8);
      g.save(); g.translate(13, 12 + (PLOT.h - 40) / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center';
      g.fillText(`${T('2. bileşen')} (%${nf(100 * (map.explained[1] || 0), 0)}) →`, 0, 0); g.restore();
      cv.dataset.points = String(map.pts.length);
      // Ekrana oturtma bilgisi (fare olaylarında kullanılır)
      cv._scale = { lo, hi, sx, sy };
    }

    /** Seçim dikdörtgenindeki satır kimlikleri. */
    function selected() {
      if (!map || !sel) return [];
      const x0 = Math.min(sel.x0, sel.x1); const x1 = Math.max(sel.x0, sel.x1);
      const y0 = Math.min(sel.y0, sel.y1); const y1 = Math.max(sel.y0, sel.y1);
      return map.ids.filter((id, i) => map.pts[i][0] >= x0 && map.pts[i][0] <= x1 && map.pts[i][1] >= y0 && map.pts[i][1] <= y1);
    }

    function mapEvents() {
      if (!cv) return;
      let drag = null;
      const toData = (ev) => {
        const r = cv.getBoundingClientRect();
        const s = cv._scale;
        if (!s) return null;
        const px = ev.clientX - r.left;
        const py = ev.clientY - r.top;
        const fx = (px - PLOT.pad) / Math.max(1, PLOT.w - PLOT.pad - 14);
        const fy = (PLOT.h - 26 - py) / Math.max(1, PLOT.h - 40);
        return [s.lo[0] + fx * (s.hi[0] - s.lo[0]), s.lo[1] + fy * (s.hi[1] - s.lo[1])];
      };
      cv.addEventListener('pointerdown', (ev) => {
        const p = toData(ev);
        if (!p) return;
        drag = { x0: p[0], y0: p[1] };
        cv.setPointerCapture(ev.pointerId);
      });
      cv.addEventListener('pointermove', (ev) => {
        if (!drag) return;
        const p = toData(ev);
        if (!p) return;
        sel = { ...drag, x1: p[0], y1: p[1] };
        drawMap();
      });
      cv.addEventListener('pointerup', (ev) => {
        if (!drag) return;
        const p = toData(ev);
        drag = null;
        if (!p) return;
        sel = { x0: sel ? sel.x0 : p[0], y0: sel ? sel.y0 : p[1], x1: p[0], y1: p[1] };
        const ids = selected();
        if (ids.length && (Math.abs(sel.x1 - sel.x0) > 1e-9 || Math.abs(sel.y1 - sel.y0) > 1e-9)) {
          o.pick(ids);
          note.textContent = `${ids.length} ${T('molekül seçildi; tablo bu satırlara süzüldü.')}`;
        } else { sel = null; o.pick(null); }
        drawMap();
        render();
      });
    }

    /* ---------- Tablolar ---------- */
    const openCell = (id, name) => h('td', {}, h('button', { type: 'button', class: 'linkish', 'data-open': String(id), text: name, onclick: () => o.open(id) }));

    function render() {
      body.textContent = '';
      if (S.tab === 'map') {
        cv = h('canvas', { id: 'sar-map', role: 'img', 'aria-label': T('Kütüphane haritası') });
        const counts = new Map();
        if (map) for (const l of map.labels) counts.set(l, (counts.get(l) || 0) + 1);
        const legend = map ? h('div', { class: 'sar-legend', id: 'sar-legend' }, S.color === 'value'
          ? [h('span', { class: 'pa-note', 'data-noi18n': true, text: `${T('Renk')}: ${valueLabel()} ${nf(Math.min(...map.values.filter(Number.isFinite)), 2)} → ${nf(Math.max(...map.values.filter(Number.isFinite)), 2)}` })]
          : [...counts.keys()].sort((x, y) => x - y).map((l) => h('span', { class: 'sar-key', 'data-noi18n': true },
            h('i', { style: `background:${COLORS[l % COLORS.length]}` }), `${T('Küme')} ${l + 1} (${counts.get(l)})`))) : null;
        body.append(h('div', { class: 'sar-plot' }, cv, legend),
          h('div', { class: 'sar-table' }, h('p', { class: 'pa-note', id: 'sar-map-note', 'data-noi18n': true,
            text: map ? `${map.pts.length} ${T('molekül')} · ${map.columns.length} ${T('sütun')} · ${T('siluet')} ${nf(map.silhouette, 2)}`
              : T('Harita için en az iki sayısal sütun gerekir: tablo şeridindeki Hesapla düğmesiyle tanımlayıcıları ekleyin.') })));
        drawMap();
        mapEvents();
        return;
      }
      const tb = h('tbody', { 'data-noi18n': true });
      if (S.tab === 'pairs') {
        pairs.slice(0, 300).forEach((p) => tb.append(h('tr', { 'data-pair': `${p.i}-${p.j}` },
          openCell(p.i, p.nameA), openCell(p.j, p.nameB),
          h('td', { text: `${p.rA} → ${p.rB}` }), h('td', { class: 'num', text: p.delta == null ? '—' : nf(p.delta, 2) }))));
        body.append(h('div', { class: 'sar-table wide' }, h('table', { class: 'shape-table', id: 'sar-pairs' },
          h('thead', {}, h('tr', {}, h('th', { text: 'Molekül A' }), h('th', { text: 'Molekül B' }), h('th', { text: 'Değişim' }), h('th', { class: 'num', text: 'Δ' }))), tb)));
      } else if (S.tab === 'trans') {
        trans.slice(0, 200).forEach((t) => tb.append(h('tr', {},
          h('td', { text: `${t.from} → ${t.to}` }), h('td', { class: 'num', text: String(t.n) }),
          h('td', { class: 'num', text: nf(t.mean, 2) }), h('td', { class: 'num', text: nf(t.sd, 2) }),
          h('td', { class: 'num', text: `${nf(t.min, 2)} … ${nf(t.max, 2)}` }))));
        body.append(h('div', { class: 'sar-table wide' }, h('table', { class: 'shape-table', id: 'sar-trans' },
          h('thead', {}, h('tr', {}, h('th', { text: 'Dönüşüm' }), h('th', { class: 'num', text: 'n' }), h('th', { class: 'num', text: 'Ortalama Δ' }),
            h('th', { class: 'num', text: 'Sapma' }), h('th', { class: 'num', text: 'En az … en çok' }))), tb),
        h('p', { class: 'pa-note', text: 'Aynı değişimi yapan en az iki çiftin ortalaması; işaret A→B yönündedir.' })));
      } else {
        const cl = SAR.cliffs(pairs, { minDelta: S.minDelta });
        cl.slice(0, 300).forEach((p) => tb.append(h('tr', { 'data-pair': `${p.i}-${p.j}` },
          openCell(p.i, p.nameA), openCell(p.j, p.nameB),
          h('td', { text: `${p.rA} → ${p.rB}` }), h('td', { class: 'num', text: nf(p.cliff, 2) }))));
        body.append(h('div', { class: 'sar-table wide' }, h('table', { class: 'shape-table', id: 'sar-cliffs' },
          h('thead', {}, h('tr', {}, h('th', { text: 'Molekül A' }), h('th', { text: 'Molekül B' }), h('th', { text: 'Değişim' }), h('th', { class: 'num', text: '|Δ|' }))), tb),
        h('p', { class: 'pa-note', id: 'sar-cliff-note', 'data-noi18n': true, text: `${cl.length} ${T('uçurum')} (|Δ| ≥ ${nf(S.minDelta, 2)})` })));
      }
    }

    /* ---------- Denetimler ---------- */
    const valSel = h('select', { id: 'sar-value', onchange: (e) => { S.value = e.target.value; analyse(); } });
    function fillValues() {
      valSel.textContent = '';
      for (const c of src.columns) { const x = h('option', { value: c.key, text: c.label, 'data-noi18n': true }); x.selected = c.key === S.value; valSel.append(x); }
      if (!src.columns.length) valSel.append(h('option', { value: '', text: T('sayısal sütun yok') }));
    }
    const kSel = h('select', { id: 'sar-k', onchange: (e) => { S.k = Number(e.target.value); buildMap(); stats(); render(); } },
      ['2', '3', '4', '5', '6'].map((v) => { const x = h('option', { value: v, text: `${v} ${T('küme')}` }); x.selected = Number(v) === S.k; return x; }));
    const colorSel = h('select', { id: 'sar-color', onchange: (e) => { S.color = e.target.value; render(); } },
      [['cluster', 'Kümeye göre'], ['value', 'Değere göre']].map(([v, l]) => { const x = h('option', { value: v, text: T(l) }); x.selected = v === S.color; return x; }));
    const deltaIn = h('input', { type: 'number', class: 'calc-num', id: 'sar-delta', step: 'any', min: '0', value: String(S.minDelta),
      onchange: (e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v >= 0) { S.minDelta = v; render(); } } });
    const tabBtn = (key, label) => h('button', { type: 'button', class: `btn ghost small${S.tab === key ? ' on' : ''}`, 'data-tab': key, text: label,
      onclick: () => { S.tab = key; for (const b of dlg.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === key); render(); } });

    function csvText() {
      const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
      if (S.tab === 'trans') return ['donusum_once,donusum_sonra,n,ortalama,sapma,en_az,en_cok',
        ...trans.map((t) => [t.from, t.to, t.n, t.mean, t.sd, t.min, t.max].map(q).join(','))].join('\n');
      if (S.tab === 'map' && map) return ['kimlik,ad,bilesen1,bilesen2,kume,deger',
        ...map.ids.map((id, i) => [id, map.names[i], map.pts[i][0], map.pts[i][1], map.labels[i], map.values[i] ?? ''].map(q).join(','))].join('\n');
      const list = S.tab === 'cliffs' ? SAR.cliffs(pairs, { minDelta: S.minDelta }) : pairs;
      return ['molekul_a,molekul_b,r_a,r_b,cekirdek,delta',
        ...list.map((p) => [p.nameA, p.nameB, p.rA, p.rB, p.core, p.delta ?? ''].map(q).join(','))].join('\n');
    }
    function toSheet() {
      if (S.tab === 'trans') return o.sheet({ origin: 'sar-trans', name: T('SAR dönüşümleri'), head: [T('Dönüşüm'), 'n', T('Ortalama Δ'), T('Sapma')], rows: trans.map((t) => [`${t.from} → ${t.to}`, t.n, t.mean, t.sd]) });
      if (S.tab === 'map' && map) return o.sheet({ origin: 'sar-map', name: T('Kütüphane haritası'), head: [T('Ad'), T('1. bileşen'), T('2. bileşen'), T('Küme'), T('Değer')], rows: map.ids.map((id, i) => [map.names[i], map.pts[i][0], map.pts[i][1], map.labels[i] + 1, map.values[i]]) });
      const list = S.tab === 'cliffs' ? SAR.cliffs(pairs, { minDelta: S.minDelta }) : pairs;
      return o.sheet({ origin: 'sar-pairs', name: S.tab === 'cliffs' ? T('Aktivite uçurumları') : T('Eşleşmiş çiftler'), head: [T('Molekül A'), T('Molekül B'), T('Değişim'), 'Δ'], rows: list.map((p) => [p.nameA, p.nameB, `${p.rA} → ${p.rB}`, p.delta]) });
    }

    dlg = h('dialog', { class: 'export-dialog sar-dialog', 'aria-labelledby': 'sar-title' },
      h('h2', { id: 'sar-title' }, h('span', { text: 'SAR çözümlemesi' }), ' ', h('small', { 'data-noi18n': true, text: o.title ? o.title() : '' })),
      h('div', { class: 'sar-top' },
        h('label', { class: 'pa-field' }, h('span', { text: 'Etkinlik sütunu' }), valSel),
        h('button', { type: 'button', class: 'btn ghost small', id: 'sar-run', text: 'Çözümle', onclick: () => analyse() }),
        h('span', { class: 'nw-space' }),
        tabBtn('pairs', T('Eşleşmiş çiftler')), tabBtn('trans', T('Dönüşümler')), tabBtn('cliffs', T('Uçurumlar')), tabBtn('map', T('Harita'))),
      h('div', { class: 'sar-top second' },
        h('label', { class: 'pa-field', title: 'Yapı neredeyse aynıyken değer bu kadar değişiyorsa uçurum sayılır' }, h('span', { text: 'Uçurum eşiği' }), deltaIn),
        h('label', { class: 'pa-field' }, h('span', { text: 'Harita kümesi' }), kSel),
        h('label', { class: 'pa-field' }, h('span', { text: 'Renk' }), colorSel),
        h('button', { type: 'button', class: 'btn ghost small', id: 'sar-clear', text: 'Seçimi kaldır', onclick: () => { sel = null; o.pick(null); note.textContent = ''; drawMap(); } })),
      stat, busy, body, note,
      h('div', { class: 'shot-actions' },
        h('button', { type: 'button', class: 'btn ghost small', id: 'sar-png', text: 'PNG', onclick: () => { if (cv) o.save(cv.toDataURL('image/png'), 'kutuphane-haritasi.png', 'dataurl'); } }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'sar-csv', text: 'CSV', onclick: () => o.save(`${csvText()}\n`, 'sar.csv', 'text') }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'sar-sheet', text: 'Tabloya kaydet', onclick: toSheet }),
        h('span', { class: 'nw-space' }), h('button', { type: 'button', class: 'btn primary small', text: 'Kapat', onclick: () => dlg.close() })));
    dlg.addEventListener('close', () => { o.pick(null); dlg.remove(); dlg = null; });
    doc.body.append(dlg);
    dlg.show();
    src = o.data();
    S.value = (src.columns[0] || {}).key || '';
    fillValues();
    render();
    analyse();
    return dlg;
  }

  M3D.SARCard = { open };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.SARCard;
})(typeof window !== 'undefined' ? window : globalThis);
