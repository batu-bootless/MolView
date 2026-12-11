'use strict';
/* Testler için sahte hesap motoru paketi: saf JS ile .tar.gz (ustar + gzip) ve sahte sürücü betiği. */
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const path = require('node:path');
const { pythonIn } = require('../../electron/engines/manager');

function tarHeader(name, size, type = '0') {
  const h = Buffer.alloc(512, 0);
  h.write(name, 0, 100, 'utf8');
  h.write(type === '5' ? '0000755\0' : '0000644\0', 100, 8, 'ascii');
  h.write('0000000\0', 108, 8, 'ascii');
  h.write('0000000\0', 116, 8, 'ascii');
  h.write(`${size.toString(8).padStart(11, '0')}\0`, 124, 12, 'ascii');
  h.write(`${Math.floor(Date.now() / 1000).toString(8).padStart(11, '0')}\0`, 136, 12, 'ascii');
  h.write('        ', 148, 8, 'ascii');
  h.write(type, 156, 1, 'ascii');
  h.write('ustar\0', 257, 6, 'ascii');
  h.write('00', 263, 2, 'ascii');
  let sum = 0;
  for (const b of h) sum += b;
  h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii');
  return h;
}

/** {yol: içerik} → .tar.gz Buffer */
function makeTarGz(files) {
  const parts = [];
  const dirs = new Set();
  for (const name of Object.keys(files)) {
    const segs = name.split('/');
    for (let i = 1; i < segs.length; i++) dirs.add(`${segs.slice(0, i).join('/')}/`);
  }
  for (const d of dirs) parts.push(tarHeader(d, 0, '5'));
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content);
    parts.push(tarHeader(name, data.length));
    parts.push(data);
    const pad = (512 - (data.length % 512)) % 512;
    if (pad) parts.push(Buffer.alloc(pad, 0));
  }
  parts.push(Buffer.alloc(1024, 0));
  return zlib.gzipSync(Buffer.concat(parts));
}

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function pyRel() {
  return path.relative('X', pythonIn('X')).split(path.sep).join('/');
}

/** Sahte paket: python yeri + kip dosyası (sürücünün nasıl davranacağı) */
function fakePack(mode = 'ok', extra = {}) {
  return makeTarGz({ [pyRel()]: '#!/bin/sh\n', 'mode.txt': mode, 'share/xtb/param.txt': 'x', ...extra });
}

const DRIVER = `
const fs = require('fs'); const path = require('path');
const [kind, dir] = process.argv.slice(2);
const mode = fs.existsSync(path.join(dir, 'mode.txt')) ? fs.readFileSync(path.join(dir, 'mode.txt'), 'utf8').trim() : 'ok';
if (kind === 'capabilities') { console.log(JSON.stringify({ driver: 1, pack: { packVersion: Number(mode.replace(/\\D/g, '')) || 1 } })); process.exit(0); }
if (mode === 'hang') { setTimeout(() => {}, 60000); return; }
if (mode === 'fail') { console.log(JSON.stringify({ ok: false, tests: [{ name: 'hf_sto3g', ok: false, value: -1, ref: -74.963 }] })); process.exit(1); }
console.log(JSON.stringify({ ok: true, tests: [{ name: 'hf_sto3g', ok: true, value: -74.963023, ref: -74.963023 }] }));
`;

module.exports = { makeTarGz, fakePack, sha, DRIVER, pyRel };
