'use strict';
// js/polymer.js: monomer listesi, dizi kurma, SMILES, kütle, molekül ağırlığı dağılımı
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const P = require('../../js/polymer.js');

const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: ${got} ≈ ${want} (±${tol}) değil`);

describe('Monomerler', () => {
  it('her monomerde iki bağlanma noktası vardır', () => {
    for (const m of P.MONOMERS) {
      const stars = (m.smiles.match(/\*/g) || []).length;
      assert.equal(stars, 2, `${m.key}: ${stars} bağlanma noktası`);
    }
  });
  it('anahtarlar benzersizdir', () => {
    const keys = P.MONOMERS.map((m) => m.key);
    assert.equal(new Set(keys).size, keys.length);
  });
  it('birim kütleleri bilinen değerlere uyar', () => {
    const want = { etilen: 28.054, propilen: 42.081, stiren: 104.152, 'vinil-klorur': 62.499, 'metil-metakrilat': 100.117, tetrafloroetilen: 100.015, 'etilen-oksit': 44.053, 'laktik-asit': 72.063 };
    for (const [k, v] of Object.entries(want)) near(P.unitMass(k), v, 0.01, k);
  });
  it('bilinmeyen monomer hata verir', () => {
    assert.throws(() => P.monomer('yok-boyle'), /monomer/i);
  });
});

describe('Formül ve kütle', () => {
  it('SMILES formülü doğru okunur', () => {
    assert.equal(P.formulaText(P.formulaOf('CC')), 'C2H6');
    assert.equal(P.formulaText(P.formulaOf('c1ccccc1')), 'C6H6');
    assert.equal(P.formulaText(P.formulaOf('CC(=O)O')), 'C2H4O2');
    assert.equal(P.formulaText(P.formulaOf('CC(C)C')), 'C4H10');
    assert.equal(P.formulaText(P.formulaOf('CCO')), 'C2H6O');
  });
  it('bağlanma noktası formüle yazılmaz ama değerlik tüketir', () => {
    assert.equal(P.formulaText(P.formulaOf('*CC*')), 'C2H4');      // etilen birimi
    assert.equal(P.formulaText(P.formulaOf('*C*')), 'CH2');
  });
  it('yük ve açık hidrojen okunur', () => {
    assert.equal(P.formulaText(P.formulaOf('[NH4+]')), 'H4N');
    assert.equal(P.formulaText(P.formulaOf('[O-]')), 'O');
  });
  it('kütle atom kütlelerinden toplanır', () => {
    near(P.massOf('O'), 18.015, 0.01, 'su');
    near(P.massOf('c1ccccc1'), 78.114, 0.01, 'benzen');
  });
});

describe('Dizi', () => {
  it('tek monomerden homopolimer olur', () => {
    const s = P.sequence(['etilen'], { n: 10 });
    assert.equal(s.length, 10);
    assert.ok(s.every((x) => x === 'etilen'));
  });
  it('ardışık dizide monomerler sırayla gelir', () => {
    const s = P.sequence(['etilen', 'propilen'], { n: 6, mode: 'ardışık' });
    assert.deepEqual(s, ['etilen', 'propilen', 'etilen', 'propilen', 'etilen', 'propilen']);
  });
  it('blok dizi orana göre bölünür', () => {
    const s = P.sequence(['etilen', 'stiren'], { n: 10, mode: 'blok', ratio: 0.7 });
    assert.equal(s.filter((x) => x === 'etilen').length, 7);
    assert.deepEqual(s.slice(0, 7), Array(7).fill('etilen'));
  });
  it('rastgele dizi tohuma göre yinelenir', () => {
    const a = P.sequence(['etilen', 'stiren'], { n: 30, mode: 'rastgele', seed: 5 });
    const b = P.sequence(['etilen', 'stiren'], { n: 30, mode: 'rastgele', seed: 5 });
    const c = P.sequence(['etilen', 'stiren'], { n: 30, mode: 'rastgele', seed: 6 });
    assert.deepEqual(a, b);
    assert.notDeepEqual(a, c);
  });
  it('birim sayısı sınırlanır', () => {
    assert.throws(() => P.sequence(['etilen'], { n: P.MAX_UNITS + 1 }), /en çok/);
    assert.throws(() => P.sequence([], { n: 5 }), /monomer/i);
  });
});

describe('Zincir SMILES', () => {
  it('birim sayısı kadar tekrar eder', () => {
    const s = P.smiles(P.sequence(['etilen'], { n: 3 }));
    assert.equal((s.match(/C/g) || []).length, 3 * 2);         // 3 birim × 2 karbon (uçlar hidrojen)
    assert.ok(!s.includes('*'), 'bağlanma noktası kalmamalı');
  });
  it('izotaktik ve sindiyotaktik zincirler farklıdır', () => {
    const seq = P.sequence(['propilen'], { n: 6 });
    const iso = P.smiles(seq, { tacticity: 'izotaktik' });
    const syn = P.smiles(seq, { tacticity: 'sindiyotaktik' });
    assert.notEqual(iso, syn);
    assert.ok(iso.includes('@'), 'izotaktikte stereo işareti olmalı');
    assert.equal((syn.match(/@@/g) || []).length, 2, 'sindiyotaktikte iç birimlerin yarısı ters');
  });
  it('ataktik zincir tohuma göre yinelenir', () => {
    const seq = P.sequence(['propilen'], { n: 8 });
    assert.equal(P.smiles(seq, { tacticity: 'ataktik', seed: 3 }), P.smiles(seq, { tacticity: 'ataktik', seed: 3 }));
  });
  it('uçtaki birimlerde stereo merkezi yazılmaz (açık hidrojen eksik kalmasın)', () => {
    const c = P.chain(P.sequence(['propilen'], { n: 8 }), { tacticity: 'izotaktik' });
    assert.equal(c.formula, 'C24H50');                 // 8 × C3H6 + 2 H ucu
    assert.ok(/^CC\(C\)/.test(c.smiles), `ilk birim düz yazılmalı: ${c.smiles}`);
    assert.ok(/CC\(C\)$/.test(c.smiles), `son birim düz yazılmalı: ${c.smiles}`);
    assert.equal(P.chain(P.sequence(['propilen'], { n: 1 }), { tacticity: 'izotaktik' }).formula, 'C3H8');
  });

  it('stereo merkezi olmayan monomerde taktisite bir şey değiştirmez', () => {
    const seq = P.sequence(['etilen'], { n: 4 });
    assert.equal(P.smiles(seq, { tacticity: 'izotaktik' }), P.smiles(seq, { tacticity: 'ataktik' }));
  });
  it('halka numaraları birimler arasında çakışmaz', () => {
    const s = P.smiles(P.sequence(['stiren'], { n: 4 }));
    const ids = (s.match(/\d/g) || []).map(Number);
    const counts = ids.reduce((m, d) => ({ ...m, [d]: (m[d] || 0) + 1 }), {});
    for (const [d, n] of Object.entries(counts)) assert.equal(n % 2, 0, `halka ${d} tek sayıda geçiyor`);
  });
});

describe('Kütle ve dağılım', () => {
  it('zincir kütlesi birim kütlesi × birim sayısı + uçlar', () => {
    const seq = P.sequence(['etilen'], { n: 10 });
    near(P.mass(seq, { caps: ['H', 'H'] }), 10 * 28.054 + 2.016, 0.05, 'kütle');
  });
  it('kopolimer kütlesi iki birimin toplamıdır', () => {
    const seq = P.sequence(['etilen', 'stiren'], { n: 4, mode: 'ardışık' });
    near(P.mass(seq, { caps: ['H', 'H'] }), 2 * 28.054 + 2 * 104.152 + 2.016, 0.05, 'kütle');
  });
  it('Flory–Schulz dağılımında Đ = 1 + p', () => {
    for (const p of [0.9, 0.95, 0.98, 0.99]) {
      const d = P.distribution({ M0: 28.054, p, max: 400 });
      near(d.Mn, 28.054 / (1 - p), 0.01 * d.Mn, `Mn (p=${p})`);
      near(d.Mw, (28.054 * (1 + p)) / (1 - p), 0.02 * d.Mw, `Mw (p=${p})`);
      near(d.pdi, 1 + p, 0.02, `Đ (p=${p})`);
    }
  });
  it('Schulz–Zimm dağılımında Đ = 1 + 1/k', () => {
    for (const k of [1, 2, 4, 10]) {
      const d = P.distribution({ M0: 100, model: 'schulz', k, Nn: 50, max: 400 });
      near(d.pdi, 1 + 1 / k, 0.03, `Đ (k=${k})`);
    }
  });
  it('dağılımın ağırlık payları toplamı 1e yakındır', () => {
    const d = P.distribution({ M0: 28.054, p: 0.95, max: 400 });
    near(d.w.reduce((a, b) => a + b, 0), 1, 0.05, 'toplam');
    assert.equal(d.n.length, d.w.length);
  });
  it('geçersiz dönüşüm hata verir', () => {
    assert.throws(() => P.distribution({ M0: 28, p: 1.2 }), /dönüşüm|p/i);
    assert.throws(() => P.distribution({ M0: 0, p: 0.9 }), /kütle/i);
  });
});

describe('Özet', () => {
  it('info formül, kütle, atom sayısı ve SMILES verir', () => {
    const i = P.info(P.sequence(['etilen'], { n: 5 }), { caps: ['H', 'H'] });
    assert.equal(i.units, 5);
    assert.equal(i.formula, 'C10H22');
    near(i.mass, 142.286, 0.05, 'kütle');
    assert.ok(i.smiles.length > 5);
    assert.ok(i.atoms > 0);
  });
});
