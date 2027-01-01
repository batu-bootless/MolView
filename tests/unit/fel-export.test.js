'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
require('../../js/map.js');
const S = require('../../js/fel-session.js');
const E = require('../../js/fel-export.js');
const I = require('../../js/fel-interpret.js');
const F = require('../../js/fel-figure.js');

/** İki kuyulu Markov-Langevin yürüyüşü: sonuçların tamamını üreten küçük bir sütunlu dosya. */
function colvar(n = 6000) {
  const rnd = globalThis.M3D.MolMap.rng(7); const g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()); let x = -1; let y = 0; const L = ['#! FIELDS time x y']; const kT = 2.494;
  for (let t = 0; t < n; t++) { for (let s = 0; s < 10; s++) { x += -0.01 * 4 * 5 * x * (x * x - 1) / kT + Math.sqrt(0.02) * g(); y += -0.01 * 4 * y / kT + Math.sqrt(0.02) * g(); } L.push(`${t} ${x.toFixed(5)} ${y.toFixed(5)}`); }
  return L.join('\n');
}
const col = (f) => ({ type: 'column', label: f, sels: {}, params: { field: f, unit: 'nm', period: '' } });
let cache = null;
async function run() {
  if (cache) return cache; const s = new S(); await s.attach({ id: 'a', name: 'Koşul, A', kind: 'table', file: 'COLVAR', text: colvar() }); await s.hash({ id: 'a' }); const defs = [col('x'), col('y')]; const cfg = { method: 'histogram', T: 300, bins: [30, 24], boot: 40, seed: 3 }; const [r] = await s.analyze({ ids: ['a'], defs, cfg });
  const rec = E.record({ results: [r], sets: [{ id: 'a', info: s.info('a') }], defs, cfg, range: {}, version: '0.0.0', date: '2027-01-01T00:00:00Z' }); cache = { r, rec, s }; return cache;
}

test('CSV: ham değerler, birim çevirisi, örneklenmemiş aralık boş, virgüllü ad tırnaklı', async () => {
  const { r } = await run(); const a = E.csv(r, 'surface').split('\r\n'); const b = E.csv(r, 'surface', 'kcal/mol').split('\r\n'); assert.match(a[2], /^x \(nm\),y \(nm\),F \(kJ\/mol\),olasılık yoğunluğu,kare sayısı/);
  assert.equal(a.length - 4, 30 * 24); const k = r.F.findIndex((v) => v > 1); assert.ok(Math.abs(Number(a[3 + k].split(',')[2]) - r.F[k]) < 1e-6); assert.ok(Math.abs(Number(b[3 + k].split(',')[2]) * 4.184 - r.F[k]) < 1e-5); const e = r.F.findIndex((v) => Number.isNaN(v)); assert.equal(a[3 + e].split(',')[2], '');
  const q = E.csv(r, 'basins').split('\r\n'); assert.equal(q.length - 4, r.basins.length); assert.match(q[3], /^I,/); const s = E.csv(r, 'series').split('\r\n'); assert.equal(s.length - 4, 6000); assert.match(s[2], /zaman \(ps\)/); assert.match(E.csv(r, 'rates'), /I,II,|II,I,/); assert.equal(E.csv(r, 'drift').split('\r\n').length - 4, r.drift.length);
});

test('köken kaydı: dosya özeti, ayarlar, tohum, uyarılar; JSON geçerli ve NaN içermez', async () => {
  const { r, rec } = await run(); assert.match(rec.datasets[0].files[0].sha256, /^[0-9a-f]{64}$/); assert.equal(rec.datasets[0].bootstrap.seed, 3); assert.equal(rec.settings.boot, 40); assert.equal(rec.temperature_K, 300); const j = JSON.parse(E.json(r, rec)); assert.equal(j.results[0].freeEnergy_kJ_mol.length, 720); assert.ok(j.results[0].freeEnergy_kJ_mol.includes(null)); assert.equal(j.reference, 'en düşük değer = 0');
});

test('HDF5: üst blok, grup ağacı ve veri kendi okuyucumuzdan bağımsız denetlenir (h5py varsa)', async () => {
  const { r, rec } = await run(); const u = E.hdf5([r], rec); assert.deepEqual([...u.subarray(0, 8)], [0x89, 0x48, 0x44, 0x46, 0x0d, 0x0a, 0x1a, 0x0a]); const dv = new DataView(u.buffer); assert.equal(dv.getUint32(40, true), u.length);
  const py = process.env.MOLVIEW_H5PY; if (!py) return; const os = require('os'); const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fel-')), 'a.h5'); fs.writeFileSync(f, u);
  const out = require('child_process').execFileSync(py, ['-I', '-c', 'import h5py,json,sys,numpy as np\nh=h5py.File(sys.argv[1]);g=h["kosul1"]\nprint(json.dumps({"keys":sorted(g.keys()),"shape":g["serbest_enerji_kJ_mol"].shape,"sum":float(np.nansum(g["serbest_enerji_kJ_mol"][()])),"nan":int(np.isnan(g["serbest_enerji_kJ_mol"][()]).sum()),"name":g["ad"][()].decode(),"frames":int(g["dizi/kare"][-1]),"x":float(g["dizi/degisken1"][5]),"rec":json.loads(h["kayit_json"][()].decode())["schema"]}))', f], { encoding: 'utf8' });
  const d = JSON.parse(out); let s = 0; let n = 0; for (const v of r.F) if (Number.isNaN(v)) n++; else s += v; assert.deepEqual(d.shape, [30, 24]); assert.ok(Math.abs(d.sum - s) < 1e-9); assert.equal(d.nan, n); assert.equal(d.name, 'Koşul, A'); assert.equal(d.frames, 6000); assert.ok(Math.abs(d.x - r.series.cvs[0].values[5]) < 1e-12); assert.equal(d.rec, rec.schema);
});

test('rapor: yöntem bölümü gerçek ayarlardan kurulur, biçimleme kaçışlıdır', async () => {
  const { r, rec } = await run(); const x = E.report([{ ...r, name: '<b>A</b>' }], { ...rec, datasets: [{ ...rec.datasets[0], name: '<b>A</b>' }] }, { unit: 'kcal/mol' }); assert.ok(!x.html.includes('<b>A</b>')); assert.ok(x.html.includes('&lt;b&gt;A&lt;/b&gt;')); assert.match(x.md, /T = 300,00 K/); assert.match(x.md, /40 kopya, blok \d+ kare, tohum 3/); assert.match(x.md, /Düzleştirme uygulanmadı/); assert.match(x.md, /yakınsamayı kanıtlamaz/); assert.match(x.md, /ΔG \(kcal\/mol\)/); assert.match(x.md, /[0-9a-f]{64}/);
});

test('yorumlayıcı: her cümlenin kanıtı var, sayılar sonuçla aynı, yasak ifadeler yok', async () => {
  const { r } = await run(); const L = I.interpret(r); assert.ok(L.length >= 4); for (const q of L) { assert.ok(['gözlem', 'sınır', 'olasılık'].includes(q.kind)); assert.ok(q.evidence.some((e) => e.k === 'Sıcaklık' && e.v === '300 K')); assert.ok(q.evidence.some((e) => e.k === 'Yöntem')); }
  const t = L.map((q) => q.text).join(' '); assert.ok(!/geçiş durumu|yakınsadı|afinite|doi|et al/i.test(t)); const b = r.basins[1]; assert.ok(L.some((q) => q.text.includes(`${b.dG.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kJ/mol`))); assert.ok(I.prompt(r).includes('Yakınsadı deme'));
  // Kısa, tek geçişli veri: sınır cümleleri çıkmalı
  const s = new S(); await s.attach({ id: 'k', kind: 'table', file: 'c', text: colvar(60) }); const [z] = await s.analyze({ ids: ['k'], defs: [col('x'), col('y')], cfg: { method: 'histogram', T: 300, bins: [10, 10], boot: 0 } }); assert.ok(I.checks(z).some((q) => !q.ok)); assert.ok(I.interpret(z).filter((q) => q.kind === 'sınır').length > 1);
});

test('çizim: her kip komut üretir, SVG kaçışlı ve NaN içermez; örneklenmemiş alan boyanmaz', async () => {
  const { r } = await run(); const A = require('../../js/fel-analysis.js'); const o = { unit: { name: 'kJ/mol', k: 1 }, caption: 'a < b', panels: [{ r, title: '<x>', path: r.pairs[0].path, points: r.series.cvs.map((c) => c.values), kde: { p: A.density(r) }, curves: [0, 1].map((d) => A.kde(r.series.cvs[d].values, { lo: r.axes[d].lo, hi: r.axes[d].hi })) }], points: true, outlines: true, isolabels: true, cards: r.basins.map((b) => ({ basin: b.id, title: b.name })), rates: [{ a: 0, b: 1, text: ['x'] }] };
  for (const k of ['map', 'surface', 'atlas', 'states', 'kde']) { const s = F.svg(F.build(k, o, 800, 600).cmds, 800, 600); assert.ok(!/NaN|Infinity/.test(s), k); assert.ok(s.includes('a &lt; b')); assert.equal((s.match(/<g /g) || []).length, (s.match(/<\/g>/g) || []).length); }
  const s = F.svg(F.build('series', { series: { ...r.series, state: r.transitions.state }, at: 5 }, 800, 140).cmds, 800, 140); assert.ok(!/NaN/.test(s)); const m = F.svg(F.build('matrix', { unit: o.unit, names: ['x', 'y'], cells: [[{ axes: [r.axes[0]], F: r.marginals[0].F }], [r, { axes: [r.axes[1]], F: r.marginals[1].F }]] }, 700, 600).cmds, 700, 600); assert.ok(!/NaN/.test(m));
  // Dolu bölge alanı: sınır dışı (NaN) hücrelerin merkezinde çokgen yok
  const L = F.lattice(r, r.F); const P = F.region(L, -1e300); const inside = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }; let bad = 0; let miss = 0; const one = new Set(F.lonely(r, r.F).map((c) => `${c.i},${c.j}`)); const [a, b] = r.axes; for (let i = 0; i < a.n; i++) for (let j = 0; j < b.n; j++) { const v = r.F[i * b.n + j]; const hit = [[1, 9], [9, 1], [-1, 9], [-9, 1], [9, -1], [1, -9], [-9, -1], [-1, -9]].some(([p, q]) => P.some((z) => inside(z, a.centers[i] + 0.01 * a.width * p, b.centers[j] + 0.01 * b.width * q))); if (Number.isNaN(v) && hit) bad++; if (!Number.isNaN(v) && !hit && !one.has(`${i},${j}`)) miss++; } assert.equal(bad, 0); assert.equal(miss, 0);
});

test('kontur: eğik düzlemde eş değer çizgisi doğru yerde, çizgi parçaları birleşik', () => {
  const C = require('../../js/fel-core.js'); const ax = [C.axis({ lo: 0, hi: 10, n: 20 }), C.axis({ lo: 0, hi: 5, n: 10 })]; const v = new Float64Array(200); for (let i = 0; i < 20; i++) for (let j = 0; j < 10; j++) v[i * 10 + j] = ax[0].centers[i] + ax[1].centers[j]; const L = F.isoline(F.lattice({ axes: ax }, v), 6); assert.equal(L.length, 1); for (const p of L[0]) if (p[0] > 0.5 && p[0] < 9.5 && p[1] > 0.5 && p[1] < 4.5) assert.ok(Math.abs(p[0] + p[1] - 6) < 1e-9); assert.deepEqual(F.levelsFor(25, 12), { step: 2.5, n: 10, max: 25 });
  const s = F.splitPath([[170, 0], [-175, 5]], [{ periodic: [-180, 180], period: 360 }, { periodic: null }]); assert.equal(s.length, 2); assert.deepEqual(s[0][1], [185, 5]); assert.deepEqual(s[1][0], [-190, 0]);
});
