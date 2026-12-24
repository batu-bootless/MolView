/*
 * Harici kuantum programı girdisinin anahtar kelime satırı (route) ↔ MolView kurulum modeli.
 *
 * parseRoute(text)    → { verbosity, method, ref, basis, keywords: [{name, value, options}] }
 * routeToModel(route) → { patch, notes, unsupported, jobs }   (patch: js/calc-setup.js kurulum modeline yama)
 * modelToRoute(model) → { route, sections, notes, unsupported }  (sections: molekülden sonraki ek bölümler)
 *
 * Eşleme tablosu iki yönde de bu dosyadadır; bilinmeyen ya da karşılığı olmayan anahtar kelimeler
 * "unsupported" listesine düşer (girdi denetimi: kullanıcıya hangi seçeneklerin yok sayıldığı gösterilir).
 * Anahtar kelimeler büyük/küçük harf duyarsızdır. DOM kullanmaz; birim testleri doğrudan sınar.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  /* ---------- Fonksiyoneller: harici ad → MolView anahtarı ---------- */
  const XC_IN = {
    b3lyp: 'b3lyp', b3pw91: 'b3pw91', pbe1pbe: 'pbe0', pbe0: 'pbe0', pbepbe: 'pbe', pbe: 'pbe', blyp: 'blyp', bp86: 'bp86',
    pw91pw91: 'pw91', b97d: 'b97-d', 'b97-d': 'b97-d', tpsstpss: 'tpss', tpss: 'tpss', tpssh: 'tpssh', m06l: 'm06-l', m06: 'm06',
    m062x: 'm06-2x', b971: 'b97-1', 'cam-b3lyp': 'cam-b3lyp', camb3lyp: 'cam-b3lyp', 'lc-wpbe': 'lc-wpbe', lcwpbe: 'lc-wpbe',
    hseh1pbe: 'hse06', hse06: 'hse06', wb97x: 'wb97x', wb97xd: 'wb97x-d', 'wb97x-d': 'wb97x-d', svwn: 'svwn', svwn5: 'svwn', lsda: 'svwn',
    scan: 'scan', r2scan: 'r2scan', 'wb97x-v': 'wb97x-v', 'wb97m-v': 'wb97m-v', 'wb97x-d3bj': 'wb97x-d3bj',
  };
  // MolView anahtarı → harici ad (karşılığı olmayanlar null)
  const XC_OUT = {
    b3lyp: 'B3LYP', b3pw91: 'B3PW91', pbe0: 'PBE1PBE', pbe: 'PBEPBE', blyp: 'BLYP', bp86: 'BP86', pw91: 'PW91PW91', 'b97-d': 'B97D',
    tpss: 'TPSSTPSS', tpssh: 'TPSSh', 'm06-l': 'M06L', m06: 'M06', 'm06-2x': 'M062X', 'b97-1': 'B971', 'cam-b3lyp': 'CAM-B3LYP',
    'lc-wpbe': 'LC-wPBE', hse06: 'HSEH1PBE', wb97x: 'wB97X', 'wb97x-d': 'wB97XD', svwn: 'SVWN5',
    scan: null, r2scan: null, 'wb97x-v': null, 'wb97m-v': null, 'wb97x-d3bj': null,
  };
  // İçine dispersiyonu gömülü fonksiyonel adları (D3 ekli adlar): ad → [fonksiyonel, dispersiyon]
  const XC_DISP_IN = { b3lypd3: ['b3lyp', 'd3zero'], b3lypd3bj: ['b3lyp', 'd3bj'], pbe1pbed3: ['pbe0', 'd3zero'], pbepbed3: ['pbe', 'd3zero'], b97d3: ['b97-d', 'd3bj'] };

  const SEMI_IN = { pm7: 'pm7', pm6: 'pm6', am1: 'am1', pm3: 'pm3', pddg: 'rm1', rm1: 'rm1' };
  const SEMI_OUT = { pm7: 'PM7', pm6: 'PM6', am1: 'AM1', pm3: 'PM3', rm1: null, 'pm6-d3h4': null, gfn2: null, gfn1: null, gfnff: null };
  // Henüz kurulum modelinde olmayan yöntemler (girdi okunur, hesap kurulmaz)
  const LATER_METHODS = {
    mp3: 'MP3', mp4: 'MP4', mp4sdq: 'MP4(SDQ)', mp4dq: 'MP4(DQ)', mp5: 'MP5', ccd: 'CCD', pbeqidh: 'PBE-QIDH',
    'qcisd(t)': 'QCISD(T)', qcisd: 'QCISD', cisd: 'CISD', cbs4m: 'CBS-4M', cbsqb3: 'CBS-QB3', 'cbs-qb3': 'CBS-QB3',
    g3: 'G3', g4: 'G4', g4mp2: 'G4MP2', w1u: 'W1', w1bd: 'W1', bd: 'BD',
    sac: 'SAC-CI', zindo: 'ZINDO', dftb: 'DFTB', dftba: 'DFTBA', amber: 'Amber', uff: 'UFF', dreiding: 'Dreiding', oniom: 'ONIOM',
  };

  // Yöntem adı yerine yazılan uyarılmış durum düzeyleri (HF referansı) → uyarılmış durum türü
  const TD_IN = { cis: 'tda', 'eom-ccsd': 'eom-ccsd', eomccsd: 'eom-ccsd' };
  // Korelasyonlu yöntemler: aynı adla iki yönde. RI-MP2 ve SCS-MP2'nin harici girdide tek kelimelik karşılığı yok.
  const CORR_IN = { mp2: 'mp2', ccsd: 'ccsd', 'ccsd(t)': 'ccsd(t)' };
  const CORR_OUT = { mp2: 'MP2', ccsd: 'CCSD', 'ccsd(t)': 'CCSD(T)' };
  // Çift melezler: harici ad → [yöntem, dispersiyon]; MolView yöntemi → {dispersiyon: harici ad}
  const DOUBLE_IN = { b2plyp: ['b2plyp', 'none'], b2plypd3: ['b2plyp', 'd3bj'], mpw2plyp: ['mpw2plyp', 'none'], pbe0dh: ['pbe0-dh', 'none'], dsdpbep86: ['dsd-pbep86', 'd3bj'] };
  const DOUBLE_OUT = { b2plyp: { none: 'B2PLYP', d3bj: 'B2PLYPD3' }, mpw2plyp: { none: 'mPW2PLYP' }, 'b2gp-plyp': {}, 'pbe0-dh': { none: 'PBE0DH' }, 'dsd-pbep86': { d3bj: 'DSDPBEP86' }, 'revdsd-pbep86': {} };

  /* ---------- Temel setler ---------- */
  const BASIS_IN = {
    'sto-3g': 'sto-3g', '3-21g': '3-21g', '6-31g': '6-31g', '6-31g(d)': '6-31g(d)', '6-31g*': '6-31g(d)', '6-31g(d,p)': '6-31g(d,p)',
    '6-31g**': '6-31g(d,p)', '6-31+g(d,p)': '6-31+g(d,p)', '6-31+g**': '6-31+g(d,p)', '6-311g(d,p)': '6-311g(d,p)', '6-311g**': '6-311g(d,p)',
    '6-311+g(2d,p)': '6-311+g(2d,p)', '6-311++g(d,p)': '6-311++g(d,p)', '6-311++g**': '6-311++g(d,p)',
    'cc-pvdz': 'cc-pvdz', 'cc-pvtz': 'cc-pvtz', 'cc-pvqz': 'cc-pvqz', 'aug-cc-pvdz': 'aug-cc-pvdz', 'aug-cc-pvtz': 'aug-cc-pvtz',
    def2svp: 'def2-svp', 'def2-svp': 'def2-svp', def2svpd: 'def2-svpd', 'def2-svpd': 'def2-svpd', def2tzvp: 'def2-tzvp', 'def2-tzvp': 'def2-tzvp',
    def2tzvpp: 'def2-tzvpp', 'def2-tzvpp': 'def2-tzvpp', def2tzvpd: 'def2-tzvpd', 'def2-tzvpd': 'def2-tzvpd', def2qzvp: 'def2-qzvp', 'def2-qzvp': 'def2-qzvp',
    lanl2dz: 'lanl2dz', 'pcseg-1': 'pcseg-1', 'pcseg-2': 'pcseg-2', 'pcsseg-1': 'pcsseg-1', 'pcsseg-2': 'pcsseg-2',
  };
  const BASIS_OUT = {
    'sto-3g': 'STO-3G', '3-21g': '3-21G', '6-31g': '6-31G', '6-31g(d)': '6-31G(d)', '6-31g(d,p)': '6-31G(d,p)', '6-31+g(d,p)': '6-31+G(d,p)',
    '6-311g(d,p)': '6-311G(d,p)', '6-311+g(2d,p)': '6-311+G(2d,p)', '6-311++g(d,p)': '6-311++G(d,p)', 'cc-pvdz': 'cc-pVDZ', 'cc-pvtz': 'cc-pVTZ',
    'cc-pvqz': 'cc-pVQZ', 'aug-cc-pvdz': 'aug-cc-pVDZ', 'aug-cc-pvtz': 'aug-cc-pVTZ', 'def2-svp': 'Def2SVP', 'def2-svpd': 'Def2SVPD',
    'def2-tzvp': 'Def2TZVP', 'def2-tzvpp': 'Def2TZVPP', 'def2-tzvpd': 'Def2TZVPD', 'def2-qzvp': 'Def2QZVP', lanl2dz: 'LANL2DZ',
    'pcseg-1': null, 'pcseg-2': null, 'pcsseg-1': null, 'pcsseg-2': null,
  };
  // Temel set adına eklenebilen açısal momentum/yayınık tanımları (ör. 6-31+G(2df,p)) için kaba tanıma
  const BASIS_LIKE = /^(?:\d-\d+\+{0,2}g(?:\*{1,2}|\([\w,]+\))?|(?:aug-|jun-|may-)?cc-p[cw]?v[dtq56]z(?:-pp)?|def2-?\w+|lanl\w+|sdd\w*|cep-\w+|midix|dgdzvp\w*|ugbs\w*|pcs?seg-\d|ma-def2-?\w+|gen|genecp|chkbasis)$/i;

  const DISP_IN = { gd3: 'd3zero', gd3bj: 'd3bj', gd2: null, pfd: null };
  const DISP_OUT = { d3zero: 'GD3', d3bj: 'GD3BJ', d4: null, none: '' };

  const SCRF_MODELS = { smd: 'smd', pcm: 'pcm', iefpcm: 'pcm', cpcm: 'cpcm', ipcm: null, scipcm: null, dipole: null, onsager: null };
  const SCRF_OUT = { smd: 'SMD', pcm: 'IEFPCM', cpcm: 'CPCM' };
  // Harici çözücü adları büyük-küçük harf ve noktalama dışında çoğunlukla aynıdır; farklı olanlar:
  const SOLVENT_ALIASES = {
    dmso: 'dimethylsulfoxide', thf: 'tetrahydrofuran', dmf: 'N,N-dimethylformamide', ch2cl2: 'dichloromethane', dcm: 'dichloromethane',
    ccl4: 'carbon tetrachloride', mecn: 'acetonitrile', ch3cn: 'acetonitrile', meoh: 'methanol', etoh: 'ethanol', h2o: 'water',
    dichloroethane: '1,2-dichloroethane', chcl3: 'chloroform', dioxane: '1,4-dioxane', 'n,n-dimethylformamide': 'N,N-dimethylformamide',
    'n,n-dimethylacetamide': 'N,N-dimethylacetamide', dimethylformamide: 'N,N-dimethylformamide', dimethylacetamide: 'N,N-dimethylacetamide',
    heptane: 'n-heptane', hexane: 'n-hexane', octane: 'n-octane', pentane: 'n-pentane', decane: 'n-decane', diethylether: 'diethylether',
    ether: 'diethylether', isopropanol: '2-propanol', ethylacetate: 'ethylethanoate', aceticacid: 'acetic acid', formicacid: 'formicacid',
    benzylalcohol: 'benzylalcohol', argon: null, krypton: null, xenon: null,
  };
  const solventDb = () => M3D.SOLVENTS || (typeof require === 'function' ? require('../data/solvents.js') : { list: [], byKey: {} });
  const squash = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  let squashed = null;
  /** Harici çözücü adı → çözücü veritabanı anahtarı (bulunamazsa null). */
  function solventKey(name) {
    const db = solventDb();
    if (!squashed) {
      squashed = new Map();
      for (const s of db.list) squashed.set(squash(s.key), s.key);
    }
    const low = String(name || '').trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(SOLVENT_ALIASES, low)) return SOLVENT_ALIASES[low];
    const sq = squash(low);
    if (Object.prototype.hasOwnProperty.call(SOLVENT_ALIASES, sq)) return SOLVENT_ALIASES[sq];
    return squashed.get(sq) || null;
  }
  /** Çözücü anahtarı → harici ad (boşluk ve noktalama kaldırılmış, sözcük başları büyük). */
  function solventOut(key) {
    const special = { water: 'Water', 'N,N-dimethylformamide': 'n,n-DiMethylFormamide', 'N,N-dimethylacetamide': 'n,n-DiMethylAcetamide', dimethylsulfoxide: 'DiMethylSulfoxide',
      tetrahydrofuran: 'TetraHydroFuran', dichloromethane: 'DiChloroMethane', 'carbon tetrachloride': 'CarbonTetraChloride', '1,2-dichloroethane': 'DiChloroEthane',
      diethylether: 'DiethylEther', '1,4-dioxane': '1,4-Dioxane' };
    if (special[key]) return special[key];
    return String(key).split(/[\s]+/).map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join('');
  }

  /* ---------- Anahtar kelime satırı ayrıştırma ---------- */
  /** Parantez ve tırnak dışındaki boşluklardan böler. */
  function splitTopLevel(text, seps = /\s/) {
    const out = [];
    let depth = 0;
    let cur = '';
    for (const ch of text) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (depth === 0 && seps.test(ch)) {
        if (cur) out.push(cur);
        cur = '';
      } else cur += ch;
    }
    if (cur) out.push(cur);
    return out;
  }

  /** "kw", "kw=val", "kw=(a,b=c)", "kw(a,b)" → {name, value, options:{a:true,b:'c'}} */
  function parseKeyword(tok) {
    let m = /^([^=(]+)(?:=?\((.*)\)|=(.*))?$/.exec(tok);
    if (!m) return { name: tok.toLowerCase(), value: null, options: {} };
    const name = m[1].trim().toLowerCase();
    const options = {};
    let value = null;
    if (m[2] != null) {
      for (const part of splitTopLevel(m[2], /[,\s]/)) {
        const kv = /^([^=]+)=(.*)$/.exec(part);
        if (kv) options[kv[1].trim().toLowerCase()] = kv[2].trim();
        else options[part.trim().toLowerCase()] = true;
      }
    } else if (m[3] != null) {
      value = m[3].trim();
      // kw=a=b biçimi (ör. integral=grid=ultrafine)
      const kv = /^([^=]+)=(.*)$/.exec(value);
      if (kv) options[kv[1].trim().toLowerCase()] = kv[2].trim();
      else options[value.toLowerCase()] = true;
    }
    return { name, value, options };
  }

  /**
   * Route metni (#p … satırları, birleştirilmiş) → yapılandırılmış gösterim.
   * @returns {{verbosity:string, method:string|null, methodRaw:string|null, ref:string|null, basis:string|null, basisRaw:string|null, keywords:object[]}}
   */
  function parseRoute(text) {
    let t = String(text || '').replace(/\r/g, '').split('\n').map((l) => l.replace(/!.*$/, '').trim()).join(' ');
    let verbosity = 'n';
    t = t.replace(/(^|\s)#\s*([npt])?(?=\s|$|[A-Za-z])/gi, (all, pre, v) => { if (v) verbosity = v.toLowerCase(); return ' '; });
    const toks = splitTopLevel(t.trim());
    const out = { verbosity, method: null, methodRaw: null, methodName: null, methodOptions: {}, ref: null, basis: null, basisRaw: null, keywords: [] };
    for (const tok of toks) {
      // yöntem/temel set (ör. B3LYP/6-31G(d), UHF/STO-3G, MP2/aug-cc-pVTZ, B3LYP/Gen, CIS(NStates=5)/STO-3G)
      const parts = splitTopLevel(tok, /\//);
      if (parts.length >= 2 && !/^(iop|opt|freq|scrf|pop)\b/i.test(tok)) {
        const mk = parseKeyword(parts[0]);
        out.methodRaw = parts[0]; out.methodName = mk.name; out.methodOptions = mk.options;
        out.basisRaw = parts[1];
        continue;
      }
      const kw = parseKeyword(tok);
      if (!out.methodRaw && isMethodName(kw.name)) { out.methodRaw = tok; out.methodName = kw.name; out.methodOptions = kw.options; continue; }
      if (!out.basisRaw && BASIS_LIKE.test(kw.name) && !kw.value) { out.basisRaw = tok; continue; }
      out.keywords.push(kw);
    }
    if (out.methodName) {
      // CCSD(T), QCISD(T): parantez seçenek değil adın parçası
      if (/^(ccsd|qcisd|uccsd|rccsd)$/.test(out.methodName) && out.methodOptions.t && Object.keys(out.methodOptions).length === 1) {
        out.methodName += '(t)'; out.methodOptions = {};
      }
      const low = out.methodName;
      const mm = /^(ro|r|u)(.+)$/.exec(low);
      // R/U/RO öneki yalnız ad önekten sonra da bir yöntemse ve tam ad kendi başına bir yöntem değilse (rm1 bir yöntemdir)
      if (mm && isMethodName(mm[2]) && !SEMI_IN[low] && !XC_IN[low] && !CORR_IN[low] && !DOUBLE_IN[low] && !TD_IN[low] && !LATER_METHODS[low] && low !== 'rhf' && low !== 'uhf' && low !== 'rohf') {
        out.ref = mm[1]; out.method = mm[2];
      } else out.method = low;
    }
    if (out.basisRaw) out.basis = out.basisRaw.toLowerCase();
    return out;
  }

  function isMethodName(n) {
    const x = String(n).toLowerCase();
    const bare = x.replace(/^(ro|r|u)/, '');
    if ([DOUBLE_IN, TD_IN].some((t) => Object.prototype.hasOwnProperty.call(t, bare)) || bare === 'casscf' || bare === 'cas') return true;
    return x === 'hf' || x === 'rhf' || x === 'uhf' || x === 'rohf' || Object.prototype.hasOwnProperty.call(XC_IN, x) || Object.prototype.hasOwnProperty.call(XC_DISP_IN, x)
      || Object.prototype.hasOwnProperty.call(SEMI_IN, x) || Object.prototype.hasOwnProperty.call(CORR_IN, x) || Object.prototype.hasOwnProperty.call(CORR_IN, x.replace(/^(ro|r|u)/, '')) || Object.prototype.hasOwnProperty.call(LATER_METHODS, x)
      || (/^(r|u|ro)/.test(x) && (Object.prototype.hasOwnProperty.call(XC_IN, x.replace(/^(ro|r|u)/, '')) || x.replace(/^(ro|r|u)/, '') === 'hf'
        || Object.prototype.hasOwnProperty.call(LATER_METHODS, x.replace(/^(ro|r|u)/, ''))));
  }

  const SCF_CONV_IN = { 6: 'loose', 7: 'loose', 8: 'normal', 9: 'normal', 10: 'tight', 11: 'verytight', 12: 'verytight' };
  const GRID_IN = { coarsegrid: 1, coarse: 1, sg1grid: 2, sg1: 2, finegrid: 3, fine: 3, ultrafinegrid: 4, ultrafine: 4, superfinegrid: 6, superfine: 6 };

  const MOD_KIND = { atom: 'X', xyz: 'X', distance: 'B', angle: 'A', dihedral: 'D' };
  /** Kısıtlar → ModRedundant satırları. */
  function modRedundant(list, unsupported) {
    const out = [];
    for (const c of list || []) {
      const at = (c.atoms || []).map((i) => i + 1);
      if (!MOD_KIND[c.type] || !at.length) { unsupported.push({ key: String(c.type), msg: 'Bu kısıt harici girdiye yazılamıyor' }); continue; }
      if (MOD_KIND[c.type] === 'X') for (const i of at) out.push(`X ${i} F`);
      else out.push(`${MOD_KIND[c.type]} ${at.join(' ')}${c.value == null || c.value === '' ? '' : ` ${Number(c.value)}`} F`);
    }
    return out;
  }

  /**
   * Route → kurulum modeli yaması. jobs: bulunan iş türleri (opt, freq, polar, stable, td, nmr, scan, irc, ts …).
   * notes: bilgi (ör. "%nproc yok sayıldı"); unsupported: karşılığı olmayan anahtar kelimeler (girdi denetimi raporu).
   */
  /** Uyarılmış durum seçenekleri: TD/TDA/CIS/EOM-CCSD (NStates, Root, Singlets, Triplets, 50-50). */
  function tdPatch(o, kind, patch) {
    patch.tdKind = kind;
    const n = Number(o.nstates);
    patch.tdStates = Number.isInteger(n) && n > 0 ? Math.min(50, n) : 3; // harici programın öntanımlısı 3
    patch.tdSpin = o['50-50'] ? 'both' : o.triplets ? 'triplet' : 'singlet';
    if (Number(o.root) > 0) patch.tdOptRoot = Number(o.root);
  }
  /** IRC adımı: girdide 0,01 biriminde yazılır. */
  const ircStepIn = (v) => Math.max(0.01, Math.min(0.5, Math.abs(Number(v)) / 100 || 0.1));

  function routeToModel(route) {
    const r = typeof route === 'string' ? parseRoute(route) : route;
    const patch = {};
    const notes = [];
    const unsupported = [];
    const jobs = [];
    const props = new Set();
    const name = r.method;
    if (name) {
      let base = name;
      if (base === 'rhf') { base = 'hf'; patch.ref = 'r'; } else if (base === 'uhf') { base = 'hf'; patch.ref = 'u'; } else if (base === 'rohf') { base = 'hf'; patch.ref = 'ro'; }
      if (r.ref) patch.ref = r.ref;
      patch.disp = 'none'; // dosyada yazmayan düzeltme eklenmez
      if (base === 'hf') patch.method = 'hf';
      else if (TD_IN[base]) { patch.method = 'hf'; jobs.push('td'); tdPatch(r.methodOptions || {}, TD_IN[base], patch); }
      else if (base === 'casscf' || base === 'cas') {
        patch.method = 'hf';
        jobs.push('casscf');
        const m = /\(\s*(\d+)\s*,\s*(\d+)/.exec(r.methodRaw || '');
        if (m) { patch.casKind = 'casscf'; patch.casSelect = 'window'; patch.casNel = Number(m[1]); patch.casNcas = Number(m[2]); patch.casPt2 = false; } else unsupported.push({ key: r.methodRaw, msg: 'Aktif uzay (elektron, orbital) okunamadı' });
        const root = Number((r.methodOptions || {}).nroot);
        if (root > 1) { patch.casRoot = root; patch.casStates = Math.max(root, 1); }
      }
      else if (CORR_IN[base]) patch.method = CORR_IN[base];
      else if (DOUBLE_IN[base]) [patch.method, patch.disp] = DOUBLE_IN[base];
      else if (XC_IN[base]) { patch.method = 'dft'; patch.xc = XC_IN[base]; patch.disp = 'none'; } else if (XC_DISP_IN[base]) { patch.method = 'dft'; [patch.xc, patch.disp] = XC_DISP_IN[base]; } else if (SEMI_IN[base]) {
        patch.method = SEMI_IN[base];
        if (base === 'pddg') notes.push('PDDG yöntemi en yakın karşılığı olan RM1 ile değiştirildi');
      } else if (LATER_METHODS[base]) {
        unsupported.push({ key: r.methodRaw, msg: `${LATER_METHODS[base]} yöntemi henüz Hesap ekranında kurulamıyor` });
        if (/^(sac|zindo)/.test(base)) jobs.push('td');
      }
      else unsupported.push({ key: r.methodRaw, msg: `"${r.methodRaw}" yöntemi tanınmadı` });
    }
    if (r.basis) {
      const b = BASIS_IN[r.basis];
      if (b) patch.basis = b;
      else if (r.basis === 'gen' || r.basis === 'genecp') { /* ek bölümden: gjf.js */ }
      else if (r.basis === 'chkbasis') notes.push('Temel set denetim dosyasından okunur (ChkBasis); kurulumdaki temel set kullanılacak');
      else unsupported.push({ key: r.basisRaw, msg: `"${r.basisRaw}" temel seti listede yok` });
    }
    for (const kw of r.keywords) {
      const o = kw.options;
      switch (kw.name) {
        case 'sp': jobs.push('sp'); break;
        case 'opt': case 'optimize': case 'optimization': {
          if (o.saddle && Number(o.saddle) > 1) unsupported.push({ key: `Opt=Saddle=${o.saddle}`, msg: 'Yalnız birinci dereceden eyer noktaları aranır' });
          if (o.qst2 || o.qst3) {
            jobs.push('neb');
            notes.push('İki uçtan arama tırmanan görüntülü elastik bant ve ardından geçiş durumu iyileştirmesiyle yapılır');
          } else if (o.conical) { jobs.push('td'); patch.tdTarget = 'meci'; } else jobs.push(o.ts || o.saddle ? 'ts' : 'opt');
          if (o.ts || o.saddle) patch.tsHessian = o.calcall || o.recalcfc ? 'each' : 'first';
          else if (o.calcall) { patch.optHessian = 'each'; patch.optHessianEvery = 1; } else if (Number(o.recalcfc) > 0) { patch.optHessian = 'each'; patch.optHessianEvery = Math.min(50, Number(o.recalcfc)); } else if (o.calcfc) patch.optHessian = 'first';
          if (o.loose) patch.convergence = 'loose';
          if (o.tight) patch.convergence = 'tight';
          if (o.verytight) patch.convergence = 'verytight';
          if (o.maxcycles || o.maxcycle) patch.maxcycles = Number(o.maxcycles || o.maxcycle) || undefined;
          if (o.readfc || o.rcfc) notes.push('Başlangıç Hessian\'ı denetim dosyasından okunur (ReadFC); bitmiş bir frekans hesabınız varsa kurulumdaki "Önceki frekans hesabından" seçeneğini kullanın');
          break;
        }
        case 'freq': case 'frequency': case 'frequencies':
          jobs.push('freq');
          if (o.raman) patch.raman = true;
          if (o.noraman) patch.raman = false;
          if (o.vcd) patch.vcd = true;
          if (o.anharmonic || o.vibrot) jobs.push('vpt2');
          if (o.fc || o.ht || o.fcht) {
            jobs.push('vibronic');
            patch.vbHt = !!(o.ht || o.fcht);
            patch.vbModel = 'ah';
            notes.push('Vibronik spektrumun son durumu denetim dosyasından okunur; kurulumda ilk uyarılmış durum seçildi');
          }
          if (o.roa) unsupported.push({ key: 'Freq=ROA', msg: 'Raman optik etkinliği hesaplanmaz' });
          if (o.hinderedrotor) unsupported.push({ key: 'Freq=HinderedRotor', msg: 'Engelli dönme frekans hesabında kendiliğinden yapılmaz; dihedral taraması sonucundan ya da yarı katı rotor (qRRHO) düzeltmesiyle alınır' });
          break;
        case 'polar': jobs.push('polar'); if (o.gamma) patch.polarGamma = true; if (o.optrot) patch.polarRot = true; break;
        case 'stable': jobs.push('stable'); patch.stableFollow = !!o.opt; break;
        case 'td': case 'tda': case 'cis': jobs.push('td'); tdPatch(o, kw.name === 'td' ? 'tddft' : 'tda', patch); break;
        case 'eomccsd': case 'eom-ccsd': jobs.push('td'); patch.method = 'hf'; tdPatch(o, 'eom-ccsd', patch); break;
        case 'nmr':
          jobs.push('nmr');
          patch.nmrJ = o.spinspin || o.mixed ? 'all' : 'none';
          if (o.csgt || o.igaim) notes.push('Perdeleme GIAO yöntemiyle hesaplanır');
          break;
        case 'irc': case 'ircmax':
          jobs.push('irc');
          patch.ircDirection = o.forward && !o.reverse ? 'forward' : o.reverse && !o.forward ? 'backward' : 'both';
          if (Number(o.maxpoints) > 0) patch.ircMaxpoints = Math.max(5, Math.min(500, Number(o.maxpoints)));
          if (o.stepsize) patch.ircStep = ircStepIn(o.stepsize);
          break;
        case 'scan': jobs.push('scan'); patch.scanMode = 'rigid'; break; // koordinatlar Z-matristen: gjf.js
        case 'force': jobs.push('sp'); notes.push('Kuvvet hesabı tek nokta enerji olarak kuruldu (gradyan her hesapta yazılır)'); break;
        case 'volume': props.add('volume'); break;
        case 'empiricaldispersion': {
          const d = String(kw.value || Object.keys(o)[0] || '').toLowerCase();
          if (DISP_IN[d]) patch.disp = DISP_IN[d];
          else unsupported.push({ key: `EmpiricalDispersion=${kw.value || ''}`, msg: 'Bu dispersiyon düzeltmesinin karşılığı yok (D3(0), D3(BJ) ve D4 var)' });
          break;
        }
        case 'scrf': {
          const keys = Object.keys(o);
          let model = 'pcm';
          for (const k of keys) if (Object.prototype.hasOwnProperty.call(SCRF_MODELS, k)) model = SCRF_MODELS[k];
          if (model == null) { unsupported.push({ key: `SCRF=${keys.join(',')}`, msg: 'Bu çözücü modelinin karşılığı yok; IEF-PCM, C-PCM ve SMD var' }); break; }
          const sv = { model, name: 'water', eps: null };
          if (o.solvent) {
            const k = solventKey(o.solvent);
            if (k) sv.name = k;
            else if (/^generic$/i.test(o.solvent)) notes.push('Genel çözücü (Generic): ε ek bölümden okunur');
            else unsupported.push({ key: `Solvent=${o.solvent}`, msg: `"${o.solvent}" çözücüsü listede yok; su seçildi` });
          }
          if (o.read) notes.push('Çözücü ek seçenekleri (SCRF=Read) ek bölümden okunur');
          patch.solvent = sv;
          break;
        }
        case 'pop': case 'population': {
          for (const k of Object.keys(o)) {
            if (k === 'mk' || k === 'merzkollman') props.add('mk');
            else if (k === 'chelpg') props.add('chelpg');
            else if (k === 'hirshfeld' || k === 'cm5') { props.add('hirshfeld'); props.add('cm5'); } else if (k === 'npa' || k === 'nbo' || k === 'nbo6' || k === 'nbo7' || k === 'nboread') { props.add('npa'); props.add('wiberg'); if (k !== 'npa') notes.push('Doğal bağ orbitali analizinin yerine doğal nüfus analizi, Wiberg bağ dereceleri ve bağ/yalın çift analizi kullanılır'); if (k !== 'npa') props.add('ibo'); } else if (k === 'full' || k === 'regular' || k === 'minimal' || k === 'none') { /* orbital çıktısı ayrıntısı */ } else if (k === 'chelp' || k === 'hly' || k === 'aim') unsupported.push({ key: `Pop=${k}`, msg: 'Bu yük şemasının karşılığı yok; MK ve CHelpG var' });
            else if (k === 'readradii' || k === 'atomdipole' || k === 'dipole') { /* ayrıntı */ } else if (k === 'naturalorbitals' || k === 'no' || k === 'nto' || k === 'savenbos' || k === 'savenlmos') unsupported.push({ key: `Pop=${k}`, msg: 'Doğal orbitallerin ayrıca kaydedilmesi henüz desteklenmiyor' });
            else unsupported.push({ key: `Pop=${k}`, msg: 'Bilinmeyen nüfus seçeneği' });
          }
          break;
        }
        case 'scf': {
          const scf = {};
          if (o.tight) scf.conv = 'tight';
          if (o.verytight) scf.conv = 'verytight';
          if (o.conver) scf.conv = SCF_CONV_IN[Number(o.conver)] || 'normal';
          if (o.maxcycle || o.maxcycles) scf.maxcycle = Number(o.maxcycle || o.maxcycles) || undefined;
          if (o.qc || o.xqc || o.yqc) scf.soscf = true;
          if (o.vshift) scf.levelshift = Number(o.vshift) / 1000;
          if (o.fermi) notes.push('Fermi bulanıklaştırması kendi sıcaklığıyla Gelişmiş bölümünden ayarlanır');
          if (o.novaracc || o.nodiis || o.symm || o.nosymm || o.direct || o.incore) { /* hız ayrıntısı */ }
          patch.scf = scf;
          break;
        }
        case 'integral': case 'int': {
          const g = String(o.grid || kw.value || '').toLowerCase();
          if (GRID_IN[g] != null) patch.grid = GRID_IN[g];
          else if (o.ultrafine) patch.grid = 4; else if (o.superfine) patch.grid = 6; else if (o.finegrid || o.fine) patch.grid = 3;
          break;
        }
        case 'guess':
          if (o.mix) patch.guess = 'mix';
          else if (o.huckel) patch.guess = 'huckel';
          else if (o.read || o.check) notes.push('İlk tahmin denetim dosyasından okunur (Guess=Read); kendiliğinden ilk tahmin kullanılacak');
          else if (o.fragment) { jobs.push('bs'); patch.bsStart = 'fragments'; }
          break;
        case 'geom': case 'geometry':
          if (o.check || o.allcheck || o.allchk || o.checkpoint) notes.push('Geometri denetim dosyasından okunur (Geom=Check); dosyada molekül yoksa açık molekül kullanılır');
          break;
        case 'temperature': patch.temperature = Number(kw.value) || 298.15; break;
        case 'pressure': patch.pressure = Number(kw.value) || 1; break;
        case 'field': {
          const m = /^([xyz])([+-])(\d+)$/i.exec(String(kw.value || ''));
          if (m) {
            const v = [0, 0, 0];
            v['xyz'.indexOf(m[1].toLowerCase())] = (m[2] === '-' ? -1 : 1) * Number(m[3]) * 1e-4;
            patch.field = v.map((x) => String(x)).join(' ');
          } else unsupported.push({ key: `Field=${kw.value}`, msg: 'Yalnız X/Y/Z yönünde sabit alan (ör. Field=X+10) okunabiliyor' });
          break;
        }
        case 'symmetry': case 'nosymm': case 'nosymmetry': break;
        case 'iop': unsupported.push({ key: `IOp(${Object.keys(o).join(',')})`, msg: 'İç seçenekler (IOp) yok sayıldı' }); break;
        case 'gfinput': case 'gfprint': case 'test': case 'units': case 'nosym': case 'output': case 'formcheck': case 'punch': break;
        case 'density':
          if (!Object.keys(o).length || o.current || o.scf || o.all || o.mp2 || o.cc) break;
          unsupported.push({ key: `Density=${Object.keys(o).join(',')}`, msg: 'Yoğunluk seçeneği yok sayıldı' });
          break;
        case 'pseudo': case 'gen': case 'genecp': break; // ek bölümden: gjf.js
        case 'extrabasis': unsupported.push({ key: kw.name, msg: 'Ek temel fonksiyonlar okunamıyor; kurulumda "Kendi temel seti" metnini kullanın' }); break;
        case 'counterpoise': jobs.push('bsse'); break; // parçalar atom etiketlerinden: gjf.js
        case 'charge': break; // yükler ek bölümden: gjf.js
        case 'cphf': if (o.rdfreq) notes.push('Dinamik kutuplanabilirlik frekansları ek bölümden okunur'); break;
        default:
          if (BASIS_IN[kw.name]) { patch.basis = BASIS_IN[kw.name]; break; }
          unsupported.push({ key: kw.name, msg: `"${kw.name}" anahtar kelimesi tanınmadı` });
      }
    }
    // İş türü: Opt + Freq → optfreq; tek başına Freq → freq; hiçbiri → sp
    const has = (j) => jobs.includes(j);
    const both = has('opt') && has('freq');
    // Aynı satırdaki iyileştirme bu işlerin kendi seçeneğidir
    if (has('td') && has('opt')) { patch.tdTarget = 'opt'; patch.tdOptRoot = patch.tdOptRoot || 1; }
    if (has('casscf') && has('opt')) patch.casOpt = true;
    if (has('bsse') && has('opt')) patch.bsseOpt = true;
    const main = ['irc', 'neb', 'ts', 'scan', 'vibronic', 'vpt2', 'bsse', 'casscf', 'td', 'nmr'].find(has);
    if (main) {
      patch.jobType = main;
      if (has('freq') && !['ts', 'vpt2', 'vibronic'].includes(main)) notes.push('Frekans adımı bu iş türüyle birlikte kurulmaz; iş bitince sonucundan ayrı bir frekans hesabı başlatın');
      const rest = [];
      if (main !== 'nmr' && has('nmr')) rest.push('NMR');
      if (!['td', 'vibronic'].includes(main) && has('td')) rest.push('TD');
      if (main === 'nmr' && has('opt')) notes.push('NMR verilen geometride hesaplanır; önce iyileştirme gerekiyorsa ayrı bir iş olarak çalıştırın');
      for (const k of rest) unsupported.push({ key: k, msg: 'Tek dosyada iki iş türü birlikte kurulamıyor; bunu ayrı bir hesap olarak başlatın' });
    } else if (both) patch.jobType = 'optfreq';
    else if (has('opt')) patch.jobType = 'opt';
    else if (has('freq')) patch.jobType = 'freq';
    else if (has('polar')) patch.jobType = 'polar';
    else if (has('stable')) patch.jobType = 'stable';
    else if (has('bs')) patch.jobType = 'bs';
    else patch.jobType = 'sp';
    if (has('bs') && patch.jobType !== 'bs') unsupported.push({ key: 'Guess=Fragment', msg: 'Parçadan ilk tahmin yalnız "Kırık simetri (J)" işiyle kullanılır' });
    if (props.size) {
      const D = M3D.CalcData || (typeof require === 'function' ? require('../calc-data.js') : null);
      const base = D ? D.DEFAULT_PROPERTIES : ['mayer', 'multipoles', 'orbital_character'];
      patch.props = [...new Set([...base, ...props])];
    }
    if (patch.scf) {
      for (const k of Object.keys(patch.scf)) if (patch.scf[k] === undefined) delete patch.scf[k];
      if (!Object.keys(patch.scf).length) delete patch.scf;
    }
    for (const k of Object.keys(patch)) if (patch[k] === undefined) delete patch[k];
    return { patch, notes, unsupported, jobs };
  }

  /* ---------- Kurulum modeli → route ---------- */
  /**
   * @param {object} model js/calc-setup.js kurulum modeli
   * @returns {{route:string, sections:string[], notes:string[], unsupported:object[]}}
   */
  function modelToRoute(model, atoms) {
    const m = model || {};
    const words = [];
    const sections = [];
    const notes = [];
    const unsupported = [];
    const ref = m.ref === 'u' ? 'U' : m.ref === 'ro' ? 'RO' : m.ref === 'r' ? 'R' : '';
    let level = '';
    const corr = CORR_OUT[m.method] || null;
    const riCorr = m.method === 'ri-mp2' || m.method === 'scs-mp2';
    const dh = DOUBLE_OUT[m.method] || null;
    const ab = m.method === 'hf' || m.method === 'dft' || !!corr || riCorr || !!dh;
    if (m.method === 'hf') level = `${ref}HF`;
    else if (dh) {
      const x = dh[m.disp || 'none'];
      if (!x) unsupported.push({ key: m.method, msg: 'Bu çift melez fonksiyonelin (seçilen dispersiyonla) harici programda karşılığı yok' });
      level = `${ref}${x || m.method.toUpperCase()}`;
      if (m.corrFc === 'custom') unsupported.push({ key: 'fc', msg: 'Elle verilen donmuş orbital sayısı harici girdiye yazılamıyor' });
    }
    else if (corr || riCorr) {
      if (riCorr) unsupported.push({ key: m.method, msg: `${m.method.toUpperCase()} harici girdiye tek kelimeyle yazılamıyor; MP2 seçin` });
      const fc = m.corrFc === 'none' ? '(Full)' : '';
      level = `${ref}${corr || 'MP2'}${corr === 'CCSD(T)' && fc ? '' : fc}`;
      if (corr === 'CCSD(T)' && fc) level = `${ref}CCSD(T,Full)`;
      if (m.corrFc === 'custom') unsupported.push({ key: 'fc', msg: 'Elle verilen donmuş orbital sayısı harici girdiye yazılamıyor' });
    }
    else if (m.method === 'dft') {
      const x = XC_OUT[m.xc];
      if (!x) unsupported.push({ key: m.xc, msg: `${m.xc} fonksiyonelinin harici programda karşılığı yok` });
      level = `${ref}${x || String(m.xc || '').toUpperCase()}`;
    } else {
      const s = SEMI_OUT[m.method];
      if (!s) unsupported.push({ key: m.method, msg: 'Bu yöntemin harici programda karşılığı yok' });
      level = s || String(m.method || '').toUpperCase();
    }
    if (ab) {
      const b = BASIS_OUT[m.basis];
      if (!b) unsupported.push({ key: m.basis, msg: `${m.basis} temel setinin harici programda yerleşik karşılığı yok` });
      level += `/${b || m.basis}`;
    }
    if (ab && String(m.basisText || '').trim()) unsupported.push({ key: 'basis', msg: 'Kendi temel set metniniz harici girdiye yazılamıyor' });
    if (ab && m.rel === 'x2c') unsupported.push({ key: 'rel', msg: 'X2C Hamiltonyeni harici girdiye yazılamıyor' });
    words.push(level);
    const jt = m.jobType || 'sp';
    const CP = () => M3D.CalcPaths || (typeof require === 'function' ? require('../calc-paths.js') : null);
    const consLines = ['opt', 'optfreq', 'ts', 'scan'].includes(jt) ? modRedundant(m.constraints, unsupported) : [];
    if (jt === 'opt' || jt === 'optfreq' || jt === 'ts' || jt === 'scan' || (jt === 'td' && m.tdTarget === 'opt')) {
      const o = [];
      if (jt === 'ts') o.push('TS', m.tsHessian === 'each' ? 'CalcAll' : 'CalcFC', 'NoEigenTest');
      else if (jt === 'opt' || jt === 'optfreq') {
        if (m.optHessian === 'first') o.push('CalcFC');
        if (m.optHessian === 'each') o.push(Number(m.optHessianEvery) > 1 ? `RecalcFC=${Number(m.optHessianEvery)}` : 'CalcAll');
      }
      if (jt === 'scan') {
        if (m.scanMode === 'rigid') unsupported.push({ key: 'scan', msg: 'Rijit tarama harici girdiye yazılamıyor; gevşek taramayı seçin' });
        for (const c of m.scanCoords || []) {
          const start = c.start === '' || c.start == null ? (atoms && CP() ? CP().measure(atoms, c.type, c.atoms) : NaN) : Number(c.start);
          const n = Math.max(2, Number(c.points) || 10) - 1;
          const k = MOD_KIND[c.type];
          if (!k || !Number.isFinite(start)) { unsupported.push({ key: 'scan', msg: 'Tarama koordinatının başlangıç değeri bilinmiyor' }); continue; }
          consLines.push(`${k} ${c.atoms.map((i) => i + 1).join(' ')} ${start.toFixed(4)} S ${n} ${((Number(c.end) - start) / n).toFixed(6)}`);
        }
      }
      if (consLines.length) { o.push('ModRedundant'); sections.push(consLines.join('\n')); }
      if (m.convergence && m.convergence !== 'normal') o.push(m.convergence === 'verytight' ? 'VeryTight' : m.convergence === 'tight' ? 'Tight' : 'Loose');
      if (m.maxcycles && Number(m.maxcycles) !== 200) o.push(`MaxCycles=${Number(m.maxcycles)}`);
      words.push(o.length > 1 || /=/.test(o[0] || '') ? `Opt=(${o.join(',')})` : o.length ? `Opt=${o[0]}` : 'Opt');
    }
    if (jt === 'freq' || jt === 'optfreq' || jt === 'ts') {
      const o = [m.raman && 'Raman', m.vcd && 'VCD'].filter(Boolean);
      words.push(o.length ? `Freq=${o.length > 1 ? `(${o.join(',')})` : o[0]}` : 'Freq');
    }
    if (jt === 'vpt2') words.push('Opt=Tight', 'Freq=Anharmonic');
    if (jt === 'irc') {
      const o = ['CalcFC', `MaxPoints=${Number(m.ircMaxpoints) || 60}`, `StepSize=${Math.max(1, Math.round((Number(m.ircStep) || 0.1) * 100))}`];
      if (m.ircDirection === 'forward') o.push('Forward');
      if (m.ircDirection === 'backward') o.push('Reverse');
      words.push(`IRC=(${o.join(',')})`);
    }
    if (jt === 'nmr') {
      const j = m.nmrJ && m.nmrJ !== 'none';
      words.push(j ? 'NMR=(GIAO,SpinSpin)' : 'NMR=GIAO');
      if (j && m.nmrJ !== 'all') notes.push('Harici program J eşleşmelerini bütün çekirdekler için hesaplar');
    }
    if (jt === 'td') {
      const kind = m.tdKind || 'auto';
      const o = [`NStates=${Number(m.tdStates) || 10}`];
      if (m.tdSpin === 'triplet') o.push('Triplets');
      if (m.tdSpin === 'both') o.push('50-50');
      if (m.tdTarget === 'opt') o.push(`Root=${Number(m.tdOptRoot) || 1}`);
      if (!['auto', 'tddft', 'tda'].includes(kind)) unsupported.push({ key: kind, msg: 'Bu uyarılmış durum düzeyi harici girdiye yazılamıyor; TDDFT ya da TDA seçin' });
      if (m.tdTarget === 'meci') unsupported.push({ key: 'meci', msg: 'Konik kesişim araması harici girdiye yazılamıyor' });
      if (m.tdSoc) unsupported.push({ key: 'soc', msg: 'Spin–yörünge eşleşmesi harici girdiye yazılamıyor' });
      words.push(`${kind === 'tda' ? 'TDA' : 'TD'}=(${o.join(',')})`);
    }
    if (jt === 'polar') {
      const waves = String(m.polarWaves || '').split(/[;,\s]+/).map(Number).filter((v) => Number.isFinite(v) && v > 0);
      const rot = m.polarRot;
      words.push(rot ? 'Polar=OptRot' : m.polarGamma ? 'Polar=Gamma' : 'Polar');
      if (rot) {
        if (m.polarGamma) unsupported.push({ key: 'gamma', msg: 'Optik dönme ve ikinci hiperkutuplanabilirlik aynı harici girdiye yazılamıyor' });
        const rw = String(m.polarRotWaves || '').split(/[;,\s]+/).map(Number).filter((v) => Number.isFinite(v) && v > 0);
        words.push('CPHF=RdFreq');
        sections.push((rw.length ? rw : [589.3, 578, 546.1, 435.8, 365]).map((w) => `${w}nm`).join(' '));
        if (waves.length) notes.push('Dinamik kutuplanabilirlik optik dönmenin dalga boylarında hesaplanır');
      } else if (waves.length) { words.push('CPHF=RdFreq'); sections.push(waves.map((w) => `${w}nm`).join(' ')); }
    }
    if (jt === 'stable') words.push(m.stableFollow === false ? 'Stable' : 'Stable=Opt');
    // Yazılamayan iş türü sessizce tek nokta hesabına dönüşmesin
    if (!['sp', 'opt', 'optfreq', 'freq', 'polar', 'stable', 'ts', 'irc', 'scan', 'td', 'nmr', 'vpt2'].includes(jt)) unsupported.push({ key: jt, msg: 'Bu iş türü harici program girdisine yazılamıyor' });
    if (ab && m.method === 'dft' && m.disp && m.disp !== 'none') {
      const d = DISP_OUT[m.disp];
      if (d) words.push(`EmpiricalDispersion=${d}`);
      else unsupported.push({ key: m.disp, msg: 'D4 dispersiyonunun harici programda yerleşik karşılığı yok' });
    }
    if (ab && m.method === 'hf' && m.disp && m.disp !== 'none') unsupported.push({ key: m.disp, msg: 'HF için dispersiyon düzeltmesi harici girdiye yazılmadı' });
    const sv = m.solvent;
    if (sv && sv.model && sv.model !== 'none') {
      const mdl = SCRF_OUT[sv.model];
      if (!mdl) unsupported.push({ key: sv.model, msg: 'Bu çözücü modelinin harici programda karşılığı yok' });
      else if (sv.eps != null && sv.eps !== '' && sv.model !== 'smd') {
        words.push(`SCRF=(${mdl},Solvent=Generic,Read)`);
        sections.push(`Eps=${Number(sv.eps)}`);
      } else words.push(`SCRF=(${mdl},Solvent=${solventOut(sv.name || 'water')})`);
    }
    const props = new Set(m.props || []);
    const pop = [];
    if (props.has('mk') || props.has('resp')) pop.push('MK');
    if (props.has('chelpg')) pop.push('ChelpG');
    if (props.has('hirshfeld') || props.has('cm5')) pop.push('Hirshfeld');
    if (props.has('npa') || props.has('wiberg') || props.has('ibo')) pop.push('NBO');
    if (props.has('resp')) notes.push('RESP yükleri harici programdan MK potansiyeliyle ayrıca uydurulmalıdır');
    if (pop.length) words.push(pop.length > 1 ? `Pop=(${pop.join(',')})` : `Pop=${pop[0]}`);
    if (props.has('volume')) words.push('Volume');
    if (ab) {
      const scf = m.scf || {};
      const so = [];
      if (scf.conv === 'tight') so.push('Tight');
      if (scf.conv === 'verytight') so.push('VeryTight');
      if (scf.conv === 'loose') so.push('Conver=6');
      if (scf.maxcycle && Number(scf.maxcycle) !== 128) so.push(`MaxCycle=${Number(scf.maxcycle)}`);
      if (scf.soscf) so.push('XQC');
      if (Number(scf.levelshift) > 0) so.push(`VShift=${Math.round(Number(scf.levelshift) * 1000)}`);
      if (so.length) words.push(so.length > 1 ? `SCF=(${so.join(',')})` : `SCF=${so[0]}`);
      if (m.method === 'dft' && Number(m.grid) >= 4) words.push(`Integral=(Grid=${Number(m.grid) >= 6 ? 'SuperFine' : 'UltraFine'})`);
      if (m.guess === 'mix') words.push('Guess=Mix');
    }
    if (['freq', 'optfreq', 'ts', 'vpt2'].includes(jt)) {
      if (Number(m.temperature) && Math.abs(Number(m.temperature) - 298.15) > 1e-6) words.push(`Temperature=${Number(m.temperature)}`);
      if (Number(m.pressure) && Math.abs(Number(m.pressure) - 1) > 1e-9) words.push(`Pressure=${Number(m.pressure)}`);
    }
    const f = String(m.field || '').trim();
    if (f) {
      const v = f.split(/[\s,;]+/).map(Number);
      const nz = v.map((x, i) => [x, i]).filter(([x]) => Math.abs(x) > 0);
      if (nz.length === 1) {
        const [x, i] = nz[0];
        words.push(`Field=${'XYZ'[i]}${x < 0 ? '-' : '+'}${Math.round(Math.abs(x) * 1e4)}`);
      } else if (nz.length > 1) unsupported.push({ key: 'field', msg: 'Harici girdide yalnız tek eksenli dış alan yazılabiliyor' });
    }
    if (m.method === 'gfn2' || m.method === 'gfn1' || m.method === 'gfnff') notes.push('GFN yöntemlerinin harici programda karşılığı yok');
    return { route: `#P ${words.join(' ')}`, sections, notes, unsupported };
  }

  const api = {
    parseRoute, parseKeyword, splitTopLevel, routeToModel, modelToRoute, solventKey, solventOut, isMethodName,
    XC_IN, XC_OUT, BASIS_IN, BASIS_OUT, SEMI_IN, SEMI_OUT, CORR_IN, CORR_OUT, DOUBLE_IN, DOUBLE_OUT, LATER_METHODS,
  };
  M3D.RouteMap = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
