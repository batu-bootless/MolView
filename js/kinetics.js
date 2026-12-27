/*
 * Kinetik: hesaplanan yapılardan hız sabiti ve kinetik model çözümü (saf hesap, DOM yok).
 *
 *   gibbs(tur, T, ayar)              → { G, H, S, ZPE, E0K } (Eₕ)  — js/thermo.js üstünde
 *   tst({ girdiler, gecis, T, … })   → { k, birim, kappa, dG, dH, dS, mertebe }
 *   curve(Ts, ayar)                  → sıcaklık dizisi için k(T) satırları
 *   wigner(nuIm, T) · eckart({ Vf, Vr, nuIm, T })   → tünelleme katsayısı κ
 *   cvt(noktalar, ayar)              → değişimsel (CVT) en yüksek ΔG‡ ve k
 *   arrhenius(satırlar) · eyring(satırlar)          → A, Ea · ΔH‡, ΔS‡
 *   states(freqs, Emax, dE)          → { rho, sum } Beyer–Swinehart doğrudan sayım
 *   rrkm({ freqs, freqsTS, E0 … })   → mikrokanonik k(E)
 *   parseModel(metin) · simulate(model, …) · sensitivity · flux
 *
 * Birimler: enerji Eₕ, frekans cm⁻¹, sıcaklık K, derişim mol/L, zaman s.
 * Tek moleküllü tepkimede k birimi 1/s; iki moleküllüde L/(mol·s).
 * Kaynaklar: Eyring (1935); Wigner (1932); Eckart (1930) ile Johnston–Heicklen (1962)
 * geçirgenlik bağıntısı; Beyer–Swinehart (1973) doğrudan sayım; RRKM için Marcus–Rice.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const TH = () => M3D.Thermo;

  // CODATA 2018 (js/thermo.js ile aynı)
  const PLANCK = 6.62607015e-34;
  const BOLTZMANN = 1.380649e-23;
  const AVOGADRO = 6.02214076e23;
  const LIGHT = 299792458.0;
  const HARTREE_J = 4.3597447222071e-18;
  const HARTREE_KCAL = 627.5094740631;
  const CAL = 4.184;
  const R_J = BOLTZMANN * AVOGADRO;            // J/(mol·K)
  const ATM = 101325.0;
  const CM_J = PLANCK * LIGHT * 100;           // 1 cm⁻¹ → J
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const num = (v, d = 0) => (fin(v) ? v : d);

  /* ---------------- Tür termokimyası ---------------- */

  /** Bir türün T sıcaklığındaki termokimyası (Eₕ). Sanal frekanslar düşülür. */
  function gibbs(sp, T, opts = {}) {
    if (!sp) throw new Error('Tür verilmedi');
    const th = TH();
    if (!th) throw new Error('Termokimya modülü yok');
    const freqs = (sp.freqs || []).filter((f) => fin(f) && f > 0);
    const masses = sp.masses || (sp.atoms && th.massesFor ? th.massesFor(sp.atoms.map((a) => a[0])) : null);
    const coords = sp.coords || (sp.atoms ? sp.atoms.map((a) => [+a[1], +a[2], +a[3]]) : null);
    if (!masses || !coords || !masses.length) throw new Error(`"${sp.name || '?'}" için atom bilgisi eksik`);
    const r = th.thermo(num(sp.E0, 0), freqs, masses, coords, {
      temperature: T,
      pressure_atm: num(opts.pressure, 1),
      sym_number: Math.max(1, Math.trunc(num(sp.sigma, 1))),
      mult: Math.max(1, Math.trunc(num(sp.mult, 1))),
      freq_scale: num(opts.scale, 1),
      qrrho: !!opts.qrrho,
    });
    return { G: r.G, H: r.H, S: r.S, ZPE: r.ZPE, E0K: r.E_0K, E0: num(sp.E0, 0), T };
  }

  const sumG = (list, T, opts) => list.reduce((acc, sp) => {
    const g = gibbs(sp, T, opts);
    acc.G += g.G; acc.H += g.H; acc.S += g.S; acc.E0K += g.E0K;
    return acc;
  }, { G: 0, H: 0, S: 0, E0K: 0 });

  /* ---------------- Tünelleme ---------------- */

  /** Wigner düzeltmesi: κ = 1 + (1/24)(hν‡/kT)². Yalnız yüksek sıcaklıkta ve küçük ν‡'te geçerlidir. */
  function wigner(nuImCm, T) {
    const u = (Math.abs(num(nuImCm, 0)) * CM_J) / (BOLTZMANN * T);
    return 1 + (u * u) / 24;
  }

  // Taşmadan log(sinh) ve log(cosh): büyük x'te sinh x ≈ cosh x ≈ e^x/2
  const lnSinh = (x) => (x > 20 ? x - Math.LN2 : Math.log(Math.sinh(x)));
  const lnCosh = (x) => (Math.abs(x) > 20 ? Math.abs(x) - Math.LN2 : Math.log(Math.cosh(x)));

  /**
   * Eckart geçirgenliği P(E); enerjiler J, ν‡ s⁻¹ (Johnston–Heicklen 1962).
   * cosh farkları büyük engellerde taşar; bu yüzden
   * P = sinh A · sinh B / [cosh((A+B+D)/2) · cosh((A+B−D)/2)] özdeşliğiyle logaritmada hesaplanır.
   */
  function eckartP(E, Vf, Vr, nuHz) {
    const hv = PLANCK * nuHz;
    const a1 = (2 * Math.PI * Vf) / hv;
    const a2 = (2 * Math.PI * Vr) / hv;
    const den = 1 / Math.sqrt(a1) + 1 / Math.sqrt(a2);
    const xi = E / Vf;
    const A = (2 * Math.sqrt(Math.max(0, a1 * xi))) / den;
    const B = (2 * Math.sqrt(Math.abs((xi - 1) * a1 + a2))) / den;
    const Dsq = a1 * a2 - Math.PI * Math.PI / 4;
    if (!(A > 0) || !(B > 0)) return 0;
    if (Dsq < 0) {                                    // çok alçak engel: cosh(D) yerine cos(D)
      const D = 2 * Math.sqrt(-Dsq);
      const ch = (x) => (x > 700 ? Infinity : Math.cosh(x));
      const p = (ch(A + B) - ch(A - B)) / (ch(A + B) + Math.cos(D));
      return fin(p) ? Math.max(0, Math.min(1, p)) : 1;
    }
    const D = 2 * Math.sqrt(Dsq);
    const ln = lnSinh(A) + lnSinh(B) - lnCosh((A + B + D) / 2) - lnCosh((A + B - D) / 2);
    const p = Math.exp(ln);
    return fin(p) ? Math.max(0, Math.min(1, p)) : 0;
  }

  /**
   * Eckart tünelleme katsayısı. Vf, Vr: sıfır nokta enerjisi dahil ileri ve geri engel (kcal/mol),
   * nuIm: sanal frekansın büyüklüğü (cm⁻¹).
   */
  function eckart({ Vf, Vr, nuIm, T, steps = 2000 }) {
    const vf = num(Vf, 0) * CAL * 1000 / AVOGADRO;     // J
    const vr = num(Vr, 0) * CAL * 1000 / AVOGADRO;
    const nu = Math.abs(num(nuIm, 0)) * LIGHT * 100;   // s⁻¹
    if (!(vf > 0) || !(vr > 0) || !(nu > 0) || !(T > 0)) return 1;
    const kT = BOLTZMANN * T;
    // κ = e^{Vf/kT}/kT ∫₀^∞ P(E) e^{−E/kT} dE ; üst sınır Vf + 30kT yeterli
    const Emax = vf + 30 * kT;
    const n = Math.max(200, Math.trunc(steps));
    const h = Emax / n;
    let s = 0;
    for (let i = 0; i <= n; i++) {
      const E = i * h;
      const w = i === 0 || i === n ? 0.5 : 1;
      s += w * eckartP(E, vf, vr, nu) * Math.exp(-(E - vf) / kT);
    }
    const kappa = (s * h) / kT;
    return fin(kappa) && kappa > 0 ? kappa : 1;
  }

  /* ---------------- Geçiş durumu kuramı ---------------- */

  const ORDER_UNIT = { 1: '1/s', 2: 'L/(mol·s)', 3: 'L²/(mol²·s)' };

  /**
   * Geçiş durumu kuramıyla hız sabiti.
   * girdiler: [tür], gecis: tür, urunler: [tür] (Eckart için gerekir).
   * standart: 'gaz' (1 atm) ya da 'cozelti' (1 mol/L). tunel: 'yok' | 'wigner' | 'eckart'.
   */
  function tst({ girdiler = [], gecis, urunler = [], T = 298.15, tunel = 'wigner', standart = 'gaz', scale = 1, qrrho = false, pressure = 1 }) {
    if (!gecis) throw new Error('Geçiş durumu verilmedi');
    if (!girdiler.length) throw new Error('En az bir girdi türü gerekir');
    const opts = { scale, qrrho, pressure };
    const ts = gibbs(gecis, T, opts);
    const re = sumG(girdiler, T, opts);
    const dG = ts.G - re.G;                   // Eₕ
    const dH = ts.H - re.H;
    const dS = ts.S - re.S;
    const n = girdiler.length;
    // Standart derişim (mol/L): gazda c° = P/(RT), çözeltide 1 M
    const c0 = standart === 'cozelti' ? 1 : (num(pressure, 1) * ATM) / (R_J * T) / 1000;
    const nuIm = Math.abs(num(gecis.imag, 0));
    let kappa = 1;
    if (tunel === 'wigner') kappa = wigner(nuIm, T);
    else if (tunel === 'eckart') {
      const Vf = (ts.E0K - re.E0K) * HARTREE_KCAL;
      const pr = urunler.length ? sumG(urunler, T, opts) : null;
      const Vr = pr ? (ts.E0K - pr.E0K) * HARTREE_KCAL : null;
      kappa = Vr != null && Vr > 0 && Vf > 0 ? eckart({ Vf, Vr, nuIm, T }) : wigner(nuIm, T);
    }
    const k = kappa * ((BOLTZMANN * T) / PLANCK) * c0 ** (1 - n) * Math.exp((-dG * HARTREE_J * AVOGADRO) / (R_J * T));
    return {
      T, k, kappa, mertebe: n, birim: ORDER_UNIT[n] || `L^${n - 1}/(mol^${n - 1}·s)`,
      dG, dH, dS, dG_kcal: dG * HARTREE_KCAL, dH_kcal: dH * HARTREE_KCAL,
      dS_cal: dS * HARTREE_J * AVOGADRO / CAL, c0, tunel, nuIm,
    };
  }

  /** Sıcaklık listesi için k(T). */
  function curve(temps, args) {
    const out = [];
    for (const T of temps) {
      if (!(T > 0)) continue;
      try { out.push(tst({ ...args, T })); } catch { /* o sıcaklıkta hesaplanamadı */ }
    }
    return out;
  }

  /** Değişimsel kuram: yol üstündeki noktalardan en yüksek ΔG‡'yi seçer. */
  function cvt(points, args) {
    const rows = [];
    for (const p of points || []) {
      if (!p || !p.species) continue;
      try {
        const r = tst({ ...args, gecis: { ...p.species, imag: p.species.imag ?? args.gecis?.imag } });
        rows.push({ s: num(p.s, rows.length), ...r });
      } catch { /* bu nokta atlanır */ }
    }
    if (!rows.length) return null;
    const top = rows.reduce((a, b) => (b.dG > a.dG ? b : a));
    return { rows, top, k: top.k, s: top.s };
  }

  /* ---------------- Uydurmalar ---------------- */

  const lnPoints = (rows) => rows.filter((r) => r && r.T > 0 && r.k > 0);

  /** ln k = ln A − Ea/(R T). Ea kJ/mol ve kcal/mol. */
  function arrhenius(rows) {
    const pts = lnPoints(rows);
    if (pts.length < 2) return null;
    const f = M3D.Fit.linear(pts.map((r) => 1 / r.T), pts.map((r) => Math.log(r.k)));
    const Ea = (-f.a * R_J) / 1000;
    return { A: Math.exp(f.b), Ea_kJ: Ea, Ea_kcal: Ea / CAL, r2: f.r2, birim: pts[0].birim };
  }

  /** ln(k/T) = ln(kB/h) + ΔS‡/R − ΔH‡/(R T). */
  function eyring(rows) {
    const pts = lnPoints(rows);
    if (pts.length < 2) return null;
    const f = M3D.Fit.linear(pts.map((r) => 1 / r.T), pts.map((r) => Math.log(r.k / r.T)));
    const dH = (-f.a * R_J) / 1000;                                  // kJ/mol
    const dS = (f.b - Math.log(BOLTZMANN / PLANCK)) * R_J;           // J/(mol·K)
    return { dH_kJ: dH, dH_kcal: dH / CAL, dS_J: dS, dS_cal: dS / CAL, r2: f.r2 };
  }

  /** Birinci mertebe yarı ömür (s) ya da ikinci mertebede verilen başlangıç derişimiyle. */
  function halfLife(k, mertebe = 1, c0 = 1) {
    if (!(k > 0)) return null;
    if (mertebe === 1) return Math.LN2 / k;
    if (mertebe === 2) return c0 > 0 ? 1 / (k * c0) : null;
    return null;
  }

  /* ---------------- Durum sayımı ve RRKM ---------------- */

  /**
   * Beyer–Swinehart: harmonik titreşim durum yoğunluğu ρ(E) ve toplam sayı W(E).
   * freqs cm⁻¹, dE cm⁻¹, Emax cm⁻¹. ρ birimi 1/cm⁻¹.
   */
  function states(freqs, Emax, dE = 10) {
    const n = Math.max(1, Math.trunc(Emax / dE)) + 1;
    const g = new Float64Array(n);
    g[0] = 1;
    for (const f of (freqs || []).filter((v) => fin(v) && v > 0)) {
      const step = Math.round(f / dE);
      if (step < 1 || step >= n) continue;
      for (let i = step; i < n; i++) g[i] += g[i - step];
    }
    const rho = new Float64Array(n);
    const sum = new Float64Array(n);
    let acc = 0;
    for (let i = 0; i < n; i++) { rho[i] = g[i] / dE; acc += g[i]; sum[i] = acc; }
    return { rho, sum, dE, n, E: Array.from({ length: n }, (_, i) => i * dE) };
  }

  /**
   * Mikrokanonik RRKM hız sabiti: k(E) = σ·W‡(E−E₀)/(h·ρ(E)).
   * freqs: tepkiyen türün frekansları, freqsTS: geçiş durumunun (sanal hariç), E0: engel (cm⁻¹).
   */
  function rrkm({ freqs, freqsTS, E0, sigma = 1, dE = 10, Emax = null }) {
    const top = num(Emax, num(E0, 0) + 20000);
    const a = states(freqs, top, dE);
    const b = states(freqsTS, top, dE);
    const shift = Math.round(num(E0, 0) / dE);
    const hz = LIGHT * 100;              // cm⁻¹ → s⁻¹ çarpanı (1/h ile birlikte)
    const out = [];
    for (let i = 0; i < a.n; i++) {
      const j = i - shift;
      if (j < 0) { out.push({ E: i * dE, k: 0 }); continue; }
      const w = b.sum[j];
      const r = a.rho[i];
      out.push({ E: i * dE, k: r > 0 ? (sigma * w * hz) / r : 0 });
    }
    return { rows: out, dE, E0: num(E0, 0) };
  }

  /* ---------------- Kinetik model ---------------- */

  const RE_LINE = /^\s*(.+?)\s*(<=>|<->|=>|->)\s*(.*?)\s*(?:;\s*(.*))?$/;

  /** "2A + B -> C ; k=1e3, kr=2" satırlarını modele çevirir. */
  function parseModel(text) {
    const species = [];
    const index = new Map();
    const reactions = [];
    const errors = [];
    const side = (s) => {
      const out = {};
      for (const part of String(s || '').split('+')) {
        const t = part.trim();
        if (!t) continue;
        const m = /^(\d+(?:[.,]\d+)?)?\s*([A-Za-z][\w'’*+-]*)$/.exec(t);
        if (!m) { errors.push(`Anlaşılmayan tür: "${t}"`); continue; }
        const name = m[2];
        const coef = m[1] ? Number(String(m[1]).replace(',', '.')) : 1;
        out[name] = (out[name] || 0) + coef;
        if (!index.has(name)) { index.set(name, species.length); species.push(name); }
      }
      return out;
    };
    const lines = String(text || '').split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.replace(/(^|\s)(#|\/\/).*$/, '').trim();
      if (!line) continue;
      const m = RE_LINE.exec(line);
      if (!m) { errors.push(`Anlaşılmayan satır: "${line}"`); continue; }
      const rx = { reactants: side(m[1]), products: side(m[3]), k: 1, kr: 0, reversible: m[2] === '<=>' || m[2] === '<->', label: line };
      for (const kv of String(m[4] || '').split(/[,;]/)) {
        const p = /^\s*(k|kr|kgeri)\s*=\s*([-\d.eE+]+)\s*$/.exec(kv);
        if (p) { const v = Number(p[2]); if (fin(v)) { if (p[1] === 'k') rx.k = v; else rx.kr = v; } }
      }
      if (!Object.keys(rx.reactants).length && !Object.keys(rx.products).length) continue;
      reactions.push(rx);
    }
    return { species, reactions, errors };
  }

  /** Her tepkimenin anlık hızı (kütle etkisi yasası). */
  function rates(model, conc) {
    return model.reactions.map((rx) => {
      let f = rx.k;
      for (const [s, n] of Object.entries(rx.reactants)) f *= Math.max(0, num(conc[s], 0)) ** n;
      let b = 0;
      if (rx.reversible && rx.kr) {
        b = rx.kr;
        for (const [s, n] of Object.entries(rx.products)) b *= Math.max(0, num(conc[s], 0)) ** n;
      }
      return f - b;
    });
  }

  /** dc/dt vektörü (model.species sırasında). */
  function derivs(model, c) {
    const conc = {};
    model.species.forEach((s, i) => { conc[s] = c[i]; });
    const r = rates(model, conc);
    const d = new Array(model.species.length).fill(0);
    model.reactions.forEach((rx, j) => {
      for (const [s, n] of Object.entries(rx.reactants)) d[model.species.indexOf(s)] -= n * r[j];
      for (const [s, n] of Object.entries(rx.products)) d[model.species.indexOf(s)] += n * r[j];
    });
    return d;
  }

  /** Sayısal Jacobian (merkezî fark); katı sistemlerde örtük adım için. */
  function jacobian(model, c) {
    const n = c.length;
    const J = Array.from({ length: n }, () => new Array(n).fill(0));
    const f0 = derivs(model, c);
    for (let j = 0; j < n; j++) {
      const h = Math.max(1e-10, Math.abs(c[j]) * 1e-6);
      const cp = c.slice();
      cp[j] += h;
      const f1 = derivs(model, cp);
      for (let i = 0; i < n; i++) J[i][j] = (f1[i] - f0[i]) / h;
    }
    return J;
  }

  /** A·x = b (kısmi pivotlu eleme). */
  function solveLin(A, b) {
    const n = b.length;
    const M = A.map((row, i) => [...row, b[i]]);
    for (let col = 0; col < n; col++) {
      let p = col;
      for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[p][col])) p = r;
      if (Math.abs(M[p][col]) < 1e-14) return null;
      [M[col], M[p]] = [M[p], M[col]];
      for (let r = 0; r < n; r++) {
        if (r === col) continue;
        const f = M[r][col] / M[col][col];
        if (!f) continue;
        for (let k = col; k <= n; k++) M[r][k] -= f * M[col][k];
      }
    }
    return M.map((row, i) => row[n] / M[i][i]);
  }

  /** Bir örtük Euler adımı (Newton ile); katı sistemlerde kararlıdır. */
  function stepImplicit(model, c, dt) {
    const n = c.length;
    let x = c.slice();
    for (let it = 0; it < 12; it++) {
      const f = derivs(model, x);
      const g = x.map((v, i) => v - c[i] - dt * f[i]);
      const J = jacobian(model, x);
      const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0) - dt * J[i][j]));
      const dx = solveLin(A, g.map((v) => -v));
      if (!dx) return null;
      let big = 0;
      for (let i = 0; i < n; i++) { x[i] += dx[i]; big = Math.max(big, Math.abs(dx[i])); }
      x = x.map((v) => (v < 0 && v > -1e-12 ? 0 : v));
      if (big < 1e-12) break;
    }
    return x;
  }

  /**
   * Derişim–zaman çözümü. c0: { tür: derişim }. Adım, yerel hata ölçütüyle (adım ikileme) ayarlanır.
   * @returns {{ t:number[], c:number[][], species:string[], steps:number }}
   */
  function simulate(model, { c0 = {}, tEnd = 1, points = 200, rtol = 1e-5, atol = 1e-12, maxSteps = 200000 } = {}) {
    if (!model || !model.species.length) throw new Error('Model boş');
    if (!(tEnd > 0)) throw new Error('Süre sıfırdan büyük olmalı');
    const sp = model.species;
    let c = sp.map((s) => Math.max(0, num(c0[s], 0)));
    const nOut = Math.max(2, Math.trunc(points));
    const outT = Array.from({ length: nOut }, (_, i) => (i * tEnd) / (nOut - 1));
    const outC = [c.slice()];
    let t = 0;
    let dt = tEnd / (nOut * 10);
    let steps = 0;
    for (let oi = 1; oi < nOut; oi++) {
      const target = outT[oi];
      while (t < target - 1e-15) {
        if (steps++ > maxSteps) throw new Error('Çözüm çok fazla adım gerektirdi; süreyi ya da modeli küçültün');
        const h = Math.min(dt, target - t);
        const one = stepImplicit(model, c, h);
        const halfA = stepImplicit(model, c, h / 2);
        const two = halfA ? stepImplicit(model, halfA, h / 2) : null;
        if (!one || !two) { dt = h / 4; if (!(dt > 1e-18 * tEnd)) throw new Error('Çözüm kararsız'); continue; }
        let err = 0;
        for (let i = 0; i < c.length; i++) {
          const sc = atol + rtol * Math.max(Math.abs(two[i]), Math.abs(c[i]));
          err = Math.max(err, Math.abs(two[i] - one[i]) / sc);
        }
        if (err <= 1 || h <= 1e-15 * tEnd) {
          // Richardson: örtük Euler birinci mertebe olduğundan 2·(yarım adım) − (tam adım) ikinci mertebedir
          c = two.map((v, i) => Math.max(0, 2 * v - one[i]));
          t += h;
          dt = Math.min(tEnd, h * Math.min(4, Math.max(0.3, 0.9 / Math.max(err, 1e-6))));
        } else {
          dt = h * Math.max(0.1, 0.9 / err);
        }
      }
      outC.push(c.slice());
    }
    return { t: outT, c: outC, species: sp, steps };
  }

  /** Son andaki normalleştirilmiş duyarlılık: d ln c_i / d ln k_j (merkezî fark). */
  function sensitivity(model, opts = {}) {
    const base = simulate(model, opts);
    const last = base.c[base.c.length - 1];
    const out = [];
    model.reactions.forEach((rx, j) => {
      if (!(rx.k > 0)) { out.push({ reaction: rx.label, values: model.species.map(() => 0) }); return; }
      const d = 0.05;
      const up = { ...model, reactions: model.reactions.map((r, i) => (i === j ? { ...r, k: r.k * (1 + d) } : r)) };
      const dn = { ...model, reactions: model.reactions.map((r, i) => (i === j ? { ...r, k: r.k * (1 - d) } : r)) };
      const a = simulate(up, opts).c.slice(-1)[0];
      const b = simulate(dn, opts).c.slice(-1)[0];
      out.push({
        reaction: rx.label,
        values: model.species.map((s, i) => {
          const c = last[i];
          if (!(c > 0)) return 0;
          return ((a[i] - b[i]) / c) / (2 * d);
        }),
      });
    });
    return { species: model.species, rows: out };
  }

  /** Verilen derişimde tepkime akıları (hız ve payı). */
  function flux(model, conc) {
    const r = rates(model, conc);
    const tot = r.reduce((s, v) => s + Math.abs(v), 0);
    return model.reactions.map((rx, j) => ({ reaction: rx.label, rate: r[j], share: tot > 0 ? Math.abs(r[j]) / tot : 0 }));
  }

  /** Model hız sabitlerini deneysel eğriye uydurur (basit Gauss–Newton/çizgi arama). */
  function fitRates(model, data, { vary = null, c0 = {}, iterations = 30, ...rest } = {}) {
    const idx = vary && vary.length ? vary.slice() : model.reactions.map((_, i) => i);
    const obs = data.rows || [];
    if (!obs.length) throw new Error('Deneysel nokta yok');
    const tEnd = Math.max(...obs.map((p) => p.t));
    const si = model.species.indexOf(data.species);
    if (si < 0) throw new Error(`"${data.species}" modelde yok`);
    const run = (ks) => {
      const m = { ...model, reactions: model.reactions.map((r, i) => (idx.includes(i) ? { ...r, k: Math.exp(ks[idx.indexOf(i)]) } : r)) };
      const s = simulate(m, { ...rest, c0, tEnd, points: 200 });
      return obs.map((p) => {
        let j = 0;
        while (j < s.t.length - 1 && s.t[j + 1] < p.t) j++;
        const t0 = s.t[j]; const t1 = s.t[Math.min(j + 1, s.t.length - 1)];
        const y0 = s.c[j][si]; const y1 = s.c[Math.min(j + 1, s.c.length - 1)][si];
        const w = t1 > t0 ? (p.t - t0) / (t1 - t0) : 0;
        return y0 + w * (y1 - y0);
      });
    };
    const sse = (ks) => run(ks).reduce((a, y, i) => a + (y - obs[i].c) ** 2, 0);
    let ks = idx.map((i) => Math.log(Math.max(1e-12, model.reactions[i].k)));
    let best = sse(ks);
    for (let it = 0; it < iterations; it++) {
      let moved = false;
      for (let p = 0; p < ks.length; p++) {
        for (const step of [0.4, 0.1, 0.02]) {
          for (const dir of [1, -1]) {
            const trial = ks.slice();
            trial[p] += dir * step;
            const v = sse(trial);
            if (v < best - 1e-18) { best = v; ks = trial; moved = true; }
          }
        }
      }
      if (!moved) break;
    }
    const ssTot = obs.reduce((a, p) => a + (p.c - obs.reduce((s, q) => s + q.c, 0) / obs.length) ** 2, 0);
    return {
      k: idx.map((i, p) => ({ index: i, label: model.reactions[i].label, k: Math.exp(ks[p]) })),
      sse: best, r2: ssTot > 0 ? 1 - best / ssTot : null, fit: run(ks),
    };
  }

  const api = {
    CONST: { PLANCK, BOLTZMANN, AVOGADRO, LIGHT, HARTREE_J, HARTREE_KCAL, R_J, CM_J, ATM, CAL },
    ORDER_UNIT,
    gibbs, tst, curve, cvt, wigner, eckart, eckartP, arrhenius, eyring, halfLife,
    states, rrkm, parseModel, rates, derivs, jacobian, simulate, sensitivity, flux, fitRates, solveLin,
  };
  M3D.Kinetics = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
