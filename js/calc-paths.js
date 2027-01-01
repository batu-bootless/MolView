/*
 * Hesap ekranı — tepkime yolları ve dinamik: kısıtlar, tarama, geçiş durumu, iki uçtan geçiş durumu (NEB),
 * tepkime yolu (IRC) ve moleküler dinamik.
 *
 * Saf yardımcılar (Node'da da çalışır, birim testli):
 *   defaults() · parseAtoms(metin, n) · measure(atoms, tür, sıralar) · stepOptions(model, tür, mol)
 *   · validate(model, mol) → {errors, warnings} · cost(model, n, {grad, hess, sp}) → saniye
 *   · extractPath(rec) → {kind: 'scan'|'irc'|'neb'|'md', …} · diagramSVG(seviyeler, seçenekler)
 *   · rotorFromScan(path, atoms, masses) → engelli dönücü girdisi
 * Arayüz:
 *   buildSetup(env) → {el, sync()}: kurulum panelindeki iş türüne özgü alanlar
 *   renderPath(kutu, env): sonuç sekmesi (grafik, ısı haritası, yörünge, eylemler)
 *
 * Atom sıraları modelde ve sürücüde 0'dan, arayüzde 1'den başlar.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const U = () => M3D.QMUnits || (typeof require === 'function' ? require('./qm-units.js') : null);
  const TH = () => M3D.Thermo || (typeof require === 'function' ? require('./thermo.js') : null);
  const HARTREE_KCAL = 627.5094740631;
  const BI = () => M3D.CalcBias || (typeof require === 'function' ? require('./calc-bias.js') : null);

  const KINDS = { atom: [1, 1000], xyz: [1, 1000], distance: [2, 2], angle: [3, 3], dihedral: [4, 4] };
  const KIND_LABEL = { atom: 'Atom(lar)ı dondur', xyz: 'Kartezyen konumu dondur', distance: 'Uzaklık', angle: 'Açı', dihedral: 'Dihedral' };
  const UNIT = { distance: 'Å', angle: '°', dihedral: '°' };
  const SCAN_MAX = 400;
  const PATH_JOBS = ['scan', 'ts', 'neb', 'irc', 'md'];

  function defaults() {
    return {
      constraints: [],
      scanMode: 'relaxed', scanCoords: [],
      tsHessian: 'first', hessFrom: null, guessFrom: null,
      nebProduct: null, nebGuess: null, nebImages: 7, nebSpring: 0.1, nebClimbing: true,
      ircDirection: 'both', ircMaxpoints: 60, ircStep: 0.1, ircPathFreqs: 0,
      mdThermostat: 'csvr', mdTemp: 298.15, mdTime: 1000, mdStep: 0.5, mdTau: 100, mdSave: 10, mdSeed: 42, mdMts: true, mdBias: null,
    };
  }
  const SETUP_KEYS = Object.keys(defaults());
  const MTS_FS = 2; // engines/driver tasks/md.py ile aynı
  /** Çoklu zaman adımı: istenen yöntemin kuvveti kaç adımda bir hesaplanır (1 = her adım). */
  function mtsOf(model) {
    const m = { ...defaults(), ...model };
    if (m.mdMts === false || model.layersOn || !(M3D.CalcCorr && M3D.CalcCorr.usesBasis(model.method))) return 1;
    if (/^(sto-[36]g|minao|3-21g)$/i.test(m.basis || '')) return 1;                  // tasks/md.py _auto_inner ile aynı
    return Math.max(1, Math.floor((m.method === 'hf' ? MTS_FS / 2 : MTS_FS) / num(m.mdStep, 0.5) + 1e-9));
  }
  /** Kullanıcı şablonuna girmeyen (yapıya özgü) alanlar. */
  const STRUCTURE_KEYS = ['constraints', 'scanCoords', 'nebProduct', 'nebGuess', 'hessFrom', 'guessFrom', 'mdBias'];

  /** "1 2 3", "1,2", "1-5 8" → 0 tabanlı sıralar. */
  function parseAtoms(text, n) {
    const t = String(text ?? '').trim();
    if (!t) return { atoms: [], error: 'Atom numarası girilmedi' };
    const out = [];
    for (const tok of t.split(/[\s,;]+/).filter(Boolean)) {
      const m = /^(\d+)(?:-(\d+))?$/.exec(tok);
      if (!m) return { atoms: [], error: `"${tok}" atom numarası değil` };
      const a = Number(m[1]);
      const b = m[2] ? Number(m[2]) : a;
      if (b < a) return { atoms: [], error: `"${tok}" aralığı ters` };
      for (let k = a; k <= b; k++) {
        if (n != null && (k < 1 || k > n)) return { atoms: [], error: `${k}. atom yok (1–${n})` };
        if (out.includes(k - 1)) return { atoms: [], error: `${k}. atom iki kez yazılmış` };
        out.push(k - 1);
      }
    }
    return { atoms: out, error: null };
  }
  const atomsText = (list) => (list || []).map((i) => i + 1).join(' ');

  function measure(atoms, type, idx) {
    const p = idx.map((i) => atoms[i].slice(1, 4).map(Number));
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const norm = (a) => Math.hypot(a[0], a[1], a[2]);
    if (type === 'distance') return norm(sub(p[1], p[0]));
    if (type === 'angle') {
      const u = sub(p[0], p[1]);
      const v = sub(p[2], p[1]);
      return Math.acos(Math.max(-1, Math.min(1, dot(u, v) / (norm(u) * norm(v))))) * 180 / Math.PI;
    }
    if (type === 'dihedral') {
      const b0 = sub(p[0], p[1]);
      const b1 = sub(p[2], p[1]);
      const b2 = sub(p[3], p[2]);
      const n1 = norm(b1);
      const e = b1.map((x) => x / n1);
      const v = sub(b0, e.map((x) => x * dot(b0, e)));
      const w = sub(b2, e.map((x) => x * dot(b2, e)));
      return Math.atan2(dot(cross(e, v), w), dot(v, w)) * 180 / Math.PI;
    }
    return null;
  }

  function checkValue(type, v) {
    if (!Number.isFinite(v)) return 'değer sayı olmalı';
    if (type === 'distance' && (v < 0.3 || v > 30)) return 'uzaklık 0,3–30 Å olmalı';
    if (type === 'angle' && (v <= 0 || v >= 180)) return 'açı 0° ile 180° arasında olmalı';
    if (type === 'dihedral' && Math.abs(v) > 360) return 'dihedral −360° ile 360° arasında olmalı';
    return null;
  }

  const num = (v, def) => { const n = Number(v); return v === '' || v == null || !Number.isFinite(n) ? def : n; };
  const clamp = (v, a, b, def) => Math.max(a, Math.min(b, num(v, def)));
  const clampI = (v, a, b, def) => Math.round(clamp(v, a, b, def));

  function consOut(list) {
    return (list || []).filter((c) => c && KINDS[c.type] && Array.isArray(c.atoms) && c.atoms.length)
      .map((c) => ({ type: c.type, atoms: c.atoms.slice(), value: c.value == null || c.value === '' || c.type === 'atom' || c.type === 'xyz' ? null : Number(c.value) }));
  }

  /** Adım seçenekleri (calc-setup optionsOf bunlarla birleştirir). */
  function stepOptions(model, type, mol) {
    const m = { ...defaults(), ...model };
    const o = {};
    if ((type === 'opt' || type === 'scan' || type === 'ts') && m.constraints && m.constraints.length) {
      const c = consOut(m.constraints);
      if (c.length) o.constraints = c;
    }
    if (type === 'scan') {
      o.mode = m.scanMode === 'rigid' ? 'rigid' : 'relaxed';
      o.coordinates = (m.scanCoords || []).map((c) => ({
        type: c.type, atoms: (c.atoms || []).slice(),
        ...(c.start === '' || c.start == null ? {} : { start: Number(c.start) }),
        end: Number(c.end), points: clampI(c.points, 2, 200, 10),
      }));
      o.convergence = model.convergence || 'normal';
      o.maxcycles = clampI(model.maxcycles, 1, 2000, 200);
    }
    if (type === 'ts') {
      o.ts_hessian = ['first', 'each', 'previous'].includes(m.tsHessian) ? m.tsHessian : 'first';
      o.convergence = model.convergence || 'normal';
      o.maxcycles = clampI(model.maxcycles, 1, 1000, 200);
    }
    if (type === 'neb') {
      if (m.nebProduct && m.nebProduct.atoms) o.product = m.nebProduct.atoms.map((a) => [a[0], +a[1], +a[2], +a[3]]);
      if (m.nebGuess && m.nebGuess.atoms) o.guess = m.nebGuess.atoms.map((a) => [a[0], +a[1], +a[2], +a[3]]);
      o.images = clampI(m.nebImages, 3, 25, 7);
      o.spring = clamp(m.nebSpring, 0.01, 5, 0.1);
      o.climbing = m.nebClimbing !== false;
    }
    if (type === 'irc') {
      o.direction = ['both', 'forward', 'backward'].includes(m.ircDirection) ? m.ircDirection : 'both';
      o.maxpoints = clampI(m.ircMaxpoints, 5, 500, 60);
      o.stepsize = clamp(m.ircStep, 0.01, 0.5, 0.1);
      const pf = clampI(m.ircPathFreqs, 0, 25, 0);
      if (pf) o.path_freqs = pf;
    }
    if (type === 'md') {
      o.thermostat = ['none', 'berendsen', 'csvr'].includes(m.mdThermostat) ? m.mdThermostat : 'csvr';
      o.temperature = clamp(m.mdTemp, 0, 5000, 298.15);
      o.time_fs = clamp(m.mdTime, 1, 1e6, 1000);
      o.timestep_fs = clamp(m.mdStep, 0.05, 5, 0.5);
      o.tau_fs = clamp(m.mdTau, 1, 1e5, 100);
      o.save_every = clampI(m.mdSave, 1, 10000, 10);
      o.seed = clampI(m.mdSeed, 0, 2 ** 31 - 1, 42);
      o.mts = m.mdMts === false ? 1 : 'auto';
      const bias = BI() && BI().options(m);
      if (bias) o.bias = bias;
    }
    return o;
  }

  /** İş türüne özgü denetimler; ileti biçimi calc-setup validate ile aynı. */
  function validate(model, mol) {
    const errors = [];
    const warnings = [];
    const m = { ...defaults(), ...model };
    const n = mol && mol.atoms ? mol.atoms.length : 0;
    const job = model.jobType;
    const usesCons = ['opt', 'optfreq', 'scan', 'ts'].includes(job);
    if (usesCons) {
      (m.constraints || []).forEach((c, k) => {
        const lim = KINDS[c.type];
        if (!lim) { errors.push({ code: 'E_INPUT', msg: `${k + 1}. kısıt: tür seçilmedi` }); return; }
        const a = c.atoms || [];
        if (a.length < lim[0] || a.length > lim[1]) errors.push({ code: 'E_INPUT', msg: `${k + 1}. kısıt (${KIND_LABEL[c.type]}): ${lim[0] === lim[1] ? lim[0] : `en az ${lim[0]}`} atom gerekir` });
        else if (a.some((i) => i < 0 || i >= n)) errors.push({ code: 'E_INPUT', msg: `${k + 1}. kısıt: atom numarası 1–${n} aralığında olmalı` });
        else if (new Set(a).size !== a.length) errors.push({ code: 'E_INPUT', msg: `${k + 1}. kısıt: aynı atom iki kez seçilmiş` });
        else if (c.value != null && c.value !== '' && UNIT[c.type]) {
          const e = checkValue(c.type, Number(c.value));
          if (e) errors.push({ code: 'E_INPUT', msg: `${k + 1}. kısıt: ${e}` });
        }
      });
      if (job === 'opt' || job === 'optfreq') {
        if ((m.constraints || []).length && job === 'optfreq') warnings.push({ code: 'W_CONS_FREQ', msg: 'Kısıtlı iyileştirmeden sonra frekans hesabı durağan olmayan bir noktada yapılır; sanal ya da kaymış frekanslar beklenir' });
        if ((m.constraints || []).length && n > 200) warnings.push({ code: 'W_CONS_BIG', msg: '200 atomun üstünde kısıtlı iyileştirme iç koordinatlarla yapılır ve yavaştır' });
      }
    }
    if (job === 'scan') {
      const cs = m.scanCoords || [];
      if (!cs.length) errors.push({ code: 'E_INPUT', msg: 'Taranacak koordinat eklenmedi (3B görüntüde 2–4 atom seçip "Seçili atomlardan" düğmesine basın)' });
      if (cs.length > 2) errors.push({ code: 'E_INPUT', msg: 'En çok iki koordinat birlikte taranabilir' });
      let total = 1;
      cs.forEach((c, k) => {
        const need = { distance: 2, angle: 3, dihedral: 4 }[c.type];
        const a = c.atoms || [];
        if (!need) { errors.push({ code: 'E_INPUT', msg: `${k + 1}. tarama koordinatı: tür seçilmedi` }); return; }
        if (a.length !== need) { errors.push({ code: 'E_INPUT', msg: `${k + 1}. tarama koordinatı: ${need} atom gerekir` }); return; }
        if (a.some((i) => i < 0 || i >= n)) { errors.push({ code: 'E_INPUT', msg: `${k + 1}. tarama koordinatı: atom numarası 1–${n} aralığında olmalı` }); return; }
        if (new Set(a).size !== a.length) { errors.push({ code: 'E_INPUT', msg: `${k + 1}. tarama koordinatı: aynı atom iki kez seçilmiş` }); return; }
        const pts = Number(c.points);
        if (!Number.isInteger(pts) || pts < 2 || pts > 200) errors.push({ code: 'E_INPUT', msg: `${k + 1}. tarama koordinatı: nokta sayısı 2–200 olmalı` });
        else total *= pts;
        const start = c.start === '' || c.start == null ? (mol ? measure(mol.atoms, c.type, a) : null) : Number(c.start);
        for (const [lab, v] of [['başlangıç', start], ['bitiş', c.end === '' || c.end == null ? NaN : Number(c.end)]]) {
          const e = checkValue(c.type, v);
          if (e) errors.push({ code: 'E_INPUT', msg: `${k + 1}. tarama koordinatı (${lab}): ${e}` });
        }
        if (c.type === 'dihedral' && Number.isFinite(start) && Math.abs(Number(c.end) - start) > 360) warnings.push({ code: 'W_SCAN_RANGE', msg: `${k + 1}. tarama: dihedral aralığı bir turdan geniş` });
      });
      if (total > SCAN_MAX) errors.push({ code: 'E_INPUT', msg: `Tarama en çok ${SCAN_MAX} nokta olabilir (${total} istendi)` });
      else if (total > 60 && m.scanMode !== 'rigid') warnings.push({ code: 'W_SCAN_MANY', msg: `${total} gevşek tarama noktası: her nokta ayrı bir kısıtlı iyileştirmedir` });
    }
    if (job === 'neb') {
      if (!m.nebProduct || !Array.isArray(m.nebProduct.atoms)) errors.push({ code: 'E_INPUT', msg: 'Ürün yapısı seçilmedi' });
      for (const [lab, s] of [['Ürün', m.nebProduct], ['Geçiş durumu tahmini', m.nebGuess]]) {
        if (!s || !Array.isArray(s.atoms) || !mol) continue;
        if (s.atoms.length !== n || s.atoms.some((a, i) => String(a[0]) !== String(mol.atoms[i][0]))) {
          errors.push({ code: 'E_INPUT', msg: `${lab} yapısının atomları girdiyle aynı sırada ve aynı öğelerde olmalı` });
        }
      }
    }
    if (job === 'irc' || job === 'ts') {
      if (n < 3) errors.push({ code: 'E_INPUT', msg: 'Geçiş durumu ve tepkime yolu için en az 3 atom gerekir' });
    }
    if (job === 'md') {
      if (n < 2) errors.push({ code: 'E_INPUT', msg: 'Moleküler dinamik için en az 2 atom gerekir' });
      const steps = Math.round(num(m.mdTime, 1000) / num(m.mdStep, 0.5));
      if (!(steps >= 1)) errors.push({ code: 'E_INPUT', msg: 'Süre ve zaman adımı pozitif olmalı' });
      else if (steps > 200000) errors.push({ code: 'E_INPUT', msg: `En çok 200 000 adım (${steps} istendi): zaman adımını büyütün ya da süreyi kısaltın` });
      if (num(m.mdStep, 0.5) > 1 && mol && mol.atoms.some((a) => a[0] === 'H')) warnings.push({ code: 'W_MD_STEP', msg: 'Hidrojen içeren sistemde 1 fs üstü zaman adımı enerjiyi korumayabilir' });
      const bi = BI() && BI().validate(m, mol);
      if (bi) { errors.push(...bi.errors); warnings.push(...bi.warnings); }
      if (m.mdThermostat === 'none' && !(bi && BI().active(m))) warnings.push({ code: 'W_MD_NVE', msg: 'Termostat yok (NVE): sıcaklık başlangıç hızlarıyla belirlenir ve dalgalanır' });
    }
    return { errors, warnings };
  }

  /** Tahmini süre (sn). grad: bir gradyan, hess: bir Hessian, sp: bir enerji (yaklaşık sn). */
  function cost(model, natoms, { grad, hess, sp }) {
    const m = { ...defaults(), ...model };
    const job = model.jobType;
    if (job === 'scan') {
      const pts = (m.scanCoords || []).reduce((s, c) => s * clampI(c.points, 2, 200, 10), 1);
      return m.scanMode === 'rigid' ? pts * sp : pts * (4 + Math.min(12, natoms / 5)) * grad;
    }
    if (job === 'ts') return hess * (m.tsHessian === 'each' ? 10 : 2) + (10 + 2 * natoms) * grad;
    if (job === 'neb') return clampI(m.nebImages, 3, 25, 7) * (2 + natoms / 4) * grad + 20 * grad + hess + (10 + natoms) * grad;
    if (job === 'irc') {
      const dirs = m.ircDirection === 'both' ? 2 : 1;
      return hess + dirs * clampI(m.ircMaxpoints, 5, 500, 60) * 0.5 * grad + 2 * 10 * grad + clampI(m.ircPathFreqs, 0, 25, 0) * hess;
    }
    if (job === 'md') return Math.ceil(num(m.mdTime, 1000) / num(m.mdStep, 0.5) / mtsOf(model)) * grad * 0.85 * (BI() ? BI().times(m) : 1);
    return 0;
  }

  /* ---------- Sonuç verisi ---------- */
  function stepOfType(result, type) {
    return ((result && result.steps) || []).find((s) => s && s.type === type) || null;
  }
  const symbolsOf = (rec) => ((rec.job && rec.job.molecule && rec.job.molecule.atoms) || []).map((a) => a[0]);
  const withSym = (sym, xyz) => (Array.isArray(xyz) && xyz.length === sym.length ? xyz.map((p, i) => [sym[i], +p[0], +p[1], +p[2]]) : null);

  /** Sonuçtan ya da canlı olaylardan yol verisi. */
  function extractPath(rec) {
    if (!rec) return null;
    const res = rec.result || {};
    const ev = rec.events || [];
    const sym = symbolsOf(rec);
    const types = ((rec.job && rec.job.steps) || []).map((s) => s.type);
    const sc = stepOfType(res, 'scan');
    if (sc && sc.scan) return { kind: 'scan', done: true, ...sc.scan, step: sc };
    const ir = stepOfType(res, 'irc');
    if (ir && ir.irc) return { kind: 'irc', done: true, ...ir.irc, step: ir };
    const nb = stepOfType(res, 'neb');
    if (nb && nb.neb) return { kind: 'neb', done: true, ...nb.neb, step: nb, ts: stepOfType(res, 'ts') };
    const md = stepOfType(res, 'md');
    if (md && md.md) return { kind: 'md', done: true, ...md.md, step: md };
    // Canlı (sürüyor ya da yarıda kaldı)
    if (types.includes('scan')) {
      const pts = ev.filter((e) => e.ev === 'scan');
      if (!pts.length) return null;
      return { kind: 'scan', done: false, live: pts.map((e) => ({ i: e.i, j: e.j, E: e.E, values: e.values, converged: e.converged, atoms: withSym(sym, e.xyz) })), total: pts[pts.length - 1].total };
    }
    if (types.includes('irc')) {
      const pts = ev.filter((e) => e.ev === 'irc');
      if (!pts.length) return null;
      return { kind: 'irc', done: false, live: pts.map((e) => ({ E: e.E, dE: e.dE_kcal, atoms: withSym(sym, e.xyz) })), total: pts[pts.length - 1].total };
    }
    if (types.includes('neb')) {
      const pts = ev.filter((e) => e.ev === 'neb');
      if (!pts.length) return null;
      const last = pts[pts.length - 1];
      return { kind: 'neb', done: false, live: pts.map((e) => ({ iter: e.iter, fmax: e.fmax, climbing: e.climbing })), rel_kcal: last.rel_kcal, highest: last.highest, atoms: withSym(sym, last.xyz), maxiter: last.maxiter };
    }
    if (types.includes('md')) {
      const pts = ev.filter((e) => e.ev === 'md');
      if (!pts.length) return null;
      return {
        kind: 'md', done: false, total: pts[pts.length - 1].total,
        t_fs: pts.map((e) => e.t_fs), T_K: pts.map((e) => e.T), Epot_Eh: pts.map((e) => e.Epot), Ekin_Eh: pts.map((e) => e.Ekin), Etot_Eh: pts.map((e) => e.Etot), rmsd_ang: pts.map((e) => e.rmsd), L_hbar: pts.every((e) => Number.isFinite(e.L)) ? pts.map((e) => e.L) : null,
        frames: pts.map((e) => withSym(sym, e.xyz)),
      };
    }
    return null;
  }

  const PATH_LABEL = { scan: 'Tarama', irc: 'Tepkime yolu', neb: 'Bant', md: 'Dinamik' };

  /** 1B dihedral taramasından engelli dönücü girdisi: {phi, V (Eh), top, axis} ya da {error}. */
  function rotorFromScan(path, atoms) {
    if (!path || path.kind !== 'scan' || !path.done) return { error: 'Tarama bitmedi' };
    if (path.axes.length !== 1 || path.axes[0].type !== 'dihedral') return { error: 'Engelli dönücü yalnız tek bir dihedral taramasından hesaplanır' };
    const ax = path.axes[0];
    const V = path.energies_Eh.map((r) => r[0]);
    const phi = path.measured && path.measured.length === V.length ? path.measured.map((m) => m.values[0]) : ax.values.slice();
    // Açıları tek yönde sürekli yap
    const un = [phi[0]];
    for (let k = 1; k < phi.length; k++) {
      let d = phi[k] - un[k - 1];
      while (d > 180) d -= 360;
      while (d < -180) d += 360;
      un.push(un[k - 1] + d);
    }
    const sign = un[un.length - 1] >= un[0] ? 1 : -1;
    const phiN = un.map((p) => (p - un[0]) * sign);
    const [, b, c] = ax.atoms;
    let top = null;
    const B = M3D.Build;
    if (B && atoms) {
      const m = B.fromAtoms(atoms);
      const s = B.movable ? B.movable(m, b, c) : null;
      top = s;
    }
    return { phi: phiN, V, axis: [b, c], top, dihedral: ax.atoms };
  }

  /* ---------- Tepkime enerji diyagramı ---------- */
  /**
   * levels: [{label, value (kcal/mol, birim seçilmiş), kind: 'min'|'ts'}] sırayla. opts: {unit, title, width, height, decimals}
   * Basamaklı çizgiler, aralarda kesikli bağlantı, TS'lerde ‡ işareti; ΔG‡ (en yüksek − ilk) ve Δ_r (son − ilk) yazılır.
   */
  function diagramSVG(levels, opts = {}) {
    const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const W = opts.width || 720;
    const H = opts.height || 420;
    const unit = opts.unit || 'kcal/mol';
    const dec = opts.decimals != null ? opts.decimals : 1;
    const qname = opts.quantity || 'ΔG';
    const fmt = (v) => (U() ? U().fmt(v, dec) : v.toFixed(dec).replace('.', ','));
    const L = (levels || []).filter((l) => Number.isFinite(l.value));
    const pad = { l: 64, r: 20, t: opts.title ? 44 : 20, b: 56 };
    let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Inter, Segoe UI, sans-serif">`;
    out += `<rect width="${W}" height="${H}" fill="#ffffff"/>`;
    if (opts.title) out += `<text x="${W / 2}" y="26" text-anchor="middle" font-size="16" font-weight="600" fill="#111827">${esc(opts.title)}</text>`;
    if (!L.length) return `${out}<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="#6b7280">Seviye yok</text></svg>`;
    const lo = Math.min(0, ...L.map((l) => l.value));
    const hi = Math.max(0, ...L.map((l) => l.value));
    const span = hi - lo || 1;
    const y = (v) => pad.t + 18 + (H - pad.t - pad.b - 36) * (1 - (v - lo) / span);
    const slot = (W - pad.l - pad.r) / L.length;
    const bar = Math.min(110, slot * 0.6);
    // eksen
    out += `<line x1="${pad.l - 10}" y1="${pad.t}" x2="${pad.l - 10}" y2="${H - pad.b + 8}" stroke="#9ca3af"/>`;
    out += `<text transform="translate(18 ${(pad.t + H - pad.b) / 2}) rotate(-90)" text-anchor="middle" font-size="12" fill="#374151">${esc(qname)} (${esc(unit)})</text>`;
    out += `<line x1="${pad.l - 14}" y1="${y(0)}" x2="${pad.l - 6}" y2="${y(0)}" stroke="#9ca3af"/><text x="${pad.l - 16}" y="${y(0) + 4}" text-anchor="end" font-size="11" fill="#6b7280">0</text>`;
    const xs = L.map((_, k) => pad.l + slot * k + (slot - bar) / 2);
    L.forEach((l, k) => {
      const x0 = xs[k];
      const yy = y(l.value);
      const ts = l.kind === 'ts';
      if (k > 0) {
        const xp = xs[k - 1] + bar;
        const yp = y(L[k - 1].value);
        out += `<line x1="${xp}" y1="${yp}" x2="${x0}" y2="${yy}" stroke="#9ca3af" stroke-dasharray="4 4"/>`;
      }
      out += `<line x1="${x0}" y1="${yy}" x2="${x0 + bar}" y2="${yy}" stroke="${ts ? '#b91c1c' : '#1d4ed8'}" stroke-width="3" stroke-linecap="round"/>`;
      out += `<text x="${x0 + bar / 2}" y="${yy - 8}" text-anchor="middle" font-size="12" font-weight="600" fill="#111827">${esc(fmt(l.value))}</text>`;
      out += `<text x="${x0 + bar / 2}" y="${H - pad.b + 24}" text-anchor="middle" font-size="12" fill="#374151">${esc(l.label)}${ts ? ' ‡' : ''}</text>`;
    });
    const first = L[0].value;
    const last = L[L.length - 1].value;
    const top = L.filter((l) => l.kind === 'ts').reduce((m, l) => Math.max(m, l.value), -Infinity);
    const notes = [];
    if (Number.isFinite(top)) notes.push(`${qname}‡ = ${fmt(top - first)} ${unit}`);
    if (L.length > 1) notes.push(`${qname}ᵣ = ${fmt(last - first)} ${unit}`);
    if (notes.length) out += `<text x="${W - pad.r}" y="${H - 14}" text-anchor="end" font-size="12" fill="#374151">${esc(notes.join('   '))}</text>`;
    return `${out}</svg>`;
  }

  /* ---------- Kurulum alanları ---------- */
  /**
   * env: {h, opt, model(), changed(), mol(), selection() → [0 tabanlı sıra], candidates() → [{id, label, atoms?}],
   *       loadAtoms(id) → Promise<atoms>, pickFile() → Promise<{atoms, title}|null>, toast(ileti, tür)}
   */
  function buildSetup(env) {
    const { h, opt } = env;
    const M = () => env.model();
    const set = (k, v) => { M()[k] = v; env.changed(); };
    const numIn = (attrs) => h('input', { type: 'number', class: 'calc-num', ...attrs });
    const fieldL = (label, input, title) => h('label', { class: 'calc-field', title: title || null }, h('span', { text: label }), input);

    /* Kısıtlar */
    const consList = h('div', { class: 'calc-cons-list' });
    const consKind = h('select', { 'aria-label': 'Kısıt türü' }, Object.entries(KIND_LABEL).map(([k, l]) => opt(k, l)));
    const consAtoms = h('input', { type: 'text', class: 'calc-cons-atoms', placeholder: 'ör. 1 2 3', 'aria-label': 'Kısıt atomları (1\'den)' });
    const consVal = numIn({ step: 'any', placeholder: 'şimdiki', 'aria-label': 'Hedef değer (boş: şimdiki değerde dondur)' });
    const consAdd = h('button', { type: 'button', class: 'btn ghost small', text: 'Ekle', onclick: () => addCons(consKind.value, parseAtoms(consAtoms.value, (env.mol() || { atoms: [] }).atoms.length), consVal.value) });
    const consSel = h('button', { type: 'button', class: 'btn ghost small', text: 'Seçili atomlardan', title: '3B görüntüde atomlara tıklayarak seçin: 1 atom dondurma, 2 uzaklık, 3 açı, 4 dihedral', onclick: () => {
      const sel = env.selection();
      if (!sel.length) { env.toast('Önce 3B görüntüde atomlara tıklayın (en çok 4).', 'error'); return; }
      const kind = ({ 1: 'atom', 2: 'distance', 3: 'angle', 4: 'dihedral' })[sel.length] || 'atom';
      addCons(kind, { atoms: sel.slice(), error: null }, '');
    } });
    function addCons(kind, parsed, val) {
      if (parsed.error) { env.toast(parsed.error, 'error'); return; }
      const lim = KINDS[kind];
      if (parsed.atoms.length < lim[0] || parsed.atoms.length > lim[1]) { env.toast(`${KIND_LABEL[kind]} için ${lim[0] === lim[1] ? lim[0] : `en az ${lim[0]}`} atom gerekir`, 'error'); return; }
      const list = (M().constraints || []).slice();
      list.push({ type: kind, atoms: parsed.atoms, value: val === '' || val == null || !UNIT[kind] ? null : Number(val) });
      consAtoms.value = '';
      consVal.value = '';
      set('constraints', list);
    }
    const consBox = h('details', { class: 'calc-sub calc-cons', 'data-show': 'cons' },
      h('summary', { text: 'Kısıtlar (dondurma)' }),
      h('p', { class: 'calc-note muted', text: 'Seçilen atomlar ya da iç koordinatlar iyileştirme boyunca sabit tutulur. Değer yazılırsa önce o değere getirilir.' }),
      consList,
      h('div', { class: 'calc-inline wrap' }, consKind, consAtoms, consVal, consAdd, consSel));

    function renderCons() {
      consList.textContent = '';
      const mol = env.mol();
      const list = M().constraints || [];
      if (!list.length) { consList.append(h('p', { class: 'muted small', text: 'Kısıt yok.' })); return; }
      list.forEach((c, k) => {
        const cur = mol && UNIT[c.type] && c.atoms.every((i) => i < mol.atoms.length) ? measure(mol.atoms, c.type, c.atoms) : null;
        const vin = UNIT[c.type] ? numIn({ step: 'any', value: c.value == null ? '' : String(c.value), placeholder: cur == null ? '' : (U() ? U().fmt(cur, 3) : String(cur)), 'aria-label': `${k + 1}. kısıt hedef değeri`,
          onchange: () => { const l = M().constraints.slice(); l[k] = { ...l[k], value: vin.value === '' ? null : Number(vin.value) }; set('constraints', l); } }) : null;
        consList.append(h('div', { class: 'calc-cons-row' },
          h('span', { class: 'calc-cons-kind', text: KIND_LABEL[c.type] }),
          h('span', { class: 'calc-cons-at', text: c.atoms.map((i) => `${mol && mol.atoms[i] ? mol.atoms[i][0] : ''}${i + 1}`).join('–') }),
          vin, vin ? h('span', { class: 'muted', text: UNIT[c.type] }) : null,
          h('button', { type: 'button', class: 'btn ghost small', text: '✕', title: 'Kısıtı kaldır', 'aria-label': `${k + 1}. kısıtı kaldır`, onclick: () => { const l = M().constraints.slice(); l.splice(k, 1); set('constraints', l); } })));
      });
    }

    /* Tarama */
    const scanMode = h('select', { 'aria-label': 'Tarama kipi', onchange: () => set('scanMode', scanMode.value) },
      opt('relaxed', 'Gevşek (her noktada iyileştirme)'), opt('rigid', 'Rijit (yalnız taranan koordinat değişir)'));
    const scanList = h('div', { class: 'calc-scan-list' });
    const scanTotal = h('p', { class: 'calc-note muted', 'aria-live': 'polite' });
    const scanSel = h('button', { type: 'button', class: 'btn ghost small', text: 'Seçili atomlardan koordinat ekle', title: '3B görüntüde 2 (uzaklık), 3 (açı) ya da 4 (dihedral) atom seçin', onclick: () => {
      const sel = env.selection();
      const kind = ({ 2: 'distance', 3: 'angle', 4: 'dihedral' })[sel.length];
      if (!kind) { env.toast('Tarama için 3B görüntüde 2, 3 ya da 4 atom seçin.', 'error'); return; }
      addScan(kind, sel.slice());
    } });
    const scanKind = h('select', { 'aria-label': 'Koordinat türü' }, opt('distance', 'Uzaklık'), opt('angle', 'Açı'), opt('dihedral', 'Dihedral'));
    const scanAtoms = h('input', { type: 'text', class: 'calc-cons-atoms', placeholder: 'ör. 1 2 3 4', 'aria-label': 'Taranacak atomlar (1\'den)' });
    const scanAdd = h('button', { type: 'button', class: 'btn ghost small', text: 'Ekle', onclick: () => {
      const p = parseAtoms(scanAtoms.value, (env.mol() || { atoms: [] }).atoms.length);
      if (p.error) { env.toast(p.error, 'error'); return; }
      addScan(scanKind.value, p.atoms);
      scanAtoms.value = '';
    } });
    function addScan(kind, atoms) {
      const need = { distance: 2, angle: 3, dihedral: 4 }[kind];
      if (atoms.length !== need) { env.toast(`${KIND_LABEL[kind]} için ${need} atom gerekir`, 'error'); return; }
      const list = (M().scanCoords || []).slice();
      if (list.length >= 2) { env.toast('En çok iki koordinat birlikte taranabilir.', 'error'); return; }
      const mol = env.mol();
      const cur = mol ? measure(mol.atoms, kind, atoms) : 0;
      const end = kind === 'distance' ? +(cur + 1.0).toFixed(3) : kind === 'angle' ? Math.min(179, +(cur + 30).toFixed(1)) : +(cur + 360).toFixed(1);
      list.push({ type: kind, atoms, start: '', end: kind === 'dihedral' && Math.abs(end) > 360 ? +(cur - 360).toFixed(1) : end, points: kind === 'dihedral' ? 37 : 11 });
      set('scanCoords', list);
    }
    const scanBox = h('div', { class: 'calc-sub calc-scan', 'data-show': 'scan' },
      h('h4', { text: 'Tarama' }),
      fieldL('Kip', scanMode, 'Rijit taramada diğer koordinatlar değişmez (hızlı, engeli abartır); gevşek taramada her noktada geri kalan yapı iyileştirilir'),
      scanList,
      h('div', { class: 'calc-inline wrap' }, scanKind, scanAtoms, scanAdd),
      scanSel, scanTotal);
    function renderScan() {
      scanList.textContent = '';
      const mol = env.mol();
      const list = M().scanCoords || [];
      let tot = 1;
      list.forEach((c, k) => {
        const cur = mol && c.atoms.every((i) => i < mol.atoms.length) ? measure(mol.atoms, c.type, c.atoms) : null;
        const upd = (key, inp) => () => { const l = M().scanCoords.slice(); l[k] = { ...l[k], [key]: inp.value === '' ? '' : Number(inp.value) }; set('scanCoords', l); };
        const st = numIn({ step: 'any', value: c.start === '' || c.start == null ? '' : String(c.start), placeholder: cur == null ? '' : `şimdiki ${U() ? U().fmt(cur, 2) : cur}`, 'aria-label': `${k + 1}. koordinat başlangıcı` });
        st.addEventListener('change', upd('start', st));
        const en = numIn({ step: 'any', value: String(c.end), 'aria-label': `${k + 1}. koordinat bitişi` });
        en.addEventListener('change', upd('end', en));
        const np = numIn({ min: '2', max: '200', step: '1', value: String(c.points), 'aria-label': `${k + 1}. koordinat nokta sayısı` });
        np.addEventListener('change', upd('points', np));
        tot *= Number(c.points) || 0;
        const s0 = c.start === '' || c.start == null ? cur : Number(c.start);
        const stepv = Number.isFinite(s0) && Number(c.points) > 1 ? (Number(c.end) - s0) / (Number(c.points) - 1) : null;
        scanList.append(h('div', { class: 'calc-scan-row' },
          h('div', { class: 'calc-inline' },
            h('b', { text: `${KIND_LABEL[c.type]} ${c.atoms.map((i) => `${mol && mol.atoms[i] ? mol.atoms[i][0] : ''}${i + 1}`).join('–')}` }),
            h('button', { type: 'button', class: 'btn ghost small', text: '✕', title: 'Koordinatı kaldır', 'aria-label': `${k + 1}. koordinatı kaldır`, onclick: () => { const l = M().scanCoords.slice(); l.splice(k, 1); set('scanCoords', l); } })),
          h('div', { class: 'calc-grid3' }, fieldL(`Başlangıç (${UNIT[c.type]})`, st), fieldL(`Bitiş (${UNIT[c.type]})`, en), fieldL('Nokta', np)),
          stepv != null ? h('p', { class: 'calc-note muted', text: `Adım ${U() ? U().fmt(stepv, 3) : stepv} ${UNIT[c.type]}` }) : null));
      });
      scanTotal.textContent = list.length ? `Toplam ${tot} nokta (en çok ${SCAN_MAX}).` : 'Taranacak koordinat ekleyin.';
    }

    /* Geçiş durumu */
    const tsHess = h('select', { 'aria-label': 'Geçiş durumu Hessian\'ı', onchange: () => set('tsHessian', tsHess.value) },
      opt('first', 'Başta bir kez hesapla'), opt('each', 'Her adımda yeniden hesapla (yavaş, zor durumlar için)'), opt('previous', 'Önceki frekans hesabından'));
    const tsBox = h('div', { class: 'calc-sub', 'data-show': 'ts' },
      h('h4', { text: 'Geçiş durumu' }),
      fieldL('Hessian', tsHess, 'Geçiş durumu araması gerçek ikinci türevlerle başlar; başlangıç yapısında tam bir sanal frekans olmalıdır'),
      h('p', { class: 'calc-note muted', text: 'Bitince aynı düzeyde frekans hesaplanır: gerçek bir geçiş durumunda tam olarak bir sanal frekans bulunur.' }));

    /* İki uçtan geçiş durumu */
    const prodSel = h('select', { 'aria-label': 'Ürün yapısı' });
    const guessSel = h('select', { 'aria-label': 'Geçiş durumu tahmini (isteğe bağlı)' });
    const nebImg = numIn({ min: '3', max: '25', step: '1', 'aria-label': 'Ara görüntü sayısı' });
    const nebK = numIn({ min: '0.01', max: '5', step: '0.01', 'aria-label': 'Yay sabiti (eV/Å²)' });
    const nebCi = h('input', { type: 'checkbox', 'aria-label': 'Tırmanan görüntü' });
    nebImg.addEventListener('change', () => set('nebImages', Number(nebImg.value)));
    nebK.addEventListener('change', () => set('nebSpring', Number(nebK.value)));
    nebCi.addEventListener('change', () => set('nebClimbing', nebCi.checked));
    const nebInfo = h('p', { class: 'calc-note', 'aria-live': 'polite' });
    async function choose(sel, key) {
      const v = sel.value;
      if (v === '') { set(key, null); return; }
      if (v === '__cur') return;
      try {
        let s = null;
        if (v === '__file') s = await env.pickFile();
        else {
          const atoms = await env.loadAtoms(v);
          const c = env.candidates().find((x) => x.id === v);
          s = atoms ? { atoms, title: c ? c.label : v, id: v } : null;
        }
        if (s) set(key, { atoms: s.atoms.map((a) => [a[0], +a[1], +a[2], +a[3]]), title: s.title || '', id: s.id || null });
        else { env.changed(); }
      } catch (e) { env.toast(String((e && e.message) || e), 'error'); env.changed(); }
    }
    prodSel.addEventListener('change', () => choose(prodSel, 'nebProduct'));
    guessSel.addEventListener('change', () => choose(guessSel, 'nebGuess'));
    const nebBox = h('div', { class: 'calc-sub', 'data-show': 'neb' },
      h('h4', { text: 'İki uçtan geçiş durumu' }),
      h('p', { class: 'calc-note muted', text: 'Girdi (bu yapı) ile ürün arasında ara görüntüler kurulur, tırmanan görüntülü elastik bantla en düşük enerji yolu bulunur, en yüksek görüntüden geçiş durumu inceltilir ve frekansı hesaplanır.' }),
      fieldL('Ürün', prodSel), fieldL('Geçiş durumu tahmini', guessSel, 'Üç uçlu kip: verilirse bant bu yapıdan geçecek şekilde kurulur'),
      nebInfo,
      h('div', { class: 'calc-grid2' }, fieldL('Ara görüntü', nebImg), fieldL('Yay sabiti (eV/Å²)', nebK)),
      h('label', { class: 'calc-check' }, nebCi, h('span', { text: 'Tırmanan görüntü (en yüksek görüntü tepeye itilir)' })));
    function fillStructSel(sel, cur, emptyLabel) {
      sel.textContent = '';
      sel.append(opt('', emptyLabel));
      const cands = env.candidates();
      if (cands.length) sel.append(h('optgroup', { label: 'Bitmiş hesapların son geometrisi' }, cands.map((c) => opt(c.id, c.label))));
      sel.append(h('optgroup', { label: 'Diğer' }, opt('__file', 'Dosyadan (.xyz, .mol, .sdf)…')));
      if (cur) {
        const o = opt('__cur', `${cur.title || 'Seçili yapı'} (${cur.atoms.length} atom)`);
        sel.prepend(o);
        sel.value = '__cur';
      } else sel.value = '';
    }

    /* IRC */
    const ircDir = h('select', { 'aria-label': 'Yön', onchange: () => set('ircDirection', ircDir.value) }, opt('both', 'İki yön'), opt('forward', 'İleri'), opt('backward', 'Geri'));
    const ircMax = numIn({ min: '5', max: '500', step: '1', 'aria-label': 'Yön başına en çok nokta' });
    const ircStep = numIn({ min: '0.01', max: '0.5', step: '0.01', 'aria-label': 'Adım boyu (amu½·Bohr)' });
    const ircPf = numIn({ min: '0', max: '25', step: '1', 'aria-label': 'Yansıtılmış frekans noktası' });
    ircMax.addEventListener('change', () => set('ircMaxpoints', Number(ircMax.value)));
    ircStep.addEventListener('change', () => set('ircStep', Number(ircStep.value)));
    ircPf.addEventListener('change', () => set('ircPathFreqs', Number(ircPf.value)));
    const ircBox = h('div', { class: 'calc-sub', 'data-show': 'irc' },
      h('h4', { text: 'Tepkime yolu (IRC)' }),
      h('p', { class: 'calc-note muted', text: 'Girdi bir geçiş durumu olmalıdır. Kütle ağırlıklı koordinatlarda en dik iniş yolu iki yöne izlenir; uçlar iyileştirilir.' }),
      h('div', { class: 'calc-grid2' }, fieldL('Yön', ircDir), fieldL('En çok nokta (yön başına)', ircMax)),
      h('div', { class: 'calc-grid2' }, fieldL('Adım boyu (amu½·Bohr)', ircStep), fieldL('Yol boyunca frekans (nokta)', ircPf, 'Seçilen sayıda eşit aralıklı noktada gradyan yönü çıkarılmış (yansıtılmış) frekanslar; her biri bir Hessian hesabıdır')));

    /* MD */
    const mdTh = h('select', { 'aria-label': 'Termostat', onchange: () => set('mdThermostat', mdTh.value) },
      opt('csvr', 'Hız yeniden ölçekleme, stokastik (NVT, kanonik)'), opt('berendsen', 'Berendsen (NVT, yaklaşık)'), opt('none', 'Yok (NVE)'));
    const mdT = numIn({ min: '0', max: '5000', step: 'any', 'aria-label': 'Sıcaklık (K)' });
    const mdTime = numIn({ min: '1', step: 'any', 'aria-label': 'Süre (fs)' });
    const mdDt = numIn({ min: '0.05', max: '5', step: '0.05', 'aria-label': 'Zaman adımı (fs)' });
    const mdTau = numIn({ min: '1', step: 'any', 'aria-label': 'Termostat süresi τ (fs)' });
    const mdSave = numIn({ min: '1', step: '1', 'aria-label': 'Kayıt aralığı (adım)' });
    const mdSeed = numIn({ min: '0', step: '1', 'aria-label': 'Rastgele tohum' });
    for (const [el, k] of [[mdT, 'mdTemp'], [mdTime, 'mdTime'], [mdDt, 'mdStep'], [mdTau, 'mdTau'], [mdSave, 'mdSave'], [mdSeed, 'mdSeed']]) el.addEventListener('change', () => set(k, Number(el.value)));
    const mdMts = h('input', { type: 'checkbox', onchange: () => set('mdMts', mdMts.checked) });
    const mdMtsRow = h('label', { class: 'calc-check', title: 'Hızlı titreşimler GFN2 kuvvetiyle her adımda izlenir; seçilen yöntemin kuvveti en çok 2 fs\'de bir düzeltme olarak eklenir. Enerji seçilen yönteme göre korunur, süre birkaç kat kısalır.' }, mdMts, h('span', { text: 'Çoklu zaman adımı (hızlı)' }));
    const mdInfo = h('p', { class: 'calc-note muted', 'aria-live': 'polite' });
    const mdBox = h('div', { class: 'calc-sub', 'data-show': 'md' },
      h('h4', { text: 'Moleküler dinamik' }),
      fieldL('Termostat', mdTh),
      h('div', { class: 'calc-grid2' }, fieldL('Sıcaklık (K)', mdT, 'Başlangıç hızları bu sıcaklıkta Maxwell–Boltzmann dağılımından'), fieldL('Süre (fs)', mdTime)),
      h('div', { class: 'calc-grid2' }, fieldL('Zaman adımı (fs)', mdDt), fieldL('τ (fs)', mdTau, 'Termostatın sıcaklığı hedefe çekme süresi')),
      h('div', { class: 'calc-grid2' }, fieldL('Kayıt aralığı (adım)', mdSave), fieldL('Tohum', mdSeed, 'Aynı tohum aynı başlangıç hızlarını verir')),
      mdMtsRow, mdInfo);
    const bias = BI() ? BI().build({ ...env, parse: parseAtoms }) : null;

    const el = h('div', { class: 'calc-paths' }, consBox, scanBox, tsBox, nebBox, ircBox, mdBox, bias ? bias.el : null);

    function sync() {
      const m = { ...defaults(), ...M() };
      const job = M().jobType;
      const show = { cons: ['opt', 'optfreq', 'scan', 'ts'].includes(job), scan: job === 'scan', ts: job === 'ts' || job === 'neb', neb: job === 'neb', irc: job === 'irc', md: job === 'md' };
      for (const n of el.querySelectorAll('[data-show]')) n.hidden = !show[n.dataset.show];
      if (show.cons) { renderCons(); if ((m.constraints || []).length) consBox.open = true; }
      if (show.scan) { scanMode.value = m.scanMode; renderScan(); }
      tsHess.value = ['each', 'previous'].includes(m.tsHessian) ? m.tsHessian : 'first';
      if (show.neb) {
        fillStructSel(prodSel, m.nebProduct, '— Ürün seçin —');
        fillStructSel(guessSel, m.nebGuess, '— Yok —');
        nebImg.value = String(m.nebImages);
        nebK.value = String(m.nebSpring);
        nebCi.checked = m.nebClimbing !== false;
        const mol = env.mol();
        nebInfo.textContent = '';
        if (m.nebProduct && mol && m.nebProduct.atoms.length === mol.atoms.length && TH()) {
          const same = m.nebProduct.atoms.every((a, i) => a[0] === mol.atoms[i][0]);
          if (same) {
            const r = kabschRmsd(mol.atoms, m.nebProduct.atoms);
            nebInfo.textContent = `Girdi ile ürün arasındaki RMSD (hizalanmış): ${U() ? U().fmt(r, 3) : r} Å`;
            nebInfo.className = `calc-note ${r < 0.05 ? 'bad' : 'muted'}`;
            if (r < 0.05) nebInfo.textContent += ' — iki yapı neredeyse aynı';
          }
        }
      }
      if (show.irc) { ircDir.value = m.ircDirection; ircMax.value = String(m.ircMaxpoints); ircStep.value = String(m.ircStep); ircPf.value = String(m.ircPathFreqs); }
      if (show.md) {
        mdTh.value = m.mdThermostat;
        for (const [elx, k] of [[mdT, 'mdTemp'], [mdTime, 'mdTime'], [mdDt, 'mdStep'], [mdTau, 'mdTau'], [mdSave, 'mdSave'], [mdSeed, 'mdSeed']]) if (elx.ownerDocument.activeElement !== elx) elx.value = String(m[k]);
        mdTau.disabled = m.mdThermostat === 'none';
        const steps = Math.round(num(m.mdTime, 1000) / num(m.mdStep, 0.5));
        const mts = mtsOf(M());
        mdMts.checked = m.mdMts !== false;
        mdMtsRow.hidden = mtsOf({ ...M(), mdMts: true }) < 2;
        const every = Math.max(1, Math.round(num(m.mdSave, 10) / mts)) * mts;
        mdInfo.textContent = `${steps.toLocaleString('tr-TR')} adım · ${Math.floor(steps / every) + 1} kare kaydedilir`;
        if (bias) bias.sync();
      }
    }
    return { el, sync };
  }

  /** Hizalanmış RMSD (kütlesiz Kabsch, Horn dörtlü yöntemi). */
  function kabschRmsd(A, B) {
    const n = A.length;
    const P = A.map((a) => [+a[1], +a[2], +a[3]]);
    const Q = B.map((a) => [+a[1], +a[2], +a[3]]);
    const cen = (X) => [0, 1, 2].map((k) => X.reduce((s, p) => s + p[k], 0) / n);
    const cp = cen(P);
    const cq = cen(Q);
    const p = P.map((x) => x.map((v, k) => v - cp[k]));
    const q = Q.map((x) => x.map((v, k) => v - cq[k]));
    const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    let g = 0;
    for (let i = 0; i < n; i++) {
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) S[a][b] += p[i][a] * q[i][b];
      g += p[i][0] ** 2 + p[i][1] ** 2 + p[i][2] ** 2 + q[i][0] ** 2 + q[i][1] ** 2 + q[i][2] ** 2;
    }
    const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S;
    const K = [
      [xx + yy + zz, yz - zy, zx - xz, xy - yx],
      [yz - zy, xx - yy - zz, xy + yx, zx + xz],
      [zx - xz, xy + yx, -xx + yy - zz, yz + zy],
      [xy - yx, zx + xz, yz + zy, -xx - yy + zz],
    ];
    const ev = TH().eigh(K.flat(), 4);
    const lmax = Math.max(...Array.from(ev.values || ev.w || ev[0] || []));
    return Math.sqrt(Math.max(0, (g - 2 * lmax) / n));
  }

  /* ---------- Sonuç sekmesi ---------- */
  /**
   * env: {h, rec, path, st (sekme durumu), unit, onFrame(atoms, etiket), setFrames(list, index), addPlot(p), saveOutput,
   *       onAction(kind, extra), readFile(name) → Promise<metin>, toast, rerender}
   */
  function renderPath(box, env) {
    const { h, path: P } = env;
    const u = U();
    const fmt = (v, d = 2) => (v == null || !Number.isFinite(v) ? '—' : u.fmt(v, d));
    const unit = env.unit || 'kcal/mol';
    const conv = (kcal) => (kcal == null ? null : u.convert(kcal, 'kcal/mol', unit));
    const uLab = unit === 'Eh' ? 'Eₕ' : unit;
    const dig = unit === 'Eh' ? 6 : unit === 'cm⁻¹' ? 0 : 2;
    const plotBox = (cls = '') => h('div', { class: `calc-plot ${cls}` });
    const exportRow = (getPlot, base) => h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Grafiği kaydet:' }),
      ['png', 'svg', 'csv'].map((k) => h('button', { type: 'button', class: 'btn ghost small', text: k.toUpperCase(), onclick: async () => {
        const p = getPlot();
        if (!p || !env.saveOutput) return;
        if (k === 'png') await env.saveOutput(p.toPNG(2), `${base}.png`, 'dataurl');
        if (k === 'svg') await env.saveOutput(p.toSVG(), `${base}.svg`, 'text');
        if (k === 'csv') await env.saveOutput(p.toCSV(), `${base}.csv`, 'text');
      } })));
    const kv = (rows) => h('table', { class: 'calc-table calc-kv' }, h('tbody', {}, rows.filter(Boolean).map(([k, v]) => h('tr', {}, h('th', { text: k }), h('td', { class: 'num', text: v })))));

    // Yörünge kareleri bir kez okunur
    async function frames(name) {
      if (env.st.frames && env.st.framesName === name) return env.st.frames;
      if (!env.readFile || !M3D.Xyz) return null;
      try {
        const text = await env.readFile(name);
        env.st.frames = M3D.Xyz.parse(text).frames.map((f) => f.atoms);
        env.st.framesName = name;
        return env.st.frames;
      } catch { return null; }
    }

    /** Uzaklık, açı ve öteki büyüklüklerin yol boyunca grafiği. */
    const track = (o) => {
      if (!M3D.CalcTrack) return;
      const list = symbolsOf(env.rec);
      M3D.CalcTrack.card(box, env, { symbols: list, frames: async () => (P.done ? frames(P.trajectory) : P.frames || (P.live || []).map((p) => p.atoms)), sel: () => (Number.isInteger(env.st.sel) ? env.st.sel : null), ...o });
    };

    if (P.kind === 'scan') renderScan();
    else if (P.kind === 'irc') renderIrc();
    else if (P.kind === 'neb') renderNeb();
    else if (P.kind === 'md') renderMd();

    function renderScan() {
      if (!P.done) {
        box.append(h('h4', { text: `Tarama sürüyor · ${P.live.length}/${P.total} nokta` }));
        const e0 = Math.min(...P.live.map((p) => p.E));
        const holder = plotBox();
        box.append(holder);
        env.addPlot(M3D.Plot.create(holder, { xLabel: 'Nokta', yLabel: `ΔE (${uLab})`, integerX: true,
          series: [{ name: 'Enerji', x: P.live.map((_, k) => k + 1), y: P.live.map((p) => conv((p.E - e0) * HARTREE_KCAL)), markers: true }],
          onPick: (_s, i) => { const a = P.live[i].atoms; if (a) env.onFrame(a, `Nokta ${i + 1}`); } }));
        return;
      }
      const ax = P.axes;
      const head = `${P.mode === 'rigid' ? 'Rijit' : 'Gevşek'} tarama · ${ax.map((a) => `${KIND_LABEL[a.type]} ${a.atoms.map((i) => i + 1).join('–')}`).join(' × ')}`;
      box.append(h('div', { class: 'calc-sec-head' }, h('h4', { text: head }), h('span', { class: 'muted', text: `${P.order.length} nokta` })));
      const k2 = ax.length === 2;
      const idxOf = (i, j) => P.order.findIndex((o) => o[0] === i && o[1] === j);
      const show = async (i, j) => {
        const fr = await frames(P.trajectory);
        const k = idxOf(i, j);
        const vals = P.measured[k] ? P.measured[k].values : [];
        const lab = `${vals.map((v, n) => `${fmt(v, 2)} ${UNIT[ax[n].type]}`).join(' · ')} · ΔE ${fmt(conv(P.rel_kcal[i][j]), dig)} ${uLab}`;
        if (fr && fr[k]) env.onFrame(fr[k], lab);
        env.st.sel = [i, j];
      };
      if (!k2) {
        const xs = ax[0].values;
        const ys = P.rel_kcal.map((r) => conv(r[0]));
        const holder = plotBox();
        box.append(holder);
        let plot = null;
        plot = M3D.Plot.create(holder, {
          xLabel: `${KIND_LABEL[ax[0].type]} (${UNIT[ax[0].type]})`, yLabel: `ΔE (${uLab})`,
          series: [{ name: 'Enerji', x: xs, y: ys, markers: true }],
          highlight: { s: 0, i: env.st.sel ? env.st.sel[0] : P.min[0] },
          ariaLabel: 'Tarama boyunca enerji', onPick: (_s, i) => show(i, 0),
          tipY: (v, i) => `ΔE ${fmt(v, dig)} ${uLab}${P.converged[idxOf(i, 0)] === false ? ' · yakınsamadı' : ''}`,
        });
        env.addPlot(plot);
        box.append(exportRow(() => plot, 'tarama'));
      } else {
        box.append(scanMap(show));
      }
      const mi = P.min;
      const ma = P.max;
      box.append(kv([
        ['En düşük nokta', ax.map((a, n) => `${fmt(a.values[mi[n]], 2)} ${UNIT[a.type]}`).join(' · ')],
        ['En yüksek nokta', ax.map((a, n) => `${fmt(a.values[ma[n]], 2)} ${UNIT[a.type]}`).join(' · ')],
        [`Enerji aralığı (${uLab})`, fmt(conv(P.barrier_kcal), dig)],
        P.converged.includes(false) ? ['Yakınsamayan nokta', String(P.converged.filter((x) => !x).length)] : null,
      ]));
      box.append(h('div', { class: 'calc-actions wrap' },
        h('button', { type: 'button', class: 'btn ghost', text: 'Bütün noktaları oynat', onclick: async () => {
          const fr = await frames(P.trajectory);
          if (fr) env.setFrames(fr.map((a, k) => ({ atoms: a, label: `Nokta ${k + 1}/${fr.length}` })), 0);
        } }),
        h('button', { type: 'button', class: 'btn primary', text: 'Tepeden geçiş durumu ara', title: 'En yüksek enerjili tarama noktasıyla aynı yöntemde geçiş durumu + frekans işi başlatır', onclick: async () => {
          const fr = await frames(P.trajectory);
          const k = idxOf(ma[0], ma[1]);
          if (!fr || !fr[k]) { env.toast('Tarama yörüngesi okunamadı.', 'error'); return; }
          env.onAction('startTS', { atoms: fr[k], title: 'tarama tepesi' });
        } }),
        env.st.sel ? h('button', { type: 'button', class: 'btn ghost', text: 'Seçili noktadan geçiş durumu ara', onclick: async () => {
          const fr = await frames(P.trajectory);
          const k = idxOf(env.st.sel[0], env.st.sel[1]);
          if (fr && fr[k]) env.onAction('startTS', { atoms: fr[k], title: `tarama noktası ${k + 1}` });
        } }) : null));
      if (!k2) {
        track({ x: ax[0].values, xLabel: `${KIND_LABEL[ax[0].type]} (${UNIT[ax[0].type]})`, base: 'tarama', sel: () => (env.st.sel ? env.st.sel[0] : null), onPick: (i) => show(i, 0) });
      } else track({ x: P.order.map((_, k) => k + 1), xLabel: 'Nokta', integerX: true, base: 'tarama', sel: () => (env.st.sel ? idxOf(env.st.sel[0], env.st.sel[1]) : null), onPick: (i) => show(P.order[i][0], P.order[i][1]) });
      // Engelli dönücü (1B dihedral)
      if (!k2 && ax[0].type === 'dihedral') box.append(rotorSection());
    }

    /** 2B tarama: ısı haritası ya da döndürülen 3B yüzey. */
    function scanMap(show) {
      const st = (env.st.scan3d = env.st.scan3d || { on: false, style: 'both', points: true, invertZ: false, view: null });
      const wrap = h('div', { class: 'calc-scan-map' });
      const body = h('div');
      const seg = h('div', { class: 'calc-seg', role: 'group', 'aria-label': 'Tarama görünümü' }, [[false, 'Isı haritası'], [true, '3B yüzey']].map(([v, t]) => h('button', {
        type: 'button', class: 'btn ghost small', 'aria-pressed': String(st.on === v), 'data-scan-view': v ? '3d' : 'map', text: t, onclick: () => { st.on = v; paint(); },
      })));
      let plot = null;
      function paint() {
        for (const b of seg.children) b.setAttribute('aria-pressed', String((b.dataset.scanView === '3d') === st.on));
        if (plot) { plot.destroy(); plot = null; }
        body.textContent = '';
        if (!st.on) { body.append(heatmap(P, show, env, uLab, conv, dig)); return; }
        const holder = h('div', { class: 'calc-plot calc-surf3d' });
        const name = (a) => `${KIND_LABEL[a.type]} ${a.atoms.map((i) => i + 1).join('–')} (${UNIT[a.type]})`;
        const style = h('select', { 'aria-label': 'Yüzey biçimi', 'data-scan-opt': 'style', onchange: () => { st.style = style.value; plot.update({ style: st.style }); } },
          [['both', 'Dolgu ve ağ'], ['fill', 'Dolgu'], ['wire', 'Tel ağ'], ['bars', 'Çubuk']].map(([v, t]) => h('option', { value: v, text: t, selected: st.style === v })));
        const chk = (k, t) => h('label', { class: 'calc-check' }, h('input', { type: 'checkbox', checked: st[k], 'data-scan-opt': k, onchange: (e) => { st[k] = e.target.checked; plot.update({ [k]: st[k] }); } }), h('span', { text: t }));
        const act = (t, fn) => h('button', { type: 'button', class: 'btn ghost small', text: t, onclick: fn });
        body.append(h('div', { class: 'calc-vib-ctl' }, style, chk('points', 'Noktalar'), chk('invertZ', 'Enerji ekseni ters'),
          act('Üstten', () => plot.view({ az: 0, el: 89 })), act('Yandan', () => plot.view({ az: 0, el: 4 })), act('İlk görünüm', () => plot.view({ az: -52, el: 28, zoom: 1 }))), holder,
        h('p', { class: 'calc-note muted', text: 'Sürükleyince döner, tekerlekle yakınlaşır; bir düğüme tıklayınca o noktanın geometrisi gösterilir.' }),
        h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Yüzeyi kaydet:' }),
          act('PNG', () => env.saveOutput && env.saveOutput(plot.toPNG(2), 'tarama-yuzey.png', 'dataurl')), act('SVG', () => env.saveOutput && env.saveOutput(plot.toSVG(), 'tarama-yuzey.svg', 'text')), act('CSV', () => env.saveOutput && env.saveOutput(plot.toCSV(), 'tarama-yuzey.csv', 'text'))));
        plot = M3D.SurfacePlot.create(holder, {
          x: P.axes[0].values, y: P.axes[1].values, z: P.rel_kcal.map((r) => r.map(conv)), xLabel: name(P.axes[0]), yLabel: name(P.axes[1]), zLabel: `ΔE (${uLab})`,
          style: st.style, points: st.points, invertZ: st.invertZ, view: st.view || undefined, zFormat: (v) => fmt(v, dig), selected: env.st.sel || P.min, ariaLabel: 'Tarama enerji yüzeyi',
          onPick: (i, j) => show(i, j), onView: (v) => { st.view = v; },
        });
        env.addPlot(plot);
      }
      wrap.append(seg, body);
      paint();
      return wrap;
    }

    function rotorSection() {
      const sec = h('details', { class: 'calc-sub calc-rotor' }, h('summary', { text: 'Engelli dönücü düzeltmesi' }));
      const atoms = (env.rec.result && env.rec.result.steps && env.rec.result.steps[0] && env.rec.result.steps[0].atoms) || (env.rec.job.molecule.atoms);
      const inp = rotorFromScan(P, atoms);
      const out = h('div', { 'aria-live': 'polite' });
      const tIn = h('input', { type: 'number', class: 'calc-num', min: '1', max: '5000', step: 'any', value: String(env.st.rotorT || 298.15), 'aria-label': 'Sıcaklık (K)' });
      const sIn = h('input', { type: 'number', class: 'calc-num', min: '1', max: '12', step: '1', placeholder: 'kendiliğinden', value: env.st.rotorSigma ? String(env.st.rotorSigma) : '', 'aria-label': 'İç dönme simetri sayısı' });
      const nIn = h('input', { type: 'number', class: 'calc-num', min: '1', step: 'any', placeholder: 'eğrilikten', value: env.st.rotorNu ? String(env.st.rotorNu) : '', 'aria-label': 'Burulma modunun harmonik frekansı (cm⁻¹)' });
      const paint = () => {
        out.textContent = '';
        env.st.rotorT = Number(tIn.value) || 298.15;
        env.st.rotorSigma = Number(sIn.value) || null;
        env.st.rotorNu = Number(nIn.value) || null;
        if (inp.error) { out.append(h('p', { class: 'calc-msg warn', text: inp.error })); return; }
        try {
          const T = TH();
          const masses = T.massesFor(atoms.map((a) => a[0]));
          if (!inp.top) throw new Error('Dönen grup bulunamadı (bağlar okunamadı)');
          const I = T.reducedInertia(masses, atoms.map((a) => a.slice(1, 4).map(Number)), inp.top, inp.axis);
          const fit = T.torsionFit(inp.phi, inp.V);
          const r = T.hinderedRotor(fit, I.I, { T: env.st.rotorT, sigma: env.st.rotorSigma || undefined, nuCm: env.st.rotorNu || undefined });
          const cal = (x) => fmt(T.perMol.calMolK(x), 3);
          const en = (x) => `${fmt(u.fromEh(x, unit), dig + 1)} ${uLab}`;
          out.append(kv([
            ['Engel yüksekliği', en(r.barrierEh)],
            ['Potansiyel katı · simetri sayısı', `${fit.m} · ${r.sigma}`],
            ['İndirgenmiş eylemsizlik momenti', `${fmt(I.I, 3)} amu·Å²`],
            ['Harmonik burulma frekansı', `${fmt(r.nuCm, 1)} cm⁻¹`],
            ['S (harmonik · engelli · serbest)', `${cal(r.S_ho)} · ${cal(r.S_hr)} · ${cal(r.S_free)} cal/(mol·K)`],
            ['ΔS (engelli − harmonik)', `${cal(r.dS)} cal/(mol·K)`],
            ['ΔH', en(r.dH)],
            ['ΔG', en(r.dG)],
            ['ΔCv', `${cal(r.dCv)} cal/(mol·K)`],
          ]));
          out.append(h('p', { class: 'calc-note muted', text: 'Pitzer–Gwinn yaklaşımı: bu farkları frekans hesabının toplamlarına ekleyin; ilgili burulma modunun harmonik katkısının yerini alır. Potansiyel tarama noktalarına Fourier serisiyle uydurulmuştur (tarama tam turun bir tam bölenini kapsamalıdır).' }));
        } catch (e) { out.append(h('p', { class: 'calc-msg warn', text: String((e && e.message) || e) })); }
      };
      for (const x of [tIn, sIn, nIn]) x.addEventListener('change', paint);
      sec.append(h('div', { class: 'calc-grid3' },
        h('label', { class: 'calc-field' }, h('span', { text: 'T (K)' }), tIn),
        h('label', { class: 'calc-field', title: 'Dönen grubun kendi simetrisi (metil 3); boşsa potansiyelin katı' }, h('span', { text: 'Simetri sayısı' }), sIn),
        h('label', { class: 'calc-field', title: 'Frekans hesabındaki burulma modu; boşsa potansiyelin eğriliğinden' }, h('span', { text: 'ν (cm⁻¹)' }), nIn)), out);
      sec.addEventListener('toggle', () => { if (sec.open && !out.childNodes.length) paint(); });
      return sec;
    }

    function renderIrc() {
      if (!P.done) {
        box.append(h('h4', { text: `Tepkime yolu izleniyor · ${P.live.length} değerlendirme` }));
        const holder = plotBox();
        box.append(holder);
        env.addPlot(M3D.Plot.create(holder, { xLabel: 'Değerlendirme', yLabel: `ΔE (${uLab}, geçiş durumuna göre)`, integerX: true,
          series: [{ name: 'Enerji', x: P.live.map((_, k) => k + 1), y: P.live.map((p) => conv(p.dE)) }],
          onPick: (_s, i) => { if (P.live[i].atoms) env.onFrame(P.live[i].atoms, `Değerlendirme ${i + 1}`); } }));
        return;
      }
      box.append(h('div', { class: 'calc-sec-head' }, h('h4', { text: 'Tepkime yolu' }), h('span', { class: 'muted', text: `${P.points} nokta · ${({ both: 'iki yön', forward: 'ileri', backward: 'geri' })[P.direction] || ''}` })));
      const holder = plotBox();
      box.append(holder);
      const plot = M3D.Plot.create(holder, {
        xLabel: 'Tepkime koordinatı s (amu½·Bohr)', yLabel: `ΔE (${uLab})`,
        series: [{ name: 'Enerji', x: P.s_amu_bohr, y: P.rel_kcal.map(conv), markers: true }],
        highlight: { s: 0, i: env.st.sel != null ? env.st.sel : P.ts_index }, ariaLabel: 'Tepkime yolu boyunca enerji',
        onPick: async (_s, i) => { env.st.sel = i; const fr = await frames(P.trajectory); if (fr && fr[i]) env.onFrame(fr[i], `s = ${fmt(P.s_amu_bohr[i], 2)} · ΔE ${fmt(conv(P.rel_kcal[i]), dig)} ${uLab}`); },
      });
      env.addPlot(plot);
      box.append(exportRow(() => plot, 'tepkime-yolu'));
      const e = P.ends || {};
      box.append(kv([
        ['Geçiş durumu sanal frekansı', P.ts_freq_cm != null ? `${fmt(Math.abs(P.ts_freq_cm), 1)}i cm⁻¹` : '—'],
        [`İleri engel (${uLab})`, fmt(conv(P.barrier_forward_kcal), dig)],
        [`Geri engel (${uLab})`, fmt(conv(P.barrier_reverse_kcal), dig)],
        [`Tepkime enerjisi (${uLab})`, fmt(conv(P.reaction_kcal), dig)],
        e.first ? ['Başlangıç ucu iyileştirmesi', e.first.converged ? 'yakınsadı' : 'yakınsamadı'] : null,
        e.last ? ['Bitiş ucu iyileştirmesi', e.last.converged ? 'yakınsadı' : 'yakınsamadı'] : null,
      ]));
      const endAtoms = (k) => (e[k] && e[k].xyz ? e[k].xyz : null);
      box.append(h('div', { class: 'calc-actions wrap' },
        h('button', { type: 'button', class: 'btn ghost', text: 'Yolu oynat', onclick: async () => { const fr = await frames(P.trajectory); if (fr) env.setFrames(fr.map((a, k) => ({ atoms: a, label: `s = ${fmt(P.s_amu_bohr[k], 2)} · ΔE ${fmt(conv(P.rel_kcal[k]), dig)} ${uLab}` })), P.ts_index); } }),
        endAtoms('first') ? h('button', { type: 'button', class: 'btn ghost', text: 'Girdi ucunu sahneye al', onclick: () => env.onAction('sceneAtoms', { atoms: endAtoms('first'), title: 'tepkime yolu başı' }) }) : null,
        endAtoms('last') ? h('button', { type: 'button', class: 'btn ghost', text: 'Ürün ucunu sahneye al', onclick: () => env.onAction('sceneAtoms', { atoms: endAtoms('last'), title: 'tepkime yolu sonu' }) }) : null,
        endAtoms('first') ? h('button', { type: 'button', class: 'btn ghost', text: 'Uçları iyileştir + frekans', title: 'İki uç için aynı yöntemle İyileştirme + frekans işi açar (termokimya ve enerji diyagramı için)', onclick: () => env.onAction('endsFreq', { ends: [endAtoms('first'), endAtoms('last')].filter(Boolean) }) }) : null,
        h('button', { type: 'button', class: 'btn ghost', text: 'Enerji profili', onclick: () => env.onAction('diagram', {}) })));
      track({ x: P.s_amu_bohr, xLabel: 'Tepkime koordinatı s (amu½·Bohr)', base: 'tepkime-yolu', onPick: (i) => plot.pick(0, i),
        extra: [{ key: 'force', label: 'Tepkime kuvveti −dE/ds', unit: `${uLab}/(amu½·Bohr)`, y: M3D.CalcTrack ? M3D.CalcTrack.reactionForce(P.s_amu_bohr, P.rel_kcal.map(conv)) : null },
          { key: 'grms', label: 'Gradyan (rms)', unit: 'Eₕ/Bohr', y: P.grms_au || null }] });
      if (Array.isArray(P.path_freqs) && P.path_freqs.length) {
        box.append(h('h4', { text: 'Yol boyunca yansıtılmış frekanslar' }));
        const nmax = Math.min(6, Math.max(...P.path_freqs.map((p) => p.freqs_cm.length)));
        const t = h('table', { class: 'calc-table' },
          h('thead', {}, h('tr', {}, h('th', { text: 's' }), [...Array(nmax)].map((_, k) => h('th', { class: 'num', text: `ν${k + 1}` })), h('th', { text: '' }))),
          h('tbody', {}, P.path_freqs.map((p) => h('tr', {}, h('td', { class: 'num', text: fmt(p.s, 2) }),
            [...Array(nmax)].map((_, k) => h('td', { class: 'num', text: p.freqs_cm[k] == null ? '' : p.freqs_cm[k] < 0 ? `${fmt(-p.freqs_cm[k], 0)}i` : fmt(p.freqs_cm[k], 0) })),
            h('td', { class: 'muted', text: p.projected ? 'yansıtılmış' : 'geçiş durumu' })))));
        box.append(h('div', { class: 'calc-table-wrap' }, t), h('p', { class: 'calc-note muted', text: 'En düşük frekanslar (cm⁻¹). Geçiş durumu dışındaki noktalarda gradyan yönü çıkarılır; böylece yola dik titreşimler izlenir.' }));
      }
    }

    function renderNeb() {
      if (!P.done) {
        box.append(h('h4', { text: `Bant iyileştiriliyor · ${P.live.length}. adım${P.live[P.live.length - 1].climbing ? ' · tırmanan görüntü açık' : ''}` }));
        const holder = plotBox('small');
        box.append(holder);
        env.addPlot(M3D.Plot.create(holder, { xLabel: 'Adım', yLabel: 'En büyük kuvvet (eV/Å)', yLog: true, integerX: true, series: [{ name: 'Fmax', x: P.live.map((p) => p.iter), y: P.live.map((p) => p.fmax) }] }));
        const h2 = plotBox();
        box.append(h2);
        env.addPlot(M3D.Plot.create(h2, { xLabel: 'Görüntü', yLabel: `ΔE (${uLab})`, integerX: true, series: [{ name: 'Bant', x: P.rel_kcal.map((_, k) => k + 1), y: P.rel_kcal.map(conv), markers: true }], highlight: { s: 0, i: P.highest } }));
        if (P.atoms) env.onFrame(P.atoms, `En yüksek görüntü (${P.highest + 1})`);
        return;
      }
      box.append(h('div', { class: 'calc-sec-head' }, h('h4', { text: `Bant · ${P.images} ara görüntü${P.three_point ? ' · tahminden geçen' : ''}` }), h('span', { class: 'muted', text: P.converged ? `${P.iterations} adımda yakınsadı` : `${P.iterations} adımda yakınsamadı` })));
      const holder = plotBox();
      box.append(holder);
      const plot = M3D.Plot.create(holder, {
        xLabel: 'Yol uzunluğu (Å)', yLabel: `ΔE (${uLab})`, series: [{ name: 'Bant', x: P.s_ang, y: P.rel_kcal.map(conv), markers: true }],
        highlight: { s: 0, i: P.highest }, ariaLabel: 'Elastik bant boyunca enerji',
        onPick: async (_s, i) => { const fr = await frames(P.trajectory); if (fr && fr[i]) env.onFrame(fr[i], `Görüntü ${i + 1} · ΔE ${fmt(conv(P.rel_kcal[i]), dig)} ${uLab}`); },
      });
      env.addPlot(plot);
      box.append(exportRow(() => plot, 'bant'));
      const ts = P.ts;
      const imag = ts && Array.isArray(ts.freqs_cm) ? ts.freqs_cm.filter((f) => f < 0) : null;
      box.append(kv([
        [`İleri engel (bant, ${uLab})`, fmt(conv(P.barrier_forward_kcal), dig)],
        [`Geri engel (bant, ${uLab})`, fmt(conv(P.barrier_reverse_kcal), dig)],
        [`Tepkime enerjisi (${uLab})`, fmt(conv(P.reaction_kcal), dig)],
        ['En büyük kuvvet', `${u.sci(P.fmax_eVA, 2)} eV/Å`],
        ['Ürün hizalama RMSD', `${fmt(P.product_rmsd_ang, 3)} Å`],
        ts ? ['İnceltilmiş geçiş durumu', ts.converged === false ? 'yakınsamadı' : 'yakınsadı'] : null,
      ]));
      box.append(h('div', { class: 'calc-actions wrap' },
        h('button', { type: 'button', class: 'btn ghost', text: 'Bandı oynat', onclick: async () => { const fr = await frames(P.trajectory); if (fr) env.setFrames(fr.map((a, k) => ({ atoms: a, label: `Görüntü ${k + 1}/${fr.length} · ΔE ${fmt(conv(P.rel_kcal[k]), dig)} ${uLab}` })), P.highest); } }),
        h('button', { type: 'button', class: 'btn ghost', text: 'Geçiş durumundan tepkime yolu (IRC)', title: 'Son geometriden aynı yöntemle IRC işi başlatır', onclick: () => env.onAction('startIRC', {}) }),
        h('button', { type: 'button', class: 'btn ghost', text: 'Enerji profili', onclick: () => env.onAction('diagram', {}) })));
      track({ x: P.s_ang, xLabel: 'Yol uzunluğu (Å)', base: 'bant', onPick: (i) => plot.pick(0, i) });
      if (imag && imag.length !== 1) box.append(h('p', { class: 'calc-msg warn', text: `İnceltilmiş yapıda ${imag.length} sanal frekans var; geçiş durumu için tam olarak bir olmalı.` }));
    }

    function renderMd() {
      const t = P.t_fs;
      const live = !P.done;
      box.append(h('div', { class: 'calc-sec-head' }, h('h4', { text: live ? `Dinamik sürüyor · ${fmt(t[t.length - 1], 0)} fs` : `Dinamik · ${fmt(P.time_fs, 0)} fs` }),
        h('span', { class: 'muted', text: P.done ? ({ none: 'NVE', berendsen: 'NVT (Berendsen)', csvr: 'NVT (stokastik ölçekleme)' })[P.thermostat] || '' : '' })));
      const e0 = P.Etot_Eh[0];
      const charts = [
        ['Sıcaklık (K)', [{ name: 'T', x: t, y: P.T_K }]],
        [`Enerji (${uLab}, ilk toplam enerjiye göre)`, [
          { name: 'Toplam', x: t, y: P.Etot_Eh.map((e) => u.fromEh(e - e0, unit)) },
          { name: 'Potansiyel', x: t, y: P.Epot_Eh.map((e) => u.fromEh(e - e0, unit)) },
          { name: 'Kinetik', x: t, y: P.Ekin_Eh.map((e) => u.fromEh(e, unit)) }]],
        ['RMSD (Å, başlangıca göre)', [{ name: 'RMSD', x: t, y: P.rmsd_ang }]],
      ];
      charts.forEach(([yl, series], n) => {
        const holder = plotBox('small');
        box.append(holder);
        const p = M3D.Plot.create(holder, { xLabel: 'Zaman (fs)', yLabel: yl, series, ariaLabel: yl,
          onPick: async (_s, i) => {
            const fr = P.done ? await frames(P.trajectory) : P.frames;
            if (fr && fr[i]) env.onFrame(fr[i], `t = ${fmt(t[i], 1)} fs · T ${fmt(P.T_K[i], 0)} K`);
          } });
        env.addPlot(p);
        if (n === 1) box.append(exportRow(() => p, 'dinamik-enerji'));
      });
      track({ x: t, xLabel: 'Zaman (fs)', base: 'dinamik', onPick: async (i) => { const fr = P.done ? await frames(P.trajectory) : P.frames; if (fr && fr[i]) env.onFrame(fr[i], `t = ${fmt(t[i], 1)} fs · T ${fmt(P.T_K[i], 0)} K`); },
        extra: [{ key: 'L', label: 'Toplam açısal momentum', unit: 'ħ', y: P.L_hbar || null }] });
      if (P.done) {
        box.append(kv([
          ['Ortalama sıcaklık (ikinci yarı)', `${fmt(P.mean_T, 1)} ± ${fmt(P.std_T, 1)} K`],
          ['Hedef sıcaklık', P.thermostat === 'none' ? '—' : `${fmt(P.target_T, 1)} K`],
          ['Toplam enerji kayması', `${u.sci(P.drift_Eh_ps, 2)} Eₕ/ps`],
          ['Adım · zaman adımı', `${P.steps.toLocaleString('tr-TR')} · ${fmt(P.timestep_fs, 2)} fs`],
          ...(P.mts > 1 ? [['Seçilen yöntemin kuvveti', `${fmt(P.mts * P.timestep_fs, 1)} fs'de bir (arada GFN2)`]] : []),
          ['Tohum', String(P.seed)],
        ]));
        box.append(h('div', { class: 'calc-actions wrap' },
          h('button', { type: 'button', class: 'btn ghost', text: 'Yörüngeyi oynat', onclick: async () => { const fr = await frames(P.trajectory); if (fr) env.setFrames(fr.map((a, k) => ({ atoms: a, label: `t = ${fmt(t[k], 1)} fs · T ${fmt(P.T_K[k], 0)} K` })), 0); } }),
          !env.readFile ? null : h('button', { type: 'button', class: 'btn primary', id: 'md-to-fel', text: 'Serbest enerji yüzeyinde aç', title: 'Kareleri ve örnekleme verisini serbest enerji ekranına aktarır', onclick: () => env.onAction('fel', { P }) })));
        if (BI()) BI().result(box, env, P, { kv, plotBox, fmt });
        mdAnalysis();
      }
    }

    /**
     * Dinamik çözümlemesi (js/traj.js): dengeye geliş, blok hatası, otokorelasyon, atom başına RMSF,
     * radyal dağılım ve ikili RMSD haritası. Kareler yalnız istenince okunur.
     */
    function mdAnalysis() {
      const G = M3D.Traj;
      if (!G) return;
      const t = P.t_fs;
      const card = h('details', { class: 'calc-card md-analysis', id: 'md-analysis', open: true },
        h('summary', { text: 'Dinamik çözümlemesi' }));
      const body = h('div', { class: 'calc-card-body' });
      card.append(body);
      box.append(card);
      const series = [
        { key: 'T', label: 'Sıcaklık (K)', y: P.T_K },
        { key: 'Epot', label: `Potansiyel enerji (${uLab})`, y: P.Epot_Eh.map((e) => u.fromEh(e - P.Epot_Eh[0], unit)) },
        { key: 'Etot', label: `Toplam enerji (${uLab})`, y: P.Etot_Eh.map((e) => u.fromEh(e - P.Etot_Eh[0], unit)) },
        { key: 'rmsd', label: 'RMSD (Å)', y: P.rmsd_ang },
      ].filter((s) => Array.isArray(s.y) && s.y.length === t.length);
      const st = env.st.md || (env.st.md = { key: series[0] && series[0].key, win: 20, el: '', el2: '' });
      const pick = h('select', { id: 'md-series', 'aria-label': 'Çözümlenen büyüklük', onchange: () => { st.key = pick.value; paint(); } }, series.map((s) => h('option', { value: s.key, text: s.label, selected: s.key === st.key })));
      const win = h('input', { type: 'number', id: 'md-window', class: 'calc-num', min: '2', max: '500', step: '1', value: String(st.win), 'aria-label': 'Kayan ortalama penceresi', onchange: () => { st.win = Math.max(2, Number(win.value) || 20); paint(); } });
      const out = h('div', { class: 'md-out' });
      body.append(h('div', { class: 'study-row' }, h('label', { for: 'md-series', text: 'Büyüklük' }), pick, h('label', { for: 'md-window', text: 'Kayan ortalama (kare)' }), win), out);
      const structBox = h('div', { class: 'md-struct' });
      body.append(structBox);

      function paint() {
        out.textContent = '';
        const s = series.find((x) => x.key === st.key) || series[0];
        if (!s) { out.append(h('p', { class: 'muted', text: 'Çözümlenecek dizi yok.' })); return; }
        const eq = G.equilibration(s.y);
        const all = G.stats(s.y);
        const after = G.stats(s.y, { from: eq.index });
        const ph = plotBox('small');
        out.append(ph);
        const mean = s.y.map(() => after.mean);
        env.addPlot(M3D.Plot.create(ph, {
          xLabel: 'Zaman (fs)', yLabel: s.label, ariaLabel: `${s.label} ve kayan ortalaması`,
          series: [
            { name: s.label, x: t, y: s.y, markers: false },
            { name: `Kayan ortalama (${st.win})`, x: t, y: G.runningMean(s.y, st.win), markers: false, width: 2 },
            { name: 'Denge ortalaması', x: t, y: mean, color: '#64748b', dash: [6, 4], markers: false, pickable: false },
          ],
        }));
        out.append(kv([
          ['Dengeye geliş', `${fmt(t[eq.index] || 0, 0)} fs (${eq.index}. kare)`],
          ['Dengedeki ortalama', `${fmt(after.mean, 3)} ± ${fmt(after.sem, 3)}`],
          ['Standart sapma', fmt(after.sd, 3)],
          ['Bağıntı süresi (kare)', fmt(after.tau, 1)],
          ['Etkin bağımsız örnek', fmt(after.nEff, 0)],
          ['Bütün yörüngenin ortalaması', fmt(all.mean, 3)],
        ]));
        const be = G.blockError(s.y.slice(eq.index));
        if (be.length > 2) {
          const bh = plotBox('small');
          out.append(h('h5', { text: 'Blok ortalama hatası' }), bh);
          env.addPlot(M3D.Plot.create(bh, {
            xLabel: 'Blok boyu (kare)', yLabel: 'standart hata', ariaLabel: 'Blok boyuna göre standart hata; plato gerçek hatadır',
            series: [{ name: 'Standart hata', x: be.map((q) => q.size), y: be.map((q) => q.sem) }],
          }));
          out.append(h('p', { class: 'calc-note muted', text: 'Eğri bir platoya oturduğunda okunan değer gerçek belirsizliktir; küçük bloklarda hata olduğundan küçük görünür.' }));
        }
        const ac = G.autocorr(s.y.slice(eq.index), Math.min(200, Math.floor((s.y.length - eq.index) / 2)));
        if (ac.c.length > 3) {
          const ah = plotBox('small');
          out.append(h('h5', { text: 'Otokorelasyon' }), ah);
          env.addPlot(M3D.Plot.create(ah, {
            xLabel: 'Gecikme (kare)', yLabel: 'otokorelasyon', ariaLabel: 'Dizinin kendisiyle gecikmeli bağıntısı',
            series: [{ name: 'C(k)', x: ac.lag, y: ac.c, markers: false }, { name: 'Sıfır', x: ac.lag, y: ac.lag.map(() => 0), color: '#64748b', dash: [6, 4], markers: false, pickable: false }],
          }));
        }
      }

      /** Yapıya dayanan çözümlemeler: kareler okunduktan sonra. */
      const run = async (what) => {
        const fr = await frames(P.trajectory);
        if (!fr || fr.length < 3) { structBox.append(h('p', { class: 'calc-msg warn', text: 'Yörünge dosyası okunamadı.' })); return; }
        const els = [...new Set(fr[0].map((a) => String(a[0])))];
        if (what === 'rmsf') {
          const v = G.rmsf(fr);
          const ph = plotBox('small');
          structBox.append(h('h5', { text: 'Atom başına dalgalanma (RMSF)' }), ph);
          env.addPlot(M3D.Plot.create(ph, {
            xLabel: 'Atom', yLabel: 'RMSF (Å)', integerX: true, ariaLabel: 'Her atomun ortalama yapı çevresindeki dalgalanması',
            series: [{ name: 'RMSF', x: v.map((_x, i) => i + 1), y: v, sticks: true }],
            tipY: (q, i) => `${fr[0][i][0]}${i + 1} · ${fmt(q, 3)} Å`,

          }));
          const top = v.map((q, i) => [q, i]).sort((a, b) => b[0] - a[0]).slice(0, 5);
          structBox.append(h('p', { class: 'calc-note muted', text: `En oynak atomlar: ${top.map(([q, i]) => `${fr[0][i][0]}${i + 1} (${fmt(q, 2)} Å)`).join(' · ')}` }));
        }
        if (what === 'rdf') {
          const a = structBox.querySelector('#md-rdf-a');
          const b = structBox.querySelector('#md-rdf-b');
          const cell = P.cell_ang && P.cell_ang.length === 3 ? P.cell_ang : null;
          const g = G.rdf(fr, { a: a ? a.value : els[0], b: b ? b.value : els[0], cell, rmax: 8, bins: 120 });
          const old = structBox.querySelector('.md-rdf-out');
          if (old) old.remove();
          const wrap = h('div', { class: 'md-rdf-out' });
          const ph = plotBox('small');
          wrap.append(ph);
          env.addPlot(M3D.Plot.create(ph, {
            xLabel: 'r (Å)', yLabel: 'g(r)', ariaLabel: 'Radyal dağılım işlevi',
            series: [{ name: 'g(r)', x: g.r, y: g.g, markers: false }, { name: 'Komşu sayısı', x: g.r, y: g.n, markers: false, color: '#0f766e' }],
          }));
          wrap.append(h('p', { class: 'calc-note muted', text: cell ? 'En yakın görüntü kuralıyla, birim hücre içinde.' : 'Sonlu küme: büyük r değerlerinde kenar etkisi vardır.' }));
          structBox.append(wrap);
        }
        if (what === 'rmsd') {
          const { n, idx, m } = G.rmsdMatrix(fr, { max: 120 });
          const old = structBox.querySelector('.md-map');
          if (old) old.remove();
          const cv = h('canvas', { class: 'md-map', width: String(Math.max(240, n * 4)), height: String(Math.max(240, n * 4)), role: 'img', 'aria-label': 'Kareler arası RMSD haritası' });
          const g2 = cv.getContext && cv.getContext('2d');
          const vmax = Math.max(...m.flat()) || 1;
          if (g2) {
            const c = Math.max(1, Math.floor(cv.width / n));
            for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
              g2.fillStyle = M3D.SurfacePlot ? M3D.SurfacePlot.sequential(m[i][j] / vmax) : '#2563eb';
              g2.fillRect(j * c, i * c, c, c);
            }
          }
          structBox.append(h('h5', { text: 'Kareler arası RMSD haritası' }), cv,
            h('p', { class: 'calc-note muted', text: `${n} kare (her ${Math.max(1, idx[1] - idx[0])} karede bir) · en büyük RMSD ${fmt(vmax, 2)} Å. Açık alanlar birbirine benzeyen kareler, koyu alanlar ayrılan bölümlerdir.` }));
        }
      };
      const elSel = (id, els) => h('select', { id, 'aria-label': id === 'md-rdf-a' ? 'Birinci element' : 'İkinci element' }, els.map((e) => h('option', { value: e, text: e })));
      const structTools = () => {
        const els = [...new Set(symbolsOf(env.rec) || [])];
        structBox.append(h('div', { class: 'study-row' },
          h('button', { type: 'button', class: 'btn ghost small', id: 'md-rmsf', text: 'Atom dalgalanması (RMSF)', onclick: () => run('rmsf') }),
          h('button', { type: 'button', class: 'btn ghost small', id: 'md-rmsd-map', text: 'RMSD haritası', onclick: () => run('rmsd') }),
          els.length ? h('span', { class: 'md-rdf-pick' }, elSel('md-rdf-a', els), elSel('md-rdf-b', els),
            h('button', { type: 'button', class: 'btn ghost small', id: 'md-rdf', text: 'g(r) hesapla', onclick: () => run('rdf') })) : null));
      };
      structTools();
      paint();
    }
  }

  /** 2B ısı haritası (tuval; tıklanınca o nokta). */
  function heatmap(P, show, env, uLab, conv, dig) {
    const { h } = env;
    const ax = P.axes;
    const n1 = ax[0].points;
    const n2 = ax[1].points;
    const wrap = h('div', { class: 'calc-heat' });
    const cv = h('canvas', { width: '560', height: '380', tabindex: '0', role: 'img', 'aria-label': 'İki boyutlu tarama enerji haritası' });
    const tip = h('p', { class: 'calc-note muted', 'aria-live': 'polite', text: 'Bir hücreye tıklayın: o noktanın geometrisi gösterilir.' });
    wrap.append(cv, tip);
    const vals = P.rel_kcal.flat().filter((v) => v != null);
    const vmax = Math.max(...vals) || 1;
    const pad = { l: 70, r: 70, t: 10, b: 46 };
    const color = (f) => M3D.SurfacePlot.sequential(f);
    function paint() {
      const g = cv.getContext && cv.getContext('2d');
      if (!g) return;
      const W = cv.width;
      const H = cv.height;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, W, H);
      const cw = (W - pad.l - pad.r) / n2;
      const ch = (H - pad.t - pad.b) / n1;
      for (let i = 0; i < n1; i++) for (let j = 0; j < n2; j++) {
        const v = P.rel_kcal[i][j];
        g.fillStyle = v == null ? '#e5e7eb' : color(v / vmax);
        g.fillRect(pad.l + j * cw, pad.t + (n1 - 1 - i) * ch, Math.ceil(cw), Math.ceil(ch));
      }
      if (env.st.sel) {
        const [i, j] = env.st.sel;
        g.strokeStyle = '#111827';
        g.lineWidth = 2;
        g.strokeRect(pad.l + j * cw + 1, pad.t + (n1 - 1 - i) * ch + 1, cw - 2, ch - 2);
      }
      g.fillStyle = '#374151';
      g.font = '12px sans-serif';
      g.textAlign = 'center';
      g.fillText(`${KIND_LABEL[ax[1].type]} ${ax[1].atoms.map((x) => x + 1).join('–')} (${UNIT[ax[1].type]})`, pad.l + (W - pad.l - pad.r) / 2, H - 8);
      g.fillText(`${U().fmt(ax[1].values[0], 1)}`, pad.l, H - 28);
      g.fillText(`${U().fmt(ax[1].values[n2 - 1], 1)}`, W - pad.r, H - 28);
      g.save();
      g.translate(16, pad.t + (H - pad.t - pad.b) / 2);
      g.rotate(-Math.PI / 2);
      g.fillText(`${KIND_LABEL[ax[0].type]} ${ax[0].atoms.map((x) => x + 1).join('–')} (${UNIT[ax[0].type]})`, 0, 0);
      g.restore();
      g.textAlign = 'right';
      g.fillText(`${U().fmt(ax[0].values[0], 1)}`, pad.l - 6, H - pad.b);
      g.fillText(`${U().fmt(ax[0].values[n1 - 1], 1)}`, pad.l - 6, pad.t + 12);
      // renk çubuğu
      const bx = W - pad.r + 16;
      for (let y = 0; y < H - pad.t - pad.b; y++) { g.fillStyle = color(1 - y / (H - pad.t - pad.b)); g.fillRect(bx, pad.t + y, 14, 1); }
      g.textAlign = 'left';
      g.fillStyle = '#374151';
      g.fillText(U().fmt(conv(vmax), dig), bx + 18, pad.t + 10);
      g.fillText('0', bx + 18, H - pad.b);
      g.fillText(uLab, bx, H - pad.b + 16);
    }
    function cellAt(ev) {
      const r = cv.getBoundingClientRect();
      const x = (ev.clientX - r.left) * (cv.width / r.width);
      const y = (ev.clientY - r.top) * (cv.height / r.height);
      const j = Math.floor((x - pad.l) / ((cv.width - pad.l - pad.r) / n2));
      const i = n1 - 1 - Math.floor((y - pad.t) / ((cv.height - pad.t - pad.b) / n1));
      return i >= 0 && i < n1 && j >= 0 && j < n2 ? [i, j] : null;
    }
    cv.addEventListener('click', (ev) => {
      const c = cellAt(ev);
      if (!c) return;
      env.st.sel = c;
      paint();
      tip.textContent = `${U().fmt(ax[0].values[c[0]], 2)} ${UNIT[ax[0].type]} · ${U().fmt(ax[1].values[c[1]], 2)} ${UNIT[ax[1].type]} · ΔE ${U().fmt(conv(P.rel_kcal[c[0]][c[1]]), dig)} ${uLab}`;
      show(c[0], c[1]);
    });
    cv.addEventListener('keydown', (ev) => {
      const s = env.st.sel || [P.min[0], P.min[1]];
      const d = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[ev.key];
      if (!d) return;
      ev.preventDefault();
      const c = [Math.max(0, Math.min(n1 - 1, s[0] + d[0])), Math.max(0, Math.min(n2 - 1, s[1] + d[1]))];
      env.st.sel = c;
      paint();
      show(c[0], c[1]);
    });
    paint();
    wrap.append(h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Haritayı kaydet:' }),
      h('button', { type: 'button', class: 'btn ghost small', text: 'PNG', onclick: () => env.saveOutput && env.saveOutput(cv.toDataURL('image/png'), 'tarama-harita.png', 'dataurl') }),
      h('button', { type: 'button', class: 'btn ghost small', text: 'CSV', onclick: () => {
        const rows = [['', ...ax[1].values.map((v) => v.toFixed(4))].join(',')];
        P.rel_kcal.forEach((r, i) => rows.push([ax[0].values[i].toFixed(4), ...r.map((v) => (v == null ? '' : v.toFixed(6)))].join(',')));
        if (env.saveOutput) env.saveOutput(`${rows.join('\n')}\n`, 'tarama-harita.csv', 'text');
      } })));
    return wrap;
  }

  M3D.CalcPaths = {
    KINDS, KIND_LABEL, UNIT, SCAN_MAX, PATH_JOBS, PATH_LABEL, SETUP_KEYS, STRUCTURE_KEYS,
    defaults, parseAtoms, atomsText, measure, stepOptions, validate, cost, extractPath, rotorFromScan, diagramSVG, kabschRmsd,
    buildSetup, renderPath,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcPaths;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
