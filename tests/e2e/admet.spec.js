'use strict';
/*
 * ADMET çalışma ekranı (uçtan uca):
 *  - ekran açılınca açık molekül için bütün uç noktalar hesaplanır; sayaçlar ve bölümler dolar
 *  - hesaplanmayan uç noktalar nedeniyle listelenir, değerleri boştur
 *  - satır ayrıntısı yöntem kartını (kaynak, sınır, kapsam) gösterir; klavyeyle de açılır
 *  - süzgeçler ve arama; emilim haritası ve radar çizilir
 *  - CSV/JSON dışa aktarma gerçek içerik üretir; arayüzde yabancı program adı geçmez
 *  - İngilizce arayüzde başlıklar çevrilir
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launch, idle, waitForTitle } = require('./harness');

/** Klasörde beliren ilk eşleşen dosyanın yolu (yazma bitene kadar bekler). */
async function waitSaved(dir, re, timeout = 30000) {
  const t0 = Date.now();
  let last = -1;
  while (Date.now() - t0 < timeout) {
    const f = fs.readdirSync(dir).find((x) => re.test(x));
    if (f) {
      const p = path.join(dir, f);
      const size = fs.statSync(p).size;
      if (size > 0 && size === last) return p;
      last = size;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`dosya gelmedi: ${re}`);
}

const ready = (win) => win.waitForFunction(() => !!(window.M3D && M3D.admetCtl && M3D.admetCtl.result()), null, { timeout: 90000 });
const open = async (win) => { await win.click('.view-switch [data-view="admet"]'); await win.locator('#admet-pane .admet-head').waitFor(); await ready(win); };

describe('ADMET çalışma ekranı', { timeout: 300000 }, () => {
  let ctx; const logs = []; const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-admet-'));
  before(async () => {
    ctx = await launch({ offline: true });
    ctx.win.on('pageerror', (e) => logs.push(e.message));
    ctx.win.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1440, height: 900 });
    await ctx.app.evaluate(({ dialog }, d) => { dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: `${d}/${String(o.defaultPath).split(/[\\/]/).pop()}` }); }, tmp);
  });
  after(async () => { if (ctx) await ctx.app.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

  it('ekran açılır, açık molekül hesaplanır ve ekranı tam kaplar', async () => {
    const { win } = ctx;
    await open(win);
    // Sayfa açılınca öteki paneller gizlenir: ekranı bütünüyle kaplaması beklenir
    await win.waitForFunction(() => { const p = document.querySelector('#admet-pane').getBoundingClientRect(); return p.left < 12 && innerWidth - p.right < 12; }, null, { timeout: 15000 });
    const box = await win.evaluate(() => { const p = document.querySelector('#admet-pane').getBoundingClientRect(); return { l: p.left, r: innerWidth - p.right, w: p.width }; });
    assert.ok(box.l < 12 && box.r < 12 && box.w > 1000, JSON.stringify(box));
    const r = await win.evaluate(() => M3D.admetCtl.result());
    assert.ok(r.counts.total > 60, `uç nokta sayısı: ${r.counts.total}`);
    assert.ok(r.counts.computed > 30, `hesaplanan: ${r.counts.computed}`);
    assert.ok(r.counts.none > 20, `hesaplanmayan: ${r.counts.none}`);
    assert.equal(r.counts.computed + r.counts.none, r.counts.total);
    // Kafein: bilinen değerler gerçekten hesaplanmış
    const val = (id) => r.rows.find((x) => x.id === id);
    assert.equal(val('formula').text, 'C8H10N4O2');
    assert.ok(Math.abs(val('mw').value - 194.19) < 0.05, `kütle: ${val('mw').value}`);
    assert.ok(Math.abs(val('tpsa').value - 61.8) < 0.5, `TPSA: ${val('tpsa').value}`);
    assert.equal(val('lipinski').value, 0, 'kafein Lipinski ölçütlerini ihlal etmez');
    assert.ok(val('qed').value > 0.4 && val('qed').value < 0.7);
    // Durum satırı tamamlandığını söyler
    const st = await win.locator('#admet-pane .admet-state').textContent();
    assert.match(st, /Tamamlandı/);
    const note = await win.locator('#admet-pane .admet-note').textContent();
    assert.match(note, /kestirim/i, 'tahmin uyarısı görünür');
  });

  it('yedi bölüm listelenir; hesaplanmayan uç noktalar nedeniyle görünür', async () => {
    const { win } = ctx;
    const secs = await win.locator('#admet-pane .admet-sec').count();
    assert.equal(secs, 7, `bölüm sayısı: ${secs}`);
    // Metabolizma bölümü açılır ve hepsi "Hesaplanmadı" değil: biyoaktivasyon uyarısı hesaplanır
    await win.click('#admet-pane .admet-sec:nth-of-type(5) > summary');
    const rows = await win.locator('#admet-pane .admet-sec:nth-of-type(5) .admet-row').count();
    assert.ok(rows >= 10, `metabolizma satırı: ${rows}`);
    const off = await win.locator('#admet-pane .admet-sec:nth-of-type(5) .admet-row.off').count();
    assert.ok(off >= 10, `hesaplanmayan satır: ${off}`);
    // Hesaplanmayan satırda değer yerine nedeni belli olan "Hesaplanmadı" yazar, nokta boş kalır
    const first = win.locator('#admet-pane .admet-sec:nth-of-type(5) .admet-row.off').first();
    assert.match(await first.locator('.v').textContent(), /Hesaplanmadı/);
    assert.equal(await first.locator('.dot.off').count(), 1, 'renkli nokta verilmez');
    assert.equal(await first.locator('.admet-q').count(), 1, 'yöntem düğmesi her satırda');
  });

  it('satır ayrıntısı yöntem kartını ve nedeni gösterir; klavyeyle de açılır', async () => {
    const { win } = ctx;
    // Hesaplanan bir satır: merkezî sinir sistemi puanı (dağılım bölümü)
    await win.evaluate(() => { M3D.admetCtl.state.open.add('dist'); M3D.admetCtl.state.detail = 'mpo'; M3D.admetCtl.paint(); });
    await win.locator('#admet-pane .admet-detail').first().waitFor();
    const d = await win.locator('#admet-pane .admet-detail').first().textContent();
    assert.match(d, /Wager/, 'kaynak kartta yazar');
    assert.match(d, /Sınırlar/);
    assert.match(d, /Kapsam/);
    assert.ok((await win.locator('#admet-pane .admet-terms .tm').count()) >= 6, 'altı özellik terimi çizilir');
    // Hesaplanmayan satırın ayrıntısı nedeni söyler
    await win.evaluate(() => { M3D.admetCtl.state.detail = 'herg'; M3D.admetCtl.state.open.add('tox'); M3D.admetCtl.paint(); });
    const w = await win.locator('#admet-pane .admet-why').first().textContent();
    assert.ok(w.length > 30, `neden kısa: ${w}`);
    // Klavye: satıra odaklanıp Enter ile açılır
    await win.evaluate(() => { M3D.admetCtl.state.detail = null; M3D.admetCtl.paint(); });
    const row = win.locator('#admet-pane .admet-row').first();
    await row.focus();
    await win.keyboard.press('Enter');
    await win.locator('#admet-pane .admet-detail').first().waitFor();
    assert.equal(await win.locator('#admet-pane .admet-row.open').count(), 1);
  });

  it('süzgeçler ve arama satırları daraltır', async () => {
    const { win } = ctx;
    await win.evaluate(() => { M3D.admetCtl.state.detail = null; M3D.admetCtl.state.query = ''; M3D.admetCtl.state.filter = 'all'; for (const c of ['phys', 'med', 'abs', 'dist', 'metab', 'excr', 'tox']) M3D.admetCtl.state.open.add(c); M3D.admetCtl.paint(); });
    await win.waitForFunction(() => document.querySelectorAll('#admet-pane .admet-row').length > 60, null, { timeout: 15000 });
    const all = await win.locator('#admet-pane .admet-row').count();
    await win.click('#admet-pane .admet-chip:nth-of-type(4)'); // Hesaplanmayanlar
    await win.locator('#admet-pane .admet-chip.on').waitFor();
    const none = await win.locator('#admet-pane .admet-row').count();
    assert.ok(none > 20 && none < all, `${none} / ${all}`);
    assert.equal(await win.locator('#admet-pane .admet-row:not(.off)').count(), 0, 'yalnız hesaplanmayanlar');
    // Arama
    await win.evaluate(() => { M3D.admetCtl.state.filter = 'all'; M3D.admetCtl.paint(); });
    await win.fill('#admet-pane .admet-search', 'TPSA');
    await win.waitForFunction(() => document.querySelectorAll('#admet-pane .admet-row').length < 10, null, { timeout: 8000 });
    const txt = await win.locator('#admet-pane .admet-secs').textContent();
    assert.match(txt, /TPSA/);
    await win.fill('#admet-pane .admet-search', '');
    await win.waitForFunction((n) => document.querySelectorAll('#admet-pane .admet-row').length === n, all, { timeout: 8000 });
  });

  it('radar ve emilim haritası çizilir, eşik çizgileri etiketlidir', async () => {
    const { win } = ctx;
    assert.ok((await win.locator('#admet-pane .admet-radar svg').count()) === 1, 'radar çizilir');
    assert.ok((await win.locator('#admet-pane .admet-2d svg').count()) === 1, '2B yapı çizilir');
    await win.evaluate(() => { M3D.admetCtl.state.open.add('abs'); M3D.admetCtl.paint(); });
    const map = win.locator('#admet-pane .admet-chart .admet-svg svg');
    await map.first().waitFor();
    const s = await map.first().innerHTML();
    assert.match(s, /131,6/, 'yayımlanmış TPSA eşiği çizgide yazar');
    assert.match(s, /5,88/, 'yayımlanmış logP eşiği çizgide yazar');
    assert.match(s, /<circle/, 'molekülün noktası çizilir');
    const cap = await win.locator('#admet-pane .admet-chart .note').textContent();
    assert.match(cap, /elips/, 'elips bölgelerinin neden çizilmediği yazar');
  });

  it('kural radarları: yayımlanmış sınır bandı ve molekülün değerleri çizilir', async () => {
    const { win } = ctx;
    await win.click('#admet-pane .admet-sub-t:nth-of-type(2)');
    await win.locator('#admet-pane .admet-rule-svg svg').waitFor();
    const tabs = await win.locator('#admet-pane .admet-rule-t').count();
    assert.equal(tabs, 6, `kural sekmesi: ${tabs}`);
    let svg = await win.locator('#admet-pane .admet-rule-svg svg').innerHTML();
    assert.match(svg, /fill="#15803d"/, 'üst sınır alanı çizilir');
    assert.match(svg, /≤ 500/, 'yayımlanmış sınır eksende yazar');
    assert.match(svg, />MK</, 'eksen adları yazılır');
    assert.match(svg, /<circle[^>]+fill="#1d4ed8"/, 'molekülün eksen değerleri işaretlenir');
    // Eksen satırları: değer, yayımlanmış aralık ve uygunluk
    const axes = await win.locator('#admet-pane .admet-ax').count();
    assert.equal(axes, 4, `Beşler kuralı ekseni: ${axes}`);
    const row = await win.locator('#admet-pane .admet-ax').first().textContent();
    assert.match(row, /194|MK/);
    assert.match(row, /ölçüt ≤ 500/);
    // Muegge: dokuz eksen, kafein kütle ölçütünü sağlamaz
    await win.click('#admet-pane .admet-rule-t:nth-of-type(5)');
    await win.waitForFunction(() => document.querySelectorAll('#admet-pane .admet-ax').length === 9, null, { timeout: 8000 });
    assert.equal(await win.locator('#admet-pane .admet-ax.no').count(), 1, 'tek ölçüt dışı eksen');
    svg = await win.locator('#admet-pane .admet-rule-svg svg').innerHTML();
    assert.match(svg, />Karbon</);
    assert.ok(!/—/.test(await win.locator('#admet-pane .admet-ax').nth(4).textContent()), 'karbon sayısı hesaplanır');
    const cap = await win.locator('#admet-pane .admet-rules .note').textContent();
    assert.match(cap, /yayımlanmış/);
    await win.click('#admet-pane .admet-sub-t:nth-of-type(1)');
    await win.locator('#admet-pane .admet-secs').waitFor();
  });

  it('CSV ve JSON dışa aktarma gerçek içerik üretir', async () => {
    const { win } = ctx;
    await win.click('#admet-pane .admet-acts button:nth-of-type(2)'); // CSV
    const csvFile = await waitSaved(tmp, /\.csv$/);
    const csv = fs.readFileSync(csvFile, 'utf8');
    assert.match(csv, /uc_nokta_id,uc_nokta,kategori/);
    assert.match(csv, /"tpsa"/);
    assert.match(csv, /hesaplanmadi/, 'hesaplanmayan satırlar da yazılır');
    assert.match(csv, /Wager/, 'kaynak sütunu dolu');
    const rows = csv.split('\n').filter((l) => l && !l.startsWith('#'));
    const r = await win.evaluate(() => M3D.admetCtl.result());
    assert.equal(rows.length, r.counts.total + 1, 'başlık + her uç nokta');

    await win.click('#admet-pane .admet-acts button:nth-of-type(3)'); // JSON
    const jsonFile = await waitSaved(tmp, /\.json$/);
    const j = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
    assert.equal(j.results.length, r.counts.total);
    assert.ok(j.note.length > 80, 'uyarı notu dosyada');
    assert.equal(j.compound.formula, 'C8H10N4O2');
    const mpo = j.results.find((x) => x.id === 'mpo');
    assert.ok(mpo.method && /Wager/.test(mpo.method.source));
    const herg = j.results.find((x) => x.id === 'herg');
    assert.equal(herg.value, null);
    assert.equal(herg.method, null);
    assert.ok(herg.why.length > 20);
  });

  it('arayüzde yabancı program adı geçmez', async () => {
    const { win } = ctx;
    const text = await win.locator('#admet-pane').innerText();
    for (const bad of ['SwissADME', 'ADMETlab', 'pkCSM', 'RDKit', 'PubChem', 'ChEMBL', 'Schrödinger', 'Maestro']) {
      assert.ok(!new RegExp(bad, 'i').test(text), `arayüzde geçiyor: ${bad}`);
    }
  });

  it('İngilizce arayüzde başlıklar çevrilir ve sayılar aynı kalır', async () => {
    const { win } = ctx;
    const before = await win.evaluate(() => M3D.admetCtl.result().counts.computed);
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 20000 });
    await win.click('.view-switch [data-view="admet"]');
    await win.evaluate(() => M3D.admetCtl.run());
    await ready(win);
    const t = await win.locator('#admet-pane').innerText();
    assert.ok(!/[çğışöü]/i.test(t.replace(/[A-Za-z0-9\s.,;:%°²³·…\-–—()/+=&'"<>[\]{}|µÅ]/g, '')), 'Türkçe harf kalmamalı');
    assert.match(t, /Physicochemical|Endpoint|Method/i);
    assert.equal(await win.evaluate(() => M3D.admetCtl.result().counts.computed), before, 'dil sayıyı değiştirmez');
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'tr');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang !== 'en', null, { timeout: 20000 });
    await win.click('.view-switch [data-view="admet"]');
    await win.evaluate(() => M3D.admetCtl.run());
    await ready(win);
  });

  it('sayfada hata yok', () => {
    assert.deepEqual(logs.filter((l) => !/Autofill|dev-tools|Electron Security/i.test(l)), []);
  });
});
