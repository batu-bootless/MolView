#!/usr/bin/env node
/*
 * Genişletilmiş kütüphane paketi (biçim v4): süzülmüş satırlar → data/pack/xl*
 *
 *   node tools/xl/paketle.js sec    <çalışma klasörü> <hedef satır>   temel + adaylar → sirali*.tsv (tekrarsız, sınıf ve ada göre sıralı dört parça)
 *   node tools/xl/paketle.js yaz    <çalışma klasörü> [çıktı klasörü] sirali*.tsv → paketler (parçalar okunurken birleştirilir)
 *
 * Çalışma klasörü: temel.tsv (CID, sınıf, SMILES, ad) · parca/aday-*.tsv (suz.py aday) · parca/alt-*.tsv
 * (suz.py alt) · patent.u16 (CID başına patent sayısı). Adaylar en çok patentte geçenden başlayarak alınır.
 *
 * Paketler (satır sırası hepsinde aynı; sınıf → alfabetik 1000'lik gruplar):
 *   xl.pak       gzip JSON: { v: 5, built, total, shard, shards, rowStep, tok: [parça baytları], post: […], cid: […], fp: […], classes, groups }
 *   xl-voc.pak   gzip ikili: sözcük tablosu (sıklık sırasıyla) + dizin uzunlukları + satır konumları
 *   xl-t{i}.bin  adlar: satır başına sözcük numaraları (varint), 0 ile biter — yalnız İngilizce ad; Türkçesi js/translit.js ile türetilir
 *   xl-p{i}.bin  sözcük → satırlar (varint: fark·2 + "ad bu sözcükle başlıyor" biti)
 *   xl-c{i}.bin  CID'ler (Int32)
 *   xl-s{i}.bin  SMILES: 100.000 satırlık zstd parçaları art arda (boyları xl.pak smiLen)
 *   xl-f{i}.bin  parmak izleri: satır başına 8 bayt (tools/xl/parmak.js, yaz'ın sonunda çalışır)
 * .bin dosyaları sıkıştırılmaz: uygulama yalnız gereken baytları diskten okur (bellekte tutmaz).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { spawnSync, execFileSync } = require('child_process');
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const { trName, trToken, sortKey } = require('../../js/translit');
const { normalizeKey, TOKEN_RE, hasPostings } = require('../../electron/xl-db');

const ROOT = path.join(__dirname, '../..');
const GROUP = 1000;
const SHARD = 100000;
const ROW_STEP = 64; // her 64 satırda bir konum
const PART_MAX = 94e6; // GitHub dosya sınırı 100 MB
const rules = require('./rules.json');
const clsIndex = new Map(rules.classes.map((c, i) => [c.id, i]));

/* ---------- yardımcılar ---------- */
// Satır satır okuma (Buffer dilimleri, düşük bellek)
function* lines(file) {
  const fd = fs.openSync(file, 'r');
  const size = 1 << 24;
  let rest = Buffer.alloc(0);
  const buf = Buffer.allocUnsafe(size);
  for (;;) {
    const n = fs.readSync(fd, buf, 0, size, null);
    if (!n) break;
    const b = rest.length ? Buffer.concat([rest, buf.subarray(0, n)]) : buf.subarray(0, n);
    const end = b.lastIndexOf(10);
    if (end < 0) { rest = Buffer.from(b); continue; }
    for (const l of b.toString('utf8', 0, end).split('\n')) yield l;
    rest = Buffer.from(b.subarray(end + 1));
  }
  if (rest.length) yield rest.toString('utf8');
  fs.closeSync(fd);
}

// 53 bitlik dizge özeti → açık adresli küme (on milyonlarca dizge için Set'ten çok daha küçük)
function hash53(s) {
  let a = 0x9747b28c;
  let b = 0x2f0b4c47;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0xcc9e2d51);
    a = ((a << 15) | (a >>> 17)) + b | 0;
    b = Math.imul(b + c, 0x1b873593);
    b = ((b << 13) | (b >>> 19)) ^ a;
  }
  a = Math.imul(a ^ (a >>> 16), 0x85ebca6b) ^ b;
  b = Math.imul(b ^ (b >>> 13), 0xc2b2ae35) ^ a;
  a ^= a >>> 13;
  b ^= b >>> 16;
  return 4294967296 * (2097151 & b) + (a >>> 0) + 1;
}
class HashSet {
  constructor(bits) { this.t = new Float64Array(2 ** bits); this.m = 2 ** bits - 1; this.size = 0; }
  add(s) {
    const h = hash53(s);
    let i = (h % 4294967291) & this.m;
    for (; this.t[i]; i = (i + 1) & this.m) if (this.t[i] === h) return false;
    this.t[i] = h;
    this.size++;
    return true;
  }
}

/* ---------- 1. seçim ---------- */
const files = (dir, re) => fs.readdirSync(dir).filter((f) => re.test(f)).sort().map((f) => path.join(dir, f));
// Sıralama anahtarı bayt sırasında Türk alfabesini versin (ç > c, ı < i …)
const TR_ORDER = { ç: 'c~', ğ: 'g~', ı: 'h~', ö: 'o~', ş: 's~', ü: 'u~' };
function byteKey(en) {
  const lk = sortKey(trName(en)).replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, '').toLocaleLowerCase('tr');
  return lk.slice(0, 32).replace(/[çğıöşü]/g, (c) => TR_ORDER[c]);
}

async function select(dir, target) {
  const canon = new HashSet(27);
  const names = new HashSet(27);
  // Çekirdek kütüphanedeki yapılar genişletilmiş kütüphaneye girmez
  const RD = await require('@rdkit/rdkit')();
  RD.disable_logging();
  for (const [, smi] of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/pack/smiles.json'), 'utf8')).items) {
    const m = RD.get_mol(smi);
    if (m) { canon.add(m.get_smiles()); m.delete(); }
  }
  const sub = new Map();
  for (const f of files(path.join(dir, 'parca'), /^alt-\d+\.tsv$/)) for (const l of lines(f)) { const t = l.indexOf('\t'); sub.set(Number(l.slice(0, t)), l.slice(t + 1)); }
  const seen = new Uint8Array(1 << 25);
  // Satırlar diske ara dosya olarak yazılmaz: dört iş parçacığı sıralama anahtarını hesaplayıp
  // kendi parçasını yazar ve sonunda sıralar (bkz. keyWorker).
  // Bekleyen öbek sayacı: anahtar hesabı satır üretiminden yavaş olduğu için ileti kuyruğu
  // sınırlanmazsa iş parçacığının yığını şişer. Sayaç dolunca ana iş parçacığı bekler.
  const pend = new Int32Array(new SharedArrayBuffer(16));
  const out = [0, 1, 2, 3].map((i) => new Worker(__filename, { workerData: { out: path.join(dir, `sirali${i}.tsv`), pend, i } }));
  const done = out.map((w) => new Promise((res, rej) => {
    w.once('error', rej);
    w.once('exit', (c) => (c ? rej(new Error(`sıralama ${c}`)) : res()));
  }));
  let total = 0;
  let buf = '';
  let nflush = 0;
  const flush = () => {
    const i = nflush++ % 4;
    for (let v = Atomics.load(pend, i); v > 3; v = Atomics.load(pend, i)) Atomics.wait(pend, i, v, 50);
    Atomics.add(pend, i, 1);
    out[i].postMessage(buf);
    buf = '';
  };
  const why = { yapı: 0, ad: 0, cid: 0 };
  const put = (cid, cls, smi, en) => {
    if (seen[cid >> 3] & (1 << (cid & 7))) { why.cid++; return; }
    if (!canon.add(smi)) { why['yapı']++; return; }
    if (!names.add(en.toLowerCase())) { why.ad++; return; }
    seen[cid >> 3] |= 1 << (cid & 7);
    if (!clsIndex.has(cls)) throw new Error(`bilinmeyen sınıf: ${cls}`);
    buf += `${String(clsIndex.get(cls)).padStart(2, '0')}\t${cid}\t${smi}\t${en}\n`;
    total++;
    if (total % 2e4 === 0) flush();
  };
  const cap = (s) => (s.charAt(0).toUpperCase() + s.slice(1)).replace(/\s+/g, ' ').trim();
  for (const l of lines(path.join(dir, 'temel.tsv'))) {
    const [cid, cls, smi, en] = l.split('\t');
    put(Number(cid), sub.get(Number(cid)) || cls, smi, cap(en));
  }
  console.log(`temel: ${total}`, JSON.stringify(why));
  // Adaylar: patent sayısına göre azalan (sayma sıralaması; satırlar bellekte ham bayt)
  const pat0 = fs.readFileSync(path.join(dir, 'patent.u16'));
  const pat = new Uint16Array(pat0.buffer, pat0.byteOffset, pat0.length / 2);
  const bufs = files(path.join(dir, 'parca'), /^aday\d*-\d+\.tsv$/).map((f) => fs.readFileSync(f));
  const n = new Float64Array(65537);
  let rows = 0;
  const each = (fn) => bufs.forEach((b, k) => { for (let p = 0; p < b.length;) { const e = b.indexOf(10, p); const end = e < 0 ? b.length : e; let c = 0; for (let q = p; b[q] !== 9; q++) c = c * 10 + b[q] - 48; fn(c, k, p, end); p = end + 1; } });
  each((c) => { n[65535 - pat[c] + 1]++; rows++; });
  for (let i = 1; i < 65537; i++) n[i] += n[i - 1];
  const fk = new Uint16Array(rows);
  const fp = new Uint32Array(rows);
  each((c, k, p) => { const i = n[65535 - pat[c]]++; fk[i] = k; fp[i] = p; });
  let least = 0;
  for (let i = 0; i < rows && total < target; i++) {
    const b = bufs[fk[i]];
    let e = b.indexOf(10, fp[i]);
    if (e < 0) e = b.length;
    const [cid, , smi, en, cls] = b.toString('utf8', fp[i], e).split('\t');
    put(Number(cid), cls, smi, cap(en));
    least = pat[Number(cid)];
  }
  flush();
  out.forEach((w) => w.postMessage(null)); // sırala ve bitir
  console.log(`toplam: ${total} / ${target} · aday ${rows} · son alınan patent sayısı ${least} · elenen ${JSON.stringify(why)}`);
  await Promise.all(done);
  console.log(`sıralandı: ${[0, 1, 2, 3].map((i) => `${(fs.statSync(path.join(dir, `sirali${i}.tsv`)).size / 1e6) | 0} MB`).join(' · ')}`);
}

/* Seçimden gelen satır öbeklerine sıralama anahtarını ekler, parçasını yazar, sonunda sıralar.
 * Satır: sınıf \t sıralama anahtarı \t CID \t SMILES \t ad — bayt sırasına göre sıralanınca
 * sınıf, ad, CID sırası çıkar (anahtar ASCII'ye indirgenmiştir). */
function keyWorker({ out, pend, i }) {
  const fd = fs.openSync(out, 'w');
  let buf = '';
  parentPort.on('message', (chunk) => {
    if (chunk !== null) { try { addChunk(chunk); } finally { Atomics.sub(pend, i, 1); Atomics.notify(pend, i); } return; }
    {
      fs.writeSync(fd, buf);
      fs.closeSync(fd);
      // Sıralama: parça başına, sıkıştırılmış geçici dosyalarla (disk için)
      const r = spawnSync('sort', ['-S', '1200M', '-T', path.dirname(out), '--compress-program=gzip', '-o', out, out], { env: { ...process.env, LC_ALL: 'C' }, stdio: 'inherit' });
      process.exit(r.status ? 1 : 0);
    }
  });
  function addChunk(chunk) {
    for (const l of chunk.split('\n')) {
      if (!l) continue;
      const a = l.indexOf('\t');
      const en = l.slice(l.lastIndexOf('\t') + 1);
      buf += `${l.slice(0, a)}\t${byteKey(en)}${l.slice(a)}\n`;
    }
    if (buf.length > 8e6) { fs.writeSync(fd, buf); buf = ''; }
  }
}

/* ---------- 2. paketleme ---------- */
// SMILES parçaları: gzip'ten %27 küçük ve açılması daha hızlı
const zstd = (b) => new Promise((res, rej) => zlib.zstdCompress(b, { params: { [zlib.constants.ZSTD_c_compressionLevel]: 19 } }, (e, r) => (e ? rej(e) : res(r))));
const gz = (b) => new Promise((res, rej) => zlib.gzip(b, { level: 9 }, (e, r) => (e ? rej(e) : res(r))));
class Bytes {
  constructor(cap = 1 << 26) { this.b = Buffer.allocUnsafe(cap); this.n = 0; }
  need(k) { if (this.n + k > this.b.length) { const b = Buffer.allocUnsafe(this.b.length * 2); this.b.copy(b, 0, 0, this.n); this.b = b; } }
  varint(v) { this.need(5); while (v >= 128) { this.b[this.n++] = (v & 127) | 128; v >>>= 7; } this.b[this.n++] = v; }
  done() { return this.b.subarray(0, this.n); }
}

// Sıralı parçaları bayt sırasında birleştiren satır okuyucu (harici sıralamanın son adımı)
function* merged(files) {
  const its = files.map((f) => lines(f)[Symbol.iterator]());
  const cur = its.map((it) => it.next());
  for (;;) {
    let k = -1;
    for (let i = 0; i < cur.length; i++) if (!cur[i].done && (k < 0 || Buffer.compare(Buffer.from(cur[i].value), Buffer.from(cur[k].value)) < 0)) k = i;
    if (k < 0) return;
    yield cur[k].value;
    cur[k] = its[k].next();
  }
}

async function write(dir, out) {
  const src = [0, 1, 2, 3].map((i) => path.join(dir, `sirali${i}.tsv`)).filter((f) => fs.existsSync(f));
  if (!src.length) throw new Error('sirali*.tsv yok: önce sec adımını çalıştırın.');
  const t0 = Date.now();
  const say = (s) => console.log(`  [${Math.round((Date.now() - t0) / 1000)} sn] ${s}`);
  // Geçiş 1: sözcük sıklıkları
  const count = new Map();
  let N = 0;
  for (const l of merged(src)) {
    const en = l.slice(l.lastIndexOf('\t') + 1);
    for (const w of en.match(TOKEN_RE) || []) count.set(w, (count.get(w) || 0) + 1);
    N++;
  }
  const voc = [...count].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  count.clear();
  const id = new Map(voc.map((x, i) => [x[0], i + 1]));
  const V = voc.length;
  say(`${N} satır, ${V} sözcük`);
  // Geçiş 2: adlar, CID'ler, gruplar; SMILES parçaları
  const stream = new Bytes(1 << 29);
  const cids = new Int32Array(N);
  const rowPos = new Float64Array(Math.ceil(N / ROW_STEP) + 1);
  const isWord = new Uint8Array(V + 1);
  voc.forEach((x, i) => { isWord[i + 1] = hasPostings(x[0]) ? 1 : 0; });
  const last = new Int32Array(V + 1).fill(-1);
  const size = new Float64Array(V + 1);
  const vlen = (v) => (v < 128 ? 1 : v < 16384 ? 2 : v < 2097152 ? 3 : v < 268435456 ? 4 : 5);
  for (const f of fs.readdirSync(out)) if (/^xl[-.]/.test(f)) fs.unlinkSync(path.join(out, f));
  const groups = [];
  let shard = [];
  const jobs = [];
  let bytes = 0;
  const save = (name, b) => { fs.writeFileSync(path.join(out, name), b); bytes += b.length; };
  const packed = []; // sıkıştırılmış SMILES parçaları
  const flushShard = async (i, text) => { packed[i] = await zstd(Buffer.from(text)); };
  let row = 0;
  let cur = null; // { k, n, first, last }
  const usedCls = new Map();
  const closeGroup = () => { if (cur) groups.push(cur); cur = null; };
  for (const l of merged(src)) {
    const [cls, key, cid, smi, en] = l.split('\t');
    if (!cur || cur.cls !== cls || cur.n === GROUP) { closeGroup(); cur = { cls, n: 0, a: '', z: '' }; }
    if (key) { if (!cur.a) cur.a = key; cur.z = key; }
    cur.n++;
    usedCls.set(cls, (usedCls.get(cls) || 0) + 1);
    if (row % ROW_STEP === 0) rowPos[row / ROW_STEP] = stream.n;
    cids[row] = Number(cid);
    let first = 1;
    for (const w of en.match(TOKEN_RE) || []) {
      const t = id.get(w);
      stream.varint(t);
      if (isWord[t] && last[t] !== row) { size[t] += vlen((row - last[t]) * 2 + first); last[t] = row; }
      first = 0;
    }
    stream.need(1);
    stream.b[stream.n++] = 0;
    shard.push(smi);
    if (shard.length === SHARD) {
      jobs.push(flushShard(jobs.length, shard.join('\n')));
      shard = [];
      if (jobs.length % 8 === 0) await Promise.all(jobs);
    }
    row++;
  }
  closeGroup();
  if (shard.length) jobs.push(flushShard(jobs.length, shard.join('\n')));
  rowPos[rowPos.length - 1] = stream.n;
  say(`adlar ${(stream.n / 1e6).toFixed(0)} MB, ${groups.length} grup`);
  // Sözcük → satır listeleri (yerleri belli; tek geçişte yazılır)
  const at = new Float64Array(V + 2);
  for (let t = 1; t <= V; t++) at[t + 1] = at[t] + size[t];
  const post = Buffer.allocUnsafe(at[V + 1]);
  const pos = at.slice();
  last.fill(-1);
  const sb = stream.done();
  for (let r = 0, p = 0; r < N; r++) {
    let first = 1;
    for (;;) {
      let v = 0; let s = 1; let b;
      do { b = sb[p++]; v += (b & 127) * s; s *= 128; } while (b & 128);
      if (!v) break;
      if (isWord[v] && last[v] !== r) {
        let x = (r - last[v]) * 2 + first;
        last[v] = r;
        let q = pos[v];
        while (x >= 128) { post[q++] = (x & 127) | 128; x = Math.floor(x / 128); }
        post[q++] = x;
        pos[v] = q;
      }
      first = 0;
    }
  }
  for (let t = 1; t <= V; t++) if (pos[t] !== at[t + 1]) throw new Error(`liste boyu ${t}`);
  say(`dizin ${(post.length / 1e6).toFixed(0)} MB`);
  // Parçalara bölme: adlar satır sınırında, listeler sözcük sınırında olmak zorunda değil (okuyucu parçaları birleştirir)
  const split = (name, b) => { const L = []; for (let i = 0; i * PART_MAX < b.length; i++) { const c = b.subarray(i * PART_MAX, Math.min(b.length, (i + 1) * PART_MAX)); save(`${name}${i}.bin`, c); L.push(c.length); } return L; };
  const tok = split('xl-t', sb);
  const posts = split('xl-p', post);
  const cid = split('xl-c', Buffer.from(cids.buffer));
  // Sözcük tablosu: özgün metin, normalize Türkçe [0x01 İngilizce], liste boyları (varint), satır konumları
  const text = Buffer.from(voc.map((x) => x[0]).join('\n'));
  const norm = Buffer.from(voc.map(([w]) => { const e = normTok(w); const t = normTok(trToken(w)); return (t === e ? t : `${t}\u0001${e}`) + '\u0000'; }).join(''));
  const lens = new Bytes(V * 3);
  for (let t = 1; t <= V; t++) lens.varint(size[t]);
  const rp = new Bytes(rowPos.length * 3);
  for (let i = 1; i < rowPos.length; i++) rp.varint(rowPos[i] - rowPos[i - 1]);
  const secs = [text, norm, lens.done(), rp.done()];
  const head = Buffer.alloc(4 + 4 * secs.length);
  head.write('XLV4');
  secs.forEach((s, i) => head.writeUInt32LE(s.length, 4 + 4 * i));
  save('xl-voc.pak', await gz(Buffer.concat([head, ...secs])));
  await Promise.all(jobs);
  const smi = split('xl-s', Buffer.concat(packed));
  // Sınıf ve grup başlıkları
  const order = [...usedCls.keys()].sort();
  const classes = order.map((c) => { const r = rules.classes[Number(c)]; return { c: r.cat, t: r.tr, e: r.en }; });
  const show = (k) => k.replace(/([cgosu])~/g, (_, c) => ({ c: 'ç', g: 'ğ', o: 'ö', s: 'ş', u: 'ü' })[c]).replace(/h~/g, 'ı');
  const labels = new Map();
  const G = groups.map((g) => {
    const k = order.indexOf(g.cls);
    if (usedCls.get(g.cls) <= GROUP) return { k, r: '', n: g.n };
    const a = show(g.a) || '#';
    const z = show(g.z) || '#';
    let L = 1;
    while (L < 8 && a.slice(0, L) === z.slice(0, L)) L++;
    const cap = (w) => w.charAt(0).toLocaleUpperCase('tr') + w.slice(1, L);
    const base = `${cap(a)}–${cap(z)}`;
    let r = base;
    if (!labels.has(k)) labels.set(k, new Map());
    const used = labels.get(k);
    const n = (used.get(base) || 0) + 1;
    used.set(base, n);
    if (n > 1) r = `${base} ${n}`;
    return { k, r, n: g.n };
  });
  const meta = { v: 4, built: new Date().toISOString().slice(0, 10), total: N, shard: SHARD, shards: jobs.length, rowStep: ROW_STEP, words: V, tok, post: posts, cid, smi, smiLen: packed.map((b) => b.length), classes, groups: G };
  save('xl.pak', await gz(Buffer.from(JSON.stringify(meta))));
  await require('./parmak').build(out); // parmak izleri + biçim v5
  for (const c of order) console.log(`  ${rules.classes[Number(c)].cat} › ${rules.classes[Number(c)].tr}: ${usedCls.get(c)}`);
  say(`${N} yapı · ${(bytes / 1e6).toFixed(0)} MB (ad ${(sb.length / 1e6).toFixed(0)}, dizin ${(post.length / 1e6).toFixed(0)}, sözcük ${V})`);
}
const normTok = (s) => normalizeKey(s, true);

if (!isMainThread) keyWorker(workerData);
else {
  const [mode, dir, arg] = process.argv.slice(2);
  const run = mode === 'sec' ? select(dir, Number(arg)) : mode === 'yaz' ? write(dir, arg || path.join(ROOT, 'data/pack')) : Promise.reject(new Error('kullanım: paketle.js sec|yaz <klasör> …'));
  run.catch((e) => { console.error(e); process.exit(1); });
}
