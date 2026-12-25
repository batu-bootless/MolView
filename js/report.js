/*
 * Raporlar (sahnede "Rapor" görünümü): her projede birden çok biçimli rapor ve çalışma notu.
 *
 *   - Galeri: projenin raporları ve tüm şablonlar gerçek A4 sayfa önizlemesi olarak (açık yapı ve
 *     proje bilgileriyle doldurulmuş); tıklanan sayfa düzenleyicide açılır ya da yeni rapor olur.
 *   - Düzenleyici: Word benzeri şerit (Dosya, Giriş, Ekle, Tablo, Düzen, Görünüm, bağlamsal Resim):
 *     pano, biçim boyacısı, yazı tipi/boyut, renk ve vurgu, büyük/küçük harf, hizalama, girinti,
 *     satır aralığı, stiller, bul/değiştir, sayfa sonu, içindekiler, tablo ızgarası, resim, veri
 *     blokları, özel karakterler, satır/sütun/birleştirme/hücre rengi/kenarlık, yönlendirme, kenar
 *     boşlukları, yakınlaştırma, gezinti bölmesi, sözcük sayımı.
 *   - Kaydetme: Kaydet (proje altında: çalışma alanına bağlıysa doğrudan, değilse yeni proje olarak),
 *     sürüm notuyla kaydet, otomatik sürüm geçmişi (geri yükleme), kopya olarak kaydet, şablon olarak
 *     kaydet, belge özellikleri (durum, revizyon, hazırlayan…), otomatik kaydetme, PDF / Word / HTML
 *     (proje klasörüne doğrudan ya da seçilen yere).
 *   - Proje dosyasında reports: [{ id, name, template, html, status, rev, author, …, page, versions }].
 *     İçerik yüklemede ve yapıştırmada beyaz liste temizleyiciden geçer.
 *
 * Uygulamadan (js/app.js) bağlam M3D.project üzerinden alınır: reportContext, reportShot, reportFormula,
 * ghsImages, markDirty, saveForReport, userName. Rapor içeriği arayüz çevirisinden muaftır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  if (!root.document) return;
  let pane = null; // kökleri wire() bulur
  // Rapor ekranı kendi penceresinde olabilir: seçim, komut ve odak ekranın bulunduğu belgeden alınır
  const D = () => (pane ? pane.ownerDocument : root.document);
  const W = () => D().defaultView || root;

  const $ = (s, el = D()) => el.querySelector(s);
  const $$ = (s, el = D()) => [...el.querySelectorAll(s)];
  const isEn = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (tr, en) => (isEn() ? en : tr);
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const own = () => M3D.reportWindow || null; // ekranın ayrı penceresi (js/pane-window.js)
  const toast = (m, k) => (own() ? own().toast(m, k) : M3D.ui && M3D.ui.toast ? M3D.ui.toast(m, k) : undefined);
  const busy = (on, msg) => { if (own() && own().busy(on, msg)) return; if (M3D.ui && M3D.ui.setBusy) M3D.ui.setBusy(on, msg); };
  const locale = () => (M3D.I18N && M3D.I18N.locale) || (isEn() ? 'en-GB' : 'tr-TR');
  const caseLoc = () => (isEn() ? 'en' : 'tr');
  const today = () => new Date().toLocaleDateString(locale(), { year: 'numeric', month: 'long', day: 'numeric' });
  const nowTime = () => new Date().toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  const fmtDT = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : `${d.toLocaleDateString(locale())} ${d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}`; };
  const rid = () => (root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const LS = {
    get(k, d) { try { const v = root.localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { root.localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  };

  /* ---------- Yazı tipleri, boyutlar, renkler ---------- */
  const FONTS = ['Calibri', 'Cambria', 'Arial', 'Times New Roman', 'Georgia', 'Garamond', 'Segoe UI', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Courier New', 'Consolas'];
  const FONT_MAP = new Map(FONTS.map((f) => [f.toLowerCase(), f]));
  const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];
  const SIZE_ATTR = { 1: 8, 2: 10, 3: 12, 4: 14, 5: 18, 6: 24, 7: 36 };
  const TEXT_COLORS = ['000000', '262626', '595959', '7F7F7F', 'A6A6A6', 'D9D9D9', 'FFFFFF', '16202F', '1E3A5F', '1D4ED8',
    '2563EB', '0284C7', '0F766E', '15803D', '4D7C0F', 'A16207', 'C2410C', 'C53030', 'BE185D', '7C3AED',
    '93C5FD', '99F6E4', 'BBF7D0', 'FDE68A', 'FED7AA', 'FECACA', 'FBCFE8', 'DDD6FE', 'E2E8F0', 'F1F5F9'];
  const HL_COLORS = ['FFF59D', 'FFE082', 'FFCC80', 'C5E1A5', 'A5D6A7', '80DEEA', '90CAF9', 'B39DDB', 'F48FB1', 'EF9A9A', 'E0E0E0', 'FFFF00', '00FF00', '00FFFF', 'FF00FF'];
  const CELL_COLORS = ['EEF2F7', 'E2E8F0', 'DBEAFE', 'DCFCE7', 'FEF9C3', 'FFEDD5', 'FEE2E2', 'F3E8FF', 'CCFBF1', 'F1F5F9', 'FFFFFF', 'D9D9D9'];
  const SPECIAL = ['°', '±', '×', '÷', '≈', '≠', '≤', '≥', '∞', 'µ', 'Å', '‰', '§', '©', '®', '™', '€', '£', '→', '←', '↔', '⇌', '↑', '↓',
    'α', 'β', 'γ', 'δ', 'Δ', 'ε', 'λ', 'μ', 'π', 'σ', 'Σ', 'τ', 'φ', 'ω', 'Ω', '½', '¼', '¾', '²', '³', '₂', '₃', '₄', '·', '•', '…', '–', '—', '✓', '✗', '☐', '☒'];
  const SENT_COLOR = '#010203'; // "Otomatik" renk için geçici işaret
  const cssFont = (f) => `'${f}'`;
  function fontOf(v) {
    for (const part of String(v || '').split(',')) {
      const k = part.trim().replace(/^['"]|['"]$/g, '').toLowerCase();
      if (FONT_MAP.has(k)) return FONT_MAP.get(k);
    }
    return '';
  }
  function ptOf(v) {
    const m = String(v || '').trim().match(/^([\d.]+)(pt|px)$/i);
    if (!m) return 0;
    let n = parseFloat(m[1]);
    if (m[2].toLowerCase() === 'px') n *= 0.75;
    n = Math.round(n * 2) / 2;
    return n >= 6 && n <= 96 ? n : 0;
  }
  let colorCtx = null;
  function toHex(v) {
    if (!v || typeof v !== 'string') return null;
    const s = v.trim().toLowerCase();
    if (!s || s === 'transparent' || s === 'inherit' || s === 'initial' || s === 'currentcolor') return null;
    let m = s.match(/^#([0-9a-f]{3})$/);
    if (m) return `#${m[1].split('').map((c) => c + c).join('')}`;
    if (/^#[0-9a-f]{6}$/.test(s)) return s;
    m = s.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/);
    if (m) {
      if (m[4] !== undefined && parseFloat(m[4]) === 0) return null;
      return `#${[m[1], m[2], m[3]].map((x) => Math.max(0, Math.min(255, +x)).toString(16).padStart(2, '0')).join('')}`;
    }
    try {
      if (!colorCtx) colorCtx = D().createElement('canvas').getContext('2d');
      colorCtx.fillStyle = '#000000';
      colorCtx.fillStyle = s;
      const out = colorCtx.fillStyle;
      return /^#[0-9a-f]{6}$/.test(out) ? out : toHexRgb(out);
    } catch { return null; }
  }
  const toHexRgb = (s) => { const m = String(s).match(/^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/); if (!m || (m[4] !== undefined && +m[4] === 0)) return null; return `#${[m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('')}`; };
  const lineOf = (v) => { const s = String(v || '').trim(); let n = 0; if (/^[\d.]+$/.test(s)) n = parseFloat(s); else if (/^[\d.]+%$/.test(s)) n = parseFloat(s) / 100; return n >= 0.8 && n <= 4 ? Math.round(n * 100) / 100 : 0; };
  const indOf = (v) => { const p = ptOf(v); const m = String(v || '').match(/^([\d.]+)pt$/i); const n = m ? parseFloat(m[1]) : p; return n > 0 && n <= 300 ? Math.round(n) : 0; };

  /* ---------- Beyaz liste temizleyici ---------- */
  const ALLOWED = new Set(['P', 'H1', 'H2', 'H3', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL', 'SUB', 'SUP', 'BR', 'UL', 'OL', 'LI',
    'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'HR', 'IMG', 'FIGURE', 'FIGCAPTION', 'BLOCKQUOTE', 'CODE', 'SPAN', 'FONT', 'MARK']);
  const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'TITLE', 'HEAD', 'NOSCRIPT', 'TEMPLATE',
    'SVG', 'MATH', 'CANVAS', 'VIDEO', 'AUDIO', 'SOURCE', 'TRACK', 'FORM', 'INPUT', 'BUTTON', 'SELECT', 'OPTION', 'TEXTAREA',
    'FRAME', 'FRAMESET', 'BASE', 'DIALOG', 'PICTURE', 'MAP', 'AREA', 'APPLET', 'PORTAL']);
  const CONTAINERS = new Set(['DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE', 'NAV', 'CENTER', 'ADDRESS']);
  const BLOCKS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'TABLE', 'HR', 'FIGURE', 'BLOCKQUOTE', 'PRE', ...CONTAINERS]);
  const CLASSES = new Set(['rp-head', 'rp-sign', 'rp-kv', 'rp-grid', 'rp-figs', 'rp-fig', 'rp-cap', 'rp-muted', 'rp-meta', 'rp-logo', 'rp-ghs', 'rp-note',
    'rp-pagebreak', 'rp-noborder', 'rp-toc', 'rp-toc-title', 'rp-toc-1', 'rp-toc-2', 'rp-toc-3', 'rp-slot']);
  const IMG_SRC = /^data:image\/(png|jpeg|jpg|gif|webp|svg\+xml)(;base64)?,/i;
  const MAX_IMG = 12 * 1024 * 1024; // tek resim (veri URI) üst sınırı
  const ALIGNABLE = /^(P|H1|H2|H3|TD|TH|LI|BLOCKQUOTE|FIGCAPTION)$/;
  const INDENTABLE = /^(P|H1|H2|H3|BLOCKQUOTE)$/;
  const LINEABLE = /^(P|H1|H2|H3|LI|BLOCKQUOTE|TD|TH)$/;

  // Olay öznitelikleri (onclick=…) ayrıştırılmadan önce etiketlerden ayıklanır: çalışmazlar (CSP engeller ve
  // aşağıdaki beyaz liste zaten atar) ama ayrıştırıcı her biri için konsola güvenlik uyarısı yazar.
  const stripHandlers = (s) => s.replace(/<[a-zA-Z][^>]*>/g, (tag) => tag.replace(/[\s/]+on[a-z-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+)?/gi, ' '));
  function sanitize(html) {
    const src = new DOMParser().parseFromString(`<!doctype html><body>${stripHandlers(String(html || ''))}</body>`, 'text/html').body;
    const out = D().createElement('div');
    copyChildren(src, out, 0);
    return out.innerHTML.replace(/^(\s*<p><br><\/p>)+/, '').trim();
  }
  const hasBlockChild = (n) => [...n.children].some((c) => BLOCKS.has(c.tagName));
  // Satır içi biçim: yazı tipi, boyut (pt), renk, vurgu
  function inlineStyle(n, tag) {
    const st = {};
    const s = n.style || {};
    if (tag === 'FONT') {
      const face = fontOf(n.getAttribute('face'));
      if (face) st.fontFamily = cssFont(face);
      const c = toHex(n.getAttribute('color'));
      if (c && c !== SENT_COLOR) st.color = c;
      const sz = SIZE_ATTR[n.getAttribute('size')];
      if (sz) st.fontSize = `${sz}pt`;
    }
    if (tag === 'MARK') st.backgroundColor = '#fff59d';
    const ff = fontOf(s.fontFamily);
    if (ff) st.fontFamily = cssFont(ff);
    const pt = ptOf(s.fontSize);
    if (pt) st.fontSize = `${pt}pt`;
    const c = toHex(s.color);
    if (c && c !== SENT_COLOR) st.color = c;
    const bg = toHex(s.backgroundColor);
    if (bg) st.backgroundColor = bg;
    return st;
  }
  function copyChildren(from, to, depth) {
    if (depth > 48) return;
    for (const n of [...from.childNodes]) {
      if (n.nodeType === 3) { to.appendChild(D().createTextNode(n.data)); continue; }
      if (n.nodeType !== 1) continue; // yorumlar, işlem talimatları
      let tag = n.tagName.toUpperCase();
      if (tag.includes(':')) { copyChildren(n, to, depth + 1); continue; } // Word'den gelen o:p gibi etiketler
      if (DROP.has(tag)) continue;
      if (CONTAINERS.has(tag)) {
        if (hasBlockChild(n) || to.tagName === 'LI' || to.tagName === 'TD' || to.tagName === 'TH') { copyChildren(n, to, depth + 1); continue; }
        tag = 'P';
      }
      if (/^H[4-6]$/.test(tag)) tag = 'H3';
      if (tag === 'PRE') tag = 'P';
      if (!ALLOWED.has(tag)) { copyChildren(n, to, depth + 1); continue; } // a, label… : metin kalır
      let el;
      if (tag === 'IMG') {
        const s = (n.getAttribute('src') || '').trim();
        if (!IMG_SRC.test(s) || s.length > MAX_IMG) continue;
        el = D().createElement('img');
        el.setAttribute('src', s);
        const alt = n.getAttribute('alt');
        if (alt) el.setAttribute('alt', alt.slice(0, 200));
        const w = parseInt(n.getAttribute('width'), 10);
        if (w > 0 && w <= 2400) el.setAttribute('width', String(w));
      } else if (tag === 'SPAN' || tag === 'FONT' || tag === 'MARK') {
        el = D().createElement('span');
        const st = inlineStyle(n, tag);
        for (const [k, v] of Object.entries(st)) el.style[k] = v;
      } else {
        const name = { STRONG: 'b', EM: 'i', STRIKE: 's', DEL: 's' }[tag] || tag.toLowerCase();
        el = D().createElement(name);
        if (tag === 'TD' || tag === 'TH') {
          for (const a of ['colspan', 'rowspan']) {
            const v = parseInt(n.getAttribute(a), 10);
            if (v > 1 && v <= 20) el.setAttribute(a, String(v));
          }
          const bg = toHex(n.style && n.style.backgroundColor);
          if (bg) el.style.backgroundColor = bg;
        }
        const s = n.style || {};
        if (ALIGNABLE.test(tag)) {
          const ta = s.textAlign || n.getAttribute('align');
          if (ta && /^(left|center|right|justify)$/.test(ta)) el.style.textAlign = ta;
        }
        if (INDENTABLE.test(tag)) { const ind = indOf(s.marginLeft); if (ind) el.style.marginLeft = `${ind}pt`; }
        if (LINEABLE.test(tag)) { const lh = lineOf(s.lineHeight); if (lh) el.style.lineHeight = String(lh); }
      }
      const cls = (n.getAttribute('class') || '').split(/\s+/).filter((c) => CLASSES.has(c));
      if (cls.length) el.className = cls.join(' ');
      if (tag !== 'IMG' && tag !== 'BR' && tag !== 'HR') copyChildren(n, el, depth + 1);
      if (el.tagName === 'SPAN' && !el.className && !el.getAttribute('style')) { while (el.firstChild) to.appendChild(el.firstChild); continue; }
      // Tablo bölümleri doğru yere: tr doğrudan table altına gelirse tbody içine
      if (tag === 'TR' && to.tagName === 'TABLE') {
        let tb = to.lastElementChild && to.lastElementChild.tagName === 'TBODY' ? to.lastElementChild : null;
        if (!tb) { tb = D().createElement('tbody'); to.appendChild(tb); }
        tb.appendChild(el);
        continue;
      }
      to.appendChild(el);
    }
  }

  /* ---------- Rapor modeli ---------- */
  const STATUS = { taslak: ['Taslak', 'Draft'], incelemede: ['İncelemede', 'In review'], onaylandı: ['Onaylandı', 'Approved'], arşiv: ['Arşiv', 'Archived'] };
  const statusText = (s) => { const v = STATUS[s] || STATUS.taslak; return isEn() ? v[1] : v[0]; };
  const ORIENTS = new Set(['portrait', 'landscape']);
  const MARGINS = { narrow: 12.7, normal: 18, wide: 25.4 }; // mm (PDF ve ekranda), Word: 720 / 1134 / 1440 twip
  const MAX_VERSIONS = 15;
  const MAX_VERSION_CHARS = 6 * 1024 * 1024;
  const userName = () => (M3D.project && M3D.project.userName ? M3D.project.userName() : '') || '';

  function newReport(f = {}) {
    const now = new Date().toISOString();
    return {
      id: rid(), name: f.name || T('Rapor', 'Report'), template: f.template || '', html: f.html || '',
      created: now, updated: now, status: 'taslak', rev: '00', author: userName(), subject: '', keywords: '', description: '',
      page: { orient: (f.page && f.page.orient) || 'portrait', margin: (f.page && f.page.margin) || 'normal' }, versions: [],
    };
  }
  function normalizeReport(r, i) {
    if (!r || typeof r !== 'object' || typeof r.html !== 'string') return null;
    const pg = r.page && typeof r.page === 'object' ? r.page : {};
    const versions = Array.isArray(r.versions) ? r.versions
      .filter((v) => v && typeof v.html === 'string' && typeof v.at === 'string')
      .slice(-MAX_VERSIONS)
      .map((v) => ({ at: v.at.slice(0, 40), by: str(v.by, 120), note: str(v.note, 200), rev: str(v.rev, 12), html: v.html })) : [];
    return {
      id: typeof r.id === 'string' && /^[\w-]{4,64}$/.test(r.id) ? r.id : rid(),
      name: str(r.name, 140).trim() || `${T('Rapor', 'Report')} ${i + 1}`,
      template: str(r.template, 40),
      html: sanitize(r.html),
      created: str(r.created, 40) || str(r.updated, 40) || new Date().toISOString(),
      updated: str(r.updated, 40) || new Date().toISOString(),
      status: STATUS[r.status] ? r.status : 'taslak',
      rev: str(r.rev, 12) || '00',
      author: str(r.author, 120), subject: str(r.subject, 250), keywords: str(r.keywords, 250), description: str(r.description, 1000),
      page: { orient: ORIENTS.has(pg.orient) ? pg.orient : 'portrait', margin: MARGINS[pg.margin] ? pg.margin : 'normal' },
      versions,
    };
  }
  const textOfHtml = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;| /g, ' ').replace(/\s+/g, ' ').trim();
  const htmlHasContent = (h) => !!textOfHtml(h) || /<(img|table|hr)\b/i.test(String(h || ''));

  /* ---------- Durum ---------- */
  let reports = [];
  let cur = null;
  let editor = null;
  let sheet = null;
  let savedRange = null;
  let wired = false;
  let dirtyTimer = 0;
  let sideTimer = 0;
  let lastChangeAt = 0;
  let lastSavedAt = null;
  let lastAutoAt = 0;
  let wasDirty = false;
  let saving = false;
  let pendingNote = '';
  let galleryToken = 0;
  let galleryCache = {};
  let sideMode = null;
  let painter = null;
  let selImg = null;
  let lastPt = 11;
  let lastColor = 'C53030';
  let lastHl = 'FFF59D';
  let lastCell = 'DBEAFE';
  let zoom = Math.max(50, Math.min(200, Number(LS.get('molview.report.zoom', 100)) || 100));
  let autosaveMin = [0, 1, 5, 10].includes(LS.get('molview.report.autosave', 0)) ? LS.get('molview.report.autosave', 0) : 0;
  let ribbonTab = LS.get('molview.report.tab', 'home');
  const find = { q: '', ranges: [], i: -1, cs: false };

  const editing = () => !!(cur && pane && pane.dataset.mode === 'edit');
  const plainText = () => (editor ? editor.innerText.replace(/ /g, ' ').trim() : '');
  const editorHasContent = () => !!editor && (plainText().length > 0 || !!editor.querySelector('img, table, hr'));
  const projectState = () => (M3D.project && M3D.project.state) || {};
  const linked = () => { const s = projectState(); return !!(s.id || s.path); };
  const inWorkspace = () => !!projectState().id;

  function flush() {
    if (cur && editor && editing()) cur.html = editor.innerHTML;
  }

  function changed() {
    if (cur) cur.updated = new Date().toISOString();
    lastChangeAt = Date.now();
    clearTimeout(dirtyTimer);
    dirtyTimer = setTimeout(() => {
      if (M3D.project && M3D.project.markDirty) M3D.project.markDirty();
      syncStatus();
    }, 120);
    if (sideMode === 'nav' || sideMode === 'stats') {
      clearTimeout(sideTimer);
      sideTimer = setTimeout(() => renderSide(), 400);
    }
  }
  const touched = () => { if (M3D.project && M3D.project.markDirty) M3D.project.markDirty(); syncStatus(); };

  /* ---------- Seçim (caret) yönetimi ---------- */
  function rememberRange() {
    const sel = W().getSelection();
    if (!sel || !sel.rangeCount || !editor) return;
    const r = sel.getRangeAt(0);
    if (editor.contains(r.commonAncestorContainer)) savedRange = r.cloneRange();
  }
  function restoreRange() {
    editor.focus({ preventScroll: true });
    const sel = W().getSelection();
    if (savedRange && editor.contains(savedRange.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRange);
      return;
    }
    const r = D().createRange();
    r.selectNodeContents(editor);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
  }
  const selRange = () => { const s = W().getSelection(); return s && s.rangeCount && editor && editor.contains(s.getRangeAt(0).commonAncestorContainer) ? s.getRangeAt(0) : null; };
  function selectNode(n, contents = true) {
    const r = D().createRange();
    if (contents) r.selectNodeContents(n); else r.selectNode(n);
    const s = W().getSelection();
    s.removeAllRanges();
    s.addRange(r);
    rememberRange();
  }
  function exec(cmd, val = null) {
    restoreRange();
    try { D().execCommand(cmd, false, val); } catch { /* eski motor */ }
    normalizeFonts();
    rememberRange();
    changed();
  }
  function insertHTML(html) {
    restoreRange();
    D().execCommand('insertHTML', false, html);
    rememberRange();
    changed();
  }

  // execCommand'ın ürettiği <font> etiketleri temiz <span style> olur; seçim/imleç korunur
  function normalizeFonts() {
    if (!editor) return;
    const fonts = $$('font', editor);
    const bgSpans = $$('span[style]', editor).filter((s) => s.style.backgroundColor && !toHex(s.style.backgroundColor));
    if (!fonts.length && !bgSpans.length) return;
    const sel = W().getSelection();
    const keep = sel && sel.rangeCount ? [sel.anchorNode, sel.anchorOffset, sel.focusNode, sel.focusOffset] : null;
    const made = [];
    const strip = (el, prop) => {
      for (const s of $$('span[style]', el)) {
        s.style[prop] = '';
        if (!s.getAttribute('style') || !s.getAttribute('style').trim()) { s.removeAttribute('style'); if (!s.className) s.replaceWith(...s.childNodes); }
      }
    };
    for (const f of fonts) {
      const span = D().createElement('span');
      const face = fontOf(f.getAttribute('face'));
      if (face) { span.style.fontFamily = cssFont(face); strip(f, 'fontFamily'); }
      const colAttr = f.getAttribute('color');
      if (colAttr) {
        const c = toHex(colAttr);
        strip(f, 'color');
        if (c && c !== SENT_COLOR) span.style.color = c;
      }
      const size = f.getAttribute('size');
      if (size) {
        const pt = size === '7' ? lastPt : SIZE_ATTR[size];
        if (pt) { span.style.fontSize = `${pt}pt`; strip(f, 'fontSize'); }
      }
      const bg = f.style && f.style.backgroundColor;
      if (bg) { const h = toHex(bg); strip(f, 'backgroundColor'); if (h) span.style.backgroundColor = h; }
      const kids = [...f.childNodes];
      if (span.getAttribute('style')) { span.append(...kids); f.replaceWith(span); made.push(span); } else f.replaceWith(...kids);
    }
    for (const s of bgSpans) {
      if (!s.isConnected) continue;
      s.style.backgroundColor = '';
      strip(s, 'backgroundColor');
      if (!s.getAttribute('style') || !s.getAttribute('style').trim()) { s.removeAttribute('style'); if (!s.className) s.replaceWith(...s.childNodes); }
    }
    // Aynı biçimdeki iç içe span'ler sadeleşir
    for (const s of $$('span > span:only-child', editor)) {
      const p = s.parentElement;
      if (p.childNodes.length === 1 && !s.className && !p.className) {
        for (const k of ['fontFamily', 'fontSize', 'color', 'backgroundColor']) if (s.style[k]) p.style[k] = s.style[k];
        s.replaceWith(...s.childNodes);
      }
    }
    try {
      if (keep && keep[0] && keep[0].isConnected && keep[2] && keep[2].isConnected) sel.setBaseAndExtent(keep[0], keep[1], keep[2], keep[3]);
      else if (made.length) { const r = D().createRange(); r.setStartBefore(made[0]); r.setEndAfter(made[made.length - 1]); sel.removeAllRanges(); sel.addRange(r); }
    } catch { /* seçim geri yüklenemedi */ }
  }

  function blockOf(n) {
    while (n && n !== editor) {
      if (n.nodeType === 1 && /^(P|H1|H2|H3|LI|TD|TH|FIGCAPTION|BLOCKQUOTE)$/.test(n.tagName)) return n;
      n = n.parentNode;
    }
    return null;
  }
  function currentBlock() { const r = selRange(); return r ? blockOf(r.startContainer) : null; }
  function currentCell() {
    let n = selRange() ? selRange().startContainer : (savedRange && savedRange.startContainer);
    while (n && n !== editor) {
      if (n.nodeType === 1 && (n.tagName === 'TD' || n.tagName === 'TH')) return n;
      n = n.parentNode;
    }
    return null;
  }
  // Seçimin dokunduğu bloklar (paragraf, başlık, liste öğesi, hücre)
  function blocksInSel() {
    restoreRange();
    let r = selRange();
    if (!r) return [];
    if (!blockOf(r.startContainer)) { D().execCommand('formatBlock', false, '<p>'); r = selRange(); if (!r) return []; }
    const set = new Set();
    const add = (n) => { const b = blockOf(n); if (b) set.add(b); };
    add(r.startContainer);
    add(r.endContainer);
    if (!r.collapsed) {
      for (const b of $$('p, h1, h2, h3, li, blockquote, td, th, figcaption', editor)) {
        if (r.intersectsNode(b) && !b.querySelector('p, h1, h2, h3, li, blockquote')) set.add(b);
      }
    }
    return [...set];
  }
  function textNodesIn(r) {
    const c = r.commonAncestorContainer;
    if (c.nodeType === 3) return [c];
    const out = [];
    const w = D().createTreeWalker(c, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) if (r.intersectsNode(n) && n.data.length) out.push(n);
    return out;
  }

  /* ---------- Biçim komutları ---------- */
  function applyFont(face) { if (!FONT_MAP.has(String(face).toLowerCase())) return; exec('fontName', face); }
  function applySize(pt) {
    pt = Math.max(6, Math.min(96, Number(pt) || 11));
    lastPt = pt;
    exec('fontSize', '7');
  }
  function currentPt() {
    const r = selRange() || savedRange;
    let el = r ? r.startContainer : null;
    if (el && el.nodeType === 3) el = el.parentElement;
    if (!el || !editor.contains(el)) return 11;
    return Math.round(parseFloat(W().getComputedStyle(el).fontSize) * 0.75 * 2) / 2 || 11;
  }
  function growFont(dir) {
    const p = currentPt();
    const next = dir > 0 ? SIZES.find((s) => s > p + 0.01) || 96 : [...SIZES].reverse().find((s) => s < p - 0.01) || 6;
    applySize(next);
  }
  function applyColor(hex) {
    if (hex) lastColor = hex.replace('#', '').toUpperCase();
    exec('foreColor', hex ? `#${hex.replace('#', '')}` : SENT_COLOR);
    syncColorBars();
  }
  function applyHighlight(hex) {
    if (hex) lastHl = hex.replace('#', '').toUpperCase();
    restoreRange();
    try { D().execCommand('styleWithCSS', false, true); D().execCommand('hiliteColor', false, hex ? `#${hex.replace('#', '')}` : 'transparent'); } catch { /* yoksay */ }
    try { D().execCommand('styleWithCSS', false, false); } catch { /* yoksay */ }
    normalizeFonts();
    rememberRange();
    changed();
    syncColorBars();
  }
  function changeCase(kind) {
    restoreRange();
    const r = selRange();
    if (!r || r.collapsed) { toast(T('Önce metni seçin.', 'Select some text first.')); return; }
    const loc = caseLoc();
    const nodes = textNodesIn(r);
    if (!nodes.length) return;
    const s0 = nodes[0] === r.startContainer ? r.startOffset : 0;
    const last = nodes[nodes.length - 1];
    const e0 = last === r.endContainer ? r.endOffset : last.data.length;
    let start = true;
    for (const n of nodes) {
      const s = n === r.startContainer ? r.startOffset : 0;
      const e = n === r.endContainer ? r.endOffset : n.data.length;
      const part = n.data.slice(s, e);
      let out;
      if (kind === 'upper') out = part.toLocaleUpperCase(loc);
      else if (kind === 'lower') out = part.toLocaleLowerCase(loc);
      else if (kind === 'title') out = part.toLocaleLowerCase(loc).replace(/(^|[\s\-(“"'])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase(loc));
      else {
        out = '';
        for (const ch of part.toLocaleLowerCase(loc)) {
          if (start && /\p{L}/u.test(ch)) { out += ch.toLocaleUpperCase(loc); start = false; } else { out += ch; if (/[.!?]/.test(ch)) start = true; }
        }
      }
      if (out.length !== part.length) out = part; // konumlar korunur (nadir harf dönüşümleri)
      n.data = n.data.slice(0, s) + out + n.data.slice(e);
    }
    const nr = D().createRange();
    nr.setStart(nodes[0], s0);
    nr.setEnd(last, e0);
    const sel = W().getSelection();
    sel.removeAllRanges();
    sel.addRange(nr);
    rememberRange();
    changed();
  }
  function setAlign(a) {
    const bl = blocksInSel();
    for (const b of bl) b.style.textAlign = a === 'left' ? '' : a;
    if (selImg && selImg.isConnected) { const b = blockOf(selImg); if (b) b.style.textAlign = a === 'left' ? '' : a; }
    for (const b of bl) if (!b.getAttribute('style')) b.removeAttribute('style');
    rememberRange();
    changed();
    syncToolbar();
  }
  function setLine(v) {
    for (const b of blocksInSel()) { b.style.lineHeight = v && v !== 1.15 ? String(v) : ''; if (!b.getAttribute('style')) b.removeAttribute('style'); }
    rememberRange();
    changed();
  }
  function indent(dir) {
    const b = currentBlock();
    if (b && b.tagName === 'LI') { exec(dir > 0 ? 'indent' : 'outdent'); return; }
    for (const bl of blocksInSel()) {
      if (!INDENTABLE.test(bl.tagName)) continue;
      const v = Math.max(0, Math.min(216, (indOf(bl.style.marginLeft) || 0) + dir * 36));
      bl.style.marginLeft = v ? `${v}pt` : '';
      if (!bl.getAttribute('style')) bl.removeAttribute('style');
    }
    rememberRange();
    changed();
  }
  function setStyle(tag) {
    exec('formatBlock', `<${tag}>`);
    syncToolbar();
  }
  function clearFormat() {
    exec('removeFormat');
    for (const b of blocksInSel()) { b.removeAttribute('style'); }
    exec('unlink');
    syncToolbar();
  }
  function startPainter() {
    restoreRange();
    const r = selRange();
    let el = r ? r.startContainer : null;
    if (el && el.nodeType === 3) el = el.parentElement;
    if (!el) return;
    const cs = W().getComputedStyle(el);
    const st = (c) => { try { return D().queryCommandState(c); } catch { return false; } };
    let bg = null;
    for (let n = el; n && n !== editor; n = n.parentElement) { const h = toHex(n.style && n.style.backgroundColor); if (h && n.tagName === 'SPAN') { bg = h; break; } }
    painter = { bold: st('bold'), italic: st('italic'), underline: st('underline'), strikeThrough: st('strikeThrough'), font: fontOf(cs.fontFamily), pt: Math.round(parseFloat(cs.fontSize) * 0.75 * 2) / 2, color: toHex(cs.color), bg };
    pane.classList.add('is-painting');
    syncToolbar();
    toast(T('Biçim kopyalandı: uygulamak istediğiniz metni seçin.', 'Format copied: select the text to apply it to.'));
  }
  function applyPainter() {
    const p = painter;
    painter = null;
    pane.classList.remove('is-painting');
    rememberRange();
    for (const c of ['bold', 'italic', 'underline', 'strikeThrough']) {
      let on = false;
      try { on = D().queryCommandState(c); } catch { on = false; }
      if (on !== p[c]) exec(c);
    }
    if (p.font) exec('fontName', p.font);
    if (p.pt) { lastPt = p.pt; exec('fontSize', '7'); }
    exec('foreColor', p.color && p.color !== '#16202f' ? p.color : SENT_COLOR);
    if (p.bg) applyHighlight(p.bg); else applyHighlight(null);
    syncToolbar();
  }
  async function paste() {
    restoreRange();
    const desktop = root.desktop;
    try {
      if (desktop && desktop.paste) { await desktop.paste(pane.ownerDocument === root.document ? null : 'report'); return; }
      const t = await W().navigator.clipboard.readText();
      if (t) { D().execCommand('insertText', false, t); changed(); }
    } catch { toast(T('Pano okunamadı: Ctrl+V ile yapıştırın.', 'Could not read the clipboard: paste with Ctrl+V.'), 'error'); }
  }

  /* ---------- Tablo işlemleri ---------- */
  function tableHTML(rows, cols) {
    rows = Math.max(1, Math.min(30, rows));
    cols = Math.max(1, Math.min(12, cols));
    const head = `<tr>${'<th><br></th>'.repeat(cols)}</tr>`;
    const body = `<tr>${'<td><br></td>'.repeat(cols)}</tr>`.repeat(Math.max(0, rows - 1));
    return `<table class="rp-grid"><tbody>${head}${body}</tbody></table><p><br></p>`;
  }
  function tableOp(op) {
    const cell = currentCell();
    if (!cell) { toast(T('Önce tablodaki bir hücreye tıklayın.', 'Click a table cell first.'), 'error'); return; }
    const row = cell.parentElement;
    const table = cell.closest('table');
    const idx = [...row.children].indexOf(cell);
    let caretTo = null; // değiştirilen hücre imleci taşıyorsa imleç yenisine geçer
    const newRow = () => {
      const r = D().createElement('tr');
      for (let i = 0; i < row.children.length; i++) {
        const c = D().createElement('td');
        const span = row.children[i].getAttribute('colspan');
        if (span) c.setAttribute('colspan', span);
        c.innerHTML = '<br>';
        r.appendChild(c);
      }
      return r;
    };
    const addCol = (after) => {
      for (const tr of table.querySelectorAll('tr')) {
        const ref = tr.children[Math.min(idx, tr.children.length - 1)];
        const c = D().createElement(ref && ref.tagName === 'TH' ? 'th' : 'td');
        c.innerHTML = '<br>';
        if (!ref) tr.appendChild(c); else if (after) ref.after(c); else ref.before(c);
      }
    };
    switch (op) {
      case 'rowAbove': row.before(newRow()); break;
      case 'rowBelow': row.after(newRow()); break;
      case 'colLeft': addCol(false); break;
      case 'colRight': addCol(true); break;
      case 'delRow': if (table.querySelectorAll('tr').length <= 1) removeTable(table); else row.remove(); break;
      case 'delCol': {
        const rows = [...table.querySelectorAll('tr')];
        if (rows.every((tr) => tr.children.length <= 1)) removeTable(table);
        else for (const tr of rows) { const c = tr.children[Math.min(idx, tr.children.length - 1)]; if (c && tr.children.length > 1) c.remove(); }
        break;
      }
      case 'delTable': removeTable(table); break;
      case 'merge': {
        const next = cell.nextElementSibling;
        if (!next) { toast(T('Sağda birleştirilecek hücre yok.', 'There is no cell to the right to merge.')); return; }
        const span = (parseInt(cell.getAttribute('colspan'), 10) || 1) + (parseInt(next.getAttribute('colspan'), 10) || 1);
        if (next.textContent.trim() || next.querySelector('img')) { if (cell.textContent.trim()) cell.appendChild(D().createElement('br')); cell.append(...next.childNodes); }
        next.remove();
        cell.setAttribute('colspan', String(Math.min(20, span)));
        break;
      }
      case 'split': {
        const span = parseInt(cell.getAttribute('colspan'), 10) || 1;
        if (span < 2) { toast(T('Bu hücre birleştirilmiş değil.', 'This cell is not merged.')); return; }
        if (span === 2) cell.removeAttribute('colspan'); else cell.setAttribute('colspan', String(span - 1));
        const c = D().createElement(cell.tagName.toLowerCase());
        c.innerHTML = '<br>';
        cell.after(c);
        break;
      }
      case 'headerRow': {
        const first = table.querySelector('tr');
        const allTh = [...first.children].every((c) => c.tagName === 'TH');
        for (const c of [...first.children]) {
          const n = D().createElement(allTh ? 'td' : 'th');
          for (const a of c.attributes) n.setAttribute(a.name, a.value);
          n.append(...c.childNodes);
          c.replaceWith(n);
          if (c === cell) caretTo = n;
        }
        break;
      }
      case 'borders': table.classList.toggle('rp-noborder'); break;
      default: return;
    }
    savedRange = null;
    if (caretTo && caretTo.isConnected) { editor.focus({ preventScroll: true }); const r = D().createRange(); r.selectNodeContents(caretTo); r.collapse(true); const sel = W().getSelection(); sel.removeAllRanges(); sel.addRange(r); rememberRange(); }
    changed();
    syncToolbar();
  }
  function removeTable(table) {
    const p = D().createElement('p');
    p.innerHTML = '<br>';
    table.replaceWith(p);
    selectNode(p);
  }
  function cellColor(hex) {
    const cell = currentCell();
    if (!cell) { toast(T('Önce tablodaki bir hücreye tıklayın.', 'Click a table cell first.'), 'error'); return; }
    if (hex) lastCell = hex.replace('#', '').toUpperCase();
    const r = selRange();
    const table = cell.closest('table');
    const cells = r && !r.collapsed ? $$('td, th', table).filter((c) => r.intersectsNode(c)) : [cell];
    for (const c of cells.length ? cells : [cell]) { c.style.backgroundColor = hex ? `#${hex.replace('#', '')}` : ''; if (!c.getAttribute('style')) c.removeAttribute('style'); }
    changed();
    syncColorBars();
  }

  /* ---------- Resim ---------- */
  function contentPx() {
    const p = (cur && cur.page) || {};
    const w = p.orient === 'landscape' ? 297 : 210;
    return Math.round(((w - 2 * (MARGINS[p.margin] || MARGINS.normal)) / 25.4) * 96);
  }
  function selectImage(img) {
    if (selImg && selImg !== img) selImg.classList.remove('rp-img-sel');
    selImg = img && img.isConnected ? img : null;
    if (selImg) selImg.classList.add('rp-img-sel');
    const tab = $('[data-tab="img"]', pane);
    if (tab) tab.hidden = !selImg;
    if (!selImg && ribbonTab === 'img') showTab('home');
    syncToolbar();
  }
  function imgOp(op, arg) {
    const img = selImg;
    if (!img || !img.isConnected) { toast(T('Önce bir resme tıklayın.', 'Click an image first.')); return; }
    const max = contentPx();
    const curW = parseInt(img.getAttribute('width'), 10) || Math.round(img.getBoundingClientRect().width / (zoom / 100)) || max;
    if (op === 'width') img.setAttribute('width', String(Math.max(24, Math.round((max * arg) / 100))));
    else if (op === 'grow') img.setAttribute('width', String(Math.max(24, Math.min(max, Math.round(curW * (arg > 0 ? 1.1 : 0.9))))));
    else if (op === 'delete') { const p = img.closest('figure'); (p && p.querySelectorAll('img').length === 1 ? p : img).remove(); selectImage(null); }
    else if (op === 'align') {
      let b = blockOf(img);
      if (!b) { const p = D().createElement('p'); img.before(p); p.appendChild(img); b = p; }
      b.style.textAlign = arg === 'left' ? '' : arg;
      if (!b.getAttribute('style')) b.removeAttribute('style');
    }
    changed();
  }
  function pickImage() {
    rememberRange();
    const inp = D().createElement('input');
    inp.type = 'file';
    inp.accept = 'image/png,image/jpeg,image/gif,image/webp';
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      if (f.size > 25 * 1024 * 1024) { toast(T('Resim çok büyük (en çok 25 MB).', 'The image is too large (max 25 MB).'), 'error'); return; }
      try {
        const url = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(f); });
        const img = new Image();
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
        const k = Math.min(1, 1600 / Math.max(img.width, img.height));
        let src = url;
        if (k < 1 || !/^data:image\/(png|jpeg)/.test(url)) {
          const c = D().createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * k));
          c.height = Math.max(1, Math.round(img.height * k));
          const g = c.getContext('2d');
          if (/jpe?g/.test(f.type)) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
          g.drawImage(img, 0, 0, c.width, c.height);
          src = /jpe?g/.test(f.type) ? c.toDataURL('image/jpeg', 0.9) : c.toDataURL('image/png');
        }
        const w = Math.min(contentPx(), Math.round(img.width * k), 600);
        insertHTML(`<p><img src="${src}" alt="${esc(f.name.replace(/\.[^.]+$/, '').slice(0, 120))}" width="${w}"></p><p><br></p>`);
      } catch { toast(T('Resim okunamadı.', 'Could not read the image.'), 'error'); }
    });
    inp.click();
  }

  /* ---------- Ekleme blokları ---------- */
  const cell = (v) => (v == null || v === '' ? '<br>' : v);
  async function ctxOf() {
    const ctx = M3D.project && M3D.project.reportContext ? await M3D.project.reportContext() : { company: {}, meta: {}, props: [] };
    ctx.rev = cur ? cur.rev || '00' : '00';
    return ctx;
  }

  function headerBlock(ctx, title) {
    const c = ctx.company || {};
    const m = ctx.meta || {};
    const logo = c.logo && IMG_SRC.test(c.logo) ? `<img src="${esc(c.logo)}" alt="" width="150">` : '';
    const co = [logo, c.name ? `<b>${esc(c.name)}</b>` : '', c.addr ? `<span class="rp-muted">${esc(c.addr)}</span>` : ''].filter(Boolean).join('<br>');
    const sub = [m.substance || ctx.title, m.cas ? `CAS ${m.cas}` : '', m.code].filter(Boolean).map(esc).join(' · ');
    return `${co ? `<p class="rp-logo">${co}</p>` : ''}<table class="rp-head"><tbody>
<tr><th>${T('Belge no', 'Document no')}</th><td>${cell(esc(ctx.docNo))}</td><th>${T('Revizyon', 'Revision')}</th><td>${esc(ctx.rev || '00')}</td></tr>
<tr><th>${T('Tarih', 'Date')}</th><td>${esc(today())}</td><th>${T('Durum', 'Status')}</th><td>${esc(statusText(m.status))}</td></tr>
<tr><th>${T('Hazırlayan', 'Prepared by')}</th><td>${cell(esc(ctx.userName))}</td><th>${T('Proje', 'Project')}</th><td>${cell(esc(ctx.projectName))}</td></tr>
</tbody></table><h1>${esc(title)}</h1>${sub ? `<p class="rp-meta">${sub}</p>` : ''}`;
  }

  // Yapı görüntüleri bağlam başına bir kez hazırlanır (galeride dört şablon aynı görüntüyü kullanır)
  function figures(ctx) {
    if (!ctx.__fig) {
      ctx.__fig = (async () => {
        let shot = '';
        let f2 = '';
        try { shot = (await M3D.project.reportShot()) || ''; } catch { shot = ''; }
        try { f2 = (await M3D.project.reportFormula()) || ''; } catch { f2 = ''; }
        return { shot, f2 };
      })();
    }
    return ctx.__fig;
  }
  async function structureBlock(ctx) {
    if (!ctx.hasMol) return `<p class="rp-muted">${T('Açık bir yapı yok.', 'No structure is open.')}</p>`;
    const { shot, f2 } = await figures(ctx);
    const name = esc(ctx.title);
    const fig3 = shot ? `<img src="${shot}" alt="${name}" width="320">` : '';
    const fig2 = f2 ? `<img src="${f2}" alt="${name}" width="300">` : '';
    if (fig3 && fig2) {
      return `<table class="rp-figs"><tbody><tr><td>${fig3}</td><td>${fig2}</td></tr>
<tr><td class="rp-cap">${T('Şekil', 'Figure')}: ${name} — ${T('3B yapı', '3D structure')}</td><td class="rp-cap">${T('Şekil', 'Figure')}: ${name} — ${T('2B formül', '2D formula')}</td></tr></tbody></table><p><br></p>`;
    }
    const one = fig3 || fig2;
    if (!one) return '';
    return `<figure class="rp-fig">${one}<figcaption>${T('Şekil', 'Figure')}: ${name}</figcaption></figure><p><br></p>`;
  }

  function propsBlock(ctx) {
    if (!ctx.props || !ctx.props.length) return `<p class="rp-muted">${T('Özellik bilgisi yok.', 'No property data.')}</p>`;
    return `<table class="rp-kv"><tbody>${ctx.props.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${v}</td></tr>`).join('')}</tbody></table><p><br></p>`;
  }

  async function safetyBlock(ctx) {
    const s = ctx.safety;
    if (!s) return `<p class="rp-muted">${T('Bu madde için kayıtlı sınıflandırma bilgisi bulunamadı; değerlendirmeyi güvenlik bilgi formuna göre yapın.', 'No recorded classification was found for this substance; base the assessment on the safety data sheet.')}</p>`;
    let pics = [];
    try { pics = M3D.project.ghsImages ? await M3D.project.ghsImages(s.pics || []) : []; } catch { pics = []; }
    const rows = [];
    if (s.signal) rows.push([T('Uyarı kelimesi', 'Signal word'), `<b>${esc(s.signal)}</b>`]);
    if (s.h.length) rows.push([T('Zararlılık ifadeleri', 'Hazard statements'), s.h.map(([c, t]) => `<b>${esc(c)}</b> ${esc(t)}`).join('<br>')]);
    if (s.p.length) rows.push([T('Önlem ifadeleri', 'Precautionary statements'), s.p.map(([c, t]) => `<b>${esc(c)}</b> ${esc(t)}`).join('<br>')]);
    if (s.regs.length) rows.push([T('Mevzuat', 'Regulatory'), s.regs.map(esc).join('<br>')]);
    if (s.transport) rows.push([T('Taşıma', 'Transport'), esc(s.transport)]);
    if (s.classes.length) rows.push([T('Depolama sınıfı', 'Storage class'), s.classes.map(esc).join(', ')]);
    const ghs = pics.filter(Boolean).map((u, i) => `<img src="${u}" alt="${esc((s.pics || [])[i] || 'GHS')}" width="56">`).join(' ');
    return `${ghs ? `<p class="rp-ghs">${ghs}</p>` : ''}<table class="rp-kv"><tbody>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${v}</td></tr>`).join('')}</tbody></table><p><br></p>`;
  }

  function dossierBlock(ctx) {
    const m = ctx.meta || {};
    const rows = [
      [T('Proje adı', 'Project name'), ctx.projectName],
      [T('Belge no', 'Document no'), ctx.docNo],
      [T('Madde adı', 'Substance'), m.substance],
      [T('CAS numarası', 'CAS number'), m.cas],
      [T('Firma iç kodu', 'Internal code'), m.code],
      [T('Sorumlu', 'Responsible'), m.owner],
      [T('Durum', 'Status'), statusText(m.status)],
      [T('Etiketler', 'Tags'), (m.tags || []).join(', ')],
      [T('Açıklama', 'Description'), m.description],
    ];
    return `<table class="rp-kv"><tbody>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${cell(esc(v))}</td></tr>`).join('')}</tbody></table><p><br></p>`;
  }

  function signatureBlock(ctx) {
    const roles = [T('Hazırlayan', 'Prepared by'), T('Kontrol eden', 'Reviewed by'), T('Onaylayan', 'Approved by')];
    const nm = T('Ad soyad', 'Name');
    return `<table class="rp-sign"><tbody>
<tr>${roles.map((r) => `<th>${r}</th>`).join('')}</tr>
<tr><td>${nm}: ${esc(ctx.userName || '')}</td><td>${nm}:</td><td>${nm}:</td></tr>
<tr><td>${T('İmza', 'Signature')}:</td><td>${T('İmza', 'Signature')}:</td><td>${T('İmza', 'Signature')}:</td></tr>
<tr><td>${T('Tarih', 'Date')}:</td><td>${T('Tarih', 'Date')}:</td><td>${T('Tarih', 'Date')}:</td></tr>
</tbody></table><p><br></p>`;
  }

  // İçindekiler: belgedeki başlıklardan; varsa yerinde yenilenir
  function tocHTML() {
    const hs = $$('h1, h2, h3', editor).filter((h) => !h.closest('table') && h.textContent.trim());
    const items = hs.map((h) => `<li class="rp-toc-${h.tagName[1]}">${esc(h.textContent.trim())}</li>`).join('');
    return `<p class="rp-toc-title"><b>${T('İçindekiler', 'Contents')}</b></p><ul class="rp-toc">${items || `<li class="rp-toc-1">${T('Henüz başlık yok — Başlık 1–3 stillerini kullanın.', 'No headings yet — use the Heading 1–3 styles.')}</li>`}</ul>`;
  }
  function insertToc() {
    const old = $('ul.rp-toc', editor);
    if (old) {
      const title = old.previousElementSibling && old.previousElementSibling.classList.contains('rp-toc-title') ? old.previousElementSibling : null;
      const tmp = D().createElement('div');
      tmp.innerHTML = tocHTML();
      old.replaceWith(...tmp.childNodes);
      if (title) title.remove();
      changed();
      toast(T('İçindekiler güncellendi.', 'Table of contents updated.'));
      return;
    }
    insertHTML(`${tocHTML()}<p><br></p>`);
  }

  const ph = (tr, en) => `<p>[${T(tr, en)}]</p>`;
  const grid = (heads, rows) => `<table class="rp-grid"><tbody><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr>${`<tr>${heads.map(() => '<td><br></td>').join('')}</tr>`.repeat(rows)}</tbody></table><p><br></p>`;
  const kvEmpty = (keys, vals = {}) => `<table class="rp-kv"><tbody>${keys.map((k) => `<tr><th>${k}</th><td>${cell(esc(vals[k]))}</td></tr>`).join('')}</tbody></table><p><br></p>`;

  // Şablonlar: ad, açıklama ve içerik üreticisi (arayüz diline göre)
  // Hesap raporunun kurumsal kapağı ve imza alanı (madde adı hesabın kendisinden gelir)
  const calcFrame = (ctx) => ({
    header: (title) => headerBlock({ ...ctx, title: '', meta: { status: (ctx.meta || {}).status, code: (ctx.meta || {}).code } }, title),
    signature: () => signatureBlock(ctx),
  });

  const TEMPLATES = {
    analiz: {
      label: () => T('Analiz raporu', 'Analysis report'),
      desc: () => T('Amaç, numune, yöntem, sonuç tablosu, değerlendirme, imzalar', 'Purpose, sample, method, results table, assessment, signatures'),
      build: async (ctx) => [
        headerBlock(ctx, T('Analiz Raporu', 'Analysis Report')),
        `<h2>${T('1. Amaç ve kapsam', '1. Purpose and scope')}</h2>`, ph('Analizin amacını ve kapsamını yazın.', 'Describe the purpose and scope of the analysis.'),
        `<h2>${T('2. Numune bilgileri', '2. Sample information')}</h2>`,
        kvEmpty([T('Numune adı / kodu', 'Sample name / code'), T('Parti / lot no', 'Batch / lot no'), T('Numune alma tarihi', 'Sampling date'), T('Laboratuvara geliş tarihi', 'Date received'), T('Saklama koşulu', 'Storage condition')]),
        `<h2>${T('3. Madde ve yapı bilgileri', '3. Substance and structure')}</h2>`, await structureBlock(ctx), propsBlock(ctx),
        `<h2>${T('4. Yöntem', '4. Method')}</h2>`, ph('Yöntem / standart, cihaz ve ölçüm koşulları.', 'Method / standard, instrument and measurement conditions.'),
        `<h2>${T('5. Sonuçlar', '5. Results')}</h2>`,
        grid([T('Parametre', 'Parameter'), T('Sonuç', 'Result'), T('Birim', 'Unit'), T('Spesifikasyon', 'Specification'), T('Değerlendirme', 'Assessment')], 3),
        `<h2>${T('6. Değerlendirme ve sonuç', '6. Assessment and conclusion')}</h2>`, ph('Sonuçların yorumu ve varılan karar.', 'Interpretation of the results and the conclusion reached.'),
        signatureBlock(ctx),
      ].join(''),
    },
    arge: {
      label: () => T('Ar-Ge çalışma notu', 'R&D lab note'),
      desc: () => T('Amaç, yaklaşım, yapı, yapılanlar, gözlemler, sonraki adımlar', 'Aim, approach, structure, work done, observations, next steps'),
      build: async (ctx) => [
        headerBlock(ctx, T('Ar-Ge Çalışma Notu', 'R&D Lab Note')),
        `<h2>${T('Amaç', 'Aim')}</h2>`, ph('Bu çalışmanın amacı.', 'The aim of this work.'),
        `<h2>${T('Yaklaşım ve hipotez', 'Approach and hypothesis')}</h2>`, ph('Denenen yaklaşım ve beklenti.', 'The approach taken and the expected outcome.'),
        `<h2>${T('Yapı', 'Structure')}</h2>`, await structureBlock(ctx), propsBlock(ctx),
        `<h2>${T('Yapılan çalışmalar', 'Work performed')}</h2>`, `<ol><li>[${T('Adım', 'Step')}]</li><li>[${T('Adım', 'Step')}]</li></ol>`,
        `<h2>${T('Gözlemler ve sonuçlar', 'Observations and results')}</h2>`, ph('Gözlemler, ölçümler, ara sonuçlar.', 'Observations, measurements, intermediate results.'),
        `<h2>${T('Sonraki adımlar', 'Next steps')}</h2>`, `<ul><li>[${T('Yapılacak', 'To do')}]</li></ul>`,
        signatureBlock(ctx),
      ].join(''),
    },
    hesap: {
      label: () => T('Hesap raporu', 'Calculation report'),
      desc: () => T('Hesap ekranında açık ya da son biten hesap: yöntem, sonuçlar, grafikler, kaynakça, yeniden üretilebilirlik, imzalar', 'The open or last finished calculation: method, results, plots, references, reproducibility, signatures'),
      build: async (ctx) => {
        if (!M3D.calcCtl || !M3D.calcCtl.fullReport) throw new Error(T('Hesap ekranı hazır değil', 'The calculation screen is not ready'));
        return M3D.calcCtl.fullReport(calcFrame(ctx));
      },
    },
    kk: {
      label: () => T('Kalite kontrol raporu', 'Quality control report'),
      desc: () => T('Ürün ve parti bilgileri, test sonuçları, uygunluk kararı', 'Product and batch details, test results, release decision'),
      build: async (ctx) => {
        const m = ctx.meta || {};
        const keys = [T('Ürün / madde', 'Product / substance'), T('CAS numarası', 'CAS number'), T('Parti / lot no', 'Batch / lot no'), T('Üretim tarihi', 'Manufacturing date'), T('Son kullanma tarihi', 'Expiry date'), T('Numune alma', 'Sampling')];
        return [
          headerBlock(ctx, T('Kalite Kontrol Raporu', 'Quality Control Report')),
          `<h2>${T('Ürün ve parti bilgileri', 'Product and batch details')}</h2>`,
          kvEmpty(keys, { [keys[0]]: m.substance || ctx.title, [keys[1]]: m.cas }),
          `<h2>${T('Test sonuçları', 'Test results')}</h2>`,
          grid([T('Test', 'Test'), T('Yöntem', 'Method'), T('Spesifikasyon', 'Specification'), T('Sonuç', 'Result'), T('Uygunluk', 'Conformity')], 4),
          `<h2>${T('Karar', 'Decision')}</h2>`,
          `<p>☐ ${T('Uygun — parti serbest bırakılabilir.', 'Conforms — the batch may be released.')}</p><p>☐ ${T('Uygun değil — parti karantinaya alınmalı.', 'Does not conform — the batch must be quarantined.')}</p>`,
          `<p>${T('Açıklama', 'Remarks')}: [ ]</p>`,
          signatureBlock(ctx),
        ].join('');
      },
    },
    mevzuat: {
      label: () => T('Mevzuat değerlendirmesi', 'Regulatory assessment'),
      desc: () => T('Madde kimliği, sınıflandırma ve etiketleme, kayıt/kısıtlama durumu', 'Substance identity, classification and labelling, registration/restriction status'),
      build: async (ctx) => {
        const s = ctx.safety;
        const check = T('[kontrol edin]', '[to be checked]');
        const yes = T('Evet', 'Yes');
        const no = T('Listede yok', 'Not listed');
        const status = [
          [T('KKDİK/REACH kaydı', 'REACH registration'), s ? (s.reg ? `${T('Kayıtlı', 'Registered')} (${esc(s.reg)})` : check) : check],
          [T('SVHC aday listesi', 'SVHC candidate list'), s ? (s.svhc ? `${yes}${s.svhc.date ? ` (${esc(s.svhc.date)})` : ''}${s.svhc.reason ? ` — ${esc(s.svhc.reason)}` : ''}` : no) : check],
          [T('Ek XVII kısıtlaması', 'Annex XVII restriction'), s ? (s.rest ? yes : no) : check],
          [T('KMÜT (CMR) sınıflandırması', 'CMR classification'), s ? (s.cmr ? yes : T('Yok', 'None')) : check],
        ];
        return [
          headerBlock(ctx, T('Mevzuat Değerlendirmesi', 'Regulatory Assessment')),
          `<h2>${T('1. Madde kimliği', '1. Substance identity')}</h2>`, await structureBlock(ctx), propsBlock(ctx),
          `<h2>${T('2. Sınıflandırma ve etiketleme', '2. Classification and labelling')}</h2>`, await safetyBlock(ctx),
          `<h2>${T('3. Mevzuat durumu', '3. Regulatory status')}</h2>`,
          `<table class="rp-kv"><tbody>${status.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</tbody></table><p><br></p>`,
          `<h2>${T('4. Değerlendirme', '4. Assessment')}</h2>`, ph('Kullanım amacına göre yükümlülükler ve riskler.', 'Obligations and risks for the intended use.'),
          `<h2>${T('5. Öneriler ve yapılacaklar', '5. Recommendations and actions')}</h2>`, `<ul><li>[${T('Yapılacak', 'To do')}]</li></ul>`,
          `<p class="rp-note">${T('Not: Otomatik doldurulan bilgiler programın veri tabanından alınmıştır; resmî kaynaklarla doğrulanmalıdır.', 'Note: automatically filled information comes from the program database and must be verified against official sources.')}</p>`,
          signatureBlock(ctx),
        ].join('');
      },
    },
    blank: {
      label: () => T('Boş sayfa', 'Blank page'),
      desc: () => T('Yalnız başlık bloğuyla başlayan boş rapor', 'An empty report that starts with the header block'),
      build: async (ctx) => `${headerBlock(ctx, T('Rapor başlığı', 'Report title'))}<p><br></p>`,
    },
  };
  const TEMPLATE_KEYS = ['analiz', 'arge', 'hesap', 'kk', 'mevzuat', 'blank'];

  const INSERTS = {
    header: async (ctx) => headerBlock(ctx, T('Rapor başlığı', 'Report title')),
    structure: structureBlock,
    props: async (ctx) => propsBlock(ctx),
    safety: safetyBlock,
    dossier: async (ctx) => dossierBlock(ctx),
    signature: async (ctx) => signatureBlock(ctx),
    date: async () => esc(today()),
    // Hesap ekranındaki açık ya da son biten hesabın özeti
    calc: async () => {
      if (!M3D.CalcUI || !M3D.calcCtl || !M3D.calcCtl.reportBlock) throw new Error(T('Hesap ekranı hazır değil', 'The calculation screen is not ready'));
      return M3D.calcCtl.reportBlock();
    },
    // Açık ya da son biten frekans hesabından termokimya / titreşim tablosu ve spektrum görüntüsü
    calcThermo: async () => calcFreq('thermo'),
    calcModes: async () => calcFreq('modes'),
    calcSpectrum: async () => calcFreq('spectrum'),
    // Açık ya da son biten hesaptan orbital görüntüsü (gösterilen yüzeyle) ve atom yükleri tablosu
    calcOrbital: async () => calcElec('orbital'),
    calcCharges: async () => calcElec('charges'),
  };
  async function calcElec(kind) {
    if (!M3D.CalcUI || !M3D.calcCtl || !M3D.calcCtl.reportElecBlock) throw new Error(T('Hesap ekranı hazır değil', 'The calculation screen is not ready'));
    return M3D.calcCtl.reportElecBlock(kind);
  }
  async function calcFreq(kind) {
    if (!M3D.CalcUI || !M3D.calcCtl || !M3D.calcCtl.reportFreqBlock) throw new Error(T('Hesap ekranı hazır değil', 'The calculation screen is not ready'));
    return M3D.calcCtl.reportFreqBlock(kind);
  }
  async function runInsert(key) {
    const fn = INSERTS[key];
    if (!fn) return;
    rememberRange();
    try {
      if (key === 'structure') busy(true, T('Görüntü hazırlanıyor…', 'Preparing image…'));
      const html = await fn(await ctxOf());
      if (html) insertHTML(html);
    } catch (e) {
      toast(`${T('Eklenemedi', 'Could not insert')}: ${e.message}`, 'error');
    } finally {
      if (key === 'structure') busy(false);
    }
  }

  /* ---------- Kullanıcı şablonları (Şablon olarak kaydet) ---------- */
  const UT_KEY = 'molview.report.userTemplates';
  const userTemplates = () => { const l = LS.get(UT_KEY, []); return Array.isArray(l) ? l.filter((t) => t && typeof t.html === 'string' && typeof t.name === 'string').slice(0, 30) : []; };
  function saveUserTemplate({ name, desc, noImages }) {
    flush();
    let html = sanitize(editor.innerHTML);
    if (noImages) {
      const tmp = D().createElement('div');
      tmp.innerHTML = html;
      // Yapı görüntüsü yerine bir yuva kalır: şablondan rapor oluşturulurken açık yapının görüntüleri buraya gelir
      tmp.querySelectorAll('table.rp-figs').forEach((n) => { const p = D().createElement('p'); p.className = 'rp-slot'; p.textContent = T('[Yapı görüntüleri — rapor oluşturulurken açık yapıdan eklenir]', '[Structure images — added from the open structure when a report is created]'); n.replaceWith(p); });
      tmp.querySelectorAll('figure, p.rp-ghs').forEach((n) => n.remove());
      tmp.querySelectorAll('img').forEach((n) => { if (!n.closest('.rp-logo')) n.remove(); });
      html = tmp.innerHTML;
    }
    const list = userTemplates().filter((t) => t.name.toLocaleLowerCase(caseLoc()) !== name.toLocaleLowerCase(caseLoc()));
    list.unshift({ id: rid(), name: name.slice(0, 80), desc: String(desc || '').slice(0, 200), html, page: { ...cur.page }, created: new Date().toISOString() });
    while (list.length > 30 || JSON.stringify(list).length > 8 * 1024 * 1024) list.pop();
    if (!LS.set(UT_KEY, list)) { toast(T('Şablon kaydedilemedi (depolama dolu).', 'Could not save the template (storage full).'), 'error'); return false; }
    toast(`${T('Şablon kaydedildi', 'Template saved')}: ${name}`);
    return true;
  }
  function deleteUserTemplate(id) { LS.set(UT_KEY, userTemplates().filter((t) => t.id !== id)); }

  /* ---------- Galeri ---------- */
  function uniqueName(base) {
    const names = new Set(reports.map((r) => r.name.toLocaleLowerCase(caseLoc())));
    if (!names.has(base.toLocaleLowerCase(caseLoc()))) return base;
    for (let i = 2; i < 999; i++) { const n = `${base} ${i}`; if (!names.has(n.toLocaleLowerCase(caseLoc()))) return n; }
    return base;
  }
  const mini = (html, page) => `<div class="rp-mini${page && page.orient === 'landscape' ? ' is-land' : ''}" aria-hidden="true"><div class="rp-mini-doc rp-doc" data-noi18n>${html}</div></div>`;
  const miniWait = () => `<div class="rp-mini is-wait" aria-hidden="true"><span class="rp-spin"></span></div>`;

  function renderGallery() {
    const g = $('#rp-gallery');
    if (!g) return;
    const token = ++galleryToken;
    galleryCache = {};
    const st = projectState();
    const pname = (st.name || (M3D.project && M3D.project.defaultName ? M3D.project.defaultName() : '') || '').replace(/\.molview$/i, '');
    $('#rp-g-proj').textContent = [st.docNo, pname].filter(Boolean).join(' · ');
    $('#rp-g-count').textContent = reports.length ? `${reports.length} ${T('rapor', reports.length === 1 ? 'report' : 'reports')}` : '';
    const mine = $('#rp-g-mine');
    mine.innerHTML = reports.length ? reports.map((r) => `
      <article class="rp-card" data-rid="${esc(r.id)}" role="listitem">
        <button type="button" class="rp-card-page" data-act="open" title="${esc(T('Aç ve düzenle', 'Open and edit'))}: ${esc(r.name)}">${mini(r.html, r.page)}</button>
        <div class="rp-card-body">
          <h4 class="rp-card-name" title="${esc(r.name)}" data-noi18n>${esc(r.name)}</h4>
          <p class="rp-card-meta"><span class="ws-badge ws-badge-${STATUS[r.status] ? r.status : 'taslak'}">${esc(statusText(r.status))}</span><span>Rev. ${esc(r.rev || '00')}</span><span>${esc(fmtDT(r.updated))}</span></p>
          <div class="rp-card-acts">
            <button type="button" class="btn primary small" data-act="open">${T('Düzenle', 'Edit')}</button>
            <button type="button" class="rp-ic" data-act="dup" title="${esc(T('Çoğalt', 'Duplicate'))}" aria-label="${esc(T('Çoğalt', 'Duplicate'))}">${ICON.copyDoc}</button>
            <button type="button" class="rp-ic" data-act="del" title="${esc(T('Sil', 'Delete'))}" aria-label="${esc(T('Sil', 'Delete'))}">${ICON.trash}</button>
          </div>
          <div class="rp-card-confirm" hidden><span>${T('Bu rapor silinsin mi?', 'Delete this report?')}</span>
            <button type="button" class="btn ghost small" data-act="del-no">${T('Vazgeç', 'Cancel')}</button>
            <button type="button" class="btn primary small ws-danger-btn" data-act="del-yes">${T('Sil', 'Delete')}</button></div>
        </div>
      </article>`).join('') : `<p class="rp-g-empty">${T('Bu projede henüz rapor yok. Aşağıdan bir şablon sayfasına tıklayarak başlayın.', 'This project has no reports yet. Click a template page below to start.')}</p>`;
    const tpls = $('#rp-g-tpls');
    tpls.innerHTML = TEMPLATE_KEYS.map((k) => `
      <article class="rp-card rp-card-tpl" data-tpl="${k}" role="listitem">
        <button type="button" class="rp-card-page" data-act="new" title="${esc(T('Bu şablonla yeni rapor', 'New report from this template'))}: ${esc(TEMPLATES[k].label())}">${miniWait()}</button>
        <div class="rp-card-body"><h4 class="rp-card-name">${esc(TEMPLATES[k].label())}</h4><p class="rp-card-desc">${esc(TEMPLATES[k].desc())}</p></div>
      </article>`).join('');
    const uts = userTemplates();
    $('#rp-g-user-sec').hidden = !uts.length;
    $('#rp-g-user').innerHTML = uts.map((t) => `
      <article class="rp-card rp-card-tpl" data-utpl="${esc(t.id)}" role="listitem">
        <button type="button" class="rp-card-page" data-act="new-user" title="${esc(T('Bu şablonla yeni rapor', 'New report from this template'))}: ${esc(t.name)}">${mini(sanitize(t.html), t.page)}</button>
        <div class="rp-card-body"><h4 class="rp-card-name" data-noi18n>${esc(t.name)}</h4>${t.desc ? `<p class="rp-card-desc" data-noi18n>${esc(t.desc)}</p>` : ''}
          <div class="rp-card-acts"><button type="button" class="rp-ic" data-act="del-user" title="${esc(T('Şablonu sil', 'Delete template'))}" aria-label="${esc(T('Şablonu sil', 'Delete template'))}">${ICON.trash}</button></div></div>
      </article>`).join('');
    // Şablon sayfaları açık yapı ve proje bilgileriyle doldurulur (görüntüler bir kez hazırlanır)
    (async () => {
      let ctx;
      try { ctx = await ctxOf(); } catch { return; }
      ctx.rev = '00';
      for (const k of TEMPLATE_KEYS) {
        let html = '';
        let err = '';
        try { html = sanitize(await TEMPLATES[k].build(ctx)); } catch (e) { err = (e && e.message) || ''; }
        if (token !== galleryToken) return;
        galleryCache[k] = html;
        const btn = $(`[data-tpl="${k}"] .rp-card-page`, tpls);
        if (btn) btn.innerHTML = mini(html || `<h1>${esc(TEMPLATES[k].label())}</h1><p class="rp-muted">${esc(err)}</p>`, null);
      }
    })();
  }

  function showGallery() {
    if (molJob) closeMolbox();
    flush();
    if (sideMode) closeSide();
    closeFind();
    closePop();
    selectImage(null);
    cur = null;
    pane.dataset.mode = 'gallery';
    renderGallery();
    syncStatus();
  }

  function applyPage() {
    if (!sheet) return;
    const p = (cur && cur.page) || {};
    sheet.classList.toggle('is-land', p.orient === 'landscape');
    for (const m of Object.keys(MARGINS)) sheet.classList.toggle(`m-${m}`, (p.margin || 'normal') === m);
    sheet.style.zoom = String(zoom / 100);
    syncToolbar();
  }

  function openReport(id, { select = false } = {}) {
    flush();
    if (molJob) closeMolbox();
    const r = reports.find((x) => x.id === id);
    if (!r) return;
    cur = r;
    pane.dataset.mode = 'edit';
    editor.innerHTML = sanitize(r.html);
    savedRange = null;
    selectImage(null);
    $('#rp-name').value = r.name;
    applyPage();
    closeFind();
    const sc = $('#rp-scroll');
    if (sc) sc.scrollTop = 0;
    if (select) selectFirstPlaceholder();
    else { editor.focus({ preventScroll: true }); }
    if (sideMode) renderSide();
    syncStatus();
    syncToolbar();
  }

  // İşlem geçmişine yaz (çalışma alanı › Geçmiş); açık projeye bağlanır
  const logRep = (r, action, detail) => {
    if (M3D.Activity && r) M3D.Activity.log({ type: 'report', action, title: r.name, ...(detail ? { detail: String(detail) } : {}), ref: { report: r.id } });
  };

  async function createReport(key, { userTpl = null } = {}) {
    let html = '';
    let name = '';
    let page = null;
    try {
      if (userTpl) {
        html = sanitize(userTpl.html);
        name = userTpl.name;
        page = userTpl.page;
        if (html.includes('rp-slot')) {
          busy(true, T('Rapor şablonu hazırlanıyor…', 'Preparing report template…'));
          const fig = await structureBlock(await ctxOf());
          const tmp = D().createElement('div');
          tmp.innerHTML = html;
          tmp.querySelectorAll('p.rp-slot').forEach((n) => { n.insertAdjacentHTML('beforebegin', fig); n.remove(); });
          html = sanitize(tmp.innerHTML);
        }
      } else {
        const t = TEMPLATES[key];
        if (!t) return null;
        name = t.label();
        html = galleryCache[key];
        if (!html) {
          busy(true, T('Rapor şablonu hazırlanıyor…', 'Preparing report template…'));
          const ctx = await ctxOf();
          ctx.rev = '00';
          html = sanitize(await t.build(ctx));
        }
      }
    } catch (e) {
      toast(`${T('Şablon uygulanamadı', 'Could not apply the template')}: ${e.message}`, 'error');
      return null;
    } finally { busy(false); }
    const r = newReport({ name: uniqueName(name), template: userTpl ? '' : (key === 'blank' ? '' : key), html, page });
    reports.push(r);
    touched();
    logRep(r, 'create');
    openReport(r.id, { select: true });
    if (key === 'blank' && !userTpl) { const h = editor.querySelector('h1'); if (h) { editor.focus(); selectNode(h); } }
    return r;
  }

  function duplicateReport(id) {
    flush();
    const r = reports.find((x) => x.id === id);
    if (!r) return;
    const c = { ...r, id: rid(), name: uniqueName(`${r.name} (${T('kopya', 'copy')})`), versions: [], created: new Date().toISOString(), updated: new Date().toISOString(), page: { ...r.page } };
    reports.splice(reports.indexOf(r) + 1, 0, c);
    touched();
    logRep(c, 'duplicate');
    return c;
  }
  function deleteReport(id) {
    logRep(reports.find((r) => r.id === id), 'delete');
    reports = reports.filter((r) => r.id !== id);
    if (cur && cur.id === id) cur = null;
    touched();
  }

  // Köşeli parantezli ilk yönerge seçili gelsin: yazmaya hemen başlanabilir
  function scrollToNode(el) {
    const sc = $('#rp-scroll');
    if (!sc || !el) return;
    const top = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
    sc.scrollTop = Math.max(0, top - sc.clientHeight / 3);
  }
  function selectFirstPlaceholder() {
    const w = D().createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const i = n.data.indexOf('[');
      const j = n.data.indexOf(']', i + 1);
      if (i >= 0 && j > i + 1 && !n.parentElement.closest('table')) {
        editor.focus({ preventScroll: true });
        const r = D().createRange();
        r.setStart(n, i);
        r.setEnd(n, j + 1);
        const sel = W().getSelection();
        sel.removeAllRanges();
        sel.addRange(r);
        scrollToNode(n.parentElement);
        rememberRange();
        return;
      }
    }
    editor.focus({ preventScroll: true });
  }

  /* ---------- Kaydetme, sürümler, otomatik kaydetme ---------- */
  // Her kayıtta (Kaydet, Ctrl+S, çalışma alanı) değişen raporlar için bir sürüm tutulur
  function commitVersions() {
    const now = new Date().toISOString();
    const by = userName();
    for (const r of reports) {
      const html = sanitize(r.html);
      r.html = html;
      if (!htmlHasContent(html)) continue;
      const last = r.versions[r.versions.length - 1];
      const note = r === cur ? pendingNote : '';
      if (last && last.html === html && !note) continue;
      r.versions.push({ at: now, by, note, rev: r.rev || '00', html });
      while (r.versions.length > MAX_VERSIONS) r.versions.shift();
      let total = r.versions.reduce((n, v) => n + v.html.length, 0);
      while (r.versions.length > 1 && total > MAX_VERSION_CHARS) total -= r.versions.shift().html.length;
    }
    pendingNote = '';
  }

  async function save({ note = '', quiet = false } = {}) {
    if (saving) return false;
    flush();
    pendingNote = String(note || '').trim().slice(0, 200);
    saving = true;
    syncSaveState();
    let res = false;
    try {
      res = M3D.project && M3D.project.saveForReport ? await M3D.project.saveForReport({ quiet }) : false;
      if (res === true) lastSavedAt = new Date();
      // Proje bilgi formu ana penceredir: öne gelir, kapanınca rapor penceresine dönülür
      if (res === 'dialog' && own() && own().isShown()) {
        own().focusMain();
        const form = root.document.querySelector('#dossier-dialog');
        if (form) form.addEventListener('close', () => { if (own().isOpen()) own().open(); }, { once: true });
      }
    } catch (e) {
      toast(`${T('Kaydedilemedi', 'Could not save')}: ${e.message}`, 'error');
    } finally {
      saving = false;
      if (res !== 'dialog') pendingNote = '';
      syncStatus();
      if (sideMode === 'versions' || sideMode === 'props') renderSide();
    }
    return res;
  }

  function restoreVersion(i) {
    if (!cur || !cur.versions[i]) return;
    const v = cur.versions[i];
    flush();
    const cleanNow = sanitize(cur.html);
    const last = cur.versions[cur.versions.length - 1];
    if (htmlHasContent(cleanNow) && (!last || last.html !== cleanNow)) {
      cur.versions.push({ at: new Date().toISOString(), by: userName(), note: T('Geri yüklemeden önceki hâli', 'State before restoring'), rev: cur.rev || '00', html: cleanNow });
      while (cur.versions.length > MAX_VERSIONS) cur.versions.shift();
    }
    editor.innerHTML = sanitize(v.html);
    changed();
    toast(`${T('Sürüm geri yüklendi', 'Version restored')}: ${fmtDT(v.at)}`);
    logRep(cur, 'restore', fmtDT(v.at));
    renderSide();
  }

  setInterval(() => {
    if (!autosaveMin || saving || !reports.length) return;
    const st = projectState();
    if (!st.dirty || !(st.id || st.path)) return;
    if (Date.now() - lastChangeAt < 2500) return; // yazarken kaydetme
    const since = Math.max(lastAutoAt, lastSavedAt ? +lastSavedAt : 0);
    if (Date.now() - since < autosaveMin * 60000) return;
    lastAutoAt = Date.now();
    save({ quiet: true }).then((ok) => { if (ok === true) { lastAutoAt = Date.now(); syncSaveState(T('Otomatik kaydedildi', 'Autosaved')); } });
  }, 15000);

  function syncSaveState(label) {
    const el = $('#rp-savestate');
    if (!el) return;
    const st = projectState();
    let cls = 'is-saved';
    let txt;
    if (saving) { cls = 'is-saving'; txt = T('Kaydediliyor…', 'Saving…'); } else if (!linked()) { cls = 'is-new'; txt = T('Projeye kaydedilmedi', 'Not saved to a project'); } else if (st.dirty) { cls = 'is-dirty'; txt = T('Kaydedilmemiş değişiklikler', 'Unsaved changes'); } else {
      const t = lastSavedAt ? lastSavedAt.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) : '';
      txt = `${label || T('Kaydedildi', 'Saved')}${t ? ` · ${t}` : ''}`;
    }
    el.className = `rp-savestate ${cls}`;
    el.textContent = txt;
    el.title = inWorkspace()
      ? T('Rapor projeyle birlikte çalışma alanına kaydedilir (Ctrl+S).', 'The report is saved with the project in the workspace (Ctrl+S).')
      : T('Rapor proje dosyasında saklanır. Kaydet, projeyi çalışma alanına ekler.', 'The report is stored in the project file. Save adds the project to the workspace.');
  }

  function stats() {
    const text = plainText();
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    const contentH = (() => { const p = (cur && cur.page) || {}; const h = p.orient === 'landscape' ? 210 : 297; return ((h - 2 * (MARGINS[p.margin] || MARGINS.normal) - 4) / 25.4) * 96; })();
    const breaks = editor ? editor.querySelectorAll('hr.rp-pagebreak').length : 0;
    const pages = editor ? Math.max(1, Math.ceil((editor.scrollHeight) / contentH) + breaks) : 1;
    return {
      words,
      chars: text.length,
      charsNoSpace: text.replace(/\s/g, '').length,
      paras: editor ? $$('p, li, h1, h2, h3, blockquote', editor).filter((p) => p.textContent.trim()).length : 0,
      tables: editor ? editor.querySelectorAll('table').length : 0,
      images: editor ? editor.querySelectorAll('img').length : 0,
      headings: editor ? editor.querySelectorAll('h1, h2, h3').length : 0,
      pages,
    };
  }

  function syncStatus() {
    const p = projectState();
    const d = !!p.dirty;
    if (wasDirty && !d && !saving) lastSavedAt = new Date();
    wasDirty = d;
    syncSaveState();
    if (own()) own().title(editing() && cur ? cur.name : '');
    const st = $('#rp-status');
    if (!st) return;
    if (!editing()) {
      st.textContent = `${reports.length} ${T('rapor', reports.length === 1 ? 'report' : 'reports')} · ${T('Raporlar proje altında saklanır; bir sayfaya tıklayarak açın ya da yeni rapor oluşturun.', 'Reports are stored under the project; click a page to open one or create a new report.')}`;
      return;
    }
    const s = stats();
    const auto = autosaveMin ? `${T('Otomatik kaydetme', 'Autosave')}: ${autosaveMin} ${T('dk', 'min')}` : `${T('Otomatik kaydetme kapalı', 'Autosave off')}`;
    st.textContent = `${T('Sayfa', 'Page')} ~${s.pages} · ${s.words} ${T('sözcük', s.words === 1 ? 'word' : 'words')} · ${s.chars} ${T('karakter', 'characters')} · %${zoom} · ${auto}`;
  }

  /* ---------- Dışa aktarma ---------- */
  function printCss(page) {
    const p = page || {};
    const m = MARGINS[p.margin] || MARGINS.normal;
    return `
    @page { size: A4 ${p.orient === 'landscape' ? 'landscape' : 'portrait'}; margin: ${m}mm ${m}mm ${m + 4}mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font: 10.5pt/1.5 Calibri, Carlito, 'Segoe UI', Arial, sans-serif; color: #16202f; }
    h1 { font-size: 19pt; line-height: 1.2; margin: 14px 0 4px; }
    h2 { font-size: 12.5pt; color: #1e3a5f; margin: 18px 0 6px; padding-bottom: 3px; border-bottom: 1px solid #d8e0ea; page-break-after: avoid; }
    h3 { font-size: 11pt; color: #334155; margin: 14px 0 4px; page-break-after: avoid; }
    p { margin: 0 0 6px; } ul, ol { margin: 0 0 8px; padding-left: 22px; } li { margin: 2px 0; }
    table { width: calc(100% - 1px); border-collapse: collapse; margin: 4px 0 8px; page-break-inside: auto; }
    tr { page-break-inside: avoid; }
    .rp-sign, .rp-head, .rp-figs { page-break-inside: avoid; }
    th, td { border: 1px solid #c9d3e0; padding: 4px 7px; vertical-align: top; text-align: left; }
    th { background: #eef2f7; font-weight: 600; }
    .rp-noborder th, .rp-noborder td { border-color: transparent; }
    .rp-head th { width: 17%; font-weight: 500; color: #5b687d; } .rp-head td { width: 33%; }
    .rp-kv th { width: 32%; font-weight: 500; color: #475569; }
    .rp-sign th { text-align: center; } .rp-sign tr:nth-child(3) td { height: 16mm; }
    .rp-figs, .rp-figs td { border: 0; background: none; text-align: center; vertical-align: middle; }
    .rp-figs td { width: 50%; } .rp-figs img { max-height: 68mm; width: auto; max-width: 100%; }
    .rp-cap, figcaption { font-size: 8.5pt; color: #5b687d; font-style: italic; text-align: center; }
    figure { margin: 6px 0 10px; text-align: center; page-break-inside: avoid; }
    img { max-width: 100%; height: auto; }
    .rp-logo { margin: 0 0 8px; font-size: 9pt; line-height: 1.35; } .rp-logo img { max-height: 16mm; max-width: 60mm; }
    .rp-meta { color: #5b687d; margin-bottom: 10px; }
    .rp-muted, .rp-note { color: #5b687d; font-size: 9pt; } .rp-note { font-style: italic; }
    .rp-ghs img { width: 15mm; height: 15mm; margin-right: 2mm; }
    hr { border: 0; border-top: 1px solid #c9d3e0; margin: 10px 0; }
    hr.rp-pagebreak { border: 0; margin: 0; height: 0; break-after: page; page-break-after: always; }
    .rp-toc { list-style: none; padding-left: 0; } .rp-toc-2 { padding-left: 16px; } .rp-toc-3 { padding-left: 32px; font-size: .95em; }
    sub, sup { font-size: .72em; } code { font: 9pt Consolas, monospace; }
    blockquote { margin: 6px 0; padding: 4px 10px; border-left: 3px solid #c9d3e0; color: #334155; font-style: italic; }`;
  }

  function fileBase(ctx) {
    const parts = [ctx.docNo, ctx.projectName || T('Proje', 'Project')].filter(Boolean).join(' ');
    const rn = (cur && cur.name) || T('Rapor', 'Report');
    return `${parts} - ${rn}`.replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) || 'rapor';
  }
  const docTitle = () => { const h = editor && editor.querySelector('h1'); return (cur && cur.name) || (h && h.textContent.trim()) || T('Rapor', 'Report'); };
  const footerFor = (ctx) => [ctx.docNo, `Rev. ${(cur && cur.rev) || '00'}`, docTitle()].filter(Boolean).join(' · ');
  const htmlDoc = () => `<!doctype html><html lang="${isEn() ? 'en' : 'tr'}"><head><meta charset="utf-8"><title>${esc(docTitle())}</title><meta name="author" content="${esc((cur && cur.author) || '')}"><meta name="keywords" content="${esc((cur && cur.keywords) || '')}"><style>${printCss(cur && cur.page)}</style></head><body>${sanitize(editor.innerHTML)}</body></html>`;
  function canExport() {
    if (!editing() || !editorHasContent()) { toast(T('Rapor boş.', 'The report is empty.'), 'error'); return false; }
    return true;
  }
  function directOk(direct) {
    if (direct && !inWorkspace()) { toast(T('Proje çalışma alanında değil: önce Kaydet ile projeyi çalışma alanına kaydedin.', 'The project is not in the workspace: save it first.'), 'error'); return false; }
    return true;
  }
  const saidSaved = (what, p) => toast(`${what}: ${p}`);

  async function exportPDF({ direct = false } = {}) {
    if (!canExport() || !directOk(direct)) return null;
    flush();
    const desktop = root.desktop;
    const ctx = await ctxOf();
    const html = htmlDoc();
    try {
      if (desktop && desktop.exportPDF) {
        const saved = await desktop.exportPDF(html, `${fileBase(ctx)}.pdf`, footerFor(ctx), { page: cur.page, wsId: projectState().id || null, direct });
        if (saved) saidSaved(T('Rapor PDF olarak kaydedildi', 'Report saved as PDF'), saved);
        return saved;
      }
      const w = root.open('', '_blank');
      if (!w) throw new Error(T('Açılır pencere engellendi.', 'Pop-up blocked.'));
      w.document.write(html);
      w.document.close();
      w.focus();
      w.print();
    } catch (e) {
      toast(`${T('PDF kaydedilemedi', 'Could not save PDF')}: ${e.message}`, 'error');
    }
    return null;
  }

  async function saveBytes({ name, bytes, text, title, filter, ext, mime, direct }) {
    const desktop = root.desktop;
    if (desktop && desktop.saveFile) {
      return desktop.saveFile({ defaultName: name, bytes, text, title, filters: [{ name: filter, extensions: [ext] }], wsId: projectState().id || null, direct });
    }
    const url = URL.createObjectURL(new Blob([bytes || text], { type: mime }));
    const a = D().createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return null;
  }

  async function exportWord({ direct = false } = {}) {
    if (!canExport() || !directOk(direct)) return null;
    flush();
    try {
      busy(true, T('Word belgesi hazırlanıyor…', 'Preparing Word document…'));
      const ctx = await ctxOf();
      const blocks = await toBlocks(editor);
      const bytes = M3D.Docx.buildRich({
        blocks, footer: footerFor(ctx), lang: isEn() ? 'en' : 'tr', page: cur.page,
        props: { title: docTitle(), subject: [ctx.docNo, ctx.projectName].filter(Boolean).join(' · ') || cur.subject, author: cur.author || ctx.userName, keywords: cur.keywords, description: cur.description, revision: cur.rev, status: statusText(cur.status) },
      });
      busy(false);
      const saved = await saveBytes({ name: `${fileBase(ctx)}.docx`, bytes, title: T('Raporu Word olarak kaydet', 'Save report as Word'), filter: T('Word belgesi', 'Word document'), ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', direct });
      if (saved) saidSaved(T('Rapor Word olarak kaydedildi', 'Report saved as Word'), saved);
      return saved;
    } catch (e) {
      toast(`${T('Word belgesi kaydedilemedi', 'Could not save the Word document')}: ${e.message}`, 'error');
    } finally {
      busy(false);
    }
    return null;
  }

  async function exportHTML({ direct = false } = {}) {
    if (!canExport() || !directOk(direct)) return null;
    flush();
    try {
      const ctx = await ctxOf();
      const saved = await saveBytes({ name: `${fileBase(ctx)}.html`, text: htmlDoc(), title: T('Raporu web sayfası olarak kaydet', 'Save report as a web page'), filter: T('Web sayfası', 'Web page'), ext: 'html', mime: 'text/html', direct });
      if (saved) saidSaved(T('Rapor web sayfası olarak kaydedildi', 'Report saved as a web page'), saved);
      return saved;
    } catch (e) {
      toast(`${T('Kaydedilemedi', 'Could not save')}: ${e.message}`, 'error');
    }
    return null;
  }

  // Veri URI → { bytes, ext, w, h }; SVG ve diğer biçimler PNG'ye çevrilir (Word yalnız PNG/JPEG gösterir)
  async function imageData(img) {
    const src = img.getAttribute('src') || '';
    const m = src.match(/^data:image\/([a-z+]+)(;base64)?,(.*)$/i);
    if (!m) return null;
    const k0 = (editor && editor.contains(img) ? zoom / 100 : 1) || 1;
    const rect = img.getBoundingClientRect();
    const el = new Image();
    await new Promise((res, rej) => { el.onload = res; el.onerror = rej; el.src = src; }).catch(() => null);
    const nw = el.naturalWidth || rect.width || 100;
    const nh = el.naturalHeight || rect.height || 100;
    let w = rect.width > 2 ? rect.width / k0 : (parseInt(img.getAttribute('width'), 10) || nw);
    let h = rect.width > 2 ? rect.height / k0 : (w * nh) / nw;
    if (!(w > 0 && h > 0)) { w = nw; h = nh; }
    const type = m[1].toLowerCase();
    if ((type === 'png' || type === 'jpeg' || type === 'jpg') && m[2]) {
      const bin = atob(m[3]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { bytes, ext: type === 'png' ? 'png' : 'jpeg', w, h };
    }
    const k = Math.min(2400 / Math.max(w, h), 2);
    const c = D().createElement('canvas');
    c.width = Math.max(1, Math.round(w * k));
    c.height = Math.max(1, Math.round(h * k));
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    try { g.drawImage(el, 0, 0, c.width, c.height); } catch { return null; }
    const url = c.toDataURL('image/png');
    const bin = atob(url.split(',')[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { bytes, ext: 'png', w, h };
  }

  const hex6 = (v) => { const h = toHex(v); return h ? h.slice(1).toUpperCase() : ''; };
  // Düzenleyici DOM'u → js/docx.js blok modeli
  async function toBlocks(rootEl) {
    const blocks = [];
    let listSeq = 0;
    async function runsOf(node, fmt, out) {
      for (const n of node.childNodes) {
        if (n.nodeType === 3) {
          const t = n.data.replace(/\s+/g, ' ');
          if (t) out.push({ text: t, ...fmt });
          continue;
        }
        if (n.nodeType !== 1) continue;
        const tag = n.tagName;
        if (tag === 'BR') { out.push({ br: true }); continue; }
        if (tag === 'IMG') { const d = await imageData(n); if (d) out.push({ img: d }); continue; }
        if (tag === 'UL' || tag === 'OL' || tag === 'TABLE') continue; // blok olarak ayrıca işlenir
        const f = { ...fmt };
        if (tag === 'B' || tag === 'STRONG' || tag === 'TH') f.b = true;
        if (tag === 'I' || tag === 'EM' || tag === 'FIGCAPTION') f.i = true;
        if (tag === 'U') f.u = true;
        if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') f.s = true;
        if (tag === 'SUB') f.sub = true;
        if (tag === 'SUP') f.sup = true;
        if (tag === 'CODE') f.code = true;
        if (tag === 'SPAN' || tag === 'FONT') {
          const s = n.style;
          const ff = fontOf(s.fontFamily || n.getAttribute('face'));
          if (ff) f.font = ff;
          const pt = ptOf(s.fontSize);
          if (pt) f.sz = Math.round(pt * 2);
          const c = hex6(s.color || n.getAttribute('color'));
          if (c) f.color = c;
          const bg = hex6(s.backgroundColor);
          if (bg) f.hl = bg;
        }
        if (n.classList && (n.classList.contains('rp-muted') || n.classList.contains('rp-note'))) f.color = '5B687D';
        await runsOf(n, f, out);
        if ((tag === 'P' || tag === 'LI' || /^H[1-3]$/.test(tag)) && n.nextSibling) out.push({ br: true }); // hücre içindeki bloklar
      }
      return out;
    }
    const trim = (runs) => {
      while (runs.length && runs[0].text !== undefined && !runs[0].text.trim()) runs.shift();
      while (runs.length && (runs[runs.length - 1].br || (runs[runs.length - 1].text !== undefined && !runs[runs.length - 1].text.trim()))) runs.pop();
      if (runs.length && runs[0].text) runs[0] = { ...runs[0], text: runs[0].text.replace(/^\s+/, '') };
      return runs;
    };
    const alignOf = (el) => (el.style && el.style.textAlign) || '';
    const paraOpts = (el) => ({ align: alignOf(el), ind: (indOf(el.style && el.style.marginLeft) || 0) * 20, line: lineOf(el.style && el.style.lineHeight) || 0 });
    async function list(el, level, ordered) {
      const id = ++listSeq;
      for (const li of el.children) {
        if (li.tagName === 'UL' || li.tagName === 'OL') { await list(li, level + 1, li.tagName === 'OL'); continue; }
        if (li.tagName !== 'LI') continue;
        blocks.push({ type: 'li', runs: trim(await runsOf(li, {}, [])), ordered, level: Math.min(3, level), list: id, align: alignOf(li), line: lineOf(li.style.lineHeight) || 0 });
        for (const sub of li.children) if (sub.tagName === 'UL' || sub.tagName === 'OL') await list(sub, level + 1, sub.tagName === 'OL');
      }
    }
    async function table(el) {
      const rows = [];
      const sign = el.classList.contains('rp-sign');
      const figs = el.classList.contains('rp-figs');
      const trs = [...el.querySelectorAll(':scope > tbody > tr, :scope > thead > tr, :scope > tr')];
      for (const tr of trs) {
        const cells = [];
        for (const td of tr.children) {
          if (td.tagName !== 'TD' && td.tagName !== 'TH') continue;
          const header = td.tagName === 'TH' || !!td.closest('thead');
          const paras = [{ runs: trim(await runsOf(td, td.classList.contains('rp-cap') ? { i: true, color: '5B687D' } : {}, [])), align: figs ? 'center' : alignOf(td), line: lineOf(td.style.lineHeight) || 0 }];
          cells.push({ header, span: parseInt(td.getAttribute('colspan'), 10) || 1, paras, width: td.getBoundingClientRect().width || 0, fill: hex6(td.style.backgroundColor) });
        }
        if (!cells.length) continue;
        const empty = cells.every((c) => !c.paras[0].runs.length);
        rows.push({ cells, header: rows.length === 0 && cells.every((c) => c.header), height: sign && rows.length === 2 ? 900 : (empty ? 360 : 0) });
      }
      const nb = figs || el.classList.contains('rp-noborder');
      blocks.push({ type: 'table', rows, borders: !nb, shade: !figs });
    }
    for (const n of rootEl.childNodes) {
      if (n.nodeType === 3) { if (n.data.trim()) blocks.push({ type: 'p', runs: [{ text: n.data.trim() }] }); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.tagName;
      if (/^H[1-3]$/.test(tag)) blocks.push({ type: tag.toLowerCase(), runs: trim(await runsOf(n, {}, [])), ...paraOpts(n) });
      else if (tag === 'UL' || tag === 'OL') await list(n, 0, tag === 'OL');
      else if (tag === 'TABLE') await table(n);
      else if (tag === 'HR') blocks.push({ type: n.classList.contains('rp-pagebreak') ? 'pagebreak' : 'hr' });
      else if (tag === 'FIGURE') {
        const img = n.querySelector('img');
        if (img) { const d = await imageData(img); if (d) blocks.push({ type: 'p', runs: [{ img: d }], align: 'center' }); }
        const cap = n.querySelector('figcaption');
        if (cap && cap.textContent.trim()) blocks.push({ type: 'caption', runs: trim(await runsOf(cap, {}, [])) });
      } else if (tag === 'BLOCKQUOTE') {
        blocks.push({ type: 'quote', runs: trim(await runsOf(n, {}, [])), ...paraOpts(n) });
      } else {
        const fmt = n.classList && (n.classList.contains('rp-muted') || n.classList.contains('rp-note') || n.classList.contains('rp-meta')) ? { color: '5B687D' } : {};
        const runs = trim(await runsOf(n, fmt, []));
        blocks.push({ type: 'p', runs, ...paraOpts(n), align: n.classList && n.classList.contains('rp-ghs') ? 'left' : alignOf(n) });
      }
    }
    return blocks;
  }

  /* ---------- Simgeler ---------- */
  const sv = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"${extra}>${d}</svg>`;
  const ICON = {
    save: sv('<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>'),
    saveNote: sv('<path d="M14.5 4H5v16h6"/><path d="M8 4v4h6V4M14.5 4 18 7.5V11"/><path d="m13.5 20 .8-3 5-5 2.2 2.2-5 5z"/>'),
    copyDoc: sv('<rect x="8" y="7.5" width="11" height="13.5" rx="1.5"/><path d="M5 16.5V4.5A1.5 1.5 0 0 1 6.5 3H15"/>'),
    tpl: sv('<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M4 8h16M9 8v13"/><path d="M12 12h5M12 15.5h5"/>'),
    pdf: sv('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12.5h6M9 15.5h6M9 18.5h3.5"/>'),
    word: sv('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="m8.5 11.5 1.3 6 1.7-4.5 1.7 4.5 1.3-6"/>'),
    html: sv('<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 6l-3 12"/>'),
    folderSave: sv('<path d="M3.5 6.5A1.5 1.5 0 0 1 5 5h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M12 10v6M9.5 13.5 12 16l2.5-2.5"/>'),
    info: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.4"/>'),
    history: sv('<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9"/><path d="M4.5 4.5V9H9M12 8v4.5l3 2"/>'),
    gallery: sv('<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>'),
    paste: sv('<rect x="5.5" y="5" width="13" height="16" rx="1.5"/><path d="M9 5V3.5h6V5"/><path d="M8.5 11h7M8.5 14.5h7M8.5 18h4"/>'),
    cut: sv('<circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/><path d="M8.3 15.6 17.5 4M15.7 15.6 6.5 4"/>'),
    copy: sv('<rect x="8.5" y="8.5" width="11" height="11" rx="1.5"/><path d="M15.5 8.5v-3a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 5.5V14A1.5 1.5 0 0 0 6 15.5h2.5"/>'),
    painter: sv('<rect x="4.5" y="3.5" width="12" height="5" rx="1"/><path d="M16.5 6h3v5h-7.5v3"/><rect x="10.5" y="14" width="3" height="6.5" rx="1"/>'),
    clear: sv('<path d="M6 5.5h12M12 5.5 9 18.5M14.5 14.5l5 5M19.5 14.5l-5 5"/>'),
    marker: sv('<path d="m8.5 14.5 8-8 3 3-8 8z"/><path d="m8.5 14.5-1.8 3.8h4.3"/>'),
    ul: sv('<circle class="f" cx="5" cy="7" r="1.3"/><circle class="f" cx="5" cy="12" r="1.3"/><circle class="f" cx="5" cy="17" r="1.3"/><path d="M9.5 7h10M9.5 12h10M9.5 17h10"/>'),
    ol: sv('<path d="M4 5.5h1.5v4M4 9.5h3M4 14.5c.4-.6 1-1 1.7-1 .8 0 1.3.5 1.3 1.1 0 1-3 1.8-3 3.4h3M10 7h10M10 12h10M10 17h10"/>'),
    outdent: sv('<path d="M4 5h16M11 9.5h9M11 14.5h9M4 19h16"/><path d="m8 9-3 3 3 3"/>'),
    indent: sv('<path d="M4 5h16M11 9.5h9M11 14.5h9M4 19h16"/><path d="m5 9 3 3-3 3"/>'),
    spacing: sv('<path d="M11 6h9M11 12h9M11 18h9"/><path d="m4.5 8 2-2.5 2 2.5M4.5 16l2 2.5 2-2.5M6.5 5.5v13"/>'),
    left: sv('<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>'),
    center: sv('<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>'),
    right: sv('<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>'),
    justify: sv('<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/>'),
    hr: sv('<path d="M4 12h16"/><path d="M4 7h7M4 17h11" opacity=".45"/>'),
    find: sv('<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>'),
    replace: sv('<path d="M4 8h12l-3-3M20 16H8l3 3"/>'),
    selectAll: sv('<rect x="4" y="4" width="16" height="16" rx="1.5" stroke-dasharray="3 2.5"/><path d="M8 9h8M8 12h8M8 15h5"/>'),
    undo: sv('<path d="M9 14 4.5 9.5 9 5"/><path d="M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3"/>'),
    redo: sv('<path d="m15 14 4.5-4.5L15 5"/><path d="M19.5 9.5H10a5.5 5.5 0 0 0 0 11h3"/>'),
    pageBreak: sv('<path d="M6 3v6h12V3M6 21v-6h12v6"/><path d="M3 12h3M9 12h2M13 12h2M18 12h3"/>'),
    header: sv('<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 9.5h16M10 9.5V20"/>'),
    toc: sv('<path d="M4 6h2M9 6h11M6.5 11h2M11.5 11h8.5M6.5 16h2M11.5 16h8.5"/>'),
    table: sv('<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M3.5 10h17M3.5 14.5h17M9.5 5v14M15 5v14"/>'),
    image: sv('<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4"/>'),
    molecule: sv('<circle cx="7" cy="12.5" r="2.3"/><circle cx="16.5" cy="7.5" r="2.3"/><circle cx="16" cy="16.5" r="2.3"/><path d="M8.9 11.2 14.6 8M9 13.3l5.7 2.8"/>'),
    props: sv('<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 9.3h16M4 14.6h16M10 4v16"/>'),
    safety: sv('<path d="M12 3 21 12 12 21 3 12z"/><path d="M12 8.5v4.5M12 15.6v.4"/>'),
    dossier: sv('<path d="M7 3h7l4 4v14H7z"/><path d="M10 11h5M10 14h5M10 17h3"/>'),
    calc: sv('<circle cx="7" cy="7" r="2.2"/><circle cx="17" cy="9" r="2.2"/><circle cx="10" cy="17" r="2.2"/><path d="m9 7.6 5.9 1M8.2 9l1.2 6M15.6 10.7l-4 4.6"/><path d="M15 20h6M18 17v6" transform="translate(0 -2)"/>'),
    sign: sv('<path d="M3 16.5c3 0 4-7 6-7s1 6 3 6 2-3 3.5-3 1.5 2 5.5 2"/><path d="M3 20.5h18"/>'),
    date: sv('<rect x="4" y="5" width="16" height="15" rx="1.5"/><path d="M4 9.5h16M8 3v4M16 3v4"/>'),
    time: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    rowAbove: sv('<rect x="4" y="11" width="16" height="9" rx="1"/><path d="M4 15.5h16M12 3v5.5M9.2 5.8h5.6"/>'),
    rowBelow: sv('<rect x="4" y="4" width="16" height="9" rx="1"/><path d="M4 8.5h16M12 15.5V21M9.2 18.2h5.6"/>'),
    colLeft: sv('<rect x="11" y="4" width="9" height="16" rx="1"/><path d="M15.5 4v16M3 12h5.5M5.8 9.2v5.6"/>'),
    colRight: sv('<rect x="4" y="4" width="9" height="16" rx="1"/><path d="M8.5 4v16M15.5 12H21M18.2 9.2v5.6"/>'),
    delRow: sv('<rect x="4" y="8" width="16" height="8" rx="1"/><path d="m9.5 10 5 4M14.5 10l-5 4"/>'),
    delCol: sv('<rect x="8" y="4" width="8" height="16" rx="1"/><path d="m10 9.5 4 5M14 9.5l-4 5"/>'),
    delTable: sv('<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M3.5 10h17M9.5 5v5M15 5v5"/><path d="m9.5 12.5 5 4.5M14.5 12.5l-5 4.5"/>'),
    merge: sv('<rect x="3.5" y="6" width="17" height="12" rx="1"/><path d="M7 12h10M9.5 9.5 7 12l2.5 2.5M14.5 9.5 17 12l-2.5 2.5"/>'),
    split: sv('<rect x="3.5" y="6" width="17" height="12" rx="1"/><path d="M12 6v12M9.5 12H6M14.5 12H18"/>'),
    headerRow: sv('<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path class="f" d="M4.3 5.8h15.4v4.2H4.3z"/><path d="M3.5 14.5h17M9.5 10v9M15 10v9"/>'),
    bucket: sv('<path d="m5 12 7-7 7 7-7 7z"/><path d="M5 12h14"/>'),
    borders: sv('<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="2.5 2.5"/><path d="M4 12h16M12 4v16"/>'),
    portrait: sv('<rect x="7" y="3.5" width="10" height="17" rx="1.2"/><path d="M9.5 8h5M9.5 11h5M9.5 14h3"/>'),
    landscape: sv('<rect x="3.5" y="7" width="17" height="10" rx="1.2"/><path d="M6.5 10h8M6.5 13h5"/>'),
    mNarrow: sv('<rect x="5" y="3.5" width="14" height="17" rx="1"/><rect x="6.6" y="5.1" width="10.8" height="13.8" stroke-dasharray="2 1.6"/>'),
    mNormal: sv('<rect x="5" y="3.5" width="14" height="17" rx="1"/><rect x="8" y="6.5" width="8" height="11" stroke-dasharray="2 1.6"/>'),
    mWide: sv('<rect x="5" y="3.5" width="14" height="17" rx="1"/><rect x="9.5" y="8" width="5" height="8" stroke-dasharray="2 1.6"/>'),
    zoomIn: sv('<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5M8 10.5h5M10.5 8v5"/>'),
    zoomOut: sv('<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5M8 10.5h5"/>'),
    zoom100: sv('<rect x="5" y="3.5" width="14" height="17" rx="1"/><path d="M8.5 9h7M8.5 12h7M8.5 15h4"/>'),
    pageWidth: sv('<path d="M4 5v14M20 5v14M7.5 12h9M10 9.5 7.5 12l2.5 2.5M14 9.5l2.5 2.5-2.5 2.5"/>'),
    nav: sv('<rect x="3.5" y="4" width="17" height="16" rx="1.5"/><path d="M9.5 4v16M5.5 8h2M5.5 11h2M5.5 14h2"/>'),
    stats: sv('<path d="M5 19.5v-8M10 19.5v-14M15 19.5v-6M20 19.5v-10"/>'),
    molFix: sv('<path d="M4 18.5h7M4 14h9M4 9.5h11M4 5h13"/><path d="m14 17 2.2 2.2L20.5 14"/>'),
    molShort: sv('<path d="M4 6h16M4 10.5h10M4 15h6"/><path d="m15 14 3 3 3-3M18 17V9"/>'),
    molExpand: sv('<path d="M4 6h10M4 10.5h7M4 15h10M4 19.5h7"/><path d="m15.5 9 3-3 3 3M18.5 6v12M15.5 15l3 3 3-3"/>'),
    molFormal: sv('<path d="M6 3.5h9l3.5 3.5v13.5H6z"/><path d="M14.5 3.5V7h4"/><path d="M9 11h6.5M9 14h6.5"/><circle cx="12" cy="18" r="1.4"/>'),
    molSummary: sv('<path d="M4 5h16M4 9h16M4 13h16"/><path d="M7 17.5h10M9.5 20.5h5"/>'),
    molEn: sv('<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M7.5 15.5v-7h3.5M7.5 12h3M7.5 15.5h3.5M13.5 15.5v-5l3.5 5v-5"/>'),
    molTr: sv('<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M6.5 8.5h5M9 8.5v7M13.5 15.5v-7h2.2a2 2 0 0 1 0 4h-2.2M15.5 12.5l2 3"/>'),
    molFill: sv('<path d="M8 4.5H5.5v15H8M16 4.5h2.5v15H16"/><path d="M9 12h6M12 9v6"/>'),
    trash: sv('<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>'),
    close: sv('<path d="m6 6 12 12M18 6 6 18"/>'),
    chevUp: sv('<path d="m6 15 6-6 6 6"/>'),
    chevDown: sv('<path d="m6 9 6 6 6-6"/>'),
    imgSmaller: sv('<rect x="6" y="6" width="12" height="12" rx="1"/><path d="M3 3l3 3M21 3l-3 3M3 21l3-3M21 21l-3-3"/>'),
    imgLarger: sv('<rect x="8" y="8" width="8" height="8" rx="1"/><path d="M8 8 4 4M16 8l4-4M8 16l-4 4M16 16l4 4M4 4h3M4 4v3M20 4h-3M20 4v3M4 20h3M4 20v-3M20 20h-3M20 20v-3"/>'),
    up: sv('<path d="m7 14 5-5 5 5"/>'),
    down: sv('<path d="m7 10 5 5 5-5"/>'),
    caret: '<svg class="rp-caret" viewBox="0 0 10 10" aria-hidden="true"><path d="m2 4 3 3 3-3"/></svg>',
  };
  const glyph = (h) => `<span class="rp-glyph" data-noi18n>${h}</span>`;

  /* ---------- Şerit (ribbon) ---------- */
  // Öğe: { c: komut, i: simge, t: ipucu, l?: etiket, big?, tog?, pop?, arg?, w? }  |  { sel: ad, opts:[[değer, etiket]], w, t }
  // Ekle › Hesap verisi
  const calcItems = () => [
    { c: 'ins:calc', i: ICON.calc, l: T('Hesap özeti', 'Calculation summary'), t: T('Hesap ekranında açık ya da son biten hesabın yöntemi ve sonuçları', 'Method and results of the open or last finished calculation') },
    { c: 'ins:calcThermo', i: ICON.calc, l: T('Termokimya tablosu', 'Thermochemistry table'), t: T('Son frekans hesabından ZPE, U, H, S ve G', 'ZPE, U, H, S and G from the last frequency calculation') },
    { c: 'ins:calcModes', i: ICON.calc, l: T('Titreşim tablosu', 'Vibration table'), t: T('Son frekans hesabının modları, IR ve Raman şiddetleri', 'Modes, IR and Raman intensities of the last frequency calculation') },
    { c: 'ins:calcSpectrum', i: ICON.calc, l: T('Spektrum', 'Spectrum'), t: T('Son frekans hesabının IR ya da Raman spektrumu (görüntü)', 'IR or Raman spectrum of the last frequency calculation (image)') },
    { c: 'ins:calcOrbital', i: ICON.calc, l: T('Orbital görüntüsü', 'Orbital image'), t: T('Hesap ekranında gösterilen orbital yüzeyi, enerjisi ve HOMO–LUMO aralığı', 'The orbital surface shown on the calculation screen, its energy and the HOMO–LUMO gap') },
    { c: 'ins:calcCharges', i: ICON.calc, l: T('Yük tablosu', 'Charge table'), t: T('Açık ya da son biten hesabın bütün atom yükü şemaları', 'All atomic charge schemes of the open or last finished calculation') },
  ];
  function ribbonSpec() {
    const B = T('K', 'B');
    const I = T('İ', 'I');
    const U = T('A', 'U');
    return [
      { id: 'file', label: T('Dosya', 'File'), groups: [
        { label: T('Kaydet', 'Save'), big: [{ c: 'save', i: ICON.save, l: T('Kaydet', 'Save'), t: T('Raporu proje altında kaydet (Ctrl+S)', 'Save the report under the project (Ctrl+S)') }],
          rows: [[{ c: 'saveNote', i: ICON.saveNote, l: T('Notla kaydet', 'Save with note'), t: T('Açıklamalı bir sürüm oluşturup kaydet', 'Create a version with a note and save') }],
            [{ c: 'saveCopy', i: ICON.copyDoc, l: T('Kopya', 'Copy'), t: T('Bu raporun kopyasını aynı projede yeni rapor olarak oluştur', 'Create a copy of this report as a new report in the same project') }],
            [{ c: 'saveTpl', i: ICON.tpl, l: T('Şablon yap', 'Make template'), t: T('Bu düzeni yeni raporlar için şablon olarak sakla', 'Keep this layout as a template for new reports') }]] },
        { label: T('Dışa aktar', 'Export'), big: [{ c: 'pdf', i: ICON.pdf, l: 'PDF', t: T('PDF olarak kaydet (yer seçerek)', 'Save as PDF (choose location)') }, { c: 'word', i: ICON.word, l: 'Word', t: T('Word (.docx) olarak kaydet (yer seçerek)', 'Save as Word (.docx) (choose location)') }],
          rows: [[{ c: 'pdfDirect', i: ICON.folderSave, l: T('PDF → klasör', 'PDF → folder'), t: T('PDF\'i sormadan projenin klasörüne kaydet', 'Save the PDF straight into the project folder') }],
            [{ c: 'wordDirect', i: ICON.folderSave, l: T('Word → klasör', 'Word → folder'), t: T('Word belgesini sormadan projenin klasörüne kaydet', 'Save the Word document straight into the project folder') }],
            [{ c: 'html', i: ICON.html, l: 'HTML', t: T('Tek dosyalık web sayfası olarak kaydet', 'Save as a single-file web page') }]] },
        { label: T('Bilgi', 'Info'), rows: [[{ c: 'props', i: ICON.info, l: T('Özellikler', 'Properties'), t: T('Ad, durum, revizyon, hazırlayan, anahtar sözcükler', 'Name, status, revision, author, keywords') }],
          [{ c: 'versions', i: ICON.history, l: T('Sürümler', 'Versions'), t: T('Önceki kayıtları görüntüle ve geri yükle', 'View and restore earlier saves') }],
          [{ c: 'gallery', i: ICON.gallery, l: T('Tüm raporlar', 'All reports'), t: T('Projenin raporlarına ve şablonlara dön', 'Back to the project\'s reports and templates') }]] },
        { label: T('Otomatik kaydetme', 'Autosave'), rows: [[{ sel: 'autosave', w: 148, t: T('Otomatik kaydetme: projesi kayıtlı raporlarda değişiklikler arka planda kaydedilir, her kayıt bir sürüm oluşturur', 'Autosave: changes to reports of saved projects are saved in the background, each save creates a version'), opts: [[0, T('Oto. kayıt kapalı', 'Autosave off')], [1, T('Her 1 dakikada', 'Every minute')], [5, T('Her 5 dakikada', 'Every 5 minutes')], [10, T('Her 10 dakikada', 'Every 10 minutes')]] }]] },
      ] },
      { id: 'home', label: T('Giriş', 'Home'), groups: [
        { label: T('Geçmiş', 'History'), rows: [[{ c: 'undo', i: ICON.undo, t: T('Geri al (Ctrl+Z)', 'Undo (Ctrl+Z)') }, { c: 'redo', i: ICON.redo, t: T('Yinele (Ctrl+Y)', 'Redo (Ctrl+Y)') }]] },
        { label: T('Pano', 'Clipboard'), big: [{ s: 1, c: 'paste', i: ICON.paste, l: T('Yapıştır', 'Paste'), t: T('Yapıştır (Ctrl+V)', 'Paste (Ctrl+V)') }],
          rows: [[{ c: 'cut', i: ICON.cut, t: T('Kes (Ctrl+X)', 'Cut (Ctrl+X)') }], [{ c: 'copy', i: ICON.copy, t: T('Kopyala (Ctrl+C)', 'Copy (Ctrl+C)') }], [{ c: 'painter', i: ICON.painter, t: T('Biçim boyacısı: biçimi kopyala, sonra hedef metni seç', 'Format painter: copy the format, then select the target text'), tog: true }]] },
        { label: T('Yazı tipi', 'Font'), rows: [
          [{ sel: 'font', w: 118, t: T('Yazı tipi', 'Font'), opts: [['', '—'], ...FONTS.map((f) => [f, f])] }, { sel: 'size', w: 62, t: T('Yazı tipi boyutu', 'Font size'), opts: [['', '—'], ...SIZES.map((s) => [s, String(s).replace('.', isEn() ? '.' : ',')])] },
            { c: 'grow', i: glyph('A<small>▲</small>'), t: T('Yazı tipini büyüt', 'Increase font size') }, { c: 'shrink', i: glyph('A<small>▼</small>'), t: T('Yazı tipini küçült', 'Decrease font size') },
            { pop: 'case', i: glyph('Aa'), t: T('Büyük/küçük harf değiştir', 'Change case') }, { c: 'clear', i: ICON.clear, t: T('Tüm biçimlendirmeyi temizle', 'Clear all formatting') }],
          [{ c: 'bold', i: glyph(`<b>${B}</b>`), t: T('Kalın (Ctrl+B)', 'Bold (Ctrl+B)'), tog: true }, { c: 'italic', i: glyph(`<i>${I}</i>`), t: T('İtalik (Ctrl+I)', 'Italic (Ctrl+I)'), tog: true },
            { c: 'underline', i: glyph(`<u>${U}</u>`), t: T('Altı çizili (Ctrl+U)', 'Underline (Ctrl+U)'), tog: true }, { c: 'strikeThrough', i: glyph('<s>ab</s>'), t: T('Üstü çizili', 'Strikethrough'), tog: true },
            { c: 'subscript', i: glyph('x<sub>2</sub>'), t: T('Alt simge', 'Subscript'), tog: true }, { c: 'superscript', i: glyph('x<sup>2</sup>'), t: T('Üst simge', 'Superscript'), tog: true },
            { pop: 'hl', i: `${ICON.marker}<i class="rp-bar" data-bar="hl"></i>`, t: T('Metin vurgu rengi', 'Text highlight colour'), split: 'hlApply' },
            { pop: 'color', i: `${glyph('A')}<i class="rp-bar" data-bar="color"></i>`, t: T('Yazı tipi rengi', 'Font colour'), split: 'colorApply' }]] },
        { label: T('Paragraf', 'Paragraph'), rows: [
          [{ c: 'insertUnorderedList', i: ICON.ul, t: T('Madde işaretleri', 'Bullets'), tog: true }, { c: 'insertOrderedList', i: ICON.ol, t: T('Numaralandırma', 'Numbering'), tog: true },
            { c: 'outdent', i: ICON.outdent, t: T('Girintiyi azalt', 'Decrease indent') }, { c: 'indent', i: ICON.indent, t: T('Girintiyi artır', 'Increase indent') },
            { pop: 'spacing', i: ICON.spacing, t: T('Satır ve paragraf aralığı', 'Line and paragraph spacing') }],
          [{ c: 'alignLeft', i: ICON.left, t: T('Sola hizala', 'Align left'), tog: true }, { c: 'alignCenter', i: ICON.center, t: T('Ortala', 'Center'), tog: true },
            { c: 'alignRight', i: ICON.right, t: T('Sağa hizala', 'Align right'), tog: true }, { c: 'alignJustify', i: ICON.justify, t: T('İki yana yasla', 'Justify'), tog: true },
            { c: 'hr', i: ICON.hr, t: T('Yatay çizgi', 'Horizontal line') }]] },
        { label: T('Stiller', 'Styles'), rows: [[{ sel: 'style', w: 84, t: T('Paragraf stili', 'Paragraph style'), opts: [['p', T('Normal', 'Normal')], ['h1', T('Başlık 1', 'Heading 1')], ['h2', T('Başlık 2', 'Heading 2')], ['h3', T('Başlık 3', 'Heading 3')], ['blockquote', T('Alıntı', 'Quote')]] }]] },
        { label: T('Düzenleme', 'Editing'), rows: [
          [{ s: 1, c: 'find', i: ICON.find, l: T('Bul', 'Find'), t: T('Bul (Ctrl+F)', 'Find (Ctrl+F)') }],
          [{ s: 1, c: 'replace', i: ICON.replace, l: T('Değiştir', 'Replace'), t: T('Değiştir (Ctrl+H)', 'Replace (Ctrl+H)') }],
          [{ s: 1, c: 'selectAll', i: ICON.selectAll, l: T('Tümünü seç', 'Select all'), t: T('Tümünü seç (Ctrl+A)', 'Select all (Ctrl+A)') }]] },
      ] },
      { id: 'insert', label: T('Ekle', 'Insert'), groups: [
        { label: T('Sayfalar', 'Pages'), big: [{ c: 'pageBreak', i: ICON.pageBreak, l: T('Sayfa sonu', 'Page break'), t: T('Sayfa sonu (Ctrl+Enter)', 'Page break (Ctrl+Enter)') }],
          rows: [[{ c: 'ins:header', i: ICON.header, l: T('Başlık bloğu', 'Header block'), t: T('Belge no, revizyon, tarih, hazırlayan', 'Document no, revision, date, prepared by') }], [{ c: 'toc', i: ICON.toc, l: T('İçindekiler', 'Contents'), t: T('Başlıklardan içindekiler (varsa günceller)', 'Contents from headings (updates if present)') }]] },
        { label: T('Tablolar', 'Tables'), big: [{ pop: 'table', i: ICON.table, l: T('Tablo', 'Table'), t: T('Tablo ekle', 'Insert table') }] },
        { label: T('Çizimler', 'Illustrations'), big: [{ c: 'image', i: ICON.image, l: T('Resim', 'Picture'), t: T('Bilgisayardan resim ekle', 'Insert a picture from this computer') }, { c: 'ins:structure', i: ICON.molecule, l: T('Yapı', 'Structure'), t: T('Açık yapının 3B görüntüsü ve 2B formülü', '3D image and 2D formula of the open structure') }] },
        { label: T('Veri blokları', 'Data blocks'), rows: [
          [{ c: 'ins:props', i: ICON.props, l: T('Özellik tablosu', 'Property table'), t: T('Formül, kütle, tanımlayıcılar', 'Formula, mass, identifiers') }, { c: 'ins:dossier', i: ICON.dossier, l: T('Proje bilgileri', 'Project details'), t: T('Proje / dossier bilgileri', 'Project / dossier details') }],
          [{ c: 'ins:safety', i: ICON.safety, l: T('Güvenlik özeti', 'Safety summary'), t: T('GHS sınıflandırma, H/P ifadeleri, mevzuat', 'GHS classification, H/P statements, regulatory') }, { c: 'ins:signature', i: ICON.sign, l: T('İmza bloğu', 'Signature block'), t: T('Hazırlayan, kontrol eden, onaylayan', 'Prepared, reviewed, approved by') }],
          [{ pop: 'calc', i: ICON.calc, l: T('Hesap verisi', 'Calculation data'), t: T('Hesap özeti, termokimya, titreşim, spektrum, orbital, yük tablosu', 'Calculation summary, thermochemistry, vibrations, spectrum, orbital, charge table') }]] },
        { label: T('Metin', 'Text'), rows: [[{ s: 1, c: 'ins:date', i: ICON.date, l: T('Tarih', 'Date'), t: T('Bugünün tarihi', 'Today\'s date') }, { s: 1, c: 'time', i: ICON.time, l: T('Saat', 'Time'), t: T('Şimdiki saat', 'Current time') }],
          [{ s: 1, pop: 'special', i: glyph('Ω'), l: T('Simge', 'Symbol'), t: T('Özel karakter ekle', 'Insert special character') }, { s: 1, c: 'hr', i: ICON.hr, l: T('Çizgi', 'Line'), t: T('Yatay çizgi', 'Horizontal line') }]] },
      ] },
      { id: 'table', label: T('Tablo', 'Table'), groups: [
        { label: T('Ekle', 'Insert'), big: [{ pop: 'table', i: ICON.table, l: T('Yeni tablo', 'New table'), t: T('Tablo ekle', 'Insert table') }] },
        { label: T('Satırlar ve sütunlar', 'Rows & columns'), rows: [
          [{ c: 'tbl:rowAbove', i: ICON.rowAbove, l: T('Üste satır', 'Row above'), t: T('Üstüne satır ekle', 'Insert row above'), cell: true }, { c: 'tbl:colLeft', i: ICON.colLeft, l: T('Sola sütun', 'Column left'), t: T('Soluna sütun ekle', 'Insert column left'), cell: true }],
          [{ c: 'tbl:rowBelow', i: ICON.rowBelow, l: T('Alta satır', 'Row below'), t: T('Altına satır ekle (Tab: son hücrede)', 'Insert row below (Tab in the last cell)'), cell: true }, { c: 'tbl:colRight', i: ICON.colRight, l: T('Sağa sütun', 'Column right'), t: T('Sağına sütun ekle', 'Insert column right'), cell: true }]] },
        { label: T('Sil', 'Delete'), rows: [[{ c: 'tbl:delRow', i: ICON.delRow, l: T('Satırı sil', 'Delete row'), t: T('Satırı sil', 'Delete row'), cell: true }], [{ c: 'tbl:delCol', i: ICON.delCol, l: T('Sütunu sil', 'Delete column'), t: T('Sütunu sil', 'Delete column'), cell: true }], [{ c: 'tbl:delTable', i: ICON.delTable, l: T('Tabloyu sil', 'Delete table'), t: T('Tabloyu sil', 'Delete table'), cell: true }]] },
        { label: T('Birleştir', 'Merge'), rows: [[{ c: 'tbl:merge', i: ICON.merge, l: T('Birleştir', 'Merge'), t: T('Hücreyi sağdaki hücreyle birleştir', 'Merge the cell with the one on the right'), cell: true }], [{ c: 'tbl:split', i: ICON.split, l: T('Böl', 'Split'), t: T('Birleştirilmiş hücreyi böl', 'Split a merged cell'), cell: true }]] },
        { label: T('Biçim', 'Format'), rows: [[{ c: 'tbl:headerRow', i: ICON.headerRow, l: T('Başlık satırı', 'Header row'), t: T('İlk satırı başlık yap / kaldır', 'Toggle first row as header'), cell: true }, { pop: 'cell', i: `${ICON.bucket}<i class="rp-bar" data-bar="cell"></i>`, l: T('Gölgelendirme', 'Shading'), t: T('Hücre rengi', 'Cell colour'), cell: true }],
          [{ c: 'tbl:borders', i: ICON.borders, l: T('Kenarlıklar', 'Borders'), t: T('Tablo kenarlıklarını göster / gizle', 'Show / hide table borders'), cell: true }]] },
      ] },
      { id: 'layout', label: T('Düzen', 'Layout'), groups: [
        { label: T('Yönlendirme', 'Orientation'), big: [{ c: 'orient:portrait', i: ICON.portrait, l: T('Dikey', 'Portrait'), t: T('Dikey sayfa (A4)', 'Portrait page (A4)'), tog: true }, { c: 'orient:landscape', i: ICON.landscape, l: T('Yatay', 'Landscape'), t: T('Yatay sayfa (A4)', 'Landscape page (A4)'), tog: true }] },
        { label: T('Kenar boşlukları', 'Margins'), big: [{ c: 'margin:narrow', i: ICON.mNarrow, l: T('Dar', 'Narrow'), t: T('Dar: 12,7 mm', 'Narrow: 12.7 mm'), tog: true }, { c: 'margin:normal', i: ICON.mNormal, l: 'Normal', t: T('Normal: 18 mm', 'Normal: 18 mm'), tog: true }, { c: 'margin:wide', i: ICON.mWide, l: T('Geniş', 'Wide'), t: T('Geniş: 25,4 mm', 'Wide: 25.4 mm'), tog: true }] },
        { label: T('Sayfa', 'Page'), rows: [[{ c: 'pageBreak', i: ICON.pageBreak, l: T('Sayfa sonu', 'Page break'), t: T('Sayfa sonu (Ctrl+Enter)', 'Page break (Ctrl+Enter)') }], [{ pop: 'spacing', i: ICON.spacing, l: T('Satır aralığı', 'Line spacing'), t: T('Satır aralığı', 'Line spacing') }]] },
      ] },
      { id: 'mol', label: 'Mol', groups: [
        { label: T('Seçili metin', 'Selected text'), big: [
          { c: 'mol:fix', i: ICON.molFix, l: T('Düzelt', 'Correct'), t: T('Yazım, noktalama ve dil bilgisi hatalarını düzelt (seçim yoksa imlecin paragrafı)', 'Fix spelling, punctuation and grammar (no selection: the current paragraph)') },
          { c: 'mol:short', i: ICON.molShort, l: T('Kısalt', 'Shorten'), t: T('Anlamı koruyarak kısalt', 'Shorten while keeping the meaning') },
          { c: 'mol:expand', i: ICON.molExpand, l: T('Genişlet', 'Expand'), t: T('Teknik üslupla biraz genişlet', 'Expand a little in a technical style') },
          { c: 'mol:formal', i: ICON.molFormal, l: T('Resmîleştir', 'Make formal'), t: T('Kurumsal rapor diline çevir', 'Rewrite in formal report language') },
          { c: 'mol:summary', i: ICON.molSummary, l: T('Özetle', 'Summarise'), t: T('Üç cümlelik özet yaz', 'Write a three-sentence summary') }] },
        { label: T('Çeviri', 'Translate'), big: [
          { c: 'mol:en', i: ICON.molEn, l: T('İngilizceye', 'To English'), t: T('Seçili metni İngilizceye çevir', 'Translate the selection to English') },
          { c: 'mol:tr', i: ICON.molTr, l: T('Türkçeye', 'To Turkish'), t: T('Seçili metni Türkçeye çevir', 'Translate the selection to Turkish') }] },
        { label: T('Rapor', 'Report'), big: [
          { c: 'mol:fill', i: ICON.molFill, l: T('Alanları doldur', 'Fill fields'), t: T('Köşeli parantezli alanları ve boş bilgi hücrelerini projedeki verilerle doldur', 'Fill bracketed fields and empty info cells from the project data') }] },
      ] },
      { id: 'view', label: T('Görünüm', 'View'), groups: [
        { label: T('Yakınlaştır', 'Zoom'), big: [{ c: 'zoom100', i: ICON.zoom100, l: '100%', t: T('Gerçek boyut', 'Actual size') }, { c: 'pageWidth', i: ICON.pageWidth, l: T('Sayfa genişliği', 'Page width'), t: T('Sayfayı pencere genişliğine sığdır', 'Fit the page to the window width') }],
          rows: [[{ c: 'zoomOut', i: ICON.zoomOut, t: T('Uzaklaştır', 'Zoom out') }, { sel: 'zoom', w: 78, t: T('Yakınlaştırma', 'Zoom'), opts: [50, 75, 90, 100, 110, 125, 150, 175, 200].map((z) => [z, `%${z}`]) }, { c: 'zoomIn', i: ICON.zoomIn, t: T('Yakınlaştır', 'Zoom in') }]] },
        { label: T('Göster', 'Show'), big: [{ c: 'nav', i: ICON.nav, l: T('Gezinti bölmesi', 'Navigation pane'), t: T('Başlıklar arasında gezin', 'Move between headings'), tog: true }, { c: 'stats', i: ICON.stats, l: T('Sözcük sayımı', 'Word count'), t: T('Sayfa, sözcük, karakter, tablo, resim sayıları', 'Pages, words, characters, tables, images'), tog: true }] },
        ...(own() && own().available() ? [{ label: T('Pencere', 'Window'), rows: [[{ c: 'dock', i: ICON.pageWidth, l: own().wanted() ? T('Ana pencereye yerleştir', 'Dock in the main window') : T('Ayrı pencerede aç', 'Open in its own window'), t: T('Rapor ekranını ana pencerenin içine al ya da kendi penceresine ayır', 'Place the report screen inside the main window or give it its own window') }]] }] : []),
      ] },
      { id: 'img', label: T('Resim', 'Picture'), ctx: true, groups: [
        { label: T('Boyut', 'Size'), rows: [[{ c: 'img:grow:-1', i: ICON.imgSmaller, l: T('Küçült', 'Smaller'), t: T('Resmi %10 küçült', 'Shrink the picture by 10%') }, { c: 'img:width:25', i: glyph('25%'), t: T('Sayfa genişliğinin %25\'i', '25% of the page width') }, { c: 'img:width:50', i: glyph('50%'), t: T('Sayfa genişliğinin %50\'si', '50% of the page width') }],
          [{ c: 'img:grow:1', i: ICON.imgLarger, l: T('Büyüt', 'Larger'), t: T('Resmi %10 büyüt', 'Enlarge the picture by 10%') }, { c: 'img:width:75', i: glyph('75%'), t: T('Sayfa genişliğinin %75\'i', '75% of the page width') }, { c: 'img:width:100', i: glyph('100%'), t: T('Sayfa genişliği', 'Page width') }]] },
        { label: T('Konum', 'Position'), rows: [[{ c: 'img:align:left', i: ICON.left, t: T('Sola', 'Left') }, { c: 'img:align:center', i: ICON.center, t: T('Ortaya', 'Center') }, { c: 'img:align:right', i: ICON.right, t: T('Sağa', 'Right') }]] },
        { label: T('Düzenle', 'Arrange'), big: [{ c: 'img:delete', i: ICON.trash, l: T('Resmi sil', 'Delete picture'), t: T('Seçili resmi sil', 'Delete the selected picture') }] },
      ] },
    ];
  }

  function itemHTML(it) {
    if (it.sel) {
      return `<select class="rp-select" data-sel="${it.sel}" title="${esc(it.t)}" aria-label="${esc(it.t)}" style="width:${it.w}px">${it.opts.map(([v, l]) => `<option value="${esc(v)}"${it.sel === 'font' && v ? ` style="font-family:${esc(cssFont(v))}"` : ''}>${esc(l)}</option>`).join('')}</select>`;
    }
    const cls = ['rp-btn', it.l && !it.s ? 'rp-wl' : '', it.pop ? 'rp-has-pop' : ''].filter(Boolean).join(' ');
    const data = it.pop ? `data-pop="${it.pop}"` : `data-cmd="${esc(it.c)}"`;
    const pressed = it.tog ? ' aria-pressed="false"' : '';
    const label = it.l && !it.s ? `<span class="rp-lbl">${esc(it.l)}</span>` : '';
    const btn = `<button type="button" class="${cls}" ${data}${it.cell ? ' data-cell="1"' : ''} title="${esc(it.t)}" aria-label="${esc(it.l || it.t)}"${pressed}>${it.i}${label}${it.pop && !it.split ? ICON.caret : ''}</button>`;
    if (it.split) {
      return `<span class="rp-split"><button type="button" class="rp-btn" data-cmd="${it.split}" title="${esc(it.t)}" aria-label="${esc(it.t)}">${it.i}</button><button type="button" class="rp-btn rp-split-arrow" data-pop="${it.pop}" title="${esc(it.t)}…" aria-label="${esc(it.t)}…">${ICON.caret}</button></span>`;
    }
    return btn;
  }
  function renderRibbon() {
    const spec = ribbonSpec();
    const tabs = $('#rp-tabs');
    const panel = $('#rp-panel');
    tabs.innerHTML = spec.map((t) => `<button type="button" role="tab" class="rp-tab${t.ctx ? ' is-ctx' : ''}" data-tab="${t.id}" id="rp-tab-${t.id}" aria-controls="rp-tp-${t.id}" aria-selected="false"${t.ctx ? ' hidden' : ''}>${esc(t.label)}</button>`).join('');
    panel.innerHTML = spec.map((t) => `<div class="rp-tabpanel" role="tabpanel" id="rp-tp-${t.id}" data-panel="${t.id}" aria-labelledby="rp-tab-${t.id}" hidden>${t.groups.map((g) => `
      <div class="rp-group" role="group" aria-label="${esc(g.label)}">
          ${[...(g.big || []), ...(g.rows || []).flat()].map(itemHTML).join('')}
      </div>`).join('<span class="rp-gsep" aria-hidden="true"></span>')}</div>`).join('');
    if (!spec.some((t) => t.id === ribbonTab) || ribbonTab === 'img') ribbonTab = 'home';
    showTab(ribbonTab);
    syncColorBars();
    const az = $('[data-sel="autosave"]', panel);
    if (az) az.value = String(autosaveMin);
  }
  // Şerit katlanınca yalnız sekmeler kalır; sekmeye basınca düğmeler geçici açılır, metne dönünce kapanır
  let folded = !!LS.get('molview.report.fold', false);
  function fold(on, { save = true } = {}) {
    folded = !!on;
    if (save) LS.set('molview.report.fold', folded);
    closePop();
    pane.classList.toggle('rib-folded', folded);
    pane.classList.remove('rib-peek');
    const b = $('#rp-fold');
    b.innerHTML = folded ? ICON.chevDown : ICON.chevUp;
    b.title = folded ? T('Araç çubuğunu göster (Ctrl+F1)', 'Show the toolbar (Ctrl+F1)') : T('Araç çubuğunu gizle (Ctrl+F1)', 'Hide the toolbar (Ctrl+F1)');
    b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-expanded', String(!folded));
  }
  function clickTab(id) {
    if (folded) pane.classList.toggle('rib-peek', !(pane.classList.contains('rib-peek') && ribbonTab === id));
    showTab(id);
  }
  function showTab(id) {
    ribbonTab = id;
    if (id !== 'img') LS.set('molview.report.tab', id);
    $$('.rp-tab', pane).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === id)));
    $$('.rp-tabpanel', pane).forEach((p) => { p.hidden = p.dataset.panel !== id; });
    closePop();
  }
  function syncColorBars() {
    const set = (k, v) => { const b = pane && $(`[data-bar="${k}"]`, pane); if (b) b.style.background = `#${v}`; };
    if (!pane) return;
    $$('[data-bar="color"]', pane).forEach((b) => { b.style.background = `#${lastColor}`; });
    $$('[data-bar="hl"]', pane).forEach((b) => { b.style.background = `#${lastHl}`; });
    set('cell', lastCell);
  }

  let syncQueued = false;
  function syncToolbar() {
    if (!pane || syncQueued) return;
    syncQueued = true;
    W().requestAnimationFrame(() => {
      syncQueued = false;
      if (!editing()) return;
      const st = (c) => { try { return D().queryCommandState(c); } catch { return false; } };
      const press = (c, on) => $$(`[data-cmd="${c}"]`, pane).forEach((b) => b.setAttribute('aria-pressed', String(!!on)));
      for (const c of ['bold', 'italic', 'underline', 'strikeThrough', 'subscript', 'superscript', 'insertUnorderedList', 'insertOrderedList']) press(c, st(c));
      const b = currentBlock();
      const al = b ? (b.style.textAlign || (b.closest('[style*="text-align"]') && b.closest('[style*="text-align"]').style.textAlign) || 'left') : 'left';
      press('alignLeft', al === 'left' || al === 'start');
      press('alignCenter', al === 'center');
      press('alignRight', al === 'right');
      press('alignJustify', al === 'justify');
      const tg = b ? b.tagName.toLowerCase() : 'p';
      const tag = b && b.closest('blockquote') ? 'blockquote' : (/^h[123]$/.test(tg) ? tg : 'p');
      const styleSel = $('[data-sel="style"]', pane);
      if (styleSel && D().activeElement !== styleSel) styleSel.value = tag;
      press('painter', !!painter);
      const r = selRange() || savedRange;
      let el = r ? r.startContainer : null;
      if (el && el.nodeType === 3) el = el.parentElement;
      if (el && editor.contains(el)) {
        const cs = W().getComputedStyle(el);
        const fs = $('[data-sel="font"]', pane);
        if (fs && D().activeElement !== fs) fs.value = fontOf(cs.fontFamily) || '';
        const ss = $('[data-sel="size"]', pane);
        if (ss && D().activeElement !== ss) { const pt = Math.round(parseFloat(cs.fontSize) * 0.75 * 2) / 2; ss.value = SIZES.includes(pt) ? String(pt) : ''; }
      }
      const inCell = !!currentCell();
      $$('[data-cell]', pane).forEach((x) => { x.disabled = !inCell; });
      const p = (cur && cur.page) || {};
      press('orient:portrait', p.orient !== 'landscape');
      press('orient:landscape', p.orient === 'landscape');
      for (const m of Object.keys(MARGINS)) press(`margin:${m}`, (p.margin || 'normal') === m);
      press('nav', sideMode === 'nav');
      press('stats', sideMode === 'stats');
      const zs = $('[data-sel="zoom"]', pane);
      if (zs) { if (![...zs.options].some((o) => +o.value === zoom)) zs.insertAdjacentHTML('beforeend', `<option value="${zoom}">%${zoom}</option>`); zs.value = String(zoom); }
      const direct = inWorkspace();
      $$('[data-cmd="pdfDirect"], [data-cmd="wordDirect"]', pane).forEach((x) => { x.disabled = !direct; x.title = direct ? x.title.split(' — ')[0] : `${x.title.split(' — ')[0]} — ${T('önce projeyi çalışma alanına kaydedin', 'save the project to the workspace first')}`; });
    });
  }

  function setZoom(z) {
    zoom = Math.max(50, Math.min(200, Math.round(z)));
    LS.set('molview.report.zoom', zoom);
    applyPage();
    syncStatus();
  }
  function fitWidth() {
    const sc = $('#rp-scroll');
    if (!sc || !sheet) return;
    const w = sheet.offsetWidth / (zoom / 100) || sheet.getBoundingClientRect().width / (zoom / 100);
    setZoom(((sc.clientWidth - 40) / w) * 100);
  }
  function setPage(key, val) {
    if (!cur) return;
    cur.page = { ...cur.page, [key]: val };
    applyPage();
    touched();
    syncStatus();
    syncToolbar();
  }

  /* ---------- Komutlar ---------- */
  const NATIVE = new Set(['bold', 'italic', 'underline', 'strikeThrough', 'subscript', 'superscript', 'insertUnorderedList', 'insertOrderedList', 'undo', 'redo']);
  function run(cmd) {
    if (!editing()) return;
    if (NATIVE.has(cmd)) { exec(cmd); syncToolbar(); return; }
    const [a, b, c] = cmd.split(':');
    switch (a) {
      case 'save': save(); break;
      case 'saveNote': openSide('versions', { focus: '#rp-ver-note' }); break;
      case 'saveCopy': { const cpy = duplicateReport(cur.id); if (cpy) { toast(`${T('Kopya oluşturuldu', 'Copy created')}: ${cpy.name}`); openReport(cpy.id); } break; }
      case 'saveTpl': openSide('tpl', { focus: '#rp-tpl-name' }); break;
      case 'pdf': exportPDF(); break;
      case 'word': exportWord(); break;
      case 'pdfDirect': exportPDF({ direct: true }); break;
      case 'wordDirect': exportWord({ direct: true }); break;
      case 'html': exportHTML(); break;
      case 'props': openSide('props'); break;
      case 'versions': openSide('versions'); break;
      case 'gallery': showGallery(); break;
      case 'dock': if (M3D.reportDock) M3D.reportDock(); break;
      case 'paste': paste(); break;
      case 'cut': restoreRange(); D().execCommand('cut'); changed(); break;
      case 'copy': restoreRange(); D().execCommand('copy'); break;
      case 'painter': if (painter) { painter = null; pane.classList.remove('is-painting'); syncToolbar(); } else startPainter(); break;
      case 'grow': growFont(1); break;
      case 'shrink': growFont(-1); break;
      case 'clear': clearFormat(); break;
      case 'colorApply': applyColor(lastColor); break;
      case 'hlApply': applyHighlight(lastHl); break;
      case 'outdent': indent(-1); break;
      case 'indent': indent(1); break;
      case 'alignLeft': setAlign('left'); break;
      case 'alignCenter': setAlign('center'); break;
      case 'alignRight': setAlign('right'); break;
      case 'alignJustify': setAlign('justify'); break;
      case 'hr': insertHTML('<hr><p><br></p>'); break;
      case 'style': setStyle(b); break;
      case 'find': openFind(false); break;
      case 'replace': openFind(true); break;
      case 'selectAll': editor.focus(); selectNode(editor); break;
      case 'pageBreak': insertHTML('<hr class="rp-pagebreak"><p><br></p>'); break;
      case 'toc': insertToc(); break;
      case 'image': pickImage(); break;
      case 'ins': runInsert(b); break;
      case 'time': insertHTML(esc(nowTime())); break;
      case 'tbl': tableOp(b); break;
      case 'orient': setPage('orient', b); break;
      case 'margin': setPage('margin', b); break;
      case 'zoom100': setZoom(100); break;
      case 'zoomIn': setZoom(zoom + 10); break;
      case 'zoomOut': setZoom(zoom - 10); break;
      case 'pageWidth': fitWidth(); break;
      case 'nav': if (sideMode === 'nav') closeSide(); else openSide('nav'); break;
      case 'stats': if (sideMode === 'stats') closeSide(); else openSide('stats'); break;
      case 'mol': molAction(b); break;
      case 'img': imgOp(b, c === undefined ? undefined : (/^-?\d+$/.test(c) ? +c : c)); break;
      default: break;
    }
  }

  /* ---------- Açılır paneller (renk, harf, aralık, tablo, simge) ---------- */
  let popFor = null;
  function closePop() {
    const p = $('#rp-pop');
    if (p) { p.hidden = true; p.innerHTML = ''; }
    if (popFor) popFor.setAttribute('aria-expanded', 'false');
    popFor = null;
  }
  function openPop(kind, btn) {
    const p = $('#rp-pop');
    if (popFor === btn) { closePop(); return; }
    closePop();
    rememberRange();
    const sw = (list, attr) => `<div class="rp-swatches">${list.map((h) => `<button type="button" class="rp-sw" ${attr}="${h}" style="background:#${h}" title="#${h}" aria-label="#${h}"></button>`).join('')}</div>`;
    let html = '';
    if (kind === 'color') html = `<button type="button" class="rp-pop-item" data-color="">${T('Otomatik', 'Automatic')}</button>${sw(TEXT_COLORS, 'data-color')}`;
    else if (kind === 'hl') html = `${sw(HL_COLORS, 'data-hl')}<button type="button" class="rp-pop-item" data-hl="">${T('Renk yok', 'No colour')}</button>`;
    else if (kind === 'cell') html = `${sw(CELL_COLORS, 'data-cellc')}<button type="button" class="rp-pop-item" data-cellc="">${T('Renk yok', 'No colour')}</button>`;
    else if (kind === 'case') {
      html = [['sentence', T('Cümle düzeni.', 'Sentence case.')], ['lower', T('küçük harf', 'lowercase')], ['upper', T('BÜYÜK HARF', 'UPPERCASE')], ['title', T('Her Sözcük Büyük Harfle', 'Capitalize Each Word')]]
        .map(([k, l]) => `<button type="button" class="rp-pop-item" data-case="${k}" data-noi18n>${esc(l)}</button>`).join('');
    } else if (kind === 'spacing') {
      const b = currentBlock();
      const curV = b ? lineOf(b.style.lineHeight) || 1.15 : 1.15;
      html = [1, 1.15, 1.5, 2, 2.5, 3].map((v) => `<button type="button" class="rp-pop-item${Math.abs(v - curV) < 0.01 ? ' is-on' : ''}" data-line="${v}">${String(v.toFixed(v % 1 ? 2 : 1)).replace(/0$/, '').replace('.', isEn() ? '.' : ',')}</button>`).join('');
    } else if (kind === 'table') {
      let cells = '';
      for (let r = 1; r <= 8; r++) for (let c = 1; c <= 10; c++) cells += `<button type="button" class="rp-tg" data-r="${r}" data-c="${c}" aria-label="${r} × ${c}"></button>`;
      html = `<div class="rp-tg-label" id="rp-tg-label">${T('Tablo ekle', 'Insert table')}</div><div class="rp-tgrid">${cells}</div>`;
    } else if (kind === 'calc') {
      html = calcItems().map((it) => `<button type="button" class="rp-pop-item" data-cmd="${it.c}" title="${esc(it.t)}">${esc(it.l)}</button>`).join('');
    } else if (kind === 'special') {
      html = `<div class="rp-chars">${SPECIAL.map((ch) => `<button type="button" class="rp-ch" data-ch="${esc(ch)}" data-noi18n>${esc(ch)}</button>`).join('')}</div>`;
    }
    p.innerHTML = html;
    p.dataset.kind = kind;
    p.hidden = false;
    const r = btn.getBoundingClientRect();
    const host = pane.getBoundingClientRect();
    p.style.left = '0px';
    p.style.top = '0px';
    const pw = p.offsetWidth;
    p.style.left = `${Math.max(6, Math.min(host.width - pw - 6, r.left - host.left))}px`;
    p.style.top = `${r.bottom - host.top + 4}px`;
    popFor = btn;
    btn.setAttribute('aria-expanded', 'true');
  }
  function onPopClick(e) {
    const t = e.target.closest('button');
    if (!t) return;
    const d = t.dataset;
    if (d.cmd) { closePop(); run(d.cmd); return; }
    if ('color' in d) applyColor(d.color || null);
    else if ('hl' in d) applyHighlight(d.hl || null);
    else if ('cellc' in d) cellColor(d.cellc || null);
    else if (d.case) changeCase(d.case);
    else if (d.line) setLine(parseFloat(d.line));
    else if (d.r) {
      const tc = currentCell();
      if (tc) { savedRange = null; const tb = tc.closest('table'); const pp = D().createElement('p'); pp.innerHTML = '<br>'; tb.after(pp); selectNode(pp); }
      const had = new Set(editor.querySelectorAll('table'));
      insertHTML(tableHTML(+d.r, +d.c));
      // Word'deki gibi imleç yeni tablonun ilk hücresine gelir
      const nt = [...editor.querySelectorAll('table')].find((x) => !had.has(x));
      const first = nt && nt.querySelector('th, td');
      if (first) { const r = D().createRange(); r.selectNodeContents(first); r.collapse(true); const sel = W().getSelection(); sel.removeAllRanges(); sel.addRange(r); rememberRange(); syncToolbar(); }
    }
    else if (d.ch) { restoreRange(); D().execCommand('insertText', false, d.ch); rememberRange(); changed(); return; } // simge paneli açık kalır
    else return;
    closePop();
  }

  /* ---------- Bul ve değiştir ---------- */
  const hlApi = () => !!(W().CSS && W().CSS.highlights && W().Highlight);
  function clearHighlights() { if (hlApi()) { W().CSS.highlights.delete('rp-find'); W().CSS.highlights.delete('rp-find-cur'); } }
  function openFind(withReplace) {
    const bar = $('#rp-find');
    bar.hidden = false;
    bar.classList.toggle('with-replace', !!withReplace);
    const r = selRange();
    const q = $('#rp-find-q');
    if (r && !r.collapsed && r.toString().length < 80) q.value = r.toString();
    q.focus();
    q.select();
    runFind();
  }
  function closeFind() {
    const bar = $('#rp-find');
    if (bar) bar.hidden = true;
    clearHighlights();
    find.ranges = [];
    find.i = -1;
  }
  function runFind(keepIndex = false) {
    clearHighlights();
    const q = $('#rp-find-q').value;
    find.q = q;
    find.cs = $('#rp-find-case').checked;
    find.ranges = [];
    if (q && editor) {
      const loc = caseLoc();
      const needle = find.cs ? q : q.toLocaleLowerCase(loc);
      const w = D().createTreeWalker(editor, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode()) && find.ranges.length < 2000) {
        const hay = find.cs ? n.data : n.data.toLocaleLowerCase(loc);
        if (hay.length !== n.data.length) continue;
        let i = hay.indexOf(needle);
        while (i >= 0) {
          const r = D().createRange();
          r.setStart(n, i);
          r.setEnd(n, i + needle.length);
          find.ranges.push(r);
          i = hay.indexOf(needle, i + Math.max(1, needle.length));
        }
      }
    }
    if (!keepIndex || find.i >= find.ranges.length) find.i = find.ranges.length ? 0 : -1;
    if (hlApi() && find.ranges.length) W().CSS.highlights.set('rp-find', new (W().Highlight)(...find.ranges));
    showFindCurrent(false);
  }
  function showFindCurrent(select) {
    const c = $('#rp-find-count');
    c.textContent = find.q ? (find.ranges.length ? `${find.i + 1} / ${find.ranges.length}` : T('Bulunamadı', 'No results')) : '';
    if (find.i < 0) { if (hlApi()) W().CSS.highlights.delete('rp-find-cur'); return; }
    const r = find.ranges[find.i];
    if (hlApi()) W().CSS.highlights.set('rp-find-cur', new (W().Highlight)(r));
    const el = r.startContainer.parentElement;
    if (el) scrollToNode(el);
    if (select) { const s = W().getSelection(); s.removeAllRanges(); s.addRange(r); rememberRange(); }
  }
  function findStep(d) {
    if (!find.ranges.length) return;
    find.i = (find.i + d + find.ranges.length) % find.ranges.length;
    showFindCurrent(false);
  }
  function replaceOne() {
    if (find.i < 0 || !find.ranges[find.i]) return;
    const rep = $('#rp-find-r').value;
    const r = find.ranges[find.i];
    editor.focus({ preventScroll: true });
    const s = W().getSelection();
    s.removeAllRanges();
    s.addRange(r);
    D().execCommand('insertText', false, rep);
    changed();
    runFind(true);
  }
  function replaceAll() {
    if (!find.ranges.length) return;
    const rep = $('#rp-find-r').value;
    const n = find.ranges.length;
    editor.focus({ preventScroll: true });
    const s = W().getSelection();
    for (let i = find.ranges.length - 1; i >= 0; i--) {
      s.removeAllRanges();
      s.addRange(find.ranges[i]);
      D().execCommand('insertText', false, rep);
    }
    changed();
    runFind();
    toast(`${n} ${T('yer değiştirildi', n === 1 ? 'replacement made' : 'replacements made')}`);
  }

  /* ---------- Yan panel: özellikler, sürümler, şablon, gezinti, sayım ---------- */
  function openSide(mode, { focus } = {}) {
    sideMode = mode;
    $('#rp-side').hidden = false;
    pane.classList.add('has-side');
    renderSide();
    syncToolbar();
    if (focus) { const f = $(focus); if (f) f.focus(); }
  }
  function closeSide() {
    sideMode = null;
    const s = $('#rp-side');
    if (s) s.hidden = true;
    if (pane) pane.classList.remove('has-side');
    syncToolbar();
  }
  function renderSide() {
    const box = $('#rp-side-body');
    const title = $('#rp-side-title');
    if (!box || !sideMode || !cur) return;
    if (sideMode === 'props') {
      title.textContent = T('Belge özellikleri', 'Document properties');
      const s = stats();
      box.innerHTML = `
        <form id="rp-props-form" class="rp-form">
          <label>${T('Rapor adı', 'Report name')}<input id="rp-p-name" maxlength="140" value="${esc(cur.name)}" data-noi18n></label>
          <div class="rp-form-2">
            <label>${T('Durum', 'Status')}<select id="rp-p-status">${Object.keys(STATUS).map((k) => `<option value="${k}"${k === cur.status ? ' selected' : ''}>${esc(statusText(k))}</option>`).join('')}</select></label>
            <label>${T('Revizyon', 'Revision')}<input id="rp-p-rev" maxlength="12" value="${esc(cur.rev || '00')}" data-noi18n></label>
          </div>
          <label>${T('Hazırlayan', 'Author')}<input id="rp-p-author" maxlength="120" value="${esc(cur.author)}" data-noi18n></label>
          <label>${T('Konu', 'Subject')}<input id="rp-p-subject" maxlength="250" value="${esc(cur.subject)}" data-noi18n></label>
          <label>${T('Anahtar sözcükler', 'Keywords')}<input id="rp-p-keywords" maxlength="250" value="${esc(cur.keywords)}" placeholder="${esc(T('virgülle ayırın', 'comma separated'))}" data-noi18n></label>
          <label>${T('Açıklama', 'Description')}<textarea id="rp-p-desc" maxlength="1000" rows="3" data-noi18n>${esc(cur.description)}</textarea></label>
          <div class="rp-form-acts">
            <button type="button" class="btn ghost small" id="rp-p-bump" title="${esc(T('Revizyonu bir artır ve durumu Taslak yap', 'Increase the revision by one and set the status to Draft'))}">${T('Yeni revizyon', 'New revision')}</button>
            <button type="submit" class="btn primary small" id="rp-p-apply">${T('Uygula', 'Apply')}</button>
          </div>
        </form>
        <dl class="rp-facts">
          <dt>${T('Şablon', 'Template')}</dt><dd>${esc(TEMPLATES[cur.template] ? TEMPLATES[cur.template].label() : T('Boş / özel', 'Blank / custom'))}</dd>
          <dt>${T('Oluşturulma', 'Created')}</dt><dd>${esc(fmtDT(cur.created))}</dd>
          <dt>${T('Son değişiklik', 'Modified')}</dt><dd>${esc(fmtDT(cur.updated))}</dd>
          <dt>${T('Sürümler', 'Versions')}</dt><dd>${cur.versions.length}</dd>
          <dt>${T('Sayfa', 'Pages')}</dt><dd>~${s.pages} · ${cur.page.orient === 'landscape' ? T('Yatay', 'Landscape') : T('Dikey', 'Portrait')} · ${esc({ narrow: T('Dar', 'Narrow'), normal: 'Normal', wide: T('Geniş', 'Wide') }[cur.page.margin])}</dd>
        </dl>
        <p class="rp-side-hint">${T('Özellikler PDF altbilgisine (belge no · Rev. · ad) ve Word belgesinin özelliklerine yazılır.', 'Properties are written to the PDF footer (document no · Rev. · name) and to the Word document properties.')}</p>`;
    } else if (sideMode === 'versions') {
      title.textContent = T('Sürüm geçmişi', 'Version history');
      const list = cur.versions.map((v, i) => ({ v, i })).reverse();
      const st = projectState();
      box.innerHTML = `
        <div class="rp-form">
          <label>${T('Sürüm notu', 'Version note')}<input id="rp-ver-note" maxlength="200" placeholder="${esc(T('Örn. müşteri yorumları işlendi', 'e.g. customer comments addressed'))}" data-noi18n></label>
          <div class="rp-form-acts"><button type="button" class="btn primary small" id="rp-ver-save">${T('Sürüm olarak kaydet', 'Save as version')}</button></div>
          <p class="rp-side-hint">${T('Her kaydetmede, değişiklik varsa otomatik bir sürüm oluşur (en çok 15 sürüm saklanır).', 'Each save creates a version automatically when something changed (up to 15 versions are kept).')}${st.dirty ? ` <b>${T('Kaydedilmemiş değişiklikler var.', 'There are unsaved changes.')}</b>` : ''}</p>
        </div>
        ${list.length ? `<ol class="rp-ver-list">${list.map(({ v, i }) => `
          <li data-vi="${i}">
            <div class="rp-ver-top"><b>${esc(fmtDT(v.at))}</b><span>Rev. ${esc(v.rev || '00')}</span></div>
            ${v.by ? `<div class="rp-ver-by" data-noi18n>${esc(v.by)}</div>` : ''}
            ${v.note ? `<div class="rp-ver-note" data-noi18n>${esc(v.note)}</div>` : ''}
            <div class="rp-ver-acts"><button type="button" class="btn ghost small" data-vact="preview">${T('Önizle', 'Preview')}</button><button type="button" class="btn ghost small" data-vact="restore">${T('Geri yükle', 'Restore')}</button></div>
          </li>`).join('')}</ol>` : `<p class="rp-side-hint">${T('Henüz kaydedilmiş sürüm yok.', 'No saved versions yet.')}</p>`}
        <div class="rp-ver-preview" id="rp-ver-preview" hidden></div>`;
    } else if (sideMode === 'tpl') {
      title.textContent = T('Şablon olarak kaydet', 'Save as template');
      const uts = userTemplates();
      box.innerHTML = `
        <form id="rp-tpl-form" class="rp-form">
          <label>${T('Şablon adı', 'Template name')}<input id="rp-tpl-name" maxlength="80" required value="${esc(cur.name)}" data-noi18n></label>
          <label>${T('Açıklama', 'Description')}<input id="rp-tpl-desc" maxlength="200" data-noi18n></label>
          <label class="rp-check"><input type="checkbox" id="rp-tpl-noimg" checked> ${T('Yapı görüntüleri şablona katılmasın', 'Leave structure images out of the template')}</label>
          <div class="rp-form-acts"><button type="submit" class="btn primary small" id="rp-tpl-save">${T('Şablonu kaydet', 'Save template')}</button></div>
          <p class="rp-side-hint">${T('Kayıtlı şablonlar Raporlar sayfasında "Şablonlarım" altında, bütün projelerde görünür.', 'Saved templates appear under "My templates" on the Reports page, in every project.')}</p>
        </form>
        ${uts.length ? `<h4 class="rp-side-h">${T('Şablonlarım', 'My templates')}</h4><ul class="rp-ut-list">${uts.map((t) => `<li data-utid="${esc(t.id)}"><span data-noi18n>${esc(t.name)}</span><button type="button" class="rp-ic" data-utdel="1" title="${esc(T('Şablonu sil', 'Delete template'))}" aria-label="${esc(T('Şablonu sil', 'Delete template'))}">${ICON.trash}</button></li>`).join('')}</ul>` : ''}`;
    } else if (sideMode === 'nav') {
      title.textContent = T('Gezinti', 'Navigation');
      const hs = $$('h1, h2, h3', editor).filter((h) => h.textContent.trim());
      box.innerHTML = hs.length
        ? `<ul class="rp-nav-list">${hs.map((h, i) => `<li><button type="button" class="rp-nav-${h.tagName.toLowerCase()}" data-nav="${i}" data-noi18n>${esc(h.textContent.trim().slice(0, 90))}</button></li>`).join('')}</ul>`
        : `<p class="rp-side-hint">${T('Belgede başlık yok. Giriş › Stiller ile Başlık 1–3 kullanın; burada listelenir.', 'There are no headings. Use Home › Styles › Heading 1–3; they are listed here.')}</p>`;
    } else if (sideMode === 'stats') {
      title.textContent = T('Sözcük sayımı', 'Word count');
      const s = stats();
      box.innerHTML = `<dl class="rp-facts rp-facts-num">
        <dt>${T('Sayfa (yaklaşık)', 'Pages (approx.)')}</dt><dd>${s.pages}</dd>
        <dt>${T('Sözcük', 'Words')}</dt><dd>${s.words}</dd>
        <dt>${T('Karakter (boşluksuz)', 'Characters (no spaces)')}</dt><dd>${s.charsNoSpace}</dd>
        <dt>${T('Karakter (boşluklu)', 'Characters (with spaces)')}</dt><dd>${s.chars}</dd>
        <dt>${T('Paragraf', 'Paragraphs')}</dt><dd>${s.paras}</dd>
        <dt>${T('Başlık', 'Headings')}</dt><dd>${s.headings}</dd>
        <dt>${T('Tablo', 'Tables')}</dt><dd>${s.tables}</dd>
        <dt>${T('Resim', 'Pictures')}</dt><dd>${s.images}</dd></dl>`;
    }
  }
  function onSideClick(e) {
    const t = e.target;
    if (t.closest('#rp-side-close')) { closeSide(); return; }
    if (t.closest('#rp-p-bump')) {
      const n = parseInt($('#rp-p-rev').value, 10);
      $('#rp-p-rev').value = String(Number.isFinite(n) ? n + 1 : 1).padStart(2, '0');
      $('#rp-p-status').value = 'taslak';
      return;
    }
    if (t.closest('#rp-ver-save')) { save({ note: $('#rp-ver-note').value }); return; }
    const va = t.closest('[data-vact]');
    if (va) {
      const i = +va.closest('[data-vi]').dataset.vi;
      const v = cur.versions[i];
      if (!v) return;
      if (va.dataset.vact === 'restore') { restoreVersion(i); return; }
      const pv = $('#rp-ver-preview');
      pv.hidden = false;
      pv.innerHTML = `<div class="rp-ver-pv-head"><b>${esc(fmtDT(v.at))}</b><button type="button" class="btn primary small" data-vact="restore" data-vi="${i}">${T('Bu sürümü geri yükle', 'Restore this version')}</button></div>${mini(sanitize(v.html), cur.page)}`;
      return;
    }
    const nav = t.closest('[data-nav]');
    if (nav) {
      const hs = $$('h1, h2, h3', editor).filter((h) => h.textContent.trim());
      const h = hs[+nav.dataset.nav];
      if (h) { scrollToNode(h); editor.focus({ preventScroll: true }); const r = D().createRange(); r.selectNodeContents(h); r.collapse(false); const s = W().getSelection(); s.removeAllRanges(); s.addRange(r); rememberRange(); }
      return;
    }
    const ud = t.closest('[data-utdel]');
    if (ud) { deleteUserTemplate(ud.closest('[data-utid]').dataset.utid); renderSide(); return; }
  }
  function onSideSubmit(e) {
    e.preventDefault();
    if (e.target.id === 'rp-props-form') {
      cur.name = $('#rp-p-name').value.trim() || cur.name;
      const prevStatus = cur.status;
      cur.status = STATUS[$('#rp-p-status').value] ? $('#rp-p-status').value : 'taslak';
      if (cur.status !== prevStatus) logRep(cur, 'status', cur.status);
      cur.rev = $('#rp-p-rev').value.trim().slice(0, 12) || '00';
      cur.author = $('#rp-p-author').value.trim();
      cur.subject = $('#rp-p-subject').value.trim();
      cur.keywords = $('#rp-p-keywords').value.trim();
      cur.description = $('#rp-p-desc').value.trim();
      // Başlık bloğundaki revizyon ve durum hücreleri de güncellenir
      const head = editor.querySelector('table.rp-head');
      if (head) {
        for (const th of head.querySelectorAll('th')) {
          const k = th.textContent.trim();
          const td = th.nextElementSibling;
          if (!td) continue;
          if (k === 'Revizyon' || k === 'Revision') td.textContent = cur.rev;
          if (k === 'Durum' || k === 'Status') td.textContent = statusText(cur.status);
        }
      }
      $('#rp-name').value = cur.name;
      changed();
      renderSide();
      toast(T('Belge özellikleri güncellendi.', 'Document properties updated.'));
    } else if (e.target.id === 'rp-tpl-form') {
      const name = $('#rp-tpl-name').value.trim();
      if (!name) return;
      if (saveUserTemplate({ name, desc: $('#rp-tpl-desc').value.trim(), noImages: $('#rp-tpl-noimg').checked })) renderSide();
    }
  }

  /* ---------- Bağlantılar ---------- */
  function onGalleryClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const card = b.closest('.rp-card');
    const act = b.dataset.act;
    if (act === 'open') openReport(card.dataset.rid);
    else if (act === 'new') createReport(card.dataset.tpl);
    else if (act === 'new-user') { const t = userTemplates().find((x) => x.id === card.dataset.utpl); if (t) createReport('', { userTpl: t }); }
    else if (act === 'del-user') { deleteUserTemplate(card.dataset.utpl); renderGallery(); }
    else if (act === 'dup') { duplicateReport(card.dataset.rid); renderGallery(); }
    else if (act === 'del') { $('.rp-card-confirm', card).hidden = false; $('.rp-card-acts', card).hidden = true; }
    else if (act === 'del-no') { $('.rp-card-confirm', card).hidden = true; $('.rp-card-acts', card).hidden = false; }
    else if (act === 'del-yes') { deleteReport(card.dataset.rid); renderGallery(); syncStatus(); }
  }

  // Ekranın bulunduğu belgeye bağlı olanlar: yazım varsayılanları, seçim izleme, açılır kutuyu kapatma
  const heard = new WeakSet();
  function listen() {
    const d = D();
    if (heard.has(d)) return;
    heard.add(d);
    try { d.execCommand('defaultParagraphSeparator', false, 'p'); d.execCommand('styleWithCSS', false, false); } catch { /* eski motor */ }
    d.addEventListener('mousedown', (e) => { if (popFor && !e.target.closest('#rp-pop') && !e.target.closest('[data-pop]')) closePop(); });
    d.addEventListener('selectionchange', () => {
      if (d !== D() || !editor || !editing() || !onScreen()) return;
      const sel = W().getSelection();
      if (sel && sel.rangeCount && editor.contains(sel.getRangeAt(0).commonAncestorContainer)) { rememberRange(); syncToolbar(); }
    });
  }
  /** Rapor ekranı şu an görünüyor mu (ana pencerede Rapor görünümü ya da açık rapor penceresi). */
  function onScreen() {
    const st = pane && pane.closest('.stage');
    return !!st && st.dataset.view === 'report' && !(own() && own().isOpen() && !own().isShown());
  }

  function wire() {
    if (wired) return;
    pane = $('#report-pane');
    editor = $('#rp-editor');
    sheet = $('#rp-sheet');
    if (!pane || !editor) return;
    wired = true;
    pane.dataset.mode = 'gallery';
    listen();
    renderRibbon();
    fold(folded, { save: false });
    if ($('#rp-molbox')) {
      const lbl = { '#rp-molbox-stop': T('Durdur', 'Stop'), '#rp-molbox-replace': T('Değiştir', 'Replace'), '#rp-molbox-below': T('Altına ekle', 'Add below'), '#rp-molbox-copy': T('Kopyala', 'Copy') };
      for (const [k, v] of Object.entries(lbl)) $(k).textContent = v;
      $('#rp-molbox-close').textContent = '✕';
      $('#rp-molbox-close').title = T('Kapat', 'Close');
      $('#rp-molbox-close').setAttribute('aria-label', T('Kapat', 'Close'));
      $('#rp-molbox').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
      $('#rp-molbox-close').addEventListener('click', closeMolbox);
      $('#rp-molbox-stop').addEventListener('click', () => { if (M3D.Mol && M3D.Mol.abortRewrite) M3D.Mol.abortRewrite(); });
      $('#rp-molbox-replace').addEventListener('click', () => molApply('replace'));
      $('#rp-molbox-below').addEventListener('click', () => molApply('below'));
      $('#rp-molbox-copy').addEventListener('click', () => molApply('copy'));
    }

    $('#rp-gallery').addEventListener('click', onGalleryClick);
    $('#rp-back').addEventListener('click', showGallery);
    $('#rp-save').addEventListener('click', () => save());
    $('#rp-pdf').addEventListener('click', () => exportPDF());
    $('#rp-word').addEventListener('click', () => exportWord());
    $('#rp-name').addEventListener('input', (e) => { if (cur) { cur.name = e.target.value.trim().slice(0, 140) || cur.name; changed(); } });
    $('#rp-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) clickTab(b.dataset.tab); });
    $('#rp-tabs').addEventListener('dblclick', (e) => { if (e.target.closest('[data-tab]')) fold(!folded); });
    $('#rp-fold').addEventListener('click', () => fold(!folded));
    $('#rp-scroll').addEventListener('mousedown', () => pane.classList.remove('rib-peek'));
    pane.addEventListener('keydown', (e) => { if (e.key === 'F1' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); fold(!folded); } });
    // Sekmeler ve üst çubuk düğmeleri odağı düzenleyiciden almaz (yazmaya kalınan yerden devam edilir)
    for (const sel of ['#rp-tabs', '#rp-save', '#rp-pdf', '#rp-word', '#rp-fold']) $(sel).addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });

    const panel = $('#rp-panel');
    panel.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); }); // düzenleyicinin seçimi korunur
    panel.addEventListener('click', (e) => {
      const p = e.target.closest('[data-pop]');
      if (p) { openPop(p.dataset.pop, p); return; }
      const b = e.target.closest('[data-cmd]');
      if (b && !b.disabled) { closePop(); run(b.dataset.cmd); }
    });
    panel.addEventListener('change', (e) => {
      const s = e.target.closest('[data-sel]');
      if (!s) return;
      const v = s.value;
      if (s.dataset.sel === 'font') { if (v) applyFont(v); }
      else if (s.dataset.sel === 'size') { if (v) applySize(parseFloat(v)); }
      else if (s.dataset.sel === 'style') run(`style:${v}`);
      else if (s.dataset.sel === 'zoom') setZoom(+v);
      else if (s.dataset.sel === 'autosave') { autosaveMin = +v || 0; LS.set('molview.report.autosave', autosaveMin); syncStatus(); toast(autosaveMin ? `${T('Otomatik kaydetme açık', 'Autosave on')}: ${autosaveMin} ${T('dk', 'min')}` : T('Otomatik kaydetme kapalı.', 'Autosave off.')); }
      if (['font', 'size', 'style'].includes(s.dataset.sel)) editor.focus({ preventScroll: true });
    });
    const pop = $('#rp-pop');
    pop.addEventListener('mousedown', (e) => e.preventDefault());
    pop.addEventListener('click', onPopClick);
    pop.addEventListener('mouseover', (e) => {
      const c = e.target.closest('.rp-tg');
      if (!c) return;
      const R = +c.dataset.r;
      const C = +c.dataset.c;
      $$('.rp-tg', pop).forEach((x) => x.classList.toggle('is-on', +x.dataset.r <= R && +x.dataset.c <= C));
      const lb = $('#rp-tg-label');
      if (lb) lb.textContent = `${R} × ${C} ${T('tablo', 'table')}`;
    });

    // Bul / değiştir
    $('#rp-find-q').addEventListener('input', () => runFind());
    $('#rp-find-case').addEventListener('change', () => runFind());
    $('#rp-find-q').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); findStep(e.shiftKey ? -1 : 1); }
      if (e.key === 'Escape') { e.preventDefault(); closeFind(); editor.focus(); }
    });
    $('#rp-find-r').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); replaceOne(); } if (e.key === 'Escape') { closeFind(); editor.focus(); } });
    $('#rp-find-next').addEventListener('click', () => findStep(1));
    $('#rp-find-prev').addEventListener('click', () => findStep(-1));
    $('#rp-find-one').addEventListener('click', replaceOne);
    $('#rp-find-all').addEventListener('click', replaceAll);
    $('#rp-find-close').addEventListener('click', () => { closeFind(); editor.focus(); });
    $('#rp-find-toggle').addEventListener('click', () => $('#rp-find').classList.toggle('with-replace'));

    // Yan panel
    const side = $('#rp-side');
    side.addEventListener('click', onSideClick);
    side.addEventListener('submit', onSideSubmit);

    // Düzenleyici
    editor.addEventListener('input', () => { if (editor.querySelector('font')) normalizeFonts(); changed(); if (find.q && !$('#rp-find').hidden) runFind(true); });
    editor.addEventListener('keyup', () => { rememberRange(); syncToolbar(); });
    editor.addEventListener('mouseup', (e) => {
      rememberRange();
      if (painter) { const r = selRange(); if (r && !r.collapsed) applyPainter(); }
      selectImage(e.target.tagName === 'IMG' ? e.target : null);
      syncToolbar();
    });
    editor.addEventListener('paste', (e) => {
      const cd = e.clipboardData;
      if (!cd) return;
      e.preventDefault();
      const html = cd.getData('text/html');
      if (html) D().execCommand('insertHTML', false, sanitize(html));
      else {
        const text = cd.getData('text/plain');
        if (text) D().execCommand('insertText', false, text);
      }
      changed();
    });
    editor.addEventListener('drop', (e) => {
      // Dışarıdan sürüklenen dosya/HTML denetimsiz girmesin
      if (e.dataTransfer && (e.dataTransfer.files.length || e.dataTransfer.types.includes('text/html'))) e.preventDefault();
    });
    editor.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (k === 'f') { e.preventDefault(); openFind(false); return; }
        if (k === 'h') { e.preventDefault(); openFind(true); return; }
        if (k === 'enter') { e.preventDefault(); rememberRange(); run('pageBreak'); return; }
        if (k === ']' || (k === '>' && e.shiftKey)) { e.preventDefault(); rememberRange(); growFont(1); return; }
        if (k === '[' || (k === '<' && e.shiftKey)) { e.preventDefault(); rememberRange(); growFont(-1); return; }
        if (e.shiftKey && (k === 'l')) { e.preventDefault(); rememberRange(); run('insertUnorderedList'); return; }
        if (k === 'e' && !e.shiftKey) { e.preventDefault(); rememberRange(); setAlign('center'); return; }
        if (k === 'r' && !e.shiftKey) { e.preventDefault(); rememberRange(); setAlign('right'); return; }
        if (k === 'j' && !e.shiftKey) { e.preventDefault(); rememberRange(); setAlign('justify'); return; }
        if (k === 'l' && !e.shiftKey) { e.preventDefault(); rememberRange(); setAlign('left'); return; }
      }
      if (e.key === 'Escape') { if (popFor) closePop(); if (painter) { painter = null; pane.classList.remove('is-painting'); syncToolbar(); } }
      if (e.key === 'Tab') {
        const c = currentCell();
        if (!c) {
          const b = currentBlock();
          if (b && b.tagName === 'LI') { e.preventDefault(); exec(e.shiftKey ? 'outdent' : 'indent'); }
          return;
        }
        e.preventDefault();
        const cells = [...c.closest('table').querySelectorAll('td, th')];
        const next = cells[cells.indexOf(c) + (e.shiftKey ? -1 : 1)];
        if (next) selectNode(next);
        else if (!e.shiftKey) { rememberRange(); tableOp('rowBelow'); const nc = c.parentElement.nextElementSibling; if (nc && nc.firstElementChild) selectNode(nc.firstElementChild); }
      }
    });
    // Ctrl+F / Ctrl+H düzenleyici dışında da (rapor görünümünde) çalışır
    pane.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('#rp-find').hidden && e.target.closest('#rp-find')) closeFind();
    });
    new ResizeObserver(() => { if (popFor) closePop(); }).observe(pane);
    syncStatus();
  }

  /* ---------- Mol: seçili metni düzenle, köşeli parantezli alanları doldur ---------- */
  const MOL_LIMIT = 6000;
  const MOL_TASKS = {
    fix: () => T('Düzeltiliyor', 'Correcting'),
    short: () => T('Kısaltılıyor', 'Shortening'),
    expand: () => T('Genişletiliyor', 'Expanding'),
    formal: () => T('Resmîleştiriliyor', 'Making formal'),
    summary: () => T('Özetleniyor', 'Summarising'),
    en: () => T('İngilizceye çevriliyor', 'Translating to English'),
    tr: () => T('Türkçeye çevriliyor', 'Translating to Turkish'),
  };
  let molJob = null;
  // Aralığın düz metni; paragraflar satır sonuyla ayrılır
  function rangeText(r) {
    const d = D().createElement('div');
    d.appendChild(r.cloneContents());
    d.querySelectorAll('br').forEach((n) => n.replaceWith('\n'));
    d.querySelectorAll('p, h1, h2, h3, li, tr, blockquote, div').forEach((n) => n.append('\n'));
    d.querySelectorAll('td, th').forEach((n) => n.append(' | '));
    return d.textContent.replace(/ /g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  // Seçim varsa seçim, yoksa imlecin bulunduğu paragraf
  function molTarget() {
    restoreRange();
    const r = selRange();
    if (!r) return null;
    if (!r.collapsed) {
      const text = rangeText(r);
      if (text) return { range: r.cloneRange(), text };
    }
    const b = blockOf(r.startContainer);
    if (!b || !b.textContent.trim()) return null;
    const rr = D().createRange();
    rr.selectNodeContents(b);
    return { range: rr, text: rangeText(rr), block: b };
  }
  const paras = (t) => String(t || '').split(/\n+/).map((s) => s.trim()).filter(Boolean);
  function renderMolbox() {
    const box = $('#rp-molbox');
    if (!box) return;
    const j = molJob;
    box.hidden = !j;
    if (!j) return;
    $('#rp-molbox-title').textContent = `Mol — ${j.done ? (j.error ? T('Yapılamadı', 'Failed') : T('Öneri hazır', 'Suggestion ready')) : `${MOL_TASKS[j.task]()}…`}`;
    const out = $('#rp-molbox-text');
    out.classList.toggle('is-error', !!j.error);
    out.textContent = j.error || j.out || T('Mol yazıyor…', 'Mol is writing…');
    const ready = j.done && !j.error && !!j.out;
    for (const id of ['#rp-molbox-replace', '#rp-molbox-below', '#rp-molbox-copy']) $(id).disabled = !ready;
    $('#rp-molbox-replace').classList.toggle('ghost', j.task === 'summary');
    $('#rp-molbox-below').classList.toggle('ghost', j.task !== 'summary');
    $('#rp-molbox-stop').hidden = j.done;
  }
  function closeMolbox() {
    if (molJob && !molJob.done && M3D.Mol && M3D.Mol.abortRewrite) M3D.Mol.abortRewrite();
    molJob = null;
    renderMolbox();
  }
  async function molAction(task) {
    if (task === 'fill') { molFill(); return; }
    if (!MOL_TASKS[task]) return;
    if (!M3D.Mol || !M3D.Mol.rewrite) { toast(T('Mol bu sürümde kullanılamıyor.', 'Mol is not available in this version.'), 'error'); return; }
    const t = molTarget();
    if (!t) { toast(T('Önce metin seçin ya da imleci bir paragrafa koyun.', 'Select some text or place the cursor in a paragraph first.'), 'error'); return; }
    if (t.text.length > MOL_LIMIT) { toast(T(`Seçim çok uzun (en fazla ${MOL_LIMIT} karakter). Daha kısa bir bölüm seçin.`, `The selection is too long (max ${MOL_LIMIT} characters). Select a shorter part.`), 'error'); return; }
    if (molJob && !molJob.done && M3D.Mol.abortRewrite) M3D.Mol.abortRewrite();
    const job = { task, range: t.range, block: t.block || null, src: t.text, out: '', done: false, error: '' };
    molJob = job;
    renderMolbox();
    try {
      const out = await M3D.Mol.rewrite({ task, text: t.text, onText: (s) => { if (molJob === job && !job.done) { job.out = s; renderMolbox(); } } });
      if (molJob !== job) return;
      job.out = out;
      if (!out) job.error = T('Mol boş yanıt verdi; yeniden deneyin.', 'Mol returned an empty answer; try again.');
    } catch (e) {
      if (molJob !== job) return;
      job.error = String((e && e.message) || e);
    }
    job.done = true;
    renderMolbox();
  }
  // Öneriyi uygula: 'replace' seçimin yerine, 'below' bulunduğu bloğun altına, 'copy' panoya
  function molApply(mode) {
    const j = molJob;
    if (!j || !j.done || !j.out) return;
    if (mode === 'copy') {
      Promise.resolve(W().navigator.clipboard && W().navigator.clipboard.writeText(j.out))
        .then(() => toast(T('Panoya kopyalandı.', 'Copied to the clipboard.')))
        .catch(() => toast(T('Kopyalanamadı.', 'Could not copy.'), 'error'));
      return;
    }
    if (!editing()) return;
    const list = paras(j.out);
    const htmlOf = () => list.map((p) => `<p>${esc(p)}</p>`).join('');
    const alive = j.range && editor.contains(j.range.commonAncestorContainer);
    if (mode === 'replace') {
      if (!alive) { toast(T('Seçilen metin artık bulunamadı; öneriyi kopyalayıp yapıştırın.', 'The selected text is gone; copy and paste the suggestion.'), 'error'); return; }
      editor.focus({ preventScroll: true });
      const sel = W().getSelection();
      sel.removeAllRanges();
      sel.addRange(j.range);
      if (list.length <= 1) D().execCommand('insertText', false, list[0] || j.out);
      else D().execCommand('insertHTML', false, htmlOf());
      rememberRange();
    } else {
      let n = alive ? j.range.endContainer : null;
      while (n && n.parentNode !== editor) n = n.parentNode;
      if (n && n.parentNode === editor) n.insertAdjacentHTML('afterend', htmlOf());
      else editor.insertAdjacentHTML('beforeend', htmlOf());
    }
    changed();
    molJob = null;
    renderMolbox();
    toast(mode === 'replace' ? T('Metin değiştirildi.', 'Text replaced.') : T('Öneri altına eklendi.', 'Suggestion added below.'));
  }
  function molFill() {
    if (!M3D.Mol || !M3D.Mol.ask) { toast(T('Mol bu sürümde kullanılamıyor.', 'Mol is not available in this version.'), 'error'); return; }
    flush();
    if (!fields().length) { toast(T('Bu raporda doldurulacak köşeli parantezli alan ya da boş bilgi hücresi yok.', 'This report has no bracketed fields or empty info cells to fill.')); return; }
    M3D.Mol.ask(T(
      'Açık raporun boş alanlarını doldur: önce rapor_alanlari aracıyla alanları al; açık yapı, özellikler, güvenlik bilgisi ve proje bilgilerinden doldurabildiklerini rapor_alanlarini_doldur ile yaz. Emin olmadığın alanı boş bırak ve hangilerinin kaldığını kısaca söyle.',
      'Fill the empty fields of the open report: first get them with rapor_alanlari; write what you can fill from the open structure, properties, safety data and project details with rapor_alanlarini_doldur. Leave fields you are unsure about empty and briefly list what remains.'));
  }

  // Doldurulacak alanlar: [ … ] yer tutucuları ve bilgi tablolarındaki (başlıklı) boş hücreler, belge sırasıyla
  const FIELD_RE = /\[([^[\]\n]{1,300})\]/g;
  function fieldList() {
    if (!editor || !editing()) return [];
    const out = [];
    let head = '';
    const w = D().createTreeWalker(editor, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode()) && out.length < 120) {
      if (n.nodeType === 1) {
        if (/^H[1-3]$/.test(n.tagName)) head = n.textContent.trim().slice(0, 120);
        else if (n.tagName === 'TD' && !n.textContent.trim() && !n.querySelector('img, table')) {
          const th = n.previousElementSibling;
          if (th && th.tagName === 'TH' && th.textContent.trim()) out.push({ kind: 'cell', node: n, section: head, label: th.textContent.trim().slice(0, 120) });
        }
        continue;
      }
      FIELD_RE.lastIndex = 0;
      let m;
      while ((m = FIELD_RE.exec(n.data))) {
        const td = n.parentElement && n.parentElement.closest('td');
        const th = td && td.previousElementSibling && td.previousElementSibling.tagName === 'TH' ? td.previousElementSibling.textContent.trim() : '';
        out.push({ kind: 'ph', node: n, start: m.index, len: m[0].length, section: head, label: th.slice(0, 120), hint: m[1].trim().slice(0, 200) });
      }
    }
    return out;
  }
  function fields() {
    return fieldList().map((f, i) => ({ no: i + 1, tur: f.kind === 'ph' ? 'yer_tutucu' : 'bos_hucre', bolum: f.section || '', ...(f.label ? { etiket: f.label } : {}), ...(f.hint ? { ipucu: f.hint } : {}) }));
  }
  // list: [{no, metin}] — numaralar fields() sırasıdır. Sondan başa doğru yazılır (aynı metin düğümündeki konumlar kaymaz).
  function fillFields(list) {
    const all = fieldList();
    const want = new Map();
    for (const x of Array.isArray(list) ? list : []) {
      const no = Math.round(Number(x && x.no));
      const text = String((x && x.metin) == null ? '' : x.metin).replace(/\s+/g, ' ').trim().slice(0, 2000);
      if (no >= 1 && no <= all.length && text) want.set(no, text);
    }
    let done = 0;
    for (let i = all.length - 1; i >= 0; i--) {
      const text = want.get(i + 1);
      if (!text) continue;
      const f = all[i];
      if (f.kind === 'ph') f.node.replaceData(f.start, f.len, text);
      else f.node.textContent = text;
      done++;
    }
    if (done) { changed(); flush(); }
    return { filled: done, left: all.length - done };
  }

  /* ---------- Dış arayüz ---------- */
  M3D.Report = {
    sanitize,
    // Proje dosyasına yazılacak raporlar; commit: kayıt sırasında değişen raporlar için sürüm oluştur
    getAll({ commit = false } = {}) {
      flush();
      if (commit) commitVersions();
      return reports
        .filter((r) => htmlHasContent(r.html) || r.versions.length)
        .map((r) => ({ ...r, html: sanitize(r.html), page: { ...r.page }, versions: r.versions.map((v) => ({ ...v })) }));
    },
    // Projeden yükle (dizi, eski tekil rapor ya da boş)
    setAll(list) {
      wire();
      const arr = Array.isArray(list) ? list : (list && typeof list === 'object' ? [list] : []);
      reports = arr.slice(0, 100).map(normalizeReport).filter(Boolean);
      cur = null;
      lastSavedAt = null;
      wasDirty = false;
      if (editor) editor.innerHTML = '';
      if (pane) { pane.dataset.mode = 'gallery'; closeSide(); closeFind(); closePop(); }
      if (onScreen()) renderGallery();
      syncStatus();
    },
    // Eski arayüzle uyumluluk: ilk rapor
    get() { const a = this.getAll(); return a[0] || null; },
    set(rep) { this.setAll(rep ? [rep] : []); },
    count: () => reports.length,
    list: () => reports.map((r) => ({ id: r.id, name: r.name, status: r.status, rev: r.rev, updated: r.updated, versions: r.versions.length })),
    hasContent: () => { flush(); return reports.some((r) => htmlHasContent(r.html)); },
    isEditing: () => editing(),
    /** Ekran başka bir pencereye taşındı: seçim, açık kutu ve arama vurguları o belgeye göre yenilenir. */
    moved() {
      wire();
      savedRange = null;
      closePop();
      closeFind();
      listen();
      renderRibbon();
      if (editing()) { applyPage(); syncToolbar(); }
    },
    /** Rapor penceresinin kısayolları (menüsü yoktur); işlendiyse true. */
    onKey(e) {
      if (e.altKey || !(e.ctrlKey || e.metaKey)) return false;
      const k = e.key.toLowerCase();
      if (k === 's' && !e.shiftKey) { if (editing() || reports.length) save(); return true; }
      if (k === 'p' && !e.shiftKey) { if (editing()) exportPDF(); return true; }
      if ((k === 'f' || k === 'h') && !e.shiftKey && editing()) { openFind(k === 'h'); return true; }
      return false;
    },
    // Rapor görünümü açıldığında: düzenlenen rapor varsa kalır, yoksa galeri
    activate() {
      wire();
      if (editing()) { applyPage(); syncStatus(); syncToolbar(); return; }
      showGallery();
    },
    showGallery() { wire(); showGallery(); },
    // En son değiştirilen raporu düzenleyicide aç (yoksa galeri)
    openLatest() {
      wire();
      if (!reports.length) { showGallery(); return false; }
      const r = [...reports].sort((a, b) => String(b.updated).localeCompare(String(a.updated)))[0];
      openReport(r.id);
      return true;
    },
    open: (id) => { wire(); openReport(id); },
    create: (key) => { wire(); return createReport(key); },
    // Uygulamanın ürettiği belgeyi (GBF, etiket, uygunluk raporu…) projenin raporlarına kaydet. Aynı adlı taslak
    // rapor varsa güncellenir (sürüm geçmişi kayıtta oluşur); taslak değilse (incelemede/onaylı) yeni rapor açılır.
    upsert({ name, html, template = '', fresh = false } = {}) {
      wire();
      flush();
      const clean = sanitize(html);
      if (!htmlHasContent(clean)) return null;
      const nm = str(name, 140).trim() || T('Rapor', 'Report');
      const tpl = str(template, 40);
      let r = fresh ? null : reports.find((x) => x.name === nm && x.template === tpl && x.status === 'taslak');
      if (r) {
        r.html = clean;
        r.updated = new Date().toISOString();
        if (cur && cur.id === r.id && editor) editor.innerHTML = clean;
      } else {
        r = newReport({ name: uniqueName(nm), template: tpl, html: clean });
        reports.push(r);
      }
      touched();
      logRep(r, 'generate');
      if (onScreen() && pane.dataset.mode === 'gallery') renderGallery();
      return { id: r.id, name: r.name };
    },
    /** Bitmiş bir hesaptan tam hesap raporu: her zaman yeni bir belge (elle düzenlenmiş eskisinin üzerine yazılmaz). */
    async fromCalc(name, build) {
      wire();
      const ctx = await ctxOf();
      ctx.rev = '00';
      return this.upsert({ name, html: await build(calcFrame(ctx)), template: 'hesap', fresh: true });
    },
    /**
     * Hazır bir bloğu rapora ekler (Hesap ekranı › Rapora ekle). Düzenleyicide açık rapor varsa sonuna eklenir;
     * yoksa aynı adlı taslak rapora eklenir, o da yoksa yeni taslak rapor oluşturulur.
     */
    appendBlock(html, { name } = {}) {
      wire();
      const clean = sanitize(html);
      if (!htmlHasContent(clean)) return null;
      if (cur && editor && editing()) {
        flush();
        editor.insertAdjacentHTML('beforeend', clean);
        changed();
        flush();
        touched();
        return { id: cur.id, name: cur.name, appended: true };
      }
      flush();
      const nm = str(name, 140).trim() || T('Rapor', 'Report');
      const r = reports.find((x) => x.name === nm && x.status === 'taslak');
      if (r) {
        r.html = `${r.html || ''}${clean}`;
        r.updated = new Date().toISOString();
        touched();
        return { id: r.id, name: r.name, appended: true };
      }
      const nr = newReport({ name: uniqueName(nm), template: '', html: clean });
      reports.push(nr);
      touched();
      logRep(nr, 'generate');
      if (onScreen() && pane.dataset.mode === 'gallery') renderGallery();
      return { id: nr.id, name: nr.name, appended: false };
    },
    refreshStatus: () => { syncStatus(); syncToolbar(); },
    insert: runInsert,
    run: (cmd) => run(cmd),
    save: (o) => save(o),
    exportPDF: (o) => exportPDF(o),
    exportWord: (o) => exportWord(o),
    exportHTML: (o) => exportHTML(o),
    toBlocks: () => toBlocks(editor),
    templates: () => TEMPLATE_KEYS.slice(),
    // Asistan taslağı: düzenlenen rapora imleç konumuna; rapor açık değilse en son rapora (yoksa yeni
    // boş rapora) sona eklenir. Çağıran Rapor görünümünü açmış olmalıdır.
    async insertDraft(html) {
      wire();
      const clean = sanitize(html);
      if (!clean) return false;
      if (!editing()) {
        flush();
        const latest = reports.slice().sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')))[0];
        if (latest) openReport(latest.id);
        else if (!(await createReport('blank'))) return false;
        savedRange = null; // sona ekle
      }
      insertHTML(clean);
      return true;
    },
    // Açık (ya da en son) raporun düz metni — asistanın rapor_oku aracı için
    text(limit = 8000) {
      flush();
      const r = cur || reports.slice().sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')))[0];
      if (!r) return null;
      const tmp = D().createElement('div');
      tmp.innerHTML = sanitize(r.html);
      tmp.querySelectorAll('h1,h2,h3').forEach((h) => { h.textContent = `\n## ${h.textContent.trim()}\n`; });
      tmp.querySelectorAll('p,li,tr,div').forEach((n) => n.append('\n'));
      tmp.querySelectorAll('td,th').forEach((n) => n.append(' | '));
      const text = tmp.textContent.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
      return { name: r.name, status: r.status || '', rev: r.rev || '', text: text.slice(0, limit), truncated: text.length > limit };
    },
    // Mol: açık rapordaki doldurulacak alanlar ve doldurma
    fields: () => fields(),
    fillFields: (list) => fillFields(list),
    molAction: (task) => molAction(task),
    current: () => (cur ? { id: cur.id, name: cur.name, page: { ...cur.page }, status: cur.status, rev: cur.rev, versions: cur.versions.length } : null),
  };

  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', wire);
  else wire();
})(typeof window !== 'undefined' ? window : globalThis);
