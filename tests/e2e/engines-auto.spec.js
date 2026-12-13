'use strict';
/*
 * Uygulamayla gelen motor paketi: ilk açılışta kendiliğinden doğrulanır, açılır, sınanır ve hazır olur;
 * kurulum sürerken Hesap ekranı "hazırlanıyor" der. Sahte paket + sahte sürücü ile.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle } = require('./harness');
const { fakePack, sha, DRIVER } = require('../helpers/fake-pack');
const { platformKey, READY } = require('../../electron/engines/manager');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-motor-oto-'));
const userData = path.join(tmp, 'userdata');
const enginesDir = path.join(tmp, 'engines');
const pack = fakePack('ok');
fs.mkdirSync(userData, { recursive: true });
fs.writeFileSync(path.join(tmp, 'gelen.tar.gz'), pack);
fs.writeFileSync(path.join(tmp, 'driver.js'), DRIVER);
fs.writeFileSync(path.join(tmp, 'manifest.json'), JSON.stringify({
  packVersion: 1, minPack: 1, driver: 1,
  assets: { [platformKey()]: { file: 'molview-motor-1-test.tar.gz', url: 'yok.tar.gz', sha256: sha(pack), size: pack.length, unpacked: 8192 } },
}));

describe('Uygulamayla gelen hesap motoru', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({
      offline: true,
      userData,
      env: {
        MOLVIEW_ENGINES_DIR: enginesDir,
        MOLVIEW_ENGINES_MANIFEST: path.join(tmp, 'manifest.json'),
        MOLVIEW_ENGINES_FAKE_DRIVER: path.join(tmp, 'driver.js'),
        MOLVIEW_ENGINES_BUNDLED: path.join(tmp, 'gelen.tar.gz'),
        MOLVIEW_ENGINES_AUTO_DELAY: '200',
      },
    });
    await waitForTitle(ctx.win, 'Kafein');
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('ilk açılışta kendiliğinden kurulur; arşiv yerinde kalır', async () => {
    const { win } = ctx;
    await win.waitForFunction(async () => (await window.desktop.engines.status()).state === 'ready', null, { timeout: 120000, polling: 250 });
    const st = await win.evaluate(() => window.desktop.engines.status());
    assert.equal(st.bundled, true);
    assert.equal(st.installed.version, 1);
    const info = JSON.parse(fs.readFileSync(path.join(enginesDir, '1', READY), 'utf8'));
    assert.equal(info.sha256, sha(pack));
    assert.ok(fs.existsSync(path.join(tmp, 'gelen.tar.gz')));
    const mark = JSON.parse(fs.readFileSync(path.join(enginesDir, '.otomatik-kurulum.json'), 'utf8'));
    assert.equal(mark.failures, 0);
  });

  it('Hesap ekranı motoru hazır görür (kurulum uyarısı yok)', async () => {
    const { win } = ctx;
    await win.click('.view-switch [data-view="calc"]');
    await win.waitForFunction(() => {
      const n = document.querySelector('.calc-notice');
      return n && !/kurulu değil|hazırlanıyor/.test(n.hidden ? '' : n.textContent);
    }, null, { timeout: 30000 });
  });
});
