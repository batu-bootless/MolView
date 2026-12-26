'use strict';
// Betik arayüzü: yüzey, denetim, kapatılan küreseller ve uygulama işlevleriyle bağlantı
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const API = require('../../js/script-api.js');

describe('Betik arayüzü tanımı', () => {
  it('yüzey ağacı komut yollarını verir ve donmuştur', () => {
    const s = API.surface();
    assert.ok(Array.isArray(s.yapi), 'api.yapi() bir komut');
    assert.ok(s.tablo && Array.isArray(s.tablo.ekle), 'api.tablo.ekle() iç içe komut');
    assert.deepEqual(s.ac, ['sorgu']);
    assert.equal(Object.isFrozen(API), true);
    assert.equal(Object.isFrozen(API.SPEC), true);
    assert.throws(() => { API.LIMITS.calls = 1e9; }, 'sınırlar değiştirilemez');
  });

  it('bilinmeyen komut, eksik ve yanlış türde argüman geri çevrilir', () => {
    assert.equal(API.check('yapi', []).ok, true);
    assert.match(API.check('eval', []).error, /Bilinmeyen komut/);
    assert.match(API.check('ac', []).error, /gerekli/);
    assert.match(API.check('ac', [{}]).error, /metin olmalı/);
    assert.match(API.check('bekle', ['uzun']).error, /sayı olmalı/);
    assert.match(API.check('karsilastir', ['tek']).error, /dizi olmalı/);
    assert.match(API.check('gorunum', [[1, 2]]).error, /nesne olmalı/);
    assert.match(API.check('ac', ['su', 'fazla']).error, /en çok 1 argüman/);
    assert.equal(API.check('benzer', []).ok, true, 'isteğe bağlı argüman atlanabilir');
  });

  it('çok büyük argüman aktarılmaz', () => {
    const big = { metin: 'x'.repeat(API.LIMITS.arg + 10) };
    assert.match(API.check('gorunum', [big]).error, /çok büyük/);
  });

  it('ağ ve kod yükleme kapatılacaklar listesindedir', () => {
    for (const name of ['fetch', 'XMLHttpRequest', 'importScripts', 'WebSocket', 'Worker', 'indexedDB']) {
      assert.ok(API.BLOCKED.includes(name), `${name} kapatılmalı`);
    }
  });

  it('her komut ya uygulama işlevine ya da yerel karşılayıcıya bağlı', () => {
    const app = fs.readFileSync(path.join(__dirname, '../../js/app.js'), 'utf8');
    const card = fs.readFileSync(path.join(__dirname, '../../js/script-card.js'), 'utf8');
    for (const [p, tool] of API.SPEC) {
      if (tool) assert.match(app, new RegExp(`async ${tool}\\(`), `${p} → M3D.assistTools.${tool} yok`);
      else assert.ok(card.includes(`${p.includes('.') ? `'${p}'` : p}:`), `${p} için yerel karşılayıcı yok`);
    }
  });

  it('yardım metni her komutu bir satırda anlatır', () => {
    const h = API.help();
    assert.equal(h.length, API.SPEC.length);
    assert.match(h[0], /^api\.yapi\(\) — /);
    assert.ok(h.every((l) => l.includes(' — ') && l.length < 160));
  });
});
