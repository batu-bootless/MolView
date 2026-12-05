'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const { updateBaseDir, requiredBytes, isNoSpace, freeBytes, writableDir, UPDATE_DIR_NAME } = require('../../electron/update-paths');

const win = path.win32;
const LOCAL = 'C:\\Users\\kullanici\\AppData\\Local';

test('C: dışına kurulumda güncelleme klasörü kurulum sürücüsünde, kurulum klasörünün dışında', () => {
  const seen = [];
  const dir = updateBaseDir({ platform: 'win32', execPath: 'D:\\Programlar\\MolView\\MolView.exe', localAppData: LOCAL, path: win, writable: (d) => (seen.push(d), true) });
  assert.equal(dir, `D:\\Programlar\\${UPDATE_DIR_NAME}`);
  assert.ok(!dir.startsWith('D:\\Programlar\\MolView\\'));
  assert.deepEqual(seen, [dir]);
});

test('kurulum klasörünün yanına yazılamazsa sürücü kökü denenir', () => {
  const dir = updateBaseDir({ platform: 'win32', execPath: 'D:\\Programlar\\MolView\\MolView.exe', localAppData: LOCAL, path: win, writable: (d) => d === `D:\\${UPDATE_DIR_NAME}` });
  assert.equal(dir, `D:\\${UPDATE_DIR_NAME}`);
});

test('sürücü kökündeki kurulum (D:\\MolView) → D:\\MolView-guncelleme', () => {
  const dir = updateBaseDir({ platform: 'win32', execPath: 'd:\\MolView\\MolView.exe', localAppData: LOCAL, path: win, writable: () => true });
  assert.equal(dir.toLowerCase(), `d:\\${UPDATE_DIR_NAME}`.toLowerCase());
});

test('aynı sürücüde, yazılamazsa ya da Windows dışında varsayılan yerler kullanılır (null)', () => {
  const base = { platform: 'win32', localAppData: LOCAL, path: win, writable: () => true };
  assert.equal(updateBaseDir({ ...base, execPath: 'c:\\Users\\kullanici\\AppData\\Local\\Programs\\MolView\\MolView.exe' }), null);
  assert.equal(updateBaseDir({ ...base, execPath: 'D:\\MolView\\MolView.exe', writable: () => false }), null);
  assert.equal(updateBaseDir({ ...base, platform: 'linux', execPath: 'D:\\MolView\\MolView.exe' }), null);
  assert.equal(updateBaseDir({ ...base, localAppData: '', execPath: 'D:\\MolView\\MolView.exe' }), null);
});

test('gereken alan ve disk dolu iletisi', () => {
  assert.equal(requiredBytes([{ size: 800e6 }]), 2.8e9);
  assert.equal(requiredBytes([{ size: 100 }, { size: '100' }, {}]), 700);
  assert.equal(requiredBytes(undefined), 0);
  for (const m of ['ENOSPC: no space left on device, write', 'There is not enough space on the disk.', 'Disk full']) assert.ok(isNoSpace(m), m);
  for (const m of ['net::ERR_CONNECTION_RESET', 'HttpError: 404', '', undefined]) assert.ok(!isNoSpace(m), String(m));
});

test('yazılabilirlik ve boş alan gerçek diskte okunur', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-up-'));
  try {
    assert.ok(writableDir(path.join(tmp, 'a', 'b')));
    assert.deepEqual(fs.readdirSync(path.join(tmp, 'a', 'b')), []); // deneme dosyası kalmaz
    const free = freeBytes(tmp);
    assert.ok(Number.isFinite(free) && free > 0);
    assert.equal(freeBytes(path.join(tmp, 'yok', 'burada')), null);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
