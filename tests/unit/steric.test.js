'use strict';
// Sterik ölçütler (js/steric.js): çözümü bilinen kürelerle ve yayımlanmış Sterimol/Tolman değerleriyle
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../../js/steric.js');
const G = require('../../js/shape.js');

const mol = (L) => L.map(([el, x, y, z]) => ({ el, x, y, z }));
const nbOf = (A) => A.map((a, i) => A.map((_, j) => j).filter((j) => j !== i && Math.hypot(a.x - A[j].x, a.y - A[j].y, a.z - A[j].z) < 1.25 * (G.cov(a.el) + G.cov(A[j].el))));
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} ≠ ${b} ± ${e}`);
// GFN2 ile iyileştirilmiş geometriler
const ISOBUTANE = mol([['C', -0.0000, -0.0000, -0.3652], ['C', -0.5339, 1.3459, 0.1187], ['C', 1.4325, -0.2106, 0.1187], ['C', -0.8987, -1.1353, 0.1187], ['H', 0.0000, -0.0000, -1.4614], ['H', -0.5465, 1.3776, 1.2063], ['H', 0.0925, 2.1594, -0.2408], ['H', -1.5475, 1.5090, -0.2409], ['H', 1.4662, -0.2156, 1.2063], ['H', 2.0805, 0.5857, -0.2408], ['H', 1.8239, -1.1598, -0.2408], ['H', -0.9199, -1.1621, 1.2063], ['H', -0.5331, -2.0947, -0.2408], ['H', -1.9163, -0.9997, -0.2409]]);
const PME3 = mol([['P', -0.0000, -0.0000, 0.6899], ['C', 1.5914, 0.2669, -0.2220], ['C', -0.5646, -1.5116, -0.2221], ['C', -1.0269, 1.2448, -0.2221], ['H', 2.0069, 1.2314, 0.0631], ['H', 1.4405, 0.2416, -1.3006], ['H', 2.2988, -0.5093, 0.0631], ['H', 0.0630, -2.3537, 0.0630], ['H', -0.5110, -1.3683, -1.3007], ['H', -1.5905, -1.7361, 0.0629], ['H', -2.0699, 1.1222, 0.0630], ['H', -0.9294, 1.1268, -1.3007], ['H', -0.7084, 2.2455, 0.0631]]);
const PTBU3 = mol([['P', -0.2103, -0.0528, -0.0780], ['C', 1.7106, -0.0256, -0.3226], ['C', 2.2567, -1.4253, -0.0230], ['H', 1.8377, -1.8088, 0.9053], ['H', 2.0563, -2.1255, -0.8275], ['H', 3.3396, -1.3728, 0.0963], ['C', 2.2631, 0.4364, -1.6684], ['H', 3.3493, 0.3344, -1.6574], ['H', 1.8802, -0.1629, -2.4887], ['H', 2.0368, 1.4801, -1.8646], ['C', 2.2568, 0.8716, 0.7995], ['H', 1.7710, 0.6313, 1.7444], ['H', 3.3269, 0.7011, 0.9180], ['H', 2.1169, 1.9272, 0.5997], ['C', -0.9025, 1.5552, -0.9054], ['C', -2.3191, 1.7328, -0.3378], ['H', -2.6808, 2.7362, -0.5626], ['H', -3.0312, 1.0301, -0.7525], ['H', -2.3071, 1.6130, 0.7446], ['C', -0.1061, 2.7542, -0.3806], ['H', 0.8757, 2.8280, -0.8370], ['H', -0.6418, 3.6742, -0.6172], ['H', -0.0002, 2.6998, 0.7010], ['C', -0.9432, 1.6243, -2.4297], ['H', 0.0373, 1.4645, -2.8671], ['H', -1.6346, 0.9012, -2.8512], ['H', -1.2853, 2.6158, -2.7291], ['C', -0.8865, -1.5497, -1.1036], ['C', -0.6927, -2.7841, -0.2093], ['H', -1.0382, -2.5730, 0.8015], ['H', -1.2794, -3.6156, -0.5996], ['H', 0.3384, -3.1106, -0.1576], ['C', -2.4039, -1.3948, -1.2494], ['H', -2.6725, -0.6382, -1.9796], ['H', -2.8313, -2.3385, -1.5902], ['H', -2.8575, -1.1517, -0.2906], ['C', -0.2871, -1.8094, -2.4832], ['H', 0.7575, -2.1006, -2.4242], ['H', -0.8283, -2.6307, -2.9549], ['H', -0.3710, -0.9405, -3.1288]]);

test('gömülü hacim: tek kürede iki kürenin kesişim hacmi formülüne eşit', () => {
  for (const [d, el] of [[2.5, 'C'], [3.4, 'P'], [1.2, 'N']]) {
    const R = 3.5;
    const r = S.vdw(el) * 1.17;
    const lens = d <= R - r ? (4 / 3) * Math.PI * r ** 3 : (Math.PI * (R + r - d) ** 2 * (d * d + 2 * d * r - 3 * r * r + 2 * d * R + 6 * r * R - 3 * R * R)) / (12 * d);
    const b = S.buriedVolume({ atoms: [{ el, x: 0, y: 0, z: d }], center: [0, 0, 0], mesh: 0.05 });
    near(b.volume, lens, 0.12, el);
    near(b.percent, (100 * lens) / ((4 / 3) * Math.PI * R ** 3), 0.07);
    near(b.volume + b.free, (4 / 3) * Math.PI * R ** 3, 1e-9);
  }
});

test('gömülü hacim: H varsayılanda sayılmaz; çeyreklerin ortalaması bütüne eşittir; harita yönü doğru', () => {
  const at = [{ el: 'C', x: 1.5, y: 1.5, z: 2 }, { el: 'H', x: 0, y: 0, z: 2 }];
  const o = { center: [0, 0, 0], axis: [0, 0, 1], up: [0, 1, 0] };
  const a = S.buriedVolume({ atoms: at, ...o });
  assert.ok(S.buriedVolume({ atoms: at, hydrogens: true, ...o }).percent > a.percent);
  near(a.quadrants.reduce((s, q) => s + q.percent, 0) / 4, a.percent, 1e-6);
  // Metalden (+z yönünde) liganda bakınca +y yukarıda, +x solda kalır
  const m = a.map;
  const val = (ix, iy) => m.values[(iy + (m.n - 1) / 2) * m.n + ix + (m.n - 1) / 2];
  assert.ok(val(-15, 15) > -2 + 1.9 && Number.isNaN(val(15, -15)));
  assert.equal(a.quadrants.slice().sort((x, y) => y.percent - x.percent)[0].name, 'KB');
});

test('koni açısı: tek küre 2·asin(r/d); üç eş küre Tolman ile aynı; dolanan dizide −1…', () => {
  near(S.coneAngle({ atoms: [{ el: 'C', x: 0, y: 0, z: 3 }], apex: [0, 0, 0] }).angle, (2 * Math.asin(1.7 / 3) * 180) / Math.PI, 1e-9);
  const three = [0, 1, 2].map((k) => ({ el: 'C', x: 2 * Math.cos((k * 2 * Math.PI) / 3), y: 2 * Math.sin((k * 2 * Math.PI) / 3), z: 2.5 }));
  const c = S.coneAngle({ atoms: three, apex: [0, 0, 0] });
  near(c.angle, 2 * (Math.atan2(2, 2.5) + Math.asin(1.7 / Math.hypot(2, 2.5))) * (180 / Math.PI), 1e-6);
  near(c.axis[2], 1, 1e-9);
  near(S.tolman({ groups: three.map((a) => [a]), apex: [0, 0, 0], axis: [0, 0, 1] }).angle, c.angle, 1e-6);
  assert.equal(S.coneAngle({ atoms: [{ el: 'C', x: 0, y: 0, z: 1 }], apex: [0, 0, 0] }), null, 'tepe atomun içinde');
});

test('koni açısı: rastgele dizilerde bütün küreleri sarar ve daha küçüğü yoktur', () => {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let t = 0; t < 30; t++) {
    const at = Array.from({ length: 4 + t }, () => { const z = 2 + 4 * rnd(); return { el: 'C', x: 5 * (rnd() - 0.5), y: 5 * (rnd() - 0.5), z }; });
    const c = S.coneAngle({ atoms: at, apex: [0, 0, -0.5] });
    const need = (n) => Math.max(...at.map((a) => { const p = [a.x, a.y, a.z + 0.5]; const d = Math.hypot(...p); return Math.acos((p[0] * n[0] + p[1] * n[1] + p[2] * n[2]) / d) + Math.asin(1.7 / d); }));
    near(need(c.axis), (c.angle * Math.PI) / 360, 1e-6, 'sarar');
    for (let k = 0; k < 400; k++) {
      const e = k < 200 ? 0.02 : 0.4;
      const n = c.axis.map((x) => x + e * (rnd() - 0.5));
      const L = Math.hypot(...n);
      assert.ok(need(n.map((x) => x / L)) >= (c.angle * Math.PI) / 360 - 1e-7, 'daha küçük koni yok');
    }
  }
});

test('katı açı: tek kürede kapak formülü', () => {
  const s = S.solidAngle({ atoms: [{ el: 'C', x: 0, y: 3, z: 0 }], apex: [0, 0, 0] });
  near(s.cone, (2 * Math.asin(1.7 / 3) * 180) / Math.PI, 0.3);
  near(s.sr, 2 * Math.PI * (1 - Math.cos(Math.asin(1.7 / 3))), 0.02);
});

test('Sterimol: metil ve tert-bütil bilinen değerlerde', () => {
  const A = ISOBUTANE;
  const nb = nbOf(A);
  const center = nb.findIndex((L, i) => A[i].el === 'C' && L.filter((j) => A[j].el === 'C').length === 3);
  const h = nb[center].find((j) => A[j].el === 'H');
  const fr = S.fragment(nb, h, center);
  assert.equal(fr.length, 13);
  const r = S.sterimol({ atoms: fr.map((i) => A[i]), from: A[h], to: A[center] });
  near(r.L, 4.2, 0.06, 'L'); near(r.B1, 2.86, 0.03, 'B1'); near(r.B5, 3.27, 0.03, 'B5');
  // Metil: H–CH₃
  const ch3 = mol([['H', 0, 0, 1.09], ['C', 0, 0, 0], ...[0, 1, 2].map((k) => ['H', 1.0277 * Math.cos((k * 2 * Math.PI) / 3), 1.0277 * Math.sin((k * 2 * Math.PI) / 3), -0.3633])]);
  const m = S.sterimol({ atoms: ch3.slice(1), from: ch3[0], to: ch3[1] });
  near(m.L, 1.09 + 1.7 + 0.4, 1e-9, 'metil L'); near(m.B1, 1.7, 0.01, 'metil B1'); near(m.B5, 2.13, 0.01, 'metil B5');
  near(m.u1[0] * m.axis[0] + m.u1[1] * m.axis[1] + m.u1[2] * m.axis[2], 0, 1e-9);
});

test('fosfinler: Tolman sırası ve PtBu₃ için 182°; gömülü hacim yayımlanan aralıkta', () => {
  const run = (A) => {
    const nb = nbOf(A);
    const p = A.findIndex((a) => a.el === 'P');
    const s = [0, 0, 0];
    for (const j of nb[p]) { const v = ['x', 'y', 'z'].map((k) => A[j][k] - A[p][k]); const L = Math.hypot(...v); v.forEach((x, k) => { s[k] += x / L; }); }
    const L = Math.hypot(...s);
    const axis = s.map((x) => x / L);
    const apex = ['x', 'y', 'z'].map((k, i) => A[p][k] - 2.28 * axis[i]);
    return { v: S.buriedVolume({ atoms: A, center: apex, axis }).percent, t: S.tolman({ groups: nb[p].map((j) => S.fragment(nb, p, j).map((i) => A[i])), apex, axis }).angle };
  };
  const me = run(PME3);
  const bu = run(PTBU3);
  near(bu.t, 182, 1.5); near(me.t, 115, 4);
  near(me.v, 22.2, 0.8); near(bu.v, 37.5, 1.5);
});

test('halkadaki bağ kesilemez', () => {
  const nb = [[1, 5], [0, 2], [1, 3], [2, 4], [3, 5], [4, 0]];
  assert.equal(S.fragment(nb, 0, 1), null);
});
