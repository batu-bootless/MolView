'use strict';
/* Proje kaydında serbest enerji yüzeyi: ayar, köken ve sonuç özeti saklanır; bozuk ya da aşırı veri temizlenir. */
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../../js/doc-extra.js');

const RUN = {
  id: 'fe1', at: '2027-01-01T10:00:00Z', name: 'Peptit', method: 'Yansız histogram', T: 300, unit: 'kJ/mol', length: 'Å', axes: [0, 1],
  cfg: { method: 'histogram', T: 300, bins: [50, 50], lo: [null, -180], boot: 100, seed: 1, weight: { field: 'bias', kind: 'energy' } }, range: { from: 1, to: null, stride: 1, discard: 0 },
  defs: [{ type: 'phi', sels: { a: 'kalıntı 2' }, params: {} }, { type: 'psi', sels: { a: 'kalıntı 2' }, params: {} }],
  files: [{ role: 'yörünge', name: 'a.xtc', size: 1000, sha256: 'a'.repeat(64) }], sets: [{ name: 'Boşluk', samples: 3900, axes: ['φ', 'ψ'], basins: [{ name: 'I', at: [-175, 125], dG: 0, population: 0.63 }] }],
};

test('kayıt gidiş dönüşte aynı kalır', () => {
  const a = X.clean({ fels: [RUN] }).fels; assert.equal(a.length, 1); assert.deepEqual(X.clean({ fels: a }).fels, a);
  assert.equal(a[0].cfg.method, 'histogram'); assert.deepEqual(a[0].cfg.bins, [50, 50]); assert.equal(a[0].cfg.weight.field, 'bias'); assert.equal(a[0].defs[1].type, 'psi'); assert.equal(a[0].files[0].sha256.length, 64); assert.equal(a[0].sets[0].basins[0].population, 0.63);
});

test('bozuk, yabancı ve aşırı veri temizlenir', () => {
  const bad = X.clean({ fels: [null, 5, {}, { cfg: 'x' }, { ...RUN, axes: [9, 'a', 2], files: [{ name: 'x'.repeat(900), size: -5, sha256: 'kısa' }], defs: [{ type: 7 }, { type: 'rg', sels: { a: 'x'.repeat(9999) } }], T: 'sıcak' }, ...Array.from({ length: 60 }, () => RUN)] }).fels;
  assert.ok(bad.length >= 10 && bad.length <= 20); const q = bad[0]; assert.deepEqual(q.axes, [null, null]); assert.equal(q.T, 300); assert.ok(q.files[0].name.length <= 121); assert.equal(q.files[0].size, 0); assert.equal(q.files[0].sha256, null); assert.equal(q.defs.length, 1); assert.ok(q.defs[0].sels.a.length <= 301);
});

test('eski projede alan yoksa boş dizi gelir', () => { assert.deepEqual(X.clean({}).fels, []); });
