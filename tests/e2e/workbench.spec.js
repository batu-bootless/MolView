/*
 * Ana pencere düzeni: araç şeridi (element, halka, grup, bağ/açı/dihedral, sil, geri al), parça galerisi,
 * geometri kutusu, durum çubuğu, menü eylemleri ve geçişli 3B zemin.
 */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { ribbon, launch, waitForTitle, idle, search } = require('./harness');

describe('Çalışma tezgâhı', () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => { if (ctx) await ctx.app.close(); });

  const natoms = () => ctx.win.evaluate(() => M3D.viewer.atoms.length);
  const waitAtoms = (n) => ctx.win.waitForFunction((k) => M3D.viewer.atoms.length === k, n, { timeout: 10000 });
  const hint = () => ctx.win.textContent('#tool-hint span');
  const menu = (a) => ctx.app.evaluate(({ BrowserWindow }, act) => BrowserWindow.getAllWindows()[0].webContents.send('menu', act), a);
  /** Atoma gerçek fare tıklaması */
  async function clickAtom(find) {
    const p = await ctx.win.evaluate((src) => {
      const v = M3D.viewer;
      const i = new Function('atoms', `return (${src})(atoms)`)(v.atoms);
      const a = v.atoms[i];
      const s = v.v.modelToScreen({ x: a.x, y: a.y, z: a.z });
      return { x: s.x, y: s.y };
    }, find.toString());
    await ctx.win.mouse.click(p.x, p.y);
  }
  // En öndeki hidrojen: başka atomun arkasında kalmaz
  const frontH = (atoms) => {
    const v = M3D.viewer.v;
    const q = atoms.map((a, i) => ({ i, a, s: v.modelToScreen({ x: a.x, y: a.y, z: a.z }) }));
    const free = q.filter((h) => h.a.elem === 'H' && q.every((o) => o === h || Math.hypot(o.s.x - h.s.x, o.s.y - h.s.y) > 34));
    return (free[0] || q.find((h) => h.a.elem === 'H')).i;
  };

  it('durum çubuğu molekülü özetler; şerit ve sekmeler taşmaz', async () => {
    const { win } = ctx;
    await win.waitForFunction(() => document.querySelectorAll('#statusbar .sb-item').length >= 5, null, { timeout: 10000 });
    const items = await win.$$eval('#statusbar .sb-item', (x) => x.map((e) => e.textContent));
    assert.deepEqual(items, ['Kafein', '24 atom', '102 elektron', 'nötr, singlet', 'nokta grubu Cs']);
    for (const [w, h] of [[1000, 640], [1440, 900]]) {
      await ctx.app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(s[0], s[1]), [w, h]);
      await win.waitForFunction((k) => Math.abs(innerWidth - k) < 40, w, { timeout: 5000 });
      await win.waitForFunction(() => { const s = document.querySelector('#toolstrip'); return s.scrollWidth <= s.clientWidth + 1; }, null, { timeout: 5000 });
      const g = await win.evaluate(() => {
        const r = (s) => document.querySelector(s).getBoundingClientRect();
        const strip = r('#toolstrip');
        return {
          over: document.documentElement.scrollWidth - innerWidth, w: innerWidth, strip: document.querySelector('#toolstrip').scrollWidth - document.querySelector('#toolstrip').clientWidth,
          hidden: document.querySelectorAll('#toolstrip .ts-btn[hidden]').length, more: document.querySelector('#ts-more').offsetParent ? r('#ts-more').right : 0,
          last: r('#ts-measure').right, stage: r('#stage').top - strip.bottom, bar: r('#statusbar').bottom - innerHeight, stageBar: r('#statusbar').top - r('#stage').bottom,
        };
      });
      assert.ok(g.over <= 0, `yatay taşma: ${JSON.stringify(g)}`);
      assert.ok(g.strip <= 1 && g.last > 0 && g.last <= g.w, JSON.stringify(g));
      assert.equal(g.hidden > 0, g.more > 0, 'sığmayan düğme varsa » görünür'); assert.ok(g.more <= g.w, JSON.stringify(g));
      assert.ok(g.stage >= 0 && g.bar <= 1 && g.stageBar >= 0, JSON.stringify(g));
    }
  });

  it('zemin geçişlidir; PNG kaydında da öyledir, raporda beyazdır', async () => {
    const px = (paper) => ctx.win.evaluate(async (p) => {
      const img = new Image();
      img.src = M3D.viewer.screenshot({ paper: p });
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      return [[3, 3], [3, img.height - 4]].map(([x, y]) => [...g.getImageData(x, y, 1, 1).data]);
    }, paper);
    const [top, bottom] = await px(false);
    assert.ok(bottom[2] > top[2] + 50 && top[2] > top[0] && top[3] === 255, `${top} / ${bottom}`);
    assert.deepEqual(await px(true), [[255, 255, 255, 255], [255, 255, 255, 255]]);
    assert.equal(await ctx.win.evaluate(() => M3D.viewer.state.bg), 'celik');
  });

  it('halka: galeriden seçilir, hidrojene tıklayınca bağlanır; geri al ve yinele', async () => {
    const { win } = ctx;
    await ribbon(win, 'ring');
    assert.ok(await win.locator('.ts-pop .ts-frag svg').count() > 20);
    await win.click('[data-frag="benz"]');
    assert.equal(await win.locator('.ts-pop:not([hidden])').count(), 0, 'seçince galeri kapanır');
    assert.match(await hint(), /Benzen · bağlanacağı hidrojene tıklayın/);
    await clickAtom(frontH);
    await waitAtoms(34);
    assert.match(await win.textContent('#statusbar'), /Kafein.*34 atom/);
    await win.click('#ts-undo');
    await waitAtoms(24);
    await win.click('#ts-redo');
    await waitAtoms(34);
    await win.keyboard.press('Escape');
    assert.equal(await win.getAttribute('#ts-select', 'aria-pressed'), 'true');
    assert.equal(await win.isVisible('#tool-hint'), false);
  });

  it('element ve atom silme araçları tıklanan atomu değiştirir', async () => {
    const { win } = ctx;
    await ribbon(win, 'element');
    await win.click('.ts-pt [data-el="Cl"]');
    assert.equal(await win.textContent('#ts-element .ts-glyph'), 'Cl');
    await clickAtom(frontH);
    await win.waitForFunction(() => M3D.viewer.atoms.filter((a) => a.elem === 'Cl').length === 1, null, { timeout: 10000 });
    const n = await natoms();
    await ribbon(win, 'delete');
    await clickAtom((atoms) => atoms.findIndex((a) => a.elem === 'Cl'));
    await win.waitForFunction((k) => M3D.viewer.atoms.length === k - 1 && !M3D.viewer.atoms.some((a) => a.elem === 'Cl'), n, { timeout: 10000 });
    await win.keyboard.press('Escape');
  });

  it('bağ aracı uzunluğu değiştirir, "İlk değer" geri döndürür', async () => {
    const { win } = ctx;
    await search(win, 'Kafein');
    await waitForTitle(win, 'Kafein');
    await idle(win);
    await ribbon(win, 'bond');
    for (const k of [0, 1]) {
      const p = await win.evaluate((q) => {
        const v = M3D.viewer; const i = v.atoms.findIndex((a) => a.elem === 'O'); const a = v.atoms[q ? v.atoms[i].bonds[0] : i];
        return v.v.modelToScreen({ x: a.x, y: a.y, z: a.z });
      }, k);
      await win.mouse.click(p.x, p.y);
    }
    await win.waitForSelector('#ic-pop:not([hidden]) #ic-num', { timeout: 5000 });
    const d = () => win.evaluate(() => { const A = M3D.viewer.atoms; const o = A.find((a) => a.elem === 'O'); const c = A[o.bonds[0]]; return Math.hypot(o.x - c.x, o.y - c.y, o.z - c.z); });
    const d0 = await d();
    await win.fill('#ic-num', '1.500');
    await win.keyboard.press('Enter');
    await win.waitForFunction(() => { const A = M3D.viewer.atoms; const o = A.find((a) => a.elem === 'O'); const c = A[o.bonds[0]]; return Math.abs(Math.hypot(o.x - c.x, o.y - c.y, o.z - c.z) - 1.5) < 2e-3; }, null, { timeout: 5000 });
    await win.locator('#ic-pop .btn', { hasText: 'İlk değer' }).click();
    await win.waitForTimeout(200);
    assert.ok(Math.abs(await d() - d0) < 2e-3);
    await win.keyboard.press('Escape');
    assert.equal(await win.isVisible('#ic-pop'), false);
  });

  it('menü: yeni molekül boş sahnede başlar, hidrojen eksiltip tamamlar, hesap ekranını açar', async () => {
    const { win } = ctx;
    await menu('pick:group');
    await win.click('[data-frag="me"], .ts-frag >> nth=0');
    await menu('edit:new');
    await waitAtoms(5);
    await menu('edit:remh');
    await waitAtoms(1);
    await menu('edit:addh');
    await waitAtoms(5);
    await win.keyboard.press('Escape');
    await menu('calc-job:freq');
    await win.waitForFunction(() => document.querySelector('#calc-job') && document.querySelector('#calc-job').value === 'freq', null, { timeout: 15000 });
    await win.click('.view-switch [data-view="3d"]');
  });

  it('makromolekülde kurucu araçları uyarır; durum çubuğu zincir ve kalıntı sayar', async () => {
    const { win } = ctx;
    await search(win, 'Hemoglobin');
    await waitForTitle(win, 'Hemoglobin');
    await idle(win);
    assert.match(await win.textContent('#statusbar'), /4\.779 atom.*574 kalıntı.*4 zincir/);
    await ribbon(win, 'ring');
    await win.waitForFunction(() => /küçük moleküllerde çalışır/.test(document.querySelector('#toast').textContent), null, { timeout: 5000 });
  });

  it('İngilizce arayüzde şerit, galeri ve durum çubuğu İngilizcedir', async () => {
    const { win } = ctx;
    // Yenileme, evaluate yanıtı döndükten sonra başlar (yoksa yanıt giden sayfayla birlikte kaybolabilir)
    await win.evaluate(async () => { await window.desktop.setSettings({ language: 'en' }); setTimeout(() => location.reload(), 50); });
    await win.waitForFunction(() => M3D.I18N && M3D.I18N.lang === 'en' && M3D.viewer && M3D.viewer.model && document.querySelectorAll('#statusbar .sb-item').length >= 4, null, { timeout: 30000 });
    await idle(win);
    await search(win, 'caffeine'); // sekmeler yeniden yüklemede geri gelir; açık olan sekmeye geçilir
    await win.waitForFunction(() => M3D.viewer.atoms.length === 24);
    assert.match(await win.textContent('#statusbar'), /24 atoms.*102 electrons.*neutral, singlet/);
    await ribbon(win, 'group');
    const tr = await win.evaluate(() => {
      const t = [...document.querySelectorAll('#toolstrip [title], .ts-pop:not([hidden]) *, #toolstrip *')].flatMap((e) => [e.title, e.getAttribute('aria-label'), e.children.length ? '' : e.textContent]);
      return [...new Set(t.filter((x) => x && /[çğışÇĞİŞ]|ü(?!ller)/.test(x)))];
    });
    assert.deepEqual(tr, []);
    await win.keyboard.press('Escape');
    assert.equal(await win.locator('#ts-results, #ts-calc').count(), 0);
  });

  it('konsol hatası yok', () => assert.deepEqual(ctx.errors, []));
});
