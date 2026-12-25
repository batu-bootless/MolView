'use strict';
/* İzotopolog karşılaştırması (js/calc-isotopes.js). Veri: HF/STO-3G su, hesap klasöründeki ikinci türevler. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

for (const f of ['qm-units', 'data/isotopes', 'data/solvents', 'thermo', 'spectrum', 'calc-data', 'calc-setup']) require(`../../js/${f}.js`);
const V = require('../../js/calc-vib.js');
const I = require('../../js/calc-isotopes.js');
const TH = globalThis.M3D.Thermo;
const F = path.join(__dirname, '..', 'fixtures', 'qm');
const water = JSON.parse(fs.readFileSync(path.join(F, 'freq_water_hf_pcm.json'), 'utf8'));
const d2o = JSON.parse(fs.readFileSync(path.join(F, 'freq_d2o_ref.json'), 'utf8'));
const npy = (n) => { const b = fs.readFileSync(path.join(F, n)); return TH.parseNpy(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const fd = () => V.extractFreq({ state: { id: 'a' }, job: water.job, result: water.result, events: [], files: water.files });
const bin = () => ({ hessian: npy('freq_water_hessian.npy'), apt: npy('freq_water_apt.npy'), aat: null });
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test('D₂O: frekanslar sürücünün D₂O hesabıyla aynı; kaymalar eksi, ZPE düşer', () => {
  const c = I.compare(fd(), [{ map: { 1: 2, 2: 2 } }], bin());
  const ref = (d2o.result ? d2o.result.steps.find((s) => s.freqs_cm) : d2o).freqs_cm;
  c.sets[0].freqs.forEach((f, i) => near(f, ref[i], 0.05));
  c.base.freqs.forEach((f, i) => assert.ok(c.sets[0].freqs[c.sets[0].match[i]] < f));
  assert.ok(c.sets[0].ZPE < c.base.ZPE);
  assert.equal(c.base.label, 'doğal');
  assert.equal(c.sets[0].label, '²H₂');
});

test('mod eşlemesi: sıra değişse de aynı mod bulunur; HOD gerilmeleri atomlarına göre ayrılır', () => {
  const a = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  assert.deepEqual(I.matchModes(a, [a[2], a[0], a[1]]).map, [1, 2, 0]);
  const c = I.compare(fd(), [{ map: { 2: 2 } }, { map: { 0: 18 } }], bin());
  assert.deepEqual([...c.sets[0].match].sort(), [0, 1, 2]);
  assert.deepEqual(c.sets[1].match, [0, 1, 2]);
  assert.equal(c.sets[0].label, '²H (3)');
  assert.equal(c.sets[1].label, '¹⁸O');
  // Teller–Redlich: Π(ν'/ν) kütle ve eylemsizlik oranından bağımsız olarak 1'den küçük
  assert.ok(c.sets[1].freqs.every((f, i) => f < c.base.freqs[i] && f > 0.99 * c.base.freqs[i]));
});

test('tablo ve spektrum: CSV satırları modlar + ZPE; her küme için bir eğri', () => {
  const c = I.compare(fd(), [{ map: { 1: 2, 2: 2 } }], bin());
  const L = I.csv(c).trim().split('\n');
  assert.equal(L.length, 1 + 3 + 1);
  assert.equal(L[1].split(',').length, 4);
  const s = I.series(c, 'ir', { fwhm: 10 });
  assert.deepEqual(s.map((x) => x.name), ['doğal', '²H₂']);
  assert.deepEqual(I.series(c, 'vcd'), []);
});
