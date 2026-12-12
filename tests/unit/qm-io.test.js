'use strict';
/*
 * Dosya köprüsü (F5): harici program girdisi/çıktısı, biçimlendirilmiş ara dosya, orbital dosyası, diğer kuantum
 * programı çıktısı, çok çerçeveli xyz, Z-matris ve temel fonksiyon değerlendiricisi.
 *
 * Örnek dosyalar: tests/fixtures/qm/ext (açık lisanslı örnek veri deposu, BSD-3; atıf README.md'de).
 * Beklenen değerlerin kaynağı her testin yanında yazılıdır: ya dosyanın kendi metni (satır alıntısıyla) ya da
 * aynı dosyaları bağımsız olarak okuyan açık kaynaklı ayrıştırıcının (1.8.1) verdiği değerler. Temel fonksiyon
 * değerleri (tests/fixtures/qm/gto) MolView'un kuantum motorunun kendi değerlendiricisinden üretildi
 * (tools/make_gto_fixtures.py).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

require('../../js/data/chem.js');
require('../../js/calc-data.js');
const ZM = require('../../js/qm-io/zmat.js');
const RM = require('../../js/qm-io/route-map.js');
const GJF = require('../../js/qm-io/gjf.js');
const GLOG = require('../../js/qm-io/glog.js');
const FCHK = require('../../js/qm-io/fchk.js');
const MOLDEN = require('../../js/qm-io/molden.js');
const ORCA = require('../../js/qm-io/orca.js');
const XYZ = require('../../js/qm-io/xyz.js');
const GTO = require('../../js/gto.js');
const TH = require('../../js/thermo.js');
const CUBE = require('../../js/cube.js');
const WFN = require('../../js/qm-io/wfn.js');
const CG = require('../../js/cube-gen.js');

const FIX = path.join(__dirname, '..', 'fixtures', 'qm');
const rd = (rel) => {
  const p = path.join(FIX, rel);
  return p.endsWith('.gz') ? zlib.gunzipSync(fs.readFileSync(p)).toString('utf8') : fs.readFileSync(p, 'utf8');
};
const near = (a, b, tol, msg) => assert.ok(Number.isFinite(a) && Math.abs(a - b) <= tol, `${msg || ''}: ${a} ≠ ${b} (±${tol})`);
const maxDiff = (a, b) => { assert.equal(a.length, b.length); let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
const log = (f) => GLOG.toResult(GLOG.parse(rd(`ext/g16/${f}`)));
const lastStep = (r) => r.result.steps[r.result.steps.length - 1];

/* ---------------- Z-matris ---------------- */

test('Z-matris: atom 1 başlangıçta, 2 +z ekseninde, 3 xz düzleminde (+x); uzaklık ve açı korunur', () => {
  const z = ZM.parse('O\nH 1 0.96\nH 1 0.96 2 104.5\n');
  assert.deepEqual(z.atoms[0].slice(1), [0, 0, 0]);
  assert.deepEqual(z.atoms[1].slice(1), [0, 0, 0.96]);
  near(z.atoms[2][2], 0, 1e-12, 'y = 0');
  assert.ok(z.atoms[2][1] > 0, 'üçüncü atom +x tarafında');
  const p = z.atoms.map((a) => a.slice(1));
  near(ZM.distance(p[0], p[2]), 0.96, 1e-12, 'O–H');
  near(ZM.angle(p[2], p[0], p[1]), 104.5, 1e-10, 'H–O–H');
});

test('Z-matris: değişkenli girdi, eksi işaretli değişken ve dihedral işareti (IUPAC)', () => {
  const txt = 'C\nO 1 r1\nH 1 r2 2 a1\nH 1 r2 2 a1 3 d1\n\nr1 1.21\nr2=1.10\na1 = 121.5\nd1 180.0\n';
  const z = ZM.parse(txt);
  const p = z.atoms.map((a) => a.slice(1));
  near(ZM.distance(p[0], p[1]), 1.21, 1e-12, 'C=O');
  near(Math.abs(ZM.dihedral(p[3], p[0], p[1], p[2])), 180, 1e-9, 'H–C–O–H');
  const z2 = ZM.parse('C\nC 1 1.54\nH 1 1.09 2 110\nH 2 1.09 1 110 3 -d\n\nd 60\n');
  const q = z2.atoms.map((a) => a.slice(1));
  near(ZM.dihedral(q[3], q[1], q[0], q[2]), -60, 1e-9, 'eksi değişken');
});

test('Z-matris gidiş-dönüşü: Kartezyen → iç koordinat → Kartezyen, en büyük uzaklık hatası < 1e-5 Å', () => {
  const r = log('dvb_ir.out.gz');
  const atoms = lastStep(r).atoms;
  const rows = ZM.fromCartesian(atoms);
  const back = ZM.parse(ZM.write(rows)).atoms;
  assert.equal(back.length, atoms.length);
  assert.ok(ZM.maxDistanceError(atoms, back) < 1e-5, `hata ${ZM.maxDistanceError(atoms, back)}`);
});

/* ---------------- Anahtar kelime eşlemesi ---------------- */

test('anahtar kelimeler → kurulum modeli → anahtar kelimeler (fonksiyonel, temel set, dispersiyon, çözücü, iş türü)', () => {
  const route = RM.parseRoute('#P B3LYP/6-31G(d) EmpiricalDispersion=GD3BJ Opt Freq SCRF=(SMD,Solvent=Water)');
  const m = RM.routeToModel(route);
  assert.deepEqual(
    { method: m.patch.method, xc: m.patch.xc, disp: m.patch.disp, basis: m.patch.basis, jobType: m.patch.jobType, solvent: m.patch.solvent },
    { method: 'dft', xc: 'b3lyp', disp: 'd3bj', basis: '6-31g(d)', jobType: 'optfreq', solvent: { model: 'smd', name: 'water', eps: null } },
  );
  assert.deepEqual(m.unsupported, []);
  const out = RM.modelToRoute(m.patch);
  const m2 = RM.routeToModel(RM.parseRoute(out.route));
  for (const k of ['method', 'xc', 'disp', 'basis', 'jobType']) assert.equal(m2.patch[k], m.patch[k], k);
  assert.deepEqual(m2.patch.solvent, m.patch.solvent);
});

test('anahtar kelimeler: karşılığı olmayanlar raporlanır (girdi denetimi)', () => {
  const m = RM.routeToModel(RM.parseRoute('#P MP4/6-31G(d) Opt=CalcAll'));
  assert.ok(m.unsupported.length >= 1, JSON.stringify(m));
});

/* ---------------- Harici program girdisi ---------------- */

const INPUTS = fs.readdirSync(path.join(FIX, 'ext/g16')).filter((f) => /\.(gjf|com|in)$/.test(f));

test('girdi: örnek girdilerin hepsi hatasız okunur; yük, çokluk ve atom sayısı dosyadakiyle aynı', () => {
  assert.ok(INPUTS.length >= 20);
  const want = {
    // dosyadaki "yük çokluk" satırı ve atom satırları
    'dvb_un_sp.gjf': [1, 2, 20], 'Mo4OCl4-sp.com': [-2, 1, 6], 'Trp_polar.com': [0, 1, 27], 'CO_TD_delta.gjf': [0, 1, 2],
    'water_ccsdt.com': [0, 1, 3], 'dvb_gopt.gjf': [0, 1, 20], 'dvb_ir.gjf': [0, 1, 0], // Geom=AllCheck: geometri ara dosyadan
  };
  for (const f of INPUTS) {
    const p = GJF.parse(rd(`ext/g16/${f}`));
    assert.ok(p.jobs.length >= 1, f);
    const j = p.jobs[0];
    if (want[f]) assert.deepEqual([j.charge, j.mult, j.atoms.length], want[f], f);
  }
});

test('girdi: kurulum modeli (yöntem, temel set, iş türü, açık kabuk, çözücü, dispersiyon)', () => {
  const pick = (f) => GJF.parse(rd(`ext/g16/${f}`)).jobs[0];
  assert.deepEqual(pick('dvb_gopt.gjf').model.patch, { method: 'dft', xc: 'b3lyp', disp: 'none', basis: 'sto-3g', jobType: 'opt', charge: 0, mult: 1 });
  const un = pick('dvb_un_sp.gjf').model.patch;
  assert.equal(un.ref, 'u');
  assert.equal(un.mult, 2);
  assert.deepEqual(pick('water_hf_solvent_smd.com').model.patch.solvent, { model: 'smd', name: 'toluene', eps: null });
  assert.equal(pick('dvb_dispersion_bp86_d3zero.in').model.patch.disp, 'd3zero');
  assert.equal(pick('dvb_raman.gjf').model.patch.raman, true);
  assert.equal(pick('Trp_polar.com').model.patch.jobType, 'polar');
  assert.equal(pick('dvb_scan_relaxed.gjf').modredundant.length, 1);
  assert.ok(pick('Mo4OCl4-sp.com').model.unsupported.length >= 1, 'Gen/ECP bölümleri raporlanır');
});

test('girdi: Z-matrisli girdinin Kartezyen karşılığı çıktıdaki ilk "Input orientation" ile aynı (≤ 1e-5 Å)', () => {
  for (const [inp, out] of [['dvb_gopt.gjf', 'dvb_gopt.out.gz'], ['dvb_raman.gjf', 'dvb_raman.out.gz']]) {
    const a = GJF.parse(rd(`ext/g16/${inp}`)).jobs[0].atoms;
    const p = GLOG.parse(rd(`ext/g16/${out}`));
    const g = p.jobs[0].geoms.find((x) => x.kind === 'input');
    assert.equal(a.length, g.atoms.length);
    const d = maxDiff(a.flatMap((x) => x.slice(1)), g.atoms.flatMap((x) => x.slice(1)));
    assert.ok(d < 1e-5, `${inp}: ${d}`);
  }
});

test('girdi yaz → oku: aynı kurulum modeli, aynı atomlar', () => {
  const j = GJF.parse(rd('ext/g16/dvb_gopt.gjf')).jobs[0];
  const w = GJF.write({ model: j.model.patch, atoms: j.atoms, title: 'deneme', charge: 0, mult: 1, nproc: 4, memMB: 2000 });
  assert.match(w.text, /^%mem=2000MB$/m);
  assert.match(w.text, /^%nprocshared=4$/m);
  assert.match(w.text, /^#P B3LYP\/STO-3G Opt/m);
  const j2 = GJF.parse(w.text).jobs[0];
  assert.deepEqual(j2.model.patch, j.model.patch);
  assert.ok(maxDiff(j2.atoms.flatMap((a) => a.slice(1)), j.atoms.flatMap((a) => a.slice(1))) < 1e-6);
  // Z-matrisle yazılan girdi de aynı yapıyı verir (iç koordinatlar korunur)
  const z = GJF.parse(GJF.write({ model: j.model.patch, atoms: j.atoms, zmatrix: true }).text).jobs[0];
  assert.equal(z.zmatrix, true);
  assert.ok(ZM.maxDistanceError(j.atoms, z.atoms) < 1e-5);
});

/* ---------------- Harici program çıktısı ---------------- */
// Beklenen değerler: dosya metni ve bağımsız ayrıştırıcının (1.8.1) aynı dosyadan okuduğu değerler.

test('çıktı: frekans işi — 54 mod, ilk/son frekans, IR, termokimya ("Sum of electronic and thermal Free Energies")', () => {
  const r = log('dvb_ir.out.gz');
  const s = lastStep(r);
  assert.equal(r.result.ok, true);
  assert.equal(s.type, 'freq');
  assert.equal(s.method_label, 'B3LYP/STO-3G');
  assert.equal(s.freqs_cm.length, 54);
  near(s.freqs_cm[0], 53.1981, 1e-4, 'ilk frekans');
  near(s.freqs_cm[53], 3548.332, 1e-4, 'son frekans');
  assert.equal(s.modes.length, 54);
  assert.equal(s.modes[0].length, 20);
  near(s.thermo.G, -382.164915, 1e-6, 'G');
  near(s.thermo.T, 298.15, 0, 'T');
  assert.equal(s.thermo.sym_number, 2);
  assert.equal(s.masses_amu.length, 20);
  near(s.energy.total_Eh, -382.308266602, 1e-9, 'SCF');
  assert.deepEqual(Object.keys(s.charges).sort(), ['apt', 'mulliken']);
});

test('çıktı: termokimya bizim hesaplayıcımızla yeniden çözülünce dış programla aynı (ZPE, U, H, G ≤ 1e-6 Eh)', () => {
  for (const f of ['dvb_ir.out.gz', 'dvb_raman.out.gz']) {
    const s = lastStep(log(f));
    const t = TH.thermo(s.thermo.E0, s.freqs_cm, s.masses_amu, s.atoms.map((a) => a.slice(1)), { temperature: 298.15, pressure_atm: 1, sym_number: 2, mult: 1, qrrho: false });
    for (const k of ['ZPE', 'U', 'H', 'G']) near(t[k], s.thermo[k], 1e-6, `${f} ${k}`);
    near(t.S, s.thermo.S, 1e-9, `${f} S`);
  }
});

test('çıktı: iyileştirme — döngüler, yakınsama ölçütleri ve yörünge', () => {
  const r = log('dvb_gopt.out.gz');
  const s = lastStep(r);
  assert.equal(s.type, 'opt');
  assert.equal(s.converged, true);
  assert.equal(s.cycles, 5);
  assert.equal(r.events.filter((e) => e.ev === 'opt').length, 5);
  assert.ok(r.files['traj.xyz'] && r.files['final.xyz']);
  const ev = r.events[r.events.length - 1];
  assert.ok(ev.converged.gmax && ev.converged.grms, 'son döngüde kuvvet ölçütleri sağlanmış');
  near(s.energy.total_Eh, -382.308266602, 1e-9, 'son enerji');
});

test('çıktı: uyarılmış durumlar (eV, nm, f, simetri, geçişler) ve orbitaller', () => {
  const s = lastStep(log('dvb_td.out.gz'));
  assert.equal(s.excited.states.length, 5);
  const s1 = s.excited.states[0];
  near(s1.E_eV, 5.3351, 1e-9, 'S1');
  near(s1.f, 0.1707, 1e-9, 'f');
  assert.equal(s1.spin, 'singlet');
  assert.ok(s1.transitions.length >= 1);
  assert.equal(s.orbitals.spin, 'restricted');
  assert.equal(s.orbitals.homo, 34);
  assert.equal(lastStep(log('CO_TD_delta.log.gz')).excited.states.length, 24);
});

test('çıktı: korelasyonlu enerji, kutuplanabilirlik, tarama, NMR, açık kabuk, çözücü', () => {
  const cc = lastStep(log('water_ccsdt.log'));
  assert.equal(cc.method_label, 'CCSD(T)/STO-3G');
  near(cc.energy.total_Eh, -75.017760422, 1e-9, 'CCSD(T)');
  near(lastStep(log('water_mp2.log')).energy.total_Eh, -75.002282127454, 1e-9, 'MP2');
  near(lastStep(log('Trp_polar.log.gz')).polarizability.alpha.iso_au, 74.124, 1e-3, 'α izotropik');
  const sc = lastStep(log('dvb_scan_unrelaxed.log.gz'));
  assert.equal(sc.type, 'scan');
  assert.equal(sc.scan.points.length, 13);
  const nmr = lastStep(log('dvb_nmr.log.gz'));
  assert.equal(nmr.nmr.shielding.length, 20);
  near(nmr.nmr.shielding[0].iso, 114.088, 1e-3, 'C1 perdeleme');
  const un = lastStep(log('dvb_un_sp.log.gz'));
  assert.equal(un.orbitals.spin, 'unrestricted');
  assert.deepEqual([un.charge, un.mult], [1, 2]);
  near(un.s2.value, 0.7778, 1e-4, '<S²>');
  assert.equal(lastStep(log('water_hf_solvent_smd.log')).solvent.name, 'Toluene');
});

test('çıktı: birden çok iş (Link1) ayrı adımlar olarak okunur', () => {
  const two = `${rd('ext/g16/water_mp2.log')}\n${rd('ext/g16/water_ccsdt.log')}`;
  const p = GLOG.parse(two);
  assert.equal(p.jobs.length, 2);
  const r = GLOG.toResult(p);
  assert.equal(r.result.steps.length, 2);
  assert.deepEqual(r.result.steps.map((s) => s.energy.kind), ['mp2', 'ccsd_t']);
  assert.ok(r.files['final-1.xyz'] && r.files['final-2.xyz']);
});

test('çıktı: yarım kalan dosya uyarıyla okunur, hata satırı hatayı bildirir', () => {
  const full = rd('ext/g16/water_mp2.log');
  const cut = full.slice(0, full.indexOf(' Normal termination'));
  const p = GLOG.parse(cut);
  assert.ok(p.warnings.some((w) => /tamamlanmamış/.test(w)));
  assert.equal(GLOG.toResult(p).result.ok, false);
  const err = `${cut}\n Error termination via Lnk1e in /x/l502.exe at Thu Jan 1 2026.\n`;
  const pe = GLOG.parse(err);
  assert.ok(pe.error);
  assert.equal(GLOG.toResult(pe).result.ok, false);
});

test('çıktı: biçime benzemeyen metin anlaşılır hatayla reddedilir', () => {
  assert.throws(() => GLOG.parse('merhaba dünya'), /benzemiyor/);
  assert.throws(() => FCHK.parse('merhaba'), /benzemiyor/);
  assert.throws(() => ORCA.parse('merhaba'), /benzemiyor/);
});

/* ---------------- Biçimlendirilmiş ara dosya ---------------- */

test('ara dosya: Hessian\'dan bizim çözümlememizle frekans, IR, indirgenmiş kütle ve modlar dış programın çıktısıyla aynı', () => {
  const f = FCHK.toResult(FCHK.parse(rd('ext/fchk/dvb_ir.fchk.gz')));
  const s = f.result.steps[0];
  const g = lastStep(log('dvb_ir.out.gz'));
  assert.equal(s.type, 'freq');
  assert.equal(s.freqs_cm.length, 54);
  assert.ok(maxDiff(s.freqs_cm, g.freqs_cm) < 1e-4, 'frekans');
  assert.ok(maxDiff(s.ir_kmmol, g.ir_kmmol) < 1e-4, 'IR');
  assert.ok(maxDiff(s.reduced_mass_amu, g.reduced_mass_amu) < 1e-4, 'indirgenmiş kütle');
  assert.ok(maxDiff(s.force_const_mdyn, g.force_const_mdyn) < 1e-4, 'kuvvet sabiti');
  for (const q of [0, 26, 53]) {
    const a = s.modes[q].flat();
    const b = g.modes[q].flat();
    const nb = Math.hypot(...b);
    const d = Math.min(maxDiff(a, b.map((v) => v / nb)), maxDiff(a, b.map((v) => -v / nb)));
    assert.ok(d < 1e-4, `mod ${q}: ${d}`);
  }
  // Simetri sayısı 1 ile: G farkı RT·ln 2 (dış program 2 kullanır)
  near(s.thermo.G - g.thermo.G, -298.15 * 3.166811563e-6 * Math.log(2), 2e-6, 'G (σ=1)');
  assert.ok(f.notes.some((n) => /simetri sayısı 1/.test(n)));
});

test('ara dosya: dalga fonksiyonu — CᵀSC = I, iz(PS) = N (analitik örtüşme), küresel d/f/g ve açık kabuk', () => {
  const cases = [['C_bigbasis.fchk.gz', 80, 6, true], ['dvb_un_sp.fchk.gz', 60, 69, false], ['water_mp2.fchk.gz', 7, 10, false]];
  for (const [file, nbf, nel, pure] of cases) {
    const w = FCHK.wavefunction(FCHK.parse(rd(`ext/fchk/${file}`)));
    assert.equal(w.nbf, nbf, file);
    if (pure) assert.ok(w.shells.some((sh) => sh.l === 4 && sh.pure), 'küresel g kabuğu');
    const B = GTO.makeBasis(w.shells, 'gaussian');
    const S = GTO.overlap(B);
    const n = B.nbf;
    for (const spin of Object.keys(w.mos)) {
      const mos = w.mos[spin].slice(0, 25);
      for (const a of mos) {
        for (const b of mos) {
          let v = 0;
          for (let i = 0; i < n; i++) { let r = 0; for (let j = 0; j < n; j++) r += S[i * n + j] * b.c[j]; v += a.c[i] * r; }
          near(v, a === b ? 1 : 0, 1e-7, `${file} ${spin} <i|j>`);
        }
      }
    }
    const P = w.densities['Total SCF Density'];
    let tr = 0;
    for (let i = 0; i < n * n; i++) tr += P[i] * S[i];
    near(tr, nel, 1e-6, `${file} iz(PS)`);
    if (w.densities['Spin SCF Density']) {
      let sp = 0;
      for (let i = 0; i < n * n; i++) sp += w.densities['Spin SCF Density'][i] * S[i];
      near(sp, 1, 1e-6, 'spin yoğunluğu integrali');
    }
  }
});

test('ara dosya: enerjiler, orbitaller, yükler; orbital dosyasına çevirme gidiş-dönüşü', () => {
  const r = FCHK.toResult(FCHK.parse(rd('ext/fchk/dvb_un_sp.fchk.gz')));
  const s = r.result.steps[0];
  near(s.energy.total_Eh, -382.0813927196577, 1e-9, 'E'); // dvb_un_sp.log: SCF Done E(UB3LYP) = -382.081392720
  assert.equal(s.orbitals.spin, 'unrestricted');
  assert.equal(s.mult, 2);
  assert.ok(s.charges.mulliken.length === 20);
  near(s.charges.mulliken.reduce((a, b) => a + b, 0), 1, 1e-5, 'Mulliken toplamı = yük');
  const mp2 = FCHK.toResult(FCHK.parse(rd('ext/fchk/water_mp2.fchk.gz'))).result.steps[0];
  near(mp2.energy.total_Eh, -75.002282127454, 1e-9, 'MP2 (water_mp2.log ile aynı)');
  // orbital dosyası: aynı temel set ve katsayılar
  const md = MOLDEN.parse(r.files['orbitals.molden']);
  assert.equal(md.nbf, 60);
  assert.equal(md.mos.filter((o) => o.spin === 'alpha').length, 60);
  assert.equal(md.mos.filter((o) => o.spin === 'beta').length, 60);
  assert.equal(md.mos.reduce((a, o) => a + o.occ, 0), 69);
  const w = r.wavefunction;
  const B1 = GTO.makeBasis(w.shells, 'gaussian');
  const B2 = GTO.makeBasis(md.shells, 'molden');
  const a1 = GTO.evalAO(B1, 0.3, -0.7, 0.4);
  const a2 = GTO.evalAO(B2, 0.3, -0.7, 0.4);
  const homo = 34;
  let v1 = 0;
  let v2 = 0;
  for (let i = 0; i < 60; i++) { v1 += w.mos.alpha[homo].c[i] * a1[i]; v2 += md.mos[homo].c[i] * a2[i]; }
  near(v2, v1, 1e-6 * Math.max(1, Math.abs(v1)), 'HOMO değeri');
});

test('ara dosya: kartezyen g bileşen sırası orbital dosyası sırasına doğru çevrilir', () => {
  const w = { shells: [{ l: 4, pure: false, center: [0, 0, 0], exps: [1], coefs: [1], atom: 0 }], mos: {} };
  const perm = FCHK.toMoldenOrder(w);
  const gs = GTO.ORDERS.gaussian.cart[4].map((e) => e.join(''));
  const ms = GTO.ORDERS.molden.cart[4].map((e) => e.join(''));
  assert.equal(perm.length, 15);
  perm.forEach((gi, mi) => assert.equal(gs[gi], ms[mi]));
});

/* ---------------- Orbital dosyası + temel fonksiyon değerlendiricisi ---------------- */

const GTO_CASES = fs.readdirSync(path.join(FIX, 'gto')).filter((f) => f.endsWith('.molden.gz')).map((f) => f.replace('.molden.gz', ''));

test('orbital dosyası + değerlendirici: motorun değerleriyle nokta nokta aynı (5D/6D, 7F/10F, 9G/15G, UHF)', () => {
  assert.equal(GTO_CASES.length, 7);
  for (const name of GTO_CASES) {
    const md = MOLDEN.parse(rd(`gto/${name}.molden.gz`));
    const ref = JSON.parse(rd(`gto/${name}.json.gz`));
    assert.equal(md.nbf, ref.nbf, name);
    const B = GTO.makeBasis(md.shells, 'molden');
    const alpha = md.mos.filter((o) => o.spin !== 'beta');
    const beta = md.mos.filter((o) => o.spin === 'beta');
    let errMo = 0;
    let errRho = 0;
    ref.points_bohr.forEach((p, k) => {
      const ao = GTO.evalAO(B, p[0], p[1], p[2]);
      const mo = (o) => { let v = 0; for (let i = 0; i < B.nbf; i++) v += o.c[i] * ao[i]; return v; };
      for (const [spin, set] of [['alpha', alpha], ['beta', beta]]) {
        const r = ref.mos[spin];
        if (!r) continue;
        r.index.forEach((idx, q) => { errMo = Math.max(errMo, Math.abs(mo(set[idx]) - r.values[q][k])); });
      }
      let rho = 0;
      for (const o of md.mos) if (o.occ > 0) rho += o.occ * mo(o) ** 2;
      errRho = Math.max(errRho, Math.abs(rho - ref.rho[k]) / Math.max(1e-6, Math.abs(ref.rho[k])));
    });
    assert.ok(errMo < 1e-9, `${name} MO hatası ${errMo}`);
    assert.ok(errRho < 1e-9, `${name} ρ göreli hatası ${errRho}`);
    // Ortonormallik (analitik örtüşme)
    const S = GTO.overlap(B);
    const n = B.nbf;
    const pick = alpha.slice(0, 8);
    for (const a of pick) for (const b of pick) {
      let v = 0;
      for (let i = 0; i < n; i++) { let r = 0; for (let j = 0; j < n; j++) r += S[i * n + j] * b.c[j]; v += a.c[i] * r; }
      near(v, a === b ? 1 : 0, 1e-10, `${name} <i|j>`);
    }
  }
});

test('orbital dosyası yaz → oku: aynı kabuklar, katsayılar ve doluluklar', () => {
  for (const name of ['water-631gs-5d', 'n2-qz-15g', 'ch2-triplet-uhf']) {
    const a = MOLDEN.parse(rd(`gto/${name}.molden.gz`));
    const b = MOLDEN.parse(MOLDEN.write({ atoms: a.atoms, shells: a.shells, mos: a.mos, title: name }));
    assert.equal(b.nbf, a.nbf);
    assert.deepEqual(b.shells.map((s) => [s.l, s.pure, s.exps.length]), a.shells.map((s) => [s.l, s.pure, s.exps.length]));
    assert.equal(b.mos.length, a.mos.length);
    for (let k = 0; k < a.mos.length; k += 7) {
      assert.equal(b.mos[k].spin, a.mos[k].spin);
      near(b.mos[k].occ, a.mos[k].occ, 1e-12, 'doluluk');
      assert.ok(maxDiff(Array.from(b.mos[k].c), Array.from(a.mos[k].c)) < 1e-9);
    }
    assert.ok(ZM.maxDistanceError(a.atoms, b.atoms) < 1e-6);
  }
  assert.throws(() => MOLDEN.write({ atoms: [['C', 0, 0, 0]], shells: [{ l: 2, pure: true, center: [0, 0, 0], exps: [1], coefs: [1], atom: 0 }, { l: 2, pure: false, center: [0, 0, 0], exps: [1], coefs: [1], atom: 0 }], mos: [] }), /karışık|aynı/i);
});

test('değerlendirici: ızgara, yoğunluk küpü ve integral (su 6-31G*: ∫ρ ≈ 10)', () => {
  const md = MOLDEN.parse(rd('gto/water-631gs-6d.molden.gz'));
  const B = GTO.makeBasis(md.shells, 'molden');
  const atomsB = md.atoms.map((a) => [a[0], a[1] / 0.529177210903, a[2] / 0.529177210903, a[3] / 0.529177210903]);
  const grid = GTO.gridFor(atomsB, { spacing: 0.3, pad: 5 });
  const data = GTO.evalGrid(B, grid, { moSet: md.mos.filter((o) => o.occ > 0).map((o) => ({ c: o.c, occ: o.occ })) });
  const dv = 0.3 ** 3;
  let N = 0;
  for (const v of data) N += v * dv;
  near(N, 10, 0.15, '∫ρ (düzgün ızgarada çekirdek tepesi kaba örneklenir)');
  const cube = GTO.toCube(grid, data, md.atoms, (s) => ({ O: 8, H: 1 })[s], { title: 'deneme' });
  const back = CUBE.parse(CUBE.write(cube));
  assert.deepEqual(back.n, grid.n);
  assert.deepEqual(back.atoms.map((a) => a.z), [8, 1, 1]);
  let N2 = 0;
  for (const v of back.data) N2 += v * dv;
  near(N2, N, 1e-4 * N, 'yazılıp okunan küpün integrali');
});

/* ---------------- Analitik integraller, sürücüyle aynı ızgara, hacim verisi üretimi ---------------- */
// Kaynak: tools/make_gto_fixtures.py — motorun kinetik enerji integrali iz(P·T), motorun .wfn yazıcısı ve
// hesap sürücüsünün küp üreticisi (props/cubes.generate, 'coarse' aralığı 0.5 bohr).

const mdOf = (name) => MOLDEN.parse(rd(`gto/${name}.molden.gz`));
const refOf = (name) => JSON.parse(rd(`gto/${name}.json.gz`));
const rhoRelErr = (basis, mos, ref) => {
  let w = 0;
  ref.points_bohr.forEach((p, k) => {
    const ao = GTO.evalAO(basis, p[0], p[1], p[2]);
    let r = 0;
    for (const o of mos) {
      if (!(o.occ > 0)) continue;
      let v = 0;
      for (let i = 0; i < basis.nbf; i++) v += o.c[i] * ao[i];
      r += o.occ * v * v;
    }
    w = Math.max(w, Math.abs(r - ref.rho[k]) / Math.max(1e-6, Math.abs(ref.rho[k])));
  });
  return w;
};

test('kinetik enerji integrali: iz(P·T) motorla aynı (≤ 1e-9 Eh; kartezyen/küresel d, f, g ve açık kabuk)', () => {
  for (const name of GTO_CASES) {
    const md = mdOf(name);
    const B = GTO.makeBasis(md.shells, 'molden');
    const T = GTO.kinetic(B);
    near(GTO.traceProduct(GTO.densityMatrix(md.mos, B.nbf), T), refOf(name).ekin, 1e-9, `${name} T`);
    for (let i = 0; i < B.nbf; i += 7) for (let j = 0; j < B.nbf; j += 5) near(T[i * B.nbf + j], T[j * B.nbf + i], 1e-14, 'simetri');
  }
});

test('ızgara: hesap sürücüsünün küp ızgarasıyla aynı köken, aralık ve nokta sayısı', () => {
  const md = mdOf('water-631gs-5d');
  const atomsB = md.atoms.map((a) => [a[0], a[1] / 0.529177210903, a[2] / 0.529177210903, a[3] / 0.529177210903]);
  const g = GTO.gridQuality(atomsB, 'coarse', { spacing: 0.5 });
  const c = CUBE.parse(rd('gto/water-631gs-5d-density.cube.gz'));
  assert.deepEqual(g.n, c.n);
  for (let k = 0; k < 3; k++) near(g.origin[k], c.origin[k], 5e-7, 'köken'); // dosyada 6 ondalık
  near(c.axes[0][0], g.spacing, 1e-12, 'aralık');
  // En çok nokta sınırı: büyük kutuda aralık sürücüdeki gibi büyütülür
  const big = GTO.gridQuality([['C', 0, 0, 0], ['C', 60, 0, 0], ['C', 0, 60, 0], ['C', 0, 0, 60]], 'medium');
  assert.ok(big.n[0] * big.n[1] * big.n[2] <= 1.25e6 && big.spacing > 0.25);
});

test('hacim verisi: orbital ve yoğunluk küpü sürücünün küpüyle nokta nokta aynı (dosyanın 6 anlamlı basamağı içinde)', async () => {
  const src = CG.fromWavefunction(MOLDEN.toWavefunction(mdOf('water-631gs-5d')));
  const r = await CG.generate(src, ['homo', 'density'], { quality: 'coarse', spacing: 0.5 });
  assert.deepEqual(r.cubes.map((c) => [c.name, c.kind, c.label]), [['cube-homo.cube', 'orbital', 'MO 5'], ['cube-density.cube', 'density', 'density']]);
  assert.equal(r.cubes[0].index, 4);
  for (const c of r.cubes) {
    const mine = CUBE.parse(r.texts.get(c.name));
    const ref = CUBE.parse(rd(`gto/water-631gs-5d-${c.item}.cube.gz`));
    assert.equal(mine.data.length, ref.data.length);
    let bad = 0;
    for (let i = 0; i < ref.data.length; i++) if (Math.abs(mine.data[i] - ref.data[i]) > 1.2e-5 * Math.abs(ref.data[i]) + 1e-9) bad++;
    assert.equal(bad, 0, `${c.name}: ${bad} nokta`);
    assert.equal(r.texts.get(c.name).split('\n').slice(0, 6).join('\n'), rd(`gto/water-631gs-5d-${c.item}.cube.gz`).split('\n').slice(0, 6).join('\n'));
  }
});

test('hacim verisi: açık kabukta spin yoğunluğu integrali nα − nβ, yoğunluk integrali N; desteklenmeyen istekler', async () => {
  const src = CG.fromWavefunction(MOLDEN.toWavefunction(mdOf('ch2-triplet-uhf')));
  const r = await CG.generate(src, ['spin', 'density', 'a:homo', 'b:lumo'], { quality: 'medium' });
  const integral = (name) => { const c = CUBE.parse(r.texts.get(name)); let s = 0; for (const v of c.data) s += v * c.axes[0][0] ** 3; return s; };
  near(integral('cube-spin.cube'), 2, 2e-3, '∫ spin');
  near(integral('cube-density.cube'), 8, 2e-3, '∫ ρ');
  assert.deepEqual(r.cubes.slice(2).map((c) => [c.label, c.spin, c.index]), [['α MO 5', 'a', 4], ['β MO 4', 'b', 3]]);
  await assert.rejects(CG.generate(src, ['esp']), /hesap motoruyla/);
  await assert.rejects(CG.generate(src, ['lumo+400']), /aralık dışında/);
  const w = CG.fromWfnFile(WFN.parse(rd('gto/water-631gs-5d.wfn.gz')));
  await assert.rejects(CG.generate(w, ['lumo']), /yalnız dolu/);
});

test('ilkel açılımlı dosya: motorun yazdığı .wfn okunur, yoğunluk motorla aynı (≤ 1e-7 göreli)', () => {
  for (const name of ['water-631gs-5d', 'ch2o-tz-7f', 'n2-qz-9g']) {
    const p = WFN.parse(rd(`gto/${name}.wfn.gz`));
    const ref = refOf(name);
    assert.equal(p.atoms.length, ref.points_bohr.length ? p.atoms.length : 0);
    assert.ok(p.mos.every((m) => m.occ === 2 && m.spin === 'alpha'));
    assert.ok(rhoRelErr(WFN.toBasis(p), p.mos, ref) < 1e-7, name);
  }
});

test('ilkel açılımlı dosya yaz → oku: yoğunluk, enerji, virial oranı; sabit sütunlu düzen', () => {
  for (const name of GTO_CASES) {
    const md = mdOf(name);
    const ref = refOf(name);
    const wf = MOLDEN.toWavefunction(md);
    const txt = WFN.write(wf, { energy: ref.energy, title: name });
    const p = WFN.parse(txt);
    const nocc = md.mos.filter((o) => o.occ > 0).length;
    assert.equal(p.mos.length, nocc, name);
    // Katsayılar 8 anlamlı basamakla yazılır (biçimin D16.8 alanı)
    assert.ok(rhoRelErr(WFN.toBasis(p), p.mos, ref) < 2e-6, name);
    near(p.energy, ref.energy, 1e-11, 'enerji');
    near(p.virial, -(ref.energy - ref.ekin) / ref.ekin, 1e-8, 'virial');
    if (name === 'ch2-triplet-uhf') assert.deepEqual([p.mos.filter((m) => m.spin === 'alpha').length, p.mos.filter((m) => m.spin === 'beta').length], [5, 3]);
    const lines = txt.split('\n');
    assert.match(lines[1], /^GAUSSIAN {0,14}\d+ MOL ORBITALS {0,6}\d+ PRIMITIVES {0,8}\d+ NUCLEI$/);
    const nuc = lines[2];
    assert.equal(nuc.slice(20, 23), ' 1)');
    near(Number(nuc.slice(24, 36)), md.atoms[0][1] / 0.529177210903, 1e-8, 'x sütunu');
    assert.equal(nuc.slice(60, 70), '  CHARGE =');
    assert.ok(lines.some((l) => /^EXPONENTS ( \d\.\d{7}D[-+]\d\d)+$/.test(l)));
  }
  assert.equal(WFN.fd(-0.000123456789, 16, 8), ' -0.12345679D-03');
  assert.equal(WFN.fd(9.999999999, 14, 7), ' 0.1000000D+02');
});

test('ara dosya yaz → oku: orbitaller, yoğunluklar, yük/çokluk; orbital dosyasından çevirme (kartezyen g dahil)', () => {
  for (const name of GTO_CASES) {
    const ref = refOf(name);
    const wf = MOLDEN.toWavefunction(mdOf(name));
    const txt = FCHK.write(wf, { energy: ref.energy, scfEnergy: ref.energy, method: ref.method === 'b3lyp' ? 'B3LYP' : 'HF', basis: ref.basis, title: name, mulliken: wf.atoms.map((a, i) => 0.1 * i), dipole_au: [0, 0, 0.7] });
    const f = FCHK.parse(txt);
    const w = FCHK.wavefunction(f);
    assert.deepEqual([w.charge, w.mult], [ref.charge, ref.mult], name);
    assert.equal(w.nbf, ref.nbf);
    near(f.fields.get('Total Energy'), ref.energy, 1e-12, 'E'); // E22.15
    assert.equal(f.method, ref.mult > 1 ? `U${ref.method === 'b3lyp' ? 'B3LYP' : 'HF'}` : `R${ref.method === 'b3lyp' ? 'B3LYP' : 'HF'}`);
    const B = GTO.makeBasis(w.shells, 'gaussian');
    let e = 0;
    ref.points_bohr.forEach((p, k) => {
      const ao = GTO.evalAO(B, p[0], p[1], p[2]);
      for (const sp of ['alpha', 'beta']) {
        const r = ref.mos[sp];
        if (!r) continue;
        r.index.forEach((idx, q) => { let v = 0; for (let i = 0; i < B.nbf; i++) v += w.mos[sp][idx].c[i] * ao[i]; e = Math.max(e, Math.abs(v - r.values[q][k])); });
      }
    });
    assert.ok(e < 2e-7, `${name} MO ${e}`); // E16.8
    const S = GTO.overlap(B);
    const nel = refOf(name).mult === 3 ? 8 : { 'water-631gs-5d': 10, 'water-631gs-6d': 10, 'ch2o-tz-7f': 16 }[name] || 14;
    near(GTO.traceProduct(w.densities['Total SCF Density'], S), nel, 1e-7, 'iz(PS)');
    if (ref.mult === 3) near(GTO.traceProduct(w.densities['Spin SCF Density'], S), 2, 1e-7, 'spin');
    else assert.equal(w.densities['Spin SCF Density'], undefined);
    const r = FCHK.toResult(f).result.steps[0];
    near(r.charges.mulliken[1], 0.1, 1e-12, 'Mulliken');
    near(r.dipole_D[2], 0.7 * 2.541746473, 1e-8, 'dipol');
  }
});

test('ara dosya yaz → oku: Hessian ve kütlelerle frekanslar korunur (dış programın ara dosyasından çevirerek)', () => {
  const f0 = FCHK.parse(rd('ext/fchk/dvb_ir.fchk.gz'));
  const r0 = FCHK.toResult(f0);
  const w = FCHK.wavefunction(f0);
  const s0 = r0.result.steps[0];
  const txt = FCHK.write(w, {
    energy: f0.fields.get('Total Energy'), method: 'B3LYP', basis: 'STO-3G', jobType: 'Freq',
    masses: Array.from(f0.fields.get('Real atomic weights')), hessian_lower: Array.from(f0.fields.get('Cartesian Force Constants')),
    dipole_au: Array.from(f0.fields.get('Dipole Moment')),
  });
  const s1 = FCHK.toResult(FCHK.parse(txt)).result.steps[0];
  assert.equal(s1.freqs_cm.length, 54);
  assert.ok(maxDiff(s1.freqs_cm, s0.freqs_cm) < 1e-3, 'frekans');
  near(s1.energy.total_Eh, s0.energy.total_Eh, 1e-12, 'E');
  assert.ok(maxDiff(Array.from(FCHK.wavefunction(FCHK.parse(txt)).mos.alpha[34].c), Array.from(w.mos.alpha[34].c)) < 1e-8, 'HOMO katsayıları');
});

/* ---------------- Diğer kuantum programı çıktısı ---------------- */
// Beklenen değerler: dosya metni ve bağımsız ayrıştırıcının (1.8.1) aynı dosyadan okuduğu değerler.

const orca = (f) => ORCA.toResult(ORCA.parse(rd(`ext/orca5/${f}`)));

test('diğer program: tek nokta — enerji, orbitaller, yükler, dipol, düzey', () => {
  const r = orca('dvb_sp.out.gz');
  const s = r.result.steps[0];
  assert.equal(r.result.ok, true);
  assert.equal(r.result.imported.kind, 'external-out');
  assert.equal(s.method_label, 'B3LYP/STO-3G');
  assert.deepEqual([s.level.method, s.level.xc, s.level.basis], ['dft', 'b3lyp', 'sto-3g']);
  near(s.energy.total_Eh, -382.05510861, 1e-8, 'E'); // "FINAL SINGLE POINT ENERGY -382.055108614160"
  assert.equal(s.nbasis, 60);
  assert.equal(s.orbitals.homo, 34);
  near(s.orbitals.homo_eV, -4.0652, 1e-3, 'HOMO');
  near(s.charges.mulliken[0], -0.004552, 1e-9, 'Mulliken C1');
  assert.ok(s.charges.lowdin && s.charges.hirshfeld);
});

test('diğer program: frekans — öteleme/dönme sıfırları atılır; IR, modlar, dış programın termokimyası', () => {
  const s = orca('dvb_ir.out.gz').result.steps[0];
  assert.equal(s.type, 'freq');
  assert.equal(s.freqs_cm.length, 54); // "The total number of vibrations considered is 54"
  near(s.freqs_cm[0], 45.66, 1e-9, 'ilk');
  near(s.freqs_cm[53], 3546.0, 1e-9, 'son');
  near(s.ir_kmmol[8], 6.13, 1e-9, 'IR (468.20 cm⁻¹)');
  assert.equal(s.modes.length, 54);
  near(Math.hypot(...s.modes[0].flat()), 1, 1e-12, 'mod normu');
  near(s.thermo.G, -381.91112705, 1e-9, 'G'); // "Final Gibbs free energy ... -381.91112705 Eh"
  near(s.thermo.H, -381.86823907, 1e-9, 'H');
  near(s.thermo.ZPE, 0.17701962, 1e-9, 'ZPE');
  assert.equal(s.thermo.sym_number, 2);
  near(s.masses_amu.reduce((a, b) => a + b, 0), 130.19, 0.005, 'toplam kütle ("Total Mass 130.19 AMU")');
  // Dış program titreşim entropisinde yarı-RRHO kullanır; aynı ayarla bizim hesaplayıcımız aynı G'yi verir
  assert.equal(s.thermo_options.qrrho, true);
  const t = TH.thermo(s.thermo.E0, s.freqs_cm, s.masses_amu, s.atoms.map((a) => a.slice(1)), { temperature: 298.15, pressure_atm: 1, sym_number: 2, mult: 1, qrrho: true, freq0: 100 });
  near(t.G, s.thermo.G, 2e-6, 'yeniden hesaplanan G');
  near(t.H, s.thermo.H, 1e-6, 'yeniden hesaplanan H');
});

test('diğer program: iyileştirme döngüleri, yakınsama ölçütleri, uyarılmış durumlar, CCSD', () => {
  const o = orca('dvb_gopt.out.gz');
  const s = o.result.steps[0];
  assert.equal(s.type, 'opt');
  assert.equal(s.converged, true);
  assert.equal(o.events.length, 3);
  const last = o.events[2];
  near(last.dE, -6.6688e-6, 1e-10, 'enerji değişimi');
  near(last.gmax, 0.0001400469, 1e-12, 'MAX gradient');
  near(last.drms, 0.000172421, 1e-12, 'RMS step');
  near(s.energy.total_Eh, -382.055133372796, 1e-8, 'son enerji');
  const td = orca('dvb_td.out.gz').result.steps[0];
  assert.equal(td.type, 'td');
  assert.equal(td.excited.states.length, 10);
  const bright = td.excited.states.find((x) => x.f > 1);
  near(bright.E_eV, 5.732, 1e-9, 'parlak durum');
  near(bright.f, 1.171011871, 1e-12, 'f');
  assert.equal(bright.sym, 'Bu');
  assert.equal(td.excited.states[0].spin, 'triplet');
  near(td.excited.states[0].E_eV, 3.129, 1e-9, 'T1');
  const cc = orca('water_ccsd.out.gz').result.steps[0];
  assert.equal(cc.method_label, 'CCSD/STO-3G');
  near(cc.energy.total_Eh, -75.013487813649, 1e-9, 'CCSD');
  near(cc.energy.scf_Eh, -74.9635741, 1e-7, 'HF');
});

/* ---------------- Çok çerçeveli xyz ---------------- */

test('xyz: çok çerçeveli yörünge, yorumdaki enerji, gidiş-dönüş', () => {
  const r = log('dvb_gopt.out.gz');
  const p = XYZ.parse(r.files['traj.xyz']);
  assert.equal(p.frames.length, 5);
  assert.ok(p.frames.every((f) => f.atoms.length === 20 && Number.isFinite(f.E)));
  const back = XYZ.parse(XYZ.write(p.frames));
  assert.equal(back.frames.length, 5);
  near(back.frames[4].E, p.frames[4].E, 0, 'enerji');
  const res = XYZ.toResult(p);
  assert.equal(res.result.steps[0].type, 'traj');
  assert.equal(res.events.length, 5);
  assert.deepEqual(res.result.steps[0].opt_energies_Eh, p.frames.map((f) => f.E));
  assert.equal(XYZ.energyOf('energy: -76.4 gnorm: 0.1'), -76.4);
  assert.equal(XYZ.energyOf(' -40.51 '), -40.51);
  assert.equal(XYZ.energyOf('Properties=species:S:1 energy=-12.5 pbc="F F F"'), -12.5);
  assert.throws(() => XYZ.parse('3\nx\nO 0 0 0\nH 0 0 1\n'), /atom bekleniyordu/);
  assert.throws(() => XYZ.parse('2\n\nO 0 0 0\nH 0 0 1\n3\n\nO 0 0 0\nH 0 0 1\nH 1 0 0\n'), /farklı/);
});
