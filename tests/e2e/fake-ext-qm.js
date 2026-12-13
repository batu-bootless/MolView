#!/usr/bin/env node
'use strict';
/*
 * Sahte harici kuantum programı (birim ve uçtan uca testler için).
 *   fake-ext-qm.js <girdi> <örnek çıktı> [kip] [gecikme ms]
 * kip: log (öntanımlı; <girdi adı>.log dosyasına yazar), stdout (standart çıktıya yazar), fail (yarım çıktı, çıkış kodu 2),
 *      sleep (uzun süre bekler; iptal sınaması için).
 * Örnek çıktı .gz ise açılır. Girdi dosyası yoksa çıkış kodu 3.
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const [input, sample, mode = 'log', delay = '20'] = process.argv.slice(2);
if (!input || !fs.existsSync(input)) { process.stderr.write(`girdi yok: ${input}\n`); process.exit(3); }
if (mode === 'sleep') { setTimeout(() => process.exit(0), 60000); return; }
let text = fs.readFileSync(sample);
if (/\.gz$/.test(sample)) text = zlib.gunzipSync(text);
text = text.toString('utf8');
const out = mode === 'stdout' ? null : path.join(path.dirname(path.resolve(input)), `${path.basename(input).replace(/\.[^.]+$/, '')}.log`);
const lines = text.split('\n');
const parts = 4;
const per = Math.ceil(lines.length / parts);
let k = 0;
const step = () => {
  const chunk = lines.slice(k * per, (k + 1) * per).join('\n') + ((k + 1) * per < lines.length ? '\n' : '');
  if (mode === 'fail' && k === 2) { process.stdout.write('hata: sahte program durdu\n'); process.exit(2); }
  if (out) fs.appendFileSync(out, chunk);
  else process.stdout.write(chunk);
  k += 1;
  if (k < parts) setTimeout(step, Number(delay) || 0);
  else process.exit(0);
};
process.stdout.write(`sahte program: ${path.basename(input)}\n`);
step();
