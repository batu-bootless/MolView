/*
 * Biçim dönüştürücü: molekül geometrisini bir biçimden okuyup ötekine yazar.
 *
 * read(name, text) → { atoms: [[El, x, y, z]] Å, charge, mult, title, from }
 *   Okunan: xyz (çok çerçeveliyse son kare), Z-matris, harici program girdisi (.gjf/.com), harici program
 *   çıktısı ve diğer kuantum programı çıktısı (son geometri), biçimlendirilmiş ara dosya, orbital dosyası,
 *   dalga fonksiyonu dosyası, hacim verisi, MDL mol/sdf (ilk kayıt), PDB (ATOM/HETATM).
 * write(fmt, mol, {model}) → { text, ext, notes }
 *   fmt: 'xyz' | 'zmat' | 'gjf' | 'gjf-zmat' | 'mol' | 'sdf' | 'pdb'
 *   mol ve sdf'de bağlar kovalent yarıçaplardan (1,15 × toplam) çıkarılır; bağ dereceleri 1 yazılır.
 *
 * DOM kullanmaz; birim testleri doğrudan sınar.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const req = (g, p) => M3D[g] || (typeof require === 'function' ? require(p) : null);
  const ZM = () => req('ZMat', './zmat.js');
  const GJF = () => req('Gjf', './gjf.js');
  const XYZ = () => req('Xyz', './xyz.js');
  const IMP = () => req('QmImport', './importer.js');

  const EL = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr '
    + 'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta '
    + 'W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn').split(' ');
  // Kovalent yarıçaplar (Å), Cordero ve ark., Dalton Trans. 2008, 2832 (sp³ C; yüksek spinli Mn, Fe, Co)
  const RCOV = [0.31, 0.28, 1.28, 0.96, 0.84, 0.76, 0.71, 0.66, 0.57, 0.58, 1.66, 1.41, 1.21, 1.11, 1.07, 1.05, 1.02, 1.06,
    2.03, 1.76, 1.70, 1.60, 1.53, 1.39, 1.61, 1.52, 1.50, 1.24, 1.32, 1.22, 1.22, 1.20, 1.19, 1.20, 1.20, 1.16,
    2.20, 1.95, 1.90, 1.75, 1.64, 1.54, 1.47, 1.46, 1.42, 1.39, 1.45, 1.44, 1.42, 1.39, 1.39, 1.38, 1.39, 1.40,
    2.44, 2.15, 2.07, 2.04, 2.03, 2.01, 1.99, 1.98, 1.98, 1.96, 1.94, 1.92, 1.92, 1.89, 1.90, 1.87, 1.87, 1.75,
    1.70, 1.62, 1.51, 1.44, 1.41, 1.36, 1.36, 1.32, 1.45, 1.46, 1.48, 1.40, 1.50, 1.50];
  const rcov = (el) => RCOV[EL.indexOf(el)] || 1.5;
  const normEl = (t) => {
    const s = String(t || '').replace(/[^A-Za-z]/g, '');
    if (!s) return null;
    const e = s.length > 1 ? s[0].toUpperCase() + s[1].toLowerCase() : s.toUpperCase();
    if (EL.includes(e)) return e;
    const e1 = s[0].toUpperCase();
    return EL.includes(e1) ? e1 : null;
  };

  const FORMATS = {
    xyz: { ext: 'xyz', label: 'Kartezyen koordinatlar (.xyz)' },
    zmat: { ext: 'zmat', label: 'Z-matris (.zmat)' },
    gjf: { ext: 'gjf', label: 'Harici kuantum programı girdisi, Kartezyen (.gjf)' },
    'gjf-zmat': { ext: 'gjf', label: 'Harici kuantum programı girdisi, Z-matris (.gjf)' },
    mol: { ext: 'mol', label: 'MDL mol dosyası (.mol)' },
    sdf: { ext: 'sdf', label: 'Yapı veri dosyası (.sdf)' },
    pdb: { ext: 'pdb', label: 'Protein veri bankası biçimi (.pdb)' },
  };

  const ext = (name) => (/\.([^.\\/]+)$/.exec(String(name || '')) || [])[1]?.toLowerCase() || '';

  function readMol(text) {
    const L = String(text).replace(/\r/g, '').split('\n');
    const title = (L[0] || '').trim();
    const c = L[3] || '';
    if (/V3000/.test(c)) {
      const atoms = [];
      let on = false;
      for (const l of L) {
        if (/M\s+V30 BEGIN ATOM/.test(l)) { on = true; continue; }
        if (/M\s+V30 END ATOM/.test(l)) break;
        if (on) {
          const t = l.replace(/^M\s+V30\s+/, '').trim().split(/\s+/);
          const el = normEl(t[1]);
          if (el) atoms.push([el, Number(t[2]), Number(t[3]), Number(t[4])]);
        }
      }
      return { atoms, title };
    }
    const n = parseInt(c.slice(0, 3), 10);
    if (!(n > 0)) throw new Error('mol dosyasının sayım satırı okunamadı');
    const atoms = [];
    let charge = 0;
    for (let i = 0; i < n; i++) {
      const l = L[4 + i] || '';
      const el = normEl(l.slice(31, 34).trim());
      if (!el) throw new Error(`mol dosyasında ${i + 1}. atom okunamadı`);
      atoms.push([el, Number(l.slice(0, 10)), Number(l.slice(10, 20)), Number(l.slice(20, 30))]);
      const cc = parseInt(l.slice(36, 39), 10);
      if (cc > 0 && cc < 8 && cc !== 4) charge += 4 - cc;
    }
    let chg = null;
    for (const l of L) {
      if (/^M {2}END/.test(l)) break;
      if (/^M {2}CHG/.test(l)) {
        const t = l.slice(6).trim().split(/\s+/).map(Number);
        chg = chg || 0;
        for (let k = 2; k < t.length; k += 2) chg += Number.isFinite(t[k]) ? t[k] : 0;
      }
    }
    return { atoms, title, charge: chg != null ? chg : charge };
  }

  function readPdb(text) {
    const atoms = [];
    let title = '';
    for (const l of String(text).replace(/\r/g, '').split('\n')) {
      if (/^(TITLE|COMPND)/.test(l) && !title) title = l.slice(10).trim();
      if (/^ENDMDL/.test(l) && atoms.length) break;
      if (!/^(ATOM {2}|HETATM)/.test(l)) continue;
      const nm = l.slice(12, 16);
      // Öğe sütunu yoksa atom adının ilk iki sütunu: boşluk ya da rakamla başlıyorsa tek harfli öğe
      const el = normEl(l.slice(76, 78).trim()) || (/^[\s\d]/.test(nm) ? normEl(nm[1]) : normEl(nm.slice(0, 2)));
      if (!el) continue;
      atoms.push([el, Number(l.slice(30, 38)), Number(l.slice(38, 46)), Number(l.slice(46, 54))]);
    }
    return { atoms, title };
  }

  /** Dosyadan geometri. */
  function read(name, text) {
    const e = ext(name);
    const s = String(text || '');
    const base = String(name || '').replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
    let out = null;
    const molLike = /V[23]000/.test((s.replace(/\r/g, '').split('\n')[3] || ''));
    if (e === 'mol' || e === 'sdf' || e === 'sd' || molLike) out = { ...readMol(s.split(/^\$\$\$\$/m)[0]), from: 'mol' };
    else if (e === 'pdb' || e === 'ent' || (!e && /^(ATOM {2}|HETATM)/m.test(s))) out = { ...readPdb(s), from: 'pdb' };
    else if (e === 'zmat' || e === 'zmt') {
      const z = ZM().parse(s);
      out = { atoms: z.atoms, from: 'zmat', warnings: z.warnings };
    } else {
      const d = IMP().detect(name, s);
      if (d && d.kind === 'gjf') {
        const j = GJF().parse(s).jobs[0];
        if (!j.atoms.length) throw new Error('Girdi dosyasında molekül yok');
        out = { atoms: j.atoms, charge: j.charge, mult: j.mult, title: j.title, from: 'gjf' };
      } else if (d && d.kind === 'xyz') {
        const p = XYZ().parse(s);
        const f = p.frames[p.frames.length - 1];
        out = { atoms: f.atoms, title: f.comment, from: 'xyz', frames: p.frames.length };
      } else if (d) {
        const r = IMP().toRecord(name, s, { kind: d.kind });
        const steps = r.result.steps || [];
        const last = [...steps].reverse().find((x) => Array.isArray(x.atoms) && x.atoms.length);
        const atoms = last ? last.atoms : r.job.molecule.atoms;
        out = { atoms, charge: r.job.molecule.charge, mult: r.job.molecule.mult, title: r.job.title, from: d.kind };
      } else {
        // Uzantısız düz metin: Z-matris olabilir
        const lines = s.replace(/\r/g, '').split('\n');
        if (ZM().looksLikeZmatrix(lines)) {
          const z = ZM().parse(s);
          out = { atoms: z.atoms, from: 'zmat', warnings: z.warnings };
        }
      }
    }
    if (!out || !Array.isArray(out.atoms) || !out.atoms.length) throw Object.assign(new Error('Dosyadan geometri okunamadı'), { code: 'E_FORMAT' });
    out.atoms = out.atoms.map((a) => [String(a[0]), Number(a[1]), Number(a[2]), Number(a[3])]);
    if (out.atoms.some((a) => !a.slice(1).every(Number.isFinite))) throw Object.assign(new Error('Koordinatlar geçersiz'), { code: 'E_FORMAT' });
    out.charge = Number.isFinite(out.charge) ? out.charge : 0;
    out.mult = Number.isFinite(out.mult) && out.mult > 0 ? out.mult : null;
    out.title = String(out.title || '').trim() || base || 'MolView';
    return out;
  }

  /** Kovalent yarıçaplardan bağlar ([i, j], i < j). */
  function bondsOf(atoms, factor = 1.15) {
    const n = atoms.length;
    const out = [];
    for (let i = 0; i < n; i++) {
      const ri = rcov(atoms[i][0]);
      for (let j = i + 1; j < n; j++) {
        const dx = atoms[i][1] - atoms[j][1];
        const dy = atoms[i][2] - atoms[j][2];
        const dz = atoms[i][3] - atoms[j][3];
        const lim = factor * (ri + rcov(atoms[j][0]));
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > 0.16 && d2 <= lim * lim) out.push([i, j]);
      }
    }
    return out;
  }

  const f4 = (v, w) => v.toFixed(4).padStart(w);
  function writeMol(mol) {
    const atoms = mol.atoms;
    if (atoms.length > 999) throw new Error('mol dosyası en çok 999 atom taşır');
    const bonds = bondsOf(atoms);
    if (bonds.length > 999) throw new Error('mol dosyası en çok 999 bağ taşır');
    const L = [String(mol.title || 'MolView').slice(0, 80), '  MolView         3D', ''];
    L.push(`${String(atoms.length).padStart(3)}${String(bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`);
    for (const a of atoms) L.push(`${f4(a[1], 10)}${f4(a[2], 10)}${f4(a[3], 10)} ${a[0].padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`);
    for (const [i, j] of bonds) L.push(`${String(i + 1).padStart(3)}${String(j + 1).padStart(3)}  1  0  0  0  0`);
    if (mol.charge) L.push(`M  CHG  1${String(1).padStart(4)}${String(mol.charge).padStart(4)}`);
    L.push('M  END');
    return L.join('\n') + '\n';
  }

  function writePdb(mol) {
    const L = [`COMPND    ${String(mol.title || 'MolView').slice(0, 60)}`];
    const count = {};
    mol.atoms.forEach((a, i) => {
      count[a[0]] = (count[a[0]] || 0) + 1;
      const name = `${a[0]}${count[a[0]]}`.slice(0, 4);
      const nm = a[0].length === 1 && name.length < 4 ? ` ${name.padEnd(3)}` : name.padEnd(4);
      L.push(`HETATM${String(i + 1).padStart(5)} ${nm} MOL A   1    ${a[1].toFixed(3).padStart(8)}${a[2].toFixed(3).padStart(8)}${a[3].toFixed(3).padStart(8)}  1.00  0.00          ${a[0].toUpperCase().padStart(2)}`);
    });
    for (const [i, j] of bondsOf(mol.atoms)) {
      L.push(`CONECT${String(i + 1).padStart(5)}${String(j + 1).padStart(5)}`);
    }
    L.push('END');
    return L.join('\n') + '\n';
  }

  /**
   * @param {string} fmt
   * @param {{atoms: Array, charge?: number, mult?: number, title?: string}} mol
   * @param {{model?: object}} o  harici girdi için kurulum modeli (yoksa HF/STO-3G tek nokta)
   */
  function write(fmt, mol, o = {}) {
    const F = FORMATS[fmt];
    if (!F) throw new Error(`Bilinmeyen biçim: ${fmt}`);
    const atoms = mol.atoms;
    const notes = [];
    let text;
    if (fmt === 'xyz') text = XYZ().write([{ atoms, comment: mol.title || '' }]);
    else if (fmt === 'zmat') text = ZM().write(atoms.map((a) => [a[0], +a[1], +a[2], +a[3]]), { variables: true }) + '\n';
    else if (fmt === 'gjf' || fmt === 'gjf-zmat') {
      const model = o.model || { method: 'hf', basis: 'sto-3g', jobType: 'sp', ref: 'auto' };
      const r = GJF().write({ model, atoms, title: mol.title, charge: mol.charge || 0, mult: mol.mult || 1, zmatrix: fmt === 'gjf-zmat' });
      text = r.text;
      for (const u of r.unsupported) notes.push(u.msg);
      notes.push(...r.notes);
      if (!o.model) notes.push('Anahtar kelime satırı örnektir (HF/STO-3G tek nokta); programda çalıştırmadan önce düzenleyin');
    } else if (fmt === 'mol') { text = writeMol(mol); notes.push('Bağlar atomlar arası uzaklıktan çıkarıldı; bağ dereceleri tekli yazıldı'); }
    else if (fmt === 'sdf') { text = `${writeMol(mol)}$$$$\n`; notes.push('Bağlar atomlar arası uzaklıktan çıkarıldı; bağ dereceleri tekli yazıldı'); }
    else if (fmt === 'pdb') text = writePdb(mol);
    return { text, ext: F.ext, notes };
  }

  const api = { read, write, bondsOf, FORMATS, readMol, readPdb, rcov, EL };
  M3D.QmConvert = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
