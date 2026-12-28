'use strict';
/*
 * Yerleştirme sonuçları (js/dock-results.js): poz → mol dosyası eşlemesi, simetri düzeltmeli RMSD,
 * kümeleme, ligand verimi, tablo ve CSV. Skorun tahmin olduğu başlıklarda yazar.
 */
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const { ROOT } = require('../helpers/data');
const Core = require('../../js/chem-core.js');
const Lig = require('../../js/prep-ligand.js');
const DockPrep = require('../../js/dock-prep.js');
const Res = require('../../js/dock-results.js');

let RD;
let OCL;

/** Mol dosyasını katı dönüşümle taşır (poz taklidi). */
function moveMol(molblock, { deg = 30, t = [2, -1, 0.5] } = {}) {
  const mol = Lig.parse(molblock);
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  mol.atoms = mol.atoms.map((p) => ({ ...p, x: p.x * c - p.y * s + t[0], y: p.x * s + p.y * c + t[1], z: p.z + t[2] }));
  return Lig.write(mol);
}
/** Mol dosyasından PDBQT poz bloğu üretir (motorun çıktısı gibi; yalnız yazılan atomlar). */
function fakePose(molblock, atomMap, pdbqtTemplate) {
  const mol = Lig.parse(molblock);
  const lines = pdbqtTemplate.split('\n').filter((l) => l.startsWith('ATOM'));
  const bySerial = new Map();
  mol.atoms.forEach((a, i) => { if (atomMap[i]) bySerial.set(atomMap[i], a); });
  const out = lines.map((l) => {
    const serial = parseInt(l.slice(6, 11), 10);
    const a = bySerial.get(serial);
    const f = (v) => v.toFixed(3).padStart(8);
    return l.slice(0, 30) + f(a.x) + f(a.y) + f(a.z) + l.slice(54);
  });
  return `REMARK VINA RESULT:     -7.000      0.000      0.000\n${out.join('\n')}\n`;
}

describe('Yerleştirme sonuçları', { timeout: 180000 }, () => {
  before(async () => {
    RD = await require('@rdkit/rdkit')();
    RD.disable_logging();
    OCL = await import(pathToFileURL(path.join(ROOT, 'node_modules/openchemlib/dist/openchemlib.js')).href);
    OCL.Resources.registerFromNodejs();
  });

  it('poz atomları: seri, ad, tür ve koordinat sütunları', () => {
    const line = 'ATOM      7  O   LIG     1      12.345 -23.456   3.210  1.00  0.00    -0.260 OA';
    const [a] = Res.poseAtoms(line);
    assert.equal(a.serial, 7);
    assert.equal(a.name, 'O');
    assert.equal(a.type, 'OA');
    assert.deepEqual([a.x, a.y, a.z], [12.345, -23.456, 3.21]);
    assert.equal(Res.poseHeavy('ATOM      1  H   LIG     1       0.000   0.000   0.000  1.00  0.00     0.000 HD').length, 0, 'hidrojen ağır atom değil');
  });

  it('poz → mol dosyası: bağlar korunur, apolar hidrojenler yerine konur', () => {
    const mb = Core.to3D(OCL, 'CC(C)Cc1ccc(cc1)C(C)C(=O)O', { title: 'LIG' }).molblock; // 13 burulmasız ağır atomlu ilaç
    const lig = DockPrep.ligandPDBQT(RD, mb, { name: 'LIG' });
    const movedMb = moveMol(mb, { deg: 40, t: [3, -2, 1] });
    const pose = fakePose(movedMb, lig.atomMap, lig.pdbqt);
    const back = Res.poseToMolblock(mb, pose, lig.atomMap);
    const got = Lig.parse(back.molblock);
    const want = Lig.parse(movedMb);
    assert.equal(back.missing, 0, 'eşlenmeyen atom yok');
    assert.equal(got.atoms.length, want.atoms.length, 'atom sayısı korunur');
    assert.equal(got.bonds.length, want.bonds.length, 'bağ sayısı korunur');
    assert.deepEqual(got.bonds.map((b) => [b.a, b.b, b.order]), want.bonds.map((b) => [b.a, b.b, b.order]), 'bağ listesi aynı');
    const d = Math.sqrt(got.atoms.reduce((s, a, i) => s + (a.x - want.atoms[i].x) ** 2 + (a.y - want.atoms[i].y) ** 2 + (a.z - want.atoms[i].z) ** 2, 0) / got.atoms.length);
    assert.ok(d < 0.05, `apolar hidrojenler dahil sapma ${d.toFixed(3)} Å`);
    // C–H uzunlukları bozulmadı
    for (const b of got.bonds) {
      const [p, q] = [got.atoms[b.a], got.atoms[b.b]];
      if (p.el !== 'H' && q.el !== 'H') continue;
      const len = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
      assert.ok(len > 0.9 && len < 1.2, `C–H uzunluğu ${len.toFixed(2)} Å`);
    }
  });

  it('simetri düzeltmeli RMSD: benzen halkasının dönmesi 0', () => {
    const els = [...'CCCCCC'.split(''), ...'HHHHHH'.split('')];
    const bonds = [];
    for (let i = 0; i < 6; i++) { bonds.push({ a: i, b: (i + 1) % 6, order: i % 2 ? 1 : 2 }); bonds.push({ a: i, b: 6 + i, order: 1 }); }
    const ring = (off) => Array.from({ length: 12 }, (_, k) => {
      const i = k % 6;
      const r = k < 6 ? 1.39 : 2.47;
      const a = (2 * Math.PI * ((i + off) % 6)) / 6;
      return { x: r * Math.cos(a), y: r * Math.sin(a), z: 0 };
    });
    const A = ring(0);
    const B = ring(1);
    assert.ok(Res.rmsdInOrder(A, B) > 1.9, 'sıra ile RMSD büyük (yanıltıcı)');
    assert.ok(Res.rmsd(A, B, { elements: els, bonds }) < 1e-6, 'çizge özeşlemesiyle 0');
    assert.equal(Res.automorphisms(els, bonds).length, 12, 'benzen: 12 özeşleme');
    assert.ok(Res.rmsd(A, A, { elements: els, bonds }) < 1e-9);
  });

  it('en iyi eşleme: aynı elementten atomlar en uygun şekilde eşlenir', () => {
    const A = [{ x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }];
    const B = [{ x: 2, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }];
    assert.equal(Res.rmsdInOrder(A, B), 2);
    assert.equal(Res.rmsdBest(A, B, ['O', 'O']), 0, 'iki oksijen yer değiştirince 0');
    assert.equal(Res.rmsdBest(A, B, ['O', 'N']), 2, 'farklı element eşlenmez');
    assert.deepEqual(Res.hungarian([[4, 1], [2, 3]]), [1, 0], 'en küçük toplamlı atama');
  });

  it('kümeleme: yakın pozlar aynı kümede, temsilci en iyi skorlu', () => {
    const at = (dx) => [{ x: dx, y: 0, z: 0 }, { x: dx + 1.5, y: 0, z: 0 }];
    const poses = [
      { index: 1, energy: -9.1, atoms: at(0) },
      { index: 2, energy: -8.9, atoms: at(0.4) },
      { index: 3, energy: -7.2, atoms: at(6) },
      { index: 4, energy: -7.0, atoms: at(6.3) },
    ];
    const c = Res.cluster(poses, { cut: 2, match: 'order' });
    assert.equal(c.clusters.length, 2, 'iki küme');
    assert.equal(c.labelOf(0), 'A');
    assert.equal(c.labelOf(1), 'A');
    assert.equal(c.labelOf(2), 'B');
    assert.equal(c.labelOf(3), 'B');
    assert.equal(c.clusters[0].best, 0, 'A kümesinin temsilcisi en iyi skor');
    assert.equal(c.clusters[0].size, 2);
  });

  it('tablo: ligand verimi, küme, kutu kenarı uyarısı, terimler', () => {
    const poses = [
      { index: 1, energy: -9.0, rmsdLb: 0, rmsdUb: 0, inter: -9.8, intra: -0.5, interIntra: -10.3, confIndependent: -9.0, unbound: -0.5, atoms: [{ x: 0, y: 0, z: 0 }] },
      { index: 2, energy: -8.0, rmsdLb: 1.2, rmsdUb: 2.4, inter: -8.9, intra: -0.4, atoms: [{ x: 9.7, y: 0, z: 0 }] },
    ];
    const rows = Res.summarize(poses, { heavy: 30, box: { cx: 0, cy: 0, cz: 0, sx: 20, sy: 20, sz: 20 }, match: 'order' });
    assert.equal(rows[0].efficiency, -0.3, 'skor / ağır atom');
    assert.equal(rows[0].cluster, 'A');
    assert.equal(rows[1].cluster, 'B');
    assert.equal(rows[0].edge, 10, 'merkezdeki poz kenardan 10 Å');
    assert.ok(rows[1].warnings.some((w) => /kenar/.test(w)), 'kenara yakın poz uyarılır');
    assert.equal(rows[0].torsional, 1.3, 'burulma cezası = konformdan bağımsız − (ara+iç)');
  });

  it('CSV: başlıkta skorun tahmin olduğu yazar, alanlar kaçırılır', () => {
    const csv = Res.toCsv([{ pose: 1, score: -9.1, cluster: 'A', warnings: ['a, b'] }]);
    const [head, row] = csv.trim().split('\n');
    assert.match(head, /Skor \(kcal\/mol, tahmin\)/);
    for (const [, title] of Res.CSV_COLS) assert.ok(head.includes(title), `başlıkta "${title}" var`);
    assert.match(head, /"Skor \(kcal\/mol, tahmin\)"/, 'virgüllü başlık tırnaklanır');
    assert.ok(row.startsWith('1,-9.1,'), 'satır poz ve skorla başlar');
    assert.ok(csv.endsWith('\n'));
  });
});

describe('Burulma cezası', () => {
  it('CONF_INDEPENDENT yokken skordan çıkarılır', () => {
    // Motorun bu derlemesi CONF_INDEPENDENT yazmıyor: skor − (ara + iç)
    assert.equal(Res.torsionalTerm({ energy: -2.521, interIntra: -2.595, confIndependent: null }), 0.074);
    // Yazdığında onu kullanır
    assert.equal(Res.torsionalTerm({ energy: -9.1, interIntra: -10.4, confIndependent: -9.3 }), 1.1);
    assert.equal(Res.torsionalTerm({ energy: -9.1, interIntra: null }), null);
    const rows = Res.summarize([{
      index: 1, energy: -2.521, interIntra: -2.595, inter: -2.595, intra: 0,
      pdbqt: 'ATOM      1  C   LIG A   1       0.000   0.000   0.000  0.00  0.00     0.000 C \n',
    }], { heavy: 3, match: 'order' });
    assert.equal(rows[0].torsional, 0.074);
  });
});
