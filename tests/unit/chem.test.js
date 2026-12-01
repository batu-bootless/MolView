'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { ROOT } = require('../helpers/data');

require(path.join(ROOT, 'js/data/chem.js'));
const C = globalThis.M3D.CHEM;

test('Hill formülü: önce C, sonra H, kalanlar alfabetik', () => {
  assert.equal(C.hillFormula({ C: 2, H: 6, O: 1 }), 'C2H6O');
  assert.equal(C.hillFormula({ O: 1, H: 2 }), 'H2O');
  assert.equal(C.hillFormula({ N: 1, C: 8, H: 10, O: 2 }), 'C8H10NO2');
  assert.equal(C.hillFormula({ Cl: 1, Na: 1 }), 'ClNa');
});

test('mol kütlesi', () => {
  assert.ok(Math.abs(C.molarMass({ C: 2, H: 6, O: 1 }) - 46.069) < 0.01);
  assert.ok(Math.abs(C.molarMass({ C: 8, H: 10, N: 4, O: 2 }) - 194.19) < 0.01);
  assert.equal(C.molarMass({ Xx: 1 }), null);
});

test('element adı normalleştirme ve Türkçe adlar', () => {
  assert.equal(C.normElem('CL'), 'Cl');
  assert.equal(C.normElem(' fe '), 'Fe');
  assert.equal(C.ELEMENT_NAMES.Zn, 'Çinko');
  assert.equal(C.AMINO.TRP[0], 'Triptofan');
});
