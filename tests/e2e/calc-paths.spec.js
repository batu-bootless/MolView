'use strict';
/*
 * Hesap ekranı › tepkime yolları ve dinamik (uçtan uca), sahte motorla (tests/e2e/fake-qm.js):
 *  - kurulumda kısıt ve tarama bölümleri iş türüne göre görünür; 3B'de atom seçimi "Seçili atomlardan" ile kısıt/koordinat olur
 *  - 1B tarama → Tarama sekmesinde grafik, noktaya geçiş, "Tepeden geçiş durumu ara" yeni iş açar
 *  - 2B tarama → ısı haritası
 *  - IRC → grafik ve uç değerleri; MD → sıcaklık/enerji grafikleri
 *  - enerji diyagramı penceresi SVG önizlemesi çizer
 *  - İngilizce dilde yeni metinler çevrilir
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { launch, waitForTitle, idle } = require('./harness');

const FAKE = path.join(__dirname, 'fake-qm.js');
const waitStatus = (win, id, status, timeout = 90000) =>
  win.waitForFunction(([i, s]) => M3D.calcCtl.jobs().some((j) => j.id === i && j.status === s), [id, status], { timeout });
const tab = (win, key) => win.click(`#calc-results [role=tab][data-tab="${key}"]`);

async function run(win, model) {
  await win.evaluate((m) => M3D.calcCtl.setModel(m), model);
  const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
  assert.ok(r && r.id, JSON.stringify(r));
  await waitStatus(win, r.id, 'done');
  await win.evaluate((id) => M3D.calcCtl.open(id), r.id);
  return r.id;
}

describe('Hesap ekranı: tepkime yolları ve dinamik', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '40' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 900 });
    await ctx.win.click('[data-view="calc"]');
    await ctx.win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
  });
  after(async () => ctx && ctx.app.close());

  it('kurulum: tarama bölümü iş türüyle açılır; doğrulama koordinat ister', async () => {
    const { win } = ctx;
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'gfn2', jobType: 'sp' }));
    assert.equal(await win.locator('.calc-paths .calc-scan').isVisible(), false, 'tek noktada tarama gizli');
    const v = await win.evaluate(() => M3D.calcCtl.setModel({ jobType: 'scan', scanCoords: [] }));
    assert.ok(await win.locator('.calc-paths .calc-scan').isVisible(), 'taramada bölüm görünür');
    assert.ok(v.errors.some((e) => /Taranacak koordinat/.test(e.msg)), JSON.stringify(v.errors));
    const v2 = await win.evaluate(() => M3D.calcCtl.setModel({ scanCoords: [{ type: 'distance', atoms: [0, 1], start: '', end: 2.0, points: 6 }] }));
    assert.equal(v2.errors.length, 0, JSON.stringify(v2.errors));
    assert.equal(await win.locator('.calc-scan-row').count(), 1);
  });

  it('1B tarama: grafik, noktaya geçiş ve tepeden geçiş durumu işi', async () => {
    const { win } = ctx;
    const id = await run(win, { method: 'gfn2', jobType: 'scan', scanMode: 'rigid', scanCoords: [{ type: 'distance', atoms: [0, 1], start: 1.2, end: 2.0, points: 6 }] });
    await tab(win, 'path');
    await win.locator('#calc-results .calc-plot canvas, #calc-results .calc-plot svg').first().waitFor({ timeout: 15000 });
    const text = await win.locator('#calc-results').innerText();
    assert.match(text, /Rijit tarama/);
    assert.match(text, /En yüksek nokta/);
    const before = await win.evaluate(() => M3D.calcCtl.jobs().length);
    await win.click('#calc-results button:has-text("Tepeden geçiş durumu ara")');
    await win.waitForFunction((n) => M3D.calcCtl.jobs().length > n, before, { timeout: 15000 });
    const jt = await win.evaluate(() => M3D.calcCtl.jobs().map((j) => j.jobType));
    assert.ok(jt.includes('ts'), `geçiş durumu işi açıldı (${jt})`);
    await win.evaluate((i) => M3D.calcCtl.open(i), id);
  });

  it('2B tarama: ısı haritası çizilir', async () => {
    const { win } = ctx;
    await run(win, { method: 'gfn2', jobType: 'scan', scanMode: 'rigid', scanCoords: [
      { type: 'distance', atoms: [0, 1], start: 1.2, end: 1.8, points: 4 },
      { type: 'angle', atoms: [0, 1, 2], start: 100, end: 130, points: 4 }] });
    await tab(win, 'path');
    await win.locator('#calc-results .calc-heat canvas').waitFor({ timeout: 15000 });
    const size = await win.evaluate(() => { const c = document.querySelector('#calc-results .calc-heat canvas'); return [c.width, c.height]; });
    assert.ok(size[0] > 0 && size[1] > 0);
  });

  it('IRC ve MD: grafikler ve değer tabloları', async () => {
    const { win } = ctx;
    await run(win, { method: 'gfn2', jobType: 'irc', ircDirection: 'both', ircPathFreqs: 3 });
    await tab(win, 'path');
    await win.locator('#calc-results .calc-plot').first().waitFor({ timeout: 15000 });
    let text = await win.locator('#calc-results').innerText();
    assert.match(text, /Geçiş durumu sanal frekansı/);
    assert.match(text, /1180[,.]4i/);
    assert.match(text, /Yol boyunca yansıtılmış frekanslar/);
    await run(win, { method: 'gfn2', jobType: 'md', mdTime: 500, mdStep: 0.5 });
    await tab(win, 'path');
    await win.locator('#calc-results .calc-plot').first().waitFor({ timeout: 15000 });
    text = await win.locator('#calc-results').innerText();
    assert.match(text, /Ortalama sıcaklık/);
    assert.ok(await win.locator('#calc-results .calc-plot').count() >= 2, 'T ve E grafikleri');
  });

  it('dinamik çözümlemesi: denge, blok hatası, otokorelasyon, RMSF, g(r), RMSD haritası', async () => {
    const { win } = ctx;
    const card = win.locator('#md-analysis');
    await card.waitFor({ timeout: 15000 });
    let txt = await card.innerText();
    assert.match(txt, /Dengeye geliş/);
    assert.match(txt, /Dengedeki ortalama/);
    assert.match(txt, /Bağıntı süresi/);
    assert.match(txt, /Blok ortalama hatası/);
    assert.match(txt, /Otokorelasyon/);
    const stats = await win.evaluate(() => {
      const r = [...document.querySelectorAll('#md-analysis .calc-kv tr')].map((x) => [x.cells[0].textContent, x.cells[1].textContent]);
      return Object.fromEntries(r);
    });
    assert.match(stats['Dengedeki ortalama'], /^(29\d|30\d),\d+ ± \d/); // sahte motorda T ≈ 300 K
    // Potansiyel enerjiye geçilince grafik ve istatistik yenilenir
    await win.selectOption('#md-series', 'Epot');
    await win.waitForFunction(() => /Potansiyel enerji/.test(document.querySelector('#md-analysis .md-out [role=img]')?.getAttribute('aria-label') || ''));
    // Yapıya dayanan çözümlemeler kart açılınca gelir
    await win.locator('#md-rmsf').waitFor({ timeout: 15000 });
    await win.click('#md-rmsf');
    await win.locator('#md-analysis .md-struct [role=img]').first().waitFor({ timeout: 15000 });
    assert.match(await win.textContent('#md-analysis .md-struct .calc-note'), /En oynak atomlar: [A-Z]/);
    await win.selectOption('#md-rdf-a', 'C');
    await win.selectOption('#md-rdf-b', 'H');
    await win.click('#md-rdf');
    await win.locator('.md-rdf-out').waitFor({ timeout: 15000 });
    await win.click('#md-rmsd-map');
    await win.locator('canvas.md-map').waitFor({ timeout: 15000 });
    const map = await win.$eval('canvas.md-map', (c) => c.width);
    assert.ok(map >= 240, String(map));
    assert.match(await win.textContent('#md-analysis .md-struct > p:last-child'), /kare .+ en büyük RMSD/);
  });

  it('enerji profili: seviye, elle değer, ikinci yol, engeller ve projeye kayıt', async () => {
    const { win } = ctx;
    await win.evaluate(() => M3D.calcCtl.openDiagram());
    const dlg = win.locator('dialog.calc-diagram-dlg');
    await dlg.waitFor({ timeout: 5000 });
    await win.selectOption('#diag-qty', 'E');
    await dlg.locator('button:has-text("+ Seviye ekle")').click();
    await win.waitForFunction(() => document.querySelectorAll('dialog.calc-diagram-dlg .calc-diag-row').length === 2);
    await win.waitForFunction(() => /Geçiş durumu/.test((document.querySelector('dialog.calc-diagram-dlg .calc-diag-view svg') || {}).textContent || ''), null, { timeout: 5000 });
    // İkinci seviye elle: geçiş durumu, 20 kcal/mol
    const row = dlg.locator('.calc-diag-row').nth(1);
    await row.locator('select[aria-label="2. seviyenin kaynağı"]').selectOption('__elle');
    await row.locator('input[aria-label="2. seviyenin değeri"]').fill('20');
    await row.locator('select[aria-label="2. seviyenin türü"]').selectOption('ts');
    await win.waitForFunction(() => /20,0/.test(document.querySelector('dialog.calc-diagram-dlg .calc-diag-view svg').textContent));
    // Üçüncü seviye elle: ürünler −8
    await dlg.locator('button:has-text("+ Seviye ekle")').click();
    const r3 = dlg.locator('.calc-diag-row').nth(2);
    await r3.locator('select[aria-label="3. seviyenin kaynağı"]').selectOption('__elle');
    await r3.locator('input[aria-label="3. seviyenin değeri"]').fill('-8');
    await win.waitForFunction(() => /Hız belirleyen aralık/.test(document.querySelector('dialog.calc-diagram-dlg .calc-diag-sum').textContent));
    const sum = await win.textContent('dialog.calc-diagram-dlg .calc-diag-sum');
    assert.match(sum, /Engeller \(ileri \/ geri\)/);
    assert.match(sum, /20,0/); // engel ve hız belirleyen aralık
    assert.match(sum, /-?−?8,0/); // tepkime enerjisi
    // İkinci yol: şerit düğmesi gelir, göstergede iki ad olur
    await win.click('#diag-add-path');
    await win.waitForFunction(() => document.querySelectorAll('dialog.calc-diagram-dlg .calc-diag-tab').length === 2);
    await win.fill('#diag-path-name', 'B yolu');
    await win.waitForFunction(() => /B yolu/.test(document.querySelector('dialog.calc-diagram-dlg .calc-diag-view svg').textContent));
    // Projeye kaydet: profil proje belgesine girer
    await win.fill('#diag-title', 'Deneme profili');
    await win.click('#diag-save');
    const names = await win.evaluate(() => M3D.profiles.list().map((p) => p.name));
    assert.deepEqual(names, ['Deneme profili']);
    const stored = await win.evaluate(() => M3D.profiles.list()[0].paths.length);
    assert.equal(stored, 2);
    await dlg.locator('button:has-text("Kapat")').click();
    // Yeniden açıldığında kaydedilen profil listelenir ve geri yüklenir
    await win.evaluate(() => M3D.calcCtl.openDiagram());
    await dlg.waitFor({ timeout: 5000 });
    await win.selectOption('#diag-saved', 'Deneme profili');
    await win.waitForFunction(() => document.querySelectorAll('dialog.calc-diagram-dlg .calc-diag-tab').length === 2);
    assert.equal(await win.inputValue('#diag-title'), 'Deneme profili');
    await dlg.locator('button:has-text("Kapat")').click();
  });

  it('İngilizce: kurulum bölümleri ve yol sekmesi çevrilir', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await waitForTitle(win, 'Caffeine');
    await idle(win);
    await win.click('[data-view="calc"]');
    await win.waitForFunction(() => M3D.calcCtl && M3D.calcCtl.jobs().length >= 4, null, { timeout: 15000 });
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'gfn2', jobType: 'scan', scanCoords: [{ type: 'distance', atoms: [0, 1], start: '', end: 2, points: 5 }], constraints: [{ type: 'angle', atoms: [0, 1, 2], value: null }] }));
    const scan = (await win.evaluate(() => M3D.calcCtl.jobs())).find((j) => j.status === 'done' && j.jobType === 'scan');
    await win.evaluate((i) => M3D.calcCtl.open(i), scan.id);
    await tab(win, 'path');
    await win.locator('#calc-results .calc-plot, #calc-results .calc-heat').first().waitFor({ timeout: 15000 });
    const text = [await win.locator('.calc-paths').innerText(), await win.locator('#calc-results').innerText()].join('\n');
    assert.match(text, /Relaxed \(optimize at each point\)/);
    const titles = (await win.evaluate(() => M3D.calcCtl.jobs())).map((j) => j.title).filter(Boolean);
    const leftovers = text.split('\n').map((x) => x.trim()).filter((x) => /[çğıöşüÇĞİÖŞÜ]/.test(x) && !titles.some((t) => x.includes(t)));
    assert.deepEqual(leftovers, [], `çevrilmemiş metin: ${leftovers.join(' | ')}`);
  });

  it('konsol hatası yok', () => {
    assert.deepEqual(ctx.errors.filter((e) => !/net::|ERR_INTERNET|Failed to load resource/.test(e)), []);
  });
});
