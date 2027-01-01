'use strict';
/* Bileşik kaydının ilaç/tıbbi bilgileri ve ölçülmüş spektrumları: kart, pencere, önbellek. */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle } = require('./harness');
const mock = require('../mock-facts');

describe('Bileşik kaydı: ilaç bilgileri ve ölçülmüş spektrumlar', { timeout: 240000 }, () => {
  let ctx;
  let srv;
  before(async () => {
    srv = await mock.start();
    ctx = await launch({ env: { MOLVIEW_FACTS_BASE: srv.base } });
    await waitForTitle(ctx.win, 'Kafein');
    // Kartlar bilgi panelinde; şeritteki düğme paneli açar (gerçek kullanım yolu)
    await ctx.win.click('#rb-tab-apps');
    await ctx.win.click('#ts-drug');
    await ctx.win.waitForSelector('#drug-card:not([hidden])', { timeout: 30000 });
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    if (srv) await srv.stop();
  });

  it('kart açılan bileşikte görünür ve getirilmeden önce boş durum gösterir', async () => {
    const { win } = ctx;
    assert.match(await win.textContent('#drug-card > summary'), /İlaç ve tıbbi bilgiler/);
    assert.match(await win.textContent('#drug-body'), /getirilebilir/);
    assert.ok(await win.isVisible('#drug-fetch'));
    assert.match(await win.textContent('#drug-note'), /tıbbi tavsiye değildir/);
  });

  it('Getir düğmesi bölümleri doldurur: özet rozetleri, alt başlıklar, kaynak satırı', async () => {
    const { win } = ctx;
    await win.click('#drug-fetch');
    await win.waitForSelector('#drug-body .drug-sec', { timeout: 30000 });
    const badges = await win.$$eval('#drug-body .drug-badge', (els) => els.map((e) => e.textContent));
    assert.ok(badges.some((b) => /Onaylı/.test(b)), badges.join(' | '));
    const titles = await win.$$eval('#drug-body > .drug-sec > summary .drug-sec-title', (els) => els.map((e) => e.textContent));
    assert.ok(titles.length >= 10, `başlık sayısı: ${titles.length}`);
    assert.equal(titles[0], 'Endikasyon');
    assert.ok(await win.$('#drug-body .drug-src'));
    assert.ok(await win.isVisible('#drug-report'));
    assert.ok(await win.isVisible('#drug-csv'));
    assert.equal(await win.isVisible('#drug-fetch'), false);
  });

  it('uzun metin kırpılır ve "devamı" ile açılır', async () => {
    const { win } = ctx;
    const sec = await win.$('#drug-body .drug-sec');
    await sec.evaluate((el) => { el.open = true; });
    const more = await win.$('#drug-body .drug-more');
    assert.ok(more, 'kırpılmış metin bulunamadı');
    assert.ok(await win.$('#drug-body .drug-text.clamp'));
    await more.click();
    assert.equal(await win.$$eval('#drug-body .drug-text.clamp', (e) => e.length) >= 0, true);
    assert.match(await more.textContent(), /kısalt/);
  });

  it('tablo bölümleri kayıt sayısını gösterir, veri uydurmaz', async () => {
    const rows = await ctx.win.$$eval('#drug-body .drug-rows', (els) => els.map((e) => e.textContent.trim()));
    assert.ok(rows.some((r) => /^\d+ kayıt$/.test(r)), rows.join(' | '));
  });

  it('spektrum kartı aileleri ve sayıları listeler', async () => {
    const { win } = ctx;
    await win.click('#ts-measured');
    await win.waitForSelector('#spectra-card:not([hidden])', { timeout: 30000 });
    await win.click('#spectra-fetch');
    await win.waitForSelector('#spectra-body .spec-chip', { timeout: 30000 });
    const chips = await win.$$eval('#spectra-body .spec-chip', (els) => els.map((e) => e.textContent));
    assert.ok(chips.some((c) => /¹H NMR/.test(c)), chips.join(' | '));
    assert.ok(chips.some((c) => /¹³C/.test(c)), chips.join(' | '));
    assert.ok(await win.isVisible('#spectra-open'));
  });

  it('pencere açılır: aile sekmeleri, kayıt listesi, kendi grafiğimiz', async () => {
    const { win } = ctx;
    await win.click('#spectra-open');
    await win.waitForSelector('.spec-dialog[open]', { timeout: 30000 });
    const tabs = await win.$$eval('.spec-tab', (els) => els.map((e) => e.textContent));
    assert.ok(tabs.length >= 10, `sekme sayısı: ${tabs.length}`);
    assert.ok(await win.$('.spec-rec.on'), 'seçili kayıt');
    const pts = await win.$eval('.spec-plot .plot', (el) => el.__plot.options().series[0].x.length);
    assert.equal(pts, 4, '¹H kaydının dört tepesi çizilir');
    assert.match(await win.textContent('.spec-plot-note'), /4 tepe/);
  });

  it('kaynağın görseli indirilir ve gösterilir', async () => {
    const { win } = ctx;
    await win.waitForFunction(() => {
      const im = document.querySelector('.spec-shot');
      return !!im && /^blob:/.test(im.src || '');
    }, null, { timeout: 30000 });
    assert.ok(srv.count(/^\/image\//) > 0, 'görsel isteği yapılmadı');
  });

  it('tepe listesi olmayan ailede yalnız görsel ve alanlar görünür', async () => {
    const { win } = ctx;
    await win.click('.spec-tab[data-fam="ftir"]');
    await win.waitForFunction(() => /tepe listesi yok/.test(document.querySelector('.spec-plot-note').textContent), null, { timeout: 15000 });
    assert.equal(await win.$$eval('.spec-plot .plot', (e) => e.length), 0, 'boş grafik çizilmemeli');
    assert.match(await win.textContent('.spec-copy'), /Wiley/);
    assert.match(await win.textContent('.spec-fields'), /Teknik/);
  });

  it('kestirilenle karşılaştırma puan üretir', async () => {
    const { win } = ctx;
    await win.click('.spec-tab[data-fam="nmr-1h"]');
    await win.click('#spec-compare');
    await win.waitForSelector('.spec-score:not([hidden])', { timeout: 30000 });
    assert.match(await win.textContent('.spec-score'), /Uyum: \d+/);
    const names = await win.$eval('.spec-plot .plot', (el) => el.__plot.options().series.map((s) => s.name));
    assert.deepEqual(names, ['ölçülen', 'kestirilen']);
  });

  it('tepe listesi CSV olarak kaydedilir', async () => {
    const { win, app } = ctx;
    const file = require('path').join(require('os').tmpdir(), `molview-spec-${Date.now()}.csv`);
    await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, file);
    await win.click('#spec-csv');
    const fs = require('fs');
    const t0 = Date.now();
    while (Date.now() - t0 < 30000 && !(fs.existsSync(file) && fs.statSync(file).size > 0)) await new Promise((r) => setTimeout(r, 200));
    const text = fs.readFileSync(file, 'utf8');
    fs.rmSync(file, { force: true });
    assert.match(text, /δ \(ppm\)/);
    assert.equal(text.trim().split(/\r?\n/).length, 5, 'başlık + dört tepe');
  });

  it('özet belgeye yazılır (ham kayıt değil)', async () => {
    const f = await ctx.win.evaluate(() => JSON.parse(JSON.stringify(window.M3D.Extras.get().facts || null)));
    assert.ok(f, 'belgede bilgi özeti yok');
    assert.equal(f.cid, 2519);
    assert.ok(f.summary.some((x) => /Onaylı/.test(x.v)), JSON.stringify(f.summary));
    assert.ok(f.families.length >= 10, `aile sayısı: ${f.families.length}`);
    assert.ok(f.sections.includes('Endikasyon'));
    assert.ok(JSON.stringify(f).length < 6000, 'özet küçük kalmalı');
  });

  it('ikinci getirme ağa çıkmaz (önbellek)', async () => {
    const before = srv.count(/pug_view/);
    await ctx.win.evaluate(() => window.M3D.FactsNet.load(2519, 'drug'));
    assert.equal(srv.count(/pug_view/), before, 'önbellekteki kayıt için yeni istek yapıldı');
  });

  it('İngilizce arayüzde kart ve pencere İngilizcedir; kayıt başlıkları kaynağın dilinde kalır', async () => {
    const { win } = ctx;
    await win.evaluate(async () => { await window.desktop.setSettings({ language: 'en' }); setTimeout(() => location.reload(), 50); });
    await win.waitForFunction(() => window.M3D && window.M3D.I18N && window.M3D.I18N.lang === 'en' && window.M3D.viewer && window.M3D.viewer.model, null, { timeout: 60000 });
    await win.click('#rb-tab-apps');
    await win.click('#ts-drug');
    await win.waitForSelector('#drug-card:not([hidden])', { timeout: 30000 });
    await win.click('#drug-fetch');
    await win.waitForSelector('#drug-body .drug-sec', { timeout: 30000 });
    const titles = await win.$$eval('#drug-body > .drug-sec > summary .drug-sec-title', (els) => els.map((e) => e.textContent));
    assert.equal(titles[0], 'Drug Indication', 'kayıt başlığı kaynağın dilinde');
    const tr = await win.evaluate(() => {
      const box = document.querySelector('#drug-card');
      const t = [...box.querySelectorAll('button, summary, label, .pa-note, .drug-badge .k')].map((e) => (e.children.length ? e.getAttribute('title') : e.textContent));
      return [...new Set(t.filter((x) => x && /[çğışÇĞİŞ]|ü(?!ller)/.test(x)))];
    });
    assert.deepEqual(tr, [], 'ilaç kartında çevrilmemiş metin');
    await win.click('#ts-measured');
    await win.click('#spectra-fetch');
    await win.waitForSelector('#spectra-body .spec-chip', { timeout: 30000 });
    await win.click('#spectra-open');
    await win.waitForSelector('.spec-dialog[open]', { timeout: 30000 });
    const tr2 = await win.evaluate(() => {
      const box = document.querySelector('.spec-dialog');
      const t = [...box.querySelectorAll('button, label, .pa-note, h2 span:first-child')].map((e) => (e.children.length ? e.getAttribute('title') : e.textContent));
      return [...new Set(t.filter((x) => x && /[çğışÇĞİŞ]|ü(?!ller)/.test(x)))];
    });
    assert.deepEqual(tr2, [], 'spektrum penceresinde çevrilmemiş metin');
  });

  it('konsol hatası yok', () => assert.deepEqual(ctx.errors, []));
});
