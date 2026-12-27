/*
 * Varlıklar paneli: yapı taşları (halkalar, gruplar, aminler, şekerler, lipitler …) ve hazır kütüphanenin klasörleri.
 * Geri, ileri ve ev düğmeleri klasörler arasında gezer; arama bütün klasörlerde birden arar. Çift tıklama ya da sahneye
 * sürükleme ekler: parça seçili ya da üzerine bırakılan hidrojene bağlanır, boşluğa bırakılırsa ayrı molekül olur.
 *
 *   M3D.Assets.init({ viewer, bu, libName, load, overlay, toast })
 *   M3D.Assets.go(yol)          [] ev | ['f', grup] | ['l', kategori] | ['l', kategori, grup]
 *   M3D.Assets.add(varlık, { at, hydrogen })
 *   M3D.Assets.find(metin)      eşleşen varlıklar
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const doc = root.document;
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const KEY = 'molview.varliklar';
  const SIZES = [50, 64, 84, 112];
  const DRAG = 'application/x-molview-asset';
  let opts = { size: 1, list: false, recent: [], path: [] };
  try {
    const o = JSON.parse(root.localStorage.getItem(KEY) || 'null');
    if (o && typeof o === 'object') opts = { size: SIZES[o.size] ? o.size : 1, list: !!o.list, recent: Array.isArray(o.recent) ? o.recent.filter((x) => typeof x === 'string').slice(0, 24) : [], path: Array.isArray(o.path) ? o.path.slice(0, 3) : [] };
  } catch { /* bozuk kayıt */ }
  const keep = () => { try { root.localStorage.setItem(KEY, JSON.stringify({ ...opts, path: back[at] || [] })); } catch { /* depolama kapalı */ } };

  let env = null;
  let body = null;
  let back = [[]];
  let at = 0;
  let q = '';
  let picked = null;
  let seen = null; // görünene kadar çizilmeyen küçük resimler
  const thumbs = new Map();

  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = {
    back: '<path d="M19 12H6M11 6.500 5.500 12l5.500 5.500"/>', fwd: '<path d="M5 12h13M13 6.500l5.500 5.500-5.500 5.500"/>', home: '<path d="M4.500 11 12 4.500 19.500 11M7 9.500V19.500h10V9.500M10.500 19.500v-5h3v5"/>',
    folder: '<path d="M3.500 6.500h6l2 2.500h9v10h-17z"/>', prot: '<path d="M4 16c3-7 5 3 8-3s4-7 8-3" /><path d="M4 20c3-7 5 3 8-3s4-7 8-3"/>', mol: '<path d="m8 7 6-2 4 5-3 6-7-1-2-5zM15 16l2 4M6 10l-3 1"/>',
    table: '<path d="M3.500 5v14h17V5M3.500 9.500h17M3.500 14h17M8 9.500V19M12.500 9.500V19M16.500 9.500V19M8 5v4.500"/>', ring: '<path d="m12 4 7 4v8l-7 4-7-4V8z"/><circle cx="12" cy="12" r="3.500"/>', grp: '<circle cx="6" cy="12" r="2.500"/><circle cx="17" cy="6.500" r="2.500"/><circle cx="17" cy="17.500" r="2.500"/><path d="m8.200 11 6.600-3.500M8.200 13l6.600 3.500"/>', res: '<circle cx="12" cy="12" r="8"/><path d="M10 16V8h2.500a2.200 2.200 0 0 1 0 4.400H10M12.500 12.400 15 16"/>',
    minus: '<path d="M6 12h12"/>', plus: '<path d="M6 12h12M12 6v12"/>', grid: '<rect x="4.500" y="4.500" width="6" height="6"/><rect x="13.500" y="4.500" width="6" height="6"/><rect x="4.500" y="13.500" width="6" height="6"/><rect x="13.500" y="13.500" width="6" height="6"/>', list: '<path d="M9 6.500h11M9 12h11M9 17.500h11"/><circle cx="5" cy="6.500" r="1"/><circle cx="5" cy="12" r="1"/><circle cx="5" cy="17.500" r="1"/>', add: '<path d="M7 4.500h10v15H7zM12 9v6M9 12h6"/>',
  };

  /* ---------- varlıklar ve klasörler ---------- */
  const fragGroups = () => {
    const own = env.bu.fragments().find((g) => g.id === 'user');
    return [...(M3D.FRAGMENTS || []), { id: 'user', name: 'Benim parçalarım', en: 'My fragments', items: own ? own.items : [] }];
  };
  const ORDER = ['ring', 'func', 'amine', 'amino', 'nucleo', 'sugar', 'lipid', 'ligand', 'prot', 'link', 'solv', 'user'];
  const fragAsset = (g, f) => ({ id: `f:${g.id}:${f.id}`, type: 'frag', group: g.id, name: env.bu.fragName(f), f });
  const libAsset = (it) => ({ id: `q:${it[1]}`, type: /^pdb:/i.test(it[1]) ? 'prot' : 'lib', name: env.libName(it[0], it[1]), q: it[1], label: it[0], hint: it[2] || '' });
  function byId(id) {
    if (id.startsWith('f:')) { const [, g, k] = id.split(':'); const G = fragGroups().find((x) => x.id === g); const f = G && G.items.find((x) => x.id === k); return f ? fragAsset(G, f) : null; }
    if (id.startsWith('q:')) { const key = id.slice(2); for (const c of M3D.LIBRARY) for (const g of c.groups) for (const it of g.items) if (it[1] === key) return libAsset(it); }
    return null;
  }
  /** Yolun içeriği: { title, folders: [{ name, path, n, icon }], items: [varlık] } */
  function open(path) {
    const [k, a, b] = path;
    if (k === 'f') { const g = fragGroups().find((x) => x.id === a); if (g) return { title: env.bu.fragName(g), folders: [], items: g.items.map((f) => fragAsset(g, f)), own: a === 'user' }; }
    if (k === 'r') return { title: T('Son kullanılanlar'), folders: [], items: opts.recent.map(byId).filter(Boolean) };
    if (k === 'l') {
      const c = M3D.LIBRARY[a];
      if (c && b != null && c.groups[b]) return { title: T(c.groups[b].title), folders: [], items: c.groups[b].items.map(libAsset) };
      if (c) return { title: T(c.title), folders: c.groups.map((g, i) => ({ name: T(g.title), path: ['l', a, i], n: g.items.length })), items: [] };
    }
    const G = fragGroups();
    return { title: '', folders: [
      ...ORDER.map((id) => G.find((g) => g.id === id)).filter(Boolean).map((g) => ({ name: env.bu.fragName(g), path: ['f', g.id], n: g.items.length, f: g.items[0] })),
      ...(opts.recent.length ? [{ name: T('Son kullanılanlar'), path: ['r'], n: opts.recent.length }] : []),
      ...M3D.LIBRARY.map((c, i) => ({ name: T(c.title), path: ['l', i], n: c.groups.reduce((s, g) => s + g.items.length, 0) })),
    ], items: [] };
  }
  const norm = (s) => (M3D.Sources ? M3D.Sources.normalizeKey(s) : String(s).toLowerCase());
  function find(text, max = 240) {
    const f = norm(text);
    if (!f) return [];
    const out = [];
    const had = new Set();
    const push = (x) => { if (!had.has(x.id)) { had.add(x.id); out.push(x); } };
    for (const g of fragGroups()) for (const it of g.items) if (norm(`${it.name} ${it.en || ''}`).includes(f)) push(fragAsset(g, it));
    for (const c of M3D.LIBRARY) for (const g of c.groups) for (const it of g.items) { if (out.length >= max) return out; if (norm(`${it[0]} ${env.libName(it[0], it[1])} ${it[2] || ''}`).includes(f)) push(libAsset(it)); }
    return out;
  }

  /* ---------- ekleme ---------- */
  /** Yerel paketteki küçük molekülü parça biçimine çevirir. */
  async function asFrag(x) {
    if (x.type === 'frag') return x.f;
    const e = await M3D.Sources.pack(x.q) || await M3D.Sources.resolve(x.q, 'auto', { label: x.label });
    if (!e || e.kind !== 'small') return null;
    const m = M3D.Build.fromMolblock(e.data);
    if (!m || !m.atoms.length) return null;
    const f = { id: x.id, name: x.name, en: x.name, atoms: m.atoms.map((a) => [a.el, a.x, a.y, a.z]), bonds: m.bonds.map((b) => [b.a, b.b, b.o]) };
    if (m.atoms.some((a) => a.charge)) f.charges = m.atoms.map((a) => a.charge || 0);
    return f;
  }
  async function add(x, { at: P = null, hydrogen = null } = {}) {
    if (!x) return false;
    const V = env.viewer;
    try {
      if (x.type === 'prot') { env.load(x.q, x.label); note(x); return true; }
      const cur = env.current();
      if (x.type === 'lib' && !cur) { env.load(x.q, x.label); note(x); return true; }
      const f = await asFrag(x);
      if (!f) { env.toast(T('Bu varlık sahneye eklenemedi.'), 'error'); return false; }
      if (cur && cur.info.isMacro) { // proteinin yanına ek yapı olarak
        const B = M3D.Build;
        const m = B.addMolecule(B.empty(x.name), f).model;
        const c = P || V.fx.center();
        const mid = [0, 1, 2].map((k) => m.atoms.reduce((s, a) => s + a['xyz'[k]], 0) / m.atoms.length);
        for (const a of m.atoms) { a.x += c.x - mid[0]; a.y += c.y - mid[1]; a.z += c.z - mid[2]; }
        env.overlay({ kind: 'small', format: 'sdf', data: B.toMolblock(m), meta: { title: x.name, label: x.name } }, x.name);
      } else {
        const sel = env.bu._sel();
        let h = hydrogen;
        if (h == null && !P && sel.length === 1 && M3D.Selection.elem(V.atoms[sel[0]]) === 'H') h = sel[0];
        if (!env.bu.addFragment(f, { at: P, hydrogen: h == null ? -1 : h })) return false;
      }
      note(x);
      return true;
    } catch (e) {
      env.toast(String((e && e.message) || e), 'error');
      return false;
    }
  }
  function note(x) {
    if (x.group !== 'user') opts.recent = [x.id, ...opts.recent.filter((y) => y !== x.id)].slice(0, 24);
    keep();
    M3D.Assets.last = x;
  }

  /* ---------- küçük resimler ---------- */
  async function thumb(x) {
    if (thumbs.has(x.id)) return thumbs.get(x.id);
    let s = null;
    if (x.type === 'frag') s = M3D.Workbench._sketch(x.f, 92, 66);
    else if (x.type === 'lib') {
      const e = await M3D.Sources.pack(x.q);
      if (e && e.data2d) { const m = M3D.Formula2D.parseMolblock(e.data2d); if (m && m.atoms.length && m.atoms.length < 160) s = M3D.Formula2D.render(m, { mode: 'skeletal', colored: true }).svg; }
    }
    if (!s) s = svg(x.type === 'prot' ? I.prot : I.mol).replace('<svg', '<svg class="as-ic"');
    thumbs.set(x.id, s);
    if (thumbs.size > 1200) thumbs.delete(thumbs.keys().next().value);
    return s;
  }
  function lazy(el, x) {
    if (thumbs.has(x.id)) { el.innerHTML = thumbs.get(x.id); return; }
    el._x = x;
    if (!seen) {
      seen = new root.IntersectionObserver((l) => {
        for (const r of l) {
          if (!r.isIntersecting) continue;
          seen.unobserve(r.target);
          const n = r.target;
          thumb(n._x).then((s) => { n.innerHTML = s; }, () => { /* küçük resim yoksa ad yeter */ });
        }
      }, { root: body.querySelector('.as-grid'), rootMargin: '120px' });
    }
    seen.observe(el);
  }

  /* ---------- gezinme ve çizim ---------- */
  function go(path, { push = true } = {}) {
    if (push) { back = back.slice(0, at + 1); back.push(path); at = back.length - 1; }
    q = '';
    const i = body.querySelector('#as-q');
    if (i) i.value = '';
    picked = null;
    draw();
    keep();
  }
  function step(d) { if (back[at + d]) { at += d; go(back[at], { push: false }); } }
  function menu(e, x) {
    e.preventDefault();
    pick(x.id);
    const cur = env.current();
    M3D.ctxMenu(e.clientX, e.clientY, [
      { label: T(x.type === 'prot' ? 'Aç' : 'Sahneye ekle'), key: 'Enter', run: () => add(x) },
      x.type === 'frag' && x.f.leaving != null && !(cur && cur.info.isMacro) ? { label: T('Bağlanacağı hidrojeni göster…'), run: () => M3D.Workbench.use('fragment', { frag: x.f.id }) } : null,
      x.type !== 'frag' ? { label: T('Yeni sekmede aç'), run: () => { env.load(x.q, x.label); note(x); } } : null,
      { label: T('Adı kopyala'), run: () => root.navigator.clipboard.writeText(x.name).catch(() => {}) },
      x.group === 'user' ? { sep: true } : null,
      x.group === 'user' ? { label: T('Parçayı sil'), run: () => { env.bu.removeFragment(x.f.id); draw(); } } : null,
    ]);
  }
  function pick(id) {
    picked = id;
    for (const n of body.querySelectorAll('.as-item')) n.setAttribute('aria-selected', String(n.dataset.id === id));
  }
  function tile(x) {
    const h = M3D.h;
    const pic = h('span', { class: 'as-pic' });
    let clicks = 0; // klasöre çift tıklanınca ikinci tıklama içindeki ilk varlığa düşer: o eklenmez
    const b = h('div', { class: 'as-item', role: 'option', tabindex: '-1', 'data-id': x.id, 'aria-selected': String(picked === x.id), title: x.hint ? `${x.name}: ${T(x.hint)}` : x.name, draggable: 'true',
      onclick: () => { clicks++; pick(x.id); b.focus({ preventScroll: true }); }, ondblclick: () => { if (clicks > 1) add(x); }, oncontextmenu: (e) => menu(e, x),
      ondragstart: (e) => { pick(x.id); drag = x; e.dataTransfer.setData(DRAG, x.id); e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setDragImage(pic, 30, 24); }, ondragend: () => { drag = null; mark(-1); } },
      pic, h('span', { class: 'as-name', text: x.name }));
    lazy(pic, x);
    return b;
  }
  function draw() {
    const h = M3D.h;
    const grid = body.querySelector('.as-grid');
    if (seen) { seen.disconnect(); seen = null; }
    const d = q ? { title: `${T('Arama')}: ${q}`, folders: [], items: find(q) } : open(back[at] || []);
    doc.getElementById('assets-title').textContent = d.title ? `${T('Varlıklar')} - ${d.title}` : T('Varlıklar');
    grid.classList.toggle('list', opts.list);
    grid.style.setProperty('--as', `${SIZES[opts.size]}px`);
    const els = d.folders.map((f) => {
      const pic = h('span', { class: 'as-pic as-folder', html: svg(I.folder) });
      const n = h('div', { class: 'as-item as-dir', role: 'option', tabindex: '-1', 'data-path': JSON.stringify(f.path), 'aria-selected': 'false', title: `${f.name} (${f.n})`, onclick: () => go(f.path) }, pic, h('span', { class: 'as-name', text: f.name }), h('span', { class: 'as-n', text: String(f.n) }));
      return n;
    }).concat(d.items.map(tile));
    if (d.own) els.unshift(h('div', { class: 'as-item as-dir', role: 'option', tabindex: '-1', id: 'as-save', title: T('Seçili hidrojeni bağlanma yeri yapıp açık yapıyı parça olarak saklar'), onclick: () => { env.bu.saveFragment(); draw(); } }, h('span', { class: 'as-pic as-folder', html: svg(I.add) }), h('span', { class: 'as-name', text: T('Yapıyı sakla') })));
    grid.replaceChildren(...(els.length ? els : [h('p', { class: 'dk-empty', text: T(q ? 'Eşleşen varlık yok.' : 'Bu klasör boş.') })]));
    if (els[0]) els[0].tabIndex = 0;
    grid.scrollTop = 0;
    const set = (id, on) => { body.querySelector(id).disabled = !on; };
    set('#as-back', !!back[at - 1]);
    set('#as-fwd', !!back[at + 1]);
    set('#as-home', !!(q || (back[at] && back[at].length)));
    set('#as-less', opts.size > 0);
    set('#as-more', opts.size < SIZES.length - 1);
    const v = body.querySelector('#as-view');
    v.innerHTML = svg(opts.list ? I.grid : I.list);
    v.title = T(opts.list ? 'Küçük resimli görünüm' : 'Liste görünümü');
    v.setAttribute('aria-label', v.title);
  }
  function keys(e) {
    const l = [...body.querySelectorAll('.as-item')];
    const i = l.indexOf(doc.activeElement);
    const cols = opts.list || l.length < 2 ? 1 : Math.max(1, l.findIndex((n) => n.offsetTop > l[0].offsetTop) === -1 ? l.length : l.findIndex((n) => n.offsetTop > l[0].offsetTop));
    const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
    if (d && i >= 0) {
      e.preventDefault();
      const n = l[Math.max(0, Math.min(l.length - 1, i + d))];
      l[i].tabIndex = -1; n.tabIndex = 0; n.focus();
      if (n.dataset.id) pick(n.dataset.id);
    } else if (e.key === 'Enter' && i >= 0) { e.preventDefault(); if (l[i].dataset.id) add(byId(l[i].dataset.id)); else l[i].click(); } else if (e.key === 'Backspace') { e.preventDefault(); step(-1); }
  }

  /* ---------- sahneye bırakma ---------- */
  let drag = null;
  let marked = -1;
  function mark(i) { if (marked !== i) { marked = i; env.viewer.setHighlight(i < 0 ? env.bu._sel() : [i]); } }
  function target(e) {
    const V = env.viewer;
    const cur = env.current();
    if (!cur || cur.info.isMacro || !drag || drag.type !== 'frag' || drag.f.leaving == null) return -1;
    const i = V.fx.nearest(e.pageX, e.pageY, 24);
    return i >= 0 && M3D.Selection.elem(V.atoms[i]) === 'H' ? i : -1;
  }
  function onStage(stage) {
    const is = (e) => drag && e.dataTransfer && [...e.dataTransfer.types].includes(DRAG);
    stage.addEventListener('dragover', (e) => { if (!is(e)) return; e.preventDefault(); e.stopImmediatePropagation(); e.dataTransfer.dropEffect = 'copy'; mark(target(e)); }, true);
    stage.addEventListener('dragleave', (e) => { if (is(e) && !stage.contains(e.relatedTarget)) mark(-1); }, true);
    stage.addEventListener('drop', (e) => {
      if (!is(e)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const x = drag;
      const h = target(e);
      drag = null;
      marked = -1;
      env.viewer.setHighlight(env.bu._sel());
      add(x, h >= 0 ? { hydrogen: h } : { at: env.viewer.fx.pointAt(e.pageX, e.pageY) });
    }, true);
  }

  function init(o) {
    env = o;
    body = doc.getElementById('assets-body');
    if (!body) return;
    const h = M3D.h;
    const btn = (id, ic, name, run, cls = '') => h('button', { type: 'button', class: `dk-btn ${cls}`, id, title: T(name), 'aria-label': T(name), html: I[ic] ? svg(I[ic]) : null, text: I[ic] ? null : ic, onclick: run });
    if (opts.path.length) { back = [[], opts.path]; at = 1; }
    const el = (e, n) => btn(`as-${e}`, e, n, () => M3D.Workbench.use('element', { el: e }), `as-el el-${e}`);
    body.append(
      h('div', { class: 'in-top as-top' }, btn('as-back', 'back', 'Geri', () => step(-1)), btn('as-fwd', 'fwd', 'İleri', () => step(1)), btn('as-home', 'home', 'Bütün klasörler', () => { if (q) { q = ''; body.querySelector('#as-q').value = ''; } go([]); }),
        h('input', { type: 'search', id: 'as-q', class: 'dk-in', placeholder: T('Varlık ara…'), 'aria-label': T('Varlık ara'), oninput: (e) => { q = e.target.value.trim(); draw(); }, onkeydown: (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); const f = body.querySelector('.as-item'); if (f) f.focus(); } } })),
      h('div', { class: 'as-grid', role: 'listbox', 'aria-label': T('Varlıklar'), onkeydown: keys }),
      h('div', { class: 'as-bar' }, el('H', 'Hidrojen'), el('C', 'Karbon'), el('N', 'Azot'), el('O', 'Oksijen'),
        h('i', { class: 'dk-sep' }), btn('as-pt', 'table', 'Periyodik tablo', (e) => M3D.Workbench.press('element', e.currentTarget)), btn('as-ring', 'ring', 'Halkalar', () => go(['f', 'ring'])), btn('as-grp', 'grp', 'Fonksiyonel gruplar', () => go(['f', 'func'])), btn('as-res', 'res', 'Amino asitler', () => go(['f', 'amino'])),
        h('span', { class: 'dk-space' }), btn('as-less', 'minus', 'Resimleri küçült', () => { opts.size--; draw(); keep(); }), btn('as-more', 'plus', 'Resimleri büyüt', () => { opts.size++; draw(); keep(); }), btn('as-view', 'list', 'Liste görünümü', () => { opts.list = !opts.list; draw(); keep(); })));
    draw();
    const stage = doc.getElementById('stage');
    if (stage) onStage(stage);
  }

  M3D.Assets = { init, go, add, find, byId, open: (p) => open(p), last: null, refresh: () => { if (body) draw(); }, focus() { M3D.Panels.show('assets'); body.querySelector('#as-q').focus(); } };
})(typeof window !== 'undefined' ? window : globalThis);
