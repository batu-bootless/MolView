'use strict';
/*
 * Tablodan toplu hesap (uçtan uca, sahte motorla): liste → 3B yapılar → şablon ve süre → sıra → sonuç sütunları →
 * sıralama, dışa aktarma, durum hücresinden hesabı açma; atlanan satır; durdurma.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launch, waitForTitle, idle } = require('./harness');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-toplu-'));
const CSV = path.join(tmp, 'liste.csv');
fs.writeFileSync(CSV, 'Ad,SMILES\nMetanol,CO\nEtanol,CCO\nAsetat,CC(=O)[O-]\nFormamid,NC=O\nBozuk,C1CC(\n');
const SHOTS = process.env.MOLVIEW_SHOTS;
const status = (win) => win.locator('#table-status').innerText();
const cells = (win) => win.evaluate(() => [...document.querySelectorAll('#table-rows .trow')].map((r) => [...r.children].map((c) => c.textContent)));

describe('Tablodan toplu hesap', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: path.join(__dirname, 'fake-qm.js'), MOLVIEW_QM_FAKE_DELAY: '20' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 900 });
    await ctx.win.click('[data-view="table"]');
    await ctx.win.setInputFiles('#table-file', CSV);
    await ctx.win.waitForFunction(() => /içe aktarıldı/.test(document.querySelector('#table-status').textContent), null, { timeout: 15000 });
  });
  after(async () => { if (ctx) await ctx.app.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

  it('pencere: yapılar hazırlanır, atlanan satır nedeniyle yazılır, süre kuruluma göre değişir', async () => {
    const { win } = ctx;
    await win.click('#table-qm');
    await win.waitForSelector('#table-qm-start:not([disabled])', { timeout: 60000 });
    assert.match(await win.locator('#table-qm-rows').innerText(), /4 satırın 3B yapısı hazır, 1 satır atlanacak/);
    assert.match(await win.locator('#table-qm-skip').innerText(), /Bozuk/);
    const t1 = await win.locator('#table-qm-time').innerText();
    assert.match(t1, /4 hesap · toplam yaklaşık/);
    await win.selectOption('#table-qm-pick', 'std-optfreq');
    assert.notEqual(await win.locator('#table-qm-time').innerText(), t1);
    if (SHOTS) await win.screenshot({ path: path.join(SHOTS, 'toplu-pencere.png') });
  });

  it('hesap: sonuç sütunları dolar, sıralanır, dosyaya yazılır', async () => {
    const { win } = ctx;
    await win.click('#table-qm-start');
    // Hesap sürerken başka sayfaya geçilir: sonuçlar yine başladığı sayfaya yazılır
    await win.click('#table-tabs .tb-add');
    assert.equal(await win.locator('#table-rows .trow[data-id]').count(), 0);
    await win.waitForSelector('#table-tabs .tb-item:nth-child(1).busy');
    await win.waitForFunction(() => !document.querySelector('#table-tabs .tb-item.busy'), null, { timeout: 120000 });
    assert.equal(await win.locator('#table-rows .trow[data-id]').count(), 0);
    await win.click('#table-tabs .tb-item:nth-child(1) .tb-tab');
    await win.waitForFunction(() => /Toplu hesap bitti/.test(document.querySelector('#table-status').textContent), null, { timeout: 120000 });
    assert.match(await status(win), /4 \/ 4 satır/);
    await win.waitForFunction(() => !/Sırada|Hazırlanıyor|Sürüyor/.test(document.querySelector('#table-rows').textContent)); // çizim 60 ms'de bir
    const t = await cells(win);
    assert.deepEqual(t[0].slice(2, 12), ['Hesap: B3LYP-D3(BJ)/def2-SVP', 'E (Eₕ)', 'G (Eₕ)', 'H (Eₕ)', 'ZPE (kcal/mol)', 'Sanal frekans', 'HOMO (eV)', 'LUMO (eV)', 'HOMO–LUMO (eV)', 'Dipol (D)']);
    for (const r of t.slice(1, 5)) { assert.equal(r[2], 'Bitti'); for (const c of [3, 4, 6, 10, 11]) assert.match(r[c], /^[-−]?\d/, `${r[0]} sütun ${c}: ${r[c]}`); }
    assert.equal(t[5][2], 'Atlandı');
    if (SHOTS) await win.screenshot({ path: path.join(SHOTS, 'toplu-tablo.png') });
    await win.click('#table-rows .thead [data-sort="qm:E"]');
    const e = (await cells(win)).slice(1).map((r) => parseFloat(r[3].replace('−', '-').replace(/\./g, '').replace(',', '.'))).filter(Number.isFinite);
    assert.deepEqual(e, [...e].sort((a, b) => a - b));
    const job = await win.evaluate(() => M3D.calcCtl.jobs().find((j) => j.title === 'Asetat'));
    assert.equal(job.status, 'done');
    const file = path.join(tmp, 'cikti.csv');
    await ctx.app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, file);
    await win.click('#table-export');
    await win.click('[data-texp="csv"]');
    for (let i = 0; i < 100 && !fs.existsSync(file); i++) await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => setTimeout(r, 200));
    assert.match(fs.readFileSync(file, 'utf8'), /Hesap: B3LYP[\s\S]*Metanol,CO,Bitti,-?\d+\.\d+/);
  });

  it('aynı liste yeniden: hazır sonuçlar kullanılır; durum hücresi hesabı açar', async () => {
    const { win } = ctx;
    const n = await win.evaluate(() => M3D.calcCtl.jobs().length);
    await win.click('#table-qm');
    await win.waitForSelector('#table-qm-start:not([disabled])', { timeout: 60000 });
    assert.equal(await win.inputValue('#table-qm-pick'), 'std-optfreq');
    await win.click('#table-qm-start');
    await win.waitForFunction(() => /Toplu hesap bitti/.test(document.querySelector('#table-status').textContent), null, { timeout: 60000 });
    assert.equal(await win.evaluate(() => M3D.calcCtl.jobs().length), n, 'yeni hesap açılmadı');
    await win.locator('#table-rows .tcell-open').first().click();
    await win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc' && M3D.calcCtl.current(), null, { timeout: 15000 });
  });

  it('konsol hatası yok', () => assert.deepEqual(ctx.errors || [], []));
});
