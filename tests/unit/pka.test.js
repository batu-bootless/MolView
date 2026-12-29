'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert');
const P = require('../../js/pka.js');

// Küçük yardımcı: element dizgesi ve bağ listesinden çizge
const mol = (els, bonds, charges = {}) => P.finish({
  atoms: els.split(' ').map((el, i) => ({ el, x: 0, y: 0, z: 0, charge: charges[i] || 0, h: 0, arom: false, ring: 0 })),
  bonds: bonds.map(([a, b, o]) => ({ a, b, order: o || 1 })),
});
const benz = (n = 0) => { const b = []; for (let i = 0; i < 6; i++) b.push([n + i, n + ((i + 1) % 6), i % 2 ? 1 : 2]); return b; };
const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: ${got} ≈ ${want} (±${tol}) değil`);
const of = (g, kind) => P.sites(g).filter((s) => (kind ? s.kind === kind : true));
const best = (g, kind, want) => {
  const ss = of(g, kind);
  assert.ok(ss.length, 'merkez bulunamadı');
  return ss.reduce((b, s) => (Math.abs(s.pka - want) < Math.abs(b.pka - want) ? s : b)).pka;
};

const ASETIK_MOL = [
  'asetik asit', '  MolView', '',
  '  4  3  0  0  0  0  0  0  0  0999 V2000',
  '    0.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0',
  '    1.5000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0',
  '    2.1000    1.1000    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0',
  '    2.1000   -1.1000    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0',
  '  1  2  1  0  0  0  0',
  '  2  3  2  0  0  0  0',
  '  2  4  1  0  0  0  0',
  'M  END',
].join('\n');

describe('Yapı okuma', () => {
  it('mol dosyasından atom, bağ ve örtük hidrojen', () => {
    const g = P.graph(ASETIK_MOL);
    assert.equal(g.atoms.length, 4);
    assert.equal(g.bonds.length, 3);
    assert.equal(P.hCount(g, 0), 3, 'metil üç hidrojen');
    assert.equal(P.hCount(g, 2), 0, 'karbonil oksijeni hidrojensiz');
    assert.equal(P.hCount(g, 3), 1, 'asit oksijeni bir hidrojen');
  });

  it('yüklü atomlar M  CHG satırından okunur', () => {
    const g = P.graph(ASETIK_MOL.replace('M  END', 'M  CHG  1   4  -1\nM  END'));
    assert.equal(g.atoms[3].charge, -1);
    assert.equal(P.hCount(g, 3), 0, 'karboksilat oksijeninde hidrojen kalmaz');
  });

  it('halka ve aromatiklik', () => {
    const g = mol('C C C C C C', benz());
    assert.equal(g.rings.length, 1);
    assert.equal(g.rings[0].length, 6);
    assert.ok(g.atoms.every((a) => a.arom), 'benzen halkası aromatik');
    const open = mol('C C C C', [[0, 1], [1, 2], [2, 3]]);
    assert.equal(open.rings.length, 0);
  });

  it('yüksüz yazılmış nitro grubuna hidrojen eklenmez', () => {
    const g = mol('C N O O', [[0, 1], [1, 2, 2], [1, 3]]);
    assert.equal(P.hCount(g, 3), 0);
    assert.equal(g.atoms[3].charge, -1);
  });
});

describe('pKa kestirimi', () => {
  it('karboksilik asitler ve çekici gruplar', () => {
    near(best(mol('C C O O', [[0, 1], [1, 2, 2], [1, 3]]), 'asit', 4.76), 4.76, 0.3, 'asetik asit');
    near(best(mol('C O O', [[0, 1, 2], [0, 2]]), 'asit', 3.75), 3.75, 0.3, 'formik asit');
    near(best(mol('Cl C C O O', [[0, 1], [1, 2], [2, 3, 2], [2, 4]]), 'asit', 2.86), 2.86, 0.5, 'kloroasetik asit');
    near(best(mol('Cl C Cl Cl C O O', [[0, 1], [1, 2], [1, 3], [1, 4], [4, 5, 2], [4, 6]]), 'asit', 0.65), 0.65, 0.7, 'trikloroasetik asit');
  });

  it('aromatik asitlerde Hammett konumu', () => {
    near(best(mol('C C C C C C C O O', [...benz(), [0, 6], [6, 7, 2], [6, 8]]), 'asit', 4.2), 4.20, 0.3, 'benzoik asit');
    const nitro = mol('C C C C C C C O O N O O', [...benz(), [0, 6], [6, 7, 2], [6, 8], [3, 9], [9, 10, 2], [9, 11]]);
    near(best(nitro, 'asit', 3.44), 3.44, 0.5, '4-nitrobenzoik asit');
    const salis = mol('C C C C C C C O O O', [...benz(), [0, 6], [6, 7, 2], [6, 8], [1, 9]]);
    near(best(salis, 'asit', 2.97), 2.97, 0.5, 'salisilik asit (orto)');
  });

  it('fenollerde rezonans kararlanması', () => {
    near(best(mol('C C C C C C O', [...benz(), [0, 6]]), 'asit', 9.99), 9.99, 0.3, 'fenol');
    const p4 = mol('C C C C C C O N O O', [...benz(), [0, 6], [3, 7], [7, 8, 2], [7, 9]]);
    near(best(p4, 'asit', 7.15), 7.15, 0.8, '4-nitrofenol');
    const m3 = mol('C C C C C C O N O O', [...benz(), [0, 6], [2, 7], [7, 8, 2], [7, 9]]);
    assert.ok(best(m3, 'asit', 8.4) > best(p4, 'asit', 7.15), 'meta nitro, para nitrodan az etkiler');
  });

  it('aminler ve azot bazları', () => {
    near(best(mol('C N', [[0, 1]]), 'baz', 10.66), 10.66, 0.4, 'metilamin');
    near(best(mol('C N C C', [[0, 1], [1, 2], [1, 3]]), 'baz', 9.80), 9.80, 0.4, 'trimetilamin');
    near(best(mol('C C C C C C N', [...benz(), [0, 6]]), 'baz', 4.61), 4.61, 0.3, 'anilin');
    near(best(mol('N C C C C C', benz()), 'baz', 5.23), 5.23, 0.3, 'piridin');
    near(best(mol('N C N C C', [[0, 1, 2], [1, 2], [2, 3], [3, 4, 2], [4, 0]]), 'baz', 6.95), 6.95, 0.4, 'imidazol');
    near(best(mol('N C C C C C N', [...benz(), [3, 6]]), 'baz', 9.11), 9.11, 0.8, '4-aminopiridin');
  });

  it('amitler baz sayılmaz, nitriller ve nitro gruplar atlanır', () => {
    assert.equal(of(mol('C C O N', [[0, 1], [1, 2, 2], [1, 3]]), 'baz').length, 0, 'asetamit');
    assert.equal(of(mol('C C N', [[0, 1], [1, 2, 3]]), 'baz').length, 0, 'asetonitril');
    assert.equal(of(mol('C N O O', [[0, 1], [1, 2, 2], [1, 3]]), 'baz').length, 0, 'nitrometan');
  });

  it('amino asitte iç yük etkileşimi', () => {
    const gly = mol('N C C O O', [[0, 1], [1, 2], [2, 3, 2], [2, 4]]);
    const ss = P.sites(gly);
    assert.equal(ss.length, 2);
    near(best(gly, 'asit', 2.35), 2.35, 0.8, 'glisin karboksili');
    near(best(gly, 'baz', 9.78), 9.78, 0.8, 'glisin amini');
    const asetik = best(mol('C C O O', [[0, 1], [1, 2, 2], [1, 3]]), 'asit', 4.76);
    assert.ok(best(gly, 'asit', 2.35) < asetik - 1, 'protonlu amin asidi güçlendirir');
  });

  it('kestirim modeli ve kayma alanları bildirilir', () => {
    const s = P.sites(mol('C C C C C C O', [...benz(), [0, 6]]))[0];
    assert.equal(s.model, 'Hammett');
    assert.equal(s.group, 'fenol');
    assert.equal(s.base, P.BASE.fenol);
    const al = P.sites(mol('C C O O', [[0, 1], [1, 2, 2], [1, 3]]))[0];
    assert.equal(al.model, 'Taft');
  });
});

describe('pH dağılımı', () => {
  const gly = mol('N C C O O', [[0, 1], [1, 2], [2, 3, 2], [2, 4]]);
  const sites = P.sites(gly);

  it('merkez payı pKa değerinde yarıdır', () => {
    for (const s of sites) near(P.fraction(s, s.pka), 0.5, 1e-9, s.group);
    const acid = sites.find((s) => s.kind === 'asit');
    assert.ok(P.fraction(acid, acid.pka + 2) > 0.98, 'yüksek pH asidi iyonlaştırır');
    assert.ok(P.fraction(acid, acid.pka - 2) < 0.02, 'düşük pH asidi nötr bırakır');
  });

  it('mikro-tür payları toplamı bire eşittir', () => {
    for (const pH of [1, 4, 7, 10, 13]) {
      const m = P.micro(sites, pH);
      near(m.reduce((s, x) => s + x.f, 0), 1, 1e-9, `pH ${pH}`);
      assert.equal(m.length, 2 ** sites.length);
    }
  });

  it('baskın tür pH ile değişir', () => {
    assert.equal(P.dominant(sites, 1).q, 1, 'asitli ortamda katyon');
    assert.equal(P.dominant(sites, 6).q, 0, 'nötr pH\'ta çift iyon ya da nötr');
    assert.equal(P.dominant(sites, 12).q, -1, 'bazik ortamda anyon');
  });

  it('ortalama yük ve izoelektrik nokta', () => {
    assert.ok(P.netCharge(sites, 0) > 0.9);
    assert.ok(P.netCharge(sites, 14) < -0.9);
    const pi = P.pI(sites);
    near(pi, 6.0, 1.0, 'glisin izoelektrik noktası');
    near(P.netCharge(sites, pi), 0, 1e-6, 'izoelektrik noktada yük');
  });

  it('eğri: pH dizisi, yük ve tür payları', () => {
    const c = P.curve(sites, { from: 0, to: 14, step: 0.5 });
    assert.equal(c.pH.length, 29);
    assert.equal(c.charge.length, 29);
    for (let i = 1; i < c.charge.length; i++) assert.ok(c.charge[i] <= c.charge[i - 1] + 1e-9, 'yük pH ile azalır');
    for (let i = 0; i < c.pH.length; i++) near(c.species.reduce((s, x) => s + x.f[i], 0), 1, 1e-9, `pH ${c.pH[i]}`);
    assert.deepEqual(c.species.map((x) => x.q), [-1, 0, 1]);
  });

  it('dağılma katsayısı nötr türün payıyla düşer', () => {
    const logP = 2;
    near(P.logD(logP, sites, 6), logP + Math.log10(sites.reduce((f, s) => f * (1 - P.fraction(s, 6)), 1)), 1e-12, 'logD');
    assert.ok(P.logD(logP, sites, 6) < logP, 'iyonlaşma dağılmayı düşürür');
    const phenol = P.sites(mol('C C C C C C O', [...benz(), [0, 6]]));
    near(P.logD(1.5, phenol, 2), 1.5, 1e-6, 'iyonlaşmayan pH\'ta logD = logP');
  });
});

describe('Eşlenik tür', () => {
  it('asitten proton alınır, yük eksilir', () => {
    // asetik asit: açık hidrojenli karboksil
    const g = mol('C C O O H', [[0, 1], [1, 2, 2], [1, 3], [3, 4]]);
    const s = P.sites(g).find((x) => x.kind === 'asit');
    const ion = P.ionize(g, s);
    assert.equal(ion.atoms.length, 4, 'hidrojen atomu çıkarılır');
    assert.equal(ion.charge, -1);
    assert.equal(ion.atoms[ion.site].charge, -1);
    assert.ok(!ion.bonds.some((b) => b.a === undefined || b.b === undefined), 'bağ dizini kalmaz');
  });
  it('örtük hidrojenli asitte sayaç azalır', () => {
    const g = mol('C C O O', [[0, 1], [1, 2, 2], [1, 3]]);
    const s = P.sites(g).find((x) => x.kind === 'asit');
    const h0 = P.hCount(g, s.i);
    const ion = P.ionize(g, s);
    assert.equal(ion.atoms.length, 4);
    assert.equal(ion.atoms[ion.site].h, h0 - 1);
    assert.equal(ion.charge, -1);
  });
  it('bazda proton eklenir, yük artar', () => {
    const g = mol('C C N', [[0, 1], [1, 2]]);
    const s = P.sites(g).find((x) => x.kind === 'baz');
    const ion = P.ionize(g, s);
    assert.equal(ion.atoms.length, 3);
    assert.equal(ion.charge, 1);
    assert.equal(ion.atoms[ion.site].h, 3);
  });
});

describe('Kuantum kimyası termodinamik döngüsü', () => {
  const HARTREE_KCAL = 627.509474;
  const RT_LN10 = 0.0019872041 * 298.15 * Math.LN10;

  it('mutlak döngü hedef pKa değerini verir', () => {
    const gH = P.G_PROTON_GAS + P.G_PROTON_SOLV;
    const want = 4.76;
    const gAH = -100;                                    // keyfi başlangıç
    const gA = gAH - gH + (want * RT_LN10) / HARTREE_KCAL;
    const r = P.cyclePka({ gAH, gA });
    near(r.pka, want, 1e-6, 'mutlak pKa');
    assert.equal(r.mode, 'mutlak');
  });

  it('bağıl döngü kıyas asidinin pKa değerine oturur', () => {
    const ref = { gAH: -80, gA: -80.4, pka: 4.76 };
    const same = P.cyclePka({ gAH: ref.gAH, gA: ref.gA, ref });
    near(same.pka, ref.pka, 1e-9, 'özdeş enerjilerde kıyasla aynı');
    const lower = P.cyclePka({ gAH: ref.gAH, gA: ref.gA - 2 / HARTREE_KCAL, ref });
    assert.ok(lower.pka < ref.pka, 'anyonu kararlı asit daha güçlüdür');
    near(lower.pka, ref.pka - 2 / RT_LN10, 1e-6, 'iki kcal/mol kayma');
    assert.equal(lower.mode, 'bağıl');
  });

  it('eksik veri hata verir', () => {
    assert.throws(() => P.cyclePka({ gAH: NaN, gA: 1 }), /Serbest enerji/);
    assert.throws(() => P.cyclePka({ gAH: 1, gA: 2, ref: { pka: 4 } }), /kıyas asidi/);
  });
});

describe('Üre ve amit azotu baz değildir', () => {
  it('üre (C=O iki azot arası) merkez vermez', () => {
    const ure = mol('C N C O N C', [[0, 1], [1, 2], [2, 3, 2], [2, 4], [4, 5]]);
    assert.equal(P.sites(ure).length, 0, 'üre azotları suda baz değildir (eşlenik asit pKa ≈ 0)');
  });
  it('karbamat ve sülfonamit azotu da merkez vermez', () => {
    const karbamat = mol('C O C O N C', [[0, 1], [1, 2], [2, 3, 2], [2, 4], [4, 5]]);
    assert.equal(P.sites(karbamat).filter((x) => x.kind === 'baz').length, 0);
    const sulfonamit = mol('C S N O O', [[0, 1], [1, 2], [1, 3, 2], [1, 4, 2]]);
    const ss = P.sites(sulfonamit);
    assert.equal(ss.filter((x) => x.kind === 'baz').length, 0, 'sülfonamit azotu baz değildir');
    assert.equal(ss.filter((x) => x.kind === 'asit').length, 1, 'sülfonamit zayıf asittir');
  });
  it('gerçek amidin ve guanidin baz kalır', () => {
    const bz = mol('N C N C C C C C C', [[0, 1], [1, 2, 2], [1, 3], [3, 4, 2], [4, 5], [5, 6, 2], [6, 7], [7, 8, 2], [8, 3]]);
    const a = P.sites(bz).filter((s) => s.group === 'amidin');
    assert.equal(a.length, 1);
    assert.ok(a[0].pka > 10, `amidin pKa yüksek olmalı: ${a[0].pka}`);
    const gu = mol('N C N N', [[0, 1], [1, 2, 2], [1, 3]]);
    assert.equal(P.sites(gu).filter((s) => s.group === 'guanidin').length, 1);
  });
  it('asil guanidinde amit kolu değil guanidin kolu baz olur', () => {
    // CH3-C(=O)-NH-C(=NH)-NH2
    const ag = mol('C C O N C N N', [[0, 1], [1, 2, 2], [1, 3], [3, 4], [4, 5, 2], [4, 6]]);
    const bazlar = P.sites(ag).filter((s) => s.kind === 'baz');
    assert.ok(bazlar.every((s) => s.group === 'guanidin' || s.group === 'amidin'), JSON.stringify(bazlar));
  });
});
