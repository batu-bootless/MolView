'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const F = require('../../js/fig-style.js');

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} ≉ ${b}`);

test('ölçü planı: mm genişlik, 96 px/inç yerleşim, punto → piksel', () => {
  const p = F.plan({ profile: 'tek', dpi: 600, base: 8, aspect: 1.5 });
  assert.equal(p.mm, 85);
  assert.equal(p.dpi, 600);
  near(p.layout[0], (85 / 25.4) * 96, 1, 'yerleşim genişliği');
  near(p.px[0], (85 / 25.4) * 600, 1, 'çıktı piksel genişliği');
  near(p.pt(p.fontSize), 8, 0.1, 'taban yazı puntosu geri çevrilir');
  near(p.mmH, 85 / 1.5, 0.01, 'en boy oranı');
  // Çift sütun: daha geniş yerleşim ve daha çok çıktı pikseli; punto aynı kalır
  const q = F.plan({ profile: 'cift', dpi: 300, base: 8 });
  assert.ok(q.layout[0] > p.layout[0], 'çift sütun yerleşimi daha geniş');
  assert.ok(q.px[0] > p.layout[0], 'çıktı pikseli yerleşimden büyük');
  near(q.pt(q.fontSize), 8, 0.1, 'çift sütunda da 8 punto');
  near(q.px[0], (174 / 25.4) * 300, 1, 'çift sütun 300 nokta/inç');
});

test('plan sınırları: çok dar ve çok geniş şekillerde yerleşim kırpılır, yazı sınırda kalır', () => {
  const dar = F.plan({ mm: 25, base: 6 });
  assert.ok(dar.layout[0] >= 260, 'en küçük yerleşim 260 px');
  const genis = F.plan({ mm: 600, base: 20 });
  assert.ok(genis.layout[0] <= 960, 'en büyük yerleşim 960 px');
  assert.ok(genis.fontSize <= 28 && dar.fontSize >= 7, 'yazı boyu grafiğin sınırları içinde');
  assert.equal(F.plan({ dpi: 123 }).dpi, 600, 'tanınmayan çözünürlük varsayılana düşer');
});

test('renk dizisi: altı renk, sonrakiler çizgi deseniyle ayrılır', () => {
  const c = F.colors(8);
  assert.equal(c.length, 8);
  assert.deepEqual(c.slice(0, 6).map((x) => x.color), F.PALETTE);
  assert.equal(c[6].color, F.PALETTE[0]);
  assert.notEqual(c[6].dash, c[0].dash, 'yedinci eğri aynı renkte ama başka desende');
  assert.equal(new Set(F.colors(6).map((x) => x.color)).size, 6, 'ilk altı renk birbirinden ayrı');
  assert.equal(F.colors(3, 'gri')[0].color, F.GRAYS[0]);
  assert.deepEqual(F.colors(0), []);
});

test('dizide yan yana renkler renk körlüğünde ayrışır, hepsi beyaz zeminde yeterli karşıtlıkta', () => {
  for (let i = 1; i < F.PALETTE.length; i++) {
    const d = F.worstDE(F.PALETTE[i - 1], F.PALETTE[i]);
    assert.ok(d >= 8, `${F.PALETTE[i - 1]} ↔ ${F.PALETTE[i]} ΔE ${d.toFixed(1)} < 8`);
  }
  for (const c of F.PALETTE) assert.ok(F.contrast(c, '#ffffff') >= 3, `${c} karşıtlığı düşük`);
  for (const c of F.PALETTE) { const o = F.oklab(c); assert.ok(Math.hypot(o.a, o.b) >= 0.1, `${c} gri görünüyor`); }
  // Normal görmede de yan yana çiftler ayrık
  for (let i = 1; i < F.PALETTE.length; i++) assert.ok(F.dE(F.PALETTE[i - 1], F.PALETTE[i]) >= 15, `${i}. çift normal görmede yakın`);
});

test('renk araçları: OKLab, renk körlüğü benzetimi, karşıtlık', () => {
  near(F.oklab('#ffffff').L, 1, 0.01, 'beyazın açıklığı');
  near(F.oklab('#000000').L, 0, 0.01, 'siyahın açıklığı');
  assert.equal(F.dE('#ff0000', '#ff0000'), 0);
  assert.ok(F.dE('#ff0000', '#00ff00') > 50);
  // Kırmızı ile yeşil, kırmızı-yeşil körlüğünde birbirine yaklaşır
  assert.ok(F.dE(F.cvd('#d62728', 'deutan'), F.cvd('#2ca02c', 'deutan')) < F.dE('#d62728', '#2ca02c'));
  near(F.contrast('#000000', '#ffffff'), 21, 0.01, 'siyah–beyaz karşıtlığı');
  assert.equal(F.oklab('yok'), null);
  assert.ok(F.redGreen('#d62728', '#2ca02c'), 'kırmızı–yeşil çifti bulunur');
  assert.ok(!F.redGreen('#0072b2', '#d55e00'), 'mavi–kiremit çifti kırmızı–yeşil değil');
});

test('sıralı skala açıktan koyuya tek yönlü, ayrışan skalanın ortası nötr', () => {
  const L = F.SEQ.map((c) => F.oklab(c).L);
  for (let i = 1; i < L.length; i++) assert.ok(L[i] < L[i - 1], `sıralı skala ${i}. adımda yön değiştirdi`);
  const mid = F.DIV[(F.DIV.length - 1) / 2];
  const m = F.oklab(mid);
  assert.ok(Math.hypot(m.a, m.b) < 0.02, 'ayrışan skalanın ortası renksiz');
  const a = F.oklab(F.DIV[0]); const b = F.oklab(F.DIV[F.DIV.length - 1]);
  assert.ok(Math.sign(a.b) !== Math.sign(b.b), 'iki uç karşıt renk');
});

test('biçem: grafiğe uygulanacak görünüm eğri anahtarlarını renklendirir', () => {
  const p = F.plan({ profile: 'cift', base: 9 });
  const f = F.format(p, { keys: ['bir', 'iki', 'üç'] });
  assert.equal(f.bg, '#ffffff');
  assert.equal(f.grid, 'none');
  assert.equal(f.fontSize, p.fontSize);
  assert.equal(f.series['bir'].color, F.PALETTE[0]);
  assert.equal(f.series['üç'].color, F.PALETTE[2]);
  assert.equal(f.series['iki'].width, p.line);
  assert.equal(F.format(p, { keys: ['a'], mode: 'gri' }).series['a'].color, F.GRAYS[0]);
  assert.ok(!F.format(p, {}).series, 'anahtar verilmezse eğrilere dokunulmaz');
});

test('denetim: küçük yazı, çok renk, eksen birimi ve gökkuşağı skalası', () => {
  const p = F.plan({ profile: 'tek', base: 8 });
  const by = (list, id) => list.find((c) => c.id === id);

  const iyi = F.check({ series: [{ name: 'a', color: F.PALETTE[0] }, { name: 'b', color: F.PALETTE[1] }],
    xLabel: 'Süre (ps)', yLabel: 'Enerji (kJ/mol)', legend: true, fontSize: p.fontSize, line: p.line }, p);
  assert.equal(F.worstLevel(iyi), 'iyi');
  assert.match(by(iyi, 'yazi').text, /8 punto/);

  const kucuk = F.check({ series: [], xLabel: 'x (nm)', yLabel: 'y (nm)', fontSize: 5 }, p);
  assert.equal(by(kucuk, 'yazi').level, 'sorun');

  const cok = F.check({ series: Array.from({ length: 9 }, (_, i) => ({ name: `s${i}`, color: F.PALETTE[i % 6] })), xLabel: 'x (nm)', yLabel: 'y (nm)', legend: true, fontSize: p.fontSize }, p);
  assert.equal(by(cok, 'renk-sayisi').level, 'sorun');
  assert.match(by(cok, 'renk-sayisi').text, /9 eğri/);
  const cokDesen = F.check({ series: F.colors(9).map((c, i) => ({ name: `s${i}`, ...c })), xLabel: 'x (nm)', yLabel: 'y (nm)', legend: true, fontSize: p.fontSize }, p);
  assert.equal(by(cokDesen, 'renk-sayisi').level, 'uyari', 'desenle ayrılan çok eğri yalnız uyarı');

  const birimsiz = F.check({ series: [], xLabel: 'Süre', yLabel: '', fontSize: p.fontSize }, p);
  assert.equal(by(birimsiz, 'eksen-x').level, 'uyari');
  assert.equal(by(birimsiz, 'eksen-y').level, 'sorun');

  const skala = F.check({ series: [], xLabel: 'x (nm)', yLabel: 'y (nm)', colormap: 'jet', fontSize: p.fontSize }, p);
  assert.equal(by(skala, 'skala').level, 'sorun');
  assert.equal(by(F.check({ series: [], xLabel: 'x (nm)', yLabel: 'y (nm)', colormap: 'mavi', fontSize: p.fontSize }, p), 'skala').level, 'iyi');

  const yakin = F.check({ series: [{ name: 'a', color: '#2ca02c' }, { name: 'b', color: '#34a832' }], xLabel: 'x (nm)', yLabel: 'y (nm)', legend: true, fontSize: p.fontSize }, p);
  assert.equal(by(yakin, 'renk-korlugu').level, 'sorun');

  // Dizinin kendisi altı eğride de geçer; uzaktaki çift için ayrı uyarı çıkar
  const altı = F.check({ series: F.colors(6).map((c, i) => ({ name: `s${i}`, ...c })), xLabel: 'x (nm)', yLabel: 'y (nm)', legend: true, fontSize: p.fontSize }, p);
  assert.equal(by(altı, 'renk-korlugu').level, 'iyi');
  assert.ok(by(altı, 'renk-uzak'), 'birinci ve altıncı eğri için uyarı');

  const kirmiziYesil = F.check({ series: [{ name: 'a', color: '#d62728' }, { name: 'b', color: '#2ca02c' }], xLabel: 'x (nm)', yLabel: 'y (nm)', legend: true, fontSize: p.fontSize }, p);
  assert.ok(by(kirmiziYesil, 'kirmizi-yesil'));

  const gosterge = F.check({ series: [{ name: 'a', color: F.PALETTE[0] }, { name: 'b', color: F.PALETTE[1] }], xLabel: 'x (nm)', yLabel: 'y (nm)', legend: false, fontSize: p.fontSize }, p);
  assert.equal(by(gosterge, 'gosterge').level, 'uyari');

  const panel = F.check({ series: [], xLabel: 'x (nm)', yLabel: 'y (nm)', fontSize: p.fontSize, panels: 3, letters: false }, p);
  assert.equal(by(panel, 'panel').level, 'uyari');
  assert.equal(by(F.check({ series: [], xLabel: 'x (nm)', yLabel: 'y (nm)', fontSize: p.fontSize, panels: 3, letters: true }, p), 'panel').level, 'iyi');
});

test('gizli eğriler denetime girmez', () => {
  const p = F.plan({});
  const res = F.check({ series: [{ name: 'a', color: '#2ca02c' }, { name: 'b', color: '#34a832', hidden: true }], xLabel: 'x (nm)', yLabel: 'y (nm)', fontSize: p.fontSize }, p);
  assert.ok(!res.some((c) => c.id === 'renk-korlugu'), 'tek görünür eğride renk karşılaştırması yapılmaz');
});

test('çok panelli şekil: ızgara, panel harfleri ve iç içe SVG', () => {
  const p = F.plan({ profile: 'cift', base: 9 });
  const panel = (n) => ({ svg: `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 300 200"><text>${n}</text></svg>` });
  const c = F.compose([panel(1), panel(2), panel(3)], { plan: p, cols: 2 });
  assert.equal(c.cols, 2);
  assert.equal(c.rows, 2);
  assert.ok(c.w <= p.layout[0] && c.w > 0);
  const svg = c.svg();
  assert.equal((svg.match(/<svg /g) || []).length, 4, 'dış çerçeve + üç panel');
  assert.match(svg, />a</);
  assert.match(svg, />b</);
  assert.match(svg, />c</);
  assert.match(svg, new RegExp(`width="${c.cell[0]}" height="${c.cell[1]}"`), 'paneller hücre boyuna getirilir');
  assert.ok(!c.svg().includes('>d<'));

  const buyuk = F.compose([panel(1), panel(2)], { plan: p, cols: 2, harf: 'A' });
  assert.match(buyuk.svg(), />A</);
  const harfsiz = F.compose([panel(1), panel(2)], { plan: p, cols: 2, harf: false });
  assert.ok(!/>a</.test(harfsiz.svg()));
  assert.ok(harfsiz.h < buyuk.h, 'harf yokken üst boşluk da yok');
});

test('çok panelli şekil tuvale çizilir', () => {
  const calls = [];
  const fake = {
    createElement: () => ({
      width: 0, height: 0,
      getContext: () => ({
        scale: () => {}, fillRect: (...a) => calls.push(['rect', ...a]), drawImage: (...a) => calls.push(['img', a[1], a[2]]),
        fillText: (...a) => calls.push(['text', a[0]]), set fillStyle(v) {}, set font(v) {}, set textAlign(v) {}, set textBaseline(v) {},
      }),
    }),
  };
  const p = F.plan({ profile: 'tek' });
  const c = F.compose([{ canvas: { w: 1 } }, { canvas: { w: 2 } }], { plan: p, cols: 2 });
  const cv = c.canvas(fake, 2);
  assert.equal(cv.width, Math.round(c.w * 2));
  assert.equal(calls.filter((k) => k[0] === 'img').length, 2);
  assert.deepEqual(calls.filter((k) => k[0] === 'text').map((k) => k[1]), ['a', 'b']);
});
