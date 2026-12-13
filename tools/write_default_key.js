'use strict';
/*
 * Derlemede (CI) hazır internetli kip anahtarını uygulamaya ekler: MOL_ONLINE_KEY gizli değişkeni
 * electron/ai/default-key.json dosyasına karıştırılmış olarak yazılır. Dosya depoya girmez (.gitignore);
 * anahtar hiçbir zaman ekrana ya da günlüğe yazılmaz. Değişken yoksa hiçbir şey yapılmaz.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const key = String(process.env.MOL_ONLINE_KEY || '').trim();
const out = path.join(__dirname, '..', 'electron', 'ai', 'default-key.json');
if (!key) {
  console.log('Hazır anahtar tanımlı değil (MOL_ONLINE_KEY): uygulama hazır anahtarsız derlenecek.');
  process.exit(0);
}
if (/\s/.test(key) || key.length > 400) {
  console.error('MOL_ONLINE_KEY biçimi geçersiz (boşluk içeriyor ya da çok uzun).');
  process.exit(1);
}
const mask = crypto.randomBytes(16);
const data = Buffer.from(key, 'utf8').map((b, i) => b ^ mask[i % mask.length]);
fs.writeFileSync(out, JSON.stringify({ m: mask.toString('base64'), d: Buffer.from(data).toString('base64') }));
console.log(`Hazır anahtar eklendi (${key.length} karakter).`);
// CI: yayın adımı yalnızca anahtar eklendiyse çalışır (anahtarsız sürüm yayınlanmaz)
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'ok=true\n');
