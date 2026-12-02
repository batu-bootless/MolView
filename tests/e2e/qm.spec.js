'use strict';
/*
 * Kuantum hesap (uçtan uca): yarı-ampirik (GFN2) geometri iyileştirme ve elektronik özellikler.
 * xtb ikilisi yalnızca masaüstü Windows/Linux derlemelerinde paketlenir (vendor/xtb/, CI'da indirilir).
 * İkili yoksa özellik nazikçe kapanır ve bu paketteki testler ATLANIR (CI kırılmaz).
 * İnternetsiz çalışır: açılıştaki çevrimdışı molekül (kafein) üzerinde hesaplanır.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle } = require('./harness');

describe('Kuantum hesap (yarı-ampirik, xtb)', { timeout: 300000 }, () => {
  let ctx;
  let available = false;

  before(async () => {
    ctx = await launch({ offline: true });
    await idle(ctx.win);
    const info = await ctx.win.evaluate(() =>
      window.desktop && window.desktop.xtbInfo ? window.desktop.xtbInfo() : { available: false },
    );
    available = !!(info && info.available);
    if (!available) console.log('xtb ikilisi bu ortamda yok; kuantum testleri atlanıyor.');
  });
  after(async () => ctx && ctx.app.close());

  it('kuantum motoru hazır (ikili paketli)', (t) => {
    if (!available) return t.skip('xtb ikilisi yok; özellik kapalı');
    assert.ok(available, 'xtb kullanılabilir');
  });

  it('"Geometriyi iyileştir" düğmesi bilgi kartında görünür', async (t) => {
    if (!available) return t.skip('xtb ikilisi yok');
    const { win } = ctx;
    await waitForTitle(win, 'Kafein');
    await win.waitForSelector('[data-qm]', { timeout: 15000 });
  });

  it('geometri iyileştirilir; enerji ve orbital değerleri döner', async (t) => {
    if (!available) return t.skip('xtb ikilisi yok');
    const { win } = ctx;
    await win.click('[data-qm]');
    await win.waitForSelector('#qm-result table.qm-table tr', { timeout: 280000 });
    const rows = await win.$$eval('#qm-result table.qm-table tr', (trs) => trs.map((tr) => tr.textContent.trim()));
    assert.ok(rows.length >= 4, `en az dört özellik satırı (${rows.length})`);
    // İlk satır toplam enerji: negatif sayısal bir değer (Eₕ)
    assert.match(rows[0], /-\d+\.\d+/, `toplam enerji sayısal: ${rows[0]}`);
    // Kısmi yük renklendirme seçeneği (Mulliken yükleri her zaman döner)
    assert.ok(await win.$('#qm-charge-color'), 'kısmi yük renklendirme onay kutusu var');
  });

  it('kısmi yüke göre renklendirme kipi uygulanır', async (t) => {
    if (!available) return t.skip('xtb ikilisi yok');
    const { win } = ctx;
    const cb = await win.$('#qm-charge-color');
    if (!cb) return t.skip('yük verisi yok');
    await cb.check();
    const mode = await win.evaluate(() => (window.M3D && M3D.viewer ? M3D.viewer.state.color : null));
    assert.equal(mode, 'charge', 'renk kipi kısmi yük');
    await cb.uncheck();
    const back = await win.evaluate(() => (window.M3D && M3D.viewer ? M3D.viewer.state.color : null));
    assert.equal(back, 'element', 'renk kipi elemente döner');
  });

  it('konsolda hata yok', (t) => {
    if (!available) return t.skip('xtb ikilisi yok');
    assert.deepEqual(ctx.errors, [], ctx.errors.join('\n'));
  });
});
