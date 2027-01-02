'use strict';
/*
 * macOS: uygulamanın kendi kendini güncellemesi.
 *
 * Mac paketinde Apple geliştirici sertifikası yok (ad-hoc imza), bu yüzden işletim sisteminin
 * güncelleme düzeneğine dayanan hazır güncelleyici çalışmaz: çalışan uygulamanın imzasını
 * okuyamadığı için her denemede düşer. Güncelleme burada elle yapılır:
 *   1) sürümdeki latest-mac.yml okunur (sürüm, dosya adı, boy, sha512),
 *   2) bu işlemciye uygun .dmg indirilir ve özeti yayımlanan sha512 ile karşılaştırılır,
 *   3) disk görüntüsü bağlanır, içindeki uygulama kurulu uygulamanın yanına kopyalanır,
 *   4) eski uygulama bir yana alınıp yenisi yerine taşınır; bir aksilikte eskisi geri konur.
 * İndirilen dosyanın bütünlüğü yayımlanan özetle denetlendiğinden imza olmadan da güvenle değişir.
 *
 * Kullanıcı verisi (projeler, ayarlar, kütüphane) uygulama paketinin dışında, ev klasöründeki
 * Application Support altındadır; paket değiştirilirken ona dokunulmaz.
 */
const nodeFs = require('node:fs');
const nodePath = require('node:path');
const nodeCrypto = require('node:crypto');

const YML_NAME = 'latest-mac.yml';
const STAGE_PREFIX = '.MolView-yeni-';
const OLD_PREFIX = '.MolView-eski-';

const ymlUrl = (repo, tag) => `https://github.com/${repo.owner}/${repo.repo}/releases/download/${tag}/${YML_NAME}`;
const assetUrl = (repo, tag, name) => `https://github.com/${repo.owner}/${repo.repo}/releases/download/${tag}/${encodeURIComponent(name)}`;

/**
 * latest-mac.yml → { version, files: [{ url, sha512, size }] }.
 * Dosya elle yazılmış gibi okunur (tam YAML değil): üst düzey "version", "files" listesi ve
 * listesi olmayan eski biçimde üst düzey "path"/"sha512"/"size".
 */
function parseYml(text) {
  const out = { version: '', files: [] };
  const top = {};
  let cur = null;
  let inFiles = false;
  for (const raw of String(text || '').split(/\r?\n/)) {
    if (!raw.trim() || /^\s*#/.test(raw)) continue;
    const m = /^(\s*)(- +)?([A-Za-z]\w*):[ \t]*(.*)$/.exec(raw);
    if (!m) continue;
    const [, indent, dash, key, rest] = m;
    const val = rest.trim().replace(/^['"]|['"]$/g, '');
    if (!indent && !dash) {
      inFiles = key === 'files';
      cur = null;
      if (key === 'version') out.version = val;
      else if (!inFiles) top[key] = val;
      continue;
    }
    if (dash) { cur = {}; if (inFiles) out.files.push(cur); }
    if (!cur) continue;
    if (key === 'url') cur.url = val;
    else if (key === 'sha512') cur.sha512 = val;
    else if (key === 'size') cur.size = Number(val) || 0;
  }
  out.files = out.files.filter((f) => f.url);
  if (!out.files.length && top.path) out.files.push({ url: top.path, sha512: top.sha512 || '', size: Number(top.size) || 0 });
  return out;
}

/** Bu işlemcinin disk görüntüsü (arm64 ya da x64); yoksa null. Başka işlemcininki seçilmez. */
function pickFile(info, arch = process.arch) {
  const files = (info && info.files) || [];
  return files.find((f) => /\.dmg$/i.test(f.url) && f.url.includes(`-mac-${arch}.`)) || null;
}

/**
 * Çalışan dosyadan uygulama paketinin yolu: …/MolView.app/Contents/MacOS/MolView → …/MolView.app
 * Ayraç olarak ikisi de kabul edilir: testler Windows'ta da çalışıyor.
 */
function appPathOf(execPath) {
  const m = /^(.*\.app)[/\\]Contents[/\\]MacOS[/\\][^/\\]+$/.exec(String(execPath || ''));
  return m ? m[1] : '';
}

/**
 * Uygulama kendini değiştirebilir mi? Değiştiremiyorsa nedeni ('translocated', 'unknown', 'readonly').
 * Gatekeeper, indirilen uygulamayı salt okunur geçici bir yerden çalıştırabilir (translocation);
 * orada paket değiştirilemez, kullanıcının onu Uygulamalar klasörüne taşıması gerekir.
 */
function blockReason({ execPath = process.execPath, appPath = appPathOf(execPath), fs = nodeFs, path = nodePath } = {}) {
  if (/\/AppTranslocation\//.test(String(execPath))) return 'translocated';
  if (!appPath) return 'unknown';
  try {
    fs.accessSync(appPath, fs.constants.W_OK);
    fs.accessSync(path.dirname(appPath), fs.constants.W_OK);
  } catch {
    return 'readonly';
  }
  return '';
}

/** İndirme + açılmış kopya + eski paket için gereken yer (bayt). */
const requiredBytes = (size) => (Number(size) > 0 ? Math.round(Number(size) * 2.6) : 0);

/**
 * Yer yetiyor mu? İndirilen disk görüntüsü ile açılan paket ayrı disklerde olabilir; ikisi de
 * denetlenir, aynı diskteyseler toplamı aranır. Yetiyorsa null, yetmiyorsa { dir, need, free }.
 */
function spaceCheck({ size, dlDir, appDir, free, fs = nodeFs }) {
  const bytes = Number(size) || 0;
  if (!bytes || typeof free !== 'function') return null;
  const dev = (d) => { try { return String(fs.statSync(d).dev); } catch { return d; } };
  const same = dlDir && appDir && dev(dlDir) === dev(appDir);
  const want = same
    ? [[dlDir, requiredBytes(bytes)]]
    : [[dlDir, Math.round(bytes * 1.1)], [appDir, Math.round(bytes * 2.2)]];
  for (const [dir, need] of want) {
    if (!dir) continue;
    const have = free(dir);
    if (have != null && have < need) return { dir, need, free: have };
  }
  return null;
}

/** Yanıt gövdesi: hem akış (getReader) hem async yinelenebilir biçim okunur. */
async function* chunks(body) {
  if (!body) return;
  if (typeof body[Symbol.asyncIterator] === 'function') { yield* body; return; }
  if (typeof body.getReader === 'function') {
    const reader = body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      if (value) yield value;
    }
  }
}

/**
 * Disk görüntüsünü indirir ve sha512 özetini doğrular; doğrulanmazsa dosya silinir ve hata atılır.
 * onProgress yüzdeyi (0–100) bildirir. İptal için signal verilebilir.
 */
async function downloadDmg({ fetch, url, dest, sha512 = '', size = 0, onProgress, signal, fs = nodeFs, crypto = nodeCrypto, path = nodePath }) {
  await fs.promises.mkdir(path.dirname(dest), { recursive: true });
  await fs.promises.rm(dest, { force: true });
  const res = await fetch(url, { signal, headers: { 'User-Agent': 'MolView' } });
  if (!res || !res.ok) throw new Error(`HTTP ${(res && res.status) || '?'} (${url.split('/')[2]})`);
  const len = Number((res.headers && res.headers.get && res.headers.get('content-length')) || 0);
  const total = len || Number(size) || 0;
  const hash = crypto.createHash('sha512');
  const out = fs.createWriteStream(dest);
  const done = new Promise((ok, no) => { out.on('error', no); out.on('close', ok); });
  let got = 0;
  let last = -1;
  try {
    for await (const chunk of chunks(res.body)) {
      const buf = Buffer.from(chunk);
      hash.update(buf);
      got += buf.length;
      if (out.write(buf) === false) await new Promise((r) => out.once('drain', r));
      if (total && onProgress) {
        const pct = Math.min(99, Math.floor((got * 100) / total));
        if (pct !== last) { last = pct; onProgress(pct); }
      }
    }
    out.end();
    await done;
  } catch (e) {
    out.destroy();
    await fs.promises.rm(dest, { force: true }).catch(() => {});
    throw e;
  }
  const digest = hash.digest('base64');
  const bad = (sha512 && digest !== sha512) || (size && got !== Number(size));
  if (bad) {
    await fs.promises.rm(dest, { force: true }).catch(() => {});
    throw new Error('İndirilen güncelleme dosyası doğrulanamadı; yeniden deneyin.');
  }
  if (onProgress) onProgress(100);
  return { path: dest, bytes: got, sha512: digest };
}

/**
 * Disk görüntüsündeki uygulamayı kurulu uygulamanın yerine koyar.
 * run(komut, argümanlar) bir söz döndürmeli. Yeni paket önce kurulu paketin yanına açılır
 * (aynı diskte, taşıma tek adımda olsun diye), sonra eski paketle yer değiştirir.
 */
async function installApp({ dmg, appPath, run, fs = nodeFs, path = nodePath, stamp = Date.now() }) {
  if (!dmg || !appPath) throw new Error('Güncelleme dosyası ya da uygulama yolu yok.');
  const quiet = (p) => p.catch(() => {});
  const parent = path.dirname(appPath);
  const name = path.basename(appPath);
  const mnt = path.join(path.dirname(dmg), `baglama-${stamp}`);
  const staged = path.join(parent, `${STAGE_PREFIX}${stamp}`);
  const old = path.join(parent, `${OLD_PREFIX}${stamp}`);
  const newApp = path.join(staged, name);
  await fs.promises.mkdir(mnt, { recursive: true });
  await fs.promises.mkdir(staged, { recursive: true });
  try {
    try {
      await run('hdiutil', ['attach', dmg, '-nobrowse', '-readonly', '-noverify', '-mountpoint', mnt]);
      let src = path.join(mnt, name);
      if (!fs.existsSync(src)) {
        const found = (await fs.promises.readdir(mnt)).find((n) => n.endsWith('.app'));
        if (!found) throw new Error('Disk görüntüsünde uygulama bulunamadı.');
        src = path.join(mnt, found);
      }
      await run('ditto', [src, newApp]);
    } finally {
      await quiet(run('hdiutil', ['detach', mnt, '-force']));
      await quiet(fs.promises.rm(mnt, { recursive: true, force: true }));
    }
    // İnternetten inen dosyalara işletim sisteminin koyduğu karantina imi: yeni paketten kaldırılır,
    // yoksa uygulama açılışta engellenir.
    await quiet(run('xattr', ['-dr', 'com.apple.quarantine', newApp]));
    await fs.promises.rename(appPath, old);
    try {
      await fs.promises.rename(newApp, appPath);
    } catch (e) {
      await quiet(fs.promises.rename(old, appPath)); // eski sürüm geri konur
      throw e;
    }
    await quiet(fs.promises.rm(old, { recursive: true, force: true }));
    return appPath;
  } finally {
    await quiet(fs.promises.rm(staged, { recursive: true, force: true }));
  }
}

/** Yarıda kalmış güncellemelerden artan klasörler (GB'larca yer tutabilir). */
async function cleanupLeftovers({ appPath, downloadDir = '', fs = nodeFs, path = nodePath } = {}) {
  const out = [];
  if (appPath) {
    const parent = path.dirname(appPath);
    let names = [];
    try { names = await fs.promises.readdir(parent); } catch { names = []; }
    for (const n of names) if (n.startsWith(STAGE_PREFIX) || n.startsWith(OLD_PREFIX)) out.push(path.join(parent, n));
  }
  if (downloadDir) out.push(downloadDir);
  for (const d of out) await fs.promises.rm(d, { recursive: true, force: true }).catch(() => {});
  return out;
}

module.exports = { YML_NAME, STAGE_PREFIX, OLD_PREFIX, ymlUrl, assetUrl, parseYml, pickFile, appPathOf, blockReason, requiredBytes, spaceCheck, downloadDmg, installApp, cleanupLeftovers };
