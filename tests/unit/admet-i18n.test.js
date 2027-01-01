'use strict';
/* ADMET modüllerindeki her kullanıcı metni İngilizceye çevrilir: kayıt defteri alanları ve kaynak dizgileri sözlükten geçirilir. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const JS = path.join(__dirname, '../../js');
const TR = /[çğıöşüÇĞİÖŞÜ]/;
global.localStorage = { getItem: () => 'en', setItem() {} };
require('../../js/i18n-en.js');
require('../../js/i18n.js');
const I = globalThis.M3D.I18N;
const EP = require('../../js/admet-endpoints.js');

test('kayıt defteri: kategori, uç nokta ve yöntem metinleri çevrilir', () => {
  const left = [];
  const chk = (s, where) => { if (s && TR.test(s) && TR.test(I.t(s))) left.push(`${where}: ${s}`); };
  for (const c of EP.CATS) { chk(c.name, `kategori ${c.id}`); chk(c.info, `kategori ${c.id}`); }
  for (const e of EP.LIST) {
    for (const k of ['name', 'info', 'why', 'thr', 'thrSrc']) chk(e[k], `${e.id}.${k}`);
  }
  for (const [id, m] of Object.entries(EP.METHODS)) {
    for (const k of ['name', 'version', 'basis', 'limits', 'scope', 'outScope']) chk(m[k], `${id}.${k}`);
  }
  assert.deepEqual(left, []);
});

/** Kaynaktaki tek tırnaklı dizgiler (yorum satırları atlanır). */
function strings(file) {
  const src = fs.readFileSync(path.join(JS, file), 'utf8')
    .split('\n').filter((l) => !/^\s*(\*|\/\*|\/\/)/.test(l)).join('\n');
  const out = new Set();
  for (const m of src.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) out.add(m[1].replace(/\\'/g, "'"));
  return [...out];
}
// Kod içi adlar: ekranda görünmez (sınıf adı, dosya yolu, biçim adı)
const SKIP = (s) => /[{}<>]|=>|\.js$|^[a-z-]+( [a-z-]+)*$/.test(s) || /^admet-/.test(s) || /^\.[a-z]/.test(s);

for (const f of ['admet-core.js', 'admet-studio.js']) {
  test(`${f}: metinlerin hepsi çevrilir`, () => {
    const left = [];
    let seen = 0;
    for (const s of strings(f)) {
      const z = s.trim();
      if (!TR.test(z) || SKIP(z)) continue;
      seen++;
      const e = I.t(z);
      if (TR.test(e)) left.push(`${z}  ⇒  ${e}`);
    }
    assert.deepEqual(left, []);
    assert.ok(seen > 10, `taranan metin az: ${seen}`);
  });
}

test('sayı ve eşik metinleri İngilizcede nokta ile yazılır', () => {
  assert.equal(I.t('TPSA ≤ 131,6 Å²'), 'TPSA ≤ 131.6 Å²');
  assert.equal(I.t('logKow ≥ 4,5'), 'logKow ≥ 4.5');
  assert.equal(I.t('pH 7,4 (kan)'), 'pH 7.4 (blood)');
  assert.equal(I.t('log Kp (cm/s) = −6,3 + 0,71·logP − 0,0061·MK.'), 'log Kp (cm/s) = −6.3 + 0.71·logP − 0.0061·MW.');
});

test('uyarı notu bütünüyle çevrilir', () => {
  const NOTE = require('../../js/admet-endpoints.js') && 'Bu sayfadaki değerler yapıdan hesaplanan kestirimlerdir: deneysel ölçüm, klinik karar '
    + 'ya da ilaç güvenliği sonucu değildir. Her satırda yöntem ve kaynağı yazar; yöntemi olmayan uç noktalar '
    + '"Hesaplanmadı" olarak gösterilir.';
  const en = I.t(NOTE);
  assert.ok(!TR.test(en), en);
  assert.match(en, /Not computed/);
});
