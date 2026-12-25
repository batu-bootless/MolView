/*
 * Yakınsama çalışması: bir ayarı (temel set, ızgara, k noktası, kesme) basamak basamak artırıp
 * enerjinin ne zaman oturduğunu bulur. Saf hesap; arayüz js/calc-study.js içinde.
 *
 *   KINDS                               → [{ key, label, field, unit, desc }]
 *   steps(kind, model, { crystal })     → [{ key, label, patch, cost, X? }] (X: korelasyon tutarlı kardinal sayı)
 *   analyze(points, { target, ref })    → { rows, best, limit, converged }
 *   cbs(points)                         → { E, kind, note } Helgaker iki noktalı sınır (X⁻³)
 *
 * points: [{ key, label, E (Eₕ), cost, X?, seconds? }] — sırayla, en ucuzdan pahalıya.
 * Fark ölçüsü kcal/mol'dür; "en ucuz seçenek" en büyük basamağa göre farkı hedefin altında kalan ilk basamaktır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const KCAL = 627.509474063;
  const fin = (x) => Number.isFinite(x);

  const KINDS = [
    { key: 'basis', label: 'Temel set', field: 'basis', desc: 'Aynı yöntemle artan temel setler; korelasyon tutarlı ailede sınıra uzatılır' },
    { key: 'grid', label: 'Yoğunluk ızgarası', field: 'grid', desc: 'DFT sayısal tümlev ızgarasının sıklığı' },
    { key: 'kpoints', label: 'k noktası ağı', field: 'pbcK', desc: 'Periyodik hesapta ters örgü örneklemesi' },
    { key: 'cutoff', label: 'Düzlem dalga ızgarası', field: 'pbcQuality', desc: 'Periyodik hesapta yoğunluk ızgarasının kalitesi' },
  ];
  const KIND = Object.fromEntries(KINDS.map((k) => [k.key, k]));

  // Artan temel set basamakları; cost: kabaca göreli maliyet (fonksiyon sayısının kübü değil, sıralama için)
  const BASIS_LADDERS = [
    { name: 'def2', keys: ['def2-svp', 'def2-tzvp', 'def2-qzvp'] },
    { name: 'cc', keys: ['cc-pvdz', 'cc-pvtz', 'cc-pvqz'], X: [2, 3, 4] },
    { name: 'aug-cc', keys: ['aug-cc-pvdz', 'aug-cc-pvtz', 'aug-cc-pvqz'], X: [2, 3, 4] },
    { name: 'pople', keys: ['6-31g(d)', '6-311g(d,p)', '6-311+g(2d,p)'] },
    { name: 'pcseg', keys: ['pcseg-1', 'pcseg-2'] },
    { name: 'x2c', keys: ['x2c-svpall', 'x2c-tzvpall', 'x2c-qzvpall'] },
  ];
  const GRIDS = [1, 2, 3, 4, 5];
  const QUALITY = ['fast', 'normal', 'fine'];

  /** Modelin bugünkü ayarına uyan basamaklar. */
  function steps(kind, model = {}, { crystal = null } = {}) {
    if (kind === 'basis') {
      const cur = String(model.basis || '').toLowerCase();
      const fam = BASIS_LADDERS.find((l) => l.keys.includes(cur)) || BASIS_LADDERS[0];
      const B = (M3D.CalcData && M3D.CalcData.BASIS) || {};
      return fam.keys.map((key, i) => ({
        key, label: (B[key] && B[key].label) || key, patch: { basis: key }, cost: Math.pow(i + 2, 3), X: fam.X ? fam.X[i] : null, family: fam.name,
      }));
    }
    if (kind === 'grid') {
      const cur = Number(model.grid) || 3;
      return GRIDS.filter((g) => g >= Math.min(2, cur)).map((g) => ({ key: `g${g}`, label: `Izgara ${g}`, patch: { grid: g }, cost: Math.pow(1.8, g) }));
    }
    if (kind === 'kpoints') {
      const base = kmesh(model, crystal);
      const out = [];
      for (let i = 0; i < 4; i++) {
        const m = base.map((n) => n + i);
        out.push({ key: m.join('x'), label: `${m.join(' × ')}`, patch: { pbcDensity: 'custom', pbcK: m.join(' ') }, cost: m[0] * m[1] * m[2] });
      }
      return out;
    }
    if (kind === 'cutoff') {
      const i = Math.max(0, QUALITY.indexOf(String(model.pbcQuality || 'normal')));
      return QUALITY.slice(Math.min(i, 1)).map((q, k) => ({ key: q, label: ({ fast: 'Kaba', normal: 'Normal', fine: 'İnce' })[q], patch: { pbcQuality: q }, cost: Math.pow(2, k + 1) }));
    }
    return [];
  }

  /** Hücre boyutundan kaba bir başlangıç k ağı (1 ya da 2 ile başlar). */
  function kmesh(model, crystal) {
    const txt = String(model.pbcK || '').trim();
    const given = txt ? txt.split(/[\s,;×x*]+/).filter(Boolean).map(Number).filter((n) => n >= 1) : [];
    if (given.length === 3) return given.map((n) => Math.max(1, Math.round(n)));
    const c = crystal && crystal.cell ? crystal.cell : null;
    if (!c) return [2, 2, 2];
    return ['a', 'b', 'c'].map((k) => Math.max(1, Math.min(8, Math.round(20 / (Number(c[k]) || 5)))));
  }

  /**
   * Noktaların son (en pahalı) basamağa göre farkları; hedefin altına inen ilk basamak "en ucuz seçenek".
   * ref verilirse farklar ona göre alınır (ör. sınıra uzatılmış enerji).
   */
  function analyze(points, { target = 0.5, ref = null } = {}) {
    const ok = (points || []).filter((p) => fin(p.E));
    if (!ok.length) return { rows: [], best: null, limit: null, converged: false };
    const limit = cbs(ok);
    const base = fin(ref) ? ref : limit && fin(limit.E) ? limit.E : ok[ok.length - 1].E;
    const rows = (points || []).map((p, i) => {
      const d = fin(p.E) ? (p.E - base) * KCAL : null;
      const prev = i > 0 && fin(points[i - 1].E) && fin(p.E) ? (p.E - points[i - 1].E) * KCAL : null;
      return { ...p, dLimit: d, dPrev: prev, ok: d != null ? Math.abs(d) <= target : null };
    });
    const hit = rows.filter((r) => r.ok);
    return {
      rows,
      best: hit.length ? hit.reduce((a, b) => (a.cost <= b.cost ? a : b)) : null,
      limit: limit && fin(limit.E) ? limit : null,
      base,
      target,
      converged: !!(rows.length > 1 && rows[rows.length - 1].ok && rows[rows.length - 2] && rows[rows.length - 2].ok),
    };
  }

  /**
   * Korelasyon tutarlı ailede iki noktalı sınır (Helgaker ve ark. 1997): E(X) = E∞ + A·X⁻³.
   * Kardinal sayı yoksa son iki noktanın farkına bakan kaba bir kestirim verilir.
   */
  function cbs(points) {
    const withX = (points || []).filter((p) => fin(p.E) && fin(p.X));
    if (withX.length >= 2) {
      const [a, b] = withX.slice(-2);
      const x3 = Math.pow(a.X, 3);
      const y3 = Math.pow(b.X, 3);
      const E = (b.E * y3 - a.E * x3) / (y3 - x3);
      return { E, kind: 'helgaker', from: [a.key, b.key], note: `X⁻³ uzatması (${a.label} → ${b.label})` };
    }
    const ok = (points || []).filter((p) => fin(p.E));
    if (ok.length >= 3) {
      // Geometrik yakınsama varsayımı: E∞ ≈ E₃ + (E₃−E₂)²/((E₂−E₁)−(E₃−E₂)) (Aitken Δ²)
      const [a, b, c] = ok.slice(-3);
      const d1 = b.E - a.E;
      const d2 = c.E - b.E;
      const den = d1 - d2;
      if (Math.abs(den) > 1e-12 && Math.abs(d2) < Math.abs(d1)) return { E: c.E + (d2 * d2) / den, kind: 'aitken', from: [a.key, c.key], note: 'Geometrik yakınsama kestirimi (Δ²)' };
    }
    return null;
  }

  const api = { KCAL, KINDS, KIND, BASIS_LADDERS, steps, kmesh, analyze, cbs };
  M3D.ConvStudy = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
