/*
 * Yakınsama çözümlemesi (saf hesap; arayüz js/calc-results.js içinde).
 *
 *   ratios(cycles, thr)          → her döngüde ölçüt ÷ eşik  [{cycle, grms, gmax, drms, dmax, worst}]
 *   distance(r)                  → hedefe uzaklık: 1'in üstündeki oranların log10 toplamı (0 = yakınsadı)
 *   series(cycles, thr)          → { x, grms, gmax, drms, dmax, distance }
 *   slope(y, n)                  → son n noktanın log10 eğimi (döngü başına)
 *   trend(y, n)                  → son n noktanın doğrusal eğimi (uzaklık zaten basamak cinsinden)
 *   diagnose(cycles, thr, opt)   → { state, title, msg, advice: [{ label, patch, why }] }
 *   scfRuns(events)              → [{ calc, iters, last, converged }] her geometrinin SCF döngü sayısı
 *   scfStats(run, thr)           → { n, last, rate, oscillating, stalled }
 *
 * "Hedefe uzaklık" ölçütlerin eşiğe oranından kurulur (GaussSum'daki ilerleme ölçüsüyle aynı düşünce):
 * her ölçüt eşiğin altına inince payı sıfırlanır, hepsi inince uzaklık sıfır olur.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const KEYS = ['grms', 'gmax', 'drms', 'dmax'];
  const fin = (x) => Number.isFinite(x);

  function ratios(cycles, thr) {
    return (cycles || []).map((c) => {
      const r = { cycle: c.cycle, E: c.E, dE: fin(c.dE) ? Math.abs(c.dE) : null };
      let worst = null;
      for (const k of KEYS) {
        const v = fin(c[k]) && fin(thr[k]) && thr[k] > 0 ? c[k] / thr[k] : null;
        r[k] = v;
        if (v != null) worst = worst == null ? v : Math.max(worst, v);
      }
      r.worst = worst;
      r.distance = distance(r);
      return r;
    });
  }

  /** Eşiği aşan oranların log10 toplamı: kaç kat uzakta olduğumuzun kabaca ölçüsü. */
  function distance(r) {
    let s = 0;
    let any = false;
    for (const k of KEYS) {
      if (r[k] == null) continue;
      any = true;
      if (r[k] > 1) s += Math.log10(r[k]);
    }
    return any ? s : null;
  }

  function series(cycles, thr) {
    const r = ratios(cycles, thr);
    const col = (k) => r.map((x) => (x[k] == null ? NaN : x[k]));
    return { x: r.map((c) => c.cycle), rows: r, grms: col('grms'), gmax: col('gmax'), drms: col('drms'), dmax: col('dmax'), distance: col('distance'), dE: col('dE') };
  }

  /** Son n noktanın log10 değerlerine en küçük kareler doğrusu: döngü başına kaç basamak. */
  const slope = (y, n = 6) => fit(y, n, true);
  /** Son n noktanın kendi değerlerine doğru (uzaklık zaten basamak cinsindendir). */
  const trend = (y, n = 6) => fit(y, n, false);
  function fit(y, n, log) {
    const v = [];
    for (let i = Math.max(0, y.length - n); i < y.length; i++) {
      const q = y[i];
      if (Number.isFinite(q) && (!log || q > 0)) v.push([i, log ? Math.log10(q) : q]);
    }
    if (v.length < 3) return null;
    const mx = v.reduce((s, p) => s + p[0], 0) / v.length;
    const my = v.reduce((s, p) => s + p[1], 0) / v.length;
    let num = 0;
    let den = 0;
    for (const [a, b] of v) { num += (a - mx) * (b - my); den += (a - mx) ** 2; }
    return den > 0 ? num / den : null;
  }

  /** Enerjide işaret değiştiren adım sayısı (salınım belirtisi). */
  function flips(cycles, n = 8) {
    const d = [];
    const c = cycles.slice(-n);
    for (let i = 1; i < c.length; i++) if (fin(c[i].E) && fin(c[i - 1].E)) d.push(Math.sign(c[i].E - c[i - 1].E));
    let f = 0;
    for (let i = 1; i < d.length; i++) if (d[i] && d[i - 1] && d[i] !== d[i - 1]) f += 1;
    return { flips: f, steps: d.length };
  }

  const ADVICE = {
    hessian: { label: 'Başlangıç Hessian\'ını hesapla', patch: { optHessian: 'first' }, why: 'Yaklaşık ikinci türevler bu yüzeye uymuyor olabilir' },
    hessianEach: { label: 'Hessian\'ı belli döngülerde yenile', patch: { optHessian: 'each' }, why: 'Yüzey döngüler boyunca değiştiğinde en sağlam yol' },
    cycles: { label: 'Döngü sınırını artır', patch: { maxcycles: 400 }, why: 'Yakınsama sürüyor ama sınıra yaklaşıldı' },
    looser: { label: 'Ölçütleri bir kademe gevşet', patch: { convergence: 'looser' }, why: 'Sayısal gürültü sıkı ölçütün altına inmeyi engelliyor olabilir' },
    scfTight: { label: 'SCF ölçütünü sıkılaştır', patch: { scf: { conv: 'tight' } }, why: 'Gevşek SCF gradyanlara gürültü katar ve iyileştirmeyi salındırır' },
    grid: { label: 'Yoğunluk ızgarasını sıklaştır', patch: { grid: 4 }, why: 'Seyrek ızgara enerji ve gradyanlarda basamak yaratır' },
    levelshift: { label: 'Düzey kaydırma uygula', patch: { scf: { levelshift: 0.3 } }, why: 'Dolu ve boş yörüngeler birbirine yakın olduğunda SCF salınır' },
    soscf: { label: 'İkinci dereceden SCF\'yi aç', patch: { scf: { soscf: true } }, why: 'Yakınsamayan SCF\'de daha kararlı ama daha pahalı' },
    smear: { label: 'Fermi bulanıklaştırması ekle', patch: { scf: { smearing: 1000 } }, why: 'Metalik ya da yarı dolu kabuklu sistemlerde SCF\'yi yatıştırır' },
    scfCycles: { label: 'SCF döngü sınırını artır', patch: { scf: { maxcycle: 256 } }, why: 'SCF yakınsıyor ama sınıra yaklaşıldı' },
  };
  const advice = (...keys) => keys.map((k) => ({ key: k, ...ADVICE[k] }));

  /**
   * İyileştirmenin durumu. opt: { convergence, maxcycles, running }.
   * state: converged | converging | slow | oscillating | stalled | diverging | unknown
   */
  function diagnose(cycles, thr, opt = {}) {
    if (!cycles || cycles.length < 2) return { state: 'unknown', title: 'Yeterli döngü yok', msg: 'Tanı için en az iki döngü gerekir.', advice: [] };
    const r = ratios(cycles, thr);
    const last = r[r.length - 1];
    const d = r.map((x) => x.distance);
    const near = (last.cycle / (Number(opt.maxcycles) || 200)) > 0.8;
    if (last.distance === 0) return { state: 'converged', title: 'Yakınsadı', msg: `Bütün ölçütler ${last.cycle}. döngüde eşiğin altına indi.`, advice: [] };
    const s = trend(d.map((x) => (x == null ? NaN : x)), 8);
    const f = flips(cycles, 8);
    const osc = f.steps >= 4 && f.flips >= f.steps - 1;
    const left = s != null && s < -1e-3 ? Math.ceil(last.distance / -s) : null;
    if (s != null && s > 0.02) {
      return { state: 'diverging', title: 'Uzaklaşıyor', msg: 'Ölçütler son döngülerde eşikten uzaklaşıyor; başlangıç geometrisi ya da ikinci türev kestirimi sorunlu olabilir.', advice: advice('hessian', 'scfTight', 'grid') };
    }
    if (osc) {
      return { state: 'oscillating', title: 'Salınıyor', msg: `Enerji son ${f.steps} adımın ${f.flips}'inde yön değiştirdi; adımlar bir ileri bir geri gidiyor.`, advice: advice('hessian', 'scfTight', 'grid', 'looser') };
    }
    if (s == null || s > -0.01) {
      return { state: 'stalled', title: 'Duraksadı', msg: 'Son döngülerde ölçütler neredeyse hiç küçülmüyor; yüzey düz ya da gradyanlar gürültülü olabilir.', advice: advice('hessianEach', 'scfTight', 'grid', 'looser') };
    }
    if (left != null && (left > 40 || near)) {
      return { state: 'slow', title: 'Yavaş', msg: `Bu hızla yakınsama ${left} döngü daha sürebilir${near ? '; döngü sınırına yaklaşıldı' : ''}.`, advice: near ? advice('cycles', 'hessian') : advice('hessian', 'hessianEach'), left };
    }
    return { state: 'converging', title: 'Yakınsıyor', msg: left != null ? `Yakınsamaya yaklaşık ${left} döngü kaldı.` : 'Ölçütler düzenli olarak küçülüyor.', advice: [], left };
  }

  /** Her geometri adımındaki SCF yinelemeleri. */
  function scfRuns(events) {
    const by = new Map();
    for (const ev of events || []) {
      if (!ev || ev.ev !== 'scf' || !Number.isFinite(ev.E)) continue;
      const k = ev.calc == null ? 0 : ev.calc;
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(ev);
    }
    return [...by.entries()].map(([calc, list]) => ({
      calc,
      iters: list.length,
      last: list[list.length - 1],
      E: list.map((e) => e.E),
      dE: list.map((e, i) => (Number.isFinite(e.dE) ? Math.abs(e.dE) : i > 0 ? Math.abs(e.E - list[i - 1].E) : null)),
      converged: !!(list[list.length - 1] && list[list.length - 1].converged),
    }));
  }

  /** Bir SCF akışının durumu; thr: istenen |ΔE| eşiği. */
  function scfStats(run, thr) {
    if (!run || !run.dE || run.dE.length < 2) return null;
    const y = run.dE.map((x) => (x == null ? NaN : x));
    const s = slope(y, 8);
    const f = flips(run.E.map((E) => ({ E })), 8);
    const last = y[y.length - 1];
    return {
      n: run.iters,
      last,
      rate: s,
      ok: fin(thr) && fin(last) ? last <= thr : null,
      oscillating: f.steps >= 4 && f.flips >= f.steps - 1,
      stalled: s == null || s > -0.02,
      advice: s == null || s > -0.02 || (f.steps >= 4 && f.flips >= f.steps - 1) ? advice('levelshift', 'soscf', 'smear', 'scfCycles') : [],
    };
  }

  const api = { KEYS, ratios, distance, series, slope, trend, flips, diagnose, scfRuns, scfStats, ADVICE };
  M3D.Converge = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
