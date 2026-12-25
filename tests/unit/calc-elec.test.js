'use strict';
/*
 * js/calc-elec.js: elektronik yapı sekmelerinin saf veri işlevleri.
 * Fikstür tests/fixtures/qm/water-f4-result.json gerçek sürücüden alındı: su HF/6-31G*, tek nokta
 * (bütün yük şemaları, Mayer/Wiberg, IBO, çok kutuplar, hacim, kavramsal DFT) + kutuplanabilirlik
 * (β, γ, 1064/532 nm) + kararlılık analizi.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

globalThis.M3D = globalThis.M3D || {};
require('../../js/qm-units.js');
const C = require('../../js/cube.js');
const E = require('../../js/calc-elec.js');

const FIX = path.join(__dirname, '..', 'fixtures', 'qm');
const RESULT = JSON.parse(fs.readFileSync(path.join(FIX, 'water-f4-result.json'), 'utf8'));
const REC = { state: { id: 'c-test', title: 'Su', label: 'HF/6-31G*', status: 'done' }, result: RESULT, files: ['wfn.h5'] };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''}: ${a} ≠ ${b} (±${tol})`);
const EH_EV = 27.211386245988;

test('extractElec: su sonucunun bütün bölümleri tanınır', () => {
  const ed = E.extractElec(REC);
  assert.ok(ed.hasOrbitals && ed.hasCharges && ed.hasElectric);
  assert.equal(ed.abinit, true);
  assert.equal(ed.wavefunction, true);
  assert.equal(ed.openShell, false);
  assert.deepEqual(ed.symbols, ['O', 'H', 'H']);
  assert.equal(ed.sets.length, 1);
  const s = ed.sets[0];
  assert.equal(s.homo, 4);
  assert.equal(s.lumo, 5);
  // Orbitaller zincirin son adımından (kararlılık), yükler aynı geometrideki bütün adımlardan
  near(s.eps[4], RESULT.steps[2].orbitals.homo_eV, 1e-9, 'HOMO eV');
  assert.ok(ed.polar && ed.polar.beta && ed.polar.gamma, 'kutuplanabilirlik son adımdan');
  assert.ok(ed.stability && ed.stability.internal_stable);
  assert.ok(ed.volume && ed.cdft && ed.ibo && ed.espFit);
  assert.equal(E.extractElec({ result: null }), null);
});

test('orbitalSets: kapalı ve açık kabuk; eps_Eh → eV, HOMO/LUMO dolulukla bulunur', () => {
  const [s] = E.orbitalSets({ eps_Eh: [-1, -0.5, 0.1], occ: [2, 2, 0] });
  assert.equal(s.homo, 1);
  assert.equal(s.lumo, 2);
  near(s.eps[0], -EH_EV, 1e-9, 'Eh→eV');
  const open = E.orbitalSets({ spin: 'unrestricted', alpha: { eps_Eh: [-1, -0.4, 0.2], occ: [1, 1, 0] }, beta: { eps_Eh: [-0.9, 0.1, 0.3], occ: [1, 0, 0] }, character: { alpha: { 0: { atoms: [[0, 1]], l: 's' } }, beta: {} } });
  assert.deepEqual(open.map((x) => [x.spin, x.homo, x.lumo]), [['a', 1, 2], ['b', 0, 1]]);
  assert.equal(open[0].character['0'].l, 's');
  assert.deepEqual(E.orbitalSets(null), []);
});

test('itemFor ve indexOfItem birbirinin tersi (kapalı ve açık kabuk)', () => {
  const ed = E.extractElec(REC);
  const s = ed.sets[0];
  const items = s.eps.map((_, i) => E.itemFor(s, i));
  assert.equal(items[4], 'homo');
  assert.equal(items[2], 'homo-2');
  assert.equal(items[5], 'lumo');
  assert.equal(items[7], 'lumo+2');
  items.forEach((it, i) => assert.equal(E.indexOfItem(ed.sets, it).i, i, it));
  assert.equal(E.indexOfItem(ed.sets, 'mo:3').i, 3);
  assert.equal(E.indexOfItem(ed.sets, 'homo-99'), null);
  assert.equal(E.indexOfItem(ed.sets, 'kötü'), null);
  const open = E.orbitalSets({ spin: 'unrestricted', alpha: { eps_Eh: [-1, -0.4, 0.2], occ: [1, 1, 0] }, beta: { eps_Eh: [-0.9, 0.1, 0.3], occ: [1, 0, 0] } });
  assert.equal(E.itemFor(open[1], 1), 'b:lumo');
  assert.equal(E.indexOfItem(open, 'b:lumo').set.spin, 'b');
  assert.equal(E.indexOfItem(open, 'a:homo').i, 1);
  // Cube adlandırmasıyla uyum: öğe → dosya adı → öğe
  for (const it of ['homo', 'homo-2', 'lumo+1', 'a:homo', 'b:lumo', 'mo:7']) assert.equal(C.itemFromName(C.nameFromItem(it)), it);
});

test('levelRows: pencere ve dejenerelik gruplaması', () => {
  // 2× dejenere HOMO (0,005 eV fark), tek LUMO
  const set = { spin: null, eps: [-20, -12, -10.002, -9.998, 1, 3], occ: [2, 2, 2, 2, 0, 0], homo: 3, lumo: 4, character: null };
  const rows = E.levelRows(set, { window: 3 });
  assert.deepEqual(rows.map((r) => r.i), [1, 2, 3, 4, 5]);
  const homo = rows.find((r) => r.homo);
  assert.equal(homo.deg, 2);
  assert.equal(rows.find((r) => r.i === 2).group, homo.group);
  assert.deepEqual([rows.find((r) => r.i === 2).slot, homo.slot], [0, 1]);
  assert.equal(rows.find((r) => r.lumo).deg, 1);
  // Gerçek su: pencere 6 → bütün dolu (5) ve LUMO..LUMO+5
  const ed = E.extractElec(REC);
  const r2 = E.levelRows(ed.sets[0], { window: 6 });
  assert.equal(r2[0].i, 0);
  assert.equal(r2[r2.length - 1].i, 10);
  assert.ok(r2.every((r) => r.deg === 1), 'suda dejenere düzey yok');
  assert.deepEqual(r2[0].char.atoms, [[0, 1]]);
});

test('levelDiagramSVG: her düzey tıklanabilir öğe, HOMO/LUMO etiketi, seçili düzey kalın', () => {
  const ed = E.extractElec(REC);
  const svg = E.levelDiagramSVG(ed.sets, { window: 4, selected: 'homo' });
  assert.match(svg, /^<svg[^>]*class="calc-levels"/);
  const items = [...svg.matchAll(/data-item="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(items.sort(), ['homo', 'homo-1', 'homo-2', 'homo-3', 'lumo', 'lumo+1', 'lumo+2', 'lumo+3'].sort());
  assert.match(svg, />HOMO</);
  assert.match(svg, />LUMO</);
  assert.match(svg, /stroke-width="3.2"/);
  // Elektron okları: 4 dolu düzey × 2 ok
  assert.equal((svg.match(/marker-end="url\(#ea\)"/g) || []).length, 8);
});

test('yük şemaları: sabit sıra, toplam = net yük, CSV', () => {
  const ed = E.extractElec(REC);
  const keys = E.chargeSchemes(ed.charges).map((s) => s.key);
  assert.deepEqual(keys.slice(0, 2), ['mulliken', 'lowdin']);
  for (const k of ['hirshfeld', 'cm5', 'npa', 'iao', 'mk', 'chelpg', 'resp']) assert.ok(keys.includes(k), k);
  const csv = E.chargesCSV(ed).trim().split('\n');
  assert.equal(csv.length, 1 + 3 + 1);
  assert.match(csv[0], /^atom,element,Mulliken,/);
  const tot = csv[4].split(',').slice(2).map(Number);
  tot.forEach((v) => near(v, 0, 2e-6, 'toplam yük'));
  const only = E.chargesCSV(ed, ['cm5']).split('\n')[1].split(',');
  assert.equal(only.length, 3);
  near(Number(only[2]), RESULT.steps[0].charges.cm5[0], 1e-6, 'CM5 O');
});

test('chargeColor ve chargeRange: uçlar ve sıfır', () => {
  assert.equal(E.chargeColor(-1, 1), '#dc2626');
  assert.equal(E.chargeColor(1, 1), '#2563eb');
  assert.equal(E.chargeColor(0, 1), '#e5e7eb');
  assert.equal(E.chargeColor(-5, 1), '#dc2626', 'doygunluk');
  assert.equal(E.chargeRange([0.01, -0.02]), 0.1);
  near(E.chargeRange([-0.8973, 0.4487]), 0.9, 1e-12, 'yuvarlama');
});

test('bondRows: Mayer ve Wiberg aynı satırda, uzaklık Å', () => {
  const ed = E.extractElec(REC);
  const rows = E.bondRows(ed);
  assert.equal(rows.length, 2);
  assert.deepEqual([rows[0].i, rows[0].j, rows[0].a, rows[0].b], [0, 1, 'O', 'H']);
  near(rows[0].mayer, 0.7696, 1e-9, 'Mayer');
  near(rows[0].wiberg, 0.7702, 1e-9, 'Wiberg');
  near(rows[0].dist, Math.hypot(0.7572, 0.1173 + 0.4692), 1e-9, 'O–H');
  const csv = E.bondsCSV(ed).trim().split('\n');
  assert.equal(csv[0], 'atom1,atom2,element1,element2,distance_A,mayer,wiberg');
  assert.equal(csv[1].split(',').slice(0, 4).join(','), '1,2,O,H');
});

test('iboSummary: su — 1 iç kabuk (2 e), 2 O–H bağı, O üzerinde 2 yalın çift', () => {
  const ed = E.extractElec(REC);
  const s = E.iboSummary(ed);
  assert.equal(s.core, 2);
  assert.deepEqual(s.bonds.map((b) => [b.label, b.n]), [['O1–H2', 1], ['O1–H3', 1]]);
  assert.ok(s.bonds[0].polarization > 0.5, 'O–H bağı oksijene kutuplanmış');
  assert.deepEqual(s.lonePairs.map((l) => [l.label, l.n]), [['O1', 2]]);
  assert.deepEqual(s.multi, []);
  assert.deepEqual(s.counts, { core: 1, lone: 2, bond: 2, multi: 0 });
});

test('hbonds: su dimeri bir H-bağı bulur, tek suda yok', () => {
  // Doğrusal su dimeri (O···O 2,91 Å, donör H yaklaşık doğrultuda)
  const dimer = [
    ['O', -1.551007, -0.114520, 0.000000], ['H', -1.934259, 0.762503, 0.000000], ['H', -0.599677, 0.040712, 0.000000],
    ['O', 1.350625, 0.111469, 0.000000], ['H', 1.680398, -0.373741, -0.758561], ['H', 1.680398, -0.373741, 0.758561],
  ];
  const hb = E.hbonds(dimer);
  assert.equal(hb.length, 1);
  assert.deepEqual([hb[0].d, hb[0].h, hb[0].a], [0, 2, 3]);
  near(hb[0].dist, 1.959, 0.01, 'H···O');
  assert.ok(hb[0].angle > 170);
  assert.deepEqual(E.hbonds(RESULT.steps[0].atoms), []);
});

test('dipoleArrow: çekirdek yükü merkezinden μ yönünde, büyüklük sınırlı', () => {
  const atoms = RESULT.steps[0].atoms;
  const a = E.dipoleArrow(atoms, [0, 0, -2.2196]);
  const c = E.chargeCenter(atoms);
  assert.deepEqual(a.start, c);
  near(a.end[2] - a.start[2], -0.6 * 2.2196, 1e-9, 'uzunluk');
  near(a.total, 2.2196, 1e-12, '|μ|');
  assert.equal(E.dipoleArrow(atoms, [0, 0, 0]), null);
  const big = E.dipoleArrow(atoms, [100, 0, 0]);
  near(big.end[0] - big.start[0], 4, 1e-12, 'en çok 4 Å');
});

test('multipoleRows ve polarRows: birimler ve fikstür değerleri', () => {
  const ed = E.extractElec(REC);
  const mp = E.multipoleRows(ed.multipoles, ed.dipole);
  assert.deepEqual(mp.map((t) => t.key).slice(0, 1), ['dipole']);
  near(mp[0].rows[3][1], RESULT.steps[2].multipoles.dipole.total_D, 1e-9, '|μ| (son adım)');
  const keys = mp.map((t) => t.key);
  for (const k of ['quad', 'quadp', 'oct', 'hex']) assert.ok(keys.includes(k), k);
  assert.equal(mp.find((t) => t.key === 'quad').unit, 'D·Å');
  assert.equal(mp.find((t) => t.key === 'hex').unit, 'D·Å³');
  const pr = E.polarRows(ed.polar);
  const by = Object.fromEntries(pr.map((r) => [r.key, r]));
  near(by.alpha_iso.au, 4.801980940436128, 1e-12, '⟨α⟩');
  near(by.alpha_iso.si, 0.7115801601533526, 1e-12, '⟨α⟩ Å³');
  near(by.alpha_p2.si, 6.820333609996898 * 0.14818471, 1e-6, 'asal α Å³');
  assert.ok(by.alpha_w1064 && by.alpha_w532);
  assert.ok(by.alpha_w532.au > by.alpha_w1064.au && by.alpha_w1064.au > by.alpha_iso.au, 'normal dağılım: α(532) > α(1064) > α(0)');
  near(by.beta_tot.au, 30.06001767135311, 1e-9, 'β');
  near(by.gamma.au, 109.35994079101815, 1e-9, 'γ');
});

test('cdftRows ve stabilityText', () => {
  const ed = E.extractElec(REC);
  const rows = Object.fromEntries(E.cdftRows(ed.cdft).map((r) => [r.key, r.value]));
  near(rows.eta, rows.IP - rows.EA, 1e-9, 'η = IP − EA');
  near(rows.omega, rows.mu ** 2 / (2 * rows.eta), 1e-9, 'ω');
  near(rows.S, 1 / rows.eta, 1e-9, 'S');
  const st = E.stabilityText(ed.stability);
  assert.equal(st.ok, true);
  assert.equal(st.switched, false);
  assert.match(st.msg, /kararlı/);
  const sw = E.stabilityText({ initial_Eh: -1, steps: [{ kind: 'external', ref: 'R→U', E_before: -1, E_after: -1.01 }], internal_stable: true, external_stable: false, final_Eh: -1.01, reference: 'U', switched: 'R→U' });
  assert.equal(sw.switched, true);
  assert.equal(sw.ok, true);
  near(sw.dE_kcal, -6.275, 1e-3, 'ΔE');
  assert.match(sw.msg, /kısıtsız \(U\)/);
  const bad = E.stabilityText({ initial_Eh: -1, steps: [], internal_stable: true, external_stable: false, final_Eh: -1, reference: 'R' });
  assert.equal(bad.ok, false);
  assert.match(bad.msg, /kararsız \(dış\)/);
  const ro = E.stabilityText({ initial_Eh: -1, steps: [], internal_stable: true, external_stable: null, final_Eh: -1, reference: 'RO' });
  assert.equal(ro.ok, true);
  assert.match(ro.msg, /sınanmadı/);
});

test('cubeChoices ve defaultIso', () => {
  const ed = E.extractElec(REC);
  const ch = E.cubeChoices(ed).map((c) => c.item);
  assert.deepEqual(ch, ['homo-1', 'homo', 'lumo', 'lumo+1', 'density', 'esp', 'esp_mapped', 'lap', 'elf', 'rdg', 'cavity']);
  const open = { sets: E.orbitalSets({ spin: 'unrestricted', alpha: { eps_Eh: [-1, 0.1], occ: [1, 0] }, beta: { eps_Eh: [0.1, 0.2], occ: [0, 0] } }), openShell: true };
  const oc = E.cubeChoices(open).map((c) => c.item);
  assert.ok(oc.includes('a:homo') && oc.includes('b:lumo') && oc.includes('spin') && oc.includes('density_a') && oc.includes('density_b'));
  assert.equal(E.defaultIso('orbital'), 0.03);
  assert.equal(E.defaultIso('esp_mapped'), 0.002);
  // Logaritmik kaydırıcı gidiş-dönüş
  for (const v of [1e-4, 0.002, 0.03, 0.5]) near(E.sliderToIso(E.isoToSlider(v)), v, v * 0.01, `iso ${v}`);
  for (const [k, v] of [['elf', 0.85], ['rdg', 0.5], ['lap', 5], ['shield', 20]]) near(E.sliderToIso(E.isoToSlider(v, k), k), v, v * 0.01, k);
});

test('contourSVG: gerçek HOMO küpünün xz kesiti; artı mavi, eksi kırmızı kesikli, atom etiketleri', () => {
  const cube = C.parse(fs.readFileSync(path.join(FIX, 'water-homo-sto3g.cube'), 'utf8'));
  // Suyun HOMO'su (1b1) molekül düzlemine (yz) dik O 2p: xz kesitinde bir artı ve bir eksi lob
  const sl = C.slice(cube, C.planeFromAxis(cube, 'xz'), { res: 61 });
  const svg = E.contourSVG(sl, [-0.1, -0.05, 0.05, 0.1], { size: 300, atomLabels: ['O1', 'H2', 'H3'], title: 'HOMO' });
  assert.match(svg, /^<svg[^>]*viewBox="0 0 300 300"/);
  assert.match(svg, /stroke="#2563eb"/);
  assert.match(svg, /stroke="#dc2626"[^>]*stroke-dasharray/);
  assert.match(svg, />O1</);
  assert.doesNotMatch(svg, />H2</, 'H atomları düzlemden 1 bohr\'dan uzak');
  assert.match(svg, /aria-label="HOMO"/);
});

test('rapor blokları: yük tablosu ve orbital görüntüsü', () => {
  const html = E.chargesBlock(REC, ['mulliken', 'cm5']);
  assert.match(html, /<table class="rp-table">/);
  assert.equal((html.match(/<tr>/g) || []).length, 1 + 3 + 1);
  assert.match(html, /CM5/);
  assert.doesNotMatch(html, /Hirshfeld/);
  const ob = E.orbitalBlock(REC, { item: 'homo', iso: 0.03, pngDataUrl: 'data:image/png;base64,AAAA' });
  assert.match(ob, /<img src="data:image\/png;base64,AAAA"/);
  assert.match(ob, /HOMO/);
  assert.match(ob, /HOMO–LUMO/);
  assert.doesNotMatch(html, /−0,0000/, 'eksi sıfır yazılmaz');
  assert.equal(E.chargesBlock({ result: { steps: [] } }), '');
});
