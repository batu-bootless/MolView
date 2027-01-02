/*
 * Görünüm kipleri, stereo, alana yakınlaşma, kayıtlı görünümler ve döndürme/tur videosu.
 *
 * Saf hesap (birim testli): slerp, mixView, turnView, tour, turntable, sideXY, sideFit
 * Sahneye bağlı: M3D.ViewFx.attach(viewer) → { applyMode, stereo, area, go, … } (js/viewer.js çağırır)
 * Görünüm dizisi 3B kitaplığın getView() biçimidir: [x, y, z, uzaklık z'si, qx, qy, qz, qw].
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const CAMERA_Z = 150; // 3B kitaplığın kamera konumu

  /* ---------- saf hesap ---------- */
  function slerp(a, b, t) {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    let e = b;
    if (d < 0) { d = -d; e = b.map((x) => -x); } // kısa yay
    let p = 1 - t;
    let q = t;
    if (d < 0.9995) {
      const w = Math.acos(Math.min(1, d));
      p = Math.sin((1 - t) * w) / Math.sin(w);
      q = Math.sin(t * w) / Math.sin(w);
    }
    const r = a.map((x, i) => p * x + q * e[i]);
    const n = Math.hypot(...r) || 1;
    return r.map((x) => x / n);
  }
  /** İki görünüm arası (t: 0–1); uzaklık logaritmik değişir, böylece yakınlaşma sabit hızda görünür. */
  function mixView(a, b, t) {
    if (t <= 0) return a.slice(0, 8);
    if (t >= 1) return b.slice(0, 8);
    const da = Math.max(1, CAMERA_Z - a[3]);
    const db = Math.max(1, CAMERA_Z - b[3]);
    const d = Math.exp(Math.log(da) * (1 - t) + Math.log(db) * t);
    return [0, 1, 2].map((k) => a[k] * (1 - t) + b[k] * t).concat(CAMERA_Z - d, slerp(a.slice(4, 8), b.slice(4, 8), t));
  }
  const ease = (t) => t * t * (3 - 2 * t);
  const qmul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  /** Yöneyi kuaterniyonla döndürür. */
  const rotate = (q, v) => qmul(qmul(q, [...v, 0]), [-q[0], -q[1], -q[2], q[3]]).slice(0, 3);
  /** Görünümü ekran eksenlerinden biri çevresinde döndürür (y: dik, x: yatay, z: bakış yönü). */
  function turnView(view, axis, deg) {
    const h = (deg * Math.PI) / 360;
    const q = [0, 0, 0, Math.cos(h)];
    q['xyz'.indexOf(axis)] = Math.sin(h);
    return view.slice(0, 4).concat(qmul(q, view.slice(4, 8)));
  }
  /** Tam dönüş: n kare; son kare ilkini yinelemez (kesintisiz döngü). */
  const turntable = (view, axis, n, deg = 360) => Array.from({ length: n }, (_, i) => turnView(view, axis, (deg * i) / n));
  /** Görünümler arası gezinti: her geçiş move, her durakta hold kare; loop: sona gelince başa döner. */
  function tour(views, { move = 30, hold = 10, loop = false } = {}) {
    if (!views.length) return [];
    const out = [];
    const stops = loop && views.length > 1 ? views.concat([views[0]]) : views;
    stops.forEach((v, i) => {
      const last = i === stops.length - 1;
      if (!(last && loop && views.length > 1)) for (let k = 0; k < Math.max(1, hold); k++) out.push(v.slice(0, 8));
      if (!last) for (let k = 1; k <= move; k++) if (k < move || !(loop && i === stops.length - 2)) out.push(mixView(v, stops[i + 1], ease(k / (move + 1))));
    });
    return out;
  }
  /** Yan yana stereoda ekran noktasının tek göz görüntüsündeki yeri (−1…1); k: yarıya sığdırma çarpanı. */
  const sideXY = (p, k = 1) => ({ x: (p.x < 0 ? p.x + 0.5 : p.x - 0.5) * k, y: p.y * k });
  /** Yarım genişliğe sığması için uzaklaşma çarpanı (geniş alanda sığdırma yüksekliğe göredir). */
  const sideFit = (W, H) => Math.max(1, Math.min(W, H) / (W / 2));

  /* ---------- görünüm kipleri ---------- */
  const MODES = {
    none: null,
    soft: { style: 'ambientOcclusion', strength: 2.4, scale: 4 },
    outline: { style: 'outline', color: '#10151d', width: 0.055 },
    both: { style: 'outline ambientOcclusion', color: '#10151d', width: 0.045, strength: 2.4, scale: 4 },
  };
  // Atomların iç içe geçtiği gösterimlerde aynı güç sahneyi karartır
  const DENSE = new Set(['spacefill', 'cartoon', 'cartoon-sc', 'trace']);
  function applyMode(v, fx, rep, screen = false) {
    const m = { ...(MODES[fx] || { style: '' }) };
    // Ana çizgi işleme zincirinde ekran pikseliyle çizilebiliyorsa (js/render-fx.js) kitaplığın çizgisi
    // kullanılmaz: onunki Å cinsindendir, büyük yapıya uzaktan bakınca incelip kaybolur.
    if (screen && m.style.includes('outline')) m.style = m.style.replace('outline', '').trim();
    if (m.strength && DENSE.has(rep)) m.strength = 1.35;
    // Kalite basamağı ortam gölgesinin gücünü ve yarıçapını ölçekler (js/render-quality.js)
    const q = M3D.Quality && M3D.Quality.live && M3D.Quality.live.ao;
    if (q && m.strength) { m.strength *= q.strength; m.scale = q.radius; }
    v.setViewStyle(m);
    // Kitaplık yarıçapı ambientOcclusion için aktarmıyor; doğrudan çiziciye verilir
    if (m.scale && v.renderer && v.renderer.enableAmbientOcclusion) v.renderer.enableAmbientOcclusion({ strength: m.strength, scale: m.scale });
  }

  /* ---------- stereo ----------
   * Her çizimde kamera iki göz için yana kaydırılır, iki görüntü üstteki tuvalde birleştirilir. */
  const EYE = Math.tan((2.5 * Math.PI) / 180); // göz başına 2,5°
  class Stereo {
    constructor(viewer) {
      this.viewer = viewer;
      this.mode = 'none';
      this.canvas = null;
      const v = (this.v = viewer.v);
      this.show = v.show.bind(v);
      v.show = (quiet) => (this.mode === 'none' || !v.scene ? this.show(quiet) : this.paint(quiet));
      const xy = v.mouseXY.bind(v);
      v.mouseXY = (x, y) => { const p = xy(x, y); if (!this.split) return p; const c = v.getCanvas(); return sideXY(p, sideFit(c.width, c.height)); };
    }

    get split() { return this.mode === 'side' || this.mode === 'cross'; }

    set(mode) {
      this.mode = ['side', 'cross', 'anaglyph'].includes(mode) ? mode : 'none';
      if (this.mode === 'none') {
        if (this.canvas) { this.canvas.remove(); this.canvas = null; }
      } else if (!this.canvas) {
        this.canvas = document.createElement('canvas');
        this.canvas.className = 'stereo-canvas';
        this.viewer.el.appendChild(this.canvas);
      }
      this.viewer.el.dataset.stereo = this.mode;
    }

    eye(side, fit = 1) {
      const cam = this.v.camera;
      const p = this.v.rotationGroup.position;
      const z = p.z;
      p.z = CAMERA_Z - (CAMERA_Z - z) * fit;
      cam.position.x = side * (CAMERA_Z - p.z) * EYE;
      cam.lookAt(cam.position.clone().set(0, 0, p.z));
      this.show(true);
      p.z = z;
    }

    paint(quiet) {
      const v = this.v;
      const src = v.getCanvas();
      const c = this.canvas;
      const W = src.width;
      const H = src.height;
      if (!W || !H) return this.show(quiet);
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const g = c.getContext('2d');
      g.globalCompositeOperation = 'source-over';
      if (this.split) {
        const h = Math.floor(W / 2);
        const crop = Math.floor(W / 4);
        [-1, 1].forEach((s, i) => { this.eye(this.mode === 'cross' ? -s : s, sideFit(W, H)); g.drawImage(src, crop, 0, h, H, i * h, 0, h, H); });
        g.fillStyle = 'rgba(120,130,145,0.6)';
        g.fillRect(h - 1, 0, 2, H);
      } else {
        const half = this.half || (this.half = document.createElement('canvas'));
        half.width = W;
        half.height = H;
        const t = half.getContext('2d');
        // Kırmızı kanal sol gözden (gri tonlu: gözü yormaz), yeşil ve mavi sağ gözden
        this.eye(-1);
        g.filter = 'grayscale(1)';
        g.drawImage(src, 0, 0);
        g.filter = 'none';
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = '#ff0000';
        g.fillRect(0, 0, W, H);
        this.eye(1);
        t.drawImage(src, 0, 0);
        t.globalCompositeOperation = 'multiply';
        t.fillStyle = '#00ffff';
        t.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'lighter';
        g.drawImage(half, 0, 0);
        g.globalCompositeOperation = 'source-over';
      }
      // Kamera ortaya döner: tıklama ve etiket yerleri tek gözlü görünüme göre bulunur
      v.camera.position.x = 0;
      v.camera.lookAt(v.lookingAt);
      this.show(quiet);
    }
  }

  /* ---------- sahneye bağlama ---------- */
  function attach(viewer) {
    const v = viewer.v;
    const stereo = new Stereo(viewer);
    const screen = () => !!(viewer.rfx && viewer.rfx.available);
    let run = 0;
    const api = {
      stereo,
      /** Ortam gölgesi/ana çizgi kipini yeniden uygular (kalite değişince). */
      mode: () => applyMode(v, viewer.state.fx, viewer.state.rep, screen()),
      apply(state, changed) {
        if (changed('fx') || (changed('rep') && state.fx !== 'none')) applyMode(v, state.fx, state.rep, screen());
        if (changed('ortho')) v.setProjection(state.ortho ? 'orthographic' : 'perspective');
        if (changed('stereo')) stereo.set(state.stereo);
      },
      stop() { run++; },
      /** Yumuşak geçiş (ms); yeni geçiş ya da fareyle döndürme öncekini durdurur. */
      go(to, ms = 700) {
        const id = ++run;
        const from = v.getView();
        if (!ms || (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches)) { v.setView(to.slice(0, 8)); v.render(); return Promise.resolve(true); }
        const t0 = root.performance.now();
        return new Promise((resolve) => {
          const step = (now) => {
            if (id !== run) { resolve(false); return; }
            const t = Math.min(1, Math.max(0, (now - t0) / ms));
            v.setView(mixView(from, to, ease(t)));
            if (t < 1) root.requestAnimationFrame(step);
            else { v.render(); resolve(true); }
          };
          root.requestAnimationFrame(step);
        });
      },
      /** Ekrandaki dikdörtgene (tuval pikseli, CSS) yakınlaşır. */
      zoomRect(r, ms = 450) {
        const W = viewer.el.clientWidth;
        const H = viewer.el.clientHeight;
        if (!(r.w > 6 && r.h > 6) || !W || !H) return false;
        const from = v.getView();
        const f = Math.min(W / r.w, H / r.h);
        // Dönme merkezinin derinliğinde bir Å kaç piksel? Dikdörtgenin ortasındaki nokta, içindeki atomların
        // ortalama derinliğinde alınır ve yeni dönme merkezi olur.
        const back = [-from[4], -from[5], -from[6], from[7]];
        const c = [-from[0], -from[1], -from[2]];
        const e = rotate(back, [1, 0, 0]);
        const [p, q] = v.modelToScreen([c, c.map((x, k) => x + e[k])].map(([x, y, z]) => ({ x, y, z })));
        const s = 1 / Math.max(1e-6, Math.hypot(q.x - p.x, q.y - p.y));
        const D = CAMERA_Z - from[3];
        const el = viewer.el.getBoundingClientRect();
        const zs = [];
        viewer.screenPoints().forEach((t, i) => {
          const a = viewer.atoms[i];
          if (!t || !a) return;
          const x = t.x - root.scrollX - el.left;
          const y = t.y - root.scrollY - el.top;
          if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) zs.push(rotate(from.slice(4, 8), [a.x - c[0], a.y - c[1], a.z - c[2]])[2]);
        });
        const z = zs.length ? zs.reduce((m, t) => m + t, 0) / zs.length : 0;
        const k = viewer.state.ortho ? 1 : (D - z) / D;
        const d = rotate(back, [k * s * (r.x + r.w / 2 - W / 2), -k * s * (r.y + r.h / 2 - H / 2), z]);
        const dist = Math.max(2, (k * D) / f);
        api.go([from[0] - d[0], from[1] - d[1], from[2] - d[2], CAMERA_Z - dist, ...from.slice(4, 8)], ms);
        return true;
      },
      /** Dikdörtgen çizdirir; Esc vazgeçirir. */
      pickArea() {
        if (api.cancelArea) { api.cancelArea(); return Promise.resolve(false); }
        return new Promise((resolve) => {
          const box = document.createElement('div');
          box.className = 'area-zoom';
          const rect = document.createElement('div');
          box.append(rect);
          viewer.el.parentNode.append(box);
          let s = null;
          const done = (ok) => { box.remove(); root.removeEventListener('keydown', key, true); api.cancelArea = null; resolve(ok); };
          const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } };
          api.cancelArea = () => done(false);
          const of = (e) => {
            const b = box.getBoundingClientRect();
            const x = Math.min(Math.max(e.clientX - b.left, 0), b.width);
            const y = Math.min(Math.max(e.clientY - b.top, 0), b.height);
            return { x: Math.min(x, s.x), y: Math.min(y, s.y), w: Math.abs(x - s.x), h: Math.abs(y - s.y) };
          };
          box.addEventListener('pointerdown', (e) => {
            if (e.button) return;
            const b = box.getBoundingClientRect();
            s = { x: e.clientX - b.left, y: e.clientY - b.top };
            try { box.setPointerCapture(e.pointerId); } catch { /* yapay olay */ }
          });
          box.addEventListener('pointermove', (e) => {
            if (!s) return;
            const r = of(e);
            Object.assign(rect.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px`, display: 'block' });
          });
          box.addEventListener('pointerup', (e) => { if (!s) return; const r = of(e); const b = box.getBoundingClientRect(); const o = viewer.el.getBoundingClientRect(); done(true); api.zoomRect({ ...r, x: r.x + b.left - o.left, y: r.y + b.top - o.top }); });
          root.addEventListener('keydown', key, true);
        });
      },
      /** Sahnenin baktığı nokta (yapı uzayı). */
      center() { const w = viewer.v.getView(); return { x: -w[0], y: -w[1], z: -w[2] }; },
      /** Ekran noktasının, bakılan noktadan geçen ekrana paralel düzlemdeki yeri. */
      pointAt(x, y) {
        const w = viewer.v.getView();
        const r = viewer.el.getBoundingClientRect();
        const k = 1 / Math.max(0.01, viewer.pxPerA());
        const d = rotate([-w[4], -w[5], -w[6], w[7]], [(x - root.scrollX - r.left - r.width / 2) * k, -(y - root.scrollY - r.top - r.height / 2) * k, 0]);
        return { x: d[0] - w[0], y: d[1] - w[1], z: d[2] - w[2] };
      },
      /** Ekran noktasına en yakın görünür atomun dizini (px içinde) ya da −1. */
      nearest(x, y, px = 18) {
        let best = -1;
        let bd = px * px;
        viewer.screenPoints().forEach((p, i) => {
          if (!p) return;
          const d = (p.x - x) ** 2 + (p.y - y) ** 2;
          if (d < bd) { bd = d; best = i; }
        });
        return best;
      },
    };
    viewer.el.addEventListener('pointerdown', () => api.stop(), true);
    viewer.el.addEventListener('wheel', () => api.stop(), { capture: true, passive: true });
    return api;
  }

  M3D.ViewFx = { attach, MODES, slerp, mixView, turnView, rotate, turntable, tour, ease, sideXY, sideFit };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.ViewFx;
})(typeof window !== 'undefined' ? window : globalThis);
