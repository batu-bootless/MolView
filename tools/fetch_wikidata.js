#!/usr/bin/env node
/*
 * Wikidata'dan sınıf/kullanım alanına göre molekül listeleri çeker ve
 * tools/library_src/06-wikidata.txt dosyasını yazar (sonra: npm run build:library).
 *
 * Kaynaklar (bilinirliğe = Wikipedia dil sayısına göre sıralı):
 *   - ATC kodlu ilaçlar (P267), ATC ana gruplarına göre
 *   - E kodlu gıda katkı maddeleri (P628)
 *   - Sınıf (P31/P279) ya da kullanım/rol (P366/P2868) ile: alkaloit, flavonoit, pestisit, boya…
 * Kütüphanede zaten bulunan CID'ler atlanır; patlayıcılar ve kimyasal silahlar dışlanır.
 *
 * Kullanım: NODE_USE_ENV_PROXY=1 node tools/fetch_wikidata.js [hedef-yeni-sayısı]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { translit } = require('./build_library.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'library_src/06-wikidata.txt');
const UA = 'molekul3d-library-builder/0.3';
const TARGET = Number(process.argv[2]) || 1060;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function sparql(query) {
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(`https://query.wikidata.org/sparql?query=${encodeURIComponent(query)}`, {
        headers: { Accept: 'application/sparql-results+json', 'User-Agent': UA },
        signal: AbortSignal.timeout(120000),
      });
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = await res.json();
      await sleep(1500);
      return d.results.bindings;
    } catch (e) {
      console.warn(`  Wikidata yeniden deneniyor (${e.message})`);
      await sleep(5000 * (attempt + 1));
    }
  }
  throw new Error('Wikidata yanıt vermedi');
}

// Bir öğenin birden çok CID'si olabilir (stereoizomer kayıtları): en küçüğü ana kayıttır
function rows(bindings, extra = () => ({})) {
  const byItem = new Map();
  for (const b of bindings) {
    const id = b.item.value;
    const cid = Number(b.cid.value);
    if (!cid) continue;
    const prev = byItem.get(id);
    if (!prev || cid < prev.cid) {
      byItem.set(id, {
        cid,
        en: b.en ? b.en.value : null,
        tr: b.tr ? b.tr.value : null,
        links: Number(b.links.value),
        ...extra(b),
      });
    }
  }
  return [...byItem.values()].filter((r) => r.en).sort((a, b) => b.links - a.links);
}

const LABELS = `OPTIONAL { ?item rdfs:label ?en FILTER(LANG(?en)="en") } OPTIONAL { ?item rdfs:label ?tr FILTER(LANG(?tr)="tr") }`;
const byClass = (qid, min = 3) => `SELECT ?item ?cid ?en ?tr ?links WHERE {
  ?item (wdt:P31|wdt:P279|wdt:P366|wdt:P2868|wdt:P279/wdt:P279) wd:${qid} ; wdt:P662 ?cid ; wikibase:sitelinks ?links .
  FILTER(?links >= ${min}) ${LABELS} }`;

// Dışlananlar: patlayıcılar (sınıf) ve kimyasal savaş ajanları (ad)
// Wikidata'da kayıtlı ama PubChem'de artık bulunmayan CID'ler
const SKIP_CIDS = new Set([254741536]);
const BLOCK = /\b(sarin|soman|tabun|cyclosarin|VX|novichok|mustard gas|sulfur mustard|nitrogen mustard|lewisite|ricin|abrin|chloropicrin)\b/i;

const ATC_GROUPS = {
  A: 'A · Sindirim sistemi ve metabolizma',
  B: 'B · Kan ve kan yapıcı organlar',
  C: 'C · Kalp ve damar sistemi',
  D: 'D · Deri (dermatolojik) ilaçlar',
  G: 'G · Ürogenital sistem ve cinsiyet hormonları',
  H: 'H · Sistemik hormonal ilaçlar',
  J: 'J · Sistemik enfeksiyon ilaçları',
  L: 'L · Kanser ve bağışıklık ilaçları',
  M: 'M · Kas-iskelet sistemi',
  N: 'N · Sinir sistemi',
  P: 'P · Parazit ilaçları, böcek kovucular',
  R: 'R · Solunum sistemi',
  S: 'S · Duyu organları',
  V: 'V · Çeşitli',
};

// [kategori id, kategori adı, grup adı, Wikidata sınıfı(ları), kontenjan]
const CLASS_SOURCES = [
  ['organik', 'Organik Kimya', 'Karboksilik asitler (genişletilmiş)', ['Q134856'], 110],
  ['organik', 'Organik Kimya', 'Çözücüler', ['Q146505'], 20],
  ['organik', 'Organik Kimya', 'Boyalar ve pigmentler', ['Q189720', 'Q161179'], 80],
  ['organik', 'Organik Kimya', 'Antioksidanlar', ['Q133948'], 50],
  ['biyokimya', 'Biyokimya', 'Steroitler (genişletilmiş)', ['Q177911'], 40],
  ['biyokimya', 'Biyokimya', 'Yağ asitleri (genişletilmiş)', ['Q61476'], 40],
  ['biyokimya', 'Biyokimya', 'Nörotransmitterler (genişletilmiş)', ['Q162657'], 20],
  ['biyokimya', 'Biyokimya', 'Monosakkaritler (genişletilmiş)', ['Q133516'], 10],
  ['dogal', 'Doğal Ürünler', 'Alkaloitler (genişletilmiş)', ['Q70702'], 80],
  ['dogal', 'Doğal Ürünler', 'Flavonoitler (genişletilmiş)', ['Q3561192'], 50],
  ['dogal', 'Doğal Ürünler', 'Terpenoitler (genişletilmiş)', ['Q426694', 'Q212364'], 45],
  ['dogal', 'Doğal Ürünler', 'Karotenoitler', ['Q191907'], 25],
  ['dogal', 'Doğal Ürünler', 'Stilbenoitler ve antosiyanidinler', ['Q526360', 'Q1073242'], 25],
  ['tarim', 'Tarım ve Çevre Kimyası', 'İnsektisitler', ['Q181322'], 120],
  ['tarim', 'Tarım ve Çevre Kimyası', 'Herbisitler', ['Q178266'], 90],
  ['tarim', 'Tarım ve Çevre Kimyası', 'Fungisitler', ['Q193237'], 60],
  ['gida', 'Gıda Kimyası', 'Tatlandırıcılar', ['Q3400794'], 15],
];

// Elle yazılan listeler (01–05) ve çekirdek kütüphane; bu aracın kendi çıktısı (06) sayılmaz,
// yoksa ikinci çalıştırmada önceki seçim "zaten var" sanılıp başka moleküller seçilir.
function existingCids() {
  const set = new Set();
  const cache = JSON.parse(fs.readFileSync(path.join(__dirname, '.cache/resolve.json'), 'utf8'));
  const add = (q) => {
    const m = q.match(/^cid:(\d+)$/i);
    if (m) set.add(Number(m[1]));
    else if (cache[`name:${q}`]) set.add(cache[`name:${q}`]);
  };
  require(path.join(ROOT, 'js/data/library.js'));
  for (const c of globalThis.M3D.LIBRARY) for (const g of c.groups) for (const it of g.items) add(it[1]);
  const dir = path.join(__dirname, 'library_src');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.txt') && x !== path.basename(OUT))) {
    for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
      const q = line.split('|')[0].trim();
      if (q && !q.startsWith('#') && !q.startsWith('@')) add(q);
    }
  }
  return set;
}

function trName(r) {
  if (r.tr && r.tr.length <= 60) {
    const t = r.tr.replace(/\s*\([^)]*\)\s*$/, '').trim();
    return t.charAt(0).toLocaleUpperCase('tr') + t.slice(1);
  }
  return translit(r.en);
}

// Tek elementten oluşan maddeler (altın E175, helyum E939, ksenon…) molekül değildir: atlanır
require(path.join(ROOT, 'js/data/chem.js'));
const ELEMENTS = new Set(Object.values(globalThis.M3D.CHEM.ELEMENT_NAMES).map((n) => n.toLocaleLowerCase('tr')));

async function main() {
  const taken = existingCids();
  console.log(`Kütüphanede zaten olan CID: ${taken.size}`);

  const explosives = rows(await sparql(byClass('Q12870', 0)));
  for (const r of explosives) taken.add(r.cid); // patlayıcıları hiç ekleme

  const out = new Map(); // "katId|katAdı" → Map(grup → satırlar)
  let added = 0;
  const push = (cat, catTitle, group, r, hint) => {
    if (taken.has(r.cid) || SKIP_CIDS.has(r.cid) || BLOCK.test(r.en) || ELEMENTS.has(trName(r).toLocaleLowerCase('tr'))) return false;
    taken.add(r.cid);
    const key = `${cat}|${catTitle}`;
    if (!out.has(key)) out.set(key, new Map());
    const groups = out.get(key);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(`cid:${r.cid} | ${trName(r).replace(/\|/g, '/')}${hint ? ` | ${hint}` : ''}`);
    added++;
    return true;
  };

  // 1) Sınıf / kullanım alanı kaynakları
  for (const [cat, catTitle, group, qids, quota] of CLASS_SOURCES) {
    let list = [];
    for (const qid of qids) list = list.concat(rows(await sparql(byClass(qid))));
    list.sort((a, b) => b.links - a.links);
    let n = 0;
    for (const r of list) if (n < quota && push(cat, catTitle, group, r)) n++;
    console.log(`${group.padEnd(40)} aday ${String(list.length).padStart(4)} → eklenen ${n}`);
  }

  // 2) E kodlu gıda katkı maddeleri
  const eRows = rows(
    await sparql(`SELECT ?item ?cid ?en ?tr ?links ?e WHERE { ?item wdt:P628 ?e ; wdt:P662 ?cid ; wikibase:sitelinks ?links . ${LABELS} }`),
    (b) => ({ e: b.e.value }),
  );
  let ne = 0;
  for (const r of eRows) if (ne < 200 && push('gida', 'Gıda Kimyası', 'Gıda katkı maddeleri (E kodları)', r, `E ${r.e.replace(/^E\s*/i, '')}`)) ne++;
  console.log(`${'Gıda katkı maddeleri (E kodları)'.padEnd(40)} aday ${String(eRows.length).padStart(4)} → eklenen ${ne}`);

  // 3) ATC ilaçları: kalan kontenjanı bilinirlik sırasıyla doldur
  const atcRows = rows(
    await sparql(`SELECT ?item ?cid ?en ?tr ?links ?atc WHERE { ?item wdt:P267 ?atc ; wdt:P662 ?cid ; wikibase:sitelinks ?links . FILTER(?links >= 6) ${LABELS} }`),
    (b) => ({ atc: b.atc.value }),
  );
  let na = 0;
  for (const r of atcRows) {
    if (added >= TARGET) break;
    const g = ATC_GROUPS[r.atc.charAt(0).toUpperCase()];
    if (g && push('atc', 'İlaç Rehberi (ATC)', g, r, `ATC ${r.atc}`)) na++;
  }
  console.log(`${'ATC ilaçları'.padEnd(40)} aday ${String(atcRows.length).padStart(4)} → eklenen ${na}`);

  // Yaz
  let text = '# tools/fetch_wikidata.js tarafından üretildi — elle düzenlemeyin.\n# Kaynak: Wikidata (CC0), ' + new Date().toISOString().slice(0, 10) + '\n';
  for (const [key, groups] of out) {
    const [cat, catTitle] = key.split('|');
    text += `\n@ ${cat} | ${catTitle}\n`;
    const order = cat === 'atc' ? Object.values(ATC_GROUPS).filter((g) => groups.has(g)) : [...groups.keys()];
    for (const g of order) text += `\n## ${g}\n${groups.get(g).join('\n')}\n`;
  }
  fs.writeFileSync(OUT, text);
  console.log(`\nToplam yeni: ${added} → ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
