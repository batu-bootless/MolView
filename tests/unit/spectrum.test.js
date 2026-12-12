'use strict';
/*
 * js/spectrum.js (genişletme, şiddetler, JCAMP-DX/CSV içe aktarma) ve js/gif.js (GIF kodlayıcı).
 * GIF testi bağımsız bir LZW çözücüyle (aşağıda, GIF89a belirtimine göre) kareleri geri çözer.
 */
const test = require('node:test');
const assert = require('node:assert/strict');

const S = require('../../js/spectrum.js');
const G = require('../../js/gif.js');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''}: ${a} ≠ ${b} (±${tol})`);

test('genişletme: Gauss ve Lorentz alanı Σy, tepe konumu ve FWHM doğru', () => {
  const sticks = [{ x: 1000, y: 50 }, { x: 1600, y: 120 }];
  const g = S.broaden(sticks, { shape: 'gauss', fwhm: 20, xmin: 500, xmax: 2100, points: 16001 });
  near(S.area(g.x, g.y), 170, 1e-6, 'Gauss alanı');
  // Tepe yüksekliği: y · 2√(ln2/π) / FWHM
  const i1600 = Math.round((1600 - 500) / 0.1);
  near(g.y[i1600], 120 * 2 * Math.sqrt(Math.LN2 / Math.PI) / 20, 1e-9, 'Gauss tepesi');
  // Yarı yükseklik ±10 cm⁻¹'de
  const half = g.y[i1600] / 2;
  near(g.y[Math.round((1610 - 500) / 0.1)], half, half * 1e-6, 'FWHM');
  const l = S.broaden([{ x: 0, y: 1 }], { shape: 'lorentz', fwhm: 2, xmin: -20000, xmax: 20000, points: 400001 });
  near(S.area(l.x, l.y), 1, 1e-4, 'Lorentz alanı (kuyruklar dahil)');
  near(l.y[200000], 1 / Math.PI, 1e-12, 'Lorentz tepesi');
  near(l.y[200010], 0.5 / Math.PI, 1e-12, 'Lorentz yarı yükseklik');
  const v = S.broaden([{ x: 0, y: 1 }], { shape: 'voigt', fwhm: 2, eta: 0.3, xmin: -5, xmax: 5, points: 11 });
  near(v.y[5], 0.3 / Math.PI + 0.7 * 2 * Math.sqrt(Math.LN2 / Math.PI) / 2, 1e-12, 'sözde-Voigt');
  const n = S.broaden(sticks, { fwhm: 20, normalize: 'max' });
  near(Math.max(...n.y), 1, 1e-12, 'en büyüğe göre');
  assert.throws(() => S.broaden(sticks, { shape: 'kare' }), /çizgi/);
});

test('tıklanan tepe → katkısı en büyük çubuk; yerel tepeler', () => {
  const sticks = [{ x: 1000, y: 10 }, { x: 1030, y: 100 }, { x: 3000, y: 5 }];
  assert.equal(S.nearestStick(sticks, 1012, { fwhm: 20 }), 1);
  assert.equal(S.nearestStick(sticks, 995, { fwhm: 5 }), 0);
  assert.equal(S.nearestStick(sticks, 2900, { fwhm: 20 }), 2);
  const b = S.broaden(sticks, { fwhm: 10, xmin: 900, xmax: 3100, points: 2201 });
  const p = S.peaks(b.x, b.y);
  assert.deepEqual(p.slice(0, 3).map((q) => Math.round(q.x)), [1030, 1000, 3000]);
});

test('IR ε ölçeği ve Raman kesiti', () => {
  near(S.irEpsilon(1), 43.42944819, 1e-6, '1 km/mol');
  // Raman: kesit (ν̃₀ − ν̃)⁴ ile ölçeklenir ve T → ∞ iken Bose çarpanı büyür
  const a = S.ramanCrossSection(1000, 10, { laserNm: 532, T: 298.15 });
  const b = S.ramanCrossSection(1000, 10, { laserNm: 1064, T: 298.15 });
  const nu0a = 1e7 / 532 - 1000;
  const nu0b = 1e7 / 1064 - 1000;
  near(a / b, (nu0a / nu0b) ** 4, 1e-9, 'λ⁴ ölçeği');
  assert.ok(S.ramanCrossSection(100, 10, { T: 1000 }) > S.ramanCrossSection(100, 10, { T: 100 }));
  assert.equal(S.ramanCrossSection(30000, 10, { laserNm: 532 }), 0, 'Stokes kayması lazerden büyük olamaz');
  // Büyüklük mertebesi: 10 Å⁴/amu, 1000 cm⁻¹, 532 nm → ~1e-30 cm²/sr
  assert.ok(a > 1e-31 && a < 1e-29, `kesit ${a}`);
});

test('birim dönüşümü', () => {
  near(S.convertX(1000, 'cm-1', 'nm'), 10000, 1e-9);
  near(S.convertX(5, 'um', 'cm-1'), 2000, 1e-9);
  near(S.convertX(S.convertX(3.1, 'eV', 'nm'), 'nm', 'eV'), 3.1, 1e-12);
  near(S.convertX(1, 'eV', 'cm-1'), 8065.543937, 1e-5);
});

test('JCAMP satır çözümü: belirtimdeki AFFN, PAC, SQZ, DIF ve DIFDUP örnekleri', () => {
  const want = [1, 2, 3, 3, 2, 1, 0, -1, -2, -3];
  for (const l of ['1 2 3 3 2 1 0 -1 -2 -3', '1+2+3+3+2+1+0-1-2-3', '1BCCBA@abc', '1BJ%jjjjjj', '1BJ%jX']) {
    assert.deepEqual(S.decodeLine(l).values, want, l);
  }
  assert.equal(S.decodeLine('1BJ%jX').lastDif, true);
  assert.equal(S.decodeLine('1BCCBA@abc').lastDif, false);
  assert.deepEqual(S.decodeLine('100 A23B45 c67').values, [100, 123, 245, -367]);
  assert.deepEqual(S.decodeLine('100 A00W').values, [100, 100, 100, 100, 100, 100]);
  assert.equal(S.decodeLine('1 A S5').values.length, 1 + 1 + 14);
  assert.throws(() => S.decodeLine('100 #'), /JCAMP/);
});

/** Bağımsız DIFDUP kodlayıcı (testte; çözücüden ayrı yazıldı). */
function encodeDifDup(xs, ys, perLine = 10) {
  const sqz = (v) => {
    const s = String(Math.abs(v));
    const head = v < 0 ? 'abcdefghi'[Number(s[0]) - 1] : '@ABCDEFGHI'[Number(s[0])];
    return head + s.slice(1);
  };
  const dif = (v) => {
    const s = String(Math.abs(v));
    if (v === 0) return '%';
    const head = v < 0 ? 'jklmnopqr'[Number(s[0]) - 1] : 'JKLMNOPQR'[Number(s[0]) - 1];
    return head + s.slice(1);
  };
  const dup = (n) => {
    const s = String(n);
    return 'STUVWXYZs'[Number(s[0]) - 1] + s.slice(1);
  };
  const lines = [];
  let i = 0;
  while (i < ys.length) {
    const start = i === 0 ? 0 : i - 1; // önceki satırın son değeri denetim olarak tekrar yazılır
    const end = Math.min(ys.length, start + perLine);
    let s = `${xs[start]}${sqz(ys[start])}`;
    const toks = [];
    for (let k = start + 1; k < end; k++) toks.push(dif(ys[k] - ys[k - 1]));
    for (let k = 0; k < toks.length;) {
      let r = 1;
      while (k + r < toks.length && toks[k + r] === toks[k]) r++;
      s += toks[k] + (r > 1 ? dup(r) : '');
      k += r;
    }
    lines.push(s);
    i = end;
    if (end === ys.length) break;
  }
  return lines;
}

test('JCAMP: DIFDUP sıkıştırılmış uzun IR spektrumu (y denetimi, faktörler, geçirgenlik → soğurma)', () => {
  const n = 1801;
  const xs = Array.from({ length: n }, (_, i) => 4000 - i * 2);
  const T = xs.map((x) => 0.95 - 0.6 * Math.exp(-(((x - 1715) / 12) ** 2)) - 0.3 * Math.exp(-(((x - 2950) / 30) ** 2)));
  const yi = T.map((t) => Math.round(t * 10000)); // YFACTOR 1e-4
  const body = encodeDifDup(xs, yi, 12);
  const text = ['##TITLE=Deneme ketonu', '##JCAMP-DX=4.24', '##DATA TYPE=INFRARED SPECTRUM', '##XUNITS=1/CM', '##YUNITS=TRANSMITTANCE',
    '##XFACTOR=1', '##YFACTOR=0.0001', `##FIRSTX=${xs[0]}`, `##LASTX=${xs[n - 1]}`, `##NPOINTS=${n}`, '##XYDATA=(X++(Y..Y))', ...body, '##END='].join('\r\n');
  const sp = S.parseJCAMP(text);
  assert.equal(sp.title, 'Deneme ketonu');
  assert.equal(sp.xUnit, 'cm-1');
  assert.equal(sp.kind, 'absorbance');
  assert.equal(sp.x.length, n);
  assert.equal(sp.npointsDeclared, n);
  near(sp.x[0], 400, 1e-9, 'artan sıralı');
  near(sp.x[n - 1], 4000, 1e-9);
  const iC = sp.x.findIndex((x) => Math.abs(x - 1716) < 1e-9);
  near(sp.y[iC], -Math.log10(yi[xs.indexOf(1716)] / 10000), 1e-12, 'C=O bandı');
  const sp2 = S.parseJCAMP(text, { toAbsorbance: false });
  assert.equal(sp2.kind, 'transmittance');
  near(sp2.y[iC], yi[xs.indexOf(1716)] / 10000, 1e-12);
  // Bozuk denetim değeri hata verir
  const bad = body.slice();
  bad[3] = bad[3].replace(/^(\d+)([@A-Ia-i])(\d*)/, (m, x, h, d) => `${x}${h}${d}9`);
  assert.throws(() => S.parseJCAMP(text.replace(body[3], bad[3])), /denetim/);
});

test('JCAMP: AFFN (X++(Y..Y)) ve (XY..XY) tepe tablosu, µm ve yüzde geçirgenlik', () => {
  const affn = ['##TITLE=AFFN', '##JCAMP-DX=5.01', '##XUNITS=MICROMETERS', '##YUNITS=% TRANSMITTANCE', '##XFACTOR=0.01', '##YFACTOR=1',
    '##XYDATA=(X++(Y..Y))', '250 90 80 70', '253 60 50 40', '##END='].join('\n');
  const a = S.parseJCAMP(affn);
  assert.equal(a.x.length, 6);
  near(a.x[a.x.length - 1], 1e4 / 2.5, 1e-9, 'µm → cm⁻¹');
  near(a.y[a.y.length - 1], -Math.log10(0.9), 1e-12, '% geçirgenlik');
  const pk = S.parseJCAMP(['##TITLE=Tepe', '##XUNITS=1/CM', '##YUNITS=ABSORBANCE', '##PEAK TABLE=(XY..XY)', '1715.2, 0.95; 2950, 0.30', '1460 0.1', '##END='].join('\n'));
  assert.deepEqual(pk.x, [1460, 1715.2, 2950]);
  assert.deepEqual(pk.y, [0.1, 0.95, 0.3]);
  assert.throws(() => S.parseJCAMP('##TITLE=boş\n##END='), /veri/);
});

test('CSV: virgül, noktalı virgül + ondalık virgül, sekme ve başlıklar', () => {
  const a = S.parseCSV('Wavenumber (cm-1),Absorbance\n4000,0.01\n3000,0.2\n2000,0.05\n');
  assert.deepEqual(a.x, [2000, 3000, 4000]);
  assert.deepEqual(a.y, [0.05, 0.2, 0.01]);
  const b = S.parseCSV('dalga sayısı;soğurma\n1715,5;0,95\n1460,0;0,10\n');
  assert.deepEqual(b.x, [1460, 1715.5]);
  assert.deepEqual(b.y, [0.1, 0.95]);
  const c = S.parseCSV('# yorum\nnm\tA\n250\t0.3\n300\t0.1\n');
  assert.equal(c.xUnit, 'nm');
  const d = S.parseCSV('1000,5 0,25\n1001,5 0,30\n');
  assert.deepEqual(d.x, [1000.5, 1001.5]);
  assert.throws(() => S.parseCSV('a,b\nc,d'), /CSV/);
  assert.equal(S.parseSpectrum('##TITLE=x\n##XYDATA=(X++(Y..Y))\n1 2 3\n##END=').y.length, 2);
});

test('CSV dışa aktarma', () => {
  const t = S.toCSV([{ name: 'IR', x: [1, 2], y: [3, 4] }], 'cm-1');
  assert.equal(t, '"cm-1","IR"\n1,3\n2,4\n');
});

// ---- GIF ----

/** Bağımsız GIF çözücü: başlık, renk tablosu, uzantılar, LZW. Dönüş: {width, height, palette, frames:[{indices, delay}], loop} */
function decodeGIF(b) {
  let p = 0;
  const u8 = () => b[p++];
  const u16 = () => { const v = b[p] | (b[p + 1] << 8); p += 2; return v; };
  const sig = String.fromCharCode(...b.slice(0, 6));
  assert.equal(sig, 'GIF89a');
  p = 6;
  const width = u16();
  const height = u16();
  const packed = u8();
  u8(); u8();
  const gct = packed & 0x80 ? 1 << ((packed & 7) + 1) : 0;
  const palette = [];
  for (let i = 0; i < gct; i++) palette.push([u8(), u8(), u8()]);
  const frames = [];
  let delay = 0;
  let loop = null;
  for (;;) {
    const t = u8();
    if (t === 0x3b) break;
    if (t === 0x21) {
      const label = u8();
      const blocks = [];
      for (let len = u8(); len; len = u8()) { blocks.push(b.slice(p, p + len)); p += len; }
      if (label === 0xf9) delay = (blocks[0][1] | (blocks[0][2] << 8)) * 10;
      if (label === 0xff && String.fromCharCode(...blocks[0]) === 'NETSCAPE2.0') loop = blocks[1][1] | (blocks[1][2] << 8);
      continue;
    }
    assert.equal(t, 0x2c, 'görüntü tanımlayıcısı');
    u16(); u16();
    const w = u16();
    const h = u16();
    assert.equal(u8() & 0x80, 0, 'yerel tablo yok');
    const min = u8();
    const data = [];
    for (let len = u8(); len; len = u8()) { for (let i = 0; i < len; i++) data.push(b[p + i]); p += len; }
    // LZW çözümü
    const clear = 1 << min;
    const eoi = clear + 1;
    let size = min + 1;
    let dict = [];
    const reset = () => { dict = []; for (let i = 0; i < clear; i++) dict[i] = [i]; dict[clear] = []; dict[eoi] = []; size = min + 1; };
    reset();
    let bitPos = 0;
    const read = () => {
      let v = 0;
      for (let i = 0; i < size; i++) {
        const byte = data[(bitPos + i) >> 3];
        if (byte === undefined) throw new Error('veri bitti');
        v |= ((byte >> ((bitPos + i) & 7)) & 1) << i;
      }
      bitPos += size;
      return v;
    };
    const out = [];
    let prev = null;
    for (;;) {
      const code = read();
      if (code === clear) { reset(); prev = null; continue; }
      if (code === eoi) break;
      let entry;
      if (prev === null) entry = dict[code];
      else if (code < dict.length) {
        entry = dict[code];
        if (dict.length < 4096) dict.push(dict[prev].concat(entry[0]));
      } else {
        assert.equal(code, dict.length, 'KwKwK');
        entry = dict[prev].concat(dict[prev][0]);
        if (dict.length < 4096) dict.push(entry);
      }
      if (prev !== null && dict.length === 1 << size && size < 12) size++;
      for (const v of entry) out.push(v);
      prev = code;
    }
    assert.equal(out.length, w * h, 'piksel sayısı');
    frames.push({ indices: out, delay });
  }
  return { width, height, palette, frames, loop };
}

function rgbaOf(w, h, fn) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, bl, a = 255] = fn(x, y);
      const i = (y * w + x) * 4;
      d[i] = r; d[i + 1] = g; d[i + 2] = bl; d[i + 3] = a;
    }
  }
  return d;
}

test('GIF: 256 renge kadar kayıpsız; çözülen kareler girdiyle aynı (sözlük sıfırlaması dahil)', () => {
  let seed = 3;
  const rnd = () => (seed = (seed * 48271) % 2147483647);
  // 120×90 rastgele 200 renkli gürültü: 4096 kod sınırını defalarca aşar
  const colors = Array.from({ length: 200 }, () => [rnd() & 255, rnd() & 255, rnd() & 255]);
  const w = 120;
  const h = 90;
  const frames = [0, 1, 2].map((k) => ({ width: w, height: h, delay: 40 + k * 10, data: rgbaOf(w, h, (x, y) => colors[(rnd() + k) % 200]) }));
  const gif = G.encode(frames, { loop: 0 });
  const d = decodeGIF(gif);
  assert.equal(d.width, w);
  assert.equal(d.height, h);
  assert.equal(d.loop, 0);
  assert.equal(d.frames.length, 3);
  d.frames.forEach((f, k) => {
    assert.equal(f.delay, 40 + k * 10);
    const src = frames[k].data;
    for (let i = 0; i < w * h; i++) {
      const c = d.palette[f.indices[i]];
      assert.deepEqual(c, [src[i * 4], src[i * 4 + 1], src[i * 4 + 2]], `kare ${k} piksel ${i}`);
    }
  });
});

test('GIF: küçük palet (2–4 renk), tek kare, yarı saydamlık arka planla birleşir', () => {
  for (const ncol of [1, 2, 3, 4, 5, 17]) {
    const cols = Array.from({ length: ncol }, (_, i) => [i * 13, 255 - i * 7, (i * 91) & 255]);
    const f = { width: 33, height: 7, data: rgbaOf(33, 7, (x, y) => cols[(x * 3 + y) % ncol]) };
    const d = decodeGIF(G.encode([f]));
    for (let i = 0; i < 33 * 7; i++) assert.deepEqual(d.palette[d.frames[0].indices[i]], Array.from(f.data.slice(i * 4, i * 4 + 3)));
  }
  const tr = { width: 2, height: 1, data: new Uint8ClampedArray([0, 0, 0, 0, 255, 0, 0, 255]) };
  const d = decodeGIF(G.encode([tr], { background: [255, 255, 255] }));
  assert.deepEqual(d.palette[d.frames[0].indices[0]], [255, 255, 255]);
  assert.deepEqual(d.palette[d.frames[0].indices[1]], [255, 0, 0]);
});

test('GIF: 256 renkten fazlası medyan kesimle yaklaşık (ortalama hata küçük)', () => {
  const w = 96;
  const h = 64;
  const frame = { width: w, height: h, data: rgbaOf(w, h, (x, y) => [Math.round((x / w) * 255), Math.round((y / h) * 255), 128]) };
  const d = decodeGIF(G.encode([frame]));
  assert.ok(d.palette.length <= 256);
  let err = 0;
  for (let i = 0; i < w * h; i++) {
    const c = d.palette[d.frames[0].indices[i]];
    err += Math.abs(c[0] - frame.data[i * 4]) + Math.abs(c[1] - frame.data[i * 4 + 1]) + Math.abs(c[2] - frame.data[i * 4 + 2]);
  }
  assert.ok(err / (w * h * 3) < 4, `ortalama hata ${err / (w * h * 3)}`);
  assert.throws(() => G.encode([]), /kare/);
  assert.throws(() => G.encode([frame, { width: 1, height: 1, data: new Uint8ClampedArray(4) }]), /boyut/);
});
