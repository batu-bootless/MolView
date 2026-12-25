'use strict';
/* Ortak grafik (js/plot.js): kullanıcının görünümü, eşit aralıklı okuma, CSV, üstel sayı. */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const P = require('../../js/plot.js');
require('../../js/image-io.js');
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

describe('Grafik: dikey eksen adı', () => {
  it('sığmazsa ortaya en yakın boşluktan iki satıra bölünür', () => {
    assert.deepEqual(P.wrapTitle('Sıcaklık (K)', 22), ['Sıcaklık (K)']);
    assert.deepEqual(P.wrapTitle('Enerji (kcal/mol, ilk toplam enerjiye göre)', 22), ['Enerji (kcal/mol, ilk', 'toplam enerjiye göre)']);
    assert.deepEqual(P.wrapTitle('BoşluksuzÇokUzunBirAd', 5), ['BoşluksuzÇokUzunBirAd']);
    assert.deepEqual(P.wrapTitle('', 5), []);
  });
});

describe('Grafik: nokta işaretleri', () => {
  it('sık noktalar yalnız çizgi olur; yakınlaştırınca, istenince ve çizgisiz seride görünür', () => {
    assert.equal(P.showsMarkers({}, 40, 420), true);
    assert.equal(P.showsMarkers({}, 250, 420), false);
    assert.equal(P.showsMarkers({ markers: true }, 250, 420), false);
    assert.equal(P.showsMarkers({ markers: false }, 5, 420), false);
    assert.equal(P.showsMarkers({ line: false }, 250, 420), true);
    const s = (w) => P.withFormat({ series: [{ name: 'T', x: [1], y: [1] }] }, { series: { T: w } }).series[0];
    assert.equal(P.showsMarkers(s({ markers: true }), 250, 420), true, 'kullanıcı açtı');
    assert.equal(P.showsMarkers(s({ markers: false }), 5, 420), false, 'kullanıcı kapattı');
  });
});

describe('Grafik: görüntü kaydı', () => {
  const q = { format: 'tiff', width: '8,5', height: '', unit: 'cm', dpi: '600' };
  it('istenen genişlik ve çözünürlükten piksel; yerleşim fiziksel boyuta göre', () => {
    const s = PP.imageSize(q, [640, 400]);
    assert.deepEqual([s.vector, s.width, s.height, s.dpi, s.limited], [false, 2008, 1255, 600, false]);
    assert.deepEqual(s.layout, [321, 201], '8,5 cm = 321 × 1/96 inç: 11 piksellik yazı basılınca 8 punto');
    assert.ok(Math.abs(s.cm[0] - 8.5) < 0.01 && Math.abs(s.cm[1] - 5.31) < 0.01);
    assert.equal(PP.imageSize({ ...q, width: '3', unit: 'in', dpi: '300' }, [640, 360]).width, 900);
    const px = PP.imageSize({ ...q, width: '1200', unit: 'px', dpi: '300' }, [640, 480]);
    assert.deepEqual([px.width, px.height, px.layout[0]], [1200, 900, 384]);
    assert.ok(PP.imageSize({ ...q, width: '200' }, [640, 360]).limited, 'üst sınır');
    assert.equal(PP.imageSize({ ...q, width: '80' }, [640, 360]).layout[0], 960, 'afişte grafik bütünüyle büyür');
  });
  it('yükseklik: boşsa ekrandaki oran (çok basık olmaz), verilirse o', () => {
    assert.ok(Math.abs(PP.imageSize(q, [1000, 400]).cm[1] - 5.1) < 0.01, 'en az 0,6');
    const s = PP.imageSize({ ...q, height: '8,5' }, [1000, 400]);
    assert.deepEqual([s.width, s.height, ...s.layout], [2008, 2008, 321, 321]);
  });
  it('vektör biçimlerde boyut noktayla, çözünürlük gerekmez', () => {
    const s = PP.imageSize({ format: 'eps', width: '4', height: '2', unit: 'in', dpi: '' }, [400, 200]);
    assert.deepEqual([s.vector, s.width, s.height, ...s.layout], [true, 288, 144, 384, 192]);
  });
  it('geçersiz değerler', () => {
    for (const bad of [{ width: '' }, { width: '-3' }, { width: 'on' }, { dpi: '5' }, { dpi: '' }, { height: 'x' }, { height: '0,1' }, { format: 'svg', width: '0,1' }]) assert.equal(PP.imageSize({ ...q, ...bad }, [640, 360]), null, JSON.stringify(bad));
  });
  it('SVG dosyası istenen fiziksel boyutu taşır', async () => {
    const plot = { toSVG: (w, h) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-size="11">\n<rect width="100%" height="100%"/></svg>` };
    const o = { format: 'svg', width: '4', height: '2', unit: 'in' };
    const f = await PP.imageFile(plot, o, PP.imageSize(o, [400, 200]));
    assert.deepEqual([f.kind, f.ext], ['text', 'svg']);
    assert.ok(f.data.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="288.00pt" height="144.00pt" viewBox="0 0 384 192"'), f.data.slice(0, 120));
    assert.ok(f.data.includes('<rect width="100%"'));
  });
});
