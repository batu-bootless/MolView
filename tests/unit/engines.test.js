'use strict';
/*
 * Hesap motoru yöneticisi (electron/engines/manager.js) — sahte küçük paketle uçtan uca kurulum.
 * Paket arşivi testte saf JS ile (ustar + gzip) üretilir; sürücü yerine Node betiği çalışır.
 * Windows, Mac ve Linux'ta aynı şekilde çalışır (CI'da Windows'ta da koşar).
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { EngineManager, platformKey, pythonIn, READY } = require('../../electron/engines/manager');

const PLAT = platformKey();

const { fakePack, sha, DRIVER } = require('../helpers/fake-pack');

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-eng-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const drv = path.join(root, 'fake-driver.js');
  fs.writeFileSync(drv, DRIVER);
  return { root, dir: path.join(root, 'engines'), drv };
}

function manifestFor(buf, packVersion = 1, extra = {}) {
  return { packVersion, minPack: 1, driver: 1, assets: { [PLAT]: { file: `molview-motor-${packVersion}-${PLAT}.tar.gz`, url: 'http://127.0.0.1:9/x', sha256: sha(buf), size: buf.length, unpacked: 4096 } }, ...extra };
}

function mgr(env, manifest, more = {}) {
  return new EngineManager({
    dir: env.dir,
    manifest,
    driverDir: env.root,
    command: (kind, d) => (kind === 'unpack' ? null : [process.execPath, [env.drv, kind, d]]),
    ...more,
  });
}

const end = (m) => new Promise((resolve) => m.once('end', resolve));

/* ---------- testler ---------- */
test('platform anahtarı ve Python yolu', () => {
  assert.equal(platformKey('win32', 'x64'), 'win-x64');
  assert.equal(platformKey('darwin', 'arm64'), 'mac-arm64');
  assert.equal(platformKey('darwin', 'x64'), 'mac-x64');
  assert.equal(platformKey('linux', 'x64'), 'linux-x64');
  assert.equal(platformKey('linux', 'ia32'), null);
  assert.equal(platformKey('freebsd', 'x64'), null);
  assert.equal(pythonIn('/a', 'win32'), path.join('/a', 'python.exe'));
  assert.equal(pythonIn('/a', 'linux'), path.join('/a', 'bin', 'python'));
});

test('durum: manifest yoksa ya da bu platform yoksa "yok"', (t) => {
  const env = setup(t);
  assert.equal(mgr(env, null).status().state, 'unavailable');
  const other = { packVersion: 1, assets: { 'linux-riscv': { file: 'a', url: 'b', sha256: 'c', size: 1 } } };
  const m = mgr(env, other);
  assert.equal(m.status().state, 'unavailable');
  assert.throws(() => m.install({ source: 'net' }), (e) => e.code === 'E_UNAVAILABLE');
  const buf = fakePack();
  const st = mgr(env, manifestFor(buf)).status();
  assert.equal(st.state, 'none');
  assert.equal(st.download.size, buf.length);
  assert.equal(st.installed, null);
});

test('paket dosyasından kurulum: doğrulama, açma, sınama, hazır işareti', async (t) => {
  const env = setup(t);
  const buf = fakePack();
  const file = path.join(env.root, 'paket.tar.gz');
  fs.writeFileSync(file, buf);
  const m = mgr(env, manifestFor(buf));
  const phases = [];
  m.on('progress', (p) => phases.push(p.phase));
  const r = m.install({ source: 'file', file });
  assert.ok(r.started);
  assert.equal(m.status().state, 'installing');
  assert.deepEqual(m.install({ source: 'file', file }), { busy: true });
  const e = await end(m);
  assert.deepEqual(e, { ok: true });
  for (const ph of ['verify', 'extract', 'selftest']) assert.ok(phases.includes(ph), `evre ${ph} yok: ${phases}`);
  const st = m.status();
  assert.equal(st.state, 'ready');
  assert.equal(st.installed.version, 1);
  const info = JSON.parse(fs.readFileSync(path.join(env.dir, '1', READY), 'utf8'));
  assert.equal(info.sha256, sha(buf));
  assert.ok(info.selftest[0].ok);
  assert.equal(m.pythonPath(), pythonIn(path.join(env.dir, '1')));
  assert.ok(m.shareDir('xtb').endsWith(path.join('share', 'xtb')));
  // geçici kurulum klasörü kalmamalı, kaynak dosya silinmemeli
  assert.deepEqual(fs.readdirSync(env.dir).filter((n) => n.startsWith('.kurulum-')), []);
  assert.ok(fs.existsSync(file));
  const caps = await m.capabilities();
  assert.equal(caps.driver, 1);
});

test('sha256 tutmayan dosya reddedilir, hiçbir şey kurulmaz', async (t) => {
  const env = setup(t);
  const buf = fakePack();
  const file = path.join(env.root, 'bozuk.tar.gz');
  fs.writeFileSync(file, fakePack('ok', { 'fazla.txt': 'değiştirilmiş' }));
  const m = mgr(env, manifestFor(buf));
  m.install({ source: 'file', file });
  const e = await end(m);
  assert.equal(e.code, 'E_PACKFILE');
  assert.match(e.error, /doğrulama tutmadı/);
  const st = m.status();
  assert.equal(st.state, 'none');
  assert.equal(st.error.code, 'E_PACKFILE');
  assert.equal(m.installed(), null);
});

test('disk yetersizse E_DISK ve gereken/boş miktar yazılır', async (t) => {
  const env = setup(t);
  const buf = fakePack();
  const file = path.join(env.root, 'paket.tar.gz');
  fs.writeFileSync(file, buf);
  const m = mgr(env, manifestFor(buf), { freeBytes: () => 1024 });
  m.install({ source: 'file', file });
  const e = await end(m);
  assert.equal(e.code, 'E_DISK');
  assert.match(e.error, /GB gerekiyor, 0,0 GB boş/);
  assert.equal(m.installed(), null);
});

test('öz sınama başarısızsa E_SELFTEST, yarım kurulum hazır görünmez', async (t) => {
  const env = setup(t);
  const buf = fakePack('fail');
  const file = path.join(env.root, 'paket.tar.gz');
  fs.writeFileSync(file, buf);
  const m = mgr(env, manifestFor(buf));
  m.install({ source: 'file', file });
  const e = await end(m);
  assert.equal(e.code, 'E_SELFTEST');
  assert.match(e.error, /hf_sto3g/);
  assert.equal(m.installed(), null);
  assert.equal(m.status().state, 'none');
  assert.deepEqual(fs.readdirSync(env.dir).filter((n) => n !== 'downloads'), []);
});

test('hazır işareti olmayan klasör (yarım açılmış paket) kurulu sayılmaz', (t) => {
  const env = setup(t);
  const d = path.join(env.dir, '1');
  fs.mkdirSync(path.dirname(pythonIn(d)), { recursive: true });
  fs.writeFileSync(pythonIn(d), '');
  const m = mgr(env, manifestFor(fakePack()));
  assert.equal(m.installed(), null);
  assert.equal(m.status().state, 'none');
  assert.equal(m.pythonPath(), null);
  // işaret var ama Python yoksa da kurulu sayılmaz
  const d2 = path.join(env.dir, '2');
  fs.mkdirSync(d2, { recursive: true });
  fs.writeFileSync(path.join(d2, READY), '{}');
  assert.equal(m.installed(), null);
});

test('kurulum iptal edilebilir; iptalden sonra kalıntı kalmaz', async (t) => {
  const env = setup(t);
  const buf = fakePack('hang');
  const file = path.join(env.root, 'paket.tar.gz');
  fs.writeFileSync(file, buf);
  const m = mgr(env, manifestFor(buf));
  m.on('progress', (p) => { if (p.phase === 'selftest') setTimeout(() => m.cancel(), 100); });
  const t0 = Date.now();
  m.install({ source: 'file', file });
  const e = await end(m);
  assert.deepEqual(e, { cancelled: true });
  assert.ok(Date.now() - t0 < 30000, 'iptal hızlı olmalı');
  assert.equal(m.installed(), null);
  assert.equal(m.status().state, 'none');
  assert.equal(m.status().error, null);
  assert.deepEqual(fs.readdirSync(env.dir).filter((n) => n.startsWith('.kurulum-') || /^\d+$/.test(n)), []);
  assert.equal(m.cancel(), false);
});

test('ağdan indirme (yerel sunucu), sürüm yükseltme ve eski sürümün silinmesi', async (t) => {
  const env = setup(t);
  const v1 = fakePack('v1');
  const v2 = fakePack('v2');
  const served = { '/m1.tar.gz': v1, '/m2.tar.gz': v2 };
  const srv = http.createServer((req, res) => {
    const body = served[req.url];
    if (!body) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-length': body.length, 'content-type': 'application/gzip' });
    res.end(body);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => srv.close());
  const base = `http://127.0.0.1:${srv.address().port}`;

  const man1 = manifestFor(v1, 1);
  man1.assets[PLAT].url = `${base}/m1.tar.gz`;
  const m1 = mgr(env, man1, { fetch: globalThis.fetch });
  m1.install({ source: 'net' });
  assert.deepEqual(await end(m1), { ok: true });
  assert.equal(m1.status().installed.version, 1);
  // indirilen arşiv kurulumdan sonra silinir
  assert.deepEqual(fs.readdirSync(path.join(env.dir, 'downloads')), []);

  // Uygulama güncellendi: manifest 2. paketi gösteriyor
  const man2 = manifestFor(v2, 2);
  man2.assets[PLAT].url = `${base}/m2.tar.gz`;
  const m2 = mgr(env, man2, { fetch: globalThis.fetch });
  let st = m2.status();
  assert.equal(st.state, 'ready', 'minPack 1 karşılanıyor: paket kullanılabilir');
  assert.equal(st.updateAvailable, true, 'ama yeni paket önerilir');
  m2.install({ source: 'net' });
  assert.deepEqual(await end(m2), { ok: true });
  st = m2.status();
  assert.equal(st.state, 'ready');
  assert.equal(st.installed.version, 2);
  assert.equal(st.updateAvailable, false);
  assert.ok(!fs.existsSync(path.join(env.dir, '1')), 'eski sürüm silinmeli');
  assert.equal(fs.readFileSync(path.join(env.dir, '2', 'mode.txt'), 'utf8'), 'v2');
});

test('asgari paket sürümü: eski paket "güncelleme gerekli" olur, hesap için kullanılmaz', async (t) => {
  const env = setup(t);
  const buf = fakePack();
  const file = path.join(env.root, 'paket.tar.gz');
  fs.writeFileSync(file, buf);
  const m = mgr(env, manifestFor(buf));
  m.install({ source: 'file', file });
  await end(m);
  const later = mgr(env, { ...manifestFor(buf, 3), minPack: 3 });
  assert.equal(later.status().state, 'outdated');
  assert.equal(later.pythonPath(), null);
  assert.equal(await later.capabilities(), null);
});

test('kaldırma: paket ve indirmeler silinir', async (t) => {
  const env = setup(t);
  const buf = fakePack();
  const file = path.join(env.root, 'paket.tar.gz');
  fs.writeFileSync(file, buf);
  const m = mgr(env, manifestFor(buf));
  m.install({ source: 'file', file });
  await end(m);
  assert.equal(m.status().state, 'ready');
  assert.deepEqual(await m.uninstall(), { ok: true });
  assert.equal(m.status().state, 'none');
  assert.deepEqual(fs.readdirSync(env.dir), []);
});

test('hızlı kuantum kartı: paketle gelen ikili yoksa motor paketindeki xtb kullanılır', async (t) => {
  const env = setup(t);
  const WIN = process.platform === 'win32';
  const xtbRel = WIN ? 'Library/bin/xtb.exe' : 'bin/xtb';
  const shareRel = WIN ? 'Library/share/xtb/param_gfn2-xtb.txt' : 'share/xtb/param_gfn2-xtb.txt';
  const buf = fakePack('ok', { [xtbRel]: 'ikili', [shareRel]: 'parametre' });
  const file = path.join(env.root, 'paket.tar.gz');
  fs.writeFileSync(file, buf);
  const m = mgr(env, manifestFor(buf));
  const engines = require('../../electron/engines');
  const xtb = require('../../electron/xtb');
  engines.setManager(m);
  t.after(() => engines.setManager(null));
  assert.equal(xtb.fromPack(), null, 'paket kurulmadan yedek yol yok');
  m.install({ source: 'file', file });
  assert.deepEqual(await end(m), { ok: true });
  const r = xtb.fromPack();
  assert.equal(r.source, 'pack');
  assert.equal(r.bin, path.join(env.dir, '1', ...xtbRel.split('/')));
  assert.equal(r.share, path.join(env.dir, '1', ...path.dirname(shareRel).split('/')));
  // Etkin seçim: paketle gelen ikili varsa o, yoksa paket
  const app = { isPackaged: false };
  const pick = xtb.resolveXtb(app);
  assert.equal(pick.source, xtb.bundled(app) ? 'bundled' : 'pack');
  const childEnv = xtb.childEnv(app);
  assert.equal(childEnv.XTBPATH, pick.share);
  assert.equal(childEnv.PYTHONPATH, undefined);
});

test('uygulamayla gelen paket: ilk açılışta kendiliğinden kurulur, sonra atlanır', async (t) => {
  const env = setup(t);
  const buf = fakePack();
  const file = path.join(env.root, 'gelen.tar.gz');
  fs.writeFileSync(file, buf);
  const m = mgr(env, manifestFor(buf), { bundled: file });
  assert.equal(m.status().bundled, true);
  const r = m.autoInstall();
  assert.ok(r.started);
  assert.equal(m.status().job.auto, true);
  assert.deepEqual(await end(m), { ok: true });
  assert.equal(m.status().state, 'ready');
  assert.ok(fs.existsSync(file), 'uygulamayla gelen arşiv silinmemeli');
  assert.deepEqual(m.autoInstall(), { skipped: 'ready' });
  const mark = JSON.parse(fs.readFileSync(path.join(env.dir, '.otomatik-kurulum.json'), 'utf8'));
  assert.equal(mark.failures, 0);
});

test('tek platformda yenilenen paket: uygulama güncellenince gelen arşivden kurulur; hesap sürerken eskisi silinmez', async (t) => {
  const env = setup(t);
  const [v1, v2] = [fakePack('ok'), fakePack('ok', { 'mode.txt': 'ok', 'yeni.txt': 'r2' })];
  const [f1, f2] = [path.join(env.root, 'eski.tar.gz'), path.join(env.root, 'yeni.tar.gz')];
  fs.writeFileSync(f1, v1);
  fs.writeFileSync(f2, v2);
  const m1 = mgr(env, manifestFor(v1), { bundled: f1 });
  m1.autoInstall();
  assert.deepEqual(await end(m1), { ok: true });

  // Öbür platformun paketi yenilenince bu bilgisayarda bir şey değişmez
  const other = manifestFor(v1);
  other.assets.baska = { ...other.assets[PLAT], packVersion: 2 };
  assert.deepEqual(mgr(env, other, { bundled: f1 }).autoInstall(), { skipped: 'ready' });
  // Dosya değişti ama sürüm aynı: kurulu paket kalır
  assert.deepEqual(mgr(env, manifestFor(v2), { bundled: f2 }).autoInstall(), { skipped: 'ready' });

  // Bu platformun sürümü 2 (ortak sürüm 1): kendiliğinden kurulur, kurulana dek eskisi kullanılır
  const man = manifestFor(v2);
  man.assets[PLAT].packVersion = 2;
  let busy = true;
  const m2 = mgr(env, man, { bundled: f2, busy: () => busy });
  assert.equal(m2.status().updateAvailable, true);
  assert.equal(m2.status().packVersion, 2);
  assert.ok(m2.autoInstall().started);
  assert.equal(path.dirname(m2.pythonPath()).startsWith(path.join(env.dir, '1')), true);
  assert.deepEqual(await end(m2), { ok: true });
  assert.equal(m2.status().installed.version, 2);
  assert.equal(m2.status().updateAvailable, false);
  assert.ok(fs.existsSync(path.join(env.dir, '2', 'yeni.txt')));
  assert.ok(fs.existsSync(path.join(env.dir, '1', READY)), 'süren hesabın kullandığı paket yerinde kalmalı');

  // Sonraki açılış: hesap yok, eski paket kaldırılır
  busy = false;
  assert.deepEqual(m2.autoInstall(), { skipped: 'ready' });
  for (let i = 0; i < 100 && fs.existsSync(path.join(env.dir, '1')); i++) await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(fs.readdirSync(env.dir).filter((n) => /^\d+$/.test(n)), ['2']);
  // Eski uygulama sürümü (ortak sürüm 1) yeni paketi kullanabilir, yeniden kurmaz
  assert.deepEqual(mgr(env, manifestFor(v1), { bundled: f1 }).autoInstall(), { skipped: 'ready' });
});

test('uygulamayla gelen paket: iki başarısızlıktan sonra yeniden denenmez; boyutu tutmayan arşiv yok sayılır', async (t) => {
  const env = setup(t);
  const buf = fakePack('fail');
  const file = path.join(env.root, 'gelen.tar.gz');
  fs.writeFileSync(file, buf);
  const m = mgr(env, manifestFor(buf), { bundled: file });
  for (let i = 0; i < 2; i++) {
    assert.ok(m.autoInstall().started);
    assert.equal((await end(m)).code, 'E_SELFTEST');
  }
  assert.deepEqual(m.autoInstall(), { skipped: 'failed' });
  // elle kurulum yine de mümkün
  assert.ok(m.install({ source: 'file', file }).started);
  await end(m);

  const env2 = setup(t);
  const good = fakePack();
  const f2 = path.join(env2.root, 'kisa.tar.gz');
  fs.writeFileSync(f2, good.subarray(0, good.length - 10));
  const m2 = mgr(env2, manifestFor(good), { bundled: f2 });
  assert.equal(m2.status().bundled, false);
  assert.deepEqual(m2.autoInstall(), { skipped: 'nobundle' });
  assert.deepEqual(mgr(env2, manifestFor(good)).autoInstall(), { skipped: 'nobundle' });
});
