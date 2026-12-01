#!/usr/bin/env node
/*
 * Güvenlik ve mevzuat verisi: PubChem toplu açıklama (annotation) başlıklarının tüm sayfaları
 * önbelleğe indirilir. Her sayfa ~1000 kayıt, her kayıt bir ya da birçok CID'ye bağlı.
 * Başlıklar ve kaynakları (araştırmada doğrulandı):
 *   GHS Classification      piktogram, uyarı kelimesi, H/P kodları (CLP Ek VI + AB bildirimleri + HSDB)
 *   Regulatory Information   REACH kayıt / SVHC / Ek XVII kısıtlama (ECHA)
 *   UN Number, UN Classification, DOT Hazard Classification  taşıma
 *   Reactive Group           reaktif grup üyelikleri (CAMEO)
 *   Flash Point, Safe Storage, Storage Conditions            GBF ve etiket için
 *
 * tools/.cache/safety/<başlık>/<sayfa>.json  →  tools/build_safety.js süzer ve paketler.
 * Kullanım: NODE_USE_ENV_PROXY=1 node tools/fetch_safety.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const CACHE = path.join(__dirname, '.cache/safety');
const PUG = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/annotations/heading';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Dosya adında güvenli kısa anahtar → PubChem başlığı
const HEADINGS = {
  ghs: 'GHS Classification',
  reg: 'Regulatory Information',
  un: 'UN Number',
  dot: 'DOT Hazard Classification',
  react: 'Reactive Group',
  flash: 'Flash Point',
  store: 'Safe Storage',
  storecond: 'Storage Conditions',
};

async function getJSON(url) {
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(90000) });
      if (res.status === 503 || res.status === 429) throw new Error(`HTTP ${res.status}`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 160)}`);
      return await res.json();
    } catch (e) {
      console.log(`    deneme ${attempt}: ${e.message}`);
      await sleep(2000 * attempt);
    }
  }
  throw new Error('alınamadı: ' + url);
}

async function fetchHeading(key, heading) {
  const dir = path.join(CACHE, key);
  fs.mkdirSync(dir, { recursive: true });
  const url = (page) => `${PUG}/${encodeURIComponent(heading)}/JSON?page=${page}`;
  // İlk sayfa toplam sayfa sayısını verir
  let total = 1;
  for (let page = 1; page <= total; page++) {
    const file = path.join(dir, `${String(page).padStart(4, '0')}.json`);
    if (fs.existsSync(file) && fs.statSync(file).size > 0) {
      if (page === 1) {
        try {
          total = JSON.parse(fs.readFileSync(file, 'utf8')).Annotations.TotalPages || 1;
        } catch {
          /* yeniden indir */
          fs.rmSync(file);
          page--;
          continue;
        }
      }
      continue;
    }
    const data = await getJSON(url(page));
    if (!data || !data.Annotations) {
      if (page === 1) {
        console.log(`  ${heading}: veri yok`);
        return;
      }
      break;
    }
    total = data.Annotations.TotalPages || 1;
    fs.writeFileSync(file, JSON.stringify(data));
    if (page % 20 === 0 || page === total) console.log(`  ${heading}: ${page}/${total}`);
    await sleep(220); // PubChem: saniyede en çok ~5 istek
  }
}

async function main() {
  fs.mkdirSync(CACHE, { recursive: true });
  for (const [key, heading] of Object.entries(HEADINGS)) {
    console.log(`İndiriliyor: ${heading}`);
    await fetchHeading(key, heading);
  }
  console.log('Bitti.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
