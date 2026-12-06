'use strict';
/*
 * Yerel asistan (sahte motorla, model gerektirmez — MOLVIEW_AI_FAKE):
 *   sağ alttaki Mol düğmesi (Ctrl+J) → sağdaki kutunun yerinde pencere → kurulum → yerel sunucudan model indir (boyut + SHA-256) →
 *   bilinmeyen dosyayı içe aktarma reddedilir, desteklenen dosya kabul edilir → sohbet: akış + bağlam →
 *   araçlar (açık yapı, güvenlik verisi, çözelti hesabı) → rapor taslağı onayıyla rapora eklenir →
 *   çalışma alanı belge araması kaynaklarla → durdurma → yeni sohbet → ayarlar.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { launch, waitForTitle, idle } = require('./harness');

const keep = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-ai-e2e-'));
const files = path.join(keep, 'files');
fs.mkdirSync(files);

// Sahte model dosyaları: "GGUF" + rastgele bayt
function fakeGguf(name, size) {
  const b = Buffer.concat([Buffer.from('GGUF'), crypto.randomBytes(size - 4)]);
  fs.writeFileSync(path.join(files, name), b);
  return { size: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') };
}
const MODEL = fakeGguf('hafif.gguf', 3 * 1024 * 1024 + 17);
const EMBED = fakeGguf('arama.gguf', 256 * 1024);
const UNKNOWN = fakeGguf('bilinmeyen.gguf', 64 * 1024);

// Kaldığı yerden sürdürmeyi (Range) destekleyen küçük dosya sunucusu
let server;
let base;
function serve() {
  return new Promise((resolve) => {
    server = http.createServer((req, res) => {
      const f = path.join(files, path.basename(decodeURIComponent(req.url)));
      if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
      const st = fs.statSync(f);
      const m = /bytes=(\d+)-/.exec(req.headers.range || '');
      if (m) {
        const start = Number(m[1]);
        res.writeHead(206, { 'Content-Length': st.size - start, 'Content-Range': `bytes ${start}-${st.size - 1}/${st.size}`, 'Accept-Ranges': 'bytes' });
        fs.createReadStream(f, { start }).pipe(res);
      } else {
        res.writeHead(200, { 'Content-Length': st.size, 'Accept-Ranges': 'bytes' });
        fs.createReadStream(f).pipe(res);
      }
    });
    server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; resolve(); });
  });
}

const ask = async (win, text) => {
  const before = await win.evaluate(() => document.querySelectorAll('#as-msgs .as-msg.bot').length);
  await win.fill('#as-input', text);
  await win.press('#as-input', 'Enter');
  await win.waitForFunction((n) => {
    const bots = document.querySelectorAll('#as-msgs .as-msg.bot');
    return bots.length > n && bots[bots.length - 1].querySelector('.as-msg-actions, .as-note, .as-error');
  }, before, { timeout: 60000 });
  return win.evaluate(() => { const b = [...document.querySelectorAll('#as-msgs .as-msg.bot')].pop(); return b.querySelector('.as-text').textContent; });
};
async function waitToast(win, re, timeout = 30000) {
  await win.waitForFunction((r) => new RegExp(r).test(document.querySelector('#toast').textContent), re.source, { timeout });
}
const shot = async (win, name) => { if (process.env.MOLVIEW_SHOTS) await win.screenshot({ path: path.join(process.env.MOLVIEW_SHOTS, `${name}.png`) }); };

describe('Yerel asistan', { timeout: 600000 }, () => {
  let ctx;
  const userData = path.join(keep, 'user');
  before(async () => {
    await serve();
    const catalog = path.join(keep, 'catalog.json');
    fs.writeFileSync(catalog, JSON.stringify({
      hafif: { url: `${base}/hafif.gguf`, size: MODEL.size, sha256: MODEL.sha256 },
      arama: { url: `${base}/arama.gguf`, size: EMBED.size, sha256: EMBED.sha256 },
    }));
    process.env.MOLVIEW_AI_FAKE = '1';
    process.env.MOLVIEW_AI_CATALOG = catalog;
    fs.mkdirSync(userData, { recursive: true });
    ctx = await launch({ offline: false, userData });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    if (server) server.close();
    delete process.env.MOLVIEW_AI_FAKE;
    delete process.env.MOLVIEW_AI_CATALOG;
    fs.rmSync(keep, { recursive: true, force: true });
  });

  it('sağ altta uygulama logolu "Mol" düğmesi; pencere sağdaki kutunun yerinde, aynı boyut ve tarzda açılır', async () => {
    const { win } = ctx;
    await win.waitForSelector('#agent-fab:not([hidden])');
    assert.equal((await win.textContent('#agent-fab')).trim(), 'Mol');
    assert.equal(await win.locator('#agent-fab svg.mol-logo').count(), 1, 'simge uygulama logosu');
    assert.ok(await win.evaluate(() => document.querySelector('#assistant').hidden));
    const infoW = await win.evaluate(() => Math.round(document.querySelector('#info').getBoundingClientRect().width));
    await win.click('#agent-fab');
    await win.waitForSelector('#assistant:not([hidden]) #as-setup:not([hidden]) .as-tier');
    assert.equal(await win.textContent('#assistant .as-title h2'), 'Mol');
    assert.ok(await win.evaluate(() => document.querySelector('#agent-fab').hidden), 'pencere açıkken düğme gizlenir');
    const g = await win.evaluate(() => {
      const a = document.querySelector('#assistant');
      const host = a.parentElement;
      const r = a.getBoundingClientRect();
      const h = host.getBoundingClientRect();
      const cs = getComputedStyle(a);
      return { inRight: host.classList.contains('panel-right'), w: Math.round(r.width), hostW: host.clientWidth, dt: Math.round(r.top - h.top), db: Math.round(h.bottom - r.bottom),
        infoShown: getComputedStyle(document.querySelector('#info')).display !== 'none', radius: cs.borderRadius, cardRadius: getComputedStyle(document.documentElement).getPropertyValue('--radius').trim() };
    });
    assert.ok(g.inRight, 'pencere sağ kutunun içinde');
    assert.equal(g.w, g.hostW, 'sağ kutunun tam genişliği');
    assert.ok(Math.abs(g.w - infoW) <= 12, `kartlarla aynı genişlik (kaydırma çubuğu payı hariç: ${g.w} / ${infoW})`);
    assert.ok(Math.abs(g.dt) <= 1 && Math.abs(g.db) <= 1, `sağ kutuyu boydan boya doldurur (${g.dt}, ${g.db})`);
    assert.equal(g.infoShown, false, 'açıkken diğer kartlar gizlenir');
    assert.equal(g.radius, g.cardRadius, 'kartlarla aynı köşe');
    const tiers = await win.locator('#as-setup .as-tier[data-tier]').count();
    assert.equal(tiers, 4);
    assert.equal(await win.locator('#as-setup .as-badge:text-is("Önerilen")').count(), 1);
    await shot(win, 'kurulum');
  });

  it('model yerel sunucudan indirilir ve doğrulanır', async () => {
    const { win } = ctx;
    await win.click('[data-tier="hafif"] [data-act="download"]');
    await win.waitForSelector('[data-tier="hafif"] .as-ok', { timeout: 60000 });
    const f = path.join(userData, 'models', 'Qwen3.5-4B-Q4_K_M.gguf');
    assert.equal(fs.statSync(f).size, MODEL.size);
    assert.ok(!fs.existsSync(`${f}.part`));
  });

  it('içe aktarma: bilinmeyen model reddedilir, desteklenen dosya kabul edilir', async () => {
    const { app, win } = ctx;
    const pick = (p) => app.evaluate(({ dialog }, fp) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fp] }); }, p);
    await pick(path.join(files, 'bilinmeyen.gguf'));
    await win.click('#as-setup [data-act="import"]');
    await waitToast(win, /desteklenen modellerden biri değil/);
    assert.equal(fs.readdirSync(path.join(userData, 'models')).filter((n) => n.startsWith('.import')).length, 0, 'geçici kopya silinir');
    await pick(path.join(files, 'arama.gguf'));
    await win.click('#as-setup [data-act="import"]');
    await win.waitForSelector('.as-embed .as-ok', { timeout: 30000 });
    assert.equal(fs.statSync(path.join(userData, 'models', 'Qwen3-Embedding-0.6B-Q8_0.gguf')).size, EMBED.size);
  });

  it('sohbet: yanıt akar, bağlam (açık yapı) iletiye eklenir, durum Hazır olur', async () => {
    const { win } = ctx;
    await win.click('#as-setup [data-act="go"]');
    await win.waitForSelector('#as-chat:not([hidden]) .as-sug');
    await win.waitForFunction(() => document.querySelector('#as-status').dataset.state === 'ready', null, { timeout: 30000 });
    const t = await ask(win, 'merhaba asistan');
    assert.match(t, /Yanıt: \[Bağlam: .*açık yapı: Kafein.*\]\s*merhaba asistan/s);
    await shot(win, 'sohbet');
  });

  it('araçlar: açık yapı, güvenlik verisi ve çözelti hesabı uygulama verisinden gelir', async () => {
    const { win } = ctx;
    let t = await ask(win, '/arac acik_yapi {}');
    assert.match(t, /Kafein/);
    assert.match(t, /C8H10N4O2/);
    assert.ok(await win.locator('#as-msgs .as-msg.bot:last-child .as-chip.ok').count() >= 1, 'araç çipi tamamlandı');
    t = await ask(win, '/arac guvenlik_bilgisi {"sorgu":""}');
    assert.match(t, /H302/);
    t = await ask(win, '/arac cozelti_hazirla {"madde":"","derisim_M":0.1,"hacim_mL":100}');
    assert.match(t, /"gereken_kutle_g":1\.94/);
    t = await ask(win, '/arac seyreltme {"stok_derisim":10,"hedef_derisim":1,"hedef_hacim_mL":100}');
    assert.match(t, /"stok_hacmi_mL":10/);
    t = await ask(win, '/arac yok_boyle {}');
    assert.match(t, /Bilinmeyen araç/);
  });

  it('rapor taslağı onayla rapora eklenir', async () => {
    const { win } = ctx;
    await ask(win, '/taslak ## Değerlendirme\n- Madde yutulursa zararlıdır.');
    await win.waitForSelector('#as-msgs .as-draft .as-draft-body h3');
    await win.click('#as-msgs .as-draft [data-draft="insert"]');
    await win.waitForFunction(() => /Madde yutulursa zararlıdır/.test(document.querySelector('#rp-editor')?.textContent || ''), null, { timeout: 30000 });
    await waitToast(win, /rapora eklendi/);
    // Agent penceresi açık kalır
    assert.ok(await win.evaluate(() => !document.querySelector('#assistant').hidden));
  });

  it('çalışma alanı belge araması kaynaklarla döner', async () => {
    const { win } = ctx;
    await win.evaluate(async () => {
      const p = M3D.project.serialize();
      p.name = 'Stabilite çalışması';
      p.reports = [{ id: 'r1', name: 'Stabilite raporu', html: '<h1>Uzun süreli stabilite</h1><p>Numune 40 °C sıcaklıkta altı ay boyunca kararlı kaldı; bozunma ürünü saptanmadı.</p>' }];
      await window.desktop.workspace.save({ name: p.name, text: JSON.stringify(p) });
    });
    const t = await ask(win, '/arac calisma_alani_ara {"sorgu":"numune kararlılık bozunma"}');
    assert.match(t, /Stabilite çalışması/);
    assert.match(t, /bozunma/);
    await win.waitForSelector('#as-msgs .as-msg.bot:last-child .as-sources li .as-src');
    const src = await win.textContent('#as-msgs .as-msg.bot:last-child .as-sources');
    assert.match(src, /Stabilite çalışması/);
    assert.match(src, /Uzun süreli stabilite/);
    await shot(win, 'kaynaklar');
  });

  it('uzun yanıt durdurulabilir; yeni sohbet geçmişi temizler', async () => {
    const { win } = ctx;
    await win.fill('#as-input', '/yavas');
    await win.press('#as-input', 'Enter');
    await win.waitForFunction(() => document.querySelector('#as-send').dataset.state === 'busy');
    assert.equal(await win.getAttribute('#as-send', 'aria-label'), 'Durdur');
    await win.waitForTimeout(300);
    await win.click('#as-send');
    await win.waitForFunction(() => /Yanıt durduruldu/.test([...document.querySelectorAll('#as-msgs .as-msg.bot')].pop().textContent), null, { timeout: 15000 });
    assert.equal(await win.getAttribute('#as-send', 'aria-label'), 'Gönder');
    assert.equal(await win.getAttribute('#as-send', 'data-state'), 'idle');
    await win.click('#as-new');
    assert.equal(await win.locator('#as-msgs .as-msg').count(), 0);
    await win.waitForSelector('#as-msgs .as-empty .as-hello');
    await shot(win, 'karsilama');
    const t = await ask(win, '/tur');
    assert.match(t, /Tur: 1/);
  });

  it('sohbet geçmişi: kaydedilir, aranır, açılıp sürdürülür; yeniden yanıtla, düzenle, dışa aktar, sil', async () => {
    const { win, app } = ctx;
    const idleNow = () => win.waitForFunction(() => document.querySelector('#as-send').dataset.state === 'idle'
      && [...document.querySelectorAll('#as-msgs .as-msg.bot')].pop().querySelector('.as-msg-actions'), null, { timeout: 30000 });
    const lastBot = () => win.evaluate(() => [...document.querySelectorAll('#as-msgs .as-msg.bot')].pop().querySelector('.as-text').textContent);
    // Önceki testin sohbeti ("/tur" → Tur: 1) sürüyor: ikinci tur
    assert.match(await ask(win, '/tur'), /Tur: 2/);
    assert.match(await win.textContent('#as-msgs .as-msg.bot:last-child .as-time'), /\d+,\d sn/);

    await win.click('#as-history-btn');
    await win.waitForSelector('#as-history:not([hidden]) .as-hist-item');
    const titles = await win.$$eval('.as-hist-item .as-hist-title', (n) => n.map((x) => x.textContent));
    assert.ok(titles.length >= 2, titles.join(' | '));
    assert.equal(titles[0], '/tur', 'en yeni sohbet üstte');
    assert.ok(await win.isVisible('.as-hist-item.current'), 'etkin sohbet işaretli');
    await shot(win, 'gecmis');

    // Arama
    await win.fill('#as-hist-q', 'merhaba asistan');
    await win.waitForFunction(() => document.querySelectorAll('.as-hist-item').length === 1);
    assert.match(await win.textContent('.as-hist-item .as-hist-title'), /merhaba asistan/);

    // Eski sohbeti aç: iletiler geri gelir
    await win.click('.as-hist-item [data-hist="open"]');
    await win.waitForSelector('#as-chat:not([hidden])');
    assert.match(await win.textContent('#as-msgs .as-msg.user'), /merhaba asistan/);
    assert.ok(await win.locator('#as-msgs .as-msg.bot').count() >= 2);

    // "/tur" sohbetine dön ve sürdür: motor geçmişi arayüzden eşitlenir (2 tur + 1)
    await win.click('#as-history-btn');
    await win.fill('#as-hist-q', '');
    await win.waitForFunction(() => document.querySelectorAll('.as-hist-item').length >= 2);
    await win.click('.as-hist-item:first-child [data-hist="open"]');
    await win.waitForSelector('#as-chat:not([hidden])');
    assert.equal(await win.locator('#as-msgs .as-msg.bot').count(), 2);
    assert.match(await ask(win, '/tur'), /Tur: 3/);

    // Yeniden yanıtla: son yanıt yenilenir, ileti sayısı değişmez
    const n = await win.locator('#as-msgs .as-msg').count();
    await win.hover('#as-msgs .as-msg.bot:last-child');
    await win.click('#as-msgs .as-msg.bot:last-child .as-regen');
    await idleNow();
    assert.equal(await win.locator('#as-msgs .as-msg').count(), n);
    assert.match(await lastBot(), /Tur: 3/);
    assert.equal(await win.locator('.as-regen:not([hidden])').count(), 1, 'yalnız son yanıtta');

    // Düzenle: son soru giriş kutusuna gelir, çift sohbetten çıkar
    await win.hover('#as-msgs .as-msg.user >> nth=-1');
    await win.click('#as-msgs .as-msg.user >> nth=-1 >> .as-edit');
    assert.equal(await win.inputValue('#as-input'), '/tur');
    assert.equal(await win.locator('#as-msgs .as-msg').count(), n - 2);
    await win.fill('#as-input', '');

    // Dışa aktar
    const out = path.join(keep, 'sohbet.md');
    await app.evaluate(({ dialog }, fp) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: fp }); }, out);
    await win.click('#as-history-btn');
    await win.waitForSelector('#as-history:not([hidden]) .as-hist-item');
    await win.click('.as-hist-item:first-child [data-hist="export"]');
    await waitToast(win, /Sohbet kaydedildi/);
    const md = fs.readFileSync(out, 'utf8');
    assert.match(md, /^# \/tur/);
    assert.match(md, /\*\*Siz:\*\* \/tur/);
    assert.match(md, /\*\*Mol:\*\* Tur: 2/);

    // Sil (iki tıkla)
    const before = await win.locator('.as-hist-item').count();
    await win.click('.as-hist-item:last-child [data-hist="delete"]');
    await win.click('.as-hist-item:last-child [data-hist="delete"]');
    await win.waitForFunction((b) => document.querySelectorAll('.as-hist-item').length === b - 1, before);
    assert.equal(fs.readdirSync(path.join(userData, 'mol-sohbetler')).filter((f) => f.endsWith('.json')).length, before - 1);
    await win.click('#as-history-btn');
    await win.waitForSelector('#as-chat:not([hidden])');
  });

  it('Mol.draft: metni sohbet kutusuna yazar, göndermez', async () => {
    const { win } = ctx;
    const n = await win.locator('#as-msgs .as-msg').count();
    assert.equal(await win.evaluate(() => window.M3D.Mol.draft('Şu iş için adım adım protokol yaz: ')), true);
    assert.equal(await win.inputValue('#as-input'), 'Şu iş için adım adım protokol yaz: ');
    assert.equal(await win.evaluate(() => document.activeElement && document.activeElement.id), 'as-input');
    assert.equal(await win.locator('#as-msgs .as-msg').count(), n);
    await win.fill('#as-input', '');
  });

  it('ayarlar: seviye seçimi kaydedilir; Ctrl+J pencereyi kapatır, düğme geri gelir', async () => {
    const { win } = ctx;
    await win.click('#as-settings');
    await win.waitForSelector('#as-settings-view:not([hidden]) #as-tier');
    assert.ok(await win.isDisabled('#as-tier option[value="guclu"]'), 'kurulu olmayan seviye seçilemez');
    await win.selectOption('#as-tier', 'hafif');
    await win.waitForFunction(async () => (await window.desktop.getSettings()).aiTier === 'hafif');
    await win.click('#as-settings-done');
    await win.waitForSelector('#as-chat:not([hidden])');
    await win.click('#as-msgs');
    await win.keyboard.press('Control+j');
    await win.waitForFunction(() => document.querySelector('#assistant').hidden && !document.querySelector('#agent-fab').hidden);
    assert.ok(await win.evaluate(() => getComputedStyle(document.querySelector('#info')).display !== 'none'), 'kapanınca kartlar geri gelir');
    await win.keyboard.press('Control+j');
    await win.waitForSelector('#assistant:not([hidden]) #as-chat:not([hidden])');
    await win.click('#as-close');
    await win.waitForFunction(() => document.querySelector('#assistant').hidden);
    assert.deepEqual(ctx.errors, []);
  });
});
