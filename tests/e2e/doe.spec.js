'use strict';
/*
 * Deney tasarımı penceresi (uçtan uca):
 *  - tasarım sekmesi: tam/kesirli çarpanlı, tarama, merkezi birleşik, Box–Behnken, Latin hiperküp
 *  - tasarımın tabloya yazılması
 *  - çözümleme: etkiler (Pareto), varyans çözümlemesi, en iyi nokta ve grafik
 *  - Bayesçi öneri: sıradaki deneyler ve tabloya yazılması
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle } = require('./harness');

const DLG = '.doe-dlg';
const dec = (s) => Number(String(s).replace(/\s/g, '').replace(',', '.'));
// "1,23×10⁻⁸" gibi üst simgeli sayıları da okur
const SUP = { '⁻': '-', '⁺': '+', '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };
const numOf = (s) => {
  const t = String(s).replace(/\s/g, '').replace('−', '-');
  const m = /^(-?[\d.,]+)×10(.+)$/.exec(t);
  if (m) return dec(m[1]) * 10 ** Number([...m[2]].map((c) => SUP[c] || c).join(''));
  return dec(t);
};
const runs = (win) => win.$eval('#doe-preview', (e) => Number(e.dataset.runs || 0));
const kind = async (win, v) => { await win.selectOption('#doe-kind', v); await win.waitForTimeout(120); };

describe('Deney tasarımı', { timeout: 420000 }, () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-doe-'));
  let ctx; let win; const errors = [];
  before(async () => {
    ctx = await launch({ offline: true, userData });
    win = ctx.win;
    win.on('pageerror', (e) => errors.push(String(e)));
    await idle(win);
    await waitForTitle(win, 'kafein');
    await win.click('.view-switch [data-view="table"]');
  });
  after(async () => { if (ctx) await ctx.app.close(); fs.rmSync(userData, { recursive: true, force: true }); });

  it('tasarım kurulur: tam, kesirli, tarama, yanıt yüzeyi ve örnekleme', async () => {
    await win.click('#table-doe');                                   // boş tabloda da açılır
    await win.waitForSelector(`${DLG} #doe-preview`);
    assert.equal(await runs(win), 4, 'iki etken, iki düzey');
    await win.click(`${DLG} button:has-text("Etken ekle")`);
    assert.equal(await runs(win), 8);
    await win.click(`${DLG} button:has-text("Etken ekle")`);
    assert.equal(await runs(win), 16, 'dört etken');

    await kind(win, 'kesirli');
    assert.equal(await runs(win), 8, '2^(4−1)');
    assert.match(await win.textContent('#doe-note'), /D = A·B·C/);
    await kind(win, 'pb');
    assert.equal(await runs(win), 8, 'Plackett–Burman');
    await kind(win, 'ccd');
    assert.equal(await runs(win), 16 + 8 + 3, 'küp + eksen + merkez');
    assert.match(await win.textContent('#doe-note'), /döndürülebilir · α = 2/);
    await kind(win, 'bb');
    assert.equal(await runs(win), 24 + 3, 'Box–Behnken');
    await kind(win, 'lhs');
    assert.equal(await runs(win), 12, 'Latin hiperküp');
    const cells = await win.$$eval('#doe-preview tbody tr:first-child td', (t) => t.map((x) => x.textContent));
    assert.equal(cells.length, 6, '# + dört etken + yanıt');
    assert.equal(cells.at(-1), '', 'yanıt sütunu boş gelir');
  });

  it('tasarım tabloya yazılır', async () => {
    await kind(win, 'tam');
    await win.click('#doe-to-table');
    await win.waitForFunction(() => M3D.table.sheets.some((s) => /Deney tasarımı \(tam\)/.test(s.name)), null, { timeout: 30000 });
    const id = await win.evaluate(() => M3D.table.sheets.find((s) => /Deney tasarımı \(tam\)/.test(s.name)).id);
    await win.evaluate((i) => M3D.table.activate(i), id);                       // yeni sayfa kendi sekmesinde açılır
    await win.waitForFunction(() => M3D.table.sheet.kind === 'data' && M3D.table.matrix().body.length === 16, null, { timeout: 30000 });
    const m = await win.evaluate(() => M3D.table.matrix());
    assert.deepEqual(m.head, ['#', 'A', 'B', 'C', 'D', 'Yanıt']);
    assert.equal(m.body.length, 16);
  });

  it('çözümleme: etkiler, varyans çözümlemesi ve en iyi nokta', async () => {
    // Bilinen model: y = 50 + 6·a − 4·b + 3·a·b (kodlanmış), küçük gürültüyle, iki yineleme
    await win.evaluate(() => {
      const lv = [-1, 1];
      const rows = [];
      let seed = 7;
      const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 - 0.5; };
      for (let rep = 0; rep < 2; rep++) {
        for (const a of lv) for (const b of lv) for (const c of lv) {
          const y = 50 + 6 * a - 4 * b + 3 * a * b + rand() * 0.6;
          rows.push([rows.length + 1, 40 + 20 * a, 2 + 1 * b, c > 0 ? 'etanol' : 'su', Math.round(y * 1000) / 1000]);
        }
      }
      return M3D.table.saveSheet({ origin: 'deneme|doe', name: 'Verim denemesi', head: ['#', 'Sıcaklık', 'Süre', 'Çözücü', 'Verim'], rows })
        .then((r) => M3D.table.activate(r.id));
    });
    await win.waitForFunction(() => /Verim denemesi/.test(M3D.table.sheet.name), null, { timeout: 30000 });
    await win.click(`${DLG} [data-tab="analysis"]`);
    await win.waitForSelector('#doe-resp');
    assert.equal(await win.inputValue('#doe-resp'), 'Verim');
    for (const c of ['Sıcaklık', 'Süre', 'Çözücü']) await win.check(`${DLG} input[data-col="${c}"]`);
    await win.uncheck(`${DLG} input[data-col="#"]`).catch(() => {});
    await win.click('#doe-run');
    await win.waitForSelector('#doe-pareto .doe-bar');
    // satır: ad · çubuk · etki · p
    const bars = await win.$$eval('#doe-pareto .doe-bar', (b) => b.map((x) => [x.querySelector('.doe-bar-l').textContent, x.querySelector('.doe-bar-v').textContent, x.querySelector('.doe-bar-p').textContent]));
    assert.equal(bars[0][0], 'Sıcaklık', 'en büyük etki sıcaklık');
    assert.ok(Math.abs(dec(bars[0][1]) - 12) < 0.5, `etki ≈ 2·6 (${bars[0][1]})`);
    assert.equal(bars[1][0], 'Süre');
    assert.ok(Math.abs(dec(bars[1][1]) + 8) < 0.5, `etki ≈ −2·4 (${bars[1][1]})`);
    const sig = bars.filter((b) => numOf(b[2].replace('p =', '')) < 0.05).map((b) => b[0]);
    assert.ok(sig.includes('Sıcaklık') && sig.includes('Süre') && sig.includes('Sıcaklık·Süre'), JSON.stringify(sig));
    assert.ok(!sig.includes('Çözücü'), 'çözücü anlamsız');
    assert.match(await win.textContent('#doe-analysis .calc-note'), /R² = 0,99/);
    const opt = await win.textContent('#doe-opt');
    assert.match(opt, /Sıcaklık = 60/, opt);
    assert.match(opt, /Süre = 1/, opt);
    assert.ok(Math.abs(dec(opt.split(' @ ')[0]) - 57) < 1, `en yüksek yanıt 50+6+4−3 ≈ 57 (${opt})`);
    assert.equal(await win.$$eval(`${DLG} .calc-kin-plot canvas`, (c) => c.length) >= 1, true, 'yanıt yüzeyi çizildi');
    assert.ok((await win.$$eval('#doe-anova tbody tr', (r) => r.length)) >= 7, 'ANOVA satırları');
  });

  it('Bayesçi öneri: deneyler önerilir ve tabloya yazılır', async () => {
    await win.click(`${DLG} [data-tab="bayes"]`);
    await win.waitForSelector('#doe-suggest');
    for (const c of ['Sıcaklık', 'Süre', 'Çözücü']) await win.check(`${DLG} input[data-col="${c}"]`);
    await win.click('#doe-suggest');
    await win.waitForSelector('#doe-tip-table tbody tr');
    const tips = await win.$$eval('#doe-tip-table tbody tr', (r) => r.map((x) => [...x.children].map((c) => c.textContent)));
    assert.equal(tips.length, 3);
    for (const t of tips) {
      const s = dec(t[1]);
      assert.ok(s >= 20 && s <= 60, `sıcaklık aralıkta (${t[1]})`);
      assert.ok(['su', 'etanol'].includes(t[3]), t[3]);
      assert.match(t[4], /±/);
    }
    await win.click('#doe-tips-table');
    await win.waitForFunction(() => M3D.table.sheets.some((s) => /Deney önerileri/.test(s.name)), null, { timeout: 30000 });
    await win.evaluate(() => M3D.table.activate(M3D.table.sheets.find((s) => /Deney önerileri/.test(s.name)).id));
    await win.waitForFunction(() => /Deney önerileri/.test(M3D.table.sheet.name), null, { timeout: 30000 });
    const m = await win.evaluate(() => M3D.table.matrix());
    assert.equal(m.body.length, 3);
    assert.ok(m.head.includes('Sıcaklık') && m.head.includes('sd'), JSON.stringify(m.head));
    assert.deepEqual(errors, []);
  });
});
