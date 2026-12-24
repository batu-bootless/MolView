/*
 * Diğer kuantum programı çıktısı (.out) okuma.
 *
 * parse(text) → glog.js ile aynı biçimde { jobs: [job], normal, error, warnings }; toResult aynı çeviriciyi kullanır
 * (M3D.GLog.toResult), böylece içe aktarılan sonuç ekranı iki biçimde de aynı alanları gösterir.
 *
 * Okunanlar: girdi yankısı (anahtar kelimeler, yük/çokluk, %tddft), Kartezyen koordinatlar (her iyileştirme döngüsü),
 * SCF ve son enerjiler, dispersiyon, MP2/CCSD/CCSD(T), orbital enerjileri (kısıtlı/kısıtsız), Mulliken/Löwdin/
 * Hirshfeld/CHELPG yükleri ve spin, dipol, dönme sabitleri, yakınsama tabloları, frekanslar ve normal modlar
 * (öteleme/dönme sıfırları atılır), IR ve Raman tabloları, termokimya (dış programın kendi değerleriyle),
 * uyarılmış durumlar (geçişler, f, geçiş dipolü, R), NMR perdeleme özeti, bitiş durumu.
 *
 * Birimler: enerji Eh, uzunluk Å, gradyan Eh/bohr, adım bohr.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const GL = () => M3D.GLog || require('./glog.js');
  const RM = () => M3D.RouteMap || require('./route-map.js');
  const CHEM = () => {
    if (!M3D.CHEM && typeof require === 'function') require('../data/chem.js'); // genel M3D.CHEM'i tanımlar
    return M3D.CHEM || null;
  };
  const AU_D = 2.541746473;
  const EH_EV = 27.211386245988;
  const MDYN = 5.8915e-7; // k[mdyn/Å] = MDYN · ν[cm⁻¹]² · μ[amu]

  const num = (s) => {
    if (s == null) return NaN;
    const t = String(s).trim().replace(/[dD]/, 'e');
    return t ? Number(t) : NaN;
  };
  const fin = (x) => (Number.isFinite(x) ? x : null);
  const SYM = (s) => (s.length > 1 ? s[0].toUpperCase() + s.slice(1).toLowerCase() : s.toUpperCase());

  /* ---------- Anahtar kelimelerden düzey ---------- */
  const CORR = { mp2: 'mp2', 'ri-mp2': 'mp2', 'scs-mp2': 'scs-mp2', 'ri-scs-mp2': 'scs-mp2', b2plyp: 'b2plyp', 'ri-b2plyp': 'b2plyp', mpw2plyp: 'mpw2plyp', 'b2gp-plyp': 'b2gp-plyp', 'pbe0-dh': 'pbe0-dh', 'dsd-pbep86': 'dsd-pbep86', ccsd: 'ccsd', 'ccsd(t)': 'ccsd(t)', 'dlpno-ccsd': 'ccsd', 'dlpno-ccsd(t)': 'ccsd(t)', 'qcisd(t)': 'qcisd(t)', cis: 'cis', 'eom-ccsd': 'eom-ccsd', casscf: 'casscf', nevpt2: 'nevpt2' };
  const XC_EXTRA = { pw6b95: 'pw6b95', 'pbeh-3c': 'pbeh-3c', 'r2scan-3c': 'r2scan-3c', 'b97-3c': 'b97-3c', revpbe: 'revpbe', bhlyp: 'bhandhlyp', 'wb97x-d3': 'wb97x-d', 'wb97x-d4': 'wb97x-d' };
  const SEMI = { am1: 'am1', pm3: 'pm3', mndo: 'mndo', 'xtb2': 'gfn2', 'gfn2-xtb': 'gfn2', 'gfn1-xtb': 'gfn1', xtb1: 'gfn1', 'zindo/s': 'zindo' };

  function levelFromKeywords(kw) {
    const rm = RM();
    const lv = { method: 'external', basis: '', disp: 'none', ref: 'auto' };
    let label = '';
    let corr = '';
    let xc = '';
    const jobs = new Set();
    for (const raw of kw) {
      const k = raw.toLowerCase();
      if (/^(r|u|ro)(hf|ks)$/.test(k)) { lv.ref = /^ro/.test(k) ? 'ro' : k[0]; if (/hf$/.test(k) && !xc) lv.method = 'hf'; continue; }
      if (k === 'hf') { lv.method = 'hf'; continue; }
      if (CORR[k]) { corr = CORR[k]; label = raw.toUpperCase(); continue; }
      if (SEMI[k]) { lv.method = 'semi'; lv.semi = SEMI[k]; label = raw.toUpperCase(); continue; }
      if (rm.XC_IN[k] || XC_EXTRA[k]) { xc = rm.XC_IN[k] || XC_EXTRA[k]; lv.method = 'dft'; lv.xc = xc; label = label || raw.toUpperCase(); continue; }
      if (/^d3(bj)?$|^d3zero$|^d4$/.test(k)) { lv.disp = k === 'd3' || k === 'd3bj' ? 'd3bj' : k; continue; }
      if (rm.BASIS_IN[k] || /^(sto-3g|3-21g|6-31\+{0,2}g|6-311\+{0,2}g|def2-|ma-def2|(aug-)?cc-p|pcs?seg|lanl|sv[p(]|tzv|qzv|sarc)/.test(k)) {
        if (!lv.basis && !/^(def2\/j|def2\/jk|.*\/c|.*\/jk)$/.test(k)) lv.basis = rm.BASIS_IN[k] || k;
        continue;
      }
      if (/^(opt|tightopt|verytightopt|looseopt|copt|zopt|gdiis-opt)$/.test(k)) jobs.add('opt');
      else if (/^(optts|scants)$/.test(k)) jobs.add('ts');
      else if (/^(freq|numfreq|anfreq)$/.test(k)) jobs.add('freq');
      else if (/^(nmr)$/.test(k)) jobs.add('nmr');
      else if (/^(irc)$/.test(k)) jobs.add('irc');
      else if (/^(neb|neb-ts|neb-ci)$/.test(k)) jobs.add('neb');
      else if (/^(md)$/.test(k)) jobs.add('md');
      else if (/^(cpcm|smd)(\(.*\))?$/.test(k)) jobs.add('solv');
    }
    if (corr) {
      lv.method = corr;
      if (!label) label = corr.toUpperCase();
    }
    if (!label) label = lv.method === 'hf' ? 'HF' : lv.method.toUpperCase();
    const basisOut = lv.basis ? (rm.BASIS_OUT[lv.basis] || lv.basis.toUpperCase()) : '';
    const dispLab = lv.disp !== 'none' ? `-${lv.disp.toUpperCase().replace('D3ZERO', 'D3(0)').replace('D3BJ', 'D3(BJ)')}` : '';
    return { level: lv, label: basisOut ? `${label}${dispLab}/${basisOut}` : `${label}${dispLab}`, jobs };
  }

  /* ---------- Okuma ---------- */
  function readCoords(lines, i) {
    const atoms = [];
    let j = i + 2; // başlık + ----
    for (; j < lines.length; j++) {
      const t = lines[j].trim().split(/\s+/);
      if (t.length !== 4 || !/^[A-Za-z]{1,3}[-_\d]*$/.test(t[0])) break;
      const xyz = t.slice(1).map(Number);
      if (xyz.some((v) => !Number.isFinite(v))) break;
      const el = SYM(t[0].replace(/[-_\d]+$/, ''));
      if (el === '-' || el === 'Dа') continue;
      atoms.push([el, xyz[0], xyz[1], xyz[2]]);
    }
    return { atoms, end: j };
  }

  /** "   0 C :   -0.004552 [spin]" satırları — "Sum of …" satırına kadar. */
  function readAtomRows(lines, i) {
    const vals = [];
    const spins = [];
    let j = i + 1;
    while (j < lines.length && /^-+\s*$/.test(lines[j].trim())) j++;
    for (; j < lines.length; j++) {
      const m = /^\s*(\d+)\s+([A-Za-z]{1,3})\s*:\s*(-?\d+\.\d+)(?:\s+(-?\d+\.\d+))?\s*$/.exec(lines[j]);
      if (!m) break;
      vals.push(Number(m[3]));
      if (m[4] != null) spins.push(Number(m[4]));
    }
    return { vals, spins, end: j };
  }

  function readOrbitals(lines, i) {
    const rows = [];
    let j = i + 1;
    while (j < lines.length && !/^\s+NO\s+OCC\s+E\(Eh\)/.test(lines[j])) j++;
    for (j++; j < lines.length; j++) {
      const m = /^\s*(\d+)\s+(\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)/.exec(lines[j]);
      if (!m) break;
      rows.push({ occ: Number(m[2]), E: Number(m[3]) });
    }
    return { rows, end: j };
  }

  /** 6 sütunlu blok matris (NORMAL MODES): satır = koordinat, sütun = mod. */
  function readColumns(lines, i, nrow) {
    const cols = [];
    let j = i;
    for (; j < lines.length; j++) {
      const head = lines[j].trim().split(/\s+/);
      if (!head.length || !head.every((t) => /^\d+$/.test(t))) {
        if (/^\s*$/.test(lines[j]) || /These modes|Thus, these|M\(i,i\)/.test(lines[j]) || /^-+$/.test(lines[j].trim())) continue;
        break;
      }
      const idx = head.map(Number);
      for (const c of idx) cols[c] = new Float64Array(nrow);
      let r = 0;
      for (j++; j < lines.length && r < nrow; j++, r++) {
        const t = lines[j].trim().split(/\s+/);
        if (Number(t[0]) !== r) break;
        idx.forEach((c, k) => { cols[c][r] = num(t[k + 1]); });
      }
      j--;
      if (cols.length >= nrow) { j++; break; }
    }
    return { cols, end: j };
  }

  function parseJob(lines, warnings) {
    const J = {
      route: null, routeText: '', title: '', charge: 0, mult: 1, geoms: [], scf: [], energies: {}, lastE: null,
      opt: null, scan: null, freq: null, thermo: null, orbitals: null, charges: {}, spin: null, dipole: null,
      multipoles: null, polar: null, excited: null, nmr: null, solvent: null, forces: null, pointGroup: '',
      nbasis: null, nalpha: null, nbeta: null, s2: null, termination: null, errorMsg: '', rotConst: null, version: '',
      preset: null, thermoPreset: null,
    };
    const n = lines.length;
    const kw = [];
    const blocks = {};
    let hfTyp = '';
    let funcName = '';
    let freqRaw = null;
    let nskip = null;
    let ir = null;
    let raman = null;
    let tdBlock = null;
    let td = null;
    let tdmRows = null;
    let cdRows = null;
    let th = null;
    let ccMode = false;
    const setE = (k, v) => { if (Number.isFinite(v)) { J.energies[k] = v; J.lastE = v; } };
    for (let i = 0; i < n; i++) {
      const L = lines[i];
      let m;
      // Girdi yankısı
      if ((m = /^\|\s*\d+>\s?(.*)$/.exec(L))) {
        const t = m[1];
        if (/^\s*!/.test(t)) kw.push(...t.replace(/#.*$/, '').replace(/^\s*!/, '').trim().split(/\s+/).filter(Boolean));
        else if ((m = /^\s*\*\s*(xyz|int|gzmt|xyzfile)\s+(-?\d+)\s+(\d+)/i.exec(t))) { J.charge = Number(m[2]); J.mult = Number(m[3]); }
        else if ((m = /^\s*%(\w+)/.exec(t))) blocks[m[1].toLowerCase()] = true;
        else if ((m = /^\s*nroots\s+(\d+)/i.exec(t))) blocks.nroots = Number(m[1]);
        continue;
      }
      if ((m = /Program Version\s+(\S+)/.exec(L)) && !J.version) { J.version = m[1]; continue; }
      if ((m = /^\s*Total Charge\s+Charge\s+\.{4}\s+(-?\d+)/.exec(L))) { J.charge = Number(m[1]); continue; }
      if ((m = /^\s*Multiplicity\s+Mult\s+\.{4}\s+(\d+)/.exec(L))) { J.mult = Number(m[1]); continue; }
      if ((m = /^\s*Number of Electrons\s+NEL\s+\.{4}\s+(\d+)/.exec(L))) {
        const ne = Number(m[1]);
        J.nalpha = (ne + J.mult - 1) / 2;
        J.nbeta = ne - J.nalpha;
        continue;
      }
      if ((m = /^\s*Basis Dimension\s+Dim\s+\.{4}\s+(\d+)/.exec(L))) { J.nbasis = Number(m[1]); continue; }
      if ((m = /^\s*Hartree-Fock type\s+HFTyp\s+\.{4}\s+(\w+)/.exec(L))) { hfTyp = m[1]; continue; }
      if ((m = /^\s*Density Functional\s+Method\s+\.{4}\s+(\S+)/.exec(L))) { funcName = 'DFT'; continue; }
      if (/^CARTESIAN COORDINATES \(ANGSTROEM\)\s*$/.test(L)) {
        const r = readCoords(lines, i);
        if (r.atoms.length) J.geoms.push({ kind: 'input', atoms: r.atoms });
        i = r.end - 1;
        continue;
      }
      if ((m = /^Total Energy\s+:\s+(-?\d+\.\d+) Eh/.exec(L))) {
        const E = num(m[1]);
        J.scf.push({ label: (hfTyp || 'RHF').replace(/HF$/, funcName ? 'KS' : 'HF'), E, geom: J.geoms.length });
        setE('scf', E);
        continue;
      }
      if ((m = /^Dispersion correction\s+(-?\d+\.\d+)/.exec(L))) { J.energies.disp = num(m[1]); continue; }
      if ((m = /^\s*MP2 TOTAL ENERGY:\s+(-?\d+\.\d+)/.exec(L))) { setE('mp2', num(m[1])); continue; }
      if (/^COUPLED CLUSTER ENERGY\s*$/.test(L)) { ccMode = true; continue; }
      if ((m = /^Initial E\(tot\)\s+\.{3}\s+(-?\d+\.\d+)/.exec(L))) { J.energies.mp2 = num(m[1]); continue; } // MP2 genlikleriyle ilk tahmin
      if (ccMode && (m = /^E\(TOT\)\s+\.{3}\s+(-?\d+\.\d+)/.exec(L))) { setE('ccsd', num(m[1])); continue; }
      if ((m = /^E\(CCSD\)\s+\.{3}\s+(-?\d+\.\d+)/.exec(L))) { setE('ccsd', num(m[1])); continue; }
      if ((m = /^E\(CCSD\(T\)\)\s+\.{3}\s+(-?\d+\.\d+)/.exec(L))) { setE('ccsd_t', num(m[1])); ccMode = false; continue; }
      if ((m = /^FINAL SINGLE POINT ENERGY\s+(-?\d+\.\d+)/.exec(L))) {
        J.lastE = num(m[1]);
        J.energies.final = J.lastE;
        ccMode = false;
        continue;
      }
      if (/^\s*\*+\s*GEOMETRY OPTIMIZATION CYCLE\s+\d+/.test(L)) { J.opt = J.opt || { cycles: [], converged: false, status: null }; continue; }
      if (/\|Geometry convergence\|/.test(L)) {
        const row = { E: J.lastE, geom: J.geoms.length - 1, conv: {}, thr: {} };
        const map = { 'Energy change': 'dE', 'RMS gradient': 'grms', 'MAX gradient': 'gmax', 'RMS step': 'drms', 'MAX step': 'dmax' };
        let j = i + 1;
        for (; j < n && j <= i + 10; j++) {
          const r = /^\s+(Energy change|RMS gradient|MAX gradient|RMS step|MAX step)\s+(\S+)\s+(\S+)\s+(YES|NO)/.exec(lines[j]);
          if (!r) { if (/^\s+Item\s+value|^\s*-+\s*$|^\s+\.{3}/i.test(lines[j])) continue; break; }
          const k = map[r[1]];
          row[k] = fin(num(r[2]));
          row.thr[k] = fin(num(r[3]));
          row.conv[k] = r[4] === 'YES';
        }
        J.opt = J.opt || { cycles: [], converged: false, status: null };
        J.opt.cycles.push(row);
        i = j - 1;
        continue;
      }
      if (/THE OPTIMIZATION HAS CONVERGED/.test(L)) { J.opt = J.opt || { cycles: [], converged: false, status: null }; J.opt.converged = true; J.opt.status = 'converged'; continue; }
      if (/The optimization did not converge/.test(L)) { J.opt = J.opt || { cycles: [], converged: false, status: null }; J.opt.status = 'stopped'; continue; }
      if (/^ORBITAL ENERGIES\s*$/.test(L)) {
        const o = { alpha: { occ: [], virt: [] }, beta: { occ: [], virt: [] } };
        let j = i + 1;
        const r1 = readOrbitals(lines, j);
        const spinUp = lines.slice(i, Math.min(n, i + 4)).some((l) => /SPIN UP ORBITALS/.test(l));
        const put = (b, rows) => rows.forEach((r) => (r.occ > 0 ? b.occ : b.virt).push(r.E));
        put(o.alpha, r1.rows);
        j = r1.end;
        if (spinUp) {
          while (j < n && !/SPIN DOWN ORBITALS/.test(lines[j]) && j < r1.end + 5) j++;
          if (/SPIN DOWN ORBITALS/.test(lines[j] || '')) { const r2 = readOrbitals(lines, j); put(o.beta, r2.rows); j = r2.end; }
        }
        J.orbitals = o;
        i = j - 1;
        continue;
      }
      if (/^MULLIKEN ATOMIC CHARGES/.test(L)) {
        const r = readAtomRows(lines, i);
        if (r.vals.length) J.charges.mulliken = r.vals;
        if (r.spins.length && /SPIN/.test(L)) J.spin = r.spins;
        i = r.end - 1;
        continue;
      }
      if (/^LOEWDIN ATOMIC CHARGES/.test(L)) {
        const r = readAtomRows(lines, i);
        if (r.vals.length) J.charges.lowdin = r.vals;
        i = r.end - 1;
        continue;
      }
      if (/^\s+ATOM\s+CHARGE\s+SPIN\s*$/.test(L)) { // Hirshfeld
        const v = [];
        let j = i + 1;
        for (; j < n; j++) { const r = /^\s*\d+\s+[A-Za-z]{1,3}\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)/.exec(lines[j]); if (!r) break; v.push(Number(r[1])); }
        if (v.length) J.charges.hirshfeld = v;
        i = j - 1;
        continue;
      }
      if (/^CHELPG Charges\s*$/.test(L)) {
        const r = readAtomRows(lines, i);
        if (r.vals.length) J.charges.chelpg = r.vals;
        i = r.end - 1;
        continue;
      }
      if ((m = /^Total Dipole Moment\s+:\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)/.exec(L))) {
        J.dipole = [num(m[1]) * AU_D, num(m[2]) * AU_D, num(m[3]) * AU_D];
        continue;
      }
      if ((m = /^Rotational constants in MHz\s*:\s+(.*)$/.exec(L))) { J.rotConst = GL().floats(m[1]).map((v) => v / 1000); continue; }
      if ((m = /^Point Group:\s+(\S+?),\s+Symmetry Number:\s+(\d+)/.exec(L))) {
        J.pointGroup = m[1];
        th = th || {};
        th.sym = Number(m[2]);
        continue;
      }
      if (/^VIBRATIONAL FREQUENCIES\s*$/.test(L)) {
        freqRaw = [];
        let j = i + 1;
        for (; j < n; j++) {
          const r = /^\s*(\d+):\s+(-?\d+\.\d+) cm\*\*-1/.exec(lines[j]);
          if (r) { freqRaw[Number(r[1])] = Number(r[2]); continue; }
          if (!freqRaw.length) { if (j > i + 8) break; continue; }
          if (/^\s*$/.test(lines[j]) && /^\s*$/.test(lines[j + 1] || '')) break;
          if (/^-+$|^NORMAL MODES/.test(lines[j].trim())) break;
        }
        i = j - 1;
        continue;
      }
      if (/^NORMAL MODES\s*$/.test(L) && freqRaw) {
        const r = readColumns(lines, i + 2, freqRaw.length);
        J._modeCols = r.cols;
        i = r.end - 1;
        continue;
      }
      if (/^IR SPECTRUM\s*$/.test(L)) {
        ir = [];
        const head = lines.slice(i + 1, i + 5).join(' ');
        const hasInt = /\bInt\b/.test(head);
        let j = i + 1;
        for (; j < n; j++) {
          const r = /^\s*(\d+):\s+(-?\d+\.\d+)\s+(.*)$/.exec(lines[j]);
          if (!r) { if (ir.length) break; continue; }
          const t = r[3].trim().split(/\s+/).map(num);
          // ORCA 5+: eps Int T**2 (TX TY TZ); eski sürüm: T**2 … Int ayrı sütun yok → km/mol T**2'den
          ir[Number(r[1])] = hasInt ? t[1] : t[0] * 974.86;
        }
        i = j - 1;
        continue;
      }
      if (/^RAMAN SPECTRUM\s*$/.test(L)) {
        raman = { act: [], depol: [] };
        let j = i + 1;
        for (; j < n; j++) {
          const r = /^\s*(\d+):\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)/.exec(lines[j]);
          if (!r) { if (raman.act.length) break; continue; }
          raman.act[Number(r[1])] = Number(r[3]);
          raman.depol[Number(r[1])] = Number(r[4]);
        }
        i = j - 1;
        continue;
      }
      if ((m = /^The first frequency considered to be a vibration is (\d+)/.exec(L))) { nskip = Number(m[1]); continue; }
      if (/^THERMOCHEMISTRY AT/.test(L)) th = Object.assign(th || {}, { masses: null });
      if (th) {
        if ((m = /^Temperature\s+\.{3}\s+(\S+) K/.exec(L))) { th.T = num(m[1]); continue; }
        if ((m = /^Pressure\s+\.{3}\s+(\S+) atm/.exec(L))) { th.P = num(m[1]); continue; }
        if ((m = /^Total Mass\s+\.{3}\s+(\S+) AMU/.exec(L))) { th.mass = num(m[1]); continue; }
        if ((m = /^Electronic energy\s+\.{3}\s+(-?\d+\.\d+) Eh/.exec(L))) { th.E0 = num(m[1]); continue; }
        if ((m = /^Zero point energy\s+\.{3}\s+(-?\d+\.\d+) Eh/.exec(L))) { th.zpe = num(m[1]); continue; }
        if ((m = /^Thermal vibrational correction\s+\.{3}\s+(-?\d+\.\d+) Eh/.exec(L))) { th.Evib = num(m[1]); continue; }
        if ((m = /^Thermal rotational correction\s+\.{3}\s+(-?\d+\.\d+) Eh/.exec(L))) { th.Erot = num(m[1]); continue; }
        if ((m = /^Thermal translational correction\s+\.{3}\s+(-?\d+\.\d+) Eh/.exec(L))) { th.Etr = num(m[1]); continue; }
        if ((m = /^Total thermal energy\s+(-?\d+\.\d+) Eh/.exec(L))) { th.U = num(m[1]); continue; }
        if ((m = /^Thermal Enthalpy correction\s+\.{3}\s+(-?\d+\.\d+) Eh/.exec(L))) { th.kT = num(m[1]); continue; }
        if ((m = /^Total Enthalpy\s+\.{3}\s+(-?\d+\.\d+) Eh/.exec(L))) { th.H = num(m[1]); continue; }
        if ((m = /^(Electronic|Vibrational|Rotational|Translational) entropy\s+\.{3}\s+(-?\d+\.\d+) Eh/.exec(L))) { th[`TS_${m[1].slice(0, 3).toLowerCase()}`] = num(m[2]); continue; }
        if ((m = /^Final entropy term\s+\.{3}\s+(-?\d+\.\d+) Eh/.exec(L))) { th.TS = num(m[1]); continue; }
        if ((m = /^Final Gibbs free energy\s+\.{3}\s+(-?\d+\.\d+) Eh/.exec(L))) { th.G = num(m[1]); continue; }
        if (/QRRHO/.test(L)) { th.qrrho = true; continue; }
      }
      // Uyarılmış durumlar
      if ((m = /^(?:TD-DFT(?:\/TDA)?|CIS|RPA) EXCITED STATES \((SINGLETS|TRIPLETS)\)/.exec(L)) || (m = /^(?:TD-DFT(?:\/TDA)?|CIS) EXCITED STATES\s*$/.exec(L))) {
        tdBlock = m[1] ? m[1].toLowerCase() : 'singlets';
        td = td || [];
        continue;
      }
      if (tdBlock && (m = /^STATE\s+(\d+):\s+E=\s+(-?\d+\.\d+) au\s+(-?\d+\.\d+) eV\s+(-?\d+\.\d+) cm\*\*-1(?:\s+<S\*\*2>\s*=\s*(-?\d+\.\d+))?/.exec(L))) {
        const s = { n: 0, local: Number(m[1]), block: tdBlock, E_au: num(m[2]), E_eV: num(m[3]), cm: num(m[4]), s2: m[5] != null ? num(m[5]) : null, transitions: [], sym: '' };
        let j = i + 1;
        for (; j < n; j++) {
          const t = /^\s+(\d+)([ab])\s*->\s*(\d+)([ab])\s*:\s*(-?\d+\.\d+)(?:\s+\(c=\s*(-?\d+\.\d+)\))?/.exec(lines[j]);
          if (t) {
            const w = Number(t[5]);
            s.transitions.push({ from: Number(t[1]), to: Number(t[3]), spin: J.mult > 1 || /U/.test(hfTyp) ? (t[2] === 'a' ? 'a' : 'b') : null, coef: t[6] != null ? Number(t[6]) : Math.sqrt(Math.max(0, w)), weight: w, back: false });
            continue;
          }
          const y = /^\s+Symmetry:\s+(\S+)/.exec(lines[j]);
          if (y) { s.sym = y[1]; continue; }
          break;
        }
        td.push(s);
        i = j - 1;
        continue;
      }
      if (/ABSORPTION SPECTRUM VIA TRANSITION ELECTRIC DIPOLE MOMENTS/.test(L) && !/SOC/.test(L)) { tdmRows = readSpecRows(lines, i, 'abs'); i = tdmRows.end - 1; tdBlock = null; continue; }
      if (/^\s*CD SPECTRUM\s*$/.test(L) || /CD SPECTRUM VIA TRANSITION ELECTRIC DIPOLE MOMENTS/.test(L)) { cdRows = cdRows || readSpecRows(lines, i, 'cd'); i = cdRows.end - 1; tdBlock = null; continue; }
      // NMR
      if (/^CHEMICAL SHIELDING SUMMARY \(ppm\)/.test(L)) {
        const at = [];
        let j = i + 1;
        for (; j < n; j++) {
          const r = /^\s*(\d+)\s+([A-Z][a-z]?)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s*$/.exec(lines[j]);
          if (r) { at.push({ atom: Number(r[1]), el: r[2], iso: Number(r[3]), aniso: Number(r[4]), tensor: null, eig: null }); continue; }
          if (at.length) break;
        }
        if (at.length) J.nmr = { method: 'GIAO', shielding: at };
        i = j - 1;
        continue;
      }
      if (/\*{4}ORCA TERMINATED NORMALLY\*{4}/.test(L)) { J.termination = 'normal'; continue; }
      if (/ORCA finished by error termination|aborting the run|ORCA TERMINATED ABNORMALLY/.test(L)) {
        J.termination = 'error';
        J.errorMsg = lines.slice(Math.max(0, i - 3), i + 1).map((s) => s.trim()).filter(Boolean).join(' ').slice(0, 300);
        continue;
      }
    }

    // Anahtar kelimeler → düzey
    const lev = levelFromKeywords(kw);
    if (lev.level.ref === 'auto' && hfTyp) lev.level.ref = /^RO/.test(hfTyp) ? 'ro' : /^U/.test(hfTyp) ? 'u' : 'r';
    const jt = lev.jobs.has('ts') ? 'ts' : lev.jobs.has('irc') ? 'irc' : lev.jobs.has('nmr') ? 'nmr' : lev.jobs.has('opt') && lev.jobs.has('freq') ? 'optfreq'
      : lev.jobs.has('opt') ? 'opt' : lev.jobs.has('freq') ? 'freq' : (td && td.length) || blocks.tddft || blocks.cis ? 'td' : 'sp';
    J.preset = { level: lev.level, label: lev.label, patch: { jobType: jt }, opt: lev.jobs.has('opt') || lev.jobs.has('ts') };
    J.routeText = kw.length ? `! ${kw.join(' ')}` : '';
    // Toplam enerji: son "FINAL SINGLE POINT ENERGY" (dispersiyon ve korelasyon dahil)
    if (Number.isFinite(J.energies.final)) {
      const k = ['ccsd_t', 'ccsd', 'mp2'].find((q) => Number.isFinite(J.energies[q]));
      if (k) J.energies[k] = J.energies.final;
      else if (Number.isFinite(J.energies.disp)) J.energies.scf = J.energies.final;
      else J.energies.scf = Number.isFinite(J.energies.scf) ? J.energies.scf : J.energies.final;
    }

    // Frekanslar: öteleme/dönme (0.00) atılır
    if (freqRaw && freqRaw.length && J.geoms.length) {
      const nat = J.geoms[J.geoms.length - 1].atoms.length;
      const atoms = J.geoms[J.geoms.length - 1].atoms;
      const masses = massesFor(atoms.map((a) => a[0]), th && th.mass);
      let s = nskip;
      if (!Number.isInteger(s)) { s = 0; while (s < Math.min(6, freqRaw.length) && freqRaw[s] === 0) s++; }
      const idx = [];
      for (let q = s; q < freqRaw.length; q++) idx.push(q);
      const d = { freqs: [], sym: [], redMass: [], forceConst: [], ir: [], raman: [], depolP: [], depolU: [], modes: [] };
      for (const q of idx) {
        d.freqs.push(freqRaw[q]);
        d.sym.push('');
        const col = J._modeCols && J._modeCols[q];
        if (col && col.length === 3 * nat) {
          let nn = 0;
          for (let r = 0; r < col.length; r++) nn += col[r] * col[r];
          nn = Math.sqrt(nn) || 1;
          const md = [];
          let mu = 0;
          for (let a = 0; a < nat; a++) {
            const v = [col[3 * a] / nn, col[3 * a + 1] / nn, col[3 * a + 2] / nn];
            md.push(v);
            if (masses) mu += masses[a] * (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
          }
          d.modes.push(md);
          if (masses) { d.redMass.push(mu); d.forceConst.push(MDYN * freqRaw[q] * Math.abs(freqRaw[q]) * mu); }
        }
        if (ir && ir[q] != null) d.ir.push(ir[q]);
        if (raman && raman.act[q] != null) { d.raman.push(raman.act[q]); d.depolP.push(raman.depol[q]); }
      }
      J.freq = d;
      if (masses) J.thermo = { masses };
    }
    delete J._modeCols;
    // Termokimya: dış programın kendi değerleri (titreşim entropisi yarı-RRHO)
    if (th && Number.isFinite(th.zpe) && Number.isFinite(th.H)) {
      const T = th.T || 298.15;
      const S = Number.isFinite(th.TS) ? th.TS / T : null;
      const e0 = Number.isFinite(th.E0) ? th.E0 : J.lastE;
      const nat = J.geoms.length ? J.geoms[J.geoms.length - 1].atoms.length : 0;
      const parts = {};
      const p = (E, TSv) => ({ E: E ?? 0, S: Number.isFinite(TSv) ? TSv / T : 0 });
      parts.elec = p(0, th.TS_ele);
      parts.trans = p(th.Etr, th.TS_tra);
      parts.rot = p(th.Erot, th.TS_rot);
      parts.vib = p(Number.isFinite(th.Evib) ? th.Evib + th.zpe : th.zpe, th.TS_vib);
      J.thermoPreset = {
        T, P_atm: th.P || 1, sym_number: th.sym || 1, mult: J.mult, E0: e0, qrrho: true, qrrho_enthalpy: false, freq0: 100,
        freq_scale: 1, zpe_scale: 1, rotor: nat === 1 ? 'atom' : null, rot_const_ghz: J.rotConst || null,
        ZPE: th.zpe, E_0K: e0 + th.zpe, U: th.U, H: th.H, G: th.G, S, Cv: null, Cp: null,
        corr: { zpe: th.zpe, U: th.U - e0, H: th.H - e0, G: th.G - e0 }, parts,
        point_group: J.pointGroup || '', sym_number_auto: th.sym || null, source: 'external',
      };
    }
    // Uyarılmış durumlar: tekliler, ardından üçlüler (soğurma tablosu bu sırayla numaralar)
    if (td && td.length) {
      const sing = td.filter((s) => s.block === 'singlets');
      const trip = td.filter((s) => s.block === 'triplets');
      const order = sing.concat(trip);
      const E0 = Number.isFinite(J.energies.scf) ? J.energies.scf : J.lastE;
      const states = order.map((s, k) => {
        const n1 = k + 1;
        const abs = tdmRows && tdmRows.rows.find((r) => r.n === n1);
        const cd = cdRows && cdRows.rows.find((r) => r.n === n1);
        const spin = J.mult > 1 ? (s.s2 != null ? `S²=${s.s2.toFixed(2)}` : 'Doublet') : s.block === 'triplets' ? 'Triplet' : 'Singlet';
        return {
          n: n1, spin, sym: s.sym, E_eV: s.E_eV, nm: 1e7 / s.cm, f: abs && Number.isFinite(abs.f) ? abs.f : 0, s2: s.s2,
          transitions: s.transitions, E_total_Eh: Number.isFinite(E0) ? E0 + s.E_au : undefined,
          _tdm: abs && abs.mu, _R: cd && cd.R,
        };
      });
      // Enerji sırasına diz (tekli ve üçlüler karışık; numaralar yeniden verilir)
      states.sort((x, y) => x.E_eV - y.E_eV).forEach((s, k) => { s.n = k + 1; });
      J.excited = {
        states: states.map((s) => { const o = { ...s }; delete o._tdm; delete o._R; return o; }),
        tdm: states.filter((s) => s._tdm).map((s) => ({ n: s.n, mu: s._tdm })),
        R_length: states.filter((s) => Number.isFinite(s._R)).map((s) => ({ n: s.n, R: s._R })),
      };
    }
    if (J.opt && !J.opt.cycles.length) J.opt = null;
    if (J.opt && J.opt.converged && J.opt.cycles.length) {
      // Son değerlendirme ("FINAL ENERGY EVALUATION AT THE STATIONARY POINT") son döngüyle aynı geometridedir
      const last = J.opt.cycles[J.opt.cycles.length - 1];
      if (Number.isFinite(J.lastE)) last.Efinal = J.lastE;
    }
    if (!J.termination) warnings.push('Çıktı tamamlanmamış görünüyor (bitiş satırı yok); okunabilen kısım alındı');
    return J;
  }

  /** Soğurma/CD tabloları: ORCA 5 ("   1   43166.7   231.7   0.0052 …") ve 6 ("0-1A  ->  1-1A   5.35 eV …"). */
  function readSpecRows(lines, i, kind) {
    const rows = [];
    let j = i + 1;
    let seenData = false;
    for (; j < lines.length; j++) {
      const l = lines[j];
      if (/^\s*-{5,}\s*$/.test(l)) { if (seenData) break; continue; }
      if (/^\s*(State|Transition|\(cm-1\)|\(eV\)|Energy|\s*\(au)/.test(l) || /^\s*$/.test(l)) { if (seenData && /^\s*$/.test(l)) break; continue; }
      let m;
      if ((m = /^\s*(\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(.*)$/.exec(l))) {
        seenData = true;
        const t = m[4].trim().split(/\s+/);
        if (/spin|forbidden/.test(m[4])) { rows.push({ n: Number(m[1]), f: 0, R: 0 }); continue; }
        if (kind === 'abs') rows.push({ n: Number(m[1]), f: num(t[0]), mu: [num(t[2]), num(t[3]), num(t[4])] });
        else rows.push({ n: Number(m[1]), R: num(t[0]) });
        continue;
      }
      if ((m = /^\s*\d+-\S+\s*->\s*(\d+)-\S+\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(.*)$/.exec(l))) {
        seenData = true;
        const t = m[5].trim().split(/\s+/);
        if (kind === 'abs') rows.push({ n: Number(m[1]), f: num(t[0]), mu: [num(t[2]), num(t[3]), num(t[4])] });
        else rows.push({ n: Number(m[1]), R: num(t[0]) });
        continue;
      }
      if (seenData) break;
    }
    return { rows, end: j };
  }

  /** Dış programın kullandığı ortalama atom kütleleri (toplam kütleyle denetlenir); tutmazsa en bol izotop. */
  function massesFor(symbols, total) {
    const C = CHEM();
    const avg = C && C.ATOMIC_MASS ? symbols.map((s) => C.ATOMIC_MASS[s]) : null;
    if (avg && avg.every(Number.isFinite) && (!Number.isFinite(total) || Math.abs(avg.reduce((a, b) => a + b, 0) - total) < 0.02)) return avg;
    const T = M3D.Thermo || (typeof require === 'function' ? require('../thermo.js') : null);
    try { return T ? T.massesFor(symbols) : null; } catch (e) { return null; }
  }

  function parse(text) {
    const s = String(text || '').replace(/\r/g, '');
    if (!/\*\s+O\s+R\s+C\s+A\s+\*|ORCA TERMINATED|Program Version \d/.test(s)) throw new Error('Dosya diğer kuantum programı çıktısına benzemiyor');
    const lines = s.split('\n');
    const warnings = [];
    // Birden çok iş ($new_job): "COMPOUND JOB" ya da yeniden başlayan girdi yankısı ile bölünür
    const starts = [];
    lines.forEach((l, i) => { if (/^\s+\*{20,}\s*$/.test(l) && /JOB NUMBER\s+\d+/.test(lines[i + 1] || '')) starts.push(i); });
    const chunks = starts.length > 1 ? starts.map((st, k) => lines.slice(st, k + 1 < starts.length ? starts[k + 1] : lines.length)) : [lines];
    const jobs = chunks.map((ls) => parseJob(ls, warnings)).filter((j) => j.geoms.length || j.scf.length);
    if (!jobs.length) throw new Error('Çıktıda hesap bulunamadı');
    const normal = /\*{4}ORCA TERMINATED NORMALLY\*{4}/.test(s);
    const err = jobs.find((j) => j.termination === 'error');
    if (normal) for (const j of jobs) { if (!j.termination) j.termination = 'normal'; }
    const ws = normal ? warnings.filter((w) => !/tamamlanmamış/.test(w)) : warnings;
    return { jobs, normal: normal && !err, error: err ? { link: null, msg: err.errorMsg } : null, warnings: [...new Set(ws)] };
  }

  function toResult(parsed, opts = {}) {
    const r = GL().toResult(parsed, { ...opts, kind: 'external-out' });
    for (const st of r.result.steps) if (st.dipole_D) st.dipole_origin = 'center_of_mass';
    return r;
  }

  const api = { parse, toResult, levelFromKeywords };
  M3D.Orca = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
