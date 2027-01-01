'use strict';
/*
 * Proje alanı: bileşik kaydından getirilen bilgilerin özeti (js/doc-extra.js).
 * Ham kayıt saklanmaz; bozuk veri elenir; eski projeler alanı görmezden gelir.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const Extras = require('../../js/doc-extra.js');

const rec = (over = {}) => ({
  cid: 2519,
  title: 'Caffeine',
  at: '2027-01-01',
  summary: [{ k: 'En ileri aşama', v: 'Onaylı' }, { k: 'İlk onay', v: '1948' }],
  sections: ['Endikasyon', 'İlaç sınıfları'],
  families: [{ id: 'nmr-1h', label: '¹H NMR', count: 20 }, { id: 'gc-ms', label: 'GC-MS', count: 168 }],
  records: ['nmr-1h-1'],
  ...over,
});

describe('Proje alanı: bileşik bilgisi özeti', () => {
  it('geçerli özet saklanır ve projeye yazılır', () => {
    const x = Extras.clean({ facts: rec() });
    assert.equal(x.facts.cid, 2519);
    assert.equal(x.facts.summary.length, 2);
    assert.deepEqual(x.facts.families[1], { id: 'gc-ms', label: 'GC-MS', count: 168 });
    assert.equal(Extras.empty(x), false, 'yalnız bilgi özeti olan belge boş sayılmaz');
  });

  it('kayıt numarası yoksa ya da bozuksa alan düşer', () => {
    assert.equal(Extras.clean({ facts: rec({ cid: 'abc' }) }).facts, null);
    assert.equal(Extras.clean({ facts: rec({ cid: -3 }) }).facts, null);
    assert.equal(Extras.clean({ facts: null }).facts, null);
    assert.equal(Extras.clean({}).facts, null);
  });

  it('içi boş özet saklanmaz', () => {
    assert.equal(Extras.clean({ facts: { cid: 2519, summary: [], sections: [], families: [] } }).facts, null);
  });

  it('uzun ve bozuk içerik kırpılır, ham kayıt geçmez', () => {
    const x = Extras.clean({
      facts: rec({
        title: 'x'.repeat(500),
        summary: Array.from({ length: 50 }, (_, i) => ({ k: `a${i}`, v: 'b'.repeat(400) })),
        sections: Array.from({ length: 90 }, (_, i) => `b${i}`),
        families: Array.from({ length: 60 }, (_, i) => ({ id: `f${i}`, label: 'L', count: -5 })),
        records: Array.from({ length: 90 }, (_, i) => `r${i}`),
        json: { Record: { Section: [] } },
      }),
    });
    assert.equal(x.facts.title.length, 160);
    assert.equal(x.facts.summary.length, 12);
    assert.equal(x.facts.summary[0].v.length, 160);
    assert.equal(x.facts.sections.length, 40);
    assert.equal(x.facts.families.length, 30);
    assert.equal(x.facts.families[0].count, 0, 'eksi sayı sıfırlanır');
    assert.equal(x.facts.records.length, 40);
    assert.equal(x.facts.json, undefined, 'ham kayıt saklanmaz');
  });

  it('projeye Türkçe alan adıyla yazılır ve geri okunur', () => {
    const x = Extras.clean({ facts: rec() });
    const packed = { bilesikBilgi: x.facts };
    const back = Extras.unpack(packed, 24);
    assert.deepEqual(back.facts, x.facts);
    assert.equal(Extras.unpack({}, 24).facts, null, 'eski projede alan yok');
  });

  it('atomlar değişince özet korunur (atom dizini tutmaz)', () => {
    const x = Extras.clean({ facts: rec() });
    const a = [{ el: 'C', x: 0, y: 0, z: 0 }];
    const b = [{ el: 'C', x: 0, y: 0, z: 0 }, { el: 'O', x: 1, y: 0, z: 0 }];
    assert.deepEqual(Extras.remap(x, a, b).facts, x.facts);
  });
});
