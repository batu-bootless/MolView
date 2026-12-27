'use strict';
// Kutu kenarları: sürükleyerek boyutlandırma, sonuna kadar sürükleyince gizleme, geri açma ve saklama
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle } = require('./harness');

const rect = (win, sel) => win.evaluate((s) => {
  const e = document.querySelector(s);
  if (!e) return null;
  const r = e.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
}, sel);

// Tutamağın ortasından tutup adım adım sürükler (gerçek fare olayları)
async function dragBy(win, sel, dx, dy = 0) {
  const b = await rect(win, sel);
  assert.ok(b && b.w > 0 && b.h > 0, `tutamak görünmüyor: ${sel}`);
  const x = b.x + b.w / 2;
  const y = b.y + b.h / 2;
  await win.mouse.move(x, y);
  await win.mouse.down();
  for (let i = 1; i <= 10; i++) await win.mouse.move(x + (dx * i) / 10, y + (dy * i) / 10);
  await win.mouse.up();
  await win.waitForTimeout(300); // sütun geçişi (0,24 sn) sürüklemede kapalı; yine de bir kare bekle
}
async function dragToX(win, sel, tx) {
  const b = await rect(win, sel);
  await dragBy(win, sel, tx - (b.x + b.w / 2));
}
async function clickCenter(win, sel) {
  const b = await rect(win, sel);
  await win.mouse.click(b.x + b.w / 2, b.y + b.h / 2);
  await win.waitForTimeout(350);
}
const bodyHas = (win, c) => win.evaluate((k) => document.body.classList.contains(k), c);
const view = (win) => win.evaluate(() => document.querySelector('#stage').dataset.view);

describe('Kutu kenarları (boyutlandırma)', { timeout: 300000 }, () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-rz-'));
  let ctx;
  before(async () => {
    ctx = await launch({ userData });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    fs.rmSync(userData, { recursive: true, force: true });
  });

  it('kütüphane kutusu kenarından genişler; sonuna kadar sürüklenince gizlenir, tıklayınca aynı boyutla döner', async () => {
    const { win } = ctx;
    const w0 = (await rect(win, '#library-panel')).w;
    await dragBy(win, '.rz-left', 80);
    const w1 = (await rect(win, '#library-panel')).w;
    assert.ok(Math.abs(w1 - (w0 + 80)) <= 3, `${w0} → ${w1}`);
    assert.equal(await win.getAttribute('.rz-left', 'role'), 'separator');

    await dragToX(win, '.rz-left', 4);
    assert.equal(await bodyHas(win, 'lib-collapsed'), true, 'sonuna kadar sürüklenen kutu gizlenir');
    assert.ok(await win.isVisible('#lib-reopen'));
    await clickCenter(win, '.rz-left');
    assert.equal(await bodyHas(win, 'lib-collapsed'), false, 'gizli kutunun kenarına tıklayınca kutu döner');
    await win.waitForTimeout(300);
    const w2 = (await rect(win, '#library-panel')).w;
    assert.ok(Math.abs(w2 - w1) <= 3, `sürüklemeden önceki boyut korunur: ${w1} → ${w2}`);

    await win.dblclick('.rz-left');
    await win.waitForTimeout(300);
    assert.ok(Math.abs((await rect(win, '#library-panel')).w - w0) <= 3, 'çift tıklama varsayılan boyuta döndürür');
  });

  it('bilgi kutusu gizlenince sahne genişler; dışarı sürükleyince ve klavyeyle geri gelir', async () => {
    const { win } = ctx;
    const s0 = (await rect(win, '#stage')).w;
    const i0 = (await rect(win, '#info-panel')).w;
    await dragBy(win, '.rz-right', -60);
    const i1 = (await rect(win, '#info-panel')).w;
    assert.ok(Math.abs(i1 - (i0 + 60)) <= 3, `${i0} → ${i1}`);

    const vw = await win.evaluate(() => innerWidth);
    await dragToX(win, '.rz-right', vw - 2);
    assert.equal(await bodyHas(win, 'info-collapsed'), true);
    assert.equal(await win.isVisible('#info-panel'), false);
    assert.ok((await rect(win, '#stage')).w > s0 + 200, 'sahne boşalan yeri alır');
    const h = await rect(win, '.rz-right');
    assert.ok(h.w > 0 && h.x + h.w <= vw + 1, 'tutamak pencerenin sağ kenarında kalır');

    await dragBy(win, '.rz-right', -320);
    assert.equal(await bodyHas(win, 'info-collapsed'), false, 'dışarı sürükleyince kutu geri gelir');

    // Klavye: Enter gizler/gösterir, ok tuşu genişletir
    await win.focus('.rz-right');
    await win.keyboard.press('Enter');
    assert.equal(await bodyHas(win, 'info-collapsed'), true);
    await win.keyboard.press('Enter');
    assert.equal(await bodyHas(win, 'info-collapsed'), false);
    const before2 = Number(await win.getAttribute('.rz-right', 'aria-valuenow'));
    await win.keyboard.press('Shift+ArrowLeft');
    const after2 = Number(await win.getAttribute('.rz-right', 'aria-valuenow'));
    assert.ok(after2 > before2, `ok tuşu genişletir: ${before2} → ${after2}`);
  });

  it('"Mol" penceresi açılınca gizli bilgi kutusu geri gelir', async () => {
    const { win } = ctx;
    await win.focus('.rz-right');
    await win.keyboard.press('Enter');
    assert.equal(await bodyHas(win, 'info-collapsed'), true);
    await win.evaluate(() => document.querySelector('#info-panel').classList.add('as-open'));
    await win.waitForFunction(() => !document.body.classList.contains('info-collapsed'));
    await win.evaluate(() => document.querySelector('#info-panel').classList.remove('as-open'));
  });

  it('3B + 2B: kenar bölmeleri ayarlar; sonuna kadar sürüklenince tek bölme kalır', async () => {
    const { win } = ctx;
    await win.click('.view-switch [data-view="split"]');
    await win.waitForSelector('#formula-paper svg', { timeout: 20000 });
    const f0 = (await rect(win, '#formula-pane')).w;
    await dragBy(win, '.rz-split', -90);
    const f1 = (await rect(win, '#formula-pane')).w;
    assert.ok(Math.abs(f1 - (f0 + 90)) <= 3, `2B bölmesi: ${f0} → ${f1}`);
    const v = await rect(win, '#viewer');
    assert.ok(Math.abs(v.x + v.w - (await rect(win, '#formula-pane')).x) <= 2, '3B ve 2B bölmeleri bitişik kalır');
    // Formül türü düğmeleri hâlâ tıklanabilir (görünüm düğmeleri örtmez)
    await win.click('[data-fmode="skeletal"]');
    await win.click('[data-fmode="condensed"]');

    const st = await rect(win, '#stage');
    await dragToX(win, '.rz-split', st.x + st.w - 3);
    assert.equal(await view(win), '3d', '2B bölmesi sona kadar daraltılınca yalnız 3B kalır');
    await win.click('.view-switch [data-view="split"]');
    await win.waitForTimeout(300);
    assert.ok(Math.abs((await rect(win, '#formula-pane')).w - f1) <= 3, 'bölme gizlenince oran korunur');
    await dragToX(win, '.rz-split', st.x + 3);
    assert.equal(await view(win), '2d', '3B bölmesi sona kadar daraltılınca yalnız 2B kalır');
  });

  it('hesap ekranı: kurulum sütunu ve işler listesi boyutlanır, sütun gizlenip geri açılır', async () => {
    const { win } = ctx;
    // Sahneye yer aç: bilgi kutusu varsayılan boyutta, kütüphane gizli (dar ekranda hesap ekranı tek sütuna geçer)
    await win.dblclick('.rz-right');
    await win.focus('.rz-left');
    await win.keyboard.press('Enter');
    assert.equal(await bodyHas(win, 'lib-collapsed'), true, 'Enter kütüphaneyi gizler');
    await win.click('.view-switch [data-view="calc"]');
    await win.waitForTimeout(800);
    assert.equal(await win.evaluate(() => document.querySelector('#calc-pane').classList.contains('w-sm')), false);
    const s0 = (await rect(win, '.calc-side')).w;
    await dragBy(win, '.rz-calc-side', 50);
    assert.ok(Math.abs((await rect(win, '.calc-side')).w - (s0 + 50)) <= 3);
    const j0 = (await rect(win, '.calc-jobs')).h;
    await dragBy(win, '.rz-calc-jobs', 0, -70);
    assert.ok(Math.abs((await rect(win, '.calc-jobs')).h - (j0 + 70)) <= 3, 'işler listesi yukarı doğru büyür');

    const pane = await rect(win, '#calc-pane');
    await dragToX(win, '.rz-calc-side', pane.x + 2);
    assert.equal(await win.evaluate(() => document.querySelector('#calc-pane').classList.contains('side-hidden')), true);
    assert.equal(await win.isVisible('.calc-side'), false);
    await clickCenter(win, '.rz-calc-side');
    assert.ok(Math.abs((await rect(win, '.calc-side')).w - (s0 + 50)) <= 3, 'aynı genişlikle geri gelir');
  });

  it('kenetlenme ayar sütunu boyutlanır', async () => {
    const { win } = ctx;
    await win.click('.view-switch [data-view="dock"]');
    await win.waitForTimeout(500);
    const d0 = (await rect(win, '.dock-side')).w;
    await dragBy(win, '.rz-dock', 60);
    assert.ok(Math.abs((await rect(win, '.dock-side')).w - (d0 + 60)) <= 3);
    await win.focus('.rz-left');
    await win.keyboard.press('Enter');
    assert.equal(await bodyHas(win, 'lib-collapsed'), false, 'Enter kütüphaneyi geri getirir');
  });

  it('rapor yan paneli: tutamak yalnız panel açıkken görünür', async () => {
    const { win } = ctx;
    const r = await win.evaluate(() => {
      const side = document.querySelector('#rp-side');
      const h = document.querySelector('.rz-rp');
      return { next: h && h.nextElementSibling === side, hiddenWithSide: h && getComputedStyle(h).display === 'none' && side.hidden };
    });
    assert.deepEqual(r, { next: true, hiddenWithSide: true });
  });

  it('boyutlar ve gizlilik yeniden açılışta korunur', async () => {
    const { win } = ctx;
    await win.click('.view-switch [data-view="3d"]');
    await win.focus('.rz-right');
    await win.keyboard.press('Enter'); // bilgi kutusu gizli
    const lib = (await rect(win, '#library-panel')).w;
    await dragBy(win, '.rz-left', 40);
    const lib1 = (await rect(win, '#library-panel')).w;
    assert.ok(lib1 > lib + 30);
    assert.deepEqual(ctx.errors, []);
    await ctx.app.close();

    ctx = await launch({ userData });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    const w2 = ctx.win;
    assert.equal(await bodyHas(w2, 'info-collapsed'), true, 'gizli bilgi kutusu gizli açılır');
    assert.ok(Math.abs((await rect(w2, '#library-panel')).w - lib1) <= 3, 'kütüphane genişliği korunur');
    // Açılışta görünmeyen ekranların boyutları da korunur (hesap kurulum sütunu)
    const calcSide = await w2.evaluate(() => JSON.parse(localStorage.getItem('molview.yerlesim'))['calc.side'].size);
    await w2.click('.view-switch [data-view="calc"]');
    await w2.waitForTimeout(800);
    assert.ok(Math.abs((await rect(w2, '.calc-side')).w - calcSide) <= 3, `hesap kurulum sütunu ${calcSide} px açılır`);
    await w2.click('.view-switch [data-view="3d"]');
    await clickCenter(w2, '.rz-right');
    assert.equal(await bodyHas(w2, 'info-collapsed'), false);
  });

  it('konsolda hata yok', () => assert.deepEqual(ctx.errors, []));
});
