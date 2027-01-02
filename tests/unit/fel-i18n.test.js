'use strict';
/* Serbest enerji modüllerindeki her kullanıcı metni İngilizceye çevrilir: kaynak dosyalardaki dizgiler taranır, sözlükten geçirilir. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const JS = path.join(__dirname, '../../js');
const TR = /[çğıöşüÇĞİÖŞÜ]/;
global.localStorage = { getItem: () => 'en', setItem() {} };
require('../../js/i18n-en.js'); require('../../js/i18n-en-fel.js'); require('../../js/i18n.js');
const I = globalThis.M3D.I18N;

/** Kaynaktaki tek tırnaklı, çift tırnaklı ve şablon dizgiler; şablondaki ifade yerine ör gelir. */
function strings(src) {
  const out = []; let i = 0; const n = src.length; let prev = '\n';
  const quote = (c) => { let s = ''; i++; while (i < n && src[i] !== c) { if (src[i] === '\\') { const z = src[i + 1]; if (z === 'u') { s += String.fromCharCode(parseInt(src.slice(i + 2, i + 6), 16)); i += 6; } else { s += z === 'n' ? '\n' : z; i += 2; } } else s += src[i++]; } i++; out.push({ s, tpl: false }); };
  const regex = () => { i++; let set = false; while (i < n && (src[i] !== '/' || set)) { if (src[i] === '\\') i++; else if (src[i] === '[') set = true; else if (src[i] === ']') set = false; i++; } i++; };
  const code = (stop) => {
    let d = 0; while (i < n) {
      const c = src[i]; const two = src.slice(i, i + 2);
      if (two === '//') { while (i < n && src[i] !== '\n') i++; continue; } if (two === '/*') { i = src.indexOf('*/', i) + 2; continue; }
      if (c === '`') { template(); prev = '`'; continue; } if (c === "'" || c === '"') { quote(c); prev = c; continue; }
      if (c === '/' && (/[(,=:[!&|?{};+\n]/.test(prev) || /(return|typeof)\s*$/.test(src.slice(Math.max(0, i - 8), i)))) { regex(); prev = '/'; continue; }
      if (stop && c === '{') d++; if (stop && c === '}') { if (!d) { i++; return; } d--; } if (!/\s/.test(c)) prev = c; i++;
    }
  };
  const template = () => { let s = ''; let deep = false; i++; while (i < n && src[i] !== '`') { if (src[i] === '\\') { s += src[i + 1] === 'n' ? '\n' : src[i + 1]; i += 2; } else if (src.slice(i, i + 2) === '${') { i += 2; const at = i; prev = '{'; code(true); if (/[`'"]/.test(src.slice(at, i))) deep = true; s += '7'; } else s += src[i++]; } i++; out.push({ s, tpl: true, deep }); };
  code(false); return out;
}

// Dosya okuyucunun tanıdığı adlar, seçim dili, CSS ve kod içi sözcükler: ekranda görünmez ya da kullanıcının yazdığı dildir
const INTERNAL = new Set(['ağır', 'sütun7', 'sapma', 'adım', '7 aralık sayısı', '7 üst']);
// Cümlenin yalnız başka bir şablonun içinde görünen parçası (bütün cümle aşağıda ayrıca sınanır)
const PART = /^(\(%95 aralık 7 – 7\)|Bu fark belirsizliğin|Geçit noktası yalnız|; en sık görülen|· yapı çeşitliliği|7: (bu yöntemle|atom numarası yapıda|ikinci grup|üst sınır|uyarlanır))/;
const SKIP = (s) => INTERNAL.has(s) || /^(ad|no|zincir|kalıntı) /.test(s) || /^# dosya/.test(s) || /[{}<>]|=>|function/.test(s);
const FILES = ['fel-io', 'fel-cv', 'fel-core', 'fel-analysis', 'fel-session', 'fel-worker', 'fel-engine', 'fel-figure', 'fel-interpret', 'fel-sample', 'fel-studio', 'calc-bias'];

for (const f of FILES) test(`${f}: metinlerin hepsi çevrilir`, () => {
  const left = []; let seen = 0;
  for (const { s, deep } of strings(fs.readFileSync(path.join(JS, `${f}.js`), 'utf8'))) { const z = s.trim(); if (!TR.test(z) || deep || SKIP(z) || PART.test(z)) continue; seen++; const e = I.t(z); if (TR.test(e)) left.push(`${z}  ⇒  ${e}`); }
  assert.deepEqual(left, []); assert.ok(seen > 0 || f === 'fel-analysis' || f === 'fel-worker');
});

test('kalıplar: sayı biçimi ve iç içe parçalar', () => {
  assert.equal(I.t("Dolu aralıkların %71'inde 10'dan az kare var; aralık sayısını azaltın ya da örneklemeyi uzatın."), '71% of the filled bins have fewer than 10 frames; use fewer bins or sample longer.');
  assert.equal(I.t('Kare aralığı 2.000 ps.'), 'Frame spacing 2.000 ps.'); assert.equal(I.t('Metadinamik (tepe toplamı) — veri eksik'), 'Metadynamics (sum of hills) — data missing');
  assert.equal(I.t('II havzası I havzasından 2.2 kJ/mol (%95 aralık 1.9 – 2.4) yukarıda; payı 26%.'), 'Basin II lies 2.2 kJ/mol (95% interval 1.9 – 2.4) above basin I; its population is 26%.');
  assert.equal(I.t('I havzası · temsilci kare 1,974 · yapı çeşitliliği 0.38 Å'), 'Basin I · representative frame 1,974 · structural spread 0.38 Å');
});

test('şerit, kayıt ve hesap ekranındaki serbest enerji metinleri de çevrilir', () => {
  const left = []; let n = 0; for (const f of fs.readdirSync(JS).filter((q) => q.endsWith('.js') && !/^(fel-|i18n)/.test(q))) for (const s of strings(fs.readFileSync(path.join(JS, f), 'utf8'))) { const q = typeof s === 'string' ? s : s.s || s.text || ''; if (!/erbest enerji (?:yüzey|ekran|kayd|çalışma)|Benzetim çözümleme/.test(q)) continue; n++; if (TR.test(I.t(q))) left.push(`${f}: ${q}`); }
  assert.ok(n >= 5, `yalnız ${n} metin bulundu`); assert.deepEqual(left, []);
});

test('serbest enerji kalıpları uygulamanın öteki metinlerini ele geçirmez', () => {
  assert.equal(I.t('3 atom · H2O · yük 0'), '3 atoms · H2O · charge 0');
  assert.equal(I.t('1 atom · Na · yük 1 · çokluk 2'), '1 atom · Na · charge 1 · multiplicity 2');
  for (const s of ['En yüksek beş tepe', 'Güvenlik özeti', 'eksik kare']) assert.doesNotMatch(I.t(s), /hills|Checksum|frames|summary of/, s);
});

test('yorum, istem ve rapor İngilizce arayüzde bütünüyle İngilizcedir', async () => {
  const { Session } = { Session: require('../../js/fel-session.js') }; const P = require('../../js/fel-interpret.js'); const E = require('../../js/fel-export.js'); const S = new (Session.Session || Session)(); const dir = path.join(__dirname, '../fixtures/fel/sapma');
  await S.open({ id: 'c', name: 'Chain' }).catch(() => null); const T = (n) => fs.readFileSync(path.join(dir, n), 'utf8'); await S.attach({ id: 'c', kind: 'table', file: 'COLVAR', text: T('colvar.dat') }); await S.attach({ id: 'c', kind: 'hills', file: 'HILLS', text: T('hills.dat') });
  for (const [method, defs] of [['histogram', [{ type: 'column', label: 'φ', sels: {}, params: { field: 'phi', unit: '°', period: 'deg' } }]], ['metad', []]]) {
    const cfg = { method, T: 300, bins: [36], boot: method === 'histogram' ? 20 : 0, smooth: method === 'metad' ? 1 : 0 }; const R = await S.analyze({ ids: ['c'], defs, axes: [0], cfg }); const bad = []; const look = (s) => { if (TR.test(s)) bad.push(s); };
    for (const q of P.interpret(R[0])) { look(I.t(q.text)); for (const e of q.evidence) { look(I.t(e.k)); look(I.t(e.v)); } } for (const c of P.checks(R[0])) for (const k of ['name', 'value', 'rule']) look(I.t(c[k])); for (const n of R[0].notes) look(I.t(n.msg)); look(P.prompt(R[0]));
    const rec = E.record({ results: R, sets: [{ id: 'c', name: 'Chain', info: S.info('c') }], defs, cfg, range: {} }); rec.software.name = 'x'; const md = E.report(R, rec, {}).md; md.split('\n').forEach(look); for (const k of ['surface', 'basins', 'pairs']) E.csv(R[0], k).split('\r\n').slice(0, 4).forEach(look); assert.deepEqual(bad, []);
  }
});
