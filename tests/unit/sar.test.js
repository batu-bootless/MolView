'use strict';
// SAR: parçalama, Murcko iskeleti, eşleşmiş çiftler, dönüşümler, uçurumlar, R-grup tablosu
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const SAR = require('../../js/sar.js');

/** Küçük bir V2000 bloğu üretir (bağlar: [a, b, order], 1'den sayılır). */
function mol(els, bonds, title = 'deneme') {
  const pad = (n, w) => String(n).padStart(w);
  let s = `${title}\n  deneme\n\n${pad(els.length, 3)}${pad(bonds.length, 3)}  0  0  0  0  0  0  0  0999 V2000\n`;
  els.forEach((el, i) => { s += `${(i * 1.2).toFixed(4).padStart(10)}${(0).toFixed(4).padStart(10)}${(0).toFixed(4).padStart(10)} ${(el + '  ').slice(0, 3)} 0  0  0  0  0  0  0  0  0  0  0  0\n`; });
  for (const [a, b, o] of bonds) s += `${pad(a, 3)}${pad(b, 3)}${pad(o || 1, 3)}  0  0  0  0\n`;
  return `${s}M  END\n`;
}
// Toluen: halka 1-6 (aromatik, kekülize), 7 metil
const TOLUEN = mol(['C', 'C', 'C', 'C', 'C', 'C', 'C'],
  [[1, 2, 2], [2, 3, 1], [3, 4, 2], [4, 5, 1], [5, 6, 2], [6, 1, 1], [1, 7, 1]], 'toluen');
// Propan: C-C-C (halkasız)
const PROPAN = mol(['C', 'C', 'C'], [[1, 2, 1], [2, 3, 1]], 'propan');

describe('SAR parçalama', () => {
  it('molblok okunur, halka bağları köprü olmayanlardır', () => {
    const g = SAR.parse(TOLUEN);
    assert.equal(g.atoms.length, 7);
    assert.equal(g.bonds.length, 7);
    const ring = SAR.ringBonds(g);
    assert.equal(ring.size, 6, 'altı halka bağı');
    assert.equal(ring.has(6), false, 'metil bağı halkada değil');
  });

  it('tek bağ kesimi iki parçaya ayırır ve yıldızlı parça bloğu yazar', () => {
    const g = SAR.parse(TOLUEN);
    const parts = SAR.split(g, 6);
    assert.deepEqual(parts.map((p) => p.length).sort((a, b) => b - a), [6, 1]);
    const b = SAR.block(g, parts[1], parts[1][0], 'r');
    assert.match(b, /\*/, 'bağlanma noktası yıldız atomuyla yazılır');
    assert.match(b, /M {2}END/);
  });

  it('kesimler: toluende yalnız metil bağı; halkasız molekülde her bağ', () => {
    const t = SAR.cuts(SAR.parse(TOLUEN), { minCore: 3 });
    assert.equal(t.length, 1, 'halka bağları kesilmez');
    assert.equal(t[0].r.length, 1, 'kopan grup tek atom');
    const p = SAR.cuts(SAR.parse(PROPAN), { minCore: 1 });
    assert.equal(p.length, 2);
  });

  it('Murcko iskeleti yan zinciri atar, halkasız molekülde boştur', () => {
    const s = SAR.murcko(SAR.parse(TOLUEN));
    assert.deepEqual([...s].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5], 'yalnız halka atomları');
    assert.deepEqual(SAR.murcko(SAR.parse(PROPAN)), [], 'halka yoksa iskelet yok');
  });
});

describe('SAR eşleştirme', () => {
  const items = [
    { i: 1, name: 'A', value: 5.0, scaffold: 'c1ccccc1', frags: [{ core: '*c1ccccc1', r: '*C', n: 1 }, { core: '*C', r: '*c1ccccc1', n: 6 }] },
    { i: 2, name: 'B', value: 6.5, scaffold: 'c1ccccc1', frags: [{ core: '*c1ccccc1', r: '*CC', n: 2 }] },
    { i: 3, name: 'C', value: 4.0, scaffold: 'c1ccccc1', frags: [{ core: '*c1ccccc1', r: '*Cl', n: 1 }] },
    { i: 4, name: 'D', value: null, scaffold: 'C1CCCCC1', frags: [{ core: '*C1CCCCC1', r: '*C', n: 1 }] },
  ];

  it('aynı çekirdeği paylaşan moleküller eşleşir, değer farkı taşınır', () => {
    const ps = SAR.pairs(items);
    assert.equal(ps.length, 3, 'A-B, A-C, B-C');
    const ab = ps.find((p) => p.nameA === 'A' && p.nameB === 'B');
    assert.equal(ab.rA, '*C');
    assert.equal(ab.rB, '*CC');
    assert.equal(Math.round(ab.delta * 100) / 100, 1.5);
    assert.equal(ps.some((p) => p.nameA === 'D' || p.nameB === 'D'), false, 'başka çekirdek eşleşmez');
  });

  it('dönüşüm özeti yalnız yinelenen değişimleri verir', () => {
    const list = [
      { rA: '*C', rB: '*CC', delta: 1.0 }, { rA: '*C', rB: '*CC', delta: 2.0 },
      { rA: '*CC', rB: '*C', delta: -3.0 }, { rA: '*C', rB: '*Cl', delta: 0.5 },
    ];
    const t = SAR.transforms(list, { minCount: 2 });
    assert.equal(t.length, 1, 'tek seferlik değişim atlanır');
    assert.equal(t[0].n, 3);
    assert.equal(t[0].from, '*C');
    assert.equal(t[0].to, '*CC');
    assert.equal(Math.round(t[0].mean * 100) / 100, 2, 'ters yöndeki çift işaretiyle alınır');
  });

  it('uçurumlar eşiğe göre süzülür ve büyükten küçüğe sıralanır', () => {
    const c = SAR.cliffs([{ delta: 0.5 }, { delta: -2.5 }, { delta: 1.2 }], { minDelta: 1 });
    assert.deepEqual(c.map((x) => x.cliff), [2.5, 1.2]);
  });

  it('iskelet grupları ve R-grup tablosu', () => {
    const g = SAR.groups(items);
    assert.equal(g.length, 2);
    assert.equal(g[0].n, 3, 'en kalabalık iskelet önde');
    const rt = SAR.rgroupTable(items, '*c1ccccc1');
    assert.deepEqual(rt.map((r) => r.r), ['*CC', '*C', '*Cl'], 'değeri büyükten küçüğe');
    assert.deepEqual(rt.map((r) => r.name), ['B', 'A', 'C']);
  });
});
