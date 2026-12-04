/*
 * Rapor editörü (sahnede "Rapor" görünümü): projeye bağlı, biçimli rapor ve çalışma notu.
 *
 *   - A4 sayfa görünümünde düzenlenebilir alan; biçim araç çubuğu (paragraf/başlık, kalın, italik,
 *     altı çizili, listeler, tablo, çizgi, geri al/yinele, biçimi temizle).
 *   - Hazır şablonlar: analiz raporu, Ar-Ge çalışma notu, kalite kontrol raporu, mevzuat değerlendirmesi.
 *   - Ekle: başlık bloğu (şirket, belge no, revizyon, tarih, hazırlayan), yapı görüntüsü, özellik tablosu,
 *     güvenlik özeti, dossier bilgileri, imza bloğu, tarih.
 *   - İçerik proje dosyasında saklanır: { html, template, updated }. Yüklemede ve yapıştırmada beyaz
 *     liste temizleyiciden geçer (betik, olay öznitelikleri, dış kaynaklar ayıklanır).
 *   - PDF (masaüstünde gizli pencerede basılır) ve Word (.docx, js/docx.js) olarak kaydedilir.
 *
 * Uygulamadan (js/app.js) bağlam M3D.project üzerinden alınır: reportContext, reportShot, reportFormula,
 * ghsImages, markDirty. Rapor içeriği arayüz çevirisinden muaftır (kullanıcının metni).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const doc = root.document;
  if (!doc) return;

  const $ = (s, el = doc) => el.querySelector(s);
  const isEn = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (tr, en) => (isEn() ? en : tr);
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const toast = (m, k) => (M3D.ui && M3D.ui.toast ? M3D.ui.toast(m, k) : undefined);
  const locale = () => (M3D.I18N && M3D.I18N.locale) || 'tr-TR';
  const today = () => new Date().toLocaleDateString(locale(), { year: 'numeric', month: 'long', day: 'numeric' });

  /* ---------- Beyaz liste temizleyici ---------- */
  const ALLOWED = new Set(['P', 'H1', 'H2', 'H3', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'SUB', 'SUP', 'BR', 'UL', 'OL', 'LI',
    'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'HR', 'IMG', 'FIGURE', 'FIGCAPTION', 'BLOCKQUOTE', 'CODE', 'SPAN']);
  const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'TITLE', 'HEAD', 'NOSCRIPT', 'TEMPLATE',
    'SVG', 'MATH', 'CANVAS', 'VIDEO', 'AUDIO', 'SOURCE', 'TRACK', 'FORM', 'INPUT', 'BUTTON', 'SELECT', 'OPTION', 'TEXTAREA',
    'FRAME', 'FRAMESET', 'BASE', 'DIALOG', 'PICTURE', 'MAP', 'AREA', 'APPLET', 'PORTAL']);
  const CONTAINERS = new Set(['DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE', 'NAV', 'CENTER', 'ADDRESS']);
  const BLOCKS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'TABLE', 'HR', 'FIGURE', 'BLOCKQUOTE', 'PRE', ...CONTAINERS]);
  const CLASSES = new Set(['rp-head', 'rp-sign', 'rp-kv', 'rp-grid', 'rp-figs', 'rp-fig', 'rp-cap', 'rp-muted', 'rp-meta', 'rp-logo', 'rp-ghs', 'rp-note']);
  const IMG_SRC = /^data:image\/(png|jpeg|jpg|gif|webp|svg\+xml)(;base64)?,/i;
  const MAX_IMG = 12 * 1024 * 1024; // tek resim (veri URI) üst sınırı

  // Olay öznitelikleri (onclick=…) ayrıştırılmadan önce etiketlerden ayıklanır: çalışmazlar (CSP engeller ve
  // aşağıdaki beyaz liste zaten atar) ama ayrıştırıcı her biri için konsola güvenlik uyarısı yazar.
  const stripHandlers = (s) => s.replace(/<[a-zA-Z][^>]*>/g, (tag) => tag.replace(/[\s/]+on[a-z-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+)?/gi, ' '));
  function sanitize(html) {
    const src = new DOMParser().parseFromString(`<!doctype html><body>${stripHandlers(String(html || ''))}</body>`, 'text/html').body;
    const out = doc.createElement('div');
    copyChildren(src, out, 0);
    // Başta/sonda boş paragraf yığınlarını sadeleştir
    return out.innerHTML.replace(/^(\s*<p><br><\/p>)+/, '').trim();
  }
  const hasBlockChild = (n) => [...n.children].some((c) => BLOCKS.has(c.tagName));
  function copyChildren(from, to, depth) {
    if (depth > 48) return;
    for (const n of [...from.childNodes]) {
      if (n.nodeType === 3) { to.appendChild(doc.createTextNode(n.data)); continue; }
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
      if (!ALLOWED.has(tag)) { copyChildren(n, to, depth + 1); continue; } // a, font, label… : metin kalır
      let el;
      if (tag === 'IMG') {
        const s = (n.getAttribute('src') || '').trim();
        if (!IMG_SRC.test(s) || s.length > MAX_IMG) continue;
        el = doc.createElement('img');
        el.setAttribute('src', s);
        const alt = n.getAttribute('alt');
        if (alt) el.setAttribute('alt', alt.slice(0, 200));
        const w = parseInt(n.getAttribute('width'), 10);
        if (w > 0 && w <= 2400) el.setAttribute('width', String(w));
      } else {
        el = doc.createElement(tag === 'STRONG' ? 'b' : tag === 'EM' ? 'i' : tag.toLowerCase());
        if (tag === 'TD' || tag === 'TH') {
          for (const a of ['colspan', 'rowspan']) {
            const v = parseInt(n.getAttribute(a), 10);
            if (v > 1 && v <= 20) el.setAttribute(a, String(v));
          }
        }
        const ta = n.style && n.style.textAlign;
        if (ta && /^(left|center|right|justify)$/.test(ta) && /^(P|H1|H2|H3|TD|TH|LI)$/.test(tag)) el.style.textAlign = ta;
      }
      const cls = (n.getAttribute('class') || '').split(/\s+/).filter((c) => CLASSES.has(c));
      if (cls.length) el.className = cls.join(' ');
      if (tag !== 'IMG' && tag !== 'BR' && tag !== 'HR') copyChildren(n, el, depth + 1);
      if (tag === 'SPAN' && !el.className) { while (el.firstChild) to.appendChild(el.firstChild); continue; }
      // Tablo bölümleri doğru yere: tr doğrudan table altına gelirse tbody içine
      if (tag === 'TR' && to.tagName === 'TABLE') {
        let tb = to.lastElementChild && to.lastElementChild.tagName === 'TBODY' ? to.lastElementChild : null;
        if (!tb) { tb = doc.createElement('tbody'); to.appendChild(tb); }
        tb.appendChild(el);
        continue;
      }
      to.appendChild(el);
    }
  }

  /* ---------- Durum ---------- */
  let editor = null;
  let pane = null;
  let template = '';
  let updated = null;
  let savedRange = null;
  let startDismissed = false;
  let dirtyTimer = 0;
  let wired = false;

  const plainText = () => (editor ? editor.innerText.replace(/ /g, ' ').trim() : '');
  const hasContent = () => !!editor && (plainText().length > 0 || !!editor.querySelector('img, table, hr'));

  function syncStart() {
    const start = $('#rp-start');
    if (!start) return;
    start.hidden = hasContent() || startDismissed;
    if (pane) pane.classList.toggle('is-empty', !start.hidden);
  }

  function syncStatus() {
    const st = $('#rp-status');
    if (!st) return;
    const words = plainText() ? plainText().split(/\s+/).filter(Boolean).length : 0;
    const p = M3D.project && M3D.project.state;
    const linked = p && (p.id || p.path);
    const saveHint = linked
      ? T('Rapor projeyle birlikte kaydedilir (Ctrl+S).', 'The report is saved with the project (Ctrl+S).')
      : T('Rapor proje dosyasında saklanır: projeyi kaydedin ya da çalışma alanına ekleyin.', 'The report is stored in the project file: save the project or add it to the workspace.');
    const dirty = p && p.dirty ? T(' · kaydedilmemiş değişiklikler var', ' · unsaved changes') : '';
    st.textContent = `${words} ${T('sözcük', words === 1 ? 'word' : 'words')} · ${saveHint}${dirty}`;
  }

  function changed() {
    updated = new Date().toISOString();
    syncStart();
    clearTimeout(dirtyTimer);
    dirtyTimer = setTimeout(() => {
      if (M3D.project && M3D.project.markDirty) M3D.project.markDirty();
      syncStatus();
    }, 120);
  }

  /* ---------- Seçim (caret) yönetimi ---------- */
  function rememberRange() {
    const sel = root.getSelection && root.getSelection();
    if (!sel || !sel.rangeCount || !editor) return;
    const r = sel.getRangeAt(0);
    if (editor.contains(r.commonAncestorContainer)) savedRange = r.cloneRange();
  }
  function restoreRange() {
    editor.focus();
    const sel = root.getSelection();
    if (savedRange && editor.contains(savedRange.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRange);
      return;
    }
    // Seçim yoksa sona
    const r = doc.createRange();
    r.selectNodeContents(editor);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
  }
  function exec(cmd, val = null) {
    restoreRange();
    doc.execCommand(cmd, false, val);
    rememberRange();
    changed();
  }
  function insertHTML(html) {
    startDismissed = true;
    syncStart();
    restoreRange();
    // Boş editörde ilk paragraf yoksa oluştur ki ekleme bir blok içinde başlasın
    doc.execCommand('insertHTML', false, html);
    rememberRange();
    changed();
  }

  function currentBlock() {
    const sel = root.getSelection();
    if (!sel || !sel.rangeCount) return null;
    let n = sel.getRangeAt(0).startContainer;
    if (!editor || !editor.contains(n)) return null;
    while (n && n !== editor) {
      if (n.nodeType === 1 && /^(P|H1|H2|H3|LI|TD|TH|FIGCAPTION|BLOCKQUOTE)$/.test(n.tagName)) return n;
      n = n.parentNode;
    }
    return null;
  }
  function currentCell() {
    const sel = root.getSelection();
    if (!sel || !sel.rangeCount) return null;
    let n = sel.getRangeAt(0).startContainer;
    if (!editor || !editor.contains(n)) n = savedRange && savedRange.startContainer;
    while (n && n !== editor) {
      if (n.nodeType === 1 && (n.tagName === 'TD' || n.tagName === 'TH')) return n;
      n = n.parentNode;
    }
    return null;
  }

  function syncToolbar() {
    const b = currentBlock();
    const sel = $('#rp-block');
    if (sel) {
      const tag = b ? b.tagName.toLowerCase() : 'p';
      sel.value = /^h[123]$/.test(tag) ? tag : 'p';
    }
    for (const cmd of ['bold', 'italic', 'underline', 'insertUnorderedList', 'insertOrderedList']) {
      const btn = pane && pane.querySelector(`[data-cmd="${cmd}"]`);
      if (!btn) continue;
      let on = false;
      try { on = doc.queryCommandState(cmd); } catch { on = false; }
      btn.setAttribute('aria-pressed', String(!!on));
    }
    const tbl = $('#rp-table');
    if (tbl) for (const o of tbl.options) if (o.value && o.value !== 'insert') o.disabled = !currentCell();
  }

  /* ---------- Tablo işlemleri ---------- */
  function tableOp(op) {
    if (op === 'insert') {
      const head = T(['Parametre', 'Değer', 'Açıklama'], ['Parameter', 'Value', 'Remarks']);
      insertHTML(`<table class="rp-grid"><tbody><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${'<tr><td><br></td><td><br></td><td><br></td></tr>'.repeat(2)}</tbody></table><p><br></p>`);
      return;
    }
    const cell = currentCell();
    if (!cell) { toast(T('Önce tablodaki bir hücreye tıklayın.', 'Click a table cell first.'), 'error'); return; }
    const row = cell.parentElement;
    const table = cell.closest('table');
    const idx = [...row.children].indexOf(cell);
    if (op === 'row') {
      const r = doc.createElement('tr');
      for (let i = 0; i < row.children.length; i++) {
        const c = doc.createElement('td');
        const span = row.children[i].getAttribute('colspan');
        if (span) c.setAttribute('colspan', span);
        c.innerHTML = '<br>';
        r.appendChild(c);
      }
      row.after(r);
    } else if (op === 'col') {
      for (const tr of table.querySelectorAll('tr')) {
        const ref = tr.children[Math.min(idx, tr.children.length - 1)];
        const c = doc.createElement(ref && ref.tagName === 'TH' ? 'th' : 'td');
        c.innerHTML = '<br>';
        if (ref) ref.after(c); else tr.appendChild(c);
      }
    } else if (op === 'delrow') {
      if (table.querySelectorAll('tr').length <= 1) table.remove(); else row.remove();
    } else if (op === 'delcol') {
      const rows = [...table.querySelectorAll('tr')];
      if (rows.every((tr) => tr.children.length <= 1)) table.remove();
      else for (const tr of rows) { const c = tr.children[Math.min(idx, tr.children.length - 1)]; if (c && tr.children.length > 1) c.remove(); }
    }
    savedRange = null;
    changed();
  }

  /* ---------- Ekleme blokları ---------- */
  const STATUS = { taslak: ['Taslak', 'Draft'], incelemede: ['İncelemede', 'In review'], onaylandı: ['Onaylandı', 'Approved'], arşiv: ['Arşiv', 'Archived'] };
  const statusText = (s) => { const v = STATUS[s] || STATUS.taslak; return isEn() ? v[1] : v[0]; };
  const cell = (v) => (v == null || v === '' ? '<br>' : v);
  const ctxOf = async () => (M3D.project && M3D.project.reportContext ? M3D.project.reportContext() : { company: {}, meta: {}, props: [] });

  function headerBlock(ctx, title) {
    const c = ctx.company || {};
    const m = ctx.meta || {};
    const logo = c.logo && IMG_SRC.test(c.logo) ? `<img src="${esc(c.logo)}" alt="" width="150">` : '';
    const co = [logo, c.name ? `<b>${esc(c.name)}</b>` : '', c.addr ? `<span class="rp-muted">${esc(c.addr)}</span>` : ''].filter(Boolean).join('<br>');
    const sub = [m.substance || ctx.title, m.cas ? `CAS ${m.cas}` : '', m.code].filter(Boolean).map(esc).join(' · ');
    return `${co ? `<p class="rp-logo">${co}</p>` : ''}<table class="rp-head"><tbody>
<tr><th>${T('Belge no', 'Document no')}</th><td>${cell(esc(ctx.docNo))}</td><th>${T('Revizyon', 'Revision')}</th><td>00</td></tr>
<tr><th>${T('Tarih', 'Date')}</th><td>${esc(today())}</td><th>${T('Durum', 'Status')}</th><td>${esc(statusText(m.status))}</td></tr>
<tr><th>${T('Hazırlayan', 'Prepared by')}</th><td>${cell(esc(ctx.userName))}</td><th>${T('Proje', 'Project')}</th><td>${cell(esc(ctx.projectName))}</td></tr>
</tbody></table><h1>${esc(title)}</h1>${sub ? `<p class="rp-meta">${sub}</p>` : ''}`;
  }

  async function structureBlock(ctx) {
    if (!ctx.hasMol) return `<p class="rp-muted">${T('Açık bir yapı yok.', 'No structure is open.')}</p>`;
    let shot = '';
    let f2 = '';
    try { shot = (await M3D.project.reportShot()) || ''; } catch { shot = ''; }
    try { f2 = (await M3D.project.reportFormula()) || ''; } catch { f2 = ''; }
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

  const ph = (tr, en) => `<p>[${T(tr, en)}]</p>`;
  const grid = (heads, rows) => `<table class="rp-grid"><tbody><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr>${`<tr>${heads.map(() => '<td><br></td>').join('')}</tr>`.repeat(rows)}</tbody></table><p><br></p>`;
  const kvEmpty = (keys, vals = {}) => `<table class="rp-kv"><tbody>${keys.map((k) => `<tr><th>${k}</th><td>${cell(esc(vals[k]))}</td></tr>`).join('')}</tbody></table><p><br></p>`;

  // Şablonlar: ad, açıklama ve içerik üreticisi (arayüz diline göre)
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
  };

  const INSERTS = {
    header: async (ctx) => headerBlock(ctx, T('Rapor başlığı', 'Report title')),
    structure: structureBlock,
    props: async (ctx) => propsBlock(ctx),
    safety: safetyBlock,
    dossier: async (ctx) => dossierBlock(ctx),
    signature: async (ctx) => signatureBlock(ctx),
    date: async () => esc(today()),
  };

  async function runInsert(key) {
    const fn = INSERTS[key];
    if (!fn) return;
    rememberRange();
    const busy = M3D.ui && M3D.ui.setBusy;
    try {
      if (busy && key === 'structure') busy(true, T('Görüntü hazırlanıyor…', 'Preparing image…'));
      const html = await fn(await ctxOf());
      if (html) insertHTML(html);
    } catch (e) {
      toast(`${T('Eklenemedi', 'Could not insert')}: ${e.message}`, 'error');
    } finally {
      if (busy && key === 'structure') busy(false);
    }
  }

  /* ---------- Şablon uygulama ---------- */
  let pendingTemplate = null;
  async function applyTemplate(key, { force = false } = {}) {
    const t = TEMPLATES[key];
    if (!t) return;
    if (!force && hasContent()) {
      pendingTemplate = key;
      const c = $('#rp-confirm');
      $('#rp-confirm-text').textContent = T(`Mevcut rapor “${t.label()}” şablonuyla değiştirilsin mi?`, `Replace the current report with the “${t.label()}” template?`);
      c.hidden = false;
      $('#rp-confirm-no').focus();
      return;
    }
    const busy = M3D.ui && M3D.ui.setBusy;
    try {
      if (busy) busy(true, T('Rapor şablonu hazırlanıyor…', 'Preparing report template…'));
      const html = await t.build(await ctxOf());
      editor.innerHTML = sanitize(html);
      template = key;
      startDismissed = true;
      savedRange = null;
      changed();
      editor.focus();
      // İlk köşeli parantezli yönerge seçili gelsin: yazmaya hemen başlanabilir
      selectFirstPlaceholder();
    } catch (e) {
      toast(`${T('Şablon uygulanamadı', 'Could not apply the template')}: ${e.message}`, 'error');
    } finally {
      if (busy) busy(false);
    }
  }
  // Yalnız sayfa kaydırıcısı kaydırılır (scrollIntoView üst öğeleri de kaydırabilir)
  function scrollToNode(el) {
    const sc = $('#rp-scroll');
    if (!sc || !el) return;
    const top = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
    sc.scrollTop = Math.max(0, top - sc.clientHeight / 3);
  }
  function selectFirstPlaceholder() {
    const w = doc.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const i = n.data.indexOf('[');
      const j = n.data.indexOf(']', i + 1);
      if (i >= 0 && j > i + 1 && !n.parentElement.closest('table')) {
        const r = doc.createRange();
        r.setStart(n, i);
        r.setEnd(n, j + 1);
        const sel = root.getSelection();
        sel.removeAllRanges();
        sel.addRange(r);
        scrollToNode(n.parentElement);
        rememberRange();
        return;
      }
    }
  }

  /* ---------- Dışa aktarma ---------- */
  const PRINT_CSS = `
    @page { size: A4; margin: 14mm 15mm 16mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font: 10.5pt/1.5 'Segoe UI', Calibri, 'IBM Plex Sans', Arial, sans-serif; color: #16202f; }
    h1 { font-size: 19pt; line-height: 1.2; margin: 14px 0 4px; }
    h2 { font-size: 12.5pt; color: #1e3a5f; margin: 18px 0 6px; padding-bottom: 3px; border-bottom: 1px solid #d8e0ea; page-break-after: avoid; }
    h3 { font-size: 11pt; color: #334155; margin: 14px 0 4px; page-break-after: avoid; }
    p { margin: 0 0 6px; } ul, ol { margin: 0 0 8px; padding-left: 22px; } li { margin: 2px 0; }
    table { width: 100%; border-collapse: collapse; margin: 4px 0 8px; page-break-inside: auto; }
    tr { page-break-inside: avoid; }
    .rp-sign, .rp-head, .rp-figs { page-break-inside: avoid; }
    th, td { border: 1px solid #c9d3e0; padding: 4px 7px; vertical-align: top; text-align: left; }
    th { background: #eef2f7; font-weight: 600; }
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
    sub, sup { font-size: .72em; } code { font: 9pt Consolas, monospace; }
    blockquote { margin: 6px 0; padding: 4px 10px; border-left: 3px solid #c9d3e0; color: #334155; }`;

  function fileBase(ctx) {
    const parts = [ctx.docNo, ctx.projectName || T('Rapor', 'Report')].filter(Boolean).join(' ');
    return `${parts.replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'rapor'} - ${T('Rapor', 'Report')}`;
  }
  const docTitle = () => { const h = editor && editor.querySelector('h1'); return (h && h.textContent.trim()) || T('Rapor', 'Report'); };

  async function exportPDF() {
    if (!hasContent()) { toast(T('Rapor boş.', 'The report is empty.'), 'error'); return; }
    const desktop = root.desktop;
    const ctx = await ctxOf();
    const html = `<!doctype html><html lang="${isEn() ? 'en' : 'tr'}"><head><meta charset="utf-8"><title>${esc(docTitle())}</title><style>${PRINT_CSS}</style></head><body>${sanitize(editor.innerHTML)}</body></html>`;
    try {
      if (desktop && desktop.exportPDF) {
        const footer = [ctx.docNo, ctx.docNo ? 'Rev. 00' : '', docTitle()].filter(Boolean).join(' · ');
        const saved = await desktop.exportPDF(html, `${fileBase(ctx)}.pdf`, footer);
        if (saved) toast(`${T('Rapor PDF olarak kaydedildi', 'Report saved as PDF')}: ${saved}`);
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

  // Veri URI → { bytes, ext, w, h }; SVG ve diğer biçimler PNG'ye çevrilir (Word yalnız PNG/JPEG gösterir)
  async function imageData(img) {
    const src = img.getAttribute('src') || '';
    const m = src.match(/^data:image\/([a-z+]+)(;base64)?,(.*)$/i);
    if (!m) return null;
    const rect = img.getBoundingClientRect();
    const el = new Image();
    await new Promise((res, rej) => { el.onload = res; el.onerror = rej; el.src = src; }).catch(() => null);
    const nw = el.naturalWidth || rect.width || 100;
    const nh = el.naturalHeight || rect.height || 100;
    let w = rect.width > 2 ? rect.width : (parseInt(img.getAttribute('width'), 10) || nw);
    let h = rect.width > 2 ? rect.height : (w * nh) / nw;
    if (!(w > 0 && h > 0)) { w = nw; h = nh; }
    const type = m[1].toLowerCase();
    if ((type === 'png' || type === 'jpeg' || type === 'jpg') && m[2]) {
      const bin = atob(m[3]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { bytes, ext: type === 'png' ? 'png' : 'jpeg', w, h };
    }
    // Rasterleştir (SVG, GIF, WEBP): görünen boyutun 2 katı, en çok 2400 piksel
    const k = Math.min(2400 / Math.max(w, h), 2);
    const c = doc.createElement('canvas');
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
        if (tag === 'S') f.s = true;
        if (tag === 'SUB') f.sub = true;
        if (tag === 'SUP') f.sup = true;
        if (tag === 'CODE') f.code = true;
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
    async function list(el, level, ordered) {
      const id = ++listSeq;
      for (const li of el.children) {
        if (li.tagName !== 'LI') continue;
        blocks.push({ type: 'li', runs: trim(await runsOf(li, {}, [])), ordered, level, list: id });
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
          const paras = [{ runs: trim(await runsOf(td, td.classList.contains('rp-cap') ? { i: true, color: '5B687D' } : {}, [])), align: figs ? 'center' : alignOf(td) }];
          cells.push({ header, span: parseInt(td.getAttribute('colspan'), 10) || 1, paras, width: td.getBoundingClientRect().width || 0 });
        }
        if (!cells.length) continue;
        const empty = cells.every((c) => !c.paras[0].runs.length);
        rows.push({ cells, header: rows.length === 0 && cells.every((c) => c.header), height: sign && rows.length === 2 ? 900 : (empty ? 360 : 0) });
      }
      blocks.push({ type: 'table', rows, borders: !figs, shade: !figs });
    }
    for (const n of rootEl.childNodes) {
      if (n.nodeType === 3) { if (n.data.trim()) blocks.push({ type: 'p', runs: [{ text: n.data.trim() }] }); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.tagName;
      if (/^H[1-3]$/.test(tag)) blocks.push({ type: tag.toLowerCase(), runs: trim(await runsOf(n, {}, [])), align: alignOf(n) });
      else if (tag === 'UL' || tag === 'OL') await list(n, 0, tag === 'OL');
      else if (tag === 'TABLE') await table(n);
      else if (tag === 'HR') blocks.push({ type: 'hr' });
      else if (tag === 'FIGURE') {
        const img = n.querySelector('img');
        if (img) { const d = await imageData(img); if (d) blocks.push({ type: 'p', runs: [{ img: d }], align: 'center' }); }
        const cap = n.querySelector('figcaption');
        if (cap && cap.textContent.trim()) blocks.push({ type: 'caption', runs: trim(await runsOf(cap, {}, [])) });
      } else {
        const fmt = n.classList && (n.classList.contains('rp-muted') || n.classList.contains('rp-note') || n.classList.contains('rp-meta')) ? { color: '5B687D' } : {};
        if (tag === 'BLOCKQUOTE') fmt.i = true;
        const runs = trim(await runsOf(n, fmt, []));
        blocks.push({ type: 'p', runs, align: n.classList && n.classList.contains('rp-ghs') ? 'left' : alignOf(n) });
      }
    }
    return blocks;
  }

  async function exportWord() {
    if (!hasContent()) { toast(T('Rapor boş.', 'The report is empty.'), 'error'); return null; }
    const desktop = root.desktop;
    const busy = M3D.ui && M3D.ui.setBusy;
    try {
      if (busy) busy(true, T('Word belgesi hazırlanıyor…', 'Preparing Word document…'));
      const ctx = await ctxOf();
      const blocks = await toBlocks(editor);
      const footer = [ctx.docNo, ctx.docNo ? 'Rev. 00' : '', docTitle()].filter(Boolean).join(' · ');
      const bytes = M3D.Docx.buildRich({ blocks, footer, lang: isEn() ? 'en' : 'tr' });
      if (busy) busy(false);
      const name = `${fileBase(ctx)}.docx`;
      if (desktop && desktop.saveFile) {
        const saved = await desktop.saveFile({ defaultName: name, bytes, title: T('Raporu Word olarak kaydet', 'Save report as Word'), filters: [{ name: T('Word belgesi', 'Word document'), extensions: ['docx'] }] });
        if (saved) toast(`${T('Rapor Word olarak kaydedildi', 'Report saved as Word')}: ${saved}`);
        return saved;
      }
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
      const a = doc.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) {
      toast(`${T('Word belgesi kaydedilemedi', 'Could not save the Word document')}: ${e.message}`, 'error');
    } finally {
      if (busy) busy(false);
    }
    return null;
  }

  /* ---------- Bağlantılar ---------- */
  function renderStart() {
    const box = $('#rp-start-list');
    if (!box) return;
    box.innerHTML = Object.entries(TEMPLATES).map(([k, t]) => `
      <button type="button" class="rp-tpl" data-template="${k}">
        <strong>${esc(t.label())}</strong><small>${esc(t.desc())}</small>
      </button>`).join('') + `
      <button type="button" class="rp-tpl rp-tpl-blank" data-template="">
        <strong>${esc(T('Boş sayfa', 'Blank page'))}</strong><small>${esc(T('Başlık bloğuyla başlayan boş bir rapor', 'An empty report that starts with the header block'))}</small>
      </button>`;
    const sel = $('#rp-template');
    if (sel) {
      sel.innerHTML = `<option value="">${esc(T('Şablon…', 'Template…'))}</option>${Object.entries(TEMPLATES).map(([k, t]) => `<option value="${k}">${esc(t.label())}</option>`).join('')}`;
    }
  }

  async function startBlank() {
    startDismissed = true;
    template = '';
    const html = headerBlock(await ctxOf(), T('Rapor başlığı', 'Report title'));
    editor.innerHTML = `${sanitize(html)}<p><br></p>`;
    changed();
    // Başlığı seç: hemen yazılabilir
    const h = editor.querySelector('h1');
    if (h) {
      editor.focus();
      const r = doc.createRange();
      r.selectNodeContents(h);
      const sel = root.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      rememberRange();
    }
  }

  function wire() {
    if (wired) return;
    pane = $('#report-pane');
    editor = $('#rp-editor');
    if (!pane || !editor) return;
    wired = true;
    try { doc.execCommand('defaultParagraphSeparator', false, 'p'); doc.execCommand('styleWithCSS', false, false); } catch { /* eski motor */ }
    renderStart();
    if (isEn()) pane.querySelectorAll('[data-en]').forEach((el) => { el.textContent = el.dataset.en; }); // K/İ/A → B/I/U

    editor.addEventListener('input', changed);
    editor.addEventListener('keyup', () => { rememberRange(); syncToolbar(); });
    editor.addEventListener('mouseup', () => { rememberRange(); syncToolbar(); });
    doc.addEventListener('selectionchange', () => {
      if (!editor || pane.closest('.stage').dataset.view !== 'report') return;
      const sel = root.getSelection();
      if (sel && sel.rangeCount && editor.contains(sel.getRangeAt(0).commonAncestorContainer)) { rememberRange(); syncToolbar(); }
    });
    editor.addEventListener('paste', (e) => {
      const cd = e.clipboardData;
      if (!cd) return;
      e.preventDefault();
      const html = cd.getData('text/html');
      if (html) {
        doc.execCommand('insertHTML', false, sanitize(html));
      } else {
        const text = cd.getData('text/plain');
        if (text) doc.execCommand('insertText', false, text);
      }
      changed();
    });
    editor.addEventListener('drop', (e) => {
      // Dışarıdan sürüklenen dosya/HTML denetimsiz girmesin
      if (e.dataTransfer && (e.dataTransfer.files.length || e.dataTransfer.types.includes('text/html'))) e.preventDefault();
    });
    // Ctrl+Z/Y tarayıcının kendi geri alma yığınıyla çalışır; Tab hücreler arasında gezinir
    editor.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        const c = currentCell();
        if (!c) return;
        e.preventDefault();
        const cells = [...c.closest('table').querySelectorAll('td, th')];
        const next = cells[cells.indexOf(c) + (e.shiftKey ? -1 : 1)];
        if (next) {
          const r = doc.createRange();
          r.selectNodeContents(next);
          const sel = root.getSelection();
          sel.removeAllRanges();
          sel.addRange(r);
        } else if (!e.shiftKey) {
          tableOp('row');
        }
      }
    });

    pane.querySelectorAll('[data-cmd]').forEach((b) => {
      b.addEventListener('mousedown', (e) => e.preventDefault()); // düzenleyicinin seçimi korunur
      b.addEventListener('click', () => {
        const cmd = b.dataset.cmd;
        if (cmd === 'hr') return insertHTML('<hr><p><br></p>');
        exec(cmd);
        syncToolbar();
      });
    });
    $('#rp-block').addEventListener('change', (e) => {
      exec('formatBlock', `<${e.target.value}>`);
      syncToolbar();
    });
    $('#rp-table').addEventListener('change', (e) => {
      const v = e.target.value;
      e.target.value = '';
      if (v) tableOp(v);
    });
    $('#rp-insert').addEventListener('change', (e) => {
      const v = e.target.value;
      e.target.value = '';
      if (v) runInsert(v);
    });
    $('#rp-template').addEventListener('change', (e) => {
      const v = e.target.value;
      e.target.value = '';
      if (v) applyTemplate(v);
    });
    $('#rp-start-list').addEventListener('click', (e) => {
      const b = e.target.closest('[data-template]');
      if (!b) return;
      if (b.dataset.template) applyTemplate(b.dataset.template, { force: true });
      else startBlank();
    });
    $('#rp-confirm-no').addEventListener('click', () => { $('#rp-confirm').hidden = true; pendingTemplate = null; });
    $('#rp-confirm-yes').addEventListener('click', () => {
      $('#rp-confirm').hidden = true;
      const k = pendingTemplate;
      pendingTemplate = null;
      if (k) applyTemplate(k, { force: true });
    });
    $('#rp-pdf').addEventListener('click', exportPDF);
    $('#rp-word').addEventListener('click', exportWord);
    syncStart();
    syncStatus();
  }

  /* ---------- Dış arayüz ---------- */
  M3D.Report = {
    sanitize,
    // Proje dosyasına yazılacak veri (boşsa null)
    get() {
      if (!editor || !hasContent()) return null;
      return { html: sanitize(editor.innerHTML), template: template || '', updated: updated || new Date().toISOString() };
    },
    // Projeden yükle (null: boşalt)
    set(rep) {
      wire();
      if (!editor) return;
      const html = rep && typeof rep.html === 'string' ? sanitize(rep.html) : '';
      editor.innerHTML = html;
      template = (rep && typeof rep.template === 'string' && TEMPLATES[rep.template]) ? rep.template : '';
      updated = rep && typeof rep.updated === 'string' ? rep.updated : null;
      startDismissed = false;
      savedRange = null;
      const c = $('#rp-confirm');
      if (c) c.hidden = true;
      syncStart();
      syncStatus();
    },
    hasContent: () => hasContent(),
    activate() {
      wire();
      renderStart();
      syncStart();
      syncStatus();
      syncToolbar();
    },
    refreshStatus: () => syncStatus(),
    applyTemplate: (k) => applyTemplate(k, { force: true }),
    insert: runInsert,
    exportPDF,
    exportWord,
    toBlocks: () => toBlocks(editor),
    templates: () => Object.keys(TEMPLATES),
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', wire);
  else wire();
})(typeof window !== 'undefined' ? window : globalThis);
