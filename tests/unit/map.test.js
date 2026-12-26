'use strict';
// Kütüphane haritası: PCA, k-ortalamalar, siluet, klasik MDS
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const MAP = require('../../js/map.js');

describe('Harita: PCA', () => {
  it('sentetik veride birinci bileşen değişimin yönünü bulur', () => {
    // y = 2x doğrusu üstünde noktalar: tek bileşen her şeyi açıklar
    const m = [];
    for (let i = 0; i < 20; i += 1) m.push([i, 2 * i]);
    const p = MAP.pca(m, { k: 2, scale: false });
    assert.equal(p.scores.length, 20);
    assert.ok(p.explained[0] > 0.999, `birinci bileşen ${p.explained[0]}`);
    assert.equal(p.eigen.length, 1, 'sönen ikinci bileşen atılır');
    assert.equal(p.scores[0].length, 2, 'puanlar yine iki boyutlu (ikincisi sıfır)');
    assert.equal(p.scores[5][1], 0);
    const l = p.loadings[0].map((x) => Math.abs(x));
    assert.ok(Math.abs(l[1] / l[0] - 2) < 0.01, 'yük vektörü y = 2x doğrusunu izler');
  });

  it('ölçekleme açık: birimleri farklı sütunlar eşit ağırlıkta', () => {
    const m = [[1, 1000], [2, 2000], [3, 1000], [4, 2000], [5, 1000], [6, 2000]];
    const p = MAP.pca(m, { k: 2, scale: true });
    assert.ok(p.explained[0] + p.explained[1] > 0.99);
    assert.ok(p.explained[0] < 0.9, 'büyük sayılı sütun tek başına baskın değil');
  });

  it('iki kümeli veride kümeler birinci bileşende ayrışır', () => {
    const m = [];
    for (let i = 0; i < 10; i += 1) m.push([0 + (i % 3) * 0.1, 0 + (i % 2) * 0.1]);
    for (let i = 0; i < 10; i += 1) m.push([10 + (i % 3) * 0.1, 10 + (i % 2) * 0.1]);
    const p = MAP.pca(m, { k: 2 });
    const a = p.scores.slice(0, 10).map((s) => s[0]);
    const b = p.scores.slice(10).map((s) => s[0]);
    assert.ok(Math.max(...a) < Math.min(...b) || Math.max(...b) < Math.min(...a), 'kümeler çakışmaz');
  });
});

describe('Harita: k-ortalamalar ve siluet', () => {
  const pts = [[0, 0], [0.1, 0], [0, 0.1], [5, 5], [5.1, 5], [5, 5.1]];
  it('aynı tohumla aynı sonuç, iyi ayrılmış kümeleri bulur', () => {
    const a = MAP.kmeans(pts, 2, { seed: 3 });
    const b = MAP.kmeans(pts, 2, { seed: 3 });
    assert.deepEqual(a.labels, b.labels, 'belirlenimci');
    assert.equal(new Set(a.labels).size, 2);
    assert.equal(a.labels[0], a.labels[1]);
    assert.equal(a.labels[0], a.labels[2]);
    assert.notEqual(a.labels[0], a.labels[3]);
    assert.equal(a.labels[3], a.labels[5]);
  });

  it('siluet iyi ayrımda 1\'e yakın', () => {
    const km = MAP.kmeans(pts, 2, { seed: 3 });
    const s = MAP.silhouette(pts, km.labels);
    assert.ok(s > 0.9, `siluet ${s}`);
  });

  it('küme sayısı nokta sayısını aşarsa boş küme üretmez', () => {
    const km = MAP.kmeans([[0, 0], [1, 1]], 5, { seed: 1 });
    assert.equal(km.labels.length, 2);
    assert.ok(new Set(km.labels).size <= 2);
  });
});

describe('Harita: MDS', () => {
  it('3-4-5 üçgeninin uzaklıkları iki boyutta tam geri gelir', () => {
    const d = [[0, 3, 5], [3, 0, 4], [5, 4, 0]];
    const r = MAP.mds(d, { k: 2 });
    const dist = (a, b) => Math.hypot(r.points[a][0] - r.points[b][0], r.points[a][1] - r.points[b][1]);
    assert.ok(Math.abs(dist(0, 1) - 3) < 1e-6);
    assert.ok(Math.abs(dist(1, 2) - 4) < 1e-6);
    assert.ok(Math.abs(dist(0, 2) - 5) < 1e-6);
  });

  it('uzaklık dizeyi bakışımlı ve köşegeni sıfır', () => {
    const d = MAP.distances([[0, 0], [3, 4]]);
    assert.equal(d[0][0], 0);
    assert.equal(d[0][1], 5);
    assert.deepEqual(d[0][1], d[1][0]);
  });
});
