/*
 * 3B model dışa aktarma: sahnede görünen geometri (çubuk, küre, kurdele, yüzey) üçgen ağı olarak
 *   STL  (ikili; 3B yazıcı dilimleyicileri, birim: mm)
 *   GLB  (glTF 2.0 ikili; köşe renkli; Blender, PowerPoint 3B, Windows 3B Görüntüleyici; birim: m)
 *
 *   collect(glviewer)        3Dmol görüntüleyicisinden üçgen ağları (küreler gerçek ağ olarak çizilir)
 *   toSTL(meshes, opts)      → ArrayBuffer
 *   toGLB(meshes, opts)      → ArrayBuffer
 *   bounds(meshes)           → { min, max, size }
 * toSTL/toGLB saf işlevdir; Node'daki birim testleri de kullanır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  /**
   * 3Dmol sahnesini taklitçi (impostor) kullanmadan yeniden çizdirip ağları toplar; 3Dmol'ün kendi
   * exportVRML() yöntemiyle aynı yol, ama metne çevirmeden.
   */
  function collect(v) {
    const saved = v.modelGroup;
    v.applyToModels('removegl', v.modelGroup);
    v.modelGroup = new saved.constructor();
    const out = [];
    try {
      v.render(null, { supportsImposters: false, supportsAIA: false, regen: true });
      const walk = (o) => {
        const m = o.material;
        const geo = o.geometry;
        if (geo && geo.geometryGroups && m && !m.wireframe && o.visible !== false) {
          for (const g of geo.geometryGroups) {
            if (!g.faceArray || !g.faceidx || !g.vertices) continue;
            out.push({
              positions: Float32Array.from(g.vertexArray.subarray(0, g.vertices * 3)),
              normals: g.normalArray && g.normalArray.length >= g.vertices * 3 ? Float32Array.from(g.normalArray.subarray(0, g.vertices * 3)) : null,
              colors: g.colorArray && g.colorArray.length >= g.vertices * 3 ? Float32Array.from(g.colorArray.subarray(0, g.vertices * 3)) : null,
              indices: Uint32Array.from(g.faceArray.subarray(0, g.faceidx)),
              color: m.color ? [m.color.r, m.color.g, m.color.b] : [0.7, 0.7, 0.7],
              opacity: m.transparent ? (m.opacity ?? 1) : 1,
            });
          }
        }
        for (const c of o.children || []) walk(c);
      };
      walk(v.modelGroup);
    } finally {
      v.applyToModels('removegl', v.modelGroup);
      v.modelGroup = saved;
      v.render(null, { regen: true });
    }
    return out;
  }

  function bounds(meshes) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const m of meshes) {
      const p = m.positions;
      for (let i = 0; i < p.length; i += 3) {
        for (let k = 0; k < 3; k++) {
          if (p[i + k] < min[k]) min[k] = p[i + k];
          if (p[i + k] > max[k]) max[k] = p[i + k];
        }
      }
    }
    return { min, max, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] };
  }

  const triangles = (meshes) => meshes.reduce((n, m) => n + Math.floor(m.indices.length / 3), 0);

  /**
   * İkili STL. scale: Å başına mm (varsayılan: en uzun kenar `targetMM` olacak biçimde).
   * Yarı saydam ağlar (vurgu kabukları, saydam yüzey) basılabilir bir nesne olmadığından atlanır.
   */
  function toSTL(meshes, { scale = null, targetMM = 80, includeTransparent = false } = {}) {
    const list = meshes.filter((m) => includeTransparent || m.opacity >= 0.999);
    if (!list.length) throw new Error('Aktarılacak katı geometri yok (tel gösterimi ya da yalnızca saydam yüzey).');
    const b = bounds(list);
    const k = scale || targetMM / Math.max(...b.size, 1e-6);
    const c = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, b.min[2]]; // tabana otursun
    const n = triangles(list);
    const buf = new ArrayBuffer(84 + n * 50);
    const dv = new DataView(buf);
    const header = `MolView STL - 1 A = ${k.toFixed(3)} mm`;
    for (let i = 0; i < Math.min(80, header.length); i++) dv.setUint8(i, header.charCodeAt(i) & 0x7f);
    dv.setUint32(80, n, true);
    let o = 84;
    for (const m of list) {
      const p = m.positions;
      const idx = m.indices;
      for (let t = 0; t + 2 < idx.length; t += 3) {
        const a = idx[t] * 3;
        const bb = idx[t + 1] * 3;
        const cc = idx[t + 2] * 3;
        const v = [a, bb, cc].map((q) => [(p[q] - c[0]) * k, (p[q + 1] - c[1]) * k, (p[q + 2] - c[2]) * k]);
        const u = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]];
        const w = [v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]];
        let nx = u[1] * w[2] - u[2] * w[1];
        let ny = u[2] * w[0] - u[0] * w[2];
        let nz = u[0] * w[1] - u[1] * w[0];
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;
        for (const val of [nx, ny, nz, ...v[0], ...v[1], ...v[2]]) {
          dv.setFloat32(o, val, true);
          o += 4;
        }
        dv.setUint16(o, 0, true);
        o += 2;
      }
    }
    return { buffer: buf, triangles: n, scale: k, sizeMM: b.size.map((x) => x * k) };
  }

  const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

  /** İkili glTF 2.0 (GLB). scale: Å başına metre (varsayılan 0,01: 1 Å = 1 cm). */
  function toGLB(meshes, { scale = 0.01, title = 'MolView' } = {}) {
    const list = meshes.filter((m) => m.indices.length >= 3);
    if (!list.length) throw new Error('Aktarılacak geometri yok.');
    const b = bounds(list);
    const c = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];
    const chunks = [];
    let byteLength = 0;
    const bufferViews = [];
    const accessors = [];
    const addView = (typed, target) => {
      const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
      const pad = (4 - (byteLength % 4)) % 4;
      if (pad) {
        chunks.push(new Uint8Array(pad));
        byteLength += pad;
      }
      bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: bytes.length, target });
      chunks.push(bytes);
      byteLength += bytes.length;
      return bufferViews.length - 1;
    };
    const materials = [];
    const matIndex = new Map();
    const material = (m) => {
      const hasVC = !!m.colors;
      const base = hasVC ? [1, 1, 1] : m.color.map(srgbToLinear);
      const key = `${base.join(',')}|${m.opacity.toFixed(3)}`;
      if (!matIndex.has(key)) {
        const mat = {
          pbrMetallicRoughness: { baseColorFactor: [...base, m.opacity], metallicFactor: 0, roughnessFactor: 0.55 },
          doubleSided: true,
        };
        if (m.opacity < 0.999) mat.alphaMode = 'BLEND';
        materials.push(mat);
        matIndex.set(key, materials.length - 1);
      }
      return matIndex.get(key);
    };
    const primitives = [];
    for (const m of list) {
      const n = m.positions.length / 3;
      const pos = new Float32Array(n * 3);
      const min = [Infinity, Infinity, Infinity];
      const max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 3; k++) {
          const v = (m.positions[i * 3 + k] - c[k]) * scale;
          pos[i * 3 + k] = v;
          if (v < min[k]) min[k] = v;
          if (v > max[k]) max[k] = v;
        }
      }
      const attributes = {};
      accessors.push({ bufferView: addView(pos, 34962), componentType: 5126, count: n, type: 'VEC3', min, max });
      attributes.POSITION = accessors.length - 1;
      if (m.normals) {
        const nor = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          const x = m.normals[i * 3];
          const y = m.normals[i * 3 + 1];
          const z = m.normals[i * 3 + 2];
          const len = Math.hypot(x, y, z) || 1;
          nor[i * 3] = x / len;
          nor[i * 3 + 1] = y / len;
          nor[i * 3 + 2] = z / len;
        }
        accessors.push({ bufferView: addView(nor, 34962), componentType: 5126, count: n, type: 'VEC3' });
        attributes.NORMAL = accessors.length - 1;
      }
      if (m.colors) {
        const col = new Float32Array(n * 3);
        for (let i = 0; i < n * 3; i++) col[i] = srgbToLinear(Math.min(1, Math.max(0, m.colors[i])));
        accessors.push({ bufferView: addView(col, 34962), componentType: 5126, count: n, type: 'VEC3' });
        attributes.COLOR_0 = accessors.length - 1;
      }
      const idx = Uint32Array.from(m.indices);
      accessors.push({ bufferView: addView(idx, 34963), componentType: 5125, count: idx.length, type: 'SCALAR' });
      primitives.push({ attributes, indices: accessors.length - 1, material: material(m), mode: 4 });
    }
    const gltf = {
      asset: { version: '2.0', generator: 'MolView' },
      scene: 0,
      scenes: [{ nodes: [0], name: title }],
      nodes: [{ mesh: 0, name: title }],
      meshes: [{ primitives, name: title }],
      materials,
      accessors,
      bufferViews,
      buffers: [{ byteLength }],
    };
    let json = new TextEncoder().encode(JSON.stringify(gltf));
    const jpad = (4 - (json.length % 4)) % 4;
    if (jpad) {
      const p = new Uint8Array(json.length + jpad);
      p.set(json);
      p.fill(0x20, json.length);
      json = p;
    }
    const binPad = (4 - (byteLength % 4)) % 4;
    const total = 12 + 8 + json.length + 8 + byteLength + binPad;
    const out = new Uint8Array(total);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, 0x46546c67, true); // 'glTF'
    dv.setUint32(4, 2, true);
    dv.setUint32(8, total, true);
    dv.setUint32(12, json.length, true);
    dv.setUint32(16, 0x4e4f534a, true); // 'JSON'
    out.set(json, 20);
    let o = 20 + json.length;
    dv.setUint32(o, byteLength + binPad, true);
    dv.setUint32(o + 4, 0x004e4942, true); // 'BIN\0'
    o += 8;
    for (const ch of chunks) {
      out.set(ch, o);
      o += ch.length;
    }
    return { buffer: out.buffer, triangles: triangles(list), meshes: list.length };
  }

  M3D.Export3D = { collect, bounds, toSTL, toGLB };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Export3D;
})(typeof window !== 'undefined' ? window : globalThis);
