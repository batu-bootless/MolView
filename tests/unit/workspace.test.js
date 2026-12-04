'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const {
  Workspace, STATUS, isValidId, validMeta, safeBase, recordFromProject, matchQuery, sortRecords,
} = require('../../electron/workspace');

const PNG_1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function mkws() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-ws-'));
  return { dir, ws: new Workspace(dir) };
}
function proj(extra = {}) {
  return JSON.stringify({ format: 'molview-project', version: 2, primary: { entry: { format: 'sdf', data: 'x' } }, ...extra });
}

test('saf: isValidId yalnızca uuid biçimini kabul eder', () => {
  assert.equal(isValidId('123e4567-e89b-12d3-a456-426614174000'), true);
  assert.equal(isValidId('kötü'), false);
  assert.equal(isValidId('../../etc/passwd'), false);
  assert.equal(isValidId(''), false);
  assert.equal(isValidId(null), false);
});

test('saf: validMeta alanları normalleştirir ve durumu beyaz listeyle sınırlar', () => {
  const m = validMeta({ substance: '  Aspirin  ', cas: '50-78-2', status: 'uçmuş', tags: ['a', 'a', '', 'b'], extra: 'yok', description: 'd' });
  assert.equal(m.substance, 'Aspirin');
  assert.equal(m.cas, '50-78-2');
  assert.equal(m.status, 'taslak'); // geçersiz durum → varsayılan
  assert.deepEqual(m.tags, ['a', 'b']); // tekilleştirme + boş eleme
  assert.equal('extra' in m, false);
  assert.deepEqual(Object.keys(m).sort(), ['cas', 'code', 'description', 'owner', 'status', 'substance', 'tags']);
  assert.ok(STATUS.includes(validMeta({ status: 'onaylandı' }).status));
});

test('saf: safeBase tehlikeli karakterleri temizler', () => {
  assert.equal(safeBase('a/b:c*?.molview'), 'abc');
  assert.equal(safeBase('   '), 'proje');
  assert.equal(safeBase('Aspirin çalışması'), 'Aspirin çalışması');
});

test('saf: recordFromProject proje olmayanı reddeder', () => {
  assert.throws(() => recordFromProject('{}'));
  assert.throws(() => recordFromProject('bozuk'));
  const r = recordFromProject(proj({ name: 'X', meta: { substance: 'S' }, saved: '2020-01-01T00:00:00Z' }));
  assert.equal(r.name, 'X');
  assert.equal(r.meta.substance, 'S');
  assert.equal(r.created, '2020-01-01T00:00:00Z');
});

test('saf: matchQuery ad ve tüm dossier alanlarında arar', () => {
  const r = { name: 'Deneme', meta: validMeta({ cas: '50-78-2', tags: ['kanser'] }) };
  assert.equal(matchQuery(r, ''), true);
  assert.equal(matchQuery(r, 'den'), true);
  assert.equal(matchQuery(r, '50-78'), true);
  assert.equal(matchQuery(r, 'kanser'), true);
  assert.equal(matchQuery(r, 'yok'), false);
});

test('saf: sortRecords ad/tarih/duruma göre sıralar', () => {
  const list = [
    { name: 'B', modified: 10, meta: { status: 'onaylandı' } },
    { name: 'A', modified: 20, meta: { status: 'taslak' } },
  ];
  assert.deepEqual(sortRecords(list, 'name').map((r) => r.name), ['A', 'B']);
  assert.deepEqual(sortRecords(list, 'modified').map((r) => r.name), ['A', 'B']); // yeni→eski
  assert.deepEqual(sortRecords(list, 'status').map((r) => r.meta.status), ['taslak', 'onaylandı']);
});

test('save → list → read turu; id ve gömülü ad/meta', async () => {
  const { ws } = mkws();
  const rec = await ws.save({ name: 'Projem', text: proj(), meta: { substance: 'Aspirin', status: 'incelemede' } });
  assert.ok(isValidId(rec.id));
  assert.equal(rec.name, 'Projem');
  assert.equal(rec.meta.substance, 'Aspirin');
  assert.equal(rec.meta.status, 'incelemede');

  const list = await ws.list();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, rec.id);

  const text = await ws.read(rec.id);
  const json = JSON.parse(text);
  assert.equal(json.name, 'Projem');
  assert.equal(json.meta.substance, 'Aspirin'); // dosyaya gömülü
  assert.equal(json.format, 'molview-project');
});

test('save geçersiz içeriği reddeder', async () => {
  const { ws } = mkws();
  await assert.rejects(() => ws.save({ text: '' }));
  await assert.rejects(() => ws.save({ text: 'bozuk json' }));
  await assert.rejects(() => ws.save({ text: JSON.stringify({ format: 'başka' }) }));
});

test('rename ve updateMeta dosyaya kalıcı yazar', async () => {
  const { ws } = mkws();
  const rec = await ws.save({ name: 'Eski', text: proj() });
  const r2 = await ws.rename({ id: rec.id, name: 'Yeni ad' });
  assert.equal(r2.name, 'Yeni ad');
  assert.equal(JSON.parse(await ws.read(rec.id)).name, 'Yeni ad');

  const r3 = await ws.updateMeta({ id: rec.id, meta: { cas: '64-17-5', status: 'onaylandı', tags: ['x'] } });
  assert.equal(r3.meta.cas, '64-17-5');
  assert.equal(r3.meta.status, 'onaylandı');
  assert.equal(JSON.parse(await ws.read(rec.id)).meta.cas, '64-17-5');
});

test('duplicate yeni kimlik ve "(kopya)" ad üretir', async () => {
  const { ws } = mkws();
  const rec = await ws.save({ name: 'Taban', text: proj() });
  const dup = await ws.duplicate(rec.id);
  assert.notEqual(dup.id, rec.id);
  assert.match(dup.name, /\(kopya\)$/);
  assert.equal((await ws.list()).length, 2);
});

test('delete dosyayı ve katalog kaydını kaldırır', async () => {
  const { ws } = mkws();
  const rec = await ws.save({ text: proj() });
  await ws.delete(rec.id);
  assert.equal((await ws.list()).length, 0);
  await assert.rejects(() => ws.read(rec.id));
});

test('catalog.json silinince list() taramadan yeniden kurar', async () => {
  const { ws, dir } = mkws();
  await ws.save({ name: 'A', text: proj() });
  await ws.save({ name: 'B', text: proj() });
  await fsp.unlink(path.join(dir, 'catalog.json'));
  const list = await ws.list();
  assert.equal(list.length, 2);
  assert.deepEqual(list.map((r) => r.name).sort(), ['A', 'B']);
  assert.ok(fs.existsSync(path.join(dir, 'catalog.json'))); // yeniden yazıldı
});

test('harici silinen dosya list() ile uzlaştırılır', async () => {
  const { ws } = mkws();
  const a = await ws.save({ name: 'A', text: proj() });
  await ws.save({ name: 'B', text: proj() });
  await fsp.unlink(ws._proj(a.id)); // katalog hâlâ 2, disk 1
  const list = await ws.list();
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'B');
});

test('thumbnail PNG yazılır ve kayıtta işaretlenir', async () => {
  const { ws } = mkws();
  const rec = await ws.save({ text: proj(), thumbDataUrl: PNG_1x1 });
  assert.equal(rec.thumb, `${rec.id}.png`);
  assert.ok(fs.existsSync(ws._thumb(rec.id)));
});

test('read geçersiz kimliği reddeder (yol kaçışı yok)', async () => {
  const { ws } = mkws();
  await assert.rejects(() => ws.read('../../etc/passwd'));
  await assert.rejects(() => ws.rename({ id: 'kötü', name: 'x' }));
});
