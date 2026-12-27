'use strict';
/*
 * Güncelleme dosyalarının yeri (Windows, kurulum sürümü).
 * electron-updater indirmeyi %LOCALAPPDATA% (C:) altına yapar; kurulum programı da paketi açmak için
 * %TEMP% (yine C:) kullanır. Uygulama başka bir sürücüye kuruluysa C: dolu olduğunda güncelleme
 * "yeterli alan yok" diye düşer. Bu yüzden kurulum başka sürücüdeyse indirme ve geçici açma oraya taşınır.
 */
const fs = require('node:fs');
const nodePath = require('node:path');

// Ad, kurulum klasörünün adıyla BAŞLAMAMALI: kurulum programı "çalışan uygulama" denetiminde yolu kurulum
// klasörüyle başlayan her işlemi kapatır (eski ad D:\MolView-guncelleme, D:\MolView kurulumunda kurulum
// programının kendisini de kapatıyordu).
const UPDATE_DIR_NAME = 'Guncelleme-MolView';
const OLD_UPDATE_DIR_NAMES = ['MolView-guncelleme'];

function writableDir(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const probe = nodePath.join(dir, `.yazma-denemesi-${process.pid}`);
    fs.writeFileSync(probe, '');
    fs.rmSync(probe, { force: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * Kurulum sürücüsü %LOCALAPPDATA% sürücüsünden farklıysa o sürücüdeki güncelleme klasörü, aksi hâlde null.
 * Kurulum klasörünün içi seçilmez: güncelleme eski sürümü kaldırırken o klasörü siler.
 */
function updateBaseDir({ platform = process.platform, execPath = process.execPath, localAppData, writable = writableDir, path = nodePath } = {}) {
  if (platform !== 'win32' || !localAppData) return null;
  const drive = (p) => path.parse(path.resolve(p)).root;
  const installDir = path.dirname(execPath);
  if (drive(installDir).toLowerCase() === drive(localAppData).toLowerCase()) return null;
  const candidates = [path.join(path.dirname(installDir), UPDATE_DIR_NAME), path.join(drive(installDir), UPDATE_DIR_NAME)];
  const inside = (d) => path.resolve(d).toLowerCase().startsWith(path.resolve(installDir).toLowerCase());
  return candidates.find((d) => !inside(d) && writable(d)) || null;
}

/** Önceki sürümlerin güncelleme klasörleri (yüzlerce MB yer tutar; açılışta silinir). */
function oldUpdateDirs({ platform = process.platform, execPath = process.execPath, path = nodePath } = {}) {
  if (platform !== 'win32') return [];
  const installDir = path.dirname(execPath);
  const root = path.parse(path.resolve(installDir)).root;
  const out = [];
  for (const n of OLD_UPDATE_DIR_NAMES) out.push(path.join(path.dirname(installDir), n), path.join(root, n));
  return [...new Set(out)];
}

const MODELS_DIR_NAME = 'MolView-modeller';

/** Klasörde tamamlanmış model dosyası (.gguf) var mı? */
function hasModels(dir) {
  try { return fs.readdirSync(dir).some((f) => /\.gguf$/i.test(f)); } catch { return false; }
}

/**
 * Yapay zekâ modellerinin klasörü (GB'larca yer kaplar):
 *  1) Kullanıcının seçtiği klasör (Mol ayarları → Model klasörü), yazılabiliyorsa.
 *  2) Uygulama başka bir sürücüye kuruluysa her zaman o sürücü: kurulum klasörünün yanındaki
 *     MolView-modeller (yazılamazsa sürücü kökündeki MolView-modeller). C:'de önceden inmiş model
 *     olsa bile yeni indirmeler C:'ye gitmez; eski dosyalar arka planda buraya taşınır.
 *  3) Aksi halde <userData>\models.
 */
function modelsDirFor({ platform = process.platform, execPath = process.execPath, userData, custom = '', writable = writableDir, path = nodePath } = {}) {
  if (custom && writable(custom)) return path.resolve(custom);
  const legacy = path.join(userData, 'models');
  if (platform !== 'win32') return legacy;
  const drive = (p) => path.parse(path.resolve(p)).root;
  const installDir = path.dirname(execPath);
  if (drive(installDir).toLowerCase() === drive(userData).toLowerCase()) return legacy;
  const candidates = [path.join(path.dirname(installDir), MODELS_DIR_NAME), path.join(drive(installDir), MODELS_DIR_NAME)];
  return candidates.find((d) => writable(d)) || legacy;
}

/**
 * Modelin bulunabileceği bütün varsayılan yerler (yazılabilir olsun olmasın): kurulum klasörünün
 * yanındaki ve sürücü kökündeki MolView-modeller, eski <userData>\models. Önceki sürümler ya da
 * yönetici yetkisiyle çalışan kurulum, modeli bunlardan birine indirmiş olabilir.
 */
function modelsDirCandidates({ platform = process.platform, execPath = process.execPath, userData, path = nodePath } = {}) {
  const list = [path.join(userData, 'models')];
  if (platform === 'win32') {
    const installDir = path.dirname(execPath);
    const root = path.parse(path.resolve(installDir)).root;
    list.push(path.join(path.dirname(installDir), MODELS_DIR_NAME), path.join(root, MODELS_DIR_NAME));
  }
  return list;
}

/** Sürücüdeki boş alan (bayt); okunamazsa null. */
function freeBytes(dir) {
  try {
    const s = fs.statfsSync(dir);
    return Number(s.bavail) * Number(s.bsize);
  } catch {
    return null;
  }
}

/** İndirilen kurulum dosyası + kurulumun içinden çıkardığı paket + açılmış uygulama için gereken yer. */
function requiredBytes(files) {
  const size = (files || []).reduce((s, f) => s + (Number(f && f.size) || 0), 0);
  return size ? Math.round(size * 3.5) : 0;
}

/** Hata iletisi disk dolu anlamına mı geliyor? */
const isNoSpace = (msg) => /ENOSPC|no space|not enough space|disk (is )?full/i.test(String(msg || ''));
// Yeni sürümün dosyaları sunucuya yüklenirken güncelleme bilgisi (latest.yml) henüz yoktur:
// electron-updater bunu 404 olarak bildirir. Kullanıcıya ham hata yerine "biraz sonra deneyin" denir.
const isMissingUpdate = (msg) => /HttpError:? 404|status(Code)?:? ?404|HTTP 404|\b404\b|Cannot find channel|latest\.yml|latest-mac\.yml/i.test(String(msg || ''));

module.exports = { UPDATE_DIR_NAME, MODELS_DIR_NAME, updateBaseDir, oldUpdateDirs, modelsDirFor, modelsDirCandidates, hasModels, writableDir, freeBytes, requiredBytes, isNoSpace, isMissingUpdate };
