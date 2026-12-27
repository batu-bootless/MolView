'use strict';
// Veriler sürüm güncellemesinde korunur: arayüz deposu yedeği, bozuk ayar dosyası, kurulum klasöründeki çalışma alanı
const { describe, it, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, idle } = require('./harness');

const roots = [];
const open = []; // açık uygulamalar: test düşse de kapatılır
async function start(opts) { const ctx = await launch(opts); open.push(ctx.app); return ctx; }
async function stop(ctx) { const i = open.indexOf(ctx.app); if (i >= 0) open.splice(i, 1); await ctx.app.close(); }
const mkroot = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-veri-')); roots.push(d); return d; };
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
async function waitFor(fn, timeout = 20000) {
  const t0 = Date.now();
  for (;;) {
    try { const v = fn(); if (v) return v; } catch { /* henüz yok */ }
    if (Date.now() - t0 > timeout) throw new Error('beklenen durum oluşmadı');
    await new Promise((r) => setTimeout(r, 200));
  }
}

describe('Veri koruma (güncellemede veriler kaybolmaz)', { timeout: 300000 }, () => {
  afterEach(async () => { while (open.length) await open.pop().close().catch(() => {}); });
  after(() => { for (const d of roots) fs.rmSync(d, { recursive: true, force: true }); });

  it('arayüz deposu silinirse kayıtlar userData yedeğinden geri gelir', async () => {
    const userData = mkroot();
    const env = { MOLVIEW_STORE_BACKUP_MS: '400' };
    let ctx = await start({ userData, env });
    await idle(ctx.win);
    await ctx.win.evaluate(() => {
      localStorage.setItem('molview.userFragments', JSON.stringify([{ name: 'Benim parçam', atoms: [['C', 0, 0, 0]] }]));
      localStorage.setItem('molview.report.userTemplates', JSON.stringify([{ id: 't1', name: 'Şablonum', html: '<p>x</p>' }]));
      localStorage.setItem('yabanci.anahtar', 'x');
    });
    const backup = path.join(userData, 'arayuz-deposu.json');
    await waitFor(() => { const b = readJson(backup); return b['molview.userFragments'] && b['molview.report.userTemplates']; });
    assert.ok(!('yabanci.anahtar' in readJson(backup)), 'yalnızca uygulamanın kayıtları yedeklenir');
    await stop(ctx);

    // Tarayıcı deposu silinmiş/bozulmuş gibi
    fs.rmSync(path.join(userData, 'Local Storage'), { recursive: true, force: true });
    ctx = await start({ userData, env });
    await idle(ctx.win);
    const got = await ctx.win.evaluate(() => ({
      frag: localStorage.getItem('molview.userFragments'),
      tpl: localStorage.getItem('molview.report.userTemplates'),
      other: localStorage.getItem('yabanci.anahtar'),
    }));
    assert.match(got.frag || '', /Benim parçam/);
    assert.match(got.tpl || '', /Şablonum/);
    assert.equal(got.other, null);
    assert.deepEqual(ctx.errors, []);
    await stop(ctx);
  });

  it('açık sekmeler ve tablo sayfaları: yarım yazılmış dosya yedekten okunur; ikisi de bozuksa silinmez, kenara ayrılır', async () => {
    const userData = mkroot();
    let ctx = await start({ userData, offline: true });
    await idle(ctx.win);
    await ctx.win.waitForFunction(() => /kafein/i.test(document.querySelector('#info h2')?.textContent || ''));
    await ctx.win.fill('#search-input', 'aspirin');
    await ctx.win.press('#search-input', 'Enter');
    await ctx.win.waitForFunction(() => document.querySelectorAll('#doc-tabs .tb-item').length === 2 && /aspirin/i.test(document.querySelector('#info h2')?.textContent || ''));
    await ctx.win.evaluate(() => M3D.table.saveSheet({ origin: 'x', name: 'Deney', head: ['a', 'b'], rows: [[1, 2], [3, 4]] }));
    await stop(ctx);
    const files = (d) => fs.readdirSync(path.join(userData, d)).filter((n) => /^(?!dizin|index)[^.]+\.json$/.test(n)).map((n) => path.join(userData, d, n));
    const tabs = files('sekmeler');
    assert.equal(tabs.length, 2);
    assert.ok(files('tablolar').length >= 1);
    // Güç kesintisi: asıl dosyalar yarım
    for (const f of [...tabs, ...files('tablolar')]) fs.writeFileSync(f, fs.readFileSync(f, 'utf8').slice(0, 40));
    ctx = await start({ userData, offline: true });
    await idle(ctx.win);
    await ctx.win.waitForFunction(() => document.querySelectorAll('#doc-tabs .tb-item').length === 2 && /aspirin/i.test(document.querySelector('#info h2')?.textContent || ''));
    await ctx.win.waitForFunction(() => M3D.table.sheets.some((s) => s.name === 'Deney' && s.count === 2));
    await ctx.win.click('#doc-tabs .tb-item:first-child .tb-tab');
    await ctx.win.waitForFunction(() => /kafein/i.test(document.querySelector('#info h2')?.textContent || ''));
    await stop(ctx);
    // Hem asıl dosya hem yedeği bozuk: uygulama açılır, dosyalar .bozuk adıyla durur
    for (const f of files('sekmeler')) { fs.writeFileSync(f, 'xx'); fs.writeFileSync(`${f}.yedek`, 'yy'); }
    ctx = await start({ userData, offline: true });
    await idle(ctx.win);
    await ctx.win.waitForFunction(() => !document.querySelector('#info')?.hidden && document.querySelectorAll('#doc-tabs .tb-item').length >= 1);
    await waitFor(() => fs.readdirSync(path.join(userData, 'sekmeler')).some((n) => /\.bozuk$/.test(n)));
    await stop(ctx);
  });

  it('settings.json bozuksa ayarlar (çalışma alanı yolu dahil) yedekten okunur', async () => {
    const userData = mkroot();
    const wsDir = path.join(mkroot(), 'Projelerim');
    fs.writeFileSync(path.join(userData, 'settings.json.yedek'), JSON.stringify({ workspaceDir: wsDir, compName: 'Laboratuvar A', userName: 'Ayşe' }));
    fs.writeFileSync(path.join(userData, 'settings.json'), '{"compName": "Laboratuvar A", "workspa'); // yarım yazılmış
    const ctx = await start({ userData });
    await idle(ctx.win);
    const s = await ctx.win.evaluate(() => window.desktop.getSettings());
    assert.equal(s.userName, 'Ayşe');
    assert.equal(s.workspaceDir, wsDir);
    assert.equal(s.compName, 'Laboratuvar A');
    const info = await ctx.win.evaluate(() => window.desktop.workspace.info());
    assert.equal(path.resolve(info.dir), path.resolve(wsDir));
    // asıl dosya onarılır
    assert.equal(readJson(path.join(userData, 'settings.json')).workspaceDir, wsDir);
    await stop(ctx);
  });

  it('kurulum klasörünün içindeki çalışma alanı açılışta dışarı taşınır ve seçilemez', async () => {
    const userData = mkroot();
    const base = mkroot();
    const inst = path.join(base, 'MolView');
    const inside = path.join(inst, 'Projeler');
    fs.mkdirSync(inst, { recursive: true });
    fs.writeFileSync(path.join(userData, 'settings.json'), JSON.stringify({ workspaceDir: inside, qmTempDir: path.join(inst, 'gecici') }));
    // Önceki sürüm: çalışma alanı kurulum klasörünün içinde, bir proje kaydedilmiş
    const first = await start({ userData });
    await idle(first.win);
    const text = JSON.stringify({ format: 'molview-project', version: 1, name: 'Aspirin', molecules: [] });
    await first.win.evaluate((t) => window.desktop.workspace.save({ name: 'Aspirin', text: t }), text);
    await stop(first);
    assert.equal(fs.readdirSync(inside).filter((n) => !n.startsWith('.')).length > 0, true);

    const ctx = await start({ userData, env: { MOLVIEW_INSTALL_DIR: inst } });
    await idle(ctx.win);
    const target = path.join(base, 'MolView Çalışma Alanı');
    const s = await ctx.win.evaluate(() => window.desktop.getSettings());
    assert.equal(path.resolve(s.workspaceDir), path.resolve(target));
    assert.equal(s.qmTempDir, '');
    assert.ok(fs.existsSync(path.join(target, '.molview-data')), 'çalışma alanı taşındı');
    assert.ok(!fs.existsSync(inside), 'kurulum klasöründe kalmadı');
    const list = await ctx.win.evaluate(() => window.desktop.workspace.list());
    assert.equal(list.length, 1);
    // Kurulum klasörü yeniden seçilemez (seçim penceresi kurulum klasörünü döndürür)
    await ctx.app.evaluate(({ dialog }, dir) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
      dialog.showMessageBox = async () => ({ response: 0 });
    }, path.join(inst, 'Yeni'));
    const r = await ctx.win.evaluate(() => window.desktop.workspace.setDir());
    assert.equal(r, null);
    const s2 = await ctx.win.evaluate(() => window.desktop.getSettings());
    assert.equal(path.resolve(s2.workspaceDir), path.resolve(target));
    await stop(ctx);
  });

  it('çalışma alanı boş açılırsa önceki çalışma alanı bulunur ve önerilir', async () => {
    const userData = mkroot();
    const base = mkroot();
    const old = path.join(base, 'Eski Çalışma Alanı');
    const { Workspace } = require('../../electron/workspace');
    const ws = new Workspace(old);
    await ws.save({ name: 'Kafein', text: JSON.stringify({ format: 'molview-project', version: 1, name: 'Kafein', molecules: [] }) });
    const ctx = await start({ userData, env: { MOLVIEW_FIND_WS: '1', MOLVIEW_FIND_WS_MS: '2500', MOLVIEW_INSTALL_DIR: path.join(base, 'MolView') } });
    const asked = [];
    await ctx.app.evaluate(({ dialog }) => {
      global.__asked = [];
      dialog.showMessageBox = async (_w, o) => { global.__asked.push(o.detail || ''); return { response: 0 }; };
    });
    await idle(ctx.win, { panels: false });
    const t0 = Date.now();
    let s;
    while (Date.now() - t0 < 20000) {
      s = await ctx.win.evaluate(() => window.desktop.getSettings());
      if (s.workspaceDir) break;
      await new Promise((r) => setTimeout(r, 300));
    }
    asked.push(...(await ctx.app.evaluate(() => global.__asked)));
    assert.equal(path.resolve(s.workspaceDir), path.resolve(old));
    assert.match(asked[0], /Eski Çalışma Alanı/);
    assert.equal((await ctx.win.evaluate(() => window.desktop.workspace.list())).length, 1);
    await stop(ctx);
  });

  it('yarım kalmış güncellemenin geçici klasöründe kalan çalışma alanı kalıcı bir yere taşınarak açılır', async () => {
    const userData = mkroot();
    const base = mkroot();
    const old = path.join(base, 'Guncelleme-MolView', 'gecici', 'nsq1.tmp', 'old-install', 'Projelerim');
    const { Workspace } = require('../../electron/workspace');
    await new Workspace(old).save({ name: 'Aspirin', text: JSON.stringify({ format: 'molview-project', version: 1, name: 'Aspirin', molecules: [] }) });
    const ctx = await start({ userData, env: { MOLVIEW_FIND_WS: '1', MOLVIEW_FIND_WS_MS: '2500', MOLVIEW_INSTALL_DIR: path.join(base, 'MolView') } });
    await ctx.app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0 }); });
    await idle(ctx.win, { panels: false });
    const t0 = Date.now();
    let s;
    while (Date.now() - t0 < 20000) {
      s = await ctx.win.evaluate(() => window.desktop.getSettings());
      if (s.workspaceDir) break;
      await new Promise((r) => setTimeout(r, 300));
    }
    const target = path.join(base, 'MolView Çalışma Alanı (kurtarılan)');
    assert.equal(path.resolve(s.workspaceDir), path.resolve(target));
    assert.ok(!fs.existsSync(old), 'geçici klasörden taşındı');
    assert.equal((await ctx.win.evaluate(() => window.desktop.workspace.list())).length, 1);
    await stop(ctx);
  });
});
