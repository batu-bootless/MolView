'use strict';
// js/solvent-box.js: çözücü tablosu, molekül sayısı, kutu ölçüsü, doldurma, iyonlar
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const B = require('../../js/solvent-box.js');

const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: ${got} ≈ ${want} (±${tol}) değil`);
const SU = [['O', 0, 0, 0], ['H', 0.9572, 0, 0], ['H', -0.2399, 0.9267, 0]];
const KLF = [['C', 0, 0, 0], ['H', 0, 0, 1.1], ['Cl', 1.68, 0, -0.39], ['Cl', -0.84, 1.45, -0.39], ['Cl', -0.84, -1.45, -0.39]];
const minDistance = (atoms, box, perMol) => {
  const img = (d, L) => d - L * Math.round(d / L);
  let min = Infinity;
  for (let i = 0; i < atoms.length; i++) {
    for (let j = i + 1; j < atoms.length; j++) {
      if (perMol && Math.floor(i / perMol) === Math.floor(j / perMol)) continue;    // aynı molekül
      const a = atoms[i]; const b = atoms[j];
      const d = Math.hypot(img(a.x - b.x, box[0]), img(a.y - b.y, box[1]), img(a.z - b.z, box[2]));
      if (d < min) min = d;
    }
  }
  return min;
};

describe('Çözücü tablosu', () => {
  it('her çözücüde SMILES, yoğunluk ve kütle vardır', () => {
    for (const s of B.SOLVENTS) {
      assert.ok(s.smiles && s.smiles.length, s.key);
      assert.ok(s.density > 0.5 && s.density < 2.0, `${s.key}: yoğunluk ${s.density}`);
      assert.ok(s.mass > 15 && s.mass < 250, `${s.key}: kütle ${s.mass}`);
    }
  });
  it('anahtarlar benzersizdir', () => {
    const k = B.SOLVENTS.map((s) => s.key);
    assert.equal(new Set(k).size, k.length);
  });
  it('ad ya da anahtarla bulunur', () => {
    assert.equal(B.solvent('su').key, 'su');
    assert.equal(B.solvent('Su').key, 'su');
    assert.equal(B.solvent('yok'), null);
  });
  it('iyon listesinde yük ve element vardır', () => {
    for (const i of B.IONS) {
      assert.ok(i.el && Number.isInteger(i.charge) && i.charge !== 0, i.key);
    }
  });
});

describe('Molekül sayısı', () => {
  it('suyun sayısı yoğunluktan gelir: 25³ Åte ~521', () => {
    assert.equal(B.count({ density: 0.997, mass: 18.015, volume: 25 ** 3 }), 521);
  });
  it('1 g/cm³ 0,6022 Da/Å³ demektir', () => {
    near(B.count({ density: 1, mass: 1, volume: 1000 }), 602, 1, 'sayı');
  });
  it('geçersiz değer hata verir', () => {
    assert.throws(() => B.count({ density: 0, mass: 18, volume: 1000 }), /pozitif/);
    assert.throws(() => B.count({ density: 1, mass: 18, volume: -1 }), /pozitif/);
  });
});

describe('Kutu ölçüsü', () => {
  it('çözünen yoksa kutu iki kat kenar payıdır', () => {
    assert.deepEqual(B.boxFor([], { padding: 9 }), [18, 18, 18]);
  });
  it('kutu çözünenin boyunu ve payı kapsar', () => {
    const box = B.boxFor([['C', 0, 0, 0], ['C', 5, 0, 0]], { padding: 10, cubic: false });
    near(box[0], 5 + 2 * 1.70 + 20, 0.01, 'x kenarı');
    near(box[1], 2 * 1.70 + 20, 0.01, 'y kenarı');
  });
  it('küp istenirse en uzun kenar kullanılır', () => {
    const box = B.boxFor([['C', 0, 0, 0], ['C', 5, 0, 0]], { padding: 6 });
    assert.equal(box[0], box[1]);
    assert.equal(box[1], box[2]);
    near(box[0], 5 + 2 * 1.70 + 12, 0.01, 'kenar');
  });
});

describe('Doldurma', () => {
  it('hedef yoğunluğa ulaşır ve çakışma olmaz', () => {
    const b = B.fill({ solventMol: SU, box: [25, 25, 25], density: 0.997, mass: 18.015, seed: 3 });
    assert.equal(b.solvent, b.target);
    near(b.density, 0.997, 0.01, 'yoğunluk');
    assert.equal(b.atoms.length, 3 * b.solvent);
    assert.ok(minDistance(b.atoms, b.box, 3) > 1.3, `en küçük uzaklık ${minDistance(b.atoms, b.box, 3)}`);
  });
  it('büyük çözücüde de hedefe ulaşır', () => {
    const b = B.fill({ solventMol: KLF, box: [26, 26, 26], density: 1.489, mass: 119.378, seed: 4 });
    assert.equal(b.solvent, b.target);
    near(b.density, 1.489, 0.02, 'yoğunluk');
  });
  it('aynı tohum aynı kutuyu verir', () => {
    const a = B.fill({ solventMol: SU, box: [18, 18, 18], density: 0.9, mass: 18.015, seed: 9 });
    const c = B.fill({ solventMol: SU, box: [18, 18, 18], density: 0.9, mass: 18.015, seed: 9 });
    const d = B.fill({ solventMol: SU, box: [18, 18, 18], density: 0.9, mass: 18.015, seed: 10 });
    assert.deepEqual(a.atoms.map((x) => [x.el, x.x.toFixed(4)]), c.atoms.map((x) => [x.el, x.x.toFixed(4)]));
    assert.notDeepEqual(a.atoms.map((x) => x.x.toFixed(4)), d.atoms.map((x) => x.x.toFixed(4)));
  });
  it('çözünen kutunun ortasına konur', () => {
    const solute = [['C', 3, 3, 3], ['O', 4.2, 3, 3]];
    const b = B.fill({ solute, solventMol: SU, box: [20, 20, 20], target: 20, mass: 18.015, seed: 2 });
    const mid = b.atoms.slice(0, 2);
    near((mid[0].x + mid[1].x) / 2, 10, 1e-6, 'çözünenin orta noktası');
    near(mid[0].y, 10, 1e-6, 'y');
    assert.equal(mid[0].part, 'çözünen');
  });
  it('çözücü, çözünenle çakışmaz', () => {
    const solute = [['C', 0, 0, 0], ['C', 1.5, 0, 0], ['O', 2.1, 1.2, 0]];
    const b = B.fill({ solute, solventMol: SU, padding: 8, density: 0.997, mass: 18.015, seed: 5 });
    const sol = b.atoms.filter((a) => a.part === 'çözünen');
    const rest = b.atoms.filter((a) => a.part !== 'çözünen');
    let min = Infinity;
    for (const a of sol) for (const c of rest) min = Math.min(min, Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z));
    assert.ok(min > 1.3, `çözünen–çözücü en küçük uzaklık ${min}`);
  });
  it('hedef sayı doğrudan verilebilir', () => {
    const b = B.fill({ solventMol: SU, box: [22, 22, 22], target: 40, mass: 18.015, seed: 1 });
    assert.equal(b.solvent, 40);
    assert.equal(b.target, 40);
  });
  it('iyonlar yerleştirilir ve işaretlenir', () => {
    const b = B.fill({ solventMol: SU, box: [20, 20, 20], target: 60, mass: 18.015, ions: [{ el: 'Na', charge: 1, n: 2 }, { el: 'Cl', charge: -1, n: 2 }], seed: 6 });
    const ions = b.atoms.filter((a) => a.part === 'iyon');
    assert.equal(ions.length, 4);
    assert.equal(b.ions, 4);
    assert.deepEqual(ions.map((i) => i.el).sort(), ['Cl', 'Cl', 'Na', 'Na']);
  });
  it('geometrisiz çağrı hata verir', () => {
    assert.throws(() => B.fill({ solventMol: [], box: [20, 20, 20], target: 1 }), /geometri/);
    assert.throws(() => B.fill({ solventMol: SU, box: [0.5, 20, 20], target: 1 }), /ölçü/);
  });
  it('çok büyük kutu engellenir', () => {
    assert.throws(() => B.fill({ solventMol: SU, box: [120, 120, 120], density: 0.997, mass: 18.015 }), /en çok/);
  });
});

describe('İyon hesabı', () => {
  it('eksi yüklü çözünene katyon, artı yüklüye anyon eklenir', () => {
    assert.deepEqual(B.neutralize(-1), [{ el: 'Na', charge: 1, n: 1 }]);
    assert.deepEqual(B.neutralize(2), [{ el: 'Cl', charge: -1, n: 2 }]);
    assert.deepEqual(B.neutralize(0), []);
  });
  it('iki değerlikli karşı iyonda sayı yuvarlanır', () => {
    assert.deepEqual(B.neutralize(-3, { cation: 'Ca2+' }), [{ el: 'Ca', charge: 2, n: 2 }]);
  });
  it('derişimden iyon sayısı: 0,15 M ve 30³ Å', () => {
    assert.equal(B.ionCount(0.15, 27000), 2);
    assert.equal(B.ionCount(0, 1000), 0);
  });
});

describe('Dışa aktarma', () => {
  it('XYZ metni atom sayısı ve hücreyle başlar', () => {
    const b = B.fill({ solventMol: SU, box: [20, 20, 20], target: 10, mass: 18.015, seed: 1 });
    const lines = B.toXyz(b).trim().split('\n');
    assert.equal(Number(lines[0]), b.atoms.length);
    assert.match(lines[1], /Lattice="20\.0000 0 0 0 20\.0000 0 0 0 20\.0000"/);
    assert.equal(lines.length, b.atoms.length + 2);
    assert.match(lines[2], /^[A-Z][a-z]? +-?\d/);
  });
});
