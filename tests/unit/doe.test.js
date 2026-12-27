'use strict';
// Deney tasarımı: tasarımlar, çözümleme (etki, ANOVA, yanıt yüzeyi) ve Bayesçi öneri
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = undefined;
const D = require('../../js/doe.js');

const F3 = [{ name: 'A', low: 0, high: 10 }, { name: 'B', low: 1, high: 3 }, { name: 'C', low: -5, high: 5 }];
const F4 = [...F3, { name: 'E', low: 0, high: 1 }];
/** Sütunlar dik mi (çarpımlarının toplamı sıfır). */
const maxCross = (coded, k) => {
  let m = 0;
  for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) m = Math.max(m, Math.abs(coded.reduce((s, r) => s + r[i] * r[j], 0)));
  return m;
};

describe('Tasarımlar', () => {
  it('tam çarpanlı: bütün birleşimler, dik sütunlar, gerçek değerler', () => {
    const d = D.full(F3, {});
    assert.equal(d.coded.length, 8);
    assert.equal(maxCross(d.coded, 3), 0);
    assert.deepEqual(d.runs[0], { '#': 1, A: 0, B: 1, C: -5 });
    assert.deepEqual(d.runs[7], { '#': 8, A: 10, B: 3, C: 5 });
    const three = D.full([F3[0], F3[1]], { levels: 3 });
    assert.equal(three.coded.length, 9);
    assert.ok(three.runs.some((r) => r.A === 5 && r.B === 2), 'orta düzey');
    const rep = D.full(F3, { replicates: 2, center: 2 });
    assert.equal(rep.coded.length, 20, '8+2 merkez, iki kez');
  });

  it('aynı tohumla aynı karışık sıra; başka tohumda başka sıra', () => {
    const a = D.full(F3, { randomize: true, seed: 11 });
    const b = D.full(F3, { randomize: true, seed: 11 });
    const c = D.full(F3, { randomize: true, seed: 12 });
    assert.deepEqual(a.coded, b.coded);
    assert.notDeepEqual(a.coded, c.coded);
    assert.deepEqual([...a.coded].sort().map(String), [...D.full(F3, {}).coded].sort().map(String), 'aynı satırlar');
  });

  it('kesirli çarpanlı: 2^(4−1), üreteç sütunu çarpımdan gelir, sütunlar dik', () => {
    const d = D.fractional(F4, { runs: 8 });
    assert.equal(d.coded.length, 8);
    assert.match(d.note, /E = A·B·C/);
    for (const r of d.coded) assert.equal(r[3], r[0] * r[1] * r[2]);
    assert.equal(maxCross(d.coded, 4), 0);
    assert.throws(() => D.fractional([F3[0], F3[1]], {}), /üç etken/);
    assert.equal(D.fractional(F3, { runs: 16 }).coded.length, 8, 'deney sayısı tam tasarımı aşarsa tam tasarım');
  });

  it('Plackett–Burman: deney sayısı etkenden bir fazlasına yuvarlanır, sütunlar dengeli ve dik', () => {
    const d = D.plackettBurman(F4);
    assert.equal(d.coded.length, 8);
    assert.equal(maxCross(d.coded, 4), 0);
    for (let c = 0; c < 4; c++) assert.equal(d.coded.reduce((s, r) => s + r[c], 0), 0, `${c}. sütun dengeli`);
    const big = D.plackettBurman(Array.from({ length: 10 }, (_, i) => ({ name: `F${i + 1}`, low: 0, high: 1 })));
    assert.equal(big.coded.length, 12);
    assert.equal(maxCross(big.coded, 10), 0);
  });

  it('merkezi birleşik: küp + eksen + merkez, döndürülebilir α = (2^k)^¼', () => {
    const d = D.centralComposite(F3, { center: 3 });
    assert.equal(d.coded.length, 8 + 6 + 3);
    const a = Math.max(...d.coded.map((r) => Math.max(...r.map(Math.abs))));
    assert.ok(Math.abs(a - 8 ** 0.25) < 1e-9, `α = ${a}`);
    const face = D.centralComposite(F3, { face: true, center: 1 });
    assert.equal(Math.max(...face.coded.map((r) => Math.max(...r.map(Math.abs)))), 1);
    assert.equal(face.coded.length, 8 + 6 + 1);
    assert.throws(() => D.centralComposite([F3[0]], {}), /iki etken/);
  });

  it('Box–Behnken: köşe noktası yok, ikişer etken değişir', () => {
    const d = D.boxBehnken(F3, { center: 3 });
    assert.equal(d.coded.length, 12 + 3);
    for (const r of d.coded) {
      assert.ok(!r.every((v) => Math.abs(v) === 1), 'köşe yok');
      assert.ok(r.filter((v) => v !== 0).length <= 2, 'en çok iki etken uçta');
    }
    assert.throws(() => D.boxBehnken([F3[0], F3[1]], {}), /üç etken/);
  });

  it('Latin hiperküp: her dilim bir kez, aynı tohumda aynı tasarım', () => {
    const n = 8;
    const d = D.latinHypercube(F3, n, { seed: 3 });
    assert.equal(d.coded.length, n);
    for (let c = 0; c < 3; c++) {
      const slots = d.coded.map((r) => Math.floor(((r[c] + 1) / 2) * n)).sort((a, b) => a - b);
      assert.deepEqual(slots, [0, 1, 2, 3, 4, 5, 6, 7], `${c}. etkende her dilim bir kez`);
    }
    assert.deepEqual(D.latinHypercube(F3, n, { seed: 3 }).coded, d.coded);
    assert.notDeepEqual(D.latinHypercube(F3, n, { seed: 4 }).coded, d.coded);
  });

  it('kategorik etken: düzeyler kodlanır ve geri çözülür', () => {
    const f = [{ name: 'çözücü', type: 'kategorik', levels: ['su', 'etanol', 'aseton'] }, { name: 'T', low: 20, high: 60 }];
    const d = D.full(f, {});
    assert.equal(d.coded.length, 6);
    assert.deepEqual([...new Set(d.runs.map((r) => r.çözücü))].sort(), ['aseton', 'etanol', 'su']);
    assert.equal(D.decode(f[0], D.encode(f[0], 'etanol')), 'etanol');
    assert.equal(D.encode(f[1], 40), 0);
  });
});

describe('Çözümleme', () => {
  const ts = D.terms(F3, { interactions: true });
  const model = (r) => 10 + 3 * r[0] - 2 * r[1] + 1.5 * r[0] * r[1];

  it('regresyon bilinen katsayıları geri verir', () => {
    const d = D.full(F3, {});
    const y = d.coded.map(model);
    const fit = D.regress(D.designMatrix(d.coded, ts), y);
    assert.ok(Math.abs(fit.beta[0] - 10) < 1e-9 && Math.abs(fit.beta[1] - 3) < 1e-9 && Math.abs(fit.beta[2] + 2) < 1e-9);
    assert.ok(Math.abs(fit.beta[ts.findIndex((t) => t.label === 'A·B')] - 1.5) < 1e-9);
    assert.ok(fit.r2 > 0.999999);
    assert.throws(() => D.regress([[1, 1], [1, 1]], [1, 2]), /çözülemedi/);
  });

  it('F dağılımı kuyruğu çizelge değerlerini verir', () => {
    assert.ok(Math.abs(D.fTail(4.96, 1, 10) - 0.05) < 0.002, String(D.fTail(4.96, 1, 10)));
    assert.ok(Math.abs(D.fTail(3.33, 5, 10) - 0.05) < 0.002, String(D.fTail(3.33, 5, 10)));
    assert.ok(Math.abs(D.fTail(10.04, 1, 10) - 0.01) < 0.002, String(D.fTail(10.04, 1, 10)));
    assert.equal(D.fTail(0, 1, 10), 1);
  });

  it('ANOVA gerçek etkileri bulur, gürültüyü ayırır', () => {
    const d = D.full(F3, { replicates: 2 });
    const rand = D.rng(5);
    const y = d.coded.map((r) => model(r) + (rand() - 0.5) * 0.4);
    const a = D.anova(d.coded, y, ts);
    assert.equal(a.saturated, false);
    assert.equal(a.error.df, 16 - 7);
    const by = Object.fromEntries(a.rows.map((r) => [r.label, r]));
    for (const k of ['A', 'B', 'A·B']) assert.ok(by[k].p < 0.001, `${k} anlamlı (p=${by[k].p})`);
    for (const k of ['C', 'A·C', 'B·C']) assert.ok(by[k].p > 0.05, `${k} anlamsız (p=${by[k].p})`);
    assert.ok(Math.abs(by.A.effect - 6) < 0.2, `A etkisi ≈ 2·3 (${by.A.effect})`);
    assert.ok(a.r2 > 0.99 && a.model.p < 1e-6);
  });

  it('doymuş tasarımda hata kestirilemez', () => {
    const f = [{ name: 'A', low: 0, high: 1 }, { name: 'B', low: 0, high: 1 }];
    const d = D.full(f, {});
    const t2 = D.terms(f, { interactions: true });            // 4 terim, 4 deney
    const a = D.anova(d.coded, d.coded.map(model), t2);
    assert.equal(a.saturated, true);
    assert.ok(a.rows.every((r) => r.F === null && r.p === null));
    assert.equal(a.error.ms, null);
  });

  it('etki sıralaması (Pareto) büyüklüğe göredir', () => {
    const d = D.full(F3, {});
    const p = D.effects(d.coded, d.coded.map(model), { factors: F3 }).pareto;
    assert.deepEqual(p.slice(0, 3).map((r) => r.label), ['A', 'B', 'A·B']);     // 6 > 4 > 3
    assert.ok(p.slice(3).every((r) => Math.abs(r.effect) < 1e-9), 'etkisiz terimler sonda');
  });

  it('yanıt yüzeyi ve en iyi nokta: ikinci derece modelin tepesi bulunur', () => {
    const f = [{ name: 'A', low: 0, high: 10 }, { name: 'B', low: 0, high: 10 }];
    const d = D.centralComposite(f, { center: 3 });
    const ts2 = D.terms(f, { interactions: true, quadratic: true });
    // Tepe noktası kodlanmış (0,4; −0,2)
    const y = d.coded.map((r) => 5 - 2 * (r[0] - 0.4) ** 2 - 3 * (r[1] + 0.2) ** 2);
    const fit = D.regress(D.designMatrix(d.coded, ts2), y);
    assert.ok(fit.r2 > 0.9999);
    const top = D.optimum(fit, ts2, f, { maximize: true });
    assert.ok(Math.abs(top.coded[0] - 0.4) < 0.05 && Math.abs(top.coded[1] + 0.2) < 0.05, JSON.stringify(top.coded));
    assert.ok(Math.abs(top.value - 5) < 0.02);
    assert.ok(Math.abs(top.at.A - 7) < 0.3, `gerçek değer ${top.at.A}`);
    const s = D.surface(fit, ts2, 0, 1, { n: 11 });
    assert.equal(s.z.length, 11);
    assert.ok(Math.max(...s.z.flat()) <= 5.0001);
  });

  it('tasarım tabloya çevrilir', () => {
    const t = D.toTable(D.full(F3, {}), { response: 'Verim' });
    assert.deepEqual(t.head, ['#', 'A', 'B', 'C', 'Verim']);
    assert.equal(t.rows.length, 8);
    assert.equal(t.rows[0].at(-1), '');
  });
});

describe('Bayesçi optimizasyon', () => {
  const X = [[-1], [-0.5], [0], [0.5], [1]];
  const y = X.map(([x]) => Math.sin(3 * x) + 0.2 * x);

  it('Gauss süreci eğitim noktalarından geçer, aralarda belirsizlik verir', () => {
    const m = D.gp(X, y, { lengthScale: 0.5, noise: 1e-8 });
    const pr = m.predict(X);
    for (let i = 0; i < X.length; i++) {
      assert.ok(Math.abs(pr.mean[i] - y[i]) < 1e-6, `${pr.mean[i]} ≠ ${y[i]}`);
      assert.ok(pr.sd[i] < 1e-3);
    }
    const mid = m.predict([[0.25]]);
    assert.ok(mid.sd[0] > 0.01, 'ara noktada belirsizlik var');
    assert.throws(() => D.gp([], [], {}), /veri yok/);
  });

  it('en büyük olabilirlik taraması uygun ölçeği seçer', () => {
    const fit = D.fitGP(X, y);
    assert.ok(fit.lengthScale >= 0.2 && fit.lengthScale <= 1.5, String(fit.lengthScale));
    const worse = D.gp(X, y, { lengthScale: 0.1, noise: fit.noise });
    assert.ok(fit.logml >= worse.logml);
  });

  it('beklenen iyileşme bilinen değerleri verir', () => {
    assert.equal(D.ei(0, 0, 0), 0);
    assert.ok(Math.abs(D.ei(0, 1, 0, 0) - 1 / Math.sqrt(2 * Math.PI)) < 1e-6);
    assert.ok(D.ei(2, 1, 0, 0) > D.ei(1, 1, 0, 0), 'yüksek ortalama daha çok iyileşme');
    assert.ok(D.ei(0, 2, 0, 0) > D.ei(0, 1, 0, 0), 'yüksek belirsizlik daha çok iyileşme');
    assert.ok(Math.abs(D.PHI(1.96) - 0.975) < 0.001);
    assert.ok(Math.abs(D.PHI(0) - 0.5) < 1e-9);
  });

  it('öneri döngüsü bilinen en iyiye yaklaşır', () => {
    const space = [{ name: 'x', low: -1, high: 1 }, { name: 'y', low: -1, high: 1 }];
    const f = (r) => -((r.x - 0.3) ** 2) - ((r.y + 0.6) ** 2);
    let runs = [{ x: -1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }, { x: 1, y: -1 }, { x: 0, y: 0 }];
    let ys = runs.map(f);
    for (let i = 0; i < 12; i++) {
      const s = D.suggest(space, { runs, y: ys }, { n: 1, seed: i + 1, candidates: 1200 });
      runs = [...runs, s.suggestions[0].at];
      ys = [...ys, f(s.suggestions[0].at)];
    }
    const best = runs[ys.indexOf(Math.max(...ys))];
    assert.ok(Math.hypot(best.x - 0.3, best.y + 0.6) < 0.15, JSON.stringify(best));
    assert.ok(Math.max(...ys) > -0.03, String(Math.max(...ys)));
  });

  it('en küçültme, toplu öneri ve kategorik etken', () => {
    const space = [{ name: 'x', low: 0, high: 10 }, { name: 'çözücü', type: 'kategorik', levels: ['su', 'etanol', 'aseton'] }];
    const data = { runs: [{ x: 1, çözücü: 'su' }, { x: 5, çözücü: 'etanol' }, { x: 9, çözücü: 'aseton' }, { x: 3, çözücü: 'su' }], y: [1, 4, 2, 2] };
    const s = D.suggest(space, data, { n: 3, seed: 4 });
    assert.equal(s.suggestions.length, 3);
    for (const o of s.suggestions) {
      assert.ok(['su', 'etanol', 'aseton'].includes(o.at.çözücü));
      assert.ok(o.at.x >= 0 && o.at.x <= 10);
      assert.ok(Number.isFinite(o.mean) && o.sd >= 0);
    }
    assert.ok(new Set(s.suggestions.map((o) => `${o.at.x.toFixed(2)}|${o.at.çözücü}`)).size === 3, 'öneriler ayrı noktalar');
    const low = D.suggest(space, data, { n: 1, seed: 4, maximize: false }).suggestions[0];
    assert.ok(Number.isFinite(low.mean));
    assert.throws(() => D.suggest(space, { runs: [{ x: 1 }], y: [1] }, {}), /en az üç/i);
  });
});
