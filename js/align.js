/*
 * Yapı çakıştırma (saf hesap, DOM yok; Node'daki birim testleri de kullanır).
 *
 *   superpose(P, Q)             P noktalarını Q'ya en iyi oturtan katı dönüşüm (Horn kuaterniyon
 *                               yöntemi; Kabsch ile eşdeğer) → { R, t, rmsd }
 *   refine(P, Q, opts)          aykırı çiftleri ayıklayarak yinelemeli çakıştırma (PyMOL align gibi)
 *   applyTransform(atoms, T)    atom koordinatlarını yerinde dönüştürür
 *   compose(T2, T1)             önce T1 sonra T2
 *   alignSequences(a, b)        BLOSUM62 + afin boşluk cezası, uç boşlukları serbest (Gotoh)
 *   proteinPairs(A, B)          iki proteinin eşleşen Cα atomları (zincir eşleştirme + dizi hizalama)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  /* ---------- Katı cisim çakıştırma ---------- */

  // Simetrik 4×4 matrisin özdeğer/özvektörleri (Jacobi dönüşümleri)
  function jacobi4(A) {
    const a = A.map((r) => r.slice());
    const v = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
    for (let sweep = 0; sweep < 50; sweep++) {
      let off = 0;
      for (let p = 0; p < 3; p++) for (let q = p + 1; q < 4; q++) off += a[p][q] * a[p][q];
      if (off < 1e-22) break;
      for (let p = 0; p < 3; p++) {
        for (let q = p + 1; q < 4; q++) {
          if (Math.abs(a[p][q]) < 1e-30) continue;
          const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
          const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
          const c = 1 / Math.sqrt(t * t + 1);
          const s = t * c;
          for (let k = 0; k < 4; k++) {
            const akp = a[k][p];
            const akq = a[k][q];
            a[k][p] = c * akp - s * akq;
            a[k][q] = s * akp + c * akq;
          }
          for (let k = 0; k < 4; k++) {
            const apk = a[p][k];
            const aqk = a[q][k];
            a[p][k] = c * apk - s * aqk;
            a[q][k] = s * apk + c * aqk;
          }
          for (let k = 0; k < 4; k++) {
            const vkp = v[k][p];
            const vkq = v[k][q];
            v[k][p] = c * vkp - s * vkq;
            v[k][q] = s * vkp + c * vkq;
          }
        }
      }
    }
    return { values: [a[0][0], a[1][1], a[2][2], a[3][3]], vectors: v };
  }

  const centroid = (pts) => {
    const n = pts.length;
    const c = [0, 0, 0];
    for (const p of pts) {
      c[0] += p.x;
      c[1] += p.y;
      c[2] += p.z;
    }
    return [c[0] / n, c[1] / n, c[2] / n];
  };

  const applyPoint = (T, p) => ({
    x: T.R[0][0] * p.x + T.R[0][1] * p.y + T.R[0][2] * p.z + T.t[0],
    y: T.R[1][0] * p.x + T.R[1][1] * p.y + T.R[1][2] * p.z + T.t[1],
    z: T.R[2][0] * p.x + T.R[2][1] * p.y + T.R[2][2] * p.z + T.t[2],
  });

  function rmsdAfter(T, P, Q) {
    let s = 0;
    for (let i = 0; i < P.length; i++) {
      const p = applyPoint(T, P[i]);
      s += (p.x - Q[i].x) ** 2 + (p.y - Q[i].y) ** 2 + (p.z - Q[i].z) ** 2;
    }
    return Math.sqrt(s / P.length);
  }

  /** P[i] → Q[i] eşleşmeleri için RMSD'yi en aza indiren dönme R ve öteleme t. */
  function superpose(P, Q) {
    if (P.length !== Q.length || P.length < 3) throw new Error('Çakıştırma için en az üç eşleşen atom gerekir.');
    const cp = centroid(P);
    const cq = centroid(Q);
    let Sxx = 0, Sxy = 0, Sxz = 0, Syx = 0, Syy = 0, Syz = 0, Szx = 0, Szy = 0, Szz = 0;
    for (let i = 0; i < P.length; i++) {
      const px = P[i].x - cp[0], py = P[i].y - cp[1], pz = P[i].z - cp[2];
      const qx = Q[i].x - cq[0], qy = Q[i].y - cq[1], qz = Q[i].z - cq[2];
      Sxx += px * qx; Sxy += px * qy; Sxz += px * qz;
      Syx += py * qx; Syy += py * qy; Syz += py * qz;
      Szx += pz * qx; Szy += pz * qy; Szz += pz * qz;
    }
    const N = [
      [Sxx + Syy + Szz, Syz - Szy, Szx - Sxz, Sxy - Syx],
      [Syz - Szy, Sxx - Syy - Szz, Sxy + Syx, Szx + Sxz],
      [Szx - Sxz, Sxy + Syx, -Sxx + Syy - Szz, Syz + Szy],
      [Sxy - Syx, Szx + Sxz, Syz + Szy, -Sxx - Syy + Szz],
    ];
    const { values, vectors } = jacobi4(N);
    let k = 0;
    for (let i = 1; i < 4; i++) if (values[i] > values[k]) k = i;
    const [q0, q1, q2, q3] = [vectors[0][k], vectors[1][k], vectors[2][k], vectors[3][k]];
    const R = [
      [q0 * q0 + q1 * q1 - q2 * q2 - q3 * q3, 2 * (q1 * q2 - q0 * q3), 2 * (q1 * q3 + q0 * q2)],
      [2 * (q1 * q2 + q0 * q3), q0 * q0 - q1 * q1 + q2 * q2 - q3 * q3, 2 * (q2 * q3 - q0 * q1)],
      [2 * (q1 * q3 - q0 * q2), 2 * (q2 * q3 + q0 * q1), q0 * q0 - q1 * q1 - q2 * q2 + q3 * q3],
    ];
    const t = [
      cq[0] - (R[0][0] * cp[0] + R[0][1] * cp[1] + R[0][2] * cp[2]),
      cq[1] - (R[1][0] * cp[0] + R[1][1] * cp[1] + R[1][2] * cp[2]),
      cq[2] - (R[2][0] * cp[0] + R[2][1] * cp[1] + R[2][2] * cp[2]),
    ];
    const T = { R, t };
    return { ...T, rmsd: rmsdAfter(T, P, Q), n: P.length };
  }

  /**
   * Yinelemeli çakıştırma: her turda uzaklığı cutoff'u (Å) aşan çiftler ayıklanır (en çok `cycles` tur,
   * çiftlerin en az yarısı kalır). Sonuç: çekirdek RMSD ve tüm çiftlerin bu dönüşümle RMSD'si.
   */
  function refine(P, Q, { cutoff = 2.0, cycles = 5 } = {}) {
    let idx = P.map((_, i) => i);
    let fit = superpose(P, Q);
    for (let c = 0; c < cycles; c++) {
      const keep = idx.filter((i) => {
        const p = applyPoint(fit, P[i]);
        return Math.hypot(p.x - Q[i].x, p.y - Q[i].y, p.z - Q[i].z) <= cutoff;
      });
      if (keep.length === idx.length || keep.length < Math.max(3, P.length / 2)) break;
      idx = keep;
      fit = superpose(idx.map((i) => P[i]), idx.map((i) => Q[i]));
    }
    return { R: fit.R, t: fit.t, rmsd: fit.rmsd, n: idx.length, total: P.length, rmsdAll: rmsdAfter(fit, P, Q) };
  }

  function applyTransform(atoms, T) {
    for (const a of atoms) {
      const p = applyPoint(T, a);
      a.x = p.x;
      a.y = p.y;
      a.z = p.z;
    }
  }

  /** Önce T1, sonra T2 uygulanmış gibi tek dönüşüm. */
  function compose(T2, T1) {
    if (!T1) return { R: T2.R.map((r) => r.slice()), t: T2.t.slice() };
    const R = [0, 1, 2].map((i) => [0, 1, 2].map((j) => T2.R[i][0] * T1.R[0][j] + T2.R[i][1] * T1.R[1][j] + T2.R[i][2] * T1.R[2][j]));
    const t = [0, 1, 2].map((i) => T2.R[i][0] * T1.t[0] + T2.R[i][1] * T1.t[1] + T2.R[i][2] * T1.t[2] + T2.t[i]);
    return { R, t };
  }

  /* ---------- Dizi hizalama ---------- */
  const AA = 'ARNDCQEGHILKMFPSTWYV';
  // BLOSUM62 (Henikoff & Henikoff 1992), AA sırasıyla
  const B62 = `
 4 -1 -2 -2  0 -1 -1  0 -2 -1 -1 -1 -1 -2 -1  1  0 -3 -2  0
-1  5  0 -2 -3  1  0 -2  0 -3 -2  2 -1 -3 -2 -1 -1 -3 -2 -3
-2  0  6  1 -3  0  0  0  1 -3 -3  0 -2 -3 -2  1  0 -4 -2 -3
-2 -2  1  6 -3  0  2 -1 -1 -3 -4 -1 -3 -3 -1  0 -1 -4 -3 -3
 0 -3 -3 -3  9 -3 -4 -3 -3 -1 -1 -3 -1 -2 -3 -1 -1 -2 -2 -1
-1  1  0  0 -3  5  2 -2  0 -3 -2  1  0 -3 -1  0 -1 -2 -1 -2
-1  0  0  2 -4  2  5 -2  0 -3 -3  1 -2 -3 -1  0 -1 -3 -2 -2
 0 -2  0 -1 -3 -2 -2  6 -2 -4 -4 -2 -3 -3 -2  0 -2 -2 -3 -3
-2  0  1 -1 -3  0  0 -2  8 -3 -3 -1 -2 -1 -2 -1 -2 -2  2 -3
-1 -3 -3 -3 -1 -3 -3 -4 -3  4  2 -3  1  0 -3 -2 -1 -3 -1  3
-1 -2 -3 -4 -1 -2 -3 -4 -3  2  4 -2  2  0 -3 -2 -1 -2 -1  1
-1  2  0 -1 -3  1  1 -2 -1 -3 -2  5 -1 -3 -1  0 -1 -3 -2 -2
-1 -1 -2 -3 -1  0 -2 -3 -2  1  2 -1  5  0 -2 -1 -1 -1 -1  1
-2 -3 -3 -3 -2 -3 -3 -3 -1  0  0 -3  0  6 -4 -2 -2  1  3 -1
-1 -2 -2 -1 -3 -1 -1 -2 -2 -3 -3 -1 -2 -4  7 -1 -1 -4 -3 -2
 1 -1  1  0 -1  0  0  0 -1 -2 -2  0 -1 -2 -1  4  1 -3 -2 -2
 0 -1  0 -1 -1 -1 -1 -2 -2 -1 -1 -1 -1 -2 -1  1  5 -2 -2  0
-3 -3 -4 -4 -2 -2 -3 -2 -2 -3 -2 -3 -1  1 -4 -3 -2 11  2 -3
-2 -2 -2 -3 -2 -1 -2 -3  2 -1 -1 -2 -1  3 -3 -2 -2  2  7 -1
 0 -3 -3 -3 -1 -2 -2 -3 -3  3  1 -2  1 -1 -2 -2  0 -3 -1  4`
    .trim()
    .split('\n')
    .map((r) => r.trim().split(/\s+/).map(Number));
  const AAI = Object.fromEntries([...AA].map((c, i) => [c, i]));
  function score(a, b) {
    const i = AAI[a];
    const j = AAI[b];
    if (i === undefined || j === undefined) return a === b ? 1 : -1;
    return B62[i][j];
  }

  /**
   * Yarı global hizalama (uçlardaki boşluklar cezasız), afin boşluk: açma −10, uzatma −0,5.
   * Dönüş: { pairs: [[i, j], …], score, identity (eşleşen çiftlerde özdeşlik oranı) }
   */
  function alignSequences(A, B, { open = -10, extend = -0.5 } = {}) {
    const n = A.length;
    const m = B.length;
    const W = m + 1;
    const NEG = -1e12;
    const M = new Float64Array((n + 1) * W).fill(NEG);
    const X = new Float64Array((n + 1) * W).fill(NEG); // A harfi boşluğa karşı
    const Y = new Float64Array((n + 1) * W).fill(NEG); // B harfi boşluğa karşı
    const tM = new Uint8Array((n + 1) * W);
    const tX = new Uint8Array((n + 1) * W);
    const tY = new Uint8Array((n + 1) * W);
    M[0] = 0;
    for (let i = 1; i <= n; i++) X[i * W] = 0; // baştaki boşluklar serbest
    for (let j = 1; j <= m; j++) Y[j] = 0;
    const best3 = (a, b, c) => (a >= b && a >= c ? 0 : b >= c ? 1 : 2);
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        const k = i * W + j;
        const d = (i - 1) * W + (j - 1);
        let w = best3(M[d], X[d], Y[d]);
        M[k] = [M[d], X[d], Y[d]][w] + score(A[i - 1], B[j - 1]);
        tM[k] = w;
        const u = (i - 1) * W + j;
        const xo = [M[u] + open, X[u] + extend, Y[u] + open];
        w = best3(xo[0], xo[1], xo[2]);
        X[k] = xo[w];
        tX[k] = w;
        const l = i * W + (j - 1);
        const yo = [M[l] + open, X[l] + open, Y[l] + extend];
        w = best3(yo[0], yo[1], yo[2]);
        Y[k] = yo[w];
        tY[k] = w;
      }
    }
    // Sondaki boşluklar serbest: son satır ya da son sütundaki en iyi hücre
    let bi = n;
    let bj = m;
    let bs = NEG;
    let bstate = 0;
    const consider = (i, j) => {
      const k = i * W + j;
      for (const [s, st] of [[M[k], 0], [X[k], 1], [Y[k], 2]]) {
        if (s > bs) {
          bs = s;
          bi = i;
          bj = j;
          bstate = st;
        }
      }
    };
    for (let j = 0; j <= m; j++) consider(n, j);
    for (let i = 0; i <= n; i++) consider(i, m);

    const pairs = [];
    let i = bi;
    let j = bj;
    let st = bstate;
    while (i > 0 && j > 0) {
      const k = i * W + j;
      if (st === 0) {
        pairs.push([i - 1, j - 1]);
        st = tM[k];
        i--;
        j--;
      } else if (st === 1) {
        st = tX[k];
        i--;
      } else {
        st = tY[k];
        j--;
      }
    }
    pairs.reverse();
    const same = pairs.filter(([a, b]) => A[a] === B[b]).length;
    return { pairs, score: bs, identity: pairs.length ? same / pairs.length : 0 };
  }

  /**
   * İki proteinin Cα eşleşmeleri: her A zinciri için en yüksek puanlı (kullanılmamış) B zinciri seçilir,
   * kapsaması %50, dizi özdeşliği %25'in altındaki zincir çiftleri atlanır.
   */
  function proteinPairs(atomsA, atomsB) {
    const Prot = M3D.Protein;
    const chainsOf = (atoms) => Prot.chains(Prot.residues(atoms)).filter((c) => c.kind === 'protein' && c.residues.length >= 5);
    const CA = chainsOf(atomsA);
    const CB = chainsOf(atomsB);
    if (!CA.length || !CB.length) throw new Error('Çakıştırma için iki yapıda da protein zinciri olmalı.');
    const cands = [];
    for (const a of CA) for (const b of CB) cands.push({ a, b, al: alignSequences(a.sequence, b.sequence) });
    cands.sort((x, y) => y.al.score - x.al.score);
    const usedA = new Set();
    const usedB = new Set();
    const pairs = [];
    const chainPairs = [];
    for (const c of cands) {
      // Anlamlı homoloji: kısa zincirin en az yarısı hizalanmış ve eşleşmelerin ≥ %25'i özdeş olmalı
      const coverage = c.al.pairs.length / Math.min(c.a.sequence.length, c.b.sequence.length);
      if (usedA.has(c.a) || usedB.has(c.b) || c.al.identity < 0.25 || coverage < 0.5 || c.al.pairs.length < 5) continue;
      usedA.add(c.a);
      usedB.add(c.b);
      let n = 0;
      for (const [i, j] of c.al.pairs) {
        const ca = c.a.residues[i].atoms.CA;
        const cb = c.b.residues[j].atoms.CA;
        if (ca && cb) {
          pairs.push([ca, cb]);
          n++;
        }
      }
      chainPairs.push({ a: c.a.chain, b: c.b.chain, n, identity: c.al.identity });
    }
    if (pairs.length < 3) throw new Error('Diziler birbirine benzemiyor (%25 altı özdeşlik); çakıştırılamadı.');
    return { pairs, chainPairs };
  }

  M3D.Align = { superpose, refine, applyTransform, applyPoint, compose, alignSequences, proteinPairs, score };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Align;
})(typeof window !== 'undefined' ? window : globalThis);
