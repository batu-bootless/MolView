'use strict';
/*
 * pKa ve tautomer penceresi (uçtan uca):
 *  - şerit düğmesi pencereyi açar; asetik asitte karboksil merkezi ve pKa kestirimi
 *  - glisinde iki merkez, izoelektrik nokta, pH'a göre mikro-tür dağılımı
 *  - tautomer sekmesi: amit/imidik asit sıralaması, keto–enol anahtarı
 *  - termodinamik döngü ve tabloya kaydetme
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle, search } = require('./harness');

const DLG = '.pka-dialog';
const dec = (s) => Number(String(s).replace(/\s/g, '').replace('−', '-').replace(',', '.'));

describe('pKa ve tautomer', { timeout: 420000 }, () => {
  let ctx; let win; const errors = [];
  before(async () => {
    ctx = await launch({ offline: true });
    win = ctx.win;
    win.setDefaultTimeout(20000);
    win.on('pageerror', (e) => errors.push(String(e)));
    await waitForTitle(win, 'Kafein');
    await idle(win);
  });
  after(async () => { if (ctx) await ctx.app.close(); });

  /** SMILES'tan yapı açar ve pencereyi (yeniden) kurar. */
  const load = async (smi, atoms) => {
    if (await win.$(`${DLG}[open]`)) await win.evaluate((d) => document.querySelector(d).close(), DLG);
    await search(win, `smiles:${smi}`);
    await win.waitForFunction((k) => M3D.viewer.atoms.length === k, atoms, { timeout: 60000 });
    await idle(win);
    await ribbon('pka');
    await win.waitForSelector(`${DLG}[open] #pka-sites`);
  };
  /** Şerit düğmesi: dar pencerede "»" menüsüne katlanmışsa oradan tıklanır. */
  const ribbon = async (key) => {
    if (await win.isVisible(`#ts-${key}`)) { await win.click(`#ts-${key}`); return; }
    await win.click('#ts-more');
    await win.waitForSelector('.ts-pop .ts-more-item');
    const title = await win.getAttribute(`#ts-${key}`, 'title');
    await win.click(`.ts-pop .ts-more-item:has-text("${title.split(':')[0]}")`);
  };
  const cells = (row) => win.$$eval(`${DLG} #pka-sites tbody tr`, (rs, i) => [...(rs[i] || { cells: [] }).cells].map((c) => c.textContent.trim()), row);
  const setPh = async (v) => {
    await win.fill(`${DLG} #pka-ph`, String(v));
    await win.dispatchEvent(`${DLG} #pka-ph`, 'change');
    await win.waitForTimeout(120);
  };

  it('asetik asit: karboksil merkezi bulunur, pKa kestirilir, dağılım çizilir', async () => {
    await load('CC(=O)O', 8);
    const rows = await win.$$eval(`${DLG} #pka-sites tbody tr`, (r) => r.length);
    assert.equal(rows, 1, 'tek merkez');
    const c = await cells(0);
    assert.equal(c[1], 'asit');
    assert.equal(c[2], 'karboksilik asit');
    const pka = dec(c[3]);
    assert.ok(Math.abs(pka - 4.76) < 0.4, `pKa: ${c[3]}`);
    assert.equal(c[6], 'Taft');
    assert.match(await win.textContent(`${DLG} #pka-summary`), /ortalama yük/);
    assert.ok(await win.isVisible(`${DLG} #pka-plot canvas`), 'dağılım grafiği çizildi');

    // eşlenik baz: proton alınmış yapı sahnede açılır
    await win.click(`${DLG} #pka-open-ion`);
    await win.waitForFunction(() => M3D.viewer.atoms.length === 7);
    const els = await win.evaluate(() => M3D.viewer.atoms.map((a) => a.elem || a.el).sort().join(''));
    assert.equal(els, 'CCHHHOO', `eşlenik bazın atomları: ${els}`);
  });

  it('glisin: iki merkez, izoelektrik nokta ve pH ile değişen mikro-türler', async () => {
    await load('NCC(=O)O', 10);
    assert.equal(await win.$$eval(`${DLG} #pka-sites tbody tr`, (r) => r.length), 2);
    const kinds = await win.$$eval(`${DLG} #pka-sites tbody tr`, (rs) => rs.map((r) => r.cells[1].textContent.trim()));
    assert.deepEqual(kinds.slice().sort(), ['asit', 'baz']);
    const sum = await win.textContent(`${DLG} #pka-summary`);
    const pi = dec(/izoelektrik nokta ([\d,]+)/.exec(sum)[1]);
    assert.ok(Math.abs(pi - 6.0) < 1.3, `izoelektrik nokta: ${sum}`);

    await win.click(`${DLG} [data-tab="micro"]`);
    await win.waitForSelector(`${DLG} #pka-micro .pka-bar`);
    await setPh(1);
    const low = await win.$$eval(`${DLG} #pka-micro .pka-bar`, (rs) => rs.map((r) => [r.querySelector('.pka-bar-q').textContent, r.querySelector('.pka-bar-v').textContent]));
    assert.equal(low[0][0], '+1', 'asitli ortamda katyon baskın');
    assert.ok(dec(low[0][1].replace('%', '')) > 90, `pay: ${low[0][1]}`);
    await setPh(12);
    const high = await win.$$eval(`${DLG} #pka-micro .pka-bar`, (rs) => rs.map((r) => r.querySelector('.pka-bar-q').textContent));
    assert.equal(high[0], '-1', 'bazik ortamda anyon baskın');
    await setPh(7.4);
  });

  it('asetamit: amit biçimi imidik asitten kararlı çıkar', async () => {
    await load('CC(=O)N', 9);
    await win.click(`${DLG} [data-tab="taut"]`);
    await win.waitForSelector(`${DLG} #pka-taut-table tbody tr`);
    const rows = await win.$$eval(`${DLG} #pka-taut-table tbody tr`, (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent.trim())));
    assert.equal(rows.length, 2, `tautomer sayısı: ${rows.length}`);
    assert.equal(rows[0][1], 'girdi yapısı');
    assert.equal(dec(rows[0][2]), 0);
    assert.ok(/amit/.test(rows[0][4]), `katkılar: ${rows[0][4]}`);
    assert.ok(dec(rows[1][2]) > 8, `imidik asit bağıl enerjisi: ${rows[1][2]}`);
    await win.click(`${DLG} #pka-open-taut`);
    await win.waitForFunction(() => /Baskın tautomer/.test(document.querySelector('#toast').textContent));
  });

  it('aseton: keto–enol anahtarı enol tautomerini getirir', async () => {
    await load('CC(C)=O', 10);
    await win.click(`${DLG} [data-tab="taut"]`);
    await win.waitForSelector(`${DLG} #pka-taut-table tbody tr`);
    assert.equal(await win.$$eval(`${DLG} #pka-taut-table tbody tr`, (r) => r.length), 1, 'hetero göç yok');
    await win.check(`${DLG} #pka-carbon`);
    await win.waitForFunction((d) => document.querySelectorAll(`${d} #pka-taut-table tbody tr`).length > 1, DLG);
    const rows = await win.$$eval(`${DLG} #pka-taut-table tbody tr`, (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent.trim())));
    assert.equal(rows[0][1], 'girdi yapısı', 'keto biçimi baskın');
    assert.ok(dec(rows[1][2]) > 6, `enol bağıl enerjisi: ${rows[1][2]}`);
    assert.ok(/enol/.test(rows[1][4]), `katkılar: ${rows[1][4]}`);
    await win.uncheck(`${DLG} #pka-carbon`);
  });

  it('fenol: termodinamik döngü ve tabloya kaydetme', async () => {
    await load('Oc1ccccc1', 13);
    const c = await cells(0);
    assert.equal(c[2], 'fenol');
    assert.ok(Math.abs(dec(c[3]) - 9.99) < 0.4, `pKa: ${c[3]}`);
    assert.equal(c[6], 'Hammett');

    await win.click(`${DLG} #pka-cycle summary`);
    for (const [sel, v] of [['#pka-ref-gah', '-80'], ['#pka-ref-ga', '-80.4'], ['#pka-ref-pka', '4.76'], ['#pka-gah', '-80'], ['#pka-ga', '-80.4']]) {
      await win.fill(`${DLG} ${sel}`, v);
    }
    await win.click(`${DLG} #pka-cycle-run`);
    const out = await win.textContent(`${DLG} #pka-cycle-out`);
    assert.match(out, /pKa = 4,76/);
    assert.match(out, /bağıl/);

    await win.click(`${DLG} #pka-sheet`);
    await win.waitForFunction(() => window.M3D.table && M3D.table.sheets.some((s) => /pKa/.test(s.name)));
    const sheet = await win.evaluate(() => {
      const s = M3D.table.sheets.find((x) => /pKa/.test(x.name));
      return { name: s.name, count: s.count, kind: s.kind };
    });
    assert.equal(sheet.count, 1, JSON.stringify(sheet));
    assert.equal(sheet.kind, 'data');
    assert.deepEqual(errors, []);
  });
});
