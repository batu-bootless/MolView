'use strict';
/* Ortak grafik (js/plot.js): kullanıcının görünümü, eşit aralıklı okuma, CSV, üstel sayı. */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const P = require('../../js/plot.js');
const PP = require('../../js/plot-props.js');

const line = { name: 'Zarf', x: [0, 1, 2, 3], y: [0, 10, 20, 0] };
const sticks = { name: 'Çizgi', x: [0.5, 2.5], y: [4, 8], sticks: true };

describe('Grafik: görünüm', () => {
  it('kullanıcının görünümü seçeneklerin üstüne biner, özgün seriler değişmez', () => {
    const o = { xLabel: 'x', yLabel: 'y', invertX: true, series: [line, sticks] };
    const q = P.withFormat(o, { title: 'B', xLabel: 'Dalga', invertX: false, yMin: 0, yMax: 5, grid: 'xy', series: { Zarf: { color: '#ff0000', width: 3, dash: 'dot', hidden: true } } }, { fontSize: 14, grid: 'none' });
    assert.equal(q.title, 'B');
    assert.equal(q.xLabel, 'Dalga');
    assert.equal(q.yLabel, 'y');
    assert.equal(q.invertX, false);
    assert.equal(q.grid, 'xy', 'grafiğin kendi ayarı varsayılanı ezer');
    assert.equal(q.fontSize, 14);
    assert.deepEqual(q.fix, { xMin: null, xMax: null, yMin: 0, yMax: 5 });
    assert.deepEqual([q.series[0].color, q.series[0].width, q.series[0].dash, q.series[0].hidden], ['#ff0000', 3, P.DASHES.dot, true]);
    assert.equal(q.series[1].hidden, undefined);
    assert.equal(line.color, undefined);
  });
  it('adsız seri sırasıyla tanınır; geçersiz sayı sınır sayılmaz', () => {
    const q = P.withFormat({ series: [{ x: [], y: [] }] }, { xMin: 'abc', fontSize: 500, series: { '#0': { color: '#00ff00' } } });
    assert.equal(q.series[0].color, '#00ff00');
    assert.equal(q.fix.xMin, null);
    assert.equal(q.fontSize, 28);
  });
  it('kalıcı varsayılanlarda yalnız her grafiğe uyan alanlar durur', () => {
    assert.deepEqual(P.setDefaults({ grid: 'xy', title: 'x', xMin: 3, fontSize: 13 }), { grid: 'xy', fontSize: 13 });
    P.setDefaults(null);
    assert.deepEqual(P.getDefaults(), {});
  });
  it('üstel gösterim', () => {
    assert.equal(P.fmtExp(0.00125, 2).replace(',', '.'), '1.25×10⁻³');
    assert.equal(P.fmtExp(0), '0');
  });
});

describe('Grafik: veri kaydı', () => {
  it('doğrusal ara değerleme; veri aralığının dışı boş', () => {
    assert.deepEqual(P.resample(line, [-1, 0, 0.5, 1.5, 3, 4]), [null, 0, 5, 15, 0, null]);
    assert.deepEqual(P.resample({ x: [3, 1, 2], y: [30, 10, 20] }, [1.5, 2.5]), [15, 25], 'sırasız veri');
  });
  it('seçeneksiz CSV bütün noktaları yazar', () => {
    const t = P.seriesCSV({ xLabel: 'x', series: [line, sticks] }).trim().split('\n');
    assert.equal(t[0], '"x (Zarf)","Zarf","x (Çizgi)","Çizgi"');
    assert.equal(t.length, 5);
    assert.equal(t[1], '0,0,0.5,4');
    assert.equal(t[4], '3,0,,');
  });
  it('aralık, adım ve görünürlük', () => {
    const t = P.seriesCSV({ xLabel: 'x', series: [line, sticks, { name: 'Gizli', x: [0], y: [1], hidden: true }] }, { lo: 1, hi: 2, step: 0.5, visible: true }).trim().split('\n');
    assert.equal(t[0], '"x","Zarf","x (Çizgi)","Çizgi"');
    assert.deepEqual(t.slice(1), ['1,10,,', '1.5,15,,', '2,20,,'], 'çizgiler aralık dışında kaldı');
  });
  it('dosya adı', () => {
    assert.equal(PP.slug('IR şiddeti (km/mol) Işık'), 'ir-siddeti-km-mol-isik');
    assert.equal(PP.slug(''), 'grafik');
  });
});
