'use strict';
/*
 * Bileşik kaydı için sahte sunucu (birim ve E2E testleri).
 * Karşılar:
 *   /rest/pug_view/data/compound/<cid>/JSON?heading=<başlık>   → tests/fixtures/facts-<tür>-<cid>.json
 *   /rest/pug/compound/inchikey|smiles|name/<x>/cids/JSON      → sabit kayıt numarası
 *   /image/<her şey>                                           → küçük PNG (tek renk)
 * state.requests: gelen bütün adresler (önbellek testlerinde sayaç olarak kullanılır).
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const FIX = path.join(__dirname, 'fixtures');
const HEADINGS = { 'Drug and Medication Information': 'drug', 'Spectral Information': 'spectra' };
// 1×1 saydam PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

function start(opts = {}) {
  const state = { requests: [], cid: opts.cid || 2519 };
  const server = http.createServer((req, res) => {
    state.requests.push(req.url);
    const u = new URL(req.url, 'http://x');
    const view = u.pathname.match(/^\/rest\/pug_view\/data\/compound\/(\d+)\/JSON$/);
    if (view) {
      const kind = HEADINGS[u.searchParams.get('heading') || ''];
      const file = kind ? path.join(FIX, `facts-${kind}-${view[1]}.json`) : '';
      if (file && fs.existsSync(file)) {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(fs.readFileSync(file));
        return;
      }
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ Fault: { Code: 'PUGVIEW.NotFound', Message: 'No data found' } }));
      return;
    }
    if (/^\/rest\/pug\/compound\/(inchikey|smiles|name)\/.+\/cids\/JSON$/.test(u.pathname)) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ IdentifierList: { CID: [state.cid] } }));
      return;
    }
    if (u.pathname.startsWith('/image/')) {
      res.writeHead(200, { 'content-type': 'image/png', 'access-control-allow-origin': '*' });
      res.end(PNG);
      return;
    }
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('yok');
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        port,
        base: `http://127.0.0.1:${port}`,
        state,
        requests: () => state.requests.slice(),
        count: (re) => state.requests.filter((u) => re.test(u)).length,
        stop: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

module.exports = { start, PNG };
