'use strict';
/* 3B dışa aktarma (js/export3d.js): STL ve GLB baytları, sentetik bir küp ağıyla. */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../js/export3d.js');

// 10 Å'lük küp: 8 köşe, 12 üçgen, köşe renkli
function cube(opacity = 1) {
  const p = [];
  for (const x of [0, 10]) for (const y of [0, 10]) for (const z of [0, 10]) p.push(x, y, z);
  const f = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3];
  return {
    positions: new Float32Array(p),
    normals: null,
    colors: new Float32Array(p.map((v) => v / 10)),
    indices: new Uint32Array(f),
    color: [0.5, 0.5, 0.5],
    opacity,
  };
}

describe('3B dışa aktarma', () => {
  it('sınırlar', () => {
    const b = E.bounds([cube()]);
    assert.deepEqual(b.size, [10, 10, 10]);
  });

  it('STL: 12 üçgen, 84 + 12×50 bayt, en uzun kenar 80 mm, tabanda z = 0', () => {
    const r = E.toSTL([cube()]);
    assert.equal(r.triangles, 12);
    assert.equal(r.buffer.byteLength, 84 + 12 * 50);
    assert.equal(r.scale, 8);
    assert.deepEqual(r.sizeMM.map(Math.round), [80, 80, 80]);
    const dv = new DataView(r.buffer);
    assert.equal(dv.getUint32(80, true), 12);
    let minZ = Infinity;
    for (let t = 0; t < 12; t++) for (let v = 0; v < 3; v++) minZ = Math.min(minZ, dv.getFloat32(84 + t * 50 + 12 + v * 12 + 8, true));
    assert.equal(minZ, 0);
    // Birim normaller
    const n = [0, 4, 8].map((o) => dv.getFloat32(84 + o, true));
    assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-6);
  });

  it('STL: yalnızca saydam geometri varsa anlaşılır hata', () => {
    assert.throws(() => E.toSTL([cube(0.5)]), /katı geometri yok/);
  });

  it('GLB: başlık, parçalar, 4 bayt hizalama ve erişimciler', () => {
    const r = E.toGLB([cube(), cube(0.6)], { title: 'kup' });
    const buf = Buffer.from(r.buffer);
    assert.equal(buf.toString('ascii', 0, 4), 'glTF');
    assert.equal(buf.readUInt32LE(4), 2);
    assert.equal(buf.readUInt32LE(8), buf.length);
    assert.equal(buf.length % 4, 0);
    const jlen = buf.readUInt32LE(12);
    assert.equal(buf.toString('ascii', 16, 20), 'JSON');
    const g = JSON.parse(buf.toString('utf8', 20, 20 + jlen));
    assert.equal(buf.toString('ascii', 20 + jlen + 4, 20 + jlen + 7), 'BIN');
    assert.equal(g.meshes[0].primitives.length, 2);
    assert.equal(g.materials.length, 2);
    assert.equal(g.materials[1].alphaMode, 'BLEND');
    const pos = g.accessors[g.meshes[0].primitives[0].attributes.POSITION];
    assert.deepEqual(pos.max.map((x) => Math.round(x * 100) / 100), [0.05, 0.05, 0.05]); // merkezlenmiş, 1 Å = 1 cm
    for (const v of g.bufferViews) assert.equal(v.byteOffset % 4, 0);
    assert.equal(g.buffers[0].byteLength, buf.readUInt32LE(20 + jlen) - ((4 - (g.buffers[0].byteLength % 4)) % 4));
  });
});
