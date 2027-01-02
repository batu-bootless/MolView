'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const M = require('../../electron/mac-update');

const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), `mv-${n}-`));
const YML = `version: 0.58.0
files:
  - url: MolView-0.58.0-mac-arm64.dmg
    sha512: QUJD
    size: 1187549911
  - url: MolView-0.58.0-mac-x64.dmg
    sha512: REVG
    size: 1214333302
path: MolView-0.58.0-mac-arm64.dmg
sha512: QUJD
releaseDate: '2027-01-02T10:00:00.000Z'
`;

test('latest-mac.yml: sürüm, dosyalar, boy ve özet okunur; işlemciye uygun dosya seçilir', () => {
  const info = M.parseYml(YML);
  assert.equal(info.version, '0.58.0');
  assert.deepEqual(info.files, [
    { url: 'MolView-0.58.0-mac-arm64.dmg', sha512: 'QUJD', size: 1187549911 },
    { url: 'MolView-0.58.0-mac-x64.dmg', sha512: 'REVG', size: 1214333302 },
  ]);
  assert.equal(M.pickFile(info, 'arm64').url, 'MolView-0.58.0-mac-arm64.dmg');
  assert.equal(M.pickFile(info, 'x64').size, 1214333302);
  // Başka işlemcinin dosyası seçilmez
  assert.equal(M.pickFile({ files: [info.files[1]] }, 'arm64'), null);
  assert.equal(M.pickFile(M.parseYml(''), 'arm64'), null);
  // Satır sonu ve tırnak biçimleri
  assert.equal(M.parseYml(YML.replace(/\n/g, '\r\n')).files.length, 2);
  assert.equal(M.parseYml('version: "1.2.3"\n# yorum\nfiles:\n  - url: A-mac-x64.dmg\n    size: 5\n').files[0].size, 5);
  // Dosya listesi olmayan eski biçim
  const tek = M.parseYml("version: 0.1.0\npath: MolView-0.1.0-mac-x64.dmg\nsha512: WkhH\nsize: 12\nreleaseDate: '2027-01-01'\n");
  assert.deepEqual(tek.files, [{ url: 'MolView-0.1.0-mac-x64.dmg', sha512: 'WkhH', size: 12 }]);
});

test('adresler ve uygulama yolu', () => {
  const repo = { owner: 'batu-bootless', repo: 'MolView' };
  assert.equal(M.ymlUrl(repo, 'v0.58.0'), 'https://github.com/batu-bootless/MolView/releases/download/v0.58.0/latest-mac.yml');
  assert.equal(M.assetUrl(repo, 'v0.58.0', 'MolView-0.58.0-mac-arm64.dmg'), 'https://github.com/batu-bootless/MolView/releases/download/v0.58.0/MolView-0.58.0-mac-arm64.dmg');
  assert.equal(M.appPathOf('/Applications/MolView.app/Contents/MacOS/MolView'), '/Applications/MolView.app');
  assert.equal(M.appPathOf('/Users/a/Desktop/MolView.app/Contents/MacOS/MolView'), '/Users/a/Desktop/MolView.app');
  assert.equal(M.appPathOf('/usr/local/bin/molview'), '');
  assert.equal(M.appPathOf('C:\\Program Files\\MolView.app\\Contents\\MacOS\\MolView'), 'C:\\Program Files\\MolView.app'); // ayraçtan bağımsız
  assert.equal(M.appPathOf('/Applications/MolView.app/Contents/MacOS/alt/MolView'), '');
  assert.equal(M.appPathOf(''), '');
  assert.ok(M.requiredBytes(1_000_000_000) > 2_000_000_000 && M.requiredBytes(0) === 0);
});

test('kendini değiştiremeyeceği durumlar: geçici kopya ve yazma izni olmayan klasör', () => {
  const dir = tmp('blok');
  const app = path.join(dir, 'MolView.app');
  fs.mkdirSync(path.join(app, 'Contents', 'MacOS'), { recursive: true });
  const exe = path.join(app, 'Contents', 'MacOS', 'MolView');
  fs.writeFileSync(exe, '');
  assert.equal(M.blockReason({ execPath: exe }), '');
  assert.equal(M.blockReason({ execPath: '/private/var/folders/x/AppTranslocation/ABC/d/MolView.app/Contents/MacOS/MolView' }), 'translocated');
  assert.equal(M.blockReason({ execPath: '/usr/bin/node' }), 'unknown');
  const ro = { ...fs, accessSync: () => { throw new Error('EACCES'); } };
  assert.equal(M.blockReason({ execPath: exe, fs: ro }), 'readonly');
});

/** Gövdesi parça parça gelen sahte yanıt. */
function response(body, { status = 200, length } = {}) {
  const parts = Array.isArray(body) ? body : [body];
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k) => (k.toLowerCase() === 'content-length' ? String(length ?? parts.reduce((s, p) => s + Buffer.from(p).length, 0)) : null) },
    body: (async function* gen() { for (const p of parts) yield Buffer.from(p); })(),
  };
}

test('indirme: özet doğrulanır, yüzde bildirilir', async () => {
  const dir = tmp('indir');
  const data = ['MolView disk görüntüsü ', 'ikinci parça'];
  const sha512 = crypto.createHash('sha512').update(data.join('')).digest('base64');
  const size = Buffer.from(data.join('')).length;
  const dest = path.join(dir, 'yeni.dmg');
  const pct = [];
  const r = await M.downloadDmg({ fetch: async () => response(data), url: 'https://example.invalid/a.dmg', dest, sha512, size, onProgress: (p) => pct.push(p) });
  assert.equal(r.bytes, size);
  assert.equal(fs.readFileSync(dest, 'utf8'), data.join(''));
  assert.equal(pct.at(-1), 100);
  assert.deepEqual([...pct].sort((a, b) => a - b), pct, 'yüzde geri gitmez');
});

test('indirme: özet tutmazsa dosya silinir ve hata verilir; HTTP hatası da yükselir', async () => {
  const dir = tmp('indir2');
  const dest = path.join(dir, 'yeni.dmg');
  await assert.rejects(
    M.downloadDmg({ fetch: async () => response('bozuk veri'), url: 'https://example.invalid/a.dmg', dest, sha512: crypto.createHash('sha512').update('baska').digest('base64') }),
    /doğrulanamadı/,
  );
  assert.equal(fs.existsSync(dest), false, 'yarım dosya bırakılmaz');
  await assert.rejects(M.downloadDmg({ fetch: async () => response('veri', { status: 404 }), url: 'https://example.invalid/a.dmg', dest }), /HTTP 404/);
  assert.equal(fs.existsSync(dest), false);
  // Boy tutmazsa da kabul edilmez
  await assert.rejects(M.downloadDmg({ fetch: async () => response('veri'), url: 'https://example.invalid/a.dmg', dest, size: 99 }), /doğrulanamadı/);
});

/** hdiutil/ditto/xattr yerine geçen sahte komut çalıştırıcı. */
function runner({ mountApp = 'MolView.app', failDitto = false } = {}) {
  const calls = [];
  const run = async (cmd, args) => {
    calls.push([cmd, ...args]);
    if (cmd === 'hdiutil' && args[0] === 'attach') {
      const mnt = args[args.indexOf('-mountpoint') + 1];
      fs.mkdirSync(path.join(mnt, mountApp, 'Contents', 'MacOS'), { recursive: true });
      fs.writeFileSync(path.join(mnt, mountApp, 'Contents', 'MacOS', 'MolView'), 'yeni sürüm');
    } else if (cmd === 'ditto') {
      if (failDitto) throw new Error('ditto: Operation not permitted');
      fs.cpSync(args[0], args[1], { recursive: true });
    }
    return { stdout: '' };
  };
  return { run, calls };
}

function installed(dir, text = 'eski sürüm') {
  const app = path.join(dir, 'MolView.app');
  fs.mkdirSync(path.join(app, 'Contents', 'MacOS'), { recursive: true });
  fs.writeFileSync(path.join(app, 'Contents', 'MacOS', 'MolView'), text);
  return app;
}

test('kurulum: disk görüntüsü bağlanır, uygulama değiştirilir, artıklar kalmaz', async () => {
  const dir = tmp('kur');
  const app = installed(dir);
  const dmg = path.join(dir, 'indirilen.dmg');
  fs.writeFileSync(dmg, 'x');
  const { run, calls } = runner();
  const out = await M.installApp({ dmg, appPath: app, run, stamp: 77 });
  assert.equal(out, app);
  assert.equal(fs.readFileSync(path.join(app, 'Contents', 'MacOS', 'MolView'), 'utf8'), 'yeni sürüm');
  assert.deepEqual(fs.readdirSync(dir).filter((n) => n.startsWith('.MolView-')), [], 'geçici klasör kalmaz');
  const names = calls.map((c) => c.join(' '));
  assert.ok(names.some((c) => c.startsWith('hdiutil attach')) && names.some((c) => c.startsWith('hdiutil detach')), 'görüntü bağlanıp çözülür');
  assert.ok(names.some((c) => c.startsWith('xattr -dr com.apple.quarantine')), 'karantina imi kaldırılır');
});

test('kurulum: adı başka olan paket de bulunur', async () => {
  const dir = tmp('kur2');
  const app = installed(dir);
  const dmg = path.join(dir, 'a.dmg');
  fs.writeFileSync(dmg, 'x');
  await M.installApp({ dmg, appPath: app, run: runner({ mountApp: 'MolView 0.58.app' }).run, stamp: 1 });
  assert.equal(fs.readFileSync(path.join(app, 'Contents', 'MacOS', 'MolView'), 'utf8'), 'yeni sürüm');
});

test('kurulum yarıda kalırsa eski sürüm yerinde kalır', async () => {
  const dir = tmp('kur3');
  const app = installed(dir);
  const dmg = path.join(dir, 'a.dmg');
  fs.writeFileSync(dmg, 'x');
  // 1) Kopyalama düşerse paket hiç ellenmez
  await assert.rejects(M.installApp({ dmg, appPath: app, run: runner({ failDitto: true }).run, stamp: 2 }), /Operation not permitted/);
  assert.equal(fs.readFileSync(path.join(app, 'Contents', 'MacOS', 'MolView'), 'utf8'), 'eski sürüm');
  assert.deepEqual(fs.readdirSync(dir).filter((n) => n.startsWith('.MolView-')), []);
  // 2) Yerine taşıma düşerse eski paket geri konur
  const fake = { ...fs, promises: { ...fs.promises, rename: async (a, b) => { if (a.includes('.MolView-yeni-')) throw new Error('EXDEV'); return fs.promises.rename(a, b); } } };
  await assert.rejects(M.installApp({ dmg, appPath: app, run: runner().run, fs: fake, stamp: 3 }), /EXDEV/);
  assert.equal(fs.readFileSync(path.join(app, 'Contents', 'MacOS', 'MolView'), 'utf8'), 'eski sürüm', 'eski sürüm geri kondu');
  assert.deepEqual(fs.readdirSync(dir).filter((n) => n.startsWith('.MolView-')), []);
});

test('yarıda kalmış güncellemelerin artıkları silinir', async () => {
  const dir = tmp('artik');
  const app = installed(dir);
  for (const n of ['.MolView-yeni-1', '.MolView-eski-2']) fs.mkdirSync(path.join(dir, n, 'MolView.app'), { recursive: true });
  const dl = path.join(dir, 'indirme');
  fs.mkdirSync(dl);
  fs.writeFileSync(path.join(dl, 'a.dmg'), 'x');
  const gone = await M.cleanupLeftovers({ appPath: app, downloadDir: dl });
  assert.equal(gone.length, 3);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['MolView.app']);
  assert.deepEqual(await M.cleanupLeftovers({ appPath: app }), [], 'temizken bir şey silinmez');
  assert.ok(fs.existsSync(app), 'kurulu uygulamaya dokunulmaz');
});

test('latest-mac.yml üretici: derlenen dosyalardan sürüm, boy ve özet yazar', () => {
  const dir = tmp('yml');
  const { buildYml } = require('../../tools/mac_update_yml');
  for (const a of ['arm64', 'x64']) fs.writeFileSync(path.join(dir, `MolView-0.58.0-mac-${a}.dmg`), `disk görüntüsü ${a}`);
  const text = buildYml({ dist: dir, version: '0.58.0', date: '2027-01-02T00:00:00.000Z' });
  const info = M.parseYml(text);
  assert.equal(info.version, '0.58.0');
  assert.equal(info.files.length, 2);
  for (const arch of ['arm64', 'x64']) {
    const f = M.pickFile(info, arch);
    const raw = fs.readFileSync(path.join(dir, f.url));
    assert.equal(f.sha512, crypto.createHash('sha512').update(raw).digest('base64'));
    assert.equal(f.size, raw.length);
  }
  // Tek işlemci derlendiyse o dosya yazılır; hiç yoksa hata verilir
  fs.rmSync(path.join(dir, 'MolView-0.58.0-mac-x64.dmg'));
  assert.equal(M.parseYml(buildYml({ dist: dir, version: '0.58.0' })).files.length, 1);
  assert.throws(() => buildYml({ dist: dir, version: '9.9.9' }), /MolView-9\.9\.9-mac-\*\.dmg yok/);
});

test('yer denetimi: indirme ve uygulama diski ayrı ayrı bakılır, aynı diskte toplanır', () => {
  const size = 1_000_000_000;
  const dev = (n) => ({ statSync: () => ({ dev: n }) });
  // Aynı disk: indirme + açılan kopya + eski paket birlikte gerekir
  const bir = { size, dlDir: '/Users/a/Library', appDir: '/Applications', fs: dev(1), free: () => 2_000_000_000 };
  assert.equal(M.spaceCheck(bir).need, M.requiredBytes(size));
  assert.equal(M.spaceCheck({ ...bir, free: () => 3_000_000_000 }), null);
  // Ayrı disk: her biri kendi payı kadar
  const iki = { size, dlDir: '/Users/a/Library', appDir: '/Volumes/Disk/Uygulamalar', fs: { statSync: (p) => ({ dev: p.startsWith('/Volumes') ? 2 : 1 }) } };
  assert.equal(M.spaceCheck({ ...iki, free: () => 1_500_000_000 }).dir, '/Volumes/Disk/Uygulamalar');
  assert.equal(M.spaceCheck({ ...iki, free: (d) => (d.startsWith('/Volumes') ? 9e9 : 1e8) }).dir, '/Users/a/Library');
  assert.equal(M.spaceCheck({ ...iki, free: () => 9e9 }), null);
  // Boş alan okunamıyorsa ya da boy bilinmiyorsa engellenmez
  assert.equal(M.spaceCheck({ ...bir, free: () => null }), null);
  assert.equal(M.spaceCheck({ ...bir, size: 0 }), null);
});
