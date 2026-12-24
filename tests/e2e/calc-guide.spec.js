/* Uçtan uca: Hesap ekranının tanıtım turu (ilk açılışta bir kez) ve Hesap kılavuzu penceresi. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, idle } = require('./harness');

const shot = async (win, name, sel) => { if (process.env.MOLVIEW_SHOTS) await (sel ? win.locator(sel) : win).screenshot({ path: path.join(process.env.MOLVIEW_SHOTS, `${name}.png`) }); };

describe('Hesap ekranı: tanıtım turu ve kılavuz', { timeout: 300000 }, () => {
  let ctx;
  let dir;
  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-guide-'));
    ctx = await launch({ offline: true, userData: dir, env: { MOLVIEW_TOUR: '1' } });
    await idle(ctx.win);
  });
  after(async () => { if (ctx) await ctx.app.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  it('ilk açılışta tur gelir; ileri, geri; hedef vurgulanır; bitince yeniden açılmaz', async () => {
    const { win } = ctx;
    await win.click('[data-view="calc"]');
    const card = win.locator('.calc-tour');
    await card.waitFor({ timeout: 15000 });
    assert.match(await card.innerText(), /Molekül[\s\S]*1 \/ 5/);
    assert.equal(await win.locator('.calc-mol.calc-tour-target').count(), 1);
    await shot(win, 'tur-1');
    // Kart ekranı kilitlemez
    await win.locator('#calc-guide-open').hover();
    for (let k = 2; k <= 5; k++) {
      await card.locator('button', { hasText: 'İleri' }).click();
      assert.match(await card.innerText(), new RegExp(`${k} / 5`));
      const [c, t, p] = await win.evaluate(() => ['.calc-tour', '.calc-tour-target', '.calc-pane'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
      assert.ok(c[0] >= p[0] && c[1] >= p[1] && c[2] <= p[2] + 1 && c[3] <= p[3] + 1, `kart ekranın içinde: ${k}`);
      assert.ok(t[2] > t[0], 'hedef görünür');
      await shot(win, `tur-${k}`);
    }
    await card.locator('button', { hasText: 'Geri' }).click();
    assert.match(await card.innerText(), /4 \/ 5/);
    await card.locator('button', { hasText: 'İleri' }).click();
    await card.locator('button', { hasText: 'Bitti' }).click();
    assert.equal(await card.count(), 0);
    assert.equal(await win.locator('.calc-tour-target').count(), 0);
    await win.reload();
    await idle(win);
    await win.click('[data-view="calc"]');
    await win.waitForTimeout(1500);
    assert.equal(await win.locator('.calc-tour').count(), 0, 'ikinci açılışta tur yok');
  });

  it('kılavuz: bölümler, amaçtan şablon kurma, açık moleküle göre süreler, kaynak arama', async () => {
    const { win } = ctx;
    await win.click('#calc-guide-open');
    const dlg = win.locator('.calc-guide-dlg');
    await dlg.waitFor();
    assert.equal(await dlg.locator('[role=tab]').count(), 8);
    for (const [k, re] of [['goal', /Çözeltideki molekül/], ['method', /CCSD\(T\)[\s\S]*10–20 atom/], ['basis', /def2-TZVP/], ['time', /Standart iyileştirme[\s\S]*≈/], ['limits', /belirsizlik/], ['errors', /SCF yakınsamadı/], ['refs', /Perdew/]]) {
      await dlg.locator(`[role=tab][data-key="${k}"]`).click();
      assert.match(await dlg.locator('.calc-guide-pane').innerText(), re, k);
      assert.doesNotMatch(await dlg.locator('.calc-guide-pane').innerText(), /undefined|NaN|\[object/);
      await shot(win, `kilavuz-${k}`, '.calc-guide-dlg');
    }
    await dlg.locator('input[type=search]').fill('Grimme');
    const refs = await dlg.locator('.calc-guide-pane > ul li').allInnerTexts();
    assert.ok(refs.length > 3 && refs.every((t) => /Grimme/.test(t)), refs.join('\n'));
    await dlg.locator('[role=tab][data-key="refs"]').press('ArrowDown');
    assert.equal(await dlg.locator('[role=tab][aria-selected=true]').getAttribute('data-key'), 'start');
    await dlg.locator('[role=tab][data-key="goal"]').click();
    await dlg.locator('button[data-tpl="nmr-hc"]').click();
    assert.equal(await dlg.count(), 0);
    assert.equal(await win.evaluate(() => M3D.calcCtl.getModel().jobType), 'nmr');
    assert.equal(await win.evaluate(() => M3D.calcCtl.jobs().length), 0, 'kendiliğinden hesap başlamaz');
  });

  it('İngilizce: tur ve kılavuz İngilizce', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await idle(win);
    await win.click('[data-view="calc"]');
    await win.click('#calc-guide-open');
    const left = [];
    const ok = /Löwdin|Müller|Häser|Schäfer|Köhn|Hättig|Mördersbach|Gürtler/;
    for (const k of ['start', 'goal', 'method', 'basis', 'time', 'limits', 'errors']) {
      await win.locator(`.calc-guide-dlg [role=tab][data-key="${k}"]`).click();
      await win.waitForTimeout(150);
      for (const s of (await win.locator('.calc-guide-dlg').innerText()).split('\n')) if (/[çğıöşüÇĞİÖŞÜ]/.test(s) && !ok.test(s)) left.push(`${k}: ${s.trim()}`);
    }
    assert.deepEqual([...new Set(left)], []);
    await win.locator('.calc-guide-dlg [role=tab][data-key="start"]').click();
    await win.click('#calc-guide-tour');
    assert.match(await win.locator('.calc-tour').innerText(), /Molecule[\s\S]*Skip/);
    await win.keyboard.press('Escape');
    assert.equal(await win.locator('.calc-tour').count(), 0);
  });

  it('konsol hatası yok', () => {
    assert.deepEqual(ctx.errors.filter((e) => !/net::|ERR_INTERNET|Failed to load resource/.test(e)), []);
  });
});
