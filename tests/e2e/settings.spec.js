'use strict';
/*
 * Ayarlar (yeniden başlatınca korunur), çevrimiçi kaynak anahtarı, İngilizce arayüz, lisanslar
 * penceresi ve hata günlüğü. Aynı kullanıcı veri klasörüyle iki kez başlatılır.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle, search, settingsTab } = require('./harness');

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-ayarlar-'));
const send = (app, action) => app.evaluate(({ BrowserWindow }, a) => BrowserWindow.getAllWindows()[0].webContents.send('menu', a), action);

describe('Ayarlar, dil, lisanslar, günlük', { timeout: 600000 }, () => {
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

  it('ayarlar kaydedilir (settings.json)', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="smallRep"]', 'stick');
    await win.selectOption('[name="background"]', '#000000');
    await win.uncheck('[name="showH"]');
    await settingsTab(win, 'calisma'); // açılış ve veri bölümü
    await win.fill('[name="startup"]', 'aspirin');
    await win.uncheck('[name="restoreTabs"]'); // sekmeler geri gelmeyince açılış molekülü yüklenir
    await win.uncheck('[name="online"]');
    await win.click('#settings-save');
    await win.waitForFunction(() => /Ayarlar kaydedildi/.test(document.querySelector('#toast').textContent));
    const saved = JSON.parse(fs.readFileSync(path.join(userData, 'settings.json'), 'utf8'));
    assert.equal(saved.smallRep, 'stick');
    assert.equal(saved.background, '#000000');
    assert.equal(saved.startup, 'aspirin');
    assert.equal(saved.showH, false);
    assert.equal(saved.online, false);
  });

  it('yeniden başlatınca: açılış molekülü, varsayılan gösterim, arka plan, hidrojenler', async () => {
    await ctx.app.close();
    ctx = await launch({ offline: true, userData });
    const { win } = ctx;
    await waitForTitle(win, 'Aspirin');
    await idle(win);
    const st = await win.evaluate(() => window.M3D.viewer.state);
    assert.equal(st.rep, 'stick');
    assert.equal(st.bg, '#000000');
    assert.equal(st.showH, false);
  });

  it('çevrimiçi kaynaklar kapalıyken anlaşılır ileti', async () => {
    const { win } = ctx;
    await search(win, 'qwertyzzmolekul');
    await win.waitForFunction(() => /Ayarlar'da kapalı/.test(document.querySelector('#toast').textContent), null, { timeout: 30000 });
  });

  it('hata günlüğü: arayüzdeki yakalanmamış hata günlük dosyasına yazılır', async () => {
    const { win } = ctx;
    await win.evaluate(() => setTimeout(() => {
      throw new Error('MolView deneme hatası 4711');
    }, 0));
    const file = path.join(userData, 'logs', 'main.log');
    let text = '';
    for (let i = 0; i < 50 && !/deneme hatası 4711/.test(text); i++) {
      await new Promise((r) => setTimeout(r, 200));
      text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    }
    assert.match(text, /\[arayüz\] .*deneme hatası 4711/);
    assert.match(text, /MolView .* başladı/);
    ctx.errors = ctx.errors.filter((e) => !/deneme hatası 4711/.test(e));
  });

  it('lisanslar penceresi: veri kaynakları ve bileşenler', async () => {
    const { app, win } = ctx;
    await send(app, 'licenses');
    await win.waitForSelector('#licenses-dialog[open] #lic-body h3');
    const text = await win.textContent('#lic-body');
    assert.match(text, /PubChem/);
    assert.match(text, /RCSB/);
    if (fs.existsSync(path.join(__dirname, '../../vendor/licenses.json'))) {
      const n = await win.$$eval('#lic-body li details', (d) => d.length);
      assert.ok(n > 50, `bileşen: ${n}`);
      assert.match(text, /3dmol/i);
      assert.match(text, /rdkit/i);
    }
    await win.click('#lic-close');
  });

  it('İngilizce arayüz: metinler, sayı biçimi, kütüphane adları ve menü', async () => {
    const { app } = ctx;
    let { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.selectOption('[name="background"]', '#ffffff');
    await settingsTab(win, 'calisma');
    await win.check('[name="online"]');
    await win.click('#settings-save');
    // Arayüz yeniden yüklenir
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    win = ctx.win;
    await waitForTitle(win, 'Aspirin');
    await idle(win);
    assert.equal((await win.textContent('[data-tab="library"]')).trim(), 'Library');
    assert.equal((await win.textContent('[data-tab="search"]')).trim(), 'Structure search');
    assert.match(await win.textContent('#info'), /Molar mass\s*180\.16/);
    assert.equal(await win.getAttribute('#search-input', 'placeholder'), 'Molecule name, SMILES or protein code (e.g. caffeine, CCO, 4HHB)');
    const cats = await win.$$eval('.lib-cat > summary', (s) => s.map((x) => x.firstChild.textContent.trim()));
    assert.ok(cats.includes('Organic Chemistry') && cats.includes('Biochemistry'), cats.join(', '));
    // Kütüphane öğeleri İngilizce adla
    await win.fill('#library-filter', 'caffeine');
    await win.waitForSelector('#lib-results .lib-item');
    const names = await win.$$eval('#lib-results .lib-name', (n) => n.map((x) => x.textContent));
    assert.ok(names.includes('Caffeine'), names.join(', '));
    const menu = await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.map((i) => i.label));
    assert.ok(menu.includes('File') && menu.includes('Help'), menu.join(', '));
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
