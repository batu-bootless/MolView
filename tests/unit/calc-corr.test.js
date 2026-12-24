'use strict';
/*
 * Yüksek doğruluklu yöntemler (js/calc-corr.js): temel set metni okuma, parçalar, aktif uzay sayımı, doğrulama, sürücü
 * seçenekleri, eski işlerin girdi özeti, bellek/süre tahmini, sonuç çıkarma. Sonuç örnekleri gerçek hesap motorunun
 * çıktısıdır (tests/fixtures/qm/corr-results.json).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('../../js/data/basis-table.js');
require('../../js/data/isotopes.js');
require('../../js/qm-units.js');
require('../../js/spectrum.js');
const C = require('../../js/calc-corr.js');
const S = require('../../js/calc-setup.js');
const D = require('../../js/calc-data.js');
const R = require('../../js/calc-results.js');
const E = require('../../js/calc-elec.js');
const V = require('../../js/calc-vib.js');
const RM = require('../../js/qm-io/route-map.js');
const { validateJob, inputHash } = require('../../electron/qm/jobs');

const ROOT = path.join(__dirname, '..', '..');
const FX = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'qm', 'corr-results.json'), 'utf8'));
const WATER = { atoms: [['O', 0, 0, 0.1173], ['H', 0, 0.7572, -0.4692], ['H', 0, -0.7572, -0.4692]], charge: 0, mult: 1, title: 'Su' };
const DIMER = { atoms: FX.bsse.atoms, charge: 0, mult: 1, title: 'Su dimeri' };
const ETHENE = { atoms: FX.casscf.atoms, charge: 0, mult: 1, title: 'Eten' };
const model = (o = {}) => ({ ...S.defaultModel(), charge: 0, mult: 1, ...o });
const CC = { method: 'ccsd(t)', basis: 'cc-pvdz' };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} ≠ ${b} (±${tol})`);
const errs = (m, mol = WATER) => S.validate(m, mol).errors.map((e) => e.msg).join(' | ');
const warns = (m, mol = WATER) => S.validate(m, mol).warnings.map((e) => e.msg).join(' | ');
const rec = (k) => ({ state: { id: 'x' }, files: [], result: { ok: true, steps: [FX[k]] } });

test('temel set metni: iki biçim, SP kabukları, ECP, hatalar', () => {
  const nw = C.parseBasisText('BASIS "ao basis" PRINT\nC    S\n  71.6 0.15\n  13.0 0.53\nC  SP\n  2.94 -0.1 0.15\n  0.68 0.4 0.6\nO D\n 0.8D0 1.0\nEND');
  assert.deepEqual(nw.errors, []);
  assert.equal(nw.els.C.nbf, 5);
  assert.deepEqual(nw.els.O.shells, { D: 1 });
  const g = C.parseBasisText('! açıklama\n-H 0\nS 3 1.00\n 3.42 0.15\n 0.62 0.53\n 0.16 0.44\nP 1 1.00\n 1.1 1.0\n****\nI 0\nS 1 1.0\n 0.1 1.0\n****\n\nI-ECP 3 46\nf-ul\n1\n2 1.0 -0.4\n');
  assert.deepEqual(g.errors, []);
  assert.equal(g.els.H.nbf, 4);
  assert.equal(g.els.I.ecp, 46);
  // Sıkıştırılmış genel daralma: sütun sayısı kadar kabuk
  assert.equal(C.parseBasisText('H S\n 13.0 0.02 0.0\n 1.9 0.14 0.0\n 0.12 0.0 1.0').els.H.nbf, 2);
  assert.match(C.parseBasisText('Qq S\n 1.0 1.0').errors.join(), /element simgesi değil/);
  assert.match(C.parseBasisText('C S\nbozuk satır burada').errors.join(), /anlaşılmadı|üs ve katsayı yok/);
  assert.match(C.parseBasisText('C S\n -1.0 1.0').errors.join(), /sıfırdan büyük/);
  // Kapsam: kendi metnindeki element adlı setin yerine geçer
  const own = C.basisInfo({ basis: 'cc-pvdz', basisText: 'O S\n 1.0 1.0' }, ['O', 'H', 'H']);
  assert.equal(own.nbf, 1 + 10);
  assert.deepEqual(own.own, ['O']);
  assert.equal(C.basisInfo({ basis: 'cc-pvdz' }, ['O', 'H', 'H']).nbf, 24);
});

test('parçalar: bağlı kümeler, elle tanım, yük ve çokluk denetimi, formül ve aralık yazımı', () => {
  assert.deepEqual(C.components(DIMER.atoms), [[0, 1, 2], [3, 4, 5]]);
  assert.equal(C.rangeText([0, 1, 2, 5]), '1-3, 6');
  assert.equal(C.rangeText([0, 1]), '1, 2');
  assert.equal(C.formulaOf(ETHENE.atoms, ETHENE.atoms.map((_, i) => i)), 'C2H4');
  const f = (frags, o = {}) => C.fragmentsOf(model({ frags, ...o }), DIMER);
  assert.equal(f([]).auto, true);
  assert.deepEqual(f([{ atoms: '1-3', charge: 0, mult: 1 }, { atoms: '4-6', charge: 0, mult: 1 }]).errors, []);
  assert.match(f([{ atoms: '1-3', charge: 0, mult: 1 }]).errors.join(), /En az iki parça/);
  assert.match(f([{ atoms: '1-3', charge: 0, mult: 1 }, { atoms: '3-6', charge: 0, mult: 1 }]).errors.join(), /3\. atom birden çok parçada/);
  assert.match(f([{ atoms: '1-3', charge: 0, mult: 1 }, { atoms: '4', charge: 0, mult: 1 }]).errors.join(), /Hiçbir parçada olmayan atomlar: 5, 6/);
  assert.match(f([{ atoms: '1-3', charge: 1, mult: 1 }, { atoms: '4-6', charge: 0, mult: 1 }]).errors.join(), /9 elektronla 1 çokluğu olmaz/);
  assert.match(f([{ atoms: '1-2', charge: -1, mult: 1 }, { atoms: '3-6', charge: 0, mult: 2 }]).errors.join(), /toplamı \(-1\) molekülün yüküne \(0\)/);
});

test('aktif uzay: determinant ve spin durumu sayıları, listeler, etiketler, ağırlıklar', () => {
  assert.equal(C.determinants(6, 6, 1), 400);
  assert.equal(C.determinants(6, 6, 3), 225);
  // Weyl–Paldus: (2,2) uzayında 3 tekli ve 1 üçlü, (6,6) uzayında 175 tekli, 189 üçlü
  assert.deepEqual([[2, 2, 1], [2, 2, 3], [6, 6, 1], [6, 6, 3], [6, 6, 7]].map((a) => C.spinStates(...a)), [3, 1, 175, 189, 1]);
  // Bütün spinlerin yozluklarıyla toplamı bütün determinantların sayısıdır: C(2n, N)
  let tot = 0;
  for (let mult = 1; mult <= 7; mult += 2) tot += mult * C.spinStates(6, 6, mult);
  assert.equal(tot, 924);
  assert.deepEqual(C.parseOrbitals('5-8, 10').list, [5, 6, 7, 8, 10]);
  assert.ok(C.parseOrbitals('5-').error);
  assert.deepEqual(C.parseLabels('O 2p, 2 H 1s', WATER.atoms), { list: ['O 2p', '2 H 1s'], errors: [] });
  assert.match(C.parseLabels('Fe 3d', WATER.atoms).errors.join(), /Molekülde Fe yok/);
  assert.match(C.parseLabels('1 H 1s', WATER.atoms).errors.join(), /1\. atom H değil/);
  assert.deepEqual(C.parseWeights('1 1 2', 3).list, [1, 1, 2]);
  assert.deepEqual(C.parseWeights('0,5; 0,5', 2).list, [0.5, 0.5]);
  assert.match(C.parseWeights('1 1', 3).error, /3 sayı olmalı/);
});

test('doğrulama: korelasyonlu yöntemlerin sınırları ve düzeltme önerileri', () => {
  assert.equal(errs(model(CC)), '');
  assert.match(errs(model({ ...CC, jobType: 'conformers' })), /Konformer araması korelasyonlu yöntemlerle yapılmaz/);
  assert.match(errs(model({ method: 'ri-mp2', basis: 'cc-pvdz', jobType: 'opt' })), /kuvvetler hesaplanmaz/);
  assert.equal(errs(model({ method: 'mp2', basis: 'cc-pvdz', jobType: 'opt' })), '');
  assert.match(errs(model({ ...CC, ref: 'ro', charge: 1, mult: 2 })), /RO/);
  assert.match(errs(model({ ...CC, scf: { ...S.defaultModel().scf, smearing: 1000 } })), /bulanıklaştırma/);
  const big = { atoms: Array.from({ length: 30 }, (_, i) => ['C', i * 1.5, 0, 0]), charge: 0, mult: 1 };
  assert.match(errs(model({ ...CC, basis: 'cc-pvtz', jobType: 'sp' }), big), /en çok 450 temel fonksiyonla/);
  assert.match(errs(model({ ...CC, basis: 'cc-pvtz', jobType: 'sp', df: false }), big), /en çok 300 temel fonksiyonla/);
  assert.match(warns(model({ ...CC, corrFc: 'none' })), /cc-pwCVDZ/);
  assert.match(warns(model({ ...CC, basis: 'sto-3g' })), /çok eksik kalır/);
  // X2C bütün elektronlu temel set ister
  const HI = { atoms: [['H', 0, 0, 0], ['I', 0, 0, 1.61]], charge: 0, mult: 1 };
  const v = S.validate(model({ method: 'hf', basis: 'def2-svp', rel: 'x2c' }), HI);
  assert.match(v.errors.map((e) => e.msg).join(), /X2C bütün elektronlu/);
  assert.equal(errs(model({ method: 'hf', basis: 'x2c-svpall', rel: 'x2c' }), HI), '');
  assert.match(warns(model({ method: 'hf', basis: 'x2c-svpall' }), HI), /X2C'yi açın/);
  assert.match(errs(model({ method: 'hf', basis: 'x2c-svpall', rel: 'x2c', jobType: 'nmr' }), HI), /X2C ile yapılmaz/);
  assert.match(errs(model({ method: 'hf', basis: 'cc-pvdz', basisText: 'O S\nabc' })), /Kendi temel setiniz/);
});

test('doğrulama: iş türleri (CASSCF, iyonlaşma, BSSE, bileşik, kırık simetri)', () => {
  const cas = (o, mol = ETHENE) => errs(model({ method: 'hf', basis: 'cc-pvdz', jobType: 'casscf', casSelect: 'pi', ...o }), mol);
  assert.equal(cas({ casStates: 3 }), '');
  assert.match(cas({ casSelect: 'window', casNel: 2, casNcas: 2, casStates: 4 }), /1 çokluğunda en çok 3 durum/);
  assert.match(cas({ casSelect: 'window', casNel: 3, casNcas: 2 }), /bağdaşmıyor/);
  assert.match(cas({ casSelect: 'window', casNel: 4, casNcas: 2 }), /boş orbital yok/);
  assert.match(cas({ casSelect: 'uno' }), /kısıtsız \(U\)/);
  assert.match(cas({ casSelect: 'list', casOrbs: '' }), /Aktif orbitaller/);
  assert.match(cas({ casOpt: true, solvent: { model: 'smd', name: 'water' } }), /gaz fazında/);
  assert.match(cas({ casOpt: true, casKind: 'casci' }), /CASSCF gerektirir/);
  assert.match(cas({ casSelect: 'list', casOrbs: '8, 9', casNel: 2, casStart: { id: 'a', formula: 'H2O', basis: 'cc-pvdz' } }), /başka bir moleküle/);
  assert.match(cas({ casSelect: 'list', casOrbs: '8, 9', casNel: 2, casStart: { id: 'a', formula: 'C2H4', basis: 'sto-3g' } }), /başka bir temel sette/);
  assert.match(errs(model({ method: 'dft', xc: 'pbe0', basis: 'cc-pvdz', jobType: 'ipea' })), /CCSD/);
  assert.equal(errs(model({ method: 'ccsd', basis: 'aug-cc-pvdz', jobType: 'ipea' })), '');
  assert.match(warns(model({ method: 'ccsd', basis: 'cc-pvdz', jobType: 'ipea' })), /yayınık fonksiyonlu/);
  assert.match(errs(model({ method: 'ccsd', basis: 'cc-pvdz', jobType: 'ipea', ipN: 0, eaN: 0 })), /En az bir iyonlaşma/);
  assert.match(errs(model({ method: 'hf', basis: 'cc-pvdz', jobType: 'bsse' })), /tek parça görünüyor/);
  assert.equal(errs(model({ method: 'hf', basis: 'cc-pvdz', jobType: 'bsse' }), DIMER), '');
  assert.match(errs(model({ method: 'dft', xc: 'b3lyp', basis: 'def2-svp', jobType: 'composite', solvent: { model: 'smd', name: 'water' } })), /gaz fazında hesaplanır/);
  assert.match(errs(model({ method: 'dft', xc: 'b3lyp', basis: 'def2-svp', jobType: 'composite', cbsScheme: 'tq' }), { atoms: Array.from({ length: 8 }, (_, i) => ['C', i * 1.5, 0, 0]), charge: 0, mult: 1 }), /MP2 tabanlı tarifi seçin/);
  const H2 = { atoms: [['H', 0, 0, 0], ['H', 0, 0, 2]], charge: 0, mult: 1 };
  const bs = (o) => errs(model({ method: 'dft', xc: 'b3lyp', disp: 'none', basis: 'def2-svp', jobType: 'bs', ...o }), H2);
  assert.equal(bs({ bsFlip: '2' }), '');
  assert.match(bs({ bsFlip: '1, 2' }), /molekülün tamamı olamaz/);
  assert.match(bs({ bsFlip: '2', bsHs: 2 }), /çift sayı kadar büyük/);
  assert.match(bs({ bsFlip: '2', ref: 'r' }), /kısıtsız \(U\)/);
});

test('sürücü seçenekleri: iş tanımı sıra doğrulamasından geçer; şemalar sürücüyle aynı', () => {
  const step = (o, mol) => { const s = S.buildSpec(model(o), mol); const v = validateJob({ molecule: s.molecule, steps: s.steps }); assert.ok(!v || !v.error, JSON.stringify(v)); return s; };
  let s = step({ method: 'hf', basis: 'cc-pvdz', jobType: 'casscf', casSelect: 'list', casOrbs: '7-8, 9-10', casNel: 4, casStates: 2, casWeights: '1 3', casStart: { id: '20260101-000000-abcd', formula: 'C2H4', basis: 'cc-pvdz' } }, ETHENE);
  assert.deepEqual(s.steps[0].options, { ...s.steps[0].options, kind: 'casscf', select: 'list', orbitals: [7, 8, 9, 10], nelecas: 4, nstates: 2, root: 1, weights: [1, 3], nevpt2: true, start: 'start.h5' });
  assert.equal(s.startFrom, '20260101-000000-abcd');
  s = step({ ...CC, corrFc: 'none', rel: 'x2c' }, WATER);
  assert.deepEqual([s.steps[0].level.fc, s.steps[0].level.rel], [0, 'x2c']);
  assert.ok(!('disp' in s.steps[0].level) || s.steps[0].level.disp === 'none');
  s = step({ method: 'ri-mp2', basis: 'cc-pvdz', jobType: 'bsse', bsseRelax: true }, DIMER);
  assert.equal(s.steps[0].type, 'bsse');
  assert.equal(s.steps[0].options.relax, true);
  assert.equal(s.steps[0].options.fragments, undefined, 'kendiliğinden parçalar sürücüde bulunur');
  s = step({ method: 'dft', xc: 'b3lyp', disp: 'none', basis: 'def2-svp', jobType: 'bs', bsFlip: '2' }, { atoms: [['H', 0, 0, 0], ['H', 0, 0, 2]], charge: 0, mult: 1 });
  assert.deepEqual(s.steps[0].options.flip, [2]);
  s = step({ method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-tzvp', jobType: 'composite', cbsScheme: 'mp2-d' }, WATER);
  assert.equal(s.steps[0].options.scheme, 'mp2-d');
  const py = fs.readFileSync(path.join(ROOT, 'engines', 'driver', 'molview_qm', 'tasks', 'composite.py'), 'utf8');
  for (const k of Object.keys(C.SCHEME)) assert.ok(py.includes(`'${k}'`), `${k} sürücüde var`);
});

test('eski işlerin girdi özeti ve düzey nesnesi değişmez', () => {
  const lv = S.buildSpec(model({ method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-svp' }), WATER).steps[0].level;
  for (const k of ['fc', 'rel', 'basis_text']) assert.ok(!(k in lv), `${k} yalnız kullanılınca yazılır`);
  const job = { molecule: { atoms: WATER.atoms, charge: 0, mult: 1 }, steps: [{ type: 'sp', level: { method: 'gfn2' } }] };
  assert.equal(inputHash(job), inputHash({ ...job, startFrom: undefined }));
  assert.notEqual(inputHash(job), inputHash({ ...job, startFrom: '20260101-000000-abcd' }));
});

test('kurulum ↔ iş: kendi temel set metni kayıtlı işten geri gelir; şablona yapı alanı girmez', () => {
  const text = 'O S\n 1.0 1.0\n';
  const spec = S.buildSpec(model({ method: 'hf', basis: 'cc-pvdz', basisText: text }), WATER);
  assert.equal(spec.steps[0].level.basis_text, text);
  assert.ok(!spec.setup.basisText);
  assert.equal(S.setupOfJob({ steps: spec.steps }, spec.setup).basisText, text);
  const t = S.cleanUserTemplate({ name: 'x', setup: { jobType: 'casscf', method: 'hf', basis: 'cc-pvdz', casSelect: 'list', casOrbs: '1-4', casStart: { id: 'a' }, casStates: 99, cbsScheme: 'yok', rel: 'x2c' } });
  assert.ok(!('casOrbs' in t.setup) && !('casStart' in t.setup) && !('casStates' in t.setup) && !('cbsScheme' in t.setup));
  assert.equal(t.setup.rel, 'x2c');
});

test('tahmin: yöntem sırası, boyutla ölçekleme, bellek', () => {
  const e = (o, mol = ETHENE) => S.estimate(model({ jobType: 'sp', ...o }), mol, { threads: 4 }).seconds;
  const mp2 = e({ method: 'mp2', basis: 'cc-pvtz' });
  const ccsd = e({ method: 'ccsd', basis: 'cc-pvtz' });
  const ccsdt = e({ method: 'ccsd(t)', basis: 'cc-pvtz' });
  assert.ok(mp2 < ccsd && ccsd < ccsdt, [mp2, ccsd, ccsdt].join());
  assert.ok(e({ method: 'ccsd(t)', basis: 'cc-pvqz' }) > 10 * ccsdt);
  // uydurmalı bağlı küme: ölçülen malonaldehit CCSD(T)/cc-pVTZ 110 sn (14 çift, 201 orbital)
  const t = C.corrSeconds('ccsd(t)', 201, { threads: 4, pairs: 14, fitted: true });
  assert.ok(t > 70 && t < 130, String(t));
  assert.ok(e({ method: 'ccsd(t)', basis: 'cc-pvtz', df: false }) > ccsdt);
  assert.equal(C.activePairs(model(CC), ETHENE), 6);
  assert.deepEqual([{}, { df: false }, { mult: 3 }, { corrFc: 'none' }, { basis: 'cc-pvqz' }, { rel: 'x2c' }, { jobType: 'opt' }].map((o) => C.fittedCC(model({ ...CC, jobType: 'sp', ...o }))), [true, false, false, false, false, false, false]);
  assert.equal(S.buildSpec(model({ ...CC, df: false }), WATER).steps[0].level.exact, true);
  assert.ok(!('exact' in S.buildSpec(model(CC), WATER).steps[0].level));
  assert.ok(e({ method: 'mp2', basis: 'cc-pvdz', jobType: 'bsse' }, DIMER) > e({ method: 'mp2', basis: 'cc-pvdz' }, DIMER));
  assert.ok(C.memMB(model({ ...CC, basis: 'cc-pvqz' }), 230, ETHENE) > 200);
  assert.ok(C.memMB(model({ jobType: 'casscf', method: 'hf', casSelect: 'window', casNel: 14, casNcas: 14 }), 50, ETHENE) > 500);
});

test('sonuç: gerçek motor çıktısından çıkarma, özet satırları, tablo değerleri', () => {
  const kinds = { corr: 'corr', casscf: 'casscf', ipea: 'ipea', bsse: 'bsse', bs: 'bs', composite: 'composite' };
  for (const [k, kind] of Object.entries(kinds)) {
    const x = C.extract(rec(k));
    assert.equal(x.kind, kind, k);
    assert.ok(C.summaryLine(x, 'kcal/mol').length > 10, k);
    assert.ok(Array.isArray(C.summaryRows(rec(k))));
  }
  assert.match(C.summaryLine(C.extract(rec('corr')), 'kcal/mol'), /^CCSD\(T\) · korelasyon −0,214269 Eₕ · T1 = 0,0059$/);
  assert.match(C.summaryLine(C.extract(rec('casscf')), 'kcal/mol'), /SA3-CASSCF\(2,2\) \+ NEVPT2 · ilk uyarılma 8,41 eV/);
  assert.match(C.summaryLine(C.extract(rec('ipea')), 'kcal/mol'), /İE 11,64 eV/);
  const b = FX.bsse.bsse;
  near(b.dE_cp_kcal - b.dE_raw_kcal, b.bsse_kcal, 1e-6, 'CP − ham = BSSE');
  const c = FX.composite.composite;
  // Oluşum entalpisi: ΔfH(0) = Σ ΔfH(atom) − D₀
  near(2 * 51.63 + 58.99 - c.D0_kcal, c.dHf0_kcal, 1e-3);
  // Bileşik adım frekans ve termokimya da taşır
  assert.ok(V.extractFreq(rec('composite')));
  // Özet tablosunda işin kendi büyüklüğü
  const keys = (k) => R.extractSummary(rec(k)).map((r) => r.key);
  for (const [k, key] of [['corr', 'corr'], ['bsse', 'dEcp'], ['composite', 'dHf298'], ['bs', 'J'], ['ipea', 'ip'], ['casscf', 'cas1']]) assert.ok(keys(k).includes(key), `${k}: ${keys(k)}`);
});

test('sonuç: durum ortalamalı hesapta çok başvuruluk izlenen durumun doluluklarından', () => {
  const d = FX.casscf.casscf;
  assert.deepEqual(d.natocc, [1, 1], 'ortalama yoğunluk');
  const o = C.stateOccupations(d);
  near(o[0], 1.92708, 1e-5);
  assert.equal(C.strongly(o), 0);
  assert.equal(C.strongly([1.4, 0.6]), 2);
  assert.match(C.occupationSVG([{ n: 8, occ: 1.4 }, { n: 9, occ: 0.6 }]), /<svg[\s\S]*#d97706[\s\S]*<\/svg>$/);
});

test('fotoelektron zarfı ve orbital öğeleri', () => {
  const p = C.photoelectron(FX.ipea.ipea.ip, 0.25);
  assert.equal(p.sticks.length, 3);
  let k = 0;
  p.y.forEach((v, i) => { if (v > p.y[k]) k = i; });
  assert.ok(FX.ipea.ipea.ip.some((r) => Math.abs(r.E_eV - p.x[k]) < 0.05), 'en yüksek nokta bir durumda');
  // Doğal orbitaller numarayla anılır (HOMO/LUMO belirsiz); surface öğeleri mo:n
  const ed = E.extractElec({ ...rec('casscf'), files: ['wfn.h5'] });
  assert.ok(ed.natural && ed.abinit && ed.wavefunction);
  assert.deepEqual(E.levelRows(ed.sets[0], { window: 1 }).map((r) => r.item), ['mo:8', 'mo:9']);
  assert.deepEqual(E.cubeChoices(ed).filter((c) => c.kind === 'orbital').map((c) => c.item), ['mo:7', 'mo:8', 'mo:9', 'mo:10']);
  assert.ok(E.extractElec({ ...rec('corr'), files: ['wfn.h5'] }).abinit, 'korelasyonlu yöntemde yüzeyler açık');
});

test('harici girdi: MP2, CCSD, CCSD(T) iki yönde; yazılamayanlar bildirilir', () => {
  for (const [route, method] of [['# MP2/cc-pVDZ Opt', 'mp2'], ['#p UCCSD/cc-pVTZ', 'ccsd'], ['# CCSD(T)/aug-cc-pVTZ', 'ccsd(t)']]) {
    const r = RM.routeToModel(route);
    assert.equal(r.patch.method, method, route);
    assert.deepEqual(r.unsupported, [], route);
  }
  assert.equal(RM.routeToModel('#p UCCSD/cc-pVTZ').patch.ref, 'u');
  const w = (o) => RM.modelToRoute(model(o));
  assert.match(w({ ...CC, basis: 'cc-pvtz' }).route, /CCSD\(T\)\/cc-pVTZ/);
  assert.match(w({ method: 'mp2', basis: 'cc-pvdz', corrFc: 'none' }).route, /MP2\(Full\)\/cc-pVDZ/i);
  assert.ok(w({ method: 'scs-mp2', basis: 'cc-pvdz' }).unsupported.length);
  assert.ok(w({ method: 'hf', basis: 'cc-pvdz', jobType: 'casscf' }).unsupported.length);
  assert.equal(RM.routeToModel(w({ ...CC, basis: 'cc-pvtz' }).route).patch.method, 'ccsd(t)');
});
