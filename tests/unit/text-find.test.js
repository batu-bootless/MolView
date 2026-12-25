'use strict';
// Günlükte arama (js/text-find.js): eşleşme konumları, harf ayrımı, uzunluk değişmezliği
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const F = require('../../js/text-find.js');

describe('Metinde arama', () => {
  it('büyük/küçük harf ve i/ı ayrımı gözetmez; konumlar özgün metne aittir', () => {
    const t = 'SCF İterasyon 1\nscf ıterasyon 2\nScF ITERASYON 3 – ΔE';
    assert.equal(F.fold(t).length, t.length);
    const at = F.matches(t, 'scf iterasyon');
    assert.deepEqual(at.map((i) => t.slice(i, i + 13)), ['SCF İterasyon', 'scf ıterasyon', 'ScF ITERASYON']);
    assert.deepEqual(F.matches(t, 'δe').map((i) => t.slice(i, i + 2)), ['ΔE']);
  });
  it('çakışmayan eşleşmeler, boş ve bulunmayan aranan', () => {
    assert.deepEqual(F.matches('aaaa', 'aa'), [0, 2]);
    assert.deepEqual(F.matches('abc', ''), []);
    assert.deepEqual(F.matches('abc', 'x'), []);
    assert.deepEqual(F.matches('', 'x'), []);
  });
  it('düzenli ifade imleri düz metindir', () => {
    assert.deepEqual(F.matches('E = -76.4 (Eh)', '(eh)'), [10]);
    assert.deepEqual(F.matches('a.b axb', 'a.b'), [0]);
  });
  it('birkaç megabaytlık metinde hızlıdır', () => {
    const t = 'cycle= 12 E= -76.4 delta_E= -1e-9\n'.repeat(120000);
    const t0 = Date.now();
    assert.equal(F.matches(t, 'DELTA_e').length, 120000);
    assert.ok(Date.now() - t0 < 1500, `${Date.now() - t0} ms`);
  });
});
