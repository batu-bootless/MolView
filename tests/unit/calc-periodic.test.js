'use strict';
/*
 * Periyodik hesap kurulumu ve sonuçları (js/calc-periodic.js), bant ve DOS grafiği (js/band-plot.js), hücre dosyaları.
 * Sonuç örnekleri tests/fixtures/qm/pbc-results.json: sürücünün gerçek çıktıları (Si, Fe, Si hal denklemi).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('../../js/data/basis-table.js');
require('../../js/qm-units.js');
require('../../js/plot.js');
require('../../js/cod.js');
const D = require('../../js/calc-data.js');
const X = require('../../js/crystal.js');
const BP = require('../../js/band-plot.js');
const P = require('../../js/calc-periodic.js');
const S = require('../../js/calc-setup.js');
const { validateJob } = require('../../electron/qm/jobs');

const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'qm', 'pbc-results.json'), 'utf8'));
/** Hazır yapı → {model eki, molekül}. */
const build = (key, els, a, c) => {
  const s = X.prototype(key, { els, a, c });
  return { mol: { atoms: X.cart(s), charge: 0, title: s.title }, cell: { lattice: s.lattice, dim: s.dim, title: s.title, spaceGroup: s.spaceGroup } };
};
const model = (o = {}) => ({ ...S.defaultModel(), jobType: 'pbc', method: 'dft', xc: 'pbe', disp: 'none', ...o });
const SI = build('diamond', ['Si'], 5.431);

test('şablonlar: bant yapısı ve örgü sabiti silisyum hücresiyle geçerli iş kurar', () => {
  for (const id of ['bands', 'eos']) {
    const t = D.TEMPLATES.find((x) => x.id === id);
    assert.ok(t, id);
    const m = { ...S.applyTemplate(model(), t), pbcCell: SI.cell };
    assert.equal(m.jobType, 'pbc');
    assert.deepEqual(S.validate(m, SI.mol).errors, [], id);
    const job = S.buildSpec(m, SI.mol, { threads: 4, mem_mb: 4000 });
    assert.doesNotThrow(() => validateJob(job));
    assert.equal(job.steps.length, 1);
    const o = job.steps[0].options;
    assert.equal(o.cell.dim, 3);
    assert.equal(o.relax, id === 'eos' ? 'cell' : 'none');
    assert.equal(!!o.bands, id === 'bands');
    assert.ok(!JSON.stringify(S.cleanUserTemplate({ id: 'u-1', name: 'x', setup: m }).setup).includes('lattice'), 'hücre şablona girmez');
  }
  assert.match(S.validate(model(), { atoms: [['Si', 0, 0, 0]], charge: 0 }).errors[0].msg, /Birim hücre yok/);
});

test('k ağı: yoğunluk seçimi, elle giriş, boşluk yönleri', () => {
  const c = P.crystalOf(model({ pbcCell: SI.cell }), SI.mol);
  const n = ['coarse', 'normal', 'dense'].map((d) => P.kmeshOf(model({ pbcDensity: d }), c));
  assert.ok(n[0][0] < n[1][0] && n[1][0] < n[2][0]);
  assert.deepEqual(P.kmeshOf(model({ pbcDensity: 'custom', pbcK: '6' }), c), [6, 6, 6]);
  assert.deepEqual(P.kmeshOf(model({ pbcDensity: 'custom', pbcK: '4 × 5 × 6' }), c), [4, 5, 6]);
  assert.equal(P.kmeshOf(model({ pbcDensity: 'custom', pbcK: '0 2 2' }), c), null);
  assert.equal(P.kmeshOf(model({ pbcDensity: 'custom', pbcK: '2,5' }), c)[1], 5);
  const g = build('graphene', ['C'], 2.46);
  const cg = P.crystalOf(model({ pbcCell: g.cell }), g.mol);
  assert.equal(P.kmeshOf(model({ pbcDensity: 'dense' }), cg)[2], 1);
  assert.deepEqual(P.kmeshOf(model({ pbcDensity: 'custom', pbcK: '6 6 6' }), cg), [6, 6, 1]);
});

test('manyetik momentler: element, atom numarası, boşluklu yazım, hatalar', () => {
  const at = [['Fe', 0, 0, 0], ['Fe', 1, 1, 1], ['O', 2, 2, 2]];
  assert.deepEqual(P.parseMoments('Fe:4, 2:-4', at).moments, [4, -4, 0]);
  assert.deepEqual(P.parseMoments('Fe 2.5', at).moments, [2.5, 2.5, 0]);
  assert.deepEqual(P.parseMoments('fe = −3; O=0.1', at).moments, [-3, -3, 0.1]);
  assert.match(P.parseMoments('Ni:2', at).error, /Ni yok/);
  assert.match(P.parseMoments('9:2', at).error, /9\. atom yok/);
  assert.match(P.parseMoments('Fe:40', at).error, /12 μB/);
  assert.match(P.parseMoments('demir', at).error, /anlaşılamadı/);
  assert.deepEqual(P.parseMoments('', at).moments, [0, 0, 0]);
});

test('doğrulama: yöntem, temel set, boyut, tek elektron, ilkel hücre uyarısı', () => {
  const v = (o, s = SI) => P.validate(model({ pbcCell: s.cell, ...o }), s.mol);
  const codes = (r) => r.errors.map((e) => e.code);
  assert.equal(v({}).nel, 8);
  assert.equal(v({}).nbf, 26);
  assert.deepEqual(codes(v({ method: 'gfn2' })), ['E_UNSUP']);
  const ge = build('diamond', ['Ge'], 5.66);
  assert.deepEqual(codes(v({ pbcBasis: 'gth-tzvp-molopt' }, ge)), ['E_BASIS']);
  assert.deepEqual(v({ pbcBasis: 'gth-tzvp-molopt' }, ge).errors[0].fix, { pbcBasis: 'gth-dzvp-molopt-sr' });
  const g = build('graphene', ['C'], 2.46);
  assert.deepEqual(codes(v({ method: 'hf' }, g)), ['E_UNSUP'], 'katmanda perdelenmemiş tam değişim yok');
  assert.deepEqual(codes(v({ xc: 'hse06' }, g)), []);
  const al = build('fcc', ['Al'], 4.05);
  assert.ok(v({}, al).warnings.some((w) => w.code === 'W_PBC_ODD'));
  assert.ok(!v({ pbcSmear: 0.2 }, al).warnings.some((w) => w.code === 'W_PBC_ODD'));
  assert.deepEqual(codes(v({ pbcRelax: 'atoms' }, al)), ['E_INPUT']);
  const conv = X.conventional(X.prototype('diamond', { els: ['Si'], a: 5.431 }));
  const big = { mol: { atoms: X.cart(conv), charge: 0 }, cell: { lattice: conv.lattice, dim: 3 } };
  assert.ok(v({}, big).warnings.some((w) => w.code === 'W_PBC_CELL'));
  assert.deepEqual(codes(v({ pbcSpin: 'free' })), ['E_INPUT'], 'moment girilmeli');
  assert.deepEqual(codes(v({ pbcPath: 'Γ – Q9' })), ['E_INPUT']);
  assert.deepEqual(codes(v({ pbcPoints: 2 })), ['E_INPUT']);
});

test('iş seçenekleri: bant yolu verilen hücrenin kesirli koordinatlarında, DOS ağı katsayısı, genişletme', () => {
  const o = P.stepOptions(model({ pbcCell: SI.cell, pbcSmear: 0.1, pbcForces: true, pbcDosK: 2 }), 'pbc', SI.mol);
  const k = o.kmesh;
  assert.deepEqual(o.dos.kmesh, k.map((n) => 2 * n));
  assert.deepEqual(o.smearing, { kind: 'gauss', width_eV: 0.1 });
  assert.equal(o.forces, true);
  const all = o.bands.path.flat();
  assert.equal(all[0].label, 'Γ');
  // X: |k| = 2π/a, L: √3π/a (yönden bağımsız denetim)
  const B = X.reciprocal(SI.cell.lattice);
  const len = (n) => Math.hypot(...X.comb(all.find((q) => q.label === n).k, B));
  assert.ok(Math.abs(len('X') - (2 * Math.PI) / 5.431) < 1e-6);
  assert.ok(Math.abs(len('L') - (Math.sqrt(3) * Math.PI) / 5.431) < 1e-6);
  assert.deepEqual(P.stepOptions(model({ pbcCell: SI.cell }), 'freq', SI.mol), {});
  const back = P.setupOfStep({ options: o });
  assert.equal(back.pbcCell.dim, 3);
  assert.ok(Math.abs(X.volume({ lattice: back.pbcCell.lattice }) - 5.431 ** 3 / 4) < 1e-4);
});

test('süre tahmini: k ağı, hibrit ve hal denklemi ile artar', () => {
  const t = (o) => S.estimate(model({ pbcCell: SI.cell, ...o }), SI.mol, { threads: 4 }).seconds;
  const base = t({});
  assert.ok(base > 0.5 && base < 60, `Si bant yapısı ${base} s`);
  assert.ok(t({ pbcDensity: 'dense' }) > base);
  assert.ok(t({ pbcRelax: 'cell' }) > base);
  assert.ok(t({ xc: 'hse06' }) > base);
  assert.ok(Number.isFinite(t({ pbcDosK: 3 })));
});

test('sonuç: özet satırları, bant aralığı, hal denklemi, sonuç yapısı', () => {
  const st = (key) => P.extract({ result: { steps: [{ type: 'sp' }, FIX[key]] } });
  assert.equal(P.extract({ result: { steps: [{ type: 'sp' }] } }), null);
  assert.equal(st('si'), FIX.si);
  assert.match(P.summaryLine(FIX.si), /^dolaylı bant aralığı 0[.,]6\d eV \(en küçük doğrudan geçiş 2[.,]\d+ eV\)$/);
  assert.match(P.summaryLine(FIX.fe), /^metalik, Fermi düzeyi/);
  const rows = (key) => Object.fromEntries(P.summaryRows({ result: { steps: [FIX[key]] } }).map((r) => [r.key, r]));
  assert.ok(Math.abs(rows('si').bandgap.value - 0.63) < 0.05);
  assert.match(rows('si').bandgap.detail, /^Γ → Γ–X/);
  assert.equal(rows('fe').bandgap.value, 'metalik');
  assert.ok(rows('fe').moment.value > 2 && rows('fe').moment.value < 2.6);
  assert.ok(rows('eos').modulus.value > 85 && rows('eos').modulus.value < 95);
  assert.equal(rows('eos').modulus.unit, 'GPa');
  // Hal denkleminin sonucu yeni hücredir
  const c = P.crystalOfStep(FIX.eos);
  const a = Math.cbrt(4 * X.volume(c));
  assert.ok(Math.abs(a - 5.465) < 0.02, `a = ${a}`);
  assert.equal(c.atoms.length, 2);
});

test('grafik: gruplar, durum yoğunluğu integrali, SVG ve CSV', () => {
  const p = FIX.si.pbc;
  const data = { bands: p.bands, dos: p.dos, ref_eV: p.ref_eV, gap: p.gap, metal: p.metal };
  const g = BP.grouping(p.dos, 'l');
  assert.deepEqual(g.map((q) => q.key).sort(), ['Si d', 'Si p', 'Si s']);
  assert.equal(new Set(g.map((q) => q.color)).size, 3);
  const c = BP.curves(p.dos, p.ref_eV, { lo: -20, hi: 0.3, sigma: 0.05, n: 4001, groups: g });
  const area = c.total[0].reduce((s, v) => s + v, 0) * (c.e[1] - c.e[0]);
  assert.ok(Math.abs(area - 8) < 0.05, `dolu durumlar 8 elektron taşır: ${area}`);
  const sum = c.part.reduce((s, q) => s + q[0].reduce((a, v) => a + v, 0), 0) * (c.e[1] - c.e[0]);
  assert.ok(Math.abs(sum - area) < 0.02 * area, 'izdüşümler toplamı verir');
  const f = BP.figure(data, { legend: true });
  assert.match(f.svg, /^<svg[^]*<\/svg>$/);
  assert.ok(f.svg.includes('Toplam DOS'));
  assert.ok(!/NaN|undefined/.test(f.svg));
  assert.deepEqual(BP.ticks([{ x: 1, label: 'U' }, { x: 1, label: 'K' }, { x: 2, label: 'Γ' }]).map((t) => t.label), ['U|K', 'Γ']);
  const csv = BP.bandsCSV(data).trim().split('\n');
  assert.equal(csv.length, p.bands.x.length + 1);
  assert.ok(BP.dosCSV(data).split('\n').length > 1000);
  const q = FIX.fe.pbc;
  const s = BP.figure({ bands: q.bands, dos: q.dos, ref_eV: q.ref_eV, gap: q.gap, metal: q.metal }, { legend: true }).svg;
  assert.ok(s.includes('spin ↑') && !/NaN/.test(s));
});

test('hücre dosyaları: POSCAR, hücreli XYZ, CIF içerikten tanınır; bozuk girdi anlaşılır hata verir', () => {
  const pos = (mode, a, b) => `GaAs\n5.65\n0 .5 .5\n.5 0 .5\n.5 .5 0\nGa As\n1 1\n${mode}\n${a}\n${b}\n`;
  const direct = X.fromText(pos('Direct', '0 0 0', '.25 .25 .25'), 'POSCAR');
  const cart = X.fromText(pos('Selective dynamics\nCartesian', '0 0 0 T T T', '.25 .25 .25 F F F'));
  for (const c of [direct, cart]) {
    assert.deepEqual(c.atoms.map((a) => a[0]), ['Ga', 'As']);
    assert.ok(Math.abs(X.volume(c) - 5.65 ** 3 / 4) < 1e-6);
    const [g, a] = X.cart(c);
    assert.ok(Math.abs(X.distance(c, c.atoms[0].slice(1), c.atoms[1].slice(1)) - (5.65 * Math.sqrt(3)) / 4) < 1e-6, `${g} ${a}`);
  }
  // Eksi ölçek: hücre hacmi
  assert.ok(Math.abs(X.volume(X.fromText('x\n-40\n0 1 1\n1 0 1\n1 1 0\nSi\n2\nDirect\n0 0 0\n.25 .25 .25\n')) - 40) < 1e-6);
  const xyz = X.fromText('2\nLattice="2.46 0 0 -1.23 2.1304 0 0 0 15" Properties=species:S:1:pos:R:3 pbc="T T F"\nC 0 0 0\nC 0 1.4203 0\n');
  assert.equal(xyz.dim, 2);
  assert.equal(xyz.atoms.length, 2);
  const lif = X.prototype('rocksalt', { els: ['Li', 'F'], a: 4.03 });
  const cif = X.fromText(X.toCif(lif), 'lif.cif');
  assert.ok(Math.abs(X.volume(cif) / cif.atoms.length - X.volume(lif) / 2) < 1e-3);
  assert.throws(() => X.fromText('2\nyorum\nH 0 0 0\nH 0 0 1\n'), /hücre|okunamadı/i);
  assert.throws(() => X.fromText('2\nLattice="1 0 0 0 1 0 0 0 1"\nH 0 0 0\n'), /okunamadı/);
  assert.throws(() => X.fromText('merhaba'), /okunamadı|tanınmadı|yok/i);
});

test('süre tahmini: ölçülen kristallerde 2,5 katın içinde (4 çekirdek)', () => {
  // Gerçek motorla ölçülen süreler (sn): PBE/DZVP-MOLOPT-SR, normal ızgara ve k ağı
  const M = [
    ['diamond', ['Si'], 5.431, 2.8], ['diamond', ['C'], 3.567, 4.5], ['zincblende', ['Ga', 'As'], 5.653, 7.8], ['rocksalt', ['Li', 'F'], 4.026, 16.5],
    ['rocksalt', ['Na', 'Cl'], 5.64, 19], ['rocksalt', ['Mg', 'O'], 4.21, 32.6], ['wurtzite', ['Zn', 'O'], 3.25, 28.8, 5.207], ['perovskite', ['Sr', 'Ti', 'O'], 3.905, 20.3],
    ['fluorite', ['Ca', 'F'], 5.463, 16.3], ['graphene', ['C'], 2.461, 4.6, 15], ['hbn', ['B', 'N'], 2.504, 5.9, 15], ['mos2', ['Mo', 'S'], 3.16, 6.3, 18],
  ];
  for (const [key, els, a, sec, c] of M) {
    const s = build(key, els, a, c);
    const e = S.estimate(model({ pbcCell: s.cell, pbcBands: false, pbcDos: false }), s.mol, { threads: 4 });
    assert.ok(e.seconds > sec / 2.5 && e.seconds < sec * 2.5, `${key} ${els.join('')}: tahmin ${e.seconds.toFixed(1)}, ölçülen ${sec}`);
  }
});
