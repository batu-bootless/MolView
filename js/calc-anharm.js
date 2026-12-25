/*
 * İleri titreşim spektroskopisi: anharmonik titreşim (VPT2) ve vibronik spektrum. Kurulum alanları, adım seçenekleri,
 * doğrulama, maliyet; sonuç sekmeleri (harmonik ve anharmonik IR üst üste, bant atama tablosu, dönme sabitleri;
 * vibronik soğurma, yayın ve iyonlaşma bandı, geçiş tablosu, Huang–Rhys çarpanları, Duschinsky haritası).
 *
 * Sürücü: engines/driver/molview_qm/tasks/vpt2.py ve tasks/vibronic.py. Vibronik bant sürücüden dar (40 cm⁻¹) gelir;
 * istenen genişliğe burada Gauss katlamasıyla açılır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const req = (name, file) => () => M3D[name] || (typeof require === 'function' ? require(file) : null);
  const U = req('QMUnits', './qm-units.js');
  const SP = req('Spectrum', './spectrum.js');
  const D = req('CalcData', './calc-data.js');

  const HC_EV_NM = 1239.841984;
  const CM_PER_EV = 1e7 / HC_EV_NM;
  const KCAL = 627.5094740631;
  const CM_KCAL = 0.0028591459;
  const GHZ_PER_CM = 29.9792458;
  const MAX_MODES = 90;
  const ROWS = 400; // tabloda en çok satır
  const C_MAIN = '#2563eb';
  const C_REF = '#d97706';
  const C_EXP = '#be185d';
  const C_LINE = '#94a3b8';

  const FINALS = [{ key: 'excited', label: 'Uyarılmış durum (soğurma, floresan)' }, { key: 'charge', label: 'Başka yük ya da çokluk (fotoelektron)' }];
  const MODELS = [
    { key: 'vg', label: 'Dikey gradyan (hızlı)', desc: 'Tek uyarılmış durum gradyanı; iki durumun titreşimleri aynı sayılır. İlk bakış ve büyük moleküller için' },
    { key: 'vh', label: 'Dikey Hessian', desc: 'Son durumun titreşimleri başlangıç geometrisinde; modların karışması (Duschinsky) hesaba katılır' },
    { key: 'ah', label: 'Adyabatik Hessian (en eksiksiz)', desc: 'Son durum iyileştirilir, titreşimleri kendi minimumunda hesaplanır' },
  ];
  const MODEL = Object.fromEntries(MODELS.map((m) => [m.key, m]));
  const BANDS = [{ key: 'both', label: 'Soğurma ve yayın' }, { key: 'absorption', label: 'Yalnız soğurma' }, { key: 'emission', label: 'Yalnız yayın' }];
  const KINDS = [{ key: 'tddft', label: 'TDDFT (tam yanıt)' }, { key: 'tda', label: 'TDA (Tamm–Dancoff)' }];
  const FIELDS = [
    { key: 'auto', label: 'Kendiliğinden' },
    { key: 'same', label: 'Seçilen yöntemle (en doğru, en yavaş)' },
    { key: 'small', label: 'Aynı yöntem, küçük temel set (def2-SVP)' },
    { key: 'gfn2', label: 'GFN2 ile (en hızlı)' },
  ];
  const FIELD_NOTE = {
    auto: '12 atoma kadar seçilen yöntemle, daha büyük moleküllerde GFN2 ile hesaplanır.',
    same: 'Bütün terimler seçilen yöntemle hesaplanacak.',
    small: 'Üçüncü ve dördüncü türevler aynı yöntemin def2-SVP düzeyinde hesaplanacak. Etanol ve metiloksiranda temel bantlar tam hesaptan parmak izi bölgesinde ortalama 4–5, X–H gerilmelerinde 4–22 cm⁻¹ farklıydı.',
    gfn2: 'Üçüncü ve dördüncü türevler GFN2 ile hesaplanacak. Etanol ve metiloksiranda temel bantlar tam hesaptan parmak izi bölgesinde ortalama 7–13, X–H gerilmelerinde 16–37 cm⁻¹ farklıydı.',
  };
  const AUTO_MODES = 30; // sürücüyle aynı sınır (tasks/vpt2.py)
  const has = (list, k) => list.some((x) => x.key === k);

  function defaults() {
    return {
      vpStep: 0.02, vpMin: 0, vpField: 'auto',
      vbFinal: 'excited', vbCharge: null, vbMult: null, vbRoot: 1, vbKind: 'tddft', vbModel: 'vg', vbBand: 'both', vbTemp: 298.15, vbHt: false,
    };
  }
  const SETUP_KEYS = Object.keys(defaults());
  const STRUCTURE_KEYS = ['vbCharge', 'vbMult'];
  const JOBS = ['vpt2', 'vibronic'];
  const isAb = (m) => m === 'hf' || m === 'dft';
  const numIn = (v, lo, hi) => v !== '' && v != null && Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi;
  const clamp = (v, lo, hi, def) => (Number.isFinite(Number(v)) && v !== '' && v != null ? Math.max(lo, Math.min(hi, Number(v))) : def);

  /** Son durumun yükü ve çokluğu: boş alan bir elektron koparılmış durumdur. */
  function finalState(model) {
    const m = { ...defaults(), ...model };
    const q = Number(model.charge) || 0;
    const s = Math.max(1, Number(model.mult) || 1);
    const empty = (v) => v == null || v === '';
    const charge = empty(m.vbCharge) ? q + 1 : Number(m.vbCharge);
    // Elektron sayısı tek kadar değişirse çokluk da bir değişir; aynı yükte üçlü–tekli geçişi
    const odd = Math.abs(charge - q) % 2 === 1;
    const mult = empty(m.vbMult) ? (odd ? (s === 1 ? 2 : s - 1) : s === 1 ? 3 : s - 2 || 1) : Number(m.vbMult);
    return { charge, mult };
  }

  /** Titreşim modu sayısı (yaklaşık: doğrusal molekülde bir fazlası). */
  const modeCount = (n) => (n < 2 ? 0 : n === 2 ? 1 : 3 * n - 6);

  /** Üçüncü ve dördüncü türevlerin düzeyi: 'same' | 'small' | 'gfn2'. natoms: atom sayısı. */
  function fieldLevel(model, natoms) {
    if (!isAb(model.method)) return 'same';
    const f = has(FIELDS, model.vpField) ? model.vpField : 'auto';
    if (f === 'auto') return modeCount(natoms) > AUTO_MODES ? 'gfn2' : 'same';
    return f === 'small' && String(model.basis || '').toLowerCase() === 'def2-svp' ? 'same' : f;
  }

  /** Başlatma özetinin satırları. */
  function inputRows(model, mol) {
    const m = { ...defaults(), ...model };
    if (m.jobType === 'vpt2') {
      if (!isAb(m.method)) return [];
      const f = fieldLevel(m, mol && mol.atoms ? mol.atoms.length : 2);
      return [['Anharmonik terimler', f === 'gfn2' ? 'GFN2 ile' : f === 'small' ? 'Aynı yöntem, def2-SVP' : 'Seçilen yöntemle']];
    }
    const ion = m.vbFinal === 'charge';
    const f = ion ? finalState(m) : null;
    return [['Son durum', ion ? `yük ${f.charge}, çokluk ${f.mult}` : `S${m.vbRoot}`], ['Vibronik model', (MODEL[m.vbModel] || MODEL.vg).label]];
  }

  function stepOptions(model, type) {
    const m = { ...defaults(), ...model };
    if (type === 'vpt2') {
      const o = { vpt2_step: clamp(m.vpStep, 0.002, 0.1, 0.02) };
      if (isAb(m.method)) o.vpt2_field = has(FIELDS, m.vpField) ? m.vpField : 'auto';
      const f = clamp(m.vpMin, 0, 2000, 0);
      if (f > 0) o.vpt2_min_cm = f;
      return o;
    }
    if (type === 'vibronic') {
      const o = { final: m.vbFinal === 'charge' ? 'charge' : 'excited', model: MODEL[m.vbModel] ? m.vbModel : 'vg', temperature: clamp(m.vbTemp, 0, 3000, 298.15) };
      if (o.final === 'charge') { o.final_state = finalState(m); o.band = 'absorption'; } else {
        o.band = has(BANDS, m.vbBand) ? m.vbBand : 'both';
        o.kind = m.vbKind === 'tda' ? 'tda' : 'tddft';
        o.opt_root = Math.round(clamp(m.vbRoot, 1, 20, 1));
        if (m.vbHt) o.herzberg_teller = true;
      }
      return o;
    }
    return {};
  }

  function validate(model, mol) {
    const errors = [];
    const warnings = [];
    if (!JOBS.includes(model.jobType)) return { errors, warnings };
    const m = { ...defaults(), ...model };
    const n = mol && mol.atoms ? mol.atoms.length : 0;
    const err = (code, msg, fix) => errors.push({ code, msg, ...(fix ? { fix } : {}) });
    const warn = (code, msg, fix) => warnings.push({ code, msg, ...(fix ? { fix } : {}) });
    const conv = model.convergence;
    if (conv === 'loose' || conv === 'normal') warn('W_CONV', 'Titreşim düzeyleri geometriye çok duyarlıdır; Sıkı ölçüt önerilir', { convergence: 'tight' });
    const solv = model.solvent && model.solvent.model && model.solvent.model !== 'none';
    if (model.jobType === 'vpt2') {
      if (!numIn(m.vpStep, 0.002, 0.1)) err('E_INPUT', 'Yer değiştirme adımı 0,002–0,1 Å·√amu aralığında olmalıdır');
      if (!numIn(m.vpMin, 0, 2000)) err('E_INPUT', 'En düşük anharmonik mod 0–2000 cm⁻¹ aralığında olmalıdır');
      const k = modeCount(n);
      if (k > MAX_MODES) err('E_INPUT', `Anharmonik hesap en çok ${MAX_MODES} titreşim modu içindir (bu molekülde ${k})`);
      else if (k > AUTO_MODES && fieldLevel(m, n) !== 'gfn2' && isAb(model.method)) warn('W_SIZE', `Anharmonik terimler bu düzeyde ${2 * k} geometride ikinci türev ister ve uzun sürer; GFN2 ile alınınca dakikalar sürer`, { vpField: 'gfn2' });
      if (model.scf && Number(model.scf.smearing) > 0) err('E_UNSUP', 'Anharmonik titreşim Fermi bulanıklaştırmasıyla hesaplanamaz');
      return { errors, warnings };
    }
    // Vibronik
    if (!isAb(model.method)) return { errors, warnings }; // yöntem uyarısını iş türünün kendisi verir
    if (!numIn(m.vbTemp, 0, 3000)) err('E_INPUT', 'Sıcaklık 0–3000 K aralığında olmalıdır');
    if (String(model.field || '').trim()) err('E_UNSUP', 'Vibronik spektrum dış elektrik alanında hesaplanmaz', { field: '' });
    if (m.vbFinal === 'charge') {
      const f = finalState(m);
      if (!Number.isInteger(f.charge) || Math.abs(f.charge) > 50 || !Number.isInteger(f.mult) || f.mult < 1 || f.mult > 20) err('E_INPUT', 'Son durumun yükü ya da çokluğu geçersiz');
      else if (f.charge === Number(model.charge) && f.mult === Number(model.mult)) err('E_INPUT', 'Son durum başlangıç durumuyla aynı; yükü ya da çokluğu değiştirin');
      else if ((Math.abs(f.charge - Number(model.charge)) + Math.abs(f.mult - Number(model.mult))) % 2 === 1) err('E_MULT', `Son durumun yükü (${f.charge}) ve çokluğu (${f.mult}) elektron sayısıyla bağdaşmıyor`);
    } else {
      if (Number(model.mult) > 1) err('E_UNSUP', 'Uyarılmış durumun vibronik yapısı yalnız kapalı kabukta hesaplanır; radikallerde son durum olarak başka bir yük seçin');
      if (solv) err('E_UNSUP', 'Uyarılmış durumun vibronik yapısı gaz fazında hesaplanır; çözücüyü kapatın', { solvent: 'none' });
      const r = Number(m.vbRoot);
      if (!Number.isInteger(r) || r < 1 || r > 20) err('E_INPUT', 'Uyarılmış durum numarası 1–20 olmalıdır');
      if (m.vbModel !== 'vg' && n > 20) warn('W_SIZE', `Bu model uyarılmış durumun ikinci türevlerini sayısal alır: ${6 * n} gradyan; büyük moleküllerde Dikey gradyan önerilir`, { vbModel: 'vg' });
      if (model.method === 'dft' && ['b3lyp', 'pbe0', 'pbe', 'blyp', 'bp86'].includes(String(model.xc || '').toLowerCase())) {
        warn('W_TD_CT', 'Yük aktarımı ve Rydberg durumları için aralık ayrımlı fonksiyonel (CAM-B3LYP, ωB97X-D) önerilir');
      }
    }
    return { errors, warnings };
  }

  /** Tahmini süre (sn); sp: bir enerji, grad: bir gradyan, hess: bir ikinci türev hesabı, hessAt: başka ayarla ikinci türev. */
  function cost(model, natoms, { sp, grad, hess, hessAt }, threads = 4) {
    if (!JOBS.includes(model.jobType)) return 0;
    const m = { ...defaults(), ...model };
    const k = modeCount(natoms);
    if (model.jobType === 'vpt2') {
      const f = fieldLevel(m, natoms);
      const one = f === 'same' || !hessAt ? hess : hessAt(f === 'small' ? { basis: 'def2-svp' } : { method: 'gfn2', basis: null, disp: 'none' });
      // Raman: yer değiştirme başına alan içinde 13 gradyan (GFN2 alanında yalnız denge geometrisinde)
      const ram = model.raman && isAb(model.method) ? 13 * grad * (1 + (f === 'gfn2' ? 0 : (2 * k * 0.75) / parallel(threads))) : 0;
      return 6 + hess + (one * 2 * k * 0.75) / parallel(threads) + ram; // yaklaşık dörtte biri bakışımdan
    }
    let t = hess;
    const g = m.vbFinal === 'charge' ? grad : 3.4 * sp;
    if (m.vbModel === 'vg') t += g;
    else if (m.vbFinal === 'charge') t += hess + (m.vbModel === 'ah' ? 8 * grad : grad);
    else t += (6 * natoms * g) / parallel(threads) + (m.vbModel === 'ah' ? 10 * g : g);
    if (m.vbHt && m.vbFinal !== 'charge' && m.vbModel === 'vg') t += (2 * k * 2 * sp) / parallel(threads);
    return t;
  }
  /** Süreç havuzunun etkin kazancı (ölçüm: 4 çekirdekte yaklaşık 2 kat). */
  const parallel = (threads) => Math.max(1, Math.pow(Math.max(1, threads), 0.5));

  function sanitize(s, setup) {
    if (numIn(s.vpStep, 0.002, 0.1)) setup.vpStep = Number(s.vpStep);
    if (numIn(s.vpMin, 0, 2000)) setup.vpMin = Number(s.vpMin);
    if (has(FIELDS, s.vpField)) setup.vpField = s.vpField;
    if (has(FINALS, s.vbFinal)) setup.vbFinal = s.vbFinal;
    if (MODEL[s.vbModel]) setup.vbModel = s.vbModel;
    if (has(BANDS, s.vbBand)) setup.vbBand = s.vbBand;
    if (has(KINDS, s.vbKind)) setup.vbKind = s.vbKind;
    if (Number.isInteger(s.vbRoot) && s.vbRoot >= 1 && s.vbRoot <= 20) setup.vbRoot = s.vbRoot;
    if (numIn(s.vbTemp, 0, 3000)) setup.vbTemp = Number(s.vbTemp);
    if (typeof s.vbHt === 'boolean') setup.vbHt = s.vbHt;
    return setup;
  }

  /* ---------- Sonuç verisi ---------- */
  function lastWith(rec, type, key) {
    const steps = (rec && rec.result && rec.result.steps) || [];
    for (let i = steps.length - 1; i >= 0; i--) if (steps[i] && steps[i].type === type && steps[i].ok !== false && steps[i][key]) return steps[i];
    return null;
  }
  function extractAnharm(rec) {
    const st = lastWith(rec, 'vpt2', 'anharm');
    return st && Array.isArray(st.anharm.bands) ? { step: st, a: st.anharm, freqs: (st.freqs_cm || []).map(Number), ir: st.ir_kmmol || null, raman: st.raman_activity || null, vcd: st.vcd_rot || null, warnings: st.warnings || [] } : null;
  }
  function extractVibronic(rec) {
    const st = lastWith(rec, 'vibronic', 'vibronic');
    return st && st.vibronic.bands && Object.keys(st.vibronic.bands).length ? { step: st, v: st.vibronic, warnings: st.warnings || [] } : null;
  }

  const SUB = '₀₁₂₃₄₅₆₇₈₉';
  const SUPD = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const sub = (n) => String(n).replace(/\d/g, (d) => SUB[d]);
  const sup = (n) => String(n).replace(/\d/g, (d) => SUPD[d]);

  /** Kuantum durumunun adı: [2, 2, 3] → "2ν₂ + ν₃". */
  function stateLabel(modes) {
    const c = new Map();
    for (const m of modes || []) c.set(m, (c.get(m) || 0) + 1);
    return [...c].map(([m, q]) => `${q > 1 ? q : ''}ν${sub(m)}`).join(' + ') || '0';
  }
  const KIND_LABEL = { fund: 'temel', over: 'üst ton', comb: 'birleşim' };
  const bandKind = (modes) => (modes.length === 1 ? 'fund' : new Set(modes).size === 1 ? 'over' : 'comb');
  /** Karışım metni: "ν₁ %62 · 2ν₂ %38" (Fermi rezonansı); yoksa ''. */
  function mixText(mix) {
    if (!Array.isArray(mix) || mix.length < 2) return '';
    return mix.map(([s, w]) => `${stateLabel(s)} %${Math.round(100 * w)}`).join(' · ');
  }

  /** Bant satırları (dalga sayısına göre): tür, harmonik, anharmonik, kayma, yoğunluk, karışım. */
  function bandRows(xd, { kind = 'all', min = 0 } = {}) {
    const vcd = vcdOf(xd);
    const rows = xd.a.bands.map((b, i) => ({
      i, modes: b.modes, label: stateLabel(b.modes), kind: bandKind(b.modes), harm: b.harm, vpt2: b.vpt2, cm: b.cm, shift: b.cm - b.harm, ir: b.ir, raman: b.raman ?? null, depol: b.depol ?? null, vcd: vcd ? vcd[i] : null,
      mix: b.mix || null, fermi: Array.isArray(b.mix) && b.mix.length > 1,
    }));
    rows.sort((p, q) => p.cm - q.cm);
    return rows.filter((r) => (kind === 'all' || r.kind === kind) && (r.kind === 'fund' || r.ir == null || r.ir >= min));
  }

  /**
   * Bantların dönme şiddeti: temel geçişin harmonik değeri; Fermi rezonansında karışım payıyla bantlara dağılır.
   * Üst ton ve birleşimlerin kendi şiddeti hesaplanmaz (0).
   */
  function vcdOf(xd) {
    if (!xd.vcd) return null;
    const own = (s) => (s.length === 1 ? Number(xd.vcd[s[0] - 1]) || 0 : 0);
    return xd.a.bands.map((b) => (Array.isArray(b.mix) && b.mix.length > 1 ? b.mix.reduce((t, [s, w]) => t + w * own(s), 0) : own(b.modes)));
  }
  const SPEC = {
    ir: { label: 'IR', unit: 'km/mol', y: 'IR (km/mol · cm)' },
    raman: { label: 'Raman', unit: 'Å⁴/amu', y: 'Raman aktivitesi (Å⁴/amu · cm)' },
    vcd: { label: 'VCD', unit: '10⁻⁴⁴ esu²·cm²', y: 'Δε (L mol⁻¹ cm⁻¹)' },
  };
  /** Sonuçta bulunan spektrum türleri. */
  const specKinds = (xd) => [xd.a.bands.some((b) => b.ir != null) && 'ir', xd.raman && xd.a.bands.some((b) => b.raman != null) && 'raman', xd.vcd && 'vcd'].filter(Boolean);

  /** Harmonik ve anharmonik spektrum serileri. o: {kind, fwhm, shape, exp} */
  function irSeries(xd, o = {}) {
    const fwhm = o.fwhm || 10;
    const kind = o.kind || 'ir';
    const active = xd.a.active || [];
    const hv = xd[kind];
    const av = kind === 'vcd' ? vcdOf(xd) : null;
    const scale = (x, y) => (kind === 'vcd' ? SP().vcdEpsilon(x, y) : y);
    const harm = (xd.freqs || []).map((f, i) => ({ x: f, y: hv ? scale(f, Number(hv[i]) || 0) : 0 })).filter((q) => q.x > 0);
    const an = xd.a.bands.map((b, i) => ({ x: b.cm, y: scale(b.cm, Number(av ? av[i] : b[kind]) || 0), i })).filter((q) => q.x > 0);
    // Harmonik bırakılan (sınırın altındaki) modlar anharmonik spektrumda da yerinde durur
    harm.forEach((q, i) => { if (!active.includes(i + 1)) an.push({ x: q.x, y: q.y, i: -1 }); });
    if (![...harm, ...an].some((q) => q.y !== 0)) return { list: [], sticks: [], k: 1 };
    const big = Math.max(...an.map((q) => Math.abs(q.y)), 1e-12);
    const low = kind === 'ir' ? 1e-3 : 1e-5 * big;
    const seen = an.filter((q) => Math.abs(q.y) > low);
    const xs = [...harm, ...seen].map((q) => q.x);
    let xmin = Math.min(400, Math.max(0, Math.min(...xs) - 6 * fwhm));
    let xmax = Math.max(4000, Math.max(...harm.map((q) => q.x)) + 6 * fwhm, ...seen.filter((q) => Math.abs(q.y) > (kind === 'ir' ? 0.05 : 5e-4 * big)).map((q) => q.x + 6 * fwhm));
    if (o.exp) { xmin = Math.min(xmin, Math.max(0, Math.min(...o.exp.x))); xmax = Math.max(xmax, Math.max(...o.exp.x)); }
    const opt = { shape: o.shape || 'lorentz', fwhm, xmin, xmax, step: 1, normalize: 'none' };
    const e1 = SP().broaden(harm, opt);
    const e2 = SP().broaden(an.map((q) => ({ x: q.x, y: q.y })), opt);
    const top = (y) => { let m = 0; for (const v of y) m = Math.max(m, Math.abs(v)); return m || 1; };
    const n1 = o.exp ? top(e1.y) : 1;
    const n2 = o.exp ? top(e2.y) : 1;
    const k = (top(e2.y) / n2) / Math.max(1e-12, ...an.map((q) => Math.abs(q.y)));
    const sticks = an.filter((q) => q.i >= 0 && Math.abs(q.y) > low);
    const list = [
      { name: 'Harmonik', x: Array.from(e1.x), y: Array.from(e1.y, (v) => v / n1), markers: false, pickable: false, color: C_REF, dash: [5, 3], width: 1.6 },
      { name: 'Anharmonik', x: Array.from(e2.x), y: Array.from(e2.y, (v) => v / n2), markers: false, pickable: false, color: C_MAIN },
      { name: 'Anharmonik bantlar', x: sticks.map((q) => q.x), y: sticks.map((q) => q.y * k), sticks: true, color: C_LINE, width: 1.5 },
    ];
    if (o.exp) list.push({ name: 'Deneysel', x: o.exp.x, y: o.exp.y, markers: false, pickable: false, color: C_EXP, dash: [2, 3] });
    return { list, sticks, k };
  }

  /**
   * Bandı istenen yarı yükseklik genişliğine açar: y/νᵖ üzerinde Gauss katlaması (p: soğurma 1, yayın 3, iyonlaşma 0),
   * sonra νᵖ ile çarpılır. Alan (y/νᵖ) korunur.
   */
  function widen(nu, y, from, to, power = 0) {
    const n = nu.length;
    const extra = Math.sqrt(Math.max(0, to * to - from * from));
    if (n < 3 || extra < 1) return { nu: Array.from(nu), y: Array.from(y) };
    const d = (nu[n - 1] - nu[0]) / (n - 1);
    const sig = extra / Math.sqrt(8 * Math.log(2)) / d;
    const half = Math.max(1, Math.ceil(4 * sig));
    const ker = [];
    let tot = 0;
    for (let k = -half; k <= half; k++) { const w = Math.exp((-k * k) / (2 * sig * sig)); ker.push(w); tot += w; }
    const base = Array.from(y, (v, i) => v / Math.pow(nu[i], power));
    const ox = [];
    const oy = [];
    for (let i = -half; i < n + half; i++) {
      const x = nu[0] + i * d;
      if (x <= 0) continue;
      let s = 0;
      for (let k = Math.max(-half, i - (n - 1)); k <= Math.min(half, i); k++) s += ker[k + half] * base[i - k];
      ox.push(x);
      oy.push((s / tot) * Math.pow(x, power));
    }
    return { nu: ox, y: oy };
  }

  const X_UNIT = {
    nm: { label: 'Dalga boyu (nm)', of: (cm) => 1e7 / cm, digits: 1, unit: 'nm' },
    ev: { label: 'Enerji (eV)', of: (cm) => cm / CM_PER_EV, digits: 3, unit: 'eV' },
    cm: { label: 'Dalga sayısı (cm⁻¹)', of: (cm) => cm, digits: 0, unit: 'cm⁻¹' },
  };
  const BAND_LABEL = { absorption: 'Soğurma', emission: 'Yayın' };
  const BAND_COLOR = { absorption: C_MAIN, emission: C_REF };
  const bandName = (v, key) => (v.final === 'charge' ? 'İyonlaşma' : BAND_LABEL[key]);

  /**
   * Vibronik çizim serileri. o: {bands: ['absorption', …], unit, fwhm, shift (eV), lines, exp}
   * Tek bant kendi biriminde (soğurma: ε), birden çok bant ya da deneysel eğriyle en büyüğü 1 olacak biçimde.
   */
  function vibSeries(v, o = {}) {
    const unit = X_UNIT[o.unit] ? o.unit : 'nm';
    const toX = X_UNIT[unit].of;
    const shift = (Number(o.shift) || 0) * CM_PER_EV;
    const keys = (o.bands || Object.keys(v.bands)).filter((k) => v.bands[k]);
    const eps = v.final !== 'charge' && keys.length === 1 && keys[0] === 'absorption' && !o.exp;
    const list = [];
    const lines = [];
    for (const key of keys) {
      const b = v.bands[key];
      const power = v.final === 'charge' ? 0 : key === 'emission' ? 3 : 1;
      const w = widen(b.nu, b.y, v.fwhm_cm || 40, Math.max(o.fwhm || 300, v.fwhm_cm || 40), power);
      const pts = w.nu.map((c, i) => {
        const c1 = c + shift;
        // Yayın şiddeti dalga boyu ekseninde birim nm başınadır: I(λ) = I(ν̃)·ν̃²
        return [c1, key === 'emission' && unit === 'nm' ? w.y[i] * c1 * c1 : w.y[i]];
      }).filter((p) => p[0] > 100);
      const top = pts.reduce((m, p) => Math.max(m, p[1]), 0) || 1;
      // Çizim yalnız şiddetin olduğu aralığı kaplar (dalga boyunda kızılötesi kuyruk ekseni uzatmasın)
      const live = (p) => p[1] > 2e-3 * top;
      const first = pts.findIndex(live);
      let last = pts.length - 1;
      while (last > first && !live(pts[last])) last--;
      if (first >= 0) pts.splice(last + 1), pts.splice(0, first);
      const norm = eps ? 1 : top;
      const x = pts.map((p) => toX(p[0]));
      list.push({ key, name: bandName(v, key), x, y: pts.map((p) => p[1] / norm), markers: false, pickable: false, color: BAND_COLOR[key] });
      if (o.lines !== false) {
        const big = Math.max(1e-30, ...b.lines.map((l) => l.share));
        const span = pts.length ? [Math.min(pts[0][0], pts[pts.length - 1][0]), Math.max(pts[0][0], pts[pts.length - 1][0])] : [100, Infinity];
        const use = b.lines.filter((l) => l.cm + shift >= span[0] && l.cm + shift <= span[1] && l.share > 1e-3 * big);
        list.push({
          key, line: true, name: keys.length > 1 ? '' : '0 K geçişleri', sticks: true, color: keys.length > 1 ? BAND_COLOR[key] : C_LINE, width: 1.3,
          x: use.map((l) => toX(l.cm + shift)), y: use.map((l) => (0.9 * (top / norm) * l.share) / big),
        });
        lines[list.length - 1] = use;
      }
    }
    if (o.exp) list.push({ name: `Deneysel: ${o.exp.name}`, x: o.exp.cm.map(toX), y: o.exp.y, markers: false, pickable: false, color: C_EXP, dash: [5, 4] });
    return { list, lines, eps, unit };
  }

  /** Vibronik geçişin adı: [] → "0–0", [[6, 1], [8, 2]] → "6¹ 8²" (mod numarası, kuanta). */
  const lineLabel = (to) => ((to || []).length ? to.map(([m, q]) => `${m}${sup(q)}`).join(' ') : '0–0');

  /** Mod başına yer değiştirme ve yeniden düzenlenme enerjisi (S'ye göre). */
  function modeRows(v, key) {
    const b = v.bands[key];
    const f = key === 'emission' ? v.freqs_initial : v.freqs_final;
    return (b.S || []).map((s, i) => ({ no: i + 1, cm: f[i], S: s, lam: s * f[i], K: key === 'emission' ? null : v.K[i] })).sort((p, q) => q.lam - p.lam);
  }

  /* ---------- CSV ---------- */
  const q = (x) => `"${String(x == null ? '' : x).replace(/"/g, '""')}"`;
  const numS = (x) => (x == null || !Number.isFinite(Number(x)) ? '' : String(x));
  function bandsCSV(xd) {
    const head = ['atama', 'tur', 'harmonik_cm-1', 'vpt2_cm-1', 'anharmonik_cm-1', 'kayma_cm-1', 'ir_km_mol-1', ...(xd.raman ? ['raman_A4_amu', 'depolarizasyon'] : []), ...(xd.vcd ? ['VCD_R_1e-44_esu2cm2'] : []), 'karisim'];
    return `${[head.join(','), ...bandRows(xd).map((r) => [q(r.label), KIND_LABEL[r.kind], numS(r.harm), numS(r.vpt2), numS(r.cm), r.shift.toFixed(3), numS(r.ir), ...(xd.raman ? [numS(r.raman), numS(r.depol)] : []), ...(xd.vcd ? [numS(r.vcd)] : []), q(mixText(r.mix))].join(','))].join('\n')}\n`;
  }
  function chiCSV(xd) {
    const names = xd.a.active;
    return `${[['chi_cm-1', ...names].join(','), ...xd.a.chi.map((r, i) => [names[i], ...r.map(numS)].join(','))].join('\n')}\n`;
  }
  function linesCSV(v, key) {
    const b = v.bands[key];
    return `${['gecis,dalga_sayisi_cm-1,dalga_boyu_nm,pay', ...b.lines.map((l) => [q(lineLabel(l.to)), l.cm, (1e7 / l.cm).toFixed(3), l.share].join(','))].join('\n')}\n`;
  }

  /* ---------- Özet ---------- */
  const fmt = (v, d = 2) => (v == null || !Number.isFinite(Number(v)) ? '—' : U().fmt(Number(v), d));
  function summaryLine(rec) {
    const xa = extractAnharm(rec);
    if (xa) {
      const f = bandRows(xa, { kind: 'fund' });
      if (!f.length) return '';
      const strong = f.some((r) => r.ir > 0) ? f.reduce((p, r) => ((r.ir || 0) > (p.ir || 0) ? r : p), f[0]) : f[f.length - 1];
      return `${strong.label} ${fmt(strong.harm, 0)} → ${fmt(strong.cm, 0)} cm⁻¹; ZPE ${fmt(xa.a.zpe_harm_cm * CM_KCAL, 2)} → ${fmt(xa.a.zpe_cm * CM_KCAL, 2)} kcal/mol`;
    }
    const xv = extractVibronic(rec);
    if (!xv) return '';
    const v = xv.v;
    const parts = [`0–0 ${fmt(v.zero_eV, 2)} eV`];
    for (const k of Object.keys(v.bands)) {
      const c = v.bands[k].peak_cm;
      parts.push(v.final === 'charge' ? `${bandName(v, k)} ${fmt(c / CM_PER_EV, 2)} eV` : `${bandName(v, k)} ${fmt(1e7 / c, 0)} nm`);
    }
    return parts.join('; ');
  }

  /* ---------- Kurulum ---------- */
  function buildSetup(env) {
    const { h, opt } = env;
    const M = () => env.model();
    const fieldL = (label, input, title, cls) => h('label', { class: `calc-field${cls ? ` ${cls}` : ''}`, title: title || null }, h('span', { class: 'calc-label', text: label }), input);
    const num = (key, aria, a) => {
      const i = h('input', { type: 'number', class: 'calc-num', 'data-key': key, 'aria-label': aria, ...a });
      i.addEventListener('change', () => { M()[key] = i.value === '' ? null : Number(i.value); env.changed(); });
      return i;
    };
    const sel = (key, aria, list) => {
      const s = h('select', { 'aria-label': aria, 'data-key': key }, list.map((x) => opt(x.key, x.label, x.desc ? { title: x.desc } : undefined)));
      s.addEventListener('change', () => { M()[key] = s.value; env.changed(); });
      return s;
    };
    const step = num('vpStep', 'Yer değiştirme adımı (Å·√amu)', { min: '0.002', max: '0.1', step: '0.005' });
    const floor = num('vpMin', 'En düşük anharmonik mod (cm⁻¹)', { min: '0', max: '2000', step: '50' });
    const field = sel('vpField', 'Anharmonik terimler', FIELDS);
    const fieldNote = h('p', { class: 'calc-note muted' });
    const fieldRow = fieldL('Anharmonik terimler', field, 'Harmonik frekanslar her zaman seçilen yöntemle hesaplanır; burada yalnız üçüncü ve dördüncü türevlerin düzeyi seçilir', 'wide');
    const vp = h('div', { class: 'calc-sub calc-mag', 'data-show': 'vpt2' },
      h('h4', { text: 'Anharmonik düzeltme' }), fieldRow, fieldNote,
      h('div', { class: 'calc-grid2' },
        fieldL('Yer değiştirme adımı', step, 'Her normal koordinat boyunca ± yer değiştirme (Å·√amu); varsayılan 0,02'),
        fieldL('En düşük mod (cm⁻¹)', floor, 'Bu sınırın altındaki modlar harmonik bırakılır; dönen metil ve gevşek burulmalarda 200–300 önerilir')),
      h('p', { class: 'calc-note muted', text: 'Temel frekanslar, üst tonlar, birleşim bantları ve Fermi rezonansları hesaplanır; sonuç deneyle ölçek çarpanı olmadan karşılaştırılır.' }));
    const fin = sel('vbFinal', 'Son durum', FINALS);
    const mod = sel('vbModel', 'Vibronik model', MODELS);
    const modDesc = h('p', { class: 'calc-note muted' });
    const rootN = num('vbRoot', 'Uyarılmış durum', { min: '1', max: '20', step: '1' });
    const kind = sel('vbKind', 'Uyarılma yöntemi', KINDS);
    const band = sel('vbBand', 'Bant', BANDS);
    const temp = num('vbTemp', 'Sıcaklık (K)', { min: '0', max: '3000', step: '10' });
    const q1 = num('vbCharge', 'Son durumun yükü', { min: '-50', max: '50', step: '1' });
    const s1 = num('vbMult', 'Son durumun çokluğu', { min: '1', max: '20', step: '1' });
    const ht = h('input', { type: 'checkbox', 'data-key': 'vbHt', onchange: () => { M().vbHt = ht.checked; env.changed(); } });
    const iso = h('input', { type: 'text', maxlength: '400', placeholder: 'ör. H:2 ya da 3:2, 1:18', 'aria-label': 'İzotoplar (vibronik)', spellcheck: 'false', autocomplete: 'off' });
    iso.addEventListener('change', () => { M().isotopes = iso.value.trim(); env.changed(); });
    const exc = [fieldL('Durum (S₁ = 1)', rootN, 'Vibronik yapısı hesaplanacak tekli uyarılmış durum'), fieldL('Yöntem', kind), fieldL('Bant', band)];
    const chg = [fieldL('Son yük', q1, 'Boş: bir elektron koparılmış durum'), fieldL('Son çokluk', s1, 'Boş: kendiliğinden')];
    const htRow = h('label', { class: 'calc-check wide', title: 'Geçiş dipolünün titreşimle değişmesi: yasak ya da zayıf geçişlerde bant şiddetinin kaynağı' }, ht, h('span', { text: 'Herzberg–Teller etkisi (zayıf ve yasak geçişler)' }));
    const vb = h('div', { class: 'calc-sub calc-mag', 'data-show': 'vibronic' },
      h('h4', { text: 'Vibronik yapı' }),
      fieldL('Son durum', fin, '', 'wide'), fieldL('Model', mod, '', 'wide'), modDesc,
      h('div', { class: 'calc-grid2' }, ...exc, ...chg, fieldL('Sıcaklık (K)', temp, 'Başlangıç durumunun titreşim düzeylerinin ısıl doluluğu; 0 K soğuk demet'), fieldL('İzotoplar', iso, 'Atom numarası ya da element : kütle numarası, virgülle')),
      htRow);
    function sync() {
      const m = { ...defaults(), ...M() };
      vp.hidden = m.jobType !== 'vpt2';
      vb.hidden = m.jobType !== 'vibronic';
      const put = (el, v) => { if (el.ownerDocument.activeElement !== el || el.type !== 'number') el.value = v == null ? '' : String(v); };
      put(step, m.vpStep);
      put(floor, m.vpMin);
      field.value = has(FIELDS, m.vpField) ? m.vpField : 'auto';
      fieldRow.hidden = fieldNote.hidden = !isAb(m.method);
      const mol = env.mol ? env.mol() : null;
      fieldNote.textContent = FIELD_NOTE[mol && mol.atoms ? fieldLevel(m, mol.atoms.length) : m.vpField === 'auto' ? 'auto' : fieldLevel(m, 2)] || '';
      fin.value = m.vbFinal;
      mod.value = MODEL[m.vbModel] ? m.vbModel : 'vg';
      modDesc.textContent = MODEL[mod.value].desc;
      put(rootN, m.vbRoot);
      kind.value = m.vbKind;
      band.value = m.vbBand;
      put(temp, m.vbTemp);
      put(q1, m.vbCharge);
      put(s1, m.vbMult);
      const f = finalState({ ...m, vbCharge: m.vbCharge, vbMult: m.vbMult });
      q1.placeholder = String(f.charge);
      s1.placeholder = String(f.mult);
      ht.checked = !!m.vbHt;
      if (iso.ownerDocument.activeElement !== iso) iso.value = m.isotopes || '';
      const on = m.vbFinal !== 'charge';
      for (const e of [...exc, htRow]) e.hidden = !on;
      for (const e of chg) e.hidden = on;
    }
    return { els: [vp, vb], sync };
  }

  /* ---------- Sonuç: ortak parçalar ---------- */
  const numC = (text, cls) => ({ text, num: true, cls });
  function table(h, head, rows, cls, label) {
    return h('div', { class: 'calc-table-wrap' }, h('table', { class: `calc-table ${cls || ''}`, 'aria-label': label || null },
      h('thead', {}, h('tr', {}, head.map((t) => h('th', { class: t.num ? 'num' : null, text: t.text != null ? t.text : t, title: t.title || null })))),
      h('tbody', {}, rows)));
  }
  const td = (h, text, cls) => h('td', { class: cls || null, text });
  function kv(h, rows) {
    return h('dl', { class: 'calc-kv' }, ...rows.filter(Boolean).flatMap(([k, val, title]) => [h('dt', { text: k, title: title || null }), h('dd', { text: val })]));
  }
  function head(h, title, note) {
    return h('div', { class: 'calc-sec-head' }, h('h4', { text: title }), note ? h('span', { class: 'muted', text: note }) : null);
  }
  function labelled(h, text, input, title) {
    return h('label', { class: 'calc-pl-opt', title: title || null }, h('span', { text }), input);
  }
  function plotBox(env, cls) {
    const holder = env.h('div', { class: `calc-plot calc-spec-plot ${cls}` });
    const p = { holder, plot: null };
    p.draw = (o, zoom) => {
      if (!M3D.Plot) return;
      if (!p.plot) {
        p.plot = M3D.Plot.create(holder, o);
        if (zoom) p.plot.setZoom(zoom);
      } else p.plot.update(o);
      if (env.addPlot) env.addPlot(p.plot);
    };
    return p;
  }
  function saveRow(env, get, base, label, csv) {
    const { h } = env;
    return h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: label }),
      ['png', 'svg', 'csv'].map((k) => h('button', { type: 'button', class: 'btn ghost small', text: k.toUpperCase(), onclick: async () => {
        const p = get();
        if (!p || !env.saveOutput) return;
        if (k === 'png') await env.saveOutput(p.toPNG(2), `${base}.png`, 'dataurl');
        if (k === 'svg') await env.saveOutput(p.toSVG(), `${base}.svg`, 'text');
        if (k === 'csv') await env.saveOutput(csv ? csv() : p.toCSV(), `${base}.csv`, 'text');
      } })));
  }
  /** Deneysel spektrum düğmeleri; st.exp = {name, cm[], y[]} (dalga sayısına çevrilmiş, en büyüğü 1). */
  function expButtons(env, st, def) {
    const { h } = env;
    const fileIn = h('input', { type: 'file', accept: '.jdx,.dx,.jcamp,.csv,.txt,.tsv', hidden: true, 'aria-label': 'Deneysel spektrum dosyası' });
    fileIn.addEventListener('change', async () => {
      const f = fileIn.files && fileIn.files[0];
      fileIn.value = '';
      if (!f) return;
      try {
        st.exp = readExperiment(await f.text(), f.name, def);
        st.zoom = null;
        env.rerender();
      } catch (e) {
        if (env.toast) env.toast(`Spektrum okunamadı: ${(e && e.message) || e}`, 'error');
      }
    });
    return [h('button', { type: 'button', class: 'btn ghost small', text: st.exp ? 'Deneyseli değiştir…' : 'Deneysel spektrum…', title: 'JCAMP-DX ya da CSV dosyasını hesaplananla üst üste çiz (en büyük değere göre ölçeklenir)', onclick: () => fileIn.click() }),
      st.exp ? h('button', { type: 'button', class: 'btn ghost small', text: 'Deneyseli kaldır', onclick: () => { st.exp = null; env.rerender(); } }) : null, fileIn];
  }
  /** Dosyadaki eğri: birimi yazmıyorsa def ('cm-1', 'nm', 'eV'; 'auto': değer aralığından). */
  function readExperiment(text, name, def) {
    const sp = SP().parseSpectrum(text, name);
    const y = Array.from(sp.y);
    let unit = sp.xUnit;
    if (!unit || sp.xGuessed) unit = def !== 'auto' ? def : SP().guessUnit(sp.x);
    const pts = Array.from(sp.x, (v, i) => [SP().convertX(v, unit, 'cm-1'), y[i]]).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[0] > 0).sort((a, b) => a[0] - b[0]);
    const m = pts.reduce((a, p) => Math.max(a, Math.abs(p[1])), 0);
    if (!(m > 0)) throw new Error('boş spektrum');
    return { name: sp.title || name, cm: pts.map((p) => p[0]), y: pts.map((p) => p[1] / m) };
  }
  /** 3B sahnede titreşim: modların toplamı (üst ton ve birleşimlerde ilgili modlar birlikte). */
  function play(env, atoms, modes, list, label) {
    if (!env.vib || !modes || !atoms || !list.length || !list.every((m) => modes[m - 1])) return false;
    const n = atoms.length;
    const v = Array.from({ length: n }, () => [0, 0, 0]);
    for (const m of new Set(list)) modes[m - 1].forEach((r, a) => { for (let c = 0; c < 3; c++) v[a][c] += r[c] / Math.sqrt(new Set(list).size); });
    env.vib.play(atoms, v, { amplitude: 0.25, speed: 1, arrows: true, label });
    return true;
  }
  const warnRows = (box, h, list, re) => { for (const w of list.filter((x) => re.test(x.code || ''))) box.append(h('div', { class: 'calc-warn', text: w.msg })); };

  /* ---------- Sonuç: anharmonik ---------- */
  function renderAnharm(box, env) {
    const { h } = env;
    const xd = env.data;
    const a = xd.a;
    const fd = env.fd;
    const st = env.st.anharm = env.st.anharm || { range: 'main', fwhm: 10, shape: 'lorentz', kind: 'all', min: 0.1, sel: null, exp: null, zoom: null };
    const hasIr = a.bands.some((b) => b.ir != null);
    const kinds = specKinds(xd);
    const hasRam = kinds.includes('raman');
    const hasVcd = kinds.includes('vcd');
    if (!kinds.includes(st.spec)) st.spec = kinds[0];
    box.append(h('p', { class: 'calc-note' }, h('b', { text: 'Anharmonik titreşim: ' }), h('span', { text: ['VPT2', xd.step.method_label].filter(Boolean).join(' · ') })));
    warnRows(box, h, xd.warnings, /^W_VPT2/);

    // Özet kartı
    const fund = bandRows(xd, { kind: 'fund' });
    const dz = a.zpe_cm - a.zpe_harm_cm;
    const mean = fund.length ? fund.reduce((s, r) => s + r.shift / r.harm, 0) / fund.length : 0;
    box.append(h('div', { class: 'calc-card' }, kv(h, [
      ['Sıfır nokta enerjisi (harmonik)', `${fmt(a.zpe_harm_cm * CM_KCAL, 3)} kcal/mol · ${fmt(a.zpe_harm_cm, 1)} cm⁻¹`],
      ['Sıfır nokta enerjisi (anharmonik)', `${fmt(a.zpe_cm * CM_KCAL, 3)} kcal/mol · ${fmt(a.zpe_cm, 1)} cm⁻¹`],
      ['Fark', `${fmt(dz * CM_KCAL, 3)} kcal/mol`],
      ['Temel frekanslarda ortalama kayma', `%${fmt(100 * mean, 1)}`],
      a.fermi && a.fermi.length ? ['Fermi rezonansı', a.fermi.slice(0, 6).map(([i, j, k]) => `ν${sub(k)} ≈ ${stateLabel([i, j])}`).join(', ') + (a.fermi.length > 6 ? ` (+${a.fermi.length - 6})` : '')] : null,
      a.field ? ['Üçüncü ve dördüncü türevler', a.field, 'Harmonik frekanslar ve birinci dipol türevleri seçilen yöntemle, yalnız bu terimler daha hızlı bir yöntemle'] : null,
      ['İkinci türev hesabı', `${a.hessians}${a.mirrored ? ` (${a.mirrored} yer değiştirme bakışımdan)` : ''}`],
    ])));

    // Spektrum
    if (kinds.length) box.append(anharmSpectrum(env, xd, st, (r) => pick(r)));

    // Bant tablosu
    const kindSel = h('select', { 'aria-label': 'Bant türü' }, [['all', 'Tümü'], ['fund', 'Temel'], ['over', 'Üst ton'], ['comb', 'Birleşim']].map(([k, t]) => h('option', { value: k, selected: st.kind === k, text: t })));
    kindSel.addEventListener('change', () => { st.kind = kindSel.value; env.rerender(); });
    const minIn = h('input', { type: 'number', class: 'calc-num', min: '0', max: '1000', step: '0.1', value: String(st.min), 'aria-label': 'En az IR yoğunluğu (km/mol)' });
    minIn.addEventListener('change', () => { const v = Number(minIn.value); if (v >= 0) { st.min = v; env.rerender(); } });
    const rows = bandRows(xd, { kind: st.kind, min: hasIr ? st.min : 0 });
    const shown = rows.slice(0, ROWS);
    const body = shown.map((r) => h('tr', { class: st.sel === r.i ? 'on' : null, tabindex: '0', 'data-band': r.label, onclick: () => pick(r), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(r); } } },
      td(h, r.label, 'calc-irrep'), h('td', { class: 'muted', text: KIND_LABEL[r.kind] }), td(h, fmt(r.harm, 1), 'num muted'), td(h, fmt(r.cm, 1), 'num'), td(h, fmt(r.shift, 1), 'num muted'),
      hasIr ? td(h, fmt(r.ir, 2), 'num') : null, hasRam ? td(h, fmt(r.raman, 2), 'num') : null, hasVcd ? td(h, fmt(r.vcd, 2), 'num') : null, td(h, mixText(r.mix), 'muted calc-mix')));
    box.append(head(h, 'Bant atamaları', `${rows.length} / ${a.bands.length} bant`),
      h('div', { class: 'calc-vib-ctl' }, labelled(h, 'Tür', kindSel), hasIr ? labelled(h, 'En az IR (km/mol)', minIn, 'Temel frekanslar her zaman gösterilir') : null),
      h('div', { class: 'calc-modes-wrap' }, table(h, ['Atama', 'Tür', numC('Harmonik (cm⁻¹)'), numC('Anharmonik (cm⁻¹)'), numC('Kayma'), ...(hasIr ? [numC('IR (km/mol)')] : []), ...(hasRam ? [numC('Raman (Å⁴/amu)')] : []), ...(hasVcd ? [numC('R (10⁻⁴⁴ esu²·cm²)')] : []), 'Karışım'], body, 'calc-modes calc-bands', 'Bant atamaları')),
      ...(rows.length > ROWS ? [h('p', { class: 'calc-note muted', text: `İlk ${ROWS} bant gösteriliyor; tamamı CSV dosyasında.` })] : []),
      h('p', { class: 'calc-note muted', text: 'νₖ: Titreşimler sekmesindeki k numaralı mod. Satıra tıklayınca titreşim 3B sahnede oynar.' }),
      h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Dışa aktar:' }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'Bant tablosu (CSV)', onclick: () => env.saveOutput && env.saveOutput(bandsCSV(xd), `${env.base}-anharmonik.csv`, 'text') }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'Anharmonik sabitler χ (CSV)', onclick: () => env.saveOutput && env.saveOutput(chiCSV(xd), `${env.base}-chi.csv`, 'text') })));

    // Dönme sabitleri
    if (a.rot && a.rot.Be_cm && a.rot.Be_cm.length) {
      const R = a.rot;
      box.append(head(h, 'Dönme sabitleri'), table(h, ['', numC('Bₑ (cm⁻¹)'), numC('B₀ (cm⁻¹)'), numC('Bₑ (GHz)'), numC('B₀ (GHz)')],
        R.axes.map((ax, i) => h('tr', {}, h('th', { text: ax }), td(h, fmt(R.Be_cm[i], 5), 'num'), td(h, fmt(R.B0_cm[i], 5), 'num'), td(h, fmt(R.Be_cm[i] * GHZ_PER_CM, 4), 'num'), td(h, fmt(R.B0_cm[i] * GHZ_PER_CM, 4), 'num'))), 'calc-rotc', 'Dönme sabitleri'),
      h('p', { class: 'calc-note muted', text: 'Bₑ denge geometrisinin, B₀ titreşimle ortalanmış taban düzeyin sabitidir; mikrodalga spektrumundan ölçülen B₀\'dır (merkezkaç etkisi içermez).' }));
    }

    // Termokimya: harmonik ve anharmonik
    const t0 = xd.step.thermo;
    const t1 = a.thermo;
    if (t0 && t1) {
      const row = (label, k, corr) => h('tr', {}, h('th', { text: label }), td(h, fmt((corr ? t0.corr[k] : t0[k]) * KCAL, 3), 'num'), td(h, fmt((corr ? t1.corr[k] : t1[k]) * KCAL, 3), 'num'),
        td(h, fmt(((corr ? t1.corr[k] : t1[k]) - (corr ? t0.corr[k] : t0[k])) * KCAL, 3), 'num muted'));
      box.append(head(h, 'Termokimya düzeltmeleri', `${fmt(t1.T, 2)} K · kcal/mol`), table(h, ['', numC('Harmonik'), numC('Anharmonik'), numC('Fark')],
        [row('Sıfır nokta enerjisi', 'zpe', true), row('Isıl düzeltme, H', 'H', true), row('Isıl düzeltme, G', 'G', true)], '', 'Harmonik ve anharmonik termokimya'));
    }

    function pick(r) {
      st.sel = r.i;
      const go = (modes) => play(env, fd && fd.atoms, modes, r.modes, `${r.label} · ${fmt(r.cm, 1)} cm⁻¹`);
      for (const tr of box.querySelectorAll('tr[data-band]')) tr.classList.toggle('on', tr.dataset.band === r.label);
      if (st.redraw) st.redraw();
      if (fd && fd.modes) go(fd.modes);
      else if (env.loadFdModes) env.loadFdModes().then((m) => { if (m) go(m); }).catch(() => {});
    }
  }

  /** Temel frekansların kapladığı aralık (cm⁻¹); üst tonlar bunun dışında kalabilir. */
  function mainRange(xd) {
    const f = bandRows(xd, { kind: 'fund' }).flatMap((r) => [r.harm, r.cm]).filter(Number.isFinite);
    if (!f.length) return null;
    return { lo: Math.max(0, Math.floor((Math.min(...f) - 200) / 100) * 100), hi: Math.ceil((Math.max(...f) + 200) / 100) * 100 };
  }

  function anharmSpectrum(env, xd, st, onPick) {
    const { h } = env;
    const kinds = specKinds(xd);
    const S = SPEC[st.spec];
    const kindSel = kinds.length > 1 ? h('select', { 'aria-label': 'Spektrum türü', onchange: () => { st.spec = kindSel.value; st.exp = null; env.rerender(); } }, kinds.map((k) => h('option', { value: k, selected: st.spec === k, text: SPEC[k].label }))) : null;
    const shape = h('select', { 'aria-label': 'Çizgi biçimi' }, [['lorentz', 'Lorentz'], ['gauss', 'Gauss'], ['voigt', 'Voigt']].map(([k, l]) => h('option', { value: k, selected: st.shape === k, text: l })));
    shape.addEventListener('change', () => { st.shape = shape.value; draw(); });
    const w = h('input', { type: 'number', min: '1', max: '200', step: '1', value: String(st.fwhm), class: 'calc-num', 'aria-label': 'Yarı yükseklikte tam genişlik (cm⁻¹)' });
    w.addEventListener('change', () => { const v = Number(w.value); if (v >= 1 && v <= 200) { st.fwhm = v; draw(); } });
    const span = h('select', { 'aria-label': 'Gösterilen aralık' }, [['main', 'Temel bantlar'], ['all', 'Üst tonlarla']].map(([k, l]) => h('option', { value: k, selected: st.range === k, text: l })));
    span.addEventListener('change', () => { st.range = span.value; st.zoom = null; draw(); });
    const p = plotBox(env, 'calc-anharm-plot');
    let cur = null;
    function draw() {
      cur = irSeries(xd, { kind: st.spec, fwhm: st.fwhm, shape: st.shape, exp: st.exp ? { x: st.exp.cm, y: st.exp.y } : null });
      const at = st.sel == null ? -1 : cur.sticks.findIndex((s) => s.i === st.sel);
      p.draw({
        xLabel: 'Dalga sayısı (cm⁻¹)', yLabel: st.exp ? 'Bağıl şiddet' : S.y, invertX: st.spec !== 'raman', yMin: st.spec === 'vcd' ? undefined : 0, series: cur.list, zoom: true,
        highlight: at >= 0 ? { s: 2, i: at } : null, ariaLabel: `Harmonik ve anharmonik ${S.label} spektrumu`,
        tipX: (x) => `${fmt(x, 1)} cm⁻¹`,
        tipY: (_y, i) => { const b = cur.sticks[i] && bandRows(xd).find((r) => r.i === cur.sticks[i].i); return b ? `${b.label} · ${fmt(b[st.spec], 2)} ${S.unit}` : ''; },
        onPick: (_s, i) => { const b = cur.sticks[i]; if (b) onPick(bandRows(xd).find((r) => r.i === b.i)); },
        onZoom: (z) => { st.zoom = z; },
      }, st.zoom || (st.range === 'main' ? mainRange(xd) : null));
    }
    const sec = h('div', { class: 'calc-spec' }, head(h, `${S.label} spektrumu`, st.exp ? `deneysel: ${st.exp.name}` : 'yatay sürükleyerek yakınlaştırın'),
      h('div', { class: 'calc-vib-ctl' }, kindSel ? labelled(h, 'Tür', kindSel) : null, labelled(h, 'Çizgi biçimi', shape), labelled(h, 'FWHM (cm⁻¹)', w), labelled(h, 'Aralık', span), ...expButtons(env, st, 'cm-1')), p.holder);
    draw();
    st.redraw = draw;
    sec.append(saveRow(env, () => p.plot, `${env.base}-anharmonik-${st.spec}`, 'Spektrumu kaydet:'));
    const note = st.spec === 'raman' && xd.a.raman_curved === false ? 'Raman: bant konumları ve dalga fonksiyonları anharmonik, kutuplanabilirlik denge geometrisinde doğrusal alındı.'
      : st.spec === 'vcd' ? 'VCD: bant konumları anharmonik, dönme şiddetleri harmonik; Fermi rezonansında şiddet karışım payıyla bölünür. Üst tonların şiddeti hesaplanmaz.' : '';
    if (note) sec.append(h('p', { class: 'calc-note muted', text: note }));
    return sec;
  }

  /* ---------- Sonuç: vibronik ---------- */
  function renderVibronic(box, env) {
    const { h } = env;
    const { v, step, warnings } = env.data;
    const keys = Object.keys(v.bands);
    const st = env.st.vibronic = env.st.vibronic || { show: keys.length > 1 ? 'both' : keys[0], unit: v.final === 'charge' ? 'ev' : 'nm', fwhm: 300, shift: 0, lines: true, exp: null, zoom: null, sel: null };
    const bands = st.show === 'both' ? keys : [v.bands[st.show] ? st.show : keys[0]];
    const main = bands[0];
    const M = MODEL[v.model] || { label: v.model };
    box.append(h('p', { class: 'calc-note' }, h('b', { text: 'Vibronik spektrum: ' }),
      h('span', { text: v.final === 'charge' ? `yük ${v.charge}, çokluk ${v.mult}` : `S${v.root} · ${v.kind === 'tda' ? 'TDA' : 'TDDFT'}` }), ' · ', h('span', { text: M.label }), ' · ',
      h('span', { text: `${fmt(v.temperature, 0)} K` }), v.ht ? ' · ' : '', v.ht ? h('span', { text: 'Herzberg–Teller' }) : null, step.method_label ? ` · ${step.method_label}` : ''));
    warnRows(box, h, warnings, /^W_VIB|^W_TD/);

    const nm = (e) => `${fmt(e, 3)} eV${v.final === 'charge' ? '' : ` · ${fmt(HC_EV_NM / e, 1)} nm`}`;
    box.append(h('div', { class: 'calc-card' }, kv(h, [
      ['0–0 geçişi', nm(v.zero_eV), 'İki durumun titreşim taban düzeyleri arasındaki fark'],
      // Adyabatik modelde durum kendi minimumunda hesaplanır: oradaki dikey fark yayındır
      ...(v.opt ? [['Dikey soğurma', nm(v.opt.absorption_eV)], ['Dikey yayın', nm(v.vertical_eV)]] : [[v.final === 'charge' ? 'Dikey enerji' : 'Dikey uyarılma', nm(v.vertical_eV)]]),
      ['Adyabatik enerji', `${fmt(v.adiabatic_eV, 3)} eV`],
      ...keys.map((k) => [`${bandName(v, k)} tepesi`, nm(v.bands[k].peak_cm / CM_PER_EV)]),
      keys.length > 1 ? ['Stokes kayması (tepeler arası)', `${fmt(v.bands.absorption.peak_cm - v.bands.emission.peak_cm, 0)} cm⁻¹`] : null,
      ['Yeniden düzenlenme enerjisi', `${fmt(v.bands[main].reorg_cm / CM_PER_EV, 3)} eV · ${fmt(v.bands[main].reorg_cm, 0)} cm⁻¹`],
      v.strength_f != null ? ['Osilatör şiddeti f', `${fmt(v.strength_f, 4)}${v.band_f != null && v.ht ? ` (titreşimle ${fmt(v.band_f, 4)})` : ''}`] : null,
      v.lifetime_ns != null ? ['Işınımsal ömür', `${fmt(v.lifetime_ns, v.lifetime_ns < 100 ? 2 : 0)} ns`, 'Yalnız ışınımla sönüm; ışınımsız yollar ömrü kısaltır'] : null,
      v.det != null ? ['Mod örtüşmesi |det J|', fmt(Math.abs(v.det), 3)] : null,
    ])));

    box.append(vibronicSpectrum(env, v, st, keys, bands));
    box.append(lineTable(env, v, st, main));
    box.append(modeTable(env, v, st, main));
    if (v.duschinsky) box.append(duschinskyMap(env, v, st));
  }

  function vibronicSpectrum(env, v, st, keys, bands) {
    const { h } = env;
    const re = () => { st.zoom = null; env.rerender(); };
    const showSel = keys.length > 1 ? h('select', { 'aria-label': 'Gösterilen bant' }, [['both', 'Soğurma ve yayın'], ...keys.map((k) => [k, bandName(v, k)])].map(([k, t]) => h('option', { value: k, selected: st.show === k, text: t }))) : null;
    if (showSel) showSel.addEventListener('change', () => { st.show = showSel.value; st.sel = null; re(); });
    const unitSel = h('select', { 'aria-label': 'Eksen birimi' }, [['nm', 'nm'], ['ev', 'eV'], ['cm', 'cm⁻¹']].map(([k, t]) => h('option', { value: k, selected: st.unit === k, text: t })));
    unitSel.addEventListener('change', () => { st.unit = unitSel.value; re(); });
    const fw = h('input', { type: 'number', min: '40', max: '5000', step: '20', value: String(st.fwhm), class: 'calc-num', 'aria-label': 'Çizgi genişliği (cm⁻¹)' });
    fw.addEventListener('change', () => { const x = Number(fw.value); if (x >= 40 && x <= 5000) { st.fwhm = x; draw(); } });
    const sh = h('input', { type: 'number', min: '-3', max: '3', step: '0.05', value: String(st.shift), class: 'calc-num', 'aria-label': 'Enerji kaydırması (eV)' });
    sh.addEventListener('change', () => { const x = Number(sh.value); if (x >= -3 && x <= 3) { st.shift = x; draw(); } });
    const ln = h('input', { type: 'checkbox', checked: st.lines, 'aria-label': '0 K geçiş çizgileri' });
    ln.addEventListener('change', () => { st.lines = ln.checked; draw(); });
    const p = plotBox(env, 'calc-vibronic-plot');
    let cur = null;
    function draw() {
      cur = vibSeries(v, { bands, unit: st.unit, fwhm: st.fwhm, shift: st.shift, lines: st.lines, exp: st.exp });
      const u = X_UNIT[cur.unit];
      p.draw({
        xLabel: v.final === 'charge' && st.unit === 'ev' ? 'Bağlanma enerjisi (eV)' : u.label, yLabel: cur.eps ? 'ε (L mol⁻¹ cm⁻¹)' : 'Bağıl şiddet', yMin: 0, series: cur.list, zoom: true,
        ariaLabel: 'Vibronik spektrum', tipX: (x) => `${fmt(x, u.digits)} ${u.unit}`,
        tipY: (_y, i, s) => { const l = cur.lines[s] && cur.lines[s][i]; return l ? `${lineLabel(l.to)} · %${fmt(100 * l.share, 2)}` : ''; },
        onZoom: (z) => { st.zoom = z; },
      }, st.zoom);
    }
    const sec = h('div', { class: 'calc-spec' }, head(h, v.final === 'charge' ? 'Fotoelektron bandı' : 'Vibronik bant', st.exp ? `deneysel: ${st.exp.name}` : 'yatay sürükleyerek yakınlaştırın'),
      h('div', { class: 'calc-vib-ctl' }, showSel ? labelled(h, 'Bant', showSel) : null, labelled(h, 'Eksen', unitSel), labelled(h, 'FWHM (cm⁻¹)', fw, 'Çözelti spektrumunda 300–1000, soğuk demette 40'),
        labelled(h, 'Kaydır (eV)', sh, 'Hesaplanan bandı deneyle hizalamak için; çözücü kayması ve yöntem hatası burada karşılanır'),
        h('label', { class: 'calc-pl-opt' }, ln, h('span', { text: 'Geçiş çizgileri' })), ...expButtons(env, st, 'auto')), p.holder);
    draw();
    sec.append(saveRow(env, () => p.plot, `${env.base}-vibronik`, 'Spektrumu kaydet:', () => SP().toCSV(cur.list.filter((s) => !s.sticks), X_UNIT[cur.unit].label)));
    return sec;
  }

  function lineTable(env, v, st, key) {
    const { h } = env;
    const b = v.bands[key];
    const list = b.lines.slice(0, 40);
    const sec = h('div', {}, head(h, `Geçişler: ${bandName(v, key)}`, `0 K · listelenen toplam pay %${fmt(100 * b.part, 1)}`));
    sec.append(h('div', { class: 'calc-modes-wrap' }, table(h, ['Geçiş', numC('ν̃ (cm⁻¹)'), numC('λ (nm)'), numC('0–0\'a göre (cm⁻¹)'), numC('Pay (%)')],
      list.map((l) => h('tr', { 'data-line': lineLabel(l.to) }, td(h, lineLabel(l.to), 'calc-irrep'), td(h, fmt(l.cm, 0), 'num'), td(h, fmt(1e7 / l.cm, 1), 'num'), td(h, fmt(l.cm - b.zero_cm, 0), 'num muted'), td(h, fmt(100 * l.share, 2), 'num'))),
      'calc-modes calc-vlines', 'Vibronik geçişler')),
    h('p', { class: 'calc-note muted', text: 'Gösterim: mod numarası ve son durumdaki kuanta sayısı (8²: 8. mod iki kuanta). 0–0: titreşimsiz geçiş.' }),
    h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Dışa aktar:' }), h('button', { type: 'button', class: 'btn ghost small', text: 'Geçiş tablosu (CSV)', onclick: () => env.saveOutput && env.saveOutput(linesCSV(v, key), `${env.base}-gecisler.csv`, 'text') })));
    return sec;
  }

  function modeTable(env, v, st, key) {
    const { h } = env;
    const rows = modeRows(v, key).filter((r) => r.S > 1e-4).slice(0, 30);
    const other = v.model !== 'vg';
    const sec = h('div', {}, head(h, 'Mod yer değiştirmeleri', 'Huang–Rhys çarpanı S; satıra tıklayınca titreşim oynar'));
    if (!rows.length) { sec.append(h('p', { class: 'calc-note muted', text: 'Geometri bu geçişte değişmiyor; bant tek çizgiye yakın.' })); return sec; }
    const max = rows[0].lam || 1;
    sec.append(h('div', { class: 'calc-modes-wrap' }, table(h, [numC('Mod'), numC('Frekans (cm⁻¹)'), numC('S'), numC('Yeniden düzenlenme (cm⁻¹)')],
      rows.map((r) => h('tr', { class: st.sel === r.no ? 'on' : null, tabindex: '0', 'data-vmode': String(r.no), onclick: () => pick(r), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(r); } } },
        td(h, String(r.no), 'num'), td(h, fmt(r.cm, 1), 'num'), td(h, fmt(r.S, 3), 'num'), h('td', { class: 'num' }, h('span', { class: 'calc-bar', style: `--w:${Math.round((100 * r.lam) / max)}%` }), fmt(r.lam, 0)))),
      'calc-modes', 'Mod yer değiştirmeleri')));
    if (other) sec.append(h('p', { class: 'calc-note muted', text: key === 'emission' ? 'Numaralar taban durumun modlarıdır (Titreşimler sekmesi).' : 'Numaralar son durumun modlarıdır; taban durumunkilerle eşleşmeleri aşağıdaki haritada.' }));
    function pick(r) {
      st.sel = r.no;
      for (const tr of sec.querySelectorAll('tr[data-vmode]')) tr.classList.toggle('on', tr.dataset.vmode === String(r.no));
      const label = `Mod ${r.no} · ${fmt(r.cm, 1)} cm⁻¹`;
      const fd = env.fd;
      if (other && key !== 'emission') {
        loadFile(env, st).then((j) => { if (j && fd) play(env, v.atoms || fd.atoms, j.modes_final, [r.no], label); }).catch(() => {});
      } else if (fd && fd.modes) play(env, fd.atoms, fd.modes, [r.no], label);
      else if (env.loadFdModes) env.loadFdModes().then((m) => { if (m) play(env, fd.atoms, m, [r.no], label); }).catch(() => {});
    }
    return sec;
  }

  async function loadFile(env, st) {
    if (st.file) return st.file;
    if (!env.readText) return null;
    const j = JSON.parse(await env.readText('vibronic.json'));
    // Dosyadaki mod vektörleri düz (3N) ya da (N, 3) olabilir
    j.modes_final = (j.modes_final || []).map((m) => (Array.isArray(m[0]) ? m : Array.from({ length: m.length / 3 }, (_x, a) => m.slice(3 * a, 3 * a + 3))));
    st.file = j;
    return j;
  }

  /** Duschinsky haritası: J² (0 beyaz → 1 koyu mavi). Satır: son durumun modu, sütun: taban durumun modu. */
  function duschinskyMap(env, v, st) {
    const { h } = env;
    const sec = h('div', {}, head(h, 'Duschinsky haritası', 'iki durumun modlarının örtüşmesi (J²)'));
    const cv = h('canvas', { tabindex: '0', role: 'img', 'aria-label': 'Duschinsky haritası' });
    const tip = h('p', { class: 'calc-note muted', 'aria-live': 'polite', text: 'Köşegendeki koyu kareler modun iki durumda da aynı kaldığını gösterir; dağılan satırlar karışan modlardır.' });
    const wrap = h('div', { class: 'calc-heat calc-dusch' }, cv, tip);
    sec.append(wrap);
    const pad = { l: 48, r: 48, t: 8, b: 40 };
    const white = [255, 255, 255];
    const deep = [30, 58, 138];
    const color = (f) => { const t = Math.sqrt(Math.max(0, Math.min(1, f))); return `rgb(${white.map((c, i) => Math.round(c + (deep[i] - c) * t)).join(',')})`; };
    let J = null;
    let sel = null;
    let W = 520;
    let H = 400;
    const T = (tr, en) => (M3D.I18N && M3D.I18N.lang === 'en' ? en : tr);
    function paint() {
      const g = cv.getContext && cv.getContext('2d');
      if (!g || !J) return;
      W = Math.max(280, Math.min(520, wrap.clientWidth || 520));
      H = Math.round(W / 1.3);
      const dpr = Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      cv.style.width = `${W}px`;
      cv.style.height = `${H}px`;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = J.length;
      const cw = (W - pad.l - pad.r) / n;
      const ch = (H - pad.t - pad.b) / n;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        g.fillStyle = color(J[i][j] ** 2);
        g.fillRect(pad.l + j * cw, pad.t + i * ch, Math.ceil(cw), Math.ceil(ch));
      }
      g.strokeStyle = '#d8e0ea';
      g.strokeRect(pad.l, pad.t, W - pad.l - pad.r, H - pad.t - pad.b);
      if (sel) { g.strokeStyle = '#d97706'; g.lineWidth = 2; g.strokeRect(pad.l + sel[1] * cw, pad.t + sel[0] * ch, cw, ch); g.lineWidth = 1; }
      g.fillStyle = '#374151';
      g.font = `12px ${(getComputedStyle(cv).fontFamily || 'sans-serif')}`;
      g.textAlign = 'center';
      const every = Math.max(1, Math.ceil(n / 12));
      for (let j = 0; j < n; j += every) g.fillText(String(j + 1), pad.l + (j + 0.5) * cw, H - pad.b + 16);
      g.textAlign = 'right';
      for (let i = 0; i < n; i += every) g.fillText(String(i + 1), pad.l - 6, pad.t + (i + 0.5) * ch + 4);
      g.textAlign = 'center';
      g.fillText(T('Taban durumun modu', 'Ground-state mode'), pad.l + (W - pad.l - pad.r) / 2, H - 8);
      g.save();
      g.translate(14, pad.t + (H - pad.t - pad.b) / 2);
      g.rotate(-Math.PI / 2);
      g.fillText(T('Son durumun modu', 'Final-state mode'), 0, 0);
      g.restore();
      const bx = W - pad.r + 16;
      const bh = H - pad.t - pad.b;
      for (let y = 0; y < bh; y++) { g.fillStyle = color(1 - y / bh); g.fillRect(bx, pad.t + y, 14, 1); }
      g.strokeStyle = '#d8e0ea';
      g.strokeRect(bx, pad.t, 14, bh);
      g.fillStyle = '#374151';
      g.textAlign = 'left';
      g.fillText('1', bx + 20, pad.t + 10);
      g.fillText('J²', bx + 20, pad.t + bh / 2);
      g.fillText('0', bx + 20, H - pad.b);
    }
    function tell() {
      if (!sel || !J) return;
      const [i, j] = sel;
      tip.textContent = '';
      tip.append(h('span', { text: `Son durum ${i + 1}: ${fmt(v.freqs_final[i], 1)} cm⁻¹` }), ' · ', h('span', { text: `Taban durum ${j + 1}: ${fmt(v.freqs_initial[j], 1)} cm⁻¹` }), ' · ', `J² = ${fmt(J[i][j] ** 2, 3)}`);
    }
    const at = (ev) => {
      const r = cv.getBoundingClientRect();
      const n = J ? J.length : 1;
      const j = Math.floor(((ev.clientX - r.left) * (W / r.width) - pad.l) / ((W - pad.l - pad.r) / n));
      const i = Math.floor(((ev.clientY - r.top) * (H / r.height) - pad.t) / ((H - pad.t - pad.b) / n));
      return J && i >= 0 && i < n && j >= 0 && j < n ? [i, j] : null;
    };
    const move = (c) => { if (!c || (sel && c[0] === sel[0] && c[1] === sel[1])) return; sel = c; paint(); tell(); };
    cv.addEventListener('pointermove', (ev) => move(at(ev)));
    cv.addEventListener('click', (ev) => move(at(ev)));
    cv.addEventListener('keydown', (ev) => {
      const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[ev.key];
      if (!d || !J) return;
      ev.preventDefault();
      const n = J.length;
      const c = sel || [0, 0];
      move([Math.max(0, Math.min(n - 1, c[0] + d[0])), Math.max(0, Math.min(n - 1, c[1] + d[1]))]);
    });
    loadFile(env, st).then((f) => {
      J = f && f.J;
      if (!J) throw new Error('yok');
      cv.dataset.ready = '1';
      paint();
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (cv.isConnected && Math.abs(Math.min(520, wrap.clientWidth) - W) > 2) paint(); }).observe(wrap);
      sec.append(h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Dışa aktar:' }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'J matrisi (CSV)', onclick: () => env.saveOutput && env.saveOutput(`${J.map((r) => r.join(',')).join('\n')}\n`, `${env.base}-duschinsky.csv`, 'text') })));
    }).catch(() => { tip.textContent = 'Harita verisi okunamadı.'; cv.hidden = true; });
    return sec;
  }

  M3D.CalcAnharm = {
    JOBS, FIELDS, fieldLevel, inputRows, FINALS, MODELS, MODEL, BANDS, KINDS, MAX_MODES, SETUP_KEYS, STRUCTURE_KEYS, defaults, finalState, modeCount, stepOptions, validate, cost, sanitize,
    extractAnharm, extractVibronic, stateLabel, mixText, bandRows, specKinds, irSeries, mainRange, widen, vibSeries, lineLabel, modeRows, readExperiment, bandsCSV, chiCSV, linesCSV, summaryLine,
    buildSetup, renderAnharm, renderVibronic,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcAnharm;
})(typeof window !== 'undefined' ? window : globalThis);
