/* Etkileşim tanıma: gerçek yapılarda beklenen liste, her türün sınırı, belge türleri */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { parsePDB } = require('../helpers/pdb.js');
const X = require('../../js/ix-detect.js');
const load = (n) => parsePDB(fs.readFileSync(path.join(__dirname, '../fixtures', n), 'utf8'));

/** "KALINTI tür@bağ yeri" listesi; halkalar atom adlarıyla */
function lines(r, { part = false } = {}) {
  const by = new Map(r.groups.map((g) => [g.key, g.label]));
  const at = (a) => (a.kind === 'atom' ? r.ligand.names[a.i] : a.kind === 'ring' ? `halka(${r.ligand.rings[a.i].map((i) => r.ligand.names[i]).sort().join(' ')})` : `amit(${r.ligand.names[r.ligand.amides[a.i][0]]})`);
  return [...new Set(r.contacts.map((c) => `${by.get(c.group)} ${c.type}${part ? `.${c.part}` : ''} ${at(c.anchor)}`))].sort();
}
const PIROL = 'halka(C2 C3 C4 C5 N2)';
const PIRIM = 'halka(C C1 C2 C3 N N1)';
const KLOR = 'halka(C10 C11 C12 C13 C14 C15)';
const CF3 = 'halka(C16 C17 C18 C19 C20 C21)';

test('3POZ: yayımlanmış diyagramdaki etiketler ve çizgiler birebir (yazılı hidrojen aranırken)', () => {
  const A = load('ix-3poz.pdb');
  const L = X.ligands(A, []);
  assert.deepStrictEqual(L.map((l) => l.label), ['03P 1023', 'SO4 1']);
  const r = X.analyze(A, L[0].atoms, { limits: { hbondNoH: false } });
  assert.deepStrictEqual(r.groups.map((g) => g.label).sort(), ['ALA 743', 'ARG 776', 'ARG 841', 'ASN 842', 'ASP 855', 'CYS 775', 'CYS 797', 'GLN 791', 'GLY 719', 'GLY 796', 'HOH 13', 'HOH 14', 'HOH 38', 'HOH 76', 'HOH 78', 'ILE 744', 'ILE 789', 'ILE 853', 'LEU 718', 'LEU 777', 'LEU 788', 'LEU 792', 'LEU 844', 'LEU 858', 'LYS 745', 'MET 766', 'MET 793', 'PHE 856', 'THR 790', 'THR 854', 'VAL 726']);
  assert.deepStrictEqual(lines(r), [
    `ALA 743 amidePi ${PIRIM}`, `ALA 743 carbonPi ${PIRIM}`,
    `ASP 855 amidePi ${CF3}`, `ASP 855 carbonPi ${CF3}`, `ASP 855 donorPi ${CF3}`,
    `GLN 791 amidePi ${PIRIM}`, 'GLY 719 amideAmide amit(C8)', `GLY 796 amidePi ${PIROL}`, 'HOH 78 clash O2',
    `LEU 718 carbonPi ${PIROL}`, `LEU 777 carbonPi ${CF3}`, 'LEU 788 halogen CL',
    `LEU 792 amidePi ${PIROL}`, `LEU 792 amidePi ${PIRIM}`, `LEU 844 carbonPi ${PIROL}`, `LEU 844 carbonPi ${PIRIM}`,
    `LYS 745 carbonPi ${KLOR}`, `MET 793 amidePi ${PIROL}`, `MET 793 amidePi ${PIRIM}`,
    `PHE 856 amidePi ${CF3}`, `PHE 856 piPi ${CF3}`, `THR 854 amidePi ${CF3}`, `THR 854 carbonPi ${CF3}`, `VAL 726 carbonPi ${KLOR}`,
  ].sort());
  // Omurga gizlenince kalan karbon–π çizgileri (THR 854 düşer, ASP 855 yan zinciriyle kalır)
  const sc = lines(r, { part: true }).filter((x) => /carbonPi\.sc/.test(x)).map((x) => x.split(' carbonPi')[0]);
  assert.deepStrictEqual([...new Set(sc)], ['ALA 743', 'ASP 855', 'LEU 718', 'LEU 777', 'LEU 844', 'LYS 745', 'VAL 726']);
});

test('3POZ: sülfat iyonu yalnız iyonik çizgiler; hidrojeni yazılı olmayan yapıda hidrojen bağları uzaklıktan', () => {
  const A = load('ix-3poz.pdb');
  const L = X.ligands(A, []);
  const s = X.analyze(A, L[1].atoms, { limits: { hbondNoH: false } });
  assert.deepStrictEqual(lines(s), ['ARG 803 ionic O3', 'ARG 803 ionic O4', 'LYS 913 ionic O1', 'LYS 913 ionic O2', 'LYS 913 ionic O3']);
  const r = lines(X.analyze(A, L[0].atoms));
  for (const x of ['MET 793 hbond N', 'HOH 14 hbond N1', 'HOH 78 hbond O2']) assert.ok(r.includes(x), x);
});

test('3S8L: çok kalıntılı peptit ligand tek çizim; amit, katyon–π, fosfat', () => {
  const A = load('ix-3s8l.pdb');
  const L = X.ligands(A, []);
  assert.strictEqual(L[0].label, 'ACE 1–NH2 5');
  const r = X.analyze(A, L[0].atoms);
  const x = lines(r);
  const F = 'halka(CD1 CD2 CE1 CE2 CG CZ)';
  for (const y of [`ARG 67 cationPi ${F}`, `LYS 109 carbonPi ${F}`, `HIS 107 amidePi ${F}`, `PHE 108 amidePi ${F}`, 'SER 90 hbond O3P', 'SER 96 hbond O1P', 'ARG 86 ionic O2P', 'LYS 109 hbond ND2', 'LYS 109 hbond OD1', 'LEU 120 hbond ND2', 'LEU 120 amideAmide amit(CG)', 'PHE 108 amideAmide amit(CG)', 'HIS 107 hbond N']) assert.ok(x.includes(y), y);
  assert.ok(!r.groups.some((g) => g.linked), 'ligandın kendi ucu çevre sayılmaz');
  assert.strictEqual(r.ligand.amides.length, 5);
});

test('1AZM: metal bağı; aynı çinkoya bağlı azotlar hidrojen bağı sayılmaz', () => {
  const A = load('ix-1azm.pdb');
  const r = X.analyze(A, X.ligands(A, [])[0].atoms);
  const x = lines(r);
  assert.ok(x.includes('ZN 261 metal N1'));
  assert.ok(x.includes('THR 199 hbond N1'));
  assert.ok(!x.some((y) => /^HIS (94|96|119) hbond N1$/.test(y)), x.join('\n'));
  assert.ok(!x.some((y) => /^ZN 261 ionic/.test(y)));
  assert.strictEqual(r.ligand.rings.length, 1, 'tiyadiazol aromatik');
});

/* ---------- Tek tek ölçütler (kurulmuş geometri) ---------- */
let id = 0;
const at = (elem, atom, x, y, z, o = {}) => ({ elem, atom, x, y, z, resn: 'LIG', resi: 1, chain: 'L', hetflag: true, ...o, index: id++ });
const res = (resn, resi) => ({ resn, resi, chain: 'A', hetflag: false });
const benzene = (o = {}) => [0, 1, 2, 3, 4, 5].map((k) => at('C', `C${k + 1}`, 1.39 * Math.cos(k * Math.PI / 3), 1.39 * Math.sin(k * Math.PI / 3), 0, o));
const kinds = (A, opt) => { const r = X.analyze(A, A.filter((a) => a.chain === 'L').map((a) => a.index), opt); return r.contacts.map((c) => c.type); };
const both = (make, inside, outside, type, opt) => {
  assert.ok(kinds(make(inside), opt).includes(type), `${type}: ${inside} içeride`);
  assert.ok(!kinds(make(outside), opt).includes(type), `${type}: ${outside} dışarıda`);
};
// Halkanın tepesinde uzaklık ve eksen açısıyla nokta
const above = (d, deg) => [d * Math.sin(deg * Math.PI / 180), 0, d * Math.cos(deg * Math.PI / 180)];

test('atom–halka: uzaklık ve eksen açısı sınırı; tür önceliği', () => {
  const wide = { limits: { pocket: 8 } };
  const one = (resn, name, el) => (d, deg = 0) => [...benzene(), at(el, name, ...above(d, deg), res(resn, 5))];
  both((d) => one('ALA', 'CB', 'C')(d), 5.95, 6.05, 'carbonPi', wide);
  both((g) => one('ALA', 'CB', 'C')(4.5, g), 29, 31, 'carbonPi', wide);
  // Şablon, omurgası eksik kalıntıda da adlardan değil bağdan çalışır; amonyum katyondur
  const lys = (d) => [...benzene(), at('N', 'N', 20, 0, 0, res('LYS', 5)), at('C', 'CA', 21.4, 0, 0, res('LYS', 5)), at('C', 'C', 22, 1.4, 0, res('LYS', 5)), at('O', 'O', 21.3, 2.4, 0, res('LYS', 5)), at('N', 'NZ', 0, 0, d, res('LYS', 5))];
  both(lys, 5.9, 6.1, 'cationPi', wide);
  assert.ok(!kinds(lys(4), wide).includes('donorPi'), 'katyon, donörün önündedir');
  // Su ve aromatik karbon atom–halka teması kurmaz
  assert.deepStrictEqual(kinds([...benzene(), at('O', 'O', 0, 0, 3.6, { resn: 'HOH', resi: 9, chain: 'W' })]), []);
});

test('metiyonin kükürdü, halojen–π ve halka–halka', () => {
  const met = (d, deg) => [...benzene(), ...[['N', 'N', 20, 0, 0], ['C', 'CA', 21.4, 0, 0], ['C', 'C', 22, 1.4, 0], ['O', 'O', 21.3, 2.4, 0], ['S', 'SD', ...above(d, deg)]].map((q) => at(...q, res('MET', 7)))];
  const wide = { limits: { pocket: 8 } };
  assert.ok(kinds(met(5.2, 10), wide).includes('sulfurPi'));
  assert.ok(!kinds(met(5.2, 45), wide).includes('sulfurPi'));
  const phe = (d) => { const b = benzene(); const n = ['CG', 'CD1', 'CE1', 'CZ', 'CE2', 'CD2']; return [...b, ...[['N', 'N', 20, 0, d], ['C', 'CA', 21.4, 0, d], ['C', 'C', 22, 1.4, d], ['O', 'O', 21.3, 2.4, d]].map((q) => at(...q, res('PHE', 8))), ...b.map((a, k) => at('C', n[k], a.x, a.y, d, res('PHE', 8)))]; };
  both(phe, 5.9, 6.1, 'piPi', wide);
  const cl = [...benzene(), at('C', 'C1', 8, 0, 4, { resn: 'CLX', resi: 3, chain: 'B' }), at('Cl', 'CL1', 0.3, 0, 4, { resn: 'CLX', resi: 3, chain: 'B' })];
  cl[6].x = 2.05;
  assert.ok(kinds(cl).includes('halogenPi'));
});

test('hidrojen bağı: yazılı hidrojende açı aranır, yazılı değilse uzaklık; ayarla kapatılır', () => {
  const water = (d) => [at('O', 'O1', 0, 0, 0), at('C', 'C1', -1.43, 0, 0), at('O', 'O', d, 0, 0, { resn: 'HOH', resi: 1, chain: 'W' })];
  both(water, 3.45, 3.55, 'hbond');
  assert.ok(!kinds(water(3), { limits: { hbondNoH: false } }).includes('hbond'));
  // Verici N–H: hidrojen alıcıya bakıyor / ters yöne bakıyor
  const amide = (hx) => [at('O', 'O1', 0, 0, 0), at('C', 'C1', -1.2, 0, 0), at('C', 'C2', -2, 1.2, 0), at('C', 'C3', -2, -1.2, 0), at('N', 'NZ', 3, 0, 0, { ...res('XAA', 4) }), at('C', 'CE', 3.8, 1.2, 0, res('XAA', 4)), at('H', 'HZ', hx, 0, 0, res('XAA', 4))];
  assert.ok(kinds(amide(2)).includes('hbond'));
  assert.ok(!kinds(amide(4)).includes('hbond'));
});

test('çakışma, halojen bağı, iyonik ve metal sınırları', () => {
  both((d) => [at('C', 'C1', 0, 0, 0), at('C', 'C2', -1.5, 0, 0), at('C', 'CB', d, 0, 0, res('ALA', 2))], 2.94, 2.96, 'clash');
  const X1 = (d, deg = 180) => { const t = ((180 - deg) * Math.PI) / 180; return [at('Cl', 'CL1', 0, 0, 0), at('C', 'C1', -1.74, 0, 0), at('O', 'O', d * Math.cos(t), d * Math.sin(t), 0, { resn: 'HOH', resi: 1, chain: 'W' })]; };
  both((d) => X1(d), 3.36, 3.38, 'halogen');
  both((g) => X1(3.2, g), 121, 119, 'halogen');
  const acid = (d, name, resn, el = 'N') => [at('C', 'C1', 0, 0, 0), at('O', 'O1', 1.25, 0, 0), at('O', 'O2', -0.62, 1.1, 0), at('C', 'C2', -0.75, -1.3, 0), at(el, name, 1.25 + d, 0, 0, { ...res(resn, 3), hetflag: resn === 'ZN' })];
  both((d) => acid(d, 'ZN', 'ZN', 'Zn'), 2.75, 2.85, 'metal');
  assert.ok(kinds(acid(3.5, 'ZN', 'ZN', 'Zn')).includes('ionic'), 'uzak metal iyonu iyonik sayılır');
});

test('varsayılanda kapalı türler ayarla açılır; tür tek tek kapatılır', () => {
  const A = load('ix-3poz.pdb');
  const L = X.ligands(A, [])[0].atoms;
  const base = new Set(X.analyze(A, L).contacts.map((c) => c.type));
  for (const t of ['hydrophobic', 'aromatic', 'polar']) assert.ok(!base.has(t), t);
  const all = new Set(X.analyze(A, L, { types: { hydrophobic: true, polar: true } }).contacts.map((c) => c.type));
  assert.ok(all.has('hydrophobic') && all.has('polar') && all.has('carbonPi'));
  assert.ok(!X.analyze(A, L, { types: { carbonPi: false } }).contacts.some((c) => c.type === 'carbonPi'));
});

/* ---------- Belge türleri ---------- */
test('kalıntısız belge: her molekül ayrı çizim, komşu moleküller formülüyle etiketlenir', () => {
  const plain = { resn: undefined, resi: undefined, chain: undefined, hetflag: undefined };
  const dimer = [...benzene(plain), ...benzene(plain).map((a) => ({ ...a, z: 3.6 })), at('O', '', 0, 0, 9, plain), at('H', '', 0.96, 0, 9, plain), at('H', '', -0.24, 0.93, 9, plain)];
  dimer.forEach((a, i) => { a.index = i; });
  const L = X.ligands(dimer, []);
  assert.deepStrictEqual(L.map((l) => l.label), ['C6 1', 'C6 2']);
  const r = X.analyze(dimer, L[0].atoms);
  assert.deepStrictEqual(r.groups.map((g) => g.label), ['C6 2']);
  assert.ok(r.contacts.some((c) => c.type === 'piPi'));
  assert.deepStrictEqual(X.ligands(dimer, [12]).map((l) => l.label), ['H2O'], 'seçilen su çizilir');
});

test('seçim: ligandın bir atomu yeter; kalıntı seçilirse kalıntı; ligandsız belgede öneri yok', () => {
  const A = load('ix-3poz.pdb');
  const one = A.find((a) => a.resn === '03P');
  assert.deepStrictEqual(X.ligands(A, [one.index]).map((l) => [l.label, l.size]), [['03P 1023', 38]]);
  const lys = A.filter((a) => a.resn === 'LYS' && a.resi === 745);
  assert.deepStrictEqual(X.ligands(A, lys.map((a) => a.index)).map((l) => l.label), ['LYS 745']);
  const r = X.analyze(A, lys.map((a) => a.index));
  assert.ok(r.groups.some((g) => g.label === '03P 1023'));
  assert.deepStrictEqual(X.ligands(A.filter((a) => !a.hetflag), []), []);
  assert.strictEqual(X.analyze(A, []), null);
});

test('kirişsiz halkalar ve aromatiklik', () => {
  const M = X.molecule(load('ix-3poz.pdb').filter((a) => a.resn === '03P'));
  assert.deepStrictEqual(X.ringsOf(M.nb).map((r) => r.length).sort(), [5, 6, 6, 6]);
  const siklo = [0, 1, 2, 3, 4, 5].map((k) => at('C', `C${k + 1}`, 1.46 * Math.cos(k * Math.PI / 3), 1.46 * Math.sin(k * Math.PI / 3), k % 2 ? 0.25 : -0.25));
  const S = X.molecule(siklo);
  assert.strictEqual(X.aromaticRings(S, S.nb, X.ringsOf(S.nb)).length, 0, 'sikloheksan');
});
