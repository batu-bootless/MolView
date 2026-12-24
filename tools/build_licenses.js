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

const XTB_LGPL_NOTICE = `xtb — Semiempirical Extended Tight-Binding Program Package
Copyright (C) Stefan Grimme, Sebastian Ehlert, Sebastian Spicher and contributors,
Mulliken Center for Theoretical Chemistry, University of Bonn.

This program is free software: you can redistribute it and/or modify it under the
terms of the GNU Lesser General Public License as published by the Free Software
Foundation, either version 3 of the License, or (at your option) any later version.

This program is distributed in the hope that it will be useful, but WITHOUT ANY
WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A
PARTICULAR PURPOSE. See the GNU Lesser General Public License for more details.

You should have received a copy of the GNU Lesser General Public License along with
this program. If not, see <https://www.gnu.org/licenses/>.

NOTE (LGPL compliance): This application bundles an UNMODIFIED, separately-invoked
xtb executable (version 6.7.1) and calls it as an external process. The complete
corresponding source code of xtb and the full text of the GNU LGPL v3 are available
at https://github.com/grimme-lab/xtb (releases and LICENSE / COPYING.LESSER).
The bundled binary may be replaced by a compatible build obtained from that source.

When using xtb results, please cite:
C. Bannwarth, E. Caldeweyher, S. Ehlert, A. Hansen, P. Pracht, J. Seibert,
S. Spicher, S. Grimme, WIREs Comput. Mol. Sci., 2021, 11, e01493.`;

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

const PACK_NOTE = 'Hesap motorları paketinin parçasıdır: uygulamayla gelmez, Ayarlar › Hesap motorları bölümünden isteğe bağlı indirilir ve ayrı bir süreçte çalışır. Paket, her bileşenin özgün lisans dosyasını kendi LICENSES/ klasöründe taşır.';
const LGPL3_NOTICE = (what) => `${what}

This library is free software: you can redistribute it and/or modify it under the terms of the GNU Lesser General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version.

This library is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU Lesser General Public License for more details. The full text of the GNU LGPL v3 and GNU GPL v3 is available at https://www.gnu.org/licenses/.

NOTE (LGPL compliance): MolView distributes this component UNMODIFIED, as part of a separately downloaded engine package (built from conda-forge), and uses it only from a separate process. The complete corresponding source code is available from the project page above and from the conda-forge feedstock. The component may be replaced by any compatible build.

${PACK_NOTE}`;
const BSD3 = (holder) => `Copyright (c) ${holder}
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:
 1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
 2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
 3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

${PACK_NOTE}`;
const MIT = (holder) => `MIT License

Copyright (c) ${holder}

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

${PACK_NOTE}`;
const APACHE2 = (holder) => `Copyright ${holder}

Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file except in compliance with the License. You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the License for the specific language governing permissions and limitations under the License.

${PACK_NOTE}`;
const PYSCF_GPL_NOTE = `NOTE: A few modules of the PySCF distribution (pyscf/solvent/smd.py, smd_experiment.py, grad/smd*.py, hessian/smd*.py and hessian/pcm.py; Copyright 2023 The GPU4PySCF Authors) are licensed under the GNU General Public License, version 3 or later. They are included in the engine package unmodified, as part of the conda-forge PySCF build, and their source code is the files themselves. MolView does not load or use these modules: its calculation driver replaces them with empty placeholders before PySCF is imported, implements the SMD model independently (IEF-PCM with SMD Coulomb radii and its own cavity–dispersion–solvent-structure term) and computes solvated Hessians with its own code for the second derivatives of the polarizable continuum energy. The full text of the GNU GPL v3 is available at https://www.gnu.org/licenses/gpl-3.0.html.`;
const ENGINE_COMPONENTS = [
  { name: 'PySCF (kuantum kimya motoru · hesap motorları paketi)', version: '2.15.1', license: 'Apache-2.0', url: 'https://github.com/pyscf/pyscf', text: `${APACHE2('2014-2026 The PySCF Developers. All Rights Reserved.')}\n\n${PYSCF_GPL_NOTE}` },
  { name: 'pyscf-properties (NMR/EPR/kutuplanabilirlik · hesap motorları paketi)', version: 'git 4eee5a4', license: 'Apache-2.0', url: 'https://github.com/pyscf/properties', text: APACHE2('2014-2026 The PySCF Developers. All Rights Reserved.') },
  { name: 'geomeTRIC (geometri iyileştirme · hesap motorları paketi)', version: '1.1.1', license: 'BSD-3-Clause (Non-AI)', url: 'https://github.com/leeping/geomeTRIC', text: `${fs.readFileSync(path.join(ROOT, 'engines', 'licenses', 'geomeTRIC-LICENSE.txt'), 'utf8').trim()}\n\n${PACK_NOTE}` },
  { name: 'tblite (sıkı bağlanma yöntemleri · hesap motorları paketi)', version: '0.8.0', license: 'LGPL-3.0-or-later', url: 'https://github.com/tblite/tblite', text: LGPL3_NOTICE('tblite — Light-weight tight-binding framework\nCopyright (C) 2019-2026 Sebastian Ehlert and the tblite contributors.') },
  { name: 'xtb (yarı-ampirik yöntemler · hesap motorları paketi)', version: '6.8.0', license: 'LGPL-3.0-or-later', url: 'https://github.com/grimme-lab/xtb', text: LGPL3_NOTICE('xtb — Semiempirical Extended Tight-Binding Program Package\nCopyright (C) 2017-2026 Stefan Grimme and the xtb contributors, Mulliken Center for Theoretical Chemistry, University of Bonn.') },
  { name: 'MOPAC (yarı-ampirik yöntemler · hesap motorları paketi)', version: '23.2.6', license: 'Apache-2.0', url: 'https://github.com/openmopac/mopac', text: APACHE2('2021-2026 Virginia Polytechnic Institute and State University; originally developed by James J. P. Stewart.') },
  { name: 'simple-dftd3 (D3 dispersiyon düzeltmesi · hesap motorları paketi)', version: '1.7.0', license: 'LGPL-3.0-or-later', url: 'https://github.com/dftd3/simple-dftd3', text: LGPL3_NOTICE('s-dftd3 — Simple reimplementation of the DFT-D3 dispersion correction\nCopyright (C) 2019-2026 Sebastian Ehlert and contributors.') },
  { name: 'dftd4 (D4 dispersiyon düzeltmesi · hesap motorları paketi)', version: '4.3.1', license: 'LGPL-3.0-or-later', url: 'https://github.com/dftd4/dftd4', text: LGPL3_NOTICE('dftd4 — Generally Applicable Atomic-Charge Dependent London Dispersion Correction\nCopyright (C) 2017-2026 Stefan Grimme, Sebastian Ehlert, Eike Caldeweyher and contributors.') },
  { name: 'Basis Set Exchange (temel set kütüphanesi · hesap motorları paketi)', version: '0.12', license: 'BSD-3-Clause', url: 'https://github.com/MolSSI-BSE/basis_set_exchange', text: BSD3('2017-2026 The Molecular Sciences Software Institute') },
  { name: 'Libxc (değiş-tokuş korelasyon fonksiyonelleri · hesap motorları paketi)', version: '7.2.0', license: 'MPL-2.0', url: 'https://libxc.gitlab.io/', text: `Libxc — a library of exchange-correlation functionals for density-functional theory\nCopyright (C) 2006-2026 M.A.L. Marques, S. Lehtola and contributors.\n\nThis Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0. If a copy of the MPL was not distributed with this file, You can obtain one at https://mozilla.org/MPL/2.0/. The source code of the distributed, unmodified version is available from https://gitlab.com/libxc/libxc.\n\n${PACK_NOTE}` },
  { name: 'libcint (Gauss integral kütüphanesi · hesap motorları paketi)', version: '6.2.1', license: 'Apache-2.0', url: 'https://github.com/sunqm/libcint', text: APACHE2('2013-2026 Qiming Sun and contributors') },
  { name: 'NumPy (hesap motorları paketi)', version: 'conda-forge', license: 'BSD-3-Clause', url: 'https://numpy.org', text: BSD3('2005-2026 NumPy Developers') },
  { name: 'SciPy (hesap motorları paketi)', version: 'conda-forge', license: 'BSD-3-Clause', url: 'https://scipy.org', text: BSD3('2001-2002 Enthought, Inc.; 2003-2026 SciPy Developers') },
  { name: 'h5py (hesap motorları paketi)', version: 'conda-forge', license: 'BSD-3-Clause', url: 'https://www.h5py.org', text: BSD3('2008-2026 Andrew Collette and contributors') },
  { name: 'HDF5 (hesap motorları paketi)', version: '2.2.0', license: 'BSD-3-Clause', url: 'https://www.hdfgroup.org/solutions/hdf5/', text: BSD3('2006-2026 The HDF Group') },
  { name: 'OpenBLAS (doğrusal cebir · hesap motorları paketi)', version: 'conda-forge', license: 'BSD-3-Clause', url: 'https://www.openblas.net', text: BSD3('2011-2026 The OpenBLAS Project') },
  { name: 'Python (hesap motorları paketi)', version: '3.12', license: 'PSF-2.0', url: 'https://docs.python.org/3/license.html', text: `Python is distributed under the Python Software Foundation License Version 2.\nCopyright (c) 2001-2026 Python Software Foundation. All rights reserved.\n\nThe full license text is available at https://docs.python.org/3/license.html and in the engine package (LICENSES/).\n\n${PACK_NOTE}` },
  { name: 'GCC çalışma zamanı kitaplıkları: libgfortran, libgomp (hesap motorları paketi)', version: 'conda-forge', license: 'GPL-3.0-or-later WITH GCC-exception-3.1', url: 'https://gcc.gnu.org/onlinedocs/libstdc++/manual/license.html', text: `The GCC runtime libraries are licensed under the GNU General Public License version 3 with the GCC Runtime Library Exception, version 3.1, which permits their use and redistribution together with independent programs and modules. See https://www.gnu.org/licenses/gcc-exception-3.1.html.\n\n${PACK_NOTE}` },
];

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

  // Yarı-ampirik kuantum kimya ikilisi (yalnızca masaüstü Windows/Linux derlemelerinde paketlenir).
  // Ayrı çalıştırılabilir ikili olarak çağrılır; vendor/xtb/ git'e girmez, CI'da indirilir (tools/fetch_xtb.js).
  // LGPL-3.0: değiştirilmemiş ikili, kaynağına atıfla ve lisans metni/kaynak bağlantısıyla dağıtılır.
  add({
    name: 'xtb (yarı-ampirik kuantum kimya motoru)',
    version: '6.7.1',
    license: 'LGPL-3.0-or-later',
    url: 'https://github.com/grimme-lab/xtb',
    text: XTB_LGPL_NOTICE,
  }, 'app');

  // Hesap motorları paketi: uygulamayla gelmez, Ayarlar'dan isteğe bağlı indirilir (engines/environment.yml).
  // Bileşenler ayrı süreçte (Python) çalışır; LGPL bileşenler değiştirilmeden, dinamik bağlı olarak dağıtılır.
  // Paket kendi LICENSES/ klasöründe her bileşenin lisans dosyasını ve BILESENLER.txt listesini taşır.
  for (const c of ENGINE_COMPONENTS) add(c, 'app');

  // Yerel yapay zekâ asistanı: çıkarım motoru (node-llama-cpp ile gelir) ve indirilen açık ağırlıklı modeller.
  // Modeller kurulumla gelmez; kullanıcı bir kez indirir ya da içe aktarır (electron/ai/catalog.js).
  add({
    name: 'llama.cpp (yerel çıkarım motoru)',
    version: 'node-llama-cpp ile',
    license: 'MIT',
    url: 'https://github.com/ggml-org/llama.cpp',
    text: 'MIT License\n\nCopyright (c) 2023-2026 The ggml authors\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
  }, 'app');
  add({
    name: 'Node.js (yapay zekâ motoru çalışma ortamı)',
    version: '24.22.3',
    license: 'MIT',
    url: 'https://github.com/nodejs/node/blob/main/LICENSE',
    text: 'Node.js is licensed for use as follows:\n\nCopyright Node.js contributors. All rights reserved.\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.\n\nNode.js also bundles third-party components under their own licenses; see the LICENSE file linked above.',
  }, 'app');
  for (const [name, url] of [
    ['Qwen3.5-2B (asistan · Çok hızlı seviye, GGUF Q4_K_M)', 'https://huggingface.co/Qwen/Qwen3.5-2B'],
    ['Qwen3.5-4B (asistan · Hafif seviye, GGUF Q4_K_M)', 'https://huggingface.co/Qwen/Qwen3.5-4B'],
    ['Qwen3.5-9B (asistan · Dengeli seviye, GGUF Q4_K_M)', 'https://huggingface.co/Qwen/Qwen3.5-9B'],
    ['Qwen3.6-35B-A3B (asistan · Güçlü seviye, GGUF Q4_K_M)', 'https://huggingface.co/Qwen/Qwen3.6-35B-A3B'],
    ['Qwen3-Embedding-0.6B (asistan · belge araması, GGUF Q8_0)', 'https://huggingface.co/Qwen/Qwen3-Embedding-0.6B'],
  ]) {
    add({ name, version: 'model ağırlıkları', license: 'Apache-2.0', url }, 'app');
  }

  // İnternetli kip: uygulamayla gelmez; kullanıcının kendi ücretsiz anahtarıyla bağlanılan bulut model kataloğu
  add({
    name: 'NVIDIA API Kataloğu (Mol internetli kip · bulut hizmeti)',
    version: 'çevrim içi hizmet',
    license: 'Hizmet koşulları',
    url: 'https://build.nvidia.com',
    text: 'Mol\'ün internetli kipi, kullanıcının kendi ücretsiz anahtarıyla NVIDIA API Kataloğu (build.nvidia.com) üzerindeki bulut modellerine bağlanır. Kullanılan modeller (sırayla denenir): z-ai/glm-5.3-flash, minimaxai/minimax-m3.1-flash, nvidia/nemotron-3.5-lightning-30b-a3b, moonshotai/kimi-k3.1-pro; derin düşünmede moonshotai/kimi-k3.1-pro, nvidia/nemotron-3-ultra-550b-a55b, mistralai/mistral-large-4-1t-a52b. Her modelin kullanım koşulları ve lisansı kendi sağlayıcısınındır; hizmetin kullanımı NVIDIA API Kataloğu koşullarına tabidir. İnternetli kipte sorular, açık yapı ve proje bilgisi ile araç sonuçları hizmetin sunucularına gönderilir. Erişim anahtarı yalnızca bu bilgisayarda, işletim sisteminin şifrelemesiyle saklanır.',
  }, 'app');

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
