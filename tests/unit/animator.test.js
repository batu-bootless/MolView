'use strict';
/* Animatörün saf çekirdeği: efekt türleri, hız eğrileri, anahtar kare kuralları, kare değerleri, bozuk veri. */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
global.window = global.window || globalThis;
require('../../js/view-fx.js');
require('../../js/animator.js');
const A = globalThis.M3D.Animator;

const show = (...items) => ({ ...A.blank('S', [0, 0, 0, 0, 0, 0, 0, 1]), items });
const all = { kind: 'all', atoms: null, id: null, rep: '', label: 'x' };
const N = 6;
const layer = () => ({ base: { n: N, xyz: Float32Array.from({ length: N * 3 }, (_, i) => (i % 3 === 0 ? i / 3 : 0)), res: [0, 0, 1, 1, 2, 2], chain: ['A', 'A', 'A', 'A', 'B', 'B'], comp: [0, 0, 0, 0, 0, 0], atoms: Array.from({ length: N }, (_, i) => ({ elem: 'C', x: i, y: 0, z: 0 })) } });
const at = (s, f) => { const p = A.partition(s, layer()); return A.evaluate(s, f, p, {}); };

describe('Animatör çekirdeği', () => {
  it('34 efekt altı bölümde; her birinin anahtarı, adı ve açıklaması var', () => {
    const T = Object.values(A.TYPES);
    assert.equal(T.length, 34);
    assert.equal(A.CATS.length, 6);
    const cats = new Set(A.CATS.map((c) => c[0]));
    for (const t of T) { assert.ok(cats.has(t.cat), t.id); assert.ok(t.name && t.desc && t.keys.length >= 1, t.id); }
  });

  it('hız eğrileri 0 ile başlar 1 ile biter', () => {
    assert.ok(A.EASES.length >= 30);
    for (const [id] of A.EASES) { assert.ok(Math.abs(A.ease(id, 0)) < 1e-6, id); assert.ok(Math.abs(A.ease(id, 1) - 1) < 1e-6, id); assert.ok(Number.isFinite(A.ease(id, 0.37)), id); }
    assert.equal(A.ease('linear', 0.25), 0.25);
  });

  it('belir/kaybol: anahtarlar arasında saydamlık', () => {
    const it1 = A.make('appear', show(), 10, all, {});
    it1.keys = [0, 10, 20, 40].map((f) => ({ f }));
    const op = (f) => at(show(it1), f).parts.map((p) => p.op);
    assert.deepEqual([...new Set(op(5))], [0]);
    assert.deepEqual([...new Set(op(15))], [0.5]);
    assert.deepEqual([...new Set(op(30))], [1]);
    const it2 = { ...A.make('disappear', show(), 10, all, {}), keys: [0, 10, 20, 40].map((f) => ({ f })) };
    assert.deepEqual([...new Set(at(show(it2), 15).parts.map((p) => p.op))], [0.5]);
    assert.deepEqual([...new Set(at(show(it2), 30).parts.map((p) => p.op))], [0]);
  });

  it('kapalı efekt uygulanmaz; hedef dışındaki atomlar ayrı parçada kalır', () => {
    const t = { kind: 'atoms', atoms: [0, 1], id: null, rep: '', label: 'p' };
    const h = { ...A.make('hidden', show(), 1, t, {}), keys: [{ f: 0 }, { f: 100 }] };
    const r = A.partition(show(h), layer());
    assert.equal(r.parts.length, 2);
    const e = A.evaluate(show(h), 50, r, {});
    r.parts.forEach((p, i) => assert.equal(e.parts[i].op, p.atoms.includes(0) ? 0 : 1));
    const off = show({ ...h, on: false });
    assert.ok(A.evaluate(off, 50, A.partition(off, layer()), {}).parts.every((p) => p.op === 1));
  });

  it('döndürme ve kamera yörüngesi: tam tur başa döner', () => {
    const r = { ...A.make('rotate', show(), 1, all, {}), keys: [{ f: 0 }, { f: 100 }] };
    const q = (f) => at(show(r), f).parts[0].m.q;
    const same = (a, b) => Math.abs(Math.abs(a.reduce((s, v, i) => s + v * b[i], 0)) - 1) < 1e-6;
    assert.ok(same(q(0), q(100)));
    assert.ok(!same(q(0), q(50)));
    const o = { ...A.make('cam-orbit', show(), 1, null, { view: [0, 0, 0, 0, 0, 0, 0, 1] }), keys: [{ f: 0 }, { f: 100 }] };
    const c = (f) => at(show(o), f).cam;
    assert.ok(same(c(0).slice(4, 8), c(100).slice(4, 8)));
    assert.ok(!same(c(0).slice(4, 8), c(50).slice(4, 8)));
  });

  it('anahtar taşıma: sıra bozulmaz, kaydırma aralığı korur', () => {
    const it1 = { ...A.make('appear', show(), 10, all, {}), keys: [0, 10, 20, 40].map((f) => ({ f })) };
    assert.deepEqual(A.shift(it1, 7.4).keys.map((k) => k.f), [7, 17, 27, 47]);
    for (const [j, f] of [[1, -30], [2, 500], [0, 25], [3, 5]]) {
      const k = A.setKey(it1, j, f).keys.map((x) => x.f);
      assert.deepEqual(k, k.slice().sort((a, b) => a - b), `${j} → ${f}: ${k}`);
    }
    assert.equal(A.setKey(it1, 2, 25).keys[2].f, 25);
  });

  it('duraklat ve durdur: geçilen kare bildirilir', () => {
    const p = { ...A.make('pause', show(), 50, null, {}), keys: [{ f: 50 }] };
    const s = { ...A.make('stop', show(), 80, null, {}), keys: [{ f: 80 }] };
    const sh = show(p, s);
    assert.equal(A.flow(sh, 40, 45), null);
    const a = A.flow(sh, 49, 51);
    assert.equal(a.f, 50);
    assert.ok(!a.stop);
    assert.equal(A.flow(sh, 50, 52), null); // aynı karede ikinci kez durmaz
    assert.equal(A.flow(sh, 79, 82).stop, true);
  });

  it('belirleyicidir: aynı kare her yönden aynı değer', () => {
    const a = { ...A.make('disassemble', show(), 1, all, {}), keys: [{ f: 0 }, { f: 100 }] };
    const v = (f) => JSON.stringify(at(show(a), f));
    const x = v(33);
    v(90);
    assert.equal(v(33), x);
  });

  it('bozuk sunum verisi temizlenir', () => {
    assert.equal(A.clean(null, 5), null);
    assert.equal(A.clean({ items: 3 }, 5) && A.clean({ items: 3 }, 5).items.length || 0, 0);
    const c = A.clean({ name: 'x'.repeat(500), begin: 'a', end: -5, dt: 99, mode: 'yok', items: [
      { type: 'yok', keys: [{ f: 1 }] },
      { type: 'appear', target: { kind: 'atoms', atoms: [0, 1, 99, -2, 'a'] }, keys: [{ f: 5 }, { f: 1 }, { f: 9 }, { f: 12 }], ease: 'yok', params: { a: 1 } },
      { type: 'background', keys: [{ f: 1 }, { f: 5 }], params: { from: 'javascript:x', to: '#ff0000' } },
    ] }, 5);
    assert.ok(c.name.length <= 80 && c.end > c.begin && c.mode === 'loop' && c.dt <= 1);
    assert.deepEqual(c.items.map((i) => i.type), ['appear', 'background']);
    assert.deepEqual(c.items[0].target.atoms, [0, 1]);
    assert.equal(c.items[0].ease, 'linear');
    assert.match(c.items[1].params.from, /^#[0-9a-f]{6}$/i);
    assert.equal(c.items[1].params.to, '#ff0000');
    assert.deepEqual(A.clean(c, 5), c); // temiz veri aynen kalır
  });
});
