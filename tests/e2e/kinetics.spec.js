'use strict';
/*
 * Kinetik penceresi (uçtan uca), sahte motorla:
 *  - Hız sabiti: giren ve geçiş durumu seçilir, ΔG‡/κ/k tablosu ve k(T) grafiği gelir; tünelleme kapatılınca κ = 1
 *  - farklı yöntemle yapılmış hesap seçilince uyarı çıkar
 *  - Kinetik model: şema çözülür, derişim tablosu ve akı gelir; deneysel noktalara uydurma hız sabitini bulur
 *  - Mikrokanonik (RRKM): engel kendiliğinden gelir, k(E) tablosu ve grafiği çizilir
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { launch, waitForTitle, idle } = require('./harness');

const FAKE = path.join(__dirname, 'fake-qm.js');
const HF = { method: 'hf', basis: 'sto-3g', solvent: { model: 'none' }, charge: 0, mult: 1 };
const DLG = '.calc-kin-dlg';

async function run(win, model) {
  const v = await win.evaluate((x) => M3D.calcCtl.setModel(x), model);
  assert.deepEqual(v.errors, []);
  const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
  assert.ok(r && r.id, JSON.stringify(r));
  await win.waitForFunction((i) => M3D.calcCtl.jobs().some((j) => j.id === i && j.status === 'done'), r.id, { timeout: 90000 });
  return r.id;
}
/** Tablodaki satır: başlık metni → değer. */
const kv = (win) => win.evaluate((d) => {
  const out = {};
  for (const tr of document.querySelectorAll(`${d} .calc-kin-out tbody tr`)) {
    const k = (tr.querySelector('th') || {}).textContent || '';
    const v = (tr.querySelector('td') || {}).textContent || '';
    if (k) out[k] = v;
  }
  return out;
}, DLG);
const msgs = (win) => win.evaluate((d) => [...document.querySelectorAll(`${d} .calc-msg`)].map((p) => p.textContent), DLG);
const SUP = { '⁻': '-', '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };
/** "6,589×10¹²" ya da "1,23" biçimindeki sayıyı okur. */
const numOf = (s) => {
  const t = String(s || '').replace('−', '-').replace(/\s.*$/, '');
  const dec = (x) => Number(String(x).replace(',', '.'));
  const m = /^(-?[\d.,]+)×10(.+)$/.exec(t);
  if (m) return dec(m[1]) * 10 ** Number([...m[2]].map((c) => SUP[c] || c).join(''));
  return dec(t);
};

describe('Kinetik: hız sabiti, model ve RRKM', { timeout: 300000 }, () => {
  let ctx;
  const ids = {};
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '20', MOLVIEW_QM_FAKE_IMAG: '1' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 900 });
    await ctx.win.click('[data-view="calc"]');
    await ctx.win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
    ids.a = await run(ctx.win, { ...HF, jobType: 'optfreq' });
    ids.b = await run(ctx.win, { ...HF, jobType: 'freq' });
    ids.c = await run(ctx.win, { ...HF, method: 'gfn2', jobType: 'optfreq' });
  });
  after(async () => ctx && ctx.app.close());

  it('hız sabiti: ΔG‡, κ ve k verilir, k(T) grafiği çizilir', async () => {
    const { win } = ctx;
    await win.click('#calc-kinetics');
    await win.waitForSelector(`${DLG} .calc-kin-out table`, { timeout: 30000 });
    // Giren: ilk hesap, geçiş durumu: ikinci hesap (aynı yöntem)
    const picks = win.locator(`${DLG} .calc-kin-pick select`);
    await picks.nth(0).selectOption(ids.a);
    await picks.nth(1).selectOption(ids.b);
    await win.waitForFunction((d) => /κ/.test(document.querySelector(`${d} .calc-kin-out`).textContent || ''), DLG, { timeout: 20000 });
    const rows = await kv(win);
    const keys = Object.keys(rows).join(' | ');
    assert.ok(/ΔG‡/.test(keys) && /ΔH‡/.test(keys) && /ΔS‡/.test(keys), keys);
    const kk = Object.keys(rows).find((k) => /^k \(/.test(k));
    assert.ok(kk, keys);
    assert.ok(Number.isFinite(numOf(rows[kk])) && numOf(rows[kk]) > 0, `k = ${rows[kk]}`);
    assert.equal(kk.includes('1/s'), true, `tek moleküllü: ${kk}`);
    const kap = Object.keys(rows).find((k) => /κ/.test(k));
    assert.ok(numOf(rows[kap]) > 1, `Wigner κ > 1 (${rows[kap]})`);
    assert.ok(await win.locator(`${DLG} .calc-kin-plot canvas`).count(), 'k(T) grafiği çizildi');
    assert.ok(!(await msgs(win)).some((t) => /farklı yöntem/.test(t)), 'aynı yöntemde uyarı yok');
  });

  it('tünelleme kapatılınca κ = 1; farklı yöntem uyarı verir', async () => {
    const { win } = ctx;
    await win.selectOption(`${DLG} .calc-kin-opts select >> nth=0`, 'yok');
    await win.waitForFunction((d) => /1,000|1\.000/.test(document.querySelector(`${d} .calc-kin-out`).textContent || ''), DLG, { timeout: 20000 });
    const rows = await kv(win);
    assert.equal(numOf(rows[Object.keys(rows).find((k) => /κ/.test(k))]), 1);
    await win.selectOption(`${DLG} .calc-kin-pick select >> nth=1`, ids.c);
    await win.waitForFunction((d) => /farklı yöntem/.test(document.querySelector(`${d} .calc-kin-out`).textContent || ''), DLG, { timeout: 20000 });
    await win.selectOption(`${DLG} .calc-kin-opts select >> nth=0`, 'wigner');
  });

  it('kinetik model: şema çözülür, derişim ve akı tablosu gelir', async () => {
    const { win } = ctx;
    await win.click(`${DLG} .calc-kin-tabs button >> nth=1`);
    await win.waitForSelector(`${DLG} .calc-kin-scheme`);
    await win.fill(`${DLG} .calc-kin-scheme`, 'A -> B ; k=0.5\nB -> C ; k=0.1');
    await win.dispatchEvent(`${DLG} .calc-kin-scheme`, 'change');
    await win.waitForFunction((d) => document.querySelectorAll(`${d} .calc-kin-c0 .calc-kin-c0i`).length === 3, DLG, { timeout: 10000 });
    await win.fill(`${DLG} .calc-kin-c0 input >> nth=0`, '1');
    await win.dispatchEvent(`${DLG} .calc-kin-c0 input >> nth=0`, 'change');
    await win.click(`${DLG} button:has-text("Çöz")`);
    await win.waitForFunction((d) => /Akı/.test(document.querySelector(`${d} .calc-kin-out`).textContent || ''), DLG, { timeout: 30000 });
    const cells = await win.evaluate((d) => [...document.querySelectorAll(`${d} .calc-kin-out table`)][0].querySelectorAll('tbody tr').length, DLG);
    assert.equal(cells, 3, 'üç tür');
    const final = await win.evaluate((d) => {
      const t = [...document.querySelectorAll(`${d} .calc-kin-out table`)][0];
      return [...t.querySelectorAll('tbody tr')].map((r) => [...r.children].map((c) => c.textContent));
    }, DLG);
    const A = numOf(final[0][2]);
    const C = numOf(final[2][2]);
    assert.ok(A < 0.01, `A tükendi (${final[0][2]})`);
    assert.ok(C > 0.5, `C birikti (${final[2][2]})`);
    assert.ok(await win.locator(`${DLG} .calc-kin-plot canvas`).count(), 'derişim grafiği çizildi');
  });

  it('deneysel eğriye uydurma hız sabitini bulur', async () => {
    const { win } = ctx;
    await win.fill(`${DLG} .calc-kin-scheme`, 'A -> B ; k=0.05');
    await win.dispatchEvent(`${DLG} .calc-kin-scheme`, 'change');
    await win.waitForFunction((d) => document.querySelectorAll(`${d} .calc-kin-c0 .calc-kin-c0i`).length === 2, DLG, { timeout: 10000 });
    await win.fill(`${DLG} .calc-kin-c0 input >> nth=0`, '1');
    await win.dispatchEvent(`${DLG} .calc-kin-c0 input >> nth=0`, 'change');
    // k = 0,2 için A(t) = e^{−0,2t}
    const pts = [0, 2, 4, 6, 8, 10, 15, 20].map((t) => `${t} ${Math.exp(-0.2 * t).toFixed(5)}`).join('\n');
    await win.fill(`${DLG} .calc-kin-exp`, pts);
    await win.dispatchEvent(`${DLG} .calc-kin-exp`, 'change');
    await win.click(`${DLG} button:has-text("Uydur")`);
    await win.waitForFunction((d) => /Uydurma bitti/.test(document.querySelector(`${d} .calc-kin-out`).textContent || ''), DLG, { timeout: 60000 });
    const txt = (await msgs(win)).find((t) => /Uydurma bitti/.test(t));
    const k = Number((/k = ([\d,.]+)/.exec(txt) || [])[1].replace(',', '.'));
    assert.ok(Math.abs(k - 0.2) < 0.02, `k ≈ 0,2 bulundu: ${txt}`);
    const scheme = await win.inputValue(`${DLG} .calc-kin-scheme`);
    const written = Number((/k=([\d.]+)/.exec(scheme) || [])[1]);
    assert.ok(Math.abs(written - 0.2) < 0.02, `uydurulan sabit şemaya yazıldı: ${scheme}`);
  });

  it('RRKM: engel kendiliğinden gelir, k(E) tablosu çizilir', async () => {
    const { win } = ctx;
    await win.click(`${DLG} .calc-kin-tabs button >> nth=2`);
    await win.waitForSelector(`${DLG} .calc-kin-opts button`);
    const sels = win.locator(`${DLG} .calc-kin-opts select`);
    await sels.nth(0).selectOption(ids.a);
    await sels.nth(1).selectOption(ids.b);
    await win.click(`${DLG} button:has-text("Hesapla")`);
    await win.waitForFunction((d) => /E₀/.test(document.querySelector(`${d} .calc-kin-out`).textContent || ''), DLG, { timeout: 60000 });
    const rows = await win.evaluate((d) => [...document.querySelectorAll(`${d} .calc-kin-out tbody tr`)].map((r) => [...r.children].map((c) => c.textContent)), DLG);
    assert.ok(rows.length >= 5, `k(E) satırları (${rows.length})`);
    assert.ok(rows.every((r) => /\d/.test(r[1]) || r[1] === '—'), JSON.stringify(rows));
    assert.ok(await win.locator(`${DLG} .calc-kin-plot canvas`).count(), 'k(E) grafiği çizildi');
    await win.keyboard.press('Escape');
    await win.waitForSelector(DLG, { state: 'detached' });
  });
});
