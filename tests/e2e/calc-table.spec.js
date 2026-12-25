'use strict';
/*
 * İşler arası sonuç tablosu, günlükte arama ve görüntü biçimleri (uçtan uca), sahte motorla:
 *  - tablo: ayrıntılar sonuç dosyasından, göreli enerji, sıralama, süzme, birim, CSV, pano, sonucu açma
 *  - çalışma alanında seçilen hesaplar aynı tabloda
 *  - günlük: eşleşme sayacı, önceki/sonraki, vurgu, yenileme, Ctrl+F
 *  - grafik ve 3B sahne: TIFF, EPS, JPEG, SVG; istenen boyut ve gri tonlama dosyada gerçekten var
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launch, waitForTitle, idle } = require('./harness');

const FAKE = path.join(__dirname, 'fake-qm.js');
const HF = { method: 'hf', basis: 'sto-3g', solvent: { model: 'none' }, charge: 0, mult: 1 };
const DLG = '.calc-table-dlg';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-tablo-'));

async function run(win, model) {
  const v = await win.evaluate((x) => M3D.calcCtl.setModel(x), model);
  assert.deepEqual(v.errors, []);
  const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true }));
  assert.ok(r && r.id, JSON.stringify(r));
  await win.waitForFunction((i) => M3D.calcCtl.jobs().some((j) => j.id === i && j.status === 'done'), r.id, { timeout: 90000 });
  return r.id;
}
/** Sıradaki kaydetme bu dosyaya yazılır; dosya tamamlanınca içeriği döner. */
async function saved(ctx, name, act) {
  const file = path.join(tmp, name);
  fs.rmSync(file, { force: true });
  await ctx.app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, file);
  await act();
  for (let t = 0, last = -1; t < 300; t++) {
    const n = fs.existsSync(file) ? fs.statSync(file).size : 0;
    if (n > 0 && n === last) return fs.readFileSync(file);
    last = n;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`${name} yazılmadı`);
}
/** TIFF etiketleri: { etiket: ilk değer }. */
function tiffTags(b) {
  assert.equal(b.toString('latin1', 0, 2), 'II');
  assert.equal(b.readUInt16LE(2), 42);
  const at = b.readUInt32LE(4);
  const out = {};
  for (let i = 0; i < b.readUInt16LE(at); i++) {
    const p = at + 2 + 12 * i;
    const type = b.readUInt16LE(p + 2);
    out[b.readUInt16LE(p)] = type === 3 ? b.readUInt16LE(p + 8) : type === 5 ? b.readUInt32LE(b.readUInt32LE(p + 8)) : b.readUInt32LE(p + 8);
  }
  return out;
}
const column = (win, key) => win.evaluate((k) => {
  const i = [...document.querySelectorAll('.calc-jt thead th')].findIndex((t) => t.querySelector(`[data-col="${k}"]`));
  return i < 0 ? null : [...document.querySelectorAll('.calc-jt tbody tr')].map((r) => r.children[i].textContent);
}, key);
const tableReady = (win) => win.waitForFunction(() => /hesap$|calculations$/.test((document.querySelector('.calc-jt-status') || {}).textContent || ''), null, { timeout: 30000 });

describe('Sonuç tablosu, günlükte arama, görüntü biçimleri', { timeout: 300000 }, () => {
  let ctx;
  const ids = {};
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: FAKE, MOLVIEW_QM_FAKE_DELAY: '20' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 900 });
    await ctx.win.click('[data-view="calc"]');
    await ctx.win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
    ids.optfreq = await run(ctx.win, { ...HF, jobType: 'optfreq' });
    ids.freq = await run(ctx.win, { ...HF, jobType: 'freq' });
    ids.gfn = await run(ctx.win, { ...HF, method: 'gfn2', jobType: 'opt' });
  });
  after(async () => { if (ctx) await ctx.app.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

  it('tablo: ayrıntılar okunur, göreli enerji yalnız karşılaştırılabilir hesaplarda', async () => {
    const { win } = ctx;
    await win.click('#calc-table');
    await tableReady(win);
    assert.equal(await win.locator(`${DLG} tbody tr`).count(), 3);
    assert.deepEqual(await column(win, 'job'), ['Geometri iyileştirme', 'Frekans', 'İyileştirme + frekans'], 'son biten üstte');
    assert.deepEqual(await column(win, 'dE'), ['—', '0,00', '0,00'], 'GFN2 tek başına: fark verilmez');
    assert.deepEqual(await column(win, 'dG'), ['—', '0,00', '0,00']);
    const G = await column(win, 'G');
    assert.ok(G[0] === '—' && /^-\d+,\d{6}$/.test(G[1]), G.join(' '));
    assert.ok((await column(win, 'dip')).every((x) => /^\d,\d{3}$/.test(x)), 'dipol sonuç dosyasından');
    assert.ok((await column(win, 'gap')).every((x) => /^\d+,\d{3}$/.test(x)));
    assert.equal(await column(win, 'charge'), null, 'hepsi nötrse yük sütunu yok');
  });

  it('sıralama, süzme ve birim', async () => {
    const { win } = ctx;
    await win.click('.calc-jt-sort[data-col="method"]');
    assert.deepEqual(await column(win, 'method'), ['GFN2', 'HF/sto-3g', 'HF/sto-3g']);
    assert.equal(await win.getAttribute('.calc-jt th:has([data-col="method"])', 'aria-sort'), 'ascending');
    await win.click('.calc-jt-sort[data-col="method"]');
    assert.deepEqual(await column(win, 'method'), ['HF/sto-3g', 'HF/sto-3g', 'GFN2']);
    const z0 = Number((await column(win, 'ZPE'))[0].replace(',', '.'));
    await win.selectOption(`${DLG} select`, 'kJ/mol');
    const z1 = Number((await column(win, 'ZPE'))[0].replace(/\./g, '').replace(',', '.'));
    assert.ok(Math.abs(z1 / z0 - 4.184) < 0.001, `${z0} → ${z1}`);
    await win.fill(`${DLG} input[type=search]`, 'hf iyileştirme');
    assert.deepEqual(await column(win, 'job'), ['İyileştirme + frekans']);
    assert.match(await win.textContent('.calc-jt-status'), /^1 \/ 3 hesap$/);
    await win.fill(`${DLG} input[type=search]`, 'olmayan');
    assert.match(await win.textContent('.calc-jt-wrap'), /Süzgece uyan hesap yok/);
    await win.fill(`${DLG} input[type=search]`, '');
  });

  it('"Tabloya kaydet": işler tablosu, hesabın özet satırı ve tek tek sonuç tabloları Tablo ekranına yazılır', async () => {
    const { win } = ctx;
    const sheets = () => win.evaluate(() => M3D.table.sheets.map((s) => [s.name, s.kind, s.count]));
    const n0 = (await sheets()).length;
    await win.click('#calc-jt-save');
    await win.waitForFunction((n) => M3D.table.sheets.length === n + 1, n0);
    assert.deepEqual((await sheets()).at(-1).slice(1), ['data', 3]);
    await win.click('#calc-jt-save'); // aynı tablo ikinci kez: yeni sayfa açılmaz, güncellenir
    await win.waitForTimeout(200);
    assert.equal((await sheets()).length, n0 + 1);
    // Bir hesabın özeti: "Kaydedilen veriler" sayfasında satır
    await win.keyboard.press('Escape');
    await win.waitForSelector(DLG, { state: 'detached' });
    await win.evaluate((id) => M3D.calcOpen(id), ids.optfreq);
    await win.waitForFunction((id) => M3D.calcCtl.currentId() === id, ids.optfreq);
    await win.click('#calc-tab-summary');
    await win.click('#calc-to-table');
    await win.waitForFunction(() => M3D.table.sheets.some((s) => s.name === 'Kaydedilen veriler' && s.count === 1));
    // Titreşim listesi: tam duyarlıklı değerlerle kendi sayfası
    await win.click('#calc-tab-vib');
    const n1 = (await sheets()).length;
    await win.click('#calc-res-body .to-table >> nth=0');
    await win.waitForFunction((n) => M3D.table.sheets.length === n + 1, n1);
    const s = (await sheets()).at(-1);
    assert.equal(s[1], 'data');
    assert.ok(s[2] > 3, String(s));
    await win.click('.view-switch [data-view="table"]');
    await win.evaluate(() => M3D.table.activate(M3D.table.sheets.find((x) => x.name === 'Kaydedilen veriler').id));
    const heads = await win.$$eval('#table-rows .thead .tcell', (c) => c.map((x) => x.textContent));
    const row = await win.$$eval('#table-rows .trow:not(.thead) .tcell', (c) => c.map((x) => x.textContent));
    assert.equal(row[heads.indexOf('Yöntem')], 'HF/sto-3g');
    assert.match(row[heads.findIndex((h) => /^Toplam enerji|^E \(|Elektronik enerji/.test(h))], /^[-−]\d+,\d{4,}/);
    await win.click('.view-switch [data-view="calc"]');
    await win.click('#calc-table');
    await tableReady(win);
    await win.selectOption(`${DLG} select`, 'kJ/mol');
  });

  it('CSV dosyası ve pano; hesap adı sonucu açar', async () => {
    const { win } = ctx;
    const csv = (await saved(ctx, 't.csv', () => win.click(`${DLG} button:has-text("CSV kaydet")`))).toString('utf8').trim().split('\n');
    assert.equal(csv.length, 4);
    const head = csv[0].split(',');
    assert.ok(head.includes('dE_kJ_mol') && head.includes('dipol_D') && head.includes('kimlik'), csv[0]);
    assert.ok(csv.slice(1).every((l) => l.split(',').length === head.length));
    await win.click(`${DLG} button:has-text("Tabloyu kopyala")`);
    await win.waitForFunction(() => /Tablo panoya kopyalandı/.test(document.body.textContent));
    const tsv = (await ctx.app.evaluate(({ clipboard }) => clipboard.readText())).trim().split('\n');
    assert.ok(tsv.length === 4 && tsv[0].includes('ΔE (kJ/mol)'), tsv[0]);
    await win.click(`${DLG} tr[data-job="${ids.freq}"] .link-btn`);
    await win.waitForSelector(DLG, { state: 'detached' });
    await win.waitForFunction((id) => M3D.calcCtl.currentId() === id, ids.freq);
  });

  it('çalışma alanında seçilen hesaplar tabloda karşılaştırılır', async () => {
    const { win } = ctx;
    await win.evaluate(() => M3D.Workspace.open({ tab: 'calcs' }));
    await win.waitForSelector(`[data-calc="${ids.freq}"]`);
    assert.equal(await win.locator('#wsc-table').isEnabled(), true);
    await win.check(`[data-calc="${ids.freq}"] [data-cact="select"]`);
    await win.check(`[data-calc="${ids.optfreq}"] [data-cact="select"]`);
    await win.click('[data-cbulk="table"]');
    await win.waitForSelector(DLG);
    await tableReady(win);
    assert.deepEqual((await win.$$eval(`${DLG} tbody tr`, (r) => r.map((x) => x.dataset.job))).sort(), [ids.freq, ids.optfreq].sort());
    await win.click(`${DLG} .calc-dlg-tools button:has-text("Kapat")`);
    await win.waitForSelector(DLG, { state: 'detached' });
  });

  it('günlükte arama: sayaç, önceki ve sonraki, vurgu, yenileme, Ctrl+F', async () => {
    const { win } = ctx;
    const dir = await win.evaluate(async (id) => (await window.desktop.qm.get(id)).dir, ids.freq);
    const lines = Array.from({ length: 400 }, (_, i) => (i % 40 === 7 ? `SCF İterasyon ${i}: yakınsadı` : `satır ${i} .............`));
    fs.writeFileSync(path.join(dir, 'log.txt'), `${lines.join('\n')}\n`);
    await win.click('#calc-results [role=tab][data-tab="log"]');
    await win.waitForFunction(() => /satır 399/.test(document.querySelector('.calc-log-text').textContent));
    await win.click('.calc-log-text');
    await win.keyboard.press('Control+f');
    await win.waitForFunction(() => document.activeElement.classList.contains('calc-find-q'), null, { timeout: 5000 });
    await win.fill('.calc-find-q', 'scf iterasyon');
    const count = () => win.textContent('.calc-find-n');
    assert.equal(await count(), '1 / 10');
    const hl = () => win.evaluate(() => { const a = CSS.highlights.get('calc-find'); const n = CSS.highlights.get('calc-find-now'); return { all: a ? a.size : 0, now: n ? [...n][0].toString() : '', line: n ? document.querySelector('.calc-log-text').textContent.slice([...n][0].startOffset).split('\n')[0] : '' }; });
    assert.deepEqual(await hl(), { all: 10, now: 'SCF İterasyon', line: 'SCF İterasyon 7: yakınsadı' });
    await win.press('.calc-find-q', 'Enter');
    await win.press('.calc-find-q', 'Enter');
    assert.equal(await count(), '3 / 10');
    assert.equal((await hl()).line, 'SCF İterasyon 87: yakınsadı');
    const seen = () => win.evaluate(() => { const r = [...CSS.highlights.get('calc-find-now')][0].getBoundingClientRect(); const p = document.querySelector('.calc-log-text').getBoundingClientRect(); return r.top >= p.top && r.bottom <= p.bottom; });
    assert.ok(await seen(), 'eşleşme görünür alana kayar');
    for (let i = 0; i < 3; i++) await win.press('.calc-find-q', 'Shift+Enter');
    assert.equal(await count(), '10 / 10', 'baştan sona döner');
    assert.ok(await seen());
    // Günlük uzayınca sayaç güncellenir, bulunan yer korunur
    fs.appendFileSync(path.join(dir, 'log.txt'), 'SCF iterasyon 400\n');
    await win.click('.calc-log .btn:has-text("Yenile")');
    await win.waitForFunction(() => document.querySelector('.calc-find-n').textContent === '10 / 11');
    await win.fill('.calc-find-q', 'bulunmayan');
    assert.equal(await count(), 'Eşleşme yok');
    assert.equal((await hl()).all, 0);
    assert.ok(await win.locator('.calc-find button').first().isDisabled());
    await win.press('.calc-find-q', 'Escape');
    assert.equal(await count(), '');
  });

  it('grafik: TIFF, EPS ve SVG istenen boyutta', async () => {
    const { win } = ctx;
    await win.evaluate((id) => M3D.calcCtl.open(id), ids.gfn);
    await win.click('#calc-results [role=tab][data-tab="steps"]');
    const canvas = win.locator('#calc-results canvas').first();
    await canvas.waitFor();
    const dlg = win.locator('.plot-dlg');
    const openIt = async () => { await canvas.click({ button: 'right' }); await win.click('.plot-menu [data-plot="image"]'); await dlg.waitFor(); };
    await openIt();
    assert.match(await dlg.locator('[data-img="size"]').innerText(), /^2008 × \d+ piksel, 8,5 × \d,\d cm$/);
    const tif = tiffTags(await saved(ctx, 'g.tif', () => dlg.locator('[data-img-act="save"]').click()));
    await dlg.waitFor({ state: 'detached' });
    assert.deepEqual([tif[256], tif[259], tif[277], tif[282]], [2008, 5, 3, 600], 'en, LZW, RGB, nokta/inç');
    await openIt();
    await dlg.locator('[data-img="format"]').selectOption('eps');
    assert.equal(await dlg.locator('[data-img="dpi"]').isVisible(), false, 'vektörde çözünürlük sorulmaz');
    await dlg.locator('[data-img="height"]').fill('6');
    await dlg.locator('[data-img="gray"]').check();
    assert.match(await dlg.locator('[data-img="size"]').innerText(), /^Vektör çizim: 8,5 × 6,0 cm/);
    const eps = (await saved(ctx, 'g.eps', () => dlg.locator('[data-img-act="save"]').click())).toString('latin1');
    await dlg.waitFor({ state: 'detached' });
    assert.match(eps, /^%!PS-Adobe-3\.0 EPSF-3\.0\n%%BoundingBox: 0 0 241 171\n/);
    assert.ok(/stroke/.test(eps) && !/\n([\d.]+) (?!\1 \1 C)([\d.]+) ([\d.]+) C /.test(eps), 'gri: renk bileşenleri eşit');
    await openIt();
    await dlg.locator('[data-img="format"]').selectOption('svg');
    await dlg.locator('[data-img="width"]').fill('x');
    assert.ok(await dlg.locator('[data-img-act="save"]').isDisabled());
    await dlg.locator('[data-img="width"]').fill('4');
    await dlg.locator('[data-img="height"]').fill('');
    await dlg.locator('[data-img="unit"]').selectOption('in');
    const svg = (await saved(ctx, 'g.svg', () => dlg.locator('[data-img-act="save"]').click())).toString('utf8');
    await dlg.waitFor({ state: 'detached' });
    assert.match(svg, /^<svg [^>]*width="288\.00pt" height="[\d.]+pt" viewBox="0 0 384 \d+"/);
  });

  it('3B sahne: TIFF gri ve saydam, EPS, JPEG; geçersiz boyut kaydedilmez', async () => {
    const { win } = ctx;
    await win.click('[data-view="3d"]');
    await win.click('#btn-export');
    await win.selectOption('#ex-format', 'tiff');
    await win.click('#ex-scale [data-scale="0"]');
    await win.fill('#ex-width', '5');
    await win.fill('#ex-dpi', '400');
    await win.check('#ex-gray');
    await win.check('#ex-transparent');
    assert.match(await win.textContent('#ex-size'), /^787 × \d+ piksel, 5 × [\d,]+ cm$/);
    const tif = tiffTags(await saved(ctx, 'm.tif', () => win.click('#ex-png')));
    assert.deepEqual([tif[256], tif[262], tif[277], tif[282], tif[338]], [787, 1, 2, 400, 2], 'gri ve saydamlık kanalı');
    await win.waitForFunction(() => /^TIFF: 787 × \d+ piksel, 400 nokta\/inç, gri tonlama, şeffaf arka plan\.$/.test(document.querySelector('#ex-status').textContent));
    await win.selectOption('#ex-format', 'eps');
    assert.ok(await win.locator('#ex-transparent').isDisabled(), 'EPS saydamlık taşımaz');
    await win.uncheck('#ex-gray');
    const eps = (await saved(ctx, 'm.eps', () => win.click('#ex-png'))).toString('latin1');
    assert.match(eps, /^%!PS-Adobe-3\.0 EPSF-3\.0\n%%BoundingBox: 0 0 142 \d+\n/);
    assert.match(eps, /\/Width 787 /);
    await win.selectOption('#ex-format', 'jpeg');
    await win.fill('#ex-width', '');
    assert.ok(await win.locator('#ex-png').isDisabled());
    assert.match(await win.textContent('#ex-size'), /geçerli değil/);
    await win.click('#ex-scale [data-scale="1"]');
    assert.equal(await win.locator('#ex-custom').isVisible(), false);
    const jpg = await saved(ctx, 'm.jpg', () => win.click('#ex-png'));
    assert.equal(jpg.readUInt32BE(0), 0xffd8ffe0);
    assert.equal(jpg.toString('latin1', 6, 10), 'JFIF');
    await win.waitForFunction(() => /^JPEG: /.test(document.querySelector('#ex-status').textContent));
    await win.click('#ex-close');
  });

  it('İngilizce: yeni metinler çevrilir', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await idle(win);
    await win.click('#btn-export');
    const ex = await win.innerText('#export-dialog .ex-sec');
    assert.match(ex, /Format[\s\S]*Custom[\s\S]*Greyscale[\s\S]*Transparent background[\s\S]*\d+ × \d+ pixels[\s\S]*Save image/);
    assert.doesNotMatch(ex, /[çğıöşüÇĞİÖŞÜ]/);
    await win.click('#ex-close');
    await win.click('[data-view="calc"]');
    await win.waitForFunction(() => M3D.calcCtl && M3D.calcCtl.jobs().length >= 3, null, { timeout: 15000 });
    await win.click('#calc-table');
    await tableReady(win);
    const t = await win.innerText(DLG);
    assert.match(t, /Results table/);
    assert.match(t, /Method[\s\S]*Job type[\s\S]*Dipole \(D\)/);
    assert.doesNotMatch(t.replace(/Kafein/g, ''), /[çğışÇĞİŞ]/);
    await win.click(`${DLG} .calc-dlg-tools button`);
    await win.evaluate((id) => M3D.calcCtl.open(id), ids.freq);
    await win.click('#calc-results [role=tab][data-tab="log"]');
    assert.equal(await win.getAttribute('.calc-find-q', 'placeholder'), 'Search the log');
  });

  it('konsol hatası yok', () => {
    assert.deepEqual(ctx.errors.filter((e) => !/net::|ERR_INTERNET|Failed to load resource/.test(e)), []);
  });
});
