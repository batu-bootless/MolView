'use strict';
// İlaç benzerliği radar grafiği: eksen aralıkları ve SVG (js/radar.js)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../../js/radar.js');

const of = (list, k) => list.find((a) => a.key === k);

test('aralıkta kalan değerler LO ile HI yarıçapı arasına düşer', () => {
  const a = R.axes({ logP: 2, mw: 300, tpsa: 70, logS: -3, fsp3: 0.5, rotatable: 4 });
  assert.equal(a.length, 6);
  for (const x of a) {
    assert.equal(x.state, 'in', x.key);
    assert.ok(x.r > R.LO && x.r < R.HI, `${x.key} ${x.r}`);
  }
  // Çözünmezlik ve düzlemsellik ters çevrilir: kullanıcı değeri değil, eksen değeri gösterilir
  assert.equal(of(a, 'logS').value, 3);
  assert.equal(of(a, 'fsp3').value, 0.5);
});

test('aralığın dışı işaretlenir; aşırı değerler çemberi taşmaz', () => {
  const a = R.axes({ logP: 7.5, mw: 90, tpsa: 200, logS: -9, fsp3: 0, rotatable: 20 });
  assert.deepEqual(a.map((x) => x.state), ['high', 'low', 'high', 'high', 'high', 'high']);
  for (const x of a) assert.ok(x.r > 0 && x.r <= 1, `${x.key} ${x.r}`);
  assert.equal(of(a, 'mw').r, Math.max(0.04, R.LO + (R.HI - R.LO) * ((90 - 150) / 350)));
});

test('eksik değer boş eksen olur; aspirin altı eksende de aralıkta', () => {
  const a = R.axes({ logP: 1.31, mw: 180.16, tpsa: 63.6, logS: -2.3, fsp3: 0.11, rotatable: 3 });
  assert.deepEqual(a.map((x) => x.state), ['in', 'in', 'in', 'in', 'high', 'in']); // Fsp³ düşük: düzlemsel
  const b = R.axes({ logP: 1, mw: null, tpsa: undefined, logS: NaN, fsp3: 0.5, rotatable: 3 });
  assert.equal(of(b, 'mw').r, null);
  assert.equal(of(b, 'mw').state, null);
});

test('SVG: eksen sayısı, dışarıdaki eksenin işareti, başlık metni', () => {
  const a = R.axes({ logP: 9, mw: 300, tpsa: 70, logS: -3, fsp3: 0.5, rotatable: 4 });
  const s = R.svg(a, { size: 300, title: 'Deneme' });
  assert.match(s, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.equal((s.match(/data-axis=/g) || []).length, 6);
  assert.match(s, /data-axis="logP" data-state="high"/);
  assert.match(s, /aralığın üstünde/);
  assert.match(s, /aralıkta/);
  assert.ok(!/undefined|NaN/.test(s), s.slice(0, 400));
  const b = R.svg(R.axes({ logP: 2, mw: 300, tpsa: 70, logS: -3, fsp3: 0.5, rotatable: null }), { t: (x) => `EN:${x}` });
  assert.match(b, /EN:Esneklik/);
  assert.match(b, /EN:hesaplanamadı/);
  assert.equal((b.match(/<circle/g) || []).length, 10); // beş noktanın her biri hedef + daire
});
