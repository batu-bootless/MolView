'use strict';
/*
 * Uyarılmış durumlar (js/calc-excited.js): durum listesi okuma, iş tanımına giden seçenekler (calc-setup buildSpec ile),
 * doğrulama, maliyet, şablon süzme, sonuçtan ve canlı olaylardan veri, UV-Vis ve ECD spektrum formülleri.
 */
const test = require('node:test');
const assert = require('node:assert/strict');

require('../../js/data/basis-table.js');
require('../../js/data/isotopes.js');
require('../../js/qm-units.js');
require('../../js/thermo.js');
require('../../js/spectrum.js');
require('../../js/calc-data.js');
require('../../js/calc-paths.js');
const X = require('../../js/calc-excited.js');
const S = require('../../js/calc-setup.js');
const { validateJob } = require('../../electron/qm/jobs');

const CH2O = { atoms: [['C', 0, 0, -0.53], ['O', 0, 0, 0.68], ['H', 0, 0.94, -1.12], ['H', 0, -0.94, -1.12]], charge: 0, mult: 1, title: 'Formaldehit' };
const model = (o) => ({ ...S.defaultModel(), method: 'dft', xc: 'cam-b3lyp', basis: 'def2-svp', jobType: 'td', ...o });
const msgs = (v) => v.errors.map((e) => e.msg).join(' | ');
const wmsgs = (v) => v.warnings.map((e) => e.msg).join(' | ');

test('parseStates: liste, yinelenen, aralık ve hatalar', () => {
  assert.deepEqual(X.parseStates('1 2, 4;2').list, [1, 2, 4]);
  assert.deepEqual(X.parseStates('').list, []);
  assert.match(X.parseStates('1 x').error, /Geçersiz durum numarası: x/);
  assert.match(X.parseStates('12', 1, 10).error, /12\. durum yok \(1–10\)/);
  assert.deepEqual(X.parseStates('0 1', 0, 5).list, [0, 1]);
});

test('stepOptions ve buildSpec: dikey, iyileştirme, kesişim, korelasyonlu', () => {
  assert.deepEqual(X.stepOptions({}, 'sp'), {});
  let o = X.stepOptions(model({ tdStates: 8, tdSpin: 'both', tdNto: 3, tdDensity: '1 2' }), 'td');
  assert.deepEqual(o, { kind: 'auto', nstates: 8, spin: 'both', nto_states: 3, density_states: [1, 2], cube_grid: 'medium' });
  o = X.stepOptions(model({ tdStates: 4, tdNto: 9 }), 'td');
  assert.equal(o.nto_states, 4, 'NTO durum sayısını aşamaz');
  o = X.stepOptions(model({ tdKind: 'tda', tdTarget: 'opt', tdOptRoot: 2, maxcycles: 80 }), 'td');
  assert.equal(o.opt_root, 2);
  assert.equal(o.maxcycles, 80);
  assert.equal(o.convergence, 'normal');
  o = X.stepOptions(model({ tdTarget: 'meci', tdMeci: '2 1' }), 'td');
  assert.deepEqual(o.meci, [1, 2]);
  o = X.stepOptions(model({ method: 'hf', tdKind: 'eom-ccsd', tdStates: 30, tdNto: 5, tdDensity: '1' }), 'td');
  assert.deepEqual(o, { kind: 'eom-ccsd', nstates: 10, spin: 'singlet' }, 'korelasyonlu yöntemde küp ve NTO yok, en çok 10 durum');

  const sp = S.buildSpec(model({ tdStates: 6, tdNto: 2 }), CH2O);
  const td = sp.steps.find((s) => s.type === 'td');
  assert.ok(td, 'td adımı');
  assert.equal(td.options.nstates, 6);
  assert.equal(td.options.nto_states, 2);
  validateJob(sp);
});

test('validate: durum sayısı, yöntem ve hedef kısıtları', () => {
  let v = S.validate(model({ tdStates: 0 }), CH2O);
  assert.match(msgs(v), /Durum sayısı 1–50 olmalı/);
  v = S.validate(model({ tdKind: 'eom-ccsd', tdStates: 5 }), CH2O);
  assert.match(msgs(v), /EOM-CCSD Hartree–Fock referansı gerektirir/);
  v = S.validate(model({ method: 'hf', tdKind: 'eom-ccsd', tdStates: 12 }), CH2O);
  assert.match(msgs(v), /Durum sayısı 1–10 olmalı/);
  v = S.validate(model({ method: 'hf', tdKind: 'adc2', tdSpin: 'triplet', tdStates: 3 }), CH2O);
  assert.match(msgs(v), /ADC ile üçlü durumlar/);
  v = S.validate(model({ tdTarget: 'opt', tdOptRoot: 5, tdStates: 3 }), CH2O);
  assert.match(msgs(v), /İyileştirilecek durum 1–3 olmalı/);
  v = S.validate(model({ tdTarget: 'opt', solvent: { model: 'smd', name: 'water' } }), CH2O);
  assert.match(msgs(v), /Çözücüde uyarılmış durum iyileştirmesi yok/);
  v = S.validate(model({ tdTarget: 'meci', tdMeci: '1' }), CH2O);
  assert.match(msgs(v), /iki farklı durum/);
  v = S.validate(model({ tdDensity: '1 99', tdStates: 5 }), CH2O);
  assert.match(msgs(v), /Yoğunluk küpleri: 99\. durum yok/);
  v = S.validate(model({ xc: 'b3lyp' }), CH2O);
  assert.match(wmsgs(v), /aralık ayrımlı fonksiyonel/);
  v = S.validate(model({ tdStates: 10 }), CH2O);
  assert.equal(v.errors.length, 0, msgs(v));
});

test('cost: daha çok durum ve iyileştirme daha pahalı; EOM en pahalı', () => {
  const e = { grad: 4, sp: 10 };
  const c5 = X.cost(model({ tdStates: 5 }), 4, e);
  const c20 = X.cost(model({ tdStates: 20 }), 4, e);
  assert.ok(c20 > c5 && c5 > 0);
  assert.ok(X.cost(model({ tdStates: 5, tdTarget: 'opt' }), 4, e) > c5);
  assert.ok(X.cost(model({ method: 'hf', tdKind: 'eom-ccsd', tdStates: 5 }), 4, e) > c5);
  assert.equal(X.cost(model({ jobType: 'sp' }), 4, e), 0);
  const est = S.estimate(model({ tdStates: 10 }), CH2O, { threads: 4 });
  assert.ok(est && est.seconds > 0);
});

test('sanitize: şablondan yalnız geçerli alanlar', () => {
  const out = X.sanitize({ tdKind: 'tda', tdSpin: 'kötü', tdStates: 200, tdTarget: 'opt', tdGrid: 'fine', tdDensity: '1 2' }, {});
  assert.deepEqual(out, { tdKind: 'tda', tdTarget: 'opt', tdGrid: 'fine', tdStates: 50 });
});

test('extract: sonuçtan ve canlı td olaylarından', () => {
  const excited = { kind: 'tddft', states: [{ label: 'S1', spin: 'singlet', E_eV: 4, f: 0.1 }], nto: [], cubes: [] };
  const rec = { job: { steps: [{ type: 'td' }] }, result: { steps: [{ type: 'td', excited, excited_opt: { kind: 'opt' }, atoms: [['H', 0, 0, 0]] }] } };
  const xd = X.extract(rec);
  assert.equal(xd.done, true);
  assert.equal(xd.states.length, 1);
  assert.equal(xd.opt.kind, 'opt');
  const live = X.extract({ job: { steps: [{ type: 'td' }] }, events: [{ ev: 'td', state: 'T1', E_eV: 3, f: 0 }, { ev: 'td', state: 'S1', E_eV: 4, f: 0.2 }] });
  assert.equal(live.done, false);
  assert.deepEqual(live.states.map((s) => s.spin), ['triplet', 'singlet']);
  assert.ok(Math.abs(live.states[1].nm - 309.96) < 0.01);
  assert.equal(X.extract({ job: { steps: [{ type: 'sp' }] }, events: [] }), null);
});

test('uvvis: tepe yüksekliği ve alan (Gauss), üçlüler atlanır', () => {
  const sig = 0.4;
  const r = X.uvvis([{ E_eV: 5, f: 1, spin: 'singlet' }, { E_eV: 3, f: 0.5, spin: 'triplet' }], { sigma: sig, xmin: 2, xmax: 8, points: 6001 });
  assert.equal(r.sticks.length, 1);
  let iMax = 0;
  for (let i = 1; i < r.y.length; i++) if (r.y[i] > r.y[iMax]) iMax = i;
  assert.ok(Math.abs(r.x[iMax] - 5) < 1e-3);
  const peak = X.UV_K / (sig * 8065.543937);
  assert.ok(Math.abs(r.y[iMax] - peak) / peak < 1e-6, `tepe ${r.y[iMax]} ≠ ${peak}`);
  // ∫ε dν̃ = UV_K·√π·f  (ν̃ cm⁻¹)
  let area = 0;
  for (let i = 1; i < r.x.length; i++) area += 0.5 * (r.y[i] + r.y[i - 1]) * (r.x[i] - r.x[i - 1]) * 8065.543937;
  const want = X.UV_K * Math.sqrt(Math.PI);
  assert.ok(Math.abs(area - want) / want < 1e-4, `alan ${area} ≠ ${want}`);
});

test('ecd: işaret ve ayar seçimi; enantiyomer ayna görüntüsü', () => {
  const a = [{ E_eV: 5, R_velocity: 10, R_length: 12 }, { E_eV: 6, R_velocity: -20, R_length: -18 }];
  const b = a.map((s) => ({ ...s, R_velocity: -s.R_velocity, R_length: -s.R_length }));
  const ra = X.ecd(a, { sigma: 0.3, xmin: 3, xmax: 8, points: 501 });
  const rb = X.ecd(b, { sigma: 0.3, xmin: 3, xmax: 8, points: 501 });
  for (let i = 0; i < ra.y.length; i++) assert.ok(Math.abs(ra.y[i] + rb.y[i]) < 1e-12);
  const near5 = ra.x.findIndex((x) => Math.abs(x - 5) < 1e-9);
  assert.ok(ra.y[near5] > 0);
  const peak = (5 * 10) / (X.ECD_K * Math.sqrt(Math.PI) * 0.3);
  assert.ok(Math.abs(ra.y[near5] - peak) / peak < 1e-3);
  const rl = X.ecd(a, { sigma: 0.3, gauge: 'length', xmin: 3, xmax: 8, points: 501 });
  assert.ok(rl.y[near5] > ra.y[near5], 'uzunluk ayarı R_length kullanır');
});

test('transLabel, statesCSV, summaryLine', () => {
  assert.equal(X.transLabel({ from: 8, to: 9 }, 8), 'H → L');
  assert.equal(X.transLabel({ from: 7, to: 10 }, 8), 'H−1 → L+1');
  assert.equal(X.transLabel({ from: 3, to: 5, spin: 'b' }, null), '3β → 5');
  const st = [{ label: 'S1', spin: 'singlet', E_eV: 3.9, nm: 317.9, f: 0.0001, transitions: [{ from: 8, to: 9, weight: 95 }] },
    { label: 'S2', spin: 'singlet', E_eV: 7.1, nm: 174.6, f: 0.2, transitions: [] }];
  const csv = X.statesCSV(st).trim().split('\n');
  assert.equal(csv.length, 3);
  assert.match(csv[1], /^S1,singlet,3\.9,317\.9,0\.0001,/);
  assert.match(csv[1], /"8->9 95%"$/);
  assert.match(X.summaryLine({ states: st }), /^S1 3,90 eV; en şiddetli S2 175 nm \(f = 0,200\)$/);
});
