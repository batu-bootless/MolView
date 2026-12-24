/*
 * Harici kuantum programı girdisi (.gjf/.com) okuma ve yazma.
 *
 * Biçim: Link0 satırları (%chk, %mem, %nproc…) · anahtar kelime satırları (# ile başlar, boş satıra kadar) ·
 * boş satır · başlık (boş satıra kadar) · boş satır · "yük çokluk" (ONIOM'da birden çok çift) · molekül
 * (Kartezyen ya da Z-matris, isteğe bağlı değişken bölümleri) · boş satır · ek bölümler (bağlantı, kısıtlar,
 * temel set, çekirdek potansiyeli, çözücü seçenekleri…). Birden çok iş "--Link1--" ile ayrılır.
 *
 * parse(text)  → { jobs: [job], warnings }   job: {link0, route, routeText, title, charge, mult, atoms, zmatrix,
 *                  connectivity, modredundant, sections, model: {patch, notes, unsupported, jobs}}
 * write({model, atoms, title, charge, mult, link0}) → { text, notes, unsupported }
 *
 * Anahtar kelime eşlemesi js/qm-io/route-map.js'tedir. DOM kullanmaz; birim testleri doğrudan sınar.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const RM = () => M3D.RouteMap || require('./route-map.js');
  const ZM = () => M3D.ZMat || require('./zmat.js');
  const CD = () => M3D.CalcData || (typeof require === 'function' ? require('../calc-data.js') : null);

  const CP = () => M3D.CalcPaths || (typeof require === 'function' ? require('../calc-paths.js') : null);
  const CR = () => M3D.CalcCorr || (typeof require === 'function' ? require('../calc-corr.js') : null);

  const SYMS = () => (CD() ? CD().SYMBOLS : null);

  const VAR_LINE = /^\s*[A-Za-z_][\w.]*\s*(=\s*|\s+)[-+.\d]/;
  const VAR_HEAD = /^\s*(variables|constants)\s*:?\s*$/i;
  const isVarBlock = (b) => !!(b && b.length && b.every((l) => VAR_LINE.test(l) || VAR_HEAD.test(l)));

  /** Satırları boş satırlarla bloklara ayırır (boşluk içeren satırlar da boş sayılır). */
  function blocks(lines) {
    const out = [];
    let cur = [];
    for (const l of lines) {
      if (!l.trim()) { out.push(cur); cur = []; } else cur.push(l);
    }
    out.push(cur);
    return out;
  }

  /** Bir molekül bloğu: yük/çokluk satırı, atomlar (kartezyen ya da Z-matris) ve değişkenler. {bi}: sıradaki blok. */
  function readMolecule(bl, bi, geomCheck, warnings) {
    const mol = bl[bi] || [];
    bi++;
    if (!mol.length) throw new Error('Girdi dosyasında yük ve çokluk satırı bulunamadı');
    const cm = mol[0].trim().split(/[\s,]+/).map(Number);
    if (cm.length < 2 || cm.some((x) => !Number.isFinite(x))) throw new Error(`Yük ve çokluk satırı okunamadı: "${mol[0].trim()}"`);
    const out = { charge: cm[0], mult: cm[1], pairs: cm, atoms: [], zmatrix: false, variables: null, fragOf: [], layers: false, atomLines: [], varLines: [] };
    if (!geomCheck) {
      const molLines = mol.slice(1);
      // Değişken bölümü: molekül bloğunun içinde "Variables:" ile ya da ayrı (sonraki) blokta
      let atomLines = molLines;
      let varLines = [];
      const vi = molLines.findIndex((l) => VAR_HEAD.test(l));
      if (vi >= 0) { atomLines = molLines.slice(0, vi); varLines = molLines.slice(vi); }
      const usesVars = atomLines.slice(1).some((l) => l.trim().split(/[\s,]+/).slice(1).some((t) => /^[-+]?[A-Za-z_]/.test(t) && !/^[HML]$/.test(t)));
      if (usesVars && !varLines.length && isVarBlock(bl[bi])) {
        varLines = bl[bi];
        bi++;
        // "Constants:" ikinci bir blokta olabilir
        if (isVarBlock(bl[bi])) { varLines = varLines.concat(bl[bi]); bi++; }
      }
      // Parça/izotop etiketleri (C(Fragment=1), C(Iso=13)) ve ONIOM katman sütunları (… x y z H) atılır
      const clean = atomLines.map((l) => {
        const f = /\([^)]*\bfragment=(\d+)/i.exec(l);
        out.fragOf.push(f ? Number(f[1]) : null);
        const t = l.replace(/\((?:fragment|iso|spin|zeff|qmom|nmagm|znuc|radnuclear)=[^)]*\)/ig, '');
        const m = /^\s*(\S+)\s+(?:(?:0|-1)\s+)?([-+\d.eEdD]+)\s+([-+\d.eEdD]+)\s+([-+\d.eEdD]+)\s+[HML](?:\s.*)?$/.exec(t);
        return m ? `${m[1]} ${m[2]} ${m[3]} ${m[4]}` : t;
      });
      const z = ZM().parse([...clean, '', ...varLines], { symbols: SYMS() });
      out.atoms = z.atoms;
      out.zmatrix = !z.cartesian;
      out.variables = Object.keys(z.variables).length ? z.variables : null;
      out.atomLines = clean;
      out.varLines = varLines;
      for (const w of z.warnings) warnings.push(w);
    }
    return { ...out, bi };
  }

  const MOD_TYPE = { X: 'atom', B: 'distance', A: 'angle', D: 'dihedral' };
  /** ModRedundant satırları → kısıtlar ve tarama koordinatları. */
  function applyModRedundant(list, atoms, model, structure) {
    const cons = [];
    const scan = [];
    for (const r of list) {
      const type = MOD_TYPE[r.kind];
      const ok = type && r.atoms.length && r.atoms.every((i) => i != null && i >= 0 && i < atoms.length);
      const text = `${r.kind || ''} ${r.atoms.map((i) => (i == null ? '*' : i + 1)).join(' ')} ${r.action}`.trim();
      if (r.action === 'F' && ok) cons.push({ type, atoms: r.atoms.slice(), value: type === 'atom' ? null : r.value ?? null });
      else if (r.action === 'S' && ok && type !== 'atom' && r.steps > 0 && Number.isFinite(r.step)) {
        const start = r.value ?? CP().measure(atoms, type, r.atoms);
        scan.push({ type, atoms: r.atoms.slice(), start: r.value ?? null, end: Number((start + r.steps * r.step).toFixed(4)), points: r.steps + 1 });
      } else if (['A', 'B', 'K', 'R', 'D', 'H', ''].includes(r.action) && r.value == null) model.notes.push(`"${text}": iç koordinat tanımı gerekmez, yok sayıldı`);
      else model.unsupported.push({ key: text, msg: 'Bu kısıt satırı kuruluma alınamadı' });
    }
    if (cons.length) structure.constraints = cons;
    if (scan.length) { structure.scanCoords = scan; model.patch.jobType = 'scan'; model.patch.scanMode = 'relaxed'; }
  }

  /** Z-matris taraması ("R 1.0 5 0.1" değişkenleri) → tarama koordinatları. */
  function zmatScan(mol, model, structure) {
    const scan = [];
    for (const raw of mol.varLines) {
      const m = /^\s*([A-Za-z_][\w.]*)\s*(?:=\s*|\s+)([-+\d.]+)\s+(?:S\s+)?(\d+)\s+([-+\d.]+)\s*$/i.exec(raw.replace(/!.*$/, ''));
      if (!m) continue;
      const use = [];
      mol.atomLines.forEach((l, i) => {
        const t = l.trim().split(/[\s,]+/);
        [2, 4, 6].forEach((k) => { if (t[k] && t[k].replace(/^[-+]/, '') === m[1]) use.push([i, ...[1, 3, 5].slice(0, k / 2).map((j) => Number(t[j]) - 1), t[k][0] === '-' ? -1 : 1]); });
      });
      const u = use[0];
      const idx = u && u.slice(0, -1);
      if (use.length !== 1 || !idx.every((i) => Number.isInteger(i) && i >= 0)) {
        model.unsupported.push({ key: m[1], msg: 'Bu tarama değişkeni tek bir uzaklık, açı ya da dihedrale karşılık gelmiyor; koordinatı elle ekleyin' });
        continue;
      }
      const sign = u[u.length - 1];
      const type = { 2: 'distance', 3: 'angle', 4: 'dihedral' }[idx.length];
      const n = Number(m[3]);
      scan.push({ type, atoms: idx, start: null, end: Number((sign * (Number(m[2]) + n * Number(m[4]))).toFixed(4)), points: n + 1 });
    }
    if (scan.length) structure.scanCoords = scan;
    else model.unsupported.push({ key: 'Scan', msg: 'Taranacak Z-matris değişkeni bulunamadı; koordinatı elle ekleyin' });
  }

  /** Gen/GenECP bölümleri → kendi temel set metni; yalnız adla verilmişse listedeki temel set. */
  function readBasis(route, sections, model, structure) {
    const list = sections.filter((s) => /^\*{4}/m.test(s) || /-ECP\b/i.test(s));
    const names = new Set();
    for (const s of list) for (const l of s.split('\n')) { const t = l.trim(); if (/^(?:\d-\d+\+*g|(?:aug-)?cc-p|def2|lanl|sto-|sdd)/i.test(t)) names.add(t.toLowerCase()); }
    const fail = (msg) => model.unsupported.push({ key: route.basisRaw || 'Gen', msg });
    if (!list.length) { fail('Temel set bölümü bulunamadı; temel set seçimi değişmedi'); return; }
    if (names.size) {
      const known = [...names].map((n) => RM().BASIS_IN[n]).filter(Boolean);
      if (names.size === 1 && known.length === 1) { model.patch.basis = known[0]; return; }
      fail('Elementlere göre adla seçilen temel setler okunamıyor; kurulumda "Kendi temel seti" bölümünü kullanın');
      return;
    }
    const text = list.join('\n');
    const p = CR() ? CR().parseBasisText(text) : { els: {}, errors: ['?'] };
    if (p.errors.length || !Object.keys(p.els).length) { fail(`Temel set bölümü okunamadı: ${p.errors[0] || 'boş'}`); return; }
    structure.basisText = text;
    for (const s of list) sections.splice(sections.indexOf(s), 1);
  }

  /** Dalga boyu satırı ("589.3nm 0.1 20000cm") → nm listesi; birimsiz değer Hartree'dir. */
  function readWaves(sections) {
    const re = /^\s*(?:[\d.]+\s*(?:nm|cm|ev|h)?[\s,]*)+$/i;
    const k = sections.findIndex((s) => re.test(s));
    if (k < 0) return '';
    const out = [];
    for (const m of sections[k].matchAll(/([\d.]+)\s*(nm|cm|ev|h)?/gi)) {
      const v = Number(m[1]);
      const u = (m[2] || 'h').toLowerCase();
      const nm = u === 'nm' ? v : u === 'cm' ? 1e7 / v : u === 'ev' ? 1239.841984 / v : 45.56335253 / v;
      if (v > 0 && Number.isFinite(nm)) out.push(Number(nm.toFixed(2)));
    }
    sections.splice(k, 1);
    return out.join(' ');
  }

  function parseOne(text, warnings) {
    const lines = text.replace(/\r/g, '').split('\n').map((l) => l.replace(/\t/g, ' '));
    let i = 0;
    while (i < lines.length && !lines[i].trim()) i++;
    const link0 = {};
    while (i < lines.length && /^\s*%/.test(lines[i])) {
      const m = /^\s*%\s*([\w-]+)\s*(?:=\s*(.*))?$/.exec(lines[i]);
      if (m) link0[m[1].toLowerCase()] = m[2] != null ? m[2].trim() : true;
      i++;
    }
    while (i < lines.length && !lines[i].trim()) i++;
    const routeLines = [];
    while (i < lines.length && lines[i].trim()) { routeLines.push(lines[i].trim()); i++; }
    if (!routeLines.length || !/^#/.test(routeLines[0])) throw new Error('Girdi dosyasında anahtar kelime satırı (# ile başlayan) bulunamadı');
    const routeText = routeLines.join(' ');
    const route = RM().parseRoute(routeText);
    const kwNames = new Set(route.keywords.map((k) => k.name));
    const kwOpt = (n) => (route.keywords.find((k) => k.name === n) || { options: {} }).options;
    const geomCheck = ['geom', 'geometry'].some((n) => { const o = kwOpt(n); return o.check || o.allcheck || o.allchk || o.checkpoint; });
    const allCheck = ['geom', 'geometry'].some((n) => { const o = kwOpt(n); return o.allcheck || o.allchk; });
    const rest = lines.slice(i + 1);
    const bl = blocks(rest);
    let bi = 0;
    while (bi < bl.length && !bl[bi].length) bi++;
    let title = '';
    if (!allCheck) {
      title = (bl[bi] || []).map((l) => l.trim()).join(' ');
      bi++;
    }
    let mol = { charge: 0, mult: 1, pairs: [], atoms: [], zmatrix: false, variables: null, fragOf: [], atomLines: [], varLines: [] };
    const more = []; // QST2/QST3: ürün ve geçiş durumu tahmini
    if (!allCheck) {
      mol = readMolecule(bl, bi, geomCheck, warnings);
      bi = mol.bi;
      const opt = { ...kwOpt('opt'), ...kwOpt('optimize'), ...kwOpt('optimization') };
      for (let k = opt.qst3 ? 2 : opt.qst2 ? 1 : 0; k > 0; k--) {
        while (bi < bl.length && !bl[bi].length) bi++;
        const t = (bl[bi] || []).join(' ').trim();
        const m = readMolecule(bl, bi + 1, false, warnings);
        bi = m.bi;
        more.push({ title: t, atoms: m.atoms });
      }
    }
    const { charge, mult, atoms, zmatrix, variables } = mol;
    // Ek bölümler
    const extra = bl.slice(bi).filter((b) => b.length);
    let connectivity = null;
    let modredundant = null;
    const sections = [];
    for (const b of extra) {
      const connLike = !connectivity && b.every((l) => /^\s*\d+(\s+\d+\s+[\d.]+)*\s*$/.test(l))
        && b.every((l, k) => Number(l.trim().split(/\s+/)[0]) === k + 1);
      if (connLike) {
        connectivity = b.map((l) => {
          const t = l.trim().split(/\s+/).map(Number);
          const bonds = [];
          for (let k = 1; k + 1 < t.length; k += 2) bonds.push([t[k] - 1, t[k + 1]]);
          return { atom: t[0] - 1, bonds };
        });
        if (!(kwNames.has('geom') && kwOpt('geom').connectivity)) warnings.push('Bağlantı bölümü anahtar kelimesiz (Geom=Connectivity) bulundu; bağlar okundu');
        continue;
      }
      if (!modredundant && b.every((l) => /^\s*([BADLXOFS]\s+)?[\d*]+(\s+[\d*]+){0,3}(\s+=?-?\d+\.\d*)?\s+[FSABRKDH](\s+[-\d.]+)*\s*$/i.test(l) || /^\s*[BADLX]\s+\d+(\s+\d+){0,3}\s+[FSABRKDH]?(\s+[-\d.]+)*\s*$/i.test(l))) {
        modredundant = b.map((l) => parseModRedundant(l)).filter(Boolean);
        continue;
      }
      sections.push(b.join('\n'));
    }
    const model = RM().routeToModel(route);
    // Kısıtlar/tarama satırları
    const structure = {}; // yapıya özgü alanlar: molekül kurulduktan sonra modele yazılır
    if (modredundant && modredundant.length && atoms.length) applyModRedundant(modredundant, atoms, model, structure);
    if (kwNames.has('scan')) zmatScan(mol, model, structure);
    if (more.length) {
      const same = (s) => s.atoms.length === atoms.length && s.atoms.every((a, i) => a[0] === atoms[i][0]);
      if (!more.every(same)) model.unsupported.push({ key: 'QST', msg: 'Girdi ve ürün yapılarının atom sırası aynı değil' });
      else {
        structure.nebProduct = { title: more[0].title || 'Ürün', atoms: more[0].atoms };
        if (more[1]) structure.nebGuess = { title: more[1].title || 'Geçiş durumu tahmini', atoms: more[1].atoms };
      }
    }
    const parts = [...new Set(mol.fragOf.filter((f) => f != null))].sort((a, b) => a - b);
    const frags = parts.length > 1 && mol.fragOf.every((f) => f != null) && ['bsse', 'bs'].includes(model.patch.jobType);
    if (frags) {
      structure.frags = parts.map((f, k) => {
        const m = mol.pairs[3 + 2 * k];
        return { atoms: mol.fragOf.map((x, i) => (x === f ? i + 1 : 0)).filter(Boolean).join(' '), charge: mol.pairs[2 + 2 * k] || 0, mult: Math.abs(m) || 1, flip: m < 0 || (!(m < 0) && k > 0 && !mol.pairs.some((x) => x < 0)) };
      });
    } else if (model.patch.jobType === 'bsse') model.notes.push('Parça etiketi (Fragment=) bulunamadı; parçalar kendiliğinden bulunur');
    if (route.basis === 'gen' || route.basis === 'genecp' || kwNames.has('gen') || kwNames.has('genecp')) readBasis(route, sections, model, structure);
    if (kwOpt('cphf').rdfreq) {
      const w = readWaves(sections);
      if (w) model.patch[model.patch.polarRot ? 'polarRotWaves' : 'polarWaves'] = w;
    }
    if (kwNames.has('charge')) {
      const k = sections.findIndex((s) => s.split('\n').every((l) => { const t = l.trim().split(/[\s,]+/); return t.length === 4 && t.every((x) => Number.isFinite(Number(x))); }));
      if (k >= 0) { structure.points = sections[k].split('\n').map((l) => l.trim().split(/[\s,]+/).join(' ')).join('\n'); sections.splice(k, 1); } else model.unsupported.push({ key: 'Charge', msg: 'Nokta yük bölümü (x y z q) bulunamadı' });
    }
    const eps = model.patch.solvent && sections.map((s) => /\beps\s*=\s*([\d.]+)/i.exec(s)).find(Boolean);
    if (eps) model.patch.solvent.eps = Number(eps[1]);
    if (link0.nproc || link0.nprocshared) model.notes.push('İşlemci sayısı (%nproc) yok sayıldı; Ayarlar › Hesap motorları geçerlidir');
    if (link0.mem) model.notes.push('Bellek (%mem) yok sayıldı; Ayarlar › Hesap motorları geçerlidir');
    if (mol.pairs.length > 2 && !frags) model.unsupported.push({ key: 'yük/çokluk', msg: 'Birden çok yük/çokluk çifti (parçalar ya da ONIOM katmanları) yalnız ilk çiftle okundu' });
    model.patch.charge = charge;
    model.patch.mult = mult;
    if (geomCheck && !atoms.length) model.notes.push('Molekül girdide yok (denetim dosyasından okunur); açık molekül kullanılacak');
    return {
      link0, route, routeText, title, charge, mult, atoms, zmatrix, variables, connectivity, modredundant, sections, model, structure,
      geomCheck,
    };
  }

  /** "B 1 2 F", "D 1 2 3 4 S 10 15.0", "1 2 3 F" → {kind, atoms, action, steps?, step?} */
  function parseModRedundant(line) {
    const t = line.trim().split(/\s+/);
    let kind = null;
    if (/^[BADLXO]$/i.test(t[0])) kind = t.shift().toUpperCase();
    const at = [];
    while (t.length && /^(\d+|\*)$/.test(t[0])) at.push(t.shift());
    const value = t.length > 1 && /^=?-?\d+(\.\d*)?$/.test(t[0]) ? Number(t.shift().replace('=', '')) : null;
    if (!kind) kind = ({ 1: 'X', 2: 'B', 3: 'A', 4: 'D' })[at.length] || null;
    const action = (t.shift() || '').toUpperCase();
    const nums = t.map(Number);
    const out = { kind, atoms: at.map((a) => (a === '*' ? null : Number(a) - 1)), action, ...(value == null ? {} : { value }) };
    if (action === 'S') { out.steps = nums[0]; out.step = nums[1]; }
    return out;
  }

  /**
   * Bir girdi dosyasını okur (birden çok iş "--Link1--" ile ayrılmış olabilir).
   * @returns {{jobs: object[], warnings: string[]}}
   */
  function parse(text) {
    const warnings = [];
    const parts = String(text || '').replace(/\r/g, '').split(/^\s*-+\s*link1\s*-+\s*$/im);
    const jobs = [];
    for (const p of parts) {
      if (!p.trim()) continue;
      jobs.push(parseOne(p, warnings));
    }
    if (!jobs.length) throw new Error('Girdi dosyası boş');
    // Sonraki işlerde Geom=Check: önceki işin molekülü kullanılır
    for (let k = 1; k < jobs.length; k++) if (!jobs[k].atoms.length && jobs[k - 1].atoms.length) {
      jobs[k].atoms = jobs[k - 1].atoms.map((a) => a.slice());
      if (jobs[k].geomCheck) { jobs[k].charge = jobs[k].charge || jobs[k - 1].charge; }
    }
    return { jobs, warnings };
  }

  const fmtC = (v) => {
    const s = Number(v).toFixed(8);
    return (s === '-0.00000000' ? '0.00000000' : s).padStart(14);
  };

  /**
   * Kurulum modelinden girdi dosyası.
   * @param {{model: object, atoms: Array, title?: string, charge?: number, mult?: number, chk?: string, nproc?: number, memMB?: number, zmatrix?: boolean}} o
   */
  function write(o) {
    const model = o.model || {};
    const r = RM().modelToRoute(model, o.atoms);
    const out = [];
    if (o.chk) out.push(`%chk=${o.chk}`);
    if (o.memMB) out.push(`%mem=${Math.max(100, Math.round(o.memMB))}MB`);
    if (o.nproc) out.push(`%nprocshared=${Math.max(1, Math.round(o.nproc))}`);
    out.push(r.route);
    out.push('');
    out.push(String(o.title || 'MolView').replace(/[\r\n]+/g, ' ').trim() || 'MolView');
    out.push('');
    const charge = o.charge != null ? o.charge : model.charge || 0;
    const mult = o.mult != null ? o.mult : model.mult || 1;
    out.push(`${charge} ${mult}`);
    const atoms = o.atoms || [];
    if (o.zmatrix) out.push(ZM().write(atoms.map((a) => [a[0], +a[1], +a[2], +a[3]]), { variables: true }));
    else for (const a of atoms) out.push(` ${String(a[0]).padEnd(2)} ${fmtC(a[1])} ${fmtC(a[2])} ${fmtC(a[3])}`);
    out.push('');
    for (const s of r.sections) { out.push(s); out.push(''); }
    out.push('');
    return { text: out.join('\n'), notes: r.notes, unsupported: r.unsupported, route: r.route };
  }

  /** İlk işin okunur özeti (girdi denetimi penceresi için). */
  function summarize(parsed) {
    const j = parsed.jobs[0];
    return {
      jobs: parsed.jobs.length,
      title: j.title,
      natoms: j.atoms.length,
      charge: j.charge,
      mult: j.mult,
      zmatrix: j.zmatrix,
      route: j.routeText,
      patch: j.model.patch,
      structure: j.structure,
      notes: j.model.notes.concat(parsed.warnings),
      unsupported: j.model.unsupported,
    };
  }

  const api = { parse, write, summarize, parseModRedundant };
  M3D.Gjf = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
