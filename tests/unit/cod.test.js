'use strict';
/*
 * Kristal yapı (COD) saf yardımcıları: indirgenmiş formül (OPTIMADE), URL'ler,
 * OPTIMADE yanıtı ayrıştırma, CIF özeti ve kristal adaylığı. Ağ gerektirmez.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const COD = require('../../js/cod.js');

test('reducedFormula: alfabetik, GCD indirgemeli, 1 yazılmaz (OPTIMADE)', () => {
  assert.equal(COD.reducedFormula({ Na: 1, Cl: 1 }), 'ClNa');
  assert.equal(COD.reducedFormula({ Cu: 1, S: 1, O: 4 }), 'CuO4S');
  assert.equal(COD.reducedFormula({ Al: 2, O: 3 }), 'Al2O3');
  assert.equal(COD.reducedFormula({ H: 2, O: 1 }), 'H2O');
  assert.equal(COD.reducedFormula({ Na: 2, Cl: 2 }), 'ClNa'); // GCD ile indirgenir
  assert.equal(COD.reducedFormula({ C: 6, H: 12, O: 6 }), 'CH2O'); // glikoz GCD=6 → CH2O (OPTIMADE kuralı)
  assert.equal(COD.reducedFormula({}), '');
});

test('hillFormula: Hill sıralı+boşluklu, GCD indirgemeli (ayna aramasi)', () => {
  assert.equal(COD.hillFormula({ Na: 1, Cl: 1 }), 'Cl Na'); // karbonsuz → alfabetik
  assert.equal(COD.hillFormula({ Na: 4, Cl: 4 }), 'Cl Na'); // GCD ile indirgenir
  assert.equal(COD.hillFormula({ Al: 2, O: 3 }), 'Al2 O3');
  assert.equal(COD.hillFormula({ Ca: 1, F: 2 }), 'Ca F2');
  assert.equal(COD.hillFormula({ C: 1, O: 2 }), 'C O2'); // karbon varsa C önce
  assert.equal(COD.hillFormula({ O: 1, H: 1, C: 2 }), 'C2 H O'); // C, H, sonra alfabetik
  assert.equal(COD.hillFormula({}), '');
});

test('parseIdList: result.php&format=lst düz metninden COD kimlikleri', () => {
  assert.deepEqual(COD.parseIdList('1000041\n9008678\n2104025\n'), ['1000041', '9008678', '2104025']);
  assert.deepEqual(COD.parseIdList('  1000041 \n  \n 9008678'), ['1000041', '9008678']);
  assert.deepEqual(COD.parseIdList('<html>hata</html>'), []); // sayı dışı satırlar atılır
  assert.deepEqual(COD.parseIdList(''), []);
  assert.deepEqual(COD.parseIdList(null), []);
});

test('mirrorSearchUrl / cifUrlFrom: ayna uç noktaları (HTTPS)', () => {
  const u = COD.mirrorSearchUrl('Cl Na');
  assert.match(u, /^https:\/\/qiserver\.ugr\.es\/cod\/result\.php\?/);
  assert.match(u, /formula=Cl(%20|\+)Na/);
  assert.match(u, /format=lst/);
  assert.equal(COD.cifUrlFrom(COD.MIRROR, '1000041'), 'https://qiserver.ugr.es/cod/1000041.cif');
  assert.equal(
    COD.cifUrlFrom('https://www.crystallography.net/cod', '9008678'),
    'https://www.crystallography.net/cod/9008678.cif'
  );
});

test('candidate: anorganik/metal/tuz önerilir, saf organik ve makro önerilmez', () => {
  assert.equal(COD.candidate({ elements: { Na: 1, Cl: 1 }, isMacro: false }), true); // tuz
  assert.equal(COD.candidate({ elements: { Cu: 1, S: 1, O: 4 }, isMacro: false }), true); // metal kompleks
  assert.equal(COD.candidate({ elements: { Si: 1, O: 2 }, isMacro: false }), true); // karbonsuz oksit
  assert.equal(COD.candidate({ elements: { C: 8, H: 10, N: 4, O: 2 }, isMacro: false }), false); // kafein (organik)
  assert.equal(COD.candidate({ elements: { Na: 1, Cl: 1 }, isMacro: true }), false); // makro
  assert.equal(COD.candidate({ elements: { Fe: 1 }, isMacro: false }), false); // tek element
});

test('optimadeUrl / cifUrl / pageUrl', () => {
  const u = COD.optimadeUrl('ClNa', 5);
  assert.match(u, /\/cod\/optimade\/v1\/structures\?/);
  assert.match(u, /chemical_formula_reduced%3D%22ClNa%22/);
  assert.match(u, /page_limit=5/);
  assert.equal(COD.cifUrl('1000041'), 'https://www.crystallography.net/cod/1000041.cif');
  assert.equal(COD.pageUrl('1000041'), 'https://www.crystallography.net/cod/1000041.html');
});

test('parseOptimade: kimlik ve öznitelikler; biçimsiz girdi boş', () => {
  const json = {
    data: [
      { id: '1000041', type: 'structures', attributes: { chemical_formula_descriptive: 'Na Cl', chemical_formula_reduced: 'ClNa', nsites: 8 } },
      { id: 9007064, type: 'structures', attributes: { nsites: 2 } },
      { type: 'structures', attributes: {} }, // id yok → atlanır
    ],
  };
  const hits = COD.parseOptimade(json);
  assert.equal(hits.length, 2);
  assert.equal(hits[0].id, '1000041');
  assert.equal(hits[0].nsites, 8);
  assert.equal(hits[1].id, '9007064'); // sayı → dizgeye çevrilir
  assert.deepEqual(COD.parseOptimade({}), []);
  assert.deepEqual(COD.parseOptimade(null), []);
});

test('cifSummary: gerçek CIF metninden ad, formül, hücre, uzay grubu, COD kimliği', () => {
  const cif = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'nacl.cif'), 'utf8');
  const s = COD.cifSummary(cif);
  assert.equal(s.codId, '1000041');
  assert.equal(s.mineral, 'Halite');
  assert.equal(s.nameCommon, 'Sodium chloride');
  assert.equal(s.formulaSum, 'Cl4 Na4');
  assert.equal(s.spaceGroup, 'F m -3 m');
  assert.ok(s.cell && Math.abs(s.cell.a - 5.6402) < 1e-6, 'hücre a');
  assert.equal(s.cell.alpha, 90);
});

test('cifForDisplay: yeni simetri etiketini 3Dmol uyumlusuna çevirir', () => {
  const a = COD.cifForDisplay('data_x\n_space_group_symop_operation_xyz\n');
  assert.match(a, /_symmetry_equiv_pos_as_xyz/);
  assert.doesNotMatch(a, /_space_group_symop_operation_xyz/);
  const b = 'data_x\n_symmetry_equiv_pos_as_xyz\n'; // zaten eski etiket → dokunma
  assert.equal(COD.cifForDisplay(b), b);
});

test('expandCrystal: simetri işlemleriyle hücre içeriği üretir (P1, açık atom)', () => {
  const cif = [
    'data_t',
    '_cell_length_a 5',
    '_cell_length_b 5',
    '_cell_length_c 5',
    '_cell_angle_alpha 90',
    '_cell_angle_beta 90',
    '_cell_angle_gamma 90',
    'loop_',
    '_space_group_symop_operation_xyz',
    'x,y,z',
    '-x,-y,-z',
    '1/2+x,1/2+y,z',
    'loop_',
    '_atom_site_label',
    '_atom_site_fract_x',
    '_atom_site_fract_y',
    '_atom_site_fract_z',
    'Fe1 0.25 0.25 0.25',
  ].join('\n');
  const out = COD.expandCrystal(cif);
  assert.ok(out && /data_expanded/.test(out), 'genişletilmiş CIF üretildi');
  // 3 işlem → (.25,.25,.25), (.75,.75,.75), (.75,.75,.25); hiçbiri hücre kenarında değil
  const atomLines = out.split('\n').filter((l) => /^Fe\d+\s+Fe\s/.test(l));
  assert.equal(atomLines.length, 3, '3 tekil konum');
  assert.match(out, /_symmetry_equiv_pos_as_xyz/);
  assert.match(out, /_cell_length_a 5/);
  assert.equal(COD.expandCrystal('data_x\n'), null, 'hücre/atom yoksa null');
});

test('expandCrystal: hücre sınırı atomları tamamlanır (köşe koordinasyonu için)', () => {
  // Basit kübik, kimlik simetri, köşede tek atom (0,0,0) → 8 köşeye tamamlanır
  const cif = [
    'data_t',
    '_cell_length_a 4',
    '_cell_length_b 4',
    '_cell_length_c 4',
    '_cell_angle_alpha 90',
    '_cell_angle_beta 90',
    '_cell_angle_gamma 90',
    'loop_',
    '_symmetry_equiv_pos_as_xyz',
    'x,y,z',
    'loop_',
    '_atom_site_label',
    '_atom_site_fract_x',
    '_atom_site_fract_y',
    '_atom_site_fract_z',
    'Po1 0 0 0',
  ].join('\n');
  const out = COD.expandCrystal(cif);
  const atomLines = out.split('\n').filter((l) => /^Po\d+\s+Po\s/.test(l));
  assert.equal(atomLines.length, 8, 'köşe atomu 8 köşeye tamamlanır');
});

test('cifSummary: belirsizlik "(n)" temizlenir, eksik alanlar null', () => {
  const cif = 'data_x\n_cell_length_a 4.5937(3)\n_cell_length_b 4.5937(3)\n_cell_length_c 2.9587(2)\n_chemical_formula_sum "Ti O2"\n';
  const s = COD.cifSummary(cif);
  assert.ok(Math.abs(s.cell.a - 4.5937) < 1e-6, 'belirsizlik atıldı');
  assert.equal(s.formulaSum, 'Ti O2');
  assert.equal(s.mineral, null);
  assert.equal(s.spaceGroup, null);
});
