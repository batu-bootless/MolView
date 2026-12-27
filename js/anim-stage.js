/*
 * Animatörün sahnesi: sunumu 3B sahnede bir karede gösterir. Hedefler geçici modellere bölünür; saydamlık ve katı
 * hareket çizim nesnesinde değişir (yapı yeniden üretilmez), yalnız şekil değiştiren parçalar yeniden çizilir.
 * Kapanınca geçici modeller silinir ve sahne ilk haline döner.
 *
 *   M3D.AnimStage.init({ viewer, bu })
 *   open(sunum) / set(kare) / refresh(sunum) / close()      active, frame
 *   sample(sunum, öğe)    öğenin aralığındaki atom konumları: [[x, y, z, …], …]
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const GHOST = 5e6;
  const SIM_MAX = 1500;

  let env = null;
  let S = null; // açık sunum: { show, key, plan, parts, back, frame, camera }
  const subs = [];
  const V = () => env.viewer;
  const fire = () => { for (const f of subs) f(); };

  /* ---------- katmanlar ---------- */
  function layerOf(atoms) {
    const I = M3D.Selection.index(atoms);
    const xyz = new Float32Array(atoms.length * 3);
    atoms.forEach((a, i) => { xyz[3 * i] = a.x; xyz[3 * i + 1] = a.y; xyz[3 * i + 2] = a.z; });
    return { n: atoms.length, xyz, res: I.resOf, chain: atoms.map((a) => a.chain || ''), comp: I.comp, atoms };
  }
  function layers(show) {
    const base = layerOf(V().atoms);
    const out = { base };
    for (const it of show.items) {
      if (it.on === false || !it.target) continue;
      const k = M3D.Animator.layerOf(it.target);
      if (out[k]) continue;
      if (k.startsWith('rep:')) out[k] = { ...base, rep: it.target.rep };
      else if (k.startsWith('ov:')) { const o = V().overlays.find((x) => String(x.id) === String(it.target.id)); if (o) out[k] = { ...layerOf(o.atoms), overlay: o }; }
    }
    return out;
  }
  const WATER = new Set(['HOH', 'WAT', 'DOD', 'H2O', 'SOL', 'TIP', 'TIP3']);
  function repStyle(rep) {
    const v = V();
    const show = (a) => (v.state.showH || M3D.Selection.elem(a) !== 'H') && !v.hiddenAtoms.has(a.index);
    const water = (a) => WATER.has(String(a.resn || '').trim());
    if (rep === 'cartoon') { const c = v.colorSpec('cartoon'); return (a) => (!a.hetflag && !water(a) && show(a) ? { cartoon: { ...c } } : {}); }
    const c = v.colorSpec('atom');
    const st = { stick: { stick: { radius: 0.2, ...c } }, ballstick: { stick: { radius: 0.13, ...c }, sphere: { scale: 0.26, ...c } }, spacefill: { sphere: { scale: 1, ...c } }, line: { line: { ...c } } }[rep] || {};
    return (a) => (show(a) && !water(a) ? Object.fromEntries(Object.entries(st).map(([k, x]) => [k, { ...x }])) : {});
  }
  const bare = (a) => { const c = { ...a }; delete c.model; delete c.callback; c.clickable = false; c.hoverable = false; c.contextMenuEnabled = false; return c; };

  /* ---------- parçaların modelleri ---------- */
  function buildPart(part, L) {
    const v = V().v;
    const at = L.atoms;
    const on = new Set(part.atoms);
    const style = L.rep ? repStyle(L.rep) : (a) => a.style || {};
    const idx = at[0] ? at.map((a) => a.index) : [];
    const pos = new Map(idx.map((x, i) => [x, i]));
    const list = [];
    const src = []; // modeldeki atom → [a, b]: b verilirse iki atomun ortası (parçalar arası bağın yarısı)
    let ghost = 0;
    let ribbon = false;
    for (const i of part.atoms) {
      const a = bare(at[i]);
      a.style = style(at[i]);
      a.bonds = (at[i].bonds || []).slice();
      a.bondOrder = (at[i].bondOrder || []).slice();
      if (a.style.cartoon) ribbon = true;
      list.push(a);
      src.push([i, -1]);
      if (!a.style.stick && !a.style.line) continue;
      a.bonds.forEach((b, k) => {
        const j = pos.get(b);
        if (j == null || on.has(j)) return;
        const sj = style(at[j]);
        if (!sj.stick && !sj.line) return;
        const g = { ...a, index: GHOST + ghost, serial: GHOST + ghost, x: (at[i].x + at[j].x) / 2, y: (at[i].y + at[j].y) / 2, z: (at[i].z + at[j].z) / 2, bonds: [a.index], bondOrder: [a.bondOrder[k] || 1], style: a.style.stick ? { stick: a.style.stick } : { line: a.style.line } };
        a.bonds[k] = g.index;
        ghost++;
        list.push(g);
        src.push([i, j]);
      });
    }
    // Kurdele kesilmesin: parçanın ucundaki kalıntılara bir komşu kalıntı eklenir
    if (ribbon && part.atoms.length < at.length) {
      const R = M3D.Selection.index(at);
      const keys = [...R.residues.keys()];
      const mine = new Set(part.atoms.map((i) => R.resOf[i]));
      const add = [];
      keys.forEach((k, n) => {
        if (mine.has(k)) return;
        const r = R.residues.get(k);
        const next = [keys[n - 1], keys[n + 1]].some((x) => x != null && mine.has(x) && R.residues.get(x).chain === r.chain);
        if (next) for (const i of r.atoms) { const s = style(at[i]); if (s.cartoon) add.push([i, s.cartoon]); }
      });
      if (add.length) {
        const all = list.map((a, n) => ({ a, s: src[n], o: s0(src[n]) })).concat(add.map(([i, c]) => { const a = bare(at[i]); a.style = { cartoon: c }; a.bonds = []; a.bondOrder = []; return { a, s: [i, -1], o: i }; }));
        all.sort((p, q) => p.o - q.o);
        list.length = 0; src.length = 0;
        for (const x of all) { list.push(x.a); src.push(x.s); }
      }
    }
    const m = v.addModel();
    m.addAtoms(list);
    const p = { ...part, model: m, src, L, dirty: false, halo: null };
    if (part.glow) {
      const h = v.addModel();
      const it = part.by.map(([i]) => S.show.items[i]).find((x) => x.type === 'flash');
      h.addAtoms(part.atoms.filter((i) => Object.keys(style(at[i])).length).map((i) => { const a = bare(at[i]); a.bonds = []; a.bondOrder = []; const s = style(at[i]); a.style = { sphere: { radius: s.sphere ? (s.sphere.radius || 1.7 * (s.sphere.scale || 0.26)) + 0.22 : 0.62, color: it ? it.params.color : '#ffd54a' } }; return a; }));
      p.halo = h;
      p.haloSrc = part.atoms.filter((i) => Object.keys(style(at[i])).length).map((i) => [i, -1]);
    }
    return p;
  }
  const s0 = (s) => s[0];

  const each = (o, f) => { f(o); for (const c of o.children || []) each(c, f); };
  function setObj(o, op, m) {
    if (!o) return;
    const see = op > 0.004;
    o.setVisible(see);
    if (!see) return;
    each(o, (n) => {
      const M = n.material;
      if (!M) return;
      if (M._op == null) { M._op = M.opacity; M._tr = M.transparent; }
      M.opacity = M._op * op;
      M.transparent = M._tr || op < 0.996;
    });
    const [x, y, z, w] = m.q;
    const e = o.matrix.elements;
    e[0] = 1 - 2 * (y * y + z * z); e[1] = 2 * (x * y + z * w); e[2] = 2 * (x * z - y * w); e[3] = 0;
    e[4] = 2 * (x * y - z * w); e[5] = 1 - 2 * (x * x + z * z); e[6] = 2 * (y * z + x * w); e[7] = 0;
    e[8] = 2 * (x * z + y * w); e[9] = 2 * (y * z - x * w); e[10] = 1 - 2 * (x * x + y * y); e[11] = 0;
    e[12] = m.t[0]; e[13] = m.t[1]; e[14] = m.t[2]; e[15] = 1;
    o.matrixAutoUpdate = false;
    o.matrixWorldNeedsUpdate = true;
  }
  function place(model, src, P) {
    model.atoms.forEach((a, n) => {
      const [i, j] = src[n];
      if (j < 0) { a.x = P[3 * i]; a.y = P[3 * i + 1]; a.z = P[3 * i + 2]; } else { a.x = (P[3 * i] + P[3 * j]) / 2; a.y = (P[3 * i + 1] + P[3 * j + 1]) / 2; a.z = (P[3 * i + 2] + P[3 * j + 2]) / 2; }
    });
    model.molObj = null;
  }

  /* ---------- hesap girdileri ---------- */
  const f32 = new WeakMap();
  const typed = (a) => { if (a instanceof Float32Array) return a; if (!f32.has(a)) f32.set(a, Float32Array.from(a)); return f32.get(a); };
  function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const sims = new Map();
  /** Benzetim kareleri sırayla bir kez hesaplanır ve saklanır; aynı sunum hep aynı hareketi verir. */
  function sim(it, step, L) {
    const idx = it.target.atoms || Array.from({ length: L.n }, (_, i) => i);
    if (idx.length > SIM_MAX || idx.length < 2) return null;
    const key = `${it.id}|${it.params.T}|${it.params.steps}|${idx.length}|${L.xyz[0]}|${L.xyz[L.xyz.length - 1]}`;
    let c = sims.get(key);
    if (!c) {
      const on = new Map(idx.map((i, n) => [i, n]));
      const I = M3D.Selection.index(L.atoms);
      const at = idx.map((i) => L.atoms[i]);
      const sys = M3D.MiniMD.build(at.map((a) => ({ el: M3D.Selection.elem(a), x: a.x, y: a.y, z: a.z })), idx.map((i) => I.nb[i].filter((j) => on.has(j)).map((j) => on.get(j))), (i, j) => { const k = (at[i].bonds || []).indexOf(at[j].index); return (at[i].bondOrder && at[i].bondOrder[k]) || 1; });
      const rnd = mulberry(20260 + idx.length);
      c = { sys, rnd, st: M3D.MiniMD.start(sys, it.params.T, rnd), frames: [L.xyz], idx };
      if (sims.size > 6) sims.delete(sims.keys().next().value);
      sims.set(key, c);
    }
    const n = Math.max(0, Math.min(4000, Math.round(step)));
    while (c.frames.length <= n) {
      M3D.MiniMD.run(c.sys, c.st, it.params.steps, { T: it.params.T, dt: 1, rnd: c.rnd });
      const P = Float32Array.from(L.xyz);
      c.idx.forEach((i, k) => { P[3 * i] = c.st.x[3 * k]; P[3 * i + 1] = c.st.x[3 * k + 1]; P[3 * i + 2] = c.st.x[3 * k + 2]; });
      c.frames.push(P);
    }
    return c.frames[n];
  }
  function context(plan) {
    const L = plan.layers.base;
    const c = [0, 0, 0];
    for (let i = 0; i < L.n; i++) for (let k = 0; k < 3; k++) c[k] += L.xyz[3 * i + k] / L.n;
    const X = M3D.Extras.get();
    return {
      view: S ? S.back.view : V().v.getView().slice(0, 8), center: c,
      conf: (id) => { const x = X.confs.find((y) => y.id === id); return x && x.xyz.length === L.xyz.length ? typed(x.xyz) : null; },
      path: (id) => { const p = (M3D.AnimUI ? M3D.AnimUI.path(id) : null) || X.paths.find((y) => y.id === id) || (id ? null : X.paths[0]); return p ? p.frames.map(typed) : null; },
      sim: (it, n) => sim(it, n, plan.layers[M3D.Animator.layerOf(it.target)] || L),
    };
  }

  /* ---------- açma, kare, kapama ---------- */
  function hideBase(hide) {
    const v = V();
    if (hide) v.model.hide(); else v.model.show();
    for (const sh of (v.measure && v.measure.items.flatMap((m) => m.shapes)) || []) sh.hidden = hide;
    for (const l of v.v.labels || []) { if (hide) l.hide(); else l.show(); }
    for (const s of Object.values(v.v.surfaces || {})) for (const x of s) if (x.lastGL) x.lastGL.setVisible(!hide);
  }
  function build(show) {
    S.show = show;
    S.key = M3D.Animator.planKey(show) + show.items.filter((i) => i.type === 'flash').map((i) => i.params.color).join();
    S.plan = M3D.Animator.partition(show, layers(show));
    S.ctx = context(S.plan);
    S.parts = [];
    S.index = [];
    const base = S.plan.parts.filter((p) => p.layer === 'base');
    S.whole = base.length === 1 && !base[0].by.length; // asıl yapıya dokunan efekt yok: kendisi görünür
    S.plan.parts.forEach((p, i) => {
      if ((p.layer === 'base' && S.whole) || (p.layer !== 'base' && !p.by.length && !p.layer.startsWith('ov:'))) return;
      S.parts.push(buildPart(p, S.plan.layers[p.layer]));
      S.index.push(i);
    });
    hideBase(!S.whole);
    S.ovs = Object.values(S.plan.layers).filter((l) => l.overlay && l.overlay.visible).map((l) => l.overlay);
    for (const o of S.ovs) o.model.hide();
    const v = V().v;
    const ext = v.renderer.supportedExtensions();
    for (const p of S.parts) { p.model.globj(v.modelGroup, ext); if (p.halo) p.halo.globj(v.modelGroup, ext); }
  }
  function drop() {
    const v = V().v;
    for (const p of S.parts) { v.removeModel(p.model); if (p.halo) v.removeModel(p.halo); }
    S.parts = [];
    for (const o of S.ovs) if (o.visible) o.model.show();
  }
  function open(show) {
    if (!V().model) return false;
    if (S && S.model !== V().model) S = null;
    if (S) { refresh(show); return true; }
    if (M3D.LiveSim && M3D.LiveSim.on) M3D.LiveSim.stop();
    if (M3D.MoveTool && M3D.MoveTool.on) M3D.MoveTool.set(null);
    V().setHighlight(null);
    S = { back: { view: V().v.getView().slice(0, 8) }, model: V().model, frame: null, parts: [], ovs: [] };
    build(show);
    fire();
    return true;
  }
  function refresh(show) {
    if (!S) return;
    const key = M3D.Animator.planKey(show) + show.items.filter((i) => i.type === 'flash').map((i) => i.params.color).join();
    if (key !== S.key) { drop(); build(show); } else { S.show = show; S.ctx = context(S.plan); }
    if (S.frame != null) set(S.frame);
  }
  /** Sunumun f karesini gösterir; free: kamera kullanıcıda kalır. */
  function set(f, { free = false } = {}) {
    if (!S) return null;
    if (S.model !== V().model) { S = null; fire(); return null; } // yapı değişti: geçici modeller onunla gitti
    const v = V().v;
    const r = M3D.Animator.evaluate(S.show, f, S.plan, S.ctx);
    const ext = v.renderer.supportedExtensions();
    S.parts.forEach((p, n) => {
      const s = r.parts[S.index[n]];
      if (p.soft && (s.pos || p.dirty)) {
        place(p.model, p.src, s.pos || p.L.xyz);
        p.model.globj(v.modelGroup, ext);
        if (p.halo) { place(p.halo, p.haloSrc, s.pos || p.L.xyz); p.halo.globj(v.modelGroup, ext); }
        p.dirty = !!s.pos;
      }
      setObj(p.model.renderedMolObj, s.op, s.m);
      if (p.halo) setObj(p.halo.renderedMolObj, s.glow * 0.6 * s.op, s.m);
    });
    if (r.bg !== S.bg) { S.bg = r.bg; V().animBackground(r.bg); }
    S.frame = f;
    if (V().rfx) V().rfx.changed();
    if (r.cam && !free) { S.camera = true; v.setView(r.cam); } else v.render();
    return r;
  }
  function close({ view = true } = {}) {
    if (!S) return;
    const s = S;
    if (s.model === V().model) {
      drop();
      hideBase(false);
      S = null;
      if (s.bg) V().animBackground(null);
      if (V().rfx) V().rfx.changed();
      if (view && s.camera) V().v.setView(s.back.view);
      V().setHighlight(env.bu._sel());
      V().v.render();
    } else { S = null; if (s.bg) V().animBackground(null); }
    fire();
  }
  /** Öğenin aralığında, hedef atomların bulunduğu bütün yapının konumları (Yol kaydet). */
  function sample(show, it, max = 600) {
    const plan = M3D.Animator.partition(show, layers(show));
    const ctx = context(plan);
    const A = M3D.Animator;
    const L = plan.layers.base;
    const on = new Set(it.target.atoms || Array.from({ length: L.n }, (_, i) => i));
    const [a, b] = [it.keys[0].f, it.keys[1].f];
    const n = Math.max(2, Math.min(max, b - a + 1));
    return Array.from({ length: n }, (_, k) => {
      const r = A.evaluate(show, a + ((b - a) * k) / (n - 1), plan, ctx);
      const P = Array.from(L.xyz);
      plan.parts.forEach((p, j) => {
        if (p.layer !== 'base') return;
        const s = r.parts[j];
        for (const i of p.atoms) if (on.has(i)) { const q = s.pos || L.xyz; const w = A.math.apply(s.m, [q[3 * i], q[3 * i + 1], q[3 * i + 2]]); P[3 * i] = w[0]; P[3 * i + 1] = w[1]; P[3 * i + 2] = w[2]; }
      });
      return P;
    });
  }

  M3D.AnimStage = {
    init(o) { env = o; }, open, set, refresh, close, sample, onChange: (f) => { subs.push(f); },
    get active() { return !!S; }, get frame() { return S ? S.frame : null; }, get parts() { return S ? S.parts.length : 0; }, get backView() { return S ? S.back.view : null; },
    SIM_MAX, T,
    _: () => S,
  };
})(typeof window !== 'undefined' ? window : globalThis);
