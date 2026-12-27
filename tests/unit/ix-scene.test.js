/* Etkileşim diyagramı: yüzey, yerleşim, çizim ve sahne (ekran olmadan) */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { parsePDB } = require('../helpers/pdb.js');
const X = require('../../js/ix-detect.js');
const S = require('../../js/ix-surface.js');
const Y = require('../../js/ix-layout.js');
const D = require('../../js/ix-draw.js');
const C = require('../../js/ix-scene.js');
const Core = require('../../js/chem-core.js');
const F = require('../../js/formula2d.js');
const load = (n) => parsePDB(fs.readFileSync(path.join(__dirname, '../fixtures', n), 'utf8'));
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ''} ${a} ≈ ${b}`);

let RD;
test.before(async () => { RD = await require('@rdkit/rdkit')(); RD.disable_logging(); });
function build(name, k = 0, settings = {}) {
  const A = load(name);
  const l = X.ligands(A, [])[k];
  const p = C.prepare(A, l.atoms, settings);
  return C.compose(p, A, F.parseMolblock(Core.depict2D(RD, p.mol.text)), settings);
}

test('açık alan: tek küre, değen iki küre, tümüyle gömülü atom', () => {
  const at = (elem, x, y, z, o) => ({ elem, x, y, z, atom: elem, resn: 'LIG', resi: 1, chain: 'L', ...o });
  const area = (r) => 4 * Math.PI * (r + S.PROBE) ** 2;
  const one = [{ ...at('C', 0, 0, 0), index: 0 }];
  near(S.exposure(one, [0]).free[0], area(X.VDW.C), 1e-6);
  // d uzaklıktaki eş kürelerde kapanan başlık: 2πR(R − d/2)
  const two = [one[0], { ...at('C', 2, 0, 0, { resn: 'ALA', chain: 'A' }), index: 1 }];
  const R = X.VDW.C + S.PROBE;
  const e = S.exposure(two, [0], { points: 2000 });
  near(e.free[0], area(X.VDW.C), 1e-6);
  near(e.open[0] / (area(X.VDW.C) - 2 * Math.PI * R * (R - 1)), 1, 0.01, 'başlık');
  // Su sayılmaz
  near(S.exposure([one[0], { ...two[1], resn: 'HOH' }], [0]).open[0], area(X.VDW.C), 1e-6);
  const cage = [one[0]];
  for (const s of S.sphere(40)) cage.push({ ...at('C', 3.4 * s[0], 3.4 * s[1], 3.4 * s[2], { resn: 'ALA', chain: 'A' }), index: cage.length });
  assert.strictEqual(S.exposure(cage, [0]).open[0], 0);
});

test('3POZ: açık uç çözücüde, bağlayıcı halkalar gömülü; cep çizgisi açık uçta kesilir', () => {
  const s = build('ix-3poz.pdb');
  const at = (n) => s.ligand.names.indexOf(n);
  for (const n of ['C24', 'C9']) assert.ok(s.halo[at(n)] > 0.5, n);
  for (const n of ['N', 'N1', 'CL', 'F', 'C19', 'C11']) assert.strictEqual(s.halo[at(n)], 0, n);
  assert.strictEqual(s.pocket.length, 1);
  assert.strictEqual(s.pocket[0].closed, false);
  const gap = Math.min(...s.pocket[0].pts.map((p) => Math.hypot(p[0] - s.P[at('C24')][0], p[1] - s.P[at('C24')][1])));
  const wrap = Math.min(...s.pocket[0].pts.map((p) => Math.hypot(p[0] - s.P[at('F')][0], p[1] - s.P[at('F')][1])));
  assert.ok(gap > wrap * 1.5, `${gap} ${wrap}`);
});

test('cep çizgisi: bütünü gömülü ligand kapalı eğri, açıkta duran ligand çizgisiz', () => {
  const P = [[0, 0], [1, 0], [2, 0]];
  const closed = S.pocketPaths(P, [0, 0, 0], [40, 40, 40]);
  assert.strictEqual(closed.length, 1);
  assert.ok(closed[0].closed);
  for (const p of closed[0].pts) { const d = Math.min(...P.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))); assert.ok(d > 0.7 && d < 1.8, String(d)); }
  assert.deepStrictEqual(S.pocketPaths(P, [40, 40, 40], [40, 40, 40]), []);
  assert.strictEqual(S.haloRadius(0.5), 0);
  assert.ok(S.haloRadius(60) > S.haloRadius(20));
});

for (const [name, k] of [['ix-3poz.pdb', 0], ['ix-3poz.pdb', 1], ['ix-3s8l.pdb', 0], ['ix-1azm.pdb', 0]]) test(`yerleşim: ${name} #${k} örtüşmesiz, eksiksiz ve yinelenebilir`, () => {
  const s = build(name, k);
  const { labels, lines, symbols, box } = s.place;
  assert.strictEqual(labels.length, s.groups.length);
  assert.strictEqual(new Set(s.contacts.map(Y.lineId)).size, lines.length);
  assert.strictEqual(symbols.length, lines.reduce((n, l) => n + l.types.length, 0));
  // Etiketler birbirine ve bağlara, simgeler birbirine ve etiketlere değmez
  labels.forEach((a, i) => {
    for (const b of labels.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2, `${a.text} / ${b.text}`);
    for (const b of s.ligand.bonds) assert.ok(!Y.boxSeg([a.x, a.y], a.w / 2, a.h / 2, s.P[b.a], s.P[b.b]), `${a.text} bağın üstünde`);
    assert.ok(a.x - a.w / 2 >= box[0] - 1e-9 && a.x + a.w / 2 <= box[2] + 1e-9 && a.y - a.h / 2 >= box[1] - 1e-9 && a.y + a.h / 2 <= box[3] + 1e-9);
  });
  symbols.forEach((a, i) => {
    for (const b of symbols.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 1.7 * Y.SIZE.symbol, `${a.id} / ${b.id}`);
    for (const l of labels) assert.ok(Y.boxPoint([l.x, l.y], l.w / 2, l.h / 2, [a.x, a.y]) > 0.6 * Y.SIZE.symbol, `${a.id} / ${l.text}`);
  });
  assert.deepStrictEqual(build(name, k).place, s.place, 'aynı girdi aynı çizim');
});

test('örtüşme ölçüsü gerçekten sayar', () => {
  const L = (x) => ({ x, y: 0, w: 2, h: 0.6 });
  assert.strictEqual(Y.overlaps([], [], [L(0), L(3)], [], 0.3, new Set()), 0);
  assert.ok(Y.overlaps([], [], [L(0), L(1)], [], 0.3, new Set()) >= 3);
  assert.ok(Y.overlaps([], [], [], [{ x: 0, y: 0 }, { x: 0.3, y: 0 }], 0.3, new Set()) > 1);
  assert.ok(Y.overlaps([[0, 0], [2, 0]], [[[0, 0], [2, 0]]], [], [{ x: 1, y: 0 }], 0.3, new Set()) > 0);
});

test('tek kalıntı–halka çiftinin türleri tek çizgide, sırayla', () => {
  const s = build('ix-3poz.pdb', 0, { limits: { hbondNoH: false } });
  const asp = s.groups.find((g) => g.label === 'ASP 855').key;
  const mine = s.place.lines.filter((l) => l.group === asp);
  assert.strictEqual(mine.length, 1);
  assert.deepStrictEqual(mine[0].types, ['carbonPi', 'donorPi', 'amidePi']);
  assert.strictEqual(mine[0].part, 'both');
  assert.deepStrictEqual(s.rows, ['pocket', 'halo', 'groups', 'clash', 'halogen', 'carbonPi', 'donorPi', 'piPi', 'amidePi', 'amideAmide', 'bb', 'sc']);
});

test('tür gizlenince etiketler yerinde kalır, çizgiler düşer; elle taşınan etiket korunur', () => {
  const s = build('ix-3poz.pdb', 0, { limits: { hbondNoH: false } });
  const before = new Map(s.place.labels.map((l) => [l.key, [l.x, l.y]]));
  const hidden = new Set(['amidePi', 'amideAmide', 'donorPi', 'piPi', 'bb']);
  C.relayout(s, { hidden, keep: true });
  for (const l of s.place.labels) assert.deepStrictEqual([l.x, l.y], before.get(l.key));
  const by = new Map(s.groups.map((g) => [g.key, g.label]));
  const left = [...new Set(s.place.lines.filter((l) => l.types.includes('carbonPi')).map((l) => by.get(l.group)))].sort();
  assert.deepStrictEqual(left, ['ALA 743', 'ASP 855', 'LEU 718', 'LEU 777', 'LEU 844', 'LYS 745', 'VAL 726']);
  const k = s.place.labels[3].key;
  C.relayout(s, { fixed: { labels: { [k]: [9, -9] } } });
  assert.deepStrictEqual((({ x, y }) => [x, y])(s.place.labels.find((l) => l.key === k)), [9, -9]);
});

test('çizim: SVG geçerli, yabancı metin kaçışlı, gizli katman çizilmez', () => {
  const s = build('ix-3poz.pdb');
  s.place.labels[0].text = 'A<b>"&';
  const base = { width: 900, height: 700, legend: { x: 600, y: 10 } };
  const out = D.svg(s, { x: 400, y: 300, k: 40 }, base);
  assert.ok(out.startsWith('<svg xmlns=') && out.endsWith('</svg>'));
  assert.ok(!/NaN|undefined|Infinity/.test(out));
  assert.ok(out.includes('A&lt;b&gt;&quot;&amp;') && !out.includes('A<b>'));
  const open = (out.match(/<g[ >]/g) || []).length;
  assert.strictEqual(open, (out.match(/<\/g>/g) || []).length);
  assert.ok(!/ style=/.test(out), 'satır içi biçem yok (güvenlik ilkesi)');
  const count = (o, q) => (D.svg(s, { x: 0, y: 0, k: 40 }, { ...base, ...o }).match(q) || []).length;
  assert.strictEqual(count({}, /data-label="/g), 31);
  assert.strictEqual(count({ hidden: new Set(['groups']) }, /data-label="/g), 0);
  assert.strictEqual(count({ hidden: new Set(['halo']) }, /<circle[^>]*url\(#ixh\)/g), 1, 'yalnız açıklama kutusundaki örnek kalır');
  assert.strictEqual(count({ noLines: true }, /data-symbol="/g), 0);
  assert.ok(count({}, /data-symbol="[^"]*\|clash"/g) === 1 && count({ noClash: true }, /data-symbol="[^"]*\|clash"/g) === 0);
  assert.ok(D.svg(s, { x: 0, y: 0, k: 40 }, { ...base, colors: { clash: '#12345680' } }).includes('fill="#123456" fill-opacity="0.5"'));
});

test('yön: çizim 3B görünüme döndürülür, gerekirse aynalanır; bağ boyları değişmez', () => {
  const P = [[0, 0], [1, 0], [1.5, 0.87], [3, 1]];
  const rot = P.map(([x, y]) => [-y, x]);
  C.orient(P, rot).forEach((p, i) => { const m = [0, 1].map((k) => rot.reduce((s, q) => s + q[k], 0) / 4); near(p[0], rot[i][0] - m[0], 1e-9); near(p[1], rot[i][1] - m[1], 1e-9); });
  const mir = P.map(([x, y]) => [x, -y]);
  const q = C.orient(P, mir);
  near(Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]), Math.hypot(3, 1), 1e-9);
  near(q[3][1] - q[0][1], -1, 1e-9);
});

test('çizim motoru yoksa 3B izdüşüm; tek atomlu iyon ve metal içeren ligand', () => {
  const A = load('ix-3poz.pdb');
  const p = C.prepare(A, X.ligands(A, [])[0].atoms);
  const s = C.compose(p, A, null);
  assert.ok(s.P.every((q) => q.every(Number.isFinite)));
  const zn = load('ix-1azm.pdb');
  const ion = zn.filter((a) => a.resn === 'ZN').map((a) => a.index);
  const z = C.compose(C.prepare(zn, ion), zn, null);
  assert.ok(z.contacts.some((c) => c.type === 'metal'));
  assert.ok(!/NaN/.test(D.svg(z, { x: 0, y: 0, k: 40 }, { legend: { x: 0, y: 0 } })));
  assert.strictEqual(C.table(z).length, z.contacts.length);
});

test('etiket: zincir harfi yalnız gerekince; istenince hep ya da hiç', () => {
  const g = [{ key: 'a', label: 'GLY 27', chain: 'A' }, { key: 'b', label: 'GLY 27', chain: 'B' }, { key: 'c', label: 'ASP 30', chain: 'A' }];
  assert.deepStrictEqual(C.labelTexts(g), { a: 'GLY 27 A', b: 'GLY 27 B', c: 'ASP 30' });
  assert.strictEqual(C.labelTexts(g, 'chain').c, 'ASP 30 A');
  assert.strictEqual(C.labelTexts(g, 'short').a, 'GLY 27');
});
