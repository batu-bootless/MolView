/*
 * Yan paneller: seçim süzgeci (js/selection.js), Geçmiş (js/history.js), Denetçi (js/inspector.js) ve
 * Varlıklar (js/assets.js); Taşı/Bük araçları ve belge ekleri (not, grup, konformasyon).
 */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { ribbon, launch, waitForTitle, idle, search } = require('./harness');

describe('Paneller', () => {
  let ctx;
  let win;
  before(async () => {
    ctx = await launch({ offline: true });
    win = ctx.win;
    await waitForTitle(win, 'Kafein');
    await idle(win, { panels: false });
  });
  after(async () => { if (ctx) await ctx.app.close(); });

  const sel = () => win.evaluate(() => M3D.Selection.get().slice());
  const n = () => win.evaluate(() => M3D.viewer.atoms.length);
  const rows = () => win.$$eval('#hist-list .hs-row', (l) => l.map((x) => x.textContent));
  const at = () => win.evaluate(() => M3D.History.at);
  /** Verilen koşula uyan, önü açık ilk atoma gerçek tıklama. */
  const clickAtom = async (find, modifiers = []) => {
    const p = await win.evaluate((src) => {
      const f = new Function('a', 'i', `return (${src})(a, i)`);
      const P = M3D.viewer.screenPoints().map((q) => ({ x: q.x - scrollX, y: q.y - scrollY, z: q.z }));
      const ok = (q, i) => document.elementFromPoint(q.x, q.y).tagName === 'CANVAS' && P.every((o, j) => j === i || Math.hypot(o.x - q.x, o.y - q.y) > 24);
      const A = M3D.viewer.atoms;
      const i = A.findIndex((a, k) => f(a, k) && ok(P[k], k));
      return i < 0 ? null : { i, x: P[i].x, y: P[i].y };
    }, find.toString());
    assert.ok(p, 'tıklanacak atom');
    for (const k of modifiers) await win.keyboard.down(k);
    await win.mouse.click(p.x, p.y);
    for (const k of modifiers) await win.keyboard.up(k);
    return p.i;
  };

  it('seçim süzgeci: tıklanan atom süzgece göre genişler; Ctrl ekler, boşluk kaldırır', async () => {
    await win.selectOption('#sg-filter-sel', 'atom');
    const i = await clickAtom((a) => a.elem === 'O');
    assert.deepEqual(await sel(), [i]);
    await win.selectOption('#sg-filter-sel', 'ring');
    const k = await clickAtom((a) => a.elem === 'N');
    const ring = await sel();
    assert.ok(ring.includes(k) && ring.length >= 5 && ring.length <= 9, String(ring));
    await win.selectOption('#sg-filter-sel', 'atom');
    await clickAtom((a) => a.elem === 'O', ['Control']);
    assert.equal((await sel()).length, ring.length + 1);
    await win.selectOption('#sg-filter-sel', 'molecule');
    await clickAtom((a) => a.elem === 'H');
    assert.equal((await sel()).length, 24);
    await win.keyboard.press('Escape');
    assert.equal((await sel()).length, 0);
    await win.selectOption('#sg-filter-sel', 'all');
  });

  it('seçim komutları: tümü, bağlı atomlar, tersi, benzer atomlar', async () => {
    await win.keyboard.press('Control+a');
    assert.equal((await sel()).length, 24);
    await ribbon(win, 'h-none');
    assert.equal((await sel()).length, 0);
    await clickAtom((a) => a.elem === 'O');
    await ribbon(win, 's-link');
    assert.equal((await sel()).length, 2, 'O ve bağlı C');
    await ribbon(win, 's-inv');
    assert.equal((await sel()).length, 22);
    await win.keyboard.press('Escape');
    await clickAtom((a) => a.elem === 'O');
    await ribbon(win, 's-sim');
    assert.equal(await win.evaluate(() => M3D.Selection.get().every((i) => M3D.viewer.atoms[i].elem === 'O') && M3D.Selection.get().length), 2);
    assert.match(await win.textContent('#tree-sel'), /2/);
    await win.keyboard.press('Escape');
  });

  it('Geçmiş: her işlem adıyla yazılır; satıra tıklayınca o ana dönülür, sonra yeni işlem ilerisini siler', async () => {
    const r0 = await rows();
    assert.match(r0[0], /Aç: Kafein/);
    await clickAtom((a) => a.elem === 'O');
    await win.keyboard.press('Delete');
    await win.waitForFunction(() => M3D.viewer.atoms.length < 24);
    const n1 = await n();
    await win.selectOption('#in-rep', 'spacefill');
    await win.waitForFunction(() => M3D.viewer.state.rep === 'spacefill');
    const r1 = await rows();
    assert.ok(r1.length >= r0.length + 2, r1.join(' | '));
    assert.equal(await win.locator('#hist-list [aria-selected="true"]').count(), 1);
    // İlk satır: yapı ve gösterim birlikte geri gelir
    await win.click('#hs-0');
    await win.waitForFunction(() => M3D.viewer.atoms.length === 24);
    assert.notEqual(await win.evaluate(() => M3D.viewer.state.rep), 'spacefill');
    assert.equal((await rows()).length, r1.length, 'ileri adımlar durur');
    assert.ok(await win.locator('#hist-list .hs-row.later').count() >= 2);
    // Son satır: ikisi de ileri alınır
    await win.focus('#hist-list');
    await win.keyboard.press('End');
    await win.waitForFunction((k) => M3D.viewer.atoms.length === k && M3D.viewer.state.rep === 'spacefill', n1);
    // Ctrl+Z ve Ctrl+Y aynı listede gider
    const a = await at();
    await win.locator('#stage').focus().catch(() => {});
    await win.keyboard.press('Control+z');
    await win.waitForFunction((k) => M3D.History.at === k - 1, a);
    await win.keyboard.press('Control+y');
    await win.waitForFunction((k) => M3D.History.at === k, a);
    await win.click('#hs-0');
    await win.waitForFunction(() => M3D.viewer.atoms.length === 24);
    await win.click('#scene-tree .st-row[data-id="eN"] .st-eye');
    const r2 = await rows();
    assert.equal(r2.length, 2, `yeni işlem ilerisini siler: ${r2.join(' | ')}`);
    assert.match(r2[1], /Gizle/);
    await win.click('#hs-0');
    assert.equal(await win.evaluate(() => M3D.viewer.hiddenAtoms.size), 0);
  });

  it('Geçmiş her belgede ayrıdır ve sekmeye dönünce yerindedir', async () => {
    const before = await rows();
    await search(win, 'aspirin');
    await waitForTitle(win, 'Aspirin');
    await idle(win, { panels: false });
    const r = await rows();
    assert.equal(r.length, 1);
    assert.match(r[0], /Aspirin/);
    await search(win, 'kafein');
    await waitForTitle(win, 'Kafein');
    await idle(win, { panels: false });
    assert.deepEqual(await rows(), before);
  });

  it('Denetçi: atomun öznitelikleri; element, konum ve bağ derecesi değişir, geçmişe yazılır', async () => {
    assert.match(await win.textContent('.in-title'), /Belge/);
    await win.selectOption('#sg-filter-sel', 'atom');
    const i = await clickAtom((a) => a.elem === 'O');
    await win.waitForSelector('#in-el');
    assert.equal(await win.inputValue('#in-el'), 'O');
    assert.match(await win.textContent('.in-title'), /Atom \(1\)/);
    // Göreli konum: yazılan değer eklenir
    const x0 = await win.evaluate((k) => M3D.viewer.atoms[k].x, i);
    if (!(await win.isChecked('#in-rel'))) await win.check('#in-rel');
    await win.fill('#in-px', '0.5');
    await win.keyboard.press('Enter');
    await win.waitForFunction(([k, x]) => Math.abs(M3D.viewer.atoms[k].x - x - 0.5) < 1e-3, [i, x0]);
    await win.uncheck('#in-rel');
    await win.waitForFunction(([k]) => Math.abs(Number(document.querySelector('#in-px').value) - M3D.viewer.atoms[k].x) < 2e-3, [i]);
    await win.selectOption('#in-el', 'S');
    await win.waitForFunction(() => M3D.viewer.atoms.some((a) => a.elem === 'S'));
    assert.ok((await rows()).length >= 3);
    await win.click('#hs-0');
    await win.waitForFunction(() => !M3D.viewer.atoms.some((a) => a.elem === 'S'));
    // İki atom: uzunluk ve bağ derecesi
    await win.evaluate(() => { const A = M3D.viewer.atoms; const o = A.findIndex((a) => a.elem === 'O'); M3D.Selection.set([o, A[o].bonds[0]]); });
    await win.waitForSelector('#in-ord');
    assert.equal(await win.inputValue('#in-ord'), '2');
    assert.ok(Math.abs(Number(await win.inputValue('#in-geo')) - 1.22) < 0.05);
    await win.keyboard.press('Escape');
    await win.waitForFunction(() => /Belge/.test(document.querySelector('.in-title').textContent));
  });

  it('Denetçi: yazarken yenilenirse yazılan değer kaybolmaz (yavaş ekran)', async () => {
    const i = await win.evaluate(() => { const k = M3D.viewer.atoms.findIndex((a) => a.elem === 'O'); M3D.Selection.set([k]); return k; });
    await win.waitForSelector('#in-px');
    const x = () => win.evaluate((k) => M3D.viewer.atoms[k].x, i);
    // Ekran kareleri geç gelir: değer, bekleyen yenilemeden önce yazılır
    await win.evaluate(() => { const r = window.requestAnimationFrame.bind(window); window.eskiRaf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => setTimeout(() => r(f), 250); });
    try {
      const x0 = await x();
      await win.check('#in-rel');
      await win.fill('#in-px', '0.5');
      await win.waitForTimeout(500);
      assert.equal(await win.inputValue('#in-px'), '0.5');
      await win.keyboard.press('Enter');
      await win.waitForFunction(([k, v]) => Math.abs(M3D.viewer.atoms[k].x - v - 0.5) < 1e-3, [i, x0], { timeout: 5000 });
      await win.waitForFunction(() => document.querySelector('#in-px').value === '0', null, { timeout: 5000 });
      // Vazgeçilen yazı: odak çıkınca kutu geçerli değere döner ve bekleyen yenileme yapılır
      await win.uncheck('#in-rel');
      await win.waitForFunction(([k]) => Math.abs(Number(document.querySelector('#in-px').value) - M3D.viewer.atoms[k].x) < 2e-3, [i], { timeout: 5000 });
      await win.fill('#in-px', '7');
      await win.evaluate(() => M3D.Selection.set([]));
      await win.waitForFunction(() => /Belge/.test(document.querySelector('.in-title').textContent), null, { timeout: 5000 });
      assert.ok(Math.abs(await x() - x0 - 0.5) < 1e-3, 'seçim değişince yarım yazı uygulanmaz');
    } finally {
      await win.evaluate(() => { window.requestAnimationFrame = window.eskiRaf; });
    }
    await win.click('#hs-0');
    await win.keyboard.press('Escape');
  });

  it('Denetçi: süzme kutusu ve katlanan bölümler', async () => {
    await win.fill('#in-q', 'kütle');
    await win.waitForFunction(() => document.querySelectorAll('.in-body .in-row').length === 1);
    assert.match(await win.textContent('.in-body'), /194,1/);
    await win.fill('#in-q', '');
    const s = win.locator('.in-sec[data-sec="yapi"] .in-head');
    await s.click();
    assert.equal(await win.locator('.in-sec[data-sec="yapi"] .in-rows').count(), 0);
    await win.locator('.in-sec[data-sec="yapi"] .in-head').click();
    assert.equal(await win.locator('.in-sec[data-sec="yapi"] .in-rows').count(), 1);
  });

  it('Varlıklar: klasörde gezinir, arar, çift tıklama ekler; element düğmesi aracı seçer', async () => {
    await win.click('#as-home').catch(() => {});
    const dirs = await win.$$eval('.as-item.as-dir .as-name', (l) => l.map((x) => x.textContent));
    for (const d of ['Halkalar', 'Fonksiyonel gruplar', 'Aminler']) assert.ok(dirs.includes(d), `${d}: ${dirs.join(', ')}`);
    await win.locator('.as-item.as-dir', { hasText: 'Halkalar' }).first().dblclick();
    await win.waitForFunction(() => document.querySelectorAll('.as-item[data-id^="f:ring:"]').length > 10);
    assert.match(await win.textContent('#assets-title'), /Halkalar/);
    assert.equal(await n(), 24, 'klasöre çift tıklamak içindeki ilk varlığı eklemez');
    await win.click('#as-back');
    assert.ok(await win.isEnabled('#as-fwd'));
    await win.fill('#as-q', 'benzen');
    await win.waitForSelector('.as-item[data-id="f:ring:benz"]');
    // Seçili hidrojene bağlanır
    await win.evaluate(() => { const A = M3D.viewer.atoms; M3D.Selection.set([A.findIndex((a) => a.elem === 'H')]); });
    await win.dblclick('.as-item[data-id="f:ring:benz"]');
    await win.waitForFunction(() => M3D.viewer.atoms.length === 34);
    assert.match((await rows()).pop(), /Benzen/);
    await win.keyboard.press('Escape');
    // Sahnenin boşluğuna bırakılınca ayrı molekül olur
    await win.evaluate(() => {
      const it = document.querySelector('.as-item[data-id="f:ring:benz"]');
      const dt = new DataTransfer();
      const b = document.querySelector('#viewer').getBoundingClientRect();
      const o = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: b.left + b.width / 2, clientY: b.top + b.height * 0.8 };
      it.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
      const c = document.querySelector('#viewer canvas');
      c.dispatchEvent(new DragEvent('dragover', o));
      c.dispatchEvent(new DragEvent('drop', o));
      it.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
    });
    await win.waitForFunction(() => M3D.viewer.atoms.length === 46, null, { timeout: 8000 });
    await win.click('#as-N');
    assert.match(await win.textContent('#tool-hint span'), /N|Azot/);
    await win.keyboard.press('Escape');
    await win.fill('#as-q', '');
    await win.click('#hs-0');
    await win.waitForFunction(() => M3D.viewer.atoms.length === 24);
  });

  it('Taşı: ok tutamağı seçimi eksende kaydırır; geri alınır', async () => {
    const i = await clickAtom((a) => a.elem === 'O');
    await win.keyboard.press('Escape');
    await win.evaluate((k) => M3D.Selection.set([k]), i);
    const p0 = await win.evaluate((k) => { const a = M3D.viewer.atoms[k]; return [a.x, a.y, a.z]; }, i);
    await ribbon(win, 'move');
    assert.equal(await win.getAttribute('#ts-move', 'aria-pressed'), 'true');
    const h = await win.evaluate(() => { const l = [...document.querySelectorAll('[data-h]')].map((e) => { const r = e.getBoundingClientRect(); return { k: e.dataset.h, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; }); return l; });
    assert.ok(h.length >= 6, JSON.stringify(h));
    const c = h.find((x) => x.k === 'f') || h[0];
    await win.mouse.move(c.x, c.y);
    await win.mouse.down();
    await win.mouse.move(c.x + 50, c.y, { steps: 5 });
    await win.mouse.up();
    const p1 = await win.evaluate((k) => { const a = M3D.viewer.atoms[k]; return [a.x, a.y, a.z]; }, i);
    assert.ok(Math.hypot(...p1.map((v, k) => v - p0[k])) > 0.3, `${p0} → ${p1}`);
    assert.match((await rows()).pop(), /Taşı/);
    await win.keyboard.press('Escape');
    await win.keyboard.press('Control+z');
    await win.waitForFunction(([k, q]) => { const a = M3D.viewer.atoms[k]; return Math.hypot(a.x - q[0], a.y - q[1], a.z - q[2]) < 1e-3; }, [i, p0]);
    await win.keyboard.press('Escape');
  });

  it('grup ve konformasyon belgeye eklenir, ağaçta görünür, projede saklanır', async () => {
    await win.evaluate(() => M3D.Selection.set([0, 1, 2]));
    await win.keyboard.press('Control+g');
    await win.waitForFunction(() => M3D.Extras.get().groups.length === 1);
    await ribbon(win, 'h-store');
    await win.waitForFunction(() => M3D.Extras.get().confs.length === 1);
    const t = await win.textContent('#scene-tree');
    assert.ok(/Adlı gruplar/.test(t) && /Konformasyonlar/.test(t), t.slice(0, 400));
    const saved = await win.evaluate(() => { const p = M3D.project.serialize ? M3D.project.serialize() : M3D.project.build(); return typeof p === 'string' ? p : JSON.stringify(p); });
    assert.match(saved, /"confs"|"konformasyonlar"/);
  });

  it('protein: kalıntı süzgeci, Denetçide φ/ψ ve hidrofobiklik ölçeği, sorguyla seçim', async () => {
    await search(win, 'Hemoglobin');
    await waitForTitle(win, 'Hemoglobin');
    await idle(win, { panels: false });
    const r = await win.evaluate(() => M3D.Selection.find('zincir A ve kalıntı 40-42').length);
    assert.ok(r > 15, String(r));
    await win.waitForFunction(() => /Kalıntı \(3\)/.test(document.querySelector('.in-title').textContent));
    await win.evaluate(() => M3D.Selection.find('zincir A ve kalıntı 40'));
    await win.waitForSelector('#in-phi');
    assert.match(await win.textContent('#in-phi'), /°/);
    const h0 = await win.textContent('#in-hyd');
    await win.selectOption('#in-scale', 'hw');
    await win.waitForFunction((q) => document.querySelector('#in-hyd').textContent !== q, h0);
    await win.selectOption('#in-scale', 'kd');
    await win.click('#in-resi-next');
    await win.waitForFunction(() => M3D.viewer.atoms[M3D.Selection.get()[0]].resi === 41);
    await win.evaluate(() => M3D.Selection.run('up'));
    assert.equal(await win.evaluate(() => { const c = new Set(M3D.Selection.get().map((i) => M3D.viewer.atoms[i].chain)); return [...c].join(); }), 'A');
    await win.keyboard.press('Escape');
  });

  it('konsol hatası yok', () => assert.deepEqual(ctx.errors, []));
});
