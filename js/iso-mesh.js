/*
 * Eşyüzey ağı: düzgün ızgaradaki bir skaler alandan üçgen ağ (yürüyen dörtyüzlüler).
 *
 * Küp altı dörtyüzlüye bölünür (hepsi 0–7 köşegenini paylaşır): her dörtyüzlüde yalnız 2⁴ durum
 * vardır, belirsiz yüz yoktur, tablo gerekmez. Köşeler kenar kimliğine göre tekilleştirilir; böylece
 * her köşe için ayrı büyüklük (uzaklık, renk) hesaplanabilir ve alan/hacim doğru toplanır.
 *
 * Yönelim: "iç" alanın eşik değerinden büyük olduğu bölgedir; üçgen normalleri dışa (alanın azaldığı
 * yöne) bakar. Kapalı yüzeyde hacim ıraksama kuramıyla (işaretli dörtyüzlü toplamı) bulunur.
 *
 * Saf işlevler, DOM yok.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  // Küpün altı dörtyüzlüsü; köşe sırası c = dx + 2dy + 4dz
  const TETS = [[0, 7, 1, 3], [0, 7, 3, 2], [0, 7, 2, 6], [0, 7, 6, 4], [0, 7, 4, 5], [0, 7, 5, 1]];
  const CORNER = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];

  /**
   * @param {{n:number[], origin:number[], step:number|number[], data:ArrayLike<number>}} field
   * @param {number} iso eşik değeri
   * @returns {{positions:Float64Array, indices:Uint32Array, nv:number, nt:number, area:number, volume:number, closed:boolean}}
   */
  function mesh(field, iso) {
    const [nx, ny, nz] = field.n;
    const st = Array.isArray(field.step) ? field.step : [field.step, field.step, field.step];
    const o = field.origin;
    const d = field.data;
    const at = (i, j, k) => d[(i * ny + j) * nz + k];
    const gid = (i, j, k) => (i * ny + j) * nz + k;
    const pos = [];        // köşe konumları (düz dizi)
    const tris = [];
    const seen = new Map();
    const total = nx * ny * nz;

    const vertexOnEdge = (ia, ja, ka, va, ib, jb, kb, vb) => {
      const ga = gid(ia, ja, ka); const gb = gid(ib, jb, kb);
      const key = ga < gb ? ga * total + gb : gb * total + ga;
      const hit = seen.get(key);
      if (hit !== undefined) return hit;
      let t = (iso - va) / (vb - va);
      if (!Number.isFinite(t)) t = 0.5;
      t = Math.min(1, Math.max(0, t));
      const idx = pos.length / 3;
      pos.push(o[0] + (ia + (ib - ia) * t) * st[0], o[1] + (ja + (jb - ja) * t) * st[1], o[2] + (ka + (kb - ka) * t) * st[2]);
      seen.set(key, idx);
      return idx;
    };

    const ci = new Int32Array(8); const cj = new Int32Array(8); const ck = new Int32Array(8); const cv = new Float64Array(8);
    let clipped = false;
    for (let i = 0; i < nx - 1; i++) for (let j = 0; j < ny - 1; j++) for (let k = 0; k < nz - 1; k++) {
      let lo = Infinity; let hi = -Infinity;
      for (let c = 0; c < 8; c++) {
        const p = CORNER[c];
        ci[c] = i + p[0]; cj[c] = j + p[1]; ck[c] = k + p[2];
        const v = at(ci[c], cj[c], ck[c]);
        cv[c] = v;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      if (lo >= iso || hi < iso) continue;                       // küp tümüyle içeride ya da dışarıda
      if (i === 0 || j === 0 || k === 0 || i === nx - 2 || j === ny - 2 || k === nz - 2) clipped = true;
      for (const t of TETS) {
        const inside = [];
        const outside = [];
        for (const c of t) (cv[c] >= iso ? inside : outside).push(c);
        if (!inside.length || !outside.length) continue;
        const edge = (a, b) => vertexOnEdge(ci[a], cj[a], ck[a], cv[a], ci[b], cj[b], ck[b], cv[b]);
        if (inside.length === 1 || outside.length === 1) {
          const one = inside.length === 1 ? inside[0] : outside[0];
          const three = inside.length === 1 ? outside : inside;
          tris.push(edge(one, three[0]), edge(one, three[1]), edge(one, three[2]));
        } else {
          const [a, b] = inside; const [c, e] = outside;
          const v1 = edge(a, c); const v2 = edge(a, e); const v3 = edge(b, e); const v4 = edge(b, c);
          tris.push(v1, v2, v3, v1, v3, v4);
        }
      }
    }

    const positions = Float64Array.from(pos);
    const indices = Uint32Array.from(tris);
    // Yönelimi düzelt: normal alanın azaldığı yöne baksın (merkezde sayısal gradyan)
    const grad = (x, y, z) => {
      const fi = (x - o[0]) / st[0]; const fj = (y - o[1]) / st[1]; const fk = (z - o[2]) / st[2];
      const i0 = Math.min(nx - 2, Math.max(1, Math.round(fi)));
      const j0 = Math.min(ny - 2, Math.max(1, Math.round(fj)));
      const k0 = Math.min(nz - 2, Math.max(1, Math.round(fk)));
      return [(at(i0 + 1, j0, k0) - at(i0 - 1, j0, k0)) / (2 * st[0]),
        (at(i0, j0 + 1, k0) - at(i0, j0 - 1, k0)) / (2 * st[1]),
        (at(i0, j0, k0 + 1) - at(i0, j0, k0 - 1)) / (2 * st[2])];
    };
    let area = 0; let vol = 0;
    for (let t = 0; t < indices.length; t += 3) {
      const a = indices[t] * 3; const b = indices[t + 1] * 3; const c = indices[t + 2] * 3;
      const ux = positions[b] - positions[a]; const uy = positions[b + 1] - positions[a + 1]; const uz = positions[b + 2] - positions[a + 2];
      const vx = positions[c] - positions[a]; const vy = positions[c + 1] - positions[a + 1]; const vz = positions[c + 2] - positions[a + 2];
      let cx = uy * vz - uz * vy; let cy = uz * vx - ux * vz; let cz = ux * vy - uy * vx;
      const len = Math.hypot(cx, cy, cz);
      if (!(len > 0)) continue;
      area += len / 2;
      const mx = (positions[a] + positions[b] + positions[c]) / 3;
      const my = (positions[a + 1] + positions[b + 1] + positions[c + 1]) / 3;
      const mz = (positions[a + 2] + positions[b + 2] + positions[c + 2]) / 3;
      const g = grad(mx, my, mz);
      if (cx * g[0] + cy * g[1] + cz * g[2] > 0) {                // normal içe bakıyor: köşeleri çevir
        const sw = indices[t + 1]; indices[t + 1] = indices[t + 2]; indices[t + 2] = sw;
        cx = -cx; cy = -cy; cz = -cz;
      }
      vol += (positions[a] * cx + positions[a + 1] * cy + positions[a + 2] * cz) / 6;
    }
    return { positions, indices, nv: positions.length / 3, nt: indices.length / 3, area, volume: Math.abs(vol), closed: !clipped };
  }

  /** Köşe başına alan payı (komşu üçgen alanlarının üçte biri): ağırlıklı histogramlar için. */
  function vertexAreas(m) {
    const w = new Float64Array(m.nv);
    const p = m.positions; const ix = m.indices;
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3; const b = ix[t + 1] * 3; const c = ix[t + 2] * 3;
      const ux = p[b] - p[a]; const uy = p[b + 1] - p[a + 1]; const uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a]; const vy = p[c + 1] - p[a + 1]; const vz = p[c + 2] - p[a + 2];
      const ar = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      w[ix[t]] += ar / 3; w[ix[t + 1]] += ar / 3; w[ix[t + 2]] += ar / 3;
    }
    return w;
  }

  /** Ağı 3B kitaplığının beklediği biçime çevirir: {vertexArr, normalArr, faceArr, colorArr}. */
  function toMesh(m, normals, colors) {
    const V = []; const N = []; const K = [];
    for (let i = 0; i < m.nv; i++) {
      V.push({ x: m.positions[i * 3], y: m.positions[i * 3 + 1], z: m.positions[i * 3 + 2] });
      const n = normals ? normals[i] : [0, 0, 1];
      N.push({ x: n[0], y: n[1], z: n[2] });
      K.push(colors ? colors[i] : { r: 0.58, g: 0.64, b: 0.72 });   // 3Dmol köşe rengi: 0–1 arası r/g/b
    }
    return { vertexArr: V, normalArr: N, faceArr: Array.from(m.indices), colorArr: K };
  }

  /** Köşe normalleri: komşu üçgenlerin alanla ağırlıklı normalleri (dışa bakar). */
  function normals(m) {
    const N = new Float64Array(m.nv * 3);
    for (let t = 0; t < m.indices.length; t += 3) {
      const a = m.indices[t] * 3; const b = m.indices[t + 1] * 3; const c = m.indices[t + 2] * 3;
      const ux = m.positions[b] - m.positions[a]; const uy = m.positions[b + 1] - m.positions[a + 1]; const uz = m.positions[b + 2] - m.positions[a + 2];
      const vx = m.positions[c] - m.positions[a]; const vy = m.positions[c + 1] - m.positions[a + 1]; const vz = m.positions[c + 2] - m.positions[a + 2];
      const nx = uy * vz - uz * vy; const ny = uz * vx - ux * vz; const nz = ux * vy - uy * vx;   // uzunluğu 2·alan
      for (const q of [a, b, c]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
    }
    const out = [];
    for (let i = 0; i < m.nv; i++) {
      const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1;
      out.push([N[i * 3] / l, N[i * 3 + 1] / l, N[i * 3 + 2] / l]);
    }
    return out;
  }

  M3D.IsoMesh = { mesh, vertexAreas, toMesh, normals };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.IsoMesh;
})(typeof window !== 'undefined' ? window : globalThis);
