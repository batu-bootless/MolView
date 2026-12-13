'use strict';
/*
 * Kimya motoru çekirdeği (js/chem-core.js): uygulamadaki iş parçacığıyla aynı kod,
 * burada Node'da gerçek RDKit.js ve OpenChemLib ile çalıştırılır.
 */
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { ROOT } = require('../helpers/data');
const Core = require('../../js/chem-core.js');
const Sources = require('../../js/sources.js');

let RD;
let OCL;
let index;
let labels;

function parseMolblock(mb) {
  const lines = mb.split('\n');
  const ci = lines.findIndex((l) => /V2000/.test(l));
  const n = parseInt(lines[ci].slice(0, 3), 10);
  const atoms = [];
  for (let i = 1; i <= n; i++) {
    const l = lines[ci + i];
    atoms.push({ x: +l.slice(0, 10), y: +l.slice(10, 20), z: +l.slice(20, 30), el: l.slice(31, 34).trim() });
  }
  return atoms;
}

describe('Kimya motoru çekirdeği', { timeout: 180000 }, () => {
  before(async () => {
    RD = await require('@rdkit/rdkit')();
    RD.disable_logging();
    OCL = await import(pathToFileURL(path.join(ROOT, 'node_modules/openchemlib/dist/openchemlib.js')).href);
    OCL.Resources.registerFromNodejs();
    require('../helpers/data').loadLibrary();
    labels = new Map();
    for (const c of globalThis.M3D.LIBRARY) for (const g of c.groups) for (const [tr, q] of g.items) if (!labels.has(q)) labels.set(q, tr);
    const { items } = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/pack/smiles.json'), 'utf8'));
    index = Core.buildIndex(RD, items);
  });

  it('özelliğe göre arama: tablo kurulur, aralık + alt yapı süzülür, kütleye göre sıralanır', () => {
    const items = [['ethanol', 'CCO'], ['acetic acid', 'CC(=O)O'], ['benzoic acid', 'OC(=O)c1ccccc1'], ['ibuprofen', 'CC(C)Cc1ccc(cc1)C(C)C(=O)O'], ['bad', 'not-a-smiles'], ['benzene', 'c1ccccc1']];
    const t = Core.buildPropTable(RD, items);
    assert.equal(t.size, 5);
    assert.deepEqual(t.keys, ['ethanol', 'acetic acid', 'benzoic acid', 'ibuprofen', 'benzene']);
    const a = Core.propFilter(t, { mwMin: 50, mwMax: 150 });
    assert.deepEqual(a.hits.map((h) => h.key), ['acetic acid', 'benzene', 'benzoic acid']);
    assert.ok(Math.abs(a.hits[0].mw - 60.05) < 0.01);
    // boş ölçüt yok sayılır; alt yapı kesişimi allow ile
    const acids = new Set(Core.substructure(RD, Core.buildIndex(RD, items), 'C(=O)[OH]', { max: 99 }).hits.map((h) => h.key));
    const b = Core.propFilter(t, { mwMin: '', mwMax: 250, hbdMax: '1' }, { allow: acids });
    assert.deepEqual(b.hits.map((h) => h.key), ['acetic acid', 'benzoic acid', 'ibuprofen']);
    assert.equal(Core.propFilter(t, { logpMax: 1 }).hits.every((h) => h.logP <= 1), true);
    assert.equal(Core.propFilter(t, {}, { max: 2 }).hits.length, 2);
    assert.equal(Core.propFilter(t, {}).total, 5);
  });

  it('SMILES dizini kütüphanedeki küçük moleküllerin neredeyse tamamını kapsar', () => {
    assert.ok(index.size > 9000, `dizin: ${index.size}`);
  });

  it('aspirin SMILES → hidrojenli, düzlemsel olmayan 3B yapı', () => {
    const r = Core.to3D(OCL, 'CC(=O)Oc1ccccc1C(=O)O', { title: 'Aspirin' });
    const atoms = parseMolblock(r.molblock);
    assert.equal(atoms.length, 21);
    assert.equal(atoms.filter((a) => a.el === 'H').length, 8);
    assert.ok(atoms.some((a) => Math.abs(a.z) > 0.5), 'z koordinatları sıfır olmamalı');
    assert.ok(r.energy !== null && Number.isFinite(r.energy), 'MMFF94 enerjisi hesaplanmalı');
    assert.match(r.molblock, /^Aspirin/);
  });

  it('3B yapıda C–C bağları gerçekçi uzunlukta (1,3–1,6 Å)', () => {
    const mb = Core.to3D(OCL, 'CCCCO').molblock;
    const atoms = parseMolblock(mb);
    const lines = mb.split('\n');
    const ci = lines.findIndex((l) => /V2000/.test(l));
    const nb = parseInt(lines[ci].slice(3, 6), 10);
    for (let i = 1; i <= nb; i++) {
      const l = lines[ci + atoms.length + i];
      const a = atoms[+l.slice(0, 3) - 1];
      const b = atoms[+l.slice(3, 6) - 1];
      if (a.el !== 'C' || b.el !== 'C') continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      assert.ok(d > 1.3 && d < 1.6, `C–C ${d.toFixed(2)} Å`);
    }
  });

  it('2B mol dosyası 3B yapıya çevrilir (Sources.ChemText.isFlat ile algılanır)', () => {
    const flat = fs.readFileSync(path.join(ROOT, 'tests/fixtures/ibuprofen-2d.mol'), 'utf8');
    assert.equal(Sources.ChemText.isFlat(flat), true);
    const mb = Core.to3D(OCL, flat).molblock;
    assert.equal(Sources.ChemText.isFlat(mb), false);
    assert.equal(parseMolblock(mb).length, 33);
  });

  it('geçersiz SMILES anlaşılır hata verir', () => {
    assert.throws(() => Core.to3D(OCL, 'C1CC(((('), /okunamadı|koordinat/);
  });

  it('tanımlayıcılar: aspirin', () => {
    const d = Core.descriptors(RD, 'CC(=O)Oc1ccccc1C(=O)O');
    assert.equal(d.mw, 180.16);
    assert.equal(d.hbd, 1);
    assert.equal(d.aromaticRings, 1);
    assert.equal(d.inchikey, 'BSYNRYMUTXBXSQ-UHFFFAOYSA-N');
    assert.ok(d.tpsa > 60 && d.tpsa < 65);
  });

  it('2B çizim koordinatları: z = 0, hidrojenler örtük', () => {
    const mb = Core.depict2D(RD, 'Cn1cnc2c1c(=O)n(C)c(=O)n2C');
    const atoms = parseMolblock(mb);
    assert.equal(atoms.length, 14);
    assert.ok(atoms.every((a) => a.z === 0));
  });

  it('alt yapı: benzen halkası yüzlerce, β-laktam birkaç sonuç; en küçükler önce', () => {
    const benz = Core.substructure(RD, index, 'c1ccccc1', { max: 5 });
    assert.ok(benz.total > 300, `benzen: ${benz.total}`);
    assert.equal(benz.hits[0].key, 'benzene');
    const lactam = Core.substructure(RD, index, 'O=C1CCN1');
    const names = lactam.hits.map((h) => labels.get(h.key));
    assert.ok(names.includes('Klavulanik asit'), names.join(', '));
  });

  it('alt yapı: SMARTS sorgusu (karboksilik asit) ve geçersiz sorgu', () => {
    assert.ok(Core.substructure(RD, index, 'C(=O)[OX2H1]').total > 500);
    assert.throws(() => Core.substructure(RD, index, 'C1CC(((('), /Sorgu okunamadı/);
  });

  it('benzerlik: aspirine en yakınlar arasında salisilik asit, kafeine teobromin', () => {
    const asp = Core.similar(RD, index, 'CC(=O)Oc1ccccc1C(=O)O', { top: 20 }).hits.map((h) => labels.get(h.key));
    assert.equal(asp[0], 'Aspirin');
    assert.ok(asp.includes('Salisilik asit'), asp.join(', '));
    const caf = Core.similar(RD, index, 'Cn1cnc2c1c(=O)n(C)c(=O)n2C', { top: 10 }).hits.map((h) => labels.get(h.key));
    assert.ok(caf.includes('Teobromin'), caf.join(', '));
  });

  it('genişletilmiş kütüphane: önceden hesaplanmış parmak izlerinden alt yapı ve benzerlik', () => {
    // Uygulamadaki yol: native desen parmak izlerini çıkar → SubstructLibrary'yi fp'li yeniden kur
    const MB = 64;
    const smis = ['c1ccccc1', 'CC(=O)Oc1ccccc1C(=O)O', 'O=C1CCN1', 'Cn1cnc2c1c(=O)n(C)c(=O)n2C', 'CCO', 'c1ccncc1'];
    const cids = Int32Array.from([101, 102, 103, 104, 105, 106]);
    const tmp = new RD.SubstructLibrary();
    const fps = smis.map((s, i) => {
      tmp.add_trusted_smiles(s);
      return new Uint8Array(tmp.get_pattern_fp_as_uint8array(i));
    });
    tmp.delete();
    const lib = new RD.SubstructLibrary();
    smis.forEach((s, i) => lib.add_trusted_smiles_and_pattern_fp(s, fps[i]));
    const morgan = new Uint8Array(smis.length * MB);
    smis.forEach((s, i) => {
      const m = RD.get_mol(s);
      morgan.set(m.get_morgan_fp_as_uint8array(JSON.stringify({ radius: 2, nBits: MB * 8 })), i * MB);
      m.delete();
    });
    try {
      // Alt yapı: benzen halkası → benzen + aspirin (etanol/piridin/kafein/laktam hariç)
      const benz = Core.xlSubstructure(RD, lib, cids, 'c1ccccc1', { max: 10 }).hits.map((h) => h.key);
      assert.ok(benz.includes('cid:101') && benz.includes('cid:102'), benz.join(','));
      assert.ok(!benz.includes('cid:105') && !benz.includes('cid:106'), benz.join(','));
      // β-laktam SMARTS → yalnızca O=C1CCN1
      assert.deepEqual(
        Core.xlSubstructure(RD, lib, cids, 'O=C1CCN1', { max: 10 }).hits.map((h) => h.key),
        ['cid:103'],
      );
      // Benzerlik: aspirin sorgusu → aspirin (cid:102) birebir en üstte
      const sim = Core.xlSimilar(RD, { morgan, MB, N: smis.length, cids }, 'CC(=O)Oc1ccccc1C(=O)O', { top: 3, min: 0.1 });
      assert.equal(sim.hits[0].key, 'cid:102');
      assert.equal(sim.hits[0].score, 1);
    } finally {
      lib.delete();
    }
  });

  it('kütüphanede tanıma: farklı yazılmış SMILES aynı anahtara, stereo fark ederse başkasına', () => {
    assert.equal(Core.identify(RD, index, 'OC(=O)c1ccccc1OC(C)=O'), 'aspirin');
    assert.equal(Core.identify(RD, index, 'CC(C)Cc1ccc(cc1)C(C)C(=O)O'), 'ibuprofen');
    assert.notEqual(Core.identify(RD, index, 'CC(C)Cc1ccc(cc1)[C@H](C)C(=O)O'), 'ibuprofen');
    assert.equal(Core.identify(RD, index, 'CCOC(=O)c1ccccc1OC(C)=O'), null);
  });

  it('3B yapıda eşleşen atomlar (vurgulama için, hidrojenler dahil sıra)', () => {
    const mb = Core.to3D(OCL, 'CC(=O)Oc1ccccc1C(=O)O').molblock;
    const r = Core.matchAtoms(RD, mb, 'c1ccccc1');
    assert.equal(r.matches, 1);
    assert.equal(r.atoms.length, 6);
    const atoms = parseMolblock(mb);
    assert.ok(r.atoms.every((i) => atoms[i].el === 'C'));
  });

  /* ---------- Çevrimdışı tahmin (QSAR zararlılık & ADMET, in silico) ---------- */
  it('tahmin: tüm genotoksisite uyarıları (SMARTS) geçerli derlenir', () => {
    const g = Core.compileSmarts(RD, Core.GENOTOX_ALERTS);
    assert.equal(g.length, Core.GENOTOX_ALERTS.length, 'her SMARTS derlenmeli');
    for (const c of g) assert.ok(c.q && c.q.is_valid(), c.name);
    g.forEach((c) => c.q.delete());
  });

  it('tahmin: genotoksisite yapısal uyarıları doğru moleküllerde çıkar, temizlerde çıkmaz', () => {
    const genotoxQ = Core.compileSmarts(RD, Core.GENOTOX_ALERTS);
    const aromQ = RD.get_qmol('[a]');
    const names = (smi) => Core.predictHazard(RD, smi, { genotoxQ, aromQ }).genotox.map((h) => h.n);
    assert.ok(names('Nc1ccccc1').includes('Aromatik amin'), 'anilin → aromatik amin');
    assert.ok(names('O=[N+]([O-])c1ccccc1').includes('Aromatik nitro'), 'nitrobenzen → aromatik nitro');
    assert.ok(names('CN(C)N=O').includes('N-nitroso'), 'NDMA → N-nitroso');
    assert.ok(names('C=CC=O').includes('α,β-doymamış karbonil (Michael alıcısı)'), 'akrolein → Michael');
    assert.equal(names('Cn1cnc2c1c(=O)n(C)c(=O)n2C').length, 0, 'kafein temiz');
    assert.equal(names('CCO').length, 0, 'etanol temiz');
    assert.equal(names('CC(=O)Oc1ccccc1C(=O)O').length, 0, 'aspirin temiz');
    genotoxQ.forEach((c) => c.q.delete());
    aromQ.delete();
  });

  it('tahmin: sucul akut (ECOSAR narkoz) ve biyobirikim uygulanabilirlik alanıyla', () => {
    const aromQ = RD.get_qmol('[a]');
    const benz = Core.predictHazard(RD, 'c1ccccc1', { aromQ });
    assert.equal(benz.aquatic.inDomain, true);
    // Elle: 10^(-0.85·logKow + 1.58)·MW
    const d = JSON.parse(RD.get_mol('c1ccccc1').get_descriptors());
    const expect = Math.pow(10, -0.85 * d.CrippenClogP + 1.58) * d.amw;
    assert.ok(Math.abs(benz.aquatic.lc50mgL - expect) < 0.01, `${benz.aquatic.lc50mgL} ≈ ${expect}`);
    assert.equal(benz.bioaccum.flag, false, 'benzen biyobirikimli değil');
    // Uzun alkan: yüksek logKow → uygulanabilirlik alanı dışı + biyobirikim bayrağı
    const ddt = Core.predictHazard(RD, 'ClC(Cl)(Cl)C(c1ccc(Cl)cc1)c1ccc(Cl)cc1', { aromQ });
    assert.equal(ddt.aquatic.inDomain, false, 'logKow > 5 → alan dışı');
    assert.equal(ddt.aquatic.ghsAcute, null);
    assert.equal(ddt.bioaccum.flag, true, 'logKow ≥ 4,5 → biyobirikim');
    // Alan içinde ve düşük çözünürlüklü: akut kategori atanır
    const dod = Core.predictHazard(RD, 'CCCCCCCCCCCC', { aromQ });
    assert.ok([1, 2, 3].includes(dod.aquatic.ghsAcute), `akut kategori: ${dod.aquatic.ghsAcute}`);
    aromQ.delete();
  });

  it('tahmin: ADMET kuralları (kafein emilir, çok büyük/polar molekül emilmez)', () => {
    const caf = Core.predictHazard(RD, 'Cn1cnc2c1c(=O)n(C)c(=O)n2C').admet;
    assert.equal(caf.lipinskiViol, 0);
    assert.equal(caf.giHigh, true, 'kafein yüksek emilim');
    // Sükroz: büyük ve çok polar → düşük emilim
    const suc = Core.predictHazard(RD, 'OCC1OC(O)(COC2OC(CO)C(O)C(O)C2O)C(O)C1O').admet;
    assert.equal(suc.giHigh, false, 'sükroz düşük emilim');
  });

  it('profile: tahmin sütunları (aqAcute/bioaccum/genotox) doğru tipte döner', () => {
    const genotoxQ = Core.compileSmarts(RD, Core.GENOTOX_ALERTS);
    const aromQ = RD.get_qmol('[a]');
    const p = Core.profile(RD, 'Nc1ccccc1', { genotoxQ, aromQ });
    assert.equal(typeof p.aqAcute, 'string');
    assert.equal(typeof p.bioaccum, 'boolean');
    assert.equal(typeof p.genotox, 'number');
    assert.ok(p.genotox >= 1, 'anilin en az bir genotoks uyarısı');
    genotoxQ.forEach((c) => c.q.delete());
    aromQ.delete();
  });
});
