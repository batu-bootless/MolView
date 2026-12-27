/*
 * Yapı doğrulama: önerilen yapının kestirilen (ya da hesaplanan) NMR kaymalarıyla ölçülen tepe
 * listesini eşleştirir, uyumu puanlar ve atamayı gösterir. Toplu kuyrukta birden çok aday yapı
 * aynı spektruma göre sıralanır.
 *
 *   assign(pred, obs, { tol }) → { pairs, missing, extra, mae, max }
 *     Eşleştirme en küçük toplam |Δδ| ile yapılır (Macar yöntemi, dikdörtgen matris).
 *   score(pred, obs, { tol, protons }) → { score, verdict, mae, max, matched, missing, extra, integral }
 *   batch(adaylar, obs, {...}) → puana göre sıralı liste
 *
 * Puan 0–100: her eşleşen çift 1 − |Δδ| / (3·hoşgörü) kadar katkı verir (eksi değerler sıfırlanır),
 * toplam en büyük liste uzunluğuna bölünür; eşleşmeyen kestirim ve fazla tepe payı düşürür,
 * integral uyuşmazlığı çarpan olarak girer. "Değişken" protonlar (OH, NH) daha geniş hoşgörü alır
 * ve eşleşmediklerinde ceza verilmez.
 *
 * Saf hesap: DOM yok, ağ yok (tests/unit/verify.test.js).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const BIG = 1e9;
  const VARIABLE_FACTOR = 6;                       // değişken protonlarda hoşgörü katı

  /**
   * Macar yöntemi (Jonker–Volgenant düzeni, O(n³)): maliyet matrisinde en küçük toplamı veren
   * eşleştirme. cost[i][j]; satır sayısı ≤ sütun sayısı olmalı. Dönen: satır → sütun (−1: yok).
   */
  function hungarian(cost) {
    const n = cost.length;
    if (!n) return [];
    const m = cost[0].length;
    const INF = Infinity;
    const u = new Float64Array(n + 1);
    const v = new Float64Array(m + 1);
    const p = new Int32Array(m + 1).fill(-1);
    const way = new Int32Array(m + 1).fill(-1);
    for (let i = 0; i < n; i++) {
      p[m] = i;
      let j0 = m;
      const minv = new Float64Array(m + 1).fill(INF);
      const used = new Uint8Array(m + 1);
      do {
        used[j0] = 1;
        const i0 = p[j0];
        let delta = INF; let j1 = -1;
        for (let j = 0; j < m; j++) {
          if (used[j]) continue;
          const cur = cost[i0][j] - u[i0] - v[j];
          if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
          if (minv[j] < delta) { delta = minv[j]; j1 = j; }
        }
        if (j1 < 0) break;
        for (let j = 0; j <= m; j++) {
          if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
        }
        j0 = j1;
      } while (p[j0] !== -1);
      while (j0 !== m) {                           // artırma yolu
        const j1 = way[j0];
        p[j0] = p[j1];
        j0 = j1;
      }
    }
    const rowOf = new Int32Array(n).fill(-1);
    for (let j = 0; j < m; j++) if (p[j] >= 0 && p[j] < n) rowOf[p[j]] = j;
    return Array.from(rowOf);
  }

  const num = (x) => (typeof x === 'number' ? x : Number(x));
  /** Girdi listelerini {shift, n, label, variable} biçimine getirir. */
  function norm(list) {
    return (list || []).map((x, i) => {
      if (typeof x === 'number') return { shift: x, n: 1, label: `#${i + 1}`, variable: false };
      const shift = num(x.shift ?? x.delta ?? x.ppm ?? x.x ?? x.center);
      return {
        shift,
        n: Number(x.n ?? x.protons ?? x.count ?? 1) || 1,
        label: x.label || x.name || `#${i + 1}`,
        variable: !!x.variable,
        kind: x.kind || '',
        area: Number(x.area ?? x.y ?? 0) || 0,
        multiplicity: x.multiplicity || '',
      };
    }).filter((x) => Number.isFinite(x.shift));
  }

  /** Kestirim ve ölçüm listelerini eşleştirir. */
  function assign(predIn, obsIn, o = {}) {
    const pred = norm(predIn);
    const obs = norm(obsIn);
    const tol = Number(o.tol ?? 0.3);
    const cap = Number(o.cap ?? 10) * tol;         // bu farkın ötesi eşleşme sayılmaz
    if (!pred.length || !obs.length) {
      return { pairs: [], missing: pred.map((x, i) => ({ ...x, i })), extra: obs.map((x, i) => ({ ...x, i })), mae: null, max: null, tol };
    }
    const flip = pred.length > obs.length;         // Macar yöntemi satır ≤ sütun ister
    const A = flip ? obs : pred;
    const B = flip ? pred : obs;
    const cost = A.map((a) => B.map((b) => {
      const t = tol * ((a.variable || b.variable) ? VARIABLE_FACTOR : 1);
      const d = Math.abs(a.shift - b.shift);
      return d > cap * ((a.variable || b.variable) ? VARIABLE_FACTOR : 1) ? BIG : d / t;
    }));
    const rowOf = hungarian(cost);
    const pairs = [];
    const usedB = new Set();
    rowOf.forEach((j, i) => {
      if (j < 0 || cost[i][j] >= BIG) return;
      usedB.add(j);
      const a = A[i]; const b = B[j];
      pairs.push({
        pred: flip ? b : a,
        obs: flip ? a : b,
        predIndex: flip ? j : i,
        obsIndex: flip ? i : j,
        d: (flip ? b.shift : a.shift) - (flip ? a.shift : b.shift),
      });
    });
    const missing = [];
    const extra = [];
    (flip ? B : A).forEach((x, i) => {
      const hit = pairs.some((p) => p.predIndex === i);
      if (!hit) missing.push({ ...x, i });
    });
    (flip ? A : B).forEach((x, i) => {
      const hit = pairs.some((p) => p.obsIndex === i);
      if (!hit) extra.push({ ...x, i });
    });
    const ds = pairs.map((p) => Math.abs(p.d));
    pairs.sort((a, b) => b.pred.shift - a.pred.shift);
    return {
      pairs,
      missing,
      extra,
      mae: ds.length ? ds.reduce((a, b) => a + b, 0) / ds.length : null,
      max: ds.length ? Math.max(...ds) : null,
      tol,
    };
  }

  /** Proton sayılarının uyumu: 0 (hiç) – 1 (tam). */
  function integralFit(pairs, o = {}) {
    const rel = pairs.filter((p) => p.obs.area > 0 && p.pred.n > 0);
    if (rel.length < 2) return null;
    const totA = rel.reduce((a, b) => a + b.obs.area, 0);
    const totN = rel.reduce((a, b) => a + b.pred.n, 0);
    if (!(totA > 0) || !(totN > 0)) return null;
    let err = 0;
    for (const p of rel) {
      const want = p.pred.n / totN;
      const got = p.obs.area / totA;
      err += Math.abs(want - got);
    }
    return Math.max(0, 1 - err / 2);               // toplam mutlak sapma 2 ise tamamen uyumsuz
  }

  const VERDICT = [
    { min: 80, key: 'uyuyor' },
    { min: 55, key: 'kararsız' },
    { min: -1, key: 'uymuyor' },
  ];
  const verdictOf = (s) => (VERDICT.find((v) => s >= v.min) || VERDICT[2]).key;

  /** Uyum puanı ve bileşenleri. */
  function score(predIn, obsIn, o = {}) {
    const a = assign(predIn, obsIn, o);
    const tol = a.tol;
    const pred = norm(predIn);
    const obs = norm(obsIn);
    let sum = 0;
    for (const p of a.pairs) {
      const t = tol * ((p.pred.variable || p.obs.variable) ? VARIABLE_FACTOR : 1);
      sum += Math.max(0, 1 - Math.abs(p.d) / (3 * t));
    }
    const hardMissing = a.missing.filter((x) => !x.variable).length;
    const denom = Math.max(1, Math.max(pred.filter((x) => !x.variable).length, obs.length));
    let s = (100 * sum) / denom;
    const integral = integralFit(a.pairs, o);
    if (integral != null) s *= 0.7 + 0.3 * integral;
    s = Math.max(0, Math.min(100, s));
    return {
      score: Math.round(s * 10) / 10,
      verdict: verdictOf(s),
      mae: a.mae == null ? null : Math.round(a.mae * 1000) / 1000,
      max: a.max == null ? null : Math.round(a.max * 1000) / 1000,
      matched: a.pairs.length,
      missing: hardMissing,
      extra: a.extra.length,
      integral: integral == null ? null : Math.round(integral * 1000) / 1000,
      pairs: a.pairs,
      missingList: a.missing,
      extraList: a.extra,
      tol,
    };
  }

  /**
   * Toplu doğrulama: her aday için puan, en iyiden başlayarak sıralı.
   *   cands: [{ name, pred }] — pred: kestirim listesi
   */
  function batch(cands, obs, o = {}) {
    const out = (cands || []).map((c, i) => {
      const r = score(c.pred || c.shifts || c, obs, o);
      return { name: c.name || `Aday ${i + 1}`, index: i, ...r };
    });
    out.sort((a, b) => b.score - a.score);
    out.forEach((x, i) => { x.rank = i + 1; });
    const best = out[0];
    const second = out[1];
    if (best) best.gap = second ? Math.round((best.score - second.score) * 10) / 10 : null;
    return out;
  }

  /** Atama tablosunu metin satırlarına çevirir (CSV için). */
  function rows(res, o = {}) {
    const d = (v) => (v == null ? '' : Number(v).toFixed(Number(o.digits ?? 2)));
    const out = res.pairs.map((p) => [p.pred.label, d(p.pred.shift), d(p.obs.shift), d(p.d), p.obs.multiplicity || '', p.pred.n]);
    for (const m of res.missingList || []) out.push([m.label, d(m.shift), '', '', 'eşleşmedi', m.n]);
    for (const e of res.extraList || []) out.push(['', '', d(e.shift), '', 'fazla tepe', '']);
    return out;
  }

  const api = { hungarian, assign, score, batch, rows, integralFit, verdictOf, VERDICT, VARIABLE_FACTOR, norm };
  M3D.Verify = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
