'use strict';
/*
 * Serbest enerji ekranı (uçtan uca), uygulamayla gelen örnek ve gerçek dosyalarla:
 *  - örnek açılır, iki koşul hesaplanır, sekmelerin hepsi çizer; yalnız bu ekran görünür, öteki paneller istenince açılır
 *  - yüzeydeki noktaya ve havza satırına basınca o kareler 3B'de açılır; oynatma ve kare çubuğu
 *  - dışa aktarma dosyaları gerçek biçimdedir; kayıt projeye girer ve ayarlar geri yüklenir
 *  - dosya ekleme: yapı eksikse açık ileti, COLVAR + HILLS, şemsiye pencereleri, bozuk dosya
 *  - dinamik sonucundan geçiş (sahte motor), iptal, İngilizce
 *  - kanıt listesinin asistana verilmesi (yerel sahte sunucu): yalnız hesaplanmış sayılar gider
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launch, idle, waitForTitle, waitFile, ROOT } = require('./harness');
const FIX = path.join(ROOT, 'tests/fixtures/fel');
const TR = /[çğıöşüÇĞİÖŞÜ]/;
const free = (win) => win.waitForFunction(() => !M3D.felCtl.busy(), null, { timeout: 60000 });
/** Çizimde beyaz olmayan nokta oranı. */
const ink = (win, sel) => win.evaluate((q) => { const c = document.querySelector(`${q} canvas`); if (!c) return -1; const k = document.createElement('canvas'); k.width = 200; k.height = 150; const g = k.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 200, 150); g.drawImage(c, 0, 0, 200, 150); const d = g.getImageData(0, 0, 200, 150).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 740) n++; return n / 30000; }, sel);

/** Ayar ve sonuç çekmeceleri istenince açılır: gerekli bölüm açık değilse çubuktaki düğmesine basılır. */
const sec = async (win, id) => { if (await win.evaluate(() => M3D.felCtl.state.sec) !== id) await win.click(`#fel-go-${id}`); await win.locator(`#fel-sec-${id}`).waitFor(); };
/** Dış veri düğmeleri katlanmış bölümdedir. */
const files = async (win) => { if (!await win.locator('#fel-umb-open').isVisible()) await win.click('#fel-files > summary'); };
const res = async (win, id) => { if (!await win.evaluate((k) => M3D.felCtl.state.res && M3D.felCtl.state.side === k, id)) await win.click(`#fel-side-${id}`); await win.locator('#fel-right').waitFor(); };

/** Adı verilen molekülün kendiliğinden çözümlemesi bitene kadar bekler. */
const ready = (win, name) => win.waitForFunction((n) => { const r = M3D.felCtl && M3D.felCtl.result(); return r && !M3D.felCtl.busy() && r.name.startsWith(n); }, name, { timeout: 60000 });
const auto = (win) => win.evaluate(() => { const S = M3D.felCtl.state; const r = M3D.felCtl.result(); return { sets: S.sets.length, sampled: S.sets[0].sampled, samples: r.samples, basins: r.basins.length, axes: r.axes.map((a) => a.label) }; });

describe('Serbest enerji ekranı', { timeout: 300000 }, () => {
  let ctx; const logs = []; const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-fel-'));
  before(async () => {
    ctx = await launch({ offline: true, env: { MOLVIEW_QM_FAKE_DRIVER: path.join(__dirname, 'fake-qm.js'), MOLVIEW_QM_FAKE_DELAY: '20' } });
    ctx.win.on('pageerror', (e) => logs.push(e.message)); ctx.win.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
    await waitForTitle(ctx.win, 'Kafein'); await idle(ctx.win); await ctx.win.setViewportSize({ width: 1440, height: 900 });
    await ctx.app.evaluate(({ dialog }, d) => { dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: `${d}/${String(o.defaultPath).split(/[\\/]/).pop()}` }); }, tmp);
  });
  after(async () => { if (ctx) await ctx.app.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

  it('ekran açılınca yalnız 3B sahne ve yüzey sayfası görünür; sahnedeki molekül belge istenmeden çözümlenir', async () => {
    const { win } = ctx; await win.click('.view-switch [data-view="fel"]'); await win.locator('#fel-find').waitFor();
    await win.waitForFunction(() => { const a = document.querySelector('#fel-pane').getBoundingClientRect(); return a.left < 12 && innerWidth - a.right < 12; }, null, { timeout: 8000 });
    const g = await win.evaluate(() => { const b = (q) => document.querySelector(q).getBoundingClientRect(); const p = b('#fel-pane'); return { scene: b('.fel-scene').width / p.width, page: b('#fel-page').width / p.width, left: b('.fel-scene').left - p.left, right: p.right - b('#fel-page').right }; }); assert.ok(g.scene > 0.35 && g.page > 0.5 && g.left < 2 && g.right < 2, JSON.stringify(g));
    await ready(win, 'Kafein'); for (const q of ['#fel-left', '#fel-right']) assert.equal(await win.locator(q).isVisible(), false, `${q} kendiliğinden açık`);
    const q = await auto(win); assert.equal(q.sampled.engine, 'Uygulama içi yalın kuvvet alanı'); assert.equal(q.sampled.T, 300); assert.ok(q.samples >= 4000 && q.basins >= 1, JSON.stringify(q)); assert.equal(q.sampled.rotors, 0, 'kafeinde ağır atom döndüren bağ yok');
    assert.doesNotMatch(await win.innerText('#fel-page'), /ekleyin|dosya(sı)? (seç|gerekli|bekleniyor)/i, 'sayfa belge istemez'); assert.ok(await ink(win, '#fel-plot') > 0.1); await win.waitForFunction(() => document.querySelector('#fel-mol').dataset.shown, null, { timeout: 20000 });
  });

  it('ada göre: molekül bulunur, sahnede açılır, yüzeyi ve parametreleri hazır gelir', async () => {
    const { win } = ctx; await win.fill('#fel-q', 'Aspirin'); await win.click('#fel-q-go'); await ready(win, 'Aspirin'); assert.equal(await win.evaluate(() => document.querySelector('.stage').dataset.view), 'fel', 'serbest enerji ekranında kalır'); await waitForTitle(win, 'Aspirin');
    const q = await auto(win); assert.equal(q.sets, 1, 'önceki molekülün kümesi kalkar'); assert.ok(q.axes.every((a) => /^Burulma/.test(a)), q.axes.join(' / ')); assert.ok(q.sampled.rotors >= 3);
    await res(win, 'params'); const rows = await win.locator('#fel-res tr[data-var]').count(); assert.ok(rows >= 6, `${rows} değişken`); const t = await win.innerText('#fel-res'); for (const k of [/Dönme yarıçapı/, /RMSD/, /Uzaklık/, /Ağır atom\s*13/, /Dönebilen bağ/, /Sıcaklık\s*300 K/, /Kabul edilen dönme hamlesi\s*%\d/, /Tohum\s*1/, /nicel değildir/]) assert.match(t, k);
    const row = win.locator('#fel-res tr[data-var="yaricap"]'); await row.locator('.fel-ax').nth(1).click(); await win.waitForFunction(() => !M3D.felCtl.busy() && M3D.felCtl.result() && M3D.felCtl.result().axes[1].label === 'Dönme yarıçapı', null, { timeout: 30000 }); assert.equal(await row.locator('.fel-ax').nth(1).getAttribute('aria-pressed'), 'true');
    await res(win, 'paths'); assert.match(await win.textContent('#fel-res'), /gerçek zaman değildir/, 'hız verilmez, nedeni yazılır'); await win.click('#fel-res-close');
  });

  it('sahnedeki molekül değişince çözümleme kendiliğinden yenilenir; protein ağ modeliyle örneklenir', async () => {
    const { win } = ctx; await win.click('#doc-tabs .tb-item:first-child .tb-tab'); await ready(win, 'Kafein');
    await win.setInputFiles('#fel-file', path.join(ROOT, 'tests/fixtures/ix-3poz.pdb')); await ready(win, 'ix-3poz'); const q = await auto(win); assert.equal(q.sampled.model, 'ag'); assert.equal(q.sampled.residues, 71); assert.deepEqual(q.axes, ['RMSD', 'Rg']); assert.equal(await win.evaluate(() => document.querySelector('.stage').dataset.view), 'fel');
    await win.waitForFunction(() => document.querySelector('#fel-mol').dataset.shown, null, { timeout: 20000 }); await res(win, 'params'); assert.match(await win.innerText('#fel-res'), /Kalıntı\s*71/); await win.click('#fel-res-close');
  });

  it('çözümlenemeyen yapı nedenini yazar, belge istemez; çözümleme sürerken sayfa molekülün adını yazar', async () => {
    const { win } = ctx; await win.fill('#fel-q', 'Sodyum klorür'); await win.press('#fel-q', 'Enter'); await win.waitForFunction(() => /üç atomdan kısa/.test(document.querySelector('.fel-blank') && document.querySelector('.fel-blank').textContent), null, { timeout: 30000 });
    assert.doesNotMatch(await win.innerText('#fel-page'), /ekleyin/i); assert.equal(await win.evaluate(() => M3D.felCtl.state.sets.length), 0); assert.equal(await win.locator('#fel-retry').count(), 0);
    await win.fill('#fel-q', 'Kolesterol'); await win.press('#fel-q', 'Enter'); await win.waitForFunction(() => { const b = document.querySelector('.fel-blank'); return b && /Kolesterol çözümleniyor/.test(b.textContent); }, null, { timeout: 30000, polling: 30 }); await ready(win, 'Kolesterol'); assert.ok(await win.evaluate(() => !document.querySelector('.fel-blank') || !document.querySelector('.fel-blank').offsetParent));
  });

  it('örnek: iki koşul hesaplanır, havzalar ve geçişler doğru yerde', async () => {
    const { win } = ctx; await sec(win, 'data'); await files(win); await win.click('#fel-example'); await win.waitForFunction(() => M3D.felCtl.state.R && M3D.felCtl.state.R.length === 2 && !M3D.felCtl.busy(), null, { timeout: 60000 }); if (await win.locator('#fel-left').isVisible()) await win.click('#fel-sec-close'); assert.match(await win.textContent('#fel-side-basins'), /3/); await res(win, 'basins'); await win.locator('#fel-res tr[data-basin]').first().waitFor();
    const r = await win.evaluate(() => M3D.felCtl.state.R.map((q) => ({ name: q.name, n: q.samples, b: q.basins.map((z) => ({ at: z.at, dG: z.dG, p: z.population })), tr: q.transitions && q.transitions.events })));
    assert.equal(r.length, 2); assert.equal(r[0].b.length, 3); assert.ok(r[0].n > 3000); assert.ok(r[0].b[0].dG === 0 && r[0].b[1].dG > 0 && r[0].b[2].dG > r[0].b[1].dG, JSON.stringify(r[0].b)); assert.ok(r.every((q) => q.tr > 50)); assert.ok(Math.abs(r[0].b[2].at[0] - 85) < 30 && Math.abs(r[0].b[2].at[1] + 55) < 40, 'C7ax havzası φ≈85, ψ≈−55');
    assert.equal(await win.locator('#fel-res tr[data-basin]').count(), 3); assert.match(await win.textContent('#fel-chips'), /minimum = 0/); assert.ok(await ink(win, '#fel-plot') > 0.1);
    await win.waitForFunction(() => document.querySelector('#fel-mol').dataset.shown, null, { timeout: 20000 });
  });

  it('bütün gösterimler ve sonuç sekmeleri çizer', async () => {
    const { win } = ctx;
    for (const t of ['surface', 'density', 'atlas', 'states', 'kde', 'diff', 'matrix', 'map']) { await win.click(`#fel-tab-${t}`); await free(win); await win.waitForFunction((k) => document.querySelector('#fel-plot').dataset.kind && document.querySelector(`#fel-tab-${k}`).getAttribute('aria-selected') === 'true', t); await win.waitForTimeout(t === 'atlas' || t === 'states' ? 1500 : 250); assert.ok(await ink(win, '#fel-plot') > 0.02, `${t} boş çizildi`); }
    await res(win, 'paths'); assert.ok(await win.locator('#fel-res tr[data-pair]').count() >= 1); await res(win, 'trust'); assert.ok(await win.locator('#fel-res li[data-check]').count() >= 5); assert.match(await win.textContent('#fel-res'), /yakınsamayı kanıtlamaz/);
    await res(win, 'prof'); await win.click('#fel-prof'); await free(win); await win.locator('#fel-res .fel-contact').waitFor({ timeout: 15000 });
    await res(win, 'words'); const w = await win.textContent('#fel-res'); assert.match(w, /Gözlem/); assert.match(w, /Sınır/); assert.doesNotMatch(w, /bağlanma afinitesi(?! )|yakınsamıştır/); await win.locator('#fel-res .fel-link').first().click(); assert.ok(await win.locator('#fel-res .fel-word dl:not([hidden]) dd').count() >= 1, 'kanıt açılır'); await res(win, 'basins');
  });

  it('yüzeydeki noktaya basınca en yakın kareler 3B\'de açılır', async () => {
    const { win } = ctx; await win.click('#fel-tab-map'); await win.waitForTimeout(300);
    const at = await win.evaluate(() => { const f = M3D.felCtl.figure(); const b = f.canvas.getBoundingClientRect(); const p = f.hits()[0].S(...M3D.felCtl.result().basins[2].at); return [b.left + p[0], b.top + p[1]]; });
    await win.mouse.click(...at); await win.waitForFunction(() => M3D.felCtl.state.pick && M3D.felCtl.state.near.length, null, { timeout: 15000 }); const s = await win.evaluate(() => { const S = M3D.felCtl.state; const r = M3D.felCtl.result(); return { basin: S.pick.basin, near: S.near.length, d: Math.hypot(...[0, 1].map((k) => { const d = r.series.cvs[r.use[k]].values[S.near[0].t] - r.basins[2].at[k]; return d - 360 * Math.round(d / 360); })) }; });
    assert.equal(s.basin, 2); assert.ok(s.near >= 5); assert.ok(s.d < 15, `en yakın kare ${s.d}° uzakta`); assert.match(await win.textContent('#fel-pick'), /III havzası/);
    await win.locator('#fel-pick .fel-frame').nth(2).click(); await win.waitForFunction(() => M3D.felCtl.state.t === M3D.felCtl.state.near[2].t); assert.match(await win.textContent('#fel-molinfo'), /kare/i);
    await win.click('#fel-res tr[data-basin="1"]'); await win.waitForFunction(() => /^II havzası/.test(document.querySelector('#fel-molinfo').textContent.trim()));
    const t0 = await win.evaluate(() => M3D.felCtl.state.t); await win.click('#fel-playbtn'); await win.waitForFunction((t) => M3D.felCtl.state.t > t, t0); await win.click('#fel-playbtn'); const t1 = await win.evaluate(() => M3D.felCtl.state.t); await win.waitForTimeout(400); assert.ok(Math.abs(await win.evaluate(() => M3D.felCtl.state.t) - t1) <= 1, 'durdurulunca ilerlemez');
  });

  it('dışa aktarma: dosyalar gerçek biçimde', async () => {
    const { win } = ctx; await win.click('#fel-tab-map'); const save = async (label, name) => { await win.click('#fel-export'); await win.locator('.ctx-menu').getByText(label, { exact: true }).click(); const f = path.join(tmp, name); await waitFile(f); return fs.readFileSync(f); }; const base = await win.evaluate(() => M3D.felCtl.result().name.replace(/[^\p{L}\p{N}]+/gu, '-'));
    const png = await save('PNG görüntüsü (yüksek çözünürlük)', `${base}-map.png`); assert.equal(png.subarray(1, 4).toString(), 'PNG'); assert.ok(png.readUInt32BE(16) > 1500); const svg = (await save('SVG vektör çizimi', `${base}-map.svg`)).toString(); assert.match(svg, /^<svg/); assert.doesNotMatch(svg, /NaN/); assert.match(svg, /kJ\/mol/);
    const pdf = await save('PDF', `${base}-map.pdf`); assert.equal(pdf.subarray(0, 4).toString(), '%PDF'); const csv = (await save('Yüzey (CSV)', `${base}-yuzey.csv`)).toString(); assert.ok(csv.split('\n').length > 1000); await save('Havzalar (CSV)', `${base}-havzalar.csv`); await save('Kare dizisi (CSV)', `${base}-kareler.csv`);
    const js = JSON.parse((await save('Ayarlar ve sonuçlar (JSON)', `${base}.json`)).toString()); assert.match(JSON.stringify(js), /"sha256":"[0-9a-f]{64}"/); const h5 = await save('Bütün ızgaralar (HDF5)', `${base}.h5`); assert.equal(h5.subarray(1, 4).toString(), 'HDF'); const md = (await save('Rapor (Markdown)', `${base}-rapor.md`)).toString(); assert.match(md, /T = 300,00 K/); assert.match(md, new RegExp(`MolView ${require(path.join(ROOT, 'package.json')).version.replace(/\./g, '\\.')}`)); assert.doesNotMatch(md, /-0,00/);
    assert.match((await save('Temsilci yapılar (PDB)', `${base}-temsilciler.pdb`)).toString(), /^MODEL[\s\S]*ATOM/m); const rp = await save('Rapor (PDF)', `${base}-rapor.pdf`); assert.equal(rp.subarray(0, 4).toString(), '%PDF');
    const before0 = new Set(fs.readdirSync(tmp)); await win.click('#fel-export'); await win.locator('.ctx-menu').getByText('Hepsi tek pakette (ZIP)', { exact: true }).click(); let zip = null; for (let i = 0; i < 100 && !zip; i++) { zip = fs.readdirSync(tmp).find((n) => !before0.has(n) && /\.zip$/.test(n)); await win.waitForTimeout(100); } assert.ok(zip); await waitFile(path.join(tmp, zip)); const z = fs.readFileSync(path.join(tmp, zip)); assert.equal(z.subarray(0, 2).toString(), 'PK'); for (const q of ['.json', '.h5', '.svg', '.csv', '.md']) assert.ok(z.includes(Buffer.from(q)), `pakette ${q} yok`);
  });

  it('projeye kayıt ve ayarların geri yüklenmesi; sahneye alma', async () => {
    const { win } = ctx; await win.click('#fel-export'); await win.locator('.ctx-menu').getByText('Projeye kaydet', { exact: true }).click(); await win.waitForFunction(() => (M3D.Extras.get().fels || []).length === 1); const rec = await win.evaluate(() => M3D.Extras.get().fels[0]); assert.equal(rec.cfg.method, 'histogram'); assert.ok(rec.files.some((f) => /^[0-9a-f]{64}$/.test(f.sha256))); assert.equal(rec.sets.length, 2);
    await win.evaluate(() => { M3D.felCtl.state.bins = [20, 20]; }); await win.evaluate((r) => M3D.felCtl.restore(r), rec); assert.deepEqual(await win.evaluate(() => M3D.felCtl.state.bins), [36, 36]); assert.equal(await win.locator('#fel-saved').count(), 1);
    await sec(win, 'data'); assert.ok(await win.locator('#fel-saved').isVisible()); await win.click('#fel-toscene'); await win.waitForFunction(() => document.querySelector('.stage').dataset.view === '3d'); assert.equal(await win.evaluate(() => M3D.viewer ? M3D.viewer.atoms.length % 22 : 0), 0); await win.click('.view-switch [data-view="fel"]');
  });

  it('dosyalar: yapı eksikse açık ileti, sonra açılır; bozuk dosya reddedilir', async () => {
    const { win } = ctx; await win.evaluate(() => { [...document.querySelectorAll('#fel-side .fel-set .fel-x')].forEach((b) => b.click()); }); await win.waitForFunction(() => !M3D.felCtl.state.sets.length, null, { timeout: 10000 });
    await win.setInputFiles('#fel-file', path.join(FIX, 'a.xtc')); await win.waitForFunction(() => /yapı dosyası \(topoloji\) gerekli/.test(document.body.textContent)); await win.setInputFiles('#fel-file', path.join(FIX, 'a.pdb')); await win.waitForFunction(() => M3D.felCtl.state.sets.length === 1 && !M3D.felCtl.busy(), null, { timeout: 20000 }); assert.ok(await win.evaluate(() => M3D.felCtl.state.sets[0].info.ok));
    const bad = path.join(tmp, 'bozuk.xtc'); fs.writeFileSync(bad, Buffer.alloc(4000, 7)); await win.setInputFiles('#fel-file', bad); await win.waitForFunction(() => /XTC|okunamadı|bozuk/i.test([...document.querySelectorAll('.toast, [role=status], [role=alert]')].map((e) => e.textContent).join(' ')), null, { timeout: 15000 }); await free(win); assert.equal(await win.evaluate(() => M3D.felCtl.state.sets.length), 1, 'bozuk dosya veri kümesi olmaz');
  });

  it('COLVAR ve HILLS: tepe toplamı; şemsiye pencereleri: birleştirme ve örtüşme', async () => {
    const { win } = ctx; const D = path.join(FIX, 'sapma'); await win.evaluate(() => document.querySelector('#fel-side .fel-set .fel-x').click()); await win.waitForFunction(() => !M3D.felCtl.state.sets.length);
    await win.setInputFiles('#fel-file', [path.join(D, 'colvar.dat'), path.join(D, 'hills.dat')]); await win.waitForFunction(() => { const s = M3D.felCtl.state.sets[0]; return s && s.info.hills && s.info.table && !M3D.felCtl.busy(); }, null, { timeout: 15000 }); await sec(win, 'method'); await win.selectOption('#fel-method', 'metad'); await win.click('#fel-run'); await win.waitForFunction(() => M3D.felCtl.state.R && M3D.felCtl.state.R[0].method === 'metad' && !M3D.felCtl.busy(), null, { timeout: 20000 });
    assert.equal(await win.evaluate(() => M3D.felCtl.result().basins.length), 3); assert.equal(await win.evaluate(() => M3D.felCtl.state.tab), 'profile'); assert.ok(await ink(win, '#fel-plot') > 0.005);
    await sec(win, 'data'); await files(win); await win.click('#fel-umb-open'); await win.locator('#fel-umb-dialog').waitFor(); assert.equal(await win.locator('#fel-umb-go').isDisabled(), true); const W = fs.readdirSync(D).filter((n) => /^pencere/.test(n)).map((n) => path.join(D, n)); await win.setInputFiles('#fel-umb-files', W.filter((n) => !/-00[0-4]/.test(n))); await win.waitForFunction(() => /eksik/.test(document.querySelector('#fel-umb-dialog').textContent)); await win.setInputFiles('#fel-umb-files', W); await win.waitForFunction(() => !document.querySelector('#fel-umb-go').disabled); await win.click('#fel-umb-go');
    await win.waitForFunction(() => M3D.felCtl.state.sets.some((s) => s.info.windows) && !document.querySelector('#fel-umb-dialog')); await win.click('#fel-run'); await win.waitForFunction(() => M3D.felCtl.state.R && M3D.felCtl.state.R[0].windows && !M3D.felCtl.busy(), null, { timeout: 60000 }); const u = await win.evaluate(() => { const r = M3D.felCtl.result(); return { n: r.basins.length, per: !!r.axes[0].periodic, w: r.windows.overlap.weakest }; }); assert.equal(u.n, 3); assert.ok(u.per, 'dönem dosyadan'); assert.ok(u.w > 0.05); await res(win, 'trust'); assert.match(await win.textContent('#fel-res'), /Pencere dağılımları/); await res(win, 'basins');
  });

  it('yöntem uygunluğu penceresi uygulanmayanları açıkça yazar', async () => {
    const { win } = ctx; await sec(win, 'method'); await win.click('#fel-methods'); const t = await win.textContent('#fel-matrix-dialog'); assert.match(t, /UYGULANMADI/); assert.match(t, /RMSF/); await win.keyboard.press('Escape'); await win.waitForFunction(() => !document.querySelector('#fel-matrix-dialog'));
  });

  it('hesap sürerken durdurulabilir', async () => {
    const { win } = ctx; await win.evaluate(() => M3D.felCtl.example()); await win.evaluate(() => { M3D.felCtl.state.boot = 5000; }); const p = win.evaluate(() => M3D.felCtl.run().then(() => 'bitti', (e) => e.code || e.message)); await win.locator('#fel-cancel').waitFor({ timeout: 5000 }); await win.click('#fel-cancel'); assert.equal(await p, 'E_CANCEL'); await free(win); await win.evaluate(() => { M3D.felCtl.state.boot = 50; }); assert.ok(await win.evaluate(() => M3D.felCtl.run().then((r) => r.length)) >= 1, 'iptalden sonra yeniden hesaplar');
  });

  it('dinamik sonucu tek düğmeyle açılır; yüzeydeki nokta yapıyı gösterir', async () => {
    const { win } = ctx; await win.click('#doc-tabs .tb-item:first-child .tb-tab'); await waitForTitle(win, 'Kafein'); await win.click('[data-view="calc"]'); await win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'calc');
    await win.evaluate(() => M3D.calcCtl.setModel({ method: 'gfn2', jobType: 'md', mdTime: 2000, mdStep: 1, mdBias: null })); await win.selectOption('#calc-bias-kind', 'metad'); let v = await win.evaluate(() => M3D.calcCtl.setModel({})); assert.ok(v.errors.some((e) => /2 atom seçin/.test(e.msg)), JSON.stringify(v.errors)); await win.fill('#calc-bias-atoms0', '1 2'); await win.locator('#calc-bias-atoms0').dispatchEvent('change'); await win.fill('#calc-bias-hi0', '4'); await win.locator('#calc-bias-hi0').dispatchEvent('change'); v = await win.evaluate(() => M3D.calcCtl.setModel({})); assert.deepEqual(v.errors, []);
    const r = await win.evaluate(() => M3D.calcCtl.submit({ force: true })); await win.waitForFunction((i) => M3D.calcCtl.jobs().some((j) => j.id === i && j.status === 'done'), r.id, { timeout: 60000 }); await win.evaluate((i) => M3D.calcCtl.open(i), r.id); await win.click('#calc-results [role=tab][data-tab="path"]'); await win.click('#md-to-fel');
    await win.waitForFunction(() => { const q = M3D.felCtl.result(); return q && q.method === 'metad' && q.series && q.series.frames.length === 21 && !M3D.felCtl.busy(); }, null, { timeout: 30000 }); assert.equal(await win.evaluate(() => document.querySelector('.stage').dataset.view), 'fel'); assert.equal(await win.evaluate(() => M3D.felCtl.result().axes[0].label), 'Uzaklık'); await win.waitForFunction(() => document.querySelector('#fel-mol').dataset.shown);
  });

  it('dosya olmadan: sahnedeki molekül, başka sıcaklıkla karşılaştırma; kaynağı raporda yazar', async () => {
    const { win } = ctx; await win.click('#doc-tabs .tb-item:first-child .tb-tab'); await waitForTitle(win, 'Kafein');
    await win.click('.view-switch [data-view="fel"]'); await win.waitForFunction(() => document.querySelector('.stage').dataset.view === 'fel');
    assert.ok(await win.evaluate(() => M3D.felCtl.state.sets.some((s) => !s.sampled)), 'dış veri kendiliğinden silinmez');
    await win.click('#fel-scene-go'); await ready(win, 'Kafein · 300 K'); assert.ok(await win.evaluate(() => M3D.felCtl.state.sets.every((s) => s.sampled)));
    await sec(win, 'data'); await win.click('#fel-sample-open'); await win.locator('#fel-sample-dialog').waitFor();
    await win.fill('#fel-sample-T', '400'); await win.fill('#fel-sample-n', '400'); await win.waitForTimeout(50);
    assert.match(await win.textContent('#fel-sample-dialog .fel-note.warn'), /nicel değildir/, 'sınır metni diyalogda yazar');
    await win.click('#fel-sample-go'); await win.waitForFunction(() => !M3D.felCtl.busy() && M3D.felCtl.state.R && M3D.felCtl.state.R.length === 2, null, { timeout: 60000 });
    assert.deepEqual(await win.evaluate(() => M3D.felCtl.state.sets.map((s) => s.sampled.T).sort()), [300, 400], 'iki sıcaklık yan yana');
    await win.evaluate(() => { const S = M3D.felCtl.state; const k = S.R.findIndex((r) => r.id === S.sets.find((s) => s.sampled.T === 400).id); S.on = k; });
    const q = await win.evaluate(() => { const r = M3D.felCtl.result(); const s = M3D.felCtl.state.sets.find((x) => x.id === r.id); return { frames: s.info.nFrames, fields: s.info.table.fields, T: s.sampled.T, engine: s.sampled.engine, seed: s.sampled.seed, axes: r.axes.map((a) => a.label), samples: r.samples, basins: r.basins.length, files: (s.info.files || []).map((x) => x.name) }; });
    assert.equal(q.frames, 400);
    assert.equal(q.fields[0], 'time'); assert.match(q.fields[1], /^(burulma|yaricap|uzaklik)/, JSON.stringify(q.fields));
    assert.equal(q.T, 400); assert.equal(q.engine, 'Uygulama içi yalın kuvvet alanı'); assert.equal(q.seed, 1);
    assert.ok(q.axes[0].startsWith('Burulma'), q.axes.join(' / ')); assert.ok(q.samples === 400 && q.basins >= 1, JSON.stringify(q));
    assert.ok(q.files.every((n) => /\.xyz$|^COLVAR$/.test(n)), `diskten dosya okunmadı; kayıtlar bellekte üretildi: ${q.files.join(', ')}`);
    assert.match(await win.textContent('#fel-sec-data'), /yalın kuvvet alanı/, 'veri bölümünde örneklemenin sınırı yazar');
    const md = await win.evaluate(async () => { const rec = await M3D.felCtl.record(); return M3D.FelExport.report(M3D.felCtl.result(), rec, { unit: 'kJ/mol' }).md; });
    assert.match(md, /uygulamada açık molekülden örneklendi/, 'rapor kareleri nereden aldığını söyler');
    assert.match(md, /tohum 1/); assert.match(md, /nicel değildir/);
    const rec = await win.evaluate(() => M3D.felCtl.record().then((r) => r.datasets[0].sampling));
    assert.equal(rec.kind, 'in-app');
    // kayıt da belge istemez: aynı ayarlarla yeniden örneklenir
    const n = await win.evaluate(() => (M3D.Extras.get().fels || []).length); await win.click('#fel-export'); await win.locator('.ctx-menu').getByText('Projeye kaydet', { exact: true }).click(); await win.waitForFunction((k) => (M3D.Extras.get().fels || []).length === k + 1, n); const last = await win.evaluate(() => M3D.Extras.get().fels.at(-1)); assert.deepEqual(last.sampled, { T: 400, seed: 1, frames: 400 }); assert.deepEqual(last.files, []);
    await win.click('#fel-scene-go'); await ready(win, 'Kafein · 300 K'); await sec(win, 'data'); const pick = await win.evaluate((id) => M3D.Extras.get().fels.findIndex((f) => f.id === id), last.id); await win.selectOption('#fel-saved', String(pick)); await ready(win, 'Kafein · 400 K'); assert.deepEqual(await win.evaluate(() => M3D.felCtl.state.sets.map((z) => [z.sampled.T, z.info.nFrames])), [[400, 400]]);
  });

  it('sayfa düzeni: çekmeceler, kenar sürükleme, kenara çekme, bütün alan, kapatıp dönme', async () => {
    const { win } = ctx; await win.evaluate(() => M3D.felCtl.example()); await free(win); const w = (q) => win.evaluate((k) => Math.round(document.querySelector(k).getBoundingClientRect().width), q); const st = (k) => win.evaluate((z) => M3D.felCtl.state[z], k);
    for (const q of ['sec', 'res']) if (await st(q)) await win.click(q === 'sec' ? '#fel-sec-close' : '#fel-res-close'); const plot0 = await w('#fel-plot'); await win.click('#fel-go-cond'); assert.ok(await w('#fel-plot') < plot0 - 200, 'çizim çekmeceye yer açar'); await win.click('#fel-sec-next'); assert.equal(await st('sec'), 'frames'); await win.click('#fel-side-trust'); await win.waitForFunction(() => !M3D.felCtl.state.sec && M3D.felCtl.state.res); assert.ok(await w('#fel-plot') > 330, 'ikisi sığmayınca son açılan kalır'); await win.click('#fel-side-trust'); assert.equal(await st('res'), false); assert.ok(Math.abs(await w('#fel-plot') - plot0) <= 2);
    const edge = async (q, dx) => { const b = await win.locator(q).boundingBox(); await win.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await win.mouse.down(); await win.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2, { steps: 6 }); await win.mouse.up(); }; const p0 = await w('#fel-page'); await edge('.rz-fel-page', -120); assert.ok(Math.abs(await w('#fel-page') - p0 - 120) <= 3); await win.locator('.rz-fel-page').dblclick(); await win.waitForFunction((v) => Math.abs(document.querySelector('#fel-page').getBoundingClientRect().width - v) <= 2, p0);
    // dar alanda yan yana koşullar okunmaz boya inmez: yalnız seçili koşul çizilir ve bu yazılır
    const panels = () => win.evaluate(() => M3D.felCtl.figure().options().panels.length); await win.click('#fel-tab-surface'); await free(win); const wide = await panels(); assert.ok(wide >= 2); await edge('.rz-fel-page', 260); await win.click('#fel-go-cond'); await win.waitForFunction(() => M3D.felCtl.figure().options().panels.length === 1); await win.locator('.fel-tight').waitFor(); await win.click('#fel-sec-close'); await win.locator('.rz-fel-page').dblclick(); await win.waitForFunction((n) => M3D.felCtl.figure().options().panels.length === n, wide); assert.equal(await win.locator('.fel-tight').count(), 0); await win.click('#fel-tab-map');
    await win.click('#fel-max'); assert.ok(await w('#fel-page') > 1380); await win.click('#fel-max'); assert.equal(await w('#fel-page'), p0); await win.click('#fel-min'); assert.ok(await w('.fel-scene') > 1380); assert.ok(await win.locator('#fel-playbtn').isVisible(), 'kenara çekilince kareler oynatılabilir'); await win.click('#fel-tuck'); assert.equal(await w('#fel-page'), p0);
    await win.click('#fel-pin'); await win.locator('.fel-scene').click({ position: { x: 300, y: 400 } }); await win.locator('#fel-tuck').waitFor(); await win.click('#fel-tuck'); await win.click('#fel-pin'); await win.click('#fel-rows'); assert.ok(await ink(win, '#fel-strip') > 0.01); await win.click('#fel-rows'); assert.equal(await win.locator('#fel-strip').isVisible(), false);
    await win.focus('#fel-tab-map'); await win.keyboard.press('ArrowRight'); assert.equal(await st('tab'), 'surface'); assert.equal(await win.evaluate(() => document.activeElement.id), 'fel-tab-surface'); await win.keyboard.press('Home'); await win.click('#fel-v-isolabels'); assert.equal((await st('look')).isolabels, true); await win.click('#fel-v-isolabels'); await win.click('#fel-palette'); await win.locator('.ctx-menu').getByText('Üst sınır…', { exact: true }).click(); await win.fill('#fel-vmax', '20'); await win.keyboard.press('Enter'); await win.waitForFunction(() => M3D.felCtl.state.look.max === 20); await win.fill('#fel-vmax', ''); await win.keyboard.press('Tab'); await win.waitForFunction(() => M3D.felCtl.state.look.max === '' && !document.querySelector('#fel-vmax'));
    await win.click('#fel-help'); await win.locator('#fel-help-dialog').waitFor(); await win.keyboard.press('Escape'); const ids = () => win.evaluate(() => M3D.felCtl.state.R.map((r) => r.id)); const before = await ids(); assert.ok(before.length >= 2); await win.click('#fel-close'); await win.waitForFunction(() => document.querySelector('.stage').dataset.view === '3d'); await win.click('.view-switch [data-view="fel"]'); assert.deepEqual(await ids(), before, 'dönünce sonuç yerinde');
  });

  it('öteki paneller istenince açılır', async () => {
    const { win } = ctx; await win.click('#fel-panels'); await win.locator('.ctx-menu').getByText('Bütün panelleri göster', { exact: true }).click(); await win.waitForFunction(() => document.querySelector('#fel-pane').getBoundingClientRect().left > 100 || innerWidth - document.querySelector('#fel-pane').getBoundingClientRect().right > 100); await win.click('#fel-panels'); await win.locator('.ctx-menu').getByText('Yalnız 3B ve yüzey', { exact: true }).click();
  });

  it('İngilizcede Türkçe metin kalmaz; çalışma boyunca sayfa hatası yok', async () => {
    const { win } = ctx; await win.click('#open-settings'); await win.selectOption('[name="language"]', 'en'); await win.click('#settings-save'); await win.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 30000 }); await idle(win); await win.click('.view-switch [data-view="fel"]');
    await win.evaluate(() => M3D.felCtl.example()); const left = new Set();
    const scan = async () => { for (const t of await win.evaluate((re) => { const R = new RegExp(re); const out = []; const walk = (n) => { if (n.nodeType === 3) { if (R.test(n.data)) out.push(n.data.trim()); return; } if (n.nodeType !== 1 || n.hasAttribute('data-noi18n')) return; for (const a of ['title', 'aria-label', 'placeholder']) if (R.test(n.getAttribute(a) || '')) out.push(`${a}: ${n.getAttribute(a)}`); n.childNodes.forEach(walk); }; for (const q of ['#fel-pane', '#fel-matrix-dialog', '#fel-umb-dialog', '#fel-help-dialog', '.ctx-menu', '#calc-bias']) document.querySelectorAll(q).forEach(walk); return out; }, TR.source)) left.add(t); };
    for (const t of ['basins', 'params', 'paths', 'trust', 'words', 'prof']) { await res(win, t); await win.waitForTimeout(150); await scan(); } for (const t of ['map', 'surface', 'diff', 'profile', 'map']) { await win.click(`#fel-tab-${t}`); await free(win); await win.waitForTimeout(150); await scan(); } for (const t of ['data', 'cv', 'method', 'cond', 'frames', 'adv']) { await sec(win, t); await win.waitForTimeout(120); await scan(); } for (const q of ['#fel-panels', '#fel-views', '#fel-palette']) { await win.click(q); await win.waitForTimeout(100); await scan(); await win.keyboard.press('Escape'); } await win.click('#fel-help'); await win.waitForTimeout(150); await scan(); await win.keyboard.press('Escape'); for (const m of ['weighted', 'metad', 'metadrw', 'wham', 'mbar', 'abf', 'histogram']) { await win.evaluate((k) => { const s = document.querySelector('#fel-method'); s.value = k; s.dispatchEvent(new Event('change', { bubbles: true })); }, m); await win.waitForTimeout(120); await scan(); }
    await sec(win, 'method'); await win.click('#fel-methods'); await win.waitForTimeout(150); await scan(); await win.keyboard.press('Escape'); await win.click('#fel-export'); await win.waitForTimeout(150); await scan(); await win.keyboard.press('Escape'); await sec(win, 'data'); await files(win); await win.waitForTimeout(100); await scan(); await win.click('#fel-umb-open'); await win.waitForTimeout(150); await scan(); await win.keyboard.press('Escape'); await win.click('#fel-sample-open'); await win.waitForTimeout(150); await scan(); for (const t of await win.locator('#fel-sample-dialog').allInnerTexts()) if (TR.test(t)) left.add(t); await win.keyboard.press('Escape');
    await win.click('#fel-scene-run'); await win.waitForTimeout(60); await scan(); await win.waitForFunction(() => M3D.felCtl.result() && !M3D.felCtl.busy() && M3D.felCtl.state.sets.every((q) => q.sampled), null, { timeout: 60000 }); for (const t of ['params', 'basins', 'paths', 'trust', 'words']) { await res(win, t); await win.waitForTimeout(150); await scan(); } await sec(win, 'data'); await win.waitForTimeout(120); await scan();
    const svg = await win.evaluate(() => M3D.felCtl.figure().toSVG()); for (const m of svg.matchAll(/>([^<]*[çğıöşüÇĞİÖŞÜ][^<]*)</g)) left.add(`çizim: ${m[1]}`);
    assert.deepEqual([...left], []); assert.deepEqual(logs, []);
  });
});

describe('Serbest enerji yorumu: asistana devir', { timeout: 200000 }, () => {
  const mock = require('../mock-online'); let ctx; let srv; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-fel-as-'));
  before(async () => { srv = await mock.start({ key: ['nvapi-deneme'] }); process.env.MOLVIEW_AI_ONLINE_URL = srv.url; process.env.MOLVIEW_AI_DEFAULT_KEY = 'nvapi-deneme'; ctx = await launch({ offline: false, userData: dir }); await waitForTitle(ctx.win, 'Kafein'); await idle(ctx.win); });
  after(async () => { if (ctx) await ctx.app.close(); if (srv) await srv.close(); delete process.env.MOLVIEW_AI_ONLINE_URL; delete process.env.MOLVIEW_AI_DEFAULT_KEY; fs.rmSync(dir, { recursive: true, force: true }); });

  it('model seçilmemişse metin bekler; seçilince kanıt listesi gider, dosya adı ve koordinat gitmez', async () => {
    const { win } = ctx; await win.click('.view-switch [data-view="fel"]'); await win.evaluate(() => M3D.felCtl.example()); await win.click('#fel-side-words'); await win.click('#fel-ask');
    await win.waitForSelector('#as-setup:not([hidden]) [data-act="online"]'); assert.match(await win.inputValue('#as-input'), /Veri kümesi: Vakum/); assert.equal(srv.state.requests.length, 0);
    await win.click('#as-setup [data-act="online"]'); await win.waitForSelector('#as-chat:not([hidden])'); await win.waitForFunction(() => document.querySelector('#as-status').dataset.state === 'online'); await win.press('#as-input', 'Enter');
    await win.waitForFunction(() => { const b = [...document.querySelectorAll('#as-msgs .as-msg.bot')].pop(); return b && b.querySelector('.as-msg-actions, .as-error'); }, null, { timeout: 60000 });
    const sent = JSON.stringify(srv.state.requests.at(-1).body); assert.match(sent, /Yalnız bu sayılara dayanarak/); assert.match(sent, /II havzası I havzasından 2,2 kJ\/mol/); assert.match(sent, /Kanıt: /); assert.doesNotMatch(sent, /\.xtc|ATOM  |HETATM/);
  });
});
