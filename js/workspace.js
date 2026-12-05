/*
 * Çalışma Alanı yöneticisi (masaüstü): projeleri şirketin dosyalama düzenine uygun,
 * diskte GERÇEK klasörlerde tutar ve yönetir. Kaynak gerçeklik çalışma klasöründeki
 * .molview dosyalarıdır (kimlik, belge no ve dossier üst verisi gömülü); bu modül
 * yalnızca arayüzdür ve işleri electron/workspace.js çekirdeğine köprü
 * (window.desktop.workspace) üzerinden devreder. Tarayıcı/önizleme yapısında gizlidir.
 *
 * Arayüz: solda klasör ağacı (Tüm projeler · Çalışma alanı › klasörler), üstte konum
 * çubuğu ve klasör eylemleri, ortada alt klasörler + projeler (kart ya da liste),
 * çoklu seçim ve toplu işlem, sürükle-bırak ile taşıma, şablondan klasör yapısı,
 * doküman ana listesi (Excel).
 */
(function () {
  'use strict';
  const M3D = window.M3D || (window.M3D = {});
  const desktop = window.desktop || null;
  const ws = desktop && desktop.workspace ? desktop.workspace : null;

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m, k) => (M3D.ui && M3D.ui.toast ? M3D.ui.toast(m, k) : undefined);
  const locale = () => (M3D.I18N && M3D.I18N.locale) || 'tr-TR';
  const isEn = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const errMsg = (e) => String(e && e.message ? e.message : e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

  const ALL = '*'; // sanal "Tüm projeler" görünümü
  const STATUS_LABEL = { taslak: 'Taslak', incelemede: 'İncelemede', onaylandı: 'Onaylandı', arşiv: 'Arşiv' };
  const STATUS_EN = { taslak: 'Draft', incelemede: 'In review', onaylandı: 'Approved', arşiv: 'Archived' };
  const STATUS_ORDER = { taslak: 0, incelemede: 1, onaylandı: 2, arşiv: 3 };
  const DEFAULT_META = { substance: '', cas: '', code: '', owner: '', status: 'taslak', tags: [], description: '' };
  const DT_IDS = 'application/x-molview-ids';
  const DT_FOLDER = 'application/x-molview-folder';

  // Diyalog öğeleri (index.html; masaüstü dışı yapıda bulunmayabilir)
  const dlg = $('#workspace-dialog');
  const grid = $('#ws-grid');
  const treeEl = $('#ws-tree');
  const subEl = $('#ws-subfolders');
  const crumbsEl = $('#ws-crumbs');
  const emptyEl = $('#ws-empty');
  const searchEl = $('#ws-search');
  const sortEl = $('#ws-sort');
  const filterEl = $('#ws-filter');
  const dirNote = $('#ws-dir-note');
  const bulkEl = $('#ws-bulk');
  const dossierDlg = $('#dossier-dialog');
  const folderDlg = $('#ws-folder-dialog');
  const moveDlg = $('#ws-move-dialog');

  // Yalın çizgi simgeler (ipucu + erişilebilir ad ile)
  const svg = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const ICON = {
    copy: svg('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>'),
    export: svg('<path d="M12 15V4.5M7.5 9 12 4.5 16.5 9"/><path d="M5 14.5v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3"/>'),
    reveal: svg('<path d="M14 4.5h5.5V10M19.5 4.5 11 13"/><path d="M18 14v4a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 18V8a1.5 1.5 0 0 1 1.5-1.5h4"/>'),
    edit: svg('<path d="M4.5 19.5h4l10-10a2.1 2.1 0 0 0-3-3l-10 10Z"/><path d="m14 8 3 3"/>'),
    move: svg('<path d="M3.5 7.5a2 2 0 0 1 2-2h3.6l2 2h7.4a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z"/><path d="M9 13.5h6.5m-2.5-2.5 2.5 2.5-2.5 2.5"/>'),
    trash: svg('<path d="M4.5 7h15M10 7V5.2c0-.4.3-.7.7-.7h2.6c.4 0 .7.3.7.7V7M6.5 7l.8 11.2a2 2 0 0 0 2 1.8h5.4a2 2 0 0 0 2-1.8L17.5 7"/>'),
    folder: svg('<path d="M3.5 7.5a2 2 0 0 1 2-2h3.6l2 2h7.4a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z"/>'),
    stack: svg('<path d="M12 4.5 20 8.5l-8 4-8-4Z"/><path d="m4 12.5 8 4 8-4M4 16.5l8 4 8-4"/>'),
    home: svg('<path d="M4.5 11 12 4.5l7.5 6.5"/><path d="M6.5 9.5v9a1 1 0 0 0 1 1h3v-5h3v5h3a1 1 0 0 0 1-1v-9"/>'),
    report: svg('<path d="M7 3.5h7l4 4v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1Z"/><path d="M9 11.5h6M9 15h6M13.5 3.5V8H18"/>'),
  };
  const iconBtn = (act, label, icon, extra = '') =>
    `<button type="button" class="ws-icon${extra}" data-act="${act}" title="${label}" aria-label="${label}">${icon}</button>`;

  let tree = { folders: [], projects: [] }; // son tree() sonucu
  let cur = ''; // seçili klasör ('' = kök, ALL = tüm projeler)
  const selected = new Set();
  const expanded = new Set(['']);
  let view = pref('molview.ws.view', 'cards');
  let templates = null;
  let dossierCtx = null; // { mode:'edit'|'new', id }
  let folderCtx = null; // { mode:'new'|'rename'|'template', parent, folder, key }
  let moveCtx = null; // { ids } | { folder }
  let moveTarget = '';

  function pref(key, def) { try { return localStorage.getItem(key) || def; } catch { return def; } }
  function setPref(key, v) { try { localStorage.setItem(key, v); } catch { /* yoksay */ } }

  function isAvailable() { return !!(ws && dlg && grid); }

  /* ---------- Yol yardımcıları ---------- */
  const parentOf = (rel) => (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '');
  const nameOf = (rel) => (rel.includes('/') ? rel.slice(rel.lastIndexOf('/') + 1) : rel);
  const inside = (rel, folder) => folder === '' || rel === folder || rel.startsWith(`${folder}/`);
  const rootLabel = () => (isEn() ? 'Workspace' : 'Çalışma alanı');
  const pathLabel = (rel) => [rootLabel(), ...String(rel || '').split('/').filter(Boolean)].join(' › ');
  const childrenOf = (rel) => tree.folders.filter((f) => parentOf(f) === rel);
  const countIn = (rel) => tree.projects.filter((p) => inside(p.folder, rel)).length;
  const findRec = (id) => tree.projects.find((r) => r.id === id);
  const statusText = (s) => (isEn() ? STATUS_EN[s] : STATUS_LABEL[s]) || s;

  /* ---------- Süzme / sıralama ---------- */
  function matchQuery(r, q) {
    if (!q) return true;
    const m = r.meta || {};
    const hay = [r.name, r.docNo, r.folder, m.substance, m.cas, m.code, m.owner, (m.tags || []).join(' '), m.description].join(' ').toLocaleLowerCase('tr');
    return hay.includes(q.toLocaleLowerCase('tr'));
  }
  function sortRecords(list, key) {
    const a = list.slice();
    if (key === 'name') a.sort((x, y) => String(x.name).localeCompare(String(y.name), 'tr'));
    else if (key === 'docNo') a.sort((x, y) => String(x.docNo || '').localeCompare(String(y.docNo || ''), 'tr', { numeric: true }));
    else if (key === 'status') a.sort((x, y) => (STATUS_ORDER[x.meta && x.meta.status] ?? 9) - (STATUS_ORDER[y.meta && y.meta.status] ?? 9) || (y.modified || 0) - (x.modified || 0));
    else a.sort((x, y) => (y.modified || 0) - (x.modified || 0)); // değişiklik: yeni→eski
    return a;
  }
  // Arama/süzgeç varken ya da "Tüm projeler"de seçili klasör ve altları; yoksa yalnızca klasörün kendisi
  function isRecursive() {
    return cur === ALL || !!(searchEl && searchEl.value.trim()) || !!(filterEl && filterEl.value);
  }
  function visibleRecords({ recursive = isRecursive() } = {}) {
    const q = searchEl ? searchEl.value.trim() : '';
    const f = filterEl ? filterEl.value : '';
    const base = cur === ALL ? '' : cur;
    let list = tree.projects.filter((r) => (recursive ? inside(r.folder, base) : r.folder === base));
    list = list.filter((r) => matchQuery(r, q));
    if (f) list = list.filter((r) => (r.meta && r.meta.status) === f);
    return sortRecords(list, sortEl ? sortEl.value : 'modified');
  }

  /* ---------- Listeleme ---------- */
  async function refresh() {
    if (!isAvailable()) return;
    try {
      tree = await ws.tree();
    } catch (e) {
      tree = { folders: [], projects: [] };
      toast(`Çalışma alanı okunamadı: ${errMsg(e)}`, 'error');
    }
    if (cur !== ALL && cur !== '' && !tree.folders.includes(cur)) cur = '';
    for (const id of [...selected]) if (!findRec(id)) selected.delete(id);
    try {
      const info = await ws.info();
      // Satır çeviriden muaf (yol bozulmasın); dil burada seçilir
      if (dirNote) dirNote.textContent = !info ? '' : isEn()
        ? `Folder: ${info.dir} · ${info.count} ${info.count === 1 ? 'project' : 'projects'} · ${info.folders} ${info.folders === 1 ? 'folder' : 'folders'}`
        : `Klasör: ${info.dir} · ${info.count} proje · ${info.folders} klasör`;
    } catch { /* bilgi satırı önemsiz */ }
    render();
  }

  function render() {
    if (!isAvailable()) return;
    renderTree();
    renderCrumbs();
    renderSubfolders();
    renderProjects();
    renderBulk();
  }

  /* ---------- Klasör ağacı ---------- */
  function revealInTree(rel) {
    let p = rel;
    while (p) { p = parentOf(p); expanded.add(p); }
    expanded.add('');
  }

  function nodeHtml({ folder, label, level, icon, count, hasKids, isOpen, draggable }) {
    const sel = folder === cur;
    return `<div class="ws-node${sel ? ' is-current' : ''}" role="treeitem" tabindex="${sel ? 0 : -1}" aria-level="${level}"
        aria-selected="${sel}" ${hasKids ? `aria-expanded="${isOpen}"` : ''} data-folder="${esc(folder)}" ${draggable ? 'draggable="true"' : ''}
        style="--lvl:${level - 1}">
      ${hasKids ? `<span class="ws-twisty${isOpen ? ' is-open' : ''}" data-twisty aria-hidden="true"></span>` : '<span class="ws-twisty-sp" aria-hidden="true"></span>'}
      ${icon}
      <span class="ws-node-name"${folder && folder !== ALL ? ` data-noi18n title="${esc(label)}"` : ''}>${esc(label)}</span>
      ${count == null ? '' : `<span class="ws-node-count">${count}</span>`}
    </div>`;
  }

  function renderTree() {
    if (!treeEl) return;
    const parts = [];
    parts.push(nodeHtml({ folder: ALL, label: isEn() ? 'All projects' : 'Tüm projeler', level: 1, icon: ICON.stack, count: tree.projects.length, hasKids: false }));
    const rootKids = childrenOf('').length > 0;
    parts.push(nodeHtml({ folder: '', label: rootLabel(), level: 1, icon: ICON.home, count: null, hasKids: rootKids, isOpen: expanded.has('') }));
    const walk = (rel, level) => {
      if (!expanded.has(rel)) return;
      for (const f of childrenOf(rel)) {
        const kids = childrenOf(f).length > 0;
        parts.push(nodeHtml({ folder: f, label: nameOf(f), level, icon: ICON.folder, count: countIn(f), hasKids: kids, isOpen: expanded.has(f), draggable: true }));
        walk(f, level + 1);
      }
    };
    walk('', 2);
    treeEl.innerHTML = parts.join('');
  }

  function selectFolder(rel, { focusTree = false } = {}) {
    cur = rel;
    if (rel !== ALL) revealInTree(rel);
    selected.clear();
    render();
    if (focusTree) { const n = treeEl.querySelector('.ws-node.is-current'); if (n) n.focus(); }
  }

  function onTreeClick(e) {
    const node = e.target.closest('.ws-node');
    if (!node) return;
    const rel = node.dataset.folder;
    if (e.target.closest('[data-twisty]')) {
      if (expanded.has(rel)) expanded.delete(rel); else expanded.add(rel);
      renderTree();
      const n = treeEl.querySelector(`.ws-node[data-folder="${cssEsc(rel)}"]`);
      if (n) n.focus();
      return;
    }
    selectFolder(rel, { focusTree: true });
  }

  function onTreeKey(e) {
    const nodes = $$('.ws-node', treeEl);
    const i = nodes.indexOf(document.activeElement);
    if (i < 0) return;
    const node = nodes[i];
    const rel = node.dataset.folder;
    const focusAt = (k) => { const n = nodes[Math.max(0, Math.min(nodes.length - 1, k))]; if (n) n.focus(); };
    if (e.key === 'ArrowDown') { e.preventDefault(); focusAt(i + 1); } else if (e.key === 'ArrowUp') { e.preventDefault(); focusAt(i - 1); } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (node.hasAttribute('aria-expanded') && !expanded.has(rel)) { expanded.add(rel); renderTree(); focusFolder(rel); } else focusAt(i + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (node.hasAttribute('aria-expanded') && expanded.has(rel)) { expanded.delete(rel); renderTree(); focusFolder(rel); } else if (rel && rel !== ALL) focusFolder(parentOf(rel));
    } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectFolder(rel, { focusTree: true }); }
  }
  const cssEsc = (s) => (window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/"/g, '\\"'));
  function focusFolder(rel) { const n = treeEl.querySelector(`.ws-node[data-folder="${cssEsc(rel)}"]`); if (n) n.focus(); }

  /* ---------- Konum çubuğu ve klasör eylemleri ---------- */
  function renderCrumbs() {
    if (!crumbsEl) return;
    if (cur === ALL) {
      crumbsEl.innerHTML = `<span class="ws-crumb is-current">${esc(isEn() ? 'All projects' : 'Tüm projeler')}</span>`;
    } else {
      const segs = cur ? cur.split('/') : [];
      const items = [`<button type="button" class="ws-crumb${segs.length ? '' : ' is-current'}" data-folder="">${esc(rootLabel())}</button>`];
      segs.forEach((s, i) => {
        const rel = segs.slice(0, i + 1).join('/');
        items.push(`<span class="ws-crumb-sep" aria-hidden="true">›</span><button type="button" class="ws-crumb${i === segs.length - 1 ? ' is-current' : ''}" data-folder="${esc(rel)}" data-noi18n>${esc(s)}</button>`);
      });
      crumbsEl.innerHTML = items.join('');
    }
    const fa = $('#ws-folder-actions');
    if (fa) {
      const real = cur !== ALL && cur !== '';
      fa.hidden = cur === ALL;
      $$('[data-fact="rename"], [data-fact="delete"]', fa).forEach((b) => { b.hidden = !real; });
      const fc = $('.ws-fconfirm', fa);
      if (fc) fc.hidden = true;
    }
  }

  function onFolderAction(e) {
    const b = e.target.closest('[data-fact]');
    if (!b) return;
    const fa = $('#ws-folder-actions');
    const confirmEl = $('.ws-fconfirm', fa);
    const toggle = (on) => {
      confirmEl.hidden = !on;
      $$('[data-fact="rename"], [data-fact="delete"], [data-fact="open"]', fa).forEach((x) => { x.hidden = on || (x.dataset.fact !== 'open' && (cur === '' || cur === ALL)); });
      const f = $(on ? '[data-fact="delete-no"]' : '[data-fact="delete"]', fa);
      if (f) f.focus();
    };
    switch (b.dataset.fact) {
      case 'rename': openFolderDialog('rename', cur); break;
      case 'delete': toggle(true); break;
      case 'delete-no': toggle(false); break;
      case 'delete-yes': deleteFolder(cur); break;
      case 'open': ws.openFolder(cur === ALL ? '' : cur).catch(() => {}); break;
      default: break;
    }
  }

  async function deleteFolder(rel) {
    try {
      await ws.deleteFolder(rel);
      toast('Klasör silindi.');
      cur = parentOf(rel);
      await refresh();
    } catch (e) {
      toast(`Klasör silinemedi: ${errMsg(e)}`, 'error');
      renderCrumbs();
    }
  }

  /* ---------- Alt klasörler ---------- */
  function renderSubfolders() {
    if (!subEl) return;
    const show = !isRecursive();
    const kids = show ? childrenOf(cur) : [];
    subEl.hidden = !kids.length;
    subEl.innerHTML = kids.map((f) => `
      <button type="button" class="ws-subfolder" role="listitem" data-folder="${esc(f)}" draggable="true" title="${esc(pathLabel(f))}">
        ${ICON.folder}<span class="ws-sub-name" data-noi18n>${esc(nameOf(f))}</span><span class="ws-node-count">${countIn(f)}</span>
      </button>`).join('');
  }

  /* ---------- Projeler: kartlar ve liste ---------- */
  function renderProjects() {
    const list = visibleRecords();
    const recursive = isRecursive();
    grid.innerHTML = '';
    grid.classList.toggle('is-list', view === 'list');
    $$('[data-wsview]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.wsview === view)));
    const totalEmpty = tree.projects.length === 0 && tree.folders.length === 0;
    if (emptyEl) emptyEl.hidden = !totalEmpty;
    if (totalEmpty) { grid.setAttribute('role', 'list'); return; }
    if (!list.length) {
      grid.setAttribute('role', 'list');
      const hasFilter = !!(searchEl && searchEl.value.trim()) || !!(filterEl && filterEl.value);
      const msg = hasFilter
        ? 'Aramanıza ya da süzgece uyan proje yok.'
        : (childrenOf(cur === ALL ? '' : cur).length ? 'Bu klasörün kendisinde proje yok; alt klasörlere bakın.' : 'Bu klasörde henüz proje yok. “Yeni proje” açık yapıyı bu klasöre kaydeder.');
      grid.innerHTML = `<p class="pa-note ws-none">${esc(msg)}</p>`;
      return;
    }
    if (view === 'list') {
      grid.removeAttribute('role');
      grid.innerHTML = tableHtml(list, recursive);
      syncCheckAll(list);
    } else {
      grid.setAttribute('role', 'list');
      for (const r of list) grid.appendChild(card(r, recursive));
      for (const r of list) if (r.thumb) loadThumb(r.id);
    }
  }

  const dateStr = (ms) => (ms ? new Date(ms).toLocaleDateString(locale(), { year: 'numeric', month: 'short', day: 'numeric' }) : '');
  const actionIcons = (compact = false) => `
    ${iconBtn('move', 'Taşı', ICON.move)}
    ${iconBtn('duplicate', 'Çoğalt', ICON.copy)}
    ${compact ? '' : iconBtn('export', 'Dışa aktar', ICON.export)}
    ${iconBtn('reveal', 'Klasörde göster', ICON.reveal)}
    ${iconBtn('delete', 'Sil', ICON.trash, ' ws-danger')}`;
  const confirmHtml = () => `
    <div class="ws-confirm" hidden>
      <span>Bu proje silinsin mi? (Geri dönüşüm kutusuna gider)</span>
      <button type="button" class="btn ghost small" data-act="delete-no">Vazgeç</button>
      <button type="button" class="btn primary small ws-danger-btn" data-act="delete-yes">Sil</button>
    </div>`;

  // Projedeki raporlar: "3 rapor" rozeti (adları ipucunda); tıklayınca projeyi raporlarıyla açar
  const reportCount = (r) => r.reportCount || (r.hasReport ? 1 : 0);
  function reportChip(r) {
    const n = reportCount(r);
    if (!n) return '';
    const names = Array.isArray(r.reportNames) && r.reportNames.length ? r.reportNames.join(' · ') : '';
    const label = isEn() ? `${n} ${n === 1 ? 'report' : 'reports'}` : `${n} rapor`;
    return `<button type="button" class="ws-report-chip" data-act="reports" title="${esc(names || (isEn() ? 'Open the reports' : 'Raporları aç'))}" data-noi18n>${ICON.report}${esc(label)}</button>`;
  }

  function card(r, recursive) {
    const el = document.createElement('div');
    el.className = `ws-card${selected.has(r.id) ? ' is-selected' : ''}`;
    el.setAttribute('role', 'listitem');
    el.dataset.id = r.id;
    el.draggable = true;
    const m = r.meta || {};
    const status = STATUS_LABEL[m.status] ? m.status : 'taslak';
    const tags = (m.tags || []).slice(0, 6);
    const sub = m.substance
      ? `${esc(m.substance)}${m.cas ? ` · CAS ${esc(m.cas)}` : ''}`
      : (m.cas ? `CAS ${esc(m.cas)}` : '');
    const showPath = recursive && r.folder !== (cur === ALL ? null : cur);
    el.innerHTML = `
      <label class="ws-check" title="Seç"><input type="checkbox" data-act="select" aria-label="Seç: ${esc(r.name)}" ${selected.has(r.id) ? 'checked' : ''}></label>
      <button type="button" class="ws-thumb" data-act="open" title="Aç">
        <img alt="" data-thumb="${esc(r.id)}" hidden>
        <span class="ws-thumb-ph" aria-hidden="true">
          <svg viewBox="0 0 24 24"><circle cx="7" cy="12.5" r="2.3"/><circle cx="16.5" cy="7.5" r="2.3"/><circle cx="16" cy="16.5" r="2.3"/><path d="M8.9 11.2 14.6 8M9 13.3l5.7 2.8"/></svg>
        </span>
      </button>
      <div class="ws-card-body">
        <div class="ws-card-top">
          <div class="ws-titles">
            ${r.docNo ? `<span class="ws-docno" data-noi18n>${esc(r.docNo)}</span>` : ''}
            <h3 class="ws-name" title="${esc(r.name)}" data-noi18n>${esc(r.name)}</h3>
          </div>
          <span class="ws-badge ws-badge-${status}">${esc(STATUS_LABEL[status])}</span>
        </div>
        ${sub ? `<p class="ws-sub" data-noi18n>${sub}</p>` : ''}
        ${showPath ? `<p class="ws-path" data-noi18n title="${esc(pathLabel(r.folder))}">${ICON.folder}<span>${esc(pathLabel(r.folder))}</span></p>` : ''}
        <div class="ws-meta-row">
          ${m.code ? `<span class="ws-chip-mini" title="Firma iç kodu"><span data-noi18n>${esc(m.code)}</span></span>` : ''}
          ${m.owner ? `<span class="ws-owner" title="Sorumlu"><span data-noi18n>${esc(m.owner)}</span></span>` : ''}
          ${reportChip(r)}
          ${r.modified ? `<span class="ws-date">${esc(dateStr(r.modified))}</span>` : ''}
        </div>
        ${tags.length ? `<div class="ws-tags">${tags.map((t) => `<span class="ws-tag" data-noi18n>${esc(t)}</span>`).join('')}</div>` : ''}
        <div class="ws-card-actions">
          <button type="button" class="btn primary small" data-act="open" title="Projeyi açar ve raporlarını (şablon sayfalarıyla) gösterir">Aç</button>
          <button type="button" class="btn ghost small" data-act="edit" title="Projenin son raporunu düzenleyicide açar">Düzenle</button>
          <span class="ws-icons">${iconBtn('dossier', 'Proje bilgilerini düzenle', ICON.edit)}${actionIcons()}</span>
        </div>
        ${confirmHtml()}
      </div>`;
    return el;
  }

  function tableHtml(list, recursive) {
    const th = (key, label) => `<th scope="col"${key ? ` data-sort="${key}" class="ws-th-sort${sortEl && sortEl.value === key ? ' is-sorted' : ''}"` : ''}>${label}</th>`;
    const rows = list.map((r) => {
      const m = r.meta || {};
      const status = STATUS_LABEL[m.status] ? m.status : 'taslak';
      return `<tr class="ws-row${selected.has(r.id) ? ' is-selected' : ''}" data-id="${esc(r.id)}" draggable="true">
        <td class="ws-c-check"><input type="checkbox" data-act="select" aria-label="Seç: ${esc(r.name)}" ${selected.has(r.id) ? 'checked' : ''}></td>
        <td class="ws-c-doc" data-noi18n>${esc(r.docNo || '')}</td>
        <td class="ws-c-name"><button type="button" class="ws-link" data-act="open" title="Aç"><span data-noi18n>${esc(r.name)}</span></button>${reportChip(r)}</td>
        <td class="ws-c-sub" data-noi18n>${esc(m.substance || '')}${m.cas ? `<small>CAS ${esc(m.cas)}</small>` : ''}</td>
        <td><span class="ws-badge ws-badge-${status}">${esc(STATUS_LABEL[status])}</span></td>
        <td class="ws-c-owner" data-noi18n>${esc(m.owner || '')}</td>
        <td class="ws-c-folder" data-noi18n title="${esc(pathLabel(r.folder))}">${esc(r.folder ? r.folder.replace(/\//g, ' › ') : '—')}</td>
        <td class="ws-c-date" data-noi18n>${esc(dateStr(r.modified))}</td>
        <td class="ws-c-act"><div class="ws-row-actions">
          <span class="ws-icons">${iconBtn('edit', 'Son raporu düzenle', ICON.report)}${iconBtn('dossier', 'Proje bilgilerini düzenle', ICON.edit)}${actionIcons(true)}</span>
        </div>${confirmHtml()}</td>
      </tr>`;
    }).join('');
    return `<div class="ws-table-wrap"><table class="ws-table">
      <thead><tr>
        <th scope="col" class="ws-c-check"><input type="checkbox" id="ws-check-all" aria-label="Tümünü seç"></th>
        ${th('docNo', 'Belge no')}${th('name', 'Proje adı')}${th('', 'Madde / CAS')}${th('status', 'Durum')}${th('', 'Sorumlu')}${th('', 'Klasör')}${th('modified', 'Değişiklik')}
        <th scope="col" class="ws-c-act"><span class="sr-only">Eylemler</span></th>
      </tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function syncCheckAll(list = visibleRecords()) {
    const all = $('#ws-check-all', grid);
    if (!all) return;
    const n = list.filter((r) => selected.has(r.id)).length;
    all.checked = n > 0 && n === list.length;
    all.indeterminate = n > 0 && n < list.length;
  }

  async function loadThumb(id) {
    if (!ws.thumb) return;
    let url = null;
    try { url = await ws.thumb(id); } catch { url = null; }
    if (!url) return;
    const img = grid.querySelector(`img[data-thumb="${cssEsc(id)}"]`);
    if (!img) return;
    img.src = url;
    img.hidden = false;
    const ph = img.parentElement.querySelector('.ws-thumb-ph');
    if (ph) ph.hidden = true;
  }

  function toggleConfirm(itemEl, on) {
    const actions = itemEl.querySelector('.ws-card-actions, .ws-row-actions');
    const confirm = itemEl.querySelector('.ws-confirm');
    if (actions) actions.hidden = on;
    if (confirm) confirm.hidden = !on;
    const focus = itemEl.querySelector(on ? '[data-act="delete-no"]' : '[data-act="delete"]');
    if (focus) focus.focus();
  }

  /* ---------- Seçim ve toplu işlem ---------- */
  function setSelected(id, on) {
    if (on) selected.add(id); else selected.delete(id);
    const item = grid.querySelector(`[data-id="${cssEsc(id)}"]`);
    if (item) item.classList.toggle('is-selected', on);
    renderBulk();
    syncCheckAll();
  }

  function renderBulk() {
    if (!bulkEl) return;
    const n = selected.size;
    bulkEl.hidden = n === 0;
    const c = $('#ws-bulk-count');
    if (c) c.textContent = `${n} proje seçili`;
    const bc = $('.ws-bconfirm', bulkEl);
    if (bc && n === 0) bc.hidden = true;
  }

  async function onBulk(e) {
    const b = e.target.closest('[data-bulk]');
    if (!b) return;
    const ids = [...selected];
    const confirmEl = $('.ws-bconfirm', bulkEl);
    const toggle = (on) => {
      confirmEl.hidden = !on;
      $$('[data-bulk="move"], [data-bulk="delete"], [data-bulk="clear"]', bulkEl).forEach((x) => { x.hidden = on; });
      const f = $(on ? '[data-bulk="delete-no"]' : '[data-bulk="delete"]', bulkEl);
      if (f) f.focus();
    };
    switch (b.dataset.bulk) {
      case 'move': openMoveDialog({ ids }); break;
      case 'clear': selected.clear(); render(); break;
      case 'delete': toggle(true); break;
      case 'delete-no': toggle(false); break;
      case 'delete-yes': {
        toggle(false);
        let n = 0;
        for (const id of ids) {
          try { await ws.delete(id); unbindIfOpen(id); n++; } catch (err) { toast(`Silinemedi: ${errMsg(err)}`, 'error'); }
        }
        selected.clear();
        if (n) toast(`${n} proje silindi.`);
        await refresh();
        break;
      }
      default: break;
    }
  }

  async function onBulkStatus(e) {
    const status = e.target.value;
    if (!status) return;
    let n = 0;
    for (const id of [...selected]) {
      const rec = findRec(id);
      if (!rec) continue;
      try {
        const out = await ws.updateMeta({ id, meta: { ...(rec.meta || DEFAULT_META), status } });
        rebindIfOpen(out);
        n++;
      } catch (err) { toast(`Güncellenemedi: ${errMsg(err)}`, 'error'); }
    }
    e.target.value = '';
    if (n) toast(`${n} projenin durumu güncellendi.`);
    await refresh();
  }

  /* ---------- Proje eylemleri ---------- */
  function onGridClick(e) {
    const th = e.target.closest('th[data-sort]');
    if (th && sortEl) { sortEl.value = th.dataset.sort; renderProjects(); return; }
    if (e.target.id === 'ws-check-all') {
      const list = visibleRecords();
      const on = e.target.checked;
      for (const r of list) if (on) selected.add(r.id); else selected.delete(r.id);
      renderProjects();
      renderBulk();
      return;
    }
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const item = e.target.closest('[data-id]');
    if (!item) return;
    const id = item.dataset.id;
    const rec = findRec(id);
    switch (btn.dataset.act) {
      case 'select': setSelected(id, btn.checked); break;
      case 'open': openRecord(rec, 'gallery'); break;
      case 'reports': openRecord(rec, 'gallery'); break;
      case 'edit': openRecord(rec, 'latest'); break;
      case 'dossier': openDossier('edit', rec); break;
      case 'move': openMoveDialog({ ids: [id] }); break;
      case 'duplicate': duplicate(id); break;
      case 'export': exportRecord(rec); break;
      case 'reveal': ws.reveal(id).catch(() => {}); break;
      case 'delete': toggleConfirm(item, true); break;
      case 'delete-no': toggleConfirm(item, false); break;
      case 'delete-yes': removeRecord(id); break;
      default: break;
    }
  }

  function onGridDblClick(e) {
    if (e.target.closest('button, input, label, a')) return;
    const item = e.target.closest('[data-id]');
    if (item) openRecord(findRec(item.dataset.id), 'gallery');
  }

  // Aç: proje + raporlar sayfası (tüm raporlar ve şablon sayfaları); Düzenle: son rapor düzenleyicide
  async function openRecord(rec, mode = 'gallery') {
    if (!rec || !M3D.project) return;
    let text;
    try { text = await ws.read(rec.id); } catch (e) { toast(`Proje açılamadı: ${errMsg(e)}`, 'error'); return; }
    const ok = M3D.project.open(text, null, rec.name);
    if (ok === false) return; // open hatayı kendi gösterdi
    if (M3D.project.setWorkspace) M3D.project.setWorkspace(rec.id, rec.name, rec.meta, rec.docNo);
    dlg.close();
    if (M3D.project.showReports) M3D.project.showReports(mode);
  }

  function unbindIfOpen(id) {
    const st = M3D.project && M3D.project.state;
    if (st && st.id === id && M3D.project.setWorkspace) M3D.project.setWorkspace(null, st.name, st.meta, null);
  }
  function rebindIfOpen(rec) {
    const st = M3D.project && M3D.project.state;
    if (rec && st && st.id === rec.id && M3D.project.setWorkspace) M3D.project.setWorkspace(rec.id, rec.name, rec.meta, rec.docNo, { keepDirty: true });
  }

  async function duplicate(id) {
    try { await ws.duplicate(id); toast('Proje kopyalandı.'); await refresh(); } catch (e) { toast(`Kopyalanamadı: ${errMsg(e)}`, 'error'); }
  }

  async function exportRecord(rec) {
    if (!rec || !desktop || !desktop.saveFile) return;
    let text;
    try { text = await ws.read(rec.id); } catch (e) { toast(`Dışa aktarılamadı: ${errMsg(e)}`, 'error'); return; }
    try {
      const base = `${rec.docNo ? `${rec.docNo} ` : ''}${rec.name || 'proje'}`.replace(/[\\/:*?"<>|]+/g, '').trim() || 'proje';
      const saved = await desktop.saveFile({ defaultName: `${base}.molview`, text, title: 'Projeyi dışa aktar', filters: [{ name: 'MolView projesi', extensions: ['molview'] }] });
      if (saved) toast('Proje dışa aktarıldı.');
    } catch (e) { toast(`Dışa aktarılamadı: ${errMsg(e)}`, 'error'); }
  }

  async function removeRecord(id) {
    try {
      await ws.delete(id);
      unbindIfOpen(id);
      selected.delete(id);
      toast('Proje silindi.');
      await refresh();
    } catch (e) { toast(`Silinemedi: ${errMsg(e)}`, 'error'); }
  }

  /* ---------- Sürükle-bırak: projeleri ve klasörleri taşı ---------- */
  function onDragStart(e) {
    const item = e.target.closest('[data-id]');
    if (item && grid.contains(item)) {
      const id = item.dataset.id;
      const ids = selected.has(id) ? [...selected] : [id];
      e.dataTransfer.setData(DT_IDS, JSON.stringify(ids));
      e.dataTransfer.effectAllowed = 'move';
      return;
    }
    const f = e.target.closest('[data-folder][draggable="true"]');
    if (f && f.dataset.folder && f.dataset.folder !== ALL) {
      e.dataTransfer.setData(DT_FOLDER, f.dataset.folder);
      e.dataTransfer.effectAllowed = 'move';
    }
  }
  const dropTarget = (e) => {
    const t = e.target.closest('.ws-node[data-folder], .ws-subfolder[data-folder], .ws-crumb[data-folder]');
    if (!t || t.dataset.folder === ALL) return null;
    const types = [...(e.dataTransfer ? e.dataTransfer.types : [])];
    return types.includes(DT_IDS) || types.includes(DT_FOLDER) ? t : null;
  };
  function onDragOver(e) {
    const t = dropTarget(e);
    if (!t) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    $$('.is-drop', dlg).forEach((x) => { if (x !== t) x.classList.remove('is-drop'); });
    t.classList.add('is-drop');
  }
  function onDragLeave(e) {
    const t = e.target.closest('.is-drop');
    if (t && !t.contains(e.relatedTarget)) t.classList.remove('is-drop');
  }
  async function onDrop(e) {
    const t = dropTarget(e);
    $$('.is-drop', dlg).forEach((x) => x.classList.remove('is-drop'));
    if (!t) return;
    e.preventDefault();
    const target = t.dataset.folder;
    const idsRaw = e.dataTransfer.getData(DT_IDS);
    const folder = e.dataTransfer.getData(DT_FOLDER);
    if (idsRaw) {
      let ids = [];
      try { ids = JSON.parse(idsRaw); } catch { ids = []; }
      await moveProjects(ids, target);
    } else if (folder) {
      await moveFolder(folder, target);
    }
  }

  async function moveProjects(ids, target) {
    if (!ids.length) return;
    try {
      const r = await ws.moveProjects({ ids, target });
      selected.clear();
      if (r && r.moved) toast(`${r.moved} proje taşındı: ${pathLabel(target)}`);
      await refresh();
    } catch (e) { toast(`Taşınamadı: ${errMsg(e)}`, 'error'); }
  }

  async function moveFolder(folder, target) {
    if (folder === target || inside(target, folder) || parentOf(folder) === target) return;
    try {
      const dest = await ws.moveFolder({ folder, target });
      if (cur && inside(cur, folder)) cur = dest + cur.slice(folder.length);
      revealInTree(dest);
      toast(`Klasör taşındı: ${pathLabel(dest)}`);
      await refresh();
    } catch (e) { toast(`Klasör taşınamadı: ${errMsg(e)}`, 'error'); }
  }

  /* ---------- Taşı diyaloğu ---------- */
  function openMoveDialog(ctx) {
    if (!moveDlg) return;
    moveCtx = ctx;
    const n = ctx.ids ? ctx.ids.length : 0;
    $('#wsm-title').textContent = ctx.folder ? 'Klasörü taşı' : 'Taşı';
    $('#wsm-note').textContent = ctx.folder ? '' : (n === 1 ? 'Seçili proje hangi klasöre taşınsın?' : `${n} proje hangi klasöre taşınsın?`);
    // Varsayılan hedef: içinde bulunulan klasör (tek projede kendi klasörü)
    const one = n === 1 ? findRec(ctx.ids[0]) : null;
    moveTarget = one ? one.folder : (cur === ALL ? '' : cur);
    renderMoveTree();
    if (!moveDlg.open) moveDlg.showModal();
    const s = $('#wsm-tree .wsm-opt[aria-selected="true"]');
    if (s) { s.focus(); s.scrollIntoView({ block: 'nearest' }); }
  }

  function renderMoveTree() {
    const excluded = (f) => moveCtx && moveCtx.folder && inside(f, moveCtx.folder);
    const opts = [{ rel: '', label: rootLabel(), level: 0 }]
      .concat(tree.folders.filter((f) => !excluded(f)).map((f) => ({ rel: f, label: nameOf(f), level: f.split('/').length })));
    $('#wsm-tree').innerHTML = opts.map((o) => `
      <div class="wsm-opt" role="option" tabindex="${o.rel === moveTarget ? 0 : -1}" aria-selected="${o.rel === moveTarget}" data-folder="${esc(o.rel)}" style="--lvl:${o.level}">
        ${o.rel ? ICON.folder : ICON.home}<span${o.rel ? ' data-noi18n' : ''}>${esc(o.label)}</span>
      </div>`).join('');
  }

  async function confirmMove() {
    const ctx = moveCtx;
    if (!ctx) return;
    moveDlg.close();
    moveCtx = null;
    if (ctx.folder) await moveFolder(ctx.folder, moveTarget);
    else await moveProjects(ctx.ids, moveTarget);
  }

  /* ---------- Klasör diyaloğu: yeni / yeniden adlandır / şablondan ---------- */
  async function openFolderDialog(mode, rel) {
    if (!folderDlg) return;
    const parent = mode === 'rename' ? parentOf(rel) : (cur === ALL ? '' : cur);
    folderCtx = { mode, parent, folder: rel || '', key: null };
    const titles = { new: 'Yeni klasör', rename: 'Klasörü yeniden adlandır', template: 'Şablondan klasör yapısı' };
    $('#wsf-title').textContent = titles[mode];
    $('#wsf-ok').textContent = mode === 'rename' ? 'Kaydet' : 'Oluştur';
    const where = $('#wsf-where');
    where.setAttribute('data-noi18n', '');
    where.textContent = `${isEn() ? 'Location' : 'Konum'}: ${pathLabel(parent)}`;
    const err = $('#wsf-error');
    err.hidden = true;
    const tplBox = $('#wsf-templates');
    const nameInput = $('#wsf-name');
    tplBox.hidden = mode !== 'template';
    $('#wsf-name-field').hidden = false;
    $('#wsf-name-label').textContent = 'Klasör adı';
    nameInput.value = mode === 'rename' ? nameOf(rel) : '';
    if (mode === 'template') {
      try { templates = await ws.templates(isEn() ? 'en' : 'tr'); } catch { templates = templates || []; }
      tplBox.innerHTML = templates.map((t, i) => `
        <label class="wsf-tpl"><input type="radio" name="wsf-tpl" value="${esc(t.key)}" ${i === 0 ? 'checked' : ''}>
          <span><strong>${esc(t.label)}</strong><small>${esc(t.description)}</small></span></label>`).join('');
      syncTemplateName();
    }
    if (!folderDlg.open) folderDlg.showModal();
    if (mode === 'template' && $('#wsf-name-field').hidden) { const r = $('input[name="wsf-tpl"]:checked', tplBox); if (r) r.focus(); } else { nameInput.focus(); nameInput.select(); }
  }

  function syncTemplateName() {
    const key = ($('input[name="wsf-tpl"]:checked') || {}).value;
    const t = (templates || []).find((x) => x.key === key);
    folderCtx.key = key || null;
    const needs = !!(t && t.needsName);
    $('#wsf-name-field').hidden = !needs;
    if (needs) {
      $('#wsf-name-label').textContent = t.nameLabel || 'Ad';
      $('#wsf-name').value = t.defaultName || '';
    }
  }

  async function confirmFolderDialog() {
    const ctx = folderCtx;
    if (!ctx) return;
    const name = $('#wsf-name').value.trim();
    const err = $('#wsf-error');
    try {
      let dest;
      if (ctx.mode === 'new') {
        dest = await ws.createFolder({ parent: ctx.parent, name });
        toast(`Klasör oluşturuldu: ${nameOf(dest)}`);
      } else if (ctx.mode === 'rename') {
        dest = await ws.renameFolder({ folder: ctx.folder, name });
        if (cur && inside(cur, ctx.folder)) cur = dest + cur.slice(ctx.folder.length);
        toast('Klasör yeniden adlandırıldı.');
      } else {
        const r = await ws.applyTemplate({ parent: ctx.parent, key: ctx.key, name, lang: isEn() ? 'en' : 'tr' });
        dest = r.root;
        toast('Klasör yapısı oluşturuldu.');
      }
      folderDlg.close();
      folderCtx = null;
      if (dest != null) { cur = dest; revealInTree(dest); expanded.add(dest); }
      await refresh();
    } catch (e) {
      err.textContent = errMsg(e);
      err.hidden = false;
      $('#wsf-name').focus();
    }
  }

  /* ---------- Doküman ana listesi (Excel) ---------- */
  async function exportRegister() {
    if (!desktop || !desktop.saveFile || !M3D.Xlsx) return;
    const list = visibleRecords({ recursive: true });
    if (!list.length) { toast('Listelenecek proje yok.', 'error'); return; }
    const en = isEn();
    const head = en
      ? ['Document no', 'Project name', 'Folder', 'Substance', 'CAS no', 'Internal code', 'Owner', 'Status', 'Tags', 'Report', 'Created', 'Last modified', 'File']
      : ['Belge no', 'Proje adı', 'Klasör', 'Madde adı', 'CAS no', 'Firma iç kodu', 'Sorumlu', 'Durum', 'Etiketler', 'Rapor', 'Oluşturma', 'Son değişiklik', 'Dosya adı'];
    const d = (v) => { const t = v ? new Date(v) : null; return t && !Number.isNaN(t.getTime()) ? t.toLocaleDateString(locale()) : ''; };
    const rows = sortRecords(list, 'docNo').map((r) => {
      const m = r.meta || {};
      return [
        r.docNo || '', r.name || '', r.folder ? r.folder.replace(/\//g, ' › ') : (en ? '(workspace)' : '(çalışma alanı)'),
        m.substance || '', m.cas || '', m.code || '', m.owner || '', statusText(m.status || 'taslak'),
        (m.tags || []).join(', '), reportCount(r) ? `${reportCount(r)}${Array.isArray(r.reportNames) && r.reportNames.length ? ` — ${r.reportNames.join('; ')}` : ''}` : '', d(r.created), d(r.modified), r.file || '',
      ];
    });
    const today = new Date().toISOString().slice(0, 10);
    try {
      const bytes = M3D.Xlsx.build([head, ...rows], en ? 'Document register' : 'Doküman listesi');
      const saved = await desktop.saveFile({
        defaultName: `${en ? 'document-register' : 'dokuman-ana-listesi'}-${today}.xlsx`,
        bytes,
        title: en ? 'Save document register' : 'Doküman ana listesini kaydet',
        filters: [{ name: 'Excel', extensions: ['xlsx'] }],
      });
      if (saved) toast(`Doküman listesi kaydedildi (${rows.length} proje).`);
    } catch (e) { toast(`Liste kaydedilemedi: ${errMsg(e)}`, 'error'); }
  }

  /* ---------- Dossier (proje bilgileri) düzenleyici ---------- */
  function openDossier(mode, rec) {
    if (!dossierDlg) return;
    dossierCtx = { mode, id: (rec && rec.id) || null, folder: mode === 'new' ? (cur === ALL ? '' : cur) : (rec && rec.folder) || '' };
    const m = (rec && rec.meta) || DEFAULT_META;
    const defName = (M3D.project && M3D.project.defaultName && M3D.project.defaultName()) || 'Yeni proje';
    $('#dossier-name').value = (rec && rec.name) || defName;
    $('#dossier-substance').value = m.substance || '';
    $('#dossier-cas').value = m.cas || '';
    $('#dossier-code').value = m.code || '';
    $('#dossier-owner').value = m.owner || '';
    $('#dossier-status').value = STATUS_LABEL[m.status] ? m.status : 'taslak';
    $('#dossier-tags').value = (m.tags || []).join(', ');
    $('#dossier-description').value = m.description || '';
    $('#dossier-title').textContent = mode === 'new' ? 'Yeni proje' : 'Proje bilgileri';
    const where = $('#dossier-where');
    if (where) {
      const en = isEn();
      where.hidden = false;
      where.textContent = mode === 'new'
        ? `${en ? 'Saved to' : 'Kaydedileceği klasör'}: ${pathLabel(dossierCtx.folder)}`
        : `${rec && rec.docNo ? `${en ? 'Document no' : 'Belge no'}: ${rec.docNo} · ` : ''}${en ? 'Folder' : 'Klasör'}: ${pathLabel(dossierCtx.folder)}`;
    }
    if (!dossierDlg.open) dossierDlg.showModal();
    $('#dossier-name').focus();
  }

  function collectDossier() {
    const tags = $('#dossier-tags').value.split(',').map((s) => s.trim()).filter(Boolean);
    return {
      name: $('#dossier-name').value.trim() || 'Adsız proje',
      meta: {
        substance: $('#dossier-substance').value.trim(),
        cas: $('#dossier-cas').value.trim(),
        code: $('#dossier-code').value.trim(),
        owner: $('#dossier-owner').value.trim(),
        status: $('#dossier-status').value,
        tags,
        description: $('#dossier-description').value.trim(),
      },
    };
  }

  async function saveDossier() {
    if (!dossierCtx) return;
    const { name, meta } = collectDossier();
    try {
      if (dossierCtx.mode === 'new') {
        if (!M3D.project || !M3D.project.hasCurrent()) { toast('Önce bir molekül yükleyin.', 'error'); return; }
        M3D.project.setMeta(meta);
        if (M3D.project.state) M3D.project.state.name = name;
        const text = JSON.stringify(M3D.project.serialize());
        const thumbDataUrl = M3D.project.makeThumb ? await M3D.project.makeThumb() : undefined;
        const rec = await ws.save({ name, text, meta, thumbDataUrl, folder: dossierCtx.folder });
        if (M3D.project.setWorkspace) M3D.project.setWorkspace(rec.id, rec.name, rec.meta, rec.docNo);
        toast(`Proje çalışma alanına kaydedildi: ${rec.docNo}`);
      } else {
        await ws.rename({ id: dossierCtx.id, name });
        const rec = await ws.updateMeta({ id: dossierCtx.id, meta });
        rebindIfOpen(rec);
        toast('Proje bilgileri güncellendi.');
      }
    } catch (e) { toast(`Kaydedilemedi: ${errMsg(e)}`, 'error'); return; }
    dossierDlg.close();
    dossierCtx = null;
    if (dlg.open) await refresh();
  }

  /* ---------- Araç çubuğu eylemleri ---------- */
  function onNew() {
    if (!M3D.project || !M3D.project.hasCurrent()) { toast('Önce bir molekül yükleyin, sonra çalışma alanına kaydedin.', 'error'); return; }
    const prefill = { name: (M3D.project.defaultName && M3D.project.defaultName()) || 'Yeni proje', meta: M3D.project.getMeta ? M3D.project.getMeta() : DEFAULT_META };
    openDossier('new', prefill);
  }

  async function onImport() {
    try {
      const r = await ws.import(cur === ALL ? '' : cur);
      if (r && r.count) { toast(`${r.count} proje içe aktarıldı.`); await refresh(); } else toast('İçe aktarılan proje yok.');
    } catch (e) { toast(`İçe aktarılamadı: ${errMsg(e)}`, 'error'); }
  }

  async function fillDirPath() {
    const el = $('#ws-dir-path');
    if (!el) return;
    try { const info = await ws.info(); el.value = info ? info.dir : ''; } catch { /* yoksay */ }
  }

  async function onChangeDir() {
    try {
      const info = await ws.setDir();
      if (!info) return; // iptal
      await fillDirPath();
      cur = '';
      toast('Çalışma klasörü değiştirildi.');
      if (dlg.open) await refresh();
    } catch (e) { toast(`Klasör değiştirilemedi: ${errMsg(e)}`, 'error'); }
  }

  /* ---------- Dışa açılan API (app.js menü/kaydet/başlangıç bağları) ---------- */
  async function open() {
    if (!isAvailable()) return;
    if (!dlg.open) dlg.showModal();
    if (searchEl) searchEl.value = '';
    selected.clear();
    await refresh();
  }

  async function openOnStart(settings) {
    if (!isAvailable()) return;
    if (settings && settings.workspaceOnStart === false) return;
    try { const info = await ws.info(); if (info && info.count > 0) open(); } catch { /* yoksay */ }
  }

  // Çalışma alanına bağlı projede Ctrl+S: doğrudan üzerine kaydet (app.js'ten çağrılır)
  // Pencere açmadan kaydet: çalışma alanına bağlı proje güncellenir; bağlı değilse seçili klasöre yeni proje
  // olarak eklenir (ad: proje/molekül adı, bilgiler: projenin mevcut bilgileri). Kayıt ya da null döner.
  async function saveAuto() {
    if (!isAvailable() || !M3D.project || !M3D.project.hasCurrent()) return null;
    const st = M3D.project.state || {};
    if (st.id) return (await saveCurrent({ quiet: true })) ? { id: st.id, name: st.name, docNo: st.docNo } : null;
    try {
      const name = String(st.name || '').replace(/\.molview$/i, '').trim() || (M3D.project.defaultName && M3D.project.defaultName()) || 'Yeni proje';
      const meta = M3D.project.getMeta ? M3D.project.getMeta() : DEFAULT_META;
      const text = JSON.stringify(M3D.project.serialize());
      const thumbDataUrl = M3D.project.makeThumb ? await M3D.project.makeThumb() : undefined;
      const rec = await ws.save({ name, text, meta, thumbDataUrl, folder: cur === ALL ? '' : cur });
      if (M3D.project.setWorkspace) M3D.project.setWorkspace(rec.id, rec.name, rec.meta, rec.docNo);
      if (dlg && dlg.open) refresh().catch(() => {});
      return rec;
    } catch (e) { toast(`Proje çalışma alanına kaydedilemedi: ${errMsg(e)}`, 'error'); return null; }
  }

  async function saveCurrent(opts = {}) {
    if (!isAvailable()) return false;
    const st = M3D.project && M3D.project.state;
    if (!st || !st.id) return false;
    try {
      const text = JSON.stringify(M3D.project.serialize());
      const meta = M3D.project.getMeta ? M3D.project.getMeta() : (st.meta || DEFAULT_META);
      const thumbDataUrl = M3D.project.makeThumb ? await M3D.project.makeThumb() : undefined;
      const rec = await ws.save({ id: st.id, name: st.name, text, meta, thumbDataUrl });
      if (M3D.project.setWorkspace) M3D.project.setWorkspace(rec.id, rec.name, rec.meta, rec.docNo);
      if (!opts.quiet) toast(`Proje kaydedildi: ${rec.name}`);
      return true;
    } catch (e) { toast(`Proje kaydedilemedi: ${errMsg(e)}`, 'error'); return false; }
  }

  /* ---------- Kurulum ---------- */
  function init() {
    if (!isAvailable()) return; // yalnızca masaüstünde
    const row = $('#ws-settings-row');
    if (row) row.hidden = false;
    const openBtn = $('#open-workspace');
    if (openBtn) { openBtn.hidden = false; openBtn.addEventListener('click', open); }

    if (searchEl) searchEl.addEventListener('input', () => { renderSubfolders(); renderProjects(); });
    if (sortEl) sortEl.addEventListener('change', renderProjects);
    if (filterEl) filterEl.addEventListener('change', () => { renderSubfolders(); renderProjects(); });
    $$('[data-wsview]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.wsview; setPref('molview.ws.view', view); renderProjects(); }));
    $('#ws-close') && $('#ws-close').addEventListener('click', () => dlg.close());
    $('#ws-new') && $('#ws-new').addEventListener('click', onNew);
    $('#ws-import') && $('#ws-import').addEventListener('click', onImport);
    $('#ws-register') && $('#ws-register').addEventListener('click', exportRegister);
    $('#ws-new-folder') && $('#ws-new-folder').addEventListener('click', () => openFolderDialog('new'));
    $('#ws-template') && $('#ws-template').addEventListener('click', () => openFolderDialog('template'));
    $('#ws-folder-actions') && $('#ws-folder-actions').addEventListener('click', onFolderAction);
    if (crumbsEl) crumbsEl.addEventListener('click', (e) => { const b = e.target.closest('.ws-crumb[data-folder]'); if (b) selectFolder(b.dataset.folder); });
    if (subEl) subEl.addEventListener('click', (e) => { const b = e.target.closest('.ws-subfolder'); if (b) selectFolder(b.dataset.folder); });
    if (treeEl) { treeEl.addEventListener('click', onTreeClick); treeEl.addEventListener('keydown', onTreeKey); }
    if (bulkEl) bulkEl.addEventListener('click', onBulk);
    $('#ws-bulk-status') && $('#ws-bulk-status').addEventListener('change', onBulkStatus);
    grid.addEventListener('click', onGridClick);
    grid.addEventListener('dblclick', onGridDblClick);
    dlg.addEventListener('dragstart', onDragStart);
    dlg.addEventListener('dragover', onDragOver);
    dlg.addEventListener('dragleave', onDragLeave);
    dlg.addEventListener('drop', onDrop);
    dlg.addEventListener('dragend', () => $$('.is-drop', dlg).forEach((x) => x.classList.remove('is-drop')));

    if (dossierDlg) {
      $('#dossier-cancel') && $('#dossier-cancel').addEventListener('click', () => { dossierDlg.close(); dossierCtx = null; });
      $('#dossier-save') && $('#dossier-save').addEventListener('click', saveDossier);
      $('#dossier-form') && $('#dossier-form').addEventListener('submit', (e) => { e.preventDefault(); saveDossier(); });
    }
    if (folderDlg) {
      $('#wsf-cancel').addEventListener('click', () => { folderDlg.close(); folderCtx = null; });
      $('#wsf-ok').addEventListener('click', confirmFolderDialog);
      $('#wsf-form').addEventListener('submit', (e) => { e.preventDefault(); confirmFolderDialog(); });
      $('#wsf-templates').addEventListener('change', syncTemplateName);
    }
    if (moveDlg) {
      $('#wsm-cancel').addEventListener('click', () => { moveDlg.close(); moveCtx = null; });
      $('#wsm-ok').addEventListener('click', confirmMove);
      const mt = $('#wsm-tree');
      const pick = (opt) => {
        moveTarget = opt.dataset.folder;
        $$('.wsm-opt', mt).forEach((o) => { const on = o === opt; o.setAttribute('aria-selected', String(on)); o.tabIndex = on ? 0 : -1; });
        opt.focus();
      };
      mt.addEventListener('click', (e) => { const o = e.target.closest('.wsm-opt'); if (o) pick(o); });
      mt.addEventListener('dblclick', (e) => { const o = e.target.closest('.wsm-opt'); if (o) { pick(o); confirmMove(); } });
      mt.addEventListener('keydown', (e) => {
        const opts = $$('.wsm-opt', mt);
        const i = opts.indexOf(document.activeElement);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const o = opts[Math.max(0, Math.min(opts.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; if (o) pick(o); } else if (e.key === 'Enter') { e.preventDefault(); confirmMove(); }
      });
    }

    // Ayarlar: çalışma klasörü satırı
    $('#open-settings') && $('#open-settings').addEventListener('click', fillDirPath);
    $('#ws-dir-change') && $('#ws-dir-change').addEventListener('click', onChangeDir);
    $('#ws-dir-open') && $('#ws-dir-open').addEventListener('click', () => ws.openDir().catch(() => {}));
    fillDirPath();
  }

  // Asistanın kaynak bağlantıları: kimlikle projeyi aç (raporu göster)
  async function openById(id, mode = 'latest') {
    if (!isAvailable()) return false;
    let rec = null;
    try { rec = (await ws.list()).find((r) => r.id === id) || null; } catch { rec = null; }
    if (!rec) { toast('Proje çalışma alanında bulunamadı.', 'error'); return false; }
    await openRecord(rec, mode);
    return true;
  }
  M3D.Workspace = { isAvailable, open, openOnStart, saveCurrent, saveAuto, saveNew: onNew, refresh, openById, currentFolder: () => (cur === ALL ? '' : cur) };
  init();
})();
