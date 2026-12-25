/*
 * Konformer araması: kurulum alanları, adım seçenekleri, doğrulama, maliyet; sonuç sekmesi (konformer tablosu,
 * çakıştırma, topluluk büyüklükleri, Boltzmann ağırlıklı IR, Raman, VCD, UV-Vis, ECD ve NMR spektrumları).
 *
 * Sürücü (engines/driver/molview_qm/tasks/conformers.py) her konformerin enerjisini, dejenereliğini (ayna eşi) ve
 * spektrum verisini yazar; sıcaklık ve ağırlık türü (E ya da G) burada değiştirilir, ortalamalar yeniden hesaplanır.
 * G yalnız hesaplandığı sıcaklıkta geçerlidir: T değişince ağırlıklar ΔE'ye göre alınır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const req = (name, file) => () => M3D[name] || (typeof require === 'function' ? require(file) : null);
  const U = req('QMUnits', './qm-units.js');
  const SP = req('Spectrum', './spectrum.js');
  const D = req('CalcData', './calc-data.js');
  const XE = req('CalcExcited', './calc-excited.js');
  const MG = req('CalcMagnetic', './calc-magnetic.js');
  const S = req('NmrSim', './nmr-sim.js');

  const R_KCAL = 1.987204259e-3; // kcal/(mol·K)
  const KCAL_KJ = 4.184;
  const HARTREE_KCAL = 627.5094740631;
  const HC_EV_NM = 1239.841984;
  const OVERLAY_MAX = 12;
  const COLORS = ['#2563eb', '#d97706', '#0f766e', '#be185d', '#6d28d9', '#65a30d', '#0891b2', '#b91c1c', '#a16207', '#4338ca', '#15803d', '#475569'];
  const INK = '#111827'; // topluluk eğrisi, konformer renklerinden ayrı
  const REFINE = [{ key: 'opt', label: 'İyileştirme' }, { key: 'sp', label: 'Tek nokta' }];
  const WEIGHTS = [{ key: 'E', label: 'E (elektronik enerji)' }, { key: 'G', label: 'G (serbest enerji)' }];
  const STAGE = { ff: 'Kuvvet alanı ön elemesi', tb: 'Yarı-ampirik iyileştirme', refine: 'Seçilen düzey', freq: 'Frekanslar', spectra: 'Spektrumlar' };
  const SPEC = [{ key: 'ir', label: 'IR' }, { key: 'raman', label: 'Raman' }, { key: 'vcd', label: 'VCD' }, { key: 'uv', label: 'UV-Vis' }, { key: 'ecd', label: 'ECD' }, { key: 'nmr', label: 'NMR' }];

  function defaults() {
    return {
      cfMax: 200, cfWindow: 6, cfKeep: 50, cfRmsd: 0.25, cfTop: 10, cfRefine: 'opt', cfRings: true, cfAmide: false, cfChem: true, cfFreq: false, cfWeights: 'E',
      cfTemp: 298.15, cfIr: false, cfRaman: false, cfVcd: false, cfUv: false, cfNmr: false, cfNmrJ: false, cfStates: 15,
    };
  }
  const SETUP_KEYS = Object.keys(defaults());
  const NUM = {
    cfMax: [1, 5000, 'Başlangıç yapısı sayısı', true], cfWindow: [0.1, 100, 'Enerji penceresi'], cfKeep: [1, 1000, 'En çok konformer sayısı', true], cfRmsd: [0.01, 2, 'RMSD eşiği'],
    cfTop: [1, 200, 'İnceltilecek konformer sayısı', true], cfTemp: [1, 5000, 'Sıcaklık'], cfStates: [1, 100, 'Durum sayısı', true],
  };
  const isAb = (m) => m === 'hf' || m === 'dft';
  const isLocal = (m) => ['gfn0', 'gfn1', 'gfn2', 'gfnff'].includes(m); // tek aşama ya da kuvvet alanı: ayrı inceltme yok
  const needFreq = (m) => !!(m.cfFreq || m.cfWeights === 'G' || m.cfIr || m.cfRaman || m.cfVcd);

  function stepOptions(model, type) {
    if (type !== 'conformers') return {};
    const m = { ...defaults(), ...model };
    const n = (k) => { const [lo, hi, , int] = NUM[k]; const v = Number(m[k]); return !Number.isFinite(v) ? defaults()[k] : Math.max(lo, Math.min(hi, int ? Math.round(v) : v)); };
    const o = { max_start: n('cfMax'), window: n('cfWindow'), max_keep: n('cfKeep'), rmsd: n('cfRmsd'), temperature: n('cfTemp'), rings: m.cfRings !== false, weights: m.cfWeights === 'G' ? 'G' : 'E' };
    if (m.cfAmide) o.amide = true;
    if (!isLocal(m.method)) { o.top = n('cfTop'); o.refine = m.cfRefine === 'sp' ? 'sp' : 'opt'; }
    if (needFreq(m)) o.freq = true;
    const sp = [];
    if (m.cfIr) sp.push('ir');
    if (isAb(m.method)) {
      if (m.cfRaman) sp.push('raman');
      if (m.cfVcd) sp.push('vcd');
      if (m.cfUv) { sp.push('uv'); o.nstates = n('cfStates'); }
      if (m.cfNmr) { sp.push('nmr'); if (m.cfNmrJ) o.nmr_j = true; }
    }
    if (sp.length) o.spectra = sp;
    return o;
  }

  /** Halka dışı, iki ucu da dallı ağır atom bağları (kaba sayım: çoklu bağlar uzunluktan ayrılır). */
  function rotorCount(atoms) {
    if (!atoms || atoms.length < 4 || !S()) return 0;
    const sym = atoms.map((a) => a[0]);
    const xyz = atoms.map((a) => [a[1], a[2], a[3]]);
    const nb = S().bondsOf(sym, xyz);
    const heavy = (i) => nb[i].filter((j) => sym[j] !== 'H');
    const R = { C: 0.76, N: 0.71, O: 0.66, S: 1.05, P: 1.07, Si: 1.11 };
    let n = 0;
    for (let i = 0; i < sym.length; i++) {
      for (const j of nb[i]) {
        if (j <= i || sym[i] === 'H' || sym[j] === 'H' || nb[i].length < 2 || nb[j].length < 2) continue;
        // Uçta yalnız H olan karbonlar (CH₃) yeni konformer vermez; OH ve NH₂ verir
        if ((sym[i] === 'C' && heavy(i).length < 2) || (sym[j] === 'C' && heavy(j).length < 2)) continue;
        const d = Math.hypot(...[0, 1, 2].map((k) => xyz[i][k] - xyz[j][k]));
        if (Math.exp(((R[sym[i]] || 1.2) + (R[sym[j]] || 1.2) - d) / 0.3) >= 1.5) continue;
        // Halka: bağ kesilince uçlar hâlâ bağlı mı?
        const seen = new Set([i]);
        const q = [i];
        while (q.length) { const u = q.pop(); for (const w of nb[u]) if (!seen.has(w) && !((u === i && w === j) || (u === j && w === i))) { seen.add(w); q.push(w); } }
        if (!seen.has(j)) n++;
      }
    }
    return n;
  }

  function validate(model, mol) {
    const errors = [];
    const warnings = [];
    if (model.jobType !== 'conformers') return { errors, warnings };
    const m = { ...defaults(), ...model };
    for (const [k, [lo, hi, name, int]] of Object.entries(NUM)) {
      const v = Number(m[k]);
      if (m[k] === '' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) errors.push({ code: 'E_INPUT', msg: `${name} ${String(lo).replace('.', ',')}–${hi} aralığında ${int ? 'tam sayı ' : ''}olmalı` });
    }
    const atoms = (mol && mol.atoms) || [];
    if (atoms.length && atoms.length < 3) errors.push({ code: 'E_INPUT', msg: 'Konformer araması için en az üç atom gerekir' });
    if (atoms.some((a) => D().Z && D().Z[a[0]] > 86)) errors.push({ code: 'E_ELEMENT', msg: 'Ön eleme yöntemleri radona (Z = 86) kadar elementleri kapsar' });
    if (!isAb(m.method) && (m.cfUv || m.cfNmr || m.cfRaman || m.cfVcd)) errors.push({ code: 'E_UNSUP', msg: 'Raman, VCD, UV-Vis, ECD ve NMR ortalamaları HF ya da DFT düzeyi gerektirir', fix: { cfUv: false, cfNmr: false, cfRaman: false, cfVcd: false } });
    if (isAb(m.method) && m.cfVcd && M3D.CalcSetup && M3D.CalcSetup.numericHessian(m)) errors.push({ code: 'E_UNSUP', msg: 'VCD analitik ikinci türev gerektirir; bu kurulumda Hessian sayısal hesaplanır', fix: { cfVcd: false } });
    if (isAb(m.method) && String(m.field || '').trim()) errors.push({ code: 'E_UNSUP', msg: 'Konformer aramasında dış elektrik alanı verilemez', fix: { field: '' } });
    if (m.cfNmr && Number(m.mult) > 1) warnings.push({ code: 'W_NMR_OPEN', msg: 'Açık kabukta yalnız yörünge perdelemesi verilir; J eşleşmesi ve değme kayması hesaplanmaz' });
    for (const [on, type] of [[m.cfNmr, 'nmr']]) {
      if (!on || !isAb(m.method) || !MG()) continue;
      for (const e of MG().validate({ ...m, jobType: type, nmrJ: m.cfNmrJ ? 'H' : 'none' }, mol).errors) errors.push(e);
    }
    const rot = rotorCount(atoms);
    if (atoms.length && rot === 0 && atoms.length >= 3 && !hasRing(atoms)) warnings.push({ code: 'W_CONF_RIGID', msg: 'Dönebilir bağ ya da esnek halka görünmüyor: molekül büyük olasılıkla tek konformerlidir' });
    if (Math.pow(3, rot) > 20 * Number(m.cfMax)) warnings.push({ code: 'W_CONF_MANY', msg: `Yaklaşık ${rot} dönebilir bağ var: olası biçimlerin küçük bir bölümü denenir, başlangıç sayısını artırmak isteyebilirsiniz` });
    if (m.method === 'gfnff') warnings.push({ code: 'W_CONF_FF', msg: 'Kuvvet alanı sıralaması kabadır; ağırlıklar için GFN2 ya da DFT önerilir' });
    return { errors, warnings };
  }
  function hasRing(atoms) {
    const nb = S().bondsOf(atoms.map((a) => a[0]), atoms.map((a) => [a[1], a[2], a[3]]));
    const edges = nb.reduce((t, x) => t + x.length, 0) / 2;
    const seen = new Set();
    let comp = 0;
    nb.forEach((_, i) => { if (seen.has(i)) return; comp++; const q = [i]; seen.add(i); while (q.length) for (const w of nb[q.pop()]) if (!seen.has(w)) { seen.add(w); q.push(w); } });
    return edges > nb.length - comp;
  }

  /** Tahmini süre (sn). sp: hesabın düzeyinde bir enerji, grad: enerji + gradyan, hess: frekans. */
  function cost(model, natoms, { sp, grad, hess }, mol, threads = 4) {
    if (model.jobType !== 'conformers') return 0;
    const m = { ...defaults(), ...model };
    const rot = rotorCount(mol && mol.atoms);
    const starts = Math.min(Number(m.cfMax) || 200, Math.max(1, Math.pow(3, rot)) * (mol && mol.atoms && hasRing(mol.atoms) ? 10 : 1)) + (m.cfChem ? 10 : 0);
    const kept = Math.max(1, Math.min(Number(m.cfKeep) || 50, starts / 4));
    const s = natoms / 15;
    let t = 2 + ((starts * 0.02 * Math.pow(s, 1.5)) + (m.method === 'gfnff' ? 0 : Math.max(1, starts / 2) * 0.06 * Math.pow(s, 2))) / Math.max(1, threads);
    const n = isLocal(m.method) ? kept : Math.min(kept, Number(m.cfTop) || 10);
    if (!isLocal(m.method)) t += n * (m.cfRefine === 'sp' ? sp : 5 * grad);
    if (needFreq(m)) t += n * (isLocal(m.method) || m.cfRefine === 'opt' ? hess : 0.3 * s * s);
    if (isAb(m.method)) {
      if (m.cfRaman) t += n * hess;
      if (m.cfUv) t += Math.min(n, 8) * sp * (1.5 + 0.1 * (Number(m.cfStates) || 15));
      if (m.cfNmr) t += Math.min(n, 8) * sp * (m.cfNmrJ ? 2.5 + 0.12 * natoms : 2.5);
    }
    return t;
  }

  function sanitize(s, setup) {
    for (const [k, [lo, hi]] of Object.entries(NUM)) if (Number.isFinite(s[k]) && s[k] >= lo && s[k] <= hi) setup[k] = s[k];
    for (const k of ['cfRings', 'cfAmide', 'cfChem', 'cfFreq', 'cfIr', 'cfRaman', 'cfVcd', 'cfUv', 'cfNmr', 'cfNmrJ']) if (typeof s[k] === 'boolean') setup[k] = s[k];
    if (s.cfRefine === 'opt' || s.cfRefine === 'sp') setup.cfRefine = s.cfRefine;
    if (s.cfWeights === 'E' || s.cfWeights === 'G') setup.cfWeights = s.cfWeights;
    return setup;
  }

  /** Kimya motorunun konformer üretecinden ek başlangıçlar; üretilemezse boş liste (sürücünün kendi ızgarası yeter). */
  async function chemSeeds(mol, { count = 40 } = {}) {
    const E = M3D.ChemEngine;
    const B = M3D.Build;
    if (!E || !E.available || !E.available() || !E.conformers || !B || mol.atoms.length > 250) return [];
    try {
      const r = await E.conformers(B.toMolblock(B.fromAtoms(mol.atoms)), count);
      return (r.coords || []).filter((c) => c.length === mol.atoms.length).map((c) => c.map((p) => p.map((v) => +v.toFixed(5))));
    } catch { return []; }
  }

  /* ---------- Kurulum bölümü ---------- */
  function buildSetup(env) {
    const { h, opt } = env;
    const M = () => env.model();
    const set = (k, v) => { M()[k] = v; env.changed(); };
    const fieldL = (label, input, title) => h('label', { class: 'calc-field', title: title || null }, h('span', { text: label }), input);
    const inputs = {};
    const numIn = (key, label, step, title) => {
      const [min, max] = NUM[key];
      const i = h('input', { type: 'number', class: 'calc-num', min: String(min), max: String(max), step: String(step), 'data-key': key, 'aria-label': label, onchange: () => set(key, i.value === '' ? '' : Number(i.value)) });
      inputs[key] = i;
      return fieldL(label, i, title);
    };
    const chk = (key, label, title) => {
      const i = h('input', { type: 'checkbox', 'data-key': key, onchange: () => set(key, i.checked) });
      inputs[key] = i;
      return h('label', { class: 'calc-check', title: title || null }, i, h('span', { text: label }));
    };
    const sel = (key, label, list, title) => {
      const i = h('select', { 'data-key': key, 'aria-label': label, onchange: () => set(key, i.value) }, list.map((k) => opt(k.key, k.label)));
      inputs[key] = i;
      return fieldL(label, i, title);
    };
    const refineEls = h('div', { class: 'calc-grid2' }, sel('cfRefine', 'Seçilen düzeyde', REFINE, 'Ön elemeden geçen en kararlı konformerler HF, DFT ya da seçilen yöntemle yeniden hesaplanır'), numIn('cfTop', 'Kaç konformer', 1));
    const raman = chk('cfRaman', 'Raman');
    const vcd = chk('cfVcd', 'VCD', 'Titreşimsel dairesel dikroizm; kiral moleküllerin mutlak konfigürasyonu için');
    const uv = chk('cfUv', 'UV-Vis ve ECD');
    const nmr = chk('cfNmr', 'NMR');
    const nmrJ = chk('cfNmrJ', '¹H–¹H J eşleşmeleri');
    const states = numIn('cfStates', 'Uyarılmış durum', 1);
    const info = h('p', { class: 'calc-note muted' });
    const el = h('div', { class: 'calc-sub calc-conf', 'data-show': 'conformers' },
      h('h4', { text: 'Konformer araması' }),
      h('div', { class: 'calc-grid2' }, numIn('cfMax', 'En çok başlangıç yapısı', 10, 'Dönebilir bağların dihedral ızgarası ve halka biçimleri; sığmazsa rastgele örneklenir'), numIn('cfWindow', 'Enerji penceresi (kcal/mol)', 0.5),
        numIn('cfKeep', 'En çok konformer', 5), numIn('cfRmsd', 'RMSD eşiği (Å)', 0.05, 'Bu değerden yakın yapılar aynı konformer sayılır (simetri eşdeğerleri hesaba katılır)')),
      refineEls,
      h('div', { class: 'calc-checks' }, chk('cfRings', 'Halka biçimlerini de tara'), chk('cfAmide', 'Amit bağlarını da döndür (cis/trans)'), chk('cfChem', 'Kimya motorunun başlangıçlarını ekle', 'Kuvvet alanı tabanlı ikinci bir üreteçten ek başlangıç yapıları')),
      h('div', { class: 'calc-grid2' }, sel('cfWeights', 'Boltzmann ağırlığı', WEIGHTS, 'Serbest enerji için her konformerde frekans hesaplanır'), numIn('cfTemp', 'Sıcaklık (K)', 1)),
      h('h4', { text: 'Topluluk ortalamalı spektrumlar' }),
      h('div', { class: 'calc-checks' }, chk('cfFreq', 'Frekans ve serbest enerji'), chk('cfIr', 'IR'), raman, vcd, uv, nmr, nmrJ), states, info);
    function sync() {
      const m = { ...defaults(), ...M() };
      el.hidden = m.jobType !== 'conformers';
      if (el.hidden) return;
      const doc = el.ownerDocument;
      for (const [k, i] of Object.entries(inputs)) {
        if (i.type === 'checkbox') i.checked = !!m[k];
        else if (!doc || doc.activeElement !== i) i.value = String(m[k]);
      }
      refineEls.hidden = isLocal(m.method);
      const forced = m.cfWeights === 'G' || m.cfIr || m.cfRaman || m.cfVcd;
      inputs.cfFreq.disabled = forced;
      if (forced) inputs.cfFreq.checked = true;
      for (const e of [raman, vcd, uv, nmr]) e.hidden = !isAb(m.method);
      nmrJ.hidden = !isAb(m.method) || !m.cfNmr;
      states.hidden = !isAb(m.method) || !m.cfUv;
      const atoms = env.mol ? (env.mol() || {}).atoms : null;
      const n = rotorCount(atoms);
      info.textContent = `${atoms ? `Yaklaşık ${n} dönebilir bağ. ` : ''}${m.method === 'gfnff' ? 'Yapılar kuvvet alanıyla iyileştirilir ve sıralanır.' : isLocal(m.method) ? 'Yapılar önce kuvvet alanıyla elenir, sonra seçilen yöntemle iyileştirilir.' : 'Yapılar önce kuvvet alanı ve GFN2 ile elenir; en kararlıları seçilen düzeyde hesaplanır.'}`;
    }
    return { els: [el], sync };
  }

  /* ---------- Sonuç verisi ve topluluk matematiği ---------- */
  function extract(rec) {
    const steps = (rec && rec.result && rec.result.steps) || [];
    const step = steps.find((s) => s && s.type === 'conformers' && s.conformers && Array.isArray(s.conformers.list) && s.conformers.list.length);
    if (!step) return null;
    const c = step.conformers;
    const atoms = step.atoms || [];
    const all = (f) => c.list.every(f);
    const has = {
      G: all((r) => Number.isFinite(r.G_Eh)), ir: all((r) => r.ir && Array.isArray(r.ir.ir_kmmol)), raman: all((r) => r.ir && Array.isArray(r.ir.raman_activity)),
      vcd: !c.achiral && all((r) => r.ir && Array.isArray(r.ir.vcd_rot)),
      uv: c.list.some((r) => r.uv && r.uv.length), nmr: c.list.some((r) => r.nmr), ecd: false,
    };
    has.ecd = has.uv && !c.achiral && c.list.some((r) => r.uv && r.uv.some((s) => Number.isFinite(s.R) && Math.abs(s.R) > 1e-6));
    return { c, step, has, atoms, symbols: atoms.map((a) => a[0]), xyz: atoms.map((a) => [a[1], a[2], a[3]]), method: step.method_label || '', solvent: step.solvent || null, warnings: step.warnings || [] };
  }

  /** Boltzmann ağırlıkları: e (kcal/mol), g dejenerelik. Döner: {w, mean, dG, S} — S cal/(mol·K). */
  function boltzmann(e, T, g) {
    const rt = R_KCAL * T;
    const e0 = Math.min(...e);
    const f = e.map((x, i) => (g ? g[i] : 1) * Math.exp(-(x - e0) / rt));
    const q = f.reduce((a, b) => a + b, 0);
    const w = f.map((x) => x / q);
    const mean = w.reduce((a, x, i) => a + x * (e[i] - e0), 0);
    const dG = -rt * Math.log(q);
    return { w, mean, dG, S: ((mean - dG) / T) * 1000 };
  }
  function weightsOf(xd, { T, basis } = {}) {
    const c = xd.c;
    const t = Number(T) > 0 ? Number(T) : c.temperature;
    // G, hesaplandığı sıcaklığa aittir: başka sıcaklıkta E kullanılır
    const useG = (basis || c.weights) === 'G' && xd.has.G && Math.abs(t - c.temperature) < 0.01;
    return { ...boltzmann(c.list.map((r) => (useG ? r.G_Eh : r.E_Eh) * HARTREE_KCAL), t, c.list.map((r) => r.g || 1)), T: t, basis: useG ? 'G' : 'E' };
  }

  /** Spektrum verisi olan konformerler, ağırlıkları yeniden 1'e tamamlanmış. coverage: temsil ettikleri toplam pay. */
  function members(xd, kind, w) {
    const key = kind === 'raman' || kind === 'vcd' ? 'ir' : kind === 'ecd' ? 'uv' : kind;
    const list = xd.c.list.map((r, i) => ({ r, i, w: w[i] })).filter((m) => m.r[key]);
    const sum = list.reduce((a, m) => a + m.w, 0) || 1;
    return { list: list.map((m) => ({ ...m, w: m.w / sum })), coverage: sum };
  }
  const isVib = (kind) => ['ir', 'raman', 'vcd'].includes(kind);
  const maxOf = (a) => { let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); return m; };

  /**
   * Topluluk spektrumu: ortak x ızgarasında her konformerin zarfı ağırlığıyla toplanır.
   * Döner: {x, y, parts: [{i, w, y}] (Σ parts.y = y), sticks, xUnit}. x: IR/Raman/VCD cm⁻¹, UV-Vis/ECD eV.
   */
  function average(xd, kind, w, { fwhm = 12, sigma = 0.3, scale = 1 } = {}) {
    const { list, coverage } = members(xd, kind, w);
    if (!list.length) return null;
    const parts = [];
    let sticks = [];
    let x = null;
    if (isVib(kind)) {
      const key = { ir: 'ir_kmmol', raman: 'raman_activity', vcd: 'vcd_rot' }[kind];
      const val = (f, v) => (kind === 'ir' ? SP().irEpsilon(v) : kind === 'vcd' ? SP().vcdEpsilon(f, v) : v);
      const st = list.map((m) => m.r.ir.freqs_cm.map((f, k) => ({ x: f * scale, y: val(f * scale, m.r.ir[key][k] || 0), i: m.i, k })).filter((s) => s.x > 0));
      const hi = Math.max(500, ...st.flat().map((s) => s.x)) + 200;
      list.forEach((m, k) => {
        const b = SP().broaden(st[k].map((s) => ({ x: s.x, y: s.y * m.w })), { shape: 'lorentz', fwhm, xmin: 0, xmax: hi, step: 1 });
        x = b.x;
        parts.push({ i: m.i, w: m.w, y: b.y });
      });
      sticks = st.flatMap((s, k) => s.map((q) => ({ ...q, y: q.y * list[k].w })));
    } else {
      const f = kind === 'ecd' ? XE().ecd : XE().uvvis;
      const st = list.map((m) => m.r.uv.map((s) => ({ E_eV: s.E_eV, f: (s.f || 0) * m.w, R_velocity: (m.r.g === 2 && xd.c.achiral ? 0 : s.R || 0) * m.w })));
      const es = st.flat().map((s) => s.E_eV);
      const xmin = Math.max(0.5, Math.min(...es) - 4 * sigma);
      const xmax = Math.max(...es) + 4 * sigma;
      list.forEach((m, k) => {
        const b = f(st[k], { sigma, xmin, xmax, points: 1500 });
        x = b.x;
        parts.push({ i: m.i, w: m.w, y: b.y });
      });
      sticks = st.flatMap((s, k) => s.map((q, n) => ({ x: q.E_eV, y: kind === 'ecd' ? q.R_velocity : q.f, i: list[k].i, k: n })));
    }
    const y = new Float64Array(x.length);
    for (const p of parts) for (let i = 0; i < y.length; i++) y[i] += p.y[i];
    return { x, y, parts, sticks, coverage, xUnit: isVib(kind) ? 'cm-1' : 'eV' };
  }

  /** Ağırlıklı perdeleme ve J: hızlı konformer değişimindeki NMR. Tensör bileşenleri ortalanmaz (yönleri konformere bağlı). */
  function averageNmr(xd, w) {
    const { list, coverage } = members(xd, 'nmr', w);
    if (!list.length) return null;
    const sum = (f) => list.reduce((a, m) => { const v = f(m.r.nmr); return a == null || v == null || !Number.isFinite(v) ? null : a + m.w * v; }, 0);
    const base = list[0].r.nmr;
    const shieldings = base.shieldings.map((s, k) => ({
      atom: s.atom, el: s.el, iso: sum((n) => n.shieldings[k].iso_avg ?? n.shieldings[k].iso), aniso: null, principal: [null, null, null], dia: sum((n) => n.shieldings[k].dia), para: sum((n) => n.shieldings[k].para),
    }));
    const couplings = (base.couplings || []).map((c, k) => {
      const J = sum((n) => n.couplings[k].J_avg ?? n.couplings[k].J_Hz);
      return { i: c.i, j: c.j, nbonds: c.nbonds, J_Hz: J, K_SI: c.J_Hz ? (c.K_SI * J) / c.J_Hz : null };
    });
    const ref = xd.c.nmr || {};
    return { kind: 'giao', shieldings, couplings, refs: ref.refs || {}, level_key: ref.level_key || null, coverage, n: list.length };
  }

  function conformersCSV(xd, W) {
    const c = xd.c;
    const q = (v) => (v == null || (typeof v === 'number' && !Number.isFinite(v)) ? '' : String(v));
    const names = (c.rotors || []).map((r) => `"${rotorName(xd, r)}"`);
    const out = [['konformer', 'E_Eh', 'dE_kcal_mol', 'G_Eh', 'dG_kcal_mol', 'dejenerelik', 'agirlik', 'RMSD_A', ...names].join(',')];
    c.list.forEach((r, i) => out.push([r.id, q(r.E_Eh), q(r.dE_kcal), q(r.G_Eh), q(r.dG_kcal), r.g, q(W.w[i]), q(r.rmsd), ...(r.dihedrals || []).map(q)].join(',')));
    out.push('', 'T_K,agirlik_turu,ortalama_kcal_mol,-RTlnQ_kcal_mol,S_konf_cal_molK', [W.T, W.basis, W.mean, W.dG, W.S].join(','));
    return out.join('\n') + '\n';
  }
  const rotorName = (xd, r) => r.atoms.map((a) => `${xd.symbols[a]}${a + 1}`).join('–');

  function summaryLine(xd, unit) {
    const c = xd.c;
    const W = weightsOf(xd);
    const kj = unit === 'kJ/mol' ? KCAL_KJ : 1;
    const top = c.list.length > 1 ? `; en kararlının payı % ${U().fmt(100 * W.w[0], 0)}, ikincisi ${U().fmt(c.list[1].dE_kcal * kj, 2)} ${kj === 1 ? 'kcal/mol' : 'kJ/mol'} yukarıda` : '';
    return `${c.list.length} konformer (${c.starts} başlangıçtan)${top}`;
  }

  /** conformers.xyz → [[ [El, x, y, z] … ] …] */
  function parseXYZ(text, natoms) {
    const L = String(text).replace(/\r/g, '').split('\n');
    const out = [];
    for (let k = 0; k + natoms + 1 < L.length + 1 && Number(L[k]) === natoms; k += natoms + 2) out.push(L.slice(k + 2, k + 2 + natoms).map((l) => { const f = l.trim().split(/\s+/); return [f[0], +f[1], +f[2], +f[3]]; }));
    return out;
  }
  const inlineFrames = (xd) => (xd.c.list.every((r) => Array.isArray(r.xyz) && r.xyz.length === xd.symbols.length) ? xd.c.list.map((r) => r.xyz.map((p, i) => [xd.symbols[i], p[0], p[1], p[2]])) : null);

  /* ---------- Sonuç sekmesi ---------- */
  function table(h, head, rows, cls) {
    return h('div', { class: 'calc-table-wrap' }, h('table', { class: `calc-table ${cls || ''}` },
      h('thead', {}, h('tr', {}, head.map((t) => h('th', { class: t.num ? 'num' : null, title: t.title || null, text: t.text != null ? t.text : t })))),
      h('tbody', {}, rows)));
  }
  const num = (text, title) => ({ text, num: true, title });

  /** Çakıştırma katmanı: hidrojenler (heteroatoma bağlı olanlar dışında) çizilmez. */
  function overlayOf(xd, frames, ids) {
    const nb = S().bondsOf(xd.symbols, xd.xyz);
    const show = xd.symbols.map((s, i) => s !== 'H' || nb[i].some((j) => xd.symbols[j] !== 'C'));
    const bonds = [];
    nb.forEach((l, i) => l.forEach((j) => { if (i < j && show[i] && show[j]) bonds.push([i, j]); }));
    return ids.slice(0, OVERLAY_MAX).map((k) => ({ id: k, color: COLORS[k % COLORS.length], xyz: frames[k].map((a) => [a[1], a[2], a[3]]), bonds }));
  }

  function render(box, env) {
    const { h } = env;
    const xd = env.data;
    const c = xd.c;
    const st = env.st;
    if (!st.conf || st.conf.of !== env.rec.state.id) {
      st.conf = { of: env.rec.state.id, T: c.temperature, basis: c.weights, sel: 0, over: false, shown: new Set(c.list.slice(0, 6).map((_, i) => i)), kind: null, each: false, fwhm: 12, sigma: 0.3, scale: 1, exp: null, zoom: null, frames: inlineFrames(xd), set: false, nmr: {} };
    }
    const cs = st.conf;
    const fmt = (v, d = 2) => (v == null || !Number.isFinite(v) ? '—' : U().fmt(v, d));
    const kj = env.unit === 'kJ/mol' ? KCAL_KJ : 1;
    const unit = kj === 1 ? 'kcal/mol' : 'kJ/mol';
    const W = weightsOf(xd, cs);
    if (!cs.frames && !cs.loading && env.readCube) {
      cs.loading = true;
      Promise.resolve(env.readCube(c.file)).then((t) => { if (typeof t !== 'string') throw new Error((t && t.error) || 'okunamadı'); cs.frames = parseXYZ(t, xd.symbols.length); env.rerender(); })
        .catch((e) => { if (env.toast) env.toast(`Konformer yapıları okunamadı: ${(e && e.message) || e}`, 'error'); });
    }
    const ready = !!(cs.frames && cs.frames.length === c.list.length);
    const frames = ready ? (cs.list = cs.list || cs.frames.map((atoms, i) => ({ atoms, label: `Konformer ${i + 1} · ΔE = ${fmt(c.list[i].dE_kcal * kj, 2)} ${unit}` }))) : [];
    if (ready && !cs.set && env.setFrames) { cs.set = true; env.setFrames(frames, cs.sel); }
    const applyOverlay = () => {
      if (!env.scene) return;
      env.scene.set('overlay', cs.over && ready ? overlayOf(xd, cs.frames, [...cs.shown].sort((a, b) => a - b)) : null);
      env.scene.apply();
    };
    const select = (i) => { cs.sel = i; if (ready && env.onFrame) env.onFrame(frames[i].atoms, frames[i].label); env.rerender(); };

    box.append(h('p', { class: 'calc-note' }, h('b', { text: 'Konformerler: ' }), h('span', { text: [`${c.list.length} konformer`, xd.method, xd.solvent && xd.solvent.label].filter(Boolean).join(' · ') })));
    for (const w of xd.warnings.filter((q) => /^W_CONF/.test(q.code || ''))) box.append(h('div', { class: 'calc-warn', text: w.msg }));

    /* Ağırlık denetimleri */
    const tIn = h('input', { type: 'number', class: 'calc-num', min: '1', max: '5000', step: '1', value: String(cs.T), 'aria-label': 'Boltzmann sıcaklığı (K)', 'data-conf': 'T' });
    tIn.addEventListener('change', () => { const v = Number(tIn.value); if (v >= 1 && v <= 5000) { cs.T = v; env.rerender(); } });
    const bSel = h('select', { 'aria-label': 'Ağırlık türü', 'data-conf': 'basis' }, WEIGHTS.filter((k) => k.key === 'E' || xd.has.G).map((k) => h('option', { value: k.key, selected: k.key === cs.basis, text: k.label })));
    bSel.addEventListener('change', () => { cs.basis = bSel.value; env.rerender(); });
    const ov = h('input', { type: 'checkbox', checked: cs.over, 'data-conf': 'overlay', disabled: !ready });
    ov.addEventListener('change', () => { cs.over = ov.checked; applyOverlay(); env.rerender(); });
    const lbl = (t, x) => h('label', { class: 'calc-pl-opt' }, h('span', { text: t }), x);
    box.append(h('div', { class: 'calc-vib-ctl' }, lbl('Sıcaklık (K)', tIn), lbl('Ağırlık', bSel), h('label', { class: 'calc-check' }, ov, h('span', { text: 'Seçilenleri çakıştır' })),
      env.onAction ? h('button', { type: 'button', class: 'btn ghost small', text: 'Yan yana göster…', title: 'Konformerleri ayrı bölmelerde, birlikte dönen görünümlerle karşılaştır', disabled: !ready || c.list.length < 2, onclick: () => env.onAction('sideBySide', { group: 'Konformerler', items: frames.map((f, i) => ({ label: `Konformer ${i + 1}`, sub: `ΔE ${fmt(c.list[i].dE_kcal * kj, 2)} ${unit} · ${fmt(100 * W.w[i], 1)} %`, atoms: f.atoms })), on: cs.over && cs.shown.size > 1 ? [...cs.shown].sort((a, b) => a - b).slice(0, 6) : null }) }) : null));
    if (cs.basis === 'G' && W.basis === 'E') box.append(h('p', { class: 'calc-note', text: `Serbest enerjiler ${fmt(c.temperature, 2)} K için hesaplandı; bu sıcaklıkta ağırlıklar elektronik enerjiden alındı.` }));

    /* Tablo */
    const rotors = (c.rotors || []).slice(0, 4);
    const head = [cs.over ? { text: '', title: 'Çakıştırmada göster' } : null, num('#'), num(`ΔE (${unit})`), xd.has.G ? num(`ΔG (${unit})`) : null, num('g', 'Dejenerelik: 2 ise ayna eşi de aynı molekülün konformeridir'), num('Pay (%)'), num('RMSD (Å)', 'En kararlı konformere göre; ağır atomlar ve heteroatom hidrojenleri'),
      ...rotors.map((r) => num(`${rotorName(xd, r)} (°)`)), ''].filter((x) => x !== null);
    const rows = c.list.map((r, i) => {
      const chk = cs.over ? h('input', { type: 'checkbox', checked: cs.shown.has(i), 'aria-label': `Konformer ${i + 1} çakıştırmada` }) : null;
      if (chk) {
        chk.addEventListener('click', (e) => e.stopPropagation());
        chk.addEventListener('change', () => { if (chk.checked) cs.shown.add(i); else cs.shown.delete(i); applyOverlay(); env.rerender(); });
      }
      return h('tr', { class: i === cs.sel ? 'sel' : null, tabindex: '0', 'data-conf-row': String(i), onclick: () => select(i), onkeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) select(i); } },
        chk ? h('td', {}, chk, h('span', { class: 'calc-conf-dot', style: `background:${COLORS[i % COLORS.length]}` })) : null,
        h('th', { class: 'num', text: String(r.id) }), h('td', { class: 'num', text: fmt(r.dE_kcal * kj, 2) }), xd.has.G ? h('td', { class: 'num', title: r.imaginary ? `${r.imaginary} sanal frekans` : null, text: `${fmt(r.dG_kcal * kj, 2)}${r.imaginary ? ' *' : ''}` }) : null,
        h('td', { class: 'num', text: String(r.g) }), h('td', { class: 'num' }, h('span', { class: 'calc-conf-bar', style: `width:${Math.max(1, Math.round(40 * W.w[i]))}px` }), h('span', { text: fmt(100 * W.w[i], 1) })), h('td', { class: 'num', text: fmt(r.rmsd, 2) }),
        ...rotors.map((_, k) => h('td', { class: 'num', text: fmt((r.dihedrals || [])[k], 0) })),
        h('td', {}, env.onAction ? h('button', { type: 'button', class: 'btn ghost small', text: 'Sahneye al', title: 'Bu konformeri ana 3B sahneye yükler', disabled: !ready, onclick: (e) => { e.stopPropagation(); env.onAction('sceneAtoms', { atoms: cs.frames[i], title: `konformer ${i + 1}` }); } }) : null));
    });
    box.append(table(h, head, rows, 'calc-td-table calc-conf-table'));
    if (cs.over && cs.shown.size > OVERLAY_MAX) box.append(h('p', { class: 'calc-note', text: `En çok ${OVERLAY_MAX} konformer üst üste çizilir.` }));
    if ((c.rotors || []).length > rotors.length) box.append(h('p', { class: 'calc-note muted', text: `${c.rotors.length} dönebilir bağın ilk ${rotors.length} tanesi gösteriliyor; hepsi CSV tablosunda.` }));
    if (c.list.some((r) => r.imaginary)) box.append(h('p', { class: 'calc-note muted', text: '* Sanal frekansı olan konformer: tam minimum değil.' }));

    energyChart(box, env, xd, cs, { kj, unit, select });

    box.append(h('dl', { class: 'calc-kv calc-conf-ens' },
      h('dt', { text: 'Topluluk ortalaması' }), h('dd', { text: `${fmt(W.mean * kj, 3)} ${unit} (en kararlının üstünde)` }),
      h('dt', { text: 'Konformasyon serbest enerjisi' }), h('dd', { text: `${fmt(W.dG * kj, 3)} ${unit} (−RT ln Q)` }),
      h('dt', { text: 'Konformasyon entropisi' }), h('dd', { text: `${fmt(W.S * (kj === 1 ? 1 : KCAL_KJ), 2)} ${kj === 1 ? 'cal' : 'J'}/(mol·K)` })));

    box.append(h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Konformerler:' }),
      h('button', { type: 'button', class: 'btn ghost small', text: 'CSV', onclick: () => env.saveOutput && env.saveOutput(conformersCSV(xd, W), `${env.base}-konformerler.csv`, 'text') }),
      h('button', { type: 'button', class: 'btn ghost small', text: 'XYZ', disabled: !ready, title: 'Bütün konformerler tek dosyada, en kararlıya oturtulmuş', onclick: () => env.saveOutput && env.saveOutput(toXYZ(xd, cs.frames, W), `${env.base}-konformerler.xyz`, 'text') })));

    /* Aşamalar */
    const lost = (s) => [[s.failed, 'yakınsamadı'], [s.broken, 'bağı değişti'], [s.stereo, 'stereokimyası değişti'], [s.window, 'pencere dışında'], [s.duplicate, 'yinelenen'], [s.cut, 'sayı sınırı']].filter((x) => x[0]).map((x) => `${x[0]} ${x[1]}`).join(', ') || '—';
    box.append(h('details', { class: 'calc-det', open: !!cs.det, ontoggle: (e) => { cs.det = e.currentTarget.open; } }, h('summary', { text: 'Arama ayrıntıları', onclick: (e) => { cs.det = !e.currentTarget.parentNode.open; } }),
      h('p', { class: 'calc-note muted', text: `${(c.rotors || []).length} dönebilir bağ, ${c.rings || 0} esnek halka; ${c.mode === 'systematic' ? 'bütün bileşimler denendi' : 'bileşimler rastgele örneklendi'} (${c.starts} başlangıç${c.seeds ? `, ${c.seeds} tanesi kimya motorundan` : ''}). RMSD eşiği ${fmt(c.rmsd, 2)} Å, pencere ${fmt(c.window * kj, 1)} ${unit}.` }),
      table(h, ['Aşama', 'Yöntem', num('Giren'), num('Kalan'), 'Elenen'], (c.stages || []).map((s) => h('tr', {}, h('th', { text: STAGE[s.name] || s.name }), h('td', { text: `${s.label}${s.mode === 'sp' ? ' (tek nokta)' : ''}` }), h('td', { class: 'num', text: String(s.in) }), h('td', { class: 'num', text: String(s.out) }), h('td', { class: 'muted', text: lost(s) }))), 'calc-conf-stages')));

    renderSpectra(box, env, xd, cs, W, { fmt, lbl });
  }

  /** Göreli enerjiler konformer sırasına karşı; noktaya tıklamak o konformeri seçer. */
  function energySeries(list, hasG, kj) {
    const x = list.map((r, i) => r.id ?? i + 1);
    const s = [{ name: 'ΔE', x, y: list.map((r) => r.dE_kcal * kj) }];
    if (hasG) s.push({ name: 'ΔG', x, y: list.map((r) => (r.dG_kcal == null ? NaN : r.dG_kcal * kj)) });
    return s;
  }
  function energyChart(box, env, xd, cs, { kj, unit, select }) {
    const { h } = env;
    if (!M3D.Plot || xd.c.list.length < 2) return;
    const holder = h('div', { class: 'calc-plot calc-conf-energy' });
    box.append(h('div', { class: 'calc-sec-head' }, h('h4', { text: 'Konformer enerjileri' }), h('span', { class: 'muted', text: 'Noktaya tıklayınca konformer açılır' })), holder);
    const series = energySeries(xd.c.list, !!xd.has.G, kj);
    const plot = M3D.Plot.create(holder, {
      key: 'conf-energy', xLabel: 'Konformer', yLabel: `${series.length > 1 ? 'ΔE, ΔG' : 'ΔE'} (${unit})`, integerX: true, series, zoom: true,
      ariaLabel: 'Konformerlerin göreli enerjileri', highlight: { s: 0, i: cs.sel },
      onPick: (_s, i) => { cs.chartFocus = plot.canvas.ownerDocument.activeElement === plot.canvas; select(i); },
    });
    if (env.addPlot) env.addPlot(plot);
    // Seçim sekmeyi yeniden çizer: ok tuşlarıyla gezinirken odak yeni grafiğe geçer
    if (cs.chartFocus) { cs.chartFocus = false; setTimeout(() => plot.canvas.focus({ preventScroll: true }), 0); }
  }

  function toXYZ(xd, frames, W) {
    return frames.map((f, i) => [String(f.length), `konformer ${i + 1} E=${xd.c.list[i].E_Eh.toFixed(10)} w=${W.w[i].toFixed(4)}`, ...f.map((a) => `${a[0].padEnd(2)} ${a.slice(1).map((v) => Number(v).toFixed(6).padStart(12)).join(' ')}`)].join('\n')).join('\n') + '\n';
  }

  function renderSpectra(box, env, xd, cs, W, { fmt, lbl }) {
    const { h } = env;
    const kinds = SPEC.filter((k) => xd.has[k.key]);
    if (!kinds.length) return;
    if (!kinds.some((k) => k.key === cs.kind)) cs.kind = kinds[0].key;
    const kind = cs.kind;
    const vib = isVib(kind);
    const kSel = h('select', { 'aria-label': 'Spektrum türü', 'data-conf': 'kind' }, kinds.map((k) => h('option', { value: k.key, selected: k.key === kind, text: k.label })));
    kSel.addEventListener('change', () => { cs.kind = kSel.value; cs.zoom = null; cs.exp = null; env.rerender(); });
    const label = kinds.find((k) => k.key === kind).label;
    const sec = h('div', { class: 'calc-spec' }, h('div', { class: 'calc-sec-head' }, h('h4', { text: 'Topluluk ortalamalı spektrum' }), h('span', { class: 'muted', text: cs.exp ? `deneysel: ${cs.exp.name}` : `${W.basis === 'G' ? 'ΔG' : 'ΔE'} ağırlıklı, ${fmt(W.T, 0)} K` })));
    box.append(sec);
    if (kind === 'nmr') {
      const n = averageNmr(xd, W.w);
      sec.append(h('div', { class: 'calc-vib-ctl' }, lbl('Tür', kSel)), coverageNote(h, xd, n, fmt));
      sec.append(h('p', { class: 'calc-note muted', text: 'Konformerler NMR zaman ölçeğinde hızlı dönüşür: perdelemeler ve J değerleri paylarıyla ortalanır, birbirine dönüşen hidrojenler eşdeğer alınır.' }));
      const inner = h('div', { class: 'calc-conf-nmr' });
      sec.append(inner);
      MG().render(inner, { ...env, st: cs.nmr, base: `${env.base}-topluluk`, data: { kind: 'nmr', nmr: n, step: xd.step, atoms: xd.atoms, method: xd.c.spectra && xd.c.spectra.label ? xd.c.spectra.label : xd.method, symbols: xd.symbols, xyz: xd.xyz, solvent: xd.solvent, warnings: [] } });
      return;
    }
    const wKey = vib ? 'fwhm' : 'sigma';
    const wIn = h('input', { type: 'number', class: 'calc-num', min: vib ? '1' : '0.05', max: vib ? '200' : '2', step: vib ? '1' : '0.05', value: String(cs[wKey]), 'aria-label': vib ? 'Yarı yükseklik genişliği (cm⁻¹)' : 'Genişlik σ (eV)', 'data-conf': 'width' });
    wIn.addEventListener('change', () => { const v = Number(wIn.value); if (v >= Number(wIn.min) && v <= Number(wIn.max)) { cs[wKey] = v; env.rerender(); } });
    const sIn = vib ? h('input', { type: 'number', class: 'calc-num', min: '0.5', max: '1.5', step: '0.001', value: String(cs.scale), 'aria-label': 'Frekans ölçek çarpanı', 'data-conf': 'scale' }) : null;
    if (sIn) sIn.addEventListener('change', () => { const v = Number(sIn.value); if (v >= 0.5 && v <= 1.5) { cs.scale = v; env.rerender(); } });
    const each = h('input', { type: 'checkbox', checked: cs.each, 'data-conf': 'each' });
    each.addEventListener('change', () => { cs.each = each.checked; env.rerender(); });
    const fileIn = h('input', { type: 'file', accept: '.jdx,.dx,.jcamp,.csv,.txt,.tsv', hidden: true, 'aria-label': 'Deneysel spektrum dosyası' });
    fileIn.addEventListener('change', async () => {
      const f = fileIn.files && fileIn.files[0];
      fileIn.value = '';
      if (!f) return;
      try {
        const sp = SP().parseSpectrum(await f.text(), f.name);
        const to = vib ? 'cm-1' : 'eV';
        const from = sp.xUnit || (vib ? 'cm-1' : 'nm');
        cs.exp = { name: sp.title || f.name, x: from === to ? Array.from(sp.x) : Array.from(sp.x, (v) => SP().convertX(v, from, to)), y: Array.from(SP().normalizeMax(sp.y)) };
        env.rerender();
      } catch (e) { if (env.toast) env.toast(`Spektrum okunamadı: ${(e && e.message) || e}`, 'error'); }
    });
    const r = average(xd, kind, W.w, cs);
    sec.append(h('div', { class: 'calc-vib-ctl' }, lbl('Tür', kSel), lbl(vib ? 'Genişlik (cm⁻¹)' : 'σ (eV)', wIn), sIn ? lbl('Ölçek', sIn) : null, h('label', { class: 'calc-check' }, each, h('span', { text: 'Konformer katkılarını göster' })),
      h('button', { type: 'button', class: 'btn ghost small', text: cs.exp ? 'Deneyseli değiştir…' : 'Deneysel spektrum…', title: 'JCAMP-DX ya da CSV dosyasını hesaplananla üst üste çiz (en büyük değere göre ölçeklenir)', onclick: () => fileIn.click() }),
      cs.exp ? h('button', { type: 'button', class: 'btn ghost small', text: 'Deneyseli kaldır', onclick: () => { cs.exp = null; env.rerender(); } }) : null, fileIn));
    const holder = h('div', { class: 'calc-plot calc-spec-plot calc-conf-plot' });
    sec.append(holder);
    let plot = null;
    const toX = (v) => (vib ? v : HC_EV_NM / v);
    const yl = { ir: 'ε (L mol⁻¹ cm⁻¹)', raman: 'Raman aktivitesi', vcd: 'Δε (L mol⁻¹ cm⁻¹)', uv: 'ε (L mol⁻¹ cm⁻¹)', ecd: 'Δε (L mol⁻¹ cm⁻¹)' }[kind];
    if (M3D.Plot) {
      const xs = Array.from(r.x, toX);
      const list = [{ name: 'Topluluk', x: xs, y: Array.from(r.y), pickable: false, width: cs.each ? 2.4 : 2, ...(cs.each ? { color: INK } : {}) }];
      if (cs.each) for (const p of r.parts.slice().sort((a, b) => b.w - a.w).slice(0, OVERLAY_MAX)) list.push({ name: `Konformer ${p.i + 1} (% ${fmt(100 * p.w, 0)})`, x: xs, y: Array.from(p.y), color: COLORS[p.i % COLORS.length], pickable: false, width: 1 });
      const ymax = maxOf(r.y) || 1;
      if (cs.exp) { const q = cs.exp.x.map((v, i) => [toX(v), cs.exp.y[i] * ymax]).filter((p) => Number.isFinite(p[0]) && p[0] >= Math.min(xs[0], xs[xs.length - 1]) && p[0] <= Math.max(xs[0], xs[xs.length - 1])); list.push({ name: `Deneysel: ${cs.exp.name}`, x: q.map((p) => p[0]), y: q.map((p) => p[1]), pickable: false, dash: [5, 4] }); }
      plot = M3D.Plot.create(holder, { xLabel: vib ? 'Dalga sayısı (cm⁻¹)' : 'Dalga boyu (nm)', yLabel: yl, invertX: vib, series: list, zoom: true, yMin: kind === 'ecd' || kind === 'vcd' ? undefined : 0, ariaLabel: `Topluluk ortalamalı ${label} spektrumu`, onZoom: (z) => { cs.zoom = z; } });
      if (cs.zoom) plot.setZoom(cs.zoom);
      if (env.addPlot) env.addPlot(plot);
    }
    sec.append(h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Spektrumu kaydet:' }), ['png', 'svg', 'csv'].map((k) => h('button', { type: 'button', class: 'btn ghost small', text: k.toUpperCase(), onclick: async () => {
      if (!plot || !env.saveOutput) return;
      const name = `${env.base}-topluluk-${kind}.${k}`;
      if (k === 'png') await env.saveOutput(plot.toPNG(2), name, 'dataurl');
      else await env.saveOutput(k === 'svg' ? plot.toSVG() : plot.toCSV(), name, 'text');
    } })),
    env.openMix ? h('button', { type: 'button', class: 'btn ghost small', text: 'Spektrumları birleştir…', title: 'Birkaç hesabın ve deney dosyasının spektrumlarını tek grafikte karşılaştırır ve ağırlıklı ortalamasını alır', onclick: () => env.openMix(kind) }) : null));
    sec.append(coverageNote(h, xd, { coverage: r.coverage, n: r.parts.length }, fmt));
    if (xd.has.uv && xd.c.achiral && kind === 'uv') sec.append(h('p', { class: 'calc-note muted', text: 'Akiral molekül: ayna eşi konformerlerin katkıları birbirini götürdüğü için topluluğun ECD spektrumu yoktur.' }));
  }
  function coverageNote(h, xd, r, fmt) {
    return h('p', { class: 'calc-note muted', text: r.n < xd.c.list.length ? `Ortalama ${r.n} konformerle alındı; bunlar topluluğun % ${fmt(100 * r.coverage, 1)} kadarı.` : `Ortalama bütün konformerlerle (${r.n}) alındı.` });
  }

  M3D.CalcConformers = { defaults, SETUP_KEYS, stepOptions, rotorCount, validate, cost, sanitize, chemSeeds, buildSetup, extract, boltzmann, weightsOf, average, averageNmr, conformersCSV, summaryLine, parseXYZ, overlayOf, energySeries, render, STAGE, COLORS };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcConformers;
})(typeof window !== 'undefined' ? window : globalThis);
