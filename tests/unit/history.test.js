'use strict';
/* Belge geçmişi: satır ekleme, ileri-geri, birleştirme, sınır; belge ekleri (doğrulama ve atom eşleme). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
global.window = global.window || globalThis;
require('../../js/view-fx.js');
require('../../js/animator.js');
const H = require('../../js/history.js');
const X = require('../../js/doc-extra.js');

const row = (name, o = {}) => ({ name, t: 0, merge: null, ...o });

test('ileri, geri ve ilerinin silinmesi', () => {
  const L = H.list();
  for (const k of ['a', 'b', 'c']) L.push(row(k));
  assert.deepEqual([L.at, L.canUndo, L.canRedo], [2, true, false]);
  const r = L.go(0);
  assert.deepEqual([r.row.name, r.from.name, L.canUndo, L.canRedo], ['a', 'c', false, true]);
  assert.equal(L.go(0), null, 'aynı satır');
  assert.equal(L.go(9), null);
  L.push(row('d'));
  assert.deepEqual(L.rows.map((x) => x.name), ['a', 'd']);
});

test('art arda aynı tür değişiklik tek satırda birleşir', () => {
  const L = H.list();
  L.push(row('a'));
  L.push(row('renk 1', { merge: 'renk', t: 1000 }), true);
  L.push(row('renk 2', { merge: 'renk', t: 1800 }), true);
  assert.deepEqual(L.rows.map((x) => x.name), ['a', 'renk 2']);
  L.push(row('renk 3', { merge: 'renk', t: 9000 }), true);
  L.push(row('boy', { merge: 'boy', t: 9100 }), true);
  assert.equal(L.rows.length, 4, 'süre geçince ya da tür değişince yeni satır');
});

test('satır sınırı eskileri atar; saklanan durum geri yüklenir', () => {
  const L = H.list(5);
  for (let i = 0; i < 12; i++) L.push(row(String(i)));
  assert.deepEqual([L.rows.length, L.rows[0].name, L.at], [5, '7', 4]);
  L.go(1);
  const d = L.dump();
  const M = H.list(5);
  M.load(d);
  assert.deepEqual([M.rows.length, M.at, M.canRedo], [5, 1, true]);
  M.load(null);
  assert.deepEqual([M.rows.length, M.at, M.canUndo, M.canRedo], [0, -1, false, false]);
  M.load({ rows: [row('x')], at: 99 });
  assert.equal(M.at, 0);
});

test('seek en yakın satıra gider', () => {
  const L = H.list();
  for (const k of ['m1', 'r', 'm2', 'r2']) L.push(row(k));
  assert.equal(L.seek((x) => x.name === 'm1'), true);
  assert.equal(L.at, 0);
  assert.equal(L.seek((x) => x.name === 'yok'), false);
  assert.equal(L.at, 0);
});

test('belge ekleri: bozuk alanlar atılır, sınırlar uygulanır', () => {
  const c = X.clean({
    groups: [{ id: 'g', name: 'G', atoms: [0, 1, 1, -2, 99, 'x'] }, { atoms: [] }, null, 5],
    notes: [{ text: 'Not', atoms: [2], color: 'kırmızı' }, { text: '  ', atoms: [1] }, { text: 'boş', atoms: [] }],
    tint: [{ color: '#FF0000', atoms: [0] }, { color: 'red', atoms: [1] }],
    confs: [{ name: 'k1', xyz: [0, 0, 0, 1, 1, 1, 2, 2, 2] }, { name: 'kısa', xyz: [1, 2, 3] }, { name: 'bozuk', xyz: [0, 0, 0, 1, 1, NaN, 2, 2, 2] }],
    paths: [{ frames: [[0, 0, 0, 1, 1, 1, 2, 2, 2]] }],
    shows: 'x', active: 'yok',
  }, 3);
  assert.deepEqual(c.groups.map((g) => [g.id, g.atoms]), [['g', [0, 1]]]);
  assert.deepEqual(c.notes.map((n) => [n.text, n.color]), [['Not', '#17806a']]);
  assert.deepEqual(c.tint, [{ color: '#ff0000', atoms: [0] }]);
  assert.deepEqual(c.confs.map((k) => k.name), ['k1']);
  assert.deepEqual([c.paths.length, c.shows.length, c.active], [0, 0, null], 'tek kare yol değildir');
  for (const raw of [null, undefined, 3, 'a', []]) assert.ok(X.empty(X.clean(raw, 3)));
  assert.equal(X.clean({ groups: Array.from({ length: 500 }, () => ({ atoms: [0] })) }, 3).groups.length, X.MAX.groups);
});

test('atom silinince ekler yeni dizinlere taşınır', () => {
  const at = (l) => l.map(([el, x]) => ({ el, x, y: 0, z: 0 }));
  const a = at([['C', 0], ['O', 1], ['H', 2], ['H', 3]]);
  const b = at([['C', 0], ['H', 2], ['H', 3]]); // O silindi
  const x = X.clean({ groups: [{ name: 'g', atoms: [1, 2] }, { name: 'yalnız O', atoms: [1] }], notes: [{ text: 'n', atoms: [3] }], tint: [{ color: '#00ff00', atoms: [0, 3] }], confs: [{ xyz: Array(12).fill(0) }] }, 4);
  const r = X.remap(x, a, b);
  assert.deepEqual(r.groups.map((g) => [g.name, g.atoms]), [['g', [1]]], 'atomu kalmayan grup düşer');
  assert.deepEqual([r.notes[0].atoms, r.tint[0].atoms, r.confs.length], [[2], [0, 2], 0]);
  // Aynı atomlar yer değiştirdiyse eşleme birebirdir, saklanan konumlar kalır
  const s = X.remap(x, a, a.map((p) => ({ ...p, x: p.x + 5 })));
  assert.deepEqual([s.groups.length, s.confs.length], [2, 1]);
});

test('diyagramlar: bozuk kayıtlar atılır, atom eşlemesi uygulanır, pakette yer alır', () => {
  const c = X.clean({
    diagrams: [
      { id: 'd1', name: 'Çizim 1', atoms: [0, 2, 2, 9], at: [0, 2], xy: [[1, 2], [3, 4]], labels: { a: 'x' }, hidden: ['hbond', 5] },
      { id: 'd2', atoms: [], blank: true },
      { atoms: [1] }, null, 7,
      { id: 'd4', atoms: [0], at: [0], xy: [[1, 'x']] },
    ],
    sheet: 'd1',
  }, 3);
  assert.deepEqual([c.diagrams.length, c.diagrams[0].id, c.diagrams[1].id, c.diagrams[3].id], [4, 'd1', 'd2', 'd4'], 'nesne olmayanlar düşer, kimliksize yeni kimlik verilir');
  assert.match(c.diagrams[2].id, /^d/, 'kimliksiz kayda kimlik üretilir');
  assert.deepEqual([c.diagrams[0].atoms, c.diagrams[0].at, c.diagrams[0].xy], [[0, 2], [0, 2], [[1, 2], [3, 4]]]);
  assert.deepEqual(c.diagrams[0].hidden, ['hbond'], 'metin olmayan tür atılır');
  assert.deepEqual(c.diagrams[3].xy, [], 'sayı olmayan konum atılır');
  assert.equal(c.sheet, 'd1');
  assert.equal(X.clean({ diagrams: [{ id: 'd1', atoms: [0] }], sheet: 'yok' }, 3).sheet, 'd1', 'olmayan etkin çizim ilk çizime döner');
  assert.equal(X.clean({ sheet: 'yok' }, 3).sheet, null);
  assert.ok(!X.empty(c));
  X.put(c);
  const p = X.pack();
  assert.ok(p.diyagramlar && p.diyagramlar.length === 4 && p.etkinDiyagram === 'd1');
  assert.deepEqual(X.unpack(p, 3).diagrams.map((d) => d.id), c.diagrams.map((d) => d.id));
});

test('diyagram atom dizinleri silinen atomla birlikte kayar', () => {
  const at = (n) => Array.from({ length: n }, (_, i) => ({ el: 'C', x: i, y: 0, z: 0 }));
  const a = at(4);
  const b = [a[0], a[2], a[3]]; // 1 silindi
  const x = X.clean({ diagrams: [{ id: 'd1', atoms: [1, 2, 3], at: [1, 3], xy: [[0, 0], [1, 1]] }, { id: 'd2', atoms: [1] }] }, 4);
  const r = X.remap(x, a, b);
  assert.deepEqual(r.diagrams.map((d) => d.id), ['d1'], 'atomu kalmayan çizim düşer');
  assert.deepEqual([r.diagrams[0].atoms, r.diagrams[0].at, r.diagrams[0].xy], [[1, 2], [2], [[1, 1]]]);
});

test('amend: satır eklemeden o satırın durumunu günceller', () => {
  const calls = [];
  let n = 0;
  H.init({ take: () => ({ n: n++ }), put: (s) => calls.push(s) });
  H.push('ilk', 'doc');
  H.amend((s) => ({ ...s, extra: 1 }));
  assert.equal(H.rows.length, 1, 'yeni satır açılmaz');
  H.push('ikinci', 'doc');
  H.undo();
  assert.deepEqual(calls.at(-1).extra, 1, 'güncellenen durum geri gelir');
});
