'use strict';
// docs/calc-coverage.md: her özellik satırının dayandığı testler gerçekten var mı
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const rows = read('docs/calc-coverage.md').split('\n').filter((l) => /^\| [A-Z]-/.test(l)).map((l) => l.split(' | ').map((c) => c.replace(/^\| | \|$/g, '')));

test('kapsam belgesi: bütün kodlar sırayla ve bir kez; her satırın durumu ve testi var', () => {
  const want = { 'G-M': 23, 'G-J': 26, 'G-P': 32, 'G-S': 8, 'G-V': 37, 'G-U': 6, 'E-': 13 };
  const codes = Object.entries(want).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => k + String(i + 1).padStart(2, '0')));
  assert.deepEqual(rows.map((r) => r[0]), codes);
  for (const [code, , where, state, , tests] of rows) {
    assert.match(state, /^[✔≈✘]/, code);
    if (where === '—') assert.match(state, /^(✘|≈) \S/, `${code}: karşılığı olmayan satırda neden yazılı olmalı`);
    else assert.match(tests, /`/, `${code}: test yok`);
  }
});

test('kapsam belgesi: adı geçen testler var', () => {
  const names = (file) => [...read(file).matchAll(/^\s*(?:test|it)\((['`])((?:\\.|(?!\1).)*)\1/gm)].map((m) => m[2].replace(/\\(.)/g, '$1'));
  const cache = {};
  const missing = [];
  for (const r of rows) {
    for (const [, ref] of r[5].matchAll(/`([^`]+)`/g)) {
      const js = /^(birim|ekran)\/([\w-]+) › ?(.*)$/.exec(ref);
      const py = /^(test_\w+)\.(\w+)\.(test_\w+)$/.exec(ref);
      if (js) {
        const file = js[1] === 'birim' ? `tests/unit/${js[2]}.test.js` : `tests/e2e/${js[2]}.spec.js`;
        cache[file] = cache[file] || names(file);
        if (!cache[file].some((n) => n.startsWith(js[3]))) missing.push(`${r[0]} ${ref}`);
      } else if (py) {
        const file = `engines/tests/${py[1]}.py`;
        cache[file] = cache[file] || read(file);
        const cls = cache[file].split(/^class /m).find((c) => c.startsWith(`${py[2]}(`));
        if (!cls || !cls.includes(`def ${py[3]}(`)) missing.push(`${r[0]} ${ref}`);
      } else missing.push(`${r[0]} ${ref} (yazım)`);
    }
  }
  assert.deepEqual(missing, []);
});
