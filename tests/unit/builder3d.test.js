'use strict';
/*
 * 3B kurucu çekirdeği (F6). İdeal açılar VSEPR değerleridir (sp3 109,47°, sp2 120°, sp 180°);
 * bağ uzunlukları kovalent yarıçap toplamıdır (Cordero vd., Dalton Trans. 2008, 2832).
 */
const test = require('node:test');
const assert = require('node:assert/strict');

require('../../js/qm-io/convert.js');
const B = require('../../js/builder3d.js');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} ≠ ${b} (±${tol})`);
const countEl = (m, el) => m.atoms.filter((a) => a.el === el).length;

function methane() {
  let m = B.addAtom(B.empty('metan'), -1, 'C').model;
  return B.addHydrogens(m);
}

test('metan: dört H, dörtyüzlü açılar ve C–H uzunluğu', () => {
  const m = methane();
  assert.equal(m.atoms.length, 5);
  assert.equal(B.formula(m), 'CH4');
  const hs = [1, 2, 3, 4];
  for (const h of hs) near(B.distance(m, 0, h), 0.76 + 0.31, 0.02, 'C–H');
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) near(B.angle(m, hs[i], 0, hs[j]), 109.47, 0.5, 'H–C–H');
  assert.equal(B.implicitH(m, 0), 0);
  assert.deepEqual(B.valenceIssues(m), []);
});

test('sp2 ve sp yerleşimi: eten 120°, etin 180°', () => {
  let m = B.addAtom(B.empty(), -1, 'C').model;
  m = B.addAtom(m, 0, 'C', { order: 2 }).model;
  near(B.distance(m, 0, 1), 2 * 0.76 - 0.13, 1e-6, 'C=C');
  m = B.addHydrogens(m);
  assert.equal(B.formula(m), 'C2H4');
  const h0 = B.neighbors(m, 0).filter((k) => m.atoms[k].el === 'H');
  assert.equal(h0.length, 2);
  near(B.angle(m, h0[0], 0, h0[1]), 120, 0.5, 'H–C–H');
  near(B.angle(m, h0[0], 0, 1), 120, 0.5, 'H–C=C');
  // düzlemsellik: H–C=C–H dihedralleri 0 ya da 180
  const h1 = B.neighbors(m, 1).filter((k) => m.atoms[k].el === 'H');
  const d = Math.abs(B.dihedral(m, h0[0], 0, 1, h1[0]));
  assert.ok(d < 1 || Math.abs(d - 180) < 1, `dihedral ${d}`);

  let y = B.addAtom(B.empty(), -1, 'C').model;
  y = B.addAtom(y, 0, 'C', { order: 3 }).model;
  y = B.addHydrogens(y);
  assert.equal(B.formula(y), 'C2H2');
  const hy = B.neighbors(y, 0).find((k) => y.atoms[k].el === 'H');
  near(B.angle(y, hy, 0, 1), 180, 0.5, 'H–C≡C');
});

test('yük değerliği ayarlar: NH4+ dört, OH- bir H; hipervalent S', () => {
  let n = B.addAtom(B.empty(), -1, 'N', { charge: 1 }).model;
  n = B.addHydrogens(n);
  assert.equal(B.formula(n), 'H4N');
  assert.equal(B.netCharge(n), 1);
  let o = B.addAtom(B.empty(), -1, 'O', { charge: -1 }).model;
  o = B.addHydrogens(o);
  assert.equal(countEl(o, 'H'), 1);
  // SO2: iki ikili bağlı S → hidrojen eklenmez
  let s = B.addAtom(B.empty(), -1, 'S').model;
  s = B.addAtom(s, 0, 'O', { order: 2 }).model;
  s = B.addAtom(s, 0, 'O', { order: 2 }).model;
  assert.equal(B.implicitH(s, 0), 0);
});

test('H sil ve geri ekle aynı formülü verir; deleteAtoms bağları yeniden numaralar', () => {
  const m = methane();
  const bare = B.removeHydrogens(m);
  assert.equal(bare.atoms.length, 1);
  assert.equal(bare.bonds.length, 0);
  assert.equal(B.formula(B.addHydrogens(bare)), 'CH4');
  const d = B.deleteAtoms(m, [1]);
  assert.equal(d.atoms.length, 4);
  assert.equal(d.bonds.length, 3);
  for (const b of d.bonds) assert.ok(b.a < 4 && b.b < 4);
  // girdi değişmez
  assert.equal(m.atoms.length, 5);
});

/** Bütan: C0–C1–C2–C3 + H */
function butane() {
  let m = B.addAtom(B.empty('bütan'), -1, 'C').model;
  m = B.addAtom(m, 0, 'C').model;
  m = B.addAtom(m, 1, 'C').model;
  m = B.addAtom(m, 2, 'C').model;
  return B.addHydrogens(m);
}

test('iç koordinatlar: uzunluk, açı ve dihedral değişir; diğerleri korunur', () => {
  const m = butane();
  assert.equal(B.formula(m), 'C4H10');
  const d0 = B.distance(m, 0, 1);
  const a0 = B.angle(m, 0, 1, 2);
  // C1–C2 uzunluğu 1,60
  const m1 = B.setDistance(m, 1, 2, 1.6);
  near(B.distance(m1, 1, 2), 1.6, 1e-9);
  near(B.distance(m1, 0, 1), d0, 1e-9, 'C0–C1 korunur');
  near(B.distance(m1, 2, 3), B.distance(m, 2, 3), 1e-9, 'C2–C3 korunur');
  // açı
  const m2 = B.setAngle(m, 0, 1, 2, 120);
  near(B.angle(m2, 0, 1, 2), 120, 1e-6);
  near(B.distance(m2, 1, 2), B.distance(m, 1, 2), 1e-9);
  near(B.angle(m2, 1, 2, 3), B.angle(m, 1, 2, 3), 1e-6, 'öteki açı korunur');
  // dihedral: anti (180) ve gauş (60)
  for (const phi of [180, 60, -60]) {
    const m3 = B.setDihedral(m, 0, 1, 2, 3, phi);
    near(B.dihedral(m3, 0, 1, 2, 3), phi, 1e-6, 'dihedral');
    near(B.angle(m3, 0, 1, 2), a0, 1e-6);
    near(B.distance(m3, 2, 3), B.distance(m, 2, 3), 1e-9);
    // C–H bağları taşınan tarafta da korunur
    for (const b of m.bonds) near(B.distance(m3, b.a, b.b), B.distance(m, b.a, b.b), 1e-9, 'bağ');
  }
});

test("halkada taraf ayrılamaz: side null, yalnız atom (ve hidrojenleri) hareket eder", () => {
  // siklopropan iskeleti
  let m = B.empty();
  m.atoms.push({ el: 'C', x: 0, y: 0, z: 0, charge: 0 }, { el: 'C', x: 1.5, y: 0, z: 0, charge: 0 }, { el: 'C', x: 0.75, y: 1.3, z: 0, charge: 0 });
  m.bonds.push({ a: 0, b: 1, o: 1 }, { a: 1, b: 2, o: 1 }, { a: 2, b: 0, o: 1 });
  assert.equal(B.side(m, 0, 1), null);
  const m2 = B.setDistance(m, 0, 1, 1.6);
  near(B.distance(m2, 0, 1), 1.6, 1e-9);
  assert.deepEqual([m2.atoms[2].x, m2.atoms[2].y], [0.75, 1.3]);
});

test('ayna görüntüsü kiralliği tersine çevirir (işaretli hacim)', () => {
  let m = B.addAtom(B.empty(), -1, 'C').model;
  for (const el of ['F', 'Cl', 'Br']) m = B.addAtom(m, 0, el).model;
  m = B.addHydrogens(m);
  const vol = (x) => {
    const p = [1, 2, 3].map((k) => [x.atoms[k].x - x.atoms[0].x, x.atoms[k].y - x.atoms[0].y, x.atoms[k].z - x.atoms[0].z]);
    return p[0][0] * (p[1][1] * p[2][2] - p[1][2] * p[2][1]) - p[0][1] * (p[1][0] * p[2][2] - p[1][2] * p[2][0]) + p[0][2] * (p[1][0] * p[2][1] - p[1][1] * p[2][0]);
  };
  const v = vol(m), w = vol(B.mirror(m));
  assert.ok(Math.abs(v) > 0.1);
  near(w, -v, 1e-9);
});

test('parça bağlama: benzen + metil → toluen, değerlik tam, çakışma yok', () => {
  // düzlemsel benzen
  let m = B.empty('benzen');
  for (let k = 0; k < 6; k++) {
    const t = (k * Math.PI) / 3;
    m.atoms.push({ el: 'C', x: 1.39 * Math.cos(t), y: 1.39 * Math.sin(t), z: 0, charge: 0 });
  }
  for (let k = 0; k < 6; k++) m.bonds.push({ a: k, b: (k + 1) % 6, o: k % 2 ? 1 : 2 });
  m = B.addHydrogens(m);
  assert.equal(B.formula(m), 'C6H6');
  // metil parçası: C ve dört H, bağlanan = C, ayrılan = H0
  const ch4 = methane();
  const frag = { atoms: ch4.atoms.map((a) => [a.el, a.x, a.y, a.z]), bonds: ch4.bonds.map((b) => [b.a, b.b, b.o]), anchor: 0, leaving: 1 };
  const { model: tol, added } = B.attachFragment(m, 0, frag);
  assert.equal(B.formula(tol), 'C7H8');
  assert.equal(added.length, 4);
  assert.deepEqual(B.valenceIssues(tol), []);
  const me = added[0];
  assert.equal(tol.atoms[me].el, 'C');
  near(B.distance(tol, 0, me), 1.52, 0.03, 'Car–CH3');
  // halka düzleminde ve ters yönde
  near(tol.atoms[me].z, 0, 1e-6);
  near(B.angle(tol, 1, 0, me), 120, 1, 'C–C–CH3');
  // en kısa ağır olmayan atom çifti
  let mn = Infinity;
  for (let i = 0; i < tol.atoms.length; i++) for (let j = i + 1; j < tol.atoms.length; j++) {
    if (B.bondIndex(tol, i, j) >= 0) continue;
    mn = Math.min(mn, B.distance(tol, i, j));
  }
  assert.ok(mn > 1.0, `çakışma ${mn}`);
  // H'ye tıklayınca da aynı sonuç
  const h = B.neighbors(m, 3).find((k) => m.atoms[k].el === 'H');
  assert.equal(B.formula(B.attachFragment(m, h, frag).model), 'C7H8');
});

test('mol dosyası gidiş-dönüşü (V2000 yükler dahil) ve V3000 okuma', () => {
  let m = B.addAtom(B.empty('amonyum'), -1, 'N', { charge: 1 }).model;
  m = B.addHydrogens(m);
  const mb = B.toMolblock(m);
  assert.match(mb, /M {2}CHG {2}1 {3}1 {3}1/);
  const r = B.fromMolblock(mb);
  assert.equal(r.atoms.length, 5);
  assert.equal(r.bonds.length, 4);
  assert.equal(r.atoms[0].charge, 1);
  for (let i = 0; i < 5; i++) near(r.atoms[i].x, m.atoms[i].x, 1e-4);
  const v3 = ['x', '', '', '  0  0  0     0  0            999 V3000', 'M  V30 BEGIN CTAB', 'M  V30 COUNTS 2 1 0 0 0', 'M  V30 BEGIN ATOM',
    'M  V30 1 O 0 0 0 0 CHG=-1', 'M  V30 2 H 0.96 0 0 0', 'M  V30 END ATOM', 'M  V30 BEGIN BOND', 'M  V30 1 1 1 2', 'M  V30 END BOND', 'M  V30 END CTAB', 'M  END'].join('\n');
  const o = B.fromMolblock(v3);
  assert.equal(o.atoms[0].charge, -1);
  assert.deepEqual(o.bonds, [{ a: 0, b: 1, o: 1 }]);
  // xyz → bağlar
  const w = B.fromAtoms([['O', 0, 0, 0.1173], ['H', 0, 0.7572, -0.4692], ['H', 0, -0.7572, -0.4692]]);
  assert.equal(w.bonds.length, 2);
});

test('açık çözücü: tohumla aynı, çakışma yok, istenen sayı yerleşir', () => {
  const solute = butane();
  const water = { atoms: [['O', 0, 0, 0.1173], ['H', 0, 0.7572, -0.4692], ['H', 0, -0.7572, -0.4692]], bonds: [[0, 1, 1], [0, 2, 1]] };
  const a = B.solvate(solute, water, 20, { seed: 11 });
  const b = B.solvate(solute, water, 20, { seed: 11 });
  assert.equal(a.placed, 20);
  assert.equal(a.model.atoms.length, solute.atoms.length + 60);
  assert.deepEqual(a.model.atoms, b.model.atoms);
  // farklı moleküllerin ağır atomları arası ≥ 2,6 Å
  const mol = (i) => (i < solute.atoms.length ? -1 : Math.floor((i - solute.atoms.length) / 3));
  let mn = Infinity;
  const at = a.model.atoms;
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
    if (mol(i) === mol(j) && mol(i) >= 0) continue;
    if (mol(i) < 0 && mol(j) < 0) continue;
    if (at[i].el === 'H' || at[j].el === 'H') continue;
    mn = Math.min(mn, Math.hypot(at[i].x - at[j].x, at[i].y - at[j].y, at[i].z - at[j].z));
  }
  assert.ok(mn >= 2.6 - 1e-9, `en yakın ${mn}`);
});

test('geri al / yinele yığını', () => {
  const h = B.history(B.empty());
  const m1 = h.push(B.addAtom(h.current, -1, 'C').model);
  h.push(B.addHydrogens(m1));
  assert.equal(h.current.atoms.length, 5);
  assert.equal(h.undo().atoms.length, 1);
  assert.equal(h.undo().atoms.length, 0);
  assert.equal(h.undo(), null);
  assert.equal(h.redo().atoms.length, 1);
  h.push(B.addAtom(h.current, 0, 'O').model);
  assert.equal(h.canRedo, false);
});

test('parça kütüphanesi: her parça benzene bağlanır, değerlik tam ve çakışmasız', () => {
  const FR = require('../../js/data/fragments.js');
  let benz = B.empty();
  for (let k = 0; k < 6; k++) {
    const t = (k * Math.PI) / 3;
    benz.atoms.push({ el: 'C', x: 1.39 * Math.cos(t), y: 1.39 * Math.sin(t), z: 0, charge: 0 });
  }
  for (let k = 0; k < 6; k++) benz.bonds.push({ a: k, b: (k + 1) % 6, o: k % 2 ? 1 : 2 });
  benz = B.addHydrogens(benz);
  let n = 0;
  for (const g of FR) for (const f of g.items) {
    n++;
    assert.equal(f.atoms[f.leaving][0], 'H', `${f.id} leaving H`);
    assert.ok(f.bonds.some(([a, b]) => (a === f.anchor && b === f.leaving) || (b === f.anchor && a === f.leaving)), `${f.id} anchor`);
    // parça kendi başına değerlik açısından tam (yükler dahil)
    const solo = B.addMolecule(B.empty(), f).model;
    const bad = B.valenceIssues(solo);
    assert.deepEqual(bad, [], `${f.id} değerlik`);
    if (g.id === 'solv') continue;
    const { model, added } = B.attachFragment(benz, 0, f);
    assert.equal(model.atoms.length, benz.atoms.length + f.atoms.length - 2, f.id);
    let mn = Infinity;
    for (const i of added) for (let j = 0; j < benz.atoms.length - 1; j++) {
      if (B.bondIndex(model, i, j) >= 0) continue;
      mn = Math.min(mn, B.distance(model, i, j));
    }
    assert.ok(mn > 0.9, `${f.id} çakışma ${mn.toFixed(2)}`);
  }
  assert.ok(n >= 120, `parça sayısı ${n}`);
});

test('fixHydrogens: bağ derecesi artınca fazla H gider (etan → eten), dizin eşlemi doğru', () => {
  let m = B.addAtom(B.empty(), -1, 'C').model;
  m = B.addAtom(m, 0, 'C').model;
  m = B.addHydrogens(m);
  assert.equal(B.formula(m), 'C2H6');
  const { model, map } = B.fixHydrogens(B.setBondOrder(m, 0, 1, 2), [0, 1]);
  assert.equal(B.formula(model), 'C2H4');
  assert.equal(map.get(0), 0);
  assert.equal(map.get(1), 1);
  assert.deepEqual(B.valenceIssues(model), []);
  near(B.angle(model, B.neighbors(model, 0).find((k) => model.atoms[k].el === 'H'), 0, 1), 120, 0.5);
});

test('grow: komşu, parça, element, uzaklık, tersi, kalıntı', () => {
  // İki metan: 0–4 ve 5–9, ikincisi x yönünde 6 Å ötede
  const a = methane();
  const m = { title: '', atoms: [...a.atoms, ...a.atoms.map((x) => ({ ...x, x: x.x + 6 }))], bonds: [...a.bonds, ...a.bonds.map((b) => ({ ...b, a: b.a + 5, b: b.b + 5 }))] };
  const h = 1;
  assert.deepEqual(B.grow(m, [h], 'bonds'), [0, 1]);
  assert.deepEqual(B.grow(m, [0], 'bonds'), [0, 1, 2, 3, 4]);
  assert.deepEqual(B.grow(m, [h], 'fragment'), [0, 1, 2, 3, 4]);
  assert.deepEqual(B.grow(m, [0], 'element'), [0, 5]);
  assert.deepEqual(B.grow(m, [0, 5], 'invert'), [1, 2, 3, 4, 6, 7, 8, 9]);
  assert.equal(B.grow(m, [], 'all').length, 10);
  assert.deepEqual(B.grow(m, [9, 0, 3], 'heavy'), [0]);
  assert.deepEqual(B.grow(m, [0], 'near', { dist: 0.5 }), [0]);
  assert.deepEqual(B.grow(m, [0], 'near', { dist: 1.2 }), [0, 1, 2, 3, 4]);
  assert.equal(B.grow(m, [0], 'near', { dist: 7.2 }).length, 10);
  // hücre listesi doğrudan aramayla aynı sonucu verir (eksi koordinatlar dahil)
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const cloud = { atoms: Array.from({ length: 400 }, () => ({ el: 'C', x: 24 * rnd() - 12, y: 24 * rnd() - 12, z: 24 * rnd() - 12 })), bonds: [] };
  const from = [3, 77, 250];
  const direct = cloud.atoms.map((p, i) => (from.some((k) => Math.hypot(p.x - cloud.atoms[k].x, p.y - cloud.atoms[k].y, p.z - cloud.atoms[k].z) <= 4.5) ? i : -1)).filter((i) => i >= 0);
  assert.deepEqual(B.grow(cloud, from, 'near', { dist: 4.5 }), direct);
  // kalıntılar: yakınlık bütün kalıntıyı alır
  const r = { ...m, atoms: m.atoms.map((x, i) => ({ ...x, res: i < 5 ? 'A|1' : 'A|2' })) };
  assert.deepEqual(B.grow(r, [7], 'residue'), [5, 6, 7, 8, 9]);
  assert.deepEqual(B.grow(r, [0], 'near', { dist: 5.9, whole: true }).length, 10);
});

test('inBox ve rangeText', () => {
  const pts = [{ x: 10, y: 10 }, null, { x: 20, y: 30 }, { x: 31, y: 10 }];
  assert.deepEqual(B.inBox(pts, { x0: 25, y0: 35, x1: 5, y1: 5 }), [0, 2]);
  assert.deepEqual(B.inBox(pts, { x0: 0, y0: 0, x1: 5, y1: 5 }), []);
  assert.equal(B.rangeText([]), '');
  assert.equal(B.rangeText([8, 0, 1, 2, 3, 5, 6]), '1-4, 6, 7, 9');
  assert.equal(B.rangeText([4, 4]), '5');
});

test('inRing: siklopropan bağı halkada, C–H değil', () => {
  let m = { title: '', atoms: [[0, 0], [1.5, 0], [0.75, 1.3]].map(([x, y]) => ({ el: 'C', x, y, z: 0, charge: 0 })), bonds: [{ a: 0, b: 1, o: 1 }, { a: 1, b: 2, o: 1 }, { a: 0, b: 2, o: 1 }] };
  m = B.addHydrogens(m);
  assert.equal(B.inRing(m, 0, 1), true);
  assert.equal(B.inRing(m, 0, B.neighbors(m, 0).find((i) => m.atoms[i].el === 'H')), false);
});
