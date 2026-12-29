'use strict';
/*
 * Ligand hazırlama (js/prep-ligand.js): pH'a göre mikro-tür, mol dosyası düzenlemesi ve özet.
 * Yerleştirme motorunun öntanımlı skorlaması yük kullanmaz; protonasyonun etkisi atom türlerindedir
 * (COO⁻ yalnız alıcı; NH₃⁺ üç verici → HD). Bu yüzden PDBQT türleri de burada sınanır.
 */
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const { ROOT } = require('../helpers/data');
const Core = require('../../js/chem-core.js');
const Lig = require('../../js/prep-ligand.js');
require('../../js/dock-prep.js');
const DockPrep = globalThis.M3D.DockPrep;

let RD;
let OCL;
const to3D = (smiles) => Core.to3D(OCL, smiles, { title: 'LIG' }).molblock;
const types = (molblock) => DockPrep.ligandPDBQT(RD, molblock, { name: 'LIG' }).pdbqt
  .split('\n').filter((l) => l.startsWith('ATOM')).map((l) => l.slice(77).trim());

describe('Ligand hazırlama', { timeout: 180000 }, () => {
  before(async () => {
    RD = await require('@rdkit/rdkit')();
    RD.disable_logging();
    OCL = await import(pathToFileURL(path.join(ROOT, 'node_modules/openchemlib/dist/openchemlib.js')).href);
    OCL.Resources.registerFromNodejs();
  });

  it('mol dosyası okuma/yazma: yükler korunur', () => {
    const mb = to3D('CC(=O)O');
    const mol = Lig.parse(mb);
    assert.ok(mol.atoms.length >= 8);
    mol.atoms[2].charge = -1;
    const back = Lig.parse(Lig.write(mol));
    assert.equal(back.atoms[2].charge, -1, 'M  CHG bloğu yazılır ve okunur');
    assert.equal(back.atoms.length, mol.atoms.length);
    assert.equal(back.bonds.length, mol.bonds.length);
    assert.deepEqual(back.atoms.map((a) => a.el), mol.atoms.map((a) => a.el));
  });

  it('mikro-tür: karboksil pH 7,4te iyonlaşır, pH 2de iyonlaşmaz', () => {
    const mb = to3D('CC(=O)O');
    const hi = Lig.microstate(mb, 7.4);
    const lo = Lig.microstate(mb, 2.0);
    assert.ok(hi.sites.some((s) => s.kind === 'asit' && s.ionized), 'pH 7,4: asit merkezi iyonlaşmış');
    assert.equal(hi.charge, -1, 'net yük −1');
    assert.ok(!lo.sites.some((s) => s.ionized), 'pH 2: iyonlaşma yok');
    assert.equal(lo.charge, 0);
  });

  it('mikro-tür: amin pH 7,4te protonlanır, pH 12de nötr', () => {
    const mb = to3D('CCN');
    assert.equal(Lig.microstate(mb, 7.4).charge, 1, 'pH 7,4: amonyum +1');
    assert.equal(Lig.microstate(mb, 12.0).charge, 0, 'pH 12: nötr amin');
  });

  it('protonlama: karboksilatta hidrojen kalkar, O⁻ yük alır, PDBQT HD içermez', () => {
    const mb = to3D('CC(=O)O');
    const acid = Lig.protonate(mb, { pH: 2.0 });
    const salt = Lig.protonate(mb, { pH: 7.4 });
    assert.equal(Lig.parse(salt.molblock).atoms.length, Lig.parse(acid.molblock).atoms.length - 1, 'bir hidrojen eksilir');
    assert.equal(salt.charge, -1);
    assert.ok(Lig.parse(salt.molblock).atoms.some((a) => a.el === 'O' && a.charge === -1), 'karboksilat oksijeni −1');
    assert.ok(types(acid.molblock).includes('HD'), 'asit biçiminde polar hidrojen (HD) var');
    assert.ok(!types(salt.molblock).includes('HD'), 'karboksilatta HD yok (yalnız alıcı)');
    assert.ok(types(salt.molblock).filter((t) => t === 'OA').length >= 2, 'iki oksijen de alıcı (OA)');
  });

  it('protonlama: amonyumda hidrojen eklenir, üç HD olur', () => {
    const mb = to3D('CCN');
    const base = Lig.protonate(mb, { pH: 12.0 });
    const prot = Lig.protonate(mb, { pH: 7.4 });
    const pa = Lig.parse(prot.molblock);
    const ba = Lig.parse(base.molblock);
    assert.equal(pa.atoms.length, ba.atoms.length + 1, 'bir hidrojen eklenir');
    assert.equal(prot.charge, 1);
    const N = pa.atoms.findIndex((a) => a.el === 'N');
    assert.equal(pa.atoms[N].charge, 1, 'azot +1');
    // eklenen hidrojenin uzaklığı ve N'nin bağ sayısı
    const bonded = pa.bonds.filter((b) => b.a === N || b.b === N);
    assert.equal(bonded.length, 4, 'azotun dört bağı');
    for (const b of bonded) {
      const other = pa.atoms[b.a === N ? b.b : b.a];
      if (other.el !== 'H') continue;
      const d = Math.hypot(other.x - pa.atoms[N].x, other.y - pa.atoms[N].y, other.z - pa.atoms[N].z);
      assert.ok(d > 0.95 && d < 1.15, `N–H uzunluğu ${d.toFixed(2)} Å`);
    }
    assert.equal(types(prot.molblock).filter((t) => t === 'HD').length, 3, 'amonyumda üç polar hidrojen');
    assert.equal(types(base.molblock).filter((t) => t === 'HD').length, 2, 'nötr aminde iki polar hidrojen');
  });

  it('protonlama: aminoasit pH 7,4te iki ucu da iyonlaşır (net yük 0)', () => {
    const mb = to3D('NCC(=O)O'); // glisin
    const r = Lig.protonate(mb, { pH: 7.4 });
    assert.equal(r.charge, 0, 'zwitteriyon: net yük 0');
    const atoms = Lig.parse(r.molblock).atoms;
    assert.ok(atoms.some((a) => a.el === 'N' && a.charge === 1), 'amonyum ucu');
    assert.ok(atoms.some((a) => a.el === 'O' && a.charge === -1), 'karboksilat ucu');
    assert.equal(r.changes.filter((c) => c.kind).length, 2, 'iki merkez değişti');
  });

  it('özet: ağır atom, verici/alıcı, kütle', () => {
    const s = Lig.summary(to3D('CC(=O)Oc1ccccc1C(=O)O')); // asetilsalisilik asit
    assert.equal(s.heavy, 13, '13 ağır atom');
    assert.equal(s.hbd, 1, 'bir hidrojen bağı vericisi (karboksil OH)');
    assert.ok(s.hba >= 4, 'dört oksijen alıcı');
    assert.ok(Math.abs(s.mass - 180.16) < 0.2, `kütle ${s.mass}`);
    assert.equal(s.charge, 0);
  });

  it('protonlanmış yapı geçerli kalır: burulma ağacı ve atom sayısı tutarlı', () => {
    const mb = to3D('NCCCC(=O)O');
    const r = Lig.protonate(mb, { pH: 7.4 });
    const lig = DockPrep.ligandPDBQT(RD, r.molblock, { name: 'LIG' });
    assert.ok(lig.torsions >= 3, `dönebilen bağ sayısı (${lig.torsions})`);
    const lines = lig.pdbqt.split('\n').filter((l) => l.startsWith('ATOM'));
    const heavy = Lig.parse(r.molblock).atoms.filter((a) => a.el !== 'H').length;
    const polarH = 3 + 0; // NH3+
    assert.equal(lines.length, heavy + polarH, 'PDBQT: ağır atomlar + polar hidrojenler');
  });
});

describe('pH sınırındaki merkez', { timeout: 180000 }, () => {
  let make;
  before(async () => {
    const O = await import(pathToFileURL(path.join(ROOT, 'node_modules/openchemlib/dist/openchemlib.js')).href);
    O.Resources.registerFromNodejs();
    make = (smiles) => Core.to3D(O, smiles, { title: 'LIG' }).molblock;
  });
  it('yarı yarıya merkez nötr bırakılır ve sınırda diye işaretlenir', () => {
    const PK = require('../../js/pka.js');
    const asil = PK.fraction;
    PK.fraction = (st, pH) => (st.group === 'piridin' ? 0.51 : asil(st, pH));
    try {
      const ms = Lig.microstate(make('c1ccncc1'), 7.4);
      const n = ms.sites.filter((x) => x.group === 'piridin');
      assert.ok(n.length, 'piridin azotu merkez olmalı');
      assert.equal(n[0].ionized, false, 'yarı yarıya merkez protonlanmaz');
      assert.equal(n[0].borderline, true, 'sınırda diye işaretlenir');
      assert.equal(ms.charge, 0);
    } finally { PK.fraction = asil; }
  });
  it('açık çoğunluk varsa protonlanır, sınırda sayılmaz', () => {
    const ms = Lig.microstate(make('CCN'), 7.4);
    const b = ms.sites.find((x) => x.kind === 'baz');
    assert.ok(b && b.ionized, 'amin pH 7,4\'te protonludur');
    assert.equal(b.borderline, false);
    assert.equal(ms.charge, 1);
  });
  it('üre ve sülfonamit azotu protonlanmaz', () => {
    assert.equal(Lig.microstate(make('CNC(=O)NC'), 7.4).charge, 0, 'üre nötr kalır');
    const su = Lig.microstate(make('CS(N)(=O)=O'), 7.4);
    assert.ok(su.sites.every((x) => x.kind !== 'baz'), 'sülfonamit azotu baz değildir');
  });
});
