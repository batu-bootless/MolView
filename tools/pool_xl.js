#!/usr/bin/env node
/*
 * Genişletilmiş kütüphane (XL) aday havuzu — toplu PubChem dosyalarından (REST yok).
 *
 *   Havuz = PubMed'de geçen bileşikler (CID-PMID, ~2,6M) ∪ en çok patentli bileşikler
 *   (CID-Patent) → hedef sayıya (vars. 3,6M) kadar. Mevcut kütüphane CID'leri atlanır.
 *   SMILES ve adlar CID-sıralı toplu dosyalardan süzülür → candidates.ndjson.
 *   Molekül kütlesi/formülü/ağır atom sayısı build_xl.js'de SMILES'tan hesaplanır.
 *
 * Girdi (tools/.cache/xl/): CID-PMID.gz, CID-MeSH, CID-Patent.gz, CID-SMILES.gz, CID-Title.gz
 * Çıktı: tools/.cache/xl/candidates.ndjson  (satır: {CID, SMILES, Title, mesh})
 *
 * Kullanım: node --max-old-space-size=8192 tools/pool_xl.js [hedef]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const readline = require('readline');

const ROOT = path.join(__dirname, '..');
const CACHE = path.join(__dirname, '.cache/xl');
const TARGET = Number(process.argv[2]) || 3_600_000;
const MAXCID = 185_000_000; // PubChem CID üst sınırı (pay bırakılmış)

function lineStream(file, gz) {
  const raw = fs.createReadStream(file);
  return readline.createInterface({ input: gz ? raw.pipe(zlib.createGunzip()) : raw, crlfDelay: Infinity });
}

function existingCids() {
  const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/pack/index.json'), 'utf8'));
  const set = new Set();
  for (const k of Object.keys(idx.entries)) if (k.startsWith('cid:')) set.add(Number(k.slice(4)));
  return set;
}

function meshMap() {
  const m = new Map();
  for (const line of fs.readFileSync(path.join(CACHE, 'CID-MeSH'), 'utf8').split('\n')) {
    const [cid, ...terms] = line.split('\t');
    if (cid && terms.length) m.set(Number(cid), terms[0]);
  }
  return m;
}

// CID → PubMed makale sayısı (önceden üretilmiş pmid-counts.tsv: "sayı \t CID")
function pmidCounts() {
  const m = new Map();
  const tsv = path.join(CACHE, 'pmid-counts.tsv');
  for (const line of fs.readFileSync(tsv, 'utf8').split('\n')) {
    const tab = line.indexOf('\t');
    if (tab > 0) m.set(Number(line.slice(tab + 1)), Number(line.slice(0, tab)));
  }
  return m;
}

// CID-Patent.gz → her CID için patent sayısı (Uint8, 255'te doyar). Bellek: ~185 MB.
async function patentCounts() {
  const arr = new Uint8Array(MAXCID);
  let n = 0;
  for await (const line of lineStream(path.join(CACHE, 'CID-Patent.gz'), true)) {
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    const cid = Number(line.slice(0, tab));
    if (cid > 0 && cid < MAXCID && arr[cid] < 255) arr[cid]++;
    if (++n % 50_000_000 === 0) console.log(`  patent satırı ${n}…`);
  }
  console.log(`CID-Patent: ${n} satır işlendi`);
  return arr;
}

async function main() {
  const t0 = Date.now();
  console.log('Mevcut kütüphane, MeSH, PubMed sayıları okunuyor…');
  const have = existingCids();
  const mesh = meshMap();
  const pmid = pmidCounts();
  console.log(`  mevcut CID: ${have.size}, MeSH: ${mesh.size}, PubMed'li: ${pmid.size}`);

  // Havuz: önce PubMed'de geçen bileşikler (MeSH önce, sonra makale sayısı)
  const pool = new Set();
  const ranked = [...pmid.keys()].filter((c) => !have.has(c));
  ranked.sort((a, b) => (mesh.has(b) ? 1 : 0) - (mesh.has(a) ? 1 : 0) || (pmid.get(b) - pmid.get(a)) || a - b);
  for (const c of ranked) {
    if (pool.size >= TARGET) break;
    pool.add(c);
  }
  console.log(`PubMed havuzu: ${pool.size}`);

  // Eksik kalan → en çok patentli bileşiklerle tamamla
  let need = TARGET - pool.size;
  if (need > 0) {
    console.log(`Patent verisi okunuyor (eksik ${need})…`);
    const pc = await patentCounts();
    // Eşik histogramı: kaç CID (havuzda/mevcutta olmayan) her patent sayısında
    const hist = new Uint32Array(256);
    for (let cid = 1; cid < MAXCID; cid++) {
      const c = pc[cid];
      if (c >= 2 && !pool.has(cid) && !have.has(cid)) hist[c]++;
    }
    let thr = 255;
    let acc = 0;
    for (let k = 255; k >= 2; k--) { acc += hist[k]; if (acc >= need) { thr = k; break; } thr = k; }
    console.log(`Patent eşiği: ≥${thr} (bu eşikte ~${acc} aday)`);
    // Eşik üstü patentli CID'leri (patent sayısına göre) ekle
    const extra = [];
    for (let cid = 1; cid < MAXCID; cid++) {
      const c = pc[cid];
      if (c >= thr && !pool.has(cid) && !have.has(cid)) extra.push(cid);
    }
    extra.sort((a, b) => pc[b] - pc[a] || a - b);
    for (const c of extra) { if (pool.size >= TARGET) break; pool.add(c); }
    console.log(`Patentle tamamlandı: havuz ${pool.size}`);
  }

  // 1. geçiş: havuzdaki CID'ler için adlar (CID-Title.gz, CID-sıralı)
  console.log('Adlar süzülüyor (CID-Title.gz)…');
  const title = new Map();
  let tn = 0;
  for await (const line of lineStream(path.join(CACHE, 'CID-Title.gz'), true)) {
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    const cid = Number(line.slice(0, tab));
    if (pool.has(cid)) title.set(cid, line.slice(tab + 1));
    if (++tn % 20_000_000 === 0) console.log(`  başlık ${tn}…`);
  }
  console.log(`  havuzdaki adlı CID: ${title.size}`);

  // 2. geçiş: SMILES (CID-SMILES.gz) + ad → candidates.ndjson
  console.log('SMILES süzülüyor ve candidates.ndjson yazılıyor…');
  const fd = fs.openSync(path.join(CACHE, 'candidates.ndjson'), 'w');
  let written = 0;
  let buf = [];
  let sn = 0;
  for await (const line of lineStream(path.join(CACHE, 'CID-SMILES.gz'), true)) {
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    const cid = Number(line.slice(0, tab));
    const t = title.get(cid);
    if (t === undefined) continue; // havuzda değil ya da adsız
    buf.push(JSON.stringify({ CID: cid, SMILES: line.slice(tab + 1), Title: t, mesh: mesh.get(cid) || null }));
    if (buf.length >= 20000) { fs.writeSync(fd, buf.join('\n') + '\n'); written += buf.length; buf = []; }
    if (++sn % 20_000_000 === 0) console.log(`  smiles ${sn}… yazılan ${written}`);
  }
  if (buf.length) { fs.writeSync(fd, buf.join('\n') + '\n'); written += buf.length; }
  fs.closeSync(fd);
  console.log(`candidates.ndjson: ${written} kayıt · ${Math.round((Date.now() - t0) / 1000)} sn`);
}

main().catch((e) => { console.error(e); process.exit(1); });
