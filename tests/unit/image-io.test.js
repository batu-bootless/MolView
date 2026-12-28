'use strict';
// Görüntü yazıcıları (js/image-io.js): TIFF (LZW), EPS (Flate + ASCII85), PNG/JPEG çözünürlüğü, gri tonlama, boyut
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
global.M3D = global.M3D || {};
require('../../js/image-io.js');

const IO = M3D.ImageIO;

/** Renk geçişli, köşesi yarı saydam sınama görüntüsü. */
function sample(W = 61, H = 37, alpha = true) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = 4 * (y * W + x);
    const flat = x > W / 2;
    data[k] = flat ? 255 : (x * 9) & 255;
    data[k + 1] = flat ? 255 : (y * 7) & 255;
    data[k + 2] = flat ? 255 : ((x ^ y) * 13) & 255;
    data[k + 3] = alpha && x < 5 && y < 5 ? 100 : 255;
  }
  return { width: W, height: H, data };
}
/** Biçim tanımına göre ayrı yazılmış LZW çözücü. */
function unlzw(b) {
  let pos = 0;
  const read = (n) => { let v = 0; for (let i = 0; i < n; i++, pos++) v = (v << 1) | ((b[pos >> 3] >> (7 - (pos & 7))) & 1); return v; };
  let table;
  let size;
  const out = [];
  let old = null;
  const init = () => { table = Array.from({ length: 258 }, (_, i) => (i < 256 ? [i] : [])); size = 9; };
  init();
  for (;;) {
    const c = read(size);
    if (c === 257) break;
    if (c === 256) { init(); old = null; continue; }
    if (old === null) { out.push(...table[c]); old = c; continue; }
    const s = c < table.length ? table[c] : [...table[old], table[old][0]];
    out.push(...s);
    table.push([...table[old], s[0]]);
    old = c;
    if (table.length === 511) size = 10; else if (table.length === 1023) size = 11; else if (table.length === 2047) size = 12;
  }
  return Uint8Array.from(out);
}
function readTiff(b) {
  const dv = new DataView(b.buffer, b.byteOffset);
  assert.equal(String.fromCharCode(b[0], b[1]), 'II');
  assert.equal(dv.getUint16(2, true), 42);
  const at = dv.getUint32(4, true);
  const n = dv.getUint16(at, true);
  const t = {};
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const p = at + 2 + 12 * i;
    const id = dv.getUint16(p, true);
    assert.ok(id > prev, 'etiketler artan sırada');
    prev = id;
    const type = dv.getUint16(p + 2, true);
    const cnt = dv.getUint32(p + 4, true);
    const sz = { 2: 1, 3: 2, 4: 4, 5: 8 }[type];
    const q = sz * cnt > 4 ? dv.getUint32(p + 8, true) : p + 8;
    assert.equal(q % 2, 0, 'veri çift adreste');
    t[id] = Array.from({ length: cnt }, (_, k) => (type === 2 ? b[q + k] : type === 3 ? dv.getUint16(q + 2 * k, true) : type === 4 ? dv.getUint32(q + 4 * k, true) : dv.getUint32(q + 8 * k, true) / dv.getUint32(q + 8 * k + 4, true)));
  }
  const [W, H, spp] = [t[256][0], t[257][0], t[277][0]];
  const px = Buffer.concat(t[273].map((o, i) => unlzw(b.subarray(o, o + t[279][i]))));
  assert.equal(px.length, W * H * spp);
  for (let y = 0; y < H; y++) for (let k = spp; k < W * spp; k++) px[y * W * spp + k] = (px[y * W * spp + k] + px[y * W * spp + k - spp]) & 255;
  return { W, H, spp, t, px: Uint8Array.from(px) };
}

describe('görüntü biçimleri', () => {
  it('LZW: kod genişliği ve tablo sıfırlama sınırlarında geri çözülür', () => {
    let seed = 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed >> 16; };
    for (const n of [0, 1, 2, 255, 256, 257, 700, 1790, 5000, 40000]) {
      const a = Uint8Array.from({ length: n }, () => rnd() & 255);
      assert.deepEqual(unlzw(IO.lzw(a)), a, `rastgele ${n}`);
      const b = Uint8Array.from({ length: n }, (_, i) => (i % 97 < 60 ? 255 : i & 3));
      assert.deepEqual(unlzw(IO.lzw(b)), b, `yinelenen ${n}`);
    }
    assert.ok(IO.lzw(new Uint8Array(100000).fill(255)).length < 1200, 'düz zemin sıkışır');
  });

  it('TIFF: RGB, saydamlık ve gri; çözünürlük etiketi', () => {
    const img = sample();
    const rgb = readTiff(IO.toTIFF(img, { dpi: 600 }));
    assert.deepEqual([rgb.W, rgb.H, rgb.spp, rgb.t[262][0], rgb.t[259][0], rgb.t[282][0], rgb.t[296][0]], [61, 37, 3, 2, 5, 600, 2]);
    assert.deepEqual(rgb.px, IO.flatten(img));
    const rgba = readTiff(IO.toTIFF(img, { alpha: true }));
    assert.deepEqual([rgba.spp, rgba.t[338][0]], [4, 2]);
    assert.deepEqual(rgba.px, Uint8Array.from(img.data));
    assert.equal(readTiff(IO.toTIFF(sample(20, 20, false), { alpha: true })).spp, 3, 'bütünüyle opaksa saydamlık kanalı yazılmaz');
    const g = readTiff(IO.toTIFF(img, { gray: true }));
    assert.deepEqual([g.spp, g.t[262][0]], [1, 1]);
    assert.deepEqual(g.px, IO.gray(img).data);
    const ga = readTiff(IO.toTIFF(img, { gray: true, alpha: true }));
    assert.deepEqual([ga.spp, ga.t[262][0], ga.t[338][0], ga.t[258].length], [2, 1, 2, 2]);
    assert.deepEqual([...ga.px].filter((_, i) => i % 2), [...img.data].filter((_, i) => i % 4 === 3), 'saydamlık kanalı korunur');
  });

  it('TIFF: büyük görüntü birden çok şeride bölünür', () => {
    const img = sample(700, 400, false);
    const r = readTiff(IO.toTIFF(img, {}));
    assert.ok(r.t[273].length > 2);
    assert.deepEqual(r.px, IO.flatten(img));
  });

  it('gri tonlama: beyaz zeminde, bilinen ağırlıklarla', () => {
    const img = { width: 4, height: 1, data: Uint8ClampedArray.from([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 0, 0, 0, 0]) };
    assert.deepEqual([...IO.gray(img).data], [54, 182, 18, 255]);
  });

  it('EPS: sınır kutusu ve piksel verisi', async () => {
    const img = sample();
    for (const gray of [false, true]) {
      const text = new TextDecoder().decode(await IO.toEPS(img, { dpi: 300, gray, title: 'Kafein (deneme) ğ' }));
      assert.ok(text.startsWith('%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 15 9\n'));
      assert.match(text, /%%HiResBoundingBox: 0 0 14\.6400 8\.8800\n/);
      assert.match(text, /%%Title: \(Kafein deneme \)/);
      assert.match(text, new RegExp(`/Device${gray ? 'Gray' : 'RGB'} setcolorspace`));
      assert.ok(/^[\x09\x0a\x20-\x7e]*$/.test(text), 'yalnız 7 bit');
      const enc = text.slice(text.indexOf('} exec\n') + 7, text.indexOf('~>')).replace(/\s/g, '');
      const out = [];
      for (let i = 0; i < enc.length;) {
        if (enc[i] === 'z') { out.push(0, 0, 0, 0); i += 1; continue; }
        const g = enc.slice(i, i + 5);
        i += 5;
        let v = 0;
        for (let k = 0; k < 5; k++) v = v * 85 + (k < g.length ? g.charCodeAt(k) - 33 : 84);
        out.push(...[24, 16, 8, 0].slice(0, g.length - 1).map((s) => Math.floor(v / 2 ** s) & 255));
      }
      assert.deepEqual(new Uint8Array(zlib.inflateSync(Uint8Array.from(out))), gray ? IO.gray(img).data : IO.flatten(img));
    }
  });

  it('vektör EPS: yazılar, renkler ve ölçek', () => {
    const cmds = [
      { t: 'line', x1: 10, y1: 90, x2: 190, y2: 90, c: '#336699', w: 1, dash: [6, 4] },
      { t: 'path', pts: [[10, 90], [50, 20], [190, 60]], c: 'rgb(200, 30, 40)', w: 2 },
      { t: 'dot', x: 50, y: 20, r: 3, c: '#c00', fill: '#fff' },
      { t: 'text', x: 100, y: 95, s: 'Dalga sayısı (cm⁻¹)', c: '#000', a: 'middle', b: 'top' },
      { t: 'text', x: 5, y: 50, s: 'ΔEₕ (a)', c: '#000', a: 'end', b: 'middle', rot: -90, bold: true },
    ];
    const eps = IO.vectorEPS(cmds, { w: 200, h: 100, width: 144, fontSize: 11, title: 'Şekil (1)' });
    assert.match(eps, /^%!PS-Adobe-3\.0 EPSF-3\.0\n%%BoundingBox: 0 0 144 72\n/);
    assert.match(eps, /^[\x0a\x20-\x7e]*$/, 'yalnız 7 bit');
    assert.match(eps, /%%Title: \(Sekil 1\)/);
    assert.match(eps, /\n0\.720000 dup scale/);
    assert.match(eps, /0\.2 0\.4 0\.6 C 1 W \[6 4\] 0 setdash 10 10 M 190 10 L stroke/, 'y yukarı döner');
    assert.match(eps, /\(\\?-?1\)|\(\\\d{3}1\)/, 'üst simge ayrı parça');
    assert.match(eps, /\[\/Symbol 11 0 \(D\)\]/, 'Yunan harfi kendi yazı tipinde');
    assert.match(eps, /-1 mul/);
    assert.ok(eps.trimEnd().endsWith('%%EOF'));
    const g = IO.vectorEPS(cmds, { w: 200, h: 100, width: 144, fontSize: 11, gray: true });
    for (const [, r, gg, b] of g.matchAll(/([\d.]+) ([\d.]+) ([\d.]+) C/g)) assert.ok(r === gg && gg === b, `${r} ${gg} ${b}`);
    // Parantez ve ters bölü kaçışlı; bilinmeyen im dosyayı bozmaz
    assert.deepEqual(IO.textRuns('a₂b', false).map((r) => [r[1], r[2] < 0]), [[1, false], [0.7, true], [1, false]]);
    assert.deepEqual(IO.textRuns('漢', false)[0][3], [63]);
    assert.deepEqual(IO.rgbOf('#fff'), [1, 1, 1]);
    assert.deepEqual(IO.rgbOf('rgba(255, 0, 51, .5)'), [1, 0, 0.2]);
  });

  it('PNG ve JPEG çözünürlüğü', () => {
    const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]); const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(b)); return Buffer.concat([len, b, crc]); };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 2;
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.from([0, 1, 2, 3]))), chunk('IEND', Buffer.alloc(0))]);
    let out = IO.setPngDpi(new Uint8Array(png), 300);
    out = Buffer.from(IO.setPngDpi(out, 600));
    const at = out.indexOf('pHYs');
    assert.equal(at, 37);
    assert.equal(out.indexOf('pHYs', at + 1), -1, 'tek öbek');
    assert.equal(out.readUInt32BE(at + 4), 23622);
    assert.equal(out.readUInt32BE(at + 13), zlib.crc32(out.subarray(at, at + 13)));
    assert.equal(out.length, png.length + 21);
    const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
    assert.deepEqual([...IO.setJpegDpi(jpg, 300)].slice(13, 18), [1, 1, 44, 1, 44]);
  });

  it('istenen boyut: piksel, santimetre, inç ve üst sınır', () => {
    assert.deepEqual(IO.sizeOf({ width: 8.5, unit: 'cm', dpi: 600, aspect: 1.25 }), { width: 2008, height: 1606, limited: false });
    assert.deepEqual(IO.sizeOf({ width: 3, unit: 'in', dpi: 300, aspect: 2 }), { width: 900, height: 450, limited: false });
    assert.deepEqual(IO.sizeOf({ width: 1000, unit: 'px', dpi: 96, aspect: 0.5 }), { width: 1000, height: 2000, limited: false });
    assert.deepEqual(IO.sizeOf({ width: 60, unit: 'cm', dpi: 1200, aspect: 2 }), { width: 8192, height: 4096, limited: true });
    assert.equal(IO.sizeOf({ width: NaN, unit: 'px', dpi: 96, aspect: 1 }), null);
  });
});

describe('BMP', () => {
  it('24 bit, satırlar alttan üste, 4 bayta hizalı', () => {
    const img = sample(5, 3, false);
    const b = IO.toBMP(img);
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    assert.equal(String.fromCharCode(b[0], b[1]), 'BM');
    assert.equal(v.getUint32(2, true), b.length);
    assert.equal(v.getUint32(10, true), 54); // veri başlangıcı
    assert.equal(v.getUint32(14, true), 40); // BITMAPINFOHEADER
    assert.equal(v.getInt32(18, true), 5);
    assert.equal(v.getInt32(22, true), 3);
    assert.equal(v.getUint16(28, true), 24);
    assert.equal(v.getUint32(30, true), 0); // sıkıştırma yok
    const row = (5 * 3 + 3) & ~3;
    assert.equal(b.length, 54 + row * 3);
    // ilk satır dosyanın sonunda: BGR sırası
    const k = 54 + (3 - 1) * row;
    assert.deepEqual([b[k + 2], b[k + 1], b[k]], [img.data[0], img.data[1], img.data[2]]);
  });
  it('saydam köşe beyaza düzleşir', () => {
    const b = IO.toBMP(sample(8, 8, true));
    const row = (8 * 3 + 3) & ~3;
    const k = 54 + (8 - 1) * row;
    assert.ok(b[k] > 150 && b[k + 1] > 150 && b[k + 2] > 150, 'beyaza karışmış olmalı');
  });
});
