/*
 * Dış hesap dosyalarını içe aktarma: biçim tanıma ve MolView hesap kaydına (job + result + olaylar + dosyalar) çevirme.
 *
 * detect(name, text) → { kind, label } | null
 *   kind: external-log (harici kuantum programı çıktısı), external-out (diğer kuantum programı çıktısı),
 *         external-fchk (biçimlendirilmiş ara dosya), molden (orbital dosyası), wfn (ilkel açılımlı dalga
 *         fonksiyonu dosyası), cube (hacim verisi), xyz (yörünge), gjf (harici kuantum programı girdisi).
 * toRecord(name, text, {title}) → { kind, job, result, events, files: {ad: metin}, notes: [] }
 *   gjf bir sonuç değil kurulumdur: toRecord hata verir; arayüz kurulum panelini Gjf.parse ile doldurur.
 *
 * Hem arayüzde (betik etiketiyle) hem ana süreçte (require; harici program bitince çıktı burada ayrıştırılır)
 * çalışır. DOM kullanmaz.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const need = (k, p) => M3D[k] || (typeof require === 'function' ? require(p) : null);
  const GLOG = () => need('GLog', './glog.js');
  const ORCA = () => need('Orca', './orca.js');
  const FCHK = () => need('Fchk', './fchk.js');
  const MOLDEN = () => need('Molden', './molden.js');
  const WFN = () => need('Wfn', './wfn.js');
  const XYZ = () => need('Xyz', './xyz.js');
  const CUBE = () => need('Cube', '../cube.js');

  const B = 0.529177210903;
  const EH_EV = 27.211386245988;
  const EL = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr '
    + 'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu '
    + 'Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr').split(' ');

  const LABELS = {
    'external-log': 'Harici kuantum programı çıktısı',
    'external-out': 'Diğer kuantum programı çıktısı',
    'external-fchk': 'Biçimlendirilmiş ara dosya',
    molden: 'Orbital dosyası',
    wfn: 'Dalga fonksiyonu dosyası (.wfn)',
    cube: 'Hacim verisi',
    xyz: 'Yörünge (xyz)',
    gjf: 'Harici kuantum programı girdisi',
  };
  const LABELS_EN = {
    'external-log': 'External quantum program output',
    'external-out': 'Other quantum program output',
    'external-fchk': 'Formatted checkpoint file',
    molden: 'Orbital file',
    wfn: 'Wavefunction file (.wfn)',
    cube: 'Volume data',
    xyz: 'Trajectory (xyz)',
    gjf: 'External quantum program input',
  };
  /** Dosya seçme penceresi için uzantılar (harici çıktı, ara dosya, orbital, wfn, hacim, xyz, girdi). */
  const EXTENSIONS = ['log', 'out', 'fchk', 'fch', 'molden', 'wfn', 'cube', 'cub', 'xyz', 'gjf', 'com', 'gjc'];

  const GENERIC_TITLE = /^(İçe aktarılan hesap|Yörünge|Orbital dosyası|Dalga fonksiyonu dosyası|Hacim verisi|title card required|no ?title|untitled|title|from pyscf|molview)$/i;
  const ext = (name) => { const m = /\.([A-Za-z0-9]+)$/.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; };
  const head = (text, n) => String(text || '').slice(0, n);

  /** Hacim verisi gövdesine benziyor mu: 3. satır "N x y z", 4–6. satırlar "n dx dy dz". */
  function looksLikeCube(text) {
    const ls = head(text, 4000).replace(/\r/g, '').split('\n');
    if (ls.length < 7) return false;
    const nums = (l) => l.trim().split(/\s+/).map(Number);
    const r = nums(ls[2]);
    if (r.length < 4 || !Number.isInteger(r[0]) || r.slice(0, 4).some((v) => !Number.isFinite(v))) return false;
    for (let k = 3; k < 6; k++) {
      const a = nums(ls[k]);
      if (a.length < 4 || !Number.isInteger(a[0]) || a[0] === 0 || a.slice(0, 4).some((v) => !Number.isFinite(v))) return false;
    }
    return true;
  }

  function looksLikeXyz(text) {
    const ls = head(text, 4000).replace(/\r/g, '').split('\n');
    if (!/^\s*\d+\s*$/.test(ls[0] || '')) return false;
    const n = Number(ls[0]);
    if (n < 1) return false;
    const a = (ls[2] || '').trim().split(/\s+/);
    return a.length >= 4 && /^[A-Za-z]{1,3}\d*$|^\d{1,3}$/.test(a[0]) && a.slice(1, 4).every((v) => Number.isFinite(Number(v)));
  }

  /** Girdi: route satırı (#…) ve yük/çokluk satırı ya da Link0 komutları; geom=check girdilerinde molekül olmayabilir. */
  function looksLikeGjf(text, loose = false) {
    const s = head(text, 20000).replace(/\r/g, '');
    if (!/^\s*#[^\n]*\S/m.test(s) || /Entering Link|SCF Done|Normal termination/.test(s)) return false;
    return loose || /^\s*-?\d+\s+\d+\s*$/m.test(s) || /^\s*%(chk|mem|nproc)/im.test(s);
  }

  /** İçerik önce, uzantı ancak içerik belirsizse (hacim verisi, xyz, girdi) belirleyicidir. */
  function detect(name, text) {
    const s = String(text || '');
    if (!s.trim()) return null;
    const e = ext(name);
    const h0 = head(s, 3000);
    const h1 = head(s, 80000);
    let kind = null;
    if (/^Number of atoms\s+I\s+\d+/m.test(h0)) kind = 'external-fchk';
    else if (/MOL ORBITALS/i.test(h0.split('\n').slice(0, 4).join('\n')) && /PRIMITIVES/i.test(h0) && /NUCLEI/i.test(h0)) kind = 'wfn';
    else if (/\[molden format\]/i.test(head(s, 600)) || (/^\s*\[GTO\]/mi.test(h1) && /^\s*\[MO\]/mi.test(s))) kind = 'molden';
    else if (/\*\s+O\s+R\s+C\s+A\s+\*|ORCA TERMINATED NORMALLY/.test(h1) || /ORCA TERMINATED NORMALLY/.test(s.slice(-4000))) kind = 'external-out';
    else if (/Entering Gaussian System|Entering Link 1|Gaussian, Inc\./.test(h1) || (/SCF Done:/.test(s) && /(Standard|Input) orientation:/.test(s))) kind = 'external-log';
    else if ((e === 'cube' || e === 'cub') && looksLikeCube(s)) kind = 'cube';
    else if (['gjf', 'com', 'gjc'].includes(e) && looksLikeGjf(s, true)) kind = 'gjf';
    else if (e === 'xyz' && looksLikeXyz(s)) kind = 'xyz';
    else if (looksLikeCube(s)) kind = 'cube';
    else if (looksLikeGjf(s)) kind = 'gjf';
    else if (looksLikeXyz(s)) kind = 'xyz';
    return kind ? { kind, label: LABELS[kind] } : null;
  }

  function xyzText(atoms, comment) {
    return `${atoms.length}\n${String(comment || '').replace(/[\r\n]+/g, ' ')}\n${atoms.map((a) => `${a[0]} ${a[1].toFixed(8)} ${a[2].toFixed(8)} ${a[3].toFixed(8)}`).join('\n')}\n`;
  }

  /** Orbital listesinden (enerji Eh, doluluk) sonuç şemasının orbital kümesi. */
  function orbSet(list) {
    const eps = list.map((o) => (Number.isFinite(o.E) ? o.E : 0));
    const occ = list.map((o) => o.occ || 0);
    let homo = -1;
    occ.forEach((o, i) => { if (o > 1e-6) homo = i; });
    const lumo = homo + 1 < eps.length ? homo + 1 : -1;
    return { eps_Eh: eps, occ, homo, lumo, homo_eV: homo >= 0 ? eps[homo] * EH_EV : null, lumo_eV: lumo >= 0 ? eps[lumo] * EH_EV : null };
  }

  function orbitalsOf(alpha, beta) {
    if (beta && beta.length) {
      const a = orbSet(alpha);
      const b = orbSet(beta);
      const homo = Math.max(a.homo_eV ?? -Infinity, b.homo_eV ?? -Infinity);
      const lumos = [a.lumo_eV, b.lumo_eV].filter((x) => x != null);
      const lumo = lumos.length ? Math.min(...lumos) : null;
      return { spin: 'unrestricted', alpha: a, beta: b, homo_eV: Number.isFinite(homo) ? homo : null, lumo_eV: lumo, gap_eV: lumo != null && Number.isFinite(homo) ? lumo - homo : null };
    }
    const a = orbSet(alpha);
    return { spin: 'restricted', ...a, gap_eV: a.lumo_eV != null && a.homo_eV != null ? a.lumo_eV - a.homo_eV : null };
  }

  function jobOf(title, atoms, charge, mult, st) {
    return {
      schema: 1, title, imported: true,
      molecule: { atoms: atoms.map((a) => a.slice(0, 4)), charge, mult, units: 'angstrom' },
      steps: [{ type: st.type, level: st.level }],
    };
  }

  /** Orbital dosyası: geometri, orbital enerjileri ve doluluklar; dosyanın kendisi yüzey üretimi için saklanır. */
  function fromMolden(text, opts) {
    const md = MOLDEN().parse(text);
    const wf = MOLDEN().toWavefunction(md);
    if (!wf.atoms.length) throw new Error('Orbital dosyasında atom yok');
    const st = {
      type: 'sp', ok: true, imported: true, level: { method: 'external', basis: '' }, method_label: 'Orbital dosyası',
      atoms: wf.atoms, natoms: wf.atoms.length, charge: wf.charge, mult: wf.mult,
      reference: wf.mos.beta ? 'U' : 'R', nbasis: wf.nbf, nelectron: wf.nalpha + wf.nbeta, files: [],
    };
    if (wf.mos.alpha && wf.mos.alpha.length) st.orbitals = orbitalsOf(wf.mos.alpha, wf.mos.beta);
    st.orbitals_file = 'orbitals.molden';
    st.geometry = 'final.xyz';
    const notes = [];
    if (wf.charge !== 0) notes.push(`Yük doluluklardan ve atom numaralarından çıkarıldı (${wf.charge > 0 ? '+' : ''}${wf.charge}); çekirdek potansiyelli atomlarda bu değer düzeltilmelidir`);
    const title = opts.title || 'Orbital dosyası';
    return {
      job: jobOf(title, wf.atoms, wf.charge, wf.mult, st),
      result: { schema: 1, ok: true, driver: 'import', imported: { kind: 'molden' }, steps: [st] },
      events: [], files: { 'orbitals.molden': String(text).replace(/\r/g, ''), 'final.xyz': xyzText(wf.atoms, title) }, notes,
    };
  }

  /** İlkel açılımlı dalga fonksiyonu dosyası: yalnız dolu orbitaller bulunur (LUMO ve üstü yoktur). */
  function fromWfn(text, opts) {
    const p = WFN().parse(text);
    const alpha = p.mos.filter((m) => m.spin !== 'beta');
    const beta = p.mos.filter((m) => m.spin === 'beta');
    const unres = beta.length > 0;
    const sum = (l) => l.reduce((s, m) => s + (m.occ || 0), 0);
    const nel = Math.round(sum(p.mos));
    const single = alpha.filter((m) => m.occ > 0.5 && m.occ < 1.5).length;
    const nalpha = unres ? Math.round(sum(alpha)) : Math.round((nel + single) / 2);
    const nbeta = nel - nalpha;
    const Z = p.nuclearCharges.reduce((s, q) => s + q, 0);
    const charge = Math.round(Z - nalpha - nbeta);
    const mult = Math.max(1, nalpha - nbeta + 1);
    const st = {
      type: 'sp', ok: true, imported: true, level: { method: 'external', basis: '' }, method_label: 'Dalga fonksiyonu dosyası',
      atoms: p.atoms, natoms: p.atoms.length, charge, mult, reference: unres ? 'U' : 'R', nelectron: nalpha + nbeta, nprimitive: p.nprim, files: [],
    };
    if (Number.isFinite(p.energy) && p.energy !== 0) st.energy = { total_Eh: p.energy, scf_Eh: p.energy, disp_Eh: 0, kind: 'external' };
    if (Number.isFinite(p.virial) && p.virial !== 0) st.virial = p.virial;
    if (alpha.length) {
      st.orbitals = orbitalsOf(alpha, unres ? beta : null);
      st.orbitals.occupied_only = true;
    }
    st.wfn_file = 'orbitals.wfn';
    st.geometry = 'final.xyz';
    const title = opts.title || p.title || 'Dalga fonksiyonu dosyası';
    return {
      job: jobOf(title, p.atoms, charge, mult, st),
      result: { schema: 1, ok: true, driver: 'import', imported: { kind: 'wfn' }, steps: [st] },
      events: [], files: { 'orbitals.wfn': String(text).replace(/\r/g, ''), 'final.xyz': xyzText(p.atoms, title) },
      notes: ['Bu dosya yalnız dolu orbitalleri içerir: boş orbitaller (LUMO ve üstü) gösterilemez'],
    };
  }

  /** Hacim verisi: atomlar ve tek bir yüzey; türü açıklama satırlarından ve orbital kimliğinden tahmin edilir. */
  function fromCube(name, text, opts) {
    const C = CUBE();
    const c = C.parse(text);
    if (!c.atoms.length) throw new Error('Hacim verisinde atom yok');
    const atoms = c.atoms.map((a) => [EL[a.z - 1] || 'X', a.x * B, a.y * B, a.zc * B]);
    const desc = `${c.title} ${c.comment}`.toLowerCase();
    let item;
    if (c.ids && c.ids.length) item = `mo:${Math.max(0, Math.round(c.ids[0]) - 1)}`;
    else if (/spin/.test(desc)) item = 'spin';
    else if (/potential|potansiyel|\besp\b/.test(desc)) item = 'esp';
    else if (/homo/.test(desc) && !/lumo/.test(desc)) item = 'homo';
    else if (/lumo/.test(desc) && !/homo/.test(desc)) item = 'lumo';
    else if (/orbital|\bmo\b/.test(desc)) item = 'homo';
    else item = 'density';
    const cname = C.nameFromItem(item);
    const stats = C.stats(c);
    const Z = c.atoms.reduce((s, a) => s + a.z, 0);
    const st = {
      type: 'sp', ok: true, imported: true, level: { method: 'external', basis: '' }, method_label: 'Hacim verisi',
      atoms, natoms: atoms.length, charge: 0, mult: Z % 2 ? 2 : 1, files: [],
      cubes: [{
        name: cname, item, kind: C.kindOf(item), label: [c.title, c.comment].filter(Boolean).join(' · ').slice(0, 160) || 'Hacim verisi',
        min: stats.min, max: stats.max, grid: { origin_bohr: c.origin, spacing_bohr: c.axes.map((ax) => Math.hypot(...ax)), n: c.n }, imported: true, source: String(name || '').slice(0, 120),
      }],
      geometry: 'final.xyz',
    };
    const title = opts.title || String(name || '').replace(/\.[^.]+$/, '') || 'Hacim verisi';
    const notes = [`Yüzey türü dosyanın açıklama satırlarından tahmin edildi: ${C.itemLabel(item)}`];
    if (c.nsets > 1) notes.push(`Dosyada ${c.nsets} veri kümesi var; yalnız ilki gösterilir`);
    return {
      job: jobOf(title, atoms, 0, st.mult, st),
      result: { schema: 1, ok: true, driver: 'import', imported: { kind: 'cube' }, steps: [st] },
      events: [], files: { [cname]: String(text).replace(/\r/g, ''), 'final.xyz': xyzText(atoms, title) }, notes,
    };
  }

  /**
   * Dosyayı hesap kaydına çevirir. files: iş klasörüne yazılacak metinler (ad → metin); result.imported.kind biçimi,
   * result.imported.source özgün dosya adını taşır.
   */
  function toRecord(name, text, opts = {}) {
    const d = opts.kind ? { kind: opts.kind } : detect(name, text);
    if (!d) throw Object.assign(new Error('Dosya biçimi tanınmadı'), { code: 'E_FORMAT' });
    const title = opts.title || '';
    let r;
    switch (d.kind) {
      case 'external-log': r = GLOG().toResult(GLOG().parse(text), { title }); break;
      case 'external-out': r = ORCA().toResult(ORCA().parse(text), { title }); break;
      case 'external-fchk': r = FCHK().toResult(FCHK().parse(text), { title }); break;
      case 'molden': r = fromMolden(text, { title }); break;
      case 'wfn': r = fromWfn(text, { title }); break;
      case 'cube': r = fromCube(name, text, { title }); break;
      case 'xyz': r = XYZ().toResult(XYZ().parse(text), { title }); break;
      case 'gjf': throw Object.assign(new Error('Girdi dosyası bir sonuç değildir; kurulum paneline yükleyin'), { code: 'E_FORMAT' });
      default: throw Object.assign(new Error('Dosya biçimi tanınmadı'), { code: 'E_FORMAT' });
    }
    const src = String(name || '').replace(/^.*[\\/]/, '').slice(0, 160);
    r.result.imported = { ...(r.result.imported || {}), kind: d.kind, source: src };
    // Programların öntanımlı başlıkları (boş başlık kartı vb.) yerine dosya adı
    if (!title && src && (!String(r.job.title || '').trim() || GENERIC_TITLE.test(String(r.job.title).trim()))) r.job.title = src.replace(/\.[^.]+$/, '');
    r.events = r.events || [];
    r.files = r.files || {};
    r.notes = r.notes || [];
    if (r.notes.length) r.result.imported.notes = r.notes.slice(0, 20).map((n) => String(n).slice(0, 500));
    delete r.wavefunction;
    return { kind: d.kind, label: LABELS[d.kind], ...r };
  }

  /** Kaydın yüzey üretimi için dalga fonksiyonu dosyası (orbital dosyası ya da .wfn) varsa adı ve türü. */
  function wavefunctionSource(result) {
    const steps = (result && result.steps) || [];
    for (let i = steps.length - 1; i >= 0; i--) {
      const s = steps[i];
      if (s && s.orbitals_file) return { name: s.orbitals_file, kind: 'molden' };
      if (s && s.wfn_file) return { name: s.wfn_file, kind: 'wfn' };
    }
    return null;
  }

  const label = (kind, lang = 'tr') => (lang === 'en' ? LABELS_EN : LABELS)[kind] || kind;

  const api = { detect, toRecord, wavefunctionSource, label, LABELS, LABELS_EN, EXTENSIONS, looksLikeCube, looksLikeXyz, looksLikeGjf };
  M3D.QmImport = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
