/*
 * "Ölçülmüş spektrumlar" penceresi: bileşik kaydındaki yayımlanmış NMR, kütle, IR, Raman ve UV
 * ölçümlerini gösterir. Üstte aile sekmeleri, solda kayıt listesi, sağda üç katman:
 *   1) tepe listesinden kendi grafiğimiz (js/plot.js; isteğe bağlı genişletme js/spectrum.js),
 *   2) kaynağın spektrum görseli (istek üzerine indirilir, telif satırıyla),
 *   3) kaydın alanları.
 * Eylemler: kestirilenle karşılaştır (js/nmr-pred.js + js/verify.js), ölçülen kaymaları ham spektrum
 * penceresine gönder, görseli kaydet, tepe listesi CSV, rapora ekle.
 *
 *   M3D.SpectraCard.open({ data, title, safe, mol, family, toast, save, sheet, report, raw })
 *     data() → js/facts.js'in spectra() çıktısı · mol() → mol dosyası metni (kestirim için)
 *
 * Görseller kaynağın telifindedir: uygulamayla dağıtılmaz, yalnız istek üzerine indirilir ve
 * kullanıcının kendi önbelleğinde durur; telif satırı görselin altında aynen gösterilir.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const en = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (tr) => (en() && M3D.I18N ? M3D.I18N.t(tr) : tr);
  const fmt = (v, d = 2) => (Number.isFinite(v) ? (M3D.Plot ? M3D.Plot.fmtNum(v, d) : v.toFixed(d)) : '—');

  const AXIS = {
    ppm: { label: 'δ (ppm)', invert: true, fwhm: 0.02, nmr: true },
    mz: { label: 'm/z', invert: false, fwhm: 0.4 },
    'cm-1': { label: 'Dalga sayısı (cm⁻¹)', invert: true, fwhm: 12 },
    nm: { label: 'Dalga boyu (nm)', invert: false, fwhm: 8 },
  };
  const axisOf = (id) => AXIS[id] || { label: T('Değer'), invert: false, fwhm: 1 };
  /* İngilizce arayüzde aile ve alan adları kaynağın kendi dilinde gösterilir. */
  const L = (tr, raw) => (en() && raw ? raw : tr);
  const famLabel = (f) => L(f.label, f.labelEn);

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
  const field = (label, el) => h('label', { class: 'pa-field' }, h('span', { text: label }), el);

  let dlg = null;

  /** Kaydın kısa özeti (liste satırı): en ayırt edici iki alan. */
  function summaryOf(rec) {
    const pick = ['Frekans', 'Çözücü', 'Cihaz türü', 'Teknik', 'Dalga boyu', 'Çarpışma enerjisi', 'Öncül türü', 'İyonlaşma'];   // kayıt dilinden bağımsız: js/facts.js Türkçeye çevirir
    const vals = pick.map((k) => (rec.fields.find((f) => f.k === k) || {}).v).filter(Boolean);
    if (!vals.length && rec.source) vals.push(rec.source);
    return vals.slice(0, 2).join(' · ');
  }

  function open(o) {
    if (dlg) { dlg.show(); return dlg; }
    const doc = root.document;
    const say = (m, k) => o.toast && o.toast(T(String(m)), k);
    const safe = () => (o.safe ? o.safe() : 'spektrum');
    const all = () => (o.data ? o.data() : null);
    const first = all();
    if (!first || !first.families.length) { say('Bu bileşik için ölçülmüş spektrum kaydı yok.', 'error'); return null; }

    const S = {
      fam: (o.family && first.families.some((f) => f.id === o.family) ? o.family : first.families[0].id),
      rec: 0,
      curve: false,          // tepe çizgileri yerine genişletilmiş eğri
      fwhm: null,
      img: true,             // kaynağın görseli gösterilsin
    };
    let plot = null;
    let lastImg = null;      // gösterilen görselin adresi

    const famOf = () => (all().families.find((f) => f.id === S.fam) || all().families[0]);
    const recOf = () => { const f = famOf(); return f.records[Math.min(S.rec, f.records.length - 1)] || null; };

    /* ---------------- üst: aile sekmeleri ---------------- */
    const tabRow = h('div', { class: 'spec-tabs', role: 'tablist', 'aria-label': T('Spektrum aileleri') });
    function fillTabs() {
      tabRow.textContent = '';
      for (const f of all().families) {
        tabRow.append(h('button', {
          type: 'button', role: 'tab', class: `spec-tab${f.id === S.fam ? ' on' : ''}`, 'data-fam': f.id,
          'aria-selected': f.id === S.fam ? 'true' : 'false', title: `${famLabel(f)}: ${f.count} ${T('kayıt')}`,
          onclick: () => { S.fam = f.id; S.rec = 0; render(); },
        }, h('span', { 'data-noi18n': true, text: famLabel(f) }), h('span', { class: 'n', text: String(f.count) })));
      }
    }

    /* ---------------- sol: kayıt listesi ---------------- */
    const list = h('div', { class: 'spec-list', role: 'listbox', 'aria-label': T('Kayıtlar') });
    const listNote = h('p', { class: 'pa-note', hidden: true });

    /* ---------------- sağ: grafik, görsel, alanlar ---------------- */
    const plotBox = h('div', { class: 'spec-plot' });
    const plotNote = h('p', { class: 'pa-note spec-plot-note' });
    const curveCb = h('input', { type: 'checkbox', id: 'spec-curve', onchange: (e) => { S.curve = e.target.checked; drawPlot(); } });
    const fwhmIn = h('input', { type: 'number', id: 'spec-fwhm', class: 'num-input', step: '0.01', min: '0', 'aria-label': T('Çizgi genişliği'), onchange: () => { S.fwhm = Number(fwhmIn.value) || null; if (S.curve) drawPlot(); } });
    const imgCb = h('input', { type: 'checkbox', id: 'spec-img', checked: true, onchange: (e) => { S.img = e.target.checked; drawImage(); } });
    const imgBox = h('div', { class: 'spec-img' });
    const fieldsBox = h('div', { class: 'spec-fields' });

    function drawPlot() {
      const r = recOf();
      const fam = famOf();
      const ax = axisOf(fam.axis);
      plotBox.textContent = '';
      if (plot) { plot.destroy(); plot = null; }
      if (!r) { plotNote.textContent = ''; return; }
      const pts = fam.two ? r.peaks2d : r.peaks;
      if (!pts.length) {
        plotNote.textContent = T(r.text ? 'Bu kayıtta sayısal tepe listesi yok; ölçüm metni ve varsa görseli aşağıda.' : 'Bu kayıtta sayısal tepe listesi yok; kaynağın görseli aşağıda.');
        curveCb.disabled = true;
        return;
      }
      curveCb.disabled = !!fam.two;
      const base = { invertX: ax.invert, xLabel: T(ax.label), key: `olculmus-${fam.id}`, ariaLabel: `${famLabel(fam)} ${T('spektrumu')}` };
      if (fam.two) {
        // 2B: F2–F1 dağılımı, nokta büyüklüğü şiddetle
        plot = M3D.Plot.create(plotBox, {
          ...base, invertX: true, invertY: true, yLabel: T('F1 (ppm)'), xLabel: T('F2 (ppm)'),
          series: [{ name: L(r.familyLabel, r.familyLabelEn), x: pts.map((p) => p.x), y: pts.map((p) => p.y), line: false, markers: true }],
        });
        plotNote.textContent = `${pts.length} ${T('kesişme')}`;
        return;
      }
      const sticks = { name: L(r.familyLabel, r.familyLabelEn), x: pts.map((p) => p.x), y: pts.map((p) => p.y), sticks: true };
      const series = [sticks];
      if (S.curve && M3D.Spectrum) {
        const fw = S.fwhm || ax.fwhm;
        const c = M3D.Spectrum.broaden(pts.map((p) => ({ x: p.x, y: p.y })), { fwhm: fw, shape: 'lorentz', normalize: 'max' });
        series.push({ name: T('genişletilmiş'), x: Array.from(c.x), y: Array.from(c.y).map((v) => v * 100), line: true });
      }
      plot = M3D.Plot.create(plotBox, { ...base, yLabel: T('Bağıl şiddet'), series });
      plotNote.textContent = `${pts.length} ${T('tepe')}${r.source ? ` · ${r.source}` : ''}`;
    }

    function drawImage() {
      const r = recOf();
      imgBox.textContent = '';
      lastImg = null;
      if (!r || !r.image || !S.img) return;
      lastImg = r.image.url;
      const note = h('p', { class: 'pa-note spec-copy' });
      const img = h('img', { alt: T('Kaynağın spektrum görseli'), class: 'spec-shot', loading: 'lazy' });
      const wrap = h('div', { class: 'spec-img-wrap' }, img);
      img.addEventListener('click', () => wrap.classList.toggle('big'));
      imgBox.append(wrap, note);
      if (r.copyright) note.append(h('span', { 'data-noi18n': true, text: r.copyright }));
      if (r.page) note.append(' ', h('a', { href: r.page, target: '_blank', rel: 'noopener noreferrer', text: T('kaynağı aç') }));
      if (!M3D.FactsNet) return;
      M3D.FactsNet.imageURL(r.image.url)
        .then((u) => { if (lastImg === r.image.url) img.src = u; })
        .catch((e) => { if (lastImg === r.image.url) { wrap.remove(); imgBox.prepend(h('p', { class: 'dock-warn', text: `${T('Görsel indirilemedi')}: ${(e && e.message) || e}` })); } });
    }

    function drawFields() {
      const r = recOf();
      fieldsBox.textContent = '';
      if (!r) return;
      const dl = h('dl', { class: 'props' });
      for (const f of r.fields) {
        dl.append(h('div', { class: 'prop' }, h('dt', { 'data-noi18n': true, text: L(f.k, f.raw) }),
          h('dd', { 'data-noi18n': true }, f.url ? h('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer', text: f.v }) : f.v)));
      }
      fieldsBox.append(dl);
      if (r.text) fieldsBox.append(h('p', { class: 'spec-text', 'data-noi18n': true, text: r.text }));
      if (r.license) fieldsBox.append(h('p', { class: 'pa-note', 'data-noi18n': true, text: r.license }));
    }

    function fillList() {
      const f = famOf();
      list.textContent = '';
      f.records.forEach((r, i) => {
        list.append(h('button', {
          type: 'button', role: 'option', class: `spec-rec${i === S.rec ? ' on' : ''}`, 'aria-selected': i === S.rec ? 'true' : 'false',
          onclick: () => { S.rec = i; render(); },
        }, h('span', { class: 'spec-rec-t', 'data-noi18n': true, text: summaryOf(r) || `${T('kayıt')} ${i + 1}` }),
        h('span', { class: 'spec-rec-s muted' }, r.peaks.length || r.peaks2d.length ? `${(r.peaks.length || r.peaks2d.length)} ${T('tepe')}` : T('yalnız görsel'))));
      });
      listNote.hidden = f.count <= f.records.length;
      if (!listNote.hidden) listNote.textContent = `${f.count} ${T('kayıttan ilk')} ${f.records.length} ${T('gösteriliyor')}`;
    }

    /* ---------------- eylemler ---------------- */
    const scoreOut = h('div', { class: 'spec-score', hidden: true });

    function compare() {
      const fam = famOf();
      const r = recOf();
      const P = M3D.NmrPred; const V = M3D.Verify;
      if (!P || !V) throw new Error(T('Bu araç bu ortamda yok.'));
      if (!/^nmr-1h|^nmr-13c/.test(fam.id)) throw new Error(T('Karşılaştırma ¹H ve ¹³C kayıtları için yapılır.'));
      if (!r || !r.peaks.length) throw new Error(T('Bu kayıtta tepe listesi yok.'));
      const mol = o.mol ? o.mol() : '';
      if (!mol || !/M {2}END/.test(mol)) throw new Error(T('Kestirim için yapının bağ bilgisi gerekir: molekülü 3B olarak açın.'));
      const nucleus = fam.id === 'nmr-13c' ? '13C' : '1H';
      const pred = P.fromMol(mol, { nucleus });
      const res = V.score(pred, r.peaks.map((p) => ({ shift: p.x })), { tol: nucleus === '13C' ? 4 : 0.3 });
      scoreOut.hidden = false;
      scoreOut.textContent = '';
      scoreOut.append(
        h('strong', { text: `${T('Uyum')}: ${fmt(res.score, 0)} / 100` }),
        h('span', { class: 'muted', text: ` · ${res.matched} ${T('eşleşme')} · ${res.missing} ${T('eksik')} · ${res.extra} ${T('fazla')}${res.mae == null ? '' : ` · ${T('ortalama sapma')} ${fmt(res.mae, 2)}`}` }),
        h('p', { class: 'pa-note', text: T('Kestirim deneysel değeri değil, yapıdan hesaplanan beklentiyi verir; fark çözücü, sıcaklık ve referansa göre değişir.') }),
      );
      // kestirilen kaymalar grafiğe ikinci seri olarak eklenir
      if (plot) {
        const ax = axisOf(fam.axis);
        plot.update({
          series: [
            { name: T('ölçülen'), x: r.peaks.map((p) => p.x), y: r.peaks.map((p) => p.y), sticks: true },
            { name: T('kestirilen'), x: pred.map((p) => p.shift), y: pred.map(() => -100), sticks: true, color: '#b45309' },
          ],
          invertX: ax.invert, yMin: -110, yMax: 110,
        });
      }
    }

    function csvText() {
      const fam = famOf();
      const r = recOf();
      if (!r) return '';
      const ax = axisOf(fam.axis);
      const head = fam.two ? ['F2 (ppm)', 'F1 (ppm)', 'Şiddet'] : [ax.label, 'Bağıl şiddet', 'Ham şiddet'];
      const rows = fam.two
        ? r.peaks2d.map((p) => [p.x, p.y, p.i == null ? '' : p.i])
        : r.peaks.map((p) => [p.x, p.y, p.yRaw == null ? '' : p.yRaw]);
      const q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
      return `\ufeff${[head.map(q).join(','), ...rows.map((x) => x.map(q).join(','))].join('\r\n')}\r\n`;
    }

    async function saveImage() {
      const r = recOf();
      if (!r || !r.image) throw new Error(T('Bu kayıtta görsel yok.'));
      const { bytes, mime } = await M3D.FactsNet.imageBytes(r.image.url);
      const ext = /svg/.test(mime) ? 'svg' : (/jpe?g/.test(mime) ? 'jpg' : 'png');
      let bin = '';
      for (const b of bytes) bin += String.fromCharCode(b);
      o.save(`data:${mime};base64,${root.btoa(bin)}`, `${safe()}-${famOf().id}.${ext}`, 'dataurl');
    }

    /** Ölçülen kaymaları "Ham spektrum ve doğrulama" penceresine taşır. */
    function toRaw() {
      const fam = famOf();
      const r = recOf();
      if (!r || !r.peaks.length) throw new Error(T('Bu kayıtta tepe listesi yok.'));
      if (!/^nmr-1h|^nmr-13c/.test(fam.id)) throw new Error(T('Bu pencereye yalnız ¹H ve ¹³C kayıtları gönderilir.'));
      if (!o.raw) throw new Error(T('Bu araç bu ortamda yok.'));
      o.raw(r.peaks.map((p) => fmt(p.x, 2)).join('; '), fam.id === 'nmr-13c' ? '13C' : '1H');
    }

    function reportHTML() {
      const fam = famOf();
      const r = recOf();
      const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      const pts = fam.two ? r.peaks2d : r.peaks;
      const rows = pts.slice(0, 40).map((p) => `<tr><td>${esc(fmt(p.x, 2))}</td><td>${esc(fmt(fam.two ? p.i : p.y, 1))}</td></tr>`).join('');
      return [
        `<h2>${esc(T('Ölçülmüş spektrum'))} — <span data-noi18n>${esc(famLabel(fam))}</span></h2>`,
        `<table class="rp-table"><tbody>${r.fields.map((f) => `<tr><th>${esc(L(f.k, f.raw))}</th><td>${esc(f.v)}</td></tr>`).join('')}</tbody></table>`,
        pts.length ? `<table class="rp-table"><thead><tr><th>${esc(axisOf(fam.axis).label)}</th><th>${esc(T('Şiddet'))}</th></tr></thead><tbody>${rows}</tbody></table>` : '',
        r.text ? `<p>${esc(r.text)}</p>` : '',
        `<p class="rp-note">${esc(T('Kaynak'))}: <span data-noi18n>${esc(r.source || '—')}</span>${r.copyright ? ` · <span data-noi18n>${esc(r.copyright)}</span>` : ''}</p>`,
      ].filter(Boolean).join('\n');
    }

    const guard = (fn) => async () => { try { await fn(); } catch (e) { say(String((e && e.message) || e), 'error'); } };

    function render() {
      fillTabs();
      fillList();
      scoreOut.hidden = true;
      const fam = famOf();
      const ax = axisOf(fam.axis);
      fwhmIn.value = String(S.fwhm || ax.fwhm);
      curveCb.checked = S.curve;
      imgCb.checked = S.img;
      drawPlot();
      drawImage();
      drawFields();
    }

    const body = h('div', { class: 'spec-body' },
      h('div', { class: 'spec-side' }, list, listNote),
      h('div', { class: 'spec-main' },
        h('div', { class: 'spec-row' },
          h('label', { class: 'check' }, curveCb, h('span', { text: T('Genişletilmiş eğri') })),
          field(T('Çizgi genişliği'), fwhmIn),
          h('label', { class: 'check' }, imgCb, h('span', { text: T('Kaynağın görseli') }))),
        plotBox, plotNote, scoreOut, imgBox, fieldsBox));

    dlg = h('dialog', { class: 'export-dialog spec-dialog', 'aria-labelledby': 'spec-title' },
      h('h2', { id: 'spec-title' }, h('span', { text: 'Ölçülmüş spektrumlar' }), ' ', h('small', { 'data-noi18n': true, text: o.title ? o.title() : '' })),
      tabRow, body,
      h('p', { class: 'pa-note' }, T('Kayıtlar başka laboratuvarların ölçümleridir; görseller kaynağının telifindedir ve yalnız burada gösterilmek üzere indirilir.')),
      h('div', { class: 'shot-actions' },
        h('button', { type: 'button', class: 'btn ghost small', id: 'spec-compare', text: 'Kestirilenle karşılaştır', onclick: guard(compare) }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'spec-raw', text: 'Ham spektrum penceresine', onclick: guard(toRaw) }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'spec-save-img', text: 'Görseli kaydet', onclick: guard(saveImage) }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'spec-csv', text: 'Tepe listesi CSV', onclick: guard(() => o.save(csvText(), `${safe()}-${famOf().id}.csv`, 'text')) }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'spec-report', text: 'Rapora ekle', onclick: guard(async () => { const ok = o.report && await o.report(reportHTML()); say(ok ? 'Spektrum rapora eklendi.' : 'Rapora eklenemedi.', ok ? undefined : 'error'); }) }),
        h('span', { class: 'nw-space' }),
        h('button', { type: 'button', class: 'btn primary small', text: 'Kapat', onclick: () => dlg.close() })));
    dlg.addEventListener('close', () => { if (plot) plot.destroy(); plot = null; dlg.remove(); dlg = null; });
    doc.body.append(dlg);
    dlg.show();                      // kipsiz: üç boyutlu görünüm açık kalır
    render();
    return dlg;
  }

  M3D.SpectraCard = { open, summaryOf, axisOf, isOpen: () => !!dlg };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.SpectraCard;
})(typeof window !== 'undefined' ? window : globalThis);
