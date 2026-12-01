'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadLibrary, packIndex, packRecord, onlineOnlyQueries } = require('../helpers/data');

const LIB = loadLibrary();
const count = (cat) => cat.groups.reduce((n, g) => n + g.items.length, 0);

test('kategori hedefleri: organik ve biyokimya ≥2000, diğerleri ≥1000', () => {
  const byId = Object.fromEntries(LIB.map((c) => [c.id, count(c)]));
  for (const id of ['organik', 'biyokimya']) assert.ok(byId[id] >= 2000, `${id}: ${byId[id]}`);
  for (const id of ['dogal', 'gida', 'tarim', 'ilac', 'atc', 'makro']) assert.ok(byId[id] >= 1000, `${id}: ${byId[id]}`);
});

test('kategori sırası sabit', () => {
  assert.deepEqual(LIB.map((c) => c.id), ['organik', 'biyokimya', 'dogal', 'gida', 'tarim', 'ilac', 'atc', 'makro']);
});

// Bilinçli tekrarlar: L-alanin hem "Amino asitler" hem "İzomeri ve stereokimya" (D-alanin ile yan yana) grubunda
const INTENTIONAL_DUPLICATES = new Set(['l-alanine']);

test('her öğenin Türkçe adı ve sorgusu var; sorgular tekrarsız', () => {
  const seen = new Set();
  for (const c of LIB) {
    for (const g of c.groups) {
      assert.ok(g.items.length > 0, `boş grup: ${c.title} / ${g.title}`);
      for (const [tr, q] of g.items) {
        assert.ok(tr && tr.trim(), `adsız öğe: ${q}`);
        assert.ok(q && q.trim(), `sorgusuz öğe: ${tr}`);
        const k = q.toLowerCase();
        assert.ok(!seen.has(k) || INTENTIONAL_DUPLICATES.has(k), `tekrarlanan sorgu: ${q}`);
        seen.add(k);
      }
    }
  }
});

test('organik kimyada karbon içermeyen madde yok (paketteki formüle göre)', () => {
  const org = LIB.find((c) => c.id === 'organik');
  let checked = 0;
  for (const g of org.groups) {
    for (const [, q] of g.items) {
      const rec = packRecord(q);
      const f = rec && rec.meta && rec.meta.props && rec.meta.props.MolecularFormula;
      if (!f) continue;
      checked++;
      assert.ok(/C(?![adelorsu])/.test(f), `${q}: ${f}`);
    }
  }
  assert.ok(checked > 1500, `denetlenen: ${checked}`);
});

test('çevrimiçi olanlar dışında her öğe çevrimdışı pakette', () => {
  const idx = packIndex().entries;
  const online = onlineOnlyQueries();
  const missing = [];
  for (const c of LIB) for (const g of c.groups) for (const [tr, q] of g.items) {
    const k = q.toLowerCase();
    if (!online.has(k) && !idx[k]) missing.push(`${tr} (${q})`);
  }
  assert.deepEqual(missing.slice(0, 10), [], `${missing.length} öğe pakette yok`);
});

test('paket kaydı biçimi: 3B veri, meta ve 2B koordinat', () => {
  const r = packRecord('caffeine');
  assert.equal(r.format, 'sdf');
  assert.match(r.data, /M {2}END/);
  assert.match(r.d2, /V2000/);
  assert.equal(r.meta.cid, 2519);
  const p = packRecord('pdb:4HHB');
  assert.equal(p.kind, 'macro');
  assert.match(p.data, /^ATOM {2}/m);
  assert.doesNotMatch(p.data, /^REMARK/m, 'PDB kayıtları ayıklanmış olmalı');
});
