'use strict';
/*
 * Çok bağlantılı, parçalı model indirme: paralel parçalar, takılan bağlantının yalnızca kendi
 * parçasının yeniden istenmesi, kaldığı yerden sürdürme (durum dosyası ve eski tek parça .part),
 * yönlendirme adresinin saklanması / süresi dolunca yeniden çözülmesi, sunucu parçalı indirmeyi
 * desteklemezse tek bağlantıya düşme, özet hatası, uzun süre veri gelmezse durma.
 */
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { downloadParallel } = require('../../electron/ai/download');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-dl-unit-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const CH = 64 * 1024;
const blob = Buffer.concat([Buffer.from('GGUF'), crypto.randomBytes(10 * CH + 1234)]);
const sha = crypto.createHash('sha256').update(blob).digest('hex');
const fast = { chunkSize: CH, connections: 4, stallMs: 400, backoff: [0.02, 0.05] };

describe('parçalı indirme', () => {
  let server;
  let base;
  let log;
  let open;
  let maxOpen;
  let hook; // (req, res, range) => true ise isteği kanca karşıladı
  before(async () => {
    await new Promise((resolve) => {
      server = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://x');
        if (url.pathname === '/m.gguf' && url.searchParams.get('r') !== '0') {
          // asıl adres → imzalı indirme adresine yönlendirir
          res.writeHead(302, { Location: `/cdn/m.gguf?sig=${Date.now()}` });
          res.end();
          return;
        }
        const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
        const range = m ? [Number(m[1]), m[2] ? Number(m[2]) : blob.length - 1] : null;
        log.push({ path: url.pathname, range });
        open++;
        maxOpen = Math.max(maxOpen, open);
        res.on('close', () => { open--; });
        if (hook && hook(req, res, range, url)) return;
        if (range) {
          const [s, e] = range;
          res.writeHead(206, { 'Content-Length': e - s + 1, 'Content-Range': `bytes ${s}-${e}/${blob.length}` });
          // biraz bekleyerek gönder: bağlantılar aynı anda açık olsun
          setTimeout(() => res.end(blob.subarray(s, e + 1)), 15);
        } else {
          res.writeHead(200, { 'Content-Length': blob.length });
          res.end(blob);
        }
      });
      server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; resolve(); });
    });
  });
  after(() => server && server.close());
  beforeEach(() => { log = []; open = 0; maxOpen = 0; hook = null; });

  it('parçaları aynı anda indirir, doğrular, durum dosyasını siler; yönlendirme adresini yeniden kullanır', async () => {
    const dest = path.join(tmp, 'p1', 'm.gguf');
    const phases = new Set();
    const urls = [];
    const spy = (u, o) => { urls.push(u); return fetch(u, o); };
    await downloadParallel(`${base}/m.gguf`, dest, { ...fast, size: blob.length, sha256: sha, fetch: spy, onProgress: (p) => phases.add(p.phase) });
    assert.ok(fs.readFileSync(dest).equals(blob));
    assert.ok(!fs.existsSync(`${dest}.part`));
    assert.ok(!fs.existsSync(`${dest}.part.json`));
    assert.ok(phases.has('done'));
    assert.ok(maxOpen >= 2, `aynı anda ${maxOpen} bağlantı`);
    assert.equal(log.length, 11, 'her parça bir kez');
    assert.ok(log.every((r) => r.range && r.range[1] - r.range[0] < CH), 'her istek tek parça aralığı');
    assert.ok(urls.slice(4).some((u) => u.includes('/cdn/')), 'sonraki parçalar yönlendirilen adresten');
  });

  it('takılan bağlantıda yalnızca o parça kaldığı yerden yeniden istenir', async () => {
    const dest = path.join(tmp, 'p2', 'm.gguf');
    let stalled = false;
    hook = (req, res, range) => {
      if (!stalled && range && range[0] === 3 * CH) {
        stalled = true;
        const [s, e] = range;
        res.writeHead(206, { 'Content-Length': e - s + 1, 'Content-Range': `bytes ${s}-${e}/${blob.length}` });
        res.write(blob.subarray(s, s + 1000)); // biraz veri, sonra sessizlik
        return true;
      }
      return false;
    };
    await downloadParallel(`${base}/m.gguf`, dest, { ...fast, size: blob.length, sha256: sha });
    assert.ok(fs.readFileSync(dest).equals(blob));
    const again = log.filter((r) => r.range && r.range[0] >= 3 * CH && r.range[0] < 4 * CH);
    assert.equal(again.length, 2);
    assert.equal(again[1].range[0], 3 * CH + 1000, 'parça kaldığı yerden');
  });

  it('durdurulan indirme durum dosyasıyla kaldığı yerden sürer, inen parçalar yeniden istenmez', async () => {
    const dest = path.join(tmp, 'p3', 'm.gguf');
    const ac = new AbortController();
    let served = 0;
    hook = (req, res) => {
      served++;
      if (served > 5) { ac.abort(); return true; } // yanıt yok: iptal beklenir
      return false;
    };
    await assert.rejects(downloadParallel(`${base}/m.gguf`, dest, { ...fast, size: blob.length, sha256: sha, signal: ac.signal }), (e) => e.name === 'AbortError');
    assert.ok(fs.existsSync(`${dest}.part`));
    const st = JSON.parse(fs.readFileSync(`${dest}.part.json`, 'utf8'));
    const got = st.done.reduce((s, v) => s + v, 0);
    assert.ok(got > 0, 'ilerleme kaydedildi');
    hook = null;
    log = [];
    await downloadParallel(`${base}/m.gguf`, dest, { ...fast, size: blob.length, sha256: sha });
    assert.ok(fs.readFileSync(dest).equals(blob));
    const fresh = log.reduce((s, r) => s + (r.range[1] - r.range[0] + 1), 0);
    assert.equal(fresh, blob.length - got, 'yalnızca eksik kısım indirildi');
  });

  it('eski tek parça yarım dosyayı (durum dosyası yok) kaldığı yerden sürdürür', async () => {
    const dest = path.join(tmp, 'p4', 'm.gguf');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(`${dest}.part`, blob.subarray(0, 2 * CH + 500));
    await downloadParallel(`${base}/m.gguf`, dest, { ...fast, size: blob.length, sha256: sha });
    assert.ok(fs.readFileSync(dest).equals(blob));
    assert.equal(Math.min(...log.map((r) => r.range[0])), 2 * CH + 500);
  });

  it('imzalı adresin süresi dolarsa asıl adres yeniden çözülür', async () => {
    const dest = path.join(tmp, 'p5', 'm.gguf');
    let denied = 0;
    hook = (req, res, range, url) => {
      if (url.pathname.startsWith('/cdn/') && log.length > 4 && denied < 2) { denied++; res.writeHead(403); res.end(); return true; }
      return false;
    };
    await downloadParallel(`${base}/m.gguf`, dest, { ...fast, size: blob.length, sha256: sha });
    assert.ok(fs.readFileSync(dest).equals(blob));
    assert.ok(denied >= 1);
  });

  it('sunucu parçalı indirmeyi desteklemezse tek bağlantıya düşer', async () => {
    const dest = path.join(tmp, 'p6', 'm.gguf');
    hook = (req, res) => { res.writeHead(200, { 'Content-Length': blob.length }); res.end(blob); return true; };
    await downloadParallel(`${base}/m.gguf?r=0`, dest, { ...fast, size: blob.length, sha256: sha });
    assert.ok(fs.readFileSync(dest).equals(blob));
    assert.ok(!fs.existsSync(`${dest}.part.json`));
  });

  it('özet uyuşmazsa hata verir ve yarım dosyaları siler', async () => {
    const dest = path.join(tmp, 'p7', 'm.gguf');
    await assert.rejects(downloadParallel(`${base}/m.gguf`, dest, { ...fast, size: blob.length, sha256: 'f'.repeat(64) }), /doğrulanamadı/);
    assert.ok(!fs.existsSync(dest));
    assert.ok(!fs.existsSync(`${dest}.part`));
    assert.ok(!fs.existsSync(`${dest}.part.json`));
  });

  it('istemci hatası (404) yeniden denenmez', async () => {
    const dest = path.join(tmp, 'p8', 'm.gguf');
    hook = (req, res) => { res.writeHead(404); res.end(); return true; };
    await assert.rejects(downloadParallel(`${base}/yok.gguf?r=0`, dest, { ...fast, size: blob.length, sha256: sha }), /404/);
    assert.ok(log.length <= 4);
  });

  it('uzun süre hiç veri gelmezse açıklayıcı hatayla durur; ilerleme saklanır', async () => {
    const dest = path.join(tmp, 'p9', 'm.gguf');
    hook = (req, res, range) => {
      if (range && range[0] >= 2 * CH) return true; // yanıt yok
      return false;
    };
    const phases = new Set();
    await assert.rejects(
      downloadParallel(`${base}/m.gguf`, dest, { ...fast, size: blob.length, sha256: sha, stallMs: 150, idleMs: 600, onProgress: (p) => phases.add(p.phase) }),
      /veri gelmedi/,
    );
    const st = JSON.parse(fs.readFileSync(`${dest}.part.json`, 'utf8'));
    assert.equal(st.done[0] + st.done[1], 2 * CH);
  });

  it('Durdur, takılı bağlantılarda da hemen etki eder', async () => {
    const dest = path.join(tmp, 'p10', 'm.gguf');
    hook = () => true; // hiçbir istek yanıtlanmaz
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 200);
    const t0 = Date.now();
    await assert.rejects(downloadParallel(`${base}/m.gguf`, dest, { ...fast, size: blob.length, sha256: sha, stallMs: 60000, signal: ac.signal }), (e) => e.name === 'AbortError');
    assert.ok(Date.now() - t0 < 3000);
  });

  it('Durdur, indirme hazırlanırken (klasör, yarım dosya) basılsa da kaçmaz', async () => {
    const dest = path.join(tmp, 'p11', 'm.gguf');
    hook = () => true; // hiçbir istek yanıtlanmaz
    const ac = new AbortController();
    const run = downloadParallel(`${base}/m.gguf`, dest, { ...fast, size: blob.length, sha256: sha, stallMs: 60000, signal: ac.signal });
    ac.abort(); // ilk dosya işlemi sürerken
    let timer;
    const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Durdur etki etmedi')), 5000); });
    try {
      await assert.rejects(Promise.race([run, late]), (e) => e.name === 'AbortError');
    } finally {
      clearTimeout(timer);
    }
  });
});
