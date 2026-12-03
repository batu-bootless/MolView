'use strict';
/* Kütle spektrumu (izotop deseni, addükt, ppm) ve laboratuvar hesaplayıcıları. */
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { ROOT } = require('../helpers/data');

describe('Analitik ve hesaplayıcılar', () => {
  let A;
  let Calc;
  before(() => {
    globalThis.window = globalThis;
    require(path.join(ROOT, 'js/analytics.js'));
    require(path.join(ROOT, 'js/calc.js'));
    A = globalThis.M3D.Analytics;
    Calc = globalThis.M3D.Calc;
  });

  it('monoizotopik kütle doğru', () => {
    assert.ok(Math.abs(A.monoisotopic(A.parseFormula('C8H10N4O2')) - 194.0804) < 0.001, 'kafein');
    assert.ok(Math.abs(A.monoisotopic(A.parseFormula('C9H8O4')) - 180.0423) < 0.001, 'aspirin');
  });

  it('izotop deseni: klor ve brom imzaları', () => {
    // Klorobenzen C6H5Cl: M+2 ≈ %32
    const cl = A.isotopePattern('C6H5Cl');
    const m2 = cl.find((d) => Math.abs(d.mz - 114.01) < 0.1);
    assert.ok(m2 && m2.rel > 28 && m2.rel < 36, `Cl M+2 ${m2 && m2.rel}`);
    // Bromobenzen C6H5Br: M+2 ≈ %97
    const br = A.isotopePattern('C6H5Br');
    const b2 = br.find((d) => Math.abs(d.mz - 157.96) < 0.1);
    assert.ok(b2 && b2.rel > 90, `Br M+2 ${b2 && b2.rel}`);
  });

  it('iyon deseni: seçilen iyonun m/z zarfı ve çok yüklü aralık', () => {
    // [M+H]⁺ monoizotopik m/z (elektron düzeltmeli)
    const mh = A.ionPattern('C8H10N4O2', 'M+H');
    assert.ok(Math.abs(mh[0].mz - 195.0877) < 0.002, `[M+H]+ ${mh[0].mz}`);
    // [M+2H]²⁺: ardışık izotop aralığı 1/z ≈ 0.5
    const m2 = A.ionPattern('C8H10N4O2', 'M+2H');
    assert.ok(m2.length >= 2 && Math.abs(m2[1].mz - m2[0].mz - 0.5) < 0.05, `2+ aralık ${m2[1] && (m2[1].mz - m2[0].mz)}`);
    // Klor M+2 imzası iyon deseninde de korunur
    const cl = A.ionPattern('C6H5Cl', 'M');
    const cm2 = cl.find((d) => Math.abs(d.mz - 113.99) < 0.2);
    assert.ok(cm2 && cm2.rel > 28 && cm2.rel < 36, `Cl M+2 ${cm2 && cm2.rel}`);
    // availableIons: H içermeyen formülde [M–H]⁻ elenir, içeren formülde kalır
    assert.ok(!A.availableIons('CCl4').some((i) => i.key === 'M-H'), '[M–H]⁻ H’siz formülde elenmeli');
    assert.ok(A.availableIons('C6H6').some((i) => i.key === 'M-H'), '[M–H]⁻ H’li formülde olmalı');
  });

  it('addükt m/z ve ppm', () => {
    const add = A.adducts(194.0804);
    const mh = add.find((a) => a.name.includes('M+H]⁺'));
    assert.ok(Math.abs(mh.mz - 195.0877) < 0.001, `[M+H]+ ${mh.mz}`);
    const na = add.find((a) => a.name.includes('Na'));
    assert.ok(Math.abs(na.mz - 217.0696) < 0.002, `[M+Na]+ ${na.mz}`);
    assert.ok(Math.abs(A.ppm(195.0885, 195.0877) - 4.1) < 0.5, 'ppm');
  });

  it('hesaplayıcılar', () => {
    assert.ok(Math.abs(Calc.molarity({ mass: 5.844, mw: 58.44, volume: 1 }).molarity - 0.1) < 1e-9);
    assert.equal(Calc.dilution({ c1: 1, v1: 10, c2: 0.1 }).v2, 100);
    assert.ok(Math.abs(Calc.buffer({ pKa: 4.76, acid: 0.1, base: 0.2 }).pH - 5.061) < 0.01);
    const y = Calc.yield_({ molA: 1, molB: 2, mwProduct: 100, actualMass: 80 });
    assert.equal(y.limiting, 'A');
    assert.equal(y.theoMass, 100);
    assert.equal(y.yieldPct, 80);
    assert.equal(Calc.purity({ mass: 10, purityPct: 95 }).effective, 9.5);
    assert.ok(Math.abs(Calc.ppmToMolarity({ ppm: 10, mw: 180 }).molarity - 5.5556e-5) < 1e-8);
  });
});
