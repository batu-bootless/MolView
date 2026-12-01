'use strict';
/* Protein analizi (js/protein.js): çevrimdışı paketteki gerçek PDB yapılarıyla. */
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const P = require('../../js/protein.js');
const { packRecord } = require('../helpers/data');
const { parsePDB } = require('../helpers/pdb');

describe('Protein analizi', () => {
  let hb; // hemoglobin (4HHB)
  let crn; // krambin (1CRN)
  before(() => {
    hb = parsePDB(packRecord('pdb:4HHB').data);
    crn = parsePDB(packRecord('pdb:1CRN').data);
  });

  it('hemoglobin: 4 zincir, 574 kalıntı; α zinciri VLSPADKTNV… ile başlar', () => {
    const chains = P.chains(P.residues(hb));
    assert.deepEqual(chains.map((c) => c.chain), ['A', 'B', 'C', 'D']);
    assert.deepEqual(chains.map((c) => c.residues.length), [141, 146, 141, 146]);
    assert.ok(chains[0].sequence.startsWith('VLSPADKTNVKAAWGKVGAH'));
    assert.ok(chains[1].sequence.startsWith('VHLTPEEKSAVTALWGKVNV'));
  });

  it('krambin dizisi (46 kalıntı)', () => {
    assert.equal(P.chains(P.residues(crn))[0].sequence, 'TTCCPSIVARSNFNVCRLPGTPEAICATYTGCIIIPGATCPGDYAN');
  });

  it('dihedral açısı: bilinen işaret kuralı (IUPAC)', () => {
    const p = (x, y, z) => ({ x, y, z });
    assert.equal(Math.round(P.dihedral(p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(0, 1, 1))), -90);
    assert.equal(Math.round(P.dihedral(p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0))), 0);
  });

  it('Ramachandran: zincir uçları hariç her kalıntı, çoğu tercih edilen bölgede', () => {
    const pts = P.phiPsi(P.residues(hb));
    assert.equal(pts.length, 574 - 8); // her zincirin iki ucu tanımsız
    const s = P.ramachandranSummary(pts);
    assert.ok(s.favored / s.scored > 0.85, JSON.stringify(s));
    assert.ok(s.outliers <= 5, JSON.stringify(s));
    // α-sarmal kalıntılar αR bölgesinde (krambinde 7–19 sarmal)
    const helix = P.phiPsi(P.residues(crn)).filter((x) => x.res.resi >= 8 && x.res.resi <= 16);
    assert.ok(helix.every((x) => x.phi < -40 && x.phi > -100 && x.psi < 0 && x.psi > -70), helix.map((x) => `${x.phi.toFixed(0)},${x.psi.toFixed(0)}`).join(' '));
  });

  it('bölge sınıflandırması', () => {
    assert.equal(P.region(-63, -43, 'ALA'), 'favored'); // α sarmal
    assert.equal(P.region(-120, 130, 'VAL'), 'favored'); // β tabaka
    assert.equal(P.region(60, 45, 'ASN'), 'favored'); // sol sarmal
    assert.equal(P.region(100, -60, 'ALA'), 'outlier');
    assert.equal(P.region(100, -60, 'GLY'), 'glycine');
  });

  it('hidrojen bağları ve tuz köprüleri', () => {
    const all = P.hbonds(hb);
    assert.ok(all.length > 800, `H-bağı: ${all.length}`);
    assert.ok(all.every((x) => x.d >= 2.5 && x.d <= 3.5));
    const lig = P.hbonds(hb, { scope: 'ligand' });
    assert.ok(lig.length > 0 && lig.every((x) => x.ligand));
    const sb = P.saltBridges(hb);
    assert.ok(sb.length > 10, `tuz köprüsü: ${sb.length}`);
    assert.ok(sb.every((x) => ['ASP', 'GLU'].includes(P.resn(x.a)) && ['LYS', 'ARG', 'HIS'].includes(P.resn(x.b)) && x.d <= 4));
  });

  it('HEM cebi: proksimal His87 demire koordine (≈2,1 Å), distal His58 cepte', () => {
    const ligs = P.ligandInstances(hb);
    const hem = ligs.find((l) => l.resn === 'HEM' && l.chain === 'A');
    assert.ok(hem);
    const rows = P.pocket(hb, hem);
    const his87 = rows.find((r) => r.resn === 'HIS' && r.resi === 87 && r.chain === 'A');
    assert.ok(his87 && his87.d < 2.4, 'His87');
    assert.ok(his87.types.includes('Metal koordinasyonu'));
    assert.ok(rows.some((r) => r.resn === 'HIS' && r.resi === 58));
    assert.ok(rows.length > 10 && rows.length < 40);
    const csv = P.toCSV(rows);
    assert.match(csv, /^﻿"Zincir";"Kalıntı"/);
    assert.equal(csv.trim().split('\r\n').length, rows.length + 1);
  });
});
