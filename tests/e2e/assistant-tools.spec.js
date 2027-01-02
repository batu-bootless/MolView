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

  it('molekul_karsilastir ve derisim_cevir', async () => {
    const r = await call('molekul_karsilastir', { maddeler: ['kafein', 'teofilin', 'yokboylebirmadde'] });
    assert.equal(r.tablo.length, 2, JSON.stringify(r));
    assert.ok(r.tablo[0].mol_kutlesi > 190 && r.tablo[0].mol_kutlesi < 200);
    assert.deepEqual(r.bulunamayan, ['yokboylebirmadde']);
    assert.ok((await call('molekul_karsilastir', { maddeler: ['kafein'] })).hata);
    const a = await call('derisim_cevir', { deger: 0.1, kaynak_birim: 'M', hedef_birim: 'mg/mL', madde: 'kafein', yogunluk_g_mL: 0 });
    assert.match(a.sonuc, /^0\.1 M = 19\.4\d* mg\/mL$/, JSON.stringify(a));
    const b = await call('derisim_cevir', { deger: 5, kaynak_birim: '%w/v', hedef_birim: 'g/L', madde: '', yogunluk_g_mL: 0 });
    assert.equal(b.sonuc, '5 % (a/h) = 50 g/L');
    const c = await call('derisim_cevir', { deger: 10, kaynak_birim: 'ppm', hedef_birim: 'mg/L', madde: '', yogunluk_g_mL: 1.2 });
    assert.equal(c.sonuc, '10 ppm (mg/kg) = 12 mg/L');
    assert.ok((await call('derisim_cevir', { deger: 1, kaynak_birim: 'M', hedef_birim: 'g/L', madde: '', yogunluk_g_mL: 0 })).hata);
    assert.ok((await call('derisim_cevir', { deger: 1, kaynak_birim: 'furlong', hedef_birim: 'g/L', madde: '', yogunluk_g_mL: 0 })).hata);
  });

  it('not_ekle ve rapor_olustur', async () => {
    const n = await call('not_ekle', { metin: 'Numune 3 tekrar ölçülecek.' });
    assert.ok(n.durum, JSON.stringify(n));
    assert.match(await ctx.win.$eval('#notes', (e) => e.value), /Numune 3 tekrar ölçülecek\.$/);
    const r = await call('rapor_olustur', { sablon: 'kalite kontrol' });
    assert.ok(r.olusturuldu, JSON.stringify(r));
    assert.equal(await ctx.win.$eval('#stage', (e) => e.dataset.view), 'report');
    assert.ok((await call('rapor_olustur', { sablon: 'şiir' })).hata);
    await call('ekran_degistir', { ekran: '3b' });
  });

  it('tabloya_ekle: toplu hesap yapılır', async () => {
    const r = await call('tabloya_ekle', { maddeler: ['CCO', 'c1ccccc1O'] });
    assert.equal(r.eklenen, 2, JSON.stringify(r));
    assert.ok(r.tablodaki_satir >= 2, JSON.stringify(r));
    await call('ekran_degistir', { ekran: '3b' });
  });

  it('protein araçları: küçük molekülde hata verir', async () => {
    assert.ok((await call('protein_analiz', { ligand: '' })).hata);
  });

  it('gbf_olustur: biçim seçimi açılır; disa_aktar geçersiz biçimi reddeder', async () => {
    await ctx.win.waitForFunction(() => !!window.M3D.Safety, null, { timeout: 60000 });
    const r = await call('gbf_olustur');
    assert.ok(r.durum, JSON.stringify(r));
    assert.equal(await ctx.win.$eval('#sds-dialog', (d) => d.open), true);
    await ctx.win.evaluate(() => document.querySelector('#sds-dialog').close());
    assert.ok((await call('disa_aktar', { bicim: 'xyz' })).hata);
  });

  it('güvenlik belgeleri (etiket, GBF) Raporlar\'a eklenir ve proje çalışma alanına kaydedilir', async () => {
    const { app, win } = ctx;
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('pdf:export');
      ipcMain.handle('pdf:export', () => '/tmp/molview-test.pdf');
    });
    assert.equal(await win.evaluate(() => window.M3D.project.state.id), null);
    const r = await call('etiket_olustur');
    assert.ok(r.durum, JSON.stringify(r));
    await win.waitForFunction(() => window.M3D.Report.list().some((x) => x.name === 'Etiket — Kafein'), null, { timeout: 30000 });
    await win.waitForFunction(() => !!window.M3D.project.state.id, null, { timeout: 30000 });
    // GBF (PDF) de eklenir; aynı belge yeniden üretilince yinelenmez, güncellenir
    for (let i = 0; i < 2; i++) {
      await call('gbf_olustur');
      await win.waitForSelector('#sds-dialog[open]');
      await win.click('#sds-pdf');
      await win.waitForFunction(() => window.M3D.Report.list().some((x) => x.name === 'GBF taslağı — Kafein'), null, { timeout: 30000 });
    }
    const names = await win.evaluate(() => window.M3D.Report.list().map((x) => x.name));
    assert.equal(names.filter((n) => n === 'GBF taslağı — Kafein').length, 1, names.join(' | '));
    // Çalışma alanındaki kayıtta raporlar var
    const id = await win.evaluate(() => window.M3D.project.state.id);
    await win.waitForFunction(async (pid) => {
      const t = await window.desktop.workspace.read(pid);
      const j = JSON.parse(typeof t === 'string' ? t : t.text);
      return (j.reports || []).some((x) => x.name === 'GBF taslağı — Kafein');
    }, id, { timeout: 30000 });
  });

  it('toplu_guvenlik: birden çok madde tek özette', async () => {
    await ctx.win.waitForFunction(() => !!window.M3D.Safety, null, { timeout: 60000 });
    const r = await call('toplu_guvenlik', { maddeler: ['hidrojen peroksit', '702', '180', 'yokboylebirmadde'] });
    assert.equal(r.madde_sayisi, 4, JSON.stringify(r));
    assert.ok(r.kaydi_bulunan >= 2 && r.ozet.every((x) => x.madde && x.uyari && x.h), JSON.stringify(r));
    assert.ok(r.ozet.some((x) => /^Hidrojen peroksit/i.test(x.madde) && /GHS0[35]/.test(x.isaretler)), JSON.stringify(r.ozet));
    assert.deepEqual(r.kaydi_olmayan, ['yokboylebirmadde']);
    assert.ok((await call('toplu_guvenlik', { maddeler: [] })).hata);
  });

  it('ozellige_gore_ara: aralık + alt yapı, kütleye göre sıralı', async () => {
    const r = await call('ozellige_gore_ara', { kutle_min: '100', kutle_max: '200', logp_min: '', logp_max: '3', tpsa_max: '', hbd_max: '', hba_max: '', alt_yapi: 'karboksilik asit', en_fazla: '8' });
    assert.ok(r.eslesen > 0 && r.taranan > 1000, JSON.stringify(r).slice(0, 400));
    assert.ok(r.sonuclar.length > 0 && r.sonuclar.length <= 8);
    for (const h of r.sonuclar) assert.ok(h.kutle >= 100 && h.kutle <= 200 && h.logP <= 3, JSON.stringify(h));
    for (let i = 1; i < r.sonuclar.length; i++) assert.ok(r.sonuclar[i].kutle >= r.sonuclar[i - 1].kutle);
    assert.ok(r.olcutler.some((x) => /alt yapı/.test(x)));
    const all = await call('ozellige_gore_ara', { kutle_min: '100', kutle_max: '200' });
    assert.ok(all.eslesen > r.eslesen, `${all.eslesen} > ${r.eslesen}`);
    assert.ok((await call('ozellige_gore_ara', {})).hata);
  });

  it('calisma_alani_ozeti: projeler, durumlar, son değişenler', async () => {
    const r = await call('calisma_alani_ozeti', { gun: '' });
    assert.ok(r.toplam_proje >= 1, JSON.stringify(r));
    assert.ok(r.durumlar && Object.values(r.durumlar).reduce((a, b) => a + b, 0) === r.toplam_proje);
    assert.ok(r.son_7_gunde_degisen >= 1 && r.son_degisenler.length >= 1, JSON.stringify(r));
  });

  it('rapor_alanlari + rapor_alanlarini_doldur: yer tutucular ve boş bilgi hücreleri', async () => {
    const { win } = ctx;
    const r0 = await call('rapor_olustur', { sablon: 'analiz' });
    assert.ok(r0.olusturuldu, JSON.stringify(r0));
    const f = await call('rapor_alanlari');
    assert.ok(f.alan_sayisi >= 6, JSON.stringify(f).slice(0, 500));
    const ph = f.alanlar.find((x) => x.tur === 'yer_tutucu' && /Amaç/.test(x.bolum));
    const cell = f.alanlar.find((x) => x.tur === 'bos_hucre' && /Numune adı/.test(x.etiket || ''));
    assert.ok(ph && cell, JSON.stringify(f.alanlar).slice(0, 600));
    const d = await call('rapor_alanlarini_doldur', { alanlar: [{ no: ph.no, metin: 'Kafein saflık analizi.' }, { no: cell.no, metin: 'KF-001' }, { no: 9999, metin: 'x' }, { no: 1, metin: '' }] });
    assert.equal(d.doldurulan, 2, JSON.stringify(d));
    const txt = await win.$eval('#rp-editor', (e) => e.textContent);
    assert.match(txt, /Kafein saflık analizi\./);
    assert.doesNotMatch(txt, /Analizin amacını/);
    assert.equal(await win.evaluate(() => [...document.querySelectorAll('#rp-editor th')].find((t) => /Numune adı/.test(t.textContent)).nextElementSibling.textContent), 'KF-001');
    assert.equal((await call('rapor_alanlari')).alan_sayisi, f.alan_sayisi - 2);
    assert.ok((await call('rapor_alanlarini_doldur', { alanlar: [] })).hata);
  });

  it('Rapor şeridindeki Mol: paragraf düzeltilir (Değiştir), özet altına eklenir', async () => {
    const { win } = ctx;
    await win.evaluate(() => {
      window.M3D.Mol.rewrite = async ({ task, text, onText }) => {
        if (onText) onText('…');
        await new Promise((r) => setTimeout(r, 50));
        return task === 'summary' ? 'Kısa özet.\n\nİkinci paragraf.' : `${text} (düzeltildi)`;
      };
    });
    const caret = () => win.evaluate(() => {
      const ed = document.querySelector('#rp-editor');
      const p = [...ed.querySelectorAll('p')].find((x) => x.textContent.includes('Kafein saflık analizi.'));
      const r = document.createRange();
      r.setStart(p.firstChild, 3);
      r.collapse(true);
      ed.focus();
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
    });
    await caret();
    await win.waitForTimeout(100);
    await win.click('#rp-tabs [data-tab="mol"]');
    await win.click('#rp-panel [data-cmd="mol:fix"]');
    await win.waitForFunction(() => !document.querySelector('#rp-molbox').hidden && !document.querySelector('#rp-molbox-replace').disabled);
    assert.equal(await win.$eval('#rp-molbox-text', (e) => e.textContent), 'Kafein saflık analizi. (düzeltildi)');
    await win.click('#rp-molbox-replace');
    assert.equal(await win.$eval('#rp-molbox', (e) => e.hidden), true);
    assert.equal(await win.evaluate(() => [...document.querySelectorAll('#rp-editor p')].filter((p) => p.textContent === 'Kafein saflık analizi. (düzeltildi)').length), 1);
    // Özet: imlecin paragrafının altına iki paragraf
    await win.evaluate(() => {
      const ed = document.querySelector('#rp-editor');
      const p = [...ed.querySelectorAll('p')].find((x) => x.textContent.includes('(düzeltildi)'));
      const r = document.createRange();
      r.setStart(p.firstChild, 1);
      r.collapse(true);
      ed.focus();
      getSelection().removeAllRanges();
      getSelection().addRange(r);
    });
    await win.waitForTimeout(100);
    await win.click('#rp-panel [data-cmd="mol:summary"]');
    await win.waitForFunction(() => !document.querySelector('#rp-molbox-below').disabled);
    await win.click('#rp-molbox-below');
    const next = await win.evaluate(() => {
      const p = [...document.querySelectorAll('#rp-editor p')].find((x) => x.textContent.includes('(düzeltildi)'));
      return [p.nextElementSibling.textContent, p.nextElementSibling.nextElementSibling.textContent];
    });
    assert.deepEqual(next, ['Kısa özet.', 'İkinci paragraf.']);
    // Hata kutuda gösterilir; boş imleçte uyarı verilir
    await win.evaluate(() => { window.M3D.Mol.rewrite = async () => { throw new Error('Mol henüz kurulu değil.'); }; });
    await win.click('#rp-panel [data-cmd="mol:short"]');
    await win.waitForFunction(() => document.querySelector('#rp-molbox-text').classList.contains('is-error'));
    assert.match(await win.$eval('#rp-molbox-text', (e) => e.textContent), /kurulu değil/);
    await win.click('#rp-molbox-close');
    assert.equal(await win.$eval('#rp-molbox', (e) => e.hidden), true);
    await call('ekran_degistir', { ekran: '3b' });
  });

  it('quickActions: bağlama göre öneriler', async () => {
    const q = await ctx.win.evaluate(() => window.M3D.assistTools.quickActions());
    assert.ok(Array.isArray(q) && q.length >= 3 && q.length <= 5, JSON.stringify(q));
    assert.ok(q.some((x) => /rapor/i.test(x)), JSON.stringify(q));
  });

  it('protein_analiz: miyoglobin, HEM cebi', async () => {
    await call('molekul_ac', { sorgu: 'pdb:1MBN' });
    await ctx.win.waitForFunction(() => document.title.includes('1MBN') || /miyoglobin/i.test(document.title), null, { timeout: 60000 }).catch(() => {});
    await idle(ctx.win);
    const r = await call('protein_analiz', { ligand: 'HEM' });
    assert.ok(r.kalinti_sayisi > 100, JSON.stringify(r).slice(0, 400));
    assert.ok(r.cep && /^HEM/.test(r.cep.ligand) && r.cep.kalintilar.length > 5, JSON.stringify(r.cep));
    assert.ok(r.ramachandran, 'Ramachandran özeti');
  });

  /* ---------- yeni ekranların araçları: yetki listesi, ADMET, serbest enerji, diyagram, yerleştirme ---------- */

  it('neler_yapabilirim: ekran ekran yetki listesi ve kurallar', async () => {
    const r = await call('neler_yapabilirim', {});
    assert.ok(r.arac_sayisi >= 60, JSON.stringify(r).slice(0, 200));
    const names = r.ekranlar.map((e) => e.ekran);
    for (const e of ['ADMET', 'Yerleştirme', 'Serbest enerji', 'Etkileşim diyagramı', 'Hesap']) {
      assert.ok(names.includes(e), `${e} yok: ${names.join(', ')}`);
    }
    assert.match(r.kurallar.join(' '), /uydur/i);
    const one = await call('neler_yapabilirim', { ekran: 'yerleştirme' });
    assert.equal(one.ekranlar.length, 1);
    assert.match(JSON.stringify(one), /afinite/i);
  });

  it('admet_calisma: ekranı açar, uç noktaları hesaplar, hesaplanmayanı sayar', async () => {
    const r = await call('admet_calisma', { sorgu: 'kafein' });
    assert.ok(!r.hata, JSON.stringify(r).slice(0, 300));
    assert.equal(await ctx.win.$eval('#stage', (s) => s.dataset.view), 'admet');
    assert.match(r.uc_noktalar, /(\d+) hesaplandı, (\d+) hesaplanmadı/);
    const [, ok, none] = r.uc_noktalar.match(/(\d+) hesaplandı, (\d+) hesaplanmadı/);
    assert.ok(Number(ok) >= 30 && Number(none) >= 10, r.uc_noktalar);
    assert.ok(r.bolumler['Emilim'] && r.bolumler['Toksisite'], Object.keys(r.bolumler).join(', '));
    assert.ok(r.kural_suzgecleri.some((x) => /^Lipinski: geçti/.test(x)), r.kural_suzgecleri.join(' | '));
    assert.match(r.not, /kestirim/);
    assert.match(r.not, /hesaplanmadı/);
  });

  it('admet_toplu: üç yapı taranır, satırlar döner', async () => {
    const r = await call('admet_toplu', { liste: 'CCO\nc1ccccc1\nCC(=O)Oc1ccccc1C(=O)O' });
    assert.ok(!r.hata, JSON.stringify(r).slice(0, 300));
    assert.equal(r.taranan, 3);
    assert.equal(r.basarisiz, 0);
    assert.ok(r.satirlar.every((x) => typeof x.kutle === 'number' && x.hesaplanan > 10), JSON.stringify(r.satirlar).slice(0, 300));
    assert.match(r.not, /kestirim/);
  });

  it('serbest_enerji_ornekle + serbest_enerji_sonuc: dosyasız yüzey, havzalar ve sınır notu', async () => {
    await call('molekul_ac', { sorgu: 'kafein' });
    await idle(ctx.win);
    const r = await call('serbest_enerji_ornekle', { sure_ps: 3, kare: 200, sicaklik: 400, tohum: 1 });
    assert.ok(!r.hata, JSON.stringify(r).slice(0, 300));
    assert.equal(await ctx.win.$eval('#stage', (s) => s.dataset.view), 'fel');
    assert.match(r.ornekleme, /kare/);
    assert.match(r.not, /nicel değildir/);
    assert.ok(r.degiskenler.length >= 1, JSON.stringify(r.degiskenler));
    const q = await call('serbest_enerji_sonuc', {});
    assert.ok(!q.hata, JSON.stringify(q).slice(0, 300));
    assert.ok(q.havzalar.length >= 1, JSON.stringify(q).slice(0, 400));
    assert.ok(q.denetimler.length >= 1);
    assert.match(q.kaynak || '', /örneklendi|yalın kuvvet alanı/);
    assert.match(q.not, /bağlanma gücü/);
    await call('ekran_degistir', { ekran: '3b' });
  });

  it('yerlestirme_baslat: kurulum yapılmadan açık hata verir', async () => {
    const r = await call('yerlestirme_baslat', {});
    assert.ok(r.hata && /yerlestirme_kur|ligand/.test(r.hata), JSON.stringify(r));
  });

  it('diyagram_olustur + diyagram_oku: proteinin ligand temasları', async () => {
    await call('molekul_ac', { sorgu: 'pdb:1MBN' });
    await idle(ctx.win);
    const r = await call('diyagram_olustur', {});
    assert.ok(!r.hata, JSON.stringify(r).slice(0, 300));
    assert.ok(r.temas_sayisi >= 1, JSON.stringify(r).slice(0, 300));
    assert.ok(r.kalintilar.length >= 1, JSON.stringify(r.kalintilar));
    assert.match(r.not, /bağlanma gücü/);
    const q = await call('diyagram_oku', {});
    assert.equal(q.toplam, r.temas_sayisi);
    assert.ok(q.temaslar.every((t) => t.tur && t.kalinti && typeof t.uzaklik_A === 'number'), JSON.stringify(q.temaslar).slice(0, 300));
  });
});
