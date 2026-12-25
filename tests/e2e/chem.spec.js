'use strict';
/*
 * Kimya motoru (RDKit + OpenChemLib) uygulama içinde: internetsiz SMILES → 3B, yapı araması,
 * benzerlik, eşleşme vurgusu, hesaplanan özellikler ve 2B mol dosyasının 3B'ye çevrilmesi.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ROOT, launch, waitForTitle, idle, search } = require('./harness');

const statusHas = (win, re, timeout = 90000) =>
  win.waitForFunction((src) => new RegExp(src).test(document.querySelector('#ss-status').textContent), re.source, { timeout });
const total = async (win) => Number((await win.textContent('#ss-status')).match(/^([\d.]+) sonuç/)[1].replace(/\./g, ''));

describe('Kimya motoru', { timeout: 600000 }, () => {
  let ctx;
  let tmpDir;
  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-chem-'));
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => { if (ctx) await ctx.app.close(); fs.rmSync(tmpDir, { recursive: true, force: true }); });

  it('internet yokken kütüphanedeki bir molekülün SMILES\'ı adıyla açılır (kanonik eşleşme)', async () => {
    const { win } = ctx;
    await win.selectOption('#search-mode', 'smiles');
    await search(win, 'OC(=O)c1ccccc1OC(C)=O'); // aspirin, farklı yazılışla
    await waitForTitle(win, 'Aspirin', 90000);
    await idle(win);
    assert.match(await win.textContent('#info .eyebrow'), /çevrimdışı kopya/);
  });

  it('internet yokken kütüphanede olmayan SMILES\'tan 3B yapı yerelde üretilir', async () => {
    const { win } = ctx;
    await search(win, 'CCOC(=O)c1ccccc1OC(C)=O'); // etil asetilsalisilat
    await win.waitForFunction(() => /Hesaplanmış yapı/.test(document.querySelector('#info .eyebrow')?.textContent || ''), null, { timeout: 90000 });
    await idle(win);
    await win.selectOption('#search-mode', 'auto');
    const info = await win.textContent('#info');
    assert.match(info, /Atom\s*27/);
    assert.match(info, /bu bilgisayarda hesaplandı \(konformer üreteci, MMFF94s\+/);
    assert.match(await win.textContent('#info .formula'), /C11H12O4/);
  });

  it('hesaplanan özellikler (RDKit) ve Lipinski bilgi kartında', async () => {
    const { win } = ctx;
    await win.waitForSelector('#rd-props .props', { timeout: 60000 });
    const rd = await win.textContent('#rd-props');
    assert.match(rd, /208,21/);
    assert.match(rd, /Halka\s*1/);
    assert.match(rd, /Lipinski/);
  });

  it('ilaç benzerliği radar grafiği: altı eksen, aralık dışı işaretlenir, SVG kaydedilir', async () => {
    const { win } = ctx;
    await win.waitForSelector('#radar-box svg [data-axis]', { timeout: 60000 });
    await win.waitForFunction(() => !/—/.test(document.querySelector('#radar-box').innerText), null, { timeout: 60000 }); // çözünürlük tahmini gelince
    const ax = await win.$$eval('#radar-box [data-axis]', (g) => g.map((x) => [x.dataset.axis, x.dataset.state, x.querySelector('title').textContent]));
    assert.deepEqual(ax.map((a) => a[0]), ['logP', 'mw', 'tpsa', 'logS', 'fsp3', 'rotatable']);
    assert.ok(ax.every((a) => ['in', 'low', 'high'].includes(a[1])), JSON.stringify(ax));
    assert.match(ax[1][2], /Büyüklük \(MK\): 208 g\/mol · önerilen 150–500 · aralıkta/);
    const note = await win.textContent('#radar-box .note');
    assert.match(note, /Aralık dışında: düzlemsellik\.|^Altı özelliğin hepsi/);
    const file = path.join(tmpDir, 'radar.svg');
    await ctx.app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, file);
    await win.click('#radar-box [data-radar-svg]');
    for (let i = 0; i < 100 && !fs.existsSync(file); i++) await new Promise((r) => setTimeout(r, 100));
    const svg = fs.readFileSync(file, 'utf8');
    assert.match(svg, /^<svg xmlns/);
    assert.equal((svg.match(/data-axis=/g) || []).length, 6);
  });

  it('yerelde üretilen yapının 2B formülü RDKit çizimiyle (izdüşüm değil)', async () => {
    const { win } = ctx;
    await win.click('[data-view="2d"]');
    await win.waitForFunction(() => document.querySelectorAll('#formula-paper svg').length === 1, null, { timeout: 30000 });
    assert.equal(await win.$eval('#formula-note', (n) => n.hidden), true);
    await win.click('[data-view="3d"]');
  });

  it('alt yapı araması: benzen halkası yüzlerce sonuç verir', async () => {
    const { win } = ctx;
    await win.click('[data-tab="search"]');
    assert.equal(await win.$eval('#pane-library', (p) => p.hidden), true);
    await win.click('[data-smarts="c1ccccc1"]');
    await statusHas(win, /sonuç/);
    assert.ok((await total(win)) > 300);
  });

  it('sonuç açılınca eşleşen atomlar 3B\'de vurgulanır', async () => {
    const { win } = ctx;
    await win.click('[data-smarts="O=C1CCN1"]');
    await statusHas(win, /sonuç.*β-Laktam/);
    const names = await win.$$eval('#ss-results .lib-name', (n) => n.map((x) => x.textContent));
    assert.ok(names.includes('Klavulanik asit'), names.join(', '));
    await win.click('#ss-results .lib-item:has-text("Klavulanik asit")');
    await waitForTitle(win, 'Klavulanik asit');
    await win.waitForSelector('#ss-clear-hl:not([hidden])', { timeout: 30000 });
    assert.equal(await win.$eval('#ss-results .lib-item.active .lib-name', (n) => n.textContent), 'Klavulanik asit');
    await win.click('#ss-clear-hl');
    assert.equal(await win.$eval('#ss-clear-hl', (b) => b.hidden), true);
  });

  it('geçersiz sorgu anlaşılır hata verir', async () => {
    const { win } = ctx;
    await win.fill('#ss-query', 'C1CC((((');
    await win.press('#ss-query', 'Enter');
    await statusHas(win, /Sorgu okunamadı/);
  });

  it('"Benzer moleküller": aspirine benzeyenlerde salisilik asit var, aspirinin kendisi yok', async () => {
    const { win } = ctx;
    await search(win, 'aspirin');
    await waitForTitle(win, 'Aspirin');
    await idle(win);
    await win.click('[data-similar]');
    await statusHas(win, /sonuç.*Aspirin/);
    assert.equal(await win.getAttribute('[data-ssmode="sim"]', 'aria-pressed'), 'true');
    const names = await win.$$eval('#ss-results .lib-name', (n) => n.slice(0, 20).map((x) => x.textContent));
    assert.ok(names.includes('Salisilik asit'), names.join(', '));
    assert.ok(!names.includes('Aspirin'));
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});

describe('2B mol dosyası', { timeout: 240000 }, () => {
  it('düz (2B) çizim açılınca 3B yapıya çevrilir, 2B formülde dosyadaki çizim kullanılır', async () => {
    const file = path.join(ROOT, 'tests/fixtures/ibuprofen-2d.mol');
    const ctx = await launch({ args: [file] });
    try {
      const { win } = ctx;
      await waitForTitle(win, 'ibuprofen-2d.mol');
      await idle(win);
      const info = await win.textContent('#info');
      assert.match(info, /2B çizimden 3B yapı hesaplandı/);
      assert.match(info, /Atom\s*33/);
      await win.click('[data-view="2d"]');
      await win.waitForFunction(() => document.querySelectorAll('#formula-paper svg').length === 1, null, { timeout: 30000 });
      assert.equal(await win.$eval('#formula-note', (n) => n.hidden), true);
      assert.deepEqual(ctx.errors, []);
    } finally {
      await ctx.app.close();
    }
  });
});
