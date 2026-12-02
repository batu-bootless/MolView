'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { parseXyz, buildXyz, parseCharges, parseXtbStdout } = require('../../electron/xtb-parse');

const FIX = path.join(__dirname, '..', 'fixtures');
const read = (f) => fs.readFileSync(path.join(FIX, f), 'utf8');

test('xtb çıktı ayrıştırıcıları (gerçek 6.7.1 çıktısı)', async (t) => {
  await t.test('parseXtbStdout: enerji/aralık/HOMO/LUMO/dipol', () => {
    const r = parseXtbStdout(read('xtb-h2o.out'));
    // Son (optimizasyon sonrası) toplam enerji
    assert.ok(Math.abs(r.energy - -5.070544374391) < 1e-9, `enerji=${r.energy}`);
    assert.ok(Math.abs(r.gap - 14.384586465331) < 1e-6, `aralık=${r.gap}`);
    assert.ok(Math.abs(r.homo - -12.1461) < 1e-3, `HOMO=${r.homo}`);
    assert.ok(Math.abs(r.lumo - 2.2385) < 1e-3, `LUMO=${r.lumo}`);
    assert.ok(Math.abs(r.dipole - 2.216) < 1e-3, `dipol=${r.dipole}`);
  });

  await t.test('parseXyz: optimize geometri + yorumdaki enerji', () => {
    const { atoms, energy } = parseXyz(read('xtb-h2o.xtbopt.xyz'));
    assert.equal(atoms.length, 3);
    assert.equal(atoms[0].elem, 'O');
    assert.equal(atoms[1].elem, 'H');
    assert.ok(Math.abs(energy - -5.070544374391) < 1e-9);
    // O yaklaşık orijinde, H'ler simetrik
    assert.ok(Math.abs(atoms[0].x) < 1e-6 && Math.abs(atoms[0].y) < 1e-6);
    assert.ok(Math.abs(atoms[1].y - -atoms[2].y) < 1e-6);
  });

  await t.test('parseCharges: atom başına kısmi yük', () => {
    const q = parseCharges(read('xtb-h2o.charges'));
    assert.equal(q.length, 3);
    assert.ok(q[0] < 0, 'O negatif');
    assert.ok(q[1] > 0 && q[2] > 0, 'H pozitif');
    // Toplam yük ~0 (nötr molekül)
    assert.ok(Math.abs(q[0] + q[1] + q[2]) < 1e-3, `toplam=${q[0] + q[1] + q[2]}`);
  });

  await t.test('buildXyz: atomlardan XYZ üretimi ve tur geri okuma', () => {
    const atoms = [
      { elem: 'O', x: 0, y: 0, z: 0.1173 },
      { elem: 'H', x: 0, y: 0.7572, z: -0.4692 },
      { elem: 'H', x: 0, y: -0.7572, z: -0.4692 },
    ];
    const xyz = buildXyz(atoms, 'test');
    assert.match(xyz, /^3\ntest\n/);
    const back = parseXyz(xyz);
    assert.equal(back.atoms.length, 3);
    assert.ok(Math.abs(back.atoms[1].y - 0.7572) < 1e-6);
  });
});
