/*
 * Çalışma Alanı yöneticisi (masaüstü): projeleri kataloglu, aranabilir bir
 * kütüphane olarak yönetir. Kaynak gerçeklik, çalışma klasöründeki .molview
 * dosyalarına gömülü dossier üst verisidir; bu modül yalnızca arayüzdür ve
 * işleri electron/workspace.js çekirdeğine köprü (window.desktop.workspace)
 * üzerinden devreder. Tarayıcı/önizleme yapısında gizlidir.
 */
(function () {
  'use strict';
  const M3D = window.M3D || (window.M3D = {});
  const desktop = window.desktop || null;
  const ws = desktop && desktop.workspace ? desktop.workspace : null;

  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m, k) => (M3D.ui && M3D.ui.toast ? M3D.ui.toast(m, k) : undefined);
  const locale = () => (M3D.I18N && M3D.I18N.locale) || 'tr-TR';
  const errMsg = (e) => (e && e.message ? e.message : String(e));

  const STATUS_LABEL = { taslak: 'Taslak', incelemede: 'İncelemede', onaylandı: 'Onaylandı', arşiv: 'Arşiv' };
  const STATUS_ORDER = { taslak: 0, incelemede: 1, onaylandı: 2, arşiv: 3 };
  const DEFAULT_META = { substance: '', cas: '', code: '', owner: '', status: 'taslak', tags: [], description: '' };

  // Diyalog öğeleri (index.html; masaüstü dışı yapıda bulunmayabilir)
  const dlg = $('#workspace-dialog');
  const grid = $('#ws-grid');
  const emptyEl = $('#ws-empty');
  const searchEl = $('#ws-search');
  const sortEl = $('#ws-sort');
  const filterEl = $('#ws-filter');
  const dirNote = $('#ws-dir-note');
  const dossierDlg = $('#dossier-dialog');

  // Kart eylemleri için yalın çizgi simgeler (ipucu + erişilebilir ad ile)
  const svg = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const ICON = {
    copy: svg('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>'),
    export: svg('<path d="M12 15V4.5M7.5 9 12 4.5 16.5 9"/><path d="M5 14.5v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3"/>'),
    folder: svg('<path d="M3.5 7.5a2 2 0 0 1 2-2h3.6l2 2h7.4a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z"/>'),
    trash: svg('<path d="M4.5 7h15M10 7V5.2c0-.4.3-.7.7-.7h2.6c.4 0 .7.3.7.7V7M6.5 7l.8 11.2a2 2 0 0 0 2 1.8h5.4a2 2 0 0 0 2-1.8L17.5 7"/>'),
  };
  const iconBtn = (act, label, icon, extra = '') =>
    `<button type="button" class="ws-icon${extra}" data-act="${act}" title="${label}" aria-label="${label}">${icon}</button>`;

  let records = []; // son list() sonucu (bellekte süzülüp sıralanır)
  let dossierCtx = null; // { mode:'edit'|'new', id }

  function isAvailable() { return !!(ws && dlg && grid); }

  /* ---------- Süzme / sıralama (çekirdekteki saf yardımcıların arayüz eşi) ---------- */
  function matchQuery(r, q) {
    if (!q) return true;
    const m = r.meta || {};
    const hay = [r.name, m.substance, m.cas, m.code, m.owner, (m.tags || []).join(' '), m.description].join(' ').toLowerCase();
    return hay.includes(q.toLowerCase());
  }
  function sortRecords(list, key) {
    const a = list.slice();
    if (key === 'name') a.sort((x, y) => String(x.name).localeCompare(String(y.name), 'tr'));
    else if (key === 'status') a.sort((x, y) => (STATUS_ORDER[x.meta && x.meta.status] ?? 9) - (STATUS_ORDER[y.meta && y.meta.status] ?? 9) || (y.modified || 0) - (x.modified || 0));
    else a.sort((x, y) => (y.modified || 0) - (x.modified || 0)); // değişiklik: yeni→eski
    return a;
  }

  /* ---------- Listeleme ve çizim ---------- */
  async function refresh() {
    if (!isAvailable()) return;
    try {
      records = await ws.list();
    } catch (e) {
      records = [];
      toast(`Çalışma alanı okunamadı: ${errMsg(e)}`, 'error');
    }
    try {
      const info = await ws.info();
      const en = M3D.I18N && M3D.I18N.lang === 'en'; // satır çeviriden muaf (yol bozulmasın); dil burada seçilir
      if (dirNote) dirNote.textContent = !info ? '' : en
        ? `Folder: ${info.dir} · ${info.count} ${info.count === 1 ? 'project' : 'projects'}`
        : `Klasör: ${info.dir} · ${info.count} proje`;
    } catch { /* bilgi satırı önemsiz */ }
    render();
  }

  function render() {
    if (!isAvailable()) return;
    const q = searchEl ? searchEl.value.trim() : '';
    const f = filterEl ? filterEl.value : '';
    const key = sortEl ? sortEl.value : 'modified';
    let list = records.filter((r) => matchQuery(r, q));
    if (f) list = list.filter((r) => (r.meta && r.meta.status) === f);
    list = sortRecords(list, key);

    grid.innerHTML = '';
    const totalEmpty = records.length === 0;
    if (emptyEl) emptyEl.hidden = !totalEmpty;
    if (totalEmpty) return;
    if (!list.length) {
      grid.innerHTML = '<p class="pa-note ws-none">Aramanıza ya da süzgece uyan proje yok.</p>';
      return;
    }
    for (const r of list) grid.appendChild(card(r));
    for (const r of list) loadThumb(r.id); // önizlemeler (tembel)
  }

  function card(r) {
    const el = document.createElement('div');
    el.className = 'ws-card';
    el.setAttribute('role', 'listitem');
    el.dataset.id = r.id;
    const m = r.meta || {};
    const status = STATUS_LABEL[m.status] ? m.status : 'taslak';
    const tags = (m.tags || []).slice(0, 6);
    const dateStr = r.modified ? new Date(r.modified).toLocaleDateString(locale(), { year: 'numeric', month: 'short', day: 'numeric' }) : '';
    const sub = m.substance
      ? `${esc(m.substance)}${m.cas ? ` · CAS ${esc(m.cas)}` : ''}`
      : (m.cas ? `CAS ${esc(m.cas)}` : '');
    el.innerHTML = `
      <button type="button" class="ws-thumb" data-act="open" title="Aç">
        <img alt="" data-thumb="${esc(r.id)}" hidden>
        <span class="ws-thumb-ph" aria-hidden="true">
          <svg viewBox="0 0 24 24"><circle cx="7" cy="12.5" r="2.3"/><circle cx="16.5" cy="7.5" r="2.3"/><circle cx="16" cy="16.5" r="2.3"/><path d="M8.9 11.2 14.6 8M9 13.3l5.7 2.8"/></svg>
        </span>
      </button>
      <div class="ws-card-body">
        <div class="ws-card-top">
          <h3 class="ws-name" title="${esc(r.name)}">${esc(r.name)}</h3>
          <span class="ws-badge ws-badge-${status}">${esc(STATUS_LABEL[status])}</span>
        </div>
        ${sub ? `<p class="ws-sub">${sub}</p>` : ''}
        <div class="ws-meta-row">
          ${m.code ? `<span class="ws-chip-mini" title="Firma iç kodu">${esc(m.code)}</span>` : ''}
          ${m.owner ? `<span class="ws-owner" title="Sorumlu">${esc(m.owner)}</span>` : ''}
          ${dateStr ? `<span class="ws-date">${esc(dateStr)}</span>` : ''}
        </div>
        ${tags.length ? `<div class="ws-tags">${tags.map((t) => `<span class="ws-tag">${esc(t)}</span>`).join('')}</div>` : ''}
        <div class="ws-card-actions">
          <button type="button" class="btn primary small" data-act="open">Aç</button>
          <button type="button" class="btn ghost small" data-act="dossier">Düzenle</button>
          <span class="ws-icons">
            ${iconBtn('duplicate', 'Kopyala', ICON.copy)}
            ${iconBtn('export', 'Dışa aktar', ICON.export)}
            ${iconBtn('reveal', 'Klasörde göster', ICON.folder)}
            ${iconBtn('delete', 'Sil', ICON.trash, ' ws-danger')}
          </span>
        </div>
        <div class="ws-confirm" hidden>
          <span>Bu proje kalıcı olarak silinsin mi?</span>
          <button type="button" class="btn ghost small" data-act="delete-no">Vazgeç</button>
          <button type="button" class="btn primary small ws-danger-btn" data-act="delete-yes">Sil</button>
        </div>
      </div>`;
    return el;
  }

  async function loadThumb(id) {
    if (!ws.thumb) return;
    let url = null;
    try { url = await ws.thumb(id); } catch { url = null; }
    if (!url) return;
    const img = grid.querySelector(`img[data-thumb="${(window.CSS && CSS.escape) ? CSS.escape(id) : id}"]`);
    if (!img) return;
    img.src = url;
    img.hidden = false;
    const ph = img.parentElement.querySelector('.ws-thumb-ph');
    if (ph) ph.hidden = true;
  }

  function toggleConfirm(cardEl, on) {
    const actions = cardEl.querySelector('.ws-card-actions');
    const confirm = cardEl.querySelector('.ws-confirm');
    if (actions) actions.hidden = on;
    if (confirm) confirm.hidden = !on;
    // Yıkıcı onayda odak güvenli seçenekte; vazgeçince eyleme geri döner
    const focus = cardEl.querySelector(on ? '[data-act="delete-no"]' : '[data-act="delete"]');
    if (focus) focus.focus();
  }

  /* ---------- Kart eylemleri ---------- */
  function onGridClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const cardEl = e.target.closest('.ws-card');
    if (!cardEl) return;
    const id = cardEl.dataset.id;
    const rec = records.find((r) => r.id === id);
    switch (btn.dataset.act) {
      case 'open': openRecord(rec); break;
      case 'dossier': openDossier('edit', rec); break;
      case 'duplicate': duplicate(id); break;
      case 'export': exportRecord(rec); break;
      case 'reveal': ws.reveal(id).catch(() => {}); break;
      case 'delete': toggleConfirm(cardEl, true); break;
      case 'delete-no': toggleConfirm(cardEl, false); break;
      case 'delete-yes': removeRecord(id); break;
      default: break;
    }
  }

  async function openRecord(rec) {
    if (!rec || !M3D.project) return;
    let text;
    try { text = await ws.read(rec.id); } catch (e) { return toast(`Proje açılamadı: ${errMsg(e)}`, 'error'); }
    const ok = M3D.project.open(text, null, rec.name);
    if (ok === false) return; // open hatayı kendi gösterdi
    if (M3D.project.setWorkspace) M3D.project.setWorkspace(rec.id, rec.name, rec.meta);
    dlg.close();
  }

  async function duplicate(id) {
    try { await ws.duplicate(id); toast('Proje kopyalandı.'); await refresh(); } catch (e) { toast(`Kopyalanamadı: ${errMsg(e)}`, 'error'); }
  }

  async function exportRecord(rec) {
    if (!rec || !desktop || !desktop.saveFile) return;
    let text;
    try { text = await ws.read(rec.id); } catch (e) { return toast(`Dışa aktarılamadı: ${errMsg(e)}`, 'error'); }
    try {
      const base = (rec.name || 'proje').replace(/[\\/:*?"<>|]+/g, '').trim() || 'proje';
      const saved = await desktop.saveFile({ defaultName: `${base}.molview`, text, title: 'Projeyi dışa aktar', filters: [{ name: 'MolView projesi', extensions: ['molview'] }] });
      if (saved) toast('Proje dışa aktarıldı.');
    } catch (e) { toast(`Dışa aktarılamadı: ${errMsg(e)}`, 'error'); }
  }

  async function removeRecord(id) {
    try {
      await ws.delete(id);
      const st = M3D.project && M3D.project.state;
      if (st && st.id === id && M3D.project.setWorkspace) M3D.project.setWorkspace(null, st.name, st.meta); // açık projenin bağını kopar
      toast('Proje silindi.');
      await refresh();
    } catch (e) { toast(`Silinemedi: ${errMsg(e)}`, 'error'); }
  }

  /* ---------- Dossier (proje bilgileri) düzenleyici ---------- */
  function openDossier(mode, rec) {
    if (!dossierDlg) return;
    dossierCtx = { mode, id: (rec && rec.id) || null };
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
        const rec = await ws.save({ name, text, meta, thumbDataUrl });
        if (M3D.project.setWorkspace) M3D.project.setWorkspace(rec.id, rec.name, rec.meta);
        toast('Proje çalışma alanına kaydedildi.');
      } else {
        await ws.rename({ id: dossierCtx.id, name });
        const rec = await ws.updateMeta({ id: dossierCtx.id, meta });
        const st = M3D.project && M3D.project.state;
        if (st && st.id === dossierCtx.id && M3D.project.setWorkspace) M3D.project.setWorkspace(rec.id, rec.name, rec.meta);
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
      const r = await ws.import();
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
      toast('Çalışma klasörü değiştirildi.');
      if (dlg.open) await refresh();
    } catch (e) { toast(`Klasör değiştirilemedi: ${errMsg(e)}`, 'error'); }
  }

  /* ---------- Dışa açılan API (app.js menü/kaydet/başlangıç bağları) ---------- */
  async function open() {
    if (!isAvailable()) return;
    if (!dlg.open) dlg.showModal();
    if (searchEl) searchEl.value = '';
    await refresh();
  }

  async function openOnStart(settings) {
    if (!isAvailable()) return;
    if (settings && settings.workspaceOnStart === false) return;
    try { const info = await ws.info(); if (info && info.count > 0) open(); } catch { /* yoksay */ }
  }

  // Çalışma alanına bağlı projede Ctrl+S: doğrudan üzerine kaydet (app.js'ten çağrılır)
  async function saveCurrent() {
    if (!isAvailable()) return false;
    const st = M3D.project && M3D.project.state;
    if (!st || !st.id) return false;
    try {
      const text = JSON.stringify(M3D.project.serialize());
      const meta = M3D.project.getMeta ? M3D.project.getMeta() : (st.meta || DEFAULT_META);
      const thumbDataUrl = M3D.project.makeThumb ? await M3D.project.makeThumb() : undefined;
      const rec = await ws.save({ id: st.id, name: st.name, text, meta, thumbDataUrl });
      if (M3D.project.setWorkspace) M3D.project.setWorkspace(rec.id, rec.name, rec.meta);
      toast(`Proje kaydedildi: ${rec.name}`);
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

    if (searchEl) searchEl.addEventListener('input', render);
    if (sortEl) sortEl.addEventListener('change', render);
    if (filterEl) filterEl.addEventListener('change', render);
    $('#ws-close') && $('#ws-close').addEventListener('click', () => dlg.close());
    $('#ws-new') && $('#ws-new').addEventListener('click', onNew);
    $('#ws-import') && $('#ws-import').addEventListener('click', onImport);
    $('#ws-folder') && $('#ws-folder').addEventListener('click', () => ws.openDir().catch(() => {}));
    grid.addEventListener('click', onGridClick);

    if (dossierDlg) {
      $('#dossier-cancel') && $('#dossier-cancel').addEventListener('click', () => { dossierDlg.close(); dossierCtx = null; });
      $('#dossier-save') && $('#dossier-save').addEventListener('click', saveDossier);
      $('#dossier-form') && $('#dossier-form').addEventListener('submit', (e) => { e.preventDefault(); saveDossier(); });
    }

    // Ayarlar: çalışma klasörü satırı
    $('#open-settings') && $('#open-settings').addEventListener('click', fillDirPath);
    $('#ws-dir-change') && $('#ws-dir-change').addEventListener('click', onChangeDir);
    $('#ws-dir-open') && $('#ws-dir-open').addEventListener('click', () => ws.openDir().catch(() => {}));
    fillDirPath();
  }

  M3D.Workspace = { isAvailable, open, openOnStart, saveCurrent, refresh };
  init();
})();
