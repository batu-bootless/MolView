'use strict';
/*
 * js/cube.js: hacim verisi ayrıştırma/yazma, aritmetik, ara değerleme, kesit ve eş-yükselti çizgileri.
 * Örnek küpler gerçek sürücüyle üretildi (tests/fixtures/qm/water-*-sto3g.cube; su HF/STO-3G, 0,7 bohr ızgara);
 * beklenen değerler aynı hesabın doğrudan motor çağrısından (water-cubes-ref.json).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const C = require('../../js/cube.js');

const FIX = path.join(__dirname, '..', 'fixtures', 'qm');
const REF = JSON.parse(fs.readFileSync(path.join(FIX, 'water-cubes-ref.json'), 'utf8'));
const read = (n) => C.parse(fs.readFileSync(path.join(FIX, n), 'utf8'));
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''}: ${a} ≠ ${b} (±${tol})`);

test('ayrıştırma: başlık, ızgara, atomlar ve değerler motorun değerleriyle aynı', () => {
  const c = read('water-homo-sto3g.cube');
  assert.equal(c.title, 'MolView HF/STO-3G');
  assert.deepEqual(c.n, REF.n);
  REF.origin_bohr.forEach((v, k) => near(c.origin[k], v, 1e-6, 'başlangıç'));
  near(c.axes[0][0], REF.spacing_bohr, 1e-6, 'adım');
  assert.deepEqual(c.atoms.map((a) => a.z), [8, 1, 1]);
  const s = C.stats(c);
  near(s.min, REF.homo.min, 1e-5 * Math.abs(REF.homo.min) + 1e-9, 'en küçük');
  near(s.max, REF.homo.max, 1e-5 * Math.abs(REF.homo.max) + 1e-9, 'en büyük');
  near(s.integralSq, REF.homo.sumsq_dv, 1e-4 * REF.homo.sumsq_dv, '∫ψ²');
  near(s.voxel, REF.spacing_bohr ** 3, 1e-9, 'hacim elemanı');
  // Izgara noktalarında ara değerleme tam değeri verir
  const f = C.sampler(c);
  for (const [x, y, z, v] of REF.homo.probe) near(f(x, y, z), v, 1e-5 * Math.max(1e-3, Math.abs(v)), `nokta ${x},${y},${z}`);
  const d = read('water-density-sto3g.cube');
  near(C.stats(d).integral, REF.density.sum_dv, 1e-4 * REF.density.sum_dv, '∫ρ');
});

test('yazma → ayrıştırma gidiş-dönüşü; satırda en çok 6 değer; Å birimli ve orbital kimlikli başlık', () => {
  const c = read('water-homo-sto3g.cube');
  const txt = C.write(c);
  const lines = txt.split('\n');
  assert.ok(lines.slice(9).every((l) => l.trim().split(/\s+/).filter(Boolean).length <= 6));
  const c2 = C.parse(txt);
  assert.ok(C.sameGrid(c, c2));
  for (let i = 0; i < c.data.length; i += 37) near(c2.data[i], c.data[i], 1e-5 * Math.max(1e-6, Math.abs(c.data[i])), `değer ${i}`);
  // Negatif eksen sayısı: Å; negatif atom sayısı: orbital kimlik satırı
  const ang = [
    'baslik', 'yorum',
    '   -1    0.000000    0.000000    0.000000',
    '   -2    0.529177    0.000000    0.000000',
    '    2    0.000000    0.529177    0.000000',
    '    2    0.000000    0.000000    0.529177',
    '    1    1.000000    0.000000    0.000000    0.000000',
    '    1    7',
    ' 1.0D-01 2.0E-01 3.0 4.0 5.0 6.0 7.0 8.0',
  ].join('\n');
  const a = C.parse(ang);
  near(a.axes[0][0], 1.0, 1e-6, 'Å → bohr');
  assert.deepEqual(a.ids, [7]);
  assert.equal(a.data.length, 8);
  near(a.data[0], 0.1, 1e-7, 'D üssü');
  assert.throws(() => C.parse('kısa'), /boş ya da kısa/);
  assert.throws(() => C.parse(ang.split('\n').slice(0, 8).join('\n')), /erken bitti/);
});

test('aritmetik: fark, toplam, ölçek, kare; farklı ızgarada hata', () => {
  const h = read('water-homo-sto3g.cube');
  const d = read('water-density-sto3g.cube');
  const diff = C.combine(d, d, 'sub');
  assert.equal(C.stats(diff).max, 0);
  const sum = C.combine(d, d, 'add');
  near(C.stats(sum).integral, 2 * C.stats(d).integral, 1e-6, 'toplam');
  const sq = C.combine(h, null, 'square');
  // Float32 saklama: göreli yuvarlama ≈ 6e-8 nokta başına
  near(C.stats(sq).integral, C.stats(h).integralSq, 1e-6 * C.stats(h).integralSq, 'kare');
  // Kapalı kabuk: ρ ≥ 2ψ²_HOMO her noktada (HOMO yoğunluğun bir parçası)
  const rest = C.combine(d, C.combine(sq, null, 'scale', { k: 2 }), 'sub');
  assert.ok(C.stats(rest).min > -1e-6);
  const other = C.parse(C.write({ ...h, origin: [h.origin[0] + 0.5, h.origin[1], h.origin[2]] }));
  assert.throws(() => C.combine(h, other, 'sub'), /aynı ızgarada değil/);
  assert.throws(() => C.combine(h, h, 'pow'), /Bilinmeyen/);
});

test('kesit ve eş-yükselti: daire biçimli Gauss işlevinin eş-yükselti çizgisi doğru yarıçapta', () => {
  // f = exp(−r²) bohr ızgarasında; f = e⁻¹ düzeyi r = 1 çemberi
  const n = 41; const h = 0.1;
  const data = new Float32Array(n * n * n);
  const o = -(n - 1) * h / 2;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
    const x = o + i * h; const y = o + j * h; const z = o + k * h;
    data[(i * n + j) * n + k] = Math.exp(-(x * x + y * y + z * z));
  }
  const c = { title: 't', comment: '', origin: [o, o, o], axes: [[h, 0, 0], [0, h, 0], [0, 0, h]], n: [n, n, n], atoms: [{ z: 1, charge: 1, x: 0, y: 0, zc: 0 }], data };
  const pl = C.planeFromAxis(c, 'xy', 0);
  const sl = C.slice(c, pl, { half: 1.8, res: 121 });
  const segs = C.contour(sl.values, sl.n, Math.exp(-1));
  assert.ok(segs.length > 40);
  for (const [x1, y1] of segs) {
    const a = -sl.half + x1 * sl.step; const b = -sl.half + y1 * sl.step;
    near(Math.hypot(a, b), 1.0, 0.01, 'yarıçap');
  }
  // Düzlem üç noktadan: dik birim vektörler; aynı doğrudaki noktalar hata
  const p = C.planeFromPoints([0, 0, 0], [1, 0, 0], [0, 2, 0]);
  near(p.u[0] * p.v[0] + p.u[1] * p.v[1] + p.u[2] * p.v[2], 0, 1e-12, 'dik');
  near(Math.abs(p.normal[2]), 1, 1e-12, 'normal');
  assert.throws(() => C.planeFromPoints([0, 0, 0], [1, 0, 0], [2, 0, 0]), /aynı doğru/);
  assert.equal(sl.atoms[0].dist, 0);
  // Düzey listeleri işaretli veride simetrik
  const lv = C.contourLevels('orbital');
  assert.deepEqual(lv.map((x) => -x).reverse(), lv);
  // Yoğunluk: 0,001 ardından 2, 4, 8 × 10ⁿ; düzey sayısı her türde seçilenle aynı
  assert.deepEqual(C.contourLevels('density', { count: 4 }), [0.001, 0.002, 0.004, 0.008, 0.02, 0.04, 0.08, 0.2]);
  assert.deepEqual(C.contourLevels('density').slice(-4), [8, 20, 40, 80]);
  for (const k of ['orbital', 'density', 'spin', 'esp', 'lap', 'elf', 'rdg', 'signl2', 'shield']) {
    const a = C.contourLevels(k, { count: 6 });
    assert.equal(a.length, 12, k);
    assert.ok(a.every((x, i) => Number.isFinite(x) && (i === 0 || x > a[i - 1])), k);
  }
});

test('dosya adları sürücüyle aynı kuralla eşlenir; etiketler', () => {
  const cases = { homo: 'cube-homo.cube', 'lumo+2': 'cube-lumop2.cube', 'a:homo-1': 'cube-a_homom1.cube', 'b:mo:7': 'cube-b_mo_7.cube', density: 'cube-density.cube', esp_mapped: 'cube-esp_mapped.cube' };
  for (const [item, name] of Object.entries(cases)) {
    assert.equal(C.nameFromItem(item), name);
    assert.equal(C.itemFromName(name), item);
  }
  assert.equal(C.itemFromName('cube-../x.cube'), null);
  assert.equal(C.itemLabel('a:homo-1'), 'α HOMO−1');
  assert.equal(C.itemLabel('mo:0'), 'MO 1');
  assert.equal(C.itemLabel('esp_mapped'), 'Yoğunluk yüzeyinde ESP');
  assert.equal(C.itemLabel('density', 'en'), 'Electron density');
  assert.equal(C.kindOf('lumo'), 'orbital');
  assert.equal(C.kindOf('spin'), 'spin');
});
