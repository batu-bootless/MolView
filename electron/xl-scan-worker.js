/*
 * Yapı taraması iş parçacığı: SMILES parçasını diskten açar, electron/xl-scan.wasm ile tarar.
 * İleti: { id, shard, spec, lim } → { id, shard, rows, text, scores? } | { id, shard, error }
 *   spec.op: 'sub' (alt yapı ön elemesi) | 'sim' (benzerlik) | 'exact' (kanonik SMILES'ın kendisi)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { parentPort, workerData } = require('worker_threads');
const { openSmiles, openFp } = require('./xl-db');
const { compile, write } = require('./xl-query');

const { dir, meta } = workerData;
const smiles = openSmiles(dir, meta);
const fps = openFp(dir, meta); // satır başına 8 baytlık parmak izi (yoksa null: bütün satırlar ayrıştırılır)
const x = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(path.join(__dirname, 'xl-scan.wasm')))).exports;
x.init();

// Metin + sonuç alanı; sonuna satır sonu eklenir
function load(text, extra) {
  const at = x.input(text.length + 32 + extra);
  if (!at) throw new Error('Yapı araması için bellek ayrılamadı.');
  const m = new Uint8Array(x.memory.buffer);
  m.set(text, at);
  m[at + text.length] = 10;
  return at;
}

let ready = -1; // tarayıcıda hazır duran sorgu
let plan = null;
function prepare(id, spec) {
  if (ready === id) return;
  ready = id;
  if (spec.op === 'sub') {
    plan = compile(spec.query);
    if (plan) write(plan, x);
  } else if (spec.op === 'sim' && !x.simq(load(Buffer.from(spec.smiles), 0))) {
    throw new Error('Benzerlik araması için molekül çok büyük.');
  }
}

function scan({ id, shard, spec, lim }) {
  prepare(id, spec);
  const text = smiles.read(shard);
  const base = shard * meta.shard;
  if (spec.op === 'exact') {
    const q = Buffer.from(spec.smiles);
    for (let p = text.indexOf(q); p >= 0; p = text.indexOf(q, p + 1)) {
      const e = p + q.length;
      if ((p === 0 || text[p - 1] === 10) && (e === text.length || text[e] === 10)) {
        let row = base;
        for (let k = text.indexOf(10); k >= 0 && k < p; k = text.indexOf(10, k + 1)) row++;
        return { rows: Uint32Array.of(row), text: new Uint8Array(q) };
      }
    }
    return { rows: new Uint32Array(0), text: new Uint8Array(0) };
  }
  const N = meta.shard;
  const cols = spec.op === 'sim' ? 4 : 3;
  const fp = spec.op === 'sim' && fps ? fps.read(shard) : null;
  const at = load(text, 4 * cols * N + (fp ? fp.length + 8 : 0));
  const out = (at + text.length + 1 + 15) & ~15;
  let fpAt = 0;
  if (fp) {
    fpAt = (out + 4 * cols * N + 7) & ~7;
    new Uint8Array(x.memory.buffer).set(fp, fpAt);
  }
  if (spec.op === 'sub' && !plan) { // plan çıkarılamayan sorgu: bütün satırlar denetlenir
    const n = Math.min(N, meta.total - base);
    return { rows: Uint32Array.from({ length: n }, (_, i) => base + i), text: new Uint8Array(text) };
  }
  const n = spec.op === 'sim' ? x.sim(at, text.length + 1, out, N, lim, fpAt) : x.sub(at, text.length + 1, out, N);
  const v = new Uint32Array(x.memory.buffer, out, cols * n);
  const rows = new Uint32Array(n);
  const scores = cols === 4 ? new Uint16Array(n) : undefined;
  let bytes = n ? n - 1 : 0;
  for (let i = 0; i < n; i++) bytes += v[cols * i + 1];
  const sel = new Uint8Array(bytes).fill(10);
  for (let i = 0, p = 0; i < n; i++) {
    const a = v[cols * i];
    const l = v[cols * i + 1];
    sel.set(text.subarray(a, a + l), p);
    p += l + 1;
    rows[i] = base + v[cols * i + 2];
    if (scores) scores[i] = v[cols * i + 3];
  }
  return { rows, text: sel, scores };
}

parentPort.on('message', (job) => {
  try {
    const r = scan(job);
    parentPort.postMessage({ id: job.id, shard: job.shard, ...r }, [r.rows.buffer, r.text.buffer]);
  } catch (e) {
    ready = -1;
    parentPort.postMessage({ id: job.id, shard: job.shard, error: String((e && e.message) || e) });
  }
});
