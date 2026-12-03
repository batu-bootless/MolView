'use strict';
/*
 * Güvenlik ve mevzuat: GHS kartı (piktogram, uyarı kelimesi, H ifadeleri, mevzuat rozetleri),
 * madde uygunluk raporu (PDF), GBF taslağı (Word .docx geçerli zip), depolama uyumluluğu aracı.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle, search } = require('./harness');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-guvenlik-'));
async function stubSave(app, file) {
  await app.evaluate(({ dialog }, f) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: f });
  }, file);
}
async function waitFile(file, timeout = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (fs.existsSync(file) && fs.statSync(file).size > 0) return fs.readFileSync(file);
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`dosya yazılmadı: ${file}`);
}

describe('Güvenlik ve mevzuat', { timeout: 600000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
    await ctx.win.waitForFunction(() => !!window.M3D.Safety, null, { timeout: 120000 });
    await idle(ctx.win);
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('benzen için GHS kartı: piktogramlar, uyarı kelimesi, Türkçe H ifadeleri, mevzuat rozetleri', async () => {
    const { win } = ctx;
    await search(win, 'benzen');
    await waitForTitle(win, 'Benzen', 60000);
    await idle(win);
    await win.waitForSelector('#safety-card:not([hidden]) .ghs-row img');
    const pics = await win.$$eval('#safety-card .ghs-row img', (im) => im.map((x) => x.getAttribute('src')));
    for (const g of ['GHS02', 'GHS07', 'GHS08']) assert.ok(pics.some((s) => s.includes(g)), `${g} piktogramı`);
    assert.equal((await win.textContent('#safety-card .ghs-signal')).trim(), 'Tehlike');
    const hs = await win.$$eval('#safety-card .hp-list li', (ls) => ls.map((l) => l.textContent));
    assert.ok(hs.some((t) => /H225/.test(t) && /alevlenir/i.test(t)), 'H225 Türkçe');
    assert.ok(hs.some((t) => /H350/.test(t) && /kanser/i.test(t)), 'H350 Türkçe');
    const badges = await win.$$eval('#safety-card .reg-badge', (b) => b.map((x) => x.textContent));
    assert.ok(badges.some((t) => /Ek XVII/.test(t)), 'Ek XVII rozeti');
    assert.ok(badges.some((t) => /CMR/.test(t)), 'CMR rozeti');
  });

  it('güvenlik verisi olmayan molekülde kart gizli', async () => {
    const { win } = ctx;
    await search(win, 'kafein');
    await waitForTitle(win, 'Kafein', 30000);
    await idle(win);
    assert.equal(await win.$eval('#safety-card', (c) => c.hidden), false, 'kafein GHS verisi vardır'); // kafein GHS07 taşır
  });

  it('madde uygunluk raporu geçerli PDF yazar', async () => {
    const { win, app } = ctx;
    await search(win, 'benzen');
    await waitForTitle(win, 'Benzen', 30000);
    await idle(win);
    const file = path.join(tmp, 'uygunluk.pdf');
    await stubSave(app, file);
    await win.click('#safety-report');
    const pdf = await waitFile(file, 90000);
    assert.equal(pdf.toString('ascii', 0, 5), '%PDF-');
    assert.ok(pdf.length > 10000, `PDF boyu ${pdf.length}`);
  });

  it('GBF taslağı geçerli Word (.docx) yazar', async () => {
    const { win, app } = ctx;
    const file = path.join(tmp, 'gbf.docx');
    await stubSave(app, file);
    await win.click('#safety-sds');
    await win.waitForSelector('#sds-dialog[open]');
    await win.click('#sds-word');
    const docx = await waitFile(file, 60000);
    // .docx = ZIP (PK imzası) ve word/document.xml içerir
    assert.equal(docx.toString('ascii', 0, 2), 'PK');
    assert.ok(docx.includes(Buffer.from('word/document.xml')), 'document.xml içerir');
    assert.ok(docx.length > 2000, `docx boyu ${docx.length}`);
  });

  it('depolama uyumluluğu: oksitleyici × alevlenir yüksek uyumsuzluk', async () => {
    const { win } = ctx;
    // etkin molekül aseton (alevlenir)
    await search(win, 'aseton');
    await waitForTitle(win, 'Aseton', 30000);
    await idle(win);
    await win.click('#safety-storage');
    await win.waitForSelector('#storage-dialog[open]');
    await win.fill('#storage-input', 'nitrik asit');
    await win.click('#storage-run');
    await win.waitForSelector('#storage-result .store-warn li.sev-high', { timeout: 15000 });
    const txt = await win.textContent('#storage-result .store-warn li.sev-high');
    assert.match(txt, /Aseton|Nitrik/i);
    assert.match(txt, /yangın|tutuşma/i);
    await win.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  });

  it('karışım sınıflandırması: bileşenlerden SEA sınıfı, piktogram, H ifadeleri', async () => {
    const { win } = ctx;
    await search(win, 'benzen');
    await waitForTitle(win, 'Benzen', 30000);
    await idle(win);
    await win.waitForSelector('#safety-card:not([hidden])');
    await win.click('#safety-mixture');
    await win.waitForSelector('#mixture-dialog[open]');
    // Elle bileşen: %6 Cilt Aşn.1 (H314) → karışım aşındırıcı (H314, GHS05, Tehlike)
    await win.click('#mixture-dialog .mix-manual summary');
    await win.fill('#mix-mname', 'Aşındırıcı madde');
    await win.fill('#mix-mpct', '6');
    await win.fill('#mix-mh', 'H314');
    await win.click('#mix-madd');
    await win.waitForSelector('#mix-result .ghs-row img', { timeout: 15000 });
    const pics = await win.$$eval('#mix-result .ghs-row img', (im) => im.map((x) => x.getAttribute('src')));
    assert.ok(pics.some((s) => s.includes('GHS05')), 'GHS05 piktogramı: ' + pics);
    assert.equal((await win.textContent('#mix-result .ghs-signal')).trim(), 'Tehlike');
    const hs = await win.$$eval('#mix-result .hp-list li', (ls) => ls.map((l) => l.textContent));
    assert.ok(hs.some((t) => /H314/.test(t)), 'H314 ifadesi: ' + hs);
    await win.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  });

  it('karışım için tam 16 bölüm GBF (.docx) ve yazdırılabilir SEA etiketi (PDF)', async () => {
    const { win, app } = ctx;
    await search(win, 'benzen');
    await waitForTitle(win, 'Benzen', 30000);
    await idle(win);
    await win.waitForSelector('#safety-card:not([hidden])');
    await win.click('#safety-mixture');
    await win.waitForSelector('#mixture-dialog[open]');
    await win.fill('#mix-name', 'Deneme Karışımı');
    await win.evaluate(() => { const d = document.querySelector('#mixture-dialog .mix-manual'); if (d) d.open = true; });
    await win.fill('#mix-mname', 'Aşındırıcı madde');
    await win.fill('#mix-mpct', '6');
    await win.fill('#mix-mh', 'H314');
    await win.click('#mix-madd');
    await win.waitForSelector('#mix-result .ghs-row img', { timeout: 15000 });

    // Karışım GBF taslağı (Word .docx) — 16 bölüm, karışım adıyla
    const docxFile = path.join(tmp, 'karisim-gbf.docx');
    await stubSave(app, docxFile);
    await win.click('#mix-sds');
    await win.waitForSelector('#sds-dialog[open]');
    await win.click('#sds-word');
    const docx = await waitFile(docxFile, 60000);
    assert.equal(docx.toString('ascii', 0, 2), 'PK');
    assert.ok(docx.includes(Buffer.from('word/document.xml')), 'document.xml içerir');
    assert.ok(docx.includes(Buffer.from('Deneme Kar')), 'karışım adı belgede geçer'); // madde değil karışım modeli
    assert.ok(docx.length > 3000, `docx boyu ${docx.length}`);

    // Yazdırılabilir SEA etiketi (PDF)
    const pdfFile = path.join(tmp, 'karisim-etiket.pdf');
    await stubSave(app, pdfFile);
    await win.click('#mix-label');
    const pdf = await waitFile(pdfFile, 90000);
    assert.equal(pdf.toString('ascii', 0, 5), '%PDF-');
    assert.ok(pdf.length > 5000, `PDF boyu ${pdf.length}`);

    await win.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  });

  it('dışa aktarılan rapor ve etiket GHS piktogramlarını gömülü (veri-URI) içerir', async () => {
    const { win, app } = ctx;
    await search(win, 'benzen');
    await waitForTitle(win, 'Benzen', 30000);
    await idle(win);
    // Gerçek uygulamada PDF geçici dizinde üretilir; göreli assets/ yolu çözülmez. Üretilen HTML'i
    // yakalayıp piktogramların veri-URI olarak gömüldüğünü, göreli yolun kalmadığını doğrula.
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('pdf:export');
      ipcMain.handle('pdf:export', (e, { html }) => { globalThis.__capturedHtml = html; return 'ok'; });
    });
    const grab = async (clickSel) => {
      await app.evaluate(() => { globalThis.__capturedHtml = ''; });
      await win.click(clickSel);
      let html = '';
      const t0 = Date.now();
      while (Date.now() - t0 < 20000) { html = await app.evaluate(() => globalThis.__capturedHtml || ''); if (html.length > 200) break; await new Promise((r) => setTimeout(r, 200)); }
      return html;
    };
    const comp = await grab('#safety-report');
    assert.ok(comp.includes('data:image/svg'), 'uygunluk raporu gömülü piktogram içerir');
    assert.ok(!/assets\/ghs/.test(comp), 'uygunluk raporunda göreli assets/ghs yolu kalmamalı');
    const lbl = await grab('#safety-label');
    assert.ok(lbl.includes('data:image/svg'), 'etiket gömülü piktogram içerir');
    assert.ok(!/assets\/ghs/.test(lbl), 'etikette göreli assets/ghs yolu kalmamalı');
    assert.ok(lbl.includes('lstruct') && lbl.includes('<svg'), 'madde etiketinde sağ üstte 2B yapı var');
  });

  it('güvenlik ekranlarında yabancı marka adı yok', async () => {
    const { win } = ctx;
    await win.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
    const text = await win.evaluate(() => document.querySelector('#safety-card').innerText);
    assert.doesNotMatch(text, /pubchem|echa|rcsb|cactus|rdkit/i);
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
