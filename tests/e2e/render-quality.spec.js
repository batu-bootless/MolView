'use strict';
/*
 * Görüntü kalitesi (uçtan uca): kalite planı sahneye gerçekten uygulanıyor mu?
 *   - ayarlar penceresinde "Görüntü kalitesi" bölümü ve kalite seçimi
 *   - kalite basamağı değişince: çizim çözünürlüğü (tuvalin arka tamponu), yüzey ızgarası,
 *     kıvrım bölüntüsü ve küre bölüntüsü değişir
 *   - molekül yüzeyi daha sık ızgarada daha çok köşe üretir (gerçek 3B kitaplıkla ölçülür)
 *   - açılışta yumuşak gölge (ortam gölgesi) kipi açıktır
 *   - malzeme (js/render-material.js): kitaplığın gölgelendiricileri parlamayla derlenir, seçim
 *     görüntüyü değiştirir, "Mat" kitaplığın kendi programına döner
 *   - yüzey hesaplanırken kapatılırsa bekleme göstergesi kalkar
 *
 * Sınamada ekran kartı yazılımsaldır (sanal ekran): kalite planı böyle bir çizicide kendini
 * kısar. Çizim yollarını ölçebilmek için testler yazılımsal işareti geçici olarak kapatır;
 * ölçümden sonra geri alınır.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch, idle, search, settingsTab, viewerHash } = require('./harness');

describe('Görüntü kalitesi', { timeout: 300000 }, () => {
  let ctx;
  const ev = (fn, arg) => ctx.win.evaluate(fn, arg);
  before(async () => {
    ctx = await launch({ offline: true });
    await idle(ctx.win);
    await search(ctx.win, 'kafein');
    await ctx.win.waitForFunction(() => window.M3D && M3D.viewer && M3D.viewer.atoms && M3D.viewer.atoms.length > 10, null, { timeout: 60000 });
  });
  after(async () => { if (ctx) await ctx.app.close(); });

  it('kalite denetleyicisi sahneye bağlanır, kitaplık yamaları kurulur', async () => {
    const q = await ev(() => ({
      var: !!(M3D.Quality && M3D.viewer.quality),
      level: M3D.viewer.quality.opts.level,
      sharpen: M3D.viewer.quality.opts.sharpen,
      sphereHook: !!($3Dmol.GLDraw.drawSphere && $3Dmol.GLDraw.drawSphere.molviewQuality),
      surfHook: !!$3Dmol.ProteinSurface.molviewQuality,
      atoms: M3D.viewer.atoms.length,
      size: M3D.viewer.quality.now().size,
    }));
    assert.equal(q.var, true, 'M3D.Quality ve viewer.quality');
    assert.equal(q.level, 'yuksek', 'varsayılan kalite: Yüksek');
    assert.equal(q.sharpen, 30);
    assert.equal(q.sphereHook, true, 'küre bölüntüsü yaması');
    assert.equal(q.surfHook, true, 'yüzey ızgarası yaması');
    assert.equal(q.size, 0, `kafein küçük molekül sınıfı (${q.atoms} atom)`);
  });

  it('açılışta yumuşak gölge kipi açık (yazılımsal çizicide sade)', async () => {
    const s = await ev(() => ({ fx: M3D.viewer.state.fx, soft: !!(M3D.viewer.rfx && M3D.viewer.rfx.software) }));
    if (s.soft) assert.equal(s.fx, 'none', 'yazılımsal çizicide sade kip');
    else assert.equal(s.fx, 'soft', 'gerçek ekran kartında yumuşak gölge');
  });

  it('ayarlarda "Görüntü kalitesi" bölümü açılır ve seçim saklanır', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await settingsTab(win, 'isleme');
    await win.click('.rfx-item[data-rfx="kalite"]');
    await win.waitForSelector('#rfx-level');
    assert.equal(await win.locator('#rfx-level').inputValue(), 'yuksek');
    assert.equal(await win.locator('#rfx-sharpen').inputValue(), '30');
    await win.selectOption('#rfx-level', 'ultra');
    await win.fill('#rfx-sharpen', '60');
    await win.dispatchEvent('#rfx-sharpen', 'input');
    const saved = await ev(() => ({
      opts: M3D.viewer.quality.opts,
      kept: JSON.parse(localStorage.getItem('molview.kalite') || 'null'),
    }));
    assert.equal(saved.opts.level, 'ultra');
    assert.equal(saved.opts.sharpen, 60);
    assert.deepEqual(saved.kept, { level: 'ultra', sharpen: 60, material: 'parlak' });
    // Geri al ve pencereyi kapat
    await win.selectOption('#rfx-level', 'yuksek');
    await win.fill('#rfx-sharpen', '30');
    await win.dispatchEvent('#rfx-sharpen', 'input');
    await win.click('#settings-cancel');
    await win.waitForFunction(() => !document.querySelector('#settings-dialog').open);
  });

  it('kalite basamağı çizim çözünürlüğünü ve bölüntüleri yükseltir', async () => {
    const out = await ev(() => {
      const v = M3D.viewer;
      const keep = v.rfx ? v.rfx.software : false;
      const level0 = v.quality.opts.level;
      const read = () => ({
        pixel: v.quality.now().pixel,
        canvas: v.v.getCanvas().width,
        css: v.v.getCanvas().clientWidth,
        sphere: M3D.Quality.live.sphere,
        surf: M3D.Quality.live.surfScale,
        smooth: M3D.Quality.live.surfSmooth,
        cartoon: v.model ? v.model.defaultCartoonQuality : null,
        ao: { ...M3D.Quality.live.ao },
      });
      if (v.rfx) v.rfx.software = false; // yazılımsal çizicide plan kendini kısar
      try {
        v.quality.set({ level: 'standart' }, { keep: false });
        const std = read();
        v.quality.set({ level: 'ultra' }, { keep: false });
        const ultra = read();
        return { std, ultra };
      } finally {
        if (v.rfx) v.rfx.software = keep;
        v.quality.set({ level: level0 }, { keep: false });
      }
    });
    const { std, ultra } = out;
    assert.ok(ultra.pixel > std.pixel, `çözünürlük: ${std.pixel} → ${ultra.pixel}`);
    assert.ok(ultra.canvas > std.canvas, `tuvalin arka tamponu: ${std.canvas} → ${ultra.canvas} piksel`);
    assert.ok(ultra.canvas >= ultra.css * ultra.pixel - 2, 'arka tampon = CSS genişliği × piksel oranı');
    assert.ok(ultra.sphere > std.sphere, `küre bölüntüsü: ${std.sphere} → ${ultra.sphere}`);
    assert.ok(ultra.surf > std.surf, `yüzey ızgarası: ${std.surf} → ${ultra.surf}`);
    assert.equal(ultra.smooth, 2, 'en yüksekte ek yumuşatma geçişi');
    assert.ok(ultra.cartoon > std.cartoon, `kıvrım bölüntüsü: ${std.cartoon} → ${ultra.cartoon}`);
    assert.ok(ultra.ao.strength > std.ao.strength, 'ortam gölgesi güçlenir');
  });

  it('sık ızgara molekül yüzeyinde daha çok köşe üretir', async () => {
    // Yüzey çıkarımı 3B kitaplığın kendi sınıfıyla, sahnedeki gerçek atomlarla ölçülür:
    // ızgara çarpanı yükselince üçgen ağı sıklaşır (görüntüdeki yumuşaklık buradan gelir).
    const out = await ev(() => {
      const list = M3D.viewer.atoms.map((a, i) => ({ x: a.x, y: a.y, z: a.z, elem: a.elem, serial: i }));
      const idx = list.map((_, i) => i);
      const lo = [0, 1, 2].map((k) => Math.min(...list.map((a) => [a.x, a.y, a.z][k])) - 4);
      const hi = [0, 1, 2].map((k) => Math.max(...list.map((a) => [a.x, a.y, a.z][k])) + 4);
      const keep = { s: M3D.Quality.live.surfScale, m: M3D.Quality.live.surfSmooth };
      const mk = (scale, smooth) => {
        M3D.Quality.live.surfScale = scale;
        M3D.Quality.live.surfSmooth = smooth;
        const ps = new $3Dmol.ProteinSurface();
        ps.initparm([lo, hi], true, 1);
        ps.fillvoxels(list, idx);
        ps.buildboundary();
        ps.fastdistancemap();
        ps.boundingatom(false);
        ps.fillvoxelswaals(list, idx);
        ps.marchingcube($3Dmol.SurfaceType.MS);
        const r = ps.getFacesAndVertices(idx);
        return { v: r.vertices.length, f: r.faces.length, scale: ps.scaleFactor };
      };
      try { return { std: mk(2, 1), ultra: mk(4, 2) }; } finally { M3D.Quality.live.surfScale = keep.s; M3D.Quality.live.surfSmooth = keep.m; }
    });
    assert.equal(out.std.scale, 2, 'standart ızgara çarpanı');
    assert.equal(out.ultra.scale, 4, 'en yüksek ızgara çarpanı yüzey sınıfına geçer');
    assert.ok(out.std.v > 300, `standart köşe sayısı: ${out.std.v}`);
    assert.ok(out.ultra.v > out.std.v * 2.5, `köşe sayısı: ${out.std.v} → ${out.ultra.v}`);
    assert.ok(out.ultra.f > out.std.f * 2.5, `üçgen sayısı: ${out.std.f} → ${out.ultra.f}`);
  });

  it('uygulamanın kendi yüzeyi kalite basamağıyla sıklaşır', async () => {
    // Kitaplığın yüzey işçisi ayrı kopya çalıştırdığından sık ızgara ana iş parçacığında hesaplanır;
    // burada sahneye gerçekten eklenen üçgen ağı sayılır.
    const out = await ev(async () => {
      const v = M3D.viewer;
      const verts = () => {
        const s = v.v.surfaces[v.surf.id];
        let n = 0;
        for (const part of Array.isArray(s) ? s : s ? [s] : []) {
          for (const g of (part.geo && part.geo.geometryGroups) || []) n += g.vertices || 0;
        }
        return n;
      };
      const keep = v.rfx ? v.rfx.software : false;
      const level0 = v.quality.opts.level;
      if (v.rfx) v.rfx.software = false;
      try {
        const at = async (level) => {
          v.quality.set({ level }, { keep: false });
          v.surf.key = null;
          v.state.surface = 'MS';
          await v.applySurface();
          return { n: verts(), scale: v.quality.now().surf.scale, span: Math.round(v.quality.measure()) };
        };
        const std = await at('standart');
        const ultra = await at('ultra');
        return { std, ultra };
      } finally {
        if (v.rfx) v.rfx.software = keep;
        v.quality.set({ level: level0 }, { keep: false });
        v.state.surface = 'none';
        v.surf.key = null;
        await v.applySurface();
      }
    });
    assert.ok(out.std.span > 3 && out.std.span < 20, `kafein sınır kutusu: ${out.std.span} Å`);
    assert.equal(out.std.scale, 2, 'standart ızgara');
    assert.equal(out.ultra.scale, 4, 'en yüksek ızgara');
    assert.ok(out.std.n > 300, `standart yüzey köşe sayısı: ${out.std.n}`);
    assert.ok(out.ultra.n > out.std.n * 2, `sahnedeki yüzey köşe sayısı: ${out.std.n} → ${out.ultra.n}`);
  });

  it('netleştirme süzgeci işleme zincirine girer ve sahne çizilir', async () => {
    const out = await ev(() => {
      const v = M3D.viewer;
      const level0 = v.quality.opts.level;
      const sharp0 = v.quality.opts.sharpen;
      const keep = v.rfx ? v.rfx.software : false;
      if (v.rfx) v.rfx.software = false;
      try {
        v.quality.set({ sharpen: 80 }, { keep: false });
        const k = v.quality.sharpen();
        v.v.render(); // süzgeç geçişi gerçekten koşar (hata verirse test düşer)
        return { k, canvas: v.v.getCanvas().width > 0 };
      } finally {
        if (v.rfx) v.rfx.software = keep;
        v.quality.set({ level: level0, sharpen: sharp0 }, { keep: false });
        v.v.render();
      }
    });
    assert.equal(out.k, 0.8);
    assert.equal(out.canvas, true);
  });

  // Sahnedeki malzemelerin kullandığı programların metni (kitaplığın program önbelleğinden)
  const codes = () => ev(() => {
    const v = M3D.viewer.v;
    const progs = v.renderer._programs || [];
    const out = [];
    (function walk(o) {
      for (const mt of [].concat((o && o.material) || [])) {
        const p = mt && mt.program && progs.find((x) => x.program === mt.program);
        if (p) out.push(p.code.includes('molMat') ? 'malzeme' : 'kitaplik');
      }
      for (const c of (o && o.children) || []) walk(c);
    })(v.scene);
    return out;
  });

  it('malzeme: varsayılan parlak, küre ve bağ programları yamalı derlenir', async () => {
    const out = await ev(() => {
      const v = M3D.viewer;
      v.set({ rep: 'ballstick' });
      v.v.render();
      return { cur: M3D.Material.current, broken: M3D.Material.broken, q: v.quality.material(), opt: v.quality.opts.material, hooked: !!Object.getPrototypeOf(v.v.renderer).buildProgram.molviewMaterial };
    });
    assert.deepEqual(out, { cur: 'parlak', broken: false, q: 'parlak', opt: 'parlak', hooked: true });
    const c = await codes();
    assert.ok(c.includes('malzeme'), `sahnede malzemeli program yok: ${c.join(',')}`);
    assert.deepEqual(ctx.errors, [], 'gölgelendirici derleme hatası yok');
  });

  it('malzeme seçimi görüntüyü değiştirir, "Mat" kitaplığın programına döner', async () => {
    const { win } = ctx;
    await idle(win);
    const shiny = await viewerHash(win);
    await ev(() => { M3D.viewer.quality.set({ material: 'mat' }, { keep: false }); M3D.viewer.v.render(); });
    await idle(win);
    await win.waitForTimeout(300);
    const matte = await viewerHash(win);
    assert.notEqual(matte, shiny, 'malzeme değişimi görüntüyü değiştirmedi');
    const c = await codes();
    assert.ok(c.length > 0 && c.every((x) => x === 'kitaplik'), `mat kipte yamalı program kaldı: ${c.join(',')}`);
    await ev(() => { M3D.viewer.quality.set({ material: 'parlak' }, { keep: false }); M3D.viewer.v.render(); });
    await idle(win);
    assert.ok((await codes()).includes('malzeme'), 'parlak geri geldi');
    assert.deepEqual(ctx.errors, []);
  });

  it('ayarlarda malzeme seçimi saklanır', async () => {
    const { win } = ctx;
    await win.click('#open-settings');
    await settingsTab(win, 'isleme');
    await win.click('.rfx-item[data-rfx="kalite"]');
    await win.waitForSelector('#rfx-material');
    assert.deepEqual(await win.$$eval('#rfx-material option', (o) => o.map((x) => x.value)), ['mat', 'saten', 'parlak']);
    assert.equal(await win.locator('#rfx-material').inputValue(), 'parlak');
    await win.selectOption('#rfx-material', 'saten');
    const kept = await ev(() => ({ cur: M3D.Material.current, saved: JSON.parse(localStorage.getItem('molview.kalite') || 'null') }));
    assert.equal(kept.cur, 'saten');
    assert.equal(kept.saved.material, 'saten');
    await win.selectOption('#rfx-material', 'parlak');
    await win.click('#settings-cancel');
    await win.waitForFunction(() => !document.querySelector('#settings-dialog').open);
  });

  it('yüzey hesaplanırken kapatılırsa bekleme göstergesi kalkar', async () => {
    const { win } = ctx;
    await idle(win); // molekülün kendi yüklenme göstergesi kapanmış olmalı
    await ev(async () => {
      const v = M3D.viewer;
      v.set({ surface: 'MS' });
      v.set({ surface: 'none' }); // hesap sürerken kapatılır
      await new Promise((r) => setTimeout(r, 30));
      v.set({ surface: 'MS' });
      await new Promise((r) => setTimeout(r, 30)); // hesap başladıktan sonra kapatılır
      v.set({ surface: 'none' });
    });
    await win.waitForFunction(() => document.querySelector('#loading').hidden, null, { timeout: 15000 });
    await win.waitForTimeout(1500); // eski hesabın sonu göstergeyi yeniden açmaz, yüzey geri gelmez
    const s = await ev(() => ({ hidden: document.querySelector('#loading').hidden, id: M3D.viewer.surf.id, pending: M3D.viewer.surf.pending }));
    assert.deepEqual(s, { hidden: true, id: null, pending: null });
  });

  it('çok atomlu yapıda kalite kendini kısar', async () => {
    const out = await ev(() => {
      const v = M3D.viewer;
      const p = (atoms) => M3D.Quality.plan({ ...v.quality.opts, atoms, dpr: 1, software: false });
      return { small: p(24), big: p(40000) };
    });
    assert.ok(out.big.pixel <= out.small.pixel);
    assert.ok(out.big.surf.scale < out.small.surf.scale);
    assert.ok(out.big.cartoon <= out.small.cartoon);
  });
});
