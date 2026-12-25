'use strict';
// Yakınsama çözümlemesi: oran, hedefe uzaklık, tanı ve SCF (js/converge.js)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../js/converge.js');
const D = require('../../js/calc-data.js');

const THR = D.OPT_CRITERIA.normal;
/** Her döngüde ölçütleri k kat küçülen yapay iyileştirme. */
const run = (n, k = 0.5, start = 1) => Array.from({ length: n }, (_, i) => ({
  cycle: i + 1, E: -100 - (1 - Math.pow(k, i)) * 0.01,
  grms: THR.grms * start * Math.pow(k, i), gmax: THR.gmax * start * Math.pow(k, i),
  drms: THR.drms * start * Math.pow(k, i), dmax: THR.dmax * start * Math.pow(k, i),
  dE: 1e-4 * Math.pow(k, i),
}));

test('oranlar eşiğe bölünür; hepsi eşiğin altına inince uzaklık sıfırlanır', () => {
  const r = C.ratios(run(4, 0.1, 100), THR);
  assert.equal(r.length, 4);
  assert.ok(Math.abs(r[0].grms - 100) < 1e-9 && Math.abs(r[0].worst - 100) < 1e-9);
  assert.ok(Math.abs(r[0].distance - 8) < 1e-9); // dört ölçüt × 10² kat
  assert.equal(r[3].distance, 0);
  assert.ok(Math.abs(r[3].worst - 0.1) < 1e-9);
  // Eksik ölçüt yok sayılır; hiçbiri yoksa uzaklık bilinmez
  const bir = C.ratios([{ cycle: 1, E: -1, grms: THR.grms * 10 }], THR)[0];
  assert.equal(bir.gmax, null);
  assert.ok(Math.abs(bir.distance - 1) < 1e-9);
  assert.equal(C.ratios([{ cycle: 1, E: -1 }], THR)[0].distance, null);
});

test('eğim: her döngüde on kat küçülen dizide −1; uzaklık eğimi doğrusal', () => {
  assert.ok(Math.abs(C.trend([8, 6, 4, 2]) + 2) < 1e-9);
  const y = [1e3, 1e2, 10, 1, 0.1];
  assert.ok(Math.abs(C.slope(y) + 1) < 1e-9);
  assert.equal(C.slope([1, 1]), null); // üç noktadan az
  assert.ok(Math.abs(C.slope([5, 5, 5, 5])) < 1e-9);
});

test('tanı: yakınsadı, yakınsıyor, yavaş, duraksadı, salınıyor, uzaklaşıyor', () => {
  const g = (c, o) => C.diagnose(c, THR, o).state;
  assert.equal(g(run(8, 0.1, 1e4)), 'converged');
  assert.equal(g(run(6, 0.3, 1e4)), 'converging');
  assert.equal(g(run(20, 0.93, 1e6)), 'slow');
  assert.equal(g(run(20, 0.999, 1e3)), 'stalled');
  assert.equal(g(run(12, 1.25, 1)), 'diverging');
  const osc = run(10, 1, 50).map((c, i) => ({ ...c, E: -100 + (i % 2) * 1e-4 }));
  assert.equal(g(osc), 'oscillating');
  assert.equal(C.diagnose([], THR).state, 'unknown');
  // Döngü sınırına yaklaşınca yavaş sayılır ve sınırı artırma önerilir
  const d = C.diagnose(run(90, 0.96, 1e8), THR, { maxcycles: 100 });
  assert.equal(d.state, 'slow');
  assert.ok(d.advice.some((a) => a.key === 'cycles' && a.patch.maxcycles === 400), JSON.stringify(d.advice));
  assert.match(d.msg, /döngü sınırına yaklaşıldı/);
  // Öneriler kuruluma uygulanabilir yamalar taşır
  const o = C.diagnose(osc, THR);
  assert.deepEqual(o.advice.map((a) => a.key), ['hessian', 'scfTight', 'grid', 'looser']);
  assert.deepEqual(o.advice[1].patch, { scf: { conv: 'tight' } });
  for (const a of o.advice) assert.ok(a.label && a.why);
});

test('kalan döngü kestirimi ve SCF akışları', () => {
  const d = C.diagnose(run(10, 0.5, 1e6), THR, {});
  assert.ok(d.left >= 9 && d.left <= 13, String(d.left)); // 10⁶ → 1: ~20 döngü × 2 kat
  const ev = [
    { ev: 'scf', calc: 0, iter: 1, E: -100, dE: 1 }, { ev: 'scf', calc: 0, iter: 2, E: -100.1, dE: 0.1 }, { ev: 'scf', calc: 0, iter: 3, E: -100.11, dE: 0.01, converged: true },
    { ev: 'opt', cycle: 1, E: -100.11 },
    ...Array.from({ length: 6 }, (_, i) => ({ ev: 'scf', calc: 1, iter: i + 1, E: -100.2 + (i % 2) * 1e-3, dE: 1e-3 })),
  ];
  const runs = C.scfRuns(ev);
  assert.deepEqual(runs.map((r) => [r.calc, r.iters, r.converged]), [[0, 3, true], [1, 6, false]]);
  const s0 = C.scfStats(runs[0], 1e-8);
  assert.ok(Math.abs(s0.rate + 1) < 1e-9 && s0.ok === false && !s0.oscillating && !s0.stalled);
  assert.deepEqual(s0.advice, []);
  const s1 = C.scfStats(runs[1], 1e-8);
  assert.ok(s1.oscillating && s1.stalled);
  assert.deepEqual(s1.advice.map((a) => a.key), ['levelshift', 'soscf', 'smear', 'scfCycles']);
  assert.equal(C.scfStats({ dE: [1] }, 1e-8), null);
});
