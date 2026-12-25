/*
 * NMR ve EPR: kurulum alanları, adım seçenekleri, doğrulama, maliyet; sonuç sekmesi (kayma tablosu, NMR
 * spektrumu, sinyal listesi, J matrisi, duygunluk, dört kutup eşleşmesi, NICS; EPR g ve A tensörleri ile spektrum).
 *
 * δ = σ_ref − σ + δ_ref; referans hesapla aynı düzeydedir (engines/driver/molview_qm/props/nmr_refs.py) ya da
 * kullanıcının girdiği σ_ref değeridir. Spin sistemi ve spektrum: js/nmr-sim.js.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const U = () => M3D.QMUnits || (typeof require === 'function' ? require('./qm-units.js') : null);
  const S = () => M3D.NmrSim || (typeof require === 'function' ? require('./nmr-sim.js') : null);
  const SP = () => M3D.Spectrum || (typeof require === 'function' ? require('./spectrum.js') : null);
  const D = () => M3D.CalcData || (typeof require === 'function' ? require('./calc-data.js') : null);

  const J_SETS = [
    { key: 'none', label: 'Yok' },
    { key: 'H', label: '¹H–¹H', els: ['H'] },
    { key: 'HF', label: '¹H, ¹⁹F, ³¹P', els: ['H', 'F', 'P'] },
    { key: 'HC', label: '¹H ve ¹³C', els: ['H', 'C'] },
    { key: 'all', label: 'Tüm çekirdekler', els: ['all'] },
  ];
  const J_SET = Object.fromEntries(J_SETS.map((j) => [j.key, j]));
  const J_MODES = [{ key: 'full', label: 'Tam (değme, spin–dipol, yörünge)' }, { key: 'fc', label: 'Yalnız Fermi değme (hızlı)' }];
  const META = new Set(['tpss', 'tpssh', 'm06', 'm06-2x', 'm06-l', 'scan', 'r2scan']);
  const VV10 = new Set(['wb97x-v', 'wb97m-v']);
  /** Manyetik ve frekansa bağlı yanıtı olmayan fonksiyonel mi. */
  const noResponse = (xc) => META.has(xc) || VV10.has(xc);
  const FIELDS = [60, 90, 200, 300, 400, 500, 600, 700, 800, 1000];
  const BANDS = [{ ghz: 1.2, label: 'L (1,2 GHz)' }, { ghz: 3.4, label: 'S (3,4 GHz)' }, { ghz: 9.5, label: 'X (9,5 GHz)' }, { ghz: 34, label: 'Q (34 GHz)' }, { ghz: 94, label: 'W (94 GHz)' }];
  const NUCLEI = ['H', 'C', 'N', 'O', 'F', 'Si', 'P', 'B', 'Li', 'Na', 'Al', 'S', 'Cl', 'Se'];
  const sup = (n) => String(n).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
  const nucLabel = (el) => `${S().MASS[el] ? sup(S().MASS[el]) : ''}${el}`;

  function defaults() {
    return { nmrJ: 'H', nmrJMode: 'full', nmrNics: false, nmrChi: false, nmrEfg: false, eprG: true, eprA: true, eprEfg: false };
  }
  const SETUP_KEYS = Object.keys(defaults());

  function stepOptions(model, type) {
    const m = { ...defaults(), ...model };
    if (type === 'nmr') {
      const o = {};
      const j = J_SET[m.nmrJ] ? m.nmrJ : 'H';
      if (j !== 'none' && Number(model.mult) <= 1) { o.j = true; o.j_elements = J_SET[j].els.slice(); o.j_mode = m.nmrJMode === 'fc' ? 'fc' : 'full'; }
      if (m.nmrNics) o.nics = true;
      if (m.nmrChi) o.chi = true;
      if (m.nmrEfg) o.efg = true;
      return o;
    }
    if (type === 'epr') {
      const o = { g: m.eprG !== false, hfc: m.eprA !== false };
      if (m.eprEfg) o.efg = true;
      return o;
    }
    return {};
  }

  function countJ(model, mol) {
    const set = J_SET[model.nmrJ];
    if (!set || !set.els || !mol || !mol.atoms) return 0;
    return mol.atoms.filter((a) => (set.els[0] === 'all' ? (S().GAMMA[a[0]] != null) : set.els.includes(a[0]))).length;
  }

  function validate(model, mol) {
    const errors = [];
    const warnings = [];
    if (model.jobType !== 'nmr' && model.jobType !== 'epr') return { errors, warnings };
    const m = { ...defaults(), ...model };
    const what = model.jobType === 'nmr' ? 'NMR' : 'EPR';
    const xc = String(model.xc || '').toLowerCase();
    if (model.method === 'dft' && (META.has(xc) || VV10.has(xc))) {
      errors.push({ code: 'E_UNSUP', msg: `${what} bu fonksiyonelle hesaplanamıyor (meta-GGA ya da VV10 korelasyonlu); B3LYP, PBE0 ya da ωB97X-D seçin`, fix: { xc: 'pbe0' } });
    }
    if (model.ref === 'ro') errors.push({ code: 'E_UNSUP', msg: `${what} RO referansta hesaplanamıyor; U referans seçin`, fix: { ref: 'auto' } });
    if (model.scf && Number(model.scf.smearing) > 0) errors.push({ code: 'E_UNSUP', msg: `${what} Fermi bulanıklaştırmasıyla hesaplanamaz` });
    if (String(model.field || '').trim()) errors.push({ code: 'E_UNSUP', msg: `${what} hesabında dış elektrik alanı verilemez`, fix: { field: '' } });
    if (model.solvent && model.solvent.model === 'ddcosmo') errors.push({ code: 'E_UNSUP', msg: `${what} ddCOSMO ile hesaplanamıyor; PCM, C-PCM ya da SMD seçin` });
    const open = Number(model.mult) > 1;
    const solv = model.solvent && model.solvent.model && model.solvent.model !== 'none';
    const basis = String(model.basis || '').toLowerCase();
    if (model.jobType === 'nmr') {
      if (open) {
        warnings.push({ code: 'W_NMR_OPEN', msg: 'Açık kabukta yalnız yörünge perdelemesi verilir; J eşleşmesi ve değme kayması hesaplanmaz' });
      } else {
        const n = countJ(m, mol);
        if (n > 40) errors.push({ code: 'E_INPUT', msg: `J eşleşmesi en çok 40 çekirdek içindir (${n} seçili); çekirdek seçimini daraltın` });
        else if (n > 16) warnings.push({ code: 'W_NMR_J', msg: `${n} çekirdeğin J eşleşmeleri uzun sürer; hızlı seçenek yalnız Fermi değme` });
        if (n > 1 && !/^(pcj|iglo|aug-cc-pvtz-j|ccj|cc-pv|aug-cc-pv|6-311|def2-[tq])/.test(basis)) warnings.push({ code: 'W_NMR_JBASIS', msg: 'J eşleşmeleri için çekirdek yakınında esnek temel set önerilir (pcJ-1, IGLO-III)' });
      }
      if (m.nmrChi && (solv || open)) warnings.push({ code: 'W_NMR_CHI', msg: 'Manyetik duygunluk yalnız gaz fazında ve kapalı kabukta hesaplanır; atlanacak' });
      if (/^(sto-3g|3-21g|6-31g|lanl2dz)$/.test(basis)) warnings.push({ code: 'W_NMR_BASIS', msg: 'Kimyasal kayma için küçük temel set; pcSseg-1 ya da daha büyüğü önerilir' });
    } else {
      if (!open) errors.push({ code: 'E_MULT', msg: 'EPR için çiftleşmemiş elektron gerekir: çokluğu 2 ya da daha büyük seçin' });
      if (m.eprG === false && m.eprA === false) errors.push({ code: 'E_INPUT', msg: 'g tensörü ya da A tensörlerinden en az birini seçin' });
      if (Number(model.mult) > 2) warnings.push({ code: 'W_EPR_ZFS', msg: 'S ≥ 1: sıfır alan yarılması hesaplanmaz; spektrum yalnız g ve A ile çizilir' });
      if (D().basisHasEcp(basis, (mol && mol.atoms ? mol.atoms : []).map((a) => a[0]))) errors.push({ code: 'E_BASIS', msg: 'EPR tüm elektronlu temel set gerektirir; IGLO-III, aug-cc-pVTZ-J ya da pcJ-1 seçin' });
      if (m.eprA !== false && /^(sto-3g|3-21g|6-31g|def2-sv|def2-svp|pcseg-1|cc-pvdz)/.test(basis)) warnings.push({ code: 'W_EPR_BASIS', msg: 'Aşırı ince yapı sabitleri çekirdekteki yoğunluğa duyarlıdır; IGLO-III ya da aug-cc-pVTZ-J önerilir' });
    }
    return { errors, warnings };
  }

  /** Tahmini süre (sn); sp: bir enerji. */
  function cost(model, natoms, { sp }, mol) {
    if (model.jobType === 'epr') return sp * (0.6 + (model.eprA === false ? 0 : 0.3));
    if (model.jobType !== 'nmr') return 0;
    const m = { ...defaults(), ...model };
    let t = sp * 2.5;
    const nj = Number(model.mult) > 1 ? 0 : countJ(m, mol) || (m.nmrJ === 'none' ? 0 : Math.round(natoms / 2));
    if (nj > 1) t += sp * nj * (m.nmrJMode === 'fc' ? 0.08 : 0.25);
    if (m.nmrChi) t += sp * 1.5;
    return t;
  }

  function sanitize(s, setup) {
    if (J_SET[s.nmrJ]) setup.nmrJ = s.nmrJ;
    if (J_MODES.some((j) => j.key === s.nmrJMode)) setup.nmrJMode = s.nmrJMode;
    for (const k of ['nmrNics', 'nmrChi', 'nmrEfg', 'eprG', 'eprA', 'eprEfg']) if (typeof s[k] === 'boolean') setup[k] = s[k];
    return setup;
  }

  /* ---------- Sonuç verisi ---------- */
  function extract(rec) {
    const steps = (rec && rec.result && rec.result.steps) || [];
    const step = steps.find((s) => s && ((s.type === 'nmr' && s.nmr) || (s.type === 'epr' && s.epr)));
    if (!step) return null;
    const atoms = step.atoms || [];
    return {
      kind: step.type, ...(step.type === 'nmr' ? { nmr: step.nmr } : { epr: step.epr }), step, atoms, method: step.method_label || '',
      symbols: atoms.map((a) => a[0]), xyz: atoms.map((a) => [a[1], a[2], a[3]]), solvent: step.solvent || null, warnings: step.warnings || [],
    };
  }

  /*
   * Yayımlanmış doğrusal ölçekleme: δ = (σ − kesim) / eğim. Katsayılar yalnız uydurulduğu düzeyde geçerlidir;
   * anahtar sürücünün level_key değeridir (işlevsel/temel set[|çözücü modeli|çözücü|ε]).
   * L12: Lodewyk, Siebert, Tantillo, Chem. Rev. 112 (2012) 1839; B17: Benassi, J. Comput. Chem. 38 (2017) 87.
   * Geometri: B3LYP/6-311+G(2d,p), gaz fazı.
   */
  const L12 = 'Lodewyk ve ark., Chem. Rev. 2012, 112, 1839';
  const B17 = 'Benassi, J. Comput. Chem. 2017, 38, 87';
  const SCALING = {
    'b3lyp/6-311+g(2d,p)': { H: [-1.0593, 32.0706], C: [-1.0228, 181.3782], cite: L12 },
    'pbe0/6-311+g(2d,p)': { H: [-1.0757, 31.9575], C: [-1.0226, 186.8488], cite: L12 },
    'b3lyp/6-311+g(2d,p)|smd|chloroform': { H: [-1.0781, 31.9786], C: [-1.0451, 182.3835], cite: L12 },
    'pbe0/6-311+g(2d,p)|smd|chloroform': { H: [-1.0956, 31.8603], C: [-1.045, 187.8859], cite: L12 },
    'b3lyp/def2-tzvp|smd|chloroform': { H: [-1.0774, 31.9475], C: [-1.0472, 181.1906], cite: B17 },
    'pbe0/def2-tzvp|smd|chloroform': { H: [-1.0939, 31.8389], C: [-1.0533, 186.785], cite: B17 },
    'cam-b3lyp/def2-tzvp|smd|chloroform': { H: [-1.0923, 31.9353], C: [-1.0783, 186.0314], cite: B17 },
    'wb97x-d/def2-tzvp|smd|chloroform': { H: [-1.0988, 32.0004], C: [-1.0632, 187.2337], cite: B17 },
  };
  /** Bu düzey için yayımlanmış katsayılar: {slope, intercept, cite} | null */
  function scalingOf(nmr, el) {
    const s = SCALING[String(nmr.level_key || '').replace(/\|+$/, '')];
    return s && s[el] ? { slope: s[el][0], intercept: s[el][1], cite: s.cite } : null;
  }
  /** Sıvı NH₃ ölçeğinde CH₃NO₂ (¹⁵N frekans oranları 10,136767 ve 10,132912; IUPAC 2001). */
  const NH3_SHIFT = 380.4;
  const SCALE_LABEL = { scaled: 'Doğrusal ölçekleme', nh3: 'NH₃ (sıvı) ölçeği' };
  /** Element için sunulan ölçekler (ilki varsayılan). */
  function scalesOf(nmr, el) {
    const r = nmr.refs && nmr.refs[el];
    return [{ key: '', label: r ? `${r.scale} ölçeği` : 'Mutlak (−σ)' },
      ...(scalingOf(nmr, el) ? [{ key: 'scaled', label: SCALE_LABEL.scaled }] : []),
      ...(el === 'N' && r ? [{ key: 'nh3', label: SCALE_LABEL.nh3 }] : [])];
  }

  /**
   * Element için referans: {sigma, delta, scale, compound, source, slope?} | null.
   * custom[el]: kullanıcının σ_ref değeri (sayı) ya da ölçek adı ('scaled', 'nh3').
   */
  function refOf(nmr, el, custom) {
    const c = custom && custom[el];
    const s = c === 'scaled' ? scalingOf(nmr, el) : null;
    if (s) return { sigma: s.intercept, slope: s.slope, delta: 0, scale: SCALE_LABEL.scaled, compound: '', source: 'scaled', cite: s.cite };
    const r = nmr.refs && nmr.refs[el];
    if (c === 'nh3' && el === 'N' && r) return { ...r, delta: r.delta + NH3_SHIFT, scale: 'NH₃ (sıvı)' };
    if (c != null && Number.isFinite(c)) return { sigma: c, delta: 0, scale: 'özel', compound: '', source: 'custom' };
    return (nmr.refs && nmr.refs[el]) || null;
  }
  const delta = (sigma, ref) => (ref ? (ref.sigma - sigma) / (ref.slope ? -ref.slope : 1) + ref.delta : null);
  /** atom → δ (ppm); referans yoksa null. */
  function shifts(nmr, el, custom) {
    const ref = refOf(nmr, el, custom);
    const out = new Map();
    for (const s of nmr.shieldings || []) if (s.el === el && ref) out.set(s.atom, delta(s.iso, ref));
    return out;
  }
  /** Spektrum için spin sistemi (perdelemeden; referans yoksa δ = −σ). */
  function systemOf(xd, el, opts = {}) {
    const n = xd.nmr;
    let sh = shifts(n, el, opts.custom);
    const absolute = !sh.size;
    if (absolute) sh = new Map((n.shieldings || []).filter((s) => s.el === el).map((s) => [s.atom, -s.iso]));
    const sys = S().spinSystem({ symbols: xd.symbols, xyz: xd.xyz, shifts: sh, couplings: n.couplings || [] },
      { nucleus: el, average: opts.average, exchange: opts.exchange, decouple: opts.decouple });
    return { sys, absolute };
  }

  /* ---------- Kurulum ---------- */
  function buildSetup(env) {
    const { h, opt } = env;
    const M = () => env.model();
    const set = (k, v) => { M()[k] = v; env.changed(); };
    const fieldL = (label, input, title) => h('label', { class: 'calc-field', title: title || null }, h('span', { text: label }), input);
    const chk = (key, label, title) => {
      const i = h('input', { type: 'checkbox', 'data-key': key, onchange: () => set(key, i.checked) });
      return { i, el: h('label', { class: 'calc-check', title: title || null }, i, h('span', { text: label })) };
    };
    const j = h('select', { 'aria-label': 'J eşleşmeleri', 'data-key': 'nmrJ', onchange: () => set('nmrJ', j.value) }, J_SETS.map((k) => opt(k.key, k.label)));
    const jm = h('select', { 'aria-label': 'J eşleşmesi terimleri', 'data-key': 'nmrJMode', onchange: () => set('nmrJMode', jm.value) }, J_MODES.map((k) => opt(k.key, k.label)));
    const jmField = fieldL('Terimler', jm);
    const nics = chk('nmrNics', 'NICS (halka aromatikliği)', 'Halka merkezinde ve 1 Å üstünde çekirdekten bağımsız kimyasal kayma');
    const chi = chk('nmrChi', 'Manyetik duygunluk');
    const efg = chk('nmrEfg', 'Dört kutup eşleşmesi (C_Q, η)', 'Çekirdeklerdeki elektrik alan gradyanından; katı hal NMR ve NQR');
    const g = chk('eprG', 'g tensörü');
    const a = chk('eprA', 'Aşırı ince yapı (A) tensörleri');
    const efgE = chk('eprEfg', 'Dört kutup eşleşmesi (C_Q, η)', 'Çekirdeklerdeki elektrik alan gradyanından; katı hal NMR ve NQR');
    const nmrEl = h('div', { class: 'calc-sub calc-mag', 'data-show': 'nmr' },
      h('h4', { text: 'NMR' }),
      h('div', { class: 'calc-grid2' }, fieldL('J eşleşmeleri', j), jmField),
      h('div', { class: 'calc-checks' }, nics.el, chi.el, efg.el),
      h('p', { class: 'calc-note muted', text: 'Kimyasal kayma referansı (TMS, CH₃NO₂, H₂O, CFCl₃, PH₃, B₂H₆) aynı düzeyde hesaplanır ve saklanır; ilk seferde ek süre gerekir.' }));
    const eprEl = h('div', { class: 'calc-sub calc-mag', 'data-show': 'epr' },
      h('h4', { text: 'EPR' }),
      h('div', { class: 'calc-checks' }, g.el, a.el, efgE.el),
      h('p', { class: 'calc-note muted', text: 'Spin–yörünge etkisi ortalama alan operatörüyle alınır. Tüm elektronlu temel set gerekir.' }));
    function sync() {
      const m = { ...defaults(), ...M() };
      nmrEl.hidden = M().jobType !== 'nmr';
      eprEl.hidden = M().jobType !== 'epr';
      const open = Number(M().mult) > 1;
      j.value = J_SET[m.nmrJ] ? m.nmrJ : 'H';
      j.disabled = open;
      jm.value = m.nmrJMode;
      jm.disabled = open || j.value === 'none';
      for (const [c, k] of [[nics, 'nmrNics'], [chi, 'nmrChi'], [efg, 'nmrEfg'], [g, 'eprG'], [a, 'eprA'], [efgE, 'eprEfg']]) c.i.checked = !!m[k];
    }
    return { els: [nmrEl, eprEl], sync };
  }

  /* ---------- Sonuç sekmesi ---------- */
  function table(h, head, rows, cls) {
    return h('div', { class: 'calc-table-wrap' }, h('table', { class: `calc-table ${cls || ''}` },
      h('thead', {}, h('tr', {}, head.map((t) => h('th', { class: t.num ? 'num' : null, text: t.text != null ? t.text : t })))),
      h('tbody', {}, rows)));
  }
  const num = (text) => ({ text, num: true });

  function render(box, env) {
    const st = env.st;
    st.mag = st.mag || { nuc: null, mhz: 400, lw: 1, average: 'rotor', exchange: 'decoupled', coupled: false, custom: {}, zoom: null, exp: null, sel: null, band: 9.5, elw: null, epr: 'iso', labels: false };
    if (env.data.kind === 'nmr') renderNmr(box, env, st.mag);
    else renderEpr(box, env, st.mag);
  }

  function saveRow(env, plot, base, label, mix) {
    const { h } = env;
    return h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: label }),
      ['png', 'svg', 'csv'].map((k) => h('button', { type: 'button', class: 'btn ghost small', text: k.toUpperCase(), onclick: async () => {
        const p = plot();
        if (!p || !env.saveOutput) return;
        if (k === 'png') await env.saveOutput(p.toPNG(2), `${base}.png`, 'dataurl');
        if (k === 'svg') await env.saveOutput(p.toSVG(), `${base}.svg`, 'text');
        if (k === 'csv') await env.saveOutput(p.toCSV(), `${base}.csv`, 'text');
      } })),
      mix && env.openMix ? h('button', { type: 'button', class: 'btn ghost small', text: 'Spektrumları birleştir…', title: 'Birkaç hesabın ve deney dosyasının spektrumlarını tek grafikte karşılaştırır ve ağırlıklı ortalamasını alır', onclick: () => env.openMix(mix) }) : null);
  }

  function expControls(env, ms, unit) {
    const { h } = env;
    const fileIn = h('input', { type: 'file', accept: '.jdx,.dx,.jcamp,.csv,.txt,.tsv', hidden: true, 'aria-label': 'Deneysel spektrum dosyası' });
    fileIn.addEventListener('change', async () => {
      const f = fileIn.files && fileIn.files[0];
      fileIn.value = '';
      if (!f) return;
      try {
        ms.exp = { ...readExperiment(await f.text(), f.name, unit), unit };
        env.rerender();
      } catch (e) {
        if (env.toast) env.toast(`Spektrum okunamadı: ${(e && e.message) || e}`, 'error');
      }
    });
    const has = ms.exp && ms.exp.unit === unit;
    return [
      h('button', { type: 'button', class: 'btn ghost small', text: has ? 'Deneyseli değiştir…' : 'Deneysel spektrum…', title: 'JCAMP-DX ya da CSV dosyasını hesaplananla üst üste çiz (en büyük değere göre ölçeklenir)', onclick: () => fileIn.click() }),
      has ? h('button', { type: 'button', class: 'btn ghost small', text: 'Deneyseli kaldır', onclick: () => { ms.exp = null; env.rerender(); } }) : null, fileIn];
  }
  /** Deneysel NMR (ppm) ya da EPR (mT) spektrumu. Hz ekseni gözlem frekansıyla ppm'e, gauss mT'ye çevrilir. */
  function readExperiment(text, name, unit) {
    const sp = SP().parseSpectrum(text, name);
    let x = Array.from(sp.x);
    let y = Array.from(sp.y);
    const raw = String((sp.meta && sp.meta.XUNITS) || '').trim().toUpperCase();
    if (unit === 'ppm') {
      const sf = sp.meta ? Number(sp.meta['.OBSERVEFREQUENCY'] || sp.meta['.OBSERVE FREQUENCY']) : NaN;
      if (raw === 'HZ') { if (!(sf > 0)) throw new Error('gözlem frekansı yok, Hz ekseni ppm\'e çevrilemedi'); x = x.map((v) => v / sf); }
    } else if (raw === 'G' || raw === 'GAUSS' || (!raw && Math.min(...x) > 1500)) x = x.map((v) => v / 10);
    const keep = x.map((v, i) => i).filter((i) => Number.isFinite(x[i]) && Number.isFinite(y[i]));
    x = keep.map((i) => x[i]);
    y = keep.map((i) => y[i]);
    const m = y.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
    if (!(m > 0)) throw new Error('boş spektrum');
    return { name: sp.title || name, x, y: y.map((v) => v / m) };
  }

  function nucleiOf(xd) {
    const have = new Set((xd.nmr.shieldings || []).map((s) => s.el));
    return [...NUCLEI.filter((e) => have.has(e)), ...[...have].filter((e) => !NUCLEI.includes(e))];
  }

  function renderNmr(box, env, ms) {
    const { h } = env;
    const xd = env.data;
    const n = xd.nmr;
    const fmt = (v, d = 2) => (v == null || !Number.isFinite(v) ? '—' : U().fmt(v, d));
    const nuclei = nucleiOf(xd);
    if (!nuclei.length) { box.append(h('p', { class: 'muted', text: 'Perdeleme hesaplanan çekirdek yok.' })); return; }
    if (!nuclei.includes(ms.nuc)) ms.nuc = nuclei[0];
    const el = ms.nuc;
    box.append(h('p', { class: 'calc-note' }, h('b', { text: 'NMR: ' }), h('span', { text: ['GIAO', xd.method, xd.solvent && (xd.solvent.label + (xd.solvent.name ? ` (${xd.solvent.name})` : ''))].filter(Boolean).join(' · ') })));
    for (const w of xd.warnings.filter((x) => /^W_(PNMR|NMR|J|NICS|CHI)/.test(x.code || ''))) box.append(h('div', { class: 'calc-warn', text: w.msg }));

    /* Denetimler */
    const nucSel = h('select', { 'aria-label': 'Çekirdek', 'data-mag': 'nuc' }, nuclei.map((e) => h('option', { value: e, selected: e === el, text: nucLabel(e) })));
    nucSel.addEventListener('change', () => { ms.nuc = nucSel.value; ms.zoom = null; ms.sel = null; applyScene(env, ms); env.rerender(); });
    const fSel = h('select', { 'aria-label': 'Spektrometre frekansı (¹H)', 'data-mag': 'mhz' }, FIELDS.map((f) => h('option', { value: String(f), selected: f === ms.mhz, text: `${f} MHz` })));
    fSel.addEventListener('change', () => { ms.mhz = Number(fSel.value); env.rerender(); });
    const lwIn = h('input', { type: 'number', class: 'calc-num', min: '0.1', max: '200', step: '0.1', value: String(ms.lw), 'aria-label': 'Çizgi genişliği (Hz)', 'data-mag': 'lw' });
    lwIn.addEventListener('change', () => { const v = Number(lwIn.value); if (v >= 0.1 && v <= 200) { ms.lw = v; env.rerender(); } });
    const hasJ = (n.couplings || []).length > 0;
    const avg = h('select', { 'aria-label': 'Dönme ortalaması', 'data-mag': 'average', title: 'CH₃ dönmesi: metil hidrojenleri eşdeğer. Zincir CH₂: halka dışındaki CH₂ hidrojenleri de ortalanır. Yok: hesaplanan geometri olduğu gibi.' },
      [['rotor', 'CH₃ dönmesi'], ['chain', 'CH₃ ve zincir CH₂'], ['none', 'Yok (durağan)']].map(([k, t]) => h('option', { value: k, selected: ms.average === k, text: t })));
    avg.addEventListener('change', () => { ms.average = avg.value; env.rerender(); });
    const ex = h('select', { 'aria-label': 'Değişebilen protonlar (OH, NH, SH)', 'data-mag': 'exchange' },
      [['decoupled', 'Hızlı değişim (eşleşmesiz)'], ['normal', 'Yavaş değişim (eşleşmeli)'], ['hidden', 'D₂O (gizli)']].map(([k, t]) => h('option', { value: k, selected: ms.exchange === k, text: t })));
    ex.addEventListener('change', () => { ms.exchange = ex.value; env.rerender(); });
    const ref = refOf(n, el, ms.custom);
    const refIn = h('input', { type: 'number', class: 'calc-num', step: '0.01', value: Number.isFinite(ms.custom[el]) ? String(ms.custom[el]) : '', placeholder: n.refs && n.refs[el] ? n.refs[el].sigma.toFixed(2) : 'σ', 'aria-label': 'Referans perdelemesi σ (ppm)', 'data-mag': 'ref' });
    refIn.addEventListener('change', () => { if (refIn.value.trim() === '') delete ms.custom[el]; else if (Number.isFinite(Number(refIn.value))) ms.custom[el] = Number(refIn.value); env.rerender(); });
    const scales = scalesOf(n, el);
    const numeric = Number.isFinite(ms.custom[el]);
    const scSel = h('select', { 'aria-label': 'Kayma ölçeği', 'data-mag': 'scale' }, [...scales, ...(numeric ? [{ key: 'num', label: 'Girilen σ' }] : [])].map((k) => h('option', { value: k.key, selected: k.key === (numeric ? 'num' : ms.custom[el] || ''), text: k.label })));
    scSel.addEventListener('change', () => { if (scSel.value === '') delete ms.custom[el]; else if (scSel.value !== 'num') ms.custom[el] = scSel.value; ms.zoom = null; applyScene(env, ms); env.rerender(); });
    let coupled = null;
    if (el !== 'H' && (n.couplings || []).some((c) => [xd.symbols[c.i], xd.symbols[c.j]].includes(el) && [xd.symbols[c.i], xd.symbols[c.j]].includes('H'))) {
      const c = h('input', { type: 'checkbox', checked: ms.coupled });
      c.addEventListener('change', () => { ms.coupled = c.checked; env.rerender(); });
      coupled = h('label', { class: 'calc-check' }, c, h('span', { text: '¹H eşleşmeli' }));
    }
    const { sys, absolute } = systemOf(xd, el, { custom: ms.custom, average: ms.average, exchange: ms.exchange, decouple: el === 'H' ? [] : ms.coupled ? [] : ['H'] });
    const res = S().lines(sys, { mhz: ms.mhz });
    const sec = h('div', { class: 'calc-spec' });
    const lbl = (t, x) => h('label', { class: 'calc-pl-opt' }, h('span', { text: t }), x);
    sec.append(h('div', { class: 'calc-sec-head' }, h('h4', { text: `${nucLabel(el)} NMR spektrumu` }), h('span', { class: 'muted', text: ms.exp && ms.exp.unit === 'ppm' ? `deneysel: ${ms.exp.name}` : `${fmt(res.sf, 0)} MHz` })),
      h('div', { class: 'calc-vib-ctl' }, lbl('Çekirdek', nucSel), lbl('Alan (¹H)', fSel), lbl('Genişlik (Hz)', lwIn), scales.length > 1 || numeric ? lbl('Ölçek', scSel) : null, lbl('σ referans', refIn),
        el === 'H' ? lbl('Ortalama', avg) : null, el === 'H' ? lbl('OH, NH', ex) : null, coupled, ...expControls(env, ms, 'ppm')));
    const holder = h('div', { class: 'calc-plot calc-spec-plot calc-nmr-plot' });
    sec.append(holder);
    let plot = null;
    if (!res.lines.length) holder.append(h('p', { class: 'muted', text: 'Çizilecek sinyal yok.' }));
    else if (M3D.Plot) {
      const cv = S().curve(res, { lw: ms.lw });
      let ymax = 0;
      for (const v of cv.y) ymax = Math.max(ymax, v);
      const sig0 = S().signals(sys);
      const list = [{ name: 'Şiddet', x: Array.from(cv.x), y: Array.from(cv.y, (v) => v / (ymax || 1)), pickable: false },
        { name: 'Sinyal', sticks: true, markers: true, x: sig0.map((s) => s.ppm), y: sig0.map(() => 0) }];
      if (ms.exp && ms.exp.unit === 'ppm') list.push({ name: `Deneysel: ${ms.exp.name}`, x: ms.exp.x, y: ms.exp.y, pickable: false, dash: [5, 4] });
      plot = M3D.Plot.create(holder, {
        xLabel: absolute ? '−σ (ppm)' : 'δ (ppm)', yLabel: 'Bağıl şiddet', invertX: true, zoom: true, yMin: 0, yMax: 1, series: list,
        ariaLabel: `${nucLabel(el)} NMR spektrumu`, tipX: (x) => `δ ${fmt(x, 3)} ppm`,
        tipY: (_y, i) => (sig0[i] ? `${sig0[i].n}${el} · ${atomNames(xd, sig0[i].atoms)}` : ''),
        onPick: (_s, i) => { if (sig0[i]) { ms.sel = sig0[i].atoms.slice(); applyScene(env, ms); env.rerender(); } },
        highlight: ms.sel ? { s: 1, i: sig0.findIndex((s) => s.atoms.some((a) => ms.sel.includes(a))) } : null, onZoom: (z) => { ms.zoom = z; },
      });
      if (ms.zoom) plot.setZoom(ms.zoom);
      if (env.addPlot) env.addPlot(plot);
    }
    const base = `${env.base}-${S().MASS[el] || ''}${el}-nmr`;
    sec.append(saveRow(env, () => plot, base, 'Spektrumu kaydet:', `nmr:${ms.nuc}`));
    box.append(sec);
    if (absolute) box.append(h('p', { class: 'calc-note', text: `${nucLabel(el)} için kayma referansı yok: eksen −σ (mutlak perdeleme). σ referansı alanına kendi değerinizi yazabilirsiniz.` }));
    else if (ref) box.append(h('p', { class: 'calc-note muted', text: ref.source === 'custom' ? `Referans: girilen σ = ${fmt(ref.sigma, 2)} ppm.` : ref.source === 'scaled' ? `Doğrusal ölçekleme: δ = (σ − ${fmt(ref.sigma, 2)}) / ${fmt(ref.slope, 4)} (${ref.cite}). Katsayılar küçük organik moleküllere ve B3LYP/6-311+G(2d,p) geometrisine göre uyduruldu.` : `Referans: ${ref.compound}, aynı düzeyde σ = ${fmt(ref.sigma, 2)} ppm${ref.delta ? ` ve δ = ${fmt(ref.delta, 1)} ppm` : ''} (ölçek: ${ref.scale}).` }));
    if (el === 'H' && hasJ) {
      const fo = res.clusters.filter((c) => !c.exact && c.groups.length > 1).length;
      box.append(h('p', { class: 'calc-note muted', text: fo ? `${fo} büyük spin kümesi birinci derece yarılma ile, kalanı tam kuantum çözümle çizildi.` : 'Spin–spin yarılmaları tam kuantum çözümdür (ikinci derece etkiler dahil). Doğal bolluğu düşük çekirdeklerin (¹³C, ¹⁵N, ²⁹Si) uydu çizgileri çizilmez.' }));
    }

    /* Sinyal listesi */
    const sig = S().signals(sys);
    const rows = sig.map((s) => h('tr', { class: ms.sel && s.atoms.some((a) => ms.sel.includes(a)) ? 'sel' : null, tabindex: '0', 'data-atoms': s.atoms.join(' '),
      onclick: () => { ms.sel = s.atoms.slice(); applyScene(env, ms); env.rerender(); },
      onkeydown: (e) => { if (e.key === 'Enter') { ms.sel = s.atoms.slice(); applyScene(env, ms); env.rerender(); } } },
    h('th', { class: 'num', text: fmt(s.ppm, el === 'H' ? 2 : 1) }), h('td', { class: 'num', text: `${s.n}${el}` }), h('td', { text: s.exchange && s.mult === 's' ? 'geniş s' : s.mult }),
    h('td', { text: s.J.length ? s.J.map((x) => `${fmt(x.J, 1)}${x.n > 1 ? ` (${x.n}${x.el})` : x.el !== el ? ` (${x.el})` : ''}`).join(', ') : '—' }), h('td', { class: 'muted', text: atomNames(xd, s.atoms) })));
    box.append(h('h4', { text: 'Sinyaller' }), table(h, [num(absolute ? '−σ (ppm)' : 'δ (ppm)'), num('Sayı'), 'Çokluk', 'J (Hz)', 'Atomlar'], rows, 'calc-td-table calc-nmr-sig'));
    const line = S().reportLine(sig, { nucleus: el, mhz: ms.mhz, solvent: xd.solvent && xd.solvent.name ? xd.solvent.name : '', fmt: (v, d) => fmt(v, d) });
    if (!absolute) {
      box.append(h('div', { class: 'calc-card calc-nmr-line' }, h('p', { text: line }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'Kopyala', onclick: async (e) => { try { await (e.target.ownerDocument.defaultView || root).navigator.clipboard.writeText(line); if (env.toast) env.toast('Sinyal listesi kopyalandı', 'success'); } catch { if (env.toast) env.toast('Panoya kopyalanamadı', 'error'); } } })));
    }

    /* Perdeleme tablosu */
    const showLab = h('input', { type: 'checkbox', checked: ms.labels });
    showLab.addEventListener('change', () => { ms.labels = showLab.checked; applyScene(env, ms); });
    const sh = (n.shieldings || []).filter((s) => s.el === el);
    box.append(h('details', { class: 'calc-det', open: true }, h('summary', { text: `Perdeleme tensörleri (${nucLabel(el)})` }),
      env.scene ? h('label', { class: 'calc-check' }, showLab, h('span', { text: 'Kaymaları 3B yapıda göster' })) : null,
      table(h, ['Atom', num('δ (ppm)'), num('σ iz. (ppm)'), num('Δσ (ppm)'), num('σ₁₁'), num('σ₂₂'), num('σ₃₃'), num('Dia'), num('Para')],
        sh.map((s) => h('tr', {}, h('th', { text: `${s.el}${s.atom + 1}` }), ...[ref ? delta(s.iso, ref) : null, s.iso, s.aniso, ...s.principal, s.dia, s.para].map((v) => h('td', { class: 'num', text: fmt(v, 2) })))))));

    /* J tablosu */
    if (hasJ) {
      const js = n.couplings.slice().sort((a, b) => Math.abs(b.J_Hz) - Math.abs(a.J_Hz));
      const full = js.some((c) => c.parts_Hz && c.parts_Hz.pso != null);
      const shown = js.filter((c) => Math.abs(c.J_Hz) >= 0.05).slice(0, 200);
      box.append(h('details', { class: 'calc-det', open: js.length <= 40 }, h('summary', { text: `J eşleşmeleri (${js.length})` }),
        table(h, ['Çift', num('Bağ'), num('J (Hz)'), ...(full ? [num('Değme'), num('Spin–dipol'), num('Para yörünge'), num('Dia yörünge')] : []), num('K (10¹⁹ T² J⁻¹)')],
          shown.map((c) => h('tr', {}, h('th', { text: `${xd.symbols[c.i]}${c.i + 1}–${xd.symbols[c.j]}${c.j + 1}` }), h('td', { class: 'num', text: c.nbonds == null ? '—' : String(c.nbonds) }), h('td', { class: 'num', text: fmt(c.J_Hz, 2) }),
            ...(full ? ['fc', 'sd', 'pso', 'dso'].map((k) => h('td', { class: 'num muted', text: fmt(c.parts_Hz[k], 2) })) : []), h('td', { class: 'num', text: fmt(c.K_SI, 2) }))))));
    }
    if (n.nics && n.nics.length) {
      box.append(h('h4', { text: 'NICS (ppm)' }), table(h, ['Halka', num('NICS(0)'), num('NICS(1)'), num('NICS(0)zz'), num('NICS(1)zz')],
        n.nics.map((r, i) => h('tr', {}, h('th', { text: `${i + 1}: ${atomNames(xd, r.atoms)}` }), ...[r.nics0, r.nics1, r.nics0_zz, r.nics1_zz].map((v) => h('td', { class: 'num', text: fmt(v, 2) })))), 'calc-nics'),
      h('p', { class: 'calc-note muted', text: 'Negatif değer aromatik (diatropik), pozitif değer antiaromatik (paratropik) halka akımını gösterir; NICS(1)zz σ iskeletinden en az etkilenen ölçüttür.' }));
    }
    if (n.magnetizability) {
      const x = n.magnetizability;
      box.append(h('h4', { text: 'Manyetik duygunluk' }), h('dl', { class: 'calc-kv calc-chi' }, h('dt', { text: 'χ (izotropik)' }), h('dd', { text: `${fmt(x.iso_cgs, 1)} × 10⁻⁶ cm³/mol (${fmt(x.iso_au, 3)} au)` }),
        h('dt', { text: 'Δχ (anizotropi)' }), h('dd', { text: `${fmt(x.aniso_cgs, 1)} × 10⁻⁶ cm³/mol` })));
    }
    if (n.efg) box.append(...efgSection(env, xd, n.efg));
    box.append(h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Tablolar:' }),
      h('button', { type: 'button', class: 'btn ghost small', text: 'CSV', onclick: () => env.saveOutput && env.saveOutput(nmrCSV(xd, ms.custom), `${env.base}-nmr.csv`, 'text') })));
  }

  const atomNames = (xd, atoms) => atoms.map((a) => `${xd.symbols[a]}${a + 1}`).join(', ');

  function efgSection(env, xd, efg) {
    const { h } = env;
    const fmt = (v, d) => (v == null || !Number.isFinite(v) ? '—' : U().fmt(v, d));
    return [h('h4', { text: 'Dört kutup eşleşmesi' }), table(h, ['Çekirdek', num('C_Q (MHz)'), num('η'), num('V_zz (au)')],
      efg.map((e) => h('tr', {}, h('th', { text: `${e.isotope ? sup(e.isotope) : ''}${e.el}${e.atom + 1}` }), h('td', { class: 'num', text: fmt(e.CQ_MHz, 3) }), h('td', { class: 'num', text: fmt(e.eta, 3) }), h('td', { class: 'num', text: fmt(e.Vzz_au, 4) }))), 'calc-efg'),
    h('p', { class: 'calc-note muted', text: 'C_Q = e²qQ/h; çekirdek dört kutup momentleri Pyykkö (2008). Dört kutup momenti olmayan çekirdeklerde yalnız alan gradyanı verilir.' })];
  }

  /** 3B sahnede seçili sinyalin atomları ve isteğe bağlı kayma etiketleri. */
  function applyScene(env, ms) {
    if (!env.scene) return;
    const xd = env.data;
    if (ms.labels && xd.kind === 'nmr') {
      const lab = xd.symbols.map(() => null);
      for (const el of nucleiOf(xd)) {
        const ref = refOf(xd.nmr, el, ms.custom);
        for (const s of xd.nmr.shieldings) if (s.el === el && ref) lab[s.atom] = U().fmt(delta(s.iso, ref), el === 'H' ? 2 : 1);
      }
      env.scene.set('charges', { labels: lab, colors: null });
    } else env.scene.set('charges', null);
    env.scene.set('marks', ms.sel && ms.sel.length ? ms.sel.slice() : null);
    env.scene.apply();
  }

  function renderEpr(box, env, ms) {
    const { h } = env;
    const xd = env.data;
    const e = xd.epr;
    const fmt = (v, d = 2) => (v == null || !Number.isFinite(v) ? '—' : U().fmt(v, d));
    box.append(h('p', { class: 'calc-note' }, h('b', { text: 'EPR: ' }), h('span', { text: [`S = ${e.S % 1 ? `${2 * e.S}/2` : e.S}`, xd.method, xd.solvent && xd.solvent.label].filter(Boolean).join(' · ') })));
    for (const w of xd.warnings.filter((x) => /^W_(ZFS|EPR|SPIN)/.test(x.code || ''))) box.append(h('div', { class: 'calc-warn', text: w.msg }));
    const gIso = e.g ? e.g.iso : S().G_E;
    const hfc = e.hfc || [];
    const canPowder = !!(e.g && e.g.tensor);
    if (!canPowder && ms.epr === 'powder') ms.epr = 'iso';
    const mode = h('select', { 'aria-label': 'Örnek', 'data-mag': 'epr' }, h('option', { value: 'iso', selected: ms.epr === 'iso', text: 'Çözelti (izotropik)' }), canPowder ? h('option', { value: 'powder', selected: ms.epr === 'powder', text: 'Donmuş çözelti, toz' }) : null);
    mode.addEventListener('change', () => { ms.epr = mode.value; ms.elw = null; ms.zoom = null; env.rerender(); });
    const band = h('select', { 'aria-label': 'Mikrodalga bandı', 'data-mag': 'band' }, BANDS.map((b) => h('option', { value: String(b.ghz), selected: b.ghz === ms.band, text: b.label })));
    band.addEventListener('change', () => { ms.band = Number(band.value); ms.zoom = null; env.rerender(); });
    const lw = ms.elw != null ? ms.elw : ms.epr === 'powder' ? 0.5 : 0.05;
    const lwIn = h('input', { type: 'number', class: 'calc-num', min: '0.005', max: '20', step: '0.01', value: String(lw), 'aria-label': 'Çizgi genişliği, tepeden tepeye (mT)', 'data-mag': 'elw' });
    lwIn.addEventListener('change', () => { const v = Number(lwIn.value); if (v >= 0.005 && v <= 20) { ms.elw = v; env.rerender(); } });
    const nb = S().bondsOf(xd.symbols, xd.xyz);
    const groups = S().eprGroups(hfc, S().topoClasses(xd.symbols, nb));
    let r;
    if (ms.epr === 'powder') r = S().eprPowder({ g: e.g.tensor, nuclei: hfc.map((x) => ({ A: x.tensor_MHz, I: x.I })), ghz: ms.band, lw });
    else r = S().eprIsotropic({ g: gIso, groups: naturalGroups(groups), ghz: ms.band, lw });
    const lbl = (t, x) => h('label', { class: 'calc-pl-opt' }, h('span', { text: t }), x);
    const sec = h('div', { class: 'calc-spec' }, h('div', { class: 'calc-sec-head' }, h('h4', { text: 'EPR spektrumu' }), h('span', { class: 'muted', text: ms.exp && ms.exp.unit === 'mT' ? `deneysel: ${ms.exp.name}` : 'birinci türev' })),
      h('div', { class: 'calc-vib-ctl' }, lbl('Örnek', mode), lbl('Bant', band), lbl('Genişlik (mT)', lwIn), ...expControls(env, ms, 'mT')));
    const holder = h('div', { class: 'calc-plot calc-spec-plot calc-epr-plot' });
    sec.append(holder);
    let plot = null;
    if (M3D.Plot) {
      const list = [{ name: 'dχ″/dB', x: Array.from(r.x), y: Array.from(r.y), pickable: false }];
      if (ms.exp && ms.exp.unit === 'mT') list.push({ name: `Deneysel: ${ms.exp.name}`, x: ms.exp.x, y: ms.exp.y, pickable: false, dash: [5, 4] });
      plot = M3D.Plot.create(holder, { xLabel: 'Manyetik alan (mT)', yLabel: 'dχ″/dB (bağıl)', series: list, zoom: true, yMin: -1, yMax: 1, ariaLabel: 'EPR spektrumu', tipX: (x) => `${fmt(x, 3)} mT`, onZoom: (z) => { ms.zoom = z; } });
      if (ms.zoom) plot.setZoom(ms.zoom);
      if (env.addPlot) env.addPlot(plot);
    }
    sec.append(saveRow(env, () => plot, `${env.base}-epr`, 'Spektrumu kaydet:'));
    box.append(sec);
    box.append(h('p', { class: 'calc-note muted', text: ms.epr === 'powder'
      ? `En güçlü ${r.used} çekirdeğin yarılması açıkça, kalan ${r.folded} çekirdek çizgi genişliğinde hesaba katıldı. ¹³C ve ¹⁷O doğal bollukta görünmez; toz görünümünde etiketli sayılır.`
      : 'Doğal bolluğu düşük çekirdekler (¹³C, ¹⁷O, ²⁹Si, ³³S) spektruma katılmaz; değerleri tabloda verilir.' }));
    if (e.g) {
      const g = e.g;
      box.append(h('h4', { text: 'g tensörü' }), table(h, ['', num('g₁'), num('g₂'), num('g₃'), num('g izotropik')], [
        h('tr', {}, h('th', { text: 'g' }), ...g.principal.map((v) => h('td', { class: 'num', text: fmt(v, 5) })), h('td', { class: 'num', text: fmt(g.iso, 5) })),
        h('tr', {}, h('th', { text: 'Δg (ppm)' }), ...g.shift_ppm.map((v) => h('td', { class: 'num', text: fmt(v, 0) })), h('td', { class: 'num', text: fmt(g.shift_iso_ppm, 0) })),
      ], 'calc-gt'));
      const c = g.contrib_ppm || {};
      box.append(h('p', { class: 'calc-note muted', text: `Δg = g − gₑ (gₑ = ${fmt(g.ge, 6)}). İzotropik katkılar: spin–yörünge ${fmt(c.oz, 0)}, kütle düzeltmesi ${fmt(c.rmc, 0)}, ayar düzeltmesi ${fmt(c.gc, 0)} ppm.` }));
    }
    if (hfc.length) {
      const k = S().MT_PER_MHZ / gIso;
      const list = hfc.slice().sort((a, b) => Math.abs(b.iso_MHz) - Math.abs(a.iso_MHz));
      box.append(h('h4', { text: 'Aşırı ince yapı tensörleri' }), table(h, ['Çekirdek', num('A izotropik (MHz)'), num('(mT)'), num('A₁'), num('A₂'), num('A₃'), num('Değme'), num('Yörünge')],
        list.map((a) => h('tr', {}, h('th', { text: `${sup(a.isotope)}${a.el}${a.atom + 1}` }), h('td', { class: 'num', text: fmt(a.iso_MHz, 2) }), h('td', { class: 'num', text: fmt(a.iso_MHz * k, 3) }),
          ...a.principal_MHz.map((v) => h('td', { class: 'num', text: fmt(v, 1) })), h('td', { class: 'num muted', text: fmt(a.fc_MHz, 2) }), h('td', { class: 'num muted', text: fmt(a.orb_iso_MHz, 2) }))), 'calc-hfc'));
    }
    if (e.efg) box.append(...efgSection(env, xd, e.efg));
    box.append(h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Tablolar:' }),
      h('button', { type: 'button', class: 'btn ghost small', text: 'CSV', onclick: () => env.saveOutput && env.saveOutput(eprCSV(xd), `${env.base}-epr.csv`, 'text') })));
  }
  /** Çözelti spektrumunda görünen (bolluğu yüksek) manyetik çekirdekler. */
  const RARE = new Set(['C', 'O', 'Si', 'S']);
  const naturalGroups = (groups) => groups.filter((g) => !RARE.has(g.el));

  const q = (v) => (v == null || (typeof v === 'number' && !Number.isFinite(v)) ? '' : String(v));
  function nmrCSV(xd, custom) {
    const n = xd.nmr;
    const out = [['atom', 'element', 'delta_ppm', 'sigma_iso_ppm', 'delta_sigma_ppm', 'sigma11', 'sigma22', 'sigma33', 'dia', 'para', 'sigma_ref', 'referans'].join(',')];
    for (const s of n.shieldings || []) {
      const ref = refOf(n, s.el, custom);
      out.push([s.atom + 1, s.el, q(ref ? delta(s.iso, ref) : null), q(s.iso), q(s.aniso), ...s.principal.map(q), q(s.dia), q(s.para), q(ref && ref.sigma), `"${ref ? (ref.source === 'scaled' ? `eğim ${ref.slope}` : ref.compound || 'özel') : ''}"`].join(','));
    }
    if ((n.couplings || []).length) {
      out.push('', 'atom_i,atom_j,bag_sayisi,J_Hz,FC,SD,PSO,DSO,K_1e19');
      for (const c of n.couplings) out.push([`${xd.symbols[c.i]}${c.i + 1}`, `${xd.symbols[c.j]}${c.j + 1}`, q(c.nbonds), q(c.J_Hz), ...['fc', 'sd', 'pso', 'dso'].map((k) => q((c.parts_Hz || {})[k])), q(c.K_SI)].join(','));
    }
    if (n.nics) { out.push('', 'halka,NICS0,NICS1,NICS0zz,NICS1zz'); n.nics.forEach((r) => out.push([`"${atomNames(xd, r.atoms)}"`, q(r.nics0), q(r.nics1), q(r.nics0_zz), q(r.nics1_zz)].join(','))); }
    if (n.magnetizability) out.push('', 'chi_iso_1e-6cm3mol,delta_chi', [q(n.magnetizability.iso_cgs), q(n.magnetizability.aniso_cgs)].join(','));
    if (n.efg) out.push('', ...efgCSV(n.efg));
    return out.join('\n') + '\n';
  }
  const efgCSV = (efg) => ['atom,element,izotop,CQ_MHz,eta,Vzz_au', ...efg.map((e) => [e.atom + 1, e.el, q(e.isotope), q(e.CQ_MHz), q(e.eta), q(e.Vzz_au)].join(','))];
  function eprCSV(xd) {
    const e = xd.epr;
    const out = [];
    if (e.g) out.push('g1,g2,g3,g_iso', [...e.g.principal, e.g.iso].map(q).join(','), '');
    if (e.hfc) {
      out.push('atom,element,izotop,A_iso_MHz,A1,A2,A3,degme,yorunge');
      for (const a of e.hfc) out.push([a.atom + 1, a.el, a.isotope, q(a.iso_MHz), ...a.principal_MHz.map(q), q(a.fc_MHz), q(a.orb_iso_MHz)].join(','));
    }
    if (e.efg) out.push('', ...efgCSV(e.efg));
    return out.join('\n') + '\n';
  }

  /** Özet sekmesi satırı. */
  function summaryLine(xd) {
    const fmt = (v, d) => U().fmt(v, d);
    if (xd.kind === 'epr') {
      const e = xd.epr;
      const top = (e.hfc || []).slice().sort((a, b) => Math.abs(b.iso_MHz) - Math.abs(a.iso_MHz))[0];
      return [e.g ? `g = ${fmt(e.g.iso, 4)}` : null, top ? `en büyük A: ${sup(top.isotope)}${top.el}${top.atom + 1} ${fmt(top.iso_MHz, 1)} MHz` : null].filter(Boolean).join('; ');
    }
    const parts = [];
    for (const el of ['H', 'C', 'F', 'P', 'N']) {
      const v = [...shifts(xd.nmr, el).values()];
      if (!v.length) continue;
      const lo = Math.min(...v);
      const hi = Math.max(...v);
      const d = el === 'H' ? 2 : 1;
      parts.push(`${nucLabel(el)} δ ${hi - lo < 0.05 ? fmt(lo, d) : `${fmt(lo, d)} … ${fmt(hi, d)}`} ppm`);
      if (parts.length === 3) break;
    }
    return parts.join('; ') || `${(xd.nmr.shieldings || []).length} çekirdeğin perdelemesi`;
  }

  M3D.CalcMagnetic = { META, noResponse, J_SETS, J_MODES, defaults, SETUP_KEYS, stepOptions, validate, cost, sanitize, extract, refOf, scalesOf, SCALING, shifts, systemOf, readExperiment, buildSetup, render, nmrCSV, eprCSV, summaryLine };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcMagnetic;
})(typeof window !== 'undefined' ? window : globalThis);
