'use strict';
/*
 * Uygulamayla birlikte paketlenecek hesap motoru arşivini indirir (engines/manifest.json'daki adres) ve
 * sha256'sını doğrular: vendor/engine/<platform>/<dosya>.
 *   node tools/fetch_engine.js --platform win-x64|mac-arm64|mac-x64|linux-x64
 * Dosya zaten varsa ve doğruysa yeniden indirmez.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const root = path.join(__dirname, '..');
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const plat = arg('--platform');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'engines', 'manifest.json'), 'utf8'));
const a = manifest.assets[plat];
if (!a) { console.error(`Bilinmeyen platform: ${plat} (${Object.keys(manifest.assets).join(', ')})`); process.exit(2); }
const dir = path.join(root, 'vendor', 'engine', plat);
const dest = path.join(dir, a.file);

function sha(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
  });
}

(async () => {
  fs.mkdirSync(dir, { recursive: true });
  for (const n of fs.readdirSync(dir)) if (n !== a.file) fs.rmSync(path.join(dir, n), { recursive: true, force: true });
  if (fs.existsSync(dest) && fs.statSync(dest).size === a.size && (await sha(dest)) === a.sha256) {
    console.log(`hazır: ${dest}`);
    return;
  }
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(a.url, { redirect: 'follow' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(`${dest}.part`));
      const sum = await sha(`${dest}.part`);
      if (sum !== a.sha256) throw new Error(`sha256 uyuşmuyor (${sum})`);
      fs.renameSync(`${dest}.part`, dest);
      console.log(`indirildi: ${dest} (${(a.size / 1048576).toFixed(0)} MB)`);
      return;
    } catch (e) {
      console.warn(`deneme ${attempt}: ${e.message}`);
      fs.rmSync(`${dest}.part`, { force: true });
      if (attempt === 4) process.exit(1);
      await new Promise((r) => setTimeout(r, 5000 * attempt));
    }
  }
})();
