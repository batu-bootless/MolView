#!/usr/bin/env node
/*
 * index.html'den claude.ai Artifact önizlemesi için sayfa gövdesi üretir.
 * Artifact yayıncısı sayfayı kendi <html>/<head>/<body> iskeletine sardığı için
 * bu sarmalayıcılar ve CSP meta etiketi çıkarılır; dosya yolları aynı kalır.
 *
 * Kullanım: node tools/build_preview.js <çıktı.html>
 */
'use strict';
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const head = src.match(/<head>([\s\S]*?)<\/head>/)[1];
const body = src.match(/<body>([\s\S]*?)<\/body>/)[1];
const keep = head
  .split('\n')
  .filter((l) => /<title>|name="description"|rel="stylesheet"/.test(l))
  .join('\n');
const out = process.argv[2];
if (!out) {
  console.error('Kullanım: node tools/build_preview.js <çıktı.html>');
  process.exit(1);
}
fs.writeFileSync(out, `${keep}\n${body.trim()}\n`);
console.log(`Önizleme sayfası yazıldı: ${out}`);
