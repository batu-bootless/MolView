'use strict';
/*
 * Raporlar (sahnede "Rapor" görünümü, 0.28.0):
 *   galeri (projenin raporları + doldurulmuş şablon sayfaları) → sayfaya tıklayınca yeni rapor →
 *   şerit araç çubuğu (yazı tipi/boyut/renk, kalın, tablo ızgarası, tablo sekmesi, bul-değiştir, yatay sayfa) →
 *   Kaydet: proje çalışma alanına (projenin altında reports[]) → sürüm notu, sürüm geçmişi ve geri yükleme →
 *   belge özellikleri → şablon olarak kaydet → çalışma alanı kartında "N rapor", Aç/Düzenle →
 *   Word (özellikler, yatay sayfa, yazı tipi) ve PDF, proje klasörüne doğrudan kaydetme → İngilizce arayüz.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { launch, waitForTitle, idle, search, reportView, settingsTab } = require('./harness');

const keep = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-report-e2e-'));
const outDir = path.join(keep, 'out');
fs.mkdirSync(outDir);

const editorHTML = (win) => win.evaluate(() => document.querySelector('#rp-editor').innerHTML);
async function waitToast(win, re, timeout = 30000) {
  await win.waitForFunction((r) => new RegExp(r).test(document.querySelector('#toast').textContent), re.source, { timeout });
}
async function waitFile(file, timeout = 30000) {
  const t0 = Date.now();
  while (!(fs.existsSync(file) && fs.statSync(file).size > 0)) {
    if (Date.now() - t0 > timeout) throw new Error(`dosya yazılmadı: ${file}`);
    await new Promise((r) => setTimeout(r, 200));
  }
  await new Promise((r) => setTimeout(r, 300)); // yazma bitsin
}
const stubSave = (app, file) => app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, file);
// Sıkıştırmasız (ya da deflate) ZIP'i aç: { ad: Buffer }
function unzip(buf) {
  const out = {};
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const method = buf.readUInt16LE(p + 8);
    const size = buf.readUInt32LE(p + 18);
    const nameLen = buf.readUInt16LE(p + 26);
    const extra = buf.readUInt16LE(p + 28);
    const name = buf.toString('utf8', p + 30, p + 30 + nameLen);
    const start = p + 30 + nameLen + extra;
    const data = buf.subarray(start, start + size);
    out[name] = method === 0 ? data : zlib.inflateRawSync(data);
    p = start + size;
  }
  return out;
}
// Şerit: sekmeyi aç, o sekmenin panelindeki komut düğmesine tıkla
async function cmd(win, tab, c) {
  await win.click(`#rp-tabs [data-tab="${tab}"]`);
  await win.click(`#rp-tp-${tab} [data-cmd="${c}"]`);
}
// Editörde metni seç (seçim değişikliği şeride bildirilsin diye kısa bekleme)
async function selectText(win, text) {
  const ok = await win.evaluate((t) => {
    const ed = document.querySelector('#rp-editor');
    ed.focus();
    const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const i = n.data.indexOf(t);
      if (i < 0) continue;
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + t.length);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
      return true;
    }
    return false;
  }, text);
  assert.ok(ok, `metin bulunamadı: ${text}`);
  await win.waitForTimeout(120);
}
async function caretEnd(win) {
  await win.evaluate(() => {
    const ed = document.querySelector('#rp-editor');
    ed.focus();
    const p = document.createElement('p');
    p.innerHTML = '<br>';
    ed.appendChild(p);
    const r = document.createRange();
    r.setStart(p, 0);
    r.collapse(true);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  });
  await win.waitForTimeout(120);
}
const openManager = async (win) => {
  await win.click('#open-workspace');
  await win.waitForSelector('#workspace-dialog[open]', { timeout: 30000 });
};
const closeManager = (win) => win.evaluate(() => document.querySelector('#workspace-dialog').close());
const savedJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

describe('Raporlar: galeri, şerit ve proje altında kaydetme', { timeout: 900000 }, () => {
  let ctx;
  let savedFile;
  let docNo;
  before(async () => {
    ctx = await launch({ offline: true, userData: keep });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    // Başlık bloğundaki "Hazırlayan" ayarlardan gelir
    await ctx.win.click('#open-settings');
    await settingsTab(ctx.win, 'alan');
    await ctx.win.fill('[name="userName"]', 'Dr. Deniz Kaya');
    await ctx.win.click('#settings-save');
    await ctx.win.waitForTimeout(300);
  });
  after(async () => {
    if (ctx) await ctx.app.close().catch(() => {});
    fs.rmSync(keep, { recursive: true, force: true });
  });

  it('"Rapor" görünümü galeriyi açar: bütün şablonlar doldurulmuş sayfa olarak görünür', async () => {
    const { win } = ctx;
    await reportView(win);
    await win.waitForSelector('#rp-gallery', { state: 'visible', timeout: 10000 });
    assert.equal(await win.getAttribute('#report-pane', 'data-mode'), 'gallery');
    assert.equal(await win.isVisible('#viewer'), false, '3B sahne gizlenir');
    const tpls = await win.$$eval('#rp-g-tpls [data-tpl]', (b) => b.map((x) => x.dataset.tpl));
    assert.deepEqual(tpls, ['analiz', 'arge', 'hesap', 'kk', 'mevzuat', 'blank']);
    // Sayfalar açık yapı ve proje bilgileriyle doldurulur (başlık, başlık bloğu, yapı görüntüsü)
    await win.waitForFunction(() => document.querySelector('[data-tpl="analiz"] .rp-mini-doc h1')?.textContent === 'Analiz Raporu', null, { timeout: 30000 });
    await win.waitForFunction(() => document.querySelectorAll('[data-tpl="analiz"] .rp-mini-doc .rp-figs img').length === 2, null, { timeout: 30000 });
    assert.match(await win.textContent('[data-tpl="kk"] .rp-mini-doc'), /Kalite Kontrol Raporu/);
    assert.match(await win.textContent('[data-tpl="analiz"] .rp-mini-doc table.rp-head'), /Dr\. Deniz Kaya/);
    assert.match(await win.textContent('#rp-g-mine'), /henüz rapor yok/);
    assert.equal(await win.isVisible('#rp-g-user-sec'), false, 'kullanıcı şablonu yokken bölüm gizli');
    assert.equal(await win.textContent('#rp-g-proj'), 'Kafein');
  });

  it('şablon sayfasına tıklayınca yeni rapor açılır; şerit sekmeleri ve ilk yönerge seçili gelir', async () => {
    const { win } = ctx;
    await win.click('[data-tpl="analiz"] .rp-card-page');
    await win.waitForFunction(() => document.querySelector('#report-pane').dataset.mode === 'edit', null, { timeout: 15000 });
    await win.waitForFunction(() => document.querySelector('#rp-editor h1')?.textContent === 'Analiz Raporu', null, { timeout: 30000 });
    assert.equal(await win.inputValue('#rp-name'), 'Analiz raporu');
    const tabs = await win.$$eval('#rp-tabs .rp-tab:not([hidden])', (b) => b.map((x) => x.textContent));
    assert.deepEqual(tabs, ['Dosya', 'Giriş', 'Ekle', 'Tablo', 'Düzen', 'Mol', 'Görünüm']);
    // Giriş sekmesi zengin araçlar taşır
    await win.click('#rp-tabs [data-tab="home"]');
    for (const c of ['bold', 'italic', 'underline', 'strikeThrough', 'subscript', 'superscript', 'alignCenter', 'alignJustify', 'insertOrderedList', 'indent', 'painter', 'clear', 'find', 'replace', 'undo', 'redo']) {
      assert.equal(await win.isVisible(`#rp-tp-home [data-cmd="${c}"]`), true, `Giriş: ${c}`);
    }
    for (const p of ['color', 'hl', 'case', 'spacing']) assert.equal(await win.isVisible(`#rp-tp-home [data-pop="${p}"]`), true, `Giriş açılır: ${p}`);
    assert.equal(await win.isVisible('#rp-tp-home [data-sel="font"]'), true);
    assert.equal(await win.isVisible('#rp-tp-home [data-sel="size"]'), true);
    assert.match(await win.textContent('#rp-savestate'), /Projeye kaydedilmedi/);
    const sel = await win.evaluate(() => getSelection().toString());
    assert.match(sel, /^\[.*\]$/, `ilk yönerge seçili: ${sel}`);
    assert.match(await win.textContent('#rp-status'), /sözcük/);
  });

  it('yazma ve biçim: kalın, yazı tipi, boyut ve renk', async () => {
    const { win } = ctx;
    await win.keyboard.type('Numune A-17 incelendi, sonuç uygun.');
    assert.match(await editorHTML(win), /Numune A-17 incelendi, sonuç uygun\./);
    await selectText(win, 'A-17');
    await cmd(win, 'home', 'bold');
    assert.match(await editorHTML(win), /<b>A-17<\/b>/);
    // Araç çubuğu seçim değişikliği olayıyla (eşzamansız) güncellenir
    await win.waitForFunction(() => document.querySelector('#rp-tp-home [data-cmd="bold"]').getAttribute('aria-pressed') === 'true', null, { timeout: 5000 })
      .catch(() => assert.fail('Kalın düğmesi basılı görünür'));

    await selectText(win, 'sonuç uygun');
    await win.selectOption('#rp-tp-home [data-sel="font"]', 'Georgia');
    await win.waitForFunction(() => /<span style="font-family: Georgia[^"]*">sonuç uygun<\/span>/.test(document.querySelector('#rp-editor').innerHTML), null, { timeout: 5000 });
    await selectText(win, 'sonuç uygun');
    await win.selectOption('#rp-tp-home [data-sel="size"]', '14');
    await win.waitForFunction(() => /font-size: 14pt/.test(document.querySelector('#rp-editor').innerHTML), null, { timeout: 5000 });
    assert.doesNotMatch(await editorHTML(win), /<font/i, '<font> etiketleri <span style> olur');

    await selectText(win, 'incelendi');
    await win.click('#rp-tp-home [data-pop="color"]');
    await win.waitForSelector('#rp-pop:not([hidden]) [data-color]', { timeout: 5000 });
    await win.click('#rp-pop [data-color="C53030"]');
    await win.waitForFunction(() => /<span style="color: (rgb\(197, 48, 48\)|#c53030);?">incelendi<\/span>/i.test(document.querySelector('#rp-editor').innerHTML), null, { timeout: 5000 });
    assert.equal(await win.isVisible('#rp-pop'), false, 'renk seçilince açılır kapanır');
  });

  it('tablo: ızgaradan 3×4 tablo; Tablo sekmesinde satır ekleme ve başlık satırı', async () => {
    const { win } = ctx;
    const before = await win.evaluate(() => document.querySelectorAll('#rp-editor table').length);
    await caretEnd(win);
    await win.click('#rp-tabs [data-tab="insert"]');
    await win.click('#rp-tp-insert [data-pop="table"]');
    await win.waitForSelector('#rp-pop:not([hidden]) [data-r]', { timeout: 5000 });
    await win.click('#rp-pop [data-r="3"][data-c="4"]');
    await win.waitForFunction((n) => document.querySelectorAll('#rp-editor table').length === n + 1, before, { timeout: 5000 });
    const last = () => win.evaluate(() => { const t = [...document.querySelectorAll('#rp-editor table')].pop(); return { rows: t.rows.length, cols: t.rows[0].cells.length, th: t.querySelectorAll('th').length }; });
    assert.deepEqual(await last(), { rows: 3, cols: 4, th: 4 }, 'ilk satır başlık satırı olarak gelir');
    // İmleç yeni tablonun ilk hücresindedir: Tablo sekmesi araçları etkin
    await win.click('#rp-tabs [data-tab="table"]');
    await win.waitForFunction(() => !document.querySelector('#rp-tp-table [data-cmd="tbl:rowBelow"]').disabled, null, { timeout: 5000 });
    await win.click('#rp-tp-table [data-cmd="tbl:rowBelow"]');
    assert.equal((await last()).rows, 4);
    await win.click('#rp-tp-table [data-cmd="tbl:headerRow"]');
    assert.equal((await last()).th, 0, 'başlık satırı kapatılır');
    await win.click('#rp-tp-table [data-cmd="tbl:headerRow"]');
    assert.equal((await last()).th, 4, 'yeniden açılır');
    // Tablo dışına çıkınca araçlar devre dışı
    await caretEnd(win);
    await win.waitForFunction(() => document.querySelector('#rp-tp-table [data-cmd="tbl:rowBelow"]').disabled, null, { timeout: 5000 });
  });

  it('bul ve değiştir: eşleşme sayısı ve tümünü değiştir', async () => {
    const { win } = ctx;
    await cmd(win, 'home', 'replace');
    await win.waitForSelector('#rp-find:not([hidden])', { timeout: 5000 });
    await win.fill('#rp-find-q', 'incelendi');
    await win.waitForFunction(() => /1/.test(document.querySelector('#rp-find-count').textContent), null, { timeout: 5000 });
    await win.fill('#rp-find-r', 'değerlendirildi');
    await win.click('#rp-find-all');
    await win.waitForFunction(() => /Numune A-17 değerlendirildi/.test(document.querySelector('#rp-editor').innerText), null, { timeout: 5000 });
    await win.click('#rp-find-close');
    assert.equal(await win.isVisible('#rp-find'), false);
  });

  it('Düzen: yatay sayfa ve dar kenar boşluğu', async () => {
    const { win } = ctx;
    await cmd(win, 'layout', 'orient:landscape');
    await win.waitForFunction(() => document.querySelector('#rp-sheet').classList.contains('is-land'), null, { timeout: 5000 });
    await win.waitForFunction(() => document.querySelector('#rp-tp-layout [data-cmd="orient:landscape"]').getAttribute('aria-pressed') === 'true', null, { timeout: 5000 });
    await win.click('#rp-tp-layout [data-cmd="margin:narrow"]');
    await win.waitForFunction(() => document.querySelector('#rp-sheet').classList.contains('m-narrow'), null, { timeout: 5000 });
  });

  it('Kaydet: proje çalışma alanına, projenin altında reports[] olarak kaydedilir', async () => {
    const { win } = ctx;
    await win.click('#rp-save');
    // Proje henüz çalışma alanında değil: proje bilgileri penceresi açılır
    await win.waitForSelector('#dossier-dialog[open]', { timeout: 15000 });
    await win.fill('#dossier-name', 'Kafein QC');
    await win.click('#dossier-save');
    await waitToast(win, /Proje çalışma alanına kaydedildi: MV-/);
    await win.waitForFunction(() => !/•/.test(document.title), null, { timeout: 8000 });
    const st = await win.evaluate(() => ({ id: window.M3D.project.state.id, docNo: window.M3D.project.state.docNo }));
    docNo = st.docNo;
    assert.match(docNo, /^MV-\d{4}-\d{4}$/);
    const rel = await win.evaluate(async (i) => (await window.desktop.workspace.list()).find((r) => r.id === i)?.path, st.id);
    savedFile = path.join(keep, 'workspace', rel);
    const json = savedJson(savedFile);
    assert.equal(json.reports.length, 1);
    const r = json.reports[0];
    assert.equal(r.template, 'analiz');
    assert.equal(r.name, 'Analiz raporu');
    assert.match(r.html, /<h1>Analiz Raporu<\/h1>/);
    assert.match(r.html, /<b>A-17<\/b>/);
    assert.match(r.html, /font-family: Georgia/);
    assert.deepEqual(r.page, { orient: 'landscape', margin: 'narrow' });
    assert.equal(r.versions.length, 1, 'ilk kayıt bir sürüm oluşturur');
    assert.equal(r.versions[0].by, 'Dr. Deniz Kaya');
    assert.ok(!Number.isNaN(Date.parse(r.updated)));
    await win.waitForFunction(() => /Kaydedildi/.test(document.querySelector('#rp-savestate').textContent), null, { timeout: 8000 });
    // Proje klasörüne doğrudan kaydetme artık etkin
    await win.click('#rp-tabs [data-tab="file"]');
    assert.equal(await win.isEnabled('#rp-tp-file [data-cmd="wordDirect"]'), true);
  });

  it('sürüm notuyla kaydet → sürüm geçmişi → geri yükleme', async () => {
    const { win } = ctx;
    await caretEnd(win);
    await win.keyboard.type('Müşteri yorumu eklendi.');
    await win.waitForFunction(() => /Kaydedilmemiş/.test(document.querySelector('#rp-savestate').textContent), null, { timeout: 8000 });
    await cmd(win, 'file', 'saveNote');
    await win.waitForSelector('#rp-side:not([hidden]) #rp-ver-note', { timeout: 5000 });
    await win.fill('#rp-ver-note', 'Müşteri yorumları işlendi');
    await win.click('#rp-ver-save');
    await win.waitForFunction(() => /Kaydedildi/.test(document.querySelector('#rp-savestate').textContent), null, { timeout: 15000 });
    let r = savedJson(savedFile).reports[0];
    assert.equal(r.versions.length, 2);
    assert.equal(r.versions[1].note, 'Müşteri yorumları işlendi');
    assert.match(r.html, /Müşteri yorumu eklendi\./);
    // Geçmişte iki sürüm; en yenisi üstte, notuyla
    await win.waitForFunction(() => document.querySelectorAll('#rp-side .rp-ver-list li').length === 2, null, { timeout: 5000 });
    assert.match(await win.textContent('#rp-side .rp-ver-list li:first-child'), /Müşteri yorumları işlendi/);
    // İlk sürümü geri yükle: eklenen cümle kaybolur, önceki hâl sürüm olarak saklanır
    await win.click('#rp-side .rp-ver-list li[data-vi="0"] [data-vact="restore"]');
    await waitToast(win, /Sürüm geri yüklendi/);
    assert.doesNotMatch(await editorHTML(win), /Müşteri yorumu eklendi/);
    await win.click('#rp-save');
    await win.waitForFunction(() => /Kaydedildi/.test(document.querySelector('#rp-savestate').textContent), null, { timeout: 15000 });
    r = savedJson(savedFile).reports[0];
    assert.doesNotMatch(r.html, /Müşteri yorumu eklendi/);
    assert.ok(r.versions.length >= 3, `sürüm sayısı: ${r.versions.length}`);
  });

  it('belge özellikleri: durum, revizyon ve anahtar sözcükler başlık bloğuna ve dosyaya yansır', async () => {
    const { win } = ctx;
    await cmd(win, 'file', 'props');
    await win.waitForSelector('#rp-side:not([hidden]) #rp-props-form', { timeout: 5000 });
    await win.selectOption('#rp-p-status', 'incelemede');
    await win.fill('#rp-p-rev', '01');
    await win.fill('#rp-p-keywords', 'kafein, saflık, HPLC');
    await win.fill('#rp-p-subject', 'Kafein saflık analizi');
    await win.click('#rp-p-apply');
    await win.waitForFunction(() => /Revizyon\s*01/.test(document.querySelector('#rp-editor table.rp-head').innerText), null, { timeout: 5000 });
    await win.click('#rp-save');
    await win.waitForFunction(() => /Kaydedildi/.test(document.querySelector('#rp-savestate').textContent), null, { timeout: 15000 });
    const r = savedJson(savedFile).reports[0];
    assert.equal(r.status, 'incelemede');
    assert.equal(r.rev, '01');
    assert.equal(r.keywords, 'kafein, saflık, HPLC');
  });

  it('şablon olarak kaydet: galeride "Şablonlarım" altında görünür ve yeni rapor açar', async () => {
    const { win } = ctx;
    await cmd(win, 'file', 'saveTpl');
    await win.waitForSelector('#rp-side:not([hidden]) #rp-tpl-form', { timeout: 5000 });
    await win.fill('#rp-tpl-name', 'Firma QC şablonu');
    await win.click('#rp-tpl-save');
    await waitToast(win, /Şablon kaydedildi/);
    await win.click('#rp-back');
    await win.waitForSelector('#rp-g-user-sec:not([hidden])', { timeout: 5000 });
    assert.match(await win.textContent('#rp-g-user'), /Firma QC şablonu/);
    // Projenin raporu galeride kart olarak durur (durum rozeti, revizyon)
    const mine = await win.$$eval('#rp-g-mine .rp-card', (c) => c.map((x) => x.innerText));
    assert.equal(mine.length, 1);
    assert.match(mine[0], /Analiz raporu[\s\S]*İncelemede[\s\S]*Rev\. 01/);
    // Kullanıcı şablonundan ikinci rapor
    await win.click('#rp-g-user .rp-card-page');
    await win.waitForFunction(() => document.querySelector('#report-pane').dataset.mode === 'edit', null, { timeout: 15000 });
    await win.waitForFunction(() => /Numune A-17/.test(document.querySelector('#rp-editor').innerText), null, { timeout: 15000 });
    assert.equal(await win.evaluate(() => document.querySelectorAll('#rp-editor .rp-figs img').length), 2, 'yapı görüntüleri açık yapıdan yeniden üretilir');
    await win.fill('#rp-name', 'İkinci rapor');
    await win.press('#rp-name', 'Enter');
    await win.click('#rp-save');
    await win.waitForFunction(() => /Kaydedildi/.test(document.querySelector('#rp-savestate').textContent), null, { timeout: 15000 });
    const json = savedJson(savedFile);
    assert.deepEqual(json.reports.map((x) => x.name), ['Analiz raporu', 'İkinci rapor']);
  });

  it('çalışma alanı kartında "2 rapor"; Düzenle son raporu, Aç galeriyi gösterir', async () => {
    const { win } = ctx;
    await openManager(win);
    await win.waitForFunction(() => /2 rapor/.test(document.querySelector('#ws-grid .ws-card .ws-report-chip')?.textContent || ''), null, { timeout: 15000 });
    await closeManager(win);
    // Başka yapı yüklüyken Düzenle: proje ve son rapor diskte okunur
    await search(win, 'aspirin');
    await waitForTitle(win, 'Aspirin');
    await idle(win);
    await openManager(win);
    await win.click('.ws-card [data-act="edit"]');
    await win.waitForFunction(() => !document.querySelector('#workspace-dialog').open, null, { timeout: 15000 });
    await waitForTitle(win, 'Kafein');
    await win.waitForFunction(() => document.querySelector('#report-pane').dataset.mode === 'edit' && document.querySelector('#rp-name').value === 'İkinci rapor', null, { timeout: 15000 });
    assert.equal(await win.getAttribute('button[data-view="report"]', 'aria-pressed'), 'true');
    assert.doesNotMatch(await win.title(), /•/, 'açılış projeyi kirletmez');
    // Aç: galeri, iki rapor kartı
    await openManager(win);
    await win.click('.ws-card-actions [data-act="open"]');
    await win.waitForFunction(() => !document.querySelector('#workspace-dialog').open, null, { timeout: 15000 });
    await win.waitForFunction(() => document.querySelector('#report-pane').dataset.mode === 'gallery', null, { timeout: 15000 });
    assert.equal(await win.evaluate(() => document.querySelectorAll('#rp-g-mine .rp-card').length), 2);
    assert.match(await win.textContent('#rp-g-count'), /2 rapor/);
    await win.click('#rp-g-mine .rp-card[data-rid] [data-act="open"]');
    await win.waitForFunction(() => document.querySelector('#rp-editor h1')?.textContent === 'Analiz Raporu', null, { timeout: 15000 });
    assert.match(await editorHTML(win), /<b>A-17<\/b>/);
    await win.waitForFunction(() => document.querySelector('#rp-sheet').classList.contains('is-land'), null, { timeout: 5000 });
  });

  it('Word olarak kaydet: belge özellikleri, yatay sayfa, yazı tipi, kalın, tablolar ve resimler', async () => {
    const { app, win } = ctx;
    const file = path.join(outDir, 'rapor.docx');
    await stubSave(app, file);
    await win.click('#rp-word');
    await waitFile(file);
    const files = unzip(fs.readFileSync(file));
    const doc = files['word/document.xml'].toString('utf8');
    assert.match(doc, /<w:pStyle w:val="Heading1"\/>[\s\S]*?Analiz Raporu/);
    assert.match(doc, /<w:b\/>[\s\S]*?A-17/);
    assert.match(doc, /<w:rFonts w:ascii="Georgia"/);
    assert.match(doc, /<w:sz w:val="28"\/>/, '14 pt = 28 yarım punto');
    assert.match(doc, /w:orient="landscape"/);
    assert.ok((doc.match(/<w:tbl>/g) || []).length >= 4, 'başlık, numune, sonuç, eklenen tablo');
    const core = files['docProps/core.xml'].toString('utf8');
    assert.match(core, /<dc:title>Analiz raporu<\/dc:title>/);
    assert.match(core, /<cp:keywords>kafein, saflık, HPLC<\/cp:keywords>/);
    assert.match(core, /<dc:creator>Dr\. Deniz Kaya<\/dc:creator>/);
    const media = Object.keys(files).filter((n) => n.startsWith('word/media/'));
    assert.equal(media.length, 2, `gömülü resimler: ${media.join(', ')}`);
    assert.match(files['word/footer1.xml'].toString('utf8'), new RegExp(`${docNo}[\\s\\S]*Rev\\. 01`));
  });

  it('PDF olarak kaydet ve proje klasörüne doğrudan Word', async () => {
    const { app, win } = ctx;
    const file = path.join(outDir, 'rapor.pdf');
    await stubSave(app, file);
    await win.click('#rp-pdf');
    await waitFile(file, 60000);
    const buf = fs.readFileSync(file);
    assert.equal(buf.toString('latin1', 0, 5), '%PDF-');
    assert.ok(buf.length > 20000, `PDF boyutu: ${buf.length}`);
    // Doğrudan: iletişim kutusu açılmaz, dosya projenin klasörüne yazılır
    await app.evaluate(({ dialog }) => { dialog.showSaveDialog = async () => { throw new Error('pencere açılmamalı'); }; });
    const dir = path.dirname(savedFile);
    const listDocx = () => fs.readdirSync(dir).filter((n) => n.endsWith('.docx'));
    assert.equal(listDocx().length, 0);
    await cmd(win, 'file', 'wordDirect');
    // Önceki PDF bildirimi hâlâ görünebilir: bildirime değil, dosyanın klasörde belirmesine bakılır
    const t0 = Date.now();
    while (!listDocx().length && Date.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 200));
    await waitFile(path.join(dir, listDocx()[0] || 'yok.docx'));
    const docs = listDocx();
    assert.equal(docs.length, 1, `proje klasörü: ${fs.readdirSync(dir).join(', ')}`);
    assert.match(docs[0], new RegExp(docNo));
  });

  it('İngilizce arayüz: galeri, şerit sekmeleri ve şablon başlıkları İngilizce', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    const reloaded = win.waitForEvent('load', { timeout: 60000 });
    await win.click('#settings-save');
    await reloaded;
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await idle(win);
    await win.waitForSelector('#workspace-dialog[open]', { timeout: 30000 });
    await closeManager(win);
    // Rapor yazılmamış yeni sekme. Önceki sekmenin başlığı da "Caffeine": başlığa değil, sekmenin açılmasına bakılır
    const tabCount = () => win.locator('#doc-tabs [role="tab"]').count();
    const had = await tabCount();
    await search(win, 'caffeine');
    for (let i = 0; i < 300 && (await tabCount()) === had; i++) await win.waitForTimeout(100);
    assert.equal(await tabCount(), had + 1);
    await waitForTitle(win, 'caffeine');
    await idle(win);
    await reportView(win);
    await win.waitForSelector('#rp-gallery', { state: 'visible', timeout: 10000 });
    assert.equal(await win.textContent('#rp-gallery h2'), 'Reports');
    assert.equal(await win.textContent('#rp-g-tpls-h'), 'New report — choose a template page');
    assert.match(await win.textContent('[data-tpl="analiz"]'), /Analysis report/);
    await win.click('[data-tpl="analiz"] .rp-card-page');
    await win.waitForFunction(() => document.querySelector('#rp-editor h1')?.textContent === 'Analysis Report', null, { timeout: 30000 });
    const tabs = await win.$$eval('#rp-tabs .rp-tab:not([hidden])', (b) => b.map((x) => x.textContent));
    assert.deepEqual(tabs, ['File', 'Home', 'Insert', 'Table', 'Layout', 'Mol', 'View']);
    assert.equal(await win.textContent('#rp-save'), 'Save');
    assert.equal(await win.textContent('#rp-back'), '‹ Reports');
    assert.match(await win.textContent('#rp-status'), /words/);
    const head = await win.evaluate(() => document.querySelector('#rp-editor table.rp-head').innerText);
    assert.match(head, /Document no[\s\S]*Revision[\s\S]*Prepared by[\s\S]*Dr\. Deniz Kaya/);
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
