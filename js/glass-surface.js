/*
 * Cam yüzey: her zincir için yumuşak, kabarcık biçimli bir zarf (yayın şekillerindeki saydam zincir yüzeyi).
 *
 * Neden: moleküler yüzey (çözücü dışlanmış yüzey) her atom girintisini izler. Saydam çizilince bu
 * girintilerin her biri kenar gibi parlar ve yüzey benekli görünür. Yayın şekillerindeki cam yüzey ise
 * ayrıntıyı atan yumuşak bir zarftır: zincirin biçimi okunur, içteki kurdele ve ligand görünür.
 *
 * Yöntem: her ağır atom, yarıçapı R olan yumuşak bir "damla" katkısı verir (Blinn'in damla yüzeyi):
 *     f(r) = Σ exp( B · ( |r − rᵢ|² / Rᵢ² − 1 ) ),   B < 0
 * Yüzey f = 1 eş değer yüzeyidir. Tek atom için yüzey tam Rᵢ'dedir; atomlar sıkıştıkça katkılar toplanır
 * ve zarf dışa doğru yumuşakça şişer. |B| küçüldükçe zarf yumuşar. Katkı, değeri 0,01'in altına düştüğü
 * uzaklıkta kesilir (hız). Eş değer yüzeyi kitaplığın kendi eş yüzey çizicisi çıkarır.
 *
 *   groups(atoms, macro)    yüzeyi çizilecek atom kümeleri (makromolekülde zincir başına)
 *   grid(atoms, o)          yoğunluk ızgarası { origin, n, spacing, data } (saf, birim testli)
 *   value(atoms, p, o)      bir noktadaki yoğunluk (test için doğrudan toplam)
 *   tint(hex, k)            rengi beyaza doğru açar (cam tonu)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const DEF = { spacing: 1.0, blob: -0.45, pad: 6, cut: 0.01 };
  const RADII = { H: 1.1, C: 1.7, N: 1.55, O: 1.52, S: 1.8, P: 1.8, F: 1.47, CL: 1.75, BR: 1.85, I: 1.98, SE: 1.9, FE: 1.7, ZN: 1.4, MG: 1.73, CA: 1.8, NA: 1.8, K: 1.9, CU: 1.4, MN: 1.6 };
  const WATER = new Set(['HOH', 'WAT', 'H2O', 'DOD', 'SOL', 'TIP', 'TIP3']);
  const radius = (e) => RADII[String(e || '').toUpperCase()] || 1.8;
  const isH = (a) => /^(H|D)$/i.test(String(a.elem || ''));

  /**
   * Yüzeyi çizilecek kümeler. Makromolekülde su ve yabancı gruplar (ligand, iyon) dışarıda kalır ve her
   * zincir ayrı bir zarf olur; küçük molekülde bütün ağır atomlar tek zarftır.
   * Dönüş: [{ key, atoms }] (zincir sırası dosyadaki ilk görünüş sırasıdır).
   */
  function groups(atoms, macro, keep = () => true) {
    const out = new Map();
    for (const a of atoms || []) {
      if (!a || isH(a) || !keep(a)) continue;
      if (macro && (a.hetflag || WATER.has(String(a.resn || '').trim().toUpperCase()))) continue;
      const k = macro ? String(a.chain == null ? '' : a.chain) : '*';
      if (!out.has(k)) out.set(k, []);
      out.get(k).push(a);
    }
    return [...out].map(([key, list]) => ({ key, atoms: list })).filter((g) => g.atoms.length >= (macro ? 4 : 1));
  }

  /** Bir noktadaki yoğunluk (kesme uygulanmadan, doğrudan toplam). */
  function value(atoms, p, o = {}) {
    const B = o.blob ?? DEF.blob;
    let f = 0;
    for (const a of atoms) {
      const R = radius(a.elem);
      const d2 = (p[0] - a.x) ** 2 + (p[1] - a.y) ** 2 + (p[2] - a.z) ** 2;
      f += Math.exp(B * (d2 / (R * R) - 1));
    }
    return f;
  }

  /**
   * Yoğunluk ızgarası. Dizin sırası küp dosyasınınkidir: x en yavaş, z en hızlı değişir
   * (i·ny·nz + j·nz + k). Izgara, atomların kapladığı kutudan her yönde pad Å taşar.
   * Izgara nokta sayısı sınırlanır (en çok ~2 milyon): büyük yapıda aralık kendiliğinden büyür.
   */
  function grid(atoms, o = {}) {
    const B = o.blob ?? DEF.blob;
    const pad = o.pad ?? DEF.pad;
    const cut = o.cut ?? DEF.cut;
    if (!atoms || !atoms.length || !(B < 0)) return null;
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const a of atoms) {
      const c = [a.x, a.y, a.z];
      for (let t = 0; t < 3; t++) { if (c[t] < lo[t]) lo[t] = c[t]; if (c[t] > hi[t]) hi[t] = c[t]; }
    }
    let h = Math.max(0.3, o.spacing ?? DEF.spacing);
    const span = [0, 1, 2].map((t) => hi[t] - lo[t] + 2 * pad);
    const maxPts = o.maxPoints || 2e6;
    while ((span[0] / h + 1) * (span[1] / h + 1) * (span[2] / h + 1) > maxPts) h *= 1.15;
    const n = span.map((s) => Math.max(2, Math.ceil(s / h) + 1));
    const origin = lo.map((x) => x - pad);
    const data = new Float32Array(n[0] * n[1] * n[2]);
    const [nx, ny, nz] = n;
    const lim = Math.log(cut) / B + 1; // d²/R² sınırı: katkı cut'ın altına düşer
    for (const a of atoms) {
      const R = radius(a.elem);
      const R2 = R * R;
      const rc = R * Math.sqrt(lim);
      const i0 = Math.max(0, Math.floor((a.x - rc - origin[0]) / h));
      const i1 = Math.min(nx - 1, Math.ceil((a.x + rc - origin[0]) / h));
      const j0 = Math.max(0, Math.floor((a.y - rc - origin[1]) / h));
      const j1 = Math.min(ny - 1, Math.ceil((a.y + rc - origin[1]) / h));
      const k0 = Math.max(0, Math.floor((a.z - rc - origin[2]) / h));
      const k1 = Math.min(nz - 1, Math.ceil((a.z + rc - origin[2]) / h));
      const rc2 = rc * rc;
      for (let i = i0; i <= i1; i++) {
        const dx = origin[0] + i * h - a.x;
        const dx2 = dx * dx;
        for (let j = j0; j <= j1; j++) {
          const dy = origin[1] + j * h - a.y;
          const dxy = dx2 + dy * dy;
          if (dxy > rc2) continue;
          const row = (i * ny + j) * nz;
          for (let k = k0; k <= k1; k++) {
            const dz = origin[2] + k * h - a.z;
            const d2 = dxy + dz * dz;
            if (d2 > rc2) continue;
            data[row + k] += Math.exp(B * (d2 / R2 - 1));
          }
        }
      }
    }
    return { origin, n, spacing: h, data };
  }

  /** Rengi beyaza doğru açar: k = 0 aynı renk, 1 beyaz. */
  function tint(hex, k = 0.25) {
    const s = String(hex || '').replace('#', '');
    const v = /^[0-9a-f]{6}$/i.test(s) ? parseInt(s, 16) : typeof hex === 'number' ? hex : 0x9fb7d9;
    const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => Math.round(x + (255 - x) * Math.max(0, Math.min(1, k))));
    return `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}`;
  }

  M3D.GlassSurface = { DEF, RADII, radius, groups, grid, value, tint };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.GlassSurface;
})(typeof window !== 'undefined' ? window : globalThis);
