/*
 * "pKa ve tautomer" penceresi: iyonlaşabilir merkezleri bulur, pKa değerlerini kestirir,
 * pH'a göre yük ve mikro-tür dağılımını çizer, tautomerleri sayıp sıralar.
 * Hesap: js/pka.js ve js/tautomer.js (saf), grafik js/plot.js.
 *
 *   M3D.PkaCard.open({ mol, title, logP, openText, toast, save, sheet, safe })
 *     mol() → mol dosyası metni · openText(ad, metin) → yapıyı sahnede açar
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const en = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (tr) => (en() && M3D.I18N ? M3D.I18N.t(tr) : tr);
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const fmt = (v, d = 2) => (fin(v) ? (M3D.Plot ? M3D.Plot.fmtNum(v, d) : v.toFixed(d)) : '—');
  const pct = (v) => (M3D.I18N && M3D.I18N.lang === 'en' ? `${fmt(100 * v, 1)}%` : `%${fmt(100 * v, 1)}`);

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
    const P = M3D.Pka;
    const TA = M3D.Tautomer;
    if (!P || !TA) { o.toast(T('Bu araç bu ortamda yok.'), 'error'); return null; }

    const S = { tab: 'ion', pH: 7.4, carbon: false, from: 0, to: 14 };
    let g = null; let sites = []; let fail = ''; let tauts = []; let ranked = [];

    function build() {
      fail = ''; g = null; sites = []; tauts = []; ranked = [];
      let text = '';
      try { text = o.mol ? o.mol() : ''; } catch (e) { text = ''; }
      if (!text || !/M {2}END/.test(text)) { fail = 'Bu araç için yapının bağ bilgisi gerekir: molekülü 3B olarak açın.'; return; }
      try { g = P.graph(text); } catch (e) { fail = `Yapı okunamadı: ${e.message || e}`; return; }
      if (g.atoms.length > 300) { fail = 'Bu araç küçük moleküller içindir (en çok 300 atom).'; return; }
      try { sites = P.sites(g); } catch (e) { fail = `Merkezler bulunamadı: ${e.message || e}`; return; }
      try {
        tauts = TA.enumerate({ atoms: g.atoms, bonds: g.bonds }, { max: 24, carbon: S.carbon });
        ranked = TA.rank(tauts);
      } catch (e) { tauts = []; ranked = []; }
    }

    /* ---------- pKa sekmesi ---------- */
    function sitesTable() {
      const tb = h('tbody', { 'data-noi18n': true });
      sites.forEach((s) => tb.append(h('tr', { 'data-site': String(s.i + 1) },
        h('td', { text: s.label.split(' · ')[0] }),
        h('td', { text: T(s.kind === 'asit' ? 'asit' : 'baz') }),
        h('td', { text: T(s.group) }),
        h('td', { class: 'num', text: fmt(s.pka, 2) }),
        h('td', { class: 'num', text: fmt(s.base, 2) }),
        h('td', { class: 'num', text: fmt(s.base - s.pka, 2) }),
        h('td', { text: s.model, 'data-noi18n': true }),
        h('td', { class: 'num', text: pct(P.fraction(s, S.pH)) }))));
      return h('table', { class: 'shape-table', id: 'pka-sites' },
        h('thead', {}, h('tr', {},
          h('th', { text: 'İyonlaşan merkez' }), h('th', { text: 'Tür' }), h('th', { text: 'Grup' }),
          h('th', { class: 'num', text: 'pKa' }), h('th', { class: 'num', text: 'Temel değer' }),
          h('th', { class: 'num', text: 'Sübstitüent kayması', title: 'Komşu grupların temel değerden kaydırdığı miktar' }),
          h('th', { text: 'Model' }), h('th', { class: 'num', text: 'İyonlaşmış pay', title: 'Seçili pH değerinde iyonlaşmış pay' }))), tb);
    }

    function summary() {
      if (!sites.length) return T('İyonlaşabilir merkez bulunamadı: bu yapı seçili pH aralığında yük değiştirmez.');
      const q = P.netCharge(sites, S.pH);
      const dom = P.dominant(sites, S.pH);
      const pi = P.pI(sites);
      const parts = [`${T('ortalama yük')} ${fmt(q, 2)}`, `${T('baskın tür')} ${dom ? T(dom.label) : '—'} (${pct(dom ? dom.f : 0)})`];
      if (pi != null) parts.push(`${T('izoelektrik nokta')} ${fmt(pi, 2)}`);
      const lp = o.logP ? o.logP() : null;
      if (fin(lp)) parts.push(`logD(${fmt(S.pH, 1)}) ${fmt(P.logD(lp, sites, S.pH), 2)}`);
      return `pH ${fmt(S.pH, 1)}: ${parts.join(' · ')}`;
    }

    function drawPlot(box) {
      if (!M3D.Plot || !sites.length) return;
      const c = P.curve(sites, { from: S.from, to: S.to, step: 0.1 });
      const series = c.species.map((sp) => ({ name: `${T('yük')} ${T(sp.name)}`, x: c.pH, y: sp.f.map((v) => 100 * v), markers: false }));
      M3D.Plot.create(box, { xLabel: 'pH', yLabel: T('tür payı (%)'), series, yMin: 0, yMax: 100, key: 'pka-tur', ariaLabel: T('pH dağılım grafiği') });
    }

    /* ---------- Mikro-tür sekmesi ---------- */
    function microBox() {
      const list = P.micro(sites, S.pH).filter((m) => m.f > 0.0005).slice(0, 16);
      const box = h('div', { class: 'pka-bars', id: 'pka-micro' });
      if (!list.length) { box.append(h('p', { class: 'calc-note', text: T('Gösterilecek mikro-tür yok.') })); return box; }
      for (const m of list) {
        box.append(h('div', { class: 'pka-bar', 'data-noi18n': true },
          h('span', { class: 'pka-bar-l', text: T(m.label), title: T(m.label) }),
          h('span', { class: 'pka-bar-t' }, h('i', { style: `width:${Math.max(1, 100 * m.f).toFixed(1)}%` })),
          h('span', { class: 'pka-bar-v', text: pct(m.f) }),
          h('span', { class: 'pka-bar-q', text: m.q > 0 ? `+${m.q}` : String(m.q) })));
      }
      return box;
    }

    /* ---------- Tautomer sekmesi ---------- */
    function tautBox() {
      const box = h('div', { class: 'pka-taut', id: 'pka-taut' });
      if (!ranked.length) { box.append(h('p', { class: 'calc-note', text: T('Tautomer bulunamadı.') })); return box; }
      const tb = h('tbody', { 'data-noi18n': true });
      ranked.slice(0, 16).forEach((t, i) => {
        const terms = Object.entries(t.score.terms).map(([k, v]) => `${T(k)} ${fmt(v, 1)}`).join(', ') || '—';
        tb.append(h('tr', { 'data-taut': String(i + 1) },
          h('td', { class: 'num', text: String(i + 1) }),
          h('td', { text: t.moves.length ? t.moves.map((m) => `${g.atoms[m.from].el}${m.from + 1}→${g.atoms[m.to].el}${m.to + 1}`).join(', ') : T('girdi yapısı') }),
          h('td', { class: 'num', text: fmt(t.rel, 1) }),
          h('td', { class: 'num', text: pct(t.weight) }),
          h('td', { text: terms, title: terms })));
      });
      box.append(h('table', { class: 'shape-table', id: 'pka-taut-table' },
        h('thead', {}, h('tr', {}, h('th', { text: 'No' }), h('th', { text: 'Proton göçü' }),
          h('th', { class: 'num', text: 'Bağıl (kcal/mol)' }), h('th', { class: 'num', text: 'Pay' }), h('th', { text: 'Katkılar' }))), tb));
      return box;
    }

    /* ---------- Termodinamik döngü ---------- */
    const gAH = h('input', { type: 'number', step: 'any', id: 'pka-gah', class: 'num-input', placeholder: '−76.4' });
    const gA = h('input', { type: 'number', step: 'any', id: 'pka-ga', class: 'num-input', placeholder: '−75.9' });
    const refG1 = h('input', { type: 'number', step: 'any', id: 'pka-ref-gah', class: 'num-input' });
    const refG2 = h('input', { type: 'number', step: 'any', id: 'pka-ref-ga', class: 'num-input' });
    const refPka = h('input', { type: 'number', step: 'any', id: 'pka-ref-pka', class: 'num-input', placeholder: '4,76' });
    const cycleOut = h('p', { class: 'calc-note', id: 'pka-cycle-out', 'data-noi18n': true });
    function runCycle() {
      const v = (el2) => (el2.value === '' ? NaN : Number(el2.value));
      try {
        const ref = fin(v(refG1)) && fin(v(refG2)) && fin(v(refPka)) ? { gAH: v(refG1), gA: v(refG2), pka: v(refPka) } : null;
        const r = P.cyclePka({ gAH: v(gAH), gA: v(gA), ref });
        cycleOut.textContent = `pKa = ${fmt(r.pka, 2)} · ΔG = ${fmt(r.dG, 1)} kcal/mol · ${T(r.mode)}`;
      } catch (e) {
        cycleOut.textContent = T(String(e.message || e));
      }
    }

    /* ---------- Pencere ---------- */
    const body = h('div', { class: 'pka-body' });
    const note = h('p', { class: 'calc-note', id: 'pka-note', 'data-noi18n': true });
    const phInput = h('input', { type: 'number', id: 'pka-ph', class: 'num-input', step: '0.1', min: '-2', max: '18', value: String(S.pH), onchange: (e) => { const v = Number(e.target.value); if (fin(v)) { S.pH = Math.min(18, Math.max(-2, v)); render(); } } });
    const carbonCb = h('input', { type: 'checkbox', id: 'pka-carbon', checked: S.carbon, onchange: (e) => { S.carbon = e.target.checked; build(); render(); } });

    /** Seçili merkezin eşlenik türünü (anyon ya da katyon) sahnede açar. */
    function openIon() {
      if (!sites.length) { o.toast(T('İyonlaşabilir merkez bulunamadı: bu yapı seçili pH aralığında yük değiştirmez.'), 'error'); return; }
      const sel = doc.querySelector('#pka-site');
      const s = sites[Math.max(0, Math.min(sites.length - 1, sel ? Number(sel.value) : 0))];
      try {
        const ion = P.ionize(g, s);
        const name = `${o.title ? o.title() : 'molekül'} · ${T(s.kind === 'asit' ? 'eşlenik baz' : 'eşlenik asit')} (${s.label.split(' · ')[0]})`;
        if (!o.openText) { o.toast(T('Yapı açılamadı.'), 'error'); return; }
        o.openText(`${o.safe ? o.safe() : 'molekul'}-${s.kind === 'asit' ? 'anyon' : 'katyon'}.mol`, TA.toMolblock(ion, name));
      } catch (e) { o.toast(String((e && e.message) || e), 'error'); }
    }

    function render() {
      body.textContent = '';
      if (fail) { note.textContent = T(fail); body.append(h('p', { class: 'calc-note', text: T(fail) })); return; }
      if (S.tab === 'ion') {
        const plotBox = h('div', { class: 'pka-plot', id: 'pka-plot' });
        body.append(h('p', { class: 'calc-note', id: 'pka-summary', 'data-noi18n': true, text: summary() }));
        body.append(h('div', { class: 'pka-tablewrap' }, sitesTable()));
        body.append(h('div', { class: 'pka-ion' },
          h('label', { class: 'pa-field' }, h('span', { text: 'Merkez' }),
            h('select', { id: 'pka-site' }, sites.map((s, i) => h('option', { value: String(i), text: `${s.label.split(' · ')[0]} · ${T(s.group)} · pKa ${fmt(s.pka, 2)}`, 'data-noi18n': true })))),
          h('button', { type: 'button', class: 'btn ghost small', id: 'pka-open-ion', title: 'Seçili merkezin protonu alınmış (ya da eklenmiş) yapısını açar: termodinamik döngü için ikinci hesap bu yapıyla kurulur', text: 'Eşlenik türü aç', onclick: openIon })));
        body.append(plotBox);
        body.append(h('details', { class: 'pka-cycle', id: 'pka-cycle' },
          h('summary', { text: 'Kuantum kimyası termodinamik döngüsü' }),
          h('p', { class: 'calc-note', text: 'Çözücülü serbest enerjileri Hartree cinsinden girin: nötr asit ve eşlenik baz. Kıyas asidi verilirse bağıl döngü kullanılır; bu, çözünme enerjisindeki dizgesel hatayı büyük ölçüde götürür.' }),
          h('div', { class: 'pka-cycle-grid' },
            h('label', { class: 'pa-field' }, h('span', { text: 'G(AH)' }), gAH),
            h('label', { class: 'pa-field' }, h('span', { text: 'G(A⁻)' }), gA),
            h('label', { class: 'pa-field' }, h('span', { text: 'Kıyas G(AH)' }), refG1),
            h('label', { class: 'pa-field' }, h('span', { text: 'Kıyas G(A⁻)' }), refG2),
            h('label', { class: 'pa-field' }, h('span', { text: 'Kıyas pKa' }), refPka),
            h('button', { type: 'button', class: 'btn ghost small', id: 'pka-cycle-run', text: 'Hesapla', onclick: runCycle })),
          cycleOut));
        drawPlot(plotBox);
        note.textContent = T('Kestirim kural tabanlıdır (grup temel değeri + komşu grupların kaydırması); tipik sapma bir pKa biriminin altındadır. Kesin değer için termodinamik döngüyü kullanın.');
      } else if (S.tab === 'micro') {
        body.append(h('p', { class: 'calc-note', id: 'pka-summary', 'data-noi18n': true, text: summary() }), microBox());
        note.textContent = T('Mikro-türler merkezlerin birbirinden bağımsız iyonlaştığı varsayımıyla hesaplanır; yakın merkezlerde gerçek dağılım biraz farklı olur.');
      } else {
        body.append(tautBox());
        note.textContent = T('Sıralama kural tabanlıdır: aromatiklik, karbonil, amit ve iç hidrojen bağı katkıları toplanır. Kesin sıra için tautomerleri hesaba verin.');
      }
    }

    const tabBtn = (key, label) => h('button', { type: 'button', class: `btn ghost small${S.tab === key ? ' on' : ''}`, 'data-tab': key, text: label, onclick: () => { S.tab = key; for (const b of dlg.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === key); render(); } });

    const csvText = () => {
      if (S.tab === 'taut') return ['no,bagil_kcal,pay,gocler'].concat(ranked.map((t, i) => [i + 1, t.rel, t.weight, t.moves.map((m) => `${m.from + 1}>${m.to + 1}`).join(' ')].join(','))).join('\n');
      if (S.tab === 'micro') return ['tur,yuk,pay'].concat(P.micro(sites, S.pH).map((m) => [m.label, m.q, m.f].join(','))).join('\n');
      const c = P.curve(sites, { from: S.from, to: S.to, step: 0.1 });
      return [['pH', 'ortalama_yuk'].concat(c.species.map((sp) => `pay_${sp.name}`)).join(',')]
        .concat(c.pH.map((p, i) => [p, c.charge[i]].concat(c.species.map((sp) => sp.f[i])).join(','))).join('\n');
    };

    function toSheet() {
      const name = o.title ? o.title() : 'molekül';
      if (S.tab === 'taut') {
        o.sheet({ origin: `tautomer|${name}`, name: T('Tautomerler'), head: [T('No'), T('Proton göçü'), T('Bağıl (kcal/mol)'), T('Pay')],
          rows: ranked.map((t, i) => [i + 1, t.moves.map((m) => `${m.from + 1}→${m.to + 1}`).join(', '), t.rel, t.weight]) });
        return;
      }
      if (S.tab === 'micro') {
        o.sheet({ origin: `mikrotur|${name}`, name: `${T('Mikro-türler')} · pH ${fmt(S.pH, 1)}`, head: [T('Tür'), T('Yük'), T('Pay')],
          rows: P.micro(sites, S.pH).map((m) => [m.label, m.q, m.f]) });
        return;
      }
      o.sheet({ origin: `pka|${name}`, name: T('pKa merkezleri'), head: [T('İyonlaşan merkez'), T('Tür'), T('Grup'), 'pKa', T('Temel değer'), T('Sübstitüent kayması'), T('Model')],
        rows: sites.map((s) => [s.label.split(' · ')[0], T(s.kind), T(s.group), s.pka, s.base, Math.round((s.base - s.pka) * 100) / 100, s.model]) });
    }

    function openDominant() {
      if (!ranked.length) return;
      const best = ranked[0];
      if (!best.moves.length) { o.toast(T('Baskın tautomer zaten açık olan yapıdır.')); return; }
      const name = `${o.title ? o.title() : 'molekül'} · ${T('baskın tautomer')}`;
      if (o.openText) o.openText(`${o.safe ? o.safe() : 'molekul'}-tautomer.mol`, TA.toMolblock(best, name));
      else o.toast(T('Yapı açılamadı.'), 'error');
    }

    dlg = h('dialog', { class: 'export-dialog pka-dialog', 'aria-labelledby': 'pka-title' },
      h('h2', { id: 'pka-title' }, h('span', { text: 'pKa ve tautomer' }), ' ', h('small', { 'data-noi18n': true, text: o.title ? o.title() : '' })),
      h('div', { class: 'pka-top' },
        h('label', { class: 'pa-field' }, h('span', { text: 'pH' }), phInput),
        h('label', { class: 'check', title: 'Karbon–hidrojen göçlerini de say (keto–enol); kapalıyken yalnız hetero atomlar arası göçler sayılır' }, carbonCb, h('span', { text: 'Keto–enol' })),
        h('span', { class: 'nw-space' }),
        tabBtn('ion', T('pKa ve iyonlaşma')), tabBtn('micro', T('Mikro-türler')), tabBtn('taut', T('Tautomerler'))),
      body, note,
      h('div', { class: 'shot-actions' },
        h('button', { type: 'button', class: 'btn ghost small', id: 'pka-open-taut', text: 'Baskın tautomeri aç', onclick: openDominant }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'pka-csv', text: 'CSV', onclick: () => o.save(`${csvText()}\n`, `${o.safe ? o.safe() : 'molekul'}-pka.csv`, 'text') }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'pka-sheet', text: 'Tabloya kaydet', onclick: toSheet }),
        h('span', { class: 'nw-space' }),
        h('button', { type: 'button', class: 'btn primary small', text: 'Kapat', onclick: () => dlg.close() })));
    dlg.addEventListener('close', () => { dlg.remove(); dlg = null; });
    doc.body.append(dlg);
    dlg.show();                        // kipsiz: üç boyutlu görünüm açık kalır
    build();
    render();
    return dlg;
  }

  M3D.PkaCard = { open };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.PkaCard;
})(typeof window !== 'undefined' ? window : globalThis);
