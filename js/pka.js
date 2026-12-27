/*
 * pKa, protonasyon durumu ve mikro-tür dağılımı (saf hesap, DOM yok).
 *
 *   graph(molblock)                     → { atoms:[{el,x,y,z,charge,h,arom,ring}], bonds:[{a,b,order}], adj }
 *   sites(g)                            → [{ i, kind:'asit'|'baz', group, pka, base, shifts:[{by,d}], label }]
 *   curve(sites, {from,to,step})        → { pH:[], charge:[], species:[{q,name,f:[]}] }
 *   micro(sites, pH, {max})             → [{ state:[0|1…], q, f, label }]   (mikro-tür payları)
 *   dominant(sites, pH)                 → en yüksek paylı mikro-tür
 *   netCharge(sites, pH)                → ortalama yük
 *   pI(sites)                           → yükün sıfırlandığı pH (yoksa null)
 *   fraction(site, pH)                  → tek merkezin iyonlaşmış payı
 *   logD(logP, sites, pH)               → dağılma katsayısı kestirimi
 *   cyclePka({gAH, gA, gH, T, ref})     → termodinamik döngüden pKa (mutlak ya da bağıl)
 *
 * Kural tabanlı kestirim: her iyonlaşabilir grubun temel pKa'sı vardır; komşulardaki çekici ve
 * verici gruplar bağ uzaklığına göre sönümlenen katkılarla bu değeri kaydırır (Hammett–Taft
 * yaklaşımı). Kestirim ±1 pKa düzeyinde doğruluk için tasarlanmıştır; kesin değer için
 * cyclePka ile kuantum kimyası döngüsü kullanılır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const R_KCAL = 0.0019872041;                 // kcal/(mol·K)
  const HARTREE_KCAL = 627.509474;
  const LN10 = Math.LN10;

  /* ---------------- Yapı ---------------- */

  const VALENCE = { H: 1, B: 3, C: 4, N: 3, O: 2, F: 1, Si: 4, P: 3, S: 2, Cl: 1, Se: 2, Br: 1, I: 1 };

  /** Mol dosyasından çizge: örtük hidrojen sayısı, halka ve aromatiklik algılanır. */
  function graph(mol) {
    const lines = String(mol).split(/\r?\n/);
    if (lines.length < 4) throw new Error('Yapı okunamadı.');
    const counts = lines[3] || '';
    const na = parseInt(counts.slice(0, 3), 10);
    const nb = parseInt(counts.slice(3, 6), 10);
    if (!(na > 0)) throw new Error('Yapıda atom yok.');
    const atoms = [];
    for (let i = 0; i < na; i++) {
      const l = lines[4 + i] || '';
      atoms.push({ x: parseFloat(l.slice(0, 10)) || 0, y: parseFloat(l.slice(10, 20)) || 0, z: parseFloat(l.slice(20, 30)) || 0, el: (l.slice(31, 34).trim() || 'C'), charge: 0, h: 0, arom: false, ring: 0 });
    }
    const bonds = [];
    for (let i = 0; i < nb; i++) {
      const l = lines[4 + na + i] || '';
      const a = parseInt(l.slice(0, 3), 10) - 1;
      const b = parseInt(l.slice(3, 6), 10) - 1;
      let order = parseInt(l.slice(6, 9), 10) || 1;
      if (order === 4) order = 1.5;
      if (a >= 0 && b >= 0 && a < na && b < na) bonds.push({ a, b, order });
    }
    for (const l of lines) {                                   // M  CHG satırları
      const m = /^M {2}CHG\s+(\d+)(.*)$/.exec(l);
      if (!m) continue;
      const parts = m[2].trim().split(/\s+/).map(Number);
      for (let i = 0; i + 1 < parts.length; i += 2) if (atoms[parts[i] - 1]) atoms[parts[i] - 1].charge = parts[i + 1];
    }
    return finish({ atoms, bonds });
  }

  /** Komşuluk, örtük H, halka ve aromatiklik. */
  function finish(g) {
    const n = g.atoms.length;
    const adj = Array.from({ length: n }, () => []);
    for (const b of g.bonds) { adj[b.a].push({ j: b.b, order: b.order, bond: b }); adj[b.b].push({ j: b.a, order: b.order, bond: b }); }
    g.adj = adj;
    for (let i = 0; i < n; i++) {
      const a = g.atoms[i];
      if (a.el === 'H') { a.h = 0; continue; }
      const sum = adj[i].reduce((s, e) => s + e.order, 0);
      const v = VALENCE[a.el];
      if (v == null) { a.h = 0; continue; }
      const chg = a.charge || 0;
      const want = a.el === 'N' && chg > 0 ? 4 : a.el === 'O' && chg > 0 ? 3 : v + (a.el === 'C' ? 0 : chg > 0 ? chg : chg);
      a.h = Math.max(0, Math.round((a.el === 'C' ? v : want) - sum));
      if (chg < 0 && (a.el === 'O' || a.el === 'S' || a.el === 'N')) a.h = Math.max(0, a.h + chg);
    }
    for (let i = 0; i < n; i++) {                              // yüksüz yazılmış nitro: O'ya H eklenmez
      const a = g.atoms[i];
      if (a.el !== 'O' || a.h !== 1) continue;
      const nb = adj[i].filter((e) => g.atoms[e.j].el !== 'H');
      if (nb.length !== 1) continue;
      const j = nb[0].j;
      if (g.atoms[j].el === 'N' && adj[j].filter((e) => g.atoms[e.j].el === 'O').length >= 2) { a.h = 0; a.charge = -1; }
    }
    rings(g);
    return g;
  }

  /** Halka algılama: her bağ geçici olarak kaldırılıp uçları arasındaki en kısa yol aranır. */
  function rings(g) {
    const n = g.atoms.length;
    const heavy = (i) => g.atoms[i].el !== 'H';
    const nb = Array.from({ length: n }, (_, i) => g.adj[i].filter((e) => heavy(e.j)).map((e) => e.j));
    const found = new Map();
    for (const b of g.bonds) {
      const { a, b: c } = b;
      if (!heavy(a) || !heavy(c)) continue;
      const prev = new Map([[a, -1]]);
      const q = [a];
      let hit = false;
      while (q.length && !hit) {
        const u = q.shift();
        for (const v of nb[u]) {
          if (u === a && v === c) continue;                    // kaldırılan bağ
          if (v === c && u === a) continue;
          if (prev.has(v)) continue;
          prev.set(v, u);
          if (v === c) { hit = true; break; }
          q.push(v);
        }
      }
      if (!hit) continue;
      const path = [c];
      let x = c;
      while (x !== a) { x = prev.get(x); path.push(x); }
      if (path.length < 3 || path.length > 8) continue;
      const key = [...path].sort((p2, r) => p2 - r).join(',');
      if (!found.has(key)) found.set(key, path);
    }
    g.rings = [...found.values()];
    for (const r of g.rings) for (const i of r) g.atoms[i].ring++;
    // Aromatiklik: 5 ya da 6 üyeli halkada kaba Hückel sayımı
    for (const r of g.rings) {
      if (r.length !== 5 && r.length !== 6) continue;
      let pi = 0; let ok = true;
      for (const i of r) {
        const a = g.atoms[i];
        const inRingDouble = g.adj[i].some((e) => e.order === 2 && r.includes(e.j));
        const exoDouble = g.adj[i].some((e) => e.order === 2 && !r.includes(e.j));
        if (inRingDouble) pi += 1;
        else if (a.el === 'N' || a.el === 'O' || a.el === 'S') pi += 2;
        else if (exoDouble) pi += 0;
        else ok = false;
      }
      if (ok && (pi === 6 || pi === 10)) for (const i of r) g.atoms[i].arom = true;
    }
  }

  const el = (g, i) => g.atoms[i].el;
  const nbrs = (g, i) => g.adj[i].map((e) => e.j);
  const heavyNbrs = (g, i) => g.adj[i].filter((e) => el(g, e.j) !== 'H').map((e) => e.j);
  const bondTo = (g, i, j) => (g.adj[i].find((e) => e.j === j) || {}).order || 0;
  const hCount = (g, i) => g.atoms[i].h + g.adj[i].filter((e) => el(g, e.j) === 'H').length;
  const hasDoubleTo = (g, i, elm) => g.adj[i].some((e) => e.order === 2 && el(g, e.j) === elm);

  /* ---------------- İyonlaşabilir merkezler ---------------- */

  // Temel pKa değerleri (sulu ortam, 25 °C). Asitlerde kendi pKa'sı, bazlarda eşlenik asidin pKa'sı.
  const BASE = {
    'sülfonik asit': -2.6, 'sülfinik asit': 2.0, 'fosfonik asit': 2.1, 'fosforik ester': 1.6,
    'karboksilik asit': 4.76, 'formik asit': 3.75, 'aromatik karboksilik asit': 4.20, 'tetrazol': 4.9, 'hidroksamik asit': 9.0,
    fenol: 9.99, 'aromatik tiyol': 6.6, tiyol: 10.5, 'sülfonamit': 10.1, imit: 9.5, 'alkol': 15.5,
    'birincil amin': 10.70, 'ikincil amin': 10.75, 'üçüncül amin': 9.80, anilin: 4.60,
    amidin: 12.4, guanidin: 13.6, piridin: 5.2, imidazol: 7.0, 'tiyazol': 2.5, 'oksazol': 0.8,
    'triazol': 2.4, 'pirimidin': 1.3, 'azol NH': 14.2, 'nitril': -10, 'amit': -0.5,
  };

  /* --- Sübstitüent sabitleri ---
   * Aromatik halkaya bağlı merkezlerde Hammett (σ_meta / σ_para, orto için σ_para kullanılır),
   * alifatik zincirlerde Taft benzeri σ* değerleri bağ uzaklığına göre sönümlenerek toplanır.
   */
  const HAMMETT = {                                   // [σ_meta, σ_para, σ⁻_para]
    NO2: [0.71, 0.78, 1.27], CN: [0.56, 0.66, 1.00], CF3: [0.43, 0.54, 0.65], SO2: [0.60, 0.72, 1.13], CO: [0.38, 0.50, 0.84],
    COOH: [0.37, 0.45, 0.77], 'COO-': [-0.10, 0.00, 0.00], F: [0.34, 0.06, -0.03], Cl: [0.37, 0.23, 0.19], Br: [0.39, 0.23, 0.25], I: [0.35, 0.18, 0.27],
    OH: [0.12, -0.37, -0.37], OR: [0.12, -0.27, -0.26], NH2: [-0.16, -0.66, -0.15], NR2: [-0.21, -0.83, -0.12], NHCO: [0.21, 0.00, 0.00],
    alkil: [-0.07, -0.17, -0.17], aril: [0.06, -0.01, 0.02], S: [0.15, 0.00, 0.00], azaN: [0.62, 0.62, 0.62], 'N+': [0.88, 0.82, 1.00],
    'O-': [-0.47, -0.81, -0.81],
  };
  // Orto konum: iç hidrojen bağı ve yakınlık etkisi ayrı ölçülür
  const ORTHO = {
    NO2: 1.24, CN: 0.90, CF3: 0.90, SO2: 1.00, CO: 0.90, COOH: 0.95, 'COO-': -0.30,
    F: 0.54, Cl: 0.68, Br: 0.70, I: 0.70, OH: 1.20, OR: 0.70, NH2: 0.20, NR2: 0.15,
    NHCO: 0.30, alkil: 0.00, aril: 0.20, S: 0.40, azaN: 0.90, 'N+': 1.20, 'O-': -0.80,
  };
  const TAFT = {                                      // alifatik σ* (alfa karbonda tam etkili)
    F: 2.60, Cl: 2.26, Br: 2.20, I: 1.80, OH: 0.95, OR: 0.95, NH2: 0.60, NR2: 0.55, NHCO: 0.55,
    CO: 1.05, COOH: 0.95, CN: 1.95, NO2: 2.60, SO2: 1.90, S: 0.60, aril: 0.30, alkil: 0.00,
    'N+': 2.30, 'O-': -0.60, 'COO-': 0.55,
  };
  const GROUPED = new Set(['COOH', 'COO-', 'CO', 'NO2', 'SO2', 'CN']);   // CF3'te halojenler tek tek sayılır
  const DECAY = 0.45;                                 // alifatik zincirde her ek bağda sönüm
  const SAT = 0.78;                                   // çok sübstitüentte doygunluk üssü

  // Grup duyarlılıkları: aromatik halkada Hammett ρ, zincirde Taft ρ*
  const RHO_AR = {
    'aromatik karboksilik asit': 1.00, fenol: 2.11, 'aromatik tiyol': 2.20, anilin: 2.89,
    piridin: 5.90, pirimidin: 5.90, imidazol: 2.50, tiyazol: 2.50, oksazol: 2.50, triazol: 2.50,
    'azol NH': 3.00, tetrazol: 1.20, 'karboksilik asit': 1.00, 'sülfonamit': 1.20, imit: 1.20,
  };
  const RHO_AL = {
    'karboksilik asit': 1.00, 'formik asit': 1.00, 'aromatik karboksilik asit': 0.80, fenol: 1.20, alkol: 1.30, tiyol: 1.20,
    'aromatik tiyol': 1.00, 'sülfonamit': 0.90, imit: 0.90, 'azol NH': 0.90, tetrazol: 0.60,
    'hidroksamik asit': 0.90, 'sülfonik asit': 0.40, 'sülfinik asit': 0.60, 'fosfonik asit': 0.60, 'fosforik ester': 0.50,
    'birincil amin': 1.80, 'ikincil amin': 1.80, 'üçüncül amin': 1.80, anilin: 1.40, amidin: 1.10, guanidin: 1.00,
    piridin: 1.60, imidazol: 1.40, tiyazol: 1.20, oksazol: 1.20, triazol: 1.20, pirimidin: 1.20,
  };

  /** Bir sübstitüentin türü: ilk atomuna ve çevresine bakılır. */
  function kindOf(g, j, from) {
    const a = g.atoms[j];
    const nb = g.adj[j].filter((e) => e.j !== from);
    const oxy = nb.filter((e) => el(g, e.j) === 'O');
    if (a.el === 'F' || a.el === 'Cl' || a.el === 'Br' || a.el === 'I') return a.el;
    if (a.el === 'N') {
      if (a.charge > 0) return 'N+';
      if (oxy.length >= 2) return 'NO2';
      if (nb.some((e) => el(g, e.j) === 'C' && hasDoubleTo(g, e.j, 'O'))) return 'NHCO';
      const alk = nb.filter((e) => el(g, e.j) !== 'H').length;
      return alk >= 1 ? 'NR2' : 'NH2';
    }
    if (a.el === 'O') {
      if (a.charge < 0) return 'O-';
      return nb.some((e) => el(g, e.j) !== 'H') ? 'OR' : 'OH';
    }
    if (a.el === 'S') return oxy.length >= 2 ? 'SO2' : 'S';
    if (a.el === 'C') {
      if (g.adj[j].some((e) => e.order === 3)) return 'CN';
      const halo = nb.filter((e) => ['F', 'Cl', 'Br', 'I'].includes(el(g, e.j))).length;
      if (halo >= 3) return 'CF3';
      if (hasDoubleTo(g, j, 'O')) {
        const oh = nb.some((e) => el(g, e.j) === 'O' && hCount(g, e.j) > 0);
        const om = nb.some((e) => el(g, e.j) === 'O' && g.atoms[e.j].charge < 0);
        return om ? 'COO-' : oh ? 'COOH' : 'CO';
      }
      if (a.arom) return 'aril';
      return 'alkil';
    }
    if (a.el === 'P') return 'SO2';
    return 'alkil';
  }

  /** İki halka atomu arasındaki halka içi en kısa uzaklık (orto 1, meta 2, para 3). */
  function ringGap(g, ring, i, j) {
    const n = ring.length;
    const a = ring.indexOf(i);
    const b = ring.indexOf(j);
    if (a < 0 || b < 0) return null;
    // halka sırasını bağlardan kur
    const order = [ring[0]];
    const left = new Set(ring.slice(1));
    while (left.size) {
      const last = order[order.length - 1];
      const nxt = [...left].find((x) => bondTo(g, last, x));
      if (nxt == null) break;
      order.push(nxt);
      left.delete(nxt);
    }
    const ia = order.indexOf(i);
    const ib = order.indexOf(j);
    if (ia < 0 || ib < 0) return Math.min(Math.abs(a - b), n - Math.abs(a - b));
    const d = Math.abs(ia - ib);
    return Math.min(d, order.length - d);
  }

  /** Halkaya bağlı merkez: halkadaki sübstitüentlerin Hammett toplamı (rezonansta σ⁻). */
  function hammettSum(g, siteAtom, attach, resonance = false, override = null, skipAza = false) {
    const ring = ringOf(g, attach);
    if (!ring) return 0;
    let sum = 0;
    for (const r of ring) {
      if (r === attach) continue;
      const gap = ringGap(g, ring, attach, r) || 0;
      const meta = gap === 2;
      if (el(g, r) === 'N' && g.atoms[r].arom) {            // halkadaki azot bir sübstitüent gibi çeker
        if (!skipAza) sum += HAMMETT.azaN[meta ? 0 : 1] * (gap === 1 ? 1.1 : 1);
        continue;
      }
      for (const e of g.adj[r]) {
        if (ring.includes(e.j) || el(g, e.j) === 'H' || e.j === siteAtom) continue;
        const k = (override && override.get(e.j)) || kindOf(g, e.j, r);
        const pair = HAMMETT[k];
        if (!pair) continue;
        if (gap === 1 && ORTHO[k] != null) sum += ORTHO[k];
        else sum += meta ? pair[0] : resonance && pair[2] != null ? pair[2] : pair[1];
      }
    }
    return sum;
  }

  /** Zincirdeki çekici/verici etkilerin uzaklıkla sönümlenen toplamı (alfa konum tam etkili). */
  function taftSum(g, siteAtom, own, override = null) {
    const seen = new Set([siteAtom, ...own]);
    let front = [...new Set([siteAtom, ...own])].map((i) => ({ i, d: 0 }));
    const visit = [];
    while (front.length) {
      const next = [];
      for (const { i, d } of front) {
        for (const e of g.adj[i]) {
          if (seen.has(e.j) || el(g, e.j) === 'H') continue;
          seen.add(e.j);
          visit.push({ i: e.j, d: d + 1, from: i });
          if (d + 1 <= 5) next.push({ i: e.j, d: d + 1 });
        }
      }
      front = next;
    }
    let sum = 0;
    const eaten = new Set();                           // grubu özetleyen atomun uçları bir daha sayılmaz
    for (const { i, d, from } of visit) {
      const k = (override && override.get(i)) || kindOf(g, i, from);
      if (GROUPED.has(k)) {
        for (const e of g.adj[i]) {
          if (e.j === from || el(g, e.j) === 'H') continue;
          if (heavyNbrs(g, e.j).length <= 1) eaten.add(e.j);
        }
      }
      if (eaten.has(i)) continue;
      const s0 = TAFT[k];
      if (s0 == null) continue;
      sum += s0 * DECAY ** Math.max(0, d - 2);          // alfa karbonun sübstitüenti tam etkili
    }
    return sum;
  }

  const satur = (x) => (x >= 0 ? x ** SAT : -((-x) ** SAT));

  /** Bir atomun içinde bulunduğu halkanın element kümesi. */
  const ringOf = (g, i) => (g.rings || []).find((r) => r.includes(i)) || null;

  /**
   * Molekülün iyonlaşabilir merkezleri. İki geçiş yapılır: ilkinde bütün gruplar nötr sayılır,
   * ikincisinde her merkez, kendi pKa'sındaki pH'ta yüklü olan öteki merkezlerin etkisini görür
   * (amino asitlerdeki iç yük etkileşimi böyle gelir).
   */
  function sites(g) {
    const first = scan(g, null);
    const over = new Map();
    for (const s of first) {
      if (s.kind === 'baz') over.set(s.i, 'N+');                 // kendi pKa'sının altında protonludur
      else if (s.group.includes('karboksilik')) {
        const c = heavyNbrs(g, s.i).find((x) => el(g, x) === 'C');
        if (c != null) over.set(c, 'COO-');
      } else over.set(s.i, 'O-');
    }
    const out = scan(g, (self) => {                               // her merkez için yalnız ötekiler
      const m = new Map(over);
      m.delete(self);
      const own = heavyNbrs(g, self);
      for (const o of own) m.delete(o);
      for (const s of first) {
        if (s.i === self) continue;
        const me = first.find((x) => x.i === self);
        if (!me) continue;
        const charged = s.kind === 'baz' ? s.pka > me.pka : s.pka < me.pka;
        if (!charged) { m.delete(s.i); const c = heavyNbrs(g, s.i).find((x) => el(g, x) === 'C'); if (c != null && m.get(c) === 'COO-') m.delete(c); }
      }
      return m;
    });
    return out.sort((p, q) => p.pka - q.pka);
  }

  /** Merkezleri bulur; override(selfAtom) → o merkez için yük haritası. */
  function scan(g, override) {
    const out = [];
    const ov = (i) => (typeof override === 'function' ? override(i) : override);
    const add = (o) => { if (o.pka > -5 && o.pka < 20) out.push(o); };
    for (let i = 0; i < g.atoms.length; i++) {
      const a = g.atoms[i];
      if (a.el === 'H') continue;
      const H = hCount(g, i);
      const hv = heavyNbrs(g, i);

      // --- Asitler: O–H, S–H, N–H ---
      if (a.el === 'O' && H > 0 && hv.length === 1) {
        const c = hv[0];
        const ce = el(g, c);
        if (ce === 'C' && hasDoubleTo(g, c, 'O')) {
          const arom = heavyNbrs(g, c).some((x) => g.atoms[x].arom);
          const nAmide = heavyNbrs(g, c).some((x) => el(g, x) === 'N');
          const lone = heavyNbrs(g, c).length <= 2;                 // H–COOH
          const group = nAmide ? 'hidroksamik asit' : arom ? 'aromatik karboksilik asit' : lone ? 'formik asit' : 'karboksilik asit';
          const oxo = g.adj[c].filter((e) => e.order === 2 && el(g, e.j) === 'O').map((e) => e.j);
          add(site(g, i, 'asit', group, [c, ...oxo], ov(i)));
        } else if (ce === 'S' && g.adj[c].filter((e) => el(g, e.j) === 'O' && e.order === 2).length >= 2) {
          add(site(g, i, 'asit', 'sülfonik asit', [c, ...heavyNbrs(g, c).filter((x) => el(g, x) === 'O')], ov(i)));
        } else if (ce === 'S') {
          add(site(g, i, 'asit', 'sülfinik asit', [c, ...heavyNbrs(g, c).filter((x) => el(g, x) === 'O')], ov(i)));
        } else if (ce === 'P') {
          const estered = heavyNbrs(g, c).some((x) => el(g, x) === 'O' && heavyNbrs(g, x).length > 1);
          add(site(g, i, 'asit', estered ? 'fosforik ester' : 'fosfonik asit', [c, ...heavyNbrs(g, c).filter((x) => el(g, x) === 'O')], ov(i)));
        } else if (ce === 'N' && hasDoubleTo(g, c, 'O')) {
          add(site(g, i, 'asit', 'hidroksamik asit', [c, ...heavyNbrs(g, c).filter((x) => el(g, x) === 'O')], ov(i)));
        } else if (g.atoms[c].arom) {
          add(site(g, i, 'asit', 'fenol', [c], ov(i)));
        } else {
          add(site(g, i, 'asit', 'alkol', [c], ov(i)));
        }
        continue;
      }
      if (a.el === 'S' && H > 0 && hv.length === 1) {
        add(site(g, i, 'asit', g.atoms[hv[0]].arom ? 'aromatik tiyol' : 'tiyol', hv, ov(i)));
        continue;
      }
      if (a.el === 'N' && H > 0) {
        const sulf = hv.some((x) => el(g, x) === 'S' && g.adj[x].filter((e) => el(g, e.j) === 'O' && e.order === 2).length >= 2);
        const acyl = hv.filter((x) => el(g, x) === 'C' && hasDoubleTo(g, x, 'O'));
        const ring = ringOf(g, i);
        const azoleN = ring && ring.length === 5 && ring.filter((x) => el(g, x) === 'N').length >= 2 && a.arom;
        const oxo = hv.flatMap((x) => g.adj[x].filter((e) => e.order === 2 && el(g, e.j) === 'O').map((e) => e.j));
        if (sulf) add(site(g, i, 'asit', 'sülfonamit', [...hv, ...oxo], ov(i)));
        else if (acyl.length >= 2) add(site(g, i, 'asit', 'imit', [...hv, ...oxo], ov(i)));
        else if (azoleN) {
          const nN = ring.filter((x) => el(g, x) === 'N').length;
          add(site(g, i, 'asit', nN >= 4 ? 'tetrazol' : 'azol NH', ring, ov(i)));
        }
      }

      // --- Bazlar: azot merkezleri ---
      if (a.el === 'N' && a.charge <= 0) {
        const ring = ringOf(g, i);
        const amide = hv.some((x) => el(g, x) === 'C' && (hasDoubleTo(g, x, 'O') || hasDoubleTo(g, x, 'S')));
        const nitro = hv.filter((x) => el(g, x) === 'O').length >= 2;
        const nitrile = g.adj[i].some((e) => e.order === 3);
        if (nitro || nitrile) continue;
        if (a.arom && ring) {
          const nN = ring.filter((x) => el(g, x) === 'N').length;
          const nS = ring.filter((x) => el(g, x) === 'S').length;
          const nO = ring.filter((x) => el(g, x) === 'O').length;
          if (H > 0) continue;                                  // pirol türü azot baz değildir
          const group = ring.length === 6 ? (nN >= 2 ? 'pirimidin' : 'piridin')
            : nS ? 'tiyazol' : nO ? 'oksazol' : nN >= 3 ? 'triazol' : 'imidazol';
          add(site(g, i, 'baz', group, ring, ov(i)));
          continue;
        }
        if (amide) {
          const c = hv.find((x) => el(g, x) === 'C' && (hasDoubleTo(g, x, 'O') || hasDoubleTo(g, x, 'S')));
          const nOther = heavyNbrs(g, c).filter((x) => el(g, x) === 'N' && x !== i);
          if (hasDoubleTo(g, c, 'N') || nOther.length) {         // amidin / guanidin
            const nN = heavyNbrs(g, c).filter((x) => el(g, x) === 'N').length;
            add(site(g, i, 'baz', nN >= 3 ? 'guanidin' : 'amidin', [c, ...nOther], ov(i)));
          }
          continue;                                             // sıradan amit: suda baz değil
        }
        if (g.adj[i].some((e) => e.order === 2)) {               // imin ya da amidin azotu
          const c = g.adj[i].find((e) => e.order === 2).j;
          const nN = heavyNbrs(g, c).filter((x) => el(g, x) === 'N').length;
          if (nN >= 3) add(site(g, i, 'baz', 'guanidin', [c], ov(i)));
          else if (nN === 2) add(site(g, i, 'baz', 'amidin', [c], ov(i)));
          continue;
        }
        const conj = hv.some((x) => el(g, x) === 'C' && g.adj[x].some((e) => e.order === 2 && el(g, e.j) === 'N'));
        if (conj) continue;                                      // amidin/guanidin kolunun ucu ayrı merkez değildir
        const aryl = hv.filter((x) => g.atoms[x].arom).length;
        const alkyl = hv.length;
        if (aryl) add(site(g, i, 'baz', 'anilin', hv.filter((x) => g.atoms[x].arom), ov(i)));
        else add(site(g, i, 'baz', alkyl >= 3 ? 'üçüncül amin' : alkyl === 2 ? 'ikincil amin' : 'birincil amin', [], ov(i)));
      }
    }
    return out;
  }

  // Rezonansla kararlanan merkezler (σ⁻ kullanılır)
  const RESONANCE = new Set(['fenol', 'aromatik tiyol', 'anilin', 'azol NH', 'sülfonamit', 'imit', 'tetrazol']);

  /** Tek bir merkezin pKa'sı: temel değer + sübstitüent kayması. */
  function site(g, i, kind, group, own, override = null) {
    const base = BASE[group] != null ? BASE[group] : 7;
    const inRing = g.atoms[i].arom;                             // halka içi merkez: halkanın kendi azotu sayılmaz
    let attach = [i, ...own].find((x) => g.atoms[x].arom);
    if (attach == null) {                                      // grup bir ara atomla halkaya bağlıysa
      for (const x of [i, ...own]) {
        const r = heavyNbrs(g, x).find((y) => g.atoms[y].arom && !own.includes(y) && y !== i);
        if (r != null) { attach = r; break; }
      }
    }
    const ar = attach != null;
    const sum = ar ? hammettSum(g, i, attach, RESONANCE.has(group), override, inRing) : taftSum(g, i, own, override);
    const rho = ar ? (RHO_AR[group] != null ? RHO_AR[group] : 1) : (RHO_AL[group] != null ? RHO_AL[group] : 1);
    const shift = rho * (ar ? sum : satur(sum));
    const pka = base - shift;
    return {
      i, kind, group, base, sum: Math.round(sum * 1000) / 1000, model: ar ? 'Hammett' : 'Taft',
      shift: Math.round(shift * 100) / 100, pka: Math.round(pka * 100) / 100,
      label: `${g.atoms[i].el}${i + 1} · ${group}`,
    };
  }

  /* ---------------- pH dağılımı ---------------- */

  /** Tek merkezin iyonlaşmış (asitte deprotone, bazda protone) payı. */
  function fraction(s, pH) {
    const x = s.kind === 'asit' ? pH - s.pka : s.pka - pH;
    return 1 / (1 + 10 ** -x);
  }
  /** Mikro-türün yükü: deprotone asit −1, protone baz +1. */
  const chargeOf = (ss, state) => state.reduce((q, on, k) => q + (on ? (ss[k].kind === 'asit' ? -1 : 1) : 0), 0);

  /** Mikro-türler ve payları (bağımsız merkez yaklaşımı). */
  function micro(ss, pH, { max = 256 } = {}) {
    const n = Math.min(ss.length, 8);
    const use = ss.slice(0, n);
    const out = [];
    for (let m = 0; m < 2 ** n && out.length < max; m++) {
      const state = use.map((_, k) => (m >> k) & 1);
      let f = 1;
      use.forEach((s, k) => { const p = fraction(s, pH); f *= state[k] ? p : 1 - p; });
      out.push({ state, q: chargeOf(use, state), f, label: stateLabel(use, state) });
    }
    return out.sort((a, b) => b.f - a.f);
  }
  const stateLabel = (ss, state) => {
    const on = ss.map((s, k) => (state[k] ? (s.kind === 'asit' ? `${s.label.split(' · ')[0]}⁻` : `${s.label.split(' · ')[0]}H⁺`) : null)).filter(Boolean);
    return on.length ? on.join(' ') : 'nötr';
  };

  const netCharge = (ss, pH) => ss.reduce((q, s) => q + fraction(s, pH) * (s.kind === 'asit' ? -1 : 1), 0);
  const dominant = (ss, pH) => micro(ss, pH)[0] || null;

  /** Yüke göre makro-tür payları ve ortalama yük eğrisi. */
  function curve(ss, { from = 0, to = 14, step = 0.1 } = {}) {
    const pH = [];
    for (let x = from; x <= to + 1e-9; x += step) pH.push(Math.round(x * 1000) / 1000);
    const charge = pH.map((p) => netCharge(ss, p));
    const qs = new Set();
    const frames = pH.map((p) => {
      const byQ = new Map();
      for (const m of micro(ss, p)) byQ.set(m.q, (byQ.get(m.q) || 0) + m.f);
      for (const q of byQ.keys()) qs.add(q);
      return byQ;
    });
    const species = [...qs].sort((a, b) => a - b).map((q) => ({
      q, name: q === 0 ? 'nötr' : q > 0 ? `+${q}` : String(q), f: frames.map((m) => m.get(q) || 0),
    }));
    return { pH, charge, species };
  }

  /** Yükün sıfırlandığı pH (izoelektrik nokta). */
  function pI(ss) {
    if (!ss.length) return null;
    let lo = -2; let hi = 18;
    if (netCharge(ss, lo) < 0 || netCharge(ss, hi) > 0) return null;
    for (let k = 0; k < 80; k++) {
      const mid = (lo + hi) / 2;
      if (netCharge(ss, mid) > 0) lo = mid; else hi = mid;
    }
    return Math.round(((lo + hi) / 2) * 100) / 100;
  }

  /** Dağılma katsayısı: nötr türün payı kadar logP'den düşer. */
  function logD(logPv, ss, pH) {
    const neutral = ss.reduce((f, s) => f * (1 - fraction(s, pH)), 1);
    return logPv + Math.log10(Math.max(1e-12, neutral));
  }

  /**
   * Bir merkezin eşlenik türü: asitte proton alınır (yük −1), bazda proton eklenir (yük +1).
   * Açık hidrojen varsa atom ve bağı çıkarılır, yoksa örtük sayaç değişir.
   * Çıktı js/tautomer.js'in toMolblock işleviyle mol dosyasına çevrilebilir.
   */
  function ionize(g, s) {
    const keep = [];
    const map = new Map();
    let drop = -1;
    if (s.kind === 'asit') {
      const hx = g.adj[s.i].find((e) => el(g, e.j) === 'H');
      if (hx) drop = hx.j;
      else if (!(g.atoms[s.i].h > 0)) throw new Error('Bu merkezde kopacak hidrojen yok.');
    }
    g.atoms.forEach((a, i) => { if (i !== drop) { map.set(i, keep.length); keep.push({ ...a }); } });
    const bonds = g.bonds.filter((b) => b.a !== drop && b.b !== drop).map((b) => ({ a: map.get(b.a), b: map.get(b.b), order: b.order }));
    const j = map.get(s.i);
    const at = keep[j];
    if (s.kind === 'asit') {
      if (drop < 0) at.h = Math.max(0, (at.h || 0) - 1);
      at.charge = (at.charge || 0) - 1;
    } else {
      at.h = (at.h || 0) + 1;
      at.charge = (at.charge || 0) + 1;
    }
    return { atoms: keep, bonds, site: j, charge: keep.reduce((q, a) => q + (a.charge || 0), 0) };
  }

  /* ---------------- Kuantum kimyası döngüsü ---------------- */

  // Protonun sulu ortamdaki serbest enerjisi: gaz fazı −6,28 + çözünme −265,9 kcal/mol
  const G_PROTON_GAS = -6.28 / HARTREE_KCAL;
  const G_PROTON_SOLV = -265.9 / HARTREE_KCAL;

  /**
   * pKa = ΔG / (RT ln10). gAH ve gA Hartree cinsinden serbest enerjilerdir (çözücülü).
   * ref verilirse bağıl döngü kullanılır: bilinen pKa'lı bir asitle fark alınır.
   */
  function cyclePka({ gAH, gA, gH = G_PROTON_GAS + G_PROTON_SOLV, T = 298.15, ref = null } = {}) {
    if (!Number.isFinite(gAH) || !Number.isFinite(gA)) throw new Error('Serbest enerjiler gerekir');
    const dG = (gA + gH - gAH) * HARTREE_KCAL;                 // kcal/mol
    const abs = dG / (R_KCAL * T * LN10);
    if (!ref) return { dG, pka: abs, mode: 'mutlak' };
    if (!Number.isFinite(ref.gAH) || !Number.isFinite(ref.gA) || !Number.isFinite(ref.pka)) throw new Error('Bağıl döngü için kıyas asidinin enerjileri ve pKa değeri gerekir');
    const dGref = (ref.gA + gH - ref.gAH) * HARTREE_KCAL;
    return { dG, dGref, pka: ref.pka + (dG - dGref) / (R_KCAL * T * LN10), mode: 'bağıl' };
  }

  const api = { graph, finish, rings, sites, scan, site, ionize, hammettSum, taftSum, kindOf, fraction, micro, dominant, netCharge, curve, pI, logD, cyclePka, BASE, HAMMETT, TAFT, RHO_AR, RHO_AL, G_PROTON_GAS, G_PROTON_SOLV, hCount };
  M3D.Pka = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
