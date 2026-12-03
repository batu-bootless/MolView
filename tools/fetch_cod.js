#!/usr/bin/env node
/*
 * Çevrimdışı kristal paketi için gerekli CIF'leri indirir (kamu malı kristal yapı veritabanı, OPTIMADE).
 * Yaygın, güvenli anorganik tuz/oksit/mineraller — PATLAYICI ve KİMYASAL SİLAH yapıları HARİÇ.
 *
 * Akış: her bileşik için OPTIMADE'de indirgenmiş formülle arama → en az atomlu (en basit) kayıt →
 *       <ID>.cif indir → tools/.cache/cod/<formül>.cif. Ağ gerektirir (curl, proxy'ye uyar).
 *       CI'da (açık internet) ya da yerelde çalıştırılır; sonra `npm run build:cod` paketler.
 *
 * Kullanım: node tools/fetch_cod.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const COD = require('../js/cod.js');

const ROOT = path.join(__dirname, '..');
const CACHE = path.join(ROOT, 'tools', '.cache', 'cod');

// Güvenli, yaygın anorganik yapılar: {ad (TR), elementler}. İndirgenmiş formül koddan hesaplanır.
// Bilerek yalnızca zararsız tuz/oksit/mineral/kompleksler; patlayıcı/oksitleyici tuzlar (ör. perklorat,
// azid) ve zehirli savaş maddeleri listede yoktur (mevcut kütüphane dışlama kuralıyla aynı çizgi).
const COMPOUNDS = [
  ['Sodyum klorür (kaya tuzu)', { Na: 1, Cl: 1 }],
  ['Potasyum klorür', { K: 1, Cl: 1 }],
  ['Kalsiyum florür (florit)', { Ca: 1, F: 2 }],
  ['Sodyum florür', { Na: 1, F: 1 }],
  ['Lityum florür', { Li: 1, F: 1 }],
  ['Magnezyum oksit (periklas)', { Mg: 1, O: 1 }],
  ['Kalsiyum oksit', { Ca: 1, O: 1 }],
  ['Çinko oksit (zinkit)', { Zn: 1, O: 1 }],
  ['Alüminyum oksit (korundum)', { Al: 2, O: 3 }],
  ['Demir(III) oksit (hematit)', { Fe: 2, O: 3 }],
  ['Titanyum dioksit (rutil)', { Ti: 1, O: 2 }],
  ['Silisyum dioksit (kuvars)', { Si: 1, O: 2 }],
  ['Bakır(II) oksit (tenorit)', { Cu: 1, O: 1 }],
  ['Kalsiyum karbonat (kalsit)', { Ca: 1, C: 1, O: 3 }],
  ['Magnezyum karbonat (manyezit)', { Mg: 1, C: 1, O: 3 }],
  ['Sodyum karbonat', { Na: 2, C: 1, O: 3 }],
  ['Kalsiyum sülfat (anhidrit)', { Ca: 1, S: 1, O: 4 }],
  ['Baryum sülfat (barit)', { Ba: 1, S: 1, O: 4 }],
  ['Potasyum sülfat', { K: 2, S: 1, O: 4 }],
  ['Çinko sülfür (sfalerit)', { Zn: 1, S: 1 }],
  ['Demir disülfür (pirit)', { Fe: 1, S: 2 }],
  ['Kurşun sülfür (galen)', { Pb: 1, S: 1 }],
  ['Sodyum hidroksit', { Na: 1, O: 1, H: 1 }],
  ['Kalsiyum hidroksit (portlandit)', { Ca: 1, O: 2, H: 2 }],
  ['Potasyum bromür', { K: 1, Br: 1 }],
  ['Gümüş klorür (klorargirit)', { Ag: 1, Cl: 1 }],
  ['Sodyum nitrat (nitratin)', { Na: 1, N: 1, O: 3 }],
  ['Potasyum nitrat', { K: 1, N: 1, O: 3 }],
  ['Baryum oksit', { Ba: 1, O: 1 }],
  ['Nikel oksit (bunsenit)', { Ni: 1, O: 1 }],
  ['Manganez(II) oksit', { Mn: 1, O: 1 }],
  ['Kalay(IV) oksit (kasiterit)', { Sn: 1, O: 2 }],
  ['Zirkonyum dioksit (baddeleyit)', { Zr: 1, O: 2 }],
];

// Güvenlik süzgeci: ada göre patlayıcı/silah anahtar kelimelerini ele (ekstra önlem)
const BLOCK = /perklorat|perchlor|azid|azide|patlay|explos|fulmin|nitrogliser|sarin|tabun|vx|iperit|mustard|fosgen|phosgen/i;

// Hızlı başarısızlık: sunucu yanıt vermiyorsa bağlantıyı 10 sn'de, isteği 25 sn'de kes ve
// yalnızca bir kez yinele. Böylece kaynak kısmen yavaş/kapalıyken bile tüm liste CI'nın
// zaman bütçesi (20 dk) içinde bitip erişilebilen kayıtları paketleyebilir.
const CURL = ['--connect-timeout', '10', '--retry', '1', '--retry-delay', '2', '--max-time', '25'];
function curlJSON(url) {
  const out = execFileSync('curl', ['-sSL', ...CURL, url], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  return JSON.parse(out);
}
function curlText(url) {
  return execFileSync('curl', ['-sSL', ...CURL, url], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
}

function main() {
  fs.mkdirSync(CACHE, { recursive: true });
  let ok = 0;
  const seen = new Set();
  for (const [name, els] of COMPOUNDS) {
    if (BLOCK.test(name)) {
      console.log(`  atlandı (güvenlik): ${name}`);
      continue;
    }
    const formula = COD.reducedFormula(els);
    if (!formula || seen.has(formula)) continue;
    seen.add(formula);
    const dest = path.join(CACHE, `${formula}.cif`);
    if (fs.existsSync(dest)) {
      console.log(`  var: ${formula} (${name})`);
      ok++;
      continue;
    }
    try {
      const json = curlJSON(COD.optimadeUrl(formula, 5));
      const hits = COD.parseOptimade(json);
      if (!hits.length) {
        console.log(`  bulunamadı: ${formula} (${name})`);
        continue;
      }
      hits.sort((a, b) => (a.nsites || 1e9) - (b.nsites || 1e9));
      const cif = curlText(COD.cifUrl(hits[0].id));
      if (!/data_/.test(cif)) {
        console.log(`  geçersiz CIF: ${formula} (${name})`);
        continue;
      }
      fs.writeFileSync(dest, cif);
      fs.writeFileSync(path.join(CACHE, `${formula}.json`), JSON.stringify({ id: hits[0].id, name }));
      ok++;
      console.log(`  indirildi: ${formula} (${name}) ← ${hits[0].id}`);
    } catch (e) {
      console.log(`  hata: ${formula} (${name}) — ${e.message}`);
    }
  }
  console.log(`\nxCOD önbelleği: ${ok}/${seen.size} formül hazır → ${CACHE}`);
}

main();
