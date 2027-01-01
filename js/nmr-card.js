/*
 * "Ham spektrum ve doğrulama" penceresi: ölçülen NMR verisini (FID ya da spektrum) okur, işler,
 * tepe ve integral listesi çıkarır; açık yapının kestirilen kaymalarıyla karşılaştırıp uyumu
 * puanlar. Hesap: js/nmr-raw.js, js/nmr-pred.js, js/verify.js (saf), grafik js/plot.js.
 *
 *   M3D.NmrCard.open({ mol, title, safe, toast, save, sheet, candidates, observed, nucleus })
 *     mol() → mol dosyası metni · candidates() → [{ name, mol }] açık öteki yapılar
 *     observed: doğrulama sekmesine hazır yazılan ölçülen kaymalar (ör. kayıttan gelen tepe listesi)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const en = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (tr) => (en() && M3D.I18N ? M3D.I18N.t(tr) : tr);
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const fmt = (v, d = 2) => (fin(v) ? (M3D.Plot ? M3D.Plot.fmtNum(v, d) : v.toFixed(d)) : '—');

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
  const opt = (v, t) => h('option', { value: v, text: t, 'data-noi18n': true });
  const field = (label, el) => h('label', { class: 'pa-field' }, h('span', { text: label }), el);
  const num = (id, value, min, max, step, aria) => h('input', { type: 'number', id, class: 'num-input', value: String(value), min: String(min), max: String(max), step: String(step), 'aria-label': aria || id });

  let dlg = null;

  function open(o) {
    if (dlg) { dlg.show(); return dlg; }
    const doc = root.document;
    const R = M3D.NmrRaw; const P = M3D.NmrPred; const V = M3D.Verify;
    if (!R || !P || !V) { o.toast(T('Bu araç bu ortamda yok.'), 'error'); return null; }

    const S = { tab: o.observed ? 'verify' : 'raw', nucleus: String(o.nucleus || '1H'), busy: false };
    let fid = null;          // okunan FID
    let spec = null;         // işlenmiş spektrum { x, re, … }
    let peaks = [];
    let mults = [];
    let result = null;       // doğrulama sonucu
    const say = (m, k) => o.toast && o.toast(T(String(m)), k);
    const safe = () => (o.safe ? o.safe() : 'spektrum');
    const guard = (fn) => async () => {
      if (S.busy) return;
      S.busy = true;
      try { await fn(); } catch (e) { say(String((e && e.message) || e), 'error'); } finally { S.busy = false; }
    };

    /* ---------------- ham veri ---------------- */
    const fileIn = h('input', { type: 'file', accept: '.jdx,.dx,.jcamp,.fid,.csv,.txt,.tsv', hidden: true, 'aria-label': T('NMR veri dosyası') });
    const lbIn = num('nr-lb', 1, 0, 50, 0.1, T('Çizgi genişletme (Hz)'));
    const zfSel = h('select', { id: 'nr-zf', 'aria-label': T('Sıfır doldurma') }, [1, 2, 4].map((k) => opt(String(k), `${k}×`)));
    const ph0In = num('nr-ph0', 0, -180, 180, 1, 'ph0');
    const ph1In = num('nr-ph1', 0, -180, 180, 1, 'ph1');
    const autoCb = h('input', { type: 'checkbox', id: 'nr-auto', checked: true });
    const baseCb = h('input', { type: 'checkbox', id: 'nr-base', checked: true });
    const refIn = num('nr-ref', 0, -20, 20, 0.01, T('Referans (ppm)'));
    const snrIn = num('nr-snr', 8, 1, 100, 1, T('Gürültü katı'));
    const relIn = num('nr-rel', 0.5, 0.01, 50, 0.1, T('En küçük tepe (%)'));
    const rawOut = h('p', { class: 'pa-note', id: 'nr-raw-out', 'data-noi18n': true });
    const rawPlot = h('div', { class: 'nr-plot', id: 'nr-plot' });
    const peakBox = h('div', { class: 'nr-table', id: 'nr-peaks' });

    fileIn.addEventListener('change', async () => {
      const f = fileIn.files && fileIn.files[0];
      fileIn.value = '';
      if (!f) return;
      try {
        const text = (await f.text()).slice(0, 40e6);
        load(text, f.name);
      } catch (e) { say(`${T('Dosya okunamadı')}: ${(e && e.message) || e}`, 'error'); }
    });

    /** Dosyadan FID ya da işlenmiş spektrum okur. */
    function load(text, name) {
      fid = null; spec = null; peaks = []; mults = [];
      const sp = M3D.Spectrum;
      const isFid = /NMR\s*FID|NTUPLES/i.test(text) || /\.fid$/i.test(name || '');
      if (isFid) {
        fid = R.parseFid(text, { title: name });
        run();
        return;
      }
      if (!sp) throw new Error('Spektrum okuyucusu yok');
      const s = sp.parseSpectrum ? sp.parseSpectrum(text, name) : sp.parseJCAMP(text);
      const x = Float64Array.from(s.x); const y = Float64Array.from(s.y);
      spec = { x, re: y, im: new Float64Array(x.length), n: x.length, meta: { sf: 400, title: s.title || name, nucleus: S.nucleus, processed: true } };
      analyze();
      render();
    }

    /** FID'i işler. */
    function run() {
      if (!fid) throw new Error('Önce bir FID dosyası açın.');
      spec = R.process(fid, {
        lb: Number(lbIn.value), zf: Number(zfSel.value),
        ph0: autoCb.checked ? null : Number(ph0In.value),
        ph1: autoCb.checked ? null : Number(ph1In.value),
        auto: autoCb.checked,
        baseline: baseCb.checked,
        ref: Number(refIn.value),
      });
      if (autoCb.checked) { ph0In.value = String(Math.round(spec.meta.ph0 * 10) / 10); ph1In.value = String(Math.round(spec.meta.ph1 * 10) / 10); }
      analyze();
      render();
    }

    function analyze() {
      if (!spec) return;
      peaks = R.pick(spec.x, spec.re, { snr: Number(snrIn.value), minRel: Number(relIn.value) / 100, max: 200 });
      mults = R.multiplets(peaks, { sf: (spec.meta && spec.meta.sf) || 400 });
      const it = R.integrate(spec.x, spec.re, mults.map((m) => ({ from: m.from, to: m.to })));
      mults.forEach((m, i) => { m.integral = it.regions[i] ? it.regions[i].area : 0; });
      const tot = mults.reduce((a, b) => a + b.integral, 0) || 1;
      mults.forEach((m) => { m.rel = m.integral / tot; });
    }

    function peakTable() {
      const smallest = mults.reduce((a, b) => Math.min(a, b.rel || Infinity), Infinity);
      const tb = h('tbody', { 'data-noi18n': true });
      mults.forEach((m) => tb.append(h('tr', {},
        h('td', { text: fmt(m.center, 3) }),
        h('td', { text: m.multiplicity }),
        h('td', { class: 'num', text: m.j && m.j.length ? m.j.slice(0, 3).join(', ') : '—' }),
        h('td', { class: 'num', text: fmt(m.lines, 0) }),
        h('td', { class: 'num', text: fmt(smallest ? m.rel / smallest : 0, 2) }))));
      return h('table', { class: 'shape-table' },
        h('thead', {}, h('tr', {},
          h('th', { text: 'δ (ppm)' }), h('th', { text: T('Çokluk') }), h('th', { class: 'num', text: 'J (Hz)' }),
          h('th', { class: 'num', text: T('Çizgi') }), h('th', { class: 'num', text: T('Bağıl integral') }))),
        tb);
    }

    function drawRaw() {
      if (!spec || !M3D.Plot) return;
      const step = Math.max(1, Math.floor(spec.n / 4000));
      let mx = 0;
      for (let i = 0; i < spec.n; i++) mx = Math.max(mx, Math.abs(spec.re[i]));
      const k = mx > 0 ? 100 / mx : 1;                 // bağıl şiddet: en yüksek tepe 100
      const x = []; const y = [];
      for (let i = 0; i < spec.n; i += step) { x.push(spec.x[i]); y.push(spec.re[i] * k); }
      M3D.Plot.create(rawPlot, {
        xLabel: 'δ (ppm)', yLabel: T('bağıl şiddet'),
        series: [{ name: spec.meta.title || T('spektrum'), x, y, markers: false }],
        xReverse: true, key: 'ham-nmr', ariaLabel: T('Ölçülen NMR spektrumu'),
      });
    }

    /* ---------------- doğrulama ---------------- */
    const nucSel = h('select', { id: 'nr-nucleus', 'aria-label': T('Çekirdek') }, [['1H', '¹H'], ['13C', '¹³C']].map(([v, t]) => opt(v, t)));
    const srcSel = h('select', { id: 'nr-source', 'aria-label': T('Kestirim kaynağı') },
      [['kural', T('kural tabanlı kestirim')], ['elle', T('elle girilen liste')]].map(([v, t]) => opt(v, t)));
    const tolIn = num('nr-tol', 0.3, 0.01, 20, 0.01, T('Hoşgörü (ppm)'));
    const obsTa = h('textarea', { id: 'nr-obs', rows: '3', class: 'nr-text', placeholder: '7,26 (s, 1H); 2,10 (s, 3H)', 'aria-label': T('Ölçülen kaymalar') });
    const predTa = h('textarea', { id: 'nr-pred', rows: '3', class: 'nr-text', placeholder: '128,5; 21,4', 'aria-label': T('Kestirilen kaymalar') });
    const vOut = h('div', { class: 'nr-score', id: 'nr-score' });
    const vBox = h('div', { class: 'nr-table', id: 'nr-assign' });
    const batchBox = h('div', { class: 'nr-table', id: 'nr-batch' });

    /** "7,26 (s, 1H); 2,1 3H" gibi metinden liste çıkarır. */
    function parseList(text) {
      const out = [];
      for (const part of String(text || '').split(/[;\n]+/)) {
        const s = part.trim();
        if (!s) continue;
        const m = /^(-?\d+(?:[.,]\d+)?)/.exec(s);
        if (!m) continue;
        const shift = Number(m[1].replace(',', '.'));
        if (!Number.isFinite(shift)) continue;
        const nH = /(\d+(?:[.,]\d+)?)\s*H/i.exec(s);
        const mult = /\b(br\s?s|dd|dt|td|ddd|[sdtqm])\b/i.exec(s);
        out.push({ shift, n: nH ? Number(nH[1].replace(',', '.')) : 1, area: nH ? Number(nH[1].replace(',', '.')) : 0, multiplicity: mult ? mult[1] : '' });
      }
      return out;
    }

    const observed = () => {
      const typed = parseList(obsTa.value);
      if (typed.length) return typed;
      return mults.map((m) => ({ shift: m.center, area: m.integral, multiplicity: m.multiplicity }));
    };

    const predicted = (molText) => {
      if (srcSel.value === 'elle') return parseList(predTa.value);
      const text = molText != null ? molText : (o.mol ? o.mol() : '');
      if (!text || !/M {2}END/.test(text)) throw new Error('Kestirim için yapının bağ bilgisi gerekir: molekülü 3B olarak açın.');
      return P.fromMol(text, { nucleus: nucSel.value });
    };

    const runVerify = guard(() => {
      const obs = observed();
      if (!obs.length) throw new Error('Ölçülen tepe yok: dosya açın ya da listeyi yazın.');
      const pred = predicted();
      result = V.score(pred, obs, { tol: Number(tolIn.value) });
      renderVerify();
    });

    const runBatch = guard(() => {
      const obs = observed();
      if (!obs.length) throw new Error('Ölçülen tepe yok: dosya açın ya da listeyi yazın.');
      const list = (o.candidates ? o.candidates() : []) || [];
      if (!list.length) throw new Error('Başka açık yapı yok: karşılaştırmak için yapıları sekmelerde açın.');
      const cands = [];
      for (const c of list) {
        try { cands.push({ name: c.name, pred: P.fromMol(c.mol, { nucleus: nucSel.value }) }); } catch (e) { /* okunamayan yapı atlanır */ }
      }
      if (!cands.length) throw new Error('Hiçbir aday yapı okunamadı.');
      const ranked = V.batch(cands, obs, { tol: Number(tolIn.value) });
      renderBatch(ranked);
    });

    const VERDICT_TR = { uyuyor: 'uyuyor', kararsız: 'kararsız', uymuyor: 'uymuyor' };

    function renderVerify() {
      vOut.textContent = '';
      vBox.textContent = '';
      if (!result) return;
      const cls = result.verdict === 'uyuyor' ? 'ok' : result.verdict === 'kararsız' ? 'warn' : 'bad';
      vOut.append(
        h('div', { class: `nr-badge ${cls}` }, h('strong', { text: `${fmt(result.score, 1)}` }), h('span', { text: ' / 100' })),
        h('div', { class: 'nr-verdict' },
          h('strong', { text: T(VERDICT_TR[result.verdict] || result.verdict) }),
          h('span', { 'data-noi18n': true, text: ` · ${T('ortalama sapma')} ${fmt(result.mae, 3)} ppm · ${T('en büyük')} ${fmt(result.max, 3)} · ${T('eşleşen')} ${result.matched} · ${T('eksik')} ${result.missing} · ${T('fazla')} ${result.extra}${result.integral != null ? ` · ${T('integral uyumu')} ${fmt(100 * result.integral, 0)}%` : ''}` })));
      const tb = h('tbody', { 'data-noi18n': true });
      for (const p of result.pairs) {
        tb.append(h('tr', {},
          h('td', { text: p.pred.label }),
          h('td', { class: 'num', text: fmt(p.pred.shift, 2) }),
          h('td', { class: 'num', text: fmt(p.obs.shift, 2) }),
          h('td', { class: 'num', text: fmt(p.d, 2) }),
          h('td', { text: p.obs.multiplicity || '—' }),
          h('td', { class: 'num', text: String(p.pred.n) })));
      }
      for (const m of result.missingList) {
        tb.append(h('tr', { class: 'nr-miss' }, h('td', { text: m.label }), h('td', { class: 'num', text: fmt(m.shift, 2) }),
          h('td', { text: '—' }), h('td', { text: '—' }), h('td', { text: T('eşleşmedi') }), h('td', { class: 'num', text: String(m.n) })));
      }
      for (const e of result.extraList) {
        tb.append(h('tr', { class: 'nr-extra' }, h('td', { text: '—' }), h('td', { text: '—' }),
          h('td', { class: 'num', text: fmt(e.shift, 2) }), h('td', { text: '—' }), h('td', { text: T('fazla tepe') }), h('td', { text: '—' })));
      }
      vBox.append(h('table', { class: 'shape-table' },
        h('thead', {}, h('tr', {},
          h('th', { text: T('Atom etiketi') }), h('th', { class: 'num', text: T('kestirim') }), h('th', { class: 'num', text: T('ölçüm') }),
          h('th', { class: 'num', text: 'Δδ' }), h('th', { text: T('Çokluk') }), h('th', { class: 'num', text: 'H' }))),
        tb));
    }

    function renderBatch(ranked) {
      batchBox.textContent = '';
      const tb = h('tbody', { 'data-noi18n': true });
      for (const r of ranked) {
        tb.append(h('tr', { class: r.rank === 1 ? 'nr-best' : '' },
          h('td', { text: String(r.rank) }),
          h('td', { text: r.name }),
          h('td', { class: 'num', text: fmt(r.score, 1) }),
          h('td', { text: T(VERDICT_TR[r.verdict] || r.verdict) }),
          h('td', { class: 'num', text: fmt(r.mae, 3) }),
          h('td', { class: 'num', text: `${r.matched}/${r.matched + r.missing}` })));
      }
      batchBox.append(h('table', { class: 'shape-table' },
        h('thead', {}, h('tr', {},
          h('th', { text: '#' }), h('th', { text: T('Yapı') }), h('th', { class: 'num', text: T('puan') }),
          h('th', { text: T('yargı') }), h('th', { class: 'num', text: T('ortalama sapma') }), h('th', { class: 'num', text: T('eşleşen') }))),
        tb));
    }

    /* ---------------- CSV ve tablo ---------------- */
    function csvText() {
      if (S.tab === 'raw') {
        const head = 'delta_ppm,coklu,J_Hz,cizgi,bagil_integral';
        return [head, ...mults.map((m) => [fmt(m.center, 4), m.multiplicity, (m.j || []).join(' '), m.lines, fmt(m.rel, 4)].join(','))].join('\n');
      }
      if (!result) return 'puan\n';
      const head = 'atom,kestirim_ppm,olcum_ppm,fark_ppm,coklu,H';
      return [head, ...V.rows(result).map((r) => r.join(','))].join('\n');
    }

    const toSheet = guard(async () => {
      if (!o.sheet) throw new Error(T('Bu araç bu ortamda yok.'));
      if (S.tab === 'raw') {
        if (!mults.length) throw new Error('Önce bir spektrum açın.');
        await o.sheet({
          name: 'NMR tepe listesi',
          head: ['δ (ppm)', 'Çokluk', 'J (Hz)', 'Çizgi', 'Bağıl integral'],
          rows: mults.map((m) => [m.center, m.multiplicity, (m.j || []).join(' '), m.lines, m.rel]),
        });
        return;
      }
      if (!result) throw new Error('Önce doğrulamayı çalıştırın.');
      await o.sheet({
        name: 'NMR doğrulama',
        head: ['Atom', 'Kestirim (ppm)', 'Ölçüm (ppm)', 'Δδ (ppm)', 'Çokluk', 'H'],
        rows: V.rows(result),
      });
    });

    /* ---------------- pencere ---------------- */
    const rawBox = h('div', { class: 'nr-body' },
      h('div', { class: 'nr-row' },
        h('button', { type: 'button', class: 'btn ghost small', id: 'nr-open', text: 'Veri dosyası aç…', onclick: () => fileIn.click() }),
        fileIn,
        field(T('Çizgi genişletme (Hz)'), lbIn), field(T('Sıfır doldurma'), zfSel),
        h('label', { class: 'check' }, autoCb, h('span', { text: 'Kendiliğinden faz' })),
        field('ph0', ph0In), field('ph1', ph1In),
        h('label', { class: 'check' }, baseCb, h('span', { text: 'Temel çizgi' })),
        field(T('Referans (ppm)'), refIn), field(T('Gürültü katı'), snrIn), field(T('En küçük tepe (%)'), relIn),
        h('button', { type: 'button', class: 'btn ghost small', id: 'nr-run', text: 'İşle', onclick: guard(() => { run(); }) })),
      rawOut, rawPlot, peakBox,
      h('p', { class: 'pa-note', text: 'FID dosyası (JCAMP-DX ya da sütunlu metin) pencereleme, sıfır doldurma ve Fourier dönüşümünden geçirilir; faz ve temel çizgi düzeltilir. İşlenmiş spektrum dosyaları doğrudan okunur.' }));

    const verifyBox = h('div', { class: 'nr-body', hidden: true },
      h('div', { class: 'nr-row' }, field(T('Çekirdek'), nucSel), field(T('Kestirim kaynağı'), srcSel), field(T('Hoşgörü (ppm)'), tolIn),
        h('button', { type: 'button', class: 'btn ghost small', id: 'nr-verify', text: 'Doğrula', onclick: runVerify }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'nr-batch-run', text: 'Açık yapıları sırala', onclick: runBatch })),
      h('div', { class: 'nr-row' }, field(T('Ölçülen kaymalar'), obsTa), field(T('Kestirilen kaymalar'), predTa)),
      vOut, vBox, batchBox,
      h('p', { class: 'pa-note', text: 'Kural tabanlı kestirimin tipik sapması ¹H için ±0,3 ppm, ¹³C için ±4 ppm\'dir; değişken protonlar (OH, NH) geniş hoşgörüyle değerlendirilir. Kuantum perdeleme hesabı varsa kaymaları "elle girilen liste" olarak yapıştırabilirsiniz.' }));

    const tabs = { raw: rawBox, verify: verifyBox };
    const tabRow = h('div', { class: 'nr-top' });
    const tabBtn = (k, label) => h('button', { type: 'button', class: 'btn ghost small', 'data-tab': k, 'aria-pressed': String(S.tab === k), text: label, onclick: () => { S.tab = k; render(); } });

    function render() {
      tabRow.textContent = '';
      tabRow.append(tabBtn('raw', T('Ham veri')), tabBtn('verify', T('Doğrulama')));
      for (const [k, el] of Object.entries(tabs)) el.hidden = k !== S.tab;
      if (S.tab === 'raw') {
        peakBox.textContent = '';
        if (spec) {
          rawOut.textContent = [
            spec.meta.title || '',
            `${spec.n} ${T('nokta')}`,
            spec.meta.sf ? `${fmt(spec.meta.sf, 1)} MHz` : '',
            spec.meta.processed ? T('işlenmiş spektrum') : `ph0 ${fmt(spec.meta.ph0, 1)}° · ph1 ${fmt(spec.meta.ph1, 1)}°`,
            `${peaks.length} ${T('tepe')} · ${mults.length} ${T('çokluk')}`,
          ].filter(Boolean).join(' · ');
          drawRaw();
          peakBox.append(peakTable());
        } else {
          rawOut.textContent = T('Henüz veri yok: bir FID ya da spektrum dosyası açın.');
        }
      } else {
        tolIn.value = String(nucSel.value === '13C' ? 4 : 0.3);
        predTa.closest('.pa-field').hidden = srcSel.value !== 'elle';
      }
    }

    for (const el of [lbIn, zfSel, ph0In, ph1In, autoCb, baseCb, refIn]) el.addEventListener('change', () => { if (fid) guard(() => { run(); })(); });
    for (const el of [snrIn, relIn]) el.addEventListener('change', () => { if (spec) { analyze(); render(); } });
    nucSel.addEventListener('change', render);
    srcSel.addEventListener('change', render);

    dlg = h('dialog', { class: 'export-dialog nr-dialog', 'aria-labelledby': 'nr-title' },
      h('h2', { id: 'nr-title' }, h('span', { text: 'Ham spektrum ve doğrulama' }), ' ', h('small', { 'data-noi18n': true, text: o.title ? o.title() : '' })),
      tabRow, rawBox, verifyBox,
      h('div', { class: 'shot-actions' },
        h('button', { type: 'button', class: 'btn ghost small', id: 'nr-csv', text: 'CSV', onclick: () => o.save(`${csvText()}\n`, `${safe()}-nmr.csv`, 'text') }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'nr-sheet', text: 'Tabloya kaydet', onclick: toSheet }),
        h('span', { class: 'nw-space' }),
        h('button', { type: 'button', class: 'btn primary small', text: 'Kapat', onclick: () => dlg.close() })));
    dlg.addEventListener('close', () => { dlg.remove(); dlg = null; });
    doc.body.append(dlg);
    dlg.show();                        // kipsiz: üç boyutlu görünüm açık kalır
    if (o.observed) { obsTa.value = String(o.observed); nucSel.value = S.nucleus; }
    render();
    return dlg;
  }

  M3D.NmrCard = { open, };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.NmrCard;
})(typeof window !== 'undefined' ? window : globalThis);
