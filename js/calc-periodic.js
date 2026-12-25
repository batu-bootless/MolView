/*
 * Periyodik hesap (kristal, katman, zincir): yapı paneli, k ağı ve bant yolu seçimi, doğrulama, süre, iş seçenekleri,
 * sonuç sekmesi (bant yapısı + durum yoğunluğu grafiği, bant aralığı, hal denklemi).
 *
 * Hücre modelde pbcCell {lattice (Å, satır vektörleri), dim 3|2|1, title, spaceGroup} olarak durur; atomlar moleküldeki
 * Kartezyen koordinatlardır. Yapı işlemleri M3D.Crystal'de, sürücü karşılığı molview_qm/tasks/pbc.py.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const req = (name, file) => () => M3D[name] || (typeof require === 'function' ? require(file) : null);
  const U = req('QMUnits', './qm-units.js');
  const D = req('CalcData', './calc-data.js');
  const X = req('Crystal', './crystal.js');

  // Değerlik elektronları (GTH-PBE) ve temel setlerin kapsadığı elementler: element + küresel temel fonksiyon sayısı
  const parse = (t) => Object.fromEntries(t.trim().split(/\s+/).map((w) => { const m = /^([A-Z][a-z]?)([\d.]+)$/.exec(w); return [m[1], Number(m[2])]; }));
  const spread = (t) => parse(t.trim().split(/\s+/).map((w) => { const [els, n] = w.split(':'); return els.split(',').map((e) => e + n).join(' '); }).join(' '));
  const VALENCE = parse('H1 He2 Li3 Be4 B3 C4 N5 O6 F7 Ne8 Na9 Mg10 Al3 Si4 P5 S6 Cl7 Ar8 K9 Ca10 Sc11 Ti12 V13 Cr14 Mn15 Fe16 Co17 Ni18 Cu11 Zn12 Ga13 Ge4 As5 Se6 Br7 Kr8 Rb9 Sr10 Y11 Zr12 Nb13 Mo14 Tc15 Ru16 Rh17 Pd18 Ag11 Cd12 In13 Sn4 Sb5 Te6 I7 Xe8 Cs9 Ba10 La11 Ce12 Pr13 Nd14 Pm15 Sm16 Eu17 Gd18 Tb19 Dy20 Ho21 Er22 Tm23 Yb24 Lu25 Hf12 Ta13 W14 Re15 Os16 Ir17 Pt18 Au11 Hg12 Tl13 Pb4 Bi5 Po6 At7 Rn8');
  const P4 = 'B,C,N,O,F,Ne,Al,Si,P,S,Cl,Ar';
  const SP = 'Ge,As,Se,Br,Kr,Sn,Sb,Te,I,Xe,Pb,Bi,Po,At,Rn';
  const TM = 'Sc,Ti,V,Cr,Mn,Fe,Co,Ni,Y,Zr,Nb,Mo,Tc,Ru,Rh,Hf,Ta,W,Re,Os,Ir,Pt';
  const LATE = 'Cu,Zn,Ga,Pd,Ag,Cd,In,Au,Hg,Tl';
  const BASES = [
    { key: 'gth-dzvp-molopt-sr', label: 'DZVP-MOLOPT-SR', desc: 'Önerilen: kutuplanmalı çift ζ, 71 element', els: spread(`H,He:5 Li,Be:6 ${P4},${SP}:13 Na,Mg:9 K,Ca,Rb,Sr,Cs,Ba:14 ${TM}:26 ${LATE}:25`) },
    { key: 'gth-szv-molopt-sr', label: 'SZV-MOLOPT-SR', desc: 'Tek ζ: hızlı ön deneme', els: spread(`H,He:1 Li,Be:2 ${P4},${SP}:4 Na,Mg,K,Ca,Rb,Sr,Cs,Ba:5 ${TM}:10 ${LATE}:9`) },
    { key: 'gth-tzvp-molopt', label: 'TZVP-MOLOPT', desc: 'Üçlü ζ; H, C, N, O, F, Si, P, S, Cl', els: spread('H:6 C,N,O,F,Si,P,S,Cl:17') },
    { key: 'gth-tzv2p-molopt', label: 'TZV2P-MOLOPT', desc: 'Üçlü ζ, çift kutuplanma; H, C, N, O, F, Si, P, S, Cl', els: spread('H:9 C,N,O,F,Si,P,S,Cl:22') },
    { key: 'gth-dzvp', label: 'DZVP', desc: 'Yayılmış fonksiyonlu; hafif elementler', els: spread(`H,He:5 Li,Be,Na,Mg:14 ${P4},Ge,As:13 Ga:25`) },
    { key: 'gth-tzvp', label: 'TZVP', desc: 'Üçlü ζ; Ar\'ye kadar', els: spread(`H,He:6 Li,Be,Na,Mg:18 ${P4}:17`) },
    { key: 'gth-tzv2p', label: 'TZV2P', desc: 'Üçlü ζ, çift kutuplanma; Ar\'ye kadar', els: spread(`H,He:9 Li,Be,Na,Mg:23 ${P4}:22`) },
  ];
  const BASIS = Object.fromEntries(BASES.map((b) => [b.key, b]));
  const QUALITY = [
    { key: 'fast', label: 'Hızlı', desc: 'Kaba ızgara: ön deneme' },
    { key: 'normal', label: 'Normal' },
    { key: 'fine', label: 'İnce', desc: 'Sert atomlar, küçük enerji farkları' },
  ];
  const DENSITY = [ // k noktaları arası en büyük uzaklık (Å⁻¹)
    { key: 'coarse', label: 'Seyrek', step: 0.55 },
    { key: 'normal', label: 'Normal (yarı iletken, yalıtkan)', step: 0.36 },
    { key: 'dense', label: 'Sık (metal)', step: 0.2 },
    { key: 'custom', label: 'Elle' },
  ];
  const RELAX = [
    { key: 'none', label: 'Yok (verilen yapı)' },
    { key: 'atoms', label: 'Atom konumları (hücre sabit)' },
    { key: 'cell', label: 'Örgü sabiti (hal denklemi)', desc: 'Yedi hacimde enerji, Birch–Murnaghan uydurması: denge örgü sabiti ve yığın modülü; hücre biçimi ve kesirli konumlar sabit' },
  ];
  const SPIN = [
    { key: 'none', label: 'Spinsiz (kapalı kabuk)' },
    { key: 'free', label: 'Spinli, moment serbest' },
    { key: 'fixed', label: 'Spinli, toplam moment sabit' },
  ];
  const SMEAR = [{ key: 'gauss', label: 'Gauss' }, { key: 'fermi', label: 'Fermi–Dirac' }];
  const HYBRID = /^(hse|pbe0|b3lyp|b3pw91|bhandh|b1|b9|x3lyp|o3lyp|revpbe0|tpssh|mpw1|sogga11-x|n12-sx|mn12-sx|m0|mn1|scan0|r2scan0)/i;
  const SCREENED = new Set(['hse06', 'hse03', 'n12-sx', 'mn12-sx']);
  const SETUP_KEYS = ['pbcBasis', 'pbcQuality', 'pbcDensity', 'pbcK', 'pbcShift', 'pbcSmear', 'pbcSmearKind', 'pbcSpin', 'pbcMoments', 'pbcTotal', 'pbcRelax', 'pbcForces', 'pbcBands', 'pbcPath', 'pbcPoints', 'pbcDos', 'pbcDosK', 'pbcCube', 'pbcSymmetry'];
  const STRUCTURE_KEYS = ['pbcMoments', 'pbcTotal', 'pbcPath', 'pbcK']; // şablon dosyasına girmez
  const MAX_CELL = 200;

  const defaults = () => ({
    pbcCell: null, pbcBasis: 'gth-dzvp-molopt-sr', pbcQuality: 'normal', pbcDensity: 'normal', pbcK: '', pbcShift: false, pbcSmear: 0, pbcSmearKind: 'gauss', pbcSpin: 'none', pbcMoments: '', pbcTotal: null,
    pbcRelax: 'none', pbcForces: false, pbcBands: true, pbcPath: '', pbcPoints: 30, pbcDos: true, pbcDosK: 2, pbcCube: false, pbcSymmetry: true,
  });
  const full = (m) => ({ ...defaults(), ...m });
  const on = (m) => !!(m && m.jobType === 'pbc');
  const isHybrid = (m) => m.method === 'hf' || (m.method === 'dft' && ((D().FUNCTIONAL[m.xc] || {}).rung === 'Hibrit' || (D().FUNCTIONAL[m.xc] || {}).rung === 'Aralık ayrımlı hibrit' || (!D().FUNCTIONAL[m.xc] && HYBRID.test(m.xc || ''))));

  /* ---------- Yapı ---------- */

  /** Model hücresi + molekül atomları → M3D.Crystal yapısı (hücre yoksa null). */
  let crystalCache = { atoms: null, cell: null, out: null };
  function crystalOf(model, mol) {
    const c = model && model.pbcCell;
    if (!c || !mol || !mol.atoms || !mol.atoms.length) return null;
    if (crystalCache.atoms === mol.atoms && crystalCache.cell === c) return crystalCache.out;
    let out = null;
    try { out = X().fromCart(c.lattice, mol.atoms, { dim: c.dim, title: c.title || mol.title || '', spaceGroup: c.spaceGroup || '' }); } catch { out = null; }
    crystalCache = { atoms: mol.atoms, cell: c, out };
    return out;
  }
  const memo = (fn) => { let k = null; let v = null; return (c) => { if (c !== k) { v = fn(c); k = c; } return v; }; };
  /** Bant yolu bilgisi: yol standart ilkel hücrede tanımlıdır, k noktaları verilen hücreye çevrilir. */
  const pathInfo = memo((c) => {
    try {
      const s = X().standard(c);
      // k (kesirli, standart ilkel ters örgü) → verilen hücrenin ters örgüsü: k' = k · B_std · B⁻¹
      const Bs = X().reciprocal(s.crystal.lattice);
      const I = X().inverse(X().reciprocal(c.lattice));
      const same = Math.abs(X().volume(s.crystal) - X().volume(c)) < 0.01 * X().volume(c);
      if (!commensurate(c, s.crystal)) return { ok: false, type: s.type, label: s.label, system: s.system };
      const conv = (k) => X().comb(X().comb(k, Bs), I).map((v) => (Math.abs(v - Math.round(v * 24) / 24) < 1e-4 ? Math.round(v * 24) / 24 : v));
      return { ok: true, same, points: Object.fromEntries(Object.entries(s.points).map(([n, k]) => [n, conv(k)])), path: s.path, text: X().pathText(s.path), type: s.type, variant: s.variant, label: s.label, system: s.system };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  /** Standart ilkel vektörler verilen örgünün alt örgüsünü kurar mı (verilen vektörler onların tamsayı birleşimi mi). */
  function commensurate(c, s) {
    const dim = c.dim || 3;
    const I = X().inverse(s.lattice);
    return c.lattice.slice(0, dim).every((v) => X().comb(v, I).slice(0, dim).every((x) => Math.abs(x - Math.round(x)) < 0.02));
  }
  const symInfo = memo((c) => { try { return c.atoms.length <= 120 ? X().symmetry(c) : null; } catch { return null; } });

  /** k ağı: elle ya da ters örgü vektörlerinin boyundan; boşluk yönleri 1. */
  function kmeshOf(model, crystal) {
    const m = full(model);
    const dim = (crystal && crystal.dim) || 3;
    if (m.pbcDensity === 'custom') {
      const n = String(m.pbcK || '').trim().split(/[\s,;×x*]+/).filter(Boolean).map(Number);
      const k = n.length === 1 ? [n[0], n[0], n[0]] : [n[0], n[1] ?? 1, n[2] ?? 1];
      if (!k.every((v) => Number.isInteger(v) && v >= 1 && v <= 40)) return null;
      return k.map((v, i) => (i < dim ? v : 1));
    }
    if (!crystal) return [1, 1, 1];
    const step = (DENSITY.find((x) => x.key === m.pbcDensity) || DENSITY[1]).step;
    return X().reciprocal(crystal.lattice).map((b, i) => (i < dim ? Math.max(1, Math.min(40, Math.ceil(Math.hypot(...b) / step - 1e-6))) : 1));
  }

  /** "Fe:4, 3:-2" → atom başına başlangıç momenti (μB). */
  function parseMoments(text, atoms) {
    const out = atoms.map(() => 0);
    const t = String(text || '').trim().replace(/\s*[:=]\s*/g, ':').replace(/([A-Za-z])\s+(?=[+\-−]?\d)/g, '$1:'); // "Fe 2.5" ve "Fe = 2.5" de olur
    for (const part of t.split(/[;,\s]+/).filter(Boolean)) {
      const m = /^([A-Za-z]{1,2}|\d{1,4}):([+\-−]?\d+(?:\.\d+)?)$/.exec(part);
      if (!m) return { error: `Manyetik moment anlaşılamadı: ${part} (ör. Fe:4 ya da 2:-3)` };
      const v = Number(m[2].replace('−', '-'));
      if (!Number.isFinite(v) || Math.abs(v) > 12) return { error: 'Manyetik moment −12 ile 12 μB arasında olmalı' };
      if (/^\d/.test(m[1])) {
        const i = Number(m[1]) - 1;
        if (!atoms[i]) return { error: `${m[1]}. atom yok` };
        out[i] = v;
      } else {
        const hit = atoms.map((a, i) => (a[0].toLowerCase() === m[1].toLowerCase() ? i : -1)).filter((i) => i >= 0);
        if (!hit.length) return { error: `Yapıda ${m[1]} yok` };
        hit.forEach((i) => { out[i] = v; });
      }
    }
    return { moments: out };
  }

  const valenceOf = (atoms, charge = 0) => atoms.reduce((s, a) => s + (VALENCE[a[0]] || 0), 0) - (Number(charge) || 0);
  const naoOf = (atoms, basis) => { const b = BASIS[basis]; if (!b) return null; let n = 0; for (const a of atoms) { if (!b.els[a[0]]) return null; n += b.els[a[0]]; } return n; };

  /** Kullanıcının ya da örgünün bant yolu: {segments, text, error}. */
  function pathOf(model, crystal) {
    const m = full(model);
    const info = pathInfo(crystal);
    const text = String(m.pbcPath || '').trim() || (info.ok ? info.text : '');
    if (!text) return { segments: [], text: '', error: 'Bu hücre için bant yolu bulunamadı; yolu kesirli koordinatlarla elle yazın (ör. 0,0,0 – 0.5,0,0)' };
    return { ...X().parsePath(text, info.points || { Γ: [0, 0, 0] }), text };
  }

  /* ---------- Doğrulama, süre, iş tanımı ---------- */

  function validate(model, mol) {
    const m = full(model);
    const errors = [];
    const warnings = [];
    const atoms = (mol && mol.atoms) || [];
    const res = { errors, warnings, nel: null, nbf: null, natoms: atoms.length, shell: 'closed' };
    const err = (code, msg, fix) => errors.push({ code, msg, ...(fix ? { fix } : {}) });
    const c = crystalOf(m, mol);
    if (!c) { err('E_INPUT', 'Birim hücre yok. Kristal yapısı bölümünden hazır bir yapı kurun, CIF dosyası açın ya da hücreyi elle girin.'); return res; }
    if (m.method !== 'hf' && m.method !== 'dft') { err('E_UNSUP', 'Periyodik hesap HF ve DFT ile yapılır', { method: 'dft', xc: 'pbe', disp: 'none' }); return res; }
    const f = m.method === 'dft' ? D().FUNCTIONAL[m.xc] : null;
    if (m.method === 'dft' && !String(m.xc || '').trim()) err('E_INPUT', 'DFT fonksiyoneli seçilmedi');
    if (f && f.builtin) err('E_UNSUP', `${f.label} periyodik hesapta sunulmuyor; PBE, r²SCAN ya da HSE06 seçin`, { xc: 'pbe', disp: 'none' });
    else if (f && m.disp && !f.disp.includes(m.disp)) err('E_INPUT', `${f.label} için ${D().DISP_LABEL[m.disp] || m.disp} parametresi yok`, { disp: 'none' });
    if (c.dim < 3 && isHybrid(m) && !SCREENED.has(String(m.xc || '').toLowerCase())) err('E_UNSUP', 'Perdelenmemiş tam değişim katman ve zincirlerde yapılmaz; HSE06 ya da PBE seçin', { method: 'dft', xc: 'hse06', disp: 'none' });
    const missQ = [...new Set(atoms.map((a) => a[0]).filter((e) => !VALENCE[e]))];
    const b = BASIS[m.pbcBasis];
    if (missQ.length) err('E_BASIS', `Çekirdek potansiyeli olmayan element: ${missQ.join(', ')}`);
    else if (!b) err('E_BASIS', 'Temel set seçilmedi', { pbcBasis: 'gth-dzvp-molopt-sr' });
    else {
      const miss = [...new Set(atoms.map((a) => a[0]).filter((e) => !b.els[e]))];
      if (miss.length) err('E_BASIS', `${b.label} şu elementleri içermiyor: ${miss.join(', ')}`, miss.every((e) => BASES[0].els[e]) ? { pbcBasis: BASES[0].key } : null);
    }
    if (!Number.isInteger(Number(m.charge)) || Math.abs(Number(m.charge)) > 50) err('E_INPUT', 'Yük bir tam sayı olmalıdır');
    const nel = valenceOf(atoms, m.charge);
    res.nel = nel;
    if (nel <= 0) err('E_MULT', 'Bu yükle hücrede değerlik elektronu kalmıyor');
    if (Number(m.charge)) warnings.push({ code: 'W_PBC_CHARGE', msg: 'Yüklü hücre düzgün bir art alan yüküyle dengelenir; enerjisi başka hücrelerle karşılaştırılamaz' });
    res.nbf = naoOf(atoms, m.pbcBasis);
    if (atoms.length > MAX_CELL) err('E_UNSUP', `Hücrede ${atoms.length} atom var; en çok ${MAX_CELL}`);
    const k = kmeshOf(m, c);
    if (!k) err('E_INPUT', 'k ağı 1–40 arasında tam sayılar olmalı (ör. 6 6 6)', { pbcDensity: 'normal' });
    const sm = Number(m.pbcSmear);
    if (!(sm >= 0 && sm <= 5)) err('E_INPUT', 'Doluluk genişletmesi 0–5 eV arasında olmalı');
    if (m.pbcSpin !== 'none') {
      res.shell = 'open';
      const p = parseMoments(m.pbcMoments, atoms);
      if (p.error) err('E_INPUT', p.error);
      else if (m.pbcSpin === 'free' && p.moments.every((v) => !v)) err('E_INPUT', 'Spinli hesap için başlangıç momentleri girin (ör. Fe:4)');
      if (m.pbcSpin === 'fixed' && !(m.pbcTotal !== null && m.pbcTotal !== '' && Math.abs(Number(m.pbcTotal)) <= nel)) err('E_INPUT', 'Sabit toplam moment girilmedi (hücre başına μB)');
    } else if (nel % 2 && !(sm > 0)) warnings.push({ code: 'W_PBC_ODD', msg: `Hücrede ${nel} (tek) değerlik elektronu var: metal sayılır ve doluluk 0,1 eV genişletilir` });
    if (m.pbcBands) {
      const p = pathOf(m, c);
      if (p.error) err('E_INPUT', p.error);
      const n = Number(m.pbcPoints);
      if (!(Number.isInteger(n) && n >= 4 && n <= 200)) err('E_INPUT', 'Bant yolunda parça başına nokta sayısı 4–200 arasında olmalı');
    }
    if (m.pbcRelax === 'atoms' && atoms.length < 2) err('E_INPUT', 'Hücrede tek atom var; konumu simetriyle sabittir', { pbcRelax: 'none' });
    const s = X().primitive(c);
    if (s.atoms.length * 2 <= atoms.length && c.dim === 3) warnings.push({ code: 'W_PBC_CELL', msg: `İlkel hücre ${s.atoms.length} atomlu: "İlkel hücre" düğmesi hesabı belirgin kısaltır ve bantları katlamaz` });
    if (isHybrid(m)) warnings.push({ code: 'W_PBC_EXX', msg: 'Tam değişim k noktası çiftleri üzerinden hesaplanır; önce PBE ile deneyin' });
    return res;
  }

  // En sıkı temel fonksiyonun üssü (bohr⁻²): düzlem dalga eşiğini, o da ızgaranın sıklığını belirler (sürücüdeki make_cell ile aynı)
  const MOLOPT = spread('H,O,Ni:10 He:11 Li,Rb,Ga:7.1 Be:15 B,W,In:3.1 C:5.6 N,Sr:7.3 F:14 Ne:19 Al:1.2 Si:1.3 P:1.6 S:2.2 Cl:2.4 Ar:3.9 Ge:3.8 As,Xe,Ba:1.1 Se:1.5 Br,Bi:1.7 Kr,Po,At:1.8 Sn:0.67 Sb:0.76 Te:0.87 I:0.97 Pb:1.9 Rn:2 Na:24 Mg:31 K,Ta:2.9 Ca:5.3 Cs:1 Sc,Zr:7.6 Ti:7.9 V:8 Cr,Mn:8.5 Fe,Co:8.4 Y:7.2 Nb,Ir,Pd,Tl:3.4 Mo:2.5 Tc,Rh,Re:3.2 Ru:2.8 Hf:2.7 Os:3.3 Pt:3.6 Cu:5.8 Zn:6.4 Ag,Cd:2.6 Au,Hg:3');
  const TIGHT = {
    'gth-dzvp-molopt-sr': MOLOPT, 'gth-szv-molopt-sr': MOLOPT,
    'gth-dzvp': spread('H:8.4 He:13 Li:7.3 Be:12 Na:18 Mg:28 B:2.9 C:4.3 N:6.2 O:8.3 F:11 Ne:14 Al:0.95 Si:1.2 P:1.5 S:1.8 Cl:2.2 Ar:2.6 Ge:3.8 As:1.1 Ga:7.1'),
  };
  TIGHT['gth-tzvp-molopt'] = TIGHT['gth-tzv2p-molopt'] = spread('H:11 C:6.1 N:9 O:12 F:15 Si:2.7 P:3.3 S:3.8 Cl:4.6');
  TIGHT['gth-tzvp'] = TIGHT['gth-tzv2p'] = spread('H:11 He:15 Li:9.1 Be:16 Na:18 Mg:33 B:3.6 C:5.4 N:7.6 O:10 F:13 Ne:17 Al:0.97 Si:1.2 P:2.2 S:3 Cl:3.4 Ar:3.8');
  const SHARP = { fast: 20, normal: 32, fine: 60 };
  /** Gerçek uzay ızgarası [n1, n2, n3]. */
  function meshOf(m, c, atoms) {
    const t = TIGHT[m.pbcBasis] || MOLOPT;
    const top = Math.max(...atoms.map((a) => t[a[0]] || 5));
    const g = Math.sqrt(2 * top * (SHARP[m.pbcQuality] || 32));
    return c.lattice.map((v) => 2 * Math.ceil((g * Math.hypot(...v)) / (2 * Math.PI * 0.529177)) + 1); // eşik küresi yarıçapı g; v Å
  }
  /** Süre (sn): 17 kristalin ölçümüne uyduruldu (4 çekirdek; ızgara ve k noktası başına yörünge değerleri, köşegenleştirme). */
  const CAL = { fixed: 1.9, grid: 1.32e-7, orb: 4.85e-9, diag: 8.7e-7, cycles: 6.5, exx: 3.4e-8 };
  function points(model, mol) {
    const m = full(model);
    const c = crystalOf(m, mol);
    const k = c && kmeshOf(m, c);
    const nao = c && naoOf(mol.atoms, m.pbcBasis);
    if (!k || !nao) return null;
    const s = m.pbcSymmetry ? symInfo(c) : null;
    const half = s && s.centro ? 1 : 2; // zaman tersinmesi
    const ops = m.pbcSymmetry && s ? Math.max(1, s.order) * (half === 2 ? 2 : 1) : 2;
    const o = Math.min(ops, 48);
    // Özel noktalar (bakışım düzlemlerinde kalanlar) yüzünden n/o'dan fazladır; ölçülen ağlarda ±%10
    const irr = (n) => Math.max(1, Math.min(Math.ceil((n + 1) / 2), Math.round(n / o + 3.7 * (1 - 1.8 / o) * (n / o) ** (2 / 3))));
    const nfull = k[0] * k[1] * k[2];
    const nk = irr(nfull);
    const ng = meshOf(m, c, mol.atoms).reduce((a, b) => a * b, 1);
    return { c, k, nk, nfull, nao, ng, irr };
  }
  function estimate(model, mol, res = {}) {
    const m = full(model);
    const p = points(m, mol);
    if (!p) return null;
    const threads = Math.max(1, Number(res.threads) || 4);
    const spin = m.pbcSpin === 'none' ? 1 : 2;
    const scale = Math.pow(4 / threads, 0.8);
    const grid = p.ng * (CAL.grid + CAL.orb * p.nao); // k noktası ve döngü başına
    const diag = CAL.diag * p.nao ** 3;
    const exx = isHybrid(m) ? CAL.cycles * spin * p.nk * p.nfull * CAL.exx * p.ng * valenceOf(mol.atoms) : 0;
    const scf = (spin * p.nk * (CAL.cycles * grid + diag) + exx) * scale;
    let total = CAL.fixed + scf;
    let cycles = null;
    if (m.pbcRelax === 'cell') total += 7 * (0.3 + scf * 0.5);
    if (m.pbcRelax === 'atoms') { cycles = Math.round(4 + Math.sqrt(mol.atoms.length) * 2); total += cycles * (0.3 + scf * 0.7); }
    const extraK = (m.pbcBands ? 6 * (Number(m.pbcPoints) || 30) : 0) + (m.pbcDos ? p.irr(p.nfull * Number(m.pbcDosK || 2) ** p.c.dim) : 0);
    total += spin * extraK * 0.15 * (grid + diag) * scale * (isHybrid(m) ? 4 : 1);
    if (res.scale && Number.isFinite(res.scale.pbc)) total *= res.scale.pbc;
    const memMB = 350 + (p.nk * spin * p.nao ** 2 * 16 * 6 + p.ng * (p.nao * 16 + 400)) / 1e6;
    return { seconds: 0.8 + total, low: 0.8 + total * 0.4, high: 0.8 + total * 2.5, memMB: Math.round(memMB), nbf: p.nao, cycles, outOfCore: false };
  }

  /** Sürücüye giden düzey: GTH temel seti; molekül hesabına özgü ayarlar (yoğunluk uydurma, ızgara, başvuru) yok. */
  function level(model, lv) {
    return { method: lv.method, ...(lv.xc ? { xc: lv.xc } : {}), basis: full(model).pbcBasis, disp: lv.disp, scf: { conv: lv.scf.conv, maxcycle: lv.scf.maxcycle } };
  }

  /** Adım seçenekleri (yalnız 'pbc' adımı). */
  function stepOptions(model, type, mol) {
    if (type !== 'pbc') return {};
    const m = full(model);
    const c = crystalOf(m, mol);
    if (!c) return {};
    const k = kmeshOf(m, c) || [1, 1, 1];
    const o = { cell: { lattice: c.lattice.map((v) => v.map((x) => Number(x.toFixed(8)))), dim: c.dim }, kmesh: k, quality: m.pbcQuality, relax: m.pbcRelax };
    if (m.pbcShift) o.shift = k.map((n) => (n > 1 && n % 2 === 0 ? 0.5 : 0));
    if (!m.pbcSymmetry) o.symmetry = false;
    if (Number(m.pbcSmear) > 0) o.smearing = { kind: m.pbcSmearKind, width_eV: Number(m.pbcSmear) };
    if (m.pbcSpin !== 'none') {
      o.moments = parseMoments(m.pbcMoments, mol.atoms).moments;
      if (m.pbcSpin === 'fixed') o.total_moment = Number(m.pbcTotal);
    }
    if (m.pbcRelax === 'atoms') { o.convergence = m.convergence === 'verytight' ? 'tight' : m.convergence || 'normal'; o.maxcycles = Number(m.maxcycles) || 100; }
    if (m.pbcForces) o.forces = true;
    if (m.pbcBands) {
      const p = pathOf(m, c);
      if (!p.error) o.bands = { path: p.segments, points: Number(m.pbcPoints) || 30 };
    }
    if (m.pbcDos) o.dos = { kmesh: k.map((n, i) => (i < c.dim ? Math.min(40, Math.max(1, Math.round(n * (Number(m.pbcDosK) || 2)))) : 1)) };
    if (m.pbcCube) o.density = true;
    return o;
  }
  /** Sürücüye giden çokluk: elektron sayısının tekliğine uyan en küçük değer (spin ayarı seçeneklerdedir). */
  function multOf(mol, charge) {
    const n = mol.atoms.reduce((s, a) => s + (D().Z[a[0]] || 0), 0) - (Number(charge) || 0);
    return n % 2 ? 2 : 1;
  }
  function label(model) {
    const m = full(model);
    const name = m.method === 'hf' ? 'HF' : (D().FUNCTIONAL[m.xc] || { label: String(m.xc || '').toUpperCase() }).label;
    return `${name}${m.disp && m.disp !== 'none' ? `-${D().DISP_LABEL[m.disp] || m.disp}` : ''}/${(BASIS[m.pbcBasis] || { label: m.pbcBasis }).label} (GTH)`;
  }
  /** Kaydedilmiş işin hücresi. */
  function setupOfStep(step) {
    const o = (step && step.options) || {};
    if (!o.cell || !Array.isArray(o.cell.lattice)) return null;
    return { pbcCell: { lattice: o.cell.lattice.map((v) => v.map(Number)), dim: Number(o.cell.dim) || 3, title: '', spaceGroup: '' } };
  }
  function resetStructure(model) { Object.assign(model, { pbcCell: null, pbcMoments: '', pbcTotal: null, pbcPath: '' }); if (model.pbcDensity === 'custom') Object.assign(model, { pbcDensity: 'normal', pbcK: '' }); }

  /** Şablon dosyasından okunan alanları denetler. */
  function sanitize(s, out) {
    const pick = (k, list) => { if (list.some((x) => x.key === s[k])) out[k] = s[k]; };
    pick('pbcBasis', BASES); pick('pbcQuality', QUALITY); pick('pbcDensity', DENSITY.slice(0, 3)); pick('pbcSmearKind', SMEAR); pick('pbcRelax', RELAX); pick('pbcSpin', SPIN);
    for (const k of ['pbcShift', 'pbcForces', 'pbcBands', 'pbcDos', 'pbcCube', 'pbcSymmetry']) if (typeof s[k] === 'boolean') out[k] = s[k];
    if (Number.isFinite(s.pbcSmear) && s.pbcSmear >= 0 && s.pbcSmear <= 5) out.pbcSmear = s.pbcSmear;
    if (Number.isInteger(s.pbcPoints) && s.pbcPoints >= 4 && s.pbcPoints <= 200) out.pbcPoints = s.pbcPoints;
    if (Number.isFinite(s.pbcDosK) && s.pbcDosK >= 1 && s.pbcDosK <= 6) out.pbcDosK = s.pbcDosK;
  }

  function inputRows(model, mol) {
    const m = full(model);
    const c = crystalOf(m, mol);
    if (!on(m) || !c) return [];
    const k = X().cellOf(c.lattice);
    const f = (v, d = 3) => U().fmt(v, d);
    const out = [['Birim hücre', `${f(k.a)} × ${f(k.b)} × ${f(k.c)} Å; ${f(k.alpha, 1)}°, ${f(k.beta, 1)}°, ${f(k.gamma, 1)}°`], ['Boyut', DIM_TR[c.dim]], ['k ağı', (kmeshOf(m, c) || []).join(' × ')]];
    if (Number(m.pbcSmear) > 0) out.push(['Doluluk genişletmesi', `${m.pbcSmearKind === 'fermi' ? 'Fermi–Dirac' : 'Gauss'}, ${f(Number(m.pbcSmear), 3)} eV`]);
    if (m.pbcSpin !== 'none') out.push(['Manyetik momentler', String(m.pbcMoments || '—')]);
    if (m.pbcRelax !== 'none') out.push(['İyileştirme', RELAX.find((x) => x.key === m.pbcRelax).label]);
    if (m.pbcBands) out.push(['Bant yolu', pathOf(m, c).text]);
    return out;
  }
  const DIM_TR = { 3: 'Kristal (3 boyut)', 2: 'Katman (2 boyut)', 1: 'Zincir ya da tüp (1 boyut)' };

  /* ---------- 3B görünüm: hücre kenarları ve komşu atomlar ---------- */

  const COV = { H: 0.31, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02, Se: 1.2, Br: 1.2, Te: 1.38, I: 1.39, Li: 1.28, Na: 1.66, K: 2.03, Be: 0.96, Mg: 1.41, Ca: 1.76, Al: 1.21 };
  const cov = (e) => COV[e] || 1.45;
  /** {edges: [[p, q]], atoms: [[el, x, y, z]], bonds: [[p, q]]}: kenarlar, sınırdaki eş atomlar ve onlara giden bağlar. wide: yarım hücre çevre. */
  function sceneOf(c, wide = false) {
    const L = c.lattice;
    const dim = c.dim || 3;
    const E = X().edges(L).filter(([p, q]) => {
      const d = X().comb([0, 1, 2].map((k) => q[k] - p[k]), X().inverse(L)).map((v) => Math.round(Math.abs(v)));
      const at = X().comb(p, X().inverse(L)).map((v) => Math.round(v));
      return d.indexOf(1) < dim && at.every((v, k) => k < dim || v === 0); // boşluk yönündeki kenarlar çizilmez
    });
    const mid = dim < 3 ? [0, 1, 2].map((k) => (k < dim ? 0 : c.atoms.reduce((s, a) => s + a[k + 1], 0) / c.atoms.length)) : [0, 0, 0];
    const shift = X().comb(mid, L);
    const edges = E.map((e) => e.map((p) => p.map((v, k) => v + shift[k])));
    const home = X().cart(c);
    const lo = wide ? -0.5 : -1e-3;
    const hi = wide ? 1.5 : 1 + 1e-3;
    const atoms = [];
    const R = (k) => (k < dim ? [-1, 0, 1] : [0]);
    for (const a of c.atoms) for (const i of R(0)) for (const j of R(1)) for (const k of R(2)) {
      if (!i && !j && !k) continue;
      const f = [a[1] + i, a[2] + j, a[3] + k];
      if (f.every((v, q) => q >= dim || (v >= lo && v <= hi)) && atoms.length < 260) atoms.push([a[0], ...X().comb(f, L)]);
    }
    const all = [...home, ...atoms];
    const bonds = [];
    for (let i = 0; i < all.length; i++) for (let j = Math.max(i + 1, home.length); j < all.length; j++) {
      const d = Math.hypot(all[i][1] - all[j][1], all[i][2] - all[j][2], all[i][3] - all[j][3]);
      if (d > 0.4 && d < 1.18 * (cov(all[i][0]) + cov(all[j][0]))) bonds.push([all[i].slice(1), all[j].slice(1)]);
    }
    return { edges, atoms, bonds: bonds.slice(0, 700) };
  }

  /* ---------- Kurulum formu ---------- */

  let view = { wide: false }; // önizlemede komşu hücreler (oturum boyunca)
  function buildSetup(env) {
    const { h, opt } = env;
    const M = () => env.model();
    const set = (o) => { Object.assign(M(), o); env.changed(); };
    const inputs = {};
    const field = (label, input, title, wide) => h('label', { class: `calc-field${wide ? ' wide' : ''}`, title: title || null }, h('span', { class: 'calc-label', text: label }), input);
    const sel = (key, label, list, title, wide = true) => {
      const i = h('select', { 'data-key': key, 'aria-label': label, onchange: () => set({ [key]: i.value }) }, list.map((k) => opt(k.key, k.label, { title: k.desc || null })));
      inputs[key] = i;
      return field(label, i, title, wide);
    };
    const num = (key, label, title, a, b, step = 'any') => {
      const i = h('input', { type: 'number', class: 'calc-num', min: String(a), max: String(b), step: String(step), 'data-key': key, 'aria-label': label, onchange: () => set({ [key]: i.value === '' ? null : Number(i.value) }) });
      inputs[key] = i;
      return field(label, i, title);
    };
    const txt = (key, label, placeholder, title) => {
      const i = h('input', { type: 'text', 'data-key': key, maxlength: '2000', placeholder, 'aria-label': label, spellcheck: 'false', autocomplete: 'off', onchange: () => set({ [key]: i.value }) });
      inputs[key] = i;
      return field(label, i, title, true);
    };
    const chk = (key, label, title) => { const i = h('input', { type: 'checkbox', 'data-key': key, onchange: () => set({ [key]: i.checked }) }); inputs[key] = i; return h('label', { class: 'calc-check', title: title || null }, i, h('span', { text: label })); };
    const btn = (label, title, onclick, name) => h('button', { type: 'button', class: 'btn ghost small', title, text: label, 'data-pbc': name || null, onclick });
    const small = (label, value, a, b, step, aria) => h('input', { type: 'number', class: 'calc-num', min: String(a), max: String(b), step: String(step), value: String(value), placeholder: label, 'aria-label': aria || label, title: aria || label });
    const say = (m, k = 'info') => env.toast && env.toast(m, k);
    const guard = (fn) => () => { try { fn(); } catch (e) { say(String((e && e.message) || e), 'error'); } };
    /** " · " ile ayrılmış parçalar; her parça ayrı metin düğümüdür (arayüz dili parça başına çevrilir). */
    const list = (box, parts) => { box.textContent = ''; parts.filter(Boolean).forEach((t, i) => { if (i) box.append(' · '); box.append(h('span', { text: t })); }); };
    const now = () => crystalOf(M(), env.mol());
    const need = () => { const c = now(); if (!c) throw new Error('Önce bir birim hücre kurun'); return c; };
    const put = (c, note) => { env.setCrystal(c); if (note) say(note); };

    /* Yapı */
    const sum = h('p', { class: 'calc-note calc-pbc-sum' });
    const srcBtn = btn('Açık kristali al', '3B sahnede açık olan CIF kristalinin birim hücresini alır', guard(() => { const s = env.source(); if (s) put(s, `${s.title || 'Kristal'} hesaba alındı.`); }), 'source');
    const proto = h('select', { 'aria-label': 'Hazır yapı', 'data-pbc': 'proto' });
    for (const [d, lab] of [[3, 'Kristal'], [2, 'Tek katman']]) proto.append(h('optgroup', { label: lab }, X().PROTOTYPES.filter((p) => p.dim === d).map((p) => opt(p.key, p.label))));
    const elsIn = h('input', { type: 'text', class: 'calc-num calc-pbc-els', maxlength: '20', 'aria-label': 'Elementler', title: 'Elementler, yapıdaki sırayla (ör. Ga, As)', 'data-pbc': 'els' });
    const aIn = small('a', '', 1, 100, 0.001, 'Örgü sabiti a (Å)');
    aIn.dataset.pbc = 'a';
    const cIn = small('c', '', 1, 200, 0.001, 'Örgü sabiti c (Å)');
    const cField = field('c (Å)', cIn);
    const syncProto = () => {
      const p = X().PROTOTYPES.find((x) => x.key === proto.value);
      elsIn.value = p.els.join(', ');
      aIn.value = String(p.a);
      cIn.value = p.c ? String(p.c) : '';
      cField.hidden = !p.c;
    };
    proto.addEventListener('change', (e) => { e.stopPropagation(); syncProto(); });
    const build = guard(() => {
      const els = elsIn.value.split(/[\s,;]+/).filter(Boolean).map((e) => e[0].toUpperCase() + e.slice(1).toLowerCase());
      const bad = els.find((e) => !D().Z[e]);
      if (bad) throw new Error(`Tanınmayan element: ${bad}`);
      put(X().prototype(proto.value, { els, a: aIn.value, c: cIn.value }));
    });
    const nIn = small('n', 5, 1, 60, 1, 'Nanotüp n');
    const mIn = small('m', 5, 0, 60, 1, 'Nanotüp m');
    const kindSel = h('select', { class: 'calc-num', 'aria-label': 'Nanotüp türü' }, opt('C', 'Karbon'), opt('BN', 'Bor nitrür'));
    const tube = guard(() => {
      const bn = kindSel.value === 'BN';
      const t = X().nanotube(Number(nIn.value), Number(mIn.value), { bond: bn ? 1.446 : 1.42, els: bn ? ['B', 'N'] : ['C', 'C'] });
      put(t, `Nanotüp kuruldu: çap ${U().fmt(2 * t.radius, 2)} Å, ${t.nAtoms} atom${bn ? '' : t.metallic ? ' (metalik)' : ' (yarı iletken)'}.`);
    });
    const reps = [0, 1, 2].map((k) => small(`${k + 1}`, k < 2 ? 2 : 2, 1, 10, 1, `Süper hücre ${'abc'[k]} yönü`));
    const cellIns = ['a', 'b', 'c', 'alpha', 'beta', 'gamma'].map((k, i) => small(['a', 'b', 'c', 'α', 'β', 'γ'][i], i < 3 ? '' : 90, i < 3 ? 1 : 20, i < 3 ? 300 : 160, i < 3 ? 0.001 : 0.01, ['Hücre a (Å)', 'Hücre b (Å)', 'Hücre c (Å)', 'Hücre açısı α (°)', 'Hücre açısı β (°)', 'Hücre açısı γ (°)'][i]));
    const dimSel = h('select', { class: 'calc-num', 'aria-label': 'Boyut' }, [3, 2, 1].map((d) => opt(String(d), DIM_TR[d])));
    const manual = guard(() => {
      const mol = env.mol();
      if (!mol) throw new Error('Önce bir molekül ya da kristal açın');
      const [a, b, c, alpha, beta, gamma] = cellIns.map((i) => Number(i.value));
      const L = X().latticeOf({ a, b, c, alpha, beta, gamma });
      put(X().fromCart(L, mol.atoms, { dim: Number(dimSel.value), title: mol.title || '' }), 'Hücre uygulandı.');
    });
    const file = h('input', { type: 'file', accept: '.cif,.vasp,.poscar,.xyz,.extxyz,.txt,POSCAR,CONTCAR', hidden: true, 'aria-label': 'Kristal dosyası' });
    file.addEventListener('change', async (e) => {
      e.stopPropagation();
      const f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      try { const c = X().fromText(await f.text(), f.name); put(c, `${c.title || f.name}: ${c.atoms.length} atomlu hücre alındı.`); } catch (x) { say(`Dosya okunamadı: ${String((x && x.message) || x)}`, 'error'); }
    });
    const near = h('input', { type: 'checkbox', checked: view.wide, onchange: (e) => { e.stopPropagation(); view = { ...view, wide: near.checked }; env.repaint(); } });
    const structure = h('details', { class: 'calc-sub calc-pbc-structure', open: true }, h('summary', { text: 'Kristal yapısı' }), sum,
      h('div', { class: 'calc-inline' }, srcBtn, btn('Dosyadan…', 'CIF, POSCAR ya da hücreli XYZ dosyası', () => file.click(), 'file'), btn('CIF kaydet', 'Hesaptaki birim hücreyi CIF olarak kaydeder', guard(() => { const c = need(); env.save(X().toCif(c), `${String(c.title || 'kristal').replace(/[^\p{L}\p{N}_-]+/gu, '-')}.cif`); }), 'cif'), file),
      h('div', { class: 'calc-pbc-row' }, field('Hazır yapı', proto, null, true), field('Elementler', elsIn), field('a (Å)', aIn), cField, btn('Oluştur', 'Seçilen hazır yapıyı kurar', build, 'build')),
      h('div', { class: 'calc-inline' },
        btn('İlkel hücre', 'En küçük yinelenen birime indirger', guard(() => put(X().standard(need()).crystal, 'İlkel hücreye indirgendi.')), 'primitive'),
        btn('Geleneksel hücre', 'Örgü türünün alışılmış hücresi', guard(() => put(X().conventional(need()), 'Geleneksel hücre kuruldu.')), 'conventional'),
        h('label', { class: 'calc-check' }, near, h('span', { text: 'Komşu hücreleri göster' }))),
      h('div', { class: 'calc-pbc-row' }, h('span', { class: 'calc-label calc-pbc-head', text: 'Süper hücre' }), ...reps, btn('Çoğalt', 'Hücreyi üç yönde verilen sayıda yineler', guard(() => put(X().supercell(need(), reps.map((i) => i.value)), 'Süper hücre kuruldu.')), 'super')),
      h('details', { class: 'calc-pbc-more' }, h('summary', { text: 'Nanotüp' }), h('div', { class: 'calc-pbc-row' }, field('Nanotüp türü', kindSel, null, true), field('n', nIn), field('m', mIn), btn('Oluştur', '(n, m) nanotüpünün öteleme hücresini kurar', tube, 'tube'))),
      h('details', { class: 'calc-pbc-more' }, h('summary', { text: 'Hücreyi elle gir' }), h('div', { class: 'calc-pbc-cell' }, ...cellIns), h('div', { class: 'calc-pbc-row' }, field('Boyut', dimSel, null, true), btn('Uygula', 'Ekrandaki atomlara bu hücreyi verir; katmanda c, zincirde b ve c boşluk yönüdür', manual, 'manual'))));

    /* Hesap ayarları */
    const kNote = h('p', { class: 'calc-note muted' });
    const pathNote = h('p', { class: 'calc-note muted' });
    const kText = txt('pbcK', 'k ağı', 'ör. 6 6 6', 'Ters örgü yönlerinde nokta sayıları');
    const smearKind = sel('pbcSmearKind', 'Genişletme türü', SMEAR, null, false);
    const moments = txt('pbcMoments', 'Başlangıç momentleri (μB)', 'ör. Fe:4 ya da 1:3, 2:-3', 'Element ya da atom numarası : moment; ters işaretler antiferromanyetik düzen kurar');
    const total = num('pbcTotal', 'Toplam moment (μB)', 'Hücre başına eşleşmemiş elektron sayısı', -200, 200);
    const pathRow = h('div', { class: 'calc-pbc-path' }, txt('pbcPath', 'Bant yolu', 'kendiliğinden', 'Özel noktalar: Γ–X–M | R–X; adsız nokta için kesirli koordinat: 0.5,0,0.25'), btn('Önerilen yola dön', 'Örgü türünün yüksek bakışımlı noktalarından geçen yol', () => set({ pbcPath: '' }), 'path'));
    const bandPts = num('pbcPoints', 'Parça başına nokta', 'Bant yolunun ortalama uzunluktaki parçasındaki k noktası sayısı', 4, 200, 1);
    const dosK = num('pbcDosK', 'DOS k ağı katsayısı', 'Durum yoğunluğu için k ağı bu sayıyla çarpılır', 1, 6, 0.5);
    const settings = h('div', { class: 'calc-sub calc-pbc-set' },
      sel('pbcBasis', 'Temel set', BASES), sel('pbcDensity', 'k ağı sıklığı', DENSITY, 'Bant bölgesinin örneklenmesi: metaller sık ağ ister'), kText, kNote,
      h('div', { class: 'calc-grid2' }, sel('pbcQuality', 'Izgara', QUALITY, 'Yoğunluğun düzlem dalga ızgarası', false), num('pbcSmear', 'Doluluk genişletmesi (eV)', 'Metallerde 0,1–0,3 eV; yalıtkanlarda 0', 0, 5)), smearKind,
      sel('pbcSpin', 'Manyetizma', SPIN), moments, total,
      sel('pbcRelax', 'İyileştirme', RELAX),
      chk('pbcBands', 'Bant yapısı'), pathRow, bandPts, pathNote,
      chk('pbcDos', 'Durum yoğunluğu (DOS, izdüşümlü)'), dosK,
      chk('pbcForces', 'Atomlara etkiyen kuvvetler'), chk('pbcCube', 'Elektron yoğunluğu (hacim verisi)'),
      chk('pbcSymmetry', 'Uzay grubu bakışımını kullan', 'Eşdeğer k noktalarını birer kez hesaplar'), chk('pbcShift', 'k ağını Γ noktasından kaydır (Monkhorst–Pack)', 'Çift sayılı ağlarda yarım adım; altıgen örgülerde önerilmez'));
    const el = h('div', { 'data-show': 'pbc', class: 'calc-pbc' }, structure, settings);
    syncProto();
    // Yapı bölümündeki serbest girişler modele yazılmaz
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.dispatchEvent(new (el.ownerDocument.defaultView.Event)('change', { bubbles: true })); } });

    function sync() {
      const m = full(M());
      if (!on(m)) return;
      const doc = el.ownerDocument;
      for (const [k, i] of Object.entries(inputs)) {
        if (i.type === 'checkbox') i.checked = !!m[k];
        else if (doc.activeElement !== i) i.value = m[k] == null ? '' : String(m[k]);
      }
      const c = now();
      const s = env.source();
      srcBtn.hidden = !s;
      if (s) srcBtn.textContent = `Açık kristali al (${s.title || X().formula(s.atoms)})`;
      kText.hidden = m.pbcDensity !== 'custom';
      smearKind.hidden = !(Number(m.pbcSmear) > 0);
      moments.hidden = m.pbcSpin === 'none';
      total.hidden = m.pbcSpin !== 'fixed';
      pathRow.hidden = bandPts.hidden = pathNote.hidden = !m.pbcBands;
      dosK.hidden = !m.pbcDos;
      if (!c) { sum.textContent = 'Birim hücre yok: hazır bir yapı kurun, dosya açın ya da hücreyi elle girin.'; kNote.textContent = ''; pathNote.textContent = ''; return; }
      const f = (v, d = 3) => U().fmt(v, d);
      const k = X().cellOf(c.lattice);
      const si = symInfo(c);
      const pi = pathInfo(c);
      const mass = M3D.CHEM ? M3D.CHEM.ATOMIC_MASS : null;
      list(sum, [`${X().formula(c.atoms)}`, `${c.atoms.length} atom`, pi.label || pi.system || '', c.spaceGroup ? `uzay grubu ${c.spaceGroup}` : '', si && si.pointGroup ? `nokta grubu ${si.pointGroup} (${si.order} işlem)` : '',
        c.dim === 3 ? `a, b, c = ${f(k.a)}, ${f(k.b)}, ${f(k.c)} Å` : c.dim === 2 ? `a, b = ${f(k.a)}, ${f(k.b)} Å` : `dönem ${f(k.a)} Å`,
        c.dim === 3 ? `hacim ${f(X().volume(c), 2)} Å³` : '', c.dim === 3 && mass ? `${f(X().density(c, mass), 2)} g/cm³` : '']);
      const km = kmeshOf(m, c);
      const p = points(m, env.mol());
      kNote.textContent = km ? `${km.join(' × ')} k noktası${p ? ` (bakışımla yaklaşık ${p.nk})` : ''}` : '';
      const path = pathOf(m, c);
      list(pathNote, path.error ? [path.error] : [path.text, pi.ok ? `özel noktalar: ${Object.keys(pi.points).join(', ')}` : '']);
      if (doc.activeElement !== inputs.pbcPath) inputs.pbcPath.placeholder = pi.ok ? pi.text : 'ör. 0,0,0 – 0.5,0,0';
      if (doc.activeElement && !cellIns.includes(doc.activeElement)) { [k.a, k.b, k.c, k.alpha, k.beta, k.gamma].forEach((v, i) => { cellIns[i].value = String(Number(v.toFixed(4))); }); dimSel.value = String(c.dim); }
    }
    return { el, sync };
  }
  const wideView = () => view.wide;

  /* ---------- Sonuç ---------- */

  function extract(rec) {
    for (const st of [...((rec && rec.result && rec.result.steps) || [])].reverse()) if (st && st.pbc) return st;
    return null;
  }
  /** Sonuç yapısı (son örgü ve atomlar). */
  function crystalOfStep(st) {
    if (!st || !st.pbc || !Array.isArray(st.pbc.lattice) || !Array.isArray(st.atoms)) return null;
    return X().fromCart(st.pbc.lattice, st.atoms, { dim: st.pbc.dim || 3 });
  }
  /** Bant ucunun yeri: yolda değilse sürücü kesirli koordinat verir; örgü bakışımıyla özel noktaya denkse adı yazılır. */
  function whereOf(text, crystal) {
    const m = /^\(([^)]*)\)$/.exec(String(text || ''));
    if (!m) return text;
    const k = m[1].split(',').map(Number);
    if (k.length !== 3 || !k.every(Number.isFinite)) return text;
    const pi = crystal ? pathInfo(crystal) : null;
    if (pi && pi.ok) {
      const L = X().latticeOps(crystal.lattice, crystal.dim || 3);
      for (const [name, p] of Object.entries(pi.points)) {
        if (L.some((W) => W.every((w, i) => { const d = w[0] * k[0] + w[1] * k[1] + w[2] * k[2] - p[i]; return Math.abs(d - Math.round(d)) < 2e-3; }))) return name;
      }
    }
    return `(${k.map((v) => U().fmt(v, 3).replace(/^-/, '−')).join('; ')})`;
  }
  function summaryLine(st) {
    const p = st.pbc;
    const f = (v, d = 2) => U().fmt(v, d);
    if (p.metal) return `metalik, Fermi düzeyi ${f(p.fermi_eV)} eV`;
    return p.gap ? (p.gap.direct ? `doğrudan bant aralığı ${f(p.gap.value_eV)} eV` : `dolaylı bant aralığı ${f(p.gap.value_eV)} eV (en küçük doğrudan geçiş ${f(p.gap.direct_eV)} eV)`) : '';
  }
  function summaryRows(rec) {
    const st = extract(rec);
    if (!st) return [];
    const p = st.pbc;
    const out = [];
    if (p.gap) out.push({ key: 'bandgap', label: p.gap.direct ? 'Bant aralığı (doğrudan)' : 'Bant aralığı (dolaylı)', value: p.gap.value_eV, unit: 'eV', kind: 'plain', digits: 3, detail: p.gap.vbm_at ? `${whereOf(p.gap.vbm_at, crystalOfStep(st))} → ${whereOf(p.gap.cbm_at, crystalOfStep(st))}` : null });
    else out.push({ key: 'bandgap', label: 'Bant aralığı', value: 'metalik', kind: 'text', detail: `Fermi düzeyi ${U().fmt(p.fermi_eV, 3)} eV` });
    if (p.eos) out.push({ key: 'modulus', label: p.dim === 3 ? 'Yığın modülü (B₀)' : 'Esneklik modülü', value: p.eos.modulus, unit: p.eos.unit, kind: 'plain', digits: 1 });
    if (Number.isFinite(p.total_moment)) out.push({ key: 'moment', label: 'Manyetik moment (hücre başına)', value: p.total_moment, unit: 'μB', kind: 'plain', digits: 3 });
    out.push({ key: 'kmesh', label: 'k ağı', value: p.kmesh.join(' × '), kind: 'text', detail: `${p.nk} bağımsız nokta` });
    return out;
  }

  const state = new Map(); // hesap → grafik ayarları
  function render(box, env, st) {
    const { h, rec } = env;
    const p = st.pbc;
    const f = (v, d = 3) => (v == null || !Number.isFinite(v) ? '—' : U().fmt(v, d).replace(/^-/, '−'));
    const head = (t, r) => h('div', { class: 'calc-sec-head' }, h('h4', { text: t }), r ? h('span', { class: 'muted', text: r }) : null);
    const kv = (rows) => h('table', { class: 'calc-table' }, h('tbody', {}, rows.filter(Boolean).map(([k, v, d]) => h('tr', {}, h('th', { text: k }), h('td', { class: 'num' }, h('span', { text: v }), d ? h('div', { class: 'calc-detail muted', text: d }) : null)))));
    const tbl = (cols, rows) => h('div', { class: 'calc-table-wrap' }, h('table', { class: 'calc-table' }, h('thead', {}, h('tr', {}, cols.map((c) => h('th', { text: c })))), h('tbody', {}, rows)));
    const btn = (label, title, onclick) => h('button', { type: 'button', class: 'btn ghost small', title, text: label, onclick });
    const id = rec.state && rec.state.id;
    if (!state.has(id)) state.set(id, { mode: 'l', sigma: 0.1, hidden: new Set(), lo: null, hi: null });
    const s = state.get(id);
    const crystal = crystalOfStep(st);

    box.append(head('Elektronik yapı', st.method_label));
    box.append(kv([
      p.gap ? [p.gap.direct ? 'Bant aralığı (doğrudan)' : 'Bant aralığı (dolaylı)', `${f(p.gap.value_eV)} eV`, p.gap.vbm_at ? `değerlik bandı tepesi ${whereOf(p.gap.vbm_at, crystal)}, iletkenlik bandı dibi ${whereOf(p.gap.cbm_at, crystal)}` : null] : ['Bant aralığı', 'metalik'],
      p.gap && !p.gap.direct ? ['En küçük doğrudan geçiş', `${f(p.gap.direct_eV)} eV`] : null,
      ['Fermi düzeyi', `${f(p.fermi_eV)} eV`, p.sigma_eV > 0 ? `doluluk genişletmesi ${f(p.sigma_eV, 2)} eV (${p.smear === 'fermi' ? 'Fermi–Dirac' : 'Gauss'})` : p.metal ? null : 'aralığın ortası'],
      Number.isFinite(p.total_moment) ? ['Manyetik moment', `${f(p.total_moment)} μB`, 'hücre başına'] : null,
      Number.isFinite(st.force_max) && st.gradient_EhBohr ? ['En büyük kuvvet', `${f(st.force_max * 51.4220675, 4)} eV/Å`] : null,
    ]));

    if ((p.bands || p.dos) && M3D.BandPlot) {
      const data = { bands: p.bands || null, dos: p.dos || null, ref_eV: p.ref_eV, gap: p.gap || null, metal: p.metal };
      const holder = h('div', { class: 'calc-plot calc-band-plot' });
      const nIn = (key, label, lo, hi, step) => {
        const i = h('input', { type: 'number', class: 'calc-num', min: String(lo), max: String(hi), step: String(step), 'aria-label': label, 'data-band': key });
        i.addEventListener('change', () => { const v = i.value === '' ? null : Number(i.value); if (v === null || (v >= lo && v <= hi)) { s[key] = v; plot.update(optsOf()); fill(); } });
        return i;
      };
      const lo = nIn('lo', 'En düşük enerji (eV)', -100, 50, 1);
      const hi = nIn('hi', 'En yüksek enerji (eV)', -50, 100, 1);
      const sg = nIn('sigma', 'DOS genişletmesi (eV)', 0.01, 2, 0.05);
      const mode = h('select', { 'aria-label': 'DOS ayrıştırması', 'data-band': 'mode', onchange: () => { s.mode = mode.value; s.hidden = new Set(); plot.update(optsOf()); chips(); } },
        [['l', 'Element ve orbital'], ['el', 'Element'], ['site', 'Atom ve orbital'], ['none', 'Yalnız toplam']].map(([k, t]) => h('option', { value: k, selected: s.mode === k, text: t })));
      const chipBox = h('div', { class: 'calc-band-legend' });
      const optsOf = () => ({ mode: s.mode, sigma: s.sigma || 0.1, hidden: s.hidden, lo: s.lo == null ? undefined : s.lo, hi: s.hi == null ? undefined : s.hi });
      const lbl = (t, x) => h('label', { class: 'calc-pl-opt' }, h('span', { text: t }), x);
      box.append(head(p.bands && p.dos ? 'Bant yapısı ve durum yoğunluğu' : p.bands ? 'Bant yapısı' : 'Durum yoğunluğu', p.bands && p.bands.E.length > 1 ? 'düz çizgi: spin ↑, kesikli çizgi: spin ↓' : null),
        h('div', { class: 'calc-vib-ctl' }, lbl('Enerji (eV)', lo), lbl('–', hi), p.dos ? lbl('Genişletme (eV)', sg) : null, p.dos ? lbl('Ayrıştırma', mode) : null), holder, chipBox);
      const plot = M3D.BandPlot.create(holder, data, optsOf());
      if (env.addPlot) env.addPlot(plot);
      const fill = () => { const q = plot.options(); lo.value = String(q.lo); hi.value = String(q.hi); sg.value = String(s.sigma || 0.1); };
      function chips() {
        chipBox.textContent = '';
        for (const g of plot.groups()) {
          const i = h('input', { type: 'checkbox', checked: !s.hidden.has(g.key), onchange: () => { if (i.checked) s.hidden.delete(g.key); else s.hidden.add(g.key); plot.update(optsOf()); } });
          chipBox.append(h('label', { class: 'calc-check' }, i, h('span', { class: 'calc-layer-dot', style: `background:${g.color}` }), h('span', { text: g.label })));
        }
        if (p.dos) chipBox.append(h('span', { class: 'muted' }, h('span', { class: 'calc-layer-dot', style: 'background:#5b687d' }), h('span', { text: 'Toplam' })));
      }
      fill();
      chips();
      const save = (name, kind, get) => btn(name, `${name} olarak kaydet`, async () => { if (env.saveOutput) await env.saveOutput(await get(), `${env.base}-${kind}`, name === 'PNG' ? 'dataurl' : 'text'); });
      box.append(h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Grafiği kaydet:' }),
        env.svgToPNG ? save('PNG', 'bant.png', () => env.svgToPNG(plot.svg(), 760, 460)) : null, save('SVG', 'bant.svg', () => plot.svg()),
        p.bands ? save('Bantlar CSV', 'bantlar.csv', () => plot.bandsCSV()) : null, p.dos ? save('DOS CSV', 'dos.csv', () => plot.dosCSV()) : null));
      if (p.vacuum_ref && !p.metal) box.append(h('p', { class: 'calc-note muted', text: 'Katman ve zincirde boş bantlar boşluğa yayılmış durumları da içerebilir.' }));
    }

    if (p.eos) {
      const e = p.eos;
      const c = crystal && X().cellOf(crystal.lattice);
      const unit = { 3: 'Å³', 2: 'Å²', 1: 'Å' }[e.dim];
      box.append(head('Hal denklemi', e.dim === 3 ? 'Birch–Murnaghan' : 'üçüncü derece uydurma'));
      const holder = h('div', { class: 'calc-plot' });
      box.append(holder);
      if (M3D.Plot && env.addPlot) {
        const kc = U().fromEh ? (x) => (x - e.E0) * 27.211386 * 1000 : (x) => x;
        const q = M3D.Plot.create(holder, { xLabel: `${{ 3: 'Hacim', 2: 'Alan', 1: 'Uzunluk' }[e.dim]} (${unit})`, yLabel: 'E − E₀ (meV)', ariaLabel: 'Hal denklemi',
          series: [...(e.curve ? [{ name: 'Uydurma', x: e.curve.v, y: e.curve.E.map(kc), pickable: false, markers: false }] : []), { name: 'Hesap', x: e.v, y: e.E.map(kc), line: !e.curve, color: '#d97706' }] });
        env.addPlot(q);
      }
      box.append(kv([[e.dim === 3 ? 'Denge hacmi' : e.dim === 2 ? 'Denge alanı' : 'Denge uzunluğu', `${f(e.v0, 4)} ${unit}`], c ? ['Denge hücresi', `a = ${f(c.a, 4)}${e.dim > 1 ? `, b = ${f(c.b, 4)}` : ''}${e.dim > 2 ? `, c = ${f(c.c, 4)}` : ''} Å`, `başlangıca göre ${f((e.scale - 1) * 100, 2)} %`] : null,
        [e.dim === 3 ? 'Yığın modülü B₀' : 'Esneklik modülü', `${f(e.modulus, 1)} ${e.unit}`, e.bp != null ? `B₀′ = ${f(e.bp, 2)}` : null]]));
    }
    if (p.opt) box.append(head('Atom konumları', p.opt.converged ? 'yakınsadı' : 'yakınsamadı'), h('p', { class: 'calc-note muted', text: `${p.opt.cycles} adım, son en büyük kuvvet ${f(p.opt.steps[p.opt.steps.length - 1].gmax * 51.4220675, 4)} eV/Å.` }));

    if (crystal) {
      const c = X().cellOf(crystal.lattice);
      const grad = st.gradient_EhBohr;
      box.append(head('Birim hücre', DIM_TR[p.dim]), kv([
        ['Örgü sabitleri', p.dim === 3 ? `${f(c.a, 4)}, ${f(c.b, 4)}, ${f(c.c, 4)} Å` : p.dim === 2 ? `${f(c.a, 4)}, ${f(c.b, 4)} Å` : `${f(c.a, 4)} Å`, p.dim === 3 ? `α, β, γ = ${f(c.alpha, 2)}°, ${f(c.beta, 2)}°, ${f(c.gamma, 2)}°` : p.dim === 2 ? `γ = ${f(c.gamma, 2)}°` : null],
        p.dim === 3 ? ['Hacim', `${f(p.volume_A3, 3)} Å³`] : null,
        ['k ağı', p.kmesh.join(' × '), `${p.nk} bağımsız nokta, ${p.nops} bakışım işlemi${p.dos_kmesh ? `; DOS ${p.dos_kmesh.join(' × ')}` : ''}`],
        ['Temel set', p.basis, `${p.nao} fonksiyon, ${f(p.nelec, 0)} değerlik elektronu; çekirdek potansiyeli ${p.pseudo}`],
        ['Yoğunluk ızgarası', p.mesh.join(' × '), `kesme ${f(p.cutoff_Eh, 0)} Eₕ`],
      ]));
      const fr = crystal.atoms;
      box.append(head('Atomlar'), tbl(['Atom', 'x', 'y', 'z (kesirli)', 'Yük (e)', ...(p.moments ? ['Moment (μB)'] : []), ...(grad ? ['Kuvvet (eV/Å)'] : [])], fr.slice(0, 200).map((a, i) => h('tr', {}, h('th', { text: `${a[0]}${i + 1}` }),
        ...[a[1], a[2], a[3]].map((v) => h('td', { class: 'num', text: f(v, 4) })), h('td', { class: 'num', text: f(p.charges[i], 3) }), p.moments ? h('td', { class: 'num', text: f(p.moments[i], 3) }) : null, grad ? h('td', { class: 'num', text: f(Math.hypot(...grad[i]) * 51.4220675, 4) }) : null))),
      h('div', { class: 'calc-export' }, btn('CIF kaydet', 'Sonuç yapısını CIF olarak kaydeder', () => env.saveOutput && env.saveOutput(X().toCif({ ...crystal, title: env.base }), `${env.base}.cif`, 'text')),
        env.onAction ? btn('Bu hücreyle yeni hesap', 'Sonuç yapısını aynı ayarlarla kuruluma alır', () => env.onAction('pbcNext', rec, { crystal })) : null));
    }
    if (p.bands) {
      const marks = p.bands.marks.filter((m, i, a) => a.findIndex((q) => q.label === m.label) === i).slice(0, 14);
      const near = (m) => { let i = 0; p.bands.x.forEach((x, j) => { if (Math.abs(x - m.x) < 1e-4) i = j; }); return i; };
      box.append(h('details', { class: 'calc-det' }, h('summary', { text: 'Özel noktalarda bant uçları' }), tbl(['Nokta', 'k (kesirli)', 'En yüksek dolu (eV)', 'En düşük boş (eV)'], marks.map((m) => {
        const v = p.bands.E.flatMap((q) => q[near(m)]).filter((x) => x != null).map((x) => x - p.ref_eV);
        const occ = v.filter((x) => x <= 1e-3);
        const emp = v.filter((x) => x > 1e-3);
        return h('tr', {}, h('th', { text: m.label }), h('td', { class: 'num', text: m.k.map((x) => f(x, 3)).join('; ') }), h('td', { class: 'num', text: occ.length ? f(Math.max(...occ)) : '—' }), h('td', { class: 'num', text: emp.length ? f(Math.min(...emp)) : '—' }));
      }))));
    }
  }

  M3D.CalcPeriodic = {
    BASES, BASIS, VALENCE, QUALITY, DENSITY, RELAX, SPIN, SMEAR, DIM_TR, SETUP_KEYS, STRUCTURE_KEYS, CAL, defaults, on, isHybrid, crystalOf, pathInfo, pathOf, kmeshOf, parseMoments, valenceOf, naoOf, points,
    validate, estimate, level, stepOptions, multOf, label, setupOfStep, resetStructure, sanitize, inputRows, symInfo,
    sceneOf, wideView, buildSetup, extract, crystalOfStep, whereOf, summaryLine, summaryRows, render,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcPeriodic;
})(typeof window !== 'undefined' ? window : globalThis);
