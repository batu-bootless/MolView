'use strict';
/*
 * Hesap ekranı › dosya köprüsü (uçtan uca):
 *  - Biçimlendirilmiş ara dosya içe aktarma (Dosya penceresi taklit edilir): "İçe aktarıldı" rozeti, kaynak satırı,
 *    Titreşimler ve Orbitaller sekmeleri; orbital yüzeyi dosyanın kendi dalga fonksiyonundan bu bilgisayarda üretilir
 *  - Harici program girdisi (.gjf) kuruluma yüklenir: yöntem, temel set, iş türü, molekül; rapor penceresi
 *  - Dışa aktarma penceresi: biçim listesi, önizleme, Kaydet (kaydetme penceresi taklit edilir), işlem geçmişi
 *  - Girdiyi gör › Harici program girdisi sekmesi
 *  - Biçim dönüştürücü: yapıştırılan xyz → mol önizlemesi, Kuruluma al
 *  - Harici programla çalıştırma (sahte program: tests/e2e/fake-ext-qm.js): bitince çıktı içe aktarılır, "Harici program"
 *    rozeti; dışa aktarmada programa verilen girdinin kendisi
 *  - Mol aracı hesap_disa_aktar
 *  - İngilizce arayüzde dışa aktarma ve dönüştürücü pencereleri çevrilir
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { launch, waitForTitle, idle } = require('./harness');

const FIX = path.join(__dirname, '..', 'fixtures', 'qm');
const FAKE = path.join(__dirname, 'fake-qm.js');
const FAKE_EXT = path.join(__dirname, 'fake-ext-qm.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-calc-io-'));
const gunzipTo = (rel, name) => {
  const p = path.join(tmp, name);
  fs.writeFileSync(p, zlib.gunzipSync(fs.readFileSync(path.join(FIX, rel))));
  return p;
};
const tabs = (win) => win.evaluate(() => [...document.querySelectorAll('#calc-results [role=tab]')].map((t) => t.dataset.tab));
const headButton = (win, re) => win.locator('#calc-results .calc-res-actions button').filter({ hasText: re });
const WATER_XYZ = '3\nsu\nO 0 0 0.1173\nH 0 0.7572 -0.4692\nH 0 -0.7572 -0.4692\n';

describe('Hesap ekranı: içe aktarma, dışa aktarma, dönüştürücü, harici program', { timeout: 400000 }, () => {
  let ctx;
  let fchkId;
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-calc-io-ud-'));
  before(async () => {
    // Harici program: Node ile çalışan sahte program; örnek çıktıyı girdi adıyla .log dosyasına yazar
    fs.writeFileSync(path.join(userData, 'settings.json'), JSON.stringify({
      qmExtPath: process.execPath,
      qmExtArgs: `"${FAKE_EXT}" {input} "${path.join(FIX, 'ext', 'g16', 'water_mp2.log')}" log 20`,
    }));
    ctx = await launch({ offline: true, userData, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '40' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 900 });
    await ctx.win.click('[data-view="calc"]');
    await ctx.win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.rmSync(userData, { recursive: true, force: true });
  });

  it('ara dosya içe aktarılır: rozet, kaynak, titreşim ve orbital sekmeleri, yerel yüzey', async () => {
    const { app, win } = ctx;
    const p = gunzipTo('ext/fchk/dvb_ir.fchk.gz', 'dvb_ir.fchk');
    await app.evaluate(({ dialog }, fp) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fp] }); }, p);
    await win.click('#calc-import');
    await win.waitForFunction(() => { const r = M3D.calcCtl.current(); return r && r.state && r.state.imported === 'external-fchk'; }, null, { timeout: 30000 });
    fchkId = await win.evaluate(() => M3D.calcCtl.currentId());
    const badge = win.locator('#calc-results .calc-imp-badge');
    await badge.waitFor({ timeout: 10000 });
    assert.equal((await badge.innerText()).trim(), 'İçe aktarıldı');
    assert.match(await win.locator('#calc-results .calc-res-src').innerText(), /dvb_ir\.fchk/);
    const t = await tabs(win);
    for (const k of ['summary', 'vib', 'orb', 'log']) assert.ok(t.includes(k), `sekme ${k} (${t})`);
    // Sürdür düğmesi içe aktarılan kayıtta yok
    assert.equal(await headButton(win, /^Sürdür$/).count(), 0);
    // Yüzey bu bilgisayarda, dosyanın orbitallerinden
    const r = await win.evaluate(() => M3D.calcCtl.showOrbital('homo'));
    assert.ok(r.ok, JSON.stringify(r));
    await win.waitForFunction(() => M3D.calcCtl.scene().surfaces.some((x) => /homo/.test(x.key)), null, { timeout: 60000 });
    const files = await win.evaluate((id) => window.desktop.qm.get(id).then((x) => x.files), fchkId);
    assert.ok(files.includes('orbitals.molden'), files.join(','));
    assert.ok(files.some((f) => /^cube-.*homo.*\.cube$/.test(f)), `küp dosyası yazıldı: ${files.join(',')}`);
  });

  it('dışa aktarma penceresi: biçimler, önizleme, Kaydet ve işlem geçmişi', async () => {
    const { app, win } = ctx;
    await win.evaluate((id) => M3D.calcCtl.open(id), fchkId);
    await headButton(win, /^Dışa aktar…$/).click();
    const dlg = win.locator('dialog.calc-exp-dlg');
    await dlg.waitFor({ timeout: 10000 });
    const keys = await dlg.locator('#calc-exp-fmt option').evaluateAll((os2) => os2.map((o) => o.value));
    for (const k of ['gjf', 'xyz', 'zmat', 'mol', 'sdf', 'pdb', 'molden', 'fchk', 'wfn']) assert.ok(keys.includes(k), `${k} (${keys})`);
    assert.ok(keys.some((k) => k.startsWith('cube:')), 'üretilen küp de listede');
    await dlg.locator('#calc-exp-fmt').selectOption('fchk');
    await win.waitForFunction(() => /Cartesian Force Constants/.test(document.querySelector('dialog.calc-exp-dlg .calc-exp-pre').textContent || '') || /Number of atoms/.test(document.querySelector('dialog.calc-exp-dlg .calc-exp-pre').textContent || ''), null, { timeout: 20000 });
    assert.match(await dlg.locator('.calc-exp-info').innerText(), /\.fchk · \d+ KB/);
    const out = path.join(tmp, 'disari.fchk');
    await app.evaluate(({ dialog }, fp) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: fp }); }, out);
    await dlg.locator('button', { hasText: /^Kaydet…$/ }).click();
    await win.waitForFunction(() => /kaydedildi/.test(document.body.innerText), null, { timeout: 10000 }).catch(() => {});
    for (let i = 0; i < 50 && !fs.existsSync(out); i++) await new Promise((r) => setTimeout(r, 100));
    const text = fs.readFileSync(out, 'utf8');
    assert.match(text, /^Number of atoms\s+I\s+20$/m);
    assert.match(text, /^Cartesian Force Constants\s+R\s+N=\s+1830$/m);
    // Z-matris seçeneği yalnız harici girdide
    await dlg.locator('#calc-exp-fmt').selectOption('gjf');
    await dlg.locator('#calc-exp-zmat').waitFor({ state: 'visible', timeout: 5000 });
    await win.waitForFunction(() => /^\s*0\s+1\s*$/m.test(document.querySelector('dialog.calc-exp-dlg .calc-exp-pre').textContent || ''), null, { timeout: 10000 });
    await dlg.locator('#calc-exp-fmt').selectOption('xyz');
    assert.ok(!(await dlg.locator('#calc-exp-zmat').isVisible()));
    await dlg.locator('button', { hasText: /^Kapat$/ }).click();
    // İşlem geçmişi: dışa aktarma kaydı
    await win.waitForFunction(async () => {
      const a = await window.desktop.activity.list({ limit: 50, type: 'calc' });
      const list = Array.isArray(a) ? a : (a && (a.items || a.entries)) || [];
      return list.some((e) => e.action === 'export' && /disari\.fchk/.test(e.detail || ''));
    }, null, { timeout: 10000 });
  });

  it('harici program girdisi kuruluma yüklenir; Girdiyi gör sekmesi', async () => {
    const { win } = ctx;
    const text = fs.readFileSync(path.join(FIX, 'ext', 'g16', 'dvb_gopt.gjf'), 'utf8');
    const r = await win.evaluate((t) => M3D.calcCtl.importFile({ name: 'dvb_gopt.gjf', text: t }), text);
    assert.equal(r.kind, 'gjf');
    assert.equal(r.natoms, 20);
    const dlg = win.locator('dialog.calc-gjf-dlg');
    await dlg.waitFor({ timeout: 10000 });
    assert.match(await dlg.innerText(), /Girdi dosyası kuruluma yüklendi/);
    await dlg.locator('button', { hasText: /^Kapat$/ }).click();
    const m = await win.evaluate(() => M3D.calcCtl.getModel());
    // Dosyanın anahtar kelime satırı: "#p b3lyp/sto-3g opt"
    assert.equal(m.jobType, 'opt');
    assert.equal(m.method, 'dft');
    assert.equal(m.xc, 'b3lyp');
    assert.equal(m.basis, 'sto-3g');
    assert.equal((await win.evaluate(() => M3D.calcCtl.molecule())).natoms, 20);
    await win.locator('#calc-pane button', { hasText: /^Girdiyi gör$/ }).click();
    const inp = win.locator('dialog.calc-input-dlg').last();
    await inp.locator('[role=tab]', { hasText: /^Harici program girdisi$/ }).click();
    const pre = await inp.locator('.calc-exp-pre').innerText();
    assert.match(pre, /^#.*opt/im);
    assert.match(pre, /^\s*0\s+1\s*$/m);
    assert.equal(pre.trim().split('\n').filter((l) => /^\s*[CH]\s+-?\d/.test(l)).length, 20);
    await inp.locator('button', { hasText: /^Kapat$/ }).first().click();
  });

  it('ileri iş türleri: kısıtlar, tarama ve ürün yapısı girdiden kuruluma alınır', async () => {
    const { win } = ctx;
    const load = (text) => win.evaluate((t) => M3D.calcCtl.importFile({ name: 'x.gjf', text: t }).then((r) => { document.querySelectorAll('dialog.calc-gjf-dlg').forEach((d) => d.close()); return { r, m: M3D.calcCtl.getModel() }; }), text);
    const HOOH = '0 1\nO 0.0 0.7 0.0\nO 0.0 -0.7 0.0\nH 0.9 0.9 0.3\nH -0.9 -0.9 0.3\n';
    let x = await load(`# B3LYP/6-31G(d) Opt=(CalcFC,ModRedundant)\n\nT\n\n${HOOH}\nB 1 2 F\n\n`);
    assert.equal(x.r.unsupported, 0);
    assert.deepEqual([x.m.jobType, x.m.optHessian, x.m.constraints.map((c) => c.atoms)], ['opt', 'first', [[0, 1]]]);
    x = await load(`# B3LYP/6-31G(d) Opt=ModRedundant\n\nT\n\n${HOOH}\nD 3 1 2 4 S 6 30.0\n\n`);
    assert.deepEqual([x.m.jobType, x.m.constraints.length, x.m.scanCoords[0].points], ['scan', 0, 7]);
    x = await load('# HF/6-31G(d) Opt=QST2\n\nr\n\n0 1\nH 0 0 1.6\nC 0 0 0\nN 0 0 -1.15\n\nürün\n\n0 1\nH 0 0 -2.15\nC 0 0 0\nN 0 0 -1.15\n\n');
    assert.deepEqual([x.m.jobType, x.m.nebProduct.atoms.length], ['neb', 3]);
    await win.evaluate(() => M3D.calcCtl.setModel({ jobType: 'opt', nebProduct: null, scanCoords: [], constraints: [], optHessian: 'auto' }));
  });

  it('biçim dönüştürücü: xyz → mol önizlemesi ve kuruluma alma', async () => {
    const { win } = ctx;
    await win.click('#calc-convert');
    const dlg = win.locator('dialog.calc-conv-dlg');
    await dlg.waitFor({ timeout: 10000 });
    await dlg.locator('#calc-conv-name').fill('su.xyz');
    await dlg.locator('#calc-conv-text').fill(WATER_XYZ);
    await win.waitForFunction(() => /3 atom · H2O/.test(document.querySelector('dialog.calc-conv-dlg .calc-msg').textContent || ''), null, { timeout: 10000 });
    await dlg.locator('#calc-conv-to').selectOption('mol');
    await win.waitForFunction(() => /V2000/.test(document.querySelector('dialog.calc-conv-dlg .calc-exp-pre').textContent || ''), null, { timeout: 10000 });
    assert.match(await dlg.locator('.calc-exp-pre').innerText(), /^\s+3\s+2\s+0/m);
    await dlg.locator('#calc-conv-use').click();
    assert.equal((await win.evaluate(() => M3D.calcCtl.molecule())).natoms, 3);
    // Okunamayan içerik
    await dlg.locator('#calc-conv-name').fill('x.txt');
    await dlg.locator('#calc-conv-text').fill('merhaba dünya');
    await win.waitForFunction(() => /Okunamadı/.test(document.querySelector('dialog.calc-conv-dlg .calc-msg').textContent || ''), null, { timeout: 10000 });
    assert.ok(await dlg.locator('#calc-conv-use').isDisabled());
    await dlg.locator('button', { hasText: /^Kapat$/ }).click();
  });

  it('harici programla çalıştırma: çıktı içe aktarılır, rozet ve programa verilen girdi', async () => {
    const { win } = ctx;
    await win.evaluate(() => M3D.calcCtl.setMolecule({ atoms: [['O', 0, 0, 0.1173], ['H', 0, 0.7572, -0.4692], ['H', 0, -0.7572, -0.4692]] }, { title: 'Su' }));
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'hf', basis: 'sto-3g', jobType: 'sp' }));
    await win.evaluate(() => M3D.calcCtl.refreshStatus());
    await win.locator('#calc-ext').waitFor({ state: 'visible', timeout: 10000 });
    await win.locator('#calc-ext').check();
    await win.waitForFunction(() => /Harici programla başlat/.test(document.querySelector('#calc-run').textContent), null, { timeout: 5000 });
    const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
    assert.ok(r && r.id, JSON.stringify(r));
    await win.waitForFunction((i) => M3D.calcCtl.jobs().some((j) => j.id === i && j.status === 'done'), r.id, { timeout: 90000 });
    await win.evaluate((i) => M3D.calcCtl.open(i), r.id);
    const badge = win.locator('#calc-results .calc-imp-badge');
    await badge.waitFor({ timeout: 10000 });
    assert.equal((await badge.innerText()).trim(), 'Harici program');
    const rec = await win.evaluate((i) => window.desktop.qm.get(i), r.id);
    assert.equal(rec.result.driver, 'import');
    // Örnek çıktının son enerjisi (MP2 su; dosyadaki "EUMP2 = -0.75002282127454D+02")
    const last = rec.result.steps[rec.result.steps.length - 1];
    assert.ok(Math.abs(last.energy.total_Eh - -75.002282127454) < 1e-9, JSON.stringify(last.energy));
    await win.evaluate(() => M3D.calcCtl.showExport(null, 'gjf'));
    const dlg = win.locator('dialog.calc-exp-dlg');
    await dlg.waitFor({ timeout: 10000 });
    await win.waitForFunction(() => /harici programa verilen girdi/.test(document.querySelector('dialog.calc-exp-dlg').textContent), null, { timeout: 10000 });
    assert.match(await dlg.locator('.calc-exp-pre').innerText(), /^%chk=girdi\.chk$/m);
    await dlg.locator('button', { hasText: /^Kapat$/ }).click();
    await win.locator('#calc-ext').uncheck();
  });

  it('Mol aracı hesap_disa_aktar pencereyi istenen biçimle açar', async () => {
    const { win } = ctx;
    await win.evaluate((id) => M3D.calcCtl.open(id), fchkId);
    const r = await win.evaluate(() => M3D.assistTools.hesap_disa_aktar({ bicim: 'molden' }));
    assert.equal(r.secili, 'Orbital dosyası (.molden)', JSON.stringify(r));
    assert.ok(r.uygun_bicimler.includes('Biçimlendirilmiş ara dosya (.fchk)'));
    assert.equal(await win.locator('dialog.calc-exp-dlg #calc-exp-fmt').inputValue(), 'molden');
    await win.locator('dialog.calc-exp-dlg button', { hasText: /^Kapat$/ }).click();
    const bad = await win.evaluate(() => M3D.assistTools.hesap_disa_aktar({ bicim: 'docx' }));
    assert.ok(bad.hata, JSON.stringify(bad));
  });

  it('İngilizce arayüzde dışa aktarma ve dönüştürücü pencereleri çevrilir', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await idle(win);
    await win.click('[data-view="calc"]');
    await win.evaluate((id) => M3D.calcCtl.open(id), fchkId);
    await win.evaluate(() => M3D.calcCtl.showExport(null, 'fchk'));
    const dlg = win.locator('dialog.calc-exp-dlg');
    await dlg.waitFor({ timeout: 10000 });
    await win.waitForFunction(() => /Number of atoms/.test(document.querySelector('dialog.calc-exp-dlg .calc-exp-pre').textContent || ''), null, { timeout: 20000 });
    const head = await dlg.locator('.calc-dlg-head').innerText();
    assert.match(head, /Export/);
    const opts = await dlg.locator('#calc-exp-fmt option').evaluateAll((os2) => os2.map((o) => o.textContent));
    const groups = await dlg.locator('#calc-exp-fmt optgroup').evaluateAll((g) => g.map((o) => o.label));
    const visible = [...opts, ...groups, await dlg.locator('.calc-exp-row').innerText(), await dlg.locator('.calc-actions').innerText()];
    const left = visible.filter((s) => /[çğıöşüÇĞİÖŞÜ]/.test(s));
    assert.deepEqual(left, [], `çevrilmemiş: ${left.join(' | ')}`);
    await dlg.locator('button', { hasText: /^Close$/ }).click();
    await win.click('#calc-convert');
    const cv = win.locator('dialog.calc-conv-dlg');
    await cv.waitFor({ timeout: 10000 });
    await cv.locator('#calc-conv-name').fill('su.xyz');
    await cv.locator('#calc-conv-text').fill(WATER_XYZ);
    await win.waitForFunction(() => /3 atoms · H2O · charge 0/.test(document.querySelector('dialog.calc-conv-dlg .calc-msg').textContent || ''), null, { timeout: 10000 });
    const cvText = (await cv.innerText()).split('\n').filter((s) => /[çğıöşüÇĞİÖŞÜ]/.test(s));
    assert.deepEqual(cvText, [], `çevrilmemiş: ${cvText.join(' | ')}`);
    const ph = await cv.locator('#calc-conv-text').getAttribute('placeholder');
    assert.doesNotMatch(ph, /[çğıöşüÇĞİÖŞÜ]/);
    await cv.locator('button', { hasText: /^Close$/ }).click();
  });

  it('konsol hatası yok', () => {
    assert.deepEqual(ctx.errors.filter((e) => !/net::|ERR_INTERNET|Failed to load resource/.test(e)), []);
  });
});
