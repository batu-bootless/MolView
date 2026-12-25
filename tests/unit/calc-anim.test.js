'use strict';
/* Animasyon kaydı (js/calc-anim.js) ve dipol türevi (js/calc-vib.js). */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const A = require('../../js/calc-anim.js');
const V = require('../../js/calc-vib.js');
const G = require('../../js/gif.js');

describe('Animasyon kaydı', () => {
  it('kare seçimi: aralık, atlama, son kare her zaman', () => {
    assert.deepEqual(A.pickFrames(5), [0, 1, 2, 3, 4]);
    assert.deepEqual(A.pickFrames(10, 2, 9, 3), [1, 4, 7, 8]);
    assert.deepEqual(A.pickFrames(4, 4, 1, 1), [3, 2, 1, 0], 'tersten');
    assert.deepEqual(A.pickFrames(3, -5, 99, 0), [0, 1, 2]);
  });
  it('çok kareli XYZ', () => {
    const t = A.multiXYZ([{ atoms: [['H', 0, 0, 0]], label: 'a\nb' }, { atoms: [['H', 0, 0, 1.5]], label: 'c' }]).split('\n');
    assert.equal(t.length, 7);
    assert.equal(t[1], 'a b');
    assert.deepEqual(t[5].trim().split(/\s+/), ['H', '0.000000', '0.000000', '1.500000']);
  });
  it('GIF: bir kez oynayan dosyada döngü bloğu yok', () => {
    const im = { width: 2, height: 2, data: new Uint8ClampedArray(16).fill(255), delay: 50 };
    const s = (o) => Buffer.from(G.encode([im, im], o)).toString('latin1');
    assert.ok(s({ loop: 0 }).includes('NETSCAPE2.0'));
    assert.ok(!s({ loop: false }).includes('NETSCAPE2.0'));
  });
  it('dipol türevi: karşı yüklü iki atomun gerilmesi bağ boyunca; öteleme sıfır', () => {
    const apt = new Float64Array(18);
    for (let x = 0; x < 3; x++) { apt[4 * x] = 0.4; apt[9 + 4 * x] = -0.4; }
    const d = V.dipoleDerivative([[0, 0, 0.7], [0, 0, -0.7]], { data: apt });
    assert.ok(Math.abs(d[2] - 0.56) < 1e-12 && d[0] === 0 && d[1] === 0);
    assert.equal(V.dipoleDerivative([[0, 0, 0.7], [0, 0, 0.7]], { data: apt }), null);
    assert.equal(V.dipoleDerivative([[0, 0, 1]], { data: apt }), null, 'boyut uymuyor');
  });
});
