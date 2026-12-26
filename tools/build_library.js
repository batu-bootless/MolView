#!/usr/bin/env node
/*
 * tools/library_src/*.txt listelerinden js/data/library-ext.js dosyasını üretir.
 *
 *  1. Her İngilizce adı PubChem'de CID'ye çözer (sonuçlar tools/.cache/ içinde saklanır)
 *  2. Çekirdek kütüphane (library.js) ve birbirleriyle tekrarları ayıklar (CID / PDB kimliğine göre)
 *  3. Türkçe adı belirler: listedeki ad → Wikidata Türkçe etiketi → kurallı otomatik çeviri
 *  4. Sorguları kalıcı kimliklere çevirir (cid:NNN, pdb:XXXX, ligand:XXX)
 *
 * Kullanım: NODE_USE_ENV_PROXY=1 node tools/build_library.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { translit, capitalizeTr } = require('../js/translit'); // ad çevirisi uygulamayla ortak

const ROOT = path.join(__dirname, '..');
const SRC = path.join(__dirname, 'library_src');
const CACHE_DIR = path.join(__dirname, '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'resolve.json');
const OUT = path.join(ROOT, 'js/data/library-ext.js');
const PUG = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
const UA = 'molview-library-builder/0.2';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(CACHE_DIR, { recursive: true });
const cache = fs.existsSync(CACHE_FILE) ? JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')) : {};
const saveCache = () => fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 0));

/* ---------- Kaynak listeleri ---------- */
function parseSources() {
  const cats = [];
  for (const file of fs.readdirSync(SRC).filter((f) => f.endsWith('.txt')).sort()) {
    let cat = null;
    let group = null;
    for (const raw of fs.readFileSync(path.join(SRC, file), 'utf8').split('\n')) {
      const line = raw.trim();
      if (!line || line.startsWith('# ') || line === '#') continue;
      if (line.startsWith('@')) {
        const [id, title] = line.slice(1).split('|').map((s) => s.trim());
        cat = { id, title, groups: [] };
        cats.push(cat);
      } else if (line.startsWith('## ')) {
        group = { title: line.slice(3).trim(), items: [] };
        cat.groups.push(group);
      } else {
        const [query, tr, hint] = line.split('|').map((s) => (s || '').trim());
        group.items.push({ query, tr: tr || null, hint: hint || null, file });
      }
    }
  }
  return cats;
}

/* ---------- PubChem / RCSB çözümleme ---------- */
async function post(url, body) {
  for (let attempt = 0; attempt < 4; attempt++) {
    let res;
    try {
      res = await fetch(url, { method: 'POST', body: new URLSearchParams(body), headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
    } catch (e) {
      await sleep(2000 * (attempt + 1)); // zaman aşımı / bağlantı hatası: yeniden dene
      continue;
    }
    if (res.status === 503 || res.status === 429) {
      await sleep(1500 * (attempt + 1));
      continue;
    }
    return res;
  }
  throw new Error('PubChem yoğun');
}

// PubChem sınırı saniyede 5 istek: istek başlangıçları en az 220 ms arayla
let nextSlot = 0;
async function rateLimit() {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + 220;
  if (at > now) await sleep(at - now);
}

async function resolveName(name) {
  const key = `name:${name}`;
  if (key in cache) return cache[key];
  await rateLimit();
  const res = await post(`${PUG}/compound/name/cids/JSON`, { name });
  const cid = res.ok ? (await res.json())?.IdentifierList?.CID?.[0] ?? null : null;
  cache[key] = cid;
  return cid;
}

// Tüm adları 4 paralel kanalla önceden çöz (sonuçlar önbelleğe yazılır)
async function prefetch(names) {
  const todo = [...new Set(names)].filter((n) => !(`name:${n}` in cache));
  let i = 0;
  let done = 0;
  const worker = async () => {
    while (i < todo.length) {
      const n = todo[i++];
      try {
        await resolveName(n);
      } catch {
        /* sonraki çalıştırmada yeniden denenir */
      }
      if (++done % 50 === 0) {
        saveCache();
        console.log(`… ön çözümleme ${done}/${todo.length}`);
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  saveCache();
}

async function checkRemote(key, url) {
  if (key in cache) return cache[key];
  let res;
  try {
    res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
  } catch {
    return null; // önbelleğe yazma: bir sonraki çalıştırmada yeniden denenir
  }
  let val = null;
  if (res.ok) {
    const d = await res.json();
    val = d?.struct?.title || d?.chem_comp?.name || true;
  }
  cache[key] = val;
  return val;
}

async function wikidataLabels(cids) {
  const labels = {};
  const need = cids.filter((c) => !(`wd:${c}` in cache));
  for (let i = 0; i < need.length; i += 150) {
    const chunk = need.slice(i, i + 150);
    const q = `SELECT ?cid ?tr WHERE { VALUES ?cid { ${chunk.map((c) => `"${c}"`).join(' ')} } ?item wdt:P662 ?cid . ?item rdfs:label ?tr FILTER(LANG(?tr)="tr") }`;
    const url = `https://query.wikidata.org/sparql?query=${encodeURIComponent(q)}`;
    try {
      const res = await fetch(url, { headers: { Accept: 'application/sparql-results+json', 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
      const d = await res.json();
      for (const c of chunk) cache[`wd:${c}`] = null;
      for (const b of d.results.bindings) {
        const label = b.tr.value.replace(/\s*\([^)]*\)\s*$/, '').trim();
        if (label && label.length <= 60) cache[`wd:${b.cid.value}`] = label;
      }
    } catch (e) {
      console.warn('Wikidata isteği başarısız:', e.message);
    }
    await sleep(500);
  }
  for (const c of cids) labels[c] = cache[`wd:${c}`] || null;
  return labels;
}

/* ---------- Ana akış ---------- */
async function main() {
  require(path.join(ROOT, 'js/data/library.js'));
  const CORE = globalThis.M3D.LIBRARY;
  const cats = parseSources();
  const isName = (q) => !/^(pdb|ligand|cid):/i.test(q);
  const allNames = [];
  for (const c of CORE) for (const g of c.groups) for (const it of g.items) if (isName(it[1])) allNames.push(it[1]);
  for (const c of cats) for (const g of c.groups) for (const it of g.items) if (isName(it.query)) allNames.push(it.query);
  await prefetch(allNames);

  // Çekirdek kütüphanedeki kimlikler (tekrar ayıklama için)
  const taken = new Set();
  const idOf = async (q) => {
    const m = q.match(/^(pdb|ligand|cid):(.+)$/i);
    if (m) return `${m[1].toLowerCase()}:${m[2].toUpperCase()}`;
    const cid = await resolveName(q);
    return cid ? `cid:${cid}` : null;
  };
  for (const c of CORE) for (const g of c.groups) for (const it of g.items) {
    const id = await idOf(it[1]);
    if (id) taken.add(id);
  }
  saveCache();

  const failed = [];
  const dups = [];
  let n = 0;
  const total = cats.reduce((s, c) => s + c.groups.reduce((t, g) => t + g.items.length, 0), 0);
  for (const cat of cats) {
    for (const g of cat.groups) {
      for (const it of g.items) {
        n++;
        const m = it.query.match(/^(pdb|ligand|cid):(.+)$/i);
        if (m && m[1].toLowerCase() === 'pdb' && it.file === '07-toplu.txt') {
          it.id = `pdb:${m[2].toUpperCase()}`; // RCSB aramasından geldi: ayrıca doğrulamaya gerek yok
        } else if (m && m[1].toLowerCase() === 'pdb') {
          const t = await checkRemote(`pdb:${m[2].toUpperCase()}`, `https://data.rcsb.org/rest/v1/core/entry/${m[2]}`);
          if (!t) failed.push(`${it.query} (RCSB'de yok)`);
          it.remoteTitle = typeof t === 'string' ? t : null;
          it.id = t ? `pdb:${m[2].toUpperCase()}` : null;
        } else if (m && m[1].toLowerCase() === 'ligand') {
          const t = await checkRemote(`ligand:${m[2].toUpperCase()}`, `https://data.rcsb.org/rest/v1/core/chemcomp/${m[2]}`);
          if (!t) failed.push(`${it.query} (ligand yok)`);
          it.id = t ? `ligand:${m[2].toUpperCase()}` : null;
        } else {
          it.id = await idOf(it.query);
          if (!it.id) failed.push(`${it.query} (PubChem'de bulunamadı)`);
        }
        if (it.id && taken.has(it.id)) {
          dups.push(it.query);
          it.id = null;
          it.dup = true;
        } else if (it.id) {
          taken.add(it.id);
        }
        if (n % 25 === 0) {
          saveCache();
          console.log(`… ${n}/${total}`);
        }
      }
    }
  }
  saveCache();

  const cids = [];
  for (const c of cats) for (const g of c.groups) for (const it of g.items) if (it.id && it.id.startsWith('cid:')) cids.push(it.id.slice(4));
  const wd = await wikidataLabels(cids);
  saveCache();

  // Organik Kimya'da karbon içermeyen madde kalmasın (kullanım alanından gelen inorganikler: ör. sodyum bisülfit)
  const propsFile = path.join(CACHE_DIR, 'bulk/props.json');
  const formulas = {};
  if (fs.existsSync(propsFile)) {
    for (const [c, pr] of Object.entries(JSON.parse(fs.readFileSync(propsFile, 'utf8')))) if (pr) formulas[c] = pr.MolecularFormula;
  }
  const orgCids = [];
  for (const c of cats) if (c.id === 'organik') for (const g of c.groups) for (const it of g.items) if (it.id && it.id.startsWith('cid:')) orgCids.push(it.id.slice(4));
  const missing = orgCids.filter((c) => !(c in formulas));
  for (let i = 0; i < missing.length; i += 300) {
    const res = await post(`${PUG}/compound/cid/property/MolecularFormula/JSON`, { cid: missing.slice(i, i + 300).join(',') });
    if (res.ok) for (const pr of (await res.json()).PropertyTable.Properties) formulas[pr.CID] = pr.MolecularFormula;
  }
  let inorganic = 0;
  for (const c of cats) {
    if (c.id !== 'organik') continue;
    for (const g of c.groups) {
      for (const it of g.items) {
        const f = it.id && it.id.startsWith('cid:') ? formulas[it.id.slice(4)] : null;
        if (f && !/C(?![adelorsu])/.test(f)) {
          it.id = null;
          inorganic++;
        }
      }
    }
  }
  if (inorganic) console.log(`Organik kimyadan çıkarılan inorganik madde: ${inorganic}`);

  let count = 0;
  const sources = { list: 0, wikidata: 0, auto: 0 };
  const outCats = cats
    .map((cat) => ({
      id: cat.id,
      title: cat.title,
      groups: cat.groups
        .map((g) => ({
          title: g.title,
          items: g.items
            .filter((it) => it.id)
            .map((it) => {
              let tr = it.tr;
              if (tr) sources.list++;
              else if (it.id.startsWith('cid:') && wd[it.id.slice(4)]) {
                tr = capitalizeTr(wd[it.id.slice(4)]);
                sources.wikidata++;
              } else {
                tr = translit(it.query.replace(/^(pdb|ligand|cid):/i, ''));
                sources.auto++;
              }
              count++;
              return it.hint ? [tr, it.id, it.hint] : [tr, it.id];
            }),
        }))
        .filter((g) => g.items.length),
    }))
    .filter((c) => c.groups.length);

  const header = `/* tools/build_library.js tarafından üretildi — elle düzenlemeyin; tools/library_src/ içindeki listeleri değiştirin. */\n`;
  const body = `(function (root) {
  'use strict';
  const EXT = ${JSON.stringify(outCats, null, 1)};
  root.M3D = root.M3D || {};
  const lib = (root.M3D.LIBRARY = root.M3D.LIBRARY || []);
  for (const cat of EXT) {
    let target = lib.find((c) => c.id === cat.id);
    if (!target) lib.push((target = { id: cat.id, title: cat.title, groups: [] }));
    for (const g of cat.groups) {
      const same = target.groups.find((x) => x.title === g.title);
      if (same) same.items.push(...g.items);
      else target.groups.push(g);
    }
  }
  const ORDER = ['organik', 'biyokimya', 'dogal', 'gida', 'tarim', 'ilac', 'atc', 'makro'];
  lib.sort((a, b) => (ORDER.indexOf(a.id) + 1 || 99) - (ORDER.indexOf(b.id) + 1 || 99));
  if (typeof module !== 'undefined' && module.exports) module.exports = { EXT };
})(typeof window !== 'undefined' ? window : globalThis);
`;
  fs.writeFileSync(OUT, header + body);

  const coreCount = CORE.reduce((s, c) => s + c.groups.reduce((t, g) => t + g.items.length, 0), 0);
  console.log(`\nYeni giriş: ${count}  (ad kaynağı: liste ${sources.list}, Wikidata ${sources.wikidata}, otomatik ${sources.auto})`);
  console.log(`Çekirdek: ${coreCount}  → TOPLAM ${coreCount + count}`);
  console.log(`Tekrar ayıklanan: ${dups.length}`);
  console.log(`Bulunamayan: ${failed.length}`);
  for (const f of failed) console.log('  ! ' + f);
  const pdbTitles = [];
  for (const c of cats) for (const g of c.groups) for (const it of g.items) if (it.remoteTitle) pdbTitles.push(`${it.query.padEnd(9)} ${String(it.tr).padEnd(40)} ${it.remoteTitle.slice(0, 80)}`);
  fs.writeFileSync(path.join(CACHE_DIR, 'pdb_titles.txt'), pdbTitles.join('\n'));
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
module.exports = { translit };
