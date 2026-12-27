'use strict';
// Kinetik: tünelleme, geçiş durumu kuramı, durum sayımı ve kinetik model çözümü
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = undefined;
require('../../js/thermo.js');
require('../../js/fit.js');
const K = require('../../js/kinetics.js');
const TH = globalThis.M3D.Thermo;

const { BOLTZMANN, PLANCK, HARTREE_J, AVOGADRO, R_J, CM_J, ATM } = K.CONST;

// Basit türler: su benzeri üç atomlu ve iki atomlu (gerçek sayılar değil, tutarlılık için)
const water = {
  name: 'R', E0: -76.4, freqs: [1600, 3700, 3800],
  masses: [15.9949146196, 1.00782503207, 1.00782503207],
  coords: [[0, 0, 0.1173], [0, 0.7572, -0.4692], [0, -0.7572, -0.4692]],
  sigma: 2, mult: 1,
};
const ts = { ...water, name: 'TS', E0: -76.37, freqs: [1200, 3600], imag: 1100 };
const prod = { ...water, name: 'P', E0: -76.41, freqs: [1500, 3650, 3750] };
const h2 = { name: 'H2', E0: -1.17, freqs: [4400], masses: [1.00782503207, 1.00782503207], coords: [[0, 0, 0], [0, 0, 0.74]], sigma: 2, mult: 1 };

describe('Tünelleme', () => {
  it('Wigner: ν=0 iken κ=1, formül bilinen değeri verir', () => {
    assert.equal(K.wigner(0, 300), 1);
    const T = 298.15;
    const u = (1000 * CM_J) / (BOLTZMANN * T);
    assert.ok(Math.abs(K.wigner(1000, T) - (1 + (u * u) / 24)) < 1e-12);
    assert.ok(K.wigner(1000, 200) > K.wigner(1000, 400), 'düşük sıcaklıkta tünelleme daha önemli');
  });

  it('Eckart: küçük sanal frekansta κ→1, engel büyüdükçe parabolik limite yaklaşır', () => {
    assert.ok(Math.abs(K.eckart({ Vf: 10, Vr: 10, nuIm: 20, T: 300 }) - 1) < 0.01);
    const T = 298.15;
    const x = (1000 * CM_J) / (BOLTZMANN * T) / 2;
    const bell = x / Math.sin(x);                       // sonsuz engelin parabolik sınırı
    const k300 = K.eckart({ Vf: 300, Vr: 300, nuIm: 1000, T });
    const k10 = K.eckart({ Vf: 10, Vr: 10, nuIm: 1000, T });
    assert.ok(k10 < k300 && k300 < bell, `${k10} < ${k300} < ${bell}`);
    assert.ok(bell - k300 < 0.1, 'yüksek engelde parabolik limite yakın');
  });

  it('Eckart düşük sıcaklıkta büyür ve sonlu kalır; asimetrik engelde simetrikten küçüktür', () => {
    const cold = K.eckart({ Vf: 10, Vr: 10, nuIm: 1000, T: 150 });
    const warm = K.eckart({ Vf: 10, Vr: 10, nuIm: 1000, T: 500 });
    assert.ok(Number.isFinite(cold) && cold > warm && warm > 1);
    assert.ok(K.eckart({ Vf: 5, Vr: 20, nuIm: 1000, T: 298.15 }) < K.eckart({ Vf: 5, Vr: 5, nuIm: 1000, T: 298.15 }) * 1.2);
  });

  it('geçirgenlik 0 ile 1 arasındadır ve enerjiyle artar', () => {
    const Vf = 10 * 4.184 * 1000 / AVOGADRO;
    const nu = 1000 * 2.99792458e10;
    const p = [0.2, 0.6, 1.0, 1.5].map((f) => K.eckartP(f * Vf, Vf, Vf, nu));
    for (const v of p) assert.ok(v >= 0 && v <= 1);
    for (let i = 1; i < p.length; i++) assert.ok(p[i] > p[i - 1], 'enerji arttıkça geçirgenlik artar');
    assert.ok(p[3] > 0.9, 'engelin üstünde geçirgenlik 1’e yakın');
  });
});

describe('Geçiş durumu kuramı', () => {
  it('tek moleküllü hız sabiti (kT/h)·e^{−ΔG‡/RT} ile birebir aynıdır', () => {
    const T = 298.15;
    const r = K.tst({ girdiler: [water], gecis: ts, T, tunel: 'yok' });
    const gTS = TH.thermo(ts.E0, ts.freqs, ts.masses, ts.coords, { temperature: T, sym_number: 2, mult: 1 }).G;
    const gR = TH.thermo(water.E0, water.freqs, water.masses, water.coords, { temperature: T, sym_number: 2, mult: 1 }).G;
    const dG = gTS - gR;
    const k = ((BOLTZMANN * T) / PLANCK) * Math.exp((-dG * HARTREE_J * AVOGADRO) / (R_J * T));
    assert.ok(Math.abs(r.k / k - 1) < 1e-12, `${r.k} ≠ ${k}`);
    assert.equal(r.mertebe, 1);
    assert.equal(r.birim, '1/s');
    assert.ok(Math.abs(r.dG_kcal - dG * 627.5094740631) < 1e-9);
  });

  it('iki moleküllü tepkimede standart derişime bölünür; çözeltide c°=1 M', () => {
    const T = 298.15;
    // İki moleküllü geçiş durumu: iki girdinin toplamına yakın enerji, yoksa k sayısal olarak sıfıra iner
    const ts2 = { ...ts, name: 'TS2', E0: water.E0 + h2.E0 + 0.03, freqs: [800, 1200, 3600, 3700] };
    const gaz = K.tst({ girdiler: [water, h2], gecis: ts2, T, tunel: 'yok' });
    const coz = K.tst({ girdiler: [water, h2], gecis: ts2, T, tunel: 'yok', standart: 'cozelti' });
    assert.equal(gaz.mertebe, 2);
    assert.equal(gaz.birim, 'L/(mol·s)');
    const c0 = ATM / (R_J * T) / 1000;
    assert.ok(Math.abs(gaz.c0 / c0 - 1) < 1e-12);
    assert.ok(Math.abs(coz.c0 - 1) < 1e-12);
    assert.ok(Math.abs(gaz.k / coz.k - 1 / c0) < 1e-6 * (1 / c0), 'tek fark standart derişim');
  });

  it('tünelleme k’yi büyütür; Eckart ürün verilmezse Wigner’a düşer', () => {
    const T = 250;
    const base = K.tst({ girdiler: [water], gecis: ts, T, tunel: 'yok' });
    const wig = K.tst({ girdiler: [water], gecis: ts, T, tunel: 'wigner' });
    const eck = K.tst({ girdiler: [water], gecis: ts, T, tunel: 'eckart', urunler: [prod] });
    assert.ok(wig.kappa > 1 && eck.kappa > wig.kappa);
    assert.ok(Math.abs(wig.k / base.k - wig.kappa) < 1e-9);
    const noProd = K.tst({ girdiler: [water], gecis: ts, T, tunel: 'eckart' });
    assert.ok(Math.abs(noProd.kappa - wig.kappa) < 1e-12, 'ürün yoksa Wigner');
  });

  it('eksik veri anlaşılır hata verir', () => {
    assert.throws(() => K.tst({ girdiler: [], gecis: ts }), /girdi/i);
    assert.throws(() => K.tst({ girdiler: [water] }), /[Gg]eçiş/);
    assert.throws(() => K.gibbs({ name: 'x', E0: 0, freqs: [] }, 300), /atom/i);
  });

  it('Arrhenius ve Eyring uydurmaları k(T) eğrisini geri verir', () => {
    const temps = [250, 300, 350, 400, 450, 500];
    const rows = K.curve(temps, { girdiler: [water], gecis: ts, tunel: 'yok' });
    assert.equal(rows.length, temps.length);
    const ar = K.arrhenius(rows);
    assert.ok(ar.r2 > 0.999, `r2=${ar.r2}`);
    const ey = K.eyring(rows);
    assert.ok(ey.r2 > 0.9999);
    // Eyring ΔH‡ ile orta sıcaklıktaki ΔH‡ birbirine yakın olmalı (kcal/mol)
    const mid = rows[2];
    assert.ok(Math.abs(ey.dH_kcal - mid.dH_kcal) < 1.0, `${ey.dH_kcal} ≈ ${mid.dH_kcal}`);
    // Arrhenius Ea ≈ ΔH‡ + RT (tek moleküllü)
    const approx = mid.dH_kcal + (R_J * 375) / 4184;
    assert.ok(Math.abs(ar.Ea_kcal - approx) < 1.0, `${ar.Ea_kcal} ≈ ${approx}`);
  });

  it('yarı ömür ve değişimsel kuram', () => {
    assert.ok(Math.abs(K.halfLife(2, 1) - Math.LN2 / 2) < 1e-12);
    assert.equal(K.halfLife(0, 1), null);
    const pts = [
      { s: -1, species: { ...ts, E0: -76.375 } },
      { s: 0, species: ts },
      { s: 1, species: { ...ts, E0: -76.372 } },
    ];
    const v = K.cvt(pts, { girdiler: [water], T: 298.15, tunel: 'yok', gecis: ts });
    assert.equal(v.rows.length, 3);
    assert.ok(v.top.dG >= v.rows[0].dG && v.top.dG >= v.rows[2].dG, 'en yüksek serbest enerji seçilir');
    assert.ok(v.k <= K.tst({ girdiler: [water], gecis: ts, T: 298.15, tunel: 'yok' }).k * 1.0000001);
  });
});

describe('Durum sayımı ve RRKM', () => {
  it('tek osilatörde doğrudan sayım tam sonucu verir', () => {
    const st = K.states([1000], 5000, 10);
    for (const [E, w] of [[0, 1], [1000, 2], [2500, 3], [5000, 6]]) {
      assert.equal(st.sum[E / 10], w, `W(${E})`);
    }
  });

  it('iki osilatörde sayım bilinen değerleri verir', () => {
    const st = K.states([1000, 2000], 4000, 10);
    assert.equal(st.sum[0], 1);                            // (0,0)
    assert.equal(st.sum[200], 4);                          // 2000 cm⁻¹'e kadar: (0,0) (1,0) (2,0) (0,1)
    assert.equal(st.sum[400], 9);                          // 4000: yukarıdakiler + (3,0) (4,0) (1,1) (2,1) (0,2)
  });

  it('RRKM: engel altında sıfır, enerjiyle artar', () => {
    const r = K.rrkm({ freqs: [500, 1000, 1500], freqsTS: [600, 1200], E0: 3000, dE: 50, Emax: 20000 });
    const at = (E) => r.rows.find((x) => x.E === E).k;
    assert.equal(at(1000), 0);
    assert.ok(at(5000) > 0);
    assert.ok(at(15000) > at(5000), 'yüksek enerjide hız artar');
    assert.ok(Number.isFinite(at(20000)));
  });
});

describe('Kinetik model', () => {
  it('metin çözümlemesi: katsayı, tersinir ok, açıklama ve hata', () => {
    const m = K.parseModel('# deneme\n2A + B -> C ; k=1e3\nC <=> D ; k=2, kr=0.5\nbozuk satır');
    assert.deepEqual(m.species, ['A', 'B', 'C', 'D']);
    assert.equal(m.reactions.length, 2);
    assert.equal(m.reactions[0].reactants.A, 2);
    assert.equal(m.reactions[0].k, 1000);
    assert.ok(m.reactions[1].reversible);
    assert.equal(m.reactions[1].kr, 0.5);
    assert.equal(m.errors.length, 1);
  });

  it('birinci mertebe çözüm analitik sonuca uyar ve kütle korunur', () => {
    const m = K.parseModel('A -> B ; k=2');
    const s = K.simulate(m, { c0: { A: 1 }, tEnd: 2, points: 21 });
    for (let i = 0; i < s.t.length; i++) {
      assert.ok(Math.abs(s.c[i][0] - Math.exp(-2 * s.t[i])) < 1e-5, `t=${s.t[i]}`);
      assert.ok(Math.abs(s.c[i][0] + s.c[i][1] - 1) < 1e-9, 'kütle korunur');
    }
  });

  it('tersinir tepkime dengeye K=k/kr oranıyla gider', () => {
    const m = K.parseModel('A <=> B ; k=3, kr=1');
    const s = K.simulate(m, { c0: { A: 1 }, tEnd: 10, points: 5 });
    const [a, b] = s.c[s.c.length - 1];
    assert.ok(Math.abs(b / a - 3) < 1e-3, `K=${b / a}`);
  });

  it('katı sistem (hızlı ve yavaş adım) kararlı çözülür', () => {
    const m = K.parseModel('A -> B ; k=1e6\nB -> C ; k=1');
    const s = K.simulate(m, { c0: { A: 1 }, tEnd: 5, points: 6 });
    const last = s.c[s.c.length - 1];
    assert.ok(last[0] < 1e-9, 'A tükenir');
    assert.ok(Math.abs(last[2] - (1 - Math.exp(-5))) < 1e-3, `C=${last[2]}`);
    assert.ok(Math.abs(last.reduce((x, y) => x + y, 0) - 1) < 1e-6);
  });

  it('ikinci mertebe çözüm analitik sonuca uyar', () => {
    const m = K.parseModel('A + A -> B ; k=0.5');
    const s = K.simulate(m, { c0: { A: 1 }, tEnd: 4, points: 9 });
    for (let i = 0; i < s.t.length; i++) {
      const exact = 1 / (1 + 2 * 0.5 * s.t[i]);          // d[A]/dt = −2k[A]²
      assert.ok(Math.abs(s.c[i][0] - exact) < 2e-4, `t=${s.t[i]} ${s.c[i][0]} ≠ ${exact}`);
    }
  });

  it('duyarlılık ve akı: yavaş adım baskındır, paylar toplamı 1’dir', () => {
    const m = K.parseModel('A -> B ; k=10\nB -> C ; k=0.1');
    const sens = K.sensitivity(m, { c0: { A: 1 }, tEnd: 5, points: 20 });
    const ci = m.species.indexOf('C');
    assert.ok(sens.rows[1].values[ci] > sens.rows[0].values[ci], 'C’nin oluşumu yavaş adıma duyarlı');
    const f = K.flux(m, { A: 1, B: 0.5, C: 0 });
    assert.ok(Math.abs(f.reduce((s, x) => s + x.share, 0) - 1) < 1e-12);
    assert.ok(Math.abs(f[0].rate - 10) < 1e-12 && Math.abs(f[1].rate - 0.05) < 1e-12);
  });

  it('hız sabiti uydurma sentetik veriyi geri bulur', () => {
    const truth = K.parseModel('A -> B ; k=1.7');
    const ref = K.simulate(truth, { c0: { A: 1 }, tEnd: 2, points: 9 });
    const data = { species: 'A', rows: ref.t.map((t, i) => ({ t, c: ref.c[i][0] })) };
    const guess = K.parseModel('A -> B ; k=0.4');
    const fit = K.fitRates(guess, data, { c0: { A: 1 } });
    assert.ok(Math.abs(fit.k[0].k - 1.7) < 0.05, `k=${fit.k[0].k}`);
    assert.ok(fit.r2 > 0.999);
  });

  it('boş model ve geçersiz süre hata verir', () => {
    assert.throws(() => K.simulate({ species: [], reactions: [] }, {}), /boş/i);
    assert.throws(() => K.simulate(K.parseModel('A -> B ; k=1'), { tEnd: 0 }), /süre/i);
  });
});
