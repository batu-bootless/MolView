'use strict';
/*
 * js/thermo.js: özdeğer çözümü, .npy okuyucu, harmonik çözümleme, IR yoğunlukları ve termokimya.
 * Beklenen değerler tests/fixtures/qm/thermo_fixture.json'dadır (tools/build_thermo_fixture.py; gerçek
 * HF/STO-3G ve GFN2 hesapları, Python props/vib.py + props/thermo.py ile). Sürücü testi Python
 * kodunu aynı dosyayla sınar; böylece JS = Python.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('../../js/data/isotopes.js');
const T = require('../../js/thermo.js');

const FIX = path.join(__dirname, '..', 'fixtures', 'qm');
const fixture = JSON.parse(fs.readFileSync(path.join(FIX, 'thermo_fixture.json'), 'utf8'));

function close(a, b, rel, abs, msg) {
  if (b == null || a == null) {
    assert.equal(a == null || a === Infinity, b == null, msg);
    return;
  }
  const tol = Math.max(abs, rel * Math.abs(b));
  assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} ≠ ${b} (fark ${Math.abs(a - b)}, sınır ${tol})`);
}

/** Frekansları dejenere gruplara ayır (fark < 1e-3 cm⁻¹). */
function groups(freqs) {
  const out = [];
  let cur = [];
  for (let i = 0; i < freqs.length; i++) {
    if (cur.length && Math.abs(freqs[i] - freqs[cur[cur.length - 1]]) > 1e-3) {
      out.push(cur);
      cur = [];
    }
    cur.push(i);
  }
  if (cur.length) out.push(cur);
  return out;
}

test('eigh: rastgele simetrik matriste A·v = λ·v, dik birim vektörler, artan sıra', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
  for (const n of [1, 2, 3, 7, 24]) {
    const a = Array.from({ length: n }, () => new Float64Array(n));
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) a[i][j] = a[j][i] = rnd();
    const { values, vectors } = T.eigh(a, n);
    for (let k = 1; k < n; k++) assert.ok(values[k] >= values[k - 1]);
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < n; i++) {
        let av = 0;
        for (let j = 0; j < n; j++) av += a[i][j] * vectors[j][k];
        close(av, values[k] * vectors[i][k], 0, 1e-12, `A·v n=${n}`);
      }
      for (let l = 0; l < n; l++) {
        let dot = 0;
        for (let i = 0; i < n; i++) dot += vectors[i][k] * vectors[i][l];
        close(dot, k === l ? 1 : 0, 0, 1e-12, 'diklik');
      }
    }
  }
  // Dejenere ve köşegen durumlar
  const d = T.eigh([[2, 0, 0], [0, 2, 0], [0, 0, -1]], 3);
  assert.deepEqual(Array.from(d.values), [-1, 2, 2]);
});

test('parseNpy: numpy dosyaları (C sıralı f8, Fortran sıralı f4) ve base64', () => {
  const a = T.parseNpy(fs.readFileSync(path.join(FIX, 'c-order-f8.npy')));
  assert.deepEqual(a.shape, [2, 3]);
  assert.deepEqual(Array.from(a.data), [-1, -0.5, 0, 0.5, 1, 1.5]);
  const b = T.parseNpy(fs.readFileSync(path.join(FIX, 'fortran-f4.npy')).toString('base64'));
  assert.deepEqual(b.shape, [2, 3, 4]);
  assert.equal(b.fortran, false);
  assert.deepEqual(Array.from(b.data), Array.from({ length: 24 }, (_, i) => i * 0.25)); // satır öncelikli
  assert.throws(() => T.parseNpy(new Uint8Array([1, 2, 3])), /npy/);
});

test('izotop kütleleri: varsayılan, seçilen izotop ve hatalar', () => {
  assert.deepEqual(T.massesFor(['O', 'H', 'H'], { 1: 2 }), [15.99491461957, 2.01410177812, 1.00782503223]);
  assert.throws(() => T.massesFor(['O'], { 0: 3 }), /izotop/);
  assert.throws(() => T.massesFor(['O'], { 4: 2 }), /atom yok/);
});

test('simetri sayıları nokta grubundan', () => {
  const cases = { C1: 1, Cs: 1, C2v: 2, C3v: 3, D2h: 4, D3h: 6, D6h: 12, D3d: 6, Td: 12, Oh: 24, Ih: 60, Dooh: 2, Coov: 1, S4: 2 };
  for (const [g, s] of Object.entries(cases)) assert.equal(T.symmetryNumber(g), s, g);
});

for (const c of fixture.cases) {
  test(`fixture ${c.name}: harmonik çözümleme, IR ve termokimya Python ile aynı`, () => {
    const coords = c.coords;
    for (const v of c.variants) {
      const tag = `${c.name} ${JSON.stringify(v.isotopes)}`;
      const m = T.massesFor(c.symbols, v.isotopes);
      assert.deepEqual(m, v.masses, `${tag} kütleler`);
      const hv = T.harmonic(coords, c.hessian, m);
      const ex = v.harmonic;
      assert.equal(hv.freqs.length, ex.freqs.length, `${tag} mod sayısı`);
      assert.equal(hv.rotor, ex.rotor, `${tag} dönücü`);
      assert.equal(hv.nImag, ex.n_imag, `${tag} sanal`);
      ex.rot_const_ghz.forEach((r, i) => close(hv.rotConst[i], r, 1e-10, 0, `${tag} dönme sabiti ${i}`));
      ex.freqs.forEach((f, i) => close(hv.freqs[i], f, 1e-10, 1e-6, `${tag} frekans ${i}`));
      ex.reduced_mass.forEach((r, i) => close(hv.reducedMass[i], r, 1e-8, 1e-10, `${tag} indirgenmiş kütle ${i}`));
      ex.force_const.forEach((r, i) => close(hv.forceConst[i], r, 1e-8, 1e-10, `${tag} kuvvet sabiti ${i}`));
      const ir = ex.ir && c.apt ? T.irIntensities(hv.normMode, c.apt) : null;
      for (const g of groups(ex.freqs)) {
        if (g.length === 1) {
          const i = g[0];
          let dot = 0;
          for (let k = 0; k < ex.modes[i].length; k++) dot += hv.modes[i][k] * ex.modes[i][k];
          close(dot, 1, 0, 1e-8, `${tag} mod ${i} yönü`);
        }
        if (ir) {
          // Dejenere modlarda tek tek yoğunluk alt uzaydaki seçime bağlıdır; toplam değişmez
          const sum = (arr) => g.reduce((s, i) => s + arr[i], 0);
          close(sum(ir), sum(ex.ir), 1e-8, 1e-8, `${tag} IR ${g.join('+')}`);
        }
      }
      for (const { opts, out } of v.thermo) {
        const th = T.thermo(c.e0, hv.freqs, m, coords, opts);
        const t2 = `${tag} T=${opts.temperature}`;
        for (const k of ['ZPE', 'E_0K', 'U', 'H', 'G', 'S', 'Cv', 'Cp', 'T', 'P_atm', 'sym_number', 'n_modes_used', 'n_imag_excluded']) {
          close(th[k], out[k], 1e-10, 1e-13, `${t2} ${k}`);
        }
        assert.equal(th.rotor, out.rotor, `${t2} dönücü`);
        for (const p of ['elec', 'trans', 'rot', 'vib']) {
          for (const k of ['E', 'H', 'S', 'Cv', 'Cp', 'G']) close(th.parts[p][k], out.parts[p][k], 1e-10, 1e-13, `${t2} ${p}.${k}`);
        }
        for (const k of ['zpe', 'U', 'H', 'G']) close(th.corr[k], out.corr[k], 1e-10, 1e-13, `${t2} corr.${k}`);
      }
    }
    // Sürücünün yazdığı sonuçla da (4 basamak yuvarlanmış) aynı
    const def = c.variants.find((v) => !Object.keys(v.isotopes).length);
    c.driver.freqs_cm.forEach((f, i) => close(def.harmonic.freqs[i], f, 0, 6e-5, `${c.name} sürücü frekansı`));
  });
}

test('termokimya girdi denetimi', () => {
  const c = fixture.cases[0];
  assert.throws(() => T.thermo(c.e0, [1000], [1, 1], [[0, 0, 0], [0, 0, 1]], { temperature: 0 }), /Sıcaklık/);
  assert.throws(() => T.thermo(c.e0, [1000], [1, 1], [[0, 0, 0], [0, 0, 1]], { pressure_atm: -1 }), /Basınç/);
  assert.throws(() => T.thermo(c.e0, [1000], [1, 1], [[0, 0, 0], [0, 0, 1]], { sym_number: 0.5 }), /Simetri/);
});

test('mol başına birimler', () => {
  close(T.perMol.kcal(1), 627.5094740631, 1e-12, 0, 'kcal');
  close(T.perMol.kj(1), 2625.4996394799, 1e-9, 0, 'kJ');
  // R = kB/Eh (Eh/K) → 1.98720 cal/mol/K
  close(T.perMol.calMolK(T.CONST.BOLTZMANN / T.CONST.HARTREE_J), 1.987204259, 1e-8, 0, 'R');
});
