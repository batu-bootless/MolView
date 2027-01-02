/* Kimya başvuru verileri: Türkçe adlar, atom kütleleri, ölçekler, renk paletleri. */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const ELEMENT_NAMES = {
    H: 'Hidrojen', D: 'Döteryum', He: 'Helyum', Li: 'Lityum', Be: 'Berilyum', B: 'Bor', C: 'Karbon',
    N: 'Azot', O: 'Oksijen', F: 'Flor', Ne: 'Neon', Na: 'Sodyum', Mg: 'Magnezyum', Al: 'Alüminyum',
    Si: 'Silisyum', P: 'Fosfor', S: 'Kükürt', Cl: 'Klor', Ar: 'Argon', K: 'Potasyum', Ca: 'Kalsiyum',
    Sc: 'Skandiyum', Ti: 'Titanyum', V: 'Vanadyum', Cr: 'Krom', Mn: 'Mangan', Fe: 'Demir', Co: 'Kobalt',
    Ni: 'Nikel', Cu: 'Bakır', Zn: 'Çinko', Ga: 'Galyum', Ge: 'Germanyum', As: 'Arsenik', Se: 'Selenyum',
    Br: 'Brom', Kr: 'Kripton', Rb: 'Rubidyum', Sr: 'Stronsiyum', Y: 'İtriyum', Zr: 'Zirkonyum',
    Mo: 'Molibden', Ru: 'Rutenyum', Rh: 'Rodyum', Pd: 'Paladyum', Ag: 'Gümüş', Cd: 'Kadmiyum',
    Sn: 'Kalay', Sb: 'Antimon', Te: 'Tellür', I: 'İyot', Xe: 'Ksenon', Cs: 'Sezyum', Ba: 'Baryum',
    Gd: 'Gadolinyum', W: 'Tungsten', Os: 'Osmiyum', Ir: 'İridyum', Pt: 'Platin', Au: 'Altın',
    Hg: 'Cıva', Tl: 'Talyum', Pb: 'Kurşun', Bi: 'Bizmut', U: 'Uranyum',
  };

  // Standart atom kütleleri (g/mol), IUPAC 2021 kısaltılmış değerler
  const ATOMIC_MASS = {
    H: 1.008, D: 2.014, He: 4.0026, Li: 6.94, Be: 9.0122, B: 10.81, C: 12.011, N: 14.007, O: 15.999,
    F: 18.998, Ne: 20.180, Na: 22.990, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06,
    Cl: 35.45, Ar: 39.948, K: 39.098, Ca: 40.078, Ti: 47.867, V: 50.942, Cr: 51.996, Mn: 54.938,
    Fe: 55.845, Co: 58.933, Ni: 58.693, Cu: 63.546, Zn: 65.38, Ga: 69.723, Ge: 72.630, As: 74.922,
    Se: 78.971, Br: 79.904, Kr: 83.798, Rb: 85.468, Sr: 87.62, Mo: 95.95, Ru: 101.07, Rh: 102.91,
    Pd: 106.42, Ag: 107.87, Cd: 112.41, Sn: 118.71, Sb: 121.76, Te: 127.60, I: 126.90, Xe: 131.29,
    Cs: 132.91, Ba: 137.33, Gd: 157.25, W: 183.84, Os: 190.23, Ir: 192.22, Pt: 195.08, Au: 196.97,
    Hg: 200.59, Tl: 204.38, Pb: 207.2, Bi: 208.98, U: 238.03,
  };

  // [Türkçe ad, tek harf kodu]
  const AMINO = {
    ALA: ['Alanin', 'A'], ARG: ['Arjinin', 'R'], ASN: ['Asparajin', 'N'], ASP: ['Aspartik asit', 'D'],
    CYS: ['Sistein', 'C'], GLN: ['Glutamin', 'Q'], GLU: ['Glutamik asit', 'E'], GLY: ['Glisin', 'G'],
    HIS: ['Histidin', 'H'], ILE: ['İzolösin', 'I'], LEU: ['Lösin', 'L'], LYS: ['Lizin', 'K'],
    MET: ['Metiyonin', 'M'], PHE: ['Fenilalanin', 'F'], PRO: ['Prolin', 'P'], SER: ['Serin', 'S'],
    THR: ['Treonin', 'T'], TRP: ['Triptofan', 'W'], TYR: ['Tirozin', 'Y'], VAL: ['Valin', 'V'],
    SEC: ['Selenosistein', 'U'], PYL: ['Pirolizin', 'O'], MSE: ['Selenometiyonin', 'M'],
  };

  const NUCLEIC = {
    DA: 'Deoksiadenozin', DT: 'Deoksitimidin', DG: 'Deoksiguanozin', DC: 'Deoksisitidin', DU: 'Deoksiüridin',
    A: 'Adenozin', U: 'Üridin', G: 'Guanozin', C: 'Sitidin', I: 'İnozin',
  };

  // Kyte–Doolittle hidropati ölçeği
  const KYTE_DOOLITTLE = {
    ILE: 4.5, VAL: 4.2, LEU: 3.8, PHE: 2.8, CYS: 2.5, MET: 1.9, ALA: 1.8, GLY: -0.4, THR: -0.7,
    SER: -0.8, TRP: -0.9, TYR: -1.3, PRO: -1.6, HIS: -3.2, GLU: -3.5, GLN: -3.5, ASP: -3.5,
    ASN: -3.5, LYS: -3.9, ARG: -4.5, MSE: 1.9,
  };

  const POLARITY = {
    GLY: 'apolar', ALA: 'apolar', VAL: 'apolar', LEU: 'apolar', ILE: 'apolar', PRO: 'apolar',
    PHE: 'apolar', MET: 'apolar', TRP: 'apolar', MSE: 'apolar',
    SER: 'polar', THR: 'polar', CYS: 'polar', TYR: 'polar', ASN: 'polar', GLN: 'polar',
    ASP: 'acidic', GLU: 'acidic', LYS: 'basic', ARG: 'basic', HIS: 'basic',
  };

  const POLARITY_INFO = {
    apolar: { label: 'Apolar', color: '#e2b84f' },
    polar: { label: 'Polar, yüksüz', color: '#3fbf86' },
    acidic: { label: 'Asidik (−)', color: '#ef5f5c' },
    basic: { label: 'Bazik (+)', color: '#5a8cff' },
  };

  // 3Dmol "ssJmol" renkleriyle aynı
  const SS_INFO = [
    { label: 'α-sarmal', color: '#ff0080' },
    { label: 'β-tabaka', color: '#ffc800' },
    { label: 'Kıvrım / ilmek', color: '#ffffff' },
  ];

  // Zincir renkleri: yayın şekillerindeki doygun, koyuca tonlar. Sıra, yan yana zincirler renk körlüğünde de
  // ayrılsın diye ölçülerek seçildi (komşu çiftlerde kırmızı–yeşil körlüğünde en az ΔE 16, normal görüşte 23;
  // koyu ve açık zeminde açıklık bandı içinde). Sekizden çok zincirde renkler sırayla yinelenir.
  const CHAIN_PALETTE = ['#ca932e', '#9e84d5', '#7da84c', '#af3d60', '#5290d3', '#ca723c', '#5550c0', '#33a182'];

  const METHODS = {
    'X-RAY DIFFRACTION': 'X-ışını kırınımı',
    'SOLUTION NMR': 'Çözelti NMR',
    'SOLID-STATE NMR': 'Katı hâl NMR',
    'ELECTRON MICROSCOPY': 'Kriyo-elektron mikroskobu',
    'ELECTRON CRYSTALLOGRAPHY': 'Elektron kristalografisi',
    'NEUTRON DIFFRACTION': 'Nötron kırınımı',
    'FIBER DIFFRACTION': 'Lif kırınımı',
  };

  const WATER = new Set(['HOH', 'WAT', 'DOD', 'H2O', 'SOL', 'TIP', 'TIP3']);

  function normElem(e) {
    if (!e) return '?';
    const s = String(e).trim();
    return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  }

  /* Hill düzeninde formül: önce C, sonra H, kalanlar alfabetik */
  function hillFormula(counts) {
    const els = Object.keys(counts);
    const hasC = !!counts.C;
    const order = els.sort((a, b) => {
      if (hasC) {
        const rank = (x) => (x === 'C' ? 0 : x === 'H' ? 1 : 2);
        if (rank(a) !== rank(b)) return rank(a) - rank(b);
      }
      return a.localeCompare(b);
    });
    return order.map((e) => e + (counts[e] > 1 ? counts[e] : '')).join('');
  }

  function molarMass(counts) {
    let m = 0;
    for (const [e, n] of Object.entries(counts)) {
      if (ATOMIC_MASS[e] === undefined) return null;
      m += ATOMIC_MASS[e] * n;
    }
    return m;
  }

  M3D.CHEM = {
    ELEMENT_NAMES, ATOMIC_MASS, AMINO, NUCLEIC, KYTE_DOOLITTLE, POLARITY, POLARITY_INFO,
    SS_INFO, CHAIN_PALETTE, METHODS, WATER, normElem, hillFormula, molarMass,
  };
})(typeof window !== 'undefined' ? window : globalThis);
