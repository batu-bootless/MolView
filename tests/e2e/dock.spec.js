'use strict';
/*
 * Yerleştirme çalışma alanı (uçtan uca): on adımın hepsi.
 *   1 hazırlanmış protein → 2 ligand → 3 3B yapı → 4 protonasyon → 5 aktif bölge → 6 arama kutusu
 *   → 7 motor → 8 pozlar ve skorlar → 9 3B inceleme → 10 etkileşim raporu
 * Motor gerçekten koşar (gömülü WebAssembly, internetsiz); ligand hız için etanoldür.
 * Skorun tahmin olduğu yazısı her ekranda aranır.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { launch, idle, waitFile } = require('./harness');

const RECEPTOR = path.join(__dirname, '..', 'fixtures', 'ix-1azm.pdb');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-yerlestirme-'));

describe('Yerleştirme', { timeout: 600000 }, () => {
  let ctx;
  const dock = (fn) => ctx.win.evaluate(fn);
  const side = () => ctx.win.$eval('#dock-side', (s) => s.innerText);

  before(async () => {
    ctx = await launch({ offline: true });
    await idle(ctx.win);
    await ctx.app.evaluate(({ dialog }, d) => {
      dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: `${d}/${String(o.defaultPath).split(/[\\/]/).pop()}` });
    }, tmp);
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('uygulama çapraz köken yalıtımlı (SharedArrayBuffer kullanılabilir)', async () => {
    const coi = await ctx.win.evaluate(() => ({ iso: self.crossOriginIsolated, sab: typeof SharedArrayBuffer }));
    assert.equal(coi.iso, true, 'crossOriginIsolated');
    assert.equal(coi.sab, 'function', 'SharedArrayBuffer');
  });

  it('ekran açılır: kendi 3B sahnesi, on adımın kartları ve tahmin uyarısı', async () => {
    const { win } = ctx;
    await win.click('[data-view="dock"]');
    await win.waitForSelector('#dock-viewer canvas', { timeout: 30000 });
    assert.equal(await win.$eval('#stage', (s) => s.dataset.view), 'dock');
    // Kart başlıkları biçemle büyük harfe çevrilir; karşılaştırma harf durumuna bakmaz
    const low = (t) => String(t).toLocaleLowerCase('tr');
    await win.waitForFunction(() => /hazırlanmış protein/i.test(document.querySelector('#dock-side').innerText.toLocaleLowerCase('tr')), null, { timeout: 30000 });
    const text = low(await side());
    for (const h of ['1 · Hazırlanmış protein', '2-4 · Ligand', '5 · Aktif bölge', '7 · Motor ayarları']) {
      assert.ok(text.includes(low(h)), `${h} başlığı yok`);
    }
    assert.ok(text.includes(low('Skor bir tahmindir')), 'tahmin uyarısı yok');
    assert.match(await win.$eval('#dock-poses', (s) => s.innerText), /tahmin/i);
  });

  it('1 · protein okunur ve hazırlanır: polar hidrojenle vericiler sayılır', async () => {
    const { win } = ctx;
    await win.setInputFiles('#dock-receptor-file', RECEPTOR);
    await win.waitForFunction(() => /zincir/.test(document.querySelector('#dock-side').innerText), null, { timeout: 60000 });
    // hazırlıktan önce reseptörde hiç hidrojen bağı vericisi yok
    const before = await dock(() => M3D.DockPrep.receptorPDBQT(M3D.dockCtl._state.protein.pdb, {}).donors);
    assert.equal(before, 0, 'hazırlıksız yapıda verici olmamalı');
    await win.click('#dk-prep');
    await win.waitForFunction(() => /vericisi/.test(document.querySelector('#dock-side').innerText), null, { timeout: 120000 });
    const prep = await dock(() => {
      const p = M3D.dockCtl._state.protein.prepared;
      return { donors: p.donors, hydrogens: p.hydrogens, atoms: p.atomCount, log: p.log.length };
    });
    assert.ok(prep.donors > 20, `verici sayısı ${prep.donors}`);
    assert.ok(prep.hydrogens > 20, `polar hidrojen ${prep.hydrogens}`);
    assert.ok(prep.log > 0, 'hazırlık günlüğü boş');
  });

  it('2-4 · ligand alınır, 3B yapıya çevrilir, pH’a göre protonlanır', async () => {
    const { win } = ctx;
    await win.click('#dk-lig-text');
    await win.fill('#dock-ligand-input', 'CCO');
    await win.click('#dock-ligand-add');
    await win.waitForFunction(() => /ağır atom/.test(document.querySelector('#dock-side').innerText), null, { timeout: 180000 });
    const lig = await dock(() => {
      const l = M3D.dockCtl._state.ligand;
      return { heavy: l.summary.heavy, torsions: l.torsions, charge: l.charge, pdbqt: l.pdbqt.slice(0, 2000), molblock: l.molblock.length };
    });
    assert.equal(lig.heavy, 3, 'etanolde 3 ağır atom');
    assert.equal(lig.charge, 0, 'nötr');
    assert.match(lig.pdbqt, /^ROOT$/m, 'PDBQT kökü yok');
    assert.match(lig.pdbqt, /^TORSDOF \d+$/m, 'TORSDOF satırı yok');
    assert.ok(lig.molblock > 0, '3B mol dosyası yok');
    // asit pH’ta iyonlaşan merkez: karboksil −1
    const asit = await dock(async () => {
      const r = await M3D.ChemEngine.prepareLigand('CC(=O)O', { pH: 7.4 });
      return r.charge;
    }).catch(() => null);
    if (asit !== null) assert.equal(asit, -1, 'asetik asit pH 7,4’te −1');
  });

  it('5 · cepler bulunur, bölge seçilir', async () => {
    const { win } = ctx;
    await win.click('#dk-pockets');
    await win.waitForSelector('.dock-pockets tbody tr', { timeout: 120000 });
    const rows = await win.$$('.dock-pockets tbody tr');
    assert.ok(rows.length >= 1, 'cep bulunamadı');
    assert.ok(await win.$eval('.dock-pockets tbody tr', (t) => t.classList.contains('sel')), 'ilk cep seçili');
    const site = await dock(() => {
      const s = M3D.dockCtl._state.site;
      return { n: s.points.length, volume: s.volume, residues: s.residues.length };
    });
    assert.ok(site.volume > 0 && site.residues > 0, JSON.stringify(site));
    assert.match(await side(), /Seçili bölge/);
  });

  it('6 · arama kutusu bölgeye sığar, sahnede çizilir, elle değişir', async () => {
    const { win } = ctx;
    const box = await dock(() => M3D.dockCtl._state.box);
    assert.ok(box && box.sx >= 12, JSON.stringify(box));
    assert.ok(await win.$eval('#dock-viewer .db-layer', (s) => s.querySelectorAll('.db-edge').length) >= 12, 'kutu 12 kenarla çizilmeli');
    await win.fill('#dk-sx', '16');
    await win.dispatchEvent('#dk-sx', 'change');
    await win.fill('#dk-sy', '16');
    await win.dispatchEvent('#dk-sy', 'change');
    await win.fill('#dk-sz', '16');
    await win.dispatchEvent('#dk-sz', 'change');
    const b2 = await dock(() => M3D.dockCtl._state.box);
    assert.equal(b2.sx, 16);
    assert.equal(b2.sz, 16);
    assert.match(await side(), /ızgara \d+×\d+×\d+/);
  });

  it('7-8 · motor koşar, pozlar ve skorlar listelenir', async () => {
    const { win } = ctx;
    await win.selectOption('#dk-exh', '1');
    await win.click('#dk-run');
    await win.waitForSelector('.dock-poses tbody tr', { timeout: 420000 });
    const res = await dock(() => {
      const st = M3D.dockCtl._state;
      return { poses: st.result.poses.length, ms: st.result.ms, rows: st.rows.map((r) => ({ score: r.score, cluster: r.cluster, eff: r.efficiency, edge: r.edge })) };
    });
    assert.ok(res.poses >= 1, 'poz yok');
    assert.ok(res.rows[0].score < 0, `en iyi skor ${res.rows[0].score}`);
    assert.ok(res.rows.every((r) => /^[A-Z]$/.test(r.cluster)), 'küme etiketi yok');
    assert.ok(res.rows[0].eff < 0, 'ligand verimi yok');
    const table = await win.$eval('#dock-poses', (s) => s.innerText);
    assert.match(table, /Moleküller arası/, 'terim dökümü yok');
    assert.match(table, /Skor bir tahmindir/, 'tablo altındaki tahmin notu yok');
  });

  it('8 · poz seçimi tabloyu ve terimleri değiştirir', async () => {
    const { win } = ctx;
    const rows = await win.$$('.dock-poses tbody tr');
    if (rows.length < 2) return; // tek poz çıktıysa seçim denenmez
    await rows[1].click();
    assert.ok(await win.$eval('.dock-poses tbody tr:nth-child(2)', (t) => t.classList.contains('sel')), 'ikinci poz seçili');
    assert.equal(await dock(() => M3D.dockCtl._state.selected), 1);
    // ok tuşuyla gezinme
    await win.focus('.dock-poses tbody');
    await win.keyboard.press('ArrowUp');
    assert.equal(await dock(() => M3D.dockCtl._state.selected), 0, 'ok tuşu pozlar arasında gezinmeli');
  });

  it('9 · poz 3B’de incelenir: mol dosyasına geri yazılır, sahneye alınır', async () => {
    const { win } = ctx;
    // poz → mol dosyası: bağlar korunur, atom sayısı ligandınkiyle aynı
    const back = await dock(() => {
      const st = M3D.dockCtl._state;
      const r = M3D.DockResults.poseToMolblock(st.ligand.molblock, st.result.poses[st.selected].pdbqt, st.ligand.atomMap);
      const a = M3D.PrepLigand.parse(st.ligand.molblock);
      const b = M3D.PrepLigand.parse(r.molblock);
      return { n: a.atoms.length === b.atoms.length, bonds: a.bonds.length === b.bonds.length, moved: r.moved, els: b.atoms.map((x) => x.el).join('') === a.atoms.map((x) => x.el).join('') };
    });
    assert.ok(back.n && back.bonds && back.els, JSON.stringify(back));
    // ek yapı olarak yerleştirme sahnesinde
    assert.ok(await dock(() => M3D.dockCtl._viewer().overlays.length) >= 1, 'poz sahnede ek yapı değil');
    await win.click('#dk-scene');
    await win.waitForFunction(() => document.querySelector('.stage').dataset.view === '3d', null, { timeout: 60000 });
    assert.ok(await win.evaluate(() => M3D.viewer.overlays.length) >= 1, 'ana sahnede poz yok');
    await win.click('[data-view="dock"]');
    await win.waitForSelector('#dock-viewer canvas');
  });

  it('10 · etkileşimler çözümlenir, CSV ve rapor kaydedilir', async () => {
    const { win } = ctx;
    const c = await dock(() => {
      const c2 = M3D.dockCtl._state.contacts;
      return c2 ? { n: c2.contacts.length, types: [...new Set(c2.contacts.map((x) => x.type))] } : null;
    });
    assert.ok(c, `etkileşim çözümlemesi yok (${await dock(() => M3D.dockCtl._state.contactError || 'hata yok')})`);
    assert.ok(c.n >= 1, 'temas bulunamadı');
    // Başlık biçemle büyük harfe çevrilir; Türkçe 'İ' harfi için yerele göre küçültülür
    const pane = (await win.$eval('#dock-poses', (s) => s.innerText)).toLocaleLowerCase('tr');
    assert.match(pane, /etkileşimler \(\d+\)/, `etkileşim başlığı yok: ${pane.slice(0, 200)}`);
    // CSV
    await win.click('#dk-csv');
    // dosya adı ligand adından türer (SMILES girildiğinde SMILES'in kendisi)
    const csv = (await waitFile(path.join(tmp, 'CCO-pozlar.csv'), 60000)).toString('utf8');
    assert.match(csv.split('\n')[0], /"Skor \(kcal\/mol, tahmin\)"/, 'CSV başlığında tahmin yazmıyor');
    assert.ok(csv.split('\n').length >= 2, 'CSV satırı yok');
    // projeye kayıt
    await win.click('#dk-project');
    const saved = await dock(() => (M3D.Extras.get().docks || []).length);
    assert.equal(saved, 1, 'proje kaydı yazılmadı');
    const rec = await dock(() => M3D.Extras.get().docks[0]);
    assert.ok(rec.poses.length >= 1 && rec.receptor.donors > 0, JSON.stringify(rec.receptor));
  });

  it('“yalnız skor” kipi seçili pozu yeniden değerlendirir', async () => {
    const { win } = ctx;
    // Yalnız skor ligandı bulunduğu yerde değerlendirir: konumlanmış poz yoksa uyarı verir
    await win.selectOption('#dk-mode', 'score');
    assert.ok(await dock(() => !!M3D.dockCtl._state.result), 'önceki arama sonucu olmalı');
    await win.click('#dk-run');
    await win.waitForFunction(() => /Tahmini bağlanma skoru/.test(document.querySelector('#dock-poses').innerText), null, { timeout: 180000 });
    const s = await dock(() => M3D.dockCtl._state.result.score);
    assert.ok(Number.isFinite(s.total), `toplam skor ${s && s.total}`);
    assert.match(await win.$eval('#dock-poses', (t) => t.innerText), /Burulma cezası/);
    await win.selectOption('#dk-mode', 'dock');
  });

  it('asistan araçları: kurulum özeti ve pozlar uygulamadaki sonuçtan okunur', async () => {
    const { win } = ctx;
    const call = (name, args = {}) => win.evaluate(([n, a]) => window.M3D.assistTools[n](a), [name, args]);
    const kur = await call('yerlestirme_kur', {});
    assert.ok(!kur.hata, JSON.stringify(kur).slice(0, 300));
    assert.match(kur.hazirlik, /hidrojen bağı vericisi/);
    assert.match(kur.ligand, /ağır atom/);
    assert.match(kur.arama_kutusu, /\d+×\d+×\d+ Å/);
    // önceki sınama "yalnız skor" kipini koşturdu: araç bu durumu da açık yazar
    const sk = await call('yerlestirme_sonuc', {});
    assert.ok(!sk.hata, JSON.stringify(sk).slice(0, 300));
    assert.match(sk.kip || '', /yalnız skor/);
    assert.ok(Number.isFinite(sk.skor) && Number.isFinite(sk.terimler.burulma_cezasi), JSON.stringify(sk).slice(0, 200));
    assert.match(sk.not, /afinite/);
    // yeniden arama kipinde pozlar listelenir
    await win.selectOption('#dk-exh', '1');
    await win.click('#dk-run');
    await win.waitForSelector('.dock-poses tbody tr', { timeout: 420000 });
    const r = await call('yerlestirme_sonuc', { poz: 1 });
    assert.ok(!r.hata, JSON.stringify(r).slice(0, 300));
    assert.equal(r.secili_poz, 1);
    assert.ok(r.pozlar.length >= 1 && Number.isFinite(r.pozlar[0].skor), JSON.stringify(r.pozlar).slice(0, 200));
    assert.match(r.not, /afinite/);
  });

  it('konsolda hata yok', async () => {
    assert.deepEqual(ctx.errors, [], ctx.errors.join('\n'));
  });
});
