'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const S = require('../../electron/data-safety');

const win = path.win32;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mv-safety-'));

test('kurulum klasörü yalnızca Windows paketinde', () => {
  assert.equal(S.installDirOf({ platform: 'win32', execPath: 'D:\\MolView\\MolView.exe', path: win }), 'D:\\MolView');
  assert.equal(S.installDirOf({ platform: 'win32', execPath: 'D:\\MolView\\MolView.exe', packaged: false, path: win }), null);
  assert.equal(S.installDirOf({ platform: 'darwin', execPath: '/Applications/MolView.app/Contents/MacOS/MolView' }), null);
});

test('isInside: büyük/küçük harf duyarsız, ad öneki içerde sayılmaz', () => {
  const o = { path: win };
  assert.ok(S.isInside('D:\\MolView', 'd:\\molview', o));
  assert.ok(S.isInside('D:\\MolView\\MolView Çalışma Alanı', 'D:\\MolView', o));
  assert.ok(S.isInside('d:\\molview\\a\\b\\', 'D:\\MolView\\', o));
  assert.ok(!S.isInside('D:\\MolView-modeller', 'D:\\MolView', o));
  assert.ok(!S.isInside('D:\\MolView Çalışma Alanı', 'D:\\MolView', o));
  assert.ok(!S.isInside('C:\\MolView\\x', 'D:\\MolView', o));
  assert.ok(S.isInside('D:\\x', 'D:\\', o));
  assert.ok(!S.isInside('', 'D:\\MolView', o));
  assert.ok(!S.isInside('D:\\x', null, o));
});

test('siblingDir: kurulum klasörünün yanında, varsa numaralı ad; olmazsa sürücü kökü', () => {
  const exists = (p) => p === 'D:\\Programlar\\MolView Çalışma Alanı';
  assert.equal(S.siblingDir('D:\\Programlar\\MolView', 'MolView Çalışma Alanı', { path: win, exists, writable: () => true }), 'D:\\Programlar\\MolView Çalışma Alanı (2)');
  assert.equal(S.siblingDir('D:\\Programlar\\MolView', 'X', { path: win, exists: () => false, writable: (d) => d === 'D:\\' }), 'D:\\X');
  assert.equal(S.siblingDir('D:\\Programlar\\MolView', 'X', { path: win, exists: () => false, writable: () => false }), null);
  // sürücü kökündeki kuruluma (D:\) dışarıda yer yok
  assert.equal(S.siblingDir('D:\\', 'X', { path: win, exists: () => false, writable: () => true }), null);
});

test('rescueFromInstallDir: kurulum klasöründeki çalışma alanı ve modeller dışarı taşınır, geçici klasör sıfırlanır', () => {
  const present = new Set(['D:\\MolView\\MolView Çalışma Alanı', 'd:\\molview\\modeller']);
  const renames = [];
  const fsx = {
    exists: (p) => present.has(p),
    rename: (a, b) => { renames.push([a, b]); present.delete(a); present.add(b); },
    writable: () => true,
  };
  const settings = { workspaceDir: 'D:\\MolView\\MolView Çalışma Alanı', aiModelsDir: 'd:\\molview\\modeller', qmTempDir: 'D:\\MolView\\tmp', language: 'tr' };
  const r = S.rescueFromInstallDir(settings, 'D:\\MolView', { path: win, fsx });
  assert.deepEqual(r.patch, { workspaceDir: 'D:\\MolView Çalışma Alanı', aiModelsDir: 'D:\\MolView-modeller', qmTempDir: '' });
  assert.equal(r.moved.length, 2);
  assert.deepEqual(renames[0], ['D:\\MolView\\MolView Çalışma Alanı', 'D:\\MolView Çalışma Alanı']);
  assert.equal(r.failed.length, 0);
});

test('rescueFromInstallDir: dışarıdaki klasörlere dokunmaz; silinmiş klasörde varsayılana döner; taşınamazsa bildirir', () => {
  const none = S.rescueFromInstallDir({ workspaceDir: 'E:\\Projeler', aiModelsDir: '' }, 'D:\\MolView', { path: win, fsx: { exists: () => true, rename: () => assert.fail('taşınmamalı'), writable: () => true } });
  assert.deepEqual(none.patch, {});
  const gone = S.rescueFromInstallDir({ workspaceDir: 'D:\\MolView\\Projeler' }, 'D:\\MolView', { path: win, fsx: { exists: () => false, rename: () => assert.fail(), writable: () => true } });
  assert.deepEqual(gone.patch, { workspaceDir: '' });
  const busy = S.rescueFromInstallDir({ workspaceDir: 'D:\\MolView\\Projeler' }, 'D:\\MolView', {
    path: win,
    fsx: { exists: (p) => p === 'D:\\MolView\\Projeler', rename: () => { throw new Error('EBUSY'); }, writable: () => true },
  });
  assert.deepEqual(busy.patch, {});
  assert.equal(busy.failed.length, 1);
  assert.equal(S.rescueFromInstallDir({ workspaceDir: 'D:\\MolView\\x' }, null).moved.length, 0);
});

test('rescueFromInstallDir gerçek dosya sisteminde klasörü içeriğiyle taşır', () => {
  const root = tmp();
  const inst = path.join(root, 'MolView');
  const ws = path.join(inst, 'Projeler');
  fs.mkdirSync(path.join(ws, '.molview-data'), { recursive: true });
  fs.writeFileSync(path.join(ws, 'a.molview'), '{}');
  const r = S.rescueFromInstallDir({ workspaceDir: ws }, inst);
  assert.equal(r.patch.workspaceDir, path.join(root, S.WORKSPACE_DIR_NAME));
  assert.ok(fs.existsSync(path.join(r.patch.workspaceDir, 'a.molview')));
  assert.ok(!fs.existsSync(ws));
  fs.rmSync(root, { recursive: true, force: true });
});

test('yedekli JSON: asıl dosya bozulursa .yedek okunur; ikisi de yoksa null', () => {
  const dir = tmp();
  const f = path.join(dir, 'alt', 'settings.json');
  assert.deepEqual(S.readJsonSafeSync(f), { data: null, from: null });
  S.writeJsonSafeSync(f, { workspaceDir: 'E:\\Projeler', language: 'en' });
  assert.deepEqual(S.readJsonSafeSync(f), { data: { workspaceDir: 'E:\\Projeler', language: 'en' }, from: 'main' });
  fs.writeFileSync(f, '{"workspaceDir": "E:\\\\Pro'); // yarım yazılmış
  assert.deepEqual(S.readJsonSafeSync(f), { data: { workspaceDir: 'E:\\Projeler', language: 'en' }, from: 'backup' });
  fs.writeFileSync(f, '');
  assert.equal(S.readJsonSafeSync(f).from, 'backup');
  // BOM'lu dosya da okunur
  fs.writeFileSync(f, '\uFEFF{"a":1}');
  assert.deepEqual(S.readJsonSafeSync(f), { data: { a: 1 }, from: 'main' });
  // geçici dosya kalmaz
  assert.deepEqual(fs.readdirSync(path.dirname(f)).sort(), ['settings.json', 'settings.json.yedek']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('arayüz deposu: yalnızca molview.* metin kayıtları; eksikler geri yazılır, var olanlara dokunulmaz', () => {
  assert.deepEqual(S.cleanStore({ 'molview.a': '1', other: 'x', 'molview.b': 2, 'molview.c': 'ü' }), { 'molview.a': '1', 'molview.c': 'ü' });
  assert.deepEqual(S.cleanStore(null), {});
  assert.deepEqual(S.cleanStore(['molview.a']), {});
  const store = new Map([['molview.recent', '["yeni"]']]);
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v) };
  const done = S.restoreMissing(storage, { 'molview.recent': '["eski"]', 'molview.userFragments': '[1]', yabanci: 'x' });
  assert.deepEqual(done, ['molview.userFragments']);
  assert.equal(store.get('molview.recent'), '["yeni"]');
  assert.equal(store.get('molview.userFragments'), '[1]');
  assert.ok(!store.has('yabanci'));
});

test('önceki çalışma alanları bulunur (aday klasör, bir alt düzey, kurtarılan veriler klasörü)', () => {
  const root = tmp();
  const mk = (rel, projects) => {
    const d = path.join(root, rel);
    fs.mkdirSync(path.join(d, '.molview-data'), { recursive: true });
    for (let i = 0; i < projects; i++) {
      fs.mkdirSync(path.join(d, `Müşteri ${i}`), { recursive: true });
      fs.writeFileSync(path.join(d, `Müşteri ${i}`, `MV-${i}.molview`), '{}');
    }
    return d;
  };
  const a = mk('MolView Çalışma Alanı', 3);
  const b = mk(path.join('MolView-kullanici-verileri', 'Projeler'), 1);
  mk('Bos Alan', 0); // projesiz çalışma alanı sayılmaz
  fs.mkdirSync(path.join(root, 'Sıradan klasör'));
  const cur = mk('Şimdiki', 2);
  const found = S.findWorkspaces([root, path.join(root, 'yok')], { current: cur });
  assert.deepEqual(found.map((w) => [w.dir, w.projects]), [[a, 3], [b, 1]]);
  assert.equal(S.countProjects(a), 3);
  assert.equal(S.countProjects(a, { limit: 2 }), 2);
  fs.rmSync(root, { recursive: true, force: true });
});

test('çalışma alanı adayları: userData, belgeler, masaüstü, kurulum klasörünün yanı ve sürücü kökleri', () => {
  const c = S.workspaceCandidates({ userData: 'C:\\Users\\k\\AppData\\Roaming\\MolView', installDir: 'D:\\Programlar\\MolView', documents: 'C:\\Users\\k\\Documents', desktop: '', platform: 'win32', path: win });
  assert.deepEqual(c, ['C:\\Users\\k\\AppData\\Roaming\\MolView\\workspace', 'C:\\Users\\k\\Documents', 'D:\\Programlar', 'D:\\', 'C:\\']);
});

test('yarım kalmış güncellemenin old-install klasörleri de aranır; geçici yer tanınır', () => {
  const root = tmp();
  const inst = path.join(root, 'MolView');
  const oi = path.join(root, 'Guncelleme-MolView', 'gecici', 'nsa12.tmp', 'old-install');
  const ws = path.join(oi, 'MolView Çalışma Alanı');
  fs.mkdirSync(path.join(ws, '.molview-data'), { recursive: true });
  fs.writeFileSync(path.join(ws, 'a.molview'), '{}');
  fs.mkdirSync(path.join(root, 'Guncelleme-MolView', 'gecici', 'baska'), { recursive: true });
  const c = S.workspaceCandidates({ userData: path.join(root, 'ud'), installDir: inst, platform: 'linux' });
  assert.ok(c.includes(oi));
  assert.ok(!c.some((d) => d.includes('baska')));
  const found = S.findWorkspaces(c);
  assert.deepEqual(found.map((w) => w.dir), [ws]);
  assert.ok(S.isTransientLocation(ws));
  assert.ok(S.isTransientLocation('D:\\Korunan-MolView-verileri-1234\\Projeler'));
  assert.ok(!S.isTransientLocation('D:\\MolView Çalışma Alanı'));
  assert.ok(!S.isTransientLocation('D:\\old-installer-notes'));
  fs.rmSync(root, { recursive: true, force: true });
});
