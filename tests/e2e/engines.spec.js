'use strict';
/*
 * Ayarlar › Hesap motorları: sahte manifest + yerel küçük paketle kur → hazır → kaldır,
 * bozuk paket dosyasının reddedilmesi ve kaynak ayarlarının kaydedilmesi.
 * Gerçek Python yerine sahte sürücü (Node betiği) çalışır; paket saf JS ile üretilir.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle, settingsTab } = require('./harness');
const { fakePack, sha, DRIVER } = require('../helpers/fake-pack');
const { platformKey, READY } = require('../../electron/engines/manager');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-motor-e2e-'));
const userData = path.join(tmp, 'userdata');
const enginesDir = path.join(tmp, 'engines');
const pack = fakePack('ok');
fs.mkdirSync(userData, { recursive: true });
fs.writeFileSync(path.join(tmp, 'paket.tar.gz'), pack);
fs.writeFileSync(path.join(tmp, 'bozuk.tar.gz'), fakePack('ok', { 'fazla.txt': 'x' }));
fs.writeFileSync(path.join(tmp, 'driver.js'), DRIVER);
fs.writeFileSync(path.join(tmp, 'manifest.json'), JSON.stringify({
  packVersion: 1, minPack: 1, driver: 1,
  assets: { [platformKey()]: { file: 'molview-motor-1-test.tar.gz', url: 'paket.tar.gz', sha256: sha(pack), size: pack.length, unpacked: 8192 } },
}));

// Öğrenmeli kuvvet alanı için sahte model klasörü: bir .onnx dosyası ve tanım dosyası
const modelDir = path.join(tmp, 'model');
fs.mkdirSync(modelDir, { recursive: true });
fs.writeFileSync(path.join(modelDir, 'model.onnx'), 'sahte');
fs.writeFileSync(path.join(modelDir, 'mlpot.json'), JSON.stringify({ name: 'Deneme modeli', unit: 'eV', grad: 'forces' }));

const toast = (win, re) => win.waitForFunction((src) => new RegExp(src).test(document.querySelector('#toast').textContent), re.source, { timeout: 60000 });
const statusText = (win) => win.locator('#eng-status').innerText();

describe('Hesap motorları (Ayarlar)', { timeout: 600000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({
      offline: true,
      userData,
      env: {
        MOLVIEW_ENGINES_DIR: enginesDir,
        MOLVIEW_ENGINES_MANIFEST: path.join(tmp, 'manifest.json'),
        MOLVIEW_ENGINES_FAKE_DRIVER: path.join(tmp, 'driver.js'),
        MOLVIEW_ENGINES_FILE: path.join(tmp, 'bozuk.tar.gz'),
        MOLVIEW_ML_MODEL_DIR: modelDir,
      },
    });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('bölüm görünür, durum "kurulu değil" ve indirme boyutu yazar', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await settingsTab(win, 'motor');
    assert.equal(await win.locator('#eng-settings').isVisible(), true);
    await win.waitForFunction(() => /Kurulu değil/.test(document.querySelector('#eng-status').textContent));
    assert.match(await statusText(win), /Kurulu değil\. İndirme \d+ MB/);
    assert.match(await win.locator('#eng-summary-state').innerText(), /Kurulu değil/);
    assert.equal(await win.locator('#eng-install').isVisible(), true);
    assert.equal(await win.locator('#eng-remove').isVisible(), false);
    // Kaynak notu bu bilgisayarın çekirdek sayısını söyler
    assert.match(await win.locator('#eng-res-note').innerText(), /çekirdek/);
  });

  it('Kur: indirir, doğrular, açar, sınar ve hazır olur', async () => {
    const { win } = ctx;
    await win.click('#eng-install');
    await toast(win, /Hesap motorları kuruldu ve sınandı/);
    await win.waitForFunction(() => /Hazır\./.test(document.querySelector('#eng-status').textContent));
    assert.match(await statusText(win), /Paket sürümü 1/);
    assert.equal(await win.locator('#eng-install').isVisible(), false);
    assert.equal(await win.locator('#eng-remove').isVisible(), true);
    assert.equal(await win.locator('#eng-progress').isVisible(), false);
    const info = JSON.parse(fs.readFileSync(path.join(enginesDir, '1', READY), 'utf8'));
    assert.equal(info.sha256, sha(pack));
    const st = await win.evaluate(() => window.desktop.engines.status());
    assert.equal(st.state, 'ready');
    assert.ok(st.resources.threads >= 1 && st.resources.memMB >= 1000);
  });

  it('Kaldır onay ister; onaylanınca paket silinir', async () => {
    const { win } = ctx;
    await win.click('#eng-remove');
    assert.equal(await win.locator('#eng-confirm').isVisible(), true);
    await win.click('#eng-remove-no');
    assert.equal(await win.locator('#eng-confirm').isVisible(), false);
    assert.ok(fs.existsSync(path.join(enginesDir, '1')));
    await win.click('#eng-remove');
    await win.click('#eng-remove-yes');
    await toast(win, /Hesap motorları kaldırıldı/);
    await win.waitForFunction(() => /Kurulu değil/.test(document.querySelector('#eng-status').textContent));
    assert.ok(!fs.existsSync(path.join(enginesDir, '1')));
  });

  it('bozuk paket dosyası reddedilir, neden yazılır', async () => {
    const { win } = ctx;
    await win.click('#eng-file');
    await toast(win, /doğrulama tutmadı/);
    await win.waitForFunction(() => /Son kurulum başarısız/.test(document.querySelector('#eng-status').textContent));
    const st = await win.evaluate(() => window.desktop.engines.status());
    assert.equal(st.state, 'none');
    assert.equal(st.error.code, 'E_PACKFILE');
  });

  it('kaynak ayarları kaydedilir ve geri yüklenir', async () => {
    const { win } = ctx;
    await win.fill('#eng-threads', '3');
    await win.fill('#eng-mem', '2,5');
    await win.selectOption('[name="qmJobs"]', '2');
    await win.click('#settings-save');
    await toast(win, /Ayarlar kaydedildi/);
    const saved = JSON.parse(fs.readFileSync(path.join(userData, 'settings.json'), 'utf8'));
    assert.equal(saved.qmThreads, 3);
    assert.equal(saved.qmMemMB, 2560);
    assert.equal(saved.qmJobs, 2);
    assert.equal(saved.qmTempDir, '');
    await win.click('#open-settings');
    await settingsTab(win, 'motor');
    assert.equal(await win.inputValue('#eng-threads'), '3');
    assert.equal(await win.inputValue('#eng-mem'), '2,5');
    assert.equal(await win.inputValue('[name="qmJobs"]'), '2');
    const st = await win.evaluate(() => window.desktop.engines.status());
    assert.equal(st.resources.threads, Math.min(3, st.defaults.cores));
    assert.equal(st.resources.memMB, Math.min(2560, st.defaults.totalMB));
    assert.equal(st.resources.jobs, 2);
    await win.click('#settings-cancel');
  });

  it('öğrenmeli kuvvet alanı modeli seçilir, kaydedilir ve durum bildirir', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await settingsTab(win, 'motor');
    assert.equal(await win.inputValue('#eng-ml-path'), '', 'başlangıçta model seçili değil');
    let st = await win.evaluate(() => window.desktop.engines.status());
    assert.equal(st.mlModel.selected, false);
    await win.click('#eng-ml-choose');
    await toast(win, /Model seçildi/);
    assert.equal(await win.inputValue('#eng-ml-path'), modelDir);
    await win.click('#settings-save');
    await toast(win, /Ayarlar kaydedildi/);
    const saved = JSON.parse(fs.readFileSync(path.join(userData, 'settings.json'), 'utf8'));
    assert.equal(saved.qmMlModel, modelDir);
    assert.equal(saved.qmMlModelName, 'Deneme modeli');
    assert.equal(saved.qmMlBackend, 'onnx');
    // Ayarlar yeniden açılınca yol görünür, durum seçili der; yol yalnız ana süreçte tutulur
    await win.click('#open-settings');
    await settingsTab(win, 'motor');
    assert.equal(await win.inputValue('#eng-ml-path'), modelDir);
    st = await win.evaluate(() => window.desktop.engines.status());
    assert.deepEqual({ selected: st.mlModel.selected, exists: st.mlModel.exists, name: st.mlModel.name, backend: st.mlModel.backend },
      { selected: true, exists: true, name: 'Deneme modeli', backend: 'onnx' });
    // Temizlenince ayar da boşalır
    await win.click('#eng-ml-clear');
    await win.click('#settings-save');
    await toast(win, /Ayarlar kaydedildi/);
    const after = JSON.parse(fs.readFileSync(path.join(userData, 'settings.json'), 'utf8'));
    assert.equal(after.qmMlModel, '');
    assert.equal(after.qmMlBackend, 'auto');
  });

  it('konsolda hata yok', () => {
    assert.deepEqual(ctx.errors, []);
  });
});
