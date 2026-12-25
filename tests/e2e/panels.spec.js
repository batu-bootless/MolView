/*
 * Sağ bilgi paneli: her kart (Tahmini zararlılık, Simetri, Notlar, Element bileşimi …) kapanır ve yeniden açılınca
 * içeriğinin tamamı görünür. 0.45.1'de açılan kart sıkışıp yalnız başlığı kadar yer kaplıyordu.
 */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle } = require('./harness');

describe('Sağ bilgi paneli kartları', () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    // Tahmini zararlılık kartı kimya motoru hazır olunca görünür
    await ctx.win.waitForFunction(() => !document.querySelector('#predict-card').hidden, null, { timeout: 60000 });
  });
  after(async () => { if (ctx) await ctx.app.close(); });

  const size = async (w, h) => {
    await ctx.app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(s[0], s[1]), [w, h]);
    await ctx.win.waitForFunction((k) => Math.abs(innerWidth - k) < 40, w, { timeout: 5000 });
  };
  /** Kartın durumu: açık mı, içeriği kırpılıyor mu, son öğesi kutunun içinde mi */
  const look = (i) => ctx.win.evaluate((k) => {
    const c = document.querySelectorAll('.panel-right details.card')[k];
    const kids = [...c.children].filter((e) => e.tagName !== 'SUMMARY' && e.getClientRects().length);
    const box = c.getBoundingClientRect();
    return {
      name: c.querySelector('summary').textContent.trim().split('\n')[0], open: c.open, height: box.height, head: c.querySelector('summary').getBoundingClientRect().height,
      cut: c.scrollHeight - c.clientHeight, shown: kids.length, over: kids.length ? Math.max(...kids.map((e) => e.getBoundingClientRect().bottom)) - box.bottom : 0,
    };
  }, i);

  for (const [w, h] of [[1440, 900], [1000, 620]]) {
    it(`${w}×${h}: her kart kapanır, yeniden açılır ve içeriği bütünüyle görünür`, async () => {
      const { win } = ctx;
      await size(w, h);
      // Kapalıyken içeriği hazırlanan kartlar (analiz, yapı kurucu) görünür olsun
      const cards = await win.$$eval('.panel-right details.card', (x) => x.map((c) => ({ hidden: c.hidden || !c.getClientRects().length, id: c.id })));
      const visible = cards.map((c, i) => ({ ...c, i })).filter((c) => !c.hidden);
      assert.ok(visible.length >= 7, JSON.stringify(cards));
      for (const id of ['predict-card', 'sym-card', 'notes-card']) assert.ok(visible.some((c) => c.id === id), `${id} görünmüyor`);
      // Hepsini aç: panel en dolu hâlinde; sıkışma burada ortaya çıkar
      await win.evaluate(() => { for (const c of document.querySelectorAll('.panel-right details.card')) c.open = true; });
      for (const { i } of visible) {
        const sum = win.locator('.panel-right details.card').nth(i).locator('> summary');
        await sum.scrollIntoViewIfNeeded();
        await sum.click({ position: { x: 30, y: 12 } });
        await win.waitForFunction((k) => !document.querySelectorAll('.panel-right details.card')[k].open, i, { timeout: 3000 });
        const shut = await look(i);
        assert.ok(shut.height <= shut.head + 4, `${shut.name} kapanmadı: ${JSON.stringify(shut)}`);
        await sum.click({ position: { x: 30, y: 12 } });
        await win.waitForFunction((k) => document.querySelectorAll('.panel-right details.card')[k].open, i, { timeout: 3000 });
        const open = await look(i);
        assert.ok(open.shown > 0, `${open.name} açıldı ama içeriği yok`);
        assert.ok(open.height > shut.height + 12 && open.cut <= 1 && open.over <= 1, `${open.name} açılınca içeriği görünmüyor: ${JSON.stringify(open)}`);
      }
      assert.deepEqual(ctx.errors, []);
    });
  }

  it('hepsi açıkken panel kaydırılır ve son karttaki öğeye ulaşılır', async () => {
    const r = await ctx.win.evaluate(() => {
      const p = document.querySelector('.panel-right');
      const comp = document.querySelector('#composition');
      comp.closest('details').open = true;
      comp.scrollIntoView({ block: 'end' });
      const b = comp.getBoundingClientRect();
      const q = p.getBoundingClientRect();
      return { scroll: p.scrollHeight - p.clientHeight, h: b.height, seen: b.bottom <= q.bottom + 1 && b.top < q.bottom, text: comp.textContent.trim().length };
    });
    assert.ok(r.scroll > 0 && r.h > 20 && r.seen && r.text > 3, JSON.stringify(r));
  });
});
