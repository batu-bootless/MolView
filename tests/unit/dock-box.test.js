'use strict';
/*
 * Arama kutusu geometrisi (js/dock-box.js): sığdırma, hacim, ızgara noktası, uyarılar,
 * yüz tutamakları ve yüz sürükleme hesabı. Motorun kendi kuralları ölçüt alınır:
 * ızgara aralığı 0,375 Å, n_voxels = ceil(kenar/aralık), 27 000 Å³ üstü uyarı, autobox = +4 Å.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const Box = require('../../js/dock-box.js');

describe('Yerleştirme arama kutusu', () => {
  it('sığdırma: her yönde 4 Å dolgu, 0,5 Å adım, 12–40 Å sınırı', () => {
    const b = Box.fit([{ x: 0, y: 0, z: 0 }, { x: 10, y: 4, z: 6 }], { pad: 4 });
    assert.deepEqual([b.cx, b.cy, b.cz], [5, 2, 3], 'merkez sınır kutusunun ortası');
    assert.equal(b.sx, 18, '10 + 2×4');
    assert.equal(b.sy, 12, '4 + 8 = 12, alt sınıra eşit');
    assert.equal(b.sz, 14, '6 + 8');
    const tiny = Box.fit([{ x: 0, y: 0, z: 0 }], { pad: 1 });
    assert.equal(tiny.sx, 12, 'tek nokta: alt sınır');
    const huge = Box.fit([{ x: -40, y: 0, z: 0 }, { x: 40, y: 0, z: 0 }], { pad: 4 });
    assert.equal(huge.sx, 40, 'üst sınır 40 Å');
  });

  it('kenar sınırları: 6 Å altına inmez, 40 Å üstüne çıkmaz', () => {
    assert.equal(Box.make({ cx: 0, cy: 0, cz: 0, sx: 1, sy: 100, sz: 20 }).sx, 6);
    assert.equal(Box.make({ cx: 0, cy: 0, cz: 0, sx: 1, sy: 100, sz: 20 }).sy, 40);
  });

  it('hacim ve ızgara noktası: n = ceil(kenar/aralık)', () => {
    const b = Box.make({ cx: 0, cy: 0, cz: 0, sx: 20, sy: 20, sz: 20 });
    assert.equal(Box.volume(b), 8000);
    const v = Box.voxels(b, 0.375);
    assert.equal(v.nx, Math.ceil(20 / 0.375), '20/0,375 yukarı yuvarlanır');
    assert.equal(v.nx, 54);
    assert.equal(v.points, 55 ** 3, 'harita noktası (n+1)³');
    assert.equal(Box.voxels(b, 1).nx, 20, 'aralık 1 Å');
  });

  it('kapsama: kutu içi/dışı atom sayısı', () => {
    const b = Box.make({ cx: 0, cy: 0, cz: 0, sx: 10, sy: 10, sz: 10 });
    assert.ok(Box.contains(b, { x: 4.9, y: 0, z: 0 }));
    assert.ok(!Box.contains(b, { x: 5.1, y: 0, z: 0 }));
    assert.equal(Box.outside(b, [{ x: 0, y: 0, z: 0 }, { x: 9, y: 0, z: 0 }, { x: 0, y: 9, z: 0 }]), 2);
  });

  it('uyarılar: büyük hacim, dar kenar, dışarıda atom, sıfır kenar', () => {
    const big = Box.warnings(Box.make({ cx: 0, cy: 0, cz: 0, sx: 40, sy: 40, sz: 40 }), {});
    assert.equal(big.length, 1);
    assert.equal(big[0].level, 'warn');
    assert.match(big[0].text, /hacmi/);
    const narrow = Box.warnings(Box.make({ cx: 0, cy: 0, cz: 0, sx: 12, sy: 12, sz: 12 }), { ligandSpan: 14 });
    assert.ok(narrow.some((w) => /en uzun ekseni/.test(w.text)), 'ligand sığmıyor uyarısı');
    // Kurulan konformer kutunun dışındadır: bu olağan durum uyarı değil bilgi satırıdır
    const out = Box.warnings(Box.make({ cx: 0, cy: 0, cz: 0, sx: 12, sy: 12, sz: 12 }), { outside: 3 });
    const note = out.find((w) => /kutunun dışında kuruldu/.test(w.text));
    assert.ok(note, 'kutu dışı bilgisi yok');
    assert.equal(note.level, 'note');
    assert.match(note.text, /3 ağır atom/);
    const bad = Box.warnings({ cx: 0, cy: 0, cz: 0, sx: 0, sy: 12, sz: 12 }, {});
    assert.equal(bad[0].level, 'error');
    assert.equal(Box.warnings(Box.make({ cx: 0, cy: 0, cz: 0, sx: 22, sy: 22, sz: 22 }), {}).length, 0, 'olağan kutuda uyarı yok');
  });

  it('tutamaklar: altı yüz ortası ve merkez', () => {
    const b = Box.make({ cx: 1, cy: 2, cz: 3, sx: 10, sy: 20, sz: 30 });
    const h = Box.handles(b);
    assert.equal(h.length, 7);
    const xp = h.find((q) => q.id === 'x+');
    assert.deepEqual(xp.at, [6, 2, 3], 'x+ yüzü merkezde');
    const zm = h.find((q) => q.id === 'z-');
    assert.deepEqual(zm.at, [1, 2, -12]);
    assert.deepEqual(h.find((q) => q.id === 'c').at, [1, 2, 3]);
  });

  it('yüz sürükleme: karşı yüz yerinde kalır, kenar ve merkez birlikte değişir', () => {
    const b = Box.make({ cx: 0, cy: 0, cz: 0, sx: 20, sy: 20, sz: 20 });
    const grow = Box.resizeFace(b, 'x+', 4);
    assert.equal(grow.sx, 24, 'kenar 4 Å büyür');
    assert.equal(grow.cx, 2, 'merkez yarısı kadar kayar');
    assert.equal(Box.bounds(grow).min.x, Box.bounds(b).min.x, 'karşı yüz sabit');
    const shrink = Box.resizeFace(b, 'x-', 4);
    assert.equal(shrink.sx, 16, 'eksi yüz içeri itilince kenar küçülür');
    assert.equal(Box.bounds(shrink).max.x, Box.bounds(b).max.x, 'karşı yüz sabit');
    const sym = Box.resizeFace(b, 'x+', 3, { symmetric: true });
    assert.equal(sym.sx, 26, 'simetrik: iki yüz birden');
    assert.equal(sym.cx, 0, 'merkez durur');
    assert.equal(Box.resizeFace(b, 'x+', 1.3).sx, 21.5, '0,5 Å adımına yuvarlanır');
    assert.equal(Box.resizeFace(b, 'x+', 1.3, { step: 0 }).sx, 21.3, 'Shift: serbest');
    const floor = Box.resizeFace(b, 'x-', 40);
    assert.equal(floor.sx, Box.MIN_SIZE, 'alt sınıra kırpılır');
    assert.equal(Box.bounds(floor).max.x, Box.bounds(b).max.x, 'kırpmada da karşı yüz sabit');
  });

  it('taşıma: merkez kayar, kenarlar durur', () => {
    const b = Box.make({ cx: 0, cy: 0, cz: 0, sx: 20, sy: 20, sz: 20 });
    const m = Box.moveBy(b, [1.3, -2.2, 0]);
    assert.deepEqual([m.cx, m.cy, m.cz], [1.5, -2, 0], '0,5 Å adımı');
    assert.deepEqual([m.sx, m.sy, m.sz], [20, 20, 20]);
  });

  it('köşeler ve kenarlar: 8 köşe, kenar uzunlukları kutuya eşit', () => {
    const b = Box.make({ cx: 0, cy: 0, cz: 0, sx: 10, sy: 12, sz: 14 });
    const c = Box.corners(b);
    assert.equal(c.length, 8);
    const span = (k) => Math.max(...c.map((p) => p[k])) - Math.min(...c.map((p) => p[k]));
    assert.deepEqual([span(0), span(1), span(2)], [10, 12, 14]);
  });
});
