'use strict';
/* Protokoller ekranı gerçek uygulamada: hazır protokoller, çalıştırma (Şimdi / Adımı tamamla, saat),
 * zamanlayıcı ve dışarıdaki hap, düzenleme ve kalıcılık, tezgâh modu, rapora aktarma, Mol araçları. */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle } = require('./harness');

describe('Protokoller', { timeout: 600000 }, () => {
  let ctx;
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-prot-e2e-'));
  const call = (name, args = {}) => ctx.win.evaluate(([n, a]) => window.M3D.assistTools[n](a), [name, args]);
  const start = async () => {
    ctx = await launch({ offline: true, userData });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  };
  before(start);
  after(async () => {
    if (ctx) await ctx.app.close();
    fs.rmSync(userData, { recursive: true, force: true });
  });

  it('görünüm düğmesiyle açılır; hazır protokoller listelenir', async () => {
    const { win } = ctx;
    await win.click('.view-switch [data-view="protocol"]');
    await win.waitForSelector('#protocol-pane .pr-item');
    assert.equal(await win.evaluate(() => document.getElementById('stage').dataset.view), 'protocol');
    assert.ok(await win.locator('#protocol-pane .pr-item').count() >= 10);
    assert.ok(await win.locator('#protocol-pane .pr-empty').isVisible());
    // Kategori süzgeci ve arama
    await win.click('#pr-cats [data-cat="qc"]');
    const qc = await win.locator('#pr-items .pr-item').count();
    assert.ok(qc >= 1 && qc < 10, String(qc));
    await win.click('#pr-cats [data-cat=""]');
    await win.fill('#pr-q', 'titrasyon');
    assert.equal(await win.locator('#pr-items .pr-item').count(), 1);
    await win.fill('#pr-q', '');
  });

  it('çalıştırma: Şimdi etiketi, adımı tamamla, saat, liste ilerlemesi', async () => {
    const { win } = ctx;
    await win.locator('#pr-items .pr-item', { hasText: 'Katıdan çözelti' }).click();
    await win.waitForSelector('#pr-main .pr-doc h1');
    assert.match(await win.textContent('#pr-main h1'), /Katıdan çözelti/);
    const total = await win.locator('#pr-main .pr-step').count();
    assert.ok(total >= 5);
    assert.equal(await win.locator('#pr-main .pr-now').count(), 0);
    await win.click('#pr-runbar [data-act="run-start"]');
    await win.waitForSelector('#pr-main .pr-step.is-current .pr-now');
    await win.fill('#pr-main .pr-note-in', 'Tartım 4,000 g');
    await win.click('#pr-main .pr-step.is-current [data-act="complete"]');
    await win.waitForFunction(() => document.querySelectorAll('#pr-main .pr-step.is-done').length === 1);
    assert.match(await win.textContent('#pr-runbar .pr-count'), new RegExp(`^1 / ${total}$`));
    const done = win.locator('#pr-main .pr-step.is-done').first();
    assert.equal(await done.locator('.pr-step-body').isVisible(), false);
    await done.locator('[data-act="fold"]').click();
    assert.match(await win.locator('#pr-main .pr-step.is-done .pr-notes').first().textContent(), /Tartım 4,000 g/);
    await win.waitForFunction(() => /^0:0[1-9]|^0:[1-5]\d/.test(document.querySelector('#pr-runbar [data-runclock]').textContent), null, { timeout: 5000 });
    assert.match(await win.locator('#pr-items .pr-item.is-on').textContent(), /çalışıyor/);
    await win.click('#pr-runbar [data-act="run-pause"]');
    await win.waitForSelector('#pr-runbar [data-act="run-start"]');
  });

  it('zamanlayıcı: başlat, başka ekranda hap görünür, haptan geri dönülür', async () => {
    const { win } = ctx;
    const timer = win.locator('#pr-main .pr-timer').first();
    await timer.locator('[data-act="t-start"]').click();
    await win.waitForFunction(() => document.querySelector('#pr-main .pr-timer').dataset.state === 'running');
    const f1 = await timer.locator('.pr-face').textContent();
    // Arka plandaki pencerede zamanlayıcılar saniyede bir güncellenebilir: değişimi birkaç saniye bekle
    await win.waitForFunction((v) => document.querySelector('#pr-main .pr-timer .pr-face').textContent !== v, f1, { timeout: 5000 });
    await win.click('.view-switch [data-view="3d"]');
    await win.waitForSelector('#pr-pill:not([hidden])');
    assert.match(await win.textContent('#pr-pill'), /⏱ \d+:\d\d/);
    await win.click('#pr-pill');
    await win.waitForFunction(() => document.getElementById('stage').dataset.view === 'protocol');
    assert.equal(await win.locator('#pr-pill').isVisible(), false);
    await win.locator('#pr-main .pr-timer').first().locator('[data-act="t-pause"]').click();
    await win.waitForFunction(() => document.querySelector('#pr-main .pr-timer').dataset.state === 'paused');
  });

  it('süre dolunca zil durumu ve Sustur', async () => {
    const { win } = ctx;
    // Kısa süreli zamanlayıcı: protokolü düzenleyerek 1 sn'lik blok ekle
    const id = await call('protokol_olustur', { baslik: 'Kısa bekleme', kategori: 'hazırlık', adimlar: [{ baslik: 'Bekle', sure_dk: '0.02' }] });
    assert.equal(id.olusturuldu, 'Kısa bekleme');
    await win.waitForSelector('#pr-main .pr-timer');
    await win.locator('#pr-main .pr-timer [data-act="t-start"]').click();
    await win.waitForFunction(() => document.querySelector('#pr-main .pr-timer').dataset.state === 'ringing', null, { timeout: 8000 });
    await win.locator('#pr-main .pr-timer [data-act="t-silence"]').click();
    await win.waitForFunction(() => document.querySelector('#pr-main .pr-timer').dataset.state === 'done');
  });

  it('düzenleme: yeni protokol, adım + blok + tablo; yeniden başlatınca korunur', async () => {
    const { win } = ctx;
    await win.click('#pr-new');
    await win.waitForSelector('#pr-main [data-f="title"]');
    await win.fill('#pr-main [data-f="title"]', 'Viskozite ölçümü');
    await win.fill('#pr-main [data-pf="materials"]', 'Viskozimetre\nSu banyosu 25 °C');
    await win.fill('#pr-main .pr-step [data-sf="title"]', 'Banyoyu 25 °C’ye getir');
    await win.selectOption('#pr-main .pr-step .pr-addblk', 'timer');
    await win.fill('#pr-main [data-bf="min"]', '2');
    await win.fill('#pr-main [data-bf="sec"]', '30');
    await win.click('#pr-main [data-act="step-add"]');
    await win.fill('#pr-main .pr-step:nth-of-type(2) [data-sf="title"]', 'Ölçüm');
    await win.selectOption('#pr-main .pr-step:nth-of-type(2) .pr-addblk', 'table');
    await win.fill('#pr-main .pr-step:nth-of-type(2) [data-cell="0,0"]', 'Tekrar');
    await win.click('#pr-main [data-act="edit"]');
    await win.waitForSelector('#pr-main .pr-doc h1');
    assert.equal(await win.textContent('#pr-main h1'), 'Viskozite ölçümü');
    assert.equal(await win.locator('#pr-main .pr-step').count(), 2);
    assert.match(await win.locator('#pr-main .pr-timer .pr-blk-l small').textContent(), /3 dk|2 dk/);
    assert.match(await win.textContent('#pr-items .pr-item.is-on'), /Viskozite ölçümü/);
    await win.waitForTimeout(800); // kayıt gecikmesi
    await ctx.app.close();
    ctx = null;
    await start();
    const list = await ctx.win.evaluate(() => window.M3D.Protocols.list());
    const v = list.find((x) => x.title === 'Viskozite ölçümü');
    assert.ok(v && v.steps === 2, JSON.stringify(list.map((x) => x.title)));
    const p = await ctx.win.evaluate((pid) => window.M3D.Protocols.get(pid), v.id);
    assert.deepEqual(p.materials, ['Viskozimetre', 'Su banyosu 25 °C']);
    assert.equal(p.steps[0].blocks[0].seconds, 150);
    assert.equal(p.steps[1].blocks[0].rows[0][0], 'Tekrar');
    // Önceki protokolün yarım çalıştırması da korunur
    const s = list.find((x) => /Katıdan çözelti/.test(x.title));
    assert.equal(s.done, 1);
  });

  it('tezgâh modu: klavyeyle ilerle, geri al, bitiş ekranı', async () => {
    const { win } = ctx;
    await call('protokol_ac', { ad: 'İnce tabaka' });
    await win.waitForSelector('#pr-main .pr-doc h1');
    await win.click('#pr-main [data-act="bench"]');
    await win.waitForSelector('#pr-bench:not([hidden]) .pr-b-num');
    assert.equal(await win.textContent('#pr-bench .pr-b-num'), '1');
    await win.keyboard.press('Enter');
    await win.waitForFunction(() => document.querySelector('#pr-bench .pr-b-num').textContent === '2');
    await win.keyboard.press('ArrowLeft');
    await win.waitForFunction(() => document.querySelector('#pr-bench .pr-b-num').textContent === '1');
    const n = await ctx.win.evaluate(async () => (await window.M3D.Protocols.list()).find((x) => /İnce tabaka/.test(x.title)).steps);
    for (let i = 0; i < n; i++) await win.click('#pr-bench [data-b="next"]');
    await win.waitForSelector('#pr-bench .pr-b-fin');
    await win.keyboard.press('Escape');
    await win.waitForSelector('#pr-bench', { state: 'hidden' });
    await win.waitForSelector('#pr-main .pr-finish');
  });

  it('uygulama kaydı rapora aktarılır', async () => {
    const { win } = ctx;
    await win.click('#pr-main .pr-finish [data-act="toreport"]');
    await win.waitForFunction(() => document.getElementById('stage').dataset.view === 'report');
    const name = await win.evaluate(() => window.M3D.Report.list().map((r) => r.name).find((n) => /^Protokol kaydı — /.test(n)) || '');
    assert.match(name, /İnce tabaka/);
    const html = await win.evaluate(() => document.querySelector('#rp-editor, .rp-editor').innerHTML);
    assert.match(html, /Protokol uygulama kaydı/);
  });

  it('PDF, paylaşım dosyası ve içe aktarma', async () => {
    const { win, app } = ctx;
    await call('protokol_ac', { ad: 'Stoktan seyreltme' });
    await win.waitForSelector('#pr-main .pr-doc h1');
    const pdf = path.join(userData, 'seyreltme.pdf');
    await app.evaluate(({ dialog }, fp) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: fp }); }, pdf);
    await win.click('#pr-main [data-menu="export"]');
    await win.click('#pr-main .pr-menu [data-act="pdf"]');
    await win.waitForFunction(() => /PDF kaydedildi/.test(document.body.textContent), null, { timeout: 30000 });
    assert.equal(fs.readFileSync(pdf).subarray(0, 5).toString(), '%PDF-');
    const share = path.join(userData, 'seyreltme.molprotokol');
    await app.evaluate(({ dialog }, fp) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: fp }); }, share);
    await win.click('#pr-main [data-menu="export"]');
    await win.click('#pr-main .pr-menu [data-act="file"]');
    await win.waitForFunction(() => /Protokol dosyası kaydedildi/.test(document.body.textContent), null, { timeout: 15000 });
    const j = JSON.parse(fs.readFileSync(share, 'utf8'));
    assert.equal(j.format, 'molview-protocol');
    assert.match(j.protocols[0].title, /Stoktan seyreltme/);
    const before = await win.locator('#pr-items .pr-item').count();
    await app.evaluate(({ dialog }, fp) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fp] }); }, share);
    await win.click('#pr-import');
    await win.waitForFunction((n) => document.querySelectorAll('#pr-items .pr-item').length === n + 1, before);
    assert.match(await win.textContent('#pr-main h1'), /Stoktan seyreltme/);
  });

  it('Mol araçları: protokol_oku listeler ve okur, ekran_degistir protokol', async () => {
    const l = await call('protokol_oku', { ad: '' });
    assert.ok(l.toplam >= 11 && l.protokoller.some((x) => /Titrasyon/i.test(x)), JSON.stringify(l));
    const r = await call('protokol_oku', { ad: 'titrasyon' });
    assert.match(r.ad, /Titrasyon/i);
    assert.ok(r.adimlar.length >= 4 && /^1\. /.test(r.adimlar[0]), JSON.stringify(r));
    assert.ok((await call('protokol_oku', { ad: 'olmayan protokol xyz' })).hata);
    assert.deepEqual(await call('ekran_degistir', { ekran: 'protokol' }), { acildi: 'protokol' });
    const c = await call('protokol_olustur', { baslik: 'Boş', adimlar: [] });
    assert.ok(c.hata);
    const a = await call('protokol_ac', { ad: 'titrasyon', calistir: 'evet' });
    assert.match(a.acildi, /Titrasyon/i);
    assert.match(await ctx.win.textContent('#pr-runbar'), /Duraklat/);
  });

  it('sayfa hatası yok', () => {
    assert.deepEqual(ctx.errors, []);
  });
});
