'use strict';
/* 3B yüzey grafiği (js/surface-plot.js): izdüşüm ve çizim listesi. */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../../js/surface-plot.js');
const o = { x: [0, 1, 2], y: [0, 10], z: [[0, 1], [2, 3], [4, null]] };

describe('3B yüzey grafiği', () => {
  it('izdüşüm uzunluğu korur; üstten bakışta yükseklik görünmez', () => {
    for (const v of [{ az: 20, el: 35 }, { az: -100, el: -10 }]) {
      const q = S.project([0.3, -0.5, 0.7], v);
      assert.ok(Math.abs(Math.hypot(...q) - Math.hypot(0.3, 0.5, 0.7)) < 1e-12);
    }
    const a = S.project([0.2, 0.4, 0], { az: 0, el: 90 }); const b = S.project([0.2, 0.4, 0.5], { az: 0, el: 90 });
    assert.ok(Math.abs(a[0] - b[0]) < 1e-12 && Math.abs(a[1] - b[1]) < 1e-12);
    assert.ok(b[2] > a[2], 'üstten bakışta yüksek nokta göze daha yakın');
  });
  it('dörtgenler arkadan öne; boş nokta atlanır', () => {
    const g = S.geometry({ ...o, style: 'both' }, { az: -52, el: 28 });
    assert.equal(g.nodes.length, 5);
    assert.equal(g.faces.length, 2);
    assert.equal(g.faces.filter((f) => f.pts.length === 3).length, 1, 'üç köşesi olan hücre üçgen');
    for (let k = 1; k < g.faces.length; k++) assert.ok(g.faces[k].d >= g.faces[k - 1].d);
    assert.deepEqual(g.z, [0, 4]);
  });
  it('yüksek değer ekranda yukarıda; ters eksende aşağıda', () => {
    const up = S.geometry(o, { az: 0, el: 5 }).nodes; const dn = S.geometry({ ...o, invertZ: true }, { az: 0, el: 5 }).nodes;
    const y = (l, i, j) => l.find((n) => n.i === i && n.j === j).y;
    assert.ok(y(up, 2, 0) < y(up, 0, 0));
    assert.ok(y(dn, 2, 0) > y(dn, 0, 0));
  });
  it('çubuk biçiminde her düğüme beş yüz', () => {
    assert.equal(S.geometry({ ...o, style: 'bars' }, { az: -52, el: 28 }).faces.length, 25);
  });
  it('renk ölçeği açıktan koyuya tek yönlü', () => {
    const l = [0, 0.25, 0.5, 0.75, 1].map((f) => S.sequential(f).match(/\d+/g).map(Number).reduce((a, b) => a + b, 0));
    for (let i = 1; i < l.length; i++) assert.ok(l[i] < l[i - 1]);
  });
});
