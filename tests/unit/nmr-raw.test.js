/* Ham NMR verisi: FID okuma, pencereleme, Fourier, faz, temel çizgi, tepe ve integral. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const R = require('../../js/nmr-raw.js');

/** Sentetik FID: verilen ppm değerlerinde çizgiler. */
function makeFid(lines, o = {}) {
  const sf = o.sf || 400;
  const sw = o.sw || 8000;
  const n = o.n || 2048;
  const dwell = 1 / sw;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i * dwell;
    for (const [ppm, a] of lines) {
      const f = ppm * sf;
      const d = Math.exp(-Math.PI * (o.lw || 3) * t);
      re[i] += a * Math.cos(2 * Math.PI * f * t) * d;
      im[i] += a * Math.sin(2 * Math.PI * f * t) * d;
    }
  }
  return { re, im, dwell, sf, n, nucleus: '1H', title: 'deneme' };
}

test('Fourier dönüşümü: tek frekanslı sinyal tek kutuya düşer', () => {
  const n = 64;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) { re[i] = Math.cos((2 * Math.PI * 5 * i) / n); im[i] = Math.sin((2 * Math.PI * 5 * i) / n); }
  const f = R.fft(re, im);
  const mag = Array.from(f.re, (v, i) => Math.hypot(v, f.im[i]));
  const top = mag.indexOf(Math.max(...mag));
  assert.equal(top, 5);
  assert.ok(mag[5] > 30 && mag[6] < 1e-6, `yan kutu sızıntısı: ${mag[6]}`);
});

test('Fourier: nokta sayısı ikinin kuvveti değilse hata', () => {
  assert.throws(() => R.fft(new Float64Array(6), new Float64Array(6)), /ikinin kuvveti/);
});

test('sıfır doldurma uzunluğu ikiye katlar ve kuyruğu sıfırlar', () => {
  const z = R.zeroFill(Float64Array.from([1, 2]), Float64Array.from([3, 4]), 2);
  assert.equal(z.n, 4);
  assert.deepEqual(Array.from(z.re), [1, 2, 0, 0]);
  assert.deepEqual(Array.from(z.im), [3, 4, 0, 0]);
});

test('pencereleme sinyali üstel olarak söndürür', () => {
  const re = Float64Array.from([1, 1, 1, 1]);
  const im = new Float64Array(4);
  const a = R.apodize(re, im, { dwell: 1e-3, lb: 10 });
  assert.ok(a.re[0] > a.re[1] && a.re[1] > a.re[3], 'sönüm artan olmalı');
  assert.ok(Math.abs(a.re[0] - 1) < 1e-12);
});

test('işleme: çizgiler doğru ppm değerinde çıkar', () => {
  const fid = makeFid([[7.26, 1], [2.1, 0.6]]);
  const sp = R.process(fid, { lb: 2, zf: 2, ph0: 0, ph1: 0, baseline: true });
  const pk = R.pick(sp.x, sp.re, { snr: 10, minRel: 0.1 });
  assert.equal(pk.length, 2);
  assert.ok(Math.abs(pk[0].x - 7.26) < 0.02, `ilk tepe ${pk[0].x}`);
  assert.ok(Math.abs(pk[1].x - 2.1) < 0.02, `ikinci tepe ${pk[1].x}`);
  assert.ok(sp.x[0] > sp.x[sp.n - 1], 'eksen azalan olmalı');
});

test('tepe şiddeti oranı sinyal oranını verir', () => {
  const fid = makeFid([[7.26, 1], [2.1, 0.5]]);
  const sp = R.process(fid, { lb: 2, zf: 2, ph0: 0, ph1: 0 });
  const pk = R.pick(sp.x, sp.re, { snr: 10, minRel: 0.1 });
  const r = pk[1].y / pk[0].y;
  assert.ok(Math.abs(r - 0.5) < 0.05, `oran ${r}`);
});

test('referans kaydırması ekseni öteler', () => {
  const fid = makeFid([[3, 1]]);
  const a = R.process(fid, { lb: 2, zf: 1, ph0: 0, ph1: 0 });
  const b = R.process(fid, { lb: 2, zf: 1, ph0: 0, ph1: 0, ref: 1.5 });
  const pa = R.pick(a.x, a.re, { minRel: 0.3 })[0];
  const pb = R.pick(b.x, b.re, { minRel: 0.3 })[0];
  assert.ok(Math.abs((pb.x - pa.x) - 1.5) < 0.02, `kayma ${pb.x - pa.x}`);
});

test('kendiliğinden faz bozulan fazı geri alır', () => {
  const fid = makeFid([[7.26, 1], [2.1, 0.8]]);
  const sp = R.process(fid, { lb: 2, zf: 1, ph0: 40, ph1: 0, baseline: false });
  const auto = R.autoPhase(sp.re, sp.im);
  assert.ok(Math.abs(auto.ph0 + 40) < 12, `ph0 ${auto.ph0}`);
});

test('faz döndürmesi şiddeti korur', () => {
  const re = Float64Array.from([1, 0, -1]);
  const im = Float64Array.from([0, 1, 0]);
  const p = R.phase(re, im, 35, 0);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(Math.hypot(p.re[i], p.im[i]) - Math.hypot(re[i], im[i])) < 1e-12);
});

test('temel çizgi eğimli taban çizgisini düzler', () => {
  const n = 512;
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) y[i] = 5 + 0.01 * i + (i === 256 ? 100 : 0);
  const b = R.baseline(y, { lambda: 1e5, p: 0.01, iterations: 8 }).y;
  assert.ok(Math.abs(b[10]) < 1.5 && Math.abs(b[400]) < 1.5, `taban kalıntısı ${b[10]} / ${b[400]}`);
  assert.ok(b[256] > 90, 'tepe korunmalı');
});

test('gürültü ölçüsü sessiz bölgeden gelir', () => {
  const n = 1024;
  const y = new Float64Array(n);
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 - 0.5; };
  for (let i = 0; i < n; i++) y[i] = rnd() * 2;
  y[500] = 100;
  const s = R.noise(y);
  assert.ok(s > 0.2 && s < 1.5, `gürültü ${s}`);
});

test('integral bölgeleri bağıl alanı verir', () => {
  const fid = makeFid([[7.26, 1], [2.1, 3]]);
  const sp = R.process(fid, { lb: 3, zf: 2, ph0: 0, ph1: 0 });
  const pk = R.pick(sp.x, sp.re, { snr: 10, minRel: 0.1 });
  const m = R.multiplets(pk, { sf: 400 });
  const it = R.integrate(sp.x, sp.re, m.map((x) => ({ from: x.from, to: x.to })), { normalize: 1, normIndex: 0 });
  const rel = it.regions[1].rel / it.regions[0].rel;
  assert.ok(Math.abs(rel - 3) < 0.3, `integral oranı ${rel}`);
});

test('çokluk sınıflaması: eşit aralıklı üç çizgi üçlüdür', () => {
  const sf = 400;
  const j = 7 / sf;                                  // 7 Hz, ppm
  const pk = [
    { x: 2.0 + j, y: 1 }, { x: 2.0, y: 2 }, { x: 2.0 - j, y: 1 },
  ];
  const m = R.multiplets(pk, { sf });
  assert.equal(m.length, 1);
  assert.equal(m[0].multiplicity, 't');
  assert.ok(Math.abs(m[0].j[0] - 7) < 0.5, `J ${m[0].j[0]}`);
  assert.ok(Math.abs(m[0].center - 2) < 0.01);
});

test('çokluk sınıflaması: tek çizgi tekli', () => {
  const m = R.multiplets([{ x: 7.26, y: 1 }], { sf: 400 });
  assert.equal(m[0].multiplicity, 's');
  assert.equal(m[0].lines, 1);
});

test('uzak çizgiler ayrı çokluklara ayrılır', () => {
  const m = R.multiplets([{ x: 7.26, y: 1 }, { x: 2.1, y: 1 }], { sf: 400 });
  assert.equal(m.length, 2);
});

test('JCAMP NTUPLES FID okunur', () => {
  const sw = 8000; const n = 256; const dwell = 1 / sw;
  const re = []; const im = [];
  for (let i = 0; i < n; i++) {
    const t = i * dwell; const f = 3 * 400;
    re.push(Math.round(1e4 * Math.cos(2 * Math.PI * f * t) * Math.exp(-Math.PI * 3 * t)));
    im.push(Math.round(1e4 * Math.sin(2 * Math.PI * f * t) * Math.exp(-Math.PI * 3 * t)));
  }
  const page = (name, v) => {
    let s = `##PAGE= ${name}\n##DATA TABLE= (X++(Y..Y)), PROFILE\n`;
    for (let i = 0; i < v.length; i += 8) s += `${i} ${v.slice(i, i + 8).join(' ')}\n`;
    return s;
  };
  const jdx = ['##TITLE= deneme FID', '##JCAMP-DX= 5.01', '##DATA TYPE= NMR FID',
    '##.OBSERVE FREQUENCY= 400', '##.OBSERVE NUCLEUS= ^1H', '##NTUPLES= NMR FID',
    '##VAR_NAME= TIME, FID/REAL, FID/IMAG', `##FIRST= 0, 0, 0`, `##LAST= ${(n - 1) * dwell}, 0, 0`,
    `##$SW= ${sw}`, page('R', re) + page('I', im) + '##END NTUPLES= NMR FID', '##END='].join('\n');
  const fid = R.parseFid(jdx);
  assert.equal(fid.n, n);
  assert.ok(Math.abs(fid.dwell - dwell) < 1e-9, `dwell ${fid.dwell}`);
  assert.equal(fid.sf, 400);
  assert.equal(fid.nucleus, '1H');
  const sp = R.process(fid, { lb: 2, zf: 2, ph0: 0, ph1: 0 });
  const pk = R.pick(sp.x, sp.re, { minRel: 0.3 });
  assert.ok(Math.abs(pk[0].x - 3) < 0.02, `tepe ${pk[0].x}`);
});

test('sütunlu metin FID olarak okunur', () => {
  const n = 128; const dwell = 1 / 8000;
  const rows = [];
  for (let i = 0; i < n; i++) {
    const t = i * dwell; const f = 1200;
    rows.push(`${t.toExponential(6)}\t${Math.cos(2 * Math.PI * f * t)}\t${Math.sin(2 * Math.PI * f * t)}`);
  }
  const fid = R.parseFid(rows.join('\n'), { sf: 400 });
  assert.equal(fid.n, n);
  assert.ok(Math.abs(fid.dwell - dwell) < 1e-9);
  const sp = R.process(fid, { lb: 2, zf: 2, ph0: 0, ph1: 0 });
  const pk = R.pick(sp.x, sp.re, { minRel: 0.3 });
  assert.ok(Math.abs(pk[0].x - 3) < 0.05, `tepe ${pk[0].x}`);
});

test('boş dosya ve eksik veri hatası', () => {
  assert.throws(() => R.parseFid(''), /boş/);
  assert.throws(() => R.parseFid('a\nb\n'), /FID/);
});

test('tepe seçiciliği gürültü katıyla sıkılaşır', () => {
  const fid = makeFid([[7.26, 1], [2.1, 0.02]]);
  const sp = R.process(fid, { lb: 2, zf: 2, ph0: 0, ph1: 0 });
  const az = R.pick(sp.x, sp.re, { snr: 3, minRel: 0.001 });
  const cok = R.pick(sp.x, sp.re, { snr: 3, minRel: 0.5 });
  assert.ok(az.length >= cok.length);
  assert.equal(cok.length, 1);
});

test('rapor satırı okunur metin verir', () => {
  const m = R.multiplets([{ x: 7.26, y: 1 }], { sf: 400 })[0];
  m.rel = 1;
  const s = R.reportLine(m, { protons: 2 });
  assert.match(s, /7[.,]26/);
  assert.match(s, /s/);
});

test('işlenen nokta sayısı sınırı aşarsa hata', () => {
  assert.throws(() => R.zeroFill(new Float64Array(R.MAX_POINTS), new Float64Array(R.MAX_POINTS), 4), /Nokta sayısı/);
});
