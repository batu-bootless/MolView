/*
 * Yerleştirme arama kutusu: saf geometri + sahnedeki tel kutu ve yüz tutamakları.
 * Saf bölüm (Node'daki birim testleri de kullanır): kutu kurma, sığdırma, hacim, ızgara noktası,
 * uyarılar, yüz tutamakları, yüz sürükleme hesabı. Sahne bölümü yalnız tarayıcıda çalışır.
 *
 *   make({cx,cy,cz,sx,sy,sz})        → sınırları kırpılmış kutu
 *   bounds(box)                      → { min, max }
 *   fit(points, { pad, min, max })   → noktaları saran kutu (motorun autobox kuralı: her yönde +4 Å)
 *   volume(box) · voxels(box, aralık)· contains(box, p) · outside(box, points)
 *   warnings(box, { spacing, ligandSpan, outside, fitVolume }) → [{ level, text }]
 *   handles(box)                     → 6 yüz + merkez tutamağı
 *   resizeFace(box, id, delta, opts) → yüzü eksende kaydırır (simetrik seçeneğiyle)
 *   moveBy(box, [dx,dy,dz], opts)
 *   attach(env) · set(box) · get() · show(on) · onChange(fn)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const doc = root.document;
  const NS = 'http://www.w3.org/2000/svg';

  const MIN_SIZE = 6;      // altında arama anlamsız (ligand sığmaz)
  const MAX_SIZE = 40;     // üstünde bellek ve süre hızla büyür
  const BIG_VOLUME = 27000; // motorun kendi uyarı eşiği (30×30×30 Å)
  const SPACING = 0.375;    // motorun öntanımlı ızgara aralığı
  const r2 = (v) => Math.round(v * 100) / 100;
  const clampSize = (v) => Math.min(MAX_SIZE, Math.max(MIN_SIZE, v));

  function make(b) {
    return {
      cx: r2(b.cx || 0), cy: r2(b.cy || 0), cz: r2(b.cz || 0),
      sx: r2(clampSize(b.sx)), sy: r2(clampSize(b.sy)), sz: r2(clampSize(b.sz)),
    };
  }
  const bounds = (b) => ({
    min: { x: b.cx - b.sx / 2, y: b.cy - b.sy / 2, z: b.cz - b.sz / 2 },
    max: { x: b.cx + b.sx / 2, y: b.cy + b.sy / 2, z: b.cz + b.sz / 2 },
  });
  const volume = (b) => r2(b.sx * b.sy * b.sz);
  /** Motor: n_voxels = ceil(boyut/aralık); harita noktası sayısı (n+1)³ kadardır. */
  function voxels(b, spacing = SPACING) {
    const nx = Math.ceil(b.sx / spacing);
    const ny = Math.ceil(b.sy / spacing);
    const nz = Math.ceil(b.sz / spacing);
    return { nx, ny, nz, points: (nx + 1) * (ny + 1) * (nz + 1) };
  }
  const contains = (b, p) => {
    const g = bounds(b);
    return p.x >= g.min.x && p.x <= g.max.x && p.y >= g.min.y && p.y <= g.max.y && p.z >= g.min.z && p.z <= g.max.z;
  };
  const outside = (b, points) => points.filter((p) => !contains(b, p)).length;

  /** Noktaları saran, her yönde `pad` Å büyütülmüş kutu. */
  function fit(points, { pad = 4, min = 12, max = MAX_SIZE } = {}) {
    if (!points || !points.length) throw new Error('Sığdırılacak nokta yok.');
    let mnx = Infinity; let mny = Infinity; let mnz = Infinity;
    let mxx = -Infinity; let mxy = -Infinity; let mxz = -Infinity;
    for (const p of points) {
      if (p.x < mnx) mnx = p.x; if (p.y < mny) mny = p.y; if (p.z < mnz) mnz = p.z;
      if (p.x > mxx) mxx = p.x; if (p.y > mxy) mxy = p.y; if (p.z > mxz) mxz = p.z;
    }
    const size = (lo, hi) => Math.min(max, Math.max(min, Math.round((hi - lo + 2 * pad) * 2) / 2));
    return make({
      cx: (mnx + mxx) / 2, cy: (mny + mxy) / 2, cz: (mnz + mxz) / 2,
      sx: size(mnx, mxx), sy: size(mny, mxy), sz: size(mnz, mxz),
    });
  }

  /** Kutu için uyarılar; `level`: 'warn' (çalışır ama dikkat) ya da 'error' (çalıştırılmaz). */
  function warnings(b, { spacing = SPACING, ligandSpan = 0, outside: out = 0, fitVolume = 0 } = {}) {
    const w = [];
    if (!(b.sx > 0 && b.sy > 0 && b.sz > 0)) w.push({ level: 'error', text: 'Kutu kenarı sıfır ya da eksi olamaz.' });
    const v = volume(b);
    if (v > BIG_VOLUME) w.push({ level: 'warn', text: `Kutu hacmi ${Math.round(v).toLocaleString('tr')} Å³; arama uzun sürer ve bellek artar.` });
    const smallest = Math.min(b.sx, b.sy, b.sz);
    if (ligandSpan && smallest < ligandSpan + 2) {
      w.push({ level: 'warn', text: `En dar kenar ${smallest.toFixed(1)} Å; ligandın en uzun ekseni ${ligandSpan.toFixed(1)} Å. Kutuyu büyütün.` });
    }
    // Kurulan konformer başlangıçta kutunun dışındadır; tam aramada bu olağandır, uyarı değil bilgidir
    if (out > 0) w.push({ level: 'note', text: `Ligand kutunun dışında kuruldu; tam aramada başlangıç konumu kutu içinde seçilir (${out} ağır atom).` });
    // Cebe sığdırılmış kutunun üç katından büyükse gereksiz hacim taranıyor demektir
    if (fitVolume && v > 3 * fitVolume) w.push({ level: 'warn', text: 'Kutu cebe göre çok büyük; gereksiz hacim taranıyor.' });
    if (spacing !== SPACING) w.push({ level: 'warn', text: `Izgara aralığı ${spacing} Å (öntanımlı ${SPACING} Å).` });
    return w;
  }

  const AXES = ['x', 'y', 'z'];
  /** Altı yüz tutamağı + merkez; `at` sahne koordinatı, `axis` 0/1/2, `sign` ±1. */
  function handles(b) {
    const g = bounds(b);
    const c = [b.cx, b.cy, b.cz];
    const out = [];
    AXES.forEach((ax, k) => {
      for (const sign of [-1, 1]) {
        const at = [...c];
        at[k] = sign < 0 ? [g.min.x, g.min.y, g.min.z][k] : [g.max.x, g.max.y, g.max.z][k];
        out.push({ id: `${ax}${sign < 0 ? '-' : '+'}`, axis: k, sign, at });
      }
    });
    out.push({ id: 'c', axis: -1, sign: 0, at: c });
    return out;
  }

  const snap = (v, step) => (step > 0 ? Math.round(v / step) * step : v);
  /**
   * Yüzü kendi ekseninde `delta` Å kaydırır: karşı yüz yerinde kalır (simetrik seçilirse ikisi de oynar).
   * Kenar MIN_SIZE–MAX_SIZE arasına kırpılır, karşı yüz sabit kalacak biçimde merkez düzeltilir.
   */
  function resizeFace(b, id, delta, { step = 0.5, symmetric = false } = {}) {
    const h = handles(b).find((x) => x.id === id);
    if (!h || h.axis < 0) return make(b);
    const ax = AXES[h.axis];
    const sz = `s${ax}`;
    const ct = `c${ax}`;
    const d = snap(delta, step);
    const next = { ...b };
    if (symmetric) {
      next[sz] = clampSize(b[sz] + 2 * d * h.sign);
      return make(next);
    }
    const want = clampSize(b[sz] + d * h.sign);
    const used = want - b[sz];           // kırpma sonrası gerçek değişim
    next[sz] = want;
    next[ct] = b[ct] + (used * h.sign) / 2;
    return make(next);
  }
  function moveBy(b, v, { step = 0.5 } = {}) {
    return make({ ...b, cx: b.cx + snap(v[0], step), cy: b.cy + snap(v[1], step), cz: b.cz + snap(v[2], step) });
  }

  /* ---------------- sahne ---------------- */
  const EDGES = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  function corners(b) {
    const g = bounds(b);
    const out = [];
    for (const x of [g.min.x, g.max.x]) for (const y of [g.min.y, g.max.y]) for (const z of [g.min.z, g.max.z]) out.push([x, y, z]);
    return out; // sıra: (x,y,z) ikili sayaç → EDGES buna göre
  }

  let env = null;
  let svg = null;
  let box = null;
  let visible = false;
  let drag = null;
  let raf = 0;
  const subs = [];
  const el = (tag, a = {}) => { const n = doc.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); return n; };
  const V = () => env.viewer;
  const fire = (phase) => subs.forEach((f) => { try { f(box, phase); } catch { /* abone hatası yutulur */ } });

  function project(P) {
    const r = svg.getBoundingClientRect();
    return V().v.modelToScreen(P.map(([x, y, z]) => ({ x, y, z }))).map((p) => [p.x - r.left - root.scrollX, p.y - r.top - root.scrollY]);
  }
  const paint = () => { if (!raf) raf = root.requestAnimationFrame(() => { raf = 0; draw(); }); };

  function draw() {
    if (!svg) return;
    const stage = doc.getElementById('stage');
    const inStage = !env.host || env.host === stage;              // ana sahnede yalnız 3B/yan yana görünümde
    const on = visible && !!box && !!V().model && (!inStage || !stage || ['3d', 'split'].includes(stage.dataset.view));
    svg.style.display = on ? '' : 'none';
    if (!on) { wire(null); return; }
    wire(box);
    const pts = project(corners(box));
    // Görünüm değişiminde (tuval gizliyken) izdüşüm NaN dönebilir: çizmeden çık
    if (!pts.every((q) => Number.isFinite(q[0]) && Number.isFinite(q[1]))) { svg.style.display = 'none'; return; }
    const g = el('g', { class: 'db-gizmo' });
    for (const [a, c] of EDGES) {
      g.append(el('line', { x1: pts[a][0].toFixed(1), y1: pts[a][1].toFixed(1), x2: pts[c][0].toFixed(1), y2: pts[c][1].toFixed(1), class: 'db-edge' }));
    }
    for (const h of handles(box)) {
      const [p] = project([h.at]);
      if (h.id === 'c') {
        g.append(el('circle', { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: 7, class: 'db-center', 'data-h': 'c' }));
      } else {
        g.append(el('rect', {
          x: (p[0] - 6).toFixed(1), y: (p[1] - 6).toFixed(1), width: 12, height: 12, rx: 3,
          class: `db-face ax-${AXES[h.axis]}`, 'data-h': h.id,
        }));
      }
    }
    const [lab] = project([[box.cx, box.cy, box.cz + box.sz / 2]]);
    const t = el('text', { x: (lab[0] + 10).toFixed(1), y: (lab[1] - 10).toFixed(1), class: 'db-text' });
    t.textContent = drag && drag.text ? drag.text : `${box.sx} × ${box.sy} × ${box.sz} Å`;
    g.append(t);
    svg.replaceChildren(g);
  }

  /** 3B sahnede kesikli tel kutu (derinlik algısı için). */
  function wire(b) {
    const v = V();
    if (!v || !v.setExtra) return;
    if (!b) { v.setExtra('dockbox', null); return; }
    const c = corners(b);
    v.setExtra('dockbox', {
      draw: (vw, keep) => {
        for (const [a, d] of EDGES) {
          keep(vw.addLine({
            dashed: true, radius: 0.03, color: '#c98a00',
            start: { x: c[a][0], y: c[a][1], z: c[a][2] },
            end: { x: c[d][0], y: c[d][1], z: c[d][2] },
          }));
        }
      },
    });
  }

  function begin(e) {
    const hnd = e.target.closest('[data-h]');
    if (!hnd || !box) return;
    e.preventDefault();
    e.stopPropagation();
    const id = hnd.dataset.h;
    const r = svg.getBoundingClientRect();
    const h = handles(box).find((x) => x.id === id);
    const at0 = [e.clientX - r.left, e.clientY - r.top];
    drag = { id, h, at0, base: { ...box }, text: '', pid: e.pointerId };
    if (h.axis >= 0) {
      const a = [0, 0, 0];
      a[h.axis] = 1;
      const [p0, p1] = project([h.at, h.at.map((v, i) => v + a[i])]);
      drag.dir = [p1[0] - p0[0], p1[1] - p0[1]];
    }
    try { svg.setPointerCapture(e.pointerId); } catch { /* yoksay */ }
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    const r = svg.getBoundingClientRect();
    const p = [e.clientX - r.left, e.clientY - r.top];
    const step = e.shiftKey ? 0 : 0.5;
    if (drag.h.axis >= 0) {
      const l2 = drag.dir[0] ** 2 + drag.dir[1] ** 2 || 1;
      const d = ((p[0] - drag.at0[0]) * drag.dir[0] + (p[1] - drag.at0[1]) * drag.dir[1]) / l2;
      box = resizeFace(drag.base, drag.id, d, { step, symmetric: e.altKey });
      drag.text = `${AXES[drag.h.axis]} kenarı ${box[`s${AXES[drag.h.axis]}`].toFixed(1)} Å`;
    } else {
      const k = 1 / Math.max(0.01, V().pxPerA());
      const w = M3D.ViewFx.rotate(invView(), [(p[0] - drag.at0[0]) * k, -(p[1] - drag.at0[1]) * k, 0]);
      box = moveBy(drag.base, w, { step });
      drag.text = `merkez ${box.cx} / ${box.cy} / ${box.cz}`;
    }
    paint();
    fire('drag');
  }
  const invView = () => { const q = V().v.getView().slice(4, 8); return [-q[0], -q[1], -q[2], q[3]]; };
  function end(e) {
    if (!drag || (e && e.pointerId !== drag.pid)) return;
    drag = null;
    paint();
    fire('set');
  }
  function cancel() {
    if (!drag) return false;
    box = make(drag.base);
    drag = null;
    paint();
    fire('set');
    return true;
  }

  /** attach({ viewer, host }): viewer bir MolViewer örneği, host SVG katmanının ekleneceği öğe (öntanımlı ana sahne). */
  function attach(o) {
    env = o;
    const host = o.host || doc.getElementById('stage');
    if (!host) return;
    svg = el('svg', { class: 'db-layer', 'aria-hidden': 'true' });
    svg.style.display = 'none';
    host.append(svg);
    svg.addEventListener('pointerdown', begin);
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', cancel);
    svg.addEventListener('wheel', (e) => {
      const c = V().v.getCanvas();
      c.dispatchEvent(new root.WheelEvent('wheel', e));
    }, { passive: true });
    V().onView(() => { if (visible) paint(); });
    doc.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drag) { cancel(); e.stopImmediatePropagation(); } }, true);
  }
  function set(b, phase = 'set') {
    box = b ? make(b) : null;
    paint();
    if (phase) fire(phase);
    return box;
  }
  function show(on) {
    visible = !!on;
    paint();
  }

  M3D.DockBox = {
    make, bounds, fit, volume, voxels, contains, outside, warnings, handles, resizeFace, moveBy,
    corners, attach, set, show, get: () => (box ? { ...box } : null), onChange: (f) => subs.push(f),
    visible: () => visible, MIN_SIZE, MAX_SIZE, BIG_VOLUME, SPACING,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.DockBox;
})(typeof window !== 'undefined' ? window : globalThis);
