/*
 * İşler arası sonuç tablosu: bitmiş hesapların enerjisi, termokimyası, dipolü, sınır orbitalleri ve sanal frekansları
 * tek sıralanabilir tabloda. Göreli enerjiler yalnız karşılaştırılabilir hesaplar arasında verilir: aynı formül, yük,
 * yöntem ve çözücü (G için ayrıca aynı sıcaklık ve basınç); her kümenin en düşüğü sıfırdır.
 *
 *   rowOf(kayıt)                 → { id, title, formula, method, …, E, ZPE, E0, H, G, dip, homo, lumo, gap, nimag, low, s2 }
 *   rowFromState(liste satırı)   → sonuç dosyası okunmadan önceki özet
 *   relative(rows)               → rows (dE ve dG eklenir, Eₕ; tek başına kalan hesapta null)
 *   sortRows · filterRows · toCSV · toTSV
 *   open(env)                    → pencere
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const U = () => M3D.QMUnits;
  const V = () => M3D.CalcVib;
  const R = () => M3D.CalcResults;
  const en = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (tr, e) => (en() ? e : tr);
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

  /**
   * kind: 'text' · 'eh' (mutlak enerji, Eₕ) · 'rel' (seçilen birimde) · 'num'. csv: dosyadaki sütun adı; göreli
   * enerjilerde birim adın sonuna eklenir.
   */
  const COLUMNS = [
    { key: 'title', kind: 'text', label: 'Hesap', csv: 'hesap' },
    { key: 'formula', kind: 'text', label: 'Formül', csv: 'formul' },
    { key: 'method', kind: 'text', label: 'Yöntem', csv: 'yontem' },
    { key: 'solvent', kind: 'text', label: 'Çözücü', csv: 'cozucu' },
    { key: 'job', kind: 'text', label: 'İş türü', csv: 'is_turu' },
    { key: 'charge', kind: 'num', digits: 0, label: 'Yük', csv: 'yuk' },
    { key: 'mult', kind: 'num', digits: 0, label: 'Çokluk', csv: 'cokluk' },
    { key: 'E', kind: 'eh', digits: 6, label: 'E', csv: 'E_Eh', hint: 'Son adımın elektronik enerjisi' },
    { key: 'dE', kind: 'rel', digits: 2, label: 'ΔE', csv: 'dE', hint: 'Aynı formül, yük, yöntem ve çözücüdeki en düşük enerjili hesaba göre' },
    { key: 'ZPE', kind: 'rel', digits: 2, label: 'ZPE', csv: 'ZPE', hint: 'Sıfır nokta enerjisi' },
    { key: 'E0', kind: 'eh', digits: 6, label: 'E + ZPE', csv: 'E0K_Eh' },
    { key: 'H', kind: 'eh', digits: 6, label: 'H', csv: 'H_Eh', hint: 'Entalpi' },
    { key: 'G', kind: 'eh', digits: 6, label: 'G', csv: 'G_Eh', hint: 'Gibbs serbest enerjisi' },
    { key: 'dG', kind: 'rel', digits: 2, label: 'ΔG', csv: 'dG', hint: 'Aynı formül, yük, yöntem, çözücü, sıcaklık ve basınçtaki en düşük G değerine göre' },
    { key: 'dip', kind: 'num', digits: 3, unit: 'D', label: 'Dipol', csv: 'dipol_D' },
    { key: 'homo', kind: 'num', digits: 3, unit: 'eV', label: 'HOMO', csv: 'HOMO_eV' },
    { key: 'lumo', kind: 'num', digits: 3, unit: 'eV', label: 'LUMO', csv: 'LUMO_eV' },
    { key: 'gap', kind: 'num', digits: 3, unit: 'eV', label: 'HOMO–LUMO', csv: 'aralik_eV' },
    { key: 'nimag', kind: 'num', digits: 0, label: 'Sanal frekans', csv: 'sanal_frekans' },
    { key: 'low', kind: 'num', digits: 1, unit: 'cm⁻¹', label: 'En düşük frekans', csv: 'en_dusuk_frekans_cm-1' },
    { key: 's2', kind: 'num', digits: 4, label: '⟨S²⟩', csv: 'S2' },
    { key: 'sec', kind: 'time', label: 'Süre', csv: 'sure_s' },
    { key: 'at', kind: 'date', label: 'Bitiş', csv: 'bitis' },
  ];
  const UNITS = ['kcal/mol', 'kJ/mol', 'eV', 'Eh'];
  const unitText = (u) => (u === 'Eh' ? 'Eₕ' : u);

  /* ---------- satırlar ---------- */
  const secondsOf = (s) => { const a = Date.parse(s.startedAt || ''); const b = Date.parse(s.finishedAt || ''); return Number.isFinite(a) && Number.isFinite(b) && b >= a ? (b - a) / 1000 : null; };
  const baseRow = (s) => ({
    id: s.id, title: s.title || s.formula || s.id, formula: s.formula || '', method: s.label || '', solvent: '', job: R() ? R().jobLabel(s.jobType) || '' : s.jobType || '',
    charge: null, mult: null, E: null, ZPE: null, E0: null, H: null, G: null, T: null, P: null, dip: null, homo: null, lumo: null, gap: null, nimag: null, low: null, s2: null,
    sec: secondsOf(s), at: s.finishedAt || '', full: false,
  });

  function rowFromState(s) {
    const q = s.summary || {};
    const zpe = num(q.zpe);
    const E = num(q.energy);
    return { ...baseRow(s), method: q.label || s.label || '', solvent: q.solvent || '', E, ZPE: zpe, E0: zpe != null && E != null ? E + zpe : null, H: num(q.H), G: num(q.G), T: num(q.T), gap: num(q.gap), nimag: num(q.imaginary) };
  }

  function rowOf(rec) {
    if (!rec || !rec.state) return null;
    const s = rec.state;
    const steps = ((rec.result && rec.result.steps) || []).filter((x) => x && x.ok !== false);
    if (!steps.length) return rowFromState(s);
    const back = [...steps].reverse();
    const last = back.find((x) => x.energy && num(x.energy.total_Eh) != null) || back[0]; // enerjiyi veren son adım
    const fq = V() ? V().freqStep(rec.result) : null;
    const ok = fq && fq.ok !== false ? fq : null;
    const th = ok && ok.thermo ? ok.thermo : null;
    const orb = (back.find((x) => x.orbitals && Number.isFinite(x.orbitals.gap_eV)) || back.find((x) => x.orbitals) || {}).orbitals || {};
    const dp = back.find((x) => Array.isArray(x.dipole_D) && x.dipole_D.length === 3 && x.dipole_D.every(Number.isFinite));
    const f = ok && Array.isArray(ok.freqs_cm) ? ok.freqs_cm.filter(Number.isFinite) : null;
    const sv = last.solvent || (ok && ok.solvent) || null;
    const mol = (rec.job && rec.job.molecule) || {};
    const spin = (back.find((x) => x.s2 != null) || {}).s2;
    const E = num((last.energy || {}).total_Eh);
    return {
      ...baseRow(s),
      method: last.method_label || s.label || '',
      freqMethod: ok ? ok.method_label || last.method_label || '' : '',
      solvent: sv ? [sv.label || sv.model, sv.name].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(' · ') : '',
      charge: num(mol.charge) ?? 0, mult: num(mol.mult) ?? 1,
      E: E ?? (th ? num(th.E0) : null),
      ZPE: th ? num(th.ZPE) : null, E0: th ? num(th.E_0K) : null, H: th ? num(th.H) : null, G: th ? num(th.G) : null, T: th ? num(th.T) : null, P: th ? num(th.P_atm) : null,
      dip: dp ? Math.hypot(...dp.dipole_D) : null,
      homo: num(orb.homo_eV), lumo: num(orb.lumo_eV), gap: num(orb.gap_eV),
      nimag: ok ? (num(ok.imaginary) ?? (f ? f.filter((x) => x < 0).length : null)) : null,
      low: f && f.length ? Math.min(...f) : null,
      s2: num(spin && typeof spin === 'object' ? spin.value : spin), full: true,
    };
  }

  const eKey = (r) => [r.formula, r.charge, r.method, r.solvent].join('|');
  const gKey = (r) => [r.formula, r.charge, r.freqMethod || r.method, r.solvent, r.T, r.P].join('|');
  /** Karşılaştırılabilir kümelerde en düşüğe göre farklar. Tek üyeli kümede fark verilmez. */
  function relative(rows) {
    for (const [val, out, key] of [['E', 'dE', eKey], ['G', 'dG', gKey]]) {
      const min = new Map();
      for (const r of rows) {
        if (r[val] == null || !r.formula) continue;
        const k = key(r);
        const m = min.get(k) || { v: Infinity, n: 0 };
        min.set(k, { v: Math.min(m.v, r[val]), n: m.n + 1 });
      }
      for (const r of rows) { const m = r[val] == null || !r.formula ? null : min.get(key(r)); r[out] = m && m.n > 1 ? r[val] - m.v : null; }
    }
    return rows;
  }

  const col = (key) => COLUMNS.find((c) => c.key === key);
  /** Kararlı sıralama; boş değerler yönden bağımsız olarak sonda. */
  function sortRows(rows, key, dir = 1) {
    const text = ['text', 'date'].includes((col(key) || {}).kind);
    const none = (v) => v == null || v === '';
    return rows.map((r, i) => [r, i]).sort(([a, i], [b, j]) => {
      const x = a[key];
      const y = b[key];
      if (none(x) || none(y)) return none(x) && none(y) ? i - j : none(x) ? 1 : -1;
      const c = text ? String(x).localeCompare(String(y), 'tr', { numeric: true }) : x - y;
      return c ? c * dir : i - j;
    }).map((p) => p[0]);
  }
  /** Boşlukla ayrılan her sözcük hesap adında, formülde, yöntemde, çözücüde ya da iş türünde geçmeli. */
  function filterRows(rows, text) {
    const words = String(text || '').toLocaleLowerCase('tr').split(/\s+/).filter(Boolean);
    if (!words.length) return rows;
    return rows.filter((r) => { const t = [r.title, r.formula, r.method, r.solvent, r.job, r.id].join(' ').toLocaleLowerCase('tr'); return words.every((w) => t.includes(w)); });
  }

  const inUnit = (v, unit) => (v == null ? null : U().fromEh(v, unit));
  /** Hücrenin yuvarlanmış ham değeri (sayı ya da metin); boşsa ''. */
  function cellRaw(r, c, unit) {
    const v = r[c.key];
    if (v == null) return '';
    if (c.kind === 'rel') return +inUnit(v, unit).toFixed(6);
    if (c.kind === 'eh') return +v.toFixed(8);
    return c.kind === 'num' || c.kind === 'time' ? +v.toFixed(4) : v;
  }
  /** Hesap tablosu programları için: nokta ondalık, birimler başlıkta. */
  function toCSV(rows, unit = 'kcal/mol') {
    const q = (v) => { const t = v == null ? '' : String(v); return /[",\n;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const suffix = `_${unit.replace(/[^A-Za-z]+/g, '_')}`;
    const cols = [...COLUMNS, { key: 'T', kind: 'num', csv: 'T_K' }, { key: 'id', kind: 'text', csv: 'kimlik' }];
    return `${[cols.map((c) => c.csv + (c.kind === 'rel' ? suffix : '')), ...rows.map((r) => cols.map((c) => q(cellRaw(r, c, unit))))].map((l) => l.join(',')).join('\n')}\n`;
  }
  function cellText(r, c, unit) {
    const v = r[c.key];
    if (v == null || v === '') return '—';
    if (c.kind === 'text') return String(v);
    if (c.kind === 'rel') return U().fmt(inUnit(v, unit), unit === 'Eh' ? 6 : unit === 'eV' ? 4 : c.digits);
    if (c.kind === 'time') return U().duration(v);
    if (c.kind === 'date') { const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(en() ? 'en-GB' : 'tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    return U().fmt(v, c.digits);
  }
  const headText = (c, unit) => { const t = M3D.I18N && M3D.I18N.t ? M3D.I18N.t(c.label) : c.label; const u = c.kind === 'eh' ? 'Eₕ' : c.kind === 'rel' ? unitText(unit) : c.unit; return u ? `${t} (${u})` : t; };
  /** Pano: ekrandaki biçimiyle (dile göre ondalık im), sekmeyle ayrılmış. */
  function toTSV(rows, unit = 'kcal/mol') {
    return `${[COLUMNS.map((c) => headText(c, unit)), ...rows.map((r) => COLUMNS.map((c) => { const t = c.kind === 'time' ? (r.sec == null ? '' : U().fmt(r.sec, 0)) : cellText(r, c, unit); return t === '—' ? '' : t.replace(/[\t\n]+/g, ' '); }))].map((l) => l.join('\t')).join('\n')}\n`;
  }

  /* ---------- pencere ---------- */
  /**
   * env: { h, modal(sınıf, başlık), toast, save(veri, ad, tür), clipboard(metin), records: [liste satırı],
   *        load(id) → kayıt, cache: { has, get, set } (id → satır), openRec(id), unit }
   */
  function open(env) {
    const { h } = env;
    const all = new Map(env.records.map((s) => [s.id, env.cache.get(s.id) || rowFromState(s)]));
    if (!all.size) { env.toast(T('Bitmiş hesap yok.', 'There are no finished calculations.'), 'error'); return null; }
    const st = { key: 'at', dir: -1, text: '', unit: UNITS.includes(env.unit) ? env.unit : 'kcal/mol', closed: false };
    const m = env.modal('calc-table-dlg', 'Sonuç tablosu');
    const status = h('span', { class: 'muted calc-jt-status', role: 'status', 'aria-live': 'polite' });
    const wrap = h('div', { class: 'calc-jt-wrap', tabindex: '0', 'aria-label': 'Hesap sonuçları' });
    const visible = () => sortRows(filterRows(relative([...all.values()]), st.text), st.key, st.dir);

    /** En az bir hesapta değeri olan sütunlar. */
    const shown = () => COLUMNS.filter((c) => ['title', 'E', 'dE'].includes(c.key) || [...all.values()].some((r) => r[c.key] != null && r[c.key] !== '' && !(c.key === 'charge' && r.charge === 0) && !(c.key === 'mult' && r.mult === 1)));

    function paint() {
      const rows = visible();
      const used = shown();
      const top = wrap.scrollTop;
      const left = wrap.scrollLeft;
      const act = wrap.ownerDocument.activeElement; // pencere hesap ekranıyla birlikte başka belgede olabilir
      const focus = act && wrap.contains(act) ? act.dataset.col : null;
      wrap.textContent = '';
      wrap.append(h('table', { class: 'calc-table calc-jt' },
        h('thead', {}, h('tr', {}, used.map((c) => h('th', { scope: 'col', class: c.kind === 'text' ? null : 'num', 'aria-sort': st.key === c.key ? (st.dir > 0 ? 'ascending' : 'descending') : 'none' },
          h('button', { type: 'button', class: 'calc-jt-sort', 'data-col': c.key, 'data-noi18n': true, title: c.hint ? (M3D.I18N && M3D.I18N.t ? M3D.I18N.t(c.hint) : c.hint) : null, onclick: () => { if (st.key === c.key) st.dir = -st.dir; else { st.key = c.key; st.dir = c.key === 'at' ? -1 : 1; } paint(); } },
            headText(c, st.unit), h('span', { class: 'calc-jt-arrow', 'aria-hidden': 'true', text: st.key === c.key ? (st.dir > 0 ? '▲' : '▼') : '' })))))),
        h('tbody', {}, rows.map((r) => h('tr', { 'data-job': r.id }, used.map((c) => {
          if (c.key === 'title') return h('th', { scope: 'row' }, h('button', { type: 'button', class: 'link-btn', 'data-noi18n': true, title: T('Sonucu aç', 'Open the result'), text: r.title, onclick: () => { m.close(); env.openRec(r.id); } }));
          const warn = c.key === 'nimag' && r.nimag > 0;
          return h('td', { class: `${c.kind === 'text' ? '' : 'num'}${warn ? ' warn' : ''}${c.key === 'dE' && r.dE === 0 ? ' best' : ''}${c.key === 'dG' && r.dG === 0 ? ' best' : ''}`.trim() || null, 'data-noi18n': c.key === 'job' ? null : true, text: cellText(r, c, st.unit) });
        }))))));
      if (!rows.length) wrap.append(h('p', { class: 'muted', text: 'Süzgece uyan hesap yok.' }));
      if (st.done) status.textContent = rows.length < all.size ? T(`${rows.length} / ${all.size} hesap`, `${rows.length} of ${all.size} calculations`) : T(`${all.size} hesap`, `${all.size} calculations`);
      wrap.scrollTop = top;
      wrap.scrollLeft = left;
      if (focus) { const b = wrap.querySelector(`[data-col="${focus}"]`); if (b) b.focus({ preventScroll: true }); }
    }

    const search = h('input', { type: 'search', class: 'calc-input', placeholder: T('Ad, formül, yöntem…', 'Name, formula, method…'), 'aria-label': 'Hesapları süz', oninput: () => { st.text = search.value; paint(); } });
    const unit = h('select', { class: 'table-select', 'aria-label': 'Göreli enerji birimi', onchange: () => { st.unit = unit.value; paint(); } }, UNITS.map((u) => h('option', { value: u, text: unitText(u), selected: u === st.unit })));
    m.body.append(
      h('div', { class: 'calc-row calc-jt-ctl' }, search, h('label', { class: 'calc-unit' }, h('span', { text: 'Birim' }), ' ', unit), status),
      wrap,
      h('div', { class: 'calc-export' },
        h('button', { type: 'button', class: 'btn ghost small', text: 'CSV kaydet', onclick: () => env.save(toCSV(visible(), st.unit), 'sonuc-tablosu.csv', 'text') }),
        env.toTable ? h('button', { type: 'button', class: 'btn ghost small', id: 'calc-jt-save', text: 'Tabloya kaydet', title: 'Görünen satırları Tablo ekranında bir sayfaya yazar', onclick: () => {
          const cols = shown();
          env.toTable({ title: T('Sonuç tablosu', 'Results table'), head: cols.map((c) => headText(c, st.unit)), rows: visible().map((r) => cols.map((c) => cellRaw(r, c, st.unit))) });
        } }) : null,
        h('button', { type: 'button', class: 'btn ghost small', text: 'Tabloyu kopyala', onclick: async () => { try { await env.clipboard(toTSV(visible(), st.unit)); env.toast(T('Tablo panoya kopyalandı.', 'Table copied to the clipboard.')); } catch { env.toast(T('Kopyalanamadı.', 'Could not copy.'), 'error'); } } })),
      h('p', { class: 'calc-note muted', text: 'ΔE ve ΔG yalnız aynı formül, yük, yöntem ve çözücüyle yapılmış hesaplar arasında verilir; kümenin en düşüğü 0 alınır. Başlığa tıklamak sıralar, hesap adına tıklamak sonucu açar.' }));
    m.dlg.addEventListener('close', () => { st.closed = true; });
    m.open();
    paint();

    /** Ayrıntılar (dipol, orbitaller, yük) sonuç dosyasından; dört hesap birden okunur. */
    const ready = (async () => {
      const todo = env.records.filter((s) => !env.cache.has(s.id));
      let done = 0;
      let drawn = Date.now();
      const next = async () => {
        while (todo.length && !st.closed) {
          const s = todo.shift();
          const rec = await env.load(s.id).catch(() => null);
          const r = rec ? rowOf(rec) : null;
          if (r) { env.cache.set(s.id, r); all.set(s.id, r); }
          done += 1;
          if (st.closed) return;
          status.textContent = todo.length ? T(`Okunuyor: ${done}/${done + todo.length}`, `Reading: ${done}/${done + todo.length}`) : '';
          if (Date.now() - drawn > 300) { drawn = Date.now(); paint(); }
        }
      };
      await Promise.all([next(), next(), next(), next()]);
      if (st.closed) return;
      st.done = true;
      paint();
    })();
    return { ...m, ready, rows: visible, state: st };
  }

  M3D.CalcTable = { COLUMNS, UNITS, rowOf, rowFromState, relative, sortRows, filterRows, toCSV, toTSV, open };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcTable;
})(typeof window !== 'undefined' ? window : globalThis);
