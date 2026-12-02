#!/usr/bin/env node
/*
 * Üçüncü taraf lisanslarını toplar → vendor/licenses.json ("Lisanslar ve kaynaklar" penceresi).
 *   - Uygulamaya giren paketler: 3Dmol.js, RDKit.js, OpenChemLib, yazı tipleri, Electron,
 *     electron-log/electron-updater (ve bağımlılıkları)
 *   - Çizim tahtası (editor/) üretim bağımlılık ağacının tamamı (Ketcher, Indigo, React, MUI…)
 * Paket klasöründe lisans dosyası yoksa bilinen lisans metni eklenir.
 *
 * Kullanım: node tools/build_licenses.js   (npm run build:editor sonunda kendiliğinden)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const LICENSE_FILES = /^(licen[cs]e|copying|notice)(\.(md|txt|markdown))?$/i;

const BSD3_RDKIT = `Copyright (c) 2006-2015, Rational Discovery LLC, Greg Landrum, and Julie Penzotti and others
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided
that the following conditions are met:
 * Redistributions of source code must retain the above copyright notice, this list of conditions and
   the following disclaimer.
 * Redistributions in binary form must reproduce the above copyright notice, this list of conditions and
   the following disclaimer in the documentation and/or other materials provided with the distribution.
 * Neither the name of Novartis Institutes for BioMedical Research Inc. nor the names of its contributors
   may be used to endorse or promote products derived from this software without specific prior written
   permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED
WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A
PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR ANY
DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.`;

function readPackage(dir) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    let text = '';
    for (const f of fs.readdirSync(dir)) {
      if (LICENSE_FILES.test(f)) {
        text = fs.readFileSync(path.join(dir, f), 'utf8').trim();
        break;
      }
    }
    const license = typeof pkg.license === 'string' ? pkg.license : pkg.license?.type || (Array.isArray(pkg.licenses) ? pkg.licenses.map((l) => l.type).join(' OR ') : '');
    const repo = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url || '';
    const url = (pkg.homepage || repo || '').replace(/^git\+/, '').replace(/\.git$/, '').replace(/^git:\/\//, 'https://').replace(/^github:/, 'https://github.com/');
    return { name: pkg.name, version: pkg.version, license: license || 'Belirtilmemiş', url, text };
  } catch {
    return null;
  }
}

// npm ls --omit=dev ile üretim ağacındaki paket klasörleri
function productionDirs(prefix) {
  try {
    const out = execFileSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], { cwd: prefix, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
    return out.split('\n').map((l) => l.trim()).filter((l) => l && l !== prefix && l.includes('node_modules'));
  } catch (e) {
    // npm ls eksik isteğe bağlı paketlerde hata kodu döndürür ama çıktı yine kullanılabilir
    const out = String(e.stdout || '');
    return out.split('\n').map((l) => l.trim()).filter((l) => l && l !== prefix && l.includes('node_modules'));
  }
}

function main() {
  const seen = new Map();
  const add = (p, group) => {
    if (!p || !p.name) return;
    const key = `${p.name}@${p.version}`;
    if (!seen.has(key)) seen.set(key, { ...p, group });
  };

  // Uygulamanın kendisi (vendor/ altına kopyalananlar ve ana süreç bağımlılıkları)
  const NM = path.join(ROOT, 'node_modules');
  for (const name of ['3dmol', '@rdkit/rdkit', 'openchemlib', 'electron', '@fontsource/ibm-plex-sans', '@fontsource/ibm-plex-mono', '@fontsource/sora']) {
    const p = readPackage(path.join(NM, name));
    if (p && name === '@rdkit/rdkit' && !p.text) {
      p.license = 'BSD-3-Clause';
      p.text = BSD3_RDKIT;
    }
    add(p, 'app');
  }
  for (const dir of productionDirs(ROOT)) add(readPackage(dir), 'app');

  // Elle paketlenen (node_modules dışı) bileşenler: AutoDock Vina WebAssembly derlemesi
  const vinaLic = path.join(ROOT, 'vendor', 'vina', 'LICENSE.md');
  if (fs.existsSync(vinaLic)) {
    add({
      name: 'AutoDock Vina (WebAssembly)',
      version: '1.2.3',
      license: 'Apache-2.0',
      url: 'https://github.com/durrantlab/webina',
      text: fs.readFileSync(vinaLic, 'utf8'),
    }, 'app');
  }

  // Çizim tahtası (derlenmişse)
  const editor = path.join(ROOT, 'editor');
  if (fs.existsSync(path.join(editor, 'node_modules'))) {
    for (const dir of productionDirs(editor)) add(readPackage(dir), 'editor');
  }

  const packages = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  for (const p of packages) {
    if (!p.text && /Apache-2\.0/.test(p.license)) {
      p.text = `${p.name} ${p.version}\n${/ketcher/.test(p.name) ? 'Copyright 2021 EPAM Systems\n' : ''}\nLicensed under the Apache License, Version 2.0 (the "License"); you may not use this file except in compliance with the License. You may obtain a copy of the License at\n\n    http://www.apache.org/licenses/LICENSE-2.0\n\nUnless required by applicable law or agreed to in writing, software distributed under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.`;
    }
  }
  const out = path.join(ROOT, 'vendor', 'licenses.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ built: new Date().toISOString().slice(0, 10), packages }));
  const withText = packages.filter((p) => p.text).length;
  console.log(`Lisanslar: ${packages.length} paket (${withText} lisans metniyle) → vendor/licenses.json`);
}

main();
