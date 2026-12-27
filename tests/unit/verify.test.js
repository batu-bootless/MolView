/* Yapı doğrulama: eşleştirme (Macar yöntemi), puanlama ve toplu sıralama. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const V = require('../../js/verify.js');
const P = require('../../js/nmr-pred.js');
const Pka = require('../../js/pka.js');

function mol(els, bonds) {
  const a = els.split(' ');
  let s = `deneme\n\n\n${String(a.length).padStart(3)}${String(bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000\n`;
  for (const e of a) s += `    0.0000    0.0000    0.0000 ${e.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0\n`;
  for (const [x, y, o] of bonds) s += `${String(x).padStart(3)}${String(y).padStart(3)}${String(o || 1).padStart(3)}  0  0  0  0\n`;
  return `${s}M  END\n`;
}
const ring6 = (extra = []) => [[1, 2, 2], [2, 3], [3, 4, 2], [4, 5], [5, 6, 2], [6, 1], ...extra];
const ETANOL = mol('C C O', [[1, 2], [2, 3]]);
const ASETON = mol('C C O C', [[1, 2], [2, 3, 2], [2, 4]]);
const TOLUEN = mol('C C C C C C C', ring6([[1, 7]]));
const pred = (m, nuc = '1H') => P.fromMol(m, { nucleus: nuc });
// Etanol ¹H deneysel: 3,72 (2H, q); 2,60 (1H, geniş); 1,25 (3H, t)
const OBS_ETANOL = [
  { shift: 3.72, area: 2, multiplicity: 'q' },
  { shift: 2.60, area: 1, multiplicity: 'br s' },
  { shift: 1.25, area: 3, multiplicity: 't' },
];

/* ------------------------------------------------- Macar yöntemi */

test('Macar yöntemi en küçük toplam maliyeti bulur', () => {
  const c = [[4, 1, 3], [2, 0, 5], [3, 2, 2]];
  const r = V.hungarian(c);
  const tot = r.reduce((s, j, i) => s + c[i][j], 0);
  assert.equal(tot, 5);
  assert.equal(new Set(r).size, 3, 'her sütun bir kez');
});

test('Macar yöntemi dikdörtgen matriste çalışır', () => {
  const c = [[9, 1, 8, 7], [4, 6, 2, 5]];
  const r = V.hungarian(c);
  assert.equal(r.length, 2);
  assert.equal(r.reduce((s, j, i) => s + c[i][j], 0), 3);
});

test('Macar yöntemi: boş matris boş döner', () => {
  assert.deepEqual(V.hungarian([]), []);
});

/* ------------------------------------------------- eşleştirme */

test('eşleştirme en yakın kaymaları çiftler', () => {
  const a = V.assign([7.2, 2.1], [2.15, 7.25], { tol: 0.3 });
  assert.equal(a.pairs.length, 2);
  for (const p of a.pairs) assert.ok(Math.abs(p.d) < 0.1, `fark ${p.d}`);
  assert.equal(a.missing.length, 0);
  assert.equal(a.extra.length, 0);
  assert.ok(a.mae < 0.06, `MAE ${a.mae}`);
});

test('fazla ölçüm tepesi "fazla" olarak listelenir', () => {
  const a = V.assign([7.2], [7.25, 2.1], { tol: 0.3 });
  assert.equal(a.pairs.length, 1);
  assert.equal(a.extra.length, 1);
  assert.ok(Math.abs(a.extra[0].shift - 2.1) < 1e-9);
});

test('eşleşmeyen kestirim "eksik" olarak listelenir', () => {
  const a = V.assign([7.2, 2.1], [7.25], { tol: 0.3 });
  assert.equal(a.pairs.length, 1);
  assert.equal(a.missing.length, 1);
  assert.ok(Math.abs(a.missing[0].shift - 2.1) < 1e-9);
});

test('çok uzak kaymalar eşleşmez', () => {
  const a = V.assign([7.2], [1.0], { tol: 0.1 });
  assert.equal(a.pairs.length, 0);
  assert.equal(a.missing.length, 1);
  assert.equal(a.extra.length, 1);
});

test('boş liste güvenli sonuç verir', () => {
  const a = V.assign([], [1, 2], { tol: 0.3 });
  assert.equal(a.pairs.length, 0);
  assert.equal(a.extra.length, 2);
  assert.equal(a.mae, null);
});

test('eşleştirme toplam farkı en küçükler (açgözlü seçimden iyi)', () => {
  // Açgözlü yöntem 1,0'ı 1,1'e bağlayıp 1,2'yi boşta bırakırdı
  const a = V.assign([1.0, 1.2], [1.1, 1.3], { tol: 0.5 });
  const tot = a.pairs.reduce((s, p) => s + Math.abs(p.d), 0);
  assert.equal(a.pairs.length, 2);
  assert.ok(tot < 0.25, `toplam fark ${tot}`);
});

/* ------------------------------------------------- puanlama */

test('doğru yapı yüksek puan alır', () => {
  const r = V.score(pred(ETANOL), OBS_ETANOL, { tol: 0.3 });
  assert.ok(r.score > 80, `puan ${r.score}`);
  assert.equal(r.verdict, 'uyuyor');
  assert.equal(r.matched, 3);
  assert.equal(r.missing, 0);
  assert.equal(r.extra, 0);
});

test('yanlış yapı düşük puan alır', () => {
  for (const m of [ASETON, TOLUEN]) {
    const r = V.score(pred(m), OBS_ETANOL, { tol: 0.3 });
    assert.ok(r.score < 55, `puan ${r.score}`);
    assert.equal(r.verdict, 'uymuyor');
  }
});

test('tam uyuşma 100 puan', () => {
  const r = V.score([2.0, 7.0], [2.0, 7.0], { tol: 0.3 });
  assert.equal(r.score, 100);
  assert.equal(r.mae, 0);
});

test('yargı eşikleri', () => {
  assert.equal(V.verdictOf(95), 'uyuyor');
  assert.equal(V.verdictOf(80), 'uyuyor');
  assert.equal(V.verdictOf(70), 'kararsız');
  assert.equal(V.verdictOf(30), 'uymuyor');
});

test('değişken proton eşleşmezse ceza vermez', () => {
  const pred1 = [{ shift: 3.7, n: 2 }, { shift: 1.2, n: 3 }, { shift: 2.2, n: 1, variable: true }];
  const obs = [{ shift: 3.72, area: 2 }, { shift: 1.25, area: 3 }];     // OH görünmüyor
  const r = V.score(pred1, obs, { tol: 0.3 });
  assert.ok(r.score > 85, `puan ${r.score}`);
  assert.equal(r.missing, 0, 'değişken proton eksik sayılmaz');
});

test('değişken proton geniş hoşgörüyle eşleşir', () => {
  const r = V.score([{ shift: 2.2, n: 1, variable: true }], [{ shift: 4.0, area: 1 }], { tol: 0.3 });
  assert.equal(r.matched, 1, 'geniş hoşgörü');
  assert.ok(r.score > 0);
});

test('integral uyumsuzluğu puanı düşürür', () => {
  const pred1 = [{ shift: 3.7, n: 2 }, { shift: 1.2, n: 3 }];
  const iyi = V.score(pred1, [{ shift: 3.7, area: 2 }, { shift: 1.2, area: 3 }], { tol: 0.3 });
  const kotu = V.score(pred1, [{ shift: 3.7, area: 9 }, { shift: 1.2, area: 1 }], { tol: 0.3 });
  assert.ok(iyi.score > kotu.score, `${iyi.score} > ${kotu.score}`);
  assert.ok(iyi.integral > 0.9 && kotu.integral < 0.7, `integral ${iyi.integral} / ${kotu.integral}`);
});

test('¹³C için hoşgörü ppm ölçeğine göre verilir', () => {
  const r = V.score([128.5, 21.4], [128.9, 21.0], { tol: 4 });
  assert.ok(r.score > 85, `puan ${r.score}`);
  const dar = V.score([128.5, 21.4], [128.9, 21.0], { tol: 0.05 });
  assert.ok(dar.score < r.score);
});

test('kaymalar farklı alan adlarından okunur', () => {
  const r = V.score([{ delta: 7.2 }], [{ ppm: 7.2 }], { tol: 0.3 });
  assert.equal(r.matched, 1);
  assert.equal(r.score, 100);
});

/* ------------------------------------------------- toplu sıralama */

test('toplu sıralama doğru yapıyı başa koyar', () => {
  const r = V.batch([
    { name: 'aseton', pred: pred(ASETON) },
    { name: 'etanol', pred: pred(ETANOL) },
    { name: 'toluen', pred: pred(TOLUEN) },
  ], OBS_ETANOL, { tol: 0.3 });
  assert.equal(r[0].name, 'etanol');
  assert.equal(r[0].rank, 1);
  assert.ok(r[0].gap > 20, `fark ${r[0].gap}`);
  assert.deepEqual(r.map((x) => x.rank), [1, 2, 3]);
});

test('tek aday için fark null', () => {
  const r = V.batch([{ name: 'etanol', pred: pred(ETANOL) }], OBS_ETANOL, { tol: 0.3 });
  assert.equal(r.length, 1);
  assert.equal(r[0].gap, null);
});

test('atama satırları tabloya dönüşür', () => {
  const r = V.score(pred(ETANOL), OBS_ETANOL, { tol: 0.3 });
  const rows = V.rows(r, { digits: 2 });
  assert.equal(rows.length, 3);
  for (const row of rows) assert.equal(row.length, 6);
  assert.ok(rows.some((x) => x[4] === 'q'), 'çokluk sütunu taşınır');
});

test('eşleşmeyenler tabloya imli girer', () => {
  const r = V.score([7.2, 2.1], [7.25, 1.0], { tol: 0.05 });
  const rows = V.rows(r);
  assert.ok(rows.some((x) => x[4] === 'eşleşmedi'));
  assert.ok(rows.some((x) => x[4] === 'fazla tepe'));
});
