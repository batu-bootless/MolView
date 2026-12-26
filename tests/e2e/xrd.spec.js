'use strict';
// Kristal kartı: birim hücre, hücre doldurma, ısıl elipsoit, Miller düzlemi, toz kırınımı, çokyüzlü (js/crystal-card.js)
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle } = require('./harness');

const KUVARS = path.join(__dirname, '..', 'fixtures', 'kuvars.cif');
const URE = path.join(__dirname, '..', 'fixtures', 'ure.cif');
const num = (s) => parseFloat(String(s).replace('−', '-').replace(',', '.'));

describe('Kristal kartı', () => {
  let ctx;
  let dir;
  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-xrd-'));
    ctx = await launch({ offline: true });
    ctx.win.setDefaultTimeout(12000);
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => { if (ctx) await ctx.app.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const has = (k) => ctx.win.evaluate((x) => M3D.viewer.extras.has(x), k);
  const strip = (k) => ctx.win.evaluate((x) => document.querySelector(`#ts-${x}`).click(), k);

  it('kart yalnız kristalde görünür; düğme molekülde neden açılmadığını söyler', async () => {
    const { win } = ctx;
    assert.ok(await win.$eval('#crystal-card', (c) => c.hidden));
    await strip('crystal');
    await win.waitForFunction(() => /CIF/.test(document.querySelector('#toast').textContent));
    await win.setInputFiles('#file-input', KUVARS);
    await win.waitForFunction(() => !document.querySelector('#crystal-card').hidden && M3D.viewer.atoms.some((a) => a.elem === 'Si'));
    assert.ok(await has('cell'), 'hücre çizgileri kart kapalıyken de durur');
    await strip('crystal');
    await win.waitForSelector('#cell-table');
    const t = await win.$eval('#cell-table', (x) => x.innerText);
    assert.match(t, /4,916 · 4,916 · 5,405/);
    assert.match(t, /2,6\d\d g\/cm³/);
    await win.uncheck('#cr-cell');
    assert.equal(await has('cell'), false);
    await win.check('#cr-cell');
  });

  it('hücre doldurulur (yeni sekme), elipsoitler açılıp kapanınca çizim biçimi geri gelir', async () => {
    const { win } = ctx;
    await win.click('#cr-super');
    await win.waitForFunction(() => M3D.docs.list.length === 3 && M3D.viewer.atoms.length === 12);
    await idle(win);
    const rep = await win.evaluate(() => M3D.viewer.state.rep);
    await win.check('#cr-ell');
    assert.ok(await has('ellipsoid'));
    assert.match(await win.textContent('#cr-ell-note'), /^12 atom yöne bağlı$/);
    assert.equal(await win.evaluate(() => M3D.viewer.state.rep), 'line');
    await win.selectOption('#cr-prob', '0.9');
    await win.uncheck('#cr-ell');
    assert.equal(await has('ellipsoid'), false);
    assert.equal(await win.evaluate(() => M3D.viewer.state.rep), rep);
  });

  it('Miller düzlemleri: d uzaklığı, düzlemler arası açı, silme', async () => {
    const { win } = ctx;
    await win.click('#cr-plane');
    await win.fill('#cr-l', '1');
    await win.press('#cr-l', 'Tab');
    await win.click('#cr-plane');
    const d = await win.$$eval('#miller-table tbody tr', (r) => r.map((x) => x.cells[1].textContent));
    assert.ok(Math.abs(num(d[0]) - 4.257) < 0.002 && Math.abs(num(d[1]) - 3.345) < 0.002, d.join(' '));
    assert.match(await win.textContent('#miller-angles'), /38,2\d°/);
    assert.ok(await has('miller'));
    await win.click('#miller-table .icon-btn >> nth=0');
    await win.click('#miller-table .icon-btn >> nth=0');
    assert.equal(await has('miller'), false);
  });

  it('toz deseni: yansıma tablosu, dalga boyu değişince açı değişir, deney dosyası, tabloya kayıt', async () => {
    const { win } = ctx;
    await win.click('#cr-powder');
    await win.waitForSelector('.xrd-dialog tbody tr');
    const row = (i) => win.$eval(`.xrd-dialog tbody tr:nth-child(${i})`, (r) => [...r.cells].map((c) => c.textContent));
    const a = await row(2);
    assert.equal(a[0], '101');
    assert.ok(Math.abs(num(a[1]) - 26.63) < 0.02 && a[3] === '100,0' && a[4] === '12', a.join(' '));
    await win.selectOption('.xrd-dialog [data-xrd="src"]', 'MoKa1');
    await win.waitForFunction(() => parseFloat(document.querySelector('.xrd-dialog tbody tr:nth-child(2)').cells[1].textContent.replace(',', '.')) < 13);
    const dat = path.join(dir, 'olcum.xy');
    fs.writeFileSync(dat, `# deney\n${Array.from({ length: 400 }, (_, i) => { const x = 5 + i * 0.1; return `${x.toFixed(2)} ${(10 + 900 * Math.exp(-(((x - 12.17) / 0.1) ** 2))).toFixed(2)}`; }).join('\n')}\n`);
    await win.setInputFiles('.xrd-dialog input[type=file]', dat);
    await win.waitForFunction(() => document.querySelector('.xrd-plot').dataset.exp === 'olcum.xy');
    await win.click('#xrd-save');
    await win.waitForFunction(() => /Toz deseni/.test(document.querySelector('#toast').textContent));
    await win.click('.xrd-dialog .btn.primary');
    await win.waitForSelector('.xrd-dialog', { state: 'detached' });
  });

  it('kristalde çokyüzlüler komşu hücredeki atomları da sayar', async () => {
    const { win } = ctx;
    await strip('shape');
    await win.waitForSelector('#poly-table');
    const t = await win.$eval('#poly-table', (x) => Object.fromEntries([...x.rows].map((r) => [r.cells[0].textContent, r.cells[1].textContent])));
    assert.equal(t['Biçim'], 'Tetrahedral');
    assert.match(t['Komşu sayısı'], /^4 · 6 /);
    assert.ok(Math.abs(num(t['Ortalama uzunluk']) - 1.61) < 0.01);
    assert.deepEqual(ctx.errors, []);
  });

  it('ağ yapıda Hirshfeld yüzeyi hesaplanmaz, nedeni söylenir', async () => {
    const { win } = ctx;
    await win.click('#cr-hirshfeld');
    await win.waitForSelector('.hs-dialog');
    await win.waitForFunction(() => /moleküler kristal değil/.test(document.querySelector('#hs-note').textContent));
    await win.click('.hs-dialog .btn.primary');
    await win.waitForSelector('.hs-dialog', { state: 'detached' });
  });

  it('Hirshfeld yüzeyi: üre kristalinde alan, parmak izi, temas yüzdeleri, boşluklar ve çift tablosu', async () => {
    const { win } = ctx;
    await win.setInputFiles('#file-input', URE);
    await win.waitForFunction(() => M3D.viewer.atoms.some((a) => a.elem === 'N') && !document.querySelector('#crystal-card').hidden);
    await win.click('#cr-hirshfeld');
    await win.waitForSelector('#hs-fingerprint');
    await win.waitForFunction(() => document.querySelector('#hs-contacts tbody tr'));
    // Yüzey üç boyutta çizildi
    assert.ok(await has('hirshfeld'), 'yüzey sahneye eklendi');
    // Alan ve Hirshfeld hacmi: hücre hacminin yarısı (Z = 2) 72,5 Å³
    const stat = await win.textContent('#hs-stat');
    const area = num(stat.match(/Alan ([\d,.]+)/)[1]);
    const vol = num(stat.match(/Hirshfeld hacmi ([\d,.]+)/)[1]);
    assert.ok(area > 80 && area < 100, stat);
    assert.ok(Math.abs(vol - 72.5) < 1, stat);
    // Temas yüzdeleri: baskın temaslar hidrojen ve oksijen
    const rows = await win.$$eval('#hs-contacts tbody tr', (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent)));
    assert.match(rows[0][0], /H···H|O···H|H···O/);
    const total = rows.reduce((t, r) => t + parseFloat(r[2].replace('%', '').replace(',', '.')), 0);
    assert.ok(total > 95 && total <= 100.01, `yüzdeler toplamı ${total}`);
    // Parmak izi çizildi (toplam alan yüzey alanına eşit)
    const fpTotal = num(await win.$eval('#hs-fingerprint', (c) => c.dataset.total));
    assert.ok(Math.abs(fpTotal - area) < 0.5, `parmak izi alanı ${fpTotal}`);
    assert.ok(await win.$eval('#hs-fingerprint', (c) => c.width > 200 && c.height > 200));
    // Renk ölçütü değişince yüzey yeniden çizilir
    await win.selectOption('#hs-prop', 'shape');
    await win.waitForFunction(() => /−1 çukur|concave/.test(document.querySelector('#hs-note').textContent));
    assert.ok(await has('hirshfeld'));
    // Boşluklar
    await win.check('#hs-voids');
    await win.waitForFunction(() => /boşluk/.test(document.querySelector('#hs-stat').textContent));
    assert.ok(await has('hirshfeld-void'), 'boşluk yüzeyi çizildi');
    // Enerji çerçevesi sekmesi: komşu çiftleri listelenir
    await win.click('.hs-dialog [data-tab="fw"]');
    await win.waitForSelector('#hs-pairs tbody tr');
    const pairs = await win.$$eval('#hs-pairs tbody tr', (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent)));
    assert.ok(pairs.length >= 4, `çift sayısı ${pairs.length}`);
    assert.ok(num(pairs[0][4]) < 2.6, `en kısa temas ${pairs[0][4]}`);
    assert.equal(pairs[0][5], '—', 'enerji hesaplanmadan boş');
    await win.click('#hs-sheet');
    await win.waitForFunction(() => /Enerji çerçevesi/.test(document.querySelector('#toast').textContent));
    await win.click('.hs-dialog .btn.primary');
    await win.waitForSelector('.hs-dialog', { state: 'detached' });
    assert.equal(await has('hirshfeld'), false, 'pencere kapanınca yüzey kalkar');
    assert.deepEqual(ctx.errors, []);
  });
});
