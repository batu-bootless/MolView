'use strict';
// js/table-charts.js: sütun istatistikleri, histogram, bağıntı
const { test } = require('node:test');
const assert = require('node:assert');
const T = require('../../js/table-charts.js');

const close = (a, b, eps, m) => assert.ok(Math.abs(a - b) <= eps, `${m || ''} ${a} ≠ ${b}`);

test('istatistikler: çeyrekler, ortalama, sapma, aykırı değer, boş hücre', () => {
  const s = T.stats([1, 2, 3, 4, 5, 6, 7, 8, 9, 100, '', null]);
  assert.equal(s.n, 10);
  assert.equal(s.missing, 2);
  assert.equal(s.min, 1);
  assert.equal(s.max, 100);
  close(s.median, 5.5, 1e-9);
  close(s.q1, 3.25, 1e-9);
  close(s.q3, 7.75, 1e-9);
  close(s.mean, 14.5, 1e-9);
  close(s.sd, 30.1523907, 1e-6);
  assert.deepEqual(s.outliers, [100]);
  assert.equal(s.lo, 1);
  assert.equal(s.hi, 9, 'bıyık, sınırın kendisine değil içindeki en uç değere gider');
  // Türkçe ondalık ve eksi işareti okunur
  assert.equal(T.num('−3,5'), -3.5);
  assert.equal(T.num('1.234'), 1.234); // tablo ekranıyla aynı kural
  assert.equal(T.num('0.123'), 0.123);
  assert.equal(T.num('1.234,5'), 1234.5);
  assert.equal(T.num('abc'), null);
  const bos = T.stats(['', null, 'x']);
  assert.equal(bos.n, 0);
  assert.equal(bos.median, null);
});

test('histogram: bütün satırlar bir kutuda sayılır, kural seçilir', () => {
  const h = T.histogram([1, 1, 2, 2, 3, 3, 4, 4]);
  assert.equal(h.counts.reduce((a, b) => a + b, 0), 8);
  assert.ok(h.counts.length >= 2);
  assert.equal(h.rule, '√n');
  const cok = T.histogram(Array.from({ length: 2000 }, (_, i) => Math.tan(((i + 0.5) / 2000 - 0.5) * 2.6)));
  assert.equal(cok.rule, 'Freedman–Diaconis');
  assert.equal(cok.counts.reduce((a, b) => a + b, 0), 2000);
  close(h.edges[0], 1, 1e-9);
  close(h.edges[h.edges.length - 1], 4, 1e-9);
  const sabit = T.histogram([5, 5, 5, 5]); // yayılım yok → Sturges
  assert.equal(sabit.rule, 'Sturges');
  assert.equal(sabit.counts.reduce((a, b) => a + b, 0), 4);
  const elle = T.histogram([1, 2, 3, 4, 5, 6], { bins: 3 });
  assert.equal(elle.counts.length, 3);
  assert.deepEqual(elle.counts, [2, 2, 2]);
});

test('Pearson ve Spearman: doğrusal, tek yönlü ve bağımsız sütunlar', () => {
  close(T.pearson([1, 2, 3, 4], [2, 4, 6, 8]), 1, 1e-12, 'tam doğrusal');
  close(T.pearson([1, 2, 3, 4], [8, 6, 4, 2]), -1, 1e-12, 'ters');
  // Tek yönlü ama eğri: sıra bağıntısı 1, doğrusal bağıntı daha küçük
  const x = [1, 2, 3, 4, 5];
  const y = x.map((v) => v ** 3);
  assert.equal(T.spearman(x, y), 1);
  assert.ok(T.pearson(x, y) < 0.99);
  // Eşit değerler: sıralar ortalanır, hata vermez
  assert.ok(Number.isFinite(T.spearman([1, 1, 2, 3], [2, 2, 3, 4])));
  assert.equal(T.pearson([1, 2], [2, 4]), null, 'üç noktadan az');
  assert.equal(T.pearson([1, 1, 1, 1], [1, 2, 3, 4]), null, 'sabit sütun');
});

test('eşleşen satırlar: boş hücreler atlanır, satır numarası korunur', () => {
  const p = T.pairs([1, '', 3, 'x', 5], [2, 9, 6, 1, '']);
  assert.deepEqual(p.map((q) => q.i), [0, 2]);
  assert.deepEqual(p.map((q) => [q.x, q.y]), [[1, 2], [3, 6]]);
});

test('korelasyon matrisi: köşegen 1, bakışımlı', () => {
  const cols = [
    { label: 'a', values: [1, 2, 3, 4, 5] },
    { label: 'b', values: [2, 4, 6, 8, 10] },
    { label: 'c', values: [5, 3, 4, 1, 2] },
  ];
  const { keys, m } = T.corrMatrix(cols);
  assert.deepEqual(keys, ['a', 'b', 'c']);
  for (let i = 0; i < 3; i++) assert.equal(m[i][i], 1);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) close(m[i][j], m[j][i], 1e-12);
  close(m[0][1], 1, 1e-12);
  close(m[0][2], -0.8, 1e-12);
});
