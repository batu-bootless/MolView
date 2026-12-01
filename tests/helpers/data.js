/* Birim testleri için ortak yardımcılar: kütüphane ve çevrimdışı paket okuma. */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..', '..');

function loadLibrary() {
  require(path.join(ROOT, 'js/data/library.js'));
  require(path.join(ROOT, 'js/data/library-ext.js'));
  return globalThis.M3D.LIBRARY;
}

let index;
function packIndex() {
  if (!index) index = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/pack/index.json'), 'utf8'));
  return index;
}

const shards = new Map();
function packRecord(key) {
  const ref = packIndex().entries[key.toLowerCase()];
  if (!ref) return null;
  if (!shards.has(ref.s)) {
    const raw = zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'data/pack', `${ref.s}.pak`)));
    shards.set(ref.s, JSON.parse(raw.toString('utf8')));
  }
  return { ...ref, ...shards.get(ref.s)[ref.id] };
}

// Toplu eklenen PDB yapıları pakete girmez, çevrimiçi yüklenir (tools/build_pack.js)
function onlineOnlyQueries() {
  const file = path.join(ROOT, 'tools/library_src/07-toplu.txt');
  const set = new Set();
  if (!fs.existsSync(file)) return set;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const q = line.split('|')[0].trim();
    if (/^pdb:/i.test(q)) set.add(q.toLowerCase());
  }
  return set;
}

module.exports = { ROOT, loadLibrary, packIndex, packRecord, onlineOnlyQueries };
