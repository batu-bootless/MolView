'use strict';
// Görünüm kipleri, stereo, yakınlaşma, kayıtlı görünümler, video; şerit menüleri (js/view-fx.js, js/view-menus.js)
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ribbon, launch, waitForTitle, idle, search, waitFile, glide } = require('./harness');

describe('Görünüm araçları', () => {
  let ctx;
  let dir;
  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-fx-'));
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => { if (ctx) await ctx.app.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  const pick = async (kind) => {
    const { win } = ctx;
    await win.keyboard.press('Escape');
    await ribbon(win, kind);
    await win.waitForSelector(`.ts-pop-${kind}:not([hidden])`);
  };
  /** Sahnenin görünen görüntüsü (stereo dahil) küçültülmüş gri değerler. */
  const pixels = () => ctx.win.evaluate(() => {
    const { canvas } = M3D.viewer.capture({ copy: true });
    const c = document.createElement('canvas'); c.width = 120; c.height = 90;
    const g = c.getContext('2d'); g.drawImage(canvas, 0, 0, 120, 90);
    return [...g.getImageData(0, 0, 120, 90).data];
  });
  const diff = (a, b) => a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / a.length;
  const view = () => ctx.win.evaluate(() => M3D.viewer.v.getView());

  it('kipler görüntüyü değiştirir, "Sade" ilk görüntüye döndürür; yayın görünümü beyaz zeminlidir', async () => {
    const { win } = ctx;
    const plain = await pixels();
    await pick('mode');
    for (const fx of ['soft', 'outline', 'both']) {
      await win.click(`.ts-pop [data-v="${fx}"]`);
      assert.equal(await win.getAttribute(`.ts-pop [data-v="${fx}"]`, 'aria-checked'), 'true');
      assert.equal(await win.inputValue('#view-fx'), fx, 'paneldeki seçici eşitlenir');
      assert.ok(diff(plain, await pixels()) > 0.1, fx);
    }
    await win.click('.ts-pop [role="radiogroup"] [data-v="none"]');
    assert.ok(diff(plain, await pixels()) < 0.05);
    await win.click('.ts-pop button:has-text("Yayın görünümü")');
    const s = await win.evaluate(() => { const x = M3D.viewer.state; return [x.fx, x.ortho, x.bg]; });
    assert.deepEqual(s, ['both', true, '#ffffff']);
    assert.deepEqual((await pixels()).slice(0, 3), [255, 255, 255]);
    await win.selectOption('#view-fx', 'none');
    await win.uncheck('#opt-ortho');
    await win.click('[data-bg="celik"]');
    assert.ok(diff(plain, await pixels()) < 0.05);
  });

  it('stereo: iki yarı yaklaşık aynı, kırmızı–camgöbeği kanal kaymalı; tıklama doğru atomu bulur', async () => {
    const { win } = ctx;
    await win.selectOption('#view-stereo', 'side');
    const p = await pixels();
    let d = 0;
    let n = 0;
    for (let y = 0; y < 90; y++) for (let x = 0; x < 60; x++) for (let k = 0; k < 3; k++) { d += Math.abs(p[(y * 120 + x) * 4 + k] - p[(y * 120 + x + 60) * 4 + k]); n++; }
    assert.ok(d / n > 0.2 && d / n < 25, `yarılar farkı ${d / n}`);
    // Sol yarıda bir atomun göründüğü yere gelince o atom vurgulanır
    const hit = await win.evaluate(() => {
      const v = M3D.viewer; const c = v.v.getCanvas(); const r = c.getBoundingClientRect();
      const pts = v.screenPoints();
      const i = v.atoms.findIndex((a) => a.elem === 'O');
      const k = M3D.ViewFx.sideFit(c.width, c.height);
      const nx = ((pts[i].x - scrollX - r.left) / r.width) * 2 - 1;
      const ny = 1 - ((pts[i].y - scrollY - r.top) / r.height) * 2;
      const at = { x: r.left + ((nx / k - 0.5 + 1) / 2) * r.width, y: r.top + ((1 - ny / k) / 2) * r.height };
      const m = v.v.mouseXY(at.x + scrollX, at.y + scrollY);
      return [Math.abs(m.x - nx), Math.abs(m.y - ny)];
    });
    assert.ok(hit[0] < 0.02 && hit[1] < 0.02, String(hit));
    await win.selectOption('#view-stereo', 'anaglyph');
    const q = await pixels();
    assert.ok(diff(p, q) > 1);
    await win.selectOption('#view-stereo', 'none');
    assert.equal(await win.locator('.stereo-canvas').count(), 0);
  });

  it('yakınlaşma: çizilen alan, seçim, çift tıklama ve sığdırma', async () => {
    const { win } = ctx;
    await ribbon(win, 'fit');
    await glide(win, 700);
    const v0 = await view();
    await pick('zoom');
    await win.click('.ts-pop button:has-text("Alana yakınlaş")');
    const box = await win.locator('#viewer').boundingBox();
    // Bir oksijenin çevresine dikdörtgen: yakınlaşınca oksijen ortaya gelir
    const o = await win.evaluate(() => { const v = M3D.viewer; const i = v.atoms.findIndex((a) => a.elem === 'O'); const p = v.screenPoints()[i]; return { i, x: p.x - scrollX, y: p.y - scrollY }; });
    await win.mouse.move(o.x - 60, o.y - 50);
    await win.mouse.down();
    await win.mouse.move(o.x + 60, o.y + 50, { steps: 4 });
    await win.mouse.up();
    await glide(win, 800);
    const v1 = await view();
    assert.ok(v1[3] > v0[3] + 5, `yaklaştı: ${v0[3]} → ${v1[3]}`);
    const p1 = await win.evaluate((i) => { const p = M3D.viewer.screenPoints()[i]; return { x: p.x - scrollX, y: p.y - scrollY }; }, o.i);
    assert.ok(Math.hypot(p1.x - (box.x + box.width / 2), p1.y - (box.y + box.height / 2)) < 60, `oksijen ortada: ${JSON.stringify(p1)}`);
    // Vazgeçme
    await pick('zoom');
    await win.click('.ts-pop button:has-text("Alana yakınlaş")');
    await win.keyboard.press('Escape');
    assert.equal(await win.locator('.area-zoom').count(), 0);
    // Boşluğa çift tıklama: bütün yapı
    const bos = await win.evaluate(() => { // sahnede, hiçbir araç şeridinin ve atomun altında kalmayan bir nokta
      const r = document.querySelector('#viewer').getBoundingClientRect();
      const P = M3D.viewer.screenPoints();
      for (let y = r.top + 40; y < r.bottom - 40; y += 20) {
        for (let x = r.left + 40; x < r.right - 40; x += 20) if (document.elementFromPoint(x, y).tagName === 'CANVAS' && P.every((p) => Math.hypot(p.x - scrollX - x, p.y - scrollY - y) > 90)) return { x, y };
      }
      return null;
    });
    assert.ok(bos, 'sahnede boş nokta');
    await win.mouse.dblclick(bos.x, bos.y);
    await glide(win, 800);
    assert.ok(Math.abs((await view())[3] - v0[3]) < 2);
    // Seçime yakınlaş
    await win.evaluate(() => M3D.viewer.setHighlight([0, M3D.viewer.atoms[0].bonds[0]])); // bir C=O bağı
    await pick('zoom');
    await win.click('.ts-pop button:has-text("Seçime yakınlaş")');
    await glide(win, 800);
    assert.ok((await view())[3] > v0[3] + 3);
    await win.evaluate(() => M3D.viewer.setHighlight(null));
    await pick('look');
    await win.click('.look-grid button:text-is("+Z")');
    const q = (await view()).slice(4);
    assert.ok(Math.abs(Math.abs(q[3]) - 1) < 1e-6 || Math.abs(Math.abs(q[1]) - 1) < 1e-6 || Math.abs(q[0]) + Math.abs(q[1]) < 1e-6, String(q));
  });

  it('kayıtlı görünümler: sakla, adlandır, git, sil; projede ve sekmede korunur', async () => {
    const { win } = ctx;
    await ribbon(win, 'fit');
    await glide(win, 700);
    await pick('views');
    await win.click('#vw-save');
    await win.waitForSelector('.vw-row');
    await win.fill('.vw-row input', 'Genel');
    await win.press('.vw-row input', 'Enter');
    const a = await view();
    await win.evaluate(() => { M3D.viewer.v.rotate(70, 'x'); M3D.viewer.v.zoom(1.6); });
    await win.click('[data-rep="stick"]');
    await pick('views');
    await win.click('#vw-save');
    await win.waitForFunction(() => document.querySelectorAll('.vw-row').length === 2);
    assert.equal(await win.locator('.vw-row img').count(), 2);
    await win.click('.vw-row:nth-child(1) .vw-pic');
    await glide(win, 1000);
    const b = await view();
    a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-3, `${a} / ${b}`));
    assert.equal(await win.evaluate(() => M3D.viewer.state.rep), 'ballstick', 'gösterim de geri gelir');
    await win.keyboard.press('Escape');
    const saved = await win.evaluate(() => M3D.project.serialize().view.views.map((v) => [v.name, v.view.length]));
    assert.deepEqual(saved, [['Genel', 8], ['Görünüm 2', 8]]);
    // Başka sekmeye geçince o molekülün görünümü yoktur, dönünce vardır
    await search(win, 'aspirin');
    await waitForTitle(win, 'aspirin');
    await idle(win);
    assert.equal(await win.evaluate(() => M3D.viewer.views.length), 0);
    await win.click('#doc-tabs .tb-item:first-child .tb-tab');
    await win.waitForFunction(() => M3D.viewer.views.length === 2);
  });

  it('video ve GIF: dönüş ve görünüm turu dosyaya yazılır, sonra ilk bakışa dönülür', async () => {
    const { win, app } = ctx;
    const save = async (file) => app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, file);
    const before = await view();
    const gif = path.join(dir, 'donus.gif');
    await save(gif);
    await win.evaluate(() => M3D.Workbench.action('card:sym-card')); // ilgisiz panel açıkken de çalışır
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu', 'movie'));
    await win.waitForSelector('#movie-dialog[open]');
    await win.selectOption('#movie-dialog [name="format"]', 'gif');
    await win.selectOption('#movie-dialog [name="width"]', '480');
    await win.fill('#movie-dialog [name="sec"]', '1');
    assert.match(await win.textContent('#movie-dialog [data-info]'), /12 kare/);
    await win.click('#movie-dialog [data-go]');
    await win.waitForSelector('#movie-dialog', { state: 'hidden', timeout: 60000 });
    const bytes = await waitFile(gif);
    assert.equal(bytes.subarray(0, 6).toString(), 'GIF89a');
    assert.equal(bytes.readUInt16LE(6), 480);
    const after = await view();
    before.forEach((x, i) => assert.ok(Math.abs(x - after[i]) < 1e-6));
    // Tur: iki görünüm arasında; video biçimi varsa video
    await pick('views');
    await win.click('.ts-pop button:has-text("Videoya kaydet")');
    await win.waitForSelector('#movie-dialog[open]');
    assert.equal(await win.inputValue('#movie-dialog [name="kind"]'), 'tour');
    const type = await win.inputValue('#movie-dialog [name="format"]');
    const vid = path.join(dir, `tur.${type}`);
    await save(vid);
    await win.selectOption('#movie-dialog [name="width"]', '480');
    await win.selectOption('#movie-dialog [name="fps"]', '12');
    await win.fill('#movie-dialog [name="sec"]', '1');
    await win.click('#movie-dialog [data-go]');
    await win.waitForSelector('#movie-dialog', { state: 'hidden', timeout: 60000 });
    // Yavaş makinede de kare atlanmaz: 1 saniye × 12 kare
    const v = await waitFile(vid);
    if (type === 'mp4') { const k = v.indexOf('stsz'); assert.ok(k > 0, 'örnek tablosu'); assert.equal(v.readUInt32BE(k + 12), 12); }
    else assert.equal(v.subarray(0, 4).toString('hex'), '1a45dfa3');
    assert.ok(v.length > 1000);
  });

  it('dar şeritte önce adlar kalkar, sonra sığmayan araçlar "»" menüsüne geçer ve oradan çalışır', async () => {
    const { win } = ctx;
    await win.click('#rb-tab-view');
    const width = (px) => win.evaluate((w) => { document.querySelector('#toolstrip').style.width = w ? `${w}px` : ''; }, px);
    await width(560);
    await win.waitForFunction(() => document.querySelectorAll('#rb-view .ts-group.sm').length > 0);
    assert.equal(await win.isVisible('#rb-view .ts-more'), false, 'yalnız simgeyle hâlâ sığar');
    await width(130);
    await win.waitForSelector('#rb-view .ts-more #ts-more');
    assert.equal(await win.isVisible('#ts-newman'), false);
    await win.click('#ts-more');
    const list = await win.$$eval('.ts-pop .ts-more-item > span:last-child', (x) => x.map((e) => e.textContent));
    assert.ok(list.includes('Newman izdüşümü') && list.includes('Zemin ızgarasını göster ya da gizle'), list.join(' | '));
    await win.click('.ts-pop .ts-more-item:has-text("Kayıtlı görünümler")');
    await win.waitForSelector('.ts-pop-views:not([hidden]) .vw-row');
    const r = await win.locator('.ts-pop').boundingBox();
    assert.ok(r.x >= 0 && r.x + r.width <= 1440 && r.y > 60, JSON.stringify(r));
    await win.keyboard.press('Escape');
    await width(0);
    await win.waitForFunction(() => !document.querySelector('#rb-view .ts-group.sm'));
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
