#!/usr/bin/env node
/*
 * Genişletilmiş kütüphane (XL) adayları: PubChem'de en çok çalışılan küçük moleküller.
 *
 *   1. CID-MeSH (MeSH başlığı olan ~91 bin bileşik) + CID-PMID (PubMed bağlantı sayısı) indirilir
 *   2. Sıralama: MeSH'te olanlar önce, sonra PubMed bağlantı sayısı
 *   3. Mevcut kütüphanedeki CID'ler atlanır; adayların PubChem özellikleri 1000'lik toplu
 *      isteklerle alınır (önbellek: tools/.cache/xl/props/)
 *   4. tools/.cache/xl/candidates.ndjson → tools/build_xl.js süzer, sınıflar ve paketler
 *
 * Kullanım: NODE_USE_ENV_PROXY=1 node tools/fetch_xl.js [aday_sayısı]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const readline = require('readline');

const ROOT = path.join(__dirname, '..');
const CACHE = path.join(__dirname, '.cache/xl');
const PROPS_DIR = path.join(CACHE, 'props');
const FTP = 'https://ftp.ncbi.nlm.nih.gov/pubchem/Compound/Extras';
const PUG = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
const PROPS = ['Title', 'SMILES', 'MolecularFormula', 'MolecularWeight', 'HeavyAtomCount', 'Charge', 'ConformerCount3D'];
const TARGET = Number(process.argv[2]) || 1250000;
const BATCH = 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function download(name) {
  const file = path.join(CACHE, name);
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return file;
  console.log(`İndiriliyor: ${name}`);
  const res = await fetch(`${FTP}/${name}`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return file;
}

async function readMeSH() {
  const map = new Map();
  for (const line of fs.readFileSync(await download('CID-MeSH'), 'utf8').split('\n')) {
    const [cid, ...terms] = line.split('\t');
    if (cid && terms.length) map.set(Number(cid), terms[0]);
  }
  return map;
}

// CID → PubMed makale sayısı (CID-PMID.gz satırları: CID \t PMID \t tür)
async function readPmidCounts() {
  // Tüm sayılar (sayı \t CID): ilk çalıştırmada CID-PMID.gz'den üretilir
  const tsv = path.join(CACHE, 'pmid-counts.tsv');
  if (fs.existsSync(tsv)) {
    const m = new Map();
    for (const line of fs.readFileSync(tsv, 'utf8').split('\n')) {
      const tab = line.indexOf('\t');
      if (tab > 0) m.set(Number(line.slice(tab + 1)), Number(line.slice(0, tab)));
    }
    return m;
  }
  const cacheFile = path.join(CACHE, 'pmid-counts.json');
  if (fs.existsSync(cacheFile)) return new Map(JSON.parse(fs.readFileSync(cacheFile, 'utf8')));
  const counts = new Map();
  const rl = readline.createInterface({ input: fs.createReadStream(await download('CID-PMID.gz')).pipe(zlib.createGunzip()), crlfDelay: Infinity });
  for await (const line of rl) {
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    const cid = Number(line.slice(0, tab));
    counts.set(cid, (counts.get(cid) || 0) + 1);
  }
  fs.writeFileSync(tsv, [...counts].map(([cid, n]) => `${n}\t${cid}`).join('\n'));
  return counts;
}

function existingCids() {
  const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/pack/index.json'), 'utf8'));
  const set = new Set();
  for (const k of Object.keys(idx.entries)) if (k.startsWith('cid:')) set.add(Number(k.slice(4)));
  return set;
}

async function fetchBatch(cids, n) {
  const file = path.join(PROPS_DIR, `${String(n).padStart(4, '0')}.json`);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const res = await fetch(`${PUG}/compound/cid/property/${PROPS.join(',')}/JSON`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `cid=${cids.join(',')}`,
        signal: AbortSignal.timeout(90000),
      });
      if (res.status === 503 || res.status === 429) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const rows = (await res.json()).PropertyTable.Properties;
      fs.writeFileSync(file, JSON.stringify(rows));
      return rows;
    } catch (e) {
      console.log(`  parti ${n}, deneme ${attempt}: ${e.message}`);
      await sleep(2000 * attempt);
    }
  }
  throw new Error(`parti ${n} alınamadı`);
}

async function main() {
  fs.mkdirSync(PROPS_DIR, { recursive: true });
  const mesh = await readMeSH();
  const pmid = await readPmidCounts();
  const have = existingCids();
  console.log(`MeSH: ${mesh.size}, PubMed bağlantılı: ${pmid.size}, mevcut kütüphane CID: ${have.size}`);

  const score = (cid) => (mesh.has(cid) ? 1e6 : 0) + (pmid.get(cid) || 0);
  const pool = new Set([...mesh.keys()]);
  for (const [cid] of pmid) pool.add(cid); // en az bir PubMed makalesi
  const ranked = [...pool].filter((c) => !have.has(c)).sort((a, b) => score(b) - score(a) || a - b).slice(0, TARGET);
  console.log(`Aday: ${ranked.length} (MeSH'te olan: ${ranked.filter((c) => mesh.has(c)).length})`);

  const batches = [];
  for (let i = 0; i < ranked.length; i += BATCH) batches.push(ranked.slice(i, i + BATCH));
  let next = 0;
  let got = 0;
  const t0 = Date.now();
  async function worker() {
    while (next < batches.length) {
      const n = next++;
      got += (await fetchBatch(batches[n], n)).length;
      if (n % 20 === 0) console.log(`  ${Math.min((n + 1) * BATCH, ranked.length)}/${ranked.length} · ${Math.round((Date.now() - t0) / 1000)} sn`);
      await sleep(250); // PubChem: saniyede en çok 5 istek
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  // Sıralı NDJSON (satır başına bir aday; 1 milyonu aşan listede tek dev JSON dizesinden kaçınılır)
  const fd = fs.openSync(path.join(CACHE, 'candidates.ndjson'), 'w');
  let written = 0;
  for (let n = 0; n < batches.length; n++) {
    const rows = await fetchBatch(batches[n], n);
    const byCid = new Map(rows.map((r) => [r.CID, r]));
    const lines = [];
    for (const cid of batches[n]) {
      const r = byCid.get(cid);
      if (r) lines.push(JSON.stringify({ ...r, mesh: mesh.get(cid) || null, pmid: pmid.get(cid) || 0 }));
    }
    if (lines.length) fs.writeSync(fd, lines.join('\n') + '\n');
    written += lines.length;
  }
  fs.closeSync(fd);
  console.log(`candidates.ndjson: ${written} kayıt (${got} özellik satırı)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
