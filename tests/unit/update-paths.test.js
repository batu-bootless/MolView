'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const { updateBaseDir, oldUpdateDirs, requiredBytes, isNoSpace, isMissingUpdate, freeBytes, writableDir, UPDATE_DIR_NAME } = require('../../electron/update-paths');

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

test('sürücü kökündeki kurulum (D:\\MolView) → D:\\Guncelleme-MolView', () => {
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

const { modelsDirFor, MODELS_DIR_NAME } = require('../../electron/update-paths');
const pending = require('../../electron/ai/pending');
const UD = 'C:\\Users\\kullanici\\AppData\\Roaming\\MolView';

test('modeller: D:\'ye kurulumda her zaman kurulum sürücüsünde; seçilen klasör önce gelir', () => {
  const base = { platform: 'win32', userData: UD, path: win, writable: () => true };
  assert.equal(modelsDirFor({ ...base, execPath: 'D:\\Programlar\\MolView\\MolView.exe' }), `D:\\Programlar\\${MODELS_DIR_NAME}`);
  assert.equal(modelsDirFor({ ...base, execPath: 'D:\\Programlar\\MolView\\MolView.exe', writable: (d) => d === `D:\\${MODELS_DIR_NAME}` }), `D:\\${MODELS_DIR_NAME}`);
  assert.equal(modelsDirFor({ ...base, execPath: 'D:\\MolView\\MolView.exe' }), `D:\\${MODELS_DIR_NAME}`, 'C:\'de eski model olsa da D:');
  assert.equal(modelsDirFor({ ...base, execPath: 'D:\\MolView\\MolView.exe', custom: 'E:\\Modeller' }), 'E:\\Modeller', 'seçilen klasör');
  assert.equal(modelsDirFor({ ...base, execPath: 'C:\\Program\\MolView\\MolView.exe', custom: 'E:\\Modeller' }), 'E:\\Modeller', 'C:\'ye kurulumda da seçilen klasör');
  assert.equal(modelsDirFor({ ...base, execPath: 'D:\\MolView\\MolView.exe', custom: 'E:\\Yok', writable: (d) => !d.startsWith('E:') }), `D:\\${MODELS_DIR_NAME}`, 'seçilen klasöre yazılamazsa varsayılan');
  assert.equal(modelsDirFor({ ...base, execPath: 'C:\\Users\\kullanici\\AppData\\Local\\Programs\\MolView\\MolView.exe' }), `${UD}\\models`);
  assert.equal(modelsDirFor({ ...base, execPath: 'D:\\MolView\\MolView.exe', writable: () => false }), `${UD}\\models`);
  assert.equal(modelsDirFor({ ...base, platform: 'linux', execPath: '/opt/MolView/molview', userData: '/home/k/.config/MolView', path: path.posix }), '/home/k/.config/MolView/models');
});

test('bekleyen indirmeler listesi: ekle, tekrarsız, çıkar, boşalınca dosya silinir', () => {
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-pend-'));
  try {
    assert.deepEqual(pending.read(ud), []);
    pending.add(ud, ['arama', 'hafif']);
    pending.add(ud, ['hafif']);
    assert.deepEqual(pending.read(ud), ['arama', 'hafif']);
    pending.remove(ud, 'arama');
    assert.deepEqual(pending.read(ud), ['hafif']);
    pending.remove(ud, 'hafif');
    assert.ok(!fs.existsSync(path.join(ud, pending.FILE)));
    fs.writeFileSync(path.join(ud, pending.FILE), '{bozuk');
    assert.deepEqual(pending.read(ud), []);
  } finally {
    fs.rmSync(ud, { recursive: true, force: true });
  }
});

test('modelsDirCandidates: kurulum klasörünün yanı, sürücü kökü ve eski klasör (yazılabilirlikten bağımsız)', () => {
  const { modelsDirCandidates } = require('../../electron/update-paths');
  const w = path.win32;
  const list = modelsDirCandidates({ platform: 'win32', execPath: 'D:\\Program Files\\MolView\\MolView.exe', userData: 'C:\\Users\\a\\AppData\\Roaming\\MolView', path: w });
  assert.deepEqual(list, ['C:\\Users\\a\\AppData\\Roaming\\MolView\\models', 'D:\\Program Files\\MolView-modeller', 'D:\\MolView-modeller']);
  assert.deepEqual(modelsDirCandidates({ platform: 'linux', execPath: '/opt/m/m', userData: '/home/a/.config/MolView', path: path.posix }), ['/home/a/.config/MolView/models']);
});

test('güncelleme klasörü kurulum klasörünün adıyla başlamaz (kurulum programı kendini kapatmasın)', () => {
  for (const exe of ['D:\\MolView\\MolView.exe', 'D:\\Programlar\\MolView\\MolView.exe', 'E:\\Guncelleme\\MolView.exe', 'E:\\G\\MolView.exe']) {
    const dir = updateBaseDir({ platform: 'win32', execPath: exe, localAppData: LOCAL, path: win, writable: () => true });
    const inst = win.dirname(exe).toLowerCase();
    assert.ok(!dir || !dir.toLowerCase().startsWith(inst), `${exe} → ${dir}`);
  }
  // Kurulum klasörü E:\G ise E:\Guncelleme-MolView yolu "E:\G" ile başlar: o aday kullanılmaz
  assert.equal(updateBaseDir({ platform: 'win32', execPath: 'E:\\G\\MolView.exe', localAppData: LOCAL, path: win, writable: () => true }), null);
});

test('eski güncelleme klasörleri (silinmek üzere)', () => {
  assert.deepEqual(oldUpdateDirs({ platform: 'win32', execPath: 'D:\\Programlar\\MolView\\MolView.exe', path: win }), ['D:\\Programlar\\MolView-guncelleme', 'D:\\MolView-guncelleme']);
  assert.deepEqual(oldUpdateDirs({ platform: 'win32', execPath: 'D:\\MolView\\MolView.exe', path: win }), ['D:\\MolView-guncelleme']);
  assert.deepEqual(oldUpdateDirs({ platform: 'linux', execPath: '/opt/MolView/molview' }), []);
});

test('güncelleme dosyası henüz yokken çıkan hata tanınır (yükleme sürerken 404)', () => {
  const yes = [
    'HttpError: 404 Not Found "method: GET url: https://github.com/.../latest.yml"',
    'Cannot find channel "latest.yml" update info: HttpError: 404',
    'HTTP 404',
    'statusCode: 404',
  ];
  for (const m of yes) assert.equal(isMissingUpdate(m), true, m);
  const no = ['ENOSPC: no space left on device', 'net::ERR_INTERNET_DISCONNECTED', 'HttpError: 403 rate limit exceeded', ''];
  for (const m of no) assert.equal(isMissingUpdate(m), false, m);
  // yer sorunu ile karışmaz
  assert.equal(isNoSpace('HttpError: 404'), false);
});
