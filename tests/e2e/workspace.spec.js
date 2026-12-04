'use strict';
/*
 * Çalışma Alanı yöneticisi (masaüstü dosya sistemi):
 *   boş durum → Yeni proje (dossier + kaydet) → kartta önizleme/rozet → arama/süzme →
 *   dossier düzenle (durum değişir) → başka yapıdan projeyi aç (yapı + bağ geri gelir) →
 *   Ctrl+S bağlı projeyi doğrudan çalışma alanına yazar (OS penceresi açılmaz) →
 *   uygulamayı yeniden başlatınca kayıt durur (kalıcılık) → sil (onaylı) → boş.
 * Çalışma klasörü testlerde userData/workspace altındadır (izole geçici klasör).
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle, search } = require('./harness');

const keep = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-ws-e2e-'));
const projectsDir = path.join(keep, 'workspace', 'projects');

async function openManager(win) {
  const open = await win.evaluate(() => !!(document.querySelector('#workspace-dialog') || {}).open);
  if (!open) await win.click('#open-workspace');
  await win.waitForSelector('#workspace-dialog[open]', { timeout: 30000 });
}
const toastText = (win) => win.evaluate(() => document.querySelector('#toast').textContent);
async function waitToast(win, re, timeout = 30000) {
  await win.waitForFunction((r) => new RegExp(r).test(document.querySelector('#toast').textContent), re.source, { timeout });
}

describe('Çalışma Alanı yöneticisi', { timeout: 600000 }, () => {
  let ctx;
  let savedId;
  before(async () => {
    ctx = await launch({ offline: true, userData: keep });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => {
    if (ctx) await ctx.app.close().catch(() => {});
    fs.rmSync(keep, { recursive: true, force: true });
  });

  it('masaüstünde "Çalışma Alanı" düğmesi görünür ve yönetici boş açılır', async () => {
    const { win } = ctx;
    assert.equal(await win.isVisible('#open-workspace'), true);
    await openManager(win);
    assert.equal(await win.isVisible('#ws-empty'), true);
    assert.equal(await win.evaluate(() => document.querySelectorAll('#ws-grid .ws-card').length), 0);
  });

  it('Yeni proje: molekül yükle → dossier doldur → çalışma alanına kaydedilir', async () => {
    const { win } = ctx;
    // Önce bir yapı yükle (yönetici açıkken arka plandaki uygulamaya)
    await win.evaluate(() => document.querySelector('#workspace-dialog').close());
    await search(win, 'aspirin');
    await waitForTitle(win, 'Aspirin');
    await idle(win);
    await openManager(win);

    await win.click('#ws-new');
    await win.waitForSelector('#dossier-dialog[open]', { timeout: 15000 });
    await win.fill('#dossier-name', 'Aspirin dosyası');
    await win.fill('#dossier-substance', 'Asetilsalisilik asit');
    await win.fill('#dossier-cas', '50-78-2');
    await win.fill('#dossier-code', 'INT-001');
    await win.fill('#dossier-owner', 'Dr. Yılmaz');
    await win.selectOption('#dossier-status', 'incelemede');
    await win.fill('#dossier-tags', 'ağrı kesici, QC');
    await win.fill('#dossier-description', 'Referans numune.');
    await win.click('#dossier-save');
    await waitToast(win, /çalışma alanına kaydedildi/);

    // Kart belirir; rozet ve alt veri doğru
    await win.waitForSelector('#ws-grid .ws-card', { timeout: 15000 });
    assert.equal(await win.textContent('.ws-card .ws-name'), 'Aspirin dosyası');
    assert.match(await win.textContent('.ws-card .ws-badge'), /İncelemede/);
    assert.match(await win.textContent('.ws-card .ws-sub'), /Asetilsalisilik asit · CAS 50-78-2/);

    // Proje artık çalışma alanına bağlı (id atandı) ve diskte dosya + önizleme var
    savedId = await win.evaluate(() => window.M3D.project.state.id);
    assert.ok(/^[0-9a-f-]{36}$/.test(savedId), `geçerli kimlik: ${savedId}`);
    assert.ok(fs.existsSync(path.join(projectsDir, `${savedId}.molview`)), 'proje dosyası yazıldı');
    assert.ok(fs.existsSync(path.join(projectsDir, `${savedId}.png`)), 'önizleme yazıldı');
  });

  it('kart önizlemesi (thumbnail) yüklenir', async () => {
    const { win } = ctx;
    await win.waitForFunction(() => {
      const img = document.querySelector('.ws-card .ws-thumb img');
      return img && !img.hidden && img.getAttribute('src') && img.src.startsWith('data:image/png');
    }, null, { timeout: 20000 });
  });

  it('arama ve durum süzgeci kartları süzer', async () => {
    const { win } = ctx;
    await win.fill('#ws-search', '50-78');
    assert.equal(await win.evaluate(() => document.querySelectorAll('#ws-grid .ws-card').length), 1);
    await win.fill('#ws-search', 'bulunmayan-sorgu');
    await win.waitForSelector('#ws-grid .ws-none', { timeout: 10000 });
    await win.fill('#ws-search', '');
    await win.selectOption('#ws-filter', 'onaylandı');
    await win.waitForSelector('#ws-grid .ws-none', { timeout: 10000 }); // henüz taslak/incelemede
    await win.selectOption('#ws-filter', '');
    await win.waitForSelector('#ws-grid .ws-card', { timeout: 10000 });
  });

  it('dossier düzenle: durum "onaylandı" olur ve diske yazılır', async () => {
    const { win } = ctx;
    await win.click('.ws-card [data-act="dossier"]');
    await win.waitForSelector('#dossier-dialog[open]', { timeout: 15000 });
    assert.equal(await win.inputValue('#dossier-cas'), '50-78-2'); // mevcut değerler yüklendi
    await win.selectOption('#dossier-status', 'onaylandı');
    await win.click('#dossier-save');
    await waitToast(win, /güncellendi/);
    await win.waitForFunction(() => /Onaylandı/.test(document.querySelector('.ws-card .ws-badge')?.textContent || ''), null, { timeout: 10000 });
    const onDisk = JSON.parse(fs.readFileSync(path.join(projectsDir, `${savedId}.molview`), 'utf8'));
    assert.equal(onDisk.meta.status, 'onaylandı');
    assert.equal(onDisk.name, 'Aspirin dosyası');
  });

  it('başka yapı yüklüyken projeyi Aç: yapı ve çalışma alanı bağı geri gelir', async () => {
    const { win } = ctx;
    await win.evaluate(() => document.querySelector('#workspace-dialog').close());
    await search(win, 'kafein'); // farklı bir molekül göster
    await waitForTitle(win, 'Kafein');
    await idle(win);
    await openManager(win);
    await win.click('.ws-card [data-act="open"]');
    await win.waitForFunction(() => !document.querySelector('#workspace-dialog').open, null, { timeout: 15000 });
    await waitForTitle(win, 'Aspirin'); // kaydedilen yapı geri geldi
    assert.equal(await win.evaluate(() => window.M3D.project.state.id), savedId); // çalışma alanı bağı yeniden kuruldu
  });

  it('Ctrl+S bağlı projeyi doğrudan çalışma alanına yazar (OS penceresi açılmaz)', async () => {
    const { app, win } = ctx;
    // OS kaydetme penceresi çağrılırsa test düşsün: çağrıldığında işaretle
    await app.evaluate(({ dialog }) => {
      global.__wsSaveShown = false;
      const orig = dialog.showSaveDialog;
      dialog.showSaveDialog = async (...a) => { global.__wsSaveShown = true; return orig ? { canceled: true } : { canceled: true }; };
    });
    await win.click('[data-rep="stick"]'); // değişiklik → kirli
    await win.waitForFunction(() => /•/.test(document.title), null, { timeout: 8000 });
    const before = fs.statSync(path.join(projectsDir, `${savedId}.molview`)).mtimeMs;
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu', 'save-project'));
    await waitToast(win, /Proje kaydedildi/);
    await win.waitForFunction(() => !/•/.test(document.title), null, { timeout: 8000 });
    assert.equal(await app.evaluate(() => global.__wsSaveShown), false, 'OS kaydetme penceresi açılmamalı');
    const after = fs.statSync(path.join(projectsDir, `${savedId}.molview`)).mtimeMs;
    assert.ok(after >= before, 'proje dosyası güncellendi');
    const onDisk = JSON.parse(fs.readFileSync(path.join(projectsDir, `${savedId}.molview`), 'utf8'));
    assert.equal(onDisk.view.state.rep, 'stick');
  });

  it('uygulama yeniden başlatılınca kayıt durur (kalıcılık)', async () => {
    await ctx.app.close();
    ctx = await launch({ offline: true, userData: keep });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await openManager(ctx.win); // boş değilse açılışta kendiliğinden de açılabilir
    await ctx.win.waitForSelector('#ws-grid .ws-card', { timeout: 15000 });
    assert.equal(await ctx.win.textContent('.ws-card .ws-name'), 'Aspirin dosyası');
    assert.match(await ctx.win.textContent('.ws-card .ws-badge'), /Onaylandı/);
  });

  it('sil (onaylı): kart ve dosyalar kalkar, boş duruma dönülür', async () => {
    const { win } = ctx;
    await win.click('.ws-card [data-act="delete"]');
    await win.waitForSelector('.ws-card .ws-confirm:not([hidden])', { timeout: 10000 });
    await win.click('.ws-card [data-act="delete-yes"]');
    await waitToast(win, /Proje silindi/);
    await win.waitForSelector('#ws-empty:not([hidden])', { timeout: 15000 });
    assert.equal(await win.evaluate(() => document.querySelectorAll('#ws-grid .ws-card').length), 0);
    assert.equal(fs.existsSync(path.join(projectsDir, `${savedId}.molview`)), false, 'proje dosyası silindi');
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
