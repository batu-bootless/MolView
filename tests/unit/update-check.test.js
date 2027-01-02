'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { repoOf, pageUrl, latestRelease, isMissingUpdate, shortError, DEFAULT_REPO } = require('../../electron/update-check');
const { isNoSpace } = require('../../electron/update-paths');

const ROOT = path.join(__dirname, '..', '..');
const API = 'https://api.github.com/repos/batu-bootless/MolView/releases/latest';
const WEB = 'https://github.com/batu-bootless/MolView/releases/latest';

/** Adres → yanıt tablosu; listede olmayan adres 404 döner. */
function server(table) {
  const asked = [];
  const fetch = async (url) => {
    asked.push(url);
    let v = table[url];
    if (Array.isArray(v)) v = v.length > 1 ? v.shift() : v[0];
    if (v instanceof Error) throw v;
    const status = typeof v === 'number' ? v : (v ? 200 : 404);
    return { ok: status >= 200 && status < 300, status, json: async () => v };
  };
  return { fetch, asked };
}
const release = (v, names) => ({ tag_name: `v${v}`, assets: names.map((name) => ({ name })) });
const DMG = (v) => [`MolView-${v}-mac-arm64.dmg`, `MolView-${v}-mac-x64.dmg`];

test('paketlenmiş uygulamanın package.json dosyasından depo adı okunur (Mac: her zaman HTTP 404 hatası)', async () => {
  // Paketleme aracının gerçek dönüşümü: "build" bölümü kurulu uygulamada yoktur
  const { createTransformer } = require('app-builder-lib/out/fileTransformer');
  const packed = JSON.parse(await createTransformer(ROOT, {}, null, null)(path.join(ROOT, 'package.json')));
  assert.equal('build' in packed, false);
  const publish = require('../../package.json').build.publish[0];
  assert.deepEqual(repoOf(packed), { owner: publish.owner, repo: publish.repo });
  const { fetch, asked } = server({ [API]: release('9.9.9', DMG('9.9.9')) });
  const r = await latestRelease({ fetch, repo: repoOf(packed), arch: 'arm64' });
  assert.deepEqual(r, { version: '9.9.9', tag: 'v9.9.9', url: 'https://github.com/batu-bootless/MolView/releases/tag/v9.9.9', mac: true });
  assert.deepEqual(asked, [API]);
});

test('ana işlem, pakette silinen package.json bölümlerini okumaz', () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const f of walk(path.join(ROOT, 'electron')).filter((x) => x.endsWith('.js'))) {
    assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /package\.json'\)\)?\.(build|devDependencies|scripts)\b/, path.basename(f));
  }
});

test('depo adı her yazım biçiminden okunur, okunamazsa bilinen depo kullanılır', () => {
  const want = { owner: 'a-b', repo: 'C.d' };
  for (const r of ['github:a-b/C.d', 'a-b/C.d', 'https://github.com/a-b/C.d', 'https://github.com/a-b/C.d.git', 'git+https://github.com/a-b/C.d.git', 'git@github.com:a-b/C.d.git']) {
    assert.deepEqual(repoOf({ repository: r }), want, r);
    assert.deepEqual(repoOf({ repository: { type: 'git', url: r } }), want, r);
  }
  for (const p of [undefined, {}, { repository: '' }, { repository: {} }, { repository: 'https://gitlab.com/a/b' }]) assert.deepEqual(repoOf(p), DEFAULT_REPO);
  assert.equal(pageUrl(DEFAULT_REPO), WEB);
});

test('API yanıt vermezse sürümler sayfası sorulur', async () => {
  const file = 'https://github.com/batu-bootless/MolView/releases/download/v9.9.9/MolView-9.9.9-mac-x64.dmg';
  const a = server({ [API]: 403, [WEB]: { tag_name: 'v9.9.9' }, [file]: 206 });
  assert.deepEqual(await latestRelease({ fetch: a.fetch, repo: DEFAULT_REPO, arch: 'x64', wait: 0 }), { version: '9.9.9', tag: 'v9.9.9', url: 'https://github.com/batu-bootless/MolView/releases/tag/v9.9.9', mac: true });
  assert.deepEqual(a.asked, [API, WEB, file]);
  const b = server({ [API]: 403, [WEB]: { tag_name: 'v9.9.9' } });
  assert.equal((await latestRelease({ fetch: b.fetch, repo: DEFAULT_REPO, arch: 'x64', wait: 0 })).mac, false);
});

test('geçici hatada yeniden denenir; hiçbiri olmazsa ilk neden bildirilir', async () => {
  const a = server({ [API]: [new Error('net::ERR_CONNECTION_RESET'), release('9.9.9', [])], [WEB]: 502 });
  const r = await latestRelease({ fetch: a.fetch, repo: DEFAULT_REPO, arch: 'x64', wait: 0 });
  assert.equal(r.version, '9.9.9');
  assert.equal(r.mac, false); // Mac dosyaları henüz yüklenmemiş
  const b = server({ [API]: 500, [WEB]: 502 });
  await assert.rejects(latestRelease({ fetch: b.fetch, repo: DEFAULT_REPO, wait: 0 }), /HTTP 500 \(api\.github\.com\)/);
  assert.equal(b.asked.length, 4);
});

test('"henüz yayımlanmamış" yalnız güncelleme dosyası eksikse denir; başka 404 gizlenmez', () => {
  const yes = [
    'HttpError: 404 Not Found "method: GET url: https://github.com/a/b/releases/download/v1.0.0/latest.yml"',
    'Cannot find latest.yml in the latest release artifacts (https://github.com/a/b/releases/download/v1.0.0/latest.yml): HttpError: 404',
    'Cannot find channel "latest.yml" update info: HttpError: 404',
    'HttpError: 404 "method: GET url: https://github.com/a/b/releases/download/v1.0.0/MolView-Kurulum-1.0.0.exe"',
  ];
  for (const m of yes) assert.equal(isMissingUpdate(m), true, m);
  const no = ['HTTP 404', 'HTTP 404 (api.github.com)', 'statusCode: 404', 'Unable to find latest version on GitHub (https://github.com/a/b/releases/latest): HttpError: 404',
    'ENOSPC: no space left on device', 'net::ERR_INTERNET_DISCONNECTED', 'HttpError: 403 rate limit exceeded', ''];
  for (const m of no) assert.equal(isMissingUpdate(m), false, m);
  assert.equal(isNoSpace('HttpError: 404'), false);
});

test('hata ayrıntısı tek kısa satırdır', () => {
  assert.equal(shortError('\nHttpError: 500 \n"method: GET"\n    at x (y.js:1)'), 'HttpError: 500');
  assert.equal(shortError('a'.repeat(400)).length, 180);
  assert.equal(shortError(null), '');
});
