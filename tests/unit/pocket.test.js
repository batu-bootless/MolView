'use strict';
/*
 * Cep bulucu (js/pocket.js): gömülülük taraması, kümeleme, çeper kalıntıları, arama kutusu.
 * Kabul ölçütü: bilinen bağlanma bölgesindeki kristal ligandı birinci cep kapsamalı.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Pocket = require('../../js/pocket.js');
const Prep = require('../../js/prep-protein.js');

const FIX = path.join(__dirname, '../fixtures');
function load(name) {
  const all = Prep.parse(fs.readFileSync(path.join(FIX, name), 'utf8')).atoms
    .map((a) => ({ ...a, elem: a.el, hetflag: a.het }));
  const ligand = all.filter((a) => a.het && !['HOH', 'ZN', 'SO4', 'MG', 'CL', 'NA'].includes(a.resn) && a.el !== 'H');
  const protein = all.filter((a) => !a.het && a.resn !== 'HOH');
  return { all, ligand, protein };
}
const near = (p, pts, cut) => pts.some((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2 <= cut * cut);

/** Fibonacci kabuğu: içi boş küre (tek büyük boşluk) */
function shell(R, n = 1500) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const z = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(Math.max(0, 1 - z * z));
    const th = Math.PI * (1 + Math.sqrt(5)) * i;
    out.push({ x: R * r * Math.cos(th), y: R * r * Math.sin(th), z: R * z, elem: 'C', resn: 'ALA', resi: 1 + (i % 60), chain: 'A' });
  }
  return out;
}

describe('Cep bulucu', { timeout: 120000 }, () => {
  it('yapay küresel boşluk: tek cep, hacim ±%15, merkez ±0,5 Å', () => {
    const R = 10;
    const sites = Pocket.find(shell(R), { minVolume: 100 });
    assert.equal(sites.length, 1, 'tek cep bulunur');
    const s = sites[0];
    const expected = (4 / 3) * Math.PI * (R - 1.7 - 1.4) ** 3; // van der Waals + sonda kadar daralır
    assert.ok(Math.abs(s.volume - expected) / expected < 0.15, `hacim ${s.volume} Å³ (beklenen ~${expected.toFixed(0)})`);
    assert.ok(Math.hypot(s.center.x, s.center.y, s.center.z) < 0.5, `merkez (${s.center.x}, ${s.center.y}, ${s.center.z})`);
    assert.equal(s.rank, 1);
    assert.ok(s.buried >= 5, 'ortalama gömülülük en az 5 doğrultu');
    assert.ok(s.residues.length > 10, 'çeper kalıntıları listelenir');
  });

  it('ızgara: atom içindeki nokta dolu, yalnız atomda gömülü nokta yok', () => {
    const one = [{ x: 0, y: 0, z: 0, elem: 'C', resn: 'ALA', resi: 1, chain: 'A' }];
    const g = Pocket.grid(one, { step: 0.5, margin: 4 });
    const at = (x, y, z) => g.at(
      Math.round((x - g.origin.x) / g.step), Math.round((y - g.origin.y) / g.step), Math.round((z - g.origin.z) / g.step),
    );
    assert.equal(g.occ[at(0, 0, 0)], 1, 'atom merkezi dolu');
    assert.equal(g.occ[at(0, 0, 3.5)], 0, '3,5 Å uzak boş');
    assert.equal(Pocket.find(one, { minVolume: 1 }).length, 0, 'tek atomda cep yok');
  });

  it('1AZM: birinci cep kristal ligandı kapsar', () => {
    const { protein, ligand } = load('ix-1azm.pdb');
    assert.ok(ligand.length >= 13, 'ligand atomları okundu');
    const sites = Pocket.find(protein, {});
    assert.ok(sites.length >= 1, 'cep bulundu');
    const covered = ligand.filter((a) => near(a, sites[0].points, 2)).length;
    assert.ok(covered / ligand.length >= 0.8, `ligand atomlarının %${Math.round((100 * covered) / ligand.length)}'i birinci cepte`);
    const names = new Set(sites[0].residues.map((r) => `${r.resn}${r.resi}`));
    assert.ok([...names].some((n) => n.startsWith('THR199') || n.startsWith('HIS')), 'çeperde bilinen kalıntılar var');
  });

  it('3POZ: birinci cep kristal ligandı kapsar', () => {
    const { protein, ligand } = load('ix-3poz.pdb');
    const sites = Pocket.find(protein, {});
    const covered = ligand.filter((a) => near(a, sites[0].points, 2)).length;
    assert.ok(covered / ligand.length >= 0.8, `ligand atomlarının %${Math.round((100 * covered) / ligand.length)}'i birinci cepte`);
    assert.ok(sites[0].volume > 100, `cep hacmi ${sites[0].volume} Å³`);
  });

  it('ligandtan bölge: merkez ligand ağırlık merkezi, çeper kalıntıları ayrı', () => {
    const { all, ligand } = load('ix-1azm.pdb');
    const idx = all.map((a, i) => (ligand.includes(a) ? i : -1)).filter((i) => i >= 0);
    const site = Pocket.fromLigand(all, idx);
    const cx = ligand.reduce((s, a) => s + a.x, 0) / ligand.length;
    assert.ok(Math.abs(site.center.x - cx) < 0.01, 'merkez ligand ağırlık merkezi');
    assert.equal(site.source, 'ligand');
    assert.ok(site.residues.length >= 5, `çevre kalıntı sayısı ${site.residues.length}`);
    assert.ok(!site.residues.some((r) => r.resn === 'AZM'), 'ligandın kendisi çeperde sayılmaz');
    assert.ok(site.residues[0].d <= 4.5, 'en yakın kalıntı 4,5 Å içinde');
  });

  it('kalıntılardan bölge: seçilen kalıntıların sınırları', () => {
    const { protein } = load('ix-1azm.pdb');
    const keys = [...new Set(protein.map((a) => `${a.chain}|${a.resi}|`))].slice(0, 3);
    const site = Pocket.fromResidues(protein, keys);
    assert.equal(site.source, 'residues');
    assert.ok(site.points.length > 5, 'seçilen atomlar noktaya dönüşür');
    assert.ok(site.extent.x >= 0 && site.extent.y >= 0);
  });

  it('arama kutusu: her yönde dolgu, 12–40 Å sınırı, 0,5 Å yuvarlama', () => {
    const site = { min: { x: 0, y: 0, z: 0 }, max: { x: 10, y: 2, z: 30 } };
    const b = Pocket.box(site, { pad: 4 });
    assert.equal(b.cx, 5); assert.equal(b.cy, 1); assert.equal(b.cz, 15);
    assert.equal(b.sx, 18, '10 + 2×4');
    assert.equal(b.sy, 12, 'alt sınır 12 Å');
    assert.equal(b.sz, 38, '30 + 8');
    const big = Pocket.box({ min: { x: 0, y: 0, z: 0 }, max: { x: 60, y: 60, z: 60 } }, { pad: 4 });
    assert.equal(big.sx, 40, 'üst sınır 40 Å');
    const odd = Pocket.box({ min: { x: 0, y: 0, z: 0 }, max: { x: 13.3, y: 13.3, z: 13.3 } }, { pad: 0 });
    assert.equal(odd.sx * 2, Math.round(odd.sx * 2), '0,5 Å adımına yuvarlanır');
  });

  it('hız: 10 000 atomlu yapıda tarama 2 saniyenin altında', () => {
    const atoms = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * 2 - 1;
    while (atoms.length < 10000) {
      const x = rnd() * 33; const y = rnd() * 33; const z = rnd() * 33;
      if (x * x + y * y + z * z > 33 * 33) continue;
      atoms.push({ x, y, z, elem: 'C', resn: 'ALA', resi: 1 + (atoms.length % 800), chain: 'A' });
    }
    const t0 = Date.now();
    Pocket.find(atoms, {});
    const ms = Date.now() - t0;
    assert.ok(ms < 2000, `tarama süresi ${ms} ms`);
  });
});
