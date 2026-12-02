#!/usr/bin/env node
/*
 * Genişletilmiş kütüphane (XL) paketleri: tools/.cache/xl/candidates.ndjson → data/pack/xl*.pak
 *
 * Süzme: tek bileşen, karbonlu, 2–100 ağır atom, izotop etiketsiz, okunabilir ad; patlayıcılar,
 * kimyasal savaş ajanları ve benzeri yapılar (ad + alt yapı kuralları) dışlanır; RDKit'in
 * okuyamadığı ve kütüphanede zaten olan yapılar atlanır.
 * Sınıflama: MeSH farmakolojik etki + RDKit alt yapı kurallarıyla kütüphane bölümlerine; her sınıf
 * alfabetik 1000'lik gruplar.
 * Çıktı (gzip JSON, satırlar grup sırasıyla):
 *   xl.pak       dizin: { v: 3, built, total, shard, shards, classes: [{ c, t, e }], groups: [{ k, r, n }] }
 *                (k: sınıf sırası, r: harf aralığı ya da '' — tek parçalı sınıf)
 *   xl-n{i}.pak  adlar:  [[cid, tr, en|0], …]   (satır i·shard … )
 *   xl-s{i}.pak  yapı:   [[cid, smiles], …]     (RDKit kanonik; yerel 3B, tanıma, yapı araması)
 *   Uygulama açılışta dizin + adları okur; SMILES yalnızca gerektiğinde kimya iş parçacığında okunur.
 *
 * Kullanım: node tools/build_xl.js
 */
'use strict';
const fs = require('fs');
const readline = require('readline');
const path = require('path');
const zlib = require('zlib');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { translit } = require('./build_library');

const ROOT = path.join(__dirname, '..');
const CACHE = path.join(__dirname, '.cache/xl');
const PACK = path.join(ROOT, 'data/pack');
const GROUP_SIZE = 1000;
const SHARD = 100000; // paket başına satır
const MAX_NAME = Number(process.env.XL_MAX_NAME) || 140; // uzun sistematik adlar da (1 milyon hedefi için)
// Adaylar iş parçacıklarına bölünür (her biri kendi RDKit'iyle); sonuçlar aday sırasıyla birleştirilir
const THREADS = Math.max(1, Math.min(Number(process.env.XL_THREADS) || os.cpus().length, 8));

/* ---------- Dışlama kuralları ---------- */
const BLOCK_NAME = /\b(sarin|soman|tabun|cyclosarin|VX|VR|novichok|A-23[024]|mustard|lewisite|ricin|abrin|chloropicrin|phosgene|BZ|quinuclidinyl benzilate|diphosgene|adamsite|cyanogen chloride|nerve agent)\b/i;
const EXPLOSIVE_NAME = /\b(trinitro|tetranitro|pentanitro|hexanitro|octanitro|azide|picrate|picric|fulminate|nitroglycerin|RDX|HMX|PETN|TATP|HMTD|TATB|tetryl|hexogen|octogen|cyclonite|CL-20|nitrocellulose|explosive)\b/i;
// Alt yapı: sinir ajanı benzeri (P–F, P–CN, VX iskeleti), kükürt hardalı, lewisit, çoklu nitro/nitrat, çoklu peroksit
const BLOCK_SMARTS = [
  ['P(=O)F', 'P-F'],
  ['P(=O)C#N', 'P-CN'],
  ['P(=O)SCCN', 'VX'],
  ['ClCCSCCCl', 'hardal'],
  ['ClCCN(CCCl)C', 'azot hardalı'],
  ['Cl[As]', 'arsenik klorür'],
];
const NITRO = '[$([N+](=O)[O-]),$(N(=O)=O)]';
const PEROXIDE = '[OX2][OX2]';

/* ---------- Sınıflar (öncelik sırasıyla) ---------- */
// Sınıflar (bölüm = mevcut kütüphane kategorisi). Grup başlıkları çekirdek kütüphanedeki gibi.
const ORG = 'Organik Kimya', BIO = 'Biyokimya', NAT = 'Doğal Ürünler', FOOD = 'Gıda Kimyası', AGRO = 'Tarım ve Çevre Kimyası', DRUG = 'İlaçlar', INORG = 'Anorganik Kimya';
// Metal ve yarı metal elementler (anorganik sınıflama için)
const METAL = new Set([
  'Li', 'Na', 'K', 'Rb', 'Cs', 'Fr', 'Be', 'Mg', 'Ca', 'Sr', 'Ba', 'Ra',
  'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd',
  'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Al', 'Ga', 'In', 'Sn', 'Tl', 'Pb', 'Bi', 'Po',
  'B', 'Si', 'Ge', 'As', 'Sb', 'Te', 'La', 'Ce', 'Pr', 'Nd', 'Pm', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb', 'Lu',
  'Ac', 'Th', 'Pa', 'U', 'Np', 'Pu', 'Am', 'Cm', 'Bk', 'Cf', 'Es',
]);
const CLASSES = [
  // İlaçlar (PubChem ilaç adları ya da tedavi edici MeSH etkisi)
  { id: 'd-abx', cat: DRUG, tr: 'Antibiyotikler', en: 'Antibiotics' },
  { id: 'd-fung', cat: DRUG, tr: 'Antifungaller', en: 'Antifungals' },
  { id: 'd-vir', cat: DRUG, tr: 'Antiviraller', en: 'Antivirals' },
  { id: 'd-par', cat: DRUG, tr: 'Antiparaziter ve sıtma ilaçları', en: 'Antiparasitics and antimalarials' },
  { id: 'd-onc', cat: DRUG, tr: 'Kanser ilaçları', en: 'Cancer drugs' },
  { id: 'd-pain', cat: DRUG, tr: 'Ağrı kesiciler ve antiinflamatuvarlar', en: 'Analgesics and anti-inflammatories' },
  { id: 'd-cv', cat: DRUG, tr: 'Kalp ve damar ilaçları', en: 'Cardiovascular drugs' },
  { id: 'd-met', cat: DRUG, tr: 'Diyabet ve metabolizma ilaçları', en: 'Diabetes and metabolic drugs' },
  { id: 'd-cns', cat: DRUG, tr: 'Sinir sistemi ve psikiyatri ilaçları', en: 'Nervous system and psychiatric drugs' },
  { id: 'd-anes', cat: DRUG, tr: 'Anestezikler', en: 'Anaesthetics' },
  { id: 'd-resp', cat: DRUG, tr: 'Solunum ve alerji ilaçları', en: 'Respiratory and allergy drugs' },
  { id: 'd-gi', cat: DRUG, tr: 'Sindirim sistemi ilaçları', en: 'Gastrointestinal drugs' },
  { id: 'd-horm', cat: DRUG, tr: 'Hormon ve endokrin ilaçları', en: 'Hormonal and endocrine drugs' },
  { id: 'd-imm', cat: DRUG, tr: 'Bağışıklık sistemi ilaçları', en: 'Immune system drugs' },
  { id: 'd-other', cat: DRUG, tr: 'Diğer ilaçlar', en: 'Other drugs' },
  // Tarım ve çevre
  { id: 'a-ins', cat: AGRO, tr: 'İnsektisitler ve akarisitler', en: 'Insecticides and acaricides' },
  { id: 'a-herb', cat: AGRO, tr: 'Herbisitler ve bitki büyüme düzenleyicileri', en: 'Herbicides and plant growth regulators' },
  { id: 'a-fung', cat: AGRO, tr: 'Fungisitler ve diğer pestisitler', en: 'Fungicides and other pesticides' },
  { id: 'a-op', cat: AGRO, tr: 'Organofosforlu bileşikler (tiyofosfatlar)', en: 'Organophosphorus compounds (thiophosphates)' },
  { id: 'a-poll', cat: AGRO, tr: 'Çevre kirleticileri (PAH, polihalojenli aromatikler)', en: 'Environmental pollutants (PAHs, polyhalogenated aromatics)' },
  // Gıda
  { id: 'f-add', cat: FOOD, tr: 'Gıda katkı maddeleri', en: 'Food additives' },
  { id: 'f-aroma', cat: FOOD, tr: 'Aroma ve koku bileşenleri', en: 'Flavour and aroma compounds' },
  // Doğal ürünler
  { id: 'n-flav', cat: NAT, tr: 'Flavonoitler ve polifenoller', en: 'Flavonoids and polyphenols' },
  { id: 'n-glyc', cat: NAT, tr: 'Glikozitler ve saponinler', en: 'Glycosides and saponins' },
  { id: 'n-macro', cat: NAT, tr: 'Makrolitler ve poliketitler', en: 'Macrolides and polyketides' },
  { id: 'n-alk', cat: NAT, tr: 'Alkaloitler', en: 'Alkaloids' },
  { id: 'n-terp', cat: NAT, tr: 'Terpenoitler ve diğer doğal ürünler', en: 'Terpenoids and other natural products' },
  // Biyokimya
  { id: 'peptide', cat: BIO, tr: 'Amino asitler ve peptitler', en: 'Amino acids and peptides' },
  { id: 'nucleo', cat: BIO, tr: 'Nükleozitler, nükleotitler ve bazlar', en: 'Nucleosides, nucleotides and bases' },
  { id: 'sugar', cat: BIO, tr: 'Şekerler ve şeker türevleri', en: 'Sugars and sugar derivatives' },
  { id: 'lipid', cat: BIO, tr: 'Lipitler ve yağ asitleri', en: 'Lipids and fatty acids' },
  { id: 'steroid', cat: BIO, tr: 'Steroitler', en: 'Steroids' },
  { id: 'bioact', cat: BIO, tr: 'Biyoaktif moleküller ve enzim inhibitörleri', en: 'Bioactive molecules and enzyme inhibitors' },
  // Organik kimya
  { id: 'dye', cat: ORG, tr: 'Boyalar, floresan işaretleyiciler ve indikatörler', en: 'Dyes, fluorescent labels and indicators' },
  { id: 'metal', cat: ORG, tr: 'Metal ve organoelement bileşikleri', en: 'Metal and organoelement compounds' },
  { id: 'nhet', cat: ORG, tr: 'Azotlu heterohalkalı bileşikler', en: 'Nitrogen heterocyclic compounds' },
  { id: 'ohet', cat: ORG, tr: 'Oksijenli ve kükürtlü heterohalkalı bileşikler', en: 'Oxygen and sulfur heterocyclic compounds' },
  { id: 'phos', cat: ORG, tr: 'Fosforlu bileşikler', en: 'Phosphorus compounds' },
  { id: 'halo', cat: ORG, tr: 'Halojenli bileşikler', en: 'Halogenated compounds' },
  { id: 'sulfur', cat: ORG, tr: 'Kükürtlü bileşikler', en: 'Sulfur compounds' },
  { id: 'arom', cat: ORG, tr: 'Aromatik bileşikler', en: 'Aromatic compounds' },
  { id: 'aliph', cat: ORG, tr: 'Alifatik bileşikler', en: 'Aliphatic compounds' },
  // Anorganik kimya (karbonsuz bileşikler; tuzlar çok bileşenli olabilir)
  { id: 'i-metal', cat: INORG, tr: 'Metal bileşikleri, tuzlar ve kompleksler', en: 'Metal compounds, salts and complexes' },
  { id: 'i-nonmetal', cat: INORG, tr: 'Ametal bileşikleri (oksitler, asitler, tuzlar)', en: 'Non-metal compounds (oxides, acids, salts)' },
];

// MeSH farmakolojik etkisi → sınıf (ilk eşleşen)
const PHARM_RULES = [
  [/Insecticid|Acaricid|Pediculicid|Insect Repellent|Molluscacid|Rodenticid|Nematicid/i, 'a-ins'],
  [/Herbicid|Plant Growth Regulator|Defoliant/i, 'a-herb'],
  [/Fungicides, Industrial|^Pesticides|Pesticide/i, 'a-fung'],
  [/Environmental Pollutant|Water Pollutant|Air Pollutant|Soil Pollutant/i, 'a-poll'],
  [/Food Additive|Sweetening|Flavoring|Food Preservative|Food Coloring|Emulsifying/i, 'f-add'],
  [/Anti-Bacterial|Antitubercular|Antibiotics, Antitubercular|beta-Lactamase|Anti-Infective Agents, Urinary/i, 'd-abx'],
  [/Antifungal/i, 'd-fung'],
  [/Antiviral|Anti-HIV|Anti-Retroviral|Reverse Transcriptase Inhibitor/i, 'd-vir'],
  [/Antimalarial|Antiprotozoal|Anthelmintic|Antiparasitic|Trypanocidal|Leishmanicid|Amebicid|Schistosomicid|Antitrichomonal/i, 'd-par'],
  [/Antineoplastic|Antimitotic|Tubulin Modulator|Topoisomerase|Antibiotics, Antineoplastic/i, 'd-onc'],
  [/Analgesic|Anti-Inflammatory|Antipyretic|Narcotic|Cyclooxygenase/i, 'd-pain'],
  [/Antihypertensive|Anti-Arrhythmia|Cardiotonic|Vasodilator|Vasoconstrictor|Diuretic|Anticoagulant|Fibrinolytic|Platelet Aggregation|Hypolipidemic|Anticholesteremic|Calcium Channel Blocker|Adrenergic beta-Antagonist|Hydroxymethylglutaryl-CoA|Angiotensin/i, 'd-cv'],
  [/Hypoglycemic|Antiobesity|Appetite Depressant/i, 'd-met'],
  [/Antidepressive|Antipsychotic|Anticonvulsant|Hypnotics|Anti-Anxiety|Central Nervous System|Psychotropic|Antiparkinson|Nootropic|Neuroprotective|Dopamine|Serotonin|Muscle Relaxants|Cholinesterase Inhibitor|Excitatory Amino Acid|GABA/i, 'd-cns'],
  [/Anesthetic/i, 'd-anes'],
  [/Histamine|Anti-Asthmatic|Bronchodilator|Antitussive|Anti-Allergic|Expectorant/i, 'd-resp'],
  [/Anti-Ulcer|Gastrointestinal|Antiemetic|Laxative|Proton Pump|Cathartic|Antidiarrheal/i, 'd-gi'],
  [/Hormone|Contraceptive|Estrogen|Androgen|Glucocorticoid|Thyroid|Progestin|Steroid Synthesis Inhibitor|Aromatase/i, 'd-horm'],
  [/Immunosuppressive|Immunologic|Antirheumatic|Adjuvants/i, 'd-imm'],
  [/Fluorescent Dye|Coloring Agent|Indicators and Reagents|Contrast Media|Histological|Photosensitizing/i, 'dye'],
];
const THERAPEUTIC = new Set(['d-abx', 'd-fung', 'd-vir', 'd-par', 'd-onc', 'd-pain', 'd-cv', 'd-met', 'd-cns', 'd-anes', 'd-resp', 'd-gi', 'd-horm', 'd-imm']);
const ORGANIC = new Set(['C', 'H', 'N', 'O', 'S', 'P', 'F', 'Cl', 'Br', 'I', 'B', 'Si', 'Se']);
const STEROID = '[#6]1~[#6]~[#6]~[#6]2~[#6](~[#6]~1)~[#6]~[#6]~[#6]1~[#6]~2~[#6]~[#6]~[#6]2~[#6]~[#6]~[#6]~[#6]~1~2';

// Türkçeleştirilen adda kelime başlarının büyük/küçük harfini özgün addaki gibi yap
// ("N-(4-nitrophenyl)" → "N-(4-nitrofenil)", "Nitrofenil" değil)
function matchCase(orig, tr) {
  const SEP = /([\s\-(),[\]{}:;'′]+)/;
  const a = orig.split(SEP);
  const b = tr.split(SEP);
  if (a.length !== b.length) return tr;
  return b
    .map((w, i) => {
      const o = a[i];
      if (!w || !o || SEP.test(w)) return w;
      const oc = o.charAt(0);
      if (oc === oc.toLowerCase() && oc !== oc.toUpperCase()) return w.charAt(0).toLocaleLowerCase('tr') + w.slice(1);
      return w;
    })
    .join('');
}

// Kod biçimli adlar (ICI 145680, SR-141716, L-365,260) Türkçeleştirilmez
const CODE_LIKE = /^[A-Z][A-Za-z]{0,4}[\s-]?\d[\d,.\-]*[A-Za-z]?$/;

// Alfabetik sıralama anahtarı: baştaki konum numaraları, stereo ve tek harfli önekler atlanır
function sortKey(name) {
  let k = name;
  for (let i = 0; i < 4; i++) {
    k = k
      .replace(/^[^\p{L}]+/u, '')
      .replace(/^(?:[NOSLDRZEPC]|alfa|beta|gama|delta|omega|cis|trans|endo|ekzo|exo|sek|ter|tert|izo|neo|nor|bis|tris)(?=[\d,'′]*[-)])[\d,'′]*[-)]+/iu, '')
      .replace(/^[\u0391-\u03c9](?=[\d,'′]*[-)])[\d,'′]*[-)]+/u, '') // α-, β-, Δ9- …
      .replace(/^\([^)]{0,12}\)-?/u, '');
  }
  // Hâlâ harfle başlamıyorsa (Δ(9)-…, (3β,13α)-…, Z,4E)-…): ilk anlamlı sözcüğe atla
  k = k.replace(/^.*?(?=[A-Za-zÇĞİÖŞÜçğıöşü]{3})/su, '');
  return k || name;
}

function elementsOf(formula) {
  return new Set((formula || '').match(/[A-Z][a-z]?/g) || []);
}

// RDKit molünden ağır atom sayısı ve element kümesi (toplu dosyalarda formül/HAC gelmez)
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

async function main() {
  if (isMainThread && THREADS > 1) return mainParallel();
  const W = isMainThread ? null : workerData; // { from, to }: bu iş parçacığının aday aralığı
  const RD = await require('@rdkit/rdkit')();
  RD.disable_logging();
  const q = (s) => RD.get_qmol(s);
  const Q = {
    block: BLOCK_SMARTS.map(([s, n]) => [q(s), n]),
    nitro: q(NITRO),
    peroxide: q(PEROXIDE),
    aminoAcid: q('[NX3;!$(N-C=O)][CX4][CX3](=O)[OX2H1,OX1-]'),
    peptide: q('[NX3][CX4][CX3](=O)[NX3][CX4][CX3]=O'),
    nucleobase: q('[$(c1ncc2nc[nH0,nH]c2n1),$(O=c1nc[nH0,nH]cc1),$(O=c1cc[nH0,nH]c(=O)[nH]1),$(O=c1[nH]c(=O)cc[nH0]1),$(c1nc2c(nc[n]2)c(N)n1),$(O=c1ccn([#6])c(=O)[nH]1)]'),
    // Piranoz (O + 5 C) ve furanoz (O + 4 C) halkası, en az iki oksijen sübstitüentiyle
    sugarRing: q('[OX2;R1]1[CX4;R1][CX4;R1]([OX2])[CX4;R1]([OX2])[CX4;R1][CX4;R1]1'),
    furanose: q('[OX2;R1]1[CX4;R1][CX4;R1]([OX2])[CX4;R1]([OX2])[CX4;R1]1'),
    steroid: q(STEROID),
    longChain: q('[CH2][CH2][CH2][CH2][CH2][CH2][CH2][CH2]'),
    acidEster: q('[CX3](=O)[OX2][#6]'),
    acid: q('[CX3](=O)[OX2H1,OX1-]'),
    nRing: q('[#7;R]'),
    oRing: q('[#8,#16;R]'),
    aromatic: q('a'),
    flavonoid: [
      'O=c1cc(-c2ccccc2)oc2ccccc12', 'O=C1CC(c2ccccc2)Oc2ccccc21', 'O=c1c(-c2ccccc2)coc2ccccc12', 'C1CC(c2ccccc2)Oc2ccccc21',
      'O=C(C=Cc1ccccc1)c1ccccc1', 'O=c1ccc2ccccc2o1', 'O=c1c2ccccc2oc2ccccc12', 'c1ccc(C=Cc2ccccc2)cc1', 'O=C1c2ccccc2C(=O)c2ccccc21',
      '[o+]1c(-c2ccccc2)ccc2ccccc12',
    ].map(q),
    phenolOH: q('c[OX2H]'),
    arylO: q('c[OX2]'),
    basicRingN: q('[$([NX3;R;!$(N-[C,S]=[O,S]);!$(N-a)]),$([nX2;r6])]'),
    amide: q('[NX3][CX3]=O'),
    lactoneMacro: q('[C;R](=O)[O;R]'),
    pThio: q('P(=S)([O,S])[O,S]'),
    pah: q('c1ccc2cc3ccccc3cc2c1'),
    pah2: q('c1ccc2c(c1)ccc1ccccc12'),
    dioxin: q('c1ccc2Oc3ccccc3Oc2c1'),
    ester: q('[#6][CX3](=O)[OX2][#6]'),
    carbonyl: q('[CX3]=O'),
    aldehyde: q('[CX3H1](=O)[#6]'),
  };
  const count = (m, qm) => {
    const raw = m.get_substruct_matches(qm);
    if (!raw || raw === '{}') return 0;
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.length : 1;
  };
  const MACRO = q('[r{12-}]');
  const macroRing = (m) => !!MACRO && has(m, MACRO);
  const has = (m, qm) => {
    const raw = m.get_substruct_match(qm);
    return !!raw && raw !== '{}';
  };

  // Mevcut kütüphane: CID'ler ve kanonik SMILES (aynı yapı iki kez girmesin)
  const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/pack/index.json'), 'utf8'));
  const haveCid = new Set(Object.keys(index.entries).filter((k) => k.startsWith('cid:')).map((k) => Number(k.slice(4))));
  const haveCanon = new Set();
  for (const [, smi] of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/pack/smiles.json'), 'utf8')).items) {
    const m = RD.get_mol(smi);
    if (m) {
      haveCanon.add(m.get_smiles());
      m.delete();
    }
  }

  // MeSH farmakolojik etkileri (terim → etkiler) ve PubChem ilaç adı listesi
  const pharm = new Map();
  for (const l of fs.readFileSync(path.join(CACHE, 'MeSH-Pharm'), 'utf8').split('\n')) {
    const [t, ...acts] = l.split('\t');
    if (t && acts.length) pharm.set(t.toLowerCase(), acts);
  }
  const meshTerms = new Map();
  for (const l of fs.readFileSync(path.join(CACHE, 'CID-MeSH'), 'utf8').split('\n')) {
    const [c, ...t] = l.split('\t');
    if (c && t.length) meshTerms.set(Number(c), t);
  }
  const drugCids = new Set(
    zlib.gunzipSync(fs.readFileSync(path.join(CACHE, 'Drug-Names.tsv.gz'))).toString('utf8').split('\n').slice(1).map((l) => Number(l.split('\t')[2])).filter(Boolean),
  );
  const actionsOf = (cid) => {
    const out = new Set();
    for (const t of meshTerms.get(cid) || []) for (const a of pharm.get(t.toLowerCase()) || []) out.add(a);
    return [...out];
  };
  const pharmClass = (acts, preferTherapeutic) => {
    const hits = [];
    for (const a of acts) for (const [re, id] of PHARM_RULES) if (re.test(a)) hits.push(id);
    if (preferTherapeutic) return hits.find((h) => THERAPEUTIC.has(h)) || null;
    return hits[0] || null;
  };

  const candFile = path.join(CACHE, 'candidates.ndjson');
  const candTotal = Number(process.env.XL_LIMIT) || Infinity;
  const why = {};
  const drop = (k) => (why[k] = (why[k] || 0) + 1);
  const rows = [];
  const seenCanon = new Set();
  const seenName = new Set();
  let i = 0;
  const rl = readline.createInterface({ input: fs.createReadStream(candFile), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line) continue;
    if (i >= candTotal || (W && i >= W.to)) break;
    if (W && i < W.from) {
      i++;
      continue;
    }
    const p = JSON.parse(line);
    if (++i % 50000 === 0) console.log(`  ${i} aday · seçilen ${rows.length}`);
    if (haveCid.has(p.CID)) { drop('kütüphanede'); continue; }
    const smi = p.SMILES || '';
    if (!smi) { drop('smiles yok'); continue; }
    const multi = smi.includes('.');
    if (/\[\d+[A-Z]/.test(smi)) { drop('izotop'); continue; }
    let name = (p.Title || '').trim();
    const CAS = /^\d{2,7}-\d{2}-\d$/;
    if (!name || /^CID\s/i.test(name) || name.length > MAX_NAME || CAS.test(name)) name = (p.mesh || '').trim();
    if (CAS.test(name) || /^[\d\s\-.,]+$/.test(name)) name = '';
    if (!name || name.length > MAX_NAME || /^\d+$/.test(name)) { drop('ad'); continue; }
    if (BLOCK_NAME.test(name) || EXPLOSIVE_NAME.test(name) || BLOCK_NAME.test(p.mesh || '') || EXPLOSIVE_NAME.test(p.mesh || '')) { drop('dışlanan ad'); continue; }
    let m = null;
    try {
      m = RD.get_mol(smi);
      if (!m) { drop('okunamadı'); continue; }
      const { hac, el } = molStats(m);
      if (hac < 2 || hac > 100) { drop('boyut'); continue; }
      const carbonFree = !el.has('C');
      // Çok bileşenli: karbonsuz tuzlara (anorganik) izin, organik karışımlar atılır
      if (multi && !carbonFree) { drop('çok bileşenli'); continue; }
      if (Q.block.some(([qm]) => has(m, qm))) { drop('dışlanan yapı'); continue; }
      if (count(m, Q.nitro) >= 3 || count(m, Q.peroxide) >= 2) { drop('patlayıcı benzeri'); continue; }
      const canon = m.get_smiles();
      // Karbonsuz (anorganik/organometalik) yapılarda RDKit kanonik SMILES bazen geri okunamıyor;
      // uygulamada 3B üretilemeyecek bu bozuk kayıtları ele
      if (carbonFree) {
        const back = RD.get_mol(canon);
        const ok = back && back.is_valid();
        if (back) back.delete();
        if (!ok) { drop('kanonik bozuk'); continue; }
      }
      if (haveCanon.has(canon) || seenCanon.has(canon)) { drop('aynı yapı'); continue; }
      const key = name.toLowerCase();
      if (seenName.has(key)) { drop('aynı ad'); continue; }
      seenCanon.add(canon);
      seenName.add(key);

      // Bölüm ve sınıf: önce ilaç / tarım / gıda bilgisi, sonra yapısal kurallar
      const acts = actionsOf(p.CID);
      const stereo = (canon.match(/@/g) || []).length - (canon.match(/@@/g) || []).length; // her merkez bir kez
      const halogen = ['F', 'Cl', 'Br', 'I'].some((h) => el.has(h));
      const nC = (canon.match(/C(?!l)|c/g) || []).length;
      const aromAtoms = (canon.match(/[cnosp](?![a-z])/g) || []).length;
      const ringClosures = (canon.match(/\d|%\d\d/g) || []).length / 2;
      const isSteroid = has(m, Q.steroid);
      const isSugar = has(m, Q.sugarRing) || has(m, Q.furanose);
      let cls = null;
      // Karbonsuz → anorganik (metal varsa metal/tuz/kompleks, yoksa ametal)
      if (carbonFree) cls = [...el].some((e) => METAL.has(e)) ? 'i-metal' : 'i-nonmetal';
      if (!cls && drugCids.has(p.CID)) cls = pharmClass(acts, true) || 'd-other';
      if (!cls) {
        const pc = pharmClass(acts, false);
        if (pc && (THERAPEUTIC.has(pc) || pc.startsWith('a-') || pc.startsWith('f-') || pc === 'dye')) cls = pc;
        else if (acts.length) cls = 'bioact';
      }
      if (!cls) {
        if ([...el].some((e) => !ORGANIC.has(e))) cls = 'metal';
        else if (!el.has('N') && (has(m, Q.dioxin) || (el.has('C') && [...el].every((e) => ['C', 'H'].includes(e)) && (has(m, Q.pah) || has(m, Q.pah2)))))
          cls = 'a-poll';
        else if (halogen && aromAtoms >= 6 && ((canon.match(/Cl|Br/g) || []).length >= 4) && [...el].every((e) => ['C', 'H', 'O', 'Cl', 'Br'].includes(e)))
          cls = 'a-poll';
        else if (has(m, Q.peptide) || (has(m, Q.aminoAcid) && hac <= 30)) cls = 'peptide';
        else if (has(m, Q.nucleobase)) cls = 'nucleo';
        else if (el.has('P') && !isSugar && has(m, Q.pThio)) cls = 'a-op';
        else if (isSugar && (isSteroid || aromAtoms >= 6 || ringClosures >= 3)) cls = 'n-glyc';
        else if (isSugar) cls = 'sugar';
        else if (isSteroid) cls = 'steroid';
        else if (has(m, Q.longChain) && (has(m, Q.acid) || has(m, Q.acidEster))) cls = 'lipid';
        else if (!halogen && !el.has('N') && !el.has('S') && Q.flavonoid.some((fq) => has(m, fq)) && count(m, Q.arylO) >= 2) cls = 'n-flav';
        else if (!halogen && stereo >= 3 && hac >= 18 && has(m, Q.lactoneMacro) && macroRing(m)) cls = 'n-macro';
        else if (!halogen && !el.has('S') && !el.has('P') && stereo >= 2 && has(m, Q.basicRingN) && count(m, Q.amide) <= 1) cls = 'n-alk';
        else if (!halogen && !el.has('N') && !el.has('P') && !el.has('S') && nC >= 10 && stereo >= 2 && aromAtoms <= 6) cls = 'n-terp';
        else if (hac <= 14 && [...el].every((e) => ['C', 'H', 'O'].includes(e)) && aromAtoms <= 6 && (canon.match(/O/g) || []).length <= 3 &&
          !has(m, Q.acid) && (has(m, Q.ester) || has(m, Q.aldehyde) || has(m, Q.carbonyl)))
          cls = 'f-aroma';
        else if (has(m, Q.nRing)) cls = 'nhet';
        else if (has(m, Q.oRing)) cls = 'ohet';
        else if (el.has('P')) cls = 'phos';
        else if (halogen) cls = 'halo';
        else if (el.has('S')) cls = 'sulfur';
        else if (has(m, Q.aromatic)) cls = 'arom';
        else cls = 'aliph';
      }

      const en = name.charAt(0).toUpperCase() + name.slice(1);
      let tr = CODE_LIKE.test(name) ? name : matchCase(name, translit(name));
      tr = tr.charAt(0).toLocaleUpperCase('tr') + tr.slice(1);
      rows.push({ cid: p.CID, tr, en: en === tr ? 0 : en, smi: canon, cls, key: sortKey(tr), nk: key });
    } catch (e) {
      drop('işlem hatası'); // bozuk/sorunlu molekül: atla, iş parçacığı devam etsin
    } finally {
      if (m) m.delete();
    }
  }
  if (W) {
    // Sonucu diske yaz (checkpoint): büyük rows postMessage'dan geçmez, süreç ölse bile korunur
    const partFile = path.join(CACHE, `part-${W.from}-${W.to}.json`);
    fs.writeFileSync(partFile, JSON.stringify({ rows, why }));
    parentPort.postMessage({ partFile });
    return;
  }
  writeOutput(rows, why);
}

// Paralel: adaylar eşit aralıklara bölünür; her aralıktaki tekrarlar orada, aralıklar arası burada elenir
async function mainParallel() {
  const candFile = path.join(CACHE, 'candidates.ndjson');
  let total = 0;
  for await (const chunk of fs.createReadStream(candFile)) for (let k = 0; k < chunk.length; k++) if (chunk[k] === 10) total++;
  total = Math.min(total, Number(process.env.XL_LIMIT) || Infinity);
  // Adaylar THREADS'ten çok parçaya bölünür (dalga dalga): biten her parça diske yazılır (checkpoint),
  // böylece 30 dk arka plan sınırında süreç ölse bile sonraki çalıştırma kaldığı yerden sürer.
  const NPARTS = Math.max(THREADS, Number(process.env.XL_PARTS) || THREADS * 3);
  const per = Math.ceil(total / NPARTS);
  console.log(`${total} aday, ${NPARTS} parça, ${THREADS} iş parçacığı`);
  const specs = Array.from({ length: NPARTS }, (_, t) => {
    const from = t * per;
    const to = Math.min(total, (t + 1) * per);
    return { from, to, file: path.join(CACHE, `part-${from}-${to}.json`) };
  }).filter((s) => s.from < s.to);
  let next = 0;
  let doneParts = 0;
  async function runner() {
    while (next < specs.length) {
      const s = specs[next++];
      if (fs.existsSync(s.file) && fs.statSync(s.file).size > 0) { doneParts++; continue; }
      await new Promise((resolve, reject) => {
        const w = new Worker(__filename, { workerData: { from: s.from, to: s.to }, resourceLimits: { maxOldGenerationSizeMb: 2560 } });
        w.once('message', () => { doneParts++; console.log(`  parça bitti ${doneParts}/${specs.length}`); resolve(); });
        w.once('error', reject);
        w.once('exit', (code) => code && reject(new Error(`parça ${s.from}-${s.to}: çıkış ${code}`)));
      });
    }
  }
  await Promise.all(Array.from({ length: THREADS }, runner));
  const why = {};
  const rows = [];
  const seenCanon = new Set();
  const seenName = new Set();
  for (const s of specs) {
    const part = JSON.parse(fs.readFileSync(s.file, 'utf8'));
    for (const [k, v] of Object.entries(part.why)) why[k] = (why[k] || 0) + v;
    for (const r of part.rows) {
      if (seenCanon.has(r.smi)) why['aynı yapı'] = (why['aynı yapı'] || 0) + 1;
      else if (seenName.has(r.nk)) why['aynı ad'] = (why['aynı ad'] || 0) + 1;
      else {
        seenCanon.add(r.smi);
        seenName.add(r.nk);
        rows.push(r);
      }
    }
  }
  writeOutput(rows, why);
}

function writeOutput(rows, why) {
  console.log(`Seçilen: ${rows.length} · dışlanan: ${JSON.stringify(why)}`);

  // Sınıf içinde alfabetik, 1000'lik gruplar; başlıkta harf aralığı
  const coll = new Intl.Collator('tr', { sensitivity: 'base', numeric: true });
  const initial = (s) => {
    const c = (s.match(/[\p{L}]/u) || ['#'])[0].toLocaleUpperCase('tr');
    return /[A-ZÇĞİÖŞÜ]/.test(c) ? c : '#';
  };
  const classes = [];
  const groups = [];
  const outRows = [];
  const byCls = new Map();
  for (const r of rows) (byCls.get(r.cls) || byCls.set(r.cls, []).get(r.cls)).push(r);
  for (const c of CLASSES) {
    // Sıra: yalnızca harflere göre (konum numaraları ve Yunan harfleri yok sayılır), sonra tam anahtar
    const list = byCls.get(c.id) || [];
    for (const r of list) r.lk = r.key.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, '');
    list.sort((a, b) => coll.compare(a.lk, b.lk) || coll.compare(a.key, b.key) || coll.compare(a.tr, b.tr));
    if (!list.length) continue;
    const k0 = classes.push({ c: c.cat, t: c.tr, e: c.en }) - 1;
    const parts = Math.ceil(list.length / GROUP_SIZE);
    const labels = new Set();
    for (let k = 0; k < parts; k++) {
      const chunk = list.slice(k * GROUP_SIZE, (k + 1) * GROUP_SIZE);
      // Aralık, sözlükteki kılavuz sözcükler gibi: ilk ve son adın baş harfleri; aynıysa
      // ayrışana kadar uzatılır ("A–K", "Ba–Bi", "Dih–Dim"). Latin harfle başlamayanlar atlanır.
      const words = chunk.map((r) => r.lk).filter((w) => w && initial(w) !== '#');
      const w0 = (words[0] || '#').toLocaleLowerCase('tr');
      const w1 = (words[words.length - 1] || '#').toLocaleLowerCase('tr');
      let L = 1;
      while (L < 8 && w0.slice(0, L) === w1.slice(0, L)) L++;
      const cap = (w) => w.charAt(0).toLocaleUpperCase('tr') + w.slice(1, L);
      // Başlıklar çekirdek kütüphanedeki gibi: "Alkaloitler (A–K)"; tek parçalı sınıflar yalın ad
      // (aynı adlı çekirdek alt bölüm varsa uygulama ikisini birleştirir)
      const base = parts > 1 ? `${cap(w0)}–${cap(w1)}` : '';
      let r = base;
      for (let n = 2; labels.has(r); n++) r = `${base} ${n}`;
      labels.add(r);
      groups.push({ k: k0, r, n: chunk.length });
      for (const x of chunk) outRows.push(x);
    }
    console.log(`  ${c.cat} › ${c.tr}: ${list.length}`);
  }
  // Eski paketler silinir (parça sayısı değişmiş olabilir)
  for (const f of fs.readdirSync(PACK)) if (/^xl(-[ns]\d+)?\.pak$/.test(f)) fs.unlinkSync(path.join(PACK, f));
  const shards = Math.ceil(outRows.length / SHARD);
  const write = (name, obj) => {
    const gz = zlib.gzipSync(JSON.stringify(obj), { level: 9 });
    fs.writeFileSync(path.join(PACK, name), gz);
    return gz.length;
  };
  let bytes = 0;
  for (let s = 0; s < shards; s++) {
    const part = outRows.slice(s * SHARD, (s + 1) * SHARD);
    bytes += write(`xl-n${s}.pak`, part.map((x) => [x.cid, x.tr, x.en]));
    bytes += write(`xl-s${s}.pak`, part.map((x) => [x.cid, x.smi]));
  }
  const meta = { v: 3, built: new Date().toISOString().slice(0, 10), total: outRows.length, shard: SHARD, shards, classes, groups };
  bytes += write('xl.pak', meta);
  console.log(`xl: ${outRows.length} yapı, ${classes.length} sınıf, ${groups.length} grup, ${shards}×2 parça · ${(bytes / 1048576).toFixed(1)} MB gzip`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
