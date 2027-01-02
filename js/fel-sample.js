/*
 * Açık molekülden örnekleme (M3D.FelSample): dosya olmadan, uygulamada açık yapıdan kare üretir. Kareler serbest
 * enerji ekranının bellek yoluna (openFrames) verilir. Saf hesap, DOM yok.
 *
 * İki model vardır; hangisinin kullanılacağını choose() yapıya bakarak söyler:
 *   atom   bütün atomlar. Bağ ve açı dengeleri yapının kendisinden, burulmalar yayımlanmış genel kurallardan
 *          (melezleşmeye göre 2, 3 ve 6 dönemli terimler), atomlar arası itme-çekme js/mini-md.js'den gelir.
 *          Langevin adımlarının arasına dönebilen bağlarda Metropolis ölçütlü dönme hamleleri girer: engeller
 *          beklenmeden aşılır, sonuç başlangıç biçimine bağlı kalmaz ve dağılım modelin Boltzmann dağılımıdır.
 *   ag     protein ve nükleik asit. Kalıntı başına bir nokta, yakın noktalar arasında eşit sertlikte yay (elastik
 *          ağ modeli): doğal yapının çevresindeki ortak hareketleri verir, açılma ya da katlanma göstermez.
 *
 *   choose(atoms)                  → { kind:'atom'|'ag', why }   atoms: sahne atomları ({ elem, atom, resn, resi, chain, hetflag, x, y, z })
 *   plan(o)                        → { steps, stride, equil, T, dt, seed, frames } (sınırlar uygulanmış)
 *   autoPlan(n)                    → n atomlu yapı için kendiliğinden ayar
 *   build(atoms, nb, order)        → benzetim sistemi (MiniMD); sys.rot dönebilen bağlar
 *   stream(atoms, nb, order, o)    → üreteç: { i, n, frame, time, T, E, turns } — çağıran istediği yerde durur
 *   run(atoms, nb, order, o)       → { frames, times, meta } (küçük yapılar için tek seferde)
 *   colvar(frames, times, atoms, nb, order) → { text, axes, stats } bütün değişkenler ve özet değerleri
 *   network(atoms)                 → { beads, springs, cut, every } · netPlan(net, o) · netStream(net, plan) · netTop(net) → PDB
 *   NOTE, NET_NOTE                 → yüzeyin yanında gösterilmesi gereken sınır metinleri
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const MD = () => M3D.MiniMD;
  const cl = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : d);

  /** Sınırlar: tarayıcıda donma ve bellek taşması olmadan çalışan en büyük değerler. */
  const LIM = { atoms: 600, frames: 12000, steps: 4e6 };

  const NOTE = 'Bu yüzey, uygulamanın içindeki yalın kuvvet alanıyla yapılan örneklemeden gelir: bağ ve açı dengeleri açık yapıdan, burulma terimleri yayımlanmış genel kurallardan alınır; çözücü yoktur, yük ve elektronik etkiler hesaba katılmaz. Havzaların yeri ve sayısı niteliksel okunur; engel yüksekliği, nüfus ve ΔG nicel değildir. Kareler arasına dönme hamleleri girdiğinden kare sırası gerçek zaman değildir. Nicel yüzey için Hesap ekranındaki dinamiği (iyi ayarlı metadinamik, şemsiye örnekleme, ABF) kullanın.';
  const NET_NOTE = 'Bu yüzey elastik ağ modelinden gelir: her kalıntı bir noktadır ve yakın noktalar eşit sertlikte yaylarla bağlıdır. Doğal yapının çevresindeki ortak hareketleri gösterir; açılma, katlanma, yan zincirler, ligand ve çözücü modelde yoktur, bu yüzden tek bir ana havza beklenir. Genlikler ve ΔG nicel değildir, kare sırası gerçek zaman değildir. Nicel yüzey için dışarıda ya da Hesap ekranında yapılmış bir dinamik koşusu kullanın.';
  const NO_RATES = 'Örnekleme dönme hamleleri ya da basitleştirilmiş model içerdiğinden kare sırası gerçek zaman değildir; geçiş hızı verilmez.';

  /** Tohumlu üreteç: aynı tohum aynı kareleri verir (yeniden üretilebilirlik). */
  function rng(seed) {
    let a = (Math.floor(Number(seed)) || 1) >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  function plan(o = {}) {
    const dt = cl(o.dt, 0.25, 2, 1);
    const stride = Math.round(cl(o.stride, 1, 2000, 20));
    let steps = Math.round(cl(o.steps, stride, LIM.steps, 20000));
    const equil = Math.round(cl(o.equil, 0, steps, Math.min(2000, Math.floor(steps / 10))));
    let frames = Math.floor((steps - equil) / stride);
    if (frames > LIM.frames) { frames = LIM.frames; steps = equil + frames * stride; }
    return { T: cl(o.T, 1, 2000, 300), dt, steps, stride, equil, seed: Math.floor(cl(o.seed, 1, 1e9, 1)), frames: Math.max(0, frames) };
  }

  /** Sahnedeki atomlardan benzetim sistemi. atoms: [{ el, x, y, z }], nb: komşu dizinleri. */
  function build(atoms, nb, order = () => 1) {
    if (!MD()) throw new Error('Benzetim çekirdeği yüklenmedi.');
    if (!Array.isArray(atoms) || atoms.length < 2) throw new Error('Örnekleme için en az iki atomlu bir yapı gerekir.');
    if (atoms.length > LIM.atoms) throw new Error(`Bu yolla en çok ${LIM.atoms} atomlu yapılar örneklenir; daha büyük yapılar için Hesap ekranındaki dinamiği kullanın.`);
    const sys = MD().build(atoms.map((a) => ({ el: a.el, x: a.x, y: a.y, z: a.z })), nb, order);
    const R = rules(atoms, nb, order);
    sys.tors = R.tors;
    atoms.forEach((a, i) => { const q = VDW[a.el]; if (q) { sys.rad[i] = q[0] / 2; sys.eps[i] = q[1]; } });
    sys.near14.clear(); // burulma kuralları 1–4 itme-çekmesinin tam alınmasına göre yazılmıştır
    sys.rot = R.rot;
    { // çift listesi bir kez, eksiksiz kurulur: dönme hamleleri komşu listesini bozmaz
      const P = [];
      for (let i = 0; i < sys.n; i++) for (let j = i + 1; j < sys.n; j++) { const q = sys.key(i, j); if (!sys.excl.has(q)) P.push(i, j, 0); }
      sys.pairs = Int32Array.from(P); sys.fixed = true;
    }
    return sys;
  }

  /* ---------- burulma kuralları ve dönebilen bağlar ---------- */

  /** İtme-çekme: en düşük enerjili uzaklık (Å) ve kuyu derinliği (kcal/mol); burulma kurallarıyla aynı kaynaktan. */
  const VDW = { H: [3.195, 0.0152], B: [4.02, 0.095], C: [3.8983, 0.0951], N: [3.6621, 0.0774], O: [3.4046, 0.0957], F: [3.472, 0.0725], Si: [4.27, 0.31], P: [4.15, 0.32], S: [4.03, 0.344], Cl: [3.9503, 0.2833], Br: [3.95, 0.37], I: [4.15, 0.51] };

  const ang = (atoms, i, a, b) => { const u = ['x', 'y', 'z'].map((k) => atoms[a][k] - atoms[i][k]); const v = ['x', 'y', 'z'].map((k) => atoms[b][k] - atoms[i][k]); return (Math.acos(Math.max(-1, Math.min(1, dot(u, v) / ((len(u) * len(v)) || 1)))) * 180) / Math.PI; };
  /** Melezleşme: 3, 2, 1 ya da 0 (uç atom, metal). Bağ derecesi yoksa geometriye bakılır (hidrojensiz yapılar). */
  function hybrid(atoms, nb, order, i) {
    const el = atoms[i].el; const L = nb[i] || [];
    if (L.length < 2 || !/^(B|C|N|O|Si|P|S|Se)$/.test(el)) return 0;
    const ord = L.map((j) => order(i, j)); const dbl = ord.filter((o) => o === 2).length;
    if (el === 'O') return ord.some((o) => o === 4) ? 2 : 3;
    if (/^(S|Se|P|Si)$/.test(el)) return ord.some((o) => o === 4) ? 2 : 3;
    if (ord.includes(3) || dbl > 1) return 1;
    if (dbl || ord.includes(4)) return 2;
    if (L.length >= 4) return 3;
    if (L.length === 3) return ang(atoms, i, L[0], L[1]) + ang(atoms, i, L[1], L[2]) + ang(atoms, i, L[0], L[2]) > 352 ? 2 : 3;
    const t = ang(atoms, i, L[0], L[1]);
    return t > 160 ? 1 : t > 116 ? 2 : 3;
  }
  /**
   * Burulma terimleri E = ½V {1 − cos[n(φ − φ₀)]}; V (kcal/mol) bağın bütün burulmalarına bölünür.
   * Değerler genel bir kuvvet alanının yayımlanmış kurallarıdır (J. Phys. Chem. 1990, 94, 8897; docs/serbest-enerji.md).
   */
  function rule(j, k, ord, ring, conj) {
    const chalc = (q) => /^(O|S|Se)$/.test(q.el) && q.h === 3;
    if (!j.h || !k.h || j.h === 1 || k.h === 1 || ord === 3) return null;
    if (j.h === 3 && k.h === 3) return chalc(j) && chalc(k) ? [2, 2, 90] : [2, 3, 180];
    if (j.h === 2 && k.h === 2) return ord === 2 && !ring ? [45, 2, 180] : ord === 2 || ord === 4 || ring || conj === 'rez' ? [25, 2, 180] : conj === 'arom' ? [10, 2, 180] : [5, 2, 180];
    return chalc(j) || chalc(k) ? [2, 2, 180] : [1, 6, 0];
  }
  function rules(atoms, nb, order = () => 1) {
    const H = atoms.map((a, i) => ({ el: a.el, h: hybrid(atoms, nb, order, i) })); const tors = []; const rot = [];
    const inAnyRing = atoms.map((_a, i) => (nb[i] || []).some((j) => inRing(nb, i, j)));
    const acyl = (c, n) => H[c].el === 'C' && /^(N)$/.test(H[n].el) && (nb[c] || []).some((q) => q !== n && /^(O|N|S)$/.test(atoms[q].el) && order(c, q) === 2); // amit, üre, amidin
    for (let j = 0; j < atoms.length; j++) for (const k of nb[j] || []) {
      if (k <= j) continue;
      const A = nb[j].filter((q) => q !== k); const B = nb[k].filter((q) => q !== j); if (!A.length || !B.length) continue;
      const ring = inRing(nb, j, k); const o = order(j, k); const conj = acyl(j, k) || acyl(k, j) ? 'rez' : inAnyRing[j] && inAnyRing[k] ? 'arom' : '';
      const q = rule(H[j], H[k], o, ring, conj); if (!q) continue;
      const count = A.length * B.length;
      for (const a of A) for (const b of B) {
        if (a === b) continue; let [V, n, p0] = q;
        if (n === 6) { const far = H[j].h === 2 ? a : b; if (H[far].h !== 2 && !/^(O|N|S)$/.test(H[far].el)) [V, n, p0] = [2, 3, 180]; } // sp² uçtaki komşu sp² değilse üç dönemli
        tors.push([a, j, k, b, (n * p0 * Math.PI) / 180, V / 2 / count, n]);
      }
      if (ring || q[0] > 12) continue;
      const side = reach(nb, j, k); if (!side) continue;
      const small = 2 * side.length <= atoms.length; rot.push({ j, k, side: small ? side : reach(nb, k, j), heavy: A.some((x) => atoms[x].el !== 'H') && B.some((x) => atoms[x].el !== 'H') });
    }
    return { tors, rot, hyb: H.map((q) => q.h) };
  }
  /** j–k bağı kesilince k tarafında kalan atomlar (k hariç). */
  function reach(nb, j, k) { const seen = new Set([j, k]); const q = [k]; while (q.length) for (const b of nb[q.shift()] || []) if (!seen.has(b)) { seen.add(b); q.push(b); } seen.delete(j); seen.delete(k); return seen.size ? [...seen] : null; }

  /** side atomlarını o noktasından geçen u (birim) ekseni çevresinde a radyan döndürür. */
  function turn(x, side, o, u, a) {
    const c = Math.cos(a); const s = Math.sin(a); const [ux, uy, uz] = u; const ox = x[3 * o]; const oy = x[3 * o + 1]; const oz = x[3 * o + 2];
    for (const i of side) {
      const p = x[3 * i] - ox; const q = x[3 * i + 1] - oy; const r = x[3 * i + 2] - oz; const d = (ux * p + uy * q + uz * r) * (1 - c);
      x[3 * i] = ox + c * p + s * (uy * r - uz * q) + ux * d; x[3 * i + 1] = oy + c * q + s * (uz * p - ux * r) + uy * d; x[3 * i + 2] = oz + c * r + s * (ux * q - uy * p) + uz * d;
    }
  }
  /** Dönme hamleleri: bakışık öneri ve Metropolis ölçütü; hedef dağılım değişmez. Kabul sayısını döndürür. */
  function moves(sys, st, n, T, rnd, W) {
    const md = MD(); const R = sys.rot.some((q) => q.heavy) ? sys.rot.filter((q) => q.heavy) : sys.rot; if (!R.length) return 0;
    let ok = 0;
    for (let m = 0; m < n; m++) {
      const q = R[Math.floor(rnd() * R.length) % R.length]; W.x.set(st.x);
      const u = [0, 1, 2].map((c) => st.x[3 * q.k + c] - st.x[3 * q.j + c]); const l = len(u) || 1;
      const a = rnd() < 0.5 ? (rnd() * 2 - 1) * Math.PI : [-1, 1][Math.floor(rnd() * 2)] * (2 * Math.PI) / 3 + (rnd() + rnd() - 1) * 0.35;
      turn(W.x, q.side, q.k, u.map((v) => v / l), a);
      const E = md.energy(sys, W.x, W.F);
      if (E <= st.E || rnd() < Math.exp((st.E - E) / (md.KB * T))) { st.x.set(W.x); st.F.set(W.F); st.E = E; ok++; }
    }
    return ok;
  }

  /** n atomlu yapı için kendiliğinden ayar: kare sayısı ve aralığı, işlem birkaç saniyede bitecek kadar. */
  function autoPlan(n, o = {}) {
    const frames = n <= 30 ? 12000 : n <= 60 ? 8000 : n <= 120 ? 4000 : n <= 250 ? 1500 : 500; const stride = n <= 120 ? 10 : 20; const equil = 2000;
    return plan({ T: 300, seed: 1, stride, equil, steps: equil + frames * stride, ...o });
  }

  /**
   * Kare üreteci. Her adımda { i, n, frame, time, T } verir; frame Float32Array (x, y, z … Å), time ps.
   * Çağıran iki kare arasında olayları işleyebilir ya da durabilir (for…of içinde break).
   */
  function* stream(atoms, nb, order, o = {}) {
    const p = plan(o);
    const sys = build(atoms, nb, order);
    const rnd = rng(p.seed);
    const md = MD();
    const st = md.start(sys, p.T, rnd);
    const W = { x: new Float64Array(3 * sys.n), F: new Float64Array(3 * sys.n) }; let tried = 0; let taken = 0;
    const per = Math.min(12, 2 * Math.max(1, sys.rot.filter((q) => q.heavy).length)); // kare başına hamle
    for (let e = 0; e < p.equil; e += 100) { md.run(sys, st, Math.min(100, p.equil - e), { T: p.T, dt: p.dt, rnd }); moves(sys, st, per, p.T, rnd, W); yield { i: 0, n: p.frames, warm: true }; }
    const n = p.frames;
    for (let i = 0; i < n; i++) {
      md.run(sys, st, p.stride, { T: p.T, dt: p.dt, rnd });
      if (sys.rot.length) { tried += per; taken += moves(sys, st, per, p.T, rnd, W); }
      const f = new Float32Array(3 * sys.n);
      for (let k = 0; k < 3 * sys.n; k++) f[k] = st.x[k];
      yield { i, n, frame: f, time: ((p.equil + (i + 1) * p.stride) * p.dt) / 1000, T: md.temperature(sys, st), E: st.E, plan: p, turns: { tried, taken } };
    }
  }

  /** Örneklemenin kaydı: yüzeyin yanında ve raporda aynen gösterilir. */
  function meta(p, seen = {}) {
    return {
      kind: 'in-app', model: 'atom',
      engine: 'Uygulama içi yalın kuvvet alanı',
      T: p.T, dt: p.dt, steps: p.steps, stride: p.stride, equil: p.equil, seed: p.seed, frames: p.frames,
      length: (p.steps * p.dt) / 1000,
      turns: seen.turns || null,
      meanE: seen.meanE == null ? null : seen.meanE,
      meanT: seen.meanT == null ? null : seen.meanT,
      drift: seen.drift == null ? null : seen.drift,
      note: NOTE,
    };
  }

  function run(atoms, nb, order, o = {}) {
    const frames = [];
    const times = [];
    let sT = 0;
    let sE = 0;
    let turns = null;
    let e0 = null;
    let eN = null;
    let p = plan(o);
    for (const q of stream(atoms, nb, order, o)) {
      if (q.warm) continue;
      frames.push(q.frame); times.push(q.time); sT += q.T; sE += q.E; turns = q.turns; p = q.plan;
      if (e0 == null) e0 = q.E;
      eN = q.E;
    }
    const seen = frames.length ? { meanT: sT / frames.length, meanE: sE / frames.length, turns, drift: eN - e0 } : {};
    return { frames, times, meta: meta(p, seen) };
  }

  /* ---------- kolektif değişken adayları: yapının kendisinden ---------- */

  const vec = (f, i, j) => [f[3 * j] - f[3 * i], f[3 * j + 1] - f[3 * i + 1], f[3 * j + 2] - f[3 * i + 2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const dist = (f, i, j) => len(vec(f, i, j));

  /** Burulma açısı (derece, −180…180). */
  function torsion(f, [i, j, k, l]) {
    const b1 = vec(f, i, j); const b2 = vec(f, j, k); const b3 = vec(f, k, l); // anti biçim ±180°, cis 0°
    const n1 = cross(b1, b2); const n2 = cross(b2, b3);
    return (Math.atan2(len(b2) * dot(b1, n2), dot(n1, n2)) * 180) / Math.PI;
  }
  /** Dönme yarıçapı (Å): atom kütlesi ayrımı yapılmaz, geometrik. */
  function gyration(f) {
    const n = f.length / 3; const c = [0, 0, 0];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) c[k] += f[3 * i + k] / n;
    let s = 0;
    for (let i = 0; i < n; i++) s += (f[3 * i] - c[0]) ** 2 + (f[3 * i + 1] - c[1]) ** 2 + (f[3 * i + 2] - c[2]) ** 2;
    return Math.sqrt(s / n);
  }
  /** Bağ bir halkanın içinde mi: bağ kaldırılınca iki uç hâlâ bağlı kalıyorsa evet. */
  function inRing(nb, j, k) {
    const seen = new Set([j]); const q = [j];
    while (q.length) {
      const a = q.shift();
      for (const b of nb[a] || []) { if (a === j && b === k) continue; if (b === k) return true; if (!seen.has(b)) { seen.add(b); q.push(b); } }
    }
    return false;
  }
  /** Dönebilen bağların burulma dörtlüleri: uçta olmayan, halkada olmayan, tek bağlar. */
  function torsions(atoms, nb, order = () => 1, max = 8) {
    const out = [];
    for (let j = 0; j < atoms.length; j++) {
      for (const k of nb[j] || []) {
        if (k <= j) continue;
        if ((nb[j] || []).length < 2 || (nb[k] || []).length < 2) continue;
        if (order(j, k) >= 2) continue;
        if (inRing(nb, j, k)) continue;
        const pick = (a, b) => (nb[a] || []).filter((x) => x !== b).sort((x, y) => (atoms[y].el !== 'H') - (atoms[x].el !== 'H') || x - y)[0]; // uçta önce ağır atom
        const i = pick(j, k); const l = pick(k, j);
        if (i == null || l == null || i === l) continue;
        out.push([i, j, k, l]);
      }
    }
    const H = (q) => (atoms[q[0]].el === 'H' || atoms[q[3]].el === 'H' ? 1 : 0);
    return out.map((q, i) => [q, i]).sort((a, b) => H(a[0]) - H(b[0]) || a[1] - b[1]).slice(0, max).map((q) => q[0]);
  }
  const label = (atoms, q) => q.map((i) => `${(atoms[i] && atoms[i].el) || '?'}${i + 1}`).join('–');

  /**
   * Örneklenen karelerden kolektif değişken çizelgesi (COLVAR biçimi, dosyaya yazılmaz).
   * Önce dönebilen burulmalar; bunlar yoksa ya da azsa dönme yarıçapı ve en uzak atom çifti eklenir.
   * Sütunlar gözlenen değişime göre sıralanır: ilk iki sütun yüzeyin eksenleri olur.
   */
  function colvar(frames, times, atoms, nb, order = () => 1) {
    if (!frames.length) return null;
    const f0 = frames[0]; const heavy = atoms.map((a) => a.el !== 'H');
    const defs = torsions(atoms, nb, order, 12).map((q, i) => ({ id: `burulma${i + 1}`, name: `Burulma ${label(atoms, q)}`, unit: '°', period: 'deg', kind: heavy[q[0]] && heavy[q[3]] ? 'bag' : 'uc', get: (f) => torsion(f, q) }));
    const A = atoms.map((_a, i) => i).filter((i) => heavy[i]); const use = A.length > 2 ? A : atoms.map((_a, i) => i);
    let far = [0, 0]; let fd = -1;
    for (let a = 0; a < use.length; a++) for (let b = a + 1; b < use.length; b++) { const d = dist(f0, use[a], use[b]); if (d > fd) { fd = d; far = [use[a], use[b]]; } }
    defs.push({ id: 'yaricap', name: 'Dönme yarıçapı', unit: 'Å', period: '', kind: 'bicim', get: gyration });
    if (atoms.length > 2) defs.push({ id: 'uzaklik', name: `Uzaklık ${label(atoms, far)}`, unit: 'Å', period: '', kind: 'bicim', get: (f) => dist(f, far[0], far[1]) });
    const CV = M3D.FelCV; // açık yapıya çakıştırılmış sapma; çakıştırma işlevi serbest enerji çekirdeğindedir
    if (CV && use.length > 2) { const I = Int32Array.from(use); const ref = CV.centered(Float64Array.from(atoms.flatMap((a) => [a.x, a.y, a.z])), I); defs.push({ id: 'rmsd_yapi', name: 'Açık yapıdan RMSD', unit: 'Å', period: '', kind: 'bicim', get: (f) => CV.fit(ref.r, f, I) }); }
    const series = defs.map((d) => frames.map((f) => d.get(f)));
    const spread = series.map((v, i) => (defs[i].period === 'deg' ? circSd(v) : sd(v)));
    // Eksen sırası: ağır atom burulmaları, biçim ölçüleri, yalnız hidrojeni döndüren uçlar; dönebilen bağ yoksa uçlar başa geçer
    const rank = { bag: 0, bicim: 1, uc: defs.some((d) => d.kind === 'bag') ? 2 : 0 };
    const size = (i) => spread[i] / (defs[i].period === 'deg' ? 180 : Math.max(0.5, Math.abs(mean(series[i]))));
    const idx = defs.map((_d, i) => i).sort((a, b) => rank[defs[a].kind] - rank[defs[b].kind] || size(b) - size(a));
    const cols = idx.map((i) => ({ def: defs[i], values: series[i], spread: spread[i] }));
    const head = [`#! FIELDS time ${cols.map((c) => c.def.id).join(' ')}`];
    for (const c of cols) {
      if (c.def.period === 'deg') head.push(`#! SET min_${c.def.id} -180`, `#! SET max_${c.def.id} 180`);
      head.push(`#! SET unit_${c.def.id} ${c.def.unit}`);
    }
    const rows = frames.map((_f, r) => [times[r], ...cols.map((c) => c.values[r])].map((v) => (Math.round(v * 1e4) / 1e4).toString()).join(' '));
    return { text: `${head.join('\n')}\n${rows.join('\n')}\n`, axes: cols.map((c) => ({ name: c.def.name, unit: c.def.unit, period: c.def.period, spread: c.spread })), stats: cols.map((c) => ({ field: c.def.id, name: c.def.name, unit: c.def.unit, ...stat(c.values, c.def.period) })) };
  }
  const mean = (v) => v.reduce((a, b) => a + b, 0) / (v.length || 1);
  const sd = (v) => { const m = mean(v); return Math.sqrt(mean(v.map((x) => (x - m) ** 2))); };
  /** Bir değişkenin özeti; açıda ortalama dairesel alınır. */
  function stat(v, period = '') {
    let lo = Infinity; let hi = -Infinity; for (const x of v) { if (x < lo) lo = x; if (x > hi) hi = x; }
    const m = period === 'deg' ? (Math.atan2(mean(v.map((x) => Math.sin((x * Math.PI) / 180))), mean(v.map((x) => Math.cos((x * Math.PI) / 180)))) * 180) / Math.PI : mean(v);
    return { mean: m, sd: period === 'deg' ? circSd(v) : sd(v), min: lo, max: hi };
  }
  /** Dairesel standart sapma (derece): açının iki ucu aynı noktadır. */
  function circSd(v) {
    const c = mean(v.map((x) => Math.cos((x * Math.PI) / 180)));
    const s = mean(v.map((x) => Math.sin((x * Math.PI) / 180)));
    const R = Math.min(1, Math.hypot(c, s));
    return (Math.sqrt(Math.max(0, -2 * Math.log(R || 1e-12))) * 180) / Math.PI;
  }

  /* ---------- büyük yapılar: elastik ağ modeli (kalıntı başına bir nokta) ---------- */

  const NET = { min: 20, max: 2500, cut: 12, cutN: 18, k: 1, mass: 110, c1: 0.98 }; // sertlik kcal/mol/Å², kesme Å (Biophys. J. 2001, 80, 505)
  const residue = (a) => `${a.chain || ''}|${a.resi}|${a.icode || ''}`;
  /** Protein ve nükleik asit kalıntılarının temsil noktaları: Cα ve C4′. */
  function beadsOf(at) {
    const seen = new Set(); const out = [];
    for (const a of at || []) {
      const nm = String(a.atom || '').trim(); const ca = nm === 'CA' && String(a.elem || '').toUpperCase() === 'C'; if (!ca && nm !== "C4'" && nm !== 'C4*') continue;
      if (a.hetflag && !/^(MSE|SEP|TPO|PTR|CSO|HYP|MLY|KCX)$/.test(String(a.resn || ''))) continue;
      const key = residue(a); if (seen.has(key)) continue; seen.add(key); out.push({ x: a.x, y: a.y, z: a.z, elem: 'C', atom: ca ? 'CA' : "C4'", resn: a.resn, resi: a.resi, icode: a.icode || '', chain: a.chain || '', nuc: !ca });
    }
    return out;
  }
  function choose(at) {
    const n = beadsOf(at).length;
    return n >= NET.min ? { kind: 'ag', beads: n } : { kind: 'atom', atoms: (at || []).length };
  }
  /** Ağ: en büyük bağlı parça; çok büyük yapıda her m. kalıntı alınır ve kesme aynı komşu sayısı için büyütülür. */
  function network(at) {
    let B = beadsOf(at); const all = B.length; if (all < NET.min) throw new Error(`Ağ modeli için en az ${NET.min} kalıntı gerekir.`);
    const every = Math.ceil(all / NET.max); if (every > 1) B = B.filter((_b, i) => i % every === 0);
    const grow = Math.cbrt(every); const R = NET.cutN * grow; const cells = new Map(); const c = (v) => Math.floor(v / R);
    B.forEach((b, i) => { const k = `${c(b.x)},${c(b.y)},${c(b.z)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); });
    let S = []; const nb = B.map(() => []);
    B.forEach((b, i) => { for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) for (const j of cells.get(`${c(b.x) + p},${c(b.y) + q},${c(b.z) + r}`) || []) { if (j <= i) continue; const d = Math.hypot(b.x - B[j].x, b.y - B[j].y, b.z - B[j].z); if (d > 0.5 && d < (b.nuc || B[j].nuc ? NET.cutN : NET.cut) * grow) { S.push([i, j, d]); nb[i].push(j); nb[j].push(i); } } });
    const comp = new Int32Array(B.length).fill(-1); let best = 0; let size = 0;
    for (let i = 0, id = 0; i < B.length; i++) { if (comp[i] >= 0) continue; const q = [i]; comp[i] = id; for (let h = 0; h < q.length; h++) for (const j of nb[q[h]]) if (comp[j] < 0) { comp[j] = id; q.push(j); } if (q.length > size) { size = q.length; best = id; } id++; }
    if (size < B.length) { const at2 = new Int32Array(B.length).fill(-1); let n = 0; B.forEach((_b, i) => { if (comp[i] === best) at2[i] = n++; }); S = S.filter((q) => comp[q[0]] === best).map((q) => [at2[q[0]], at2[q[1]], q[2]]); B = B.filter((_b, i) => comp[i] === best); }
    const nuc = B.filter((b) => b.nuc).length; // nükleik asitte noktalar seyrektir, kesme uzundur; karma yapıda ikisi de yazılır
    return { beads: B, springs: S, cut: (nuc === B.length ? NET.cutN : NET.cut) * grow, cutN: nuc && nuc < B.length ? NET.cutN * grow : null, every, residues: all };
  }
  /** Adım, en sert yayın dönemine göre seçilir; kare aralığı en yavaş ortak hareketin sönmesine yetecek kadardır. */
  function netPlan(net, o = {}) {
    const deg = new Int32Array(net.beads.length); for (const [i, j] of net.springs) { deg[i]++; deg[j]++; }
    const w = Math.sqrt((2 * deg.reduce((a, b) => Math.max(a, b), 1) * NET.k * 4.184e-4) / NET.mass); const dt = Math.round(0.8 / w);
    const frames = Math.round(cl(o.frames, 20, LIM.frames, net.springs.length > 8000 ? 800 : 1500)); const stride = Math.round(cl(o.stride, 1, 2000, net.springs.length > 8000 ? 25 : 40)); const equil = 2000;
    return { T: cl(o.T, 1, 2000, 300), dt, stride, equil, steps: equil + frames * stride, frames, seed: Math.floor(cl(o.seed, 1, 1e9, 1)) };
  }
  /** Langevin adımları (yarım itme, yarım yol, sıcaklık, yarım yol, yarım itme). */
  function* netStream(net, p) {
    const n = net.beads.length; const m = net.springs.length; const I = Int32Array.from(net.springs, (q) => q[0] * 3); const J = Int32Array.from(net.springs, (q) => q[1] * 3); const D = Float64Array.from(net.springs, (q) => q[2]);
    const x = Float64Array.from(net.beads.flatMap((b) => [b.x, b.y, b.z])); const v = new Float64Array(3 * n); const F = new Float64Array(3 * n); const rnd = rng(p.seed);
    const acc = 4.184e-4 / NET.mass; const s0 = Math.sqrt(MD().KB * p.T * acc); const c2 = Math.sqrt(1 - NET.c1 * NET.c1) * s0; const half = 0.5 * p.dt * acc; let E = 0;
    const G = new Float64Array(3 * n + 1); const fill = () => { for (let i = 0; i < 3 * n; i += 2) { const r = Math.sqrt(-2 * Math.log(1 - rnd())); const a = 2 * Math.PI * rnd(); G[i] = r * Math.cos(a); G[i + 1] = r * Math.sin(a); } };
    const force = () => {
      F.fill(0); let e0 = 0; const k = NET.k;
      for (let q = 0; q < m; q++) { const i = I[q]; const j = J[q]; const dx = x[i] - x[j]; const dy = x[i + 1] - x[j + 1]; const dz = x[i + 2] - x[j + 2]; const r = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; const e = r - D[q]; e0 += e * e; const g = (-k * e) / r; F[i] += g * dx; F[i + 1] += g * dy; F[i + 2] += g * dz; F[j] -= g * dx; F[j + 1] -= g * dy; F[j + 2] -= g * dz; }
      return 0.5 * k * e0;
    };
    const go = (k) => { const c1 = NET.c1; const d2 = 0.5 * p.dt; for (let s = 0; s < k; s++) { fill(); for (let i = 0; i < 3 * n; i++) { let u = v[i] + half * F[i]; x[i] += d2 * u; u = c1 * u + c2 * G[i]; x[i] += d2 * u; v[i] = u; } E = force(); for (let i = 0; i < 3 * n; i++) v[i] += half * F[i]; } };
    const center = () => { for (let c = 0; c < 3; c++) { let a = 0; let b = 0; for (let i = 0; i < n; i++) { a += v[3 * i + c]; b += x[3 * i + c]; } a /= n; b = b / n - c0[c]; for (let i = 0; i < n; i++) { v[3 * i + c] -= a; x[3 * i + c] -= b; } } };
    const c0 = [0, 1, 2].map((c) => net.beads.reduce((a, b) => a + [b.x, b.y, b.z][c], 0) / n); fill(); for (let i = 0; i < 3 * n; i++) v[i] = s0 * G[i]; E = force();
    for (let e = 0; e < p.equil; e += 50) { go(Math.min(50, p.equil - e)); center(); if (e % 500 === 0) yield { i: 0, n: p.frames, warm: true }; }
    for (let i = 0; i < p.frames; i++) { go(p.stride); center(); let K = 0; for (let q = 0; q < 3 * n; q++) K += v[q] * v[q]; yield { i, n: p.frames, frame: Float32Array.from(x), time: ((p.equil + (i + 1) * p.stride) * p.dt) / 1000, T: K / (acc * (3 * n - 3) * MD().KB), E, plan: p }; }
  }
  function netMeta(net, p, seen = {}) { return { ...meta(p, seen), engine: 'Uygulama içi elastik ağ modeli', model: 'ag', beads: net.beads.length, residues: net.residues, springs: net.springs.length, cut: net.cut, cutN: net.cutN, every: net.every, note: NET_NOTE }; }
  /** Noktaların PDB metni: kalıntı adları ve numaraları korunur, çok harfli zincir adları tek harfe eşlenir. */
  function netTop(net) {
    const ids = new Map(); const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; const used = new Set(net.beads.map((b) => b.chain).filter((q) => q.length === 1));
    const chain = (q) => { if (q.length === 1) return q; if (!ids.has(q)) { const c = [...L].find((z) => !used.has(z)) || 'A'; used.add(c); ids.set(q, c); } return ids.get(q); };
    const num = (v) => v.toFixed(3).padStart(8);
    return `${net.beads.map((b, i) => `ATOM  ${String((i + 1) % 100000).padStart(5)}  ${b.atom.padEnd(3)} ${String(b.resn || 'UNK').slice(0, 3).padStart(3)} ${chain(b.chain)}${String((((b.resi || 1) % 10000) + 10000) % 10000).padStart(4)}    ${num(b.x)}${num(b.y)}${num(b.z)}  1.00  0.00           C`).join('\n')}\nEND\n`;
  }

  /** Ağ modelinde hazır değişkenler: ilk ikisi eksendir. Seçim dili js/selection.js'nindir. */
  function netDefs(net) {
    const all = (type, params = {}, sels = { a: 'hepsi' }) => ({ type, sels, params });
    return [all('rmsd', { ref: 'top' }, { a: 'hepsi', fit: '' }), all('rg', { center: 'geom' }), { ...all('distance', { center: 'geom' }, { a: 'no 1', b: `no ${net.beads.length}` }), label: 'Uçtan uca uzaklık' },
      ...(net.beads.length <= 300 ? [all('pca', { features: 'cart', component: 1 }), all('pca', { features: 'cart', component: 2 })] : [])];
  }
  /**
   * Gösterim: noktaların yer değiştirmesi omurga atomlarına (nükleik asitte bütün ağır atomlara) kalıntı kalıntı taşınır.
   * Yan zincirler modelde olmadığından çizilmez. shift(x) → atom konumları; x, başvuruya çakıştırılmış nokta konumlarıdır.
   */
  function body(at, net) {
    const own = new Map(net.beads.map((b, i) => [residue(b), i])); const nuc = new Map(beadsOf(at).map((b) => [residue(b), b])); const A = []; const H = []; const near = new Map();
    for (const a of at) {
      const k = residue(a); const r = nuc.get(k); if (!r || String(a.elem).toUpperCase() === 'H' || (!r.nuc && !/^(N|CA|C|O)$/.test(String(a.atom).trim()))) continue;
      A.push(a); if (own.has(k)) { H.push([[own.get(k), 1]]); continue; }
      if (!near.has(k)) { const L = net.beads.map((b, i) => [i, Math.hypot(b.x - r.x, b.y - r.y, b.z - r.z)]).sort((p, q) => p[1] - q[1]).slice(0, 3); const W = L.reduce((t, q) => t + 1 / q[1], 0); near.set(k, L.map(([i, d]) => [i, 1 / d / W])); }
      H.push(near.get(k));
    }
    const base = Float32Array.from(net.beads.flatMap((b) => [b.x, b.y, b.z]));
    return {
      struct: { atoms: A.map((a) => ({ elem: a.elem, atom: a.atom, resn: a.resn, resi: a.resi, chain: a.chain, hetflag: false })), bonds: [] }, base,
      shift(x) { const o = new Float32Array(3 * A.length); A.forEach((a, i) => { for (let c = 0; c < 3; c++) { let d = 0; for (const [b, w] of H[i]) d += w * (x[3 * b + c] - base[3 * b + c]); o[3 * i + c] = [a.x, a.y, a.z][c] + d; } }); return o; },
    };
  }

  /* ---------- sahneden çözümlemeye ---------- */

  const MASSY = (el) => (el === 'H' ? 0 : 1);
  /** En büyük bağlı parça (ağır atom sayısına göre): tuz iyonları, su ve ikinci moleküller örneklemeye girmez. */
  function largest(atoms, nb) {
    const id = new Int32Array(atoms.length).fill(-1); let best = []; let top = -1; let parts = 0;
    for (let i = 0; i < atoms.length; i++) { if (id[i] >= 0) continue; const q = [i]; id[i] = parts; for (let k = 0; k < q.length; k++) for (const j of nb[q[k]] || []) if (id[j] < 0) { id[j] = parts; q.push(j); } parts++; const w = q.reduce((t, j) => t + MASSY(atoms[j].el), 0) + q.length * 1e-6; if (w > top) { top = w; best = q; } }
    return { list: best.sort((a, b) => a - b), parts };
  }
  /** Yapının özeti: aynı atomlar ve konumlar aynı anahtarı verir; değişince çözümleme yenilenir. */
  function keyOf(at) { let h = 2166136261; const mix = (v) => { h = Math.imul(h ^ v, 16777619); }; for (const a of at) { mix(Math.round(a.x * 1000)); mix(Math.round(a.y * 1000)); mix(Math.round(a.z * 1000)); const e = String(a.elem || a.el || ''); mix(e.charCodeAt(0) * 256 + (e.charCodeAt(1) || 0)); } return `${at.length}:${(h >>> 0).toString(36)}`; }
  /**
   * Örneklemeyi baştan sona yürütür (iş parçacığında ya da sınamada): mol = { kind:'atom', atoms, nb, ord } ya da { kind:'ag', atoms }.
   * io.tick(p, kare, toplam) ilerleme, io.pause() ara, io.stopped() erken bitirme; erken bitince o ana kadarki kareler döner.
   */
  async function collect(mol, o = {}, { tick = null, pause = null, stopped = null } = {}) {
    const net = mol.kind === 'ag' ? network(mol.atoms) : null; const p = net ? netPlan(net, o) : autoPlan(mol.atoms.length, o); const order = (i, j) => mol.ord[i][mol.nb[i].indexOf(j)] || 1;
    const frames = []; const times = []; let sT = 0; let sE = 0; let e0 = null; let eN = null; let turns = null; let last = Date.now(); let halted = false;
    for (const q of net ? netStream(net, p) : stream(mol.atoms, mol.nb, order, p)) {
      if (!q.warm) { frames.push(q.frame); times.push(q.time); sT += q.T; sE += q.E; if (e0 == null) e0 = q.E; eN = q.E; turns = q.turns || null; }
      if (Date.now() - last > 50) { last = Date.now(); if (tick) tick(frames.length / p.frames, frames.length, p.frames); if (pause) await pause(); if (stopped && stopped()) { halted = true; break; } }
    }
    const n = frames.length; const q = { ...p, frames: n, steps: p.equil + n * p.stride }; const seen = n ? { meanT: sT / n, meanE: sE / n, turns, drift: eN - e0 } : {};
    return { frames, times, halted, meta: net ? netMeta(net, q, seen) : { ...meta(q, seen), ...describe(mol, order) }, colvar: net || !n ? null : colvar(frames, times, mol.atoms, mol.nb, order), top: net ? netTop(net) : null, defs: net ? netDefs(net) : null };
  }
  /** Molekülün örneklemeyi ilgilendiren sayıları. */
  function describe(mol, order) { const r = rules(mol.atoms, mol.nb, order).rot; return { atoms: mol.atoms.length, heavyAtoms: mol.atoms.reduce((t, a) => t + MASSY(a.el), 0), rotors: r.filter((q) => q.heavy).length, tips: r.filter((q) => !q.heavy).length }; }

  M3D.FelSample = { largest, keyOf, collect, body, netDefs, beadsOf, plan, autoPlan, build, stream, run, meta, rng, colvar, stat, torsions, torsion, gyration, inRing, circSd, hybrid, rules, choose, network, netPlan, netStream, netMeta, netTop, NOTE, NET_NOTE, NO_RATES, LIM, NET };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.FelSample;
}(typeof globalThis !== 'undefined' ? globalThis : this));
