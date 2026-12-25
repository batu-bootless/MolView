'use strict';
/* Titreşimler / Termokimya sekmelerinin saf işlevleri (js/calc-vib.js) ve sonuç paneline eklenen frekans satırları.
 * Kaynak veriler gerçek sürücü çalıştırmalarından: HF/STO-3G su, IEF-PCM (tests/fixtures/qm/freq_water_hf_pcm.json)
 * ve aynı geometride D2O, 350 K, 2 atm (freq_d2o_ref.json). İzotop değişikliğinde arayüz frekansları hesap
 * klasöründeki hessian.npy'den yeniden çözer: sonuç sürücünün D2O hesabıyla aynı olmalı. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('../../js/qm-units.js');
require('../../js/data/isotopes.js');
require('../../js/data/solvents.js');
require('../../js/thermo.js');
require('../../js/spectrum.js');
require('../../js/calc-data.js');
require('../../js/calc-setup.js');
const V = require('../../js/calc-vib.js');
const R = require('../../js/calc-results.js');
const TH = globalThis.M3D.Thermo;

const FIX = path.join(__dirname, '..', 'fixtures', 'qm');
const water = JSON.parse(fs.readFileSync(path.join(FIX, 'freq_water_hf_pcm.json'), 'utf8'));
const d2o = JSON.parse(fs.readFileSync(path.join(FIX, 'freq_d2o_ref.json'), 'utf8'));
const KCAL = 627.5094740631;

function rec() {
  return {
    state: { id: 'c-w', title: 'Su', formula: 'H2O', status: 'done', jobType: 'optfreq', label: 'HF/STO-3G', natoms: 3 },
    job: water.job, result: JSON.parse(JSON.stringify(water.result)), events: [], files: water.files,
  };
}
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} ≠ ${b} (±${tol})`);

test('extractFreq: sürücü sonucundan modlar, IR, Raman, termokimya ve dosyalar', () => {
  const fd = V.extractFreq(rec());
  assert.ok(fd);
  assert.equal(fd.n, 3);
  assert.equal(fd.freqs.length, 3);
  assert.equal(fd.modes.length, 3);
  assert.equal(fd.modes[0].length, 3);
  assert.equal(fd.ir.length, 3);
  assert.equal(fd.raman.length, 3);
  assert.equal(fd.imaginary, 0);
  assert.equal(fd.hessian, 'analytic');
  assert.equal(fd.pointGroup, 'C2v');
  assert.equal(fd.symAuto, 2);
  assert.deepEqual(fd.has, { modes: true, hessian: true, apt: true, aat: false, scatter: false });
  assert.equal(fd.solvent.model, 'pcm');
  // Sürücünün yazdığı su frekansları (HF/STO-3G, IEF-PCM): bükülme ~2164, gerilmeler ~4160 / 4404 cm⁻¹
  near(fd.freqs[0], 2163.77, 0.05, 'bükülme');
  near(fd.freqs[2], 4403.61, 0.05, 'asimetrik gerilme');
  // Frekans adımı olmayan hesapta veri yok
  const r = rec();
  r.result.steps = r.result.steps.filter((s) => s.type !== 'freq');
  assert.equal(V.extractFreq(r), null);
});

test('mod tablosu, spektrum çizgileri ve dışa aktarma', () => {
  const fd = V.extractFreq(rec());
  const rows = V.modeRows(fd, 0.9);
  assert.equal(rows.length, 3);
  near(rows[1].scaled, fd.freqs[1] * 0.9, 1e-9);
  assert.equal(rows[0].no, 1);
  const ir = V.sticksFor(fd, 'ir');
  assert.equal(ir.length, 3);
  assert.deepEqual(ir.map((s) => s.i), [0, 1, 2]);
  const eps = V.sticksFor(fd, 'ir', { irMode: 'eps' });
  near(eps[0].y, fd.ir[0] * 100 / Math.LN10, 1e-9, 'ε alanı');
  const cs = V.sticksFor(fd, 'raman', { ramanMode: 'cross', laserNm: 532 });
  assert.ok(cs.every((s) => s.y > 0 && s.y < 1e-25), 'Raman kesiti cm²/sr ölçeğinde');
  // Sanal mod çizgiye girmez
  const fd2 = { ...fd, freqs: [-120, ...fd.freqs.slice(1)] };
  assert.deepEqual(V.sticksFor(fd2, 'ir').map((s) => s.i), [1, 2]);
  const csv = V.modesCSV(fd, 1).trim().split('\n');
  assert.equal(csv.length, 4);
  assert.match(csv[0], /^mod,simetri,frekans_cm-1/);
  // su C2v: Γ_vib = 2A1 + B2 (molekül düzlemi yz)
  assert.deepEqual(V.modeRows(fd, 1).map((r) => r.sym), ['A1', 'A1', 'B2']);
  assert.deepEqual(csv.slice(1).map((l) => l.split(',')[1]), ['A1', 'A1', 'B2']);
  const xyz = V.modeXYZ(fd, 1, { frames: 10 }).trim().split('\n');
  assert.equal(xyz.length, 10 * 5);
});

test('yer değiştirme ve animasyon kareleri: en büyük yer değiştirme istenen genlikte', () => {
  const fd = V.extractFreq(rec());
  const mode = fd.modes[2];
  const moved = V.displacedAtoms(fd.atoms, mode, 0.1);
  const dmax = Math.max(...moved.map((a, k) => Math.hypot(a[1] - fd.atoms[k][1], a[2] - fd.atoms[k][2], a[3] - fd.atoms[k][3])));
  near(dmax, 0.1, 1e-5, 'itme');
  const back = V.displacedAtoms(fd.atoms, mode, -0.1);
  near(back[1][2] - fd.atoms[1][2], -(moved[1][2] - fd.atoms[1][2]), 1e-6, 'ters yön');
  const fr = V.vibFrames(fd.atoms, mode, { amplitude: 0.3, frames: 20 });
  assert.equal(fr.length, 20);
  assert.deepEqual(fr[0].map((a) => a.slice(1)), fd.atoms.map((a) => a.slice(1)));
  const q = fr[5];
  const amp = Math.max(...q.map((a, k) => Math.hypot(a[1] - fd.atoms[k][1], a[2] - fd.atoms[k][2], a[3] - fd.atoms[k][3])));
  near(amp, 0.3, 1e-9, 'çeyrek dönemde tam genlik');
});

test('termokimya: hesabın kendi ayarlarıyla sürücü değerleri aynen çıkar', () => {
  const fd = V.extractFreq(rec());
  const s = V.defaultSettings(fd);
  assert.equal(s.symNumber, 2);
  assert.equal(s.qrrho, true);
  const out = V.recompute(fd, s, null);
  assert.equal(out.recomputedModes, false);
  for (const k of ['ZPE', 'E_0K', 'U', 'H', 'G']) near(out.thermo[k], fd.thermo[k], 1e-8, k);
  near(out.thermo.S, fd.thermo.S, 1e-12, 'S');
  const rows = V.thermoRows(out.thermo);
  assert.deepEqual(rows.map((r) => r.key), ['E0', 'ZPE', 'E_0K', 'U', 'H', 'G']);
  near(rows.find((r) => r.key === 'G').corr, out.thermo.G - out.thermo.E0, 1e-12);
  const parts = V.partRows(out.thermo);
  const tot = parts.find((r) => r.key === 'total');
  const sumU = parts.filter((r) => r.key !== 'total').reduce((a, r) => a + r.U, 0);
  near(tot.U, sumU, 1e-10, 'katkılar toplamı');
  // T değişince G değişir; S artar
  const hot = V.recompute(fd, { ...s, temperature: 400 }, null).thermo;
  assert.ok(hot.G < out.thermo.G);
  assert.ok(hot.S > out.thermo.S);
});

test('termokimya: izotop değişikliği Hessian dosyasından yeniden çözülür (sürücünün D2O hesabıyla aynı)', () => {
  const fd = V.extractFreq(rec());
  const bin = {
    hessian: TH.parseNpy(fs.readFileSync(path.join(FIX, 'freq_water_hessian.npy'))),
    apt: TH.parseNpy(fs.readFileSync(path.join(FIX, 'freq_water_apt.npy'))),
  };
  const s = { ...V.defaultSettings(fd), temperature: 350, pressure: 2, qrrho: true, isotopes: { 1: 2, 2: 2 } };
  assert.throws(() => V.recompute(fd, s, null), /Hessian/);
  const out = V.recompute(fd, s, bin);
  assert.equal(out.recomputedModes, true);
  d2o.freqs_cm.forEach((f, i) => near(out.freqs[i], f, 0.05, `D2O frekans ${i + 1}`));
  d2o.ir_kmmol.forEach((v, i) => near(out.ir[i], v, 0.02, `D2O IR ${i + 1}`));
  d2o.masses_amu.forEach((m, i) => near(out.masses[i], m, 1e-6, 'kütle'));
  for (const k of ['ZPE', 'H', 'S']) near(out.thermo[k], d2o.thermo[k], k === 'S' ? 1e-10 : 2e-7, `D2O ${k}`);
  // G: iki ayrı SCF'nin E0 farkı (≤1e-8) dışında aynı
  near(out.thermo.G - out.thermo.E0, d2o.thermo.G - d2o.thermo.E0, 2e-7, 'D2O G düzeltmesi');
  assert.equal(out.modes.length, 3);
  assert.equal(out.redMass.length, 3);
});

test('1 M standart durum: RT·ln(24,46) ≈ 1,894 kcal/mol (298,15 K)', () => {
  near(V.std1MCorrection(298.15) * KCAL, 1.8943, 5e-4);
  const fd = V.extractFreq(rec());
  const s = V.defaultSettings(fd);
  const a = V.recompute(fd, s, null);
  const b = V.recompute(fd, { ...s, std1M: true }, null);
  near(V.thermoRows(b.thermo, b.std1M).find((r) => r.key === 'G').abs - a.thermo.G, V.std1MCorrection(298.15), 1e-12);
  // CSV: ondalık nokta, bütün satırlar
  const csv = V.thermoCSV(a.thermo, s, 0);
  assert.match(csv, /"Gibbs serbest enerjisi \(G\)",-74\.\d+/);
  assert.match(csv, /"simetri sayısı",2/);
});

test('tepkime: denkleştirme, enerji farkları ve uyarılar', () => {
  const sp = (id, counts, E0, th, extra = {}) => ({ id, title: id, formula: id, counts, charge: 0, label: 'B3LYP/def2-SVP', solvent: '', hof: null, E0, thermo: th, ...extra });
  const t = (E0, zpe, H, G) => ({ ZPE: zpe, E_0K: E0 + zpe, H: E0 + H, G: E0 + G, T: 298.15, P: 1, imag: 0 });
  const H2 = sp('H2', { H: 2 }, -1.17, t(-1.17, 0.01, 0.0133, -0.0015));
  const O2 = sp('O2', { O: 2 }, -150.2, t(-150.2, 0.0037, 0.0070, -0.0163));
  const H2O = sp('H2O', { H: 2, O: 1 }, -76.4, t(-76.4, 0.0213, 0.025, 0.0036));
  const r = V.reaction([{ sp: H2, coef: 2 }, { sp: O2, coef: 1 }], [{ sp: H2O, coef: 2 }]);
  assert.equal(r.balance.ok, true);
  near(r.dE, 2 * -76.4 - (2 * -1.17 + -150.2), 1e-12, 'ΔE');
  near(r.dH, 2 * (-76.4 + 0.025) - (2 * (-1.17 + 0.0133) + (-150.2 + 0.007)), 1e-12, 'ΔH');
  near(r.dE0K, 2 * (-76.4 + 0.0213) - (2 * (-1.17 + 0.01) + (-150.2 + 0.0037)), 1e-12, 'ΔE0');
  assert.equal(r.T, 298.15);
  assert.deepEqual(r.warnings, []);
  // 1 M: Δn = 2 − 3 = −1
  const r1 = V.reaction([{ sp: H2, coef: 2 }, { sp: O2, coef: 1 }], [{ sp: H2O, coef: 2 }], { std1M: true });
  near(r1.dG - r.dG, -V.std1MCorrection(298.15), 1e-12, 'Δn·RT ln');
  // Denkleşmemiş: ürünlerde 1 O eksik
  const bad = V.reaction([{ sp: H2, coef: 1 }, { sp: O2, coef: 1 }], [{ sp: H2O, coef: 1 }]);
  assert.equal(bad.balance.ok, false);
  assert.deepEqual(bad.balance.diff, { O: -1 });
  // Frekanssız tür → ΔH/ΔG yok, uyarı; farklı yöntem → uyarı
  const bare = { ...H2O, thermo: null, label: 'GFN2' };
  const w = V.reaction([{ sp: H2, coef: 2 }, { sp: O2, coef: 1 }], [{ sp: bare, coef: 2 }]);
  assert.equal(w.dH, null);
  assert.equal(w.dG, null);
  assert.ok(Number.isFinite(w.dE));
  assert.ok(w.warnings.some((x) => /farklı yöntem/.test(x)));
  assert.ok(w.warnings.some((x) => /frekans yok/.test(x)));
});

test('speciesOf: bitmiş hesaptan tür; rapor blokları', () => {
  const sp = V.speciesOf(rec());
  assert.deepEqual(sp.counts, { O: 1, H: 2 });
  assert.ok(sp.thermo && Number.isFinite(sp.thermo.G));
  assert.match(sp.solvent, /IEF-PCM|pcm/);
  const fd = V.extractFreq(rec());
  const th = V.recompute(fd, V.defaultSettings(fd), null).thermo;
  const html = V.thermoBlock(rec(), th, V.defaultSettings(fd), 0, 'kcal/mol');
  assert.match(html, /Termokimya tablosu/);
  assert.match(html, /Gibbs serbest enerjisi/);
  assert.match(html, /T = 298,15 K/);
  const mh = V.modesBlock(rec(), 1);
  assert.match(mh, /Titreşim tablosu/);
  assert.equal((mh.match(/<tr><td>/g) || []).length, 3);
  const r = rec();
  r.state.title = '<b>x</b>';
  assert.ok(!V.modesBlock(r, 1).includes('<b>x</b>'), 'başlık kaçışlı');
});

test('sonuç paneli: frekans ve çözücü satırları, iş türü etiketleri', () => {
  const sum = R.extractSummary(rec());
  const keys = sum.map((r) => r.key);
  for (const k of ['total', 'imag', 'lowfreq', 'zpe', 'H', 'G', 'solv']) assert.ok(keys.includes(k), k);
  assert.equal(sum.find((r) => r.key === 'imag').value, 0);
  const solv = sum.find((r) => r.key === 'solv');
  assert.match(solv.label, /elektrostatik/);
  assert.equal(solv.detail, 'IEF-PCM · Su');
  const info = Object.fromEntries(R.extractInfo(rec()));
  assert.equal(info['Ortam'], 'IEF-PCM · Su');
  assert.match(info['İyileştirme'], /Yakınsadı/);
  assert.match(info['Frekans'], /analitik Hessian/);
  assert.match(info['Frekans'], /C2v/);
  assert.match(info['Termokimya'], /yarı-RRHO/);
  assert.equal(R.JOB_LABEL.optfreq, 'İyileştirme + frekans');
  assert.equal(R.JOB_LABEL_EN.freq, 'Frequencies');
  assert.equal(R.stepOf(rec().result, 'opt').type, 'opt');
  assert.equal(R.solventText({ model: 'cpcm', label: 'C-PCM', eps: 20 }), 'C-PCM · ε = 20,00');
});

/* ---------- VCD ---------- */
const mox = JSON.parse(fs.readFileSync(path.join(FIX, 'vcd-methyloxirane.json'), 'utf8'));
function moxRec(over = {}) {
  const step = { type: 'freq', ok: true, atoms: mox.atoms, freqs_cm: mox.freqs_cm, ir_kmmol: mox.ir_kmmol, vcd_rot: mox.vcd_rot, masses_amu: mox.masses_amu, modes: mox.modes, thermo: mox.thermo, energy: {}, ...over };
  return { state: { id: 'c-m', title: 'Metiloksiran' }, job: { molecule: { mult: 1 } }, result: { steps: [step] }, files: ['modes.json', 'hessian.npy', 'apt.npy', 'aat.npy'] };
}
const moxBin = () => ({ hessian: { shape: [30, 30], data: Float64Array.from(mox.hessian) }, apt: { shape: [10, 3, 3], data: Float64Array.from(mox.apt) }, aat: { shape: [10, 3, 3], data: Float64Array.from(mox.aat) } });

test('VCD: dönme şiddetleri sürücüyle aynı; ayna eşinde işaret döner; izotopla yeniden hesaplanır', () => {
  const fd = V.extractFreq(moxRec());
  assert.ok(fd.has.aat && fd.vcd.length === 24);
  const b = moxBin();
  const xyz = mox.atoms.map((a) => a.slice(1));
  const hm = TH.harmonic(xyz, b.hessian, mox.masses_amu);
  TH.rotationalStrengths(hm.normMode, b.apt, b.aat).forEach((v, i) => near(v, mox.vcd_rot[i], 2e-3, `mod ${i + 1}`));
  // z → −z: Hessian ve kutup tensörü aynalanır, eksenel tensör ayrıca işaret değiştirir
  const s3 = [1, 1, -1];
  const s = (i) => s3[i % 3];
  const mir = TH.harmonic(xyz.map((r) => [r[0], r[1], -r[2]]), { shape: [30, 30], data: b.hessian.data.map((v, i) => v * s(Math.floor(i / 30)) * s(i % 30)) }, mox.masses_amu);
  const flip = (t, k) => ({ data: t.data.map((v, i) => k * v * s(Math.floor(i / 3)) * s(i % 3)) });
  TH.rotationalStrengths(mir.normMode, flip(b.apt, 1), flip(b.aat, -1)).forEach((v, i) => near(v, -mox.vcd_rot[i], 2e-3, `ayna ${i + 1}`));
  const r = V.recompute(fd, { ...V.defaultSettings(fd), isotopes: { 4: 2 } }, b);
  assert.equal(r.vcd.length, 24);
  assert.ok(r.vcd.some((v, i) => Math.abs(v - mox.vcd_rot[i]) > 1) && r.freqs[23] < mox.freqs_cm[23] + 1e-6);
  assert.equal(V.recompute(fd, { ...V.defaultSettings(fd), isotopes: { 4: 2 } }, { ...b, aat: null }).vcd, null);
});

test('VCD: çizgiler, zarf, ayna eşi, deneyle benzerlik, tablo ve CSV', () => {
  const fd = V.extractFreq(moxRec());
  const SP = globalThis.M3D.Spectrum;
  const o = { kind: 'vcd', fwhm: 10, shape: 'lorentz', scale: 0.97 };
  const st = V.sticksFor(fd, 'vcd', o);
  assert.equal(st.length, 24);
  const k = 5; // 900,7 cm⁻¹, R = +23,66
  near(st[k].y, (4e-44 / 9.184e-39) * mox.freqs_cm[k] * 0.97 * mox.vcd_rot[k], 1e-9);
  const s = V.spectrumSeries(fd, o);
  const env = s.list[0];
  assert.ok(Math.min(...env.y) < 0 && Math.max(...env.y) > 0, 'zarf iki işaretli');
  near(SP.area(env.x, env.y), st.reduce((a, q) => a + q.y, 0), 0.002, 'alan');
  const big = Math.max(...env.y.map(Math.abs));
  near(Math.max(...s.list[1].y.map(Math.abs)), big, 1e-9, 'en uzun çizgi zarfın tepesi kadar');
  const m = V.spectrumSeries(fd, { ...o, mirror: true });
  near(m.list[0].y[900], -env.y[900], 1e-12);
  assert.equal(s.match, null);
  const exp = { x: Array.from(env.x).reverse(), y: Array.from(env.y, (v) => v / big).reverse() };
  near(V.spectrumSeries(fd, { ...o, exp }).match, 1, 1e-6);
  near(V.spectrumSeries(fd, { ...o, exp, mirror: true }).match, -1, 1e-6);
  assert.equal(V.spectrumSeries(fd, { ...o, kind: 'ir', exp }).match, null);
  assert.equal(SP.overlap({ x: [0, 1], y: [1, 1] }, { x: [5, 6], y: [1, 1] }), null);
  const csv = V.modesCSV(fd).split('\n');
  const col = csv[0].split(',').indexOf('VCD_R_1e-44_esu2cm2');
  assert.ok(col > 0);
  assert.equal(Number(csv[k + 1].split(',')[col]), mox.vcd_rot[k]);
  assert.match(V.modesBlock(moxRec()), /VCD R \(10⁻⁴⁴ esu²·cm²\)/);
  assert.match(V.spectrumBlock(moxRec(), 'data:,', 'vcd'), /VCD spektrumu/);
  assert.equal(V.extractFreq(moxRec({ vcd_rot: null })).vcd, null);
});

/* ---------- Frekansa bağlı Raman ve ROA ---------- */
const rox = JSON.parse(fs.readFileSync(path.join(FIX, 'roa-methyloxirane.json'), 'utf8'));
const roaRec = () => {
  const r = moxRec({ raman_nm: rox.raman_nm, raman_activity: rox.raman_activity, raman_depol: rox.raman_depol, roa_invariants: rox.roa_invariants });
  r.files.push('scatter.npy');
  return r;
};
const roaBin = () => ({ ...moxBin(), scatter: { shape: [30, 45], data: Float64Array.from(rox.scatter) } });

test('ROA: saçılma tensörlerinden değişmezler sürücüyle aynı; ayna eşinde işaret döner; izotopla yeniden hesaplanır', () => {
  const b = roaBin();
  const xyz = mox.atoms.map((a) => a.slice(1));
  const hm = TH.harmonic(xyz, b.hessian, mox.masses_amu);
  const w = 45.56335252767 / 532;
  const r = TH.scattering(hm.normMode, b.scatter, w);
  r.act.forEach((v, i) => near(v, rox.raman_activity[i], 0.02 + 2e-3 * v, `Raman ${i + 1}`));
  r.depol.forEach((v, i) => near(v, rox.raman_depol[i], 5e-3, `dep. ${i + 1}`));
  r.roa.forEach((q, i) => q.forEach((v, k) => near(v, rox.roa_invariants[i][k], 0.01, `ROA ${i + 1}.${k}`)));
  // z → −z: kutuplanabilirlik aynalanır; G' ve A'nın çarpımları işaret değiştirir
  const s3 = [1, 1, -1];
  const g = (i) => s3[i % 3];
  const flip = Float64Array.from(rox.scatter, (v, i) => {
    const row = Math.floor(i / 45);
    const c = i % 45;
    const t = c < 9 ? g(Math.floor(c / 3)) * g(c) : c < 18 ? -g(Math.floor((c - 9) / 3)) * g(c) : g(Math.floor((c - 18) / 9)) * g(Math.floor((c - 18) / 3)) * g(c);
    return v * g(row) * t;
  });
  const mir = hm.normMode.map((q) => Array.from(q, (v, i) => v * g(i)));
  const m = TH.scattering(mir, { shape: [30, 45], data: flip }, w);
  m.act.forEach((v, i) => near(v, r.act[i], 1e-9));
  m.roa.forEach((q, i) => q.forEach((v, k) => near(v, -r.roa[i][k], 1e-9)));
  assert.equal(TH.scattering(hm.normMode, { shape: [30, 9], data: Float64Array.from({ length: 270 }, (_x, i) => rox.scatter[Math.floor(i / 9) * 45 + (i % 9)]) }).roa, null);

  const fd = V.extractFreq(roaRec());
  assert.equal(fd.ramanNm, 532);
  assert.ok(fd.has.scatter);
  const iso = V.recompute(fd, { ...V.defaultSettings(fd), isotopes: { 4: 2 } }, b);
  assert.equal(iso.roa.length, 24);
  assert.ok(iso.roa.some((v, i) => Math.abs(v - fd.roa[i]) > 1) && iso.raman.some((v, i) => Math.abs(v - fd.raman[i]) > 1));
  assert.equal(V.recompute(fd, { ...V.defaultSettings(fd), isotopes: { 4: 2 } }, moxBin()).raman, null);
});

test('ROA: saçılma geometrileri, spektrum, ayna eşi, tablo ve CSV', () => {
  const inv = [1, 2, 3];
  assert.deepEqual([V.roaOf(inv), V.roaOf(inv, 'forward'), V.roaOf(inv, 'right'), V.roaOf(null)], [72, 176, 12, null]);
  const fd = V.extractFreq(roaRec());
  const o = { kind: 'roa', fwhm: 10, shape: 'lorentz', scale: 1 };
  const st = V.sticksFor(fd, 'roa', o);
  near(st[16].y, 24 * rox.roa_invariants[16][1] + 8 * rox.roa_invariants[16][2], 1e-9);
  near(V.sticksFor(fd, 'roa', { ...o, roaGeom: 'right' })[16].y, 12 * rox.roa_invariants[16][1] - 4 * rox.roa_invariants[16][2], 1e-9);
  const s = V.spectrumSeries(fd, o);
  const m = V.spectrumSeries(fd, { ...o, mirror: true });
  assert.ok(Math.min(...s.list[0].y) < 0 && Math.max(...s.list[0].y) > 0);
  near(m.list[0].y[700], -s.list[0].y[700], 1e-12);
  assert.equal(V.specTitle('roa'), 'ROA spektrumu');
  const csv = V.modesCSV(fd).split('\n');
  const col = csv[0].split(',').indexOf('ROA_180_1e-4_A4/amu');
  near(Number(csv[17].split(',')[col]), fd.roa[16], 1e-3);
});
