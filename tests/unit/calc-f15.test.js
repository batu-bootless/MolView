'use strict';
// Çift melezler, optik dönme, spin–yörünge eşleşmesi, başlangıç Hessian'ı ve harici girdi dosyasının ileri iş türleri
const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.M3D = globalThis.M3D || {};
for (const f of ['basis-table', 'isotopes', 'solvents']) require(`../../js/data/${f}.js`);
for (const f of ['qm-units', 'calc-data', 'calc-setup', 'calc-paths', 'calc-corr', 'calc-magnetic', 'calc-excited', 'calc-elec', 'calc-results', 'calc-refs']) require(`../../js/${f}.js`);
const RM = require('../../js/qm-io/route-map.js');
const Gjf = require('../../js/qm-io/gjf.js');
const { CalcSetup: S, CalcExcited: X, CalcElec: E, CalcResults: R, CalcRefs: RF } = globalThis.M3D;

const WATER = { atoms: [['O', 0, 0, 0.119], ['H', 0, 0.763, -0.477], ['H', 0, -0.763, -0.477]], charge: 0, mult: 1, title: 'su' };
const model = (o) => ({ ...S.defaultModel(), ...o });
const DFT = { method: 'dft', xc: 'b3lyp', disp: 'none', basis: 'cc-pvdz' };
const codes = (m, mol = WATER) => S.validate(m, mol).errors.map((e) => e.msg);
const opts = (m, i = 0) => S.buildSpec(m, WATER).steps[i].options;

test('çift melez: düzey, dispersiyon kuralları, kuvvet isteyen iş reddedilir', () => {
  const m = model({ jobType: 'sp', method: 'b2plyp', disp: 'd3bj', basis: 'def2-tzvp' });
  assert.deepEqual(codes(m), []);
  const lv = S.levelOf(m);
  assert.equal(lv.method, 'b2plyp');
  assert.equal(lv.disp, 'd3bj');
  assert.match(S.methodLabel(m), /B2PLYP.*D3\(BJ\).*def2-TZVP/i);
  assert.ok(codes(model({ ...m, method: 'dsd-pbep86', disp: 'none' })).some((t) => /dispersiyon/.test(t)), 'katsayıları dispersiyonla uydurulmuş');
  assert.ok(codes(model({ ...m, jobType: 'opt' })).some((t) => /kuvvet/.test(t)));
  assert.equal(S.applyTemplate(S.defaultModel(), { setup: { method: 'revdsd-pbep86', disp: 'd3bj' } }).disp, 'd4', 'izinsiz dispersiyon düzeltilir');
});

test('dalga boyu listesi: virgül ondalık ya da ayırıcı olabilir', () => {
  const S = require('../../js/calc-setup.js');
  assert.deepEqual(S.parseWavelengths('589,3 578 546,1').list, [589.3, 578, 546.1]);
  assert.deepEqual(S.parseWavelengths('589,578; 400.5').list, [589, 578, 400.5]);
  assert.equal(S.parseWavelengths('abc').errors.length, 1);
});

test('optik dönme: seçenekler, dalga boyları, meta-GGA reddi, tablo ve özet', () => {
  const m = model({ ...DFT, basis: 'aug-cc-pvdz', jobType: 'polar', polarRot: true, polarRotWaves: '589.3 365' });
  assert.deepEqual(codes(m), []);
  assert.deepEqual([opts(m).optrot, opts(m).or_wavelengths_nm], [true, [589.3, 365]]);
  assert.equal(opts(model({ ...m, polarRotWaves: '' })).or_wavelengths_nm, undefined, 'boşsa sürücünün çizgileri');
  assert.ok(codes(model({ ...m, xc: 'm06-2x' })).some((t) => /meta-GGA/.test(t)));
  assert.ok(codes(model({ ...m, polarRotWaves: '5' })).length);
  const o = { lines: [{ wavelength_nm: 365, beta_au: 1, specific: -40, molar: -23 }, { wavelength_nm: 589.3, beta_au: 0.5, specific: -12.3, molar: -7 }, { wavelength_nm: 400, specific: NaN }] };
  assert.deepEqual(E.optrotLines(o).map((r) => r.wavelength_nm), [589.3, 365]);
  assert.equal(E.optrotCSV(o).split('\n')[1], '589.3;-12.3;-7;0.5');
  const rec = { result: { steps: [{ type: 'polar', ok: true, energy: { total_Eh: -1 }, polarizability: { alpha: { iso_au: 5, aniso_au: 0, tensor_au: [[5, 0, 0], [0, 5, 0], [0, 0, 5]] }, optrot: o } }] }, job: {}, state: {} };
  assert.ok(R.extractSummary(rec).some((r) => r.key === 'optrot' && r.value === -12.3 && /589,3/.test(r.label)));
});

test('spin–yörünge eşleşmesi: seçenek yalnız TDA durumlarıyla, kapalı kabukta', () => {
  const m = model({ ...DFT, jobType: 'td', tdSoc: true, tdKind: 'tda' });
  assert.deepEqual(codes(m), []);
  assert.equal(opts(m).soc, true);
  assert.ok(codes(model({ ...m, tdKind: 'tddft' })).some((t) => /TDA/.test(t)));
  assert.ok(codes(model({ ...m, mult: 3 }), { ...WATER, mult: 3 }).some((t) => /kapalı kabuk/.test(t)));
  const soc = { pairs: [{ a: 'S0', b: 'T1', soc_cm: 62.9, ms_cm: [44.5, 0, 44.5] }, { a: 'S1', b: 'T1', soc_cm: 0.001, ms_cm: [0, 0, 0] }] };
  assert.equal(X.socPairs(soc).length, 1);
  assert.equal(X.socCSV(soc).split('\n')[1], 'S0;T1;62.9;44.5;0;44.5');
  const f = (v, d) => v.toFixed(d).replace('.', ',');
  assert.deepEqual([0.0287, 3.2e-7, 2.5, 5e6, 0].map((s) => X.lifetime(s, f)), ['28,70 ms', '320 ns', '2,50 s', '5,0e+6 s', '—']);
});

test('başlangıç Hessian\'ı: seçenekler ve önceki hesaptan alma', () => {
  assert.equal(opts(model({ ...DFT, jobType: 'opt' })).opt_hessian, undefined);
  assert.equal(opts(model({ ...DFT, jobType: 'opt', optHessian: 'first' })).opt_hessian, 'first');
  const each = opts(model({ ...DFT, jobType: 'opt', optHessian: 'each', optHessianEvery: 4 }));
  assert.deepEqual([each.opt_hessian, each.opt_hessian_every], ['each', 4]);
  const prev = model({ ...DFT, jobType: 'opt', optHessian: 'previous' });
  assert.ok(codes(prev).some((t) => /frekans hesabı seçin/.test(t)));
  assert.equal(S.buildSpec(prev, WATER).hessianFrom, undefined);
  prev.hessFrom = { id: 'c-20260101-0001', formula: 'H2O' };
  assert.deepEqual(codes(prev), []);
  assert.equal(S.buildSpec(prev, WATER).hessianFrom, 'c-20260101-0001');
  assert.ok(codes(model({ ...prev, hessFrom: { id: 'c-20260101-0001', formula: 'CH4' } })).some((t) => /başka bir molekül/.test(t)));
  // İlk tahmin: bitmiş hesabın orbitalleri startFrom ile kopyalanır; taban kullanmayan yöntemde etkisizdir
  const g = model({ ...DFT, jobType: 'sp', guess: 'read' });
  assert.ok(codes(g).some((t) => /bitmiş bir hesap seçin/.test(t)));
  g.guessFrom = { id: 'c-20260101-0002', formula: 'H2O' };
  assert.deepEqual([codes(g), S.buildSpec(g, WATER).startFrom, S.levelOf(g).guess], [[], 'c-20260101-0002', 'read']);
  assert.equal(S.buildSpec(model({ ...g, method: 'gfn2' }), WATER).startFrom, undefined);
  assert.equal(S.levelOf(model({ ...g, jobType: 'casscf', method: 'hf' })).guess, 'auto');
  const ts = model({ ...DFT, jobType: 'ts', tsHessian: 'previous', hessFrom: { id: 'c-20260101-0001', formula: 'H2O' } });
  assert.equal(S.buildSpec(ts, WATER).hessianFrom, 'c-20260101-0001');
  assert.equal(S.buildSpec(model({ ...prev, jobType: 'sp' }), WATER).hessianFrom, undefined);
});

test('kaynakça: çift melez, optik dönme ve spin–yörünge kaynakları', () => {
  const key = (job) => JSON.stringify(RF.forJob(job));
  const lv = { method: 'b2plyp', basis: 'def2-tzvp', disp: 'd3bj' };
  assert.match(key({ steps: [{ type: 'sp', level: lv }] }), /b2plyp/i);
  assert.match(key({ steps: [{ type: 'polar', level: { method: 'dft', xc: 'b3lyp', basis: 'aug-cc-pvdz' }, options: { optrot: true } }] }), /orgiao/);
  assert.match(key({ steps: [{ type: 'td', level: { method: 'dft', xc: 'b3lyp', basis: 'aug-cc-pvdz' }, options: { soc: true } }] }), /somf/);
});

test('anahtar kelimeler: ileri iş türleri kuruluma alınır', () => {
  const p = (r) => { const m = RM.routeToModel(r); assert.deepEqual(m.unsupported, [], r); return m.patch; };
  const L = '# B3LYP/6-31G(d) ';
  const pick = (o, ks) => ks.map((k) => o[k]);
  assert.deepEqual(pick(p(`${L}Opt=(TS,CalcAll,NoEigenTest) Freq`), ['jobType', 'tsHessian']), ['ts', 'each']);
  assert.deepEqual(pick(p(`${L}Opt=(CalcFC,Tight)`), ['jobType', 'optHessian', 'convergence']), ['opt', 'first', 'tight']);
  assert.deepEqual(pick(p(`${L}Opt=RecalcFC=5 Freq`), ['jobType', 'optHessian', 'optHessianEvery']), ['optfreq', 'each', 5]);
  assert.deepEqual(pick(p(`${L}IRC=(CalcFC,MaxPoints=20,StepSize=5,Forward)`), ['jobType', 'ircMaxpoints', 'ircStep', 'ircDirection']), ['irc', 20, 0.05, 'forward']);
  assert.deepEqual(pick(p(`${L}TD=(NStates=8,50-50)`), ['jobType', 'tdKind', 'tdStates', 'tdSpin']), ['td', 'tddft', 8, 'both']);
  assert.deepEqual(pick(p(`${L}TDA=(NStates=6,Root=2) Opt`), ['jobType', 'tdKind', 'tdTarget', 'tdOptRoot']), ['td', 'tda', 'opt', 2]);
  assert.equal(p('# HF/6-31G(d)').disp, 'none', 'dosyada yazmayan dispersiyon eklenmez');
  assert.deepEqual(pick(p('# CIS(NStates=5)/6-31G(d)'), ['jobType', 'method', 'tdKind', 'tdStates']), ['td', 'hf', 'tda', 5]);
  assert.deepEqual(pick(p('# EOM-CCSD(NStates=4)/cc-pVDZ'), ['jobType', 'method', 'tdKind', 'basis']), ['td', 'hf', 'eom-ccsd', 'cc-pvdz']);
  assert.deepEqual(pick(p('# CASSCF(8,6)/cc-pVDZ'), ['jobType', 'casNel', 'casNcas', 'casPt2']), ['casscf', 8, 6, false]);
  assert.deepEqual(pick(p(`${L}NMR=(GIAO,SpinSpin)`), ['jobType', 'nmrJ']), ['nmr', 'all']);
  assert.deepEqual(pick(p(`${L}NMR`), ['jobType', 'nmrJ']), ['nmr', 'none']);
  assert.equal(p(`${L}Freq=Anharmonic`).jobType, 'vpt2');
  assert.deepEqual(pick(p(`${L}Freq=VCD`), ['jobType', 'vcd']), ['freq', true]);
  assert.deepEqual(pick(p(`${L}Freq=FCHT`), ['jobType', 'vbHt']), ['vibronic', true]);
  assert.deepEqual(pick(p('# B2PLYPD3/def2TZVP'), ['method', 'disp', 'basis']), ['b2plyp', 'd3bj', 'def2-tzvp']);
  assert.equal(p(`${L}Counterpoise=2`).jobType, 'bsse');
  assert.ok(RM.routeToModel(`${L}Freq=ROA`).unsupported.length);
});

test('girdi dosyası: kısıt, tarama, iki uçlu arama, parçalar, nokta yük, temel set ve frekans bölümleri', () => {
  const HOOH = 'O 0.0 0.7 0.0\nO 0.0 -0.7 0.0\nH 0.9 0.9 0.3\nH -0.9 -0.9 0.3';
  const read = (route, body) => { const j = Gjf.parse(`# B3LYP/6-31G(d) ${route}\n\nT\n\n${body}\n\n`).jobs[0]; return { ...j, un: j.model.unsupported, st: j.structure, p: j.model.patch }; };
  let j = read('Opt=ModRedundant', `0 1\n${HOOH}\n\nB 1 2 F\nX 3 F\nD 3 1 2 4 90.0 F`);
  assert.deepEqual(j.un, []);
  assert.deepEqual(j.st.constraints, [{ type: 'distance', atoms: [0, 1], value: null }, { type: 'atom', atoms: [2], value: null }, { type: 'dihedral', atoms: [2, 0, 1, 3], value: 90 }]);
  j = read('Opt=ModRedundant', `0 1\n${HOOH}\n\nB 1 2 S 5 0.1`);
  assert.deepEqual([j.p.jobType, j.p.scanMode, j.st.scanCoords], ['scan', 'relaxed', [{ type: 'distance', atoms: [0, 1], start: null, end: 1.9, points: 6 }]]);
  j = read('Scan', '0 1\nO\nH 1 r\nH 1 0.96 2 a\n\nr 0.8 4 0.1\na 104.5');
  assert.deepEqual([j.un, j.p.jobType, j.p.scanMode, j.st.scanCoords], [[], 'scan', 'rigid', [{ type: 'distance', atoms: [1, 0], start: null, end: 1.2, points: 5 }]]);
  j = read('Opt=QST3', '0 1\nH 0 0 1.6\nC 0 0 0\nN 0 0 -1.15\n\nürün\n\n0 1\nH 0 0 -2.15\nC 0 0 0\nN 0 0 -1.15\n\ntahmin\n\n0 1\nH 1.2 0 -0.5\nC 0 0 0\nN 0 0 -1.15');
  assert.deepEqual([j.un, j.p.jobType, j.st.nebProduct.title, j.st.nebProduct.atoms[0], j.st.nebGuess.atoms.length], [[], 'neb', 'ürün', ['H', 0, 0, -2.15], 3]);
  j = read('Counterpoise=2', '0 1 0 1 0 1\nHe(Fragment=1) 0 0 0\nHe(Fragment=2) 0 0 3');
  assert.deepEqual([j.un, j.p.jobType, j.st.frags.map((f) => [f.atoms, f.charge, f.mult])], [[], 'bsse', [['1', 0, 1], ['2', 0, 1]]]);
  j = read('Charge', '0 1\nHe 0 0 0\n\n0.0 0.0 3.0 1.0\n0.0 0.0 -3.0 -1.0');
  assert.deepEqual([j.un, j.st.points], [[], '0.0 0.0 3.0 1.0\n0.0 0.0 -3.0 -1.0']);
  j = read('Polar=OptRot CPHF=RdFreq', `0 1\n${HOOH}\n\n589.3nm 0.1`);
  assert.deepEqual([j.p.jobType, j.p.polarRot, j.p.polarRotWaves], ['polar', true, '589.3 455.63']);
  j = read('SCRF=(PCM,Solvent=Water,Read)', '0 1\nHe 0 0 0\n\nEps=12.5');
  assert.equal(j.p.solvent.eps, 12.5);
  const gen = (s) => { const g = Gjf.parse(`# B3LYP/Gen\n\nT\n\n0 1\nHe 0 0 0\n\n${s}\n\n`).jobs[0]; return g; };
  let g = gen('He 0\nS 2 1.0\n 6.36242139 0.15432897\n 0.31364979 0.44463454\n****');
  assert.deepEqual(g.model.unsupported, []);
  assert.match(g.structure.basisText, /6\.36242139/);
  g = gen('He 0\n6-31G(d,p)\n****');
  assert.deepEqual([g.model.unsupported, g.model.patch.basis], [[], '6-31g(d,p)']);
});

test('girdi yazma: ileri iş türleri yazılıp geri okunur; karşılığı olmayan bildirilir', () => {
  const HOOH = [['O', 0, 0.7, 0], ['O', 0, -0.7, 0], ['H', 0.9, 0.9, 0.3], ['H', -0.9, -0.9, 0.3]];
  const trip = (o) => { const w = Gjf.write({ model: model({ ...DFT, ...o }), atoms: HOOH }); assert.deepEqual(w.unsupported, [], w.route); return { w, j: Gjf.parse(w.text).jobs[0] }; };
  let r = trip({ jobType: 'ts', tsHessian: 'each' });
  assert.deepEqual([r.j.model.patch.jobType, r.j.model.patch.tsHessian], ['ts', 'each']);
  r = trip({ jobType: 'opt', optHessian: 'first', constraints: [{ type: 'distance', atoms: [0, 1], value: 1.5 }, { type: 'atom', atoms: [2, 3], value: null }] });
  assert.match(r.w.route, /Opt=\(CalcFC,ModRedundant\)/);
  assert.deepEqual(r.j.structure.constraints.map((c) => [c.type, c.atoms, c.value]), [['distance', [0, 1], 1.5], ['atom', [2], null], ['atom', [3], null]]);
  r = trip({ jobType: 'scan', scanMode: 'relaxed', scanCoords: [{ type: 'distance', atoms: [0, 1], start: null, end: 2.4, points: 6 }] });
  assert.match(r.w.text, /B 1 2 1\.4000 S 5 0\.200000/);
  assert.deepEqual([r.j.model.patch.jobType, r.j.structure.scanCoords[0].end, r.j.structure.scanCoords[0].points], ['scan', 2.4, 6]);
  r = trip({ jobType: 'td', tdKind: 'tda', tdStates: 7, tdSpin: 'both', tdTarget: 'opt', tdOptRoot: 2 });
  assert.deepEqual(['jobType', 'tdKind', 'tdStates', 'tdSpin', 'tdTarget', 'tdOptRoot'].map((k) => r.j.model.patch[k]), ['td', 'tda', 7, 'both', 'opt', 2]);
  r = trip({ jobType: 'irc', ircDirection: 'backward', ircStep: 0.05, ircMaxpoints: 30 });
  assert.deepEqual(['jobType', 'ircDirection', 'ircStep', 'ircMaxpoints'].map((k) => r.j.model.patch[k]), ['irc', 'backward', 0.05, 30]);
  assert.equal(trip({ jobType: 'nmr', nmrJ: 'all' }).j.model.patch.nmrJ, 'all');
  assert.equal(trip({ jobType: 'vpt2' }).j.model.patch.jobType, 'vpt2');
  r = trip({ jobType: 'polar', polarRot: true, polarRotWaves: '589.3 365' });
  assert.deepEqual([r.j.model.patch.polarRot, r.j.model.patch.polarRotWaves], [true, '589.3 365']);
  assert.match(RM.modelToRoute(model({ method: 'b2plyp', disp: 'd3bj', basis: 'def2-tzvp', jobType: 'sp' })).route, /B2PLYPD3\/Def2TZVP/i);
  assert.ok(RM.modelToRoute(model({ ...DFT, jobType: 'td', tdSoc: true })).unsupported.length);
});
