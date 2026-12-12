/*
 * Hesap kurulum modeli: varsayılanlar, molekülden kurulum, doğrulama, maliyet tahmini, iş tanımı ve şablonlar.
 *
 * Arayüzden bağımsızdır (DOM kullanmaz); birim testleri doğrudan bu modülü sınar.
 *
 * Model alanları:
 *   jobType  'sp' | 'opt'
 *   method   CalcData.METHODS anahtarı
 *   xc, disp, basis, ref       HF/DFT için
 *   charge, mult
 *   convergence, maxcycles     iyileştirme
 *   scf {conv, maxcycle, levelshift, soscf, smearing}, grid, df, guess   HF/DFT gelişmiş
 *   etemp                      GFN elektron sıcaklığı (K)
 *   forces                     tek noktada kuvvetler
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const D = () => M3D.CalcData || (typeof require === 'function' ? require('./calc-data.js') : null);

  const AB = new Set(['hf', 'dft']);
  const isAb = (m) => AB.has(m);
  const family = (m) => (D().METHOD[m] ? D().METHOD[m].family : null);

  const NBF_WARN = 600;
  const NBF_MAX = 2000;
  const AB_ATOMS_WARN = 150;
  const CLASH = 0.5; // Å — bundan yakın iki atom büyük olasılıkla yanlış yerleştirilmiş

  function defaultModel() {
    return {
      jobType: 'opt', method: 'gfn2',
      xc: 'b3lyp', disp: 'd3bj', basis: 'def2-svp', ref: 'auto',
      charge: 0, mult: 1,
      convergence: 'normal', maxcycles: 200,
      scf: { conv: 'normal', maxcycle: 128, levelshift: 0, soscf: false, smearing: 0 },
      grid: 3, df: null, guess: 'auto',
      etemp: 300, forces: false,
    };
  }

  /** Görüntüleyici atomlarından hesap molekülü: [[el, x, y, z]] (Å). */
  function fromAtoms(atoms, o = {}) {
    const out = [];
    for (const a of atoms || []) {
      const el = normSymbol(a.elem || a.el || a[0]);
      const x = Number(a.x != null ? a.x : a[1]);
      const y = Number(a.y != null ? a.y : a[2]);
      const z = Number(a.z != null ? a.z : a[3]);
      if (!el || ![x, y, z].every(Number.isFinite)) continue;
      out.push([el, +x.toFixed(6), +y.toFixed(6), +z.toFixed(6)]);
    }
    const charge = Number.isInteger(Number(o.charge)) ? Number(o.charge) : 0;
    const mol = { atoms: out, charge, title: String(o.title || '').slice(0, 200) };
    const n = electrons(mol.atoms.map((a) => a[0]), charge);
    mol.mult = n != null && n % 2 === 1 ? 2 : 1;
    return mol;
  }

  /** 'CL' / 'cl' / 'Cl' → 'Cl'; bilinmeyen → ilk harfi büyük haliyle döner (doğrulama yakalar). */
  function normSymbol(s) {
    const t = String(s || '').trim();
    if (!t) return '';
    return t[0].toUpperCase() + t.slice(1).toLowerCase();
  }

  /** Toplam elektron sayısı (yük düşülmüş); bilinmeyen element varsa null. ECP çekirdek elektronları çift olduğundan pariteyi değiştirmez. */
  function electrons(symbols, charge = 0) {
    const Z = D().Z;
    let n = 0;
    for (const s of symbols) {
      if (!Z[s]) return null;
      n += Z[s];
    }
    return n - (Number(charge) || 0);
  }

  function formula(symbols) {
    const c = {};
    for (const s of symbols) c[s] = (c[s] || 0) + 1;
    const keys = Object.keys(c);
    const order = c.C ? ['C', 'H', ...keys.filter((k) => k !== 'C' && k !== 'H').sort()] : keys.sort();
    return order.filter((k) => c[k]).map((k) => k + (c[k] > 1 ? c[k] : '')).join('');
  }

  /** Okunur yöntem satırı (sürücüdeki level.label ile aynı). */
  function methodLabel(m) {
    const d = D();
    if (!m) return '';
    let name;
    if (m.method === 'dft') name = (d.FUNCTIONAL[m.xc] || { label: String(m.xc || '').toUpperCase() }).label;
    else if (m.method === 'hf') name = 'HF';
    else name = (d.METHOD[m.method] || { label: String(m.method || '').toUpperCase() }).label;
    if (isAb(m.method)) {
      if (m.disp && m.disp !== 'none') name += '-' + (d.DISP_LABEL[m.disp] || m.disp);
      if (m.ref === 'u' || m.ref === 'ro') name = m.ref.toUpperCase() + name;
      name += '/' + basisLabel(m.basis);
    }
    return name;
  }

  function basisLabel(b) {
    const row = D().BASIS[String(b || '').toLowerCase()];
    return row ? row.label : String(b || '');
  }

  /** Uygulanan dispersiyon: fonksiyonel izin vermiyorsa ilk izinli olana düşer. */
  function allowedDisp(m) {
    if (m.method === 'hf') return ['none', 'd3zero', 'd3bj', 'd4'];
    if (m.method !== 'dft') return ['none'];
    const f = D().FUNCTIONAL[m.xc];
    return f ? f.disp.slice() : ['none', 'd3zero', 'd3bj', 'd4'];
  }

  /**
   * Doğrulama. Hatalar Başlat'ı kapatır, uyarılar yalnızca bilgi verir.
   * @returns {{errors:{code,msg,fix?}[], warnings:{code,msg}[], nel:number|null, nbf:number|null, natoms:number, shell:'closed'|'open'}}
   */
  function validate(model, mol) {
    const d = D();
    const errors = [];
    const warnings = [];
    const atoms = (mol && mol.atoms) || [];
    const syms = atoms.map((a) => a[0]);
    const natoms = atoms.length;
    const res = { errors, warnings, nel: null, nbf: null, natoms, shell: 'closed' };
    if (!natoms) {
      errors.push({ code: 'E_INPUT', msg: 'Hesaplanacak molekül yok. Önce sahneye bir molekül yükleyin.' });
      return res;
    }
    const unknown = [...new Set(syms.filter((s) => !d.Z[s]))];
    if (unknown.length) {
      errors.push({ code: 'E_INPUT', msg: `Tanınmayan element: ${unknown.join(', ')}` });
      return res;
    }
    const meth = d.METHOD[model.method];
    if (!meth) {
      errors.push({ code: 'E_UNSUP', msg: 'Yöntem seçilmedi' });
      return res;
    }
    if (!d.JOB[model.jobType]) errors.push({ code: 'E_UNSUP', msg: 'İş türü seçilmedi' });

    // Yük ve çokluk
    const charge = Number(model.charge);
    const mult = Number(model.mult);
    if (!Number.isInteger(charge) || Math.abs(charge) > 50) errors.push({ code: 'E_INPUT', msg: 'Yük bir tam sayı olmalıdır' });
    if (!Number.isInteger(mult) || mult < 1 || mult > 20) errors.push({ code: 'E_INPUT', msg: 'Çokluk 1 ile 20 arasında bir tam sayı olmalıdır' });
    const nel = electrons(syms, Number.isInteger(charge) ? charge : 0);
    res.nel = nel;
    if (nel != null && Number.isInteger(mult) && mult >= 1) {
      const unpaired = mult - 1;
      if (nel <= 0) errors.push({ code: 'E_MULT', msg: 'Bu yükle molekülde elektron kalmıyor' });
      else if (unpaired > nel) errors.push({ code: 'E_MULT', msg: `${nel} elektronla çokluk en çok ${nel + 1} olabilir` });
      else if ((nel - unpaired) % 2 !== 0) {
        const fix = nel % 2 ? 'çift bir sayı (2, 4…)' : 'tek bir sayı (1, 3…)';
        errors.push({ code: 'E_MULT', msg: `Elektron sayısı ${nel} (${nel % 2 ? 'tek' : 'çift'}); çokluk ${fix} olmalıdır`, fix: { mult: nel % 2 ? 2 : 1 } });
      }
      if (unpaired > 0) res.shell = 'open';
    }

    // Element kapsamı
    if (isAb(model.method)) {
      if (!model.basis) errors.push({ code: 'E_INPUT', msg: 'Temel set seçilmedi' });
      else {
        const miss = d.basisMissing(String(model.basis).toLowerCase(), syms);
        if (miss.length) {
          errors.push({ code: 'E_BASIS', msg: `${basisLabel(model.basis)} şu elementleri içermiyor: ${miss.join(', ')}`, fix: { basis: 'def2-svp' } });
        }
      }
    } else {
      const miss = d.methodMissing(model.method, syms);
      if (miss.length) {
        const lan = miss.some((s) => d.LANTH.has(s));
        errors.push({
          code: 'E_UNSUP',
          msg: `${meth.label} şu elementler için parametre içermiyor: ${miss.join(', ')}`
            + (lan ? ' (lantanitlerde yalnızca GFN ailesi ya da def2 temel setli DFT kullanılabilir)' : ''),
          fix: { method: lan ? 'gfn2' : 'pm7' },
        });
      }
    }

    // Boyut sınırları
    if (meth.maxAtoms && natoms > meth.maxAtoms) {
      errors.push({ code: 'E_UNSUP', msg: `${meth.label} en çok ${meth.maxAtoms.toLocaleString('tr-TR')} atomlu yapılar için; bu yapıda ${natoms.toLocaleString('tr-TR')} atom var`, fix: { method: 'gfnff' } });
    }
    if (isAb(model.method) && model.basis) {
      const nbf = d.basisFunctions(String(model.basis).toLowerCase(), syms);
      res.nbf = nbf;
      if (nbf != null && nbf > NBF_MAX) {
        errors.push({ code: 'E_UNSUP', msg: `Temel fonksiyon sayısı ${nbf} — bu bilgisayarda en çok ${NBF_MAX}. Daha küçük bir temel set ya da yarı-ampirik yöntem seçin.`, fix: { method: 'gfn2' } });
      } else if (nbf != null && nbf > NBF_WARN) {
        warnings.push({ code: 'W_SIZE', msg: `${nbf} temel fonksiyon: hesap uzun sürebilir ve çok bellek kullanabilir` });
      }
      if (natoms > AB_ATOMS_WARN) warnings.push({ code: 'W_SIZE', msg: `${natoms} atomlu yapılarda önce GFN2 ile ön iyileştirme önerilir` });
      if (d.basisHasEcp(String(model.basis).toLowerCase(), syms)) {
        warnings.push({ code: 'W_ECP', msg: 'Ağır elementlerde iç kabuk elektronları yerine etkin çekirdek potansiyeli kullanılır' });
      }
    }

    // Fonksiyonel ve dispersiyon
    if (model.method === 'dft') {
      const xc = String(model.xc || '').trim().toLowerCase();
      if (!xc) errors.push({ code: 'E_INPUT', msg: 'DFT fonksiyoneli seçilmedi' });
      else if (!/^[a-z0-9_,+\-*. ]{1,80}$/.test(xc)) errors.push({ code: 'E_INPUT', msg: 'Fonksiyonel adı geçersiz karakter içeriyor' });
      else if (!d.FUNCTIONAL[xc]) warnings.push({ code: 'W_XC', msg: `"${xc}" listede yok; motor bu adı tanımazsa hesap başlarken hata verir` });
      const ok = allowedDisp({ method: 'dft', xc });
      const f = d.FUNCTIONAL[xc];
      if (f && f.builtin && model.disp && model.disp !== 'none') {
        errors.push({ code: 'E_INPUT', msg: `${f.label}: ${d.BUILTIN_NOTE[f.builtin]}; ayrıca dispersiyon eklenemez`, fix: { disp: 'none' } });
      } else if (model.disp && !ok.includes(model.disp)) {
        errors.push({ code: 'E_INPUT', msg: `${f ? f.label : xc} için ${d.DISP_LABEL[model.disp] || model.disp} parametresi yok`, fix: { disp: ok.includes('d3bj') ? 'd3bj' : ok[0] } });
      }
    }
    if (isAb(model.method)) {
      if (model.ref === 'r' && res.shell === 'open') {
        errors.push({ code: 'E_MULT', msg: 'Açık kabukta kısıtlı (R) referans kullanılamaz; kısıtsız (U) ya da kısıtlı açık kabuk (RO) seçin', fix: { ref: 'u' } });
      }
    }
    if (model.method === 'gfnff' && res.shell === 'open') {
      warnings.push({ code: 'W_SPIN', msg: 'GFN-FF eşleşmemiş elektronları hesaba katmaz; açık kabuklu yapılarda GFN2 önerilir' });
    }
    if (model.jobType === 'opt') {
      const mc = Number(model.maxcycles);
      if (!Number.isInteger(mc) || mc < 1 || mc > 2000) errors.push({ code: 'E_INPUT', msg: 'En çok döngü 1 ile 2000 arasında olmalıdır' });
      if (natoms === 1) errors.push({ code: 'E_INPUT', msg: 'Tek atomun geometrisi iyileştirilemez; tek nokta enerji seçin', fix: { jobType: 'sp' } });
    }

    // Çakışan atomlar (büyük yapılarda ızgara ile)
    const clash = findClash(atoms);
    if (clash) warnings.push({ code: 'W_CLASH', msg: `${clash[0] + 1}. ve ${clash[1] + 1}. atomlar ${clash[2].toFixed(2)} Å ile çok yakın; yapıyı denetleyin` });
    return res;
  }

  function findClash(atoms) {
    if (atoms.length < 2 || atoms.length > 20000) return null;
    const cell = 1.0;
    const grid = new Map();
    const key = (i, j, k) => `${i},${j},${k}`;
    for (let n = 0; n < atoms.length; n++) {
      const a = atoms[n];
      const i = Math.floor(a[1] / cell);
      const j = Math.floor(a[2] / cell);
      const k = Math.floor(a[3] / cell);
      for (let di = -1; di <= 1; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          for (let dk = -1; dk <= 1; dk++) {
            const list = grid.get(key(i + di, j + dj, k + dk));
            if (!list) continue;
            for (const m of list) {
              const b = atoms[m];
              const r = Math.hypot(a[1] - b[1], a[2] - b[2], a[3] - b[3]);
              if (r < CLASH) return [m, n, r];
            }
          }
        }
      }
      const kk = key(i, j, k);
      if (!grid.has(kk)) grid.set(kk, []);
      grid.get(kk).push(n);
    }
    return null;
  }

  /* ---------- Maliyet tahmini ----------
   * Ölçümler (2026-12-12, 4 iş parçacığı; süreç açılışı ~0,5–1 sn):
   *   benzen (12 atom, def2-SVP 114 temel fonksiyon): B3LYP-D3(BJ) SP 12,4 sn · HF SP 1,6 sn · GFN2 SP 1,1 sn ·
   *     GFN2 iyileştirme 1,8 sn · GFN-FF iyileştirme 2,0 sn · PM7 iyileştirme 1,9 sn
   *   su (def2-SVP 24 temel fonksiyon): B3LYP-D3(BJ) SP 2,9 sn, iyileştirme 10,1 sn (4 döngü) · HF SP 0,7 sn,
   *     iyileştirme 0,8 sn · GFN2 SP 0,5 sn, iyileştirme 0,6 sn
   * Model: SP = sabit + t0·(boyut/n0)^p; iyileştirme döngüsü = döngü sabiti + 0,95·ölçeklenen kısım
   * (DFT'de ızgara üzerinde gradyanın sabit maliyeti büyüktür).
   */
  const STARTUP_S = 0.8;
  const CAL = {
    ff: { fixed: 0.05, t0: 0.02, n0: 12, p: 1.3, cyc: 0.01 },
    tb: { fixed: 0.05, t0: 0.08, n0: 12, p: 2.2, cyc: 0.01 },
    nddo: { fixed: 0.05, t0: 0.08, n0: 12, p: 2.4, cyc: 0.01 },
    hf: { fixed: 0.1, t0: 0.5, n0: 114, p: 3.0, cyc: 0.03 },
    dft: { fixed: 2.2, t0: 10.2, n0: 114, p: 2.7, cyc: 1.2 },
  };

  /** Yoğunluk uydurma: null → kendiliğinden (DFT'de açık, HF'de kapalı; sürücünün varsayılanı). */
  function useDf(model) {
    return model.df == null ? model.method === 'dft' : !!model.df;
  }

  function calKey(method) {
    if (method === 'hf') return 'hf';
    if (method === 'dft') return 'dft';
    return family(method) || 'tb';
  }

  /** Tipik iyileştirme döngüsü sayısı (iyi bir başlangıç geometrisinden; döngü sınırıyla kırpılır). */
  function optCycles(natoms, maxcycles) {
    const c = Math.round(4 + Math.sqrt(Math.max(1, natoms)));
    return Math.max(1, Math.min(Number(maxcycles) || 200, c));
  }

  /**
   * @param {object} model
   * @param {{atoms:any[]}} mol
   * @param {{threads?:number, memMB?:number, scale?:object}} [res]  scale: {aile: çarpan} (geçmiş sürelerden)
   * @returns {{seconds:number, low:number, high:number, memMB:number, nbf:number|null, cycles:number|null, outOfCore:boolean}|null}
   */
  function estimate(model, mol, res = {}) {
    const d = D();
    const atoms = (mol && mol.atoms) || [];
    if (!atoms.length || !d.METHOD[model.method]) return null;
    const syms = atoms.map((a) => a[0]);
    const threads = Math.max(1, Number(res.threads) || 4);
    const k = calKey(model.method);
    const c = CAL[k];
    let size;
    let nbf = null;
    if (isAb(model.method)) {
      nbf = d.basisFunctions(String(model.basis || '').toLowerCase(), syms);
      if (nbf == null) return null;
      size = nbf;
    } else {
      size = atoms.length;
    }
    let scaled = c.t0 * Math.pow(size / c.n0, c.p);
    // Paralel ölçeklenme: ab initio iyi, yarı-ampirik zayıf
    scaled *= Math.pow(4 / threads, isAb(model.method) ? 0.8 : 0.4);
    if (model.method === 'dft' && d.FUNCTIONAL[model.xc]) {
      const rung = d.FUNCTIONAL[model.xc].rung;
      if (rung === 'meta-GGA') scaled *= 1.3;
      if (rung === 'Aralık ayrımlı hibrit') scaled *= 1.5;
      if (rung === 'GGA' || rung === 'LDA') scaled *= 0.6; // yoğunluk uydurmalı Coulomb, tam değiş-tokuş yok
      if (/-v$/.test(model.xc)) scaled *= 1.3; // VV10
    }
    if (model.method === 'dft' && !useDf(model)) scaled *= 1.6;
    if (isAb(model.method) && model.ref !== 'r' && (Number(model.mult) > 1 || model.ref === 'u')) scaled *= 1.8;
    let total = c.fixed + scaled * (model.forces && model.jobType === 'sp' ? 1.35 : 1);
    let cycles = null;
    if (model.jobType === 'opt') {
      cycles = optCycles(atoms.length, model.maxcycles);
      // İlk döngü tam SCF + gradyan; sonrakiler önceki yoğunluktan başlar
      total = c.fixed + scaled * 1.35 + (cycles - 1) * (c.cyc + 0.95 * scaled);
    }
    // Bu bilgisayardaki geçmiş hesaplardan ölçek (açılış süresi hariç bütün hesap kısmına)
    const scale = res.scale && Number.isFinite(res.scale[k]) ? res.scale[k] : 1;
    total *= scale;
    const seconds = STARTUP_S + total;
    // Bellek
    let memMB;
    let outOfCore = false;
    const limit = Number(res.memMB) || 0;
    if (isAb(model.method)) {
      memMB = 300 + (nbf * nbf * 8 * 60) / 1e6;
      if (useDf(model)) memMB += (3 * nbf * nbf * nbf * 8) / 1e6; // yoğunluk uydurma 3 indisli tensörü
      if (limit && memMB > limit) { outOfCore = true; memMB = limit; }
    } else {
      const n = atoms.length;
      memMB = 120 + (n * n * 8 * (k === 'ff' ? 4 : 40)) / 1e6;
    }
    return { seconds, low: STARTUP_S + total * 0.5, high: STARTUP_S + total * 2.2, memMB: Math.round(memMB), nbf, cycles, outOfCore };
  }

  /**
   * Geçmiş hesaplardan aile başına ölçek çarpanı (gerçek / tahmini sürenin ortancası, 0,25–4 arası).
   * rows: qm.list() satırları + kurulum modeli ve molekül bilgisi {model, natoms|mol, seconds, threads}
   */
  function calibrate(rows) {
    const by = {};
    for (const r of rows || []) {
      if (!r || !r.model || !(r.seconds > 0) || !r.mol) continue;
      const e = estimate(r.model, r.mol, { threads: r.threads });
      if (!e || e.seconds <= STARTUP_S) continue;
      const ratio = Math.max(0.01, r.seconds - STARTUP_S) / (e.seconds - STARTUP_S);
      const k = calKey(r.model.method);
      (by[k] = by[k] || []).push(ratio);
    }
    const out = {};
    for (const [k, list] of Object.entries(by)) {
      if (list.length < 2) continue;
      list.sort((a, b) => a - b);
      const med = list[Math.floor(list.length / 2)];
      out[k] = Math.max(0.25, Math.min(4, med));
    }
    return out;
  }

  /** "≈ 2 dk · 1,2 GB · 114 TF" */
  function estimateText(est) {
    const U = M3D.QMUnits;
    if (!est) return '';
    const parts = [`≈ ${U.duration(est.seconds)}`];
    parts.push(est.memMB >= 1000 ? `${U.fmt(est.memMB / 1024, 1)} GB` : `${Math.max(10, Math.round(est.memMB / 10) * 10)} MB`);
    if (est.nbf != null) parts.push(`${est.nbf} TF`);
    return parts.join(' · ');
  }

  /* ---------- İş tanımı ---------- */
  function levelOf(model) {
    if (!isAb(model.method)) return { method: model.method };
    const s = model.scf || {};
    const lv = {
      method: model.method,
      basis: String(model.basis).toLowerCase(),
      disp: model.disp || 'none',
      ref: model.ref || 'auto',
      df: useDf(model),
      grid: clampInt(model.grid, 0, 9, 3),
      guess: model.guess || 'auto',
      scf: {
        conv: s.conv || 'normal',
        maxcycle: clampInt(s.maxcycle, 1, 1000, 128),
        levelshift: clampNum(s.levelshift, 0, 2, 0),
        soscf: !!s.soscf,
        smearing: clampNum(s.smearing, 0, 20000, 0),
      },
    };
    if (model.method === 'dft') lv.xc = String(model.xc).trim().toLowerCase();
    return lv;
  }

  function optionsOf(model) {
    const o = {};
    if (model.jobType === 'opt') {
      o.convergence = model.convergence || 'normal';
      o.maxcycles = clampInt(model.maxcycles, 1, 2000, 200);
    }
    if (model.jobType === 'sp' && model.forces) o.forces = true;
    if (family(model.method) === 'tb') o.etemp = clampNum(model.etemp, 0, 50000, 300);
    return o;
  }

  /** qm.submit'e giden iş tanımı. */
  function buildSpec(model, mol, extra = {}) {
    const title = String(extra.title || mol.title || formula(mol.atoms.map((a) => a[0])) || 'Hesap').slice(0, 200);
    const step = { type: model.jobType, level: levelOf(model), options: optionsOf(model) };
    return {
      title,
      molecule: { atoms: mol.atoms.map((a) => [a[0], a[1], a[2], a[3]]), charge: Number(model.charge) || 0, mult: Number(model.mult) || 1 },
      steps: [step],
      label: methodLabel(model),
      jobType: model.jobType,
      setup: pickSetup(model),
      ...(extra.force ? { force: true } : {}),
    };
  }

  function clampInt(v, a, b, def) {
    const n = Number(v);
    return Number.isInteger(n) ? Math.max(a, Math.min(b, n)) : def;
  }
  function clampNum(v, a, b, def) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : def;
  }

  /* ---------- Şablonlar ---------- */
  const SETUP_KEYS = ['jobType', 'method', 'xc', 'disp', 'basis', 'ref', 'convergence', 'maxcycles', 'scf', 'grid', 'df', 'guess', 'etemp', 'forces'];

  /** Şablona yazılacak alanlar (yük, çokluk ve molekül şablona girmez). */
  function pickSetup(model) {
    const out = {};
    for (const k of SETUP_KEYS) {
      if (model[k] === undefined) continue;
      out[k] = k === 'scf' ? { ...model[k] } : model[k];
    }
    return out;
  }

  /** Şablonu modele uygular; yalnızca tanınan alanlar alınır, ötekiler varsayılanda kalır. */
  function applyTemplate(model, tpl) {
    const def = defaultModel();
    const s = (tpl && tpl.setup) || {};
    const next = { ...model };
    for (const k of SETUP_KEYS) {
      if (k === 'scf') next.scf = { ...def.scf, ...(s.scf || {}) };
      else next[k] = s[k] !== undefined ? s[k] : def[k];
    }
    if (next.method === 'dft' && D().FUNCTIONAL[next.xc] && !allowedDisp(next).includes(next.disp)) next.disp = D().FUNCTIONAL[next.xc].defDisp;
    return next;
  }

  /** Kullanıcı şablonu kaydını denetler ve temizler (dosyadan okunan veri güvenilmez). */
  function cleanUserTemplate(t) {
    if (!t || typeof t !== 'object') return null;
    const name = String(t.name || '').trim().slice(0, 80);
    if (!name) return null;
    const id = /^u-[a-z0-9-]{1,40}$/.test(String(t.id || '')) ? t.id : `u-${Date.now().toString(36)}`;
    const setup = {};
    const s = t.setup || {};
    const d = D();
    if (d.JOB[s.jobType]) setup.jobType = s.jobType;
    if (d.METHOD[s.method]) setup.method = s.method;
    if (typeof s.xc === 'string' && /^[a-z0-9_,+\-*. ]{1,80}$/i.test(s.xc)) setup.xc = s.xc.toLowerCase();
    if (d.DISP_LABEL[s.disp]) setup.disp = s.disp;
    if (typeof s.basis === 'string' && s.basis.length < 40) setup.basis = s.basis.toLowerCase();
    if (['auto', 'r', 'u', 'ro'].includes(s.ref)) setup.ref = s.ref;
    if (d.OPT_CRITERIA[s.convergence]) setup.convergence = s.convergence;
    if (Number.isInteger(s.maxcycles)) setup.maxcycles = clampInt(s.maxcycles, 1, 2000, 200);
    if (Number.isInteger(s.grid)) setup.grid = clampInt(s.grid, 0, 9, 3);
    if (typeof s.df === 'boolean' || s.df === null) setup.df = s.df;
    if (typeof s.forces === 'boolean') setup.forces = s.forces;
    if (Number.isFinite(s.etemp)) setup.etemp = clampNum(s.etemp, 0, 50000, 300);
    if (d.GUESSES.some((g) => g.key === s.guess)) setup.guess = s.guess;
    if (s.scf && typeof s.scf === 'object') {
      setup.scf = {
        conv: d.SCF_CONV.some((c) => c.key === s.scf.conv) ? s.scf.conv : 'normal',
        maxcycle: clampInt(s.scf.maxcycle, 1, 1000, 128),
        levelshift: clampNum(s.scf.levelshift, 0, 2, 0),
        soscf: !!s.scf.soscf,
        smearing: clampNum(s.scf.smearing, 0, 20000, 0),
      };
    }
    return { id, name, desc: String(t.desc || '').slice(0, 120), builtin: false, setup };
  }

  /** Şablon açıklaması: "B3LYP-D3(BJ)/def2-SVP · İyileştirme" */
  function templateDesc(setup) {
    const m = applyTemplate(defaultModel(), { setup });
    const job = D().JOB[m.jobType];
    return `${methodLabel(m)} · ${job ? job.label : ''}`;
  }

  const api = {
    defaultModel, fromAtoms, electrons, formula, methodLabel, basisLabel, allowedDisp, validate, estimate, estimateText,
    calibrate, optCycles, buildSpec, levelOf, optionsOf, pickSetup, applyTemplate, cleanUserTemplate, templateDesc, isAb, family,
    NBF_WARN, NBF_MAX, CAL, STARTUP_S, useDf,
  };
  M3D.CalcSetup = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
