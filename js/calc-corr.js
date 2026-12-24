/*
 * Yüksek doğruluklu yöntemler: korelasyonlu dalga işlevi (MP2 ailesi, CCSD, CCSD(T)), çok başvurulu hesap (CASCI,
 * CASSCF, NEVPT2), EOM-CCSD iyonlaşma, etkileşim enerjisi (BSSE), bileşik enerji (CBS), kırık simetri (J), göreli
 * Hamiltonyen (X2C) ve kullanıcının kendi temel seti.
 *
 * Kurulum: varsayılanlar, adım seçenekleri, doğrulama, maliyet, form bölümleri. Sonuç: iş türüne göre değişen sekme.
 * Sürücüdeki karşılıkları: engines/corr_eng.py, engines/cas_eng.py, tasks/{casscf,ipea,bsse,composite,bs}.py.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const req = (name, file) => () => M3D[name] || (typeof require === 'function' ? require(file) : null);
  const U = req('QMUnits', './qm-units.js');
  const D = req('CalcData', './calc-data.js');
  const P = req('CalcPaths', './calc-paths.js');
  const SP = req('Spectrum', './spectrum.js');
  const T = (tr, en) => (M3D.I18N && M3D.I18N.lang === 'en' ? en : tr);

  const HARTREE_KCAL = 627.5094740631;
  const KCAL_KJ = 4.184;
  const EH_EV = 27.211386245988;

  const isCorr = (m) => !!(D().METHOD[m] && D().METHOD[m].family === 'corr');
  /** Çift melez fonksiyonel (melez DFT + ölçekli MP2) mi. */
  const isDouble = (m) => !!(D().METHOD[m] && D().METHOD[m].dh);
  const isAb = (m) => m === 'hf' || m === 'dft';
  /** Temel set kullanan yöntem mi (HF, DFT ve korelasyonlu yöntemler). */
  const usesBasis = (m) => isAb(m) || isCorr(m);
  const hasGradient = (m) => !isCorr(m) || D().CORR_GRADIENT.includes(m);

  const MAX_ACTIVE = 16;
  const NBF_LIMIT = { ccsd: 300, 'ccsd(t)': 300 };
  const NBF_LIMIT_MP2 = 1000; // MP2 ve çift melezler
  const NBF_LIMIT_FIT = 450; // uydurmalı bağlı küme (fittedCC)
  const EOM_LIMIT = 250;
  const JOBS = ['casscf', 'ipea', 'bsse', 'composite', 'bs'];
  const NO_PROPS = ['casscf', 'ipea', 'bsse']; // ek özellik listesi almayan adımlar
  const NO_FIELD = ['ipea', 'bsse', 'composite'];
  const GRAD_JOBS = ['opt', 'optfreq', 'freq', 'ts', 'neb', 'irc', 'md'];

  const FROZEN = [{ key: 'auto', label: 'Donmuş çekirdek (önerilir)' }, { key: 'none', label: 'Bütün elektronlar' }, { key: 'custom', label: 'Orbital sayısı ver…' }];
  const RELATIVITY = [
    { key: 'none', label: 'Yok ya da çekirdek potansiyeli' },
    { key: 'x2c', label: 'X2C (bütün elektronlu, skaler)' },
  ];
  const CAS_KINDS = [{ key: 'casscf', label: 'CASSCF (orbitaller iyileştirilir)' }, { key: 'casci', label: 'CASCI (başlangıç orbitalleri sabit)' }];
  const CAS_SELECT = [
    { key: 'window', label: 'HOMO–LUMO çevresi', desc: 'Dolu–boş sınırının çevresindeki orbitaller, elektron ve orbital sayısına göre' },
    { key: 'list', label: 'Orbital listesi', desc: 'Orbital numaralarıyla; bitmiş bir hesabın Orbitaller sekmesinden işaretlenerek de kurulur' },
    { key: 'avas', label: 'Atomik orbital etiketi', desc: 'Seçilen atomik değerlik orbitallerine izdüşümle (ör. Fe 3d); aktif uzayın boyutu kendiliğinden belirlenir' },
    { key: 'pi', label: 'π orbitalleri', desc: 'Düzlemsel moleküllerde ağır atomların düzleme dik p orbitalleri' },
    { key: 'uno', label: 'Doğal orbitaller (UNO)', desc: 'Kısıtsız (U) çözümün kesirli doluluklu doğal orbitalleri' },
  ];
  const SCHEMES = [
    { key: 'dt', label: 'CCSD(T), cc-pVDZ → cc-pVTZ', cards: { dz: 'ccsd(t)', tz: 'ccsd(t)', qz: 'hf' }, desc: 'Küçük ve orta boy moleküller; atomlaşma enerjilerinde birkaç kcal/mol' },
    { key: 'tq', label: 'CCSD(T), cc-pVTZ → cc-pVQZ', cards: { tz: 'ccsd(t)', qz: 'ccsd(t)' }, desc: 'En doğru ve en pahalı; yalnız birkaç ağır atom' },
    { key: 'mp2-d', label: 'MP2 (T,Q) + CCSD(T) farkı, cc-pVDZ', cards: { dz: 'ccsd(t)', tz: 'mp2', qz: 'mp2' }, desc: 'Orta boy moleküller; tepkime ve etkileşim enerjileri' },
    { key: 'mp2-t', label: 'MP2 (T,Q) + CCSD(T) farkı, cc-pVTZ', cards: { tz: 'ccsd(t)', qz: 'mp2' }, desc: 'Fark düzeltmesi daha büyük temel sette' },
  ];
  const SCHEME = Object.fromEntries(SCHEMES.map((s) => [s.key, s]));
  const SECOND_ROW = new Set(['Al', 'Si', 'P', 'S', 'Cl', 'Ar']);
  const BS_START = [
    { key: 'flip', label: 'Yüksek spinli çözümde seçilen atomların spinini çevir' },
    { key: 'fragments', label: 'Parçaların yoğunluklarını ters spinle birleştir' },
  ];
  const LABEL_RE = /^(?:(\d{1,4})\s+)?([A-Z][a-z]?)\s+([1-7])([spdf])([xyz0-9^+-]{0,8})$/;

  /* Kovalent yarıçaplar (Å; Cordero ve ark. 2008), H–Cm. Sürücüdeki geom.COVALENT ile aynı: parça bulma iki yanda eş. */
  const COVALENT = [0.31, 0.28, 1.28, 0.96, 0.84, 0.76, 0.71, 0.66, 0.57, 0.58, 1.66, 1.41, 1.21, 1.11, 1.07, 1.05, 1.02, 1.06, 2.03, 1.76, 1.70,
    1.60, 1.53, 1.39, 1.39, 1.32, 1.26, 1.24, 1.32, 1.22, 1.22, 1.20, 1.19, 1.20, 1.20, 1.16, 2.20, 1.95, 1.90, 1.75, 1.64, 1.54,
    1.47, 1.46, 1.42, 1.39, 1.45, 1.44, 1.42, 1.39, 1.39, 1.38, 1.39, 1.40, 2.44, 2.15, 2.07, 2.04, 2.03, 2.01, 1.99, 1.98, 1.98,
    1.96, 1.94, 1.92, 1.92, 1.89, 1.90, 1.87, 1.87, 1.75, 1.70, 1.62, 1.51, 1.44, 1.41, 1.36, 1.36, 1.32, 1.45, 1.46, 1.48, 1.40,
    1.50, 1.50, 2.60, 2.21, 2.15, 2.06, 2.00, 1.96, 1.90, 1.87, 1.80, 1.69];

  function defaults() {
    return {
      rel: 'none', corrFc: 'auto', corrFcN: 1, basisText: '',
      casKind: 'casscf', casSelect: 'window', casNel: 6, casNcas: 6, casOrbs: '', casAvas: '', casThr: 0.2, casStates: 1, casRoot: 1, casWeights: '', casPt2: true, casOpt: false,
      casStart: null,
      ipN: 5, eaN: 1, ipDelta: true,
      frags: [], bsseOpt: false, bsseRelax: false,
      cbsScheme: 'dt', cbsAug: false, cbsOpt: true, cbsAtoms: true,
      bsStart: 'flip', bsFlip: '', bsHs: null,
    };
  }
  const SETUP_KEYS = Object.keys(defaults());
  /** Yapıya özgü alanlar kullanıcı şablonuna girmez. */
  const STRUCTURE_KEYS = ['basisText', 'casOrbs', 'casStart', 'frags', 'bsFlip', 'bsHs'];
  const NUM = {
    corrFcN: [0, 200, 'Donmuş orbital sayısı'], casNel: [1, 2 * MAX_ACTIVE, 'Aktif elektron sayısı'], casNcas: [1, MAX_ACTIVE, 'Aktif orbital sayısı'], casStates: [1, 20, 'Durum sayısı'],
    casRoot: [1, 20, 'İzlenecek durum'], ipN: [0, 30, 'İyonlaşma enerjisi sayısı'], eaN: [0, 30, 'Elektron ilgisi sayısı'],
  };
  const full = (model) => ({ ...defaults(), ...model });
  const intIn = (v, lo, hi) => v !== '' && v !== null && Number.isInteger(Number(v)) && Number(v) >= lo && Number(v) <= hi;

  /* ---------- Kullanıcının temel set metni ---------- */

  const SHELL_L = { S: 0, P: 1, D: 2, F: 3, G: 4, H: 5, I: 6 };
  const toNum = (s) => Number(String(s).replace(/[dD]/, 'E'));
  const symOf = (s) => { const t = String(s).replace(/^-/, ''); return t ? t[0].toUpperCase() + t.slice(1).toLowerCase() : ''; };

  /**
   * Temel set / ECP metnini tanır ve sayar: {els: {C: {nbf, shells: {S: 3, …}, ecp}}, errors: []}.
   * İki yaygın biçim: "C  S" başlıklı kabuklar (BASIS … END, ECP … END) ve "C 0" başlıklı, **** ile ayrılmış bloklar.
   * Hesapta kullanılan okuma sürücüdedir; burada önizleme, kapsam ve fonksiyon sayısı çıkarılır.
   */
  function parseBasisText(text) {
    const els = {};
    const errors = [];
    const Z = D().Z;
    const lines = String(text || '').replace(/\r/g, '').replace(/\t/g, ' ').split('\n').map((l) => l.trim()).filter((l) => l && !/^[!#]/.test(l));
    if (!lines.length) return { els, errors };
    const get = (el) => (els[el] = els[el] || { nbf: 0, shells: {}, ecp: null });
    const add = (el, type, ncol) => {
      const e = get(el);
      for (const [k, n] of type === 'SP' || type === 'L' ? [['S', 1], ['P', 1]] : [[type, ncol]]) {
        e.shells[k] = (e.shells[k] || 0) + n;
        e.nbf += (2 * SHELL_L[k] + 1) * n;
      }
    };
    const isRow = (l) => l.split(/\s+/).every((t) => /^[+-]?(\d+\.?\d*|\.\d+)([eEdD][+-]?\d+)?$/.test(t));
    const cols = (l) => l.split(/\s+/).length - 1;
    const nw = lines.some((l) => /^(BASIS|ECP|END)\b/i.test(l)) || lines.some((l) => /^[A-Za-z]{1,2}\s+(SP|[SPDFGHI])$/i.test(l));
    const bad = (el) => { if (Z[el]) return false; if (errors.length < 5) errors.push(`"${el}" element simgesi değil`); return true; };
    if (nw) {
      let mode = 'basis';
      let cur = null; // {el, type, rows, ncol}
      const flush = () => { if (cur && !cur.rows && errors.length < 5) errors.push(`${cur.el} ${cur.type} kabuğunda üs ve katsayı yok`); else if (cur) add(cur.el, cur.type, cur.type === 'SP' ? 1 : cur.ncol); cur = null; };
      for (const l of lines) {
        if (/^BASIS\b/i.test(l)) { flush(); mode = 'basis'; continue; }
        if (/^ECP\b/i.test(l)) { flush(); mode = 'ecp'; continue; }
        if (/^END\b/i.test(l)) { flush(); mode = 'basis'; continue; }
        if (mode === 'ecp') {
          const m = /^([A-Za-z]{1,2})\s+nelec\s+(\d+)$/i.exec(l);
          if (m && !bad(symOf(m[1]))) get(symOf(m[1])).ecp = Number(m[2]);
          continue;
        }
        const m = /^([A-Za-z]{1,2})\s+(SP|[SPDFGHI])$/i.exec(l);
        if (m) { flush(); const el = symOf(m[1]); if (!bad(el)) cur = { el, type: m[2].toUpperCase(), rows: 0, ncol: 1 }; continue; }
        if (isRow(l) && cur) { cur.rows += 1; cur.ncol = Math.max(cur.ncol, cols(l)); if (cols(l) < 1 && errors.length < 5) errors.push(`${cur.el} ${cur.type}: katsayı eksik`); if (!(toNum(l.split(/\s+/)[0]) > 0) && errors.length < 5) errors.push(`${cur.el} ${cur.type}: üs sıfırdan büyük olmalı`); continue; }
        if (!isRow(l) && !/^(SPHERICAL|CARTESIAN|PRINT|NOPRINT)/i.test(l) && errors.length < 5) errors.push(`Satır anlaşılmadı: ${l.slice(0, 40)}`);
      }
      flush();
    } else {
      let el = null;
      let left = 0;
      let ecp = false;
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        if (/^\*{2,}$/.test(l)) { el = null; left = 0; continue; }
        const e = /^([A-Za-z]{1,2})-ECP\s+(\d+)\s+(\d+)$/i.exec(l);
        if (e) { ecp = true; if (!bad(symOf(e[1]))) get(symOf(e[1])).ecp = Number(e[3]); continue; }
        const hd = /^-?([A-Za-z]{1,2})\s+0$/.exec(l);
        if (hd) { el = symOf(hd[1]); if (bad(el)) el = null; left = 0; continue; }
        if (ecp) continue;
        const s = /^(SP|[SPDFGHIL])\s+(\d+)(?:\s+[\d.+\-eEdD]+)*$/i.exec(l);
        if (s && el) { if (left > 0 && errors.length < 5) errors.push(`${el}: bir kabukta satır eksik`); left = Number(s[2]); add(el, s[1].toUpperCase(), 1); continue; }
        if (isRow(l) && left > 0) { left -= 1; continue; }
        if (errors.length < 5) errors.push(`Satır anlaşılmadı: ${l.slice(0, 40)}`);
      }
      if (left > 0 && errors.length < 5) errors.push(`${el || ''}: son kabukta satır eksik`.trim());
    }
    if (!Object.keys(els).length && !errors.length) errors.push('Metinde element bulunamadı');
    return { els, errors };
  }
  let btCache = { text: null, out: null };
  const ownBasis = (text) => { if (btCache.text !== text) btCache = { text, out: parseBasisText(text) }; return btCache.out; };

  /**
   * Modelin temel seti moleküle göre: {missing: [element], nbf|null, ecp: bool, own: [element]}. Kullanıcı metnindeki elementler
   * adlı setin yerine geçer.
   */
  function basisInfo(model, syms) {
    const key = String(model.basis || '').toLowerCase();
    const els = String(model.basisText || '').trim() ? ownBasis(model.basisText).els : {};
    const own = [...new Set(syms)].filter((s) => els[s] && els[s].nbf);
    const rest = syms.filter((s) => !own.includes(s));
    const missing = rest.length ? D().basisMissing(key, rest) : [];
    let nbf = missing.length ? null : rest.length ? D().basisFunctions(key, rest) : 0;
    if (nbf != null) for (const s of syms) if (own.includes(s)) nbf += els[s].nbf;
    const ecp = (rest.length ? D().basisHasEcp(key, rest) : false) || Object.keys(els).some((s) => els[s].ecp && syms.includes(s));
    return { missing, nbf, ecp, own };
  }

  /* ---------- Parçalar ---------- */

  /** Kovalent bağlarla bağlı atom kümeleri (0'dan numaralı). */
  function components(atoms, scale = 1.25) {
    const n = atoms.length;
    const Z = D().Z;
    const r = atoms.map((a) => COVALENT[(Z[a[0]] || 0) - 1] || 1.7);
    const left = new Set(atoms.map((_, i) => i));
    const out = [];
    for (let s = 0; s < n; s++) {
      if (!left.has(s)) continue;
      left.delete(s);
      const q = [s];
      const comp = [];
      while (q.length) {
        const i = q.pop();
        comp.push(i);
        for (const j of [...left]) {
          if (Math.hypot(atoms[i][1] - atoms[j][1], atoms[i][2] - atoms[j][2], atoms[i][3] - atoms[j][3]) < scale * (r[i] + r[j])) { left.delete(j); q.push(j); }
        }
      }
      out.push(comp.sort((a, b) => a - b));
    }
    return out;
  }
  /** [0,1,2,5] → "1-3, 6" */
  function rangeText(list) {
    const s = [...new Set(list)].sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < s.length;) {
      let j = i;
      while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
      out.push(j === i ? String(s[i] + 1) : j === i + 1 ? `${s[i] + 1}, ${s[j] + 1}` : `${s[i] + 1}-${s[j] + 1}`);
      i = j + 1;
    }
    return out.join(', ');
  }
  const elCount = (atoms, idx) => idx.reduce((t, i) => t + (D().Z[atoms[i][0]] || 0), 0);
  function formulaOf(atoms, idx) {
    const c = {};
    for (const i of idx) c[atoms[i][0]] = (c[atoms[i][0]] || 0) + 1;
    const k = Object.keys(c);
    const ord = c.C ? ['C', ...(c.H ? ['H'] : []), ...k.filter((x) => x !== 'C' && x !== 'H').sort()] : k.sort();
    return ord.map((x) => x + (c[x] > 1 ? c[x] : '')).join('');
  }
  /** Formdaki parçalar (ya da boşsa kendiliğinden bulunanlar): {list: [{atoms (0'dan), charge, mult, flip}], errors, auto}. */
  function fragmentsOf(model, mol) {
    const atoms = (mol && mol.atoms) || [];
    const rows = Array.isArray(model.frags) ? model.frags : [];
    const errors = [];
    if (!rows.length) {
      const list = atoms.length ? components(atoms).map((c) => ({ atoms: c, charge: 0, mult: elCount(atoms, c) % 2 ? 2 : 1, flip: false })) : [];
      if (list.length === 1) errors.push('Molekül tek parça görünüyor; parçaları atom numaralarıyla tanımlayın');
      return { list, errors, auto: true };
    }
    const used = new Set();
    const list = rows.map((f, k) => {
      const p = P().parseAtoms(f.atoms, atoms.length);
      if (p.error) errors.push(`${k + 1}. parça: ${p.error}`);
      const dup = p.atoms.find((i) => used.has(i));
      if (dup != null) errors.push(`${dup + 1}. atom birden çok parçada`);
      p.atoms.forEach((i) => used.add(i));
      const charge = Number(f.charge) || 0;
      const mult = Number(f.mult) || 1;
      if (!p.error && p.atoms.length) {
        const ne = elCount(atoms, p.atoms) - charge;
        if (ne < 0 || mult - 1 > ne || (ne - (mult - 1)) % 2) errors.push(`${k + 1}. parça: ${ne} elektronla ${mult} çokluğu olmaz`);
      }
      return { atoms: p.atoms.slice().sort((a, b) => a - b), charge, mult, flip: !!f.flip };
    });
    if (!errors.length) {
      if (list.length < 2) errors.push('En az iki parça gerekir');
      const rest = atoms.map((_, i) => i).filter((i) => !used.has(i));
      if (rest.length) errors.push(`Hiçbir parçada olmayan atomlar: ${rangeText(rest)}`);
      const q = list.reduce((t, f) => t + f.charge, 0);
      if (q !== (Number(model.charge) || 0)) errors.push(`Parça yüklerinin toplamı (${q}) molekülün yüküne (${Number(model.charge) || 0}) eşit değil`);
    }
    return { list, errors, auto: false };
  }

  /* ---------- Aktif uzay ---------- */

  function comb(n, k) {
    if (k < 0 || k > n) return 0;
    let r = 1;
    for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
    return Math.round(r);
  }
  const determinants = (ncas, nel, mult) => {
    const s = (Number(mult) || 1) - 1;
    if ((nel + s) % 2) return 0;
    const na = (nel + s) / 2;
    return comb(ncas, na) * comb(ncas, nel - na);
  };
  /** Toplam spini verilen durumların sayısı (Weyl formülü): istenebilecek en çok kök. */
  function spinStates(ncas, nel, mult) {
    const s = (Number(mult) || 1) - 1;
    if ((nel - s) % 2 || nel < s) return 0;
    const a = (nel - s) / 2;
    const b = (nel + s) / 2;
    return b > ncas ? 0 : Math.round(((s + 1) * comb(ncas + 1, a) * comb(ncas + 1, b + 1)) / (ncas + 1));
  }
  /** Orbital listesi "5-8, 10" → 1'den numaralar. */
  function parseOrbitals(text) {
    const p = P().parseAtoms(text, null);
    return { list: p.atoms.map((i) => i + 1).sort((a, b) => a - b), error: p.error ? p.error.replace('Atom numarası girilmedi', 'Orbital numarası girilmedi').replace('atom numarası değil', 'orbital numarası değil').replace('. atom iki', '. orbital iki') : null };
  }
  /** "Fe 3d, 2 N 2p" → ["Fe 3d", "2 N 2p"]; yazım hataları ve molekülde olmayan elementler. */
  function parseLabels(text, atoms) {
    const list = String(text || '').split(/[,;\n]+/).map((t) => t.trim().replace(/\s+/g, ' ')).filter(Boolean);
    const errors = [];
    if (!list.length) errors.push('Atomik orbital etiketi yazın (ör. Fe 3d)');
    for (const t of list) {
      const m = LABEL_RE.exec(t);
      if (!m) { errors.push(`"${t}" anlaşılmadı (ör. "Fe 3d", "N 2p", "3 O 2pz")`); continue; }
      if (atoms && atoms.length) {
        if (m[1] && (!atoms[Number(m[1]) - 1] || atoms[Number(m[1]) - 1][0] !== m[2])) errors.push(`${m[1]}. atom ${m[2]} değil`);
        else if (!atoms.some((a) => a[0] === m[2])) errors.push(`Molekülde ${m[2]} yok`);
      }
    }
    return { list, errors };
  }
  function parseWeights(text, n) {
    const t = String(text || '').trim();
    if (!t) return { list: null, error: null };
    let toks = t.split(/\s*;\s*|\s+/).filter(Boolean).map((x) => x.replace(/,$/, ''));
    if (toks.length === 1) toks = t.split(',').filter((x) => x.trim());
    const v = toks.map((x) => Number(x.trim().replace(',', '.')));
    if (v.some((x) => !Number.isFinite(x) || x < 0) || !v.some((x) => x > 0)) return { list: null, error: 'Durum ağırlıkları negatif olmayan sayılar olmalı (ör. 1 1 2)' };
    if (v.length !== n) return { list: null, error: `Durum ağırlıkları ${n} sayı olmalı (${v.length} girildi)` };
    return { list: v, error: null };
  }
  /** Aktif uzayın bilinen boyutu: {nel, ncas} ya da null (izdüşümle belirlenecekse). */
  function activeSize(m) {
    if (m.casSelect === 'window') return { nel: Number(m.casNel), ncas: Number(m.casNcas) };
    if (m.casSelect === 'list') { const o = parseOrbitals(m.casOrbs); return o.error ? null : { nel: Number(m.casNel), ncas: o.list.length }; }
    return null;
  }

  /* ---------- Sürücü seçenekleri ---------- */

  /** Yöntem düzeyine eklenen alanlar: donmuş çekirdek, göreli Hamiltonyen, kullanıcı temel seti. */
  /** Bağlı küme enerjisi uydurmalı integrallerle, hızlı yoldan mı (sürücüde corr_eng._fast_ccsd ile aynı koşullar). */
  function fittedCC(m, basis = m.basis) {
    return /^ccsd/.test(String(m.method)) && !(Number(m.mult) > 1) && m.ref !== 'u' && m.df !== false && m.rel !== 'x2c' && m.corrFc !== 'none' && m.jobType !== 'ipea'
      && !GRAD_JOBS.includes(m.jobType) && !/^(aug-)?cc-p(vqz|v\(q|wcv)/.test(String(basis).toLowerCase());
  }

  /** Donmuş çekirdek dışında kalan elektron çifti sayısı; molekül yoksa null. */
  function activePairs(m, mol) {
    const atoms = (mol && mol.atoms) || [];
    if (!atoms.length) return null;
    const core = (z) => (z <= 2 ? 0 : z <= 10 ? 1 : z <= 18 ? 5 : z <= 36 ? 9 : z <= 54 ? 18 : 27);
    const ne = elCount(atoms, atoms.map((_, i) => i)) - (Number(m.charge) || 0);
    const fc = m.corrFc === 'none' ? 0 : m.corrFc === 'custom' ? Number(m.corrFcN) || 0 : atoms.reduce((t, a) => t + core(D().Z[a[0]] || 0), 0);
    return Math.max(1, ne / 2 - fc);
  }

  function levelExtras(model) {
    const m = full(model);
    const lv = {};
    if (isCorr(m.method) || m.jobType === 'ipea') lv.fc = m.corrFc === 'none' ? 0 : m.corrFc === 'custom' ? Math.max(0, Math.round(Number(m.corrFcN) || 0)) : 'auto';
    if (m.rel === 'x2c') lv.rel = 'x2c';
    if (/^ccsd/.test(String(m.method)) && m.df === false) lv.exact = true; // korelasyon integralleri de uydurulmaz
    if (String(m.basisText || '').trim()) lv.basis_text = String(m.basisText);
    return lv;
  }

  function fragSpec(m, mol, withFlip) {
    const f = fragmentsOf(m, mol);
    if (f.auto && !withFlip) return null;
    return f.list.map((x, k) => ({ atoms: x.atoms.map((i) => i + 1), charge: x.charge, mult: x.mult, ...(withFlip ? { flip: f.auto ? k > 0 : x.flip } : {}) }));
  }

  function stepOptions(model, type, mol) {
    const m = full(model);
    const o = {};
    const conv = () => { o.convergence = m.convergence || 'normal'; o.maxcycles = Math.max(1, Math.min(2000, Math.round(Number(m.maxcycles) || 200))); };
    if (type === 'casscf') {
      o.kind = m.casKind === 'casci' ? 'casci' : 'casscf';
      o.select = m.casSelect;
      if (m.casSelect === 'window') { o.ncas = Number(m.casNcas); o.nelecas = Number(m.casNel); }
      if (m.casSelect === 'list') { o.orbitals = parseOrbitals(m.casOrbs).list; o.nelecas = Number(m.casNel); }
      if (m.casSelect === 'avas') { o.avas = parseLabels(m.casAvas).list; }
      if (m.casSelect === 'avas' || m.casSelect === 'pi') o.avas_threshold = Number(m.casThr) || 0.2;
      o.nstates = Number(m.casStates) || 1;
      if (o.nstates > 1) {
        o.root = Math.min(o.nstates, Number(m.casRoot) || 1);
        const w = parseWeights(m.casWeights, o.nstates);
        if (w.list) o.weights = w.list;
      }
      if (m.casPt2) o.nevpt2 = true;
      if (m.casOpt) { o.optimize = true; conv(); }
      if (m.casStart && m.casStart.id && m.casSelect !== 'uno') o.start = 'start.h5';
    } else if (type === 'ipea') {
      o.nip = Number(m.ipN);
      o.nea = Number(m.eaN);
      if (m.ipDelta === false) o.delta = false;
    } else if (type === 'bsse') {
      const f = fragSpec(m, mol, false);
      if (f) o.fragments = f;
      if (m.bsseOpt) { o.optimize = true; conv(); }
      if (m.bsseRelax) o.relax = true;
    } else if (type === 'composite') {
      o.scheme = SCHEME[m.cbsScheme] ? m.cbsScheme : 'dt';
      if (m.cbsAug) o.aug = true;
      o.optimize = m.cbsOpt !== false;
      if (m.cbsOpt !== false) o.convergence = m.convergence || 'tight';
      if (m.cbsAtoms === false) o.atomization = false;
    } else if (type === 'bs') {
      o.start = m.bsStart === 'fragments' ? 'fragments' : 'flip';
      if (o.start === 'flip') o.flip = P().parseAtoms(m.bsFlip, mol ? mol.atoms.length : null).atoms.map((i) => i + 1).sort((a, b) => a - b);
      else o.fragments = fragSpec(m, mol, true);
      if (m.bsHs != null && m.bsHs !== '') o.hs_mult = Number(m.bsHs);
    }
    return o;
  }

  /* ---------- Doğrulama ---------- */

  function validate(model, mol, nbf = null) {
    const errors = [];
    const warnings = [];
    const m = full(model);
    const d = D();
    const job = d.JOB[m.jobType];
    const lab = (d.METHOD[m.method] || {}).label || m.method;
    const err = (code, msg, fix) => errors.push({ code, msg, ...(fix ? { fix } : {}) });
    const warn = (code, msg) => warnings.push({ code, msg });
    const atoms = (mol && mol.atoms) || [];
    const syms = atoms.map((a) => a[0]);
    const corr = isCorr(m.method);
    if (job && job.needs && !job.needs.includes(m.method)) {
      const fix = job.needs.includes('ccsd') && !job.needs.includes('hf') ? 'ccsd' : m.jobType === 'casscf' ? 'hf' : 'dft';
      err('E_UNSUP', `${job.label} şu yöntemlerle yapılır: ${job.needs.map((k) => d.METHOD[k].label).join(', ')}`, { method: fix });
      return { errors, warnings };
    }
    if (corr) {
      const wantsGrad = GRAD_JOBS.includes(m.jobType) || (m.jobType === 'scan' && m.scanMode !== 'rigid') || (m.jobType === 'sp' && m.forces);
      if (wantsGrad && hasGradient(m.method) && m.solvent && m.solvent.model && m.solvent.model !== 'none') err('E_UNSUP', `${lab} kuvvetleri örtük çözücüde hesaplanmaz; geometriyi gaz fazında ya da DFT ile iyileştirin`, { solvent: { model: 'none' } });
      if (GRAD_JOBS.includes(m.jobType) || (m.jobType === 'scan' && m.scanMode !== 'rigid') || (m.jobType === 'bsse' && (m.bsseOpt || m.bsseRelax))) {
        if (isDouble(m.method)) err('E_UNSUP', `${lab} ile atomlara etkiyen kuvvetler hesaplanmaz; geometriyi DFT ile iyileştirip bu yöntemle tek nokta yapın`, { method: 'dft' });
        else if (!hasGradient(m.method)) err('E_UNSUP', `${lab} ile atomlara etkiyen kuvvetler hesaplanmaz; bu iş için MP2 seçin ya da MP2 geometrisinde tek nokta yapın`, { method: 'mp2' });
        else if (m.method !== 'mp2' && atoms.length > 6) warn('W_SIZE', `${lab} gradyanları her adımda yeniden çözülür; ${atoms.length} atomda çok uzun sürebilir`);
      }
      if (m.jobType === 'conformers') err('E_UNSUP', 'Konformer araması korelasyonlu yöntemlerle yapılmaz; bulunan konformerlerin geometrisinde tek nokta hesaplayın', { method: 'gfn2' });
      if (m.jobType === 'sp' && m.forces && !hasGradient(m.method)) err('E_UNSUP', `${lab} ile atomlara etkiyen kuvvetler hesaplanmaz`, { forces: false });
      if (m.ref === 'ro') err('E_UNSUP', `${lab} kısıtlı açık kabuk (RO) referansla hesaplanmaz`, { ref: 'u' });
      if (m.scf && Number(m.scf.smearing) > 0) err('E_UNSUP', 'Korelasyonlu yöntemler Fermi bulanıklaştırmasıyla kullanılamaz', { scf: { ...m.scf, smearing: 0 } });
      if (String(m.field || '').trim()) warn('W_FIELD', 'Dış elektrik alanı korelasyonlu yöntemlerde uygulanmaz');
      const lim = fittedCC(m) ? NBF_LIMIT_FIT : NBF_LIMIT[m.method] || NBF_LIMIT_MP2;
      if (nbf != null && nbf > lim) err('E_UNSUP', `${lab} en çok ${lim} temel fonksiyonla hesaplanır (bu molekülde ${nbf}); daha küçük bir temel set ya da ${m.method.startsWith('ccsd') ? 'RI-MP2' : 'DFT'} seçin`, { method: m.method.startsWith('ccsd') ? 'ri-mp2' : 'dft' });
      else if (nbf != null && m.method.startsWith('ccsd') && corrSeconds(m.method, nbf, { open: Number(m.mult) > 1, pairs: activePairs(m, mol), fitted: fittedCC(m) }) > 3600) warn('W_SIZE', `${lab} ${nbf} temel fonksiyonla saatler sürebilir ve çok bellek kullanabilir`);
      if (m.corrFc === 'custom' && !intIn(m.corrFcN, 0, 200)) err('E_INPUT', 'Donmuş orbital sayısı 0–200 aralığında tam sayı olmalı');
      if (m.corrFc === 'none' && !/cv/.test(String(m.basis)) && syms.some((s) => d.Z[s] > 2)) warn('W_CORE', 'Çekirdek elektronlarının korelasyonu için cc-pwCVDZ ya da cc-pwCVTZ gibi bir temel set gerekir');
      if (/^(sto-3g|3-21g)$/.test(String(m.basis))) warn('W_BASIS', 'Korelasyon enerjisi bu temel sette çok eksik kalır; en az cc-pVDZ ya da def2-SVP, tercihen üçlü değerlik önerilir');
    }
    // Göreli Hamiltonyen
    if (usesBasis(m.method) && m.rel === 'x2c') {
      const info = m.basis ? basisInfo(m, syms) : null;
      if (info && info.ecp) err('E_BASIS', 'X2C bütün elektronlu bir temel set ister; seçilen set ağır elementlerde çekirdek potansiyeli kullanıyor', { basis: 'x2c-svpall' });
      if (m.jobType === 'composite') err('E_UNSUP', 'Bileşik enerji tarifi göreli olmayan Hamiltonyenle tanımlıdır', { rel: 'none' });
      if (['nmr', 'epr'].includes(m.jobType)) err('E_UNSUP', 'NMR ve EPR hesapları X2C ile yapılmaz', { rel: 'none' });
    } else if (usesBasis(m.method) && /^x2c-/.test(String(m.basis)) && m.jobType !== 'composite') {
      warn('W_X2C', 'Bu temel set X2C Hamiltonyeni için tasarlanmıştır; Gelişmiş bölümünden X2C\'yi açın');
    }
    // Kullanıcı temel seti
    if (usesBasis(m.method) && String(m.basisText || '').trim()) {
      const p = ownBasis(m.basisText);
      for (const e of p.errors.slice(0, 3)) err('E_BASIS', `Kendi temel setiniz: ${e}`);
      const extra = Object.keys(p.els).filter((s) => !syms.includes(s));
      if (!p.errors.length && atoms.length && extra.length === Object.keys(p.els).length) warn('W_BASIS', 'Kendi temel setinizdeki elementlerin hiçbiri molekülde yok');
      if (m.jobType === 'composite') err('E_UNSUP', 'Bileşik enerji tarifi kendi temel setlerini kullanır; kendi metninizi kaldırın', { basisText: '' });
    }
    const solv = m.solvent && m.solvent.model && m.solvent.model !== 'none';
    if (solv && ['ipea', 'bsse', 'composite'].includes(m.jobType)) err('E_UNSUP', `${job.label} gaz fazında hesaplanır`, { solvent: { model: 'none' } });

    if (NO_FIELD.includes(m.jobType) && !corr && String(m.field || '').trim()) err('E_UNSUP', `${job.label} dış elektrik alanında hesaplanmaz`, { field: '' });

    if (m.jobType === 'casscf') validateCas(m, atoms, err, warn, nbf);
    if (m.jobType === 'ipea') {
      for (const k of ['ipN', 'eaN']) if (!intIn(m[k], NUM[k][0], NUM[k][1])) err('E_INPUT', `${NUM[k][2]} ${NUM[k][0]}–${NUM[k][1]} aralığında tam sayı olmalı`);
      if (!(Number(m.ipN) + Number(m.eaN) > 0)) err('E_INPUT', 'En az bir iyonlaşma enerjisi ya da elektron ilgisi isteyin', { ipN: 5 });
      if (nbf != null && nbf > EOM_LIMIT) err('E_UNSUP', `EOM-CCSD en çok ${EOM_LIMIT} temel fonksiyonla hesaplanır (bu molekülde ${nbf}); daha küçük bir temel set seçin`);
      if (Number(m.eaN) > 0 && !/(^aug-|\+|svpd|tzvpd|qzvpd)/.test(String(m.basis))) warn('W_EA_BASIS', 'Elektron ilgisi için yayınık fonksiyonlu bir temel set (ör. aug-cc-pVDZ) gerekir');
    }
    if (m.jobType === 'bsse') {
      const f = fragmentsOf(m, mol);
      for (const e of f.errors.slice(0, 3)) err('E_INPUT', `Parçalar: ${e}`);
      if (!f.errors.length && f.auto && (Number(m.charge) || 0) !== 0) err('E_INPUT', 'Yüklü sistemde parçaların yüklerini tek tek verin');
      if (m.ref === 'r' && f.list.some((x) => x.mult > 1)) err('E_MULT', 'Açık kabuklu parça kısıtlı (R) referansla hesaplanamaz', { ref: 'auto' });
      if (m.method === 'dft' && m.disp === 'none' && !(d.FUNCTIONAL[m.xc] || {}).builtin) warn('W_DISP', 'Dispersiyonsuz DFT zayıf etkileşimleri eksik verir; D3(BJ) ya da D4 önerilir');
    }
    if (m.jobType === 'composite') {
      if (!SCHEME[m.cbsScheme]) err('E_INPUT', 'Bileşik tarif seçilmedi', { cbsScheme: 'dt' });
      const steps = compositeBasis(m, syms);
      const miss = [...new Set(steps.flatMap((s) => s.missing))];
      if (miss.length) err('E_BASIS', `Korelasyon tutarlı temel setler şu elementleri içermiyor: ${miss.join(', ')}`);
      const ccLim = (s) => (fittedCC({ ...m, method: s.method }, s.basis) ? NBF_LIMIT_FIT : NBF_LIMIT['ccsd(t)']);
      const cc = steps.find((s) => s.method === 'ccsd(t)' && s.nbf > ccLim(s));
      if (cc) err('E_UNSUP', `Bu tarifte CCSD(T) adımı ${cc.nbf} temel fonksiyon ister (en çok ${ccLim(cc)}); MP2 tabanlı tarifi seçin`, m.cbsScheme !== 'mp2-d' ? { cbsScheme: 'mp2-d' } : null);
      const mp = steps.find((s) => s.method !== 'ccsd(t)' && s.nbf > NBF_LIMIT_MP2);
      if (mp) err('E_UNSUP', `Bu tarif ${mp.nbf} temel fonksiyonlu bir adım gerektirir (en çok ${NBF_LIMIT_MP2})`);
      if (m.cbsAtoms !== false && (Number(m.charge) || 0) !== 0) warn('W_CBS_ATOM', 'Oluşum entalpisi yalnız yüksüz moleküllerde verilir');
      else if (m.cbsAtoms !== false && syms.some((s) => d.Z[s] > 18)) warn('W_CBS_ATOM', 'Oluşum entalpisi H–Ar elementleri için verilir');
      if (m.cbsOpt === false) warn('W_FREQ_GEOM', 'Geometri iyileştirilmeden kullanılacak; yapı bu düzeyde bir minimum olmalı');
    }
    if (m.jobType === 'bs') {
      if (m.ref === 'r' || m.ref === 'ro') err('E_MULT', 'Kırık simetri çözümü kısıtsız (U) referans gerektirir', { ref: 'auto' });
      const mult = Number(m.mult) || 1;
      const hs = m.bsHs == null || m.bsHs === '' ? mult + 2 : Number(m.bsHs);
      if (!Number.isInteger(hs) || hs <= mult || (hs - mult) % 2) err('E_INPUT', `Yüksek spin çokluğu ${mult} değerinden çift sayı kadar büyük olmalı (ör. ${mult + 2})`, { bsHs: null });
      if (m.bsStart === 'fragments') {
        const f = fragmentsOf(m, mol);
        for (const e of f.errors.slice(0, 3)) err('E_INPUT', `Parçalar: ${e}`);
        if (!f.errors.length) {
          const ms = f.list.reduce((t, x, k) => t + ((f.auto ? k > 0 : x.flip) ? -1 : 1) * (x.mult - 1), 0);
          if (ms !== mult - 1) err('E_INPUT', `Parça spinlerinin toplamı molekülün çokluğuyla (${mult}) uyuşmuyor: parça çokluklarını ve ters spinli parçayı denetleyin`);
        }
      } else {
        const p = P().parseAtoms(m.bsFlip, atoms.length);
        if (p.error) err('E_INPUT', `Spini çevrilecek atomlar: ${p.error}`);
        else if (atoms.length && p.atoms.length >= atoms.length) err('E_INPUT', 'Spini çevrilecek atomlar molekülün tamamı olamaz');
      }
    }
    return { errors, warnings };
  }

  function validateCas(m, atoms, err, warn, nbf) {
    const need = [...(m.casSelect === 'window' ? ['casNel', 'casNcas'] : m.casSelect === 'list' ? ['casNel'] : []), 'casStates', ...(Number(m.casStates) > 1 ? ['casRoot'] : [])];
    for (const k of need) if (!intIn(m[k], NUM[k][0], NUM[k][1])) err('E_INPUT', `${NUM[k][2]} ${NUM[k][0]}–${NUM[k][1]} aralığında tam sayı olmalı`);
    if (Number(m.casStates) > 1 && Number(m.casRoot) > Number(m.casStates)) err('E_INPUT', 'İzlenecek durum, durum sayısından büyük olamaz', { casRoot: 1 });
    if (m.scf && Number(m.scf.smearing) > 0) err('E_UNSUP', 'Çok başvurulu yöntemler Fermi bulanıklaştırmasıyla kullanılamaz', { scf: { ...m.scf, smearing: 0 } });
    if (m.casSelect === 'uno' && m.ref !== 'u') err('E_INPUT', 'Doğal orbitallerden seçim kısıtsız (U) referans gerektirir', { ref: 'u' });
    if (m.casSelect === 'list' && m.ref === 'u') err('E_INPUT', 'Orbital listesi kısıtlı (R ya da RO) referans gerektirir', { ref: 'auto' });
    if (m.casSelect === 'list') {
      const o = parseOrbitals(m.casOrbs);
      if (o.error) err('E_INPUT', `Aktif orbitaller: ${o.error}`);
      else if (o.list.length > MAX_ACTIVE) err('E_INPUT', `Aktif uzay en çok ${MAX_ACTIVE} orbital olabilir (${o.list.length} seçildi)`);
      else if (nbf != null && o.list.some((i) => i > nbf)) err('E_INPUT', `Bu temel sette ${nbf} orbital var`);
      if (!(m.casStart && m.casStart.id)) warn('W_CAS_LIST', 'Orbital numaraları bu hesabın başlangıç SCF çözümüne göredir; sıralama farklı olabilir. Emin olmak için bitmiş bir hesabın Orbitaller sekmesinden seçin');
    }
    if (m.casSelect === 'avas') for (const e of parseLabels(m.casAvas, atoms).errors.slice(0, 2)) err('E_INPUT', `Atomik orbitaller: ${e}`);
    if ((m.casSelect === 'avas' || m.casSelect === 'pi') && !(Number(m.casThr) >= 0.01 && Number(m.casThr) <= 0.95)) err('E_INPUT', 'İzdüşüm eşiği 0,01–0,95 aralığında olmalı', { casThr: 0.2 });
    if (m.casStart && m.casStart.id && m.casStart.formula && atoms.length && m.casStart.formula !== formulaOf(atoms, atoms.map((_, i) => i))) err('E_INPUT', 'Başlangıç orbitalleri başka bir moleküle ait', { casStart: null });
    if (m.casStart && m.casStart.id && m.casStart.basis && m.casStart.basis !== String(m.basis).toLowerCase()) err('E_INPUT', 'Başlangıç orbitalleri başka bir temel sette; aynı temel seti seçin', { basis: m.casStart.basis });
    const w = parseWeights(m.casWeights, Number(m.casStates) || 1);
    if (Number(m.casStates) > 1 && w.error) err('E_INPUT', w.error, { casWeights: '' });
    const a = activeSize(m);
    if (a && a.ncas >= 1 && a.nel >= 1) {
      const s = (Number(m.mult) || 1) - 1;
      if (a.nel > 2 * a.ncas - s || a.nel < s || (a.nel - s) % 2) err('E_INPUT', `${a.ncas} orbitalde ${a.nel} elektron, ${s + 1} çokluğuyla bağdaşmıyor`);
      else if (a.nel === 2 * a.ncas) err('E_INPUT', 'Aktif uzayda boş orbital yok; en az bir boş orbital ekleyin');
      else {
        const nd = determinants(a.ncas, a.nel, m.mult);
        const ns = spinStates(a.ncas, a.nel, m.mult);
        if (Number(m.casStates) > ns) err('E_INPUT', `Bu aktif uzayda ${s + 1} çokluğunda en çok ${ns} durum var`, { casStates: ns });
        if (nd > 5e6) warn('W_SIZE', `(${a.nel},${a.ncas}) aktif uzayında ${nd.toLocaleString('tr-TR')} determinant var; hesap uzun sürer ve çok bellek ister`);
        if (m.casPt2 && a.ncas > 12) warn('W_SIZE', 'NEVPT2, 12 orbitalden büyük aktif uzayda çok bellek ister');
      }
    }
    if (m.casOpt && m.solvent && m.solvent.model && m.solvent.model !== 'none') err('E_UNSUP', 'CASSCF geometri iyileştirmesi gaz fazında yapılır', { casOpt: false });
    if (m.casOpt && m.casKind === 'casci') err('E_UNSUP', 'Geometri iyileştirme CASSCF gerektirir', { casKind: 'casscf' });
    if (m.casOpt && atoms.length === 1) err('E_INPUT', 'Tek atomun geometrisi iyileştirilemez', { casOpt: false });
  }

  /** Bileşik tarifin hesapları: [{card, basis, method, nbf, missing}]. */
  function compositeBasis(m, syms) {
    const s = SCHEME[m.cbsScheme] || SCHEME.dt;
    const plusD = syms.some((x) => SECOND_ROW.has(x));
    return Object.entries(s.cards).map(([card, method]) => {
      const c = card[0];
      const basis = `${m.cbsAug ? 'aug-' : ''}cc-pv${plusD ? `(${c}+d)` : c}z`;
      const missing = D().basisMissing(basis, syms);
      return { card, basis, method, missing, nbf: missing.length ? null : D().basisFunctions(basis, syms) };
    });
  }

  /* ---------- Maliyet ----------
   * Ölçümler (2026-12-23, 4 iş parçacığı; etilen, HF kısmı hariç, özellikler için korelasyonlu yoğunluk dahil):
   * cc-pVTZ (116 temel fonksiyon) MP2 0,6 · RI-MP2 0,7 · CCSD 4,5 · CCSD(T) 6 sn; RI-MP2/cc-pVQZ (230) 3 sn.
   * Uydurmalı bağlı küme, cc-pVTZ (2026-12-24): etanol (10 çift, 161 boş orbital) CCSD 13 · (T) 14 sn;
   * malonaldehit (14, 187) CCSD 31 · (T) 63 sn. */
  const COST = {
    mp2: { t0: 0.6, n0: 114, p: 4.2, grad: 5 },
    'ri-mp2': { t0: 0.15, n0: 114, p: 3.2, grad: 5 },
    'scs-mp2': { t0: 0.6, n0: 114, p: 4.2, grad: 5 },
    dh: { t0: 0.15, n0: 114, p: 3.2, grad: 5 }, // çift melezlerin MP2 kısmı
    ccsd: { t0: 5, n0: 114, p: 5, grad: 3 },
    'ccsd(t)': { t0: 6.5, n0: 114, p: 5.8, grad: 5 },
  };
  /** Korelasyon kısmının süresi (sn). */
  function corrSeconds(method, nbf, { threads = 4, open = false, pairs = null, fitted = false } = {}) {
    const c = COST[isDouble(method) ? 'dh' : method];
    if (!c || !nbf) return 0;
    if (fitted && pairs) {
      const nv = Math.max(1, nbf - pairs);
      const cc = 1.5 + 13 * Math.pow((pairs * pairs * Math.pow(nv, 4)) / 6.7e10, 0.7);
      const t = method === 'ccsd(t)' ? (14 * (pairs * (pairs + 1) * (pairs + 2) * Math.pow(nv, 3) * (nv + pairs))) / 9.4e11 : 0;
      return (cc + t) * Math.pow(4 / threads, 0.9);
    }
    return c.t0 * Math.pow(nbf / c.n0, c.p) * Math.pow(4 / threads, 0.8) * (open ? 2.5 : 1);
  }

  /** İş türlerinin süresi (sn). sp: seçilen düzeyde bir enerji, grad: enerji + gradyan, hess: frekans. */
  function cost(model, natoms, { sp, grad, hess, hf }, mol, threads = 4, nbf = null) {
    const m = full(model);
    const cyc = Math.round(4 + Math.sqrt(Math.max(1, natoms)));
    const open = Number(m.mult) > 1;
    if (m.jobType === 'casscf') {
      const a = activeSize(m) || { nel: 8, ncas: 8 };
      const nd = Math.max(1, determinants(a.ncas, a.nel, m.mult));
      const st = Math.max(1, Number(m.casStates) || 1);
      const one = 3 * sp + 12 * (0.1 + st * nd * 4e-6 + Math.pow((nbf || 50) / 114, 3) * 0.8);
      const pt2 = m.casPt2 ? st * (1 + Math.pow(a.ncas / 8, 7) * 8) : 0;
      return (m.casOpt ? cyc * 1.6 * one : m.casKind === 'casci' ? one * 0.4 : one) + pt2;
    }
    if (m.jobType === 'ipea') return corrSeconds('ccsd', nbf, { threads, open }) * (1 + 0.25 * (Number(m.ipN) + 3 * Number(m.eaN))) + (m.ipDelta === false ? 0 : 5 * sp);
    if (m.jobType === 'bsse') {
      const n = Math.max(2, fragmentsOf(m, mol).list.length);
      const set = 1 + n * 0.9;
      return (m.bsseOpt ? cyc * set * grad : 0) + (m.bsseOpt ? 1 : 0.9 * n) * sp + (m.bsseRelax ? cyc * grad * 0.6 : 0);
    }
    if (m.jobType === 'bs') return 5 * sp;
    if (m.jobType === 'composite') {
      const syms = ((mol && mol.atoms) || []).map((x) => x[0]);
      let t = (m.cbsOpt !== false ? cyc * grad : 0) + hess;
      for (const s of compositeBasis(m, syms)) {
        if (s.nbf == null) continue;
        const one = hf(s.nbf) + corrSeconds(s.method, s.nbf, { threads, open, pairs: activePairs(m, mol), fitted: fittedCC({ ...m, method: s.method }, s.basis) });
        t += one * (m.cbsAtoms !== false ? 1.3 : 1);
      }
      return t;
    }
    return 0;
  }

  /** Yönteme özgü ek bellek (MB): bağlı küme genlikleri ve integralleri, CI vektörleri. */
  function memMB(model, nbf, mol) {
    const m = full(model);
    let mb = 0;
    if (nbf && (/^ccsd/.test(m.method) || m.jobType === 'ipea')) {
      const ne = elCount(((mol && mol.atoms) || []), ((mol && mol.atoms) || []).map((_, i) => i)) - (Number(m.charge) || 0);
      const no = Math.max(1, ne / 2);
      const nv = Math.max(1, nbf - no);
      mb += (8 * (6 * no * no * nv * nv + 0.6 * no * nv * nv * nv)) / 1e6;
    }
    if (m.jobType === 'casscf') {
      const a = activeSize(m);
      if (a) mb += (determinants(a.ncas, a.nel, m.mult) * 8 * (6 + 2 * (Number(m.casStates) || 1))) / 1e6;
    }
    return mb;
  }

  function sanitize(s, setup) {
    const def = defaults();
    for (const k of SETUP_KEYS) {
      if (STRUCTURE_KEYS.includes(k) || s[k] === undefined) continue;
      if (typeof def[k] === 'boolean') { if (typeof s[k] === 'boolean') setup[k] = s[k]; } else if (NUM[k]) { if (intIn(s[k], NUM[k][0], NUM[k][1])) setup[k] = Number(s[k]); }
    }
    const one = (k, list) => { if (list.some((x) => x.key === s[k])) setup[k] = s[k]; };
    one('rel', RELATIVITY); one('corrFc', FROZEN); one('casKind', CAS_KINDS); one('casSelect', CAS_SELECT); one('cbsScheme', SCHEMES); one('bsStart', BS_START);
    if (typeof s.casAvas === 'string' && s.casAvas.length < 200 && s.casAvas.trim() && !parseLabels(s.casAvas).errors.length) setup.casAvas = s.casAvas;
    if (Number.isFinite(s.casThr) && s.casThr >= 0.01 && s.casThr <= 0.95) setup.casThr = s.casThr;
    if (typeof s.casWeights === 'string' && s.casWeights.length < 200 && !parseWeights(s.casWeights, Number(setup.casStates) || 1).error) setup.casWeights = s.casWeights;
    return setup;
  }

  /** Yeni molekülde anlamını yitiren alanlar (kullanıcı temel seti kalır: elementlere bağlıdır). */
  function resetStructure(model) {
    const d = defaults();
    for (const k of STRUCTURE_KEYS) if (k !== 'basisText') model[k] = Array.isArray(d[k]) ? d[k].slice() : d[k];
  }

  /** Doğrulama düzeltmesinin düğme açıklaması (bu modülün alanları için); değilse null. */
  function fixTitle(k, val) {
    if (k === 'rel') return 'X2C\'yi kapat';
    if (k === 'basisText') return 'Kendi temel setini kaldır';
    if (k === 'cbsScheme') return `Tarifi ${(SCHEME[val] || {}).label || val} yap`;
    if (k === 'casStart') return 'Başlangıç orbitallerini kaldır';
    if (k === 'casOpt') return 'Geometri iyileştirmeyi kapat';
    if (k === 'casKind') return 'Yöntemi CASSCF yap';
    if (k === 'forces') return 'Kuvvet hesabını kapat';
    if (k === 'field') return 'Dış alanı kaldır';
    return null;
  }

  const pick = (list, key) => (list.find((x) => x.key === key) || {}).label || key;
  /** "Girdiyi gör" penceresinin satırları. */
  function inputRows(model, mol) {
    const m = full(model);
    const out = [];
    if (!usesBasis(m.method)) return out;
    if (isCorr(m.method)) out.push(['Çekirdek elektronları', m.corrFc === 'custom' ? `${m.corrFcN} orbital donmuş` : pick(FROZEN, m.corrFc)]);
    if (m.rel === 'x2c') out.push(['Göreli etkiler', pick(RELATIVITY, 'x2c')]);
    if (String(m.basisText || '').trim()) out.push(['Kendi temel seti', Object.keys(ownBasis(m.basisText).els).join(', ')]);
    if (m.jobType === 'casscf') {
      const a = activeSize(m);
      out.push(['Aktif uzay', `${pick(CAS_SELECT, m.casSelect)}${a ? ` · (${a.nel},${a.ncas})` : ''}${m.casSelect === 'list' ? ` · ${m.casOrbs}` : m.casSelect === 'avas' ? ` · ${m.casAvas}` : ''}`]);
      out.push(['Çok başvurulu yöntem', `${m.casKind === 'casci' ? 'CASCI' : 'CASSCF'}${m.casPt2 ? ' + NEVPT2' : ''}${Number(m.casStates) > 1 ? ` · ${m.casStates} durum` : ''}${m.casOpt ? ' · geometri iyileştirme' : ''}`]);
      if (m.casStart && m.casStart.id) out.push(['Başlangıç orbitalleri', m.casStart.title || m.casStart.id]);
    }
    if (m.jobType === 'ipea') out.push(['Durumlar', `${m.ipN} iyonlaşma · ${m.eaN} elektron ilgisi`]);
    if (m.jobType === 'bsse' || (m.jobType === 'bs' && m.bsStart === 'fragments')) {
      const fr = fragmentsOf(m, mol);
      out.push(['Parçalar', fr.list.map((x) => `${rangeText(x.atoms)} (${x.charge}, ${x.mult})`).join(' + ')]);
    }
    if (m.jobType === 'composite') out.push(['Tarif', `${pick(SCHEMES, m.cbsScheme)}${m.cbsAug ? ' · yayınık' : ''}`]);
    if (m.jobType === 'bs') out.push(['Kırık simetri', m.bsStart === 'flip' ? `${pick(BS_START, 'flip')}: ${m.bsFlip}` : pick(BS_START, 'fragments')]);
    return out;
  }

  /* ---------- Kurulum bölümleri ---------- */

  function buildSetup(env) {
    const { h, opt } = env;
    const M = () => env.model();
    const set = (k, v) => { M()[k] = v; env.changed(); };
    const inputs = {};
    const fieldL = (label, input, title, cls = '') => h('label', { class: `calc-field${cls}`, title: title || null }, h('span', { class: 'calc-label', text: label }), input);
    const numIn = (key, label, title, o = {}) => {
      const [min, max] = NUM[key] || o.range;
      const i = h('input', { type: 'number', class: 'calc-num', min: String(min), max: String(max), step: String(o.step || 1), 'data-key': key, 'aria-label': label, placeholder: o.placeholder || null, onchange: () => set(key, i.value === '' ? (o.empty !== undefined ? o.empty : '') : Number(i.value)) });
      inputs[key] = i;
      return fieldL(label, i, title);
    };
    const chk = (key, label, title) => {
      const i = h('input', { type: 'checkbox', 'data-key': key, onchange: () => set(key, i.checked) });
      inputs[key] = i;
      return h('label', { class: 'calc-check', title: title || null }, i, h('span', { text: label }));
    };
    const sel = (key, label, list, title) => {
      const i = h('select', { 'data-key': key, 'aria-label': label, onchange: () => set(key, i.value) }, list.map((k) => opt(k.key, k.label, { title: k.desc || null })));
      inputs[key] = i;
      return fieldL(label, i, title, ' wide');
    };
    const txt = (key, label, placeholder, title) => {
      const i = h('input', { type: 'text', 'data-key': key, maxlength: '400', placeholder, 'aria-label': label, spellcheck: 'false', autocomplete: 'off', onchange: () => set(key, i.value) });
      inputs[key] = i;
      return fieldL(label, i, title, ' wide');
    };
    const btn = (label, title, onclick, cls = 'ghost') => h('button', { type: 'button', class: `btn ${cls} small`, title, text: label, onclick });
    const note = () => h('p', { class: 'calc-note muted' });
    const syms = () => { const mol = env.mol(); return mol ? mol.atoms.map((a) => a[0]) : []; };

    // Temel set araçları
    const basisNote = note();
    const basisClear = btn('Kendi setimi kaldır', 'Kendi temel set metnini siler; listeden seçilen set bütün elementlere uygulanır', () => set('basisText', ''));
    const basisEl = h('div', { class: 'calc-field wide calc-basis-tools' },
      h('div', { class: 'calc-inline' },
        btn('Setleri karşılaştır…', 'Bütün temel setleri bu moleküldeki fonksiyon sayılarıyla göster', () => openBrowser()),
        btn('Kendi temel setim…', 'Temel set ya da çekirdek potansiyeli metni yapıştır', () => openText()), basisClear),
      basisNote);

    // Donmuş çekirdek
    const fcEl = h('div', { class: 'calc-corr-fc' }, sel('corrFc', 'Çekirdek elektronları', FROZEN, 'Donmuş çekirdek: iç kabuk elektronları korelasyona katılmaz; olağan temel setler için doğru seçimdir'),
      numIn('corrFcN', 'Donmuş orbital sayısı'));
    const fcN = fcEl.lastChild;
    const relEl = sel('rel', 'Göreli etkiler', RELATIVITY, 'X2C: ağır elementlerde çekirdek potansiyeli yerine bütün elektronlarla skaler göreli Hamiltonyen (x2c- temel setleriyle)');

    // Aktif uzay
    const selDesc = note();
    const casSize = h('div', { class: 'calc-grid2' }, numIn('casNel', 'Aktif elektron'), numIn('casNcas', 'Aktif orbital'));
    const casNcasEl = casSize.lastChild;
    const casOrbs = txt('casOrbs', 'Aktif orbitaller', 'ör. 19-24', 'Orbital numaraları (1\'den); virgül ya da boşlukla, aralık için tire');
    const casAvas = txt('casAvas', 'Atomik orbitaller', 'ör. Fe 3d, N 2p, 3 O 2pz', 'Element ve değerlik orbitali; başına atom numarası yazılırsa yalnız o atom');
    const casThr = numIn('casThr', 'İzdüşüm eşiği', 'Düşük eşik daha çok orbital alır (0,01–0,95; olağan 0,2)', { range: [0.01, 0.95], step: 0.05 });
    const casStart = h('p', { class: 'calc-note calc-cas-start' });
    const casRoot = numIn('casRoot', 'İzlenecek durum', 'Özellikleri ve gradyanı alınacak durum (1: taban durum)');
    const casW = txt('casWeights', 'Durum ağırlıkları', 'boş: eşit', 'Durum sayısı kadar sayı, ör. 1 1 2');
    const casInfo = note();
    const casEl = h('div', { class: 'calc-sub calc-cas', 'data-job': 'casscf' }, h('h4', { text: 'Aktif uzay' }),
      sel('casSelect', 'Seçim yolu', CAS_SELECT), selDesc, casStart, casOrbs, casAvas, casSize, casThr,
      casInfo, sel('casKind', 'Yöntem', CAS_KINDS),
      h('div', { class: 'calc-grid2' }, numIn('casStates', 'Durum sayısı', 'Birden çoksa durum ortalamalı hesap yapılır'), casRoot), casW,
      h('div', { class: 'calc-checks' }, chk('casPt2', 'NEVPT2 düzeltmesi (dinamik korelasyon)', 'İkinci derece çok başvurulu tedirgeme; uyarılma enerjileri ve bağ enerjileri için önerilir'),
        chk('casOpt', 'Geometriyi CASSCF düzeyinde iyileştir')));

    // İyonlaşma
    const ipEl = h('div', { class: 'calc-sub', 'data-job': 'ipea' }, h('h4', { text: 'İyonlaşma ve elektron ilgisi' }),
      h('div', { class: 'calc-grid2' }, numIn('ipN', 'İyonlaşma enerjisi'), numIn('eaN', 'Elektron ilgisi')),
      h('div', { class: 'calc-checks' }, chk('ipDelta', 'ΔSCF değerleriyle karşılaştır', 'Katyon ve anyonun HF enerjileri de hesaplanır')));

    // Parçalar (BSSE ve kırık simetri)
    const fragList = h('div', { class: 'calc-frags' });
    const fragNote = note();
    const setFrags = (list) => set('frags', list);
    const cloneFrags = () => (M().frags || []).map((f) => ({ ...f }));
    const fragEl = h('div', { class: 'calc-sub calc-frag-box' }, h('h4', { text: 'Parçalar' }), fragList,
      h('div', { class: 'calc-inline' },
        btn('Kendiliğinden bul', 'Kovalent bağlı kümeleri parça olarak yazar', () => {
          const mol = env.mol();
          if (!mol) return;
          const f = fragmentsOf({ ...full(M()), frags: [] }, mol).list;
          setFrags(f.map((x, k) => ({ atoms: rangeText(x.atoms), charge: 0, mult: x.mult, flip: k > 0 })));
        }),
        btn('Seçili atomdan ekle', '3B görüntüde seçilen atomların bağlı olduğu molekülü parça yapar', () => {
          const mol = env.mol();
          const pick = env.selection ? env.selection() : [];
          if (!mol || !pick.length) { if (env.toast) env.toast('Önce 3B görüntüde bir atom seçin.', 'info'); return; }
          const idx = [...new Set(components(mol.atoms).filter((c) => c.some((i) => pick.includes(i))).flat())];
          setFrags([...cloneFrags(), { atoms: rangeText(idx), charge: 0, mult: elCount(mol.atoms, idx) % 2 ? 2 : 1, flip: (M().frags || []).length > 0 }]);
        }),
        btn('Parça ekle', 'Atom numaralarını elle yazmak için boş satır', () => {
          const mol = env.mol();
          const used = new Set((M().frags || []).flatMap((f) => P().parseAtoms(f.atoms, null).atoms));
          const rest = mol ? mol.atoms.map((_, i) => i).filter((i) => !used.has(i)) : [];
          setFrags([...cloneFrags(), { atoms: used.size ? rangeText(rest) : '', charge: 0, mult: mol && rest.length && used.size && elCount(mol.atoms, rest) % 2 ? 2 : 1, flip: (M().frags || []).length > 0 }]);
        })), fragNote);
    let fragKey = '';
    let fragRows = [];
    function syncFrags(m, withFlip) {
      const rows = Array.isArray(m.frags) ? m.frags : [];
      const key = `${rows.length}|${withFlip}`;
      if (key !== fragKey) {
        fragKey = key;
        fragList.textContent = '';
        fragRows = rows.map((_, k) => {
          const upd = (kk, v) => { const l = cloneFrags(); l[k] = { ...l[k], [kk]: v }; setFrags(l); };
          const at = h('input', { type: 'text', maxlength: '2000', 'aria-label': `${k + 1}. parçanın atomları`, placeholder: 'ör. 1-3', spellcheck: 'false', autocomplete: 'off', onchange: () => upd('atoms', at.value) });
          const q = h('input', { type: 'number', min: '-20', max: '20', step: '1', 'aria-label': `${k + 1}. parçanın yükü`, onchange: () => upd('charge', Number(q.value) || 0) });
          const mu = h('input', { type: 'number', min: '1', max: '20', step: '1', 'aria-label': `${k + 1}. parçanın çokluğu`, onchange: () => upd('mult', Number(mu.value) || 1) });
          const fl = withFlip ? h('input', { type: 'checkbox', 'aria-label': `${k + 1}. parçanın spini ters`, onchange: () => upd('flip', fl.checked) }) : null;
          const row = h('div', { class: 'calc-frag-row' }, h('span', { class: 'calc-frag-no', text: String(k + 1) }), fieldL('Atomlar', at), fieldL('Yük', q), fieldL('Çokluk', mu),
            fl ? h('label', { class: 'calc-check' }, fl, h('span', { text: 'Ters spin' })) : null,
            h('button', { type: 'button', class: 'btn ghost small', title: 'Parçayı kaldır', 'aria-label': `${k + 1}. parçayı kaldır`, text: '✕', onclick: () => setFrags(cloneFrags().filter((_x, j) => j !== k)) }));
          fragList.append(row);
          return { at, q, mu, fl };
        });
      }
      const doc = fragEl.ownerDocument;
      rows.forEach((f, k) => {
        const r = fragRows[k];
        const put = (i, v) => { if (i && (!doc || doc.activeElement !== i)) i.value = String(v); };
        put(r.at, f.atoms); put(r.q, f.charge || 0); put(r.mu, f.mult || 1);
        if (r.fl) r.fl.checked = !!f.flip;
      });
      const mol = env.mol();
      const f = fragmentsOf(m, mol);
      fragNote.textContent = !mol ? '' : f.auto && !f.errors.length
        ? `Kendiliğinden: ${f.list.map((x) => `${formulaOf(mol.atoms, x.atoms)} (${rangeText(x.atoms)})`).join(' + ')}`
        : f.errors.length ? '' : f.list.map((x) => formulaOf(mol.atoms, x.atoms)).join(' + ');
    }

    const bsseEl = h('div', { class: 'calc-sub', 'data-job': 'bsse' }, h('h4', { text: 'Etkileşim enerjisi' }),
      h('div', { class: 'calc-checks' }, chk('bsseOpt', 'Geometriyi düzeltilmiş yüzeyde iyileştir', 'Her adımda parçaların hayalet atomlu gradyanları da hesaplanır'),
        chk('bsseRelax', 'Parçaların gevşeme enerjisini de hesapla', 'Her parça tek başına iyileştirilir; bağlanma enerjisi gevşemeyi içerir')));

    // Bileşik enerji
    const cbsDesc = note();
    const cbsEl = h('div', { class: 'calc-sub', 'data-job': 'composite' }, h('h4', { text: 'Bileşik enerji' }), sel('cbsScheme', 'Tarif', SCHEMES), cbsDesc,
      h('div', { class: 'calc-checks' }, chk('cbsAug', 'Yayınık fonksiyonlu setler (aug-)', 'Anyonlar ve zayıf etkileşimler için; süreyi uzatır'), chk('cbsOpt', 'Önce geometriyi iyileştir'),
        chk('cbsAtoms', 'Atomlaşma yoluyla oluşum entalpisi', 'Moleküldeki her elementin atomu da aynı tarifle hesaplanır (H–Ar)')),
      h('p', { class: 'calc-note muted', text: 'Seçilen yöntem geometri ve frekans içindir; enerji, HF ve korelasyon ayrı ayrı tam temel set sınırına götürülerek kurulur. Bilinen bileşik yöntemlerin (G4 vb.) aynısı değildir: sonuçları onlarla karıştırmayın.' }));

    // Kırık simetri
    const bsFlip = txt('bsFlip', 'Spini çevrilecek atomlar', 'ör. 2, 5-8', 'Yüksek spinli çözümde bu atomların spini ters çevrilir (bir manyetik merkez)');
    const bsPick = h('div', { class: 'calc-inline' }, btn('Seçili atomları ekle', '3B görüntüde seçilen atomları listeye ekler', () => {
      const pick = env.selection ? env.selection() : [];
      if (!pick.length) { if (env.toast) env.toast('Önce 3B görüntüde bir atom seçin.', 'info'); return; }
      const cur = P().parseAtoms(M().bsFlip, null).atoms;
      set('bsFlip', rangeText([...cur, ...pick]));
    }));
    const bsEl = h('div', { class: 'calc-sub', 'data-job': 'bs' }, h('h4', { text: 'Kırık simetri' }), sel('bsStart', 'Başlangıç', BS_START), bsFlip, bsPick,
      numIn('bsHs', 'Yüksek spin çokluğu', 'Boş: molekülün çokluğu + 2 (iki merkezde birer eşleşmemiş elektron)', { range: [2, 21], empty: null, placeholder: 'kendiliğinden' }),
      h('p', { class: 'calc-note muted', text: 'Molekülün çokluğu düşük spinli durumunki olmalı (ör. antiferromanyetik tekli için 1). J, Ĥ = −2J Ŝ₁·Ŝ₂ uzlaşımıyla verilir: J < 0 antiferromanyetik.' }));

    /* Temel set karşılaştırma penceresi */
    function openBrowser() {
      if (!env.modal) return;
      const dlg = env.modal('calc-basis-dlg', 'Temel setler');
      const s = syms();
      const els = [...new Set(s)].sort((a, b) => D().Z[a] - D().Z[b]);
      const q = h('input', { type: 'search', placeholder: 'Ad ya da açıklama', 'aria-label': 'Temel set ara', spellcheck: 'false' });
      const okOnly = h('input', { type: 'checkbox', checked: true });
      const host = h('div', { class: 'calc-table-wrap' });
      const draw = () => {
        const f = q.value.trim().toLocaleLowerCase('tr');
        const rows = D().BASES.map((b) => ({ b, miss: s.length ? D().basisMissing(b.key, s) : [], total: null }));
        for (const r of rows) r.total = s.length && !r.miss.length ? D().basisFunctions(b2(r), s) : null;
        const list = rows.filter((r) => (!f || `${r.b.label} ${r.b.desc || ''} ${r.b.group}`.toLocaleLowerCase('tr').includes(f)) && (!okOnly.checked || !r.miss.length));
        host.textContent = '';
        const tb = h('tbody');
        for (const r of list) {
          const tab = M3D.BASIS_TABLE ? M3D.BASIS_TABLE[r.b.key] || {} : {};
          tb.append(h('tr', { class: r.b.key === M().basis ? 'sel' : null, 'data-basis': r.b.key },
            h('th', { text: r.b.label }), h('td', { class: 'muted', text: r.b.group }),
            ...els.map((e) => h('td', { class: 'num', text: tab[e] ? `${tab[e][0]}${tab[e][1] ? ' ÇP' : ''}` : '—' })),
            h('td', { class: 'num', text: r.total == null ? '—' : String(r.total) }), h('td', { class: 'muted', text: r.b.desc || '' }),
            h('td', {}, h('button', { type: 'button', class: 'btn ghost small', text: 'Seç', disabled: r.miss.length > 0 || null, onclick: () => { dlg.close(); set('basis', r.b.key); } }))));
        }
        host.append(h('table', { class: 'calc-table calc-basis-table' }, h('thead', {}, h('tr', {}, h('th', { text: 'Temel set' }), h('th', { text: 'Aile' }), ...els.map((e) => h('th', { class: 'num', text: e })), h('th', { class: 'num', text: 'Toplam' }), h('th', { text: 'Açıklama' }), h('th', { text: '' }))), tb));
        if (!list.length) host.append(h('p', { class: 'muted', text: 'Eşleşen temel set yok.' }));
      };
      const b2 = (r) => r.b.key;
      q.addEventListener('input', draw);
      okOnly.addEventListener('change', draw);
      dlg.body.append(h('div', { class: 'calc-inline' }, q, h('label', { class: 'calc-check' }, okOnly, h('span', { text: 'Yalnız bu molekülü kapsayanlar' }))),
        h('p', { class: 'calc-note muted', text: 'Element sütunları atom başına, Toplam bütün molekül için küresel temel fonksiyon sayısıdır. ÇP: iç kabuk elektronları yerine çekirdek potansiyeli.' }), host);
      draw();
      dlg.open();
    }

    /* Kullanıcı temel seti penceresi */
    function openText() {
      if (!env.modal) return;
      const dlg = env.modal('calc-basis-dlg', 'Kendi temel setim');
      const ta = h('textarea', { class: 'calc-basis-text mono', rows: '14', maxlength: '400000', spellcheck: 'false', 'aria-label': 'Temel set metni', placeholder: 'C    S\n   3047.5249    0.0018347\n    457.3695    0.0140373\n…' });
      ta.value = M().basisText || '';
      const prev = h('div', { class: 'calc-basis-prev' });
      const ok = h('button', { type: 'button', class: 'btn primary small', text: 'Kullan', onclick: () => { dlg.close(); set('basisText', ta.value.trim() ? ta.value : ''); } });
      const draw = () => {
        const p = parseBasisText(ta.value);
        prev.textContent = '';
        const s = syms();
        const els = Object.keys(p.els);
        if (els.length) {
          prev.append(h('table', { class: 'calc-table' }, h('thead', {}, h('tr', {}, h('th', { text: 'Element' }), h('th', { text: 'Kabuklar' }), h('th', { class: 'num', text: 'Fonksiyon' }), h('th', { text: 'Çekirdek potansiyeli' }), h('th', { text: '' }))),
            h('tbody', {}, els.map((e) => h('tr', { 'data-el': e }, h('th', { text: e }), h('td', { text: Object.entries(p.els[e].shells).map(([k, n]) => `${n}${k.toLowerCase()}`).join(' ') || '—' }),
              h('td', { class: 'num', text: String(p.els[e].nbf) }), h('td', { text: p.els[e].ecp ? `${p.els[e].ecp} elektron` : '—' }), h('td', { class: 'muted', text: s.length && !s.includes(e) ? 'molekülde yok' : '' }))))));
        }
        for (const e of p.errors) prev.append(h('p', { class: 'calc-msg bad', text: e }));
        ok.disabled = p.errors.length > 0;
      };
      ta.addEventListener('input', draw);
      const file = h('input', { type: 'file', accept: '.txt,.nw,.gbs,.bas,.basis', hidden: true, onchange: async () => { const f = file.files && file.files[0]; file.value = ''; if (!f) return; ta.value = (await f.text()).slice(0, 400000); draw(); } });
      dlg.body.append(h('p', { class: 'calc-note muted', text: 'Temel set kitaplıklarından alınan metni yapıştırın: "C  S" başlıklı kabuklar ya da "C 0" başlıklı, **** ile ayrılmış bloklar. Metindeki elementlerde bu set, ötekilerde listeden seçilen set kullanılır. Hesaba başlarken metin yeniden denetlenir.' }),
        ta, prev, h('div', { class: 'calc-inline' }, ok, btn('Dosyadan…', 'Metin dosyası aç', () => file.click()), file));
      draw();
      dlg.open();
      ta.focus();
    }

    function sync() {
      const m = full(M());
      const mol = env.mol();
      const doc = casEl.ownerDocument;
      for (const [k, i] of Object.entries(inputs)) {
        if (i.type === 'checkbox') i.checked = !!m[k];
        else if (!doc || doc.activeElement !== i) i.value = m[k] == null ? '' : String(m[k]);
      }
      const ub = usesBasis(m.method);
      basisEl.hidden = !ub || m.jobType === 'composite';
      relEl.hidden = !ub;
      fcEl.hidden = !(isCorr(m.method) && m.jobType !== 'composite');
      fcN.hidden = m.corrFc !== 'custom';
      for (const el of [casEl, ipEl, bsseEl, cbsEl, bsEl]) el.hidden = el.dataset.job !== m.jobType;
      basisClear.hidden = !String(m.basisText || '').trim();
      if (!basisClear.hidden) {
        const p = ownBasis(m.basisText);
        basisNote.textContent = `Kendi temel setiniz: ${Object.keys(p.els).join(', ') || 'okunamadı'}`;
      } else basisNote.textContent = '';
      basisNote.hidden = !basisNote.textContent;
      if (!casEl.hidden) {
        const s = CAS_SELECT.find((x) => x.key === m.casSelect);
        selDesc.textContent = s ? s.desc : '';
        casSize.hidden = !['window', 'list'].includes(m.casSelect);
        casNcasEl.hidden = m.casSelect !== 'window';
        casOrbs.hidden = m.casSelect !== 'list';
        casAvas.hidden = m.casSelect !== 'avas';
        casThr.hidden = !['avas', 'pi'].includes(m.casSelect);
        casRoot.hidden = casW.hidden = !(Number(m.casStates) > 1);
        casStart.textContent = '';
        casStart.hidden = !(m.casStart && m.casStart.id);
        if (!casStart.hidden) casStart.append(`Başlangıç orbitalleri: ${m.casStart.title || m.casStart.id} `, btn('Kaldır', 'Orbitaller yeni bir SCF hesabından alınır', () => set('casStart', null)));
        const a = activeSize(m);
        const nd = a ? determinants(a.ncas, a.nel, m.mult) : 0;
        casInfo.textContent = a && nd ? `Aktif uzay (${a.nel},${a.ncas}) · ${nd.toLocaleString('tr-TR')} determinant` : '';
        casInfo.hidden = !casInfo.textContent;
      }
      if (!cbsEl.hidden) {
        const s = SCHEME[m.cbsScheme] || SCHEME.dt;
        const st = mol ? compositeBasis(m, syms()) : [];
        cbsDesc.textContent = `${s.desc}.${st.length && st.every((x) => x.nbf != null) ? ` Bu molekülde: ${st.map((x) => `${{ hf: 'HF', mp2: 'MP2', 'ccsd(t)': 'CCSD(T)' }[x.method]} ${x.nbf}`).join(', ')} temel fonksiyon.` : ''}`;
      }
      const flip = m.jobType === 'bs' && m.bsStart === 'fragments';
      fragEl.hidden = !(m.jobType === 'bsse' || flip);
      if (!fragEl.hidden) syncFrags(m, flip);
      bsFlip.hidden = bsPick.hidden = m.bsStart !== 'flip';
    }
    return { basisEls: [basisEl], levelEls: [fcEl], advEls: [relEl], jobEls: [casEl, ipEl, bsseEl, cbsEl, bsEl, fragEl], sync, openBrowser, openText };
  }

  /* ---------- Sonuç verisi ---------- */

  const TAB_LABEL = { corr: 'Korelasyon', casscf: 'Aktif uzay', ipea: 'İyonlaşma', bsse: 'Etkileşim', composite: 'Bileşik enerji', bs: 'Kırık simetri' };

  /** Son adımın yüksek doğruluk verisi: {kind, data, step} ya da null. */
  function extract(rec) {
    const steps = (rec && rec.result && rec.result.steps) || [];
    for (let i = steps.length - 1; i >= 0; i--) {
      const s = steps[i];
      if (!s || typeof s !== 'object') continue;
      for (const k of ['casscf', 'ipea', 'bsse', 'composite', 'bs']) if (s[k] && typeof s[k] === 'object') return { kind: k, data: s[k], step: s };
      if (s.correlation && Number.isFinite(s.correlation.E_corr_Eh)) return { kind: 'corr', data: s.correlation, step: s };
    }
    return null;
  }

  const minus = (s) => String(s).replace(/^-/, '−');
  const f = (v, d) => (v == null || !Number.isFinite(v) ? '—' : minus(U().fmt(Math.abs(v) < 0.5 * Math.pow(10, -d) ? 0 : v, d)));
  /** Enerji farkı (kcal/mol verilir) seçili birimde; mutlak birim (Eₕ) seçiliyse yine Eₕ. */
  function dE(kcal, unit) {
    if (kcal == null || !Number.isFinite(kcal)) return '—';
    const u = unit || 'kcal/mol';
    const d = { Eh: 6, 'kcal/mol': 2, 'kJ/mol': 2, eV: 4, 'cm⁻¹': 0 }[u];
    return `${f(U().fromEh(kcal / HARTREE_KCAL, u), d == null ? 3 : d)} ${u === 'Eh' ? 'Eₕ' : u}`;
  }
  /** Yayılmış belirleyici gösterimi: "22u0" → "2 2 ↑ 0" */
  const occText = (s) => [...String(s)].map((c) => ({ u: '↑', d: '↓' }[c] || c)).join('');
  const ORB = (n) => `${n}.`;

  function summaryLine(x, unit) {
    const d = x.data;
    if (x.kind === 'corr') return `${d.method} · korelasyon ${f(d.E_corr_Eh, 6)} Eₕ${Number.isFinite(d.T1) ? ` · T1 = ${f(d.T1, 4)}` : ''}`;
    if (x.kind === 'casscf') {
      const n = d.states.length;
      const s = n > 1 ? d.states[1] : null;
      return `${d.label}${d.nevpt2 ? ' + NEVPT2' : ''}${s ? ` · ilk uyarılma ${f(d.nevpt2 && Number.isFinite(s.dE_nevpt2_eV) ? s.dE_nevpt2_eV : s.dE_eV, 2)} eV` : ` · en küçük dolu doluluk ${f(Math.min(...stateOccupations(d).filter((q) => q >= 1), 2), 3)}`}`;
    }
    if (x.kind === 'ipea') return [d.ip[0] ? `İE ${f(d.ip[0].E_eV, 2)} eV` : '', d.ea[0] ? `Eİ ${f(d.ea[0].E_eV, 2)} eV` : ''].filter(Boolean).join(' · ');
    if (x.kind === 'bsse') return `ΔE(düzeltilmiş) ${dE(d.dE_cp_kcal, unit)} · BSSE ${dE(d.bsse_kcal, unit)}`;
    if (x.kind === 'composite') return `${d.label}${Number.isFinite(d.dHf298_kcal) ? ` · ΔfH°(298 K) = ${f(d.dHf298_kcal, 1)} kcal/mol` : ` · E = ${f(d.E_Eh, 6)} Eₕ`}`;
    if (x.kind === 'bs') return d.J_cm == null ? 'J hesaplanamadı' : `J = ${f(d.J_cm, 1)} cm⁻¹ · ⟨S²⟩ = ${f(d.S2_BS, 3)}`;
    return '';
  }

  /* ---------- Sonuç sekmesi ---------- */

  function kv(h, rows, cls = '') {
    return h('dl', { class: `calc-kv ${cls}`.trim() }, ...rows.filter(Boolean).flatMap(([k, v, t]) => [h('dt', { text: k, title: t || null }), h('dd', { text: v })]));
  }
  function table(h, head, rows, cls = '') {
    return h('div', { class: 'calc-table-wrap' }, h('table', { class: `calc-table ${cls}`.trim() },
      h('thead', {}, h('tr', {}, ...head.map((c) => h('th', { class: c.num ? 'num' : null, text: c.label, title: c.title || null })))),
      h('tbody', {}, ...rows)));
  }
  const secHead = (h, title, right = '') => h('div', { class: 'calc-sec-head' }, h('h4', { text: title }), right ? h('span', { class: 'muted', text: right }) : null);
  const csvBtn = (env, label, name, text) => env.h('div', { class: 'calc-export' }, env.h('span', { class: 'muted', text: label }),
    env.h('button', { type: 'button', class: 'btn ghost small', text: 'CSV', onclick: () => env.saveOutput && env.saveOutput(text(), `${env.base}-${name}.csv`, 'text') }));
  const cell = (v) => (v == null || (typeof v === 'number' && !Number.isFinite(v)) ? '' : typeof v === 'string' && /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : String(v));
  const csv = (rows) => `${rows.map((r) => r.map(cell).join(',')).join('\n')}\n`;

  /** Doğal orbital dolulukları: çubuk grafik (SVG). items: [{n (orbital no), occ, active}] */
  function occupationSVG(items, { width = 420, height = 130 } = {}) {
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const left = 26;
    const top = 8;
    const bot = 22;
    const w = (width - left - 6) / Math.max(1, items.length);
    const y = (o) => top + (height - top - bot) * (1 - o / 2);
    const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(T('Doğal orbital dolulukları', 'Natural orbital occupations'))}">`];
    for (const g of [0, 1, 2]) out.push(`<line x1="${left}" x2="${width - 4}" y1="${y(g)}" y2="${y(g)}" stroke="#d8e0ea"${g === 1 ? ' stroke-dasharray="3 3"' : ''}/><text x="${left - 5}" y="${y(g) + 3.5}" font-size="10" text-anchor="end" fill="#5b687d">${g}</text>`);
    items.forEach((it, i) => {
      const x = left + i * w + w * 0.15;
      const o = Math.max(0, Math.min(2, it.occ));
      const frac = o > 0.1 && o < 1.9;
      out.push(`<g><title>${esc(`${it.n}: ${f(it.occ, 4)}`)}</title><rect x="${x.toFixed(1)}" y="${y(o).toFixed(1)}" width="${(w * 0.7).toFixed(1)}" height="${Math.max(1, y(0) - y(o)).toFixed(1)}" fill="${frac ? '#d97706' : it.active === false ? '#cbd5e1' : '#2563eb'}"/><text x="${(x + w * 0.35).toFixed(1)}" y="${height - 8}" font-size="10" text-anchor="middle" fill="#5b687d">${esc(it.n)}</text></g>`);
    });
    out.push('</svg>');
    return out.join('');
  }
  /** İzlenen durumun doğal orbital dolulukları (durum ortalamalı hesapta ortalamanın değil, o durumun). */
  const stateOccupations = (d) => { const s = d.states && d.states[(Number(d.root) || 1) - 1]; return s && Array.isArray(s.occ) && s.occ.length ? s.occ : d.natocc; };
  /** Doluluğu 2 ve 0'dan belirgin uzak orbital sayısı. */
  const strongly = (occ) => occ.filter((q) => q > 0.1 && q < 1.9).length;
  function occupationBox(h, items, title, right) {
    const host = h('div', { class: 'calc-occ-svg' });
    host.innerHTML = occupationSVG(items);
    return h('div', { class: 'calc-occ' }, secHead(h, title, right), host);
  }

  function render(box, env) {
    ({ corr: renderCorr, casscf: renderCas, ipea: renderIpea, bsse: renderBsse, composite: renderComposite, bs: renderBs })[env.data.kind](box, env, env.data.data, env.data.step);
  }

  function renderCorr(box, env, d) {
    const { h } = env;
    const hasT = Number.isFinite(d.E_t_Eh);
    box.append(secHead(h, 'Enerji bileşenleri', d.method), kv(h, [
      [`${d.reference} enerjisi`, `${f(d.E_ref_Eh, 8)} Eₕ`],
      Number.isFinite(d.E_mp2_corr_Eh) && !/MP2/.test(d.method) ? ['MP2 korelasyonu', `${f(d.E_mp2_corr_Eh, 8)} Eₕ`] : null,
      Number.isFinite(d.E_os_Eh) ? ['Karşıt spinli çiftler', `${f(d.E_os_Eh, 8)} Eₕ`] : null,
      Number.isFinite(d.E_ss_Eh) ? ['Aynı spinli çiftler', `${f(d.E_ss_Eh, 8)} Eₕ`] : null,
      Number.isFinite(d.E_ccsd_corr_Eh) && hasT ? ['CCSD korelasyonu', `${f(d.E_ccsd_corr_Eh, 8)} Eₕ`] : null,
      hasT ? ['Üçlü uyarılma katkısı (T)', `${f(d.E_t_Eh, 8)} Eₕ`] : null,
      ['Korelasyon enerjisi', `${f(d.E_corr_Eh, 8)} Eₕ`],
      ['Toplam enerji', `${f(d.E_ref_Eh + d.E_corr_Eh, 8)} Eₕ`],
      ['İlişkilendirilen elektron', `${d.nel}${d.frozen ? ` (${d.frozen} iç kabuk orbitali donmuş)` : ' (bütün elektronlar)'}`],
      ['Orbital sayısı', String(d.nmo)],
      d.integrals === 'df' ? ['Korelasyon integralleri', `Yoğunluk uydurmalı (${d.auxbasis})`] : null,
    ]));
    if (Number.isFinite(d.T1)) {
      const lim = d.reference === 'UHF' ? 0.03 : 0.02;
      const ok = d.T1 <= lim;
      box.append(secHead(h, 'Tek belirleyici yeterli mi?'), kv(h, [['T1 tanısı', `${f(d.T1, 4)} (sınır ${f(lim, 2)})`], Number.isFinite(d.D1) ? ['D1 tanısı', `${f(d.D1, 4)} (sınır ${f(0.05, 2)})`] : null]),
        h('p', { class: `calc-note ${ok ? 'muted' : 'calc-warn'}`, text: ok ? 'Tanılar küçük: tek belirleyicili başlangıç bu molekül için uygun görünüyor.' : 'T1 tanısı yüksek: molekül çok başvurulu olabilir. Sonucu CASSCF / NEVPT2 ile denetleyin.' }));
    }
    if (Array.isArray(d.natocc) && d.natocc.length) {
      const nocc = d.natocc.filter((q) => q >= 1).length;
      const lo = Math.max(0, nocc - 8);
      const items = d.natocc.slice(lo, nocc + 8).map((occ, k) => ({ n: lo + k + 1, occ }));
      box.append(occupationBox(h, items, 'Doğal orbital dolulukları', 'dolu–boş sınırının çevresi'));
    }
    box.append(h('p', { class: 'calc-note muted', text: d.density ? 'Dipol momenti korelasyonlu yoğunluktan; atom yükleri, bağ dereceleri ve orbital yüzeyleri HF yoğunluğundandır.' : 'Dipol momenti, atom yükleri ve orbital yüzeyleri HF yoğunluğundandır.' }));
  }

  function renderCas(box, env, d, step) {
    const { h } = env;
    const orb = (step && step.orbitals) || {};
    const nc = Number.isInteger(d.ncore) ? d.ncore : Array.isArray(orb.active) ? orb.active[0] : 0;
    box.append(occupationBox(h, d.natocc.map((occ, k) => ({ n: nc + k + 1, occ })), d.state_average ? 'Aktif doğal orbitaller (durumların ortalaması)' : 'Aktif doğal orbitaller', d.label));
    const occ0 = stateOccupations(d);
    const frac = strongly(occ0);
    if (d.state_average) box.append(h('p', { class: 'calc-note' }, `${Number(d.root) > 1 ? `${d.root}. durumun` : 'Taban durumun'} kendi dolulukları: ${occ0.map((q) => f(q, 3)).join(' · ')}`));
    box.append(h('p', { class: 'calc-note', text: frac ? `${frac} orbitalin doluluğu 2 ve 0'dan belirgin uzak: durum çok başvurulu.` : 'Bütün aktif dolulukları 2 ya da 0\'a yakın: durum tek belirleyiciyle iyi tanımlanıyor.' }));
    if (env.openOrbital) {
      box.append(h('div', { class: 'calc-inline calc-cas-orbs' }, h('span', { class: 'muted', text: 'Orbital yüzeyi:' }),
        ...d.natocc.map((occ, k) => h('button', { type: 'button', class: 'btn ghost small', text: ORB(nc + k + 1), title: `Doluluk ${f(occ, 3)}`, onclick: () => env.openOrbital(nc + k + 1) }))));
    }
    const multi = d.states.length > 1;
    const best = (s) => (d.nevpt2 && Number.isFinite(s.dE_nevpt2_eV) ? s.dE_nevpt2_eV : s.dE_eV);
    const head = [{ label: 'Elektronik durum' }, { label: `${d.kind === 'casci' ? 'CASCI' : 'CASSCF'} (Eₕ)`, num: true }, multi ? { label: 'ΔE (eV)', num: true } : null, d.nevpt2 ? { label: 'NEVPT2 (Eₕ)', num: true } : null,
      d.nevpt2 && multi ? { label: 'ΔE NEVPT2 (eV)', num: true } : null, multi ? { label: 'λ (nm)', num: true } : null, multi ? { label: 'f', num: true, title: 'Taban durumdan osilatör şiddeti' } : null, { label: '⟨S²⟩', num: true }, { label: 'μ (D)', num: true }, { label: 'Baskın yapılandırmalar' }].filter(Boolean);
    const conf = (s) => (s.ci || []).slice(0, 4).map(([o, c]) => `${occText(o)} (${f(c * c, 2)})`).join(', ');
    const rows = d.states.map((s, k) => {
      const e = best(s);
      const mu = Array.isArray(s.dipole_D) ? Math.hypot(...s.dipole_D) : null;
      return h('tr', { 'data-state': String(k + 1) }, h('th', { text: k === 0 ? 'Taban' : `${k}. uyarılmış` }), h('td', { class: 'num', text: f(s.E_Eh, 8) }), multi ? h('td', { class: 'num', text: f(s.dE_eV, 3) }) : null,
        d.nevpt2 ? h('td', { class: 'num', text: f(s.E_nevpt2_Eh, 8) }) : null, d.nevpt2 && multi ? h('td', { class: 'num', text: f(s.dE_nevpt2_eV, 3) }) : null,
        multi ? h('td', { class: 'num', text: e > 0.01 ? f(1239.841984 / e, 1) : '—' }) : null, multi ? h('td', { class: 'num', text: k ? f(d.nevpt2 && Number.isFinite(s.f_nevpt2) ? s.f_nevpt2 : s.f, 4) : '—' }) : null,
        h('td', { class: 'num', text: f(s.S2, 3) }), h('td', { class: 'num', text: f(mu, 3) }), h('td', { class: 'mono', text: conf(s) || '—' }));
    });
    box.append(secHead(h, multi ? 'Elektronik durumlar' : 'Elektronik durum', d.state_average ? 'durum ortalamalı' : ''), table(h, head, rows, 'calc-cas-table'));
    box.append(h('p', { class: 'calc-note muted', text: `Yapılandırma gösterimi aktif orbitallerin sırasıyladır: 2 çift dolu, ↑ ve ↓ tek elektron, 0 boş; ayraçta ağırlık. Orbital numaraları doğal orbitallere aittir.${d.nevpt2 ? ' NEVPT2 güçlü daraltılmış biçimdedir; bütün elektronlar ilişkilendirilir.' : ''}` }));
    box.append(csvBtn(env, 'Durum tablosu:', 'aktif-uzay', () => csv([['durum', 'E_CAS_Eh', 'dE_eV', 'E_NEVPT2_Eh', 'dE_NEVPT2_eV', 'f', 'S2', 'mu_D', 'yapilandirmalar'],
      ...d.states.map((s, k) => [k + 1, s.E_Eh, s.dE_eV, s.E_nevpt2_Eh, s.dE_nevpt2_eV, d.nevpt2 ? s.f_nevpt2 : s.f, s.S2, Array.isArray(s.dipole_D) ? Math.hypot(...s.dipole_D) : null, (s.ci || []).map(([o, c]) => `${o}:${(c * c).toFixed(4)}`).join(' ')])])));
  }

  /** Fotoelektron spektrumu: tek delik ağırlıklarıyla Gauss zarfı. */
  function photoelectron(ip, sigma = 0.25) {
    const st = ip.map((r) => ({ x: r.E_eV, y: r.weight == null ? 1 : r.weight }));
    const xs = st.map((s) => s.x);
    return { ...SP().broaden(st, { shape: 'gauss', fwhm: 2.354820045 * sigma, xmin: Math.min(...xs) - 5 * sigma - 0.5, xmax: Math.max(...xs) + 5 * sigma + 0.5, step: 0.01 }), sticks: st };
  }

  function renderIpea(box, env, d) {
    const { h } = env;
    const st = env.st;
    st.pes = st.pes || { sigma: 0.25 };
    if (d.ip.length && M3D.Plot) {
      const sig = h('input', { type: 'number', min: '0.02', max: '2', step: '0.05', value: String(st.pes.sigma), 'aria-label': 'Çizgi genişliği σ (eV)', onchange: () => { const v = Number(sig.value); if (v >= 0.02 && v <= 2) { st.pes.sigma = v; env.rerender(); } } });
      const holder = h('div', { class: 'calc-plot calc-spec-plot' });
      box.append(secHead(h, 'Fotoelektron spektrumu', 'dikey iyonlaşma, tek delik ağırlıkları'), h('div', { class: 'calc-vib-ctl' }, h('label', { class: 'calc-pl-opt' }, h('span', { text: 'σ (eV)' }), sig)), holder);
      const p = photoelectron(d.ip, st.pes.sigma);
      let mx = 0;
      for (const v of p.y) mx = Math.max(mx, v);
      const plot = M3D.Plot.create(holder, {
        xLabel: 'İyonlaşma enerjisi (eV)', yLabel: 'Şiddet (bağıl)', yMin: 0, zoom: true, ariaLabel: 'Fotoelektron spektrumu',
        series: [{ name: 'Zarf', x: Array.from(p.x), y: Array.from(p.y), pickable: false }, { name: 'Durumlar', sticks: true, markers: true, x: p.sticks.map((s) => s.x), y: p.sticks.map((s) => s.y * mx * 0.95) }],
        tipX: (x) => `${f(x, 2)} eV`, tipY: (_y, i) => (d.ip[i] ? orbText(d.ip[i]) : ''),
      });
      if (env.addPlot) env.addPlot(plot);
      box.append(h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Spektrumu kaydet:' }), ['png', 'svg', 'csv'].map((k) => h('button', { type: 'button', class: 'btn ghost small', text: k.toUpperCase(), onclick: async () => {
        if (!env.saveOutput) return;
        const b = `${env.base}-fotoelektron`;
        if (k === 'png') await env.saveOutput(plot.toPNG(2), `${b}.png`, 'dataurl');
        if (k === 'svg') await env.saveOutput(plot.toSVG(), `${b}.svg`, 'text');
        if (k === 'csv') await env.saveOutput(plot.toCSV(), `${b}.csv`, 'text');
      } }))));
    }
    const sat = (r) => r.weight != null && r.weight < 0.8;
    for (const [k, title, sign] of [['ip', 'İyonlaşma enerjileri', 'delik'], ['ea', 'Elektron ilgileri', 'parçacık']]) {
      const list = d[k] || [];
      if (!list.length) continue;
      const del = d.delta && d.delta[k];
      box.append(secHead(h, title, d.method), table(h, [{ label: 'No' }, { label: 'E (eV)', num: true }, { label: k === 'ip' ? 'Çıkan elektronun orbitali' : 'Elektronun girdiği orbital' }, { label: 'Orbital enerjisinden (eV)', num: true, title: 'Koopmans değeri: HF orbital enerjisinin eksi işaretlisi' }, { label: `Tek ${sign} ağırlığı`, num: true }],
        list.map((r, i) => h('tr', { class: sat(r) ? 'warn' : null }, h('th', { text: String(i + 1) }), h('td', { class: 'num', text: f(r.E_eV, 3) }), h('td', { text: orbText(r) }), h('td', { class: 'num', text: r.orbitals && r.orbitals[0] ? f(r.orbitals[0].koopmans_eV, 3) : '—' }), h('td', { class: 'num', text: r.weight == null ? '—' : `${f(r.weight, 3)}${r.converged === false ? ' *' : ''}` }))), 'calc-ipea-table'));
      if (del) box.append(h('p', { class: 'calc-note' }, `ΔSCF (HF): ${f(del.E_eV, 3)} eV`));
      if (list.some((r) => r.converged === false)) box.append(h('p', { class: 'calc-note calc-warn', text: '* Bu durum tam yakınsamadı; değeri yaklaşıktır.' }));
    }
    if ((d.ea || []).some((r) => r.E_eV < 0)) box.append(h('p', { class: 'calc-note muted', text: 'Eksi elektron ilgisi: anyon bağlı değil; değer temel sete çok duyarlıdır.' }));
    box.append(h('p', { class: 'calc-note muted', text: 'Değerler dikeydir (geometri sabit). Tek delik ağırlığı 0,8\'in altındaki durumlar çok elektronlu (uydu) niteliktedir; EOM-CCSD bunları daha az doğru verir.' }),
      csvBtn(env, 'Tablo:', 'iyonlasma', () => csv([['tur', 'E_eV', 'agirlik', 'orbital', 'koopmans_eV', 'yakinsadi'], ...['ip', 'ea'].flatMap((k) => (d[k] || []).map((r) => [k === 'ip' ? 'IE' : 'EI', r.E_eV, r.weight, r.orbitals && r.orbitals[0] ? r.orbitals[0].mo : '', r.orbitals && r.orbitals[0] ? r.orbitals[0].koopmans_eV : '', r.converged !== false]))])));
  }
  const orbText = (r) => (r.orbitals || []).map((o) => `${o.mo}${o.spin || ''} (${f(o.share * 100, 0)}%)`).join(', ') || '—';

  function renderBsse(box, env, d, step) {
    const { h, unit } = env;
    const atoms = (step && step.atoms) || [];
    const u = unit;
    box.append(secHead(h, 'Etkileşim enerjisi', d.optimized ? 'düzeltilmiş yüzeyde iyileştirildi' : ''),
      h('div', { class: 'calc-big', 'data-key': 'dE_cp' }, h('b', { text: dE(d.dE_cp_kcal, u) }), h('span', { class: 'muted', text: 'BSSE düzeltmeli' })),
      kv(h, [['Düzeltilmemiş', dE(d.dE_raw_kcal, u)], ['Temel set çakışma hatası (BSSE)', dE(d.bsse_kcal, u)], ['BSSE düzeltmeli', dE(d.dE_cp_kcal, u)],
        Number.isFinite(d.deformation_kcal) ? ['Parçaların bozunma enerjisi', dE(d.deformation_kcal, u)] : null,
        Number.isFinite(d.binding_cp_kcal) ? ['Bağlanma enerjisi (gevşemiş parçalara göre)', dE(d.binding_cp_kcal, u)] : null,
        ['Bütün sistemin enerjisi', `${f(d.E_complex_Eh, 8)} Eₕ`]]));
    const share = Math.abs(d.bsse_kcal) / Math.max(1e-9, Math.abs(d.dE_cp_kcal));
    if (share > 0.25 && Math.abs(d.bsse_kcal) > 0.3) box.append(h('p', { class: 'calc-note calc-warn', text: 'BSSE, etkileşim enerjisinin dörtte birinden büyük: daha büyük (tercihen yayınık fonksiyonlu) bir temel set kullanın.' }));
    const relax = d.fragments.some((x) => Number.isFinite(x.deformation_kcal));
    box.append(secHead(h, 'Parçalar'), table(h, [{ label: 'Parça' }, { label: 'Atomlar' }, { label: 'Yük · çokluk' }, { label: 'Kendi setinde (Eₕ)', num: true }, { label: 'Bütün sette (Eₕ)', num: true }, { label: 'BSSE', num: true }, relax ? { label: 'Bozunma', num: true } : null, { label: 'Fonksiyon', num: true }].filter(Boolean),
      d.fragments.map((x, k) => { const idx = x.atoms.map((i) => i - 1); return h('tr', {}, h('th', { text: atoms.length ? formulaOf(atoms, idx) : String(k + 1) }), h('td', { text: rangeText(idx) }), h('td', { text: `${x.charge} · ${x.mult}` }), h('td', { class: 'num', text: f(x.E_own_Eh, 8) }), h('td', { class: 'num', text: f(x.E_full_Eh, 8) }), h('td', { class: 'num', text: dE(x.bsse_kcal, u) }), relax ? h('td', { class: 'num', text: dE(x.deformation_kcal, u) }) : null, h('td', { class: 'num', text: `${x.nbasis_own} / ${x.nbasis_full}` })); }), 'calc-bsse-table'));
    box.append(h('p', { class: 'calc-note muted', text: 'Counterpoise yöntemi (Boys ve Bernardi, 1970): her parça, öteki parçaların temel fonksiyonları da yerinde bırakılarak yeniden hesaplanır. Eksi değer çekici etkileşimdir; sıfır nokta ve ısıl katkılar dahil değildir.' }),
      csvBtn(env, 'Tablo:', 'etkilesim', () => csv([['buyukluk', 'deger', 'birim'], ['dE_duzeltilmemis', d.dE_raw_kcal, 'kcal/mol'], ['BSSE', d.bsse_kcal, 'kcal/mol'], ['dE_CP', d.dE_cp_kcal, 'kcal/mol'], ['bozunma', d.deformation_kcal, 'kcal/mol'], ['baglanma_CP', d.binding_cp_kcal, 'kcal/mol'],
        ...d.fragments.flatMap((x, k) => [[`parca${k + 1}_kendi_seti`, x.E_own_Eh, 'Eh'], [`parca${k + 1}_butun_set`, x.E_full_Eh, 'Eh']])])));
  }

  function renderComposite(box, env, d) {
    const { h } = env;
    const m = d.molecule;
    if (Number.isFinite(d.dHf298_kcal) || Number.isFinite(d.dHf0_kcal)) {
      const two = (k) => `${f(k, 2)} kcal/mol · ${f(k * KCAL_KJ, 1)} kJ/mol`;
      const v = Number.isFinite(d.dHf298_kcal) ? d.dHf298_kcal : d.dHf0_kcal;
      box.append(secHead(h, 'Standart oluşum entalpisi', 'gaz fazı, atomlaşma yoluyla'),
        h('div', { class: 'calc-big', 'data-key': 'dHf' }, h('b', { text: `${f(v, 1)} kcal/mol` }), h('span', { class: 'muted', text: Number.isFinite(d.dHf298_kcal) ? 'ΔfH°(298,15 K)' : 'ΔfH°(0 K)' })),
        kv(h, [Number.isFinite(d.dHf298_kcal) ? ['ΔfH°(298,15 K)', two(d.dHf298_kcal)] : null, ['ΔfH°(0 K)', two(d.dHf0_kcal)], ['Atomlaşma enerjisi D₀', two(d.D0_kcal)]]));
    }
    box.append(secHead(h, 'Bileşik enerji', d.label), kv(h, [
      ['HF, tam temel set sınırı', `${f(m.E_hf_cbs_Eh, 8)} Eₕ`],
      Number.isFinite(m.E_mp2_cbs_Eh) ? ['MP2 korelasyonu, tam temel set sınırı', `${f(m.E_mp2_cbs_Eh, 8)} Eₕ`] : null,
      Number.isFinite(m.delta_ccsdt_Eh) ? ['CCSD(T) − MP2 farkı', `${f(m.delta_ccsdt_Eh, 8)} Eₕ`] : null,
      ['Korelasyon, tam temel set sınırı', `${f(m.E_corr_cbs_Eh, 8)} Eₕ`],
      ['Elektronik enerji', `${f(d.E_Eh, 8)} Eₕ`],
      Number.isFinite(d.ZPE_Eh) ? ['Sıfır nokta enerjisi', `${f(d.ZPE_Eh * HARTREE_KCAL, 2)} kcal/mol`] : null,
      Number.isFinite(d.H_Eh) ? [`Entalpi (${f(d.T, 2)} K)`, `${f(d.H_Eh, 8)} Eₕ`] : null,
      Number.isFinite(d.G_Eh) ? [`Gibbs serbest enerjisi (${f(d.T, 2)} K)`, `${f(d.G_Eh, 8)} Eₕ`] : null,
      ['Geometri ve frekans', `${d.geometry_level || '—'}${d.optimized ? '' : ' (geometri iyileştirilmedi)'}`],
      Number.isFinite(m.T1) ? ['T1 tanısı', f(m.T1, 4)] : null,
    ]));
    box.append(secHead(h, 'Hesap adımları'), table(h, [{ label: 'Temel set' }, { label: 'HF (Eₕ)', num: true }, { label: 'MP2 korelasyonu (Eₕ)', num: true }, { label: 'CCSD(T) korelasyonu (Eₕ)', num: true }],
      m.steps.map((s) => h('tr', {}, h('th', { text: s.basis }), h('td', { class: 'num', text: f(s.E_hf_Eh, 8) }), h('td', { class: 'num', text: f(s.E_mp2_corr_Eh, 8) }), h('td', { class: 'num', text: f(s.E_ccsdt_corr_Eh, 8) }))), 'calc-cbs-table'));
    if (d.atoms) {
      box.append(secHead(h, 'Atomlar'), table(h, [{ label: 'Atom' }, { label: 'Sayı', num: true }, { label: 'Enerji (Eₕ)', num: true }, { label: 'Spin–yörünge (mEₕ)', num: true }, { label: 'Deneysel ΔfH°(0 K) (kcal/mol)', num: true }],
        Object.entries(d.atoms).map(([el, a]) => h('tr', {}, h('th', { text: el }), h('td', { class: 'num', text: String(a.count) }), h('td', { class: 'num', text: f(a.E_Eh, 8) }), h('td', { class: 'num', text: f((a.so_Eh || 0) * 1000, 2) }), h('td', { class: 'num', text: f(a.dHf0_kcal, 2) })))));
    }
    box.append(h('p', { class: 'calc-note muted', text: 'HF enerjisi üstel (α = 1,63), korelasyon X⁻³ bağıntısıyla tam temel set sınırına götürülür (Halkier 1999; Helgaker 1997). Atomların oluşum entalpileri NIST-JANAF değerleridir (Curtiss 1997). İç kabuk korelasyonu ve moleküler göreli katkılar dahil değildir; küçük moleküllerde beklenen hata 1–3 kcal/mol, küçük temel setli tariflerde daha büyüktür.' }),
      h('p', { class: 'calc-note muted', text: 'Tepkime entalpisi için tepkimedeki her türü aynı tarifle hesaplayın; Termokimya sekmesindeki tepkime penceresi bu enerjileri kullanır.' }),
      csvBtn(env, 'Tablo:', 'bilesik-enerji', () => csv([['buyukluk', 'deger', 'birim'], ['E_HF_CBS', m.E_hf_cbs_Eh, 'Eh'], ['E_kor_CBS', m.E_corr_cbs_Eh, 'Eh'], ['E', d.E_Eh, 'Eh'], ['ZPE', d.ZPE_Eh, 'Eh'], ['H', d.H_Eh, 'Eh'], ['G', d.G_Eh, 'Eh'], ['D0', d.D0_kcal, 'kcal/mol'], ['dHf_0K', d.dHf0_kcal, 'kcal/mol'], ['dHf_298K', d.dHf298_kcal, 'kcal/mol'],
        ...m.steps.flatMap((s) => [[`HF_${s.basis}`, s.E_hf_Eh, 'Eh'], [`MP2kor_${s.basis}`, s.E_mp2_corr_Eh, 'Eh'], [`CCSDTkor_${s.basis}`, s.E_ccsdt_corr_Eh, 'Eh']])])));
  }

  function renderBs(box, env, d, step) {
    const { h } = env;
    const syms = ((step && step.atoms) || []).map((a) => a[0]);
    if (d.J_cm != null && !d.collapsed) {
      box.append(secHead(h, 'Eşleşme sabiti', 'Ĥ = −2J Ŝ₁·Ŝ₂'),
        h('div', { class: 'calc-big', 'data-key': 'J' }, h('b', { text: `J = ${f(d.J_cm, 1)} cm⁻¹` }), h('span', { class: 'muted', text: Math.abs(d.J_cm) < 0.5 ? 'eşleşme yok denecek kadar küçük' : d.J_cm < 0 ? 'antiferromanyetik' : 'ferromanyetik' })));
    } else box.append(h('p', { class: 'calc-note calc-warn', text: 'Kırık simetri çözümü bulunamadı: SCF saf spinli çözüme düştü. Bu yöntemde sistem kapalı kabuklu olabilir; J verilmedi.' }));
    box.append(kv(h, [
      [`Yüksek spin enerjisi (çokluk ${d.hs_mult})`, `${f(d.E_HS_Eh, 8)} Eₕ`], ['Yüksek spin ⟨S²⟩', f(d.S2_HS, 4)],
      ['Kırık simetri enerjisi', `${f(d.E_BS_Eh, 8)} Eₕ`], ['Kırık simetri ⟨S²⟩', f(d.S2_BS, 4)],
      ['E(yüksek spin) − E(kırık simetri)', dE(d.dE_HS_BS_kcal, env.unit)],
      Number.isFinite(d.E_LS_Eh) ? ['Spin izdüşümlü düşük spin enerjisi', `${f(d.E_LS_Eh, 8)} Eₕ`] : null,
    ]));
    if (Array.isArray(d.ladder) && d.ladder.length && !d.collapsed) {
      box.append(secHead(h, 'Spin merdiveni', 'düşük spinli duruma göre'), table(h, [{ label: 'Toplam spin S' }, { label: 'Çokluk', num: true }, { label: 'E (cm⁻¹)', num: true }, { label: 'E (kcal/mol)', num: true }],
        d.ladder.map((r) => h('tr', {}, h('th', { text: Number.isInteger(r.S) ? String(r.S) : `${r.S * 2}/2` }), h('td', { class: 'num', text: String(Math.round(2 * r.S + 1)) }), h('td', { class: 'num', text: f(r.E_cm, 1) }), h('td', { class: 'num', text: f((r.E_cm / 219474.6313632) * HARTREE_KCAL, 2) })))));
    }
    const sp = (d.spins_BS || []).map((x, i) => ({ i, bs: x, hs: (d.spins_HS || [])[i] })).filter((r) => Math.abs(r.bs) > 0.05 || Math.abs(r.hs) > 0.05);
    if (sp.length) {
      box.append(secHead(h, 'Atomlardaki spin', 'Mulliken, eşleşmemiş elektron'), table(h, [{ label: 'Atom' }, { label: 'Yüksek spin', num: true }, { label: 'Kırık simetri', num: true }],
        sp.map((r) => h('tr', { class: (d.flip || []).includes(r.i + 1) ? 'sel' : null }, h('th', { text: `${syms[r.i] || ''}${r.i + 1}` }), h('td', { class: 'num', text: f(r.hs, 3) }), h('td', { class: 'num', text: f(r.bs, 3) })))));
    }
    box.append(h('p', { class: 'calc-note muted', text: 'J = −(E_YS − E_KS) / (⟨S²⟩_YS − ⟨S²⟩_KS) (Yamaguchi ve ark. 1988). Değer fonksiyonele duyarlıdır; tam değiş-tokuş payı büyüdükçe |J| genellikle küçülür.' }),
      csvBtn(env, 'Tablo:', 'kirik-simetri', () => csv([['buyukluk', 'deger', 'birim'], ['J', d.J_cm, 'cm-1'], ['E_HS', d.E_HS_Eh, 'Eh'], ['E_BS', d.E_BS_Eh, 'Eh'], ['S2_HS', d.S2_HS, ''], ['S2_BS', d.S2_BS, ''], ...sp.map((r) => [`spin_${syms[r.i] || ''}${r.i + 1}`, r.bs, ''])])));
  }

  /** Özet tablosuna eklenen satırlar (calc-results extractSummary). */
  function summaryRows(rec) {
    const x = extract(rec);
    if (!x) return [];
    const d = x.data;
    if (x.kind === 'corr') return [{ key: 'corr', label: 'Korelasyon enerjisi', value: d.E_corr_Eh, kind: 'energy' }];
    if (x.kind === 'bsse') return [{ key: 'dEcp', label: 'Etkileşim enerjisi (BSSE düzeltmeli)', value: d.dE_cp_kcal / HARTREE_KCAL, kind: 'energy' }];
    if (x.kind === 'composite' && Number.isFinite(d.dHf298_kcal)) return [{ key: 'dHf298', label: 'Oluşum entalpisi ΔfH°(298,15 K)', value: d.dHf298_kcal, unit: 'kcal/mol', kind: 'plain', digits: 1 }];
    if (x.kind === 'bs' && d.J_cm != null && !d.collapsed) return [{ key: 'J', label: 'Eşleşme sabiti J', value: d.J_cm, unit: 'cm⁻¹', kind: 'plain', digits: 1 }];
    if (x.kind === 'ipea' && d.ip[0]) return [{ key: 'ip', label: 'İlk iyonlaşma enerjisi (dikey)', value: d.ip[0].E_eV, unit: 'eV', kind: 'plain', digits: 3 }];
    if (x.kind === 'casscf' && d.states.length > 1) { const s = d.states[1]; return [{ key: 'cas1', label: 'İlk uyarılma enerjisi (dikey)', value: d.nevpt2 && Number.isFinite(s.dE_nevpt2_eV) ? s.dE_nevpt2_eV : s.dE_eV, unit: 'eV', kind: 'plain', digits: 3 }]; }
    return [];
  }

  M3D.CalcCorr = {
    JOBS, NO_PROPS, NO_FIELD, MAX_ACTIVE, NBF_LIMIT, NBF_LIMIT_MP2, EOM_LIMIT, CAS_SELECT, SCHEMES, SCHEME, TAB_LABEL, COST,
    defaults, SETUP_KEYS, STRUCTURE_KEYS, isCorr, isDouble, fittedCC, activePairs, usesBasis, hasGradient, levelExtras, stepOptions, validate, cost, corrSeconds, memMB, sanitize, resetStructure, fixTitle, inputRows,
    parseBasisText, basisInfo, components, rangeText, fragmentsOf, parseOrbitals, parseLabels, parseWeights, determinants, spinStates, activeSize, compositeBasis, formulaOf,
    buildSetup, extract, summaryLine, summaryRows, occupationSVG, stateOccupations, strongly, photoelectron, render,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcCorr;
})(typeof window !== 'undefined' ? window : globalThis);
