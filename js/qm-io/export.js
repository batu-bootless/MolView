/*
 * Hesap kaydının dışa aktarılması: geometri biçimleri, harici program girdisi, orbital dosyası, biçimlendirilmiş
 * ara dosya, dalga fonksiyonu dosyası ve hacim verisi.
 *
 * options(rec, {frames}) → [{key, label, ext, group, file?}]   kayıtta üretilebilen biçimler
 * build(rec, key, io) → Promise<{name, text, ext, filterName, notes}>
 *   io: {readText(name), readBinary?(name) (base64 ya da bayt), model? (harici girdi için kurulum modeli),
 *        zmatrix? (harici girdi Z-matris olarak), frames? ([{atoms, label}], yörünge için)}
 *
 * DOM kullanmaz; birim testleri doğrudan sınar.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const req = (g, p) => M3D[g] || (typeof require === 'function' ? require(p) : null);
  const CONV = () => req('QmConvert', './convert.js');
  const GJF = () => req('Gjf', './gjf.js');
  const XYZ = () => req('Xyz', './xyz.js');
  const MOLDEN = () => req('Molden', './molden.js');
  const FCHK = () => req('Fchk', './fchk.js');
  const WFN = () => req('Wfn', './wfn.js');
  const IMP = () => req('QmImport', './importer.js');
  const TH = () => req('Thermo', '../thermo.js');

  const AU_D = 2.541746473;
  const steps = (rec) => (rec && rec.result && Array.isArray(rec.result.steps) ? rec.result.steps.filter(Boolean) : []);
  const filesOf = (rec) => new Set(Array.isArray(rec && rec.files) ? rec.files : []);

  function finalAtoms(rec) {
    const st = steps(rec);
    for (let i = st.length - 1; i >= 0; i--) if (Array.isArray(st[i].atoms) && st[i].atoms.length) return st[i].atoms;
    const m = rec && rec.job && rec.job.molecule;
    return m && Array.isArray(m.atoms) && m.atoms.length ? m.atoms : null;
  }
  function lastEnergy(rec) {
    const st = steps(rec);
    for (let i = st.length - 1; i >= 0; i--) {
      const e = st[i].energy;
      if (e && Number.isFinite(e.total_Eh)) return { total: e.total_Eh, scf: Number.isFinite(e.scf_Eh) ? e.scf_Eh : null };
    }
    return null;
  }
  const sameGeom = (a, b, tol = 1e-4) => Array.isArray(a) && Array.isArray(b) && a.length === b.length
    && a.every((x, i) => String(x[0]) === String(b[i][0]) && Math.abs(x[1] - b[i][1]) < tol && Math.abs(x[2] - b[i][2]) < tol && Math.abs(x[3] - b[i][3]) < tol);

  const baseName = (rec) => {
    const s = (rec && rec.state) || {};
    const t = String(s.title || s.formula || (rec && rec.job && rec.job.title) || 'hesap').trim();
    return t.replace(/[\\/:*?"<>|\r\n\t]+/g, '-').replace(/\s+/g, '_').slice(0, 80) || 'hesap';
  };

  const LABEL = {
    gjf: 'Harici kuantum programı girdisi (.gjf)',
    xyz: 'Son geometri, Kartezyen (.xyz)',
    traj: 'Yörünge, bütün adımlar (.xyz)',
    zmat: 'Son geometri, Z-matris (.zmat)',
    mol: 'Son geometri, MDL mol (.mol)',
    sdf: 'Son geometri, yapı veri dosyası (.sdf)',
    pdb: 'Son geometri, protein veri bankası biçimi (.pdb)',
    molden: 'Orbital dosyası (.molden)',
    fchk: 'Biçimlendirilmiş ara dosya (.fchk)',
    wfn: 'Dalga fonksiyonu dosyası (.wfn)',
  };
  const FILTER = {
    gjf: 'Harici kuantum programı girdisi', xyz: 'XYZ koordinatları', traj: 'XYZ koordinatları', zmat: 'Z-matris', mol: 'MDL mol dosyası',
    sdf: 'Yapı veri dosyası', pdb: 'PDB dosyası', molden: 'Orbital dosyası', fchk: 'Biçimlendirilmiş ara dosya', wfn: 'Dalga fonksiyonu dosyası', cube: 'Hacim verisi',
  };

  /** Kayıtta üretilebilen dışa aktarma biçimleri. */
  function options(rec, o = {}) {
    const out = [];
    const atoms = finalAtoms(rec);
    const ws = IMP().wavefunctionSource(rec && rec.result);
    const names = filesOf(rec);
    if (atoms) {
      out.push({ key: 'gjf', label: LABEL.gjf, ext: 'gjf', group: 'input' });
      for (const k of ['xyz', 'zmat', 'mol', 'sdf', 'pdb']) {
        if (k === 'zmat' && atoms.length < 2) continue;
        out.push({ key: k, label: LABEL[k], ext: k, group: 'geom' });
      }
      if (Array.isArray(o.frames) && o.frames.length > 1) out.push({ key: 'traj', label: LABEL.traj, ext: 'xyz', group: 'geom' });
    }
    if (ws && ws.kind === 'molden' && names.has(ws.name)) {
      out.push({ key: 'molden', label: LABEL.molden, ext: 'molden', group: 'wfn', file: ws.name });
      out.push({ key: 'fchk', label: LABEL.fchk, ext: 'fchk', group: 'wfn', file: ws.name });
      out.push({ key: 'wfn', label: LABEL.wfn, ext: 'wfn', group: 'wfn', file: ws.name });
    } else if (ws && ws.kind === 'wfn' && names.has(ws.name)) {
      out.push({ key: 'wfn', label: LABEL.wfn, ext: 'wfn', group: 'wfn', file: ws.name });
    }
    for (const n of [...names].filter((x) => /\.cube?$/i.test(x)).sort()) {
      out.push({ key: `cube:${n}`, label: `Hacim verisi: ${n}`, ext: 'cube', group: 'cube', file: n });
    }
    return out;
  }

  /** Kuvvet sabitleri (alt üçgen, Eₕ/bohr²): içe aktarılan adımdan ya da hessian.npy'den. */
  async function hessianLower(rec, nat, io) {
    const dim = 3 * nat;
    const len = (dim * (dim + 1)) / 2;
    const fs = [...steps(rec)].reverse().find((s) => s.type === 'freq' || s.type === 'composite' || Array.isArray(s.hessian_lower));
    if (!fs) return null;
    if (Array.isArray(fs.hessian_lower) && fs.hessian_lower.length === len) return { v: fs.hessian_lower, atoms: fs.atoms };
    if (!filesOf(rec).has('hessian.npy') || !io.readBinary) return null;
    const M = TH().asMatrix(TH().parseNpy(await io.readBinary('hessian.npy')));
    if (M.length !== dim) return null;
    const v = new Array(len);
    let k = 0;
    for (let i = 0; i < dim; i++) for (let j = 0; j <= i; j++) v[k++] = M[i][j];
    return { v, atoms: fs.atoms };
  }

  const JOB_KIND = { sp: 'SP', opt: 'FOpt', freq: 'Freq', optfreq: 'Freq' };

  async function build(rec, key, io = {}) {
    const base = baseName(rec);
    const s = (rec && rec.state) || {};
    const title = String(s.title || s.formula || 'MolView');
    const mol = rec && rec.job && rec.job.molecule ? rec.job.molecule : {};
    const charge = Number.isFinite(mol.charge) ? mol.charge : 0;
    const mult = Number.isFinite(mol.mult) && mol.mult > 0 ? mol.mult : 1;
    const atoms = finalAtoms(rec);
    const notes = [];
    const done = (ext, text, k = ext) => ({ name: `${base}.${ext}`, ext, text, filterName: FILTER[k] || 'Metin', notes });
    const needAtoms = () => { if (!atoms) throw Object.assign(new Error('Bu hesapta geometri yok'), { code: 'E_INPUT' }); };

    if (key === 'gjf') {
      // Harici programla çalışan işte programa verilen girdinin kendisi
      const xin = rec && rec.job && rec.job.external && rec.job.external.input;
      if (xin && !io.zmatrix && filesOf(rec).has(xin) && io.readText) {
        notes.push('Hesapta harici programa verilen girdi dosyası');
        return done('gjf', await io.readText(xin));
      }
      needAtoms();
      const model = io.model || null;
      const r = GJF().write({ model: model || { method: 'hf', basis: 'sto-3g', jobType: 'sp', ref: 'auto' }, atoms, title, charge, mult, zmatrix: !!io.zmatrix, chk: `${base}.chk` });
      for (const u of r.unsupported) notes.push(`Harici girdiye yazılamadı: ${u.msg}`);
      notes.push(...r.notes);
      if (!model) notes.push('Bu hesabın yöntemi harici girdiye çevrilemedi; anahtar kelime satırı örnektir (HF/STO-3G tek nokta)');
      return done('gjf', r.text);
    }
    if (['xyz', 'zmat', 'mol', 'sdf', 'pdb'].includes(key)) {
      needAtoms();
      const w = CONV().write(key, { atoms, charge, mult, title });
      notes.push(...w.notes);
      return done(w.ext, w.text, key);
    }
    if (key === 'traj') {
      const fr = (io.frames || []).filter((f) => Array.isArray(f.atoms) && f.atoms.length);
      if (fr.length < 2) throw Object.assign(new Error('Bu hesapta yörünge yok'), { code: 'E_INPUT' });
      return { ...done('xyz', XYZ().write(fr.map((f) => ({ atoms: f.atoms, comment: f.label || '' }))), 'traj'), name: `${base}-yorunge.xyz` };
    }
    if (key.startsWith('cube:')) {
      const n = key.slice(5);
      if (!filesOf(rec).has(n)) throw Object.assign(new Error('Dosya bulunamadı'), { code: 'E_INPUT' });
      return { ...done('cube', await io.readText(n)), name: `${base}-${n.replace(/^cube-/, '')}` };
    }
    const ws = IMP().wavefunctionSource(rec && rec.result);
    if (!ws || !filesOf(rec).has(ws.name)) throw Object.assign(new Error('Bu hesapta dalga fonksiyonu dosyası yok'), { code: 'E_INPUT' });
    const src = await io.readText(ws.name);
    if (key === 'wfn' && ws.kind === 'wfn') return done('wfn', src);
    if (ws.kind !== 'molden') throw Object.assign(new Error('Bu biçim yalnız orbital dosyasından üretilebilir'), { code: 'E_INPUT' });
    if (key === 'molden') return done('molden', src);
    const wfn = MOLDEN().toWavefunction(MOLDEN().parse(src));
    const en = lastEnergy(rec);
    if (key === 'wfn') {
      if (!en) notes.push('Toplam enerji bilinmiyor; dosyaya 0 yazıldı');
      return done('wfn', WFN().write(wfn, { energy: en ? en.total : undefined, title }));
    }
    if (key === 'fchk') {
      const nat = wfn.atoms.length;
      const st = steps(rec);
      const orbStep = [...st].reverse().find((x) => x.orbitals_file === ws.name) || st[st.length - 1] || {};
      const lv = orbStep.level || {};
      const extra = {
        title, jobType: JOB_KIND[s.jobType] || JOB_KIND[orbStep.type] || 'SP',
        method: String(lv.method === 'dft' ? lv.xc || 'DFT' : lv.method || 'HF'), basis: lv.basis || 'Gen',
      };
      if (en) { extra.energy = en.total; if (en.scf != null) extra.scfEnergy = en.scf; }
      const geo = [...st].reverse().find((x) => sameGeom(x.atoms, wfn.atoms));
      const ch = geo && geo.charges && geo.charges.mulliken;
      if (Array.isArray(ch) && ch.length === nat) extra.mulliken = ch;
      const dip = geo && geo.dipole_D;
      if (Array.isArray(dip) && dip.length === 3 && dip.every(Number.isFinite)) extra.dipole_au = dip.map((d) => d / AU_D);
      try {
        const hl = await hessianLower(rec, nat, io);
        if (hl && (!hl.atoms || sameGeom(hl.atoms, wfn.atoms))) extra.hessian_lower = hl.v;
        else if (hl) notes.push('Kuvvet sabitleri başka bir geometride hesaplanmış; dosyaya yazılmadı');
      } catch (e) {
        notes.push(`Kuvvet sabitleri okunamadı: ${(e && e.message) || e}`);
      }
      try {
        const ms = TH() && TH().massesFor ? TH().massesFor(wfn.atoms.map((a) => a[0])) : null;
        if (ms && ms.length === nat) extra.masses = Array.from(ms);
      } catch { /* kütleler isteğe bağlı */ }
      return done('fchk', FCHK().write(wfn, extra));
    }
    throw Object.assign(new Error(`Bilinmeyen biçim: ${key}`), { code: 'E_INPUT' });
  }

  const api = { options, build, finalAtoms, baseName, LABEL };
  M3D.QmExport = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
