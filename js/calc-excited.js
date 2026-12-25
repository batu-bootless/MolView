/*
 * Uyarılmış durumlar: kurulum alanları, adım seçenekleri, doğrulama, maliyet; sonuç sekmesi (durum tablosu,
 * UV-Vis ve ECD spektrumları, doğal geçiş orbitalleri, fark ve geçiş yoğunluğu, uyarılmış durum iyileştirmesi).
 *
 * Spektrum formülleri (Gauss çizgisi, σ: 1/e yarı genişliği, eV):
 *   ε(E)  = 1,3062974·10⁸ · Σ fᵢ / σ̃ · exp(−((Ẽ − Ẽᵢ)/σ̃)²)    [L mol⁻¹ cm⁻¹; Ẽ, σ̃ cm⁻¹]
 *   Δε(E) = 1 / (22,96 · √π · σ) · Σ Eᵢ Rᵢ · exp(−((E − Eᵢ)/σ)²)   [L mol⁻¹ cm⁻¹; E, σ eV; R 10⁻⁴⁰ cgs]
 * (Stephens ve Harada, Chirality 2010, 22, 229.)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const U = () => M3D.QMUnits || (typeof require === 'function' ? require('./qm-units.js') : null);
  const CR = () => M3D.CalcCorr || (typeof require === 'function' ? require('./calc-corr.js') : null);
  const SP = () => M3D.Spectrum || (typeof require === 'function' ? require('./spectrum.js') : null);
  const T = (tr, en) => (M3D.I18N && M3D.I18N.lang === 'en' ? en : tr);

  const EV_CM = 8065.543937;
  const HC_EV_NM = 1239.84198;
  const UV_K = 1.3062974e8;
  const ECD_K = 22.96;
  const CORR = new Set(['eom-ccsd', 'adc2', 'adc3']);

  const KINDS = [
    { key: 'auto', label: 'Kendiliğinden (TDDFT; HF\'de TDHF)' },
    { key: 'tda', label: 'TDA (HF\'de CIS)', desc: 'Tamm–Dancoff yaklaşımı: daha kararlı, üçlü durumlarda önerilir' },
    { key: 'tddft', label: 'TDDFT (HF\'de TDHF)', desc: 'Tam doğrusal yanıt (RPA); osilatör şiddetleri daha doğru' },
    { key: 'eom-ccsd', label: 'EOM-CCSD', desc: 'Hareket denklemi çiftli kümeler; küçük moleküllerde yüksek doğruluk (HF referansı)' },
    { key: 'adc2', label: 'ADC(2)', desc: 'Cebirsel diyagramatik yapı, ikinci derece (HF referansı)' },
    { key: 'adc3', label: 'ADC(3)', desc: 'Üçüncü derece (HF referansı)' },
  ];
  const KIND = Object.fromEntries(KINDS.map((k) => [k.key, k]));
  const TARGETS = [
    { key: 'vertical', label: 'Dikey uyarılmalar (soğurma)' },
    { key: 'opt', label: 'Uyarılmış durum iyileştirmesi (emisyon)' },
    { key: 'meci', label: 'Konik kesişim (en düşük enerjili kesişim)' },
  ];

  function defaults() {
    return { tdKind: 'auto', tdStates: 10, tdSpin: 'singlet', tdNto: 5, tdDensity: '', tdTarget: 'vertical', tdOptRoot: 1, tdMeci: '1 2', tdGrid: 'medium', tdSoc: false };
  }
  const SETUP_KEYS = Object.keys(defaults());
  const STRUCTURE_KEYS = ['tdDensity', 'tdMeci'];
  const clampI = (v, a, b, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : def; };

  /** "1 2, 4" → [1, 2, 4] (1 tabanlı; yinelenen atılır). Geçersiz öğede {error}. */
  function parseStates(text, lo = 1, hi = 50) {
    const out = [];
    const s = String(text == null ? '' : text).trim();
    if (!s) return { list: out };
    for (const tok of s.split(/[\s,;]+/)) {
      if (!/^\d+$/.test(tok)) return { list: out, error: `Geçersiz durum numarası: ${tok}` };
      const n = Number(tok);
      if (n < lo || n > hi) return { list: out, error: `${n}. durum yok (${lo}–${hi})` };
      if (!out.includes(n)) out.push(n);
    }
    return { list: out };
  }

  const isCorr = (k) => CORR.has(k);
  const stateLimit = (k) => (isCorr(k) ? 10 : 50);

  /** Adım seçenekleri (calc-setup optionsOf bunlarla birleştirir). */
  function stepOptions(model, type) {
    if (type !== 'td') return {};
    const m = { ...defaults(), ...model };
    const kind = KIND[m.tdKind] ? m.tdKind : 'auto';
    const o = { kind, nstates: clampI(m.tdStates, 1, stateLimit(kind), 10), spin: ['singlet', 'triplet', 'both'].includes(m.tdSpin) ? m.tdSpin : 'singlet' };
    if (!isCorr(kind)) {
      o.nto_states = clampI(m.tdNto, 0, Math.min(10, o.nstates), 5);
      const d = parseStates(m.tdDensity, 1, o.nstates);
      if (!d.error && d.list.length) o.density_states = d.list.slice(0, 6);
      if (o.nto_states || o.density_states) o.cube_grid = ['coarse', 'medium', 'fine'].includes(m.tdGrid) ? m.tdGrid : 'medium';
      if (m.tdTarget === 'opt') o.opt_root = clampI(m.tdOptRoot, 1, o.nstates, 1);
      if (m.tdTarget === 'meci') {
        const p = parseStates(m.tdMeci, 0, o.nstates);
        if (!p.error && p.list.length === 2) o.meci = p.list.slice().sort((a, b) => a - b);
      }
      if (m.tdTarget !== 'vertical') {
        o.convergence = model.convergence || 'normal';
        o.maxcycles = clampI(model.maxcycles, 1, 500, 100);
      }
      if (m.tdSoc) Object.assign(o, { soc: true, kind: 'tda', spin: 'both' });
    }
    return o;
  }

  function validate(model, mol) {
    const errors = [];
    const warnings = [];
    if (model.jobType !== 'td') return { errors, warnings };
    const m = { ...defaults(), ...model };
    const kind = KIND[m.tdKind] ? m.tdKind : 'auto';
    const lim = stateLimit(kind);
    const n = Number(m.tdStates);
    if (!Number.isInteger(n) || n < 1 || n > lim) errors.push({ code: 'E_INPUT', msg: `Durum sayısı 1–${lim} olmalı` });
    const openShell = Number(model.mult) > 1;
    const solv = model.solvent && model.solvent.model && model.solvent.model !== 'none';
    if (isCorr(kind)) {
      if (model.method !== 'hf') errors.push({ code: 'E_UNSUP', msg: `${KIND[kind].label} Hartree–Fock referansı gerektirir`, fix: { method: 'hf' } });
      if (kind === 'eom-ccsd' && openShell) errors.push({ code: 'E_UNSUP', msg: 'EOM-CCSD yalnız kapalı kabukta sunulur; açık kabukta ADC(2) ya da TDA seçin' });
      if (kind !== 'eom-ccsd' && m.tdSpin === 'triplet' && !openShell) errors.push({ code: 'E_UNSUP', msg: 'ADC ile üçlü durumlar ayrıca hesaplanmaz; TDA, TDDFT ya da EOM-CCSD seçin' });
      if (solv) warnings.push({ code: 'W_TD_SOLV', msg: `${KIND[kind].label} uyarılmaları çözücüsüz (gaz fazı) verilir` });
      if (m.tdTarget !== 'vertical') errors.push({ code: 'E_UNSUP', msg: 'Uyarılmış durum iyileştirmesi ve konik kesişim yalnız TDA ve TDDFT ile yapılır' });
    } else {
      const d = parseStates(m.tdDensity, 1, Number.isInteger(n) ? n : 50);
      if (d.error) errors.push({ code: 'E_INPUT', msg: `Yoğunluk küpleri: ${d.error}` });
      else if (d.list.length > 6) warnings.push({ code: 'W_TD_CUBES', msg: 'En çok 6 durumun yoğunluk küpü yazılır' });
      if (openShell && m.tdSpin !== 'singlet') warnings.push({ code: 'W_TD_SPIN', msg: 'Açık kabukta durumlar spin karışık hesaplanır; tekli/üçlü seçimi uygulanmaz' });
      if (m.tdTarget !== 'vertical') {
        if (openShell) errors.push({ code: 'E_UNSUP', msg: 'Uyarılmış durum iyileştirmesi kapalı kabukta sunulur' });
        if (solv) errors.push({ code: 'E_UNSUP', msg: 'Çözücüde uyarılmış durum iyileştirmesi yok: iyileştirmeyi gaz fazında yapın', fix: { solvent: 'none' } });
        if (mol && mol.atoms && mol.atoms.length < 2) errors.push({ code: 'E_INPUT', msg: 'İyileştirme için en az 2 atom gerekir' });
      }
      if (m.tdTarget === 'opt') {
        const r = Number(m.tdOptRoot);
        if (!Number.isInteger(r) || r < 1 || (Number.isInteger(n) && r > n)) errors.push({ code: 'E_INPUT', msg: `İyileştirilecek durum 1–${Number.isInteger(n) ? n : lim} olmalı` });
      }
      if (m.tdTarget === 'meci') {
        const p = parseStates(m.tdMeci, 0, Number.isInteger(n) ? n : 50);
        if (p.error) errors.push({ code: 'E_INPUT', msg: `Konik kesişim: ${p.error}` });
        else if (p.list.length !== 2) errors.push({ code: 'E_INPUT', msg: 'Konik kesişim için iki farklı durum yazın (0 = taban durum), ör. "1 2"' });
        else if (p.list.includes(0)) warnings.push({ code: 'W_MECI_S0', msg: 'Taban durumla kesişim doğrusal yanıt yöntemlerinde yaklaşık topolojidedir' });
      }
      if (m.tdSoc) {
        if (kind === 'tddft') errors.push({ code: 'E_UNSUP', msg: 'Spin–yörünge eşleşmesi TDA (HF ile CIS) durumlarıyla hesaplanır', fix: { tdKind: 'tda' } });
        if (openShell || model.ref === 'u' || model.ref === 'ro') errors.push({ code: 'E_UNSUP', msg: 'Spin–yörünge eşleşmesi kapalı kabuk (kısıtlı) referans ister', fix: { ref: 'auto' } });
        const info = model.basis && mol && mol.atoms && CR() ? CR().basisInfo(model, mol.atoms.map((a) => a[0])) : null;
        if (info && info.ecp) errors.push({ code: 'E_BASIS', msg: 'Spin–yörünge eşleşmesi bütün elektronlu bir temel set ister; seçilen set ağır elementlerde çekirdek potansiyeli kullanıyor', fix: { basis: 'x2c-svpall' } });
        if (Number(n) < 3) warnings.push({ code: 'W_TD_SOC', msg: 'Fosforesans ömrü ara durumlar üzerinden toplanır; en az 5–10 durum önerilir' });
      }
      if (m.tdSpin === 'triplet' && kind !== 'tda' && model.method === 'dft') warnings.push({ code: 'W_TD_TRIPLET', msg: 'Üçlü durumlar için TDA daha kararlıdır (tam yanıtta üçlü kararsızlık görülebilir)' });
    }
    if (model.method === 'dft' && ['b3lyp', 'pbe0', 'pbe', 'blyp', 'bp86'].includes(String(model.xc || '').toLowerCase()) && !isCorr(kind)) {
      warnings.push({ code: 'W_TD_CT', msg: 'Yük aktarımı ve Rydberg durumları için aralık ayrımlı fonksiyonel (CAM-B3LYP, ωB97X-D) önerilir' });
    }
    if (/^(sto-3g|3-21g)$/i.test(String(model.basis || ''))) warnings.push({ code: 'W_TD_BASIS', msg: 'Uyarılmış durumlar için küçük temel set: uyarılma enerjileri belirgin yüksek çıkar' });
    return { errors, warnings };
  }

  /** Tahmini süre (sn); sp: bir enerji, grad: bir gradyan. */
  function cost(model, natoms, { grad, sp }) {
    if (model.jobType !== 'td') return 0;
    const m = { ...defaults(), ...model };
    const kind = KIND[m.tdKind] ? m.tdKind : 'auto';
    const n = clampI(m.tdStates, 1, stateLimit(kind), 10);
    const spins = m.tdSpin === 'both' || m.tdSoc ? 2 : 1;
    let t;
    if (kind === 'eom-ccsd') t = sp * (12 + 6 * n) * spins;
    else if (isCorr(kind)) t = sp * (kind === 'adc3' ? 8 : 3) * (1 + 0.3 * n);
    else t = sp * (1.5 + 0.1 * n) * (kind === 'tda' ? 0.8 : 1) * (spins > 1 ? 1.6 : 1);
    if (!isCorr(kind) && m.tdTarget !== 'vertical') {
      const cycles = Math.min(clampI(model.maxcycles, 1, 500, 100), 6 + Math.round(Math.sqrt(natoms)));
      t += cycles * (grad * 1.35 + sp * (2 + 0.1 * n)) * (m.tdTarget === 'meci' ? 1.8 : 1);
    }
    return t;
  }

  /** Şablondan gelen ayarları süzer (yapıya özgü alanlar dışında). */
  function sanitize(s, setup) {
    const d = defaults();
    if (KIND[s.tdKind]) setup.tdKind = s.tdKind;
    if (['singlet', 'triplet', 'both'].includes(s.tdSpin)) setup.tdSpin = s.tdSpin;
    if (TARGETS.some((t) => t.key === s.tdTarget)) setup.tdTarget = s.tdTarget;
    if (['coarse', 'medium', 'fine'].includes(s.tdGrid)) setup.tdGrid = s.tdGrid;
    if (typeof s.tdSoc === 'boolean') setup.tdSoc = s.tdSoc;
    for (const k of ['tdStates', 'tdNto', 'tdOptRoot']) if (Number.isFinite(s[k])) setup[k] = clampI(s[k], k === 'tdNto' ? 0 : 1, 50, d[k]);
    return setup;
  }

  /* ---------- Sonuç verisi ---------- */
  function extract(rec) {
    if (!rec) return null;
    const res = rec.result || {};
    const step = ((res.steps) || []).find((s) => s && s.type === 'td' && (s.excited || s.excited_opt));
    if (step && step.excited) return { done: true, ...step.excited, opt: step.excited_opt || null, step, atoms: step.atoms || null };
    const types = ((rec.job && rec.job.steps) || []).map((s) => s.type);
    if (!types.includes('td')) return null;
    const ev = (rec.events || []).filter((e) => e.ev === 'td');
    if (!ev.length) return null;
    return {
      done: false,
      states: ev.map((e) => ({ label: e.state, spin: /^T/.test(e.state) ? 'triplet' : /^S/.test(e.state) ? 'singlet' : 'unrestricted', E_eV: e.E_eV, nm: e.E_eV > 0 ? HC_EV_NM / e.E_eV : null, f: e.f, transitions: [] })),
    };
  }

  /** UV-Vis: ε (L mol⁻¹ cm⁻¹) enerji ızgarasında. opts: sigma (eV), xmin/xmax (eV), points. */
  function uvvis(states, opts = {}) {
    const sig = Number(opts.sigma) > 0 ? Number(opts.sigma) : 0.4;
    const st = states.filter((s) => s.f != null && Number.isFinite(s.E_eV) && s.E_eV > 0 && s.spin !== 'triplet');
    return gaussSum(st, sig, opts, (s) => (UV_K * s.f) / (sig * EV_CM));
  }
  /** ECD: Δε (L mol⁻¹ cm⁻¹). gauge: 'velocity' (varsayılan, başlangıç noktasından bağımsız) | 'length'. */
  function ecd(states, opts = {}) {
    const sig = Number(opts.sigma) > 0 ? Number(opts.sigma) : 0.3;
    const key = opts.gauge === 'length' ? 'R_length' : 'R_velocity';
    const st = states.filter((s) => Number.isFinite(s[key]) && Number.isFinite(s.E_eV) && s.E_eV > 0);
    return gaussSum(st, sig, opts, (s) => (s.E_eV * s[key]) / (ECD_K * Math.sqrt(Math.PI) * sig));
  }
  function gaussSum(st, sig, opts, amp) {
    const es = st.map((s) => s.E_eV);
    let lo = opts.xmin != null ? Number(opts.xmin) : Math.max(0.2, (es.length ? Math.min(...es) : 2) - 4 * sig);
    let hi = opts.xmax != null ? Number(opts.xmax) : (es.length ? Math.max(...es) : 8) + 4 * sig;
    if (hi <= lo) hi = lo + 1;
    const n = Math.max(50, Math.min(20000, opts.points || 1500));
    const x = new Float64Array(n);
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) x[i] = lo + ((hi - lo) * i) / (n - 1);
    const a = st.map(amp);
    for (let k = 0; k < st.length; k++) {
      const e0 = es[k];
      for (let i = 0; i < n; i++) {
        const d = (x[i] - e0) / sig;
        if (d * d < 60) y[i] += a[k] * Math.exp(-d * d);
      }
    }
    return { x, y, sticks: st.map((s, k) => ({ x: es[k], y: a[k], state: s })) };
  }
  const evToNm = (e) => HC_EV_NM / e;

  /** Baskın geçişin okunur adı: H, H−1, L, L+1 (kapalı kabuk) ya da orbital numarası. */
  function transLabel(t, homo) {
    const name = (n) => {
      if (homo == null) return String(n);
      if (n <= homo) return n === homo ? 'H' : `H−${homo - n}`;
      return n === homo + 1 ? 'L' : `L+${n - homo - 1}`;
    };
    return `${name(t.from)}${t.spin ? (t.spin === 'a' ? 'α' : 'β') : ''} → ${name(t.to)}`;
  }

  /* ---------- Kurulum ---------- */
  function buildSetup(env) {
    const { h, opt } = env;
    const M = () => env.model();
    const set = (k, v) => { M()[k] = v; env.changed(); };
    const numIn = (attrs) => h('input', { type: 'number', class: 'calc-num', ...attrs });
    const fieldL = (label, input, title) => h('label', { class: 'calc-field', title: title || null }, h('span', { text: label }), input);
    const kind = h('select', { 'aria-label': 'Uyarılmış durum yöntemi', onchange: () => set('tdKind', kind.value) }, KINDS.map((k) => opt(k.key, k.label)));
    const nst = numIn({ min: '1', max: '50', step: '1', 'aria-label': 'Durum sayısı' });
    nst.addEventListener('change', () => set('tdStates', Number(nst.value)));
    const spin = h('select', { 'aria-label': 'Spin', onchange: () => set('tdSpin', spin.value) },
      opt('singlet', 'Tekli'), opt('triplet', 'Üçlü'), opt('both', 'Tekli ve üçlü'));
    const nto = numIn({ min: '0', max: '10', step: '1', 'aria-label': 'Doğal geçiş orbitali (durum sayısı)' });
    nto.addEventListener('change', () => set('tdNto', Number(nto.value)));
    const dens = h('input', { type: 'text', class: 'calc-input', placeholder: 'ör. 1 2', 'aria-label': 'Fark ve geçiş yoğunluğu küpü yazılacak durumlar' });
    dens.addEventListener('change', () => set('tdDensity', dens.value.trim()));
    const grid = h('select', { 'aria-label': 'Izgara çözünürlüğü', onchange: () => set('tdGrid', grid.value) },
      opt('coarse', 'Kaba (0,40 bohr)'), opt('medium', 'Orta (0,25 bohr)'), opt('fine', 'İnce (0,15 bohr)'));
    const target = h('select', { 'aria-label': 'Hedef', onchange: () => set('tdTarget', target.value) }, TARGETS.map((t) => opt(t.key, t.label)));
    const root = numIn({ min: '1', max: '50', step: '1', 'aria-label': 'İyileştirilecek durum' });
    root.addEventListener('change', () => set('tdOptRoot', Number(root.value)));
    const meci = h('input', { type: 'text', class: 'calc-input', placeholder: '1 2', 'aria-label': 'Kesişen iki durum (0 = taban durum)' });
    meci.addEventListener('change', () => set('tdMeci', meci.value.trim()));
    const soc = h('input', { type: 'checkbox', 'data-key': 'tdSoc', 'aria-label': 'Spin–yörünge eşleşmesi' });
    soc.addEventListener('change', () => { if (soc.checked) Object.assign(M(), { tdKind: 'tda', tdSpin: 'both' }); set('tdSoc', soc.checked); });
    const socRow = h('label', { class: 'calc-check wide', title: 'Tekli ve üçlü durumlar arasındaki ⟨S|H|T⟩ matris elemanları, spin–yörünge karışımlı düzeyler ve fosforesans ömrü; TDA ile' }, soc, h('span', { text: 'Spin–yörünge eşleşmesi (tekli–üçlü)' }));
    const kindNote = h('p', { class: 'calc-note muted', 'aria-live': 'polite' });
    const rootRow = h('div', { class: 'calc-grid2' }, fieldL('İyileştirilecek durum (tekli)', root, 'Durum her adımda geçiş yoğunluğu örtüşmesiyle izlenir; sonda dikey emisyon ve Stokes kayması verilir'));
    const meciRow = h('div', { class: 'calc-grid2' }, fieldL('Kesişen durumlar', meci, 'İki tekli durum numarası; 0 taban durumdur (ör. "0 1" ya da "1 2")'));
    const cubeRow = h('div', { class: 'calc-grid2' },
      fieldL('NTO (ilk N durum)', nto, 'Doğal geçiş orbitalleri: her durumun ana delik–parçacık çifti (orbital dosyası ve yüzeyler)'),
      fieldL('Yoğunluk küpleri (durumlar)', dens, 'Fark yoğunluğu Δρ ve geçiş yoğunluğu hacim verisi'));
    const el = h('div', { class: 'calc-sub calc-td', 'data-show': 'td' },
      h('h4', { text: 'Uyarılmış durumlar' }),
      h('div', { class: 'calc-grid2' }, fieldL('Yöntem', kind), fieldL('Durum sayısı', nst)),
      kindNote,
      h('div', { class: 'calc-grid2' }, fieldL('Spin', spin), fieldL('Hedef', target)),
      rootRow, meciRow, socRow, cubeRow,
      h('div', { class: 'calc-grid2' }, fieldL('Küp ızgarası', grid)),
      h('p', { class: 'calc-note muted', text: 'Çözücüde dikey uyarılmalar dengesiz çözme ile (yalnız optik dielektrik yanıt) hesaplanır.' }));
    function sync() {
      const m = { ...defaults(), ...M() };
      el.hidden = M().jobType !== 'td';
      if (el.hidden) return;
      const k = KIND[m.tdKind] ? m.tdKind : 'auto';
      kind.value = k;
      nst.max = String(stateLimit(k));
      const active = root.ownerDocument ? root.ownerDocument.activeElement : null;
      for (const [elx, key] of [[nst, 'tdStates'], [nto, 'tdNto'], [root, 'tdOptRoot']]) if (active !== elx) elx.value = String(m[key]);
      if (active !== dens) dens.value = m.tdDensity || '';
      if (active !== meci) meci.value = m.tdMeci || '';
      spin.value = m.tdSoc && !isCorr(k) ? 'both' : m.tdSpin;
      spin.disabled = !!m.tdSoc && !isCorr(k);
      soc.checked = !!m.tdSoc;
      socRow.hidden = isCorr(k);
      grid.value = m.tdGrid;
      target.value = m.tdTarget;
      const corr = isCorr(k);
      target.disabled = corr;
      cubeRow.hidden = corr;
      rootRow.hidden = corr || m.tdTarget !== 'opt';
      meciRow.hidden = corr || m.tdTarget !== 'meci';
      kindNote.textContent = KIND[k].desc || (M().method === 'hf' ? 'Hartree–Fock referansla TDHF (tam doğrusal yanıt).' : 'Zamana bağlı yoğunluk işlevi kuramı, tam doğrusal yanıt.');
    }
    return { el, sync };
  }

  /* ---------- Sonuç sekmesi ---------- */
  function renderExcited(box, env) {
    const { h } = env;
    const u = U();
    const fmt = (v, d = 2) => (v == null || !Number.isFinite(v) ? '—' : u.fmt(v, d));
    const xd = env.data;
    const st = env.st;
    st.td = st.td || { kind: 'uv', unit: 'nm', sigma: 0.4, sigmaEcd: 0.3, gauge: 'velocity', sel: null, zoom: null, shown: new Map(), iso: 0.02, exp: null };
    const ts = st.td;
    const states = xd.states || [];
    if (!xd.done) {
      box.append(h('p', { class: 'calc-live', role: 'status', text: `${states.length} durum hesaplandı…` }));
    }
    // Üst bilgi
    const info = [];
    if (xd.method_label) info.push(xd.method_label);
    if (xd.reference) info.push(`${xd.reference} referans`);
    if (xd.spin) info.push({ singlet: 'tekli', triplet: 'üçlü', both: 'tekli ve üçlü', unrestricted: 'kısıtsız (spin karışık)' }[xd.spin] || xd.spin);
    if (xd.solvent_nonequilibrium) info.push('dengesiz çözme');
    if (info.length) box.append(h('p', { class: 'calc-note' }, h('b', { text: 'Uyarılmış durumlar: ' }), ...info.flatMap((t, i) => (i ? [' · ', h('span', { text: t })] : [h('span', { text: t })]))));
    if (xd.negative) box.append(h('div', { class: 'calc-warn', role: 'alert', text: 'Negatif uyarılma enerjisi var: taban durum çözümü kararsız olabilir. Kararlılık analizi yapın.' }));

    // Uyarılmış durum iyileştirmesi / kesişim
    if (xd.opt) box.append(optCard(env, xd.opt, fmt));

    if (xd.soc) box.append(socCard(env, xd.soc, fmt));

    // Spektrum
    const hasR = states.some((s) => Number.isFinite(s.R_velocity) || Number.isFinite(s.R_length));
    if (!hasR && ts.kind === 'ecd') ts.kind = 'uv';
    const sec = h('div', { class: 'calc-spec' });
    const kindSel = h('select', { 'aria-label': 'Spektrum türü' }, h('option', { value: 'uv', selected: ts.kind === 'uv', text: 'UV-Vis' }), hasR ? h('option', { value: 'ecd', selected: ts.kind === 'ecd', text: 'ECD' }) : null);
    kindSel.addEventListener('change', () => { ts.kind = kindSel.value; ts.zoom = null; env.rerender(); });
    const unitSel = h('select', { 'aria-label': 'Yatay eksen' }, h('option', { value: 'nm', selected: ts.unit === 'nm', text: 'Dalga boyu (nm)' }), h('option', { value: 'eV', selected: ts.unit === 'eV', text: 'Enerji (eV)' }));
    unitSel.addEventListener('change', () => { ts.unit = unitSel.value; ts.zoom = null; draw(); });
    const sigKey = ts.kind === 'ecd' ? 'sigmaEcd' : 'sigma';
    const sigIn = h('input', { type: 'number', min: '0.05', max: '1.5', step: '0.05', value: String(ts[sigKey]), class: 'calc-num', 'aria-label': 'Çizgi genişliği σ (eV)' });
    sigIn.addEventListener('change', () => { const v = Number(sigIn.value); if (v >= 0.05 && v <= 1.5) { ts[sigKey] = v; draw(); } });
    const gaugeSel = ts.kind === 'ecd' ? h('select', { 'aria-label': 'Ayar' }, h('option', { value: 'velocity', selected: ts.gauge === 'velocity', text: 'Hız ayarı' }), h('option', { value: 'length', selected: ts.gauge === 'length', text: 'Uzunluk ayarı' })) : null;
    if (gaugeSel) gaugeSel.addEventListener('change', () => { ts.gauge = gaugeSel.value; draw(); });
    const fileIn = h('input', { type: 'file', accept: '.jdx,.dx,.jcamp,.csv,.txt,.tsv', hidden: true, 'aria-label': 'Deneysel spektrum dosyası' });
    fileIn.addEventListener('change', async () => {
      const f = fileIn.files && fileIn.files[0];
      fileIn.value = '';
      if (!f) return;
      try {
        const sp = SP().parseSpectrum(await f.text(), f.name);
        let x = Array.from(sp.x);
        const xu = !sp.xUnit || sp.xGuessed ? SP().guessUnit(sp.x) : sp.xUnit;
        if (xu !== 'eV') x = x.map((v) => SP().convertX(v, xu, 'eV'));
        ts.exp = { name: sp.title || f.name, x, y: Array.from(SP().normalizeMax(sp.y)) };
        draw();
        env.rerender();
      } catch (e) {
        if (env.toast) env.toast(`Spektrum okunamadı: ${(e && e.message) || e}`, 'error');
      }
    });
    const expBtn = h('button', { type: 'button', class: 'btn ghost small', text: ts.exp ? 'Deneyseli değiştir…' : 'Deneysel spektrum…', title: 'JCAMP-DX ya da CSV dosyasını hesaplananla üst üste çiz (en büyük değere göre ölçeklenir)', onclick: () => fileIn.click() });
    const expDel = ts.exp ? h('button', { type: 'button', class: 'btn ghost small', text: 'Deneyseli kaldır', onclick: () => { ts.exp = null; env.rerender(); } }) : null;
    sec.append(h('div', { class: 'calc-sec-head' }, h('h4', { text: ts.kind === 'ecd' ? 'ECD spektrumu' : 'UV-Vis spektrumu' }), h('span', { class: 'muted', text: ts.exp ? `deneysel: ${ts.exp.name}` : 'çizgiye tıklayınca durum seçilir' })),
      h('div', { class: 'calc-vib-ctl' },
        h('label', { class: 'calc-pl-opt' }, h('span', { text: 'Tür' }), kindSel),
        h('label', { class: 'calc-pl-opt' }, h('span', { text: 'Eksen' }), unitSel),
        h('label', { class: 'calc-pl-opt' }, h('span', { text: 'σ (eV)' }), sigIn),
        gaugeSel ? h('label', { class: 'calc-pl-opt' }, h('span', { text: 'Ayar' }), gaugeSel) : null,
        expBtn, expDel, fileIn));
    const holder = h('div', { class: 'calc-plot calc-spec-plot calc-td-plot' });
    sec.append(holder);
    let plot = null;
    let cur = null;
    function series() {
      const r = ts.kind === 'ecd' ? ecd(states, { sigma: ts.sigmaEcd, gauge: ts.gauge }) : uvvis(states, { sigma: ts.sigma });
      const toX = (e) => (ts.unit === 'nm' ? evToNm(e) : e);
      const env1 = { name: ts.kind === 'ecd' ? 'Δε' : 'ε', x: Array.from(r.x, toX), y: Array.from(r.y), pickable: false };
      // Çubuklar zarfın en büyüğüne ölçeklenir (sağ eksen yok; şiddet ipucunda)
      let ymax = 0;
      for (const v of r.y) ymax = Math.max(ymax, Math.abs(v));
      const smax = Math.max(1e-30, ...r.sticks.map((s) => Math.abs(ts.kind === 'ecd' ? s.state[ts.gauge === 'length' ? 'R_length' : 'R_velocity'] : s.state.f)));
      const sticks = {
        name: ts.kind === 'ecd' ? 'R' : 'f', sticks: true, markers: true,
        x: r.sticks.map((s) => toX(s.x)),
        y: r.sticks.map((s) => (ymax * 0.9 * (ts.kind === 'ecd' ? s.state[ts.gauge === 'length' ? 'R_length' : 'R_velocity'] : s.state.f)) / smax),
      };
      const list = [env1, sticks];
      if (ts.exp) {
        const k = ymax || 1;
        list.push({ name: `Deneysel: ${ts.exp.name}`, x: ts.exp.x.map(toX), y: ts.exp.y.map((v) => v * k), pickable: false, dash: [5, 4] });
      }
      return { list, sticks: r.sticks, ymax };
    }
    function draw() {
      cur = series();
      if (!cur.sticks.length) {
        holder.textContent = '';
        holder.append(h('p', { class: 'muted', text: ts.kind === 'ecd' ? 'Rotasyonel şiddet yok.' : 'Osilatör şiddeti olan durum yok.' }));
        return;
      }
      const hi = ts.sel == null ? -1 : cur.sticks.findIndex((s) => s.state.label === ts.sel);
      const yl = ts.kind === 'ecd' ? 'Δε (L mol⁻¹ cm⁻¹)' : 'ε (L mol⁻¹ cm⁻¹)';
      const o = {
        xLabel: ts.unit === 'nm' ? 'Dalga boyu (nm)' : 'Enerji (eV)', yLabel: yl, series: cur.list,
        ...(ts.kind === 'uv' ? { yMin: 0 } : {}),
        highlight: hi >= 0 ? { s: 1, i: hi } : null, zoom: true,
        ariaLabel: ts.kind === 'ecd' ? 'ECD spektrumu' : 'UV-Vis spektrumu',
        tipX: (x) => (ts.unit === 'nm' ? `${fmt(x, 1)} nm` : `${fmt(x, 3)} eV`),
        tipY: (_y, i) => {
          const s = cur.sticks[i] && cur.sticks[i].state;
          if (!s) return '';
          return ts.kind === 'ecd' ? `${s.label} · R = ${fmt(s[ts.gauge === 'length' ? 'R_length' : 'R_velocity'], 2)} ×10⁻⁴⁰ cgs` : `${s.label} · f = ${fmt(s.f, 4)}`;
        },
        onPick: (_s, i) => { const s = cur.sticks[i]; if (s) { ts.sel = s.state.label; env.rerender(); } },
        onZoom: (z) => { ts.zoom = z; },
      };
      if (!plot) {
        holder.textContent = '';
        plot = M3D.Plot.create(holder, o);
        if (ts.zoom) plot.setZoom(ts.zoom);
      } else plot.update(o);
      if (env.addPlot) env.addPlot(plot);
    }
    if (M3D.Plot) draw();
    sec.append(h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Spektrumu kaydet:' }),
      ['png', 'svg', 'csv'].map((k) => h('button', { type: 'button', class: 'btn ghost small', text: k.toUpperCase(), onclick: async () => {
        if (!plot || !env.saveOutput) return;
        const base = `${env.base}-${ts.kind === 'ecd' ? 'ecd' : 'uvvis'}`;
        if (k === 'png') await env.saveOutput(plot.toPNG(2), `${base}.png`, 'dataurl');
        if (k === 'svg') await env.saveOutput(plot.toSVG(), `${base}.svg`, 'text');
        if (k === 'csv') await env.saveOutput(plot.toCSV(), `${base}.csv`, 'text');
      } })),
      env.openMix ? h('button', { type: 'button', class: 'btn ghost small', text: 'Spektrumları birleştir…', title: 'Birkaç hesabın ve deney dosyasının spektrumlarını tek grafikte karşılaştırır ve ağırlıklı ortalamasını alır', onclick: () => env.openMix(ts.kind) }) : null));
    box.append(sec);

    // Durum tablosu
    const homo = env.homo;
    const tbl = h('table', { class: 'calc-table calc-td-table' });
    tbl.append(h('thead', {}, h('tr', {},
      h('th', { text: 'Durum' }), h('th', { class: 'num', text: 'E (eV)' }), h('th', { class: 'num', text: 'λ (nm)' }),
      h('th', { class: 'num', text: 'f' }), hasR ? h('th', { class: 'num', text: 'R hız (10⁻⁴⁰)' }) : null, hasR ? h('th', { class: 'num', text: 'R uzunluk (10⁻⁴⁰)' }) : null,
      h('th', { text: 'Baskın geçişler' }), h('th', { text: '' }))));
    const tb = h('tbody');
    const ntoBy = new Map((xd.nto || []).map((n) => [n.state, n]));
    const cubesBy = new Map();
    for (const c of xd.cubes || []) { const k = `S${c.state}`; if (!cubesBy.has(k)) cubesBy.set(k, []); cubesBy.get(k).push(c); }
    if (xd.spin === 'unrestricted') for (const c of xd.cubes || []) { const k = `E${c.state}`; if (!cubesBy.has(k)) cubesBy.set(k, []); cubesBy.get(k).push(c); }
    for (const s of states) {
      const tr = h('tr', { class: s.label === ts.sel ? 'sel' : null, 'data-state': s.label, tabindex: '0', onclick: () => { ts.sel = s.label; env.rerender(); } });
      const trans = (s.transitions || []).slice(0, 3).map((t) => `${transLabel(t, homo)} (${fmt(t.weight, 0)}%)`).join(', ');
      const acts = [];
      const nt = ntoBy.get(s.label);
      if (nt && nt.cubes && env.scene && env.readCube) acts.push(h('button', { type: 'button', class: 'btn ghost small', text: 'NTO', title: `Ana doğal geçiş orbital çifti (ağırlık ${fmt(nt.weights[0] * 100, 1)}%)`, onclick: (e) => { e.stopPropagation(); toggleSurf(env, ts, [nt.cubes.hole, nt.cubes.particle], s.label); } }));
      for (const c of cubesBy.get(s.label) || []) {
        if (!env.scene || !env.readCube) break;
        acts.push(h('button', { type: 'button', class: 'btn ghost small', text: c.kind === 'diff_density' ? 'Δρ' : 'Geçiş', title: c.kind === 'diff_density' ? 'Fark yoğunluğu (mavi: elektron kazanan, kırmızı: kaybeden bölge)' : 'Geçiş yoğunluğu', onclick: (e) => { e.stopPropagation(); toggleSurf(env, ts, [c.name], s.label); } }));
      }
      tr.append(
        h('th', { text: s.label }), h('td', { class: 'num', text: fmt(s.E_eV, 3) }), h('td', { class: 'num', text: fmt(s.nm, 1) }),
        h('td', { class: 'num', text: s.spin === 'triplet' ? '—' : fmt(s.f, 4) }),
        ...(hasR ? [h('td', { class: 'num', text: fmt(s.R_velocity, 2) }), h('td', { class: 'num', text: fmt(s.R_length, 2) })] : []),
        h('td', { class: 'muted', text: trans || '—' }), h('td', {}, ...acts));
      tb.append(tr);
    }
    tbl.append(tb);
    box.append(h('h4', { text: 'Durumlar' }), h('div', { class: 'calc-table-wrap' }, tbl));
    if (homo != null) box.append(h('p', { class: 'calc-note muted', text: 'H: en yüksek dolu orbital (HOMO), L: en düşük boş orbital (LUMO). Ağırlık: geçişin uyarılma vektörüne katkısı.' }));
    if (hasR) box.append(h('p', { class: 'calc-note muted', text: 'Rotasyonel şiddet: hız ayarı başlangıç noktasından bağımsızdır; iki ayar arasındaki fark temel set yetersizliğinin ölçüsüdür.' }));
    if (CORR.has(xd.kind)) box.append(h('p', { class: 'calc-note muted', text: 'Bu yöntemde baskın geçişler ve doğal geçiş orbitalleri verilmez.' }));
    if (ts.shown.size) box.append(surfCtl(env, ts, fmt));
    box.append(h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Durum tablosu:' }),
      h('button', { type: 'button', class: 'btn ghost small', text: 'CSV', onclick: () => env.saveOutput && env.saveOutput(statesCSV(states), `${env.base}-uyarilmis-durumlar.csv`, 'text') })));
  }

  /** Saniye → okunur süre (fosforesans ömrü). */
  function lifetime(s, fmt) {
    if (!Number.isFinite(s) || s <= 0) return '—';
    if (s >= 1e4) return `${s.toExponential(1).replace('.', ',')} s`;
    const [k, u] = s >= 1 ? [1, 's'] : s >= 1e-3 ? [1e3, 'ms'] : s >= 1e-6 ? [1e6, 'µs'] : [1e9, 'ns'];
    return `${fmt(s * k, s * k >= 100 ? 0 : 2)} ${u}`;
  }
  const socPairs = (soc, min = 0.05) => ((soc && soc.pairs) || []).filter((p) => p.soc_cm >= min);
  const partsText = (p, fmt) => Object.entries(p || {}).filter(([, v]) => v >= 0.05).map(([k, v]) => `${k}\u00a0%${fmt(v, 1)}`).join(', ');
  function socCSV(soc) {
    return ['durum_1;durum_2;H_SO_cm-1;Ms+1;Ms0;Ms-1', ...((soc && soc.pairs) || []).map((p) => [p.a, p.b, p.soc_cm, ...(p.ms_cm || ['', '', ''])].join(';'))].join('\n') + '\n';
  }
  function socCard(env, soc, fmt) {
    const { h } = env;
    const list = socPairs(soc);
    const st = list.filter((p) => p.a[0] === 'S');
    const tt = list.filter((p) => p.a[0] === 'T');
    const table = (rows, ms) => h('div', { class: 'calc-table-wrap' }, h('table', { class: 'calc-table calc-soc' },
      h('thead', {}, h('tr', {}, h('th', { text: 'Durumlar' }), h('th', { class: 'num', text: '|H_SO| (cm⁻¹)' }), ms ? ['Mₛ = +1', 'Mₛ = 0', 'Mₛ = −1'].map((t) => h('th', { class: 'num', text: t })) : null)),
      h('tbody', {}, rows.map((p) => h('tr', {}, h('th', { text: `${p.a} – ${p.b}` }), h('td', { class: 'num', text: fmt(p.soc_cm, 2) }), ms ? (p.ms_cm || []).map((v) => h('td', { class: 'num', text: fmt(v, 2) })) : null)))));
    const box = h('div', { class: 'calc-card calc-soc-card' }, h('h4', { text: 'Spin–yörünge eşleşmesi' }));
    const ph = soc.phosphorescence;
    if (ph) box.append(h('dl', { class: 'calc-kv' },
      h('dt', { text: 'T₁ → S₀ (fosforesans, bu geometride)' }), h('dd', { text: `${fmt(ph.E_eV, 3)} eV · ${fmt(HC_EV_NM / ph.E_eV, 1)} nm` }),
      h('dt', { text: 'Işımalı ömür (ortalama)' }), h('dd', { text: lifetime(ph.tau_avg_s, fmt) }),
      h('dt', { text: 'Alt düzeylerin ömürleri' }), h('dd', { text: (ph.tau_s || []).map((t) => lifetime(t, fmt)).join(' · ') }),
      h('dt', { text: 'Sıfır alan yarılması (yalnız spin–yörünge)' }), h('dd', { text: `${fmt(ph.zfs_cm, 3)} cm⁻¹` })));
    if (st.length) box.append(table(st, true));
    else box.append(h('p', { class: 'muted', text: 'Tekli ve üçlü durumlar arasında 0,05 cm⁻¹ üstünde eşleşme yok.' }));
    if (tt.length) box.append(h('details', { class: 'calc-details' }, h('summary', { text: 'Üçlü–üçlü eşleşmeler' }), table(tt, false)));
    if ((soc.levels || []).length) {
      box.append(h('details', { class: 'calc-details' }, h('summary', { text: 'Spin–yörünge karışımlı düzeyler' }), h('div', { class: 'calc-table-wrap' }, h('table', { class: 'calc-table' },
        h('thead', {}, h('tr', {}, h('th', { text: '#' }), h('th', { class: 'num', text: 'E (eV)' }), h('th', { class: 'num', text: 'E (cm⁻¹)' }), h('th', { class: 'num', text: 'f' }), h('th', { class: 'num', text: 'Ömür' }), h('th', { text: 'Bileşim' }))),
        h('tbody', {}, soc.levels.map((l, i) => h('tr', {}, h('th', { text: String(i) }), h('td', { class: 'num', text: fmt(l.E_eV, 4) }), h('td', { class: 'num', text: fmt(l.E_cm, 1) }), h('td', { class: 'num', text: i ? (l.f >= 1e-4 ? fmt(l.f, 4) : l.f.toExponential(1).replace('.', ',')) : '—' }), h('td', { class: 'num', text: i ? lifetime(l.tau_s, fmt) : '—' }), h('td', { class: 'muted', text: partsText(l.parts, fmt) }))))))));
    }
    box.append(h('p', { class: 'calc-note muted', text: '|H_SO|: üç alt düzey üzerinden karelerin toplamının kökü (Breit–Pauli işlemcisi, ortalama alan). El-Sayed kuralına göre orbital türü değişen geçişlerde (ör. ¹nπ* → ³ππ*) büyük, aynı türde küçüktür; sistemler arası geçiş hızı karesiyle orantılıdır. Ömür vakum içindir ve ara durum sayısına duyarlıdır.' }),
      h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Eşleşmeler:' }), h('button', { type: 'button', class: 'btn ghost small', text: 'CSV', onclick: () => env.saveOutput && env.saveOutput(socCSV(soc), `${env.base}-spin-yorunge.csv`, 'text') })));
    return box;
  }

  function optCard(env, o, fmt) {
    const { h } = env;
    const rows = [];
    if (o.kind === 'meci') {
      rows.push(['Kesişen durumlar', o.states.map((s) => (s === 0 ? 'S0' : `S${s}`)).join(' / ')]);
      rows.push(['Son enerji farkı', `${fmt(o.gap_eV, 3)} eV`]);
      rows.push(['Enerji', `${fmt(o.E_j_Eh, 6)} Eₕ`]);
    } else {
      rows.push(['İyileştirilen durum', `S${o.root}`]);
      rows.push(['Dikey soğurma (başlangıç geometrisi)', `${fmt(o.absorption_eV, 3)} eV · ${fmt(o.absorption_nm, 1)} nm`]);
      rows.push(['Dikey emisyon (uyarılmış minimum)', `${fmt(o.emission_eV, 3)} eV · ${fmt(o.emission_nm, 1)} nm${o.emission_f != null ? ` · f = ${fmt(o.emission_f, 4)}` : ''}`]);
      rows.push(['Stokes kayması', `${fmt(o.stokes_eV, 3)} eV · ${fmt(o.stokes_cm, 0)} cm⁻¹`]);
      rows.push(['Adyabatik uyarılma', `${fmt(o.adiabatic_eV, 3)} eV`]);
    }
    rows.push(['Döngü', `${o.cycles}${o.converged ? '' : ' (yakınsamadı)'}`]);
    if (o.state_swaps) rows.push(['Durum sırası değişimi', String(o.state_swaps)]);
    const card = h('div', { class: 'calc-card' }, h('h4', { text: o.kind === 'meci' ? 'Konik kesişim' : 'Uyarılmış durum iyileştirmesi' }),
      h('dl', { class: 'calc-kv' }, ...rows.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })])));
    if (o.kind !== 'meci') card.append(h('p', { class: 'calc-note muted', text: 'Adyabatik değer, başlangıç geometrisi taban durum minimumuysa anlamlıdır (sıfır nokta düzeltmesi içermez).' }));
    return card;
  }

  async function toggleSurf(env, ts, names, label) {
    const all = names.filter(Boolean);
    const on = all.every((n) => ts.shown.has(n));
    ts.shown.clear();
    if (!on) {
      for (const n of all) {
        try {
          const text = await env.readCube(n);
          if (typeof text !== 'string') throw new Error((text && text.error) || 'okunamadı');
          ts.shown.set(n, { text, label });
        } catch (e) {
          if (env.toast) env.toast(`Hacim verisi okunamadı: ${(e && e.message) || e}`, 'error');
        }
      }
    }
    applySurf(env, ts);
    env.rerender();
  }
  function applySurf(env, ts) {
    if (!env.scene) return;
    const list = [];
    for (const [n, s] of ts.shown) {
      const hole = /-hole\.cube$/.test(n);
      const part = /-particle\.cube$/.test(n);
      list.push({
        key: `${env.rec.state.id}|${n}|${ts.iso}`, text: s.text, kind: 'orbital', iso: /td-diff/.test(n) ? ts.iso / 4 : ts.iso, style: 'transparent', opacity: 0.8,
        colorPos: hole ? '#dc2626' : part ? '#2563eb' : '#2563eb', colorNeg: hole ? '#f59e0b' : part ? '#10b981' : '#dc2626', signed: true,
      });
    }
    env.scene.set('surfaces', list);
    env.scene.apply();
  }
  function surfCtl(env, ts, fmt) {
    const { h } = env;
    const names = [...ts.shown.keys()];
    const label = ts.shown.get(names[0]).label;
    const iso = h('input', { type: 'range', min: '0.005', max: '0.1', step: '0.005', value: String(ts.iso), 'aria-label': 'Eş-yüzey değeri' });
    const isoV = h('span', { class: 'muted', text: fmt(ts.iso, 3) });
    iso.addEventListener('input', () => { ts.iso = Number(iso.value); isoV.textContent = fmt(ts.iso, 3); applySurf(env, ts); });
    const kinds = names.map((n) => (/-hole/.test(n) ? 'delik (kırmızı/turuncu)' : /-particle/.test(n) ? 'parçacık (mavi/yeşil)' : /td-diff/.test(n) ? 'fark yoğunluğu' : 'geçiş yoğunluğu'));
    return h('div', { class: 'calc-card calc-td-surf' },
      h('p', {}, h('b', { text: `${label}: ` }), kinds.join(' + ')),
      h('label', { class: 'calc-pl-opt' }, h('span', { text: 'Eş-değer' }), iso, isoV),
      h('button', { type: 'button', class: 'btn ghost small', text: 'Yüzeyi gizle', onclick: () => { ts.shown.clear(); applySurf(env, ts); env.rerender(); } }));
  }

  function statesCSV(states) {
    const head = ['durum', 'spin', 'E_eV', 'lambda_nm', 'f_uzunluk', 'f_hiz', 'R_hiz_1e-40cgs', 'R_uzunluk_1e-40cgs', 'gecisler'];
    const q = (v) => (v == null || (typeof v === 'number' && !Number.isFinite(v)) ? '' : String(v));
    const rows = states.map((s) => [s.label, s.spin, q(s.E_eV), q(s.nm), q(s.f), q(s.f_vel), q(s.R_velocity), q(s.R_length),
      `"${(s.transitions || []).map((t) => `${t.from}${t.spin || ''}->${t.to} ${t.weight}%`).join('; ')}"`]);
    return [head.join(','), ...rows.map((r) => r.join(','))].join('\n') + '\n';
  }

  /** "Girdiyi gör" penceresinin satırları. */
  function inputRows(model) {
    const m = { ...defaults(), ...model };
    const spin = { singlet: 'tekli', triplet: 'üçlü', both: 'tekli ve üçlü' }[m.tdSpin];
    const closed = !(Number(m.mult) > 1);
    const out = [['Uyarılmış durumlar', `${(KIND[m.tdKind] || KIND.auto).label} · ${m.tdStates} durum${closed && spin ? ` · ${spin}` : ''}`]];
    const t = TARGETS.find((x) => x.key === m.tdTarget);
    if (t && m.tdTarget !== 'vertical') out.push(['Hedef', `${t.label}${m.tdTarget === 'opt' ? ` · ${m.tdOptRoot}. durum` : ''}`]);
    if (m.tdSoc) out.push(['Spin–yörünge eşleşmesi', 'Hesaplanır']);
    return out;
  }

  /** Rapor ve özet için kısa satır. */
  function summaryLine(xd) {
    const s = (xd.states || []).filter((x) => x.spin !== 'triplet');
    if (!s.length) return '';
    const bright = s.reduce((a, b) => ((b.f || 0) > (a.f || 0) ? b : a), s[0]);
    return `${s[0].label} ${U() ? U().fmt(s[0].E_eV, 2) : s[0].E_eV} eV; en şiddetli ${bright.label} ${U() ? U().fmt(bright.nm, 0) : bright.nm} nm (f = ${U() ? U().fmt(bright.f, 3) : bright.f})`;
  }

  M3D.CalcExcited = {
    socPairs, socCSV, lifetime, KINDS, KIND, TARGETS, defaults, SETUP_KEYS, STRUCTURE_KEYS, parseStates, stepOptions, validate, cost, sanitize,
    extract, uvvis, ecd, transLabel, buildSetup, inputRows, renderExcited, statesCSV, summaryLine, UV_K, ECD_K,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcExcited;
})(typeof window !== 'undefined' ? window : globalThis);
