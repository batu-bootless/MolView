'use strict';
/* Mol'ün uygulama araçları (M3D.assistTools) gerçek uygulamada: yapı arama, kütle spektrumu, depolama
 * uyumluluğu, görünüm, ekran, sahne + çakıştırma, proje bilgisi, GBF. İnternetsiz; model gerekmez. */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, waitForTitle, idle } = require('./harness');
const { TOOLS, MAIN_TOOLS } = require('../../electron/ai/prompt');

describe('Mol araçları', { timeout: 600000 }, () => {
  let ctx;
  const call = (name, args = {}) => ctx.win.evaluate(([n, a]) => window.M3D.assistTools[n](a), [name, args]);
  before(async () => {
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => ctx && ctx.app.close());

  it('her arayüz aracı uygulamada tanımlı', async () => {
    const names = TOOLS.map((t) => t.name).filter((n) => !MAIN_TOOLS.has(n) && n !== 'rapor_yaz');
    const missing = await ctx.win.evaluate((ns) => ns.filter((n) => typeof window.M3D.assistTools[n] !== 'function'), names);
    assert.deepEqual(missing, []);
  });

  it('benzer_ara: açık yapıya benzeyenler, kendisi hariç', async () => {
    const r = await call('benzer_ara', { sorgu: '' });
    assert.ok(r.sonuclar && r.sonuclar.length > 0, JSON.stringify(r));
    for (const h of r.sonuclar) assert.ok(h.benzerlik >= 0.3 && h.benzerlik < 0.999, JSON.stringify(h));
    assert.ok(!r.sonuclar.some((h) => /^kafein$/i.test(h.ad)));
  });

  it('alt_yapi_ara: grup adı SMARTS desenine çevrilir; SMILES doğrudan aranır', async () => {
    const a = await call('alt_yapi_ara', { desen: 'Karboksilik asit' });
    assert.ok(a.smarts && a.toplam && a.ornekler.length > 0, JSON.stringify(a));
    const b = await call('alt_yapi_ara', { desen: 'c1ccccc1' });
    assert.ok(!b.smarts && b.ornekler.length > 0, JSON.stringify(b));
    assert.ok((await call('alt_yapi_ara', { desen: '' })).hata);
  });

  it('kutle_spektrumu: açık yapı, formül ve ad', async () => {
    const a = await call('kutle_spektrumu', { sorgu: '' });
    assert.equal(a.formul, 'C8H10N4O2');
    assert.ok(Math.abs(a.monoizotopik_kutle_Da - 194.0804) < 0.001, JSON.stringify(a));
    assert.ok(a.iyonlar.some((x) => /^\[M\+H\]⁺ 195\.08/.test(x)), a.iyonlar.join(' | '));
    assert.ok(a.izotop_deseni_M_H.length >= 2);
    const g = await call('kutle_spektrumu', { sorgu: 'C6H12O6' });
    assert.ok(Math.abs(g.monoizotopik_kutle_Da - 180.0634) < 0.001, JSON.stringify(g));
    const s = await call('kutle_spektrumu', { sorgu: 'aspirin' });
    assert.ok(Math.abs(s.monoizotopik_kutle_Da - 180.0423) < 0.001, JSON.stringify(s));
  });

  it('depolama_uyumlulugu: oksitleyici + alevlenir uyumsuz', async () => {
    await ctx.win.waitForFunction(() => !!window.M3D.Safety, null, { timeout: 60000 });
    // test ortamında genişletilmiş kütüphane yok: etanol (702) ve aseton (180) numarasıyla
    const r = await call('depolama_uyumlulugu', { maddeler: ['hidrojen peroksit', '702', '180'] });
    assert.ok(r.maddeler.length >= 2, JSON.stringify(r));
    assert.ok(r.uyumsuzluklar.some((u) => /^Hidrojen peroksit \+/i.test(u.ciftler) && u.onem === 'yüksek'), JSON.stringify(r));
    assert.ok((await call('depolama_uyumlulugu', { maddeler: ['etanol'] })).hata);
  });

  it('gorunum_ayarla: Türkçe değerler uygulanır, proteine özgü olanlar reddedilir', async () => {
    const r = await call('gorunum_ayarla', { gosterim: 'Çubuk', renk: '', yuzey: 'van der waals', etiket: 'element', arka_plan: 'siyah', hidrojen: 'gizle' });
    assert.ok(r.uygulandi && !r.uygulanamadi, JSON.stringify(r));
    const s = await ctx.win.evaluate(() => ({
      rep: document.querySelector('[data-rep][aria-pressed="true"]').dataset.rep,
      surf: document.querySelector('#surface-type').value,
    }));
    assert.deepEqual(s, { rep: 'stick', surf: 'VDW' });
    const bad = await call('gorunum_ayarla', { gosterim: 'kurdele', renk: '', yuzey: '', etiket: '', arka_plan: '', hidrojen: '' });
    assert.ok(bad.hata, JSON.stringify(bad));
    const tek = await call('gorunum_ayarla', { gosterim: 'top-çubuk', renk: '#ff8800', yuzey: 'yok', etiket: 'yok', arka_plan: 'beyaz', hidrojen: 'göster' });
    assert.ok(tek.uygulandi.includes('tek renk'), JSON.stringify(tek));
    assert.equal(await ctx.win.$eval('#color-scheme', (e) => e.value), 'uniform');
    assert.ok((await call('gorunum_ayarla', {})).hata);
  });

  it('ekran_degistir: 2B ve geri 3B', async () => {
    assert.ok((await call('ekran_degistir', { ekran: '2B' })).acildi);
    assert.equal(await ctx.win.$eval('#stage', (e) => e.dataset.view), '2d');
    await call('ekran_degistir', { ekran: '3b' });
    assert.equal(await ctx.win.$eval('#stage', (e) => e.dataset.view), '3d');
    assert.ok((await call('ekran_degistir', { ekran: 'mutfak' })).hata);
  });

  it('sahneye_ekle + cakistir: RMSD sonucu döner', async () => {
    assert.ok((await call('cakistir')).hata, 'sahne boşken hata');
    const a = await call('sahneye_ekle', { sorgu: 'teofilin' });
    assert.ok(a.eklendi, JSON.stringify(a));
    assert.equal(a.sahnedekiler.length, 2);
    const r = await call('cakistir');
    assert.equal(r.sonuclar.length, 1, JSON.stringify(r));
    assert.match(r.sonuclar[0].sonuc, /RMSD/);
  });

  it('proje_bilgisi_guncelle: geçerli alanlar yazılır, geçersiz CAS reddedilir', async () => {
    const r = await call('proje_bilgisi_guncelle', { madde: 'Kafein', cas: '58-08-2', kod: 'KF-01', sorumlu: '', aciklama: '', etiketler: 'uyarıcı, alkaloit' });
    assert.deepEqual(r.guncellendi, ['madde', 'cas', 'kod', 'etiketler']);
    const m = await ctx.win.evaluate(() => window.M3D.project.getMeta());
    assert.equal(m.cas, '58-08-2');
    assert.deepEqual(m.tags, ['uyarıcı', 'alkaloit']);
    assert.ok((await call('proje_bilgisi_guncelle', { madde: '', cas: '12345', kod: '', sorumlu: '', aciklama: '', etiketler: '' })).hata);
    assert.equal((await ctx.win.evaluate(() => window.M3D.project.getMeta())).cas, '58-08-2');
  });

  it('gbf_olustur: biçim seçimi açılır; disa_aktar geçersiz biçimi reddeder', async () => {
    await ctx.win.waitForFunction(() => !!window.M3D.Safety, null, { timeout: 60000 });
    const r = await call('gbf_olustur');
    assert.ok(r.durum, JSON.stringify(r));
    assert.equal(await ctx.win.$eval('#sds-dialog', (d) => d.open), true);
    await ctx.win.evaluate(() => document.querySelector('#sds-dialog').close());
    assert.ok((await call('disa_aktar', { bicim: 'xyz' })).hata);
  });
});
