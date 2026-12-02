#!/usr/bin/env node
/*
 * xtb (yarı-ampirik kuantum kimya) ikilisini platforma göre indirir ve vendor/xtb/<plat>/
 * altına yalnızca çalışma için gerekli dosyaları (bin + gerek; share) açar.
 * Lisans: LGPL-3.0 (ayrı çalıştırılabilir ikili olarak çağrılır). Kaynak: grimme-lab/xtb sürümleri.
 *
 * Kullanım:  node tools/fetch_xtb.js            (bu makinenin platformu)
 *            node tools/fetch_xtb.js --platform win|linux
 * CI'da dist/test öncesi çalıştırılır. git'e girmez (.gitignore: vendor/xtb/).
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const VER = '6.7.1';
const BASE = `https://github.com/grimme-lab/xtb/releases/download/v${VER}`;

// Platforma göre: indirilecek varlık, SHA256, çalışma için tutulacak alt dizinler
const MANIFEST = {
  linux: {
    url: `${BASE}/xtb-${VER}-linux-x86_64.tar.xz`,
    sha256: '62a8d18778286e815292ee53d76ce447daf460a4dea3782c0f25cbac7019b5df',
    keep: ['bin', 'lib', 'share'], // linux ikilisi paylaşımlı kitaplıklara (lib) bağlı
  },
  win: {
    url: `${BASE}/xtb-${VER}pre-windows-x86_64.zip`,
    sha256: '043e578da4a7e114a4d584972959a875e3ffb9f2767a86723b95aa6719d28d9c',
    keep: ['bin', 'share'], // xtb.exe + libiomp5md.dll bin içinde; lib/.a yalnızca bağlama içindir
  },
};

function platKey(p) {
  if (p === 'win' || p === 'win32') return 'win';
  if (p === 'linux') return 'linux';
  if (p === 'mac' || p === 'darwin') return 'mac';
  return p;
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function main() {
  const argIdx = process.argv.indexOf('--platform');
  const plat = platKey(argIdx >= 0 ? process.argv[argIdx + 1] : process.platform);

  if (plat === 'mac' || !MANIFEST[plat]) {
    console.log(`xtb: ${plat} için paketlenmiş ikili yok; atlanıyor (özellik bu platformda kapalı).`);
    return;
  }
  const m = MANIFEST[plat];
  const destDir = path.join(ROOT, 'vendor', 'xtb', plat);
  const binName = plat === 'win' ? 'xtb.exe' : 'xtb';
  if (fs.existsSync(path.join(destDir, 'bin', binName))) {
    console.log(`xtb: ${plat} ikilisi zaten var (${destDir}); indirme atlanıyor.`);
    return;
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'xtb-dl-'));
  const archive = path.join(tmp, path.basename(m.url));
  try {
    console.log(`xtb: indiriliyor ${m.url}`);
    execFileSync('curl', ['-sSL', '--retry', '3', '--max-time', '300', '-o', archive, m.url], { stdio: 'inherit' });

    const got = sha256(archive);
    if (got !== m.sha256) throw new Error(`SHA256 uyuşmuyor:\n beklenen ${m.sha256}\n gelen    ${got}`);
    console.log('xtb: SHA256 doğrulandı.');

    const ex = path.join(tmp, 'ex');
    fs.mkdirSync(ex, { recursive: true });
    // tar (GNU: .tar.xz; Windows bsdtar: .zip) her iki biçimi de açar
    execFileSync('tar', ['-xf', archive, '-C', ex], { stdio: 'inherit' });

    // Tek üst dizini bul (xtb-dist/ ya da xtb-6.7.1/)
    const tops = fs.readdirSync(ex).filter((n) => fs.statSync(path.join(ex, n)).isDirectory());
    const top = tops.length === 1 ? path.join(ex, tops[0]) : ex;

    fs.rmSync(destDir, { recursive: true, force: true });
    fs.mkdirSync(destDir, { recursive: true });
    for (const sub of m.keep) {
      const src = path.join(top, sub);
      if (fs.existsSync(src)) fs.cpSync(src, path.join(destDir, sub), { recursive: true });
    }
    // Linux ikilisine çalıştırma izni
    if (plat === 'linux') {
      try {
        fs.chmodSync(path.join(destDir, 'bin', 'xtb'), 0o755);
      } catch {
        /* yoksay */
      }
    }
    console.log(`xtb: hazır → ${destDir}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main();
