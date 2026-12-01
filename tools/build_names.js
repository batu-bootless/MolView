#!/usr/bin/env node
/*
 * İngilizce arayüz için kütüphane adları: data/pack/names-en.json { sorgu: "English name" }.
 * Küçük moleküllerde PubChem başlığı, ligandlarda RCSB adı, PDB yapılarında kısaltılmış yapı başlığı.
 * Kaynak çevrimdışı paket (ağ gerekmez). Kullanım: node tools/build_names.js (build_pack sonunda da çalışır)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const PACK = path.join(ROOT, 'data/pack');
const KEEP_UPPER = new Set(['DNA', 'RNA', 'TRNA', 'MRNA', 'HIV', 'ATP', 'ADP', 'NAD', 'NADH', 'NADP', 'FAD', 'GFP', 'NMR', 'HLA', 'MHC', 'II', 'III', 'IV', 'SARS', 'COV', 'CO2', 'B-DNA', 'Z-DNA']);

function sentence(t) {
  if (!t || t !== t.toUpperCase()) return t;
  const out = t.toLowerCase().replace(/[\p{L}\p{N}][\p{L}\p{N}-]*/gu, (w) => (KEEP_UPPER.has(w.toUpperCase()) || /\d/.test(w) ? w.toUpperCase() : w));
  return out.charAt(0).toUpperCase() + out.slice(1);
}

// "The crystal structure of human deoxyhaemoglobin at 1.74 angstroms resolution" → "Human deoxyhaemoglobin"
function cleanPdbTitle(t) {
  // "Crystal structure at 1.9 angstroms resolution of human HIV protease…" → "human HIV protease…"
  const m = t.match(/\bat\s+[\d.]+\s*(a|å|angstroms?)\s+resolution\s+of\s+(an?\s+|the\s+)?(.+)$/i);
  if (m) t = m[3];
  let x = t
    .replace(/^(the\s+)?((high|atomic|ultra-?high)[- ]resolution\s+)?((refined|three-dimensional|3d|x-ray|crystal(lographic)?|solution|nmr|cryo-?em|structural|molecular)\s+)*(structures?|analysis|model)\s+(of|for)\s+(an?\s+|the\s+)?/i, '')
    .replace(/\s+(at|to)\s+[\d.]+\s*(a|å|angstroms?)(\s+resolution)?\b.*$/i, '')
    .replace(/\s+refined\s+at\s+.*$/i, '')
    .trim();
  if (!x || /^((crystal|x-ray|solution|nmr)\s+)?structures?$/i.test(x) || x.length < 4) x = t;
  return x.charAt(0).toUpperCase() + x.slice(1);
}

function shorten(t, max = 60) {
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 40 ? cut.lastIndexOf(' ') : max).replace(/[,;:]$/, '')}…`;
}

function buildNames({ log = console.log } = {}) {
  require(path.join(ROOT, 'js/data/library.js'));
  const ext = path.join(ROOT, 'js/data/library-ext.js');
  if (fs.existsSync(ext)) require(ext);
  const index = JSON.parse(fs.readFileSync(path.join(PACK, 'index.json'), 'utf8'));
  const shards = new Map();
  const rec = (ref) => {
    if (!shards.has(ref.s)) shards.set(ref.s, JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(PACK, `${ref.s}.pak`))).toString('utf8')));
    return shards.get(ref.s)[ref.id];
  };
  const names = {};
  let n = 0;
  for (const cat of globalThis.M3D.LIBRARY) {
    for (const g of cat.groups) {
      for (const [, q] of g.items) {
        if (names[q]) continue;
        const ref = index.entries[String(q).toLowerCase()];
        const meta = ref && rec(ref)?.meta;
        let name = meta && meta.title;
        if (!name) {
          if (!/^(pdb|cid|ligand):/i.test(q)) name = q.charAt(0).toUpperCase() + q.slice(1); // sorgu zaten İngilizce ad
          else continue;
        }
        if (meta && meta.pdbId) name = shorten(cleanPdbTitle(sentence(name)));
        names[q] = name;
        n++;
      }
    }
  }
  fs.writeFileSync(path.join(PACK, 'names-en.json'), JSON.stringify(names));
  log(`names-en.json: ${n} ad.`);
}

if (require.main === module) buildNames();
module.exports = { buildNames };
