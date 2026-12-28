/*
 * Geçmiş: belgeye yapılan adlı işlemler (yapı, gösterim, gizleme, ek yapı, not, sunum). Satıra tıklamak sahneyi o ana
 * getirir; Ctrl+Z ve Ctrl+Y aynı listede bir adım gider. Her sekmenin geçmişi kendisiyle saklanır (yalnız bellekte).
 *
 *   list(max)                 { push, go, undo, redo, … } saf liste (birim testli)
 *   init({ take, put })       take(): şu anki durum; put(durum, öncekiDurum): sahneyi o duruma getirir
 *   push(ad, tür, { merge })  işlemden sonra çağrılır; merge aynıysa ve art ardaysa son satır güncellenir
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const MAX = 100;

  function list(max = MAX) {
    let rows = [];
    let at = -1;
    return {
      get rows() { return rows; },
      get at() { return at; },
      get canUndo() { return at > 0; },
      get canRedo() { return at < rows.length - 1; },
      push(row, merge = false) {
        rows = rows.slice(0, at + 1); // ileri kalan adımlar silinir
        const last = rows[at];
        if (merge && last && last.merge && last.merge === row.merge && row.t - last.t < 1500) rows[at] = { ...row, name: row.name };
        else {
          rows.push(row);
          if (rows.length > max) rows = rows.slice(rows.length - max);
        }
        at = rows.length - 1;
        return at;
      },
      go(i) { if (i < 0 || i >= rows.length || i === at) return null; const from = rows[at]; at = i; return { row: rows[i], from }; },
      /** Koşula uyan en yakın satıra sessizce gider (yapı geri alma düğmeleri için). */
      seek(f) { for (const d of [0, 1, -1]) for (let i = at + d; i >= 0 && i < rows.length; i += d || rows.length) if (f(rows[i])) { at = i; return true; } return false; },
      dump: () => ({ rows: rows.slice(), at }),
      load(s) { rows = s && Array.isArray(s.rows) ? s.rows.slice() : []; at = rows.length ? Math.min(rows.length - 1, Math.max(0, s.at)) : -1; },
    };
  }

  let env = null;
  let L = list();
  let busy = 0;
  const subs = [];
  const tell = () => { paint(); for (const f of subs) f(); };

  function push(name, kind = 'view', o = {}) {
    if (!env || busy) return;
    const snap = env.take();
    if (!snap) return;
    L.push({ name, kind, merge: o.merge || null, t: Date.now(), snap }, !!o.merge);
    tell();
  }
  function go(i) {
    const r = L.go(i);
    if (!r) return false;
    busy++;
    try { env.put(r.row.snap, r.from && r.from.snap); } finally { busy--; }
    tell();
    return true;
  }

  /* ---------- panel ---------- */
  let box = null;
  const ICON = { open: 'M6 3.500h7l4 4v13H6zM13 3.500V8h4', edit: 'M5 19l1-4L16 5l3 3L9 18z', view: 'M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', hide: 'M4 4l16 16M7 7c-2.600 1.500-4 5-4 5s3.500 6 9 6c1.500 0 2.800-.4 4-1M11 6c6 0 10 6 10 6s-.8 1.500-2.300 3', add: 'M12 5v14M5 12h14', doc: 'M5 4h14v16H5zM8.500 9h7M8.500 13h7', show: 'M4 5h16v11H4zM12 16v4M8 20h8M10.500 8.500v4l3.500-2z' };
  function paint() {
    if (!box) return;
    const h = M3D.h;
    const rows = L.rows;
    const same = box.childElementCount;
    box.replaceChildren(...rows.map((r, i) => h('div', { class: `hs-row${i > L.at ? ' later' : ''}`, role: 'option', id: `hs-${i}`, 'data-i': i, 'aria-selected': String(i === L.at), title: new Date(r.t).toLocaleTimeString() },
      h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: ICON[r.kind] || ICON.view })), h('span', { text: r.name }))));
    if (!rows.length) box.replaceChildren(h('p', { class: 'dk-empty', text: T('Bu belgede henüz işlem yok.') }));
    const c = box.querySelector('[aria-selected="true"]');
    if (c) { box.setAttribute('aria-activedescendant', c.id); if (same !== rows.length || c.offsetTop < box.scrollTop || c.offsetTop + c.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, c.offsetTop - box.clientHeight + c.offsetHeight + 4); }
  }

  function init(o) {
    env = o;
    box = root.document && root.document.getElementById('hist-list');
    if (box) {
      box.addEventListener('click', (e) => { const r = e.target.closest('[data-i]'); if (r) go(Number(r.dataset.i)); });
      box.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowUp') go(L.at - 1); else if (e.key === 'ArrowDown') go(L.at + 1); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(L.rows.length - 1); else return;
        e.preventDefault();
      });
    }
    paint();
  }

  M3D.History = {
    list, init, push, go,
    undo: () => go(L.at - 1), redo: () => go(L.at + 1),
    get canUndo() { return L.canUndo; }, get canRedo() { return L.canRedo; },
    get rows() { return L.rows; }, get at() { return L.at; }, get busy() { return busy > 0; },
    seek(f) { if (L.seek(f)) tell(); },
    /** İçeride yapılan değişiklikler geçmişe yazılmaz. */
    quiet(fn) { busy++; try { return fn(); } finally { busy--; } },
    /** Etkin satırın durumunu satır eklemeden değiştirir (hesapla tamamlanan ekler için): fn(durum) → durum. */
    amend(fn) { const r = L.rows[L.at]; if (r) r.snap = fn(r.snap); },
    getState: () => L.dump(), setState(s) { L.load(s); tell(); },
    onChange: (f) => subs.push(f),
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.History;
})(typeof window !== 'undefined' ? window : globalThis);
