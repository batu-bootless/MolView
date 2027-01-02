/*
 * Açık molekülden örnekleme (M3D.FelSample): dosya olmadan, uygulamada açık yapıdan kare üretir.
 * Uygulamanın kendi yalın kuvvet alanını (js/mini-md.js) Langevin sıcaklık denetimiyle çalıştırır;
 * çıkan kareler serbest enerji ekranının bellek yoluna (openFrames) verilir. Saf hesap, DOM yok.
 *
 *   plan(o)                        → { steps, stride, equil, T, dt, seed, frames } (sınırlar uygulanmış)
 *   build(atoms, nb, order)        → benzetim sistemi (MiniMD)
 *   stream(atoms, nb, order, o)    → üreteç: { i, n, frame, time, T } — çağıran istediği yerde durur
 *   run(atoms, nb, order, o)       → { frames, times, meta } (küçük yapılar için tek seferde)
 *   NOTE                           → yüzeyin yanında gösterilmesi gereken sınır metni
 *
 * Nicel değildir: terimler başlangıç geometrisinden türetilir, çözücü ve elektronik etkiler yoktur,
 * hidrojen kütlesi ağırlaştırılmıştır. Engel yüksekliği ve nüfus nicel okunmaz; ekranda böyle yazar.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const MD = () => M3D.MiniMD;
  const cl = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : d);

  /** Sınırlar: tarayıcıda donma ve bellek taşması olmadan çalışan en büyük değerler. */
  const LIM = { atoms: 600, frames: 5000, steps: 4e6 };

  const NOTE = 'Bu yüzey, uygulamanın içindeki yalın kuvvet alanıyla yapılan örneklemeden gelir: bağ, açı, burulma ve itme terimleri başlangıç geometrisinden türetilir, çözücü yoktur, yük ve elektronik etkiler hesaba katılmaz, hidrojen kütlesi ağırlaştırılmıştır. Havzaların yeri ve sayısı niteliksel okunur; engel yüksekliği, nüfus ve ΔG nicel değildir. Nicel yüzey için Hesap ekranındaki dinamiği (iyi ayarlı metadinamik, şemsiye örnekleme, ABF) kullanın.';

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
    return { T: cl(o.T, 1, 2000, 400), dt, steps, stride, equil, seed: Math.floor(cl(o.seed, 1, 1e9, 1)), frames: Math.max(0, frames) };
  }

  /** Sahnedeki atomlardan benzetim sistemi. atoms: [{ el, x, y, z }], nb: komşu dizinleri. */
  function build(atoms, nb, order = () => 1) {
    if (!MD()) throw new Error('Benzetim çekirdeği yüklenmedi.');
    if (!Array.isArray(atoms) || atoms.length < 2) throw new Error('Örnekleme için en az iki atomlu bir yapı gerekir.');
    if (atoms.length > LIM.atoms) throw new Error(`Bu yolla en çok ${LIM.atoms} atomlu yapılar örneklenir; daha büyük yapılar için Hesap ekranındaki dinamiği kullanın.`);
    return MD().build(atoms.map((a) => ({ el: a.el, x: a.x, y: a.y, z: a.z })), nb, order);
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
    if (p.equil) md.run(sys, st, p.equil, { T: p.T, dt: p.dt, rnd });
    const n = p.frames;
    for (let i = 0; i < n; i++) {
      md.run(sys, st, p.stride, { T: p.T, dt: p.dt, rnd });
      const f = new Float32Array(3 * sys.n);
      for (let k = 0; k < 3 * sys.n; k++) f[k] = st.x[k];
      yield { i, n, frame: f, time: ((p.equil + (i + 1) * p.stride) * p.dt) / 1000, T: md.temperature(sys, st), E: st.E, plan: p };
    }
  }

  /** Örneklemenin kaydı: yüzeyin yanında ve raporda aynen gösterilir. */
  function meta(p, seen = {}) {
    return {
      kind: 'in-app',
      engine: 'Uygulama içi yalın kuvvet alanı',
      T: p.T, dt: p.dt, steps: p.steps, stride: p.stride, equil: p.equil, seed: p.seed, frames: p.frames,
      length: (p.steps * p.dt) / 1000,
      meanT: seen.meanT == null ? null : seen.meanT,
      drift: seen.drift == null ? null : seen.drift,
      note: NOTE,
    };
  }

  function run(atoms, nb, order, o = {}) {
    const frames = [];
    const times = [];
    let sT = 0;
    let e0 = null;
    let eN = null;
    let p = plan(o);
    for (const q of stream(atoms, nb, order, o)) {
      frames.push(q.frame); times.push(q.time); sT += q.T; p = q.plan;
      if (e0 == null) e0 = q.E;
      eN = q.E;
    }
    const seen = frames.length ? { meanT: sT / frames.length, drift: eN - e0 } : {};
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
    const b1 = vec(f, j, i); const b2 = vec(f, j, k); const b3 = vec(f, k, l);
    const n1 = cross(b1, b2); const n2 = cross(b2, b3);
    const u = b2.map((x) => x / (len(b2) || 1));
    const m = cross(n1, u);
    return (Math.atan2(dot(m, n2), dot(n1, n2)) * 180) / Math.PI;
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
        const i = (nb[j] || []).find((x) => x !== k);
        const l = (nb[k] || []).find((x) => x !== j);
        if (i == null || l == null) continue;
        out.push([i, j, k, l]);
      }
    }
    return out.slice(0, max);
  }
  const label = (atoms, q) => q.map((i) => `${(atoms[i] && atoms[i].el) || '?'}${i + 1}`).join('–');

  /**
   * Örneklenen karelerden kolektif değişken çizelgesi (COLVAR biçimi, dosyaya yazılmaz).
   * Önce dönebilen burulmalar; bunlar yoksa ya da azsa dönme yarıçapı ve en uzak atom çifti eklenir.
   * Sütunlar gözlenen değişime göre sıralanır: ilk iki sütun yüzeyin eksenleri olur.
   */
  function colvar(frames, times, atoms, nb, order = () => 1) {
    if (!frames.length) return null;
    const f0 = frames[0];
    const defs = torsions(atoms, nb, order).map((q, i) => ({ id: `burulma${i + 1}`, name: `Burulma ${label(atoms, q)}`, unit: '°', period: 'deg', get: (f) => torsion(f, q) }));
    let far = [0, 0]; let fd = -1;
    for (let i = 0; i < atoms.length; i++) for (let j = i + 1; j < atoms.length; j++) { const d = dist(f0, i, j); if (d > fd) { fd = d; far = [i, j]; } }
    if (defs.length < 2) {
      defs.push({ id: 'yaricap', name: 'Dönme yarıçapı', unit: 'Å', period: '', get: gyration });
      if (atoms.length > 2) defs.push({ id: 'uzaklik', name: `Uzaklık ${label(atoms, far)}`, unit: 'Å', period: '', get: (f) => dist(f, far[0], far[1]) });
    }
    const series = defs.map((d) => frames.map((f) => d.get(f)));
    const spread = series.map((v, i) => (defs[i].period === 'deg' ? circSd(v) : sd(v)));
    const idx = defs.map((_d, i) => i).sort((a, b) => spread[b] / (defs[b].period === 'deg' ? 180 : Math.max(0.5, Math.abs(mean(series[b])))) - spread[a] / (defs[a].period === 'deg' ? 180 : Math.max(0.5, Math.abs(mean(series[a])))));
    const cols = idx.map((i) => ({ def: defs[i], values: series[i], spread: spread[i] }));
    const head = [`#! FIELDS time ${cols.map((c) => c.def.id).join(' ')}`];
    for (const c of cols) {
      if (c.def.period === 'deg') head.push(`#! SET min_${c.def.id} -180`, `#! SET max_${c.def.id} 180`);
      head.push(`#! SET unit_${c.def.id} ${c.def.unit}`);
    }
    const rows = frames.map((_f, r) => [times[r], ...cols.map((c) => c.values[r])].map((v) => (Math.round(v * 1e4) / 1e4).toString()).join(' '));
    return { text: `${head.join('\n')}\n${rows.join('\n')}\n`, axes: cols.map((c) => ({ name: c.def.name, unit: c.def.unit, period: c.def.period, spread: c.spread })) };
  }
  const mean = (v) => v.reduce((a, b) => a + b, 0) / (v.length || 1);
  const sd = (v) => { const m = mean(v); return Math.sqrt(mean(v.map((x) => (x - m) ** 2))); };
  /** Dairesel standart sapma (derece): açının iki ucu aynı noktadır. */
  function circSd(v) {
    const c = mean(v.map((x) => Math.cos((x * Math.PI) / 180)));
    const s = mean(v.map((x) => Math.sin((x * Math.PI) / 180)));
    const R = Math.min(1, Math.hypot(c, s));
    return (Math.sqrt(Math.max(0, -2 * Math.log(R || 1e-12))) * 180) / Math.PI;
  }

  M3D.FelSample = { plan, build, stream, run, meta, rng, colvar, torsions, torsion, gyration, inRing, circSd, NOTE, LIM };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.FelSample;
}(typeof globalThis !== 'undefined' ? globalThis : this));
