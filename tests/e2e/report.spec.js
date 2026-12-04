'use strict';
/*
 * Rapor editörü (sahnede "Rapor" görünümü):
 *   başlangıç ekranı → şablon (başlık bloğu, yapı görüntüleri, imza) → şablon değiştirme onayı →
 *   yazma + biçim + ekleme blokları → temizleme (sanitize) ve yapıştırma → çalışma alanına kaydetme
 *   (kartta "Rapor" rozeti, dosyada report.html) → projeyi açınca rapor geri gelir →
 *   Word ve PDF olarak kaydetme → İngilizce arayüzde şablon başlıkları.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { launch, waitForTitle, idle, search } = require('./harness');

const keep = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-report-e2e-'));
const outDir = path.join(keep, 'out');
fs.mkdirSync(outDir);

const editorHTML = (win) => win.evaluate(() => document.querySelector('#rp-editor').innerHTML);
const editorText = (win) => win.evaluate(() => document.querySelector('#rp-editor').innerText);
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

describe('Rapor editörü', { timeout: 600000 }, () => {
  let ctx;
  let savedFile;
  before(async () => {
    ctx = await launch({ offline: true, userData: keep });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    // Başlık bloğundaki "Hazırlayan" ayarlardan gelir
    await ctx.win.click('#open-settings');
    await ctx.win.fill('[name="userName"]', 'Dr. Deniz Kaya');
    await ctx.win.click('#settings-save');
    await ctx.win.waitForTimeout(300);
  });
  after(async () => {
    if (ctx) await ctx.app.close().catch(() => {});
    fs.rmSync(keep, { recursive: true, force: true });
  });

  it('"Rapor" görünümü editörü ve şablonlu başlangıç ekranını gösterir', async () => {
    const { win } = ctx;
    await win.click('button[data-view="report"]');
    await win.waitForSelector('#report-pane', { state: 'visible', timeout: 10000 });
    assert.equal(await win.getAttribute('button[data-view="report"]', 'aria-pressed'), 'true');
    assert.equal(await win.isVisible('#viewer'), false, '3B sahne gizlenir');
    assert.equal(await win.isVisible('#rp-start'), true);
    const tpls = await win.$$eval('#rp-start-list [data-template]', (b) => b.map((x) => x.dataset.template));
    assert.deepEqual(tpls, ['analiz', 'arge', 'kk', 'mevzuat', '']);
    assert.match(await win.textContent('#rp-status'), /^0 sözcük/);
    // Biçim düğmeleri Türkçe kısaltmalarla
    assert.equal(await win.textContent('.rp-btn[data-cmd="bold"]'), 'K');
  });

  it('Analiz raporu şablonu: başlık bloğu, yapı görüntüleri, özellikler ve imza bloğu', async () => {
    const { win } = ctx;
    await win.click('#rp-start-list [data-template="analiz"]');
    await win.waitForFunction(() => document.querySelector('#rp-editor h1')?.textContent === 'Analiz Raporu', null, { timeout: 30000 });
    assert.equal(await win.isVisible('#rp-start'), false);
    const info = await win.evaluate(() => {
      const ed = document.querySelector('#rp-editor');
      const head = ed.querySelector('table.rp-head');
      return {
        head: head ? head.innerText : '',
        figs: [...ed.querySelectorAll('.rp-figs img')].map((i) => i.getAttribute('src').split(',')[0]),
        sign: ed.querySelectorAll('table.rp-sign').length,
        h2: ed.querySelectorAll('h2').length,
        props: [...ed.querySelectorAll('table.rp-kv')].map((t) => t.innerText).join('\n'),
      };
    });
    assert.match(info.head, /Revizyon\s+00/);
    assert.match(info.head, /Taslak/);
    assert.match(info.head, /Dr\. Deniz Kaya/);
    assert.match(info.head, /Kafein/);
    assert.deepEqual(info.figs, ['data:image/jpeg;base64', 'data:image/svg+xml;base64'], '3B görüntü + 2B formül');
    assert.equal(info.sign, 1);
    assert.ok(info.h2 >= 5, `bölüm başlıkları: ${info.h2}`);
    assert.match(info.props, /Mol kütlesi/);
    // Proje kaydedilmemiş değişiklik olarak işaretlenir; durum satırı sözcük sayar
    await win.waitForFunction(() => /•/.test(document.title), null, { timeout: 8000 });
    await win.waitForFunction(() => /^[1-9]\d* sözcük/.test(document.querySelector('#rp-status').textContent), null, { timeout: 8000 });
  });

  it('şablon değiştirme onay ister: Vazgeç korur, Değiştir uygular', async () => {
    const { win } = ctx;
    await win.selectOption('#rp-template', 'kk');
    await win.waitForSelector('#rp-confirm:not([hidden])', { timeout: 10000 });
    assert.match(await win.textContent('#rp-confirm-text'), /Kalite kontrol raporu/);
    await win.click('#rp-confirm-no');
    assert.equal(await win.isVisible('#rp-confirm'), false);
    assert.equal(await win.textContent('#rp-editor h1'), 'Analiz Raporu');

    await win.selectOption('#rp-template', 'kk');
    await win.waitForSelector('#rp-confirm:not([hidden])', { timeout: 10000 });
    await win.click('#rp-confirm-yes');
    await win.waitForFunction(() => document.querySelector('#rp-editor h1')?.textContent === 'Kalite Kontrol Raporu', null, { timeout: 30000 });
    assert.match(await editorText(win), /Uygun — parti serbest bırakılabilir/);
  });

  it('yazma: ilk yönerge seçili gelir, yazılan metin yerine geçer; kalın biçim uygulanır', async () => {
    const { win } = ctx;
    // Şablon uygulanınca ilk köşeli parantezli yönerge ("Açıklama: [ ]") seçilidir
    const sel = await win.evaluate(() => window.getSelection().toString());
    assert.equal(sel, '[ ]');
    await win.keyboard.type('Numune A-17 spesifikasyona uygundur.');
    assert.match(await editorText(win), /Açıklama: Numune A-17 spesifikasyona uygundur\./);
    // "A-17" seçilip Kalın düğmesine basılır
    await win.evaluate(() => {
      const ed = document.querySelector('#rp-editor');
      const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        const i = n.data.indexOf('A-17');
        if (i >= 0) {
          const r = document.createRange();
          r.setStart(n, i);
          r.setEnd(n, i + 4);
          const s = window.getSelection();
          s.removeAllRanges();
          s.addRange(r);
          return;
        }
      }
    });
    await win.click('.rp-btn[data-cmd="bold"]');
    assert.match(await editorHTML(win), /<b>A-17<\/b>/);
    await win.waitForFunction(() => document.querySelector('.rp-btn[data-cmd="bold"]').getAttribute('aria-pressed') === 'true', null, { timeout: 5000 });
  });

  it('Ekle: tarih ve ikinci imza bloğu imleç konumuna eklenir', async () => {
    const { win } = ctx;
    // İmleç belgenin sonuna
    await win.evaluate(() => {
      const ed = document.querySelector('#rp-editor');
      ed.focus();
      const p = document.createElement('p');
      p.innerHTML = 'Ek not:&nbsp;';
      ed.appendChild(p);
      const r = document.createRange();
      r.selectNodeContents(p);
      r.collapse(false);
      const s = window.getSelection();
      s.removeAllRanges();
      s.addRange(r);
    });
    await win.selectOption('#rp-insert', 'date');
    const today = new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
    await win.waitForFunction((d) => document.querySelector('#rp-editor').innerText.replace(/\u00a0/g, ' ').includes(`Ek not: ${d}`), today, { timeout: 10000 })
      .catch(async (e) => { throw new Error(`${e.message}\n${(await editorText(win)).slice(-300)}`); });
    assert.equal(await win.inputValue('#rp-insert'), '', 'seçim kutusu sıfırlanır');
    await win.selectOption('#rp-insert', 'signature');
    await win.waitForFunction(() => document.querySelectorAll('#rp-editor table.rp-sign').length === 2, null, { timeout: 10000 });
    assert.match(await win.evaluate(() => document.querySelectorAll('#rp-editor table.rp-sign')[1].innerText), /Hazırlayan[\s\S]*Kontrol eden[\s\S]*Onaylayan/);
  });

  it('temizleme: betik, olay öznitelikleri, dış kaynaklı resimler ve tanımsız sınıflar atılır', async () => {
    const { win } = ctx;
    const out = await win.evaluate(() => window.M3D.Report.sanitize(
      '<p onclick="alert(1)" style="color:red;text-align:center" class="rp-note kötü">a<script>alert(2)</script></p>'
      + '<img src="http://ornek.invalid/x.png" onerror="alert(3)"><img src="data:image/png;base64,iVBORw0KGgo=" width="99999">'
      + '<a href="javascript:alert(4)">bağlantı</a><iframe src="x"></iframe><h5>alt başlık</h5>'
      + '<table><tr><td colspan="500">h</td></tr></table><svg><circle r="3"/></svg>',
    ));
    assert.doesNotMatch(out, /script|onclick|onerror|alert|iframe|javascript|http:|kötü|color:red|<svg|<a\b/i);
    const para = out.match(/<p [^>]*>a<\/p>/);
    assert.ok(para, out);
    assert.match(para[0], /class="rp-note"/);
    assert.match(para[0], /style="text-align: center;"/);
    assert.match(out, /<img src="data:image\/png;base64,iVBORw0KGgo="/);
    assert.doesNotMatch(out, /width="99999"/);
    assert.match(out, /bağlantı/);
    assert.match(out, /<h3>alt başlık<\/h3>/);
    assert.match(out, /<tbody><tr><td>h<\/td><\/tr><\/tbody>/, 'aşırı sütun birleştirme yok sayılır');
  });

  it('yapıştırma: panodan gelen HTML temizlenerek eklenir', async () => {
    const { win } = ctx;
    await win.evaluate(() => {
      const ed = document.querySelector('#rp-editor');
      ed.focus();
      const p = document.createElement('p');
      ed.appendChild(p);
      const r = document.createRange();
      r.selectNodeContents(p);
      const s = window.getSelection();
      s.removeAllRanges();
      s.addRange(r);
      const dt = new DataTransfer();
      dt.setData('text/html', '<div><b onmouseover="x()">Yapıştırılan</b> metin<script>window.__pwned=1</script><img src="https://ornek.invalid/t.gif"></div>');
      dt.setData('text/plain', 'Yapıştırılan metin');
      ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    const html = await editorHTML(win);
    assert.match(html, /<b>Yapıştırılan<\/b> metin/);
    assert.doesNotMatch(html, /onmouseover|__pwned|ornek\.invalid|<script/);
    assert.equal(await win.evaluate(() => window.__pwned), undefined);
  });

  it('çalışma alanına kaydetme: kartta "Rapor" rozeti, dosyada temizlenmiş rapor', async () => {
    const { win } = ctx;
    await win.click('#open-workspace');
    await win.waitForSelector('#workspace-dialog[open]', { timeout: 30000 });
    await win.click('#ws-new');
    await win.waitForSelector('#dossier-dialog[open]', { timeout: 15000 });
    await win.fill('#dossier-name', 'Kafein QC');
    await win.click('#dossier-save');
    await waitToast(win, /Proje çalışma alanına kaydedildi: MV-/);
    await win.waitForSelector('#ws-grid .ws-card .ws-report-chip', { timeout: 15000 });
    await win.waitForFunction(() => !/•/.test(document.title), null, { timeout: 8000 });
    const id = await win.evaluate(() => window.M3D.project.state.id);
    const rel = await win.evaluate(async (i) => (await window.desktop.workspace.list()).find((r) => r.id === i)?.path, id);
    savedFile = path.join(keep, 'workspace', rel);
    const json = JSON.parse(fs.readFileSync(savedFile, 'utf8'));
    assert.equal(json.report.template, 'kk');
    assert.match(json.report.html, /<h1>Kalite Kontrol Raporu<\/h1>/);
    assert.match(json.report.html, /<b>A-17<\/b>/);
    assert.match(json.report.html, /Yapıştırılan/);
    assert.doesNotMatch(json.report.html, /<script|onmouseover/);
    assert.ok(!Number.isNaN(Date.parse(json.report.updated)));
    // Rapor durum satırı artık Ctrl+S ipucu verir
    assert.match(await win.textContent('#rp-status'), /Rapor projeyle birlikte kaydedilir \(Ctrl\+S\)\./);
  });

  it('başka yapı yüklüyken projeyi açınca rapor geri gelir', async () => {
    const { win } = ctx;
    await win.evaluate(() => document.querySelector('#workspace-dialog').close());
    await search(win, 'aspirin');
    await waitForTitle(win, 'Aspirin');
    await idle(win);
    // Editörü boşalt: geri gelen içerik diskten okunmuş olmalı
    await win.evaluate(() => window.M3D.Report.set(null));
    assert.equal(await win.isVisible('#rp-editor h1'), false);
    await win.click('#open-workspace');
    await win.waitForSelector('#workspace-dialog[open]', { timeout: 30000 });
    await win.click('.ws-card [data-act="open"]');
    await win.waitForFunction(() => !document.querySelector('#workspace-dialog').open, null, { timeout: 15000 });
    await waitForTitle(win, 'Kafein');
    await win.waitForFunction(() => document.querySelector('#rp-editor h1')?.textContent === 'Kalite Kontrol Raporu', null, { timeout: 15000 });
    assert.match(await editorHTML(win), /<b>A-17<\/b>/);
    assert.equal(await win.isVisible('#rp-start'), false);
    assert.doesNotMatch(await win.title(), /•/, 'açılış projeyi kirletmez');
  });

  it('Word olarak kaydet: geçerli .docx, başlık stili, tablolar ve resimler', async () => {
    const { app, win } = ctx;
    // Proje açılınca 3B görünüm gelir; rapor araç çubuğu Rapor görünümündedir
    await win.click('button[data-view="report"]');
    // Sona yapı görüntüsü eklenir (3B + 2B): Word'e resim olarak gömülmeli
    await win.evaluate(() => {
      const ed = document.querySelector('#rp-editor');
      ed.focus();
      const r = document.createRange();
      r.selectNodeContents(ed);
      r.collapse(false);
      const s = window.getSelection();
      s.removeAllRanges();
      s.addRange(r);
    });
    await win.selectOption('#rp-insert', 'structure');
    await win.waitForFunction(() => document.querySelectorAll('#rp-editor .rp-figs img').length === 2, null, { timeout: 20000 });
    const file = path.join(outDir, 'rapor.docx');
    await stubSave(app, file);
    await win.click('#rp-word');
    await waitFile(file);
    const buf = fs.readFileSync(file);
    assert.equal(buf.toString('latin1', 0, 2), 'PK');
    const files = unzip(buf);
    const doc = files['word/document.xml'].toString('utf8');
    assert.match(doc, /<w:pStyle w:val="Heading1"\/>[\s\S]*?Kalite Kontrol Raporu/);
    assert.match(doc, /Numune /);
    assert.match(doc, /<w:b\/>[\s\S]*?A-17/);
    assert.ok((doc.match(/<w:tbl>/g) || []).length >= 4, 'başlık, ürün, test, imza tabloları');
    const media = Object.keys(files).filter((n) => n.startsWith('word/media/'));
    assert.equal(media.length, 2, `gömülü resimler: ${media.join(', ')}`);
    assert.ok(media.every((n) => /\.(png|jpe?g)$/.test(n)), 'SVG formül PNG olarak gömülür');
    assert.match(files['word/footer1.xml'].toString('utf8'), /MV-\d{4}-\d{4}/);
  });

  it('PDF olarak kaydet', async () => {
    const { app, win } = ctx;
    const file = path.join(outDir, 'rapor.pdf');
    await stubSave(app, file);
    await win.click('#rp-pdf');
    await waitFile(file, 60000);
    const buf = fs.readFileSync(file);
    assert.equal(buf.toString('latin1', 0, 5), '%PDF-');
    assert.ok(buf.length > 20000, `PDF boyutu: ${buf.length}`);
  });

  it('İngilizce arayüz: araç çubuğu ve şablon başlıkları İngilizce', async () => {
    const { win } = ctx;
    // Dil değişince sayfa yeniden yüklenir (kaydedilmiş proje etkilenmez)
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    const reloaded = win.waitForEvent('load', { timeout: 60000 });
    await win.click('#settings-save');
    await reloaded;
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await waitForTitle(win, 'Caffeine');
    await idle(win);
    // Çalışma alanında proje olduğundan yönetici açılışta açılır
    await win.waitForSelector('#workspace-dialog[open]', { timeout: 30000 });
    await win.evaluate(() => document.querySelector('#workspace-dialog').close());

    await win.click('button[data-view="report"]');
    await win.waitForSelector('#rp-start', { state: 'visible', timeout: 10000 });
    assert.equal(await win.textContent('button[data-view="report"]'), 'Report');
    assert.equal(await win.textContent('.rp-btn[data-cmd="bold"]'), 'B');
    assert.equal(await win.textContent('.rp-btn[data-cmd="italic"]'), 'I');
    assert.equal(await win.textContent('.rp-btn[data-cmd="underline"]'), 'U');
    assert.equal(await win.textContent('#rp-start h2'), 'Create a report');
    assert.match(await win.textContent('#rp-start-list [data-template="analiz"]'), /Analysis report/);
    assert.match(await win.textContent('#rp-status'), /^0 words · /);

    await win.click('#rp-start-list [data-template="analiz"]');
    await win.waitForFunction(() => document.querySelector('#rp-editor h1')?.textContent === 'Analysis Report', null, { timeout: 30000 });
    const head = await win.evaluate(() => document.querySelector('#rp-editor table.rp-head').innerText);
    assert.match(head, /Document no[\s\S]*Revision[\s\S]*Prepared by[\s\S]*Dr\. Deniz Kaya/);
    assert.match(await win.evaluate(() => document.querySelector('#rp-editor table.rp-sign').innerText), /Prepared by[\s\S]*Reviewed by[\s\S]*Approved by/);
    await win.selectOption('#rp-template', 'kk');
    await win.waitForSelector('#rp-confirm:not([hidden])', { timeout: 10000 });
    assert.match(await win.textContent('#rp-confirm-text'), /Quality control report/);
    assert.equal(await win.textContent('#rp-confirm-yes'), 'Replace');
    await win.click('#rp-confirm-no');
    assert.equal(await win.textContent('#rp-editor h1'), 'Analysis Report');
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
