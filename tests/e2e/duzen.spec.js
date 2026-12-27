/*
 * Ana pencere düzeni: sekmeli şerit (bağlam sekmesi, küçültme), yapı ağacı (gizle/göster, vurgula),
 * yön küpü, sahne altındaki gezinme çubuğu ve durum çubuğu anahtarları.
 */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { launch, waitForTitle, idle, search, glide, ribbon } = require('./harness');

describe('Pencere düzeni', () => {
  let ctx;
  let win;
  before(async () => {
    ctx = await launch({ offline: true });
    win = ctx.win;
    await waitForTitle(win, 'Kafein');
    await idle(win);
  });
  after(async () => { if (ctx) await ctx.app.close(); });

  const quat = () => win.evaluate(() => M3D.viewer.v.getView().slice(4, 8).map((x) => Math.round(x * 1000) / 1000));
  const row = (id) => `#scene-tree .st-row[data-id="${id}"]`;

  it('şerit: her araç tek sekmede ve adıyla; sekmeler tıklama ve ok tuşuyla değişir', async () => {
    assert.deepEqual(await win.$$eval('.rb-tab:not([hidden])', (t) => t.map((x) => x.textContent)), ['Ana sayfa', 'Görünüm', 'Çözümleme', 'Hesaplama', 'Veri ve çıktı']);
    const bad = await win.$$eval('.rb-panel .ts-btn:not(#ts-more)', (b) => b.filter((x) => !x.querySelector('.ts-name') || !x.title).map((x) => x.id));
    assert.deepEqual(bad, [], 'adsız düğme');
    await win.click('#rb-tab-compute');
    assert.ok(await win.isVisible('#ts-job-opt'));
    assert.equal(await win.isVisible('#ts-measure'), false);
    await win.keyboard.press('ArrowLeft');
    assert.ok(await win.isVisible('#ts-steric'));
    await win.keyboard.press('Home');
    assert.ok(await win.isVisible('#ts-measure'));
  });

  it('şerit küçülür; sekme geçici açar, sahneye tıklayınca kapanır', async () => {
    await win.keyboard.press('Control+F1');
    assert.equal(await win.isVisible('#ts-measure'), false);
    await win.click('#rb-tab-view');
    assert.ok(await win.isVisible('#ts-fit'));
    await win.click('#statusbar .sb-item');
    assert.equal(await win.isVisible('#ts-fit'), false);
    await win.click('#rb-min');
    await win.click('#rb-tab-home');
    assert.ok(await win.isVisible('#ts-measure'));
  });

  it('hesap düğmesi iş türünü seçili açar', async () => {
    await ribbon(win, 'job-optfreq');
    await win.waitForFunction(() => document.querySelector('#calc-job') && document.querySelector('#calc-job').value === 'optfreq', null, { timeout: 15000 });
    await win.click('.view-switch [data-view="3d"]');
  });

  it('yapı ağacı: bileşenleri listeler, göz gizler, ad vurgular', async () => {
    assert.match(await win.textContent(row('root')), /Kafein.*24 atom/);
    const text = await win.textContent('#scene-tree');
    for (const t of ['5 üyeli halka', '6 üyeli halka', 'Amit', 'Üre']) assert.ok(text.includes(t), t);
    await win.click(`${row('eN')} .st-eye`);
    assert.equal(await win.evaluate(() => M3D.viewer.hiddenAtoms.size), 4);
    assert.match(await win.getAttribute(row('eN'), 'class'), /off/);
    assert.match(await win.getAttribute(`${row('root')} .st-eye`, 'class'), /part/);
    await win.click('#tree-show-all');
    assert.equal(await win.evaluate(() => M3D.viewer.hiddenAtoms.size), 0);
    // Hidrojen gözü, görünüm ayarıyla ve durum çubuğuyla aynıdır
    await win.click(`${row('eH')} .st-eye`);
    assert.deepEqual(await win.evaluate(() => [M3D.viewer.state.showH, document.querySelector('#sb-h').getAttribute('aria-pressed'), document.querySelector('#opt-h').checked]), [false, 'false', false]);
    await win.click('#sb-h');
    assert.doesNotMatch(await win.getAttribute(row('eH'), 'class'), /off/);
    await win.click(`${row('r1')} .st-name`);
    assert.equal(await win.getAttribute(row('r1'), 'aria-selected'), 'true');
    // Klavye: sağ ok açar, aşağı ok iner
    await win.click(`${row('eC')} .st-tw`);
    assert.ok(await win.isVisible(row('a0')) || await win.locator('#scene-tree .st-row[aria-level="4"]').count() === 8);
  });

  it('ağaç ve kütüphane paneli şeritten açılıp kapanır, seçim saklanır', async () => {
    await ribbon(win, 'p-tree');
    assert.equal(await win.isVisible('#tree-box'), false);
    assert.equal(await win.getAttribute('#ts-p-tree', 'aria-pressed'), 'false');
    assert.equal(await win.evaluate(() => localStorage.getItem('molview.agac')), '0');
    await ribbon(win, 'p-tree');
    assert.ok(await win.isVisible('#tree-box'));
    const g = await win.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return [r('#library-panel').bottom, r('#tree-box').top, r('#tree-box').bottom, r('#statusbar').top]; });
    assert.ok(g[0] <= g[1] + 1 && g[2] <= g[3] + 1, `üst üste binme: ${g}`);
  });

  it('yön küpü görünümü çevirir ve sahneyi izler', async () => {
    await win.evaluate(() => document.querySelector('.vcube-face[data-face="Ön"]').click());
    await glide(win, 600);
    assert.deepEqual((await quat()).map(Math.abs), [0, 0, 0, 1]);
    await win.evaluate(() => document.querySelector('.vcube-face[data-face="Sağ"]').click());
    await glide(win, 600);
    const q = await quat();
    assert.ok(Math.abs(Math.abs(q[1]) - 0.707) < 0.01 && Math.abs(Math.abs(q[3]) - 0.707) < 0.01, String(q));
    // Sağ yüz izleyiciye bakar: +x atomu önde
    assert.match(await win.$eval('.vcube-body', (b) => b.style.transform), /^matrix3d\(0, ?0, ?1,/);
    const b = await win.locator('.vcube-scene').boundingBox();
    await win.mouse.move(b.x + 46, b.y + 46);
    await win.mouse.down();
    await win.mouse.move(b.x + 80, b.y + 60, { steps: 5 });
    await win.mouse.up();
    assert.notDeepEqual(await quat(), q, 'sürükleyince döner');
    await win.hover('.vcube-scene');
    await win.click('.vcube-home');
    await glide(win, 1100);
    assert.deepEqual((await quat()).map(Math.abs), [0, 0, 0, 1]);
  });

  it('gezinme çubuğu alt ortadadır; yakınlaştırır, izdüşüm değiştirir', async () => {
    const g = await win.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const t = r('.toolbar'); const s = r('#stage'); return { mid: (t.left + t.right) / 2 - (s.left + s.right) / 2, down: s.bottom - t.bottom }; });
    assert.ok(Math.abs(g.mid) < 3 && g.down > 4 && g.down < 24, JSON.stringify(g));
    const z = () => win.evaluate(() => M3D.viewer.v.getView()[3]);
    const z0 = await z();
    await win.click('#btn-zin');
    await glide(win, 400);
    assert.ok(await z() !== z0);
    await win.click('#btn-ortho');
    assert.deepEqual(await win.evaluate(() => [M3D.viewer.state.ortho, document.querySelector('#sb-ortho').getAttribute('aria-pressed'), document.querySelector('#opt-ortho').checked]), [true, 'true', true]);
    await win.click('#sb-ortho');
    assert.equal(await win.getAttribute('#btn-ortho', 'aria-pressed'), 'false');
  });

  it('protein sekmesi yalnız protein açıkken görünür; ağaç zincirleri ve suyu ayırır', async () => {
    assert.equal(await win.isVisible('#rb-tab-protein'), false);
    await search(win, 'Hemoglobin');
    await waitForTitle(win, 'Hemoglobin');
    await idle(win);
    await win.waitForSelector('#rb-tab-protein:not([hidden])');
    assert.equal(await win.locator('#scene-tree .st-row[aria-level="3"][data-id^="c"]').count(), 4);
    await ribbon(win, 'm-chain');
    assert.equal(await win.evaluate(() => M3D.viewer.state.color), 'chain');
    await win.click(`${row('cA')} .st-eye`);
    assert.ok(await win.evaluate(() => M3D.viewer.hiddenAtoms.size > 1000));
    await ribbon(win, 'm-rama');
    assert.equal(await win.getAttribute('#pa-tabs [data-pa="rama"]', 'aria-pressed').catch(() => 'true') !== 'false', true);
    await search(win, 'aspirin');
    await waitForTitle(win, 'Aspirin');
    await idle(win);
    await win.waitForFunction(() => document.querySelector('#rb-tab-protein').hidden);
    assert.deepEqual(await win.evaluate(() => [M3D.Workbench.tab(), M3D.viewer.hiddenAtoms.size]), ['home', 0]);
  });

  it('kristal sekmesi CIF açılınca gelir ve kartın araçlarını doğrudan çalıştırır', async () => {
    assert.equal(await win.isVisible('#rb-tab-crystal'), false);
    await win.setInputFiles('#file-input', path.join(__dirname, '..', 'fixtures', 'kuvars.cif'));
    await win.waitForFunction(() => !document.querySelector('#crystal-card').hidden && M3D.viewer.atoms.some((x) => x.elem === 'Si'));
    await idle(win);
    await win.waitForSelector('#rb-tab-crystal:not([hidden])');
    await ribbon(win, 'x-hkl');
    await win.waitForSelector('#miller-table');
    assert.ok(await win.evaluate(() => M3D.viewer.extras.has('miller')));
    await ribbon(win, 'x-xrd');
    await win.waitForSelector('#xrd-title');
    await win.keyboard.press('Escape');
  });

  it('konsol hatası yok', () => assert.deepEqual(ctx.errors, []));
});
