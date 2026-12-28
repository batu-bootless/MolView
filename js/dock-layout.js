/*
 * Ana pencerenin panelleri: solda Belge (Kütüphane ve Yapı ara ile aynı sütunda), sağda Denetçi | Bilgi, Geçmiş ve
 * Varlıklar, altta Animatör. Panel başlığındaki iğne paneli sabitler; iğnesi kalkan panel başlığına toplanır ve üzerine
 * gelince açılır. ✕ kapatır; kapalı panel Arayüz sekmesinden ya da Alt+1…8 ile açılır. Durum bu bilgisayarda saklanır.
 *
 *   M3D.Panels.init({ run })            kurar
 *   M3D.Panels.isOpen(k) / show(k) / hide(k) / toggle(k)     k: doc | insp | info | hist | assets | anim
 *   M3D.Panels.remember(parça)          durumu saklar
 *   M3D.Panels.onChange(fn)             bir panel açılıp kapandığında
 *   M3D.Panels.focus(açık, yalnız?)     bir ekran sahneyi tek başına kullanırken bütün panelleri ve şeridi geçici gizler;
 *                                       focus(false) eskisini geri getirir. Geçici gizlilik diske yazılmaz.
 *   M3D.h(etiket, öznitelik, ...çocuk)  küçük DOM kurucusu (yeni panellerin ortak yardımcısı)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const doc = root.document;
  const KEY = 'molview.dock';
  const DEF = { left: 'doc', right: 'insp', hist: true, assets: true, anim: true, unpin: {} };
  const BOX = { hist: 'hist-box', assets: 'assets-box', anim: 'anim-box' };

  /** Küçük DOM kurucusu: { text, html, class, style, on<olay>, data-…, prop: { … } } */
  M3D.h = function h(tag, attrs = {}, ...kids) {
    const n = tag === 'svg' || tag === 'path' || tag === 'g' ? doc.createElementNS('http://www.w3.org/2000/svg', tag) : doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k === 'prop') Object.assign(n, v);
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.flat().filter((x) => x != null && x !== false));
    return n;
  };

  /**
   * Sağ tık menüsü: { label, run, key, disabled, checked } | { sep } | { head }. Ok tuşlarıyla gezilir, Esc kapatır.
   */
  let ctx = null;
  function closeCtx() { if (ctx) { ctx.remove(); ctx = null; } }
  M3D.ctxMenu = function ctxMenu(x, y, items) {
    closeCtx();
    const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
    const back = doc.activeElement;
    ctx = M3D.h('div', { class: 'ctx-menu', role: 'menu', 'data-noi18n': true, tabindex: '-1' }, ...items.filter(Boolean).map((it) => (it.sep ? M3D.h('hr') : it.head ? M3D.h('p', { text: it.head }) : M3D.h('button', { type: 'button', role: it.checked == null ? 'menuitem' : 'menuitemcheckbox', 'aria-checked': it.checked == null ? null : String(!!it.checked), disabled: !!it.disabled, onclick: () => { closeCtx(); it.run(); } }, M3D.h('span', { text: T(it.label) }), it.key ? M3D.h('kbd', { text: it.key }) : null))));
    doc.body.append(ctx);
    const r = ctx.getBoundingClientRect();
    ctx.style.left = `${Math.max(4, Math.min(x, root.innerWidth - r.width - 6))}px`;
    ctx.style.top = `${Math.max(4, Math.min(y, root.innerHeight - r.height - 6))}px`;
    ctx.addEventListener('keydown', (e) => {
      const l = [...ctx.querySelectorAll('button:not(:disabled)')];
      const i = l.indexOf(doc.activeElement);
      if (e.key === 'Escape') { e.stopPropagation(); closeCtx(); if (back && back.focus) back.focus(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); }
    });
    const f = ctx.querySelector('button:not(:disabled)');
    if (f) f.focus({ preventScroll: true });
    return ctx;
  };
  if (doc) {
    doc.addEventListener('pointerdown', (e) => { if (ctx && !ctx.contains(e.target)) closeCtx(); }, true);
    root.addEventListener('blur', closeCtx);
  }

  /** Saklanan durumu varsayılanla birleştirir; bozuk alanlar atılır (saf; birim testli). */
  function clean(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const out = { ...DEF, unpin: {} };
    if (['doc', 'library', 'search'].includes(r.left)) out.left = r.left;
    if (['insp', 'info'].includes(r.right)) out.right = r.right;
    for (const k of Object.keys(BOX)) if (typeof r[k] === 'boolean') out[k] = r[k];
    if (r.unpin && typeof r.unpin === 'object') for (const k of ['left', 'right', ...Object.keys(BOX)]) if (r.unpin[k] === true) out.unpin[k] = true;
    return out;
  }

  let st = clean(null);
  let env = {};
  let ready = false;
  const subs = [];
  let held = null; // geçici gizlemeden önce açık olanlar: left | right | anim | ribbon
  const holds = (k) => !!held && held.has(k);
  const save = () => { try { root.localStorage.setItem(KEY, JSON.stringify({ ...st, anim: st.anim || holds('anim') })); } catch { /* depolama kapalı ya da dolu */ } };
  const drawer = () => root.matchMedia('(max-width: 1180px)').matches;
  const $ = (id) => doc.getElementById(id);

  function apply() {
    for (const [k, id] of Object.entries(BOX)) {
      const el = $(id);
      if (!el) continue;
      el.hidden = !st[k];
      el.classList.toggle('unpinned', !!st.unpin[k]);
      doc.body.classList.toggle(`${k}-off`, !st[k]);
    }
    for (const k of ['insp', 'info']) {
      const b = $(`tab-${k}`);
      if (b) { b.setAttribute('aria-selected', String(st.right === k)); b.tabIndex = st.right === k ? 0 : -1; }
    }
    if ($('insp-pane')) $('insp-pane').hidden = st.right !== 'insp';
    if ($('info-panel')) $('info-panel').hidden = st.right !== 'info';
    for (const b of doc.querySelectorAll('[data-pin]')) b.setAttribute('aria-pressed', String(!st.unpin[b.dataset.pin]));
  }
  function changed() {
    apply();
    save();
    for (const f of subs) f();
    if (M3D.Workbench) M3D.Workbench.sync();
    root.requestAnimationFrame(() => { root.dispatchEvent(new root.Event('dock-change')); });
  }

  const leftShown = () => (drawer() ? doc.body.classList.contains('lib-open') : !doc.body.classList.contains('lib-collapsed'));
  function showLeft(on) {
    if (drawer()) doc.body.classList.toggle('lib-open', on);
    else doc.body.classList.toggle('lib-collapsed', !on);
  }

  function isOpen(k) {
    if (k === 'doc' || k === 'library' || k === 'search') return st.left === k && leftShown();
    if (k === 'insp' || k === 'info') return st.right === k && !doc.body.classList.contains('info-collapsed');
    return !!st[k] && (k === 'anim' || !doc.body.classList.contains('info-collapsed')); // Geçmiş ve Varlıklar sağ sütundadır
  }
  function show(k) {
    if (k === 'doc' || k === 'library' || k === 'search') { const t = $(`tab-${k}`); if (t) t.click(); showLeft(true); } else if (k === 'insp' || k === 'info') { st.right = k; doc.body.classList.remove('info-collapsed'); } else { st[k] = true; if (k !== 'anim') doc.body.classList.remove('info-collapsed'); }
    changed();
  }
  function hide(k) {
    if (k === 'doc' || k === 'library' || k === 'search') showLeft(false);
    else if (k === 'insp' || k === 'info') doc.body.classList.add('info-collapsed');
    else st[k] = false;
    changed();
  }
  const toggle = (k) => (isOpen(k) ? hide(k) : show(k));

  /* ---------- Geçici gizleme ---------- */
  const PART = {
    left: { shown: () => !doc.body.classList.contains('lib-collapsed'), set: (on) => doc.body.classList.toggle('lib-collapsed', !on) },
    right: { shown: () => !doc.body.classList.contains('info-collapsed'), set: (on) => doc.body.classList.toggle('info-collapsed', !on) },
    anim: { shown: () => st.anim, set: (on) => { st.anim = on; } },
    ribbon: { shown: () => !!M3D.Workbench && !M3D.Workbench.folded(), set: (on) => M3D.Workbench.fold(!on) },
  };
  /**
   * @param {boolean} on
   * @param {string[]} only  yalnız bunlar gizlenir (yarım bırakılan gizlemeyi sürdürmek için)
   * @returns {string[]} focus(false): geri gelene kadar gizli duranlar
   */
  function focus(on, only = null) {
    const back = [];
    if (on) {
      held = held || new Set();
      doc.body.classList.remove('lib-open');
      for (const [k, p] of Object.entries(PART)) {
        if (!p.shown()) continue;
        held.add(k); // gizlenmeden önce eklenir: saklanan durum "açık" kalır
        if (!only || only.includes(k)) p.set(false);
      }
    } else if (held) {
      for (const k of held) if (!PART[k].shown()) { back.push(k); PART[k].set(true); }
      held = null;
    }
    changed();
    return back;
  }
  /** Geçici gizlenenlerden hâlâ gizli olan var mı? */
  const focused = () => !!held && [...held].some((k) => !(k === 'left' && drawer()) && !PART[k].shown());

  function init(o = {}) {
    env = o;
    let raw = null;
    try { raw = JSON.parse(root.localStorage.getItem(KEY) || 'null'); } catch { /* bozuk kayıt: varsayılan */ }
    st = clean(raw);
    const left = $(`tab-${st.left}`);
    if (left) left.click();
    doc.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('[data-rtab], [data-close], [data-pin]');
      if (!b) return;
      if (b.dataset.rtab) show(b.dataset.rtab);
      else if (b.dataset.close) hide(b.dataset.close === 'right' ? st.right : b.dataset.close);
      else { const k = b.dataset.pin; if (st.unpin[k]) delete st.unpin[k]; else st.unpin[k] = true; changed(); }
    });
    // İğnesi kalkan sütun: imleç sahneye geçince kapanır, kenar tutamağının üstüne gelince açılır
    const stage = $('stage');
    if (stage) {
      stage.addEventListener('pointerdown', () => {
        if (st.unpin.left && leftShown()) showLeft(false);
        if (st.unpin.right && !doc.body.classList.contains('info-collapsed') && !doc.querySelector('.panel-right.as-open')) doc.body.classList.add('info-collapsed');
      }, true);
    }
    doc.addEventListener('pointerover', (e) => {
      const t = e.target.closest && e.target.closest('.rz-left, .rz-right');
      if (!t || doc.body.classList.contains('rz-dragging')) return;
      if (t.classList.contains('rz-left') && st.unpin.left && !leftShown()) showLeft(true);
      if (t.classList.contains('rz-right') && st.unpin.right) doc.body.classList.remove('info-collapsed');
    });
    // Yerel yapay zekâ penceresi Bilgi panelinin yerinde açılır
    const info = $('info-panel');
    if (info && root.MutationObserver) {
      new root.MutationObserver(() => { if (info.classList.contains('as-open') && st.right !== 'info') show('info'); })
        .observe(info, { attributes: true, attributeFilter: ['class'] });
    }
    doc.addEventListener('keydown', (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || doc.querySelector('dialog[open]')) {
        if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key === '7') { e.preventDefault(); toggle('anim'); }
        return;
      }
      const k = { 1: 'doc', 2: 'insp', 3: 'hist', 4: 'assets', 7: 'anim' }[(/^(?:Digit|Numpad)(\d)$/.exec(e.code) || [])[1]];
      const run = { Digit5: 'pick:element', Digit6: 'calc-all', Digit8: 'script-console' }[e.code];
      if (!k && !run) return;
      e.preventDefault();
      if (k) toggle(k); else if (env.run) env.run(run);
    });
    ready = true;
    apply();
  }

  M3D.Panels = {
    init, isOpen, show, hide, toggle, clean, focus, focused, holds,
    focusing: () => !!held,
    remember(p) { Object.assign(st, p); if (ready) changed(); },
    onChange: (f) => subs.push(f),
    state: () => st,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Panels;
})(typeof window !== 'undefined' ? window : globalThis);
