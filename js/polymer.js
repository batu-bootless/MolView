/*
 * Polimer kurucu: monomerden zincir, taktisite, kopolimer dizisi, molekül ağırlığı dağılımı.
 *
 * Monomer, iki bağlanma ucu (*) olan bir SMILES ile verilir: "*CC*" (etilen), "*CC(C)*" (propilen).
 * Zincir, bu uçlar birleştirilerek kurulur; uç gruplar (varsayılan hidrojen) iki yana eklenir.
 * Taktisite, yan grup taşıyan omurga karbonunun yapısal tanımıyla (@ / @@) verilir; tanım yalnız
 * stereo merkezi olan monomerlerde yazılır.
 *
 * Dağılımlar:
 *   Flory–Schulz (basamaklı polimerleşme, dönüşüm p): w(n) = n p^(n−1) (1−p)², Mn = M0/(1−p),
 *     Mw = M0 (1+p)/(1−p), Đ = 1 + p.
 *   Schulz–Zimm (k): Đ = 1 + 1/k; w(n) ∝ n^k e^(−k n / Nn).
 *
 * Saf hesap: DOM yok, ağ yok (tests/unit/polymer.test.js).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const CH = () => {
    if (!M3D.CHEM && typeof require === 'function') require('./data/chem.js');   // M3D.CHEM'i kurar
    return M3D.CHEM || null;
  };

  const MAX_UNITS = 500;

  /**
   * Hazır monomerler. smiles: iki ucu * ile yazılmış yinelenen birim.
   * stereo: yan grup taşıyan karbonun yazımı; taktisite burada @/@@ ile değişir.
   * kind: 'katılma' (vinil) ya da 'yoğunlaşma'.
   */
  const MONOMERS = [
    { key: 'etilen', name: 'Etilen', smiles: '*CC*', kind: 'katılma' },
    { key: 'propilen', name: 'Propilen', smiles: '*CC(C)*', stereo: '*C[C{S}H](C)*', kind: 'katılma' },
    { key: 'stiren', name: 'Stiren', smiles: '*CC(c1ccccc1)*', stereo: '*C[C{S}H](c1ccccc1)*', kind: 'katılma' },
    { key: 'vinil-klorur', name: 'Vinil klorür', smiles: '*CC(Cl)*', stereo: '*C[C{S}H](Cl)*', kind: 'katılma' },
    { key: 'vinil-alkol', name: 'Vinil alkol', smiles: '*CC(O)*', stereo: '*C[C{S}H](O)*', kind: 'katılma' },
    { key: 'vinil-asetat', name: 'Vinil asetat', smiles: '*CC(OC(C)=O)*', stereo: '*C[C{S}H](OC(C)=O)*', kind: 'katılma' },
    { key: 'akrilonitril', name: 'Akrilonitril', smiles: '*CC(C#N)*', stereo: '*C[C{S}H](C#N)*', kind: 'katılma' },
    { key: 'metil-metakrilat', name: 'Metil metakrilat', smiles: '*CC(C)(C(=O)OC)*', kind: 'katılma' },
    { key: 'tetrafloroetilen', name: 'Tetrafloroetilen', smiles: '*C(F)(F)C(F)(F)*', kind: 'katılma' },
    { key: 'butadien', name: '1,3-Bütadien (1,4-katılma)', smiles: '*CC=CC*', kind: 'katılma' },
    { key: 'izopren', name: 'İzopren (1,4-katılma)', smiles: '*CC(C)=CC*', kind: 'katılma' },
    { key: 'etilen-oksit', name: 'Etilen oksit', smiles: '*OCC*', kind: 'yoğunlaşma' },
    { key: 'laktik-asit', name: 'Laktik asit', smiles: '*OC(C)C(=O)*', stereo: '*O[C{S}H](C)C(=O)*', kind: 'yoğunlaşma' },
    { key: 'kaprolaktam', name: 'Kaprolaktam (naylon 6)', smiles: '*NCCCCCC(=O)*', kind: 'yoğunlaşma' },
    { key: 'etilen-tereftalat', name: 'Etilen tereftalat', smiles: '*OCCOC(=O)c1ccc(cc1)C(=O)*', kind: 'yoğunlaşma' },
    { key: 'dimetilsiloksan', name: 'Dimetilsiloksan', smiles: '*O[Si](C)(C)*', kind: 'yoğunlaşma' },
    { key: 'bisfenol-a-karbonat', name: 'Bisfenol A karbonat', smiles: '*Oc1ccc(cc1)C(C)(C)c1ccc(cc1)OC(=O)*', kind: 'yoğunlaşma' },
  ];
  function monomer(k) {
    const m = MONOMERS.find((x) => x.key === k || x.name === k);
    if (!m) throw new Error(`Bilinmeyen monomer: ${k}`);
    return m;
  }

  /** Belirlenimci rastgele sayı (aynı tohum → aynı dizi). */
  function rng(seed) {
    let s = (Math.round(Number(seed) || 0) % 2147483647) || 42;
    if (s < 0) s += 2147483646;
    return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }

  /** Bir SMILES parçasının kaba formülü (basit ayrıştırma; parantez ve halka numaraları atlanır). */
  function formulaOf(smi) {
    const out = {};
    const add = (el, n = 1) => { out[el] = (out[el] || 0) + n; };
    const s = String(smi);                       // * bir bağlanma ucudur: bağ sayılır, formüle yazılmaz
    let i = 0;
    let prevHeavy = null;
    const valence = { C: 4, N: 3, O: 2, S: 2, P: 3, F: 1, Cl: 1, Br: 1, I: 1, Si: 4, B: 3 };
    const bonds = {};
    const bump = (el) => { prevHeavy = el; bonds[el] = bonds[el] || []; };
    let order = 1;
    const link = (a, b, o) => { if (a == null || b == null) return; a.n += o; b.n += o; };
    const atoms = [];
    const rings = {};
    let last = null;
    const stack = [];
    while (i < s.length) {
      const c = s[i];
      if (c === '(') { stack.push(last); i++; continue; }
      if (c === ')') { last = stack.pop(); i++; continue; }
      if (c === '-') { order = 1; i++; continue; }
      if (c === '=') { order = 2; i++; continue; }
      if (c === '#') { order = 3; i++; continue; }
      if (c === '/' || c === '\\') { i++; continue; }
      if (c === '.') { last = null; i++; continue; }
      if (/[0-9]/.test(c)) {
        const r = c;
        if (rings[r]) { link(rings[r], last, 1); rings[r] = null; } else rings[r] = last;
        i++; continue;
      }
      if (c === '%') { i += 3; continue; }
      let el = null;
      let hs = null;
      let arom = false;
      if (c === '*') {
        const at = { el: '*', n: 0, arom: false, hs: 0 };
        atoms.push(at);
        link(last, at, order);
        order = 1;
        last = at;
        i++;
        continue;
      }
      if (c === '[') {
        const end = s.indexOf(']', i);
        const tok = s.slice(i + 1, end);
        const m = /^(\d*)([A-Z][a-z]?|[cnops])((?:@{1,2})?)(?:H(\d*))?/.exec(tok);
        if (!m) { i = end + 1; continue; }
        el = m[2];
        hs = m[4] === undefined ? 0 : (m[4] === '' ? 1 : Number(m[4]));
        arom = /^[cnops]$/.test(el);
        if (arom) el = el.toUpperCase();
        i = end + 1;
      } else if (/[A-Z]/.test(c)) {
        const two = s.slice(i, i + 2);
        el = /^(Cl|Br|Si|Se|Na|Li|Mg|Al|Ca|Zn|Fe)$/.test(two) ? two : c;
        i += el.length;
      } else if (/[a-z]/.test(c)) {
        el = c.toUpperCase(); arom = true; i += 1;
      } else { i++; continue; }
      const at = { el, n: 0, arom, hs };
      atoms.push(at);
      link(last, at, order);
      order = 1;
      last = at;
      bump(el);
    }
    for (const a of atoms) {
      if (a.el === '*') continue;                // bağlanma ucu formüle girmez
      add(a.el);
      if (a.hs != null) { add('H', a.hs); continue; }
      const v = valence[a.el];
      if (v == null) continue;
      const used = a.n + (a.arom ? 1 : 0);
      const h = Math.max(0, v - used);
      if (h) add('H', h);
    }
    void prevHeavy; void bonds;
    return out;
  }

  const formulaText = (f) => Object.keys(f).filter((e) => f[e] > 0).sort((a, b) => (a === 'C' ? -1 : b === 'C' ? 1 : a === 'H' ? -1 : b === 'H' ? 1 : a.localeCompare(b))).map((e) => `${e}${f[e] > 1 ? f[e] : ''}`).join('');

  /** Bir SMILES parçasının kütlesi (g/mol). */
  function massOf(smi) {
    const f = formulaOf(smi);
    const A = (CH() || {}).ATOMIC_MASS || {};
    let m = 0;
    for (const [e, n] of Object.entries(f)) {
      if (!n) continue;
      if (A[e] === undefined) throw new Error(`Kütlesi bilinmeyen element: ${e}`);
      m += A[e] * n;
    }
    return m;
  }

  /**
   * Kopolimer dizisi: mode 'homo' | 'ardışık' (alternating) | 'blok' | 'rastgele'.
   * kinds: monomer anahtarları; ratio: rastgele dizide oranlar.
   */
  function sequence(kinds, o = {}) {
    const n = Math.max(1, Math.round(Number(o.n ?? 10)));
    if (n > MAX_UNITS) throw new Error(`Zincirde en çok ${MAX_UNITS} birim olabilir`);
    const ks = (Array.isArray(kinds) ? kinds : [kinds]).filter(Boolean);
    if (!ks.length) throw new Error('Monomer seçilmedi');
    const mode = o.mode || (ks.length > 1 ? 'ardışık' : 'homo');
    if (ks.length === 1 || mode === 'homo') return Array.from({ length: n }, () => ks[0]);
    if (mode === 'ardışık') return Array.from({ length: n }, (_, i) => ks[i % ks.length]);
    if (mode === 'blok') {
      // ratio sayıysa ilk bloğun payı (0–1), yoksa bloklar eşit bölünür
      if (ks.length === 2 && typeof o.ratio === 'number' && o.ratio > 0 && o.ratio < 1) {
        const first = Math.max(1, Math.min(n - 1, Math.round(n * o.ratio)));
        return Array.from({ length: n }, (_, i) => (i < first ? ks[0] : ks[1]));
      }
      const per = Math.max(1, Math.round(n / ks.length));
      return Array.from({ length: n }, (_, i) => ks[Math.min(ks.length - 1, Math.floor(i / per))]);
    }
    const r = rng(o.seed ?? 7);
    const w = (Array.isArray(o.ratio) && o.ratio.length === ks.length ? o.ratio
      : (ks.length === 2 && typeof o.ratio === 'number' && o.ratio > 0 && o.ratio < 1 ? [o.ratio, 1 - o.ratio] : ks.map(() => 1)))
      .map((x) => Math.max(0, Number(x) || 0));
    const tot = w.reduce((a, b) => a + b, 0) || 1;
    return Array.from({ length: n }, () => {
      let x = r() * tot;
      for (let i = 0; i < ks.length; i++) { x -= w[i]; if (x <= 0) return ks[i]; }
      return ks[ks.length - 1];
    });
  }

  /** Birimin SMILES'ini taktisiteye göre yazar. */
  function unitSmiles(m, tac, i, rand) {
    if (!m.stereo || !tac || tac === 'ataktik-yok') return m.smiles;
    let mark = '@';
    if (tac === 'sindiyotaktik') mark = i % 2 === 0 ? '@' : '@@';
    else if (tac === 'ataktik') mark = (rand ? rand() : 0.5) < 0.5 ? '@' : '@@';
    else if (tac === 'izotaktik') mark = '@';
    else return m.smiles;
    return m.stereo.replace('{S}', mark);
  }

  /**
   * Zincirin SMILES'i. seq: monomer anahtarları dizisi.
   * caps: [baş, kuyruk] uç grupları ('H' ya da bir SMILES parçası, ör. 'C' metil).
   */
  function smiles(seq, o = {}) {
    const list = (Array.isArray(seq) ? seq : [seq]).map((k) => {
      const m = monomer(k);
      if (!m) throw new Error(`Bilinmeyen monomer: ${k}`);
      return m;
    });
    if (!list.length) throw new Error('Monomer seçilmedi');
    if (list.length > MAX_UNITS) throw new Error(`Zincirde en çok ${MAX_UNITS} birim olabilir`);
    const tac = o.tacticity || null;
    const r = rng(o.seed ?? 7);
    const caps = o.caps || ['H', 'H'];
    const cap = (c) => (!c || c === 'H' || c === 'h' ? '' : String(c));
    const last = list.length - 1;
    const openEnd = (i) => (i === 0 && !cap(caps[0])) || (i === last && !cap(caps[1]));
    const parts = list.map((m, i) => {
      // Zincir ucundaki birim hidrojenle kapanıyorsa stereo merkezi yazılmaz: uçtaki
      // merkezin yapılandırması tanımsızdır ve açık hidrojen sayısı eksik kalırdı.
      const u = unitSmiles(m, openEnd(i) ? null : tac, i, r);
      const open = u.indexOf('*');
      const close = u.lastIndexOf('*');
      if (open < 0 || close === open) throw new Error(`Monomerde iki bağlanma ucu (*) olmalı: ${m.name}`);
      return u.slice(open + 1, close);
    });
    return `${cap(caps[0])}${parts.join('')}${cap(caps[1])}`;
  }

  /** Zincirin kütlesi, formülü ve atom sayısı. */
  function chain(seq, o = {}) {
    const smi = smiles(seq, o);
    const f = formulaOf(smi);
    const A = (CH() || {}).ATOMIC_MASS || {};
    let m = 0;
    for (const [e, n] of Object.entries(f)) { if (A[e] !== undefined) m += A[e] * n; }
    return { mass: m, formula: formulaText(f), counts: f, atoms: Object.values(f).reduce((a, b) => a + b, 0), smiles: smi };
  }

  /** Zincirin kütlesi (g/mol). */
  const mass = (seq, o = {}) => chain(seq, o).mass;

  /** Yinelenen birimin kütlesi (uç grupsuz). */
  function unitMass(key) {
    const m = monomer(key);
    if (!m) throw new Error(`Bilinmeyen monomer: ${key}`);
    return massOf(m.smiles);
  }

  /**
   * Molekül ağırlığı dağılımı.
   * model 'flory': p dönüşümü; model 'schulz': k biçim çarpanı ve hedef Nn.
   */
  function distribution(o = {}) {
    const M0 = Number(o.M0 ?? 0);
    if (!(M0 > 0)) throw new Error('Birim kütlesi gerekli');
    const max = Math.max(5, Math.round(Number(o.max ?? 200)));
    const model = o.model || 'flory';
    const n = [];
    const w = [];
    if (model === 'flory') {
      const p = Number(o.p ?? 0.95);
      if (!(p > 0 && p < 1)) throw new Error('Dönüşüm p, 0 ile 1 arasında olmalı');
      for (let i = 1; i <= max; i++) { n.push(i); w.push(i * (p ** (i - 1)) * (1 - p) ** 2); }
      const Mn = M0 / (1 - p);
      const Mw = (M0 * (1 + p)) / (1 - p);
      return { n, w, Mn, Mw, pdi: Mw / Mn, Nn: 1 / (1 - p), model, p };
    }
    const k = Math.max(0.2, Number(o.k ?? 2));
    const Nn = Math.max(1, Number(o.Nn ?? 50));
    let s = 0;
    for (let i = 1; i <= max; i++) { const v = (i ** k) * Math.exp((-k * i) / Nn); n.push(i); w.push(v); s += v; }
    for (let i = 0; i < w.length; i++) w[i] /= s || 1;
    const Mn = M0 * Nn;
    const Mw = Mn * (1 + 1 / k);
    return { n, w, Mn, Mw, pdi: 1 + 1 / k, Nn, model, k };
  }

  /** Zincirin özeti: birim sayısı, kütle, formül, taktisite ve dizi bilgisi. */
  function info(seq, o = {}) {
    const list = Array.isArray(seq) ? seq : [seq];
    const m = chain(list, o);
    const counts = {};
    for (const k of list) counts[k] = (counts[k] || 0) + 1;
    const unit = list.map((k) => unitMass(k)).reduce((a, b) => a + b, 0) / list.length;
    return { units: list.length, mass: m.mass, formula: m.formula, atoms: m.atoms, composition: counts, unitMass: unit, smiles: smiles(list, o) };
  }

  const api = { MONOMERS, monomer, sequence, smiles, unitSmiles, chain, mass, unitMass, massOf, formulaOf, formulaText, distribution, info, rng, MAX_UNITS };
  M3D.Polymer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
