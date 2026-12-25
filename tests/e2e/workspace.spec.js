'use strict';
/*
 * Çalışma Alanı yöneticisi (diskte gerçek klasörler, belge numarası):
 *   boş durum → yeni klasör + şablondan klasör yapısı → klasöre Yeni proje (okunur dosya adı + belge no) →
 *   kartta önizleme/rozet → arama/süzme → dossier düzenle → başka yapıdan projeyi aç →
 *   Ctrl+S doğrudan çalışma alanına yazar → liste görünümü → çoklu seçim + Taşı → doküman ana listesi (Excel) →
 *   yeniden başlatınca kalıcılık → boş klasörü sil → projeyi sil.
 * Çalışma klasörü testlerde userData/workspace altındadır (izole geçici klasör).
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle, search } = require('./harness');

const keep = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-ws-e2e-'));
const wsDir = path.join(keep, 'workspace');
const thumbsDir = path.join(wsDir, '.molview-data', 'thumbs');
const DOC_RE = /^MV-\d{4}-0001$/;

async function openManager(win) {
  const open = await win.evaluate(() => !!(document.querySelector('#workspace-dialog') || {}).open);
  if (!open) await win.click('#open-workspace');
  await win.waitForSelector('#workspace-dialog[open]', { timeout: 30000 });
}
const closeManager = (win) => win.evaluate(() => document.querySelector('#workspace-dialog').close());
async function waitToast(win, re, timeout = 30000) {
  await win.waitForFunction((r) => new RegExp(r).test(document.querySelector('#toast').textContent), re.source, { timeout });
}
const cardCount = (win) => win.evaluate(() => document.querySelectorAll('#ws-grid .ws-card').length);
// Projenin diskteki yeri (çalışma alanına göre), kayıttan
const recPath = (win, id) => win.evaluate(async (i) => (await window.desktop.workspace.list()).find((r) => r.id === i)?.path, id);
async function clickTreeNode(win, label) {
  await win.click(`#ws-tree .ws-node:has(.ws-node-name:text-is("${label}"))`);
  await win.waitForFunction((l) => document.querySelector('#ws-tree .ws-node.is-current .ws-node-name')?.textContent === l, label, { timeout: 10000 });
}

describe('Çalışma Alanı yöneticisi', { timeout: 600000 }, () => {
  let ctx;
  let savedId;
  let docNo;
  before(async () => {
    ctx = await launch({ offline: true, userData: keep });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => {
    if (ctx) await ctx.app.close().catch(() => {});
    fs.rmSync(keep, { recursive: true, force: true });
  });

  it('masaüstünde "Çalışma Alanı" düğmesi görünür ve yönetici boş açılır', async () => {
    const { win } = ctx;
    assert.equal(await win.isVisible('#open-workspace'), true);
    await openManager(win);
    assert.equal(await win.isVisible('#ws-empty'), true);
    assert.equal(await cardCount(win), 0);
    assert.equal(await win.isVisible('#ws-tree .ws-node.is-current'), true); // kök seçili
    // Pencere uygulama penceresine sığar (her kenardan 12 px içeride); sayfa kaydırılamaz
    const r = await win.evaluate(() => {
      const b = document.querySelector('#workspace-dialog').getBoundingClientRect();
      return { l: b.left, t: b.top, r: innerWidth - b.right, b: innerHeight - b.bottom };
    });
    for (const [k, v] of Object.entries(r)) assert.ok(Math.abs(v - 12) <= 1, `kenar boşluğu ${k}: ${v}`);
  });

  it('kapalı yönetici sayfayı kaydırılabilir yapmaz', async () => {
    const { win } = ctx;
    await closeManager(win);
    const s = await win.evaluate(() => ({ sh: document.scrollingElement.scrollHeight, ch: document.scrollingElement.clientHeight, vis: document.querySelector('#workspace-dialog').getBoundingClientRect().height }));
    assert.equal(s.vis, 0, 'kapalı pencere yer kaplamaz');
    assert.ok(s.sh <= s.ch, `sayfa yüksekliği ${s.sh} > ${s.ch}`);
    await openManager(win);
  });

  it('yeni klasör: ağaçta ve diskte görünür; geçersiz ad hata verir', async () => {
    const { win } = ctx;
    await win.click('#ws-new-folder');
    await win.waitForSelector('#ws-folder-dialog[open]', { timeout: 10000 });
    await win.fill('#wsf-name', 'kötü:ad');
    await win.click('#wsf-ok');
    await win.waitForSelector('#wsf-error:not([hidden])', { timeout: 10000 });
    assert.match(await win.textContent('#wsf-error'), /kullanılamaz/);
    await win.fill('#wsf-name', 'Müşteri A');
    await win.click('#wsf-ok');
    await waitToast(win, /Klasör oluşturuldu: Müşteri A/);
    await win.waitForFunction(() => !document.querySelector('#ws-folder-dialog').open);
    assert.ok(fs.statSync(path.join(wsDir, 'Müşteri A')).isDirectory(), 'klasör diskte');
    // yeni klasör seçili konuma geçer, yol çubuğunda görünür
    assert.equal(await win.textContent('#ws-crumbs .ws-crumb.is-current'), 'Müşteri A');
  });

  it('şablondan klasör yapısı: madde dossier bölümleri oluşturulur', async () => {
    const { win } = ctx;
    await clickTreeNode(win, 'Çalışma alanı');
    await win.click('#ws-template');
    await win.waitForSelector('#ws-folder-dialog[open] .wsf-tpl', { timeout: 10000 });
    await win.check('input[name="wsf-tpl"][value="madde"]');
    await win.waitForSelector('#wsf-name-field:not([hidden])');
    assert.equal(await win.textContent('#wsf-name-label'), 'Madde adı');
    await win.fill('#wsf-name', 'Etanol');
    await win.click('#wsf-ok');
    await waitToast(win, /Klasör yapısı oluşturuldu/);
    assert.ok(fs.existsSync(path.join(wsDir, 'Etanol', '07 Toksikolojik Bilgiler')), 'dossier bölümü diskte');
    await win.waitForFunction(() => document.querySelectorAll('#ws-subfolders .ws-subfolder').length === 10, null, { timeout: 10000 });
    assert.equal(await win.textContent('#ws-crumbs .ws-crumb.is-current'), 'Etanol');
  });

  it('klasöre Yeni proje: okunur dosya adı, belge numarası ve önizleme yazılır', async () => {
    const { win } = ctx;
    await clickTreeNode(win, 'Müşteri A');
    await closeManager(win);
    await search(win, 'aspirin');
    await waitForTitle(win, 'Aspirin');
    await idle(win);
    await openManager(win);
    assert.equal(await win.textContent('#ws-tree .ws-node.is-current .ws-node-name'), 'Müşteri A'); // konum korunur

    await win.click('#ws-new');
    await win.waitForSelector('#dossier-dialog[open]', { timeout: 15000 });
    assert.match(await win.textContent('#dossier-where'), /Müşteri A/);
    await win.fill('#dossier-name', 'Aspirin dosyası');
    await win.fill('#dossier-substance', 'Asetilsalisilik asit');
    await win.fill('#dossier-cas', '50-78-2');
    await win.fill('#dossier-code', 'INT-001');
    await win.fill('#dossier-owner', 'Dr. Yılmaz');
    await win.selectOption('#dossier-status', 'incelemede');
    await win.fill('#dossier-tags', 'ağrı kesici, QC');
    await win.click('#dossier-save');
    await waitToast(win, /Proje çalışma alanına kaydedildi: MV-/);

    await win.waitForSelector('#ws-grid .ws-card', { timeout: 15000 });
    assert.equal(await win.textContent('.ws-card .ws-name'), 'Aspirin dosyası');
    docNo = (await win.textContent('.ws-card .ws-docno')).trim();
    assert.match(docNo, DOC_RE);
    assert.match(await win.textContent('.ws-card .ws-badge'), /İncelemede/);
    assert.match(await win.textContent('.ws-card .ws-sub'), /Asetilsalisilik asit · CAS 50-78-2/);

    const st = await win.evaluate(() => ({ id: window.M3D.project.state.id, docNo: window.M3D.project.state.docNo }));
    savedId = st.id;
    assert.ok(/^[0-9a-f-]{36}$/.test(savedId), `geçerli kimlik: ${savedId}`);
    assert.equal(st.docNo, docNo);
    const file = path.join(wsDir, 'Müşteri A', `${docNo} Aspirin dosyası.molview`);
    assert.ok(fs.existsSync(file), 'okunur adlı proje dosyası yazıldı');
    const json = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(json.id, savedId);
    assert.equal(json.docNo, docNo);
    assert.ok(fs.existsSync(path.join(thumbsDir, `${savedId}.png`)), 'önizleme yazıldı');
  });

  it('kart önizlemesi (thumbnail) yüklenir', async () => {
    const { win } = ctx;
    await win.waitForFunction(() => {
      const img = document.querySelector('.ws-card .ws-thumb img');
      return img && !img.hidden && img.getAttribute('src') && img.src.startsWith('data:image/png');
    }, null, { timeout: 20000 });
  });

  it('arama ve durum süzgeci; kökte arama alt klasörleri de kapsar', async () => {
    const { win } = ctx;
    await clickTreeNode(win, 'Çalışma alanı');
    await win.fill('#ws-search', '50-78');
    await win.waitForSelector('#ws-grid .ws-card', { timeout: 10000 });
    assert.equal(await cardCount(win), 1);
    assert.match(await win.textContent('.ws-card .ws-path'), /Müşteri A/); // alt klasördeki projenin yeri gösterilir
    await win.fill('#ws-search', docNo);
    assert.equal(await cardCount(win), 1); // belge no ile de bulunur
    await win.fill('#ws-search', 'bulunmayan-sorgu');
    await win.waitForSelector('#ws-grid .ws-none', { timeout: 10000 });
    await win.fill('#ws-search', '');
    await clickTreeNode(win, 'Müşteri A');
    await win.selectOption('#ws-filter', 'onaylandı');
    await win.waitForSelector('#ws-grid .ws-none', { timeout: 10000 });
    await win.selectOption('#ws-filter', '');
    await win.waitForSelector('#ws-grid .ws-card', { timeout: 10000 });
  });

  it('dossier düzenle: durum "onaylandı" olur ve diske yazılır', async () => {
    const { win } = ctx;
    await win.click('.ws-card [data-act="dossier"]');
    await win.waitForSelector('#dossier-dialog[open]', { timeout: 15000 });
    assert.equal(await win.inputValue('#dossier-cas'), '50-78-2');
    assert.match(await win.textContent('#dossier-where'), new RegExp(docNo));
    await win.selectOption('#dossier-status', 'onaylandı');
    await win.click('#dossier-save');
    await waitToast(win, /güncellendi/);
    await win.waitForFunction(() => /Onaylandı/.test(document.querySelector('.ws-card .ws-badge')?.textContent || ''), null, { timeout: 10000 });
    const onDisk = JSON.parse(fs.readFileSync(path.join(wsDir, await recPath(win, savedId)), 'utf8'));
    assert.equal(onDisk.meta.status, 'onaylandı');
    assert.equal(onDisk.name, 'Aspirin dosyası');
  });

  it('başka yapı yüklüyken projeyi Aç: yapı, kimlik ve belge no geri gelir', async () => {
    const { win } = ctx;
    await closeManager(win);
    await search(win, 'kafein');
    await waitForTitle(win, 'Kafein');
    await idle(win);
    await openManager(win);
    await win.click('.ws-card [data-act="open"]');
    await win.waitForFunction(() => !document.querySelector('#workspace-dialog').open, null, { timeout: 15000 });
    await waitForTitle(win, 'Aspirin');
    // Aç: Rapor görünümüne geçer ve projenin raporlarını + şablon sayfalarını gösterir
    await win.waitForFunction(() => document.querySelector('#report-pane').dataset.mode === 'gallery' && getComputedStyle(document.querySelector('#rp-gallery')).display !== 'none', null, { timeout: 15000 });
    assert.equal(await win.getAttribute('button[data-view="report"]', 'aria-pressed'), 'true');
    assert.equal(await win.evaluate(() => document.querySelectorAll('#rp-g-tpls [data-tpl]').length), 6);
    const st = await win.evaluate(() => ({ id: window.M3D.project.state.id, docNo: window.M3D.project.state.docNo }));
    assert.equal(st.id, savedId);
    assert.equal(st.docNo, docNo);
  });

  it('Ctrl+S bağlı projeyi doğrudan çalışma alanına yazar (OS penceresi açılmaz)', async () => {
    const { app, win } = ctx;
    await app.evaluate(({ dialog }) => {
      global.__wsSaveShown = false;
      dialog.showSaveDialog = async () => { global.__wsSaveShown = true; return { canceled: true }; };
    });
    await win.click('[data-rep="stick"]');
    await win.waitForFunction(() => /•/.test(document.title), null, { timeout: 8000 });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu', 'save-project'));
    await waitToast(win, /Proje kaydedildi/);
    await win.waitForFunction(() => !/•/.test(document.title), null, { timeout: 8000 });
    assert.equal(await app.evaluate(() => global.__wsSaveShown), false, 'OS kaydetme penceresi açılmamalı');
    const rel = await recPath(win, savedId);
    assert.equal(rel, `Müşteri A/${docNo} Aspirin dosyası.molview`, 'yer ve ad değişmedi');
    const onDisk = JSON.parse(fs.readFileSync(path.join(wsDir, rel), 'utf8'));
    assert.equal(onDisk.view.state.rep, 'stick');
    assert.equal(onDisk.docNo, docNo);
  });

  it('liste görünümü: tablo satırı belge no ve klasörü gösterir; tercih hatırlanır', async () => {
    const { win } = ctx;
    await openManager(win);
    await clickTreeNode(win, 'Tüm projeler');
    await win.click('[data-wsview="list"]');
    await win.waitForSelector('#ws-grid .ws-table tr.ws-row', { timeout: 10000 });
    assert.equal(await win.textContent('.ws-row .ws-c-doc'), docNo);
    assert.match(await win.textContent('.ws-row .ws-c-folder'), /Müşteri A/);
    assert.equal(await win.evaluate(() => localStorage.getItem('molview.ws.view')), 'list');
  });

  it('çoklu seçim + Taşı: proje köke taşınır, dosya diskte yer değiştirir', async () => {
    const { win } = ctx;
    await win.check('.ws-row input[data-act="select"]');
    await win.waitForSelector('#ws-bulk:not([hidden])', { timeout: 10000 });
    assert.match(await win.textContent('#ws-bulk-count'), /^1 proje seçili$/);
    await win.click('#ws-bulk [data-bulk="move"]');
    await win.waitForSelector('#ws-move-dialog[open]', { timeout: 10000 });
    await win.click('#wsm-tree .wsm-opt[data-folder=""]');
    await win.click('#wsm-ok');
    await waitToast(win, /1 proje taşındı/);
    const rel = await recPath(win, savedId);
    assert.equal(rel, `${docNo} Aspirin dosyası.molview`);
    assert.ok(fs.existsSync(path.join(wsDir, rel)));
    assert.equal(fs.existsSync(path.join(wsDir, 'Müşteri A', `${docNo} Aspirin dosyası.molview`)), false);
    assert.equal(await win.isVisible('#ws-bulk'), false, 'taşımadan sonra seçim temizlenir');
  });

  it('doküman ana listesi Excel olarak kaydedilir', async () => {
    const { app, win } = ctx;
    const out = path.join(keep, 'liste.xlsx');
    await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, out);
    await win.click('#ws-register');
    await waitToast(win, /Doküman listesi kaydedildi \(1 proje\)/);
    const buf = fs.readFileSync(out);
    assert.equal(buf.slice(0, 2).toString('latin1'), 'PK');
    const text = buf.toString('utf8');
    assert.ok(text.includes(docNo), 'belge no listede');
    assert.ok(text.includes('Aspirin dosyası'), 'proje adı listede');
    assert.ok(text.includes('Belge no'), 'Türkçe başlıklar');
  });

  it('uygulama yeniden başlatılınca kayıt ve klasörler durur (kalıcılık)', async () => {
    await ctx.app.close();
    ctx = await launch({ offline: true, userData: keep });
    await idle(ctx.win);
    await ctx.win.waitForSelector('#workspace-dialog[open]', { timeout: 30000 }); // proje varken açılışta kendisi açılır
    const { win } = ctx;
    await openManager(win);
    await clickTreeNode(win, 'Çalışma alanı');
    await win.waitForSelector('#ws-grid .ws-row', { timeout: 15000 }); // liste görünümü hatırlandı
    assert.equal(await win.textContent('.ws-row .ws-c-doc'), docNo);
    await win.click('[data-wsview="cards"]');
    await win.waitForSelector('#ws-grid .ws-card', { timeout: 10000 });
    assert.equal(await win.textContent('.ws-card .ws-name'), 'Aspirin dosyası');
    assert.match(await win.textContent('.ws-card .ws-badge'), /Onaylandı/);
    assert.ok(await win.isVisible('#ws-tree .ws-node:has(.ws-node-name:text-is("Müşteri A"))'));
  });

  it('boş klasörü sil: ağaçtan ve diskten kalkar', async () => {
    const { win } = ctx;
    await clickTreeNode(win, 'Müşteri A');
    await win.click('#ws-folder-actions [data-fact="delete"]');
    await win.waitForSelector('#ws-folder-actions .ws-fconfirm:not([hidden])', { timeout: 10000 });
    await win.click('#ws-folder-actions [data-fact="delete-yes"]');
    await waitToast(win, /Klasör silindi/);
    await win.waitForFunction(() => ![...document.querySelectorAll('#ws-tree .ws-node-name')].some((e) => e.textContent === 'Müşteri A'), null, { timeout: 10000 });
    assert.equal(fs.existsSync(path.join(wsDir, 'Müşteri A')), false);
    assert.equal(await win.textContent('#ws-tree .ws-node.is-current .ws-node-name'), 'Çalışma alanı');
  });

  it('projeyi sil (onaylı): kart ve dosya kalkar', async () => {
    const { win } = ctx;
    await win.click('.ws-card [data-act="delete"]');
    await win.waitForSelector('.ws-card .ws-confirm:not([hidden])', { timeout: 10000 });
    await win.click('.ws-card [data-act="delete-yes"]');
    await waitToast(win, /Proje silindi/);
    await win.waitForFunction(() => document.querySelectorAll('#ws-grid .ws-card').length === 0, null, { timeout: 15000 });
    assert.equal(fs.existsSync(path.join(wsDir, `${docNo} Aspirin dosyası.molview`)), false, 'proje dosyası silindi');
    assert.equal(fs.existsSync(path.join(thumbsDir, `${savedId}.png`)), false, 'önizleme silindi');
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
