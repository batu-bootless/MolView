#!/usr/bin/env node
/*
 * GHS tehlike piktogramları (GHS01–GHS09): UN GHS standardına göre kırmızı eşkenar dörtgen çerçeve
 * + beyaz zemin + siyah simge. Simgeler sadeleştirilmiş ama tanınır biçimde kendi çizimimizdir
 * (resmî piktogramlar kamuya açıktır). assets/ghs/GHSxx.svg olarak yazılır.
 * Kullanım: node tools/make_ghs.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, '..', 'assets', 'ghs');

// Kırmızı dörtgen çerçeve: 100×100 kutuda 45° döndürülmüş kare
const frame =
  '<rect x="14.6" y="14.6" width="70.7" height="70.7" rx="6" transform="rotate(45 50 50)" fill="#fff" stroke="#e4002b" stroke-width="7"/>';
const S = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img"><title>GHS</title>${frame}<g fill="#1a1a1a" stroke="none">${body}</g></svg>`;

// Simgeler (siyah). Koordinatlar dörtgenin iç alanına (yaklaşık 30–70) yerleştirildi.
const flame =
  '<path d="M50 28c6 8 2 12 5 16 2 3 5 1 5-3 4 5 6 10 6 16 0 10-8 17-16 17s-16-7-16-16c0-8 5-13 9-18 3-4 2-8 2-12 2 0 4 1 5 0z"/>';
const sym = {
  GHS01:
    // patlayan bomba: küre gövde + fitil + ışınlar
    '<circle cx="47" cy="62" r="13"/><path d="M55 54l6-6" stroke="#1a1a1a" stroke-width="4" fill="none" stroke-linecap="round"/>' +
    '<g stroke="#1a1a1a" stroke-width="3.4" fill="none" stroke-linecap="round">' +
    '<path d="M62 47l9-7"/><path d="M60 40l3 10 10 1"/><path d="M50 40l0-12"/><path d="M46 34l4-6 4 6"/>' +
    '<path d="M38 44l-8-8"/><path d="M30 42l9 1 1 9"/></g>',
  GHS02: flame + '<rect x="33" y="70" width="34" height="4"/>',
  GHS03:
    '<path d="M28 36a22 22 0 1 0 44 0z" fill="none" stroke="#1a1a1a" stroke-width="4"/>' +
    '<path d="M50 20c4 6 1 9 3 12 2 2 4 0 4-2 3 4 5 7 5 11 0 7-5 12-12 12s-12-5-12-11c0-6 4-9 6-13 2-3 1-6 1-9z"/>',
  GHS04:
    // gaz tüpü
    '<rect x="42" y="30" width="16" height="42" rx="3"/><rect x="45" y="24" width="10" height="8" rx="2"/><rect x="40" y="68" width="20" height="6" rx="2"/>',
  GHS05:
    // aşınma: iki yüzeye damlayan sıvı
    '<path d="M30 40l12 10-3 3-12-9z"/><rect x="26" y="56" width="20" height="4" transform="rotate(-8 36 58)"/><path d="M34 46c2 4 4 6 4 9l-4 0c0-2-2-5-3-7z"/>' +
    '<path d="M58 40l-4 12h8z"/><rect x="54" y="58" width="22" height="4"/><path d="M62 44c2 5 3 8 3 11l-4 0c0-2-1-6-2-9z"/><path d="M68 46l2 6-5 0z"/>',
  GHS06:
    // kurukafa
    '<path d="M50 28c-11 0-18 8-18 17 0 6 3 10 6 12v6h24v-6c3-2 6-6 6-12 0-9-7-17-18-17z"/><circle cx="43" cy="46" r="4" fill="#fff"/><circle cx="57" cy="46" r="4" fill="#fff"/><path d="M50 52l-3 7h6z" fill="#fff"/>' +
    '<g stroke="#1a1a1a" stroke-width="4" stroke-linecap="round"><path d="M36 66l28 8m0-8l-28 8"/></g>',
  GHS07:
    '<path d="M50 30l5 34h-10z"/><circle cx="50" cy="70" r="4"/>',
  GHS08:
    // sağlık tehlikesi: gövde + göğüste yıldız patlaması
    '<path d="M50 28c5 0 8 3 8 7 0 3-1 5-3 6 5 2 8 7 8 14v13h-6V61h-2v15h-10V61h-2v14h-6V55c0-7 3-12 8-14-2-1-3-3-3-6 0-4 3-7 8-7z" fill="none" stroke="#1a1a1a" stroke-width="3"/>' +
    '<path d="M50 44l2 5 5 1-4 4 1 5-4-3-4 3 1-5-4-4 5-1z"/>',
  GHS09:
    // çevre: ölü balık + ağaç
    '<path d="M30 64l10 36" fill="none"/><path d="M30 58c8 0 14 4 16 7-2 3-8 7-16 7-1 0-2 0-3-1 2-2 3-4 3-6s-1-4-3-6c1-1 2-1 3-1z"/><path d="M46 62l5-4v12z"/><circle cx="35" cy="63" r="1.6" fill="#fff"/>' +
    '<path d="M62 44c-6 0-10 4-10 9 0 4 3 7 7 8v8h6v-8c4-1 7-4 7-8 0-5-4-9-10-9z"/><rect x="35" y="70" width="34" height="3"/>',
};

function main() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [id, body] of Object.entries(sym)) {
    fs.writeFileSync(path.join(OUT, `${id}.svg`), S(body));
  }
  console.log(`Yazıldı: ${Object.keys(sym).length} piktogram → assets/ghs/`);
}
main();
