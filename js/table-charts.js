/*
 * Tablo grafikleri ve sütun istatistikleri.
 *
 * Saf hesap (DOM yok, birim testli):
 *   stats(values)                → { n, missing, min, q1, median, q3, max, mean, sd, iqr, lo, hi, outliers }  (lo/hi: bıyık uçları)
 *   histogram(values, {bins})    → { edges, counts, width, rule }  (Freedman–Diaconis, en az √n aralık; yayılım yoksa Sturges)
 *   pearson(x, y)                → doğrusal bağıntı katsayısı
 *   spearman(x, y)               → sıra bağıntısı
 *   corrMatrix(cols)             → { keys, m }  ikili Pearson matrisi (ortak dolu satırlar)
 *   pairs(xs, ys)                → iki sütunun ortak dolu satırları [{ x, y, i }]
 *
 * Arayüz: M3D.TableCharts.open({ doc, matrix(), openRow(i), save(data, ad, tür), toSheet(g) })
 *   dağılım + regresyon · histogram · kutu grafiği · korelasyon haritası · sütun istatistikleri
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const fin = (v) => Number.isFinite(v);
  // Sayı okuma tablo ekranıyla aynı kuraldır ("1.234" → 1,234; "1.234,5" → 1234,5)
  const TV = () => M3D.TableView || (typeof require === 'function' ? require('./table.js') : null);
  const num = (v) => (typeof v === 'number' ? (fin(v) ? v : null) : TV().toNumber(v));
  const sum = (v) => v.reduce((a, b) => a + b, 0);

  /** Sıralı dizide p yüzdeliği (doğrusal ara değer). */
  function quantile(sorted, p) {
    if (!sorted.length) return null;
    const h = (sorted.length - 1) * p;
    const lo = Math.floor(h);
    const hi = Math.ceil(h);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (h - lo);
  }

  function stats(values) {
    const v = (values || []).map(num).filter((x) => x != null);
    const missing = (values || []).length - v.length;
    if (!v.length) return { n: 0, missing, min: null, q1: null, median: null, q3: null, max: null, mean: null, sd: null, iqr: null, lo: null, hi: null, outliers: [] };
    const s = [...v].sort((a, b) => a - b);
    const mean = sum(v) / v.length;
    const sd = v.length > 1 ? Math.sqrt(sum(v.map((x) => (x - mean) ** 2)) / (v.length - 1)) : 0;
    const q1 = quantile(s, 0.25);
    const q3 = quantile(s, 0.75);
    const iqr = q3 - q1;
    const inside = s.filter((x) => x >= q1 - 1.5 * iqr && x <= q3 + 1.5 * iqr); // bıyıklar: sınırın içindeki en uç değerler
    return {
      lo: inside[0], hi: inside[inside.length - 1],
      n: v.length, missing, min: s[0], q1, median: quantile(s, 0.5), q3, max: s[s.length - 1], mean, sd, iqr,
      outliers: s.filter((x) => x < q1 - 1.5 * iqr || x > q3 + 1.5 * iqr),
    };
  }

  /** Aralık sayısı: Freedman–Diaconis, en az √n; çeyrekler arası aralık sıfırsa Sturges. */
  function histogram(values, { bins = 0 } = {}) {
    const v = (values || []).map(num).filter((x) => x != null);
    if (!v.length) return { edges: [], counts: [], width: 0, rule: 'yok' };
    const s = stats(v);
    const span = s.max - s.min;
    let k = Math.round(bins);
    let rule = 'elle';
    if (!k) {
      if (s.iqr > 0 && span > 0) {
        const w = (2 * s.iqr) / Math.cbrt(v.length);
        // Çok az kutu okunmaz: en az √n kutu (en çok 12) kullanılır
        const root = Math.min(12, Math.ceil(Math.sqrt(v.length)));
        k = Math.max(Math.ceil(span / w), root);
        rule = k > root ? 'Freedman–Diaconis' : '√n';
      } else {
        k = Math.max(1, Math.ceil(Math.log2(v.length) + 1));
        rule = 'Sturges';
      }
    }
    k = Math.max(1, Math.min(80, k));
    const width = span > 0 ? span / k : 1;
    const edges = Array.from({ length: k + 1 }, (_, i) => s.min + width * i);
    const counts = new Array(k).fill(0);
    for (const x of v) counts[Math.min(k - 1, Math.max(0, Math.floor((x - s.min) / width)))] += 1;
    return { edges, counts, width, rule, n: v.length };
  }

  function pairs(xs, ys) {
    const out = [];
    for (let i = 0; i < Math.min(xs.length, ys.length); i++) {
      const x = num(xs[i]);
      const y = num(ys[i]);
      if (x != null && y != null) out.push({ x, y, i });
    }
    return out;
  }

  function pearson(xs, ys) {
    const p = pairs(xs, ys);
    if (p.length < 3) return null;
    const mx = sum(p.map((q) => q.x)) / p.length;
    const my = sum(p.map((q) => q.y)) / p.length;
    const sxy = sum(p.map((q) => (q.x - mx) * (q.y - my)));
    const sxx = sum(p.map((q) => (q.x - mx) ** 2));
    const syy = sum(p.map((q) => (q.y - my) ** 2));
    return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
  }

  /** Sıra bağıntısı: bağlı değerlere ortalama sıra verilir. */
  function spearman(xs, ys) {
    const p = pairs(xs, ys);
    if (p.length < 3) return null;
    const rank = (key) => {
      const idx = p.map((q, i) => [q[key], i]).sort((a, b) => a[0] - b[0]);
      const r = new Array(p.length);
      let i = 0;
      while (i < idx.length) {
        let j = i;
        while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
        const avg = (i + j) / 2 + 1;
        for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
        i = j + 1;
      }
      return r;
    };
    return pearson(rank('x'), rank('y'));
  }

  function corrMatrix(cols) {
    const keys = cols.map((c) => c.label);
    const m = cols.map((a) => cols.map((b) => (a === b ? 1 : pearson(a.values, b.values))));
    return { keys, m };
  }

  /* ---------- Arayüz ---------- */

  const PAL = ['#1d4ed8', '#b45309', '#0f766e', '#be185d', '#6d28d9'];
  const fmt = (v, d = 3) => (v == null || !fin(v) ? '—' : (M3D.Fit ? M3D.Fit.num(v, d) : String(Number(v.toFixed(d)))));

  function maker(doc) {
    return (tag, attrs, ...kids) => {
      const e = doc.createElement(tag);
      for (const [k, v] of Object.entries(attrs || {})) {
        if (v == null || v === false) continue;
        if (k === 'text') e.textContent = v;
        else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else if (k === 'value' || k === 'checked' || k === 'selected' || k === 'disabled' || k === 'hidden') e[k] = v;
        else e.setAttribute(k, v === true ? '' : v);
      }
      for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid);
      return e;
    };
  }

  /**
   * Kutu grafiği: her sütun kendi ölçeğinde (küçük çoklu) ya da ortak eksende çizilir.
   * Sütunların birimleri farklı olduğu için öntanımlı olarak her sütun kendi ölçeğindedir.
   */
  function drawBox(cv, cols, opts = {}) {
    const g = cv.getContext && cv.getContext('2d');
    if (!g) return;
    const dpr = opts.dpr || 1;
    const shared = !!opts.shared;
    g.save();
    g.scale(dpr, dpr);
    const w = cv.width / dpr;
    const h = cv.height / dpr;
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    const pad = { l: shared ? 58 : 16, r: 12, t: 18, b: 42 };
    g.font = '11px "IBM Plex Sans", system-ui, sans-serif';
    const range = (c) => {
      const s = c.stat;
      const lo = Math.min(s.min, ...s.outliers);
      const hi = Math.max(s.max, ...s.outliers);
      const d = hi - lo || Math.abs(hi) || 1;
      return [lo - d * 0.08, hi + d * 0.08];
    };
    let gLo = Infinity;
    let gHi = -Infinity;
    for (const c of cols) { const [a, b] = range(c); gLo = Math.min(gLo, a); gHi = Math.max(gHi, b); }
    if (shared) {
      const span = gHi - gLo || 1;
      g.strokeStyle = '#d1d5db';
      g.beginPath();
      g.moveTo(pad.l - 10, pad.t);
      g.lineTo(pad.l - 10, h - pad.b);
      g.stroke();
      g.fillStyle = '#6b7280';
      g.textAlign = 'right';
      g.textBaseline = 'middle';
      for (let i = 0; i <= 4; i++) {
        const v = gLo + (span * i) / 4;
        g.fillText(fmt(v, 2), pad.l - 14, h - pad.b - ((v - gLo) / span) * (h - pad.t - pad.b));
      }
    }
    const slot = (w - pad.l - pad.r) / cols.length;
    cols.forEach((c, k) => {
      const s = c.stat;
      if (s.n < 1) return;
      const [lo, hi] = shared ? [gLo, gHi] : range(c);
      const span = hi - lo || 1;
      const y = (v) => h - pad.b - ((v - lo) / span) * (h - pad.t - pad.b);
      const cx = pad.l + slot * (k + 0.5);
      const bw = Math.min(46, slot * 0.42);
      const col = PAL[k % PAL.length];
      g.strokeStyle = col;
      g.fillStyle = `${col}22`;
      g.lineWidth = 1.6;
      const lowW = Math.min(s.lo, s.q1);
      const highW = Math.max(s.hi, s.q3);
      g.beginPath(); // bıyıklar
      g.moveTo(cx, y(lowW)); g.lineTo(cx, y(s.q1));
      g.moveTo(cx, y(s.q3)); g.lineTo(cx, y(highW));
      g.moveTo(cx - bw / 4, y(lowW)); g.lineTo(cx + bw / 4, y(lowW));
      g.moveTo(cx - bw / 4, y(highW)); g.lineTo(cx + bw / 4, y(highW));
      g.stroke();
      g.beginPath(); // kutu
      g.rect(cx - bw / 2, y(s.q3), bw, Math.max(1, y(s.q1) - y(s.q3)));
      g.fill();
      g.stroke();
      g.beginPath(); // ortanca
      g.moveTo(cx - bw / 2, y(s.median));
      g.lineTo(cx + bw / 2, y(s.median));
      g.lineWidth = 2.4;
      g.stroke();
      g.fillStyle = col;
      for (const o of s.outliers) { g.beginPath(); g.arc(cx, y(o), 2.5, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#374151';
      g.textAlign = 'center';
      g.textBaseline = 'top';
      g.fillText(c.label.slice(0, 16), cx, h - pad.b + 20);
      if (!shared) { // her sütunun kendi ölçeği: en küçük, ortanca ve en büyük yazılır
        g.fillStyle = '#6b7280';
        g.textBaseline = 'bottom';
        g.fillText(fmt(s.max, 2), cx, y(Math.max(s.max, ...s.outliers)) - 3);
        g.textBaseline = 'top';
        g.fillText(fmt(s.min, 2), cx, y(Math.min(s.min, ...s.outliers)) + 4);
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.fillText(fmt(s.median, 2), cx + bw / 2 + 4, y(s.median));
      }
    });
    g.restore();
  }

  function drawCorr(cv, keys, m, opts = {}) {
    const g = cv.getContext && cv.getContext('2d');
    if (!g) return;
    const dpr = opts.dpr || 1;
    g.save();
    g.scale(dpr, dpr);
    const w = cv.width / dpr;
    const h = cv.height / dpr;
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    const pad = { l: 104, t: 16, r: 74, b: 96 };
    const n = keys.length;
    const cell = opts.cell || Math.max(10, Math.min((w - pad.l - pad.r) / n, (h - pad.t - pad.b) / n));
    const tone = (r) => {
      const v = Math.max(-1, Math.min(1, r));
      return v >= 0
        ? `rgb(${Math.round(255 - 150 * v)}, ${Math.round(255 - 130 * v)}, 255)`
        : `rgb(255, ${Math.round(255 + 150 * v)}, ${Math.round(255 + 150 * v)})`;
    };
    g.font = '10.5px "IBM Plex Sans", system-ui, sans-serif';
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const r = m[i][j];
        // Iraksak renk: eksi kırmızı, artı mavi, orta gri
        const t = r == null ? 0 : Math.max(-1, Math.min(1, r));
        g.fillStyle = r == null ? '#f3f4f6' : tone(t);
        g.fillRect(pad.l + j * cell, pad.t + i * cell, cell - 1, cell - 1);
        if (cell >= 28 && r != null) {
          g.fillStyle = Math.abs(t) > 0.6 ? '#111827' : '#4b5563';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(fmt(r, 2), pad.l + j * cell + cell / 2, pad.t + i * cell + cell / 2);
        }
      }
      g.fillStyle = '#374151';
      g.textAlign = 'right';
      g.textBaseline = 'middle';
      g.fillText(keys[i].slice(0, 16), pad.l - 6, pad.t + i * cell + cell / 2);
      g.save();
      g.translate(pad.l + i * cell + cell / 2, pad.t + n * cell + 6);
      g.rotate(-Math.PI / 4);
      g.textAlign = 'right';
      g.textBaseline = 'middle';
      g.fillText(keys[i].slice(0, 16), 0, 0);
      g.restore();
    }
    // Renk ölçeği: −1 ters yönde, +1 birlikte artan
    const lx = pad.l + n * cell + 18;
    const ly = pad.t;
    const lh = Math.max(80, Math.min(n * cell, 200));
    for (let i = 0; i < lh; i++) {
      g.fillStyle = tone(1 - (2 * i) / lh);
      g.fillRect(lx, ly + i, 14, 1);
    }
    g.strokeStyle = '#d1d5db';
    g.lineWidth = 1;
    g.strokeRect(lx + 0.5, ly + 0.5, 14, lh);
    g.fillStyle = '#6b7280';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText('+1', lx + 18, ly + 4);
    g.fillText('0', lx + 18, ly + lh / 2);
    g.fillText('−1', lx + 18, ly + lh - 4);
    g.restore();
  }

  /**
   * env: { doc, matrix() → {head, body}, openRow(i), save(data, ad, 'text'|'dataurl'), toSheet({title, head, rows}), toast }
   */
  function open(env) {
    const doc = env.doc || (typeof document !== 'undefined' ? document : null);
    if (!doc) return null;
    const h = maker(doc);
    const { head, body } = env.matrix();
    const cols = head.map((label, c) => ({ label, index: c, values: body.map((r) => r[c]) }))
      .map((c) => ({ ...c, stat: stats(c.values) }))
      .filter((c) => c.stat.n >= 2 && c.values.every((v) => v == null || v === '' || num(v) != null));
    const dlg = h('dialog', { class: 'calc-input-dlg table-chart-dlg', 'aria-label': 'Tablo grafikleri' });
    const close = () => dlg.close();
    const canOpen = (i) => !!env.openRow && (!env.canOpen || env.canOpen(i));
    dlg.addEventListener('close', () => dlg.remove());
    const bodyEl = h('div', { class: 'calc-dlg-body' });
    dlg.append(h('div', { class: 'calc-dlg-head' }, h('h3', { text: 'Tablo grafikleri' }),
      h('button', { type: 'button', class: 'btn ghost small', text: 'Kapat', onclick: close })), bodyEl);
    if (!cols.length) {
      bodyEl.append(h('p', { class: 'calc-msg warn', text: 'Grafik için sayısal sütun yok; önce özellikleri hesaplayın ya da sayısal sütunu olan bir tablo açın.' }));
      doc.body.append(dlg);
      dlg.showModal();
      return dlg;
    }
    const st = { kind: 'scatter', x: 0, y: Math.min(1, cols.length - 1), bins: 0, shared: false };
    const kindSel = h('select', { class: 'table-select', id: 'tc-kind', 'aria-label': 'Grafik türü', onchange: () => { st.kind = kindSel.value; paint(); } },
      [['scatter', 'Dağılım ve regresyon'], ['hist', 'Histogram'], ['box', 'Kutu grafiği'], ['corr', 'Korelasyon haritası']].map(([v, t]) => h('option', { value: v, text: t })));
    const colSel = (id, label, cur, on) => h('select', { class: 'table-select', id, 'data-noi18n': '', 'aria-label': label, onchange: (e) => { on(Number(e.target.value)); paint(); } },
      cols.map((c, i) => h('option', { value: String(i), text: c.label, selected: i === cur })));
    const xSel = colSel('tc-x', 'Yatay eksen', st.x, (v) => { st.x = v; });
    const ySel = colSel('tc-y', 'Dikey eksen', st.y, (v) => { st.y = v; });
    const scaleSel = h('select', { class: 'table-select', id: 'tc-scale', 'aria-label': 'Kutu grafiğinin ölçeği', onchange: () => { st.shared = scaleSel.value === 'shared'; paint(); } },
      [['own', 'Her sütun kendi ölçeğinde'], ['shared', 'Ortak eksen']].map(([v, tx]) => h('option', { value: v, text: tx })));
    const binsIn = h('input', { type: 'number', min: '0', max: '80', step: '1', class: 'calc-num', id: 'tc-bins', value: '0', 'aria-label': 'Aralık sayısı (0: kendiliğinden)', onchange: () => { st.bins = Math.max(0, Number(binsIn.value) || 0); paint(); } });
    const holder = h('div', { class: 'tc-plot' });
    const info = h('div', { class: 'tc-info', role: 'status' });
    const tbl = h('div', { class: 'tc-stats' });
    let plot = null;
    let canvas = null;

    function statsTable() {
      tbl.textContent = '';
      const keys = [['n', 'n'], ['missing', 'boş'], ['mean', 'ortalama'], ['sd', 'sapma'], ['min', 'en küçük'], ['q1', 'Ç1'], ['median', 'ortanca'], ['q3', 'Ç3'], ['max', 'en büyük'], ['outliers', 'aykırı']];
      const dec = (v) => (v == null || !fin(v) ? 3 : Math.abs(v) >= 100 ? 1 : Math.abs(v) >= 10 ? 2 : 3);
      tbl.append(h('table', { class: 'calc-table tc-stat-tbl' },
        h('thead', {}, h('tr', {}, h('th', { text: 'Sütun' }), keys.map(([, lbl]) => h('th', { class: 'num', text: lbl })))),
        h('tbody', {}, cols.map((c) => h('tr', {}, h('th', { class: 'tc-col', text: c.label, 'data-noi18n': '' }),
          keys.map(([k]) => h('td', { class: 'num', text: k === 'outliers' ? String(c.stat.outliers.length) : k === 'n' || k === 'missing' ? String(c.stat[k]) : fmt(c.stat[k], dec(c.stat[k])) })))))));
    }

    function clearPlot() {
      if (plot) { plot.destroy(); plot = null; }
      holder.classList.remove('fixed');
      holder.textContent = '';
      canvas = null;
    }

    function paint() {
      clearPlot();
      info.textContent = '';
      xSel.parentElement.hidden = st.kind === 'box' || st.kind === 'corr';
      ySel.parentElement.hidden = st.kind !== 'scatter';
      binsIn.parentElement.hidden = st.kind !== 'hist';
      scaleSel.parentElement.hidden = st.kind !== 'box';
      const dpr = Math.min(3, (doc.defaultView || {}).devicePixelRatio || 1);
      if (st.kind === 'scatter') {
        const a = cols[st.x];
        const b = cols[st.y];
        const p = pairs(a.values, b.values);
        const fit = M3D.Fit && p.length > 2 ? M3D.Fit.linear(p.map((q) => q.x), p.map((q) => q.y)) : null;
        const series = [{ name: `${b.label} – ${a.label}`, x: p.map((q) => q.x), y: p.map((q) => q.y), line: false, markers: true }];
        if (fit) {
          const lo = Math.min(...p.map((q) => q.x));
          const hi = Math.max(...p.map((q) => q.x));
          series.push({ name: 'Regresyon', x: [lo, hi], y: [fit.f(lo), fit.f(hi)], color: '#be185d', markers: false, pickable: false });
        }
        holder.classList.add('fixed');
        plot = M3D.Plot.create(holder, {
          xLabel: a.label, yLabel: b.label, ariaLabel: `${b.label} – ${a.label} dağılımı`, key: 'tablo-dagilim', series,
          onPick: (s, i) => { if (s === 0 && canOpen(p[i].i)) { const row = p[i].i; close(); env.openRow(row); } },
        });
        const r = pearson(a.values, b.values);
        const rs = spearman(a.values, b.values);
        info.append(h('p', { class: 'calc-note' }, h('span', { text: `n = ${p.length} · Pearson r = ${fmt(r, 3)} · Spearman ρ = ${fmt(rs, 3)}${fit ? ` · ${fit.text} · R² = ${fmt(fit.r2, 3)}` : ''}` })),
          p.some((q) => canOpen(q.i)) ? h('p', { class: 'calc-note muted', text: 'Noktaya tıklayınca o satırın molekülü açılır.' }) : '');
      } else if (st.kind === 'hist') {
        const a = cols[st.x];
        const hh = histogram(a.values, { bins: st.bins });
        const mid = hh.counts.map((_, i) => (hh.edges[i] + hh.edges[i + 1]) / 2);
        holder.classList.add('fixed');
        plot = M3D.Plot.create(holder, {
          xLabel: a.label, yLabel: 'satır sayısı', ariaLabel: `${a.label} dağılımının histogramı`, key: 'tablo-histogram',
          xMin: hh.edges[0], xMax: hh.edges[hh.edges.length - 1], yMin: 0,
          series: [{ name: a.label, x: mid, y: hh.counts, sticks: true, barWidth: hh.width }],
        });
        info.append(h('p', { class: 'calc-note', text: `${hh.n} satır · ${hh.counts.length} aralık (${hh.rule}) · aralık genişliği ${fmt(hh.width, 3)}` }));
      } else {
        const cell = st.kind === 'corr' ? Math.max(26, Math.min(52, Math.floor(420 / cols.length))) : 0;
        const w = st.kind === 'box' ? Math.max(700, 60 + cols.length * 84) : 104 + cols.length * cell + 74; // çok sütunda yana kaydırılır
        const hgt = st.kind === 'box' ? 320 : 16 + cols.length * cell + 96;
        canvas = h('canvas', { class: 'tc-canvas', width: String(Math.round(w * dpr)), height: String(Math.round(hgt * dpr)), style: `width:${w}px;height:${hgt}px`, role: 'img', 'aria-label': st.kind === 'box' ? 'Sütunların kutu grafiği' : 'Sütunlar arası korelasyon haritası' });
        holder.append(canvas);
        if (st.kind === 'box') {
          drawBox(canvas, cols, { dpr, shared: st.shared });
          info.append(h('p', { class: 'calc-note muted', text: `Kutu çeyrekler arası aralıktır; bıyıklar 1,5 × ÇAA içindeki en uç değerlere, noktalar aykırı değerlere gider.${st.shared ? '' : ' Her sütun kendi ölçeğinde çizilir, bu yüzden kutuların boyları karşılaştırılamaz.'}` }));
        } else {
          const { keys, m } = corrMatrix(cols);
          drawCorr(canvas, keys, m, { dpr, cell });
          info.append(h('p', { class: 'calc-note muted', text: 'Mavi birlikte artan, kırmızı ters yönde değişen sütunlardır; yalnız iki sütunun da dolu olduğu satırlar sayılır.' }));
        }
      }
    }

    const saveImage = async () => {
      if (!env.save) return;
      if (plot) { await env.save(plot.toPNG(2), 'tablo-grafigi.png', 'dataurl'); return; }
      if (canvas) await env.save(canvas.toDataURL('image/png'), 'tablo-grafigi.png', 'dataurl');
    };
    const toSheet = () => {
      if (!env.toSheet) return;
      const keys = [['n', 'n'], ['missing', 'boş'], ['mean', 'ortalama'], ['sd', 'sapma'], ['min', 'en küçük'], ['q1', 'Ç1'], ['median', 'ortanca'], ['q3', 'Ç3'], ['max', 'en büyük']];
      env.toSheet({ title: 'Sütun istatistikleri', head: ['Sütun', ...keys.map((k) => k[1])], rows: cols.map((c) => [c.label, ...keys.map(([k]) => (fin(c.stat[k]) ? Number(c.stat[k].toPrecision(8)) : ''))]) });
    };

    bodyEl.append(
      h('div', { class: 'tc-row' },
        h('label', { class: 'tc-f' }, h('span', { text: 'Grafik' }), kindSel),
        h('label', { class: 'tc-f' }, h('span', { text: 'Yatay' }), xSel),
        h('label', { class: 'tc-f' }, h('span', { text: 'Dikey' }), ySel),
        h('label', { class: 'tc-f' }, h('span', { text: 'Aralık sayısı (0: kendiliğinden)' }), binsIn),
        h('label', { class: 'tc-f' }, h('span', { text: 'Ölçek' }), scaleSel)),
      holder, info,
      h('details', { class: 'tc-stats-box', open: true }, h('summary', { text: 'Sütun istatistikleri' }), tbl),
      h('div', { class: 'calc-actions wrap' },
        env.save ? h('button', { type: 'button', class: 'btn ghost small', id: 'tc-png', text: 'Grafiği kaydet (PNG)', onclick: saveImage }) : null,
        env.toSheet ? h('button', { type: 'button', class: 'btn ghost small', id: 'tc-sheet', text: 'İstatistikleri tabloya kaydet', onclick: toSheet }) : null),
    );
    statsTable();
    doc.body.append(dlg);
    dlg.showModal();
    paint();
    return dlg;
  }

  const api = { num, quantile, stats, histogram, pairs, pearson, spearman, corrMatrix, open, drawBox, drawCorr };
  M3D.TableCharts = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
