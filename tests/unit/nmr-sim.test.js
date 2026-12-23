'use strict';
/*
 * NMR ve EPR spektrum çözücüsü (js/nmr-sim.js): özdeğer çözücü, kapalı biçimli AB dörtlüsü, bileşik spinlerin
 * tek tek spinlerle eşitliği, birinci derece sınır, eşdeğerlik ve değişim seçenekleri, sinyal listesi, EPR.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../../js/nmr-sim.js');

const near = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, `${m || ''} ${a} ≠ ${b} (±${t})`);
const G = (ppm, n = 1, el = 'H') => ({ el, atoms: Array.from({ length: n }, (_, i) => i), ppm, observed: el === 'H', cls: 0 });
const sys = (groups, J) => ({ nucleus: 'H', groups, J });
const sum = (l) => l.reduce((s, x) => s + x.int, 0);
// Etanol: C1 C2 O H H H H H H(O)
const EtOH = {
  symbols: ['C', 'C', 'O', 'H', 'H', 'H', 'H', 'H', 'H'],
  xyz: [[-1.1686, -0.4004, 0], [0, 0.5526, 0], [1.1936, -0.2215, 0], [-2.109, 0.151, 0], [-1.129, -1.0366, 0.8849], [-1.129, -1.0366, -0.8849], [-0.0459, 1.201, 0.8844], [-0.0459, 1.201, -0.8844], [1.9287, 0.3957, 0]],
};
const pairJ = (sel, f) => sel.flatMap((i, a) => sel.slice(a + 1).map((j) => ({ i, j, J_Hz: f(i, j) })));
const grp = (i) => (i < 6 ? 'a' : i < 8 ? 'b' : 'o');
const J3 = pairJ([3, 4, 5, 6, 7, 8], (i, j) => { const k = [grp(i), grp(j)].sort().join(''); return { ab: 7, bo: 5, ao: 0, aa: -12, bb: -11 }[k]; });
const SH = { 3: 1.1, 4: 1.2, 5: 1.3, 6: 3.6, 7: 3.7, 8: 2.5 };

test('özdeğer çözücü: kalan ve diklik', () => {
  const n = 40;
  const a = new Float64Array(n * n);
  let r = 7;
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { r = (r * 16807) % 2147483647; a[i * n + j] = a[j * n + i] = r / 2147483647 - 0.5; }
  const e = S.eigSym(a.slice(), n);
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
    let s = 0;
    let o = 0;
    for (let j = 0; j < n; j++) { s += a[i * n + j] * e.v[j * n + k]; o += e.v[j * n + i] * e.v[j * n + k]; }
    near(s, e.w[k] * e.v[i * n + k], 1e-12, 'kalan');
    near(o, i === k ? 1 : 0, 1e-12, 'diklik');
  }
});

test('AB dörtlüsü kapalı biçimle aynı; güçlü eşleşmede çatı etkisi', () => {
  const mhz = 100;
  const dv = 20;
  const J = 12;
  const L = S.lines(sys([G(1 + dv / 2 / mhz), G(1 - dv / 2 / mhz)], [[0, J], [J, 0]]), { mhz }).lines;
  const C = Math.hypot(dv, J) / 2;
  const f = [-C - J / 2, -C + J / 2, C - J / 2, C + J / 2];
  const w = [0.5 * (1 - J / (2 * C)), 0.5 * (1 + J / (2 * C))];
  assert.equal(L.length, 4);
  L.forEach((l, i) => { near(l.hz - 100, f[i], 1e-6, 'frekans'); near(l.int, w[i === 0 || i === 3 ? 0 : 1], 1e-6, 'şiddet'); });
});

test('eşdeğer grup bileşik spinle: A₃X₂ tek tek spinlerle aynı', () => {
  const a = S.lines(sys([G(1.2, 3), G(3.6, 2)], [[0, 7], [7, 0]]), { mhz: 60 }).lines;
  const g = [1.2, 1.2, 1.2, 3.6, 3.6].map((p) => G(p));
  const J = g.map((_, i) => g.map((_x, j) => ((i < 3) !== (j < 3) ? 7 : 0)));
  const b = S.lines(sys(g, J), { mhz: 60 }).lines;
  near(sum(a), 5, 1e-3);
  near(sum(b), 5, 1e-3);
  const top = (l) => l.filter((x) => x.int > 0.02);
  assert.equal(top(a).length, top(b).length);
  top(a).forEach((x, i) => { near(x.hz, top(b)[i].hz, 0.02); near(x.int, top(b)[i].int, 1e-3); });
});

test('zayıf eşleşme sınırı birinci dereceyle aynı; farklı çekirdek yarılması', () => {
  const s = sys([G(1, 3), G(8, 2)], [[0, 7], [7, 0]]);
  const e = S.curve(S.lines(s, { mhz: 1000 }), { lw: 2, xmin: 0.5, xmax: 8.5 });
  const f = S.lines(s, { mhz: 1000, mode: 'first' });
  assert.equal(f.lines.length, 7, '3 + 4 çizgi');
  assert.equal(f.clusters[0].exact, false);
  near(Math.max(...e.y), Math.max(...S.curve(f, { lw: 2, xmin: 0.5, xmax: 8.5 }).y), 3);
  const hf = S.lines({ nucleus: 'H', groups: [G(2), G(null, 1, 'F')], J: [[0, 50], [50, 0]] }, { mhz: 400 }).lines;
  assert.deepEqual(hf.map((l) => Math.round((l.ppm - 2) * 400)), [-25, 25]);
});

test('on spin tam çözülür, daha büyüğü birinci derece; süre makul', () => {
  const chain = (n) => { const g = Array.from({ length: n }, (_, i) => G(1 + i * 0.13)); return sys(g, g.map((_, i) => g.map((_x, j) => (Math.abs(i - j) === 1 ? 7 : 0)))); };
  const t = Date.now();
  const r = S.lines(chain(10), { mhz: 400 });
  assert.equal(r.clusters[0].exact, true);
  near(sum(r.lines), 10, 0.02);
  assert.ok(Date.now() - t < 8000);
  const q = S.lines(chain(14), { mhz: 400 });
  assert.equal(q.clusters[0].exact, false);
  near(sum(q.lines), 14, 0.02);
});

test('eğri alanı çekirdek sayısını verir', () => {
  const c = S.curve(S.lines(sys([G(1.2, 3), G(3.6, 2)], [[0, 7], [7, 0]]), { mhz: 400 }), { lw: 1 });
  let a = 0;
  for (let i = 1; i < c.x.length; i++) a += ((c.x[i] - c.x[i - 1]) * (c.y[i] + c.y[i - 1])) / 2;
  near(a, 5, 0.05);
});

test('etanol: metil dönmesi, değişen proton, D₂O, sinyal listesi ve makale satırı', () => {
  const data = { ...EtOH, shifts: SH, couplings: J3 };
  const s = S.spinSystem(data);
  assert.deepEqual(s.groups.map((g) => g.atoms.length).sort(), [1, 1, 1, 3], 'CH₃ tek grup, CH₂ kimyasal eşdeğer iki grup');
  const sig = S.signals(s);
  assert.deepEqual(sig.map((x) => [x.n, x.mult]), [[2, 'q'], [1, 's'], [3, 't']]);
  near(sig[2].ppm, 1.2, 1e-9);
  near(sig[0].J[0].J, 7, 1e-9);
  assert.equal(S.reportLine(sig, { mhz: 400 }), '¹H NMR (400 MHz) δ 3.65 (q, J = 7.0 Hz, 2H), 2.50 (br s, 1H), 1.20 (t, J = 7.0 Hz, 3H)');
  const slow = S.signals(S.spinSystem(data, { exchange: 'normal' }));
  assert.equal(slow.find((x) => x.n === 1).mult, 't', 'yavaş değişimde OH üçlü');
  assert.equal(slow.find((x) => x.n === 2).mult, 'qd');
  assert.equal(S.signals(S.spinSystem(data, { exchange: 'hidden' })).reduce((n, x) => n + x.n, 0), 5, 'D₂O: OH görünmez');
  assert.equal(S.spinSystem(data, { average: 'none' }).groups.length, 6);
  assert.deepEqual(S.spinSystem(data, { average: 'chain' }).groups.map((g) => g.atoms.length).sort(), [1, 2, 3]);
});

test('¹³C: hidrojen eşleşmesiz tek çizgiler; eşleşmeli görünüm', () => {
  const c = [3, 4, 5].map((j) => ({ i: 0, j, J_Hz: 125 }));
  const data = { ...EtOH, shifts: { 0: 18, 1: 58 }, couplings: c };
  const dec = S.lines(S.spinSystem(data, { nucleus: 'C' }), { mhz: 400 });
  assert.equal(dec.lines.length, 2);
  near(dec.sf, 100.6, 0.1);
  const cp = S.lines(S.spinSystem(data, { nucleus: 'C', decouple: [] }), { mhz: 400 }).lines;
  assert.equal(cp.length, 5, 'q + s');
  near(cp[1].int / cp[0].int, 3, 1e-6);
  // Doğal bolluk: ¹³C ¹H'yi yarmaz, iki ¹³C birbirini yarmaz; zenginleştirilmiş örnekte yarar
  const both = { ...EtOH, shifts: SH, couplings: [...J3, ...c, { i: 0, j: 1, J_Hz: 35 }] };
  assert.equal(S.signals(S.spinSystem(both)).find((x) => x.n === 3).mult, 't');
  assert.equal(S.signals(S.spinSystem(both, { enriched: true })).find((x) => x.n === 3).mult, 'dt');
  assert.equal(S.lines(S.spinSystem({ ...both, shifts: { 0: 18, 1: 58 } }, { nucleus: 'C' }), { mhz: 400 }).lines.length, 2);
});

test('EPR çözelti: metil radikali 1:3:3:1; azot 1:1:1; g konumu', () => {
  const r = S.eprIsotropic({ g: 2.0025, groups: [{ A: -64.5, I: 0.5, atoms: [1, 2, 3] }], ghz: 9.5, lw: 0.03 });
  assert.deepEqual(r.lines.map((l) => +(l.int * 8).toFixed(3)), [1, 3, 3, 1]);
  near(r.center, 338.96, 0.02);
  near(r.lines[1].B - r.lines[0].B, 2.301, 0.02);
  const n = S.eprIsotropic({ g: 2.006, groups: [{ A: 40, I: 1, atoms: [0] }], ghz: 9.5, lw: 0.1 });
  assert.equal(n.lines.length, 3);
  near(Math.max(...n.y.map(Math.abs)), 1, 1e-9);
  // Eşdeğer gruplar topolojik sınıfla birleşir
  const gr = S.eprGroups([{ atom: 0, el: 'C', I: 0.5, isotope: 13, iso_MHz: 90 }, { atom: 1, el: 'H', I: 0.5, isotope: 1, iso_MHz: -60 }, { atom: 2, el: 'H', I: 0.5, isotope: 1, iso_MHz: -66 }], ['c', 'h', 'h']);
  assert.deepEqual(gr.map((g) => [g.el, g.atoms.length, g.A]), [['C', 1, 90], ['H', 2, -63]]);
});

test('EPR toz: eksensel g uçları doğru alanlarda', () => {
  const p = S.eprPowder({ g: [[2.0, 0, 0], [0, 2.0, 0], [0, 0, 2.2]], nuclei: [], ghz: 9.5, lw: 0.5 });
  const at = (g) => (S.MT_PER_GHZ * 9.5) / g;
  let k = 0;
  p.y.forEach((v, i) => { if (Math.abs(v) > Math.abs(p.y[k])) k = i; });
  near(p.x[k], at(2.0), 1.5, 'dik bileşen');
  const lowField = [...p.x].findIndex((x, i) => Math.abs(p.y[i]) > 0.02);
  near(p.x[lowField], at(2.2), 1.5, 'paralel bileşen');
  assert.equal(p.used, 0);
});
