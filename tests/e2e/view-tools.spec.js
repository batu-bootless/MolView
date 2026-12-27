'use strict';
/*
 * Görüntüleme ve seçim araçları (internetsiz):
 *  - sağ paneldeki açık kartlar içerikleri kadar yer kaplar
 *  - koordinat eksenleri, sis, önden kesme; yakınlaştırmadan sonra korunur, kapatılınca eski hâline döner
 *  - dikdörtgenle atom seçimi (Shift, Ctrl, sağ tuşla döndürme), seçimi genişletme, proteinde kalıntı
 *  - Newman izdüşümü: sürgü sahneyi önizler, Kapat geri alır, Uygula geometriyi değiştirir; bakış yönü
 *  - yapıları yan yana karşılaştırma: birlikte dönme, ortak ölçüm, PNG kaydı
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ribbon, launch, waitForTitle, idle, search, waitFile, glide } = require('./harness');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-view-'));

describe('Görüntüleme ve seçim araçları', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1440, height: 900 });
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  const slide = (sel, v) => ctx.win.evaluate(([s, x]) => { const e = document.querySelector(s); e.value = String(x); e.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
  const sel = () => ctx.win.evaluate(() => M3D.BuilderUI._sel());
  const shot = async (name) => { if (process.env.MOLVIEW_SHOTS) await ctx.win.screenshot({ path: path.join(process.env.MOLVIEW_SHOTS, `${name}.png`) }); };
  /** Beyaz zeminde boyanan piksel sayısı. */
  const ink = () => ctx.win.evaluate(() => {
    const s = M3D.viewer.v.getCanvas();
    const c = document.createElement('canvas');
    c.width = 200; c.height = 180;
    const g = c.getContext('2d', { willReadFrequently: true });
    M3D.viewer.v.render();
    g.drawImage(s, 0, 0, 200, 180);
    const d = g.getImageData(0, 0, 200, 180).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 735) n += 1;
    return n;
  });
  /** Sahnede oranla verilen dikdörtgeni sürükler. */
  async function drag([x0, y0, x1, y1], { key = null, button = 'left' } = {}) {
    const { win } = ctx;
    const r = await win.evaluate(() => { const b = document.querySelector('#viewer').getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; });
    const at = (x, y) => [r[0] + r[2] * x, r[1] + r[3] * y];
    if (key) await win.keyboard.down(key);
    await win.mouse.move(...at(x0, y0));
    await win.mouse.down({ button });
    await win.mouse.move(...at((x0 + x1) / 2, (y0 + y1) / 2));
    await win.mouse.move(...at(x1, y1));
    await win.mouse.up({ button });
    if (key) await win.keyboard.up(key);
  }

  it('sağ paneldeki açık kartlar sıkışmaz', async () => {
    const low = await ctx.win.$$eval('#info-panel > details.card[open]', (c) => c.filter((x) => !x.hidden && x.offsetHeight < x.scrollHeight - 2).map((x) => `${x.id || x.querySelector('summary').textContent} ${x.offsetHeight} < ${x.scrollHeight}`));
    assert.deepEqual(low, []);
    assert.ok(await ctx.win.$$eval('#info-panel > details.card[open]', (c) => c.some((x) => x.offsetHeight > 200)));
  });

  it('eksenler, sis ve önden kesme', async () => {
    const { win } = ctx;
    const slab = () => win.evaluate(() => M3D.viewer.v.getSlab());
    const fog = () => win.evaluate(() => [M3D.viewer.v.fogStart, M3D.viewer.v.fogEnd]);
    await win.click('[data-bg="#ffffff"]');
    const s0 = await slab();
    const f0 = await fog();
    await win.check('#opt-axes');
    assert.deepEqual(await win.evaluate(() => [M3D.viewer.axisShapes.length, M3D.viewer.axisEnds.map((x) => x.name).join('')]), [3, 'xyz']);
    await win.uncheck('#opt-axes');
    assert.equal(await win.evaluate(() => M3D.viewer.axisShapes.length), 0);

    const full = await ink();
    await slide('#opt-clip', 60);
    const cut = await slab();
    assert.ok(cut.near > 0 && cut.near < cut.far, JSON.stringify(cut));
    const less = await ink();
    assert.ok(less < 0.9 * full, `${less} / ${full}`);
    await win.click('#btn-reset'); // yakınlaştırma kütüphanenin kesme sınırlarını sıfırlar
    await glide(win, 700);
    assert.ok((await slab()).near > 0, 'kesme korunur');
    await slide('#opt-clip', 0);
    assert.ok(Math.abs((await slab()).near - s0.near) < 0.5, 'eski sınırlar');
    assert.ok(Math.abs(await ink() - full) < 0.06 * full);

    await slide('#opt-fog', 100);
    const f1 = await fog();
    assert.ok(Math.abs(f1[0]) < 1e-9 && Math.abs(f1[1] - 1) < 1e-9, String(f1));
    await slide('#opt-fog', 0);
    assert.deepEqual(await fog(), f0);
    // Yeni yapı kesilmiş açılmaz
    await slide('#opt-clip', 40);
    await search(win, 'aspirin');
    await waitForTitle(win, 'Aspirin');
    await idle(win);
    assert.deepEqual(await win.evaluate(() => [M3D.viewer.state.clip, document.querySelector('#opt-clip').value]), [0, '0']);
  });

  it('dikdörtgenle seçim: değiştirir, ekler, çıkarır; sağ tuş döndürür; genişletme', async () => {
    const { win } = ctx;
    await ribbon(win, 'p-filter'); // süzgeç çubuğu sahnenin sol üst köşesinde: sürükleme oradan başlayacak
    await ribbon(win, 'box');
    assert.equal(await win.getAttribute('#ts-box', 'aria-pressed'), 'true');
    assert.match(await win.textContent('#tool-hint span'), /Sürükleyerek seçin/);
    await drag([0.02, 0.02, 0.98, 0.98]);
    assert.equal((await sel()).length, 21);
    assert.equal(await win.textContent('#build-sel'), '21 atom seçili: 1-21');
    await drag([0.02, 0.02, 0.5, 0.98], { key: 'Control' });
    const right = await sel();
    assert.ok(right.length > 2 && right.length < 21, String(right));
    await drag([0.02, 0.02, 0.5, 0.98]);
    const left = await sel();
    assert.equal(left.length + right.length, 21);
    await drag([0.5, 0.02, 0.98, 0.98], { key: 'Shift' });
    assert.equal((await sel()).length, 21);
    await shot('secim');

    const q = () => win.evaluate(() => M3D.viewer.v.getView().slice(4));
    const q0 = await q();
    await drag([0.4, 0.4, 0.6, 0.5], { button: 'right' });
    assert.notDeepEqual(await q(), q0);
    assert.equal((await sel()).length, 21, 'döndürme seçimi değiştirmez');

    await win.click('#sel-none');
    assert.equal(await win.isVisible('#sel-more'), false);
    // Boş yere değil atoma tıklama: tek atom
    const p = await win.evaluate(() => {
      const pts = M3D.viewer.screenPoints();
      const i = pts.findIndex((a, k) => M3D.viewer.atoms[k].elem === 'O' && pts.every((b, j) => j === k || Math.hypot(a.x - b.x, a.y - b.y) > 26));
      return i < 0 ? null : { i, x: pts[i].x, y: pts[i].y };
    });
    if (p) {
      await win.mouse.click(p.x, p.y);
      await win.waitForFunction(() => M3D.BuilderUI._sel().length === 1, null, { timeout: 5000 });
      assert.deepEqual(await sel(), [p.i]);
    } else await win.evaluate(() => M3D.BuilderUI.select([M3D.viewer.atoms.findIndex((a) => a.elem === 'O')]));
    await win.click('[data-grow="bonds"]');
    const nb = (await sel()).length;
    assert.ok(nb >= 2 && nb <= 3);
    await win.click('[data-grow="fragment"]');
    assert.equal((await sel()).length, 21);
    await win.click('[data-grow="invert"]');
    assert.equal((await sel()).length, 0);
    await win.evaluate(() => M3D.BuilderUI.select([M3D.viewer.atoms.findIndex((a) => a.elem === 'O')]));
    await win.click('[data-grow="element"]');
    assert.equal((await sel()).length, 4);
    await win.fill('#sel-dist', '1.6');
    await win.click('[data-grow="near"]');
    assert.ok((await sel()).length > 6);
    // Hidrojenler gizliyken seçilmez
    await win.uncheck('#opt-h');
    await win.click('[data-grow="all"]');
    assert.equal((await sel()).length, 13);
    await win.check('#opt-h');

    await win.keyboard.press('Escape');
    assert.equal(await win.evaluate(() => M3D.BuilderUI.boxing), false);
    assert.equal((await sel()).length, 13, 'araçtan çıkınca seçim kalır');
    // Shift ile dörtten çok atom; düz tıklama son dört atomu tutar
    await win.click('#sel-none');
    await win.click('#build-toggle');
    const pick = (i, shiftKey) => win.evaluate(([k, s]) => M3D.viewer.pick(M3D.viewer.atoms[k], { shiftKey: s }), [i, shiftKey]);
    for (const i of [0, 1, 2, 3]) await pick(i, false);
    await pick(4, true);
    assert.deepEqual(await sel(), [0, 1, 2, 3, 4]);
    assert.equal(await win.isVisible('#build-ic'), false);
    await pick(4, false);
    await pick(5, false);
    assert.deepEqual(await sel(), [1, 2, 3, 5]);
    await win.click('#build-toggle');
  });

  it('Newman: sürgü önizler, Kapat geri alır, Uygula değiştirir; o yönden bakış', async () => {
    const { win } = ctx;
    await search(win, 'dopamin');
    await waitForTitle(win, 'Dopamin');
    await idle(win);
    const xyz = () => win.evaluate(() => M3D.viewer.atoms.map((a) => [a.x, a.y, a.z]));
    const x0 = await xyz();
    await win.evaluate(() => { document.querySelector('#build-card').open = true; });
    if (await win.getAttribute('#build-toggle', 'aria-pressed') !== 'true') await win.click('#build-toggle');
    await win.click('#build-newman');
    await win.waitForSelector('.newman-dialog[open]');
    // Kutuda ilk sırada iki ucu da ağır atomlu tek bağ
    const bond = await win.$eval('.newman-top select', (s) => s.selectedOptions[0].textContent);
    assert.match(bond, /^C\d+–C\d+$/);
    assert.ok(await win.locator('.newman-pic svg line').count() >= 5);
    await slide('.newman-rot input', 35);
    const x1 = await xyz();
    assert.notDeepEqual(x1, x0);
    await win.locator('.newman-dialog button', { hasText: 'Kapat' }).click();
    await win.waitForSelector('.newman-dialog', { state: 'detached' });
    assert.deepEqual(await xyz(), x0, 'Kapat önizlemeyi geri alır');

    await win.click('#build-newman');
    await slide('.newman-rot input', 35);
    const row = await win.$eval('.newman-table tr.on', (r) => r.cells[0].textContent);
    assert.equal(await win.$eval('.newman-table tr.on', (r) => r.cells[1].textContent), '35,0°');
    assert.match(await win.$eval('.newman-table tr.on', (r) => r.cells[2].textContent), /gauche/);
    const ids = row.match(/\d+/g).map((k) => Number(k) - 1);
    await win.locator('.newman-dialog button', { hasText: '3B’de bu yönden bak' }).click();
    const scr = await win.evaluate(([, j, k]) => { const a = M3D.viewer.atoms; const p = M3D.viewer.v.modelToScreen([a[j], a[k]].map((q) => ({ x: q.x, y: q.y, z: q.z }))); return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); }, ids);
    assert.ok(scr < 3, `bağın iki atomu üst üste: ${scr}`);
    await shot('newman');
    await win.locator('.newman-dialog button', { hasText: 'Uygula' }).click();
    await win.waitForSelector('.newman-dialog', { state: 'detached' });
    const deg = () => win.evaluate((q) => M3D.Build.dihedral(M3D.BuilderUI.currentModel(), ...q), ids);
    assert.ok(Math.abs(await deg() - 35) < 0.1);
    await win.click('#build-undo');
    assert.ok(Math.abs(await deg() - 35) > 1, 'geri alınabilir');
    // Ölçüm listesinden: dihedral ölçümünün düğmesi aynı bağı açar
    await win.evaluate((q) => { M3D.viewer.restoreMeasurement('dihedral', q); }, ids);
    await win.click('[data-newman]');
    assert.equal(await win.$eval('.newman-table tr.on', (r) => r.cells[0].textContent), row);
    await ctx.app.evaluate(({ dialog }, d) => { dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: `${d}/${String(o.defaultPath).split(/[\\/]/).pop()}` }); }, tmp);
    await win.locator('.newman-dialog button', { hasText: 'SVG' }).click();
    await win.locator('.newman-dialog button', { hasText: 'PNG' }).click();
    const t0 = Date.now();
    while (fs.readdirSync(tmp).length < 2 && Date.now() - t0 < 10000) await win.waitForTimeout(100);
    const files = fs.readdirSync(tmp).sort();
    assert.equal(files.length, 2, files.join());
    assert.match((await waitFile(path.join(tmp, files[1]))).toString('utf8'), /^<svg /);
    assert.equal((await waitFile(path.join(tmp, files[0]))).subarray(1, 4).toString(), 'PNG');
    await win.locator('.newman-dialog button', { hasText: 'Kapat' }).click();
  });

  it('yan yana: birlikte döner, ortak ölçüm, PNG; kapanınca çizim yüzeyi bırakılır', async () => {
    const { win } = ctx;
    await search(win, 'aspirin');
    await waitForTitle(win, 'Aspirin');
    await idle(win);
    await win.fill('#search-input', 'salisilik asit');
    await win.click('#search-add');
    await win.waitForFunction(() => document.querySelectorAll('.scene-row[data-ov]').length === 1, null, { timeout: 60000 });
    await idle(win);
    await win.click('#scene-side');
    const state = () => win.evaluate(() => M3D.MultiView.active.state());
    await win.waitForFunction(() => { const a = M3D.MultiView.active; return a && a.state().shown.length === 2; }, null, { timeout: 20000 });
    await win.evaluate(() => M3D.MultiView.active.ready); // bölmeler eklendikten sonra hizalama sürer
    let s = await state();
    assert.deepEqual(s.grid, [1, 2]);
    assert.ok(s.shown[1].rmsd > 0 && s.shown[1].rmsd < 1, String(s.shown[1].rmsd));
    assert.ok(Math.abs(s.shown[0].view[3] - s.shown[1].view[3]) < 1e-6, 'aynı yakınlık');
    const r = await win.evaluate(() => { const b = document.querySelector('.mv-view').getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; });
    const turn = async () => {
      await win.mouse.move(r[0] + r[2] * 0.2, r[1] + r[3] * 0.85);
      await win.mouse.down();
      await win.mouse.move(r[0] + r[2] * 0.3, r[1] + r[3] * 0.75);
      await win.mouse.move(r[0] + r[2] * 0.35, r[1] + r[3] * 0.7);
      await win.mouse.up();
    };
    await turn();
    s = await state();
    const far = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));
    assert.ok(far(s.shown[0].view.slice(4), [0, 0, 0, 1]) > 0.05);
    assert.ok(far(s.shown[0].view.slice(4), s.shown[1].view.slice(4)) < 1e-9, 'birlikte döner');
    await win.uncheck('[data-mv-opt="sync"]');
    await turn();
    s = await state();
    assert.ok(far(s.shown[0].view.slice(4), s.shown[1].view.slice(4)) > 0.05, 'yalnız bir bölme');
    await win.check('[data-mv-opt="sync"]');
    s = await state();
    assert.ok(far(s.shown[0].view.slice(4), s.shown[1].view.slice(4)) < 1e-9);
    await win.evaluate(() => { M3D.MultiView.active.pick(0); M3D.MultiView.active.pick(1); });
    const cap = await win.$$eval('.mv-cap .mv-meas', (x) => x.map((e) => e.textContent));
    assert.equal(cap.length, 2);
    for (const c of cap) assert.match(c, /^[A-Z][a-z]?1–[A-Z][a-z]?2 \d+,\d{3} Å$/);
    await shot('yan-yana');
    await win.locator('.mv-dialog button', { hasText: 'PNG' }).click();
    const f = path.join(tmp, 'yan-yana.png');
    assert.ok((await waitFile(f)).length > 8000);
    // Tek yapı kalınca ipucu görünür
    await win.locator('.mv-item input').nth(1).uncheck();
    await win.waitForFunction(() => M3D.MultiView.active.state().shown.length === 1);
    assert.equal(await win.isVisible('.mv-empty'), true);
    // Aç-kapa: her seferinde yüzey geri verilir (tarayıcı sınırı 16)
    for (let i = 0; i < 18; i++) {
      await win.evaluate(async () => { M3D.MultiView.active && M3D.MultiView.active.close(); document.querySelector('#scene-side').click(); await M3D.MultiView.active.ready; });
    }
    await win.locator('.mv-dialog button', { hasText: 'Kapat' }).click();
    await win.waitForSelector('.mv-dialog', { state: 'detached' });
    assert.ok(await ink() > 800, 'ana sahne yaşıyor');
  });

  it('protein: dikdörtgen seçim, bütün kalıntı ve yakındaki kalıntılar', async () => {
    const { win } = ctx;
    await search(win, 'pdb:1MBN');
    await idle(win);
    await win.waitForFunction(() => M3D.viewer.info.isMacro, null, { timeout: 60000 });
    await win.evaluate(() => { document.querySelector('#build-card').open = true; });
    assert.equal(await win.isVisible('[data-grow="residue"]'), false, 'seçim yokken genişletme kapalı');
    const i = await win.evaluate(() => { const k = M3D.viewer.atoms.findIndex((a) => a.atom === 'CA' && a.resi === 64); M3D.BuilderUI.select([k]); return k; });
    await win.click('[data-grow="residue"]');
    const his = await win.evaluate(() => M3D.BuilderUI._sel().map((k) => `${M3D.viewer.atoms[k].resn}${M3D.viewer.atoms[k].resi}`));
    assert.ok(his.length === 10 && new Set(his).size === 1 && his[0] === 'HIS64', his.join());
    assert.ok((await sel()).includes(i));
    await win.fill('#sel-dist', '4');
    await win.click('[data-grow="near"]');
    const near = await win.evaluate(() => { const A = M3D.viewer.atoms; const s = new Set(M3D.BuilderUI._sel()); const key = (a) => `${a.chain}|${a.resi}`; const r = new Set([...s].map((k) => key(A[k]))); return { n: s.size, whole: A.every((a, k) => !r.has(key(a)) || s.has(k) || !M3D.viewer.isVisible(a)), hem: [...s].some((k) => A[k].resn === 'HEM') }; });
    assert.ok(near.n > 40 && near.whole && near.hem, JSON.stringify(near));
    await ribbon(win, 'box');
    await drag([0.01, 0.01, 0.99, 0.99]);
    assert.ok((await sel()).length > 1000);
    await win.keyboard.press('Escape');
    await win.click('#sel-none');
    assert.deepEqual(ctx.errors, []);
  });

  it('yan yana: dosyadan eklenen protein dizi hizasıyla aynı yöne getirilir; okunamayan dosya bildirilir', async () => {
    const { win, app } = ctx;
    // Sahnedeki proteinin uçları kesilmiş, 90° döndürülmüş ve ötelenmiş kopyası
    const pdb = await win.evaluate(() => {
      const p = (v, n) => String(v).padStart(n);
      return `${M3D.viewer.atoms.filter((a) => !a.hetflag && a.resi >= 6 && a.resi <= 145).map((a, i) => `ATOM  ${p(i + 1, 5)} ${` ${a.atom}`.padEnd(4).slice(0, 4)} ${p(a.resn, 3)} ${a.chain || 'A'}${p(a.resi, 4)}    ${p((-a.y + 30).toFixed(3), 8)}${p((a.x - 12).toFixed(3), 8)}${p((a.z + 7).toFixed(3), 8)}  1.00 10.00          ${p(a.elem, 2)}`).join('\n')}\nEND\n`;
    });
    const file = path.join(tmp, 'kesilmis.pdb');
    fs.writeFileSync(file, pdb);
    const choose = (f) => app.evaluate(({ dialog }, x) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [x] }); }, f);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu', 'multi-view')); // sahnede tek yapı: menüden açılır
    await win.waitForFunction(() => M3D.MultiView.active && M3D.MultiView.active.state().shown.length === 1, null, { timeout: 20000 });
    await choose(file);
    await win.locator('.mv-dialog button', { hasText: 'Dosyadan ekle' }).click();
    await win.waitForFunction(() => { const s = M3D.MultiView.active.state().shown; return s.length === 2 && s[1].rmsd != null; }, null, { timeout: 30000 });
    const s = await win.evaluate(() => M3D.MultiView.active.state());
    assert.equal(s.shown[1].natoms, pdb.trim().split('\n').length - 1);
    assert.ok(s.shown[1].rmsd < 0.01, String(s.shown[1].rmsd));
    // Aynı kalıntının Cα'sı iki bölmede aynı yerde
    const gap = await win.evaluate(() => { const [a, b] = M3D.MultiView.active.cells().map((v) => v.selectedAtoms({ atom: 'CA', resi: 77 })[0]); return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); });
    assert.ok(gap < 0.02, String(gap));
    assert.match(await win.innerText('.mv-caps'), /kesilmis[\s\S]*RMSD 0,00\d Å/);
    await shot('yan-yana-protein');
    const bad = path.join(tmp, 'bozuk.pdb');
    fs.writeFileSync(bad, 'yapı içermeyen metin\n');
    await choose(bad);
    await win.locator('.mv-dialog button', { hasText: 'Dosyadan ekle' }).click();
    await win.waitForFunction(() => { const x = document.querySelector('#toast'); return x && !x.hidden && /okunamadı|bulunamadı|tanınmadı|atom/i.test(x.textContent); }, null, { timeout: 10000 });
    assert.equal(await win.evaluate(() => M3D.MultiView.active.state().shown.length), 2, 'eldekiler korunur');
    await win.locator('.mv-dialog button', { hasText: 'Kapat' }).click();
    await win.waitForSelector('.mv-dialog', { state: 'detached' });
    assert.deepEqual(ctx.errors, []);
  });
});
