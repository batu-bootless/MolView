'use strict';
/*
 * Mol internetli kip (sahte bulut model kataloğuyla, tests/mock-online.js):
 *   model kurulu değilken kurulumdan "İnternetli kipe geç" → ayarlarda İnternetli seçimi → geçersiz anahtar reddedilir →
 *   geçerli anahtar doğrulanıp şifreli kaydedilir → durum "Hazır · internetli" → sohbet akışı → yerel araç (açık yapı)
 *   sonucu hizmete gider → anahtar silinince internetli kip kapanır.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle } = require('./harness');
const mock = require('../mock-online');

const KEY = 'nvapi-e2e-deneme-anahtar';
const keep = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-online-e2e-'));

const ask = async (win, text) => {
  const before = await win.evaluate(() => document.querySelectorAll('#as-msgs .as-msg.bot').length);
  await win.fill('#as-input', text);
  await win.press('#as-input', 'Enter');
  await win.waitForFunction((n) => {
    const bots = document.querySelectorAll('#as-msgs .as-msg.bot');
    return bots.length > n && bots[bots.length - 1].querySelector('.as-msg-actions, .as-error');
  }, before, { timeout: 60000 });
  return win.evaluate(() => { const b = [...document.querySelectorAll('#as-msgs .as-msg.bot')].pop(); return { text: b.querySelector('.as-text').textContent, all: b.textContent }; });
};

describe('Mol internetli kip', { timeout: 300000 }, () => {
  let ctx;
  let srv;
  const userData = path.join(keep, 'user');
  before(async () => {
    srv = await mock.start({ key: KEY });
    process.env.MOLVIEW_AI_ONLINE_URL = srv.url;
    fs.mkdirSync(userData, { recursive: true });
    ctx = await launch({ offline: false, userData });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    if (srv) await srv.close();
    delete process.env.MOLVIEW_AI_ONLINE_URL;
    fs.rmSync(keep, { recursive: true, force: true });
  });

  it('model yokken kurulumdan internetli kipe geçilir; geçersiz anahtar reddedilir, geçerlisi şifreli kaydedilir', async () => {
    const { win } = ctx;
    await win.click('#agent-fab');
    await win.waitForSelector('#as-setup:not([hidden]) [data-act="online"]');
    await win.click('#as-setup [data-act="online"]');
    await win.waitForSelector('#as-settings-view:not([hidden]) input[name="as-backend"][value="internet"]');
    assert.ok(await win.evaluate(() => document.querySelector('#as-online').hidden), 'İnternetsiz seçiliyken anahtar alanı gizli');
    await win.check('input[name="as-backend"][value="internet"]');
    await win.waitForSelector('#as-online:not([hidden]) #as-key');
    const s1 = JSON.parse(fs.readFileSync(path.join(userData, 'settings.json'), 'utf8'));
    assert.equal(s1.aiBackend, 'internet');
    assert.match(await win.textContent('#as-online'), /sunucularına gönderilir/);
    assert.ok(!/NVIDIA|nvidia/.test(await win.textContent('#assistant')), 'arayüzde marka adı yok');

    await win.fill('#as-key', 'gecersiz');
    await win.click('#as-key-save');
    await win.waitForFunction(() => /geçersiz/.test(document.querySelector('#as-key-note').textContent));
    assert.ok(!fs.existsSync(path.join(userData, 'mol-anahtar.bin')));

    await win.fill('#as-key', KEY);
    await win.click('#as-key-save');
    await win.waitForFunction(() => /doğrulandı/.test(document.querySelector('#as-key-note').textContent), null, { timeout: 30000 });
    const bin = fs.readFileSync(path.join(userData, 'mol-anahtar.bin'));
    assert.ok(!bin.toString('latin1').includes(KEY), 'anahtar düz metin olarak yazılmaz');
    assert.ok(!fs.readFileSync(path.join(userData, 'settings.json'), 'utf8').includes(KEY), 'anahtar ayarlar dosyasında yok');
    assert.equal(await win.getAttribute('#as-status', 'data-state'), 'online');
    assert.equal(await win.textContent('#as-status'), 'Hazır · internetli');
    assert.equal(await win.inputValue('#as-key'), '', 'kayıttan sonra alan temizlenir');
  });

  it('sohbet internetli kipte akar; hız satırı "internetli"; yerel araç sonucu hizmete gider', async () => {
    const { win } = ctx;
    await win.click('#as-settings-done');
    await win.waitForSelector('#as-chat:not([hidden])');
    assert.match(await win.textContent('.as-foot'), /internetli kipte/);
    const r1 = await ask(win, 'merhaba');
    assert.equal(r1.text.trim(), 'Merhaba, ben Mol.');
    assert.match(r1.all, /belirteç\/sn · internetli/);

    const n = srv.state.requests.length;
    const r2 = await ask(win, 'bu yapı nedir?');
    assert.match(r2.text, /Açık yapı: /);
    assert.equal(await win.evaluate(() => [...document.querySelectorAll('#as-msgs .as-msg.bot')].pop().querySelectorAll('.as-chip').length), 1, 'araç çipi');
    const toolMsg = srv.state.requests[srv.state.requests.length - 1].body.messages.pop();
    assert.equal(toolMsg.role, 'tool');
    assert.match(toolMsg.content, /Kafein|caffeine/i, 'açık yapı bilgisi araç sonucu olarak gönderildi');
    assert.equal(srv.state.requests.length - n, 2, 'araç turu: iki istek');
    // Önceki tur geçmiş olarak gider; bağlam satırı kullanıcı iletisinde
    const msgs = srv.state.requests[n].body.messages;
    assert.deepEqual(msgs.slice(1, 3).map((m) => m.role), ['user', 'assistant']);
    assert.match(msgs[msgs.length - 1].content, /^\[Bağlam: /);
  });

  it('anahtar silinince internetli kip kapanır', async () => {
    const { win } = ctx;
    await win.click('#as-settings');
    await win.waitForSelector('#as-key-del');
    await win.click('#as-key-del');
    await win.waitForFunction(() => document.querySelector('#as-status').dataset.state !== 'online');
    assert.ok(!fs.existsSync(path.join(userData, 'mol-anahtar.bin')));
    assert.equal(await win.locator('#as-key-del').count(), 0);
  });
});
