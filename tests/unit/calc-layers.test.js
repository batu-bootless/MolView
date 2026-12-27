'use strict';
/*
 * Katmanlı hesap (js/calc-layers.js): katman tanımı ve kesilen bağlar, doğrulama, sürücüye giden düzey, süre, saklama,
 * dış nokta yükler, sonuç; protein cebinden küme (ligandın bağ mertebeleri bilinen formüllerle).
 */
const test = require('node:test');
const assert = require('node:assert/strict');

require('../../js/data/basis-table.js');
require('../../js/data/isotopes.js');
require('../../js/data/solvents.js');
require('../../js/qm-units.js');
const L = require('../../js/calc-layers.js');
const S = require('../../js/calc-setup.js');
const C = require('../../js/calc-corr.js');
const D = require('../../js/calc-data.js');
const P = require('../../js/protein.js');
const { packRecord } = require('../helpers/data');
const { parsePDB } = require('../helpers/pdb');
const { validateJob } = require('../../electron/qm/jobs');

// Bütan-1-ol: CH3–CH2–CH2–CH2–OH (tam açık zincir, ideal açılar)
function butanol() {
  const atoms = [];
  const t = (109.47 / 2) * Math.PI / 180;
  const chain = ['C', 'C', 'C', 'C', 'O'];
  let x = 0;
  chain.forEach((e, i) => { atoms.push([e, x, i % 2 ? 0.88 : 0, 0]); x += 1.54 * Math.sin(t); });
  const H = (i, dx, dy, dz) => { const n = Math.hypot(dx, dy, dz); atoms.push(['H', atoms[i][1] + 1.09 * dx / n, atoms[i][2] + 1.09 * dy / n, atoms[i][3] + 1.09 * dz / n]); };
  for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1; H(i, 0, 0.58 * s, 0.82); H(i, 0, 0.58 * s, -0.82); }
  H(0, -0.94, 0.33, 0);
  H(4, 0.94, 0.33, 0);
  return { atoms, charge: 0, mult: 1, title: 'Bütanol' };
}
const MOL = butanol();                     // 1–4 C, 5 O, 6–13 H (C başına 2), 14 H (C1), 15 H (O)
const HIGH = '4, 5, 12, 13, 15';           // CH2OH
const model = (o = {}) => ({ ...S.defaultModel(), charge: 0, mult: 1, method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-svp', jobType: 'opt', layersOn: true, layHigh: HIGH, ...o });
const errs = (m, mol = MOL) => S.validate(m, mol).errors.map((e) => e.msg).join(' | ');
const warns = (m, mol = MOL) => S.validate(m, mol).warnings.map((e) => e.msg).join(' | ');

test('katmanlar: kesilen bağ, bağ atomu hidrojeni ve modelin boyu', () => {
  assert.equal(L.bonds(MOL.atoms).length, 14);
  const l = L.layersOf(model(), MOL);
  assert.deepEqual(l.errors, []);
  assert.equal(l.high.length, 5);
  assert.equal(l.low.length, 10);
  assert.deepEqual(l.cuts, [{ inner: 3, outer: 2, layer: 'high', hydrogen: false, double: false }]);
  const m = L.modelMol(model(), MOL);
  assert.equal(S.formula(m.atoms.map((a) => a[0])), 'CH4O');
  const h = m.atoms[5];
  const d = Math.hypot(h[1] - MOL.atoms[3][1], h[2] - MOL.atoms[3][2], h[3] - MOL.atoms[3][3]);
  assert.ok(d > 1.02 && d < 1.12, `bağ atomu ${d}`);
});

test('üç katman, çakışma, boş ve taşan seçim, X–H kesimi', () => {
  const l = L.layersOf(model({ layMid: '3, 10, 11' }), MOL);
  assert.deepEqual([l.high.length, l.mid.length, l.low.length], [5, 3, 7]);
  assert.deepEqual(l.cuts.map((c) => `${c.layer}:${c.inner + 1}-${c.outer + 1}`), ['high:4-3', 'mid:3-2']);
  assert.match(errs(model({ layMid: '3, 4' })), /hem yüksek hem orta/);
  assert.match(errs(model({ layHigh: '' })), /en az bir atom/);
  assert.match(errs(model({ layHigh: '1-99' })), /Yüksek katman/);
  assert.match(errs(model({ layHigh: '1-15' })), /Düşük katmanda atom kalmadı/);
  assert.match(warns(model({ layHigh: '4, 5, 12, 13' })), /X–H bağından/);
});

test('doğrulama: katman çokluğu, iş türü, gömme, çözücü', () => {
  assert.equal(errs(model()), '');
  const rad = S.validate(model({ layHigh: '5, 15', layMult: 2 }), MOL);
  assert.deepEqual(rad.errors.map((e) => e.fix), [{ layMult: 1 }]);
  const td = S.validate(model({ jobType: 'td' }), MOL);
  assert.deepEqual(td.errors.map((e) => e.fix), [{ layersOn: false }]);
  assert.match(errs(model({ method: 'gfn2', layEmbed: 'charge' })), /Elektronik gömme/);
  assert.equal(errs(model({ layEmbed: 'charge' })), '');
  assert.match(errs(model({ layLow: 'pm7', laySolvent: 'water' })), /GFN ailesinden/);
  assert.match(errs(model({ raman: true })), /Raman/);
  // Yüksek katmanın temel seti yalnız kendi elementlerini kapsamalı; temel fonksiyon sayısı da onundur
  assert.equal(S.validate(model(), MOL).nbf, D.basisFunctions('def2-svp', ['C', 'O', 'H', 'H', 'H', 'H']));
});

test('sürücüye giden iş: düzey, çözücü, etiket; ana süreç doğrulaması', () => {
  const m = model({ layMid: '3, 10, 11', layEmbed: 'charge', layCharge: 0, laySolvent: 'water', layLow: 'gfn2', layMidLevel: 'pbe', solvent: { model: 'smd', name: 'water' } });
  const spec = S.buildSpec(m, MOL);
  const o = spec.steps[0].level.oniom;
  assert.deepEqual(o.high, [4, 5, 12, 13, 15]);
  assert.deepEqual(o.mid, [3, 10, 11]);
  assert.equal(o.low_level.method, 'gfn2');
  assert.equal(o.mid_level.xc, 'pbe');
  assert.equal(o.embed, 'charge');
  assert.equal(o.charge, 0);
  assert.equal('mult' in o, false);
  assert.deepEqual(spec.steps[0].solvent, { model: 'alpb', name: 'water' });
  assert.equal(S.methodLabel(m), 'ONIOM(B3LYP-D3(BJ)/def2-SVP : PBE-D3(BJ)/def2-SVP : GFN2)-EE');
  assert.doesNotThrow(() => validateJob(spec));
  const back = L.setupFromLevel(spec.steps[0].level);
  assert.deepEqual([back.layHigh, back.layMid, back.layLow, back.layMidLevel, back.layEmbed], ['4, 5, 12, 13, 15', '3, 10, 11', 'gfn2', 'pbe', 'charge']);
  // Yarı-ampirik yüksek katman da olur
  assert.deepEqual(S.levelOf(model({ method: 'gfn2' })).oniom.high, [4, 5, 12, 13, 15]);
  // Kapalıyken düzeyde iz kalmaz
  assert.equal(S.levelOf(model({ layersOn: false })).oniom, undefined);
});

test('süre: katmanlı hesap bütün molekülün yüksek düzey hesabından kısa', () => {
  const big = { atoms: [], charge: 0, mult: 1 };
  for (let k = 0; k < 8; k++) MOL.atoms.forEach((a) => big.atoms.push([a[0], a[1], a[2], a[3] + 5 * k]));
  const on = S.estimate(model(), big);
  const off = S.estimate(model({ layersOn: false }), big);
  assert.ok(on.seconds < off.seconds / 5, `${on.seconds} / ${off.seconds}`);
  assert.ok(on.seconds > S.estimate(model({ layersOn: false }), L.modelMol(model(), big)).seconds);
  // Kuvvet alanı süreç içinden çağrılamıyorsa (Windows) yalnız iyileştirme uzar
  const t = (o, win) => S.estimate(model({ layLow: 'gfnff', ...o }), big, { threads: 4, win }).seconds;
  assert.ok(t({ jobType: 'opt' }, true) > t({ jobType: 'opt' }, false) + 20);
  assert.equal(t({ jobType: 'sp' }, true), t({ jobType: 'sp' }, false));
});

test('şablon ve yeni molekül: yapıya özgü katmanlar taşınmaz', () => {
  const t = S.cleanUserTemplate({ name: 'x', setup: S.pickSetup(model({ layLow: 'pm7', layEmbed: 'charge' })) });
  assert.equal(t.setup.layLow, 'pm7');
  assert.equal(t.setup.layEmbed, 'charge');
  assert.equal(t.setup.layHigh, undefined);
  assert.equal(S.applyTemplate(model(), t).layersOn, false);
  const m = model({ points: '0 0 5 1' });
  L.resetStructure(m);
  assert.deepEqual([m.layersOn, m.layHigh, m.points], [false, '', '']);
});

test('dış nokta yükler: okuma, denetim, iş tanımı', () => {
  const p = L.parsePoints('# başlık\n1 2 3 -0.5\n1,5; 2; 3; 0,25\n\n');
  assert.deepEqual(p, { rows: [[1, 2, 3, -0.5], [1.5, 2, 3, 0.25]], error: null });
  assert.match(L.parsePoints('1 2 3').error, /1\. satır/);
  const m = model({ layersOn: false, points: '0 0 5 1\n0 0 6 -1' });
  assert.equal(errs(m), '');
  const spec = S.buildSpec(m, MOL);
  assert.deepEqual(spec.steps[0].options.point_charges, [[0, 0, 5, 1], [0, 0, 6, -1]]);
  assert.equal('points' in spec.setup, false);
  assert.equal(S.setupOfJob(spec).points, '0 0 5 1\n0 0 6 -1');
  assert.match(errs({ ...m, solvent: { model: 'smd', name: 'water' } }), /örtük çözücüyle/);
  assert.match(errs({ ...m, points: '0 0 0.05 1' }), /atomun üstünde/);
  assert.match(errs({ ...m, jobType: 'casscf' }), /Bu iş türü dış nokta/);
  assert.match(warns({ ...m, method: 'gfn2' }), /yalnız HF, DFT/);
});

test('çevre seçimi: komşu küçük moleküller bölünmez', () => {
  const at = [['O', 0, 0, 0], ['H', 0.96, 0, 0], ['H', -0.24, 0.93, 0], ['O', 2.9, 0, 0], ['H', 3.3, 0.8, 0], ['H', 3.3, -0.8, 0], ['O', 9, 0, 0], ['H', 9.9, 0, 0], ['H', 8.7, 0.9, 0]];
  assert.deepEqual(L.around(at, [0, 1, 2], 2.5), [0, 1, 2, 3, 4, 5]);
});

test('sonuç: özet satırı ve sekme verisi', () => {
  const st = { natoms: 15, energy: { total_Eh: -1 }, oniom: { layers: { high: [4, 5], mid: [3] }, embed: 'charge', npoint: 9, levels: {}, energies_Eh: {}, links: [] } };
  const rec = { result: { steps: [{ type: 'opt' }, st] } };
  assert.equal(L.extract(rec), st);
  const r = L.summaryRows(rec)[0];
  assert.equal(r.value, '2 + 1 / 15');
  assert.match(r.detail, /9 nokta yük/);
  assert.equal(L.extract({ result: { steps: [{}] } }), null);
});

// Yayımlanmış formüller (nötr molekül; karboksilat hidrojenleri düşülür)
const LIGANDS = [['1HSG', 'C36H47N5O4', 0], ['1M17', 'C22H23N3O4', 0], ['1STP', 'C10H15N2O3S', -1], ['4DFR', 'C20H20N8O5', -2], ['1IEP', 'C29H31N7O', 0]];
test('protein cebi: metal çevresi, hem, kovalent şeker ve amin oksit', () => {
  const cut = (id, key) => {
    const atoms = parsePDB(packRecord(`pdb:${id}`).data);
    const lig = P.ligandInstances(atoms).find((l) => (key ? l.key.startsWith(key) : /^HEM$/.test(String(l.resn).trim())));
    return L.pocketCluster(atoms, lig, { cutoff: 4.5 });
  };
  const count = (c, el) => c.high.filter((i) => c.atoms[i][0] === el).length;
  const gap = (a, b) => Math.hypot(a[1] - b[1], a[2] - b[2], a[3] - b[3]);
  // Hem b: C34H30FeN4O4²⁻ (propiyonatlar yüklü). 4HHB ve 1MBN'nin kaba uzaklıklarında da
  for (const id of ['4HHB', '1A6M', '1MBN']) {
    const c = cut(id);
    assert.ok(c.notes.includes('Liganda 30 hidrojen eklendi (yükü -2)') && c.ligandCharge === -2, `${id}: ${c.notes}`);
    assert.ok(count(c, 'N') >= 6, `${id}: demire bağlı histidinin yan zinciri yüksek katmanda`);
    assert.ok(!L.layersOf({ ...S.defaultModel(), layersOn: true, layHigh: C.rangeText(c.high) }, { atoms: c.atoms }).cuts.some((k) => [k.inner, k.outer].some((i) => c.atoms[i][0] === 'Fe')), `${id}: demirin bağı kesilmez`);
    const fe = c.atoms.find((a) => a[0] === 'Fe');
    for (const h of c.atoms.filter((a) => a[0] === 'H')) assert.ok(gap(fe, h) > 2.25, `${id}: demire bakan hidrojen ${gap(fe, h).toFixed(2)}`);
  }
  // Dosyadan hidrojenli gelen, komşusuna kovalent bağlı şeker yüksüzdür
  assert.equal(cut('1IGT', 'E|1|').ligandCharge, 0);
  // Sisteine tiyoester bağlı palmitat: S yalnız C1'e bağlanır, elektron sayısı çift kalır
  const plm = cut('2RH1', 'A|415|');
  assert.equal(S.electrons(plm.atoms.map((a) => a[0]), plm.charge) % 2, 0);
  // Dosyada iki azotu da hidrojenli histidin (1FKB His87) +1 yüklüdür
  const fkb = cut('1FKB', 'A|108|');
  assert.equal(S.electrons(fkb.atoms.map((a) => a[0]), fkb.charge) % 2, 0);
  // DNA: her fosfat −1, bazlar aromatik, şeker–fosfat omurgası yerinde. Ayrı duran nükleotit 13 hidrojenlidir (dCMP⁻, dGMP⁻);
  // üçü art arda olduğundan iki bağın her biri ikişer hidrojen eksiltir
  const dna = cut('2DCG', 'A|14|');
  assert.equal(dna.charge, -3);
  assert.equal(dna.atoms.filter((a) => a[0] === 'H').length, 26 + 3 * 13 - 4 + 2 * dna.waters);
  assert.ok(dna.frozen.length >= 24 && dna.frozen.every((i) => /^[CPO]$/.test(dna.atoms[i][0])));
  // Tek Mn²⁺: altılı durum, elektron sayısı tek. AP5A'nın uzun ölçülmüş P–O köprüsü kopuk sayılmaz (beş fosfat, −5)
  const trna = cut('1EHZ', 'A|16|');
  assert.deepEqual([trna.mult, S.electrons(trna.atoms.map((a) => a[0]), trna.charge) % 2], [6, 1]);
  assert.equal(cut('1AKE', 'A|215|').ligandCharge, -5);
  // Lauril dimetilamin oksit: C14H31NO, N⁺–O⁻
  const o = cut('1PRC', 'H|616|');
  assert.deepEqual([count(o, 'C'), count(o, 'H'), o.ligandCharge], [14, 31, 0]);
  // Aspartik proteaz: iki katalitik Asp tek protonu paylaşır; metal bağlayan karboksilatlar yüklü kalır
  const hiv = cut('1HSG', 'B|902|');
  assert.equal(hiv.charge, -3);
  assert.ok(hiv.notes.some((x) => /ortak proton/.test(x)), hiv.notes.join());
  // ATP⁴⁻ · 2 Mn²⁺ (yüksek spinli, d⁵) ve onları tutan Asp184 (−1), Asn171 yan zincirleri birlikte
  const atp = cut('1ATP', 'E|355|');
  assert.ok(!atp.notes.some((x) => /ortak proton/.test(x)));
  assert.deepEqual([count(atp, 'Mn'), atp.ligandCharge, atp.mult, hiv.mult], [2, -1, 11, 1]);
  // Kalıntıların bütün omurgası kristaldeki yerinde tutulur
  const m = cut('1STP', 'A|300');
  assert.ok(m.frozen.length >= 3.5 * m.residues && m.frozen.every((i) => !m.high.includes(i) && m.atoms[i][0] !== 'H'));
});

test('protein cebi: ligandın bağ mertebeleri formülü verir; küme bütün, çakışmasız ve kapalı kabuk', () => {
  for (const [id, formula, q] of LIGANDS) {
    const atoms = parsePDB(packRecord(`pdb:${id}`).data);
    const lig = P.ligandInstances(atoms).find((l) => !l.ion);
    const c = L.pocketCluster(atoms, lig, { cutoff: 4.5 });
    assert.equal(S.formula(c.high.map((i) => c.atoms[i][0])), formula, id);
    assert.equal(c.ligandCharge, q, id);
    assert.equal(S.electrons(c.atoms.map((a) => a[0]), c.charge) % 2, 0, `${id} elektron sayısı`);
    let min = 9;
    for (let i = 0; i < c.atoms.length; i++) for (let j = 0; j < i; j++) min = Math.min(min, Math.hypot(...[1, 2, 3].map((k) => c.atoms[i][k] - c.atoms[j][k])));
    assert.ok(min > 0.93, `${id} en kısa uzaklık ${min}`);
    assert.ok(c.frozen.length >= 40 && c.frozen.every((i) => /^[CNO]$/.test(c.atoms[i][0])), id);
    assert.equal(C.components(c.atoms).filter((x) => x.some((i) => c.high.includes(i))).length, 1, id);
    const m = { ...S.defaultModel(), method: 'dft', xc: 'pbe', basis: 'def2-svp', disp: 'd3bj', charge: c.charge, mult: 1, jobType: 'opt', layersOn: true, layHigh: C.rangeText(c.high), layLow: 'gfnff', layCharge: c.ligandCharge };
    assert.equal(errs(m, { atoms: c.atoms, charge: c.charge, mult: 1 }), '', id);
  }
});

test('ligandın hidrojenleri: tamsa olduğu gibi alınır ve yük hidrojen sayısından çıkar; kenetlenme pozu kristal ligandın yerini alır', () => {
  const atoms = parsePDB(packRecord('pdb:1STP').data);
  const lig = P.ligandInstances(atoms).find((l) => !l.ion);
  const a = L.pocketCluster(atoms, lig, { cutoff: 4.5 });
  // Hidrojenleri tamamlanmış ligand (nötr asit: bir hidrojen fazla) aynı yerde
  const names = a.high.map((i) => a.atoms[i]);
  const withH = names.map((x, i) => ({ atom: `${x[0]}${i}`, elem: x[0], x: x[1], y: x[2], z: x[3], resn: 'BTN', chain: 'A', resi: 300, inscode: '', hetflag: true }));
  const rest = atoms.filter((x) => P.resKey(x) !== lig.key);
  const b = L.pocketCluster([...rest, ...withH], { key: P.resKey(withH[0]), atoms: withH.filter((x) => x.elem !== 'H') }, { cutoff: 4.5 });
  assert.equal(b.high.length, a.high.length);
  assert.equal(b.ligandCharge, -1);
  assert.equal(b.charge, a.charge);
  assert.equal(b.atoms.length, a.atoms.length);
  const pose = withH.filter((x) => x.elem !== 'H' || withH.some((o) => /[NO]/.test(o.elem) && Math.hypot(o.x - x.x, o.y - x.y, o.z - x.z) < 1.15)).map(({ elem, x, y, z }) => ({ elem, x: x + 0.2, y, z }));
  assert.ok(pose.some((x) => x.elem === 'H') && pose.length < withH.length);
  const d = L.dockedCluster(atoms, pose, { cutoff: 4.5 });
  assert.equal(S.formula(d.high.map((i) => d.atoms[i][0])), 'C10H15N2O3S');
  assert.equal(C.components(d.atoms).filter((x) => x.some((i) => d.high.includes(i))).length, 1);
});

test('bağ mertebesi: beşli aromatik halkadaki CH karbonları doymuş sayılmaz', () => {
  const ring = (el, r) => el.map((e, k) => ({ el: e, x: r * Math.cos((k * 2 * Math.PI) / 5), y: r * Math.sin((k * 2 * Math.PI) / 5), z: 0 }));
  const Bd = require('../../js/builder3d.js');
  const L = require('../../js/calc-layers.js');
  const imidazole = L.perceiveBonds(Bd.fromAtoms(ring(['N', 'C', 'N', 'C', 'C'], 1.155)));        // bağlar ≈ 1,36 Å
  assert.strictEqual(imidazole.bonds.filter((b) => b.o === 2).length, 2);
  assert.deepStrictEqual(imidazole.atoms.map((_, i) => Bd.implicitH(imidazole, i)).reduce((a, b) => a + b, 0), 4);
  const cyclopentane = L.perceiveBonds(Bd.fromAtoms(ring(['C', 'C', 'C', 'C', 'C'], 1.306)));      // düz ama tek bağ uzunluğunda
  assert.strictEqual(cyclopentane.bonds.filter((b) => b.o === 2).length, 0);
});
