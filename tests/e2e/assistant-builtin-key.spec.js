'use strict';
/*
 * Uygulamayla gelen hazır anahtar (sahte hizmetle): model kurulu değilken kurulumdaki "İnternetli kipe geç"
 * tek tıkla sohbeti açar, anahtar istenmez → ayarlarda "hazır anahtar" yazar, silme düğmesi yok →
 * kullanıcı kendi anahtarını girer ve o kullanılır → "Hazır anahtara dön" ile hazır anahtar yeniden kullanılır.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle } = require('./harness');
const mock = require('../mock-online');

const BUILTIN = 'nvapi-hazir-deneme';
const OWN = 'nvapi-kendi-deneme';
const keep = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-builtin-e2e-'));

const ask = async (win, text) => {
  const before = await win.evaluate(() => document.querySelectorAll('#as-msgs .as-msg.bot').length);
  await win.fill('#as-input', text);
  await win.press('#as-input', 'Enter');
  await win.waitForFunction((n) => {
    const bots = document.querySelectorAll('#as-msgs .as-msg.bot');
    return bots.length > n && bots[bots.length - 1].querySelector('.as-msg-actions, .as-error');
  }, before, { timeout: 60000 });
  return win.evaluate(() => [...document.querySelectorAll('#as-msgs .as-msg.bot')].pop().querySelector('.as-text').textContent);
};

describe('Mol hazır anahtar', { timeout: 300000 }, () => {
  let ctx;
  let srv;
  const userData = path.join(keep, 'user');
  before(async () => {
    srv = await mock.start({ key: [BUILTIN, OWN] });
    process.env.MOLVIEW_AI_ONLINE_URL = srv.url;
    process.env.MOLVIEW_AI_DEFAULT_KEY = BUILTIN;
    fs.mkdirSync(userData, { recursive: true });
    ctx = await launch({ offline: false, userData });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    if (srv) await srv.close();
    delete process.env.MOLVIEW_AI_ONLINE_URL;
    delete process.env.MOLVIEW_AI_DEFAULT_KEY;
    fs.rmSync(keep, { recursive: true, force: true });
  });

  it('kurulumdan tek tıkla internetli sohbet; hazır anahtar kullanılır', async () => {
    const { win } = ctx;
    await win.click('#agent-fab');
    await win.waitForSelector('#as-setup:not([hidden]) [data-act="online"]');
    assert.match(await win.textContent('.as-online-hint'), /ek ayar gerekmez/);
    await win.click('#as-setup [data-act="online"]');
    await win.waitForSelector('#as-chat:not([hidden])');
    await win.waitForFunction(() => document.querySelector('#as-status').dataset.state === 'online');
    assert.equal(JSON.parse(fs.readFileSync(path.join(userData, 'settings.json'), 'utf8')).aiBackend, 'internet');
    assert.equal((await ask(win, 'merhaba')).trim(), 'Merhaba, ben Mol.');
    assert.equal(srv.state.requests[srv.state.requests.length - 1].auth, `Bearer ${BUILTIN}`);
    assert.ok(!fs.existsSync(path.join(userData, 'mol-anahtar.bin')), 'hazır anahtar diske yazılmaz');
  });

  it('kendi anahtarı girilince o kullanılır; "Hazır anahtara dön" ile hazır anahtar geri gelir', async () => {
    const { win } = ctx;
    await win.click('#as-settings');
    await win.waitForSelector('#as-settings-view:not([hidden]) #as-online:not([hidden])');
    assert.match(await win.textContent('#as-key-note'), /hazır anahtar kullanılıyor/);
    assert.equal(await win.locator('#as-key-del').count(), 0, 'hazır anahtar silinemez');

    await win.fill('#as-key', OWN);
    await win.click('#as-key-save');
    await win.waitForFunction(() => /doğrulandı/.test(document.querySelector('#as-key-note').textContent), null, { timeout: 30000 });
    assert.equal(await win.textContent('#as-key-del'), 'Hazır anahtara dön');
    await win.click('#as-settings-done');
    await win.waitForSelector('#as-chat:not([hidden])');
    await ask(win, 'merhaba');
    assert.equal(srv.state.requests[srv.state.requests.length - 1].auth, `Bearer ${OWN}`);

    await win.click('#as-settings');
    await win.waitForSelector('#as-key-del');
    await win.click('#as-key-del');
    await win.waitForFunction(() => /hazır anahtar kullanılıyor/.test(document.querySelector('#as-key-note').textContent));
    assert.equal(await win.getAttribute('#as-status', 'data-state'), 'online', 'internetli kip açık kalır');
    await win.click('#as-settings-done');
    await win.waitForSelector('#as-chat:not([hidden])');
    await ask(win, 'merhaba');
    assert.equal(srv.state.requests[srv.state.requests.length - 1].auth, `Bearer ${BUILTIN}`);
  });
});
