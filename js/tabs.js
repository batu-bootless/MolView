/*
 * Sekme satırı: üstteki molekül sekmeleri (js/docs.js) ve tablo sayfaları (js/table.js) aynı bileşeni kullanır.
 *
 *   const bar = M3D.Tabs.create({ host, label, addTitle, onActivate(id), onClose(id), onAdd(), onMove(ids),
 *                                 onRename(id, ad)?, menu(id) → [{label, run, disabled} | 'sep']? })
 *   bar.set([{ id, title, tip, dirty, busy, icon }], etkinId)
 *
 * Klavye: ok tuşları odağı taşır, Enter/Boşluk açar, Delete kapatır, F2 yeniden adlandırır,
 * Ctrl+Shift+←/→ sekmeyi taşır, menü tuşu sağ tık menüsünü açar. Orta tık kapatır, sürükleme sıralar.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N ? M3D.I18N.t(s) : s);

  /* ---------- saf yardımcılar (birim testli) ---------- */
  /** id'yi to konumuna taşır; yeni dizi döner. */
  function moveId(ids, id, to) {
    const out = ids.filter((x) => x !== id);
    if (out.length === ids.length) return ids.slice();
    out.splice(Math.max(0, Math.min(out.length, to)), 0, id);
    return out;
  }
  /** Kapatılan sekmeden sonra etkin olacak sekme: kapatılan etkin değilse etkin kalır; yoksa sağdaki, o da yoksa soldaki. */
  function nextAfterClose(ids, id, active) {
    if (id !== active) return active;
    const i = ids.indexOf(id);
    return ids[i + 1] || ids[i - 1] || null;
  }

  function create(o) {
    const host = o.host;
    const doc = host.ownerDocument;
    const h = (tag, cls, attrs = {}) => {
      const el = doc.createElement(tag);
      if (cls) el.className = cls;
      for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
      return el;
    };
    host.classList.add('tabbar');
    const prev = h('button', 'tb-side', { type: 'button', 'aria-hidden': 'true', tabindex: '-1' });
    const next = h('button', 'tb-side', { type: 'button', 'aria-hidden': 'true', tabindex: '-1' });
    prev.textContent = '‹';
    next.textContent = '›';
    prev.hidden = next.hidden = true;
    const list = h('div', 'tb-list', { role: 'tablist', 'aria-label': T(o.label || 'Sekmeler') });
    const add = h('button', 'tb-add', { type: 'button', title: T(o.addTitle || 'Yeni sekme'), 'aria-label': T(o.addTitle || 'Yeni sekme') });
    add.textContent = '+';
    const all = h('button', 'tb-side tb-all', { type: 'button', title: T('Bütün sekmeler'), 'aria-label': T('Bütün sekmeler'), 'aria-haspopup': 'menu' });
    all.textContent = '▾';
    all.hidden = true;
    host.replaceChildren(prev, list, next, all);
    if (o.onAdd) next.before(add);

    let items = [];
    let active = null;
    let pop = null;

    const tabOf = (id) => [...list.children].find((x) => x.dataset.id === id);
    const btnOf = (id) => { const t = tabOf(id); return t && t.querySelector('.tb-tab'); };

    function node(it) {
      const box = h('div', 'tb-item', { 'data-id': it.id, role: 'presentation' });
      const b = h('button', 'tb-tab', { type: 'button', role: 'tab', 'data-noi18n': '' });
      b.append(h('span', 'tb-mark', { 'aria-hidden': 'true' }), h('span', 'tb-name'));
      const x = h('button', 'tb-x', { type: 'button', tabindex: '-1' });
      x.textContent = '×';
      box.append(b, x);
      return box;
    }
    function fill(box, it) {
      const on = it.id === active;
      const b = box.firstChild;
      box.classList.toggle('active', on);
      box.classList.toggle('dirty', !!it.dirty);
      box.classList.toggle('busy', !!it.busy);
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      const name = b.querySelector('.tb-name');
      if (name.textContent !== it.title) name.textContent = it.title;
      b.title = it.tip || it.title;
      b.setAttribute('aria-label', it.dirty ? `${it.title} · ${T('kaydedilmemiş')}` : it.title);
      const mark = b.querySelector('.tb-mark');
      mark.dataset.icon = it.icon || '';
      mark.hidden = !it.icon && !it.busy;
      const x = box.lastChild;
      x.title = T('Sekmeyi kapat');
      x.setAttribute('aria-label', `${T('Sekmeyi kapat')}: ${it.title}`);
      x.hidden = !o.onClose;
    }

    function set(arr, act) {
      const was = active;
      items = arr.slice();
      active = act;
      const old = new Map([...list.children].map((c) => [c.dataset.id, c]));
      const focusId = doc.activeElement && list.contains(doc.activeElement) ? doc.activeElement.closest('.tb-item').dataset.id : null;
      items.forEach((it, i) => {
        let c = old.get(it.id);
        if (!c) c = node(it);
        old.delete(it.id);
        if (list.children[i] !== c) list.insertBefore(c, list.children[i] || null);
        fill(c, it);
      });
      for (const c of old.values()) c.remove();
      if (focusId && doc.activeElement === doc.body) { const b = btnOf(focusId) || btnOf(active); if (b) b.focus(); }
      if (was !== act) reveal(act);
      overflow();
    }
    function reveal(id) {
      const t = tabOf(id);
      if (t && t.scrollIntoView) t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    function overflow() {
      const over = list.scrollWidth > list.clientWidth + 2;
      prev.hidden = next.hidden = all.hidden = !over;
      if (over) {
        prev.disabled = list.scrollLeft <= 1;
        next.disabled = list.scrollLeft >= list.scrollWidth - list.clientWidth - 1;
      }
    }

    /* ---------- menü ---------- */
    function closeMenu(focus) {
      if (!pop) return;
      const p = pop;
      pop = null;
      p.el.remove();
      doc.removeEventListener('pointerdown', p.out, true);
      doc.defaultView.removeEventListener('blur', p.blur);
      if (focus && p.from && p.from.isConnected) p.from.focus();
    }
    function openMenu(entries, at, from, { raw = false } = {}) {
      closeMenu();
      const el = h('div', 'tb-menu', { role: 'menu' });
      if (raw) el.dataset.noi18n = '';
      for (const e of entries) {
        if (e === 'sep') { el.append(h('div', 'tb-sep', { role: 'separator' })); continue; }
        const b = h('button', e.on ? 'on' : '', { type: 'button', role: 'menuitem', tabindex: '-1' });
        b.textContent = raw ? e.label : T(e.label);
        if (e.key) { const k = h('span', 'tb-key'); k.textContent = e.key; b.append(k); }
        b.disabled = !!e.disabled;
        b.addEventListener('click', () => { closeMenu(true); e.run(); });
        el.append(b);
      }
      doc.body.append(el);
      const W = doc.documentElement.clientWidth;
      const H = doc.documentElement.clientHeight;
      el.style.left = `${Math.max(4, Math.min(at.x, W - el.offsetWidth - 4))}px`;
      el.style.top = `${Math.max(4, Math.min(at.y, H - el.offsetHeight - 4))}px`;
      const btns = () => [...el.querySelectorAll('button:not(:disabled)')];
      el.addEventListener('keydown', (e) => {
        const L = btns();
        const i = L.indexOf(doc.activeElement);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); L[(i + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length].focus(); }
        else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); L[e.key === 'Home' ? 0 : L.length - 1].focus(); }
        else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); closeMenu(true); }
      });
      pop = { el, from, out: (e) => { if (!el.contains(e.target)) closeMenu(); }, blur: () => closeMenu() };
      doc.addEventListener('pointerdown', pop.out, true);
      doc.defaultView.addEventListener('blur', pop.blur);
      const f = btns()[0];
      if (f) f.focus();
    }
    function tabMenu(id, at) {
      const m = o.menu ? o.menu(id) : null;
      if (m && m.length) openMenu(m, at, btnOf(id));
    }

    /* ---------- yeniden adlandırma ---------- */
    function rename(id) {
      const box = tabOf(id);
      const it = items.find((x) => x.id === id);
      if (!box || !it || !o.onRename || box.querySelector('input')) return;
      const inp = h('input', 'tb-input', { type: 'text', maxlength: '60', 'aria-label': T('Sekme adı') });
      inp.value = it.title;
      const b = box.firstChild;
      b.hidden = true;
      box.insertBefore(inp, b);
      inp.focus();
      inp.select();
      let done = false;
      const end = (ok) => {
        if (done) return;
        done = true;
        const v = inp.value.trim().slice(0, 60);
        inp.remove();
        b.hidden = false;
        if (ok && v && v !== it.title) o.onRename(id, v);
        if (ok !== 'blur') b.focus();
      };
      inp.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); end(true); } else if (e.key === 'Escape') { e.preventDefault(); end(false); }
      });
      inp.addEventListener('blur', () => end('blur'));
    }

    /* ---------- olaylar ---------- */
    const idAt = (e) => { const b = e.target.closest && e.target.closest('.tb-item'); return b && list.contains(b) ? b.dataset.id : null; };
    let skipClick = false;
    list.addEventListener('click', (e) => {
      const id = idAt(e);
      if (!id || e.target.closest('input')) return;
      if (skipClick) { skipClick = false; return; }
      if (e.target.closest('.tb-x')) o.onClose(id);
      else if (id !== active) o.onActivate(id);
    });
    list.addEventListener('auxclick', (e) => { const id = idAt(e); if (id && e.button === 1 && o.onClose) { e.preventDefault(); o.onClose(id); } });
    list.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }); // orta tık kaydırma kipini açmasın
    list.addEventListener('dblclick', (e) => { const id = idAt(e); if (id && !e.target.closest('.tb-x, input')) rename(id); });
    list.addEventListener('contextmenu', (e) => { const id = idAt(e); if (!id) return; e.preventDefault(); tabMenu(id, { x: e.clientX, y: e.clientY }); });
    list.addEventListener('keydown', (e) => {
      const id = idAt(e);
      if (!id || e.target.closest('input')) return;
      const i = items.findIndex((x) => x.id === id);
      const go = (j) => { const t = items[(j + items.length) % items.length]; const b = btnOf(t.id); if (b) { b.focus(); reveal(t.id); } };
      const mod = e.ctrlKey || e.metaKey;
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && mod && e.shiftKey) {
        e.preventDefault();
        o.onMove(moveId(items.map((x) => x.id), id, i + (e.key === 'ArrowLeft' ? -1 : 1)));
        const b = btnOf(id);
        if (b) b.focus();
      } else if (mod || e.altKey) return;
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
      else if (e.key === 'Home') { e.preventDefault(); e.stopPropagation(); go(0); }
      else if (e.key === 'End') { e.preventDefault(); go(items.length - 1); }
      else if (e.key === 'Delete' && o.onClose) { e.preventDefault(); o.onClose(id); }
      else if (e.key === 'F2') { e.preventDefault(); rename(id); }
      else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) { e.preventDefault(); const r = btnOf(id).getBoundingClientRect(); tabMenu(id, { x: r.left + 8, y: r.bottom + 2 }); }
    });
    add.addEventListener('click', () => o.onAdd());
    all.addEventListener('click', () => {
      const r = all.getBoundingClientRect();
      openMenu(items.map((it) => ({ label: it.title, on: it.id === active, run: () => { if (it.id !== active) o.onActivate(it.id); reveal(it.id); } })), { x: r.right - 220, y: r.bottom + 2 }, all, { raw: true });
    });
    const slide = (d) => list.scrollBy({ left: d * Math.max(160, list.clientWidth * 0.6), behavior: 'smooth' });
    prev.addEventListener('click', () => slide(-1));
    next.addEventListener('click', () => slide(1));
    list.addEventListener('wheel', (e) => { if (list.scrollWidth > list.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); list.scrollLeft += e.deltaY; } }, { passive: false });
    list.addEventListener('scroll', overflow);
    if (typeof ResizeObserver === 'function') new ResizeObserver(overflow).observe(list);

    // Sürükleyip sıralama: komşu sekmenin ortası geçilince yer değişir
    list.addEventListener('pointerdown', (e) => {
      const box = e.target.closest('.tb-item');
      if (e.button !== 0 || !box || e.target.closest('.tb-x, input') || items.length < 2) return;
      let x0 = e.clientX;
      let on = false;
      const move = (ev) => {
        let dx = ev.clientX - x0;
        if (!on) {
          if (Math.abs(dx) < 6) return;
          on = true;
          box.classList.add('drag');
          list.classList.add('dragging');
          try { box.setPointerCapture(e.pointerId); } catch { /* yoksay */ }
        }
        for (;;) {
          const nb = dx < 0 ? box.previousElementSibling : box.nextElementSibling;
          if (!nb || Math.abs(dx) < nb.offsetWidth / 2 + 4) break;
          const shift = nb.offsetWidth + (dx < 0 ? -1 : 1) * 0;
          if (dx < 0) list.insertBefore(box, nb); else list.insertBefore(nb, box);
          x0 += dx < 0 ? -shift : shift;
          dx = ev.clientX - x0;
        }
        box.style.transform = `translateX(${dx}px)`;
      };
      const up = () => {
        doc.removeEventListener('pointermove', move);
        doc.removeEventListener('pointerup', up);
        doc.removeEventListener('pointercancel', up);
        if (!on) return;
        box.style.transform = '';
        box.classList.remove('drag');
        list.classList.remove('dragging');
        skipClick = true; // sürüklemenin sonundaki tıklama sekmeyi açmasın
        setTimeout(() => { skipClick = false; }, 0);
        o.onMove([...list.children].map((c) => c.dataset.id));
      };
      doc.addEventListener('pointermove', move);
      doc.addEventListener('pointerup', up);
      doc.addEventListener('pointercancel', up);
    });

    return { set, rename, closeMenu, menu: openMenu, focus: () => { const b = btnOf(active); if (b) b.focus(); }, get items() { return items.slice(); }, get active() { return active; } };
  }

  M3D.Tabs = { create, moveId, nextAfterClose };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Tabs;
})(typeof window !== 'undefined' ? window : globalThis);
