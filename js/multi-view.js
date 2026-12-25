/*
 * Yapıları yan yana karşılaştırma: seçilen yapılar tek bir WebGL yüzeyinin bölmelerinde, birlikte dönen görünümlerle çizilir.
 * Bir bölmede tıklanan 1–4 atomun uzaklığı, açısı ya da dihedrali bütün bölmelerde yazılır.
 *
 * Yapı: { id, group, label, sub?, isMacro? (verilmezse atomlardan anlaşılır), entry?: { data, format }, atoms?: görüntüleyici atomları, load?: async () => { data, format } }
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const en = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const nf = (v, d) => (en() ? v.toFixed(d) : v.toFixed(d).replace('.', ','));
  const B = () => M3D.Build || (typeof require === 'function' ? require('./builder3d.js') : null);
  const A = () => M3D.Align || (typeof require === 'function' ? require('./align.js') : null);
  const MAX = 9;
  const PICK = '#f59e0b';
  const STYLES = { ballstick: 'Top ve çubuk', stick: 'Çubuk', line: 'Tel', spacefill: 'Boşluk dolduran' };

  /** n yapı için [satır, sütun]. */
  const gridOf = (n) => (n <= 3 ? [1, Math.max(1, n)] : n === 4 ? [2, 2] : n <= 6 ? [2, 3] : [3, 3]);
  const elem = (a) => { const s = String(a.elem || a.el || '').replace(/[^A-Za-z]/g, ''); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); };
  /** Aynı sırada aynı elementler: atomlar birebir eşlenir. */
  const sameOrder = (a, b) => a.length === b.length && a.every((x, i) => elem(x) === elem(b[i]));

  /** b'yi a'nın üstüne oturtan dönüşüm (birebir eşleme; en az üç ağır atom varsa yalnız onlar), ya da null. */
  function fitSame(a, b) {
    if (!sameOrder(a, b)) return null;
    const heavy = a.map((x, i) => (elem(x) === 'H' ? -1 : i)).filter((i) => i >= 0);
    const idx = heavy.length >= 3 ? heavy : a.map((_x, i) => i);
    if (idx.length < 3) return null;
    return { ...A().superpose(idx.map((i) => b[i]), idx.map((i) => a[i])), n: idx.length };
  }

  /** Seçilen atomların ölçüsü: { kind, text } ya da null (atom bu yapıda yok). */
  function measure(atoms, pick) {
    if (!pick.length || pick.some((i) => !atoms[i])) return null;
    const m = { atoms };
    const name = pick.map((i) => `${elem(atoms[i])}${i + 1}`).join('–');
    if (pick.length === 1) return { kind: 'atom', name, value: null, text: name };
    const [i, j, k, l] = pick;
    const [kind, value, text] = pick.length === 2 ? ['distance', B().distance(m, i, j)] : pick.length === 3 ? ['angle', B().angle(m, i, j, k)] : ['dihedral', B().dihedral(m, i, j, k, l)];
    return { kind, name, value, text: text || `${name} ${kind === 'distance' ? `${nf(value, 3)} Å` : `${nf(value, 1)}°`}` };
  }

  /* ---------- pencere ---------- */
  let active = null;

  /** Çizim yüzeyini bırakır; tarayıcı aynı anda sınırlı sayıda WebGL yüzeyi açabilir. */
  function release(grid) {
    if (!grid) return;
    const c = grid.cells[0].getCanvas();
    c.addEventListener('webglcontextlost', (e) => e.stopImmediatePropagation(), { capture: true });
    for (const v of grid.cells) { if (v.divwatcher) v.divwatcher.disconnect(); v.removeAllModels(); }
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    const ext = gl && gl.getExtension('WEBGL_lose_context');
    if (ext) ext.loseContext();
    c.remove();
  }

  /**
   * env: { mount, items, jobs?: async () => yapılar, addFile?: async () => yapı | null, fit?: async (a, b) => { R, t, rmsd }, save, toast, on?: açılışta seçili kimlikler }
   */
  function open(env) {
    const mount = env.mount || root.document.body;
    const doc = mount.ownerDocument;
    const h = (tag, attrs = {}, ...kids) => {
      const n = doc.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'text') n.textContent = v; else if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
      }
      n.append(...kids.flat().filter((x) => x != null));
      return n;
    };
    if (active) active.close();
    const items = (env.items || []).slice();
    const on = new Set((env.on || items.slice(0, 4).map((x) => x.id)).slice(0, MAX));
    const o = { sync: true, align: true, style: 'ballstick', h: true, nums: false };
    let grid = null; // { rows, cols, cells: [görüntüleyici] }
    let shown = []; // { it, v, model, atoms, rmsd }
    let pick = [];
    let seq = 0;
    let closed = false;

    const list = h('div', { class: 'mv-list' });
    const view = h('div', { class: 'mv-view' });
    const caps = h('div', { class: 'mv-caps', 'data-noi18n': true });
    const empty = h('p', { class: 'mv-empty muted', text: 'Karşılaştırmak için soldan en az iki yapı seçin.' });
    const host = h('div', { class: 'mv-host' }, view, caps, empty);
    const note = h('span', { class: 'muted mv-note', role: 'status' });

    /* Yapı listesi */
    function renderList() {
      const groups = [...new Set(items.map((x) => x.group))];
      list.replaceChildren(...groups.flatMap((g) => [h('h3', { text: g }), ...items.filter((x) => x.group === g).map((it) => {
        const box = h('input', { type: 'checkbox', checked: on.has(it.id), 'data-mv': it.id });
        box.addEventListener('change', () => {
          if (box.checked && on.size >= MAX) { box.checked = false; env.toast(`En çok ${MAX} yapı yan yana gösterilir.`, 'error'); return; }
          if (box.checked) on.add(it.id); else on.delete(it.id);
          rebuild();
        });
        return h('label', { class: 'mv-item' }, box, h('span', { 'data-noi18n': true }, h('b', { text: it.label }), it.sub ? h('small', { text: it.sub }) : null));
      })]));
    }

    const styleOf = (macro) => {
      if (macro) return { cartoon: { color: 'spectrum' } };
      const s = { ballstick: { stick: { radius: 0.13 }, sphere: { scale: 0.25 } }, stick: { stick: { radius: 0.17 } }, line: { line: { linewidth: 2 } }, spacefill: { sphere: {} } }[o.style];
      return Object.fromEntries(Object.entries(s).map(([k, x]) => [k, { ...x, colorfunc: colorOf }]));
    };
    const colorOf = (a) => (M3D.elementColorHex ? M3D.elementColorHex(elem(a)) : undefined);
    function paint(c) {
      const { v, it, atoms } = c;
      v.setStyle({}, {});
      if (it.isMacro) {
        v.setStyle({ hetflag: false }, styleOf(true));
        v.setStyle({ hetflag: true, not: { resn: ['HOH', 'WAT', 'DOD'] } }, styleOf(false));
      } else v.setStyle(o.h ? {} : { not: { elem: 'H' } }, styleOf(false));
      v.removeAllLabels();
      v.removeAllShapes();
      if (o.nums && atoms.length <= 200) atoms.forEach((a, i) => { if (o.h || elem(a) !== 'H') v.addLabel(`${elem(a)}${i + 1}`, { position: { x: a.x, y: a.y, z: a.z }, fontSize: 11, fontColor: '#ffffff', backgroundColor: '#1e293b', backgroundOpacity: 0.62, inFront: true, alignment: 'center' }, undefined, true); });
      for (const i of pick) if (atoms[i]) v.addSphere({ center: { x: atoms[i].x, y: atoms[i].y, z: atoms[i].z }, radius: o.style === 'spacefill' ? 1.9 : 0.5, color: PICK, opacity: 0.55 });
      v.render();
    }
    function captions() {
      const m = shown.map((c) => measure(c.atoms, pick));
      caps.style.gridTemplate = grid ? `repeat(${grid.rows}, 1fr) / repeat(${grid.cols}, 1fr)` : '';
      caps.replaceChildren(...shown.map((c, k) => h('div', { class: 'mv-cap' }, h('div', {}, h('b', { text: c.it.label }), c.it.sub ? h('small', { text: c.it.sub }) : null,
        c.rmsd != null ? h('small', { class: 'mono', text: `RMSD ${nf(c.rmsd, 3)} Å` }) : null,
        m[k] ? h('small', { class: 'mono mv-meas', text: m[k].text }) : null))));
    }
    function pickAtom(i) {
      const k = pick.indexOf(i);
      if (k >= 0) pick.splice(k, 1); else { pick.push(i); if (pick.length > 4) pick.shift(); }
      shown.forEach(paint);
      captions();
    }

    async function prepare(it) {
      if (!it.entry) it.entry = await it.load();
    }
    /** Bütün bölmeler aynı yakınlıkta: boylar karşılaştırılabilir. */
    function frame(q) {
      for (const c of shown) c.v.zoomTo();
      const views = shown.map((c) => c.v.getView());
      const z = Math.min(...views.map((w) => w[3]));
      const fit = Math.min(1, (view.clientWidth / grid.cols) / Math.max(1, view.clientHeight / grid.rows)); // dar bölmede kısıt genişliktir
      shown.forEach((c, k) => { c.v.setView([views[k][0], views[k][1], views[k][2], z, ...(q || views[0].slice(4))]); c.v.zoom(fit); c.v.render(); });
    }
    async function rebuild(keep = true, view0 = null) {
      const my = ++seq;
      const want = items.filter((x) => on.has(x.id));
      const ready = [];
      for (const it of want) {
        try { await prepare(it); ready.push(it); } catch (e) { on.delete(it.id); renderList(); env.toast(String((e && e.message) || e), 'error'); }
      }
      if (my !== seq || closed) return;
      const q = view0 || (keep && shown.length ? shown[0].v.getView().slice(4) : null);
      empty.hidden = ready.length > 1;
      const [rows, cols] = gridOf(ready.length);
      if (!grid || grid.rows !== rows || grid.cols !== cols) {
        release(grid);
        const r = root.$3Dmol.createViewerGrid(view, { rows, cols, control_all: o.sync }, { backgroundColor: '#ffffff', antialias: true });
        grid = { rows, cols, cells: r.flat() };
      }
      shown = [];
      const unread = [];
      grid.cells.forEach((v, k) => {
        v.removeAllModels(); v.removeAllLabels(); v.removeAllShapes();
        const it = ready[k];
        if (!it) { v.render(); return; }
        const model = v.addModel(it.entry.data, it.entry.format, { keepH: true });
        const atoms = model.selectedAtoms({});
        if (!atoms.length) { unread.push(it); return; }
        if (it.isMacro == null) it.isMacro = M3D.MolViewer.analyze(atoms).isMacro;
        // Ana sahnedeki yapı düzenlenmiş olabilir: oradaki konumlar geçerlidir
        if (it.atoms && it.atoms.length === atoms.length) atoms.forEach((a, i) => { a.x = it.atoms[i].x; a.y = it.atoms[i].y; a.z = it.atoms[i].z; });
        v.setClickable({}, true, (a) => pickAtom(a.index));
        shown.push({ it, v, model, atoms, rmsd: null });
      });
      if (unread.length) { // yapı içermeyen dosya listeden çıkar, ötekiler yerinde kalır
        for (const it of unread) { on.delete(it.id); items.splice(items.indexOf(it), 1); }
        renderList();
        env.toast('Dosyada okunabilir atom bulunamadı.', 'error');
        return rebuild(keep, q);
      }
      let missed = 0;
      if (o.align) {
        for (const c of shown.slice(1)) {
          let fit = null;
          try { fit = fitSame(shown[0].atoms, c.atoms) || (env.fit ? await env.fit({ ...shown[0].it, atoms: shown[0].atoms }, { ...c.it, atoms: c.atoms }) : null); } catch { fit = null; }
          if (my !== seq || closed) return;
          if (fit) { A().applyTransform(c.atoms, fit); c.rmsd = fit.rmsd; } else missed += 1;
        }
      }
      note.textContent = missed ? `${missed} yapı ilk yapıyla eşlenemedi; kendi yönünde gösteriliyor.` : '';
      pick = pick.filter((i) => shown[0] && shown[0].atoms[i]);
      shown.forEach(paint);
      captions();
      frame(q);
    }

    /** Bölmeler ve adları tek görüntüde. */
    function snapshot() {
      const c = grid.cells[0].getCanvas();
      const out = doc.createElement('canvas');
      out.width = c.width;
      out.height = c.height;
      const g = out.getContext('2d');
      const k = c.width / c.clientWidth;
      g.drawImage(c, 0, 0);
      g.strokeStyle = '#d8e0ea';
      g.lineWidth = k;
      for (let i = 1; i < grid.cols; i++) { g.beginPath(); g.moveTo((c.width * i) / grid.cols, 0); g.lineTo((c.width * i) / grid.cols, c.height); g.stroke(); }
      for (let i = 1; i < grid.rows; i++) { g.beginPath(); g.moveTo(0, (c.height * i) / grid.rows); g.lineTo(c.width, (c.height * i) / grid.rows); g.stroke(); }
      const wide = c.width / grid.cols - 20 * k;
      [...caps.children].forEach((cap, n) => {
        const x = ((n % grid.cols) * c.width) / grid.cols + 10 * k;
        let y = (Math.floor(n / grid.cols) * c.height) / grid.rows + 20 * k;
        for (const line of cap.firstChild.children) {
          const big = line.tagName === 'B';
          g.font = `${big ? 600 : 400} ${(big ? 13 : 12) * k}px "IBM Plex Sans", Arial, sans-serif`;
          g.fillStyle = big ? '#16202f' : '#4b5768';
          g.fillText(line.textContent, x, y, wide);
          y += 16 * k;
        }
      });
      return out.toDataURL('image/png');
    }

    const check = (key, label, after) => { const b = h('input', { type: 'checkbox', checked: o[key], 'data-mv-opt': key }); b.addEventListener('change', () => { o[key] = b.checked; after(); }); return h('label', { class: 'check' }, b, h('span', { text: label })); };
    const styleSel = h('select', { 'aria-label': 'Gösterim' }, Object.entries(STYLES).map(([k, t]) => h('option', { value: k, text: t })));
    styleSel.addEventListener('change', () => { o.style = styleSel.value; shown.forEach(paint); });
    const close = () => { if (dlg.open) dlg.close(); };
    const dlg = h('dialog', { class: 'export-dialog mv-dialog', 'aria-labelledby': 'mv-title' },
      h('h2', { id: 'mv-title', text: 'Yapıları yan yana karşılaştır' }),
      h('div', { class: 'mv-top' }, check('sync', 'Birlikte döndür', () => { for (const v of grid ? grid.cells : []) v.control_all = o.sync; if (o.sync && shown.length) frame(shown[0].v.getView().slice(4)); }),
        check('align', 'Aynı yöne getir', () => rebuild()), check('h', 'Hidrojenler', () => shown.forEach(paint)), check('nums', 'Atom numaraları', () => shown.forEach(paint)), styleSel,
        h('button', { type: 'button', class: 'btn ghost small', text: 'Görünümü sıfırla', onclick: () => { pick = []; rebuild(false); } })),
      h('div', { class: 'mv-body' }, h('div', { class: 'mv-side' }, list, env.addFile ? h('button', { type: 'button', class: 'btn ghost small', text: 'Dosyadan ekle…', onclick: async () => {
        try {
          const it = await env.addFile();
          if (!it || closed) return;
          items.push(it);
          if (on.size < MAX) on.add(it.id);
          renderList();
          rebuild();
        } catch (e) { env.toast(String((e && e.message) || e), 'error'); }
      } }) : null), host),
      h('div', { class: 'shot-actions' }, note,
        h('button', { type: 'button', class: 'btn ghost small', text: 'PNG', title: 'Bölmeleri tek görüntü olarak kaydet', onclick: () => { if (shown.length) env.save(snapshot(), 'yan-yana.png', 'dataurl'); } }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'Kapat', onclick: close })));
    dlg.addEventListener('close', () => { closed = true; release(grid); grid = null; shown = []; dlg.remove(); if (active === api) active = null; });
    mount.append(dlg);
    renderList();
    dlg.showModal();
    const api = { dlg, close, rebuild, state: () => ({ grid: grid ? [grid.rows, grid.cols] : null, shown: shown.map((c) => ({ id: c.it.id, natoms: c.atoms.length, rmsd: c.rmsd, view: c.v.getView() })), pick: pick.slice() }), pick: pickAtom, cells: () => shown.map((c) => c.v) };
    active = api;
    api.ready = rebuild(false);
    if (env.jobs) {
      Promise.resolve(env.jobs()).then((extra) => {
        if (closed || !extra || !extra.length) return;
        items.push(...extra);
        // Sahnede tek yapı varsa liste boş görünmesin diye seçim kullanıcıya bırakılır
        renderList();
      }).catch(() => {});
    }
    return api;
  }

  M3D.MultiView = { gridOf, sameOrder, fitSame, measure, open, get active() { return active; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.MultiView;
})(typeof window !== 'undefined' ? window : globalThis);
