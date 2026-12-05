'use strict';
/*
 * Kurulum sırasında Mol modellerini indirme penceresi (MolView --mol-kurulum):
 *  - Belge araması + Hafif model iner, doğrulanır, pencere kendiliğinden kapanır (kurulum sürer).
 *  - "Sonra indir": indirme durur, bekleyen liste kalır; MolView açılınca arka planda kaldığı yerden sürer.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { _electron: electron } = require('playwright-core');
const { launch, waitForTitle } = require('./harness');

const ROOT = path.join(__dirname, '..', '..');
const ELECTRON = require(path.join(ROOT, 'node_modules/electron'));
const keep = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-setup-e2e-'));
const files = path.join(keep, 'srv');
fs.mkdirSync(files, { recursive: true });
function fakeGguf(name, size) {
  const b = Buffer.concat([Buffer.from('GGUF'), crypto.randomBytes(size - 4)]);
  fs.writeFileSync(path.join(files, name), b);
  return { size: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') };
}
const MODEL = fakeGguf('hafif.gguf', 3 * 1024 * 1024 + 17);
const EMBED = fakeGguf('arama.gguf', 512 * 1024);

let server;
let base;
let hold = false; // true: yanıtın bir kısmı gönderilip bağlantı sessiz kalır (yavaş bağlantı)
function serve() {
  return new Promise((resolve) => {
    server = http.createServer((req, res) => {
      const f = path.join(files, path.basename(decodeURIComponent(req.url)));
      if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
      const buf = fs.readFileSync(f);
      const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
      const s = m ? Number(m[1]) : 0;
      const e = m && m[2] ? Number(m[2]) : buf.length - 1;
      res.writeHead(m ? 206 : 200, { 'Content-Length': e - s + 1, ...(m ? { 'Content-Range': `bytes ${s}-${e}/${buf.length}` } : {}) });
      if (hold) { res.write(buf.subarray(s, Math.min(e + 1, s + 64 * 1024))); return; }
      res.end(buf.subarray(s, e + 1));
    });
    server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; resolve(); });
  });
}

function startSetup(env) {
  return electron.launch({ executablePath: ELECTRON, args: ['--no-sandbox', ROOT, '--mol-kurulum'], cwd: ROOT, env, timeout: 120000 });
}
const exited = (app) => new Promise((resolve) => { if (app.process().exitCode !== null) resolve(); else app.process().once('exit', resolve); });

describe('Kurulumda Mol modellerini indirme', { timeout: 300000 }, () => {
  let env;
  before(async () => {
    await serve();
    const catalog = path.join(keep, 'catalog.json');
    fs.writeFileSync(catalog, JSON.stringify({
      cokhizli: { url: `${base}/hafif.gguf`, size: MODEL.size, sha256: MODEL.sha256 },
      hafif: { url: `${base}/hafif.gguf`, size: MODEL.size, sha256: MODEL.sha256 },
      arama: { url: `${base}/arama.gguf`, size: EMBED.size, sha256: EMBED.sha256 },
    }));
    env = { ...process.env, MOLVIEW_TEST: '1', MOLVIEW_NO_XL: '1', MOLVIEW_AI_FAKE: '1', MOLVIEW_AI_CATALOG: catalog };
  });
  after(() => { if (server) server.close(); fs.rmSync(keep, { recursive: true, force: true }); });

  it('iki model iner, doğrulanır; pencere kendiliğinden kapanır ve bekleyen liste kalmaz', async () => {
    const userData = path.join(keep, 'u1');
    const models = path.join(keep, 'm1');
    const app = await startSetup({ ...env, MOLVIEW_USER_DATA: userData, MOLVIEW_AI_MODELS_DIR: models });
    const done = exited(app);
    const win = await app.firstWindow();
    await win.waitForFunction(() => document.querySelectorAll('.row').length === 2);
    assert.match(await win.textContent('#rows'), /Belge araması[\s\S]*Çok hızlı model/);
    await win.waitForFunction(() => document.getElementById('title').textContent === 'Mol hazır', null, { timeout: 60000 });
    assert.equal(await win.locator('.row.ok').count(), 2);
    if (process.env.MOLVIEW_SHOTS) await win.screenshot({ path: path.join(process.env.MOLVIEW_SHOTS, 'mol-kurulum.png') });
    await done; // kurulum programı bunu bekler
    assert.equal(fs.readFileSync(path.join(models, 'Qwen3.5-2B-Q4_K_M.gguf')).length, MODEL.size);
    for (const f of fs.readdirSync(models)) assert.ok(!/\.part/.test(f), `yarım dosya kalmadı: ${f}`);
    assert.ok(!fs.existsSync(path.join(userData, 'mol-bekleyen.json')));
  });

  it('"Sonra indir" durdurur; MolView açılınca arka planda kaldığı yerden tamamlanır', async () => {
    const userData = path.join(keep, 'u2');
    const models = path.join(keep, 'm2');
    hold = true;
    const app = await startSetup({ ...env, MOLVIEW_USER_DATA: userData, MOLVIEW_AI_MODELS_DIR: models });
    const done = exited(app);
    const win = await app.firstWindow();
    await win.waitForFunction(() => /%\d+/.test(document.getElementById('rows').textContent), null, { timeout: 30000 });
    // Düğme pencereyi kapatır: tıklama bitmeden sayfa kapanabilir (yarış), bu beklenen durum
    await win.click('#later', { noWaitAfter: true }).catch((err) => { if (!/closed/i.test(err.message)) throw err; });
    await done;
    const pend = JSON.parse(fs.readFileSync(path.join(userData, 'mol-bekleyen.json'), 'utf8'));
    assert.deepEqual(pend.ids.sort(), ['arama', 'cokhizli']);
    assert.ok(fs.readdirSync(models).some((f) => f.endsWith('.part')), 'yarım dosya sonraki sürdürme için kalır');

    hold = false;
    process.env.MOLVIEW_AI_FAKE = '1';
    process.env.MOLVIEW_AI_CATALOG = env.MOLVIEW_AI_CATALOG;
    process.env.MOLVIEW_AI_MODELS_DIR = models;
    process.env.MOLVIEW_AI_RESUME_MS = '300';
    let ctx;
    try {
      ctx = await launch({ userData });
      await waitForTitle(ctx.win, 'Kafein');
      const t0 = Date.now();
      while (fs.existsSync(path.join(userData, 'mol-bekleyen.json'))) {
        assert.ok(Date.now() - t0 < 60000, 'bekleyen indirmeler tamamlanmadı');
        await new Promise((r) => setTimeout(r, 250));
      }
      const left = fs.readdirSync(models);
      assert.equal(left.filter((f) => f.endsWith('.gguf')).length, 2, left.join(', '));
      assert.ok(!left.some((f) => /\.part/.test(f)));
      const info = await ctx.win.evaluate(() => window.desktop.ai.info());
      assert.ok(info.tiers.find((t) => t.id === 'cokhizli').installed && info.embed.installed, 'Mol modelleri kurulu görünür');
    } finally {
      if (ctx) await ctx.app.close();
      for (const k of ['MOLVIEW_AI_FAKE', 'MOLVIEW_AI_CATALOG', 'MOLVIEW_AI_MODELS_DIR', 'MOLVIEW_AI_RESUME_MS']) delete process.env[k];
    }
  });

  it('eski (C:) modeller seçilen klasöre taşınır; "Değiştir…" ile yeni klasöre geçilir', async () => {
    const catalog = require(path.join(ROOT, 'electron/ai/catalog'));
    const file = catalog.TIERS.hafif.file;
    const userData = path.join(keep, 'u3');
    const legacy = path.join(userData, 'models');
    const m3 = path.join(keep, 'm3');
    const m4 = path.join(keep, 'm4');
    fs.mkdirSync(legacy, { recursive: true });
    fs.copyFileSync(path.join(files, 'hafif.gguf'), path.join(legacy, file));
    fs.writeFileSync(path.join(legacy, `${catalog.EMBED.file}.part`), 'yarım');
    fs.writeFileSync(path.join(userData, 'settings.json'), JSON.stringify({ aiModelsDir: m3 }));
    process.env.MOLVIEW_AI_FAKE = '1';
    process.env.MOLVIEW_AI_CATALOG = env.MOLVIEW_AI_CATALOG;
    process.env.MOLVIEW_AI_RESUME_MS = '300';
    const waitFor = async (fn, msg) => {
      const t0 = Date.now();
      while (!fn()) {
        assert.ok(Date.now() - t0 < 60000, msg);
        await new Promise((r) => setTimeout(r, 200));
      }
    };
    let ctx;
    try {
      ctx = await launch({ userData });
      await waitForTitle(ctx.win, 'Kafein');
      await waitFor(() => fs.existsSync(path.join(m3, file)) && !fs.existsSync(path.join(legacy, file)), 'eski model seçilen klasöre taşınmadı');
      assert.equal(fs.statSync(path.join(m3, file)).size, MODEL.size);
      assert.ok(!fs.existsSync(path.join(legacy, `${catalog.EMBED.file}.part`)), 'eski yerdeki yarım indirme silinir');
      let info = await ctx.win.evaluate(() => window.desktop.ai.info());
      assert.equal(path.resolve(info.modelsDir), path.resolve(m3));
      assert.ok(info.tiers.find((t) => t.id === 'hafif').installed);

      await ctx.app.evaluate(({ dialog }, fp) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fp] }); }, m4);
      const r = await ctx.win.evaluate(() => window.desktop.ai.chooseModelsDir());
      assert.equal(path.resolve(r.dir), path.resolve(m4));
      await waitFor(() => fs.existsSync(path.join(m4, file)) && !fs.existsSync(path.join(m3, file)), 'model yeni klasöre taşınmadı');
      info = await ctx.win.evaluate(() => window.desktop.ai.info());
      assert.ok(info.tiers.find((t) => t.id === 'hafif').installed, 'taşındıktan sonra da kurulu');
      assert.equal(JSON.parse(fs.readFileSync(path.join(userData, 'settings.json'), 'utf8')).aiModelsDir, m4);
    } finally {
      if (ctx) await ctx.app.close();
      for (const k of ['MOLVIEW_AI_FAKE', 'MOLVIEW_AI_CATALOG', 'MOLVIEW_AI_RESUME_MS']) delete process.env[k];
    }
  });

  it('kurulum denetimi: model zaten varsa (ör. Hafif) yeniden model indirilmez, yalnızca eksik olan sorulur', async () => {
    const { spawnSync } = require('child_process');
    const userData = path.join(keep, 'u5');
    const models = path.join(keep, 'm5');
    fs.mkdirSync(models, { recursive: true });
    const e4 = { ...env, MOLVIEW_USER_DATA: userData, MOLVIEW_AI_MODELS_DIR: models };
    const check = () => spawnSync(ELECTRON, ['--no-sandbox', ROOT, '--mol-denetle'], { cwd: ROOT, env: e4, timeout: 90000 }).status;
    assert.equal(check(), 3, 'hiçbiri yok: Çok hızlı model + Belge araması');
    fs.copyFileSync(path.join(files, 'hafif.gguf'), path.join(models, 'Qwen3.5-4B-Q4_K_M.gguf'));
    assert.equal(check(), 1, 'Hafif var: yalnızca Belge araması');
    // indirme penceresi de yalnızca eksik olanı indirir
    const app = await startSetup(e4);
    const done = exited(app);
    const win = await app.firstWindow();
    await win.waitForFunction(() => document.getElementById('title').textContent === 'Mol hazır', null, { timeout: 60000 });
    assert.equal(await win.locator('.row').count(), 1);
    assert.match(await win.textContent('#rows'), /Belge araması/);
    await done;
    assert.ok(!fs.existsSync(path.join(models, 'Qwen3.5-2B-Q4_K_M.gguf')), 'Çok hızlı model indirilmedi');
    assert.equal(check(), 0, 'hepsi var: hiçbir şey sorulmaz');
    // hepsi varken indirme penceresi açılmadan çıkar
    const r = spawnSync(ELECTRON, ['--no-sandbox', ROOT, '--mol-kurulum'], { cwd: ROOT, env: e4, timeout: 90000 });
    assert.equal(r.status, 0);
    assert.ok(!fs.existsSync(path.join(userData, 'mol-bekleyen.json')), 'bekleyen indirme kalmadı');
  });
});
