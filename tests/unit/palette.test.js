'use strict';
/* Komut paleti (js/palette.js): tarayıcı yerine küçük bir taklit ortamda yüklenir;
   metin eşleme, başlık ayrıştırma ve komut toplama sınanır. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');

/** Palet için en küçük tarayıcı taklidi. */
function sandbox(nodes = {}) {
  const store = new Map();
  const doc = {
    addEventListener() {},
    querySelectorAll: (sel) => nodes[sel] || [],
    createElement: () => ({ append() {}, setAttribute() {}, classList: { add() {}, remove() {} } }),
    body: { append() {} },
  };
  const ctx = {
    window: {}, document: doc,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
    JSON, console, Set, Map, Math, String, Number, Array, Object, RegExp,
  };
  ctx.window.document = doc;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'palette.js'), 'utf8'), ctx);
  return ctx;
}

/** Taklit düğme. */
function btn(attrs, text, group) {
  const a = attrs || {};
  return {
    id: a.id || '', disabled: !!a.disabled, textContent: text || '',
    getAttribute: (n) => (n in a ? a[n] : null),
    closest: () => (group ? { getAttribute: () => group } : null),
  };
}

test('fold: Türkçe harfler aramada eşitlenir', () => {
  const { window: w } = sandbox();
  const P = w.M3D.Palette;
  assert.equal(P.fold('Şekil Ölçüsü'), 'sekil olcusu');
  assert.equal(P.fold('IŞIK  gürültü'), 'isik gurultu');
  assert.equal(P.fold('  Çiz '), 'ciz');
  assert.equal(P.fold(null), '');
});

test('split: başlıktan ad, açıklama ve kısayol ayrılır', () => {
  const { window: w } = sandbox();
  const P = w.M3D.Palette;
  const flat = (t) => { const r = P.split(t); return [r.label, r.hint, r.keys].join('|'); };
  assert.equal(flat('Dosya aç: yapı ya da proje (Ctrl+O)'), 'Dosya aç|yapı ya da proje|Ctrl+O');
  assert.equal(flat('Ölç · iki atom arası uzaklık'), 'Ölç|iki atom arası uzaklık|');
  assert.equal(flat('Yenile (F5)'), 'Yenile||F5');
  // Parantez kısayol değilse ada katılır
  assert.equal(flat('Yüzey (yoğunluk)'), 'Yüzey (yoğunluk)||');
});

test('score: baş eşleşmesi > kelime başı > içinde geçen > harf sırası', () => {
  const { window: w } = sandbox();
  const { score } = w.M3D.Palette;
  const bas = score('spek', 'Spektrum penceresi');
  const kelime = score('spek', 'Ham spektrum');
  const ice = score('ektr', 'Spektrum');
  const sira = score('hspk', 'Ham spektrum');
  assert.ok(bas > kelime && kelime > ice && ice > sira, [bas, kelime, ice, sira].join(' '));
  assert.ok(sira > 0);
  assert.equal(score('xyzq', 'Spektrum'), 0);
  assert.equal(score('', 'herhangi'), 1); // arama boşken hepsi listelenir
  // Türkçe harf farkı eşleşmeyi bozmaz
  assert.ok(score('olcum', 'Ölçüm aracı') > 0);
});

test('collect: komutlar arayüzden toplanır, yinelenenler bir kez', () => {
  const ctx = sandbox({
    '.ts-btn': [
      btn({ id: 'b-opt', title: 'Geometriyi iyileştir: en düşük enerjili yapı (Ctrl+G)' }, '', 'Geometri'),
      btn({ id: 'b-freq', title: 'Frekans' }, '', 'Geometri'),
      btn({ id: 'b-off', title: 'Kapalı araç', disabled: true }, '', 'Geometri'),
    ],
    '.view-switch button': [btn({ title: 'Üç boyutlu görünüm' }, '3B')],
    '.rb-views button': [btn({ title: 'Toplu molekül analizi' }, 'Tablo')],
    '.top-item': [btn({ title: 'Çalışma alanı: dosyalar' }, 'Alan')],
    '.toolbar .icon-btn, #open-settings': [btn({ id: 'open-settings', title: 'Ayarlar' }, '')],
  });
  const list = ctx.window.M3D.Palette.collect();
  const by = Object.fromEntries(list.map((x) => [x.label, x]));
  assert.equal(list.length, 7);
  assert.equal(by['Geometriyi iyileştir'].group, 'Geometri');
  assert.equal(by['Geometriyi iyileştir'].keys, 'Ctrl+G');
  assert.equal(by['Geometriyi iyileştir'].hint, 'en düşük enerjili yapı');
  assert.equal(by['3B'].group, 'Görünüm');
  assert.equal(by.Tablo.group, 'Çalışma ekranları');
  assert.equal(by['Ayarlar'].group, 'Pencere');
  assert.equal(by['Kapalı araç'].off, true);
  assert.equal(by.Frekans.off, false);

  // Aynı komut iki yerde ise bir kez görünür
  const iki = sandbox({
    '.ts-btn': [btn({ id: 'a', title: 'Ölç' }, '', 'Geometri')],
    '.toolbar .icon-btn, #open-settings': [btn({ id: 'b', title: 'ölç' }, '')],
  });
  assert.equal(iki.window.M3D.Palette.collect().length, 1);
});
