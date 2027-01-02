/*
 * Araç şeridinin görüntüleme menüleri (js/workbench.js açar), kayıtlı görünümler ve döndürme/tur videosu penceresi.
 *
 *   M3D.ViewMenus.create({ viewer, update, run, current, selection, ensure3d, touch, toast, save, label })
 *     → { menu(tür, kutu, {h, item, close}), movie(), zoomToSelection(), saveView() }
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const doc = root.document;

  const REPS = [['ballstick', 'Top-çubuk'], ['stick', 'Çubuk'], ['line', 'Tel'], ['spacefill', 'Van der Waals'], ['cartoon', 'Kurdele', 1], ['cartoon-sc', 'Kurdele + yan zincir', 1], ['trace', 'Omurga izi', 1]];
  const COLORS = [['element', 'Element (CPK)'], ['ss', 'İkincil yapı', 1], ['chain', 'Zincir', 1], ['residue', 'Amino asit türü', 1], ['polarity', 'Polarite', 1], ['hydro', 'Hidrofobiklik', 1], ['bfactor', 'B-faktörü', 1], ['spectrum', 'Gökkuşağı (sıra)'], ['uniform', 'Tek renk']];
  const LABELS = [['none', 'Yok'], ['element', 'Element sembolü'], ['number', 'Atom numarası / adı'], ['residue', 'Kalıntı adı', 1]];
  const SURF = [['none', 'Yok'], ['VDW', 'Van der Waals'], ['SAS', 'Çözücü erişilebilir (SAS)'], ['MS', 'Moleküler / Connolly (SES)'], ['GLASS', 'Cam (zincir başına yumuşak zarf)']];
  const GROUNDS = [['celik', 'Çelik mavisi'], ['mavi', 'Mavi geçiş'], ['sahne', 'Sahne (koyu, yuvarlak geçiş)'], ['#ffffff', 'Beyaz'], ['#f1f4f8', 'Açık gri'], ['#3a4150', 'Koyu gri'], ['#0b0f17', 'Gece mavisi'], ['#000000', 'Siyah']];
  const FX = [['none', 'Sade'], ['soft', 'Yumuşak gölge'], ['outline', 'Ana çizgi'], ['both', 'Gölge ve ana çizgi']];
  const STEREO = [['none', 'Kapalı'], ['side', 'Yan yana (paralel bakış)'], ['cross', 'Yan yana (çapraz bakış)'], ['anaglyph', 'Kırmızı–camgöbeği gözlük']];

  /** "Yayın sahnesi" hazır ayarı (saf): makromolekülde zincir renkleri ve ligandlar da açılır. */
  function sceneLook(macro, s = {}, { glass = false } = {}) {
    const p = { bg: 'sahne', fx: 'both', fog: 0, pub: true };
    if (glass) { p.surface = 'GLASS'; p.surfaceOpacity = 0.5; }
    if (macro) { p.color = 'chain'; p.ligands = true; if (!['cartoon', 'cartoon-sc'].includes(s.rep)) p.rep = 'cartoon'; }
    return p;
  }

  function create(o) {
    const { viewer } = o;
    const st = () => viewer.state;
    const macro = () => { const c = o.current(); return !!(c && c.info.isMacro); };
    let H = null; // açık menünün yardımcıları

    const head = (t) => H.h('p', { class: 'ts-pop-h', text: t });
    /** Tek seçimli liste: değer değişince menü açık kalır, imler yenilenir. */
    function radios(list, key, box) {
      const L = H.h('div', { role: 'radiogroup' });
      for (const [v, t, poly] of list) {
        if (poly && !macro()) continue;
        L.append(H.item(t, () => { o.update({ [key]: v }); mark(); }, { checked: st()[key] === v, radio: true, keep: true, attrs: { 'data-v': v } }));
      }
      const mark = () => { for (const b of L.children) b.setAttribute('aria-checked', String(b.dataset.v === String(st()[key]))); };
      box.append(L);
      return L;
    }
    function toggle(label, key, box, title) {
      const b = H.item(label, () => { o.update({ [key]: !st()[key] }); b.setAttribute('aria-checked', String(!!st()[key])); }, { checked: !!st()[key], keep: true, title });
      box.append(b);
    }
    const need = () => { if (o.current()) return true; o.toast(T('Önce bir molekül açın.'), 'error'); return false; };

    /* ---------- yakınlaşma ---------- */
    function zoomToSelection() {
      if (!need()) return;
      const sel = o.selection();
      if (!sel.length) { o.toast(T('Önce atom seçin (şeritteki dikdörtgenle seç ya da atoma tıklayın).'), 'info'); return; }
      o.ensure3d();
      viewer.zoomToAtoms(sel);
    }
    async function area() {
      if (!need()) return;
      o.ensure3d();
      o.toast(T('Yakınlaşılacak alanı sürükleyerek çizin. Vazgeçmek için Esc.'), 'info');
      await viewer.fx.pickArea();
    }
    const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
    function look(axis, sign) {
      if (!need()) return;
      o.ensure3d();
      const d = AXES[axis].map((x) => x * sign);
      const w = viewer.v.getView();
      const c = { x: -w[0], y: -w[1], z: -w[2] };
      const up = axis === 'y' ? [0, 0, 1] : [0, 1, 0];
      viewer.lookAlong({ x: c.x + d[0], y: c.y + d[1], z: c.z + d[2] }, { x: c.x - d[0], y: c.y - d[1], z: c.z - d[2] }, up);
    }

    /* ---------- kayıtlı görünümler ---------- */
    const KEEP = ['rep', 'color', 'uniformColor', 'showH', 'labels', 'surface', 'surfaceOpacity', 'fog', 'clip', 'fx', 'ortho'];
    let seq = 0;
    async function thumb() {
      try { return shrink(viewer.capture({ copy: true }).canvas, 96, 64); } catch { return ''; }
    }
    function shrink(canvas, W, h) {
      try {
        const c = doc.createElement('canvas');
        c.width = W * 2; c.height = h * 2;
        const f = Math.max(c.width / canvas.width, c.height / canvas.height);
        c.getContext('2d').drawImage(canvas, (c.width - canvas.width * f) / 2, (c.height - canvas.height * f) / 2, canvas.width * f, canvas.height * f);
        return c.toDataURL('image/jpeg', 0.8);
      } catch { return ''; }
    }
    async function saveView(into = null) {
      if (!need()) return null;
      const state = {};
      for (const k of KEEP) state[k] = st()[k];
      const rec = { id: into ? into.id : `v${Date.now().toString(36)}${seq++}`, name: into ? into.name : `${T('Görünüm')} ${viewer.views.length + 1}`, view: viewer.v.getView().slice(0, 8), state, thumb: await thumb() };
      if (into) Object.assign(into, rec); else viewer.views.push(rec);
      o.touch('Görünümü sakla');
      return rec;
    }
    function goView(r) {
      o.ensure3d();
      const patch = {};
      for (const k of KEEP) if (k in r.state && r.state[k] !== st()[k]) patch[k] = r.state[k];
      if (Object.keys(patch).length) o.update(patch);
      return viewer.fx.go(r.view, 700);
    }
    function fillViews(box) {
      const { h } = H;
      box.textContent = '';
      box.append(h('div', { class: 'vw-top' },
        h('button', { type: 'button', class: 'btn primary small', id: 'vw-save', text: 'Bu görünümü sakla', disabled: !o.current(), onclick: async () => { await saveView(); fillViews(box); const n = box.querySelector('.vw-row:last-child input'); if (n) n.select(); } }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'Videoya kaydet…', disabled: viewer.views.length < 2, title: 'Görünümleri sırayla gezen video', onclick: () => { H.close(); movie('tour'); } })));
      if (!viewer.views.length) { box.append(h('p', { class: 'pa-note', text: 'Bakış açısını, yakınlığı ve gösterimi saklar; sonra tek tıkla dönersiniz. Projeyle birlikte kaydedilir.' })); return; }
      const list = h('div', { class: 'vw-list' });
      viewer.views.forEach((r, i) => {
        const name = h('input', { type: 'text', class: 'text-input', value: r.name, maxlength: '80', 'aria-label': 'Görünümün adı', onchange: (e) => { r.name = e.target.value.trim() || `${T('Görünüm')} ${i + 1}`; e.target.value = r.name; o.touch('Görünümü adlandır'); } });
        name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); name.blur(); } });
        const pic = h('button', { type: 'button', class: 'vw-pic', title: 'Bu görünüme git', 'aria-label': `${T('Bu görünüme git')}: ${r.name}`, 'data-noi18n': true, onclick: () => goView(r) });
        if (r.thumb) { const im = new root.Image(); im.src = r.thumb; im.alt = ''; pic.append(im); }
        list.append(h('div', { class: 'vw-row' }, pic, name,
          h('button', { type: 'button', class: 'icon-btn small', title: 'Şu anki görünümle değiştir', 'aria-label': 'Şu anki görünümle değiştir', text: '↻', onclick: async () => { await saveView(r); fillViews(box); } }),
          h('button', { type: 'button', class: 'icon-btn small', title: 'Sil', 'aria-label': 'Sil', text: '✕', onclick: () => { viewer.views.splice(i, 1); o.touch('Görünümü sil'); fillViews(box); } })));
      });
      box.append(list);
    }

    /* ---------- video ---------- */
    const FRAME_MAX = 1200;
    function plan(form) {
      const fps = Number(form.fps.value);
      const sec = Math.min(60, Math.max(1, Number(form.sec.value) || 6));
      const base = viewer.v.getView();
      const views = viewer.views.map((r) => r.view);
      if (form.kind.value === 'tour' && views.length > 1) {
        const loop = form.loop.checked;
        const steps = loop ? views.length : views.length - 1;
        const per = Math.max(2, Math.round((sec * fps) / steps));
        const hold = Math.max(1, Math.round(per * 0.25));
        return { fps, list: M3D.ViewFx.tour(views, { move: Math.max(1, per - hold), hold, loop }).slice(0, FRAME_MAX) };
      }
      return { fps, list: M3D.ViewFx.turntable(base, form.kind.value === 'turnx' ? 'x' : 'y', Math.min(FRAME_MAX, Math.round(sec * fps))) };
    }
    let dlg = null;
    function movie(kind) {
      if (!need()) return;
      o.ensure3d();
      if (dlg) dlg.remove();
      const types = (M3D.GIF.videoTypes ? M3D.GIF.videoTypes() : []).map((t) => [t, `${t.toUpperCase()} video`]);
      const opt = (list, sel) => list.map(([v, t]) => `<option value="${v}"${v === sel ? ' selected' : ''}>${t}</option>`).join('');
      const tour = viewer.views.length > 1;
      dlg = doc.createElement('dialog');
      dlg.id = 'movie-dialog';
      dlg.className = 'mini-dialog';
      dlg.setAttribute('aria-labelledby', 'movie-title');
      dlg.innerHTML = `<form method="dialog"><div class="mini-head"><h2 id="movie-title">Video ya da GIF kaydet</h2><button type="button" class="icon-btn small" data-x aria-label="Kapat">✕</button></div>
        <div class="mini-grid">
          <label class="pa-field">Hareket<select name="kind">${opt([['turn', 'Dikey eksende tam dönüş'], ['turnx', 'Yatay eksende tam dönüş'], ...(tour ? [['tour', 'Kayıtlı görünümler arasında gezinti']] : [])], tour && kind === 'tour' ? 'tour' : 'turn')}</select></label>
          <label class="pa-field">Süre (saniye)<input name="sec" type="number" min="1" max="60" step="1" value="6"></label>
          <label class="pa-field">Biçim<select name="format">${opt([...types, ['gif', 'GIF (rapora eklenebilir)']])}</select></label>
          <label class="pa-field">Kare hızı<select name="fps">${opt([['12', '12 kare/s'], ['25', '25 kare/s'], ['30', '30 kare/s']], types.length ? '25' : '12')}</select></label>
          <label class="pa-field">Genişlik (piksel)<select name="width">${opt([['480', '480'], ['640', '640'], ['960', '960'], ['1280', '1280'], ['1920', '1920']], types.length ? '960' : '480')}</select></label>
          <label class="check" data-loop><input type="checkbox" name="loop" checked> Başa dönerek bitir</label>
        </div>
        <p class="pa-note" data-info></p>
        <progress max="1" value="0" hidden></progress>
        <div class="mini-foot"><button type="button" class="btn ghost" data-play>Önizle</button><button type="button" class="btn primary" data-go>Kaydet</button></div></form>`;
      doc.body.append(dlg);
      const form = dlg.querySelector('form');
      const f = form.elements;
      const info = dlg.querySelector('[data-info]');
      const bar = dlg.querySelector('progress');
      let busy = false;
      let stop = false;
      const paint = () => {
        dlg.querySelector('[data-loop]').hidden = f.kind.value !== 'tour';
        const p = plan(f);
        const gif = f.format.value === 'gif';
        info.textContent = `${p.list.length} ${T('kare')} · ${(p.list.length / p.fps).toLocaleString(M3D.I18N && M3D.I18N.lang === 'en' ? 'en' : 'tr', { maximumFractionDigits: 1 })} s${gif && (p.list.length > 150 || Number(f.width.value) > 960) ? ` · ${T('GIF büyük olur; daha kısa süre ya da dar görüntü önerilir')}` : ''}`;
      };
      form.addEventListener('input', paint);
      f.format.addEventListener('change', () => { if (f.format.value === 'gif') { f.fps.value = '12'; f.width.value = '480'; } else { f.fps.value = '25'; f.width.value = '960'; } paint(); });
      paint();
      const lock = (on) => { busy = on; for (const e of form.elements) if (!e.matches('[data-x], [data-play]')) e.disabled = on; bar.hidden = !on; dlg.querySelector('[data-play]').textContent = T(on ? 'Durdur' : 'Önizle'); };
      const shot = (view, W) => {
        viewer.v.setView(view);
        const src = viewer.v.getCanvas();
        const k = Math.max(1, W / src.width);
        const { canvas } = viewer.capture({ copy: true, scale: k });
        const c = doc.createElement('canvas');
        c.width = W - (W % 2);
        const hh = Math.round((canvas.height * c.width) / canvas.width);
        c.height = hh - (hh % 2);
        const g = c.getContext('2d', { willReadFrequently: true });
        g.imageSmoothingQuality = 'high';
        g.drawImage(canvas, 0, 0, c.width, c.height);
        return c;
      };
      const pause = () => new Promise((r) => setTimeout(r, 0));
      async function play() {
        const p = plan(f);
        lock(true);
        const t0 = root.performance.now();
        await new Promise((done) => {
          const tick = () => {
            const i = Math.floor(((root.performance.now() - t0) / 1000) * p.fps);
            if (stop || i >= p.list.length || !dlg.open) { done(); return; }
            viewer.v.setView(p.list[i]);
            bar.value = i / p.list.length;
            root.requestAnimationFrame(tick);
          };
          tick();
        });
      }
      async function record() {
        const p = plan(f);
        const W = Number(f.width.value);
        const type = f.format.value;
        const name = `${o.label()}-${f.kind.value === 'tour' ? T('tur') : T('dönüş')}`;
        lock(true);
        if (type === 'gif') {
          const shots = [];
          for (let i = 0; i < p.list.length && !stop; i++) {
            const c = shot(p.list[i], W);
            shots.push({ width: c.width, height: c.height, delay: 1000 / p.fps, data: c.getContext('2d').getImageData(0, 0, c.width, c.height).data });
            bar.value = (0.8 * (i + 1)) / p.list.length;
            if (i % 4 === 0) await pause();
          }
          if (stop) return null;
          await pause();
          return { name: `${name}.gif`, ext: 'gif', filter: 'GIF animasyonu', bytes: M3D.GIF.encode(shots, { loop: 0, maxColors: 256, background: [255, 255, 255] }) };
        }
        const c = doc.createElement('canvas');
        const first = shot(p.list[0], W);
        c.width = first.width;
        c.height = first.height;
        const g = c.getContext('2d');
        const blob = await M3D.GIF.recordVideo(c, {
          type, fps: p.fps, frames: p.list.length, bitrate: Math.max(4e6, c.width * c.height * 6),
          draw: (i) => { if (stop || !dlg.open) throw new Error('durduruldu'); g.drawImage(shot(p.list[i], W), 0, 0); bar.value = (i + 1) / p.list.length; },
        });
        return { name: `${name}.${type}`, ext: type, filter: `${type.toUpperCase()} video`, bytes: new Uint8Array(await blob.arrayBuffer()) };
      }
      async function guard(fn) {
        const back = viewer.v.getView();
        const spin = st().spin;
        if (spin) o.update({ spin: false });
        stop = false;
        let out = null;
        try { out = await fn(); } catch (e) { if (!stop && dlg.open) o.toast(`${T('Kayıt yapılamadı')}: ${e.message}`, 'error'); }
        viewer.v.setView(back);
        viewer.v.render();
        if (spin) o.update({ spin: true });
        lock(false);
        bar.value = 0;
        if (out) { dlg.close(); await o.save(out); }
      }
      dlg.querySelector('[data-play]').addEventListener('click', () => { if (busy) stop = true; else guard(play); });
      dlg.querySelector('[data-go]').addEventListener('click', () => { if (!busy) guard(record); });
      dlg.querySelector('[data-x]').addEventListener('click', () => dlg.close());
      dlg.addEventListener('close', () => { stop = true; });
      dlg.showModal();
    }

    /* ---------- menüler ---------- */
    const MENUS = {
      style(box) { head2(box, 'Gösterim'); radios(REPS, 'rep', box); sep(box); toggle('Hidrojenleri göster', 'showH', box); toggle('Koordinat eksenleri', 'axes', box); },
      color(box) {
        const cols = H.h('div', { class: 'ts-cols' }, H.h('div'), H.h('div'));
        head2(cols.children[0], 'Renklendirme'); radios(COLORS, 'color', cols.children[0]);
        head2(cols.children[1], 'Arka plan'); radios(GROUNDS, 'bg', cols.children[1]);
        box.append(cols);
      },
      label(box) { head2(box, 'Atom etiketleri'); radios(LABELS, 'labels', box); },
      surface(box) {
        head2(box, 'Moleküler yüzey');
        radios(SURF, 'surface', box);
        const r = H.h('input', { type: 'range', min: '10', max: '100', step: '5', value: String(Math.round(st().surfaceOpacity * 100)), 'aria-label': 'Yüzeyin opaklığı', onchange: (e) => o.update({ surfaceOpacity: Number(e.target.value) / 100 }) });
        box.append(H.h('label', { class: 'ts-range' }, H.h('span', { text: 'Opaklık' }), r));
      },
      mode(box) {
        const cols = H.h('div', { class: 'ts-cols' }, H.h('div'), H.h('div'));
        const [a, b] = cols.children;
        head2(a, 'Görünüm kipi');
        radios(FX, 'fx', a);
        a.append(H.item('Yayın görünümü', () => { o.update({ fx: 'both', ortho: true, bg: '#ffffff', fog: 0 }); }, { title: 'Beyaz zemin, ana çizgi, yumuşak gölge ve ortografik izdüşüm birlikte' }));
        a.append(H.item('Yayın sahnesi (koyu)', () => { o.update(sceneLook(macro(), st())); }, { title: 'Koyu yuvarlak geçişli zemin, ana çizgi, yumuşak gölge, zincir renkleri, kalın kurdele ve beyaz karbonlu ligand birlikte' }));
        a.append(H.item('Yayın sahnesi ve cam yüzey', () => { o.update(sceneLook(macro(), st(), { glass: true })); }, { title: 'Koyu yayın sahnesine ek olarak her zincirin saydam, yumuşak cam yüzeyi' }));
        sep(a);
        toggle('Yayın biçemi', 'pub', a, 'Kalın kurdele ve beyaz karbonlu, ince top-çubuk ligand');
        head2(b, 'İzdüşüm');
        toggle('Ortografik (perspektifsiz)', 'ortho', b, 'Uzaktaki atomlar küçülmez; uzunluklar karşılaştırılabilir');
        head2(b, 'Stereo');
        radios(STEREO, 'stereo', b);
        box.append(cols);
      },
      zoom(box) {
        const lig = o.current() && o.current().info.isMacro && o.current().info.ligands[0];
        box.append(H.item('Alana yakınlaş (sürükleyerek çiz)', area), H.item('Seçime yakınlaş', zoomToSelection));
        if (lig) box.append(H.item('Liganda yakınlaş', () => { o.ensure3d(); viewer.focusLigand(lig.name || lig); }));
        box.append(H.item('Bütün yapıyı sığdır', () => o.run('reset'), { key: 'R' }));
        box.append(H.h('p', { class: 'pa-note', text: 'Atoma çift tıklamak o atoma, boşluğa çift tıklamak bütün yapıya yakınlaşır.' }));
      },
      look(box) {
        head2(box, 'Eksen boyunca bak');
        const g = H.h('div', { class: 'look-grid', 'data-noi18n': true });
        for (const a of ['x', 'y', 'z']) for (const s of [1, -1]) g.append(H.h('button', { type: 'button', class: 'btn ghost small', text: `${s > 0 ? '+' : '−'}${a.toUpperCase()}`, 'aria-label': `${s > 0 ? '+' : '−'}${a.toUpperCase()}`, onclick: () => look(a, s) }));
        box.append(g);
        for (const [t, ax, d] of [['90° sağa çevir', 'y', 90], ['90° yukarı çevir', 'x', -90], ['90° yatır', 'z', 90]]) box.append(H.item(t, () => { if (need()) viewer.fx.go(M3D.ViewFx.turnView(viewer.v.getView(), ax, d), 350); }, { keep: true }));
      },
      views: fillViews,
    };
    const head2 = (box, t) => box.append(head(t));
    const sep = (box) => box.append(H.h('hr'));

    // Çift tıklama: atoma yakınlaş; boşlukta bütün yapıyı sığdır. Kurucu aracı ya da ölçüm sürerken çalışmaz.
    viewer.el.addEventListener('dblclick', (e) => {
      if (!o.current() || !o.idleTool()) return;
      const i = viewer.fx.nearest(e.pageX, e.pageY);
      if (i >= 0) viewer.zoomToAtoms([i]); else viewer.reset();
    });

    return {
      menu(kind, box, helpers) {
        H = helpers;
        const titles = { style: 'Gösterim', color: 'Renklendirme', label: 'Etiketler', surface: 'Moleküler yüzey', mode: 'Görünüm kipi', zoom: 'Yakınlaş', look: 'Eksen boyunca bak', views: 'Kayıtlı görünümler' };
        box.setAttribute('aria-label', T(titles[kind] || kind));
        if (MENUS[kind]) MENUS[kind](box);
      },
      movie, area, zoomToSelection, saveView, goView, thumbNow: (W = 60, h = 40) => shrink(viewer.capture({ copy: true }).canvas, W, h),
    };
  }

  M3D.ViewMenus = { create, sceneLook };
})(typeof window !== 'undefined' ? window : globalThis);
