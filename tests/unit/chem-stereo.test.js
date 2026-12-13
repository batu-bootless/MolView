'use strict';
/*
 * 3B kurucunun kimya motoru işlemleri (F6): koordinatı koruyan MMFF94s+ temizleme ve CIP R/S, E/Z etiketleri.
 * Beklenen değerler: L-alanin Cα = S; (E)-but-2-en trans; C–O ≈ 1,42 Å (MMFF94 denge uzunluğu bölgesi).
 */
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, '..', '..');
const Core = require('../../js/chem-core.js');
require('../../js/qm-io/convert.js');
const B = require('../../js/builder3d.js');
const FR = require('../../js/data/fragments.js');

let OCL;
const frag = (id) => FR.flatMap((g) => g.items).find((f) => f.id === id);
const apply = (m, coords) => ({ ...m, atoms: m.atoms.map((a, i) => ({ ...a, x: coords[i][0], y: coords[i][1], z: coords[i][2] })) });

describe('3B kurucu kimya işlemleri', { timeout: 60000 }, () => {
  before(async () => {
    OCL = await import(pathToFileURL(path.join(ROOT, 'node_modules/openchemlib/dist/openchemlib.js')).href);
    OCL.Resources.registerFromNodejs();
  });

  it('CIP: L-alanin S; ayna görüntüsü R; H önde olsa da dizinler girdi sırasında', () => {
    const ala = B.addMolecule(B.empty(), frag('ala')).model;
    const s = Core.stereoLabels(OCL, B.toMolblock(ala));
    assert.equal(s.atoms.length, 1);
    const ca = s.atoms[0].i;
    assert.equal(ala.atoms[ca].el, 'C');
    assert.equal(s.atoms[0].label, 'S');
    assert.equal(Core.stereoLabels(OCL, B.toMolblock(B.mirror(ala))).atoms[0].label, 'R');
    // H'si başta olan CHFClBr: merkez dizini 1
    let m = B.empty();
    m.atoms.push({ el: 'H', x: 0, y: 0, z: 1.09, charge: 0 }, { el: 'C', x: 0, y: 0, z: 0, charge: 0 });
    m.bonds.push({ a: 0, b: 1, o: 1 });
    for (const el of ['F', 'Cl', 'Br']) m = B.addAtom(m, 1, el).model;
    const t = Core.stereoLabels(OCL, B.toMolblock(m));
    assert.deepEqual(t.atoms.map((x) => x.i), [1]);
    assert.notEqual(Core.stereoLabels(OCL, B.toMolblock(B.mirror(m))).atoms[0].label, t.atoms[0].label);
  });

  it('CIP: but-2-en dihedral 180° → E, 0° → Z', () => {
    let m = B.addAtom(B.empty(), -1, 'C').model;
    m = B.addAtom(m, 0, 'C', { order: 2 }).model;
    m = B.addAtom(m, 0, 'C').model;
    m = B.addAtom(m, 1, 'C').model;
    m = B.addHydrogens(m);
    const e = B.setDihedral(m, 2, 0, 1, 3, 180);
    const z = B.setDihedral(m, 2, 0, 1, 3, 0);
    const le = Core.stereoLabels(OCL, B.toMolblock(e)).bonds;
    assert.equal(le.length, 1);
    assert.deepEqual([le[0].a, le[0].b].sort(), [0, 1]);
    assert.equal(le[0].label, 'E');
    assert.equal(Core.stereoLabels(OCL, B.toMolblock(z)).bonds[0].label, 'Z');
  });

  it('temizleme: koordinatı korur, gerilmiş bağı düzeltir, enerji düşer, sıra değişmez', () => {
    // etanol: C0–C1–O2 + H; C–O bağı 0,35 Å gerilmiş
    let m = B.addAtom(B.empty(), -1, 'C').model;
    m = B.addAtom(m, 0, 'C').model;
    m = B.addAtom(m, 1, 'O').model;
    m = B.addHydrogens(m);
    const stretched = B.setDistance(m, 1, 2, B.distance(m, 1, 2) + 0.35);
    const r = Core.minimize3D(OCL, B.toMolblock(stretched));
    assert.equal(r.coords.length, m.atoms.length);
    assert.ok(r.energy < r.energy0, `${r.energy} < ${r.energy0}`);
    const out = apply(stretched, r.coords);
    const co = B.distance(out, 1, 2);
    assert.ok(co > 1.38 && co < 1.46, `C–O ${co}`);
    // her H hâlâ kendi ağır atomuna bağlı uzaklıkta (sıra korunmuş)
    for (const b of m.bonds) assert.ok(B.distance(out, b.a, b.b) < 1.6, `bağ ${b.a}-${b.b}`);
    // yapı yeniden üretilmedi: ağırlık merkezi yerinde (±0,3 Å)
    const c = (x) => [0, 1, 2].map((k) => x.atoms.reduce((s, a) => s + [a.x, a.y, a.z][k], 0) / x.atoms.length);
    const d = Math.hypot(...c(out).map((v, k) => v - c(stretched)[k]));
    assert.ok(d < 0.3, `merkez kayması ${d}`);
  });
});
