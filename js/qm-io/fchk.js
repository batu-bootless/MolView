/*
 * Biçimlendirilmiş ara dosya (.fchk) okuma.
 *
 * Biçim: başlık satırı; "iş türü  yöntem  temel set" satırı; ardından alanlar: "Ad   I|R|C|L   değer" (tek değer)
 * ya da "Ad   I|R|C|L   N=  n" ve n değer (I: satırda 6, R: 5, C: 5×12 karakter, L: 72 değer).
 *
 * parse(text) → { title, jobType, method, basis, fields: Map(ad → değer) }
 * wavefunction(f) → { atoms (Å), charge, mult, nbf, nmo, shells (gto.js biçimi, bohr), order: 'gaussian',
 *                     mos: {alpha: [{E, occ, c}], beta?}, densities: {name: Float64Array(nbf²)} }
 * toMolden(wfn) → molden metni (bileşen sırası molden'e çevrilir)
 * toResult(f, {title}) → { job, result, files, notes } — enerji, orbitaller, yükler, dipol ve (varsa) Hessian'dan
 *   bizim harmonik çözümlememizle frekanslar, IR yoğunlukları ve termokimya.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const GTO = () => M3D.GTO || require('../gto.js');
  const MOLDEN = () => M3D.Molden || require('./molden.js');
  const THERMO = () => M3D.Thermo || require('../thermo.js');
  const B = 0.529177210903;
  const AU_D = 2.541746473;
  const EH_EV = 27.211386245988;
  const KCAL = 627.5094740631;
  const EL = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr '
    + 'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu '
    + 'Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn').split(' ');

  function parse(text) {
    const s = String(text || '').replace(/\r/g, '');
    const lines = s.split('\n');
    if (lines.length < 4 || !/^Number of atoms\s+I\s+\d+/m.test(s)) throw new Error('Dosya bir biçimlendirilmiş ara dosyaya benzemiyor');
    const title = lines[0].trim();
    const h = lines[1];
    const jobType = h.slice(0, 10).trim();
    const method = h.slice(10, 40).trim();
    const basis = h.slice(70).trim() || h.slice(40).trim();
    const fields = new Map();
    for (let i = 2; i < lines.length; i++) {
      const l = lines[i];
      const m = /^(\S.{0,42}?)\s+([IRCL])\s+(N=\s*(\d+)|\S+)\s*$/.exec(l);
      if (!m) continue;
      const name = m[1].trim();
      const type = m[2];
      if (m[4] == null) {
        const v = m[3];
        fields.set(name, type === 'I' ? Number(v) : type === 'R' ? Number(v.replace(/D/i, 'E')) : type === 'L' ? v === 'T' : v);
        continue;
      }
      const n = Number(m[4]);
      if (type === 'C') {
        let txt = '';
        let j = i + 1;
        while (txt.length < n * 12 && j < lines.length && !/^\S.{0,42}?\s+[IRCL]\s+/.test(lines[j])) { txt += lines[j].padEnd(60); j++; }
        fields.set(name, txt.trim());
        i = j - 1;
        continue;
      }
      const arr = type === 'I' ? new Int32Array(n) : type === 'L' ? new Uint8Array(n) : new Float64Array(n);
      let k = 0;
      let j = i + 1;
      while (k < n && j < lines.length) {
        const t = lines[j].trim();
        if (!t) { j++; continue; }
        for (const tok of t.split(/\s+/)) {
          if (k >= n) break;
          arr[k++] = type === 'L' ? (tok === 'T' ? 1 : 0) : Number(tok.replace(/D/i, 'E'));
        }
        j++;
      }
      if (k < n) throw new Error(`"${name}" alanı eksik (${k}/${n} değer)`);
      fields.set(name, arr);
      i = j - 1;
    }
    return { title, jobType, method, basis, fields };
  }

  const ncomp = (t) => {
    const l = Math.abs(t);
    if (t === -1) return 4;
    return t < -1 ? 2 * l + 1 : ((l + 1) * (l + 2)) / 2;
  };

  function wavefunction(f) {
    const F = f.fields;
    const need = (k) => { if (!F.has(k)) throw new Error(`Ara dosyada "${k}" alanı yok`); return F.get(k); };
    const Z = need('Atomic numbers');
    const X = need('Current cartesian coordinates');
    const atoms = Array.from(Z, (z, i) => [EL[z - 1] || 'X', X[3 * i] * B, X[3 * i + 1] * B, X[3 * i + 2] * B]);
    const out = {
      atoms, charge: F.get('Charge') || 0, mult: F.get('Multiplicity') || 1, nalpha: F.get('Number of alpha electrons'),
      nbeta: F.get('Number of beta electrons'), nbf: F.get('Number of basis functions'), nmo: F.get('Number of independent functions') || F.get('Number of basis functions'),
      shells: [], order: 'gaussian', mos: {}, densities: {},
    };
    if (F.has('Shell types')) {
      const types = F.get('Shell types');
      const npr = need('Number of primitives per shell');
      const map = need('Shell to atom map');
      const ex = need('Primitive exponents');
      const cc = need('Contraction coefficients');
      const sp = F.get('P(S=P) Contraction coefficients');
      const xyz = F.get('Coordinates of each shell');
      let p = 0;
      let nb = 0;
      for (let s = 0; s < types.length; s++) {
        const t = types[s];
        const n = npr[s];
        const atom = map[s] - 1;
        const center = xyz ? [xyz[3 * s], xyz[3 * s + 1], xyz[3 * s + 2]] : [X[3 * atom], X[3 * atom + 1], X[3 * atom + 2]];
        const exps = Array.from(ex.slice(p, p + n));
        const cs = Array.from(cc.slice(p, p + n));
        if (t === -1) {
          out.shells.push({ l: 0, pure: false, center, exps: exps.slice(), coefs: cs, atom });
          out.shells.push({ l: 1, pure: false, center, exps, coefs: Array.from(sp.slice(p, p + n)), atom });
        } else {
          out.shells.push({ l: Math.abs(t), pure: t < -1, center, exps, coefs: cs, atom });
        }
        nb += ncomp(t);
        p += n;
      }
      if (nb !== out.nbf) throw new Error(`Temel fonksiyon sayısı tutmuyor (${nb} ≠ ${out.nbf})`);
    }
    const moSet = (spin) => {
      const E = F.get(`${spin} Orbital Energies`);
      const Cm = F.get(`${spin} MO coefficients`);
      if (!E || !Cm) return null;
      const nmo = E.length;
      const nbf = Cm.length / nmo;
      const list = [];
      for (let i = 0; i < nmo; i++) list.push({ E: E[i], occ: 0, c: Float64Array.from(Cm.slice(i * nbf, (i + 1) * nbf)), spin: spin.toLowerCase() });
      return list;
    };
    const a = moSet('Alpha');
    const b = moSet('Beta');
    if (a) {
      if (b) {
        a.forEach((o, i) => { o.occ = i < out.nalpha ? 1 : 0; });
        b.forEach((o, i) => { o.occ = i < out.nbeta ? 1 : 0; });
        out.mos = { alpha: a, beta: b };
      } else {
        // Kapalı kabuk ya da RO: çift dolu nbeta, tek dolu nalpha−nbeta
        a.forEach((o, i) => { o.occ = i < out.nbeta ? 2 : i < out.nalpha ? 1 : 0; });
        out.mos = { alpha: a };
      }
    }
    for (const [k, v] of F) {
      if (/^(Total|Spin) .*Density$/.test(k) && v && v.length === (out.nbf * (out.nbf + 1)) / 2) out.densities[k] = GTO().lowerToFull(v, out.nbf);
    }
    return out;
  }

  /** Gaussian bileşen sırasından molden sırasına (yalnız kartezyen g ve üstünde fark var). */
  function toMoldenOrder(wfn) {
    const G = GTO();
    const perm = [];
    let off = 0;
    for (const sh of wfn.shells) {
      const n = sh.pure && sh.l >= 2 ? 2 * sh.l + 1 : ((sh.l + 1) * (sh.l + 2)) / 2;
      if (!sh.pure && sh.l >= 2) {
        const gs = (G.ORDERS.gaussian.cart[sh.l] || G.cartList(sh.l)).map((e) => e.join(','));
        const ms = (G.ORDERS.molden.cart[sh.l] || G.cartList(sh.l)).map((e) => e.join(','));
        for (const key of ms) perm.push(off + gs.indexOf(key));
      } else for (let k = 0; k < n; k++) perm.push(off + k);
      off += n;
    }
    return perm;
  }

  function toMolden(wfn, title) {
    const perm = toMoldenOrder(wfn);
    const mos = [];
    for (const spin of ['alpha', 'beta']) {
      for (const o of wfn.mos[spin] || []) mos.push({ sym: 'A', E: o.E, spin, occ: o.occ, c: Float64Array.from(perm, (i) => o.c[i]) });
    }
    return MOLDEN().write({ atoms: wfn.atoms, shells: wfn.shells, mos, title: title || 'MolView' });
  }

  /** Orbital dosyası sırasından (molden) ara dosya sırasına: toMoldenOrder'ın tersi. */
  function fromMoldenOrder(wfn) {
    const perm = toMoldenOrder(wfn);
    const inv = new Array(perm.length);
    perm.forEach((g, m) => { inv[g] = m; });
    return inv;
  }

  // Sabit genişlikli alanlar: ad 43 karakter, tür, değer (tamsayı I12 / gerçek E16.8, satırda 6 / 5)
  const E = (v, d) => {
    if (!Number.isFinite(v) || Math.abs(v) < 1e-99) v = 0;
    const [m, e] = v.toExponential(d).split('e');
    return `${m}E${e[0] === '-' ? '-' : '+'}${e.replace(/^[-+]/, '').padStart(2, '0')}`;
  };
  function fieldLines(name, type, v) {
    const head = `${name.slice(0, 40).padEnd(43)}${type}`;
    if (!ArrayBuffer.isView(v) && !Array.isArray(v)) {
      return [type === 'I' ? `${head}${String(Math.round(v)).padStart(17)}` : `${head}${E(v, 15).padStart(27)}`];
    }
    const out = [`${head}   N=${String(v.length).padStart(12)}`];
    const per = type === 'I' ? 6 : 5;
    for (let i = 0; i < v.length; i += per) {
      let l = '';
      for (let k = i; k < Math.min(v.length, i + per); k++) l += type === 'I' ? String(Math.round(v[k])).padStart(12) : E(v[k], 8).padStart(16);
      out.push(l);
    }
    return out;
  }
  const lowerTri = (M, n) => { const out = new Float64Array((n * (n + 1)) / 2); let p = 0; for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) out[p++] = M[i * n + j]; return out; };

  /**
   * Biçimlendirilmiş ara dosya yazma (kendi hesaplarımızdan ya da başka biçimlerden çevirerek).
   * wfn: {atoms [sym, x, y, z] Å, charge, mult, shells (gto.js, bohr), order 'gaussian'|'molden', mos {alpha[,beta]}}
   * extra: {title, jobType, method, basis, energy, scfEnergy, mulliken, dipole_au, gradient (Eh/bohr, 3N),
   * hessian_lower (Eh/bohr²), masses}. Kartezyen bileşenler tek tek birim normlu kabul edilir (okuyucuyla aynı);
   * yoğunluk matrisleri orbitallerden ve dolulukları kurulur.
   */
  function write(wfn, extra = {}) {
    const out = [];
    const atoms = wfn.atoms;
    const nat = atoms.length;
    const zOf = (s) => (typeof s === 'number' ? s : EL.indexOf(String(s)) + 1);
    const Z = atoms.map((a) => zOf(a[0]));
    if (Z.some((z) => z <= 0)) throw new Error('Tanınmayan element');
    const shells = wfn.shells || [];
    for (const sh of shells) if (sh.l > 5) throw new Error('i ve üstü kabuklar yazılamaz');
    const perm = wfn.order === 'molden' ? fromMoldenOrder(wfn) : null;
    const reorder = (c) => (perm ? Float64Array.from(perm, (m) => c[m]) : Float64Array.from(c));
    const nbf = shells.reduce((n, sh) => n + (sh.pure && sh.l >= 2 ? 2 * sh.l + 1 : ((sh.l + 1) * (sh.l + 2)) / 2), 0);
    const alpha = (wfn.mos && wfn.mos.alpha) || [];
    const beta = (wfn.mos && wfn.mos.beta) || [];
    const unres = beta.length > 0;
    const sum = (list) => list.reduce((s, o) => s + (o.occ || 0), 0);
    const nalpha = unres ? Math.round(sum(alpha)) : alpha.filter((o) => o.occ > 0.5).length;
    const nbeta = unres ? Math.round(sum(beta)) : alpha.filter((o) => o.occ > 1.5).length;
    const nel = unres ? nalpha + nbeta : Math.round(sum(alpha));
    const charge = wfn.charge != null ? wfn.charge : Z.reduce((a, b) => a + b, 0) - nel;
    const mult = wfn.mult || nalpha - nbeta + 1;
    const lvl = (extra.method || 'HF').toUpperCase().replace(/^([RU]|RO)?/, '');
    const method = `${unres ? 'U' : nalpha !== nbeta ? 'RO' : 'R'}${lvl}`;
    out.push(String(extra.title || 'MolView').replace(/[\r\n]+/g, ' ').slice(0, 72));
    out.push(`${String(extra.jobType || 'SP').slice(0, 10).padEnd(10)}${method.slice(0, 30).padEnd(60)}${String(extra.basis || 'Gen').toUpperCase()}`);
    const F = (name, type, v) => { if (v != null) out.push(...fieldLines(name, type, v)); };
    F('Number of atoms', 'I', nat);
    F('Charge', 'I', charge);
    F('Multiplicity', 'I', mult);
    F('Number of electrons', 'I', nalpha + nbeta);
    F('Number of alpha electrons', 'I', nalpha);
    F('Number of beta electrons', 'I', nbeta);
    F('Number of basis functions', 'I', nbf);
    F('Number of independent functions', 'I', alpha.length || nbf);
    F('Atomic numbers', 'I', Z);
    F('Nuclear charges', 'R', wfn.nuclearCharges || Z);
    F('Current cartesian coordinates', 'R', atoms.flatMap((a) => [a[1] / B, a[2] / B, a[3] / B]));
    if (extra.masses && extra.masses.length === nat) F('Real atomic weights', 'R', extra.masses);
    if (shells.length) {
      const pureFlag = (l) => { const s = shells.find((x) => x.l === l); return s ? (s.pure ? 0 : 1) : 0; };
      F('Number of contracted shells', 'I', shells.length);
      F('Number of primitive shells', 'I', shells.reduce((n, sh) => n + sh.exps.length, 0));
      F('Pure/Cartesian d shells', 'I', pureFlag(2));
      F('Pure/Cartesian f shells', 'I', pureFlag(3));
      F('Highest angular momentum', 'I', Math.max(...shells.map((sh) => sh.l)));
      F('Largest degree of contraction', 'I', Math.max(...shells.map((sh) => sh.exps.length)));
      F('Shell types', 'I', shells.map((sh) => (sh.pure && sh.l >= 2 ? -sh.l : sh.l)));
      F('Number of primitives per shell', 'I', shells.map((sh) => sh.exps.length));
      F('Shell to atom map', 'I', shells.map((sh) => (Number.isInteger(sh.atom) ? sh.atom : 0) + 1));
      F('Primitive exponents', 'R', shells.flatMap((sh) => Array.from(sh.exps)));
      F('Contraction coefficients', 'R', shells.flatMap((sh) => Array.from(sh.coefs)));
      F('Coordinates of each shell', 'R', shells.flatMap((sh) => sh.center));
    }
    if (Number.isFinite(extra.scfEnergy)) F('SCF Energy', 'R', extra.scfEnergy);
    if (Number.isFinite(extra.energy)) F('Total Energy', 'R', extra.energy);
    const mosOut = (list) => list.map((o) => reorder(o.c));
    if (alpha.length) {
      F('Alpha Orbital Energies', 'R', alpha.map((o) => (Number.isFinite(o.E) ? o.E : 0)));
      if (unres) F('Beta Orbital Energies', 'R', beta.map((o) => (Number.isFinite(o.E) ? o.E : 0)));
      const ca = mosOut(alpha);
      F('Alpha MO coefficients', 'R', ca.flatMap((c) => Array.from(c)));
      const cb = unres ? mosOut(beta) : null;
      if (cb) F('Beta MO coefficients', 'R', cb.flatMap((c) => Array.from(c)));
      // Yoğunluk matrisleri: kısıtlıda doluluk 2 → α+β, 1 → yalnız α
      const G = GTO();
      const split = (list, cs, f) => list.map((o, i) => ({ c: cs[i], occ: f(o.occ || 0) }));
      const Pa = unres ? G.densityMatrix(split(alpha, ca, (x) => x), nbf) : G.densityMatrix(split(alpha, ca, (x) => Math.min(x, 1)), nbf);
      const Pb = unres ? G.densityMatrix(split(beta, cb, (x) => x), nbf) : G.densityMatrix(split(alpha, ca, (x) => Math.max(0, Math.min(x - 1, 1))), nbf);
      const tot = new Float64Array(nbf * nbf);
      const spn = new Float64Array(nbf * nbf);
      for (let i = 0; i < tot.length; i++) { tot[i] = Pa[i] + Pb[i]; spn[i] = Pa[i] - Pb[i]; }
      F('Total SCF Density', 'R', lowerTri(tot, nbf));
      if (unres || nalpha !== nbeta) F('Spin SCF Density', 'R', lowerTri(spn, nbf));
    }
    if (extra.mulliken && extra.mulliken.length === nat) F('Mulliken Charges', 'R', extra.mulliken);
    if (extra.dipole_au && extra.dipole_au.length === 3) F('Dipole Moment', 'R', extra.dipole_au);
    if (extra.gradient && extra.gradient.length === 3 * nat) F('Cartesian Gradient', 'R', extra.gradient);
    if (extra.hessian_lower && extra.hessian_lower.length === (3 * nat * (3 * nat + 1)) / 2) F('Cartesian Force Constants', 'R', extra.hessian_lower);
    return `${out.join('\n')}\n`;
  }

  const xyzText = (atoms, comment = '') => `${atoms.length}\n${comment}\n${atoms.map((a) => `${a[0]} ${a[1].toFixed(8)} ${a[2].toFixed(8)} ${a[3].toFixed(8)}`).join('\n')}\n`;

  function toResult(f, opts = {}) {
    const F = f.fields;
    const wfn = wavefunction(f);
    const notes = [];
    const files = {};
    const nat = wfn.atoms.length;
    const E = F.get('Total Energy');
    const Escf = F.get('SCF Energy');
    const ref = /^RO/.test(f.method) ? 'RO' : /^U/.test(f.method) ? 'U' : 'R';
    const meth = f.method.replace(/^(RO|R|U)/, '').replace(/-FC.*$/, '');
    const st = {
      type: /^Freq/i.test(f.jobType) ? 'freq' : /^FOpt|^POpt|^Opt/i.test(f.jobType) ? 'opt' : 'sp', ok: true, imported: true,
      level: { method: /HF$/.test(meth) && meth.length <= 4 ? 'hf' : /^(MP|CC|QCI|CI)/.test(meth) ? meth.toLowerCase() : 'dft', basis: f.basis.toLowerCase(), ref: ref.toLowerCase(), disp: 'none' },
      method_label: `${meth}/${f.basis.toUpperCase()}`, atoms: wfn.atoms, natoms: nat, charge: wfn.charge, mult: wfn.mult,
      reference: ref, nbasis: wfn.nbf, nelectron: (wfn.nalpha || 0) + (wfn.nbeta || 0),
    };
    if (st.level.method === 'dft') st.level.xc = meth.toLowerCase();
    if (Number.isFinite(E)) st.energy = { total_Eh: E, scf_Eh: Number.isFinite(Escf) ? Escf : E, disp_Eh: 0, kind: E !== Escf ? 'correlated' : 'scf' };
    // Orbitaller
    const set = (list) => {
      const eps = list.map((o) => o.E);
      const occ = list.map((o) => o.occ);
      let homo = -1;
      occ.forEach((o, i) => { if (o > 0) homo = i; });
      const lumo = homo + 1 < eps.length ? homo + 1 : -1;
      return { eps_Eh: eps, occ, homo, lumo, homo_eV: eps[homo] * EH_EV, lumo_eV: lumo >= 0 ? eps[lumo] * EH_EV : null };
    };
    if (wfn.mos.alpha) {
      if (wfn.mos.beta) {
        const a = set(wfn.mos.alpha);
        const b = set(wfn.mos.beta);
        const homo = Math.max(a.homo_eV, b.homo_eV);
        const lumos = [a.lumo_eV, b.lumo_eV].filter((x) => x != null);
        const lumo = lumos.length ? Math.min(...lumos) : null;
        st.orbitals = { spin: 'unrestricted', alpha: a, beta: b, homo_eV: homo, lumo_eV: lumo, gap_eV: lumo != null ? lumo - homo : null };
      } else {
        const a = set(wfn.mos.alpha);
        st.orbitals = { spin: 'restricted', ...a, gap_eV: a.lumo_eV != null ? a.lumo_eV - a.homo_eV : null };
      }
    }
    const dip = F.get('Dipole Moment');
    if (dip && dip.length === 3) { st.dipole_D = Array.from(dip, (v) => v * AU_D); st.dipole_origin = 'origin'; }
    const ch = {};
    for (const [k, name] of [['Mulliken Charges', 'mulliken'], ['ESP Charges', 'esp'], ['NPA Charges', 'npa'], ['APT Charges', 'apt'], ['Hirshfeld Charges', 'hirshfeld'], ['CM5 Charges', 'cm5']]) {
      const v = F.get(k);
      if (v && v.length === nat) ch[name] = Array.from(v);
    }
    if (Object.keys(ch).length) st.charges = ch;
    const pol = F.get('Polarizability');
    if (pol && pol.length === 6) {
      const [xx, yx, yy, zx, zy, zz] = pol;
      const iso = (xx + yy + zz) / 3;
      const aniso = Math.sqrt(0.5 * ((xx - yy) ** 2 + (yy - zz) ** 2 + (zz - xx) ** 2 + 6 * (yx * yx + zx * zx + zy * zy)));
      st.polarizability = { alpha: { tensor_au: [[xx, yx, zx], [yx, yy, zy], [zx, zy, zz]], iso_au: iso, aniso_au: aniso, iso_ang3: iso * B ** 3, aniso_ang3: aniso * B ** 3 }, method: { alpha: 'analytic' }, frame: 'standard' };
    }
    const grad = F.get('Cartesian Gradient');
    if (grad && grad.length === 3 * nat) {
      const g = Array.from(grad);
      st.force_max = Math.max(...g.map(Math.abs));
      st.force_rms = Math.sqrt(g.reduce((s, v) => s + v * v, 0) / g.length);
    }
    // Hessian → frekans (bizim harmonik çözümlememiz; dış programla aynı kütleler)
    const fc = F.get('Cartesian Force Constants');
    const masses = F.get('Real atomic weights');
    if (fc && masses && fc.length === (3 * nat * (3 * nat + 1)) / 2 && nat > 1) {
      const T = THERMO();
      const H = GTO().lowerToFull(fc, 3 * nat);
      const coords = wfn.atoms.map((a) => [a[1], a[2], a[3]]);
      const hm = T.harmonic(coords, { shape: [3 * nat, 3 * nat], data: H }, Array.from(masses));
      st.type = 'freq';
      st.hessian = 'external';
      st.freqs_cm = Array.from(hm.freqs);
      st.reduced_mass_amu = Array.from(hm.reducedMass);
      st.force_const_mdyn = Array.from(hm.forceConst);
      st.modes = hm.modes.map((m) => { const o = []; for (let a = 0; a < nat; a++) o.push([m[3 * a], m[3 * a + 1], m[3 * a + 2]]); return o; });
      st.masses_amu = Array.from(masses);
      st.isotopes = {};
      st.imaginary = hm.nImag;
      st.rotor = hm.rotor;
      const dd = F.get('Dipole Derivatives');
      if (dd && dd.length === 9 * nat) st.ir_kmmol = Array.from(T.irIntensities(hm.normMode, { data: dd }));
      const th = T.thermo(E, st.freqs_cm, st.masses_amu, coords, { temperature: 298.15, pressure_atm: 1, sym_number: 1, mult: wfn.mult, qrrho: false });
      st.thermo = { ...th, source: 'recomputed' };
      st.thermo_options = { temperature: 298.15, pressure_atm: 1, qrrho: false, qrrho_enthalpy: false, freq0: 100, bav: 1e-44, freq_scale: 1, zpe_scale: 1 };
      st.zpe_kcal = th.ZPE * KCAL;
      notes.push('Frekanslar ara dosyadaki Hessian\'dan yeniden hesaplandı; dönme simetri sayısı 1 alındı (Termokimya sekmesinden değiştirilebilir)');
      st.hessian_lower = Array.from(fc); // izotop değişiminde yeniden çözümleme için (alt üçgen, Eh/bohr²)
    }
    if (wfn.shells.length && wfn.mos.alpha) {
      try {
        files['orbitals.molden'] = toMolden(wfn, opts.title || f.title);
        st.orbitals_file = 'orbitals.molden';
      } catch (e) {
        notes.push(`Orbital dosyası yazılamadı: ${e.message}`);
      }
    }
    const dens = Object.keys(wfn.densities);
    if (dens.length) st.densities = dens;
    files['final.xyz'] = xyzText(wfn.atoms, st.method_label);
    st.geometry = 'final.xyz';
    st.files = [];
    const result = { schema: 1, ok: true, driver: 'import', imported: { kind: 'external-fchk' }, steps: [st] };
    const job = {
      schema: 1, title: opts.title || f.title || 'İçe aktarılan hesap', imported: true,
      molecule: { atoms: wfn.atoms.map((a) => a.slice()), charge: wfn.charge, mult: wfn.mult, units: 'angstrom' },
      steps: [{ type: st.type, level: st.level }],
    };
    return { job, result, files, notes, wavefunction: wfn };
  }

  const api = { parse, wavefunction, toMolden, toMoldenOrder, fromMoldenOrder, toResult, write };
  M3D.Fchk = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
