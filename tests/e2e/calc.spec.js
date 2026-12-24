'use strict';
/*
 * Hesap ekranı (uçtan uca), sahte motorla (tests/e2e/fake-qm.js; sürücü sözleşmesiyle aynı olayları ve result.json'u üretir):
 *  - ekrana geçiş, kurulum alanları, molekülün alınması
 *  - iş gönder → canlı ilerleme → Özet / Adımlar / Günlük
 *  - aynı hesap uyarısı, Sahneye al, Projeye kaydet → proje kaydet/aç ile calcs korunur, Rapora ekle
 *  - Çalışma Alanı › Hesaplar listesi, Mol araçları (hesap_kur, hesap_durumu, hesap_sonucu)
 *  - iptal (asılı kalan sahte motor) → İptal edildi, Sürdür; İngilizce arayüz
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { launch, waitForTitle, idle } = require('./harness');

const FAKE = path.join(__dirname, 'fake-qm.js');
const jobs = (win) => win.evaluate(() => M3D.calcCtl.jobs().map((j) => ({ id: j.id, status: j.status, title: j.title, label: j.label })));
const waitStatus = (win, id, status, timeout = 60000) =>
  win.waitForFunction(([i, s]) => M3D.calcCtl.jobs().some((j) => j.id === i && j.status === s), [id, status], { timeout });
const resultsButton = (win, re) => win.locator('#calc-results .calc-res-actions button', { hasText: re });

describe('Hesap ekranı', { timeout: 300000 }, () => {
  let ctx;
  let jobId;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '150' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 880 });
  });
  after(async () => ctx && ctx.app.close());

  it('Hesap görünümüne geçilir; kurulum alanları ve açık molekül hazır', async () => {
    const { win } = ctx;
    await win.click('[data-view="calc"]');
    await win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
    assert.ok(await win.locator('#calc-pane').isVisible(), 'hesap paneli görünür');
    const st = await win.evaluate(() => ({
      mol: M3D.calcCtl.molecule(),
      ready: M3D.calcCtl.engineReady(),
      selects: document.querySelectorAll('#calc-setup select').length,
      inputs: document.querySelectorAll('#calc-setup input').length,
      run: !!document.querySelector('#calc-run'),
      viewer: !!document.querySelector('#calc-viewer canvas'),
    }));
    assert.ok(st.mol && st.mol.natoms === 24, `kafein 24 atom (${JSON.stringify(st.mol)})`);
    assert.equal(st.ready, true, 'sahte motor hazır sayılır');
    assert.ok(st.selects >= 3, `iş türü/yöntem/temel set seçimleri (${st.selects})`);
    assert.ok(st.inputs >= 2, 'yük ve çokluk alanları');
    assert.ok(st.run, 'Başlat düğmesi');
    assert.ok(st.viewer, 'hesap 3B görünümü çizildi');
  });

  it('yük/çokluk uyumsuzluğu Başlat düğmesini kapatır, düzeltince açılır', async () => {
    const { win } = ctx;
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'gfn2', jobType: 'opt', charge: 0, mult: 2 }));
    await win.waitForFunction(() => document.querySelector('#calc-run').disabled);
    const errs = await win.evaluate(() => M3D.calcCtl.validation().errors.map((e) => e.msg));
    assert.ok(errs.some((m) => /çokluk|elektron/i.test(m)), errs.join(' | '));
    await win.evaluate(() => M3D.calcCtl.setModel({ mult: 1 }));
    await win.waitForFunction(() => !document.querySelector('#calc-run').disabled);
  });

  it('iş gönderilir → canlı ilerleme → bitince Özet, Adımlar ve Günlük', async () => {
    const { win } = ctx;
    await win.click('#calc-run');
    await win.waitForFunction(() => M3D.calcCtl.jobs().length === 1, null, { timeout: 15000 });
    jobId = (await jobs(win))[0].id;
    assert.match(jobId, /^c-\d{8}-\d{4}$/);
    await win.waitForSelector('#calc-results .calc-live', { timeout: 20000 });
    await waitStatus(win, jobId, 'done');
    await win.waitForFunction(() => /Toplam enerji/.test((document.querySelector('#calc-results .calc-summary') || {}).textContent || ''), null, { timeout: 15000 });
    const sum = await win.locator('#calc-results .calc-summary').textContent();
    assert.match(sum, /HOMO–LUMO aralığı/);
    assert.match(sum, /Dipol momenti/);
    assert.match(sum, /Sahte motor/, 'sürücü uyarısı özetde gösterilir');
    const tabs = await win.$$eval('#calc-results [role=tab]', (bs) => bs.map((b) => b.textContent.trim()));
    assert.ok(tabs.includes('Özet') && tabs.includes('Adımlar') && tabs.includes('Günlük'), tabs.join(','));
    await win.click('#calc-results [role=tab][data-tab="steps"]');
    await win.waitForSelector('#calc-results canvas', { timeout: 10000 });
    const steps = await win.locator('#calc-results').textContent();
    assert.match(steps, /Kuvvet \(rms\)/, 'yakınsama ölçütleri tablosu');
    // Kare oynatıcı: 5 iyileştirme döngüsü
    const frames = await win.evaluate(() => M3D.calcCtl.frames());
    assert.ok(frames && frames.count >= 5, `oynatıcı kareleri (${JSON.stringify(frames)})`);
    await win.click('#calc-results [role=tab][data-tab="log"]');
    await win.waitForFunction(() => /sahte motor: bitti/.test(document.querySelector('#calc-results').textContent), null, { timeout: 10000 });
  });

  it('aynı molekül ve ayarla tekrar gönderilirse uyarılır; yine de başlatılabilir', async () => {
    const { win } = ctx;
    const r = await win.evaluate(() => M3D.calcCtl.submit());
    assert.ok(r && r.duplicate, `aynı hesap uyarısı (${JSON.stringify(r)})`);
    assert.equal((await jobs(win)).length, 1, 'yeni iş açılmadı');
  });

  it('Sahneye al: iyileşmiş geometri ana sahneye eklenir ve 3B görünüme dönülür', async () => {
    const { win } = ctx;
    await win.evaluate((id) => M3D.calcCtl.open(id), jobId);
    await resultsButton(win, /^Sahneye al$/).first().click();
    await win.waitForFunction(() => document.querySelector('.stage').dataset.view === '3d', null, { timeout: 10000 });
    const ov = await win.evaluate(() => M3D.viewer.overlays.map((o) => ({ label: o.label, n: o.atoms ? o.atoms.length : null })));
    assert.equal(ov.length, 1, `bir yerleşik model eklendi (${JSON.stringify(ov)})`);
    assert.match(ov[0].label, /GFN2/);
  });

  it('Projeye kaydet → proje dosyasında calcs; proje açılınca kayıt korunur', async () => {
    const { win } = ctx;
    await win.click('[data-view="calc"]');
    await win.evaluate((id) => M3D.calcCtl.open(id), jobId);
    await resultsButton(win, /^Projeye kaydet$/).first().click();
    const p = await win.evaluate(() => M3D.project.serialize());
    assert.equal(p.calcs.length, 1);
    const c = p.calcs[0];
    assert.equal(c.id, jobId);
    assert.ok(c.job && c.job.setup && c.job.setup.method === 'gfn2', 'kurulum (yeniden yüklenebilir)');
    assert.ok(c.result && c.result.steps && c.result.steps.length === 1, 'hafifletilmiş sonuç');
    assert.equal(c.optEnergies.length, 5, 'iyileştirme enerjileri');
    assert.match(c.finalXyz, /^24\n/, 'son geometri xyz');
    // Aynı kayıt ikinci kez eklenmez
    await resultsButton(win, /^Projeye kaydet$/).first().click();
    assert.equal((await win.evaluate(() => M3D.project.serialize())).calcs.length, 1);
    // Bozuk kimlikler süzülür; geçerli kayıt açılışta geri gelir
    const reopened = await win.evaluate(async (proj) => {
      proj.calcs.push({ id: '../../etc', title: 'kötü' }, { id: proj.calcs[0].id, title: 'kopya' });
      await M3D.project.open(proj);
      return { saved: M3D.project.serialize().calcs.map((x) => x.id), ctl: M3D.calcCtl.projectRecords().map((x) => x.id) };
    }, p);
    assert.deepEqual(reopened.saved, [jobId]);
    assert.deepEqual(reopened.ctl, [jobId]);
  });

  it('Rapora ekle: hesap özeti bloğu rapora girer', async () => {
    const { win } = ctx;
    await win.click('[data-view="calc"]');
    await win.evaluate((id) => M3D.calcCtl.open(id), jobId);
    await resultsButton(win, /^Rapora ekle$/).first().click();
    await win.waitForFunction(() => M3D.Report && M3D.Report.hasContent(), null, { timeout: 10000 });
    const html = await win.evaluate(() => M3D.Report.getAll().map((r) => r.html).join('\n'));
    assert.match(html, /GFN2/);
    assert.match(html, new RegExp(jobId));
  });

  it('Çalışma Alanı › Hesaplar sekmesinde iş listelenir ve açılır', async () => {
    const { win } = ctx;
    await win.evaluate(() => M3D.Workspace.open({ tab: 'calcs' }));
    const row = win.locator(`#wsc-list tr[data-calc="${jobId}"]`);
    await row.waitFor({ timeout: 15000 });
    const text = await row.textContent();
    assert.match(text, /Bitti/);
    assert.match(text, /GFN2/);
    assert.match(text, /Geometri iyileştirme/);
    await win.fill('#wsc-search', 'bulunmayan-hesap');
    await win.waitForFunction(() => !document.querySelector('#wsc-list tr[data-calc]'));
    await win.fill('#wsc-search', 'geometri iyi'); // iş türü adıyla da aranır
    await row.waitFor({ timeout: 5000 });
    await win.fill('#wsc-search', '');
    const jobs = await win.$$eval('#wsc-job option', (o) => o.map((x) => x.value));
    assert.ok(jobs[0] === '' && jobs.includes('Geometri iyileştirme'), jobs.join('|'));
    const other = await win.evaluate(() => { const s = document.getElementById('wsc-job'); s.append(new Option('NMR', 'NMR')); s.value = 'NMR'; s.dispatchEvent(new Event('change')); return document.querySelectorAll('#wsc-list tr[data-calc]').length; });
    assert.equal(other, 0, 'iş türü süzgeci');
    await win.selectOption('#wsc-job', 'Geometri iyileştirme');
    await row.waitFor({ timeout: 5000 });
    await win.selectOption('#wsc-job', '');
    await row.locator('[data-cact="open"]').click();
    await win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc' && M3D.calcCtl.currentId && M3D.calcCtl.currentId(), null, { timeout: 10000 });
    assert.equal(await win.evaluate(() => M3D.calcCtl.currentId()), jobId);
  });

  it('Mol araçları: hesap_kur kurulumu doldurur, hesap_durumu ve hesap_sonucu özet döner', async () => {
    const { win } = ctx;
    const kur = await win.evaluate(() => M3D.assistTools.hesap_kur({ is_turu: 'tek nokta', yontem: 'B3LYP', fonksiyonel: '', temel_set: 'def2-SVP', dispersiyon: 'D3(BJ)', yuk: '', cokluk: '', sablon: '' }));
    assert.match(kur.durum, /henüz başlatılmadı/);
    assert.match(kur.yontem, /B3LYP/);
    assert.match(kur.yontem, /def2-SVP/);
    assert.equal(kur.motor_hazir, true);
    const md = await win.evaluate(() => M3D.calcCtl.getModel());
    assert.equal(md.jobType, 'sp');
    assert.equal(md.method, 'dft');
    assert.equal(md.xc, 'b3lyp');
    // Yeni iş türleri serbest metinden tanınır; rehber amaca göre şablon ve süre verir
    const kinds = await win.evaluate(async () => {
      const out = [];
      for (const t of ['NMR', 'UV-Vis', 'konformer araması', 'geçiş durumu', 'optik dönme']) { await M3D.assistTools.hesap_kur({ is_turu: t }); const m = M3D.calcCtl.getModel(); out.push([m.jobType, !!m.polarRot]); }
      return out;
    });
    assert.deepEqual(kinds, [['nmr', false], ['td', false], ['conformers', false], ['ts', false], ['polar', true]]);
    assert.match((await win.evaluate(() => M3D.assistTools.hesap_kur({ is_turu: 'uçan halı' }))).hata, /İş türü tanınmadı.*NMR/);
    const rehber = await win.evaluate(() => M3D.assistTools.hesap_rehberi({ amac: '13C NMR kaymaları' }));
    assert.equal(rehber.oneriler.length, 1);
    assert.equal(rehber.oneriler[0].sablonlar[0].ad, 'NMR spektrumu');
    assert.match(rehber.oneriler[0].sablonlar[0].tahmini_sure, /sn|dk|sa/);
    await win.evaluate(() => M3D.assistTools.hesap_kur({ is_turu: 'tek nokta', yontem: 'B3LYP', temel_set: 'def2-SVP', dispersiyon: 'D3(BJ)' }));
    const durum = await win.evaluate(() => M3D.assistTools.hesap_durumu());
    assert.equal(durum.toplam, 1);
    assert.equal(durum.hesaplar[0].kimlik, jobId);
    assert.equal(durum.hesaplar[0].durum, 'Bitti');
    const son = await win.evaluate(() => M3D.assistTools.hesap_sonucu({ id: '' }));
    assert.equal(son.kimlik, jobId);
    assert.ok(son.sonuclar && /Eh$/.test(son.sonuclar['Toplam enerji']), JSON.stringify(son));
    // Mol başlatırsa yeni ayarla (DFT tek nokta) gerçekten iş açılır
    const bas = await win.evaluate(() => M3D.assistTools.hesap_baslat({ yine_de: 'hayır' }));
    assert.match(bas.kimlik || '', /^c-/, JSON.stringify(bas));
    await waitStatus(win, bas.kimlik, 'done');
    assert.equal((await jobs(win)).length, 2);
  });

  it('sürücü hatası: hata kartında başlık, ileti ve öneriler; girdi hatası sürdürülemez', async () => {
    const { win } = ctx;
    // Ağır element + Pople temel seti → sahte motor E_BASIS verir (sürücünün temel set kapsam denetimi gibi)
    const id = await win.evaluate(async () => {
      const mol = { atoms: [['I', 0, 0, 0], ['I', 0, 0, 2.67]], charge: 0, title: 'İyot' };
      const spec = M3D.CalcSetup.buildSpec({ ...M3D.calcCtl.getModel(), method: 'hf', jobType: 'sp', basis: '6-31g(d)', mult: 1, charge: 0 }, mol, { force: true });
      const r = await window.desktop.qm.submit(spec);
      return r.id;
    });
    assert.match(id || '', /^c-/);
    await waitStatus(win, id, 'error');
    await win.evaluate((i) => M3D.calcCtl.open(i), id);
    const card = win.locator('#calc-results .calc-error');
    await card.waitFor({ timeout: 10000 });
    const text = await card.textContent();
    assert.match(text, /Temel set bu elementleri içermiyor/);
    assert.match(text, /def2/);
    assert.equal(await resultsButton(win, /^Sürdür$/).count(), 0, 'E_BASIS sürdürülmez');
  });
});

describe('Hesap ekranı: iptal, sürdürme ve İngilizce', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '100', MOLVIEW_QM_FAKE_HANG: '1' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1280, height: 860 });
  });
  after(async () => ctx && ctx.app.close());

  it('süren hesap iptal edilir; durum İptal edildi, Sürdür düğmesi çıkar', async () => {
    const { win } = ctx;
    await win.click('[data-view="calc"]');
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'gfn2', jobType: 'opt', charge: 0, mult: 1 }));
    const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
    assert.ok(r && r.id, JSON.stringify(r));
    await waitStatus(win, r.id, 'running', 20000);
    await win.waitForFunction(() => /döngü 1/.test((document.querySelector('#calc-results .calc-live') || {}).textContent || ''), null, { timeout: 20000 });
    const t0 = Date.now();
    await resultsButton(win, /^İptal$/).first().click();
    await waitStatus(win, r.id, 'cancelled', 15000);
    assert.ok(Date.now() - t0 < 10000, 'iptal hemen etkili');
    await resultsButton(win, /^Sürdür$/).first().waitFor({ timeout: 5000 });
    // İptal edilen işin son karesi sahneye alınabilir veri olarak durur
    const atoms = await win.evaluate(async (id) => M3D.CalcResults.finalAtoms(await window.desktop.qm.get(id)), r.id);
    assert.equal(atoms.length, 24);
    // Sürdür: son geometriden yeni iş açılır ve resumedFrom ile bağlanır
    await resultsButton(win, /^Sürdür$/).first().click();
    await win.waitForFunction((id) => M3D.calcCtl.jobs().some((j) => j.id !== id), r.id, { timeout: 15000 });
    const next = (await jobs(win)).find((j) => j.id !== r.id);
    const rec = await win.evaluate((id) => window.desktop.qm.get(id), next.id);
    assert.equal(rec.state.resumedFrom, r.id);
    await win.evaluate((id) => window.desktop.qm.cancel(id), next.id);
    await waitStatus(win, next.id, 'cancelled', 15000);
  });

  it('İngilizce arayüzde Hesap ekranı ve sonuçlar çevrilir', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await waitForTitle(win, 'Caffeine');
    await idle(win);
    await win.click('[data-view="calc"]');
    await win.waitForFunction(() => M3D.calcCtl.jobs().length >= 2, null, { timeout: 15000 });
    const id = (await jobs(win)).find((j) => j.status === 'cancelled').id;
    await win.evaluate((i) => M3D.calcCtl.open(i), id);
    await resultsButton(win, /^Resume$/).first().waitFor({ timeout: 10000 });
    const text = await win.locator('#calc-pane').innerText();
    assert.match(text, /Start/);
    assert.match(text, /Cancelled/);
    assert.match(text, /Geometry optimization/);
    // İş başlıkları veri sayılır (gönderildiği andaki dille kayıtlıdır); geri kalan her şey çevrilmiş olmalı
    const titles = (await jobs(win)).map((j) => j.title).filter(Boolean);
    const leftovers = text.split('\n').map((s) => s.trim()).filter((s) => /[çğıöşüÇĞİÖŞÜ]/.test(s) && !titles.some((t) => s.includes(t)));
    assert.deepEqual(leftovers, [], `çevrilmemiş metin: ${leftovers.join(' | ')}`);
  });

  it('konsol hatası yok', () => {
    assert.deepEqual(ctx.errors.filter((e) => !/net::|ERR_INTERNET|Failed to load resource/.test(e)), []);
  });
});
