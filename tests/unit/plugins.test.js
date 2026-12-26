'use strict';
// Eklentiler: manifest denetimi ve klasör okuma (ana süreç tarafı)
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('../../electron/plugins.js');

describe('Eklenti manifesti', () => {
  it('geçerli manifest okunur, eksik alanlar söylenir', () => {
    const ok = P.validateManifest({ ad: 'Deneme', surum: '1.0', giris: 'betik.js', menu: [{ ad: 'Çalıştır' }] }, 'deneme');
    assert.equal(ok.ok, true);
    assert.equal(ok.plugin.ad, 'Deneme');
    assert.deepEqual(ok.plugin.menu, ['Çalıştır']);
    assert.match(P.validateManifest({ giris: 'b.js' }, 'deneme').error, /"ad" gerekli/);
    assert.match(P.validateManifest({ ad: 'x' }, 'deneme').error, /"giris"/);
    assert.match(P.validateManifest('metin', 'deneme').error, /nesne olmalı/);
  });

  it('klasör dışına çıkan ya da betik olmayan giriş kabul edilmez', () => {
    for (const giris of ['../disarida.js', 'alt/klasor.js', 'betik.txt', '/mutlak/yol.js', 'betik.js.exe']) {
      assert.equal(P.validateManifest({ ad: 'x', giris }, 'deneme').ok, false, `${giris} kabul edilmemeli`);
    }
    assert.equal(P.validateManifest({ ad: 'x', giris: 'betik.js' }, 'kötü ad!').ok, false, 'klasör adı denetlenir');
  });

  it('İngilizce alan adları da okunur', () => {
    const r = P.validateManifest({ name: 'Tool', version: '2', entry: 'main.js', description: 'x' }, 'tool');
    assert.equal(r.ok, true);
    assert.equal(r.plugin.ad, 'Tool');
    assert.equal(r.plugin.giris, 'main.js');
  });
});

describe('Eklenti klasörü', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-eklenti-'));
  before(() => {
    fs.mkdirSync(path.join(dir, 'iyi'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'iyi', 'manifest.json'), JSON.stringify({ ad: 'İyi eklenti', giris: 'b.js' }));
    fs.writeFileSync(path.join(dir, 'iyi', 'b.js'), "yaz('merhaba');\n");
    fs.mkdirSync(path.join(dir, 'betiksiz'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'betiksiz', 'manifest.json'), JSON.stringify({ ad: 'Betiksiz', giris: 'yok.js' }));
    fs.mkdirSync(path.join(dir, 'bozuk'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'bozuk', 'manifest.json'), '{ bu json değil');
  });
  after(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('listede her eklenti var; sorunlular nedeniyle birlikte', () => {
    const list = P.createPlugins(dir).list();
    assert.equal(list.length, 3);
    const iyi = list.find((p) => p.id === 'iyi');
    assert.equal(iyi.ad, 'İyi eklenti');
    assert.equal(iyi.hata, undefined);
    assert.match(list.find((p) => p.id === 'betiksiz').hata, /Betik dosyası yok/);
    assert.match(list.find((p) => p.id === 'bozuk').hata, /okunamadı/);
  });

  it('betik okunur; bilinmeyen kimlik okunmaz', () => {
    const s = P.createPlugins(dir);
    assert.match(s.read('iyi'), /merhaba/);
    assert.throws(() => s.read('../../etc'), /geçersiz/i);
    assert.throws(() => s.read('yok'), /./);
  });

  it('klasör yoksa liste boştur ve klasör açılır', () => {
    const yeni = path.join(dir, 'altklasor', 'eklentiler');
    assert.deepEqual(P.createPlugins(yeni).list(), []);
    assert.equal(fs.existsSync(yeni), true);
  });
});
