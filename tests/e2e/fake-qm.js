'use strict';
/*
 * Sahte hesap sürücüsü (yalnızca testlerde). Gerçek sürücüyle aynı sözleşme:
 *   node fake-qm.js <iş-dizini>/job.json
 *   node fake-qm.js --aux <iş-dizini>/aux-cubes.json   (bitmiş hesaptan küp: analitik küçük ızgaralar)
 *   stdout: JSON satırları (start/scf/opt/warn/done/error), dosyalar: result.json, final.xyz, traj.xyz
 *
 * Davranış ortam değişkenleriyle ayarlanır:
 *   MOLVIEW_QM_FAKE_DELAY  olaylar arası bekleme (ms, varsayılan 25)
 *   MOLVIEW_QM_FAKE_STALL  1 ise iyileştirme duraksar (yakınsama panosu denemesi)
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
// Yüksek doğruluklu yöntemler: gerçek hesap motorundan alınmış örnek sonuçlar (test molekülleri aynı)
const FX = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'qm', 'corr-results.json'), 'utf8'));
const CORR = { mp2: 'MP2', 'ri-mp2': 'RI-MP2', 'scs-mp2': 'SCS-MP2', ccsd: 'CCSD', 'ccsd(t)': 'CCSD(T)' };

const AUX = process.argv[2] === '--aux';
const jobPath = AUX ? process.argv[3] : process.argv[2];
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
  if (CORR[m]) return `${CORR[m]}/${level.basis || 'cc-pvdz'}`;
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
  if (o.roa || o.raman_nm) { out.raman_nm = o.raman_nm || 532; }
  if (o.roa) out.roa_invariants = freqs.map((f, i) => (f > 0 ? [0.1 * Math.sin(i), +(2 * Math.sin(2.1 * i + 1)).toFixed(4), +Math.cos(1.3 * i).toFixed(4)] : null));
  if (raman) { out.raman_activity = raman; out.raman_depol = freqs.map((f, i) => (f > 0 ? +(0.75 * Math.abs(Math.cos(0.9 * i))).toFixed(4) : null)); }
  if (o.vcd) {
    // Oyuncak eksenel tensör: sabit yüklerin dönmesi (½ q ε R); kiral yapıda sıfırdan farklı dönme şiddeti verir
    const aat = new Float64Array(9 * n);
    const EPS = [[1, 2, 0, 1], [2, 0, 1, 1], [0, 1, 2, 1], [2, 1, 0, -1], [0, 2, 1, -1], [1, 0, 2, -1]]; // β, γ, α, işaret
    atoms.forEach((a, A) => { for (const [b, g, al, e] of EPS) aat[9 * A + 3 * al + b] += 0.5 * (QTOY[a[0]] ?? 0) * e * (Number(a[g + 1]) / 0.529177210903); });
    out.vcd_rot = Array.from(TH.rotationalStrengths(hm.normMode, aptObj, { data: aat })).map((v) => +v.toFixed(4));
    writeNpy(path.join(dir, 'aat.npy'), [n, 3, 3], Array.from(aat));
    out.files.push({ name: 'aat.npy', kind: 'aat' });
  }
  if (n <= 60) out.modes = modes;
  if ((o.vcd || o.roa) && !Object.keys(isotopes).length) {
    // (R)-metiloksiran: gerçek sürücü çıktısı
    const mx = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'qm', 'vcd-methyloxirane.json'), 'utf8'));
    if (mx.atoms.length === n && mx.atoms.every((a, i) => a[0] === symbols[i])) {
      for (const k of ['freqs_cm', 'ir_kmmol', ...(o.vcd ? ['vcd_rot'] : []), 'modes', 'thermo', 'masses_amu']) out[k] = mx[k];
      writeNpy(path.join(dir, 'hessian.npy'), [30, 30], mx.hessian);
      writeNpy(path.join(dir, 'apt.npy'), [10, 3, 3], mx.apt);
      if (o.vcd) writeNpy(path.join(dir, 'aat.npy'), [10, 3, 3], mx.aat);
      if (o.roa) {
        const rx = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'qm', 'roa-methyloxirane.json'), 'utf8'));
        for (const k of ['raman_nm', 'raman_activity', 'raman_depol', 'roa_invariants']) out[k] = rx[k];
        writeNpy(path.join(dir, 'scatter.npy'), [30, 45], rx.scatter);
        out.files.push({ name: 'scatter.npy', kind: 'scatter' });
      }
    }
  }
  return out;
}

/** F4 özellikleri (oyuncak değerler; şekil gerçek sürücüyle aynı). */
function fakeProps(atoms, want, charge) {
  const n = atoms.length;
  const base = atoms.map((a) => QTOY[a[0]] || 0);
  const shift = (charge - base.reduce((s, x) => s + x, 0)) / n;
  const scheme = (f) => base.map((q) => +(f * q + shift * (1 - f) + shift * f).toFixed(6));
  const charges = { mulliken: scheme(1), lowdin: scheme(0.75) };
  const F = { hirshfeld: 0.45, cm5: 0.8, npa: 1.1, iao: 0.85, mk: 0.95, chelpg: 0.94, resp: 0.93 };
  for (const k of Object.keys(F)) if (want.has(k)) charges[k] = scheme(F[k]);
  const out = { charges };
  const pairs = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const d = Math.hypot(atoms[i][1] - atoms[j][1], atoms[i][2] - atoms[j][2], atoms[i][3] - atoms[j][3]);
    if (d < 1.2 * ((RCOV[atoms[i][0]] || 0.75) + (RCOV[atoms[j][0]] || 0.75))) pairs.push([i, j, +(0.95 - 0.1 * (d - 1)).toFixed(4)]);
  }
  const valence = (list) => atoms.map((_, a) => +list.reduce((s, [i, j, b]) => s + (i === a || j === a ? b : 0), 0).toFixed(4));
  if (want.has('mayer') || want.has('wiberg')) {
    out.bond_orders = {};
    out.valence = {};
    if (want.has('mayer')) { out.bond_orders.mayer = pairs; out.valence.mayer = valence(pairs); }
    if (want.has('wiberg')) { const w = pairs.map(([i, j, b]) => [i, j, +(b + 0.004).toFixed(4)]); out.bond_orders.wiberg = w; out.valence.wiberg = valence(w); }
  }
  const esp = ['mk', 'chelpg', 'resp'].filter((k) => want.has(k));
  if (esp.length) out.esp_fit = Object.fromEntries(esp.map((k) => [k, { npoints: k === 'chelpg' ? 3956 : 337, rrms: 0.114, rms_au: 0.00267, dipole_D: [0, 0, -1.84], dipole_constrained: false }]));
  if (want.has('multipoles')) {
    out.multipoles = {
      origin: 'nuclear_charge_center', origin_ang: [0, 0, 0],
      dipole: { D: [0, 0, 1.85], au: [0, 0, 0.7278], total_D: 1.85 },
      quadrupole: { cartesian: { xx: -7.2, xy: 0, xz: 0, yy: -4.1, yz: 0, zz: -6.0 }, traceless: { xx: -2.19, xy: 0, xz: 0, yy: 2.48, yz: 0, zz: -0.29 }, principal: [-2.19, -0.29, 2.48] },
      octupole: { cartesian: { xxx: 0, xxy: 0, xxz: -0.38, xyy: 0, xyz: 0, xzz: 0, yyy: 0, yyz: -1.4, yzz: 0, zzz: -1.45 } },
      hexadecapole: { cartesian: { xxxx: -5.1, xxxy: 0, xxxz: 0, xxyy: -1.9, xxyz: 0, xxzz: -1.7, xyyy: 0, xyyz: 0, xyzz: 0, xzzz: 0, yyyy: -6.3, yyyz: 0, yyzz: -1.8, yzzz: 0, zzzz: -5.4 } },
    };
  }
  if (want.has('ibo')) {
    const orbitals = pairs.map(([i, j]) => ({ kind: 'bond', atoms: [i, j], spin: 'ab', eps_Eh: -0.9, contrib: [[i, 0.62], [j, 0.38]] }));
    const lp = atoms.map((a) => ({ O: 2, N: 1, F: 3, Cl: 3, S: 2 }[a[0]] || 0));
    lp.forEach((k, a) => { for (let t = 0; t < k; t++) orbitals.push({ kind: 'lone', atoms: [a], spin: 'ab', eps_Eh: -0.6, contrib: [[a, 1]] }); });
    out.ibo = { orbitals, truncated: false, bonds: pairs.map(([i, j]) => [i, j, 1]), lone_pairs: lp.map(Number), counts: { core: 0, lone: lp.reduce((s, x) => s + x, 0), bond: pairs.length, multi: 0 } };
  }
  if (want.has('volume')) out.volume = { iso_au: 0.001, bohr3: 174.3, bohr3_err: 1.7, ang3: 25.83, ang3_err: 0.25, cm3_mol: 15.56, cm3_mol_err: 0.15, points: 200000, seed: 12345, onsager_radius_ang: 2.33 };
  if (want.has('cdft')) {
    const fp = atoms.map((_, i) => +(1 / n + 0.05 * Math.cos(i)).toFixed(4));
    const fm = atoms.map((_, i) => +(1 / n - 0.05 * Math.cos(i)).toFixed(4));
    out.cdft = {
      method: 'delta_scf', IP_eV: 10.85, E_cation_Eh: -75.61, EA_eV: -5.55, E_anion_Eh: -75.81, mu_eV: -2.65, chi_eV: 2.65, eta_eV: 16.4, S_per_eV: 0.061, omega_eV: 0.214,
      fukui: { f_plus: fp, f_minus: fm, f_zero: fp.map((x, i) => +((x + fm[i]) / 2).toFixed(4)), dual: fp.map((x, i) => +(x - fm[i]).toFixed(4)), omega_local_eV: fp.map((x) => +(0.214 * x).toFixed(4)), charges: 'hirshfeld' },
      koopmans: { IP_eV: 13.54, EA_eV: -5.84 },
    };
  }
  if (want.has('qtaim')) {
    const ANG = 1 / 0.529177210903;
    const mid = (i, j) => [0, 1, 2].map((k) => ((atoms[i][k + 1] + atoms[j][k + 1]) / 2) * ANG);
    const points = atoms.map((a, i) => ({ type: 'nucleus', rank: 3, signature: -3, atom: i, xyz: [1, 2, 3].map((k) => a[k] * ANG), rho: a[0] === 'H' ? 0.42 : 290.0, laplacian: -1.2e5, eigenvalues: [-4e4, -4e4, -4e4], G: 0.1, V: -0.2, H: -0.1 }));
    for (const [i, j] of pairs) {
      const d = Math.hypot(...[1, 2, 3].map((k) => atoms[i][k] - atoms[j][k])) * ANG;
      points.push({ type: 'bond', rank: 3, signature: -1, atoms: [i, j], xyz: mid(i, j), rho: 0.3555, laplacian: -1.9395, eigenvalues: [-1.78, -1.74, 1.58], ellipticity: 0.024, G: 0.0632, V: -0.6117, H: -0.5485, path_length: d, distance: d });
    }
    // Halka kritik noktaları: yayılan ağaç dışı her kenar bir temel çevrim verir (Euler: Ç − B + H = 1)
    const adj = atoms.map(() => []);
    for (const [i, j] of pairs) { adj[i].push(j); adj[j].push(i); }
    const parent = new Map([[0, -1]]);
    const queue = [0];
    const tree = new Set();
    while (queue.length) {
      const cur = queue.shift();
      for (const nb of adj[cur]) if (!parent.has(nb)) { parent.set(nb, cur); tree.add(`${Math.min(cur, nb)}-${Math.max(cur, nb)}`); queue.push(nb); }
    }
    const up = (a0) => { const out2 = []; let c = a0; while (c !== undefined && c !== -1) { out2.push(c); c = parent.get(c); } return out2; };
    const rings = [];
    for (const [i, j] of pairs) {
      if (tree.has(`${Math.min(i, j)}-${Math.max(i, j)}`) || !parent.has(i) || !parent.has(j)) continue;
      const pi = up(i);
      const pj = up(j);
      const seen = new Set(pj);
      const cut = pi.findIndex((x) => seen.has(x));
      const cyc = [...pi.slice(0, cut + 1), ...pj.slice(0, pj.indexOf(pi[cut])).reverse()];
      rings.push(cyc);
    }
    for (const cyc of rings) {
      const ctr = [1, 2, 3].map((k) => (cyc.reduce((s2, a2) => s2 + atoms[a2][k], 0) / cyc.length) * ANG);
      points.push({ type: 'ring', rank: 3, signature: 1, xyz: ctr, rho: 0.0197, laplacian: 0.1687, eigenvalues: [-0.02, 0.08, 0.11], G: 0.012, V: -0.0098, H: 0.0022 });
    }
    out.qtaim = {
      points, unit: 'au',
      paths: pairs.map(([i, j]) => ({ atoms: [i, j], points: [[1, 2, 3].map((k) => atoms[i][k] * ANG), mid(i, j), [1, 2, 3].map((k) => atoms[j][k] * ANG)] })),
      counts: { nucleus: atoms.length, bond: pairs.length, ring: rings.length, cage: 0 },
      poincare_hopf: atoms.length - pairs.length + rings.length,
    };
  }
  return out;
}

function fakePolar(o) {
  const t = [[2.68, 0, 0], [0, 6.82, 0], [0, 0, 4.91]];
  const iso = (t[0][0] + t[1][1] + t[2][2]) / 3;
  const AU_ANG3 = 0.14818471;
  const alpha = { tensor_au: t, iso_au: iso, aniso_au: 3.59, principal_au: [2.68, 4.91, 6.82], iso_ang3: iso * AU_ANG3, aniso_ang3: 3.59 * AU_ANG3 };
  const out = { alpha, method: { alpha: 'analytic' }, field_step_au: 0.002 };
  const wl = Array.isArray(o.wavelengths_nm) ? o.wavelengths_nm : [];
  if (wl.length) out.alpha_dynamic = wl.map((nm) => { const k = 1 + 0.0035 * (1064 / nm) ** 2; return { wavelength_nm: nm, omega_Eh: 45.5634 / nm, tensor_au: t.map((r) => r.map((x) => x * k)), iso_au: iso * k, aniso_au: 3.59 * k, principal_au: [2.68 * k, 4.91 * k, 6.82 * k], iso_ang3: iso * k * AU_ANG3, aniso_ang3: 3.59 * k * AU_ANG3 }; });
  if (o.beta) { out.method.beta = 'analytic'; out.beta = { tensor_au: [[[0, 0, 0.63], [0, 0, 0], [0.63, 0, 0]], [[0, 0, 0], [0, 0, 9.1], [0, 9.1, 0]], [[0.63, 0, 0], [0, 9.1, 0], [0, 0, 8.3]]], vector_au: [0, 0, 18.0], total_au: 18.0, total_esu30: 0.1555, parallel_au: 10.8, parallel_esu30: 0.0933 }; }
  if (o.optrot) { const w = Array.isArray(o.or_wavelengths_nm) ? o.or_wavelengths_nm : [589.3, 578, 546.1, 435.8, 365]; out.optrot = { gauge: 'giao', molar_mass: 58.08, lines: w.map((nm) => { const a = -9.5e6 / (nm * nm - 180 * 180); return { wavelength_nm: nm, specific: a, molar: a * 0.5808, beta_au: a * 1e-3 }; }) }; }
  if (o.gamma) { out.method.gamma = 'finite_field'; out.gamma = { iijj_au: [[60, 30, 35], [30, 160, 50], [35, 50, 110]], average_au: 109.4, average_esu36: 0.0551 }; }
  return out;
}

/** Analitik küp: atom merkezli Gauss toplamları (orbitalde işaretli p benzeri). */
function cubeValues(kind, idx, atoms, pts) {
  const v = new Float64Array(pts.length);
  const c = atoms.map((a) => [a[1] * ANG, a[2] * ANG, a[3] * ANG, Z[a[0]] || 6]);
  for (let p = 0; p < pts.length; p++) {
    const [x, y, z] = pts[p];
    let s = 0;
    let rho = 0;
    for (let k = 0; k < c.length; k++) {
      const dx = x - c[k][0]; const dy = y - c[k][1]; const dz = z - c[k][2];
      const r2 = dx * dx + dy * dy + dz * dz;
      const g = Math.exp(-0.9 * r2);
      rho += 0.35 * c[k][3] * g;
      if (kind === 'orbital') s += (k % 2 ? -1 : 1) * (idx % 2 ? dz : dx + 0.3 * dy) * g * 0.6;
      if (kind === 'esp') s += (QTOY[atoms[k][0]] || 0.05) / Math.max(0.3, Math.sqrt(r2));
    }
    if (kind === 'density') v[p] = rho;
    else if (kind === 'density_a' || kind === 'density_b') v[p] = rho * (0.5 + (kind === 'density_a' ? 0.1 : -0.1) * Math.cos(z));
    else if (kind === 'lap' || kind === 'shield') v[p] = 3 * rho * Math.cos(1.5 * x);
    else if (kind === 'signl2') v[p] = 0.04 * Math.sin(z);
    else if (kind === 'elf') v[p] = rho / (0.1 + rho);
    else if (kind === 'rdg') v[p] = rho > 0.05 ? 10 : 0.1 / (rho + 0.05) - 0.9 + 2 * rho;
    else if (kind === 'spin') v[p] = 0.2 * rho * Math.cos(z);
    else if (kind === 'esp_mapped') v[p] = rho > 1e-4 && rho < 1e-2 ? 0.05 * Math.tanh(z - 0.2 * x) : 0;
    else v[p] = s;
  }
  return v;
}

/** NMR: gerçek sürücünün alan adlarıyla; kayma element ve komşu heteroatoma göre, J bağ sayısına göre. */
function fakeNmr(step, atoms) {
  const o = step.options || {};
  const REF = { H: [31.7, 0, 'Si(CH₃)₄', 'TMS'], C: [184.1, 0, 'Si(CH₃)₄', 'TMS'], N: [-130, 0, 'CH₃NO₂', 'CH₃NO₂'], O: [325, -36.1, 'H₂O (gaz)', 'H₂O (sıvı)'] };
  const R = { H: 0.31, C: 0.76, N: 0.71, O: 0.66 };
  const d = (i, j) => Math.hypot(...[1, 2, 3].map((k) => atoms[i][k] - atoms[j][k]));
  const nb = atoms.map((a, i) => atoms.map((b, j) => j).filter((j) => j !== i && d(i, j) < 1.25 * ((R[a[0]] || 1) + (R[atoms[j][0]] || 1))));
  const dist = (s, t) => { let f = [s]; const seen = new Set(f); for (let n = 0; n < 8; n++) { if (f.includes(t)) return n; f = f.flatMap((x) => nb[x]).filter((x) => !seen.has(x) && seen.add(x)); } return null; };
  const near = (i) => nb[i].some((j) => 'ON'.includes(atoms[j][0]));
  const delta = (i) => { const e = atoms[i][0]; if (e === 'H') return near(i) ? 2.6 : nb[i].some(near) ? 3.7 : 1.2; if (e === 'C') return near(i) ? 58 : 18; return e === 'O' ? 10 : -340; };
  const shieldings = atoms.map((a, i) => {
    const r = REF[a[0]] || [300, 0];
    const iso = r[0] - delta(i) + r[1];
    return { atom: i, el: a[0], iso, aniso: 9, span: 12, skew: 0.2, principal: [iso - 5, iso - 1, iso + 6], dia: iso + 40, para: -40, tensor: [[iso - 5, 0, 0], [0, iso - 1, 0], [0, 0, iso + 6]] };
  });
  const lv = step.level || {};
  const sv = step.solvent && step.solvent.model !== 'none' ? `|${step.solvent.model}|${step.solvent.name}|` : '';
  const nmr = { kind: 'giao', shieldings, level_key: `${lv.method === 'dft' ? lv.xc : 'hf'}/${lv.basis}${sv}`.toLowerCase() };
  if (o.ref !== 'none') nmr.refs = Object.fromEntries([...new Set(atoms.map((a) => a[0]))].filter((e) => REF[e]).map((e) => [e, { sigma: REF[e][0], delta: REF[e][1], compound: REF[e][2], scale: REF[e][3], source: 'table' }]));
  if (o.j) {
    const set = (o.j_elements || ['H']).includes('all') ? null : o.j_elements || ['H'];
    const idx = atoms.map((a, i) => i).filter((i) => !set || set.includes(atoms[i][0]));
    nmr.couplings = [];
    nmr.j_mode = o.j_mode || 'full';
    for (let a = 0; a < idx.length; a++) for (let b = a + 1; b < idx.length; b++) {
      const n = dist(idx[a], idx[b]);
      const J = n === 1 ? 125 : n === 2 ? -11 : n === 3 ? 7 : 0.02;
      nmr.couplings.push({ i: idx[a], j: idx[b], nbonds: n, label: 'x', J_Hz: J, K_SI: J / 12.012, parts_Hz: nmr.j_mode === 'fc' ? { fc: J } : { fc: J - 1, sd: 0.2, pso: 1.4, dso: -0.6 } });
    }
  }
  if (o.nics) nmr.nics = [{ atoms: [0, 1, 2], label: 'CCO', center: [0, 0, 0], normal: [0, 0, 1], planarity_A: 0, nics0: -8.03, nics0_zz: -13.1, nics1: -10.21, nics1_zz: -29.27, nics1_faces: [-10.21, -10.21] }];
  if (o.chi) nmr.magnetizability = { tensor_au: [[-7, 0, 0], [0, -7, 0], [0, 0, -7]], iso_au: -7, principal_au: [-7, -7, -7], iso_cgs: -33.27, aniso_cgs: -1.5 };
  if (o.efg) nmr.efg = fakeEfg(atoms);
  return nmr;
}
/** Konformer araması: girdi yapısı ve iki türevi; enerji, serbest enerji, IR, UV ve NMR verisi konformere göre değişir. */
function fakeConformers(step, atoms) {
  const o = step.options || {};
  const Eh = 627.5094740631;
  const dE = [0, 0.6, 1.9];
  const dG = [0.2, 0, 1.5];
  const g = [1, 2, 1];
  const G = o.weights === 'G';
  const n = Math.min(3, o.max_keep || 3);
  const spec = o.spectra || [];
  const last = atoms.length - 1;
  const xyz = (k) => atoms.map((a, i) => [a[1], a[2] + (i === last ? 0.5 * k : 0), a[3] + (i === last ? 0.4 * k : 0)]);
  const val = (k) => (G ? dG[k] : dE[k]);
  const order = Array.from({ length: n }, (_, k) => k).sort((a, b) => val(a) - val(b));
  const kT = 1.987204259e-3 * (o.temperature || 298.15);
  const f = order.map((k) => g[k] * Math.exp(-(val(k) - val(order[0])) / kT));
  const q = f.reduce((a, b) => a + b, 0);
  const gmin = Math.min(...dG.slice(0, n));
  const list = order.map((k, r) => {
    const row = { id: r + 1, E_Eh: -10 + dE[k] / Eh, dE_kcal: dE[k], g: g[k], weight: f[r] / q, rmsd: r ? 0.4 + 0.3 * k : 0, hits: 4 - k, converged: true, dihedrals: [180 - 60 * k], xyz: xyz(k) };
    if (o.freq) {
      Object.assign(row, { G_Eh: -9.9 + dG[k] / Eh, dG_kcal: dG[k] - gmin, imaginary: 0 });
      row.ir = { freqs_cm: [400 + 40 * k, 1100 + 60 * k, 3000 - 30 * k], ir_kmmol: [10, 60, 30], raman_activity: spec.includes('raman') ? [2, 5, 80] : null, vcd_rot: spec.includes('vcd') ? [30 - 20 * k, -12 + 3 * k, 4] : null };
    }
    if (spec.includes('uv')) row.uv = [{ E_eV: 5 + 0.2 * k, f: 0.1, R: 4 }, { E_eV: 6.2 - 0.2 * k, f: 0.4, R: -6 }];
    if (spec.includes('nmr')) {
      const m = fakeNmr({ ...step, options: { j: !!o.nmr_j, j_elements: ['H'] } }, atoms);
      row.nmr = { shieldings: m.shieldings.map((s) => ({ ...s, iso: s.iso - 0.5 * k, iso_avg: s.iso - 0.5 * k })), couplings: (m.couplings || []).map((c) => ({ ...c, J_avg: c.J_Hz })) };
    }
    return row;
  });
  const refs = fakeNmr({ ...step, options: {} }, atoms);
  const lb = methodLabel(step.level);
  const ab = ['hf', 'dft'].includes(step.level && step.level.method);
  const st = (name, label, a, b, more = {}) => ({ name, label, in: a, failed: 0, broken: 0, stereo: 0, window: 0, duplicate: a - b, cut: 0, out: b, ...more });
  const starts = 9 + (o.seeds || []).length;
  return { list, file: 'conformers.xyz', temperature: o.temperature || 298.15, weights: G ? 'G' : 'E', ensemble: { mean_kcal: 0, dG_conf_kcal: -kT * Math.log(q), S_conf_cal: 1 },
    rotors: [{ bond: [0, 1], atoms: [last, 0, 1, 2], kind: 'sp3-sp3', n: 3 }], rings: 0, mode: 'systematic', possible: 9, starts, seeds: (o.seeds || []).length, rmsd: o.rmsd, window: o.window, achiral: true,
    stages: [st('ff', 'GFN-FF', starts, 5), st('tb', ab ? 'GFN2' : lb, 5, n), ...(ab ? [st('refine', lb, n, n, { mode: o.refine })] : [])],
    freq_label: o.freq ? lb : null, spectra: spec.includes('uv') || spec.includes('nmr') ? { label: lb, n, coverage: 1, min_weight: 0.02 } : null, nmr: spec.includes('nmr') ? { refs: refs.refs, level_key: refs.level_key } : null };
}
const fakeEfg = (atoms) => atoms.map((a, i) => ({ atom: i, el: a[0], isotope: { H: 2, O: 17, N: 14 }[a[0]] || null, CQ_MHz: { H: 0.2, O: 10.2, N: -4.1 }[a[0]] ?? null, eta: 0.75, Vzz_au: -1.5, principal_au: [0.2, 1.3, -1.5] }));
function fakeEpr(step, atoms) {
  const o = step.options || {};
  const ge = 2.00231930436;
  const S = (Number(job.molecule.mult || 2) - 1) / 2;
  const epr = { S, spin_orbit: 'somf' };
  if (o.g !== false) {
    const pr = [2.0021, 2.0042, 2.0089];
    epr.g = { tensor: [[pr[0], 0, 0], [0, pr[1], 0], [0, 0, pr[2]]], principal: pr, axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], iso: (pr[0] + pr[1] + pr[2]) / 3, ge, shift_ppm: pr.map((x) => (x - ge) * 1e6), shift_iso_ppm: ((pr[0] + pr[1] + pr[2]) / 3 - ge) * 1e6, contrib_ppm: { oz: 2900, rmc: -200, gc: 50 } };
  }
  if (o.hfc !== false) {
    const D = { H: [1, 0.5, 55], C: [13, 0.5, 90], N: [14, 1, 40], O: [17, 2.5, -40] };
    epr.hfc = atoms.map((a, i) => {
      const [iso, I, A] = D[a[0]] || [1, 0.5, 3];
      return { atom: i, el: a[0], isotope: iso, I, iso_MHz: A, fc_MHz: A - 0.1, orb_iso_MHz: 0.1, dip_MHz: [-6, -2, 8], principal_MHz: [A - 6, A - 2, A + 8], tensor_MHz: [[A - 6, 0, 0], [0, A - 2, 0], [0, 0, A + 8]] };
    });
  }
  if (o.efg) epr.efg = fakeEfg(atoms);
  return epr;
}

/** Uyarılmış durumlar: gerçek sürücünün alan adlarıyla sahte durumlar, NTO ve yoğunluk küpleri. */
async function fakeTd(step, atoms, nocc) {
  const o = step.options || {};
  const kind = o.kind || 'auto';
  const corr = ['eom-ccsd', 'adc2', 'adc3'].includes(kind);
  const n = Math.max(1, Math.min(50, Number(o.nstates) || 10));
  const spin = o.spin || 'singlet';
  const unr = Number(job.molecule.mult || 1) > 1;
  const chiral = process.env.MOLVIEW_QM_FAKE_CHIRAL === '1';
  const homo1 = nocc; // 1 tabanlı HOMO numarası
  const mk = (label, sp, E, i) => {
    const f = sp === 'triplet' ? 0 : i === 0 ? 0.0001 : Number((0.05 + 0.4 * ((i * 37) % 7) / 7).toFixed(4));
    const s = { label, spin: sp, E_eV: E, nm: 1239.84198 / E, E_Eh: E / 27.211386245988, f, f_vel: sp === 'triplet' ? 0 : f * 0.92, tdm_au: [0, 0, Math.sqrt(f)] };
    if (chiral && sp !== 'triplet') { s.R_velocity = (i % 2 ? -1 : 1) * (5 + 3 * i); s.R_length = s.R_velocity * 1.08; }
    if (!corr) s.transitions = [{ from: homo1 - (i % 2), to: homo1 + 1 + Math.floor(i / 2), weight: 92 - i, ...(unr ? { spin: 'a' } : {}) }, { from: homo1 - 1, to: homo1 + 2, weight: 5, ...(unr ? { spin: 'b' } : {}) }];
    else s.transitions = [];
    return s;
  };
  const states = [];
  const spins = unr ? ['unrestricted'] : spin === 'both' ? ['singlet', 'triplet'] : [spin];
  for (const sp of spins) for (let i = 0; i < n; i++) {
    const E = Number((3.9 + 0.55 * i - (sp === 'triplet' ? 0.6 : 0)).toFixed(4));
    states.push(mk(`${sp === 'triplet' ? 'T' : sp === 'singlet' ? 'S' : 'E'}${i + 1}`, sp, E, i));
  }
  states.sort((a, b) => a.E_eV - b.E_eV);
  for (const s of states) { emit('td', { state: s.label, E_eV: s.E_eV, f: s.f }); await sleep(DELAY / 3); }
  const files = [];
  const nto = [];
  const cubes = [];
  const writeOne = (name, kindC, sgn) => {
    const h = 0.6;
    const lo = [0, 1, 2].map((d) => Math.min(...atoms.map((a) => a[d + 1] * ANG)) - 3);
    const hi = [0, 1, 2].map((d) => Math.max(...atoms.map((a) => a[d + 1] * ANG)) + 3);
    const nn = lo.map((l, d) => Math.max(2, Math.ceil((hi[d] - l) / h) + 1));
    const pts = [];
    for (let i = 0; i < nn[0]; i++) for (let j = 0; j < nn[1]; j++) for (let k = 0; k < nn[2]; k++) pts.push([lo[0] + i * h, lo[1] + j * h, lo[2] + k * h]);
    const vals = cubeValues('orbital', sgn, atoms, pts);
    let txt = `MolView sahte\n${kindC}\n${String(atoms.length).padStart(5)} ${lo.map((x) => x.toFixed(6)).join(' ')}\n`;
    for (let d = 0; d < 3; d++) txt += `${String(nn[d]).padStart(5)} ${[0, 1, 2].map((e) => (e === d ? h : 0).toFixed(6)).join(' ')}\n`;
    for (const a of atoms) txt += `${String(Z[a[0]] || 6).padStart(5)} ${(Z[a[0]] || 6).toFixed(6)} ${[a[1], a[2], a[3]].map((x) => (x * ANG).toFixed(6)).join(' ')}\n`;
    const rows = [];
    for (let i = 0; i < vals.length; i += 6) rows.push(Array.from(vals.slice(i, i + 6)).map((x) => x.toExponential(5)).join(' '));
    fs.writeFileSync(path.join(dir, name), `${txt}${rows.join('\n')}\n`);
    files.push({ name, kind: 'cube' });
    emit('file', { name, kind: 'cube' });
  };
  if (!corr) {
    const tag = unr ? 'E' : 'S';
    const ntoN = Math.min(Number(o.nto_states ?? 5), n);
    for (let k = 1; k <= ntoN; k++) {
      const label = `${tag}${k}`;
      const name = `nto-${label}.molden`;
      fs.writeFileSync(path.join(dir, name), '[Molden Format]\n');
      files.push({ name, kind: 'orbitals' });
      const c = { hole: `nto-${label}-hole.cube`, particle: `nto-${label}-particle.cube` };
      writeOne(c.hole, 'NTO delik', 0);
      writeOne(c.particle, 'NTO parcacik', 1);
      nto.push({ state: label, name, weights: [0.93 - 0.01 * k, 0.05], cubes: c });
    }
    for (const k of o.density_states || []) {
      writeOne(`td-diff-S${k}.cube`, 'fark yogunlugu', 1);
      cubes.push({ state: k, kind: 'diff_density', name: `td-diff-S${k}.cube` });
      if (!unr) { writeOne(`td-trans-S${k}.cube`, 'gecis yogunlugu', 0); cubes.push({ state: k, kind: 'transition_density', name: `td-trans-S${k}.cube` }); }
    }
  }
  const label = { 'eom-ccsd': 'EOM-CCSD', adc2: 'ADC(2)', adc3: 'ADC(3)', tda: 'TDA', tddft: 'TDDFT', auto: 'TDDFT' }[kind] || 'TDDFT';
  const excited = { kind: kind === 'auto' ? 'tddft' : kind, method_label: label, nstates: n, spin: unr ? 'unrestricted' : spin, reference: unr ? 'U' : 'R', nao: 24, solvent_nonequilibrium: !!(step.solvent && step.solvent.model && step.solvent.model !== 'none'), states, negative: false, nto, cubes };
  if (o.soc) {
    const S = ['S0', ...states.filter((x) => x.spin === 'singlet').map((x) => x.label)];
    const T = states.filter((x) => x.spin === 'triplet').map((x) => x.label);
    const pairs = [];
    S.forEach((a, i) => T.forEach((b, j) => { const v = (i + j) % 2 ? 0 : 60 / (1 + i + j); pairs.push({ a, b, soc_cm: v, ms_cm: [v / Math.SQRT2, 0, v / Math.SQRT2] }); }));
    if (T.length > 1) pairs.push({ a: T[0], b: T[1], soc_cm: 12.5 });
    const t1 = states.find((x) => x.label === T[0]);
    excited.soc = {
      pairs, ground_shift_cm: -0.4, phosphorescence: { E_eV: t1.E_eV, tau_s: [0.021, 0.034, 1.9], tau_avg_s: 0.0387, zfs_cm: 0.142 },
      levels: [{ E_eV: 0, E_cm: 0, f: 0, parts: { S0: 99.98, T1: 0.02 } }, ...[0, 1, 2].map((k) => ({ E_eV: t1.E_eV + k * 1e-5, E_cm: t1.E_eV * 8065.543937 + k * 0.08, f: 2.4e-9 * (k + 1), tau_s: 0.02 * (k + 1), parts: { T1: 99.9, S1: 0.1 } }))],
    };
  }
  let excited_opt = null;
  if (o.opt_root) {
    const s = states.find((x) => x.label === `S${o.opt_root}`) || states[0];
    const em = s.E_eV - 0.62;
    excited_opt = { kind: 'opt', root: o.opt_root, converged: true, cycles: 7, absorption_eV: s.E_eV, absorption_nm: 1239.84198 / s.E_eV, emission_eV: em, emission_nm: 1239.84198 / em, emission_f: 0.0123, stokes_eV: s.E_eV - em, stokes_cm: (s.E_eV - em) * 8065.543937, adiabatic_eV: s.E_eV - 0.3, trajectory: 'td-opt.xyz', state_swaps: 0 };
  } else if (o.meci) {
    excited_opt = { kind: 'meci', states: o.meci, converged: true, cycles: 9, gap_eV: 0.004, E_j_Eh: -113.7, trajectory: 'td-opt.xyz' };
  }
  return { excited, excited_opt, files };
}

/** Kovuk: her atomda 60 noktalı küre, komşu kürelerin içinde kalanlar atılır. */
function fakeCavity(atoms) {
  const R = 1.6;
  const out = { schema: 1, model: 'default', eps: 78.36, points: [], normals: [], area: [], atom: [], q: [] };
  atoms.forEach((a, i) => {
    for (let k = 0; k < 60; k++) {
      const c = 1 - (2 * k + 1) / 60; const f = k * 2.399963; const s = Math.sqrt(1 - c * c);
      const n = [s * Math.cos(f), s * Math.sin(f), c];
      const p = [1, 2, 3].map((d) => a[d] + R * n[d - 1]);
      if (atoms.some((b, j) => j !== i && Math.hypot(p[0] - b[1], p[1] - b[2], p[2] - b[3]) < R)) continue;
      out.points.push(p); out.normals.push(n); out.area.push((4 * Math.PI * R * R) / 60); out.atom.push(i); out.q.push(-0.02 * (QTOY[a[0]] || 0.05));
    }
  });
  out.n = out.points.length;
  out.area_A2 = out.area.reduce((x, y) => x + y, 0);
  out.volume_A3 = 60; out.q_total = out.q.reduce((x, y) => x + y, 0); out.area_atom_A2 = atoms.map(() => 1);
  return out;
}

async function runAuxFake() {
  const req = job;
  if (req.kind !== 'cubes') { emit('error', { code: 'E_UNSUP', msg: 'Bilinmeyen yardımcı iş' }); process.exit(1); }
  if (process.env.MOLVIEW_QM_FAKE_FAIL) { emit('error', { code: process.env.MOLVIEW_QM_FAKE_FAIL, msg: 'Sahte küp hatası' }); process.exit(1); }
  const xyz = fs.readFileSync(path.join(dir, 'final.xyz'), 'utf8').trim().split('\n').slice(2);
  const atoms = xyz.map((l) => l.trim().split(/\s+/)).map((t) => [t[0], +t[1], +t[2], +t[3]]);
  const res = JSON.parse(fs.readFileSync(path.join(dir, 'result.json'), 'utf8'));
  const st = res.steps[res.steps.length - 1];
  const orb = st.orbitals || {};
  const homo = Number.isFinite(orb.homo) ? orb.homo : 0;
  const h = req.grid && req.grid.spacing ? req.grid.spacing : { coarse: 0.6, medium: 0.45, fine: 0.35 }[req.grid] || 0.45;
  const lo = [0, 1, 2].map((d) => Math.min(...atoms.map((a) => a[d + 1] * ANG)) - 4);
  const hi = [0, 1, 2].map((d) => Math.max(...atoms.map((a) => a[d + 1] * ANG)) + 4);
  const nn = lo.map((l, d) => Math.max(2, Math.ceil((hi[d] - l) / h) + 1));
  const pts = [];
  for (let i = 0; i < nn[0]; i++) for (let j = 0; j < nn[1]; j++) for (let k = 0; k < nn[2]; k++) pts.push([lo[0] + i * h, lo[1] + j * h, lo[2] + k * h]);
  const cubes = [];
  const items = req.items || [];
  for (let q = 0; q < items.length; q++) {
    const it = items[q];
    emit('cube', { done: q + 1, total: items.length, what: 'grid' });
    await sleep(DELAY);
    if (it === 'cavity') {
      const cav = fakeCavity(atoms);
      fs.writeFileSync(path.join(dir, 'cavity.json'), JSON.stringify(cav));
      cubes.push({ name: 'cavity.json', item: 'cavity', kind: 'cavity', label: 'cavity', n: cav.n, area_A2: cav.area_A2 });
      emit('file', { name: 'cavity.json', kind: 'cavity' });
      continue;
    }
    const m = /^(?:(a|b):)?(homo|lumo)([+-]\d+)?$|^(?:(a|b):)?mo:(\d+)$/.exec(it);
    const kind = m ? 'orbital' : /^shield:/.test(it) ? 'shield' : it;
    let idx = null;
    if (m) idx = m[5] != null ? Number(m[5]) : (m[2] === 'homo' ? homo : homo + 1) + Number(m[3] || 0);
    const vals = cubeValues(kind, idx || 0, atoms, pts);
    const name = `cube-${it.replace(/:/g, '_').replace(/\+/g, 'p').replace(/-/g, 'm')}.cube`;
    let txt = `MolView sahte\n${kind}\n${String(atoms.length).padStart(5)} ${lo.map((x) => x.toFixed(6)).join(' ')}\n`;
    for (let d = 0; d < 3; d++) txt += `${String(nn[d]).padStart(5)} ${[0, 1, 2].map((e) => (e === d ? h : 0).toFixed(6)).join(' ')}\n`;
    for (const a of atoms) txt += `${String(Z[a[0]] || 6).padStart(5)} ${(Z[a[0]] || 6).toFixed(6)} ${[a[1], a[2], a[3]].map((x) => (x * ANG).toFixed(6)).join(' ')}\n`;
    const rows = [];
    for (let i = 0; i < vals.length; i += 6) rows.push(Array.from(vals.slice(i, i + 6)).map((x) => x.toExponential(5)).join(' '));
    fs.writeFileSync(path.join(dir, name), `${txt}${rows.join('\n')}\n`);
    let mn = Infinity; let mx = -Infinity;
    for (const x of vals) if (kind !== 'esp_mapped' || x !== 0) { if (x < mn) mn = x; if (x > mx) mx = x; }
    const entry = { name, item: it, kind: kind === 'orbital' ? 'orbital' : kind, label: m ? it.toUpperCase() : it, min: mn, max: mx, grid: { origin_bohr: lo, spacing_bohr: h, n: nn } };
    if (m) Object.assign(entry, { index: idx, spin: m[1] || m[4] || null, eps_Eh: -0.5 + 0.05 * idx, occ: idx <= homo ? 2 : 0 });
    cubes.push(entry);
    emit('file', { name, kind: 'cube' });
  }
  const out = { schema: 1, ok: true, kind: 'cubes', cubes };
  fs.writeFileSync(jobPath.replace(/\.json$/, '.result.json'), JSON.stringify(out));
  emit('aux', out);
}

function writeXyz(name, atoms, comment) {
  fs.writeFileSync(path.join(dir, name), `${atoms.length}\n${comment}\n${atoms.map((a) => `${a[0]} ${a[1].toFixed(8)} ${a[2].toFixed(8)} ${a[3].toFixed(8)}`).join('\n')}\n`, { flag: name === 'traj.xyz' ? 'a' : 'w' });
}

/* F7: tarama, tepkime yolu, bant ve dinamik için sahte sonuçlar (gerçek sürücünün alan adlarıyla) */
const KCAL = 627.509474;
function writeFrames(name, frames, sym, comments) {
  fs.writeFileSync(path.join(dir, name), frames.map((f, k) => `${f.length}\n${comments[k]}\n${f.map((p, i) => `${sym[i]} ${p[0].toFixed(8)} ${p[1].toFixed(8)} ${p[2].toFixed(8)}`).join('\n')}\n`).join(''));
}
async function fakePath(step, atoms, base) {
  const sym = atoms.map((a) => a[0]);
  const xyz0 = atoms.map((a) => a.slice(1));
  const o = step.options || {};
  const shift = (f) => xyz0.map((p, k) => [p[0] + f * Math.cos(k), p[1] + f * Math.sin(k), p[2]]);
  if (step.type === 'scan') {
    const axes = (o.coordinates || []).map((c) => {
      const start = c.start != null ? c.start : 1;
      const pts = c.points || 5;
      return { type: c.type, atoms: c.atoms, start, end: c.end, points: pts, values: Array.from({ length: pts }, (_, i) => start + ((c.end - start) * i) / (pts - 1)) };
    });
    const n1 = axes[0].points;
    const n2 = axes[1] ? axes[1].points : 1;
    const E = [];
    const order = [];
    const frames = [];
    const total = n1 * n2;
    for (let i = 0; i < n1; i++) {
      E.push([]);
      for (let j = 0; j < n2; j++) {
        const x = i / Math.max(1, n1 - 1);
        const y = j / Math.max(1, n2 - 1);
        const e = base + 0.008 * Math.sin(Math.PI * x) + 0.004 * Math.sin(Math.PI * y) * (n2 > 1 ? 1 : 0);
        E[i].push(e);
        order.push([i, j]);
        const f = shift(0.05 * x + 0.03 * y);
        frames.push(f);
        emit('scan', { point: order.length, total, i, j, E: e, values: [axes[0].values[i]].concat(axes[1] ? [axes[1].values[j]] : []), converged: true, xyz: f });
        await sleep(DELAY / 4);
      }
    }
    const flat = E.flat();
    const e0 = Math.min(...flat);
    const iMax = flat.indexOf(Math.max(...flat));
    writeFrames('scan.xyz', frames, sym, order.map(([i, j]) => `scan ${i} ${j}`));
    return { scan: {
      mode: o.mode || 'relaxed', axes, energies_Eh: E, rel_kcal: E.map((r) => r.map((v) => (v - e0) * KCAL)), order,
      measured: order.map(([i, j]) => ({ i, j, values: [axes[0].values[i]].concat(axes[1] ? [axes[1].values[j]] : []) })),
      converged: order.map(() => true), min: [0, 0], max: order[iMax], barrier_kcal: (Math.max(...flat) - e0) * KCAL, trajectory: 'scan.xyz',
    }, files: [{ name: 'scan.xyz', kind: 'trajectory' }], atoms: frames[0].map((p, k) => [sym[k], ...p]) };
  }
  if (step.type === 'irc') {
    const n = 11;
    const its = 5;
    const s = Array.from({ length: n }, (_, k) => (k - its) * 0.3);
    const pe = s.map((v) => base + 0.02 * Math.exp(-v * v) - 0.002 * v);
    const frames = s.map((v) => shift(0.04 * v));
    for (let k = 0; k < n; k++) { emit('irc', { point: k + 1, total: n, E: pe[k], dE_kcal: (pe[k] - pe[its]) * KCAL, xyz: frames[k] }); await sleep(DELAY / 4); }
    writeFrames('irc.xyz', frames, sym, s.map((v, k) => `irc ${k + 1} s=${v.toFixed(4)}`));
    const endOf = (k) => ({ converged: true, E_Eh: pe[k] - 0.001, xyz: frames[k].map((p, i) => [sym[i], ...p]) });
    return { irc: {
      direction: o.direction || 'both', points: n, ts_index: its, s_amu_bohr: s, energies_Eh: pe, rel_kcal: pe.map((e) => (e - pe[its]) * KCAL),
      trajectory: 'irc.xyz', ends: { first: endOf(0), last: endOf(n - 1) },
      barrier_forward_kcal: (pe[its] - pe[0] + 0.001) * KCAL, barrier_reverse_kcal: (pe[its] - pe[n - 1] + 0.001) * KCAL, reaction_kcal: (pe[n - 1] - pe[0]) * KCAL,
      ts_freq_cm: -1180.4, ts_imaginary: 1,
      path_freqs: o.path_freqs ? [0, its, n - 1].map((k) => ({ index: k, s: s[k], freqs_cm: k === its ? [-1180.4, 410.2, 1650.7] : [395.1, 1601.3, 3720.9], rotor: 'nonlinear', projected: k !== its })) : [],
    }, converged: true, files: [{ name: 'irc.xyz', kind: 'trajectory' }] };
  }
  if (step.type === 'md') {
    const nfr = 21;
    const rec = { t_fs: [], T_K: [], Epot_Eh: [], Ekin_Eh: [], Etot_Eh: [], rmsd_ang: [], L_hbar: [] };
    const frames = [];
    const T0 = o.temperature || 298.15;
    const dt = o.timestep_fs || 0.5;
    const time = o.time_fs || 1000;
    for (let k = 0; k < nfr; k++) {
      const t = (time * k) / (nfr - 1);
      const T = T0 * (1 + 0.1 * Math.sin(k));
      const ek = 0.0014 * (T / 300);
      const ep = base + 0.001 * Math.cos(k);
      const f = shift(0.02 * Math.sin(k));
      Object.entries({ t_fs: t, T_K: T, Epot_Eh: ep, Ekin_Eh: ek, Etot_Eh: ep + ek, rmsd_ang: 0.02 * Math.abs(Math.sin(k)), L_hbar: 12 + Math.sin(k) }).forEach(([key, v]) => rec[key].push(v));
      frames.push(f);
      emit('md', { step: Math.round(t / dt), total: Math.round(time / dt), t_fs: t, T, Epot: ep, Ekin: ek, Etot: ep + ek, rmsd: rec.rmsd_ang[k], L: rec.L_hbar[k], xyz: f });
      await sleep(DELAY / 6);
    }
    writeFrames('md.xyz', frames, sym, rec.t_fs.map((t) => `t=${t} fs`));
    // Geliştirilmiş örnekleme: gerçek sürücünün dosya biçimleri (engines/driver bias.py), çift kuyulu bilinen yüzey
    const files = [{ name: 'md.xyz', kind: 'trajectory' }];
    let bias = null;
    if (o.bias) {
      const nm = o.bias.cvs.map((c) => c.name);
      const values = rec.t_fs.map((_t, k) => nm.map(() => +(2 + Math.sin(k)).toFixed(5)));
      const put = (name, text) => { fs.writeFileSync(path.join(dir, name), text); files.push({ name, kind: 'data' }); };
      put('colvar.dat', `#! FIELDS time ${nm.join(' ')} sapma.bias\n${rec.t_fs.map((t, k) => [t / 1000, ...values[k], 0.5].join(' ')).join('\n')}\n`);
      bias = { kind: o.bias.kind, cvs: o.bias.cvs.map((c) => ({ name: c.name, type: c.type, unit: ['angle', 'dihedral'].includes(c.type) ? '°' : 'Å', atoms: c.atoms, periodic: c.type === 'dihedral' })), values, walls: [] };
      if (o.bias.kind === 'metad') {
        const L = []; for (let k = 0; k < 60; k++) { const s = k % 3 === 2 ? 3 : 1.5; L.push([(k + 1) / 1000, ...nm.map(() => s + 0.1 * Math.sin(k)), ...nm.map(() => 0.15), (1.2 / (1 + k / 20)).toFixed(4), 10].join(' ')); }
        put('hills.dat', `#! FIELDS time ${nm.join(' ')} ${nm.map((n) => `sigma_${n}`).join(' ')} height biasf\n#! SET multivariate false\n#! SET kerneltype gaussian\n${L.join('\n')}\n`);
        Object.assign(bias, { hills: 60, height: o.bias.height, sigma: o.bias.sigma, biasfactor: o.bias.biasfactor, pace_fs: o.bias.pace_fs, last_height: 0.3 });
      }
    }
    const half = Math.floor(nfr / 2);
    const tail = rec.T_K.slice(half);
    const mean = tail.reduce((a, b) => a + b, 0) / tail.length;
    return { md: {
      ...rec, thermostat: o.thermostat || 'csvr', timestep_fs: dt, time_fs: time, steps: Math.round(time / dt), save_every: o.save_every || 10,
      target_T: T0, tau_fs: o.tau_fs || 100, seed: o.seed != null ? o.seed : 42, ndof: 3 * atoms.length - 6, trajectory: 'md.xyz',
      mean_T: mean, std_T: Math.sqrt(tail.reduce((a, b) => a + (b - mean) ** 2, 0) / tail.length), drift_Eh_ps: 2e-6, ...(bias ? { bias } : {}),
    }, files };
  }
  return null;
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
    // Temel set büyüdükçe küçülen yapay bir eksiklik: yakınsama çalışması denenebilsin
    const BASIS_DE = { 'def2-svp': 0.064, 'def2-tzvp': 0.0045, 'def2-qzvp': 0.0005, 'cc-pvdz': 0.064, 'cc-pvtz': 0.019, 'cc-pvqz': 0.008 };
    const base = -0.5 * nel - 0.0123 * atoms.length + (BASIS_DE[String((level && level.basis) || '').toLowerCase()] || 0);
    for (let it = 1; it <= 6; it++) {
      emit('scf', { calc: 1, iter: it, E: base + 0.1 / it ** 2, dE: it > 1 ? -0.1 / it ** 3 : null, ddm: 0.1 / 10 ** it });
      await sleep(DELAY / 3);
    }
    let cycles = 0;
    const energies = [];
    if (step.type === 'opt') {
      const center = atoms.map((a) => a.slice(1));
      const stall = process.env.MOLVIEW_QM_FAKE_STALL === '1';
      const n = stall ? 12 : 5;
      for (let c = 1; c <= n; c++) {
        cycles = c;
        const f = 0.02 * (n - c) / n;
        const xyz = center.map((p, k) => [p[0] + f * Math.cos(k), p[1] + f * Math.sin(k), p[2]]);
        const E = stall ? base - 0.01 - 1e-8 * c : base - 0.01 * (1 - 1 / c);
        energies.push(E);
        const conv = c === n && !stall;
        writeXyz('traj.xyz', xyz.map((p, k) => [atoms[k][0], ...p]), `cycle ${c} E=${E.toFixed(10)}`);
        emit('opt', {
          cycle: c, E, dE: c > 1 ? energies[c - 1] - energies[c - 2] : null,
          ...(stall ? { grms: 3e-3 * (1 - 0.002 * c), gmax: 5e-3, drms: 2e-3, dmax: 4e-3 } : { grms: 0.01 / c ** 2, gmax: 0.02 / c ** 2, drms: 0.01 / c, dmax: 0.02 / c }),
          converged: { energy: conv, grms: conv, gmax: conv, drms: conv, dmax: conv }, xyz,
        });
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
      orbitals: { spin: 'restricted', homo: nocc - 1, lumo: nocc, eps_Eh: eps.map((x) => x / 27.211386245988), occ: eps.map((_, i) => (i < nocc ? 2 : 0)), homo_eV: eps[nocc - 1], lumo_eV: eps[nocc], gap_eV: eps[nocc] - eps[nocc - 1] },
      dipole_D: [0, 0, 1.85], dipole_total_D: 1.85,
      charges: { mulliken: atoms.map((a) => (a[0] === 'H' ? 0.2 : -0.2)) },
      atoms, geometry: 'final.xyz', scf_cycles: 6, timing_s: (Date.now() - t0) / 1000,
    };
    if (step.type === 'opt') Object.assign(out, { converged: true, cycles, optimizer: 'internal', convergence: step.options && step.options.convergence || 'normal', trajectory: 'traj.xyz', opt_energies_Eh: energies });
    const abinit = level && (level.method === 'hf' || level.method === 'dft' || !!CORR[level.method]);
    const want = new Set((step.options && step.options.properties) || []);
    Object.assign(out, fakeProps(atoms, want, Number(job.molecule.charge || 0)));
    out.orbitals.character = Object.fromEntries(eps.map((_, i) => [String(i), { atoms: [[i % atoms.length, 0.7], [(i + 1) % atoms.length, 0.3]], l: i % 3 ? 'p' : 's', l_frac: [i % 3 ? 0.1 : 0.9, i % 3 ? 0.9 : 0.1, 0, 0] }]));
    out.files = [{ name: 'final.xyz', kind: 'geometry' }];
    if (abinit) {
      fs.writeFileSync(path.join(dir, 'wfn.h5'), 'sahte dalga işlevi');
      out.wavefunction_file = 'wfn.h5';
      out.files.push({ name: 'wfn.h5', kind: 'wavefunction' });
    }
    if (step.type === 'polar') out.polarizability = fakePolar(step.options || {});
    if (step.type === 'stable') {
      const unstable = process.env.MOLVIEW_QM_FAKE_UNSTABLE === '1';
      out.stability = unstable
        ? { initial_Eh: E + 0.01, steps: [{ kind: 'external', ref: 'R→U', E_before: E + 0.01, E_after: E }], internal_stable: true, external_stable: false, final_Eh: E, reference: 'U', switched: 'R→U' }
        : { initial_Eh: E, steps: [], internal_stable: true, external_stable: true, final_Eh: E, reference: 'R' };
    }
    if (['scan', 'irc', 'md'].includes(step.type)) {
      const pr = await fakePath(step, atoms, E);
      const extraFiles = pr.files;
      if (pr.atoms) atoms = pr.atoms;
      delete pr.files;
      delete pr.atoms;
      Object.assign(out, pr);
      out.files.push(...extraFiles);
    }
    if (step.type === 'td') {
      const td = await fakeTd(step, atoms, nocc);
      out.excited = td.excited;
      if (td.excited_opt) out.excited_opt = td.excited_opt;
      out.files.push(...td.files);
    }
    if (step.type === 'freq' || (step.options && step.options.forces)) out.gradient_EhBohr = atoms.map((_, i) => [0.001 * Math.sin(i), 0.001 * Math.cos(2 * i), 0]);
    if (step.type === 'nmr') {
      out.nmr = fakeNmr(step, atoms);
      fs.writeFileSync(path.join(dir, 'nmr-dm1.npy'), 'sahte yanıt');
      out.files.push({ name: 'nmr-dm1.npy', kind: 'nmr_response' });
    }
    if (step.type === 'epr') out.epr = fakeEpr(step, atoms);
    if (step.type === 'conformers') {
      for (const stage of ['ff', 'tb']) for (let k = 0; k <= 4; k++) { emit('conf', { stage, done: k, total: 4, E: k ? -10 : null }); await sleep(DELAY); }
      out.conformers = fakeConformers(step, atoms);
      fs.writeFileSync(path.join(dir, 'conformers.xyz'), out.conformers.list.map((r) => `${atoms.length}\nkonformer ${r.id}\n${r.xyz.map((p, i) => `${atoms[i][0]} ${p.join(' ')}`).join('\n')}\n`).join(''));
    }
    if (CORR[level && level.method]) out.correlation = FX.corr.correlation;
    if (level && level.oniom) {
      const o = level.oniom;
      out.method_label = `ONIOM(${String(level.method).toUpperCase()} : ${String(o.low_level.method).toUpperCase()})`;
      out.oniom = {
        layers: { high: o.high, ...(o.mid ? { mid: o.mid } : {}) }, levels: { high: 'B3LYP/STO-3G', ...(o.mid ? { mid: 'GFN2' } : {}), low: 'GFN-FF' }, embed: o.embed, charge: 0, mult: 1, nmodel: o.high.length + 1,
        links: [{ inner: 4, outer: 3, g: 0.7039 }], energies_Eh: { real: -2.5, 'model-low': -1.1, high: E + 1.4, ...(o.embed === 'charge' ? { coulomb: 0.01 } : {}) },
        ...(o.embed === 'charge' ? { npoint: 12, charge_sum: 0.013 } : {}),
      };
    }
    if (['casscf', 'ipea', 'bsse', 'bs', 'composite'].includes(step.type)) {
      const fx = FX[step.type];
      emit('status', { msg: { casscf: 'CASSCF makro yineleme 3: E = -78.054902 Eh', bsse: 'Parça 1/2: bütün temel sette', ipea: 'İyonlaşma enerjileri (EOM-IP-CCSD) hesaplanıyor', bs: 'Kırık simetri çözümü hesaplanıyor', composite: 'O atomu: CCSD(T)/cc-pVTZ hesaplanıyor' }[step.type] });
      await sleep(DELAY * 4);
      if (step.type === 'casscf' && step.options && step.options.start && !fs.existsSync(path.join(dir, step.options.start))) throw new Error('başlangıç orbitalleri kopyalanmamış');
      if (step.type === 'composite') Object.assign(out, fakeFreq(atoms, step, E));
      Object.assign(out, { [step.type]: fx[step.type], energy: fx.energy, method_label: fx.method_label, orbitals: { ...fx.orbitals, character: out.orbitals.character } });
      if (step.type === 'casscf') delete out.bond_orders;
    }
    if (step.type === 'pbc') {
      // Gerçek motorun küçük ağlarla hesaplanmış sonuçları: silisyum, manyetik demir, silisyum hal denklemi
      const o = step.options || {};
      const PX = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'qm', 'pbc-results.json'), 'utf8'));
      const fx = PX[o.relax === 'cell' ? 'eos' : o.moments ? 'fe' : 'si'];
      const pbc = { ...fx.pbc, kmesh: o.kmesh, ...(fx === PX.eos ? {} : { lattice: o.cell.lattice, dim: o.cell.dim }) };
      if (!o.bands) delete pbc.bands;
      if (!o.dos) delete pbc.dos;
      emit('status', { msg: 'Bant yapısı hesaplanıyor (298 k noktası)' });
      await sleep(DELAY);
      Object.assign(out, { pbc, energy: fx.energy, method_label: fx.method_label, ...(fx === PX.eos ? { atoms: fx.atoms } : {}) });
      for (const k of ['orbitals', 'charges', 'bond_orders', 'dipole_D', 'homo_eV', 'lumo_eV', 'gap_eV', 'wavefunction_file']) delete out[k];
      out.files = (out.files || []).filter((f) => f.kind !== 'wavefunction');
      if (fx.warnings) out.warnings = fx.warnings;
    }
    if (step.type === 'ts') Object.assign(out, { converged: true, cycles: 4, optimizer: 'internal', trajectory: 'traj.xyz' });
    if (step.type === 'freq') {
      const total = 6 * atoms.length;
      for (let k = 1; k <= 4; k++) { emit('hess', { done: Math.round((k * total) / 4), total }); await sleep(DELAY / 2); }
      Object.assign(out, fakeFreq(atoms, step, E));
    }
    if (step.type === 'vpt2' || step.type === 'vibronic') {
      // Gerçek sürücü çıktıları (tests/fixtures/qm/vib-results.json): formaldehit; glioksal S1 ve su iyonlaşması
      const VX = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'qm', 'vib-results.json'), 'utf8'));
      const { vibronic_file: file, ...fx } = step.type === 'vpt2' ? VX.h2co : step.options.final === 'charge' ? VX.water : VX.glyoxal;
      for (let k = 1; k <= 4; k++) { emit('hess', { done: 3 * k, total: 12, kind: step.type === 'vpt2' ? 'vpt2' : 'ht' }); await sleep(DELAY / 2); }
      Object.assign(out, fx);
      if (step.type === 'vpt2' && step.options.raman) {
        const rx = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'qm', 'anharm-raman.json'), 'utf8'));
        out.raman_activity = rx.raman_activity;
        out.raman_depol = rx.raman_depol;
        if (step.options.vcd) out.vcd_rot = rx.vcd_rot;
        out.anharm = { ...out.anharm, raman_curved: true, bands: out.anharm.bands.map((b, i) => ({ ...b, raman: rx.bands[i][0], depol: rx.bands[i][1] })) };
      }
      fs.writeFileSync(path.join(dir, 'modes.json'), JSON.stringify({ schema: 1, natoms: fx.natoms, freqs_cm: fx.freqs_cm, modes: fx.modes }));
      if (file) fs.writeFileSync(path.join(dir, 'vibronic.json'), JSON.stringify(file));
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

(AUX ? runAuxFake : main)().catch((e) => { emit('error', { code: 'E_INTERNAL', msg: String(e && e.message) }); if (process.env.MOLVIEW_QM_FAKE_DEBUG) process.stderr.write(String(e && e.stack)); process.exit(3); });
