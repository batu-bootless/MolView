'use strict';
/* Çoklu spektrum düzenleyicisi (js/calc-specmix.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

for (const f of ['qm-units', 'data/isotopes', 'data/solvents', 'thermo', 'spectrum', 'calc-data', 'calc-setup', 'calc-vib', 'calc-excited', 'calc-conformers', 'nmr-sim', 'calc-magnetic']) require(`../../js/${f}.js`);
const X = require('../../js/calc-specmix.js');
const F = path.join(__dirname, '..', 'fixtures', 'qm');
const water = JSON.parse(fs.readFileSync(path.join(F, 'freq_water_hf_pcm.json'), 'utf8'));
const freqRec = { state: { id: 'a', status: 'done' }, job: water.job, result: water.result, events: [], files: water.files };
const tdRec = { state: { id: 't', status: 'done' }, job: { steps: [{ type: 'td' }] }, events: [], files: [], result: { steps: [{ type: 'td', ok: true, excited: { states: [
  { label: 'S1', spin: 'singlet', E_eV: 4, f: 0.1, R_velocity: 5, R_length: 5 }, { label: 'S2', spin: 'singlet', E_eV: 5, f: 0.3, R_velocity: -8, R_length: -8 }] } }] } };
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const integ = (c) => c.x.slice(1).reduce((s, x, i) => s + (x - c.x[i]) * 0.5 * (c.y[i] + c.y[i + 1]), 0);

test('kayıttaki spektrum türleri bulunur; eğriler artan eksende ve taban birimindedir', () => {
  assert.ok(X.kindsOf(freqRec).includes('ir'));
  assert.ok(!X.kindsOf(freqRec).includes('uv') && !X.kindsOf(freqRec).includes('roa'));
  assert.deepEqual(X.kindsOf(tdRec), ['uv', 'ecd']);
  const uv = X.curveOf(tdRec, 'uv', { sigma: 0.2 });
  assert.ok(uv.x.every((v, i) => i === 0 || v > uv.x[i - 1]));
  near(uv.x[uv.y.indexOf(Math.max(...uv.y))], 5, 0.02);
  const ir = X.curveOf(freqRec, 'ir', { fwhm: 10, scale: 0.9 });
  const top = Math.max(...freqRec.result.steps.find((s) => s.freqs_cm).freqs_cm);
  assert.ok(ir.x[ir.x.length - 1] > top * 0.9);
  assert.equal(X.curveOf(freqRec, 'uv'), null);
});

test('ağırlıklı ortalama: ağırlıklar bire tamamlanır, kayma uygulanır, alan korunur', () => {
  const g = (c) => { const x = Array.from({ length: 801 }, (_, i) => i / 4); return { x, y: x.map((v) => Math.exp(-(((v - c) / 5) ** 2))) }; };
  const a = g(80);
  const b = g(120);
  const same = X.combine([{ curve: a, weight: 2 }, { curve: a, weight: 5 }]);
  near(Math.max(...same.y), 1, 1e-3);
  const m = X.combine([{ curve: a, weight: 3 }, { curve: b, weight: 1 }]);
  near(integ(m), integ(a), 1e-3 * integ(a));
  near(Math.max(...m.y), 0.75, 2e-3);
  const s = X.combine([{ curve: a, weight: 1, shift: 40 }]);
  near(s.x[s.y.indexOf(Math.max(...s.y))], 120, 0.1);
  assert.equal(X.combine([{ curve: a, weight: 0 }]), null);
});

test('Boltzmann payları: 298,15 K\'de 1 kcal/mol fark ≈ 5,4 kat; eksik enerji, farklı formül ve düzey bildirilir', () => {
  const k = 1 / 627.5094740631;
  const sp = (G, o = {}) => ({ E0: G, thermo: { G, H: G, E_0K: G }, counts: { C: 2, H: 6 }, charge: 0, label: 'L', solvent: '', ...o });
  const r = X.boltzmannWeights([sp(-1), sp(-1 + k)], 'G', 298.15);
  near(r.w[0] + r.w[1], 1);
  near(r.w[0] / r.w[1], Math.exp(1 / (0.001987204259 * 298.15)), 1e-6);
  assert.equal(r.problem, null);
  assert.equal(X.boltzmannWeights([sp(-1), sp(-2, { counts: { C: 1 } })], 'G').problem, 'formula');
  assert.equal(X.boltzmannWeights([sp(-1), sp(-1, { label: 'M' })], 'G').problem, 'level');
  const miss = X.boltzmannWeights([sp(-1), { ...sp(-1), thermo: null }], 'G');
  assert.equal(miss.problem, 'missing');
  assert.deepEqual(miss.w, [1, null]);
  assert.equal(X.boltzmannWeights([{ ...sp(-1), thermo: null }], 'E').problem, null);
});

test('grafik düzeni: gizli eğri çizilmez, birleşik en az iki hesapla gelir, deney ölçeklenir ve benzerlik ölçülür', () => {
  const c = X.curveOf(tdRec, 'uv', { sigma: 0.2 });
  const row = (o) => ({ on: true, name: 'a', curve: c, weight: 1, shift: 0, offset: 0, ...o });
  assert.deepEqual(X.layout([row({})], 'uv').series.map((s) => s.name), ['a']);
  const L = X.layout([row({}), row({ name: 'b' }), row({ name: 'c', on: false }), row({ name: 'deney', exp: true, curve: { x: c.x, y: c.y.map((v) => v / 1e6) } })], 'uv', { unit: 'eV' });
  assert.deepEqual(L.series.map((s) => s.name), ['a', 'b', 'deney', 'Birleşik']);
  near(Math.max(...L.series[2].y), Math.max(...c.y), 1e-3 * Math.max(...c.y));
  assert.ok(L.match > 0.999);
  const nm = X.layout([row({})], 'uv', { unit: 'nm' });
  assert.equal(nm.xLabel, 'Dalga boyu (nm)');
  near(nm.series[0].x[nm.series[0].y.indexOf(Math.max(...nm.series[0].y))], 1239.842 / 5, 1);
  const st = X.layout([row({}), row({ name: 'b' })], 'uv', { stack: 0.5, combined: false, normalize: true });
  near(Math.max(...st.series[1].y), 1.5, 1e-9);
});

test('deney dosyası taban birimine çevrilir; boş dosya reddedilir', () => {
  const e = X.experiment('nm,abs\n200,0.1\n250,1\n300,0.2\n', 'a.csv', 'uv');
  near(e.x[1], 1239.842 / 250, 1e-3);
  assert.ok(e.x[0] < e.x[2]);
  assert.throws(() => X.experiment('nm,abs\n200,0\n250,0\n300,0\n', 'a.csv', 'uv'));
});

test('rapor bölümü adları kaçırır', () => {
  assert.match(X.reportBlock('data:x', 'IR', ['<b>']), /&lt;b&gt;/);
  assert.match(X.reportBlock('data:x', 'IR'), /<h2>IR spektrumları<\/h2>/);
  const was = globalThis.M3D.I18N;
  globalThis.M3D.I18N = { ...was, lang: 'en' };
  try { assert.match(X.reportBlock('data:x', 'IR'), /<h2>IR spectra<\/h2>/); } finally { globalThis.M3D.I18N = was; }
});
