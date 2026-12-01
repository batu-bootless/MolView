'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { ROOT, packRecord } = require('../helpers/data');
const F = require(path.join(ROOT, 'js/formula2d.js'));

const mol2d = (key) => {
  const rec = packRecord(key);
  assert.ok(rec && rec.d2, `${key} için 2B koordinat pakette olmalı`);
  return F.parseMolblock(rec.d2);
};
const texts = (svg) => [...svg.matchAll(/<text[^>]*>(.*?)<\/text>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));
const lines = (svg) => (svg.match(/<line /g) || []).length;

test('molblock okunur: siklohekzan 6 C + 12 H, 18 bağ', () => {
  const m = mol2d('cyclohexane');
  assert.equal(m.atoms.filter((a) => a.el === 'C').length, 6);
  assert.equal(m.atoms.filter((a) => a.el === 'H').length, 12);
  assert.equal(m.bonds.length, 18);
  assert.ok(!m.projected, '2B veri izdüşüm olmamalı');
});

test('açık formül: siklohekzanda altı CH₂ grubu', () => {
  const out = F.render(mol2d('cyclohexane'), { mode: 'condensed' });
  const labels = texts(out.svg).join(' ');
  assert.equal((labels.match(/C/g) || []).length, 6);
  assert.equal((labels.match(/H2/g) || []).length, 6);
});

test('çizgi-bağ: siklohekzanda hiç atom etiketi yok, 6 çizgi', () => {
  const out = F.render(mol2d('cyclohexane'), { mode: 'skeletal' });
  assert.equal(texts(out.svg).length, 0);
  assert.equal(lines(out.svg), 6);
});

test('tam açık formül: siklohekzanda 18 atom etiketi', () => {
  const out = F.render(mol2d('cyclohexane'), { mode: 'full' });
  assert.equal(texts(out.svg).length, 18);
});

test('çizgi-bağ: benzende 3 çift bağ için halka içine 3 ek çizgi', () => {
  const out = F.render(mol2d('benzene'), { mode: 'skeletal' });
  assert.equal(lines(out.svg), 9);
});

test('etanol: açık formülde OH grubu yazılır', () => {
  const labels = texts(F.render(mol2d('ethanol'), { mode: 'condensed' }).svg);
  assert.ok(labels.includes('OH'), `etiketler: ${labels.join(',')}`);
  assert.ok(labels.some((l) => /CH3|H3C/.test(l)));
});

test('glukoz: stereo bağlar kama ya da kesikli çizilir', () => {
  const svg = F.render(mol2d('glucose'), { mode: 'skeletal' }).svg;
  assert.ok(/<polygon /.test(svg) || lines(svg) > 12);
});

test('3B koordinatlar düzleme izdüşürülür ve işaretlenir', () => {
  const rec = packRecord('caffeine');
  const m = F.parseMolblock(rec.data);
  assert.ok(m.projected);
  assert.ok(F.render(m, { mode: 'skeletal' }).svg.startsWith('<svg'));
});

test('boş ya da bozuk girdi çökmez', () => {
  assert.equal(F.parseMolblock(''), null);
  assert.equal(F.parseMolblock('çöp veri'), null);
});
