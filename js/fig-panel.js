/*
 * "Yayın şekli" penceresi: grafik menüsünden açılır (js/plot-props.js).
 *
 *   M3D.FigPanel.open(plot)   → biçem, denetim ve kayıt penceresi
 *   M3D.FigPanel.panels()     → şekle eklenmiş paneller
 *   M3D.FigPanel.add(plot) / clear()
 *
 * Pencere üç iş yapar: (1) grafiğe basılı ölçüye göre biçem uygular (yazı puntosu, çizgi kalınlığı,
 * renk körlüğüne dayanıklı renkler), (2) şekli denetler ve eksikleri sayıyla söyler, (3) tek ya da
 * çok panelli şekli istenen sütun genişliği ve çözünürlükte kaydeder. Ölçüler js/fig-style.js'ten gelir.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const FS = () => M3D.FigStyle;
  const PL = () => M3D.Plot;

  const docOf = (plot) => plot.el.ownerDocument;
  const layerOf = (plot) => plot.el.closest('dialog') || docOf(plot).body;
  let panels = []; // [{plot, title}]
  let last = { profile: 'tek', dpi: '600', base: '', mode: 'renk', grid: 'none', format: 'tiff', cols: '2', harf: 'a' };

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
  const one = (v) => (Math.round(v * 10) / 10).toLocaleString((M3D.I18N && M3D.I18N.locale) || 'tr-TR', { maximumFractionDigits: 1 });
  const titleOf = (plot) => { const o = plot.options(); return o.title || o.ariaLabel || o.yLabel || 'Grafik'; };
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

  const alive = (p) => { try { return !!(p && p.el && p.el.isConnected); } catch { return false; } };
  const list = () => { panels = panels.filter((q) => alive(q.plot)); return panels; };
  const add = (plot) => { if (!list().some((q) => q.plot === plot)) panels.push({ plot, title: titleOf(plot) }); return panels.length; };
  const clear = () => { panels = []; };

  /** Grafikten denetim için bilgi: görünür eğriler, renkleri ve yazı/çizgi ölçüleri. */
  function info(plot) {
    const o = plot.options();
    const doc = docOf(plot);
    const win = doc.defaultView || root;
    const css = (v) => (String(v || '').startsWith('--') ? win.getComputedStyle(plot.el).getPropertyValue(v).trim() : v);
    const series = (o.series || []).map((s, k) => ({
      name: s.name, hidden: !!s.hidden, dash: s.dash || (s.sticks ? 'solid' : 'solid'),
      color: css(s.color || PL().PALETTE[k % PL().PALETTE.length]) || '#0072b2',
    }));
    return { series, xLabel: o.xLabel, yLabel: o.yLabel, legend: o.legend !== false, fontSize: o.fontSize, line: 2, bg: o.bg || '#ffffff' };
  }

  function open(plot) {
    const doc = docOf(plot);
    const h = maker(doc);
    const before = plot.format();
    const start = JSON.stringify(before);
    const q = { ...last };
    const dlg = h('dialog', { class: 'calc-input-dlg plot-dlg fig-dlg', 'aria-label': 'Yayın şekli' });
    const close = () => dlg.close();
    dlg.addEventListener('close', () => dlg.remove());
    const body = h('div', { class: 'calc-dlg-body' });
    dlg.append(h('div', { class: 'calc-dlg-head' }, h('h3', { text: 'Yayın şekli' }), h('button', { type: 'button', class: 'btn ghost small', text: 'Kapat', onclick: close })), body);

    const row = (label, ...ctl) => h('div', { class: 'plot-prop-row' }, h('span', { class: 'plot-prop-name', text: label }), h('div', { class: 'plot-prop-ctl' }, ctl));
    const sel = (key, label, items) => h('select', { 'aria-label': label, 'data-fig': key, onchange: (e) => { q[key] = e.target.value; paint(); } },
      items.map(([v, t]) => h('option', { value: v, text: t, selected: String(q[key]) === String(v) })));
    const plan = () => FS().plan({ profile: q.profile, dpi: Number(q.dpi), base: Number(q.base) || 0, aspect: (plot.el.clientWidth || 3) / (plot.el.clientHeight || 2) });

    const baseIn = h('input', { type: 'number', min: '5', max: '32', step: '0.5', class: 'plot-num', value: q.base, placeholder: String(FS().PROFILES[q.profile].base), 'aria-label': 'Yazı punto', 'data-fig': 'base', onchange: (e) => { q.base = e.target.value; paint(); } });
    const sizeNote = h('p', { class: 'calc-note muted', 'data-fig': 'size', 'aria-live': 'polite' });
    const checkBox = h('ul', { class: 'fig-check', 'data-fig': 'check' });
    const panelBox = h('div', { class: 'fig-panels', 'data-fig': 'panels' });
    const applied = h('span', { class: 'muted', 'data-fig': 'applied', text: '' });

    const applyStyle = () => {
      const p = plan();
      const o = plot.options();
      const raw = plot.raw();
      const keys = (o.series || []).map((s, k) => PL().seriesKey((raw.series || [])[k] || s, k));
      const f = { ...plot.format(), ...FS().format(p, { keys: q.mode === 'kendi' ? [] : keys, mode: q.mode, grid: q.grid }) };
      plot.setFormat(f);
      applied.textContent = 'Biçem uygulandı.';
      paint();
    };
    const undoStyle = () => { const b = JSON.parse(start); plot.setFormat(Object.keys(b).length ? b : null); applied.textContent = 'Biçem geri alındı.'; paint(); };

    function paintChecks() {
      const p = plan();
      const i = info(plot);
      const n = list().length;
      const res = FS().check({ ...i, panels: n > 1 ? n : 0, letters: q.harf !== 'yok' }, p);
      checkBox.textContent = '';
      for (const c of res) {
        checkBox.append(h('li', { class: `fig-check-${c.level}`, 'data-check': c.id },
          h('span', { class: 'fig-check-dot', 'aria-hidden': 'true', text: c.level === 'iyi' ? '✓' : c.level === 'uyari' ? '!' : '×' }),
          h('span', { text: c.text })));
      }
      const worst = FS().worstLevel(res);
      checkBox.setAttribute('data-worst', worst);
    }
    function paintPanels() {
      const all = list();
      panelBox.textContent = '';
      if (!all.length) { panelBox.append(h('p', { class: 'calc-note muted', text: 'Panel eklenmedi: tek grafik kaydedilir.' })); return; }
      all.forEach((item, i) => panelBox.append(h('div', { class: 'fig-panel-row', 'data-panel': String(i) },
        h('b', { text: FS().letterOf(i, q.harf === 'A' ? 'A' : 'a') }),
        h('span', { text: item.title }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'Çıkar', onclick: () => { panels.splice(i, 1); paint(); } }))));
    }
    function paint() {
      const p = plan();
      const n = Math.max(1, list().length);
      const c = n > 1 ? FS().compose(list(), { plan: p, cols: Number(q.cols), harf: q.harf === 'yok' ? false : q.harf }) : null;
      const px = c ? [Math.round((p.px[0] * c.w) / p.layout[0]), Math.round((p.px[0] * c.h) / p.layout[0])] : p.px;
      sizeNote.textContent = `${p.mm} × ${Math.round(c ? (p.mm * c.h) / c.w : p.mmH)} mm · ${px[0]} × ${px[1]} piksel · ${p.dpi} nokta/inç · taban yazı ${one(p.pt(p.fontSize))} punto`;
      baseIn.placeholder = String(FS().PROFILES[q.profile].base);
      paintChecks();
      paintPanels();
    }

    const doSave = async () => {
      const p = plan();
      const all = list();
      const multi = all.length > 1;
      const c = multi ? FS().compose(all, { plan: p, cols: Number(q.cols), harf: q.harf === 'yok' ? false : q.harf }) : null;
      const [w, hh] = c ? [c.w, c.h] : p.layout;
      const name = `${M3D.PlotProps ? M3D.PlotProps.slug(multi ? 'sekil' : titleOf(plot)) : 'sekil'}`;
      if (q.format === 'svg') {
        const text = c ? c.svg() : plot.toSVG(w, hh);
        const pt = ((p.mm / 25.4) * 72).toFixed(2);
        const out = text.replace(/^<svg ([^>]*?)width="[^"]*" height="[^"]*"/, (_, a) => `<svg ${a}width="${pt}pt" height="${(((p.mm / 25.4) * 72 * hh) / w).toFixed(2)}pt"`);
        await save(plot, out, `${name}.svg`, 'text');
        return;
      }
      const scale = p.px[0] / p.layout[0];
      const cv = c ? c.canvas(doc, scale) : plot.toCanvas(scale, w, hh);
      const r = await M3D.ImageIO.encode(cv, { format: q.format, dpi: p.dpi, width: cv.width, height: cv.height });
      await save(plot, r.bytes, `${name}.${r.ext}`, 'bytes');
    };

    body.append(
      h('h4', { text: 'Ölçü' }),
      row('Genişlik', sel('profile', 'Şekil genişliği', Object.entries(FS().PROFILES).map(([k, v]) => [k, v.label]))),
      row('Çözünürlük', sel('dpi', 'Çözünürlük', FS().DPIS.map((d) => [String(d), `${d} nokta/inç`]))),
      row('Yazı punto', baseIn, h('span', { class: 'muted', text: 'boş: genişliğin varsayılanı' })),
      h('h4', { text: 'Biçem' }),
      row('Renkler', sel('mode', 'Renk düzeni', [['renk', 'Renk körlüğüne dayanıklı'], ['gri', 'Gri tonlama'], ['kendi', 'Grafiğin kendi renkleri']]),
        sel('grid', 'Izgara', [['none', 'Izgara yok'], ['y', 'Yatay çizgiler'], ['xy', 'Yatay ve dikey']])),
      h('div', { class: 'plot-prop-row' }, h('span', { class: 'plot-prop-name', text: '' }), h('div', { class: 'plot-prop-ctl' },
        h('button', { type: 'button', class: 'btn small', text: 'Biçemi uygula', 'data-fig-act': 'apply', onclick: applyStyle }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'Geri al', 'data-fig-act': 'undo', onclick: undoStyle }), applied)),
      h('h4', { text: 'Şekil denetimi' }), checkBox,
      h('h4', { text: 'Paneller' }),
      h('div', { class: 'plot-prop-row' }, h('span', { class: 'plot-prop-name', text: 'Düzen' }), h('div', { class: 'plot-prop-ctl' },
        sel('cols', 'Sütun sayısı', [['1', '1 sütun'], ['2', '2 sütun'], ['3', '3 sütun']]),
        sel('harf', 'Panel harfi', [['a', 'a, b, c'], ['A', 'A, B, C'], ['yok', 'Harf yok']]),
        h('button', { type: 'button', class: 'btn ghost small', text: 'Bu grafiği ekle', 'data-fig-act': 'add', onclick: () => { add(plot); paint(); } }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'Panelleri boşalt', 'data-fig-act': 'clear', onclick: () => { clear(); paint(); } }))),
      panelBox, sizeNote,
      h('div', { class: 'plot-prop-foot' },
        sel('format', 'Dosya biçimi', [['tiff', 'TIFF'], ['svg', 'SVG (vektör)'], ['png', 'PNG']]),
        h('button', { type: 'button', class: 'btn primary small', text: 'Şekli kaydet…', 'data-fig-act': 'save', onclick: async () => { Object.assign(last, q); await doSave(); close(); } })),
      h('p', { class: 'calc-note muted', text: 'Ölçüler fizikseldir: yazı puntosu ve çizgi kalınlığı seçilen genişlikte basıldığında okunur kalır. Renk dizisi altı renkle sınırlıdır; sonraki eğriler aynı renkleri çizgi deseniyle ayırır.' }),
    );
    paint();
    layerOf(plot).append(dlg);
    dlg.showModal();
    return dlg;
  }

  const api = { open, add, clear, panels: list, info };
  M3D.FigPanel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
