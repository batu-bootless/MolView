'use strict';
/*
 * Komut paleti (Ctrl+K) ve iki sütunlu ayarlar penceresinin bölümleri.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle, settingsTab } = require('./harness');

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-palet-'));

describe('Komut paleti ve ayar bölümleri', { timeout: 600000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, userData });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    fs.rmSync(userData, { recursive: true, force: true });
  });

  it('ayarlar penceresi bölümlere ayrılmıştır', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.waitForSelector('#settings-dialog[open]');
    // Açılışta görünüm bölümü seçili
    assert.equal(await win.locator('#st-page-gorunum').isVisible(), true);
    assert.equal(await win.locator('#st-page-calisma').isVisible(), false);
    assert.equal(await win.locator('#st-tab-gorunum').getAttribute('aria-selected'), 'true');
    for (const p of ['calisma', 'alan', 'sirket', 'gorunum']) {
      await settingsTab(win, p);
      assert.equal(await win.locator(`#st-page-${p}`).isVisible(), true, p);
      assert.equal(await win.locator('.st-pages .st-page:not([hidden])').count(), 1, `tek bölüm görünür: ${p}`);
    }
    await win.click('#settings-cancel');
    await win.waitForFunction(() => !document.querySelector('#settings-dialog[open]'));
  });

  it('komut paleti Ctrl+K ile açılır, arar ve komutu çalıştırır', async () => {
    const { win } = ctx;
    await win.keyboard.press('Control+k');
    await win.waitForSelector('.cmdk[open]');
    const hepsi = await win.locator('.cmdk-item').count();
    assert.ok(hepsi > 10, `palet komut listelemeli: ${hepsi}`);

    // Arama listeyi daraltır
    await win.keyboard.type('tablo');
    await win.waitForFunction(() => document.querySelectorAll('.cmdk-item').length > 0);
    const adlar = await win.locator('.cmdk-item .cmdk-name').allTextContents();
    assert.ok(adlar.length < hepsi, 'arama listeyi daraltmalı');
    assert.ok(adlar.some((t) => /tablo/i.test(t)), adlar.join(' | '));

    // Enter seçili komutu çalıştırır: tablo görünümü açılır
    await win.keyboard.press('Enter');
    await win.waitForFunction(() => !document.querySelector('.cmdk[open]'));
    await win.waitForTimeout(400);
  });

  it('palet Escape ile kapanır ve eşleşme yoksa bunu söyler', async () => {
    const { win } = ctx;
    await win.keyboard.press('Control+k');
    await win.waitForSelector('.cmdk[open]');
    await win.keyboard.type('zzzqqq');
    await win.waitForSelector('.cmdk-empty');
    assert.match(await win.locator('.cmdk-empty').textContent(), /Eşleşen komut yok/);
    await win.keyboard.press('Escape');
    await win.waitForFunction(() => !document.querySelector('.cmdk[open]'));
  });
});
