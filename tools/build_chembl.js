#!/usr/bin/env node
'use strict';
/*
 * ChEMBL adlı + klinik/onaylı bileşikleri genişletilmiş kütüphaneye KATAR (yeniden paketler).
 *
 *   Girdi : data/pack/xl.pak + xl-s{i}.pak + xl-n{i}.pak   (mevcut kütüphane)
 *           tools/.cache/chembl/chembl_37_chemreps.txt.gz  (ChEMBL yapıları: id, SMILES, InChI, InChIKey)
 *           tools/.cache/chembl/named.ndjson               (ad + klinik faz üst verisi — fetch_chembl.js)
 *   Çıktı : xl.pak + xl-s{i}.pak + xl-n{i}.pak             (ChEMBL satırları eklenmiş)
 *   Sonra : npm run build:xl-index && npm run build:xl-fp  (dizin + parmak izleri yeniden)
 *
 * ChEMBL bileşikleri PubChem CID taşımaz; çakışmayı önlemek için CID = CHEMBL_OFFSET + sayısal kimlik
 * (uygulama bu aralığı "ChEMBL n" olarak gösterir, ayrı kaynak). Yalnızca mevcut kütüphanede OLMAYAN
 * (kanonik SMILES'e göre) ve adı/yapısı geçerli bileşikler eklenir; tuzlarda en büyük parça alınır.
 *
 * Veri ChEMBL'dendir (EMBL-EBI, sürüm 37), CC-BY 3.0; atıf Lisanslar ekranında, ChEMBL kimlikleri korunur.
 *
 * Çalıştırma: node --max-old-space-size=12288 tools/build_chembl.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const readline = require('readline');
const { translit } = require('./build_library');

const ROOT = path.join(__dirname, '..');
const PACK = path.join(ROOT, 'data/pack');
const CACHE = path.join(__dirname, '.cache/chembl');
const CHEMBL_OFFSET = 200000000; // CID ad alanı: ChEMBL sayısal kimlik + 2e8 (PubChem CID'leriyle çakışmaz, < 2^28)
const GROUP_SIZE = 1000;
const SHARD = 100000;
const MAX_NAME = Number(process.env.XL_MAX_NAME) || 140;
const DRUG = 'İlaçlar';

// Yeni sınıflar (mevcut sınıfların SONUNA eklenir; uygulama bunları g.cat ile İlaçlar'a bağlar).
// Arayüz markasız (ev kuralı): kaynak atfı yalnızca Lisanslar ekranında.
const CHEMBL_CLASSES = [
  { c: DRUG, t: 'Klinik ve onaylı ilaçlar', e: 'Clinical and approved drugs' }, // max_phase >= 1
  { c: DRUG, t: 'Biyoaktif araştırma bileşikleri', e: 'Bioactive research compounds' }, // diğer adlı
];

/* ---------- Dışlama (build_xl.js ile aynı) ---------- */
const BLOCK_NAME = /\b(sarin|soman|tabun|cyclosarin|VX|VR|novichok|A-23[024]|mustard|lewisite|ricin|abrin|chloropicrin|phosgene|BZ|quinuclidinyl benzilate|diphosgene|adamsite|cyanogen chloride|nerve agent)\b/i;
const EXPLOSIVE_NAME = /\b(trinitro|tetranitro|pentanitro|hexanitro|octanitro|azide|picrate|picric|fulminate|nitroglycerin|RDX|HMX|PETN|TATP|HMTD|TATB|tetryl|hexogen|octogen|cyclonite|CL-20|nitrocellulose|explosive)\b/i;
const BLOCK_SMARTS = [
  ['P(=O)F'], ['P(=O)C#N'], ['P(=O)SCCN'], ['ClCCSCCCl'], ['ClCCN(CCCl)C'], ['Cl[As]'],
];
const NITRO = '[$([N+](=O)[O-]),$(N(=O)=O)]';
const PEROXIDE = '[OX2][OX2]';

const CODE_LIKE = /^[A-Z][A-Za-z]{0,4}[\s-]?\d[\d,.\-]*[A-Za-z]?$/;

function matchCase(orig, tr) {
  const SEP = /([\s\-(),[\]{}:;'′]+)/;
  const a = orig.split(SEP);
  const b = tr.split(SEP);
  if (a.length !== b.length) return tr;
  return b.map((w, i) => {
    const o = a[i];
    if (!w || !o || SEP.test(w)) return w;
    const oc = o.charAt(0);
    if (oc === oc.toLowerCase() && oc !== oc.toUpperCase()) return w.charAt(0).toLocaleLowerCase('tr') + w.slice(1);
    return w;
  }).join('');
}

function sortKey(name) {
  let k = name;
  for (let i = 0; i < 4; i++) {
    k = k
      .replace(/^[^\p{L}]+/u, '')
      .replace(/^(?:[NOSLDRZEPC]|alfa|beta|gama|delta|omega|cis|trans|endo|ekzo|exo|sek|ter|tert|izo|neo|nor|bis|tris)(?=[\d,'′]*[-)])[\d,'′]*[-)]+/iu, '')
      .replace(/^[Α-ω](?=[\d,'′]*[-)])[\d,'′]*[-)]+/u, '')
      .replace(/^\([^)]{0,12}\)-?/u, '');
  }
  k = k.replace(/^.*?(?=[A-Za-zÇĞİÖŞÜçğıöşü]{3})/su, '');
  return k || name;
}

function molStats(m) {
  const mb = m.get_molblock();
  const lines = mb.split('\n');
  const na = parseInt((lines[3] || '').slice(0, 3), 10) || 0;
  const el = new Set();
  let hac = 0;
  for (let i = 0; i < na; i++) {
    const e = (lines[4 + i] || '').slice(31, 34).trim();
    if (!e) continue;
    el.add(e);
    if (e !== 'H') hac++;
  }
  return { hac, el };
}

const readPak = (name) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PACK, `${name}.pak`))).toString('utf8'));

async function main() {
  const RD = await require('@rdkit/rdkit')();
  RD.disable_logging();
  const q = (s) => RD.get_qmol(s);
  const Qblock = BLOCK_SMARTS.map(([s]) => q(s));
  const Qnitro = q(NITRO);
  const Qperox = q(PEROXIDE);
  const has = (m, qm) => { const r = m.get_substruct_match(qm); return !!r && r !== '{}'; };
  const count = (m, qm) => { const r = m.get_substruct_matches(qm); if (!r || r === '{}') return 0; const l = JSON.parse(r); return Array.isArray(l) ? l.length : 1; };

  // --- Mevcut kütüphaneyi oku ---
  const meta = readPak('xl');
  if (!meta || meta.v !== 3) throw new Error('xl.pak okunamadı / sürüm uyumsuz');
  console.log(`Mevcut kütüphane: ${meta.total} satır, ${meta.classes.length} sınıf, ${meta.shards} parça`);
  const existRows = []; // { cid, tr, en, smi, clsIdx, key }
  // Satır sırasıyla cid/ad/SMILES birleştir
  const names = []; const smis = [];
  for (let s = 0; s < meta.shards; s++) {
    for (const [cid, tr, en] of readPak(`xl-n${s}`)) names.push([cid, tr, en]);
    for (const [, smi] of readPak(`xl-s${s}`)) smis.push(smi);
  }
  if (names.length !== meta.total || smis.length !== meta.total) throw new Error(`satır sayısı uyumsuz n=${names.length} s=${smis.length} total=${meta.total}`);
  // groups → her satırın sınıf dizini
  const rowCls = new Int32Array(meta.total);
  let gi = 0;
  for (const g of meta.groups) { for (let k = 0; k < g.n; k++) rowCls[gi++] = g.k; }
  if (gi !== meta.total) throw new Error(`groups toplamı ${gi} ≠ total ${meta.total}`);
  const haveCanon = new Set();
  const haveName = new Set();
  for (let i = 0; i < meta.total; i++) {
    const [cid, tr, en] = names[i];
    const smi = smis[i];
    haveCanon.add(smi);
    haveName.add(tr.toLowerCase());
    if (en && typeof en === 'string') haveName.add(en.toLowerCase());
    existRows.push({ cid, tr, en, smi, clsIdx: rowCls[i], key: sortKey(tr) });
  }
  console.log(`Mevcut kanonik SMILES: ${haveCanon.size}`);

  // --- ChEMBL üst verisi (ad + klinik faz) ---
  const meds = new Map(); // CHEMBLxxx → { name, phase }
  for (const line of fs.readFileSync(path.join(CACHE, 'named.ndjson'), 'utf8').split('\n')) {
    if (!line) continue;
    const r = JSON.parse(line);
    meds.set(r.id, r);
  }
  console.log(`ChEMBL üst verisi: ${meds.size} bileşik`);

  // --- chemreps akışı: istenen kimlikler için SMILES ---
  const chemFile = path.join(CACHE, 'chembl_37_chemreps.txt.gz');
  const rl = readline.createInterface({ input: fs.createReadStream(chemFile).pipe(zlib.createGunzip()), crlfDelay: Infinity });
  const seenCanon = new Set();
  const seenName = new Set();
  const newRows = [];
  const why = {};
  const drop = (k) => { why[k] = (why[k] || 0) + 1; };
  let scanned = 0; let first = true;
  const largestFragment = (smi) => {
    if (!smi.includes('.')) return smi;
    let best = ''; let bestN = -1;
    for (const f of smi.split('.')) {
      const n = (f.match(/[A-Za-z]/g) || []).length;
      if (n > bestN) { bestN = n; best = f; }
    }
    return best;
  };

  for await (const line of rl) {
    if (first) { first = false; if (/^chembl_id/i.test(line)) continue; } // başlık
    if (!line) continue;
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    const id = line.slice(0, tab);
    const rec = meds.get(id);
    if (!rec) continue; // yalnızca adlı/klinik set
    if (++scanned % 100000 === 0) console.log(`  chemreps tarandı, eşleşen işlendi ${newRows.length}`);
    const rest = line.slice(tab + 1);
    const t2 = rest.indexOf('\t');
    let smi = (t2 < 0 ? rest : rest.slice(0, t2)).trim();
    if (!smi) { drop('smiles yok'); continue; }
    smi = largestFragment(smi);
    if (/\[\d+[A-Z]/.test(smi)) { drop('izotop'); continue; }
    let name = (rec.name || '').trim();
    if (!name || name.length > MAX_NAME || /^\d+$/.test(name)) { drop('ad'); continue; }
    if (BLOCK_NAME.test(name) || EXPLOSIVE_NAME.test(name)) { drop('dışlanan ad'); continue; }
    let m = null;
    try {
      m = RD.get_mol(smi);
      if (!m || !m.is_valid()) { drop('okunamadı'); continue; }
      const { hac, el } = molStats(m);
      if (hac < 2 || hac > 100) { drop('boyut'); continue; }
      const carbonFree = !el.has('C');
      if (carbonFree) { drop('karbonsuz'); continue; } // ChEMBL biyoaktifleri organik; karbonsuzları atla
      if (Qblock.some((qm) => has(m, qm))) { drop('dışlanan yapı'); continue; }
      if (count(m, Qnitro) >= 3 || count(m, Qperox) >= 2) { drop('patlayıcı benzeri'); continue; }
      const canon = m.get_smiles();
      if (!canon) { drop('kanonik yok'); continue; }
      if (haveCanon.has(canon) || seenCanon.has(canon)) { drop('kütüphanede/aynı yapı'); continue; }
      const nk = name.toLowerCase();
      if (haveName.has(nk) || seenName.has(nk)) { drop('aynı ad'); continue; }
      seenCanon.add(canon);
      seenName.add(nk);
      const num = Number((id.match(/(\d+)/) || [])[1]);
      if (!num || num <= 0) { drop('kimlik'); continue; }
      const en = name.charAt(0).toUpperCase() + name.slice(1);
      let tr = CODE_LIKE.test(name) ? name : matchCase(name, translit(name));
      tr = tr.charAt(0).toLocaleUpperCase('tr') + tr.slice(1);
      const clsIdx = meta.classes.length + ((rec.phase != null && rec.phase >= 1) ? 0 : 1);
      newRows.push({ cid: CHEMBL_OFFSET + num, tr, en: en === tr ? 0 : en, smi: canon, clsIdx, key: sortKey(tr) });
    } catch (e) {
      drop('işlem hatası');
    } finally {
      if (m) m.delete();
    }
  }
  const nDrug = newRows.filter((r) => r.clsIdx === meta.classes.length).length;
  console.log(`ChEMBL eklenen: ${newRows.length} (klinik/onaylı ${nDrug}, biyoaktif ${newRows.length - nDrug}) · dışlanan ${JSON.stringify(why)}`);

  // --- Birleştir + yeniden grupla + yaz ---
  if (process.env.CHEMBL_DRY === '1') {
    console.log(`[DRY] yeni toplam olurdu: ${meta.total + newRows.length} (mevcut ${meta.total} + ChEMBL ${newRows.length}); paketler yazılmadı`);
    return;
  }
  const classes = meta.classes.concat(CHEMBL_CLASSES);
  const allRows = existRows.concat(newRows);
  writeOutput(allRows, classes);
}

function writeOutput(rows, classes) {
  const coll = new Intl.Collator('tr', { sensitivity: 'base', numeric: true });
  const initial = (s) => {
    const c = (s.match(/[\p{L}]/u) || ['#'])[0].toLocaleUpperCase('tr');
    return /[A-ZÇĞİÖŞÜ]/.test(c) ? c : '#';
  };
  const byCls = new Map();
  for (const r of rows) { if (!byCls.has(r.clsIdx)) byCls.set(r.clsIdx, []); byCls.get(r.clsIdx).push(r); }
  const outRows = [];
  const groups = [];
  const outClasses = [];
  const clsRemap = new Map(); // eski sınıf dizini → yeni (yalnızca dolu sınıflar yazılır)
  for (let ci = 0; ci < classes.length; ci++) {
    const list = byCls.get(ci);
    if (!list || !list.length) continue;
    for (const r of list) r.lk = r.key.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, '');
    list.sort((a, b) => coll.compare(a.lk, b.lk) || coll.compare(a.key, b.key) || coll.compare(a.tr, b.tr));
    const k0 = outClasses.push(classes[ci]) - 1;
    clsRemap.set(ci, k0);
    const parts = Math.ceil(list.length / GROUP_SIZE);
    const labels = new Set();
    for (let k = 0; k < parts; k++) {
      const chunk = list.slice(k * GROUP_SIZE, (k + 1) * GROUP_SIZE);
      const words = chunk.map((r) => r.lk).filter((w) => w && initial(w) !== '#');
      const w0 = (words[0] || '#').toLocaleLowerCase('tr');
      const w1 = (words[words.length - 1] || '#').toLocaleLowerCase('tr');
      let L = 1;
      while (L < 8 && w0.slice(0, L) === w1.slice(0, L)) L++;
      const cap = (w) => w.charAt(0).toLocaleUpperCase('tr') + w.slice(1, L);
      const base = parts > 1 ? `${cap(w0)}–${cap(w1)}` : '';
      let r = base;
      for (let n = 2; labels.has(r); n++) r = `${base} ${n}`;
      labels.add(r);
      groups.push({ k: k0, r, n: chunk.length });
      for (const x of chunk) outRows.push(x);
    }
    console.log(`  ${classes[ci].c} › ${classes[ci].t}: ${list.length}`);
  }

  for (const f of fs.readdirSync(PACK)) if (/^xl(-[ns]\d+)?\.pak$/.test(f)) fs.unlinkSync(path.join(PACK, f));
  const shards = Math.ceil(outRows.length / SHARD);
  const write = (name, obj) => { const gz = zlib.gzipSync(JSON.stringify(obj), { level: 9 }); fs.writeFileSync(path.join(PACK, name), gz); return gz.length; };
  let bytes = 0;
  for (let s = 0; s < shards; s++) {
    const part = outRows.slice(s * SHARD, (s + 1) * SHARD);
    bytes += write(`xl-n${s}.pak`, part.map((x) => [x.cid, x.tr, x.en]));
    bytes += write(`xl-s${s}.pak`, part.map((x) => [x.cid, x.smi]));
  }
  const meta = { v: 3, built: new Date().toISOString().slice(0, 10), total: outRows.length, shard: SHARD, shards, classes: outClasses, groups };
  bytes += write('xl.pak', meta);
  console.log(`xl: ${outRows.length} yapı, ${outClasses.length} sınıf, ${groups.length} grup, ${shards}×2 parça · ${(bytes / 1048576).toFixed(1)} MB gzip`);
}

main().catch((e) => { console.error(e); process.exit(1); });
