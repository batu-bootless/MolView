'use strict';
/*
 * Geliştirilmiş örnekleme: iş tanımı, denetim ve sürücünün (engines/driver bias.py) yazdığı gerçek dosyaların serbest enerji
 * ekranının çözümleyicisiyle okunması. tests/fixtures/fel/sapma: yüzeyi bilinen dört atomlu zincir (engines/tests/test_bias.py).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const B = require('../../js/calc-bias.js');
require('../../js/align.js');
const Session = require('../../js/fel-session.js');
const DIR = path.join(__dirname, '../fixtures/fel/sapma');
const txt = (n) => fs.readFileSync(path.join(DIR, n), 'utf8');
const V = (d) => { const r = (d * Math.PI) / 180; return 4.5 * (1 + Math.cos(3 * r)) + 2.5 * (1 - Math.cos(r - 0.6)); };
const WATER2 = { atoms: [['O', 0, 0, 0], ['H', 0.96, 0, 0], ['O', 0, 0, 2.8], ['H', 0.9, 0.2, 2.9]] };

/** Yüzeyin bilinen biçimden sapması (kJ/mol): ortalama fark çıkarılır, 12 kJ/mol altı karşılaştırılır. */
function rms(r) {
  const x = r.axes[0].centers; const ref = Array.from(x, V); const m = Math.min(...ref); const d = [];
  ref.forEach((v, i) => { if (v - m < 12 && Number.isFinite(r.F[i])) d.push(r.F[i] - (v - m)); });
  const a = d.reduce((s, v) => s + v, 0) / d.length; assert.ok(d.length > 0.9 * ref.filter((v) => v - m < 12).length, 'yüzeyin çoğu örneklenmiş olmalı');
  return Math.sqrt(d.reduce((s, v) => s + (v - a) ** 2, 0) / d.length);
}

test('metadinamik dosyaları: tepe toplamı ve yeniden ağırlıklandırma bilinen yüzeyi verir, dönem dosyadan gelir', async () => {
  const s = new Session(); let info = await s.attach({ id: 'm', name: 'm', kind: 'table', file: 'COLVAR', text: txt('colvar.dat') }); info = await s.attach({ id: 'm', kind: 'hills', file: 'HILLS', text: txt('hills.dat') });
  assert.deepEqual(info.hills.names, ['phi']); assert.deepEqual(Array.from(info.hills.periodic[0]), [-180, 180]); assert.equal(info.hills.biasf, 8); assert.equal(info.table.periods[1], 'deg');
  const [r] = await s.analyze({ ids: ['m'], defs: [], axes: [0], cfg: { method: 'metad', T: 300, bins: [72], convention: 'scaled' } });
  assert.ok(rms(r) < 1.5, `tepe toplamı ${rms(r)}`); assert.equal(r.basins.length, 3);
  const defs = [{ type: 'column', label: 'φ', sels: {}, params: { field: 'phi', unit: '°', period: 'deg' } }];
  const [q] = await s.analyze({ ids: ['m'], defs, axes: [0], range: { discard: 0 }, cfg: { method: 'metadrw', T: 300, bins: [24], boot: 0, convention: 'scaled' } });
  assert.ok(rms(q) < 2.5, `yeniden ağırlıklandırma ${rms(q)}`);
});

test('şemsiye dosyaları: WHAM ve MBAR bilinen yüzeyi verir, ad, birim ve dönem dosyadan gelir', async () => {
  const list = txt('pencereler.dat'); const files = list.split('\n').filter((l) => l && l[0] !== '#').map((l) => ({ name: l.split(' ')[0], text: txt(l.split(' ')[0]) })); const s = new Session();
  const info = await s.attach({ id: 'w', name: 'w', kind: 'windows', list, file: 'pencereler.dat', files, energy: 'kJ/mol' });
  assert.equal(info.windows.n, 24); assert.deepEqual(info.windows.cvs, [{ label: 'phi', unit: '°', period: 'deg' }]); assert.equal(info.windows.list[0].T, 300);
  for (const method of ['wham', 'mbar']) {
    const [r] = await s.analyze({ ids: ['w'], defs: [], axes: [0], cfg: { method, T: 300, bins: [72], boot: 0, periods: ['auto'] } });
    assert.ok(rms(r) < 1.5, `${method} ${rms(r)}`); assert.equal(r.axes[0].label, 'phi'); assert.equal(r.axes[0].unit, '°'); assert.ok(r.axes[0].periodic);
  }
  const [r] = await s.analyze({ ids: ['w'], defs: [], axes: [0], cfg: { method: 'mbar', T: 300, bins: [72], boot: 0, periods: [''], axisLabels: ['Dihedral'], axisUnits: ['derece'] } });
  assert.equal(r.axes[0].periodic, null); assert.equal(r.axes[0].label, 'Dihedral'); assert.equal(r.axes[0].unit, 'derece');
});

test('uyarlanır sapma kuvveti ızgarası: ortalama kuvvetin toplamı bilinen yüzeyi verir', async () => {
  const s = new Session(); const info = await s.attach({ id: 'a', name: 'a', kind: 'grid', file: 'abf.grad', grad: txt('abf.grad'), count: txt('abf.count'), countFile: 'abf.count' });
  assert.equal(info.grid.samples, 70000); const [r] = await s.analyze({ ids: ['a'], defs: [], axes: [0], cfg: { method: 'abf', T: 300 } });
  assert.ok(r.axes[0].periodic); assert.ok(rms(r) < 1.5, `${rms(r)}`); assert.equal(r.basins.length, 3);
});

test('iş tanımı: varsayılanlar, tekil adlar, periyodik değişkende sınır yazılmaz', () => {
  const m = { mdBias: { kind: 'metad', cvs: [{ type: 'distance', atoms: [0, 2], hi: 5 }, { type: 'dihedral', atoms: [0, 1, 2, 3], lo: 1, hi: 2 }], sigma: [0.2, null] } }; const o = B.options(m);
  assert.deepEqual(o, { kind: 'metad', cvs: [{ type: 'distance', atoms: [0, 2], name: 'uzaklik', hi: 5 }, { type: 'dihedral', atoms: [0, 1, 2, 3], name: 'dihedral' }], height: 1.2, pace_fs: 50, biasfactor: 10, sigma: [0.2, 12] });
  m.mdBias.gamma = 1; assert.equal(B.options(m).biasfactor, 0); m.mdBias.kind = 'none'; assert.equal(B.options(m), null); assert.equal(B.options({}), null);
  m.mdBias = { kind: 'abf', cvs: [{ type: 'distance', atoms: [0, 1], lo: 1, hi: 3 }, { type: 'distance', atoms: [0, 2] }] }; assert.equal(B.options(m).cvs.length, 1); assert.equal(B.options(m).bins, 50);
  m.mdBias = { kind: 'umbrella', cvs: [{ type: 'distance', atoms: [0, 1] }, { type: 'distance', atoms: [0, 2] }], from: [1, 2], to: [2, 4], n: [3, 2], k: [500] }; const u = B.options(m);
  assert.deepEqual(u.cvs.map((c) => c.name), ['uzaklik1', 'uzaklik2']); assert.deepEqual(u.k, [500, 2000]); assert.equal(u.equil, 0.2);
  assert.deepEqual(u.centers, [[1, 2], [1, 4], [1.5, 4], [1.5, 2], [2, 2], [2, 4]]); assert.equal(B.times(m), 6);
});

test('tam turlu dihedral pencerelerinde iki uç yinelenmez', () => {
  const c = B.centers({ kind: 'umbrella', cvs: [{ type: 'dihedral', atoms: [0, 1, 2, 3] }], from: [-180], to: [180], n: [24] }); assert.equal(c.length, 24); assert.equal(c[23][0], 165);
});

test('denetim: eksik ve çelişkili girdiler açık iletiyle durur, riskli ayar uyarır', () => {
  const v = (b, o = {}) => B.validate({ mdThermostat: 'csvr', mdTemp: 300, mdTime: 1000, mdStep: 1, ...o, mdBias: b }, WATER2); const d = { type: 'distance', atoms: [0, 2] }; const has = (r, re, k = 'errors') => assert.ok(r[k].some((e) => re.test(e.msg)), JSON.stringify(r));
  assert.deepEqual(v(null), { errors: [], warnings: [] }); has(v({ kind: 'metad', cvs: [d] }, { mdThermostat: 'none' }), /termostat/); has(v({ kind: 'metad', cvs: [] }), /en az bir değişken/); has(v({ kind: 'metad', cvs: [{ type: 'angle', atoms: [0, 1] }] }), /3 atom/);
  has(v({ kind: 'metad', cvs: [{ type: 'distance', atoms: [0, 9] }] }), /yapıda yok/); has(v({ kind: 'metad', cvs: [{ type: 'coordination', atoms: [0], atoms2: [0] }] }), /ikinci grup/); has(v({ kind: 'abf', cvs: [d] }), /alt ve üst sınır/); has(v({ kind: 'abf', cvs: [{ type: 'rg', atoms: [0, 1] }] }), /bu yöntemle/);
  has(v({ kind: 'umbrella', cvs: [d] }), /pencere sayısı/); has(v({ kind: 'umbrella', cvs: [d], from: [2], to: [4], n: [300] }), /En çok 200/); has(v({ kind: 'umbrella', cvs: [d], from: [2], to: [4], n: [100] }, { mdTime: 5000 }), /200 000/);
  has(v({ kind: 'umbrella', cvs: [d], from: [2], to: [6], n: [3] }), /örtüşmeyebilir/, 'warnings'); has(v({ kind: 'metad', cvs: [d] }), /üst sınır yok/, 'warnings'); has(v({ kind: 'metad', cvs: [d], pace: 100 }), /20'den az/, 'warnings');
  assert.equal(v({ kind: 'umbrella', cvs: [d], from: [2.5], to: [3.5], n: [11] }).errors.length, 0);
});

test('aktarılan veri: kareler, zaman (ps) ve yöntemin dosyaları', async () => {
  const P = { t_fs: [0, 50], target_T: 310, bias: { kind: 'umbrella', cvs: [{ type: 'dihedral', unit: '°', atoms: [0, 1, 2, 3] }] } }; const asked = []; const read = async (n) => { asked.push(n); return txt(n); }; const fr = [WATER2.atoms, WATER2.atoms];
  const o = await B.payload(P, { title: 'x', atoms: null, read, frames: async () => fr }); assert.equal(o.windows.files.length, 24); assert.deepEqual(o.times, [0, 0.05]); assert.equal(o.T, 310); assert.deepEqual(o.axes, [{ name: 'Dihedral', unit: '°' }]);
  const p = await B.payload({ ...P, bias: null }, { title: 'x', atoms: WATER2.atoms, read, frames: async () => fr }); assert.equal(p.hills, undefined); await assert.rejects(B.payload(P, { title: 'x', read, frames: async () => [] }), /okunamadı/);
});

test('tepe toplamı, pencere ve ızgara yüzeyleri aynı koşunun karelerine bağlanır', async () => {
  const s = new Session(); const n = txt('colvar.dat').split('\n').filter((l) => l && l[0] !== '#').length; const at = '4\nzincir\nC 1.35 0.55 0\nC 0 0 0\nC 0 0 1.53\nC -1.2 0.7 2.05\n'; const times = Float64Array.from(txt('colvar.dat').split('\n').filter((l) => l && l[0] !== '#').map((l) => Number(l.split(' ')[0])));
  const frames = Array.from({ length: n }, (_v, i) => Float32Array.from([1.35, 0.55, 0, 0, 0, 0, 0, 0, 1.53, -1.2, 0.7 + i * 1e-4, 2.05]));
  await s.open({ id: 'm', name: 'm', top: { name: 'z.xyz', text: at }, memory: { name: 'm', frames, times } }); await s.attach({ id: 'm', kind: 'table', file: 'COLVAR', text: txt('colvar.dat') }); await s.attach({ id: 'm', kind: 'hills', file: 'HILLS', text: txt('hills.dat') });
  const [r] = await s.analyze({ ids: ['m'], defs: [], axes: [0], cfg: { method: 'metad', T: 300, bins: [72], convention: 'scaled', axisLabels: ['φ'] } });
  assert.equal(r.series.frames.length, n); assert.equal(r.series.cvs[0].label, 'φ'); assert.equal(r.reps.length, r.basins.length); assert.ok(r.reps.every((q) => q.frame != null));
  const col = r.series.cvs[0].values; const x = r.basins[1].at[0]; const d = Math.abs(col[r.series.frames.indexOf(r.reps[1].frame)] - x); assert.ok(Math.min(d, 360 - d) < 25, `temsilci ${d}° uzakta`);
  await s.attach({ id: 'm', kind: 'grid', file: 'abf.grad', grad: txt('abf.grad'), count: txt('abf.count') }); const [g] = await s.analyze({ ids: ['m'], defs: [], axes: [0], cfg: { method: 'abf', T: 300 } }); assert.ok(g.linked); assert.equal(g.reps.length, g.basins.length);
  const [h] = await s.analyze({ ids: ['m'], defs: [{ type: 'column', label: 'φ', sels: {}, params: { field: 'phi', unit: '°', period: 'deg' } }], axes: [0], cfg: { method: 'histogram', T: 300, bins: [36], boot: 0 } }); assert.ok(h.notes.some((q) => q.code === 'BIASED'));
});
