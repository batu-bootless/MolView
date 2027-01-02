/*
 * ADMET çekirdek hesabı (M3D.AdmetCore): saf işlevler, DOM yok, ağ yok.
 *
 *   AdmetCore.run(facts, { ph })  → { ph, at, rows:[…], counts, warnings }
 *   AdmetCore.mpo(v)              → { score, terms:[{ key, value, t }] }  (merkezî sinir sistemi puanı)
 *   AdmetCore.filters(v)          → { lipinski, veber, ghose, egan, muegge, ro3 }
 *
 * facts (arayüz tarafından js/chem-worker.js ve js/pka.js çıktılarından kurulur):
 *   { smiles, inchikey, formula, charge, bonds, qed, logS, d:{ RDKit tanımlayıcıları },
 *     alerts:{ pains:[ad], unwanted:[ad], genotox:[{n,mech}] },
 *     pka:{ sites:[{kind,group,pka}], logD, pI } | null }
 *
 * Her satır kanıtıyla döner: hangi yöntem, hangi kaynak, hangi eşik, uygulanabilirlik alanı ne.
 * Hesaplanamayan uç nokta `status:'none'` döner; değeri null'dır, sıfır değildir.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const EP = M3D.AdmetEndpoints || (typeof require === 'function' ? require('./admet-endpoints.js') : null);

  const VERSION = 'admet-1.0';
  const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  const round = (x, d = 2) => (num(x) == null ? null : Number(x.toFixed(d)));
  /** Doğrusal arzu edilirlik: a'da 1, b'de 0 (a<b ise azalan, a>b ise artan). */
  const ramp = (x, a, b) => {
    if (num(x) == null) return null;
    if (a < b) return x <= a ? 1 : x >= b ? 0 : (b - x) / (b - a);
    return x >= a ? 1 : x <= b ? 0 : (x - b) / (a - b);
  };

  /* ---------------- Merkezî sinir sistemi çok ölçütlü puanı ----------------
   * Wager ve ark., ACS Chem. Neurosci. 1, 435 (2010), Tablo 1. Altı özellik, her biri 0–1;
   * kırılma noktaları arasında doğrusal. TPSA tepe işlevidir (20/40 – 90/120).
   */
  function mpo({ logP, logD, mw, tpsa, hbd, pkaBase }) {
    const hump = (x) => {
      if (num(x) == null) return null;
      if (x > 40 && x <= 90) return 1;
      if (x <= 20 || x > 120) return 0;
      return x <= 40 ? (x - 20) / 20 : (120 - x) / 30;
    };
    const terms = [
      { key: 'logP', label: 'Yağ severlik (logP)', value: num(logP), t: ramp(logP, 3, 5) },
      { key: 'logD', label: 'Dağılma katsayısı logD (7,4)', value: num(logD), t: ramp(logD, 2, 4) },
      { key: 'mw', label: 'Kütle', value: num(mw), t: ramp(mw, 360, 500) },
      { key: 'tpsa', label: 'Kutupsal yüzey (TPSA)', value: num(tpsa), t: hump(tpsa) },
      { key: 'hbd', label: 'Hidrojen bağı vericisi', value: num(hbd), t: ramp(hbd, 0.5, 3.5) },
      // Bazik merkez yoksa bu terim tam puandır: pKa ≤ 8 ölçütü kendiliğinden sağlanır.
      { key: 'pka', label: 'En bazik pKa', value: num(pkaBase), t: num(pkaBase) == null ? 1 : ramp(pkaBase, 8, 10) },
    ];
    const known = terms.filter((t) => t.t != null);
    const score = known.length === terms.length ? known.reduce((s, t) => s + t.t, 0) : null;
    return { score: round(score, 2), terms, missing: terms.filter((t) => t.t == null).map((t) => t.key) };
  }

  /* ---------------- Kural tabanlı süzgeçler ----------------
   * Her süzgeç { ok, viol:[metin], n } döner: n ihlal sayısı, viol ihlal edilen ölçütler.
   */
  function filters(v) {
    const { mw, logP, hbd, hba, tpsa, rotb, mr, atoms, rings, carbons, hetero } = v;
    const test = (list) => {
      const viol = list.filter(([, ok]) => ok === false).map(([t]) => t);
      const unknown = list.filter(([, ok]) => ok == null).map(([t]) => t);
      return { n: viol.length, viol, unknown, ok: unknown.length ? null : viol.length === 0 };
    };
    const le = (x, lim) => (num(x) == null ? null : x <= lim);
    const ge = (x, lim) => (num(x) == null ? null : x >= lim);
    const between = (x, lo, hi) => (num(x) == null ? null : x >= lo && x <= hi);

    const lip = test([
      ['kütle ≤ 500 g/mol', le(mw, 500)], ['logP ≤ 5', le(logP, 5)],
      ['verici ≤ 5', le(hbd, 5)], ['alıcı ≤ 10', le(hba, 10)],
    ]);
    lip.ok = lip.unknown.length ? null : lip.n <= 1;     // en çok bir ihlale izin verilir
    return {
      lipinski: lip,
      veber: test([['dönebilen bağ ≤ 10', le(rotb, 10)], ['TPSA ≤ 140 Å²', le(tpsa, 140)]]),
      egan: test([['TPSA ≤ 131,6 Å²', le(tpsa, 131.6)], ['logP ≤ 5,88', le(logP, 5.88)]]),
      ghose: test([
        ['kütle 160–480 g/mol', between(mw, 160, 480)], ['logP −0,4 … 5,6', between(logP, -0.4, 5.6)],
        ['molar kırılma 40–130', between(mr, 40, 130)], ['atom sayısı 20–70', between(atoms, 20, 70)],
      ]),
      muegge: test([
        ['kütle 200–600 g/mol', between(mw, 200, 600)], ['logP −2 … 5', between(logP, -2, 5)],
        ['TPSA ≤ 150 Å²', le(tpsa, 150)], ['halka ≤ 7', le(rings, 7)],
        ['karbon > 4', num(carbons) == null ? null : carbons > 4], ['heteroatom > 1', num(hetero) == null ? null : hetero > 1],
        ['dönebilen bağ ≤ 15', le(rotb, 15)], ['alıcı ≤ 10', le(hba, 10)], ['verici ≤ 5', le(hbd, 5)],
      ]),
      ro3: test([
        ['kütle ≤ 300 g/mol', le(mw, 300)], ['logP ≤ 3', le(logP, 3)],
        ['verici ≤ 3', le(hbd, 3)], ['alıcı ≤ 3', le(hba, 3)], ['dönebilen bağ ≤ 3', le(rotb, 3)],
      ]),
      _ge: ge,
    };
  }

  /**
   * Kural radarları: her süzgecin yayımlanmış alt/üst sınırları ve molekülün değerleri.
   * Sınırlar süzgeçlerin kaynaklarındandır; alt sınırı olmayan ölçütte lo = null (eksen sıfırdan başlar).
   * Çizim js/admet-studio.js'te; burada yalnız sayılar vardır.
   */
  const RULE_AXES = {
    lipinski: { name: 'Beşler kuralı', src: 'Lipinski ve ark. 1997', ax: [
      { k: 'MK', key: 'mw', lo: null, hi: 500, unit: 'g/mol' }, { k: 'logP', key: 'logP', lo: null, hi: 5 },
      { k: 'Verici', key: 'hbd', lo: null, hi: 5 }, { k: 'Alıcı', key: 'hba', lo: null, hi: 10 }] },
    veber: { name: 'Ağızdan biyoyararlanım ölçütleri', src: 'Veber ve ark. 2002', ax: [
      { k: 'Dönebilen bağ', key: 'rotb', lo: null, hi: 10 }, { k: 'TPSA', key: 'tpsa', lo: null, hi: 140, unit: 'Å²' }] },
    egan: { name: 'Pasif emilim bölgesi', src: 'Egan ve ark. 2000', ax: [
      { k: 'TPSA', key: 'tpsa', lo: null, hi: 131.6, unit: 'Å²' }, { k: 'logP', key: 'logP', lo: null, hi: 5.88 }] },
    ghose: { name: 'Nitelikli aralık süzgeci', src: 'Ghose ve ark. 1999', ax: [
      { k: 'MK', key: 'mw', lo: 160, hi: 480, unit: 'g/mol' }, { k: 'logP', key: 'logP', lo: -0.4, hi: 5.6 },
      { k: 'Molar kırılma', key: 'mr', lo: 40, hi: 130 }, { k: 'Atom', key: 'atoms', lo: 20, hi: 70 }] },
    muegge: { name: 'İlaç benzeri yapı süzgeci', src: 'Muegge ve ark. 2001', ax: [
      { k: 'MK', key: 'mw', lo: 200, hi: 600, unit: 'g/mol' }, { k: 'logP', key: 'logP', lo: -2, hi: 5 },
      { k: 'TPSA', key: 'tpsa', lo: null, hi: 150, unit: 'Å²' }, { k: 'Halka', key: 'rings', lo: null, hi: 7 },
      { k: 'Karbon', key: 'carbons', lo: 5, hi: null }, { k: 'Heteroatom', key: 'hetero', lo: 2, hi: null },
      { k: 'Dönebilen bağ', key: 'rotb', lo: null, hi: 15 }, { k: 'Alıcı', key: 'hba', lo: null, hi: 10 },
      { k: 'Verici', key: 'hbd', lo: null, hi: 5 }] },
    ro3: { name: 'Üçler kuralı', src: 'Congreve ve ark. 2003', ax: [
      { k: 'MK', key: 'mw', lo: null, hi: 300, unit: 'g/mol' }, { k: 'logP', key: 'logP', lo: null, hi: 3 },
      { k: 'Verici', key: 'hbd', lo: null, hi: 3 }, { k: 'Alıcı', key: 'hba', lo: null, hi: 3 },
      { k: 'Dönebilen bağ', key: 'rotb', lo: null, hi: 3 }] },
  };

  /** Süzgeç değerleri: run() ile aynı tanımlayıcılardan. */
  function ruleValues(facts) {
    const f = facts || {};
    const d = f.d || {};
    return {
      mw: num(d.amw), logP: num(d.CrippenClogP), hbd: num(d.NumHBD), hba: num(d.NumHBA),
      tpsa: num(d.tpsa), rotb: num(d.NumRotatableBonds), mr: num(d.CrippenMR),
      atoms: num(d.NumAtoms), rings: num(d.NumRings),
      carbons: num(d.NumHeavyAtoms) != null && num(d.NumHeteroatoms) != null ? d.NumHeavyAtoms - d.NumHeteroatoms : null,
      hetero: num(d.NumHeteroatoms),
    };
  }

  /**
   * Bir kuralın radar verisi: eksen başına değer, sınırlar ve çizim aralığı.
   *   → { id, name, src, axes:[{ k, unit, value, lo, hi, dLo, dHi, t, tLo, tHi, ok }] }
   * t, tLo, tHi 0–1 arası çizim yarıçaplarıdır; değer yoksa t null olur (eksen boş bırakılır).
   */
  function ruleRadar(id, facts) {
    const def = RULE_AXES[id];
    if (!def) return null;
    const v = ruleValues(facts);
    const axes = def.ax.map((a) => {
      const value = num(v[a.key]);
      const lo = a.lo == null ? null : a.lo;
      const hi = a.hi == null ? null : a.hi;
      // Çizim aralığı: sınırların dışına çıkan değer de görünsün diye iki yana pay bırakılır
      const base = hi != null && lo != null ? hi - lo : hi != null ? hi : lo;
      const pad = Math.abs(base) * 0.45 || 1;
      let dLo = lo != null ? lo - pad : hi != null ? Math.min(0, hi - 1.45 * Math.abs(hi || 1)) : 0;
      let dHi = hi != null ? hi + pad : lo != null ? lo + 2 * pad : 1;
      if (value != null) { dLo = Math.min(dLo, value - pad * 0.15); dHi = Math.max(dHi, value + pad * 0.15); }
      const span = dHi - dLo || 1;
      const t01 = (x) => (x == null ? null : Math.max(0, Math.min(1, (x - dLo) / span)));
      const ok = value == null ? null : (lo == null || value >= lo) && (hi == null || value <= hi);
      return { k: a.k, unit: a.unit || '', value, lo, hi, dLo, dHi, t: t01(value), tLo: lo == null ? 0 : t01(lo), tHi: hi == null ? 1 : t01(hi), ok };
    });
    return { id, name: def.name, src: def.src, axes };
  }

  const RULE_IDS = Object.keys(RULE_AXES);

  /* ---------------- Yayımlanmış denklemler ---------------- */
  /** Deri geçirgenliği: log Kp (cm/s) = −6,3 + 0,71·logP − 0,0061·MK (Potts ve Guy, 1992). */
  const skinKp = (logP, mw) => (num(logP) == null || num(mw) == null ? null : -6.3 + 0.71 * logP - 0.0061 * mw);
  /** Sucul akut: log LC50 (mmol/L) = −0,85·logKow + 1,58 (balık, 96 s); mg/L'ye kütleyle çevrilir. */
  function aquatic(logKow, mw) {
    if (num(logKow) == null || num(mw) == null) return { lc50: null, cat: null, inDomain: false };
    const inDomain = logKow <= 5;
    const lc50 = Math.pow(10, -0.85 * logKow + 1.58) * mw;
    const cat = inDomain ? (lc50 <= 1 ? 1 : lc50 <= 10 ? 2 : lc50 <= 100 ? 3 : 0) : null;
    return { lc50, cat, inDomain };
  }
  /** log S (mol/L) → mg/L. */
  const solMgL = (logS, mw) => (num(logS) == null || num(mw) == null ? null : Math.pow(10, logS) * mw * 1000);

  /* ---------------- Satır kurucu ---------------- */
  function row(id, o) {
    const def = EP ? EP.byId(id) : null;
    const base = {
      id,
      cat: def ? def.cat : '',
      name: def ? def.name : id,
      kind: def ? def.kind : 'none',
      unit: def ? def.unit || '' : '',
      dec: def && def.dec != null ? def.dec : 2,
      method: def ? def.method || null : null,
      info: def ? def.info || '' : '',
      thr: def ? def.thr || '' : '',
      thrSrc: def ? def.thrSrc || '' : '',
      risk: def ? def.risk || null : null,
      status: 'ok',
      value: null,
      text: '',
      sub: '',
      flag: null,                 // 'good' | 'warn' | 'bad' | null (eşik yoksa renk yok)
      ad: null,                   // { status: 'in'|'edge'|'out'|'unknown', why }
      detail: null,
      why: def && def.why ? def.why : '',
    };
    if (def && def.kind === 'none') {
      base.status = 'none';
      return Object.assign(base, o || {});
    }
    return Object.assign(base, o || {});
  }

  const notComputed = (id, why) => row(id, { status: 'none', value: null, text: '', why: why || (EP && EP.byId(id) ? EP.byId(id).why : '') });

  /**
   * Bütün uç noktaları hesaplar. Hesaplanamayanlar da satır olarak döner (status 'none').
   */
  function run(facts, { ph = 7.4 } = {}) {
    const f = facts || {};
    const d = f.d || {};
    const warnings = [];
    const rows = [];
    /* Yapı standardizasyonu kullanıcıya bırakılır: değerler verilen yapı için hesaplanır, durumu açıkça söylenir. */
    if (String(f.smiles || '').indexOf('.') >= 0) warnings.push('Yapıda birden çok parça var (tuz, çözücü ya da karşı iyon): değerler bütün parçaları kapsar.');
    if (num(d.NumUnspecifiedAtomStereoCenters) > 0) warnings.push('Stereomerkezlerin bir bölümü belirsiz: kullanılan yöntemler topolojiktir, stereoizomerleri birbirinden ayırmaz.');
    if (num(f.charge) != null && num(f.charge) !== 0) warnings.push('Yapı yüklü: nötr türler için türetilmiş modeller bu yapıda alan dışı sayılır.');
    const add = (r) => rows.push(r);

    const mw = num(d.amw);
    const logP = num(d.CrippenClogP);
    const tpsa = num(d.tpsa);
    const hbd = num(d.NumHBD);
    const hba = num(d.NumHBA);
    const rotb = num(d.NumRotatableBonds);
    const heavy = num(d.NumHeavyAtoms);
    const logS = num(f.logS);
    const charge = num(f.charge);
    const pka = f.pka || null;
    const logD = pka && num(pka.logD) != null ? num(pka.logD) : null;
    const pkaBase = pka && num(pka.base) != null ? num(pka.base) : null;
    const pkaAcid = pka && num(pka.acid) != null ? num(pka.acid) : null;

    /* --- Fizikokimyasal (doğrudan hesap) --- */
    const plain = (id, value, text) => add(row(id, { value: num(value), text: text != null ? text : undefined }));
    add(row('formula', { value: null, text: f.formula || '', status: f.formula ? 'ok' : 'none', why: f.formula ? '' : 'Formül bu yapıdan çıkarılamadı.' }));
    plain('mw', mw);
    plain('exactMass', d.exactmw);
    plain('heavyAtoms', heavy);
    plain('atoms', d.NumAtoms);
    plain('bonds', f.bonds);
    plain('charge', charge);
    plain('hbd', hbd);
    plain('hba', hba);
    plain('tpsa', tpsa);
    plain('wlogp', logP);
    plain('mr', d.CrippenMR);
    plain('rotatable', rotb);
    plain('rings', d.NumRings);
    plain('aromaticRings', d.NumAromaticRings);
    plain('heterocycles', d.NumHeterocycles);
    plain('heteroatoms', d.NumHeteroatoms);
    plain('fsp3', d.FractionCSP3);
    add(row('stereocenters', {
      value: num(d.NumAtomStereoCenters),
      sub: num(d.NumUnspecifiedAtomStereoCenters) ? `${d.NumUnspecifiedAtomStereoCenters} merkez belirsiz` : '',
    }));
    plain('labuteASA', d.labuteASA);

    /* --- QED --- */
    add(row('qed', { value: num(f.qed) }));

    /* --- Çözünürlük --- */
    const solAd = logP == null ? { status: 'unknown', why: 'logP hesaplanamadı.' }
      : (mw > 700 || (charge !== null && charge !== 0))
        ? { status: 'out', why: 'Model nötr ve küçük moleküller içindir; bu yapı yüklü ya da çok büyük.' }
        : { status: 'in', why: 'Nötr küçük molekül: modelin eğitim alanı içinde.' };
    add(row('logS', {
      value: round(logS, 2),
      ad: solAd,
      sub: logS == null ? '' : logS < -6 ? 'çok az çözünür' : logS < -4 ? 'az çözünür' : logS < -2 ? 'orta' : 'iyi çözünür',
      flag: logS == null ? null : logS < -6 ? 'bad' : logS < -4 ? 'warn' : 'good',
      detail: { note: 'Sınıf sınırları: −6 ve altı çok az, −6…−4 az, −4…−2 orta, −2 üstü iyi çözünür (Delaney 2004 sınıfları).' },
    }));
    add(row('solMgL', { value: round(solMgL(logS, mw), 3), ad: solAd }));

    /* --- pKa / logD --- */
    if (pka) {
      add(row('logD', { value: round(logD, 2), sub: `pH ${String(ph).replace('.', ',')}`, ad: { status: 'in', why: 'Kestirilen pKa değerlerinden türetilir (±1 pKa belirsizlik).' } }));
      add(row('pkaAcid', { value: round(pkaAcid, 2), status: pkaAcid == null ? 'none' : 'ok', why: pkaAcid == null ? 'Yapıda kestirilebilir asidik merkez bulunamadı.' : '' }));
      add(row('pkaBase', { value: round(pkaBase, 2), status: pkaBase == null ? 'none' : 'ok', why: pkaBase == null ? 'Yapıda kestirilebilir bazik merkez bulunamadı.' : '' }));
      add(row('pI', { value: round(pka.pI, 2), status: num(pka.pI) == null ? 'none' : 'ok', why: num(pka.pI) == null ? 'Yükün sıfırlandığı bir pH yok (yapı bütün pH\'larda yüklü ya da yüksüz).' : '' }));
    } else {
      for (const id of ['logD', 'pkaAcid', 'pkaBase', 'pI']) add(notComputed(id, 'pKa kestirimi bu yapı için yapılamadı (yapı okunamadı ya da iyonlaşabilir merkez bulunamadı).'));
    }

    /* --- Süzgeçler --- */
    const carbons = num(heavy) != null && num(d.NumHeteroatoms) != null ? heavy - d.NumHeteroatoms : null;
    const F = filters({ mw, logP, hbd, hba, tpsa, rotb, mr: num(d.CrippenMR), atoms: num(d.NumAtoms), rings: num(d.NumRings), carbons, hetero: num(d.NumHeteroatoms) });
    const filterRow = (id, r, okText, failText) => add(row(id, {
      value: r.n,
      text: r.ok == null ? '' : r.ok ? okText : failText(r),
      status: r.ok == null ? 'none' : 'ok',
      why: r.ok == null ? `Gerekli tanımlayıcılar hesaplanamadı: ${r.unknown.join(', ')}.` : '',
      flag: r.ok == null ? null : r.ok ? 'good' : r.n > 1 ? 'bad' : 'warn',
      detail: { viol: r.viol },
    }));
    filterRow('lipinski', F.lipinski, 'Uygun', (r) => `${r.n} ihlal`);
    filterRow('veber', F.veber, 'Uygun', (r) => `${r.n} ihlal`);
    filterRow('ghose', F.ghose, 'Uygun', (r) => `${r.n} ihlal`);
    filterRow('egan', F.egan, 'Uygun', (r) => `${r.n} ihlal`);
    filterRow('muegge', F.muegge, 'Uygun', (r) => `${r.n} ihlal`);
    filterRow('ro3', F.ro3, 'Fragman ölçütlerine uyuyor', (r) => `${r.n} ölçüt dışında`);

    /* --- Uyarı kümeleri --- */
    const al = f.alerts || {};
    const listRow = (id, list, noneText) => {
      const arr = Array.isArray(list) ? list : null;
      if (!arr) return add(notComputed(id, 'Uyarı kümesi yüklenemedi.'));
      return add(row(id, {
        value: arr.length,
        text: arr.length ? `${arr.length} uyarı` : noneText,
        flag: arr.length ? (arr.length > 1 ? 'bad' : 'warn') : 'good',
        detail: { hits: arr },
      }));
    };
    listRow('pains', al.pains, 'Uyarı yok');
    listRow('alerts', al.unwanted, 'Uyarı yok');
    add(notComputed('sa'));

    /* --- Emilim --- */
    add(row('giAbs', {
      value: null,
      text: F.egan.ok == null ? '' : F.egan.ok ? 'Pasif emilim bölgesinde' : 'Bölgenin dışında',
      status: F.egan.ok == null ? 'none' : 'ok',
      why: F.egan.ok == null ? 'TPSA ya da logP hesaplanamadı.' : '',
      flag: F.egan.ok == null ? null : F.egan.ok ? 'good' : 'warn',
      detail: { viol: F.egan.viol },
    }));
    add(row('oralOk', {
      value: null,
      text: F.veber.ok == null ? '' : F.veber.ok ? 'Ölçütlere uyuyor' : `${F.veber.n} ölçüt dışında`,
      status: F.veber.ok == null ? 'none' : 'ok',
      flag: F.veber.ok == null ? null : F.veber.ok ? 'good' : 'warn',
      detail: { viol: F.veber.viol },
    }));
    const kp = skinKp(logP, mw);
    add(row('skinKp', {
      value: round(kp, 2),
      status: kp == null ? 'none' : 'ok',
      ad: kp == null ? null : mw > 500 ? { status: 'out', why: 'Model küçük moleküller içindir; kütle 500 g/mol üzerinde.' } : { status: 'in', why: 'Küçük, nötr moleküller için eğitim alanı içinde.' },
      sub: kp == null ? '' : kp > -5 ? 'göreli hızlı geçiş' : kp < -7 ? 'yavaş geçiş' : 'orta',
    }));
    for (const id of ['caco2', 'mdck', 'pampa', 'hia', 'bioav', 'pgpSub', 'pgpInh']) add(notComputed(id));

    /* --- Dağılım --- */
    const M = mpo({ logP, logD, mw, tpsa, hbd, pkaBase });
    add(row('mpo', {
      value: M.score,
      status: M.score == null ? 'none' : 'ok',
      why: M.score == null ? `Puan için eksik girdi: ${M.missing.join(', ')}.` : '',
      text: M.score == null ? '' : `${M.score.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / 6`,
      flag: M.score == null ? null : M.score >= 4 ? 'good' : M.score >= 3 ? 'warn' : 'bad',
      detail: { terms: M.terms },
    }));
    const cns = [];
    if (tpsa != null) cns.push(['TPSA ≤ 90 Å²', tpsa <= 90]);
    if (hbd != null) cns.push(['verici ≤ 3', hbd <= 3]);
    if (mw != null) cns.push(['kütle ≤ 450 g/mol', mw <= 450]);
    add(row('bbbRule', {
      value: cns.filter(([, ok]) => ok).length,
      text: cns.length ? `${cns.filter(([, ok]) => ok).length} / ${cns.length} gösterge olumlu` : '',
      status: cns.length ? 'ok' : 'none',
      detail: { checks: cns.map(([t, ok]) => ({ t, ok })) },
      ad: { status: 'edge', why: 'Göstergeler merkezî sinir sistemi ilaçlarının özellik dağılımından gelir; geçiş kanıtı değildir, taşıyıcı ve dışa atım etkileri hesaba katılmaz.' },
    }));
    for (const id of ['ppb', 'fu', 'vdss', 'bbbProb', 'bpRatio']) add(notComputed(id));

    /* --- Metabolizma --- */
    const bioactMech = /biyoaktivasyon|nitroredik|N-hidroksil|indirgenme|α-hidroksilasyon|radikal|ara ürün/i;
    const gx = Array.isArray(al.genotox) ? al.genotox : null;
    if (gx) {
      const hits = gx.filter((g) => bioactMech.test(g.mech || ''));
      add(row('bioact', {
        value: hits.length,
        text: hits.length ? `${hits.length} uyarı` : 'Uyarı yok',
        flag: hits.length ? 'warn' : 'good',
        detail: { hits },
      }));
    } else add(notComputed('bioact', 'Uyarı kümesi yüklenemedi.'));
    for (const id of ['cyp1a2i', 'cyp2c9i', 'cyp2c19i', 'cyp2d6i', 'cyp3a4i', 'cyp2c9s', 'cyp2d6s', 'cyp3a4s', 'micStab', 'clint', 'metabolites']) add(notComputed(id));

    /* --- Atılım --- */
    for (const id of ['cl', 'clRenal', 'halfLife', 'oct2', 'urine']) add(notComputed(id));

    /* --- Toksisite --- */
    if (gx) {
      add(row('genotox', {
        value: gx.length,
        text: gx.length ? `${gx.length} uyarı` : 'Bilinen uyarı yok',
        flag: gx.length ? 'bad' : 'good',
        detail: { hits: gx },
        ad: { status: 'edge', why: 'Uyarı yokluğu güvenlik kanıtı değildir; deneysel doğrulama gerekir.' },
      }));
    } else add(notComputed('genotox', 'Uyarı kümesi yüklenemedi.'));
    const aq = aquatic(logP, mw);
    add(row('aquatic', {
      value: aq.cat,
      text: aq.cat == null ? '' : aq.cat === 0 ? 'Sınıflandırılmadı (>100 mg/L)' : `Akut ${aq.cat}`,
      status: aq.cat == null ? 'none' : 'ok',
      why: aq.cat == null ? 'Uygulanabilirlik alanı dışı (logKow > 5) ya da logP hesaplanamadı.' : '',
      flag: aq.cat == null ? null : aq.cat === 1 ? 'bad' : aq.cat ? 'warn' : 'good',
      ad: { status: aq.inDomain ? 'in' : 'out', why: aq.inDomain ? 'logKow ≤ 5: temel narkoz denkleminin alanı içinde.' : 'logKow > 5: denklemin alanı dışında.' },
    }));
    add(row('lc50', {
      value: aq.inDomain ? round(aq.lc50, aq.lc50 < 10 ? 2 : 0) : null,
      status: aq.inDomain ? 'ok' : 'none',
      why: aq.inDomain ? '' : 'Uygulanabilirlik alanı dışı (logKow > 5).',
      ad: { status: aq.inDomain ? 'in' : 'out', why: 'Temel (en düşük) toksisite; özgül mekanizmalar daha toksik olabilir.' },
    }));
    const bio = logP == null ? null : logP >= 4.5;
    add(row('bioaccum', {
      value: null,
      text: bio == null ? '' : bio ? 'İşaretlendi' : 'Beklenmiyor',
      status: bio == null ? 'none' : 'ok',
      flag: bio == null ? null : bio ? 'warn' : 'good',
      sub: logP == null ? '' : `logKow ${logP.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    }));
    for (const id of ['herg', 'ames', 'dili', 'carcino', 'ld50', 'mtd', 'skinSens', 'respTox', 'cytotox', 'nr']) add(notComputed(id));

    const counts = {
      total: rows.length,
      computed: rows.filter((r) => r.status === 'ok').length,
      none: rows.filter((r) => r.status === 'none').length,
      concern: rows.filter((r) => r.flag === 'bad').length,
    };
    return { version: VERSION, ph, at: new Date().toISOString(), smiles: f.smiles || '', inchikey: f.inchikey || '', rows, counts, warnings };
  }

  /** Kategoriye göre satırlar (ekran ve dışa aktarma için). */
  function byCat(result) {
    const out = new Map();
    for (const r of result.rows) {
      if (!out.has(r.cat)) out.set(r.cat, []);
      out.get(r.cat).push(r);
    }
    return out;
  }

  const api = { run, byCat, mpo, filters, ruleRadar, ruleValues, RULE_IDS, RULE_AXES, skinKp, aquatic, solMgL, ramp, VERSION };
  M3D.AdmetCore = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
