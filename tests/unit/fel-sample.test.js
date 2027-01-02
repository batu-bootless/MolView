'use strict';
/* Açık molekülden örnekleme: plan, yeniden üretilebilirlik, yapının bozulmaması, kayıt. */
const test = require('node:test');
const assert = require('node:assert');

require('../../js/mini-md.js');
const S = require('../../js/fel-sample.js');

/* n-bütan iskeleti (ağır atomlar): C1–C2–C3–C4 */
const ATOMS = [
  { el: 'C', x: 0, y: 0, z: 0 },
  { el: 'C', x: 1.52, y: 0, z: 0 },
  { el: 'C', x: 2.03, y: 1.43, z: 0 },
  { el: 'C', x: 3.55, y: 1.43, z: 0 },
];
const NB = [[1], [0, 2], [1, 3], [2]];
const d = (f, i, j) => Math.hypot(f[3 * i] - f[3 * j], f[3 * i + 1] - f[3 * j + 1], f[3 * i + 2] - f[3 * j + 2]);

test('plan: sınırlar uygulanır ve kare sayısı adım/aralıktan çıkar', () => {
  const p = S.plan({ T: 350, steps: 10000, stride: 25, equil: 500, dt: 1, seed: 7 });
  assert.strictEqual(p.frames, Math.floor((10000 - 500) / 25));
  assert.strictEqual(p.T, 350);
  assert.strictEqual(p.seed, 7);
  const big = S.plan({ steps: 1e9, stride: 1 });
  assert.ok(big.frames <= S.LIM.frames, 'kare sayısı üst sınırı aşmaz');
  assert.strictEqual(big.steps, big.equil + big.frames * big.stride, 'adım sayısı kare sayısıyla tutarlı');
  const small = S.plan({ steps: 10, stride: 100 });
  assert.ok(small.stride <= small.steps, 'aralık adım sayısını geçmez');
  assert.strictEqual(S.plan({}).T, 400, 'varsayılan sıcaklık');
});

test('örnekleme: planlanan kadar kare üretir, değerler sonlu', () => {
  const r = S.run(ATOMS, NB, () => 1, { T: 400, steps: 4000, stride: 40, equil: 400, seed: 3 });
  assert.strictEqual(r.frames.length, r.meta.frames);
  assert.ok(r.frames.length > 50, `kare sayısı: ${r.frames.length}`);
  for (const f of r.frames) {
    assert.strictEqual(f.length, 12);
    for (const v of f) assert.ok(Number.isFinite(v), 'koordinat sonlu');
  }
  assert.ok(r.times[0] > 0 && r.times.at(-1) > r.times[0], 'zaman artar');
});

test('örnekleme: aynı tohum aynı kareleri, başka tohum başka kareleri verir', () => {
  const o = { T: 400, steps: 1200, stride: 40, equil: 200 };
  const a = S.run(ATOMS, NB, () => 1, { ...o, seed: 11 });
  const b = S.run(ATOMS, NB, () => 1, { ...o, seed: 11 });
  const c = S.run(ATOMS, NB, () => 1, { ...o, seed: 12 });
  assert.deepStrictEqual([...a.frames.at(-1)], [...b.frames.at(-1)], 'aynı tohum birebir aynı');
  assert.notDeepStrictEqual([...a.frames.at(-1)], [...c.frames.at(-1)], 'başka tohum başka yörünge');
});

test('örnekleme: yapı dağılmaz, bağ uzunlukları makul kalır', () => {
  const r = S.run(ATOMS, NB, () => 1, { T: 500, steps: 6000, stride: 30, equil: 500, seed: 5 });
  for (const f of r.frames) {
    for (const [i, j] of [[0, 1], [1, 2], [2, 3]]) {
      const b = d(f, i, j);
      assert.ok(b > 1.1 && b < 2.1, `bağ uzunluğu ${b.toFixed(2)} Å sınırlar içinde`);
    }
  }
  assert.ok(r.meta.meanT > 200 && r.meta.meanT < 900, `ortalama sıcaklık ${Math.round(r.meta.meanT)} K hedefin çevresinde`);
});

test('örnekleme: burulma açısı gerçekten değişir (yüzey için örnekleme var)', () => {
  const tors = (f) => {
    const v = (i, j) => [0, 1, 2].map((k) => f[3 * j + k] - f[3 * i + k]);
    const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const [b1, b2, b3] = [v(0, 1), v(1, 2), v(2, 3)];
    const [n1, n2] = [cr(b1, b2), cr(b2, b3)];
    const m = cr(n1, b2.map((x) => x / Math.hypot(...b2)));
    return (Math.atan2(dt(m, n2), dt(n1, n2)) * 180) / Math.PI;
  };
  const r = S.run(ATOMS, NB, () => 1, { T: 600, steps: 8000, stride: 25, equil: 500, seed: 9 });
  const a = r.frames.map(tors);
  const span = Math.max(...a) - Math.min(...a);
  assert.ok(span > 15, `burulma açısı aralığı ${span.toFixed(1)}° — örnekleme tek noktada donmuyor`);
});

test('üreteç: istenen yerde durdurulabilir', () => {
  let n = 0;
  for (const q of S.stream(ATOMS, NB, () => 1, { steps: 100000, stride: 20, equil: 0, seed: 2 })) {
    n++;
    assert.ok(q.n > n, 'toplam kare sayısı bilinir');
    if (n === 3) break;
  }
  assert.strictEqual(n, 3, 'döngüden çıkınca örnekleme durur');
});

test('kayıt: yöntem, ayarlar ve sınır metni birlikte taşınır', () => {
  const r = S.run(ATOMS, NB, () => 1, { T: 450, steps: 1000, stride: 50, equil: 100, seed: 4 });
  const m = r.meta;
  assert.strictEqual(m.engine, 'Uygulama içi yalın kuvvet alanı');
  assert.strictEqual(m.T, 450);
  assert.strictEqual(m.seed, 4);
  assert.ok(m.length > 0, 'süre ps olarak yazılır');
  assert.ok(/nicel değildir/.test(m.note), 'sınır metni nicel olmadığını söyler');
  assert.ok(/çözücü yoktur/.test(m.note) && /Hesap ekranındaki dinamiği/.test(m.note), 'eksikler ve nicel yol yazılı');
  assert.strictEqual(m.note, S.NOTE);
});

test('örnekleme: büyük yapı ve tek atom reddedilir', () => {
  assert.throws(() => S.build([{ el: 'C', x: 0, y: 0, z: 0 }], [[]]), /en az iki atom/);
  const big = Array.from({ length: S.LIM.atoms + 1 }, (_, i) => ({ el: 'C', x: i * 1.5, y: 0, z: 0 }));
  assert.throws(() => S.build(big, big.map(() => [])), /Hesap ekranındaki dinamiği/);
});

test('değişken adayları: dönebilen burulma bulunur, halka içi bağ sayılmaz', () => {
  /* siklopropan benzeri halka: üç atom, hepsi birbirine bağlı → dönebilen bağ yok */
  const ring = [{ el: 'C', x: 0, y: 0, z: 0 }, { el: 'C', x: 1.5, y: 0, z: 0 }, { el: 'C', x: 0.75, y: 1.3, z: 0 }];
  assert.strictEqual(S.torsions(ring, [[1, 2], [0, 2], [0, 1]]).length, 0, 'halka bağı dönmez');
  assert.ok(S.inRing([[1, 2], [0, 2], [0, 1]], 0, 1), 'bağ halkanın içinde');
  const t = S.torsions(ATOMS, NB);
  assert.strictEqual(t.length, 1, 'bütanda bir dönebilen bağ');
  assert.deepStrictEqual(t[0], [0, 1, 2, 3]);
  assert.strictEqual(S.torsions(ATOMS, NB, () => 2).length, 0, 'çift bağ dönmez');
});

test('değişken çizelgesi: sütunlar, dönem bilgisi ve sıralama', () => {
  const r = S.run(ATOMS, NB, () => 1, { T: 500, steps: 3000, stride: 30, equil: 300, seed: 6 });
  const c = S.colvar(r.frames, r.times, ATOMS, NB, () => 1);
  assert.match(c.text, /^#! FIELDS time burulma1/m, 'ilk sütun burulma');
  assert.match(c.text, /#! SET min_burulma1 -180/, 'dönem bildirilir');
  assert.match(c.text, /#! SET unit_burulma1 °/, 'birim bildirilir');
  const rows = c.text.trim().split('\n').filter((l) => !l.startsWith('#'));
  assert.strictEqual(rows.length, r.frames.length, 'her kare bir satır');
  assert.strictEqual(rows[0].split(' ').length, c.axes.length + 1, 'zaman ve her değişken birer sütun');
  assert.ok(c.axes.length >= 2, 'tek burulmalı yapıda ikinci eksen için geometrik değişken eklenir');
  assert.strictEqual(c.axes[0].unit, '°');
  assert.strictEqual(c.axes[0].period, 'deg');
  for (const l of rows) for (const v of l.split(' ')) assert.ok(Number.isFinite(Number(v)), 'sayısal');
});

test('değişken çizelgesi: burulma yoksa geometrik değişkenler konur', () => {
  const ring = [{ el: 'C', x: 0, y: 0, z: 0 }, { el: 'C', x: 1.5, y: 0, z: 0 }, { el: 'C', x: 0.75, y: 1.3, z: 0 }];
  const nb = [[1, 2], [0, 2], [0, 1]];
  const r = S.run(ring, nb, () => 1, { T: 400, steps: 1000, stride: 50, equil: 100, seed: 8 });
  const c = S.colvar(r.frames, r.times, ring, nb, () => 1);
  assert.match(c.text, /FIELDS time (yaricap|uzaklik) (yaricap|uzaklik)/, 'iki geometrik değişken');
  assert.ok(c.axes.every((a) => a.unit === 'Å' && a.period === ''), 'Å ve dönemsiz');
});

test('dairesel sapma: açının iki ucu aynı noktadır', () => {
  assert.ok(S.circSd([179, -179, 180]) < 5, 'uçlarda dolaşan açı dar dağılım');
  assert.ok(S.circSd([0, 90, 180, -90]) > 90, 'her yöne dağılmış açı geniş');
});
