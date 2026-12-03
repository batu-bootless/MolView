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
// [ad (TR), elementler, tercih edilen faz/mineral adı?, sabit COD kimliği?]. Faz verilirse,
// aynı formüllü birden çok polimorf arasından adı o faza (mineral) uyan kayıt yeğlenir
// (ör. TiO2→rutil, anatas değil). Faz yoksa en küçük birim hücreli (en basit/yüksek simetri)
// kayıt seçilir. 4. alan verilirse arama atlanıp doğrulanmış o kayıt kullanılır (formül
// aramasının ilk adaylarında doğru ortam-fazı bulunmayan birkaç bileşik için).
const COMPOUNDS = [
  ['Sodyum klorür (kaya tuzu)', { Na: 1, Cl: 1 }, 'Halite'],
  ['Potasyum klorür', { K: 1, Cl: 1 }, 'Sylv'],
  ['Kalsiyum florür (florit)', { Ca: 1, F: 2 }, 'Fluorite'],
  ['Sodyum florür', { Na: 1, F: 1 }, 'Villiaumite'],
  ['Lityum florür', { Li: 1, F: 1 }, 'Griceite'],
  ['Magnezyum oksit (periklas)', { Mg: 1, O: 1 }, 'Periclase'],
  ['Kalsiyum oksit', { Ca: 1, O: 1 }, 'Lime'],
  ['Çinko oksit (zinkit)', { Zn: 1, O: 1 }, 'Zincite'],
  ['Alüminyum oksit (korundum)', { Al: 2, O: 3 }, 'Corundum'],
  ['Demir(III) oksit (hematit)', { Fe: 2, O: 3 }, 'Hematite'],
  ['Titanyum dioksit (rutil)', { Ti: 1, O: 2 }, 'Rutile', 9004143], // rutil formül aramasının ilk adaylarında yok

  ['Silisyum dioksit (kuvars)', { Si: 1, O: 2 }, 'Quartz'],
  ['Bakır(II) oksit (tenorit)', { Cu: 1, O: 1 }, 'Tenorite'],
  ['Kalsiyum karbonat (kalsit)', { Ca: 1, C: 1, O: 3 }, 'Calcite'],
  ['Magnezyum karbonat (manyezit)', { Mg: 1, C: 1, O: 3 }, 'Magnesite'],
  ['Sodyum karbonat', { Na: 2, C: 1, O: 3 }, null],
  ['Kalsiyum sülfat (anhidrit)', { Ca: 1, S: 1, O: 4 }, 'Anhydrite'],
  ['Baryum sülfat (barit)', { Ba: 1, S: 1, O: 4 }, 'Bary'],
  ['Potasyum sülfat', { K: 2, S: 1, O: 4 }, 'Arcanite'],
  ['Çinko sülfür (sfalerit)', { Zn: 1, S: 1 }, 'Sphalerite'],
  ['Demir disülfür (pirit)', { Fe: 1, S: 2 }, 'Pyrite', 9013069], // ortam-basınç kübik pirit (Pa-3)

  ['Kurşun sülfür (galen)', { Pb: 1, S: 1 }, 'Galena'],
  ['Sodyum hidroksit', { Na: 1, O: 1, H: 1 }, null],
  ['Kalsiyum hidroksit (portlandit)', { Ca: 1, O: 2, H: 2 }, 'Portlandite'],
  ['Potasyum bromür', { K: 1, Br: 1 }, null],
  ['Gümüş klorür (klorargirit)', { Ag: 1, Cl: 1 }, 'Chlorargyrite'],
  ['Sodyum nitrat (nitratin)', { Na: 1, N: 1, O: 3 }, 'Nitratine'],
  ['Potasyum nitrat', { K: 1, N: 1, O: 3 }, 'Niter'],
  ['Baryum oksit', { Ba: 1, O: 1 }, null],
  ['Nikel oksit (bunsenit)', { Ni: 1, O: 1 }, 'Bunsenite'],
  ['Manganez(II) oksit', { Mn: 1, O: 1 }, 'Manganosite'],
  ['Kalay(IV) oksit (kasiterit)', { Sn: 1, O: 2 }, 'Cassiterite'],
  ['Zirkonyum dioksit (baddeleyit)', { Zr: 1, O: 2 }, 'Baddeleyite'],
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

const PRIMARY = 'https://www.crystallography.net/cod';
const MIRROR = COD.MIRROR; // kamu malı ayna (HTTPS); birincil kesintiye uğradığında
const K = 12; // her formül için denenecek aday kayıt sayısı

// Birim hücre hacmi (Å³) — en basit/kanonik hücreyi seçmede ölçüt (küçük = yüksek simetri/temiz).
function cellVolume(cell) {
  if (!cell) return Infinity;
  const { a, b, c, alpha = 90, beta = 90, gamma = 90 } = cell;
  if (!(a > 0 && b > 0 && c > 0)) return Infinity;
  const r = (d) => (d * Math.PI) / 180;
  const ca = Math.cos(r(alpha));
  const cb = Math.cos(r(beta));
  const cg = Math.cos(r(gamma));
  const v = a * b * c * Math.sqrt(Math.max(0, 1 - ca * ca - cb * cb - cg * cg + 2 * ca * cb * cg));
  return v > 0 ? v : Infinity;
}

// Birincil OPTIMADE'yi bir kez yokla; kapalıysa (ya da COD_PRIMARY=0) tüm liste boyunca
// atla — her bileşikte ~20 sn'lik ölü bağlantı beklemesini önler.
function primaryUp() {
  if (process.env.COD_PRIMARY === '0') return false;
  try {
    execFileSync(
      'curl',
      ['-sS', '-o', '/dev/null', '--connect-timeout', '8', '--max-time', '12', `${PRIMARY}/optimade/v1/structures?page_limit=1`],
      { stdio: ['ignore', 'ignore', 'ignore'] }
    );
    return true;
  } catch {
    return false;
  }
}

// Arama: önce birincil OPTIMADE (JSON), erişilemezse ayna (düz kimlik listesi). {ids, base}
function search(formula, els, usePrimary) {
  if (usePrimary) {
    try {
      const hits = COD.parseOptimade(curlJSON(COD.optimadeUrl(formula, 20)));
      if (hits.length) return { ids: hits.map((h) => h.id), base: PRIMARY };
    } catch {
      /* aynaya düş */
    }
  }
  try {
    const ids = COD.parseIdList(curlText(COD.mirrorSearchUrl(COD.hillFormula(els))));
    if (ids.length) return { ids, base: MIRROR };
  } catch {
    /* yok */
  }
  return { ids: [], base: null };
}

function main() {
  fs.mkdirSync(CACHE, { recursive: true });
  const usePrimary = primaryUp();
  console.log(usePrimary ? 'Kaynak: birincil OPTIMADE' : 'Kaynak: ayna (birincil erişilemez/atlandı)');
  let ok = 0;
  const seen = new Set();
  for (const [name, els, phase, pin] of COMPOUNDS) {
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
      const { ids, base } = pin
        ? { ids: [String(pin)], base: usePrimary ? PRIMARY : MIRROR }
        : search(formula, els, usePrimary);
      if (!ids.length) {
        console.log(`  bulunamadı: ${formula} (${name})`);
        continue;
      }
      // Adayları indir; hücresi olanları puanla: mineral adı > en küçük hücre > en küçük kimlik.
      const cands = [];
      for (const id of ids.slice(0, K)) {
        let cif;
        try {
          cif = curlText(COD.cifUrlFrom(base, id));
        } catch {
          continue;
        }
        if (!/data_/.test(cif)) continue;
        const sum = COD.cifSummary(cif);
        if (!sum.cell) continue;
        const mineralName = sum.mineral || '';
        const phaseMatch = !!(phase && mineralName.toLowerCase().includes(phase.toLowerCase()));
        cands.push({ id, cif, sum, vol: cellVolume(sum.cell), mineral: !!sum.mineral, phaseMatch });
      }
      if (!cands.length) {
        console.log(`  geçersiz CIF: ${formula} (${name})`);
        continue;
      }
      // Sıralama: istenen faz (mineral) > mineral adı var > en küçük hücre > en küçük kimlik.
      cands.sort(
        (x, y) =>
          Number(y.phaseMatch) - Number(x.phaseMatch) ||
          Number(y.mineral) - Number(x.mineral) ||
          x.vol - y.vol ||
          Number(x.id) - Number(y.id)
      );
      const best = cands[0];
      fs.writeFileSync(dest, best.cif);
      fs.writeFileSync(path.join(CACHE, `${formula}.json`), JSON.stringify({ id: best.id, name }));
      ok++;
      const tag = best.mineral ? ` [${best.sum.mineral}]` : '';
      console.log(`  indirildi: ${formula} (${name}) ← ${best.id}${tag} V≈${Math.round(best.vol)}Å³`);
    } catch (e) {
      console.log(`  hata: ${formula} (${name}) — ${e.message}`);
    }
  }
  console.log(`\nCOD önbelleği: ${ok}/${seen.size} formül hazır → ${CACHE}`);
}

main();
