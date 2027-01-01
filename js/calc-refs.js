/*
 * Yöntem kaynakçası: bir hesapta kullanılan yöntem, fonksiyonel, temel set, dispersiyon, çözücü ve özelliklerin özgün
 * makaleleri. Her kaydın DOI'si açık bir makale dizininden doğrulandı (ad, dergi, cilt ve sayfa tutuyor).
 *
 *   M3D.CalcRefs.forJob(job) → [{ topic, refs: [{ key, text, doi, url }] }]   (konu sırasıyla, yinelenen kaynak bir kez)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const D = () => M3D.CalcData || (typeof require === 'function' ? require('./calc-data.js') : null);

  // anahtar: [yazarlar, dergi, cilt, sayfa, yıl, DOI]
  const R = {
    slater: ['J. C. Slater', 'Phys. Rev.', '81', '385', 1951, '10.1103/PhysRev.81.385'],
    vwn: ['S. H. Vosko, L. Wilk, M. Nusair', 'Can. J. Phys.', '58', '1200', 1980, '10.1139/p80-159'],
    pbe: ['J. P. Perdew, K. Burke, M. Ernzerhof', 'Phys. Rev. Lett.', '77', '3865', 1996, '10.1103/PhysRevLett.77.3865'],
    b88: ['A. D. Becke', 'Phys. Rev. A', '38', '3098', 1988, '10.1103/PhysRevA.38.3098'],
    lyp: ['C. Lee, W. Yang, R. G. Parr', 'Phys. Rev. B', '37', '785', 1988, '10.1103/PhysRevB.37.785'],
    p86: ['J. P. Perdew', 'Phys. Rev. B', '33', '8822', 1986, '10.1103/PhysRevB.33.8822'],
    pw91: ['J. P. Perdew, J. A. Chevary, S. H. Vosko et al.', 'Phys. Rev. B', '46', '6671', 1992, '10.1103/PhysRevB.46.6671'],
    b97d: ['S. Grimme', 'J. Comput. Chem.', '27', '1787', 2006, '10.1002/jcc.20495'],
    tpss: ['J. Tao, J. P. Perdew, V. N. Staroverov et al.', 'Phys. Rev. Lett.', '91', '146401', 2003, '10.1103/PhysRevLett.91.146401'],
    m06l: ['Y. Zhao, D. G. Truhlar', 'J. Chem. Phys.', '125', '194101', 2006, '10.1063/1.2370993'],
    scan: ['J. Sun, A. Ruzsinszky, J. P. Perdew', 'Phys. Rev. Lett.', '115', '036402', 2015, '10.1103/PhysRevLett.115.036402'],
    r2scan: ['J. W. Furness, A. D. Kaplan, J. Ning et al.', 'J. Phys. Chem. Lett.', '11', '8208', 2020, '10.1021/acs.jpclett.0c02405'],
    b3: ['A. D. Becke', 'J. Chem. Phys.', '98', '5648', 1993, '10.1063/1.464913'],
    b3lyp: ['P. J. Stephens, F. J. Devlin, C. F. Chabalowski et al.', 'J. Phys. Chem.', '98', '11623', 1994, '10.1021/j100096a001'],
    pbe0: ['C. Adamo, V. Barone', 'J. Chem. Phys.', '110', '6158', 1999, '10.1063/1.478522'],
    tpssh: ['V. N. Staroverov, G. E. Scuseria, J. Tao et al.', 'J. Chem. Phys.', '119', '12129', 2003, '10.1063/1.1626543'],
    m06: ['Y. Zhao, D. G. Truhlar', 'Theor. Chem. Acc.', '120', '215', 2008, '10.1007/s00214-007-0310-x'],
    b971: ['F. A. Hamprecht, A. J. Cohen, D. J. Tozer et al.', 'J. Chem. Phys.', '109', '6264', 1998, '10.1063/1.477267'],
    cam: ['T. Yanai, D. P. Tew, N. C. Handy', 'Chem. Phys. Lett.', '393', '51', 2004, '10.1016/j.cplett.2004.06.011'],
    lcwpbe: ['O. A. Vydrov, G. E. Scuseria', 'J. Chem. Phys.', '125', '234109', 2006, '10.1063/1.2409292'],
    hse: ['J. Heyd, G. E. Scuseria, M. Ernzerhof', 'J. Chem. Phys.', '118', '8207', 2003, '10.1063/1.1564060'],
    hse06: ['A. V. Krukau, O. A. Vydrov, A. F. Izmaylov et al.', 'J. Chem. Phys.', '125', '224106', 2006, '10.1063/1.2404663'],
    wb97x: ['J.-D. Chai, M. Head-Gordon', 'J. Chem. Phys.', '128', '084106', 2008, '10.1063/1.2834918'],
    wb97xd: ['J.-D. Chai, M. Head-Gordon', 'Phys. Chem. Chem. Phys.', '10', '6615', 2008, '10.1039/b810189b'],
    wb97xv: ['N. Mardirossian, M. Head-Gordon', 'Phys. Chem. Chem. Phys.', '16', '9904', 2014, '10.1039/c3cp54374a'],
    wb97xd3bj: ['A. Najibi, L. Goerigk', 'J. Chem. Theory Comput.', '14', '5725', 2018, '10.1021/acs.jctc.8b00842'],
    wb97mv: ['N. Mardirossian, M. Head-Gordon', 'J. Chem. Phys.', '144', '214110', 2016, '10.1063/1.4952647'],
    vv10: ['O. A. Vydrov, T. Van Voorhis', 'J. Chem. Phys.', '133', '244103', 2010, '10.1063/1.3521275'],
    d3: ['S. Grimme, J. Antony, S. Ehrlich et al.', 'J. Chem. Phys.', '132', '154104', 2010, '10.1063/1.3382344'],
    bj: ['S. Grimme, S. Ehrlich, L. Goerigk', 'J. Comput. Chem.', '32', '1456', 2011, '10.1002/jcc.21759'],
    d4: ['E. Caldeweyher, S. Ehlert, A. Hansen et al.', 'J. Chem. Phys.', '150', '154122', 2019, '10.1063/1.5090222'],
    gfn2: ['C. Bannwarth, S. Ehlert, S. Grimme', 'J. Chem. Theory Comput.', '15', '1652', 2019, '10.1021/acs.jctc.8b01176'],
    gfn1: ['S. Grimme, C. Bannwarth, P. G. Shushkov', 'J. Chem. Theory Comput.', '13', '1989', 2017, '10.1021/acs.jctc.7b00118'],
    gfnff: ['S. Spicher, S. Grimme', 'Angew. Chem. Int. Ed.', '59', '15665', 2020, '10.1002/anie.202004239'],
    // Öğrenmeli potansiyeller: alanın temel makalesi (model dosyası kullanıcınındır, kendi kaynağı onunla gelir)
    mlpot: ['J. Behler, M. Parrinello', 'Phys. Rev. Lett.', '98', '146401', 2007, '10.1103/PhysRevLett.98.146401'],
    pm7: ['J. J. P. Stewart', 'J. Mol. Model.', '19', '1', 2013, '10.1007/s00894-012-1667-x'],
    pm6: ['J. J. P. Stewart', 'J. Mol. Model.', '13', '1173', 2007, '10.1007/s00894-007-0233-4'],
    d3h4: ['J. Řezáč, P. Hobza', 'J. Chem. Theory Comput.', '8', '141', 2012, '10.1021/ct200751e'],
    am1: ['M. J. S. Dewar, E. G. Zoebisch, E. F. Healy et al.', 'J. Am. Chem. Soc.', '107', '3902', 1985, '10.1021/ja00299a024'],
    pm3: ['J. J. P. Stewart', 'J. Comput. Chem.', '10', '209', 1989, '10.1002/jcc.540100208'],
    rm1: ['G. B. Rocha, R. O. Freire, A. M. Simas et al.', 'J. Comput. Chem.', '27', '1101', 2006, '10.1002/jcc.20425'],
    mp2: ['C. Møller, M. S. Plesset', 'Phys. Rev.', '46', '618', 1934, '10.1103/PhysRev.46.618'],
    rimp2: ['F. Weigend, M. Häser, H. Patzelt et al.', 'Chem. Phys. Lett.', '294', '143', 1998, '10.1016/S0009-2614(98)00862-8'],
    scs: ['S. Grimme', 'J. Chem. Phys.', '118', '9095', 2003, '10.1063/1.1569242'],
    b2plyp: ['S. Grimme', 'J. Chem. Phys.', '124', '034108', 2006, '10.1063/1.2148954'],
    mpw2plyp: ['T. Schwabe, S. Grimme', 'Phys. Chem. Chem. Phys.', '8', '4398', 2006, '10.1039/b608478h'],
    b2gpplyp: ['A. Karton, A. Tarnopolsky, J.-F. Lamère et al.', 'J. Phys. Chem. A', '112', '12868', 2008, '10.1021/jp801805p'],
    pbe0dh: ['E. Brémond, C. Adamo', 'J. Chem. Phys.', '135', '024106', 2011, '10.1063/1.3604569'],
    dsd: ['S. Kozuch, J. M. L. Martin', 'J. Comput. Chem.', '34', '2327', 2013, '10.1002/jcc.23391'],
    revdsd: ['G. Santra, N. Sylvetsky, J. M. L. Martin', 'J. Phys. Chem. A', '123', '5129', 2019, '10.1021/acs.jpca.9b03157'],
    orgiao: ['J. R. Cheeseman, M. J. Frisch, F. J. Devlin et al.', 'J. Phys. Chem. A', '104', '1039', 2000, '10.1021/jp993424s'],
    somf: ['F. Neese', 'J. Chem. Phys.', '122', '034107', 2005, '10.1063/1.1829047'],
    ccsd: ['G. D. Purvis III, R. J. Bartlett', 'J. Chem. Phys.', '76', '1910', 1982, '10.1063/1.443164'],
    ccsdt: ['K. Raghavachari, G. W. Trucks, J. A. Pople et al.', 'Chem. Phys. Lett.', '157', '479', 1989, '10.1016/S0009-2614(89)87395-6'],
    casscf: ['B. O. Roos, P. R. Taylor, P. E. M. Siegbahn', 'Chem. Phys.', '48', '157', 1980, '10.1016/0301-0104(80)80045-0'],
    nevpt2: ['C. Angeli, R. Cimiraglia, S. Evangelisti et al.', 'J. Chem. Phys.', '114', '10252', 2001, '10.1063/1.1361246'],
    eom: ['J. F. Stanton, R. J. Bartlett', 'J. Chem. Phys.', '98', '7029', 1993, '10.1063/1.464746'],
    adc: ['A. Dreuw, M. Wormit', 'WIREs Comput. Mol. Sci.', '5', '82', 2015, '10.1002/wcms.1206'],
    x2c: ['L. Cheng, J. Gauss', 'J. Chem. Phys.', '135', '084114', 2011, '10.1063/1.3624397'],
    avas: ['E. R. Sayfutyarova, Q. Sun, G. K.-L. Chan et al.', 'J. Chem. Theory Comput.', '13', '4063', 2017, '10.1021/acs.jctc.7b00128'],
    t1: ['T. J. Lee, P. R. Taylor', 'Int. J. Quantum Chem.', '36', '199', 1989, '10.1002/qua.560360824'],
    def2: ['F. Weigend, R. Ahlrichs', 'Phys. Chem. Chem. Phys.', '7', '3297', 2005, '10.1039/b508541a'],
    def2d: ['D. Rappoport, F. Furche', 'J. Chem. Phys.', '133', '134105', 2010, '10.1063/1.3484283'],
    sto3g: ['W. J. Hehre, R. F. Stewart, J. A. Pople', 'J. Chem. Phys.', '51', '2657', 1969, '10.1063/1.1672392'],
    '321g': ['J. S. Binkley, J. A. Pople, W. J. Hehre', 'J. Am. Chem. Soc.', '102', '939', 1980, '10.1021/ja00523a008'],
    '631g': ['W. J. Hehre, R. Ditchfield, J. A. Pople', 'J. Chem. Phys.', '56', '2257', 1972, '10.1063/1.1677527'],
    pol: ['P. C. Hariharan, J. A. Pople', 'Theor. Chim. Acta', '28', '213', 1973, '10.1007/BF00533485'],
    '6311g': ['R. Krishnan, J. S. Binkley, R. Seeger, J. A. Pople', 'J. Chem. Phys.', '72', '650', 1980, '10.1063/1.438955'],
    diffuse: ['T. Clark, J. Chandrasekhar, G. W. Spitznagel et al.', 'J. Comput. Chem.', '4', '294', 1983, '10.1002/jcc.540040303'],
    cc: ['T. H. Dunning Jr.', 'J. Chem. Phys.', '90', '1007', 1989, '10.1063/1.456153'],
    aug: ['R. A. Kendall, T. H. Dunning Jr., R. J. Harrison', 'J. Chem. Phys.', '96', '6796', 1992, '10.1063/1.462569'],
    lanl: ['P. J. Hay, W. R. Wadt', 'J. Chem. Phys.', '82', '299', 1985, '10.1063/1.448975'],
    iglo: ['W. Kutzelnigg, U. Fleischer, M. Schindler', 'NMR Basic Princ. Prog.', '23', '165', 1990, '10.1007/978-3-642-75932-1_3'],
    pcsseg: ['F. Jensen', 'J. Chem. Theory Comput.', '11', '132', 2015, '10.1021/ct5009526'],
    pcj: ['F. Jensen', 'Theor. Chem. Acc.', '126', '371', 2010, '10.1007/s00214-009-0699-5'],
    jun: ['E. Papajak, J. Zheng, X. Xu et al.', 'J. Chem. Theory Comput.', '7', '3027', 2011, '10.1021/ct200106a'],
    x2cbas: ['P. Pollak, F. Weigend', 'J. Chem. Theory Comput.', '13', '3696', 2017, '10.1021/acs.jctc.7b00593'],
    gth: ['S. Goedecker, M. P. Teter, J. Hutter', 'Phys. Rev. B', '54', '1703', 1996, '10.1103/PhysRevB.54.1703'],
    molopt: ['J. VandeVondele, J. Hutter', 'J. Chem. Phys.', '127', '114105', 2007, '10.1063/1.2770708'],
    iefpcm: ['E. Cancès, B. Mennucci, J. Tomasi', 'J. Chem. Phys.', '107', '3032', 1997, '10.1063/1.474659'],
    cpcm: ['V. Barone, M. Cossi', 'J. Phys. Chem. A', '102', '1995', 1998, '10.1021/jp9716997'],
    smd: ['A. V. Marenich, C. J. Cramer, D. G. Truhlar', 'J. Phys. Chem. B', '113', '6378', 2009, '10.1021/jp810292n'],
    ddcosmo: ['E. Cancès, Y. Maday, B. Stamm', 'J. Chem. Phys.', '139', '054111', 2013, '10.1063/1.4816767'],
    alpb: ['S. Ehlert, M. Stahn, S. Spicher et al.', 'J. Chem. Theory Comput.', '17', '4250', 2021, '10.1021/acs.jctc.1c00471'],
    cosmo: ['A. Klamt, G. Schüürmann', 'J. Chem. Soc., Perkin Trans. 2', '', '799', 1993, '10.1039/P29930000799'],
    qrrho: ['S. Grimme', 'Chem. Eur. J.', '18', '9955', 2012, '10.1002/chem.201200497'],
    truhlar: ['R. F. Ribeiro, A. V. Marenich, C. J. Cramer et al.', 'J. Phys. Chem. B', '115', '14556', 2011, '10.1021/jp205508z'],
    giao: ['K. Wolinski, J. F. Hinton, P. Pulay', 'J. Am. Chem. Soc.', '112', '8251', 1990, '10.1021/ja00179a005'],
    jcoup: ['V. Sychrovský, J. Gräfenstein, D. Cremer', 'J. Chem. Phys.', '113', '3530', 2000, '10.1063/1.1286806'],
    gtensor: ['F. Neese', 'J. Chem. Phys.', '115', '11080', 2001, '10.1063/1.1419058'],
    tdgrad: ['F. Furche, R. Ahlrichs', 'J. Chem. Phys.', '117', '7433', 2002, '10.1063/1.1508368'],
    tda: ['S. Hirata, M. Head-Gordon', 'Chem. Phys. Lett.', '314', '291', 1999, '10.1016/S0009-2614(99)01149-5'],
    nto: ['R. L. Martin', 'J. Chem. Phys.', '118', '4775', 2003, '10.1063/1.1558471'],
    vpt2: ['V. Barone', 'J. Chem. Phys.', '122', '014108', 2005, '10.1063/1.1824881'],
    vibronic: ['V. Barone, J. Bloino, M. Biczysko et al.', 'J. Chem. Theory Comput.', '5', '540', 2009, '10.1021/ct8004744'],
    vcd: ['P. J. Stephens', 'J. Phys. Chem.', '89', '748', 1985, '10.1021/j100251a006'],
    vcdgiao: ['J. R. Cheeseman, M. J. Frisch, F. J. Devlin et al.', 'Chem. Phys. Lett.', '252', '211', 1996, '10.1016/0009-2614(96)00154-6'],
    roa: ['L. D. Barron, L. Hecht, I. H. McColl et al.', 'Mol. Phys.', '102', '731', 2004, '10.1080/00268970410001704399'],
    roagiao: ['T. Helgaker, K. Ruud, K. L. Bak et al.', 'Faraday Discuss.', '99', '165', 1994, '10.1039/FD9949900165'],
    neb: ['G. Henkelman, B. P. Uberuaga, H. Jónsson', 'J. Chem. Phys.', '113', '9901', 2000, '10.1063/1.1329672'],
    irc: ['K. Fukui', 'Acc. Chem. Res.', '14', '363', 1981, '10.1021/ar00072a001'],
    cp: ['S. F. Boys, F. Bernardi', 'Mol. Phys.', '19', '553', 1970, '10.1080/00268977000101561'],
    tric: ['L.-P. Wang, C. Song', 'J. Chem. Phys.', '144', '214108', 2016, '10.1063/1.4952956'],
    npa: ['A. E. Reed, R. B. Weinstock, F. Weinhold', 'J. Chem. Phys.', '83', '735', 1985, '10.1063/1.449486'],
    ibo: ['G. Knizia', 'J. Chem. Theory Comput.', '9', '4834', 2013, '10.1021/ct400687b'],
    hirsh: ['F. L. Hirshfeld', 'Theor. Chim. Acta', '44', '129', 1977, '10.1007/BF00549096'],
    cm5: ['A. V. Marenich, S. V. Jerome, C. J. Cramer et al.', 'J. Chem. Theory Comput.', '8', '527', 2012, '10.1021/ct200866d'],
    mk: ['B. H. Besler, K. M. Merz Jr., P. A. Kollman', 'J. Comput. Chem.', '11', '431', 1990, '10.1002/jcc.540110404'],
    chelpg: ['C. M. Breneman, K. B. Wiberg', 'J. Comput. Chem.', '11', '361', 1990, '10.1002/jcc.540110311'],
    resp: ['C. I. Bayly, P. Cieplak, W. D. Cornell et al.', 'J. Phys. Chem.', '97', '10269', 1993, '10.1021/j100142a004'],
    mayer: ['I. Mayer', 'Chem. Phys. Lett.', '97', '270', 1983, '10.1016/0009-2614(83)80005-0'],
    mulliken: ['R. S. Mulliken', 'J. Chem. Phys.', '23', '1833', 1955, '10.1063/1.1740588'],
    stable: ['R. Seeger, J. A. Pople', 'J. Chem. Phys.', '66', '3045', 1977, '10.1063/1.434318'],
    fukui: ['R. G. Parr, W. Yang', 'J. Am. Chem. Soc.', '106', '4049', 1984, '10.1021/ja00326a036'],
    electrophil: ['R. G. Parr, L. von Szentpály, S. Liu', 'J. Am. Chem. Soc.', '121', '1922', 1999, '10.1021/ja983494x'],
    qtaim: ['R. F. W. Bader', 'Chem. Rev.', '91', '893', 1991, '10.1021/cr00005a013'],
    bondpath: ['R. F. W. Bader', 'J. Phys. Chem. A', '102', '7314', 1998, '10.1021/jp981794v'],
    ellip: ['R. F. W. Bader, T. S. Slee, D. Cremer, E. Kraka', 'J. Am. Chem. Soc.', '105', '5061', 1983, '10.1021/ja00353a035'],
    hbondcp: ['U. Koch, P. L. A. Popelier', 'J. Phys. Chem.', '99', '9747', 1995, '10.1021/j100024a016'],
    df: ['F. Weigend', 'Phys. Chem. Chem. Phys.', '4', '4285', 2002, '10.1039/b204199p'],
    roothaan: ['C. C. J. Roothaan', 'Rev. Mod. Phys.', '23', '69', 1951, '10.1103/RevModPhys.23.69'],
    cbs: ['A. Halkier, T. Helgaker, P. Jørgensen et al.', 'Chem. Phys. Lett.', '286', '243', 1998, '10.1016/S0009-2614(98)00111-0'],
    rotor: ['K. S. Pitzer, W. D. Gwinn', 'J. Chem. Phys.', '10', '428', 1942, '10.1063/1.1723744'],
    mpack: ['H. J. Monkhorst, J. D. Pack', 'Phys. Rev. B', '13', '5188', 1976, '10.1103/PhysRevB.13.5188'],
    gpw: ['G. Lippert, J. Hutter, M. Parrinello', 'Mol. Phys.', '92', '477', 1997, '10.1080/002689797170220'],
    meci: ['B. G. Levine, J. D. Coe, T. J. Martínez', 'J. Phys. Chem. B', '112', '405', 2008, '10.1021/jp0761618'],
    wigner: ['C. A. Rozzi, D. Varsano, A. Marini et al.', 'Phys. Rev. B', '73', '205119', 2006, '10.1103/PhysRevB.73.205119'],
    oniom: ['M. Svensson, S. Humbel, R. D. J. Froese et al.', 'J. Phys. Chem.', '100', '19357', 1996, '10.1021/jp962071j'],
    noodleman: ['L. Noodleman', 'J. Chem. Phys.', '74', '5737', 1981, '10.1063/1.440939'],
    soda: ['T. Soda, Y. Kitagawa, T. Onishi et al.', 'Chem. Phys. Lett.', '319', '223', 2000, '10.1016/S0009-2614(00)00166-4'],
    bussi: ['G. Bussi, D. Donadio, M. Parrinello', 'J. Chem. Phys.', '126', '014101', 2007, '10.1063/1.2408420'],
    metad: ['A. Laio, M. Parrinello', 'Proc. Natl. Acad. Sci. U.S.A.', '99', '12562', 2002, '10.1073/pnas.202427399'],
    wtmetad: ['A. Barducci, G. Bussi, M. Parrinello', 'Phys. Rev. Lett.', '100', '020603', 2008, '10.1103/PhysRevLett.100.020603'],
    umbrella: ['G. M. Torrie, J. P. Valleau', 'J. Comput. Phys.', '23', '187', 1977, '10.1016/0021-9991(77)90121-8'],
    abf: ['E. Darve, A. Pohorille', 'J. Chem. Phys.', '115', '9169', 2001, '10.1063/1.1410978'],
    abfvec: ['G. Ciccotti, R. Kapral, E. Vanden-Eijnden', 'ChemPhysChem', '6', '1809', 2005, '10.1002/cphc.200400669'],
    pcseg: ['F. Jensen', 'J. Chem. Theory Comput.', '10', '1074', 2014, '10.1021/ct401026a'],
    ccd: ['T. H. Dunning Jr., K. A. Peterson, A. K. Wilson', 'J. Chem. Phys.', '114', '9244', 2001, '10.1063/1.1367373'],
    ccw: ['K. A. Peterson, T. H. Dunning Jr.', 'J. Chem. Phys.', '117', '10548', 2002, '10.1063/1.1520138'],
    scale15: ['M. K. Kesharwani, B. Brauer, J. M. L. Martin', 'J. Phys. Chem. A', '119', '1701', 2015, '10.1021/jp508422u'],
    scale96: ['A. P. Scott, L. Radom', 'J. Phys. Chem.', '100', '16502', 1996, '10.1021/jp960976r'],
    tddft: ['R. Bauernschmitt, R. Ahlrichs', 'Chem. Phys. Lett.', '256', '454', 1996, '10.1016/0009-2614(96)00440-X'],
    augj: ['P. F. Provasi, G. A. Aucar, S. P. A. Sauer', 'J. Chem. Phys.', '115', '1324', 2001, '10.1063/1.1379331'],
    def2ecp: ['D. Andrae, U. Häussermann, M. Dolg et al.', 'Theor. Chim. Acta', '77', '123', 1990, '10.1007/BF01114537'],
    respa: ['M. Tuckerman, B. J. Berne, G. J. Martyna', 'J. Chem. Phys.', '97', '1990', 1992, '10.1063/1.463137'],
  };

  const XC = {
    svwn: ['slater', 'vwn'], pbe: ['pbe'], blyp: ['b88', 'lyp'], bp86: ['b88', 'p86'], pw91: ['pw91'], 'b97-d': ['b97d'], tpss: ['tpss'], 'm06-l': ['m06l'],
    scan: ['scan'], r2scan: ['r2scan'], b3lyp: ['b3', 'lyp', 'b3lyp'], b3pw91: ['b3', 'pw91'], pbe0: ['pbe', 'pbe0'], tpssh: ['tpss', 'tpssh'], m06: ['m06'], 'm06-2x': ['m06'],
    'b97-1': ['b971'], 'cam-b3lyp': ['cam'], 'lc-wpbe': ['lcwpbe'], hse06: ['hse', 'hse06'], wb97x: ['wb97x'], 'wb97x-d': ['wb97xd'], 'wb97x-d3bj': ['wb97xv', 'wb97xd3bj'],
    'wb97x-v': ['wb97xv', 'vv10'], 'wb97m-v': ['wb97mv', 'vv10'],
  };
  const METHOD = {
    gfn2: ['gfn2'], gfn1: ['gfn1'], gfnff: ['gfnff'], mlpot: ['mlpot'], pm7: ['pm7'], pm6: ['pm6'], 'pm6-d3h4': ['pm6', 'd3h4'], am1: ['am1'], pm3: ['pm3'], rm1: ['rm1'],
    hf: ['roothaan'], mp2: ['mp2'], 'ri-mp2': ['mp2', 'rimp2'], 'scs-mp2': ['mp2', 'scs', 'rimp2'],
    b2plyp: ['b2plyp', 'rimp2'], mpw2plyp: ['mpw2plyp', 'rimp2'], 'b2gp-plyp': ['b2gpplyp', 'rimp2'], 'pbe0-dh': ['pbe0dh', 'rimp2'], 'dsd-pbep86': ['dsd', 'rimp2'], 'revdsd-pbep86': ['revdsd', 'rimp2'],
    ccsd: ['ccsd'], 'ccsd(t)': ['ccsd', 'ccsdt'],
  };
  const DISP = { d3zero: ['d3'], d3bj: ['d3', 'bj'], d4: ['d4'] };
  const SOLVENT = { pcm: ['iefpcm'], cpcm: ['cpcm'], smd: ['smd'], ddcosmo: ['ddcosmo'], alpb: ['alpb'], gbsa: ['alpb'], cosmo: ['cosmo'] };
  const PROP = {
    hirshfeld: ['hirsh'], cm5: ['cm5'], npa: ['npa'], iao: ['ibo'], ibo: ['ibo'], mk: ['mk'], chelpg: ['chelpg'], resp: ['resp'], mayer: ['mayer'], wiberg: ['npa'], cdft: ['fukui', 'electrophil'], qtaim: ['qtaim', 'bondpath', 'ellip', 'hbondcp'],
  };
  // İş adımı → konu ve kaynaklar (seçeneklere göre)
  const STEP = {
    opt: (o, lv) => (['gfnff'].includes(lv.method) ? [] : [['Geometri iyileştirme', ['tric']]]),
    ts: () => [['Geometri iyileştirme', ['tric']]],
    freq: (o) => [...(o.qrrho ? [['Termokimya', ['qrrho']]] : []), ...(o.vcd ? [['Titreşimsel dairesel dikroizm', ['vcd', 'vcdgiao']]] : []), ...(o.roa ? [['Raman optik etkinliği', ['roa', 'roagiao']]] : [])],
    neb: () => [['Tepkime yolu', ['neb']]],
    irc: () => [['Tepkime yolu', ['irc']]],
    md: (o) => [['Moleküler dinamik', [...((o.thermostat || 'csvr') === 'csvr' && o.ensemble !== 'nve' ? ['bussi'] : []), ...(o.mts === false ? [] : ['respa'])]], ...(o.bias ? [['Geliştirilmiş örnekleme', { metad: o.bias.biasfactor > 1 ? ['metad', 'wtmetad'] : ['metad'], umbrella: ['umbrella'], abf: ['abf', 'abfvec'] }[o.bias.kind] || []]] : [])],
    td: (o) => [
      ['Uyarılmış durumlar', { tda: ['tda'], tddft: ['tddft'], cis: ['tda'], eom: ['eom'], 'eom-ccsd': ['eom'], adc2: ['adc'], 'adc(2)': ['adc'], adc3: ['adc'], 'adc(3)': ['adc'] }[String(o.kind || '').toLowerCase()] || ['tddft']],
      ...(o.nto_states ? [['Doğal geçiş orbitalleri', ['nto']]] : []), ...(o.opt_root || o.target === 'opt' ? [['Uyarılmış durum gradyanı', ['tdgrad']]] : []), ...(o.meci ? [['Konik kesişim', ['meci']]] : []), ...(o.soc ? [['Spin–yörünge eşleşmesi', ['somf']]] : [])],
    polar: (o) => (o.optrot ? [['Optik dönme', ['orgiao']]] : []),
    nmr: (o) => [['NMR', ['giao', ...(o.j ? ['jcoup'] : [])]]],
    epr: () => [['EPR', ['gtensor']]],
    vpt2: () => [['Anharmonik titreşim', ['vpt2']]],
    vibronic: () => [['Vibronik spektrum', ['vibronic']]],
    casscf: (o) => [['Çok başvurulu yöntem', ['casscf', ...(o.nevpt2 ? ['nevpt2'] : []), ...(o.select === 'avas' ? ['avas'] : [])]]],
    ipea: () => [['İyonlaşma ve elektron ilgisi', ['ccsd', 'eom']]],
    composite: () => [['Bileşik enerji', ['cbs', 'mp2', 'ccsd', 'ccsdt']]],
    bsse: () => [['Temel set çakışma hatası', ['cp']]],
    bs: () => [['Kırık simetri', ['noodleman', 'soda']]],
    stable: () => [['SCF kararlılığı', ['stable']]],
    pbc: (o, lv, cell) => [['Periyodik hesap', ['gpw', 'gth', 'molopt', 'mpack', ...(cell && cell.dim < 3 ? ['wigner'] : [])]]],
  };

  /** Temel setin kaynakları; ad motorun kullandığı biçimde (def2-svp, 6-31+g(d,p), aug-cc-pvtz …). */
  function basisRefs(name) {
    const b = String(name || '').toLowerCase();
    if (!b || b.startsWith('gth') || b.startsWith('szv') || b.startsWith('dzvp') || b.startsWith('tzvp-m')) return [];
    if (b.startsWith('x2c-')) return ['x2cbas'];
    if (b.startsWith('def2-')) return /d$/.test(b) ? ['def2', 'def2d'] : ['def2'];
    if (b.startsWith('pcseg')) return ['pcseg'];
    if (b.startsWith('pcsseg')) return ['pcsseg'];
    if (b.startsWith('pcj')) return ['pcj'];
    if (b.startsWith('iglo')) return ['iglo'];
    if (b.startsWith('lanl')) return ['lanl'];
    if (b.endsWith('-j') && b.includes('cc-pv')) return ['cc', 'aug', 'augj'];
    if (b.includes('cc-p')) return ['cc', ...(b.includes('+d)') ? ['ccd'] : []), ...(b.includes('cc-pw') ? ['ccw'] : []), ...(b.startsWith('aug') ? ['aug'] : b.startsWith('jun') || b.startsWith('may') ? ['aug', 'jun'] : [])];
    if (b.startsWith('sto-3g')) return ['sto3g'];
    if (b.startsWith('3-21')) return ['321g'];
    const m = /^6-31(1?)(\+*)g(.*)$/.exec(b);
    if (!m) return [];
    return [m[1] ? '6311g' : '631g', ...(m[3] && !m[1] ? ['pol'] : []), ...(m[2] ? ['diffuse'] : [])];
  }

  // def2 setlerinin etkin çekirdek potansiyeli kullandığı elementler (Rb–Rn)
  const HEAVY = new Set(('Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn').split(' '));

  const text = (k) => { const [a, j, v, p, y] = R[k]; return `${a}, ${j} ${v ? `${v}, ` : ''}${p} (${y})`; };
  const entry = (k) => ({ key: k, text: text(k), doi: R[k][5], url: `https://doi.org/${encodeURI(R[k][5]).replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29'))}` });

  /** İşin kaynakları, konu başlığıyla; '@prev' düzeyi önceki adımınkidir. */
  function forJob(job) {
    const out = new Map();
    const seen = new Set();
    const add = (topic, keys) => {
      for (const k of keys || []) {
        if (!R[k] || seen.has(k)) continue;
        seen.add(k);
        if (!out.has(topic)) out.set(topic, []);
        out.get(topic).push(entry(k));
      }
    };
    const heavy = ((job && job.molecule && job.molecule.atoms) || []).some((a) => HEAVY.has(a[0]));
    const level = (lv, crystal) => {
      if (!lv || typeof lv !== 'object') return;
      if (lv.oniom) {
        add('Katmanlı hesap', ['oniom']);
        level(lv.oniom.low_level);
        level(lv.oniom.mid_level);
      }
      add(lv.method === 'dft' ? 'Yoğunluk fonksiyoneli' : 'Elektronik yapı yöntemi', lv.method === 'dft' ? XC[lv.xc] : METHOD[lv.method]);
      if (['ccsd', 'ccsd(t)'].includes(lv.method)) add('Tanı', ['t1']);
      add('Dispersiyon düzeltmesi', DISP[lv.disp]);
      if (!crystal) add('Temel set', [...basisRefs(lv.basis), ...(heavy && /^def2-/i.test(lv.basis || '') ? ['def2ecp'] : [])]);
      if (lv.rel === 'x2c') add('Göreli Hamiltonyen', ['x2c']);
      if (lv.df && !crystal) add('Yoğunluk uydurma', ['df']);
    };
    let cur = null;
    for (const s of (job && job.steps) || []) {
      const lv = s.level === '@prev' || !s.level ? cur : s.level;
      cur = lv || cur;
      const o = s.options || {};
      // Çok başvurulu ve EOM hesapları HF orbitallerinden başlar: düzeyin fonksiyoneli ve dispersiyonu kullanılmaz
      level(lv && ['casscf', 'ipea'].includes(s.type) ? { ...lv, method: 'hf', disp: 'none' } : lv, s.type === 'pbc');
      if (s.solvent && s.solvent.model) add('Çözücü modeli', SOLVENT[s.solvent.model]);
      for (const [topic, keys] of (STEP[s.type] ? STEP[s.type](o, lv || {}, s.cell || (job && job.cell) || o) : [])) add(topic, keys);
      if (o.freq_scale && o.freq_scale !== 1 && lv) { const f = D() && D().FREQ_SCALES.find((x) => x.method === lv.method && (!x.xc || x.xc === lv.xc) && x.basis === lv.basis); add('Frekans ölçeği', f ? [/2015/.test(f.ref) ? 'scale15' : 'scale96'] : []); }
      for (const p of o.properties || []) add('Yük ve bağ çözümlemesi', PROP[p]);
    }
    return [...out].map(([topic, refs]) => ({ topic, refs }));
  }

  M3D.CalcRefs = { REFS: R, XC, METHOD, SOLVENT, PROP, basisRefs, entry, forJob };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcRefs;
})(typeof window !== 'undefined' ? window : globalThis);
