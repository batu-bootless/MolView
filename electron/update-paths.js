'use strict';
/*
 * Güncelleme dosyalarının yeri (Windows, kurulum sürümü).
 * electron-updater indirmeyi %LOCALAPPDATA% (C:) altına yapar; kurulum programı da paketi açmak için
 * %TEMP% (yine C:) kullanır. Uygulama başka bir sürücüye kuruluysa C: dolu olduğunda güncelleme
 * "yeterli alan yok" diye düşer. Bu yüzden kurulum başka sürücüdeyse indirme ve geçici açma oraya taşınır.
 */
const fs = require('node:fs');
const nodePath = require('node:path');

const UPDATE_DIR_NAME = 'MolView-guncelleme';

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
  return candidates.find((d) => writable(d)) || null;
}

const MODELS_DIR_NAME = 'MolView-modeller';

/** Klasörde tamamlanmış model dosyası (.gguf) var mı? */
function hasModels(dir) {
  try { return fs.readdirSync(dir).some((f) => /\.gguf$/i.test(f)); } catch { return false; }
}

/**
 * Yapay zekâ modellerinin klasörü. Varsayılan <userData>\models (C:). Uygulama başka bir sürücüye kuruluysa
 * modeller (GB'larca) o sürücüde, kurulum klasörünün yanındaki MolView-modeller klasöründe tutulur.
 * Önceden C:'ye inmiş tam bir model varsa yerinde kalır. Kurulum programındaki indirme betiği de bunu kullanır.
 */
function modelsDirFor({ platform = process.platform, execPath = process.execPath, userData, writable = writableDir, exists = hasModels, path = nodePath } = {}) {
  const legacy = path.join(userData, 'models');
  if (platform !== 'win32') return legacy;
  const drive = (p) => path.parse(path.resolve(p)).root;
  const installDir = path.dirname(execPath);
  if (drive(installDir).toLowerCase() === drive(userData).toLowerCase() || exists(legacy)) return legacy;
  const candidates = [path.join(path.dirname(installDir), MODELS_DIR_NAME), path.join(drive(installDir), MODELS_DIR_NAME)];
  return candidates.find((d) => writable(d)) || legacy;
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

module.exports = { UPDATE_DIR_NAME, MODELS_DIR_NAME, updateBaseDir, modelsDirFor, hasModels, writableDir, freeBytes, requiredBytes, isNoSpace };
