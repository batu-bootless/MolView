'use strict';
/* NMR ve EPR (js/calc-magnetic.js): iş tanımına giden seçenekler, doğrulama, maliyet, şablon süzme, kayma, spin
 * sistemi, deneysel spektrum okuma, CSV ve özet satırı. */
const test = require('node:test');
const assert = require('node:assert/strict');

require('../../js/data/basis-table.js');
require('../../js/data/isotopes.js');
require('../../js/qm-units.js');
require('../../js/thermo.js');
require('../../js/spectrum.js');
require('../../js/calc-data.js');
require('../../js/calc-paths.js');
require('../../js/calc-excited.js');
const M = require('../../js/calc-magnetic.js');
const S = require('../../js/calc-setup.js');
const D = require('../../js/calc-data.js');
const { validateJob } = require('../../electron/qm/jobs');

const WATER = { atoms: [['O', 0, 0, 0.117], ['H', 0, 0.757, -0.467], ['H', 0, -0.757, -0.467]], charge: 0, mult: 1, title: 'Su' };
const model = (o) => ({ ...S.defaultModel(), method: 'dft', xc: 'b3lyp', disp: 'none', basis: 'pcsseg-1', jobType: 'nmr', ...o });
const msgs = (v) => v.errors.map((e) => e.msg).join(' | ');
const wmsgs = (v) => v.warnings.map((e) => e.msg).join(' | ');
const REC = {
  result: { steps: [{ type: 'nmr', method_label: 'B3LYP/pcSseg-1', atoms: WATER.atoms, warnings: [],
    nmr: { kind: 'giao', shieldings: [
      { atom: 0, el: 'O', iso: 330, aniso: 40, principal: [310, 325, 355], dia: 415, para: -85 },
      { atom: 1, el: 'H', iso: 31, aniso: 20, principal: [22, 28, 43], dia: 30, para: 1 },
      { atom: 2, el: 'H', iso: 31, aniso: 20, principal: [22, 28, 43], dia: 30, para: 1 }],
    refs: { H: { sigma: 31.7, delta: 0, compound: 'Si(CH₃)₄', scale: 'TMS', source: 'table' }, O: { sigma: 325, delta: -36.1, compound: 'H₂O (gaz)', scale: 'H₂O (sıvı)', source: 'table' } },
    couplings: [{ i: 1, j: 2, nbonds: 2, J_Hz: -7.2, K_SI: -0.6, parts_Hz: { fc: -8, sd: 0.3, pso: 7, dso: -6.5 } }] } }] },
};

test('iş tanımı: NMR ve EPR adımları', () => {
  const job = S.buildSpec(model({ nmrJ: 'HF', nmrChi: true }), WATER);
  const step = job.steps[0];
  assert.equal(step.type, 'nmr');
  assert.deepEqual(step.options.j_elements, ['H', 'F', 'P']);
  assert.equal(step.options.j, true);
  assert.equal(step.options.j_mode, 'full');
  assert.equal(step.options.chi, true);
  assert.equal(step.options.nics, undefined);
  assert.doesNotThrow(() => validateJob(job));
  const none = S.buildSpec(model({ nmrJ: 'none' }), WATER).steps[0].options;
  assert.equal(none.j, undefined);
  const e = S.buildSpec(model({ jobType: 'epr', charge: 1, mult: 2, basis: 'iglo-iii', eprA: false }), WATER).steps[0];
  assert.equal(e.type, 'epr');
  assert.deepEqual([e.options.g, e.options.hfc, e.options.efg], [true, false, undefined]);
  assert.equal(M.stepOptions(model({ mult: 2 }), 'nmr').j, undefined, 'açık kabukta J istenmez');
  assert.deepEqual(M.stepOptions(model(), 'sp'), {});
});

test('doğrulama: desteklenmeyen düzeyler ve temel set uyarıları', () => {
  assert.deepEqual(M.validate(model(), WATER).errors, []);
  assert.match(msgs(M.validate(model({ xc: 'r2scan' }), WATER)), /meta-GGA ya da VV10/);
  assert.match(msgs(M.validate(model({ xc: 'wb97x-v' }), WATER)), /VV10/);
  assert.match(msgs(M.validate(model({ solvent: { model: 'ddcosmo', name: 'water' } }), WATER)), /ddCOSMO/);
  assert.match(msgs(M.validate(model({ field: '0,0,0.001' }), WATER)), /dış elektrik alanı/);
  assert.match(msgs(M.validate(model({ ref: 'ro' }), WATER)), /RO referansta/);
  assert.match(msgs(S.validate(model({ method: 'gfn2' }), WATER)), /NMR yalnız HF ve DFT ile yapılır/);
  assert.match(wmsgs(M.validate(model({ basis: 'def2-svp' }), WATER)), /esnek temel set/);
  assert.match(wmsgs(M.validate(model({ nmrChi: true, solvent: { model: 'smd', name: 'water' } }), WATER)), /duygunluk yalnız gaz/);
  const many = { atoms: Array.from({ length: 42 }, (_, i) => ['H', i * 2, 0, 0]) };
  assert.match(msgs(M.validate(model(), many)), /en çok 40 çekirdek içindir \(42 seçili\)/);
  assert.match(msgs(M.validate(model({ jobType: 'epr' }), WATER)), /çiftleşmemiş elektron/);
  const epr = (o) => M.validate(model({ jobType: 'epr', mult: 2, charge: 1, ...o }), WATER);
  assert.deepEqual(epr({ basis: 'iglo-iii' }), { errors: [], warnings: [] });
  assert.match(wmsgs(epr({ basis: 'def2-svp' })), /çekirdekteki yoğunluğa duyarlıdır/);
  assert.match(msgs(epr({ eprG: false, eprA: false })), /en az birini seçin/);
  assert.match(msgs(M.validate(model({ jobType: 'epr', mult: 2, basis: 'def2-svp' }), { atoms: [['I', 0, 0, 0]] })), /tüm elektronlu/);
  assert.match(wmsgs(epr({ mult: 3, charge: 0, basis: 'iglo-iii' })), /sıfır alan yarılması/);
  // Yeni temel setler tabloda ve elementleri denetleniyor
  for (const b of ['pcj-1', 'iglo-iii', 'aug-cc-pvtz-j']) assert.ok(D.BASIS[b] && D.basisFunctions(b, ['C', 'H']) > 0, b);
  assert.deepEqual(D.basisMissing('iglo-iii', ['C', 'Br']), ['Br']);
});

test('maliyet: J eşleşmesi pahalı, yalnız değme ucuz', () => {
  const c = (o) => M.cost(model(o), 3, { sp: 10 }, WATER);
  assert.ok(c({ nmrJ: 'H' }) > c({ nmrJ: 'H', nmrJMode: 'fc' }));
  assert.ok(c({ nmrJ: 'H', nmrJMode: 'fc' }) > c({ nmrJ: 'none' }));
  assert.equal(M.cost(model({ jobType: 'sp' }), 3, { sp: 10 }, WATER), 0);
  assert.ok(S.estimate(model(), WATER).seconds > S.estimate(model({ jobType: 'sp' }), WATER).seconds);
});

test('şablon: ayarlar saklanır, bozuk değerler atılır', () => {
  const t = S.cleanUserTemplate({ id: 'u-1', name: 'NMR', setup: { jobType: 'nmr', method: 'hf', nmrJ: 'all', nmrJMode: 'x', nmrNics: true, nmrChi: 'evet', eprA: false } });
  assert.equal(t.setup.nmrJ, 'all');
  assert.equal(t.setup.nmrNics, true);
  assert.equal(t.setup.eprA, false);
  assert.equal(t.setup.nmrJMode, undefined);
  assert.equal(t.setup.nmrChi, undefined);
  const m = S.applyTemplate(model({ nmrNics: true }), D.TEMPLATES.find((x) => x.id === 'nmr-hc'));
  assert.equal(m.nmrNics, false, 'şablonda olmayan ayar varsayılana döner');
  assert.equal(m.basis, 'pcsseg-1');
});

test('kayma: δ = σ_ref − σ + δ_ref; kullanıcı referansı öncelikli', () => {
  const xd = M.extract(REC);
  assert.equal(xd.kind, 'nmr');
  assert.ok(Math.abs(M.shifts(xd.nmr, 'H').get(1) - 0.7) < 1e-9);
  assert.ok(Math.abs(M.shifts(xd.nmr, 'O').get(0) + 41.1) < 1e-9);
  assert.ok(Math.abs(M.shifts(xd.nmr, 'H', { H: 32 }).get(1) - 1) < 1e-9);
  assert.equal(M.extract({ result: { steps: [{ type: 'sp' }] } }), null);
  assert.equal(M.extract({ events: [] }), null);
  const { sys, absolute } = M.systemOf(xd, 'H', { exchange: 'normal' });
  assert.equal(absolute, false);
  assert.equal(sys.groups.length, 2);
  const noRef = { ...xd, nmr: { ...xd.nmr, refs: {} } };
  assert.equal(M.systemOf(noRef, 'H', { exchange: 'normal' }).absolute, true);
  assert.equal(M.summaryLine(xd), '¹H δ 0,70 ppm'.replace('0,70', require('../../js/qm-units.js').fmt(0.7, 2)));
});

test('ölçek: yayımlanmış doğrusal ölçekleme yalnız eşleşen düzeyde, NH₃ ölçeği yalnız ¹⁵N için', () => {
  const n = (key) => ({ ...M.extract(REC).nmr, level_key: key });
  assert.deepEqual(M.scalesOf(n('b3lyp/pcsseg-1'), 'H').map((x) => x.key), ['']);
  assert.deepEqual(M.scalesOf(n('b3lyp/def2-tzvp|smd|chloroform|'), 'H').map((x) => x.key), ['', 'scaled']);
  assert.deepEqual(M.scalesOf(n('b3lyp/def2-tzvp|smd|chloroform|'), 'O').map((x) => x.key), ['']);
  // δ = (31 − 31,9475) / −1,0774
  assert.ok(Math.abs(M.shifts(n('b3lyp/def2-tzvp|smd|chloroform|'), 'H', { H: 'scaled' }).get(1) - 0.879432) < 1e-5);
  assert.ok(Math.abs(M.shifts(n('b3lyp/pcsseg-1'), 'H', { H: 'scaled' }).get(1) - 0.7) < 1e-9, 'eşleşmeyen düzeyde TMS referansına döner');
  for (const [k, v] of Object.entries(M.SCALING)) {
    assert.ok(v.H[0] < -1 && v.H[0] > -1.12 && v.H[1] > 31 && v.H[1] < 33, k);
    assert.ok(v.C[0] < -1 && v.C[0] > -1.1 && v.C[1] > 175 && v.C[1] < 195 && /20\d\d/.test(v.cite), k);
  }
  const N = { shieldings: [{ atom: 0, el: 'N', iso: 260 }], refs: { N: { sigma: -150, delta: 0, compound: 'CH₃NO₂', scale: 'CH₃NO₂', source: 'table' } } };
  assert.deepEqual(M.scalesOf(N, 'N').map((x) => x.key), ['', 'nh3']);
  assert.equal(M.shifts(N, 'N').get(0), -410);
  assert.ok(Math.abs(M.shifts(N, 'N', { N: 'nh3' }).get(0) + 29.6) < 1e-9);
});

test('CSV: kayma, J ve EPR tabloları', () => {
  const csv = M.nmrCSV(M.extract(REC), {});
  assert.match(csv, /^atom,element,delta_ppm/);
  assert.match(csv, /\nH2,H3,2,-7\.2,-8,0\.3,7,-6\.5,-0\.6\n/);
  const e = M.eprCSV({ epr: { S: 0.5, g: { principal: [2.001, 2.002, 2.003], iso: 2.002 }, hfc: [{ atom: 0, el: 'N', isotope: 14, iso_MHz: 40, principal_MHz: [30, 35, 55], fc_MHz: 39, orb_iso_MHz: 1 }] } });
  assert.match(e, /2\.001,2\.002,2\.003,2\.002/);
  assert.match(e, /\n1,N,14,40,30,35,55,39,1\n/);
});

test('deneysel spektrum: ppm CSV, Hz eksenli JCAMP ve gauss → mT', () => {
  const p = M.readExperiment('ppm,siddet\n1.0,0\n1.2,5\n1.4,0\n1.6,1\n', 'deney.csv', 'ppm');
  assert.deepEqual(p.y.map((v) => +v.toFixed(2)), [0, 1, 0, 0.2]);
  assert.equal(p.x[1], 1.2);
  const jdx = (extra) => `##TITLE=deney\n##JCAMP-DX=5.00\n##DATA TYPE=NMR SPECTRUM\n${extra}##XUNITS=HZ\n##YUNITS=ARBITRARY UNITS\n##XFACTOR=1\n##YFACTOR=1\n##FIRSTX=400\n##LASTX=1600\n##NPOINTS=4\n##XYDATA=(X++(Y..Y))\n400 0 10 5 0\n##END=\n`;
  const h = M.readExperiment(jdx('##.OBSERVE FREQUENCY=400\n'), 'a.jdx', 'ppm');
  assert.ok(Math.abs(Math.min(...h.x) - 1) < 1e-6 && Math.abs(Math.max(...h.x) - 4) < 1e-6, JSON.stringify(h.x));
  assert.throws(() => M.readExperiment(jdx(''), 'a.jdx', 'ppm'), /gözlem frekansı yok/);
  const e = M.readExperiment('x,y\n3300,0\n3350,1\n3400,-1\n', 'epr.csv', 'mT');
  assert.equal(e.x[1], 335);
});
