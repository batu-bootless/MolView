'use strict';
/*
 * Hesap sonuçları (js/calc-results.js) saf veri işlevleri, ortak grafik yardımcıları (js/plot.js) ve
 * kullanıcı şablonu süzgeci (electron/qm/index.js cleanTemplates).
 * Olay ve sonuç biçimi sürücü sözleşmesindeki gibidir (tests/e2e/fake-qm.js aynısını üretir).
 */
const test = require('node:test');
const assert = require('node:assert/strict');

require('../../js/data/basis-table.js');
require('../../js/qm-units.js');
const D = require('../../js/calc-data.js');
require('../../js/calc-setup.js');
const R = require('../../js/calc-results.js');
const P = require('../../js/plot.js');
const { cleanTemplates } = require('../../electron/qm/index.js');
const { JobQueue } = require('../../electron/qm/jobs.js');

const KCAL = 627.5094740631;
const WATER = [['O', 0, 0, 0.1173], ['H', 0, 0.7572, -0.4692], ['H', 0, -0.7572, -0.4692]];
const JOB = { molecule: { atoms: WATER, charge: 0, mult: 1 }, steps: [{ type: 'opt' }], resources: { threads: 4, memMB: 4096 } };
const xyzOf = (f) => WATER.map((a) => [a[1] + f, a[2], a[3]]);
const optEv = (cycle, E, extra = {}) => ({ ev: 'opt', cycle, E, grms: 1e-3 / cycle, gmax: 2e-3 / cycle, drms: 4e-3 / cycle, dmax: 6e-3 / cycle, xyz: xyzOf(cycle * 0.01), ...extra });

test('extractOpt: olaylardan döngüler, son enerjiye göre kcal/mol farkı ve kareler', () => {
  const ev = [{ ev: 'start', step: 0 }, optEv(1, -76.30), { ev: 'scf', iter: 1, E: -76.3 }, optEv(2, -76.32), optEv(3, -76.325)];
  const o = R.extractOpt(ev, null, JOB);
  assert.deepEqual(o.x, [1, 2, 3]);
  assert.deepEqual(o.Eh, [-76.30, -76.32, -76.325]);
  assert.equal(o.dEkcal[2], 0);
  assert.ok(Math.abs(o.dEkcal[0] - 0.025 * KCAL) < 1e-9);
  assert.ok(Math.abs(o.dEkcal[1] - 0.005 * KCAL) < 1e-9);
  assert.equal(o.hasFrames, true);
  assert.deepEqual(o.cycles[0].atoms[0], ['O', 0.01, 0, 0.1173]);
  assert.equal(o.cycles[1].atoms.length, 3);
});

test('extractOpt: aynı döngü numarası yeniden gelirse sonrası atılır (sürdürme)', () => {
  const ev = [optEv(1, -1.0), optEv(2, -1.1), optEv(3, -1.2), optEv(2, -1.15), optEv(3, -1.25)];
  const o = R.extractOpt(ev, null, JOB);
  assert.deepEqual(o.x, [1, 2, 3]);
  assert.deepEqual(o.Eh, [-1.0, -1.15, -1.25]);
});

test('extractOpt: atom sayısı uyuşmayan xyz kare sayılmaz; olay yoksa sonuçtaki enerji listesi', () => {
  const bad = R.extractOpt([optEv(1, -1, { xyz: [[0, 0, 0]] })], null, JOB);
  assert.equal(bad.hasFrames, false);
  assert.equal(bad.cycles[0].atoms, null);
  const res = { steps: [{ type: 'opt', ok: true, opt_energies_Eh: [-5.0, -5.01, -5.015] }] };
  const o = R.extractOpt([], res, JOB);
  assert.deepEqual(o.x, [1, 2, 3]);
  assert.equal(o.hasFrames, false);
  assert.ok(Math.abs(o.dEkcal[0] - 0.015 * KCAL) < 1e-9);
  assert.equal(R.extractOpt([], { steps: [{ type: 'sp', ok: true }] }, JOB), null);
  assert.equal(R.extractOpt(null, null, null), null);
});

test('extractScf: son hesabın yinelemeleri; dE yoksa ardışık farktan, mutlak değer', () => {
  const ev = [
    { ev: 'scf', calc: 1, iter: 1, E: -10.0 },
    { ev: 'scf', calc: 1, iter: 2, E: -10.5 },
    { ev: 'scf', calc: 2, iter: 1, E: -20.0, ddm: 0.1 },
    { ev: 'scf', calc: 2, iter: 2, E: -20.25, ddm: 0.01 },
    { ev: 'scf', calc: 2, iter: 3, E: -20.26, dE: -0.01, ddm: 0.001 },
    { ev: 'scf', calc: 2, iter: 4, E: NaN },
  ];
  const s = R.extractScf(ev);
  assert.equal(s.calcs, 2);
  assert.deepEqual(s.iter, [1, 2, 3]);
  assert.equal(s.dE[0], null);
  assert.ok(Math.abs(s.dE[1] - 0.25) < 1e-12);
  assert.equal(s.dE[2], 0.01);
  assert.deepEqual(s.ddm, [0.1, 0.01, 0.001]);
  assert.equal(R.extractScf([{ ev: 'opt', E: 1 }]), null);
});

test('extractCriteria: eşikler CalcData.OPT_CRITERIA, sürücü bayrağı varsa o geçerli', () => {
  const thr = D.OPT_CRITERIA.normal;
  const o = R.extractOpt([optEv(1, -1, { grms: thr.grms / 2, gmax: thr.gmax * 2, drms: thr.drms, dmax: null, dE: -1e-6 })], null, JOB);
  const c = R.extractCriteria(o, 'normal');
  assert.equal(c.cycle, 1);
  assert.equal(c.energyChange, -1e-6);
  const by = Object.fromEntries(c.rows.map((r) => [r.key, r]));
  assert.equal(by.grms.thr, thr.grms);
  assert.equal(by.grms.ok, true);
  assert.equal(by.gmax.ok, false);
  assert.equal(by.drms.ok, true, 'eşiğe eşit değer karşılanmış sayılır');
  assert.equal(by.dmax.ok, null);
  // Sürücünün kendi kararı (ör. farklı birim ya da ek ölçüt) değerin önüne geçer
  const flagged = R.extractOpt([optEv(1, -1, { grms: 1, converged: { grms: true, gmax: false } })], null, JOB);
  const f = Object.fromEntries(R.extractCriteria(flagged, 'tight').rows.map((r) => [r.key, r]));
  assert.equal(f.grms.ok, true);
  assert.equal(f.gmax.ok, false);
  assert.equal(f.grms.thr, D.OPT_CRITERIA.tight.grms);
  // Bilinmeyen ölçüt adı normal'e düşer; değer yoksa tablo yok
  assert.equal(R.extractCriteria(o, 'yok').rows[0].thr, thr.grms);
  const empty = R.extractOpt([], { steps: [{ ok: true, opt_energies_Eh: [-1] }] }, JOB);
  assert.equal(R.extractCriteria(empty, 'normal'), null);
  assert.equal(R.extractCriteria(null), null);
});

const DONE = {
  state: { status: 'done', jobType: 'opt', label: 'B3LYP-D3(BJ)/def2-SVP', formula: 'H2O', natoms: 3, startedAt: '2026-12-12T10:00:00Z', finishedAt: '2026-12-12T10:01:30Z', createdAt: '2026-12-12T09:59:00Z', createdBy: 'Kimya Lab' },
  job: JOB,
  result: {
    ok: true,
    steps: [{
      type: 'opt', ok: true, method_label: 'B3LYP-D3(BJ)/def2-SVP', converged: true, cycles: 7, convergence: 'normal',
      energy: { total_Eh: -76.3787, scf_Eh: -76.3782, disp_Eh: -0.0005 },
      orbitals: { homo_eV: -7.5, lumo_eV: 1.2, gap_eV: 8.7 },
      dipole_D: [0, 0, 2.0], s2: 0, nelectron: 10, nbasis: 24, reference: 'R', scf_cycles: 9,
      atoms: WATER,
    }],
    timing_s: 90,
  },
  events: [],
};

test('extractSummary: enerjiler, orbitaller, dipol; dispersiyon ayrı satır', () => {
  const rows = R.extractSummary(DONE);
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  assert.deepEqual(rows.map((r) => r.key), ['total', 'scf', 'disp', 'homo', 'lumo', 'gap', 'dipole', 's2']);
  assert.equal(by.total.kind, 'energy');
  assert.equal(by.total.value, -76.3787);
  assert.equal(by.dipole.value, 2.0);
  assert.equal(by.gap.unit, 'eV');
  // Dispersiyonsuz hesapta "elektronik enerji" satırı çıkmaz; ΔHf yarı-ampirikte en üstte
  const pm7 = { result: { steps: [{ ok: true, energy: { total_Eh: -12.1, scf_Eh: -12.1, disp_Eh: 0, hof_kcal: -57.79 } }] } };
  assert.deepEqual(R.extractSummary(pm7).map((r) => r.key), ['hof', 'total']);
  assert.deepEqual(R.extractSummary({ result: { steps: [] } }), []);
  assert.deepEqual(R.extractSummary(null), []);
});

test('lastStep: en son başarılı adım; hepsi başarısızsa sonuncusu', () => {
  assert.equal(R.lastStep({ steps: [{ type: 'opt', ok: true }, { type: 'sp', ok: false }] }).type, 'opt');
  assert.equal(R.lastStep({ steps: [{ type: 'opt', ok: false }, { type: 'sp', ok: false }] }).type, 'sp');
  assert.equal(R.lastStep({}), null);
});

test('extractInfo: yöntem, iş türü, yük/çokluk, süre (başlangıç–bitiş), kaynak', () => {
  const rows = Object.fromEntries(R.extractInfo(DONE));
  assert.equal(rows['Yöntem'], 'B3LYP-D3(BJ)/def2-SVP');
  assert.equal(rows['İş türü'], 'Geometri iyileştirme');
  assert.equal(rows['Yük · çokluk'], '0 · 1');
  assert.equal(rows['Formül'], 'H2O (3 atom)');
  assert.equal(rows['Elektron sayısı'], '10');
  assert.equal(rows['Temel fonksiyon'], '24');
  assert.equal(rows['Referans'], 'Kısıtlı (R)');
  assert.match(rows['İyileştirme'], /^Yakınsadı · 7 döngü/);
  assert.equal(rows['Süre'], globalThis.M3D.QMUnits.duration(90));
  assert.match(rows['Kaynak'], /^4 iş parçacığı · 4,0 GB bellek$/);
  assert.match(rows['Gönderildi'], /Kimya Lab$/);
  // Zaman damgası yoksa sonuçtaki süre
  const noTimes = { ...DONE, state: { status: 'done', jobType: 'sp' } };
  assert.equal(Object.fromEntries(R.extractInfo(noTimes))['Süre'], globalThis.M3D.QMUnits.duration(90));
});

test('extractWarnings: aynı kod ve ileti bir kez', () => {
  const w = R.extractWarnings([
    { ev: 'warn', code: 'W_A', msg: 'bir' }, { ev: 'warn', code: 'W_A', msg: 'bir' },
    { ev: 'warn', code: 'W_A', msg: 'iki' }, { ev: 'warn', code: 'W_B' }, { ev: 'opt', msg: 'x' },
  ]);
  assert.deepEqual(w.map((x) => x.msg), ['bir', 'iki']);
});

test('extractError: durum kaydı, error olayı ve CalcData.ERRORS önerileri', () => {
  assert.equal(R.extractError(DONE), null);
  const e = R.extractError({ state: { status: 'error', error: { code: 'E_SCF', msg: 'SCF yakınsamadı' } }, events: [] });
  assert.equal(e.code, 'E_SCF');
  assert.equal(e.title, D.ERRORS.E_SCF.title);
  assert.equal(e.msg, '', 'başlıkla aynı ileti yinelenmez');
  assert.deepEqual(e.fix, D.ERRORS.E_SCF.fix);
  const fromEv = R.extractError({ state: { status: 'error' }, events: [{ ev: 'error', code: 'E_BASIS', msg: 'X temel seti Fe içermiyor', hint: 'def2' }] });
  assert.equal(fromEv.code, 'E_BASIS');
  assert.equal(fromEv.msg, 'X temel seti Fe içermiyor');
  assert.equal(fromEv.hint, 'def2');
  const intr = R.extractError({ state: { status: 'interrupted' }, events: [] });
  assert.equal(intr.code, 'E_INTERRUPTED');
  assert.ok(intr.fix.length > 0);
  const unknown = R.extractError({ state: { status: 'error', error: { code: 'E_NE' } }, events: [] });
  assert.equal(unknown.title, D.ERRORS.E_INTERNAL.title);
});

test('canResume: yalnızca bitmemiş işler; girdi hataları sürdürülmez', () => {
  assert.equal(R.canResume(DONE), false);
  assert.equal(R.canResume({ state: { status: 'running' } }), false);
  assert.equal(R.canResume({ state: { status: 'cancelled' } }), true);
  assert.equal(R.canResume({ state: { status: 'interrupted' } }), true);
  assert.equal(R.canResume({ state: { status: 'error', error: { code: 'E_OPT' } } }), true);
  for (const code of ['E_INPUT', 'E_UNSUP', 'E_BASIS', 'E_MULT']) assert.equal(R.canResume({ state: { status: 'error', error: { code } } }), false, code);
});

test('finalAtoms ve toXYZ: sonuçtan ya da son kareden geometri; xyz biçimi', () => {
  assert.deepEqual(R.finalAtoms(DONE), WATER);
  const cancelled = { state: { status: 'cancelled' }, job: JOB, result: null, events: [optEv(1, -1), optEv(2, -1.1)] };
  assert.deepEqual(R.finalAtoms(cancelled)[0], ['O', 0.02, 0, 0.1173]);
  assert.equal(R.finalAtoms({ job: JOB, events: [] }), null);
  const x = R.toXYZ(WATER, 'Su\n  iyileşmiş');
  const lines = x.split('\n');
  assert.equal(lines[0], '3');
  assert.equal(lines[1], 'Su iyileşmiş');
  assert.equal(lines[2], 'O      0.000000     0.000000     0.117300');
  assert.equal(lines[3].trim().split(/\s+/).map(Number)[2], 0.7572);
  assert.ok(x.endsWith('\n'));
  assert.equal(R.toXYZ([['C', 0, 0, 0]], 'x'.repeat(300)).split('\n')[1].length, 200);
});

test('STATUS ve JOB_LABEL: iş kuyruğunun bütün durumları etiketli', () => {
  const { STATES } = require('../../electron/qm/jobs');
  for (const s of STATES) assert.ok(R.STATUS[s] && R.STATUS[s].label, s);
  for (const t of D.JOB_TYPES.filter((j) => j.ready !== false).map((j) => j.key)) assert.ok(R.JOB_LABEL[t], t);
});

test('Plot.niceTicks: 1/2/2,5/5×10ⁿ adımları, aralığı kapsar', () => {
  const a = P.niceTicks(0, 10, 5);
  assert.equal(a.step, 2);
  assert.deepEqual(a.ticks, [0, 2, 4, 6, 8, 10]);
  const b = P.niceTicks(-0.013, 0.0021, 5);
  assert.ok(b.lo <= -0.013 && b.hi >= 0.0021);
  assert.ok([1, 2, 2.5, 5, 10].some((m) => Math.abs(b.step / 10 ** Math.floor(Math.log10(b.step)) - m) < 1e-9));
  assert.ok(b.ticks.includes(0), 'sıfır kesin sıfır olarak çıkar');
  const c = P.niceTicks(-76.3787, -76.3787);
  assert.ok(c.lo < -76.3787 && c.hi > -76.3787, 'tek değerde aralık genişletilir');
  const d = P.niceTicks(NaN, 1);
  assert.deepEqual([d.lo, d.hi], [0, 1]);
  for (let i = 1; i < a.ticks.length; i++) assert.ok(Math.abs(a.ticks[i] - a.ticks[i - 1] - a.step) < 1e-12);
});

test('Plot.decimalsFor ve fmtNum: ondalık sayısı, Türkçe virgül, −0 yok', () => {
  assert.equal(P.decimalsFor(1), 0);
  assert.equal(P.decimalsFor(0.25), 1);
  assert.equal(P.decimalsFor(0.002), 3);
  assert.equal(P.decimalsFor(50), 0);
  assert.equal(P.decimalsFor(0), 0);
  assert.equal(P.fmtNum(1.25, 2), '1,25');
  assert.equal(P.fmtNum(-0.0001, 2), '0,00');
  assert.equal(P.fmtNum(12345.6, 1), '12345,6');
  assert.equal(P.fmtNum(NaN, 2), '—');
});

test('cleanTemplates: kimlik, ad, kurulum denetimi; kırpma ve tekilleştirme', () => {
  const setup = { jobType: 'opt', method: 'dft' };
  const out = cleanTemplates([
    { id: 'u-1', name: '  Benim şablonum ', desc: 'a'.repeat(400), setup },
    { id: 'u-1', name: 'kopya', setup },
    { id: 'sys-1', name: 'yerleşik taklidi', setup },
    { id: 'u-2', name: '', setup },
    { id: 'u-3', name: 'dizi kurulum', setup: [] },
    { id: 'u-4', name: 'kurulum yok' },
    null, 'metin',
    { id: 'u-5', name: 'n'.repeat(120), setup, extra: 'atılır' },
  ]);
  assert.deepEqual(out.map((t) => t.id), ['u-1', 'u-5']);
  assert.equal(out[0].name, 'Benim şablonum');
  assert.equal(out[0].desc.length, 300);
  assert.equal(out[1].name.length, 80);
  assert.equal(out[1].desc, '');
  assert.equal('extra' in out[1], false);
  const many = Array.from({ length: 150 }, (_, i) => ({ id: `u-${i}`, name: `Ş${i}`, setup }));
  assert.equal(cleanTemplates(many).length, 100);
});

test('süren işin durum satırı: olaylardan aşama, yüzde ve döngü', () => {
  const rec = { live: null, lastFlush: 0, id: 'x' };
  const say = (...evs) => { for (const ev of evs) JobQueue.prototype._live.call({ _setState: async () => {} }, rec, ev); return R.liveText(rec.live); };
  assert.equal(say({ ev: 'start', step: 0, nsteps: 2, type: 'opt' }, { ev: 'scf', iter: 4, E: -76.1 }), 'adım 1/2 · SCF 4');
  assert.equal(say({ ev: 'opt', cycle: 3, E: -76.32 }), 'adım 1/2 · döngü 3');
  assert.equal(R.liveText(rec.live, { E: true }), 'adım 1/2 · döngü 3 · E = -76,320000 Eₕ · SCF 4');
  assert.equal(say({ ev: 'start', step: 1, nsteps: 2, type: 'freq' }, { ev: 'hess', done: 0.404, total: 1, analytic: true }), 'adım 2/2 · ikinci türevler %40');
  assert.equal(say({ ev: 'hess', done: 1, total: 1 }, { ev: 'raman', done: 5, total: 18 }), 'adım 2/2 · Raman 5/18');
  assert.equal(say({ ev: 'start', step: 0, nsteps: 1, type: 'vpt2' }, { ev: 'hess', done: 2, total: 12, kind: 'vpt2' }), 'anharmonik katkılar 2/12');
  assert.equal(say({ ev: 'start', step: 0, nsteps: 1, type: 'ts' }, { ev: 'hess', done: 3, total: 54 }, { ev: 'opt', cycle: 1, E: -1 }), 'döngü 1');
  assert.equal(say({ ev: 'start', step: 0, nsteps: 1, type: 'scan' }, { ev: 'scan', point: 3, total: 9 }), 'nokta 3/9');
  assert.equal(say({ ev: 'start', step: 0, nsteps: 1, type: 'md' }, { ev: 'md', step: 150, total: 400 }), 'dinamik %37');
  assert.equal(say({ ev: 'neb', iter: 12, maxiter: 200 }), 'yineleme 12');
  assert.equal(say({ ev: 'start', step: 0, nsteps: 1, type: 'conformers' }, { ev: 'conf', stage: 'freq', done: 1, total: 4 }), 'Frekanslar 1/4');
  assert.equal(R.liveText(null), '');
});
