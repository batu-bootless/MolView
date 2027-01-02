/*
 * Görüntü kalitesi: çizim çözünürlüğü, yüzey ızgarası, kıvrım bölüntüsü, küre bölüntüsü,
 * ortam gölgesi gücü ve netleştirme süzgeci tek yerden yönetilir.
 *
 * Neden: 3B kitaplık sahneyi ekran piksel oranıyla çizer, çözücü yüzeyini sabit ızgarada
 * (ölçek 2) örnekler ve kıvrımları 10 bölüntüyle yumuşatır. Bu değerler küçük moleküllerde
 * gereğinden kaba kalıyor. Burada sahnenin büyüklüğüne göre bir plan hesaplanır: küçük
 * yapıda ızgara ve çözünürlük yükselir, çok atomlu yapıda düşer (hız).
 *
 *   clean(ham)            saklanan ayarın doğrulanması (saf)
 *   plan(girdi)           sahne için çizim ayarları (saf)
 *   attach(viewer)        sahneye bağlanma → { opts, set, now, apply, sharpen, ao, … }
 *
 * Uygulama yolları:
 *   - çizim çözünürlüğü: çizici yeniden boyutlanırken piksel oranı geçici olarak yükseltilir
 *   - yüzey ızgarası:    3B kitaplığın yüzey sınıfındaki ölçek çarpanı ve yumuşatma geçişi
 *   - küre bölüntüsü:    kitaplığın küre çizimine varsayılan bölüntü verilir (simgeler, ölçüm)
 *   - kıvrım bölüntüsü:  modelin kıvrım kalitesi; biçem yeniden uygulanınca geçerli olur
 *   - netleştirme:       js/render-fx.js'teki son geçiş (keskinleştirme süzgeci)
 *   - malzeme:           js/render-material.js (parlama, kenar koyulaşması, ortam payı)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const KEY = 'molview.kalite';
  const LEVELS = ['standart', 'yuksek', 'ultra'];
  const NAMES = { standart: 'Standart', yuksek: 'Yüksek', ultra: 'En yüksek' };
  const MATERIALS = ['mat', 'saten', 'parlak'];
  const DEF = { level: 'yuksek', sharpen: 30, material: 'parlak' };
  const RANGE = { sharpen: [0, 100, 5] };

  /* Sütunlar sahne büyüklüğü: 0 küçük (≤300 atom), 1 orta (≤3000), 2 büyük (≤25000), 3 çok büyük.
   * Satırlar kalite basamağı: standart, yüksek, en yüksek. */
  const PIXEL = [[2, 2, 2, 1.5], [3, 2.5, 2, 1.5], [4, 3, 2.5, 2]]; // hedef çizim piksel oranı
  const SURF = [[2, 2, 2, 1.5], [3.2, 2.6, 2, 1.5], [4, 3, 2.4, 1.8]]; // yüzey ızgara çarpanı
  const SMOOTH = [[1, 1, 1, 1], [1, 1, 1, 1], [2, 2, 1, 1]]; // yüzey yumuşatma geçişi
  const SPHERE = [[2, 2, 2, 1], [3, 3, 2, 1], [4, 3, 2, 1]]; // küre bölüntüsü (simgeler)
  const CARTOON = [[10, 10, 10, 6], [16, 14, 10, 6], [20, 16, 12, 8]]; // kıvrım bölüntüsü
  const AOK = [1, 1.1, 1.25]; // ortam gölgesi gücü çarpanı
  const AOR = [4, 4.5, 5]; // ortam gölgesi yarıçapı
  const MAXPX = 14e6; // en çok çizilen piksel (arka tampon): bellek ve hız sınırı
  // Sık ızgaralı yüzey ana iş parçacığında hesaplanır (3B kitaplığın işçisine yama geçmez),
  // bu yüzden ızgara gözü sayısı sınırlanır: yaklaşık 1 µs/göz → en çok ~2,5 sn.
  const MAXVOX = 2.5e6;

  function clean(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const level = LEVELS.includes(r.level) ? r.level : DEF.level;
    const s = Number(r.sharpen);
    const sharpen = Number.isFinite(s) ? Math.max(0, Math.min(100, Math.round(s / 5) * 5)) : DEF.sharpen;
    const material = MATERIALS.includes(r.material) ? r.material : DEF.material;
    return { level, sharpen, material };
  }

  /** Atom sayısından sahne büyüklüğü sınıfı (0–3). */
  function sizeClass(atoms) {
    const n = Number(atoms) || 0;
    return n <= 300 ? 0 : n <= 3000 ? 1 : n <= 25000 ? 2 : 3;
  }

  /**
   * Sahne için çizim ayarları (saf).
   * atoms: görünen atom sayısı, area: tuval alanı (CSS pikseli), dpr: ekranın piksel oranı,
   * span: yapının en uzun kenarı (Å; yüzey ızgarasının sınırı), software: yazılımsal çizici.
   */
  function plan({ level = DEF.level, sharpen = DEF.sharpen, atoms = 0, area = 0, dpr = 1, span = 0, software = false } = {}) {
    const o = clean({ level, sharpen });
    const i = LEVELS.indexOf(o.level);
    const s = sizeClass(atoms);
    const base = Math.max(1, Number(dpr) || 1);
    let pixel = software ? 1 : Math.max(base, PIXEL[i][s]);
    const px = Math.max(1, Number(area) || 0);
    if (area > 0) pixel = Math.max(1, Math.min(pixel, Math.sqrt(MAXPX / px))); // arka tampon sınırı
    let scale = software ? 2 : SURF[i][s];
    let smooth = software ? 1 : SMOOTH[i][s];
    const box = Math.max(0, Number(span) || 0) + 8; // yüzey kutusu: yapı + iki yandan sonda payı
    if (scale > 2 && span > 0) {
      const lim = Math.cbrt(MAXVOX) / box;
      if (lim < scale) { scale = lim < 2 ? 2 : Math.floor(lim * 10) / 10; } // 2'nin altına inmez: kitaplık varsayılanı
      if (scale <= 2) { scale = 2; smooth = 1; }
    }
    return {
      level: o.level,
      size: s,
      pixel: Math.floor(pixel * 100) / 100, // aşağı yuvarlanır: arka tampon sınırı aşılmasın
      sphere: software ? 2 : SPHERE[i][s],
      cartoon: software ? 10 : CARTOON[i][s],
      surf: { scale, smooth },
      ao: { strength: AOK[i], radius: software ? 4 : AOR[i] },
      sharpen: software ? 0 : o.sharpen / 100,
    };
  }

  /** Kalite basamağının adı. */
  const label = (level) => NAMES[LEVELS.includes(level) ? level : DEF.level];

  /* ---------- 3B kitaplığa bağlanan yamalar ----------
   * Kitaplık küre bölüntüsünü ve yüzey ızgarasını dışarıya açmıyor; ikisi de çizim anında
   * okunan değerler olduğu için buradaki live nesnesi üzerinden verilir. Yama bir kez kurulur. */
  const live = { sphere: 2, surfScale: 2, surfSmooth: 1, ao: { strength: 1, radius: 4 } };
  let hooked = false;
  function hook(win) {
    if (hooked) return true;
    const D = win && win.$3Dmol;
    if (!D) return false;
    const GD = D.GLDraw;
    if (GD && typeof GD.drawSphere === 'function') {
      const orig = GD.drawSphere;
      GD.drawSphere = function drawSphere(geo, pos, radius, color, quality) {
        return orig.call(this, geo, pos, radius, color, quality == null ? live.sphere : quality);
      };
      GD.drawSphere.molviewQuality = true;
    }
    const PS = D.ProteinSurface;
    if (PS && PS.prototype && typeof PS.prototype.initparm === 'function') {
      const oi = PS.prototype.initparm;
      PS.prototype.initparm = function initparm(extent, btype, volume) {
        // Kitaplık büyük hacimde ölçeği yarıya böler (varsayılanın yarısı): iki alan da verilir.
        this.scaleFactor = live.surfScale;
        this.defaultScaleFactor = live.surfScale * 2;
        return oi.call(this, extent, btype, volume);
      };
      const om = PS.prototype.marchingcube;
      if (typeof om === 'function') {
        PS.prototype.marchingcube = function marchingcube(type) {
          const out = om.call(this, type);
          const extra = Math.max(0, (live.surfSmooth | 0) - 1);
          const MC = PS.MarchingCube;
          if (extra > 0 && MC && typeof MC.laplacianSmooth === 'function') MC.laplacianSmooth(extra, this.verts, this.faces);
          return out;
        };
      }
      PS.molviewQuality = true;
    }
    hooked = true;
    return true;
  }

  /** Çiziciyi hedef piksel oranıyla yeniden boyutlandırır (oran yalnız bu süre boyunca değişir). */
  function withPixelRatio(win, k, fn) {
    const d = Object.getOwnPropertyDescriptor(win, 'devicePixelRatio');
    const base = ((d && d.get ? d.get.call(win) : win.devicePixelRatio) || 1);
    if (!(k > base)) { fn(); return base; }
    Object.defineProperty(win, 'devicePixelRatio', { configurable: true, get: () => k });
    try { fn(); } finally {
      if (d) Object.defineProperty(win, 'devicePixelRatio', d);
      else delete win.devicePixelRatio;
    }
    return k;
  }

  /* ---------- sahneye bağlanma ---------- */
  function attach(viewer) {
    let opts = clean(null);
    try { opts = clean(JSON.parse(root.localStorage.getItem(KEY) || 'null')); } catch { /* bozuk kayıt: varsayılan */ }
    const subs = [];
    const ok = hook(root);
    let last = '';
    // Malzeme: kitaplığın program kurucusuna bir kez bağlanılır (bütün sahneler aynı çiziciyi paylaşır)
    const MAT = M3D.Material;
    const matOn = !!(MAT && viewer.v && MAT.hook(viewer.v.renderer));
    if (matOn) MAT.use(opts.material);
    if (matOn && viewer.v.renderer && !viewer.v.renderer.molviewPrepare) {
      // Cam malzemede saydam örgü derinliğe yazmaz (js/render-material.js prepare)
      const r = viewer.v.renderer;
      const base = r.render.bind(r);
      r.molviewPrepare = true;
      r.render = (scene, camera) => { MAT.prepare(scene); return base(scene, camera); };
    }

    const software = () => !!(viewer.rfx && viewer.rfx.software);
    let span = 0; // yapının en uzun kenarı (Å); yükleme ve biçem değişiminde ölçülür
    let memo = null;
    let memoKey = '';

    /** Sahnedeki atomların sınır kutusunun en uzun kenarı (Å). */
    function measure() {
      const lists = [viewer.atoms || [], ...(viewer.overlays || []).filter((o) => o.visible).map((o) => o.atoms)];
      let lo = [Infinity, Infinity, Infinity];
      let hi = [-Infinity, -Infinity, -Infinity];
      let n = 0;
      for (const l of lists) for (const a of l) {
        n++;
        for (const [k, v] of [[0, a.x], [1, a.y], [2, a.z]]) { if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
      }
      span = n ? Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) : 0;
      memoKey = '';
      return span;
    }
    function count() {
      return (viewer.atoms ? viewer.atoms.length : 0)
        + (viewer.overlays || []).reduce((n, o) => n + (o.visible ? o.atoms.length : 0), 0);
    }
    /** Geçerli plan; ucuz bir imza değişmedikçe yeniden hesaplanmaz (her karede sorulabilir). */
    function now() {
      const el = viewer.el;
      const area = el ? Math.max(1, (el.clientWidth || 0) * (el.clientHeight || 0)) : 0;
      const atoms = count();
      const key = `${atoms}|${area}|${opts.level}|${opts.sharpen}|${software()}|${span}|${root.devicePixelRatio || 1}`;
      if (key === memoKey && memo) return memo;
      memoKey = key;
      memo = plan({ ...opts, atoms, area, span, dpr: root.devicePixelRatio || 1, software: software() });
      return memo;
    }

    const api = {
      opts, available: ok, LEVELS, NAMES, RANGE, DEF,
      exporting: false, // yüksek çözünürlüklü görüntü alınırken piksel oranına dokunulmaz
      now,
      label: () => label(opts.level),
      /** Etkin malzeme adı (kitaplığa bağlanılamadıysa null). */
      material: () => (matOn ? MAT.current : null),
      /** js/render-fx.js son geçişi: 0 kapalı, 1 en güçlü. */
      sharpen: () => now().sharpen,
      /** js/view-fx.js ortam gölgesi: güç çarpanı ve yarıçap. */
      ao: () => now().ao,
      /** Yeni yüklenen modellerin kıvrım bölüntüsü. */
      cartoon: () => now().cartoon,
      onChange: (f) => subs.push(f),
      set(p, { keep = true } = {}) {
        opts = clean({ ...opts, ...p });
        api.opts = opts;
        if (keep) try { root.localStorage.setItem(KEY, JSON.stringify(opts)); } catch { /* depolama kapalı */ }
        api.apply({ force: true });
        for (const f of subs) f(opts);
      },
      /**
       * Planı sahneye uygular. quiet: biçem yeniden uygulanmaz (biçem akışının içinden çağrı).
       * force: değişmemiş olsa da yüzey ve çözünürlük yenilenir.
       */
      apply({ quiet = false, force = false } = {}) {
        if (matOn && MAT.use(opts.material)) MAT.refresh(viewer); // malzeme değişti: programlar yenilenir
        measure();
        const p = now();
        const sig = `${p.pixel}|${p.sphere}|${p.cartoon}|${p.surf.scale}|${p.surf.smooth}|${p.ao.strength}|${p.ao.radius}`;
        const fresh = sig !== last;
        if (!fresh && !force) return p;
        const surfChanged = !last || last.split('|').slice(3, 5).join('|') !== `${p.surf.scale}|${p.surf.smooth}`;
        const aoChanged = !last || last.split('|').slice(5).join('|') !== `${p.ao.strength}|${p.ao.radius}`;
        const cartoonChanged = !last || Number(last.split('|')[2]) !== p.cartoon;
        last = sig;
        live.sphere = p.sphere;
        live.surfScale = p.surf.scale;
        live.surfSmooth = p.surf.smooth;
        live.ao = p.ao;
        if ((aoChanged || force) && viewer.fx && viewer.fx.mode && viewer.state && viewer.state.fx !== 'none') viewer.fx.mode();
        const v = viewer.v;
        if (v && v.config) v.config.cartoonQuality = p.cartoon;
        for (const m of [viewer.model, ...(viewer.overlays || []).map((o) => o.model)]) {
          if (m) m.defaultCartoonQuality = p.cartoon;
        }
        if (!api.exporting) api.resize(); // dışa aktarmada çizici daha yüksek oranda: dokunulmaz
        if (!quiet && viewer.model) {
          if (cartoonChanged || force) viewer.applyStyle();
          if ((surfChanged || force) && viewer.state.surface !== 'none') {
            viewer.surf.key = null; // yüzey yeniden hesaplanır
            viewer.applySurface();
          }
        }
        return p;
      },
      /** Sahnenin sınır kutusunu yeniden ölçer (yükleme, gizleme, üst üste bindirme). */
      measure,
      /**
       * Yüzey hesabını sarar: ızgara kitaplığın varsayılanından sıkken hesap ana iş parçacığında
       * yapılır, çünkü kitaplığın yüzey işçisi ayrı bir kopya çalıştırır ve ızgara yaması oraya
       * geçmez. Göz sayısı plan tarafından sınırlandığı için bu birkaç yüz milisaniyedir.
       */
      withSurface(fn) {
        const D = root.$3Dmol;
        const p = now();
        if (!D || typeof D.setSyncSurface !== 'function' || !(p.surf.scale > 2)) return fn();
        D.setSyncSurface(true);
        try { return fn(); } finally { D.setSyncSurface(false); }
      },
      /** Çiziciyi kalite planının piksel oranıyla boyutlandırır. */
      resize() {
        const v = viewer.v;
        if (!v || !v.renderer) return 1;
        return withPixelRatio(root, now().pixel, () => { v.resize(); });
      },
    };
    return api;
  }

  M3D.Quality = { attach, plan, clean, label, sizeClass, withPixelRatio, hook, live, LEVELS, NAMES, DEF, RANGE, MATERIALS, PIXEL, SURF, SPHERE, CARTOON };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Quality;
})(typeof window !== 'undefined' ? window : globalThis);
