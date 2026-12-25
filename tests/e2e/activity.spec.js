'use strict';
/*
 * Araçlar arası bağlantı ve işlem geçmişi:
 *   üst çubukta Rapor/Protokol düğmeleri (Çalışma Alanı'nın yanında, açık/kapalı geçiş) →
 *   proje + rapor kaydı → Çalışma alanı › Raporlar sekmesinde rapor kartı, karttan rapora git →
 *   Protokoller sekmesi → Geçmiş sekmesinde etkinlik takvimi, sayılar, tür süzgeci, gün seçimi,
 *   olaya tıklayınca projeye git → kayıt dosyası çalışma klasöründe.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle, reportView, protocolView } = require('./harness');

const keep = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-activity-e2e-'));
const actDir = path.join(keep, 'workspace', '.molview-data', 'activity');

async function openManager(win, tab) {
  const open = await win.evaluate(() => !!(document.querySelector('#workspace-dialog') || {}).open);
  if (!open) await win.click('#open-workspace');
  await win.waitForSelector('#workspace-dialog[open]', { timeout: 30000 });
  if (tab) {
    await win.click(`[data-wstab="${tab}"]`);
    await win.waitForSelector(`#ws-pane-${tab}:not([hidden])`, { timeout: 10000 });
  }
}
const view = (win) => win.evaluate(() => document.querySelector('#stage').dataset.view);

describe('Araçlar arası bağlantı ve işlem geçmişi', { timeout: 600000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, userData: keep });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => {
    if (ctx) await ctx.app.close().catch(() => {});
    fs.rmSync(keep, { recursive: true, force: true });
  });

  it('Rapor ve Protokol, Çalışma Alanı menüsünde; ikinci basış önceki görünüme döner', async () => {
    const { win } = ctx;
    // Rapor, Protokol ve Dosya aç, Çalışma Alanı düğmesinin okundaki menüdedir
    assert.equal(await win.isVisible('#open-report'), false);
    await win.click('#open-docs');
    const order = await win.$$eval('#docs-menu [role="menuitem"]', (x) => x.map((e) => e.id));
    assert.deepEqual(order, ['open-report', 'open-protocol', 'open-file-btn']);
    await win.keyboard.press('Escape');
    assert.equal(await win.isVisible('#docs-menu'), false);
    assert.equal(await win.locator('.view-switch [data-view="report"]').count(), 0); // görünüm anahtarından çıkarıldı
    await protocolView(win);
    await win.waitForFunction(() => document.querySelector('#stage').dataset.view === 'protocol', null, { timeout: 15000 });
    assert.equal(await win.getAttribute('#open-protocol', 'aria-pressed'), 'true');
    await protocolView(win);
    await win.waitForFunction(() => document.querySelector('#stage').dataset.view === '3d', null, { timeout: 15000 });
    assert.equal(await win.getAttribute('#open-protocol', 'aria-pressed'), 'false');
    await reportView(win);
    await win.waitForFunction(() => document.querySelector('#stage').dataset.view === 'report', null, { timeout: 15000 });
    assert.equal(await win.getAttribute('#open-report', 'aria-pressed'), 'true');
    await reportView(win);
    await win.waitForFunction(() => document.querySelector('#stage').dataset.view === '3d', null, { timeout: 15000 });
  });

  it('kaydedilen projenin raporu Raporlar sekmesinde görünür ve karttan açılır', async () => {
    const { win } = ctx;
    const rec = await win.evaluate(async () => {
      const r = await window.M3D.Workspace.saveAuto();
      window.M3D.Report.upsert({ name: 'Saflık analizi', html: '<h1>Saflık analizi</h1><p>HPLC ile %99,2 saflık.</p>' });
      await window.M3D.Workspace.saveCurrent({ quiet: true });
      return r;
    });
    assert.ok(rec && rec.id);
    await openManager(win, 'reports');
    await win.waitForSelector('#wsr-grid .wsr-card', { timeout: 15000 });
    const card = win.locator('#wsr-grid .wsr-card').first();
    assert.match(await card.locator('.ws-name').textContent(), /Saflık analizi/);
    assert.match(await card.locator('.ws-path').textContent(), /Kafein/);
    assert.equal(await win.textContent('#ws-n-reports'), '1');
    // Süzgeç: onaylı rapor yok
    await win.selectOption('#wsr-filter', 'onaylandı');
    assert.equal(await win.locator('#wsr-grid .wsr-card').count(), 0);
    await win.selectOption('#wsr-filter', '');
    await win.locator('#wsr-grid .wsr-card [data-ract="open"].btn').first().click();
    await win.waitForFunction(() => !document.querySelector('#workspace-dialog').open, null, { timeout: 15000 });
    assert.equal(await view(win), 'report');
    await win.waitForFunction(() => window.M3D.Report.isEditing(), null, { timeout: 15000 });
  });

  it('Protokoller sekmesi hazır protokolleri ilerlemeleriyle listeler ve protokolü açar', async () => {
    const { win } = ctx;
    await openManager(win, 'protocols');
    await win.waitForSelector('#wsp-grid .wsp-card', { timeout: 15000 });
    const n = await win.locator('#wsp-grid .wsp-card').count();
    assert.ok(n > 0);
    assert.equal(await win.textContent('#ws-n-protocols'), String(n));
    await win.fill('#wsp-search', 'zzzz-yok');
    assert.equal(await win.locator('#wsp-grid .wsp-card').count(), 0);
    await win.fill('#wsp-search', '');
    await win.locator('#wsp-grid .wsp-card .btn[data-pact="open"]').first().click();
    await win.waitForFunction(() => document.querySelector('#stage').dataset.view === 'protocol', null, { timeout: 15000 });
    assert.equal(await win.evaluate(() => document.querySelector('#workspace-dialog').open), false);
  });

  it('Geçmiş: etkinlik takvimi, bugünün sayısı, tür süzgeci, gün seçimi ve olaydan projeye geçiş', async () => {
    const { win } = ctx;
    await openManager(win, 'history');
    await win.waitForSelector('#wsh-cal .wsh-cells button.wsh-cell', { timeout: 15000 });
    await win.waitForSelector('#wsh-list .wsh-item', { timeout: 15000 });
    const today = await win.evaluate(() => window.M3D.Activity.dayKey(new Date()));
    const cell = win.locator(`#wsh-cal .wsh-cell[data-day="${today}"]`);
    assert.ok(Number(await cell.getAttribute('data-n')) >= 3);
    assert.match(await cell.getAttribute('class'), /\bl[1-4]\b/);
    const days = await win.locator('#wsh-cal .wsh-cells button.wsh-cell').count();
    assert.ok(days >= 1 && days <= 366);
    assert.match(await win.textContent('#wsh-total'), new RegExp(`${new Date().getFullYear()} yılında \\d+ işlem`));
    assert.equal(await win.locator('#wsh-stats .wsh-stat').count(), 4);
    const text = await win.textContent('#wsh-list');
    for (const s of ['Proje oluşturuldu', 'Belge raporlara eklendi', 'Saflık analizi', 'Bugün']) assert.ok(text.includes(s), s);

    // Tür süzgeci: yalnız raporlar
    await win.click('[data-hf="reports"]');
    await win.waitForFunction(() => [...document.querySelectorAll('#wsh-list .wsh-ico')].every((i) => /t-(report|safety)/.test(i.className)), null, { timeout: 10000 });
    assert.ok(await win.locator('#wsh-list .wsh-item').count() >= 1);
    await win.click('[data-hf=""]');

    // Gün seçimi: o günün işlemleri, temizle
    await cell.click();
    await win.waitForSelector('#wsh-day:not([hidden])', { timeout: 10000 });
    assert.match(await cell.getAttribute('class'), /is-sel/);
    await win.click('[data-hday-clear]');
    await win.waitForSelector('#wsh-day[hidden]', { state: 'attached', timeout: 10000 });

    // Arama
    await win.fill('#wsh-search', 'Saflık');
    await win.waitForFunction(() => [...document.querySelectorAll('#wsh-list .wsh-title')].every((t) => /Saflık/.test(t.textContent)), null, { timeout: 10000 });
    await win.fill('#wsh-search', '');

    // Proje olayına tıkla → proje açılır, pencere kapanır
    await win.click('[data-hf="projects"]');
    await win.waitForSelector('#wsh-list .wsh-item.is-link', { timeout: 10000 });
    await win.locator('#wsh-list .wsh-item.is-link').first().click();
    await win.waitForFunction(() => !document.querySelector('#workspace-dialog').open, null, { timeout: 15000 });
    assert.equal(await view(win), 'report');
  });

  it('işlemler çalışma klasöründe aylık kayıt dosyasına yazılır', async () => {
    const files = fs.readdirSync(actDir).filter((f) => /^\d{4}-\d{2}\.jsonl$/.test(f));
    assert.ok(files.length >= 1);
    const lines = files.flatMap((f) => fs.readFileSync(path.join(actDir, f), 'utf8').split('\n').filter(Boolean)).map((l) => JSON.parse(l));
    const types = new Set(lines.map((e) => e.type));
    for (const t of ['project', 'report']) assert.ok(types.has(t), t);
    const rep = lines.find((e) => e.type === 'report' && e.action === 'generate');
    assert.ok(rep && rep.ref && rep.ref.project && rep.ref.report);
  });
});
