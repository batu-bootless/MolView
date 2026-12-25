'use strict';
/*
 * 3B kurucu ve simetri (uçtan uca):
 *  - Düzenle kipi: boş sahne (metan), hidrojenden fenil bağlama → toluen; geri al / yinele
 *  - İç koordinat kutusu: seçili iki atomun uzaklığı yazılınca değişir
 *  - Öğe değiştirme ile CHFClBr; R/S etiketi; ayna görüntüsü etiketi tersine çevirir
 *  - Bağ derecesi: etan → eten (hidrojenler değerliğe göre)
 *  - Simetri kartı: metan Td, toluen simetrileştirilir; koordinat tablosu (Kartezyen) uygulanır
 *  - Proje kaydet/aç: düzenlenen yapı korunur
 *  - İngilizce arayüzde kart başlıkları çevrilir
 * Seçim, sahnedeki tıklamayla aynı yoldan (görüntüleyicinin pick işlevi) yapılır.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launch, waitForTitle, idle } = require('./harness');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-builder-'));

const formula = (win) => win.evaluate(() => {
  const c = {};
  for (const a of window.M3D.viewer.atoms) { const e = a.elem.charAt(0).toUpperCase() + a.elem.slice(1).toLowerCase(); c[e] = (c[e] || 0) + 1; }
  return Object.keys(c).sort().map((k) => `${k}${c[k]}`).join('');
});
const pick = (win, i) => win.evaluate((k) => window.M3D.viewer.pick(window.M3D.viewer.atoms[k]), i);
const hIndex = (win, nth = 0) => win.evaluate((n) => window.M3D.viewer.atoms.filter((a) => a.elem === 'H').map((a) => a.index)[n], nth);

async function waitFile(file, timeout = 60000) {
  const t0 = Date.now();
  let last = -1;
  while (Date.now() - t0 < timeout) {
    if (fs.existsSync(file)) {
      const size = fs.statSync(file).size;
      if (size > 0 && size === last) return fs.readFileSync(file);
      last = size;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`dosya yazılmadı: ${file}`);
}

describe('3B kurucu ve simetri', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.win.setViewportSize({ width: 1400, height: 1000 });
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('boş sahne metan; hidrojene fenil bağlanır → toluen; geri al / yinele', async () => {
    const { win } = ctx;
    await win.click('#build-card summary');
    await win.click('#build-new');
    await win.waitForFunction(() => window.M3D.viewer.atoms.length === 5);
    assert.equal(await formula(win), 'C1H4');
    assert.equal(await win.getAttribute('#build-toggle', 'aria-pressed'), 'true');
    assert.equal(await win.isVisible('#build-body'), true);
    await pick(win, await hIndex(win, 0));
    await win.waitForFunction(() => /H\d/.test(document.querySelector('#build-sel').textContent));
    await win.selectOption('#build-frag', 'ph');
    await win.click('#build-frag-add');
    await win.waitForFunction(() => window.M3D.viewer.atoms.length === 15);
    assert.equal(await formula(win), 'C7H8');
    await win.click('#build-undo');
    await win.waitForFunction(() => window.M3D.viewer.atoms.length === 5);
    await win.click('#build-redo');
    await win.waitForFunction(() => window.M3D.viewer.atoms.length === 15);
    assert.equal(await win.isDisabled('#build-redo'), true);
  });

  it('iç koordinat: seçili iki atomun uzaklığı yazılan değere getirilir', async () => {
    const { win } = ctx;
    // metil karbonu (0) ile halka karbonu: 0'a bağlı ağır komşu
    const ring = await win.evaluate(() => window.M3D.BuilderUI.currentModel().bonds.filter((b) => b.a === 0 || b.b === 0).map((b) => (b.a === 0 ? b.b : b.a)).find((k) => window.M3D.viewer.atoms[k].elem === 'C'));
    await pick(win, 0);
    await pick(win, ring);
    await win.waitForSelector('#build-ic:not([hidden])');
    assert.match(await win.textContent('#build-ic-label'), /Uzaklık/);
    const before = Number(await win.inputValue('#build-ic-val'));
    assert.ok(before > 1.45 && before < 1.6, `C–C ${before}`);
    await win.fill('#build-ic-val', '1.700');
    await win.click('#build-ic-set');
    await win.waitForFunction((r) => {
      const a = window.M3D.viewer.atoms[0], b = window.M3D.viewer.atoms[r];
      return Math.abs(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) - 1.7) < 1e-3;
    }, ring);
    // Temizle: kuvvet alanı uzaklığı dengeye çeker ve enerjiyi yazar
    await win.click('#build-clean');
    await win.waitForFunction(() => /kcal\/mol/.test(document.querySelector('#build-status').textContent), null, { timeout: 60000 });
    const after = await win.evaluate((r) => { const a = window.M3D.viewer.atoms[0], b = window.M3D.viewer.atoms[r]; return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }, ring);
    assert.ok(after > 1.45 && after < 1.56, `temizlenmiş C–C ${after}`);
    assert.equal(await formula(win), 'C7H8');
  });

  it('simetri kartı: metan Td; toluen simetrileştirilir', async () => {
    const { win } = ctx;
    await win.click('#sym-card summary');
    await win.waitForFunction(() => document.querySelector('#sym-group').textContent !== '—');
    await win.click('#sym-apply');
    await win.waitForFunction(() => /Simetrileştirildi/.test(document.querySelector('#sym-note').textContent));
    await win.click('#build-new');
    await win.waitForFunction(() => window.M3D.viewer.atoms.length === 5);
    await win.waitForFunction(() => document.querySelector('#sym-group').textContent === 'Td');
    assert.match(await win.textContent('#sym-detail'), /24 işlem/);
    assert.match(await win.textContent('#sym-detail'), /σ = 12/);
    // Öğeler 3B'de: 4 C₃ + 3 C₂ (S₄) + 6 σd; tek tek ve hep birlikte açılıp kapanır, yapı değişince kaybolur
    const drawn = () => win.evaluate(() => { const e = M3D.viewer.extras.get('symmetry'); return e ? [e.shapes.length, e.labels.map((l) => l.text).join(' ')] : null; });
    assert.equal(await drawn(), null);
    assert.deepEqual(await win.$$eval('.sym-el label', (l) => l.map((x) => x.textContent)), ['4 C₃', '3 C₂, S₄', '6 σd']);
    await win.click('.sym-el:nth-of-type(2) input');
    assert.deepEqual(await drawn(), [4, 'C₃ C₃ C₃ C₃']);
    await win.click('.sym-el:nth-of-type(4) .sym-chips button:nth-child(2)');
    assert.equal((await drawn())[0], 9, 'düzlem: yüzey ve dört kenar');
    assert.equal(await win.$eval('.sym-el:nth-of-type(4) input', (i) => i.indeterminate), true);
    await win.click('#sym-all');
    assert.equal((await drawn())[0], 4 + 3 + 6 * 5);
    await win.click('#sym-all');
    assert.equal(await drawn(), null);
    await win.click('#sym-all');
    await win.click('#build-undo');
    await win.waitForFunction(() => window.M3D.viewer.atoms.length !== 5);
    assert.equal(await drawn(), null, 'yapı değişince eski öğeler kalmaz');
    await win.click('#build-redo');
    await win.waitForFunction(() => window.M3D.viewer.atoms.length === 5);
  });

  it('öğe değiştirme → CHFClBr; R/S etiketi ayna görüntüsünde tersine döner', async () => {
    const { win } = ctx;
    for (const el of ['F', 'Cl', 'Br']) {
      await pick(win, await hIndex(win, 0));
      await win.click(`#build-elements [data-el="${el}"]`);
      await win.click('#build-setel');
      await win.waitForFunction((e) => window.M3D.viewer.atoms.some((a) => a.elem === e), el);
      // seçimi temizle
      const s = await win.evaluate(() => window.M3D.BuilderUI._sel());
      for (const i of s) await pick(win, i);
    }
    assert.equal(await formula(win), 'Br1C1Cl1F1H1');
    await win.check('#build-stereo');
    await win.waitForFunction(() => (window.M3D.viewer.tags || []).length === 1, null, { timeout: 60000 });
    const t1 = await win.evaluate(() => window.M3D.viewer.tags[0].text);
    assert.ok(t1 === 'R' || t1 === 'S');
    await win.click('#build-mirror');
    await win.waitForFunction((t) => (window.M3D.viewer.tags || []).length === 1 && window.M3D.viewer.tags[0].text !== t, t1, { timeout: 60000 });
    await win.uncheck('#build-stereo');
  });

  it('bağ derecesi: etan → eten; koordinat tablosu uygulanır', async () => {
    const { win } = ctx;
    await win.click('#build-new');
    await win.waitForFunction(() => window.M3D.viewer.atoms.length === 5);
    await pick(win, 0);
    await win.click('#build-elements [data-el="C"]');
    await win.click('#build-add');
    await win.waitForFunction(() => window.M3D.viewer.atoms.length === 8);
    assert.equal(await formula(win), 'C2H6');
    const s = await win.evaluate(() => window.M3D.BuilderUI._sel());
    for (const i of s) await pick(win, i);
    await pick(win, 0);
    await pick(win, await win.evaluate(() => window.M3D.viewer.atoms.findIndex((a, i) => i > 0 && a.elem === 'C')));
    await win.click('#build-bond [data-o="2"]');
    await win.waitForFunction(() => window.M3D.viewer.atoms.length === 6);
    assert.equal(await formula(win), 'C2H4');
    // Kartezyen tablo: ilk atomu 0,5 Å kaydır
    await win.click('#build-tables');
    await win.waitForSelector('#coord-dialog[open]');
    const text = await win.inputValue('#coord-text');
    const lines = text.split('\n');
    const f = lines[0].trim().split(/\s+/);
    lines[0] = `${f[0]} ${(Number(f[1]) + 0.5).toFixed(6)} ${f[2]} ${f[3]}`;
    await win.fill('#coord-text', lines.join('\n'));
    const x0 = await win.evaluate(() => window.M3D.viewer.atoms[0].x);
    await win.click('#coord-apply');
    await win.waitForFunction((x) => Math.abs(window.M3D.viewer.atoms[0].x - x - 0.5) < 1e-3, x0);
    await win.click('[data-ct="conn"]');
    assert.match(await win.inputValue("#coord-text"), /^\s+1\s+\d+\s+2$/m);
    await win.click('#coord-dialog [data-close-dialog]');
  });

  it('proje kaydet/aç: düzenlenen yapı korunur', async () => {
    const { app, win } = ctx;
    const file = path.join(tmp, 'kurucu.molview');
    await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, file);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu', 'save-project'));
    const text = (await waitFile(file)).toString('utf8');
    assert.match(text, /molview-project/);
    // Başka bir yapı açıp projeyi geri yükle
    await win.click('#build-new');
    await win.waitForFunction(() => window.M3D.viewer.atoms.length === 5);
    await win.evaluate((t) => window.M3D.project.open(t, null, 'kurucu.molview'), text);
    await win.waitForFunction(() => window.M3D.viewer.atoms.length === 6);
    assert.equal(await formula(win), 'C2H4');
  });

  it('İngilizce arayüz: kart başlıkları ve düğmeler çevrilir', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await win.selectOption('[name="language"]', 'en');
    await win.click('#settings-save');
    await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 });
    await idle(win);
    await win.waitForTimeout(300);
    if (!(await win.getAttribute('#build-card', 'open') !== null)) await win.click('#build-card summary');
    assert.equal((await win.textContent('#build-card summary')).trim(), 'Edit');
    assert.equal((await win.textContent('#sym-card summary')).trim(), 'Symmetry');
    assert.equal((await win.textContent('#build-toggle')).trim(), 'Turn on edit mode');
    await win.click('#build-toggle');
    assert.equal((await win.textContent('#build-toggle')).trim(), 'Turn off edit mode');
    assert.match(await win.textContent('#build-sel'), /No selection/);
    assert.match(await win.textContent('#build-frag optgroup'), /Methyl/);
  });
});
