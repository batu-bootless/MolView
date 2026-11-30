#!/usr/bin/env node
/*
 * Uygulamanın internetsiz açılabilmesi için dış varlıkları projeye kopyalar:
 *   - 3Dmol.js            → vendor/3Dmol-min.js
 *   - Yazı tipleri (woff2) → assets/fonts/ + css/fonts.css
 * Yalnızca latin ve latin-ext alt kümeleri alınır (Türkçe karakterler latin-ext'tedir).
 *
 * Kullanım: npm run vendor   (npm install sonrası, sürüm yükseltince)
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const NM = path.join(ROOT, 'node_modules');

const FONTS = [
  { pkg: '@fontsource/ibm-plex-sans', weights: [400, 500, 600] },
  { pkg: '@fontsource/ibm-plex-mono', weights: [400, 500] },
  { pkg: '@fontsource/sora', weights: [500, 600, 700] },
];
const SUBSETS = ['latin', 'latin-ext'];

function main() {
  fs.mkdirSync(path.join(ROOT, 'vendor'), { recursive: true });
  fs.copyFileSync(path.join(NM, '3dmol/build/3Dmol-min.js'), path.join(ROOT, 'vendor/3Dmol-min.js'));
  const lic = path.join(NM, '3dmol/LICENSE');
  if (fs.existsSync(lic)) fs.copyFileSync(lic, path.join(ROOT, 'vendor/3Dmol-LICENSE.txt'));

  const fontDir = path.join(ROOT, 'assets/fonts');
  fs.rmSync(fontDir, { recursive: true, force: true });
  fs.mkdirSync(fontDir, { recursive: true });

  let css = '/* tools/vendor.js tarafından üretildi — elle düzenlemeyin. */\n';
  for (const { pkg, weights } of FONTS) {
    for (const w of weights) {
      const src = fs.readFileSync(path.join(NM, pkg, `${w}.css`), 'utf8');
      for (const block of src.split(/(?=\/\* )/)) {
        const m = block.match(/\/\* (.+?)-(\d+)-normal \*\//);
        if (!m) continue;
        const subset = SUBSETS.find((s) => m[1].endsWith(`-${s}`) && !m[1].endsWith(`-${s === 'latin' ? 'latin-ext' : 'x'}`));
        if (!subset) continue;
        const file = block.match(/url\(\.\/files\/([^)]+\.woff2)\)/)[1];
        fs.copyFileSync(path.join(NM, pkg, 'files', file), path.join(fontDir, file));
        css += block
          .replace(/src: [^;]+;/, `src: url(../assets/fonts/${file}) format('woff2');`)
          .trim() + '\n';
      }
    }
  }
  fs.writeFileSync(path.join(ROOT, 'css/fonts.css'), css);
  const n = fs.readdirSync(fontDir).length;
  console.log(`3Dmol.js ve ${n} yazı tipi dosyası kopyalandı.`);
}

main();
