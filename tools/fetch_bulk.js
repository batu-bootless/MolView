#!/usr/bin/env node
/*
 * Kütüphaneyi büyük ölçekte genişletir: her kategori ≥1000, organik ve biyokimya ≥2000.
 * Çıktı: tools/library_src/07-toplu.txt  (sonra: npm run build:library && npm run build:pack)
 *
 * Aday havuzları
 *   PubChem PUG-View  : "Food Additive Classes", "FDA Substances Added to Food",
 *                       "Agrochemical Category", "Pesticides", "Odor", "Taste",
 *                       "Industry Uses", "Consumer Uses", "Cosmetics"
 *   Wikidata          : HMDB (P2057) → biyokimya, DrugBank (P715) / ATC (P267) → ilaçlar,
 *                       "bulunduğu canlı" (P703) → doğal ürünler, genel bileşikler → organik
 *   RCSB              : konu başlıklarına göre arama → makromoleküller (çevrimiçi yüklenir)
 *
 * Seçim: PubChem'de 3B konformeri olan, 2–80 ağır atomlu, tek bileşenli maddeler;
 * PubChem literatür sayısına göre sıralanır. Patlayıcılar, kimyasal silahlar ve tek
 * elementler dışlanır. Mevcut kütüphanedekiler atlanır.
 *
 * Ara sonuçlar tools/.cache/bulk/ altında saklanır; yeniden çalıştırmak hızlıdır.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { translit } = require('./build_library.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'library_src/07-toplu.txt');
const CACHE = path.join(__dirname, '.cache/bulk');
const UA = 'molekul3d-library-builder/0.5';
const PUG = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(CACHE, { recursive: true });

const log = (...a) => console.log(...a);

async function cached(name, fn) {
  const file = path.join(CACHE, `${name}.json`);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const v = await fn();
  fs.writeFileSync(file, JSON.stringify(v));
  return v;
}

async function getJSON(url, opts = {}, tries = 6) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { ...opts, headers: { 'User-Agent': UA, ...(opts.headers || {}) }, signal: AbortSignal.timeout(180000) });
      if (r.status === 404) return null;
      if (r.ok) return await r.json();
      if (r.status !== 429 && r.status < 500 && r.status !== 400) return null;
    } catch {
      /* yeniden dene */
    }
    await sleep(3000 * (i + 1));
  }
  throw new Error(`İstek başarısız: ${url.slice(0, 120)}`);
}

/* ---------- PubChem bilgi başlıkları ---------- */
async function pugviewHeading(heading) {
  return cached(`pv-${heading.replace(/\W+/g, '_')}`, async () => {
    const out = {};
    let page = 1;
    let total = 1;
    do {
      const d = await getJSON(`${PUG}_view/annotations/heading/${encodeURIComponent(heading)}/JSON?heading_type=Compound&page=${page}`);
      if (!d) break;
      total = d.Annotations.TotalPages;
      for (const a of d.Annotations.Annotation) {
        const vals = [];
        for (const dat of a.Data || []) for (const s of (dat.Value && dat.Value.StringWithMarkup) || []) vals.push(s.String);
        for (const cid of (a.LinkedRecords && a.LinkedRecords.CID) || []) {
          (out[cid] = out[cid] || []).push(...vals);
        }
      }
      page++;
      await sleep(400);
    } while (page <= total);
    log(`  PubChem "${heading}": ${Object.keys(out).length} CID`);
    return out;
  });
}

/* ---------- Wikidata ---------- */
async function sparql(query) {
  for (let i = 0; i < 6; i++) {
    const d = await getJSON(`https://query.wikidata.org/sparql?query=${encodeURIComponent(query)}`, { headers: { Accept: 'application/sparql-results+json' } }, 2).catch(() => null);
    if (d) {
      await sleep(2500);
      return d.results.bindings;
    }
    await sleep(8000 * (i + 1));
  }
  throw new Error('Wikidata yanıt vermedi');
}

async function wdCids(name, where) {
  return cached(`wd-${name}`, async () => {
    const rows = await sparql(`SELECT DISTINCT ?cid ?x WHERE { ${where} }`);
    const out = {};
    for (const b of rows) {
      const cid = Number(b.cid.value);
      if (cid) out[cid] = b.x ? b.x.value : true;
    }
    log(`  Wikidata ${name}: ${Object.keys(out).length} CID`);
    return out;
  });
}

async function wdTurkish(cids) {
  const file = path.join(CACHE, 'wd-tr.json');
  const map = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const todo = cids.filter((c) => !(c in map));
  for (let i = 0; i < todo.length; i += 250) {
    const chunk = todo.slice(i, i + 250);
    const rows = await sparql(`SELECT ?cid ?tr WHERE { VALUES ?cid { ${chunk.map((c) => `"${c}"`).join(' ')} } ?i wdt:P662 ?cid ; rdfs:label ?tr FILTER(LANG(?tr)="tr") }`);
    for (const c of chunk) map[c] = null;
    for (const b of rows) map[b.cid.value] = b.tr.value;
    fs.writeFileSync(file, JSON.stringify(map));
    log(`  Türkçe etiketler ${Math.min(i + 250, todo.length)}/${todo.length}`);
  }
  return map;
}

/* ---------- PubChem özellikleri (toplu) ---------- */
const PROPS = 'Title,MolecularFormula,SMILES,LiteratureCount,PatentCount,ConformerCount3D,HeavyAtomCount';
async function pubchemProps(cids) {
  const file = path.join(CACHE, 'props.json');
  const map = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const todo = [...new Set(cids)].filter((c) => !(c in map));
  log(`PubChem özellikleri: ${todo.length} CID indirilecek`);
  for (let i = 0; i < todo.length; i += 400) {
    const chunk = todo.slice(i, i + 400);
    const d = await getJSON(`${PUG}/compound/cid/property/${PROPS}/JSON`, {
      method: 'POST',
      body: new URLSearchParams({ cid: chunk.join(',') }),
    });
    for (const c of chunk) map[c] = null;
    for (const p of (d && d.PropertyTable && d.PropertyTable.Properties) || []) map[p.CID] = p;
    if ((i / 400) % 10 === 0) {
      fs.writeFileSync(file, JSON.stringify(map));
      log(`  … ${Math.min(i + 400, todo.length)}/${todo.length}`);
    }
    await sleep(300);
  }
  fs.writeFileSync(file, JSON.stringify(map));
  return map;
}

/* ---------- Seçim kuralları ---------- */
const BLOCK = /\b(sarin|soman|tabun|cyclosarin|VX|novichok|mustard|lewisite|ricin|abrin|chloropicrin|phosgene oxime|BZ)\b/i;
const EXPLOSIVE = /\b(trinitro|tetranitro|hexanitro|azide|picrate|fulminate|nitroglycerin|RDX|HMX|PETN|TATP|hexogen|octogen)\b/i;
function eligible(p, { allowMulti = false } = {}) {
  if (!p) return false;
  if (!p.ConformerCount3D) return false; // PubChem 3B yapısı olsun
  if (!p.HeavyAtomCount || p.HeavyAtomCount < 2 || p.HeavyAtomCount > 80) return false;
  if (!allowMulti && p.SMILES && p.SMILES.includes('.')) return false; // tuz/karışım
  const t = p.Title || '';
  if (!t || t.length > 60 || /^CID\s/i.test(t)) return false;
  if (BLOCK.test(t) || EXPLOSIVE.test(t)) return false;
  return true;
}
const hasCarbon = (f) => /C(?![adelorsu])/.test(f || '');
const elems = (f) => new Set((f || '').match(/[A-Z][a-z]?/g) || []);
const score = (p) => (p.LiteratureCount || 0) * 2 + (p.PatentCount || 0) * 0.05;

/* Yapıya göre kaba alt gruplar */
function structureGroup(cat, p) {
  const e = elems(p.MolecularFormula);
  const s = p.SMILES || '';
  const n = (el) => {
    const m = (p.MolecularFormula || '').match(new RegExp(`${el}(\\d*)(?![a-z])`));
    return m ? Number(m[1] || 1) : 0;
  };
  const only = (...xs) => [...e].every((x) => xs.includes(x));
  const C = n('C');
  const O = n('O');
  if (cat === 'biyokimya') {
    if (e.has('P') && e.has('N') && /n|N/.test(s)) return 'Nükleotitler ve fosfatlı metabolitler';
    if (e.has('P')) return 'Fosfatlı metabolitler';
    if (only('C', 'H', 'O') && O >= 4 && O / C >= 0.5) return 'Şekerler ve şeker türevleri';
    if (e.has('N') && /C\(=O\)O|OC\(=O\)|C\(O\)=O/.test(s) && C <= 16 && !/c/.test(s)) return 'Amino asit türevleri ve peptitler';
    if (only('C', 'H', 'O', 'N') && C >= 14 && O <= 6 && !/c/.test(s)) return 'Lipitler ve yağ asidi türevleri';
    if (only('C', 'H', 'O') && C >= 18 && C <= 30 && O <= 5 && /C1|C2/.test(s)) return 'Steroit ve izoprenoit türevleri';
    if (e.has('N')) return 'Azotlu metabolitler';
    if (e.has('S')) return 'Kükürtlü metabolitler';
    return 'Diğer metabolitler';
  }
  if (cat === 'dogal') {
    if (e.has('N')) return 'Azotlu doğal ürünler (alkaloit benzeri)';
    if (only('C', 'H', 'O') && O >= 8) return 'Glikozitler ve çok oksijenli bileşikler';
    if (only('C', 'H', 'O') && [10, 15, 20, 25, 30].includes(C) && !/c/.test(s)) return 'Terpenoit benzeri bileşikler';
    if (/c/.test(s) && e.has('O')) return 'Fenolik doğal ürünler';
    return 'Diğer doğal ürünler';
  }
  // organik ve diğerleri: element ve fonksiyonel gruba göre
  if (only('C', 'H')) return 'Hidrokarbonlar (genişletilmiş)';
  if (e.has('F') || e.has('Cl') || e.has('Br') || e.has('I')) return 'Halojenli bileşikler (genişletilmiş)';
  if ([...e].some((x) => !['C', 'H', 'O', 'N', 'S', 'P'].includes(x))) return 'Organometalik ve organoelement bileşikleri';
  if (e.has('P')) return 'Organofosfor bileşikleri';
  if (e.has('S')) return 'Organokükürt bileşikleri';
  if (e.has('N')) return 'Azotlu bileşikler (genişletilmiş)';
  if (/C\(=O\)O|OC\(=O\)|C\(O\)=O|C=O|=O/.test(s)) return 'Karbonil bileşikleri: aldehit, keton, asit, ester';
  return 'Alkoller, fenoller ve eterler (genişletilmiş)';
}

const FOOD_CLASS = [
  [/flavor/i, 'Aroma ve tat maddeleri'], [/preserv/i, 'Koruyucular'], [/antioxid/i, 'Antioksidanlar (gıda)'],
  [/colou?r/i, 'Renklendiriciler'], [/sweeten/i, 'Tatlandırıcılar'], [/emulsif/i, 'Emülgatörler'],
  [/thicken|stabiliz|gelling/i, 'Kıvam artırıcı ve stabilizörler'], [/acid|ph |buffer/i, 'Asitlik düzenleyiciler'],
  [/nutri|vitamin|mineral/i, 'Besin destekleri'], [/solvent|carrier/i, 'Taşıyıcı ve çözücüler'],
  [/enhancer/i, 'Lezzet artırıcılar'], [/humect/i, 'Nem tutucular'], [/anticak|flow/i, 'Topaklanmayı önleyiciler'],
];
const AGRO_CLASS = [
  [/insect/i, 'İnsektisitler (genişletilmiş)'], [/herbic/i, 'Herbisitler (genişletilmiş)'], [/fungic/i, 'Fungisitler (genişletilmiş)'],
  [/acari|mitic/i, 'Akarisitler'], [/nemat/i, 'Nematisitler'], [/rodent/i, 'Rodentisitler'], [/mollusc/i, 'Mollusisitler'],
  [/growth|regulat/i, 'Bitki büyüme düzenleyicileri'], [/bacteri|microbi/i, 'Bakterisitler ve antimikrobiyaller'],
  [/repell/i, 'Kovucular'], [/synerg/i, 'Sinerjistler'], [/safener/i, 'Antidotlar (safener)'], [/fumig/i, 'Fumigantlar'],
  [/metabol/i, 'Pestisit metabolitleri'],
];
const pick = (vals, table, fallback) => {
  for (const v of vals || []) for (const [re, g] of table) if (re.test(v)) return g;
  return fallback;
};

const ATC_GROUPS = {
  A: 'A · Sindirim sistemi ve metabolizma', B: 'B · Kan ve kan yapıcı organlar', C: 'C · Kalp ve damar sistemi',
  D: 'D · Deri (dermatolojik) ilaçlar', G: 'G · Ürogenital sistem ve cinsiyet hormonları', H: 'H · Sistemik hormonal ilaçlar',
  J: 'J · Sistemik enfeksiyon ilaçları', L: 'L · Kanser ve bağışıklık ilaçları', M: 'M · Kas-iskelet sistemi',
  N: 'N · Sinir sistemi', P: 'P · Parazit ilaçları, böcek kovucular', R: 'R · Solunum sistemi', S: 'S · Duyu organları', V: 'V · Çeşitli',
};

/* ---------- Makromoleküller (RCSB) ---------- */
const PDB_TOPICS = [
  ['Protein kinazlar', 'protein kinase'], ['Proteazlar', 'protease'], ['Antikorlar ve Fab parçaları', 'antibody Fab'],
  ['İyon kanalları ve taşıyıcılar', 'ion channel transporter'], ['G proteinine bağlı reseptörler', 'G protein-coupled receptor'],
  ['Nükleer reseptörler', 'nuclear receptor ligand-binding domain'], ['DNA/RNA polimerazlar', 'polymerase'],
  ['Transkripsiyon faktörleri ve DNA', 'transcription factor DNA'], ['Virüs proteinleri', 'virus capsid envelope protein'],
  ['Toksinler', 'toxin'], ['Hem proteinleri ve sitokromlar', 'heme cytochrome globin'], ['Oksidoredüktazlar', 'oxidoreductase dehydrogenase'],
  ['Transferazlar', 'transferase'], ['Hidrolazlar ve esterazlar', 'hydrolase esterase lipase'], ['Liyazlar ve izomerazlar', 'lyase isomerase'],
  ['Ligazlar ve sentetazlar', 'ligase synthetase'], ['Taşıma ve bağlanma proteinleri', 'binding protein transport'],
  ['Yapısal ve motor proteinler', 'structural protein actin tubulin myosin'], ['Şaperonlar ve ısı şoku proteinleri', 'chaperone heat shock'],
  ['RNA yapıları ve ribozimler', 'RNA ribozyme riboswitch'], ['DNA yapıları', 'DNA duplex quadruplex'], ['Lektinler ve karbonhidrat bağlayanlar', 'lectin carbohydrate binding'],
  ['Floresan proteinler', 'fluorescent protein'], ['Bağışıklık sistemi proteinleri', 'MHC T cell receptor cytokine interleukin'],
  ['Hormonlar ve büyüme faktörleri', 'hormone growth factor'], ['Metaloproteinler', 'zinc metalloprotein iron-sulfur copper'],
  ['Fotosentez proteinleri', 'photosynthesis chlorophyll'], ['İnhibitörlü enzim kompleksleri', 'inhibitor complex drug'],
  ['Bakteri proteinleri', 'Escherichia coli enzyme'], ['İnsan enzimleri', 'human enzyme'],
];

async function rcsbTopic(query, rows) {
  return cached(`rcsb-${rows}-${query.replace(/\W+/g, '_')}`, async () => {
    const body = {
      query: {
        type: 'group',
        logical_operator: 'and',
        nodes: [
          { type: 'terminal', service: 'full_text', parameters: { value: query } },
          { type: 'terminal', service: 'text', parameters: { attribute: 'rcsb_entry_info.resolution_combined', operator: 'less_or_equal', value: 2.5 } },
          { type: 'terminal', service: 'text', parameters: { attribute: 'rcsb_entry_info.deposited_atom_count', operator: 'range', value: { from: 300, to: 6000 } } },
        ],
      },
      return_type: 'entry',
      request_options: { paginate: { start: 0, rows } },
    };
    const d = await getJSON('https://search.rcsb.org/rcsbsearch/v2/query', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
    return d ? d.result_set.map((x) => x.identifier) : [];
  });
}

async function rcsbInfo(ids) {
  const file = path.join(CACHE, 'rcsb-info.json');
  const map = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const todo = ids.filter((i) => !(i in map));
  for (let k = 0; k < todo.length; k += 100) {
    const chunk = todo.slice(k, k + 100);
    const q = `{ entries(entry_ids:${JSON.stringify(chunk)}) { rcsb_id rcsb_entry_info { resolution_combined deposited_atom_count } polymer_entities { rcsb_polymer_entity { pdbx_description } } } }`;
    const d = await getJSON('https://data.rcsb.org/graphql', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: q }) });
    for (const id of chunk) map[id] = null;
    for (const e of (d && d.data && d.data.entries) || []) {
      const desc = (e.polymer_entities || []).map((p) => p.rcsb_polymer_entity && p.rcsb_polymer_entity.pdbx_description).filter(Boolean);
      map[e.rcsb_id] = { desc: desc[0] || null, res: e.rcsb_entry_info.resolution_combined?.[0] ?? null, atoms: e.rcsb_entry_info.deposited_atom_count };
    }
    fs.writeFileSync(file, JSON.stringify(map));
    await sleep(300);
  }
  return map;
}

function proteinName(desc) {
  // RCSB tanımları çoğunlukla büyük harf: cümle düzenine çevir, Türkçe kurallara göre yaz
  let d = desc.replace(/\s+/g, ' ').trim();
  if (d === d.toUpperCase()) d = d.toLowerCase();
  return translit(d);
}

/* ---------- Mevcut kütüphane ---------- */
function existing() {
  const set = new Set();
  const pdb = new Set();
  const cache = JSON.parse(fs.readFileSync(path.join(__dirname, '.cache/resolve.json'), 'utf8'));
  const add = (q) => {
    const m = q.match(/^(cid|pdb):(.+)$/i);
    if (m && m[1].toLowerCase() === 'cid') set.add(Number(m[2]));
    else if (m) pdb.add(m[2].toUpperCase());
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
  return { set, pdb };
}

function currentCounts() {
  const counts = {};
  require(path.join(ROOT, 'js/data/library-ext.js'));
  for (const c of globalThis.M3D.LIBRARY) counts[c.id] = c.groups.reduce((n, g) => n + g.items.length, 0);
  return counts;
}

/* ---------- Ana akış ---------- */
async function main() {
  const TARGET = { organik: 2050, biyokimya: 2050, dogal: 1030, gida: 1030, tarim: 1030, ilac: 1030, atc: 1030, makro: 1030 };
  const have = currentCounts();
  const quota = Object.fromEntries(Object.entries(TARGET).map(([k, v]) => [k, Math.max(0, v - (have[k] || 0))]));
  log('Mevcut:', JSON.stringify(have));
  log('Eklenecek:', JSON.stringify(quota));
  const { set: taken, pdb: takenPdb } = existing();

  log('\n1) Aday havuzları');
  const food = await pugviewHeading('Food Additive Classes');
  const fda = await pugviewHeading('FDA Substances Added to Food');
  const agro = await pugviewHeading('Agrochemical Category');
  const pest = await pugviewHeading('Pesticides');
  const misc = {};
  for (const h of ['Odor', 'Taste', 'Industry Uses', 'Consumer Uses', 'Cosmetics']) Object.assign(misc, await pugviewHeading(h));
  const ecodes = await wdCids('ecodes', '?i wdt:P628 ?x ; wdt:P662 ?cid .');
  const atc = await wdCids('atc', '?i wdt:P267 ?x ; wdt:P662 ?cid .');
  const drugbank = await wdCids('drugbank', '?i wdt:P715 ?x ; wdt:P662 ?cid . FILTER NOT EXISTS { ?i wdt:P267 ?a }');
  const hmdb = await wdCids('hmdb', '?i wdt:P2057 ?x ; wdt:P662 ?cid .');
  const natural = await wdCids('natural', '?i wdt:P703 ?x ; wdt:P662 ?cid ; wikibase:sitelinks ?l . FILTER(?l >= 1)');
  const general = await wdCids('general', '?i wdt:P662 ?cid ; wikibase:sitelinks ?l . FILTER(?l >= 3) BIND(1 AS ?x)');

  const all = new Set();
  for (const pool of [food, fda, agro, pest, misc, ecodes, atc, drugbank, hmdb, natural, general]) for (const c of Object.keys(pool)) all.add(Number(c));
  log(`Toplam aday CID: ${all.size}`);

  log('\n2) PubChem özellikleri');
  const props = await pubchemProps([...all]);

  log('\n3) Seçim');
  const chosen = { organik: [], biyokimya: [], dogal: [], gida: [], tarim: [], ilac: [], atc: [] };
  const take = (cat, pool, groupFn, opts = {}) => {
    const cands = Object.keys(pool)
      .map(Number)
      .filter((c) => !taken.has(c) && eligible(props[c], opts) && (!opts.organic || hasCarbon(props[c].MolecularFormula)))
      .sort((a, b) => score(props[b]) - score(props[a]));
    let n = 0;
    for (const c of cands) {
      if (chosen[cat].length >= quota[cat]) break;
      const g = groupFn(c, props[c]);
      if (!g) continue;
      taken.add(c);
      chosen[cat].push({ cid: c, group: g.group || g, hint: g.hint || null });
      n++;
    }
    log(`  ${cat.padEnd(10)} +${n} (havuz ${cands.length})`);
  };

  take('tarim', agro, (c) => pick(agro[c], AGRO_CLASS, 'Diğer tarım kimyasalları'), { allowMulti: true });
  take('tarim', pest, (c) => pick(pest[c], AGRO_CLASS, 'Diğer tarım kimyasalları'), { allowMulti: true });
  take('gida', ecodes, (c) => ({ group: 'Gıda katkı maddeleri (E kodları)', hint: `E ${String(ecodes[c]).replace(/^E\s*/i, '')}` }), { allowMulti: true });
  take('gida', food, (c) => pick(food[c], FOOD_CLASS, 'Diğer gıda katkıları'), { allowMulti: true });
  take('gida', fda, () => 'FDA listesindeki gıda maddeleri', { allowMulti: true });
  take('atc', atc, (c) => {
    const g = ATC_GROUPS[String(atc[c]).charAt(0).toUpperCase()];
    return g ? { group: g, hint: `ATC ${atc[c]}` } : null;
  });
  take('ilac', drugbank, (c, p) => `Diğer ve deneysel ilaçlar · ${structureGroup('organik', p).replace(/ \(genişletilmiş\)/, '').replace(/:.*/, '')}`);
  take('biyokimya', hmdb, (c, p) => structureGroup('biyokimya', p));
  take('dogal', natural, (c, p) => structureGroup('dogal', p));
  take('organik', general, (c, p) => structureGroup('organik', p), { organic: true });
  take('organik', misc, (c, p) => structureGroup('organik', p), { organic: true });

  log('\n4) Makromoleküller (RCSB)');
  const pdbChosen = [];
  const seenDesc = new Set();
  const perTopic = Math.ceil(quota.makro / PDB_TOPICS.length) + 2;
  const topicIds = [];
  for (const [group, q] of PDB_TOPICS) topicIds.push([group, await rcsbTopic(q, 300)]);
  const info = await rcsbInfo([...new Set(topicIds.flatMap(([, ids]) => ids))]);
  // 1. tur: her konudan eşit pay; 2. tur: kontenjan dolana kadar kalanlardan
  for (const pass of [1, 2]) for (const [group, ids] of topicIds) {
    let n = pdbChosen.filter((x) => x.group === group).length;
    for (const id of ids) {
      if ((pass === 1 && n >= perTopic) || pdbChosen.length >= quota.makro) break;
      const inf = info[id];
      if (!inf || !inf.desc || takenPdb.has(id)) continue;
      const key = inf.desc.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (seenDesc.has(key)) continue; // her protein bir kez
      seenDesc.add(key);
      takenPdb.add(id);
      const name = proteinName(inf.desc);
      if (name.length > 70) continue;
      pdbChosen.push({ id, group, name, hint: `${id}${inf.res ? ` · ${String(inf.res.toFixed(1)).replace('.', ',')} Å` : ''}` });
      n++;
    }
  }
  log(`  makro +${pdbChosen.length}`);

  log('\n5) Türkçe adlar');
  const allChosen = Object.values(chosen).flat();
  const tr = await wdTurkish(allChosen.map((x) => String(x.cid)));
  const nameOf = (c) => {
    const t = tr[c];
    if (t && t.length <= 60) {
      const s = t.replace(/\s*\([^)]*\)\s*$/, '').trim();
      return s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);
    }
    return translit(props[c].Title);
  };

  // Büyük grupları alfabetik parçalara böl (≤200)
  const TITLES = {
    organik: 'Organik Kimya', biyokimya: 'Biyokimya', dogal: 'Doğal Ürünler', gida: 'Gıda Kimyası',
    tarim: 'Tarım ve Çevre Kimyası', ilac: 'İlaçlar', atc: 'İlaç Rehberi (ATC)', makro: 'Makromoleküller (PDB)',
  };
  // Sıralama ve aralık etiketleri için adın asıl başı: "(-)-", "2,4-", "β-", "N-", "L-" gibi önekler atlanır
  const sortKey = (name) => {
    let t = name.replace(/^[^A-Za-zÇĞİÖŞÜçğıöşü]+/, '');
    for (let k = 0; k < 4; k++) {
      const m = t.match(/^(?:cis|trans|tert|sec|meso|[A-Za-z])(?:\(\d+\))?(?:[,'′][A-Za-z0-9]+)*-+/);
      if (!m) break;
      t = t.slice(m[0].length).replace(/^[^A-Za-zÇĞİÖŞÜçğıöşü]+/, '');
    }
    return (t || name).toLocaleUpperCase('tr');
  };
  const split = (group, items) => {
    items.sort((a, b) => sortKey(a.name).localeCompare(sortKey(b.name), 'tr'));
    if (items.length <= 220) return [[group, items]];
    const parts = Math.ceil(items.length / 200);
    const size = Math.ceil(items.length / parts);
    const out = [];
    for (let i = 0; i < items.length; i += size) {
      const part = items.slice(i, i + size);
      const a = sortKey(part[0].name).charAt(0);
      const z = sortKey(part[part.length - 1].name).charAt(0);
      out.push([`${group} (${a === z ? a : `${a}–${z}`})`, part]);
    }
    return out;
  };

  let text = `# tools/fetch_bulk.js tarafından üretildi — elle düzenlemeyin.\n# Kaynaklar: PubChem (bilgi başlıkları, literatür sayısı), Wikidata (CC0), RCSB PDB. ${new Date().toISOString().slice(0, 10)}\n`;
  let total = 0;
  for (const [cat, list] of Object.entries(chosen)) {
    if (!list.length) continue;
    text += `\n@ ${cat} | ${TITLES[cat]}\n`;
    const groups = new Map();
    for (const x of list) {
      x.name = nameOf(x.cid).replace(/\|/g, '/');
      if (!groups.has(x.group)) groups.set(x.group, []);
      groups.get(x.group).push(x);
    }
    const order = cat === 'atc' ? Object.values(ATC_GROUPS).filter((g) => groups.has(g)) : [...groups.keys()].sort((a, b) => a.localeCompare(b, 'tr'));
    for (const g of order) {
      for (const [title, items] of split(g, groups.get(g))) {
        text += `\n## ${title}\n` + items.map((x) => `cid:${x.cid} | ${x.name}${x.hint ? ` | ${x.hint}` : ''}`).join('\n') + '\n';
        total += items.length;
      }
    }
  }
  if (pdbChosen.length) {
    text += `\n@ makro | ${TITLES.makro}\n`;
    const groups = new Map();
    for (const x of pdbChosen) {
      if (!groups.has(x.group)) groups.set(x.group, []);
      groups.get(x.group).push(x);
    }
    for (const [g, items] of groups) {
      items.sort((x, y) => sortKey(x.name).localeCompare(sortKey(y.name), 'tr'));
      text += `\n## ${g}\n` + items.map((x) => `pdb:${x.id} | ${x.name.replace(/\|/g, '/')} | ${x.hint}`).join('\n') + '\n';
      total += items.length;
    }
  }
  fs.writeFileSync(OUT, text);
  log(`\nToplam yeni: ${total} → ${OUT}`);
  for (const [cat, list] of Object.entries(chosen)) log(`  ${cat.padEnd(10)} ${String((have[cat] || 0) + list.length).padStart(5)} (hedef ${TARGET[cat]})`);
  log(`  ${'makro'.padEnd(10)} ${String((have.makro || 0) + pdbChosen.length).padStart(5)} (hedef ${TARGET.makro})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
