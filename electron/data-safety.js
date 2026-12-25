'use strict';
/*
 * Kullanıcı verisinin sürüm güncellemesinde kaybolmaması için yardımcılar (Electron'a bağımlı değil; birim testli).
 *
 * 1) Kurulum klasörü (Windows): güncelleme eski sürümü kaldırırken kurulum klasörünü bütünüyle siler. Çalışma
 *    alanı, model ya da hesap geçici klasörü bu yüzden oraya seçilemez; önceden seçilmişse açılışta kurulum
 *    klasörünün yanındaki bir klasöre taşınır (aynı sürücüde: anında).
 * 2) settings.json yarım yazılırsa (ör. güncelleme sırasında kapanma) ayarlar ve çalışma alanı yolu sıfırlanmasın:
 *    dosya önce geçici adla yazılıp yerine konur ve aynı içerik .yedek olarak da saklanır; asıl dosya okunamazsa
 *    yedek kullanılır.
 * 3) Arayüzün tarayıcı deposu (localStorage: son açılanlar, rapor şablonları, kullanıcı parçaları, yerleşim…)
 *    userData'daki bir dosyaya da yedeklenir; depo silinir ya da bozulursa eksik kayıtlar yedekten geri gelir.
 * 4) Çalışma alanı boş açılırsa (ör. ayarlar sıfırlandıysa) bilinen yerlerde önceki çalışma alanları aranır.
 */
const fs = require('node:fs');
const nodePath = require('node:path');

const STORE_PREFIX = 'molview.';
const STORE_MAX_BYTES = 32 * 1024 * 1024;
const WORKSPACE_DIR_NAME = 'MolView Çalışma Alanı';
const KEEP_DIR_NAME = 'MolView-kullanici-verileri'; // kaldırmada kurulum klasöründen kurtarılan kullanıcı dosyaları
const UPDATE_KEEP_DIR_NAME = 'Korunan-MolView-verileri'; // güncelleme sırasında geçici olarak taşınanlar

const winLike = (p) => p === nodePath.win32 || p.sep === '\\';

/** Kurulum klasörü (yalnızca Windows'ta paketlenmiş uygulama; aksi hâlde null). */
function installDirOf({ platform = process.platform, execPath = process.execPath, packaged = true, path = nodePath } = {}) {
  if (platform !== 'win32' || !packaged || !execPath) return null;
  return path.dirname(execPath);
}

/** Çalışan uygulamanın kurulum klasörü (testte MOLVIEW_INSTALL_DIR ile verilebilir). */
function currentInstallDir(app) {
  if (process.env.MOLVIEW_TEST && process.env.MOLVIEW_INSTALL_DIR) return process.env.MOLVIEW_INSTALL_DIR;
  return installDirOf({ packaged: !!(app && app.isPackaged) });
}

/** child, parent'ın kendisi ya da içinde mi? (Windows'ta büyük/küçük harf duyarsız) */
function isInside(child, parent, { path = nodePath } = {}) {
  if (!child || !parent) return false;
  const norm = (p) => {
    let s = path.resolve(String(p));
    if (winLike(path)) s = s.toLowerCase();
    return s.length > path.parse(s).root.length ? s.replace(/[\\/]+$/, '') : s;
  };
  const c = norm(child);
  const p = norm(parent);
  if (c === p) return true;
  return c.startsWith(p.endsWith(path.sep) ? p : p + path.sep);
}

function writableDir(dir, f = fs) {
  try {
    f.mkdirSync(dir, { recursive: true });
    const probe = nodePath.join(dir, `.yazma-denemesi-${process.pid}`);
    f.writeFileSync(probe, '');
    f.rmSync(probe, { force: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * Kurulum klasörünün DIŞINDA, aynı sürücüde bir klasör yolu: önce kurulum klasörünün yanı, olmazsa sürücü kökü.
 * Var olan bir klasörün üzerine gelmemesi için gerekirse ad sonuna " (2)", " (3)"… eklenir. Uygun yer yoksa null.
 */
function siblingDir(installDir, name, { path = nodePath, exists = (p) => fs.existsSync(p), writable = (d) => writableDir(d) } = {}) {
  if (!installDir) return null;
  const root = path.parse(path.resolve(installDir)).root;
  const bases = [...new Set([path.dirname(path.resolve(installDir)), root])];
  for (const base of bases) {
    if (isInside(base, installDir, { path })) continue;
    for (let i = 1; i < 50; i++) {
      const cand = path.join(base, i === 1 ? name : `${name} (${i})`);
      if (isInside(cand, installDir, { path })) break;
      if (exists(cand)) continue;
      if (writable(base)) return cand;
      break;
    }
  }
  return null;
}

/**
 * Ayarlardaki klasörler kurulum klasörünün içindeyse dışarı taşır (güncellemede silinmesinler).
 * Dönüş: settings'e uygulanacak değişiklikler ve kullanıcıya gösterilecek taşımalar.
 * fsx: { exists(p), rename(a, b), writable(d) } (testte sahte).
 */
function rescueFromInstallDir(settings, installDir, { path = nodePath, fsx = null } = {}) {
  const io = fsx || {
    exists: (p) => fs.existsSync(p),
    rename: (a, b) => fs.renameSync(a, b),
    writable: (d) => writableDir(d),
  };
  const patch = {};
  const moved = [];
  const failed = [];
  if (!installDir) return { patch, moved, failed };
  const items = [
    { key: 'workspaceDir', name: WORKSPACE_DIR_NAME, move: true },
    { key: 'aiModelsDir', name: 'MolView-modeller', move: true },
    { key: 'qmTempDir', name: null, move: false }, // geçici dosyalar: yalnızca varsayılana dönülür
  ];
  for (const it of items) {
    const dir = settings && settings[it.key];
    if (!dir || !isInside(dir, installDir, { path })) continue;
    if (!it.move || !io.exists(dir)) { patch[it.key] = ''; continue; }
    const target = siblingDir(installDir, it.name, { path, exists: io.exists, writable: io.writable });
    if (!target) { failed.push({ key: it.key, from: dir }); continue; }
    try {
      io.rename(dir, target);
      patch[it.key] = target;
      moved.push({ key: it.key, from: dir, to: target });
    } catch (e) {
      failed.push({ key: it.key, from: dir, error: e && e.message });
    }
  }
  return { patch, moved, failed };
}

/* ---------- Yedekli JSON dosyası ---------- */

function writeAtomicSync(file, text, f = fs) {
  f.mkdirSync(nodePath.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  f.writeFileSync(tmp, text, 'utf8');
  try {
    f.renameSync(tmp, file);
  } catch {
    // Windows'ta dosya kilitliyse (virüs tarayıcı) yerine koyma başarısız olabilir: doğrudan yazılır
    f.writeFileSync(file, text, 'utf8');
    try { f.rmSync(tmp, { force: true }); } catch { /* yoksay */ }
  }
}

/** JSON'u önce asıl dosyaya, sonra .yedek'e yazar (ikisi de geçici dosya + yerine koyma). */
function writeJsonSafeSync(file, value, f = fs) {
  const text = JSON.stringify(value, null, 2);
  writeAtomicSync(file, text, f);
  try { writeAtomicSync(`${file}.yedek`, text, f); } catch { /* yedek yazılamazsa asıl dosya yeter */ }
}

/** Asıl dosya okunamaz ya da bozuksa .yedek denenir. Dönüş: { data, from: 'main'|'backup'|null } */
function readJsonSafeSync(file, f = fs) {
  for (const [p, from] of [[file, 'main'], [`${file}.yedek`, 'backup']]) {
    try {
      const raw = f.readFileSync(p, 'utf8').replace(/^﻿/, '');
      const data = JSON.parse(raw);
      if (data && typeof data === 'object' && !Array.isArray(data)) return { data, from };
    } catch { /* sonraki */ }
  }
  return { data: null, from: null };
}

/* ---------- Arayüz deposu (localStorage) yedeği ---------- */

/** Yalnızca uygulamanın kendi anahtarları (molview.*), metin değerler, toplam boyut sınırlı. */
function cleanStore(obj) {
  const out = {};
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  let size = 0;
  for (const [k, v] of Object.entries(obj)) {
    if (typeof k !== 'string' || !k.startsWith(STORE_PREFIX) || k.length > 200 || typeof v !== 'string') continue;
    size += k.length + v.length;
    if (size > STORE_MAX_BYTES) break;
    out[k] = v;
  }
  return out;
}

/** Depoda olmayan anahtarları yedekten geri yazar (var olanlara dokunmaz). Dönüş: geri yazılan anahtarlar. */
function restoreMissing(storage, backup) {
  const done = [];
  const b = cleanStore(backup);
  for (const [k, v] of Object.entries(b)) {
    try {
      if (storage.getItem(k) == null) { storage.setItem(k, v); done.push(k); }
    } catch { /* depo dolu */ }
  }
  return done;
}

/* ---------- Önceki çalışma alanlarını bulma ---------- */

/** Klasörde (en çok depth düzey aşağıda) kaç .molview proje dosyası var? (en çok limit'e kadar sayar) */
function countProjects(dir, { depth = 4, limit = 500, f = fs } = {}) {
  let n = 0;
  let seen = 0;
  const walk = (d, lvl) => {
    if (n >= limit || seen > 5000) return;
    let ents = [];
    try { ents = f.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      seen++;
      if (n >= limit) return;
      if (e.isFile() && /\.molview$/i.test(e.name)) n++;
      else if (e.isDirectory() && lvl < depth && !e.name.startsWith('.') && !/^(\$recycle\.bin|system volume information|node_modules)$/i.test(e.name)) walk(nodePath.join(d, e.name), lvl + 1);
    }
  };
  walk(dir, 0);
  return n;
}

/**
 * Aday klasörlerde ve bir alt düzeylerinde .molview-data bulunan (yani çalışma alanı olan) ve proje içeren
 * klasörler; şu anki çalışma alanı hariç, proje sayısına göre çoktan aza.
 */
function findWorkspaces(candidates, { current = '', dataDir = '.molview-data', f = fs, path = nodePath } = {}) {
  const found = new Map();
  const consider = (d) => {
    const key = winLike(path) ? path.resolve(d).toLowerCase() : path.resolve(d);
    const same = current && (winLike(path) ? path.resolve(current).toLowerCase() : path.resolve(current)) === key;
    if (found.has(key) || same) return;
    try { if (!f.statSync(path.join(d, dataDir)).isDirectory()) return; } catch { return; }
    const projects = countProjects(d, { f });
    if (projects > 0) found.set(key, { dir: path.resolve(d), projects });
  };
  for (const c of candidates || []) {
    if (!c) continue;
    consider(c);
    let ents = [];
    try { ents = f.readdirSync(c, { withFileTypes: true }); } catch { continue; }
    for (const e of ents.slice(0, 400)) {
      if (!e.isDirectory() || e.name.startsWith('.') || /^(\$recycle\.bin|system volume information|windows|program files.*|programdata)$/i.test(e.name)) continue;
      const d = path.join(c, e.name);
      consider(d);
      // güncelleme/kaldırma sırasında kurtarılan kullanıcı dosyaları bir düzey daha içeride olabilir
      if (/^(MolView-kullanici-verileri|Korunan-MolView-verileri)/i.test(e.name)) {
        let sub = [];
        try { sub = f.readdirSync(d, { withFileTypes: true }); } catch { /* yok */ }
        for (const s of sub.slice(0, 200)) if (s.isDirectory()) consider(path.join(d, s.name));
      }
    }
  }
  return [...found.values()].sort((a, b) => b.projects - a.projects);
}

/**
 * Önceki çalışma alanı aranacak yerler. Güncellemede eski kaldırıcı kurulum klasörünü önce geçici klasördeki
 * ns*.tmp\old-install'a taşıyıp sonra siler; silme yarım kaldıysa veriler orada durabilir, onlar da aranır.
 */
function workspaceCandidates({ userData, installDir = null, documents = '', desktop = '', tempDir = '', platform = process.platform, path = nodePath, f = fs } = {}) {
  const list = [];
  if (userData) list.push(path.join(userData, 'workspace'));
  if (documents) list.push(documents);
  if (desktop) list.push(desktop);
  const temps = [];
  if (tempDir) temps.push(tempDir);
  if (installDir) {
    const parent = path.dirname(path.resolve(installDir));
    const root = path.parse(path.resolve(installDir)).root;
    list.push(parent, root);
    for (const b of [...new Set([parent, root])]) temps.push(path.join(b, 'Guncelleme-MolView', 'gecici'), path.join(b, 'Gecici-MolView-kurulum'));
  }
  if (platform === 'win32' && userData) list.push(path.parse(path.resolve(userData)).root);
  for (const t of temps) {
    let ents = [];
    try { ents = f.readdirSync(t, { withFileTypes: true }); } catch { continue; }
    for (const e of ents.slice(0, 200)) if (e.isDirectory() && /^ns.*\.tmp$/i.test(e.name)) list.push(path.join(t, e.name, 'old-install'));
  }
  return [...new Set(list)];
}

/** Kurulum/güncelleme sırasında kullanılan geçici bir yerde mi (oradan açılmadan önce güvenli yere taşınmalı)? */
function isTransientLocation(dir) {
  return /[\\/]old-install([\\/]|$)|[\\/]Korunan-MolView-verileri[^\\/]*([\\/]|$)/i.test(String(dir || ''));
}

module.exports = {
  STORE_PREFIX,
  WORKSPACE_DIR_NAME,
  KEEP_DIR_NAME,
  UPDATE_KEEP_DIR_NAME,
  installDirOf,
  currentInstallDir,
  isInside,
  siblingDir,
  rescueFromInstallDir,
  writeAtomicSync,
  writeJsonSafeSync,
  readJsonSafeSync,
  cleanStore,
  restoreMissing,
  countProjects,
  findWorkspaces,
  workspaceCandidates,
  isTransientLocation,
};
