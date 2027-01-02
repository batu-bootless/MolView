/*
 * Grafik menüsü ve özellikler penceresi (js/plot.js'teki bütün grafikler için).
 *
 *   M3D.PlotProps.menu(plot, {x, y})   sağ tık menüsü: yakınlaştırma, eğriler, çözümleme, özellikler, veri ve görüntü kaydı
 *   M3D.PlotProps.open(plot)           görünüm özellikleri penceresi
 *   M3D.PlotProps.exportData(plot)     seçilen aralık ve adımla CSV
 *   M3D.PlotProps.exportImage(plot)    seçilen biçim, genişlik ve çözünürlükte görüntü (PNG, TIFF, JPEG, EPS, SVG)
 *   Menüdeki "Yayın şekli…" js/fig-panel.js'i açar: basılı ölçüye göre biçem, şekil denetimi ve çok panelli kayıt.
 *
 * Öğeler grafiğin o an bulunduğu belgede kurulur: hesap ekranı ayrı pencereye taşınabilir.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const PL = () => M3D.Plot;

  const docOf = (plot) => plot.el.ownerDocument;
  const layer = (plot) => plot.el.closest('dialog') || docOf(plot).body;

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

  const slug = (t) => (String(t || 'grafik').toLocaleLowerCase('tr').replace(/[ıİ]/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'grafik');
  const fileName = (plot, ext) => { const o = plot.options(); return `${slug(o.title || o.ariaLabel || o.yLabel)}.${ext}`; };

  function save(plot, data, name, kind) {
    const host = PL().host;
    if (host.save) return host.save(data, name, kind);
    const doc = docOf(plot);
    const a = doc.createElement('a');
    a.href = kind === 'dataurl' ? data : kind === 'bytes' ? root.URL.createObjectURL(new root.Blob([data])) : `data:text/plain;charset=utf-8,${encodeURIComponent(data)}`;
    a.download = name;
    a.click();
    return null;
  }

  let openMenu = null;
  function closeMenu() { if (openMenu) { openMenu.close(); openMenu = null; } }

  function menu(plot, at) {
    closeMenu();
    const doc = docOf(plot);
    const h = maker(doc);
    const o = plot.options();
    const box = h('div', { class: 'plot-menu', role: 'menu', 'aria-label': 'Grafik menüsü' });
    const item = (label, fn, { disabled = false, role = 'menuitem', checked = null, key = null } = {}) => box.append(h('button', {
      type: 'button', role, disabled, 'data-plot': key, 'aria-checked': checked == null ? null : String(checked), onclick: () => { closeMenu(); fn(); },
    }, checked == null ? null : h('span', { class: 'plot-menu-tick', 'aria-hidden': 'true', text: checked ? '✓' : '' }), h('span', { text: label })));
    const sep = () => box.append(h('div', { class: 'plot-menu-sep', role: 'separator' }));
    if (o.zoom !== false) {
      item('Son yakınlaştırmayı geri al', () => plot.undoZoom(), { disabled: !plot.canUndo(), key: 'undo' });
      item('Bütün grafiği göster', () => plot.resetZoom(), { disabled: !plot.zoom(), key: 'full' });
      sep();
    }
    const named = (o.series || []).map((s, k) => ({ s, k })).filter((q) => q.s.name);
    if (named.length > 1 && named.length <= 12) {
      for (const { s, k } of named) item(s.name, () => plot.toggleSeries(k), { role: 'menuitemcheckbox', checked: !s.hidden, key: 'series' });
      sep();
    }
    if (M3D.PlotTools && M3D.Fit) {
      item('Çözümle…', () => M3D.PlotTools.open(plot), { key: 'tools' });
      item('Çözümlemeyi temizle', () => M3D.PlotTools.clear(plot), { disabled: !M3D.PlotTools.has(plot), key: 'tools-clear' });
      sep();
    }
    item('Grafik özellikleri…', () => open(plot), { key: 'props' });
    item('Görünümü sıfırla', () => plot.setFormat(null), { disabled: !Object.keys(plot.format()).length, key: 'reset' });
    sep();
    item('Verileri kaydet…', () => exportData(plot), { key: 'data' });
    if (PL().host.copy) item('Verileri kopyala', () => PL().host.copy(plot.toCSV({ visible: true }).replace(/,/g, '\t')), { key: 'copy' });
    item('Görüntüyü kaydet (PNG)', () => save(plot, plot.toPNG(3, ...size(plot)), fileName(plot, 'png'), 'dataurl'), { key: 'png' });
    item('Çizimi kaydet (SVG)', () => save(plot, plot.toSVG(...size(plot)), fileName(plot, 'svg'), 'text'), { key: 'svg' });
    if (M3D.ImageIO) item('Başka biçim ya da boyutta kaydet…', () => exportImage(plot), { key: 'image' });
    if (M3D.FigPanel && M3D.FigStyle && M3D.ImageIO) item('Yayın şekli…', () => M3D.FigPanel.open(plot), { key: 'figure' });
    layer(plot).append(box);
    const win = doc.defaultView || root;
    const r = box.getBoundingClientRect();
    box.style.left = `${Math.max(4, Math.min(at.x, win.innerWidth - r.width - 4))}px`;
    box.style.top = `${Math.max(4, Math.min(at.y, win.innerHeight - r.height - 4))}px`;
    const outside = (e) => { if (!box.contains(e.target)) closeMenu(); };
    const keys = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); plot.canvas.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const all = [...box.querySelectorAll('button:not(:disabled)')];
      const i = all.indexOf(doc.activeElement);
      all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus();
    };
    doc.addEventListener('mousedown', outside, true);
    box.addEventListener('keydown', keys);
    openMenu = { close() { doc.removeEventListener('mousedown', outside, true); box.remove(); } };
    const first = box.querySelector('button:not(:disabled)');
    if (first) first.focus();
    return box;
  }

  /** Dosyaya yazılan görüntü ekrandaki en-boy oranını korur. */
  function size(plot) {
    const w = plot.el.clientWidth || 640; const hh = plot.el.clientHeight || 360;
    const W = Math.max(640, w);
    return [Math.round(W), Math.round((W * hh) / w)];
  }

  function dialog(plot, title, cls) {
    const doc = docOf(plot);
    const h = maker(doc);
    const dlg = h('dialog', { class: `calc-input-dlg plot-dlg ${cls}`, 'aria-label': title });
    const close = () => { dlg.close(); };
    dlg.addEventListener('close', () => dlg.remove());
    const body = h('div', { class: 'calc-dlg-body' });
    dlg.append(h('div', { class: 'calc-dlg-head' }, h('h3', { text: title }), h('button', { type: 'button', class: 'btn ghost small', text: 'Kapat', onclick: close })), body);
    return { doc, h, dlg, body, close, show() { layer(plot).append(dlg); dlg.showModal(); } };
  }

  const parse = (t) => { const s = String(t || '').trim().replace(',', '.'); if (!s) return null; const v = Number(s); return Number.isFinite(v) ? v : null; };
  const short = (v) => (Number.isFinite(v) ? String(Number(v.toPrecision(6))) : '');

  function open(plot) {
    const { h, body, close, show, dlg } = dialog(plot, 'Grafik özellikleri', 'plot-props');
    const f0 = plot.format();
    const start = JSON.stringify(f0);
    let f = JSON.parse(start);
    const raw = plot.raw();
    const D = PL().getDefaults();
    const apply = () => plot.setFormat(Object.keys(f).length ? f : null);
    const set = (k, v) => { if (v == null || v === '') delete f[k]; else f[k] = v; apply(); };
    const row = (label, ...ctl) => h('div', { class: 'plot-prop-row' }, h('span', { class: 'plot-prop-name', text: label }), h('div', { class: 'plot-prop-ctl' }, ctl));
    const text = (k, ph, label) => h('input', { type: 'text', value: f[k] || '', placeholder: ph || '', 'aria-label': label, 'data-prop': k, oninput: (e) => set(k, e.target.value.trim()) });
    const numIn = (k, ph, label) => h('input', { type: 'text', inputmode: 'decimal', class: 'plot-num', value: f[k] == null ? '' : String(f[k]), placeholder: ph, 'aria-label': label, 'data-prop': k,
      onchange: (e) => { const v = parse(e.target.value); if (v == null) e.target.value = ''; set(k, v); } });
    const sel = (k, list, cur, label) => h('select', { 'aria-label': label, 'data-prop': k, onchange: (e) => set(k, e.target.value) }, list.map(([v, t]) => h('option', { value: v, text: t, selected: String(cur) === String(v) })));
    const chk = (k, t, on) => h('label', { class: 'calc-check' }, h('input', { type: 'checkbox', checked: on, 'data-prop': k, onchange: (e) => set(k, e.target.checked) }), h('span', { text: t }));
    const ax = plot.axes() || { x: [NaN, NaN], y: [NaN, NaN] };
    const legendOn = () => (f.legend ?? D.legend ?? true) !== false;

    body.append(
      h('h4', { text: 'Yazılar' }),
      row('Başlık', text('title', raw.title || 'yok', 'Başlık')),
      row('Yatay eksen', text('xLabel', raw.xLabel, 'Yatay eksenin adı')),
      row('Dikey eksen', text('yLabel', raw.yLabel, 'Dikey eksenin adı')),
      row('Yazı boyu', h('input', { type: 'number', min: '7', max: '28', step: '1', class: 'plot-num', value: String(f.fontSize || D.fontSize || 11), 'aria-label': 'Yazı boyu', 'data-prop': 'fontSize', onchange: (e) => set('fontSize', parse(e.target.value)) }),
        chk('legend', 'Gösterge', legendOn())),
      h('h4', { text: 'Eksenler' }),
      row('Yatay aralık', numIn('xMin', short(ax.x[0]), 'Yatay eksenin en küçük değeri'), h('span', { text: '–' }), numIn('xMax', short(ax.x[1]), 'Yatay eksenin en büyük değeri'), chk('invertX', 'Ters', f.invertX ?? !!raw.invertX)),
      row('Dikey aralık', numIn('yMin', short(ax.y[0]), 'Dikey eksenin en küçük değeri'), h('span', { text: '–' }), numIn('yMax', short(ax.y[1]), 'Dikey eksenin en büyük değeri'), chk('invertY', 'Ters', !!f.invertY)),
      row('Yatay sayılar', numIn('xDec', 'ondalık', 'Yatay eksende ondalık basamak'), chk('xExp', 'Üstel', !!f.xExp)),
      row('Dikey sayılar', numIn('yDec', 'ondalık', 'Dikey eksende ondalık basamak'), chk('yExp', 'Üstel', !!f.yExp)),
      row('Izgara', sel('grid', [['y', 'Yatay çizgiler'], ['xy', 'Yatay ve dikey'], ['none', 'Yok']], f.grid || D.grid || 'y', 'Izgara'),
        h('label', { class: 'plot-prop-color' }, h('span', { text: 'Zemin' }), h('input', { type: 'color', value: f.bg || D.bg || '#ffffff', 'aria-label': 'Zemin rengi', 'data-prop': 'bg', oninput: (e) => set('bg', e.target.value) }))),
    );

    const list = plot.options().series || [];
    if (list.length && list.length <= 24) {
      const rowsBox = h('div', { class: 'plot-prop-series', role: 'group', 'aria-label': 'Eğriler' });
      list.forEach((s, k) => {
        const key = PL().seriesKey((raw.series || [])[k] || s, k);
        const own = () => ((f.series || {})[key] || {});
        const setS = (p, v) => {
          const all = { ...(f.series || {}) };
          const me = { ...(all[key] || {}) };
          if (v == null || v === '') delete me[p]; else me[p] = v;
          if (Object.keys(me).length) all[key] = me; else delete all[key];
          if (Object.keys(all).length) f.series = all; else delete f.series;
          apply();
        };
        const nm = s.name || 'Eğri';
        const line = !s.sticks && s.line !== false;
        rowsBox.append(h('div', { class: 'plot-prop-serie', 'data-serie': nm },
          h('label', { class: 'calc-check' }, h('input', { type: 'checkbox', checked: !s.hidden, 'aria-label': 'Göster', 'data-sprop': 'hidden', onchange: (e) => setS('hidden', e.target.checked ? null : true) }), h('span', { text: nm })),
          h('input', { type: 'color', value: hex(plot, own().color || s.color, k), 'aria-label': 'Renk', title: 'Renk', 'data-sprop': 'color', oninput: (e) => setS('color', e.target.value) }),
          h('input', { type: 'number', min: '0.5', max: '8', step: '0.5', class: 'plot-num', value: String(own().width || s.width || (s.sticks ? 1.5 : 2)), 'aria-label': 'Çizgi kalınlığı', title: 'Çizgi kalınlığı', 'data-sprop': 'width', onchange: (e) => setS('width', parse(e.target.value)) }),
          h('select', { 'aria-label': 'Çizgi türü', title: 'Çizgi türü', disabled: !line, 'data-sprop': 'dash', onchange: (e) => setS('dash', e.target.value) },
            [['', 'Kendi biçimi'], ['solid', 'Düz'], ['dash', 'Kesikli'], ['dot', 'Noktalı'], ['dashdot', 'Kesik nokta']].map(([v, t]) => h('option', { value: v, text: t, selected: (own().dash || '') === v }))),
          h('label', { class: 'calc-check' }, h('input', { type: 'checkbox', checked: s.line === false || plot.markersShown(k), disabled: !!s.sticks || s.line === false, 'data-sprop': 'markers', onchange: (e) => setS('markers', e.target.checked) }), h('span', { text: 'Noktalar' }))));
      });
      body.append(h('h4', { text: 'Eğriler' }), rowsBox);
    }

    body.append(h('p', { class: 'calc-note muted', text: 'Izgara, zemin, yazı boyu ve gösterge bütün grafikler için varsayılan yapılabilir. Eksen aralığı, adlar ve eğri biçimleri yalnız bu grafikte geçerlidir.' }),
      h('div', { class: 'plot-prop-foot' },
        h('button', { type: 'button', class: 'btn ghost small', text: 'Varsayılan yap', 'data-prop-act': 'default', onclick: (e) => {
          const eff = { ...D, ...f };
          PL().setDefaults({ grid: eff.grid, bg: eff.bg === '#ffffff' ? null : eff.bg, fontSize: eff.fontSize, legend: eff.legend === false ? false : null });
          e.target.textContent = 'Varsayılan yapıldı';
          apply();
        } }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'Fabrika ayarları', 'data-prop-act': 'factory', onclick: () => { f = {}; PL().setDefaults(null); plot.setFormat(null); close(); open(plot); } }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'Vazgeç', 'data-prop-act': 'cancel', onclick: () => { const b = JSON.parse(start); plot.setFormat(Object.keys(b).length ? b : null); close(); } }),
        h('button', { type: 'button', class: 'btn primary small', text: 'Tamam', 'data-prop-act': 'ok', onclick: close })));
    show();
    return dlg;
  }

  /** Renk seçici yalnız #rrggbb alır: css değişkeni ve rgb() çözülür. */
  function hex(plot, color, k) {
    const doc = docOf(plot);
    let c = color;
    if (!c) {
      const p = PL().PALETTE[k % PL().PALETTE.length];
      c = p.startsWith('--') ? (doc.defaultView || root).getComputedStyle(plot.el).getPropertyValue(p).trim() : p;
    }
    if (/^#[0-9a-f]{6}$/i.test(c || '')) return c;
    const g = doc.createElement('canvas').getContext('2d');
    if (!g) return '#2563eb';
    g.fillStyle = '#2563eb';
    g.fillStyle = c || '#2563eb';
    return /^#[0-9a-f]{6}$/i.test(g.fillStyle) ? g.fillStyle : '#2563eb';
  }

  function exportData(plot) {
    const { h, body, close, show, dlg } = dialog(plot, 'Grafik verilerini kaydet', 'plot-data');
    const o = plot.options();
    const ax = plot.axes() || { x: [0, 1] };
    const curves = (o.series || []).some((s) => !s.sticks && s.line !== false);
    const inp = (label, val, key) => h('input', { type: 'text', inputmode: 'decimal', class: 'plot-num', value: val, 'aria-label': label, 'data-exp': key });
    const lo = inp('Başlangıç', short(ax.x[0]), 'lo');
    const hi = inp('Bitiş', short(ax.x[1]), 'hi');
    const step = inp('Adım', '', 'step');
    step.placeholder = 'veri noktaları';
    const vis = h('input', { type: 'checkbox', checked: true, 'data-exp': 'visible' });
    const row = (label, ...ctl) => h('div', { class: 'plot-prop-row' }, h('span', { class: 'plot-prop-name', text: label }), h('div', { class: 'plot-prop-ctl' }, ctl));
    const note = h('p', { class: 'calc-note muted', 'aria-live': 'polite', text: curves ? 'Adım verilirse eğriler eşit aralıklı noktalarda okunur; boş bırakılırsa hesaplanan noktalar yazılır.' : '' });
    const text = () => {
      const a = parse(lo.value); const b = parse(hi.value); const s = parse(step.value);
      if (a != null && b != null && b <= a) { note.textContent = 'Bitiş değeri başlangıçtan büyük olmalı.'; return null; }
      if (s != null && s <= 0) { note.textContent = 'Adım sıfırdan büyük olmalı.'; return null; }
      if (s != null && a != null && b != null && (b - a) / s > 200000) { note.textContent = 'Bu adımla 200 000\'den çok satır oluşur; adımı büyütün.'; return null; }
      return plot.toCSV({ lo: a, hi: b, step: s, visible: vis.checked });
    };
    body.append(row('Aralık', lo, h('span', { text: '–' }), hi, h('span', { class: 'muted', text: o.xLabel || '' })), curves ? row('Adım', step) : null,
      h('label', { class: 'calc-check' }, vis, h('span', { text: 'Yalnız görünen eğriler' })), note,
      h('div', { class: 'plot-prop-foot' }, h('button', { type: 'button', class: 'btn primary small', text: 'CSV kaydet', 'data-exp-act': 'save', onclick: async () => {
        const t = text();
        if (t == null) return;
        await save(plot, t, fileName(plot, 'csv'), 'text');
        close();
      } })));
    show();
    return dlg;
  }

  const IMAGE = { format: 'tiff', width: '8,5', height: '', unit: 'cm', dpi: '600', gray: false }; // son seçilenler (oturum boyunca)
  const VECTOR = ['eps', 'svg'];
  /**
   * Çıktı boyutu ve yerleşim. q: { format, width, height (boş: ekrandaki oran), unit: 'cm'|'in'|'px', dpi } — sayılar metin.
   * Yerleşim fiziksel boyuttan kurulur (1 piksel = 1/96 inç): yazılar ve çizgiler basılınca okunur kalır; çok dar ve çok
   * geniş görüntülerde grafik bütünüyle ölçeklenir.
   * → { vector, layout: [en, boy], width, height (piksel; vektörde nokta), dpi, cm: [en, boy], limited } | null
   */
  function imageSize(q, [w0, h0]) {
    const vector = VECTOR.includes(q.format);
    const width = parse(q.width);
    const tall = String(q.height || '').trim() ? parse(q.height) : 0;
    const dpi = vector ? 96 : parse(q.dpi);
    if (!(width > 0) || tall == null || tall < 0 || !(dpi >= 36 && dpi <= 2400)) return null;
    const per = q.unit === 'cm' ? 1 / 2.54 : q.unit === 'in' ? 1 : 1 / dpi;
    const W = width * per;
    const H = tall ? tall * per : W * Math.max(0.6, Math.min(1, h0 / w0));
    if (W < 0.5 || W > 200 || H / W < 0.15 || H / W > 5) return null;
    const lw = Math.max(260, Math.min(960, W * 96));
    const base = { vector, layout: [Math.round(lw), Math.round((lw * H) / W)], cm: [W * 2.54, H * 2.54] };
    if (vector) return { ...base, width: W * 72, height: H * 72, limited: false };
    const s = M3D.ImageIO.sizeOf({ width: W * dpi, unit: 'px', dpi, aspect: W / H });
    return s && { ...base, ...s, dpi: Math.round(dpi) };
  }
  /** Seçilen biçimde dosya içeriği: { data, kind: 'text'|'bytes', ext }. */
  async function imageFile(plot, q, S) {
    const [w, hh] = S.layout;
    if (q.format === 'eps') return { data: plot.toEPS(w, hh, { width: S.width, gray: q.gray }), kind: 'text', ext: 'eps' };
    if (q.format === 'svg') return { data: plot.toSVG(w, hh).replace(/^<svg ([^>]*?)width="[^"]*" height="[^"]*"/, (_, a) => `<svg ${a}width="${S.width.toFixed(2)}pt" height="${S.height.toFixed(2)}pt"`), kind: 'text', ext: 'svg' };
    const r = await M3D.ImageIO.encode(plot.toCanvas(S.width / w, w, hh), { format: q.format, dpi: S.dpi, gray: q.gray, width: S.width, height: S.height });
    return { data: r.bytes, kind: 'bytes', ext: r.ext };
  }

  function exportImage(plot) {
    const { h, body, close, show, dlg } = dialog(plot, 'Grafiği görüntü olarak kaydet', 'plot-data');
    const q = { ...IMAGE };
    const lay = size(plot);
    const row = (label, ...ctl) => h('div', { class: 'plot-prop-row' }, h('span', { class: 'plot-prop-name', text: label }), h('div', { class: 'plot-prop-ctl' }, ctl));
    const sel = (key, label, list) => h('select', { 'aria-label': label, 'data-img': key, onchange: (e) => { q[key] = e.target.value; paint(); } }, list.map(([v, t]) => h('option', { value: v, text: t, selected: q[key] === v })));
    const inp = (key, label, mode) => h('input', { type: 'text', inputmode: mode, class: 'plot-num', value: q[key], 'aria-label': label, 'data-img': key, oninput: (e) => { q[key] = e.target.value; paint(); } });
    const dpi = inp('dpi', 'Çözünürlük (nokta/inç)', 'numeric');
    const gray = h('input', { type: 'checkbox', checked: q.gray, 'data-img': 'gray', onchange: (e) => { q.gray = e.target.checked; } });
    const note = h('p', { class: 'calc-note muted', 'aria-live': 'polite', 'data-img': 'size' });
    const ok = h('button', { type: 'button', class: 'btn primary small', text: 'Kaydet', 'data-img-act': 'save', onclick: async () => {
      const S = imageSize(q, lay);
      if (!S) return;
      Object.assign(IMAGE, q);
      const f = await imageFile(plot, q, S);
      await save(plot, f.data, fileName(plot, f.ext), f.kind);
      close();
    } });
    const tall = inp('height', 'Yükseklik', 'decimal');
    const dpiRow = row('Çözünürlük', dpi, h('span', { class: 'muted', text: 'nokta/inç' }));
    function paint() {
      const S = imageSize(q, lay);
      dpiRow.hidden = VECTOR.includes(q.format);
      gray.disabled = q.format === 'svg';
      const auto = imageSize({ ...q, height: '' }, lay);
      const k = q.unit === 'cm' ? 1 : q.unit === 'in' ? 1 / 2.54 : (auto && auto.dpi ? auto.dpi : 96) / 2.54;
      tall.placeholder = auto ? (auto.cm[1] * k).toLocaleString((M3D.I18N && M3D.I18N.locale) || 'tr-TR', { maximumFractionDigits: q.unit === 'px' ? 0 : 1, useGrouping: false }) : '';
      ok.disabled = !S;
      const f1 = (v) => U1(v);
      note.textContent = !S ? 'Boyut ya da çözünürlük geçerli değil.' : S.vector ? `Vektör çizim: ${f1(S.cm[0])} × ${f1(S.cm[1])} cm; büyütülünce bozulmaz` : `${S.width} × ${S.height} piksel, ${f1(S.cm[0])} × ${f1(S.cm[1])} cm${S.limited ? ' (üst sınır)' : ''}`;
    }
    body.append(
      row('Biçim', sel('format', 'Biçim', [['tiff', 'TIFF'], ['eps', 'EPS (vektör)'], ['svg', 'SVG (vektör)'], ['png', 'PNG'], ['jpeg', 'JPEG']])),
      row('Genişlik', inp('width', 'Genişlik', 'decimal'), sel('unit', 'Genişlik birimi', [['cm', 'cm'], ['in', 'inç'], ['px', 'piksel']])),
      row('Yükseklik', tall, h('span', { class: 'muted', text: 'boş: ekrandaki oran' })),
      dpiRow,
      h('label', { class: 'calc-check' }, gray, h('span', { text: 'Gri tonlama' })), note,
      h('div', { class: 'plot-prop-foot' }, ok));
    paint();
    show();
    return dlg;
  }
  const U1 = (v) => v.toLocaleString((M3D.I18N && M3D.I18N.locale) || 'tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const api = { menu, open, exportData, exportImage, imageSize, imageFile, closeMenu, slug };
  M3D.PlotProps = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
