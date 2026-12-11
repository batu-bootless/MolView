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
 * Ayrıca gerçek sürücü gibi: 36'dan ağır element + def2 dışı temel set → E_BASIS.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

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
    res.steps.push(out);
    emit('done', { step: si, ok: true });
  }
  res.files = ['final.xyz'].concat(fs.existsSync(path.join(dir, 'traj.xyz')) ? ['traj.xyz'] : []);
  res.timing_s = (Date.now() - t0) / 1000;
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(res));
  process.stderr.write('sahte motor: bitti\n');
}

main().catch((e) => { emit('error', { code: 'E_INTERNAL', msg: String(e && e.message) }); process.exit(3); });
