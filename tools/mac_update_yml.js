#!/usr/bin/env node
'use strict';
/*
 * Mac güncelleme listesi (latest-mac.yml).
 *
 * Kurulu Mac uygulaması kendini güncellerken bu dosyayı okur: yeni sürüm numarası, disk görüntüsünün
 * adı, boyu ve sha512 özeti. Paketleyici bu dosyayı yalnız kendi yayınlama akışında üretir; burada
 * derlenen .dmg dosyalarından doğrudan yazılır, böylece sürümle birlikte her zaman yayımlanır.
 *
 * Kullanım: node tools/mac_update_yml.js [--dist dist] [--version 0.58.0]
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

/** Dosyanın sha512 özeti (base64) ve boyu. */
function digestOf(file) {
  const hash = crypto.createHash('sha512');
  hash.update(fs.readFileSync(file));
  return { sha512: hash.digest('base64'), size: fs.statSync(file).size };
}

/** Sürümün .dmg dosyaları (arm64, x64 sırasıyla; olmayan atlanır). */
function dmgFiles({ dist, version, fsys = fs, pathMod = path }) {
  const out = [];
  for (const arch of ['arm64', 'x64']) {
    const name = `MolView-${version}-mac-${arch}.dmg`;
    if (fsys.existsSync(pathMod.join(dist, name))) out.push(name);
  }
  return out;
}

/** latest-mac.yml metni. */
function buildYml({ dist, version, date = new Date().toISOString(), digest = digestOf, pathMod = path }) {
  const names = dmgFiles({ dist, version, pathMod });
  if (!names.length) throw new Error(`${dist} içinde MolView-${version}-mac-*.dmg yok`);
  const files = names.map((name) => ({ name, ...digest(pathMod.join(dist, name)) }));
  const lines = [`version: ${version}`, 'files:'];
  for (const f of files) lines.push(`  - url: ${f.name}`, `    sha512: ${f.sha512}`, `    size: ${f.size}`);
  lines.push(`path: ${files[0].name}`, `sha512: ${files[0].sha512}`, `releaseDate: '${date}'`, '');
  return lines.join('\n');
}

function main(argv) {
  const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
  const dist = arg('--dist', 'dist');
  const version = arg('--version', require('../package.json').version);
  const text = buildYml({ dist, version });
  const out = path.join(dist, 'latest-mac.yml');
  fs.writeFileSync(out, text);
  process.stdout.write(`${out}\n${text}`);
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { digestOf, dmgFiles, buildYml };
