#!/usr/bin/env node
/*
 * Kütüphanedeki tüm yapıları indirip çevrimdışı paketi (data/pack/) üretir.
 *
 * Biçim:
 *   data/pack/index.json   { entries: { anahtar: { s: "parça", id, kind, format } }, titles: [...] }
 *   data/pack/sNNN.pak     gzip'li JSON: { id: { data, meta, d2 }, ... }  (d2: 2B koordinatlar)
 *
 * Bir molekül açılınca yalnızca onun parçası okunur. İndirilen her yapı tools/.cache/pack/
 * altında saklanır; yeniden çalıştırınca yalnızca yeni girdiler indirilir.
 *
 * Kullanım: NODE_USE_ENV_PROXY=1 node tools/build_pack.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
require(path.join(ROOT, 'js/data/library.js'));
if (fs.existsSync(path.join(ROOT, 'js/data/library-ext.js'))) require(path.join(ROOT, 'js/data/library-ext.js'));
const Sources = require(path.join(ROOT, 'js/sources.js'));
const M3D = globalThis.M3D;

const OUT = path.join(ROOT, 'data/pack');
const CACHE = path.join(__dirname, '.cache/pack');
const SMALL_SHARD = 1024 * 1024;
const MACRO_SHARD = 4 * 1024 * 1024;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'x';

async function fetchEntry(query) {
  const m = query.match(/^(pdb|ligand|cid):(.+)$/i);
  if (!m) return Sources.loadName(query);
  const [, kind, id] = m;
  if (kind.toLowerCase() === 'pdb') return Sources.loadPDB(id);
  if (kind.toLowerCase() === 'ligand') return Sources.loadLigand(id);
  return Sources.loadCID(id);
}

async function getRecord(query) {
  const file = path.join(CACHE, `${slug(query)}.json`);
  if (fs.existsSync(file)) return { rec: JSON.parse(fs.readFileSync(file, 'utf8')), cached: true };
  let lastErr;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await fetchEntry(query);
      const rec = { kind: r.kind, format: r.format, data: r.data, meta: { ...r.meta, label: null } };
      fs.writeFileSync(file, JSON.stringify(rec));
      return { rec, cached: false };
    } catch (e) {
      lastErr = e;
      if (e.notFound) break;
      await sleep(2000 * (attempt + 1)); // sunucu yoğun: bekle ve yeniden dene
    }
  }
  throw lastErr;
}

/* ---------- PubChem toplu indirme (50 CID / istek) ---------- */
const PUG = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
const PROPS = [
  'Title', 'IUPACName', 'MolecularFormula', 'MolecularWeight', 'ExactMass', 'SMILES', 'InChIKey', 'XLogP', 'TPSA',
  'HBondDonorCount', 'HBondAcceptorCount', 'RotatableBondCount', 'Charge', 'HeavyAtomCount',
];

async function pugPost(pathPart, cids, asText) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(`${PUG}/compound/cid/${pathPart}`, {
        method: 'POST',
        body: new URLSearchParams({ cid: cids.join(',') }),
        signal: AbortSignal.timeout(60000),
      });
      if (res.status === 404) return asText ? '' : null;
      if (res.ok) return asText ? res.text() : res.json();
    } catch {
      /* yeniden dene */
    }
    await sleep(2000 * (attempt + 1));
  }
  throw new Error(`PubChem toplu istek başarısız: ${pathPart}`);
}

function splitSdf(text) {
  const map = {};
  for (const rec of text.split(/^\$\$\$\$\s*$/m)) {
    const body = rec.replace(/^\s*\n/, '');
    const cid = parseInt(body.split('\n')[0], 10);
    if (cid) map[cid] = body.trimEnd() + '\n$$$$\n';
  }
  return map;
}

async function batchPubChem(cids) {
  const todo = cids.filter((c) => !fs.existsSync(path.join(CACHE, `${slug(`cid:${c}`)}.json`)));
  console.log(`PubChem toplu indirme: ${todo.length} CID`);
  const missing3d = [];
  for (let i = 0; i < todo.length; i += 50) {
    const chunk = todo.slice(i, i + 50);
    const props = await pugPost(`property/${PROPS.join(',')}/JSON`, chunk);
    await sleep(250);
    const sdf3d = splitSdf(await pugPost('record/SDF?record_type=3d', chunk, true));
    await sleep(250);
    const desc = await pugPost('description/JSON', chunk);
    await sleep(250);
    const descByCid = {};
    for (const inf of desc?.InformationList?.Information || []) {
      if (inf.Description && !descByCid[inf.CID]) descByCid[inf.CID] = { text: inf.Description, source: inf.DescriptionSourceName || '' };
    }
    for (const pr of props?.PropertyTable?.Properties || []) {
      const meta = {
        source: 'PubChem', cid: pr.CID, title: pr.Title || `CID ${pr.CID}`, label: null, props: pr,
        description: descByCid[pr.CID] || null, conformer: 'pubchem3d', url: `https://pubchem.ncbi.nlm.nih.gov/compound/${pr.CID}`,
      };
      if (sdf3d[pr.CID]) {
        fs.writeFileSync(path.join(CACHE, `${slug(`cid:${pr.CID}`)}.json`), JSON.stringify({ kind: 'small', format: 'sdf', data: sdf3d[pr.CID], meta }));
      } else {
        missing3d.push(meta);
      }
    }
    console.log(`… toplu ${Math.min(i + 50, todo.length)}/${todo.length}`);
  }
  // 3B konformeri olmayanlar: CACTUS ile üret, olmazsa 2B
  console.log(`3B konformeri olmayan: ${missing3d.length} (CACTUS ile üretilecek)`);
  let k = 0;
  const worker = async () => {
    while (k < missing3d.length) {
      const meta = missing3d[k++];
      let data;
      try {
        const res = await fetch(`https://cactus.nci.nih.gov/chemical/structure/${encodeURIComponent(meta.props.SMILES)}/file?format=sdf&get3d=true`, { signal: AbortSignal.timeout(60000) });
        const text = res.ok ? await res.text() : '';
        if (/V2000|V3000/.test(text) && /M {2}END/.test(text)) {
          data = text;
          meta.conformer = 'generated';
        }
      } catch {
        /* 2B'ye düş */
      }
      if (!data) {
        data = splitSdf(await pugPost('record/SDF?record_type=2d', [meta.cid], true))[meta.cid];
        meta.conformer = '2d';
      }
      if (data) fs.writeFileSync(path.join(CACHE, `${slug(`cid:${meta.cid}`)}.json`), JSON.stringify({ kind: 'small', format: 'sdf', data, meta }));
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}

/* ---------- Boyut küçültme ---------- */
// SDF: yalnızca molblock (PubChem özellik blokları atılır)
function stripSdf(text) {
  const i = text.indexOf('M  END');
  return i < 0 ? text : text.slice(0, i + 6) + '\n$$$$\n';
}
// PDB: koordinat ve ikincil yapı kayıtları; NMR'da yalnızca ilk model
const PDB_KEEP = /^(ATOM  |HETATM|TER   |TER$|HELIX |SHEET |SSBOND|LINK  |CONECT|CRYST1|MODEL |ENDMDL|END)/;
function stripPdb(text) {
  const out = [];
  let models = 0;
  for (const line of text.split('\n')) {
    if (line.startsWith('MODEL ')) models++;
    if (models > 1) {
      if (line.startsWith('CONECT')) out.push(line);
      continue;
    }
    if (PDB_KEEP.test(line)) out.push(line);
  }
  return out.join('\n') + '\n';
}
function strip(rec) {
  if (rec.format === 'sdf') return stripSdf(rec.data);
  if (rec.format === 'pdb') return stripPdb(rec.data);
  return rec.data;
}

/* ---------- 2B koordinatlar (açık formül çizimi için) ---------- */
const CACHE2D = path.join(__dirname, '.cache/pack2d');
async function batch2D(cids) {
  fs.mkdirSync(CACHE2D, { recursive: true });
  const todo = cids.filter((c) => !fs.existsSync(path.join(CACHE2D, `${c}.mol`)));
  console.log(`2B koordinatlar: ${todo.length} CID indirilecek`);
  for (let i = 0; i < todo.length; i += 50) {
    const chunk = todo.slice(i, i + 50);
    const map = splitSdf(await pugPost('record/SDF?record_type=2d', chunk, true));
    for (const c of chunk) fs.writeFileSync(path.join(CACHE2D, `${c}.mol`), map[c] ? stripSdf(map[c]) : '');
    await sleep(250);
  }
}
async function d2ByInchikey(key) {
  const file = path.join(CACHE2D, `ik-${key}.mol`);
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8') || null;
  let text = '';
  try {
    const res = await fetch(`${PUG}/compound/inchikey/${key}/record/SDF?record_type=2d`, { signal: AbortSignal.timeout(30000) });
    if (res.ok) text = stripSdf(await res.text());
  } catch {
    /* yok say */
  }
  fs.writeFileSync(file, text);
  return text || null;
}

async function main() {
  fs.mkdirSync(CACHE, { recursive: true });
  const queries = [];
  for (const cat of M3D.LIBRARY) for (const g of cat.groups) for (const it of g.items) queries.push(it[1]);
  for (const q of Object.values(M3D.EXTRA_SYNONYMS)) queries.push(q);
  // Toplu eklenen PDB yapıları (07-toplu.txt) pakete girmez, RCSB'den çevrimiçi yüklenir:
  // hepsini gömmek .exe'yi ~100 MB büyütürdü. Elle seçilen 129 yapı pakette kalır.
  const bulkFile = path.join(__dirname, 'library_src/07-toplu.txt');
  const onlineOnly = new Set();
  if (fs.existsSync(bulkFile)) {
    for (const line of fs.readFileSync(bulkFile, 'utf8').split('\n')) {
      const q = line.split('|')[0].trim();
      if (/^pdb:/i.test(q)) onlineOnly.add(q);
    }
  }
  const unique = [...new Set(queries)].filter((q) => !onlineOnly.has(q));
  if (onlineOnly.size) console.log(`Çevrimiçi yüklenecek (pakete girmeyen) PDB: ${onlineOnly.size}`);
  await batchPubChem(unique.filter((q) => /^cid:\d+$/i.test(q)).map((q) => Number(q.slice(4))));

  const records = [];
  let failed = 0;
  let fetched = 0;
  for (const [i, q] of unique.entries()) {
    try {
      const { rec, cached } = await getRecord(q);
      records.push({ q, rec });
      if (!cached) {
        fetched++;
        await sleep(300); // PubChem: saniyede ≤5 istek
      }
    } catch (e) {
      failed++;
      console.log(`HATA ${q.padEnd(34)} ${e.message}`);
    }
    if ((i + 1) % 100 === 0) console.log(`… ${i + 1}/${unique.length} (indirilen ${fetched})`);
  }

  // 2B koordinatlar: CID'li olanlar toplu, ligandlar InChIKey ile
  await batch2D([...new Set(records.map((r) => r.rec.meta.cid).filter(Boolean))]);
  for (const r of records) {
    if (r.rec.kind !== 'small') continue;
    const m = r.rec.meta;
    if (m.conformer === '2d') r.d2 = stripSdf(r.rec.data);
    else if (m.cid) r.d2 = fs.readFileSync(path.join(CACHE2D, `${m.cid}.mol`), 'utf8') || null;
    else if (m.props && m.props.InChIKey) r.d2 = await d2ByInchikey(m.props.InChIKey);
  }
  console.log(`2B koordinatı olan küçük molekül: ${records.filter((r) => r.d2).length}/${records.filter((r) => r.rec.kind === 'small').length}`);

  // Parçalara böl: önce küçük moleküller, sonra makromoleküller
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const entries = {};
  const titles = new Set();
  let shardNo = 0;
  let shard = {};
  let shardSize = 0;
  const flush = () => {
    if (!Object.keys(shard).length) return;
    // gzip ile sıkıştırılır; uygulama DecompressionStream ile açar
    fs.writeFileSync(path.join(OUT, `s${String(shardNo).padStart(3, '0')}.pak`), zlib.gzipSync(JSON.stringify(shard), { level: 9 }));
    shardNo++;
    shard = {};
    shardSize = 0;
  };
  const conformers = {};
  for (const kind of ['small', 'macro']) {
    const limit = kind === 'small' ? SMALL_SHARD : MACRO_SHARD;
    for (const { q, rec, d2 } of records.filter((r) => (r.rec.kind === 'macro') === (kind === 'macro'))) {
      const data = strip(rec);
      const size = data.length + (d2 ? d2.length : 0) + JSON.stringify(rec.meta).length;
      if (shardSize && shardSize + size > limit) flush();
      const id = slug(q);
      shard[id] = d2 ? { data, meta: rec.meta, d2 } : { data, meta: rec.meta };
      shardSize += size;
      const ref = { s: `s${String(shardNo).padStart(3, '0')}`, id, kind: rec.kind, format: rec.format };
      const key = q.toLowerCase();
      entries[key] = ref;
      if (rec.meta.cid) entries[`cid:${rec.meta.cid}`] = entries[`cid:${rec.meta.cid}`] || ref;
      if (rec.meta.title && rec.kind === 'small') {
        const t = rec.meta.title.toLowerCase();
        entries[t] = entries[t] || ref;
        titles.add(rec.meta.title);
      }
      conformers[rec.meta.conformer || rec.format] = (conformers[rec.meta.conformer || rec.format] || 0) + 1;
    }
    flush();
  }

  const index = { version: 2, built: new Date().toISOString().slice(0, 10), entries, titles: [...titles].sort() };
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index));
  const bytes = fs.readdirSync(OUT).reduce((s, f) => s + fs.statSync(path.join(OUT, f)).size, 0);
  console.log(`\n${records.length}/${unique.length} yapı, ${failed} hata, ${shardNo} parça, ${(bytes / 1048576).toFixed(1)} MB`);
  console.log('Koordinat kaynağı:', JSON.stringify(conformers));
  require('./build_smiles').buildSmilesIndex(); // yapı araması dizini (data/pack/smiles.json)
  require('./build_names').buildNames(); // İngilizce arayüz adları (data/pack/names-en.json)
  if (failed) process.exitCode = 1;
}

main();
