'use strict';
// Enerji çerçevesi: komşu çiftleri, denk çiftlerin birleşmesi, etkileşim enerjisi ve çizim
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
require(path.join(ROOT, 'js/cod.js'));
const CR = require(path.join(ROOT, 'js/crystal.js'));
const H = require(path.join(ROOT, 'js/hirshfeld.js'));
const F = require(path.join(ROOT, 'js/frameworks.js'));

const ure = () => CR.fromCif(fs.readFileSync(path.join(ROOT, 'tests/fixtures/ure.cif'), 'utf8'));

test('komşu çiftleri ve çokluk: üre hücresinde temas eden bütün moleküller sayılır', () => {
  const c = ure();
  const cl = H.cluster(c, { reps: 2 });
  assert.equal(cl.pick.formula, 'CH4N2O');
  const same = cl.molecules.filter((m) => m.formula === cl.pick.formula);
  const rows = F.pairs(cl.pick, same, { touch: 4.0 });
  assert.ok(rows.length >= 4 && rows.length <= 12, `çift sınıfı ${rows.length}`);
  const toplam = rows.reduce((t, r) => t + r.mult, 0);
  assert.ok(toplam >= 12, `komşu molekül ${toplam}`);
  // Sıra uzaklığa göre; en yakın çift hidrojen bağıdır (N–H···O ≈ 2 Å)
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i].R >= rows[i - 1].R - 1e-9);
  assert.ok(Math.min(...rows.map((r) => r.closest)) < 2.1, 'en kısa temas hidrojen bağı');
  // Denk çiftler tek satırda: aynı imzalı komşular birleşti
  assert.ok(rows.some((r) => r.mult > 1), 'bakışımla denk çiftler birleşir');
  // Kesme yarıçapı küçülünce çift azalır
  assert.ok(F.pairs(cl.pick, same, { touch: 2.6 }).length <= rows.length);
  // İş tanımı: ikili molekülün atom sayısı iki molekülün toplamı
  const jobs = F.jobs(cl.pick, rows[0], { method: 'gfn2' }, 'deneme');
  assert.equal(jobs.length, 1, 'komşu merkezle aynı türse tek iş yeter');
  assert.equal(jobs[0].spec.molecule.atoms.length, cl.pick.atoms.length + rows[0].mol.atoms.length);
  assert.equal(jobs[0].spec.steps[0].type, 'sp');
  assert.deepEqual(jobs[0].spec.steps[0].level, { method: 'gfn2' });
  assert.equal(F.monomerJob(cl.pick, { method: 'gfn2' }).molecule.atoms.length, 8);
});

test('etkileşim enerjisi ve kafes kestirimi: E(AB) − E(A) − E(B), silindir kalınlığı enerjiyle ölçekli', () => {
  // −20 kJ/mol'lük bir çift: Hartree cinsinden fark
  const eA = -100.0; const eAB = 2 * eA - 20 / F.EH_KJ;
  const e = F.interaction(eAB, eA, eA);
  assert.ok(Math.abs(e + 20) < 1e-6, `${e}`);
  assert.equal(F.interaction(NaN, eA, eA), null);
  const pick = { formula: 'X', centroid: [0, 0, 0], atoms: [{ el: 'C', x: 0, y: 0, z: 0 }] };
  const rows = [
    { index: 0, formula: 'X', mult: 4, R: 4, closest: 2, energy: -30, all: [{ mol: { centroid: [4, 0, 0] } }, { mol: { centroid: [-4, 0, 0] } }, { mol: { centroid: [0, 4, 0] } }, { mol: { centroid: [0, -4, 0] } }] },
    { index: 1, formula: 'X', mult: 2, R: 6, closest: 3.5, energy: -5, all: [{ mol: { centroid: [0, 0, 6] } }, { mol: { centroid: [0, 0, -6] } }] },
    { index: 2, formula: 'X', mult: 1, R: 8, closest: 3.9, energy: null, all: [{ mol: { centroid: [8, 0, 0] } }] },
  ];
  // Kafes enerjisi: Σ çokluk·E / 2 (çift iki molekül arasında paylaşılır)
  const lat = F.lattice(rows);
  assert.ok(Math.abs(lat.value - (4 * -30 + 2 * -5) / 2) < 1e-9, `${lat.value}`);
  assert.equal(lat.pairs, 2);
  assert.equal(lat.missing, 1);
  // Silindirler: her denk komşu için bir tane, kalınlık |E| ile artar, enerjisi olmayan çizilmez
  const sh = F.shapes(rows, pick, { scale: 0.004, min: 0.02 });
  assert.equal(sh.length, 6);
  assert.ok(sh[0].radius > sh[5].radius, 'güçlü çift daha kalın');
  assert.ok(Math.abs(sh[0].radius - 0.12) < 1e-9);
  assert.equal(sh[0].color, '#2563eb', 'çekici mavi');
  assert.equal(F.shapes([{ ...rows[0], energy: 12 }], pick, {})[0].color, '#be123c', 'itici kırmızı');
  assert.equal(F.shapes(rows, pick, { cut: 10 }).length, 4, 'eşiğin altındaki çiftler çizilmez');
  // CSV: başlık ve bütün satırlar
  const csv = F.csv(rows, pick).split('\n');
  assert.match(csv[2], /^no,komşu/);
  assert.equal(csv.length, 6);
  assert.match(csv[3], /^1,X,4,4\.000,2\.000,-30\.00$/);
  assert.match(csv[5], /,$/, 'enerjisi olmayan çift boş kalır');
});
