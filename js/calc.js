/*
 * Laboratuvar hesaplayıcıları (saf işlevler). Birimler: kütle g, hacim L, derişim mol/L (M).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const Calc = {
    // mol = kütle / molekül kütlesi; derişim = mol / hacim
    molarity({ mass, mw, volume }) {
      const mol = mass / mw;
      return { mol, molarity: mol / volume };
    },
    massFromMolarity({ molarity, mw, volume }) {
      const mol = molarity * volume;
      return { mol, mass: mol * mw };
    },
    // C1·V1 = C2·V2 → bilinmeyeni çöz
    dilution({ c1, v1, c2, v2 }) {
      if (v2 == null) return { v2: (c1 * v1) / c2 };
      if (c2 == null) return { c2: (c1 * v1) / v2 };
      if (v1 == null) return { v1: (c2 * v2) / c1 };
      if (c1 == null) return { c1: (c2 * v2) / v1 };
      return {};
    },
    // Kütle/hacim yüzdesi ve ppm (seyreltik sulu çözelti ≈ 1 g/mL)
    percentToMolarity({ percent, mw, density = 1 }) {
      // % (a/a) → M: (10 · % · yoğunluk) / MK
      return { molarity: (10 * percent * density) / mw };
    },
    ppmToMolarity({ ppm, mw, density = 1 }) {
      // ppm (mg/L ≈ µg/mL) → M: (ppm · yoğunluk) / (1000 · MK)
      return { molarity: (ppm * density) / (1000 * mw) };
    },
    // Henderson–Hasselbalch: pH = pKa + log10([A-]/[HA])
    buffer({ pKa, acid, base, pH }) {
      if (pH == null) return { pH: pKa + Math.log10(base / acid) };
      // Verilen pH için baz/asit oranı
      return { ratio: Math.pow(10, pH - pKa) };
    },
    // Sınırlayıcı reaktif ve kuramsal verim (iki reaktif, 1:1 oranla değil, stokiyometri katsayılı)
    yield_({ molA, coefA = 1, molB, coefB = 1, coefProduct = 1, mwProduct, actualMass }) {
      const eqA = molA / coefA;
      const eqB = molB / coefB;
      const limiting = eqA <= eqB ? 'A' : 'B';
      const prodMol = Math.min(eqA, eqB) * coefProduct;
      const theoMass = mwProduct ? prodMol * mwProduct : null;
      const pct = actualMass != null && theoMass ? (actualMass / theoMass) * 100 : null;
      return { limiting, prodMol, theoMass, yieldPct: pct };
    },
    // Saflık düzeltmesi: gerçek etken madde kütlesi
    purity({ mass, purityPct }) {
      return { effective: (mass * purityPct) / 100 };
    },
  };
  M3D.Calc = Calc;
})(typeof window !== 'undefined' ? window : globalThis);
