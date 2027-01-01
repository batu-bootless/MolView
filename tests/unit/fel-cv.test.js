'use strict';
/* Kolektif değişkenler: beklenen değerler bağımsız kitaplıklarla hesaplandı (tests/fixtures/fel/cv.json). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const IO = require('../../js/fel-io.js');
const CV = require('../../js/fel-cv.js');

const DIR = path.join(__dirname, '../fixtures/fel');
const buf = (n) => new Uint8Array(fs.readFileSync(path.join(DIR, n)));
const E = JSON.parse(fs.readFileSync(path.join(DIR, 'cv.json'), 'utf8'));
let top; let frames; let wrapped;
const load = async (n) => { const t = await IO.trajectory(buf(n), { name: n }); const o = []; for (let i = 0; i < t.nFrames; i++) o.push(await t.frame(i)); return o; };
test.before(async () => { top = await IO.topology(buf('a.pdb'), 'a.pdb'); frames = await load('a.trr'); wrapped = await load('wrapped.trr'); });
const near = (a, b, tol, msg) => { assert.equal(a.length, b.length); a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= tol, `${msg || ''} kare ${i}: ${v} ≠ ${b[i]}`)); };
const run = (d, fr = frames, ctx) => { const c = CV.compile(top, { params: {}, ...d }, ctx); const u = CV.unwrapper(top, c.atoms); return fr.map((f) => c.eval(u({ ...f, xyz: f.xyz.slice() }))); };
const heads = (s) => top.atoms.filter((a) => a.atom === s && a.resn === 'ALA').map((a) => a.index);

test('RMSD: aynı atomla hizalama ve ayrı hizalama/ölçüm seçimi', () => {
  near(run({ type: 'rmsd', sels: { a: 'protein ve ad N+CA+C+O' } }), E.rmsd_bb, 1e-3, 'omurga');
  near(run({ type: 'rmsd', sels: { a: 'protein', fit: 'protein ve ad N+CA+C+O' } }), E.rmsd_fit, 1e-3, 'ayrı');
  // Birim: nm istenirse değer ve birim birlikte değişir
  const c = CV.compile(top, { type: 'rmsd', sels: { a: 'protein ve ad N+CA+C+O' } }, { length: 'nm' });
  assert.equal(c.unit, 'nm');
  assert.ok(Math.abs(c.eval(frames[3]) - E.rmsd_bb[3] / 10) < 1e-4);
});

test('dönme yarıçapı, omurga burulmaları ve açı', () => {
  near(run({ type: 'rg', sels: { a: 'protein' } }), E.rg, 1e-3);
  const T = CV.torsions(top);
  assert.deepEqual(T.map((t) => t.label), ['ψ ALA 1:A', 'φ ALA 2:A', 'ω ALA 2:A']);
  const d = (i) => run({ type: 'dihedral', sels: Object.fromEntries(['a', 'b', 'c', 'd'].map((k, j) => [k, `no ${T[i].atoms[j] + 1}`])) });
  near(d(1), E.phi, 0.02, 'φ');
  near(d(0), E.psi, 0.02, 'ψ');
  near(run({ type: 'angle', sels: { a: 'no 1', b: 'no 3', c: 'no 9' } }), E.angle, 0.02);
});

test('eğik kutuda en kısa uzaklık, temas ve koordinasyon en yakın görüntüyle ölçülür', () => {
  const s = { a: 'protein', b: 'su ve element O' };
  near(run({ type: 'mindist', sels: s }), E.mind, 2e-3);
  near(run({ type: 'contacts', sels: s, params: { cut: 6, skip: -1 } }), E.cont, 0);
  near(run({ type: 'coordination', sels: s, params: { r0: 4, n: 6, m: 12 } }), E.coord, 5e-3);
});

test('kutu sınırında bölünmüş yörünge birleştirilince aynı sonuç çıkar', () => {
  near(run({ type: 'rg', sels: { a: 'protein' } }, wrapped), E.rg, 2e-3);
  near(run({ type: 'rmsd', sels: { a: 'protein ve ad N+CA+C+O' } }, wrapped), E.rmsd_bb, 2e-3);
  near(run({ type: 'mindist', sels: { a: 'protein', b: 'su ve element O' } }, wrapped), E.mind, 3e-3);
});

test('burulma işareti ve periyodu: 180° çevresi', () => {
  const at = (t) => [Math.cos(t), Math.sin(t), 1];
  for (const d of [-179, -90, -1, 0, 45, 120, 179]) assert.ok(Math.abs(CV.wrap(CV.dihedral([1, 0, 0], [0, 0, 0], [0, 0, 1], at((d * Math.PI) / 180), null) - d, [-180, 180])) < 1e-9, String(d));
  // 179° ile −179° arasındaki fark 2°'dir; ortalama 0 değil 180 çıkar
  assert.equal(CV.wrap(179 - -179, [-180, 180]), -2);
  assert.ok(Math.abs(Math.abs(CV.mean([179, -179], [-180, 180])) - 180) < 1e-9);
  assert.ok(Math.abs(CV.mean([10, 20, 30], [-180, 180]) - 20) < 1e-9);
});

test('doğal temas oranı başvuruda 1\'e yakın, açılınca düşer', () => {
  const c = CV.compile(top, { type: 'native', sels: { a: 'protein ve ağır', b: 'protein ve ağır' }, params: { skip: 0 } });
  const ref = { xyz: Float32Array.from(top.atoms.flatMap((a) => [a.x, a.y, a.z])), box: null };
  assert.ok(c.eval(ref) > 0.98);
  const far = { xyz: ref.xyz.map((v, i) => (i >= 30 && i < 60 ? v + 12 : v)), box: null };
  assert.ok(c.eval(far) < 0.05);
});

test('hidrojen bağı: uzaklık ve açı ölçütü birlikte', async () => {
  const pdb = (x, y) => `ATOM      1  N   ALA A   1       0.000   0.000   0.000\nATOM      2  H   ALA A   1       1.010   0.000   0.000\nHETATM    3  O   LIG B   2    ${x.toFixed(3).padStart(8)}${y.toFixed(3).padStart(8)}   0.000\nHETATM    4  C   LIG B   2    ${(x + 1.2).toFixed(3).padStart(8)}${y.toFixed(3).padStart(8)}   0.000\n`;
  const n = async (x, y) => { const t = await IO.topology(pdb(x, y), 'h.pdb'); const c = CV.compile(t, { type: 'hbonds', sels: { a: 'protein', b: 'ligand' }, params: {} }); return c.eval({ xyz: Float32Array.from(t.atoms.flatMap((a) => [a.x, a.y, a.z])), box: null }); };
  assert.equal(await n(2.9, 0), 1);
  assert.equal(await n(3.8, 0), 0); // uzak
  assert.equal(await n(1.2, 2.6), 0); // açı küçük
  // Hidrojensiz yapıda uydurma sonuç yerine açıklama
  const t = await IO.topology(pdb(2.9, 0).split('\n').filter((l) => !/ H {3}/.test(l)).join('\n'), 'h.pdb');
  assert.throws(() => CV.compile(t, { type: 'hbonds', sels: { a: 'protein', b: 'ligand' }, params: {} }), /hidrojen atomu yok/);
});

test('yol değişkeni: başvuru karelerinde s sırayı, z küçük değeri verir', () => {
  const refs = [0, 4, 8].map((i) => frames[i].xyz);
  const s = run({ type: 'path_s', sels: { a: 'protein' } }, frames, { refs });
  assert.ok(Math.abs(s[0] - 1) < 0.4 && Math.abs(s[4] - 2) < 0.4 && Math.abs(s[8] - 3) < 0.4, s.join());
  const z = run({ type: 'path_z', sels: { a: 'protein' } }, frames, { refs });
  assert.ok(z[4] < z[2]);
  assert.throws(() => CV.compile(top, { type: 'path_s', sels: { a: 'protein' } }, {}), /en az üç başvuru/);
});

test('PCA: özdeğerler bağımsız hesapla aynı, izdüşüm varyansı özdeğere eşit', () => {
  const f = CV.features(top, { type: 'pca', sels: { a: 'protein ve ağır' }, params: { features: 'cart' } });
  assert.equal(f.n, 3 * E.heavy.length);
  const X = new Float64Array(frames.length * f.n);
  frames.forEach((q, i) => f.fill(q, X, i * f.n));
  const p = CV.pca(X, frames.length, f.n, 3);
  p.values.forEach((v, i) => assert.ok(Math.abs(v - E.pca_val[i]) < 1e-3 * E.pca_val[0], `${v} ${E.pca_val[i]}`));
  const y = p.proj[0]; const m = y.reduce((s, v) => s + v, 0) / y.length;
  assert.ok(Math.abs(y.reduce((s, v) => s + (v - m) ** 2, 0) / (y.length - 1) - p.values[0]) < 1e-9);
});

test('TICA: özdeğer ve zaman ölçekleri bağımsız kitaplıkla aynı; yavaş süreç ilk bileşendedir', () => {
  const b = buf('tica.f32'); const x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const r = CV.tica(Float64Array.from(x), 4000, 4, 5, 3);
  assert.equal(r.rank, 3); // dört sütun üç bağımsız işaretin karışımı
  r.values.slice(0, 2).forEach((v, i) => assert.ok(Math.abs(v - E.tica.sv[i]) < 2e-4, `${v} ${E.tica.sv[i]}`));
  r.timescales.slice(0, 2).forEach((v, i) => assert.ok(Math.abs(v - E.tica.ts[i]) < 0.02 * E.tica.ts[i], `${v} ${E.tica.ts[i]}`));
  assert.throws(() => CV.tica(x, 4000, 4, 3999, 2), /çok uzun/);
});

test('özdeğer çözücü: büyük simetrik dizide artık küçük', () => {
  const n = 60; const A = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) A[i * n + j] = A[j * n + i] = Math.sin(1 + i * 3.1 + j * 1.7) + (i === j ? i / 5 : 0);
  const e = CV.eigh(A.slice(), n);
  for (const k of [0, 20, 59]) { let r = 0; for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < n; j++) s += A[i * n + j] * e.vectors[k][j]; r = Math.max(r, Math.abs(s - e.values[k] * e.vectors[k][i])); } assert.ok(r < 1e-10, `${k}: ${r}`); }
});

test('kullanıcı formülü: aritmetik çalışır, kod çalışmaz', () => {
  const f = CV.expression('sqrt(cv1^2 + cv2^2) - 2*cv1', ['cv1', 'cv2']);
  assert.ok(Math.abs(f([3, 4]) - -1) < 1e-12);
  assert.deepEqual(f.uses, [0, 1]);
  assert.equal(CV.expression('-cv1^2', ['cv1'])([3]), -9);
  assert.throws(() => CV.expression('1,5 * cv1', ['cv1']), /nokta kullanın/);
  assert.equal(CV.expression('min(cv1, 2)', ['cv1'])([5]), 2);
  for (const s of ['constructor', 'cv1.constructor', 'alert(1)', 'toString(cv1)', 'cv1;cv2', 'cv3', '1 +', '(cv1', '[1]', '__proto__', 'sin(1,2)', '`x`', "cv1['x']"]) assert.throws(() => CV.expression(s, ['cv1', 'cv2']), /anlaşılmayan|değer ister/, s);
});

test('seçim hataları açıklar: boş, anlaşılmayan, eşleşmeyen', () => {
  assert.throws(() => CV.resolve(top, '', 'CV1'), /CV1: seçim boş/);
  assert.throws(() => CV.resolve(top, 'zincir'), /anlaşılamadı/);
  assert.throws(() => CV.resolve(top, 'zincir Z'), /hiçbir atomu/);
  assert.deepEqual([...CV.resolve(top, 'ad N+CA ve kalıntı 2')].map((i) => top.atoms[i].atom), ['N', 'CA']);
  assert.deepEqual([...CV.resolve(top, 'no 5+7+9-11')], [4, 6, 8, 9, 10]);
  assert.deepEqual([...CV.resolve(top, 'ad CA')], heads('CA'));
});

test('yeni değişken türü eklenebilir; eksik tanım reddedilir', () => {
  assert.throws(() => CV.register({ id: 'x y' }), /kimlik/);
  CV.register({ id: 'end_to_end', name: 'Uçtan uca', unit: 'Å', make: (t) => ({ atoms: Int32Array.of(0, 10), eval: (f) => Math.hypot(f.xyz[0] - f.xyz[30], f.xyz[1] - f.xyz[31], f.xyz[2] - f.xyz[32]) }) });
  assert.ok(run({ type: 'end_to_end' })[0] > 1);
  assert.throws(() => CV.register({ id: 'end_to_end', name: 'x', make() {} }), /zaten var/);
});

test('belgedeki ekleme örneği olduğu gibi çalışır', () => {
  const md = fs.readFileSync(path.join(__dirname, '../../docs/serbest-enerji.md'), 'utf8'); const code = md.match(/```js\r?\n([\s\S]*?)```/)[1];
  new Function('M3D', code)({ FelCV: CV }); const v = run({ type: 'uc_uca', sels: { a: 'ad CA' } }); const ca = top.atoms.map((a, i) => [a.atom, i]).filter((q) => q[0] === 'CA').map((q) => q[1]); const [i, j] = [3 * ca[0], 3 * ca.at(-1)]; const X = frames[0].xyz;
  assert.ok(Math.abs(v[0] - Math.hypot(X[i] - X[j], X[i + 1] - X[j + 1], X[i + 2] - X[j + 2])) < 1e-9 && v[0] > 3, String(v[0]));
});
