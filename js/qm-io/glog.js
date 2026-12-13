/*
 * Harici kuantum programı çıktısı (.log/.out) okuma.
 *
 * parse(text) → { jobs: [job], normal, error, warnings }
 *   job: { route, routeText, title, charge, mult, geoms: [{kind, atoms}], scf: [{label, E}], energies, opt, scan,
 *          freq, thermo, orbitals, charges, spin, dipole, multipoles, polar, excited, nmr, solvent, forces,
 *          pointGroup, nbasis, nalpha, nbeta, s2, termination, archive }
 * toResult(parsed, {title}) → { job, result, events, files }  — MolView sonuç şemasına (result.json) çevirir;
 *   iyileştirme döngüleri ilerleme olayı olarak sentezlenir, yörünge ve son geometri xyz metni olarak verilir.
 *
 * Birimler: enerji Eh, uzunluk Å, kuvvet Eh/bohr, yer değiştirme bohr (dış programın yakınsama tablosu da
 * bu birimlerdedir). DOM kullanmaz; birim testleri doğrudan sınar.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const RM = () => M3D.RouteMap || (typeof require === 'function' ? require('./route-map.js') : null);

  const EL = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr '
    + 'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu '
    + 'Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr '
    + 'Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og').split(' ');
  const KCAL = 627.5094740631; // kcal/mol / Eh
  const EH_EV = 27.211386245988;
  const BOHR = 0.529177210903;

  /** Fortran D üslü sayıları da okur; okunamazsa NaN. */
  const num = (s) => {
    if (s == null) return NaN;
    const t = String(s).trim().replace(/[dD]/, 'e');
    if (!t || /^\*+$/.test(t)) return NaN;
    return Number(t);
  };
  const fin = (x) => (Number.isFinite(x) ? x : null);

  /** "Alpha  occ. eigenvalues --  -10.02022-10.02017 …": bitişik değerleri de ayırır. */
  const floats = (s) => (String(s).match(/-?\d+\.\d+(?:[eEdD][-+]?\d+)?/g) || []).map(num);

  function splitJobs(lines) {
    const starts = [];
    lines.forEach((l, i) => { if (/^ Entering Link 1 = /.test(l)) starts.push(i); });
    if (!starts.length) return [lines];
    const out = [];
    for (let k = 0; k < starts.length; k++) out.push(lines.slice(k === 0 ? 0 : starts[k], k + 1 < starts.length ? starts[k + 1] : lines.length));
    return out;
  }

  function readOrientation(lines, i) {
    // başlık satırı, ---, iki başlık satırı, --- ve sonra veri
    let j = i + 1;
    while (j < lines.length && !/^\s*-{20,}\s*$/.test(lines[j])) j++;
    j++;
    while (j < lines.length && !/^\s*-{20,}\s*$/.test(lines[j])) j++;
    j++;
    const atoms = [];
    for (; j < lines.length; j++) {
      const l = lines[j];
      if (/^\s*-{20,}\s*$/.test(l)) break;
      const t = l.trim().split(/\s+/);
      if (t.length < 5) break;
      const z = Number(t[1]);
      const xyz = t.slice(-3).map(Number);
      if (!Number.isFinite(z) || xyz.some((v) => !Number.isFinite(v))) break;
      if (z <= 0) continue; // sanal (X) ve hayalet (Bq) merkezler
      atoms.push([EL[z - 1] || 'X', xyz[0], xyz[1], xyz[2]]);
    }
    return { atoms, end: j };
  }

  /** Atom sıralı yük tablosu ("     1  C   -0.004504 [spin]") — "Sum of …" satırına kadar. */
  function readAtomTable(lines, i, cols = 1) {
    const vals = [];
    const spins = [];
    let j = i + 1;
    if (/^\s+\d+(\s+\d+)*\s*$/.test(lines[j] || '')) j++; // sütun başlığı
    for (; j < lines.length; j++) {
      const m = /^\s*(\d+)\s+([A-Z][a-z]?|X|Bq)\s+(-?\d+\.\d+)(?:\s+(-?\d+\.\d+))?/.exec(lines[j]);
      if (!m) break;
      vals.push(Number(m[3]));
      if (cols > 1 && m[4] != null) spins.push(Number(m[4]));
    }
    return { vals, spins, end: j };
  }

  function parseJob(lines, warnings) {
    const J = {
      route: null, routeText: '', title: '', charge: 0, mult: 1, geoms: [], scf: [], energies: {}, lastE: null,
      opt: null, scan: null, freq: null, thermo: null, orbitals: null, charges: {}, spin: null, dipole: null,
      multipoles: null, polar: null, excited: null, nmr: null, solvent: null, forces: null, pointGroup: '',
      nbasis: null, nalpha: null, nbeta: null, s2: null, termination: null, errorLink: null, archive: null,
      rotConst: null, version: '', cds_kcal: null,
    };
    const n = lines.length;
    const setE = (k, v) => { if (Number.isFinite(v)) { J.energies[k] = v; J.lastE = v; } };
    let freqBlocks = 0;
    for (let i = 0; i < n; i++) {
      const L = lines[i];

      // Anahtar kelime satırı: "-----" arasında, # ile başlar (70 sütunda kırılır, birleştirilerek okunur)
      if (!J.route && /^ #/.test(L) && /^\s*-{4,}\s*$/.test(lines[i - 1] || '')) {
        let txt = '';
        let j = i;
        for (; j < n && !/^\s*-{4,}\s*$/.test(lines[j]); j++) txt += lines[j].replace(/^ /, '');
        J.routeText = txt.trim();
        try { J.route = RM().parseRoute(J.routeText); } catch (e) { warnings.push(`Anahtar kelime satırı okunamadı: ${e.message}`); }
        // başlık: sonraki "----" çifti arasındaki satırlar
        let k = j + 1;
        while (k < n && !/^\s*-{4,}\s*$/.test(lines[k])) k++;
        const tl = [];
        for (k++; k < n && !/^\s*-{4,}\s*$/.test(lines[k]); k++) tl.push(lines[k].trim());
        if (tl.length && tl.length < 6) J.title = tl.join(' ');
        i = j;
        continue;
      }
      let m;
      if ((m = /^ Charge =\s*(-?\d+)\s+Multiplicity =\s*(\d+)/.exec(L)) && J.geoms.length === 0) {
        J.charge = Number(m[1]); J.mult = Number(m[2]);
        continue;
      }
      if ((m = /^\s+(Input|Standard|Z-Matrix) orientation:/.exec(L))) {
        const r = readOrientation(lines, i);
        if (r.atoms.length) J.geoms.push({ kind: m[1].toLowerCase(), atoms: r.atoms });
        i = r.end;
        continue;
      }
      if ((m = /^ SCF Done:\s+E\((\S+)\)\s+=\s+(\S+)/.exec(L))) {
        const E = num(m[2]);
        J.scf.push({ label: m[1], E, geom: J.geoms.length });
        setE('scf', E);
        continue;
      }
      if ((m = /EUMP2\s*=\s*(\S+)/.exec(L))) { setE('mp2', num(m[1])); continue; }
      if ((m = /EUMP3\s*=\s*(\S+)/.exec(L))) { setE('mp3', num(m[1])); continue; }
      if ((m = /UMP4\(SDTQ\)\s*=\s*(\S+)/.exec(L))) { setE('mp4', num(m[1])); continue; }
      if ((m = /^ Wavefunction amplitudes converged\. E\(Corr\)=\s*(\S+)/.exec(L))) {
        const meth = J.route && J.route.methodName ? J.route.methodName.toLowerCase() : '';
        setE(/qcisd/.test(meth) ? 'qcisd' : /ccd$/.test(meth) ? 'ccd' : 'ccsd', num(m[1]));
        continue;
      }
      if ((m = /^\s*CCSD\(T\)\s*=\s*(\S+)/.exec(L))) { setE('ccsd_t', num(m[1])); continue; }
      if ((m = /^\s*QCISD\(T\)\s*=\s*(\S+)/.exec(L))) { setE('qcisd_t', num(m[1])); continue; }
      if ((m = /Counterpoise corrected energy\s*=\s*(\S+)/.exec(L))) { J.energies.cp = num(m[1]); continue; }
      if ((m = /BSSE energy\s*=\s*(\S+)/.exec(L))) { J.energies.bsse = num(m[1]); continue; }
      if ((m = /ONIOM: extrapolated energy\s*=\s*(\S+)/.exec(L))) { setE('oniom', num(m[1])); continue; }
      if ((m = /^ SMD-CDS \(non-electrostatic\) energy\s+\(kcal\/mol\)\s*=\s*(\S+)/.exec(L))) { J.cds_kcal = num(m[1]); continue; }
      if ((m = /^ Solvent\s*:\s*([^,]+),\s*Eps=\s*(\S+)/.exec(L))) {
        J.solvent = Object.assign(J.solvent || {}, { name: m[1].trim(), eps: num(m[2]) });
        continue;
      }
      if ((m = /^ Model\s*:\s*(\S+)/.exec(L)) && J.solvent) { J.solvent.model = m[1].replace(/\.$/, ''); continue; }
      if ((m = /^ Full point group\s+(\S+)/.exec(L))) { J.pointGroup = m[1]; continue; }
      if ((m = /^ Rotational constants \(GHZ\):\s+(.*)$/.exec(L))) { J.rotConst = floats(m[1]); continue; }
      if ((m = /^\s+(\d+) basis functions,/.exec(L))) { J.nbasis = Number(m[1]); continue; }
      if ((m = /^\s+(\d+) alpha electrons\s+(\d+) beta electrons/.exec(L))) { J.nalpha = Number(m[1]); J.nbeta = Number(m[2]); continue; }
      if ((m = /^ <Sx>=.*<S\*\*2>=\s*(\S+)/.exec(L))) { J.s2 = Object.assign(J.s2 || {}, { value: num(m[1]) }); continue; }
      if ((m = /^ S\*\*2 before annihilation\s+(\S+),\s+after\s+(\S+)/.exec(L))) {
        J.s2 = Object.assign(J.s2 || {}, { value: num(m[1]), annihilated: num(m[2]) });
        continue;
      }
      if (/^\s+Item\s+Value\s+Threshold\s+Converged\?/.test(L)) {
        const row = { E: J.lastE, geom: J.geoms.length - 1, conv: {}, thr: {} };
        const map = { 'Maximum Force': 'gmax', 'RMS     Force': 'grms', 'Maximum Displacement': 'dmax', 'RMS     Displacement': 'drms' };
        let j = i + 1;
        for (; j < n && j <= i + 4; j++) {
          const r = /^ (Maximum Force|RMS {5}Force|Maximum Displacement|RMS {5}Displacement)\s+(\S+)\s+(\S+)\s+(YES|NO)/.exec(lines[j]);
          if (!r) break;
          const k = map[r[1]];
          row[k] = fin(num(r[2]));
          row.thr[k] = fin(num(r[3]));
          row.conv[k] = r[4] === 'YES';
        }
        if ((m = /Predicted change in Energy=\s*(\S+)/.exec(lines[j] || ''))) row.dEpred = fin(num(m[1]));
        J.opt = J.opt || { cycles: [], converged: false, status: null };
        J.opt.cycles.push(row);
        i = j - 1;
        continue;
      }
      if (/^ Optimization completed\./.test(L) || /-- Stationary point found\./.test(L)) {
        J.opt = J.opt || { cycles: [], converged: false, status: null };
        J.opt.converged = true;
        J.opt.status = 'converged';
        if (J.scan && J.scan.relaxed) J.scan.points.push({ E: J.lastE, geom: J.geoms.length - 1 });
        continue;
      }
      if (/^ Optimization stopped\./.test(L) || /-- Number of steps exceeded/.test(L)) {
        J.opt = J.opt || { cycles: [], converged: false, status: null };
        if (!(J.scan && J.scan.relaxed)) J.opt.converged = false;
        J.opt.status = 'stopped';
        continue;
      }
      if (/^ Summary of the potential surface scan:/.test(L)) {
        const head = (lines[i + 1] || '').trim().split(/\s+/);
        const pts = [];
        let j = i + 3;
        for (; j < n; j++) {
          if (/^\s*-{3,}/.test(lines[j])) break;
          const t = lines[j].trim().split(/\s+/).map(Number);
          if (t.length < 3 || t.some((v) => !Number.isFinite(v))) break;
          pts.push({ coords: t.slice(1, -1), E: t[t.length - 1] });
        }
        J.scan = J.scan || { relaxed: false, points: [] };
        J.scan.summary = { names: head.slice(1, -1), points: pts };
        i = j;
        continue;
      }
      if (/^ Summary of Optimized Potential Surface Scan/.test(L)) {
        const add = (m = /add\s+(-?[\d.]+)\s+to energies/.exec(L)) ? Number(m[1]) : 0;
        const es = [];
        const coords = {};
        let j = i + 1;
        for (; j < n; j++) {
          const l = lines[j];
          if ((m = /^\s+Eigenvalues --\s+(.*)$/.exec(l))) { for (const v of floats(m[1])) es.push(v + add); continue; }
          if ((m = /^\s+([A-Z]\d+|[A-Za-z]+\d*)\s+(-?\d+\.\d+(?:\s+-?\d+\.\d+)*)\s*$/.exec(l))) {
            (coords[m[1]] = coords[m[1]] || []).push(...floats(m[2]));
            continue;
          }
          if (/^\s+\d+(\s+\d+)*\s*$/.test(l)) continue;
          break;
        }
        J.scan = J.scan || { relaxed: true, points: [] };
        const names = Object.keys(coords);
        J.scan.summary = { names, points: es.map((E, k) => ({ coords: names.map((nm) => coords[nm][k]), E })) };
        i = j - 1;
        continue;
      }
      if (/^ Harmonic frequencies \(cm\*\*-1\)/.test(L)) {
        freqBlocks++;
        const r = readFreqBlock(lines, i);
        // Yüksek duyarlıklı (hpmodes) blok önce gelir; ikinci (normal) blok yalnız eksik alanları doldurur
        if (!J.freq) J.freq = r.data;
        else for (const k of Object.keys(r.data)) if (!J.freq[k] || !J.freq[k].length) J.freq[k] = r.data[k];
        i = r.end - 1;
        continue;
      }
      if (/^ - Thermochemistry -/.test(L)) {
        const r = readThermo(lines, i);
        J.thermo = r.data;
        i = r.end - 1;
        continue;
      }
      if (/^\s+Population analysis using the SCF densit/.test(L) || /^ Orbital symmetries:/.test(L)) {
        if (/Population analysis/.test(L)) J.orbitals = null;
        continue;
      }
      if ((m = /^\s+(Alpha|Beta)\s+(occ|virt)\. eigenvalues --\s*(.*)$/.exec(L))) {
        J.orbitals = J.orbitals || { alpha: { occ: [], virt: [] }, beta: { occ: [], virt: [] } };
        J.orbitals[m[1].toLowerCase()][m[2]].push(...floats(m[3]));
        continue;
      }
      if (/^ Mulliken (atomic )?charges( and spin densities)?:/.test(L) && !/heavy atoms/.test(L)) {
        const spin = /spin/.test(L);
        const r = readAtomTable(lines, i, spin ? 2 : 1);
        if (r.vals.length) J.charges.mulliken = r.vals;
        if (spin && r.spins.length) J.spin = r.spins;
        i = r.end - 1;
        continue;
      }
      if (/^ APT charges:/.test(L) || /^ ESP charges:/.test(L) || /^ Lowdin Atomic Charges:/.test(L)) {
        const key = /APT/.test(L) ? 'apt' : /ESP/.test(L) ? 'esp' : 'lowdin';
        const r = readAtomTable(lines, i);
        if (r.vals.length) J.charges[key] = r.vals;
        i = r.end - 1;
        continue;
      }
      if (/^ Hirshfeld charges, spin densities, dipoles, and CM5 charges/.test(L)) {
        const h = [];
        const c = [];
        let j = i + 2;
        for (; j < n; j++) {
          const t = /^\s*\d+\s+[A-Z][a-z]?\s+(.*)$/.exec(lines[j]);
          if (!t) break;
          const v = floats(t[1]);
          if (v.length < 6) break;
          h.push(v[0]); c.push(v[5]);
        }
        if (h.length) { J.charges.hirshfeld = h; J.charges.cm5 = c; }
        i = j - 1;
        continue;
      }
      if (/^ Summary of Natural Population Analysis:/.test(L)) {
        const v = [];
        let j = i + 1;
        while (j < n && !/^\s*-{10,}/.test(lines[j])) j++;
        for (j++; j < n; j++) {
          const t = /^\s*([A-Z][a-z]?)\s+(\d+)\s+(-?\d+\.\d+)/.exec(lines[j]);
          if (!t) break;
          v.push(Number(t[3]));
        }
        if (v.length) J.charges.npa = v;
        i = j - 1;
        continue;
      }
      if (/^ Dipole moment \(field-independent basis, Debye\):/.test(L)) {
        const t = /X=\s*(\S+)\s+Y=\s*(\S+)\s+Z=\s*(\S+)\s+Tot=\s*(\S+)/.exec(lines[i + 1] || '');
        if (t) J.dipole = [num(t[1]), num(t[2]), num(t[3])];
        continue;
      }
      if ((m = /^ (Quadrupole|Traceless Quadrupole|Octapole|Hexadecapole) moment \(field-independent basis, (Debye-Ang(?:\*\*\d)?)\):/.exec(L))) {
        const comp = {};
        let j = i + 1;
        for (; j < n; j++) {
          const ms = lines[j].match(/([XYZ]{2,4})=\s*(-?\d+\.\d+)/g);
          if (!ms) break;
          for (const s of ms) { const [k, v] = s.split('='); comp[k.toLowerCase()] = Number(v); }
        }
        J.multipoles = J.multipoles || {};
        J.multipoles[{ Quadrupole: 'quadrupole', 'Traceless Quadrupole': 'traceless', Octapole: 'octupole', Hexadecapole: 'hexadecapole' }[m[1]]] = comp;
        i = j - 1;
        continue;
      }
      if ((m = /^\s+Exact polarizability:\s+(.*)$/.exec(L))) {
        const v = (m[1].match(/-?\d+\.\d+/g) || []).map(Number);
        if (v.length === 6) { J.polar = J.polar || {}; J.polar.exact = v; }
        continue;
      }
      if (/^ Dipole polarizability, Alpha \(input orientation\)\./.test(L) || /^ First dipole hyperpolarizability, Beta \(input orientation\)\./.test(L)) {
        const isBeta = /Beta/.test(L);
        let j = i + 1;
        J.polar = J.polar || {};
        const blocks = [];
        let cur = null;
        for (; j < n; j++) {
          const l = lines[j];
          if (/^ -{20,}/.test(l) || /orientation\)\./.test(l) && j > i + 1) break;
          if ((m = /^ (Alpha|Beta)\((-?w|0);([^)]*)\)(?::|\s+w=\s*(\S+))/.exec(l))) {
            cur = { label: `${m[1]}(${m[2]};${m[3]})`, w: m[4] != null ? num(m[4]) : 0, comp: {} };
            blocks.push(cur);
            continue;
          }
          const t = /^\s+(iso|aniso|xx|yx|yy|zx|zy|zz|[xyz]{3}|x|y|z|\|\||_\|_\(z\)|\|\| \(z\))\s+(\S+)/.exec(l);
          if (t && cur) cur.comp[t[1]] = num(t[2]);
        }
        if (isBeta) J.polar.beta = blocks; else J.polar.alpha = blocks;
        i = j - 1;
        continue;
      }
      if (/^ Excitation energies and oscillator strengths:/.test(L)) {
        J.excited = J.excited || { states: [] };
        continue;
      }
      if ((m = /^ Excited State\s+(\d+):\s+(\S+?)-(\S+)\s+(-?\d+\.\d+) eV\s+(-?\d+\.\d+) nm\s+f=\s*(-?\d+\.\d+)(?:\s+<S\*\*2>=\s*(-?\d+\.\d+))?/.exec(L))) {
        J.excited = J.excited || { states: [] };
        const st = { n: Number(m[1]), spin: m[2], sym: m[3] === '?Sym' ? '' : m[3], E_eV: Number(m[4]), nm: Number(m[5]), f: Number(m[6]), s2: m[7] != null ? Number(m[7]) : null, transitions: [] };
        let j = i + 1;
        for (; j < n; j++) {
          const t = /^\s+(\d+)([AB]?)\s*(->|<-)\s*(\d+)([AB]?)\s+(-?\d+\.\d+)/.exec(lines[j]);
          if (!t) break;
          st.transitions.push({ from: Number(t[1]) - 1, to: Number(t[4]) - 1, spin: t[2] ? t[2].toLowerCase() : null, coef: Number(t[6]), back: t[3] === '<-' });
        }
        for (let k = j; k < Math.min(n, j + 4); k++) {
          const t = /Total Energy, E\((?:TD-HF\/TD-DFT|CIS|TD-HF|TD-DFT)\)\s*=\s*(\S+)/.exec(lines[k]);
          if (t) { st.E_total_Eh = num(t[1]); break; }
        }
        // Aynı numaralı durum yeniden yazılırsa (iyileştirme döngüleri) sonuncusu geçerli
        const at = J.excited.states.findIndex((s) => s.n === st.n);
        if (at >= 0 && st.n === 1) J.excited.states = [];
        J.excited.states = J.excited.states.filter((s) => s.n !== st.n);
        J.excited.states.push(st);
        i = j - 1;
        continue;
      }
      if (/Rotatory Strengths \(R\) in cgs/.test(L)) {
        const vel = /velocity/.test(lines[i + 1] || '');
        const len = /R\(length\)/.test(lines[i + 1] || '');
        if (!vel && !len) continue;
        const rs = [];
        let j = i + 2;
        for (; j < n; j++) {
          const t = lines[j].trim().split(/\s+/).map(Number);
          if (t.length < 5 || !Number.isInteger(t[0]) || t.some((v) => !Number.isFinite(v))) break;
          rs.push({ n: t[0], R: t[4] });
        }
        J.excited = J.excited || { states: [] };
        J.excited[vel ? 'R_velocity' : 'R_length'] = rs;
        i = j - 1;
        continue;
      }
      if (/^ Ground to excited state transition electric dipole moments \(Au\):/.test(L)) {
        const td = [];
        let j = i + 2;
        for (; j < n; j++) {
          const t = lines[j].trim().split(/\s+/).map(Number);
          if (t.length < 6 || !Number.isInteger(t[0]) || t.some((v) => !Number.isFinite(v))) break;
          td.push({ n: t[0], mu: [t[1], t[2], t[3]] });
        }
        J.excited = J.excited || { states: [] };
        J.excited.tdm = td;
        i = j - 1;
        continue;
      }
      if (/^ (SCF )?GIAO Magnetic shielding tensor \(ppm\):/.test(L) || /^ (SCF )?CSGT Magnetic shielding tensor/.test(L) || /^ (SCF )?IGAIM Magnetic shielding tensor/.test(L)) {
        const method = /CSGT/.test(L) ? 'CSGT' : /IGAIM/.test(L) ? 'IGAIM' : 'GIAO';
        const at = [];
        let j = i + 1;
        for (; j < n; j++) {
          const h = /^\s+(\d+)\s+([A-Z][a-z]?)\s+Isotropic =\s*(\S+)\s+Anisotropy =\s*(\S+)/.exec(lines[j]);
          if (!h) break;
          const row = { atom: Number(h[1]) - 1, el: h[2], iso: num(h[3]), aniso: num(h[4]), tensor: null, eig: null };
          const g = (s) => { const o = {}; for (const mm of s.matchAll(/([XYZ]{2})=\s*(\S+)/g)) o[mm[1]] = num(mm[2]); return o; };
          const a = g(lines[j + 1] || '');
          const b = g(lines[j + 2] || '');
          const c = g(lines[j + 3] || '');
          const t = { ...a, ...b, ...c };
          if (Object.keys(t).length === 9) {
            // Satır XX YX ZX: σ_xx, σ_yx, σ_zx … tensör [i][j] = σ_ij
            row.tensor = [[t.XX, t.XY, t.XZ], [t.YX, t.YY, t.YZ], [t.ZX, t.ZY, t.ZZ]];
          }
          const e = /Eigenvalues:\s+(.*)$/.exec(lines[j + 4] || '');
          if (e) row.eig = floats(e[1]);
          at.push(row);
          j += e ? 4 : 3;
        }
        if (at.length) J.nmr = { method, shielding: at };
        i = j - 1;
        continue;
      }
      if (/Forces \(Hartrees\/Bohr\)/.test(L)) {
        const f = [];
        let j = i + 3;
        for (; j < n; j++) {
          const t = lines[j].trim().split(/\s+/).map(Number);
          if (t.length !== 5 || t.some((v) => !Number.isFinite(v))) break;
          f.push([t[2], t[3], t[4]]);
        }
        if (f.length) J.forces = f;
        i = j - 1;
        continue;
      }
      if (/^ Normal termination of /.test(L)) { J.termination = 'normal'; continue; }
      if (/^ Error termination/.test(L)) {
        J.termination = 'error';
        const t = /l(\d+)\.exe/.exec(L);
        J.errorLink = t ? Number(t[1]) : null;
        // Hatadan önceki anlamlı satırlar (ileti)
        const msg = [];
        for (let k = i - 1; k >= Math.max(0, i - 12) && msg.length < 3; k--) {
          const l = lines[k].trim();
          if (!l || /^(Leave Link|Error termination|\(Enter|Job cpu time|Elapsed time|File lengths)/.test(l)) continue;
          msg.unshift(l);
        }
        J.errorMsg = msg.join(' ');
        continue;
      }
      if (/^ 1[\\|]1[\\|]/.test(L)) {
        let txt = '';
        let j = i;
        for (; j < n; j++) {
          txt += lines[j].replace(/^ /, '');
          if (/@\s*$/.test(lines[j])) break;
        }
        J.archive = parseArchive(txt);
        i = j;
        continue;
      }
    }
    if (J.freq) J.freq.blocks = freqBlocks;
    return J;
  }

  function readFreqBlock(lines, i0) {
    const n = lines.length;
    const d = { freqs: [], sym: [], redMass: [], forceConst: [], ir: [], raman: [], depolP: [], depolU: [], modes: [] };
    let j = i0;
    // Başlık sonu: "and normal coordinates:"
    while (j < n && !/and normal coordinates:/.test(lines[j])) j++;
    j++;
    let hp = false;
    let symLine = null;
    let groupStart = 0; // bu grubun ilk mod dizini
    for (; j < n; j++) {
      const l = lines[j];
      if (j > i0 + 1 && /^ Harmonic frequencies/.test(l)) break;
      if (/^\s*-{5,}/.test(l) || /^ - Thermochemistry -/.test(l) || /^\s*$/.test(l) && /^\s*$/.test(lines[j + 1] || '')) break;
      let m;
      if ((m = /^\s+Frequencies -{2,3}\s+(.*)$/.exec(l))) {
        hp = /Frequencies ---/.test(l);
        const v = floats(m[1]);
        groupStart = d.freqs.length;
        d.freqs.push(...v);
        if (symLine) {
          const s = symLine.trim().split(/\s+/);
          for (let k = 0; k < v.length; k++) d.sym[groupStart + k] = s.length === v.length ? s[k].replace(/^\?A$/, '') : '';
        }
        for (let k = 0; k < v.length; k++) d.modes.push([]);
        symLine = null;
        continue;
      }
      if ((m = /^\s+(Red\. masses|Reduced masses|Frc consts|Force constants|IR Inten|IR Intensities|Raman Activ|Raman Activities|Depolar \(P\)|Depolar \(U\)|Raman1 Fr= \S+--|Raman2 Fr= \S+--)\s*-*\s+(.*)$/.exec(l))) {
        const key = { 'Red. masses': 'redMass', 'Reduced masses': 'redMass', 'Frc consts': 'forceConst', 'Force constants': 'forceConst', 'IR Inten': 'ir', 'IR Intensities': 'ir', 'Raman Activ': 'raman', 'Raman Activities': 'raman', 'Depolar (P)': 'depolP', 'Depolar (U)': 'depolU' }[m[1]];
        if (key) d[key].push(...floats(m[2]));
        continue;
      }
      if (/^\s+Coord Atom Element:/.test(l) || /^\s+Atom\s+AN\s+X\s+Y\s+Z/.test(l)) continue;
      // Kip satırları
      if (hp && (m = /^\s+(\d)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(l))) {
        const c = Number(m[1]) - 1;
        const a = Number(m[2]) - 1;
        const v = floats(m[4]);
        for (let k = 0; k < v.length; k++) {
          const md = d.modes[groupStart + k];
          if (!md) continue;
          md[a] = md[a] || [0, 0, 0];
          md[a][c] = v[k];
        }
        continue;
      }
      if (!hp && (m = /^\s+(\d+)\s+(\d+)\s+(-?\d+\.\d+.*)$/.exec(l))) {
        const a = Number(m[1]) - 1;
        const v = floats(m[3]);
        for (let k = 0; 3 * k + 2 < v.length; k++) {
          const md = d.modes[groupStart + k];
          if (md) md[a] = [v[3 * k], v[3 * k + 1], v[3 * k + 2]];
        }
        continue;
      }
      if (/^\s+\d+(\s+\d+)*\s*$/.test(l)) { symLine = null; continue; }
      if (/^\s+[A-Za-z?'"]+[\w'"?]*(\s+[A-Za-z?'"]+[\w'"?]*)*\s*$/.test(l)) { symLine = l; continue; }
    }
    return { data: d, end: j };
  }

  function readThermo(lines, i0) {
    const n = lines.length;
    const d = { masses: [], vibTemps: [] };
    let j = i0 + 1;
    let m;
    for (; j < n; j++) {
      const l = lines[j];
      if ((m = /^ Temperature\s+(\S+) Kelvin\.\s+Pressure\s+(\S+) Atm\./.exec(l))) { d.T = num(m[1]); d.P = num(m[2]); continue; }
      if ((m = /^ Atom\s+\d+ has atomic number\s+(\d+) and mass\s+(\S+)/.exec(l))) { d.masses.push(num(m[2])); continue; }
      if ((m = /^ Molecular mass:\s+(\S+) amu\./.exec(l))) { d.molMass = num(m[1]); continue; }
      if ((m = /^ Rotational symmetry number\s+(\d+)/.exec(l))) { d.symNumber = Number(m[1]); continue; }
      if (/^ This molecule is (a|an)\s+(.*)\.$/.test(l)) { d.rotor = l.replace(/^ This molecule is (a|an)\s+/, '').replace(/\.$/, ''); continue; }
      if ((m = /^ Rotational constants \(GHZ\):\s+(.*)$/.exec(l))) { d.rotConst = floats(m[1]); continue; }
      if ((m = /^ Rotational constant \(GHZ\):\s+(.*)$/.exec(l))) { d.rotConst = floats(m[1]); continue; }
      if ((m = /^ Zero-point correction=\s+(\S+)/.exec(l))) { d.zpe = num(m[1]); continue; }
      if ((m = /^ Thermal correction to Energy=\s+(\S+)/.exec(l))) { d.corrU = num(m[1]); continue; }
      if ((m = /^ Thermal correction to Enthalpy=\s+(\S+)/.exec(l))) { d.corrH = num(m[1]); continue; }
      if ((m = /^ Thermal correction to Gibbs Free Energy=\s+(\S+)/.exec(l))) { d.corrG = num(m[1]); continue; }
      if ((m = /^ Sum of electronic and zero-point Energies=\s+(\S+)/.exec(l))) { d.E_0K = num(m[1]); continue; }
      if ((m = /^ Sum of electronic and thermal Energies=\s+(\S+)/.exec(l))) { d.U = num(m[1]); continue; }
      if ((m = /^ Sum of electronic and thermal Enthalpies=\s+(\S+)/.exec(l))) { d.H = num(m[1]); continue; }
      if ((m = /^ Sum of electronic and thermal Free Energies=\s+(\S+)/.exec(l))) { d.G = num(m[1]); continue; }
      if ((m = /^ (Total|Electronic|Translational|Rotational|Vibrational)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s*$/.exec(l))) {
        d.table = d.table || {};
        d.table[m[1].toLowerCase()] = { E_kcal: Number(m[2]), Cv_cal: Number(m[3]), S_cal: Number(m[4]) };
        continue;
      }
      if (/^\s+Q\s+Log10\(Q\)/.test(l) || /^ Vibration\s+\d+/.test(l)) continue;
      if (/Leave Link/.test(l) || /^ Harmonic frequencies/.test(l) || /^ -{20,}/.test(l) && d.table && d.table.vibrational) break;
    }
    return { data: d, end: j };
  }

  /** Arşiv bloğu: "1\1\GINC-…\SP\RB3LYP\STO-3G\…\\#P …\\başlık\\0,1\O\H,1,0.99…\\Version=…\HF=-74.96\…\\@" */
  function parseArchive(txt) {
    const parts = txt.replace(/\|/g, '\\').split('\\\\');
    if (parts.length < 5) return null;
    const head = parts[0].split('\\');
    const out = { jobType: head[3] || '', method: head[4] || '', basis: head[5] || '', formula: head[6] || '', route: parts[1] || '', title: parts[2] || '', props: {} };
    for (const kv of (parts[4] || '').split('\\')) {
      const k = kv.indexOf('=');
      if (k > 0) out.props[kv.slice(0, k)] = kv.slice(k + 1);
    }
    return out;
  }

  /**
   * Çıktı dosyasını okur. Birden çok iş (Link1) ayrı iş olarak döner.
   * @returns {{jobs: object[], normal: boolean, error: object|null, warnings: string[]}}
   */
  function parse(text) {
    const s = String(text || '').replace(/\r/g, '');
    if (!/Entering Link 1|SCF Done|Standard orientation|Input orientation/.test(s)) throw new Error('Dosya bir harici kuantum programı çıktısına benzemiyor');
    const lines = s.split('\n');
    const warnings = [];
    const jobs = splitJobs(lines).map((ls) => parseJob(ls, warnings)).filter((j) => j.route || j.geoms.length || j.scf.length);
    if (!jobs.length) throw new Error('Çıktıda hesap bulunamadı');
    // Sonraki işler önceki işin yük ve çokluğunu devralır (Geom=AllCheck)
    for (let k = 1; k < jobs.length; k++) {
      if (!lines.length) break;
      if (jobs[k].charge === 0 && jobs[k].mult === 1 && !jobs[k].geoms.length) { jobs[k].charge = jobs[k - 1].charge; jobs[k].mult = jobs[k - 1].mult; }
    }
    const last = jobs[jobs.length - 1];
    const normal = jobs.every((j) => j.termination === 'normal');
    const error = jobs.find((j) => j.termination === 'error') || null;
    if (!last.termination) warnings.push('Çıktı tamamlanmamış görünüyor (bitiş satırı yok); okunabilen kısım alındı');
    return { jobs, normal, error: error ? { link: error.errorLink, msg: error.errorMsg || '' } : null, warnings };
  }

  // ---- MolView sonuç şemasına çevirme ----

  /** Dış programın yöntem etiketi (RB3LYP, UHF, ROMP2…) → bizim düzey nesnemiz. */
  function levelOf(J) {
    if (J.preset && J.preset.level) return { level: { ...J.preset.level }, model: { patch: J.preset.patch || {} } };
    const rm = RM();
    let model = { patch: {} };
    try { if (J.route) model = rm.routeToModel(J.route); } catch (e) { /* yoksay */ }
    const p = model.patch || {};
    const lv = { method: p.method || 'external', basis: p.basis || '', disp: p.disp || 'none', ref: p.ref || 'auto' };
    if (p.xc) lv.xc = p.xc;
    if (p.semi) lv.semi = p.semi;
    const scfLabel = J.scf.length ? J.scf[J.scf.length - 1].label : '';
    const mref = /^(RO|R|U)/.exec(scfLabel);
    if (mref && lv.ref === 'auto') lv.ref = mref[1].toLowerCase();
    return { level: lv, model };
  }

  function methodLabel(J, lv) {
    if (J.preset && J.preset.label) return J.preset.label;
    const meth = J.route && J.route.methodName ? J.route.methodName : '';
    const corr = /^(CCSD\(T\)|QCISD\(T\)|EOM-?CCSD|CCSD|QCISD|CCD|MP4\w*|MP3|MP2|CIS)/i.exec(meth);
    let m = corr ? corr[1].toUpperCase() : '';
    if (!m) {
      const lab = J.scf.length ? J.scf[J.scf.length - 1].label.replace(/^(RO|R|U)/, '') : '';
      m = lab || (lv.xc ? lv.xc.toUpperCase() : lv.method.toUpperCase());
    }
    const basis = (J.route && J.route.basis) || lv.basis || '';
    return basis ? `${m}/${basis.toUpperCase()}` : m;
  }

  function totalEnergy(J) {
    const e = J.energies;
    for (const k of ['oniom', 'ccsd_t', 'qcisd_t', 'ccsd', 'qcisd', 'ccd', 'mp4', 'mp3', 'mp2']) if (Number.isFinite(e[k])) return { E: e[k], kind: k };
    return { E: Number.isFinite(e.scf) ? e.scf : null, kind: 'scf' };
  }

  function orbitalsOut(J) {
    const o = J.orbitals;
    if (!o || !o.alpha.occ.length) return null;
    const set = (b) => {
      const eps = b.occ.concat(b.virt);
      const occ = b.occ.map(() => 1).concat(b.virt.map(() => 0));
      const homo = b.occ.length - 1;
      const lumo = b.virt.length ? b.occ.length : -1;
      return { eps_Eh: eps, occ, homo, lumo, homo_eV: eps[homo] * EH_EV, lumo_eV: lumo >= 0 ? eps[lumo] * EH_EV : null };
    };
    if (o.beta.occ.length || o.beta.virt.length) {
      const a = set(o.alpha);
      const b = set(o.beta);
      const homo = Math.max(a.homo_eV, b.homo_eV);
      const lumos = [a.lumo_eV, b.lumo_eV].filter((x) => x != null);
      const lumo = lumos.length ? Math.min(...lumos) : null;
      return { spin: 'unrestricted', alpha: a, beta: b, homo_eV: homo, lumo_eV: lumo, gap_eV: lumo != null ? lumo - homo : null };
    }
    const a = set(o.alpha);
    a.occ = a.occ.map((x) => 2 * x);
    return { spin: 'restricted', ...a, gap_eV: a.lumo_eV != null ? a.lumo_eV - a.homo_eV : null };
  }

  /** Kartezyen çok kutuplar (Debye·Å^n) → bizim şema (çekirdek yükü merkezli; standart yönelimin başlangıcı). */
  function multipolesOut(J) {
    const mp = J.multipoles;
    if (!mp && !J.dipole) return null;
    const out = { origin: 'nuclear_charge_center' };
    if (J.dipole) out.dipole = { D: J.dipole.slice(), total_D: Math.hypot(...J.dipole) };
    if (mp && mp.quadrupole) {
      const q = mp.quadrupole;
      const c = { xx: q.xx, xy: q.xy, xz: q.xz, yy: q.yy, yz: q.yz, zz: q.zz };
      const tr = (q.xx + q.yy + q.zz) / 3;
      // Buckingham izsiz biçimi: 3/2·(Q − tr/3·I)
      const t = { xx: 1.5 * (q.xx - tr), xy: 1.5 * q.xy, xz: 1.5 * q.xz, yy: 1.5 * (q.yy - tr), yz: 1.5 * q.yz, zz: 1.5 * (q.zz - tr) };
      const ev = sym3Eig([[t.xx, t.xy, t.xz], [t.xy, t.yy, t.yz], [t.xz, t.yz, t.zz]]);
      out.quadrupole = { cartesian: c, traceless: t, principal: ev };
    }
    const tensorKeys = (comp, len) => {
      const o = {};
      for (const [k, v] of Object.entries(comp || {})) if (k.length === len) o[k.split('').sort().join('')] = v;
      return o;
    };
    if (mp && mp.octupole) out.octupole = { cartesian: tensorKeys(mp.octupole, 3) };
    if (mp && mp.hexadecapole) out.hexadecapole = { cartesian: tensorKeys(mp.hexadecapole, 4) };
    return out;
  }

  /** 3×3 simetrik matrisin özdeğerleri (artan). */
  function sym3Eig(a) {
    const m = a.map((r) => r.slice());
    for (let sweep = 0; sweep < 50; sweep++) {
      let off = 0;
      for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) off += m[p][q] * m[p][q];
      if (off < 1e-24) break;
      for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) {
        if (Math.abs(m[p][q]) < 1e-300) continue;
        const th = (m[q][q] - m[p][p]) / (2 * m[p][q]);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < 3; k++) { const kp = m[k][p]; const kq = m[k][q]; m[k][p] = c * kp - s * kq; m[k][q] = s * kp + c * kq; }
        for (let k = 0; k < 3; k++) { const pk = m[p][k]; const qk = m[q][k]; m[p][k] = c * pk - s * qk; m[q][k] = s * pk + c * qk; }
      }
    }
    return [m[0][0], m[1][1], m[2][2]].sort((x, y) => x - y);
  }

  const ALPHA_ANG3 = BOHR ** 3;
  const BETA_ESU30 = 8.6392e-3; // 1 au β = 8.6392×10⁻³³ esu = 8.6392×10⁻³ ×10⁻³⁰ esu

  function alphaSummary(t) {
    const a = [[t[0][0], (t[0][1] + t[1][0]) / 2, (t[0][2] + t[2][0]) / 2], [0, t[1][1], (t[1][2] + t[2][1]) / 2], [0, 0, t[2][2]]];
    a[1][0] = a[0][1]; a[2][0] = a[0][2]; a[2][1] = a[1][2];
    const iso = (a[0][0] + a[1][1] + a[2][2]) / 3;
    const [xx, yy, zz, xy, xz, yz] = [a[0][0], a[1][1], a[2][2], a[0][1], a[0][2], a[1][2]];
    const aniso = Math.sqrt(0.5 * ((xx - yy) ** 2 + (yy - zz) ** 2 + (zz - xx) ** 2 + 6 * (xy * xy + xz * xz + yz * yz)));
    return { tensor_au: a, iso_au: iso, aniso_au: aniso, principal_au: sym3Eig(a), iso_ang3: iso * ALPHA_ANG3, aniso_ang3: aniso * ALPHA_ANG3 };
  }

  function polarOut(J) {
    const p = J.polar;
    if (!p) return null;
    const out = { method: {}, frame: 'standard' };
    const fromComp = (c) => [[c.xx, c.yx, c.zx], [c.yx, c.yy, c.zy], [c.zx, c.zy, c.zz]];
    const statA = (p.alpha || []).find((b) => b.w === 0 && Number.isFinite(b.comp.xx));
    if (statA) { out.alpha = alphaSummary(fromComp(statA.comp)); out.frame = 'input'; } else if (p.exact) {
      const [xx, yx, yy, zx, zy, zz] = p.exact;
      out.alpha = alphaSummary([[xx, yx, zx], [yx, yy, zy], [zx, zy, zz]]);
    }
    if (out.alpha) out.method.alpha = 'analytic';
    const dyn = (p.alpha || []).filter((b) => b.w > 0 && Number.isFinite(b.comp.xx));
    if (dyn.length) out.alpha_dynamic = dyn.map((b) => ({ wavelength_nm: 45.56335252767 / b.w, omega_Eh: b.w, ...alphaSummary(fromComp(b.comp)) }));
    const statB = (p.beta || []).find((b) => b.w === 0 && Number.isFinite(b.comp.xxx));
    if (statB) {
      const c = statB.comp;
      const sorted = {};
      for (const [k, v] of Object.entries(c)) if (/^[xyz]{3}$/.test(k)) sorted[k.split('').sort().join('')] = v;
      const g = (i, j, k) => sorted[[i, j, k].map((q) => 'xyz'[q]).sort().join('')];
      const b = [];
      for (let i = 0; i < 3; i++) { b.push([]); for (let j = 0; j < 3; j++) { b[i].push([]); for (let k = 0; k < 3; k++) b[i][j].push(g(i, j, k)); } }
      const vec = [0, 1, 2].map((i) => b[i][0][0] + b[i][1][1] + b[i][2][2]);
      const tot = Math.hypot(...vec);
      out.beta = { tensor_au: b, vector_au: vec, total_au: tot, total_esu30: tot * BETA_ESU30 };
      if (Number.isFinite(c['||'])) { out.beta.parallel_au = c['||']; out.beta.parallel_esu30 = c['||'] * BETA_ESU30; }
      out.method.beta = 'analytic';
      out.frame = 'input';
    }
    return out.alpha || out.beta ? out : null;
  }

  function freqOut(J) {
    const f = J.freq;
    if (!f || !f.freqs.length) return null;
    const nat = J.geoms.length ? J.geoms[J.geoms.length - 1].atoms.length : 0;
    const okLen = (a) => (a && a.length === f.freqs.length ? a : null);
    const modes = f.modes.length === f.freqs.length && f.modes.every((m) => m.length === nat && m.every(Boolean)) ? f.modes : null;
    const out = {
      freqs_cm: f.freqs.slice(),
      ir_kmmol: okLen(f.ir),
      raman_activity: okLen(f.raman),
      raman_depol: okLen(f.depolP),
      reduced_mass_amu: okLen(f.redMass),
      force_const_mdyn: okLen(f.forceConst),
      mode_symmetry: f.sym.length === f.freqs.length && f.sym.some(Boolean) ? f.sym.slice() : null,
      imaginary: f.freqs.filter((x) => x < 0).length,
      hessian: 'external',
    };
    if (modes) out.modes = modes;
    for (const k of Object.keys(out)) if (out[k] == null) delete out[k];
    return out;
  }

  function thermoOut(J, E0, nat) {
    if (J.thermoPreset) return J.thermoPreset;
    const t = J.thermo;
    if (!t || !Number.isFinite(t.zpe)) return null;
    const e0 = Number.isFinite(t.U) && Number.isFinite(t.corrU) ? t.U - t.corrU : E0;
    const R_EH = 1.987204259e-3 / KCAL; // Eh/K
    const S = t.table && t.table.total ? t.table.total.S_cal / (KCAL * 1000) : Number.isFinite(t.H) && Number.isFinite(t.G) ? (t.H - t.G) / t.T : null;
    const Cv = t.table && t.table.total ? t.table.total.Cv_cal / (KCAL * 1000) : null;
    const parts = {};
    if (t.table) {
      for (const [k, name] of [['electronic', 'elec'], ['translational', 'trans'], ['rotational', 'rot'], ['vibrational', 'vib']]) {
        const r = t.table[k];
        if (!r) continue;
        parts[name] = { E: r.E_kcal / KCAL, S: r.S_cal / (KCAL * 1000), Cv: r.Cv_cal / (KCAL * 1000) };
      }
    }
    const rotor = /linear/.test(t.rotor || '') && !/non/.test(t.rotor || '') ? 'linear' : nat === 1 ? 'atom' : 'nonlinear';
    return {
      T: t.T, P_atm: t.P, sym_number: t.symNumber || 1, mult: J.mult, E0: e0, qrrho: false, qrrho_enthalpy: false,
      freq_scale: 1, zpe_scale: 1, rotor, rot_const_ghz: t.rotConst || J.rotConst || null,
      ZPE: t.zpe, E_0K: t.E_0K, U: t.U, H: t.H, G: t.G, S, Cv, Cp: Cv != null ? Cv + R_EH : null,
      corr: { zpe: t.zpe, U: t.corrU, H: t.corrH, G: t.corrG }, parts,
      point_group: J.pointGroup || '', sym_number_auto: t.symNumber || null, source: 'external',
    };
  }

  function excitedOut(J) {
    const x = J.excited;
    if (!x || !x.states.length) return null;
    const states = x.states.map((s) => {
      const o = { n: s.n, E_eV: s.E_eV, nm: s.nm, f: s.f, spin: s.spin.toLowerCase(), sym: s.sym || '', s2: s.s2 };
      if (Number.isFinite(s.E_total_Eh)) o.E_total_Eh = s.E_total_Eh;
      o.transitions = s.transitions;
      const rl = (x.R_length || []).find((r) => r.n === s.n);
      const rv = (x.R_velocity || []).find((r) => r.n === s.n);
      if (rl) o.R_length = rl.R;
      if (rv) o.R_velocity = rv.R;
      const td = (x.tdm || []).find((r) => r.n === s.n);
      if (td) o.tdm_au = td.mu;
      return o;
    });
    return { method: 'external', states };
  }

  const xyzText = (atoms, comment = '') => `${atoms.length}\n${String(comment).replace(/\n/g, ' ')}\n${atoms.map((a) => `${a[0]} ${a[1].toFixed(8)} ${a[2].toFixed(8)} ${a[3].toFixed(8)}`).join('\n')}\n`;

  /** İş türü: anahtar kelimelerden; yoksa içerikten. */
  function jobTypeOf(J, model) {
    const names = new Set(((J.route && J.route.keywords) || []).map((k) => k.name));
    if (names.has('scan') || (J.scan && J.scan.summary)) return 'scan';
    if (names.has('irc')) return 'irc';
    if (names.has('nmr')) return 'nmr';
    if (names.has('td') || names.has('tda') || names.has('cis') || (J.excited && J.excited.states.length && !J.opt)) return 'td';
    const jt = model && model.patch ? model.patch.jobType : '';
    if (jt === 'optfreq') return J.freq ? 'freq' : 'opt';
    if (jt) return jt;
    if (J.freq) return 'freq';
    if (J.opt) return 'opt';
    return 'sp';
  }

  /**
   * Okunan çıktıyı MolView kaydına çevirir.
   * @returns {{job: object, result: object, events: object[], files: Object<string,string>, notes: string[]}}
   */
  function toResult(parsed, opts = {}) {
    const steps = [];
    const events = [];
    const files = {};
    const notes = parsed.warnings.slice();
    let firstAtoms = null;
    let charge = 0;
    let mult = 1;
    let title = opts.title || '';
    parsed.jobs.forEach((J, ji) => {
      if (!J.geoms.length) { notes.push(`${ji + 1}. işte geometri yok; atlandı`); return; }
      const std = J.geoms.filter((g) => g.kind === 'standard');
      const inp = J.geoms.filter((g) => g.kind !== 'standard');
      const finalGeom = (std.length ? std : inp)[(std.length ? std : inp).length - 1];
      const atoms = finalGeom.atoms.map((a) => a.slice());
      if (!firstAtoms) { firstAtoms = (inp[0] || J.geoms[0]).atoms; charge = J.charge; mult = J.mult; title = title || J.title; }
      const { level, model } = levelOf(J);
      const type = jobTypeOf(J, model);
      const te = totalEnergy(J);
      const st = { type, ok: J.termination !== 'error', imported: true, level, method_label: methodLabel(J, level), atoms, natoms: atoms.length, charge: J.charge, mult: J.mult };
      if (Number.isFinite(te.E)) {
        st.energy = { total_Eh: te.E, scf_Eh: Number.isFinite(J.energies.scf) ? J.energies.scf : te.E, disp_Eh: 0 };
        if (te.kind !== 'scf') st.energy.corr_Eh = te.E - J.energies.scf;
        st.energy.kind = te.kind;
      }
      if (J.nbasis) st.nbasis = J.nbasis;
      if (J.nalpha != null) st.nelectron = J.nalpha + J.nbeta;
      const scfLabel = J.scf.length ? J.scf[J.scf.length - 1].label : '';
      st.reference = /^RO/.test(scfLabel) ? 'RO' : /^U/.test(scfLabel) ? 'U' : 'R';
      const orb = orbitalsOut(J);
      if (orb) st.orbitals = orb;
      if (J.dipole) { st.dipole_D = J.dipole.slice(); st.dipole_origin = 'nuclear_charge_center'; }
      const mp = multipolesOut(J);
      if (mp && (mp.quadrupole || mp.octupole)) st.multipoles = mp;
      if (Object.keys(J.charges).length) st.charges = { ...J.charges };
      if (J.spin) st.spin_density = { mulliken: J.spin };
      if (J.s2) st.s2 = { value: J.s2.value, ideal: ((J.mult - 1) / 2) * ((J.mult - 1) / 2 + 1), annihilated: J.s2.annihilated ?? null };
      if (J.forces) {
        st.forces_Eh_bohr = J.forces;
        const g = J.forces.flat();
        st.force_max = Math.max(...g.map(Math.abs));
        st.force_rms = Math.sqrt(g.reduce((s, v) => s + v * v, 0) / g.length);
      }
      if (J.solvent) {
        st.solvent = { model: (J.solvent.model || '').toLowerCase() || 'pcm', label: J.solvent.model || 'PCM', name: J.solvent.name, eps: J.solvent.eps };
        if (Number.isFinite(J.cds_kcal)) st.solvation = { cds_kcal: J.cds_kcal, kind: 'external' };
      }
      const pol = polarOut(J);
      if (pol) st.polarizability = pol;
      // İyileştirme
      const routeOpt = ((J.route && J.route.keywords) || []).some((k) => k.name === 'opt') || !!(J.preset && J.preset.opt);
      if (J.opt && J.opt.cycles.length && (routeOpt || type === 'opt')) {
        st.converged = !!J.opt.converged;
        st.cycles = J.opt.cycles.length;
        st.opt_energies_Eh = J.opt.cycles.map((c) => c.E);
        const frames = [];
        J.opt.cycles.forEach((c, k) => {
          // Döngü geometrisi: girdi yönelimi (tutarlı çerçeve) varsa o, yoksa standart
          let g = null;
          for (let q = Math.min(c.geom, J.geoms.length - 1); q >= 0; q--) {
            if (J.geoms[q].kind !== 'standard') { g = J.geoms[q]; break; }
            if (!g) g = J.geoms[q];
          }
          const xyz = g ? g.atoms.map((a) => [a[1], a[2], a[3]]) : null;
          const conv = { grms: c.conv.grms, gmax: c.conv.gmax, drms: c.conv.drms, dmax: c.conv.dmax };
          events.push({ ev: 'opt', step: steps.length, cycle: k + 1, E: c.E, grms: c.grms, gmax: c.gmax, drms: c.drms, dmax: c.dmax, dE: k ? c.E - J.opt.cycles[k - 1].E : null, converged: conv, thresholds: c.thr, xyz });
          if (g) frames.push(xyzText(g.atoms, `döngü ${k + 1} E=${c.E}`));
        });
        if (frames.length && type !== 'scan') {
          const name = parsed.jobs.length > 1 ? `traj-${ji + 1}.xyz` : 'traj.xyz';
          files[name] = frames.join('');
          st.trajectory = name;
        }
      }
      // Tarama
      if (type === 'scan' && J.scan && J.scan.summary) {
        const sm = J.scan.summary;
        st.scan = { relaxed: !!J.scan.relaxed, coords: sm.names, points: sm.points.map((p) => ({ coords: p.coords, E: p.E })) };
        // Rijit taramada her nokta bir SCF; gevşekte her yakınsamış nokta
        const geomsFor = J.scan.relaxed ? J.scan.points.map((p) => J.geoms[p.geom]) : J.scf.map((s) => J.geoms[s.geom - 1]);
        const fr = [];
        sm.points.forEach((p, k) => { const g = geomsFor[k]; if (g) fr.push(xyzText(g.atoms, `nokta ${k + 1} E=${p.E}`)); });
        if (fr.length === sm.points.length) { files['scan.xyz'] = fr.join(''); st.scan.trajectory = 'scan.xyz'; }
      }
      // Frekans ve termokimya
      const fq = freqOut(J);
      if (fq) {
        Object.assign(st, fq);
        if (J.thermo && J.thermo.masses && J.thermo.masses.length === atoms.length) st.masses_amu = J.thermo.masses.slice();
        st.isotopes = {};
        const th = thermoOut(J, te.E, atoms.length);
        if (th) {
          st.thermo = th;
          st.rotor = th.rotor;
          st.zpe_kcal = th.ZPE * KCAL;
          st.thermo_options = { temperature: th.T, pressure_atm: th.P_atm, qrrho: !!th.qrrho, qrrho_enthalpy: !!th.qrrho_enthalpy, freq0: th.freq0 || 100, bav: 1e-44, freq_scale: 1, zpe_scale: 1 };
        }
      }
      const ex = excitedOut(J);
      if (ex) st.excited = ex;
      if (J.nmr) st.nmr = { method: J.nmr.method, shielding: J.nmr.shielding };
      if (J.termination === 'error') st.error = { code: 'E_EXTERNAL', msg: J.errorMsg || 'Harici program hatayla sonlandı' };
      st.files = [];
      steps.push(st);
      const last = J.geoms[J.geoms.length - 1];
      files[parsed.jobs.length > 1 ? `final-${ji + 1}.xyz` : 'final.xyz'] = xyzText(atoms, `${st.method_label} E=${te.E}`);
      if (last) st.geometry = parsed.jobs.length > 1 ? `final-${ji + 1}.xyz` : 'final.xyz';
    });
    if (!steps.length) throw new Error('Çıktıda geometri içeren hesap bulunamadı');
    const ok = parsed.normal && !parsed.error;
    const result = { schema: 1, ok, driver: 'import', imported: { kind: opts.kind || 'external-log' }, steps };
    if (!ok) result.error = parsed.error ? { code: 'E_EXTERNAL', msg: parsed.error.msg || 'Harici program hatayla sonlandı' } : { code: 'E_EXTERNAL', msg: 'Çıktı tamamlanmamış' };
    const job = {
      schema: 1, title: title || 'İçe aktarılan hesap', imported: true,
      molecule: { atoms: firstAtoms.map((a) => a.slice()), charge, mult, units: 'angstrom' },
      steps: steps.map((s) => ({ type: s.type, level: s.level })),
    };
    return { job, result, events, files, notes };
  }

  const api = { parse, toResult, parseArchive, floats };
  M3D.GLog = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
