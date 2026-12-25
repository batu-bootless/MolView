'use strict';
// Tablo sayfaları (js/table.js) ve tabloya kayıt (js/table-save.js): sayı okuma, sıralama, sayfa durumu, saklama
const test = require('node:test');
const assert = require('node:assert/strict');
global.M3D = global.M3D || {};
const TV = require('../../js/table.js');
const TS = require('../../js/table-save.js');

test('sayı metni: Türkçe ve İngilizce biçimler, üslü, eksi imi; sayı olmayanlar', () => {
  const eq = { '12,5': 12.5, '1.234,56': 1234.56, '1,234.56': 1234.56, '−3,2': -3.2, '1,2e-5': 1.2e-5, '1.234.567': 1234567, '3.25': 3.25, '12 %': 12, ' 7 ': 7, '+0,5': 0.5 };
  for (const [k, v] of Object.entries(eq)) assert.equal(TV.toNumber(k), v, k);
  for (const k of ['', 'abc', '1a', 'C1', '1-2', '..', '2026-01-02', null, undefined, NaN]) assert.equal(TV.toNumber(k), null, String(k));
  assert.equal(TV.isNumeric(['1', '', '2,5', null]), true);
  assert.equal(TV.isNumeric(['1', 'x']), false);
  assert.equal(TV.isNumeric(['', null]), false);
});

test('sıralama: sayılar sayı gibi, boşlar her iki yönde sonda', () => {
  const s = (a, n, d) => a.slice().sort((x, y) => TV.compare(x, y, n, d));
  assert.deepEqual(s(['10', '9', '', '-1'], true, 1), ['-1', '9', '10', '']);
  assert.deepEqual(s(['10', '9', '', '-1'], true, -1), ['10', '9', '-1', '']);
  assert.deepEqual(s(['b', 'ç', 'c', ''], false, 1), ['b', 'c', 'ç', '']);
  assert.equal(TV.uniqueName('A', ['A', 'A (2)']), 'A (3)');
});

test('CSV dışa aktarımı ızgaraya döner: sayılar sayı, açıklama satırları atlanır', () => {
  const g = TS.gridOfCSV('# açıklama\nmod,cm-1,"şiddet, km/mol"\n1,1595.1234,72.5\n2,3657.05,\n');
  assert.deepEqual(g, { head: ['mod', 'cm-1', 'şiddet, km/mol'], rows: [[1, 1595.1234, 72.5], [2, 3657.05, '']] });
  assert.deepEqual(TS.gridOfCSV(''), { head: [], rows: [] });
});

/* ---------- sayfalar (küçük sahte belge ile) ---------- */
function mk(storage = null, resolve = async () => null) {
  const el = () => ({ textContent: '', value: '', disabled: false, hidden: false, innerHTML: '', style: {}, scrollTop: 0, scrollLeft: 0, clientHeight: 300, addEventListener() {} });
  const els = Object.fromEntries(['scroll', 'sizer', 'rows', 'status', 'compute', 'exportBtn', 'clear', 'filter'].map((k) => [k, el()]));
  const toasts = [];
  const E = { profileBatch: async (l) => l.map((x) => ({ id: x.id, ok: true, qed: x.input.length / 10, lipinskiViol: 0, alerts: 0 })) };
  const T = TV.create({ els, resolve, engine: () => E, safety: () => null, num: (v, d) => Number(v).toFixed(d), toast: (m) => toasts.push(m), storage });
  return { T, els, toasts };
}
const memory = () => {
  const files = new Map();
  let idx = { active: null, order: [], closed: [], items: {} };
  return { files, index: async () => JSON.parse(JSON.stringify(idx)), setIndex: async (d) => { idx = JSON.parse(JSON.stringify(d)); }, read: async (id) => (files.has(id) ? JSON.parse(files.get(id)) : null), write: async (id, t) => { files.set(id, t); }, remove: async (id) => { files.delete(id); }, flushSync(l, i) { l.forEach(([k, t]) => files.set(k, t)); idx = JSON.parse(JSON.stringify(i)); } };
};
const names = (T) => T.sheets.map((s) => s.name);

test('kayıt satırları tek sayfada birikir, aynı anahtar güncellenir, sütunlar birleşir', async () => {
  const { T } = mk();
  assert.deepEqual(await T.saveRow({ key: 'mol:1', name: 'Su', smiles: 'O', values: [['Mol kütlesi', 18.015], ['Boş', null], ['logP', NaN]] }), { sheet: 'Kaydedilen veriler', updated: false });
  await T.saveRow({ key: 'job:a', name: 'Hesap', calcId: 'a', values: [['E (Eₕ)', -76.1], ['Yöntem', 'HF']] });
  assert.equal((await T.saveRow({ key: 'mol:1', name: 'Su', smiles: 'O', values: [['Mol kütlesi', 18.02]] })).updated, true);
  await T.activate(T.sheets[1].id);
  const m = T.matrix();
  assert.deepEqual(m.head, ['Ad', 'SMILES', 'Mol kütlesi', 'E (Eₕ)', 'Yöntem']);
  assert.deepEqual(m.body, [['Su', 'O', 18.02, '', ''], ['Hesap', 'Hesap', '', -76.1, 'HF']]);
});

test('liste kendi sayfasına yazılır; aynı kaynak yeniden kaydedilince sayfa yenilenir', async () => {
  const { T } = mk();
  const a = await T.saveSheet({ origin: 'j|vib', name: 'Titreşimler', head: ['mod', 'mod', ''], rows: [[1, 1595.1, 'x'], [2, 3657, 'y']] });
  const b = await T.saveSheet({ origin: 'j|vib', name: 'Titreşimler', head: ['mod', 'cm⁻¹'], rows: [[1, 1600]] });
  assert.deepEqual([a.updated, b.updated, a.id === b.id], [false, true, true]);
  await T.saveSheet({ origin: 'k|vib', name: 'Titreşimler', head: ['mod'], rows: [[1]] });
  assert.deepEqual(names(T), ['Sayfa 1', 'Titreşimler', 'Titreşimler (2)']);
  await T.activate(a.id);
  assert.deepEqual(T.matrix(), { head: ['mod', 'cm⁻¹'], body: [[1, 1600]] });
  assert.match(T.exportData('csv').text, /^mod,cm⁻¹\r\n1,1600$/);
});

test('bağlı arayüz: sayfa değişse de değerler kendi sayfasına yazılır', async () => {
  const { T } = mk();
  T.addFromText('CCO\nCC(=O)O');
  const b = T.bind();
  b.setCalcColumns([{ key: 'E', label: 'E (Eₕ)', digits: 6 }], 'GFN2');
  T.addSheet();
  b.setCalc(2, { status: 'done', text: 'Bitti', values: { E: -14.5 } });
  b.setStatus('bitti');
  assert.equal(T.viewCount(), 0);
  await T.activate(b.id);
  const m = T.matrix();
  assert.deepEqual(m.body.map((r) => r[m.head.indexOf('E (Eₕ)')]), ['', -14.5]);
});

test('saklama: yeniden açılışta sayfalar, kapatılanlar ve yarım kalan satırlar', async () => {
  const st = memory();
  const A = mk(st);
  A.T.addFromText('CCO\nCCC');
  await A.T.compute();
  const b = A.T.bind();
  b.setCalcColumns([{ key: 'E', label: 'E', digits: 6 }], 'GFN2');
  b.setCalc(1, { id: 'x', status: 'running', text: 'Sürüyor' });
  const s = await A.T.saveSheet({ origin: 'o', name: 'Liste', head: ['a'], rows: [[1], [2]] });
  A.T.close(s.id);
  assert.match(A.toasts.at(-1), /“Liste” sayfası kapatıldı/);
  await A.T.flush();

  const B = mk(st);
  assert.equal(await B.T.restore(), 1);
  assert.deepEqual(names(B.T), ['Sayfa 1']);
  assert.equal(B.T.isComputed(), true);
  const m = B.T.matrix();
  assert.deepEqual(m.body.map((r) => r[2]), ['Yarıda kaldı', ''], 'kuyrukta kalan satır işaretlenir');
  assert.equal(await B.T.reopen(), true);
  assert.deepEqual(B.T.matrix().body, [[1], [2]]);
  B.T.addFromText('C'); // veri sayfasına molekül eklenmez, yeni sayfa açılır
  assert.equal(B.T.sheets.length, 3);
  B.T.clear();
  assert.equal(B.T.hasRows(), false);
  B.T.flushSync();
  const C = mk(st);
  await C.T.restore();
  assert.equal(await C.T.reopen(), true, 'temizlenen sayfa yeniden açılıştan sonra da geri alınabilir');
  assert.equal(C.T.hasRows(), true);
});
