/*
 * Yörünge, topoloji ve geliştirilmiş örnekleme dosyalarını okur (saf; DOM ve ağ yok, Web Worker'da ve Node'da çalışır).
 * Bütün dosyalar güvenilmeyen veri sayılır: hiçbir içerik çalıştırılmaz, sayılar ve boylar denetlenir, bozuk dosya açık bir
 * hata iletisiyle reddedilir. Konumlar Å, zaman ps, enerji kJ/mol olarak verilir.
 *
 *   source(File|Blob|ArrayBuffer|Uint8Array|{size, read}, ad)   parça parça okunan kaynak
 *   topology(metin|kaynak, ad)     → { format, atoms:[{index, atom, resn, resi, chain, elem, mass, hetflag, x, y, z}], bonds, box, hasXYZ, warnings }
 *   trajectory(kaynak, {ad, top, onProgress, signal}) → { format, nAtoms, nFrames, hasBox, hasTime, warnings, frame(i) → {xyz, box, time, step} }
 *   validate(top, traj)            → { ok, issues:[{level:'error'|'warn'|'info', code, msg}] }
 *   table(metin)                   sütunlu sayısal dosya (COLVAR, xvg, CSV): { fields, cols, set, n }
 *   hills(metin)                   metadinamik tepeleri; windows(metin) şemsiye pencere listesi; abf(gradyan, sayım)
 *
 * Yörünge: DCD, XTC, TRR, NetCDF (klasik), çok modelli PDB, çok kareli GRO ve XYZ.
 * Topoloji: PDB, mmCIF, GRO, PSF, PRMTOP, XYZ. TPR ikili ve sürüme bağlı olduğundan okunmaz (GRO ya da PDB'ye dönüştürülür).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const MAX_ATOMS = 5e6;
  const MAX_FRAMES = 5e6;
  const WINDOW = 4 * 1024 * 1024;
  const AKMA_PS = 0.04888821; // DCD zaman birimi

  class FelError extends Error { constructor(msg, code = 'E_FORMAT') { super(msg); this.name = 'FelError'; this.code = code; } }
  const fail = (msg, code) => { throw new FelError(msg, code); };

  // Element: [kovalent yarıçap Å, kütle u]
  const EL = {
    H: [0.31, 1.008], D: [0.31, 2.014], HE: [0.28, 4.0026], LI: [1.28, 6.94], BE: [0.96, 9.0122], B: [0.84, 10.81], C: [0.76, 12.011], N: [0.71, 14.007], O: [0.66, 15.999], F: [0.57, 18.998], NE: [0.58, 20.18],
    NA: [1.66, 22.99], MG: [1.41, 24.305], AL: [1.21, 26.982], SI: [1.11, 28.085], P: [1.07, 30.974], S: [1.05, 32.06], CL: [1.02, 35.45], AR: [1.06, 39.95], K: [2.03, 39.098], CA: [1.76, 40.078],
    SC: [1.7, 44.956], TI: [1.6, 47.867], V: [1.53, 50.942], CR: [1.39, 51.996], MN: [1.5, 54.938], FE: [1.42, 55.845], CO: [1.38, 58.933], NI: [1.24, 58.693], CU: [1.32, 63.546], ZN: [1.22, 65.38], GA: [1.22, 69.723], GE: [1.2, 72.63], AS: [1.19, 74.922], SE: [1.2, 78.971], BR: [1.2, 79.904], KR: [1.16, 83.798],
    RB: [2.2, 85.468], SR: [1.95, 87.62], Y: [1.9, 88.906], ZR: [1.75, 91.224], MO: [1.54, 95.95], RU: [1.46, 101.07], RH: [1.42, 102.91], PD: [1.39, 106.42], AG: [1.45, 107.87], CD: [1.44, 112.41], SN: [1.39, 118.71], TE: [1.38, 127.6], I: [1.39, 126.9], XE: [1.4, 131.29], CS: [2.44, 132.91], BA: [2.15, 137.33],
    W: [1.62, 183.84], RE: [1.51, 186.21], OS: [1.44, 190.23], IR: [1.41, 192.22], PT: [1.36, 195.08], AU: [1.36, 196.97], HG: [1.32, 200.59], PB: [1.46, 207.2], BI: [1.48, 208.98],
  };
  const Z = [null, 'H', 'HE', 'LI', 'BE', 'B', 'C', 'N', 'O', 'F', 'NE', 'NA', 'MG', 'AL', 'SI', 'P', 'S', 'CL', 'AR', 'K', 'CA', 'SC', 'TI', 'V', 'CR', 'MN', 'FE', 'CO', 'NI', 'CU', 'ZN', 'GA', 'GE', 'AS', 'SE', 'BR', 'KR'];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  const AMINO = new Set('ALA ARG ASN ASP CYS GLN GLU GLY HIS ILE LEU LYS MET PHE PRO SER THR TRP TYR VAL ASH GLH HID HIE HIP HSD HSE HSP CYX CYM LYN MSE SEC ACE NME NMA NH2 DA DC DG DT A C G U RA RC RG RU'.split(' '));
  const IONS = new Set('NA CL K MG CA ZN FE MN CU CO NI CD LI RB CS BR SOD CLA POT CES CAL ZN2 CAB NA+ CL- K+ MG2 CA2 IOD'.split(' '));
  const ION_EL = { SOD: 'NA', CLA: 'CL', POT: 'K', CES: 'CS', CAL: 'CA', ZN2: 'ZN', 'NA+': 'NA', 'CL-': 'CL', 'K+': 'K', MG2: 'MG', CA2: 'CA', IOD: 'I', CAB: 'CA' };
  const WATER = new Set(['HOH', 'WAT', 'H2O', 'DOD', 'TIP3', 'TIP', 'SOL', 'TIP4', 'SPC', 'SPCE', 'T3P', 'T4P']);

  /** Atom adından element: "CA" proteinde karbon, iyon kalıntısında kalsiyumdur. */
  function guessElement(name, resn) {
    const r = String(resn || '').toUpperCase().trim();
    const s = String(name || '').toUpperCase().trim();
    if (IONS.has(r) && (r === s || ION_EL[s] || ION_EL[r] === s || /^[A-Z]{1,2}$/.test(s))) return cap(ION_EL[r] || ION_EL[s] || (EL[s] ? s : r));
    const n = s.replace(/^[0-9'"*]+/, '').replace(/[^A-Z].*$/, '');
    if (!n) return 'X';
    if (AMINO.has(r) || WATER.has(r)) return n.startsWith('SE') && r !== 'SER' ? 'Se' : n[0] === 'M' ? 'X' : cap(EL[n[0]] ? n[0] : 'X');
    if (n.length > 1 && EL[n.slice(0, 2)] && ['CL', 'BR', 'NA', 'MG', 'ZN', 'FE', 'SI', 'SE', 'LI', 'MN', 'CU', 'NI'].includes(n.slice(0, 2))) return cap(n.slice(0, 2));
    return EL[n[0]] ? n[0] : 'X';
  }
  const massOf = (el) => (EL[String(el).toUpperCase()] || [0, 12])[1];
  const isIon = (r) => IONS.has(String(r).toUpperCase());
  const atomRec = (i, name, resn, resi, chain, el, x, y, z, het) => ({
    index: i, serial: i + 1, atom: name, resn, resi, chain: chain || '', elem: el, mass: massOf(el), x, y, z,
    hetflag: het != null ? het : !!resn && !AMINO.has(String(resn).toUpperCase()),
  });

  /* ---------- kaynak ---------- */
  function source(raw, name = '') {
    if (raw && raw.__felSource) return raw;
    const nm = name || (raw && raw.name) || '';
    let size; let get;
    if (raw instanceof ArrayBuffer) raw = new Uint8Array(raw);
    if (ArrayBuffer.isView(raw)) {
      const u = raw instanceof Uint8Array ? raw : new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
      return { __felSource: true, name: nm, size: u.length, memory: u, bytes: async (o, n) => { if (o < 0 || o + n > u.length) fail('Dosya beklenenden kısa (yarım kalmış kare).', 'E_TRUNCATED'); return u.subarray(o, o + n); } };
    }
    if (typeof raw === 'string') return source(new TextEncoder().encode(raw), nm);
    if (raw && typeof raw.slice === 'function' && typeof raw.size === 'number') { size = raw.size; get = async (o, n) => new Uint8Array(await raw.slice(o, o + n).arrayBuffer()); } else if (raw && typeof raw.read === 'function') { size = raw.size; get = raw.read.bind(raw); } else fail('Dosya okunamadı.', 'E_SOURCE');
    let win = null; let at = 0;
    return {
      __felSource: true, name: nm, size,
      /** ahead: arkası da okunacaksa büyük pencere (sıralı tarama). */
      async bytes(o, n, ahead = true) {
        if (o < 0 || o + n > size) fail('Dosya beklenenden kısa (yarım kalmış kare).', 'E_TRUNCATED');
        if (win && o >= at && o + n <= at + win.length) return win.subarray(o - at, o - at + n);
        const want = Math.min(size - o, ahead ? Math.max(n, WINDOW) : Math.max(n, 4096));
        win = await get(o, want);
        at = o;
        if (win.length < n) fail('Dosya okunamadı ya da okuma sırasında değişti.', 'E_SOURCE');
        return win.subarray(0, n);
      },
    };
  }
  const view = (u) => new DataView(u.buffer, u.byteOffset, u.byteLength);
  const text = async (s) => new TextDecoder('utf-8').decode(await s.bytes(0, s.size));
  const lower = (n) => String(n || '').toLowerCase();
  const ext = (n) => { const m = /\.([a-z0-9]+)$/.exec(lower(n).replace(/\.(gz|bz2)$/, '')); return m ? m[1] : ''; };
  const check = (signal) => { if (signal && signal.aborted) fail('İşlem iptal edildi.', 'E_ABORT'); };

  /* ---------- hücre ---------- */
  /** a, b, c, α, β, γ → satır vektörleri (Å); hepsi sıfırsa null. */
  function cellFrom(a, b, c, al = 90, be = 90, ga = 90) {
    if (![a, b, c, al, be, ga].every(Number.isFinite) || a <= 1e-3 || b <= 1e-3 || c <= 1e-3) return null;
    if (a === 1 && b === 1 && c === 1) return null; // elektron mikroskopisi ve NMR dosyalarındaki göstermelik hücre
    const r = Math.PI / 180;
    if (Math.abs(al - 90) < 1e-4 && Math.abs(be - 90) < 1e-4 && Math.abs(ga - 90) < 1e-4) return [a, 0, 0, 0, b, 0, 0, 0, c];
    const [ca, cb, cg, sg] = [Math.cos(al * r), Math.cos(be * r), Math.cos(ga * r), Math.sin(ga * r)];
    const cx = c * cb; const cy = (c * (ca - cb * cg)) / sg;
    const cz2 = c * c - cx * cx - cy * cy;
    return cz2 > 0 ? [a, 0, 0, b * cg, b * sg, 0, cx, cy, Math.sqrt(cz2)] : null;
  }
  const volume = (h) => Math.abs(h[0] * (h[4] * h[8] - h[5] * h[7]) - h[1] * (h[3] * h[8] - h[5] * h[6]) + h[2] * (h[3] * h[7] - h[4] * h[6]));
  const okBox = (h) => (h && h.every(Number.isFinite) && volume(h) > 1e-3 ? h : null);

  /* ---------- topoloji ---------- */
  const num = (s) => { const v = parseFloat(s); return Number.isFinite(v) ? v : NaN; };
  const int = (s) => { const v = parseInt(s, 10); return Number.isFinite(v) ? v : 0; };
  function need(atoms, what) {
    if (!atoms.length) fail(`${what} dosyasında atom bulunamadı.`, 'E_EMPTY');
    if (atoms.length > MAX_ATOMS) fail('Atom sayısı sınırın üstünde.', 'E_LIMIT');
    return atoms;
  }

  function pdbAtoms(lines) {
    const atoms = [];
    for (const l of lines) {
      const k = l.slice(0, 6);
      if (k !== 'ATOM  ' && k !== 'HETATM') continue;
      const alt = l[16];
      if (alt && alt !== ' ' && alt !== 'A' && alt !== '1') continue; // tek konum: ilk seçenek
      const name = l.slice(12, 16).trim();
      const resn = l.slice(17, 21).trim();
      const e = l.slice(76, 78).trim().replace(/[^A-Za-z]/g, '');
      const el = e && EL[e.toUpperCase()] ? cap(e) : guessElement(name, resn);
      atoms.push(atomRec(atoms.length, name, resn, int(l.slice(22, 26)), l[21] === ' ' || l[21] === undefined ? '' : l[21], el, num(l.slice(30, 38)), num(l.slice(38, 46)), num(l.slice(46, 54)), k === 'HETATM'));
      if (l.length > 72 && !atoms[atoms.length - 1].chain) atoms[atoms.length - 1].chain = l.slice(72, 76).trim();
    }
    return atoms;
  }
  const cryst = (l) => cellFrom(num(l.slice(6, 15)), num(l.slice(15, 24)), num(l.slice(24, 33)), num(l.slice(33, 40)), num(l.slice(40, 47)), num(l.slice(47, 54)));
  function topPDB(t) {
    const lines = t.split(/\r?\n/);
    const end = lines.findIndex((l) => l.startsWith('ENDMDL') || (l.startsWith('END') && l.trim() === 'END'));
    const first = end > 0 && lines.slice(0, end).some((l) => /^(ATOM  |HETATM)/.test(l)) ? lines.slice(0, end) : lines;
    const atoms = need(pdbAtoms(first), 'PDB');
    const c = lines.find((l) => l.startsWith('CRYST1'));
    const serial = new Map();
    let k = 0;
    for (const l of first) if (/^(ATOM  |HETATM)/.test(l) && !(l[16] && l[16] !== ' ' && l[16] !== 'A' && l[16] !== '1')) serial.set(l.slice(6, 11).trim(), k++);
    const bonds = [];
    for (const l of lines) {
      if (!l.startsWith('CONECT')) continue;
      const a = serial.get(l.slice(6, 11).trim());
      for (let p = 11; p < 31 && p < l.length; p += 5) { const b = serial.get(l.slice(p, p + 5).trim()); if (a != null && b != null && a < b) bonds.push([a, b]); }
    }
    return { format: 'PDB', atoms, conect: bonds, box: c ? cryst(c) : null, hasXYZ: atoms.every((a) => Number.isFinite(a.x)) };
  }

  function cifTokens(line) {
    const out = [];
    const re = /'((?:[^']|'(?=\S))*)'(?=\s|$)|"((?:[^"]|"(?=\S))*)"(?=\s|$)|(\S+)/g;
    for (let m; (m = re.exec(line));) out.push(m[1] != null ? m[1] : m[2] != null ? m[2] : m[3]);
    return out;
  }
  function topCIF(t) {
    const lines = t.split(/\r?\n/);
    const keys = [];
    const atoms = [];
    let on = false;
    let model = null;
    const cell = {};
    let models = 1;
    for (const l of lines) {
      const c = /^_cell\.(length_[abc]|angle_(?:alpha|beta|gamma))\s+(\S+)/.exec(l);
      if (c) { cell[c[1]] = num(c[2]); continue; }
      if (l.startsWith('_atom_site.')) { keys.push(l.trim().split(/\s+/)[0].slice(11)); on = true; continue; }
      if (!on) continue;
      if (!l.trim() || l[0] === '#' || l.startsWith('loop_') || l[0] === '_') { if (atoms.length) on = false; continue; }
      const f = cifTokens(l);
      if (f.length < keys.length) continue;
      const g = (k) => { const i = keys.indexOf(k); const v = i < 0 ? '' : f[i]; return v === '?' || v === '.' ? '' : v; };
      const m = g('pdbx_PDB_model_num') || '1';
      if (model == null) model = m;
      if (m !== model) { models++; model = m; }
      if (models > 1) continue;
      const alt = g('label_alt_id');
      if (alt && alt !== 'A' && alt !== '1') continue;
      const name = g('auth_atom_id') || g('label_atom_id'); const resn = g('auth_comp_id') || g('label_comp_id');
      const e = g('type_symbol');
      atoms.push(atomRec(atoms.length, name, resn, int(g('auth_seq_id') || g('label_seq_id')), g('auth_asym_id') || g('label_asym_id'), e && EL[e.toUpperCase()] ? cap(e) : guessElement(name, resn), num(g('Cartn_x')), num(g('Cartn_y')), num(g('Cartn_z')), g('group_PDB') === 'HETATM'));
    }
    need(atoms, 'mmCIF');
    return { format: 'mmCIF', atoms, box: cellFrom(cell.length_a, cell.length_b, cell.length_c, cell.angle_alpha, cell.angle_beta, cell.angle_gamma), hasXYZ: true };
  }

  const groBox = (l) => {
    const v = l.trim().split(/\s+/).map((x) => num(x) * 10);
    if (v.length < 3 || v.some((x) => !Number.isFinite(x))) return null;
    return okBox(v.length >= 9 ? [v[0], v[3], v[4], v[5], v[1], v[6], v[7], v[8], v[2]] : [v[0], 0, 0, 0, v[1], 0, 0, 0, v[2]]);
  };
  /** GRO sütunları: konum alanının genişliği ondalık noktaların arasından bulunur. */
  function groWidth(l) { const a = l.indexOf('.', 20); const b = l.indexOf('.', a + 1); return a > 0 && b > a ? b - a : 8; }
  function topGRO(t) {
    const lines = t.split(/\r?\n/);
    const n = int(lines[1]);
    if (!(n > 0) || lines.length < n + 3) fail('GRO dosyası yarım ya da atom sayısı okunamadı.');
    const w = groWidth(lines[2]);
    const atoms = [];
    for (let i = 0; i < n; i++) {
      const l = lines[i + 2];
      const resn = l.slice(5, 10).trim(); const name = l.slice(10, 15).trim();
      atoms.push(atomRec(i, name, resn, int(l.slice(0, 5)), '', guessElement(name, resn), num(l.slice(20, 20 + w)) * 10, num(l.slice(20 + w, 20 + 2 * w)) * 10, num(l.slice(20 + 2 * w, 20 + 3 * w)) * 10));
    }
    return { format: 'GRO', atoms: need(atoms, 'GRO'), box: groBox(lines[n + 2]), hasXYZ: atoms.every((a) => Number.isFinite(a.x)) };
  }

  function topPSF(t) {
    const lines = t.split(/\r?\n/);
    const at = (re) => lines.findIndex((l) => re.test(l));
    const s = at(/!NATOM/);
    if (s < 0) fail('PSF dosyasında atom bölümü yok.');
    const n = int(lines[s]);
    const atoms = [];
    for (let i = 1; i <= n; i++) {
      const f = (lines[s + i] || '').trim().split(/\s+/);
      if (f.length < 8) fail('PSF dosyası yarım: atom satırı eksik.', 'E_TRUNCATED');
      const mass = num(f[7]);
      let el = guessElement(f[4], f[3]);
      if (mass > 0) { let best = el; let d = Math.abs(massOf(el) - mass); for (const [k, v] of Object.entries(EL)) { const e = Math.abs(v[1] - mass); if (e < d - 0.3) { d = e; best = cap(k); } } el = best; }
      const a = atomRec(i - 1, f[4], f[3], int(f[2]), f[1], el, NaN, NaN, NaN);
      if (mass > 0) a.mass = mass;
      a.charge = num(f[6]);
      atoms.push(a);
    }
    const b = at(/!NBOND/);
    const bonds = [];
    if (b >= 0) {
      const m = int(lines[b]);
      for (let i = b + 1; i < lines.length && bonds.length < m; i++) { const f = lines[i].trim().split(/\s+/).map(Number); for (let k = 0; k + 1 < f.length; k += 2) if (f[k] >= 1 && f[k + 1] >= 1 && f[k] <= n && f[k + 1] <= n) bonds.push([f[k] - 1, f[k + 1] - 1]); }
    }
    return { format: 'PSF', atoms: need(atoms, 'PSF'), bonds, box: null, hasXYZ: false };
  }

  function topPRMTOP(t) {
    const sec = {};
    let key = null; let w = 0;
    for (const l of t.split(/\r?\n/)) {
      if (l.startsWith('%FLAG')) { key = l.slice(5).trim(); sec[key] = []; continue; }
      if (l.startsWith('%FORMAT')) { const m = /\(\s*\d*\s*[aAiIeEfF](\d+)/.exec(l); w = m ? Number(m[1]) : 0; continue; }
      if (!key || l[0] === '%' || !w) continue;
      for (let p = 0; p < l.length; p += w) { const v = l.slice(p, p + w); if (v.trim() || w === 4) sec[key].push(v.trim()); }
    }
    const n = int((sec.POINTERS || [])[0]);
    if (!(n > 0) || !sec.ATOM_NAME) fail('PRMTOP dosyasında atom bölümü yok.');
    const ptr = (sec.RESIDUE_POINTER || ['1']).map(int);
    const atoms = [];
    let r = 0;
    for (let i = 0; i < n; i++) {
      while (r + 1 < ptr.length && i + 1 >= ptr[r + 1]) r++;
      const resn = (sec.RESIDUE_LABEL || [])[r] || '';
      const z = sec.ATOMIC_NUMBER ? int(sec.ATOMIC_NUMBER[i]) : 0;
      const a = atomRec(i, sec.ATOM_NAME[i] || '', resn, r + 1, '', z > 0 && Z[z] ? cap(Z[z]) : guessElement(sec.ATOM_NAME[i], resn), NaN, NaN, NaN);
      if (sec.MASS && num(sec.MASS[i]) > 0) a.mass = num(sec.MASS[i]);
      if (sec.CHARGE) a.charge = num(sec.CHARGE[i]) / 18.2223;
      atoms.push(a);
    }
    const bonds = [];
    for (const k of ['BONDS_INC_HYDROGEN', 'BONDS_WITHOUT_HYDROGEN']) { const b = (sec[k] || []).map(int); for (let i = 0; i + 2 < b.length; i += 3) { const p = [b[i] / 3, b[i + 1] / 3]; if (p.every((v) => Number.isInteger(v) && v >= 0 && v < n)) bonds.push(p); } }
    const bd = (sec.BOX_DIMENSIONS || []).map(num);
    return { format: 'PRMTOP', atoms: need(atoms, 'PRMTOP'), bonds, box: bd.length >= 4 ? cellFrom(bd[1], bd[2], bd[3], bd[0], bd[0], bd[0]) : null, hasXYZ: false };
  }

  function topXYZ(t) {
    const lines = t.split(/\r?\n/);
    const n = int(lines[0]);
    if (!(n > 0) || lines.length < n + 2) fail('XYZ dosyası yarım ya da atom sayısı okunamadı.');
    const atoms = [];
    for (let i = 0; i < n; i++) {
      const f = lines[i + 2].trim().split(/\s+/);
      const e = f[0].replace(/[^A-Za-z]/g, '').toUpperCase();
      const el = /^\d+$/.test(f[0]) ? cap(Z[Number(f[0])] || 'X') : EL[e] ? cap(e) : 'X';
      atoms.push(atomRec(i, `${el}${i + 1}`, '', 0, '', el, num(f[1]), num(f[2]), num(f[3]), false));
    }
    return { format: 'XYZ', atoms: need(atoms, 'XYZ'), box: lattice(lines[1]), hasXYZ: atoms.every((a) => Number.isFinite(a.x)) };
  }
  const lattice = (l) => { const m = /Lattice="([^"]+)"/i.exec(l || ''); const v = m ? m[1].trim().split(/\s+/).map(Number) : []; return v.length === 9 ? okBox(v) : null; };

  /** Bağlar: dosyada yoksa kovalent yarıçaplardan (hücre ızgarasıyla; yalnız ilk yapı üzerinden). */
  function guessBonds(atoms) {
    const C = 3.2;
    const cells = new Map();
    const key = (x, y, z) => `${x},${y},${z}`;
    const q = atoms.map((a) => [Math.floor(a.x / C), Math.floor(a.y / C), Math.floor(a.z / C)]);
    q.forEach((c, i) => { const k = key(...c); const l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); });
    const rad = atoms.map((a) => (EL[a.elem.toUpperCase()] || [0.77])[0]);
    const metal = atoms.map((a) => isIon(a.resn) || rad[a.index] > 1.5);
    const bonds = [];
    for (let i = 0; i < atoms.length; i++) {
      if (metal[i]) continue;
      const a = atoms[i]; const [cx, cy, cz] = q[i];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        for (const j of cells.get(key(cx + dx, cy + dy, cz + dz)) || []) {
          if (j <= i || metal[j]) continue;
          const b = atoms[j];
          if (a.elem === 'H' && b.elem === 'H') { if (!(atoms.length === 2)) continue; }
          const d2 = (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
          const m = rad[i] + rad[j] + 0.4;
          if (d2 > 0.16 && d2 < m * m) bonds.push([i, j]);
        }
      }
    }
    // Hidrojen tek bağ yapar: birden çok aday varsa en yakını kalır
    const best = new Map();
    for (const [i, j] of bonds) for (const [h, o] of [[i, j], [j, i]]) {
      if (atoms[h].elem !== 'H') continue;
      const d = Math.hypot(atoms[h].x - atoms[o].x, atoms[h].y - atoms[o].y, atoms[h].z - atoms[o].z);
      if (!best.has(h) || d < best.get(h)[1]) best.set(h, [o, d]);
    }
    return bonds.filter(([i, j]) => (atoms[i].elem !== 'H' || best.get(i)[0] === j) && (atoms[j].elem !== 'H' || best.get(j)[0] === i));
  }

  const TOP = { pdb: topPDB, ent: topPDB, pdbqt: topPDB, cif: topCIF, mmcif: topCIF, gro: topGRO, psf: topPSF, prmtop: topPRMTOP, parm7: topPRMTOP, top: topPRMTOP, xyz: topXYZ, extxyz: topXYZ };
  async function topology(input, name = '') {
    const src = typeof input === 'string' ? null : source(input, name);
    const nm = name || (src && src.name) || '';
    const e = ext(nm);
    if (e === 'tpr') fail('TPR dosyası okunmaz: ikili ve sürüme bağlı bir biçimdir. Aynı sistemi GRO ya da PDB olarak kaydedip onu seçin.', 'E_UNSUPPORTED');
    if (/\.(gz|bz2|zip)$/i.test(nm)) fail('Sıkıştırılmış dosya: önce açıp içindeki dosyayı seçin.', 'E_UNSUPPORTED');
    const t = src ? await text(src) : input;
    let fn = TOP[e];
    if (e === 'top' && !/%FLAG/.test(t.slice(0, 4000))) fail('Bu TOP dosyası yalnız kuvvet alanı satırları içeriyor; atom listesi için GRO ya da PDB seçin.', 'E_UNSUPPORTED');
    if (!fn) fn = /^%VERSION|%FLAG/m.test(t.slice(0, 500)) ? topPRMTOP : /^PSF/.test(t) ? topPSF : /_atom_site\./.test(t) ? topCIF : /^(ATOM  |HETATM|CRYST1|MODEL|HEADER|REMARK|TITLE)/m.test(t.slice(0, 5000)) ? topPDB : /^\s*\d+\s*$/.test(t.split(/\r?\n/)[0]) ? topXYZ : null;
    if (!fn) fail('Topoloji biçimi tanınmadı. Desteklenenler: PDB, mmCIF, GRO, PSF, PRMTOP, XYZ.', 'E_UNSUPPORTED');
    const top = fn(t);
    top.name = nm;
    top.warnings = [];
    if (!top.bonds || !top.bonds.length) {
      top.bonds = top.hasXYZ ? guessBonds(top.atoms) : [];
      top.bondSource = top.hasXYZ ? 'geometry' : 'none';
      if (top.conect && top.conect.length) { const on = new Set(top.bonds.map((b) => `${b[0]}-${b[1]}`)); for (const b of top.conect) if (!on.has(`${b[0]}-${b[1]}`)) top.bonds.push(b); }
    } else top.bondSource = 'file';
    delete top.conect;
    attach(top);
    classify(top);
    return top;
  }
  /** Polimer mi, su/iyon/ligand mı: kayıt türüne değil kalıntıya bakılır (dosyaların çoğu suyu da ATOM yazar). */
  function classify(top) {
    const R = new Map();
    for (const a of top.atoms) { if (!a.resn) { a.hetflag = false; continue; } const k = `${a.chain}|${a.resi}|${a.resn}`; if (!R.has(k)) R.set(k, []); R.get(k).push(a); }
    for (const l of R.values()) {
      const r = l[0].resn.toUpperCase();
      const has = (n) => l.some((a) => a.atom === n);
      const poly = !WATER.has(r) && !(l.length === 1 && isIon(r)) && (AMINO.has(r) || (has('CA') && has('C') && has('N')) || (has("C4'") && has("C3'")));
      for (const a of l) a.hetflag = !poly;
    }
  }
  /** Atomlara komşu listesi bağlar (seçim dili ve hidrojen bağı ölçütü bunu kullanır). */
  function attach(top) {
    for (const a of top.atoms) a.bonds = [];
    for (const [i, j] of top.bonds) { top.atoms[i].bonds.push(j); top.atoms[j].bonds.push(i); }
    return top;
  }

  /* ---------- DCD ---------- */
  async function openDCD(src) {
    const h = view(await src.bytes(0, Math.min(src.size, 256)));
    let le; let R;
    const is = (o, v) => (h.getInt32(o, true) === v ? true : h.getInt32(o, false) === v ? false : null);
    if ((le = is(0, 84)) != null && h.getUint32(4, false) === 0x434f5244) R = 4;
    else if (h.getInt32(0, true) === 84 && h.getInt32(4, true) === 0 && h.getUint32(8, false) === 0x434f5244) { le = true; R = 8; } else if (h.getInt32(4, false) === 84 && h.getUint32(8, false) === 0x434f5244) { le = false; R = 8; } else fail('DCD başlığı okunamadı: dosya DCD değil ya da bozuk.');
    const ic = []; for (let i = 0; i < 20; i++) ic.push(h.getInt32(R + 4 + 4 * i, le));
    const charmm = ic[19] !== 0;
    const cell = charmm && ic[10] === 1;
    const four = charmm && ic[11] === 1;
    const delta = charmm ? h.getFloat32(R + 4 + 36, le) : h.getFloat64(R + 4 + 36, le);
    const rec = async (o) => { const d = view(await src.bytes(o, R)); return R === 4 ? d.getInt32(0, le) : Number(d.getBigInt64(0, le)); };
    let p = 2 * R + 84;
    const tl = await rec(p);
    if (!(tl >= 4) || tl > 1e6) fail('DCD başlık metni bozuk.');
    p += tl + 2 * R;
    if (await rec(p) !== 4) fail('DCD atom sayısı okunamadı.');
    const n = view(await src.bytes(p + R, 4)).getInt32(0, le);
    if (!(n > 0) || n > MAX_ATOMS) fail('DCD atom sayısı geçersiz.');
    p += 4 + 2 * R;
    const fixed = ic[8];
    let free = null;
    if (fixed > 0) {
      const m = n - fixed;
      if (await rec(p) !== 4 * m) fail('DCD serbest atom listesi bozuk.');
      const d = view(await src.bytes(p + R, 4 * m));
      free = new Int32Array(m);
      for (let i = 0; i < m; i++) { free[i] = d.getInt32(4 * i, le) - 1; if (free[i] < 0 || free[i] >= n) fail('DCD serbest atom listesi bozuk.'); }
      p += 4 * m + 2 * R;
    }
    const cb = cell ? 48 + 2 * R : 0;
    const size = (m) => cb + (four ? 4 : 3) * (4 * m + 2 * R);
    const s0 = size(n); const s1 = free ? size(free.length) : s0;
    const body = src.size - p;
    const whole = body < s0 ? 0 : 1 + Math.floor((body - s0) / s1);
    const warnings = [];
    if (!whole) fail('DCD dosyasında tam bir kare yok.', 'E_TRUNCATED');
    if (ic[0] > 0 && whole !== ic[0]) warnings.push(`Başlıkta ${ic[0]} kare yazıyor, dosyada ${whole} tam kare var; dosyadaki sayı kullanıldı.`);
    if (!charmm) warnings.push('Eski DCD biçimi: kutu bilgisi yok.');
    const step = (ic[2] || 1) * delta * AKMA_PS;
    const t0 = (ic[1] || 0) * delta * AKMA_PS;
    const hasTime = Number.isFinite(step) && step > 0 && step < 1e6;
    const base = free ? new Float32Array(3 * n) : null;
    let baseRead = false;
    async function read(i, out) {
      const full = i === 0 || !free;
      const m = full ? n : free.length;
      const o = i === 0 ? p : p + s0 + (i - 1) * s1;
      const u = await src.bytes(o, full ? s0 : s1);
      const d = view(u);
      let box = null;
      if (cell) {
        const g = [0, 1, 2, 3, 4, 5].map((k) => d.getFloat64(R + 8 * k, le));
        // Sıra: A, γ, B, β, α, C; açılar kosinüs ya da derece olabilir
        const ang = (v) => (Math.abs(v) <= 1 ? (Math.acos(v) * 180) / Math.PI : v);
        box = cellFrom(g[0], g[2], g[5], ang(g[4]), ang(g[3]), ang(g[1]));
      }
      if (!full) out.set(base);
      for (let k = 0; k < 3; k++) {
        const q = cb + k * (4 * m + 2 * R);
        const mark = R === 4 ? d.getInt32(q, le) : Number(d.getBigInt64(q, le));
        if (mark !== 4 * m) fail(`DCD karesi ${i + 1} bozuk.`);
        for (let a = 0; a < m; a++) out[3 * (full ? a : free[a]) + k] = d.getFloat32(q + R + 4 * a, le);
      }
      return { box, time: hasTime ? t0 + i * step : null, step: (ic[1] || 0) + i * (ic[2] || 1) };
    }
    return {
      format: 'DCD', nAtoms: n, nFrames: whole, hasBox: cell, hasTime, warnings,
      async frame(i, out = new Float32Array(3 * n)) {
        if (free && i > 0 && !baseRead) { await read(0, base); baseRead = true; }
        return { xyz: out, ...(await read(i, out)) };
      },
    };
  }

  /* ---------- XTC ---------- */
  // Sıkıştırılmış fark aralıkları (küpleri yaklaşık 2'nin kuvvetleri olan tamsayılar)
  const MAGIC = [0, 0, 0, 0, 0, 0, 0, 0, 0, 8, 10, 12, 16, 20, 25, 32, 40, 50, 64, 80, 101, 128, 161, 203, 256, 322, 406, 512, 645, 812, 1024, 1290, 1625, 2048, 2580, 3250, 4096, 5060, 6501, 8192, 10321, 13003, 16384, 20642, 26007, 32768, 41285, 52015, 65536, 82570, 104031, 131072, 165140, 208063, 262144, 330280, 416127, 524287, 660561, 832255, 1048576, 1321122, 1664510, 2097152, 2642245, 3329021, 4194304, 5284491, 6658042, 8388607, 10568983, 13316085, 16777216];
  const bitLen = (v) => { let b = 0; while (v >= 2 ** b && b < 64) b++; return b; };

  /** Tamsayı konumları açar; sonuç out'a (Å) yazılır. */
  function unpackXTC(d, off, n, out, big) {
    const prec = d.getFloat32(off, false);
    if (!(prec > 0)) fail('XTC duyarlık değeri bozuk.');
    const lo = [0, 1, 2].map((k) => d.getInt32(off + 4 + 4 * k, false));
    const sz = [0, 1, 2].map((k) => d.getInt32(off + 16 + 4 * k, false) - lo[k] + 1);
    let idx = d.getInt32(off + 28, false);
    const bytes = big ? Number(d.getBigInt64(off + 32, false)) : d.getInt32(off + 32, false);
    const buf = new Uint8Array(d.buffer, d.byteOffset + off + (big ? 40 : 36), bytes);
    if (sz.some((v) => v <= 0) || idx < 9 || idx >= MAGIC.length) fail('XTC karesi bozuk.');
    const large = sz.some((v) => v > 0xffffff);
    const each = large ? sz.map(bitLen) : null;
    const all = large ? 0 : (BigInt(sz[0]) * BigInt(sz[1]) * BigInt(sz[2])).toString(2).length;
    let pos = 0; let acc = 0; let have = 0; // en yüksek bit önce
    const bits = (m) => {
      let v = 0;
      while (m > 0) {
        if (!have) { acc = buf[pos++]; have = 8; if (acc === undefined) fail('XTC verisi yarım.', 'E_TRUNCATED'); }
        const t = m < have ? m : have;
        v = v * (1 << t) + ((acc >> (have - t)) & ((1 << t) - 1));
        have -= t; m -= t;
      }
      return v;
    };
    const c = [0, 0, 0];
    const by = new Uint8Array(12);
    /** Tek bir karma tabanlı sayıdan üç bileşen: baytlar küçükten büyüğe. */
    const triple = (m, s0, s1, s2) => {
      if (m <= 52) {
        let v = 0; let w = 1;
        while (m > 8) { v += bits(8) * w; w *= 256; m -= 8; }
        if (m > 0) v += bits(m) * w;
        let q = Math.floor(v / s2); c[2] = v - q * s2; v = q;
        q = Math.floor(v / s1); c[1] = v - q * s1; c[0] = q;
        return;
      }
      let nb = 0;
      while (m > 8) { by[nb++] = bits(8); m -= 8; }
      if (m > 0) by[nb++] = bits(m);
      for (const [k, s] of [[2, s2], [1, s1]]) { let r = 0; for (let j = nb - 1; j >= 0; j--) { const v = r * 256 + by[j]; const q = Math.floor(v / s); by[j] = q; r = v - q * s; } c[k] = r; }
      c[0] = by[0] + by[1] * 256 + by[2] * 65536 + by[3] * 16777216;
    };
    const f = 10 / prec;
    let smaller = Math.floor(MAGIC[Math.max(9, idx - 1)] / 2);
    let small = Math.floor(MAGIC[idx] / 2);
    let run = 0; let i = 0; let w = 0;
    let px; let py; let pz;
    while (i < n) {
      if (large) { c[0] = bits(each[0]); c[1] = bits(each[1]); c[2] = bits(each[2]); } else triple(all, sz[0], sz[1], sz[2]);
      i++;
      px = c[0] + lo[0]; py = c[1] + lo[1]; pz = c[2] + lo[2];
      let ch = 0;
      if (bits(1)) { run = bits(5); ch = run % 3; run -= ch; ch--; }
      if (run > 0) {
        if (i + run / 3 > n) fail('XTC karesi bozuk.');
        const s = MAGIC[idx];
        for (let k = 0; k < run; k += 3) {
          triple(idx, s, s, s);
          i++;
          const x = c[0] + px - small; const y = c[1] + py - small; const z = c[2] + pz - small;
          if (k === 0) { // ilk ikili yer değiştirmiştir (su molekülleri daha iyi sıkışsın diye)
            out[w++] = x * f; out[w++] = y * f; out[w++] = z * f;
            out[w++] = px * f; out[w++] = py * f; out[w++] = pz * f;
          } else { out[w++] = x * f; out[w++] = y * f; out[w++] = z * f; }
          px = x; py = y; pz = z;
        }
      } else { out[w++] = px * f; out[w++] = py * f; out[w++] = pz * f; }
      idx += ch;
      if (ch < 0) { small = smaller; smaller = idx > 9 ? Math.floor(MAGIC[idx - 1] / 2) : 0; } else if (ch > 0) { smaller = small; small = Math.floor(MAGIC[idx] / 2); }
      if (idx < 9 || idx >= MAGIC.length) fail('XTC karesi bozuk.');
    }
  }

  async function openXTC(src, o) {
    const off = []; const size = []; const time = []; const steps = [];
    let p = 0; let n = 0;
    const warnings = [];
    while (p < src.size) {
      if ((off.length & 255) === 0) { check(o.signal); if (o.onProgress) o.onProgress(p / src.size); }
      if (p + 56 > src.size) { warnings.push('Son kare yarım; atlandı.'); break; }
      const d = view(await src.bytes(p, Math.min(100, src.size - p), !size.length || size[size.length - 1] < 262144));
      const mg = d.getInt32(0, false);
      if (mg !== 1995 && mg !== 2023) { if (!off.length) fail('XTC başlığı okunamadı: dosya XTC değil ya da bozuk.'); warnings.push(`Kare ${off.length + 1} bozuk; sonrası okunmadı.`); break; }
      const m = d.getInt32(4, false);
      if (!off.length) { n = m; if (!(n > 0) || n > MAX_ATOMS) fail('XTC atom sayısı geçersiz.'); } else if (m !== n) fail('XTC karelerinde atom sayısı değişiyor.');
      let len;
      if (d.getInt32(52, false) <= 9) len = 56 + 12 * n;
      else { const big = mg === 2023; const b = big ? Number(d.getBigInt64(88, false)) : d.getInt32(88, false); if (!(b >= 0)) fail('XTC karesi bozuk.'); len = (big ? 96 : 92) + Math.ceil(b / 4) * 4; }
      if (p + len > src.size) { warnings.push('Son kare yarım; atlandı.'); break; }
      off.push(p); size.push(len); steps.push(d.getInt32(8, false)); time.push(d.getFloat32(12, false));
      if (off.length > MAX_FRAMES) fail('Kare sayısı sınırın üstünde.', 'E_LIMIT');
      p += len;
    }
    if (!off.length) fail('XTC dosyasında kare yok.', 'E_EMPTY');
    return {
      format: 'XTC', nAtoms: n, nFrames: off.length, hasBox: true, hasTime: true, warnings, times: time,
      async frame(i, out = new Float32Array(3 * n)) {
        const d = view(await src.bytes(off[i], size[i]));
        const b = []; for (let k = 0; k < 9; k++) b.push(d.getFloat32(16 + 4 * k, false) * 10);
        if (n <= 9) for (let k = 0; k < 3 * n; k++) out[k] = d.getFloat32(56 + 4 * k, false) * 10;
        else unpackXTC(d, 56, n, out, d.getInt32(0, false) === 2023);
        return { xyz: out, box: okBox(b), time: time[i], step: steps[i] };
      },
    };
  }

  /* ---------- TRR ---------- */
  async function openTRR(src, o) {
    const fr = [];
    const warnings = [];
    let p = 0; let n = 0; let skipped = 0;
    while (p < src.size) {
      if ((fr.length & 255) === 0) { check(o.signal); if (o.onProgress) o.onProgress(p / src.size); }
      if (p + 84 > src.size) { warnings.push('Son kare yarım; atlandı.'); break; }
      const d = view(await src.bytes(p, Math.min(128, src.size - p), false));
      if (d.getInt32(0, false) !== 1993) { if (!fr.length) fail('TRR başlığı okunamadı: dosya TRR değil ya da bozuk.'); warnings.push(`Kare ${fr.length + 1} bozuk; sonrası okunmadı.`); break; }
      const sl = d.getInt32(8, false);
      if (!(sl >= 0) || sl > 64) fail('TRR başlığı bozuk.');
      let q = 12 + Math.ceil(sl / 4) * 4;
      const s = []; for (let k = 0; k < 13; k++) s.push(d.getInt32(q + 4 * k, false)); // ir e box vir pres top sym x v f natoms step nre
      q += 52;
      const [ir, e, bx, vir, pr, tp, sy, xs, vs, fs, m, st] = s;
      if ([ir, e, bx, vir, pr, tp, sy, xs, vs, fs].some((v) => v < 0) || !(m > 0) || m > MAX_ATOMS) fail('TRR başlığı bozuk.');
      if (!n) n = m; else if (m !== n) fail('TRR karelerinde atom sayısı değişiyor.');
      const wide = bx ? bx / 9 : xs ? xs / (3 * m) : vs ? vs / (3 * m) : fs / (3 * m);
      if (wide !== 4 && wide !== 8) fail('TRR sayı duyarlığı tanınmadı.');
      const t = wide === 8 ? d.getFloat64(q, false) : d.getFloat32(q, false);
      q += 2 * wide;
      const len = q + ir + e + bx + vir + pr + tp + sy + xs + vs + fs;
      if (p + len > src.size) { warnings.push('Son kare yarım; atlandı.'); break; }
      if (xs) fr.push({ box: bx ? p + q + ir + e : 0, x: p + q + ir + e + bx + vir + pr + tp + sy, wide, t, st }); else skipped++;
      if (fr.length > MAX_FRAMES) fail('Kare sayısı sınırın üstünde.', 'E_LIMIT');
      p += len;
    }
    if (!fr.length) fail('TRR dosyasında konum içeren kare yok.', 'E_EMPTY');
    if (skipped) warnings.push(`${skipped} kare konum içermediği için atlandı.`);
    return {
      format: 'TRR', nAtoms: n, nFrames: fr.length, hasBox: fr.some((f) => f.box), hasTime: true, warnings, times: fr.map((f) => f.t),
      async frame(i, out = new Float32Array(3 * n)) {
        const f = fr[i];
        const g = (d, k) => (f.wide === 8 ? d.getFloat64(8 * k, false) : d.getFloat32(4 * k, false)) * 10;
        let box = null;
        if (f.box) { const d = view(await src.bytes(f.box, 9 * f.wide)); box = okBox([0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => g(d, k))); }
        const d = view(await src.bytes(f.x, 3 * n * f.wide));
        for (let k = 0; k < 3 * n; k++) out[k] = g(d, k);
        return { xyz: out, box, time: f.t, step: f.st };
      },
    };
  }

  /* ---------- NetCDF (klasik) ---------- */
  async function openNC(src) {
    const sig = await src.bytes(0, 4);
    if (sig[0] === 0x89 && sig[1] === 0x48) fail('Bu dosya NetCDF-4 (HDF5) biçiminde; klasik NetCDF olarak yeniden kaydedin.', 'E_UNSUPPORTED');
    if (sig[0] !== 0x43 || sig[1] !== 0x44 || sig[2] !== 0x46 || ![1, 2, 5].includes(sig[3])) fail('NetCDF başlığı okunamadı: dosya NetCDF değil ya da bozuk.');
    const ver = sig[3];
    let head = Math.min(src.size, 65536);
    let u = await src.bytes(0, head);
    let d = view(u); let p = 4;
    const N = ver === 5 ? 8 : 4;
    const grow = (k) => { if (p + k > u.length) fail('NetCDF başlığı bozuk.', 'E_TRUNCATED'); };
    const i4 = () => { grow(4); const v = d.getInt32(p, false); p += 4; return v; };
    const nn = () => { grow(N); const v = N === 8 ? Number(d.getBigInt64(p, false)) : d.getUint32(p, false); p += N; return v; };
    const offs = () => { const k = ver === 1 ? 4 : 8; grow(k); const v = k === 8 ? Number(d.getBigInt64(p, false)) : d.getUint32(p, false); p += k; return v; };
    const str = () => { const l = nn(); grow(l); const s = new TextDecoder().decode(u.subarray(p, p + l)); p += Math.ceil(l / 4) * 4; return s; };
    const SZ = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 4, 6: 8, 7: 1, 8: 2, 9: 4, 10: 8, 11: 8 };
    const attrs = () => {
      const tag = i4(); const k = nn(); const a = {};
      if (tag !== 12 && k) fail('NetCDF başlığı bozuk.');
      for (let i = 0; i < k; i++) {
        const nm = str(); const ty = i4(); const c = nn(); const len = c * (SZ[ty] || 1);
        grow(len);
        a[nm] = ty === 2 ? new TextDecoder().decode(u.subarray(p, p + c)) : ty === 5 ? d.getFloat32(p, false) : ty === 6 ? d.getFloat64(p, false) : ty === 4 ? d.getInt32(p, false) : null;
        p += Math.ceil(len / 4) * 4;
      }
      return a;
    };
    const parse = () => {
      p = 4;
      let recs = nn();
      const dt = i4(); const nd = nn();
      if (dt !== 10 && nd) fail('NetCDF başlığı bozuk.');
      const dims = []; for (let i = 0; i < nd; i++) dims.push({ name: str(), len: nn() });
      const gat = attrs();
      const vt = i4(); const nv = nn();
      if (vt !== 11 && nv) fail('NetCDF başlığı bozuk.');
      const vars = {};
      for (let i = 0; i < nv; i++) { const name = str(); const k = nn(); const ids = []; for (let j = 0; j < k; j++) ids.push(nn()); const at = attrs(); const ty = i4(); nn(); const begin = offs(); if (ids.some((x) => x >= dims.length)) fail('NetCDF başlığı bozuk.'); vars[name] = { name, ids, at, ty, begin, rec: ids.length && dims[ids[0]].len === 0 }; }
      return { recs, dims, gat, vars };
    };
    let H;
    for (;;) { try { H = parse(); break; } catch (e) { if (e.code !== 'E_TRUNCATED' || head >= src.size || head > 2 ** 24) throw e; head = Math.min(src.size, head * 4); u = await src.bytes(0, head); d = view(u); } }
    const { dims, gat, vars } = H;
    const X = vars.coordinates;
    if (!X) fail('NetCDF dosyasında "coordinates" değişkeni yok; yörünge dosyası değil.');
    const shape = X.ids.map((i) => dims[i].len);
    const n = shape[shape.length - 2];
    if (shape[shape.length - 1] !== 3 || !(n > 0) || n > MAX_ATOMS) fail('NetCDF konum dizisinin boyutu tanınmadı.');
    const vs = (v) => v.ids.reduce((s, i, k) => s * (v.rec && k === 0 ? 1 : dims[i].len), 1) * (SZ[v.ty] || 1);
    const recv = Object.values(vars).filter((v) => v.rec);
    const recSize = recv.length === 1 ? vs(recv[0]) : recv.reduce((s, v) => s + Math.ceil(vs(v) / 4) * 4, 0);
    const per = 3 * n * (SZ[X.ty] || 4);
    let F = X.rec ? H.recs : shape.length === 3 ? shape[0] : 1;
    const warnings = [];
    if (X.rec) {
      const fit = Math.floor((src.size - X.begin - per) / recSize) + 1;
      if (F === 0xffffffff || F < 0 || F > fit) { if (F !== 0xffffffff) warnings.push(`Başlıkta ${F} kare yazıyor, dosyada ${fit} tam kare var; dosyadaki sayı kullanıldı.`); F = fit; }
    }
    if (!(F > 0)) fail('NetCDF dosyasında kare yok.', 'E_EMPTY');
    if (gat.Conventions && !/AMBER/i.test(gat.Conventions)) warnings.push('Dosyanın kuralı tanınmadı; konumlar Å varsayıldı.');
    const at = (v, i, bytes) => v.begin + (v.rec ? i * recSize : i * bytes);
    const num1 = (dv, v, k) => (v.ty === 6 ? dv.getFloat64(8 * k, false) : v.ty === 5 ? dv.getFloat32(4 * k, false) : dv.getInt32(4 * k, false)) * (Number(v.at.scale_factor) || 1);
    const TU = { picosecond: 1, ps: 1, femtosecond: 1e-3, fs: 1e-3, nanosecond: 1e3, ns: 1e3 };
    const tu = vars.time ? TU[String(vars.time.at.units || 'picosecond').replace(/s$/, '').toLowerCase()] || 1 : 1;
    return {
      format: 'NetCDF', nAtoms: n, nFrames: F, hasBox: !!vars.cell_lengths, hasTime: !!vars.time, warnings,
      async frame(i, out = new Float32Array(3 * n)) {
        let time = null; let box = null;
        if (vars.time) time = num1(view(await src.bytes(at(vars.time, i, SZ[vars.time.ty]), SZ[vars.time.ty])), vars.time, 0) * tu;
        if (vars.cell_lengths) {
          const L = vars.cell_lengths; const dl = view(await src.bytes(at(L, i, 3 * SZ[L.ty]), 3 * SZ[L.ty]));
          const l = [0, 1, 2].map((k) => num1(dl, L, k));
          let g = [90, 90, 90];
          if (vars.cell_angles) { const A = vars.cell_angles; const da = view(await src.bytes(at(A, i, 3 * SZ[A.ty]), 3 * SZ[A.ty])); g = [0, 1, 2].map((k) => num1(da, A, k)); }
          box = cellFrom(...l, ...g);
        }
        const dv = view(await src.bytes(at(X, i, per), per));
        for (let k = 0; k < 3 * n; k++) out[k] = num1(dv, X, k);
        return { xyz: out, box, time, step: null };
      },
    };
  }

  /* ---------- metin yörüngeleri ---------- */
  /** Satır başına göre kare konumlarını bulur; dosya belleğe alınmaz. */
  async function scanLines(src, o, onLine) {
    const dec = new TextDecoder('latin1');
    let rest = ''; let base = 0;
    for (let p = 0; p < src.size;) {
      check(o.signal);
      if (o.onProgress) o.onProgress(p / src.size);
      const k = Math.min(WINDOW, src.size - p);
      const t = rest + dec.decode(await src.bytes(p, k));
      let s = 0;
      for (;;) { const e = t.indexOf('\n', s); if (e < 0) break; if (onLine(t, s, e, base + s) === false) return; s = e + 1; }
      base += s; rest = t.slice(s); p += k;
    }
    if (rest) onLine(rest, 0, rest.length, base);
  }
  const latin = new TextDecoder('latin1');
  const tOf = (l) => { const m = /\bt\s*=\s*([-+\d.eE]+)\s*(fs|ps|ns)?/.exec(l); if (!m) return null; const v = Number(m[1]); return Number.isFinite(v) ? v * ({ fs: 1e-3, ns: 1e3 }[m[2]] || 1) : null; };

  async function openPDB(src, o) {
    const fr = []; let start = -1; let t = null; let box = null; let cur = 0; let n = 0; let any = false;
    const done = (at) => { if (cur) { fr.push({ o: start, l: at - start, t, box }); if (!n) n = cur; else if (cur !== n) fail(`PDB modellerinde atom sayısı değişiyor (model ${fr.length}: ${cur}, ilk model: ${n}).`, 'E_ATOMS'); any = any || t != null; } cur = 0; start = -1; t = null; };
    let pend = null;
    await scanLines(src, o, (s, a, e, at) => {
      const k = s.slice(a, Math.min(e, a + 6)).trimEnd();
      if (k === 'ATOM' || k === 'HETATM') {
        const alt = s[a + 16];
        if (start < 0) { start = at; t = pend; pend = null; }
        if (!(alt && alt !== ' ' && alt !== 'A' && alt !== '1')) cur++;
      } else if (k === 'CRYST1') box = cryst(s.slice(a, e));
      else if (k === 'TITLE' || k === 'REMARK') { const v = tOf(s.slice(a, e)); if (v != null) pend = v; } else if (k === 'ENDMDL' || k === 'END') done(at);
      return true;
    });
    done(src.size);
    if (!fr.length) fail('PDB dosyasında atom bulunamadı.', 'E_EMPTY');
    return {
      format: 'PDB', nAtoms: n, nFrames: fr.length, hasBox: fr.some((f) => f.box), hasTime: any && fr.length > 1, warnings: [],
      async frame(i, out = new Float32Array(3 * n)) {
        const s = latin.decode(await src.bytes(fr[i].o, fr[i].l));
        let w = 0;
        for (let a = 0; a < s.length;) {
          let e = s.indexOf('\n', a); if (e < 0) e = s.length;
          const c = s.charCodeAt(a);
          if ((c === 65 && s.startsWith('ATOM  ', a)) || (c === 72 && s.startsWith('HETATM', a))) { const alt = s[a + 16]; if (!(alt && alt !== ' ' && alt !== 'A' && alt !== '1')) { out[w++] = parseFloat(s.slice(a + 30, a + 38)); out[w++] = parseFloat(s.slice(a + 38, a + 46)); out[w++] = parseFloat(s.slice(a + 46, a + 54)); } }
          a = e + 1;
        }
        return { xyz: out, box: fr[i].box, time: fr[i].t, step: null };
      },
    };
  }

  async function openXYZ(src, o) {
    const fr = []; let want = 0; let st = 0; let at0 = 0; let t = null; let n = 0; let box = null; let bad = null;
    await scanLines(src, o, (s, a, e, at) => {
      if (st === 0) { const v = s.slice(a, e).trim(); if (!v) return true; const m = /^\d+$/.test(v) ? Number(v) : 0; if (!m) { bad = 'XYZ karesinin atom sayısı okunamadı.'; return false; } if (!n) n = m; else if (m !== n) { bad = 'XYZ karelerinde atom sayısı değişiyor.'; return false; } st = 1; return true; }
      if (st === 1) { const l = s.slice(a, e); t = tOf(l); box = lattice(l); st = 2; want = n; at0 = at + (e - a) + 1; return true; }
      if (--want === 0) { fr.push({ o: at0, l: at + (e - a) - at0, t, box }); st = 0; }
      return true;
    });
    if (bad && !fr.length) fail(bad);
    if (!fr.length) fail('XYZ dosyasında tam bir kare yok.', 'E_TRUNCATED');
    const warnings = bad ? [`${bad} İlk ${fr.length} kare kullanıldı.`] : st !== 0 ? ['Son kare yarım; atlandı.'] : [];
    return {
      format: 'XYZ', nAtoms: n, nFrames: fr.length, hasBox: fr.some((f) => f.box), hasTime: fr.length > 1 && fr.every((f) => f.t != null), warnings,
      async frame(i, out = new Float32Array(3 * n)) {
        const l = latin.decode(await src.bytes(fr[i].o, fr[i].l)).split('\n');
        for (let k = 0; k < n; k++) { const f = l[k].trim().split(/\s+/); out[3 * k] = Number(f[1]); out[3 * k + 1] = Number(f[2]); out[3 * k + 2] = Number(f[3]); }
        return { xyz: out, box: fr[i].box, time: fr[i].t, step: null };
      },
    };
  }

  async function openGRO(src, o) {
    const fr = []; let st = 0; let n = 0; let want = 0; let o0 = 0; let l0 = 0; let t = null; let w = 8;
    await scanLines(src, o, (s, a, e, at) => {
      if (st === 0) { const l = s.slice(a, e); if (!l.trim() && fr.length) return true; t = tOf(l); st = 1; return true; }
      if (st === 1) { const m = int(s.slice(a, e)); if (!(m > 0)) fail('GRO karesinin atom sayısı okunamadı.'); if (!n) n = m; else if (m !== n) fail('GRO karelerinde atom sayısı değişiyor.'); want = n; st = 2; o0 = at + (e - a) + 1; return true; }
      if (st === 2) { if (want === n) w = groWidth(s.slice(a, e)); if (--want === 0) { l0 = at + (e - a) - o0; st = 3; } return true; }
      fr.push({ o: o0, l: l0, t, w, box: groBox(s.slice(a, e)) }); st = 0;
      return true;
    });
    if (!fr.length) fail('GRO dosyasında tam bir kare yok.', 'E_TRUNCATED');
    return {
      format: 'GRO', nAtoms: n, nFrames: fr.length, hasBox: fr.some((f) => f.box), hasTime: fr.length > 1 && fr.every((f) => f.t != null), warnings: [],
      async frame(i, out = new Float32Array(3 * n)) {
        const f = fr[i]; const l = latin.decode(await src.bytes(f.o, f.l)).split('\n');
        for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) out[3 * k + c] = parseFloat(l[k].slice(20 + c * f.w, 20 + (c + 1) * f.w)) * 10;
        return { xyz: out, box: f.box, time: f.t, step: null };
      },
    };
  }

  const TRAJ = { dcd: openDCD, xtc: openXTC, trr: openTRR, nc: openNC, ncdf: openNC, netcdf: openNC, pdb: openPDB, ent: openPDB, gro: openGRO, xyz: openXYZ, extxyz: openXYZ };
  async function trajectory(input, o = {}) {
    const src = source(input, o.name);
    const nm = o.name || src.name;
    if (!src.size) fail('Dosya boş.', 'E_EMPTY');
    if (/\.(gz|bz2|zip)$/i.test(nm)) fail('Sıkıştırılmış dosya: önce açıp içindeki dosyayı seçin.', 'E_UNSUPPORTED');
    let fn = TRAJ[ext(nm)];
    const b = await src.bytes(0, Math.min(16, src.size));
    const be = b.length >= 4 ? view(b).getInt32(0, false) : 0;
    if (be === 1995 || be === 2023) fn = openXTC; else if (be === 1993) fn = openTRR; else if (b[0] === 0x43 && b[1] === 0x44 && b[2] === 0x46) fn = openNC; else if (b.length >= 12 && ((b[4] === 0x43 && b[5] === 0x4f && b[6] === 0x52 && b[7] === 0x44) || (b[8] === 0x43 && b[9] === 0x4f && b[10] === 0x52 && b[11] === 0x44))) fn = openDCD;
    if (!fn) fail(`Yörünge biçimi tanınmadı${ext(nm) ? ` (.${ext(nm)})` : ''}. Desteklenenler: DCD, XTC, TRR, NetCDF, PDB, GRO, XYZ.`, 'E_UNSUPPORTED');
    const tr = await fn(src, o);
    tr.name = nm; tr.size = src.size;
    const raw = tr.frame.bind(tr);
    tr.frame = async (i, out) => { if (!Number.isInteger(i) || i < 0 || i >= tr.nFrames) fail(`Kare ${i + 1} yok (1–${tr.nFrames}).`, 'E_RANGE'); return raw(i, out); };
    return tr;
  }

  /** Bellekteki kareler (uygulamanın kendi dinamik sonucu): [{xyz|[[el,x,y,z]…], time}] */
  function memory(frames, { name = '', times = null } = {}) {
    if (!frames.length) fail('Kare yok.', 'E_EMPTY');
    const flat = frames.map((f) => (f instanceof Float32Array ? f : Float32Array.from(f.flatMap((a) => (a.length === 4 ? [a[1], a[2], a[3]] : a)))));
    const n = flat[0].length / 3;
    if (flat.some((f) => f.length !== 3 * n)) fail('Karelerde atom sayısı değişiyor.', 'E_ATOMS');
    return { format: 'bellek', name, size: 12 * n * flat.length, nAtoms: n, nFrames: flat.length, hasBox: false, hasTime: !!times, warnings: [], times, async frame(i, out = new Float32Array(3 * n)) { out.set(flat[i]); return { xyz: out, box: null, time: times ? times[i] : null, step: i }; } };
  }

  /* ---------- uyum denetimi ---------- */
  async function validate(top, traj, { samples = 5 } = {}) {
    const issues = [];
    const add = (level, code, msg) => issues.push({ level, code, msg });
    for (const w of [...(top.warnings || []), ...(traj.warnings || [])]) add('warn', 'FILE', w);
    if (top.atoms.length !== traj.nAtoms) {
      add('error', 'ATOMS', `Atom sayıları farklı: topoloji ${top.atoms.length}, yörünge ${traj.nAtoms}. Yörünge hangi atom kümesiyle kaydedildiyse aynı kümenin topolojisini seçin (ör. suyu çıkarılmış yörünge için suyu çıkarılmış yapı).`);
      return { ok: false, issues };
    }
    const seen = new Map(); let dup = 0;
    for (const a of top.atoms) { if (!a.resn) continue; const k = `${a.chain}|${a.resi}|${a.resn}|${a.atom}`; if (seen.has(k) && !WATER.has(a.resn.toUpperCase())) dup++; else seen.set(k, 1); }
    if (dup > top.atoms.length * 0.01) add('warn', 'DUP', `${dup} atomun adı ve kalıntısı yineleniyor; ada göre seçim birden çok atomu alabilir, zincir ya da sıra numarasıyla daraltın.`);
    const unknown = top.atoms.filter((a) => a.elem === 'X').length;
    if (unknown) add('warn', 'ELEM', `${unknown} atomun elementi anlaşılamadı; kütle ağırlıklı ölçümlerde 12 u kullanılır.`);
    const F = traj.nFrames;
    const idx = [...new Set(Array.from({ length: Math.min(samples, F) }, (_x, k) => Math.round((k * (F - 1)) / Math.max(1, Math.min(samples, F) - 1))))];
    const heavy = top.bonds.filter(([i, j]) => top.atoms[i].elem !== 'X' && top.atoms[j].elem !== 'X');
    const pick = heavy.length > 20000 ? heavy.filter((_b, k) => k % Math.ceil(heavy.length / 20000) === 0) : heavy;
    let worst = 0; let first = 0; let broke = -1; let wrap = 0; let boxes = 0; let nan = 0; let zero = 0; let short = 0;
    const vols = []; const times = [];
    for (const i of idx) {
      const f = await traj.frame(i);
      for (let k = 0; k < f.xyz.length; k++) if (!Number.isFinite(f.xyz[k])) { nan++; break; }
      let z = 0; for (let k = 0; k < f.xyz.length; k += 3) if (f.xyz[k] === 0 && f.xyz[k + 1] === 0 && f.xyz[k + 2] === 0) z++;
      if (z > 1) zero++;
      if (f.box) { boxes++; vols.push(volume(f.box)); }
      if (f.time != null) times.push([i, f.time]);
      let bad = 0; let jump = 0; let tiny = 0;
      for (const [a, b] of pick) {
        const d = [0, 1, 2].map((c) => f.xyz[3 * a + c] - f.xyz[3 * b + c]);
        const r = Math.hypot(...d);
        const lim = (EL[top.atoms[a].elem.toUpperCase()] || [1])[0] + (EL[top.atoms[b].elem.toUpperCase()] || [1])[0];
        if (r < 0.35 * lim) tiny++;
        if (r > lim * 1.8 + 0.3) { if (f.box && Math.hypot(...minImage(d, f.box)) <= lim * 1.8 + 0.3) jump++; else bad++; }
      }
      if (pick.length) { if (i === idx[0]) first = bad / pick.length; else if (broke < 0 && bad / pick.length > 0.03) broke = i; worst = Math.max(worst, bad / pick.length); wrap = Math.max(wrap, jump); short = Math.max(short, tiny / pick.length); }
    }
    if (nan) add('error', 'NAN', 'Yörüngede sayı olmayan konumlar var; dosya bozuk ya da benzetim ıraksamış.');
    if (zero) add('warn', 'ZERO', 'Bazı karelerde birden çok atom (0, 0, 0) noktasında; eksik atom olabilir.');
    if (pick.length && first < 0.01 && broke > 0) add('error', 'BROKEN', `İlk karede bağlar sağlam, ${broke + 1}. karede molekül parçalanmış. Benzetim ıraksamış olabilir (ör. zaman adımı büyük); bozulmadan önceki kareleri ayrı dosyaya alın ya da benzetimi yineleyin.`);
    else if (pick.length && worst > 0.05) add('error', 'ORDER', `Topolojideki bağların %${Math.round(worst * 100)}'i yörüngede kopuk görünüyor. Atom sırası uyuşmuyor olmalı; eşleme tahmin edilmez, aynı sıradaki topolojiyi seçin.`);
    else if (pick.length && short > 0.5) add('error', 'UNIT', 'Yörüngedeki bağlar beklenenden çok kısa; uzunluk birimi uyuşmuyor olabilir.');
    else if (pick.length) add('info', 'ORDER', `Atom sırası denetlendi: ${pick.length} bağ, ${idx.length} karede.`);
    else add('warn', 'ORDER', 'Topolojide bağ bilgisi ve konum yok; atom sırası denetlenemedi. Sıranın yörüngeyle aynı olduğundan emin olun.');
    if (wrap) add('info', 'PBC', 'Moleküller kutu sınırında bölünmüş; ölçümden önce bağlar izlenerek birleştirilir.');
    if (!boxes) add('info', 'NOBOX', 'Yörüngede kutu bilgisi yok; uzaklıklar en yakın görüntü uygulanmadan ölçülür.');
    else if (vols.length && Math.min(...vols) < 0.5 * Math.max(...vols)) add('warn', 'BOX', 'Kutu hacmi yörünge boyunca çok değişiyor; dengeleme bölümünü çıkarın.');
    if (!traj.hasTime) add('warn', 'TIME', 'Karelerde zaman bilgisi yok; zaman ekseni kare numarasıyla gösterilir, hız hesaplanmaz.');
    const ts = traj.times || times.map((x) => x[1]);
    let back = 0; let same = 0;
    for (let k = 1; k < ts.length; k++) { if (ts[k] < ts[k - 1]) back++; else if (ts[k] === ts[k - 1]) same++; }
    if (back || same) add('warn', 'TORDER', `Zaman sırası düzgün değil (${back} geri dönüş, ${same} yineleme); birleştirilmiş dosya olabilir, yinelenen kareleri çıkarın.`);
    if (F < 100) add('warn', 'FEW', `Yalnız ${F} kare var; serbest enerji kestirimi için yetersiz olabilir.`);
    return { ok: !issues.some((i) => i.level === 'error'), issues, frames: F, atoms: traj.nAtoms, dt: ts.length > 1 && traj.times ? (ts[ts.length - 1] - ts[0]) / (ts.length - 1) : times.length > 1 ? (times[times.length - 1][1] - times[0][1]) / (times[times.length - 1][0] - times[0][0] || 1) : null };
  }

  /** En yakın görüntü (eğik hücrede 27 komşu denenir). */
  function minImage(d, h) {
    let [x, y, z] = d;
    const kz = Math.round(z / h[8]); x -= kz * h[6]; y -= kz * h[7]; z -= kz * h[8];
    const ky = Math.round(y / h[4]); x -= ky * h[3]; y -= ky * h[4];
    const kx = Math.round(x / h[0]); x -= kx * h[0];
    if (!h[3] && !h[6] && !h[7]) return [x, y, z];
    let b = [x, y, z]; let m = x * x + y * y + z * z;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const p = x + i * h[0] + j * h[3] + k * h[6]; const q = y + j * h[4] + k * h[7]; const r = z + k * h[8];
      const s = p * p + q * q + r * r;
      if (s < m - 1e-12) { m = s; b = [p, q, r]; }
    }
    return b;
  }

  /* ---------- sütunlu dosyalar ---------- */
  const PI_TXT = { pi: Math.PI, '-pi': -Math.PI, '2pi': 2 * Math.PI, '+pi': Math.PI };
  /** COLVAR, xvg, CSV ya da boşluklu sayı tablosu. Yorum satırları sayılmaz; eksik sütunlu satır atılır. */
  function table(t) {
    const fields = []; const set = {}; const legends = [];
    let cols = null; let n = 0; let dropped = 0; let header = null;
    for (const l of String(t).split(/\r?\n/)) {
      const s = l.trim();
      if (!s) continue;
      if (s.startsWith('#!')) {
        const f = s.slice(2).trim().split(/\s+/);
        if (f[0] === 'FIELDS') { if (!fields.length) fields.push(...f.slice(1)); } else if (f[0] === 'SET') set[f[1]] = f[2] in PI_TXT ? PI_TXT[f[2]] : Number.isFinite(Number(f[2])) ? Number(f[2]) : f[2];
        continue;
      }
      if (s[0] === '@') { const m = /^@\s+s(\d+)\s+legend\s+"(.*)"/.exec(s); if (m) legends[Number(m[1])] = m[2]; continue; }
      if (s[0] === '#' || s[0] === ';' || s[0] === '%') { if (!cols) header = s.replace(/^[#;%\s]+/, ''); continue; }
      const f = s.split(s.includes(',') ? /\s*,\s*/ : s.includes(';') ? /\s*;\s*/ : /\s+/);
      const v = f.map(Number);
      if (v.some((x, i) => f[i] === '' || Number.isNaN(x))) { if (!cols && !fields.length) { fields.push(...f.map((x) => x.replace(/^"|"$/g, ''))); continue; } dropped++; continue; }
      if (!cols) cols = v.map(() => []);
      if (v.length !== cols.length) { dropped++; continue; }
      for (let i = 0; i < v.length; i++) cols[i].push(v[i]);
      n++;
    }
    if (!cols) fail('Dosyada sayısal satır bulunamadı.', 'E_EMPTY');
    if (!fields.length && header && header.split(/[\s,;]+/).length === cols.length) fields.push(...header.split(/[\s,;]+/));
    if (!fields.length && legends.length) fields.push('zaman', ...legends);
    while (fields.length < cols.length) fields.push(`sütun${fields.length + 1}`);
    fields.length = cols.length;
    return { fields, cols: cols.map((c) => Float64Array.from(c)), set, n, dropped };
  }

  /** Metadinamik tepeleri. Birimler dosyada yazmaz: enerji birimi çağıranca verilir (varsayılan kJ/mol). */
  function hills(t, { energy = 'kJ/mol' } = {}) {
    const q = table(t);
    const ig = q.fields.indexOf('height');
    if (ig < 0) fail('HILLS dosyasında "height" sütunu yok; bu dosya tepe listesi değil.');
    const multi = String(q.set.multivariate) === 'true';
    const first = q.fields.findIndex((f) => f.startsWith('sigma_'));
    if (first < 2) fail('HILLS dosyasında genişlik (sigma) sütunu yok.');
    const names = q.fields.slice(1, first);
    const sig = multi ? null : names.map((c) => q.fields.indexOf(`sigma_${c}`));
    if (sig && sig.some((i) => i < 0)) fail('HILLS dosyasında bazı değişkenlerin genişliği yok.');
    const cov = multi ? names.flatMap((a, i) => names.slice(0, i + 1).map((b) => [i, names.indexOf(b), q.fields.indexOf(`sigma_${a}_${b}`)])) : null;
    if (cov && cov.some((c) => c[2] < 0)) fail('HILLS dosyasının genişlik matrisi eksik.');
    const ib = q.fields.indexOf('biasf');
    const u = { 'kJ/mol': 1, 'kcal/mol': 4.184, kT: null }[energy];
    if (u === undefined) fail('Enerji birimi tanınmadı.');
    const h = u && u !== 1 ? q.cols[ig].map((v) => v * u) : q.cols[ig];
    const bf = ib >= 0 ? q.cols[ib][q.n - 1] : null;
    if (ib >= 0 && q.cols[ib].some((v) => v !== bf)) fail('HILLS dosyasında sapma çarpanı (biasf) değişiyor; farklı koşuları ayrı ayrı yükleyin.', 'E_BIASF');
    const per = names.map((c) => { const a = q.set[`min_${c}`]; const b = q.set[`max_${c}`]; return Number.isFinite(a) && Number.isFinite(b) ? [a, b] : null; });
    return {
      names, periodic: per, time: q.cols[0], centers: names.map((_c, i) => q.cols[1 + i]),
      sigma: sig ? sig.map((i) => q.cols[i]) : null, cov: cov ? cov.map(([i, j, k]) => ({ i, j, v: q.cols[k] })) : null,
      height: h, biasf: bf, n: q.n, kernel: q.set.kerneltype || 'gaussian', dropped: q.dropped,
    };
  }

  /** Şemsiye pencere listesi: "dosya merkez[,merkez2] yay[,yay2] [ayırt etme] [sıcaklık]"; yorumlar # ile. */
  function windows(t) {
    const out = [];
    String(t).split(/\r?\n/).forEach((l, k) => {
      const s = l.replace(/#.*$/, '').trim();
      if (!s) return;
      const f = s.split(/\s+/);
      const c = (f[1] || '').split(',').map(Number); const kf = (f[2] || '').split(',').map(Number);
      if (f.length < 3 || c.some((v) => !Number.isFinite(v)) || kf.some((v) => !(v > 0)) || c.length !== kf.length) fail(`Pencere listesi satır ${k + 1}: dosya adı, merkez ve yay sabiti gerekli (yay sabiti sıfırdan büyük olmalı). Yay sabiti olmadan yüzey hesaplanmaz.`, 'E_WINDOW');
      const T = Number(f[4]);
      out.push({ file: f[0].split(/[\\/]/).pop(), center: c, k: kf, temperature: Number.isFinite(T) && T > 0 ? T : null });
    });
    if (!out.length) fail('Pencere listesi boş.', 'E_EMPTY');
    return out;
  }

  /** ABF çıktısı: "# boyut", "# alt genişlik n periyodik" satırları ve ızgara değerleri. */
  function grid(t) {
    const L = String(t).split(/\r?\n/);
    const meta = L.filter((l) => l.trim().startsWith('#')).map((l) => l.replace(/#/, '').trim().split(/\s+/).map(Number)).filter((f) => f.length && f.every(Number.isFinite));
    if (!meta.length || meta[0].length !== 1) fail('Izgara dosyasının başlığı okunamadı.');
    const D = meta[0][0];
    if (!(D === 1 || D === 2) || meta.length < D + 1) fail('Yalnız 1 ve 2 boyutlu ızgara dosyaları okunur.', 'E_UNSUPPORTED');
    const axes = meta.slice(1, D + 1).map(([lo, w, n, p]) => { if (!(w > 0) || !(n > 0) || n > 1e5) fail('Izgara başlığı bozuk.'); return { lo, width: w, n, periodic: !!p }; });
    const rows = L.filter((l) => l.trim() && !l.trim().startsWith('#')).map((l) => l.trim().split(/\s+/).map(Number));
    const N = axes.reduce((s, a) => s * a.n, 1);
    if (rows.length !== N || rows.some((r) => r.length < D + 1 || r.some((v) => !Number.isFinite(v)))) fail(`Izgara dosyasında ${N} satır beklenirdi, ${rows.length} satır var.`, 'E_TRUNCATED');
    return { axes, values: rows.map((r) => r.slice(D)) };
  }
  function abf(grad, count) {
    const g = grid(grad); const c = count ? grid(count) : null;
    if (g.values.some((v) => v.length < g.axes.length)) fail('Gradyan dosyasında her eksen için bir sütun olmalı.');
    if (c && (c.values.length !== g.values.length || c.axes.some((a, i) => a.n !== g.axes[i].n || Math.abs(a.lo - g.axes[i].lo) > 1e-6))) fail('Gradyan ve sayım ızgaraları uyuşmuyor.', 'E_GRID');
    return { axes: g.axes, grad: g.values, count: c ? c.values.map((v) => v[0]) : null };
  }

  /**
   * Dosya adı ve ilk baytlardan tür: { kind:'top'|'traj'|'both'|'hills'|'table'|'windows'|'grad'|'count'|null, format }.
   * 'both': hem yapı hem yörünge olabilir (çok modelli PDB, GRO, XYZ).
   */
  function classify(name, head) {
    const e = ext(name); const t = typeof head === 'string' ? head : new TextDecoder('latin1').decode(head || new Uint8Array(0)); const L = t.split(/\r?\n/);
    if (['xtc', 'trr', 'dcd', 'nc', 'ncdf', 'netcdf', 'mdcrd'].includes(e)) return { kind: 'traj', format: e };
    if (['cif', 'mmcif', 'psf', 'prmtop', 'parm7', 'top'].includes(e)) return { kind: 'top', format: e };
    if (e === 'pdb' || e === 'ent') return { kind: (t.match(/^MODEL\s/gm) || []).length > 1 ? 'both' : 'top', format: 'pdb' };
    if (e === 'xyz' || e === 'gro' || e === 'trj') { const n = Number((L[e === 'gro' ? 1 : 0] || '').trim()); return { kind: n > 0 && L.length > n + (e === 'gro' ? 4 : 3) && (L[n + (e === 'gro' ? 3 : 2)] || '').trim() ? 'both' : 'top', format: e === 'trj' ? 'xyz' : e }; }
    const F = L.find((l) => /^#!\s*FIELDS/.test(l)); if (F) return { kind: /\bheight\b/.test(F) && /\bsigma_/.test(F) ? 'hills' : 'table', format: 'fields' };
    const rows = L.filter((l) => l.trim() && !/^[#@;&]/.test(l)).slice(0, 20).map((l) => l.trim().split(/[\s,;]+/)); if (!rows.length) return { kind: null };
    // Izgara başlığı: "# 2" ardından "# alt genişlik n periyodik"
    const g = L.filter((l) => /^#/.test(l)).map((l) => l.replace(/^#\s*/, '').trim().split(/\s+/).map(Number)); if (g.length > 1 && g[0].length === 1 && g[0][0] >= 1 && g[0][0] <= 3 && g[1].length === 4 && g[1].every(Number.isFinite)) return { kind: /count/i.test(name) ? 'count' : 'grad', format: 'grid' };
    if (rows.every((r) => r.length >= 3 && !Number.isFinite(Number(r[0])) && r.slice(1).every((v) => Number.isFinite(Number(v))))) return { kind: 'windows', format: 'list' };
    return rows.slice(1).every((r) => r.every((v) => Number.isFinite(Number(v)) || v === '')) && rows.length > 1 ? { kind: 'table', format: e || 'text' } : { kind: null };
  }

  M3D.FelIO = { classify, FelError, source, topology, trajectory, memory, validate, table, hills, windows, abf, grid, minImage, cellFrom, volume, guessBonds, guessElement, massOf, attach, WATER, AMINO, ext };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.FelIO;
})(typeof window !== 'undefined' ? window : globalThis);
