/*
 * Katmanlı hesap (ONIOM) ve dış nokta yükler: katman tanımı, bağ atomları, doğrulama, süre, form bölümü, sonuç sekmesi;
 * protein cebinden hesaplanabilir küme kurma (kalıntı seçimi, uç hidrojenleri, dondurulacak atomlar).
 *
 * Seçilen yöntem yüksek katmanındır. Alt katmanların yöntemi LOWS listesinden gelir. Atom numaraları metinlerde 1'den,
 * kodda 0'dan başlar. Sürücüdeki karşılıkları: engines/oniom_eng.py, oniom_opt.py, props/ptchg.py.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const req = (name, file) => () => M3D[name] || (typeof require === 'function' ? require(file) : null);
  const U = req('QMUnits', './qm-units.js');
  const D = req('CalcData', './calc-data.js');
  const P = req('CalcPaths', './calc-paths.js');
  const CR = req('CalcCorr', './calc-corr.js');
  const B = req('Build', './builder3d.js');
  const PR = req('Protein', './protein.js');

  // Alt katman düzeyleri; basis varsa temel setli yöntem
  const LOWS = [
    { key: 'gfnff', label: 'GFN-FF', level: { method: 'gfnff' }, desc: 'Kuvvet alanı; binlerce atom' },
    { key: 'gfn2', label: 'GFN2', level: { method: 'gfn2' }, desc: 'Yarı-ampirik; birkaç yüz atom' },
    { key: 'gfn1', label: 'GFN1', level: { method: 'gfn1' }, desc: 'Yarı-ampirik; metal içeren çevreler' },
    { key: 'pm7', label: 'PM7', level: { method: 'pm7' }, desc: 'Yarı-ampirik; birkaç yüz atom' },
    { key: 'pm6-d3h4', label: 'PM6-D3H4', level: { method: 'pm6-d3h4' }, desc: 'Yarı-ampirik; hidrojen bağlı çevreler' },
    { key: 'hf', label: 'HF/def2-SVP', level: { method: 'hf', basis: 'def2-svp' }, desc: 'Ab initio; küçük çevreler' },
    { key: 'pbe', label: 'PBE-D3(BJ)/def2-SVP', level: { method: 'dft', xc: 'pbe', basis: 'def2-svp', disp: 'd3bj', df: true }, desc: 'DFT; küçük çevreler' },
  ];
  const LOW = Object.fromEntries(LOWS.map((x) => [x.key, x]));
  const CHEAP = ['gfnff', 'gfn2', 'gfn1', 'pm7', 'pm6-d3h4'];
  const EMBED = [
    { key: 'mech', label: 'Mekanik', desc: 'Katmanlar arası etkileşim düşük düzeyde hesaplanır' },
    { key: 'charge', label: 'Elektronik (nokta yükler)', desc: 'Yüksek katman, çevrenin atom yükleri içinde hesaplanır; yüklü ve kutuplu çevrelerde önerilir' },
  ];
  const SOLVENT = [{ key: '', label: 'Yok (gaz fazı)' }, { key: 'water', label: 'Su (ALPB)' }];
  const JOBS = ['sp', 'opt', 'optfreq', 'freq', 'scan', 'ts', 'neb', 'irc', 'md'];
  const COLOR = { high: '#2563eb', mid: '#0d9488', low: '#94a3b8' };
  const NAME = { high: 'Yüksek', mid: 'Orta', low: 'Düşük' };
  const SETUP_KEYS = ['layersOn', 'layHigh', 'layMid', 'layLow', 'layMidLevel', 'layEmbed', 'laySolvent', 'layCharge', 'layMult', 'layMidCharge', 'layMidMult', 'points'];
  const STRUCTURE_KEYS = ['layersOn', 'layHigh', 'layMid', 'layCharge', 'layMult', 'layMidCharge', 'layMidMult', 'points'];

  const defaults = () => ({ layersOn: false, layHigh: '', layMid: '', layLow: 'gfnff', layMidLevel: 'gfn2', layEmbed: 'mech', laySolvent: '', layCharge: null, layMult: null, layMidCharge: null, layMidMult: null, points: '' });
  const full = (m) => ({ ...defaults(), ...m });
  const on = (m) => !!(m && m.layersOn);
  const atomsOf = (text) => P().parseAtoms(text, null).atoms;
  const blank = (v) => v === null || v === undefined || v === '';

  /* ---------- Katmanlar ---------- */

  /** Kovalent bağlar [i, j] (sürücüdeki geom.bonds ile aynı ölçü: 1,25 × yarıçap toplamı). */
  let bondCache = { atoms: null, out: null };
  function bonds(atoms) {
    if (bondCache.atoms === atoms) return bondCache.out;
    const R = atoms.map((a) => radius(a[0]));
    const cell = 1.25 * 2 * Math.max(0.8, ...R);
    const grid = new Map();
    const out = [];
    atoms.forEach((a, i) => {
      const c = [1, 2, 3].map((k) => Math.floor(a[k] / cell));
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
        for (const j of grid.get(`${c[0] + x},${c[1] + y},${c[2] + z}`) || []) {
          const b = atoms[j];
          if (Math.hypot(a[1] - b[1], a[2] - b[2], a[3] - b[3]) < 1.25 * (R[i] + R[j])) out.push([j, i]);
        }
      }
      const k = c.join();
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(i);
    });
    bondCache = { atoms, out };
    return out;
  }
  const RAD = { H: 0.31, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57, Na: 1.66, Mg: 1.41, Al: 1.21, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02, K: 2.03, Ca: 1.76, Mn: 1.39, Fe: 1.32, Co: 1.26, Ni: 1.24, Cu: 1.32, Zn: 1.22, Se: 1.2, Br: 1.2, I: 1.39 };
  const radius = (s) => RAD[s] || 1.4;

  /* s, d ve f öbeği metalleri (sürücüdeki geom.METALS): bağları iyonik ya da eşgüdümlü; sınır bunları kesince uç kapatılmaz */
  const METALS = new Set('Li Na K Rb Cs Fr Mg Ca Sr Ba Ra Sc Ti V Cr Mn Fe Co Ni Cu Zn Y Zr Nb Mo Tc Ru Rh Pd Ag Cd La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Ac Th Pa U Np Pu Am Cm'.split(' '));

  /** {high, mid, low, errors, cuts: [{inner, outer, layer, double}]} — atomlar 0'dan. */
  function layersOf(model, mol) {
    const m = full(model);
    const atoms = (mol && mol.atoms) || [];
    const errors = [];
    const read = (text, name) => {
      const p = P().parseAtoms(text, atoms.length || null);
      if (p.error) errors.push(`${name} katman: ${p.error}`);
      return p.atoms;
    };
    const high = String(m.layHigh || '').trim() ? read(m.layHigh, NAME.high) : [];
    const mid = String(m.layMid || '').trim() ? read(m.layMid, NAME.mid) : [];
    const both = high.filter((i) => mid.includes(i));
    if (both.length) errors.push(`${both.length} atom hem yüksek hem orta katmanda: ${CR().rangeText(both)}`);
    const up = new Set([...high, ...mid]);
    const low = atoms.map((_, i) => i).filter((i) => !up.has(i));
    if (!high.length && !errors.length) errors.push('Yüksek katmana en az bir atom alın');
    else if (atoms.length && !low.length) errors.push('Düşük katmanda atom kalmadı; bütün atomlar üst katmanlardaysa katmanlı hesaba gerek yok');
    const cuts = [];
    if (atoms.length && !errors.length) {
      const cut = (set, layer) => {
        for (const [i, j] of bonds(atoms)) {
          if (set.has(i) === set.has(j) || METALS.has(atoms[i][0]) || METALS.has(atoms[j][0])) continue;
          const [a, b] = set.has(i) ? [i, j] : [j, i];
          const d = Math.hypot(...[1, 2, 3].map((k) => atoms[a][k] - atoms[b][k]));
          const h = atoms[a][0] === 'H' || atoms[b][0] === 'H';
          cuts.push({ inner: a, outer: b, layer, hydrogen: h, double: !h && d < 0.92 * (radius(atoms[a][0]) + radius(atoms[b][0])) });
        }
      };
      cut(new Set(high), 'high');
      if (mid.length) cut(up, 'mid');
    }
    return { high, mid, low, errors, cuts };
  }

  /** Yüksek katmanın hidrojenle kapatılmış molekülü ({atoms, charge, mult}); süre ve temel set denetimi için. */
  function modelMol(model, mol, L = layersOf(model, mol)) {
    const m = full(model);
    const at = mol.atoms;
    const atoms = L.high.map((i) => at[i].slice());
    for (const c of L.cuts.filter((x) => x.layer === 'high')) {
      const [a, b] = [at[c.inner], at[c.outer]];
      const g = (radius(a[0]) + radius('H')) / (radius(a[0]) + radius(b[0]));
      atoms.push(['H', ...[1, 2, 3].map((k) => a[k] + g * (b[k] - a[k]))]);
    }
    return { atoms, charge: blank(m.layCharge) ? Number(m.charge) || 0 : Number(m.layCharge), mult: blank(m.layMult) ? Number(m.mult) || 1 : Number(m.layMult) };
  }

  function levelExtras(model) {
    const m = full(model);
    if (!on(m)) return {};
    const o = { high: atomsOf(m.layHigh).map((i) => i + 1), low_level: { ...(LOW[m.layLow] || LOW.gfnff).level }, embed: m.layEmbed === 'charge' ? 'charge' : 'mech' };
    if (!blank(m.layCharge)) o.charge = Number(m.layCharge);
    if (!blank(m.layMult)) o.mult = Number(m.layMult);
    const mid = atomsOf(m.layMid);
    if (mid.length) {
      o.mid = mid.map((i) => i + 1);
      o.mid_level = { ...(LOW[m.layMidLevel] || LOW.gfn2).level };
      if (!blank(m.layMidCharge)) o.mid_charge = Number(m.layMidCharge);
      if (!blank(m.layMidMult)) o.mid_mult = Number(m.layMidMult);
    }
    return { oniom: o };
  }

  /** Adımın çözücüsü: katmanlı hesapta yalnız düşük katmana uygulanır. */
  function solventOf(model) {
    const m = full(model);
    return on(m) && m.laySolvent === 'water' ? { model: 'alpb', name: 'water' } : null;
  }

  /** "x y z yük" satırları (Å, e). Virgül ondalık ayırıcı olabilir. */
  let ptCache = { text: null, out: null };
  function parsePoints(text) {
    if (ptCache.text === text) return ptCache.out;
    const rows = [];
    let error = null;
    String(text || '').split(/\r?\n/).forEach((ln, n) => {
      const s = ln.replace(/[#!].*$/, '').trim();
      if (!s || error) return;
      const w = s.split(/[\s;]+/).map((x) => Number(x.replace(',', '.')));
      if (w.length !== 4 || !w.every(Number.isFinite)) error = `${n + 1}. satır: x, y, z ve yük (4 sayı) olmalı`;
      else rows.push(w);
    });
    if (!error && rows.length > 200000) error = 'En çok 200 000 nokta yük verilebilir';
    ptCache = { text, out: { rows: error ? [] : rows, error } };
    return ptCache.out;
  }

  function stepOptions(model) {
    const m = full(model);
    const p = on(m) || !CR().usesBasis(m.method) ? { rows: [] } : parsePoints(m.points);
    return p.rows.length ? { point_charges: p.rows } : {};
  }

  /* ---------- Doğrulama ---------- */

  function validatePoints(m, mol, err, warn) {
    if (!String(m.points || '').trim()) return;
    const p = parsePoints(m.points);
    if (p.error) { err('E_INPUT', `Nokta yükler: ${p.error}`); return; }
    if (!CR().usesBasis(m.method)) { warn('W_POINTS', 'Dış nokta yükler yalnız HF, DFT ve MP2 hesaplarında uygulanır'); return; }
    if (m.solvent && m.solvent.model && m.solvent.model !== 'none') err('E_UNSUP', 'Dış nokta yükler örtük çözücüyle birlikte kullanılamaz', { solvent: { model: 'none' } });
    if (!['sp', 'opt', 'optfreq', 'freq', 'scan', 'ts', 'irc', 'neb', 'td', 'nmr'].includes(m.jobType)) err('E_UNSUP', 'Bu iş türü dış nokta yüklerle yapılmaz', { points: '' });
    const near = mol.atoms.length * p.rows.length < 2e6 && p.rows.findIndex((r) => mol.atoms.some((a) => Math.hypot(a[1] - r[0], a[2] - r[1], a[3] - r[2]) < 0.2));
    if (near !== false && near >= 0) err('E_INPUT', `${near + 1}. nokta yük bir atomun üstünde; listeden moleküle ait atomları çıkarın`);
  }

  /**
   * Katmanlı hesabın doğrulaması. base: S.validate(model, mol). Yüksek katman kendi molekülüyle, düşük katman bütün
   * molekülle ayrı ayrı denetlenir.
   */
  function validate(model, mol, base) {
    const m = full(model);
    const errors = [];
    const warnings = [];
    const err = (code, msg, fix) => errors.push({ code, msg, ...(fix ? { fix } : {}) });
    const warn = (code, msg) => warnings.push({ code, msg });
    const off = { ...m, layersOn: false, points: '', solvent: { model: 'none' } };
    if (!JOBS.includes(m.jobType)) {
      err('E_UNSUP', 'Bu iş türü katmanlı (ONIOM) hesapla yapılmaz', { layersOn: false });
      return { errors, warnings, natoms: mol.atoms.length, nbf: null };
    }
    const L = layersOf(m, mol);
    const lowKey = (LOW[m.layLow] || LOW.gfnff).level;
    const whole = base({ ...off, ...lowKey, props: D().DEFAULT_PROPERTIES.slice(), raman: false, hessian: 'auto', ref: 'auto', field: '', cubes: false }, mol);
    for (const e of whole.errors) errors.push(e.fix && e.fix.method ? { code: e.code, msg: `Düşük katman: ${e.msg}` } : e);
    for (const w of whole.warnings) if (!['W_ECP', 'W_DISP'].includes(w.code) && !(w.code === 'W_SIZE' && CHEAP.includes(m.layLow) && !/atom/.test(w.msg))) warnings.push(w);
    let nbf = null;
    if (L.errors.length) for (const e of L.errors) err('E_INPUT', e);
    else {
      const mm = modelMol(m, mol, L);
      const r = base({ ...off, jobType: 'sp', charge: mm.charge, mult: mm.mult, scanCoords: [], constraints: [] }, mm);
      nbf = r.nbf;
      const relabel = (e) => (e.fix && e.fix.mult != null ? { ...e, fix: { layMult: e.fix.mult } } : e);
      for (const e of r.errors) errors.push({ ...relabel(e), msg: `Yüksek katman (${mm.atoms.length} atom): ${e.msg}` });
      for (const w of r.warnings) if (w.code !== 'W_CLASH') warnings.push({ ...w, msg: `Yüksek katman: ${w.msg}` });
      if (L.mid.length) {
        const im = modelMol({ ...m, layCharge: m.layMidCharge, layMult: m.layMidMult }, mol, { high: [...L.high, ...L.mid].sort((a, b) => a - b), cuts: L.cuts.filter((c) => c.layer === 'mid').map((c) => ({ ...c, layer: 'high' })) });
        const ir = base({ ...off, ...(LOW[m.layMidLevel] || LOW.gfn2).level, jobType: 'sp', charge: im.charge, mult: im.mult, props: D().DEFAULT_PROPERTIES.slice(), scanCoords: [], constraints: [] }, im);
        for (const e of ir.errors) errors.push({ code: e.code, msg: `Orta katman (${im.atoms.length} atom): ${e.msg}`, ...(e.fix && e.fix.mult != null ? { fix: { layMidMult: e.fix.mult } } : {}) });
      }
      const dbl = L.cuts.filter((c) => c.double);
      if (dbl.length) warn('W_LINK', `Katman sınırı çoklu bir bağı kesiyor (${dbl.map((c) => bondText(mol, c)).join(', ')}); sınırı tek bağdan geçirin`);
      const hyd = L.cuts.filter((c) => c.hydrogen);
      if (hyd.length) warn('W_LINK', `Katman sınırı X–H bağından geçiyor (${hyd.slice(0, 4).map((c) => bondText(mol, c)).join(', ')}${hyd.length > 4 ? '…' : ''}); hidrojeni bağlı olduğu atomla aynı katmana alın`);
    }
    if (m.layEmbed === 'charge' && !CR().usesBasis(m.method)) err('E_UNSUP', 'Elektronik gömme için yüksek katman HF, DFT ya da MP2 olmalı', { layEmbed: 'mech' });
    if (m.layEmbed === 'charge' && ['freq', 'optfreq', 'ts'].includes(m.jobType) && mol.atoms.length > 60) warn('W_SIZE', `Elektronik gömmede Hessian ${6 * mol.atoms.length} gradyan hesabıyla alınır; mekanik gömme çok daha hızlıdır`);
    if (m.solvent && m.solvent.model && m.solvent.model !== 'none') warn('W_SOLV', 'Katmanlı hesapta çözücü, katman bölümündeki seçimden alınır');
    if (m.laySolvent && !['gfnff', 'gfn2', 'gfn1'].includes(m.layLow)) err('E_UNSUP', 'Çevrenin çözücüsü yalnız GFN ailesinden düşük katmanla kullanılır', { laySolvent: '' });
    if (String(m.field || '').trim() && CR().usesBasis(m.method)) err('E_UNSUP', 'Katmanlı hesapta dış elektrik alanı uygulanmaz', { field: '' });
    if (m.raman) err('E_UNSUP', 'Katmanlı hesapta Raman aktivitesi hesaplanmaz', { raman: false });
    return { errors, warnings, natoms: mol.atoms.length, nbf, nel: whole.nel, shell: whole.shell };
  }

  const bondText = (mol, c) => `${mol.atoms[c.inner][0]}${c.inner + 1}–${mol.atoms[c.outer][0]}${c.outer + 1}`;

  const WIN = typeof navigator !== 'undefined' && /^Win/.test(navigator.platform || '');
  /** Süre: yüksek katman kendi molekülüyle, düşük katman bütün molekülle; estimate: S.estimate. */
  function estimate(model, mol, res, base) {
    const m = full(model);
    const L = layersOf(m, mol);
    if (L.errors.length) return null;
    const mm = modelMol(m, mol, L);
    const off = { ...m, layersOn: false, solvent: { model: 'none' }, points: '' };
    const own = res.scale && Number.isFinite(res.scale.oniom) ? res.scale.oniom : null; // katmanlı işlerin kendi geçmişi varsa ailelerinki uygulanmaz
    if (own != null) res = { ...res, scale: {} };
    const a = base({ ...off, charge: mm.charge, mult: mm.mult, constraints: [] }, mm, res);
    const cheap = { ...off, ...(LOW[m.layLow] || LOW.gfnff).level, raman: false };
    const b = base({ ...cheap, jobType: 'sp' }, mol, res);
    if (!a || !b) return a || b;
    const f = own ?? 1;
    // Bütün katmanlar ucuzsa atomlar birlikte iner (sürücüde oniom_opt.together); 300-570 atomlu 5 cepte ölçüldü: 150-230 adım
    const quick = /^gfn(1|2|ff)$/;
    const joint = m.jobType === 'opt' && m.layEmbed !== 'charge' && quick.test(m.layLow) && (!L.mid.length || quick.test(m.layMidLevel))
      && mol.atoms.length - L.high.length >= 40 && !(m.constraints || []).some((c) => c.type !== 'atom' || c.value != null);
    if (joint && quick.test(m.method)) {
      const [n, k] = [mol.atoms.length / 500, mm.atoms.length / 92];
      const ff = (res.win ?? WIN) ? 0.14 + 0.4 * n * n : 0.012 + 0.04 * n * n;    // Windows paketinde program her adımda yeniden açılır
      const s = f * 190 * ((m.layLow === 'gfnff' ? ff : 0.012 + 3 * n * n) + (m.method === 'gfnff' ? 0.01 : 0.1 * k * k * (mm.atoms.some((x) => METAL.has(x[0])) ? 2 : 1)));
      return { ...a, seconds: 2 + s, low: 1 + 0.5 * s, high: 3 + 2.5 * s, memMB: Math.max(a.memMB, b.memMB) };
    }
    const calls = { sp: 1, opt: 25, optfreq: 25, freq: 1, ts: 40, irc: 80, neb: 90, scan: 60, md: 200 }[m.jobType] || 1;
    const heavy = CHEAP.includes(m.layLow) ? 0.35 : 1;                         // ardışık adımlar ilkinden ucuzdur
    const hess = ['freq', 'optfreq', 'ts'].includes(m.jobType) ? 6 * mol.atoms.length * 0.2 : 0;
    let extra = (b.seconds - 0.8) * 2 * (1 + (calls + hess) * heavy);
    // Windows paketinde kuvvet alanı süreç içinden çağrılamaz: çevre gevşerken program yüzlerce kez açılır
    if (m.layLow === 'gfnff' && calls > 1 && (res.win ?? WIN)) extra += 0.07 * calls * 25;
    if (m.layEmbed === 'charge' && ['freq', 'optfreq'].includes(m.jobType)) extra += 6 * mol.atoms.length * Math.max(0.2, base({ ...off, jobType: 'sp', forces: true, charge: mm.charge, mult: mm.mult }, mm, res).seconds - 0.8) * 0.4;
    // DFT katmanı ucuz yüzeyde önceden gevşetilmiş yapıdan başlar: gradyan sayısı yarıya iner (biotin cebi: 246 → 85 sn)
    if (joint) Object.assign(a, { seconds: 0.55 * a.seconds, low: 0.4 * a.low });
    return { ...a, seconds: 0.8 + f * (a.seconds - 0.8 + extra), low: 0.8 + f * (a.low - 0.8 + 0.4 * extra), high: 0.8 + f * (a.high - 0.8 + 2.5 * extra), memMB: Math.max(a.memMB, b.memMB) };
  }

  /* ---------- Saklama ---------- */

  function sanitize(s, setup) {
    if (LOW[s.layLow]) setup.layLow = s.layLow;
    if (LOW[s.layMidLevel]) setup.layMidLevel = s.layMidLevel;
    if (EMBED.some((x) => x.key === s.layEmbed)) setup.layEmbed = s.layEmbed;
    if (SOLVENT.some((x) => x.key === s.laySolvent)) setup.laySolvent = s.laySolvent;
    return setup;
  }
  function resetStructure(model) {
    const d = defaults();
    for (const k of STRUCTURE_KEYS) model[k] = d[k];
  }
  function fixTitle(k, val) {
    if (k === 'layersOn') return 'Katmanlı hesabı kapat';
    if (k === 'layEmbed') return 'Mekanik gömme seç';
    if (k === 'layMult') return `Yüksek katmanın çokluğunu ${val} yap`;
    if (k === 'layMidMult') return `Orta katmanın çokluğunu ${val} yap`;
    if (k === 'laySolvent') return 'Çevrenin çözücüsünü kaldır';
    if (k === 'points') return 'Nokta yükleri kaldır';
    return null;
  }
  /** Sonuç kaydındaki düzeyden kurulum. */
  function setupFromLevel(lv) {
    const o = lv && lv.oniom;
    if (!o) return {};
    const keyOf = (l) => (LOWS.find((x) => x.level.method === l.method && (x.level.xc || null) === (l.xc || null)) || LOW.gfnff).key;
    const T = (a) => CR().rangeText((a || []).map((i) => i - 1));
    return { layersOn: true, layHigh: T(o.high), layMid: T(o.mid), layLow: keyOf(o.low_level), ...(o.mid_level ? { layMidLevel: keyOf(o.mid_level) } : {}), layEmbed: o.embed, layCharge: o.charge ?? null, layMult: o.mult ?? null, layMidCharge: o.mid_charge ?? null, layMidMult: o.mid_mult ?? null };
  }

  function inputRows(model, mol) {
    const m = full(model);
    const out = [];
    if (on(m)) {
      const L = layersOf(m, mol);
      out.push(['Katmanlar', `${L.mid.length ? 3 : 2} katman (ONIOM)`], ['Yüksek katman', `${L.high.length} atom (${m.layHigh})`]);
      if (L.mid.length) out.push(['Orta katman', `${L.mid.length} atom · ${LOW[m.layMidLevel].label}`]);
      out.push(['Düşük katman', `${L.low.length} atom · ${(LOW[m.layLow] || LOW.gfnff).label}`], ['Gömme', EMBED.find((x) => x.key === m.layEmbed).label]);
      if (L.cuts.length) out.push(['Kesilen bağlar', L.cuts.map((c) => bondText(mol, c)).join(', ')]);
      if (m.laySolvent) out.push(['Çevrenin çözücüsü', 'Su (ALPB)']);
    } else if (String(m.points || '').trim() && CR().usesBasis(m.method)) {
      const p = parsePoints(m.points);
      out.push(['Dış nokta yükler', `${p.rows.length} yük, toplam ${U().fmt(p.rows.reduce((t, r) => t + r[3], 0), 3)} e`]);
    }
    return out;
  }

  /** Sürücünün etiketiyle aynı biçim: ONIOM(yüksek : orta : düşük), elektronik gömmede -EE. */
  function label(model, base) {
    const m = full(model);
    const parts = [base({ ...m, layersOn: false }), ...(String(m.layMid || '').trim() ? [(LOW[m.layMidLevel] || LOW.gfn2).label] : []), (LOW[m.layLow] || LOW.gfnff).label];
    return `ONIOM(${parts.join(' : ')})${m.layEmbed === 'charge' ? '-EE' : ''}`;
  }

  /** Bir atom kümesinin r Å çevresindeki atomlar; bağlı bulundukları grup (kovalent küme ya da kalıntı) bütün alınır. */
  function around(atoms, seed, r, whole = true) {
    const S = new Set(seed);
    const near = atoms.map((_, i) => i).filter((i) => S.has(i) || seed.some((j) => Math.hypot(...[1, 2, 3].map((k) => atoms[i][k] - atoms[j][k])) <= r));
    if (!whole) return near;
    const set = new Set(near);
    const comps = CR().components(atoms).filter((c) => c.length <= 60 && !c.some((i) => S.has(i)) && c.some((i) => set.has(i)));   // komşu küçük molekülleri bölme
    comps.flat().forEach((i) => set.add(i));
    for (const [i, j] of bonds(atoms)) {                                                                 // X–H bağını bölme
      if (atoms[i][0] === 'H' && set.has(j)) set.add(i);
      else if (atoms[j][0] === 'H' && set.has(i)) set.add(j);
    }
    return [...set].sort((a, b) => a - b);
  }

  /* ---------- Form ---------- */

  function buildSetup(env) {
    const { h, opt } = env;
    const M = () => env.model();
    const set = (o) => { Object.assign(M(), o); env.changed(); if (env.repaint) env.repaint(); };
    const inputs = {};
    const fieldL = (label, input, title, cls = '') => h('label', { class: `calc-field${cls}`, title: title || null }, h('span', { class: 'calc-label', text: label }), input);
    const sel = (key, label, list, title) => {
      const i = h('select', { 'data-key': key, 'aria-label': label, onchange: () => set({ [key]: i.value }) }, list.map((k) => opt(k.key, k.label, { title: k.desc || null })));
      inputs[key] = i;
      return fieldL(label, i, title, ' wide');
    };
    const num = (key, label, title, min, max) => {
      const i = h('input', { type: 'number', class: 'calc-num', min: String(min), max: String(max), step: '1', 'data-key': key, 'aria-label': label, placeholder: 'molekülünki', onchange: () => set({ [key]: i.value === '' ? null : Number(i.value) }) });
      inputs[key] = i;
      return fieldL(label, i, title);
    };
    const txt = (key, label, placeholder, title) => {
      const i = h('input', { type: 'text', 'data-key': key, maxlength: '20000', placeholder, 'aria-label': label, spellcheck: 'false', autocomplete: 'off', onchange: () => set({ [key]: i.value }) });
      inputs[key] = i;
      return fieldL(label, i, title, ' wide');
    };
    const btn = (label, title, onclick) => h('button', { type: 'button', class: 'btn ghost small', title, text: label, onclick });
    const picks = () => {
      const p = env.selection ? env.selection() : [];
      if (!p.length && env.toast) env.toast('Önce 3B görüntüde bir atom seçin.', 'info');
      return p;
    };
    // Bir katmana eklenen atom öbür katmandan çıkar
    const assign = (key, list, replace) => {
      const other = key === 'layHigh' ? 'layMid' : 'layHigh';
      const now = replace ? [] : atomsOf(M()[key]);
      const next = [...new Set([...now, ...list])];
      const s = new Set(next);
      set({ [key]: CR().rangeText(next), [other]: CR().rangeText(atomsOf(M()[other]).filter((i) => !s.has(i))) });
    };
    const rIn = h('input', { type: 'number', class: 'calc-num', min: '1', max: '20', step: '0.5', value: '3', 'aria-label': 'Çevre yarıçapı (Å)' });
    const layerRow = (key, label, title) => h('div', { class: 'calc-layer', 'data-layer': key },
      txt(key, label, 'ör. 1-12, 20', title),
      h('div', { class: 'calc-inline' },
        btn('Seçili atomları ekle', '3B görüntüde seçilen atomları bu katmana alır', () => { const p = picks(); if (p.length) assign(key, p); }),
        btn('Bağlı olduğu molekülü ekle', 'Seçili atomun kovalent bağlı olduğu bütün molekülü bu katmana alır', () => {
          const p = picks();
          if (p.length) assign(key, CR().components(env.mol().atoms).filter((c) => c.some((i) => p.includes(i))).flat());
        }),
        btn('Çevresini ekle', 'Bu katmandaki (boşsa seçili) atomların verilen yarıçap içindeki çevresini ekler; küçük moleküller bölünmez', () => {
          const mol = env.mol();
          if (!mol) return;
          const seed = atomsOf(M()[key]).length ? atomsOf(M()[key]) : key === 'layMid' ? atomsOf(M().layHigh) : picks();
          if (!seed.length) return;
          const high = new Set(atomsOf(M().layHigh));
          assign(key, around(mol.atoms, seed.filter((i) => i < mol.atoms.length), Number(rIn.value) || 3).filter((i) => key === 'layHigh' || !high.has(i)));
        }),
        btn('Boşalt', 'Bu katmandaki atomları düşük katmana geri verir', () => set({ [key]: '' }))));
    const sum = h('ul', { class: 'calc-layer-sum' });
    const cuts = h('p', { class: 'calc-note muted' });
    const midLevel = sel('layMidLevel', 'Orta katman yöntemi', LOWS.filter((x) => x.key !== 'gfnff'));
    const midQ = h('div', { class: 'calc-grid2' }, num('layMidCharge', 'Orta katmanın yükü', 'Yüksek ve orta katman birlikte', -50, 50), num('layMidMult', 'Orta katmanın çokluğu', 'Yüksek ve orta katman birlikte', 1, 20));
    const body = h('div', { class: 'calc-layer-body' },
      sum,
      layerRow('layHigh', 'Yüksek katman', 'Seçilen yöntemle hesaplanan bölge (tepkime merkezi, ligand)'),
      h('div', { class: 'calc-grid2' }, num('layCharge', 'Katmanın yükü', 'Yüksek katmandaki atomların toplam yükü', -50, 50), num('layMult', 'Katmanın çokluğu', 'Yüksek katmanın spin çokluğu', 1, 20)),
      layerRow('layMid', 'Orta katman (isteğe bağlı)', 'Üç katmanlı hesapta iki bölge arasındaki atomlar'), midLevel, midQ,
      fieldL('Çevre yarıçapı (Å)', rIn, 'Çevresini ekle düğmelerinin kullandığı uzaklık'),
      sel('layLow', 'Düşük katman yöntemi', LOWS, 'Bütün molekül bu yöntemle hesaplanır'),
      sel('layEmbed', 'Gömme', EMBED), sel('laySolvent', 'Çevrenin çözücüsü', SOLVENT, 'Düşük katmana uygulanan örtük çözücü'), cuts);
    const onBox = h('input', { type: 'checkbox', 'data-key': 'layersOn', onchange: () => set({ layersOn: onBox.checked }) });
    const el = h('div', { class: 'calc-sub calc-layers' }, h('label', { class: 'calc-check', title: 'Molekülün önemli bölgesini seçilen yöntemle, geri kalanını hızlı bir yöntemle hesaplar' }, onBox, h('span', { text: 'Katmanlı hesap (ONIOM)' })), body);

    // Dış nokta yükler
    const ptNote = h('p', { class: 'calc-note muted' });
    const pt = h('textarea', { class: 'calc-basis-text mono', rows: '4', maxlength: '8000000', spellcheck: 'false', 'data-key': 'points', 'aria-label': 'Dış nokta yükler', placeholder: '# x y z yük (Å, e)\n2.50 0.30 0.20 -0.80', onchange: () => set({ points: pt.value }) });
    const file = h('input', { type: 'file', accept: '.txt,.xyz,.dat,.pc,.csv', hidden: true, onchange: async () => { const f = file.files && file.files[0]; file.value = ''; if (f) set({ points: (await f.text()).slice(0, 8000000) }); } });
    const ptEl = h('details', { class: 'calc-points' }, h('summary', { text: 'Dış nokta yükler' }), pt,
      h('div', { class: 'calc-inline' }, btn('Dosyadan…', 'Her satırda x y z yük olan metin dosyası', () => file.click()), btn('Temizle', 'Nokta yük listesini siler', () => set({ points: '' })), file), ptNote);

    function sync() {
      const m = full(M());
      const mol = env.mol();
      const doc = el.ownerDocument;
      onBox.checked = on(m);
      el.hidden = !JOBS.includes(m.jobType) && !on(m);
      body.hidden = !on(m);
      for (const [k, i] of Object.entries(inputs)) if (!doc || doc.activeElement !== i) i.value = m[k] == null ? '' : String(m[k]);
      ptEl.hidden = on(m) || !CR().usesBasis(m.method);
      if (!doc || doc.activeElement !== pt) pt.value = m.points || '';
      const p = parsePoints(m.points);
      ptNote.textContent = p.error ? p.error : p.rows.length ? `${p.rows.length} yük, toplam ${U().fmt(p.rows.reduce((t, r) => t + r[3], 0), 3)} e` : 'Molekülün çevresindeki sabit yükler; elektronlar ve çekirdekler bu yüklerin alanında hesaplanır.';
      if (body.hidden) return;
      const three = !!String(m.layMid || '').trim();
      midLevel.hidden = midQ.hidden = !three;
      sum.textContent = '';
      cuts.textContent = '';
      if (!mol) return;
      const L = layersOf(m, mol);
      const row = (k, n, lab) => h('li', { 'data-layer': k }, h('span', { class: 'calc-layer-dot', style: `background:${COLOR[k]}` }), h('span', { text: `${NAME[k]}: ${n} atom` }), h('span', { class: 'muted', text: lab }));
      sum.append(row('high', L.high.length, 'seçilen yöntem'), ...(three ? [row('mid', L.mid.length, (LOW[m.layMidLevel] || LOW.gfn2).label)] : []), row('low', L.low.length, (LOW[m.layLow] || LOW.gfnff).label));
      cuts.textContent = L.errors.length ? '' : L.cuts.length ? `Kesilen bağlar (uçları hidrojenle kapatılır): ${L.cuts.slice(0, 12).map((c) => bondText(mol, c)).join(', ')}${L.cuts.length > 12 ? '…' : ''}` : 'Katman sınırı hiçbir bağı kesmiyor.';
    }
    return { el, ptEl, sync };
  }

  /** 3B önizlemede katman biçemleri: [{atoms, style}] (yüksek: top–çubuk, orta: çubuk, düşük: tel). */
  function styles(model, mol) {
    if (!on(model) || !mol) return null;
    const L = layersOf(model, mol);
    if (!L.high.length) return null;
    return [
      { atoms: L.low, style: { line: { linewidth: 1.5, colorscheme: 'Jmol' } } },
      { atoms: L.mid, style: { stick: { radius: 0.09, color: COLOR.mid } } },
      { atoms: L.high, style: { stick: { radius: 0.13, colorscheme: 'Jmol' }, sphere: { scale: 0.27, colorscheme: 'Jmol' } } },
    ].filter((x) => x.atoms.length);
  }

  /* ---------- Sonuç ---------- */

  const TERM = { real: 'Bütün sistem, düşük düzey', mid: 'Yüksek + orta katman, orta düzey', 'inter-low': 'Yüksek + orta katman, düşük düzey (çıkarılır)', 'model-low': 'Yüksek katman, alt düzey (çıkarılır)', high: 'Yüksek katman, yüksek düzey', coulomb: 'Yük–yük etkileşimi (çıkarılır)' };
  const SIGN = { real: 1, mid: 1, 'inter-low': -1, 'model-low': -1, high: 1, coulomb: -1 };
  function extract(rec) {
    for (const st of [...((rec && rec.result && rec.result.steps) || [])].reverse()) if (st && st.oniom) return st;
    return null;
  }
  function summaryRows(rec) {
    const st = extract(rec);
    if (!st) return [];
    const o = st.oniom;
    return [{ key: 'layers', label: 'Katmanlar (atom)', value: `${[o.layers.high, o.layers.mid].filter(Boolean).map((x) => x.length).join(' + ')} / ${st.natoms}`, kind: 'text', detail: o.embed === 'charge' ? `Elektronik gömme, ${o.npoint} nokta yük` : 'Mekanik gömme' }];
  }
  function render(box, env, st) {
    const { h } = env;
    const o = st.oniom;
    const f = (v, d = 8) => U().fmt(v, d).replace(/^-/, '−');
    const head = (t, r) => h('div', { class: 'calc-sec-head' }, h('h4', { text: t }), r ? h('span', { class: 'muted', text: r }) : null);
    const tbl = (cols, rows) => h('div', { class: 'calc-table-wrap' }, h('table', { class: 'calc-table' }, h('thead', {}, h('tr', {}, cols.map((c) => h('th', { text: c })))), h('tbody', {}, rows)));
    const lay = [['high', o.layers.high, o.levels.high], ['mid', o.layers.mid, o.levels.mid], ['low', null, o.levels.low]].filter((x) => x[0] !== 'mid' || x[1]);
    const nLow = st.natoms - o.layers.high.length - (o.layers.mid || []).length;
    box.append(head('Katmanlar', st.method_label), tbl(['Katman', 'Atom', 'Yöntem', 'Atom numaraları'], lay.map(([k, a, lv]) => h('tr', { 'data-layer': k }, h('th', {}, h('span', { class: 'calc-layer-dot', style: `background:${COLOR[k]}` }), h('span', { text: NAME[k] })),
      h('td', { class: 'num', text: String(a ? a.length : nLow) }), h('td', { text: lv }), h('td', { class: 'muted', text: a ? CR().rangeText(a.map((i) => i - 1)) : 'geri kalan' })))));
    box.append(head('Enerji bileşenleri'), tbl(['Terim', 'Eₕ'], [...Object.keys(TERM).filter((k) => Number.isFinite(o.energies_Eh[k])).map((k) => h('tr', {}, h('th', { text: TERM[k] }), h('td', { class: 'num', text: `${SIGN[k] < 0 ? '− (' : ''}${f(o.energies_Eh[k])}${SIGN[k] < 0 ? ')' : ''}` }))),
      h('tr', { class: 'sel' }, h('th', { text: 'Toplam' }), h('td', { class: 'num', text: f(st.energy.total_Eh) }))]));
    if (o.links.length) box.append(head('Bağ atomları', `${o.links.length} hidrojen`), tbl(['İç atom', 'Dış atom', 'g'], o.links.map((l) => h('tr', {}, h('td', { class: 'num', text: String(l.inner) }), h('td', { class: 'num', text: String(l.outer) }), h('td', { class: 'num', text: f(l.g, 4) })))));
    if (o.embed === 'charge') box.append(h('p', { class: 'calc-note muted', text: `Yüksek katman ${o.npoint} nokta yükün alanında hesaplandı (toplam ${f(o.charge_sum, 3)} e). Sınır atomunun yükü komşularına kaydırıldı.` }));
  }

  /* ---------- Protein cebinden küme ---------- */

  const DOUBLE = { ASP: ['CG', 'OD1'], ASN: ['CG', 'OD1'], GLU: ['CD', 'OE1'], GLN: ['CD', 'OE1'], ARG: ['CZ', 'NH2'], HIS: ['CG', 'CD2', 'ND1', 'CE1'], PHE: ['CG', 'CD1', 'CE1', 'CZ', 'CD2', 'CE2'], TYR: ['CG', 'CD1', 'CE1', 'CZ', 'CD2', 'CE2'],
    TRP: ['CG', 'CD1', 'CD2', 'CE2', 'CE3', 'CZ3', 'CZ2', 'CH2'] };
  // Bazlar (A ve G/I pürin, C ve T/U pirimidin) ve fosfat: P=O, öteki O eksi yüklü
  const BASE = { A: ['C6', 'N1', 'C2', 'N3', 'C4', 'C5', 'N7', 'C8'], G: ['C6', 'O6', 'C2', 'N3', 'C4', 'C5', 'N7', 'C8'], I: ['C6', 'O6', 'C2', 'N3', 'C4', 'C5', 'N7', 'C8'],
    C: ['C2', 'O2', 'N3', 'C4', 'C5', 'C6'], T: ['C2', 'O2', 'C4', 'O4', 'C5', 'C6'], U: ['C2', 'O2', 'C4', 'O4', 'C5', 'C6'] };
  const PO = ['P', 'OP1', 'P', 'O1P'];
  const PO_MINUS = /^(OP[23]|O[23]P)$/;
  const NA_BACKBONE = /^(P|OP[123]|O[123]P|[OC][35]['*]|C4['*])$/;
  const METAL = new Set(['Fe', 'Co', 'Ni', 'Cu', 'Mn', 'Mo', 'Cr', 'V', 'W', 'Ru', 'Pt']);
  const NUCLEIC = /^(D?[ACGTU]|DI|I)$/;
  const COVALENT = 'Ligand çevresine kovalent bağlı; katman sınırı bu bağdan geçer';
  const PLUS = { Zn: 2, Mg: 2, Ca: 2, Mn: 2, Fe: 2, Na: 1, K: 1, Cl: -1 };
  const CHARGE = { ASP: ['OD2', -1], GLU: ['OE2', -1], LYS: ['NZ', 1], ARG: ['NH2', 1] };

  const BACKBONE = ['N', 'CA', 'C', 'O', 'OXT', 'H', 'HA', 'HA2', 'HA3', 'H1', 'H2', 'H3'];
  const ACID = { ASP: ['OD1', 'OD2'], GLU: ['OE1', 'OE2'] };
  const COORD = /^(Fe|Zn|Mg|Mn|Cu|Co|Ni|Ca|Mo|Cd|Hg|W|V|Cr|Ru|Pt)$/;      // yan zincirlerin bağlandığı metaller
  /* Hem halkası atom adlarından: eski ya da kaba kristal yapılarında uzaklıklar çift bağları ele vermez.
     NA ve NC anyon, demir +2; propiyonatlar karboksilat (Kekulé yapılarından biri). */
  const HEME = { ring: ['NA', 'NB', 'NC', 'ND', ...['A', 'B', 'C', 'D'].flatMap((r) => [`CH${r}`, `C1${r}`, `C2${r}`, `C3${r}`, `C4${r}`])],
    dbl: ['C1A C2A', 'C3A C4A', 'CHA C4D', 'CHB C1B', 'NB C4B', 'C2B C3B', 'CHC C1C', 'C2C C3C', 'CHD C4C', 'ND C1D', 'C2D C3D'],
    side: ['CAB CBB', 'CAC CBC', 'CGA O1A', 'CGD O1D'],
    one: ['CAA CBA', 'CBA CGA', 'CGA O2A', 'CAD CBD', 'CBD CGD', 'CGD O2D'], neg: ['O2A', 'O2D'] };

  const V3 = {
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len: (a) => Math.hypot(...a), dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  };
  const xyz = (a) => [a.x, a.y, a.z];

  /**
   * Hidrojensiz ligandın bağ mertebeleri ve yükleri, geometriden: düzlemsel karbonlar birer çift bağ alır; hangi komşuyla
   * olacağı, bağın tek bağdan ne kadar kısa olduğuna göre bütün moleküle en uygun eşleşmeyle seçilir. Karboksilat, nitro,
   * sülfonil ve fosfat grupları tanınır. m yerinde değişir.
   */
  /** Hem: halka, vinil ve propiyonat bağları adlardan; dönen: işi biten atomlar. */
  function hemeBonds(m, names) {
    const at = (k) => names.indexOf(k);
    const done = new Set();
    const pair = (k) => k.split(' ').map(at);
    const has = (i, j) => m.bonds.find((b) => (b.a === i && b.b === j) || (b.a === j && b.b === i));
    const deg = (i) => m.bonds.filter((b) => b.a === i || b.b === i).length;
    const set = (i, j) => { let b = has(i, j); if (!b) m.bonds.push((b = { a: i, b: j, o: 1 })); b.o = 2; done.add(i); done.add(j); };
    HEME.dbl.forEach((k) => set(...pair(k)));
    for (const k of HEME.one) { const [i, j] = pair(k); if (i >= 0 && j >= 0 && !has(i, j)) m.bonds.push({ a: i, b: j, o: 1 }); }
    for (const k of HEME.side) {
      const [i, j] = pair(k);
      if (i < 0 || j < 0) continue;
      if (k[2] === 'B' || k[2] === 'C' ? deg(i) === 2 && deg(j) === 1 : true) set(i, j);   // hem c'de vinil yok, kükürde bağlı
    }
    for (const k of HEME.neg) if (at(k) >= 0) { m.atoms[at(k)].charge = -1; done.add(at(k)); }
    for (const k of ['NA', 'NC']) { m.atoms[at(k)].charge = -1; done.add(at(k)); }
    m.atoms.forEach((a, i) => { if (a.el === 'Fe') { a.charge = 2; done.add(i); } });
    return done;
  }

  function perceiveBonds(m, names) {
    const heme = names && HEME.ring.every((k) => names.includes(k)) && !m.atoms.some((a) => a.el === 'H') ? hemeBonds(m, names) : null;
    const n = m.atoms.length;
    // Kaba yapıda uzun ölçülmüş P–O köprüsü: üç bağlı fosforun yakınındaki, yalnız başka bir fosfora bağlı oksijen
    const linked = (i) => m.bonds.filter((b) => b.a === i || b.b === i).map((b) => (b.a === i ? b.b : b.a));
    m.atoms.forEach((p, i) => {
      if (p.el !== 'P' || linked(i).length !== 3) return;
      const o = m.atoms.findIndex((a, j) => a.el === 'O' && V3.len(V3.sub(xyz(a), xyz(p))) < 2.35 && !linked(j).includes(i) && linked(j).length === 1 && m.atoms[linked(j)[0]].el === 'P');
      if (o >= 0) m.bonds.push({ a: i, b: o, o: 1 });
    });
    const nb = m.atoms.map(() => []);
    m.bonds.forEach((b, k) => { nb[b.a].push([b.b, k]); nb[b.b].push([b.a, k]); });
    if (m.atoms.some((a) => a.el === 'H')) return m;
    if (n === 2 && m.bonds.length === 1) {                               // metale bağlı küçük gazlar: O₂, CO, CN⁻
      const kind = m.atoms.map((x) => x.el).sort().join('');
      const c = m.atoms.find((x) => x.el === 'C');
      if (kind === 'OO') m.bonds[0].o = 2;
      else if (kind === 'CO') { m.bonds[0].o = 3; c.charge = -1; m.atoms.find((x) => x.el === 'O').charge = 1; }
      else if (kind === 'CN') { m.bonds[0].o = 3; c.charge = -1; }
      return m;
    }
    const el = (i) => m.atoms[i].el;
    const len = (i, j) => V3.len(V3.sub(xyz(m.atoms[i]), xyz(m.atoms[j])));
    const angle = (i, j, k) => { const [u, v] = [V3.sub(xyz(m.atoms[i]), xyz(m.atoms[j])), V3.sub(xyz(m.atoms[k]), xyz(m.atoms[j]))]; return Math.acos(Math.max(-1, Math.min(1, V3.dot(u, v) / V3.len(u) / V3.len(v)))) * 180 / Math.PI; };
    const term = (i, e) => nb[i].filter(([j]) => el(j) === e && nb[j].length === 1);
    const done = new Set(heme || []);
    const short = ([j, k]) => len(m.bonds[k].a, m.bonds[k].b);
    for (let i = 0; i < n; i++) {
      if (done.has(i)) continue;
      const e = el(i);
      const O = term(i, 'O').sort((a, b) => short(a) - short(b));
      if (e === 'C' && nb[i].length === 3 && O.length === 2) { m.bonds[O[0][1]].o = 2; m.atoms[O[1][0]].charge = -1; done.add(i); O.forEach(([j]) => done.add(j)); }
      else if (e === 'N' && nb[i].length === 3 && O.length === 2) { m.atoms[i].charge = 1; m.bonds[O[0][1]].o = 2; m.atoms[O[1][0]].charge = -1; done.add(i); O.forEach(([j]) => done.add(j)); }
      else if (e === 'N' && nb[i].length === 4) { m.atoms[i].charge = 1; O.forEach(([j]) => { m.atoms[j].charge = -1; done.add(j); }); done.add(i); }   // dördüncül amonyum, amin oksit
      else if (e === 'S' && O.length && nb[i].length >= 3) { O.slice(0, nb[i].length === 3 ? 1 : 2).forEach(([, k]) => { m.bonds[k].o = 2; }); O.slice(2).forEach(([j]) => { m.atoms[j].charge = -1; }); done.add(i); O.forEach(([j]) => done.add(j)); }
      else if (e === 'P' && O.length) { m.bonds[O[0][1]].o = 2; O.slice(1).forEach(([j]) => { m.atoms[j].charge = -1; }); done.add(i); O.forEach(([j]) => done.add(j)); }
    }
    // Düzlemsel (sp²) karbonlar ve onlara çift bağla bağlanabilecek komşular
    const sp2 = [];
    for (let i = 0; i < n; i++) {
      if (el(i) !== 'C' || done.has(i)) continue;
      const w = nb[i].map((x) => x[0]);
      if (w.length === 3 && angle(w[0], i, w[1]) + angle(w[1], i, w[2]) + angle(w[0], i, w[2]) > 352) sp2.push(i);
      else if (w.length === 2) {
        const t = angle(w[0], i, w[1]);
        if (t > 160) { const k = nb[i].slice().sort((a, b) => short(a) - short(b))[0]; m.bonds[k[1]].o = 3; done.add(i); done.add(k[0]); }
        else if (t > 115.5 && nb[i].some((x) => gain(x[1]) > 0.03)) sp2.push(i);
        else if (t > 100 && nb[i].some((x) => gain(x[1]) > 0.06) && flatFive(i)) sp2.push(i);   // pirol, imidazol, tiyofen: iç açı ≈ 108°
      } else if (w.length === 1 && gain(nb[i][0][1]) > 0.12) sp2.push(i);
    }
    function flatFive(i) {                                               // düzlemsel beşli halkanın üyesi mi
      const [a, b] = nb[i].map((x) => x[0]);
      for (const [c] of nb[a]) for (const [d] of nb[b]) {
        if (c === i || d === i || c === d || c === b || d === a || !nb[c].some((x) => x[0] === d)) continue;
        const P = [i, a, c, d, b].map((k) => xyz(m.atoms[k]));
        const o = [0, 1, 2].map((k) => P.reduce((s, q) => s + q[k], 0) / 5);
        const n = V3.cross(V3.sub(P[1], P[0]), V3.sub(P[3], P[0]));
        const l = V3.len(n) || 1;
        if (P.every((q) => Math.abs(V3.dot(n, V3.sub(q, o))) / l < 0.1)) return true;
      }
      return false;
    }
    function gain(k) {                                                   // tek bağ uzunluğundan ne kadar kısa (Å)
      const { a, b } = m.bonds[k];
      const key = [el(a), el(b)].sort().join('');
      return ({ CC: 1.52, CN: 1.47, CO: 1.43, CS: 1.81 }[key] || 0) - len(a, b);
    }
    const isSp2 = new Set(sp2);
    const accepts = (j) => !done.has(j) && (isSp2.has(j) || (el(j) === 'N' && nb[j].length <= 2) || (['O', 'S'].includes(el(j)) && nb[j].length === 1));
    const opts = new Map(sp2.map((i) => [i, nb[i].filter(([j, k]) => accepts(j) && gain(k) > 0.02).map(([j, k]) => ({ j, k, g: gain(k) })).sort((a, b) => b.g - a.g)]));
    // Ortak azot üzerinden bağlanan karbonlar da aynı parçadadır
    const via = new Map();
    for (const i of sp2) for (const o of opts.get(i)) { if (!via.has(o.j)) via.set(o.j, []); via.get(o.j).push(i); }
    const near = (i) => opts.get(i).flatMap((o) => (isSp2.has(o.j) ? [o.j] : via.get(o.j).filter((x) => x !== i)));
    // Bağlı sp² parçaları ayrı ayrı: eşleşmeyen karbon cezalı, kısa bağ ödüllü en iyi eşleşme (dallan–sınırla)
    const seen = new Set();
    for (const s of sp2) {
      if (seen.has(s)) continue;
      const comp = [];
      const stack = [s];
      seen.add(s);
      while (stack.length) { const i = stack.pop(); comp.push(i); for (const j of near(i)) if (!seen.has(j)) { seen.add(j); stack.push(j); } }
      const order = [comp[0]];                                           // komşuluk sırası: dallanma küçük kalır
      const inO = new Set(order);
      for (let q = 0; q < order.length; q++) for (const j of near(order[q])) if (!inO.has(j)) { inO.add(j); order.push(j); }
      let best = null;
      let nodes = 0;
      const used = new Set();
      const cur = [];
      const walk = (p, score) => {
        if (nodes++ > 200000) return;
        while (p < order.length && used.has(order[p])) p++;
        if (p >= order.length) { if (!best || score > best.score) best = { score, cur: cur.slice() }; return; }
        if (best && score + (order.length - p) * 0.3 <= best.score) return;
        const i = order[p];
        used.add(i);
        for (const o of opts.get(i)) {
          if (used.has(o.j)) continue;
          used.add(o.j); cur.push(o.k);
          walk(p + 1, score + o.g);
          used.delete(o.j); cur.pop();
        }
        walk(p + 1, score - 1);
        used.delete(i);
      };
      walk(0, 0);
      if (best) best.cur.forEach((k) => { m.bonds[k].o = 2; });
    }
    return m;
  }

  /** Eklenen hidrojenlerin komşu gruplarla çakışmasını, bağlı oldukları grubu tek bağ çevresinde döndürerek giderir. */
  function relieve(m, from) {
    const Bd = B();
    const n = m.atoms.length;
    const isNew = (i) => i >= from;
    const cell = 3;
    const grid = new Map();
    const key = (a) => [a.x, a.y, a.z].map((v) => Math.floor(v / cell)).join();
    m.atoms.forEach((a, i) => { const k = key(a); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
    const near = (p, skip) => {
      let d = 9;
      const c = p.map((v) => Math.floor(v / cell));
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const j of grid.get(`${c[0] + x},${c[1] + y},${c[2] + z}`) || []) {
        if (skip.has(j)) continue;
        const a = m.atoms[j];
        d = Math.min(d, Math.hypot(a.x - p[0], a.y - p[1], a.z - p[2]) + (a.el === 'H' ? 0 : COORD.test(a.el) ? -0.8 : -0.35));
      }
      return d;
    };
    const turn = (p, o, u, t) => { const v = V3.sub(p, o); const [c, s] = [Math.cos(t), Math.sin(t)]; const w = V3.cross(u, v); const d = V3.dot(u, v) * (1 - c); return [0, 1, 2].map((k) => o[k] + v[k] * c + w[k] * s + u[k] * d); };
    for (let round = 0; round < 2; round++) for (let i = 0; i < from; i++) {
      const w = Bd.neighbors(m, i);
      const H = w.filter((j) => isNew(j) && m.atoms[j].el === 'H');
      const heavy = w.filter((j) => !H.includes(j));
      if (!H.length || heavy.length > 1) continue;
      const skip = new Set([i, ...H]);
      const o = xyz(m.atoms[i]);
      const pos = H.map((j) => xyz(m.atoms[j]));
      const worst = (q) => Math.min(...q.map((p) => near(p, skip)));
      let best = { d: worst(pos), q: pos };
      if (best.d > 1.9) continue;
      const u0 = heavy.length ? V3.sub(o, xyz(m.atoms[heavy[0]])) : null;
      const axes = u0 ? [u0.map((x) => x / V3.len(u0))] : [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.577, 0.577, 0.577]];
      for (const u of axes) for (let t = 10; t < 360; t += 10) { const q = pos.map((p) => turn(p, o, u, t * Math.PI / 180)); const d = worst(q); if (d > best.d + 1e-6) best = { d, q }; }
      H.forEach((j, k) => {
        const a = m.atoms[j];
        const old = grid.get(key(a));
        old.splice(old.indexOf(j), 1);
        [a.x, a.y, a.z] = best.q[k];
        const kk = key(a);
        if (!grid.has(kk)) grid.set(kk, []);
        grid.get(kk).push(j);
      });
    }
    return n;
  }

  /**
   * Ligandın modeli. Yapıda karbonlara bağlı hidrojenler de varsa hidrojenler tamdır: olduğu gibi alınır, yük eksik ya da
   * fazla hidrojenden bulunur. Yoksa (kristal yapısı, kenetlenme pozu) hidrojenler atılır, sonra yeniden eklenir.
   */
  function ligandModel(atoms, names) {
    const Bd = B();
    const heavy = atoms.filter((a) => a.el !== 'H');
    const H = atoms.filter((a) => a.el === 'H');
    const model = perceiveBonds(Bd.fromAtoms(heavy), names && names.filter((_, i) => atoms[i].el !== 'H'));
    const q = model.atoms.reduce((t, a) => t + (a.charge || 0), 0);
    const host = H.map((h) => { let k = 0; let d = 9; heavy.forEach((a, i) => { const r = Math.hypot(a.x - h.x, a.y - h.y, a.z - h.z); if (r < d) { d = r; k = i; } }); return k; });
    if (!host.some((k) => heavy[k].el === 'C')) return { model, complete: false, charge: q };
    const want = model.atoms.reduce((t, _, i) => t + Bd.implicitH(model, i), 0);
    H.forEach((h, k) => { model.atoms.push({ ...h, charge: 0 }); model.bonds.push({ a: host[k], b: model.atoms.length - 1, o: 1 }); });
    return { model, complete: true, charge: q + H.length - want };
  }

  /** Kenetlenme pozu ve reseptörden küme; reseptörde pozla çakışan (kristaldeki) ligand çıkarılır. */
  function dockedCluster(receptor, pose, o) {
    const Pro = PR();
    const lig = pose.map((a, i) => ({ ...a, atom: `${a.elem}${i + 1}`, resn: 'LIG', chain: '_', resi: 1, inscode: '', hetflag: true }));
    const heavy = lig.filter((a) => !/^h$/i.test(a.elem));
    const hit = new Set();
    for (const a of receptor) if (a.hetflag && heavy.some((b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 2)) hit.add(Pro.resKey(a));
    // Tanınmayan kalıntılar (küçük moleküllü reseptör) hetero grup sayılır
    const rest = receptor.filter((a) => !hit.has(Pro.resKey(a))).map((a) => (a.hetflag || Pro.AMINO_ONE[Pro.resn(a)] || NUCLEIC.test(Pro.resn(a)) ? a : { ...a, hetflag: true }));
    const c = pocketCluster([...rest, ...lig], { key: Pro.resKey(lig[0]), resn: 'LIG', chain: '_', resi: 1, atoms: heavy }, o);
    if (!c.residues) throw new Error('Pozun çevresinde hesaba alınacak kalıntı yok');
    return c;
  }

  /**
   * Ligand ve çevresindeki kalıntılardan hesaplanabilir küme. atoms: protein atomları (js/protein.js biçimi).
   * Kalıntılar bütün alınır; kopan peptit bağları ve eksik hidrojenler hidrojenle tamamlanır; omurga atomları yerinde tutulmak
   * üzere işaretlenir. Dönen: {atoms, high, frozen, charge, residues, notes} (numaralar 0'dan).
   */
  function pocketCluster(atoms, ligand, { cutoff = 4.5, waters = true } = {}) {
    const Pro = PR();
    const Bd = B();
    const rows = Pro.pocket(atoms, ligand, { cutoff });
    const keys = new Set(rows.filter((r) => r.polymer).map((r) => r.key));
    const ions = new Set(rows.filter((r) => !r.polymer).map((r) => r.key));
    const el = (a) => { const s = String(a.elem || '').trim(); return s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : ''; };
    const nm = (a) => String(a.atom || '').trim();
    const seen = new Set();
    const pickAtoms = (list) => list.filter((a) => { const k = `${Pro.resKey(a)}|${nm(a)}`; if (seen.has(k)) return false; seen.add(k); return true; });   // ikinci konumlar atılır
    const L = pickAtoms(ligand.atoms.concat(atoms.filter((a) => Pro.resKey(a) === ligand.key && el(a) === 'H')));
    const groups = [];
    for (const a of atoms) {
      const k = Pro.resKey(a);
      if (k === ligand.key || (!keys.has(k) && !ions.has(k))) continue;
      let g = groups.find((x) => x.key === k);
      if (!g) groups.push((g = { key: k, resn: String(a.resn || '').trim().toUpperCase(), polymer: keys.has(k), atoms: [] }));
      g.atoms.push(a);
    }
    const metals = atoms.filter((a) => COORD.test(el(a)) && nm(a) !== 'CA' || (el(a) === 'Ca' && a.hetflag));
    const m = Bd.empty('');
    const notes = [];
    const frozen = [];
    // Birbirine hidrojen bağı uzaklığındaki iki karboksilat (aspartik proteaz çifti) tek protonu paylaşır: birine hidrojen
    const acids = groups.filter((g) => ACID[g.resn]).map((g) => ({ g, o: g.atoms.filter((a) => ACID[g.resn].includes(nm(a))) }));
    const shared = new Map();                                              // kalıntı → [çift bağlı O, hidrojenli O]
    acids.forEach((A, i) => acids.slice(0, i).forEach((C) => {
      if (shared.has(A.g.key) || shared.has(C.g.key)) return;
      for (const a of A.o) for (const c of C.o) {
        if (Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z) > 3.2 || metals.some((k) => Math.hypot(a.x - k.x, a.y - k.y, a.z - k.z) < 3)) continue;
        if (!shared.has(A.g.key)) { shared.set(A.g.key, [ACID[A.g.resn].find((k) => k !== nm(a)), nm(a)]); notes.push(`${A.g.key.split('|').slice(0, 2).join(' ')} ile ${C.g.key.split('|').slice(0, 2).join(' ')} arasında ortak proton: biri nötr alındı`); }
      }
    }));
    const push = (a, charge = 0) => m.atoms.push({ el: el(a), x: +a.x, y: +a.y, z: +a.z, charge }) - 1;
    // Ligand: bağlar ve bağ mertebeleri uzaklıklardan
    const { model: lig, complete, charge: ownQ } = ligandModel(L.map((a) => ({ el: el(a), x: +a.x, y: +a.y, z: +a.z })), L.map(nm));
    lig.atoms.forEach((a) => m.atoms.push(a));
    lig.bonds.forEach((b) => m.bonds.push({ ...b }));
    const nLig = lig.atoms.length;
    const index = new Map();
    // Ligandın metali ve ligandın N, O ya da S'ine bağlı metal iyonları (ATP–Mg²⁺, –Mn²⁺): bunlara bağlı yan zincir, gaz ve su da yüksek katmanda
    const ownIon = (a) => COORD.test(el(a)) && L.some((b) => /^[NOS]$/.test(el(b)) && Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) < 2.6);
    const lone = groups.filter((g) => !g.polymer && ownIon(g.atoms[0]));
    const core = L.filter((a) => COORD.test(el(a))).concat(lone.map((g) => g.atoms[0]));
    const onCore = (a) => core.some((b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < (el(a) === 'S' ? 2.9 : 2.6));
    const axial = [];
    const held = [];
    for (const g of groups) {
      const list = pickAtoms(g.atoms);
      // Dosyada yazılı hidrojenler protonlanmayı belirler: iki azotu da hidrojenli histidin +1, hidrojenli asit nötr
      const has = (k) => list.some((a) => nm(a) === k);
      const hisH = g.resn === 'HIS' ? [has('HD1'), has('HE2')] : [];
      const nucleic = g.polymer && NUCLEIC.test(g.resn);
      const q = hisH[0] && hisH[1] ? ['ND1', 1] : shared.has(g.key) || (g.resn === 'ASP' && has('HD2')) || (g.resn === 'GLU' && has('HE2')) ? null : CHARGE[g.resn];
      const at = {};
      if (!g.polymer && list.length > 1) {                                // başka bir ligand: bağ mertebeleri geometriden
        const sub = perceiveBonds(Bd.fromAtoms(list.map((a) => ({ el: el(a), x: a.x, y: a.y, z: a.z }))), list.map(nm));
        const base = m.atoms.length;
        sub.atoms.forEach((a, k) => { m.atoms.push(a); at[`${nm(list[k])}*`] = base + k; });
        sub.bonds.forEach((b) => m.bonds.push({ ...b, a: b.a + base, b: b.b + base }));
        index.set(g.key, at);
        if (list.some(onCore)) axial.push(...Object.values(at));
        continue;
      }
      const bound = (k, max) => { const a = list.find((b) => nm(b) === k); return !!a && metals.some((b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < max); };
      const anion = g.resn === 'CYS' && bound('SG', 2.9) ? 'SG' : g.resn === 'TYR' && bound('OH', 2.4) ? 'OH' : g.resn === 'HIS' && bound('NE2', 2.6) && bound('ND1', 2.6) ? 'NE2' : null;
      for (const a of list) at[nm(a)] = push(a, nm(a) === anion || (nucleic && PO_MINUS.test(nm(a))) ? -1 : q && q[0] === nm(a) ? (nm(a) === 'NZ' && bound('NZ', 2.5) ? 0 : q[1]) : nm(a) === 'OXT' ? -1 : !g.polymer ? PLUS[el(a)] || 0 : 0);
      index.set(g.key, at);
      if (lone.includes(g)) { axial.push(at[nm(list[0])]); held.push(el(list[0])); continue; }
      if (nucleic) frozen.push(...Object.keys(at).filter((k) => NA_BACKBONE.test(k)).map((k) => at[k]));
      if (!nucleic && list.some((a) => /^[NOS]$/.test(el(a)) && !BACKBONE.includes(nm(a)) && onCore(a))) axial.push(...Object.keys(at).filter((k) => !g.polymer || !BACKBONE.includes(k)).map((k) => at[k]));
      if (at.CA != null) frozen.push(...BACKBONE.slice(0, 4).map((k) => at[k]).filter((i) => i != null));   // omurga kristaldeki yerinde
      const ids = Object.values(at);
      for (let i = 0; i < ids.length; i++) for (let j = 0; j < i; j++) {
        const [a, b] = [m.atoms[ids[i]], m.atoms[ids[j]]];
        if (ids.length > 1 && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1.25 * (radius(a.el) + radius(b.el))) m.bonds.push({ a: ids[j], b: ids[i], o: 1 });
      }
      const dbl = (x, y) => { const b = m.bonds.find((k) => (k.a === at[x] && k.b === at[y]) || (k.a === at[y] && k.b === at[x])); if (b && at[x] != null && at[y] != null) b.o = 2; };
      dbl('C', 'O');
      // Histidinin metale bağlı azotunda hidrojen olmaz: çift bağ ona, hidrojen öteki azota
      const D2 = nucleic ? [...PO, ...(BASE[g.resn.slice(-1)] || [])] : shared.has(g.key) ? [g.resn === 'ASP' ? 'CG' : 'CD', shared.get(g.key)[0]] : g.resn === 'HIS' && !anion && (bound('NE2', 2.6) || (hisH[0] && !hisH[1])) ? ['CG', 'CD2', 'NE2', 'CE1'] : DOUBLE[g.resn] || [];
      for (let k = 0; k < D2.length; k += 2) dbl(D2[k], D2[k + 1]);
      const heavy = { GLY: 4, ALA: 5, SER: 6, CYS: 6, THR: 7, VAL: 7, PRO: 7, ASP: 8, ASN: 8, ILE: 8, LEU: 8, MET: 8, GLU: 9, GLN: 9, LYS: 9, HIS: 10, PHE: 11, ARG: 11, TYR: 12, TRP: 14 }[g.resn];
      const have = list.filter((a) => el(a) !== 'H' && nm(a) !== 'OXT').length;
      if (g.polymer && heavy && have < heavy) notes.push(`${g.key}: ${heavy - have} ağır atom yapıda eksik`);
    }
    // Komşu kalıntılar arasındaki peptit bağları ve disülfür köprüleri
    const cs = [...index.values()];
    for (const a of cs) for (const b of cs) {
      if (a === b) continue;
      const link = (i, j, max) => { if (i == null || j == null) return; const [x, y] = [m.atoms[i], m.atoms[j]]; if (Math.hypot(x.x - y.x, x.y - y.y, x.z - y.z) < max && !m.bonds.some((k) => (k.a === i && k.b === j) || (k.a === j && k.b === i))) m.bonds.push({ a: i, b: j, o: 1 }); };
      link(a.C, b.N, 1.7);
      link(a.SG, b.SG, 2.4);
    }
    // Kalıntılar arası öteki kovalent bağlar (kovalent ligandlar, bağlı hetero gruplar)
    let links = 0;
    const near2 = [];
    const heavyN = m.atoms.length;
    const owner = new Array(heavyN).fill(0);
    cs.forEach((at, k) => Object.values(at).forEach((i) => { owner[i] = k + 1; }));
    for (let i = 0; i < heavyN; i++) for (let j = 0; j < i; j++) {
      if (owner[i] === owner[j]) continue;
      const [x, y] = [m.atoms[i], m.atoms[j]];
      if ([x.el, y.el].some((e) => e === 'H' || METAL.has(e) || PLUS[e])) continue;
      if (/^[NO]$/.test(x.el) && /^[NO]$/.test(y.el)) continue;            // çok kısa O···O, N···O: kaba yapıda çakışma, bağ değil
      const d = Math.hypot(x.x - y.x, x.y - y.y, x.z - y.z);
      if (d < 1.15 * (radius(x.el) + radius(y.el))) near2.push([i, j, d]);
    }
    const joined = (i, j) => m.bonds.some((k) => (k.a === i && k.b === j) || (k.a === j && k.b === i));
    for (const [i, j] of near2.sort((a, b) => a[2] - b[2])) {
      if (joined(i, j) || m.bonds.some((k) => { const o = k.a === i ? k.b : k.b === i ? k.a : -1; return o >= 0 && joined(o, j); })) continue;   // üçlü halka kapanmaz: S–C(=O)'da S···O bağ değil
      m.bonds.push({ a: j, b: i, o: 1 });
      if (!owner[i] || !owner[j]) { links++; if (!notes.includes(COVALENT)) notes.push(COVALENT); }
    }
    const ligQ = complete ? ownQ + links : ownQ;                          // dosyadan gelen hidrojenlerde her kovalent bağ bir hidrojenin yerini tutar
    const near = (a, list, d) => list.some((b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= d);
    const water = waters ? atoms.filter((a) => /^(HOH|WAT|H2O|DOD)$/i.test(String(a.resn || '').trim()) && el(a) === 'O' && (near(a, ligand.atoms, 3.4) || near(a, core, 2.6))) : [];
    for (const w of water) { const i = push(w); if (onCore(w)) axial.push(i); }
    // Zinciri burada kopan nükleotit: fosfata çıkarılan komşunun O3' atomu konur (hidrojeni sonra eklenir)
    for (const at of cs) {
      if (at.P == null || m.bonds.filter((b) => (b.a === at.P || b.b === at.P)).length > 3) continue;
      const p = m.atoms[at.P];
      const o = atoms.find((a) => /^O3['*]$/.test(nm(a)) && !keys.has(Pro.resKey(a)) && Pro.resKey(a) !== ligand.key && Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z) < 1.9);
      if (o) { const i = push(o); m.bonds.push({ a: at.P, b: i, o: 1 }); frozen.push(i); }
    }
    const before = m.atoms.length;
    // Kopan peptit bağlarının ucu: hidrojen, çıkarılan komşu atomun doğrultusuna konur
    const back = atoms.filter((a) => !keys.has(Pro.resKey(a)) && !ions.has(Pro.resKey(a)) && Pro.resKey(a) !== ligand.key && ((nm(a) === 'C' && el(a) === 'C') || (nm(a) === 'N' && el(a) === 'N')) && a.resn);
    const cap = (i, name, d) => {
      if (i == null) return;
      const p = m.atoms[i];
      const o = back.find((a) => nm(a) === name && Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z) < 1.7);
      if (!o) return;
      const g = d / Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z);
      m.atoms.push({ el: 'H', x: p.x + g * (o.x - p.x), y: p.y + g * (o.y - p.y), z: p.z + g * (o.z - p.z), charge: 0 });
      m.bonds.push({ a: i, b: m.atoms.length - 1, o: 1 });
    };
    for (const at of cs) { cap(at.N, 'C', 1.01); cap(at.C, 'N', 1.1); }
    const done = Bd.addHydrogens(m, m.atoms.map((_, i) => i).filter((i) => !complete || i >= nLig));
    relieve(done, before);
    const ligH = new Set();
    const more = new Set(axial);
    done.bonds.forEach((b) => { for (const [i, j] of [[b.a, b.b], [b.b, b.a]]) if (j >= before) { if (i < nLig) ligH.add(j); else if (more.has(i)) more.add(j); } });
    const axialQ = axial.reduce((t, i) => t + (done.atoms[i].charge || 0), 0);
    if (held.length) notes.push(`Liganda bağlı metal iyonu yüksek katmana alındı: ${held.join(', ')}`);
    if (more.size > held.length) notes.push(`Ligandın metaline bağlı ${more.size - held.length} atom (yan zincir, gaz ya da su) yüksek katmana alındı`);
    if (ligH.size) notes.push(`Liganda ${ligH.size} hidrojen eklendi (yükü ${ligQ})`);
    if (done.atoms.slice(0, before).some((a) => METAL.has(a.el))) notes.push('Kümede metal var: yükü ve çokluğu siz girin');
    if (before === done.atoms.length) notes.push('Yapıda hidrojenler zaten vardı');
    return {
      atoms: done.atoms.map((a) => [a.el, a.x, a.y, a.z]),
      high: [...Array(nLig).keys(), ...ligH, ...more].sort((a, b) => a - b),
      frozen,
      charge: Bd.netCharge(done) - lig.atoms.reduce((t, a) => t + (a.charge || 0), 0) + ligQ,
      ligandCharge: ligQ + axialQ,
      mult: 1 + 5 * held.filter((e) => e === 'Mn').length,                  // Mn²⁺ (d⁵) yüksek spinlidir; öteki metalleri kullanıcı belirler
      residues: groups.length,
      waters: water.length,
      notes,
    };
  }

  const clusterNote = (c) => `${c.atoms.length} atomlu küme hesaba alındı: ${c.residues} kalıntı${c.waters ? `, ${c.waters} su` : ''}, net yük ${c.charge}.${c.notes.length ? ` ${c.notes.join('. ')}.` : ''} Histidin protonlanmasını ve ligandın yükünü denetleyin.`;

  M3D.CalcLayers = {
    label, LOWS, LOW, EMBED, JOBS, COLOR, SETUP_KEYS, STRUCTURE_KEYS, defaults, on, bonds, layersOf, modelMol, levelExtras, solventOf, parsePoints, stepOptions, validate, validatePoints, estimate, sanitize, resetStructure,
    fixTitle, setupFromLevel, inputRows, around, buildSetup, styles, extract, summaryRows, render, perceiveBonds, pocketCluster, dockedCluster, clusterNote,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcLayers;
})(typeof window !== 'undefined' ? window : globalThis);
