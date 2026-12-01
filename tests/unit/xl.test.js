'use strict';
/* Genişletilmiş kütüphane (data/pack/xl.pak): boyut, bütünlük, dışlama kuralları, SMILES. */
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { ROOT, loadLibrary, packIndex } = require('../helpers/data');

describe('Genişletilmiş kütüphane', () => {
  let d;
  before(() => {
    d = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'data/pack/xl.pak'))).toString('utf8'));
  });

  it('en az 100.000 molekül; grup sayıları satırlarla tutarlı', () => {
    assert.ok(d.total >= 100000, `toplam ${d.total}`);
    assert.equal(d.rows.length, d.total);
    assert.equal(d.groups.reduce((n, g) => n + g.n, 0), d.total);
    assert.ok(d.groups.every((g) => g.n > 0 && g.n <= 1000 && g.t && g.e));
  });

  it('gruplar kütüphanenin ilgili kategorilerine dağıtılmış', () => {
    const cats = new Set(loadLibrary().map((c) => c.title));
    for (const g of d.groups) {
      assert.ok(cats.has(g.c), `bilinmeyen kategori: ${g.c}`);
      assert.doesNotMatch(`${g.t} ${g.e}`, /pubchem/i, 'başlıkta marka adı olmamalı');
    }
    const per = {};
    for (const g of d.groups) per[g.c] = (per[g.c] || 0) + g.n;
    for (const c of ['Organik Kimya', 'Biyokimya', 'Doğal Ürünler', 'Gıda Kimyası', 'Tarım ve Çevre Kimyası', 'İlaçlar'])
      assert.ok(per[c] > 100, `${c}: ${per[c]}`);
    assert.ok(per['Doğal Ürünler'] > 5000 && per['Biyokimya'] > 5000, JSON.stringify(per));
  });

  it('tekrar yok; çekirdek kütüphaneyle çakışma yok', () => {
    const cids = new Set(d.rows.map((r) => r[0]));
    assert.equal(cids.size, d.rows.length);
    const smiles = new Set(d.rows.map((r) => r[3]));
    assert.equal(smiles.size, d.rows.length);
    const core = Object.keys(packIndex().entries).filter((k) => k.startsWith('cid:'));
    assert.equal(core.filter((k) => cids.has(Number(k.slice(4)))).length, 0);
  });

  it('adlar dolu; patlayıcı ve kimyasal silah adları yok', () => {
    const bad = /\b(sarin|soman|tabun|VX|novichok|mustard gas|lewisite|trinitrotoluene|RDX|HMX|PETN|TATP)\b/i;
    for (const [cid, tr, en] of d.rows) {
      assert.ok(tr && tr.length <= 90, `ad: ${cid}`);
      assert.ok(!bad.test(tr) && !bad.test(en || ''), `${cid} ${tr}`);
    }
  });

  it('SMILES tek bileşenli, karbonlu ve RDKit ile okunuyor (örneklem)', async () => {
    const RD = await require('@rdkit/rdkit')();
    RD.disable_logging();
    const step = Math.floor(d.rows.length / 1500);
    for (let i = 0; i < d.rows.length; i += step) {
      const smi = d.rows[i][3];
      assert.ok(!smi.includes('.'), smi);
      assert.match(smi, /C|c/);
      const m = RD.get_mol(smi);
      assert.ok(m && m.is_valid(), smi);
      assert.equal(m.get_smiles(), smi, 'kanonik SMILES');
      m.delete();
    }
  });
});
