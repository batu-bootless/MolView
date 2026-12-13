'use strict';
/*
 * Yerel yapay zekâ (Agent) çekirdeği: seviye önerisi, indirme (sürdürme + doğrulama), içe aktarma,
 * belge dizini (Türkçe katlama, BM25 + anlamsal birleşim, önbellek), araç tanımları.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');

const catalog = require('../../electron/ai/catalog');
const { download, downloadWithRetry, importFile, isGguf } = require('../../electron/ai/download');
const { DocIndex, tokenize, fold, htmlSections, splitText, projectChunks, cosine } = require('../../electron/ai/docindex');
const { TOOLS, MAIN_TOOLS, LITE, toolsFor, userMessage, SYSTEM } = require('../../electron/ai/prompt');

const GB = catalog.GB;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-ai-unit-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe('model kataloğu', () => {
  it('her modelin dosya adı, boyutu ve SHA-256 özeti vardır', () => {
    for (const m of catalog.ALL) {
      assert.match(m.file, /\.gguf$/i, m.id);
      assert.ok(m.size > 100 * 1024 * 1024, m.id);
      assert.match(m.sha256, /^[0-9a-f]{64}$/, m.id);
      assert.match(m.url, /^https:\/\//, m.id);
    }
    assert.equal(new Set(catalog.ALL.map((m) => m.sha256)).size, catalog.ALL.length);
    assert.equal(catalog.byFile(catalog.TIERS.hafif.file.toUpperCase()).id, 'hafif');
    assert.equal(catalog.bySha(catalog.EMBED.sha256.toUpperCase()).id, 'arama');
    assert.equal(catalog.bySha('0'.repeat(64)), null);
  });

  it('donanıma göre seviye önerir (öncelik hız: ekran kartı yoksa Çok hızlı)', () => {
    assert.equal(catalog.TIER_ORDER[0], 'cokhizli');
    assert.equal(catalog.recommend({ totalRam: 8 * GB }), 'cokhizli');
    assert.equal(catalog.recommend({ totalRam: 15.7 * GB }), 'cokhizli', 'yalnız işlemci: en hızlı model');
    assert.equal(catalog.recommend({ totalRam: 64 * GB }), 'cokhizli');
    assert.equal(catalog.recommend({ totalRam: 8 * GB, gpu: 'vulkan', vram: 4 * GB }), 'hafif');
    assert.equal(catalog.recommend({ totalRam: 8 * GB, gpu: 'vulkan', vram: 8 * GB }), 'dengeli');
    assert.equal(catalog.recommend({ totalRam: 8 * GB, gpu: false, vram: 24 * GB }), 'cokhizli', 'hızlandırma yoksa ekran belleği sayılmaz');
    assert.equal(catalog.recommend({ totalRam: 32 * GB, gpu: 'cuda', vram: 12 * GB }), 'guclu');
    assert.equal(catalog.recommend({ totalRam: 16 * GB, gpu: 'cuda', vram: 24 * GB }), 'guclu');
    assert.equal(catalog.recommend({}), 'cokhizli');
  });

  it('sığma denetimi', () => {
    assert.equal(catalog.fits('hafif', { totalRam: 8 * GB }), true);
    assert.equal(catalog.fits('cokhizli', { totalRam: 6 * GB }), true);
    assert.equal(catalog.fits('guclu', { totalRam: 16 * GB }), false);
    assert.equal(catalog.fits('guclu', { totalRam: 32 * GB }), true);
    assert.equal(catalog.fits('yok', { totalRam: 64 * GB }), false);
  });
});

describe('indirme ve içe aktarma', () => {
  let server;
  let base;
  let ignoreRange = false;
  let stallFirst = 0; // >0: bu kadar bağlantı yarıda takılır (veri kesilir, bağlantı açık kalır)
  const files = path.join(tmp, 'srv');
  const blob = Buffer.concat([Buffer.from('GGUF'), crypto.randomBytes(600 * 1024)]);
  const sha = crypto.createHash('sha256').update(blob).digest('hex');
  before(async () => {
    fs.mkdirSync(files, { recursive: true });
    fs.writeFileSync(path.join(files, 'm.gguf'), blob);
    await new Promise((resolve) => {
      server = http.createServer((req, res) => {
        const f = path.join(files, path.basename(req.url));
        if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
        const buf = fs.readFileSync(f);
        const m = /bytes=(\d+)-/.exec(req.headers.range || '');
        if (stallFirst > 0) {
          stallFirst--;
          const s = m ? Number(m[1]) : 0;
          res.writeHead(m ? 206 : 200, { 'Content-Length': buf.length - s, ...(m ? { 'Content-Range': `bytes ${s}-${buf.length - 1}/${buf.length}` } : {}) });
          res.write(buf.subarray(s, s + 150 * 1024)); // biraz veri, sonra sessizlik
          req.socket.setTimeout(0);
          return;
        }
        if (m && !ignoreRange) {
          const s = Number(m[1]);
          res.writeHead(206, { 'Content-Length': buf.length - s, 'Content-Range': `bytes ${s}-${buf.length - 1}/${buf.length}` });
          res.end(buf.subarray(s));
        } else {
          res.writeHead(200, { 'Content-Length': buf.length });
          res.end(buf);
        }
      });
      server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; resolve(); });
    });
  });
  after(() => server && server.close());

  it('indirir, boyut ve özeti doğrular, .part dosyasını yeniden adlandırır', async () => {
    const dest = path.join(tmp, 'd1', 'm.gguf');
    const phases = new Set();
    await download(`${base}/m.gguf`, dest, { size: blob.length, sha256: sha, onProgress: (p) => phases.add(p.phase) });
    assert.ok(fs.readFileSync(dest).equals(blob));
    assert.ok(!fs.existsSync(`${dest}.part`));
    assert.ok(phases.has('done'));
  });

  it('yarım kalan indirmeyi kaldığı yerden sürdürür', async () => {
    const dest = path.join(tmp, 'd2', 'm.gguf');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(`${dest}.part`, blob.subarray(0, 200 * 1024));
    let ranged = null;
    const spy = (url, opt) => { ranged = opt.headers.Range || null; return fetch(url, opt); };
    await download(`${base}/m.gguf`, dest, { size: blob.length, sha256: sha, fetch: spy });
    assert.equal(ranged, `bytes=${200 * 1024}-`);
    assert.ok(fs.readFileSync(dest).equals(blob));
  });

  it('sunucu sürdürmeyi desteklemezse baştan indirir', async () => {
    const dest = path.join(tmp, 'd3', 'm.gguf');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(`${dest}.part`, blob.subarray(0, 100 * 1024));
    ignoreRange = true;
    try {
      await download(`${base}/m.gguf`, dest, { size: blob.length, sha256: sha });
    } finally { ignoreRange = false; }
    assert.ok(fs.readFileSync(dest).equals(blob));
  });

  it('özet uyuşmazsa hata verir ve yarım dosyayı siler', async () => {
    const dest = path.join(tmp, 'd4', 'm.gguf');
    await assert.rejects(download(`${base}/m.gguf`, dest, { size: blob.length, sha256: 'f'.repeat(64) }));
    assert.ok(!fs.existsSync(dest));
    assert.ok(!fs.existsSync(`${dest}.part`));
  });

  it('boyut uyuşmazsa hata verir', async () => {
    const dest = path.join(tmp, 'd5', 'm.gguf');
    await assert.rejects(download(`${base}/m.gguf`, dest, { size: blob.length + 10, sha256: sha }));
    assert.ok(!fs.existsSync(dest));
  });

  it('iptal edilen indirme AbortError ile biter', async () => {
    const dest = path.join(tmp, 'd6', 'm.gguf');
    const ac = new AbortController();
    ac.abort();
    await assert.rejects(download(`${base}/m.gguf`, dest, { size: blob.length, sha256: sha, signal: ac.signal }), (e) => e.name === 'AbortError');
    assert.ok(!fs.existsSync(dest));
  });

  it('bağlantı takılırsa bekçi keser; kaldığı yerden yeniden denenip tamamlanır', async () => {
    const dest = path.join(tmp, 'd7', 'm.gguf');
    stallFirst = 2;
    const retries = [];
    const ranges = [];
    const spy = (url, opt) => { ranges.push(opt.headers.Range || 'yok'); return fetch(url, opt); };
    await downloadWithRetry(`${base}/m.gguf`, dest, {
      size: blob.length, sha256: sha, fetch: spy, stallMs: 400, backoff: [0.05, 0.05, 0.05],
      onProgress: (p) => { if (p.phase === 'retry') retries.push(p.attempt); },
    });
    assert.deepEqual(retries, [1, 1], 'her denemede ilerleme olduğu için sayaç baştan başlar (8 kopuşta pes etmez)');
    assert.equal(ranges[0], 'yok');
    assert.match(ranges[1], /^bytes=\d+-$/, 'ikinci deneme kaldığı yerden');
    assert.ok(Number(ranges[2].match(/\d+/)[0]) > Number(ranges[1].match(/\d+/)[0]), 'her denemede ilerler');
    assert.ok(fs.readFileSync(dest).equals(blob));
  });

  it('takılı bağlantıda Durdur hemen etki eder', async () => {
    const dest = path.join(tmp, 'd8', 'm.gguf');
    stallFirst = 1;
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 300);
    const t0 = Date.now();
    await assert.rejects(downloadWithRetry(`${base}/m.gguf`, dest, { size: blob.length, sha256: sha, signal: ac.signal, stallMs: 60000 }), (e) => e.name === 'AbortError');
    assert.ok(Date.now() - t0 < 5000, 'beklemeden durur');
    assert.ok(fs.existsSync(`${dest}.part`), 'yarım dosya sonraki sürdürme için kalır');
    stallFirst = 0;
  });

  it('doğrulama hatası yeniden denenmez', async () => {
    const dest = path.join(tmp, 'd9', 'm.gguf');
    let calls = 0;
    const spy = (url, opt) => { calls++; return fetch(url, opt); };
    await assert.rejects(downloadWithRetry(`${base}/m.gguf`, dest, { size: blob.length, sha256: 'e'.repeat(64), fetch: spy, backoff: [0.01, 0.01] }), /doğrulanamadı/);
    assert.equal(calls, 1);
    await assert.rejects(downloadWithRetry(`${base}/yok.gguf`, dest, { size: blob.length, sha256: sha, fetch: spy, backoff: [0.01, 0.01] }), /404/);
    assert.equal(calls, 2, '404 yeniden denenmez');
  });

  it('içe aktarma: GGUF olmayan ve katalogda olmayan dosya reddedilir, eşleşen kabul edilir', async () => {
    const dir = path.join(tmp, 'models');
    const txt = path.join(tmp, 'not.gguf');
    fs.writeFileSync(txt, 'merhaba');
    assert.equal(await isGguf(txt), false);
    assert.equal(await isGguf(path.join(files, 'm.gguf')), true);
    await assert.rejects(importFile(txt, dir, { match: () => null }), /GGUF/);
    await assert.rejects(importFile(path.join(files, 'm.gguf'), dir, { match: () => null }), /desteklenen modellerden biri değil/);
    assert.deepEqual(fs.readdirSync(dir), [], 'geçici kopya silinir');
    const entry = { id: 'x', file: 'X-model.gguf' };
    const r = await importFile(path.join(files, 'm.gguf'), dir, { match: (h) => (h === sha ? entry : null) });
    assert.equal(r.entry, entry);
    assert.equal(r.dest, path.join(dir, 'X-model.gguf'));
    assert.ok(fs.readFileSync(r.dest).equals(blob));
    assert.deepEqual(fs.readdirSync(dir), ['X-model.gguf']);
  });
});

describe('belge dizini', () => {
  it('Türkçe katlama ve sözcük kökü', () => {
    assert.equal(fold('İSTANBUL Çığ Şöyle'), 'istanbul cig soyle');
    const t = tokenize('Kararlılık çalışması ve bozunma ürünleri; CAS 58-08-2');
    assert.ok(t.includes('karar'));
    assert.ok(t.includes('bozun'));
    assert.ok(t.includes('58-08-2'), 'CAS bütün kalır');
    assert.ok(!t.includes('ve'), 'durak sözcük atılır');
  });

  it('HTML başlıklara göre bölümlere ayrılır; betik ve görsel atılır', () => {
    const s = htmlSections('<p>Giriş metni</p><h1>Sonuçlar</h1><p>A &amp; B</p><script>kotu()</script><img src="x"><h2>Ek</h2><table><tr><td>1</td><td>2</td></tr></table>');
    assert.deepEqual(s.map((x) => x.title), ['', 'Sonuçlar', 'Ek']);
    assert.equal(s[1].text, 'A & B');
    assert.ok(!JSON.stringify(s).includes('kotu'));
  });

  it('uzun metin örtüşen parçalara bölünür', () => {
    const long = Array.from({ length: 60 }, (_, i) => `Cümle numarası ${i} burada yer alır.`).join(' ');
    const parts = splitText(long);
    assert.ok(parts.length >= 2);
    assert.ok(parts.every((p) => p.length <= 800));
    assert.deepEqual(splitText(''), []);
    assert.deepEqual(splitText('kısa'), ['kısa']);
  });

  it('proje parçaları: bilgiler, notlar, raporlar', () => {
    const c = projectChunks({ name: 'Aspirin', docNo: 'MV-1', meta: { musteri: 'A' }, notes: 'not', reports: [{ name: 'Analiz', html: '<h1>Saflık</h1><p>%99</p>' }] });
    assert.deepEqual(c.map((x) => x.section), ['Proje bilgileri', 'Notlar', 'Analiz › Saflık']);
    assert.match(c[0].text, /Belge no: MV-1/);
    assert.equal(c[2].report, 0);
  });

  it('BM25 doğru belgeyi öne alır, klasör süzgeci uygulanır, önbellek korunur', async () => {
    const projects = {
      p1: { name: 'Stabilite', reports: [{ name: 'Rapor', html: '<h1>Stabilite</h1><p>Numune altı ay kararlı kaldı, bozunma yok.</p>' }] },
      p2: { name: 'Çözünürlük', reports: [{ name: 'Rapor', html: '<p>Suda çözünürlük 2 g/L ölçüldü.</p>' }] },
      p3: { name: 'Arşiv stabilite', reports: [{ name: 'Eski', html: '<p>Bozunma ürünü saptandı.</p>' }] },
    };
    const recs = [
      { id: 'p1', modified: '1', name: 'Stabilite', folder: 'Ar-Ge' },
      { id: 'p2', modified: '1', name: 'Çözünürlük', folder: 'Ar-Ge/Alt' },
      { id: 'p3', modified: '1', name: 'Arşiv stabilite', folder: 'Arşiv' },
    ];
    const cacheFile = path.join(tmp, 'idx', 'dizin.json');
    let reads = 0;
    const idx = new DocIndex({ cacheFile });
    const st = await idx.update(recs, async (id) => { reads++; return projects[id]; });
    assert.equal(st.projects, 3);
    let r = await idx.search('kararlılık bozunma');
    assert.equal(r.results[0].id, 'p1');
    assert.equal(r.semantic, false);
    r = await idx.search('bozunma', { folder: 'Arşiv' });
    assert.deepEqual([...new Set(r.results.map((x) => x.id))], ['p3']);
    r = await idx.search('çözünürlük', { folder: 'Ar-Ge' });
    assert.equal(r.results[0].id, 'p2', 'alt klasör de kapsanır');
    await idx.save();
    // Önbellekten: değişmeyen belge yeniden okunmaz
    const idx2 = new DocIndex({ cacheFile });
    reads = 0;
    await idx2.update(recs, async (id) => { reads++; return projects[id]; });
    assert.equal(reads, 0);
    await idx2.update([{ ...recs[0], modified: '2' }, recs[1]], async (id) => { reads++; return projects[id]; });
    assert.equal(reads, 1);
    assert.equal(idx2.stats().projects, 2, 'silinen proje dizinden çıkar');
  });

  it('anlamsal arama vektörlerle birleştirilir ve önbellekte saklanır', async () => {
    // Sahte gömme: "sıcaklık" ↔ "ısı" aynı yönde
    const embed = async (texts) => texts.map((t) => {
      const f = fold(t);
      return [/(sicak|isi)/.test(f) ? 1 : 0, /cozun/.test(f) ? 1 : 0, 0.1];
    });
    const cacheFile = path.join(tmp, 'idx2', 'dizin.json');
    const idx = new DocIndex({ cacheFile, embed });
    await idx.update([{ id: 'a', modified: '1', name: 'A' }, { id: 'b', modified: '1', name: 'B' }], async (id) => (id === 'a'
      ? { reports: [{ html: '<p>Numune yüksek ısı altında bekletildi.</p>' }] }
      : { reports: [{ html: '<p>Çözünürlük ölçümü yapıldı.</p>' }] }));
    const n = await idx.embedPending();
    assert.ok(n >= 2);
    const r = await idx.search('sıcaklık etkisi');
    assert.equal(r.semantic, true);
    assert.equal(r.results[0].id, 'a', 'anahtar sözcük eşleşmese de anlamca bulunur');
    await idx.save();
    const idx2 = new DocIndex({ cacheFile, embed });
    await idx2.update([{ id: 'a', modified: '1', name: 'A' }, { id: 'b', modified: '1', name: 'B' }], async () => { throw new Error('okunmamalı'); });
    assert.equal(idx2.stats().vectors, idx.stats().vectors);
    assert.ok(Math.abs(cosine([1, 0], [1, 0]) - 1) < 1e-9);
    assert.equal(cosine([0, 0], [1, 0]), 0);
  });
});

describe('araç tanımları ve yönerge', () => {
  it('araç adları benzersiz; şemalar nesne; arayüz araçları uygulamada tanımlı', () => {
    const names = TOOLS.map((t) => t.name);
    assert.equal(new Set(names).size, names.length);
    const app = fs.readFileSync(path.join(__dirname, '../../js/app.js'), 'utf8');
    for (const t of TOOLS) {
      assert.equal(t.params.type, 'object', t.name);
      assert.ok(t.description.length > 20, t.name);
      if (MAIN_TOOLS.has(t.name) || t.name === 'rapor_yaz') continue;
      assert.match(app, new RegExp(`\\b${t.name}\\s*[:(]`), `${t.name} app.js'te yok`);
    }
    assert.ok(MAIN_TOOLS.has('calisma_alani_ara'));
  });

  it('küçük bağlamlı modeller temel araç alt kümesini, büyükler hepsini görür', () => {
    const names = new Set(TOOLS.map((t) => t.name));
    for (const n of LITE) assert.ok(names.has(n), `${n} TOOLS'ta yok`);
    const small = toolsFor(8192);
    assert.equal(small.length, LITE.size);
    assert.ok(small.length < TOOLS.length);
    assert.equal(toolsFor(16384), TOOLS);
    for (const n of ['rapor_alanlari', 'rapor_alanlarini_doldur', 'toplu_guvenlik']) assert.ok(LITE.has(n), `${n} hafif kümede yok`);
    for (const n of ['protokol_oku', 'protokol_olustur']) assert.ok(LITE.has(n), `${n} hafif kümede yok`);
    for (const n of ['protokol_duzenle', 'protokol_dikkat_ekle', 'protokol_kaydi']) assert.ok(names.has(n), `${n} TOOLS'ta yok`);
    assert.match(SYSTEM, /protokol_duzenle/);
    for (const n of ['ozellige_gore_ara', 'calisma_alani_ozeti']) assert.ok(names.has(n), `${n} TOOLS'ta yok`);
    assert.match(SYSTEM, /Çok adımlı/);
    // Küçük sette araç tanımları bağlamın üçte birini geçmesin (kabaca 3 karakter/belirteç)
    const chars = JSON.stringify(small.map((t) => ({ name: t.name, description: t.description, parameters: t.params }))).length;
    assert.ok(chars / 3 < 8192 / 3, `araç tanımları ${chars} karakter`);
  });

  it('bağlam satırı iletinin başına eklenir; yönerge sabittir', () => {
    assert.equal(userMessage('soru', ''), 'soru');
    assert.equal(userMessage('soru', 'açık yapı: Kafein'), '[Bağlam: açık yapı: Kafein]\nsoru');
    assert.match(SYSTEM, /kayıtlarda bulunamadı/);
  });
});
