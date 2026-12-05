#!/usr/bin/env node
/*
 * Agent motoru için ayrı Node.js çalışma ortamını indirir → vendor/node/<plat>/node(.exe).
 * Neden: Electron süreçleri (ana, yardımcı, ELECTRON_RUN_AS_NODE) bellek ayırıcısı gereği tek
 * seferde ~2 GB'tan büyük blok ayıramaz; llama.cpp ise 4B ve üstü modellerde ağırlıkları tek bir
 * büyük blokta yeniden düzenler (CPU_REPACK) → süreç çöker. Motor bu yüzden düz Node'da çalışır.
 * Lisans: MIT (Node.js). Kaynak: nodejs.org/dist. SHA-256 sabitlenmiştir.
 *
 * Kullanım:  node tools/fetch_node.js [--platform win|linux]
 * CI'da dist öncesi çalıştırılır. git'e girmez (.gitignore: vendor/node/).
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const VER = '24.22.3';
const BASE = `https://nodejs.org/dist/v${VER}`;
const MANIFEST = {
  win: { url: `${BASE}/win-x64/node.exe`, sha256: '86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6', bin: 'node.exe' },
  linux: { url: `${BASE}/node-v${VER}-linux-x64.tar.xz`, sha256: '4f2b175a6d53a5c617a80dba2676238a0688cef28c6da4eba35c7d844e66fcfb', bin: 'node', tar: `node-v${VER}-linux-x64/bin/node` },
};

const arg = process.argv.indexOf('--platform');
const plat = { win32: 'win', win: 'win', linux: 'linux' }[arg > 0 ? process.argv[arg + 1] : process.platform];
if (!MANIFEST[plat]) { console.error(`Desteklenmeyen platform: ${plat}`); process.exit(1); }
const m = MANIFEST[plat];
const outDir = path.join(ROOT, 'vendor', 'node', plat);
const out = path.join(outDir, m.bin);
const stamp = path.join(outDir, 'VERSION');

(async () => {
  if (fs.existsSync(out) && fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8').trim() === VER) {
    console.log(`Node ${VER} (${plat}) zaten var: ${out}`);
    return;
  }
  console.log(`İndiriliyor: ${m.url}`);
  const res = await fetch(m.url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  if (sha !== m.sha256) throw new Error(`SHA-256 uyuşmadı: ${sha}`);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  if (m.tar) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-node-'));
    const arc = path.join(tmp, 'node.tar.xz');
    fs.writeFileSync(arc, buf);
    execFileSync('tar', ['-xJf', arc, '-C', tmp, m.tar]);
    fs.copyFileSync(path.join(tmp, m.tar), out);
    fs.chmodSync(out, 0o755);
    fs.rmSync(tmp, { recursive: true, force: true });
  } else {
    fs.writeFileSync(out, buf);
  }
  fs.writeFileSync(stamp, `${VER}\n`);
  console.log(`Hazır: ${out} (${(fs.statSync(out).size / 1048576).toFixed(1)} MB)`);
})().catch((e) => { console.error(`Node indirilemedi: ${e.message}`); process.exit(1); });
