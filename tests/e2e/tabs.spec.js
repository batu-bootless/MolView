'use strict';
// Molekül sekmeleri: açma, geçiş, kapatma, geri açma, saklama ve raporun kendi sekmesine bağlı kalması
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, idle, search, waitForTitle } = require('./harness');

const tabs = (win) => win.evaluate(() => M3D.docs.list.map((r) => r.title));
const tab = (n) => `#doc-tabs .tb-item:nth-child(${n})`;
const active = (win) => win.evaluate(() => M3D.docs.list.findIndex((r) => r.id === M3D.docs.active) + 1);
const menu = (ctx, action) => ctx.app.evaluate(({ BrowserWindow }, a) => BrowserWindow.getAllWindows().find((w) => /index\.html/.test(w.webContents.getURL())).webContents.send('menu', a), action);
async function open(win, q, title) { await search(win, q); await waitForTitle(win, title || q); }
async function go(win, n, title) { await win.click(`${tab(n)} .tb-tab`); await waitForTitle(win, title); }

describe('Molekül sekmeleri', { timeout: 300000 }, () => {
  let ctx; let win;
  before(async () => { ctx = await launch({ offline: true }); win = ctx.win; await idle(win); await waitForTitle(win, 'kafein'); });
  after(async () => { if (ctx) await ctx.app.close(); });

  it('yeni molekül yeni sekmede açılır; açık olan yeniden açılmaz', async () => {
    assert.deepEqual(await tabs(win), ['Kafein']);
    await open(win, 'aspirin');
    await open(win, '4HHB', 'deoxyhaemoglobin');
    assert.equal((await tabs(win)).length, 3);
    assert.equal(await win.getAttribute(`${tab(3)} .tb-tab`, 'aria-selected'), 'true');
    await open(win, 'aspirin');
    assert.equal((await tabs(win)).length, 3);
    assert.equal(await active(win), 2);
    await open(win, 'cid:2519', 'kafein');
    assert.equal(await active(win), 1, 'numarayla aranan da aynı sekmeye gider');
  });

  it('kamera, ölçüm, not, gösterim ve geri alma geçmişi sekmeye özeldir', async () => {
    await go(win, 2, 'aspirin');
    await win.click('[data-rep="stick"]');
    await win.evaluate(() => { M3D.viewer.v.rotate(60, 'y'); M3D.viewer.restoreMeasurement('distance', [0, 3]); });
    await win.evaluate(() => { document.querySelector('#notes-card').open = true; });
    await win.fill('#notes', 'aspirin notu');
    const cam = await win.evaluate(() => M3D.viewer.v.getView());
    await go(win, 1, 'kafein');
    assert.deepEqual(await win.evaluate(() => [M3D.viewer.measure.items.length, document.querySelector('#notes').value, M3D.viewer.state.rep]), [0, '', 'ballstick']);
    // Kurucuyla düzenle: geri alma bu sekmede kalır
    await win.evaluate(() => { M3D.BuilderUI.hydrogens(false); });
    const n = await win.evaluate(() => M3D.viewer.atoms.length);
    assert.equal(n, 14);
    assert.equal(await active(win), 1, 'düzenleme sekme açmaz');
    await go(win, 2, 'aspirin');
    const s = await win.evaluate(() => ({ m: M3D.viewer.measure.items.length, note: document.querySelector('#notes').value, rep: M3D.viewer.state.rep, cam: M3D.viewer.v.getView(), undo: M3D.BuilderUI.history().undo }));
    assert.deepEqual([s.m, s.note, s.rep, s.undo], [1, 'aspirin notu', 'stick', false]);
    s.cam.forEach((x, i) => assert.ok(Math.abs(x - cam[i]) < 1e-3, `kamera ${i}`));
    await go(win, 1, 'kafein');
    assert.equal(await win.evaluate(() => M3D.BuilderUI.history().undo), true);
    await win.evaluate(() => M3D.BuilderUI.undo());
    assert.equal(await win.evaluate(() => M3D.viewer.atoms.length), 24);
  });

  it('2B formül görünümü sekmeyle birlikte gelir', async () => {
    await win.click('.view-switch [data-view="2d"]');
    await go(win, 2, 'aspirin');
    assert.equal(await win.getAttribute('#stage', 'data-view'), '3d');
    await go(win, 1, 'kafein');
    assert.equal(await win.getAttribute('#stage', 'data-view'), '2d');
    await win.click('.view-switch [data-view="3d"]');
  });

  it('"+" boş sekme açar; aranan molekül o sekmeye gelir', async () => {
    await win.click('#doc-tabs .tb-add');
    await win.waitForSelector('#start-pane', { state: 'visible' });
    assert.equal(await win.evaluate(() => document.activeElement.id), 'search-input');
    assert.equal(await win.evaluate(() => M3D.viewer.atoms.length), 0);
    await win.click('#doc-tabs .tb-add');
    assert.equal((await tabs(win)).length, 4, 'boş sekme varken ikincisi açılmaz');
    await open(win, 'ibuprofen');
    assert.equal((await tabs(win)).length, 4);
    assert.equal(await win.isVisible('#start-pane'), false);
  });

  it('Çizerek başlama dışında "Boş molekül kur" yeni sekmede çalışır', async () => {
    await menu(ctx, 'edit:new');
    await win.waitForFunction(() => M3D.docs.list.length === 5 && M3D.viewer.atoms.length === 5);
    assert.equal(await win.evaluate(() => M3D.docs.get(M3D.docs.active).unsaved), true, 'kurulan molekül kaydedilmemiş sayılır');
  });

  it('kapatma: kaydedilmemişte sorar, vazgeçilebilir; geri aç eski hâline getirir', async () => {
    await win.click(`${tab(5)} .tb-x`);
    await win.waitForSelector('#tab-close-dialog[open]');
    await win.click('#tab-close-dialog [value="cancel"]');
    assert.equal((await tabs(win)).length, 5);
    await win.click(`${tab(5)} .tb-x`);
    await win.click('#tab-close-dialog [value="discard"]');
    await win.waitForFunction(() => M3D.docs.list.length === 4);
    await win.waitForFunction(() => /ibuprofen/i.test(document.querySelector('#info h2').textContent) || /İbuprofen/.test(document.querySelector('#info h2').textContent));
    // orta tık: kaydedilmiş/dokunulmamış sekme sormadan kapanır
    await win.click(`${tab(4)} .tb-tab`, { button: 'middle' });
    await win.waitForFunction(() => M3D.docs.list.length === 3);
    await menu(ctx, 'tab:reopen');
    await win.waitForFunction(() => M3D.docs.list.length === 4);
    await menu(ctx, 'tab:reopen');
    await win.waitForFunction(() => M3D.docs.list.length === 5 && M3D.viewer.atoms.length === 5);
  });

  it('sağ tık menüsü, klavye ve sürükleyerek sıralama', async () => {
    await win.click(`${tab(5)} .tb-tab`, { button: 'right' });
    await win.waitForSelector('.tb-menu');
    assert.equal(await win.locator('.tb-menu [role="menuitem"]').count(), 6);
    await win.keyboard.press('Escape');
    assert.equal(await win.locator('.tb-menu').count(), 0);
    await win.focus(`${tab(5)} .tb-tab`);
    await win.keyboard.press('Home');
    await win.keyboard.press('Enter');
    await waitForTitle(win, 'kafein');
    const before = await tabs(win);
    const a = await win.locator(tab(1)).boundingBox();
    const b = await win.locator(tab(2)).boundingBox();
    await win.mouse.move(a.x + 40, a.y + 15);
    await win.mouse.down();
    await win.mouse.move(a.x + 60, a.y + 15, { steps: 3 });
    await win.mouse.move(b.x + 50, b.y + 15, { steps: 8 });
    await win.mouse.up();
    const after = await tabs(win);
    assert.deepEqual(after.slice(0, 2), [before[1], before[0]]);
    assert.equal(await active(win), 2, 'etkin sekme aynı molekül kalır');
    await win.focus(`${tab(2)} .tb-tab`);
    await win.keyboard.press('Control+Shift+ArrowLeft');
    assert.deepEqual(await tabs(win), before);
    await menu(ctx, 'tab:next');
    await waitForTitle(win, 'aspirin');
    await menu(ctx, 'tab:prev');
    await waitForTitle(win, 'kafein');
  });

  it('hızlı kuantum sonucu ve iyileştirilen konumlar sekmede kalır', async () => {
    await win.evaluate(() => { M3D.QM.optimize = async (atoms) => ({ ok: true, energy: -42, homo: -9, lumo: -5, gap: 4, dipole: 3, atoms: atoms.map((a) => ({ ...a, x: a.x + 1 })), charges: atoms.map(() => 0.1) }); M3D.QM.available = () => true; });
    const x0 = await win.evaluate(() => M3D.viewer.atoms[0].x);
    const r = await win.evaluate(async () => {
      const b = document.createElement('button'); b.dataset.qm = ''; document.querySelector('#info').append(b);
      const box = document.querySelector('#qm-result') || Object.assign(document.createElement('div'), { id: 'qm-result' }); if (!box.isConnected) document.querySelector('#info').append(box);
      b.click(); await new Promise((r2) => setTimeout(r2, 300)); return M3D.viewer.atoms[0].x;
    });
    assert.ok(Math.abs(r - x0 - 1) < 1e-6);
    await go(win, 2, 'aspirin');
    await go(win, 1, 'kafein');
    assert.ok(Math.abs(await win.evaluate(() => M3D.viewer.atoms[0].x) - x0 - 1) < 1e-6);
    assert.equal(await win.evaluate(() => M3D.project.serialize().qm.energy), -42);
  });

  it('"aynı sekmede aç" ayarı: yeni sekme açılmaz, kaydedilmemiş iş varsa yine de korunur', async () => {
    const n = (await tabs(win)).length;
    await win.evaluate(() => { document.querySelector('#open-settings').click(); document.querySelector('#settings-form [name="newTab"]').checked = false; document.querySelector('#settings-save').click(); });
    await win.waitForFunction(() => !document.querySelector('#settings-dialog').open);
    await go(win, 4, 'ibuprofen');
    await open(win, 'parasetamol');
    assert.equal((await tabs(win)).length, n);
    await go(win, 2, 'aspirin'); // notu ve ölçümü var
    await open(win, 'benzen');
    assert.equal((await tabs(win)).length, n + 1);
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});

describe('Sekmelerin saklanması ve rapor bağı', { timeout: 300000 }, () => {
  const dirs = [];
  const mk = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-sekme-')); dirs.push(d); return d; };
  let open2 = null;
  after(async () => { if (open2) await open2.app.close().catch(() => {}); for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

  it('kapatılıp açılınca sekmeler, notlar ve etkin sekme geri gelir; zorla kapanmada da', async () => {
    const userData = mk();
    let c = await launch({ offline: true, userData });
    await idle(c.win); await waitForTitle(c.win, 'kafein');
    await open(c.win, 'aspirin');
    await c.win.evaluate(() => { document.querySelector('#notes-card').open = true; });
    await c.win.fill('#notes', 'saklanan not');
    await open(c.win, 'ibuprofen');
    await go(c.win, 2, 'aspirin');
    await c.app.close();
    assert.equal(fs.readdirSync(path.join(userData, 'sekmeler')).filter((f) => /^s.*\.json$/.test(f)).length, 3);

    c = await launch({ offline: true, userData });
    await idle(c.win); await waitForTitle(c.win, 'aspirin');
    assert.deepEqual(await tabs(c.win), ['Kafein', 'Aspirin', 'İbuprofen']);
    assert.equal(await c.win.inputValue('#notes'), 'saklanan not');
    await c.win.fill('#notes', 'ikinci not');
    await c.win.waitForTimeout(2600); // kendiliğinden yazılır
    c.app.process().kill('SIGKILL'); // elektrik kesilmiş gibi
    await new Promise((r) => setTimeout(r, 1500));
    // etkin sekmenin dosyası yarım kalmış olsun: yedek kullanılır
    const idx = JSON.parse(fs.readFileSync(path.join(userData, 'sekmeler', 'dizin.json'), 'utf8'));
    fs.writeFileSync(path.join(userData, 'sekmeler', `${idx.active}.json`), '{"v":1,"ent');

    c = await launch({ offline: true, userData });
    await idle(c.win); await waitForTitle(c.win, 'aspirin');
    assert.equal(await c.win.inputValue('#notes'), 'ikinci not');
    await go(c.win, 1, 'kafein');
    assert.deepEqual(c.errors, []);
    await c.app.close();
  });

  it('rapor penceresi açıkken sekme değişince yazılan rapor kendi sekmesinde kalır', async () => {
    const c = open2 = await launch({ offline: true, windows: true, userData: mk() });
    const { win } = c;
    await idle(win); await waitForTitle(win, 'kafein');
    await open(win, 'aspirin');
    const [rw] = await Promise.all([c.app.waitForEvent('window'), menu(c, 'view-report')]);
    await rw.waitForSelector('#report-pane');
    await win.evaluate(() => M3D.Report.setAll([{ id: 'r1', name: 'Aspirin raporu', html: '<p>aspirin metni</p>' }]));
    await win.evaluate(() => M3D.Report.open(M3D.Report.getAll()[0].id));
    await rw.waitForFunction(() => /aspirin metni/.test(document.querySelector('#rp-editor').textContent));
    await go(win, 1, 'kafein');
    assert.match(await rw.textContent('#rp-editor'), /aspirin metni/, 'yazılan rapor ekranda kalır');
    assert.equal(await win.evaluate(() => M3D.project.serialize().reports), undefined, 'kafein sekmesinin raporu yok');
    await rw.click('#rp-editor');
    await rw.keyboard.type('EK ');
    await win.waitForFunction(() => M3D.docs.list[1].unsaved);
    assert.equal(await win.evaluate(() => M3D.docs.list[0].unsaved), false);
    await go(win, 2, 'aspirin');
    assert.match(await win.evaluate(() => M3D.project.serialize().reports[0].html), /EK/);
    // Başka sekmeden rapor istenirse pencere o sekmenin raporlarına geçer
    await go(win, 1, 'kafein');
    await menu(c, 'view-report');
    await win.waitForFunction(() => M3D.Report.count() === 0);
    await go(win, 2, 'aspirin');
    await win.waitForFunction(() => /EK/.test((M3D.project.serialize().reports || [{ html: '' }])[0].html));
    assert.deepEqual(c.errors, []);
    await c.app.close();
  });
});
