'use strict';
/*
 * Sahte hesap sürücüsü (yalnızca testlerde). Gerçek sürücüyle aynı sözleşme:
 *   node fake-qm.js <iş-dizini>/job.json
 *   stdout: JSON satırları (start/scf/opt/warn/done/error), dosyalar: result.json, final.xyz, traj.xyz
 *
 * Davranış ortam değişkenleriyle ayarlanır:
 *   MOLVIEW_QM_FAKE_DELAY  olaylar arası bekleme (ms, varsayılan 25)
 *   MOLVIEW_QM_FAKE_HANG   1 → ilk döngüden sonra sonsuza dek bekler (iptal testleri)
 *   MOLVIEW_QM_FAKE_CHILD  1 → bir torun süreç başlatır, pid'ini child.pid dosyasına yazar (süreç ağacı testi)
 *   MOLVIEW_QM_FAKE_FAIL   bir hata kodu (E_SCF vb.) → ilk adımda o hatayla biter
 *   MOLVIEW_QM_FAKE_IMAG   1 → frekans adımında en düşük mod −250i cm⁻¹ olur (sanal frekans akışı)
 * Frekans adımı: yay modeli Hessian'ı (bağ ve 1–3 yayları + küçük yerinde terim), oyuncak yüklerden dipol türevleri;
 * frekans, IR ve termokimya js/thermo.js ile (gerçek sürücüyle aynı formüller) hesaplanır.
 * Ayrıca gerçek sürücü gibi: 36'dan ağır element + def2 dışı temel set → E_BASIS.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const TH = require('../../js/thermo.js');

const jobPath = process.argv[2];
const dir = path.dirname(jobPath);
const job = JSON.parse(fs.readFileSync(jobPath, 'utf8'));
const DELAY = Number(process.env.MOLVIEW_QM_FAKE_DELAY || 25);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const emit = (ev, f = {}) => process.stdout.write(`${JSON.stringify({ ev, t: (Date.now() - t0) / 1000, ...f })}\n`);

const Z = { H: 1, He: 2, Li: 3, Be: 4, B: 5, C: 6, N: 7, O: 8, F: 9, Ne: 10, Na: 11, Mg: 12, Al: 13, Si: 14, P: 15, S: 16, Cl: 17, Ar: 18, K: 19, Ca: 20, Fe: 26, Cu: 29, Zn: 30, Br: 35, Kr: 36, I: 53, Xe: 54, Pt: 78, Au: 79 };
const LABEL = { gfn2: 'GFN2', gfn1: 'GFN1', gfnff: 'GFN-FF', pm7: 'PM7', pm6: 'PM6', am1: 'AM1', hf: 'HF' };

function methodLabel(level) {
  if (!level || typeof level !== 'object') return '';
  const m = String(level.method || '').toLowerCase();
  if (m === 'dft') {
    const disp = level.disp && level.disp !== 'none' ? `-${{ d3bj: 'D3(BJ)', d3zero: 'D3(0)', d4: 'D4' }[level.disp] || level.disp}` : '';
    return `${String(level.xc || 'b3lyp').toUpperCase()}${disp}/${level.basis || 'def2-svp'}`;
  }
  if (m === 'hf') return `HF/${level.basis || 'sto-3g'}`;
  return LABEL[m] || m.toUpperCase();
}

const RCOV = { H: 0.31, C: 0.76, N: 0.71, O: 0.66, F: 0.57, P: 1.07, S: 1.05, Cl: 1.02, Br: 1.2, I: 1.39, Si: 1.11, B: 0.84 };
const QTOY = { H: 0.18, C: 0.05, N: -0.32, O: -0.42, F: -0.3, S: -0.15, Cl: -0.2, P: 0.3 };
const ANG = 1 / 0.529177210903;

/** numpy .npy (v1, <f8, C sırası) yazar. */
function writeNpy(file, shape, data) {
  let header = `{'descr': '<f8', 'fortran_order': False, 'shape': (${shape.join(', ')}${shape.length === 1 ? ',' : ''}), }`;
  const pad = 16 - ((10 + header.length + 1) % 16);
  header += ' '.repeat(pad === 16 ? 0 : pad) + '\n';
  const head = Buffer.alloc(10);
  head[0] = 0x93;
  head.write('NUMPY', 1, 'latin1');
  head[6] = 1;
  head[7] = 0;
  head.writeUInt16LE(header.length, 8);
  const body = Buffer.alloc(8 * data.length);
  data.forEach((v, i) => body.writeDoubleLE(v, 8 * i));
  fs.writeFileSync(file, Buffer.concat([head, Buffer.from(header, 'latin1'), body]));
}

/** Yay modeli Hessian'ı (Eₕ/Bohr², 3N×3N). */
function springHessian(atoms) {
  const n = atoms.length;
  const H = Array.from({ length: 3 * n }, () => new Float64Array(3 * n));
  const add = (i, j, k) => {
    const d = [0, 1, 2].map((c) => (atoms[j][c + 1] - atoms[i][c + 1]) * ANG);
    const r = Math.hypot(...d) || 1;
    const u = d.map((x) => x / r);
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
      const v = k * u[a] * u[b];
      H[3 * i + a][3 * i + b] += v;
      H[3 * j + a][3 * j + b] += v;
      H[3 * i + a][3 * j + b] -= v;
      H[3 * j + a][3 * i + b] -= v;
    }
  };
  const bonded = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const r = Math.hypot(atoms[i][1] - atoms[j][1], atoms[i][2] - atoms[j][2], atoms[i][3] - atoms[j][3]);
    if (r < 1.25 * ((RCOV[atoms[i][0]] || 0.8) + (RCOV[atoms[j][0]] || 0.8))) { bonded[i].push(j); bonded[j].push(i); add(i, j, 0.36); }
  }
  for (let b = 0; b < n; b++) {
    const nb = bonded[b];
    for (let x = 0; x < nb.length; x++) for (let y = x + 1; y < nb.length; y++) add(nb[x], nb[y], 0.05);
  }
  for (let i = 0; i < 3 * n; i++) H[i][i] += 0.004;
  return H;
}

function fakeFreq(atoms, step, E) {
  const o = step.options || {};
  const symbols = atoms.map((a) => a[0]);
  const isotopes = Object.fromEntries(Object.entries(o.isotopes || {}).map(([k, v]) => [Number(k), Number(v)]));
  const masses = TH.massesFor(symbols, isotopes);
  const coords = atoms.map((a) => [a[1], a[2], a[3]]);
  let H = springHessian(atoms);
  const flat = (M) => ({ shape: [M.length, M.length], data: Float64Array.from(M.flatMap((r) => Array.from(r))) });
  let hm = TH.harmonic(coords, flat(H), masses);
  if (process.env.MOLVIEW_QM_FAKE_IMAG === '1' && hm.freqs.length) {
    // En düşük modun özdeğerini −250i cm⁻¹'e taşı: H' = H + (k_t − k_0)·(m·q)(m·q)ᵀ
    const AU2CM = TH.CONST.AU2CM;
    const kt = -((250 / AU2CM) ** 2);
    const k0 = hm.eig[0];
    const q = hm.normMode[0];
    // q = M^(-1/2)·e (e: kütle ağırlıklı birim özvektör) → e = √m·q, Kartezyen düzeltme √m·e
    const e = q.map((v, i) => v * Math.sqrt(masses[Math.floor(i / 3)]));
    let ne = 0;
    for (const v of e) ne += v * v;
    const sm = e.map((v, i) => (v / Math.sqrt(ne)) * Math.sqrt(masses[Math.floor(i / 3)]));
    H = H.map((row, i) => row.map((val, j) => val + (kt - k0) * sm[i] * sm[j]));
    hm = TH.harmonic(coords, flat(H), masses);
  }
  const n = atoms.length;
  const apt = new Float64Array(9 * n);
  atoms.forEach((a, A) => { const qv = QTOY[a[0]] ?? 0; for (let x = 0; x < 3; x++) apt[9 * A + 4 * x] = qv; });
  const aptObj = { shape: [n, 3, 3], data: apt };
  const ir = Array.from(TH.irIntensities(hm.normMode, aptObj));
  const freqs = Array.from(hm.freqs);
  const sigma = o.symmetry_number || 1;
  const th = TH.thermo(E, freqs, masses, coords, {
    temperature: o.temperature ?? 298.15, pressure_atm: o.pressure ?? 1, sym_number: sigma, mult: Number(job.molecule.mult || 1),
    qrrho: !!o.qrrho, qrrho_enthalpy: !!o.qrrho_enthalpy, freq0: o.qrrho_freq0 ?? 100, freq_scale: o.freq_scale ?? 1, zpe_scale: o.zpe_scale ?? o.freq_scale ?? 1,
  });
  th.point_group = 'C1';
  th.sym_number_auto = 1;
  const modes = hm.modes.map((m) => { const out = []; for (let a = 0; a < n; a++) out.push([+m[3 * a].toFixed(6), +m[3 * a + 1].toFixed(6), +m[3 * a + 2].toFixed(6)]); return out; });
  fs.writeFileSync(path.join(dir, 'modes.json'), JSON.stringify({ schema: 1, natoms: n, freqs_cm: freqs, modes, symbols, coords }));
  writeNpy(path.join(dir, 'hessian.npy'), [3 * n, 3 * n], H.flatMap((r) => Array.from(r)));
  writeNpy(path.join(dir, 'apt.npy'), [n, 3, 3], Array.from(apt));
  const raman = o.raman ? freqs.map((f, i) => (f > 0 ? +(2 + 40 * Math.abs(Math.sin(1.7 * i + 0.3))).toFixed(4) : 0)) : null;
  const out = {
    hessian: o.hessian === 'numeric' ? 'numeric' : 'analytic',
    freqs_cm: freqs.map((f) => +f.toFixed(4)), ir_kmmol: ir.map((v) => +v.toFixed(4)),
    reduced_mass_amu: Array.from(hm.reducedMass).map((v) => +v.toFixed(5)), force_const_mdyn: Array.from(hm.forceConst).map((v) => +v.toFixed(5)),
    masses_amu: masses, isotopes: Object.fromEntries(Object.entries(isotopes).map(([k, v]) => [String(k), v])),
    imaginary: freqs.filter((f) => f < 0).length, rotor: hm.rotor, modes_file: 'modes.json',
    thermo: th, thermo_options: { temperature: th.T, pressure_atm: th.P_atm, qrrho: th.qrrho, qrrho_enthalpy: th.qrrho_enthalpy, freq0: th.freq0, bav: th.bav, freq_scale: th.freq_scale, zpe_scale: th.zpe_scale },
    zpe_kcal: th.ZPE * 627.5094740631,
    files: [{ name: 'modes.json', kind: 'modes' }, { name: 'hessian.npy', kind: 'hessian' }, { name: 'apt.npy', kind: 'apt' }],
  };
  if (raman) { out.raman_activity = raman; out.raman_depol = freqs.map((f, i) => (f > 0 ? +(0.75 * Math.abs(Math.cos(0.9 * i))).toFixed(4) : null)); }
  if (n <= 60) out.modes = modes;
  return out;
}

function writeXyz(name, atoms, comment) {
  fs.writeFileSync(path.join(dir, name), `${atoms.length}\n${comment}\n${atoms.map((a) => `${a[0]} ${a[1].toFixed(8)} ${a[2].toFixed(8)} ${a[3].toFixed(8)}`).join('\n')}\n`, { flag: name === 'traj.xyz' ? 'a' : 'w' });
}

async function main() {
  emit('start', { step: 0, nsteps: job.steps.length, type: job.steps[0].type, phase: 'init' });
  if (process.env.MOLVIEW_QM_FAKE_CHILD === '1') {
    const c = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
    fs.writeFileSync(path.join(dir, 'child.pid'), String(c.pid));
  }
  const res = { schema: 1, ok: true, engine: { pack: 0, versions: { fake: '1' } }, steps: [], files: [] };
  let atoms = job.molecule.atoms.map((a) => [a[0], Number(a[1]), Number(a[2]), Number(a[3])]);
  let prevLevel = null;
  for (let si = 0; si < job.steps.length; si++) {
    const step = job.steps[si];
    const level = step.level === '@prev' ? prevLevel : step.level;
    prevLevel = level;
    emit('start', { step: si, nsteps: job.steps.length, type: step.type });
    const fail = process.env.MOLVIEW_QM_FAKE_FAIL;
    const basis = String((level && level.basis) || '').toLowerCase();
    const heavy = atoms.some((a) => (Z[a[0]] || 0) > 36);
    const err = fail ? { code: fail, msg: 'Sahte hata' }
      : heavy && basis && !basis.startsWith('def2') && level.method !== 'gfn2' ? { code: 'E_BASIS', msg: `${level.basis} temel seti ağır elementi içermiyor`, hint: 'def2 ailesini seçin (ECP kendiliğinden eklenir)' } : null;
    if (err) {
      emit('error', err);
      res.ok = false;
      res.error = err;
      fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(res));
      process.exit(2);
    }
    const nel = atoms.reduce((s, a) => s + (Z[a[0]] || 6), 0) - Number(job.molecule.charge || 0);
    const base = -0.5 * nel - 0.0123 * atoms.length;
    for (let it = 1; it <= 6; it++) {
      emit('scf', { calc: 1, iter: it, E: base + 0.1 / it ** 2, dE: it > 1 ? -0.1 / it ** 3 : null, ddm: 0.1 / 10 ** it });
      await sleep(DELAY / 3);
    }
    let cycles = 0;
    const energies = [];
    if (step.type === 'opt') {
      const center = atoms.map((a) => a.slice(1));
      const n = 5;
      for (let c = 1; c <= n; c++) {
        cycles = c;
        const f = 0.02 * (n - c) / n;
        const xyz = center.map((p, k) => [p[0] + f * Math.cos(k), p[1] + f * Math.sin(k), p[2]]);
        const E = base - 0.01 * (1 - 1 / c);
        energies.push(E);
        const conv = c === n;
        emit('opt', {
          cycle: c, E, dE: c > 1 ? energies[c - 1] - energies[c - 2] : null, grms: 0.01 / c ** 2, gmax: 0.02 / c ** 2, drms: 0.01 / c, dmax: 0.02 / c,
          converged: { energy: conv, grms: conv, gmax: conv, drms: conv, dmax: conv }, xyz,
        });
        writeXyz('traj.xyz', xyz.map((p, k) => [atoms[k][0], ...p]), `cycle ${c} E=${E.toFixed(10)}`);
        if (process.env.MOLVIEW_QM_FAKE_HANG === '1') await new Promise(() => setInterval(() => {}, 1 << 30)); // olay döngüsü boş kalmasın
        await sleep(DELAY);
      }
      atoms = center.map((p, k) => [atoms[k][0], ...p]);
    }
    if (si === 0) emit('warn', { code: 'W_FAKE', msg: 'Sahte motor: sonuçlar gerçek değildir' });
    const E = energies.length ? energies[energies.length - 1] : base;
    writeXyz('final.xyz', atoms, `E=${E.toFixed(10)}`);
    const nocc = Math.max(1, Math.floor(nel / 2));
    const eps = Array.from({ length: nocc + 4 }, (_, i) => -20 + i * (16 / (nocc + 3)) + (i >= nocc ? 6 : 0));
    const out = {
      type: step.type, ok: true, level, method_label: methodLabel(level), natoms: atoms.length,
      charge: Number(job.molecule.charge || 0), mult: Number(job.molecule.mult || 1),
      energy: { total_Eh: E, scf_Eh: E + 0.0005, disp_Eh: -0.0005 },
      orbitals: { restricted: true, homo: nocc - 1, eps_eV: eps, occ: eps.map((_, i) => (i < nocc ? 2 : 0)), homo_eV: eps[nocc - 1], lumo_eV: eps[nocc], gap_eV: eps[nocc] - eps[nocc - 1] },
      dipole_D: [0, 0, 1.85], dipole_total_D: 1.85,
      charges: { mulliken: atoms.map((a) => (a[0] === 'H' ? 0.2 : -0.2)) },
      atoms, geometry: 'final.xyz', scf_cycles: 6, timing_s: (Date.now() - t0) / 1000,
    };
    if (step.type === 'opt') Object.assign(out, { converged: true, cycles, optimizer: 'internal', convergence: step.options && step.options.convergence || 'normal', trajectory: 'traj.xyz', opt_energies_Eh: energies });
    if (step.type === 'freq') {
      const total = 6 * atoms.length;
      for (let k = 1; k <= 4; k++) { emit('hess', { done: Math.round((k * total) / 4), total }); await sleep(DELAY / 2); }
      Object.assign(out, fakeFreq(atoms, step, E));
    }
    if (step.solvent && step.solvent.model && step.solvent.model !== 'none') {
      const sv = step.solvent;
      out.solvent = { model: sv.model, label: { smd: 'SMD', pcm: 'IEF-PCM', cpcm: 'C-PCM', ddcosmo: 'ddCOSMO', alpb: 'ALPB', gbsa: 'GBSA', cosmo: 'COSMO' }[sv.model] || sv.model, name: sv.name || null, eps: sv.eps || 78.355 };
      out.solvation = { dG_Eh: -0.0099, dG_kcal: -6.21, kind: sv.model === 'smd' || sv.model === 'alpb' || sv.model === 'gbsa' ? 'total' : 'electrostatic' };
    }
    res.steps.push(out);
    emit('done', { step: si, ok: true });
  }
  res.files = ['final.xyz'].concat(fs.existsSync(path.join(dir, 'traj.xyz')) ? ['traj.xyz'] : []);
  res.timing_s = (Date.now() - t0) / 1000;
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(res));
  process.stderr.write('sahte motor: bitti\n');
}

main().catch((e) => { emit('error', { code: 'E_INTERNAL', msg: String(e && e.message) }); if (process.env.MOLVIEW_QM_FAKE_DEBUG) process.stderr.write(String(e && e.stack)); process.exit(3); });
