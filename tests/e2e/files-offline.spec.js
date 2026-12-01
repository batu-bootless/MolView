'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle, search } = require('./harness');
const { packRecord } = require('../helpers/data');

describe('Dosya açma ve internetsiz çalışma', { timeout: 240000 }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-test-'));
  after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  it('komut satırından verilen .pdb dosyası açılır (dosya ilişkilendirme yolu)', async () => {
    const file = path.join(tmp, 'krambin.pdb');
    fs.writeFileSync(file, packRecord('pdb:1CRN').data);
    const ctx = await launch({ args: [file] });
    try {
      await waitForTitle(ctx.win, 'krambin.pdb');
      assert.match(await ctx.win.textContent('#info .eyebrow'), /Yerel dosya/);
      assert.deepEqual(ctx.errors, []);
    } finally {
      await ctx.app.close();
    }
  });

  it('internet yokken kütüphane molekülleri açılır, bilinmeyen arama anlaşılır hata verir', async () => {
    const ctx = await launch({ offline: true });
    try {
      const { win } = ctx;
      await waitForTitle(win, 'Kafein');
      await search(win, 'vanilin');
      await waitForTitle(win, 'Vanil');
      await idle(win);
      assert.match(await win.textContent('#info .eyebrow'), /çevrimdışı kopya/);
      await search(win, 'qwertyzzmolekul');
      await win.waitForSelector('#toast:not([hidden])', { timeout: 60000 });
      const msg = await win.textContent('#toast');
      assert.match(msg, /bulunamadı|ulaşılamadı|erişilemiyor/i, msg);
    } finally {
      await ctx.app.close();
    }
  });
});
