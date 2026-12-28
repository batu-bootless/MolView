'use strict';
/*
 * Proje alanı: yerleştirme kayıtları (js/doc-extra.js).
 * Kayıt atom dizini tutmaz; bozuk veri sessizce elenir; eski projeler alanı görmezden gelir.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const Extras = require('../../js/doc-extra.js');

const run = (over = {}) => ({
  name: 'Asetazolamid · 1AZM',
  date: '2026-01-02T10:00:00.000Z',
  receptor: { name: '1AZM', chains: 1, donors: 43, hydrogens: 55, atoms: 1980 },
  ligand: { name: 'asetazolamid', heavy: 13, torsions: 3, charge: 0, mass: 222.24 },
  site: { cx: 33.9, cy: 15.8, cz: -19.2, volume: 412 },
  box: { cx: 33.9, cy: 15.8, cz: -19.2, sx: 18, sy: 18, sz: 18, spacing: 0.375 },
  opts: { scoring: 'vina', mode: 'dock', exhaustiveness: 8, numModes: 9, energyRange: 3, seed: 42, ms: 48000 },
  poses: [
    { pose: 1, score: -7.2, rmsdLb: 0, rmsdUb: 0, cluster: 'A', efficiency: -0.554 },
    { pose: 2, score: -6.8, rmsdLb: 1.9, rmsdUb: 2.4, cluster: 'A', efficiency: -0.523 },
  ],
  contacts: [{ type: 'hbond', label: 'THR199 OG1', d: 2.88 }],
  best: 'kristal\n  MolView\n\n  0  0  0  0  0  0  0  0  0  0999 V2000\nM  END\n',
  rmsd: 1.42,
  ...over,
});

describe('Yerleştirme proje alanı', () => {
  it('kayıt doğrulanır ve pakete yazılır', () => {
    const x = Extras.clean({ docks: [run()] }, 100);
    assert.equal(x.docks.length, 1);
    const d = x.docks[0];
    assert.equal(d.receptor.donors, 43);
    assert.equal(d.poses.length, 2);
    assert.equal(d.poses[0].score, -7.2);
    assert.equal(d.contacts[0].type, 'hbond');
    assert.equal(d.rmsd, 1.42);
    assert.ok(d.id, 'kimlik üretilir');
    assert.equal(Extras.empty(x), false);
  });

  it('bozuk veri elenir', () => {
    assert.deepEqual(Extras.clean({ docks: 'metin' }, 10).docks, []);
    assert.deepEqual(Extras.clean({ docks: [null, 5, {}] }, 10).docks, []);
    // pozu olmayan kayıt saklanmaz
    assert.deepEqual(Extras.clean({ docks: [run({ poses: [] })] }, 10).docks, []);
    // sayı olmayan skorlar düşer, metinler kırpılır
    const d = Extras.clean({ docks: [run({ poses: [{ pose: 1, score: 'çok iyi' }, { pose: 2, score: -5 }], name: 'x'.repeat(400) })] }, 10).docks[0];
    assert.equal(d.poses.length, 1);
    assert.equal(d.poses[0].score, -5);
    assert.equal(d.name.length, 120);
  });

  it('en çok 40 kayıt tutulur', () => {
    const many = Array.from({ length: 60 }, (_v, i) => run({ name: `koşu ${i}` }));
    assert.equal(Extras.clean({ docks: many }, 10).docks.length, 40);
  });

  it('atom sayısı değişince kayıt korunur (atom dizini tutmaz)', () => {
    const x = Extras.clean({ docks: [run()] }, 100);
    const a = Array.from({ length: 100 }, (_v, i) => ({ x: i, y: 0, z: 0, elem: 'C' }));
    const b = a.slice(0, 90);
    const y = Extras.remap(x, a, b);
    assert.equal(y.docks.length, 1);
    assert.equal(y.docks[0].poses.length, 2);
  });

  it('eski projeler alanı görmezden gelir', () => {
    const back = Extras.unpack({ gruplar: [] }, 10);
    assert.deepEqual(back.docks, []);
  });
});
