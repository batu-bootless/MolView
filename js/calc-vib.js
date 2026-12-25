/*
 * Hesap sonuçları: Titreşimler ve Termokimya sekmeleri, tepkime termokimyası.
 *
 * Saf veri işlevleri (extract*, modeRows, sticksFor, displacedAtoms, vibFrames, recompute, reaction…) DOM
 * kullanmaz; birim testleri doğrudan sınar. Termokimyanın yeniden hesabı js/thermo.js ile yapılır (sürücüdeki
 * props/thermo.py ile aynı formüller; tests/unit/thermo.test.js iki uygulamayı eşitler). İzotop değişince
 * frekanslar hesap klasöründeki hessian.npy'den yeniden çözülür, IR yoğunlukları apt.npy, VCD aat.npy ile.
 *
 * Sekme çizicileri (renderVib, renderThermo) calc-results.js'nin panelinde çağrılır; 3B animasyon ve dosya
 * kaydetme gibi işler env üzerinden (calc-ui.js) yapılır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const TH = () => M3D.Thermo || (typeof require === 'function' ? require('./thermo.js') : null);
  const SP = () => M3D.Spectrum || (typeof require === 'function' ? require('./spectrum.js') : null);
  const U = () => M3D.QMUnits;

  const KCAL = 627.5094740631;
  const KJ = KCAL * 4.184;
  const HARTREE_J = 4.3597447222071e-18;
  const AVOGADRO = 6.02214076e23;
  const R_GAS = 8.314462618; // J/(mol K)
  const IMAG_CUT = 0; // cm⁻¹: altı sanal
  const LOW_MODE = 100; // cm⁻¹: yarı-RRHO'nun etkilediği bölge (bilgi notu)

  /* ---------- Saf veri işlevleri ---------- */

  /** Son başarılı frekans adımı (bileşik enerji, anharmonik ve vibronik adımlar da frekans ve termokimya taşır). */
  function freqStep(result) {
    const steps = (result && result.steps) || [];
    for (let i = steps.length - 1; i >= 0; i--) {
      const s = steps[i];
      if (s && ['freq', 'composite', 'vpt2', 'vibronic'].includes(s.type) && s.ok !== false && Array.isArray(s.freqs_cm)) return s;
    }
    return null;
  }

  /** Mod listesi (N×3 dizileri) düz ya da iç içe biçimden. */
  function normModes(modes, n) {
    if (!Array.isArray(modes)) return null;
    return modes.map((m) => {
      if (Array.isArray(m[0])) return m.map((r) => [Number(r[0]), Number(r[1]), Number(r[2])]);
      const out = [];
      for (let a = 0; a < n; a++) out.push([Number(m[3 * a]), Number(m[3 * a + 1]), Number(m[3 * a + 2])]);
      return out;
    });
  }

  /** Frekans sonucu: çizim ve yeniden hesap için gereken her şey. */
  /** İçe aktarılan ara dosyadaki Kartezyen kuvvet sabitleri (alt üçgen, Eₕ/bohr²); boyut tutmazsa null. */
  function hessLower(st, n) {
    const v = st && st.hessian_lower;
    const dim = 3 * n;
    return Array.isArray(v) && n > 0 && v.length === (dim * (dim + 1)) / 2 && v.every(Number.isFinite) ? v : null;
  }
  function lowerToSquare(v, dim) {
    const data = new Float64Array(dim * dim);
    let k = 0;
    for (let i = 0; i < dim; i++) for (let j = 0; j <= i; j++) { data[i * dim + j] = v[k]; data[j * dim + i] = v[k]; k++; }
    return { shape: [dim, dim], data };
  }

  /* Raman optik etkinliği: I(sağ) − I(sol), 10⁻⁴ Å⁴/amu. inv = [αG', β(G')², β(A)²]; ortak çarpanlar Raman aktivitesiyle aynı. */
  const HC_NM_EH = 45.56335252767; // λ (nm) = 45.5634 / ω (Eh)
  const ROA_GEOM = { back: 'Geri saçılma (180°)', forward: 'İleri saçılma (0°)', right: 'Dik saçılma (90°, depolarize)' };
  function roaOf(inv, geom = 'back') {
    if (!inv) return null;
    const [ag, bg, ba] = inv.map(Number);
    return geom === 'forward' ? 4 * (45 * ag + bg - ba) : geom === 'right' ? 12 * bg - 4 * ba : 24 * bg + 8 * ba;
  }

  function extractFreq(rec) {
    const st = freqStep(rec && rec.result);
    if (!st) return null;
    const atoms = Array.isArray(st.atoms) && st.atoms.length ? st.atoms.map((a) => [a[0], +a[1], +a[2], +a[3]]) : null;
    if (!atoms) return null;
    const n = atoms.length;
    const names = new Set([...((rec && rec.files) || []), ...((st.files || []).map((f) => (typeof f === 'string' ? f : f.name)))]);
    const th = st.thermo || null;
    return {
      step: st,
      atoms,
      symbols: atoms.map((a) => a[0]),
      n,
      freqs: st.freqs_cm.map(Number),
      ir: Array.isArray(st.ir_kmmol) ? st.ir_kmmol.map((v) => (v == null ? null : Number(v))) : null,
      raman: Array.isArray(st.raman_activity) ? st.raman_activity.map((v) => (v == null ? null : Number(v))) : null,
      depol: Array.isArray(st.raman_depol) ? st.raman_depol.map((v) => (v == null ? null : Number(v))) : null,
      vcd: Array.isArray(st.vcd_rot) ? st.vcd_rot.map((v) => (v == null ? null : Number(v))) : null,
      roaInv: Array.isArray(st.roa_invariants) ? st.roa_invariants : null,
      roa: Array.isArray(st.roa_invariants) ? st.roa_invariants.map((v) => roaOf(v)) : null,
      ramanNm: Number(st.raman_nm) > 0 ? Number(st.raman_nm) : null,
      redMass: Array.isArray(st.reduced_mass_amu) ? st.reduced_mass_amu.map(Number) : null,
      forceConst: Array.isArray(st.force_const_mdyn) ? st.force_const_mdyn.map(Number) : null,
      modes: normModes(st.modes, n),
      masses: Array.isArray(st.masses_amu) ? st.masses_amu.map(Number) : null,
      isotopes: st.isotopes && typeof st.isotopes === 'object' ? Object.fromEntries(Object.entries(st.isotopes).map(([k, v]) => [Number(k), Number(v)])) : {},
      thermo: th,
      options: st.thermo_options || {},
      mult: Number(st.mult || (rec && rec.job && rec.job.molecule && rec.job.molecule.mult) || 1),
      imaginary: Number.isFinite(st.imaginary) ? st.imaginary : st.freqs_cm.filter((f) => f < IMAG_CUT).length,
      rotor: st.rotor || (th && th.rotor) || '',
      hessian: st.hessian || '',
      hessianNote: st.hessian_note || '',
      pointGroup: th && th.point_group ? th.point_group : st.point_group || '',
      symAuto: th && Number.isFinite(th.sym_number_auto) ? th.sym_number_auto : null,
      solvent: st.solvent || null,
      solvation: st.solvation || null,
      label: st.method_label || '',
      level: st.level || null,
      energy: st.energy || {},
      has: { modes: names.has('modes.json'), hessian: names.has('hessian.npy') || hessLower(st, n) != null, apt: names.has('apt.npy'), aat: names.has('aat.npy'), scatter: names.has('scatter.npy') },
      hessianLower: names.has('hessian.npy') ? null : hessLower(st, n),
    };
  }

  /* Simetri: nokta grubu ve mod etiketleri (dosyada yazılıysa o, yoksa geometri ve modlardan) */
  const SYMC = new WeakMap();
  const SYM = () => M3D.Symmetry || (typeof require === 'function' ? require('./symmetry.js') : null);
  const prettyIrrep = (x) => {
    const t = String(x || '').trim();
    return t ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : '';
  };
  function symOf(fd) {
    if (!fd || !fd.step) return null;
    if (SYMC.has(fd.step)) return SYMC.get(fd.step);
    let out = { group: '', labels: null };
    try {
      const fileSyms = Array.isArray(fd.step.mode_symmetry) && fd.step.mode_symmetry.length === fd.freqs.length ? fd.step.mode_symmetry.map(prettyIrrep) : null;
      const S = SYM();
      if (S && fd.n <= 150) {
        const info = S.detect(fd.atoms);
        out.group = info.group;
        if (fileSyms) out.labels = fileSyms;
        else if (fd.modes && fd.n <= 80) out.labels = S.modeLabels(fd.atoms, fd.modes, fd.freqs, { info });
      } else if (fileSyms) out.labels = fileSyms;
    } catch { out = { group: '', labels: null }; }
    if (out.labels && !out.labels.some(Boolean)) out.labels = null;
    SYMC.set(fd.step, out);
    return out;
  }

  /** Mod tablosu satırları. */
  function modeRows(fd, scale = 1) {
    if (!fd) return [];
    return fd.freqs.map((f, i) => ({
      i,
      no: i + 1,
      freq: f,
      scaled: f * scale,
      ir: fd.ir ? fd.ir[i] : null,
      raman: fd.raman ? fd.raman[i] : null,
      depol: fd.depol ? fd.depol[i] : null,
      vcd: fd.vcd ? fd.vcd[i] : null,
      roa: fd.roa ? fd.roa[i] : null,
      mu: fd.redMass ? fd.redMass[i] : null,
      k: fd.forceConst ? fd.forceConst[i] : null,
      sym: (symOf(fd) && symOf(fd).labels && symOf(fd).labels[i]) || '',
      imag: f < IMAG_CUT,
    }));
  }

  /**
   * Spektrum çizgileri [{x, y, i}] (sanal modlar dışarıda).
   * kind: 'ir' (km/mol ya da ε alanı), 'raman' (aktivite Å⁴/amu ya da kesit cm²/sr),
   * 'vcd' (işaretli Δε alanı; mirror: ayna eşi)
   */
  function sticksFor(fd, kind, { scale = 1, ramanMode = 'activity', laserNm = 532, T = 298.15, irMode = 'kmmol', mirror = false, roaGeom = 'back' } = {}) {
    if (!fd) return [];
    const src = kind === 'raman' ? fd.raman : kind === 'vcd' ? fd.vcd : kind === 'roa' ? fd.roa : fd.ir;
    if (!src) return [];
    const out = [];
    fd.freqs.forEach((f, i) => {
      const v = kind === 'roa' && fd.roaInv ? roaOf(fd.roaInv[i], roaGeom) : src[i];
      if (!(f > 0) || v == null || !Number.isFinite(v)) return;
      const x = f * scale;
      let y = v;
      if (kind === 'raman' && ramanMode === 'cross') y = SP().ramanCrossSection(x, v, { laserNm, T });
      if (kind === 'ir' && irMode === 'eps') y = SP().irEpsilon(v);
      if (kind === 'vcd') y = SP().vcdEpsilon(x, mirror ? -v : v);
      if (kind === 'roa' && mirror) y = -v;
      out.push({ x, y, i });
    });
    return out;
  }

  /** Modun en büyük atom yer değiştirmesi 1 olacak biçimde ölçeklenmiş hali. */
  function unitMode(mode) {
    let mx = 0;
    for (const d of mode) mx = Math.max(mx, Math.hypot(d[0], d[1], d[2]));
    return mx > 0 ? mode.map((d) => [d[0] / mx, d[1] / mx, d[2] / mx]) : mode.map(() => [0, 0, 0]);
  }

  /** Geometri mod boyunca itilir: en çok yer değiştiren atom step Å kadar (işaret yönü belirler). */
  function displacedAtoms(atoms, mode, step = 0.1) {
    const u = unitMode(mode);
    return atoms.map((a, k) => [a[0], +(a[1] + step * u[k][0]).toFixed(6), +(a[2] + step * u[k][1]).toFixed(6), +(a[3] + step * u[k][2]).toFixed(6)]);
  }

  /** Animasyon kareleri: x(t) = x₀ + A·sin(2πt)·d (en büyük yer değiştirme A Å). */
  function vibFrames(atoms, mode, { amplitude = 0.25, frames = 20 } = {}) {
    const u = unitMode(mode);
    const out = [];
    for (let f = 0; f < frames; f++) {
      const s = amplitude * Math.sin((2 * Math.PI * f) / frames);
      out.push(atoms.map((a, k) => [a[0], a[1] + s * u[k][0], a[2] + s * u[k][1], a[3] + s * u[k][2]]));
    }
    return out;
  }

  /**
   * Mod boyunca dipol türevi ∂μ/∂Q (yönü ve göreli büyüklüğü). mode: atom başına yer değiştirme, apt[A,x,y] = ∂μ_y/∂R_Ax (e).
   * IR'de etkin olmayan modda null.
   */
  function dipoleDerivative(mode, apt) {
    const p = (apt && apt.data) || apt;
    if (!p || p.length !== 9 * mode.length) return null;
    const out = [0, 0, 0];
    let len = 0;
    mode.forEach((d, A) => { for (let x = 0; x < 3; x++) { len += d[x] * d[x]; for (let t = 0; t < 3; t++) out[t] += d[x] * p[9 * A + 3 * x + t]; } });
    const s = Math.hypot(...out);
    return s > 5e-3 * Math.sqrt(len) ? out : null;
  }

  /** Mod tablosu CSV (ondalık nokta). */
  function modesCSV(fd, scale = 1) {
    const head = ['mod', 'simetri', 'frekans_cm-1', 'olcekli_cm-1', 'IR_km/mol', 'Raman_A4/amu', 'depolarizasyon', 'VCD_R_1e-44_esu2cm2', 'ROA_180_1e-4_A4/amu', 'indirgenmis_kutle_amu', 'kuvvet_sabiti_mdyn/A'];
    const rows = [head.join(',')];
    for (const r of modeRows(fd, scale)) {
      rows.push([r.no, r.sym, r.freq, +r.scaled.toFixed(4), r.ir ?? '', r.raman ?? '', r.depol ?? '', r.vcd ?? '', r.roa ?? '', r.mu ?? '', r.k ?? ''].join(','));
    }
    return `${rows.join('\n')}\n`;
  }

  /** Seçili modun animasyon kareleri (çok kareli xyz). */
  function modeXYZ(fd, i, { amplitude = 0.25, frames = 20 } = {}) {
    if (!fd || !fd.modes || !fd.modes[i]) return '';
    const fr = vibFrames(fd.atoms, fd.modes[i], { amplitude, frames });
    return fr.map((atoms, k) => {
      const lines = [String(atoms.length), `mod ${i + 1} ${fd.freqs[i].toFixed(2)} cm-1 kare ${k + 1}/${fr.length}`];
      for (const a of atoms) lines.push(`${a[0].padEnd(2)} ${a[1].toFixed(6).padStart(12)} ${a[2].toFixed(6).padStart(12)} ${a[3].toFixed(6).padStart(12)}`);
      return lines.join('\n');
    }).join('\n') + '\n';
  }

  /** Sürücünün kullandığı termokimya ayarları (sekmenin başlangıç değerleri). */
  /** Hesap simetri sayısı vermemişse (ör. içe aktarılan sonuç) geometriden bulunan nokta grubunun σ'sı */
  function autoSigma(fd) {
    const g = symOf(fd);
    const TH = M3D.Thermo || (typeof require === 'function' ? require('./thermo.js') : null);
    return g && g.group && TH ? TH.symmetryNumber(g.group) : null;
  }

  function defaultSettings(fd) {
    const o = fd.options || {};
    const th = fd.thermo || {};
    return {
      temperature: Number(o.temperature ?? th.T ?? 298.15),
      pressure: Number(o.pressure_atm ?? th.P_atm ?? 1),
      symNumber: Number(th.sym_number ?? fd.symAuto ?? autoSigma(fd) ?? 1),
      qrrho: !!(o.qrrho ?? th.qrrho),
      qrrhoEnthalpy: !!(o.qrrho_enthalpy ?? th.qrrho_enthalpy),
      freq0: Number(o.freq0 ?? th.freq0 ?? 100),
      bav: Number(o.bav ?? th.bav ?? 1e-44),
      freqScale: Number(o.freq_scale ?? th.freq_scale ?? 1),
      zpeScale: Number(o.zpe_scale ?? th.zpe_scale ?? o.freq_scale ?? 1),
      isotopes: { ...(fd.isotopes || {}) },
      std1M: false,
    };
  }

  const sameIso = (a, b) => {
    const ka = Object.keys(a || {}).filter((k) => a[k] != null);
    const kb = Object.keys(b || {}).filter((k) => b[k] != null);
    return ka.length === kb.length && ka.every((k) => Number(a[k]) === Number((b || {})[k]));
  };

  /** 1 atm (ideal gaz) → 1 mol/L standart durum düzeltmesi (Eh): RT·ln(c°RT/P°). */
  function std1MCorrection(T) {
    const rt = R_GAS * T; // J/mol
    const corr = rt * Math.log((1000 * R_GAS * T) / 101325); // J/mol
    return corr / (HARTREE_J * AVOGADRO);
  }

  /**
   * Termokimyanın yeniden hesabı. bin: {hessian:{shape,data}, apt:{shape,data}|null, aat:{shape,data}|null} (izotop değişince gerekli).
   * @returns {{freqs, ir, modes, masses, thermo, recomputedModes:boolean, std1M:number}}
   */
  function recompute(fd, s, bin = null) {
    const T = TH();
    const isoChanged = !sameIso(s.isotopes, fd.isotopes);
    let freqs = fd.freqs;
    let ir = fd.ir;
    let vcd = fd.vcd;
    let sc = { act: fd.raman, depol: fd.depol, roa: fd.roaInv };
    let modes = fd.modes;
    let masses = fd.masses || T.massesFor(fd.symbols, fd.isotopes);
    let redMass = fd.redMass;
    let forceConst = fd.forceConst;
    let redone = false;
    if (isoChanged) {
      if (!bin || !bin.hessian) throw new Error('İzotop değişikliği için Hessian dosyası gerekli');
      masses = T.massesFor(fd.symbols, s.isotopes);
      const hm = T.harmonic(fd.atoms.map((a) => [a[1], a[2], a[3]]), bin.hessian, masses);
      freqs = Array.from(hm.freqs);
      ir = bin.apt ? Array.from(T.irIntensities(hm.normMode, bin.apt)) : null;
      vcd = bin.apt && bin.aat ? Array.from(T.rotationalStrengths(hm.normMode, bin.apt, bin.aat)) : null;
      sc = bin.scatter ? T.scattering(hm.normMode, bin.scatter, fd.ramanNm ? HC_NM_EH / fd.ramanNm : 0) : { act: null, depol: null, roa: null };
      modes = hm.modes.map((m) => { const out = []; for (let a = 0; a < fd.n; a++) out.push([m[3 * a], m[3 * a + 1], m[3 * a + 2]]); return out; });
      redMass = Array.from(hm.reducedMass);
      forceConst = Array.from(hm.forceConst);
      redone = true;
    }
    const e0 = fd.thermo && Number.isFinite(fd.thermo.E0) ? fd.thermo.E0 : (fd.energy.total_Eh ?? 0);
    const th = T.thermo(e0, freqs, masses, fd.atoms.map((a) => [a[1], a[2], a[3]]), {
      temperature: s.temperature, pressure_atm: s.pressure, sym_number: s.symNumber, mult: fd.mult,
      qrrho: s.qrrho, qrrho_enthalpy: s.qrrhoEnthalpy, freq0: s.freq0, bav: s.bav,
      freq_scale: s.freqScale, zpe_scale: s.zpeScale,
    });
    const c1m = s.std1M ? std1MCorrection(s.temperature) : 0;
    return { freqs, ir, vcd, raman: sc.act, depol: sc.depol, roaInv: sc.roa, roa: sc.roa ? sc.roa.map((v) => roaOf(v)) : null, modes, masses, redMass, forceConst, thermo: th, recomputedModes: redone, std1M: c1m };
  }

  const ROW_LABELS = [
    ['E0', 'Elektronik enerji (E₀)'],
    ['ZPE', 'Sıfır nokta titreşim enerjisi (ZPE)'],
    ['E_0K', 'E₀ + ZPE'],
    ['U', 'İç enerji (U)'],
    ['H', 'Entalpi (H)'],
    ['G', 'Gibbs serbest enerjisi (G)'],
  ];

  /** Toplam satırları: mutlak değer (Eh) ve E₀'a göre düzeltme. */
  function thermoRows(th, c1m = 0) {
    const e0 = th.E0;
    return ROW_LABELS.map(([k, label]) => {
      if (k === 'ZPE') return { key: k, label, abs: null, corr: th.ZPE };
      const v = k === 'E0' ? e0 : th[k] + (k === 'G' ? c1m : 0);
      return { key: k, label, abs: v, corr: k === 'E0' ? 0 : v - e0 };
    });
  }

  /** Katkı satırları (elektronik, öteleme, dönme, titreşim, toplam): U, Cv, S (Eh ve Eh/K). */
  function partRows(th) {
    const P = th.parts || {};
    const order = [['elec', 'Elektronik'], ['trans', 'Öteleme'], ['rot', 'Dönme'], ['vib', 'Titreşim']];
    const rows = order.filter(([k]) => P[k]).map(([k, label]) => ({ key: k, label, U: P[k].E, Cv: P[k].Cv, S: P[k].S }));
    rows.push({ key: 'total', label: 'Toplam', U: th.U - th.E0, Cv: th.Cv, S: th.S });
    return rows;
  }

  /** Eh → seçili enerji birimi (mol başına). */
  function eConv(v, unit) {
    if (unit === 'kJ/mol') return v * KJ;
    if (unit === 'Eh') return v;
    return v * KCAL;
  }
  /** Eh/K → cal/(mol·K) ya da J/(mol·K). */
  function sConv(v, unit) {
    const j = v * HARTREE_J * AVOGADRO;
    return unit === 'kJ/mol' ? j : j / 4.184;
  }

  /** Termokimya tablosu CSV. */
  function thermoCSV(th, settings, c1m = 0) {
    const lines = ['"büyüklük","Eh","kcal/mol (E0 göre)"'];
    for (const r of thermoRows(th, c1m)) lines.push(`"${r.label}",${r.abs == null ? '' : r.abs},${r.corr == null ? '' : (r.corr * KCAL).toFixed(6)}`);
    lines.push('');
    lines.push('"katkı","U (kcal/mol)","Cv (cal/mol K)","S (cal/mol K)"');
    for (const r of partRows(th)) lines.push(`"${r.label}",${(r.U * KCAL).toFixed(6)},${sConv(r.Cv, 'kcal/mol').toFixed(6)},${sConv(r.S, 'kcal/mol').toFixed(6)}`);
    lines.push('');
    lines.push(`"T (K)",${settings.temperature}`);
    lines.push(`"P (atm)",${settings.pressure}`);
    lines.push(`"simetri sayısı",${settings.symNumber}`);
    lines.push(`"frekans ölçeği",${settings.freqScale}`);
    lines.push(`"ZPE ölçeği",${settings.zpeScale}`);
    lines.push(`"yarı-RRHO",${settings.qrrho ? `"açık (eşik ${settings.freq0} cm-1${settings.qrrhoEnthalpy ? ', entalpide de' : ''})"` : '"kapalı"'}`);
    if (c1m) lines.push(`"1 M standart durum düzeltmesi (Eh)",${c1m}`);
    return `${lines.join('\n')}\n`;
  }

  /* ---------- Tepkime termokimyası ---------- */

  /** Kapalı formülden element sayıları. */
  function countsOf(symbols) {
    const c = {};
    for (const s of symbols) c[s] = (c[s] || 0) + 1;
    return c;
  }

  /** Bitmiş bir hesaptan tepkime türü: enerji, varsa termokimya. */
  function speciesOf(rec) {
    if (!rec || !rec.state || !rec.result) return null;
    const steps = rec.result.steps || [];
    const last = steps.filter((s) => s && s.ok !== false).pop();
    if (!last) return null;
    const fs = freqStep(rec.result);
    const atoms = (fs && fs.atoms) || last.atoms || (rec.job && rec.job.molecule && rec.job.molecule.atoms) || [];
    const e = last.energy || {};
    const th = fs && fs.thermo ? fs.thermo : null;
    const E0 = th ? th.E0 : Number.isFinite(e.total_Eh) ? e.total_Eh : null;
    if (E0 == null) return null;
    return {
      id: rec.state.id,
      title: rec.state.title || rec.state.formula || rec.state.id,
      formula: rec.state.formula || '',
      counts: countsOf(atoms.map((a) => a[0])),
      charge: Number((rec.job && rec.job.molecule && rec.job.molecule.charge) || 0),
      label: last.method_label || rec.state.label || '',
      solvent: (fs || last).solvent ? `${(fs || last).solvent.label || (fs || last).solvent.model}:${(fs || last).solvent.name || (fs || last).solvent.eps || ''}` : '',
      hof: Number.isFinite(e.hof_kcal) ? e.hof_kcal : null,
      E0,
      thermo: th ? { ZPE: th.ZPE, E_0K: th.E_0K, H: th.H, G: th.G, T: th.T, P: th.P_atm, imag: fs.imaginary || 0 } : null,
    };
  }

  /**
   * Tepkime enerjileri. side: [{sp, coef}] (coef > 0). Δ = Σ ürün − Σ girdi.
   * @returns {{dE, dE0K, dH, dG, dHof, balance:{ok, diff, charge}, warnings:string[]}} (enerjiler Eh; ΔHf kcal/mol)
   */
  function reaction(reactants, products, { std1M = false } = {}) {
    const all = [...reactants.map((r) => ({ ...r, s: -1 })), ...products.map((r) => ({ ...r, s: 1 }))].filter((r) => r.sp && r.coef > 0);
    const warnings = [];
    const diff = {};
    let charge = 0;
    for (const r of all) {
      for (const [el, n] of Object.entries(r.sp.counts)) diff[el] = (diff[el] || 0) + r.s * r.coef * n;
      charge += r.s * r.coef * r.sp.charge;
    }
    for (const k of Object.keys(diff)) if (Math.abs(diff[k]) < 1e-9) delete diff[k];
    const ok = !Object.keys(diff).length && Math.abs(charge) < 1e-9;
    const sum = (f) => {
      let t = 0;
      for (const r of all) {
        const v = f(r.sp);
        if (v == null) return null;
        t += r.s * r.coef * v;
      }
      return t;
    };
    const labels = new Set(all.map((r) => r.sp.label));
    if (labels.size > 1) warnings.push('Hesaplar farklı yöntemlerle yapılmış; enerjiler karşılaştırılamaz');
    const solv = new Set(all.map((r) => r.sp.solvent));
    if (solv.size > 1) warnings.push('Hesapların çözücü ortamları farklı');
    const withTh = all.filter((r) => r.sp.thermo);
    if (withTh.length && withTh.length < all.length) warnings.push('Bazı hesaplarda frekans yok; ΔH ve ΔG yalnız hepsinde termokimya varken verilir');
    const Ts = new Set(withTh.map((r) => r.sp.thermo.T));
    if (Ts.size > 1) warnings.push('Termokimya farklı sıcaklıklarda hesaplanmış');
    if (withTh.some((r) => r.sp.thermo.imag > 0)) warnings.push('Sanal frekanslı yapı var; ΔG bir geçiş durumu ya da düzeltilmemiş yapı içerir');
    const nddo = all.some((r) => r.sp.hof != null);
    const both = all.length && withTh.length === all.length;
    const dHof = all.every((r) => r.sp.hof != null) ? sum((sp) => sp.hof) : null;
    if (nddo && dHof != null) warnings.push('Yarı-ampirik yöntemde ΔH için oluşum ısıları farkı (298 K) kullanılır');
    // 1 M düzeltmesi: tür sayısı değişimi Δn·RT ln(24,46)
    let dG = both ? sum((sp) => sp.thermo.G) : null;
    if (dG != null && std1M) {
      const dn = all.reduce((t, r) => t + r.s * r.coef, 0);
      dG += dn * std1MCorrection([...Ts][0] || 298.15);
    }
    return {
      dE: sum((sp) => sp.E0),
      dE0K: both ? sum((sp) => sp.thermo.E_0K) : null,
      dH: both ? sum((sp) => sp.thermo.H) : null,
      dG,
      dHof,
      T: Ts.size === 1 ? [...Ts][0] : null,
      balance: { ok, diff, charge },
      warnings,
    };
  }

  /* ---------- Sekme çizicileri (DOM) ---------- */
  /*
   * env: {h, rec, fd, st (sekme durumu, hesap başına saklanır), qm, vib (3B denetimi), saveOutput, onAction,
   *       rerender(), unit}
   */
  const fmt = (v, d) => U().fmt(v, d);

  function scaleHint(fd) {
    const D = M3D.CalcData;
    const lv = fd.level;
    if (!D || !lv || !D.freqScaleFor) return null;
    return D.freqScaleFor({ method: lv.method, basis: lv.basis, xc: lv.xc });
  }

  function vibState(env) {
    const st = env.st;
    if (!st.vib) {
      const hint = scaleHint(env.fd);
      st.vib = {
        mode: null, scale: env.fd.options.freq_scale && env.fd.options.freq_scale !== 1 ? env.fd.options.freq_scale : 1,
        hint, amplitude: 0.25, speed: 1, arrows: true, playing: false,
        kind: env.fd.ir ? 'ir' : env.fd.raman ? 'raman' : 'ir', shape: 'lorentz', fwhm: 10,
        irMode: 'kmmol', ramanMode: 'activity', laserNm: env.fd.ramanNm || 532, roaGeom: 'back', mirror: false, exp: null, zoom: null,
      };
    }
    return st.vib;
  }

  /**
   * Spektrum serileri (genişletilmiş zarf + çizgiler + isteğe bağlı deneysel).
   * o: {kind, scale, shape, fwhm, irMode, ramanMode, laserNm, T, mirror, exp}. match: deneyselle benzerlik (VCD, −1…1)
   */
  function spectrumSeries(fd, o) {
    const sticks = sticksFor(fd, o.kind, { scale: o.scale || 1, ramanMode: o.ramanMode, laserNm: o.laserNm, T: o.T || 298.15, irMode: o.irMode, mirror: o.mirror, roaGeom: o.roaGeom });
    if (!sticks.length) return { list: [], sticks, k: 1 };
    const fwhm = o.fwhm || 10;
    const xs = sticks.map((q) => q.x);
    const lo = Math.max(0, Math.min(...xs) - 6 * fwhm);
    const hi = Math.max(...xs) + 6 * fwhm;
    const xmin = o.exp ? Math.min(lo, Math.max(0, Math.min(...o.exp.x))) : Math.min(lo, 400);
    const xmax = o.exp ? Math.max(hi, Math.max(...o.exp.x)) : Math.max(hi, 4000);
    const env1 = SP().broaden(sticks.map((q) => ({ x: q.x, y: q.y })), { shape: o.shape || 'lorentz', fwhm, xmin, xmax, step: 1, normalize: o.exp ? 'max' : 'none' });
    // Genişletilmiş zarfın tepe yüksekliği çizgilerden farklıdır: çizgiler zarfa göre ölçeklenir
    let maxS = 0;
    for (const q of sticks) maxS = Math.max(maxS, Math.abs(q.y));
    let maxE = 0;
    for (const v of env1.y) maxE = Math.max(maxE, Math.abs(v));
    const k = maxS > 0 ? maxE / maxS : 1;
    const list = [
      { name: 'Hesaplanan', x: Array.from(env1.x), y: Array.from(env1.y), markers: false, pickable: false },
      { name: 'Çizgiler', x: sticks.map((q) => q.x), y: sticks.map((q) => q.y * k), sticks: true, color: '#94a3b8', width: 1.5 },
    ];
    if (o.exp) list.push({ name: 'Deneysel', x: o.exp.x, y: o.exp.y, markers: false, pickable: false, color: '#be185d', dash: [4, 3] });
    return { list, sticks, k, match: o.exp && signed(o.kind) ? SP().overlap(env1, o.exp) : null };
  }
  const KIND = { ir: 'IR', raman: 'Raman', vcd: 'VCD', roa: 'ROA' };
  const signed = (kind) => kind === 'vcd' || kind === 'roa';
  const specTitle = (kind) => `${KIND[kind] || 'IR'} spektrumu`;
  function specYLabel(o) {
    if (o.exp) return 'Bağıl şiddet';
    if (o.kind === 'ir') return o.irMode === 'eps' ? 'ε (L mol⁻¹ cm⁻¹)' : 'IR (km/mol · cm)';
    if (o.kind === 'vcd') return 'Δε (L mol⁻¹ cm⁻¹)';
    if (o.kind === 'roa') return 'Iᴿ − Iᴸ (10⁻⁴ Å⁴/amu · cm)';
    return o.ramanMode === 'cross' ? 'dσ/dΩ (cm²/sr · cm)' : 'Raman aktivitesi';
  }
  /** Spektrum görüntüsü (rapor için, ekrana çizmeden). Veri yoksa null. */
  function spectrumPNG(fd, o, { width = 900, height = 420 } = {}) {
    if (!M3D.Plot || typeof document === 'undefined') return null;
    const s = spectrumSeries(fd, o);
    if (!s.list.length) return null;
    const p = M3D.Plot.create(document.createElement('div'), {
      xLabel: 'Dalga sayısı (cm⁻¹)', yLabel: specYLabel(o), invertX: !/raman|roa/.test(o.kind), yMin: signed(o.kind) ? undefined : 0, series: s.list,
      ariaLabel: specTitle(o.kind),
    });
    try { return p.toPNG(2, width, height); } finally { p.destroy(); }
  }

  /** Titreşimler sekmesinin verisi: Termokimya'da izotop değiştiyse yeniden çözülmüş frekanslar. */
  function vibData(env) {
    const iso = env.st.isoFreqs;
    if (!iso) return env.fd;
    return {
      ...env.fd, freqs: iso.freqs, ir: iso.ir, vcd: iso.vcd || null, modes: iso.modes || env.fd.modes, masses: iso.masses,
      redMass: iso.redMass, forceConst: iso.forceConst, raman: iso.raman || null, depol: iso.depol || null, roaInv: iso.roaInv || null, roa: iso.roa || null, isotopes: iso.isotopes,
      imaginary: iso.freqs.filter((f) => f < IMAG_CUT).length, isoRecomputed: true,
    };
  }

  function renderVib(box, env0) {
    const vs = vibState(env0);
    const env = { ...env0, fd: vibData(env0) };
    const { h, fd } = env;
    // Modlar sonuçta yoksa (büyük molekül) modes.json'dan yüklenir
    if (!fd.modes && fd.has.modes && env.loadModes && !vs.loadingModes) {
      vs.loadingModes = true;
      env.loadModes().then((m) => { if (m) { env0.fd.modes = normModes(m, fd.n); env.rerender(); } }).catch(() => {});
    }
    const rows = modeRows(fd, vs.scale);
    const cards = h('div', { class: 'calc-vib' });
    // Sanal frekans kartı
    if (fd.imaginary > 0) {
      const im = rows.filter((r) => r.imag);
      const first = im[0];
      cards.append(h('div', { class: 'calc-imag', role: 'alert' },
        h('b', { text: im.length > 1 ? `${im.length} sanal frekans` : '1 sanal frekans' }),
        h('p', { text: `${im.map((r) => `${fmt(r.freq, 1)} cm⁻¹`).join(', ')} — yapı bir enerji minimumu değil. Tek sanal frekans bir geçiş durumuna işaret edebilir; minimum aranıyorsa geometri sanal mod boyunca itilip yeniden iyileştirilmelidir.` }),
        h('div', { class: 'calc-inline' },
          h('button', { type: 'button', class: 'btn ghost small', text: 'Modu oynat', onclick: () => selectMode(first.i, true) }),
          fd.modes && env.onAction ? h('button', { type: 'button', class: 'btn primary small', text: 'Moddan it ve yeniden iyileştir', title: 'Geometriyi bu mod boyunca 0,1 Å itip aynı kurulumla İyileştirme + frekans hesabı başlatır', onclick: () => env.onAction('displace', env.rec, { mode: first.i, step: 0.1 }) }) : null,
          fd.modes && env.onAction ? h('button', { type: 'button', class: 'btn ghost small', text: 'Ters yönde it', title: 'Aynı işlemi mod boyunca öbür yöne uygular', onclick: () => env.onAction('displace', env.rec, { mode: first.i, step: -0.1 }) }) : null)));
    }
    if (fd.isoRecomputed) {
      cards.append(h('p', { class: 'calc-note', text: `İzotoplu frekanslar gösteriliyor (${isoText(fd.isotopes) || 'doğal bolluk'}); Termokimya sekmesindeki izotop ayarından.${env0.fd.raman ? ' Raman aktiviteleri izotopla yeniden hesaplanamaz.' : ''}` }));
    }
    if (fd.step.warnings && fd.step.warnings.some((w) => w.code === 'W_NONSTATIONARY')) {
      cards.append(h('p', { class: 'calc-note warn', text: 'Frekanslar durağan olmayan bir geometride hesaplandı; önce aynı düzeyde iyileştirme yapın.' }));
    }

    // Denetimler
    const scaleIn = h('input', { type: 'number', step: '0.0001', min: '0.5', max: '1.5', value: String(vs.scale), 'aria-label': 'Frekans ölçek çarpanı', class: 'calc-num' });
    scaleIn.addEventListener('change', () => { const v = Number(scaleIn.value); if (v >= 0.5 && v <= 1.5) { vs.scale = v; env.rerender(); } });
    const ampIn = h('input', { type: 'range', min: '0.05', max: '0.8', step: '0.05', value: String(vs.amplitude), 'aria-label': 'Animasyon genliği' });
    ampIn.addEventListener('input', () => { vs.amplitude = Number(ampIn.value); if (vs.playing) play(); });
    const speedSel = h('select', { 'aria-label': 'Animasyon hızı' }, [0.25, 0.5, 1, 2].map((s) => h('option', { value: String(s), selected: s === vs.speed, text: `${String(s).replace('.', ',')}×` })));
    speedSel.addEventListener('change', () => { vs.speed = Number(speedSel.value); if (vs.playing) play(); });
    const canDip = !!(fd.modes && fd.has.apt && env.loadBinary);
    const dipChk = h('input', { type: 'checkbox', checked: !!vs.dipole, disabled: !canDip, 'aria-label': 'Dipol türevi oku', 'data-vib': 'dipole' });
    dipChk.addEventListener('change', async () => {
      vs.dipole = dipChk.checked;
      if (vs.dipole && !vs.apt) { try { vs.apt = TH().parseNpy(await env.loadBinary('apt.npy')); } catch { vs.apt = null; vs.dipole = false; dipChk.checked = false; if (env.toast) env.toast('Dipol türevleri okunamadı', 'error'); } }
      reshow();
    });
    const arrowChk = h('input', { type: 'checkbox', checked: vs.arrows, 'aria-label': 'Yer değiştirme okları' });
    arrowChk.addEventListener('change', () => { vs.arrows = arrowChk.checked; if (vs.playing) play(); });
    const playBtn = h('button', { type: 'button', class: 'btn ghost small', id: 'calc-vib-play', text: vs.playing ? '⏸ Durdur' : '▶ Oynat', disabled: vs.mode == null || !fd.modes, onclick: () => { if (vs.playing) stop(); else play(); } });
    const gifBtn = h('button', { type: 'button', class: 'btn ghost small', text: 'GIF', title: 'Seçili modun animasyonunu GIF olarak kaydet', disabled: vs.mode == null || !fd.modes || !env.vib, onclick: () => exportAnim('gif') });
    const webmBtn = h('button', { type: 'button', class: 'btn ghost small', text: 'Video', title: 'Seçili modun animasyonunu WebM video olarak kaydet', disabled: vs.mode == null || !fd.modes || !env.vib, onclick: () => exportAnim('webm') });
    const moreBtn = h('button', { type: 'button', class: 'btn ghost small', text: 'Kaydet…', title: 'Biçim, kare sayısı, süre ve boyut seçerek kaydet', 'data-vib': 'save', disabled: vs.mode == null || !fd.modes || !env.vib, onclick: () => env.vib.save(fd.atoms, fd.modes[vs.mode], opts(), `${env.base}-mod${rows[vs.mode].no}`) });
    const ctl = h('div', { class: 'calc-vib-ctl' },
      h('label', { class: 'calc-pl-opt', title: 'Harmonik frekansları deneyle karşılaştırmak için çarpan' }, h('span', { text: 'Ölçek' }), scaleIn,
        vs.hint ? h('button', { type: 'button', class: 'btn ghost small', text: `Önerilen ${fmt(vs.hint.freq, 4)}`, title: `${vs.hint.ref}`, onclick: () => { vs.scale = vs.hint.freq; env.rerender(); } }) : null),
      h('label', { class: 'calc-pl-opt' }, h('span', { text: 'Genlik' }), ampIn),
      h('label', { class: 'calc-pl-opt' }, h('span', { text: 'Hız' }), speedSel),
      h('label', { class: 'calc-pl-opt' }, arrowChk, h('span', { text: 'Oklar' })),
      canDip ? h('label', { class: 'calc-pl-opt', title: 'Titreşim sırasında dipol momentinin değiştiği yön (sabit uzunlukta ok)' }, dipChk, h('span', { text: 'Dipol türevi' })) : null,
      playBtn, gifBtn, webmBtn, moreBtn);
    cards.append(ctl);
    const manual = fd.modes && env.vib ? manualCard() : null;
    if (manual) cards.append(manual.el);
    if (!fd.modes && !fd.has.modes) cards.append(h('p', { class: 'calc-note muted', text: 'Bu sonuçta mod vektörleri yok; animasyon gösterilemez.' }));

    // Mod tablosu
    const hasR = !!fd.raman;
    const hasIR = !!fd.ir;
    const hasV = !!fd.vcd;
    const hasO = !!fd.roa;
    const scaled = vs.scale !== 1;
    const hasSym = rows.some((r) => r.sym);
    const thead = h('thead', {}, h('tr', {},
      h('th', { text: '#' }), hasSym ? h('th', { text: 'Simetri', title: 'İndirgenemez gösterim (nokta grubunun karakter tablosundan)' }) : null, h('th', { class: 'num', text: 'Frekans (cm⁻¹)' }), scaled ? h('th', { class: 'num', text: 'Ölçekli' }) : null,
      hasIR ? h('th', { class: 'num', text: 'IR (km/mol)' }) : null,
      hasR ? h('th', { class: 'num', text: 'Raman (Å⁴/amu)' }) : null, hasR ? h('th', { class: 'num', text: 'Dep.' }) : null,
      hasV ? h('th', { class: 'num', text: 'R (10⁻⁴⁴ esu²·cm²)', title: 'VCD dönme şiddeti; ayna eşinde işaret değişir' }) : null,
      hasO ? h('th', { class: 'num', text: 'ROA (10⁻⁴ Å⁴/amu)', title: 'Geri saçılmada sağ ve sol dairesel polarize ışığın farkı; ayna eşinde işaret değişir' }) : null,
      h('th', { class: 'num', text: 'μ (amu)' }), h('th', { class: 'num', text: 'k (mdyn/Å)' })));
    const tbody = h('tbody');
    const maxIR = hasIR ? Math.max(1e-9, ...fd.ir.filter(Number.isFinite)) : 1;
    for (const r of rows) {
      const tr = h('tr', { class: `${r.imag ? 'imag' : ''}${vs.mode === r.i ? ' on' : ''}`, tabindex: '0', 'data-mode': String(r.i), 'aria-selected': String(vs.mode === r.i), onclick: () => selectMode(r.i, true) },
        h('td', { text: String(r.no) }),
        hasSym ? h('td', { class: 'calc-irrep', text: r.sym || '—' }) : null,
        h('td', { class: 'num', text: r.imag ? `${fmt(-r.freq, 2)}i` : fmt(r.freq, 2) }),
        scaled ? h('td', { class: 'num muted', text: r.imag ? '' : fmt(r.scaled, 1) }) : null,
        hasIR ? h('td', { class: 'num' }, h('span', { class: 'calc-bar', style: `--w:${Math.round(100 * Math.min(1, (r.ir || 0) / maxIR))}%` }), fmt(r.ir, 2)) : null,
        hasR ? h('td', { class: 'num', text: r.raman == null ? '—' : fmt(r.raman, 2) }) : null,
        hasR ? h('td', { class: 'num muted', text: r.depol == null ? '—' : fmt(r.depol, 3) }) : null,
        hasV ? h('td', { class: 'num', text: r.vcd == null ? '—' : fmt(r.vcd, 2) }) : null,
        hasO ? h('td', { class: 'num', text: r.roa == null ? '—' : fmt(r.roa, 2) }) : null,
        h('td', { class: 'num muted', text: fmt(r.mu, 3) }),
        h('td', { class: 'num muted', text: fmt(r.k, 3) }));
      tbody.append(tr);
    }
    const table = h('table', { class: 'calc-table calc-modes', 'aria-label': 'Titreşim modları' }, thead, tbody);
    tbody.addEventListener('keydown', (e) => {
      if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) return;
      e.preventDefault();
      const cur = vs.mode == null ? -1 : vs.mode;
      if (e.key === 'Enter' || e.key === ' ') { if (cur >= 0) { if (vs.playing) stop(); else play(); } return; }
      const next = Math.max(0, Math.min(rows.length - 1, cur + (e.key === 'ArrowDown' ? 1 : -1)));
      selectMode(next, true, true);
    });
    const pg = fd.pointGroup || (symOf(fd) && symOf(fd).group) || '';
    const tinfo = [`${rows.length} mod`, fd.hessian === 'analytic' ? 'analitik Hessian' : fd.hessian === 'numeric' ? 'sayısal Hessian' : '', pg ? `nokta grubu ${pg}` : '']
      .filter(Boolean).join(' · ');
    cards.append(h('div', { class: 'calc-sec-head' }, h('h4', { text: 'Titreşim modları' }), h('span', { class: 'muted', text: tinfo })),
      rows.length ? h('div', { class: 'calc-modes-wrap' }, table) : h('p', { class: 'muted', text: 'Tek atomda titreşim modu yoktur.' }));
    if (fd.hessianNote) cards.append(h('p', { class: 'calc-note muted', text: `Hessian sayısal: ${fd.hessianNote}` }));
    if (rows.length) {
      cards.append(h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Dışa aktar:' }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'Mod tablosu (CSV)', onclick: () => env.saveOutput && env.saveOutput(modesCSV(fd, vs.scale), `${env.base}-modlar.csv`, 'text') }),
        fd.modes ? h('button', { type: 'button', class: 'btn ghost small', text: 'Seçili mod (XYZ kareleri)', disabled: vs.mode == null, onclick: () => env.saveOutput && env.saveOutput(modeXYZ(fd, vs.mode, { amplitude: vs.amplitude }), `${env.base}-mod${vs.mode + 1}.xyz`, 'text') }) : null,
        env.onAction && !fd.isoRecomputed ? h('button', { type: 'button', class: 'btn ghost small', text: 'Rapora ekle', title: 'Titreşim tablosunu rapora blok olarak ekle', onclick: () => env.onAction('reportModes', env.rec, { scale: vs.scale }) }) : null));
    }

    // Spektrum
    if (hasIR || hasR) cards.append(renderSpectrum(env, vs, selectMode));
    if (rows.length && M3D.CalcIsotopes && (fd.has.hessian || fd.hessianLower)) cards.append(M3D.CalcIsotopes.card({ ...env0, selectMode: (i) => selectMode(i, true) }));

    function selectMode(i, start, focus) {
      vs.mode = i;
      for (const tr of tbody.querySelectorAll('tr')) {
        const on = Number(tr.dataset.mode) === i;
        tr.classList.toggle('on', on);
        tr.setAttribute('aria-selected', String(on));
        if (on && focus) tr.focus();
        if (on && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' });
      }
      playBtn.disabled = !fd.modes;
      gifBtn.disabled = !fd.modes || !env.vib;
      webmBtn.disabled = !fd.modes || !env.vib;
      moreBtn.disabled = !fd.modes || !env.vib;
      if (manual) manual.sync();
      if (env.onModeSelected) env.onModeSelected(i);
      if (start && fd.modes) play();
    }
    const modeLabel = (r) => `Mod ${r.no} · ${r.imag ? `${fmt(-r.freq, 1)}i` : fmt(r.freq, 1)} cm⁻¹`;
    function opts() {
      const dip = vs.dipole && vs.apt ? dipoleDerivative(fd.modes[vs.mode], vs.apt) : null;
      return { amplitude: vs.amplitude, speed: vs.speed, arrows: vs.arrows, dipole: dip, label: `${modeLabel(rows[vs.mode])}${vs.dipole && vs.apt && !dip ? ' · dipol değişmiyor' : ''}` };
    }
    function reshow() { if (vs.playing) play(); else if (vs.still != null && vs.mode != null) still(vs.still); }
    function still(x) {
      if (vs.mode == null || !fd.modes || !env.vib) return;
      vs.still = x;
      vs.playing = false;
      playBtn.textContent = '▶ Oynat';
      env.vib.still(fd.atoms, fd.modes[vs.mode], x, { ...opts(), label: `${opts().label} · ${x < 0 ? '−' : '+'}${fmt(Math.abs(x), 2)} Å` });
    }
    /** Seçili mod boyunca elle yer değiştirme: sürgü, kaydetme, yeni molekül, yeni hesap. */
    function manualCard() {
      const rng = h('input', { type: 'range', min: '-1', max: '1', step: '0.01', value: String(vs.still || 0), 'aria-label': 'Yer değiştirme (Å)', 'data-vib': 'shift' });
      const box2 = h('input', { type: 'number', min: '-3', max: '3', step: '0.05', value: String(vs.still || 0), class: 'calc-num', 'aria-label': 'Yer değiştirme (Å)' });
      const name = () => `${env.base}-mod${rows[vs.mode].no}-${vs.still < 0 ? 'eksi' : 'arti'}${Math.abs(vs.still || 0).toFixed(2)}`;
      const atoms = () => displacedAtoms(fd.atoms, fd.modes[vs.mode], vs.still || 0);
      const act = (text, title, fn, key) => h('button', { type: 'button', class: 'btn ghost small', text, title, 'data-vib': key, onclick: () => vs.mode != null && fn() });
      const btns = [
        act('XYZ kaydet', 'Bu geometriyi dosyaya yazar', () => env.saveOutput && env.saveOutput(`${fd.n}\n${name()}\n${atoms().map((a) => `${a[0].padEnd(2)} ${a.slice(1).map((v) => v.toFixed(6).padStart(12)).join(' ')}`).join('\n')}\n`, `${name()}.xyz`, 'text'), 'shift-xyz'),
        env.onAction ? act('Yeni molekül olarak aç', 'Bu geometriyi ana sahnede yeni molekül olarak açar', () => env.onAction('sceneAtoms', env.rec, { atoms: atoms(), title: `mod ${rows[vs.mode].no}, ${(vs.still || 0).toFixed(2)} Å` }), 'shift-open') : null,
        env.onAction ? act('Buradan iyileştir', 'Bu geometriden aynı kurulumla İyileştirme + frekans hesabı başlatır', () => env.onAction('displace', env.rec, { mode: vs.mode, step: vs.still || 0 }), 'shift-run') : null,
      ].filter(Boolean);
      const el = h('details', { class: 'calc-sub calc-vib-shift', open: !!vs.shiftOpen }, h('summary', { text: 'Elle yer değiştirme' }),
        h('div', { class: 'calc-vib-ctl' }, h('span', { class: 'muted', text: 'Mod boyunca' }), rng, box2, h('span', { class: 'muted', text: 'Å' })),
        h('div', { class: 'calc-inline wrap' }, btns));
      el.addEventListener('toggle', () => { vs.shiftOpen = el.open; });
      const set = (x) => { const y = Math.max(-3, Math.min(3, Number(x) || 0)); rng.value = String(y); box2.value = String(y); still(y); };
      rng.addEventListener('input', () => set(rng.value));
      box2.addEventListener('change', () => set(box2.value));
      const sync = () => { for (const b of [rng, box2, ...btns]) b.disabled = vs.mode == null; };
      sync();
      return { el, sync };
    }
    function play() {
      if (vs.mode == null || !fd.modes || !env.vib) return;
      env.vib.play(fd.atoms, fd.modes[vs.mode], opts());
      vs.playing = true;
      vs.still = null;
      playBtn.textContent = '⏸ Durdur';
    }
    function stop() {
      if (env.vib) env.vib.stop();
      vs.playing = false;
      playBtn.textContent = '▶ Oynat';
    }
    async function exportAnim(kind) {
      if (vs.mode == null || !fd.modes || !env.vib) return;
      const r = rows[vs.mode];
      const name = `${env.base}-mod${r.no}`;
      const btn = kind === 'gif' ? gifBtn : webmBtn;
      const old = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Hazırlanıyor…';
      try {
        if (kind === 'gif') {
          const bytes = await env.vib.gif(fd.atoms, fd.modes[vs.mode], opts());
          if (env.saveBytes) await env.saveBytes(bytes, `${name}.gif`, 'gif', 'GIF animasyonu');
        } else {
          const bytes = await env.vib.webm(fd.atoms, fd.modes[vs.mode], opts());
          if (env.saveBytes) await env.saveBytes(bytes, `${name}.webm`, 'webm', 'WebM video');
        }
      } catch (e) {
        if (env.toast) env.toast(`Animasyon kaydedilemedi: ${(e && e.message) || e}`, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = old;
        if (vs.playing) play();
      }
    }
    vs.select = selectMode;
    box.append(cards);
  }

  function renderSpectrum(env, vs, selectMode) {
    const { h, fd } = env;
    const sec = h('div', { class: 'calc-spec' });
    const kindSel = h('select', { 'aria-label': 'Spektrum türü' },
      fd.ir ? h('option', { value: 'ir', selected: vs.kind === 'ir', text: 'IR' }) : null,
      fd.raman ? h('option', { value: 'raman', selected: vs.kind === 'raman', text: 'Raman' }) : null,
      fd.vcd ? h('option', { value: 'vcd', selected: vs.kind === 'vcd', text: 'VCD' }) : null,
      fd.roa ? h('option', { value: 'roa', selected: vs.kind === 'roa', text: 'ROA' }) : null);
    kindSel.addEventListener('change', () => { vs.kind = kindSel.value; vs.zoom = null; env.rerender(); });
    const shapeSel = h('select', { 'aria-label': 'Çizgi biçimi' },
      [['lorentz', 'Lorentz'], ['gauss', 'Gauss'], ['voigt', 'Voigt']].map(([k, l]) => h('option', { value: k, selected: vs.shape === k, text: l })));
    shapeSel.addEventListener('change', () => { vs.shape = shapeSel.value; draw(); });
    const fwhmIn = h('input', { type: 'number', min: '1', max: '200', step: '1', value: String(vs.fwhm), class: 'calc-num', 'aria-label': 'Yarı yükseklikte tam genişlik (cm⁻¹)' });
    fwhmIn.addEventListener('change', () => { const v = Number(fwhmIn.value); if (v >= 1 && v <= 200) { vs.fwhm = v; draw(); } });
    const mirrorChk = h('input', { type: 'checkbox', checked: vs.mirror });
    mirrorChk.addEventListener('change', () => { vs.mirror = mirrorChk.checked; env.rerender(); });
    const geoSel = vs.kind === 'roa' ? h('select', { 'aria-label': 'Saçılma geometrisi', onchange: () => { vs.roaGeom = geoSel.value; draw(); } }, Object.entries(ROA_GEOM).map(([k, l]) => h('option', { value: k, selected: vs.roaGeom === k, text: l }))) : null;
    const ySel = signed(vs.kind) ? null : vs.kind === 'ir'
      ? h('select', { 'aria-label': 'Yoğunluk birimi' }, h('option', { value: 'kmmol', selected: vs.irMode === 'kmmol', text: 'km/mol' }), h('option', { value: 'eps', selected: vs.irMode === 'eps', text: 'ε (L mol⁻¹ cm⁻¹)' }))
      : h('select', { 'aria-label': 'Raman şiddeti' }, h('option', { value: 'activity', selected: vs.ramanMode === 'activity', text: 'Aktivite (Å⁴/amu)' }), h('option', { value: 'cross', selected: vs.ramanMode === 'cross', text: 'Kesit (cm²/sr)' }));
    if (ySel) ySel.addEventListener('change', () => { if (vs.kind === 'ir') vs.irMode = ySel.value; else vs.ramanMode = ySel.value; env.rerender(); });
    const laserIn = h('input', { type: 'number', min: '200', max: '2000', step: '1', value: String(vs.laserNm), class: 'calc-num', 'aria-label': 'Uyarıcı lazer dalga boyu (nm)', disabled: !!fd.ramanNm, title: fd.ramanNm ? 'Aktiviteler bu dalga boyunda hesaplandı' : null });
    laserIn.addEventListener('change', () => { const v = Number(laserIn.value); if (v >= 200 && v <= 2000) { vs.laserNm = v; draw(); } });
    const fileIn = h('input', { type: 'file', accept: '.jdx,.dx,.jcamp,.csv,.txt,.tsv', hidden: true, 'aria-label': 'Deneysel spektrum dosyası' });
    fileIn.addEventListener('change', async () => {
      const f = fileIn.files && fileIn.files[0];
      fileIn.value = '';
      if (!f) return;
      try {
        const text = await f.text();
        const sp = SP().parseSpectrum(text, f.name);
        let x = Array.from(sp.x);
        if (sp.xUnit && sp.xUnit !== 'cm-1') x = x.map((v) => SP().convertX(v, sp.xUnit, 'cm-1'));
        const y = SP().normalizeMax(sp.y);
        vs.exp = { name: sp.title || f.name, x, y, kind: sp.kind || '' };
        env.rerender();
      } catch (e) {
        if (env.toast) env.toast(`Spektrum okunamadı: ${(e && e.message) || e}`, 'error');
      }
    });
    const expBtn = h('button', { type: 'button', class: 'btn ghost small', text: vs.exp ? 'Deneyseli değiştir…' : 'Deneysel spektrum…', title: 'JCAMP-DX ya da CSV dosyasını hesaplanan spektrumla üst üste çiz', onclick: () => fileIn.click() });
    const expDel = vs.exp ? h('button', { type: 'button', class: 'btn ghost small', text: 'Deneyseli kaldır', onclick: () => { vs.exp = null; env.rerender(); } }) : null;
    const resetZoom = h('button', { type: 'button', class: 'btn ghost small', text: 'Tümü', title: 'Yakınlaştırmayı kaldır (grafikte çift tıklama da olur)', hidden: !vs.zoom, onclick: () => { vs.zoom = null; if (plot) plot.setZoom(null); } });
    sec.append(h('div', { class: 'calc-sec-head' }, h('h4', { text: 'Spektrum' }), h('span', { class: 'muted', text: vs.exp ? `deneysel: ${vs.exp.name}` : 'yatay sürükleyerek yakınlaştırın' })),
      h('div', { class: 'calc-vib-ctl' },
        h('label', { class: 'calc-pl-opt' }, h('span', { text: 'Tür' }), kindSel),
        h('label', { class: 'calc-pl-opt' }, h('span', { text: 'Çizgi biçimi' }), shapeSel),
        h('label', { class: 'calc-pl-opt' }, h('span', { text: 'FWHM (cm⁻¹)' }), fwhmIn),
        ySel ? h('label', { class: 'calc-pl-opt' }, h('span', { text: 'Birim' }), ySel) : h('label', { class: 'calc-pl-opt', title: 'Çizilen yapının ayna görüntüsünün (öbür enantiyomer) spektrumu' }, mirrorChk, h('span', { text: 'Ayna eşi' })),
        geoSel ? h('label', { class: 'calc-pl-opt' }, h('span', { text: 'Geometri' }), geoSel) : null,
        vs.kind === 'raman' && vs.ramanMode === 'cross' ? h('label', { class: 'calc-pl-opt' }, h('span', { text: 'Lazer (nm)' }), laserIn) : null,
        expBtn, expDel, resetZoom, fileIn));
    const holder = h('div', { class: 'calc-plot calc-spec-plot' });
    sec.append(holder);
    let plot = null;
    let sticks = [];
    function series() {
      const thT = (env.st.thermo && env.st.thermo.settings && env.st.thermo.settings.temperature) || 298.15;
      const r = spectrumSeries(fd, { ...vs, T: thT });
      sticks = r.sticks;
      return r;
    }
    const yLabel = () => specYLabel(vs);
    function draw() {
      const s = series();
      if (!s.list.length) {
        holder.textContent = '';
        holder.append(h('p', { class: 'muted', text: vs.kind === 'raman' ? 'Raman aktivitesi yok.' : vs.kind === 'vcd' ? 'VCD şiddeti yok.' : vs.kind === 'roa' ? 'ROA şiddeti yok.' : 'IR yoğunluğu yok.' }));
        return;
      }
      const hlIdx = vs.mode == null ? null : s.sticks.findIndex((q) => q.i === vs.mode);
      const o = {
        xLabel: 'Dalga sayısı (cm⁻¹)', yLabel: yLabel(), invertX: !/raman|roa/.test(vs.kind), yMin: !signed(vs.kind) ? 0 : vs.exp ? -1.1 : undefined, yMax: signed(vs.kind) && vs.exp ? 1.1 : undefined,
        series: s.list, highlight: hlIdx != null && hlIdx >= 0 ? { s: 1, i: hlIdx } : null, zoom: true,
        ariaLabel: specTitle(vs.kind),
        tipX: (x) => `${fmt(x, 1)} cm⁻¹`,
        tipY: (y, i) => { const q = s.sticks[i]; const r = q && modeRows(fd, vs.scale)[q.i]; return q ? `Mod ${q.i + 1} · ${vs.kind === 'vcd' ? `R = ${fmt((vs.mirror ? -1 : 1) * fd.vcd[q.i], 2)}` : vs.kind === 'roa' ? `ROA = ${fmt((vs.mirror ? -1 : 1) * roaOf(fd.roaInv[q.i], vs.roaGeom), 2)}` : vs.kind === 'ir' ? `${fmt(fd.ir[q.i], 2)} km/mol` : `${fmt(fd.raman[q.i], 2)} Å⁴/amu`}${r && r.depol != null && vs.kind === 'raman' ? ` · dep. ${fmt(r.depol, 2)}` : ''}` : ''; },
        onPick: (_s, i) => { const q = s.sticks[i]; if (q) selectMode(q.i, true); },
        onZoom: (z) => { vs.zoom = z; resetZoom.hidden = !z; },
      };
      if (!plot) {
        holder.textContent = '';
        plot = M3D.Plot.create(holder, o);
        if (vs.zoom) plot.setZoom(vs.zoom);
      } else plot.update(o);
      env.addPlot && env.addPlot(plot);
    }
    draw();
    vs.redrawSpectrum = draw;
    sec.append(h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Spektrumu kaydet:' }),
      ['png', 'svg', 'csv'].map((k) => h('button', { type: 'button', class: 'btn ghost small', text: k.toUpperCase(), onclick: async () => {
        if (!plot || !env.saveOutput) return;
        const base = `${env.base}-${vs.kind}`;
        if (k === 'png') await env.saveOutput(plot.toPNG(2), `${base}.png`, 'dataurl');
        if (k === 'svg') await env.saveOutput(plot.toSVG(), `${base}.svg`, 'text');
        if (k === 'csv') {
          const s = series();
          await env.saveOutput(SP().toCSV(s.list.filter((q) => !q.sticks).map((q) => ({ name: q.name, x: q.x, y: q.y })), 'dalga_sayisi_cm-1'), `${base}.csv`, 'text');
        }
      } })),
      env.onAction ? h('button', { type: 'button', class: 'btn ghost small', text: 'Rapora ekle', title: 'Spektrum görüntüsünü rapora ekle', onclick: () => { if (plot) env.onAction('reportSpectrum', env.rec, { png: plot.toPNG(2), kind: vs.kind }); } }) : null,
      env.openMix ? h('button', { type: 'button', class: 'btn ghost small', text: 'Spektrumları birleştir…', title: 'Birkaç hesabın ve deney dosyasının spektrumlarını tek grafikte karşılaştırır ve ağırlıklı ortalamasını alır', onclick: () => env.openMix(vs.kind) }) : null));
    if (vs.kind === 'raman') sec.append(h('p', { class: 'calc-note muted', text: 'Raman aktiviteleri kutuplanabilirlik türevlerinden; kesit, lazer dalga boyu ve sıcaklıkla (Termokimya sekmesindeki T) hesaplanır.' }));
    if (fd.ramanNm && /raman|roa/.test(vs.kind)) sec.append(h('p', { class: 'calc-note muted', text: `Kutuplanabilirlik ${fmt(fd.ramanNm, 1)} nm lazer dalga boyunda hesaplandı.` }));
    if (signed(vs.kind)) {
      const flat = vs.kind === 'vcd' ? fd.vcd.every((v) => v == null || Math.abs(v) < 0.02) : fd.roa.every((v, i) => v == null || Math.abs(v) < 1e-3 * Math.max(1, fd.raman[i] || 0));
      sec.append(h('p', { class: 'calc-note muted', text: vs.kind === 'roa' ? (flat ? 'Bu yapı ayna görüntüsüyle çakışır (akiral): ROA sinyali yoktur.' : 'ROA, saçılan ışığın sağ ve sol dairesel polarize bileşenlerinin farkıdır (Iᴿ − Iᴸ); işaretler çizilen yapıya aittir. Raman aktivitesinin yaklaşık binde biri kadardır.') : flat ? 'Bu yapı ayna görüntüsüyle çakışır (akiral): VCD sinyali yoktur.' : 'VCD, sol ve sağ dairesel polarize ışığın soğurma farkıdır; işaretler çizilen yapıya aittir. Birden çok konformer varsa Konformer araması ile ortalama alın.' }));
      const m = vs.exp && !flat ? spectrumSeries(fd, vs).match : null;
      if (m != null) {
        const same = (m >= 0) !== !!vs.mirror;
        sec.append(h('p', { class: 'calc-note calc-vcd-match' }, h('span', { text: `Deneyle benzerlik: ${fmt(m, 2)} (1 tam uyum, −1 ayna eşi). ` }),
          h('b', { text: Math.abs(m) < 0.2 ? 'İki enantiyomer ayırt edilemiyor.' : same ? 'Deney, çizilen yapıyla uyumlu.' : 'Deney, çizilen yapının ayna eşiyle uyumlu.' })));
      }
    }
    if (vs.exp) sec.append(h('p', { class: 'calc-note muted', text: 'Karşılaştırmada iki spektrum da en yüksek tepesi 1 olacak biçimde ölçeklenir.' }));
    return sec;
  }

  /** Hesap klasöründeki ikinci türevler ve dipol türevleri: izotop değişiminde frekans ve şiddetler bunlarla yeniden çözülür. */
  async function loadBin(env) {
    const { fd, st } = env;
    if (st.freqBin) return st.freqBin;
    if (fd.n > TH().MAX_ATOMS_JS) throw new Error(`${TH().MAX_ATOMS_JS} atomdan büyük yapılarda izotop değişikliği için yeni hesap gerekir`);
    if (fd.hessianLower) { // içe aktarılan ara dosyanın kuvvet sabitleri (alt üçgen)
      st.freqBin = { hessian: lowerToSquare(fd.hessianLower, 3 * fd.n), apt: null };
      return st.freqBin;
    }
    if (!env.loadBinary || !fd.has.hessian) throw new Error(fd.has.hessian ? 'Hessian dosyası okunamadı' : 'Bu hesapta Hessian dosyası yok; izotop için yeni hesap gerekir');
    const npy = async (name, on) => { const b = on ? await env.loadBinary(name).catch(() => null) : null; return b ? TH().parseNpy(b) : null; };
    st.freqBin = { hessian: TH().parseNpy(await env.loadBinary('hessian.npy')), apt: await npy('apt.npy', fd.has.apt), aat: await npy('aat.npy', fd.has.aat), scatter: await npy('scatter.npy', fd.has.scatter) };
    return st.freqBin;
  }

  /* ---------- Termokimya sekmesi ---------- */
  function thermoState(env) {
    const st = env.st;
    if (!st.thermo) st.thermo = { settings: defaultSettings(env.fd), unit: env.unit === 'kJ/mol' ? 'kJ/mol' : env.unit === 'Eh' ? 'Eh' : 'kcal/mol', bin: null, binErr: '', loading: false, isoText: null };
    return st.thermo;
  }

  const isoText = (map) => Object.entries(map || {}).map(([i, A]) => `${Number(i) + 1}:${A}`).join(', ');

  function renderThermo(box, env) {
    const { h, fd } = env;
    const ts = thermoState(env);
    const s = ts.settings;
    const def = defaultSettings(fd);
    const out = h('div', { class: 'calc-thermo' });
    const numField = (label, key, attrs, title) => {
      const inp = h('input', { type: 'number', class: 'calc-num', value: String(s[key]), 'aria-label': label, ...attrs });
      inp.addEventListener('change', () => {
        const v = Number(inp.value);
        const lo = Number(attrs.min);
        const hi = Number(attrs.max);
        if (!(v >= lo && v <= hi)) { inp.value = String(s[key]); if (env.toast) env.toast(`${label} ${String(lo).replace('.', ',')}–${String(hi).replace('.', ',')} aralığında olmalı`, 'error'); return; }
        s[key] = v;
        update();
      });
      return h('label', { class: 'calc-field', title: title || null }, h('span', { class: 'calc-label', text: label }), inp);
    };
    const chk = (label, key, title) => {
      const c = h('input', { type: 'checkbox', checked: !!s[key] });
      c.addEventListener('change', () => { s[key] = c.checked; update(); });
      return h('label', { class: 'calc-check', title: title || null }, c, h('span', { text: label }));
    };
    const isoIn = h('input', { type: 'text', class: 'calc-iso', value: ts.isoText != null ? ts.isoText : isoText(s.isotopes), placeholder: 'ör. H:2 ya da 3:2, 1:18', 'aria-label': 'İzotoplar', spellcheck: 'false', maxlength: '400' });
    isoIn.addEventListener('change', async () => {
      const S = M3D.CalcSetup;
      ts.isoText = isoIn.value;
      const p = S ? S.parseIsotopes(isoIn.value, fd.symbols) : { map: {}, errors: [] };
      if (p.errors.length) { if (env.toast) env.toast(`İzotop: ${p.errors[0]}`, 'error'); return; }
      s.isotopes = p.map;
      await update();
    });
    const unitSel = h('select', { 'aria-label': 'Enerji birimi' }, ['kcal/mol', 'kJ/mol', 'Eh'].map((u) => h('option', { value: u, selected: ts.unit === u, text: u === 'Eh' ? 'Eₕ' : u })));
    unitSel.addEventListener('change', () => { ts.unit = unitSel.value; paint(); });
    const pgAuto = fd.pointGroup || (symOf(fd) && symOf(fd).group) || '';
    const sigmaNote = pgAuto ? `nokta grubu ${pgAuto} → ${fd.symAuto ?? autoSigma(fd)}` : '';
    const form = h('div', { class: 'calc-thermo-form' },
      h('div', { class: 'calc-grid3' },
        numField('Sıcaklık (K)', 'temperature', { min: '1', max: '10000', step: '0.01' }),
        numField('Basınç (atm)', 'pressure', { min: '0.000001', max: '1000000', step: '0.1' }),
        numField('Simetri sayısı', 'symNumber', { min: '1', max: '120', step: '1' }, sigmaNote ? `Kendiliğinden: ${sigmaNote}` : 'Dönme simetri sayısı (σ)'),
        numField('Frekans ölçeği', 'freqScale', { min: '0.5', max: '1.5', step: '0.0001' }, 'Termokimyada kullanılan frekanslar bu çarpanla ölçeklenir'),
        numField('ZPE ölçeği', 'zpeScale', { min: '0.5', max: '1.5', step: '0.0001' }),
        numField('Yarı-RRHO eşiği (cm⁻¹)', 'freq0', { min: '1', max: '1000', step: '1' }, 'Bu frekansın altındaki modlarda entropi serbest dönücüye doğru yumuşatılır')),
      h('div', { class: 'calc-inline wrap' },
        chk('Yarı-RRHO (düşük frekanslı modlar)', 'qrrho', 'Entropi: Grimme 2012; entalpi: Head-Gordon 2015 (isteğe bağlı)'),
        chk('Entalpide de', 'qrrhoEnthalpy'),
        chk('1 M standart durum (çözelti)', 'std1M', 'G\'ye 1 atm → 1 mol/L düzeltmesi eklenir: RT·ln(24,46) = 1,89 kcal/mol (298 K)')),
      h('label', { class: 'calc-field wide', title: 'Atom numarası ya da element : kütle numarası. Değişince frekanslar hesap dosyasındaki Hessian\'dan yeniden çözülür.' },
        h('span', { class: 'calc-label', text: 'İzotoplar' }), isoIn),
      h('div', { class: 'calc-inline' },
        h('button', { type: 'button', class: 'btn ghost small', text: 'Hesaptaki ayarlara dön', onclick: () => { ts.settings = defaultSettings(fd); ts.isoText = null; env.st.isoFreqs = null; env.st.thermoResult = null; env.rerender(); } }),
        h('label', { class: 'calc-pl-opt' }, h('span', { text: 'Birim' }), unitSel)));
    const status = h('p', { class: 'calc-note muted', role: 'status', 'aria-live': 'polite' });
    const tables = h('div', { class: 'calc-thermo-tables' });
    out.append(form, status, tables);
    box.append(out);
    let res = null;

    async function ensureBin() {
      if (ts.bin) return ts.bin;
      ts.loading = true;
      status.textContent = 'Hessian yükleniyor…';
      try { ts.bin = await loadBin(env); return ts.bin; } finally { ts.loading = false; }
    }

    async function update() {
      try {
        const needBin = !sameIso(s.isotopes, fd.isotopes);
        const bin = needBin ? await ensureBin() : ts.bin;
        res = recompute(fd, s, bin);
        env.st.thermoResult = res;
        // Titreşimler sekmesi izotoplu frekansları gösterir
        env.st.isoFreqs = res.recomputedModes
          ? { freqs: res.freqs, ir: res.ir, vcd: res.vcd, raman: res.raman, depol: res.depol, roaInv: res.roaInv, roa: res.roa, modes: res.modes, masses: res.masses, redMass: res.redMass, forceConst: res.forceConst, isotopes: { ...s.isotopes } }
          : null;
        if (env.st.vib) env.st.vib.select = null;
        paint();
      } catch (e) {
        status.textContent = String((e && e.message) || e);
        status.className = 'calc-note warn';
      }
    }

    function paint() {
      if (!res) return;
      const th = res.thermo;
      const u = ts.unit;
      const dig = u === 'Eh' ? 6 : 3;
      const changed = JSON.stringify({ ...s, isotopes: undefined, std1M: undefined }) !== JSON.stringify({ ...def, isotopes: undefined, std1M: undefined }) || !sameIso(s.isotopes, def.isotopes);
      status.className = 'calc-note muted';
      const notes = [];
      notes.push(changed ? 'Değerler seçilen ayarlarla bu bilgisayarda yeniden hesaplandı.' : 'Değerler hesabın kendi ayarlarıyla.');
      if (res.recomputedModes) notes.push('İzotop kütleleriyle frekanslar Hessian\'dan yeniden çözüldü.');
      if (th.n_imag_excluded) notes.push(`${th.n_imag_excluded} sanal mod termokimyaya katılmadı.`);
      status.textContent = notes.join(' ');
      tables.textContent = '';
      const rows = thermoRows(th, res.std1M);
      const t1 = h('table', { class: 'calc-table', 'aria-label': 'Termokimya toplamları' },
        h('thead', {}, h('tr', {}, h('th', { text: `T = ${fmt(s.temperature, 2)} K · P = ${fmt(s.pressure, 4)} atm` }), h('th', { class: 'num', text: 'Mutlak (Eₕ)' }), h('th', { class: 'num', text: `E₀'a göre (${u === 'Eh' ? 'Eₕ' : u})` }))),
        h('tbody', {}, rows.map((r) => h('tr', { 'data-key': r.key },
          h('th', { text: r.label }),
          h('td', { class: 'num', text: r.abs == null ? '' : fmt(r.abs, 8) }),
          h('td', { class: 'num', text: r.corr == null || r.key === 'E0' ? '' : fmt(eConv(r.corr, u), dig) })))));
      const sUnit = u === 'kJ/mol' ? 'J/(mol·K)' : 'cal/(mol·K)';
      const t2 = h('table', { class: 'calc-table', 'aria-label': 'Termokimya katkıları' },
        h('thead', {}, h('tr', {}, h('th', { text: 'Katkı' }), h('th', { class: 'num', text: `U − E₀ (${u === 'Eh' ? 'Eₕ' : u})` }), h('th', { class: 'num', text: `Cv (${sUnit})` }), h('th', { class: 'num', text: `S (${sUnit})` }))),
        h('tbody', {}, partRows(th).map((r) => h('tr', { class: r.key === 'total' ? 'total' : '' },
          h('th', { text: r.label }),
          h('td', { class: 'num', text: fmt(eConv(r.U, u), dig) }),
          h('td', { class: 'num', text: fmt(sConv(r.Cv, u), 3) }),
          h('td', { class: 'num', text: fmt(sConv(r.S, u), 3) })))));
      tables.append(h('h4', { text: 'Toplamlar' }), t1, h('h4', { text: 'Katkılar' }), t2);
      const info = [];
      info.push(['Dönücü', { atom: 'Atom', linear: 'Doğrusal', nonlinear: 'Doğrusal olmayan' }[th.rotor] || th.rotor]);
      if (Array.isArray(th.rot_const_ghz) && th.rot_const_ghz.length) info.push(['Dönme sabitleri (GHz)', th.rot_const_ghz.filter((v) => Number.isFinite(v) && v < 1e7).map((v) => fmt(v, 4)).join(' · ') || '—']);
      info.push(['Termokimyada mod', String(th.n_modes_used)]);
      if (s.qrrho) info.push(['Yarı-RRHO', `eşik ${fmt(s.freq0, 0)} cm⁻¹${s.qrrhoEnthalpy ? ' · entalpide de' : ''}`]);
      if (res.std1M) info.push(['1 M düzeltmesi', `${fmt(eConv(res.std1M, u), dig)} ${u === 'Eh' ? 'Eₕ' : u} (G'ye eklendi)`]);
      if (fd.solvation && Number.isFinite(fd.solvation.dG_kcal)) info.push(['Çözme enerjisi', `${fmt(fd.solvation.dG_kcal, 2)} kcal/mol (${fd.solvation.kind === 'total' ? 'toplam' : 'yalnız elektrostatik'})`]);
      if (fd.solvent) info.push(['Çözücü', `${fd.solvent.label || fd.solvent.model}${fd.solvent.name ? ` · ${(M3D.SOLVENTS && M3D.SOLVENTS.byKey[fd.solvent.name] ? M3D.SOLVENTS.byKey[fd.solvent.name].tr : fd.solvent.name)}` : ''}${fd.solvent.eps ? ` · ε ${fmt(fd.solvent.eps, 2)}` : ''}`]);
      const lowModes = res.freqs.filter((f) => f > 0 && f < LOW_MODE).length;
      if (lowModes && !s.qrrho) info.push(['Not', `${lowModes} mod ${LOW_MODE} cm⁻¹ altında; entropi için yarı-RRHO önerilir`]);
      tables.append(h('table', { class: 'calc-table calc-info' }, h('tbody', {}, info.map(([k, v]) => h('tr', {}, h('th', { text: k }), h('td', { text: v }))))));
      if (fd.energy && Number.isFinite(fd.energy.hof_kcal)) tables.append(h('p', { class: 'calc-note muted', text: 'Yarı-ampirik yöntemde E₀ oluşum ısısından türetilir; düzeltmeler yaklaşıktır.' }));
      tables.append(h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Dışa aktar:' }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'CSV', onclick: () => env.saveOutput && env.saveOutput(thermoCSV(th, s, res.std1M), `${env.base}-termokimya.csv`, 'text') }),
        env.onAction ? h('button', { type: 'button', class: 'btn ghost small', text: 'Rapora ekle', title: 'Termokimya tablosunu rapora blok olarak ekle', onclick: () => env.onAction('reportThermo', env.rec, { thermo: th, settings: { ...s }, std1M: res.std1M }) }) : null,
        env.onAction ? h('button', { type: 'button', class: 'btn ghost small', text: 'Tepkime hesaplayıcı…', title: 'Bitmiş hesaplardan tepkime enerjisi, entalpisi ve serbest enerjisi', onclick: () => env.onAction('reaction', env.rec) }) : null,
        env.onAction ? h('button', { type: 'button', class: 'btn ghost small', text: 'Enerji profili…', title: 'Bitmiş hesaplardan ya da elle girilen değerlerden çok basamaklı tepkime enerji profili', onclick: () => env.onAction('diagram', env.rec) }) : null));
    }
    update();
  }

  /* ---------- Rapor blokları (HTML) ---------- */
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Rapor blokları arayüz diliyle yazılır (sözlük js/i18n-en.js)
  const tr1 = (x) => (M3D.I18N && M3D.I18N.t ? M3D.I18N.t(x) : x);
  const tx = (x) => esc(tr1(x));

  function thermoBlock(rec, th, s, c1m = 0, unit = 'kcal/mol') {
    const title = (rec.state && (rec.state.title || rec.state.formula)) || '';
    const fd = extractFreq(rec);
    const rows = thermoRows(th, c1m).map((r) => `<tr><th>${tx(r.label)}</th><td>${r.abs == null ? '' : esc(fmt(r.abs, 8))}</td><td>${r.corr == null || r.key === 'E0' ? '' : esc(fmt(eConv(r.corr, unit), unit === 'Eh' ? 6 : 3))}</td></tr>`).join('');
    const sU = unit === 'kJ/mol' ? 'J/(mol·K)' : 'cal/(mol·K)';
    const parts = partRows(th).map((r) => `<tr><th>${tx(r.label)}</th><td>${esc(fmt(eConv(r.U, unit), 3))}</td><td>${esc(fmt(sConv(r.Cv, unit), 3))}</td><td>${esc(fmt(sConv(r.S, unit), 3))}</td></tr>`).join('');
    const meta = [`T = ${fmt(s.temperature, 2)} K`, `P = ${fmt(s.pressure, 4)} atm`, `σ = ${s.symNumber}`, s.freqScale !== 1 ? `frekans ölçeği ${fmt(s.freqScale, 4)}` : '', s.qrrho ? `yarı-RRHO (${fmt(s.freq0, 0)} cm⁻¹)` : 'RRHO', c1m ? '1 M standart durum' : '', fd && fd.label ? fd.label : '', rec.state && rec.state.id ? `hesap ${rec.state.id}` : ''].filter(Boolean).map(tr1).join(' · ');
    return `<h2>${tx('Termokimya tablosu')}: ${esc(title)}</h2>`
      + `<p class="rp-meta">${esc(meta)}</p>`
      + `<table class="rp-kv"><thead><tr><th></th><th>${tx('Mutlak (Eₕ)')}</th><th>${tx(`E₀'a göre (${unit === 'Eh' ? 'Eₕ' : unit})`)}</th></tr></thead><tbody>${rows}</tbody></table>`
      + `<table class="rp-kv"><thead><tr><th>${tx('Katkı')}</th><th>U − E₀ (${esc(unit === 'Eh' ? 'Eₕ' : unit)})</th><th>Cv (${esc(sU)})</th><th>S (${esc(sU)})</th></tr></thead><tbody>${parts}</tbody></table>`
      + '<p><br></p>';
  }

  function modesBlock(rec, scale = 1) {
    const fd = extractFreq(rec);
    if (!fd) return '';
    const title = (rec.state && (rec.state.title || rec.state.formula)) || '';
    const rs = modeRows(fd, scale);
    const hasSym = rs.some((r) => r.sym);
    const rows = rs.map((r) => `<tr><td>${r.no}</td>${hasSym ? `<td>${esc(r.sym || '—')}</td>` : ''}<td>${esc(r.imag ? `${fmt(-r.freq, 2)}i` : fmt(r.freq, 2))}</td>${scale !== 1 ? `<td>${esc(r.imag ? '' : fmt(r.scaled, 1))}</td>` : ''}${fd.ir ? `<td>${esc(fmt(r.ir, 2))}</td>` : ''}${fd.raman ? `<td>${esc(r.raman == null ? '—' : fmt(r.raman, 2))}</td>` : ''}${fd.vcd ? `<td>${esc(r.vcd == null ? '—' : fmt(r.vcd, 2))}</td>` : ''}<td>${esc(fmt(r.mu, 3))}</td></tr>`).join('');
    return `<h2>${tx('Titreşim tablosu')}: ${esc(title)}</h2>`
      + `<p class="rp-meta">${esc([fd.label, `${fd.freqs.length} mod`, fd.imaginary ? `${fd.imaginary} sanal` : 'sanal frekans yok', scale !== 1 ? `ölçek ${fmt(scale, 4)}` : '', rec.state && rec.state.id ? `hesap ${rec.state.id}` : ''].filter(Boolean).map(tr1).join(' · '))}</p>`
      + `<table class="rp-kv"><thead><tr><th>#</th>${hasSym ? '<th>' + tx('Simetri') + '</th>' : ''}<th>cm⁻¹</th>${scale !== 1 ? '<th>' + tx('ölçekli') + '</th>' : ''}${fd.ir ? '<th>IR (km/mol)</th>' : ''}${fd.raman ? '<th>Raman (Å⁴/amu)</th>' : ''}${fd.vcd ? '<th>VCD R (10⁻⁴⁴ esu²·cm²)</th>' : ''}<th>μ (amu)</th></tr></thead><tbody>${rows}</tbody></table>`
      + '<p><br></p>';
  }

  function spectrumBlock(rec, pngDataUrl, kind) {
    const title = (rec.state && (rec.state.title || rec.state.formula)) || '';
    return `<h2>${esc(specTitle(kind))}: ${esc(title)}</h2><p><img src="${esc(pngDataUrl)}" alt="${esc(specTitle(kind))}" style="max-width:100%"></p>${rec.state && rec.state.id ? `<p class="rp-meta">${esc([rec.state.label || '', `hesap ${rec.state.id}`].filter(Boolean).join(' · '))}</p>` : ''}<p><br></p>`;
  }

  const api = {
    freqStep, extractFreq, roaOf, ROA_GEOM, normModes, modeRows, sticksFor, scaleHint, spectrumSeries, specTitle, spectrumPNG, unitMode, displacedAtoms, dipoleDerivative, vibFrames, modesCSV, modeXYZ,
    defaultSettings, recompute, loadBin, thermoRows, partRows, thermoCSV, std1MCorrection, eConv, sConv,
    countsOf, speciesOf, reaction, renderVib, renderThermo, thermoBlock, modesBlock, spectrumBlock,
  };
  M3D.CalcVib = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
