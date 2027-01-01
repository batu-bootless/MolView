'use strict';
/*
 * Bileşik bilgisi getirme ve önbellek (electron/facts.js): yerel sahte sunucuyla.
 * Önbellek kullanıcı klasöründe tutulur; ikinci istek ağa çıkmaz, çevrimdışı kip yalnız önbellekten okur.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');       // küçük, geçerli başlıklı veri
let server; let port; let hits; let tmp; let facts; let settings;

const record = (cid) => JSON.stringify({ Record: { RecordNumber: cid, RecordTitle: `No ${cid}`, Section: [{ TOCHeading: 'Drug and Medication Information', Section: [{ TOCHeading: 'Drug Warnings', Information: [{ ReferenceNumber: 1, Value: { StringWithMarkup: [{ String: 'Dikkat' }] } }] }] }] } });

before(async () => {
  hits = { json: 0, image: 0 };
  server = http.createServer((req, res) => {
    if (req.url.startsWith('/rest/pug_view/data/compound/404/')) { res.writeHead(404); res.end('yok'); return; }
    if (req.url.startsWith('/rest/pug_view/data/compound/')) {
      hits.json += 1;
      const cid = Number(/compound\/(\d+)\//.exec(req.url)[1]);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(record(cid));
      return;
    }
    if (req.url.startsWith('/image/metin')) { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<html>'); return; }
    if (req.url.startsWith('/image/')) { hits.image += 1; res.writeHead(200, { 'content-type': 'image/png' }); res.end(PNG); return; }
    res.writeHead(404); res.end();
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  port = server.address().port;
  tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'molview-facts-'));
  process.env.MOLVIEW_FACTS_BASE = `http://127.0.0.1:${port}`;
  settings = { online: true };
  // eslint-disable-next-line global-require
  facts = require('../../electron/facts.js').register({
    ipcMain: null, app: { getPath: () => tmp }, net: null, getSettings: () => settings,
  });
});
after(async () => {
  await new Promise((r) => server.close(r));
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('bölüm getirme', () => {
  it('ilk istek ağdan gelir, ikincisi önbellekten', async () => {
    const a = await facts.get({ cid: 2519, kind: 'drug' });
    assert.equal(a.fromCache, false);
    assert.equal(a.json.Record.RecordNumber, 2519);
    const before = hits.json;
    const b = await facts.get({ cid: 2519, kind: 'drug' });
    assert.equal(b.fromCache, true);
    assert.equal(hits.json, before, 'önbellek varken ağa çıkılmaz');
    assert.ok(fs.existsSync(path.join(tmp, 'onbellek', 'bilgi', 'drug-2519.json')));
  });
  it('tazeleme isteği ağa çıkar', async () => {
    const before = hits.json;
    const r = await facts.get({ cid: 2519, kind: 'drug', refresh: true });
    assert.equal(r.fromCache, false);
    assert.equal(hits.json, before + 1);
  });
  it('bilinmeyen bölüm ve geçersiz numara reddedilir', async () => {
    await assert.rejects(() => facts.get({ cid: 1, kind: 'yok' }), /Bilinmeyen bölüm/);
    await assert.rejects(() => facts.get({ cid: 0, kind: 'drug' }), /Geçersiz/);
    await assert.rejects(() => facts.get({ cid: 'x', kind: 'drug' }), /Geçersiz/);
  });
  it('kaydı olmayan bileşik açık hata verir', async () => {
    await assert.rejects(() => facts.get({ cid: 404, kind: 'drug' }), /kayıt yok/);
  });
  it('bozuk önbellek dosyası yeniden getirilir', async () => {
    const file = path.join(tmp, 'onbellek', 'bilgi', 'drug-777.json');
    await fsp.mkdir(path.dirname(file), { recursive: true });
    await fsp.writeFile(file, '{bozuk');
    const r = await facts.get({ cid: 777, kind: 'drug' });
    assert.equal(r.fromCache, false);
    assert.equal(JSON.parse(await fsp.readFile(file, 'utf8')).Record.RecordNumber, 777);
  });
  it('çevrimiçi kaynaklar kapalıyken yalnız önbellekten okunur', async () => {
    settings.online = false;
    try {
      const r = await facts.get({ cid: 2519, kind: 'drug' });
      assert.equal(r.fromCache, true, 'önbellekteki kayıt çevrimdışı da açılır');
      await assert.rejects(() => facts.get({ cid: 999, kind: 'drug' }), /kapalı/);
      await assert.rejects(() => facts.image({ url: `http://127.0.0.1:${port}/image/yeni.png` }), /kapalı/);
    } finally { settings.online = true; }
  });
});

describe('görseller', () => {
  it('indirilir, saklanır ve ikinci kez önbellekten gelir', async () => {
    const url = `http://127.0.0.1:${port}/image/ms.cgi?peaks=1:1`;
    const a = await facts.image({ url });
    assert.equal(a.mime, 'image/png');
    assert.equal(a.fromCache, false);
    assert.ok(a.bytes.length > 0);
    const before = hits.image;
    const b = await facts.image({ url });
    assert.equal(b.fromCache, true);
    assert.equal(hits.image, before);
  });
  it('başka sunucudan görsel alınmaz', async () => {
    await assert.rejects(() => facts.image({ url: 'https://baska.example.com/a.png' }), /alınmaz/);
    await assert.rejects(() => facts.image({ url: 'veri yok' }), /Geçersiz adres/);
  });
  it('görsel olmayan yanıt reddedilir', async () => {
    await assert.rejects(() => facts.image({ url: `http://127.0.0.1:${port}/image/metin` }), /görsel değil/);
  });
});

describe('önbellek bakımı', () => {
  it('boyut bildirilir ve üst sınır aşılınca en eskiler silinir', async () => {
    for (const cid of [11, 12, 13, 14]) await facts.get({ cid, kind: 'spectra' }).catch(() => {});
    const s1 = await facts.size();
    assert.ok(s1.count > 0 && s1.bytes > 0);
    settings.factsCacheMB = 0.0005;                 // ~512 bayt: birkaç dosya kalmalı
    const removed = await facts.trim();
    assert.ok(removed > 0, 'üst sınır aşılınca dosya silinmeli');
    const s2 = await facts.size();
    assert.ok(s2.bytes < s1.bytes);
    delete settings.factsCacheMB;
  });
  it('temizleme bütün dosyaları siler', async () => {
    await facts.get({ cid: 2519, kind: 'drug', refresh: true });
    const r = await facts.clear();
    assert.ok(r.removed >= 1);
    assert.equal((await facts.size()).count, 0);
  });
});
