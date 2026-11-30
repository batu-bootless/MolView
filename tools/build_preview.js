#!/usr/bin/env node
/*
 * index.html'den claude.ai Artifact önizlemesi için sayfa gövdesi üretir.
 * Artifact yayıncısı sayfayı kendi <html>/<head>/<body> iskeletine sardığı için
 * bu sarmalayıcılar ve CSP meta etiketi çıkarılır; dosya yolları aynı kalır.
 *
 * Kullanım: node tools/build_preview.js <çıktı.html> [dosya-listesi.json]
 *   İkinci argüman verilirse, sayfanın ihtiyaç duyduğu tüm dosyaların listesini
 *   ({ path } nesneleri, proje köküne göreli) JSON olarak yazar.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const head = src.match(/<head>([\s\S]*?)<\/head>/)[1];
const body = src.match(/<body>([\s\S]*?)<\/body>/)[1];
const keep = head
  .split('\n')
  .filter((l) => /<title>|name="description"|rel="stylesheet"/.test(l))
  .join('\n');

const [out, listOut] = process.argv.slice(2);
if (!out) {
  console.error('Kullanım: node tools/build_preview.js <çıktı.html> [dosya-listesi.json]');
  process.exit(1);
}
fs.writeFileSync(out, `${keep}\n${body.trim()}\n`);
console.log(`Önizleme sayfası yazıldı: ${out}`);

if (listOut) {
  const refs = [...src.matchAll(/(?:href|src)="((?:css|js|vendor)\/[^"]+)"/g)].map((m) => m[1]);
  const walk = (dir) =>
    fs.readdirSync(path.join(ROOT, dir)).flatMap((f) => {
      const rel = `${dir}/${f}`;
      return fs.statSync(path.join(ROOT, rel)).isDirectory() ? walk(rel) : [rel];
    });
  const files = [...refs, ...walk('assets/fonts').filter((f) => f.endsWith('.woff2')), ...walk('data/pack')];
  fs.writeFileSync(listOut, JSON.stringify(files.map((p) => ({ path: p }))));
  const mb = files.reduce((s, f) => s + fs.statSync(path.join(ROOT, f)).size, 0) / 1048576;
  console.log(`${files.length} dosya, ${mb.toFixed(1)} MB → ${listOut}`);
}
