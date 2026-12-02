'use strict';
/*
 * Proje dosyası ve dışa aktarma: kaydet → kapat → aç (yapılar, kamera, ölçümler, sahne, notlar aynı);
 * PNG (2×, şeffaf), STL, GLB, PDF dosyaları gerçekten yazılır ve biçimleri doğrudur.
 * Kaydetme penceresi ana süreçte taklit edilir (dialog.showSaveDialog → geçici dosya yolu).
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle, search } = require('./harness');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-proje-'));

async function stubSave(app, file) {
  await app.evaluate(({ dialog }, f) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: f });
  }, file);
}

async function waitFile(file, timeout = 60000) {
  const t0 = Date.now();
  // Dosya boyutu iki ardışık ölçümde aynı kalana kadar bekle: büyük dışa aktarmalar (STL/GLB)
  // parça parça yazılır; boyut sabitlenmeden okumak kısmi (ör. 1 MiB) içerik döndürebilir.
  let last = -1;
  while (Date.now() - t0 < timeout) {
    if (fs.existsSync(file)) {
      const size = fs.statSync(file).size;
      if (size > 0 && size === last) return fs.readFileSync(file);
      last = size;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`dosya yazılmadı: ${file}`);
}

describe('Proje dosyası ve dışa aktarma', { timeout: 600000 }, () => {
  let ctx;
  const projectFile = path.join(tmp, 'deneme.molview');
  let saved;
  before(async () => {
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('çalışma hazırlanır: aspirin + salisilik asit sahnesi, çakıştırma, ölçüm, not, görünüm', async () => {
    const { win } = ctx;
    await search(win, 'aspirin');
    await waitForTitle(win, 'Aspirin');
    await idle(win);
    await win.fill('#search-input', 'salisilik asit');
    await win.click('#search-add');
    await win.waitForSelector('.scene-row[data-ov]', { timeout: 60000 });
    await win.click('#scene-align');
    await win.waitForSelector('.scene-row small.ok', { timeout: 60000 });
    // İlk iki atom arası uzaklık ölçümü (ölçüm API'si: tıklamayla aynı yol)
    await win.evaluate(() => window.M3D.viewer.restoreMeasurement('distance', [0, 1]));
    await win.click('[data-rep="stick"]');
    await win.click('#notes-card summary');
    await win.fill('#notes', 'Asetil grubu salisilik asitte yok.');
    assert.match(await win.title(), /•/);
    saved = await win.evaluate(() => ({
      measures: window.M3D.viewer.measure.items.map((m) => m.text),
      rep: window.M3D.viewer.state.rep,
    }));
  });

  it('Ctrl+S: proje dosyası yazılır', async () => {
    const { app, win } = ctx;
    await stubSave(app, projectFile);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu', 'save-project'));
    const p = JSON.parse((await waitFile(projectFile)).toString('utf8'));
    assert.equal(p.format, 'molview-project');
    assert.equal(p.overlays.length, 1);
    assert.equal(p.measurements.length, 1);
    assert.match(p.notes, /Asetil/);
    await win.waitForFunction(() => !/•/.test(document.title));
    assert.match(await win.title(), /deneme\.molview — MolView/);
  });

  it('başka yapı açılıp proje yeniden açılınca her şey geri gelir', async () => {
    const { win } = ctx;
    await search(win, 'kafein');
    await waitForTitle(win, 'Kafein');
    await idle(win);
    const text = fs.readFileSync(projectFile, 'utf8');
    await win.evaluate((t) => window.M3D.project.open(t, null, 'deneme.molview'), text);
    await waitForTitle(win, 'Aspirin');
    const now = await win.evaluate(() => ({
      view: window.M3D.viewer.v.getView(),
      measures: window.M3D.viewer.measure.items.map((m) => m.text),
      rep: window.M3D.viewer.state.rep,
      overlays: window.M3D.viewer.overlays.length,
      notes: document.querySelector('#notes').value,
    }));
    assert.deepEqual(now.measures, saved.measures);
    assert.equal(now.rep, 'stick');
    assert.equal(now.overlays, 1);
    assert.match(now.notes, /Asetil/);
    // Kamera: kaydedilen dosyadaki görünüm (çakıştırma sonrası yakınlaşma animasyonu yavaş makinede sürüyor olabilir)
    const camera = JSON.parse(text).view.camera;
    now.view.forEach((x, i) => assert.ok(Math.abs(x - camera[i]) < 1e-3, `kamera ${i}: ${x} ≠ ${camera[i]}`));
    assert.match(await win.textContent('.scene-row small'), /RMSD/);
  });

  it('PNG 2× ve şeffaf arka plan', async () => {
    const { app, win } = ctx;
    const file = path.join(tmp, 'g.png');
    await stubSave(app, file);
    const css = await win.evaluate(() => {
      const c = window.M3D.viewer.v.getCanvas();
      return [c.width, c.height];
    });
    await win.click('#btn-export');
    await win.click('[data-scale="2"]');
    await win.check('#ex-transparent');
    await win.click('#ex-png');
    const png = await waitFile(file);
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    const w = png.readUInt32BE(16);
    const h = png.readUInt32BE(20);
    assert.ok(Math.abs(w - css[0] * 2) <= 2 && Math.abs(h - css[1] * 2) <= 2, `${w}×${h}, ekran ${css}`);
    assert.equal(png[25], 6, 'RGBA (renk türü 6)');
    // Köşe pikseli gerçekten saydam
    const alpha = await win.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = 4;
      c.height = 4;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, 4, 4, 0, 0, 4, 4);
      return g.getImageData(0, 0, 1, 1).data[3];
    }, png.toString('base64'));
    assert.equal(alpha, 0);
    // Ekrandaki çizim eski çözünürlüğüne döner
    assert.deepEqual(await win.evaluate(() => { const c = window.M3D.viewer.v.getCanvas(); return [c.width, c.height]; }), css);
  });

  it('STL: başlık, üçgen sayısı ve dosya boyu tutarlı', async () => {
    const { app, win } = ctx;
    const file = path.join(tmp, 'm.stl');
    await stubSave(app, file);
    await win.click('#ex-stl');
    const stl = await waitFile(file);
    const n = stl.readUInt32LE(80);
    assert.ok(n > 1000, `üçgen: ${n}`);
    assert.equal(stl.length, 84 + n * 50);
    assert.match(stl.toString('ascii', 0, 20), /MolView STL/);
    assert.match(await win.textContent('#ex-status'), /STL: .* üçgen/);
  });

  it('GLB: glTF 2.0 imzası ve geçerli JSON parçası', async () => {
    const { app } = ctx;
    const file = path.join(tmp, 'm.glb');
    await stubSave(app, file);
    await ctx.win.click('#ex-glb');
    const glb = await waitFile(file);
    assert.equal(glb.toString('ascii', 0, 4), 'glTF');
    assert.equal(glb.readUInt32LE(4), 2);
    assert.equal(glb.readUInt32LE(8), glb.length);
    const jlen = glb.readUInt32LE(12);
    const gltf = JSON.parse(glb.toString('utf8', 20, 20 + jlen));
    assert.equal(gltf.asset.version, '2.0');
    assert.ok(gltf.meshes[0].primitives.length > 0);
    assert.ok(gltf.meshes[0].primitives.some((p) => 'COLOR_0' in p.attributes), 'köşe renkleri');
  });

  it('PDF raporu', async () => {
    const { app, win } = ctx;
    const file = path.join(tmp, 'r.pdf');
    await stubSave(app, file);
    await win.click('#ex-pdf');
    const pdf = await waitFile(file, 90000);
    assert.equal(pdf.toString('ascii', 0, 5), '%PDF-');
    assert.ok(pdf.length > 20000, `PDF boyu ${pdf.length}`);
    await win.click('#ex-close');
  });

  it('bozuk proje dosyası anlaşılır hata verir', async () => {
    const { win } = ctx;
    const ok = await win.evaluate(() => window.M3D.project.open('{"format":"baska"}', null, 'x.molview'));
    assert.equal(ok, false);
    await win.waitForFunction(() => /MolView proje dosyası değil/.test(document.querySelector('#toast').textContent));
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
