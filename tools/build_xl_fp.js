#!/usr/bin/env node
'use strict';
/*
 * Genişletilmiş kütüphane için önceden hesaplanmış YAPI ARAMA parmak izlerini üretir.
 *
 * Girdi : data/pack/xl.pak (dizin) + data/pack/xl-s{i}.pak (SMILES: [[cid, smiles], …])
 * Çıktı : data/pack/xl-fp.pak (bildirim) + xl-fp{i}.pak (gzip'li ikili parçalar)
 *
 * Amaç: yapı araması (alt yapı + benzerlik) her açılışta 3 milyon SMILES'i RDKit ile sıfırdan
 * ayrıştırıp alt yapı dizini kurmak yerine (≈15–21 dk), ağır iş derleme zamanında bir kez yapılır.
 * Uygulama açılışında alt yapı dizini (SubstructLibrary) yalnızca GÜVENİLİR SMILES + önceden
 * hesaplanmış DESEN parmak izinden yeniden kurulur (add_trusted_smiles_and_pattern_fp, ≈45 sn,
 * ilerlemeli) — ki bu RDKit'in kendi arama motorudur: alt yapı/SMARTS sorguları TAM ve EKSİKSİZ.
 * Benzerlik için Morgan parmak izleri de hazır gelir (Tanimoto, ayrıştırma yok).
 *
 *   cids    Int32[n]        satır → CID
 *   patOff  Uint32[n+1]     patBuf'ta her molekülün native desen parmak izi aralığı
 *   patBuf  Uint8           RDKit SubstructLibrary native desen parmak izleri (değişken uzunluk)
 *   morgan  Uint8[n·MB]     Morgan parmak izi (benzerlik)
 *
 * Kap düzeni (gzip açıldıktan sonra): [4B 'XLF1'][4B uint32 başlık uzunluğu LE][başlık JSON][gövde]
 * Bölümler gövde içinde 8 bayta hizalı; GitHub 100 MB sınırı için gövde parçalara bölünür.
 *
 * Çalıştırma: npm run build:xl-fp   (işlemci çekirdeği kadar iş parçacığı kullanır)
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const ROOT = path.join(__dirname, '..');
const PACK = path.join(ROOT, 'data/pack');

const MB = 64; // Morgan parmak izi: 512 bit = 64 B (benzerlik için yeterli, boyut dengeli)
const MOPT = JSON.stringify({ radius: 2, nBits: MB * 8 });

const readPak = (name) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PACK, `${name}.pak`))).toString('utf8'));

// --- İş parçacığı: verilen shard'ların parmak izlerini üretir ---
if (!isMainThread) {
  const initRDKit = require(path.join(ROOT, 'node_modules/@rdkit/rdkit'));
  (async () => {
    const RD = await initRDKit();
    try {
      RD.disable_logging();
    } catch {
      /* eski sürüm */
    }
    for (const s of workerData.shards) {
      const part = readPak(`xl-s${s}`);
      const n = part.length;
      const cids = new Int32Array(n);
      const morgan = new Uint8Array(n * MB);
      const patOff = new Uint32Array(n + 1);
      const chunks = [];
      let patLen = 0;
      // Native desen parmak izi için shard'a özel SubstructLibrary (indeks = satır)
      const lib = new RD.SubstructLibrary();
      let ok = 0;
      for (let j = 0; j < n; j++) {
        const smi = part[j][1];
        cids[j] = part[j][0];
        let idx;
        try {
          idx = lib.add_trusted_smiles(smi);
        } catch {
          idx = lib.add_trusted_smiles('C'); // hizayı koru (xl-s kanonik; bu neredeyse hiç olmaz)
        }
        patOff[j] = patLen;
        let fp;
        try {
          fp = lib.get_pattern_fp_as_uint8array(idx);
        } catch {
          fp = new Uint8Array(0);
        }
        chunks.push(Buffer.from(fp)); // kopya
        patLen += fp.length;
        // Morgan (benzerlik): get_mol gerekir
        let m = null;
        try {
          m = RD.get_mol(smi);
        } catch {
          m = null;
        }
        if (m) {
          if (m.is_valid()) {
            try {
              morgan.set(m.get_morgan_fp_as_uint8array(MOPT), j * MB);
              ok++;
            } catch {
              /* yok */
            }
          }
          m.delete();
        }
      }
      patOff[n] = patLen;
      lib.delete();
      const patBuf = Buffer.concat(chunks, patLen);
      parentPort.postMessage(
        { s, n, ok, cids: cids.buffer, morgan: morgan.buffer, patOff: patOff.buffer, patBuf: patBuf.buffer },
        [cids.buffer, morgan.buffer, patOff.buffer, patBuf.buffer],
      );
    }
    parentPort.postMessage({ done: true });
  })().catch((e) => {
    parentPort.postMessage({ error: String((e && e.stack) || e) });
    process.exit(1);
  });
  return;
}

// --- Ana iş parçacığı ---
async function main() {
  const t0 = Date.now();
  const meta = readPak('xl');
  const N = meta.total;
  const shardSize = meta.shard;
  console.log(`xl.pak: ${N.toLocaleString('tr')} molekül, ${meta.shards} parça`);
  console.log(`morgan ${MB} B (${MB * 8} bit); desen parmak izi: RDKit native (değişken)`);

  const cids = new Int32Array(N);
  const morgan = new Uint8Array(N * MB);
  const shardPat = new Array(meta.shards); // s → { patOff(Uint32,yerel), patBuf(Buffer) }

  const W = Math.min(Math.max(1, (os.cpus() || []).length || 2), meta.shards);
  const assign = Array.from({ length: W }, () => []);
  for (let s = 0; s < meta.shards; s++) assign[s % W].push(s);

  let okTotal = 0;
  let doneShards = 0;
  await Promise.all(
    assign.map(
      (shards, w) =>
        new Promise((resolve, reject) => {
          const worker = new Worker(__filename, { workerData: { shards, shard: shardSize, total: N } });
          worker.on('message', (msg) => {
            if (msg.error) return reject(new Error(msg.error));
            if (msg.done) return resolve();
            const base = msg.s * shardSize;
            cids.set(new Int32Array(msg.cids), base);
            morgan.set(new Uint8Array(msg.morgan), base * MB);
            shardPat[msg.s] = { patOff: new Uint32Array(msg.patOff), patBuf: Buffer.from(msg.patBuf) };
            okTotal += msg.ok;
            doneShards++;
            process.stdout.write(`\r  parça ${doneShards}/${meta.shards} (${W} iş parçacığı)   `);
          });
          worker.on('error', reject);
          worker.on('exit', (code) => {
            if (code !== 0) reject(new Error(`iş parçacığı ${w} çıkış kodu ${code}`));
          });
        }),
    ),
  );
  console.log(`\r  parmak izleri üretildi: morgan ${okTotal.toLocaleString('tr')}/${N.toLocaleString('tr')} (${((Date.now() - t0) / 1000).toFixed(0)} sn)      `);

  // patBuf + patOff'u shard sırasına göre küresel birleştir
  const patOff = new Uint32Array(N + 1);
  let patTotal = 0;
  for (let s = 0; s < meta.shards; s++) patTotal += shardPat[s].patBuf.length;
  const patBuf = Buffer.allocUnsafe(patTotal);
  let row = 0;
  let at = 0;
  for (let s = 0; s < meta.shards; s++) {
    const { patOff: off, patBuf: buf } = shardPat[s];
    const n = off.length - 1;
    for (let j = 0; j < n; j++) patOff[row++] = at + off[j];
    buf.copy(patBuf, at);
    at += buf.length;
    shardPat[s] = null; // belleği bırak
  }
  patOff[N] = patTotal;
  if (row !== N) throw new Error(`satır sayısı uyuşmuyor: ${row} ≠ ${N}`);
  console.log(`  desen parmak izi gövdesi ${(patTotal / 1e6).toFixed(0)} MB (ort ${(patTotal / N).toFixed(0)} B/molekül)`);

  // --- Kap serileştir (xl-idx ile aynı düzen) ---
  const sections = [
    ['cids', Buffer.from(cids.buffer, cids.byteOffset, cids.byteLength)],
    ['patOff', Buffer.from(patOff.buffer, patOff.byteOffset, patOff.byteLength)],
    ['patBuf', patBuf],
    ['morgan', Buffer.from(morgan.buffer, morgan.byteOffset, morgan.byteLength)],
  ];
  const ALIGN = 8;
  const pad = (n) => (ALIGN - (n % ALIGN)) % ALIGN;
  const sec = {};
  let bodyLen = 0;
  const parts = [];
  for (const [name, buf] of sections) {
    const p = pad(bodyLen);
    if (p) {
      parts.push(Buffer.alloc(p));
      bodyLen += p;
    }
    sec[name] = [bodyLen, buf.length];
    parts.push(buf);
    bodyLen += buf.length;
  }
  let header = Buffer.from(JSON.stringify({ v: 1, n: N, mb: MB, sec }), 'utf8');
  const hpad = pad(8 + header.length);
  if (hpad) header = Buffer.concat([header, Buffer.alloc(hpad, 0x20)]);
  const head = Buffer.alloc(8);
  head.write('XLF1', 0, 'latin1');
  head.writeUInt32LE(header.length, 4);
  const body = Buffer.concat([head, header, ...parts]);
  console.log(`  ham kap ${(body.length / 1e6).toFixed(0)} MB`);

  const CHUNK = 48 * 1024 * 1024;
  for (const f of fs.readdirSync(PACK)) if (/^xl-fp\d*\.pak$/.test(f)) fs.unlinkSync(path.join(PACK, f));
  const chunks = Math.ceil(body.length / CHUNK);
  let gzTotal = 0;
  for (let i = 0; i < chunks; i++) {
    const slice = body.subarray(i * CHUNK, Math.min(body.length, (i + 1) * CHUNK));
    const gz = zlib.gzipSync(slice, { level: 9 });
    gzTotal += gz.length;
    fs.writeFileSync(path.join(PACK, `xl-fp${i}.pak`), gz);
    process.stdout.write(`\r  parça ${i + 1}/${chunks} (${(gz.length / 1e6).toFixed(1)} MB)   `);
  }
  const manifest = zlib.gzipSync(Buffer.from(JSON.stringify({ v: 1, n: N, mb: MB, chunks, chunkSize: CHUNK, rawLen: body.length }), 'utf8'), { level: 9 });
  fs.writeFileSync(path.join(PACK, 'xl-fp.pak'), manifest);
  console.log(`\r✓ xl-fp.pak + ${chunks} parça: toplam ${(gzTotal / 1e6).toFixed(0)} MB (gzip), n=${N}        `);
  console.log(`  toplam ${((Date.now() - t0) / 1000).toFixed(0)} sn`);
}

main().catch((e) => {
  console.error('HATA:', (e && e.stack) || e);
  process.exit(1);
});
