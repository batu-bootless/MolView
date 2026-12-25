'use strict';
// Sağ panel: Sterik çözümleme ve Halkalar, düzlemler, çokyüzlüler (js/shape-cards.js)
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle, search } = require('./harness');

const num = (s) => parseFloat(String(s).replace('−', '-').replace('%', '').replace(',', '.'));

describe('Sterik çözümleme ve geometri şekilleri', () => {
  let ctx;
  let dir;
  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-shape-'));
    // Oktahedral, bir ekseni uzamış kobalt kompleksi (yalnız donörler ve H'ler)
    const L = [['Co', 0, 0, 0]];
    for (const [x, y, z, d] of [[1, 0, 0, 2], [-1, 0, 0, 2], [0, 1, 0, 2], [0, -1, 0, 2], [0, 0, 1, 2.2], [0, 0, -1, 2.2]]) L.push(['N', x * d, y * d, z * d]);
    fs.writeFileSync(path.join(dir, 'kobalt.xyz'), `${L.length}\nkobalt\n${L.map((a) => a.join(' ')).join('\n')}\n`);
    ctx = await launch({ offline: true });
    ctx.win.setDefaultTimeout(12000);
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => { if (ctx) await ctx.app.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  const smiles = async (q, n) => {
    await search(ctx.win, `smiles:${q}`);
    await ctx.win.waitForFunction((k) => M3D.viewer.atoms.length === k, n, { timeout: 30000 });
    await idle(ctx.win);
  };
  const cell = (label) => ctx.win.$eval('#steric-out', (t, l) => [...t.rows].find((r) => r.cells[0].textContent === l)?.cells[1].textContent, label);
  const extra = (k) => ctx.win.evaluate((x) => { const e = M3D.viewer.extras.get(x); return e ? { shapes: (e.shapes || []).length, labels: (e.labels || []).length } : null; }, k);

  it('şerit düğmesi kartı açar; trifenilfosfin için gömülü hacim, koni açıları ve harita', async () => {
    const { win } = ctx;
    await smiles('c1ccccc1P(c1ccccc1)c1ccccc1', 34);
    await win.evaluate(() => document.querySelector('#ts-steric').click());
    await win.waitForSelector('#steric-out');
    assert.ok(await win.$eval('#steric-card', (d) => d.open));
    const vb = num(await cell('Gömülü hacim'));
    assert.ok(vb > 22 && vb < 36, `%V: ${vb}`);
    const tol = num(await cell('Tolman koni açısı'));
    assert.ok(tol > 135 && tol < 175, `Tolman: ${tol}`);
    // Büyük küre daha çok boşluk demektir
    await win.fill('#steric-r', '6');
    await win.press('#steric-r', 'Enter');
    await win.waitForFunction((x) => Math.abs(parseFloat(document.querySelector('#steric-out').rows[0].cells[1].textContent.replace('%', '').replace(',', '.')) - x) > 1, vb);
    await win.fill('#steric-r', '3.5');
    await win.press('#steric-r', 'Enter');
    await win.waitForFunction((x) => Math.abs(parseFloat(document.querySelector('#steric-out').rows[0].cells[1].textContent.replace('%', '').replace(',', '.')) - x) < 0.05, vb);
    // Harita boş değil ve üzerinde gezinince yükseklik yazılır
    const painted = await win.$eval('#steric-map', (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const s = new Set(); for (let i = 0; i < d.length; i += 400) s.add(`${d[i]},${d[i + 1]},${d[i + 2]}`); return s.size; });
    assert.ok(painted > 4, `renk sayısı ${painted}`);
    await win.locator('#steric-map').hover();
    await win.waitForFunction(() => /yükseklik/.test(document.querySelector('.steric-tip').textContent));
    await win.check('#steric-cone');
    assert.ok((await win.evaluate(() => M3D.viewer.extras.has('steric'))));
  });

  it('iki bağlı atom seçilince Sterimol değerleri; tabloya kaydedilir; kart kapanınca şekiller kalkar', async () => {
    const { win } = ctx;
    await smiles('CC(C)(C)[H]', 14);
    await win.click('#steric-sub');
    await win.waitForSelector('#steric-hint');
    await win.evaluate(() => {
      const v = M3D.viewer.atoms;
      const q = v.findIndex((a) => a.elem === 'C' && a.bonds.filter((j) => v[j].elem === 'C').length === 3);
      M3D.BuilderUI.select([v[q].bonds.find((j) => v[j].elem === 'H'), q]);
    });
    await win.waitForSelector('#steric-out');
    const [L, B1, B5] = [num(await cell('L')), num(await cell('B1')), num(await cell('B5'))];
    assert.ok(Math.abs(L - 4.1) < 0.25 && Math.abs(B1 - 2.7) < 0.25 && Math.abs(B5 - 3.2) < 0.25, `${L} ${B1} ${B5}`);
    await win.click('#steric-save');
    await win.waitForFunction(() => /kaydedildi|güncellendi|eklendi/.test(document.querySelector('#toast, .toast')?.textContent || ''));
    await win.click('#steric-card summary');
    await win.waitForFunction(() => !M3D.viewer.extras.has('steric'));
  });

  it('sikloheksan sandalye; iki halkanın düzlem açısı; seçimden düzlem', async () => {
    const { win } = ctx;
    await smiles('C1CCCCC1c1ccccc1', 28);
    await win.evaluate(() => document.querySelector('#ts-shape').click());
    await win.waitForSelector('#ring-table');
    const rows = await win.$$eval('#ring-table tbody tr', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' ')));
    assert.equal(rows.length, 2);
    assert.ok(rows.some((r) => /Sandalye/.test(r)) && rows.some((r) => /Düzlemsel/.test(r)), rows.join(' | '));
    await win.locator('#ring-table tbody input').nth(0).check();
    await win.locator('#ring-table tbody input').nth(1).check();
    await win.waitForSelector('#plane-table tbody tr');
    const v = await win.$$eval('#plane-table tbody tr:first-child td.num', (t) => t.map((x) => x.textContent));
    assert.ok(num(v[0]) >= 0 && num(v[0]) <= 90 && num(v[1]) > 3.5 && num(v[1]) < 5, v.join(' '));
    assert.ok(await win.$eval('#plane-add', (b) => b.disabled));
    await win.evaluate(() => M3D.BuilderUI.select([0, 1, 2]));
    await win.waitForFunction(() => !document.querySelector('#plane-add').disabled);
    await win.click('#plane-add');
    await win.waitForFunction(() => document.querySelectorAll('#plane-table tbody tr:not(.sub)').length === 3);
    await win.click('#ring-save');
    await win.waitForFunction(() => /Halkalar/.test(document.querySelector('#toast, .toast')?.textContent || ''));
  });

  it('eşgüdüm çokyüzlüsü: oktahedron, bozulma, hacim; en uzak komşu değişince yenilenir', async () => {
    const { win } = ctx;
    await win.setInputFiles('#file-input', path.join(dir, 'kobalt.xyz'));
    await win.waitForFunction(() => M3D.viewer.atoms.length === 7, null, { timeout: 30000 });
    await win.waitForFunction(() => /^Co1/.test(document.querySelector('#poly-center')?.selectedOptions[0]?.textContent || '') && document.querySelector('#poly-table'));
    const t = await win.$eval('#poly-table', (x) => Object.fromEntries([...x.rows].map((r) => [r.cells[0].textContent, r.cells[1].textContent])));
    assert.equal(t['Biçim'], 'Oktahedral');
    assert.match(t['Komşu sayısı'], /^6/);
    assert.ok(Math.abs(num(t.Hacim) - (4 / 3) * 2 * 2 * 2.2) < 0.02, t.Hacim);
    assert.ok(Math.abs(num(t['Uzunluk bozulma indeksi']) - 0.043) < 0.002, t['Uzunluk bozulma indeksi']);
    await win.fill('#poly-max', '2.1');
    await win.press('#poly-max', 'Enter');
    await win.waitForFunction(() => /Kare düzlem/.test(document.querySelector('#poly-table').textContent));
  });

  it('İngilizcede kartlar çevrilir', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await idle(win);
    await win.waitForFunction(() => /Rings, planes/.test(document.querySelector('#shape-card summary').textContent), null, { timeout: 15000 });
    await smiles('C1CCCCC1c1ccccc1', 28);
    if (!(await win.$eval('#shape-card', (d) => d.open))) await win.evaluate(() => document.querySelector('#ts-shape').click());
    await win.waitForSelector('#ring-table');
    const s = await win.$eval('#shape-body', (x) => x.innerText);
    assert.doesNotMatch(s, /[ğışĞİŞ]/, s);
  });
});
