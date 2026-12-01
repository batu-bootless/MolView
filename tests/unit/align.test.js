'use strict';
/* Yapı çakıştırma (js/align.js) ve küçük molekül MCS eşlemesi (js/chem-core.js). */
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
require('../../js/protein.js');
const A = require('../../js/align.js');
const Core = require('../../js/chem-core.js');
const { packRecord } = require('../helpers/data');
const { parsePDB } = require('../helpers/pdb');

function molAtoms(mb) {
  const l = mb.split('\n');
  const ci = l.findIndex((x) => /V2000/.test(x));
  const n = parseInt(l[ci].slice(0, 3), 10);
  return [...Array(n)].map((_, i) => {
    const s = l[ci + 1 + i];
    return { x: +s.slice(0, 10), y: +s.slice(10, 20), z: +s.slice(20, 30) };
  });
}

describe('Yapı çakıştırma', { timeout: 120000 }, () => {
  let RD;
  before(async () => {
    RD = await require('@rdkit/rdkit')();
    RD.disable_logging();
  });

  it('bilinen dönme + öteleme geri bulunur (RMSD ≈ 0)', () => {
    const pts = [...Array(25)].map((_, i) => ({ x: Math.sin(i) * 7, y: Math.cos(i * 1.7) * 5, z: (i % 7) - 3 }));
    const th = 1.1;
    const R = [[Math.cos(th), -Math.sin(th), 0], [Math.sin(th), Math.cos(th), 0], [0, 0, 1]];
    const moved = pts.map((p) => A.applyPoint({ R, t: [3, -2, 5] }, p));
    const fit = A.superpose(pts, moved);
    assert.ok(fit.rmsd < 1e-9, String(fit.rmsd));
    // Dönme matrisi ortogonal ve determinantı +1 (yansıma yok)
    const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    assert.ok(Math.abs(det(fit.R) - 1) < 1e-9);
  });

  it('dönüşüm bileşimi: önce T1 sonra T2', () => {
    const T1 = { R: [[0, -1, 0], [1, 0, 0], [0, 0, 1]], t: [1, 2, 3] };
    const T2 = { R: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], t: [-1, 0, 4] };
    const p = { x: 0.3, y: -1.2, z: 2 };
    const a = A.applyPoint(T2, A.applyPoint(T1, p));
    const b = A.applyPoint(A.compose(T2, T1), p);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-12);
  });

  it('dizi hizalama: özdeş diziler birebir, eksik uçlar cezasız', () => {
    const s = 'VLSEGEWQLVLHVWAKVEADVAGHGQDILIRLFKSHPETLEKF';
    const r = A.alignSequences(s, s.slice(5, 35));
    assert.equal(r.pairs.length, 30);
    assert.deepEqual(r.pairs[0], [5, 0]);
    assert.equal(r.identity, 1);
  });

  it('miyoglobin 1MBN ↔ 1A6M: 151 Cα, RMSD < 1 Å', () => {
    const a = parsePDB(packRecord('pdb:1MBN').data);
    const b = parsePDB(packRecord('pdb:1A6M').data);
    const { pairs, chainPairs } = A.proteinPairs(a, b);
    assert.equal(chainPairs.length, 1);
    const fit = A.refine(pairs.map((p) => p[1]), pairs.map((p) => p[0]));
    assert.ok(fit.n >= 150, `eşleşen Cα: ${fit.n}`);
    assert.ok(fit.rmsd < 1.0, `RMSD ${fit.rmsd}`);
  });

  it('miyoglobin ↔ hemoglobin: homolog zincir bulunur, çekirdek RMSD < 2 Å', () => {
    const a = parsePDB(packRecord('pdb:4HHB').data);
    const b = parsePDB(packRecord('pdb:1MBN').data);
    const { pairs, chainPairs } = A.proteinPairs(a, b);
    assert.equal(chainPairs.length, 1);
    assert.ok(chainPairs[0].identity > 0.2 && chainPairs[0].identity < 0.4);
    const fit = A.refine(pairs.map((p) => p[1]), pairs.map((p) => p[0]));
    assert.ok(fit.rmsd < 2.0 && fit.n > 80, JSON.stringify({ rmsd: fit.rmsd, n: fit.n }));
  });

  it('ilgisiz proteinler çakıştırılmaz (anlaşılır hata)', () => {
    const a = parsePDB(packRecord('pdb:1CRN').data);
    const b = parsePDB(packRecord('pdb:1UBQ').data);
    assert.throws(() => A.proteinPairs(a, b), /benzemiyor/);
  });

  it('küçük moleküller: aspirin ↔ salisilik asit ortak alt yapıdan çakışır', () => {
    const a = packRecord('aspirin').data;
    const b = packRecord('salicylic acid').data;
    const m = Core.mcsMap(RD, a, b);
    assert.equal(m.atoms, 10);
    const PA = molAtoms(a);
    const PB = molAtoms(b);
    let best = Infinity;
    for (const bl of m.b) best = Math.min(best, A.superpose(bl.map((i) => PB[i]), m.a.map((i) => PA[i])).rmsd);
    assert.ok(best < 1.0, String(best));
  });

  it('simetrik eşleşmeler denenir: molekül kendisiyle RMSD 0', () => {
    const a = packRecord('ibuprofen').data;
    const m = Core.mcsMap(RD, a, a);
    assert.ok(m.b.length > 1, 'simetri adayları');
    const P = molAtoms(a);
    let best = Infinity;
    for (const bl of m.b) best = Math.min(best, A.superpose(bl.map((i) => P[i]), m.a.map((i) => P[i])).rmsd);
    assert.ok(best < 1e-6);
  });
});
