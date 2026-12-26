/*
 * Hesap ekranı verileri: yöntemler, fonksiyoneller, dispersiyon, temel setler, iş türleri, yakınsama
 * düzeyleri, frekans ölçek çarpanları, çözücü modelleri, hata açıklamaları ve hazır şablonlar.
 *
 * Fonksiyonel tablosu sürücüdeki engines/driver/molview_qm/level.py FUNCTIONALS ile aynıdır (izinli
 * dispersiyonlar parametre kütüphanelerinde gerçekten bulunanlardır; birim testi iki tabloyu karşılaştırır).
 * Temel set kapsamı ve temel fonksiyon sayıları js/data/basis-table.js'den gelir (motorun kendisinden üretilir).
 * Yarı-ampirik element kapsamları motorun kendi parametre listesiyle sınanarak çıkarıldı (2026-12-12).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const SYMBOLS = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr '
    + 'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu '
    + 'Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn').split(' ');
  const Z = Object.fromEntries(SYMBOLS.map((s, i) => [s, i + 1]));
  const range = (a, b) => SYMBOLS.slice(a - 1, b);
  const LANTH = new Set(range(58, 70)); // Ce–Yb: yarı-ampirik yöntemlerde yalnızca nokta yük (sparkle) modeli var

  const NDDO_ALL = SYMBOLS.filter((s) => Z[s] <= 83 || s === 'Rn').filter((s) => !LANTH.has(s));
  const COVER = {
    gfnff: SYMBOLS, gfn2: SYMBOLS, gfn1: SYMBOLS, mlpot: SYMBOLS,
    pm7: NDDO_ALL, pm6: NDDO_ALL, 'pm6-d3h4': NDDO_ALL,
    am1: 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Zn Ga Ge As Se Br Kr Rb Sr Mo In Sn Sb Te I Xe Cs Ba Hg Tl Pb Bi'.split(' '),
    pm3: 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Zn Ga Ge As Se Br Kr Rb Sr Cd In Sn Sb Te I Xe Cs Ba Hg Tl Pb Bi'.split(' '),
    rm1: 'H C N O F P S Cl Br I'.split(' '),
  };

  const ALL3 = ['none', 'd3zero', 'd3bj', 'd4'];

  /* ---------- Yöntemler ---------- */
  // family: ff (kuvvet alanı) | ml (öğrenmeli kuvvet alanı) | tb (sıkı bağlanma) | nddo | ab (HF/DFT) | corr (HF üstüne korelasyon)
  const METHODS = [
    { key: 'gfnff', label: 'GFN-FF', family: 'ff', group: 'Kuvvet alanı', maxAtoms: 10000, desc: 'Çok hızlı, bütün periyodik tablo; büyük yapılar ve ön iyileştirme' },
    { key: 'mlpot', label: 'Öğrenmeli kuvvet alanı', family: 'ml', group: 'Kuvvet alanı', maxAtoms: 20000, addon: 'mlpot', needsModel: true, desc: 'Eğitilmiş bir modelden enerji ve kuvvet; kuantum yöntemlerinden kat kat hızlı. Model dosyasını siz seçersiniz (Ayarlar › Hesap motorları); elektronik özellikler (orbital, dipol, yük) bu yöntemde yoktur' },
    { key: 'gfn2', label: 'GFN2', family: 'tb', group: 'Yarı-ampirik', maxAtoms: 1000, desc: 'Hızlı ve genel amaçlı; geometri, konformer, bütün periyodik tablo' },
    { key: 'gfn1', label: 'GFN1', family: 'tb', group: 'Yarı-ampirik', maxAtoms: 1000, desc: 'GFN2\'nin öncülü; bazı metal komplekslerinde daha kararlı' },
    { key: 'pm7', label: 'PM7', family: 'nddo', group: 'Yarı-ampirik', maxAtoms: 1000, desc: 'Oluşum ısısı; organik ve inorganik yapılar' },
    { key: 'pm6', label: 'PM6', family: 'nddo', group: 'Yarı-ampirik', maxAtoms: 1000, desc: 'Geniş element kapsamı' },
    { key: 'pm6-d3h4', label: 'PM6-D3H4', family: 'nddo', group: 'Yarı-ampirik', maxAtoms: 1000, desc: 'Dispersiyon ve hidrojen bağı düzeltmeli PM6; etkileşim enerjileri' },
    { key: 'am1', label: 'AM1', family: 'nddo', group: 'Yarı-ampirik', maxAtoms: 1000, desc: 'Klasik yöntem; karşılaştırma için' },
    { key: 'pm3', label: 'PM3', family: 'nddo', group: 'Yarı-ampirik', maxAtoms: 1000, desc: 'Klasik yöntem; karşılaştırma için' },
    { key: 'rm1', label: 'RM1', family: 'nddo', group: 'Yarı-ampirik', maxAtoms: 1000, desc: 'Organik moleküller (H, C, N, O, F, P, S, Cl, Br, I)' },
    { key: 'hf', label: 'Hartree–Fock', family: 'ab', group: 'Ab initio', desc: 'Korelasyonsuz başlangıç düzeyi; dispersiyon düzeltmesiyle kullanılabilir' },
    { key: 'dft', label: 'DFT', family: 'ab', group: 'Ab initio', desc: 'Yoğunluk fonksiyoneli kuramı; doğruluk ve hız dengesi' },
    { key: 'mp2', label: 'MP2', family: 'corr', group: 'Korelasyonlu', desc: 'İkinci derece tedirgeme kuramı; enerji, iyileştirme ve frekans' },
    { key: 'ri-mp2', label: 'RI-MP2', family: 'corr', group: 'Korelasyonlu', desc: 'Yardımcı temel setle hızlandırılmış MP2; yalnız enerji, büyük moleküller' },
    { key: 'scs-mp2', label: 'SCS-MP2', family: 'corr', group: 'Korelasyonlu', desc: 'Spin bileşenleri ölçeklenmiş MP2 (6/5 ve 1/3); tepkime ve etkileşim enerjilerinde çoğunlukla MP2\'den iyi; yalnız enerji' },
    ...[
      ['b2plyp', 'B2PLYP', '%53 tam değiş-tokuş, %27 MP2 korelasyonu; termokimya ve tepkime enerjileri', ALL3, 'd3bj'],
      ['mpw2plyp', 'mPW2PLYP', 'B2PLYP benzeri; zayıf etkileşimlerde daha dengeli değiş-tokuş', ALL3, 'd3bj'],
      ['b2gp-plyp', 'B2GP-PLYP', '%65 tam değiş-tokuş; engel yükseklikleri için genel amaçlı', ALL3, 'd3bj'],
      ['pbe0-dh', 'PBE0-DH', 'Uydurulmuş katsayısı olmayan çift melez', ['none', 'd4'], 'd4'],
      ['dsd-pbep86', 'DSD-PBEP86', 'Spin bileşenleri ölçekli; katsayıları D3(BJ) ile birlikte uydurulmuştur', ['d3bj'], 'd3bj'],
      ['revdsd-pbep86', 'revDSD-PBEP86', 'Geniş bir başvuru kümesine yeniden uydurulmuş; termokimyada en doğru fonksiyonellerden; D4 ile kullanılır', ['d4'], 'd4'],
    ].map(([key, label, desc, disp, defDisp]) => ({ key, label, family: 'corr', group: 'Çift melez DFT', dh: true, disp, defDisp, desc: `${desc}; yalnız enerji` })),
    { key: 'ccsd', label: 'CCSD', family: 'corr', group: 'Korelasyonlu', desc: 'Birli ve ikili uyarılmalı bağlı küme; enerji, küçük moleküllerde iyileştirme' },
    { key: 'ccsd(t)', label: 'CCSD(T)', family: 'corr', group: 'Korelasyonlu', desc: 'Tek başvurulu moleküllerde başvuru düzeyi; büyük temel setle kullanılmalı, maliyeti hızla artar' },
  ];
  const METHOD = Object.fromEntries(METHODS.map((m) => [m.key, m]));
  // Sürücüdeki level.CORRELATED (ve DOUBLE_HYBRID) ile CORR_GRADIENT
  const CORRELATED = METHODS.filter((m) => m.family === 'corr').map((m) => m.key);
  const CORR_GRADIENT = ['mp2', 'ccsd', 'ccsd(t)'];

  /* ---------- Fonksiyoneller ---------- */
  // [anahtar, görünen ad, basamak, izinli dispersiyonlar, gömülü düzeltme]
  const FUNC_ROWS = [
    ['svwn', 'SVWN', 'LDA', ['none'], null],
    ['pbe', 'PBE', 'GGA', ALL3, null],
    ['blyp', 'BLYP', 'GGA', ALL3, null],
    ['bp86', 'BP86', 'GGA', ALL3, null],
    ['pw91', 'PW91', 'GGA', ['none', 'd3bj', 'd4'], null],
    ['b97-d', 'B97-D', 'GGA', ALL3, null],
    ['tpss', 'TPSS', 'meta-GGA', ALL3, null],
    ['m06-l', 'M06-L', 'meta-GGA', ['none', 'd3zero', 'd4'], null],
    ['scan', 'SCAN', 'meta-GGA', ALL3, null],
    ['r2scan', 'r²SCAN', 'meta-GGA', ['none', 'd3bj', 'd4'], null],
    ['b3lyp', 'B3LYP', 'Hibrit', ALL3, null],
    ['b3pw91', 'B3PW91', 'Hibrit', ALL3, null],
    ['pbe0', 'PBE0', 'Hibrit', ALL3, null],
    ['tpssh', 'TPSSh', 'Hibrit', ALL3, null],
    ['m06', 'M06', 'Hibrit', ['none', 'd3zero', 'd4'], null],
    ['m06-2x', 'M06-2X', 'Hibrit', ['none', 'd3zero'], null],
    ['b97-1', 'B97-1', 'Hibrit', ['none', 'd3zero', 'd3bj'], null],
    ['cam-b3lyp', 'CAM-B3LYP', 'Aralık ayrımlı hibrit', ALL3, null],
    ['lc-wpbe', 'LC-ωPBE', 'Aralık ayrımlı hibrit', ALL3, null],
    ['hse06', 'HSE06', 'Aralık ayrımlı hibrit', ALL3, null],
    ['wb97x', 'ωB97X', 'Aralık ayrımlı hibrit', ['none'], null],
    ['wb97x-d', 'ωB97X-D', 'Aralık ayrımlı hibrit', ['none'], 'chg'],
    ['wb97x-d3bj', 'ωB97X-D3(BJ)', 'Aralık ayrımlı hibrit', ['none'], 'd3bj'],
    ['wb97x-v', 'ωB97X-V', 'Aralık ayrımlı hibrit', ['none'], 'vv10'],
    ['wb97m-v', 'ωB97M-V', 'Aralık ayrımlı hibrit', ['none'], 'vv10'],
  ];
  const FUNCTIONALS = FUNC_ROWS.map(([key, label, rung, disp, builtin]) => ({
    key, label, rung, disp, builtin,
    defDisp: builtin ? 'none' : disp.includes('d3bj') ? 'd3bj' : disp.includes('d3zero') ? 'd3zero' : disp.includes('d4') ? 'd4' : 'none',
  }));
  const FUNCTIONAL = Object.fromEntries(FUNCTIONALS.map((f) => [f.key, f]));
  const RUNGS = ['LDA', 'GGA', 'meta-GGA', 'Hibrit', 'Aralık ayrımlı hibrit'];
  const BUILTIN_NOTE = { chg: 'dispersiyon düzeltmesi fonksiyonelin içinde', d3bj: 'D3(BJ) fonksiyonelin içinde', vv10: 'yerel olmayan VV10 korelasyonu içinde' };

  const DISPERSION = [
    { key: 'none', label: 'Yok' },
    { key: 'd3zero', label: 'D3(0)' },
    { key: 'd3bj', label: 'D3(BJ)' },
    { key: 'd4', label: 'D4' },
  ];
  const DISP_LABEL = Object.fromEntries(DISPERSION.map((d) => [d.key, d.label]));

  /* ---------- Temel setler ---------- */
  const BASES = [
    { key: 'sto-3g', label: 'STO-3G', group: 'En küçük', desc: 'Yalnızca hızlı denemeler için' },
    { key: '3-21g', label: '3-21G', group: 'Pople', desc: 'Küçük, ayrık değerlik' },
    { key: '6-31g', label: '6-31G', group: 'Pople' },
    { key: '6-31g(d)', label: '6-31G(d)', group: 'Pople', desc: 'Ağır atomlarda kutuplanma' },
    { key: '6-31g(d,p)', label: '6-31G(d,p)', group: 'Pople', desc: 'Hidrojende de kutuplanma' },
    { key: '6-31+g(d,p)', label: '6-31+G(d,p)', group: 'Pople', desc: 'Yayınık fonksiyonlu; anyonlar' },
    { key: '6-311g(d,p)', label: '6-311G(d,p)', group: 'Pople', desc: 'Üçlü ayrık değerlik' },
    { key: '6-311+g(2d,p)', label: '6-311+G(2d,p)', group: 'Pople' },
    { key: '6-311++g(d,p)', label: '6-311++G(d,p)', group: 'Pople' },
    { key: 'cc-pvdz', label: 'cc-pVDZ', group: 'Korelasyon tutarlı', desc: 'Korelasyonlu yöntemler için' },
    { key: 'cc-pvtz', label: 'cc-pVTZ', group: 'Korelasyon tutarlı' },
    { key: 'cc-pvqz', label: 'cc-pVQZ', group: 'Korelasyon tutarlı', desc: 'Çok büyük; küçük moleküller' },
    { key: 'aug-cc-pvdz', label: 'aug-cc-pVDZ', group: 'Korelasyon tutarlı', desc: 'Yayınık; zayıf etkileşimler, anyonlar' },
    { key: 'aug-cc-pvtz', label: 'aug-cc-pVTZ', group: 'Korelasyon tutarlı' },
    { key: 'aug-cc-pvqz', label: 'aug-cc-pVQZ', group: 'Korelasyon tutarlı', desc: 'Çok büyük; zayıf etkileşimlerde başvuru' },
    { key: 'cc-pv(d+d)z', label: 'cc-pV(D+d)Z', group: 'Korelasyon tutarlı', desc: 'Al–Ar için sıkı d fonksiyonu eklenmiş' },
    { key: 'cc-pv(t+d)z', label: 'cc-pV(T+d)Z', group: 'Korelasyon tutarlı', desc: 'Al–Ar için sıkı d fonksiyonu eklenmiş' },
    { key: 'cc-pv(q+d)z', label: 'cc-pV(Q+d)Z', group: 'Korelasyon tutarlı', desc: 'Al–Ar için sıkı d fonksiyonu eklenmiş; çok büyük' },
    { key: 'aug-cc-pv(d+d)z', label: 'aug-cc-pV(D+d)Z', group: 'Korelasyon tutarlı', desc: 'Yayınık ve sıkı d fonksiyonlu' },
    { key: 'aug-cc-pv(t+d)z', label: 'aug-cc-pV(T+d)Z', group: 'Korelasyon tutarlı', desc: 'Yayınık ve sıkı d fonksiyonlu' },
    { key: 'aug-cc-pv(q+d)z', label: 'aug-cc-pV(Q+d)Z', group: 'Korelasyon tutarlı', desc: 'Yayınık ve sıkı d fonksiyonlu; çok büyük' },
    { key: 'cc-pwcvdz', label: 'cc-pwCVDZ', group: 'Korelasyon tutarlı', desc: 'Çekirdek elektronlarının korelasyonu için (donmuş çekirdek kapalı)' },
    { key: 'cc-pwcvtz', label: 'cc-pwCVTZ', group: 'Korelasyon tutarlı', desc: 'Çekirdek elektronlarının korelasyonu için; büyük' },
    { key: 'def2-svp', label: 'def2-SVP', group: 'def2 (bütün periyodik tablo)', desc: 'Hızlı ve güvenilir; iyileştirme için önerilir' },
    { key: 'def2-svpd', label: 'def2-SVPD', group: 'def2 (bütün periyodik tablo)', desc: 'Yayınık; uyarılmış durumlar, anyonlar' },
    { key: 'def2-tzvp', label: 'def2-TZVP', group: 'def2 (bütün periyodik tablo)', desc: 'Doğru enerjiler için önerilir' },
    { key: 'def2-tzvpp', label: 'def2-TZVPP', group: 'def2 (bütün periyodik tablo)' },
    { key: 'def2-tzvpd', label: 'def2-TZVPD', group: 'def2 (bütün periyodik tablo)' },
    { key: 'def2-qzvp', label: 'def2-QZVP', group: 'def2 (bütün periyodik tablo)', desc: 'Çok büyük; karşılaştırma hesapları' },
    { key: 'x2c-svpall', label: 'x2c-SVPall', group: 'Göreli, bütün elektronlu', desc: 'X2C Hamiltonyeni için; H–Rn' },
    { key: 'x2c-tzvpall', label: 'x2c-TZVPall', group: 'Göreli, bütün elektronlu', desc: 'X2C Hamiltonyeni için üçlü değerlik; H–Rn' },
    { key: 'x2c-tzvppall', label: 'x2c-TZVPPall', group: 'Göreli, bütün elektronlu', desc: 'X2C, korelasyonlu yöntemler için ek kutuplanma' },
    { key: 'x2c-qzvpall', label: 'x2c-QZVPall', group: 'Göreli, bütün elektronlu', desc: 'X2C, çok büyük' },
    { key: 'pcseg-1', label: 'pcseg-1', group: 'Kutuplanma tutarlı', desc: 'DFT için iyileştirilmiş' },
    { key: 'pcseg-2', label: 'pcseg-2', group: 'Kutuplanma tutarlı' },
    { key: 'pcsseg-1', label: 'pcSseg-1', group: 'Kutuplanma tutarlı', desc: 'NMR perdeleme hesapları için' },
    { key: 'pcsseg-2', label: 'pcSseg-2', group: 'Kutuplanma tutarlı' },
    { key: 'pcj-1', label: 'pcJ-1', group: 'NMR ve EPR', desc: 'J eşleşmeleri için iyileştirilmiş' },
    { key: 'pcj-2', label: 'pcJ-2', group: 'NMR ve EPR', desc: 'J eşleşmeleri; büyük' },
    { key: 'iglo-ii', label: 'IGLO-II', group: 'NMR ve EPR', desc: 'Kayma, J ve EPR; orta boy' },
    { key: 'iglo-iii', label: 'IGLO-III', group: 'NMR ve EPR', desc: 'Aşırı ince yapı ve J için önerilir' },
    { key: 'aug-cc-pvtz-j', label: 'aug-cc-pVTZ-J', group: 'NMR ve EPR', desc: 'J ve aşırı ince yapı; büyük' },
    { key: 'lanl2dz', label: 'LANL2DZ', group: 'Etkin çekirdek potansiyelli', desc: 'Ağır elementlerde çekirdek potansiyeli' },
  ];
  const BASIS = Object.fromEntries(BASES.map((b) => [b.key, b]));
  const table = () => M3D.BASIS_TABLE || {};
  /** Temel setin kapsamadığı elementler */
  function basisMissing(basis, symbols) {
    const row = table()[basis];
    if (!row) return [];
    return [...new Set(symbols)].filter((s) => !row[s]);
  }
  /** Küresel temel fonksiyon sayısı (bilinmeyen temel setlerde null) */
  function basisFunctions(basis, symbols) {
    const row = table()[basis];
    if (!row) return null;
    let n = 0;
    for (const s of symbols) {
      if (!row[s]) return null;
      n += row[s][0];
    }
    return n;
  }
  const basisHasEcp = (basis, symbols) => {
    const row = table()[basis];
    return !!row && symbols.some((s) => row[s] && row[s][1]);
  };

  /** Yöntemin (yarı-ampirik/kuvvet alanı) kapsamadığı elementler */
  function methodMissing(method, symbols) {
    const c = COVER[method];
    if (!c) return [];
    const set = new Set(c);
    return [...new Set(symbols)].filter((s) => !set.has(s));
  }

  /* ---------- İş türleri ve ayarlar ---------- */
  // steps: iş türünün sürücüdeki adım zinciri (optfreq: iyileştirme, ardından aynı düzeyde frekans)
  const JOB_TYPES = [
    { key: 'sp', label: 'Tek nokta enerji', desc: 'Verilen geometride enerji ve özellikler', steps: ['sp'] },
    { key: 'opt', label: 'Geometri iyileştirme', desc: 'En düşük enerjili yakın geometriyi bulur', steps: ['opt'] },
    { key: 'optfreq', label: 'İyileştirme + frekans', desc: 'Geometriyi iyileştirir, ardından aynı düzeyde titreşim frekansları, IR/Raman ve termokimya', steps: ['opt', 'freq'] },
    { key: 'freq', label: 'Frekans', desc: 'Verilen geometride titreşim frekansları, IR/Raman ve termokimya (geometri aynı düzeyde iyileştirilmiş olmalı)', steps: ['freq'] },
    { key: 'scan', label: 'Tarama', desc: 'Seçilen uzaklık, açı ya da dihedral (bir ya da iki koordinat) adım adım değiştirilir; rijit ya da her noktada gevşek iyileştirmeli enerji yüzeyi', steps: ['scan'] },
    { key: 'ts', label: 'Geçiş durumu', desc: 'Hessian ile birinci dereceden eyer noktası araması, ardından aynı düzeyde frekans (tam bir sanal frekans beklenir)', steps: ['ts', 'freq'] },
    { key: 'neb', label: 'İki uçtan geçiş durumu', desc: 'Girdi ve ürün yapıları arasında tırmanan görüntülü elastik bant, en yüksek görüntüden geçiş durumu inceltme ve frekans; isteğe bağlı geçiş durumu tahminiyle üç uçlu', steps: ['neb', 'ts', 'freq'] },
    { key: 'irc', label: 'Tepkime yolu (IRC)', desc: 'Geçiş durumundan iki yöne kütle ağırlıklı en dik iniş yolu; uçlar iyileştirilir, isteğe bağlı yol boyunca yansıtılmış frekanslar', steps: ['irc'] },
    { key: 'md', label: 'Moleküler dinamik', desc: 'Born–Oppenheimer moleküler dinamiği (hız Verlet); NVE ya da termostatlı NVT, sıcaklık ve enerji grafikleri, yörünge', steps: ['md'] },
    { key: 'td', label: 'Uyarılmış durumlar', desc: 'Dikey uyarılma enerjileri, osilatör ve rotasyonel şiddetler (UV-Vis, ECD), doğal geçiş orbitalleri; isteğe bağlı uyarılmış durum iyileştirmesi (emisyon) ve konik kesişim; yalnız HF ve DFT', steps: ['td'], abOnly: true },
    { key: 'nmr', label: 'NMR', desc: 'GIAO perdeleme tensörleri ve kimyasal kaymalar, J eşleşmeleri, tam kuantum spin çözümüyle NMR spektrumu; isteğe bağlı NICS, manyetik duygunluk ve dört kutup eşleşmesi; yalnız HF ve DFT', steps: ['nmr'], abOnly: true },
    { key: 'epr', label: 'EPR', desc: 'Radikallerde g tensörü ve aşırı ince yapı (A) tensörleri, çözelti ve toz EPR spektrumu; yalnız HF ve DFT', steps: ['epr'], abOnly: true },
    { key: 'vpt2', label: 'Anharmonik titreşim', desc: 'Geometriyi iyileştirir, ardından VPT2 ile anharmonik temel frekanslar, üst tonlar, birleşim bantları ve Fermi rezonansları; IR yoğunlukları, sıfır nokta enerjisi ve dönme sabitleri', steps: ['opt', 'vpt2'] },
    { key: 'vibronic', label: 'Vibronik spektrum', desc: 'Titreşim yapılı soğurma, floresan ve fotoelektron bantları (Franck–Condon, Herzberg–Teller), Huang–Rhys çarpanları, ışınımsal ömür; önce taban durum iyileştirilir; yalnız HF ve DFT', steps: ['opt', 'vibronic'], abOnly: true },
    { key: 'conformers', label: 'Konformer araması', desc: 'Dönebilir bağlar ve halka biçimleri taranır; kuvvet alanı, GFN2 ve istenirse seçilen düzeyle elenip sıralanır. Boltzmann payları, çakıştırma ve topluluk ortalamalı IR, Raman, UV-Vis, ECD, NMR', steps: ['conformers'] },
    { key: 'ipea', label: 'İyonlaşma ve elektron ilgisi', desc: 'EOM-CCSD ile dikey iyonlaşma enerjileri ve elektron ilgileri, tek delik ağırlıkları, fotoelektron spektrumu; ΔSCF ve orbital enerjisiyle karşılaştırma', steps: ['ipea'], needs: ['ccsd', 'ccsd(t)'] },
    { key: 'casscf', label: 'CASSCF / NEVPT2', desc: 'Çok başvurulu dalga işlevi: bağ kopması, biradikaller, geçiş metalleri ve uyarılmış durumlar. Aktif uzay orbital listesinden, atomik orbital etiketinden ya da π sisteminden seçilir; durum ortalaması, NEVPT2 düzeltmesi ve iyileştirme', steps: ['casscf'], needs: ['hf', 'dft'] },
    { key: 'composite', label: 'Bileşik enerji (CBS)', desc: 'Geometri ve frekans seçilen düzeyde, enerji CCSD(T) tam temel set sınırında; atomlaşma yoluyla oluşum entalpisi. Bilinen bileşik yöntemlerin (G4 vb.) aynısı değildir', steps: ['composite'], needs: ['hf', 'dft', 'mp2'] },
    { key: 'bsse', label: 'Etkileşim enerjisi (BSSE)', desc: 'Parçalar arası etkileşim enerjisi; temel set çakışma hatası hayalet atomlarla (counterpoise) düzeltilir. İsteğe bağlı düzeltilmiş yüzeyde iyileştirme ve parça gevşemesi', steps: ['bsse'], needs: ['hf', 'dft', 'mp2', 'ri-mp2', 'scs-mp2', 'ccsd', 'ccsd(t)'] },
    { key: 'bs', label: 'Kırık simetri (J)', desc: 'Antiferromanyetik eşleşmiş merkezler için kırık simetri çözümü ve Heisenberg eşleşme sabiti J; açık kabuklu tekli', steps: ['bs'], abOnly: true },
    { key: 'pbc', label: 'Kristal (bant yapısı, DOS)', desc: 'Kristal, katman, nanotüp ve zincirlerde periyodik HF/DFT: bant yapısı, durum yoğunluğu, bant aralığı, manyetik moment, hal denklemi ve atom iyileştirme', steps: ['pbc'], abOnly: true },
    { key: 'polar', label: 'Kutuplanabilirlik', desc: 'Statik ve dinamik kutuplanabilirlik (α), isteğe bağlı birinci ve ikinci hiperkutuplanabilirlik (β, γ); yalnız HF ve DFT', steps: ['polar'], abOnly: true },
    { key: 'stable', label: 'Kararlılık analizi', desc: 'SCF çözümünün iç ve dış (R → U) kararlılığını sınar; kararsızsa daha düşük enerjili çözüme geçer; yalnız HF ve DFT', steps: ['stable'], abOnly: true },
  ];
  /** Ek özellikler (yalnız HF ve DFT). Mulliken ve Löwdin yükleri her zaman hesaplanır. */
  const PROPERTIES = [
    { key: 'hirshfeld', group: 'Yükler', label: 'Hirshfeld', desc: 'Serbest atom yoğunluklarıyla paylaştırma' },
    { key: 'cm5', group: 'Yükler', label: 'CM5', desc: 'Hirshfeld yüklerinin deneysel dipollere göre düzeltilmiş hali; temel sete az duyarlı' },
    { key: 'npa', group: 'Yükler', label: 'Doğal (NPA)', desc: 'Doğal atom orbitallerinden doğal nüfus analizi' },
    { key: 'iao', group: 'Yükler', label: 'IAO', desc: 'İçsel atom orbitallerine göre yükler' },
    { key: 'mk', group: 'Elektrostatik potansiyelden yükler', label: 'Merz–Kollman (MK)', desc: 'Molekül çevresindeki kabuklarda ESP uydurma' },
    { key: 'chelpg', group: 'Elektrostatik potansiyelden yükler', label: 'CHelpG', desc: 'Düzgün ızgarada ESP uydurma' },
    { key: 'resp', group: 'Elektrostatik potansiyelden yükler', label: 'RESP', desc: 'Kısıtlı (hiperbolik ceza) ESP uydurma; kuvvet alanı parametrelemesinde kullanılır' },
    { key: 'mayer', group: 'Bağlar', label: 'Mayer bağ dereceleri', desc: 'Varsayılan olarak hesaplanır' },
    { key: 'wiberg', group: 'Bağlar', label: 'Wiberg bağ dereceleri', desc: 'Doğal atom orbitali tabanında' },
    { key: 'ibo', group: 'Bağlar', label: 'Bağ ve yalın çift analizi (IBO)', desc: 'Yerelleştirilmiş orbitallerle bağlar, yalın çiftler ve çok merkezli bağlar' },
    { key: 'multipoles', group: 'Elektrik', label: 'Çok kutuplar', desc: 'Dipol, kuadrupol, oktupol, heksadekapol; varsayılan olarak hesaplanır' },
    { key: 'orbital_character', group: 'Elektrik', label: 'Orbital karakteri', desc: 'Her orbitalin atom ve açısal momentum katkıları; varsayılan olarak hesaplanır' },
    { key: 'volume', group: 'Elektrik', label: 'Moleküler hacim', desc: '0,001 au yoğunluk eş-yüzeyinin içi (Monte Carlo)' },
    { key: 'cdft', group: 'Elektrik', label: 'Kavramsal DFT', desc: 'İyonlaşma enerjisi, elektron ilgisi, sertlik, elektrofilisite ve Fukui işlevleri; iki ek hesap gerektirir' },
    { key: 'qtaim', group: 'Bağlar', label: 'Yoğunluk topolojisi (QTAIM)', desc: 'Bağ, halka ve kafes kritik noktaları; her noktada ρ, Laplasyen, eliptiklik ve enerji yoğunlukları; bağ yolları' },
  ];
  const PROPERTY = Object.fromEntries(PROPERTIES.map((p) => [p.key, p]));
  const DEFAULT_PROPERTIES = ['mayer', 'multipoles', 'orbital_character'];
  const CUBE_GRIDS = [
    { key: 'coarse', label: 'Kaba (0,40 bohr)' },
    { key: 'medium', label: 'Orta (0,25 bohr)' },
    { key: 'fine', label: 'İnce (0,15 bohr)' },
  ];
  const JOB = Object.fromEntries(JOB_TYPES.map((j) => [j.key, j]));
  const OPT_CONV = [
    { key: 'loose', label: 'Gevşek', desc: 'Ön iyileştirme' },
    { key: 'normal', label: 'Normal', desc: 'Yaygın varsayılan ölçütler' },
    { key: 'tight', label: 'Sıkı', desc: 'Frekans hesabından önce önerilir' },
    { key: 'verytight', label: 'Çok sıkı', desc: 'Düz enerji yüzeyleri, küçük moleküller' },
  ];
  // Ölçüt değerleri (atom birimleri; enerji Eh, kuvvet Eh/Bohr, adım Bohr) — sürücüdeki optimizer.CRITERIA ile aynı
  const OPT_CRITERIA = {
    loose: { grms: 1.7e-3, gmax: 2.5e-3, drms: 6.7e-3, dmax: 1.0e-2 },
    normal: { grms: 3.0e-4, gmax: 4.5e-4, drms: 1.2e-3, dmax: 1.8e-3 },
    tight: { grms: 1.0e-5, gmax: 1.5e-5, drms: 4.0e-5, dmax: 6.0e-5 },
    verytight: { grms: 1.0e-6, gmax: 2.0e-6, drms: 4.0e-6, dmax: 6.0e-6 },
  };
  const SCF_CONV = [
    { key: 'loose', label: 'Gevşek (10⁻⁶)' },
    { key: 'normal', label: 'Normal (10⁻⁸)' },
    { key: 'tight', label: 'Sıkı (10⁻¹⁰)' },
    { key: 'verytight', label: 'Çok sıkı (10⁻¹¹)' },
  ];
  const REFERENCES = [
    { key: 'auto', label: 'Kendiliğinden', desc: 'Kapalı kabukta kısıtlı, açık kabukta kısıtsız' },
    { key: 'r', label: 'Kısıtlı (R)' },
    { key: 'u', label: 'Kısıtsız (U)' },
    { key: 'ro', label: 'Kısıtlı açık kabuk (RO)' },
  ];
  const GUESSES = [
    { key: 'auto', label: 'Kendiliğinden', desc: 'Atom yoğunluklarının toplamı; zincirde önceki adımın sonucu' },
    { key: 'minao', label: 'Atom yoğunlukları (en küçük temel)' },
    { key: 'atom', label: 'Atom hesapları' },
    { key: 'huckel', label: 'Hückel' },
    { key: 'mix', label: 'HOMO–LUMO karıştırma', desc: 'Açık kabuk tekli ve kırık simetri çözümleri için' },
    { key: 'read', label: 'Önceki hesaptan', desc: 'Aynı molekülün bitmiş bir HF ya da DFT hesabının orbitalleri; temel set farklıysa izdüşürülür' },
  ];

  /* ---------- Frekans ve termokimya ---------- */
  const HESSIANS = [
    { key: 'auto', label: 'Kendiliğinden', desc: 'HF/DFT\'de analitik (destekliyorsa), öteki yöntemlerde gradyanların sayısal türevi' },
    { key: 'analytic', label: 'Analitik', desc: 'Yalnız HF/DFT; desteklenmeyen ayarda hesap hata verir' },
    { key: 'numeric', label: 'Sayısal', desc: 'Her atom için ± yer değiştirmelerde gradyan (6N gradyan)' },
  ];
  // Geometri iyileştirmede başlangıç ikinci türevleri (Hessian)
  const OPT_HESSIANS = [
    { key: 'auto', label: 'Yaklaşık model (en hızlı)', desc: 'Ucuz bir yöntemin ikinci türevleri ve adımlardan öğrenilen düzeltme; çoğu durumda önerilir' },
    { key: 'first', label: 'Başta hesapla', desc: 'Seçilen düzeyde bir kez hesaplanır; esnek ya da zor yakınsayan yapılar için' },
    { key: 'each', label: 'Belli döngülerde yeniden hesapla', desc: 'En sağlam ve en pahalı yol; düz enerji yüzeyleri için' },
    { key: 'previous', label: 'Önceki frekans hesabından', desc: 'Aynı molekülün bitmiş bir frekans hesabındaki Hessian; yeniden hesap gerekmez' },
  ];
  // Harmonik frekans ve ZPE ölçek çarpanları (Scott ve Radom, J. Phys. Chem. 1996, 100, 16502)
  const FREQ_SCALES = [
    { method: 'hf', basis: '6-31g(d)', freq: 0.8953, zpe: 0.9135, ref: 'Scott ve Radom 1996' },
    { method: 'dft', xc: 'b3lyp', basis: '6-31g(d)', freq: 0.9614, zpe: 0.9806, ref: 'Scott ve Radom 1996' },
    // Kesharwani, Brauer, Martin, J. Phys. Chem. A 2015, 119, 1701: Tablo 3 (temel geçişler) ve Tablo 5 (sıfır nokta enerjisi)
    ...[
      ['mp2', [0.9468, 0.9697], [0.9575, 0.9784], [0.9543, 0.9760], [0.9545, 0.9764]],
      ['b3lyp', [0.9671, 0.9912], [0.9671, 0.9896], [0.9657, 0.9883], [0.9665, 0.9891]],
      ['pbe0', [0.9547, 0.9817], [0.9575, 0.9830], [0.9566, 0.9821], [0.9573, 0.9828]],
      ['m06-2x', [0.9490, 0.9762], [0.9505, 0.9754], [0.9499, 0.9748], [0.9503, 0.9753]],
      ['m06', [0.9621, 0.9916], [0.9610, 0.9876], [0.9589, 0.9860], [0.9589, 0.9856]],
      ['wb97x-d', [0.9524, 0.9788], [0.9546, 0.9791], [0.9533, 0.9779], [0.9542, 0.9788]],
      ['b97-1', [0.9651, 0.9903], [0.9661, 0.9900], [0.9651, 0.9890], [0.9657, 0.9896]],
      ['tpss', [0.9811, 1.0019], [0.9815, 1.0020], [0.9810, 1.0013], [0.9814, 1.0015]],
      ['m06-l', [0.9588, 0.9858], [0.9595, 0.9824], [0.9580, 0.9817], [0.9575, 0.9813]],
      ['bp86', [0.9956, 1.0207], [0.9953, 1.0192], [0.9941, 1.0181], [0.9951, 1.0191]],
      ['pbe', [0.9920, 1.0179], [0.9923, 1.0171], [0.9912, 1.0160], [0.9922, 1.0171]],
    ].flatMap(([k, ...v]) => ['def2-svp', 'def2-tzvp', 'def2-tzvpp', 'def2-qzvp'].map((basis, i) => ({
      ...(k === 'mp2' ? { method: k } : { method: 'dft', xc: k }), basis, freq: v[i][0], zpe: v[i][1], ref: 'Kesharwani ve ark. 2015',
    }))),
  ];
  /** Düzeye uygun yayımlanmış ölçek çarpanı (dispersiyon titreşimleri belirgin değiştirmediğinden yok sayılır). */
  function freqScaleFor(model) {
    const b = String(model.basis || '').toLowerCase();
    return FREQ_SCALES.find((r) => r.method === model.method && r.basis === b && (!r.xc || r.xc === String(model.xc || '').toLowerCase())) || null;
  }

  /* ---------- Çözücü modelleri ----------
   * families: kurulum ailesi (ab: HF/DFT, corr: korelasyonlu, tb: GFN1/GFN2, ff: GFN-FF, nddo: PM7 vb.). list: çözücü listesinin
   * süzgeci (alpb/gbsa yalnız parametreli çözücüler; db: SMD veritabanının tamamı). customEps: ε elle girilebilir.
   * Sürücüdeki molview_qm/solvent.py ile aynı kurallar. */
  const SOLVENT_MODELS = [
    { key: 'none', label: 'Yok (gaz fazı)', families: ['ab', 'corr', 'tb', 'ff', 'ml', 'nddo'] },
    { key: 'smd', label: 'SMD', families: ['ab', 'corr'], list: 'db', desc: 'Çözme serbest enerjisi için önerilir: elektrostatik + boşluk, dağılım ve yapı terimleri' },
    { key: 'pcm', label: 'IEF-PCM', families: ['ab', 'corr'], list: 'db', customEps: true, desc: 'Kutuplanabilir sürekli ortam; yalnız elektrostatik katkı' },
    { key: 'cpcm', label: 'C-PCM', families: ['ab', 'corr'], list: 'db', customEps: true, desc: 'İletken benzeri sürekli ortam; yalnız elektrostatik katkı' },
    { key: 'ddcosmo', label: 'ddCOSMO', families: ['ab', 'corr'], list: 'db', customEps: true, desc: 'Ayrıştırılmış COSMO; büyük moleküllerde hızlı' },
    { key: 'alpb', label: 'ALPB', families: ['tb', 'ff'], list: 'alpb', desc: 'Sıkı bağlanma yöntemleri için doğrusallaştırılmış Poisson–Boltzmann (önerilir)' },
    { key: 'gbsa', label: 'GBSA', families: ['tb', 'ff'], list: 'gbsa', desc: 'Genelleştirilmiş Born + yüzey alanı' },
    { key: 'cosmo', label: 'COSMO', families: ['nddo'], list: 'db', customEps: true, desc: 'Yarı-ampirik yöntemlerde iletken benzeri ortam (yalnız ε kullanılır)' },
  ];
  const SOLVENT_MODEL = Object.fromEntries(SOLVENT_MODELS.map((m) => [m.key, m]));
  const solventDb = () => M3D.SOLVENTS || (typeof require === 'function' ? require('./data/solvents.js') : { list: [], common: [], byKey: {} });
  /** Modelin kullanabileceği çözücüler (sık kullanılanlar önce). */
  function solventsFor(model) {
    const m = SOLVENT_MODEL[model];
    if (!m || !m.list) return { common: [], rest: [] };
    const db = solventDb();
    const ok = (s) => (m.list === 'alpb' ? s.alpb : m.list === 'gbsa' ? s.gbsa : true);
    const common = db.common.map((k) => db.byKey[k]).filter((s) => s && ok(s));
    const seen = new Set(common.map((s) => s.key));
    return { common, rest: db.list.filter((s) => ok(s) && !seen.has(s.key)).sort((a, b) => a.tr.localeCompare(b.tr, 'tr')) };
  }

  /* ---------- Hata açıklamaları ---------- */
  const ERRORS = {
    E_SCF: { title: 'SCF yakınsamadı', fix: ['Gelişmiş › seviye kaydırma (0,3–0,5) ve ikinci derece SCF\'yi açın', 'Önce daha küçük bir temel setle ya da GFN2 ile iyileştirip sonra deneyin', 'Yük ve çokluğu denetleyin'] },
    E_OPT: { title: 'İyileştirme yakınsamadı', fix: ['"Sürdür" ile son geometriden devam edin', 'En çok döngü sayısını artırın', 'Önce GFN2 ile ön iyileştirme yapın'] },
    E_BASIS: { title: 'Temel set bu elementleri içermiyor', fix: ['Bütün periyodik tabloyu kapsayan def2 ailesini seçin (ağır elementlerde çekirdek potansiyeli kendiliğinden eklenir)'] },
    E_MULT: { title: 'Yük ve çokluk uyumsuz', fix: ['Elektron sayısı tekse çokluk çift (2, 4…), çiftse tek (1, 3…) olmalıdır'] },
    E_MEM: { title: 'Bellek yetersiz', fix: ['Ayarlar › Hesap motorları\'nda bellek sınırını artırın', 'Daha küçük bir temel set seçin'] },
    E_DISK: { title: 'Disk alanı yetersiz', fix: ['Eski hesapların klasörlerini silin ya da geçici dosya klasörünü değiştirin'] },
    E_ENGINE: { title: 'Hesap motoru çalışmadı', fix: ['Ayarlar › Hesap motorları\'ndan motor paketini kurun ya da onarın'] },
    E_UNSUP: { title: 'Bu seçim desteklenmiyor', fix: ['Başka bir yöntem seçin; PM7, PM6 ve GFN ailesi daha çok elementi kapsar'] },
    E_INPUT: { title: 'Hesap girdisi geçersiz', fix: ['Kurulum alanlarını denetleyin'] },
    E_CANCEL: { title: 'Hesap iptal edildi', fix: [] },
    E_TIMEOUT: { title: 'Süre sınırı aşıldı', fix: ['Süre sınırını artırın ya da daha hızlı bir yöntem seçin'] },
    E_INTERNAL: { title: 'Beklenmeyen hata', fix: ['Günlük sekmesindeki ayrıntıyı inceleyin'] },
  };

  /* ---------- Hazır şablonlar ---------- */
  const TEMPLATES = [
    { id: 'quick-opt', name: 'Hızlı ön iyileştirme', desc: 'GFN2 · saniyeler', builtin: true, setup: { jobType: 'opt', method: 'gfn2', convergence: 'normal' } },
    { id: 'std-opt', name: 'Standart iyileştirme', desc: 'B3LYP-D3(BJ)/def2-SVP', builtin: true, setup: { jobType: 'opt', method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-svp', convergence: 'normal' } },
    { id: 'accurate-sp', name: 'Doğru tek nokta enerji', desc: 'ωB97X-D/def2-TZVP', builtin: true, setup: { jobType: 'sp', method: 'dft', xc: 'wb97x-d', disp: 'none', basis: 'def2-tzvp' } },
    { id: 'dh-sp', name: 'Çift melez tek nokta', desc: 'revDSD-PBEP86-D4/def2-TZVPP · termokimya', builtin: true, setup: { jobType: 'sp', method: 'revdsd-pbep86', disp: 'd4', basis: 'def2-tzvpp' } },
    { id: 'std-optfreq', name: 'İyileştirme + frekans', desc: 'B3LYP-D3(BJ)/def2-SVP · termokimya', builtin: true, setup: { jobType: 'optfreq', method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-svp', convergence: 'tight' } },
    { id: 'solv-optfreq', name: 'Çözücüde iyileştirme + frekans', desc: 'B3LYP-D3(BJ)/def2-SVP · SMD su', builtin: true, setup: { jobType: 'optfreq', method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-svp', convergence: 'tight', solvent: { model: 'smd', name: 'water' } } },
    { id: 'quick-freq', name: 'Hızlı frekans', desc: 'GFN2 · iyileştirme + frekans', builtin: true, setup: { jobType: 'optfreq', method: 'gfn2', convergence: 'tight' } },
    { id: 'hof', name: 'Oluşum ısısı', desc: 'PM7 · iyileştirme', builtin: true, setup: { jobType: 'opt', method: 'pm7', convergence: 'normal' } },
    { id: 'uvvis', name: 'UV-Vis spektrumu', desc: 'CAM-B3LYP/def2-SVPD · SMD su · 20 durum', builtin: true, setup: { jobType: 'td', method: 'dft', xc: 'cam-b3lyp', disp: 'none', basis: 'def2-svpd', solvent: { model: 'smd', name: 'water' }, tdKind: 'tddft', tdStates: 20, tdSpin: 'singlet', tdTarget: 'vertical', tdNto: 5 } },
    { id: 'ecd', name: 'ECD spektrumu', desc: 'CAM-B3LYP/def2-SVPD · 30 durum · rotasyonel şiddetler', builtin: true, setup: { jobType: 'td', method: 'dft', xc: 'cam-b3lyp', disp: 'none', basis: 'def2-svpd', tdKind: 'tddft', tdStates: 30, tdSpin: 'singlet', tdTarget: 'vertical', tdNto: 3 } },
    { id: 'optrot', name: 'Optik dönme', desc: 'B3LYP/aug-cc-pVDZ · [α] ve dağılımı (ORD)', builtin: true, setup: { jobType: 'polar', method: 'dft', xc: 'b3lyp', disp: 'none', basis: 'aug-cc-pvdz', polarRot: true } },
    { id: 'soc', name: 'Tekli–üçlü eşleşme (SOC)', desc: 'B3LYP/def2-TZVP · TDA · spin–yörünge matris elemanları, fosforesans ömrü', builtin: true, setup: { jobType: 'td', method: 'dft', xc: 'b3lyp', disp: 'none', basis: 'def2-tzvp', tdKind: 'tda', tdStates: 5, tdSpin: 'both', tdSoc: true } },
    { id: 'emission', name: 'Floresan (S1 iyileştirme)', desc: 'CAM-B3LYP/def2-SVP · TDA · dikey emisyon, Stokes kayması', builtin: true, setup: { jobType: 'td', method: 'dft', xc: 'cam-b3lyp', disp: 'none', basis: 'def2-svp', tdKind: 'tda', tdStates: 5, tdSpin: 'singlet', tdTarget: 'opt', tdOptRoot: 1, tdNto: 1, convergence: 'normal' } },
    { id: 'anharm', name: 'Anharmonik IR', desc: 'B3LYP-D3(BJ)/def2-TZVP · üst ton ve birleşim bantları', builtin: true, setup: { jobType: 'vpt2', method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-tzvp', convergence: 'tight' } },
    { id: 'anharm-fast', name: 'Hızlı anharmonik IR', desc: 'GFN2 · saniyeler, dakikalar', builtin: true, setup: { jobType: 'vpt2', method: 'gfn2', convergence: 'tight' } },
    { id: 'vibronic', name: 'Vibronik soğurma ve floresan', desc: 'CAM-B3LYP/def2-SVP · S1 · titreşim yapılı bantlar', builtin: true, setup: { jobType: 'vibronic', method: 'dft', xc: 'cam-b3lyp', disp: 'none', basis: 'def2-svp', convergence: 'tight', vbFinal: 'excited', vbRoot: 1, vbModel: 'vg', vbBand: 'both' } },
    { id: 'nmr-hc', name: 'NMR spektrumu', desc: 'B3LYP/pcSseg-1 · ¹H, ¹³C kaymaları ve ¹H–¹H J', builtin: true, setup: { jobType: 'nmr', method: 'dft', xc: 'b3lyp', disp: 'none', basis: 'pcsseg-1', nmrJ: 'H', nmrJMode: 'full' } },
    { id: 'epr-rad', name: 'EPR spektrumu', desc: 'B3LYP/IGLO-III · g ve A tensörleri', builtin: true, setup: { jobType: 'epr', method: 'dft', xc: 'b3lyp', disp: 'none', basis: 'iglo-iii', eprG: true, eprA: true } },
    { id: 'conf-gfn2', name: 'Konformer araması', desc: 'GFN2 · kuvvet alanı ön elemesi, Boltzmann payları', builtin: true, setup: { jobType: 'conformers', method: 'gfn2' } },
    { id: 'conf-dft', name: 'Konformerler (DFT)', desc: 'GFN2 taraması, B3LYP-D3(BJ)/def2-SVP sıralaması, serbest enerji', builtin: true, setup: { jobType: 'conformers', method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-svp', cfRefine: 'opt', cfTop: 10, cfWeights: 'G' } },
    { id: 'ccsdt-sp', name: 'Başvuru tek nokta', desc: 'CCSD(T)/cc-pVTZ', builtin: true, setup: { jobType: 'sp', method: 'ccsd(t)', basis: 'cc-pvtz' } },
    { id: 'cbs-comp', name: 'Bileşik enerji (CBS)', desc: 'CCSD(T)/CBS // B3LYP-D3(BJ)/def2-TZVP · oluşum entalpisi', builtin: true, setup: { jobType: 'composite', method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-tzvp', convergence: 'tight', cbsScheme: 'dt', freqScale: 0.9671, zpeScale: 0.9896 } },
    { id: 'bsse-mp2', name: 'Etkileşim enerjisi', desc: 'RI-MP2/aug-cc-pVTZ · BSSE düzeltmeli', builtin: true, setup: { jobType: 'bsse', method: 'ri-mp2', basis: 'aug-cc-pvtz', df: true } },
    { id: 'bands', name: 'Bant yapısı ve DOS', desc: 'Kristal · PBE/DZVP-MOLOPT-SR · bant aralığı', builtin: true, setup: { jobType: 'pbc', method: 'dft', xc: 'pbe', disp: 'none', pbcBands: true, pbcDos: true } },
    { id: 'eos', name: 'Örgü sabiti ve yığın modülü', desc: 'Kristal · PBE/DZVP-MOLOPT-SR · hal denklemi', builtin: true, setup: { jobType: 'pbc', method: 'dft', xc: 'pbe', disp: 'none', pbcRelax: 'cell', pbcBands: false, pbcDos: false } },
    { id: 'large-ff', name: 'Büyük yapı ön temizliği', desc: 'GFN-FF · binlerce atom', builtin: true, setup: { jobType: 'opt', method: 'gfnff', convergence: 'loose' } },
  ];

  M3D.CalcData = {
    SYMBOLS, Z, COVER, LANTH,
    OPT_HESSIANS,
    METHODS, METHOD, CORRELATED, CORR_GRADIENT, FUNCTIONALS, FUNCTIONAL, RUNGS, BUILTIN_NOTE, DISPERSION, DISP_LABEL,
    BASES, BASIS, basisMissing, basisFunctions, basisHasEcp, methodMissing,
    JOB_TYPES, JOB, PROPERTIES, PROPERTY, DEFAULT_PROPERTIES, CUBE_GRIDS, OPT_CONV, OPT_CRITERIA, SCF_CONV, REFERENCES, GUESSES, ERRORS, TEMPLATES,
    HESSIANS, FREQ_SCALES, freqScaleFor, SOLVENT_MODELS, SOLVENT_MODEL, solventsFor,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcData;
})(typeof window !== 'undefined' ? window : globalThis);
