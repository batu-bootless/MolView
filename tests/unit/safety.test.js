'use strict';
/* Güvenlik ve mevzuat paketi (data/pack/safety*.pak) ve Türkçe H/P metinleri (data/rules). */
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { ROOT } = require('../helpers/data');

const read = (name) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'data/pack', `${name}.pak`))).toString('utf8'));

describe('Güvenlik ve mevzuat', () => {
  let meta;
  let rows; // cid sırasına göre
  let hp;
  let react;
  before(() => {
    meta = read('safety');
    rows = [];
    for (let s = 0; s < meta.shards; s++) rows.push(...read(`safety-${s}`));
    hp = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/rules/hp-tr.json'), 'utf8'));
    react = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/rules/reactivity.json'), 'utf8'));
  });
  const get = (cid) => {
    const i = meta.cids.indexOf(cid);
    return i < 0 ? null : rows[i];
  };

  it('paket bütünlüğü: en az 20.000 molekül, cid sırası ve satır sayısı tutarlı', () => {
    assert.ok(meta.total >= 20000, `toplam ${meta.total}`);
    assert.equal(meta.cids.length, meta.total);
    assert.equal(rows.length, meta.total);
    for (let i = 1; i < meta.cids.length; i++) assert.ok(meta.cids[i] > meta.cids[i - 1], 'cid artан sırada');
  });

  it('bilinen maddeler doğru sınıflandırılmış', () => {
    const benzen = get(241);
    assert.ok(benzen, 'benzen (241) var');
    assert.deepEqual(benzen.pic.sort(), ['GHS02', 'GHS07', 'GHS08']);
    assert.equal(benzen.sig, 'D');
    for (const h of ['H225', 'H304', 'H340', 'H350', 'H372']) assert.ok(benzen.h.includes(h), `benzen ${h}`);
    assert.equal(benzen.rest, 1, 'benzen Ek XVII kısıtlı');

    const dehp = get(8343);
    assert.ok(dehp && dehp.svhc, 'DEHP (8343) SVHC');
    assert.match(dehp.h.join(','), /H360/);

    assert.equal(get(180).un, 1090, 'aseton UN 1090');
    assert.equal(get(702).un, 1987, 'etanol UN 1987');
  });

  it('kullanılan her H ve P kodunun Türkçe karşılığı var (birleşikler parçalardan)', () => {
    const pText = (c) => hp.P[c] || c.replace(/\[.*?\]/g, '').split('+').map((x) => hp.P[x.trim()]).filter(Boolean).join(' ') || null;
    for (const r of rows) {
      for (const h of r.h || []) assert.ok(hp.H[h] || hp.EUH[h], `karşılıksız ${h}`);
      for (const p of r.p || []) assert.ok(pText(p), `karşılıksız ${p}`);
    }
  });

  it('H/P metinleri Türkçe ve makul uzunlukta', () => {
    assert.match(hp.H.H225, /alevlenir/i);
    assert.match(hp.H.H350, /kanser/i);
    assert.ok(Object.values(hp.H).every((t) => t.length > 3 && t.length < 400));
    assert.ok(Object.values(hp.P).every((t) => t.length > 3 && t.length < 400));
  });

  it('depolama uyumsuzluk matrisi tutarlı (sınıf kimlikleri tanımlı, simetrik tekrar yok)', () => {
    const ids = new Set(react.classes.map((c) => c.id));
    const seen = new Set();
    for (const m of react.matrix) {
      assert.ok(ids.has(m.a) && ids.has(m.b), `tanımsız sınıf ${m.a}/${m.b}`);
      assert.ok(['low', 'medium', 'high'].includes(m.severity));
      assert.ok(m.reason && m.reason.length > 10);
      const key = [m.a, m.b].sort().join('|');
      assert.ok(!seen.has(key), `tekrarlı çift ${key}`);
      seen.add(key);
    }
    // Klasik uyumsuzluk: asit × baz ve oksitleyici × alevlenir
    const has = (a, b) => react.matrix.some((m) => (m.a === a && m.b === b) || (m.a === b && m.b === a));
    assert.ok(has('acid', 'base') && has('ox', 'flam'));
  });
});
