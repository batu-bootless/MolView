'use strict';
/*
 * Protein hazırlama (js/prep-protein.js): zincir/altloc/su seçimi, pH'a göre kalıntı durumları ve
 * polar hidrojen geometrisi. Hidrojen yerleştirme yerleştirmenin (docking) doğruluğu için kritiktir:
 * motor bir ağır atomu ancak komşusunda polar H varsa H-bağı vericisi sayar.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Prep = require('../../js/prep-protein.js');
require('../../js/dock-prep.js');
const DockPrep = globalThis.M3D.DockPrep;

const FIX = (n) => fs.readFileSync(path.join(__dirname, '..', 'fixtures', n), 'utf8');
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const angle = (a, b, c) => {
  const u = { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  const v = { x: c.x - b.x, y: c.y - b.y, z: c.z - b.z };
  const d = (u.x * v.x + u.y * v.y + u.z * v.z) / (Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z));
  return (Math.acos(Math.max(-1, Math.min(1, d))) * 180) / Math.PI;
};
// Noktanın üç atomla tanımlı düzleme uzaklığı
function planeDist(p, a, b, c) {
  const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const v = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
  const n = { x: u.y * v.z - u.z * v.y, y: u.z * v.x - u.x * v.z, z: u.x * v.y - u.y * v.x };
  const l = Math.hypot(n.x, n.y, n.z) || 1;
  return Math.abs(((p.x - a.x) * n.x + (p.y - a.y) * n.y + (p.z - a.z) * n.z) / l);
}
const line = (serial, name, resn, chain, resi, x, y, z, el, occ = 1, alt = ' ') =>
  'ATOM  ' + String(serial).padStart(5) + ' ' + (name.length < 4 ? ' ' + name : name).padEnd(4) + alt +
  resn.padStart(3) + ' ' + chain + String(resi).padStart(4) + '    ' +
  x.toFixed(3).padStart(8) + y.toFixed(3).padStart(8) + z.toFixed(3).padStart(8) +
  occ.toFixed(2).padStart(6) + '  0.00          ' + el.padStart(2);
const hydrogensOf = (atoms, resi, on) => atoms.filter((a) => a.el === 'H' && a.resi === resi && a.on === on);
const find = (atoms, resi, name) => atoms.find((a) => a.resi === resi && a.name === name);

describe('Protein hazırlama', () => {
  it('PDB okuma ve yazma: alanlar korunur, hidrojen H elementiyle yazılır', () => {
    const pdb = [
      line(1, 'N', 'ALA', 'B', 17, 1.111, 2.222, 3.333, 'N'),
      line(2, 'CA', 'ALA', 'B', 17, 2.5, 2.2, 3.3, 'C'),
      line(3, 'C', 'ALA', 'B', 17, 3.0, 3.6, 3.3, 'C'),
      line(4, 'O', 'ALA', 'B', 17, 4.2, 3.8, 3.3, 'O'),
    ].join('\n');
    const { atoms } = Prep.parse(pdb);
    assert.equal(atoms.length, 4);
    assert.equal(atoms[0].chain, 'B');
    assert.equal(atoms[0].resi, 17);
    assert.equal(atoms[0].el, 'N');
    assert.ok(Math.abs(atoms[0].x - 1.111) < 1e-6);
    const round = Prep.parse(Prep.toPdb(atoms)).atoms;
    assert.equal(round.length, 4);
    assert.deepEqual(round.map((a) => [a.name, a.chain, a.resi, a.el]), atoms.map((a) => [a.name, a.chain, a.resi, a.el]));
    // eklenen hidrojen satırı da doğru okunur
    const withH = Prep.toPdb(atoms.concat([{ rec: 'ATOM', het: false, name: 'H', alt: '', resn: 'ALA', chain: 'B', resi: 17, icode: '', x: 0.5, y: 2.2, z: 3.3, occ: 1, b: 0, el: 'H' }]));
    const back = Prep.parse(withH).atoms;
    assert.equal(back[4].el, 'H', 'element sütunu H');
    assert.equal(back[4].name, 'H');
  });

  it('inceleme: zincir, su, yabancı grup, metal ve kopukluk sayımı', () => {
    const i = Prep.inspect(FIX('ix-1azm.pdb'));
    assert.equal(i.chains.length, 1);
    assert.equal(i.chains[0].id, 'A');
    assert.equal(i.waters, 6, '6 su');
    assert.deepEqual(i.hetero, [{ resn: 'AZM', count: 13 }]);
    assert.equal(i.metals.length, 1);
    assert.equal(i.metals[0].el, 'ZN');
    assert.equal(i.polarH, 0, 'dosyada hidrojen yok');
    assert.ok(i.gaps.length > 0, 'kırpılmış yapıda zincir kopuklukları bulunur');
  });

  it('omurga N–H: uzunluk 1,01 Å, C–N–H açısı 110-130°, amid düzleminde', () => {
    const { atoms } = Prep.parse(FIX('ix-3poz.pdb'));
    const heavy = atoms.filter((a) => a.el !== 'H');
    const hs = Prep.addPolarH(heavy, { pH: 7.4 });
    const amide = hs.filter((h) => h.name === 'H');
    // kırpılmış cep yapısında kopukluk sonrası kalıntılar serbest N ucu sayılır (NH3), amid H'si olmaz
    assert.ok(amide.length > 40, `omurga H sayısı (${amide.length})`);
    let checked = 0;
    for (const h of amide) {
      const N = heavy.find((a) => a.resi === h.resi && a.chain === h.chain && a.name === 'N');
      const CA = heavy.find((a) => a.resi === h.resi && a.chain === h.chain && a.name === 'CA');
      const C = heavy.find((a) => a.resi === h.resi - 1 && a.chain === h.chain && a.name === 'C');
      if (!N || !CA || !C) continue;
      assert.ok(Math.abs(dist(N, h) - 1.01) < 1e-3, `N–H uzunluğu ${dist(N, h).toFixed(3)}`);
      const aCNH = angle(C, N, h);
      assert.ok(aCNH > 108 && aCNH < 132, `C–N–H açısı ${aCNH.toFixed(1)}°`);
      assert.ok(planeDist(h, C, N, CA) < 0.02, 'hidrojen amid düzleminde');
      checked++;
    }
    assert.ok(checked > 30, `denetlenen omurga hidrojeni (${checked})`);
  });

  it('TRP NE1 ve ARG NE: halka/düzlem içinde tek hidrojen', () => {
    const { atoms } = Prep.parse(FIX('ix-3poz.pdb'));
    const heavy = atoms.filter((a) => a.el !== 'H');
    const hs = Prep.addPolarH(heavy, { pH: 7.4 });
    const he1 = hs.filter((h) => h.name === 'HE1' && h.resn === 'TRP');
    assert.ok(he1.length >= 1, 'TRP NE1 hidrojeni');
    for (const h of he1) {
      const NE1 = heavy.find((a) => a.resi === h.resi && a.name === 'NE1');
      const CD1 = heavy.find((a) => a.resi === h.resi && a.name === 'CD1');
      const CE2 = heavy.find((a) => a.resi === h.resi && a.name === 'CE2');
      assert.ok(Math.abs(dist(NE1, h) - 1.01) < 1e-3);
      assert.ok(planeDist(h, CD1, NE1, CE2) < 0.02, 'halka düzleminde');
      assert.ok(angle(CD1, NE1, h) > 115 && angle(CD1, NE1, h) < 135, 'CD1–NE1–H ≈ 125°');
    }
    const arg = hs.filter((h) => h.name === 'HE' && h.resn === 'ARG');
    assert.ok(arg.length >= 1, 'ARG NE hidrojeni');
    // guanidin NH2'leri: her birinde iki hidrojen
    const nh1 = hs.filter((h) => h.resn === 'ARG' && /^HH1/.test(h.name));
    assert.equal(nh1.length, arg.length * 2, 'her ARG için NH1 üzerinde iki hidrojen');
  });

  it('LYS NZ: üç hidrojen, 109,5° tetrahedral', () => {
    const { atoms } = Prep.parse(FIX('ix-3poz.pdb'));
    const heavy = atoms.filter((a) => a.el !== 'H');
    const hs = Prep.addPolarH(heavy, { pH: 7.4 });
    const byRes = new Map();
    for (const h of hs) if (h.resn === 'LYS' && /^HZ/.test(h.name)) {
      if (!byRes.has(h.resi)) byRes.set(h.resi, []);
      byRes.get(h.resi).push(h);
    }
    assert.ok(byRes.size >= 1, 'en az bir LYS');
    for (const [resi, list] of byRes) {
      assert.equal(list.length, 3, `LYS${resi} NZ üzerinde 3 hidrojen`);
      const NZ = heavy.find((a) => a.resi === resi && a.name === 'NZ');
      const CE = heavy.find((a) => a.resi === resi && a.name === 'CE');
      for (const h of list) {
        assert.ok(Math.abs(dist(NZ, h) - 1.01) < 1e-3);
        const a = angle(CE, NZ, h);
        assert.ok(Math.abs(a - 109.5) < 1.5, `CE–NZ–H açısı ${a.toFixed(1)}°`);
      }
      const a12 = angle(list[0], NZ, list[1]);
      assert.ok(Math.abs(a12 - 109.5) < 3, `H–NZ–H açısı ${a12.toFixed(1)}°`);
    }
  });

  it('TYR OH: hidroksil hidrojeni halka düzleminde', () => {
    const { atoms } = Prep.parse(FIX('ix-3poz.pdb'));
    const heavy = atoms.filter((a) => a.el !== 'H');
    const hs = Prep.addPolarH(heavy, { pH: 7.4 }).filter((h) => h.name === 'HH');
    assert.ok(hs.length >= 2, 'TYR hidroksilleri');
    for (const h of hs) {
      const OH = heavy.find((a) => a.resi === h.resi && a.name === 'OH');
      const CZ = heavy.find((a) => a.resi === h.resi && a.name === 'CZ');
      const CE1 = heavy.find((a) => a.resi === h.resi && a.name === 'CE1');
      assert.ok(Math.abs(dist(OH, h) - 0.97) < 1e-3, 'O–H 0,97 Å');
      assert.ok(Math.abs(angle(CZ, OH, h) - 109.5) < 1.5, 'CZ–OH–H ≈ 109,5°');
      assert.ok(planeDist(h, CE1, CZ, OH) < 0.02, 'halka düzleminde');
    }
  });

  it('dönebilen O–H komşu alıcıya yönelir (SER)', () => {
    // SER: CB–OG; OG'nin 2,8 Å yanında bir alıcı (karbonil O) → hidrojen ona bakmalı
    const pdb = [
      line(1, 'N', 'SER', 'A', 1, 0, 0, 0, 'N'),
      line(2, 'CA', 'SER', 'A', 1, 1.46, 0, 0, 'C'),
      line(3, 'C', 'SER', 'A', 1, 2.0, 1.42, 0, 'C'),
      line(4, 'O', 'SER', 'A', 1, 3.6, 2.2, -0.9, 'O'), // omurga karbonili uzakta (yapay iç H-bağı olmasın)
      line(5, 'CB', 'SER', 'A', 1, 2.0, -0.8, 1.15, 'C'),
      line(6, 'OG', 'SER', 'A', 1, 3.42, -0.8, 1.15, 'O'),
      line(7, 'O', 'HOH', 'A', 9, 5.6, -1.9, 1.15, 'O'), // tek alıcı: OG'den 2,44 Å
    ].join('\n');
    const { atoms } = Prep.parse(pdb);
    const hs = Prep.addPolarH(atoms, { pH: 7.4 });
    const h = hs.find((x) => x.name === 'HG');
    assert.ok(h, 'SER hidroksil hidrojeni');
    const OG = find(atoms, 1, 'OG');
    const acc = atoms[6];
    const aOHA = angle(h, OG, acc); // O–H yönü ile alıcı yönü arasındaki sapma: küçük olmalı
    assert.ok(aOHA < 48, `hidrojen alıcıya yönelmiş (sapma ${aOHA.toFixed(1)}°)`);
    const dHA = dist(h, acc);
    assert.ok(dHA < dist(OG, acc), 'hidrojen alıcıya ağır atomdan daha yakın');
  });

  it('HIS tautomeri: alıcı ND1 yanındaysa HID, NE2 yanındaysa HIE', () => {
    // İmidazol halkası + seçilen azota 2,8-2,9 Å uzaklıkta bir alıcı (su)
    const ring = (ax, ay, az) => [
      line(1, 'N', 'HIS', 'A', 1, 0, 0, 0, 'N'),
      line(2, 'CA', 'HIS', 'A', 1, 1.46, 0, 0, 'C'),
      line(3, 'C', 'HIS', 'A', 1, 2.0, 1.42, 0, 'C'),
      line(4, 'O', 'HIS', 'A', 1, 3.2, 1.6, 0, 'O'),
      line(5, 'CB', 'HIS', 'A', 1, 2.0, -0.8, 1.2, 'C'),
      line(6, 'CG', 'HIS', 'A', 1, 3.5, -0.8, 1.2, 'C'),
      line(7, 'ND1', 'HIS', 'A', 1, 4.3, -0.9, 2.3, 'N'),
      line(8, 'CD2', 'HIS', 'A', 1, 4.4, -0.7, 0.2, 'C'),
      line(9, 'CE1', 'HIS', 'A', 1, 5.6, -0.85, 1.9, 'C'),
      line(10, 'NE2', 'HIS', 'A', 1, 5.7, -0.7, 0.6, 'N'),
      line(11, 'O', 'HOH', 'A', 9, ax, ay, az, 'O'),
    ].join('\n');
    const near1 = Prep.parse(ring(4.9, -0.9, 5.1)).atoms; // ND1'e 2,86 Å
    const near2 = Prep.parse(ring(8.5, -0.7, 0.3)).atoms; // NE2'ye 2,82 Å
    const s1 = Prep.states(near1, { pH: 7.4 }).find((s) => s.resn === 'HIS');
    const s2 = Prep.states(near2, { pH: 7.4 }).find((s) => s.resn === 'HIS');
    assert.equal(s1.state, 'HID', 'ND1 yakınında alıcı → HID');
    assert.equal(s2.state, 'HIE', 'NE2 yakınında alıcı → HIE');
    const h1 = Prep.addPolarH(near1, { pH: 7.4 }).filter((h) => h.resn === 'HIS');
    assert.ok(h1.some((h) => h.name === 'HD1'), 'HID → ND1 üzerinde hidrojen');
    assert.ok(!h1.some((h) => h.name === 'HE2'), 'HID → NE2 hidrojeni yok');
    // elle HIP: iki azot da protonlanır, yük +1
    const hip = Prep.addPolarH(near1, { pH: 7.4, states: Prep.states(near1, { pH: 7.4, states: { 'A|1|': 'HIP' } }) });
    assert.ok(hip.some((h) => h.name === 'HD1') && hip.some((h) => h.name === 'HE2'), 'HIP → iki hidrojen');
    const st = Prep.states(near1, { pH: 7.4, states: { 'A|1|': 'HIP' } }).find((s) => s.resn === 'HIS');
    assert.equal(st.charge, 1, 'HIP yükü +1');
  });

  it('pH durumları: ASP/GLU/LYS/CYS ve disülfit', () => {
    const asp = [
      line(1, 'N', 'ASP', 'A', 1, 0, 0, 0, 'N'),
      line(2, 'CA', 'ASP', 'A', 1, 1.46, 0, 0, 'C'),
      line(3, 'C', 'ASP', 'A', 1, 2.0, 1.42, 0, 'C'),
      line(4, 'O', 'ASP', 'A', 1, 3.2, 1.6, 0, 'O'),
      line(5, 'CB', 'ASP', 'A', 1, 2.0, -0.8, 1.2, 'C'),
      line(6, 'CG', 'ASP', 'A', 1, 3.5, -0.8, 1.2, 'C'),
      line(7, 'OD1', 'ASP', 'A', 1, 4.1, -0.1, 2.0, 'O'),
      line(8, 'OD2', 'ASP', 'A', 1, 4.1, -1.5, 0.4, 'O'),
    ].join('\n');
    const atoms = Prep.parse(asp).atoms;
    const at74 = Prep.states(atoms, { pH: 7.4 })[0];
    const at30 = Prep.states(atoms, { pH: 3.0 })[0];
    assert.equal(at74.state, 'ASP');
    assert.equal(at74.charge, -1, 'pH 7,4: karboksilat −1');
    assert.equal(at30.state, 'ASH', 'pH 3: protonlanmış');
    assert.equal(Prep.addPolarH(atoms, { pH: 7.4 }).filter((h) => h.name === 'HD2').length, 0, 'yüklüyken OD2 hidrojeni yok');
    assert.equal(Prep.addPolarH(atoms, { pH: 3.0 }).filter((h) => h.name === 'HD2').length, 1, 'ASH → OD2 hidrojeni');
    // disülfit: iki CYS, SG–SG 2,05 Å
    const cys = [
      line(1, 'N', 'CYS', 'A', 1, 0, 0, 0, 'N'), line(2, 'CA', 'CYS', 'A', 1, 1.46, 0, 0, 'C'),
      line(3, 'C', 'CYS', 'A', 1, 2.0, 1.42, 0, 'C'), line(4, 'O', 'CYS', 'A', 1, 3.2, 1.6, 0, 'O'),
      line(5, 'CB', 'CYS', 'A', 1, 2.0, -0.8, 1.2, 'C'), line(6, 'SG', 'CYS', 'A', 1, 3.8, -0.8, 1.2, 'S'),
      line(7, 'N', 'CYS', 'A', 2, 10, 0, 0, 'N'), line(8, 'CA', 'CYS', 'A', 2, 11.46, 0, 0, 'C'),
      line(9, 'C', 'CYS', 'A', 2, 12.0, 1.42, 0, 'C'), line(10, 'O', 'CYS', 'A', 2, 13.2, 1.6, 0, 'O'),
      line(11, 'CB', 'CYS', 'A', 2, 7.6, -0.8, 1.2, 'C'), line(12, 'SG', 'CYS', 'A', 2, 5.85, -0.8, 1.2, 'S'),
    ].join('\n');
    const ca = Prep.parse(cys).atoms;
    const cs = Prep.states(ca, { pH: 7.4 });
    assert.ok(cs.every((s) => s.state === 'CYX'), 'SG–SG 2,05 Å → disülfit (CYX)');
    assert.equal(Prep.addPolarH(ca, { pH: 7.4 }).filter((h) => h.name === 'HG').length, 0, 'disülfitte S–H yok');
  });

  it('hazırlama: su/yabancı grup/zincir seçimi ve günlük', () => {
    const t = FIX('ix-1azm.pdb');
    const drop = Prep.prepare(t, { waters: 'drop' });
    assert.ok(!/HOH/.test(drop.pdb), 'su atıldı');
    assert.ok(!/AZM/.test(drop.pdb), 'ligand atıldı');
    assert.ok(/ZN/.test(drop.pdb), 'metal tutuldu');
    assert.ok(drop.log.some((l) => /su atıldı/.test(l)) && drop.log.some((l) => /polar hidrojen/.test(l)), 'günlük');
    const keep = Prep.prepare(t, { waters: 'keep', waterH: true, hetero: 'keep' });
    assert.ok(/HOH/.test(keep.pdb) && /AZM/.test(keep.pdb), 'su ve ligand tutuldu');
    assert.ok(keep.atoms.filter((a) => a.el === 'H' && a.resn === 'HOH').length === 12, 'her suya iki hidrojen');
    // cebe yakın sular
    const azmO = Prep.parse(t).atoms.find((a) => a.resn === 'AZM');
    const near = Prep.prepare(t, { waters: 'pocket', pocket: { center: azmO, radius: 5 } });
    const nw = near.atoms.filter((a) => a.resn === 'HOH' && a.el === 'O').length;
    assert.ok(nw > 0 && nw < 6, `cebe yakın sular tutuldu (${nw}/6)`);
    // zincir seçimi: olmayan zincir → protein kalmaz
    const other = Prep.prepare(t, { chain: 'Z' });
    assert.equal(other.atoms.filter((a) => !a.het).length, 0, 'seçilmeyen zincir atılır');
  });

  it('alternatif konum: en yüksek işgal tutulur', () => {
    const pdb = [
      line(1, 'N', 'SER', 'A', 1, 0, 0, 0, 'N', 1),
      line(2, 'CA', 'SER', 'A', 1, 1.46, 0, 0, 'C', 1),
      line(3, 'C', 'SER', 'A', 1, 2.0, 1.42, 0, 'C', 1),
      line(4, 'O', 'SER', 'A', 1, 3.2, 1.6, 0, 'O', 1),
      line(5, 'CB', 'SER', 'A', 1, 2.0, -0.8, 1.15, 'C', 0.4, 'A'),
      line(6, 'CB', 'SER', 'A', 1, 2.1, -0.9, 1.25, 'C', 0.6, 'B'),
      line(7, 'OG', 'SER', 'A', 1, 3.42, -0.8, 1.15, 'O', 1),
    ].join('\n');
    const r = Prep.prepare(pdb, { altloc: 'highest', addH: false });
    const cb = r.atoms.filter((a) => a.name === 'CB');
    assert.equal(cb.length, 1, 'tek CB kalır');
    assert.ok(Math.abs(cb[0].x - 2.1) < 1e-6, 'işgali yüksek olan (B) tutulur');
    assert.equal(cb[0].alt, '', 'altloc harfi temizlenir');
    assert.equal(r.counts.altloc, 1);
  });

  it('reseptör PDBQT: polar hidrojenler HD olur, verici sayısı 0 → 40+', () => {
    const t = FIX('ix-1azm.pdb');
    const before = DockPrep.receptorPDBQT(t, { excludeLigand: 'AZM' });
    assert.equal(before.donors, 0, 'hidrojensiz yapıda verici yok (motorun kuralı)');
    const prep = Prep.prepare(t, { waters: 'drop' });
    const after = DockPrep.receptorPDBQT(prep.pdb, {});
    assert.ok(after.donors >= 40, `hazırlıktan sonra verici sayısı (${after.donors})`);
    assert.ok(after.hydrogens >= 55, `HD sayısı (${after.hydrogens})`);
    // tür sütunu 78-79, koordinatlar 31-54 (motorun ayrıştırıcısı bu sütunları okur)
    const lines = after.pdbqt.split('\n').filter((l) => l.startsWith('ATOM'));
    for (const l of lines.slice(0, 40)) {
      assert.ok(/^[A-Za-z]/.test(l.slice(77, 79).trim()), 'tür sütunu dolu');
      assert.ok(Number.isFinite(parseFloat(l.slice(30, 38))), 'x sütunu sayı');
    }
    // THR199 hidroksili verici olmalı (sülfonamid bağlanmasında rol alır)
    const thr = lines.filter((l) => l.slice(17, 20).trim() === 'THR' && l.slice(22, 26).trim() === '199');
    assert.ok(thr.some((l) => l.slice(12, 16).trim() === 'HG1' && l.slice(77, 79).trim() === 'HD'), 'THR199 OG1 hidrojeni HD');
    // zincir kimliği korunur
    assert.ok(lines.every((l) => l.slice(21, 22) === 'A'), 'zincir kimliği yazılır');
  });

  it('reseptör PDBQT: su ve metal seçenekleri', () => {
    const t = FIX('ix-1azm.pdb');
    const prep = Prep.prepare(t, { waters: 'keep', waterH: true });
    const withW = DockPrep.receptorPDBQT(prep.pdb, { keepWaters: true });
    assert.ok(/HOH/.test(withW.pdbqt), 'su tutulabilir');
    const noW = DockPrep.receptorPDBQT(prep.pdb, { keepWaters: false });
    assert.ok(!/HOH/.test(noW.pdbqt), 'su atılabilir');
    const noMetal = DockPrep.receptorPDBQT(prep.pdb, { keepMetals: false });
    assert.ok(!/ZN/.test(noMetal.pdbqt), 'metal atılabilir');
    assert.ok(/ZN/.test(noW.pdbqt), 'metal varsayılanda tutulur');
  });
});
