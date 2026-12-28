/* Diyagram pencereleri (js/ix-dialogs.js): renk dönüşümleri ve ayar sınırları */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../../js/ix-dialogs.js');
const X = require('../../js/ix-designer.js');

test('HTML kodu okunur ve yazılır', () => {
  assert.deepEqual(G.parseHex('#1a2b3c'), [26, 43, 60, 255]);
  assert.deepEqual(G.parseHex('1A2B3C'), [26, 43, 60, 255]);
  assert.deepEqual(G.parseHex('#abc'), [170, 187, 204, 255]);
  assert.deepEqual(G.parseHex('#11223344'), [17, 34, 51, 68]);
  for (const bad of ['', 'mavi', '#12', '#12345', 'rgb(1,2,3)', null, 3]) assert.equal(G.parseHex(bad), null, String(bad));
  assert.equal(G.toHex([255, 128, 0]), '#ff8000');
  assert.equal(G.toHex([255, 128, 0, 64]), '#ff800040', 'saydamlık yazılır');
  assert.equal(G.toHex([-5, 300, 12.6]), '#00ff0d', 'sınır dışı değerler kırpılır');
  assert.equal(G.toHex(G.parseHex('#0a141e')), '#0a141e', 'gidiş dönüş');
});

test('HSV ve RGB birbirine çevrilir', () => {
  for (const c of [[0, 0, 0], [255, 255, 255], [255, 0, 0], [0, 128, 64], [31, 63, 127], [200, 200, 10]]) {
    const [h, s, v] = G.rgb2hsv(...c);
    assert.deepEqual(G.hsv2rgb(h, s, v).map(Math.round), c, `${c.join(',')} → ${[h, s, v].join(',')}`);
  }
  assert.deepEqual(G.rgb2hsv(255, 0, 0), [0, 1, 1]);
  assert.equal(G.rgb2hsv(0, 255, 255)[0], 180);
  assert.equal(G.rgb2hsv(128, 128, 128)[1], 0, 'gride doygunluk yok');
  assert.deepEqual(G.hsv2rgb(360, 1, 1).map(Math.round), [255, 0, 0], '360° = 0°');
});

test('hazır renkler geçerli ve benzersiz', () => {
  assert.equal(G.BASIC.length, 48);
  for (const c of G.BASIC) assert.ok(G.parseHex(c), c);
  assert.equal(new Set(G.BASIC).size, G.BASIC.length, 'yinelenen renk yok');
  assert.equal(G.BASIC[0], '#000000');
  assert.equal(G.BASIC[7], '#ffffff');
});

test('ayarlar: bozuk değerler varsayılana döner, sınırlar uygulanır', () => {
  const p = X.cleanPrefs({ waters: 'evet', pocket: false, form: 'yok', font: 9, colors: { hbond: 'mavi', clash: '#FF0000', uydurma: '#000000' }, limits: { hbond: 99, ionic: 3.2, hbondNoH: false } });
  assert.deepEqual([p.waters, p.pocket, p.form], [true, false, 'auto']);
  assert.equal(p.font, 1.6, 'yazı boyu sınırlanır');
  assert.deepEqual(p.colors, { clash: '#ff0000' }, 'geçersiz renk ve bilinmeyen anahtar atılır');
  assert.deepEqual(p.limits, { ionic: 3.2, hbondNoH: false }, 'aralık dışı sınır atılır, varsayılanla aynı olan yazılmaz');
  assert.deepEqual(X.cleanPrefs(undefined).limits, {}, 'varsayılanda değişiklik yoktur');
  assert.equal(X.cleanPrefs({ font: 0.1 }).font, 0.7);
});
