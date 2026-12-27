/*
 * Yön küpü ve sahne altındaki gezinme çubuğu.
 *
 * Küp, sahnenin sol altında yapının o anki yönünü gösterir. Yüze tıklayınca o yöne, köşeye tıklayınca eğik
 * bakışa döner; küpü sürüklemek yapıyı döndürür. Ev düğmesi bütün yapıyı sığdırır. Ekran görüntüsüne girmez.
 *
 *   M3D.ViewCube.init({ viewer, update })   küpü ve gezinme düğmelerini kurar
 *   M3D.ViewCube.toggle() / isShown()
 *   M3D.ViewCube.cssMatrix(q)               kuaterniyon → CSS matrix3d (saf; birim testli)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const doc = root.document;
  const KEY = 'molview.kup';

  /**
   * Görüş kuaterniyonu [x, y, z, w] → matrix3d. Sahnede y yukarı, CSS'te y aşağıdır: F·R·F (F = köşegen 1, −1, 1).
   */
  function cssMatrix([x, y, z, w]) {
    const R = [
      [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
      [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
      [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ];
    const f = [1, -1, 1];
    const n = (v) => (Math.abs(v) < 1e-6 ? 0 : Number(v.toFixed(5)));
    const c = [];
    for (let j = 0; j < 3; j++) { for (let i = 0; i < 3; i++) c.push(n(f[i] * f[j] * R[i][j])); c.push(0); }
    return `matrix3d(${[...c, 0, 0, 0, 1].join(',')})`;
  }

  // ad, CSS yerleşimi, izleyiciye bakan yön, yukarı yön
  const FACES = [
    ['Ön', '', [0, 0, 1], [0, 1, 0]],
    ['Arka', 'rotateY(180deg) ', [0, 0, -1], [0, 1, 0]],
    ['Sağ', 'rotateY(90deg) ', [1, 0, 0], [0, 1, 0]],
    ['Sol', 'rotateY(-90deg) ', [-1, 0, 0], [0, 1, 0]],
    ['Üst', 'rotateX(90deg) ', [0, 1, 0], [0, 0, -1]],
    ['Alt', 'rotateX(-90deg) ', [0, -1, 0], [0, 0, 1]],
  ];
  const HALF = 25; // küpün yarı kenarı (px)

  /** Köşe yönü için eğik bakış: back = köşe, up = ona dik ve y'ye en yakın yön. */
  function iso(sx, sy, sz) {
    const k = 1 / Math.sqrt(3);
    const b = [sx * k, sy * k, sz * k];
    const d = b[1];
    const u = [-d * b[0], 1 - d * b[1], -d * b[2]];
    const l = Math.hypot(...u);
    return [b, u.map((v) => v / l)];
  }

  let box = null;
  let cube = null;
  let env = null;
  let last = '';

  function h(tag, cls, attrs = {}) {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  }

  function paint(view) {
    if (!cube || !view) return;
    const m = cssMatrix(view.slice(4, 8));
    if (m === last) return;
    last = m;
    cube.style.transform = m;
  }

  function build() {
    box = h('div', 'vcube', { id: 'view-cube', role: 'group', 'aria-label': 'Yön küpü' });
    const home = h('button', 'vcube-home', { type: 'button', title: 'Ana görünüm: önden bak ve sığdır', 'aria-label': 'Ana görünüm' });
    home.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11.500 12 4.500l8 7"/><path d="M6.500 10v9h11v-9"/></svg>';
    home.addEventListener('click', async () => { await env.viewer.orient([0, 0, 1], [0, 1, 0], 300); env.viewer.reset(); });
    const scene = h('div', 'vcube-scene');
    cube = h('div', 'vcube-body');
    for (const [name, place, back, up] of FACES) {
      const b = h('button', 'vcube-face', { type: 'button', title: `${name} görünüm`, 'data-face': name });
      b.textContent = name;
      b.style.transform = `${place}translateZ(${HALF}px)`;
      b.addEventListener('click', () => { if (!dragged) env.viewer.orient(back, up); });
      cube.append(b);
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const b = h('button', 'vcube-corner', { type: 'button', tabindex: '-1', 'aria-hidden': 'true' });
      // Köşe düğmesi köşegene dik durur
      b.style.transform = `translate3d(${sx * HALF}px, ${-sy * HALF}px, ${sz * HALF}px) rotateY(${sz > 0 ? sx * 45 : sx * 135}deg) rotateX(${sy * 35.26}deg)`;
      const [back, up] = iso(sx, sy, sz);
      b.addEventListener('click', () => { if (!dragged) env.viewer.orient(back, up); });
      cube.append(b);
    }
    for (const [k, t] of [['x', `translate3d(${HALF + 9}px, ${HALF}px, ${-HALF}px)`], ['y', `translate3d(${-HALF}px, ${-HALF - 9}px, ${-HALF}px)`], ['z', `translate3d(${-HALF}px, ${HALF}px, ${HALF + 9}px)`]]) {
      const a = h('i', `vcube-axis ax-${k}`, { 'aria-hidden': 'true', 'data-noi18n': '' });
      a.style.transform = t;
      cube.append(a);
    }
    scene.append(cube);
    box.append(home, scene);
    // Dört ok 15° döndürür, iki yay görünümü kendi düzleminde yatırır
    const I = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`;
    for (const [k, title, ax, deg, d] of [
      ['up', 'Yukarı döndür', 'vx', -15, '<path d="M8 4.500 13 11H3z"/>'], ['down', 'Aşağı döndür', 'vx', 15, '<path d="M8 11.500 3 5h10z"/>'],
      ['left', 'Sola döndür', 'vy', -15, '<path d="M4.500 8 11 3v10z"/>'], ['right', 'Sağa döndür', 'vy', 15, '<path d="M11.500 8 5 13V3z"/>'],
      ['ccw', 'Sola yatır', 'vz', 15, '<path class="arc" d="M13 11.500A6.500 6.500 0 0 0 4.200 5.200"/><path d="M6.800 7.300 1.800 7.200 5 2.800z"/>'], ['cw', 'Sağa yatır', 'vz', -15, '<path class="arc" d="M3 11.500a6.500 6.500 0 0 1 8.800-6.300"/><path d="M9.200 7.300l5-.1L11 2.800z"/>'],
    ]) {
      const b = h('button', `vcube-turn t-${k}`, { type: 'button', title, 'aria-label': title });
      b.innerHTML = I(d);
      b.addEventListener('click', () => env.viewer.v.rotate(deg, ax, 160));
      box.append(b);
    }
    drag(scene);
    return box;
  }

  /* Küpü sürüklemek yapıyı döndürür */
  let dragged = false;
  function drag(el) {
    let p = null;
    el.addEventListener('pointerdown', (e) => { if (e.button === 0) { p = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, id: e.pointerId }; dragged = false; } });
    el.addEventListener('pointermove', (e) => {
      if (!p || e.pointerId !== p.id) return;
      if (!dragged && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 4) return;
      if (!dragged) { dragged = true; try { el.setPointerCapture(p.id); } catch { /* yoksay */ } }
      const v = env.viewer.v;
      v.rotate((e.clientX - p.x) * 1.6, 'vy');
      v.rotate((e.clientY - p.y) * 1.6, 'vx');
      p.x = e.clientX;
      p.y = e.clientY;
    });
    const end = () => { p = null; if (dragged) setTimeout(() => { dragged = false; }, 0); };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  let shown = true;
  function apply() { if (box) box.hidden = !shown; }

  function init(o) {
    env = o;
    const stage = doc.getElementById('stage');
    if (!stage || !o.viewer) return;
    try { shown = root.localStorage.getItem(KEY) !== '0'; } catch { shown = true; }
    stage.append(build());
    apply();
    const v = o.viewer.v;
    o.viewer.onView(paint);
    paint(v.getView());
    // Gezinme çubuğu: yaklaş, uzaklaş, izdüşüm
    const on = (id, fn) => { const b = doc.getElementById(id); if (b) b.addEventListener('click', fn); };
    on('btn-zin', () => v.zoom(1.25, 200));
    on('btn-zout', () => v.zoom(0.8, 200));
    on('btn-ortho', () => o.update({ ortho: !o.viewer.state.ortho }));
  }

  M3D.ViewCube = {
    init, cssMatrix, iso,
    isShown: () => shown,
    toggle() {
      shown = !shown;
      try { root.localStorage.setItem(KEY, shown ? '1' : '0'); } catch { /* depolama kapalı */ }
      apply();
    },
    paint,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.ViewCube;
})(typeof window !== 'undefined' ? window : globalThis);
