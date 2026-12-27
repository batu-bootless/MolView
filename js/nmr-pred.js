/*
 * Deneysel (kural tabanlı) ¹H ve ¹³C kimyasal kayma kestirimi: kuantum hesabı olmadan, yapının
 * bağ çizgesinden. Klasik toplanır katkı şemaları kullanılır:
 *   ¹³C sp³: Grant–Paul alkan bağıntısı δ = −2,3 + 9,1·Nα + 9,4·Nβ − 2,5·Nγ + 0,3·Nδ, üstüne
 *     hetero atom α/β/γ katkıları; aromatik: 128,5 + ipso/orto/meta/para katkıları; karbonil ve
 *     nitril için tür tabanlı temel değerler.
 *   ¹H: CH₃/CH₂/CH temel değerleri + aynı karbondaki (α) ve komşu karbondaki (β) grup katkıları
 *     (Shoolery düzeni); aromatik 7,26 + orto/meta/para katkıları; aldehit, asit, alken, alkin ve
 *     değişken (OH, NH) protonları için ayrı değerler.
 *
 * Beklenen sapma: ¹H için tipik ±0,3 ppm, ¹³C için ±4 ppm; değişken protonlarda (OH, NH) çok daha
 * geniştir ve bu protonlar "değişken" olarak imlenir. Kuantum perdeleme hesabı varsa o yeğlenir.
 *
 * Saf hesap: DOM yok, ağ yok (tests/unit/nmr-pred.test.js).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const PK = () => M3D.Pka || (typeof require === 'function' ? (require('./pka.js'), M3D.Pka) : null);

  /* ----------------------------------------------------------- çizge yardımı */

  const isH = (a) => a.el === 'H';
  const heavy = (g, i) => g.adj[i].filter((e) => !isH(g.atoms[e.j]));
  /** Atoma bağlı hidrojen sayısı (örtük + açık). */
  const hCount = (g, i) => (g.atoms[i].h || 0) + g.adj[i].filter((e) => isH(g.atoms[e.j])).length;
  const maxOrder = (g, i) => g.adj[i].reduce((m, e) => Math.max(m, e.order), 0);
  const bondTo = (g, i, j) => (g.adj[i].find((e) => e.j === j) || {}).order || 0;

  /** i'den başlayarak ağır atomlar üzerinde bağ uzaklıkları. */
  function dist(g, i) {
    const d = new Array(g.atoms.length).fill(-1);
    d[i] = 0;
    const q = [i];
    while (q.length) {
      const a = q.shift();
      for (const e of g.adj[a]) {
        if (isH(g.atoms[e.j]) || d[e.j] >= 0) continue;
        d[e.j] = d[a] + 1;
        q.push(e.j);
      }
    }
    return d;
  }

  /**
   * Sübstitüent yürüyüşü: i'den başlayarak ağır atomlara bakar. Düz sp³ karbondan ilerlemeyi
   * sürdürür, özel bir gruba (hetero atom, karbonil, aromatik halka, çoklu bağ) varınca o grubu
   * bir kez sayar ve altına inmez — böylece karbonilin oksijeni ikinci kez sayılmaz.
   */
  function subs(g, i, maxDepth = 3) {
    const out = [];
    const seen = new Set([i]);
    let level = [{ j: i, from: -1 }];
    for (let d = 1; d <= maxDepth; d++) {
      const next = [];
      for (const cur of level) {
        for (const e of g.adj[cur.j]) {
          if (isH(g.atoms[e.j]) || seen.has(e.j)) continue;
          seen.add(e.j);
          const name = isNitro(g, e.j) ? 'NO2' : groupOf(g, e.j, cur.j);
          out.push({ j: e.j, name, depth: d });
          if (name === 'C') next.push({ j: e.j, from: cur.j });      // düz karbondan ilerle
        }
      }
      level = next;
      if (!level.length) break;
    }
    return out;
  }

  /** Karbonun türü: 'karbonil' | 'nitril' | 'aromatik' | 'alken' | 'alkin' | 'sp3'. */
  function carbonKind(g, i) {
    const a = g.atoms[i];
    if (a.el !== 'C') return null;
    if (a.arom) return 'aromatik';
    const dbO = g.adj[i].find((e) => e.order === 2 && g.atoms[e.j].el === 'O');
    if (dbO) return 'karbonil';
    if (g.adj[i].some((e) => e.order === 3 && g.atoms[e.j].el === 'N')) return 'nitril';
    const m = maxOrder(g, i);
    if (m === 3) return 'alkin';
    if (m === 2) return 'alken';
    return 'sp3';
  }

  /** Karbonil alt türü: aldehit, keton, asit, ester, amit, asit klorürü, anhidrit. */
  function carbonylKind(g, i) {
    const nb = heavy(g, i).filter((e) => !(e.order === 2 && g.atoms[e.j].el === 'O'));
    const els = nb.map((e) => g.atoms[e.j].el);
    const hs = hCount(g, i);
    if (els.includes('N')) return 'amit';
    if (els.includes('Cl') || els.includes('Br')) return 'asit klorürü';
    const o = nb.filter((e) => g.atoms[e.j].el === 'O');
    if (o.length) {
      const j = o[0].j;
      const other = heavy(g, j).filter((e) => e.j !== i);
      if (!other.length && hCount(g, j) > 0) return 'asit';
      if (other.length && g.atoms[other[0].j].el === 'C' && carbonKind(g, other[0].j) === 'karbonil') return 'anhidrit';
      return 'ester';
    }
    if (hs > 0) return 'aldehit';
    return 'keton';
  }

  const CARBONYL = new Set(['C=O', 'CHO', 'COOH', 'COOR', 'CONR']);

  const CO_BASE = { aldehit: 192.5, keton: 206.0, asit: 178.0, ester: 171.0, amit: 172.0, 'asit klorürü': 170.0, anhidrit: 167.0 };

  /** Bir karbona bağlı grubun adı (katkı tablolarında kullanılır). */
  function groupOf(g, i, from) {
    const a = g.atoms[i];
    if (a.el === 'O') {
      const nb = heavy(g, i).filter((e) => e.j !== from);
      if (!nb.length) return hCount(g, i) ? 'OH' : 'O-';
      const j = nb[0].j;
      if (carbonKind(g, j) === 'karbonil') return 'OC=O';
      return 'OR';
    }
    if (a.el === 'N') {
      const nb = heavy(g, i).filter((e) => e.j !== from);
      if (nb.some((e) => carbonKind(g, e.j) === 'karbonil')) return 'NC=O';
      if (maxOrder(g, i) === 2 && a.charge > 0) return 'NO2';
      return 'NR2';
    }
    if (a.el === 'S') return 'SR';
    if (['F', 'Cl', 'Br', 'I'].includes(a.el)) return a.el;
    if (a.el === 'C') {
      const k = carbonKind(g, i);
      if (k === 'karbonil') {
        const sub = carbonylKind(g, i);
        return sub === 'aldehit' ? 'CHO' : sub === 'asit' ? 'COOH' : sub === 'ester' || sub === 'anhidrit' ? 'COOR'
          : sub === 'amit' ? 'CONR' : 'C=O';
      }
      if (k === 'nitril') return 'CN';
      if (k === 'aromatik') return 'Ar';
      if (k === 'alken') return 'C=C';
      if (k === 'alkin') return 'C#C';
      return 'C';
    }
    return a.el;
  }

  /** Nitro grubu: azotun iki oksijeni. */
  const isNitro = (g, i) => g.atoms[i].el === 'N' && heavy(g, i).filter((e) => g.atoms[e.j].el === 'O').length === 2;

  /* ----------------------------------------------------------------- ¹³C */

  // Hetero atom ve grup katkıları: [α, β, γ]
  const C_SUB = {
    OH: [48, 10, -5], OR: [58, 8, -4], 'OC=O': [51, 6, -3], 'O-': [52, 9, -4],
    NR2: [29, 11, -5], 'NC=O': [25, 8, -4], NO2: [62, 4, -5],
    F: [68, 9, -4], Cl: [31, 11, -4], Br: [20, 11, -3], I: [-6, 11, -1],
    SR: [11, 12, -4], CN: [3, 2, -3], Ar: [23, 9, -2], 'C=C': [20, 7, -2], 'C#C': [4, 6, -2],
    'C=O': [30, 1, -2], CHO: [31, 0, -2], COOH: [21, 3, -2], COOR: [20, 3, -2], CONR: [22, 3, -2],
  };
  // Aromatik halkada yer katkıları: [ipso, orto, meta, para]
  const AR_SUB = {
    OH: [26.6, -12.7, 1.6, -7.3], OR: [31.4, -14.4, 1.0, -7.7], 'OC=O': [22.4, -7.1, 0.4, -3.2],
    NR2: [18.0, -13.3, 0.9, -9.8], 'NC=O': [9.7, -8.1, 0.2, -4.4], NO2: [19.9, -4.9, 0.9, 6.1],
    F: [34.8, -12.9, 1.4, -4.5], Cl: [6.3, 0.4, 1.4, -1.9], Br: [-5.4, 3.3, 2.2, -1.0], I: [-34.1, 8.9, 1.6, -1.1],
    SR: [9.9, -2.0, 0.1, -3.7], 'C=O': [9.1, 0.1, 0.0, 4.2], CN: [-16.0, 3.6, 0.6, 4.3],
    CHO: [8.2, 1.2, 0.6, 5.8], COOH: [2.1, 1.5, 0.0, 5.1], COOR: [2.0, 1.2, -0.1, 4.3], CONR: [5.0, -1.2, 0.1, 3.4],
    C: [9.2, 0.7, -0.1, -3.0], Ar: [13.0, -1.1, 0.5, -1.0], 'C=C': [8.9, -2.3, -0.1, -0.8], 'C#C': [-6.1, 3.8, 0.4, -0.2],
  };

  /** Aromatik karbon: 128,5 + halkadaki yerleştiricilerin katkıları. */
  function aromaticC(g, i) {
    let d = 128.5;
    const dd = dist(g, i);
    for (let j = 0; j < g.atoms.length; j++) {
      if (j === i || isH(g.atoms[j])) continue;
      const ring = g.atoms[j].arom;
      if (ring) continue;                                    // halka atomu değil, yerleştirici arıyoruz
      const att = heavy(g, j).find((e) => g.atoms[e.j].arom);
      if (!att) continue;                                    // halkaya bağlı değil
      const pos = dd[att.j];                                 // halkada kaçıncı komşu
      if (pos > 3) continue;
      const name = isNitro(g, j) ? 'NO2' : groupOf(g, j, att.j);
      const t = AR_SUB[name] || AR_SUB[g.atoms[j].el] || null;
      if (!t) continue;
      d += t[pos] ?? 0;
    }
    return d;
  }

  // Aynı karbondaki elektronegatif yerleştiriciler toplanır katkıyı aşırı sayar: çift başına düzeltme
  const PAIR = new Set(['F', 'Cl', 'Br', 'I', 'OH', 'OR', 'OC=O', 'O-']);
  const pairCount = (list) => {
    const k = list.filter((x) => x.depth === 1 && PAIR.has(x.name)).length;
    return (k * (k - 1)) / 2;
  };

  /** sp³ karbon: Grant–Paul + hetero atom katkıları. */
  function sp3C(g, i) {
    const list = subs(g, i, 4);
    const n = [0, 0, 0, 0, 0];
    for (const x of list) if (x.name === 'C' && x.depth <= 4) n[x.depth]++;
    let d = -2.3 + 9.1 * n[1] + 9.4 * n[2] - 2.5 * n[3] + 0.3 * n[4];
    for (const x of list) {
      if (x.name === 'C' || x.depth > 3) continue;
      const t = C_SUB[x.name];
      if (t) d += t[x.depth - 1];
    }
    d += C_PAIR * pairCount(list);
    return d;
  }

  /** Alken karbonu: 123 + yerleştirici etkileri. */
  function alkeneC(g, i) {
    const partner = g.adj[i].find((e) => e.order === 2 && g.atoms[e.j].el === 'C');
    let d = 123.3;
    for (const e of heavy(g, i)) {
      if (partner && e.j === partner.j) continue;
      const name = groupOf(g, e.j, i);
      d += name === 'C' ? 10.6 : name === 'OR' || name === 'OH' ? 29 : name === 'Ar' ? 12 : name === 'C=O' ? 6 : 2;
    }
    if (partner) {
      for (const e of heavy(g, partner.j)) {
        if (e.j === i) continue;
        const name = groupOf(g, e.j, partner.j);
        d += name === 'C' ? -7.9 : name === 'OR' || name === 'OH' ? -39 : name === 'Ar' ? -11 : CARBONYL.has(name) ? 6 : -1;
      }
    }
    return d;
  }

  /** Bir karbonun ¹³C kayması. */
  function shiftC(g, i) {
    const kind = carbonKind(g, i);
    if (kind === 'karbonil') {
      const sub = carbonylKind(g, i);
      let d = CO_BASE[sub] ?? 200;
      if (sub === 'keton' && heavy(g, i).some((e) => g.atoms[e.j].arom)) d -= 8;      // aril keton
      if (sub === 'aldehit' && heavy(g, i).some((e) => g.atoms[e.j].arom)) d -= 0.5;
      return { shift: d, kind: sub };
    }
    if (kind === 'nitril') return { shift: 118.5, kind };
    if (kind === 'aromatik') return { shift: aromaticC(g, i), kind };
    if (kind === 'alken') return { shift: alkeneC(g, i), kind };
    if (kind === 'alkin') return { shift: 72 + 4 * heavy(g, i).length, kind };
    return { shift: sp3C(g, i), kind };
  }

  /* ------------------------------------------------------------------ ¹H */

  const H_BASE = { 3: 0.86, 2: 1.26, 1: 1.50 };                 // CH₃ / CH₂ / CH (alkan)
  const BETA = 0.15;                                            // komşu karbondaki grubun payı
  const H_PAIR = -0.28;                                         // aynı karbondaki ikinci/üçüncü elektronegatif grup
  const C_PAIR = -4.5;                                          // aynı karbondaki çiftler için ¹³C düzeltmesi
  // Aynı karbondaki grup katkıları (α); komşu karbonda 0,3 katıyla uygulanır
  const H_SUB = {
    OH: 2.3, OR: 2.4, 'OC=O': 3.1, 'O-': 2.4, NR2: 1.6, 'NC=O': 2.1, NO2: 3.2,
    F: 3.2, Cl: 2.2, Br: 2.0, I: 1.8, SR: 1.2, 'C=O': 1.1, CN: 1.1, Ar: 1.6, 'C=C': 0.8, 'C#C': 0.9,
    CHO: 1.2, COOH: 1.1, COOR: 1.1, CONR: 1.0,
  };
  // Aromatik halkada: [orto, meta, para]
  const AR_H = {
    OH: [-0.56, -0.12, -0.45], OR: [-0.48, -0.09, -0.44], 'OC=O': [-0.25, 0.03, -0.13],
    NR2: [-0.75, -0.25, -0.65], 'NC=O': [0.12, -0.07, -0.28], NO2: [0.95, 0.26, 0.38],
    F: [-0.26, 0.0, -0.20], Cl: [0.02, -0.06, -0.04], Br: [0.22, -0.13, -0.03], I: [0.40, -0.26, -0.03],
    SR: [-0.08, -0.10, -0.24], 'C=O': [0.62, 0.14, 0.21], CN: [0.36, 0.18, 0.28],
    CHO: [0.58, 0.21, 0.27], COOH: [0.80, 0.14, 0.20], COOR: [0.74, 0.07, 0.20], CONR: [0.50, 0.10, 0.10],
    C: [-0.17, -0.09, -0.18], Ar: [0.18, 0.0, 0.08], 'C=C': [0.06, -0.03, -0.10], 'C#C': [0.15, -0.02, -0.01],
  };

  /** Aromatik CH protonu. */
  function aromaticH(g, i) {
    let d = 7.26;
    const dd = dist(g, i);
    for (let j = 0; j < g.atoms.length; j++) {
      if (j === i || isH(g.atoms[j]) || g.atoms[j].arom) continue;
      const att = heavy(g, j).find((e) => g.atoms[e.j].arom);
      if (!att) continue;
      const pos = dd[att.j];
      if (!(pos >= 1 && pos <= 3)) continue;
      const name = isNitro(g, j) ? 'NO2' : groupOf(g, j, att.j);
      const t = AR_H[name] || AR_H[g.atoms[j].el];
      if (t) d += t[pos - 1];
    }
    return d;
  }

  /** Bir ağır atoma bağlı hidrojenlerin kayması. */
  function shiftH(g, i) {
    const a = g.atoms[i];
    const n = hCount(g, i);
    if (!n) return null;
    if (a.el === 'O') {
      const ar = heavy(g, i).some((e) => g.atoms[e.j].arom);
      const acid = heavy(g, i).some((e) => carbonKind(g, e.j) === 'karbonil');
      if (acid) return { shift: 11.5, n, kind: 'asit', variable: true };
      return { shift: ar ? 5.5 : 2.2, n, kind: ar ? 'fenol' : 'alkol', variable: true };
    }
    if (a.el === 'N') {
      const amide = heavy(g, i).some((e) => carbonKind(g, e.j) === 'karbonil');
      return { shift: amide ? 7.0 : 1.6, n, kind: amide ? 'amit' : 'amin', variable: true };
    }
    if (a.el !== 'C') return { shift: 3.0, n, kind: a.el, variable: true };
    const kind = carbonKind(g, i);
    if (kind === 'aromatik') return { shift: aromaticH(g, i), n, kind: 'aromatik' };
    if (kind === 'karbonil') return { shift: carbonylKind(g, i) === 'aldehit' && heavy(g, i).some((e) => g.atoms[e.j].arom) ? 10.0 : 9.8, n, kind: 'aldehit' };
    if (kind === 'alkin') return { shift: 2.4, n, kind: 'alkin' };
    if (kind === 'alken') {
      let d = 5.28;
      for (const e of heavy(g, i)) {
        const name = groupOf(g, e.j, i);
        d += name === 'Ar' ? 0.4 : CARBONYL.has(name) ? 0.5 : name === 'OR' ? -0.6 : 0.1;
      }
      return { shift: d, n, kind: 'alken' };
    }
    let d = H_BASE[Math.min(3, Math.max(1, 4 - heavy(g, i).length))] ?? 1.3;
    const list2 = subs(g, i, 2);
    d += H_PAIR * pairCount(list2);
    for (const x of list2) {
      if (x.name === 'C') continue;                              // alkan temel değerinde var
      const t = H_SUB[x.name];
      if (t == null) continue;
      d += x.depth === 1 ? t : BETA * t;                         // komşu karbondaki grup zayıf etkir
    }
    return { shift: d, n, kind: 'sp3' };
  }

  /* --------------------------------------------------------------- kestirim */

  /** Eşdeğer atomları (aynı çevre) tek sinyalde toplar: bağ çevresi imzasıyla. */
  function signature(g, i, depth = 4) {
    const seen = new Map([[i, 0]]);
    let level = [i];
    const parts = [];
    for (let d = 0; d <= depth; d++) {
      const tags = level.map((k) => `${g.atoms[k].el}${g.atoms[k].arom ? 'a' : ''}${hCount(g, k)}${g.atoms[k].charge || ''}`).sort();
      parts.push(tags.join(','));
      const next = [];
      for (const k of level) {
        for (const e of g.adj[k]) {
          if (isH(g.atoms[e.j]) || seen.has(e.j)) continue;
          seen.set(e.j, d + 1);
          next.push(e.j);
        }
      }
      level = next;
      if (!level.length) break;
    }
    return parts.join('|');
  }

  /**
   * Yapının ¹H ya da ¹³C kayma kestirimi.
   *   predict(g, { nucleus: '1H' | '13C' }) → [{ shift, atoms, n, kind, label, variable }]
   * atoms: sinyale katkı veren ağır atomların sıraları (0 tabanlı).
   */
  function predict(g, o = {}) {
    const nuc = String(o.nucleus || '1H').toUpperCase().replace(/\s/g, '');
    const carbon = nuc.includes('C');
    const groups = new Map();
    for (let i = 0; i < g.atoms.length; i++) {
      const a = g.atoms[i];
      if (isH(a)) continue;
      let r = null;
      if (carbon) {
        if (a.el !== 'C') continue;
        const s = shiftC(g, i);
        r = { shift: s.shift, n: 1, kind: s.kind, variable: false };
      } else {
        r = shiftH(g, i);
        if (!r) continue;
      }
      const key = `${signature(g, i)}#${carbon ? 'C' : 'H'}`;
      const prev = groups.get(key);
      if (prev) { prev.atoms.push(i); prev.n += r.n; continue; }
      groups.set(key, { shift: r.shift, atoms: [i], n: r.n, kind: r.kind, variable: !!r.variable });
    }
    const out = [...groups.values()].map((x) => ({
      ...x,
      shift: Math.round(x.shift * 100) / 100,
      label: `${g.atoms[x.atoms[0]].el}${x.atoms[0] + 1}${x.atoms.length > 1 ? ` ×${x.atoms.length}` : ''}`,
    }));
    out.sort((a, b) => b.shift - a.shift);
    return out;
  }

  /** Mol dosyasından doğrudan kestirim. */
  function fromMol(mol, o = {}) {
    const P = PK();
    if (!P) throw new Error('Yapı çözümleyicisi yok');
    return predict(P.graph(mol), o);
  }

  /** Kestirimin tipik sapması (ppm): puanlamada hoşgörü olarak kullanılır. */
  const TOL = { '1H': 0.3, '13C': 4.0 };
  const tolOf = (nuc) => (String(nuc).includes('C') ? TOL['13C'] : TOL['1H']);

  const api = { predict, fromMol, subs, pairCount, shiftC, shiftH, carbonKind, carbonylKind, groupOf, aromaticC, aromaticH, sp3C, alkeneC, signature, dist, hCount, CO_BASE, C_SUB, AR_SUB, H_SUB, AR_H, H_BASE, TOL, tolOf };
  M3D.NmrPred = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
