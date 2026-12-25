'use strict';
// Molekül sekmeleri: sekme satırının saf yardımcıları, belge denetleyicisi ve diskteki depo
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
global.M3D = global.M3D || {};
const Tabs = require('../../js/tabs.js');
const Docs = require('../../js/docs.js');
const { createDocStore, ID } = require('../../electron/docstore');

test('sekme taşıma ve kapatınca sıradaki sekme', () => {
  assert.deepEqual(Tabs.moveId(['a', 'b', 'c'], 'a', 2), ['b', 'c', 'a']);
  assert.deepEqual(Tabs.moveId(['a', 'b', 'c'], 'c', 0), ['c', 'a', 'b']);
  assert.deepEqual(Tabs.moveId(['a', 'b', 'c'], 'c', 9), ['a', 'b', 'c']);
  assert.deepEqual(Tabs.moveId(['a', 'b'], 'x', 0), ['a', 'b']);
  assert.equal(Tabs.nextAfterClose(['a', 'b', 'c'], 'b', 'b'), 'c');
  assert.equal(Tabs.nextAfterClose(['a', 'b', 'c'], 'c', 'c'), 'b');
  assert.equal(Tabs.nextAfterClose(['a', 'b', 'c'], 'a', 'c'), 'c');
  assert.equal(Tabs.nextAfterClose(['a'], 'a', 'a'), null);
});

test('sınır aşılınca yalnız emek verilmemiş en eski sekme kapanır', () => {
  const r = (id, time, o = {}) => ({ id, time, worth: false, unsaved: false, wsId: null, path: null, ...o });
  const L = [r('a', 1, { worth: true }), r('b', 2, { unsaved: true }), r('c', 3, { wsId: 'p1' }), r('d', 5), r('e', 4), r('f', 0)];
  assert.equal(Docs.evict(L, 'f', 6), null);
  assert.equal(Docs.evict(L, 'f', 5), 'e');
  assert.equal(Docs.evict(L.slice(0, 3), 'a', 1), null);
});

test('aynı molekül: sorgu ya da kimlik eşleşir; projeye bağlı sekme eşleşmez', () => {
  const L = [{ id: 'a', key: 'kafein', ident: 'cid:2519', wsId: 'p', path: null }, { id: 'b', key: null, ident: null }, { id: 'c', key: 'cid:2244', ident: 'cid:2244' }];
  assert.equal(Docs.sameMolecule(L, 'kafein', 'cid:2519'), null);
  assert.equal(Docs.sameMolecule(L, 'aspirin', 'cid:2244'), 'c');
  assert.equal(Docs.sameMolecule(L, 'cid:2244'), 'c');
  assert.equal(Docs.sameMolecule(L, null, null), null);
  assert.deepEqual(Docs.titles([{ title: 'X' }, { title: 'Y' }, { title: 'X' }]), ['X', 'Y', 'X (2)']);
  assert.equal(Docs.pack({ a: 1, mem: { b: 2 } }), '{"a":1}');
});

/** Canlı sahneyi taklit eden küçük uygulama: tek değişken. */
function fake({ store = null, ans = 'discard' } = {}) {
  const S = { live: null, asked: [], saved: [], toasts: [], ans };
  const desc = (d) => ({ title: d ? d.name : 'Yeni sekme', tip: '', icon: '', key: d ? d.name : null, ident: null, wsId: (d && d.ws) || null, path: null, blank: !d, worth: !!(d && d.note), dirty: !!(d && d.note), unsaved: !!(d && d.note) });
  S.docs = Docs.create({
    bar: { set() {} },
    storage: store,
    limit: 4,
    api: {
      capture: () => (S.live ? { ...S.live } : { empty: true }),
      apply: (d) => { S.live = d && !d.empty ? { ...d } : null; return !(d && d.bad); },
      describe: (d) => desc(d === undefined ? S.live : d.empty ? null : d),
      askClose: async (t) => { S.asked.push(t); return S.ans; },
      save: async (id) => { S.saved.push(id); return S.ans === 'save'; },
      busy() {}, toast: (m) => S.toasts.push(m),
    },
  });
  S.open = (name, o = {}) => { const t = S.docs.fresh(); if (o.bad) { t.undo(); return null; } S.live = { name, ...o }; S.docs.refresh(); S.docs.touch(); return t.id; };
  S.names = () => S.docs.list.map((r) => r.title);
  return S;
}

test('sekmeler arası geçiş her sekmenin belgesini korur; okunamayan yapı önceki sekmeye döner', async () => {
  const A = fake();
  A.docs.start();
  A.open('kafein');
  assert.equal(A.docs.list.length, 1, 'boş sekme kullanılır');
  A.open('aspirin');
  A.live.note = 'önemli';
  A.docs.refresh();
  assert.deepEqual(A.names(), ['kafein', 'aspirin']);
  await A.docs.prev();
  assert.equal(A.live.name, 'kafein');
  A.live.cam = 7;
  await A.docs.next();
  assert.deepEqual(A.live, { name: 'aspirin', note: 'önemli' });
  assert.equal(A.open('bozuk', { bad: true }), null);
  assert.equal(A.live.note, 'önemli');
  assert.deepEqual(A.names(), ['kafein', 'aspirin']);
  await A.docs.prev();
  assert.equal(A.live.cam, 7);
});

test('kapatma sorusu, vazgeçme, geri açma ve sıra', async () => {
  const A = fake({ ans: 'cancel' });
  A.docs.start();
  A.open('a'); const b = A.open('b', { note: 'x' }); A.open('c');
  assert.equal(await A.docs.close(b), false);
  assert.deepEqual(A.asked, ['b']);
  assert.deepEqual(A.names(), ['a', 'b', 'c']);
  A.ans = 'discard';
  assert.equal(await A.docs.close(b), true);
  assert.deepEqual(A.names(), ['a', 'c']);
  assert.equal(A.live.name, 'c', 'etkin sekme değişmez');
  await A.docs.reopen();
  assert.deepEqual(A.names(), ['a', 'b', 'c']);
  assert.deepEqual(A.live, { name: 'b', note: 'x' });
  A.ans = 'save';
  await A.docs.close(A.docs.active);
  assert.equal(A.saved.length, 1);
  assert.equal(A.live.name, 'c');
  await A.docs.close(A.docs.active); await A.docs.close(A.docs.active);
  assert.deepEqual(A.names(), ['Yeni sekme'], 'son sekme kapanınca boş sekme kalır');
  assert.equal(await A.docs.reopen(), true);
  assert.deepEqual(A.names(), ['a'], 'boş sekmenin yerine geçer');
});

test('çoğaltma proje bağını taşımaz; sınır aşılınca emek verilmemiş en eski sekme gider', async () => {
  const A = fake();
  A.docs.start();
  A.open('a', { ws: 'p1', project: { id: 'p1', name: 'P' } });
  await A.docs.duplicate(A.docs.active);
  assert.equal(A.live.project.id, null);
  await A.docs.edit(A.docs.list[0].id, (d) => { d.extra = 1; });
  await A.docs.prev();
  assert.equal(A.live.extra, 1, 'arka plandaki belgeye yazılan değişiklik görünür');
  A.open('b'); A.open('c'); A.open('d');
  assert.equal(A.docs.list.length, 4);
  assert.ok(A.names().includes('a'), 'projeye bağlı sekme kapanmaz');
});

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mv-docs-'));
const asStorage = (s) => ({ index: async () => s.index(), setIndex: async (d) => s.setIndex(d), read: async (id) => s.read(id), write: async (id, t) => s.write(id, t), remove: async (id) => s.remove(id), flushSync: (l, i) => { l.forEach(([id, t]) => s.write(id, t)); s.setIndex(i); } });

test('sekmeler diske yazılır, yeniden açılışta geri gelir; bozuk dosyada yedek kullanılır', async () => {
  const dir = path.join(tmp(), 'sekmeler');
  const A = fake({ store: asStorage(createDocStore(dir)) });
  A.docs.start();
  A.open('kafein'); A.open('aspirin', { note: 'n' }); A.docs.blank(); await A.docs.settle();
  await A.docs.flush();
  await A.docs.activate(A.docs.list[1].id);
  A.live.cam = 3;
  A.docs.flushSync();
  const id = A.docs.active;
  fs.writeFileSync(path.join(dir, `${id}.json`), '{"yarım'); // yazım sırasında kesilmiş gibi

  const B = fake({ store: asStorage(createDocStore(dir)) });
  assert.equal(await B.docs.restore(), 2, 'boş sekme geri gelmez');
  assert.deepEqual(B.live, { name: 'aspirin', note: 'n', cam: 3 });
  assert.equal(B.docs.list[1].unsaved, true);
  await B.docs.prev();
  assert.equal(B.live.name, 'kafein');

  // Yalnız kaydedilmemiş sekmeler istenirse ötekiler geri gelmez
  B.docs.flushSync();
  const C = fake({ store: asStorage(createDocStore(dir)) });
  assert.equal(await C.docs.restore({ all: false }), 1);
  assert.equal(C.live.name, 'aspirin');
});

test('depo: kimlik denetimi, dizin yitince belgeler bulunur, okunamayan dosya silinmez', () => {
  const dir = tmp();
  const s = createDocStore(dir);
  assert.ok(ID.test('s1abc-9z0y'));
  for (const bad of ['../x', 'a/b', 'dizin', 'A', '', 'x'.repeat(60), '..']) assert.throws(() => s.write(bad, '{}'), /Geçersiz/);
  assert.throws(() => s.write('abcd', '[1]'), /Geçersiz belge/);
  s.write('abcd-1', '{"a":1}');
  s.write('abcd-2', '{"a":2}');
  s.setIndex({ active: 'abcd-2', order: ['abcd-2', 'yok-1', 'abcd-1'], items: { 'abcd-1': { title: 'bir' } } });
  assert.deepEqual(s.index(), { active: 'abcd-2', order: ['abcd-2', 'abcd-1'], closed: [], items: { 'abcd-1': { title: 'bir' }, 'abcd-2': {} } });
  s.setIndex({ active: 'abcd-2', order: ['abcd-2'], closed: ['abcd-1'], items: { 'abcd-1': { title: 'kapalı' } } });
  s.write('abcd-9', '{"a":9}'); // dizine yazılamadan kesilmiş gibi
  assert.deepEqual([s.index().order, s.index().closed, s.index().items['abcd-1'].title], [['abcd-2', 'abcd-9'], ['abcd-1'], 'kapalı']);
  s.remove('abcd-9');
  fs.rmSync(path.join(dir, 'dizin.json')); fs.rmSync(path.join(dir, 'dizin.json.yedek'));
  assert.deepEqual(s.index().order.sort(), ['abcd-1', 'abcd-2']);
  for (const x of ['', '.yedek']) fs.writeFileSync(path.join(dir, `abcd-1.json${x}`), 'bozuk');
  assert.equal(s.read('abcd-1'), null);
  assert.ok(fs.existsSync(path.join(dir, 'abcd-1.json.bozuk')));
  assert.deepEqual(s.index().order, ['abcd-2']);
  s.remove('abcd-2');
  assert.deepEqual(fs.readdirSync(dir).filter((n) => n.startsWith('abcd-2')), []);
});
