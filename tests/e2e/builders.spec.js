'use strict';
/*
 * Yapı kurucular penceresi (uçtan uca):
 *  - şerit düğmesi pencereyi açar; polimer sekmesinde zincir formülü, kütlesi ve dağılımı
 *  - taktisite ve kopolimer seçenekleri SMILES'i değiştirir
 *  - çözücü kutusu: su kutusu hedef yoğunlukta dolar, sahnede açılır
 *  - dilim: açık kristalden (hkl) düzlemi kesilir, bölgeler bulunur, adsorbat yerleşir
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { launch, waitForTitle, idle } = require('./harness');

const DLG = '.bd-dialog';
const CIF = path.join(__dirname, '..', 'fixtures', 'nacl.cif');
const dec = (s) => Number(String(s).replace(/\s/g, '').replace('−', '-').replace(',', '.'));

describe('Yapı kurucular', { timeout: 480000 }, () => {
  let ctx; let win; const errors = [];
  before(async () => {
    ctx = await launch({ offline: true, args: [CIF] });
    win = ctx.win;
    win.setDefaultTimeout(20000);
    win.on('pageerror', (e) => errors.push(String(e)));
    await waitForTitle(win, 'nacl.cif');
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
    if (!(await win.$(`${DLG}[open]`))) await ribbon('builder');
    await win.waitForSelector(`${DLG}[open] #bd-mon-a`);
  };
  const tab = async (k) => {
    await win.click(`${DLG} [data-tab="${k}"]`);
    await idle(win);
  };

  it('polimer sekmesi: zincir formülü, kütlesi ve dağılımı gelir', async () => {
    await openCard();
    await win.waitForSelector(`${DLG} #bd-poly-out`);
    const out = await win.textContent(`${DLG} #bd-poly-out`);
    assert.match(out, /C40H82/, `özet: ${out}`);                 // 20 etilen birimi + hidrojen uçlar
    const mn = dec(/Mn ([\d.,]+)/.exec(out)[1]);
    const pdi = dec(/Đ ([\d.,]+)/.exec(out)[1]);
    assert.ok(mn > 1000 && mn < 2000, `Mn: ${mn}`);              // p = 0,98 → 28,05/0,02
    assert.ok(Math.abs(pdi - 1.98) < 0.05, `Đ: ${pdi}`);
    const smi = await win.textContent(`${DLG} #bd-poly-smiles`);
    assert.equal((smi.match(/C/g) || []).length, 40);
    assert.ok(!smi.includes('*'), 'bağlanma ucu kalmamalı');
    const plot = await win.$(`${DLG} #bd-poly-plot canvas`);
    assert.ok(plot, 'dağılım grafiği çizilmeli');
  });

  it('monomer, birim sayısı ve taktisite seçimi zinciri değiştirir', async () => {
    await openCard();
    await win.selectOption(`${DLG} #bd-mon-a`, 'propilen');
    await win.fill(`${DLG} #bd-n`, '8');
    await win.dispatchEvent(`${DLG} #bd-n`, 'change');
    await idle(win);
    const iso = await win.textContent(`${DLG} #bd-poly-smiles`);
    assert.match(await win.textContent(`${DLG} #bd-poly-out`), /C24H50/);
    assert.ok(iso.includes('@'), `izotaktik zincirde stereo işareti: ${iso}`);
    await win.selectOption(`${DLG} #bd-tac`, 'sindiyotaktik');
    await idle(win);
    const syn = await win.textContent(`${DLG} #bd-poly-smiles`);
    assert.notEqual(syn, iso);
    // kopolimer: ikinci monomer seçilince dizi alanı görünür
    await win.selectOption(`${DLG} #bd-mon-b`, 'stiren');
    await idle(win);
    assert.ok(await win.isVisible(`${DLG} #bd-mode`), 'dizi seçimi görünmeli');
    const co = await win.textContent(`${DLG} #bd-poly-out`);
    assert.match(co, /C44H58/, `kopolimer özeti: ${co}`);        // 4 propilen + 4 stiren + 2 H ucu
  });

  it('çözücü kutusu hedef yoğunlukta dolar ve sahnede açılır', async () => {
    await openCard();
    await tab('box');
    await win.selectOption(`${DLG} #bd-solvent`, 'su');
    assert.equal(dec(await win.inputValue(`${DLG} #bd-density`)), 0.997);
    await win.fill(`${DLG} #bd-box`, '20');
    await win.dispatchEvent(`${DLG} #bd-box`, 'change');
    await win.click(`${DLG} #bd-box-run`);
    await win.waitForFunction(() => {
      const el = document.querySelector('.bd-dialog #bd-box-out');
      return el && /çözücü molekülü|solvent molecules/.test(el.textContent);
    }, null, { timeout: 120000 });
    const out = await win.textContent(`${DLG} #bd-box-out`);
    const n = Number(/(\d+) çözücü/.exec(out)[1]);
    assert.ok(n > 200 && n < 300, `20³ Å kutuda su sayısı: ${n}`);   // 0,997 g/cm³ → ~266
    const d = dec(/yoğunluk ([\d.,]+)/.exec(out)[1]);
    assert.ok(Math.abs(d - 0.997) < 0.02, `yoğunluk: ${d}`);
    const total = Number(/(\d+) atom/.exec(out)[1]);
    assert.equal(total, 3 * n + 8, `toplam atom (açık NaCl kristali çözünen olarak girer): ${total}`);
    await win.click(`${DLG} #bd-box-open`);
    await win.waitForFunction((k) => M3D.viewer.atoms.length === k, total, { timeout: 120000 });
    const els = await win.evaluate(() => {
      const c = {};
      for (const a of M3D.viewer.atoms) c[a.elem] = (c[a.elem] || 0) + 1;
      return c;
    });
    assert.equal(els.O, n, 'her çözücü molekülünde bir oksijen');
    assert.equal(els.H, 2 * n);
    assert.equal((els.Na || 0) + (els.Cl || 0), 8, 'çözünen kutuya girer');
  });

  it('dilim: kristalden (100) kesilir, bölgeler bulunur, adsorbat yerleşir', async () => {
    // kutu yapısından sonra kristal sekmesine dönülür
    await win.evaluate((d) => { const x = document.querySelector(d); if (x) x.close(); }, DLG);
    await win.click('#doc-tabs .tb-tab');
    await waitForTitle(win, 'nacl.cif');
    await idle(win);
    await openCard();
    await tab('slab');
    await win.fill(`${DLG} #bd-h`, '1');
    await win.fill(`${DLG} #bd-k2`, '0');
    await win.fill(`${DLG} #bd-l`, '0');
    await win.dispatchEvent(`${DLG} #bd-l`, 'change');
    await win.fill(`${DLG} #bd-layers`, '4');
    await win.fill(`${DLG} #bd-vac`, '12');
    await win.click(`${DLG} #bd-slab-run`);
    await win.waitForFunction(() => {
      const el = document.querySelector('.bd-dialog #bd-slab-out');
      return el && /yüzey alanı|surface area/.test(el.textContent);
    }, null, { timeout: 60000 });
    const out = await win.textContent(`${DLG} #bd-slab-out`);
    const area = dec(/yüzey alanı ([\d.,]+)/.exec(out)[1]);
    const thick = dec(/kalınlık ([\d.,]+)/.exec(out)[1]);
    assert.ok(area > 5 && area < 60, `alan: ${area} Å²`);
    assert.ok(thick > 1 && thick < 25, `kalınlık: ${thick} Å`);
    const sites = await win.evaluate(() => document.querySelectorAll('.bd-dialog #bd-site option').length);
    assert.ok(sites >= 1, `bölge sayısı: ${sites}`);
    // adsorbat: CO, üst bölgeye
    await win.selectOption(`${DLG} #bd-ads`, 'CO');
    await win.fill(`${DLG} #bd-height`, '2');
    await win.click(`${DLG} #bd-adsorb`);
    await win.waitForFunction(() => /atom/.test(document.querySelector('.bd-dialog #bd-slab-out').textContent), null, { timeout: 60000 });
    await win.waitForFunction(() => {
      const c = {};
      for (const a of M3D.viewer.atoms) c[a.elem] = (c[a.elem] || 0) + 1;
      return c.C === 1 && c.O === 1 && (c.Na || 0) + (c.Cl || 0) > 3;
    }, null, { timeout: 120000 });
    const top = await win.evaluate(() => {
      const list = M3D.viewer.atoms;
      const c = list.find((a) => a.elem === 'C');
      const surf = Math.max(...list.filter((a) => a.elem === 'Na' || a.elem === 'Cl').map((a) => a.z));
      return { dz: c.z - surf, n: list.length };
    });
    assert.ok(top.dz > 1.5 && top.dz < 2.5, `adsorbat yüksekliği: ${top.dz}`);
  });

  it('pencere kapanır ve sayfa hatası olmaz', async () => {
    if (await win.$(`${DLG}[open]`)) {
      await win.click(`${DLG} .shot-actions .btn.primary`);
      await win.waitForSelector(DLG, { state: 'detached' });
    }
    assert.deepEqual(errors, []);
  });
});
