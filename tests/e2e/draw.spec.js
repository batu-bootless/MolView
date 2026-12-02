'use strict';
/*
 * Çizim tahtası (Ketcher): yüklenme, açık molekülü düzenleme, çizimi 3B'ye çevirme
 * (kütüphanede varsa adıyla), çizimle kütüphanede arama. İnternet kapalıyken.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle } = require('./harness');

describe('Çizim tahtası', { timeout: 600000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => ctx && ctx.app.close());

  const boardSmiles = () => ctx.win.evaluate(() => window.M3D.DrawBoard.smiles());

  it('"Çiz" görünümünde Ketcher internetsiz yüklenir', async () => {
    const { win } = ctx;
    await win.click('[data-view="draw"]');
    assert.equal(await win.$eval('#stage', (s) => s.dataset.view), 'draw');
    await win.waitForFunction(() => document.querySelector('#draw-msg').hidden, null, { timeout: 120000 });
    const frame = win.frames().find((f) => /vendor\/ketcher/.test(f.url()));
    assert.ok(frame, 'Ketcher çerçevesi bulunamadı');
    assert.equal(await boardSmiles(), '');
  });

  it('açık molekül (kafein) "Çizim tahtasında düzenle" ile tahtaya aktarılır', async () => {
    const { win } = ctx;
    await win.click('[data-view="3d"]');
    await win.click('[data-edit]');
    await win.waitForFunction(() => /aktarıldı/.test(document.querySelector('#draw-status').textContent), null, { timeout: 60000 });
    assert.equal(await win.$eval('#stage', (s) => s.dataset.view), 'draw');
    const smi = await boardSmiles();
    assert.equal((smi.match(/N/g) || []).length, 4, smi);
    assert.equal((smi.match(/O/g) || []).length, 2, smi);
  });

  it('çizim kütüphanede varsa "3B\'de göster" onu adıyla açar', async () => {
    const { win } = ctx;
    await win.evaluate(() => window.M3D.DrawBoard.load('CC(C)Cc1ccc(cc1)C(C)C(=O)O'));
    await win.click('#draw-to3d');
    await waitForTitle(win, 'İbuprofen', 90000);
    await idle(win);
    assert.equal(await win.$eval('#stage', (s) => s.dataset.view), '3d');
  });

  it('kütüphanede olmayan çizim yerelde 3B\'ye çevrilir', async () => {
    const { win } = ctx;
    await win.click('[data-view="draw"]');
    // Genişletilmiş kütüphanede (3M) bulunmayan, çizimden üretilen bir yapı (yerel 3B akışı)
    await win.evaluate(() => window.M3D.DrawBoard.load('CCCCCCCCCCCCNC(=O)C1CCCCN1Cc1ccc(OCCCC)cc1'));
    await win.click('#draw-to3d');
    await win.waitForFunction(() => /Hesaplanmış yapı/.test(document.querySelector('#info .eyebrow')?.textContent || ''), null, { timeout: 90000 });
    await idle(win);
    assert.match(await win.textContent('#info'), /Atom\s*\d{2,}/); // yapı yüklendi, atom bilgisi gösteriliyor
  });

  it('çizimle kütüphanede alt yapı ve benzerlik araması', async () => {
    const { win } = ctx;
    await win.click('[data-view="draw"]');
    await win.evaluate(() => window.M3D.DrawBoard.load('O=C1CCN1'));
    await win.click('#draw-sub');
    await win.waitForFunction(() => /sonuç.*Çizim/.test(document.querySelector('#ss-status').textContent), null, { timeout: 90000 });
    const names = await win.$$eval('#ss-results .lib-name', (n) => n.map((x) => x.textContent));
    assert.ok(names.includes('Klavulanik asit'), names.join(', '));
    await win.click('#draw-sim');
    await win.waitForFunction(() => document.querySelector('[data-ssmode="sim"]').getAttribute('aria-pressed') === 'true' && /sonuç|yok/.test(document.querySelector('#ss-status').textContent), null, { timeout: 90000 });
  });

  it('boş tahtada uyarı verir', async () => {
    const { win } = ctx;
    await win.click('#draw-clear');
    await win.click('#draw-to3d');
    await win.waitForFunction(() => /Önce bir molekül çizin/.test(document.querySelector('#draw-status').textContent), null, { timeout: 20000 });
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
