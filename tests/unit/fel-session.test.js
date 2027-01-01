'use strict';
/* Oturum: dosyadan yüzeye bütün akış, çok koşullu karşılaştırma, ağırlıklandırma, şemsiye, iptal. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const Session = require('../../js/fel-session.js');
require('../../js/align.js');
const Traj = require('../../js/traj.js');
const { rng } = require('../../js/map.js');
const DIR = path.join(__dirname, '../fixtures/fel');
const bin = (n) => new Uint8Array(fs.readFileSync(path.join(DIR, n)));
const txt = (n) => fs.readFileSync(path.join(DIR, n), 'utf8');
const near = (a, b, e, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} ≠ ${b}`);

/** Dört atomlu zincir: burulma açısı iki kuyulu Langevin iziyle döner. */
function butane(n, seed, tilt = 0) {
  const r = rng(seed); const g = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); const kT = 2.494; const frames = []; const phi = []; let x = Math.PI;
  const dU = (v) => -6 * 3 * 0.5 * Math.sin(3 * v) - tilt * Math.sin(v);
  for (let t = 0; t < n; t++) {
    for (let k = 0; k < 20; k++) x += -0.004 * dU(x) + Math.sqrt(2 * kT * 0.004) * g();
    x -= 2 * Math.PI * Math.round(x / (2 * Math.PI)); phi.push((x * 180) / Math.PI);
    const c = Math.cos(1.23); const s = Math.sin(1.23); const L = 1.53; // bağ açısı ~109.5°
    const p = [[L * c, L * s, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]; p[0] = [L * Math.cos(1.911), L * Math.sin(1.911), 0]; p[2] = [L, 0, 0];
    p[3] = [L - L * Math.cos(1.911), L * Math.sin(1.911) * Math.cos(x), L * Math.sin(1.911) * Math.sin(x)];
    const j = g() * 0.01; frames.push(Float32Array.from(p.flat().map((v) => v + j)));
  }
  return { frames, phi, times: Float64Array.from({ length: n }, (_v, i) => i * 2) };
}
const XYZ = '4\nbütan iskeleti\nC -0.51 1.44 0\nC 0 0 0\nC 1.53 0 0\nC 2.04 -1.44 0\n';
const TAU = { type: 'dihedral', sels: { a: 'no 1', b: 'no 2', c: 'no 3', d: 'no 4' }, params: {}, label: 'τ' };
const cfg = (o = {}) => ({ method: 'histogram', T: 300, bins: [60, 60], minCount: 1, boot: 60, seed: 3, ...o });
const open = async (s, id, b) => s.open({ id, name: id, top: { name: 'b.xyz', text: XYZ }, memory: { name: id, frames: b.frames, times: b.times } });

test('dosyadan açma: yapı bilgisi, uyum denetimi, öneriler ve dosya özeti', async () => {
  const s = new Session(); const i = await s.open({ id: 'a', name: 'deneme', top: { name: 'a.pdb', raw: bin('a.pdb') }, trajs: [{ name: 'a.xtc', raw: bin('a.xtc') }] });
  assert.equal(i.ok, true); assert.ok(i.nFrames > 5); assert.ok(i.top.atoms > 20); assert.ok(i.suggestions.length > 0);
  const h = await s.hash({ id: 'a' }); assert.equal(h[1].sha256, crypto.createHash('sha256').update(bin('a.xtc')).digest('hex'));
  await assert.rejects(s.open({ id: 'b', trajs: [{ name: 'a.xtc', raw: bin('a.xtc') }] }), /topoloji/);
  const bad = await s.open({ id: 'c', top: { name: 'b.xyz', text: XYZ }, trajs: [{ name: 'a.xtc', raw: bin('a.xtc') }] });
  assert.equal(bad.ok, false); await assert.rejects(s.series({ ids: ['c'], defs: [TAU] }), /uyuşmuyor/);
});

test('bütün akış: üç burulma havzası, temsilci kareler doğru havzada, geçiş hızı zamanla', async () => {
  const b = butane(6000, 5); const s = new Session(); const msgs = []; s.onProgress = (p, m) => msgs.push(m); const i = await open(s, 'b', b); assert.equal(i.dt, 2);
  const [r] = await s.analyze({ ids: ['b'], defs: [TAU], axes: [0], cfg: cfg() });
  r.series.cvs[0].values.forEach((v, t) => near(Math.abs(((v - b.phi[t] + 540) % 360) - 180), 0, 0.05));
  assert.equal(r.axes[0].periodic[0], -180); assert.equal(r.axes[0].unit, '°');
  assert.equal(r.basins.length, 3); const at = r.basins.map((q) => Math.round(Math.abs(q.at[0]) / 60)).sort(); assert.deepEqual(at, [1, 1, 3]);
  near(r.basins.reduce((a, q) => a + q.population, 0), 1, 1e-9);
  for (const q of r.reps) { const d = Math.abs(((b.phi[q.frame] - r.basins[q.basin].at[0] + 540) % 360) - 180); assert.ok(d < 12, `temsilci ${d}`); assert.equal(q.near.length, 10); assert.ok(q.diversity >= 0); }
  for (const p of r.pairs) near(p.barrier, 6, 2.2, 'engel');
  assert.ok(r.transitions.events > 20 && r.transitions.list.every((l) => l.tau > 0)); assert.ok(r.boot.dG[1].hi > r.boot.dG[1].lo);
  assert.equal(r.drift.length, 10); assert.ok(r.halves.rms < 2); assert.ok(r.seconds >= 0); assert.match(r.formula, /ln p/);
  const f = await s.frames({ id: 'b', list: [0, 10] }); assert.equal(f.xyz.length, 24); assert.equal(f.times[1], 20);
  // İkinci çağrı önbellekten: aynı dizi
  const q = await s.series({ ids: ['b'], defs: [TAU] }); assert.equal(q[0].cvs[0].values, r.series.cvs[0].values);
});

test('dengeleme atma ve adım yalnız istenen kareleri bırakır; iki parçalı yörünge replika karşılaştırması verir', async () => {
  const s = new Session(); await open(s, 'b', butane(1000, 1)); const q = s.select(s.get('b'), { discard: 0.2, stride: 4 }); assert.equal(q.frames[0], 200); assert.equal(q.frames.length, 200); assert.equal(q.discarded, 200);
  assert.throws(() => s.select(s.get('b'), { from: 5000 }), /kare kalmadı/);
  const m = new Session(); const t = (k) => ({ name: `p${k}.pdb`, raw: bin('multi.pdb') }); const i = await m.open({ id: 'x', top: { name: 'multi.pdb', raw: bin('multi.pdb') }, trajs: [t(1), t(2)] });
  assert.equal(i.parts.length, 2); assert.equal(i.parts[1].start, i.parts[0].frames);
});

test('iki koşul: eksenler ortak, PCA yönleri birleşik veriden; karşılaştırılabilir', async () => {
  const s = new Session(); const n = 2500; await open(s, 'k1', butane(n, 1, 0)); await open(s, 'k2', butane(n, 2, 6));
  const R = await s.analyze({ ids: ['k1', 'k2'], defs: [1, 2].map((k) => ({ type: 'pca', sels: { a: 'hepsi' }, params: { features: 'cart', component: k } })), axes: [0, 1], cfg: cfg({ bins: [30, 30], boot: 0 }) });
  assert.equal(R.length, 2); assert.deepEqual(R[0].axes.map((a) => [a.lo, a.hi, a.n]), R[1].axes.map((a) => [a.lo, a.hi, a.n]));
  assert.equal(R[0].series.cvs[0].meta.pooled, 2); const all = [...R[0].series.cvs[0].values, ...R[1].series.cvs[0].values]; near(all.reduce((a, v) => a + v, 0) / all.length, 0, 1e-6); // ortalama birleşik veride sıfır
  assert.ok(R[0].marginals.length === 2); assert.match(R[0].series.cvs[0].note, /Varyansın/);
});

test('sütunlu dosya: ağırlıklandırma ve metadinamik; sapmalı veride düz histogram uyarır', async () => {
  const s = new Session(); let i = await s.attach({ id: 'm', name: 'meta', kind: 'table', file: 'COLVAR2D', text: txt('COLVAR2D') }); assert.ok(i.table.fields.includes('metad.rbias')); assert.equal(i.nFrames, 400);
  i = await s.attach({ id: 'm', kind: 'hills', file: 'HILLS2D', text: txt('HILLS2D') }); assert.equal(i.hills.biasf, 8); near(i.hills.pace, 10, 1e-9);
  const defs = ['p.x', 'p.y'].map((f) => ({ type: 'column', params: { field: f, unit: 'Å' } })); const c = (o) => cfg({ bins: [20, 20], boot: 0, ...o });
  const [h] = await s.analyze({ ids: ['m'], defs, cfg: c() }); assert.ok(h.notes.some((n) => n.code === 'BIASED'));
  const [a] = await s.analyze({ ids: ['m'], defs, cfg: c({ method: 'metadrw', biasRange: [[-3, 3], [-3, 3]] }) }); const [b] = await s.analyze({ ids: ['m'], defs, cfg: c({ method: 'weighted', weight: { field: 'metad.rbias', kind: 'energy', unit: 'kJ/mol' } }) });
  let d = 0; a.F.forEach((v, k) => { if (!Number.isNaN(v)) d = Math.max(d, Math.abs(v - b.F[k])); }); assert.ok(d < 0.05, `ağırlık yolları farkı ${d}`); assert.ok(a.ess > 1 && a.ess < 400); assert.equal(a.noRates != null, true);
  const [m] = await s.analyze({ ids: ['m'], cfg: c({ method: 'metad', bins: [60, 60] }) }); assert.equal(m.gamma, 8); assert.equal(m.basins.length >= 2, true); assert.ok(m.basins[0].at[0] < -0.8 && m.drift.length >= 10); assert.ok(m.noBoot);
  await assert.rejects(s.analyze({ ids: ['m'], defs, cfg: c({ method: 'weighted' }) }), /sütununu seçin/); await assert.rejects(s.analyze({ ids: ['m'], defs: [{ type: 'column', params: { field: 'yok' } }], axes: [0], cfg: c() }), /Dosyadaki sütunlar/);
});

test('şemsiye: dosya listesinden WHAM ve MBAR; eksik dosya ve yay sabiti açıkça reddedilir', async () => {
  const U = JSON.parse(txt('umbrella.json')); const files = U.s.map((a, i) => ({ name: `w${i}.dat`, text: `#! FIELDS time x\n${a.map((v, t) => `${t} ${v}`).join('\n')}\n` })); const list = U.centers.map((c, i) => `w${i}.dat ${c} ${U.k}`).join('\n');
  const s = new Session(); const i = await s.attach({ id: 'u', kind: 'windows', list, files }); assert.equal(i.windows.n, 13);
  for (const method of ['wham', 'mbar']) { const [r] = await s.analyze({ ids: ['u'], cfg: cfg({ method, bins: [45], boot: 20, minCount: 5 }) }); assert.equal(r.basins.length, 2); near(r.basins[0].at[0], -1.06, 0.1); near(r.pairs[0].barrier, 13, 1.5); assert.ok(r.boot.dG[1].sd > 0 && r.windows.list.every((w) => w.g <= 2)); }
  await assert.rejects(s.attach({ id: 'v', kind: 'windows', list, files: files.slice(1) }), /seçilmedi: w0.dat/); await assert.rejects(s.attach({ id: 'v', kind: 'windows', list: 'w0.dat 1.0', files }), /yay sabiti/);
});

test('satır–kare eşlemesi zamana göre; uyuşmayan dosya reddedilir', async () => {
  const b = butane(500, 9); const s = new Session(); await open(s, 'b', b); const row = (t) => `${t} ${t * 10}`;
  let i = await s.attach({ id: 'b', kind: 'table', file: 'c.dat', text: `#! FIELDS time v\n${Array.from({ length: 999 }, (_v, k) => row(k)).join('\n')}\n` }); assert.equal(i.table.link.by, 'time');
  const q = await s.series({ ids: ['b'], defs: [{ type: 'column', params: { field: 'v' } }] }); assert.equal(q[0].cvs[0].values[7], 140);
  await assert.rejects(s.attach({ id: 'b', kind: 'table', file: 'd.dat', text: `#! FIELDS time v\n${Array.from({ length: 50 }, (_v, k) => row(k + 0.5)).join('\n')}\n` }), /aynı zamanda satır yok/);
});

test('iptal, formül, profil ve tamsayı değişken', async () => {
  const s = new Session({ pause: () => new Promise((r) => setImmediate(r)) }); const bu = butane(3000, 4); await open(s, 'b', bu); s.onProgress = () => { s.ctl.cancelled = true; };
  await assert.rejects(s.analyze({ ids: ['b'], defs: [TAU], axes: [0], cfg: cfg() }), (e) => e.code === 'E_CANCEL'); s.ctl.cancelled = false; s.onProgress = null;
  const [r] = await s.series({ ids: ['b'], defs: [TAU, { type: 'expression', params: { expr: 'cos(rad(cv1))' } }] }); near(r.cvs[1].values[3], Math.cos((r.cvs[0].values[3] * Math.PI) / 180), 1e-9); assert.match(r.cvs[1].note, /periyodik/);
  const p = await s.profile({ id: 'b', sel: 'hepsi', cut: 2 }); assert.equal(p.rmsf.length, 4); near(p.contacts[1], 1, 1e-9); 
  const old = Traj.rmsf(bu.frames.map((f) => [0, 1, 2, 3].map((i) => ['C', f[3 * i], f[3 * i + 1], f[3 * i + 2]]))); p.rmsf.forEach((v, i) => near(v, old[i], 1e-3, 'RMSF')); // bağımsız yazılmış eski hesapla aynı
  const ax = s.axesFor([{ label: 'n', periodic: null, parts: [Float64Array.of(0, 1, 2, 7)] }], { bins: [50] })[0]; assert.equal(ax.width, 1); assert.equal(ax.centers[0], 0); assert.equal(ax.n, 8);
});
