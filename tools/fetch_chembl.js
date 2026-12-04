#!/usr/bin/env node
'use strict';
/*
 * ChEMBL adlı ve klinik/onaylı bileşiklerin üst verisini çeker (ad + klinik faz + tür).
 * Yapı (SMILES/InChIKey) ayrıca chembl_37_chemreps.txt.gz'den okunur; burada yalnızca
 * ad/faz üst verisi alınır (molekül yapısı API'den istenmez → küçük yük).
 *
 *   Girdi  : ChEMBL REST API (molecule) — sayfalı
 *   Çıktı  : tools/.cache/chembl/named.ndjson  { id, name, phase, type, withdrawn }
 *            (id = "CHEMBL123" biçimi; pref_name olan VEYA max_phase>=1 olan bileşikler)
 *
 * Veri ChEMBL'dendir (EMBL-EBI), CC-BY 3.0; atıf Lisanslar ekranında.
 *
 * Çalıştırma: node tools/fetch_chembl.js
 */
const fs = require('fs');
const path = require('path');

const CACHE = path.join(__dirname, '.cache/chembl');
const PAGES = path.join(CACHE, 'pages');
const API = 'https://www.ebi.ac.uk/chembl/api/data/molecule.json';
const ONLY = 'molecule_chembl_id,pref_name,max_phase,molecule_type,withdrawn_flag,natural_product';
const LIMIT = 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchPage(filter, offset, tag) {
  const file = path.join(PAGES, `${tag}-${String(offset).padStart(8, '0')}.json`);
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const url = `${API}?${filter}&only=${ONLY}&limit=${LIMIT}&offset=${offset}`;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(90000) });
      if (res.status === 503 || res.status === 429) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const j = await res.json();
      fs.writeFileSync(file, JSON.stringify(j));
      return j;
    } catch (e) {
      console.log(`  ${tag} offset ${offset}, deneme ${attempt}: ${e.message}`);
      await sleep(2000 * attempt);
    }
  }
  throw new Error(`${tag} offset ${offset} alınamadı`);
}

async function collect(filter, tag) {
  const out = new Map(); // id → kayıt
  let offset = 0;
  let total = null;
  for (;;) {
    const j = await fetchPage(filter, offset, tag);
    const mols = j.molecules || [];
    if (total === null) {
      total = j.page_meta && j.page_meta.total_count;
      console.log(`${tag}: toplam ${total}`);
    }
    for (const m of mols) {
      const id = m.molecule_chembl_id;
      if (!id) continue;
      out.set(id, {
        id,
        name: (m.pref_name || '').trim() || null,
        phase: m.max_phase == null ? null : Number(m.max_phase),
        type: m.molecule_type || null,
        withdrawn: !!m.withdrawn_flag,
        natural: !!m.natural_product,
      });
    }
    offset += LIMIT;
    if (offset % 10000 === 0 || mols.length < LIMIT) console.log(`  ${tag}: ${out.size}/${total}`);
    if (mols.length < LIMIT || (total != null && offset >= total)) break;
    await sleep(200);
  }
  return out;
}

async function main() {
  fs.mkdirSync(PAGES, { recursive: true });
  // Adlı bileşikler (ilaçlar + adlandırılmış biyoaktifler) ve klinik/onaylı bileşikler (adsız olsa da)
  const named = await collect('pref_name__isnull=false', 'named');
  const clinical = await collect('max_phase__gte=1', 'clinical');
  const all = new Map(named);
  for (const [id, rec] of clinical) if (!all.has(id)) all.set(id, rec);
  const fd = fs.openSync(path.join(CACHE, 'named.ndjson'), 'w');
  for (const rec of all.values()) fs.writeSync(fd, JSON.stringify(rec) + '\n');
  fs.closeSync(fd);
  const withName = [...all.values()].filter((r) => r.name).length;
  const clin = [...all.values()].filter((r) => r.phase >= 1).length;
  console.log(`named.ndjson: ${all.size} bileşik (adlı ${withName}, klinik/onaylı ${clin})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
