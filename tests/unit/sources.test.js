'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { ROOT, loadLibrary } = require('../helpers/data');

loadLibrary();
const S = require(path.join(ROOT, 'js/sources.js'));

test('normalizeKey: Türkçe harfler ve büyük/küçük harf duyarsız', () => {
  assert.equal(S.normalizeKey('  Kâfur   İLAÇ '), 'kafur ilac');
  assert.equal(S.normalizeKey('ÜRE'), 'ure');
  assert.equal(S.normalizeKey('Işık'), 'isik');
});

test('looksLikeSmiles', () => {
  for (const s of ['CCO', 'c1ccccc1', 'CC(=O)Oc1ccccc1C(=O)O', 'N#N']) assert.ok(S.looksLikeSmiles(s), s);
  for (const s of ['ethanol', 'kafein', 'vitamin b12', 'protein kinaz']) assert.ok(!S.looksLikeSmiles(s), s);
});

test('Türkçe sözlük: kütüphane adları ve eş anlamlılar', async () => {
  // Sözlük genişletilmiş kütüphaneyi de kapsar; o diskten okunduğu için arama eşzamansızdır
  assert.equal((await S.lookupDict('kafein')).query, 'caffeine');
  assert.equal((await S.lookupDict('KAFEİN')).query, 'caffeine');
  assert.equal((await S.lookupDict('hemoglobin')).query, 'pdb:4HHB');
  assert.equal((await S.lookupDict('c vitamini')).query, 'ascorbic acid');
  assert.equal(await S.lookupDict('yok-böyle-bir-molekül'), null);
});

test('fromText: uzantıdan biçim', () => {
  assert.equal(S.fromText('a.pdb', 'x').format, 'pdb');
  assert.equal(S.fromText('b.ENT', 'x').format, 'pdb');
  assert.equal(S.fromText('c.mol', 'x').format, 'sdf');
  assert.equal(S.fromText('d.cif', 'x').format, 'cif');
  assert.throws(() => S.fromText('e.docx', 'x'), /desteklenmiyor/);
});
