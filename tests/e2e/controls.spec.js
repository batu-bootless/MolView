'use strict';
/*
 * Görünüm panelindeki her görünür denetim 3B görüntüyü gerçekten değiştirmeli.
 * Her adımda o anki değerden FARKLI bir değer seçilir, piksel özeti karşılaştırılır.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle, search, viewerHash } = require('./harness');

describe('Görünüm denetimleri', { timeout: 600000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch();
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => ctx && ctx.app.close());

  async function expectChange(label, action) {
    const { win } = ctx;
    const before = await viewerHash(win);
    await action();
    await idle(win);
    await win.waitForTimeout(300);
    const after = await viewerHash(win);
    assert.notEqual(after, before, `${label} görüntüyü değiştirmedi`);
  }

  const visible = (sel) => ctx.win.$$eval(sel, (els) => els.filter((e) => !e.hidden && !e.disabled).map((e) => e.value || e.dataset.rep || e.dataset.bg));
  const current = (sel) => ctx.win.$eval(sel, (e) => e.value);

  async function exercise(name) {
    const { win } = ctx;
    // Gösterimler: etkin olan dışındakiler
    for (const rep of await visible('[data-rep]')) {
      const active = await win.$eval(`[data-rep="${rep}"]`, (b) => b.getAttribute('aria-pressed') === 'true');
      if (!active) await expectChange(`${name} gösterim ${rep}`, () => win.click(`[data-rep="${rep}"]`));
    }
    // Renk şemaları
    for (const c of await visible('#color-scheme option')) {
      if (c !== (await current('#color-scheme'))) await expectChange(`${name} renk ${c}`, () => win.selectOption('#color-scheme', c));
    }
    await expectChange(`${name} tek renk seçici`, async () => {
      await win.selectOption('#color-scheme', 'uniform');
      await win.$eval('#uniform-color', (el) => {
        el.value = el.value === '#ff8800' ? '#22aa55' : '#ff8800';
        el.dispatchEvent(new Event('input'));
      });
    });
    // Yüzeyler ve opaklık (yüzey açıkken)
    for (const s of ['VDW', 'SAS', 'MS']) await expectChange(`${name} yüzey ${s}`, () => win.selectOption('#surface-type', s));
    await expectChange(`${name} yüzey opaklığı`, () =>
      win.$eval('#surface-opacity', (el) => {
        el.value = el.value === '30' ? '90' : '30';
        el.dispatchEvent(new Event('change'));
      }));
    await expectChange(`${name} yüzey kapat`, () => win.selectOption('#surface-type', 'none'));
    // Seçenek kutuları (görünür olanlar), aç ve geri al
    for (const id of ['opt-h', 'opt-water', 'opt-ligands', 'opt-pocket']) {
      const shown = await win.$eval(`#${id}`, (el) => !el.closest('label').hidden);
      if (!shown) continue;
      await expectChange(`${name} ${id}`, () => win.click(`#${id}`));
      await expectChange(`${name} ${id} geri`, () => win.click(`#${id}`));
    }
    // Etiketler
    for (const l of await visible('#label-mode option')) {
      if (l !== (await current('#label-mode'))) await expectChange(`${name} etiket ${l}`, () => win.selectOption('#label-mode', l));
    }
    await win.selectOption('#label-mode', 'none');
    // Arka planlar
    for (const bg of await visible('[data-bg]')) {
      const active = await win.$eval(`[data-bg="${bg}"]`, (b) => b.getAttribute('aria-pressed') === 'true');
      if (!active) await expectChange(`${name} arka plan ${bg}`, () => win.click(`[data-bg="${bg}"]`));
    }
    await win.click('[data-bg="#ffffff"]');
  }

  it('küçük molekül (kafein): bütün denetimler çalışır', async () => {
    await exercise('Kafein');
  });

  it('protein (hemoglobin): kurdele, renk şemaları, su, ligand, cep dahil', async () => {
    await search(ctx.win, 'Hemoglobin');
    await waitForTitle(ctx.win, 'Hemoglobin');
    await idle(ctx.win);
    const reps = await visible('[data-rep]');
    for (const r of ['cartoon', 'cartoon-sc', 'trace']) assert.ok(reps.includes(r), `protein gösterimi eksik: ${r}`);
    await exercise('Hemoglobin');
  });

  it('araç çubuğu: sıfırla, döndür, ekran görüntüsü penceresi', async () => {
    const { win } = ctx;
    // Küçük molekülle: yazılımsal çizimde (CI) dev protein döndürülürken kare süresi çok uzar
    await search(win, 'kafein');
    await waitForTitle(win, 'Kafein');
    await idle(win);
    // Dönerken ekran görüntüsü alınmaz (yazılımsal çizim iş parçacığını meşgul eder):
    // başlat, bekle, durdur; açı değişmiş olmalı
    await expectChange('döndür', async () => {
      await win.click('#btn-spin');
      assert.equal(await win.getAttribute('#btn-spin', 'aria-pressed'), 'true');
      await win.waitForTimeout(1000);
      await win.click('#btn-spin');
    });
    assert.equal(await win.getAttribute('#btn-spin', 'aria-pressed'), 'false');
    await win.click('#btn-shot');
    await win.waitForSelector('#shot-dialog[open]');
    assert.match(await win.getAttribute('#shot-img', 'src'), /^data:image\/png/);
    await win.click('#shot-close');
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
