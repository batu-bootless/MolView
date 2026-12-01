#!/usr/bin/env node
/*
 * Yapı araması (alt yapı / benzerlik) için kütüphanedeki küçük moleküllerin SMILES dizinini üretir.
 *
 *   data/pack/smiles.json   { version, items: [[sorgu, SMILES], ...] }
 *
 * SMILES'lar çevrimdışı paketteki kayıtlardan (PubChem / RCSB özellikleri) okunur; ağ gerekmez.
 * Uygulama bu dosyayı yalnızca "Yapı ara" ilk kez kullanıldığında yükler.
 *
 * Kullanım: node tools/build_smiles.js   (build_pack.js sonunda kendiliğinden çalışır)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const PACK = path.join(ROOT, 'data/pack');

function buildSmilesIndex({ log = console.log } = {}) {
  require(path.join(ROOT, 'js/data/library.js'));
  const ext = path.join(ROOT, 'js/data/library-ext.js');
  if (fs.existsSync(ext)) require(ext);
  const index = JSON.parse(fs.readFileSync(path.join(PACK, 'index.json'), 'utf8'));
  const shards = new Map();
  const record = (ref) => {
    if (!shards.has(ref.s)) {
      const raw = zlib.gunzipSync(fs.readFileSync(path.join(PACK, `${ref.s}.pak`)));
      shards.set(ref.s, JSON.parse(raw.toString('utf8')));
    }
    return shards.get(ref.s)[ref.id];
  };

  const items = [];
  const seenRecord = new Set();
  let missing = 0;
  for (const cat of globalThis.M3D.LIBRARY) {
    for (const g of cat.groups) {
      for (const [, q] of g.items) {
        const ref = index.entries[String(q).toLowerCase()];
        if (!ref || ref.kind !== 'small') continue;
        const id = `${ref.s}/${ref.id}`;
        if (seenRecord.has(id)) continue; // aynı yapı birden çok kategoride
        seenRecord.add(id);
        const smiles = record(ref)?.meta?.props?.SMILES;
        if (!smiles) {
          missing++;
          continue;
        }
        items.push([q, smiles]);
      }
    }
  }
  const out = { version: 1, built: new Date().toISOString().slice(0, 10), items };
  fs.writeFileSync(path.join(PACK, 'smiles.json'), JSON.stringify(out));
  log(`smiles.json: ${items.length} yapı (${missing} kayıtta SMILES yok).`);
  return out;
}

if (require.main === module) buildSmilesIndex();
module.exports = { buildSmilesIndex };
