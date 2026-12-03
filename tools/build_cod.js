#!/usr/bin/env node
/*
 * Çevrimdışı kristal paketini üretir: tools/.cache/cod/*.cif → data/pack/cod.pak
 * Biçim: { built, records: { "<indirgenmiş formül>": { id, name, cif } } }
 * Uygulamada M3D.COD.offline(formula) bu paketi okur (varsa çevrimiçi aramadan önce).
 * Ağ gerektirmez; önce `npm run fetch:cod` çalıştırılmalıdır.
 *
 * Kullanım: node tools/build_cod.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CACHE = path.join(ROOT, 'tools', '.cache', 'cod');
const OUT = path.join(ROOT, 'data', 'pack', 'cod.pak');

function main() {
  if (!fs.existsSync(CACHE)) {
    console.error(`Önbellek yok: ${CACHE}\nÖnce: npm run fetch:cod`);
    process.exit(1);
  }
  const records = {};
  let n = 0;
  for (const f of fs.readdirSync(CACHE)) {
    if (!f.endsWith('.cif')) continue;
    const formula = f.slice(0, -4);
    const cif = fs.readFileSync(path.join(CACHE, f), 'utf8');
    let meta = {};
    const side = path.join(CACHE, `${formula}.json`);
    if (fs.existsSync(side)) {
      try {
        meta = JSON.parse(fs.readFileSync(side, 'utf8'));
      } catch {
        /* yoksay */
      }
    }
    records[formula] = { id: meta.id || null, name: meta.name || null, cif };
    n++;
  }
  if (n === 0) {
    // Hiç CIF indirilememiş (ör. kaynak kesintisi). Boş/yanıltıcı paket yazma; mevcut
    // paket varsa dokunma. Özellik çevrimiçi yola düşer.
    console.log(`Önbellekte kristal yok (${CACHE}); cod.pak yazılmadı.`);
    return;
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ built: new Date().toISOString().slice(0, 10), records }));
  const kb = Math.round(fs.statSync(OUT).size / 1024);
  console.log(`cod.pak: ${n} kristal → ${OUT} (${kb} KB)`);
}

main();
