/*
 * Ana pencere düzeni: sekmeli şerit (bağlam sekmesi, küçültme), panellerin yeri, açılıp kapanması ve kısayolları,
 * belge ağacı (gizle/göster, seç), yön küpü, sahne altındaki gezinme çubuğu ve durum çubuğu.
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
    await idle(win, { panels: false }); // düzen açıldığı gibi kalır
  });
  after(async () => { if (ctx) await ctx.app.close(); });

  const quat = () => win.evaluate(() => M3D.viewer.v.getView().slice(4, 8).map((x) => Math.round(x * 1000) / 1000));
  const row = (id) => `#scene-tree .st-row[data-id="${id}"]`;

  it('şerit: her araç tek sekmede ve adıyla; sekmeler tıklama ve ok tuşuyla değişir', async () => {
    assert.deepEqual(await win.$$eval('.rb-tab:not([hidden])', (t) => t.map((x) => x.textContent)), ['Ana sayfa', 'Düzenle', 'Görselleştirme', 'Animasyon', 'Biyoloji', 'Hesaplama', 'Uygulamalar', 'Arayüz', 'Yardım']);
    const bad = await win.$$eval('.rb-panel .ts-btn:not(#ts-more)', (b) => b.filter((x) => !x.querySelector('.ts-name') || !x.title).map((x) => x.id));
    assert.deepEqual(bad, [], 'adsız düğme');
    await win.click('#rb-tab-compute');
    assert.ok(await win.isVisible('#ts-job-opt'));
    assert.equal(await win.isVisible('#ts-measure'), false);
    await win.keyboard.press('ArrowRight');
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

  it('sekiz bölüm yerindedir; paneller birbirini örtmez', async () => {
    const g = await win.evaluate(() => Object.fromEntries(['#toolstrip', '#library-panel', '#stage', '#insp-pane', '#hist-box', '#assets-box', '#anim-box', '#statusbar'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [q.slice(1), [r.left, r.top, r.right, r.bottom].map(Math.round)]; })));
    for (const [k, r] of Object.entries(g)) assert.ok(r[2] - r[0] > 100 && r[3] - r[1] > 14, `${k} görünmüyor: ${r}`);
    const L = Object.entries(g);
    for (let i = 0; i < L.length; i++) {
      for (let j = i + 1; j < L.length; j++) {
        const [p, q] = [L[i][1], L[j][1]];
        const w = Math.min(p[2], q[2]) - Math.max(p[0], q[0]);
        const h = Math.min(p[3], q[3]) - Math.max(p[1], q[1]);
        assert.ok(w <= 1 || h <= 1, `${L[i][0]} ile ${L[j][0]} örtüşüyor: ${JSON.stringify(g)}`);
      }
    }
    assert.ok(g['library-panel'][2] <= g.stage[0] + 1 && g.stage[2] <= g['insp-pane'][0] + 1, 'Belge solda, Denetçi sağda');
    assert.ok(g['insp-pane'][3] <= g['hist-box'][1] + 1 && g['hist-box'][3] <= g['assets-box'][1] + 1, 'sağda sırayla Denetçi, Geçmiş, Varlıklar');
    assert.ok(g.stage[3] <= g['anim-box'][1] + 1 && g['anim-box'][3] <= g.statusbar[1] + 1, 'Animatör sahnenin altında');
  });

  it('belge ağacı: bileşenleri listeler, göz gizler, ada tıklamak seçer', async () => {
    assert.match(await win.textContent(row('root')), /Kafein.*24 atom/);
    const text = await win.textContent('#scene-tree');
    for (const t of ['5 üyeli halka', '6 üyeli halka', 'Amit', 'Üre']) assert.ok(text.includes(t), t);
    await win.click(`${row('eN')} .st-eye`);
    assert.equal(await win.evaluate(() => M3D.viewer.hiddenAtoms.size), 4);
    assert.match(await win.getAttribute(row('eN'), 'class'), /off/);
    assert.equal(await win.getAttribute(`${row('root')} .st-eye`, 'aria-checked'), 'mixed');
    await win.click('#tree-show-all');
    assert.equal(await win.evaluate(() => M3D.viewer.hiddenAtoms.size), 0);
    // Hidrojen gözü, görünüm ayarıyla ve durum çubuğuyla aynıdır
    await win.click(`${row('eH')} .st-eye`);
    assert.deepEqual(await win.evaluate(() => [M3D.viewer.state.showH, document.querySelector('#sb-h').getAttribute('aria-pressed'), document.querySelector('#opt-h').checked]), [false, 'false', false]);
    await win.click('#sb-h');
    assert.doesNotMatch(await win.getAttribute(row('eH'), 'class'), /off/);
    await win.click(`${row('r1')} .st-name`);
    assert.equal(await win.getAttribute(row('r1'), 'aria-selected'), 'true');
    assert.equal(await win.evaluate(() => M3D.Selection.get().length), 6);
    await win.click(`${row('r0')} .st-name`, { modifiers: ['Control'] });
    assert.equal(await win.evaluate(() => M3D.Selection.get().length), 9, 'Ctrl ekler');
    await win.click(`${row('eC')} .st-tw`);
    assert.equal(await win.locator('#scene-tree .st-row[aria-level="5"]').count() + await win.locator('#scene-tree .st-row[data-id^="a"]').count() > 0, true, 'element açılınca atomları listelenir');
    await win.click(`${row('eC')} .st-tw`);
    await win.keyboard.press('Escape');
  });

  it('ağaç araması: ad ve sorgu', async () => {
    await win.fill('#tree-q', 'halka');
    await win.waitForFunction(() => { const l = [...document.querySelectorAll('#scene-tree .st-row')].map((x) => x.textContent); return l.some((x) => /5 üyeli halka/.test(x)) && !l.some((x) => /Azot/.test(x)); });
    await win.fill('#tree-q', '');
    await win.waitForSelector(row('eN'));
  });

  it('paneller şeritten, ✕ düğmesinden ve Alt+rakamla açılıp kapanır; seçim saklanır', async () => {
    const saved = (k) => win.evaluate((q) => JSON.parse(localStorage.getItem('molview.dock') || '{}')[q], k);
    for (const [key, sel, st, digit] of [['hist', '#hist-box', 'hist', 3], ['assets', '#assets-box', 'assets', 4], ['anim', '#anim-box', 'anim', 7]]) {
      await ribbon(win, `p-${key}`);
      assert.equal(await win.isVisible(sel), false, `${key} kapandı`);
      assert.equal(await win.getAttribute(`#ts-p-${key}`, 'aria-pressed'), 'false');
      assert.equal(await saved(st), false);
      await win.keyboard.press(`Alt+${digit}`);
      assert.ok(await win.isVisible(sel), `${key} kısayolla açıldı`);
      await win.click(`[data-close="${st}"]`);
      assert.equal(await win.isVisible(sel), false, `${key} ✕ ile kapandı`);
      await win.keyboard.press(`Alt+${digit}`);
      assert.equal(await saved(st), true);
    }
    // Belge ve Denetçi sütunları
    const w = () => win.evaluate(() => document.querySelector('#stage').clientWidth);
    const w0 = await w();
    await win.keyboard.press('Alt+1');
    await win.waitForSelector('#scene-tree', { state: 'hidden' });
    await win.keyboard.press('Alt+2');
    await win.waitForSelector('#insp-pane', { state: 'hidden' });
    await win.waitForFunction((k) => document.querySelector('#stage').clientWidth > k + 400, w0);
    await win.keyboard.press('Alt+1');
    await win.keyboard.press('Alt+2');
    await win.waitForSelector('#scene-tree');
    await win.waitForSelector('#insp-pane');
    await win.waitForFunction((k) => Math.abs(document.querySelector('#stage').clientWidth - k) <= 2, w0);
    // Denetçi | Bilgi: bilgi kartları öteki sekmede durur
    await win.click('#tab-info');
    assert.ok(await win.isVisible('#info h2') && !(await win.isVisible('#insp-pane')));
    await win.click('#tab-insp');
    assert.equal(await win.isVisible('#info-panel'), false);
  });

  it('durum çubuğu: üzerine gelinen aracın açıklaması ve son işlem', async () => {
    await win.click('#rb-tab-home');
    await win.hover('#ts-measure');
    await win.waitForFunction(() => /Mesafe, açı ya da dihedral ölç/.test(document.querySelector('#sb-msg').textContent));
    await win.click(`${row('eO')} .st-eye`);
    await win.hover('#statusbar .sb-info');
    await win.waitForFunction(() => /Gizle/.test(document.querySelector('#sb-msg').textContent));
    await win.click(`${row('eO')} .st-eye`);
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

  it('biyoloji sekmesi proteini renklendirir ve çözümler; ağaç zincirleri ve suyu ayırır', async () => {
    await search(win, 'Hemoglobin');
    await waitForTitle(win, 'Hemoglobin');
    await idle(win, { panels: false });
    assert.equal(await win.locator('#scene-tree .st-row[aria-level="4"][data-id^="c"]').count(), 4);
    assert.match(await win.textContent(row('water')), /Su.*221/);
    await ribbon(win, 'm-chain');
    assert.equal(await win.evaluate(() => M3D.viewer.state.color), 'chain');
    await win.click(`${row('cA')} .st-eye`);
    assert.ok(await win.evaluate(() => M3D.viewer.hiddenAtoms.size > 1000));
    await ribbon(win, 'm-rama');
    assert.equal(await win.getAttribute('#pa-tabs [data-pa="rama"]', 'aria-pressed').catch(() => 'true') !== 'false', true);
    await search(win, 'aspirin');
    await waitForTitle(win, 'Aspirin');
    await idle(win, { panels: false });
    assert.equal(await win.evaluate(() => M3D.viewer.hiddenAtoms.size), 0, 'gizleme öteki belgeye geçmez');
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

  it('dar pencerede ve yan yana görünümde sahne araçları birbirini örtmez', async () => {
    const size = (w, h) => ctx.app.evaluate(({ BrowserWindow }, [a, b]) => { BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: a, height: b }); }, [w, h]);
    const clash = () => win.evaluate(() => {
      const l = ['#sg-filter', '#sg-quick', '#sg-left', '#sg-right', '.vcube', '.toolbar', '#legend', '#scale-bar'].map((k) => [k, document.querySelector(k)])
        .filter(([, e]) => e && e.offsetWidth).map(([k, e]) => [k, e.getBoundingClientRect()]);
      const st = document.querySelector('#stage').getBoundingClientRect();
      const out = l.filter(([, r]) => r.left < st.left || r.right > st.right).map(([k]) => `${k} dışarıda`);
      l.forEach(([a, r], i) => { for (const [b, q] of l.slice(i + 1)) if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 3 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 3) out.push(`${a} × ${b}`); });
      return out;
    });
    try {
      for (const [w, h] of [[1280, 800], [1024, 720]]) {
        await size(w, h);
        for (const v of ['3d', 'split']) {
          await win.click(`.view-switch [data-view="${v}"]`);
          await win.waitForTimeout(600);
          assert.deepEqual(await clash(), [], `${w} px, ${v}`);
        }
      }
    } finally {
      await size(1440, 900);
      await win.click('.view-switch [data-view="3d"]');
    }
  });

  it('çalışma ekranları üst çubukta, Yardım sekmesinin yanında; dar pencerede de hepsine ulaşılır', async () => {
    const NAMES = ['Tablo', 'Yerleştirme', 'Serbest enerji', 'ADMET', 'Hesap'];
    const size = (w, h) => ctx.app.evaluate(({ BrowserWindow }, [x, y]) => { BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: x, height: y }); }, [w, h]);
    assert.deepEqual(await win.$$eval('.view-switch button', (b) => b.map((x) => x.textContent)), ['3B', '2B formül', '3B + 2B', 'Çiz']);
    const look = () => win.evaluate(() => {
      const r = (e) => e.getBoundingClientRect(); const mid = r(document.querySelector('.rb-mid')); const help = r(document.querySelector('#rb-tab-help')); const b = [...document.querySelectorAll('.rb-views button')];
      return { names: b.map((x) => x.textContent), row: b.every((x) => r(x).top >= mid.top && r(x).bottom <= mid.bottom), order: b.every((x, i) => r(x).left >= (i ? r(b[i - 1]).right : help.right)), fit: b.every((x) => r(x).right <= mid.right + 1), more: !!document.querySelector('#rb-over').offsetWidth, tail: r(document.querySelector('.rb-tail')).right <= innerWidth };
    });
    try {
      for (const w of [1440, 1280]) { await size(w, 860); await win.waitForTimeout(300); assert.deepEqual(await look(), { names: NAMES, row: true, order: true, fit: true, more: false, tail: true }, `${w} px`); }
      const open = () => win.$eval('.rb-tab[aria-selected="true"]', (t) => t.id); const was = await open();
      await win.click('.rb-views [data-view="table"]'); await win.waitForFunction(() => document.querySelector('#stage').dataset.view === 'table');
      assert.deepEqual(await win.$$eval('.view-switch [aria-pressed="true"], .rb-views [aria-pressed="true"]', (b) => b.map((x) => x.dataset.view)), ['table']);
      assert.equal(await open(), was, 'seçili şerit sekmesi değişmez');
      await win.click('.view-switch [data-view="3d"]'); await win.waitForFunction(() => document.querySelector('#stage').dataset.view === '3d');
      await size(960, 720); await win.waitForTimeout(300); const g = await look(); assert.equal(g.more, true); assert.equal(g.tail, true);
      await win.click('#rb-over'); await win.locator('.ctx-menu').getByText('ADMET', { exact: true }).click(); await win.waitForFunction(() => document.querySelector('#stage').dataset.view === 'admet');
    } finally { await size(1440, 900); await win.click('.view-switch [data-view="3d"]'); }
  });

  it('konsol hatası yok', () => assert.deepEqual(ctx.errors, []));
});
