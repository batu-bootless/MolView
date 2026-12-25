/*
 * Uzun metinde arama (hesap günlüğü): eşleşmeler, "3 / 12" sayacı, önceki ve sonraki.
 *
 * Eşleşmeler tarayıcının vurgu katmanıyla (CSS Custom Highlight) boyanır; metnin DOM'u değişmez. Böylece birkaç
 * megabaytlık günlükte de hızlıdır, seçip kopyalama bozulmaz.
 *
 *   fold(metin)            → büyük/küçük harf ve i/ı ayrımı gözetmeyen, aynı uzunlukta metin
 *   matches(metin, aranan) → çakışmayan eşleşmelerin başlangıçları
 *   bar({ h, target, state, label }) → { el, refresh(), focus() }   target: tek metin düğümlü <pre>
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (tr, en) => (M3D.I18N && M3D.I18N.lang === 'en' ? en : tr);
  const MARKS = 2000; // aynı anda boyanan en çok eşleşme (geçerli olanın çevresi)
  const ALL = 'calc-find';
  const NOW = 'calc-find-now';

  /** Uzunluk değişmez: konumlar özgün metinle aynı kalır. */
  const fold = (t) => String(t == null ? '' : t).replace(/[İIı]/g, 'i').toLowerCase();

  function matches(text, query, folded) {
    const q = fold(query);
    if (!q) return [];
    const t = folded == null ? fold(text) : folded;
    const out = [];
    for (let i = t.indexOf(q); i >= 0; i = t.indexOf(q, i + q.length)) out.push(i);
    return out;
  }

  function bar({ h, target, state, label }) {
    let src = null;
    let folded = '';
    let hits = [];
    const count = h('span', { class: 'calc-find-n muted', role: 'status', 'aria-live': 'polite', 'data-noi18n': true });
    const input = h('input', { type: 'search', class: 'calc-input calc-find-q', placeholder: label, 'aria-label': label, value: state.q || '', spellcheck: 'false', autocomplete: 'off' });
    const btn = (text, title, d) => h('button', { type: 'button', class: 'btn ghost small', text, title, 'aria-label': title, onclick: () => step(d) });
    const prev = btn('↑', 'Önceki eşleşme (Shift+Enter)', -1);
    const next = btn('↓', 'Sonraki eşleşme (Enter)', 1);

    const registry = () => { const w = target.ownerDocument.defaultView; return w && w.CSS && w.CSS.highlights && w.Highlight ? { w, reg: w.CSS.highlights } : null; };
    function rangeAt(at, len) {
      const r = target.ownerDocument.createRange();
      r.setStart(target.firstChild, at);
      r.setEnd(target.firstChild, at + len);
      return r;
    }
    function paint(scroll) {
      const L = registry();
      if (L) { L.reg.delete(ALL); L.reg.delete(NOW); }
      count.textContent = !state.q ? '' : hits.length ? `${state.i + 1} / ${hits.length}` : T('Eşleşme yok', 'No matches');
      prev.disabled = next.disabled = !hits.length;
      if (!hits.length || !target.firstChild) return;
      const len = fold(state.q).length;
      const now = rangeAt(hits[state.i], len);
      if (L) {
        const a = Math.max(0, Math.min(state.i - MARKS / 2, hits.length - MARKS));
        const node = target.firstChild;
        L.reg.set(ALL, new L.w.Highlight(...hits.slice(a, a + MARKS).map((p) => new L.w.StaticRange({ startContainer: node, startOffset: p, endContainer: node, endOffset: p + len }))));
        const top = new L.w.Highlight(now);
        top.priority = 1;
        L.reg.set(NOW, top);
      }
      if (!scroll) return;
      const r = now.getBoundingClientRect();
      const p = target.getBoundingClientRect();
      if (r.top < p.top + 8 || r.bottom > p.bottom - 8) target.scrollTop += r.top - p.top - target.clientHeight / 2;
    }
    /** Metin ya da aranan değişince; scroll: geçerli eşleşme görünür alana getirilir. */
    function refresh(scroll = false) {
      const text = target.textContent;
      if (text !== src) { src = text; folded = fold(text); }
      hits = matches(src, state.q, folded);
      state.i = Math.max(0, Math.min(state.i || 0, hits.length - 1));
      paint(scroll);
    }
    function step(d) {
      if (!hits.length) return;
      state.i = (state.i + d + hits.length) % hits.length;
      paint(true);
    }
    input.addEventListener('input', () => { state.q = input.value; state.i = 0; refresh(true); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
      if (e.key === 'Escape' && input.value) { e.preventDefault(); e.stopPropagation(); input.value = ''; state.q = ''; state.i = 0; refresh(); }
    });
    return {
      el: h('span', { class: 'calc-find', role: 'search' }, input, count, prev, next),
      refresh,
      focus() { input.focus(); input.select(); },
      state: () => ({ q: state.q || '', i: state.i, n: hits.length }),
    };
  }

  M3D.TextFind = { fold, matches, bar };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.TextFind;
})(typeof window !== 'undefined' ? window : globalThis);
