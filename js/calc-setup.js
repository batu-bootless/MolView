/*
 * Hesap kurulum modeli: varsayılanlar, molekülden kurulum, doğrulama, maliyet tahmini, iş tanımı ve şablonlar.
 *
 * Arayüzden bağımsızdır (DOM kullanmaz); birim testleri doğrudan bu modülü sınar.
 *
 * Model alanları:
 *   jobType  CalcData.JOB_TYPES anahtarı ('sp' | 'opt' | 'optfreq' | 'freq' | 'scan' | 'ts' | 'neb' | 'irc' | 'md' | …)
 *   method   CalcData.METHODS anahtarı
 *   xc, disp, basis, ref       HF/DFT için
 *   charge, mult
 *   convergence, maxcycles     iyileştirme
 *   scf {conv, maxcycle, levelshift, soscf, smearing}, grid, df, guess   HF/DFT gelişmiş
 *   etemp                      GFN elektron sıcaklığı (K)
 *   forces                     tek noktada kuvvetler
 *   solvent {model, name, eps} örtük çözücü (model 'none' → gaz fazı)
 *   temperature (K), pressure (atm), qrrho, qrrhoEnthalpy, freq0 (cm⁻¹)   termokimya
 *   raman, ramanNm (lazer, null → statik), roa, vcd, freqScale, zpeScale (null → freqScale), symmetryNumber (null → kendiliğinden), hessian
 *   isotopes                   "2:2, H:2" biçiminde izotop seçimi (atom no ya da element : kütle numarası)
 *   constraints, scan*, ts*, neb*, irc*, md*   tepkime yolları ve dinamik (CalcPaths.defaults)
 *   corrFc, rel, basisText, cas*, frags, …     yüksek doğruluk (CalcCorr.defaults)
 *   pbcCell, pbcK, pbcBands, pbcDos, …         periyodik hesap (CalcPeriodic.defaults)
 *   vpStep, vpMin, vbFinal, vbModel, …         anharmonik titreşim ve vibronik spektrum (CalcAnharm.defaults)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const D = () => M3D.CalcData || (typeof require === 'function' ? require('./calc-data.js') : null);
  const ISO = () => M3D.ISOTOPES || (typeof require === 'function' ? require('./data/isotopes.js') : null);
  const P = () => M3D.CalcPaths || (typeof require === 'function' ? require('./calc-paths.js') : null);
  const X = () => M3D.CalcExcited || (typeof require === 'function' ? require('./calc-excited.js') : null);
  const MG = () => M3D.CalcMagnetic || (typeof require === 'function' ? require('./calc-magnetic.js') : null);
  const CF = () => M3D.CalcConformers || (typeof require === 'function' ? require('./calc-conformers.js') : null);
  const CR = () => M3D.CalcCorr || (typeof require === 'function' ? require('./calc-corr.js') : null);
  const LY = () => M3D.CalcLayers || (typeof require === 'function' ? require('./calc-layers.js') : null);
  const AN = () => M3D.CalcAnharm || (typeof require === 'function' ? require('./calc-anharm.js') : null);
  const PB = () => M3D.CalcPeriodic || (typeof require === 'function' ? require('./calc-periodic.js') : null);
  const SOLV = () => M3D.SOLVENTS || (typeof require === 'function' ? require('./data/solvents.js') : null);

  const AB = new Set(['hf', 'dft']);
  const isAb = (m) => AB.has(m);
  /** Temel set kullanan yöntem (HF, DFT ve korelasyonlu yöntemler). */
  const usesBasis = (m) => CR().usesBasis(m);
  const isCorr = (m) => CR().isCorr(m);
  const family = (m) => (D().METHOD[m] ? D().METHOD[m].family : null);

  // Ayarlarda seçili öğrenmeli kuvvet alanı modeli: {selected, exists, name, backend}. Yol arayüze gelmez.
  let mlModel = { selected: false };
  /** Motor durumundan gelen model bilgisini saklar (CalcUI çağırır). */
  function setMlModel(info) {
    mlModel = info && typeof info === 'object' ? { ...info } : { selected: false };
  }
  const mlModelInfo = () => ({ ...mlModel });

  const NBF_WARN = 600;
  const NBF_MAX = 2000;
  const AB_ATOMS_WARN = 150;
  const CLASH = 0.5; // Å — bundan yakın iki atom büyük olasılıkla yanlış yerleştirilmiş
  const NUM_HESS_WARN = 150; // atom — sayısal Hessian bundan büyükte çok uzun sürer
  const RAMAN_NBF_WARN = 300;
  const ROA_COST = 1.5; // yer değiştirme başına, SCF'ye göre (ölçüm: metiloksiran B3LYP/def2-SVP, 55 geometri 110 sn)
  const RAMAN_COST = 1.1;

  /** İş türünün sürücü adımları. */
  const jobSteps = (jobType) => ((D().JOB[jobType] || {}).steps || [jobType]);
  const hasFreq = (jobType) => jobSteps(jobType).includes('freq');
  const hasOpt = (jobType) => jobSteps(jobType).includes('opt');
  /** Termokimya ayarlarını (sıcaklık, ölçek, simetri sayısı) kullanan işler. */
  const hasThermo = (jobType) => hasFreq(jobType) || jobType === 'composite' || jobType === 'vpt2';
  /** Yöntemin çözücü modeli ailesi (CalcData.SOLVENT_MODELS families). */
  const solventFamily = (method) => (isAb(method) ? 'ab' : family(method));

  function defaultModel() {
    return {
      jobType: 'opt', method: 'gfn2',
      xc: 'b3lyp', disp: 'd3bj', basis: 'def2-svp', ref: 'auto',
      charge: 0, mult: 1,
      convergence: 'normal', maxcycles: 200, optHessian: 'auto', optHessianEvery: 5,
      scf: { conv: 'normal', maxcycle: 128, levelshift: 0, soscf: false, smearing: 0 },
      grid: 3, df: null, guess: 'auto',
      etemp: 300, forces: false,
      solvent: { model: 'none', name: 'water', eps: null },
      temperature: 298.15, pressure: 1, qrrho: false, qrrhoEnthalpy: false, freq0: 100,
      raman: false, ramanNm: null, roa: false, vcd: false, freqScale: 1, zpeScale: null, symmetryNumber: null, hessian: 'auto',
      isotopes: '',
      props: ['mayer', 'multipoles', 'orbital_character'], cubes: false, cubeGrid: 'medium', espDipole: false, field: '',
      polarBeta: false, polarGamma: false, polarWaves: '', polarRot: false, polarRotWaves: '', stableExternal: true, stableFollow: true,
      ...P().defaults(),
      ...X().defaults(),
      ...MG().defaults(),
      ...AN().defaults(),
      ...CF().defaults(),
      ...CR().defaults(),
      ...LY().defaults(),
      ...PB().defaults(),
    };
  }

  /** Modelin çözücüsü (eksik alanlar tamamlanır); 'none' ise null. */
  function solventOf(model) {
    if (PB().on(model)) return null;
    if (LY().on(model)) return LY().solventOf(model);
    const sv = model && model.solvent;
    if (!sv || !sv.model || sv.model === 'none') return null;
    const out = { model: String(sv.model) };
    if (sv.name) out.name = String(sv.name);
    if (sv.eps != null && sv.eps !== '' && D().SOLVENT_MODEL[out.model] && D().SOLVENT_MODEL[out.model].customEps) out.eps = Number(sv.eps);
    return out;
  }

  /** Çözücünün okunur adı: "SMD · Su" / "IEF-PCM · ε = 20" */
  function solventLabel(sv) {
    if (!sv || !sv.model || sv.model === 'none') return 'Gaz fazı';
    const m = D().SOLVENT_MODEL[sv.model];
    const db = SOLV();
    const row = sv.name && db && db.byKey[sv.name];
    const name = sv.eps != null && sv.eps !== '' && !(row && Number(sv.eps) === row.eps) ? `ε = ${String(sv.eps).replace('.', ',')}` : row ? row.tr : (sv.name || '');
    return `${m ? m.label : sv.model}${name ? ` · ${name}` : ''}`;
  }

  /**
   * İzotop metni → {map:{atomIndex(0'dan): kütle numarası}, errors:[]}.
   * Girdiler virgül, noktalı virgül ya da boşlukla ayrılır: "3:2" (3. atom döteryum), "H:2" (bütün H atomları),
   * "1:18" (1. atom ¹⁸O). Atom numaraları 1'den başlar.
   */
  function parseIsotopes(text, symbols) {
    const map = {};
    const errors = [];
    const t = String(text || '').trim();
    if (!t) return { map, errors };
    const I = ISO();
    for (const part of t.split(/[,;\s]+/).filter(Boolean)) {
      const m = /^([A-Za-z]{1,2}|\d{1,5})\s*[:=]\s*(\d{1,3})$/.exec(part);
      if (!m) { errors.push(`"${part}" anlaşılamadı (ör. 3:2 ya da H:2)`); continue; }
      const A = Number(m[2]);
      let idx;
      if (/^\d/.test(m[1])) {
        const i = Number(m[1]) - 1;
        if (i < 0 || i >= symbols.length) { errors.push(`${m[1]}. atom yok`); continue; }
        idx = [i];
      } else {
        const el = normSymbol(m[1]);
        idx = symbols.map((s, i) => (s === el ? i : -1)).filter((i) => i >= 0);
        if (!idx.length) { errors.push(`Molekülde ${el} yok`); continue; }
      }
      for (const i of idx) {
        if (!I || I.massOf(symbols[i], A) == null) { errors.push(`${A}${symbols[i]} izotopu tabloda yok`); break; }
        map[i] = A;
      }
    }
    return { map, errors };
  }
  /** {atomIndex: A} → "3:2, 4:2" */
  function isotopesText(map) {
    return Object.entries(map || {}).map(([i, A]) => `${Number(i) + 1}:${A}`).join(', ');
  }

  /** Görüntüleyici atomlarından hesap molekülü: [[el, x, y, z]] (Å). */
  function fromAtoms(atoms, o = {}) {
    const out = [];
    for (const a of atoms || []) {
      const el = normSymbol(a.elem || a.el || a[0]);
      const x = Number(a.x != null ? a.x : a[1]);
      const y = Number(a.y != null ? a.y : a[2]);
      const z = Number(a.z != null ? a.z : a[3]);
      if (!el || ![x, y, z].every(Number.isFinite)) continue;
      out.push([el, +x.toFixed(6), +y.toFixed(6), +z.toFixed(6)]);
    }
    const charge = Number.isInteger(Number(o.charge)) ? Number(o.charge) : 0;
    const mol = { atoms: out, charge, title: String(o.title || '').slice(0, 200) };
    const n = electrons(mol.atoms.map((a) => a[0]), charge);
    mol.mult = n != null && n % 2 === 1 ? 2 : 1;
    return mol;
  }

  /** 'CL' / 'cl' / 'Cl' → 'Cl'; bilinmeyen → ilk harfi büyük haliyle döner (doğrulama yakalar). */
  function normSymbol(s) {
    const t = String(s || '').trim();
    if (!t) return '';
    return t[0].toUpperCase() + t.slice(1).toLowerCase();
  }

  /** Toplam elektron sayısı (yük düşülmüş); bilinmeyen element varsa null. ECP çekirdek elektronları çift olduğundan pariteyi değiştirmez. */
  function electrons(symbols, charge = 0) {
    const Z = D().Z;
    let n = 0;
    for (const s of symbols) {
      if (!Z[s]) return null;
      n += Z[s];
    }
    return n - (Number(charge) || 0);
  }

  function formula(symbols) {
    const c = {};
    for (const s of symbols) c[s] = (c[s] || 0) + 1;
    const keys = Object.keys(c);
    const order = c.C ? ['C', 'H', ...keys.filter((k) => k !== 'C' && k !== 'H').sort()] : keys.sort();
    return order.filter((k) => c[k]).map((k) => k + (c[k] > 1 ? c[k] : '')).join('');
  }

  /** Okunur yöntem satırı (sürücüdeki level.label ile aynı). */
  function methodLabel(m) {
    const d = D();
    if (!m) return '';
    if (PB().on(m)) return PB().label(m);
    if (LY().on(m)) return LY().label(m, methodLabel);
    let name;
    if (m.method === 'dft') name = (d.FUNCTIONAL[m.xc] || { label: String(m.xc || '').toUpperCase() }).label;
    else if (m.method === 'hf') name = 'HF';
    else name = (d.METHOD[m.method] || { label: String(m.method || '').toUpperCase() }).label;
    if (usesBasis(m.method)) {
      if ((isAb(m.method) || CR().isDouble(m.method)) && m.disp && m.disp !== 'none') name += '-' + (d.DISP_LABEL[m.disp] || m.disp);
      if (m.ref === 'u' || m.ref === 'ro') name = m.ref.toUpperCase() + name;
      name += '/' + basisLabel(m.basis);
      if (String(m.basisText || '').trim()) name += ' (+özel)';
      if (m.rel === 'x2c') name += ' · X2C';
    }
    return name;
  }

  function basisLabel(b) {
    const row = D().BASIS[String(b || '').toLowerCase()];
    return row ? row.label : String(b || '');
  }

  /** Uygulanan dispersiyon: fonksiyonel izin vermiyorsa ilk izinli olana düşer. */
  function allowedDisp(m) {
    if (m.method === 'hf') return ['none', 'd3zero', 'd3bj', 'd4'];
    if (CR().isDouble(m.method)) return D().METHOD[m.method].disp.slice();
    if (m.method !== 'dft') return ['none'];
    const f = D().FUNCTIONAL[m.xc];
    return f ? f.disp.slice() : ['none', 'd3zero', 'd3bj', 'd4'];
  }

  /**
   * Doğrulama. Hatalar Başlat'ı kapatır, uyarılar yalnızca bilgi verir.
   * @returns {{errors:{code,msg,fix?}[], warnings:{code,msg}[], nel:number|null, nbf:number|null, natoms:number, shell:'closed'|'open'}}
   */
  function validate(model, mol) {
    if (PB().on(model)) return PB().validate(model, mol);
    if (LY().on(model) && mol && mol.atoms && mol.atoms.length && D().METHOD[model.method] && D().JOB[model.jobType]) return LY().validate(model, mol, validate);
    const d = D();
    const errors = [];
    const warnings = [];
    const atoms = (mol && mol.atoms) || [];
    const syms = atoms.map((a) => a[0]);
    const natoms = atoms.length;
    const res = { errors, warnings, nel: null, nbf: null, natoms, shell: 'closed' };
    if (!natoms) {
      errors.push({ code: 'E_INPUT', msg: 'Hesaplanacak molekül yok. Önce sahneye bir molekül yükleyin.' });
      return res;
    }
    const unknown = [...new Set(syms.filter((s) => !d.Z[s]))];
    if (unknown.length) {
      errors.push({ code: 'E_INPUT', msg: `Tanınmayan element: ${unknown.join(', ')}` });
      return res;
    }
    const meth = d.METHOD[model.method];
    if (!meth) {
      errors.push({ code: 'E_UNSUP', msg: 'Yöntem seçilmedi' });
      return res;
    }
    if (!d.JOB[model.jobType]) errors.push({ code: 'E_UNSUP', msg: 'İş türü seçilmedi' });

    // Yük ve çokluk
    const charge = Number(model.charge);
    const mult = Number(model.mult);
    if (!Number.isInteger(charge) || Math.abs(charge) > 50) errors.push({ code: 'E_INPUT', msg: 'Yük bir tam sayı olmalıdır' });
    if (!Number.isInteger(mult) || mult < 1 || mult > 20) errors.push({ code: 'E_INPUT', msg: 'Çokluk 1 ile 20 arasında bir tam sayı olmalıdır' });
    const nel = electrons(syms, Number.isInteger(charge) ? charge : 0);
    res.nel = nel;
    if (nel != null && Number.isInteger(mult) && mult >= 1) {
      const unpaired = mult - 1;
      if (nel <= 0) errors.push({ code: 'E_MULT', msg: 'Bu yükle molekülde elektron kalmıyor' });
      else if (unpaired > nel) errors.push({ code: 'E_MULT', msg: `${nel} elektronla çokluk en çok ${nel + 1} olabilir` });
      else if ((nel - unpaired) % 2 !== 0) {
        const fix = nel % 2 ? 'çift bir sayı (2, 4…)' : 'tek bir sayı (1, 3…)';
        errors.push({ code: 'E_MULT', msg: `Elektron sayısı ${nel} (${nel % 2 ? 'tek' : 'çift'}); çokluk ${fix} olmalıdır`, fix: { mult: nel % 2 ? 2 : 1 } });
      }
      if (unpaired > 0) res.shell = 'open';
    }

    // Element kapsamı
    const info = usesBasis(model.method) && model.basis ? CR().basisInfo(model, syms) : null;
    if (usesBasis(model.method)) {
      if (!model.basis) errors.push({ code: 'E_INPUT', msg: 'Temel set seçilmedi' });
      else if (info.missing.length) errors.push({ code: 'E_BASIS', msg: `${basisLabel(model.basis)} şu elementleri içermiyor: ${info.missing.join(', ')}`, fix: { basis: 'def2-svp' } });
    } else {
      const miss = d.methodMissing(model.method, syms);
      if (miss.length) {
        const lan = miss.some((s) => d.LANTH.has(s));
        errors.push({
          code: 'E_UNSUP',
          msg: `${meth.label} şu elementler için parametre içermiyor: ${miss.join(', ')}`
            + (lan ? ' (lantanitlerde yalnızca GFN ailesi ya da def2 temel setli DFT kullanılabilir)' : ''),
          fix: { method: lan ? 'gfn2' : 'pm7' },
        });
      }
    }

    // Öğrenmeli kuvvet alanı: model ayarlarda seçilmiş olmalı (yol arayüze gelmez, yalnız seçili mi bilgisi)
    if (model.method === 'mlpot') {
      const own = (model.mlModel || {});
      if (!mlModel.selected && !own.path && own.backend !== 'stub') {
        errors.push({ code: 'E_UNSUP', msg: 'Öğrenmeli kuvvet alanı için model seçilmedi: Ayarlar › Hesap motorları bölümünden modeli gösterin', fix: { method: 'gfn2' } });
      } else if (mlModel.selected && mlModel.exists === false && !own.path) {
        errors.push({ code: 'E_UNSUP', msg: 'Seçili model klasörü bulunamıyor (taşınmış ya da silinmiş olabilir): Ayarlar › Hesap motorları bölümünden yeniden gösterin', fix: { method: 'gfn2' } });
      }
    }
    // Boyut sınırları
    if (meth.maxAtoms && natoms > meth.maxAtoms) {
      errors.push({ code: 'E_UNSUP', msg: `${meth.label} en çok ${meth.maxAtoms.toLocaleString('tr-TR')} atomlu yapılar için; bu yapıda ${natoms.toLocaleString('tr-TR')} atom var`, fix: { method: 'gfnff' } });
    }
    if (info) {
      const nbf = info.nbf;
      res.nbf = nbf;
      if (nbf != null && nbf > NBF_MAX) {
        errors.push({ code: 'E_UNSUP', msg: `Temel fonksiyon sayısı ${nbf} — bu bilgisayarda en çok ${NBF_MAX}. Daha küçük bir temel set ya da yarı-ampirik yöntem seçin.`, fix: { method: 'gfn2' } });
      } else if (nbf != null && nbf > NBF_WARN) {
        warnings.push({ code: 'W_SIZE', msg: `${nbf} temel fonksiyon: hesap uzun sürebilir ve çok bellek kullanabilir` });
      }
      if (natoms > AB_ATOMS_WARN) warnings.push({ code: 'W_SIZE', msg: `${natoms} atomlu yapılarda önce GFN2 ile ön iyileştirme önerilir` });
      if (info.ecp && model.rel !== 'x2c') {
        warnings.push({ code: 'W_ECP', msg: 'Ağır elementlerde iç kabuk elektronları yerine etkin çekirdek potansiyeli kullanılır' });
      }
    }

    // Fonksiyonel ve dispersiyon
    if (model.method === 'dft') {
      const xc = String(model.xc || '').trim().toLowerCase();
      if (!xc) errors.push({ code: 'E_INPUT', msg: 'DFT fonksiyoneli seçilmedi' });
      else if (!/^[a-z0-9_,+\-*. ]{1,80}$/.test(xc)) errors.push({ code: 'E_INPUT', msg: 'Fonksiyonel adı geçersiz karakter içeriyor' });
      else if (!d.FUNCTIONAL[xc]) warnings.push({ code: 'W_XC', msg: `"${xc}" listede yok; motor bu adı tanımazsa hesap başlarken hata verir` });
      const ok = allowedDisp({ method: 'dft', xc });
      const f = d.FUNCTIONAL[xc];
      if (f && f.builtin && model.disp && model.disp !== 'none') {
        errors.push({ code: 'E_INPUT', msg: `${f.label}: ${d.BUILTIN_NOTE[f.builtin]}; ayrıca dispersiyon eklenemez`, fix: { disp: 'none' } });
      } else if (model.disp && !ok.includes(model.disp)) {
        errors.push({ code: 'E_INPUT', msg: `${f ? f.label : xc} için ${d.DISP_LABEL[model.disp] || model.disp} parametresi yok`, fix: { disp: ok.includes('d3bj') ? 'd3bj' : ok[0] } });
      }
    }
    if (CR().isDouble(model.method) && model.disp && !meth.disp.includes(model.disp)) {
      errors.push({ code: 'E_INPUT', msg: model.disp === 'none' ? `${meth.label} katsayıları ${d.DISP_LABEL[meth.defDisp]} dispersiyonuyla birlikte uydurulmuştur; dispersiyonsuz kullanılmaz` : `${meth.label} için ${d.DISP_LABEL[model.disp] || model.disp} parametresi yok`, fix: { disp: meth.defDisp } });
    }
    if (usesBasis(model.method)) {
      if (model.ref === 'r' && res.shell === 'open') {
        errors.push({ code: 'E_MULT', msg: 'Açık kabukta kısıtlı (R) referans kullanılamaz; kısıtsız (U) ya da kısıtlı açık kabuk (RO) seçin', fix: { ref: 'u' } });
      }
    }
    if (model.method === 'gfnff' && res.shell === 'open') {
      warnings.push({ code: 'W_SPIN', msg: 'GFN-FF eşleşmemiş elektronları hesaba katmaz; açık kabuklu yapılarda GFN2 önerilir' });
    }
    if (hasOpt(model.jobType)) {
      const mc = Number(model.maxcycles);
      if (!Number.isInteger(mc) || mc < 1 || mc > 2000) errors.push({ code: 'E_INPUT', msg: 'En çok döngü 1 ile 2000 arasında olmalıdır' });
      if (natoms === 1) {
        errors.push(model.jobType === 'optfreq'
          ? { code: 'E_INPUT', msg: 'Tek atomun geometrisi iyileştirilemez; termokimya için Frekans seçin', fix: { jobType: 'freq' } }
          : { code: 'E_INPUT', msg: 'Tek atomun geometrisi iyileştirilemez; tek nokta enerji seçin', fix: { jobType: 'sp' } });
      }
    }
    if (usesPrevGuess(model)) {
      const f = model.guessFrom;
      if (!f || !f.id) errors.push({ code: 'E_INPUT', msg: 'İlk tahmin için bitmiş bir hesap seçin', fix: { guess: 'auto' } });
      else if (f.formula && natoms && f.formula !== formula(syms)) errors.push({ code: 'E_INPUT', msg: 'İlk tahmin başka bir molekülden; atomları aynı olan bir hesap seçin', fix: { guess: 'auto' } });
    }
    if (usesPrevHessian(model)) {
      const f = model.hessFrom;
      if (!f || !f.id) errors.push({ code: 'E_INPUT', msg: 'Başlangıç Hessian\'ı için bitmiş bir frekans hesabı seçin' });
      else if (f.formula && natoms && f.formula !== formula(syms)) errors.push({ code: 'E_INPUT', msg: 'Başlangıç Hessian\'ı başka bir molekülden; atomları aynı olan bir hesap seçin' });
    }
    if (hasThermo(model.jobType)) validateFreq(model, { errors, warnings, natoms, syms, nbf: res.nbf });
    if (model.jobType === 'vibronic') for (const e of parseIsotopes(model.isotopes, syms).errors) errors.push({ code: 'E_INPUT', msg: `İzotop seçimi: ${e}` });
    validateElec(model, { errors, warnings, natoms, nbf: res.nbf, shell: res.shell });
    validateSolvent(model, { errors, warnings });

    for (const ext of [P(), X(), MG(), CF(), AN()]) {
      const pv = ext.validate(model, mol);
      errors.push(...pv.errors);
      warnings.push(...pv.warnings);
    }
    const cv = CR().validate(model, mol, res.nbf);
    errors.push(...cv.errors);
    warnings.push(...cv.warnings);
    LY().validatePoints(model, mol, (code, msg, fix) => errors.push({ code, msg, ...(fix ? { fix } : {}) }), (code, msg) => warnings.push({ code, msg }));

    // Çakışan atomlar (büyük yapılarda ızgara ile)
    const clash = findClash(atoms);
    if (clash) warnings.push({ code: 'W_CLASH', msg: `${clash[0] + 1}. ve ${clash[1] + 1}. atomlar ${clash[2].toFixed(2)} Å ile çok yakın; yapıyı denetleyin` });
    return res;
  }

  const inRange = (v, a, b) => Number.isFinite(Number(v)) && v !== '' && v !== null && Number(v) >= a && Number(v) <= b;

  function validateFreq(model, { errors, warnings, natoms, syms, nbf }) {
    if (!inRange(model.temperature, 1, 10000)) errors.push({ code: 'E_INPUT', msg: 'Sıcaklık 1–10 000 K aralığında olmalıdır' });
    if (!inRange(model.pressure, 1e-6, 1e6)) errors.push({ code: 'E_INPUT', msg: 'Basınç 0,000001–1 000 000 atm aralığında olmalıdır' });
    if (!inRange(model.freqScale, 0.5, 1.5)) errors.push({ code: 'E_INPUT', msg: 'Frekans ölçek çarpanı 0,5–1,5 aralığında olmalıdır' });
    if (model.zpeScale != null && model.zpeScale !== '' && !inRange(model.zpeScale, 0.5, 1.5)) errors.push({ code: 'E_INPUT', msg: 'ZPE ölçek çarpanı 0,5–1,5 aralığında olmalıdır' });
    if (model.qrrho && !inRange(model.freq0, 1, 1000)) errors.push({ code: 'E_INPUT', msg: 'Yarı-RRHO eşik frekansı 1–1000 cm⁻¹ aralığında olmalıdır' });
    const sn = model.symmetryNumber;
    if (sn != null && sn !== '' && !(Number.isInteger(Number(sn)) && Number(sn) >= 1 && Number(sn) <= 120)) errors.push({ code: 'E_INPUT', msg: 'Simetri sayısı 1–120 arasında bir tam sayı olmalıdır' });
    if (!D().HESSIANS.some((x) => x.key === (model.hessian || 'auto'))) errors.push({ code: 'E_INPUT', msg: 'Hessian yöntemi geçersiz' });
    if (model.hessian === 'analytic' && !isAb(model.method)) errors.push({ code: 'E_UNSUP', msg: 'Analitik Hessian yalnız HF ve DFT ile hesaplanır', fix: { hessian: 'auto' } });
    else if (model.hessian === 'analytic' && hessianNote(model)) errors.push({ code: 'E_UNSUP', msg: hessianNote(model), fix: { hessian: 'auto' } });
    const raman = model.raman;
    if (raman && !isAb(model.method)) errors.push({ code: 'E_UNSUP', msg: 'Raman aktiviteleri yalnız HF ve DFT ile hesaplanır', fix: { raman: false } });
    if (raman && isAb(model.method) && nbf != null && nbf > RAMAN_NBF_WARN) warnings.push({ code: 'W_RAMAN', msg: `Raman için kutuplanabilirlik türevleri ${nbf} temel fonksiyonla uzun sürebilir` });
    if ((model.roa || (model.raman && laserNm(model))) && hasFreq(model.jobType)) errors.push(...laserErrors(model));
    if (model.vcd && (hasFreq(model.jobType) || model.jobType === 'vpt2') && !LY().on(model)) {
      if (!isAb(model.method)) errors.push({ code: 'E_UNSUP', msg: 'VCD yalnız HF ve DFT ile hesaplanır', fix: { vcd: false } });
      else if (numericHessian(model)) errors.push({ code: 'E_UNSUP', msg: 'VCD analitik ikinci türev gerektirir; bu kurulumda Hessian sayısal hesaplanır', fix: model.hessian === 'numeric' && !numericHessian({ ...model, hessian: 'auto' }) ? { hessian: 'auto' } : { vcd: false } });
    }
    const iso = parseIsotopes(model.isotopes, syms);
    for (const e of iso.errors) errors.push({ code: 'E_INPUT', msg: `İzotop seçimi: ${e}` });
    const numeric = model.hessian === 'numeric' || !isAb(model.method) || model.ref === 'ro' || (model.scf && Number(model.scf.smearing) > 0) || /-v$/.test(String(model.xc || '')) && model.method === 'dft';
    if (numeric && natoms > NUM_HESS_WARN) warnings.push({ code: 'W_SIZE', msg: `Sayısal Hessian ${natoms} atomda ${6 * natoms} gradyan hesabı gerektirir; uzun sürebilir` });
    if (model.jobType === 'freq') warnings.push({ code: 'W_FREQ_GEOM', msg: 'Frekanslar ancak aynı yöntemle iyileştirilmiş geometride anlamlıdır; emin değilseniz İyileştirme + frekans seçin' });
    if (model.jobType === 'optfreq' && (model.convergence === 'loose')) warnings.push({ code: 'W_CONV', msg: 'Frekans öncesi gevşek ölçüt düşük frekansları bozabilir; Sıkı önerilir' });
  }

  function validateElec(model, { errors, warnings, natoms, nbf, shell }) {
    const d = D();
    const job = d.JOB[model.jobType];
    const ab = isAb(model.method);
    if (job && job.abOnly && !ab) errors.push({ code: 'E_UNSUP', msg: `${job.label} yalnız HF ve DFT ile yapılır`, fix: { method: 'dft' } });
    if (model.jobType === 'polar') {
      if (ab && model.ref === 'ro') errors.push({ code: 'E_UNSUP', msg: 'Kutuplanabilirlik RO referansta hesaplanamıyor', fix: { ref: 'u' } });
      const w = parseWavelengths(model.polarWaves);
      for (const e of w.errors) errors.push({ code: 'E_INPUT', msg: `Dalga boyları: ${e}` });
      if (model.polarRot) {
        for (const e of parseWavelengths(model.polarRotWaves).errors) errors.push({ code: 'E_INPUT', msg: `Optik dönme dalga boyları: ${e}` });
        if (model.method === 'dft' && MG().META.has(model.xc)) errors.push({ code: 'E_UNSUP', msg: 'Optik dönme meta-GGA fonksiyonelleriyle hesaplanamaz; B3LYP ya da CAM-B3LYP seçin', fix: { xc: 'b3lyp', disp: 'none' } });
        if (!/(aug-|\+|svpd|tzvpd|qzvpd)/.test(String(model.basis))) warnings.push({ code: 'W_OR_BASIS', msg: 'Optik dönme yayınık fonksiyonlara çok duyarlıdır; aug-cc-pVDZ ya da def2-SVPD gibi bir temel set önerilir' });
        if (hasSolvent(model)) warnings.push({ code: 'W_OR_SOLV', msg: 'Çözücünün optik dönmeye etkisi yalnız yoğunluk ve orbitaller üzerinden gelir; yerel alan düzeltmesi uygulanmaz' });
      }
      if ((model.polarGamma || (model.polarBeta && model.method !== 'hf')) && nbf != null && nbf > RAMAN_NBF_WARN) warnings.push({ code: 'W_SIZE', msg: `Hiperkutuplanabilirlik sonlu alanla altı ek yanıt hesabı gerektirir; ${nbf} temel fonksiyonla uzun sürebilir` });
      if (String(model.field || '').trim()) warnings.push({ code: 'W_FIELD', msg: 'Kutuplanabilirlik hesabında dış alan kullanılmaz' });
    }
    if (model.jobType === 'stable' && shell === 'open' && model.ref === 'ro') warnings.push({ code: 'W_STAB', msg: 'RO referansta yalnız iç kararlılık sınanır' });
    if (!ab) return;
    const f = parseField(model.field);
    if (f.error) errors.push({ code: 'E_INPUT', msg: f.error });
    else if (f.vec && hasFreq(model.jobType)) warnings.push({ code: 'W_FIELD', msg: 'Dış alanlı frekanslar alanda yönlenmiş molekül içindir; öteleme ve dönme ayrımı bozulabilir' });
    const props = Array.isArray(model.props) ? model.props : [];
    if (props.some((k) => !D().PROPERTY[k])) errors.push({ code: 'E_INPUT', msg: 'Bilinmeyen özellik seçimi', fix: { props: D().DEFAULT_PROPERTIES.slice() } });
    if (props.includes('cdft') && natoms > 1) warnings.push({ code: 'W_CDFT', msg: 'Kavramsal DFT, N+1 ve N−1 elektronlu iki ek SCF hesabı yapar' });
    if (props.includes('qtaim') && natoms > 120) warnings.push({ code: 'W_QTAIM', msg: 'Yoğunluk topolojisi en çok 120 atomlu yapılarda hesaplanır' });
    if ((props.includes('mk') || props.includes('chelpg') || props.includes('resp')) && natoms > 200) warnings.push({ code: 'W_SIZE', msg: 'ESP uydurma büyük yapılarda çok sayıda ızgara noktası gerektirir' });
    if (model.cubes && natoms > 150) warnings.push({ code: 'W_SIZE', msg: 'Büyük yapılarda hacim verisi dosyaları yüzlerce MB olabilir; kaba ızgara önerilir' });
  }

  function validateSolvent(model, { errors, warnings }) {
    const sv = model.solvent;
    if (!sv || !sv.model || sv.model === 'none') return;
    const d = D();
    const m = d.SOLVENT_MODEL[sv.model];
    if (!m) { errors.push({ code: 'E_INPUT', msg: 'Çözücü modeli geçersiz', fix: { solvent: { model: 'none' } } }); return; }
    const fam = solventFamily(model.method);
    if (!m.families.includes(fam)) {
      const alt = d.SOLVENT_MODELS.find((x) => x.key !== 'none' && x.families.includes(fam));
      errors.push({ code: 'E_UNSUP', msg: `${m.label} çözücü modeli ${(d.METHOD[model.method] || {}).label || model.method} ile kullanılamaz${alt ? `; bu yöntem için ${alt.label}` : ''}`, fix: { solvent: alt ? { model: alt.key, name: sv.name || 'water' } : { model: 'none' } } });
      return;
    }
    const db = SOLV();
    const row = sv.name && db ? db.byKey[sv.name] : null;
    const customEps = sv.eps != null && sv.eps !== '';
    if (customEps && !m.customEps) errors.push({ code: 'E_INPUT', msg: `${m.label} modelinde dielektrik sabiti elle girilemez; listeden çözücü seçin` });
    if (customEps && m.customEps && !(Number(sv.eps) >= 1 && Number(sv.eps) <= 1000)) errors.push({ code: 'E_INPUT', msg: 'Dielektrik sabiti 1–1000 aralığında olmalıdır' });
    if (!customEps) {
      if (!row) errors.push({ code: 'E_INPUT', msg: 'Çözücü seçilmedi', fix: { solvent: { ...sv, name: 'water' } } });
      else if (m.list === 'alpb' && !row.alpb) errors.push({ code: 'E_UNSUP', msg: `${row.tr} ALPB modelinde parametreli değil`, fix: row.gbsa ? { solvent: { model: 'gbsa', name: row.key } } : { solvent: { model: 'alpb', name: 'water' } } });
      else if (m.list === 'gbsa' && !row.gbsa) errors.push({ code: 'E_UNSUP', msg: `${row.tr} GBSA modelinde parametreli değil`, fix: row.alpb ? { solvent: { model: 'alpb', name: row.key } } : { solvent: { model: 'gbsa', name: 'water' } } });
    }
    if (sv.model === 'cosmo' && !customEps && row) warnings.push({ code: 'W_SOLV', msg: 'Yarı-ampirik COSMO yalnız dielektrik sabitini kullanır; çözücüye özgü etkileşimler yoktur' });
    if (['pcm', 'cpcm', 'ddcosmo'].includes(sv.model)) warnings.push({ code: 'W_SOLV', msg: `${m.label} yalnız elektrostatik katkıyı verir; çözme serbest enerjisi için SMD önerilir` });
  }

  function findClash(atoms) {
    if (atoms.length < 2 || atoms.length > 20000) return null;
    const cell = 1.0;
    const grid = new Map();
    const key = (i, j, k) => `${i},${j},${k}`;
    for (let n = 0; n < atoms.length; n++) {
      const a = atoms[n];
      const i = Math.floor(a[1] / cell);
      const j = Math.floor(a[2] / cell);
      const k = Math.floor(a[3] / cell);
      for (let di = -1; di <= 1; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          for (let dk = -1; dk <= 1; dk++) {
            const list = grid.get(key(i + di, j + dj, k + dk));
            if (!list) continue;
            for (const m of list) {
              const b = atoms[m];
              const r = Math.hypot(a[1] - b[1], a[2] - b[2], a[3] - b[3]);
              if (r < CLASH) return [m, n, r];
            }
          }
        }
      }
      const kk = key(i, j, k);
      if (!grid.has(kk)) grid.set(kk, []);
      grid.get(kk).push(n);
    }
    return null;
  }

  /* ---------- Maliyet tahmini ----------
   * Ölçümler (2026-12-24, 4 iş parçacığı; süreç açılışı ~0,8 sn dahil), B3LYP-D3(BJ)/def2-SVP:
   *   benzen (12 atom, 114 temel fonksiyon): SP 3,3 sn, iyileştirme 13,9 sn, frekans 20,7 sn
   *   aspirin (21 atom, 222): SP 12 sn, iyileştirme 82 sn, frekans ≈ 107 sn; GFN2 iyileştirme 1,9 sn · HF SP 4,7 sn
   *   105 atom (1110): SP 386 sn
   * Model: SP = sabit + t0·(boyut/n0)^p; iyileştirme döngüsü = döngü sabiti + 0,95·ölçeklenen kısım
   * (DFT'de ızgara üzerinde gradyanın sabit maliyeti büyüktür).
   */
  const STARTUP_S = 0.8;
  const CAL = {
    ff: { fixed: 0.05, t0: 0.02, n0: 12, p: 1.3, cyc: 0.01 },
    // Öğrenmeli model: ilk çağrıda model yüklenir (sabit pay), sonrası atom sayısıyla neredeyse doğrusaldır
    ml: { fixed: 2.0, t0: 0.05, n0: 12, p: 1.1, cyc: 0.01 },
    tb: { fixed: 0.05, t0: 0.006, n0: 12, p: 1.9, cyc: 0.01 },
    nddo: { fixed: 0.05, t0: 0.02, n0: 12, p: 1.6, cyc: 0.4 },
    hf: { fixed: 0.1, t0: 0.8, n0: 114, p: 2.2, cyc: 0.03 },
    dft: { fixed: 0.2, t0: 2.4, n0: 114, p: 2.1, cyc: 0.1 },
    corr: { fixed: 0.1, t0: 1.2, n0: 114, p: 3.2, cyc: 0.03 }, // HF kısmı; korelasyon CalcCorr.corrSeconds
  };

  /** Yoğunluk uydurma: null → kendiliğinden (HF, DFT ve çift melezlerde açık; korelasyonlu yöntemlerin HF başvurusunda kapalı). */
  function useDf(model) {
    return model.df == null ? model.method === 'dft' || model.method === 'hf' || CR().isDouble(model.method) : !!model.df;
  }

  function calKey(method) {
    if (method === 'hf') return 'hf';
    if (method === 'dft' || CR().isDouble(method)) return 'dft';
    return family(method) || 'tb';
  }

  /** Tipik iyileştirme döngüsü sayısı (iyi bir başlangıç geometrisinden; döngü sınırıyla kırpılır). */
  function optCycles(natoms, maxcycles) {
    const c = Math.round(4 + Math.sqrt(Math.max(1, natoms)));
    return Math.max(1, Math.min(Number(maxcycles) || 200, c));
  }

  /**
   * @param {object} model
   * @param {{atoms:any[]}} mol
   * @param {{threads?:number, memMB?:number, scale?:object}} [res]  scale: {aile: çarpan} (geçmiş sürelerden)
   * @returns {{seconds:number, low:number, high:number, memMB:number, nbf:number|null, cycles:number|null, outOfCore:boolean}|null}
   */
  function estimate(model, mol, res = {}) {
    const d = D();
    const atoms = (mol && mol.atoms) || [];
    if (!atoms.length || !d.METHOD[model.method]) return null;
    if (PB().on(model)) return PB().estimate(model, mol, res);
    if (LY().on(model)) return LY().estimate(model, mol, res, estimate);
    const syms = atoms.map((a) => a[0]);
    const threads = Math.max(1, Number(res.threads) || 4);
    const k = calKey(model.method);
    const c = CAL[k];
    let size;
    let nbf = null;
    if (usesBasis(model.method)) {
      nbf = CR().basisInfo(model, syms).nbf;
      if (nbf == null) return null;
      size = nbf;
    } else {
      size = atoms.length;
    }
    let scaled = c.t0 * Math.pow(size / c.n0, c.p);
    // Paralel ölçeklenme: ab initio iyi, yarı-ampirik zayıf
    scaled *= Math.pow(4 / threads, usesBasis(model.method) ? 0.8 : 0.4);
    if (model.method === 'dft' && d.FUNCTIONAL[model.xc]) {
      const rung = d.FUNCTIONAL[model.xc].rung;
      if (rung === 'meta-GGA') scaled *= 1.3;
      if (rung === 'Aralık ayrımlı hibrit') scaled *= 1.2;
      if (rung === 'GGA' || rung === 'LDA') scaled *= 0.6; // yoğunluk uydurmalı Coulomb, tam değiş-tokuş yok
      if (/-v$/.test(model.xc)) scaled *= 1.3; // VV10
    }
    if (model.method === 'dft' && !useDf(model)) scaled *= 1.6;
    if (model.method === 'hf' && !useDf(model)) scaled *= 2.7;
    const open = Number(model.mult) > 1 || model.ref === 'u';
    if (usesBasis(model.method) && model.ref !== 'r' && open) scaled *= 1.5;
    const hfScaled = scaled;
    let grad = scaled; // enerji + gradyan (bir geometri)
    if (isCorr(model.method)) {
      const e = CR().corrSeconds(model.method, nbf, { threads, open, pairs: CR().activePairs(model, mol), fitted: CR().fittedCC(model) });
      grad = hfScaled + e * CR().COST[CR().isDouble(model.method) ? 'dh' : model.method].grad;
      scaled = hfScaled + e;
    }
    let total = c.fixed + (model.forces && model.jobType === 'sp' ? (isCorr(model.method) ? grad : scaled * 1.35) : scaled);
    let cycles = null;
    if (hasOpt(model.jobType)) {
      cycles = optCycles(atoms.length, model.maxcycles);
      if (model.jobType === 'optfreq' && (model.convergence === 'tight' || model.convergence === 'verytight')) cycles = Math.min(Number(model.maxcycles) || 200, cycles + 3);
      // İlk döngü tam SCF + gradyan; sonrakiler önceki yoğunluktan başlar
      total = isCorr(model.method) ? c.fixed + cycles * (c.cyc + grad) : c.fixed + scaled * 1.35 + (cycles - 1) * (c.cyc + 0.95 * scaled);
    }
    if (hasFreq(model.jobType)) total += freqCost(model, atoms.length, c, grad);
    total += P().cost(model, atoms.length, { grad: c.cyc + 1.0 * grad, hess: freqCost({ ...model, raman: false }, atoms.length, c, grad), sp: c.cyc + scaled });
    total += X().cost(model, atoms.length, { grad: c.cyc + 1.0 * scaled, sp: c.cyc + scaled });
    total += MG().cost(model, atoms.length, { sp: c.cyc + scaled }, { atoms });
    if (AN().JOBS.includes(model.jobType)) {
      const hessAt = (over) => estimate({ ...model, solvent: { model: 'none' }, ...over, jobType: 'freq', raman: false }, mol, { threads }).seconds - STARTUP_S;
      total += AN().cost(model, atoms.length, { sp: c.cyc + scaled, grad: c.cyc + 1.0 * grad, hess: freqCost({ ...model, raman: false }, atoms.length, c, grad), hessAt }, threads);
    }
    total += CF().cost(model, atoms.length, { grad: c.cyc + 1.0 * scaled, sp: c.cyc + scaled, hess: model.jobType === 'conformers' ? freqCost({ ...model, raman: false }, atoms.length, c, scaled) : 0 }, { atoms }, threads);
    if (CR().JOBS.includes(model.jobType)) {
      const hess = model.jobType === 'composite' ? freqCost({ ...model, raman: false }, atoms.length, c, grad) : 0;
      const hf = (n) => 0.1 + CAL.corr.t0 * Math.pow(n / CAL.corr.n0, CAL.corr.p) * Math.pow(4 / threads, 0.8);
      total += CR().cost(model, atoms.length, { sp: c.cyc + scaled, grad: c.cyc + grad, hess, hf }, { atoms }, threads, nbf);
    }
    const sv = solventOf(model);
    if (sv) total *= usesBasis(model.method) ? (hasFreq(model.jobType) ? 1.7 : 1.3) : 1.1;
    // Bu bilgisayardaki geçmiş hesaplardan ölçek (açılış süresi hariç bütün hesap kısmına)
    const scale = res.scale && Number.isFinite(res.scale[k]) ? res.scale[k] : 1;
    total *= scale;
    const seconds = STARTUP_S + total;
    // Bellek
    let memMB;
    let outOfCore = false;
    const limit = Number(res.memMB) || 0;
    if (usesBasis(model.method)) {
      memMB = 300 + (nbf * nbf * 8 * 60) / 1e6;
      if (useDf(model)) {
        // Yoğunluk uydurma 3 indisli tensörü; büyük yapılarda yalnız anlamlı çiftler saklanır (ölçüm: 1110 fonksiyonda %15)
        const full = (3 * nbf * nbf * nbf * 8) / 1e6;
        memMB += full > 1500 ? Math.max(1500, full * Math.min(1, 170 / nbf)) : full;
      }
      memMB += CR().memMB(model, nbf, { atoms });
      if (limit && memMB > limit) { outOfCore = true; memMB = limit; }
    } else {
      const n = atoms.length;
      memMB = 120 + (n * n * 8 * (k === 'ff' || k === 'ml' ? 4 : 40)) / 1e6;
    }
    return { seconds, low: STARTUP_S + total * 0.5, high: STARTUP_S + total * 2.2, memMB: Math.round(memMB), nbf, cycles, outOfCore };
  }

  /** Örtük çözücü seçili mi. */
  function hasSolvent(model) {
    const sv = model && model.solvent;
    return !!(sv && sv.model && sv.model !== 'none');
  }
  /** Seçili çözücü, dış alan ya da nokta yüklerle Hessian analitik alınamıyorsa nedeni; alınabiliyorsa ''. */
  function hessianNote(model) {
    const text = (v) => String(v || '').trim();
    if (!useDf(model) && (text(model.field) || text(model.points))) return 'Dış alanda ve nokta yüklerle analitik Hessian yoğunluk uydurması (RI) ister; RI kapalıyken analitik gradyanların sayısal türevi alınır';
    if (!hasSolvent(model)) return '';
    if (model.solvent.model === 'ddcosmo') return 'ddCOSMO çözücü modelinde Hessian, analitik gradyanların sayısal türeviyle alınır';
    if (!useDf(model)) return 'Çözücülü analitik Hessian yoğunluk uydurması (RI) ister; RI kapalıyken analitik gradyanların sayısal türevi alınır';
    return '';
  }
  /** Hessian sayısal mı (sürücüdeki analytic_hessian_reason ile aynı kurallar). */
  function numericHessian(model) {
    if (model.hessian === 'numeric') return true;
    if (!isAb(model.method)) return true;
    if (hessianNote(model)) return true;
    if (model.ref === 'ro') return true;
    if (model.scf && Number(model.scf.smearing) > 0) return true;
    if (model.method === 'dft' && /-v$/.test(String(model.xc || ''))) return true;
    return false;
  }
  /** Raman lazerinin dalga boyu (nm); 0: statik kutuplanabilirlik. ROA'da boşsa 532. */
  const laserNm = (model) => (Number(model.ramanNm) > 0 ? Number(model.ramanNm) : model.roa ? 532 : 0);
  /** Lazer dalga boyuna bağlı Raman ve ROA'nın koşulları (sürücüdekiyle aynı). */
  function laserErrors(model) {
    const what = model.roa ? 'ROA' : 'Lazer dalga boyuna bağlı Raman';
    const off = model.roa ? { roa: false } : { ramanNm: null };
    const w = laserNm(model);
    const x = String(model.xc || '').toLowerCase();
    if (!isAb(model.method)) return model.roa ? [{ code: 'E_UNSUP', msg: 'ROA yalnız HF ve DFT ile hesaplanır', fix: off }] : [];
    if (!(w >= 200 && w <= 100000)) return [{ code: 'E_INPUT', msg: 'Lazer dalga boyu 200–100000 nm aralığında olmalıdır', fix: { ramanNm: 532 } }];
    if (LY().on(model)) return [{ code: 'E_UNSUP', msg: `${what} katmanlı hesapta desteklenmiyor`, fix: off }];
    if (!useDf(model)) return [{ code: 'E_UNSUP', msg: `${what} yoğunluk uydurması (RI) ister`, fix: { df: true } }];
    if (model.ref === 'ro') return [{ code: 'E_UNSUP', msg: `${what} RO referansta hesaplanamıyor; U referans seçin`, fix: { ref: 'auto' } }];
    if (model.method === 'dft' && MG().noResponse(x)) return [{ code: 'E_UNSUP', msg: `${what} bu fonksiyonelle hesaplanamıyor (meta-GGA ya da VV10 korelasyonlu); B3LYP, PBE0 ya da ωB97X-D seçin`, fix: off }];
    if (model.scf && Number(model.scf.smearing) > 0) return [{ code: 'E_UNSUP', msg: `${what} Fermi bulanıklaştırmasıyla hesaplanamaz`, fix: off }];
    return [];
  }
  /** Frekans adımının süresi: analitik ≈ N/2 × SP, sayısal ≈ 6N gradyan (+ Raman 6 × CPHF). */
  function freqCost(model, natoms, c, scaled) {
    let t;
    if (!isAb(model.method)) t = 0.8 * natoms * (0.01 + scaled) + c.fixed; // süreçlere bölünür; 105 atomda GFN2 26 sn
    else if (numericHessian(model)) t = 6 * natoms * (c.cyc + 1.0 * scaled) + c.fixed;
    else t = c.fixed + 0.25 * natoms + 0.5 * natoms * scaled; // ölçüm (B3LYP/def2-SVP): benzen 20 sn, aspirin 107 sn
    if ((model.roa || (model.raman && laserNm(model))) && isAb(model.method)) t += (6 * natoms - 5) * scaled * (model.roa ? ROA_COST : RAMAN_COST);
    else if (model.raman && isAb(model.method)) t += 6 * natoms * scaled * 0.2 + 4 * scaled;
    if (model.vcd && isAb(model.method)) t += 1.5 * scaled;
    return t;
  }

  /**
   * Geçmiş hesaplardan aile başına ölçek çarpanı (gerçek / tahmini sürenin ortancası, 0,25–4 arası).
   * rows: {model, mol, seconds, threads, est?}. est: iş bittiğinde gerçek yapıyla yapılan tahmin (kristal ve katmanlı işlerde
   * tahmin atom konumlarına bağlıdır; kayıtta konumlar tutulmaz).
   */
  function timeFamily(model) {
    if (PB().on(model)) return 'pbc';
    return LY().on(model) ? 'oniom' : calKey(model.method);
  }
  function calibrate(rows) {
    const by = {};
    for (const r of rows || []) {
      if (!r || !r.model || !(r.seconds > 0) || !r.mol) continue;
      const e = r.est > 0 ? r.est : (estimate(r.model, r.mol, { threads: r.threads }) || { seconds: 0 }).seconds;
      if (!(e > STARTUP_S)) continue;
      const ratio = Math.max(0.01, r.seconds - STARTUP_S) / (e - STARTUP_S);
      const k = timeFamily(r.model);
      (by[k] = by[k] || []).push(ratio);
    }
    const out = {};
    for (const [k, list] of Object.entries(by)) {
      if (list.length < 2) continue;
      list.sort((a, b) => a - b);
      const med = list[Math.floor(list.length / 2)];
      out[k] = Math.max(0.25, Math.min(4, med));
    }
    return out;
  }

  /** "≈ 2 dk · 1,2 GB · 114 TF" */
  function estimateText(est) {
    const U = M3D.QMUnits;
    if (!est) return '';
    const parts = [`≈ ${U.duration(est.seconds)}`];
    parts.push(est.memMB >= 1000 ? `${U.fmt(est.memMB / 1024, 1)} GB` : `${Math.max(10, Math.round(est.memMB / 10) * 10)} MB`);
    if (est.nbf != null) parts.push(`${est.nbf} TF`);
    return parts.join(' · ');
  }

  /* ---------- İş tanımı ---------- */
  function levelOf(model) {
    if (model.method === 'mlpot') {
      const m = model.mlModel || {};
      const out = { method: 'mlpot', model: { backend: m.backend || 'auto' } };
      if (m.path) out.model.path = String(m.path);
      if (m.name) out.model.name = String(m.name).slice(0, 80);
      return Object.assign(out, LY().levelExtras(model));
    }
    if (!usesBasis(model.method)) return { method: model.method, ...LY().levelExtras(model) };
    const s = model.scf || {};
    const lv = {
      method: model.method,
      basis: String(model.basis).toLowerCase(),
      disp: isCorr(model.method) && !CR().isDouble(model.method) ? 'none' : model.disp || 'none',
      ref: model.ref || 'auto',
      df: useDf(model),
      grid: clampInt(model.grid, 0, 9, 3),
      guess: model.guess === 'read' && !usesPrevGuess(model) ? 'auto' : model.guess || 'auto',
      scf: {
        conv: s.conv || 'normal',
        maxcycle: clampInt(s.maxcycle, 1, 1000, 128),
        levelshift: clampNum(s.levelshift, 0, 2, 0),
        soscf: !!s.soscf,
        smearing: clampNum(s.smearing, 0, 20000, 0),
      },
    };
    if (model.method === 'dft') lv.xc = String(model.xc).trim().toLowerCase();
    if (PB().on(model)) return PB().level(model, lv);
    return Object.assign(lv, CR().levelExtras(model), LY().levelExtras(model));
  }

  /** Adım seçenekleri; stepType verilmezse iş türünün ilk adımı. */
  function optionsOf(model, stepType, mol) {
    const type = stepType || jobSteps(model.jobType)[0];
    if (type === 'pbc') return PB().stepOptions(model, type, mol);
    const o = {};
    if (type === 'opt') {
      o.convergence = model.convergence || 'normal';
      o.maxcycles = clampInt(model.maxcycles, 1, 2000, 200);
      if (D().OPT_HESSIANS.some((x) => x.key === model.optHessian) && model.optHessian !== 'auto') {
        o.opt_hessian = model.optHessian;
        if (model.optHessian === 'each') o.opt_hessian_every = clampInt(model.optHessianEvery, 1, 50, 5);
      }
    }
    if (type === 'sp' && model.forces) o.forces = true;
    if (type === 'freq' || type === 'composite' || type === 'vpt2') {
      o.temperature = clampNum(model.temperature, 1, 10000, 298.15);
      o.pressure = clampNum(model.pressure, 1e-6, 1e6, 1);
      if (model.qrrho) {
        o.qrrho = true;
        o.qrrho_freq0 = clampNum(model.freq0, 1, 1000, 100);
        if (model.qrrhoEnthalpy) o.qrrho_enthalpy = true;
      }
      if (type !== 'vpt2') o.freq_scale = clampNum(model.freqScale, 0.5, 1.5, 1); // anharmonik sonuç ölçeklenmez
      if (type !== 'vpt2' && model.zpeScale != null && model.zpeScale !== '') o.zpe_scale = clampNum(model.zpeScale, 0.5, 1.5, o.freq_scale);
      if (model.symmetryNumber != null && model.symmetryNumber !== '') o.symmetry_number = clampInt(Number(model.symmetryNumber), 1, 120, 1);
      if (type === 'freq' && (model.raman || model.roa) && isAb(model.method)) {
        o.raman = true;
        if (model.roa && !LY().on(model)) o.roa = true;
        if (laserNm(model) && !LY().on(model)) o.raman_nm = clampNum(laserNm(model), 200, 100000, 532);
      }
      if (type === 'vpt2' && isAb(model.method)) { // tek adım; Raman statik
        if (model.raman) o.raman = true;
        if (model.vcd) o.vcd = true;
      }
      if (type === 'freq' && model.vcd && isAb(model.method) && !LY().on(model)) o.vcd = true;
      if (type !== 'composite' && model.hessian && model.hessian !== 'auto') o.hessian = model.hessian;
    }
    if (['freq', 'vpt2', 'vibronic'].includes(type) && mol) {
      const iso = parseIsotopes(model.isotopes, mol.atoms.map((a) => a[0]));
      if (!iso.errors.length && Object.keys(iso.map).length) o.isotopes = Object.fromEntries(Object.entries(iso.map).map(([k, v]) => [String(k), v]));
    }
    if (family(model.method) === 'tb') o.etemp = clampNum(model.etemp, 0, 50000, 300);
    if (type === 'polar') {
      if (model.polarBeta) o.beta = true;
      if (model.polarGamma) o.gamma = true;
      const w = parseWavelengths(model.polarWaves);
      if (!w.errors.length && w.list.length) o.wavelengths_nm = w.list;
      if (model.polarRot) {
        o.optrot = true;
        const r = parseWavelengths(model.polarRotWaves);
        if (!r.errors.length && r.list.length) o.or_wavelengths_nm = r.list;
      }
    }
    if (type === 'stable') {
      if (model.stableExternal === false) o.external = false;
      if (model.stableFollow === false) o.follow = false;
    }
    // Ek özellikler ve dış alan zincirin son adımında (son geometride) hesaplanır
    if (isAb(model.method) && !CR().NO_PROPS.includes(type) && type === jobSteps(model.jobType).slice(-1)[0]) {
      const props = propsOf(model);
      if (props) o.properties = props;
      if (model.cubes) { o.cubes = ['homo', 'lumo', 'density', 'esp_mapped']; o.cube_grid = D().CUBE_GRIDS.some((g) => g.key === model.cubeGrid) ? model.cubeGrid : 'medium'; }
      if (model.espDipole && props && (props.includes('mk') || props.includes('chelpg') || props.includes('resp'))) o.esp_dipole_constraint = true;
    }
    if (isAb(model.method) && type !== 'polar' && !CR().NO_FIELD.includes(type)) {
      const f = parseField(model.field);
      if (!f.error && f.vec) o.field = f.vec;
    }
    Object.assign(o, P().stepOptions(model, type, mol));
    Object.assign(o, X().stepOptions(model, type, mol));
    Object.assign(o, MG().stepOptions(model, type));
    Object.assign(o, CF().stepOptions(model, type));
    Object.assign(o, AN().stepOptions(model, type));
    Object.assign(o, CR().stepOptions(model, type, mol));
    Object.assign(o, LY().stepOptions(model));
    return o;
  }

  /** Seçili ek özellikler (sürücü sırası); varsayılanla aynıysa null (sürücü varsayılanı). */
  function propsOf(model) {
    const known = D().PROPERTIES.map((p) => p.key);
    const sel = Array.isArray(model.props) ? known.filter((k) => model.props.includes(k)) : D().DEFAULT_PROPERTIES.slice();
    const def = D().DEFAULT_PROPERTIES;
    if (sel.length === def.length && def.every((k) => sel.includes(k))) return null;
    return sel;
  }

  /** "x, y, z" (au) → [x, y, z]; boş → null. Büyüklük en çok 0,05 au. */
  const FIELD_MAX_AU = 0.05;
  function parseField(text) {
    const t = String(text ?? '').trim();
    if (!t) return { vec: null };
    // "0.001, 0, 0" · "0,001 0 0" · "0.001;0;0" · "0.001,0,0"
    let toks = t.split(/\s*;\s*|\s+/).filter(Boolean).map((x) => x.replace(/,$/, ''));
    if (toks.length === 1) toks = t.split(',');
    const parts = toks.map((x) => Number(x.trim().replace(',', '.')));
    if (parts.length !== 3 || parts.some((x) => !Number.isFinite(x))) return { error: 'Dış elektrik alanı üç sayı olmalıdır: x, y, z (au)' };
    const n = Math.hypot(...parts);
    if (n > FIELD_MAX_AU + 1e-12) return { error: `Dış elektrik alanının büyüklüğü en çok ${String(FIELD_MAX_AU).replace('.', ',')} au olabilir (girilen ${n.toFixed(4).replace('.', ',')} au)` };
    return { vec: n > 0 ? parts : null, norm: n };
  }

  /** Dalga boyu listesi (nm): "1064, 532" → [1064, 532]; en çok 12 değer, 100–100000 nm. */
  function parseWavelengths(text) {
    const t = String(text ?? '').trim();
    if (!t) return { list: [], errors: [] };
    const errors = [];
    const list = [];
    // "589,3 578": virgülden sonra bir ya da iki rakam ondalıktır; "589,578" iki ayrı değerdir
    const toks = t.split(/[;\s]+/).flatMap((x) => (/^\d+,\d{1,2}$/.test(x) ? [x.replace(',', '.')] : x.split(','))).filter(Boolean);
    for (const tok of toks) {
      const v = Number(tok);
      if (!Number.isFinite(v)) errors.push(`"${tok}" sayı değil`);
      else if (v < 100 || v > 100000) errors.push(`${tok} nm aralık dışında (100–100 000 nm)`);
      else if (!list.includes(v)) list.push(v);
    }
    if (list.length > 12) errors.push('En çok 12 dalga boyu girilebilir');
    return { list, errors };
  }

  /** qm.submit'e giden iş tanımı. Zincirde sonraki adımlar önceki adımın düzeyini ('@prev') ve son geometrisini kullanır. */
  function buildSpec(model, mol, extra = {}) {
    const title = String(extra.title || mol.title || formula(mol.atoms.map((a) => a[0])) || 'Hesap').slice(0, 200);
    const sv = solventOf(model);
    const steps = jobSteps(model.jobType).map((type, i) => {
      const st = { type, level: i === 0 ? levelOf(model) : '@prev' };
      if (sv) st.solvent = { ...sv };
      st.options = optionsOf(model, type, mol);
      return st;
    });
    return {
      title,
      molecule: { atoms: mol.atoms.map((a) => [a[0], a[1], a[2], a[3]]), charge: Number(model.charge) || 0, mult: PB().on(model) ? PB().multOf(mol, model.charge) : Number(model.mult) || 1 },
      steps,
      label: methodLabel(model),
      jobType: model.jobType,
      setup: jobSetup(model),
      ...(steps.some((s) => s.options.start === 'start.h5') ? { startFrom: model.casStart.id } : {}),
      ...(usesPrevGuess(model) && model.guessFrom ? { startFrom: model.guessFrom.id } : {}),
      ...(usesPrevHessian(model) && model.hessFrom ? { hessianFrom: model.hessFrom.id } : {}),
      ...(extra.force ? { force: true } : {}),
    };
  }
  /** İlk tahmin bitmiş bir hesabın orbitallerinden mi alınıyor (CASSCF kendi başlangıç orbitallerini kullanır). */
  function usesPrevGuess(m) {
    return m.guess === 'read' && CR().usesBasis(m.method) && !LY().on(m) && !PB().on(m) && !['casscf', 'ipea', 'composite', 'bs', 'conformers'].includes(m.jobType);
  }
  /** Başlangıç Hessian'ı bitmiş bir frekans hesabından mı alınıyor. */
  function usesPrevHessian(m) {
    return (hasOpt(m.jobType) && !LY().on(m) && !PB().on(m) && m.optHessian === 'previous') || (m.jobType === 'ts' && m.tsHessian === 'previous');
  }

  function clampInt(v, a, b, def) {
    const n = Number(v);
    return Number.isInteger(n) ? Math.max(a, Math.min(b, n)) : def;
  }
  function clampNum(v, a, b, def) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : def;
  }

  /* ---------- Şablonlar ---------- */
  const SETUP_KEYS = ['jobType', 'method', 'xc', 'disp', 'basis', 'ref', 'convergence', 'maxcycles', 'optHessian', 'optHessianEvery', 'scf', 'grid', 'df', 'guess', 'etemp', 'forces',
    'solvent', 'temperature', 'pressure', 'qrrho', 'qrrhoEnthalpy', 'freq0', 'raman', 'ramanNm', 'roa', 'vcd', 'freqScale', 'zpeScale', 'symmetryNumber', 'hessian',
    'props', 'cubes', 'cubeGrid', 'espDipole', 'field', 'polarBeta', 'polarGamma', 'polarWaves', 'polarRot', 'polarRotWaves', 'stableExternal', 'stableFollow',
    ...P().SETUP_KEYS, ...X().SETUP_KEYS.filter((k) => !X().STRUCTURE_KEYS.includes(k)), ...MG().SETUP_KEYS, ...AN().SETUP_KEYS, ...CF().SETUP_KEYS, ...CR().SETUP_KEYS, ...LY().SETUP_KEYS, ...PB().SETUP_KEYS];
  const OBJ_KEYS = new Set(['scf', 'solvent']);

  /** Şablona yazılacak alanlar (yük, çokluk ve molekül şablona girmez). */
  function pickSetup(model) {
    const out = {};
    for (const k of SETUP_KEYS) {
      if (model[k] === undefined) continue;
      out[k] = OBJ_KEYS.has(k) && model[k] ? { ...model[k] } : Array.isArray(model[k]) ? model[k].slice() : model[k];
    }
    return out;
  }

  /** İşle saklanan kurulum: kullanıcı temel set metni ayrıca yazılmaz (adımın düzeyinde zaten var; setupOfJob geri koyar). */
  function jobSetup(model) {
    const out = pickSetup(model);
    delete out.basisText;
    delete out.points; // adımın seçeneklerinde var
    return out;
  }
  /** İş kaydındaki kurulum, kullanıcı temel set metniyle birlikte. setup: kayıtta yoksa adımlardan çıkarılan kurulum. */
  function setupOfJob(job, setup) {
    const s = (job && job.setup) || setup || null;
    const lv = job && Array.isArray(job.steps) && job.steps[0] && job.steps[0].level;
    const pts = job && Array.isArray(job.steps) && job.steps[0] && job.steps[0].options && job.steps[0].options.point_charges;
    const out = s && Array.isArray(pts) && !s.points ? { ...s, points: pts.map((r) => r.join(' ')).join('\n') } : s;
    return out && lv && typeof lv.basis_text === 'string' && !out.basisText ? { ...out, basisText: lv.basis_text } : out;
  }

  /** Şablonu modele uygular; yalnızca tanınan alanlar alınır, ötekiler varsayılanda kalır. */
  function applyTemplate(model, tpl) {
    const def = defaultModel();
    const s = (tpl && tpl.setup) || {};
    const next = { ...model };
    for (const k of SETUP_KEYS) {
      if (k === 'scf') next.scf = { ...def.scf, ...(s.scf || {}) };
      else if (k === 'solvent') next.solvent = { ...def.solvent, ...(s.solvent || {}) };
      else next[k] = s[k] !== undefined ? (Array.isArray(s[k]) ? s[k].slice() : s[k]) : Array.isArray(def[k]) ? def[k].slice() : def[k];
    }
    if (next.method === 'dft' && D().FUNCTIONAL[next.xc] && !allowedDisp(next).includes(next.disp)) next.disp = D().FUNCTIONAL[next.xc].defDisp;
    if (CR().isDouble(next.method) && !allowedDisp(next).includes(next.disp)) next.disp = D().METHOD[next.method].defDisp;
    return next;
  }

  /** Kullanıcı şablonu kaydını denetler ve temizler (dosyadan okunan veri güvenilmez). */
  function cleanUserTemplate(t) {
    if (!t || typeof t !== 'object') return null;
    const name = String(t.name || '').trim().slice(0, 80);
    if (!name) return null;
    const id = /^u-[a-z0-9-]{1,40}$/.test(String(t.id || '')) ? t.id : `u-${Date.now().toString(36)}`;
    const setup = {};
    const s = t.setup || {};
    const d = D();
    if (d.JOB[s.jobType]) setup.jobType = s.jobType;
    if (d.METHOD[s.method]) setup.method = s.method;
    if (typeof s.xc === 'string' && /^[a-z0-9_,+\-*. ]{1,80}$/i.test(s.xc)) setup.xc = s.xc.toLowerCase();
    if (d.DISP_LABEL[s.disp]) setup.disp = s.disp;
    if (typeof s.basis === 'string' && s.basis.length < 40) setup.basis = s.basis.toLowerCase();
    if (['auto', 'r', 'u', 'ro'].includes(s.ref)) setup.ref = s.ref;
    if (d.OPT_CRITERIA[s.convergence]) setup.convergence = s.convergence;
    if (Number.isInteger(s.maxcycles)) setup.maxcycles = clampInt(s.maxcycles, 1, 2000, 200);
    if (d.OPT_HESSIANS.some((x) => x.key === s.optHessian)) setup.optHessian = s.optHessian;
    if (Number.isInteger(s.optHessianEvery)) setup.optHessianEvery = clampInt(s.optHessianEvery, 1, 50, 5);
    if (Number.isInteger(s.grid)) setup.grid = clampInt(s.grid, 0, 9, 3);
    if (typeof s.df === 'boolean' || s.df === null) setup.df = s.df;
    if (typeof s.forces === 'boolean') setup.forces = s.forces;
    if (Number.isFinite(s.etemp)) setup.etemp = clampNum(s.etemp, 0, 50000, 300);
    if (d.GUESSES.some((g) => g.key === s.guess)) setup.guess = s.guess;
    if (s.solvent && typeof s.solvent === 'object' && d.SOLVENT_MODEL[s.solvent.model]) {
      const sv = { model: s.solvent.model, name: typeof s.solvent.name === 'string' && /^[A-Za-z0-9 ,()\-+.']{1,60}$/.test(s.solvent.name) ? s.solvent.name : 'water', eps: null };
      if (Number.isFinite(s.solvent.eps) && d.SOLVENT_MODEL[sv.model].customEps) sv.eps = clampNum(s.solvent.eps, 1, 1000, null);
      setup.solvent = sv;
    }
    if (Number.isFinite(s.temperature)) setup.temperature = clampNum(s.temperature, 1, 10000, 298.15);
    if (Number.isFinite(s.pressure)) setup.pressure = clampNum(s.pressure, 1e-6, 1e6, 1);
    for (const k of ['qrrho', 'qrrhoEnthalpy', 'raman', 'roa', 'vcd']) if (typeof s[k] === 'boolean') setup[k] = s[k];
    if (Number.isFinite(s.ramanNm) || s.ramanNm === null) setup.ramanNm = s.ramanNm === null ? null : clampNum(s.ramanNm, 200, 100000, 532);
    if (Number.isFinite(s.freq0)) setup.freq0 = clampNum(s.freq0, 1, 1000, 100);
    if (Number.isFinite(s.freqScale)) setup.freqScale = clampNum(s.freqScale, 0.5, 1.5, 1);
    if (Number.isFinite(s.zpeScale) || s.zpeScale === null) setup.zpeScale = s.zpeScale === null ? null : clampNum(s.zpeScale, 0.5, 1.5, 1);
    if (Number.isInteger(s.symmetryNumber) || s.symmetryNumber === null) setup.symmetryNumber = s.symmetryNumber === null ? null : clampInt(s.symmetryNumber, 1, 120, 1);
    if (d.HESSIANS.some((x) => x.key === s.hessian)) setup.hessian = s.hessian;
    if (Array.isArray(s.props)) setup.props = d.PROPERTIES.map((p) => p.key).filter((k) => s.props.includes(k));
    for (const k of ['cubes', 'espDipole', 'polarBeta', 'polarGamma', 'polarRot', 'stableExternal', 'stableFollow']) if (typeof s[k] === 'boolean') setup[k] = s[k];
    if (d.CUBE_GRIDS.some((g) => g.key === s.cubeGrid)) setup.cubeGrid = s.cubeGrid;
    if (typeof s.field === 'string' && s.field.length < 80 && !parseField(s.field).error) setup.field = s.field;
    for (const k of ['polarWaves', 'polarRotWaves']) if (typeof s[k] === 'string' && s[k].length < 200 && !parseWavelengths(s[k]).errors.length) setup[k] = s[k];
    // Tepkime yolu ve dinamik ayarları (yapıya özgü kısıtlar, koordinatlar ve ürün şablona girmez)
    X().sanitize(s, setup);
    MG().sanitize(s, setup);
    CF().sanitize(s, setup);
    AN().sanitize(s, setup);
    CR().sanitize(s, setup);
    LY().sanitize(s, setup);
    PB().sanitize(s, setup);
    const pd = P().defaults();
    for (const k of P().SETUP_KEYS) {
      if (P().STRUCTURE_KEYS.includes(k) || s[k] === undefined) continue;
      if (typeof pd[k] === 'number' && Number.isFinite(s[k])) setup[k] = s[k];
      else if (typeof pd[k] === 'boolean' && typeof s[k] === 'boolean') setup[k] = s[k];
      else if (typeof pd[k] === 'string' && typeof s[k] === 'string' && /^[a-z]{1,20}$/.test(s[k])) setup[k] = s[k];
    }
    if (s.scf && typeof s.scf === 'object') {
      setup.scf = {
        conv: d.SCF_CONV.some((c) => c.key === s.scf.conv) ? s.scf.conv : 'normal',
        maxcycle: clampInt(s.scf.maxcycle, 1, 1000, 128),
        levelshift: clampNum(s.scf.levelshift, 0, 2, 0),
        soscf: !!s.scf.soscf,
        smearing: clampNum(s.scf.smearing, 0, 20000, 0),
      };
    }
    return { id, name, desc: String(t.desc || '').slice(0, 120), builtin: false, setup };
  }

  /** Şablon açıklaması: "B3LYP-D3(BJ)/def2-SVP · İyileştirme" (çözücülüyse "· SMD · Su") */
  function templateDesc(setup) {
    const m = applyTemplate(defaultModel(), { setup });
    const job = D().JOB[m.jobType];
    const sv = solventOf(m);
    return `${methodLabel(m)} · ${job ? job.label : ''}${sv ? ` · ${solventLabel(sv)}` : ''}`;
  }

  const api = {
    defaultModel, fromAtoms, electrons, formula, methodLabel, basisLabel, allowedDisp, validate, estimate, estimateText,
    calibrate, timeFamily, optCycles, buildSpec, usesPrevHessian, usesPrevGuess, levelOf, optionsOf, pickSetup, setupOfJob, applyTemplate, cleanUserTemplate, templateDesc, isAb, isCorr, usesBasis, family, setMlModel, mlModelInfo,
    NBF_WARN, NBF_MAX, CAL, STARTUP_S, useDf, jobSteps, hasFreq, hasOpt, hasThermo, solventFamily, solventOf, solventLabel,
    parseIsotopes, isotopesText, numericHessian, hasSolvent, hessianNote, SETUP_KEYS, parseField, parseWavelengths, propsOf, FIELD_MAX_AU,
  };
  M3D.CalcSetup = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
