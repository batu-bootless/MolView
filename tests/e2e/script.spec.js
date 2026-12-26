'use strict';
// Betik konsolu: betik ayrı iş parçacığında koşar, ağ ve kod yükleme kapalı, durdurulabilir;
// eklentiler listelenir ve ilk çalıştırmada güven sorulur.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle } = require('./harness');

describe('Betik konsolu', { timeout: 420000 }, () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-betik-'));
  const plugDir = path.join(userData, 'eklentiler', 'deneme');
  fs.mkdirSync(plugDir, { recursive: true });
  fs.writeFileSync(path.join(plugDir, 'manifest.json'), JSON.stringify({ ad: 'Deneme eklentisi', surum: '1.0', yazar: 'Test', aciklama: 'Tabloya iki molekül ekler.', giris: 'betik.js' }));
  fs.writeFileSync(path.join(plugDir, 'betik.js'), "await api.tablo.ekle(['su', 'etanol']);\nyaz('eklenti çalıştı');\n");
  let ctx; let win;
  before(async () => { ctx = await launch({ offline: true, userData }); win = ctx.win; await idle(win); await waitForTitle(win, 'kafein'); });
  after(async () => { if (ctx) await ctx.app.close(); fs.rmSync(userData, { recursive: true, force: true }); });

  const run = async (code) => {
    await win.fill('#sc-code', code);
    await win.click('#sc-run');
    await win.waitForFunction(() => /bitti|hata/.test(document.querySelector('#sc-stat').textContent), null, { timeout: 120000 });
    return { stat: await win.textContent('#sc-stat'), out: await win.textContent('.sc-out') };
  };

  it('konsol açılır ve betik çalışır, sonuç ve süre yazılır', async () => {
    await win.evaluate(() => document.querySelector('#ts-script').click());
    await win.waitForSelector('.sc-dialog #sc-code');
    const r = await run('yaz("merhaba");\nreturn 6 * 7;');
    assert.match(r.stat, /bitti · \d+ ms · \d+ komut/);
    assert.match(r.out, /merhaba/);
    assert.match(r.out, /42/);
  });

  it('hatalı betik satır numarasıyla bildirilir, bilinmeyen komut çağrılamaz', async () => {
    await win.click('#sc-clear');
    const r = await run('yaz("bir");\nbilinmeyen_islev();');
    assert.match(r.stat, /hata/);
    assert.match(r.out, /bilinmeyen_islev/);
    assert.match(r.out, /satır 2/);
    await win.click('#sc-clear');
    const k = await run('try { await api.calistir("rm"); } catch (e) { yaz("engellendi: " + e.message); }');
    assert.match(k.out, /engellendi/);
  });

  it('ağ, kod yükleme ve uygulama belleği betikten kapalıdır; api donmuştur', async () => {
    await win.click('#sc-clear');
    const r = await run([
      'yaz("fetch: " + typeof fetch);',
      'yaz("importScripts: " + typeof importScripts);',
      'yaz("XMLHttpRequest: " + typeof XMLHttpRequest);',
      'yaz("document: " + typeof self.document);',
      'yaz("M3D: " + typeof self.M3D);',
      'yaz("require: " + typeof self.require);',
      'try { api.yeni = 1; } catch (e) { /* katı kipte hata */ }',
      'yaz("api.yeni: " + api.yeni);',
    ].join('\n'));
    for (const line of ['fetch: undefined', 'importScripts: undefined', 'XMLHttpRequest: undefined', 'document: undefined', 'M3D: undefined', 'require: undefined', 'api.yeni: undefined']) {
      assert.ok(r.out.includes(line), `${line} bekleniyordu: ${r.out.slice(0, 300)}`);
    }
  });

  it('bitmeyen betik durdurulur', async () => {
    await win.click('#sc-clear');
    await win.fill('#sc-code', 'while (true) { await api.bekle(50); }');
    await win.click('#sc-run');
    await win.waitForFunction(() => document.querySelector('#sc-stop') && !document.querySelector('#sc-stop').disabled);
    await new Promise((r) => setTimeout(r, 400));
    await win.click('#sc-stop');
    await win.waitForFunction(() => /hata/.test(document.querySelector('#sc-stat').textContent), null, { timeout: 20000 });
    assert.match(await win.textContent('.sc-out'), /durduruldu/);
  });

  it('betik uygulamayı sürer: molekül açar, tabloya yazar, grafik çizer', async () => {
    await win.click('#sc-clear');
    const r = await run([
      "await api.ac('aspirin');",
      'const m = await api.yapi();',
      'yaz("ad: " + m.molekul.ad);',
      "await api.tablo.ekle(['kafein']);",
      'const t = await api.tablo.satirlar();',
      'yaz("satır: " + t.body.length);',
      "api.grafik({ baslik: 'deneme', x: ['a', 'b'], y: [1, 2] });",
    ].join('\n'));
    assert.match(r.stat, /bitti/);
    assert.match(r.out, /ad: Aspirin/);
    assert.match(r.out, /satır: [1-9]/);
    assert.equal(await win.isVisible('#sc-plot'), true, 'grafik çizilir');
  });

  it('eklenti listelenir; ilk çalıştırmada güven sorulur ve onay sonrası koşar', async () => {
    await win.click('#sc-clear');
    await win.waitForSelector('.sc-plug[data-plug="deneme"]');
    assert.match(await win.textContent('.sc-plug[data-plug="deneme"]'), /Deneme eklentisi/);
    await win.click('.sc-plug[data-plug="deneme"] [data-run="deneme"]');
    await win.waitForSelector('dialog.ask-dialog #ask-yes');
    assert.match(await win.textContent('dialog.ask-dialog .ask-text'), /ilk kez/);
    await win.click('#ask-no');
    await win.waitForFunction(() => /güven verilmedi/.test(document.querySelector('.sc-out').textContent), null, { timeout: 20000 });
    await win.click('.sc-plug[data-plug="deneme"] [data-run="deneme"]');
    await win.waitForSelector('dialog.ask-dialog #ask-yes');
    await win.click('#ask-yes');
    await win.waitForFunction(() => /eklenti çalıştı/.test(document.querySelector('.sc-out').textContent), null, { timeout: 60000 });
    assert.match(await win.textContent('#sc-stat'), /Deneme eklentisi: bitti/);
    // İkinci çalıştırmada bir daha sorulmaz
    await win.click('.sc-plug[data-plug="deneme"] [data-run="deneme"]');
    await win.waitForFunction(() => /bitti/.test(document.querySelector('#sc-stat').textContent), null, { timeout: 60000 });
    assert.equal(await win.locator('dialog.ask-dialog').count(), 0, 'güven verilen eklenti yeniden sormaz');
  });

  it('makro kaydı: yapılan işlemler betiğe yazılır', async () => {
    await win.click('#sc-clear');
    await win.fill('#sc-code', '');
    await win.click('#sc-record');
    assert.match(await win.textContent('#sc-stat'), /Kayıt sürüyor/);
    await win.evaluate(() => M3D.openQuery('etanol'));
    await win.waitForFunction(() => /etanol/i.test(document.title) || /etanol/i.test(document.querySelector('#mol-name') ? document.querySelector('#mol-name').textContent : ''), null, { timeout: 60000 }).catch(() => {});
    await win.click('#sc-record');
    const code = await win.inputValue('#sc-code');
    assert.match(code, /^\/\/ Kaydedilen işlemler/);
    assert.match(code, /await api\.ac\('etanol'\)/);
    assert.match(await win.textContent('#sc-stat'), /Kayıt bitti/);
  });

  it('betik kaydedilir ve yeniden açılır', async () => {
    await win.fill('#sc-code', "yaz('kayıtlı betik');");
    await win.fill('#sc-name', 'Denemem');
    await win.click('#sc-save');
    await win.waitForFunction(() => /Kaydedildi/.test(document.querySelector('#sc-stat').textContent));
    await win.fill('#sc-code', '');
    await win.selectOption('#sc-saved', { label: 'Denemem' });
    await win.waitForFunction(() => document.querySelector('#sc-code').value.includes('kayıtlı betik'));
    assert.equal(await win.inputValue('#sc-name'), 'Denemem');
  });
});
