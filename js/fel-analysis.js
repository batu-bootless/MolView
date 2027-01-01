/*
 * Serbest enerji yüzeyinin çözümlemesi (saf). Girdi js/fel-core.js sonucudur: { F, P, N, axes, T }.
 *
 *   basins(r, { minDepth, cut })   aday minimumlar ve havzalar: düşükten yükseğe taşma; iki havza en alçak geçitte birleşir.
 *                                  minDepth altında kalan sığ çukurlar komşusuna katılır. → { list, label, pairs }
 *   path(r, a, b)                  iki nokta arasında, en yüksek noktası en alçak olan ızgara yolu ve engeli (ızgara kestirimi)
 *   assign(bins, label)            karelerin havzası
 *   robustness · drift · halves · bootstrap · blockSize · binScan         yakınsama ve belirsizlik
 *   transitions(durum, { dt })     yansız yörüngede havzalar arası geçiş sayıları, kalma süreleri, hız ve %95 aralık
 *   nearest · medoid · diversity   seçilen noktaya en yakın kareler, temsilci kare, yapı çeşitliliği
 *
 * Dil: yerel en düşük "aday minimum", iki havza arasındaki en alçak geçit "ızgara yolu engeli"dir; geçiş durumu denmez.
 * Örneklenmemiş bölgeyle ayrılmış havzalar arasında engel ve fark verilmez (null).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const req = (k, f) => M3D[k] || (typeof require === 'function' ? require(f) : null);
  const CORE = () => req('FelCore', './fel-core.js');

  /** Izgara komşuları; periyodik eksende karşı kenara bağlanır. */
  function neighbors(axes, k) {
    if (axes.length === 1) { const a = axes[0]; const o = []; if (k > 0) o.push(k - 1); else if (a.periodic) o.push(a.n - 1); if (k < a.n - 1) o.push(k + 1); else if (a.periodic) o.push(0); return o; }
    const [a, b] = axes; const i = Math.floor(k / b.n); const j = k % b.n; const o = [];
    for (let di = -1; di <= 1; di++) {
      let p = i + di; if (p < 0 || p >= a.n) { if (!a.periodic) continue; p = (p + a.n) % a.n; }
      for (let dj = -1; dj <= 1; dj++) { if (!di && !dj) continue; let q = j + dj; if (q < 0 || q >= b.n) { if (!b.periodic) continue; q = (q + b.n) % b.n; } o.push(p * b.n + q); }
    }
    return o;
  }
  const edge = (axes, k) => { const q = axes.length === 1 ? [k] : [Math.floor(k / axes[1].n), k % axes[1].n]; return axes.some((a, d) => !a.periodic && (q[d] <= 0 || q[d] >= a.n - 1)); };
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
  const nameOf = (i) => ROMAN[i] || String(i + 1);

  /**
   * Havzalar: hücreler enerji sırasıyla işlenir; komşusu olmayan hücre yeni bir minimumdur, iki havzayı birleştiren hücre
   * aralarındaki geçittir. Sığ olanın derinliği minDepth'ten ya da sayım gürültüsünden (2σ; σ = k_BT√(1/N_min + 1/N_geçit))
   * azsa öbürüne katılır, değilse ayrı kalır. Örneklenmemiş bölgeyle çevrili parçanın geçidi bilinmez; derinliğinin alt sınırı
   * yüzeyin örneklenen en yüksek değerine göre ölçülür, bu da eşiğin altındaysa (birkaç karelik ada) havza sayılmaz.
   */
  function basins(r, { minDepth = null, cut = null, max = 20, sigma = 2 } = {}) {
    const C = CORE(); const kT = C.KB * r.T; const depth = minDepth == null ? kT : minDepth; const S = r.F.length;
    const ord = []; for (let k = 0; k < S; k++) if (!Number.isNaN(r.F[k])) ord.push(k);
    ord.sort((a, b) => r.F[a] - r.F[b] || a - b);
    const label = new Int32Array(S).fill(-1); // hücre → minimum sırası
    const mins = []; const parent = []; const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    const merged = []; // sığ çukurun katıldığı havza (etiket için)
    const top = (i) => { while (merged[i] != null) i = merged[i]; return i; };
    const need = (a, b) => (r.N ? Math.max(depth, sigma * kT * Math.sqrt(1 / Math.max(1, r.N[a]) + 1 / (b < 0 ? 1 : Math.max(1, r.N[b])))) : depth);
    for (const k of ord) {
      const near = new Map(); let low = -1;
      for (const q of neighbors(r.axes, k)) if (label[q] >= 0) { const t = top(label[q]); const g = find(t); if (!near.has(g) || r.F[q] < r.F[near.get(g)[1]]) near.set(g, [t, q]); if (low < 0 || r.F[q] < r.F[low]) low = q; }
      if (!near.size) { label[k] = mins.length; parent.push(mins.length); merged.push(null); mins.push({ cell: k, F: r.F[k] }); continue; }
      label[k] = top(label[low]);
      if (near.size < 2) continue;
      // Kök: birleşen bileşenin en derin minimumu
      const roots = [...near.keys()].sort((a, b) => mins[a].F - mins[b].F || a - b);
      for (const g of roots.slice(1)) {
        const deep = find(roots[0]); const sh = find(g);
        if (deep === sh) continue;
        mins[sh].persistence = r.F[k] - mins[sh].F;
        if (mins[sh].persistence < need(mins[sh].cell, k)) merged[sh] = near.get(roots[0])[0];
        parent[sh] = deep;
      }
    }
    const lid = ord.length ? r.F[ord[ord.length - 1]] : 0; let islands = 0; const g0 = ord.length ? find(0) : -1;
    const live = mins.map((_m, i) => i).filter((i) => { if (merged[i] != null) return false; if (find(i) === g0 || find(i) !== i || lid - mins[i].F >= need(mins[i].cell, -1)) return true; islands++; return false; });
    const vol = C.cell(r.axes); const acc = new Map(live.map((i) => [i, { p: 0, n: 0, cells: 0 }]));
    for (let k = 0; k < S; k++) { if (label[k] < 0) continue; const t = top(label[k]); label[k] = t; if (!acc.has(t)) { label[k] = -1; continue; } if (cut != null && r.F[k] - mins[t].F > cut) { label[k] = -1; continue; } const a = acc.get(t); a.p += r.P[k] * vol; a.n += r.N ? r.N[k] : 0; a.cells++; }
    const keep = live.sort((a, b) => acc.get(b).p - acc.get(a).p || mins[a].F - mins[b].F || a - b).slice(0, max); // I: olasılığı en yüksek havza; ΔG ona göre, hepsi ≥ 0
    const id = new Map(keep.map((g, i) => [g, i]));
    for (let k = 0; k < S; k++) if (label[k] >= 0) label[k] = id.has(label[k]) ? id.get(label[k]) : -1;
    const list = keep.map((g, i) => {
      const m = mins[g]; const a = acc.get(g); const at = C.nodeOf(r.axes, m.cell);
      return { id: i, name: nameOf(i), cell: m.cell, at, F: m.F, population: a.p, frames: a.n, cells: a.cells, local: r.N ? r.N[m.cell] : null, persistence: m.persistence == null ? null : m.persistence, edge: edge(r.axes, m.cell) };
    });
    const p0 = list.length ? list[0].population : 1;
    // Havza farkı toplam olasılıktan, minimum farkı tek aralıktan: ikisi ayrı büyüklüktür
    for (const b of list) b.dG = b.population > 0 && p0 > 0 ? -kT * Math.log(b.population / p0) : null;
    return { list, label, minDepth: depth, cut, islands };
  }

  /** En yüksek noktası en alçak olan yol; eşitlikte yol boyunca ∫(F − taban) en küçük. Ulaşılamazsa null. */
  function path(r, from, to) {
    const S = r.F.length; const C = CORE();
    if (from === to) return { cells: [from], barrier: r.F[from], top: from, forward: 0, reverse: 0, points: [C.nodeOf(r.axes, from)] };
    // 1. geçit yüksekliği (en küçük en büyük)
    const best = new Float64Array(S).fill(Infinity); const H = heap();
    best[from] = r.F[from]; H.push(best[from], from);
    while (H.size()) { const [v, k] = H.pop(); if (v > best[k]) continue; if (k === to) break; for (const q of neighbors(r.axes, k)) { if (Number.isNaN(r.F[q])) continue; const m = Math.max(v, r.F[q]); if (m < best[q]) { best[q] = m; H.push(m, q); } } }
    const bar = best[to];
    if (!Number.isFinite(bar)) return null;
    // 2. bu yüksekliği aşmadan en düşük enerjiden geçen yol
    const kT = C.KB * r.T; const cost = new Float64Array(S).fill(Infinity); const prev = new Int32Array(S).fill(-1); const G = heap();
    cost[from] = 0; G.push(0, from);
    const span = r.axes.map((a) => a.hi - a.lo);
    const step = (a, b) => { const p = C.nodeOf(r.axes, a); const q = C.nodeOf(r.axes, b); let s = 0; for (let d = 0; d < p.length; d++) { let u = Math.abs(p[d] - q[d]); if (r.axes[d].periodic) u = Math.min(u, span[d] - u); s += (u / span[d]) ** 2; } return Math.sqrt(s); };
    while (G.size()) { const [v, k] = G.pop(); if (v > cost[k]) continue; if (k === to) break; for (const q of neighbors(r.axes, k)) { if (Number.isNaN(r.F[q]) || r.F[q] > bar + 1e-9) continue; const c = v + step(k, q) * (1 + (0.5 * (r.F[k] + r.F[q])) / kT) ** 2; if (c < cost[q]) { cost[q] = c; prev[q] = k; G.push(c, q); } } }
    const cells = []; for (let k = to; k >= 0; k = prev[k]) cells.push(k);
    cells.reverse(); let t = cells[0]; for (const k of cells) if (r.F[k] > r.F[t]) t = k;
    return { cells, barrier: r.F[t], top: t, forward: r.F[t] - r.F[from], reverse: r.F[t] - r.F[to], points: cells.map((k) => C.nodeOf(r.axes, k)), thin: r.N ? r.N[t] : null };
  }
  function heap() {
    const k = []; const v = [];
    return {
      size: () => k.length,
      push(a, b) { let i = k.length; k.push(a); v.push(b); while (i) { const p = (i - 1) >> 1; if (k[p] <= a) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = a; v[i] = b; },
      pop() { const r = [k[0], v[0]]; const a = k.pop(); const b = v.pop(); const n = k.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= a) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = a; v[i] = b; } return r; },
    };
  }
  /** Bütün havza çiftleri: fark, engel, yol. Bağlı değilse engel null ve açıklaması "örneklenmemiş". */
  function pairs(r, B, max = 8) {
    const L = B.list.slice(0, max); const out = [];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const p = path(r, L[i].cell, L[j].cell); out.push({ a: i, b: j, dFmin: L[j].F - L[i].F, dG: L[i].dG == null || L[j].dG == null ? null : L[j].dG - L[i].dG, barrier: p ? p.forward : null, reverse: p ? p.reverse : null, thin: p ? p.thin : null, path: p ? p.points : null, top: p ? CORE().nodeOf(r.axes, p.top) : null }); }
    return out;
  }

  const assign = (bins, label) => Int32Array.from(bins, (b) => (b < 0 ? -1 : label[b]));

  /* ---------- yakınsama ve belirsizlik ---------- */
  /** Bütünleşik ilişki süresi (kare): toplam, ilişki ilk kez sıfıra düşünce kesilir; uzun dizide yalnız gereken gecikmeler hesaplanır. */
  function tauOf(y, maxLag) {
    const n = y.length; let m = 0; for (let i = 0; i < n; i++) m += y[i]; m /= n; let v = 0; for (let i = 0; i < n; i++) v += (y[i] - m) ** 2; v /= n;
    if (!(v > 0)) return 0.5;
    let tau = 0.5; let hit = false;
    for (let k = 1; k <= maxLag; k++) { let s = 0; for (let i = 0; i + k < n; i++) s += (y[i] - m) * (y[i + k] - m); const c = s / (n - k) / v; if (c <= 0) { hit = true; break; } tau += c; }
    return hit || maxLag >= n - 2 ? tau : Math.max(tau, maxLag / 2);
  }
  /** Karelerin ilişkisiz blok boyu: değişkenlerin (periyodikte sin/cos) en uzun ilişki süresinin iki katı. */
  function blockSize(cvs, axes) {
    const n = cvs[0].length; let tau = 0.5; const L = Math.max(1, Math.min(n - 2, Math.floor(n / 2), Math.ceil(2e8 / n)));
    if (n > 3) cvs.forEach((y, d) => { const P = axes[d].period; const q = (2 * Math.PI) / P; for (const s of P ? [Float64Array.from(y, (v) => Math.cos(q * v)), Float64Array.from(y, (v) => Math.sin(q * v))] : [y]) tau = Math.max(tau, tauOf(s, L)); });
    return { tau, block: Math.max(1, Math.min(Math.floor(n / 5) || 1, Math.ceil(2 * tau))), nEff: n / (2 * tau) };
  }
  const shiftTo = (F, G) => { let s = 0; let n = 0; for (let i = 0; i < F.length; i++) if (!Number.isNaN(F[i]) && !Number.isNaN(G[i])) { s += F[i] - G[i]; n++; } return n ? [s / n, n] : [0, 0]; };
  /** İki yüzeyin ortak örneklenen aralıklardaki karesel ortalama farkı (ortalama kayması çıkarılır). */
  function rmsDiff(F, G, limit = Infinity) {
    const a = F.map((v, i) => (G[i] <= limit ? v : NaN)); const [s, n] = shiftTo(a, G); if (!n) return null;
    let q = 0; for (let i = 0; i < a.length; i++) if (!Number.isNaN(a[i]) && !Number.isNaN(G[i])) q += (a[i] - s - G[i]) ** 2;
    return { rms: Math.sqrt(q / n), common: n };
  }
  const slice = (o, a, b) => ({ ...o, cvs: o.cvs.map((c) => c.subarray(a, b)), bins: o.bins ? o.bins.subarray(a, b) : undefined, weights: o.weights ? o.weights.subarray(a, b) : undefined });
  const masses = (r, label, n) => { const m = new Float64Array(n); const v = CORE().cell(r.axes); for (let k = 0; k < label.length; k++) if (label[k] >= 0) m[label[k]] += r.P[k] * v; return m; };
  const dGs = (m, kT) => Array.from(m, (v) => (v > 0 && m[0] > 0 ? -kT * Math.log(v / m[0]) : null));

  /** Birikimli kestirim: yörüngenin ilk %10…%100'üyle yüzey ve havza farkları. */
  function drift(o, full, B, { steps = 10 } = {}) {
    const n = o.cvs[0].length; const kT = CORE().KB * o.T; const lim = 6 * kT; const out = [];
    for (let s = 1; s <= steps; s++) { const e = Math.max(2, Math.round((n * s) / steps)); let r; try { r = CORE().histogram(slice(o, 0, e)); } catch { continue; } const q = rmsDiff(r.F, full.F, lim); out.push({ fraction: s / steps, frames: e, rms: q ? q.rms : null, dG: dGs(masses(r, B.label, B.list.length), kT) }); }
    return out;
  }
  function halves(o, full, B) {
    const n = o.cvs[0].length; const kT = CORE().KB * o.T; if (n < 20) return null;
    const a = CORE().histogram(slice(o, 0, n >> 1)); const b = CORE().histogram(slice(o, n >> 1, n)); const lim = 6 * kT;
    const q = rmsDiff(a.F.map((v, i) => (full.F[i] <= lim ? v : NaN)), b.F); let only = 0; let all = 0;
    for (let i = 0; i < full.F.length; i++) { if (Number.isNaN(full.F[i])) continue; all++; if (Number.isNaN(a.F[i]) !== Number.isNaN(b.F[i])) only++; }
    return { rms: q ? q.rms : null, common: q ? q.common : 0, onlyOne: all ? only / all : 0, dG: [dGs(masses(a, B.label, B.list.length), kT), dGs(masses(b, B.label, B.list.length), kT)], F: [a.F, b.F] };
  }
  /**
   * Blok önyüklemesi: kareler ilişkisiz bloklar hâlinde yeniden örneklenir; her aralık ve her havza farkı için SS ve %95 aralık.
   * Her kopya aynı tohumla yinelenebilir. Kopyaların yarısından azında dolu kalan aralığa belirsizlik verilmez.
   */
  function* bootstrap(o, full, B, { n = 200, block, seed = 1 } = {}) {
    const C = CORE(); const rnd = req('MolMap', './map.js').rng(seed); const F = o.cvs[0].length; const S = full.F.length; const kT = C.KB * o.T; const bins = o.bins; const w = o.weights; const bl = Math.max(1, Math.min(F, block)); const nb = Math.ceil(F / bl);
    const sum = new Float64Array(S); const sq = new Float64Array(S); const cnt = new Int32Array(S); const keep = []; const pop = [];
    const ref = full.F; const min = Math.max(1, o.minCount || 1); const N = new Float64Array(S); const M = new Float64Array(S);
    for (let b = 0; b < n; b++) {
      N.fill(0); M.fill(0); let used = 0;
      for (let k = 0; k < nb && used < F; k++) { const s = Math.floor(rnd() * F); const len = Math.min(bl, F - used); for (let t = 0; t < len; t++) { const i = (s + t) % F; const q = bins[i]; if (q >= 0) { N[q]++; M[q] += w ? w[i] : 1; } } used += len; }
      let r; try { r = C.fromMass(M, N, o.axes, o.T, min); } catch { continue; }
      // Ortak sıfır: düşük enerjili bölgenin ortalaması (tek bir aralığın gürültüsü bütün yüzeyi kaydırmasın)
      let d = 0; let m = 0; for (let i = 0; i < S; i++) if (ref[i] < 2 * kT && !Number.isNaN(r.F[i])) { d += r.F[i] - ref[i]; m++; } d = m ? d / m : 0;
      for (let i = 0; i < S; i++) { const v = r.F[i]; if (Number.isNaN(v)) continue; sum[i] += v - d; sq[i] += (v - d) ** 2; cnt[i]++; }
      const ms = masses({ P: r.P, axes: o.axes }, B.label, B.list.length); keep.push(dGs(ms, kT)); pop.push(Array.from(ms));
      yield (b + 1) / n;
    }
    const sd = new Float64Array(S).fill(NaN); for (let i = 0; i < S; i++) if (cnt[i] > n / 2) { const m = sum[i] / cnt[i]; sd[i] = Math.sqrt(Math.max(0, sq[i] / cnt[i] - m * m)); }
    const ci = (L) => { const v = L.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b); if (v.length < n / 2) return null; const q = (p) => v[Math.min(v.length - 1, Math.max(0, Math.round(p * (v.length - 1))))]; const m = v.reduce((a, b) => a + b, 0) / v.length; return { sd: Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length), lo: q(0.025), hi: q(0.975) }; };
    return { sd, n: keep.length, block: bl, seed, dG: B.list.map((_b, i) => (i ? ci(keep.map((k) => k[i])) : { sd: 0, lo: 0, hi: 0 })), population: B.list.map((_b, i) => ci(pop.map((k) => k[i]))) };
  }
  const drain = (g, fn) => { for (;;) { const s = g.next(); if (s.done) return s.value; if (fn) fn(s.value); } };

  /** Aralık sayısı değişince minimumların yeri ve farkı: kaç ızgarada yeniden bulunduğu. */
  function binScan(o, B, { factors = [0.7, 0.85, 1.2, 1.5], minDepth } = {}) {
    const C = CORE(); const runs = [];
    for (const f of factors) { const axes = o.axes.map((a) => C.axis({ lo: a.lo, hi: a.hi, n: Math.max(5, Math.round(a.n * f)), periodic: a.periodic || null })); let r; try { r = C.histogram({ ...o, axes, bins: null }); } catch { continue; } runs.push({ n: axes.map((a) => a.n), B: basins(r, { minDepth }), axes }); }
    return B.list.map((b) => {
      const hit = runs.map((x) => x.B.list.find((q) => q.at.every((v, d) => { let u = Math.abs(v - b.at[d]); const a = o.axes[d]; if (a.period) u = Math.min(u, a.period - u); return u <= 2.5 * Math.max(a.width, x.axes[d].width); }))).map((q, i) => (q ? { n: runs[i].n, F: q.F, dG: q.dG } : null));
      const ok = hit.filter(Boolean); return { found: ok.length, tried: runs.length, spread: ok.length ? Math.max(...ok.map((q) => q.F), b.F) - Math.min(...ok.map((q) => q.F), b.F) : null };
    });
  }

  /** Sayım ve kalma süresinden hız (1/zaman), ortalama geçiş süresi ve Poisson %95 aralığı. */
  function ratesFrom(N, stay, dt) {
    const list = []; const K = N.length;
    for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) {
      if (i === j || !N[i][j]) continue; const n = N[i][j]; const time = dt ? stay[i] * dt : null;
      // χ² dağılımının Wilson–Hilferty yaklaşımı
      const chi = (p, v) => v * (1 - 2 / (9 * v) + p * Math.sqrt(2 / (9 * v))) ** 3; const lo = chi(-1.96, 2 * n) / 2; const hi = chi(1.96, 2 * n + 2) / 2;
      list.push({ from: i, to: j, count: n, time, rate: time ? n / time : null, tau: time ? time / n : null, tauLo: time ? time / hi : null, tauHi: time ? time / lo : null });
    }
    return list;
  }

  /* ---------- havzalar arası geçişler (yansız yörünge) ---------- */
  /**
   * Çekirdek yöntemi: bir havzaya giriş, minimuma coreCut enerjisinden yakın bir aralığa gelince sayılır; çıkış, başka bir
   * havzanın çekirdeğine varınca. Sınırdaki gidip gelmeler geçiş sayılmaz. Hız = sayı / kalma süresi; aralık Poisson varsayımı.
   */
  function transitions(bins, r, B, { dt = null, coreCut = null } = {}) {
    const kT = CORE().KB * r.T; const cc = coreCut == null ? 1.5 * kT : coreCut; const K = B.list.length;
    const core = new Int32Array(r.F.length).fill(-1); for (let k = 0; k < core.length; k++) { const b = B.label[k]; if (b >= 0 && r.F[k] - B.list[b].F <= cc) core[k] = b; }
    const N = Array.from({ length: K }, () => new Int32Array(K)); const stay = new Float64Array(K); const seq = new Int32Array(bins.length); let s = -1; const events = [];
    for (let t = 0; t < bins.length; t++) { const c = bins[t] >= 0 ? core[bins[t]] : -1; if (c >= 0 && c !== s) { if (s >= 0) { N[s][c]++; events.push([t, s, c]); } s = c; } seq[t] = s; if (s >= 0) stay[s]++; }
    const list = ratesFrom(N, stay, dt);
    return { counts: N.map((x) => Array.from(x)), stay: Array.from(stay), stayTime: dt ? Array.from(stay, (v) => v * dt) : null, list, events, state: seq, coreCut: cc, total: events.length };
  }

  /* ---------- temsilci kareler ---------- */
  /** Hedef noktaya en yakın kareler: değişkenler eksen genişliğine bölünür, periyodik fark kısa yoldan alınır. */
  function nearest(cvs, axes, at, { k = 10, mask = null, scale = null } = {}) {
    const n = cvs[0].length; const d = new Float64Array(n).fill(Infinity); const sc = scale || axes.map((a) => a.width);
    for (let t = 0; t < n; t++) { if (mask && !mask[t]) continue; let s = 0; for (let j = 0; j < cvs.length; j++) { let u = cvs[j][t] - at[j]; if (axes[j].period) u -= axes[j].period * Math.round(u / axes[j].period); s += (u / sc[j]) ** 2; } if (!Number.isNaN(s)) d[t] = s; }
    const ix = []; for (let t = 0; t < n; t++) if (Number.isFinite(d[t])) ix.push(t);
    ix.sort((a, b) => d[a] - d[b] || a - b);
    return ix.slice(0, k).map((t) => ({ frame: t, distance: Math.sqrt(d[t]), at: cvs.map((c) => c[t]) }));
  }
  /** RMSD dizisinden temsilci: öbürlerine ortalama uzaklığı en küçük olan; çeşitlilik: ortalama ikili RMSD. */
  function medoid(M) { const n = M.length; if (!n) return null; let b = 0; let bs = Infinity; let all = 0; for (let i = 0; i < n; i++) { const s = M[i].reduce((a, v) => a + v, 0); all += s; if (s < bs) { bs = s; b = i; } } return { index: b, mean: n > 1 ? bs / (n - 1) : 0, diversity: n > 1 ? all / (n * (n - 1)) : 0 }; }

  /** Çekirdek yoğunluğu (Gauss): koşulları karşılaştıran 1B eğri; bant genişliği her zaman yazılır. */
  function kde(y, { lo, hi, n = 200, bw = null, period = 0, w = null } = {}) {
    const N = y.length; let s = 0; let q = 0; for (let i = 0; i < N; i++) { s += y[i]; q += y[i] * y[i]; }
    const sd = Math.sqrt(Math.max(1e-30, q / N - (s / N) ** 2)); const h = bw || Math.max((hi - lo) / n, 0.9 * sd * N ** -0.2);
    const H = new Float64Array(n); const dx = (hi - lo) / n; let tot = 0;
    for (let i = 0; i < N; i++) { const b = Math.floor((y[i] - lo) / dx); if (b >= 0 && b < n) H[b] += w ? w[i] : 1; tot += w ? w[i] : 1; }
    const x = Float64Array.from({ length: n }, (_v, i) => lo + (i + 0.5) * dx); const p = new Float64Array(n); const R = Math.ceil((4 * h) / dx); const c = 1 / (Math.sqrt(2 * Math.PI) * h * tot);
    for (let i = 0; i < n; i++) if (H[i]) for (let k = -R; k <= R; k++) { let j = i + k; if (period) j = ((j % n) + n) % n; if (j >= 0 && j < n) p[j] += H[i] * c * Math.exp(-0.5 * ((k * dx) / h) ** 2); }
    return { x, p, bw: h };
  }
  /** Görselleştirme için düzleştirme: olasılık yoğunluğuna Gauss; yalnız örneklenen aralıklar, her zaman etiketlenir. */
  function smooth(r, sigma = 1) {
    const C = CORE(); const R = Math.ceil(3 * sigma); const g = []; for (let k = -R; k <= R; k++) g.push(Math.exp(-0.5 * (k / sigma) ** 2)); let P = Float64Array.from(r.P); const ax = r.axes; const two = ax.length === 2; const [nx, ny] = two ? [ax[0].n, ax[1].n] : [1, ax[0].n];
    const pass = (src, d) => { const a = two ? ax[d] : ax[0]; const out = new Float64Array(src.length); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const k0 = i * ny + j; if (Number.isNaN(r.F[k0])) continue; let s = 0; let w = 0; for (let k = -R; k <= R; k++) { let q = (two && d === 0 ? i : j) + k; if (q < 0 || q >= a.n) { if (!a.periodic) continue; q = (q + a.n) % a.n; } const c = two && d === 0 ? q * ny + j : i * ny + q; if (Number.isNaN(r.F[c])) continue; s += g[k + R] * src[c]; w += g[k + R]; } out[k0] = s / w; } return out; };
    P = pass(P, two ? 1 : 0); if (two) P = pass(P, 0);
    const kT = C.KB * r.T; const F = P.map((v, i) => (Number.isNaN(r.F[i]) || !(v > 0) ? NaN : -kT * Math.log(v))); let m = Infinity; for (const v of F) if (v < m) m = v;
    return { ...r, P, F: F.map((v) => v - m), smoothed: sigma };
  }

  /** Karşılaştırma eğrileri için sürekli yoğunluk: örneklenmemiş aralığa da taşar, yalnız yoğunluk çiziminde kullanılır. */
  function density(r, sigma = 1.5) { const f = { ...r, F: new Float64Array(r.P.length), P: r.P, T: r.T }; return smooth(f, sigma).P; }

  M3D.FelAnalysis = { density, neighbors, basins, path, pairs, assign, tauOf, blockSize, rmsDiff, drift, halves, bootstrap, drain, binScan, ratesFrom, transitions, nearest, medoid, kde, smooth, nameOf, dGs, masses };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.FelAnalysis;
})(typeof window !== 'undefined' ? window : globalThis);
