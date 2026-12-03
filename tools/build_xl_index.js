#!/usr/bin/env node
'use strict';
/*
 * Genişletilmiş kütüphane için önceden hesaplanmış İKİLİ ARAMA DİZİNİ üretir.
 *
 * Girdi : data/pack/xl.pak (dizin) + data/pack/xl-n{i}.pak (adlar: [[cid, tr, en|0], …])
 * Çıktı : data/pack/xl-idx.pak (gzip'li ikili kap)
 *
 * Amaç: uygulama açılışında 3M adı JSON olarak ayrıştırıp normalize etmek yerine (≈7 sn, ≈1,5 GB),
 * tüm bu iş derleme zamanında bir kez yapılır; açılışta yalnızca ikili bloklar okunur (ayrıştırma /
 * normalize yok). Normalize, çalışma zamanıyla BİREBİR aynı olsun diye js/sources.js'teki gerçek
 * normalizeKey kullanılır.
 *
 * Kap düzeni (gzip açıldıktan sonra):
 *   [4B sihir 'XLI1'][4B uint32 başlık uzunluğu LE][başlık JSON utf8][gövde]
 * Başlık: { v, n, m, sec:{ ad:[off,len], … } }  (off gövde başına göre bayt)
 * Bölümler:
 *   cids     Int32[n]        satır → CID
 *   dispOff  Uint32[n+1]     dispBuf'ta Türkçe ad bayt aralıkları
 *   dispBuf  Uint8           Türkçe adlar (UTF-8, bitişik)
 *   enOff    Uint32[n+1]     enBuf'ta İngilizce ad aralıkları (tr ile aynıysa boş)
 *   enBuf    Uint8           İngilizce adlar (yalnızca tr'den farklı olanlar)
 *   normOff  Uint32[n+1]     normBuf'ta kayıt başları
 *   normBuf  Uint8           normalize arama metni; kayıt = trNorm (+ 0x01 enNorm) + 0x00
 *   order    Int32[n]        satırlar trNorm'a göre artan sıralı (ön ek/tam eşleşme)
 *   orderEn  Int32[m]        enNorm'u farklı olan satırlar enNorm'a göre sıralı
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const PACK = path.join(ROOT, 'data/pack');
const { normalizeKey } = require(path.join(ROOT, 'js/sources.js'));

const readPak = (name) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PACK, `${name}.pak`))).toString('utf8'));

function main() {
  const t0 = Date.now();
  const meta = readPak('xl');
  const N = meta.total;
  console.log(`xl.pak: toplam ${N.toLocaleString('tr')} molekül, ${meta.shards} parça`);

  const cids = new Int32Array(N);
  const trArr = new Array(N); // Türkçe görünen ad
  const enArr = new Array(N); // İngilizce görünen ad ('' = tr ile aynı)
  const trN = new Array(N); // normalize tr
  const enN = new Array(N); // normalize en ('' = trN ile aynı)

  let row = 0;
  for (let s = 0; s < meta.shards; s++) {
    const part = readPak(`xl-n${s}`);
    for (let j = 0; j < part.length; j++, row++) {
      const p = part[j];
      const tr = p[1];
      const en = p[2] || tr;
      cids[row] = p[0];
      trArr[row] = tr;
      enArr[row] = en === tr ? '' : en;
      const nt = normalizeKey(tr);
      trN[row] = nt;
      const ne = en === tr ? nt : normalizeKey(en);
      enN[row] = ne === nt ? '' : ne;
    }
    if ((s & 7) === 0) process.stdout.write(`\r  adlar okunuyor %${Math.floor((100 * row) / N)}  `);
  }
  if (row !== N) throw new Error(`satır sayısı uyuşmuyor: ${row} ≠ ${N}`);
  console.log(`\r  adlar okundu (${((Date.now() - t0) / 1000).toFixed(1)} sn)        `);

  // --- Bölümleri oluştur ---
  const u32 = (len) => new Uint32Array(len);

  // dispBuf / dispOff
  const dispOff = u32(N + 1);
  let dlen = 0;
  for (let i = 0; i < N; i++) {
    dispOff[i] = dlen;
    dlen += Buffer.byteLength(trArr[i], 'utf8');
  }
  dispOff[N] = dlen;
  const dispBuf = Buffer.allocUnsafe(dlen);
  for (let i = 0; i < N; i++) dispBuf.write(trArr[i], dispOff[i], 'utf8');

  // enBuf / enOff (yalnızca farklı olanlar; aynıysa boş aralık → display tr'ye düşer)
  const enOff = u32(N + 1);
  let elen = 0;
  for (let i = 0; i < N; i++) {
    enOff[i] = elen;
    if (enArr[i]) elen += Buffer.byteLength(enArr[i], 'utf8');
  }
  enOff[N] = elen;
  const enBuf = Buffer.allocUnsafe(elen);
  for (let i = 0; i < N; i++) if (enArr[i]) enBuf.write(enArr[i], enOff[i], 'utf8');

  // normBuf / normOff: kayıt = trNorm (+ 0x01 enNorm) + 0x00
  const normOff = u32(N + 1);
  const recStr = new Array(N);
  let nlen = 0;
  for (let i = 0; i < N; i++) {
    const rec = enN[i] ? trN[i] + '\u0001' + enN[i] + '\u0000' : trN[i] + '\u0000';
    recStr[i] = rec;
    normOff[i] = nlen;
    nlen += Buffer.byteLength(rec, 'utf8');
  }
  normOff[N] = nlen;
  const normBuf = Buffer.allocUnsafe(nlen);
  for (let i = 0; i < N; i++) normBuf.write(recStr[i], normOff[i], 'utf8');

  // Bayt frekansı: çalışma zamanında alt dizge aramasında iğnenin en nadir baytını çapa seçmek için
  const freq = new Array(256).fill(0);
  for (let i = 0; i < nlen; i++) freq[normBuf[i]]++;

  // order: trNorm'a göre; orderEn: enNorm'u farklı satırlar enNorm'a göre
  console.log('  sıralama (order / orderEn)…');
  const order = new Int32Array(N);
  for (let i = 0; i < N; i++) order[i] = i;
  order.sort((a, b) => (trN[a] < trN[b] ? -1 : trN[a] > trN[b] ? 1 : a - b));
  const enRows = [];
  for (let i = 0; i < N; i++) if (enN[i]) enRows.push(i);
  enRows.sort((a, b) => (enN[a] < enN[b] ? -1 : enN[a] > enN[b] ? 1 : a - b));
  const orderEn = Int32Array.from(enRows);
  const M = orderEn.length;

  // --- Kap serileştir ---
  // Türkçe çekirdek bölümler önce (açılışta okunur), İngilizce ek bölümler sonda
  // (Türkçe arayüzde açılışta ertelenir; arka planda yüklenir). normBuf hem tr hem en
  // normalize metnini taşıdığından alt dizge araması İngilizce adlarda da açılışta çalışır;
  // yalnızca İngilizce tam/ön-ek eşleşmesi (orderEn) ve İngilizce görünen ad (enBuf) ertelenir.
  const sections = [
    ['cids', Buffer.from(cids.buffer, cids.byteOffset, cids.byteLength)],
    ['dispOff', Buffer.from(dispOff.buffer, dispOff.byteOffset, dispOff.byteLength)],
    ['dispBuf', dispBuf],
    ['normOff', Buffer.from(normOff.buffer, normOff.byteOffset, normOff.byteLength)],
    ['normBuf', normBuf],
    ['order', Buffer.from(order.buffer, order.byteOffset, order.byteLength)],
    // --- İngilizce ek (sonda; Türkçe arayüzde ertelenir) ---
    ['enOff', Buffer.from(enOff.buffer, enOff.byteOffset, enOff.byteLength)],
    ['enBuf', enBuf],
    ['orderEn', Buffer.from(orderEn.buffer, orderEn.byteOffset, orderEn.byteLength)],
  ];
  // Bölümler gövde içinde 8 bayta hizalanır; başlık da 8'e tamamlanır. Böylece kap tek
  // ArrayBuffer'a açıldığında Int32/Uint32 görünümleri kopyasız doğrudan kurulabilir
  // (tipli dizi ofseti eleman boyutunun katı olmalı).
  const ALIGN = 8;
  const pad = (n) => (ALIGN - (n % ALIGN)) % ALIGN;
  const sec = {};
  let bodyLen = 0;
  const parts = [];
  for (const [name, buf] of sections) {
    const p = pad(bodyLen);
    if (p) { parts.push(Buffer.alloc(p)); bodyLen += p; }
    sec[name] = [bodyLen, buf.length];
    parts.push(buf);
    bodyLen += buf.length;
  }
  // v2: İngilizce bölümler sonda; enFrom = İngilizce ek bölümlerin gövde içindeki başlangıç ofseti
  // (base'e göre). Türkçe arayüz açılışta yalnızca [0, enFrom) aralığını kapsayan parçaları açar.
  let header = Buffer.from(JSON.stringify({ v: 2, n: N, m: M, sep: { field: 1, rec: 0 }, enFrom: sec.enOff[0], freq, sec }), 'utf8');
  // 8 (sihir+uzunluk) + başlık, 8'in katı olsun ki gövde ve bölüm ofsetleri hizalı kalsın
  const hpad = pad(8 + header.length);
  if (hpad) header = Buffer.concat([header, Buffer.alloc(hpad, 0x20)]); // boşlukla doldur (JSON hâlâ geçerli)
  const head = Buffer.alloc(8);
  head.write('XLI1', 0, 'latin1');
  head.writeUInt32LE(header.length, 4);
  const body = Buffer.concat([head, header, ...parts]);
  console.log(`  ham kap ${(body.length / 1e6).toFixed(1)} MB`);

  // GitHub 100 MB'tan büyük tek dosyayı reddeder; gövde parçalara bölünüp ayrı ayrı gzip'lenir.
  // Parça boyutu 48 MB (ham): sıkışmayan parçalar (sıralama dizileri) bile gzip sonrası <50 MB kalır.
  // Çalışma zamanı xl-idx.pak bildirimini okur, xl-idx{i}.pak parçalarını birleştirip tek tampona açar.
  const CHUNK = 48 * 1024 * 1024;
  // Önceki tek-dosya / eski parçaları temizle
  for (const f of fs.readdirSync(PACK)) if (/^xl-idx\d*\.pak$/.test(f)) fs.unlinkSync(path.join(PACK, f));
  const chunks = Math.ceil(body.length / CHUNK);
  let gzTotal = 0;
  for (let i = 0; i < chunks; i++) {
    const slice = body.subarray(i * CHUNK, Math.min(body.length, (i + 1) * CHUNK));
    const gz = zlib.gzipSync(slice, { level: 9 });
    gzTotal += gz.length;
    fs.writeFileSync(path.join(PACK, `xl-idx${i}.pak`), gz);
    process.stdout.write(`\r  parça ${i + 1}/${chunks} (${(gz.length / 1e6).toFixed(1)} MB)   `);
  }
  // Bildirim (xl-idx.pak): küçük gzip'li JSON — readPack('xl-idx') ile okunur
  const manifest = zlib.gzipSync(Buffer.from(JSON.stringify({ v: 1, n: N, m: M, chunks, chunkSize: CHUNK, rawLen: body.length }), 'utf8'), { level: 9 });
  fs.writeFileSync(path.join(PACK, 'xl-idx.pak'), manifest);
  console.log(`\r✓ xl-idx.pak + ${chunks} parça yazıldı: toplam ${(gzTotal / 1e6).toFixed(1)} MB (gzip), n=${N}, m=${M}        `);
  console.log(`  toplam ${((Date.now() - t0) / 1000).toFixed(1)} sn`);
}

main();
