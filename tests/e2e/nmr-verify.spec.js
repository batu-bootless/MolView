'use strict';
/*
 * Ham spektrum ve doğrulama penceresi (uçtan uca):
 *  - şerit düğmesi pencereyi açar; FID dosyası okunur, işlenir, tepe ve integral tablosu çıkar
 *  - işleme ayarları (çizgi genişletme, gürültü katı) tabloyu değiştirir
 *  - doğrulama sekmesi: etanol spektrumu etanol yapısıyla uyar, yanlış yapı uymaz
 *  - açık yapıların toplu sıralaması ve tabloya kaydetme
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle, search } = require('./harness');

const DLG = '.nr-dialog';
const dec = (s) => Number(String(s).replace(/\s/g, '').replace('−', '-').replace(',', '.'));

/** Sentetik ¹H FID: verilen ppm'lerde çizgiler (JCAMP NTUPLES). */
function fidFile(lines, o = {}) {
  const sf = o.sf || 400; const sw = o.sw || 8000; const n = o.n || 4096;
  const dwell = 1 / sw;
  const re = []; const im = [];
  for (let i = 0; i < n; i++) {
    const t = i * dwell;
    let a = 0; let b = 0;
    for (const [ppm, amp] of lines) {
      const f = ppm * sf;
      const d = Math.exp(-Math.PI * 3 * t);
      a += amp * Math.cos(2 * Math.PI * f * t) * d;
      b += amp * Math.sin(2 * Math.PI * f * t) * d;
    }
    re.push(Math.round(a * 1e4)); im.push(Math.round(b * 1e4));
  }
  const page = (name, v) => {
    let s = `##PAGE= ${name}\n##DATA TABLE= (X++(Y..Y)), PROFILE\n`;
    for (let i = 0; i < v.length; i += 8) s += `${i} ${v.slice(i, i + 8).join(' ')}\n`;
    return s;
  };
  return ['##TITLE= deneme FID', '##JCAMP-DX= 5.01', '##DATA TYPE= NMR FID',
    `##.OBSERVE FREQUENCY= ${sf}`, '##.OBSERVE NUCLEUS= ^1H', '##NTUPLES= NMR FID',
    '##VAR_NAME= TIME, FID/REAL, FID/IMAG', '##FIRST= 0, 0, 0', `##LAST= ${(n - 1) * dwell}, 0, 0`,
    `##$SW= ${sw}`, page('R', re) + page('I', im) + '##END NTUPLES= NMR FID', '##END='].join('\n');
}

describe('Ham spektrum ve doğrulama', { timeout: 420000 }, () => {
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

  /** Şerit düğmesi: dar pencerede "»" menüsüne katlanmışsa oradan tıklanır. */
  const ribbon = async (key) => {
    if (await win.isVisible(`#ts-${key}`)) { await win.click(`#ts-${key}`); return; }
    await win.click('#ts-more');
    await win.waitForSelector('.ts-pop .ts-more-item');
    const title = await win.getAttribute(`#ts-${key}`, 'title');
    await win.click(`.ts-pop .ts-more-item:has-text("${title.split(':')[0]}")`);
  };
  const openCard = async () => {
    if (!(await win.$(`${DLG}[open]`))) await ribbon('spectrum2');
    await win.waitForSelector(`${DLG}[open] #nr-raw-out`);
  };
  const loadFid = async (lines, name = 'deney.jdx') => {
    await openCard();
    await win.setInputFiles(`${DLG} input[type=file]`, { name, mimeType: 'text/plain', buffer: Buffer.from(fidFile(lines)) });
    await win.waitForFunction((d) => /tepe/.test(document.querySelector(`${d} #nr-raw-out`).textContent), DLG, { timeout: 60000 });
  };
  const peakRows = () => win.$$eval(`${DLG} #nr-peaks tbody tr`, (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent.trim())));
  const tab = async (k) => {
    await win.click(`${DLG} [data-tab="${k}"]`);
    await win.waitForTimeout(120);
  };
  const setField = async (sel, v) => {
    await win.fill(`${DLG} ${sel}`, String(v));
    await win.dispatchEvent(`${DLG} ${sel}`, 'change');
    await win.waitForTimeout(200);
  };

  it('FID dosyası işlenir: tepe listesi ve integral çıkar', async () => {
    await loadFid([[7.26, 1], [2.1, 3]]);
    const out = await win.textContent(`${DLG} #nr-raw-out`);
    assert.match(out, /deneme FID/, `özet: ${out}`);
    assert.match(out, /400[.,]0 MHz/, `özet: ${out}`);
    const rows = await peakRows();
    assert.equal(rows.length, 2, `tepe satırı: ${JSON.stringify(rows)}`);
    assert.ok(Math.abs(dec(rows[0][0]) - 7.26) < 0.05, `ilk tepe ${rows[0][0]}`);
    assert.ok(Math.abs(dec(rows[1][0]) - 2.1) < 0.05, `ikinci tepe ${rows[1][0]}`);
    assert.equal(rows[0][1], 's');
    const rel = dec(rows[1][4]) / dec(rows[0][4]);
    assert.ok(Math.abs(rel - 3) < 0.4, `integral oranı ${rel}`);
    const plot = await win.$$eval(`${DLG} #nr-plot canvas`, (c) => c.length);
    assert.ok(plot > 0, 'spektrum çizilmeli');
  });

  it('en küçük tepe eşiği yükseltilince zayıf tepe elenir', async () => {
    await loadFid([[7.26, 1], [2.1, 0.02]]);
    const once = (await peakRows()).length;
    assert.equal(once, 2, 'iki çizgi');
    await setField('#nr-rel', 5);
    const sonra = (await peakRows()).length;
    assert.equal(sonra, 1, `${once} → ${sonra}`);
    await setField('#nr-rel', 0.5);
  });

  it('etanol spektrumu etanol yapısıyla uyar', async () => {
    await search(win, 'smiles:CCO');
    await win.waitForFunction(() => M3D.viewer.atoms.length === 9, null, { timeout: 60000 });
    await idle(win);
    if (await win.$(`${DLG}[open]`)) await win.evaluate((d) => document.querySelector(d).close(), DLG);
    await loadFid([[3.72, 2], [2.6, 1], [1.25, 3]]);
    await tab('verify');
    await win.click(`${DLG} #nr-verify`);
    await win.waitForSelector(`${DLG} #nr-score .nr-badge`);
    const puan = dec(await win.textContent(`${DLG} #nr-score .nr-badge strong`));
    assert.ok(puan > 70, `puan ${puan}`);
    const yargi = await win.textContent(`${DLG} #nr-score .nr-verdict strong`);
    assert.ok(/uyuyor|kararsız/.test(yargi), `yargı: ${yargi}`);
    const rows = await win.$$eval(`${DLG} #nr-assign tbody tr`, (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent.trim())));
    assert.ok(rows.length >= 3, `atama satırı: ${JSON.stringify(rows)}`);
    for (const r of rows.slice(0, 3)) assert.ok(Math.abs(dec(r[3])) < 1.5, `fark ${r[3]}`);
  });

  it('elle girilen kestirim listesi uyuşmazlığı gösterir', async () => {
    await tab('verify');
    await win.selectOption(`${DLG} #nr-source`, 'elle');
    await win.fill(`${DLG} #nr-pred`, '9,8; 8,2; 7,5');
    await win.click(`${DLG} #nr-verify`);
    await win.waitForSelector(`${DLG} #nr-score .nr-badge`);
    const puan = dec(await win.textContent(`${DLG} #nr-score .nr-badge strong`));
    assert.ok(puan < 55, `yanlış liste puanı ${puan}`);
    assert.ok(await win.isVisible(`${DLG} .nr-badge.bad`), 'kötü uyum imlenmeli');
    await win.fill(`${DLG} #nr-pred`, '');
    await win.selectOption(`${DLG} #nr-source`, 'kural');
  });

  it('açık yapılar sıralanır ve tabloya kaydedilir', async () => {
    await tab('verify');
    await win.click(`${DLG} #nr-batch-run`);
    await win.waitForSelector(`${DLG} #nr-batch tbody tr`);
    const rows = await win.$$eval(`${DLG} #nr-batch tbody tr`, (rs) => rs.map((r) => [...r.cells].map((c) => c.textContent.trim())));
    assert.ok(rows.length >= 1, 'aday satırı');
    for (let i = 1; i < rows.length; i++) assert.ok(dec(rows[i - 1][2]) >= dec(rows[i][2]), 'puana göre sıralı');
    await win.click(`${DLG} #nr-sheet`);
    await win.waitForTimeout(400);
    const sheet = await win.$$eval('#doc-tabs .tb-tab', (t) => t.length);
    assert.ok(sheet >= 1, 'sekme listesi durmalı');
    assert.deepEqual(errors, [], `sayfa hatası: ${errors.join(' | ')}`);
  });
});
