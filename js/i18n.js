/*
 * Arayüz dili (Türkçe / English). Arayüz Türkçe yazılır; İngilizce seçiliyse bu katman ekrandaki
 * metinleri (metin düğümleri, title/placeholder/aria-label/alt) sözlükten (js/i18n-en.js) çevirir.
 * Yeni eklenen ya da değişen her öğe MutationObserver ile anında çevrilir.
 * Molekül adları, SMILES, diziler, kullanıcı girdileri ve notlar çevrilmez.
 *
 *   I18N.lang / I18N.locale    'tr' | 'en' ve sayı biçimi ('tr-TR' | 'en-US')
 *   I18N.t(metin)              tek metin çevirisi (JS'te üretilen metinler için)
 *   I18N.setLang(dil)          tercihi kaydeder (sayfa yeniden yüklenince uygulanır)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const KEY = 'molview.lang';
  let lang = 'tr';
  try {
    lang = localStorage.getItem(KEY) === 'en' ? 'en' : 'tr';
  } catch {
    /* depolama kapalı */
  }

  const SKIP = [
    '[data-noi18n]', 'script', 'style', 'textarea', 'code', 'pre', 'svg', 'iframe',
    '.lib-name', '.lib-hint', '.recent .chip', '.seq', '.smiles', '.iupac', '.formula', '.citation', '.desc p',
    '#info h2', '#info .subtitle', '.scene-name', '.pa-list', '#lic-body li', '.suggestions',
    '.fname', '.formula-figure figcaption b',
    '.ws-name', '.ws-sub', '.ws-owner', '.ws-chip-mini', '.ws-tag', '.ws-date', '#ws-dir-path', '#ws-dir-note',
  ].join(',');
  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt', 'label'];

  let D = null; // { exact: Map, subs: [[RegExp, string|fn]] }
  function dict() {
    if (D) return D;
    const src = M3D.I18N_EN || { exact: {}, subs: [] };
    D = { exact: new Map(Object.entries(src.exact)), subs: src.subs || [] };
    return D;
  }

  function t(s) {
    if (lang !== 'en' || s == null) return s;
    const str = String(s);
    const trimmed = str.trim();
    if (!trimmed) return str;
    const d = dict();
    const hit = d.exact.get(trimmed);
    if (hit !== undefined) return str.replace(trimmed, hit);
    let out = trimmed;
    for (const [re, rep] of d.subs) out = out.replace(re, rep);
    return out === trimmed ? str : str.replace(trimmed, out);
  }

  // Metin alanının içeriği kullanıcınındır; etiketi ve ipucu yine çevrilir
  // (data-i18n-attr: içeriği çevrilmeyen kutunun kendi etiketi çevrilir)
  const labelled = (el) => (el.tagName === 'TEXTAREA' || el.hasAttribute('data-i18n-attr')) && !(el.parentElement && el.parentElement.closest(SKIP));

  function translateNode(node) {
    if (node.nodeType === 3) {
      const p = node.parentElement;
      if (!p || p.closest(SKIP)) return;
      const v = node.data;
      if (!/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(v)) return;
      const n = t(v);
      if (n !== v) node.data = n;
      return;
    }
    if (node.nodeType !== 1 || node.closest(SKIP)) return;
    for (const a of ATTRS) {
      const v = node.getAttribute(a);
      if (v) {
        const n = t(v);
        if (n !== v) node.setAttribute(a, n);
      }
    }
    const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let c;
    while ((c = w.nextNode())) {
      if (c.nodeType === 1) {
        if (c.closest(SKIP) && !labelled(c)) continue;
        for (const a of ATTRS) {
          const v = c.getAttribute(a);
          if (v) {
            const n = t(v);
            if (n !== v) c.setAttribute(a, n);
          }
        }
      } else {
        translateNode(c);
      }
    }
  }

  function translateAttr(el, a) {
    if (!el || el.nodeType !== 1 || (el.closest(SKIP) && !labelled(el))) return;
    const v = el.getAttribute(a);
    if (!v) return;
    const n = t(v);
    if (n !== v) el.setAttribute(a, n);
  }

  /** Belgeyi çevirir ve değişiklikleri izler (ana pencere; ayrı pencereler için js/pane-window.js). */
  function watch(doc) {
    if (lang !== 'en') return;
    doc.documentElement.lang = 'en';
    translateNode(doc.body);
    if (doc.title) doc.title = t(doc.title);
    const mo = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') translateNode(m.target);
        else if (m.type === 'attributes') translateAttr(m.target, m.attributeName);
        else for (const n of m.addedNodes) translateNode(n);
      }
    });
    mo.observe(doc.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    // Pencere başlığı da çevrilsin
    const titleEl = doc.querySelector('title');
    if (titleEl) new MutationObserver(() => {
      const n = t(doc.title);
      if (n !== doc.title) doc.title = n;
    }).observe(titleEl, { childList: true, characterData: true, subtree: true });
  }

  const start = () => watch(document);

  M3D.I18N = {
    get lang() {
      return lang;
    },
    get locale() {
      return lang === 'en' ? 'en-US' : 'tr-TR';
    },
    t,
    setLang(l) {
      lang = l === 'en' ? 'en' : 'tr';
      try {
        localStorage.setItem(KEY, lang);
      } catch {
        /* depolama kapalı */
      }
    },
    start,
    watch,
  };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  }
})(typeof window !== 'undefined' ? window : globalThis);
