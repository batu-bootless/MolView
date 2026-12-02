'use strict';
/*
 * Kenetlenme hazırlığı (js/dock-prep.js): ligand ve reseptör PDBQT üretimi.
 * Node'da gerçek RDKit.js + OpenChemLib ile; burulma ağacı yapısı ve atom türleri doğrulanır.
 * (Vina motoru tarayıcıda — SharedArrayBuffer — çalışır; bu dosya saf hazırlık işlevlerini kapsar.)
 */
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const { ROOT } = require('../helpers/data');
const Core = require('../../js/chem-core.js');
require('../../js/dock-prep.js');
const DockPrep = globalThis.M3D.DockPrep;

let RD;
let OCL;
const lig = (smiles, title = 'LIG') => DockPrep.ligandPDBQT(RD, Core.to3D(OCL, smiles, { title }).molblock, { name: 'LIG' });
// PDBQT atom satırlarının tür sütunu (77. sütundan sonra, padEnd(2) kırpılır)
const atomTypesOf = (pdbqt) => pdbqt.split('\n').filter((l) => l.startsWith('ATOM')).map((l) => l.slice(77).trim());

// AutoDock burulma ağacı doğrulaması: BRANCH/ENDBRANCH numaraları tutarlı mı, dalın bağlanma
// atomu (ikinci numara) dalın İLK yazılan atomu mu, yığın dengeli mi.
function validateBranchTree(pdbqt) {
  const lines = pdbqt.split('\n');
  const stack = [];
  let serial = 0;
  let expectFirst = null; // bir sonraki ATOM'un seri numarası bu olmalı
  for (const l of lines) {
    if (l.startsWith('ATOM')) {
      serial += 1;
      if (expectFirst !== null) {
        if (serial !== expectFirst) return { ok: false, why: `dalın ilk atomu ${serial}, BRANCH ${expectFirst} diyordu` };
        expectFirst = null;
      }
    } else if (l.startsWith('BRANCH')) {
      const m = l.match(/BRANCH\s+(\d+)\s+(\d+)/);
      stack.push([+m[1], +m[2]]);
      expectFirst = +m[2];
    } else if (l.startsWith('ENDBRANCH')) {
      const m = l.match(/ENDBRANCH\s+(\d+)\s+(\d+)/);
      const top = stack.pop();
      if (!top || top[0] !== +m[1] || top[1] !== +m[2]) return { ok: false, why: `ENDBRANCH ${m[1]} ${m[2]} ≠ BRANCH ${top}` };
    }
  }
  return { ok: stack.length === 0, why: stack.length ? 'BRANCH yığını dengesiz' : '' };
}

describe('Kenetlenme hazırlığı (PDBQT)', { timeout: 180000 }, () => {
  before(async () => {
    RD = await require('@rdkit/rdkit')();
    RD.disable_logging();
    OCL = await import(pathToFileURL(path.join(ROOT, 'node_modules/openchemlib/dist/openchemlib.js')).href);
    OCL.Resources.registerFromNodejs();
  });

  it('ligand PDBQT yapısı: ROOT/ENDROOT, dengeli BRANCH, TORSDOF son satır', () => {
    const { pdbqt } = lig('CC(C)Cc1ccc(cc1)C(C)C(=O)O', 'IBUPROFEN');
    const lines = pdbqt.split('\n').filter((l) => l.trim() !== '');
    assert.equal(lines[0], 'REMARK  MolView ligand');
    assert.ok(lines.includes('ROOT') && lines.includes('ENDROOT'), 'ROOT/ENDROOT olmalı');
    assert.ok(lines.indexOf('ROOT') < lines.indexOf('ENDROOT'));
    // TORSDOF tam olarak son satır
    assert.match(lines[lines.length - 1], /^TORSDOF \d+$/);
    // BRANCH ve ENDBRANCH sayıları eşit
    const br = lines.filter((l) => l.startsWith('BRANCH')).length;
    const ebr = lines.filter((l) => l.startsWith('ENDBRANCH')).length;
    assert.equal(br, ebr, 'BRANCH/ENDBRANCH dengeli');
    // ROOT atomdan önce hiçbir ATOM yazılmamalı (ROOT'tan önce yalnızca REMARK)
    const firstAtom = lines.findIndex((l) => l.startsWith('ATOM'));
    assert.ok(lines.indexOf('ROOT') < firstAtom, 'ilk ATOM ROOT içinde olmalı');
  });

  it('dönebilen bağ (TORSDOF) sayıları RDKit NumRotatableBonds ile uyumlu', () => {
    assert.equal(lig('CC(C)Cc1ccc(cc1)C(C)C(=O)O').torsions, 4, 'ibuprofen = 4');
    assert.equal(lig('CC(=O)Oc1ccccc1C(=O)O').torsions, 2, 'aspirin = 2');
    assert.equal(lig('CCCCCC').torsions, 3, 'heksan = 3');
    // TORSDOF satırındaki sayı torsions ile aynı
    const p = lig('CC(C)Cc1ccc(cc1)C(C)C(=O)O');
    assert.match(p.pdbqt, new RegExp(`TORSDOF ${p.torsions}\\n?$`));
  });

  it('burulma ağacı numaraları tutarlı (karmaşık, çok dallı ligandlar)', () => {
    // Basit ve çok dallı moleküllerde BRANCH/ENDBRANCH tutarlı ve dal bağlanma atomu ilk sırada olmalı
    for (const [smiles, name] of [
      ['CCCCCC', 'heksan'],
      ['CC(C)Cc1ccc(cc1)C(C)C(=O)O', 'ibuprofen'],
      // indinavir: 14 dönebilen bağ, iç içe dallar — eski hatanın ("Inconsistent branch numbers") ortaya çıktığı yapı
      ['CC(C)(C)NC(=O)C1CN(CCN1CC(CC(CC2=CC=CC=C2)C(=O)NC3C(CC4=CC=CC=C34)O)O)CC5=CN=CC=C5', 'indinavir'],
    ]) {
      const v = validateBranchTree(lig(smiles, name).pdbqt);
      assert.ok(v.ok, `${name}: ${v.why}`);
    }
  });

  it('apolar hidrojenler birleştirilir, polar H (HD) yazılır', () => {
    // etanol CCO: 2 C + 1 O + 1 polar H = 4 ATOM; 3 apolar H yazılmaz
    const types = atomTypesOf(lig('CCO').pdbqt);
    assert.equal(types.length, 4, 'etanol: 2C+O+OH = 4 atom');
    assert.equal(types.filter((t) => t === 'HD').length, 1, 'bir polar H (HD)');
    assert.equal(types.filter((t) => t === 'H').length, 0, 'apolar H yazılmaz');
  });

  it('atom türleri: aromatik C → A, karboksil O → OA', () => {
    const types = atomTypesOf(lig('c1ccccc1C(=O)O', 'BENZOIK').pdbqt); // benzoik asit
    assert.ok(types.filter((t) => t === 'A').length >= 6, 'en az 6 aromatik karbon (A)');
    assert.ok(types.includes('OA'), 'hidroksil/karbonil O akseptör (OA)');
  });

  it('reseptör PDBQT: su atılır, aromatik halka karbonu A, atomlar yazılır', () => {
    // PHE kalıntısı (aromatik halka) + bir su molekülü
    const pdb = [
      'ATOM      1  N   PHE A   1      0.000   0.000   0.000  1.00  0.00           N',
      'ATOM      2  CA  PHE A   1      1.500   0.000   0.000  1.00  0.00           C',
      'ATOM      3  CG  PHE A   1      2.000   1.400   0.000  1.00  0.00           C',
      'ATOM      4  CD1 PHE A   1      3.400   1.500   0.000  1.00  0.00           C',
      'ATOM      5  CD2 PHE A   1      1.200   2.500   0.000  1.00  0.00           C',
      'ATOM      6  CE1 PHE A   1      4.000   2.700   0.000  1.00  0.00           C',
      'ATOM      7  CE2 PHE A   1      1.800   3.700   0.000  1.00  0.00           C',
      'ATOM      8  CZ  PHE A   1      3.200   3.800   0.000  1.00  0.00           C',
      'ATOM      9  O   PHE A   1      2.100  -1.000   0.000  1.00  0.00           O',
      'HETATM   10  O   HOH A 100      9.000   9.000   9.000  1.00  0.00           O',
    ].join('\n');
    const { pdbqt, atomCount } = DockPrep.receptorPDBQT(pdb);
    const types = atomTypesOf(pdbqt);
    assert.equal(types.length, 9, 'su (HOH) atılır, 9 protein atomu kalır');
    assert.equal(atomCount, 9);
    assert.ok(!/HOH/.test(pdbqt), 'su kalıntısı yazılmaz');
    // halka karbonları (CG,CD1,CD2,CE1,CE2,CZ) aromatik A
    assert.equal(types.filter((t) => t === 'A').length, 6, 'PHE halkasının 6 karbonu A türünde');
    // karbonil O akseptör OA
    assert.ok(types.includes('OA'), 'omurga karbonil O akseptör (OA)');
  });
});
