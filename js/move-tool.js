/*
 * Taşı ve Bük araçları, ortak yakalama (ızgara, açı) ve sahnedeki canlı benzetim.
 *
 * Taşı: seçili atomların ortasında üç eksen oku, üç döndürme halkası ve serbest taşıma tutamağı; atom seçili değilse
 * bütün yapı, ağaçta seçili ek yapı varsa o yapı taşınır. Bük: dönebilen bağların ortasındaki tutamak sürüklenince bağın
 * küçük tarafı döner. Sürükleme canlıdır; bırakınca tek adım olarak geçmişe yazılır, Esc vazgeçer.
 *
 *   M3D.MoveTool.init({ viewer, bu, toast, sync })
 *   M3D.MoveTool.set('move' | 'twist' | null), .on, .target(ekYapıKimliği | null)
 *   M3D.Snap.grid / .angle, set({...}), of(değer, adım)
 *   M3D.LiveSim.start() / stop() / toggle(), .on, .opts
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const doc = root.document;
  const NS = 'http://www.w3.org/2000/svg';

  /* ---------- yakalama ---------- */
  const SKEY = 'molview.yakalama';
  const GRID = [0, 0.1, 0.25, 0.5, 1, 2, 5];
  const ANGLE = [0, 1, 5, 10, 15, 30, 45, 90];
  const snapOf = (v, step) => (step > 0 ? Math.round(v / step) * step : v);
  const snapSubs = [];
  const Snap = {
    GRID, ANGLE, grid: 0, angle: 0, of: snapOf,
    set(p) {
      if (GRID.includes(p.grid)) Snap.grid = p.grid;
      if (ANGLE.includes(p.angle)) Snap.angle = p.angle;
      try { root.localStorage.setItem(SKEY, JSON.stringify({ grid: Snap.grid, angle: Snap.angle })); } catch { /* depolama kapalı */ }
      for (const f of snapSubs) f();
    },
    onChange: (f) => snapSubs.push(f),
  };
  try { const s = JSON.parse(root.localStorage.getItem(SKEY) || 'null'); if (s) { if (GRID.includes(s.grid)) Snap.grid = s.grid; if (ANGLE.includes(s.angle)) Snap.angle = s.angle; } } catch { /* bozuk kayıt */ }
  M3D.Snap = Snap;

  /* ---------- saf hesap ---------- */
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
  /** Eksen çevresinde dönme matrisi (derece). */
  function rotM(axis, deg) {
    const [x, y, z] = unit(axis);
    const t = (deg * Math.PI) / 180;
    const [s, c] = [Math.sin(t), Math.cos(t)];
    const k = 1 - c;
    return [[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]];
  }
  /** Merkez çevresinde dönme (deg) ve öteleme: p → R(p − c) + c + d, { R, t } biçiminde. */
  function rigid(c, axis, deg, d = [0, 0, 0]) {
    const R = rotM(axis, deg);
    return { R, t: c.map((v, i) => v - dot(R[i], c) + d[i]) };
  }
  const applyT = (M, p) => [0, 1, 2].map((i) => dot(M.R[i], p) + M.t[i]);
  /** Dönebilen bağlar: tekli, halkada değil, iki ucunda da başka ağır komşu var. order(i, j), H(i) */
  function rotatable(nb, order, isH) {
    const out = [];
    const deg = nb.map((l) => l.filter((j) => !isH(j)).length);
    for (let i = 0; i < nb.length; i++) for (const j of nb[i]) {
      if (j <= i || order(i, j) !== 1 || deg[i] < 2 || deg[j] < 2) continue;
      const s = side(nb, i, j);
      if (s) out.push({ a: i, b: j, move: s.length <= nb.length / 2 ? s : null });
    }
    return out;
  }
  /** a–b bağı kesilince b tarafında kalan atomlar (b dışında); halkadaysa null. */
  function side(nb, a, b) {
    const seen = new Set([b]);
    const q = [b];
    while (q.length) {
      const i = q.pop();
      for (const j of nb[i]) {
        if (i === b && j === a) continue;
        if (j === a) return null;
        if (!seen.has(j)) { seen.add(j); q.push(j); }
      }
    }
    seen.delete(b);
    return [...seen];
  }

  /* ---------- araç ---------- */
  let env = null;
  let mode = null;
  let svg = null;
  let ovId = null;
  let drag = null;
  const V = () => env.viewer;
  const s = (tag, a = {}) => { const n = doc.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); return n; };
  const overlay = () => V().overlays.find((o) => o.id === ovId && o.visible);
  const sel = () => { const l = env.bu._sel(); return l.length ? l : V().atoms.map((_a, i) => i); };
  /** Sahne noktalarını svg koordinatına izdüşürür. */
  function project(P) {
    const r = svg.getBoundingClientRect();
    return V().v.modelToScreen(P.map(([x, y, z]) => ({ x, y, z }))).map((p) => [p.x - r.left - root.scrollX, p.y - r.top - root.scrollY]);
  }
  const quat = () => V().v.getView().slice(4, 8);
  const toWorld = (v) => { const q = quat(); return M3D.ViewFx.rotate([-q[0], -q[1], -q[2], q[3]], v); }; // ekran yönü → yapı uzayı
  const toEye = (v) => M3D.ViewFx.rotate(quat(), v);
  const AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const NAME = ['x', 'y', 'z'];

  function center() {
    const o = overlay();
    const P = o ? o.atoms : sel().map((i) => V().atoms[i]).filter(Boolean);
    if (!P.length) return null;
    return ['x', 'y', 'z'].map((k) => P.reduce((t, a) => t + a[k], 0) / P.length);
  }
  let raf = 0;
  const paint = () => { if (!raf) raf = root.requestAnimationFrame(() => { raf = 0; draw(); }); };
  function draw() {
    if (!svg) return;
    const on = !!mode && !!V().model && ['3d', 'split'].includes(doc.getElementById('stage').dataset.view) && !(M3D.AnimStage && M3D.AnimStage.active);
    svg.style.display = on ? '' : 'none';
    if (!on) return;
    if (mode === 'twist') { drawTwist(); return; }
    const c = drag ? drag.now : center();
    svg.replaceChildren();
    if (!c) return;
    const L = 74 / Math.max(0.01, V().pxPerA()); // okların boyu ekranda sabit
    const [p0] = project([c]);
    const g = s('g', { class: 'mv-gizmo' });
    AX.forEach((a, k) => {
      const [p1] = project([a.map((v, i) => c[i] + v * L)]);
      const pts = [];
      const u = AX[(k + 1) % 3];
      const w = AX[(k + 2) % 3];
      for (let t = 0; t <= 48; t++) { const f = (t * Math.PI) / 24; pts.push(c.map((v, i) => v + 0.78 * L * (u[i] * Math.cos(f) + w[i] * Math.sin(f)))); }
      const ring = project(pts).map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');
      g.append(s('polyline', { points: ring, class: `mv-ring ax-${NAME[k]}` }), s('polyline', { points: ring, class: 'mv-hit', 'data-h': `r${k}` }));
      const long = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 14;
      if (long) {
        const d = unit([p1[0] - p0[0], p1[1] - p0[1], 0]);
        const n = [-d[1], d[0]];
        const tip = [p1[0] + d[0] * 11, p1[1] + d[1] * 11];
        g.append(s('line', { x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1], class: `mv-axis ax-${NAME[k]}` }),
          s('polygon', { points: [tip, [p1[0] + n[0] * 5, p1[1] + n[1] * 5], [p1[0] - n[0] * 5, p1[1] - n[1] * 5]].map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' '), class: `mv-tip ax-${NAME[k]}` }),
          s('line', { x1: p0[0] + d[0] * 14, y1: p0[1] + d[1] * 14, x2: tip[0], y2: tip[1], class: 'mv-hit', 'data-h': `a${k}` }));
      }
    });
    g.append(s('circle', { cx: p0[0], cy: p0[1], r: 9, class: 'mv-free', 'data-h': 'f' }));
    if (drag && drag.text) {
      const t = s('text', { x: p0[0] + 16, y: p0[1] - 16, class: 'mv-text' });
      t.textContent = drag.text;
      g.append(t);
    }
    svg.append(g);
  }

  /* Bük */
  let rot = null;
  function rotors() {
    const at = V().atoms;
    if (rot && rot.at === at && rot.n === at.length) return rot.list;
    const I = M3D.Selection.index(at);
    const ord = (i, j) => { const a = at[i]; const k = (a.bonds || []).indexOf(at[j].index); return (a.bondOrder && a.bondOrder[k]) || 1; };
    const list = at.length > 4000 ? [] : rotatable(I.nb, ord, (i) => M3D.Selection.elem(at[i]) === 'H');
    rot = { at, n: at.length, list };
    return list;
  }
  function drawTwist() {
    svg.replaceChildren();
    const at = V().atoms;
    const on = new Set(env.bu._sel());
    let list = rotors();
    if (on.size) { const l = list.filter((r) => on.has(r.a) || on.has(r.b)); if (l.length) list = l; }
    if (list.length > 300) list = [];
    const vis = list.filter((r) => V().isVisible(at[r.a]) && V().isVisible(at[r.b]));
    if (!vis.length) return;
    const P = project(vis.flatMap((r) => [r.a, r.b].map((i) => [at[i].x, at[i].y, at[i].z])));
    const g = s('g', { class: 'mv-gizmo' });
    vis.forEach((r, k) => {
      const [p, q] = [P[2 * k], P[2 * k + 1]];
      const c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const act = drag && drag.r && drag.r.a === r.a && drag.r.b === r.b;
      g.append(s('line', { x1: p[0], y1: p[1], x2: q[0], y2: q[1], class: `mv-bond${act ? ' on' : ''}` }), s('circle', { cx: c[0], cy: c[1], r: act ? 9 : 7, class: `mv-knob${act ? ' on' : ''}`, 'data-h': `t${r.a}-${r.b}` }));
      if (act && drag.text) { const t = s('text', { x: c[0] + 14, y: c[1] - 12, class: 'mv-text' }); t.textContent = drag.text; g.append(t); }
    });
    svg.append(g);
  }

  /* ---------- sürükleme ---------- */
  const nf = (v, d) => Number(v).toLocaleString(M3D.I18N ? M3D.I18N.locale : 'tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
  function begin(e) {
    const hnd = e.target.closest && e.target.closest('[data-h]');
    if (!hnd || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    if (Sim.on) Sim.stop();
    const h = hnd.dataset.h;
    const c = center();
    const o = overlay();
    const at = V().atoms;
    const base = (o ? o.atoms : at).map((a) => ({ x: a.x, y: a.y, z: a.z }));
    const [p0] = project([c]);
    const r = svg.getBoundingClientRect();
    drag = { h, c, now: c, base, o, at0: [e.clientX - r.left, e.clientY - r.top], p0, deg: 0, last: null, text: '', id: e.pointerId, list: o ? base.map((_a, i) => i) : sel(), done: { R: AX, t: [0, 0, 0] } };
    if (h[0] === 'a') { const a = AX[Number(h[1])]; const [p1] = project([a.map((v, i) => c[i] + v)]); drag.axis = a; drag.dir = [p1[0] - p0[0], p1[1] - p0[1]]; }
    if (h[0] === 'r') { drag.axis = AX[Number(h[1])]; facing(p0); }
    if (h[0] === 't') {
      const [a, b] = h.slice(1).split('-').map(Number);
      const f = rotors().find((x) => x.a === a && x.b === b);
      const I = M3D.Selection.index(at);
      drag.r = f;
      const small = f.move;
      drag.list = small || side(I.nb, b, a);
      const [A, B] = small ? [at[a], at[b]] : [at[b], at[a]];
      drag.axis = unit([B.x - A.x, B.y - A.y, B.z - A.z]);
      drag.c = [B.x, B.y, B.z];
      drag.now = drag.c;
      const [q0, q1] = project([[A.x, A.y, A.z], [B.x, B.y, B.z]]);
      facing([(q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2], [q1[0] - q0[0], q1[1] - q0[1]]);
    }
    try { svg.setPointerCapture(e.pointerId); } catch { /* yoksay */ }
  }
  /** Dönmede: eksen izleyiciye bakıyorsa imlecin açısı, ekrana paralelse eksene dik hareket kullanılır. */
  function facing(p, dir) {
    const e = toEye(drag.axis);
    drag.pc = p;
    drag.face = Math.abs(e[2]) > 0.45 ? Math.sign(e[2]) : 0;
    const d = unit([...(dir || [e[0], -e[1]]), 0]);
    drag.tan = [-d[1], d[0]];
    drag.prev = Math.atan2(drag.at0[1] - p[1], drag.at0[0] - p[0]);
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const r = svg.getBoundingClientRect();
    const p = [e.clientX - r.left, e.clientY - r.top];
    const D = drag;
    const step = e.shiftKey ? 0 : Snap.grid;
    let M;
    if (D.h[0] === 'a') {
      const l2 = D.dir[0] ** 2 + D.dir[1] ** 2 || 1;
      const v = snapOf(((p[0] - D.at0[0]) * D.dir[0] + (p[1] - D.at0[1]) * D.dir[1]) / l2, step);
      M = { R: AX, t: D.axis.map((a) => a * v) };
      D.text = `${NAME[AX.indexOf(D.axis)]} ${v >= 0 ? '+' : '−'}${nf(Math.abs(v), 2)} Å`;
    } else if (D.h === 'f') {
      const k = 1 / Math.max(0.01, V().pxPerA());
      const w = toWorld([(p[0] - D.at0[0]) * k, -(p[1] - D.at0[1]) * k, 0]).map((v) => snapOf(v, step));
      M = { R: AX, t: w };
      D.text = `${nf(Math.hypot(...w), 2)} Å`;
    } else {
      if (D.face) {
        const a = Math.atan2(p[1] - D.pc[1], p[0] - D.pc[0]);
        let d = a - D.prev;
        if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
        D.prev = a;
        D.deg += (-d * 180 * D.face) / Math.PI; // ekranda y aşağı
      } else D.deg = ((p[0] - D.at0[0]) * D.tan[0] + (p[1] - D.at0[1]) * D.tan[1]) * 0.8;
      const deg = snapOf(D.deg, e.shiftKey ? 0 : Snap.angle);
      M = rigid(D.c, D.axis, deg);
      D.text = `${deg >= 0 ? '+' : '−'}${nf(Math.abs(deg), 1)}°`;
    }
    D.last = M;
    D.now = D.r ? D.c : applyT(M, D.c);
    if (!D.wait) {
      D.wait = true;
      root.requestAnimationFrame(() => { D.wait = false; if (drag === D) preview(D); });
    }
  }
  function coords(D, M) {
    const on = new Set(D.list);
    return D.base.map((a, i) => (on.has(i) ? applyT(M, [a.x, a.y, a.z]) : [a.x, a.y, a.z]));
  }
  function preview(D, M = D.last) {
    if (!M) return;
    const P = coords(D, M).map(([x, y, z]) => ({ x, y, z }));
    if (D.o) {
      P.forEach((q, i) => Object.assign(D.o.atoms[i], q));
      V().styleOverlay(D.o);
      V().v.render();
    } else V().previewCoords(P);
  }
  function end(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const D = drag;
    drag = null;
    if (!D.last) { paint(); return; }
    const xyz = coords(D, D.last);
    const moved = xyz.some((p, i) => Math.abs(p[0] - D.base[i].x) + Math.abs(p[1] - D.base[i].y) + Math.abs(p[2] - D.base[i].z) > 1e-4);
    preview(D, { R: AX, t: [0, 0, 0] });
    if (moved) {
      if (D.o) env.moveOverlay(D.o, D.last);
      else env.bu.moveTo(xyz, D.r ? 'Bük' : D.h[0] === 'r' ? 'Döndür' : 'Taşı');
    }
    paint();
  }
  function cancel() { if (!drag) return false; const D = drag; drag = null; preview(D, { R: AX, t: [0, 0, 0] }); paint(); return true; }

  function set(m) {
    mode = m || null;
    if (mode && env.bu.tool !== 'select') env.bu.setTool('select');
    if (mode && V().measure.mode) V().setMeasureMode(null);
    doc.getElementById('stage').classList.toggle('mv-on', !!mode);
    draw();
    if (env.sync) env.sync();
  }
  function init(o) {
    env = o;
    const stage = doc.getElementById('stage');
    if (!stage) return;
    svg = s('svg', { class: 'mv-layer', 'aria-hidden': 'true' });
    svg.style.display = 'none';
    stage.append(svg);
    svg.addEventListener('pointerdown', begin);
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', () => cancel());
    svg.addEventListener('wheel', (e) => { const c = V().v.getCanvas(); c.dispatchEvent(new root.WheelEvent('wheel', e)); }, { passive: true });
    o.viewer.onView(() => { if (mode) paint(); });
    o.bu.onChange(() => { if (mode) { if (o.bu.tool !== 'select' || o.bu.boxing) set(null); else paint(); } });
    doc.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drag) { cancel(); e.stopImmediatePropagation(); } else if (e.key === 'Escape' && mode && !doc.querySelector('dialog[open]')) set(null); }, true);
    // Benzetim sürerken atomu tutup çekmek
    o.viewer.el.addEventListener('pointerdown', (e) => Sim.grab(e), true);
    root.addEventListener('pointermove', (e) => Sim.pull(e), true);
    root.addEventListener('pointerup', () => Sim.drop(), true);
  }

  /* ---------- canlı benzetim ---------- */
  const OKEY = 'molview.benzetim';
  const Sim = {
    on: false,
    opts: { mode: 'md', T: 300, speed: 8 },
    sys: null, st: null, pullOn: null, timer: 0, steps: 0,
    set(p) {
      if (['md', 'min'].includes(p.mode)) Sim.opts.mode = p.mode;
      if (Number.isFinite(p.T)) Sim.opts.T = Math.max(0, Math.min(2000, p.T));
      if (Number.isFinite(p.speed)) Sim.opts.speed = Math.max(1, Math.min(40, Math.round(p.speed)));
      try { root.localStorage.setItem(OKEY, JSON.stringify(Sim.opts)); } catch { /* depolama kapalı */ }
    },
    /** Verilen atomlardan benzetim sistemi (animatörün "Benzet" efekti de kullanır). */
    system(atoms) {
      const I = M3D.Selection.index(atoms);
      const ord = (i, j) => { const k = (atoms[i].bonds || []).indexOf(atoms[j].index); return (atoms[i].bondOrder && atoms[i].bondOrder[k]) || 1; };
      return M3D.MiniMD.build(atoms.map((a) => ({ el: M3D.Selection.elem(a), x: a.x, y: a.y, z: a.z })), I.nb, ord);
    },
    start() {
      const at = V().atoms;
      if (Sim.on) return true;
      if (!V().model || !at.length) { env.toast(T('Önce bir molekül açın.'), 'error'); return false; }
      if (at.length > 1500) { env.toast(T('Canlı benzetim en çok 1500 atomlu yapılarda çalışır.'), 'error'); return false; }
      if (at.length < 2) return false;
      if (M3D.AnimStage && M3D.AnimStage.active) M3D.AnimStage.close();
      set(null);
      Sim.sys = Sim.system(at);
      Sim.st = M3D.MiniMD.start(Sim.sys, Sim.opts.mode === 'md' ? Sim.opts.T : 0);
      Sim.base = at.map((a) => ({ x: a.x, y: a.y, z: a.z }));
      Sim.model = V().model;
      Sim.steps = 0;
      Sim.on = true;
      loop();
      if (env.sync) env.sync();
      return true;
    },
    stop({ keep = true } = {}) {
      if (!Sim.on) return;
      Sim.on = false;
      Sim.drop();
      root.cancelAnimationFrame(Sim.timer);
      const same = V().model === Sim.model;
      const x = Array.from(Sim.st.x);
      if (same) {
        V().previewCoords(Sim.base);
        if (keep) env.bu.moveTo(x, Sim.opts.mode === 'min' ? 'Canlı iyileştirme' : 'Benzetim');
      }
      if (env.sync) env.sync();
    },
    toggle() { return Sim.on ? Sim.stop() : Sim.start(); },
    grab(e) {
      if (!Sim.on || e.button !== 0) return;
      const P = V().screenPoints();
      let best = -1;
      let d = 18;
      P.forEach((p, i) => { if (!p) return; const l = Math.hypot(p.x - e.pageX, p.y - e.pageY); if (l < d) { d = l; best = i; } });
      if (best < 0) return;
      e.stopPropagation();
      e.preventDefault();
      const x = Sim.st.x;
      Sim.pullOn = { i: [best], to: [x[3 * best], x[3 * best + 1], x[3 * best + 2]], k: 12, from: [e.pageX, e.pageY], at: [x[3 * best], x[3 * best + 1], x[3 * best + 2]] };
    },
    pull(e) {
      if (!Sim.pullOn) return;
      const k = 1 / Math.max(0.01, V().pxPerA());
      const w = toWorld([(e.pageX - Sim.pullOn.from[0]) * k, -(e.pageY - Sim.pullOn.from[1]) * k, 0]);
      Sim.pullOn.to = Sim.pullOn.at.map((v, i) => v + w[i]);
      e.stopPropagation();
    },
    drop() { Sim.pullOn = null; },
    get T() { return Sim.on ? M3D.MiniMD.temperature(Sim.sys, Sim.st) : 0; },
  };
  try { const o = JSON.parse(root.localStorage.getItem(OKEY) || 'null'); if (o) Object.assign(Sim.opts, { mode: o.mode === 'min' ? 'min' : 'md', T: Number(o.T) || 300, speed: Number(o.speed) || 8 }); } catch { /* bozuk kayıt */ }
  function loop() {
    if (!Sim.on) return;
    if (V().model !== Sim.model) { Sim.on = false; Sim.drop(); if (env.sync) env.sync(); return; } // yapı değişti
    const t0 = root.performance.now();
    const { mode: m, T: K, speed } = Sim.opts;
    for (let k = 0; k < speed && root.performance.now() - t0 < 24; k++) { M3D.MiniMD.run(Sim.sys, Sim.st, 1, { mode: m, T: K, pull: Sim.pullOn }); Sim.steps++; }
    const { x } = Sim.st;
    if (!x.every(Number.isFinite)) { Sim.stop({ keep: false }); env.toast(T('Benzetim dengesini yitirdi; yapı eski haline döndü.'), 'error'); return; }
    V().previewCoords(Sim.base.map((_a, i) => ({ x: x[3 * i], y: x[3 * i + 1], z: x[3 * i + 2] })));
    if (Sim.onFrame) Sim.onFrame();
    Sim.timer = root.requestAnimationFrame(loop);
  }

  M3D.LiveSim = Sim;
  M3D.MoveTool = {
    init, set, get on() { return mode; }, toggle(m) { set(mode === m ? null : m); }, cancel,
    target(id) { ovId = id == null ? null : id; if (mode) paint(); },
    get targetId() { return ovId; },
    redraw: paint,
    _: { rotM, rigid, applyT, side, rotatable, snapOf },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.MoveTool;
})(typeof window !== 'undefined' ? window : globalThis);
