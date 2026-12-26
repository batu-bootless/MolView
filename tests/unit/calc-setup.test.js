'use strict';
/*
 * Hesap kurulum modeli (js/calc-setup.js) ve verileri (js/calc-data.js, js/data/basis-table.js, js/qm-units.js):
 * yük/çokluk, element ve temel set kapsamı, boyut sınırları, fonksiyonel–dispersiyon uyumu, süre/bellek tahmini,
 * iş tanımı ve şablonlar. Fonksiyonel tablosu sürücüdeki level.py ile satır satır karşılaştırılır.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('../../js/data/basis-table.js');
require('../../js/qm-units.js');
const D = require('../../js/calc-data.js');
const S = require('../../js/calc-setup.js');
const U = globalThis.M3D.QMUnits;
const { validateJob } = require('../../electron/qm/jobs');

const ROOT = path.join(__dirname, '..', '..');
const WATER = { atoms: [['O', 0, 0, 0.1173], ['H', 0, 0.7572, -0.4692], ['H', 0, -0.7572, -0.4692]], charge: 0, title: 'Su' };
// Benzen (düzlemsel, C–C 1,39 Å, C–H 1,09 Å)
const BENZENE = (() => {
  const atoms = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    atoms.push(['C', 1.39 * Math.cos(a), 1.39 * Math.sin(a), 0]);
  }
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    atoms.push(['H', 2.48 * Math.cos(a), 2.48 * Math.sin(a), 0]);
  }
  return { atoms, charge: 0 };
})();
const model = (o = {}) => ({ ...S.defaultModel(), ...o });
const codes = (r) => r.errors.map((e) => e.code);
const waters = (n) => {
  const atoms = [];
  for (let i = 0; i < n; i++) {
    const x = (i % 5) * 3.2;
    const y = Math.floor(i / 5) % 5 * 3.2;
    const z = Math.floor(i / 25) * 3.2;
    for (const a of WATER.atoms) atoms.push([a[0], a[1] + x, a[2] + y, a[3] + z]);
  }
  return { atoms, charge: 0 };
};

test('molekül: görüntüleyici atomlarından, elektron sayısı ve kendiliğinden çokluk', () => {
  const m = S.fromAtoms([{ elem: 'O', x: 0, y: 0, z: 0 }, { elem: 'H', x: 0.97, y: 0, z: 0 }], { title: 'OH' });
  assert.deepEqual(m.atoms.map((a) => a[0]), ['O', 'H']);
  assert.equal(m.mult, 2, 'tek elektronlu radikal → ikili');
  const ion = S.fromAtoms([{ elem: 'O', x: 0, y: 0, z: 0 }, { elem: 'H', x: 0.97, y: 0, z: 0 }], { charge: -1 });
  assert.equal(ion.charge, -1);
  assert.equal(ion.mult, 1, 'hidroksit iyonu kapalı kabuk');
  assert.equal(S.fromAtoms([{ elem: 'CL', x: 0, y: 0, z: 0 }]).atoms[0][0], 'Cl');
  assert.equal(S.fromAtoms([{ elem: 'C', x: NaN, y: 0, z: 0 }]).atoms.length, 0, 'geçersiz koordinat atlanır');
  assert.equal(S.electrons(['O', 'H', 'H'], 0), 10);
  assert.equal(S.electrons(['O', 'H', 'H'], 1), 9);
  assert.equal(S.electrons(['Xx'], 0), null);
  assert.equal(S.formula(['H', 'C', 'H', 'O', 'C', 'H', 'H', 'H', 'H']), 'C2H6O');
  assert.equal(S.formula(['O', 'H', 'H']), 'H2O');
});

test('doğrulama: yük ve çokluk paritesi, açık kabukta referans', () => {
  assert.deepEqual(S.validate(model({ mult: 1 }), WATER).errors, []);
  const bad = S.validate(model({ mult: 2 }), WATER);
  assert.deepEqual(codes(bad), ['E_MULT']);
  assert.equal(bad.errors[0].fix.mult, 1);
  const cation = S.validate(model({ charge: 1, mult: 1 }), WATER);
  assert.deepEqual(codes(cation), ['E_MULT']);
  assert.equal(cation.errors[0].fix.mult, 2);
  assert.equal(S.validate(model({ charge: 1, mult: 2 }), WATER).shell, 'open');
  assert.deepEqual(codes(S.validate(model({ charge: 10, mult: 1 }), WATER)), ['E_MULT'], 'elektron kalmıyor');
  assert.deepEqual(codes(S.validate(model({ mult: 13 }), WATER)), ['E_MULT'], 'eşleşmemiş elektron sayısı elektron sayısını aşamaz');
  assert.deepEqual(codes(S.validate(model({ charge: 0.5 }), WATER)), ['E_INPUT']);
  // Açık kabukta R referansı olmaz
  const r = S.validate(model({ method: 'hf', basis: 'def2-svp', ref: 'r', charge: 1, mult: 2 }), WATER);
  assert.deepEqual(codes(r), ['E_MULT']);
  assert.equal(r.errors[0].fix.ref, 'u');
  assert.deepEqual(S.validate(model({ method: 'hf', basis: 'def2-svp', ref: 'ro', charge: 1, mult: 2 }), WATER).errors, []);
  assert.deepEqual(codes(S.validate(model(), { atoms: [] })), ['E_INPUT']);
  assert.deepEqual(codes(S.validate(model(), { atoms: [['Qq', 0, 0, 0]] })), ['E_INPUT']);
});

test('doğrulama: yöntem ve temel set element kapsamı, önerilen düzeltme', () => {
  const fe = { atoms: [['Fe', 0, 0, 0], ['C', 1.8, 0, 0], ['O', 2.95, 0, 0]], charge: 0 };
  const rm1 = S.validate(model({ method: 'rm1', mult: 1 }), fe);
  assert.deepEqual(codes(rm1), ['E_UNSUP']);
  assert.match(rm1.errors[0].msg, /Fe/);
  assert.equal(rm1.errors[0].fix.method, 'pm7');
  assert.deepEqual(S.validate(model({ method: 'pm7' }), fe).errors, []);
  // Lantanitler: NDDO'da yok, GFN'de var
  const ce = { atoms: [['Ce', 0, 0, 0], ['O', 1.8, 0, 0]], charge: 0 };
  const pm7 = S.validate(model({ method: 'pm7' }), ce);
  assert.deepEqual(codes(pm7), ['E_UNSUP']);
  assert.equal(pm7.errors[0].fix.method, 'gfn2');
  assert.deepEqual(S.validate(model({ method: 'gfn2' }), ce).errors, []);
  // Pople temel setleri iyotu içermez; def2 içerir (ECP uyarısıyla)
  const hi = { atoms: [['H', 0, 0, 0], ['I', 1.61, 0, 0]], charge: 0 };
  const pople = S.validate(model({ method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: '6-31g(d)' }), hi);
  assert.deepEqual(codes(pople), ['E_BASIS']);
  assert.equal(pople.errors[0].fix.basis, 'def2-svp');
  const def2 = S.validate(model({ method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-svp' }), hi);
  assert.deepEqual(def2.errors, []);
  assert.ok(def2.warnings.some((w) => w.code === 'W_ECP'));
  // Temel setsiz ab initio
  assert.deepEqual(codes(S.validate(model({ method: 'hf', basis: '' }), WATER)), ['E_INPUT']);
});

test('doğrulama: fonksiyonel ve dispersiyon uyumu', () => {
  const dft = (xc, disp) => S.validate(model({ method: 'dft', xc, disp, basis: 'def2-svp' }), WATER);
  assert.deepEqual(dft('b3lyp', 'd3bj').errors, []);
  assert.deepEqual(dft('b3lyp', 'd4').errors, []);
  const m062x = dft('m06-2x', 'd3bj');
  assert.deepEqual(codes(m062x), ['E_INPUT']);
  assert.equal(m062x.errors[0].fix.disp, 'none');
  assert.deepEqual(dft('m06-2x', 'd3zero').errors, []);
  const wb = dft('wb97x-d', 'd3bj');
  assert.equal(wb.errors.length, 1, 'gömülü düzeltmede tek hata');
  assert.match(wb.errors[0].msg, /içinde/);
  assert.equal(wb.errors[0].fix.disp, 'none');
  assert.deepEqual(dft('wb97x-d', 'none').errors, []);
  // Listede olmayan fonksiyonel: uyarı; geçersiz karakter: hata
  const custom = dft('mn15', 'none');
  assert.deepEqual(custom.errors, []);
  assert.ok(custom.warnings.some((w) => w.code === 'W_XC'));
  assert.deepEqual(codes(dft('b3lyp; rm -rf', 'none')), ['E_INPUT']);
  assert.deepEqual(S.allowedDisp({ method: 'hf' }), ['none', 'd3zero', 'd3bj', 'd4']);
  assert.deepEqual(S.allowedDisp({ method: 'gfn2' }), ['none']);
  assert.deepEqual(S.allowedDisp({ method: 'dft', xc: 'pw91' }), ['none', 'd3bj', 'd4']);
});

test('doğrulama: boyut sınırları, temel fonksiyon sayısı, çakışan atom, tek atom', () => {
  // def2-SVP: O 14, H 5 → su 24; benzen 114 (ölçümdeki değer)
  assert.equal(S.validate(model({ method: 'hf', basis: 'def2-svp' }), WATER).nbf, 24);
  assert.equal(S.validate(model({ method: 'hf', basis: 'def2-svp' }), BENZENE).nbf, 114);
  assert.equal(D.basisFunctions('cc-pvdz', ['O', 'H', 'H']), 24);
  assert.equal(D.basisFunctions('6-31g(d)', ['O', 'H', 'H']), 18);
  assert.equal(D.basisFunctions('sto-3g', ['O', 'H', 'H']), 7);
  const big = waters(26); // 26 × 24 = 624 temel fonksiyon
  const w = S.validate(model({ method: 'hf', basis: 'def2-svp' }), big);
  assert.equal(w.nbf, 624);
  assert.deepEqual(w.errors, []);
  assert.ok(w.warnings.some((x) => x.code === 'W_SIZE'));
  const huge = waters(90); // 2160 temel fonksiyon
  assert.deepEqual(codes(S.validate(model({ method: 'hf', basis: 'def2-svp' }), huge)), ['E_UNSUP']);
  // Yarı-ampirik atom sınırı
  const many = waters(334); // 1002 atom
  const g = S.validate(model({ method: 'gfn2' }), many);
  assert.deepEqual(codes(g), ['E_UNSUP']);
  assert.equal(g.errors[0].fix.method, 'gfnff');
  assert.deepEqual(S.validate(model({ method: 'gfnff' }), many).errors, []);
  // Çakışan atom
  const clash = { atoms: [...WATER.atoms, ['H', 0, 0.75, -0.40]], charge: 0 };
  const c = S.validate(model({ mult: 2 }), clash);
  assert.ok(c.warnings.some((x) => x.code === 'W_CLASH'));
  assert.ok(!S.validate(model(), WATER).warnings.some((x) => x.code === 'W_CLASH'));
  // Tek atom iyileştirilemez
  const ar = S.validate(model({ jobType: 'opt' }), { atoms: [['Ar', 0, 0, 0]], charge: 0 });
  assert.deepEqual(codes(ar), ['E_INPUT']);
  assert.equal(ar.errors[0].fix.jobType, 'sp');
  assert.deepEqual(S.validate(model({ jobType: 'sp' }), { atoms: [['Ar', 0, 0, 0]], charge: 0 }).errors, []);
  // GFN-FF açık kabuk uyarısı
  assert.ok(S.validate(model({ method: 'gfnff', charge: 1, mult: 2 }), WATER).warnings.some((x) => x.code === 'W_SPIN'));
});

test('tahmin: ölçülen benzen sürelerine uyar, iş parçacığı ve iş türüyle ölçeklenir', () => {
  // Ölçüm: B3LYP-D3(BJ)/def2-SVP benzen SP 3,3 sn; GFN2 SP 0,9 sn; HF/def2-SVP SP 1,6 sn (4 iş parçacığı)
  const dft = S.estimate(model({ jobType: 'sp', method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-svp' }), BENZENE, { threads: 4 });
  assert.ok(Math.abs(dft.seconds - 3.3) < 0.5, `DFT ${dft.seconds}`);
  assert.equal(dft.nbf, 114);
  assert.ok(dft.low < dft.seconds && dft.seconds < dft.high);
  const gfn = S.estimate(model({ jobType: 'sp', method: 'gfn2' }), BENZENE, { threads: 4 });
  assert.ok(Math.abs(gfn.seconds - 0.9) < 0.3, `GFN2 ${gfn.seconds}`);
  const hf = S.estimate(model({ jobType: 'sp', method: 'hf', basis: 'def2-svp' }), BENZENE, { threads: 4 });
  assert.ok(hf.seconds > 1.2 && hf.seconds < 3, `HF ${hf.seconds}`);
  // Su B3LYP-D3(BJ)/def2-SVP: SP 1,1 sn, iyileştirme 1,7 sn (ölçüm)
  const wsp = S.estimate(model({ jobType: 'sp', method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-svp' }), WATER, { threads: 4 });
  assert.ok(Math.abs(wsp.seconds - 1.1) < 0.4, `su SP ${wsp.seconds}`);
  const wopt = S.estimate(model({ jobType: 'opt', method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-svp' }), WATER, { threads: 4 });
  assert.ok(Math.abs(wopt.seconds - 1.7) < 0.8, `su iyileştirme ${wopt.seconds}`);
  const opt = S.estimate(model({ jobType: 'opt', method: 'gfn2' }), BENZENE, { threads: 4 });
  assert.ok(opt.seconds > gfn.seconds && opt.seconds < 5, `GFN2 iyileştirme ${opt.seconds}`);
  assert.ok(opt.cycles >= 6);
  const t8 = S.estimate(model({ jobType: 'sp', method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-svp' }), BENZENE, { threads: 8 });
  assert.ok(t8.seconds < dft.seconds);
  const tz = S.estimate(model({ jobType: 'sp', method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-tzvp' }), BENZENE, { threads: 4 });
  assert.ok(tz.seconds > 3 * dft.seconds, 'üçlü zeta çok daha pahalı');
  // Bellek sınırını aşan yoğunluk uydurma: disk üzerinden
  const ooc = S.estimate(model({ jobType: 'sp', method: 'dft', xc: 'pbe', disp: 'none', basis: 'def2-svp' }), waters(40), { threads: 4, memMB: 1000 });
  assert.equal(ooc.outOfCore, true);
  assert.equal(ooc.memMB, 1000);
  assert.equal(S.estimate(model({ method: 'hf', basis: 'yok' }), WATER), null);
  assert.equal(S.estimate(model(), { atoms: [] }), null);
  // Geçmiş sürelerden ölçek: gerçek süre tahminin iki katıysa çarpan ≈ 2
  const m = model({ jobType: 'sp', method: 'gfn2' });
  const pred = S.estimate(m, BENZENE, { threads: 4 }).seconds;
  const st = S.STARTUP_S;
  const rows = [1, 2, 3].map(() => ({ model: m, mol: BENZENE, threads: 4, seconds: st + (pred - st) * 2 }));
  const sc = S.calibrate(rows);
  assert.ok(Math.abs(sc.tb - 2) < 1e-9);
  const scaled = S.estimate(m, BENZENE, { threads: 4, scale: sc });
  assert.ok(Math.abs((scaled.seconds - st) / (pred - st) - 2) < 1e-9);
  assert.deepEqual(S.calibrate(rows.slice(0, 1)), {}, 'tek kayıt yetmez');
  assert.match(S.estimateText(dft), /^≈ \d+ sn · \d+ MB · 114 TF$/);
});

test('geçmiş süreler: kristal ve katmanlı işler moleküllerin ölçeğini bozmaz', () => {
  const dft = model({ jobType: 'sp', method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: 'def2-svp' });
  const pred = S.estimate(dft, BENZENE, { threads: 4 }).seconds;
  const st = S.STARTUP_S;
  const row = (m, mol, k, est) => ({ model: m, mol, threads: 4, seconds: st + (est - st) * k, est });
  const pbc = model({ jobType: 'pbc', method: 'dft', xc: 'pbe', disp: 'none', pbcCell: { lattice: [[4, 0, 0], [0, 4, 0], [0, 0, 4]], dim: 3 } });
  const layered = model({ ...dft, layersOn: true, layHigh: '1-3,7-9' });
  assert.deepEqual([dft, pbc, layered].map(S.timeFamily), ['dft', 'pbc', 'oniom']);
  const sc = S.calibrate([row(dft, BENZENE, 1.5, pred), row(dft, BENZENE, 1.5, pred), row(pbc, BENZENE, 3, 50), row(pbc, BENZENE, 3, 80), row(layered, BENZENE, 0.5, 20), row(layered, BENZENE, 0.5, 30)]);
  assert.ok(Math.abs(sc.dft - 1.5) < 1e-9 && Math.abs(sc.pbc - 3) < 1e-9 && Math.abs(sc.oniom - 0.5) < 1e-9, JSON.stringify(sc));
  const base = S.estimate(layered, BENZENE, { threads: 4 });
  const scaled = S.estimate(layered, BENZENE, { threads: 4, scale: sc });
  assert.ok(Math.abs((scaled.seconds - st) / (base.seconds - st) - 0.5) < 1e-6, `${base.seconds} ${scaled.seconds}`);
});

test('iş tanımı: sürücü biçimi, yöntem satırı, kuyruk doğrulaması', () => {
  const gfn = S.buildSpec(model({ jobType: 'opt', method: 'gfn2' }), WATER);
  assert.equal(gfn.title, 'Su');
  assert.deepEqual(gfn.steps, [{ type: 'opt', level: { method: 'gfn2' }, options: { convergence: 'normal', maxcycles: 200, etemp: 300 } }]);
  assert.equal(gfn.label, 'GFN2');
  assert.equal(gfn.jobType, 'opt');
  validateJob(gfn);
  const dft = S.buildSpec(model({ jobType: 'sp', method: 'dft', xc: 'B3LYP', disp: 'd3bj', basis: 'def2-SVP', forces: true }), { ...WATER, title: '' });
  assert.equal(dft.title, 'H2O', 'başlık yoksa formül');
  const lv = dft.steps[0].level;
  assert.deepEqual(lv, {
    method: 'dft', basis: 'def2-svp', disp: 'd3bj', ref: 'auto', df: true, grid: 3, guess: 'auto', xc: 'b3lyp',
    scf: { conv: 'normal', maxcycle: 128, levelshift: 0, soscf: false, smearing: 0 },
  });
  assert.deepEqual(dft.steps[0].options, { forces: true });
  assert.equal(dft.label, 'B3LYP-D3(BJ)/def2-SVP');
  validateJob(dft);
  // Sınır dışı değerler kırpılır
  const odd = S.buildSpec(model({ jobType: 'opt', method: 'hf', basis: 'sto-3g', maxcycles: 99999, grid: 42, scf: { maxcycle: 0, levelshift: 9 } }), WATER);
  assert.equal(odd.steps[0].options.maxcycles, 2000);
  assert.equal(odd.steps[0].level.grid, 9);
  assert.equal(odd.steps[0].level.scf.maxcycle, 1);
  assert.equal(odd.steps[0].level.scf.levelshift, 2);
  assert.equal(odd.steps[0].level.df, true, 'yoğunluk uydurma HF\'de de kendiliğinden açık');
  assert.equal(S.buildSpec(model({ method: 'hf', basis: 'sto-3g', df: false }), WATER).steps[0].level.df, false);
  assert.equal(S.buildSpec(model({ method: 'mp2', basis: 'cc-pvdz' }), WATER).steps[0].level.df, false, 'korelasyonlu yöntemin HF başvurusu tam integrallerle');
  // Yöntem satırları sürücüdeki level.label ile aynı
  const L = (o) => S.methodLabel(model(o));
  assert.equal(L({ method: 'pm6-d3h4' }), 'PM6-D3H4');
  assert.equal(L({ method: 'gfnff' }), 'GFN-FF');
  assert.equal(L({ method: 'hf', disp: 'none', basis: 'sto-3g' }), 'HF/STO-3G');
  assert.equal(L({ method: 'hf', disp: 'd3bj', ref: 'u', basis: '6-31g(d,p)' }), 'UHF-D3(BJ)/6-31G(d,p)');
  assert.equal(L({ method: 'dft', xc: 'wb97x-d', disp: 'none', basis: 'def2-tzvp' }), 'ωB97X-D/def2-TZVP');
  assert.equal(L({ method: 'dft', xc: 'pbe0', disp: 'd4', ref: 'ro', basis: 'aug-cc-pvtz' }), 'ROPBE0-D4/aug-cc-pVTZ');
  assert.equal(L({ method: 'dft', xc: 'mn15', disp: 'none', basis: 'pcsseg-1' }), 'MN15/pcSseg-1');
  // Kurulum job.json'a girer; yük ve çokluk şablona girmez
  assert.equal(gfn.setup.method, 'gfn2');
  assert.ok(!('charge' in gfn.setup) && !('mult' in gfn.setup));
});

test('şablonlar: uygulama, kullanıcı şablonu temizliği, açıklama', () => {
  const base = model({ charge: -1, mult: 1 });
  const std = S.applyTemplate(base, D.TEMPLATES.find((t) => t.id === 'std-opt'));
  assert.equal(std.method, 'dft');
  assert.equal(std.xc, 'b3lyp');
  assert.equal(std.disp, 'd3bj');
  assert.equal(std.basis, 'def2-svp');
  assert.equal(std.charge, -1, 'yük korunur');
  assert.equal(S.methodLabel(std), 'B3LYP-D3(BJ)/def2-SVP');
  const acc = S.applyTemplate(base, D.TEMPLATES.find((t) => t.id === 'accurate-sp'));
  assert.equal(S.methodLabel(acc), 'ωB97X-D/def2-TZVP');
  assert.equal(acc.jobType, 'sp');
  for (const t of D.TEMPLATES) {
    // EPR şablonu çiftleşmemiş elektron ister: radikal katyonla sınanır
    const radical = t.setup.jobType === 'epr' ? { charge: 1, mult: 2 } : {};
    const m = S.applyTemplate(model(radical), t);
    if (t.setup.jobType === 'pbc') continue; // birim hücre ister: calc-periodic.test.js
    // Etkileşim enerjisi iki parça ister: su dimeriyle sınanır
    const target = t.setup.jobType === 'bsse' ? { atoms: [...WATER.atoms, ...WATER.atoms.map(([e, x, y, z]) => [e, x + 2.9, y, z])], charge: 0, mult: 1 } : BENZENE;
    assert.deepEqual(S.validate(m, { ...target, ...radical }).errors, [], t.id);
  }
  // Uyumsuz dispersiyon şablondan gelirse fonksiyonelin varsayılanına düşer
  assert.equal(S.applyTemplate(model(), { setup: { method: 'dft', xc: 'm06-2x', disp: 'd4', basis: 'def2-svp' } }).disp, 'd3zero');
  // Kullanıcı şablonu: tanınmayan alanlar ve kötü değerler atılır
  const u = S.cleanUserTemplate({ id: '../x', name: '  Benim  ', setup: { method: 'pm7', jobType: 'opt', evil: 1, maxcycles: 5e6, basis: 'x'.repeat(100), scf: { conv: 'nope' } } });
  assert.match(u.id, /^u-[a-z0-9]+$/);
  assert.equal(u.name, 'Benim');
  assert.deepEqual(u.setup, { jobType: 'opt', method: 'pm7', maxcycles: 2000, scf: { conv: 'normal', maxcycle: 128, levelshift: 0, soscf: false, smearing: 0 } });
  assert.equal(S.cleanUserTemplate({ name: '' }), null);
  assert.equal(S.cleanUserTemplate(null), null);
  assert.equal(S.templateDesc({ method: 'gfn2', jobType: 'opt' }), 'GFN2 · Geometri iyileştirme');
});

test('veri: fonksiyonel tablosu sürücüyle aynı; temel setler tabloda; birim dönüşümleri', () => {
  const py = fs.readFileSync(path.join(ROOT, 'engines', 'driver', 'molview_qm', 'level.py'), 'utf8');
  const rows = {};
  const re = /^\s+'([a-z0-9-]+)':\s+\('([^']+)',\s*'[^']+',\s*(_ALL3|\(([^)]*)\)),\s*(?:'[^']*'|None),\s*(?:'[^']*'|None),\s*(?:'([a-z0-9]+)'|None)\),$/gm;
  for (const m of py.matchAll(re)) {
    const disp = m[3] === '_ALL3' ? ['none', 'd3zero', 'd3bj', 'd4'] : m[4].split(',').map((x) => x.trim().replace(/'/g, '')).filter(Boolean);
    rows[m[1]] = { label: m[2], disp, builtin: m[5] || null };
  }
  assert.equal(Object.keys(rows).length, 25, 'level.py satırları okundu');
  assert.deepEqual(D.FUNCTIONALS.map((f) => f.key).sort(), Object.keys(rows).sort());
  for (const f of D.FUNCTIONALS) {
    assert.equal(f.label, rows[f.key].label, f.key);
    assert.deepEqual(f.disp, rows[f.key].disp, f.key);
    assert.equal(f.builtin, rows[f.key].builtin, f.key);
    assert.ok(f.disp.includes(f.defDisp), f.key);
  }
  // Yöntem anahtarları sürücünün tanıdıklarıyla aynı
  const fam = (name) => [...py.match(new RegExp(`^${name} = \\{([^}]*)\\}`, 'm'))[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  const all = [...fam('FORCEFIELD'), ...fam('MLPOT'), ...fam('TIGHT_BINDING'), ...fam('NDDO'), ...fam('AB_INITIO'), ...fam('CORRELATED')];
  // Çift melezler: ad ve izinli dispersiyonlar sürücüdekiyle aynı
  const dhBlock = py.match(/^DOUBLE_HYBRID = \{([\s\S]*?)^\}/m)[1];
  const dh = [...dhBlock.matchAll(/^\s+'([^']+)':\s+\('([^']+)', '[^']*', \([^)]*\), \(([^)]*)\)/gm)].map((m) => ({ key: m[1], label: m[2], disp: [...m[3].matchAll(/'([^']+)'/g)].map((x) => x[1]) }));
  assert.equal(dh.length, 6);
  for (const r of dh) {
    assert.deepEqual({ label: D.METHOD[r.key].label, disp: D.METHOD[r.key].disp }, { label: r.label, disp: r.disp }, r.key);
    assert.ok(r.disp.includes(D.METHOD[r.key].defDisp), r.key);
    assert.ok(D.METHOD[r.key].dh && D.CORRELATED.includes(r.key), r.key);
  }
  assert.deepEqual(D.METHODS.map((m) => m.key).sort(), [...all, ...dh.map((r) => r.key)].sort());
  for (const b of D.BASES) assert.ok(globalThis.M3D.BASIS_TABLE[b.key], b.key);
  assert.equal(D.basisMissing('def2-svp', D.SYMBOLS).length, 0, 'def2 bütün periyodik tablo');
  assert.deepEqual(D.basisMissing('6-31g(d)', ['C', 'Br', 'I']), ['I']);
  assert.ok(D.basisHasEcp('def2-svp', ['I']));
  assert.ok(!D.basisHasEcp('def2-svp', ['Br']));
  assert.equal(D.SYMBOLS.length, 86);
  assert.equal(D.Z.Rn, 86);
  // Yakınsama ölçütleri sürücüdeki optimizer.CRITERIA ile aynı
  const opt = fs.readFileSync(path.join(ROOT, 'engines', 'driver', 'molview_qm', 'optimizer.py'), 'utf8');
  for (const [k, v] of Object.entries(D.OPT_CRITERIA)) {
    const m = opt.match(new RegExp(`'${k}': \\(([^)]*)\\)`));
    const nums = m[1].split(',').map(Number);
    assert.deepEqual([nums[1], nums[2], nums[3], nums[4]], [v.grms, v.gmax, v.drms, v.dmax], k);
  }
  // Birimler (CODATA 2018)
  assert.ok(Math.abs(U.convert(1, 'Eh', 'kcal/mol') - 627.5094740631) < 1e-9);
  assert.ok(Math.abs(U.convert(627.5094740631, 'kcal/mol', 'kJ/mol') - 2625.4996394799) < 1e-6);
  assert.ok(Math.abs(U.eVToNm(U.nmToEV(300)) - 300) < 1e-9);
  assert.equal(U.duration(42), '42 sn');
  assert.equal(U.fmt(NaN), '—');
});

test('Hessian: çözücüyle de analitik (RI ile); ddCOSMO ve RI kapalıyken sayısal (sürücüyle aynı kural)', () => {
  const gas = model({ jobType: 'optfreq', method: 'dft', xc: 'b3lyp', basis: 'def2-svp' });
  assert.equal(S.numericHessian(gas), false);
  assert.equal(S.hasSolvent(gas), false);
  const wet = (m, extra) => model({ ...gas, solvent: { model: m, name: 'water', eps: null }, ...extra });
  for (const m of ['pcm', 'cpcm', 'smd']) {
    assert.equal(S.hasSolvent(wet(m)), true, m);
    assert.equal(S.numericHessian(wet(m)), false, m);
    assert.equal(S.validate({ ...wet(m), hessian: 'analytic' }, WATER).errors.length, 0, m);
  }
  for (const sv of [wet('ddcosmo'), wet('pcm', { df: false }), wet('smd', { method: 'hf', df: false })]) {
    assert.equal(S.numericHessian(sv), true);
    const e = S.validate({ ...sv, hessian: 'analytic' }, WATER).errors.find((x) => x.code === 'E_UNSUP' && /sayısal türev/.test(x.msg));
    assert.ok(e);
    assert.deepEqual(e.fix, { hessian: 'auto' });
  }
  assert.equal(S.validate({ ...gas, hessian: 'analytic' }, WATER).errors.length, 0);
  // Dış alan ve nokta yükler: RI ile analitik
  for (const o of [{ field: '0,0,0.01' }, { points: '0 0 5 0.5' }]) {
    assert.equal(S.numericHessian({ ...gas, ...o }), false);
    assert.equal(S.numericHessian({ ...gas, ...o, df: false }), true);
    assert.deepEqual(S.validate({ ...gas, ...o, hessian: 'analytic' }, WATER).errors, []);
  }
});

test('frekans ölçekleri: yayımlanmış çiftler, bilinen fonksiyonel ve temel setlerle', () => {
  const D = require('../../js/calc-data.js');
  const get = (m) => { const r = D.freqScaleFor(m); return r && [r.freq, r.zpe]; };
  assert.deepEqual(get({ method: 'dft', xc: 'b3lyp', basis: 'def2-tzvp' }), [0.9671, 0.9896]);
  assert.deepEqual(get({ method: 'dft', xc: 'm06-2x', basis: 'def2-SVP' }), [0.949, 0.9762]);
  assert.deepEqual(get({ method: 'mp2', basis: 'def2-tzvpp' }), [0.9543, 0.976]);
  assert.equal(get({ method: 'dft', xc: 'scan', basis: 'def2-tzvp' }), null);
  const seen = new Set();
  for (const r of D.FREQ_SCALES) {
    assert.ok(D.BASIS[r.basis] && (r.method !== 'dft' || D.FUNCTIONAL[r.xc]), JSON.stringify(r));
    assert.ok(r.freq > 0.88 && r.freq < r.zpe && r.zpe < 1.03 && r.ref, JSON.stringify(r));
    const k = `${r.method}/${r.xc}/${r.basis}`;
    assert.ok(!seen.has(k), k);
    seen.add(k);
  }
});

test('VCD seçeneği: yalnız HF/DFT ve analitik Hessian; iş tanımı ve süre', () => {
  const M = { atoms: [['O', 0, 0, 0], ['H', 0.96, 0, 0], ['H', -0.24, 0.93, 0]], charge: 0, mult: 1 };
  const m = { ...S.defaultModel(), jobType: 'freq', method: 'dft', xc: 'b3lyp', basis: 'def2-svp', vcd: true, charge: 0, mult: 1 };
  const codes = (o) => S.validate({ ...m, ...o }, M).errors;
  assert.deepEqual(codes({}), []);
  assert.equal(S.buildSpec(m, M).steps[0].options.vcd, true);
  assert.equal(S.buildSpec({ ...m, vcd: false }, M).steps[0].options.vcd, undefined);
  assert.deepEqual(codes({ hessian: 'numeric' }).map((e) => e.fix), [{ hessian: 'auto' }]);
  assert.deepEqual(codes({ xc: 'wb97x-v' }).filter((e) => /VCD/.test(e.msg)).map((e) => e.fix), [{ vcd: false }]);
  assert.match(codes({ method: 'gfn2' }).map((e) => e.msg).join('|'), /VCD yalnız HF ve DFT/);
  assert.deepEqual(codes({ jobType: 'sp', hessian: 'numeric' }), []);
});

test('Raman lazeri ve ROA: adım seçenekleri, koşullar, süre', () => {
  const mol = { atoms: [['O', 0, 0, 0.117], ['H', 0, 0.757, -0.469], ['H', 0, -0.757, -0.469]], charge: 0, mult: 1 };
  const m = { ...S.defaultModel(), jobType: 'freq', method: 'dft', xc: 'b3lyp', disp: 'none', basis: 'def2-svp' };
  const opts = (x) => S.buildSpec({ ...m, ...x }, mol).steps.at(-1).options;
  const pick = (o) => [o.raman, o.raman_nm, o.roa];
  assert.deepEqual(pick(opts({})), [undefined, undefined, undefined]);
  assert.deepEqual(pick(opts({ raman: true })), [true, undefined, undefined]);
  assert.deepEqual(pick(opts({ raman: true, ramanNm: 785 })), [true, 785, undefined]);
  assert.deepEqual(pick(opts({ roa: true })), [true, 532, true]);
  assert.deepEqual(pick(opts({ jobType: 'vpt2', raman: true, roa: true })), [true, undefined, undefined]);
  const bad = (x) => S.validate({ ...m, roa: true, ...x }, mol).errors.map((e) => e.msg).join(' | ');
  assert.equal(bad({}), '');
  assert.match(bad({ ramanNm: 50 }), /200–100000 nm/);
  assert.match(bad({ xc: 'm06-2x' }), /ROA bu fonksiyonelle/);
  assert.match(bad({ df: false }), /yoğunluk uydurması/);
  assert.match(bad({ method: 'gfn2', basis: null }), /ROA yalnız HF ve DFT/);
  assert.match(S.validate({ ...m, raman: true, ramanNm: 785, xc: 'r2scan' }, mol).errors[0].msg, /Lazer dalga boyuna bağlı Raman bu fonksiyonelle/);
  assert.equal(S.validate({ ...m, raman: true, xc: 'r2scan' }, mol).errors.length, 0, 'statik Raman kısıtsız');
  const t = (x) => S.estimate({ ...m, ...x }, mol, { threads: 4 }).seconds;
  assert.ok(t({ roa: true }) > t({ raman: true, ramanNm: 532 }) && t({ raman: true, ramanNm: 532 }) > t({}));
  const u = S.cleanUserTemplate({ name: 'x', setup: { roa: true, ramanNm: 5 } });
  assert.deepEqual([u.setup.roa, u.setup.ramanNm], [true, 200]);
});

test('öğrenmeli kuvvet alanı: düzey modeli taşır, model yoksa uyarır', () => {
  // Yöntem listesinde kendi ailesiyle duruyor; temel set ve fonksiyonel istemez
  assert.equal(D.METHOD.mlpot.family, 'ml');
  assert.ok(!S.usesBasis('mlpot'));
  assert.equal(S.timeFamily({ ...S.defaultModel(), method: 'mlpot' }), 'ml');

  // Model ayarlarda seçili değilken kurulum hata verir ve yöntemi değiştirmeyi önerir
  S.setMlModel({ selected: false });
  const m = { ...S.defaultModel(), method: 'mlpot', jobType: 'opt' };
  const bad = S.validate(m, WATER).errors.filter((e) => /model seçilmedi/i.test(e.msg));
  assert.equal(bad.length, 1, 'model seçilmedi uyarısı');
  assert.equal(bad[0].fix.method, 'gfn2');

  // Seçili model klasörü kaybolmuşsa ayrı bir ileti
  S.setMlModel({ selected: true, exists: false, name: 'deneme' });
  assert.ok(S.validate(m, WATER).errors.some((e) => /bulunamıyor/i.test(e.msg)));

  // Seçiliyken kurulum geçerli ve düzey yalnız yöntem + arka uç taşır (yol ana süreçte eklenir)
  S.setMlModel({ selected: true, exists: true, name: 'deneme' });
  assert.deepEqual(S.validate(m, WATER).errors.filter((e) => /model/i.test(e.msg)), []);
  assert.deepEqual(S.levelOf(m), { method: 'mlpot', model: { backend: 'auto' } });
  assert.equal(S.levelOf({ ...m, mlModel: { backend: 'onnx', path: '/a/b', name: 'x' } }).model.path, '/a/b');

  // Elektronik özellikler bu yöntemde yok: Raman ve analitik Hessian engellenir
  assert.ok(S.validate({ ...m, jobType: 'optfreq', raman: true }, WATER).errors.some((e) => /Raman/.test(e.msg)));
  assert.ok(S.validate({ ...m, jobType: 'optfreq', hessian: 'analytic' }, WATER).errors.some((e) => /Analitik Hessian/.test(e.msg)));
  S.setMlModel(null);
});

test('öğrenmeli kuvvet alanı: model yolu işe ana süreçte yazılır', () => {
  const { withMlModel } = require('../../electron/qm/jobs');
  const steps = [{ type: 'opt', level: { method: 'mlpot', model: { backend: 'auto' } } }, { type: 'sp', level: { method: 'gfn2' } }];
  const out = withMlModel(steps, { path: '/modeller/x', backend: 'onnx', name: 'x' });
  assert.deepEqual(out[0].level.model, { backend: 'onnx', path: '/modeller/x', name: 'x' });
  assert.deepEqual(out[1].level, { method: 'gfn2' }, 'başka yöntemler değişmez');
  // Adımın kendi yolu varsa korunur; model seçili değilse adım olduğu gibi kalır
  assert.equal(withMlModel([{ type: 'sp', level: { method: 'mlpot', model: { backend: 'stub' } } }], { path: '/m' })[0].level.model.backend, 'stub');
  assert.deepEqual(withMlModel(steps, null)[0].level.model, { backend: 'auto' });
});
