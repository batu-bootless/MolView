/*
 * Analitik hesaplar (saf, DOM yok): kütle spektrumu izotop deseni ve addükt tablosu.
 * İzotop kütle ve bollukları doğa sabitleridir (NIST). Desen, her elementin izotop dağılımının
 * atom sayısı kadar katlanmasıyla (çok terimli evrişim) hesaplanır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const PROTON = 1.0072764665; // proton kütlesi (yük düzeltmesi)
  const ELECTRON = 0.00054858;

  // Element → [[kütle, bolluk], …] (başlıca izotoplar)
  const ISO = {
    H: [[1.0078250319, 0.999885], [2.0141017779, 0.000115]],
    C: [[12.0, 0.9893], [13.0033548378, 0.0107]],
    N: [[14.0030740052, 0.99632], [15.0001088984, 0.00368]],
    O: [[15.9949146221, 0.99757], [16.9991315, 0.00038], [17.9991604, 0.00205]],
    F: [[18.9984032, 1.0]],
    Na: [[22.98976928, 1.0]],
    Mg: [[23.9850417, 0.7899], [24.98583702, 0.1], [25.98259304, 0.1101]],
    Al: [[26.98153863, 1.0]],
    Si: [[27.9769265327, 0.922297], [28.97649472, 0.046832], [29.97377022, 0.030872]],
    P: [[30.97376151, 1.0]],
    S: [[31.97207069, 0.9493], [32.9714585, 0.0076], [33.96786683, 0.0429], [35.96708088, 0.0002]],
    Cl: [[34.96885271, 0.7578], [36.9659026, 0.2422]],
    K: [[38.9637069, 0.932581], [39.96399867, 0.000117], [40.96182597, 0.067302]],
    Ca: [[39.9625912, 0.96941], [43.9554811, 0.02086]],
    Br: [[78.9183376, 0.5069], [80.916291, 0.4931]],
    I: [[126.904473, 1.0]],
    B: [[10.0129371, 0.199], [11.0093055, 0.801]],
    Se: [[79.9165218, 0.4961], [77.9173091, 0.2377], [75.9192136, 0.0937]],
  };

  function parseFormula(formula) {
    const counts = {};
    for (const m of String(formula || '').matchAll(/([A-Z][a-z]?)(\d*)/g)) {
      if (!m[1]) continue;
      counts[m[1]] = (counts[m[1]] || 0) + (m[2] ? +m[2] : 1);
    }
    return counts;
  }
  const monoisotopic = (counts) => {
    let m = 0;
    for (const [el, n] of Object.entries(counts)) {
      const iso = ISO[el];
      if (iso) m += iso[0][0] * n;
    }
    return m;
  };

  // İki dağılımın evrişimi (kütle kayması toplanır, bolluk çarpılır); yakın tepeler birleştirilir
  function convolve(a, b, limit = 0.0005) {
    const out = [];
    for (const [ma, pa] of a) for (const [mb, pb] of b) out.push([ma + mb, pa * pb]);
    out.sort((x, y) => x[0] - y[0]);
    const merged = [];
    for (const [mz, p] of out) {
      const last = merged[merged.length - 1];
      if (last && Math.abs(last[0] - mz) < 0.02) {
        const tp = last[1] + p;
        last[0] = (last[0] * last[1] + mz * p) / tp;
        last[1] = tp;
      } else merged.push([mz, p]);
    }
    return merged.filter((x) => x[1] > limit).slice(0, 40);
  }
  function elementDist(iso, n) {
    let dist = [[0, 1]];
    let base = iso.map(([m, p]) => [m, p]);
    let k = n;
    // Üslü katlama (binary exponentiation)
    while (k > 0) {
      if (k & 1) dist = convolve(dist, base);
      k >>= 1;
      if (k > 0) base = convolve(base, base);
    }
    return dist;
  }

  /** Nötr molekül formülünden izotop deseni: [{ mz, rel }] (en yüksek tepe %100). */
  function isotopePattern(formula, { topN = 10 } = {}) {
    const counts = parseFormula(formula);
    let dist = [[0, 1]];
    for (const [el, n] of Object.entries(counts)) {
      if (!ISO[el] || !n) continue;
      dist = convolve(dist, elementDist(ISO[el], n));
    }
    if (!dist.length) return [];
    const max = Math.max(...dist.map((d) => d[1]));
    return dist
      .map(([mz, p]) => ({ mz, rel: (p / max) * 100 }))
      .filter((d) => d.rel >= 0.1)
      .sort((a, b) => b.rel - a.rel)
      .slice(0, topN)
      .sort((a, b) => a.mz - b.mz);
  }

  // Addüktler: ad, Δm (yük başına), yük, mod. m/z = (M·nM + Δtoplam) / |z|
  const ADDUCTS = [
    { name: '[M+H]⁺', dm: PROTON, z: 1, nM: 1, mode: '+' },
    { name: '[M+Na]⁺', dm: 22.98922 - ELECTRON, z: 1, nM: 1, mode: '+' },
    { name: '[M+K]⁺', dm: 38.96316 - ELECTRON, z: 1, nM: 1, mode: '+' },
    { name: '[M+NH₄]⁺', dm: 18.033823 - ELECTRON, z: 1, nM: 1, mode: '+' },
    { name: '[M+H–H₂O]⁺', dm: PROTON - 18.010565, z: 1, nM: 1, mode: '+' },
    { name: '[M+2H]²⁺', dm: 2 * PROTON, z: 2, nM: 1, mode: '+' },
    { name: '[2M+H]⁺', dm: PROTON, z: 1, nM: 2, mode: '+' },
    { name: '[2M+Na]⁺', dm: 22.98922 - ELECTRON, z: 1, nM: 2, mode: '+' },
    { name: '[M–H]⁻', dm: -PROTON, z: 1, nM: 1, mode: '−' },
    { name: '[M+Cl]⁻', dm: 34.96940 + ELECTRON, z: 1, nM: 1, mode: '−' },
    { name: '[M+HCOO]⁻', dm: 44.998201 + ELECTRON, z: 1, nM: 1, mode: '−' },
    { name: '[M+CH₃COO]⁻', dm: 59.013851 + ELECTRON, z: 1, nM: 1, mode: '−' },
    { name: '[M–2H]²⁻', dm: -2 * PROTON, z: 2, nM: 1, mode: '−' },
  ];
  function adducts(monoMass) {
    return ADDUCTS.map((a) => ({ name: a.name, mode: a.mode, z: a.z, mz: (monoMass * a.nM + a.dm) / a.z }));
  }
  const ppm = (measured, exact) => ((measured - exact) / exact) * 1e6;

  // İyon türleri: izotop zarfı, seçilen iyon için hesaplanır. add/rem: formüle eklenen/çıkarılan
  // atomlar; nM: molekül sayısı; z: yük; mode: '+' katyon (elektron eksilir) / '−' anyon (eklenir).
  const IONS = [
    { key: 'M', name: '[M]⁺•', add: {}, rem: {}, nM: 1, z: 1, mode: '+' },
    { key: 'M+H', name: '[M+H]⁺', add: { H: 1 }, rem: {}, nM: 1, z: 1, mode: '+' },
    { key: 'M+Na', name: '[M+Na]⁺', add: { Na: 1 }, rem: {}, nM: 1, z: 1, mode: '+' },
    { key: 'M+K', name: '[M+K]⁺', add: { K: 1 }, rem: {}, nM: 1, z: 1, mode: '+' },
    { key: 'M+NH4', name: '[M+NH₄]⁺', add: { N: 1, H: 4 }, rem: {}, nM: 1, z: 1, mode: '+' },
    { key: 'M+2H', name: '[M+2H]²⁺', add: { H: 2 }, rem: {}, nM: 1, z: 2, mode: '+' },
    { key: 'M-H', name: '[M–H]⁻', add: {}, rem: { H: 1 }, nM: 1, z: 1, mode: '−' },
    { key: 'M+Cl', name: '[M+Cl]⁻', add: { Cl: 1 }, rem: {}, nM: 1, z: 1, mode: '−' },
  ];
  function ionCounts(baseCounts, ion) {
    const c = {};
    for (const [el, n] of Object.entries(baseCounts)) c[el] = n * (ion.nM || 1);
    for (const [el, n] of Object.entries(ion.add || {})) c[el] = (c[el] || 0) + n;
    for (const [el, n] of Object.entries(ion.rem || {})) c[el] = (c[el] || 0) - n;
    return c;
  }
  /** Seçilen iyonun izotop zarfı: [{ mz, rel }] (en yüksek tepe %100, m/z artan). */
  function ionPattern(formula, ionKey = 'M', { topN = 24 } = {}) {
    const ion = IONS.find((i) => i.key === ionKey) || IONS[0];
    const counts = ionCounts(parseFormula(formula), ion);
    for (const n of Object.values(counts)) if (n < 0) return [];
    let dist = [[0, 1]];
    for (const [el, n] of Object.entries(counts)) {
      if (!ISO[el] || !n) continue;
      dist = convolve(dist, elementDist(ISO[el], n));
    }
    if (!dist.length) return [];
    const z = ion.z || 1;
    const sign = ion.mode === '+' ? -1 : 1; // katyon elektron kaybeder, anyon kazanır
    const peaks = dist.map(([mass, p]) => [(mass + sign * z * ELECTRON) / z, p]);
    const max = Math.max(...peaks.map((x) => x[1]));
    return peaks
      .map(([mz, p]) => ({ mz, rel: (p / max) * 100 }))
      .filter((d) => d.rel >= 0.05)
      .sort((a, b) => b.rel - a.rel)
      .slice(0, topN)
      .sort((a, b) => a.mz - b.mz);
  }
  /** Hangi iyon türlerinin bu formül için geçerli olduğunu döndürür (ör. [M–H]⁻ için H gerekir). */
  function availableIons(formula) {
    const base = parseFormula(formula);
    return IONS.filter((ion) => Object.values(ionCounts(base, ion)).every((n) => n >= 0));
  }

  M3D.Analytics = { ISO, parseFormula, monoisotopic, isotopePattern, ionPattern, IONS, availableIons, adducts, ppm, PROTON };
})(typeof window !== 'undefined' ? window : globalThis);
