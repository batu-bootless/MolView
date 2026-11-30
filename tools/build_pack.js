#!/usr/bin/env node
/*
 * Örnek kütüphanesindeki tüm yapıları indirip data/pack/ altına yazar.
 * Uygulama bu paketi önce dener; böylece kütüphane öğeleri çevrimdışı
 * ve dış API'lere erişimi olmayan ortamlarda (ör. önizleme) da açılır.
 *
 * Kullanım:  node tools/build_pack.js
 * (Proxy arkasında: NODE_USE_ENV_PROXY=1 node tools/build_pack.js)
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
require(path.join(ROOT, 'js/data/library.js'));
const Sources = require(path.join(ROOT, 'js/sources.js'));
const M3D = globalThis.M3D;

const OUT = path.join(ROOT, 'data/pack');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'x';
}

async function fetchEntry(query) {
  const m = query.match(/^(pdb|ligand|cid):(.+)$/i);
  if (!m) return Sources.loadName(query);
  const [, kind, id] = m;
  if (kind === 'pdb') return Sources.loadPDB(id);
  if (kind === 'ligand') return Sources.loadLigand(id);
  return Sources.loadCID(id);
}

async function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, 'small'), { recursive: true });
  fs.mkdirSync(path.join(OUT, 'macro'), { recursive: true });

  const queries = [];
  for (const cat of M3D.LIBRARY) for (const g of cat.groups) for (const it of g.items) queries.push(it[1]);
  for (const q of Object.values(M3D.EXTRA_SYNONYMS)) queries.push(q);
  const unique = [...new Set(queries)];

  const entries = {};
  const titles = new Set();
  let failed = 0;
  for (const q of unique) {
    try {
      const r = await fetchEntry(q);
      // .pdb uzantısı paketleyicide Windows hata ayıklama dosyası sanılıp dışlanır; eşdeğeri .ent kullanılır
      const ext = r.format === 'pdb' ? 'ent' : r.format;
      const file = `${r.kind === 'macro' ? 'macro' : 'small'}/${slug(q)}.${ext}`;
      fs.writeFileSync(path.join(OUT, file), r.data);
      const meta = { ...r.meta, label: null };
      const entry = { file, format: r.format, kind: r.kind, meta };
      entries[q.toLowerCase()] = entry;
      if (meta.cid) entries[`cid:${meta.cid}`] = entry;
      if (meta.title && r.kind === 'small') {
        entries[meta.title.toLowerCase()] = entries[meta.title.toLowerCase()] || entry;
        titles.add(meta.title);
      }
      console.log(`ok   ${q.padEnd(34)} ${file}  (${(r.data.length / 1024).toFixed(0)} KB, ${meta.conformer || r.format})`);
    } catch (e) {
      failed++;
      console.log(`HATA ${q.padEnd(34)} ${e.message}`);
    }
    await sleep(250); // PubChem: saniyede ≤5 istek
  }

  const index = { version: 1, built: new Date().toISOString().slice(0, 10), entries, titles: [...titles].sort() };
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index));
  console.log(`\n${unique.length} sorgu, ${failed} hata → ${OUT}`);
  if (failed) process.exitCode = 1;
}

main();
