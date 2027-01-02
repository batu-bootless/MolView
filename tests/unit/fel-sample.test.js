'use strict';
/* Açık molekülden örnekleme: plan, yeniden üretilebilirlik, yapının bozulmaması, kayıt. */
const test = require('node:test');
const assert = require('node:assert');

require('../../js/mini-md.js');
const S = require('../../js/fel-sample.js');

/* n-bütan iskeleti (ağır atomlar): C1–C2–C3–C4 */
const ATOMS = [
  { el: 'C', x: 0, y: 0, z: 0 },
  { el: 'C', x: 1.52, y: 0, z: 0 },
  { el: 'C', x: 2.03, y: 1.43, z: 0 },
  { el: 'C', x: 3.55, y: 1.43, z: 0 },
];
const NB = [[1], [0, 2], [1, 3], [2]];
const d = (f, i, j) => Math.hypot(f[3 * i] - f[3 * j], f[3 * i + 1] - f[3 * j + 1], f[3 * i + 2] - f[3 * j + 2]);

test('plan: sınırlar uygulanır ve kare sayısı adım/aralıktan çıkar', () => {
  const p = S.plan({ T: 350, steps: 10000, stride: 25, equil: 500, dt: 1, seed: 7 });
  assert.strictEqual(p.frames, Math.floor((10000 - 500) / 25));
  assert.strictEqual(p.T, 350);
  assert.strictEqual(p.seed, 7);
  const big = S.plan({ steps: 1e9, stride: 1 });
  assert.ok(big.frames <= S.LIM.frames, 'kare sayısı üst sınırı aşmaz');
  assert.strictEqual(big.steps, big.equil + big.frames * big.stride, 'adım sayısı kare sayısıyla tutarlı');
  const small = S.plan({ steps: 10, stride: 100 });
  assert.ok(small.stride <= small.steps, 'aralık adım sayısını geçmez');
  assert.strictEqual(S.plan({}).T, 300, 'varsayılan sıcaklık');
});

test('örnekleme: planlanan kadar kare üretir, değerler sonlu', () => {
  const r = S.run(ATOMS, NB, () => 1, { T: 400, steps: 4000, stride: 40, equil: 400, seed: 3 });
  assert.strictEqual(r.frames.length, r.meta.frames);
  assert.ok(r.frames.length > 50, `kare sayısı: ${r.frames.length}`);
  for (const f of r.frames) {
    assert.strictEqual(f.length, 12);
    for (const v of f) assert.ok(Number.isFinite(v), 'koordinat sonlu');
  }
  assert.ok(r.times[0] > 0 && r.times.at(-1) > r.times[0], 'zaman artar');
});

test('örnekleme: aynı tohum aynı kareleri, başka tohum başka kareleri verir', () => {
  const o = { T: 400, steps: 1200, stride: 40, equil: 200 };
  const a = S.run(ATOMS, NB, () => 1, { ...o, seed: 11 });
  const b = S.run(ATOMS, NB, () => 1, { ...o, seed: 11 });
  const c = S.run(ATOMS, NB, () => 1, { ...o, seed: 12 });
  assert.deepStrictEqual([...a.frames.at(-1)], [...b.frames.at(-1)], 'aynı tohum birebir aynı');
  assert.notDeepStrictEqual([...a.frames.at(-1)], [...c.frames.at(-1)], 'başka tohum başka yörünge');
});

test('örnekleme: yapı dağılmaz, bağ uzunlukları makul kalır', () => {
  const r = S.run(ATOMS, NB, () => 1, { T: 500, steps: 6000, stride: 30, equil: 500, seed: 5 });
  for (const f of r.frames) {
    for (const [i, j] of [[0, 1], [1, 2], [2, 3]]) {
      const b = d(f, i, j);
      assert.ok(b > 1.1 && b < 2.1, `bağ uzunluğu ${b.toFixed(2)} Å sınırlar içinde`);
    }
  }
  assert.ok(r.meta.meanT > 200 && r.meta.meanT < 900, `ortalama sıcaklık ${Math.round(r.meta.meanT)} K hedefin çevresinde`);
});

test('örnekleme: burulma açısı gerçekten değişir (yüzey için örnekleme var)', () => {
  const tors = (f) => {
    const v = (i, j) => [0, 1, 2].map((k) => f[3 * j + k] - f[3 * i + k]);
    const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const [b1, b2, b3] = [v(0, 1), v(1, 2), v(2, 3)];
    const [n1, n2] = [cr(b1, b2), cr(b2, b3)];
    const m = cr(n1, b2.map((x) => x / Math.hypot(...b2)));
    return (Math.atan2(dt(m, n2), dt(n1, n2)) * 180) / Math.PI;
  };
  const r = S.run(ATOMS, NB, () => 1, { T: 600, steps: 8000, stride: 25, equil: 500, seed: 9 });
  const a = r.frames.map(tors);
  const span = Math.max(...a) - Math.min(...a);
  assert.ok(span > 15, `burulma açısı aralığı ${span.toFixed(1)}° — örnekleme tek noktada donmuyor`);
});

test('üreteç: istenen yerde durdurulabilir', () => {
  let n = 0;
  for (const q of S.stream(ATOMS, NB, () => 1, { steps: 100000, stride: 20, equil: 0, seed: 2 })) {
    n++;
    assert.ok(q.n > n, 'toplam kare sayısı bilinir');
    if (n === 3) break;
  }
  assert.strictEqual(n, 3, 'döngüden çıkınca örnekleme durur');
});

test('kayıt: yöntem, ayarlar ve sınır metni birlikte taşınır', () => {
  const r = S.run(ATOMS, NB, () => 1, { T: 450, steps: 1000, stride: 50, equil: 100, seed: 4 });
  const m = r.meta;
  assert.strictEqual(m.engine, 'Uygulama içi yalın kuvvet alanı');
  assert.strictEqual(m.T, 450);
  assert.strictEqual(m.seed, 4);
  assert.ok(m.length > 0, 'süre ps olarak yazılır');
  assert.ok(/nicel değildir/.test(m.note), 'sınır metni nicel olmadığını söyler');
  assert.ok(/çözücü yoktur/.test(m.note) && /Hesap ekranındaki dinamiği/.test(m.note), 'eksikler ve nicel yol yazılı');
  assert.strictEqual(m.note, S.NOTE);
});

test('örnekleme: büyük yapı ve tek atom reddedilir', () => {
  assert.throws(() => S.build([{ el: 'C', x: 0, y: 0, z: 0 }], [[]]), /en az iki atom/);
  const big = Array.from({ length: S.LIM.atoms + 1 }, (_, i) => ({ el: 'C', x: i * 1.5, y: 0, z: 0 }));
  assert.throws(() => S.build(big, big.map(() => [])), /Hesap ekranındaki dinamiği/);
});

test('değişken adayları: dönebilen burulma bulunur, halka içi bağ sayılmaz', () => {
  /* siklopropan benzeri halka: üç atom, hepsi birbirine bağlı → dönebilen bağ yok */
  const ring = [{ el: 'C', x: 0, y: 0, z: 0 }, { el: 'C', x: 1.5, y: 0, z: 0 }, { el: 'C', x: 0.75, y: 1.3, z: 0 }];
  assert.strictEqual(S.torsions(ring, [[1, 2], [0, 2], [0, 1]]).length, 0, 'halka bağı dönmez');
  assert.ok(S.inRing([[1, 2], [0, 2], [0, 1]], 0, 1), 'bağ halkanın içinde');
  const t = S.torsions(ATOMS, NB);
  assert.strictEqual(t.length, 1, 'bütanda bir dönebilen bağ');
  assert.deepStrictEqual(t[0], [0, 1, 2, 3]);
  assert.strictEqual(S.torsions(ATOMS, NB, () => 2).length, 0, 'çift bağ dönmez');
});

test('değişken çizelgesi: sütunlar, dönem bilgisi ve sıralama', () => {
  const r = S.run(ATOMS, NB, () => 1, { T: 500, steps: 3000, stride: 30, equil: 300, seed: 6 });
  const c = S.colvar(r.frames, r.times, ATOMS, NB, () => 1);
  assert.match(c.text, /^#! FIELDS time burulma1/m, 'ilk sütun burulma');
  assert.match(c.text, /#! SET min_burulma1 -180/, 'dönem bildirilir');
  assert.match(c.text, /#! SET unit_burulma1 °/, 'birim bildirilir');
  const rows = c.text.trim().split('\n').filter((l) => !l.startsWith('#'));
  assert.strictEqual(rows.length, r.frames.length, 'her kare bir satır');
  assert.strictEqual(rows[0].split(' ').length, c.axes.length + 1, 'zaman ve her değişken birer sütun');
  assert.ok(c.axes.length >= 2, 'tek burulmalı yapıda ikinci eksen için geometrik değişken eklenir');
  assert.strictEqual(c.axes[0].unit, '°');
  assert.strictEqual(c.axes[0].period, 'deg');
  for (const l of rows) for (const v of l.split(' ')) assert.ok(Number.isFinite(Number(v)), 'sayısal');
});

test('değişken çizelgesi: burulma yoksa geometrik değişkenler konur', () => {
  const ring = [{ el: 'C', x: 0, y: 0, z: 0 }, { el: 'C', x: 1.5, y: 0, z: 0 }, { el: 'C', x: 0.75, y: 1.3, z: 0 }];
  const nb = [[1, 2], [0, 2], [0, 1]];
  const r = S.run(ring, nb, () => 1, { T: 400, steps: 1000, stride: 50, equil: 100, seed: 8 });
  const c = S.colvar(r.frames, r.times, ring, nb, () => 1);
  assert.match(c.text, /FIELDS time (?=.*yaricap)(?=.*uzaklik)(?!.*burulma)/, 'geometrik değişkenler');
  assert.ok(c.axes.every((a) => a.unit === 'Å' && a.period === ''), 'Å ve dönemsiz');
});

test('dairesel sapma: açının iki ucu aynı noktadır', () => {
  assert.ok(S.circSd([179, -179, 180]) < 5, 'uçlarda dolaşan açı dar dağılım');
  assert.ok(S.circSd([0, 90, 180, -90]) > 90, 'her yöne dağılmış açı geniş');
});

/* ---- kendiliğinden çözümleme: kurallar, ağ modeli, toplu iş ---- */
require('../../js/fel-cv.js');
/** Hidrojenli n-bütan; φ: C1–C2–C3–C4 burulması (IUPAC, anti = 180°). */
function butane(phi) {
  const at = [{ el: 'C', x: 0, y: 0, z: 0 }]; const nb = [[]]; const rad = Math.PI / 180;
  const add = (el, a, b, c, r, th, ph) => { // z-matris: a'ya bağlı, b ile açı, c ile burulma
    const P = (i) => [at[i].x, at[i].y, at[i].z]; const sub = (u, v) => u.map((x, k) => x - v[k]); const cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const un = (u) => { const n = Math.hypot(...u); return u.map((x) => x / n); };
    const bc = un(sub(P(a), P(b))); const n = un(cr(sub(P(b), P(c)), bc)); const m = cr(n, bc); const q = [-r * Math.cos(th * rad), r * Math.sin(th * rad) * Math.cos(ph * rad), r * Math.sin(th * rad) * Math.sin(ph * rad)];
    const o = P(a); at.push({ el, x: o[0] + q[0] * bc[0] + q[1] * m[0] + q[2] * n[0], y: o[1] + q[0] * bc[1] + q[1] * m[1] + q[2] * n[1], z: o[2] + q[0] * bc[2] + q[1] * m[2] + q[2] * n[2] }); nb.push([a]); nb[a].push(at.length - 1);
  };
  at.push({ el: 'C', x: 1.53, y: 0, z: 0 }); nb.push([0]); nb[0].push(1);
  at.push({ el: 'C', x: 1.53 + 1.53 * Math.cos(68 * rad), y: 1.53 * Math.sin(68 * rad), z: 0 }); nb.push([1]); nb[1].push(2);
  add('C', 2, 1, 0, 1.53, 112, phi);
  for (const k of [60, 180, 300]) add('H', 0, 1, 2, 1.09, 110, k);
  for (const k of [120, 240]) add('H', 1, 2, 3, 1.09, 109, phi + k);
  for (const k of [120, 240]) add('H', 2, 1, 0, 1.09, 109, phi + k);
  for (const k of [60, 180, 300]) add('H', 3, 2, 1, 1.09, 110, k);
  return { kind: 'atom', atoms: at, nb, ord: nb.map((l) => l.map(() => 1)) };
}
const share = (out) => { const v = out.frames.map((f) => S.torsion(f, [0, 1, 2, 3])); const n = v.length; return { anti: v.filter((x) => Math.abs(x) > 120).length / n, plus: v.filter((x) => x > 0 && x <= 120).length / n, minus: v.filter((x) => x <= 0 && x >= -120).length / n }; };

test('burulma açısı IUPAC tanımıdır: anti ±180°, işaret kolektif değişken motoruyla aynı', () => {
  for (const phi of [180, 65, -65, 20, -130]) {
    const { atoms } = butane(phi); const f = atoms.flatMap((a) => [a.x, a.y, a.z]); const v = S.torsion(f, [0, 1, 2, 3]);
    const gap = Math.abs(v - phi) % 360; assert.ok(Math.min(gap, 360 - gap) < 1e-6, `${phi}° → ${v}°`);
  }
});

test('bütan: pay başlangıç yapısından bağımsız, gauche kolları bakışık, anti baskın', async () => {
  const o = { T: 300, frames: 4000, stride: 20, equil: 2000, steps: 82000 };
  const [a, g] = [share(await S.collect(butane(180), { ...o, seed: 1 }, {})), share(await S.collect(butane(65), { ...o, seed: 2 }, {}))];
  // Açı dengeleri açık yapıdan geldiğinden pay C–C–C açısına bağlıdır (112°'de ≈ 0,56; 109,5°'de ≈ 0,68); tohumlar arası oynama ≈ 0,01
  for (const q of [a, g]) { assert.ok(q.anti > 0.5 && q.anti < 0.75 && q.anti > 2 * Math.max(q.plus, q.minus), `anti payı ${q.anti.toFixed(2)}`); assert.ok(Math.abs(q.plus - q.minus) < 0.08, `gauche ${q.plus.toFixed(2)} / ${q.minus.toFixed(2)}`); }
  assert.ok(Math.abs(a.anti - g.anti) < 0.07, `anti'den ${a.anti.toFixed(2)}, gauche'den ${g.anti.toFixed(2)}`);
});

test('kendiliğinden plan: 300 K; yapı büyüdükçe kare azalır, sınırlar aşılmaz', () => {
  const P = [10, 50, 100, 200, 500].map((n) => S.autoPlan(n)); assert.ok(P.every((p) => p.T === 300 && p.frames >= 500 && p.frames <= S.LIM.frames && p.steps <= S.LIM.steps));
  for (let i = 1; i < P.length; i++) assert.ok(P[i].frames <= P[i - 1].frames);
  assert.strictEqual(S.autoPlan(20, { T: 350, seed: 9 }).T, 350); assert.strictEqual(S.autoPlan(20, { seed: 9 }).seed, 9);
});

test('toplu iş: kareler, değişkenler ve bütün istatistikler birlikte döner; durdurulunca eldeki kareler verilir', async () => {
  const m = butane(180); const o = { T: 300, frames: 200, stride: 10, equil: 200, steps: 2200, seed: 3 }; const out = await S.collect(m, o, {});
  assert.strictEqual(out.frames.length, 200); assert.strictEqual(out.halted, false); assert.strictEqual(out.meta.model, 'atom'); assert.strictEqual(out.meta.heavyAtoms, 4); assert.strictEqual(out.meta.rotors, 1);
  const V = out.colvar.stats; assert.ok(V.length >= 5); assert.match(V[0].name, /^Burulma C1–C2–C3–C4$/); assert.ok(V.some((v) => v.field === 'yaricap')); assert.ok(V.some((v) => /RMSD/.test(v.name)));
  for (const v of V) assert.ok(v.min <= v.max && v.sd >= 0 && [v.mean, v.sd, v.min, v.max].every(Number.isFinite), JSON.stringify(v));
  assert.ok(V.every((v) => !/bias|sapma|rct/i.test(v.field)), 'sütun adı sapma enerjisi sanılmaz');
  let n = 0; const half = await S.collect(m, { ...o, frames: 5000, steps: 50200 }, { stopped: () => n++ > 3 }); assert.strictEqual(half.halted, true); assert.ok(half.frames.length < 5000);
});

test('sahnedeki yapı: en büyük parça alınır, anahtar konuma bağlıdır', () => {
  const m = butane(180); const n = m.atoms.length; const water = [{ el: 'O', x: 20, y: 0, z: 0 }, { el: 'H', x: 20.9, y: 0, z: 0 }, { el: 'H', x: 19.8, y: 0.9, z: 0 }];
  const r = S.largest([...water, ...m.atoms], [[1, 2], [0], [0], ...m.nb.map((l) => l.map((j) => j + 3))]); assert.strictEqual(r.parts, 2); assert.deepStrictEqual([...r.list], m.atoms.map((_a, i) => i + 3)); assert.strictEqual(r.list.length, n);
  const at = m.atoms.map((a) => ({ elem: a.el, x: a.x, y: a.y, z: a.z })); const moved = at.map((a, i) => (i ? a : { ...a, x: a.x + 0.1 })); assert.strictEqual(S.keyOf(at), S.keyOf(at.map((a) => ({ ...a })))); assert.notStrictEqual(S.keyOf(at), S.keyOf(moved));
});

/** İdeal α sarmalı: yalnız omurga Cα (ve N, C, O) atomları. */
const helix = (n, nuc) => Array.from({ length: n }, (_, i) => { const a = (i * 100 * Math.PI) / 180; const ca = { elem: 'C', atom: nuc ? "C4'" : 'CA', resn: nuc ? 'DA' : 'ALA', resi: i + 1, chain: 'A', x: 2.3 * Math.cos(a), y: 2.3 * Math.sin(a), z: 1.5 * i }; return nuc ? [ca, { ...ca, elem: 'P', atom: 'P', x: ca.x + 2.5 }] : [{ ...ca, elem: 'N', atom: 'N', z: ca.z - 1.2 }, ca, { ...ca, atom: 'C', z: ca.z + 1.2 }, { ...ca, elem: 'O', atom: 'O', x: ca.x + 1, z: ca.z + 1.4 }]; }).flat();

test('uzun protein ve nükleik asit ağ modeliyle, küçük molekül atomlarla örneklenir', async () => {
  assert.strictEqual(S.choose(helix(40)).kind, 'ag'); assert.strictEqual(S.choose(helix(8)).kind, 'atom'); assert.strictEqual(S.choose(helix(30, true)).kind, 'ag');
  const net = S.network(helix(40)); assert.strictEqual(net.beads.length, 40); assert.strictEqual(net.cut, S.NET.cut); assert.strictEqual(S.network(helix(30, true)).cut, S.NET.cutN);
  for (const [i, j, d] of net.springs) { const [a, b] = [net.beads[i], net.beads[j]]; assert.ok(Math.abs(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) - d) < 1e-9 && d < S.NET.cut); }
  const at = helix(40); const out = await S.collect({ kind: 'ag', atoms: S.beadsOf(at) }, { frames: 400 }, {}); assert.strictEqual(out.frames.length, 400); assert.strictEqual(out.meta.model, 'ag'); assert.ok(Math.abs(out.meta.meanT - 300) < 30, `${out.meta.meanT} K`);
  assert.ok(out.defs.length >= 3 && out.defs[0].type === 'rmsd' && out.defs[1].type === 'rg'); assert.match(out.top, /^ATOM/m); assert.ok(out.frames.every((f) => f.length === 120 && f.every(Number.isFinite)));
  const B = S.body(at, net); const x = B.shift(net.beads.flatMap((b) => [b.x + 3, b.y, b.z])); assert.strictEqual(B.struct.atoms.length, at.length); at.forEach((a, i) => { assert.ok(Math.abs(x[3 * i] - a.x - 3) < 1e-4, 'omurga kalıntısıyla birlikte kayar'); assert.ok(Math.abs(x[3 * i + 1] - a.y) < 1e-4); });
});
