'use strict';
// SAR penceresi: eşleşmiş çiftler, dönüşümler, uçurumlar, kütüphane haritası ve haritadan süzme
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { launch, waitForTitle, idle } = require('./harness');

const CSV = `Ad,SMILES,pIC50
aspirin,CC(=O)Oc1ccccc1C(=O)O,3.5
salisilik asit,Oc1ccccc1C(=O)O,2.1
parasetamol,CC(=O)Nc1ccc(O)cc1,5
fenasetin,CCOc1ccc(NC(C)=O)cc1,5.4
toluen,Cc1ccccc1,1
etilbenzen,CCc1ccccc1,1.2
anilin,Nc1ccccc1,2
4-kloroanilin,Nc1ccc(Cl)cc1,3.9
4-metilanilin,Cc1ccc(N)cc1,2.2
fenol,Oc1ccccc1,1.8
4-klorofenol,Oc1ccc(Cl)cc1,3.6
benzoik asit,OC(=O)c1ccccc1,2.4
`;

describe('SAR çözümlemesi', { timeout: 420000 }, () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-sar-'));
  const csv = path.join(userData, 'seri.csv');
  fs.writeFileSync(csv, CSV);
  let ctx; let win;
  before(async () => { ctx = await launch({ offline: true, userData }); win = ctx.win; await idle(win); await waitForTitle(win, 'kafein'); });
  after(async () => { if (ctx) await ctx.app.close(); fs.rmSync(userData, { recursive: true, force: true }); });

  it('eşleşmiş çiftler: tek bağ değişimi ve değer farkı', async () => {
    await win.click('.view-switch [data-view="table"]');
    assert.equal(await win.isDisabled('#table-sar'), true, 'boş tabloda düğme kapalı');
    await win.setInputFiles('#table-file', csv);
    await win.waitForFunction(() => !document.querySelector('#table-sar').disabled);
    await win.click('#table-sar');
    await win.waitForSelector('#sar-pairs tbody tr', { timeout: 240000 });
    const stat = await win.textContent('#sar-stat');
    assert.match(stat, /12 molekül/);
    assert.match(stat, /\d+ eşleşmiş çift/);
    assert.match(stat, /1 iskelet/, 'hepsi benzen iskeletinde');
    const rows = await win.$$eval('#sar-pairs tbody tr', (r) => r.map((x) => [...x.children].map((c) => c.textContent)));
    const ap = rows.find((r) => (r[0] === 'aspirin' && r[1] === 'salisilik asit') || (r[0] === 'salisilik asit' && r[1] === 'aspirin'));
    assert.ok(ap, 'aspirin ile salisilik asit eşleşir');
    assert.match(ap[2], /\*OC\(C\)=O|\*O/, 'asetil ↔ hidroksil değişimi');
    assert.equal(ap[3].replace('−', '-'), ap[0] === 'aspirin' ? '-1,40' : '1,40');
  });

  it('dönüşümler ve uçurumlar: eşik satır sayısını değiştirir', async () => {
    await win.click('.sar-dialog [data-tab="trans"]');
    await win.waitForSelector('#sar-trans tbody tr');
    const t = await win.$$eval('#sar-trans tbody tr', (r) => r.map((x) => x.children[0].textContent));
    assert.ok(t.some((x) => /→/.test(x)), 'dönüşüm satırı var');
    await win.click('.sar-dialog [data-tab="cliffs"]');
    await win.waitForSelector('#sar-cliffs');
    const az = await win.$$eval('#sar-cliffs tbody tr', (r) => r.length);
    await win.fill('#sar-delta', '3');
    await win.dispatchEvent('#sar-delta', 'change');
    const cok = await win.$$eval('#sar-cliffs tbody tr', (r) => r.length);
    assert.ok(cok < az, `eşik yükselince satır azalır (${az} → ${cok})`);
    assert.match(await win.textContent('#sar-cliff-note'), /\|Δ\| ≥ 3,00/);
  });

  it('harita: hesaplanan sütunlarla çizilir, seçim tabloyu süzer', async () => {
    await win.click('.sar-dialog [data-tab="map"]');
    await win.waitForSelector('#sar-map');
    assert.match(await win.textContent('#sar-map-note'), /en az iki sayısal sütun/, 'tanımlayıcı yokken uyarır');
    await win.click('#table-compute');
    await win.waitForFunction(() => /molekül hesaplandı/.test(document.querySelector('#table-status').textContent), null, { timeout: 240000 });
    await win.click('#sar-run');
    await win.waitForFunction(() => { const c = document.querySelector('#sar-map'); return c && Number(c.dataset.points) >= 12; }, null, { timeout: 240000 });
    assert.match(await win.textContent('#sar-map-note'), /12 molekül · \d+ sütun · siluet/);
    assert.equal(await win.$$eval('#sar-legend .sar-key', (k) => k.length), 3, 'üç küme için gösterge');
    const hepsi = await win.$$eval('.trow', (r) => r.length);
    const box = await win.locator('#sar-map').boundingBox();
    await win.mouse.move(box.x + 40, box.y + 20);
    await win.mouse.down();
    await win.mouse.move(box.x + box.width * 0.55, box.y + box.height - 30, { steps: 8 });
    await win.mouse.up();
    await win.waitForFunction((n) => document.querySelectorAll('.trow').length < n, hepsi);
    assert.match(await win.textContent('#sar-note'), /molekül seçildi/);
    assert.match(await win.textContent('#table-status'), /haritadan seçildi/);
    await win.click('#sar-clear');
    await win.waitForFunction((n) => document.querySelectorAll('.trow').length === n, hepsi);
  });
});
