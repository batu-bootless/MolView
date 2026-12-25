'use strict';
// Tepkime enerji profili: engeller, hız belirleyen aralık, yerleşim, SVG ve CSV (js/rxn-profile.js)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../../js/rxn-profile.js');

const near = (a, b, t = 1e-9) => assert.ok(Math.abs(a - b) <= t, `${a} ≠ ${b}`);
const PATH = [{
  name: 'A yolu',
  levels: [
    { label: 'Girenler', value: 0 },
    { label: 'GD1', value: 22.4, kind: 'ts' },
    { label: 'Ara ürün', value: -3.1 },
    { label: 'GD2', value: 14.8, kind: 'ts' },
    { label: 'Ürünler', value: -18.2 },
  ],
}];

test('engeller: ileri ve geri, tepkime enerjisi', () => {
  const m = R.metrics(PATH[0].levels);
  assert.equal(m.barriers.length, 2);
  near(m.barriers[0].value, 22.4);
  near(m.barriers[0].back, 22.4 + 3.1); // GD1 → ara ürün
  near(m.barriers[1].value, 14.8 + 3.1);
  near(m.barriers[1].back, 14.8 + 18.2);
  near(m.overall, -18.2);
  near(m.top, 22.4);
  assert.deepEqual(R.metrics([]).barriers, []);
  assert.equal(R.metrics([]).overall, null);
});

test('hız belirleyen aralık: en yüksek geçiş durumu değil, en büyük tırmanış', () => {
  near(R.metrics(PATH[0].levels).span, 22.4);
  const deep = [
    { label: 'G', value: 0 }, { label: 'T1', value: 20, kind: 'ts' },
    { label: 'A', value: -30 }, { label: 'T2', value: 15, kind: 'ts' }, { label: 'U', value: -40 },
  ];
  const m = R.metrics(deep);
  near(m.span, 45);
  assert.equal(m.rate.ts, 'T2');
  assert.equal(m.rate.from, 'A');
  near(m.top, 20); // en yüksek geçiş durumu yine T1
  assert.equal(R.metrics([{ label: 'tek', value: 1 }]).span, null);
});

test('yerleşim: basamaklar eşit aralıklı, yüksek değer yukarıda, ölçek paylaşılır', () => {
  const L = R.layout([...PATH, { name: 'B yolu', levels: [{ label: 'Girenler', value: 0 }, { label: 'GD', value: 30, kind: 'ts' }, { label: 'Ürünler', value: -5 }] }], { width: 800, height: 400 });
  assert.equal(L.steps, 5);
  assert.equal(L.paths.length, 2);
  const [a, b] = L.paths;
  near(a.items[0].x0, b.items[0].x0); // ilk basamak aynı sütunda
  assert.ok(a.items[1].x0 > a.items[0].x0);
  near(a.items[1].x0 - a.items[0].x0, L.slot);
  assert.ok(b.items[1].y < a.items[1].y, 'daha yüksek enerji daha yukarıda');
  near(L.hi, 30);
  near(L.lo, -18.2);
  assert.notEqual(a.color, b.color);
  assert.equal(R.layout([], {}).paths.length, 0);
});

test('SVG: her seviye bir çizgi, geçiş durumu kesikli, başlık ve gösterge', () => {
  const one = R.svg(PATH, { title: 'Deneme', unit: 'kcal/mol', quantity: 'ΔG' });
  assert.match(one, /^<svg xmlns/);
  assert.match(one, /<\/svg>$/);
  assert.equal((one.match(/stroke-width="3\.2"/g) || []).length, 5);
  assert.equal((one.match(/stroke-dasharray="10 3"/g) || []).length, 2); // iki geçiş durumu
  assert.match(one, /Deneme/);
  assert.match(one, /ΔG‡ = 22,4 kcal\/mol/);
  assert.match(one, /ΔGᵣ = -18,2 kcal\/mol/);
  assert.match(one, /Girenler/);
  const two = R.svg([...PATH, { name: 'B yolu', levels: [{ label: 'Girenler', value: 0 }, { label: 'GD', value: 30, kind: 'ts' }] }], {});
  assert.match(two, /A yolu/);
  assert.match(two, /B yolu/); // gösterge
  assert.match(R.svg([], {}), /Seviye yok/);
  // Etiketler kaçırılır
  assert.match(R.svg([{ name: '<x>', levels: [{ label: 'a&b', value: 0 }] }], {}), /a&amp;b/);
});

test('CSV: her seviye bir satır, farklar ve özet', () => {
  const rows = R.csv(PATH, { unit: 'kcal/mol' }).split('\n');
  assert.equal(rows[0].split(',')[0], 'Yol');
  assert.equal(rows.length, 1 + 5 + 2);
  assert.match(rows[2], /GD1,geçiş durumu,22.4,22.4/);
  assert.match(rows[rows.length - 1], /Tepkime enerjisi,,-18.2/);
  assert.match(R.csv([{ name: 'a,b', levels: [{ label: 'x', value: 1 }] }]), /"a,b"/);
});

test('normalize: eksik alanlar tamamlanır', () => {
  const p = R.normalize([{ levels: [{ value: 1 }, { label: 'T', value: 2, kind: 'ts' }, {}] }]);
  assert.equal(p[0].name, 'Yol 1');
  assert.ok(/^#/.test(p[0].color));
  assert.equal(p[0].levels[0].label, '1');
  assert.equal(p[0].levels[0].kind, 'min');
  assert.equal(p[0].levels[1].kind, 'ts');
  assert.ok(Number.isNaN(p[0].levels[2].value));
});
