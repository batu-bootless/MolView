'use strict';
/* Karışım (formülasyon) tehlike sınıflandırması — SEA/CLP hesaplama yöntemi (js/mixture.js). */
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT } = require('../helpers/data');

describe('Karışım sınıflandırması (SEA/CLP)', () => {
  let C;
  before(() => {
    globalThis.window = globalThis;
    require(path.join(ROOT, 'js/mixture.js'));
    const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/rules/clp-class.json'), 'utf8'));
    C = globalThis.M3D.Mixture.create(rules);
  });

  it('cilt aşınması: %6 Cilt Aşn.1 → H314 (aşındırıcı göz tahrişini örter)', () => {
    const r = C.classify([
      { name: 'Aşındırıcı madde', percent: 6, h: ['H314'] },
      { name: 'Su', percent: 94, h: [] },
    ]);
    assert.ok(r.h.includes('H314'), 'H314 beklenir: ' + r.h);
    assert.ok(!r.h.includes('H318') && !r.h.includes('H319') && !r.h.includes('H315'), 'aşındırıcılık tahrişi örter: ' + r.h);
    assert.equal(r.signal, 'D');
    assert.deepEqual(r.pictograms, ['GHS05']);
  });

  it('cilt tahrişi: %2 Cilt Aşn.1 → H315 + göz H319', () => {
    const r = C.classify([{ name: 'Madde', percent: 2, h: ['H314'] }, { name: 'Su', percent: 98, h: [] }]);
    assert.ok(r.h.includes('H315'), 'H315: ' + r.h);
    assert.ok(r.h.includes('H319'), 'H319: ' + r.h);
    assert.equal(r.signal, 'W');
    assert.deepEqual(r.pictograms, ['GHS07']);
  });

  it('akut toksisite (ağızdan): ATE toplanabilirliği → doğru kategori', () => {
    // %10 Kat.3 (ATE 100) + %5 Kat.2 (ATE 5): 100/ATEmix = 0,1 + 1,0 = 1,1 → ATEmix≈90,9 → Kat.3
    const r = C.classify([
      { name: 'A', percent: 10, h: ['H301'] },
      { name: 'B', percent: 5, h: ['H300'] },
      { name: 'Su', percent: 85, h: [] },
    ]);
    assert.ok(r.h.includes('H301'), 'H301 (Kat.3): ' + r.h);
    assert.ok(!r.h.includes('H300') && !r.h.includes('H302'), 'yalnız Kat.3: ' + r.h);
    const ac = r.classes.find((x) => x.ep === 'acute_oral');
    assert.ok(ac && ac.cat === '3', 'acute_oral Kat.3');
    assert.ok(r.pictograms.includes('GHS06'));
  });

  it('kanserojen GKS: Kat.2 %1,5 → H351; %0,5 → sınıflandırılmaz', () => {
    const r1 = C.classify([{ name: 'K', percent: 1.5, h: ['H351'] }, { name: 'Su', percent: 98.5, h: [] }]);
    assert.ok(r1.h.includes('H351'), 'H351: ' + r1.h);
    const r2 = C.classify([{ name: 'K', percent: 0.5, h: ['H351'] }, { name: 'Su', percent: 99.5, h: [] }]);
    assert.ok(!r2.h.includes('H351'), '%0,5 < GKS: ' + r2.h);
    // Kat.1 %0,2 → H350 (GKS 0,1)
    const r3 = C.classify([{ name: 'K', percent: 0.2, h: ['H350'] }, { name: 'Su', percent: 99.8, h: [] }]);
    assert.ok(r3.h.includes('H350'), 'H350 (GKS 0,1): ' + r3.h);
  });

  it('sucul kronik: %20 Kronik.1 (M=1) → toplama ile Kronik.2 (H411)', () => {
    const r = C.classify([{ name: 'E', percent: 20, h: ['H410'] }, { name: 'Su', percent: 80, h: [] }]);
    assert.ok(!r.h.includes('H410'), 'Kronik.1 değil (20<25): ' + r.h);
    assert.ok(r.h.includes('H411'), 'Kronik.2 (10×20≥25): ' + r.h);
    assert.ok(r.pictograms.includes('GHS09'));
  });

  it('BHOT tekrarlı: Kat.1 %12 → H372; %5 → H373', () => {
    const r1 = C.classify([{ name: 'S', percent: 12, h: ['H372'] }, { name: 'Su', percent: 88, h: [] }]);
    assert.ok(r1.h.includes('H372'), 'H372: ' + r1.h);
    const r2 = C.classify([{ name: 'S', percent: 5, h: ['H372'] }, { name: 'Su', percent: 95, h: [] }]);
    assert.ok(r2.h.includes('H373'), 'H373 (1–10%): ' + r2.h);
  });

  it('piktogram önceliği: GHS06 varsa GHS07 kaldırılır', () => {
    const r = C.classify([
      { name: 'Akut', percent: 60, h: ['H301'] }, // → GHS06
      { name: 'Göz tahrişi', percent: 10, h: ['H319'] }, // → GHS07
      { name: 'Su', percent: 30, h: [] },
    ]);
    assert.ok(r.pictograms.includes('GHS06'), 'GHS06: ' + r.pictograms);
    assert.ok(!r.pictograms.includes('GHS07'), 'GHS07 kaldırılmalı: ' + r.pictograms);
    assert.ok(r.notes.some((n) => /piktogram/i.test(n)), 'öncelik notu');
  });

  it('tehlikesiz bileşenler → sınıflandırma yok, piktogram yok', () => {
    const r = C.classify([{ name: 'Su', percent: 50, h: [] }, { name: 'Gliserin', percent: 50, h: [] }]);
    assert.equal(r.h.length, 0);
    assert.equal(r.pictograms.length, 0);
    assert.equal(r.signal, '');
  });

  it('önlem (P) ifadeleri tetiklenen uç noktalara göre önerilir', () => {
    const r = C.classify([{ name: 'Aşındırıcı', percent: 10, h: ['H314'] }, { name: 'Su', percent: 90, h: [] }]);
    assert.ok(r.p.length > 0, 'P ifadeleri önerilmeli');
    assert.ok(r.p.includes('P280'), 'P280 (koruyucu ekipman): ' + r.p);
  });
});
