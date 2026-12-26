#!/usr/bin/env node
/*
 * Genişletilmiş kütüphane parmak izleri: data/pack/xl-f{i}.bin (satır başına 8 bayt)
 *
 *   node tools/xl/parmak.js [paket klasörü]
 *
 * Her satır için electron/xl-scan.wasm'ın fp() işlevi 56 bitlik Morgan çevre damgası ve farklı çevre
 * sayısını (255'te durur) yazar. Benzerlik taraması bu sekiz bayttan, molekülü ayrıştırmadan, ortak
 * çevre sayısına üst sınır çıkarır: eşiğin altında kalan satır okunmaz bile. Eşleşen satır elenmez.
 * Dosyalar yazıldıktan sonra xl.pak'a fp (parça baytları) alanı eklenir ve biçim v5 olur.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const { openSmiles } = require('../../electron/xl-db');

const ROOT = path.join(__dirname, '../..');
const PART_MAX = 94e6; // GitHub dosya sınırı 100 MB (8'e bölünür: satır sınırında kalır)

function wasm() {
  const x = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(path.join(ROOT, 'electron/xl-scan.wasm')))).exports;
  x.init();
  return x;
}

/* Bir parçanın parmak izleri: metni tarayıcıya yükler, fp() çıktısını kopyalar */
function shardFp(x, text, rows) {
  const at = x.input(text.length + 64 + 8 * rows);
  if (!at) throw new Error('tarayıcıya bellek ayrılamadı');
  const m = new Uint8Array(x.memory.buffer);
  m.set(text, at);
  m[at + text.length] = 10;
  const out = (at + text.length + 1 + 7) & ~7;
  const n = x.fp(at, text.length + 1, out);
  if (n !== rows) throw new Error(`parçada ${n} satır var, ${rows} bekleniyordu`);
  return Buffer.from(x.memory.buffer.slice(out, out + 8 * n));
}

function worker({ dir, meta }) {
  const smiles = openSmiles(dir, meta);
  const x = wasm();
  parentPort.on('message', (shard) => {
    try {
      const rows = Math.min(meta.shard, meta.total - shard * meta.shard);
      const buf = shardFp(x, smiles.read(shard), rows);
      parentPort.postMessage({ shard, buf }, [buf.buffer]);
    } catch (e) {
      parentPort.postMessage({ shard, error: String((e && e.message) || e) });
    }
  });
}

async function build(dir) {
  const t0 = Date.now();
  const meta = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, 'xl.pak'))).toString('utf8'));
  const shards = meta.smiLen.length;
  const total = 8 * meta.total;
  const parts = [];
  let fd = null;
  let partAt = 0; // o anki parçaya yazılan bayt
  const write = (buf) => {
    for (let p = 0; p < buf.length; ) {
      if (!fd) { fd = fs.openSync(path.join(dir, `xl-f${parts.length}.bin`), 'w'); partAt = 0; }
      const n = Math.min(buf.length - p, PART_MAX - partAt);
      fs.writeSync(fd, buf, p, n);
      p += n;
      partAt += n;
      if (partAt >= PART_MAX) { fs.closeSync(fd); fd = null; parts.push(partAt); }
    }
  };
  const nw = Math.max(1, Math.min(4, os.cpus().length - 1));
  const pool = [];
  const done = new Map(); // sırası gelmemiş parçalar
  let next = 0; // yazılacak parça
  let give = 0; // dağıtılacak parça
  let err = null;
  await new Promise((resolve) => {
    const feed = (w) => { if (give < shards && !err) w.postMessage(give++); else if (next >= shards || err) resolve(); };
    for (let i = 0; i < nw; i++) {
      const w = new Worker(__filename, { workerData: { dir, meta } });
      pool.push(w);
      w.on('message', (m) => {
        if (m.error) { err = err || new Error(`parça ${m.shard}: ${m.error}`); resolve(); return; }
        done.set(m.shard, Buffer.from(m.buf));
        while (done.has(next)) {
          write(done.get(next));
          done.delete(next);
          next++;
          if (next % 30 === 0 || next === shards) {
            const pct = ((100 * next) / shards).toFixed(0);
            process.stdout.write(`\r  ${next}/${shards} parça (%${pct}) · ${((Date.now() - t0) / 1000).toFixed(0)} sn`);
          }
        }
        if (next >= shards) resolve();
        else feed(w);
      });
      w.on('error', (e) => { err = err || e; resolve(); });
      feed(w);
    }
  });
  for (const w of pool) await w.terminate();
  if (fd) { fs.closeSync(fd); parts.push(partAt); }
  process.stdout.write('\n');
  if (err) throw err;
  const got = parts.reduce((a, b) => a + b, 0);
  if (got !== total) throw new Error(`${got} bayt yazıldı, ${total} bekleniyordu`);
  meta.v = 5;
  meta.fp = parts;
  fs.writeFileSync(path.join(dir, 'xl.pak'), zlib.gzipSync(Buffer.from(JSON.stringify(meta)), { level: 9 }));
  console.log(`${meta.total} satır · ${parts.length} parça · ${(got / 1e6).toFixed(0)} MB · ${((Date.now() - t0) / 1000 / 60).toFixed(1)} dk`);
}

module.exports = { build };

if (!isMainThread) worker(workerData);
else if (require.main === module) build(process.argv[2] || path.join(ROOT, 'data/pack')).catch((e) => { console.error(e); process.exit(1); });
