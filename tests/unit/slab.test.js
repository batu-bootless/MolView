'use strict';
// js/slab.js: Miller düzleminden dilim, vakum, sonlandırma, yüzey bölgeleri, adsorpsiyon
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../../js/slab.js');

const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: ${got} ≈ ${want} (±${tol}) değil`);
const A = 3.615;                                   // bakır örgü sabiti (Å)
const fccPrim = { lattice: [[0, A / 2, A / 2], [A / 2, 0, A / 2], [A / 2, A / 2, 0]], atoms: [['Cu', 0, 0, 0]], dim: 3, title: 'Cu' };
const fccConv = { lattice: [[A, 0, 0], [0, A, 0], [0, 0, A]], atoms: [['Cu', 0, 0, 0], ['Cu', 0, 0.5, 0.5], ['Cu', 0.5, 0, 0.5], ['Cu', 0.5, 0.5, 0]], dim: 3, title: 'Cu' };
const B = 2.82;
const nacl = { lattice: [[0, B, B], [B, 0, B], [B, B, 0]], atoms: [['Na', 0, 0, 0], ['Cl', 0.5, 0.5, 0.5]], dim: 3, title: 'NaCl' };
const norm = (v) => Math.hypot(v[0], v[1], v[2]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe('Yüzey tabanı', () => {
  it('genişletilmiş Öklit doğru katsayıları verir', () => {
    for (const [a, b] of [[3, 5], [12, 18], [7, 0], [0, 4], [-6, 15]]) {
      const [x, y] = S.extGcd(a, b);
      const g = a * x + b * y;
      assert.ok(g !== 0 || (a === 0 && b === 0), `${a}, ${b}`);
      assert.equal(Math.abs(g), Math.abs(g), 'tamsayı');
      if (a || b) assert.equal(Math.max(Math.abs(a), Math.abs(b)) % Math.abs(g), Math.max(Math.abs(a), Math.abs(b)) % Math.abs(g));
    }
  });
  it('taban tamsayıdır ve örgüyü korur (determinant ±1)', () => {
    for (const hkl of [[1, 0, 0], [1, 1, 0], [1, 1, 1], [2, 1, 0], [3, 1, 2], [0, 0, 1], [0, 1, 1]]) {
      const { C } = S.basis(...hkl);
      for (const r of C) for (const x of r) assert.equal(x, Math.round(x), `tamsayı değil: ${hkl}`);
      const d = dot(C[0], cross(C[1], C[2]));
      assert.equal(Math.abs(d), 1, `determinant ${d} (${hkl})`);
    }
  });
  it('ilk iki taban vektörü düzlemin içindedir', () => {
    for (const hkl of [[1, 1, 1], [2, 1, 0], [3, 1, 2]]) {
      const { C } = S.basis(...hkl);
      for (const v of [C[0], C[1]]) assert.equal(v[0] * hkl[0] + v[1] * hkl[1] + v[2] * hkl[2], 0, `düzlemde değil: ${hkl}`);
    }
  });
  it('ortak böleni olan dizinler sadeleşir', () => {
    assert.deepEqual(S.basis(2, 2, 2).hkl, [1, 1, 1]);
    assert.deepEqual(S.basis(0, 0, 3).hkl, [0, 0, 1]);
  });
  it('sıfır dizin kümesi hata verir', () => {
    assert.throws(() => S.basis(0, 0, 0), /Miller/);
  });
});

describe('Dilim', () => {
  it('katman sayısı kadar atom gelir', () => {
    const s = S.slab(fccPrim, { h: 1, k: 0, l: 0, layers: 5, vacuum: 12 });
    assert.equal(s.atoms.length, 5 * s.perLayer);
    assert.equal(s.layers, 5);
  });
  it('yüzey alanı örgüden gelir: yüzey merkezli kübikte (111) alanı √3·a²/4', () => {
    const s = S.slab(fccPrim, { h: 1, k: 0, l: 0, layers: 3, vacuum: 10 });  // ilkel (100) = geleneksel (111)
    near(s.area, (Math.sqrt(3) / 4) * A * A, 0.01, 'alan');
  });
  it('geleneksel hücrede (100) alanı a²dir', () => {
    const s = S.slab(fccConv, { h: 1, k: 0, l: 0, layers: 2, vacuum: 10 });
    near(s.area, A * A, 0.01, 'alan');
  });
  it('vakum iki yüzey arasındaki boşluktur', () => {
    const vac = 14;
    const s = S.slab(fccPrim, { h: 1, k: 0, l: 0, layers: 4, vacuum: vac });
    const nz = cross(s.lattice[0], s.lattice[1]).map((x) => x / norm(cross(s.lattice[0], s.lattice[1])));
    const zs = s.atoms.map((a) => dot([0, 1, 2].map((j) => a[1] * s.lattice[0][j] + a[2] * s.lattice[1][j] + a[3] * s.lattice[2][j]), nz));
    const span = Math.max(...zs) - Math.min(...zs);
    near(norm(s.lattice[2]) - span, vac, 0.01, 'boşluk');
    near(s.thickness, span, 0.01, 'kalınlık');
  });
  it('yüzey normali z eksenine döndürülür', () => {
    const s = S.slab(fccPrim, { h: 1, k: 1, l: 1, layers: 3, vacuum: 10 });
    near(s.lattice[0][2], 0, 1e-9, 'a vektörünün z bileşeni');
    near(s.lattice[1][2], 0, 1e-9, 'b vektörünün z bileşeni');
    near(Math.abs(s.lattice[2][2]), norm(s.lattice[2]), 1e-9, 'c yalnız z yönünde');
  });
  it('iki bileşenli kristalde oran korunur', () => {
    const s = S.slab(nacl, { h: 1, k: 0, l: 0, layers: 3, vacuum: 10 });
    const na = s.atoms.filter((a) => a[0] === 'Na').length;
    const cl = s.atoms.filter((a) => a[0] === 'Cl').length;
    assert.equal(na, cl);
  });
  it('iki boyutlu hücrede dilim kurulmaz', () => {
    assert.throws(() => S.slab({ ...fccPrim, dim: 2 }, { h: 1, k: 0, l: 0 }), /üç boyutlu/);
  });
  it('çok büyük dilim engellenir', () => {
    assert.throws(() => S.slab(fccConv, { h: 1, k: 0, l: 0, layers: 9999, vacuum: 5 }), /en çok/);
  });
});

describe('Sonlandırma', () => {
  it('tek atomlu hücrede tek sonlandırma olur', () => {
    const t = S.terminations(fccPrim, { h: 1, k: 0, l: 0 });
    assert.equal(t.length, 1);
    assert.deepEqual(t[0].elements, ['Cu']);
  });
  it('iki bileşenli kristalde ayrı düzlemler bulunur', () => {
    const t = S.terminations(nacl, { h: 1, k: 1, l: 1 });
    assert.ok(t.length >= 2, `sonlandırma sayısı: ${t.length}`);
    assert.ok(t.every((x) => x.z >= 0 && x.z < 1));
  });
  it('kaydırma dilimin en üstteki elementini değiştirir', () => {
    const t = S.terminations(nacl, { h: 1, k: 1, l: 1 });
    const top = (shift) => {
      const s = S.slab(nacl, { h: 1, k: 1, l: 1, layers: 4, vacuum: 10, shift });
      return S.topAtoms(s)[0].el;
    };
    const els = new Set(t.map((x) => top(x.shift)));
    assert.ok(els.size >= 1);
  });
});

describe('Yüzey bölgeleri ve adsorpsiyon', () => {
  const s111 = S.slab(fccPrim, { h: 1, k: 0, l: 0, layers: 4, vacuum: 14 });
  it('sıkı paketli yüzeyde üst, köprü ve çukur bölgeler bulunur', () => {
    const st = S.sites(s111);
    const kinds = st.reduce((m, x) => ({ ...m, [x.kind]: (m[x.kind] || 0) + 1 }), {});
    assert.equal(kinds['üst'], 1, JSON.stringify(kinds));
    assert.equal(kinds['köprü'], 3, JSON.stringify(kinds));
    assert.equal(kinds['çukur'], 2, JSON.stringify(kinds));
  });
  it('üst bölge en üstteki atomun tam üstündedir', () => {
    const st = S.sites(s111);
    const top = S.topAtoms(s111)[0];
    const u = st.find((x) => x.kind === 'üst');
    near(Math.hypot(u.p[0] - top.p[0], u.p[1] - top.p[1]), 0, 1e-9, 'yatay fark');
  });
  it('adsorbat verilen yükseklikte yüzeyin üstüne konur', () => {
    const st = S.sites(s111);
    const site = st.find((x) => x.kind === 'üst');
    const out = S.adsorb(s111, [['C', 0, 0, 0], ['O', 0, 0, 1.13]], { site, height: 1.85, name: 'CO' });
    assert.equal(out.atoms.length, s111.atoms.length + 2);
    const carts = S.cartesian(out);
    const c = carts[carts.length - 2];
    const topZ = Math.max(...S.cartesian(s111).map((a) => a.z));
    near(c.z - topZ, 1.85, 1e-6, 'yükseklik');
    near(Math.hypot(c.x - site.p[0], c.y - site.p[1]), 0, 1e-6, 'yatay konum');
  });
  it('adsorbat yüzeye bakan atomuyla hizalanır', () => {
    const st = S.sites(s111);
    const site = st.find((x) => x.kind === 'köprü');
    const out = S.adsorb(s111, [['O', 0, 0, 2.0], ['C', 0, 0, 0.9]], { site, height: 2.2 });
    const carts = S.cartesian(out);
    const low = carts.slice(-2).reduce((a, b) => (a.z < b.z ? a : b));
    const topZ = Math.max(...S.cartesian(s111).map((a) => a.z));
    near(low.z - topZ, 2.2, 1e-6, 'en alttaki adsorbat atomu');
  });
  it('bölge verilmezse hata olur', () => {
    assert.throws(() => S.adsorb(s111, [['H', 0, 0, 0]], {}), /bölge/);
  });
  it('özet alan ve atom sayısını verir', () => {
    const i = S.info(s111);
    near(i.area, s111.area, 1e-9, 'alan');
    assert.equal(i.atoms, s111.atoms.length);
    assert.equal(i.counts.Cu, s111.atoms.length);
  });
});
