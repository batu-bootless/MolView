/* Arayüz: arama, kütüphane, bilgi paneli, görünüm denetimleri, ölçüm, araç çubuğu. */
(function () {
  'use strict';
  const M3D = window.M3D;
  const { Sources, CHEM: C } = M3D;
  const desktop = window.desktop || null; // Electron köprüsü (tarayıcıda yok)
  if (desktop) document.body.classList.add('is-desktop');

  // Arayüz hataları ana süreçteki günlük dosyasına da yazılır (Yardım › Günlük klasörünü aç)
  if (desktop && desktop.logError) {
    window.addEventListener('error', (e) =>
      desktop.logError({ level: 'error', message: e.message, stack: e.error && e.error.stack, source: `${e.filename || ''}:${e.lineno || 0}` }));
    window.addEventListener('unhandledrejection', (e) => {
      const r = e.reason;
      desktop.logError({ level: 'error', message: (r && r.message) || String(r), stack: r && r.stack, source: 'unhandledrejection' });
    });
    const origError = console.error.bind(console);
    console.error = (...args) => {
      origError(...args);
      try {
        desktop.logError({ level: 'warn', message: args.map((a) => (a && a.message) || String(a)).join(' '), stack: args.find((a) => a && a.stack)?.stack });
      } catch {
        /* günlük yazılamazsa sessiz */
      }
    };
  }

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (x, d = 2) => Number(x).toLocaleString((window.M3D && window.M3D.I18N ? window.M3D.I18N.locale : 'tr-TR'), { maximumFractionDigits: d });

  // ChEMBL kaynaklı bileşikler (biyoaktivite kütüphanesi) PubChem CID taşımaz; CID = CHEMBL_OFFSET + kimlik.
  // Markasız ev kuralı: bu aralık arayüzde "No <numara>" ile gösterilmez, yalnızca kaynak etiketiyle görünür.
  const CHEMBL_OFFSET = (Sources && Sources.CHEMBL_OFFSET) || 200000000;
  const hasPubCid = (cid) => !!cid && Number(cid) < CHEMBL_OFFSET; // gerçek PubChem CID mi (No ile gösterilir)
  const cidLabel = (cid) => (hasPubCid(cid) ? 'No ' + cid : 'Biyoaktif bileşik');

  const els = {
    form: $('#search-form'),
    input: $('#search-input'),
    mode: $('#search-mode'),
    sugg: $('#suggestions'),
    file: $('#file-input'),
    stage: $('#stage'),
    viewer: $('#viewer'),
    tip: $('#hover-tip'),
    loading: $('#loading'),
    loadingText: $('#loading-text'),
    toast: $('#toast'),
    drop: $('#drop-overlay'),
    legend: $('#legend'),
    hint: $('#measure-hint'),
    info: $('#info'),
    comp: $('#composition'),
    library: $('#library'),
    libFilter: $('#library-filter'),
    recent: $('#recent'),
    measureList: $('#measure-list'),
    shotDialog: $('#shot-dialog'),
  };

  /* ---------- Bildirimler ---------- */
  let toastTimer = 0;
  function toast(msg, kind = 'info') {
    els.toast.textContent = msg;
    if (M3D.Workbench) M3D.Workbench.message(els.toast.textContent);
    els.toast.dataset.kind = kind;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (els.toast.hidden = true), kind === 'error' ? 6500 : 3500);
  }
  function setBusy(on, text = 'Yükleniyor…') {
    els.loading.hidden = !on;
    els.loadingText.textContent = text;
  }

  /* ---------- Görüntüleyici ---------- */
  let mouse = { x: 0, y: 0 };
  els.stage.addEventListener('mousemove', (e) => {
    const r = els.stage.getBoundingClientRect();
    mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (!els.tip.hidden) placeTip();
  });
  els.stage.addEventListener('mouseleave', () => (els.tip.hidden = true));

  let viewer;
  try {
    viewer = createViewer();
  } catch (e) {
    console.error(e);
    els.stage.innerHTML = `
      <div class="gl-error">
        <h2>3B grafik başlatılamadı</h2>
        <p>Bu bilgisayarda WebGL kullanılamıyor. Ekran kartı sürücünüzü güncelleyip uygulamayı yeniden başlatın.
        Uzak Masaüstü veya sanal makinede çalışıyorsanız uygulamayı doğrudan bilgisayarda açmayı deneyin.</p>
      </div>`;
    return;
  }
  M3D.viewer = viewer; // testler ve geliştirici konsolu için
  M3D.ProteinPanel.init({
    viewer,
    toast: (m, k) => toast(m, k),
    save: (name, text, ext, filterName) => saveOutput({ name, text, ext, filterName }),
    toCalc: M3D.CalcUI ? (cluster, title) => { setView('calc'); return M3D.calcCtl.openCluster(cluster, title); } : null,
  });
  if (M3D.BuilderUI) {
    M3D.BuilderUI.init({
      viewer,
      getCurrent: () => current,
      apply: (entry) => editShow(entry),
      fresh: (fn) => openFresh(fn),
      toast: (m, k) => toast(m, k),
      save: saveDrawing,
    });
  }

  function createViewer() {
    const probe = document.createElement('canvas');
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('WebGL yok');
    return new M3D.MolViewer(els.viewer, {
    onHover: (atom) => {
      els.tip.innerHTML = atomTooltip(atom);
      els.tip.hidden = false;
      placeTip();
    },
    onUnhover: () => (els.tip.hidden = true),
    onBusy: (on, text) => setBusy(on, text),
    onNotice: (msg, kind) => toast(msg, kind),
    onMeasure: (st) => {
      if (st.mode && M3D.BuilderUI) M3D.BuilderUI.boxSelect(false);
      renderMeasure(st);
      if (st.items.length !== measureCount) {
        const more = st.items.length > measureCount;
        measureCount = st.items.length;
        markDirty();
        if (M3D.History && !applying && !editing3d) M3D.History.push(T(more ? 'Ölçüm ekle' : 'Ölçümü kaldır'), 'add', { merge: more ? null : 'olcum' });
      }
    },
    onPick: (atom, event) => {
      // Düzenle kipinde ve atom seçimi sürerken tıklama atom seçer
      if (M3D.BuilderUI && M3D.BuilderUI.picked(atom, event)) return;
      // Sahnedeki ek yapıların atomları dizide işaretlenmez
      if (viewer.model && atom.model === viewer.model.getID()) M3D.ProteinPanel.picked(atom);
    },
    });
  }

  function placeTip() {
    const r = els.stage.getBoundingClientRect();
    const w = els.tip.offsetWidth;
    const h = els.tip.offsetHeight;
    let x = mouse.x + 14;
    let y = mouse.y + 14;
    if (x + w > r.width - 8) x = mouse.x - w - 14;
    if (y + h > r.height - 8) y = mouse.y - h - 14;
    els.tip.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`;
  }

  function atomTooltip(a) {
    const info = current && current.info;
    const el = C.normElem(a.elem);
    const elName = C.ELEMENT_NAMES[el] || el;
    const rn = (a.resn || '').trim().toUpperCase();
    const lines = [];
    if (info && info.isMacro && rn) {
      if (C.WATER.has(rn)) {
        lines.push(`<strong>Su</strong> <span class="muted">${esc(rn)} ${esc(a.resi)}</span>`);
      } else if (a.hetflag) {
        lines.push(`<strong>${esc(rn)} ${esc(a.resi)}</strong> <span class="muted">Ligand · Zincir ${esc(a.chain)}</span>`);
      } else {
        const aa = C.AMINO[rn];
        const na = C.NUCLEIC[rn];
        const nm = aa ? `${aa[0]} (${aa[1]})` : na || '';
        lines.push(`<strong>${esc(rn)} ${esc(a.resi)}</strong> <span class="muted">${esc(nm)} · Zincir ${esc(a.chain)}</span>`);
      }
      lines.push(`Atom <b>${esc(a.atom)}</b> · ${esc(elName)}`);
      if (typeof a.b === 'number' && !Number.isNaN(a.b)) lines.push(`<span class="muted">B-faktörü ${num(a.b, 1)} Å²</span>`);
    } else {
      lines.push(`<strong>${esc(el)}${a.index + 1}</strong> <span class="muted">${esc(elName)}</span>`);
      const nb = a.bonds ? a.bonds.length : 0;
      lines.push(`<span class="muted">${nb} bağ${a.bondOrder && a.bondOrder.some((o) => o >= 2) ? ' · çoklu bağ içerir' : ''}</span>`);
    }
    return lines.map((l) => `<div>${l}</div>`).join('');
  }

  /* ---------- Yükleme ---------- */
  let current = null;
  let loadCtrl = null;
  let docs = null; // molekül sekmeleri (js/docs.js); kurulum "Molekül sekmeleri" bölümünde
  let applying = 0; // bir sekmenin belgesi sahneye kurulurken değişiklik sayılmaz

  async function loadQuery(query, mode, label) {
    const q = String(query || '').trim();
    if (!q) {
      toast('Bir molekül adı, SMILES veya protein kodu yazın.', 'error');
      return;
    }
    if (loadCtrl) loadCtrl.abort();
    const ctrl = (loadCtrl = new AbortController());
    // Bekleyen öneri isteğini iptal et: liste arama başladıktan sonra yeniden açılmasın
    searchEpoch++;
    clearTimeout(suggTimer);
    if (suggCtrl) suggCtrl.abort();
    hideSuggestions();
    const from = docs && docs.get(docs.active) && docs.get(docs.active).blank ? docs.active : null; // arama boş sekmeden başladı
    try {
      if (await openedTab(q)) { applyPendingHighlight(); return true; }
      setBusy(true, 'Aranıyor…');
      const entry = await Sources.resolve(q, mode || els.mode.value, { signal: ctrl.signal, label });
      if (ctrl.signal.aborted) return;
      if (await openedTab(null, entry)) {
        if (current) current.key = q; // aynı molekül başka sorguyla açılmış olabilir
        addRecent(label || entry.meta.label || entry.meta.title || q, q);
        markActiveLibraryItem();
        applyPendingHighlight();
        return true;
      }
      if (from && docs.active !== from && docs.get(from) && docs.get(from).blank) await docs.activate(from);
      setBusy(true, 'Yapı oluşturuluyor…');
      await new Promise((r) => requestAnimationFrame(() => r()));
      if (sameAsActive(q, entry)) show(entry, q, label);
      else openFresh(() => show(entry, q, label));
      return !!current && current.entry === entry;
    } catch (e) {
      if (Sources.isAbort(e)) return;
      if (!(e instanceof Sources.LookupError)) console.error(e); // beklenen durumlar (bulunamadı, çevrimdışı) yalnızca bildirimde
      toast(e.message || 'Beklenmeyen bir hata oluştu.', 'error');
    } finally {
      if (loadCtrl === ctrl) {
        loadCtrl = null;
        setBusy(false);
      }
    }
  }

  // 2B çizim içeren mol/SDF dosyaları yerelde 3B'ye çevrilir (kimya motoru)
  async function showEntry(entry) {
    if (Sources.ChemText.isFlat(entry.data) && entry.format === 'sdf') {
      setBusy(true, '2B çizimden 3B yapı hesaplanıyor…');
      entry = await Sources.ensure3D(entry);
    }
    if (await openedTab(null, entry)) return;
    if (sameAsActive(null, entry)) show(entry, null);
    else openFresh(() => show(entry, null));
    if (M3D.Activity && current && current.entry === entry) {
      const m = entry.meta || {};
      M3D.Activity.log({ type: 'molecule', action: 'file', title: String(m.label || m.title || m.fileName || 'Yapı').slice(0, 160) });
    }
  }

  const isProjectFile = (name) => /\.molview$/i.test(String(name || ''));

  async function loadFile(file) {
    if (!file) return;
    setBusy(true, 'Dosya okunuyor…');
    try {
      if (isProjectFile(file.name)) return openProject(await file.text(), null, file.name);
      await showEntry(await Sources.loadFile(file));
    } catch (e) {
      toast(e.message || 'Dosya okunamadı.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function showText(name, text, filePath = null) {
    try {
      if (isProjectFile(name)) {
        const open = docs && filePath ? docs.find((r) => r.path === filePath) : null;
        if (open) { await docs.activate(open); return true; } // proje zaten açık: kaydedilmemiş değişiklikler korunur
        return openProject(text, filePath, name);
      }
      // Kuantum hesap dosyaları (çıktı, ara dosya, orbital, hacim verisi, girdi) Hesap ekranına alınır
      const qk = M3D.QmImport && M3D.calcCtl && /\.(log|out|fchk|fch|molden|wfn|cube|cub|gjf|com|gjc)$/i.test(String(name || '')) ? M3D.QmImport.detect(name, text) : null;
      if (qk && qk.kind !== 'xyz') {
        await setView('calc');
        await M3D.calcCtl.importFile({ name, text });
        return;
      }
      await showEntry(Sources.fromText(name, text));
    } catch (e) {
      toast(e.message || 'Dosya okunamadı.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function openFileDialog() {
    if (!desktop) {
      els.file.click();
      return;
    }
    try {
      const f = await desktop.openFile();
      if (f) showText(f.name, f.text, f.path);
    } catch (e) {
      toast(`Dosya açılamadı: ${e.message}`, 'error');
    }
  }

  function safeName() {
    const m = current ? current.entry.meta : {};
    return (m.label || m.pdbId || m.title || 'molekul').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'molekul';
  }

  /* Masaüstünde kaydetme diyaloğu, tarayıcıda indirme bağlantısı */
  async function saveOutput({ name, text, dataUrl, bytes, filterName, ext }) {
    if (desktop) {
      try {
        const saved = await desktop.saveFile({ defaultName: name, text, dataUrl, bytes: bytes ? new Uint8Array(bytes) : undefined, filters: [{ name: filterName, extensions: [ext] }] });
        if (saved) toast(`Kaydedildi: ${saved}`);
      } catch (e) {
        toast(`Kaydedilemedi: ${e.message}`, 'error');
      }
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl || URL.createObjectURL(new Blob([bytes || text], { type: bytes ? 'application/octet-stream' : 'text/plain' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /** Çizim pencerelerinin (Newman, yan yana görünüm) kaydı: PNG veri adresi ya da SVG metni. */
  function saveDrawing(data, name, kind) {
    const ext = name.split('.').pop();
    return saveOutput({ name, [kind === 'dataurl' ? 'dataUrl' : 'text']: data, filterName: ext === 'png' ? 'PNG görüntüsü' : 'SVG vektör çizimi', ext });
  }

  const EXPORT_EXT = { sdf: ['sdf', 'SDF yapı dosyası'], pdb: ['pdb', 'PDB yapı dosyası'], cif: ['cif', 'mmCIF yapı dosyası'], mol2: ['mol2', 'MOL2 yapı dosyası'], xyz: ['xyz', 'XYZ koordinat dosyası'], pqr: ['pqr', 'PQR dosyası'], gro: ['gro', 'GRO dosyası'] };
  function exportStructure() {
    if (!current) return toast('Önce bir yapı açın.', 'error');
    const [ext, filterName] = EXPORT_EXT[current.entry.format] || ['txt', 'Metin dosyası'];
    saveOutput({ name: `${safeName()}.${ext}`, text: current.entry.data, filterName, ext });
  }

  /** Yalnız seçili atomlar: küçük molekül SDF, protein PDB olarak kaydedilir. */
  function exportSelection() {
    const sel = M3D.BuilderUI ? M3D.BuilderUI._sel() : [];
    if (!current || !sel.length) return toast('Önce atom seçin.', 'error');
    const on = new Set(sel);
    if (current.info.isMacro) {
      const P = viewer.atoms;
      const n5 = (v) => String(v % 100000).padStart(5);
      const lines = sel.map((i, k) => {
        const a = P[i];
        const name = String(a.atom || a.elem || 'X');
        return `${a.hetflag ? 'HETATM' : 'ATOM  '}${n5(k + 1)} ${(name.length < 4 && String(a.elem || '').length < 2 ? ` ${name}` : name).padEnd(4).slice(0, 4)} ${String(a.resn || 'UNK').padStart(3).slice(0, 3)} ${String(a.chain || 'A').slice(0, 1)}${String(a.resi ?? 1).padStart(4).slice(-4)}    ${[a.x, a.y, a.z].map((v) => v.toFixed(3).padStart(8)).join('')}  1.00${Number(a.b || 0).toFixed(2).padStart(6)}          ${String(a.elem || '').toUpperCase().padStart(2)}`;
      });
      return saveOutput({ name: `${safeName()}-secim.pdb`, text: `${lines.join('\n')}\nEND\n`, filterName: 'PDB yapısı', ext: 'pdb' });
    }
    const m = M3D.Build.deleteAtoms(M3D.Build.clone(M3D.BuilderUI.model()), viewer.atoms.map((_a, i) => i).filter((i) => !on.has(i)), { hydrogens: false });
    return saveOutput({ name: `${safeName()}-secim.sdf`, text: `${M3D.Build.toMolblock(m)}\n$$$$\n`, filterName: 'Molekül dosyası', ext: 'sdf' });
  }

  function saveImage() {
    if (!current) return toast('Önce bir yapı açın.', 'error');
    saveOutput({ name: `${safeName()}.png`, dataUrl: viewer.screenshot(), filterName: 'PNG görüntüsü', ext: 'png' });
  }

  function toggleLibrary() {
    const drawer = window.matchMedia('(max-width: 1180px)').matches;
    if (drawer) document.body.classList.toggle('lib-open');
    else document.body.classList.toggle('lib-collapsed');
    // Düğmeyle gizlenip açılınca odak, görünür kalan karşı düğmeye geçer (klavye kısayolunda odak yerinde kalır)
    const shown = drawer ? document.body.classList.contains('lib-open') : !document.body.classList.contains('lib-collapsed');
    const active = document.activeElement && document.activeElement.id;
    if (active === 'toggle-library' || active === 'lib-reopen') $(shown ? '#toggle-library' : '#lib-reopen').focus();
    requestAnimationFrame(() => viewer.v.resize());
  }

  /** Yapı düzenlemesi: gösterim, gizlenen atomlar, ek yapılar ve ölçümler yeni yapıda da kalır. */
  let editing3d = false;
  function editShow(entry) {
    const before = current && viewer.atoms.length
      ? { n: viewer.atoms.length, macro: current.info.isMacro, state: Object.fromEntries(['rep', 'color', 'showH', 'showWater', 'ligands', 'pocket', 'labels', 'surface'].map((k) => [k, viewer.state[k]])), hidden: [...viewer.hiddenAtoms], ov: viewer.overlays.slice(), meas: viewer.measurementsForSave(), views: viewer.views }
      : null;
    editing3d = true;
    try {
      const ok = show(entry, null);
      if (ok === false || !before || before.macro !== current.info.isMacro) return ok;
      const same = before.n === viewer.atoms.length;
      viewer.set(before.state);
      for (const o of before.ov) placeOverlay({ id: o.id, entry: o.entry, label: o.label, color: o.color, visible: o.visible });
      if (same) {
        if (before.hidden.length) viewer.setAtomsHidden(before.hidden, true);
        for (const m of before.meas) viewer.restoreMeasurement(m.type, m.idx);
      }
      if (before.views.length) viewer.views = before.views;
      syncControls();
      renderLegend();
      renderScene();
      return ok;
    } finally { editing3d = false; }
  }
  function placeOverlay(o) {
    try {
      const n = viewer.addOverlay(o.entry, { id: o.id, color: o.color, zoom: false });
      n.label = o.label;
      if (o.visible === false) viewer.setOverlayVisible(n.id, false);
    } catch (e) { toast(`Sahnedeki bir yapı açılamadı: ${e.message}`, 'error'); }
  }

  function show(entry, query, label) {
    const fresh = !editing3d && !(M3D.History && M3D.History.busy); // yeni bir yapı: ekler ve geçmiş baştan başlar
    let info;
    try {
      info = viewer.load(entry);
    } catch (e) {
      toast(`Yapı okunamadı: ${e.message}`, 'error');
      return false;
    }
    current = { entry, info, key: query || null };
    if (fresh && M3D.Extras) { M3D.Extras.put(null); M3D.History.setState(null); }
    els.stage.classList.remove('is-empty');
    els.tip.hidden = true;
    renderInfo();
    renderComposition();
    M3D.ProteinPanel.update(current);
    syncControls();
    renderLegend();
    markActiveLibraryItem();
    F2.entry = null;
    if (F2.view === 'draw') setView('3d'); // çizim tahtasındayken açılan molekül 3B'de gösterilir
    else if (F2.view !== '3d') {
      if (info.isMacro) setView('3d');
      else renderFormula();
    }
    if (query) {
      const shown = label || entry.meta.label || entry.meta.title || query;
      els.input.value = /^(cid|pdb|ligand):/i.test(query) ? shown : entry.meta.label || query;
      addRecent(shown, query);
      if (M3D.Activity) M3D.Activity.log({ type: 'molecule', action: 'open', title: String(shown).slice(0, 160), q: query });
    }
    applyPendingHighlight();
    renderScene();
    if (M3D.BuilderUI) M3D.BuilderUI.update(current);
    if (M3D.SceneTree) M3D.SceneTree.update(current);
    if (M3D.IxDesigner) M3D.IxDesigner.update();
    if (M3D.Workbench) M3D.Workbench.update(current);
    if (project.path || project.id) markDirty(); // bağlı projede yeni yapı yüklemek değişikliktir
    else syncTitle();
    if (docs && !applying) docs.touch();
    if (fresh && !applying && M3D.History) M3D.History.push(`${T('Aç')}: ${entryLabel(entry)}`, 'open');
    if (M3D.felCtl) M3D.felCtl.sceneChanged(); // ekran açıksa yeni molekül kendiliğinden çözümlenir
    return true;
  }

  /* ---------- Belge geçmişi (js/history.js): anlık durum ve geri koyma ---------- */
  function takeSnap() {
    if (!current) return null;
    const state = {};
    for (const k of STATE_KEYS) state[k] = viewer.state[k];
    const b = M3D.BuilderUI ? M3D.BuilderUI.getState() : {};
    return {
      entry: current.entry, qm: current.qm || null, model: b.hist ? b.hist.current : null, state, hidden: [...viewer.hiddenAtoms],
      ov: viewer.overlays.map((o) => ({ id: o.id, entry: o.entry, at: o.entry.transform || null, label: o.label, color: o.color, visible: o.visible })),
      meas: viewer.measurementsForSave(), views: viewer.views.slice(), extras: M3D.Extras ? M3D.Extras.get() : null,
    };
  }
  function putSnap(s) {
    const cam = current && viewer.model ? viewer.v.getView() : null;
    const b = M3D.BuilderUI.getState();
    const sel = M3D.BuilderUI._sel();
    applying++;
    try {
      const same = current && (s.model ? b.hist && b.hist.current === s.model : s.entry === current.entry);
      if (!same) {
        if (s.model && s.entry.meta && s.entry.meta.builder) M3D.BuilderUI.restore(s.model);
        else { show(s.entry, null); M3D.BuilderUI.rewind(b.hist); }
        if (s.qm && !current.qm) applyQM(s.qm);
      }
      viewer.set(s.state);
      const hid = new Set(s.hidden);
      const back = [...viewer.hiddenAtoms].filter((i) => !hid.has(i));
      if (back.length) viewer.setAtomsHidden(back, false);
      if (s.hidden.some((i) => !viewer.hiddenAtoms.has(i))) viewer.setAtomsHidden(s.hidden, true);
      for (const o of [...viewer.overlays]) { const k = s.ov.find((x) => x.id === o.id); if (!k || k.entry !== o.entry || k.at !== (o.entry.transform || null)) viewer.removeOverlay(o.id); }
      for (const k of s.ov) {
        const o = viewer.overlays.find((x) => x.id === k.id);
        if (o) { if (o.visible !== k.visible) viewer.setOverlayVisible(o.id, k.visible); } else { k.entry.transform = k.at; placeOverlay(k); }
      }
      if (JSON.stringify(viewer.measurementsForSave()) !== JSON.stringify(s.meas)) { viewer.clearMeasurements(); for (const m of s.meas) viewer.restoreMeasurement(m.type, m.idx); }
      viewer.views = s.views.slice();
      if (M3D.Extras) M3D.Extras.put(s.extras);
      if (cam) { viewer.v.setView(cam); viewer.v.render(); }
      if (same && sel.length) M3D.BuilderUI.select(sel); else if (!same) M3D.BuilderUI.select([]);
      syncControls();
      renderLegend();
      renderScene();
    } finally { applying--; }
    measureCount = viewer.measure.items.length;
    markDirty();
  }
  /** Görünüm değişikliğinin geçmişteki adı ("Gösterim: Kurdele", "Hidrojenleri gizle" …). */
  function patchName(p) {
    const opt = (sel, v) => { const o = $(`${sel} option[value="${v}"]`); return o ? o.textContent : String(v); };
    const pair = (a, b) => `${T(a)}: ${T(b)}`;
    if (p.pub && 'bg' in p) return T('Yayın sahnesi'); // hazır ayar birden çok anahtarı birlikte değiştirir
    if ('rep' in p) return pair('Gösterim', ($(`[data-rep="${p.rep}"]`) || { textContent: p.rep }).textContent);
    if ('color' in p) return pair('Renk', opt('#color-scheme', p.color));
    if ('uniformColor' in p) return pair('Renk', p.uniformColor);
    if ('surface' in p) return p.surface === 'none' ? T('Yüzeyi kaldır') : pair('Yüzey', opt('#surface-type', p.surface));
    if ('labels' in p) return p.labels === 'none' ? T('Etiketleri kaldır') : pair('Etiket', opt('#label-mode', p.labels));
    if ('fx' in p) return pair('Görünüm kipi', opt('#view-fx', p.fx));
    if ('stereo' in p) return pair('Stereo', opt('#view-stereo', p.stereo));
    const flag = { showH: ['Hidrojenleri göster', 'Hidrojenleri gizle'], showWater: ['Suları göster', 'Suları gizle'], ligands: ['Ligandları göster', 'Ligandları gizle'], pocket: ['Bağlanma cebini göster', 'Bağlanma cebini gizle'], axes: ['Eksenleri göster', 'Eksenleri gizle'], ortho: ['Ortografik izdüşüm', 'Perspektif izdüşüm'] , pub: ['Yayın biçemini aç', 'Yayın biçemini kapat'] };
    for (const k of Object.keys(flag)) if (k in p) return T(flag[k][p[k] ? 0 : 1]);
    const name = { surfaceOpacity: 'Yüzey saydamlığı', bg: 'Zemini değiştir', fog: 'Derinlik sisi', clip: 'Önden kesme' };
    for (const k of Object.keys(name)) if (k in p) return T(name[k]);
    return T('Görünümü değiştir');
  }

  /* ---------- Bilgi paneli ---------- */
  function formulaHTML(f) {
    if (!f) return '';
    const m = String(f).match(/^(.*?)([+-]\d*|\d*[+-])?$/);
    const body = m[1].replace(/(\d+)/g, '<sub>$1</sub>');
    let charge = m[2] || '';
    if (charge) charge = `<sup>${charge.replace('-', '−')}</sup>`;
    return body + charge;
  }

  // PDB başlıkları BÜYÜK HARFLE gelir; kısaltmaları ve kodları koruyarak cümle düzenine çevir
  const KEEP_UPPER = new Set(['DNA', 'RNA', 'TRNA', 'MRNA', 'HIV', 'ATP', 'ADP', 'NAD', 'NADH', 'FAD', 'GFP', 'NMR', 'KCSA', 'AQP1', 'IGG', 'II', 'III', 'IV', 'VI', 'B-DNA', 'Z-DNA', 'HLA', 'MHC', 'PH']);
  function sentenceCase(t) {
    if (!t || t !== t.toUpperCase()) return t;
    const out = t.toLowerCase().replace(/[\p{L}\p{N}][\p{L}\p{N}-]*/gu, (w) => {
      const up = w.toUpperCase();
      return KEEP_UPPER.has(up) || /\d/.test(w) ? up : w;
    });
    return out.charAt(0).toUpperCase() + out.slice(1);
  }

  function prop(label, value, unit = '') {
    if (value === undefined || value === null || value === '') return '';
    return `<div class="prop"><dt>${esc(label)}</dt><dd>${value}${unit ? ` <span class="unit">${unit}</span>` : ''}</dd></div>`;
  }

  // Kaynak adları arayüzde markasız gösterilir (paket ve proje dosyalarındaki eski etiketler dahil)
  const SOURCE_LABEL = {
    PubChem: 'Bileşik veritabanı',
    'PubChem (3B yerelde)': 'Bileşik veritabanı (3B yerelde)',
    'NCI CACTUS': 'Çevrimiçi yapı dönüştürücü',
    'RCSB PDB': 'Protein yapı veritabanı',
    'RCSB Ligand': 'Ligand sözlüğü',
  };
  const srcLabel = (s) => SOURCE_LABEL[s] || s || '';

  const CONFORMER_NOTE = {
    pubchem3d: 'Veritabanında hesaplanmış 3B konformer.',
    generated: 'Veritabanında 3B konformer yok; koordinatlar çevrimiçi yapı dönüştürücüyle üretildi.',
    '2d': 'Bu bileşik için 3B koordinat bulunamadı; düzlemsel (2B) yapı gösteriliyor.',
    ideal: 'Kimyasal bileşen sözlüğündeki ideal 3B koordinatlar.',
    local: '3B koordinatlar bu bilgisayarda hesaplandı (konformer üreteci, MMFF94s+ kuvvet alanıyla küçültüldü).',
    'local-2d': 'Dosyadaki 2B çizimden 3B yapı hesaplandı (MMFF94s+ kuvvet alanı). 2B formül görünümünde dosyadaki çizim kullanılır.',
  };

  function lipinski(p) {
    const rules = [
      ['MK ≤ 500', p.MolecularWeight !== undefined ? Number(p.MolecularWeight) <= 500 : null],
      ['logP ≤ 5', p.XLogP !== undefined ? Number(p.XLogP) <= 5 : null],
      ['H-verici ≤ 5', p.HBondDonorCount !== undefined ? p.HBondDonorCount <= 5 : null],
      ['H-alıcı ≤ 10', p.HBondAcceptorCount !== undefined ? p.HBondAcceptorCount <= 10 : null],
    ].filter((r) => r[1] !== null);
    if (rules.length < 3) return '';
    const ok = rules.filter((r) => r[1]).length;
    return `
      <div class="lipinski">
        <div class="lipinski-head"><span>Lipinski beş kuralı</span><span class="badge ${ok === rules.length ? 'good' : ok >= rules.length - 1 ? 'warn' : 'bad'}">${ok}/${rules.length} uygun</span></div>
        <div class="chips">${rules.map(([t, v]) => `<span class="rule ${v ? 'pass' : 'fail'}">${v ? '✓' : '✗'} ${esc(t)}</span>`).join('')}</div>
      </div>`;
  }

  function renderInfo() {
    const { entry, info } = current;
    const m = entry.meta;
    const p = m.props || {};
    let html = '';

    if (entry.kind === 'macro' || (info.isMacro && m.pdbId)) {
      const title = m.label || sentenceCase(m.title);
      html += `
        <div class="info-head">
          <div class="eyebrow"><span>${esc(srcLabel(m.source))}</span> · <span class="mono">${esc(m.pdbId)}</span>${m.offline ? ' · <span class="offline">çevrimdışı kopya</span>' : ''}</div>
          <h2>${esc(title)}</h2>
          ${m.label ? `<p class="subtitle">${esc(sentenceCase(m.title))}</p>` : ''}
        </div>
        <dl class="props">
          ${prop('Yöntem', esc(C.METHODS[m.method] || m.method || ''))}
          ${prop('Çözünürlük', m.resolution ? Number(m.resolution).toLocaleString((window.M3D && window.M3D.I18N ? window.M3D.I18N.locale : 'tr-TR'), { minimumFractionDigits: 1, maximumFractionDigits: 2 }) : '', m.resolution ? 'Å' : '')}
          ${prop('Yayın yılı', esc(m.released || ''))}
          ${prop('Zincir', info.chains.length)}
          ${prop('Kalıntı', num(info.residueCount, 0))}
          ${prop('Atom', num(info.atomCount, 0))}
          ${prop('Su molekülü', info.waterCount ? num(info.waterCount, 0) : '')}
          ${prop('Sınıf', esc(sentenceCase(m.keywords || '')))}
        </dl>`;
      if (info.ligands.length) {
        html += `
          <div class="block">
            <div class="block-label">Ligandlar ve iyonlar <span class="muted">tıklayınca yakınlaşır</span></div>
            <div class="chips">${info.ligands
              .map((l) => `<button type="button" class="chip ligand" data-ligand="${esc(l.resn)}" title="${l.atoms} atom">${esc(l.resn)}${l.count > 1 ? ` <span class="muted">×${l.count}</span>` : ''}${l.ion ? ' <span class="muted">iyon</span>' : ''}</button>`)
              .join('')}</div>
          </div>`;
      }
      if (m.citation) {
        html += `<p class="citation">“${esc(m.citation)}”${m.journal ? ` <span class="muted">— ${esc(m.journal)}</span>` : ''}</p>`;
      }
    } else {
      const title = m.label || m.title;
      const counts = info.elements;
      const computedFormula = info.hasH ? C.hillFormula(counts) : null;
      const computedMass = computedFormula ? C.molarMass(counts) : null;
      const formula = p.MolecularFormula || computedFormula;
      const mass = p.MolecularWeight !== undefined ? Number(p.MolecularWeight) : computedMass;
      const src = `<span>${esc(srcLabel(m.source))}</span>`;
      const eyebrow = hasPubCid(m.cid)
        ? `${src} · No <span class="mono">${m.cid}</span>`
        : m.ligandId
          ? `${src} · <span class="mono">${esc(m.ligandId)}</span>`
          : src;
      html += `
        <div class="info-head">
          <div class="eyebrow">${eyebrow}${m.offline ? ' · <span class="offline">çevrimdışı kopya</span>' : ''}</div>
          <h2${title === p.SMILES ? ' class="smiles-title"' : ''}>${esc(title)}</h2>
          ${m.label && m.title && m.label !== m.title ? `<p class="subtitle">${esc(m.title)}</p>` : ''}
          ${formula ? `<div class="formula">${formulaHTML(formula)}</div>` : ''}
        </div>
        <dl class="props">
          ${prop('Mol kütlesi', mass ? num(mass, 2) : '', 'g/mol')}
          ${prop('Tam kütle', p.ExactMass ? num(p.ExactMass, 4) : '', 'Da')}
          ${prop('Atom', num(info.atomCount, 0))}
          ${prop('Bağ', num(info.bondCount, 0))}
          ${prop('XLogP', p.XLogP !== undefined ? num(p.XLogP, 1) : '')}
          ${prop('TPSA', p.TPSA !== undefined ? num(p.TPSA, 1) : '', p.TPSA !== undefined ? 'Å²' : '')}
          ${prop('H-bağı verici', p.HBondDonorCount)}
          ${prop('H-bağı alıcı', p.HBondAcceptorCount)}
          ${prop('Dönebilen bağ', p.RotatableBondCount)}
          ${prop('Net yük', p.Charge !== undefined ? (p.Charge > 0 ? '+' : '') + p.Charge : '')}
        </dl>
        ${p.IUPACName ? `<div class="block"><div class="block-label">IUPAC adı</div><div class="iupac">${esc(p.IUPACName)}</div></div>` : ''}
        ${p.SMILES ? `<div class="block"><div class="block-label">SMILES <button type="button" class="link-btn" data-copy="${esc(p.SMILES)}">Kopyala</button></div><code class="smiles">${esc(p.SMILES)}</code></div>` : ''}
        ${lipinski(p)}
        ${chemInput() && Engine ? `
        <div class="info-actions">
          <button type="button" class="btn ghost small" data-similar title="Kütüphanede bu moleküle en çok benzeyenler (Tanimoto)">Benzer moleküller</button>
          <button type="button" class="btn ghost small" data-substruct title="Kütüphanede bu yapıyı parça olarak içerenler">Bu yapıyı içerenler</button>
          <button type="button" class="btn ghost small" data-edit title="Molekülü çizim tahtasına aktar ve düzenle">Çizim tahtasında düzenle</button>
          ${M3D.QM && M3D.QM.available() && !info.isMacro ? `<button type="button" class="btn ghost small" data-qm title="Yarı-ampirik yöntemle (GFN2) 3B geometriyi iyileştirir ve elektronik özellikleri hesaplar">Geometriyi iyileştir</button>` : ''}
          ${M3D.CalcUI && !info.isMacro ? `<button type="button" class="btn ghost small" data-calc-open title="Bu molekülü Hesap ekranına alır: yöntem, temel set ve iş türünü seçip hesaplayın">Hesap ekranında aç</button>` : ''}
        </div>
        ${M3D.QM && M3D.QM.available() && !info.isMacro ? `<div id="qm-result" class="qm-result" hidden></div>` : ''}
        <details class="desc rd-props" id="rd-props" open>
          <summary>Hesaplanan özellikler</summary>
          <div class="rd-body"><p class="note">Hesaplanıyor…</p></div>
        </details>` : ''}
        ${M3D.COD && M3D.COD.candidate(info) && !m.crystal && entry.format !== 'cif' ? `
        <div class="info-actions">
          <button type="button" class="btn ghost small" data-crystal title="Bu bileşik için deneysel kristal yapıyı (CIF) getirir ve gösterir">Gerçek kristal yapısı</button>
        </div>
        <div id="crystal-result" class="qm-result" hidden></div>` : ''}
        ${m.crystal ? `<div class="qm-result"><div class="qm-head">Deneysel kristal yapısı</div><table class="qm-table">
          ${m.mineral ? `<tr><th>Mineral/ad</th><td>${esc(m.mineral)}</td></tr>` : ''}
          ${m.formulaSum ? `<tr><th>Formül</th><td>${esc(m.formulaSum)}</td></tr>` : ''}
          ${m.spaceGroup ? `<tr><th>Uzay grubu</th><td>${esc(m.spaceGroup)}</td></tr>` : ''}
          ${m.cell ? `<tr><th>Hücre</th><td>${num(m.cell.a, 3)} × ${num(m.cell.b, 3)} × ${num(m.cell.c, 3)} Å</td></tr>` : ''}
        </table><p class="note">Deneysel kristal koordinatları (kamu malı kaynaktan). Birim hücre içeriği gösterilir.</p></div>` : ''}
        ${M3D.CalcUI && entry.format === 'cif' && M3D.Crystal ? `<div class="info-actions"><button type="button" class="btn ghost small" data-calc-crystal title="Bu kristalin birim hücresini Hesap ekranına alır: bant yapısı, durum yoğunluğu, örgü sabiti">Kristal hesabı</button></div>` : ''}
        ${m.conformer ? `<p class="note">${esc(CONFORMER_NOTE[m.conformer] || '')}</p>` : ''}
        ${m.description ? `<details class="desc"><summary>Açıklama <span class="muted">(İngilizce)</span></summary><p>${esc(m.description.text)}</p></details>` : ''}`;
    }
    if (m.url) {
      html += `<a class="ext-link" href="${esc(m.url)}" target="_blank" rel="noopener">Veritabanı sayfasında aç ↗</a>`;
    }
    els.info.innerHTML = html;
    fillDescriptors();
    renderSafety();
    renderDrug();
    renderSpectra();
    renderPredict();
    renderAnalytics();
  }

  /* ---------- Analitik: kütle spektrumu ---------- */
  function renderAnalytics() {
    const card = $('#analytics-card');
    const m = current && current.entry.meta;
    const info = current && current.info;
    if (!m || info.isMacro) {
      card.hidden = true;
      return;
    }
    const p = m.props || {};
    const formula = p.MolecularFormula || (info.hasH ? C.hillFormula(info.elements) : null);
    const A = M3D.Analytics;
    if (!formula || !A) {
      card.hidden = true;
      return;
    }
    const counts = A.parseFormula(formula);
    const mono = A.monoisotopic(counts);
    if (!mono) {
      card.hidden = true;
      return;
    }
    card.hidden = false;
    const avg = p.MolecularWeight !== undefined ? Number(p.MolecularWeight) : info.hasH ? C.molarMass(info.elements) : null;
    const add = A.adducts(mono);
    const ions = A.availableIons ? A.availableIons(formula) : [{ key: 'M', name: '[M]⁺•' }];
    const T = (s) => (M3D.I18N ? M3D.I18N.t(s) : s);
    const addRows = add
      .map((a) => `<tr><td class="${a.mode === '+' ? 'pos' : 'neg'}">${esc(a.name)}</td><td class="mono">${a.mz.toFixed(4)}</td></tr>`)
      .join('');
    $('#analytics-body').innerHTML = `
      <dl class="props">
        ${prop('Monoizotopik kütle', num(mono, 4), 'Da')}
        ${prop('Ortalama kütle', avg ? num(avg, 2) : '', avg ? 'g/mol' : '')}
      </dl>
      <div class="ms-head">
        <span class="block-label">İzotop deseni (kütle spektrumu)</span>
        <label class="ms-ion-row">İyon<select id="ms-ion">${ions.map((i) => `<option value="${esc(i.key)}">${esc(i.name)}</option>`).join('')}</select></label>
      </div>
      <div id="ms-chart-wrap" class="ms-chart-wrap"></div>
      <div id="ms-detail" class="ms-detail" aria-live="polite"></div>
      <details class="hp-block" open><summary><span class="block-label">Addükt iyonları (m/z)</span></summary>
        <table class="adduct-table">${addRows}</table>
        <div class="ppm-row"><label>Ölçülen m/z<input type="number" step="0.0001" id="ppm-measured" placeholder="ör. 195.0881"></label>
          <select id="ppm-adduct">${add.map((a) => `<option value="${a.mz}">${esc(a.name)}</option>`).join('')}</select>
          <span id="ppm-out" class="ppm-out"></span></div>
      </details>`;

    // --- Kütle spektrumu çubuk grafiği: etiketli eksenler, tüm izotop pikleri, seçilebilir ---
    const niceTicks = (lo, hi, n) => {
      const span = (hi - lo) || 1;
      const mag = Math.pow(10, Math.floor(Math.log10(span / n)));
      const norm = span / n / mag;
      const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
      const out = [];
      for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
      return out;
    };
    let msState = { clear: () => {} };
    const drawMS = (ionKey) => {
      const wrap = $('#ms-chart-wrap');
      const detail = $('#ms-detail');
      if (!wrap) return;
      // Ana grafik: seçilen iyonun izotop deseni (zarfı). İyon seçici ile addükt seçilebilir.
      const pat = A.ionPattern ? A.ionPattern(formula, ionKey, { topN: 24 }) : A.isotopePattern(formula, { topN: 24 });
      if (!pat.length) { wrap.innerHTML = ''; if (detail) detail.textContent = ''; return; }
      const ion = (A.IONS || []).find((i) => i.key === ionKey) || { z: 1 };
      const z = ion.z || 1;
      const W = 360, H = 210, ML = 38, MR = 12, MT = 14, MB = 30;
      const PW = W - ML - MR, PH = H - MT - MB, y0 = MT + PH;
      const mzs = pat.map((d) => d.mz);
      let lo = Math.min(...mzs), hi = Math.max(...mzs);
      const pad = Math.max(hi - lo === 0 ? 2 : (hi - lo) * 0.08, 1 / z);
      lo -= pad; hi += pad;
      const X = (mz) => ML + ((mz - lo) / (hi - lo || 1)) * PW;
      const Y = (rel) => y0 - (rel / 100) * PH;
      const m0 = pat.reduce((a, b) => (b.mz < a.mz ? b : a), pat[0]);
      const baseIdx = pat.reduce((bi, d, i, arr) => (d.rel > arr[bi].rel ? i : bi), 0);
      // ızgara + y ekseni (bağıl bolluk 0–100)
      let grid = '';
      for (const r of [0, 20, 40, 60, 80, 100]) {
        const yy = Y(r).toFixed(1);
        grid += `<line class="ms-grid" x1="${ML}" y1="${yy}" x2="${W - MR}" y2="${yy}"/>`;
        grid += `<text class="ms-tick" x="${ML - 4}" y="${(+yy + 3).toFixed(1)}" text-anchor="end">${r}</text>`;
      }
      let xaxis = '';
      for (const t of niceTicks(lo, hi, 5)) {
        const xx = X(t).toFixed(1);
        xaxis += `<line class="ms-grid" x1="${xx}" y1="${y0}" x2="${xx}" y2="${y0 + 3}"/>`;
        xaxis += `<text class="ms-tick" x="${xx}" y="${y0 + 13}" text-anchor="middle">${Math.round(t)}</text>`;
      }
      let sticks = '', hits = '', plabels = '';
      const placed = [];   // tek satır etiket çakışma önleme
      pat.forEach((d, i) => {
        const xx = X(d.mz), yt = Y(d.rel);
        const isBase = i === baseIdx, isM = d === m0;
        sticks += `<line class="ms-peak${isBase ? ' base' : ''}" data-i="${i}" x1="${xx.toFixed(1)}" y1="${y0}" x2="${xx.toFixed(1)}" y2="${yt.toFixed(1)}"/>`;
        // Vuruş hedefi: komşu piklerin orta noktaları arası dikdörtgen (boşluksuz, kolay seçim)
        const xl = i === 0 ? ML : (X(pat[i - 1].mz) + xx) / 2;
        const xr = i === pat.length - 1 ? W - MR : (X(pat[i + 1].mz) + xx) / 2;
        hits += `<rect class="ms-peak-hit" data-i="${i}" tabindex="0" x="${xl.toFixed(1)}" y="${MT}" width="${Math.max(0.5, xr - xl).toFixed(1)}" height="${PH}"></rect>`;
        if (isBase || isM || d.rel >= 8) {
          if (!placed.some((px) => Math.abs(px - xx) < 15)) {
            placed.push(xx);
            plabels += `<text class="ms-peaklabel${isBase ? ' base' : ''}" x="${xx.toFixed(1)}" y="${(yt - 4).toFixed(1)}" text-anchor="middle">${Math.round(d.mz)}</text>`;
          }
        }
      });
      const axes =
        `<line class="ms-axis" x1="${ML}" y1="${MT}" x2="${ML}" y2="${y0}"/>` +
        `<line class="ms-axis" x1="${ML}" y1="${y0}" x2="${W - MR}" y2="${y0}"/>` +
        `<text class="ms-axislabel" x="${(ML + PW / 2).toFixed(0)}" y="${H - 2}" text-anchor="middle">m/z</text>` +
        `<text class="ms-axislabel" transform="translate(9 ${(MT + PH / 2).toFixed(0)}) rotate(-90)" text-anchor="middle">${esc(T('bağıl bolluk'))}</text>`;
      wrap.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="ms-chart" role="img" aria-label="${esc(T('İzotop deseni (kütle spektrumu)'))}">${grid}${xaxis}${axes}${sticks}${plabels}${hits}</svg>`;
      const peaks = Array.from(wrap.querySelectorAll('.ms-peak'));
      const assign = (k) => (k === 0 ? (ionKey === 'M' ? T('Moleküler iyon [M]⁺•') : T('Monoizotopik pik')) : `${T('İzotop')} (M+${k})`);
      const showDetail = (i) => {
        const d = pat[i];
        if (!detail) return;
        const k = Math.round((d.mz - m0.mz) * z);
        detail.textContent = `m/z ${num(d.mz, 4)} · ${T('bağıl bolluk')} %${num(d.rel, 1)} · ${assign(k)}${i === baseIdx ? ' · ' + T('baz pik') : ''}`;
      };
      const setActive = (i) => { peaks.forEach((el, j) => el.classList.toggle('active', j === i)); showDetail(i); };
      const clearActive = () => { peaks.forEach((el) => el.classList.remove('active')); showDetail(baseIdx); };
      wrap.querySelectorAll('.ms-peak-hit').forEach((h) => {
        const i = +h.dataset.i;
        h.addEventListener('mouseenter', () => setActive(i));
        h.addEventListener('focus', () => setActive(i));
        h.addEventListener('click', () => setActive(i));
      });
      msState = { clear: clearActive };
      showDetail(baseIdx); // açılışta baz piki göster (kırmızı vurgu yok)
    };
    const wrapEl = $('#ms-chart-wrap');
    if (wrapEl) wrapEl.addEventListener('mouseleave', () => msState.clear());
    drawMS('M');
    const ionSel = $('#ms-ion');
    if (ionSel) ionSel.addEventListener('change', () => drawMS(ionSel.value));

    const ppmCalc = () => {
      const meas = parseFloat($('#ppm-measured').value);
      const exact = parseFloat($('#ppm-adduct').value);
      $('#ppm-out').textContent = Number.isFinite(meas) && exact ? `${A.ppm(meas, exact) >= 0 ? '+' : ''}${num(A.ppm(meas, exact), 1)} ppm` : '';
    };
    $('#ppm-measured').addEventListener('input', ppmCalc);
    $('#ppm-adduct').addEventListener('change', ppmCalc);
  }

  /* ---------- Güvenlik ve mevzuat ----------
   * data/pack/safety*.pak açılıştan sonra arka planda okunur (js/safety.js). Açık küçük molekülün
   * CID'si varsa GHS etiketi, mevzuat durumu ve taşıma bilgisi gösterilir. */
  let safetyRow = null; // etkin molekülün güvenlik kaydı (rapor/GBF için)
  async function renderSafety() {
    const card = $('#safety-card');
    safetyRow = null;
    const S = M3D.Safety;
    const m = current && current.entry.meta;
    const cid = m && !current.info.isMacro ? m.cid : null;
    if (!S || !cid) {
      card.hidden = true;
      return;
    }
    const row = await S.get(cid).catch(() => null);
    if (!current || current.entry.meta !== m) return; // başka molekül açıldı
    if (!row) {
      card.hidden = true;
      return;
    }
    safetyRow = row;
    card.hidden = false;
    const body = $('#safety-body');
    const chunks = [];
    const picNames = { GHS01: 'Patlayıcı', GHS02: 'Alevlenir', GHS03: 'Oksitleyici', GHS04: 'Basınçlı gaz', GHS05: 'Aşındırıcı', GHS06: 'Toksik', GHS07: 'Zararlı/tahriş edici', GHS08: 'Ciddi sağlık tehlikesi', GHS09: 'Çevreye zararlı' };
    if (row.pic && row.pic.length) {
      chunks.push(`<div class="ghs-row">${row.pic.map((c) => `<img src="assets/ghs/${c}.svg" width="46" height="46" alt="${esc(picNames[c] || c)}" title="${esc(picNames[c] || c)}">`).join('')}</div>`);
    }
    if (row.sig) chunks.push(`<div class="ghs-signal ${row.sig === 'D' ? 'danger' : 'warn'}">${S.signal(row.sig)}</div>`);
    // Mevzuat rozetleri
    const badges = [];
    const cmr = (row.h || []).some((h) => /^H3[456]0/.test(h));
    if (row.svhc) badges.push(`<span class="reg-badge svhc" title="Yüksek önem arz eden madde (REACH aday listesi)${row.svhc.reason ? ' — ' + esc(row.svhc.reason) : ''}">SVHC${row.svhc.date ? ' · ' + esc(row.svhc.date) : ''}</span>`);
    if (row.rest) badges.push('<span class="reg-badge rest" title="REACH Ek XVII kapsamında kısıtlanmış madde">Ek XVII kısıtlı</span>');
    if (cmr) badges.push('<span class="reg-badge cmr" title="Kanserojen, mutajen veya üreme sistemine toksik (H340/H350/H360)">KMÜT (CMR)</span>');
    if (row.reg) badges.push(`<span class="reg-badge reg" title="REACH/KKDİK kayıtlı madde">Kayıtlı · ${esc(row.reg)}</span>`);
    if (badges.length) chunks.push(`<div class="reg-badges">${badges.join('')}</div>`);
    // H ifadeleri
    if (row.h && row.h.length) {
      chunks.push(`<div class="hp-block"><div class="block-label">Zararlılık ifadeleri</div><ul class="hp-list">${row.h
        .map((c) => `<li><span class="hp-code">${esc(c)}</span> ${esc(S.hText(c) || '—')}</li>`)
        .join('')}</ul></div>`);
    }
    // P ifadeleri (katlanır)
    if (row.p && row.p.length) {
      chunks.push(`<details class="hp-block"><summary><span class="block-label">Önlem ifadeleri</span> <span class="muted">(${row.p.length})</span></summary><ul class="hp-list">${row.p
        .map((c) => `<li><span class="hp-code">${esc(c)}</span> ${esc(S.pText(c) || '—')}</li>`)
        .join('')}</ul></details>`);
    }
    // Taşıma ve fiziksel
    const facts = [];
    if (row.un) facts.push(['UN numarası', String(row.un)]);
    if (row.dot) facts.push(['Taşıma sınıfı', esc(row.dot)]);
    if (row.flash !== undefined) facts.push(['Parlama noktası', `${num(row.flash, 0)} °C`]);
    if (facts.length) chunks.push(`<dl class="props safety-facts">${facts.map(([k, v]) => prop(k, v)).join('')}</dl>`);
    // Depolama sınıfları
    const cls = S.classesOf(row);
    if (cls.length) {
      chunks.push(`<div class="hp-block"><div class="block-label">Depolama sınıfı</div><div class="chips">${cls
        .map((id) => `<span class="chip">${esc(S.className(id))}</span>`)
        .join('')}</div></div>`);
    }
    body.innerHTML = chunks.join('') || '<p class="note">Bu madde için sınıflandırma bilgisi bulunamadı.</p>';
  }

  /* ---------- Bileşik kaydı: ilaç/tıbbi bilgiler ve ölçülmüş spektrumlar ----------
   * Veri kayıt kaynağından istek üzerine getirilir ve bu bilgisayarda saklanır (electron/facts.js).
   * "Kendiliğinden getir" açıkken açılan her bileşik için getirilir; kapalıyken kullanıcı düğmeye basar. */
  const facts = { drug: null, spectra: null };      // { cid, data, busy, error, fetchedAt, fromCache }

  /** Açık yapının kayıt numarası (kütüphanenin kendi aralığındaki numaralar sayılmaz). */
  function factsCid() {
    if (!current || current.info.isMacro) return null;
    const cid = Number(current.entry.meta && current.entry.meta.cid);
    if (!Number.isFinite(cid) || cid <= 0) return null;
    const off = M3D.Sources && M3D.Sources.CHEMBL_OFFSET ? M3D.Sources.CHEMBL_OFFSET : 200000000;
    return cid >= off ? null : cid;
  }

  /** Tek bir ayarı kaydeder (Ayarlar penceresini açmadan). */
  async function saveSetting(key, value) {
    settings = { ...settings, [key]: value };
    try {
      if (desktop && desktop.setSettings) settings = { ...SETTINGS_DEFAULTS, ...(await desktop.setSettings({ [key]: value })) };
      else localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch { /* ayar yazılamadıysa bu oturumda geçerli kalır */ }
  }

  /** Bölümü getirir ve kartı yeniler. */
  async function fetchFacts(kind, refresh) {
    const cid = factsCid();
    if (!cid || !M3D.FactsNet) return;
    const st = (facts[kind] = { cid, data: null, busy: true, error: null });
    paintFacts(kind);
    try {
      const r = await M3D.FactsNet.load(cid, kind, { refresh });
      if (facts[kind] !== st || factsCid() !== cid) return;            // başka molekül açıldı
      Object.assign(st, { data: r.data, busy: false, fetchedAt: r.fetchedAt, fromCache: r.fromCache, warning: r.warning });
      if (M3D.Activity) M3D.Activity.log({ type: 'facts', action: kind, title: entryLabel(current.entry) });
      saveFactsExtra();
    } catch (e) {
      if (facts[kind] !== st) return;
      Object.assign(st, { busy: false, error: (e && e.message) || String(e) });
    }
    paintFacts(kind);
  }

  /** Getirilen bilgilerin özetini belgeye yazar (ham kayıt değil: rozetler, başlıklar, aile sayıları). */
  function saveFactsExtra() {
    const cid = factsCid();
    if (!M3D.Extras || !cid) return;
    const d = facts.drug && facts.drug.cid === cid ? facts.drug.data : null;
    const sp = facts.spectra && facts.spectra.cid === cid ? facts.spectra.data : null;
    if (!d && !sp) return;
    const rec = {
      cid,
      title: (d && d.title) || (sp && sp.title) || (current ? entryLabel(current.entry) : ''),
      at: new Date().toISOString().slice(0, 10),
      summary: d ? d.summary.map((x) => ({ k: x.k, v: x.v })) : [],
      sections: d ? d.sections.map((x) => x.title) : [],
      families: sp ? sp.families.map((f) => ({ id: f.id, label: f.label, count: f.count })) : [],
      records: [],
    };
    M3D.Extras.change((x) => { x.facts = rec; });
  }

  /** Bu yapı için belgede kayıtlı özet (proje yeniden açıldığında, çevrimdışı da görünür). */
  function savedFacts() {
    const cid = factsCid();
    const f = M3D.Extras && M3D.Extras.get ? M3D.Extras.get().facts : null;
    return f && cid && f.cid === cid ? f : null;
  }

  function paintFacts(kind) {
    if (kind === 'drug') renderDrug();
    else renderSpectra();
  }

  /** Karta ortak durum metni: getirilmemiş / getiriliyor / hata. */
  function factsState(st, what) {
    if (!st || (!st.busy && !st.data && !st.error)) {
      return settings.online === false
        ? `<p class="note">${T('Çevrimiçi kaynaklar Ayarlar\'da kapalı. Daha önce getirilen kayıtlar açılabilir.')}</p>`
        : `<p class="note">${what}</p>`;
    }
    if (st.busy) return `<p class="note"><span class="spinner" aria-hidden="true"></span> ${T('Kayıt getiriliyor…')}</p>`;
    if (st.error) return `<p class="dock-warn">${esc(st.error)}</p>`;
    return '';
  }

  function renderDrug() {
    const card = $('#drug-card');
    if (!card) return;
    const cid = factsCid();
    const st = facts.drug && facts.drug.cid === cid ? facts.drug : null;
    if (!facts.drug || facts.drug.cid !== cid) facts.drug = null;
    if (!cid || !M3D.DrugCard || !M3D.FactsNet) { card.hidden = true; return; }
    card.hidden = false;
    const body = $('#drug-body');
    const state = factsState(st, T('Bu bileşiğin endikasyon, sınıf, uyarı ve geliştirme bilgileri kayıt kaynağından getirilebilir.'));
    body.innerHTML = state ? state + savedHTML('drug') : M3D.DrugCard.html(st.data, { fetchedAt: st.fetchedAt, fromCache: st.fromCache });
    const has = !!(st && st.data && !st.data.empty);
    $('#drug-fetch').hidden = !!(st && (st.busy || st.data));
    $('#drug-fetch').disabled = settings.online === false;
    $('#drug-refresh').hidden = !(st && st.data);
    $('#drug-report').hidden = !has;
    $('#drug-csv').hidden = !has;
    $('#drug-auto').checked = !!settings.factsAuto;
    if (settings.factsAuto && !st && settings.online !== false) fetchFacts('drug');
  }

  function renderSpectra() {
    const card = $('#spectra-card');
    if (!card) return;
    const cid = factsCid();
    const st = facts.spectra && facts.spectra.cid === cid ? facts.spectra : null;
    if (!facts.spectra || facts.spectra.cid !== cid) facts.spectra = null;
    if (!cid || !M3D.FactsNet) { card.hidden = true; return; }
    card.hidden = false;
    const body = $('#spectra-body');
    const state = factsState(st, T('Bu bileşik için yayımlanmış NMR, kütle, IR, Raman ve UV ölçümleri getirilebilir.'));
    if (state) body.innerHTML = state + savedHTML('spectra');
    else if (!st.data.total) body.innerHTML = `<p class="note">${T('Bu bileşik için ölçülmüş spektrum kaydı yok.')}</p>`;
    else {
      body.innerHTML = `<div class="spec-chips">${st.data.families.map((f) => `<button type="button" class="spec-chip" data-family="${esc(f.id)}" title="${esc(T('Pencerede aç'))}"><span class="k" data-noi18n>${esc(f.label)}</span><span class="v">${esc(String(f.count))}</span></button>`).join('')}</div>`
        + `<p class="spec-sum muted">${esc(String(st.data.total))} ${T('kayıt')}${st.fromCache ? ` · ${T('bu bilgisayardan')}` : ''}</p>`;
    }
    const has = !!(st && st.data && st.data.total);
    $('#spectra-fetch').hidden = !!(st && (st.busy || st.data));
    $('#spectra-fetch').disabled = settings.online === false;
    $('#spectra-open').hidden = !has;
    $('#spectra-refresh').hidden = !(st && st.data);
    if (settings.factsAuto && !st && settings.online !== false) fetchFacts('spectra');
  }

  /** Ölçülmüş spektrumlar penceresi. */
  function openSpectraCard(family) {
    const st = facts.spectra;
    if (!M3D.SpectraCard) { toast('Bu araç bu ortamda yok.', 'error'); return null; }
    if (!st || !st.data || !st.data.total) { toast('Önce spektrum kayıtlarını getirin.', 'error'); return null; }
    return M3D.SpectraCard.open({
      data: () => (facts.spectra && facts.spectra.data) || null,
      title: () => (current ? entryLabel(current.entry) : ''),
      safe: () => safeName(),
      mol: () => (current && /^(sdf|mol)$/i.test(current.entry.format || '') ? String(current.entry.data) : null),
      family: family || null,
      toast, save: saveData, sheet: saveSheetOf,
      raw: (observed, nucleus) => openNmrCard({ observed, nucleus }),
      report: async (html) => (M3D.assistTools ? M3D.assistTools.insertDraft(html) : false),
    });
  }

  /** Belgede kayıtlı özetin kısa gösterimi (henüz getirilmemişken). */
  function savedHTML(kind) {
    const f = savedFacts();
    if (!f) return '';
    const items = kind === 'drug' ? f.summary.map((x) => `${x.k}: ${x.v}`) : f.families.map((x) => `${x.label} ${x.count}`);
    if (!items.length) return '';
    return `<p class="drug-when muted">${T('Bu projede kayıtlı')} (<span data-noi18n>${esc(f.at)}</span>): <span data-noi18n>${esc(items.slice(0, 5).join(' · '))}</span></p>`;
  }

  $('#spectra-fetch') && $('#spectra-fetch').addEventListener('click', () => fetchFacts('spectra'));
  $('#spectra-refresh') && $('#spectra-refresh').addEventListener('click', () => fetchFacts('spectra', true));
  $('#spectra-open') && $('#spectra-open').addEventListener('click', () => openSpectraCard());
  $('#spectra-body') && $('#spectra-body').addEventListener('click', (e) => {
    const chip = e.target.closest('.spec-chip');
    if (chip) openSpectraCard(chip.dataset.family);
  });

  $('#drug-fetch') && $('#drug-fetch').addEventListener('click', () => fetchFacts('drug'));
  $('#drug-refresh') && $('#drug-refresh').addEventListener('click', () => fetchFacts('drug', true));
  $('#drug-auto') && $('#drug-auto').addEventListener('change', (e) => {
    saveSetting('factsAuto', !!e.target.checked);
    if (e.target.checked) { renderDrug(); renderSpectra(); }
  });
  $('#drug-report') && $('#drug-report').addEventListener('click', async () => {
    const st = facts.drug;
    if (!st || !st.data) return;
    const html = M3D.DrugCard.reportHTML(st.data, current ? entryLabel(current.entry) : '');
    const ok = M3D.assistTools && await M3D.assistTools.insertDraft(html);
    toast(ok ? 'İlaç bilgileri rapora eklendi.' : 'Rapora eklenemedi.', ok ? undefined : 'error');
  });
  $('#drug-csv') && $('#drug-csv').addEventListener('click', () => {
    const st = facts.drug;
    if (!st || !st.data) return;
    saveData(M3D.DrugCard.csv(st.data), `${safeName()}-ilac-bilgileri.csv`);
  });
  $('#drug-body') && $('#drug-body').addEventListener('click', (e) => {
    const more = e.target.closest('.drug-more');
    if (more) {
      const text = more.previousElementSibling;
      const open = text.classList.toggle('clamp');
      more.textContent = open ? T('devamı') : T('kısalt');
      return;
    }
    const link = e.target.closest('.drug-cid');
    if (link) {
      const cid = Number(link.dataset.cid);
      if (cid > 0) showEntry(Sources.loadCID(cid)).catch((err) => toast(`Yapı açılamadı: ${(err && err.message) || err}`, 'error'));
    }
  });

  /* ---------- Tahmini zararlılık ve ADMET (in silico) ----------
   * Açık küçük molekülün yapısından (SMILES/SDF) yayınlanmış, şeffaf QSAR/kural yöntemleriyle
   * tahmin üretir; deneysel güvenlik kaydı olmasa da gösterilir. Tüm çıktılar tavsiye niteliğindedir. */
  async function renderPredict() {
    const card = $('#predict-card');
    if (!card) return;
    const input = chemInput();
    if (!Engine || !input || !current || current.info.isMacro) {
      card.hidden = true;
      return;
    }
    const entry = current.entry;
    let r;
    try {
      r = await Engine.predict(input);
    } catch {
      if (current && current.entry === entry) card.hidden = true;
      return;
    }
    if (!current || current.entry !== entry) return; // başka molekül açıldı
    current.hazard = r || null;
    if (current.descriptors) drawRadar();
    if (!r) {
      card.hidden = true;
      return;
    }
    card.hidden = false;
    const chunks = [];

    // 1) Sucul toksisite (tahmini) — EPA ECOSAR temel narkoz + GHS/SEA sucul akut
    const aq = r.aquatic;
    const aqBadge = aq.ghsAcute
      ? `<span class="reg-badge ${aq.ghsAcute === 1 ? 'cmr' : 'rest'}" title="GHS/SEA sucul akut tehlike kategorisi">Sucul akut ${aq.ghsAcute}</span>`
      : aq.inDomain
        ? '<span class="muted">Eşik altı: sucul akut sınıflandırma öngörülmedi (>100 mg/L).</span>'
        : '<span class="muted">Uygulanabilirlik alanı dışı (logKow > 5); sucul tahmin verilmedi.</span>';
    const aqFacts = aq.inDomain ? `<dl class="props">${prop('Tahmini LC50 (balık, 96 s)', `~${num(aq.lc50mgL, aq.lc50mgL < 10 ? 2 : 0)} mg/L`)}</dl>` : '';
    chunks.push(
      `<div class="hp-block"><div class="block-label">Sucul toksisite (tahmini)</div><div class="reg-badges">${aqBadge}</div>${aqFacts}<p class="note">Temel (minimum) narkoz tahminidir; reaktif/özgül etki mekanizması olan maddeler daha toksik olabilir.</p></div>`,
    );

    // 2) Biyobirikim (PBT ön-eleme)
    const b = r.bioaccum;
    const bBadge = b.flag
      ? '<span class="reg-badge cmr" title="PBT ön-eleme: logKow ≥ 4,5">Olası biyobirikimli</span>'
      : '<span class="reg-badge reg">Biyobirikim beklenmiyor</span>';
    chunks.push(`<div class="hp-block"><div class="block-label">Biyobirikim (PBT ön-eleme)</div><div class="reg-badges">${bBadge}</div><dl class="props">${prop('log Kow (hesaplanan)', num(b.logKow, 2))}</dl></div>`);

    // 3) Genotoksisite yapısal uyarıları (Benigni-Bossa / ISS)
    if (r.genotox.length) {
      chunks.push(
        `<div class="hp-block"><div class="block-label">Genotoksisite yapısal uyarıları <span class="muted">(${r.genotox.length})</span></div><ul class="hp-list">${r.genotox
          .map((g) => `<li><span class="hp-code">${esc(g.n)}</span> ${esc(g.mech)}</li>`)
          .join('')}</ul><p class="note">Olası genotoksisite/kanserojenlik uyarısı; varlık/yokluk düzeyindedir, deneysel doğrulama (ör. Ames) gerektirir.</p></div>`,
      );
    } else {
      chunks.push('<div class="hp-block"><div class="block-label">Genotoksisite yapısal uyarıları</div><p class="note">Bilinen yapısal uyarı bulunamadı (uyarı yokluğu güvenli olduğu anlamına gelmez).</p></div>');
    }

    // 4) ADMET / fizikokimyasal (kural tabanlı)
    const a = r.admet;
    const admetFacts = [
      ['Bağırsak emilimi (GI)', a.giHigh ? 'Yüksek olasılık' : 'Düşük olasılık'],
      ['Kan-beyin bariyeri', a.bbb ? 'Geçiş olası' : 'Geçiş düşük olasılık'],
      ['Lipinski ihlali', `${a.lipinskiViol} / 4`],
      ['Veber (oral)', a.veberOk ? 'Kurallara uygun' : 'Kurallara uygun değil'],
      ['Sudaki çözünürlük (logS, ESOL)', num(r.logS, 2)],
    ];
    chunks.push(`<div class="hp-block"><div class="block-label">ADMET / fizikokimyasal</div><dl class="props">${admetFacts.map(([k, v]) => prop(k, v)).join('')}</dl></div>`);

    $('#predict-body').innerHTML = chunks.join('');
  }

  async function loadSafety() {
    try {
      M3D.Safety = await M3D.SafetyData.load({
        readPack: Sources.readPack,
        fetchJSON: async (u) => {
          const r = await fetch(u);
          if (!r.ok) throw new Error(u);
          return r.json();
        },
      });
    } catch (e) {
      console.warn('Güvenlik verisi yüklenemedi:', e);
      return;
    }
    if (current) renderSafety();
  }

  /* ---------- Kimya motoru: hesaplanan özellikler ---------- */
  const Engine = M3D.ChemEngine && M3D.ChemEngine.available() ? M3D.ChemEngine : null;

  // Motorun okuyabileceği girdi: SMILES ya da (SDF ise) 3B mol dosyası
  function chemInput() {
    if (!current || current.info.isMacro) return null;
    const { entry } = current;
    const p = entry.meta.props || {};
    return p.SMILES || (entry.format === 'sdf' ? entry.data : null);
  }

  let radarOpen = true; // kullanıcı kapatırsa sonraki moleküllerde de kapalı kalır
  async function fillDescriptors() {
    const box = $('#rd-props .rd-body');
    const input = chemInput();
    if (!box || !Engine || !input) return;
    const entry = current.entry;
    let d;
    try {
      d = await Engine.descriptors(input);
    } catch (e) {
      if (current && current.entry === entry) box.innerHTML = `<p class="note">Hesaplanamadı: ${esc(e.message)}</p>`;
      return;
    }
    if (!current || current.entry !== entry || !box.isConnected) return;
    current.descriptors = d;
    const p = entry.meta.props || {};
    const n = (x, k = 2) => (x === null || x === undefined ? '' : num(x, k));
    box.innerHTML = `
      <dl class="props">
        ${prop('Mol kütlesi', n(d.mw), 'g/mol')}
        ${prop('Tam kütle', n(d.exactMass, 4), 'Da')}
        ${prop('logP (Crippen)', n(d.logP))}
        ${prop('Molar refraktivite', n(d.mr, 1))}
        ${prop('TPSA', n(d.tpsa, 1), 'Å²')}
        ${prop('H-bağı verici', d.hbd)}
        ${prop('H-bağı alıcı', d.hba)}
        ${prop('Dönebilen bağ', d.rotatable)}
        ${prop('Ağır atom', d.heavyAtoms)}
        ${prop('Halka', d.rings)}
        ${prop('Aromatik halka', d.aromaticRings)}
        ${prop('Heterohalka', d.heterocycles)}
        ${prop('Fsp³', n(d.fsp3))}
        ${prop('Stereomerkez', d.stereocenters)}
      </dl>
      ${p.HBondDonorCount === undefined ? lipinski({ MolecularWeight: d.mw, XLogP: d.logP, HBondDonorCount: d.hbd, HBondAcceptorCount: d.hba }) : ''}
      ${!p.SMILES && d.smiles ? `<div class="block"><div class="block-label">SMILES <button type="button" class="link-btn" data-copy="${esc(d.smiles)}">Kopyala</button></div><code class="smiles">${esc(d.smiles)}</code></div>` : ''}
      ${!p.InChIKey && d.inchikey ? `<div class="block"><div class="block-label">InChIKey</div><code class="smiles">${esc(d.inchikey)}</code></div>` : ''}
      <details class="desc radar-box" id="radar-box" ${radarOpen ? 'open' : ''}>
        <summary>İlaç benzerliği</summary>
        <div class="radar-body"></div>
      </details>
      <div class="info-actions"><button type="button" class="btn ghost small" data-to-table title="Bu molekülün hesaplanan değerlerini Tablo ekranındaki “Kaydedilen veriler” sayfasına satır olarak ekler">Tabloya kaydet</button></div>
      <p class="note">Bu bilgisayarda hesaplandı; veritabanı değerlerinden (XLogP3 vb.) yöntem farkı kadar ayrılabilir.</p>`;
    const rb = box.querySelector('#radar-box');
    if (rb) rb.addEventListener('toggle', () => { radarOpen = rb.open; });
    drawRadar();
  }

  /**
   * Ağızdan alınan ilaçlarda sık görülen aralıkla karşılaştıran altı eksenli grafik.
   * Çözünürlük (logS) tahmini zararlılık hesabından gelir; o henüz bitmediyse ekseni boş çizilir.
   */
  function drawRadar() {
    const box = $('#radar-box .radar-body');
    const d = current && current.descriptors;
    if (!box || !d || !M3D.Radar) return;
    const hz = (current && current.hazard) || null;
    const list = M3D.Radar.axes({ logP: d.logP, mw: d.mw, tpsa: d.tpsa, logS: hz ? hz.logS : null, fsp3: d.fsp3, rotatable: d.rotatable });
    const out = list.filter((a) => a.state === 'low' || a.state === 'high');
    const tr = (s) => (M3D.I18N ? M3D.I18N.t(s) : s);
    box.innerHTML = `${M3D.Radar.svg(list, { size: 270, title: tr('İlaç benzerliği radar grafiği'), t: tr, fmt: (v, k) => num(v, k) })}
      <p class="note">${out.length
        ? `${tr('Aralık dışında')}: ${out.map((a) => esc(tr(a.label).toLocaleLowerCase('tr'))).join(', ')}.`
        : tr('Altı özelliğin hepsi, ağızdan alınan ilaçlarda sık görülen aralıkta.')}</p>
      <p class="note">${tr('Yeşil bant, ağızdan alınan ilaçlarda sık görülen aralıktır (Daina, Michielin, Zoete 2017); kural değil, yol göstericidir.')}</p>
      <div class="info-actions"><button type="button" class="btn ghost small" data-radar-svg>SVG</button><button type="button" class="btn ghost small" data-radar-png>PNG</button></div>`;
  }

  /** Bilgi panelindeki hesaplanan değerler (özellikler ve varsa hızlı kuantum sonucu) → tablo satırı. */
  function infoValues() {
    const { entry, info, descriptors: d, qm } = current;
    const p = entry.meta.props || {};
    const f = p.MolecularFormula || (info.hasH ? C.hillFormula(info.elements) : (d && d.formula) || '');
    const v = [['Formül', f]];
    if (d) {
      v.push(['Mol kütlesi (g/mol)', d.mw], ['Tam kütle (Da)', d.exactMass], ['logP (Crippen)', d.logP], ['Molar refraktivite', d.mr], ['TPSA (Å²)', d.tpsa], ['H-bağı verici', d.hbd], ['H-bağı alıcı', d.hba],
        ['Dönebilen bağ', d.rotatable], ['Ağır atom', d.heavyAtoms], ['Halka', d.rings], ['Aromatik halka', d.aromaticRings], ['Fsp³', d.fsp3], ['Stereomerkez', d.stereocenters]);
    }
    if (qm) {
      v.push(['Yöntem', 'GFN2'], ['Toplam enerji (Eₕ)', qm.energy], ['HOMO (eV)', qm.homo], ['LUMO (eV)', qm.lumo], ['HOMO–LUMO aralığı (eV)', qm.gap], ['Dipol momenti (D)', qm.dipole]);
    }
    return v.map(([k, x]) => [k, typeof x === 'number' ? +x.toPrecision(10) : x]);
  }
  async function saveInfoToTable(values = infoValues()) {
    if (!current) return;
    const { entry, key, descriptors: d } = current;
    const p = entry.meta.props || {};
    const smiles = p.SMILES || (d && d.smiles) || '';
    try {
      const r = await tableCtl.saveRow({
        key: `mol:${identOf(entry) || smiles || key || entry.meta.title}`, name: entry.meta.label || entry.meta.title || 'Molekül', smiles,
        input: smiles || (entry.format === 'sdf' ? entry.data : ''), cid: hasPubCid(entry.meta.cid) ? entry.meta.cid : null, values,
      });
      toast(r.updated ? `Tablo ekranındaki “${r.sheet}” sayfası güncellendi.` : `Tablo ekranındaki “${r.sheet}” sayfasına kaydedildi.`);
    } catch (e) { toast(`Tabloya kaydedilemedi: ${(e && e.message) || e}`, 'error'); }
  }

  els.info.addEventListener('click', async (e) => {
    if (e.target.closest('[data-similar]')) {
      const input = (current.descriptors && current.descriptors.smiles) || chemInput();
      StructSearch.run('sim', input, { label: current.entry.meta.label || current.entry.meta.title, exclude: current.key });
      return;
    }
    if (e.target.closest('[data-substruct]')) {
      const input = (current.descriptors && current.descriptors.smiles) || (current.entry.meta.props || {}).SMILES;
      if (!input) {
        toast('Bu yapının SMILES gösterimi henüz hesaplanmadı; birazdan tekrar deneyin.', 'error');
        return;
      }
      StructSearch.run('sub', input, { label: current.entry.meta.label || current.entry.meta.title });
      return;
    }
    if (e.target.closest('[data-radar-svg]') || e.target.closest('[data-radar-png]')) {
      const svg = $('#radar-box svg');
      if (!svg) return;
      const name = `${safeName()}-ilac-benzerligi`;
      if (e.target.closest('[data-radar-svg]')) saveOutput({ name: `${name}.svg`, text: svg.outerHTML, filterName: 'SVG görüntüsü', ext: 'svg' });
      else saveOutput({ name: `${name}.png`, dataUrl: await svgToPng({ svg: svg.outerHTML, width: svg.viewBox.baseVal.width, height: svg.viewBox.baseVal.height }, 3), filterName: 'PNG görüntüsü', ext: 'png' });
      return;
    }
    if (e.target.closest('[data-to-table]')) {
      saveInfoToTable();
      return;
    }
    if (e.target.closest('[data-edit]')) {
      editInDraw();
      return;
    }
    const qmBtn = e.target.closest('[data-qm]');
    if (qmBtn) {
      runQM(qmBtn);
      return;
    }
    if (e.target.closest('[data-calc-open]')) {
      setView('calc');
      if (M3D.calcCtl) M3D.calcCtl.refreshMolecule(true);
      return;
    }
    if (e.target.closest('[data-calc-crystal]')) {
      setView('calc');
      if (M3D.calcCtl) M3D.calcCtl.useCrystal();
      return;
    }
    const crBtn = e.target.closest('[data-crystal]');
    if (crBtn) {
      runCrystal(crBtn);
      return;
    }
    const lig = e.target.closest('[data-ligand]');
    if (lig) {
      viewer.focusLigand(lig.dataset.ligand);
      syncControls();
      return;
    }
    const cp = e.target.closest('[data-copy]');
    if (cp) {
      try {
        await navigator.clipboard.writeText(cp.dataset.copy);
        toast('SMILES panoya kopyalandı.');
      } catch {
        const code = cp.closest('.block').querySelector('code');
        const range = document.createRange();
        range.selectNodeContents(code);
        const sel = getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        toast('Metin seçildi; Ctrl+C ile kopyalayabilirsiniz.');
      }
    }
  });

  /* ---------- Kuantum hesap (yarı-ampirik, xtb) ---------- */
  async function runQM(btn) {
    if (!current || !viewer.atoms || !viewer.atoms.length) return;
    const atoms = viewer.atoms.map((a) => ({ elem: a.elem, x: a.x, y: a.y, z: a.z }));
    const { entry } = current;
    const tabId = docs && docs.active;
    const box = $('#qm-result');
    if (atoms.length > M3D.QM.maxAtoms()) {
      toast(`Bu özellik en çok ${M3D.QM.maxAtoms()} atomluk yapılar içindir (${atoms.length} atom).`, 'error');
      return { ok: false, error: `Kuantum hesap en çok ${M3D.QM.maxAtoms()} atomluk yapılar içindir (${atoms.length} atom).` };
    }
    btn.disabled = true;
    const old = btn.textContent;
    btn.textContent = 'Hesaplanıyor…';
    if (box) {
      box.hidden = false;
      box.innerHTML = '<p class="note">Yarı-ampirik hesap sürüyor (geometri iyileştiriliyor)…</p>';
    }
    try {
      const r = await M3D.QM.optimize(atoms, current.entry.meta);
      if (!r || !r.ok) throw new Error((r && r.error) || 'Hesap tamamlanamadı.');
      if (current && current.entry === entry) {
        applyQM(r);
        if (docs) docs.touch();
      } else if (docs && docs.get(tabId)) {
        // Hesap sürerken başka sekmeye geçildi: sonuç kendi sekmesine yazılır, o sekme açılınca görünür
        await docs.edit(tabId, (d) => { if (d.mem && d.mem.entry === entry) d.qm = r; });
        toast('Hızlı kuantum hesabı bitti; sonuç kendi sekmesinde.');
      }
      return r;
    } catch (err) {
      if (box) box.innerHTML = `<p class="note error">${esc(String((err && err.message) || err))}</p>`;
      return { ok: false, error: String((err && err.message) || err) };
    } finally {
      btn.disabled = false;
      btn.textContent = old;
    }
  }

  /** Hızlı kuantum sonucu: iyileştirilen konumlar ve yükler sahneye, değerler bilgi kartına. */
  function applyQM(r) {
    current.qm = r;
    if (r.atoms || r.charges) viewer.applyQMResult(r.atoms || null, r.charges || null);
    renderQMResult($('#qm-result'), r);
  }

  function renderQMResult(box, r) {
    if (!box) return;
    box.hidden = false;
    const fmt = (v, d) => (Number.isFinite(v) ? v.toFixed(d) : '—');
    const rows = [
      ['Toplam enerji', fmt(r.energy, 6), 'Eₕ'],
      ['HOMO', fmt(r.homo, 2), 'eV'],
      ['LUMO', fmt(r.lumo, 2), 'eV'],
      ['HOMO–LUMO aralığı', fmt(r.gap, 2), 'eV'],
      ['Dipol momenti', fmt(r.dipole, 2), 'D'],
    ]
      .map(([k, v, u]) => `<tr><th>${k}</th><td>${v} <span class="unit">${u}</span></td></tr>`)
      .join('');
    box.innerHTML = `
      <div class="qm-head">Kuantum hesap <span class="muted">(yarı-ampirik, GFN2)</span></div>
      <table class="qm-table">${rows}</table>
      <div class="info-actions"><button type="button" class="btn ghost small" data-to-table title="Bu molekülün hesaplanan değerlerini Tablo ekranındaki “Kaydedilen veriler” sayfasına satır olarak ekler">Tabloya kaydet</button></div>
      ${r.charges ? `<label class="qm-toggle"><input type="checkbox" id="qm-charge-color"> Kısmi yüke göre renklendir</label>` : ''}
      <p class="note">3B geometri iyileştirildi. Sonuçlar tahminidir; kritik çalışmalarda üst düzey yöntemlerle doğrulayın.${Number.isFinite(r.elapsedMs) ? ` (${(r.elapsedMs / 1000).toFixed(1)} sn)` : ''}</p>`;
    const cb = $('#qm-charge-color');
    if (cb) cb.addEventListener('change', () => update({ color: cb.checked ? 'charge' : 'element' }));
  }

  /* ---------- Gerçek kristal yapısı (deneysel, CIF) ---------- */
  async function runCrystal(btn) {
    if (!current || !current.info) return;
    const box = $('#crystal-result');
    btn.disabled = true;
    const old = btn.textContent;
    btn.textContent = 'Getiriliyor…';
    if (box) {
      box.hidden = false;
      box.innerHTML = '<p class="note">Deneysel kristal yapısı aranıyor…</p>';
    }
    try {
      const entry = await M3D.COD.crystal(current.info, current.entry.meta || {});
      if (!(await openedTab(null, entry))) openFresh(() => show(entry, null)); // CIF yüklenir; bilgi kartı deneysel kristal bilgisini gösterir
      toast('Deneysel kristal yapısı yüklendi.');
      return { ok: true };
    } catch (err) {
      const msg = String((err && err.message) || err);
      if (box) box.innerHTML = `<p class="note error">${esc(msg)}</p>`;
      else toast(msg, 'error');
      btn.disabled = false;
      btn.textContent = old;
      return { ok: false, error: msg };
    }
  }

  function renderComposition() {
    const { info } = current;
    const counts = info.elements;
    const order = Object.keys(counts).sort((a, b) => {
      const rank = (x) => (x === 'C' ? 0 : x === 'H' ? 1 : 2);
      return rank(a) - rank(b) || a.localeCompare(b);
    });
    const total = info.atomCount;
    els.comp.innerHTML = `
      <div class="comp-bar">${order.map((e) => `<span style="flex:${counts[e]};background:${M3D.elementColorHex(e)}" title="${esc(C.ELEMENT_NAMES[e] || e)}"></span>`).join('')}</div>
      <ul class="comp-list">${order
        .map((e) => `<li><span class="dot" style="background:${M3D.elementColorHex(e)}"></span><b>${esc(e)}</b><span class="muted">${esc(C.ELEMENT_NAMES[e] || '')}</span><span class="count">${num(counts[e], 0)}</span><span class="pct">%${num((counts[e] / total) * 100, 1)}</span></li>`)
        .join('')}</ul>
      ${info.isMacro && !info.hasH ? '<p class="note">Kristal yapılarda hidrojen atomları genellikle çözümlenmez; sayıma dahil değildir.</p>' : ''}`;
  }

  /* ---------- Görünüm denetimleri ---------- */
  function syncControls() {
    const s = viewer.state;
    const info = current ? current.info : null;
    const macro = !!(info && info.isMacro);
    // O yapıya uygulanamayan denetimler pasif bırakılmaz, gizlenir
    $$('[data-rep]').forEach((b) => {
      b.hidden = M3D.MolViewer.POLYMER_REPS.has(b.dataset.rep) && !macro;
      b.setAttribute('aria-pressed', String(b.dataset.rep === s.rep));
    });
    const colorSel = $('#color-scheme');
    $$('option', colorSel).forEach((o) => {
      o.hidden = o.disabled = (o.dataset.macro === '1' && !macro) || (o.value === 'bfactor' && !(info && info.bRange));
    });
    colorSel.value = s.color;
    $('#uniform-color-row').hidden = s.color !== 'uniform';
    $('#uniform-color').value = s.uniformColor;
    $('#surface-type').value = s.surface;
    $('#surface-opacity').value = Math.round(s.surfaceOpacity * 100);
    $('#surface-opacity-row').hidden = s.surface === 'none';
    $('#opt-h').checked = s.showH;
    $('#opt-axes').checked = s.axes;
    $('#opt-fog').value = String(s.fog);
    $('#opt-clip').value = String(s.clip);
    $('#opt-water').checked = s.showWater;
    $('#opt-water').disabled = !macro || !info.waterCount;
    $('#opt-ligands').checked = s.ligands;
    $('#opt-ligands').disabled = !macro || !info.ligands.length;
    $('#opt-pocket').checked = s.pocket;
    $('#opt-pocket').disabled = !macro || !info.ligands.length;
    $$('.macro-only').forEach((el) => (el.hidden = !macro));
    $('#opt-water').closest('label').hidden = !macro || !info.waterCount;
    $('#opt-ligands').closest('label').hidden = !macro || !info.ligands.length;
    $('#opt-pocket').closest('label').hidden = !macro || !info.ligands.length;
    $('#opt-h').closest('label').hidden = !!info && !info.hasH;
    const labelSel = $('#label-mode');
    $$('option', labelSel).forEach((o) => (o.hidden = o.disabled = o.dataset.macro === '1' && !macro));
    $$('[data-view]').forEach((b) => {
      b.disabled = (b.dataset.view === '2d' || b.dataset.view === 'split') && macro;
      b.title = b.disabled ? '2B formül yalnızca küçük moleküller için çizilir' : '';
    });
    labelSel.value = s.labels;
    $$('[data-bg]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.bg === s.bg)));
    $('#btn-spin').setAttribute('aria-pressed', String(s.spin));
    if ($('#btn-ortho')) $('#btn-ortho').setAttribute('aria-pressed', String(!!s.ortho));
    if (M3D.Workbench) M3D.Workbench.sync();
    $('#view-fx').value = s.fx;
    $('#opt-ortho').checked = s.ortho;
    $('#view-stereo').value = s.stereo;
  }

  function update(patch) {
    if (project.path || project.id) markDirty(); // dosyaya ya da çalışma alanına bağlıysa değişiklik izlenir
    else if (docs && !applying) docs.touch();
    viewer.set(patch);
    syncControls();
    renderLegend();
    if (M3D.SceneTree && ['showH', 'showWater', 'ligands'].some((k) => k in patch)) M3D.SceneTree.refresh();
    if (M3D.History && current && !applying && Object.keys(patch).some((k) => STATE_KEYS.includes(k))) M3D.History.push(patchName(patch), 'view', { merge: Object.keys(patch).join() });
  }

  $('#rep-grid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rep]');
    if (b && !b.disabled) update({ rep: b.dataset.rep });
  });
  $('#color-scheme').addEventListener('change', (e) => update({ color: e.target.value }));
  $('#uniform-color').addEventListener('input', (e) => update({ uniformColor: e.target.value }));
  $('#surface-type').addEventListener('change', (e) => update({ surface: e.target.value }));
  $('#surface-opacity').addEventListener('change', (e) => update({ surfaceOpacity: Number(e.target.value) / 100 }));
  $('#opt-h').addEventListener('change', (e) => update({ showH: e.target.checked }));
  $('#opt-axes').addEventListener('change', (e) => update({ axes: e.target.checked }));
  $('#view-fx').addEventListener('change', (e) => update({ fx: e.target.value }));
  $('#opt-ortho').addEventListener('change', (e) => update({ ortho: e.target.checked }));
  $('#view-stereo').addEventListener('change', (e) => update({ stereo: e.target.value }));
  $('#opt-fog').addEventListener('input', (e) => update({ fog: Number(e.target.value) }));
  $('#opt-clip').addEventListener('input', (e) => update({ clip: Number(e.target.value) }));
  $('#opt-water').addEventListener('change', (e) => update({ showWater: e.target.checked }));
  $('#opt-ligands').addEventListener('change', (e) => update({ ligands: e.target.checked }));
  $('#opt-pocket').addEventListener('change', (e) => update({ pocket: e.target.checked }));
  $('#label-mode').addEventListener('change', (e) => update({ labels: e.target.value }));
  $('#bg-swatches').addEventListener('click', (e) => {
    const b = e.target.closest('[data-bg]');
    if (b) update({ bg: b.dataset.bg });
  });

  /* ---------- Lejant ---------- */
  function gradientCSS(stops) {
    return `linear-gradient(90deg, ${stops.join(', ')})`;
  }
  function renderLegend() {
    if (!current) {
      els.legend.hidden = true;
      return;
    }
    const s = viewer.state;
    const info = current.info;
    const G = M3D.MolViewer.GRADIENTS;
    const sw = (color, label) => `<span class="lg-item"><span class="dot" style="background:${color}"></span>${esc(label)}</span>`;
    const grad = (stops, left, right, title) => `
      <div class="lg-title">${esc(title)}</div>
      <div class="lg-grad" style="background:${gradientCSS(stops)}"></div>
      <div class="lg-ends"><span>${left}</span><span>${right}</span></div>`;
    let html = '';
    switch (s.color) {
      case 'element': {
        const els2 = Object.keys(info.elements).sort((a, b) => info.elements[b] - info.elements[a]).slice(0, 8);
        html = `<div class="lg-title">Element (CPK)</div><div class="lg-row">${els2.map((e) => sw(M3D.elementColorHex(e), e)).join('')}</div>`;
        break;
      }
      case 'ss': {
        const ss = C.SS_INFO.map((x, i) => (i === 2 ? { ...x, color: M3D.MolViewer.coilColor(s.bg) } : x));
        html = `<div class="lg-title">İkincil yapı</div><div class="lg-row">${ss.map((x) => sw(x.color, x.label)).join('')}</div>`;
        break;
      }
      case 'chain':
        html = `<div class="lg-title">Zincir</div><div class="lg-row">${info.chains.slice(0, 12).map((c, i) => sw(C.CHAIN_PALETTE[i % C.CHAIN_PALETTE.length], c || '–')).join('')}</div>`;
        break;
      case 'polarity':
        html = `<div class="lg-title">Yan zincir polaritesi</div><div class="lg-row">${Object.values(C.POLARITY_INFO).map((x) => sw(x.color, x.label)).join('')}</div>`;
        break;
      case 'hydro':
        html = grad(G.HYDRO, 'Hidrofilik (−4,5)', 'Hidrofobik (+4,5)', 'Hidrofobiklik · Kyte–Doolittle');
        break;
      case 'bfactor':
        html = info.bRange ? grad(G.BFACTOR, `${num(info.bRange[0], 0)} Å² · düzenli`, `esnek · ${num(info.bRange[1], 0)} Å²`, 'B-faktörü (sıcaklık faktörü)') : '';
        break;
      case 'spectrum':
        html = info.isMacro ? grad(G.RAINBOW, 'N-ucu', 'C-ucu', 'Dizi sırası (gökkuşağı)') : grad(G.RAINBOW, 'İlk atom', 'Son atom', 'Atom sırası');
        break;
      case 'residue':
        html = '<div class="lg-title">Amino asit türü</div><div class="lg-row muted">Her kalıntı türü kendi rengiyle</div>';
        break;
      default:
        html = '';
    }
    els.legend.innerHTML = html;
    els.legend.hidden = !html;
  }

  /* ---------- 2B formül ---------- */
  const F2 = { view: '3d', mode: 'condensed', colored: false, entry: null, molPromise: null, out: null };
  const paper = $('#formula-paper');
  const fnote = $('#formula-note');

  /* ---------- Çizim tahtası (Ketcher) ---------- */
  const Draw = M3D.DrawBoard;
  const drawStatus = $('#draw-status');
  let drawStatusTimer = 0;
  function drawSay(msg, ms = 4000) {
    drawStatus.textContent = msg;
    clearTimeout(drawStatusTimer);
    if (ms) drawStatusTimer = setTimeout(() => (drawStatus.textContent = ''), ms);
  }

  function openDraw() {
    const msg = $('#draw-msg');
    return Draw.open($('#draw-frame')).then(
      (k) => {
        msg.hidden = true;
        return k;
      },
      (e) => {
        msg.hidden = false;
        msg.textContent = e.message;
        throw e;
      },
    );
  }

  // Çizimin SMILES'ı; boşsa kullanıcıya söyler ve null döner
  async function drawnSmiles() {
    try {
      await openDraw();
      const smi = await Draw.smiles();
      if (!smi) {
        drawSay('Önce bir molekül çizin.');
        return null;
      }
      return smi;
    } catch (e) {
      drawSay(e.message || 'Çizim okunamadı.', 6000);
      return null;
    }
  }

  $('#draw-to3d').addEventListener('click', async () => {
    const smi = await drawnSmiles();
    if (!smi) return;
    els.mode.value = 'auto';
    setView('3d');
    // Çizilen molekül kütüphanede varsa adıyla ve bütün bilgileriyle açılır
    let key = null;
    if (Engine) {
      setBusy(true, 'Kütüphanede aranıyor…');
      key = await Engine.identify(smi).catch(() => null);
      setBusy(false);
    }
    if (!key && Engine) {
      const xl = await Sources.xlLookup(smi).catch(() => null);
      if (xl) key = `cid:${xl.cid}`;
    }
    const it = await libItem(key);
    if (it) loadQuery(key, 'auto', it.name);
    else loadQuery(`smiles:${smi}`, 'auto');
  });
  $('#draw-sub').addEventListener('click', async () => {
    const smi = await drawnSmiles();
    if (smi) StructSearch.run('sub', smi, { label: 'Çizim' });
  });
  $('#draw-sim').addEventListener('click', async () => {
    const smi = await drawnSmiles();
    if (smi) StructSearch.run('sim', smi, { label: 'Çizim' });
  });
  $('#draw-copy').addEventListener('click', async () => {
    const smi = await drawnSmiles();
    if (!smi) return;
    try {
      await navigator.clipboard.writeText(smi);
      drawSay(`SMILES panoya kopyalandı: ${smi}`);
    } catch {
      drawSay(smi, 0);
    }
  });
  $('#draw-clear').addEventListener('click', async () => {
    try {
      await openDraw();
      await Draw.clear();
    } catch (e) {
      drawSay(e.message, 6000);
    }
  });
  Draw.on('error', (m) => drawSay(m, 8000));

  // Açık küçük molekülü çizim tahtasına aktarır (SMILES varsa düzgün yerleşim için o kullanılır)
  async function editInDraw() {
    if (!current || current.info.isMacro) return;
    const { entry } = current;
    const p = entry.meta.props || {};
    setView('draw');
    try {
      await openDraw();
      let input = p.SMILES || entry.data2d || null;
      if (!input && entry.format === 'sdf' && Engine) input = await Engine.depict2D(entry.data);
      if (!input) throw new Error('Bu dosya biçimi çizim tahtasına aktarılamıyor.');
      await Draw.load(input);
      drawSay(`${entry.meta.label || entry.meta.title || 'Molekül'} çizim tahtasına aktarıldı.`);
    } catch (e) {
      drawSay(e.message || 'Aktarılamadı.', 6000);
    }
  }

  let calcWindow = null; // Hesap ve Rapor ayrı birer pencerede açılır (js/pane-window.js)
  let reportWindow = null;
  async function openPaneWindow(pw) {
    try {
      await pw.open();
      if (els.stage.dataset.view === pw.kind) setView(lastWorkView === pw.kind ? '3d' : lastWorkView); // ekran ana pencereden ayrıldı
    } catch (e) { // pencere açılamıyorsa ekran bu seferlik ana pencerede gösterilir; sonraki açılışta yine denenir
      toast(e.message, 'error');
      return setView(pw.kind, { embed: true });
    }
    if (pw.kind === 'report') return M3D.Report.activate();
    return M3D.calcCtl ? M3D.calcCtl.activate() : null;
  }

  let lastWorkView = '3d'; // Rapor/Protokol düğmesine yeniden basılınca dönülecek görünüm
  function setView(v, { embed = false } = {}) {
    if (v === 'report') rebindReport(); // rapor ekranı istenen sekmenin raporlarını gösterir
    const pw = v === 'calc' ? calcWindow : v === 'report' ? reportWindow : null;
    if (pw && !embed && pw.wanted()) return openPaneWindow(pw);
    if ((v === '2d' || v === 'split') && current && current.info.isMacro) {
      toast('2B formül yalnızca küçük moleküller için çizilir.', 'error');
      return;
    }
    const was = els.stage.dataset.view;
    F2.view = v;
    els.stage.dataset.view = v;
    $$('.view-switch [data-view], .rb-views [data-view], .top-view[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
    if (v !== 'report' && v !== 'protocol') lastWorkView = v;
    if (v === '2d' || v === 'split') renderFormula();
    if (v === 'draw') openDraw().catch(() => {}); // hata iletisi tahtanın yerinde gösterilir
    if (v === 'dock') dockCtl.activate();
    else if (was === 'dock') dockCtl.deactivate();
    if (v === 'fel') felCtl.activate();
    else if (was === 'fel') felCtl.deactivate();
    if (v === 'admet') admetCtl.activate();
    else if (was === 'admet') admetCtl.deactivate();
    if (v === 'calc' && M3D.calcCtl) M3D.calcCtl.activate();
    if (v === 'report' && M3D.Report) M3D.Report.activate();
    if (v === 'protocol' && M3D.Protocols) M3D.Protocols.activate();
    fitViewSwitch(); // aynı karede: yavaş çizimde düğmeler araç çubuğunun üstünde görünmesin
    requestAnimationFrame(() => {
      fitViewSwitch();
      viewer.v.resize();
      if (v === 'split' && was !== 'split') viewer.keepInView();
      viewer.v.render();
    });
  }

  // Görünüm düğmeleri grubu 3B + 2B görünümünde formül çubuğuna yatayda binerse o çubuk bir sıra aşağı iner: düğme grubu hiçbir düğmeyi örtmez (dil ve genişlikten bağımsız)
  const viewSwitchEl = $('.view-switch');
  const formulaPaneEl = $('.formula-pane');
  function fitViewSwitch() {
    if (!viewSwitchEl || !els.stage) return;
    const vs = viewSwitchEl.getBoundingClientRect();
    if (!vs.width) return;
    // Rapor görünümünde başlık satırı görünüm düğmelerinin sağından başlar
    els.stage.style.setProperty('--vs-pad', `${Math.ceil(vs.right - els.stage.getBoundingClientRect().left + 4)}px`);
    const beside = (r) => r.width > 0 && r.left < vs.right + 8 && vs.left < r.right + 8 && r.top < vs.bottom + 8;
    const view = els.stage.dataset.view;
    const fp = formulaPaneEl ? formulaPaneEl.getBoundingClientRect() : null;
    els.stage.classList.toggle('vs-pane-low', !!fp && view === 'split' && beside(fp));
  }
  if (typeof ResizeObserver === 'function' && viewSwitchEl) {
    const ro = new ResizeObserver(() => fitViewSwitch());
    ro.observe(els.stage);
    ro.observe(viewSwitchEl);
  }
  if (viewSwitchEl) viewSwitchEl.addEventListener('transitionend', fitViewSwitch); // kütüphane gizlenince sola kayar

  // Kutu kenarları sürüklenerek boyutlandırılır; sonuna kadar sürüklenen kutu gizlenir (js/resize.js)
  if (M3D.Panels) M3D.Panels.init({ run: (a) => runAction(a) });
  if (M3D.Resize) M3D.Resize.init({ setView, getView: () => els.stage.dataset.view, onLayout: fitViewSwitch });

  async function loadMol(entry) {
    let text = null;
    try {
      text = await Sources.load2D(entry);
    } catch {
      /* 3B izdüşüme düş */
    }
    let mol = text ? M3D.Formula2D.parseMolblock(text) : null;
    if (!mol || !mol.atoms.length) mol = M3D.Formula2D.fromModelAtoms(viewer.model.selectedAtoms({}));
    return mol;
  }

  async function renderFormula() {
    if (!current || (F2.view !== '2d' && F2.view !== 'split') || current.info.isMacro) return;
    const entry = current.entry;
    if (F2.entry !== entry) {
      F2.entry = entry;
      F2.molPromise = loadMol(entry);
      paper.innerHTML = '<p class="formula-msg">2B formül hazırlanıyor…</p>';
      fnote.hidden = true;
    }
    const mol = await F2.molPromise;
    if (!current || current.entry !== entry || (F2.view !== '2d' && F2.view !== 'split')) return;
    drawFormula(mol);
  }

  function captionInfo() {
    const m = current.entry.meta;
    const p = m.props || {};
    const info = current.info;
    return { name: m.label || m.title || '', formula: p.MolecularFormula || (info.hasH ? C.hillFormula(info.elements) : '') };
  }

  const sized = (r, k) => r.svg.replace('<svg ', `<svg style="max-width:${Math.round(r.width * k)}px" `);

  function drawFormula(mol) {
    const { name, formula } = captionInfo();
    const R = (mode) => M3D.Formula2D.render(mol, { mode, colored: F2.colored, title: name });
    if (F2.mode === 'table') {
      const a = R('condensed');
      const sk = R('skeletal');
      F2.out = composeTable(a, sk, name, formula);
      // Ders kitabı tablosu: geniş alanda üç sütun, dar alanda (3B + 2B) alt alta
      paper.innerHTML = `
        <div class="formula-compare">
          <div class="fc-col"><div class="fc-head">Açık formül</div><div class="fc-cell">${sized(a, 1.6)}</div></div>
          <div class="fc-col"><div class="fc-head">Çizgi-bağ gösterimi</div><div class="fc-cell">${sized(sk, 1.6)}</div></div>
          <div class="fc-col"><div class="fc-head">Adlandırılması</div><div class="fc-cell fname">${esc(name)}<span>${formulaHTML(formula)}</span></div></div>
        </div>`;
    } else {
      const r = R(F2.mode);
      F2.out = r;
      paper.innerHTML = `<figure class="formula-figure">${sized(r, 2.2)}<figcaption><b>${esc(name)}</b>${formula ? ` ${formulaHTML(formula)}` : ''}</figcaption></figure>`;
    }
    fnote.hidden = !mol.projected;
    fnote.textContent = 'Bu yapı için 2B koordinat bulunamadı; çizim 3B yapının düzleme izdüşümüdür, bağ açıları bozuk görünebilir.';
  }

  // Karşılaştırma tablosunu dışa aktarmak için tek bir SVG'de birleştir
  function composeTable(a, sk, name, formula) {
    const H = 38;
    const cw = [Math.max(a.width, 200) + 24, Math.max(sk.width, 200) + 24, 220];
    const ch = Math.max(a.height, sk.height, 120) + 24;
    const W = cw[0] + cw[1] + cw[2];
    const font = "font-family=\"'IBM Plex Sans', Arial, sans-serif\"";
    const head = ['Açık formül', 'Çizgi-bağ gösterimi', 'Adlandırılması'];
    let x = 0;
    let cells = '';
    head.forEach((t, i) => {
      cells += `<rect x="${x}" y="0" width="${cw[i]}" height="${H}" fill="#e8f0f8" stroke="#9fb3c8"/><text x="${x + cw[i] / 2}" y="25" text-anchor="middle" font-size="15" font-weight="600" ${font}>${esc(t)}</text>`;
      cells += `<rect x="${x}" y="${H}" width="${cw[i]}" height="${ch}" fill="#fff" stroke="#9fb3c8"/>`;
      x += cw[i];
    });
    const sub = formula ? formula.replace(/(\d+)/g, '<tspan font-size="11" dy="4">$1</tspan><tspan dy="-4"></tspan>') : '';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H + ch}" viewBox="0 0 ${W} ${H + ch}">${cells}` +
      a.svg.replace('<svg ', `<svg x="${((cw[0] - a.width) / 2).toFixed(1)}" y="${(H + (ch - a.height) / 2).toFixed(1)}" `) +
      sk.svg.replace('<svg ', `<svg x="${(cw[0] + (cw[1] - sk.width) / 2).toFixed(1)}" y="${(H + (ch - sk.height) / 2).toFixed(1)}" `) +
      `<text x="${cw[0] + cw[1] + cw[2] / 2}" y="${H + ch / 2}" text-anchor="middle" font-size="17" ${font}>${esc(name)}</text>` +
      (sub ? `<text x="${cw[0] + cw[1] + cw[2] / 2}" y="${H + ch / 2 + 24}" text-anchor="middle" font-size="14" fill="#555" ${font}>${sub}</text>` : '') +
      `</svg>`;
    return { svg, width: W, height: H + ch };
  }

  async function svgToPng(out, scale = 2) {
    const img = new Image();
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = rej;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(out.svg);
    });
    const c = document.createElement('canvas');
    c.width = Math.ceil(out.width * scale);
    c.height = Math.ceil(out.height * scale);
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }

  $$('.view-switch [data-view], .rb-views [data-view]').forEach((b) => b.addEventListener('click', async () => {
    await setView(b.dataset.view);
    if (b.dataset.view === 'calc' && M3D.calcCtl) M3D.calcCtl.refreshMolecule(false); // sahnedeki molekül değiştiyse alınır
  }));
  /* Çalışma alanı düğmesinin oku: Rapor, Protokol, Dosya aç */
  const docsMenu = $('#docs-menu');
  const docsBtn = $('#open-docs');
  function showDocsMenu(on, focus) {
    docsMenu.hidden = !on;
    docsBtn.setAttribute('aria-expanded', String(on));
    if (on && focus) docsMenu.querySelector('[role="menuitem"]').focus();
  }
  docsBtn.addEventListener('click', (e) => showDocsMenu(docsMenu.hidden, e.detail === 0));
  docsMenu.addEventListener('click', (e) => { if (e.target.closest('[role="menuitem"]')) showDocsMenu(false); });
  docsMenu.addEventListener('keydown', (e) => {
    const list = $$('[role="menuitem"]', docsMenu);
    const i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); list[(i + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length].focus(); }
    else if ((e.key === 'Enter' || e.key === ' ') && i >= 0 && list[i].tagName === 'LABEL') { e.preventDefault(); list[i].click(); }
  });
  document.addEventListener('pointerdown', (e) => { if (!docsMenu.hidden && !e.target.closest('#docs-split')) showDocsMenu(false); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !docsMenu.hidden) { showDocsMenu(false); docsBtn.focus(); } });
  // Çalışma alanı penceresinin başlığındaki aynı üç düğme
  $$('[data-wsgo]').forEach((b) => b.addEventListener('click', () => {
    $('#workspace-dialog').close();
    if (b.dataset.wsgo === 'report') openReports(); else if (b.dataset.wsgo === 'open') openFileDialog(); else setView('protocol');
  }));
  // Üst çubuktaki Rapor ve Protokol: ekranı açar; açıkken yeniden basılınca önceki çalışma görünümüne döner
  $$('.top-view[data-view]').forEach((b) => b.addEventListener('click', () => {
    const v = b.dataset.view;
    if (els.stage.dataset.view === v) { setView(lastWorkView); return; }
    if (v === 'report') { openReports(); return; }
    setView(v);
  }));
  $('#formula-modes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-fmode]');
    if (!b) return;
    F2.mode = b.dataset.fmode;
    $$('[data-fmode]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    renderFormula();
  });
  $('#formula-color').addEventListener('change', (e) => {
    F2.colored = e.target.checked;
    renderFormula();
  });
  $('#formula-png').addEventListener('click', async () => {
    if (!F2.out) return;
    try {
      saveOutput({ name: `${safeName()}-2B.png`, dataUrl: await svgToPng(F2.out), filterName: 'PNG görüntüsü', ext: 'png' });
    } catch {
      toast('PNG oluşturulamadı.', 'error');
    }
  });
  $('#formula-svg').addEventListener('click', () => {
    if (!F2.out) return;
    saveOutput({ name: `${safeName()}-2B.svg`, text: F2.out.svg, filterName: 'SVG vektör çizimi', ext: 'svg' });
  });

  /* ---------- Ölçüm ---------- */
  const MEASURE_NAMES = { distance: 'Mesafe', angle: 'Açı', dihedral: 'Torsiyon açısı' };
  function renderMeasure(st) {
    $$('[data-measure]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.measure === st.mode)));
    if (st.mode) {
      els.hint.hidden = false;
      els.hint.innerHTML = `<b>${MEASURE_NAMES[st.mode]}</b>: ${st.need} atom seçin <span class="mono">(${st.picked}/${st.need})</span> · Çıkmak için Esc`;
      els.stage.classList.add('measuring');
    } else {
      els.hint.hidden = true;
      els.stage.classList.remove('measuring');
    }
    els.measureList.innerHTML = st.items.length
      ? st.items
          .map((m) => `
            <li>
              <span class="m-type">${MEASURE_NAMES[m.type]}</span>
              <span class="m-value mono">${esc(m.text)}</span>
              <span class="m-atoms muted">${m.atoms.map(esc).join(' – ')}</span>
              ${m.type === 'dihedral' && m.idx && !(current && current.info.isMacro) ? `<button type="button" class="link-btn" data-newman="${m.id}" title="Newman izdüşümü">Newman</button>` : ''}
              <button type="button" class="icon-btn small" data-remove="${m.id}" aria-label="Ölçümü sil">✕</button>
            </li>`)
          .join('')
      : '<li class="empty muted">Henüz ölçüm yok. Bir araç seçip atomlara tıklayın.</li>';
    $('#measure-clear').hidden = !st.items.length;
  }
  $('#measure-tools').addEventListener('click', (e) => {
    const b = e.target.closest('[data-measure]');
    if (!b) return;
    const mode = b.dataset.measure;
    viewer.setMeasureMode(viewer.measure.mode === mode ? null : mode);
  });
  els.measureList.addEventListener('click', (e) => {
    const nw = e.target.closest('[data-newman]');
    if (nw) {
      const m = viewer.measure.items.find((x) => x.id === Number(nw.dataset.newman));
      if (m) M3D.BuilderUI.newman(m.idx);
      return;
    }
    const b = e.target.closest('[data-remove]');
    if (b) viewer.removeMeasurement(Number(b.dataset.remove));
  });
  $('#measure-clear').addEventListener('click', () => viewer.clearMeasurements());

  /* ---------- Araç çubuğu ---------- */
  $('#btn-reset').addEventListener('click', () => viewer.reset());
  $('#btn-spin').addEventListener('click', () => update({ spin: !viewer.state.spin }));
  $('#btn-full').addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await els.stage.requestFullscreen();
    } catch {
      toast('Tam ekran bu ortamda kullanılamıyor.', 'error');
    }
  });
  $('#btn-shot').addEventListener('click', () => {
    if (!current) return;
    const uri = viewer.screenshot();
    $('#shot-img').src = uri;
    const a = $('#shot-download');
    a.href = uri;
    a.download = `${safeName()}.png`;
    els.shotDialog.showModal();
  });
  $('#shot-download').addEventListener('click', (e) => {
    if (!desktop) return;
    e.preventDefault();
    saveOutput({ name: `${safeName()}.png`, dataUrl: $('#shot-img').src, filterName: 'PNG görüntüsü', ext: 'png' });
    els.shotDialog.close();
  });
  $('#shot-close').addEventListener('click', () => els.shotDialog.close());
  $('#btn-export').addEventListener('click', () => openExportDialog());
  $('#help-close').addEventListener('click', () => $('#help-dialog').close());

  /* ---------- Arama ve öneriler ---------- */
  let suggCtrl = null;
  let suggTimer = 0;
  let searchEpoch = 0;
  let suggItems = [];
  let suggIndex = -1;

  function hideSuggestions() {
    els.sugg.hidden = true;
    els.input.setAttribute('aria-expanded', 'false');
    suggItems = [];
    suggIndex = -1;
  }

  function renderSuggestions(local, remote) {
    suggItems = [
      ...local.map((l) => ({ value: l.label || l.query, label: l.label || l.query, hint: l.query.replace(/^(pdb|ligand|cid):(.+)$/i, (m, k, v) => (k.toLowerCase() === 'cid' ? (hasPubCid(Number(v)) ? `No ${v}` : 'Biyoaktif bileşik') : `${({ pdb: 'Protein ', ligand: 'Ligand ' })[k.toLowerCase()]}${v}`)), tr: true })),
      ...remote.map((r) => ({ value: r, label: r, hint: 'Çevrimiçi', tr: false })),
    ];
    suggIndex = -1;
    if (!suggItems.length) return hideSuggestions();
    els.sugg.innerHTML = suggItems
      .map((s, i) => `<li role="option" id="sugg-${i}" data-i="${i}"><span>${esc(s.label)}</span><span class="hint ${s.tr ? 'tr' : ''}">${esc(s.hint)}</span></li>`)
      .join('');
    els.sugg.hidden = false;
    els.input.setAttribute('aria-expanded', 'true');
  }

  els.input.addEventListener('input', () => {
    clearTimeout(suggTimer);
    const t = els.input.value.trim();
    if (t.length < 2 || els.mode.value === 'smiles' || els.mode.value === 'pdb' || els.mode.value === 'cid') return hideSuggestions();
    const epoch = searchEpoch;
    suggTimer = setTimeout(async () => {
      if (suggCtrl) suggCtrl.abort();
      suggCtrl = new AbortController();
      try {
        const { local, remote } = await Sources.autocomplete(t, { signal: suggCtrl.signal });
        const stillTyping = epoch === searchEpoch && els.input.value.trim() === t && document.activeElement === els.input;
        if (stillTyping) renderSuggestions(local, remote);
      } catch (e) {
        if (!Sources.isAbort(e)) hideSuggestions();
      }
    }, 200);
  });

  els.input.addEventListener('keydown', (e) => {
    if (els.sugg.hidden || !suggItems.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      suggIndex = (suggIndex + (e.key === 'ArrowDown' ? 1 : -1) + suggItems.length) % suggItems.length;
      $$('li', els.sugg).forEach((li, i) => li.setAttribute('aria-selected', String(i === suggIndex)));
      els.input.setAttribute('aria-activedescendant', `sugg-${suggIndex}`);
    } else if (e.key === 'Enter' && suggIndex >= 0) {
      e.preventDefault();
      const s = suggItems[suggIndex];
      els.input.value = s.value;
      loadQuery(s.value);
    } else if (e.key === 'Escape') {
      hideSuggestions();
    }
  });

  els.sugg.addEventListener('mousedown', (e) => {
    const li = e.target.closest('li[data-i]');
    if (!li) return;
    e.preventDefault();
    const s = suggItems[Number(li.dataset.i)];
    els.input.value = s.value;
    loadQuery(s.value);
  });
  els.input.addEventListener('blur', () => setTimeout(hideSuggestions, 120));

  els.form.addEventListener('submit', (e) => {
    e.preventDefault();
    loadQuery(els.input.value);
  });
  $('#search-add').addEventListener('click', () => addQuery(els.input.value));
  els.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      addQuery(els.input.value);
    }
  });

  els.mode.addEventListener('change', () => {
    const ph = {
      auto: 'Molekül adı, SMILES veya protein kodu (ör. kafein, CCO, 4HHB)',
      name: 'Türkçe ya da İngilizce ad (ör. glikoz, serotonin)',
      smiles: 'SMILES gösterimi (ör. CC(=O)Oc1ccccc1C(=O)O)',
      pdb: 'Protein kodu (ör. 1HSG)',
      cid: 'Bileşik numarası (ör. 2244)',
    };
    els.input.placeholder = ph[els.mode.value];
    els.input.focus();
  });

  /* ---------- Dosya ---------- */
  $('#open-file-btn').addEventListener('click', (e) => {
    if (!desktop) return;
    e.preventDefault();
    openFileDialog();
  });
  els.file.addEventListener('change', () => {
    loadFile(els.file.files[0]);
    els.file.value = '';
  });
  let dragDepth = 0;
  els.stage.addEventListener('dragenter', (e) => {
    if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
    e.preventDefault();
    dragDepth++;
    els.drop.hidden = false;
  });
  els.stage.addEventListener('dragover', (e) => e.preventDefault());
  els.stage.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) els.drop.hidden = true;
  });
  els.stage.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    els.drop.hidden = true;
    loadFile(e.dataTransfer.files[0]);
  });

  /* ---------- Kütüphane ----------
   * ~10.000 öğe + genişletilmiş kütüphane (~1 milyon): kategoriler açılınca yalnızca grup başlıkları,
   * grup açılınca öğeler çizilir.
   * Süzgeç ağacı gizler ve düz bir sonuç listesi gösterir. Öğeler kalıcı kimlikle (cid:/pdb:) yüklenir. */
  const LIB_INDEX = [];
  M3D.LIBRARY.forEach((cat, ci) =>
    cat.groups.forEach((g, gi) =>
      g.items.forEach(([tr, q, hint]) => LIB_INDEX.push({ tr, q, hint, ci, gi, norm: Sources.normalizeKey(`${tr} ${hint || ''}`) })),
    ),
  );
  // İngilizce arayüzde kütüphane adları data/pack/names-en.json'dan (PubChem / RCSB başlıkları)
  const EN = !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (s) => (M3D.I18N ? M3D.I18N.t(s) : s);
  const libName = (tr, q) => (EN && M3D.NAMES_EN && M3D.NAMES_EN[q]) || tr;
  async function loadNamesEN() {
    if (!EN || M3D.NAMES_EN) return;
    try {
      const r = await fetch('data/pack/names-en.json');
      M3D.NAMES_EN = r.ok ? await r.json() : {};
    } catch {
      M3D.NAMES_EN = {};
    }
    for (const it of LIB_INDEX) {
      const en = M3D.NAMES_EN[it.q];
      if (en) it.norm += ` ${Sources.normalizeKey(en)}`;
    }
  }
  const itemHTML = (tr, q, hint, display) => {
    const name = display || libName(tr, q);
    return `
    <li><button type="button" class="lib-item" data-q="${esc(name)}" data-key="${esc(q)}">
      <span class="lib-name">${esc(name)}</span>${hint ? `<span class="lib-hint">${esc(hint)}</span>` : ''}
    </button></li>`;
  };
  // Genişletilmiş kütüphane kaydı (js/xl.js)
  const xlItemHTML = (x, hint) => itemHTML(x.name, `cid:${x.cid}`, hint, x.display);

  // Bir alt bölüm: çekirdek öğeler (items) + genişletilmiş kütüphaneden satır aralığı (xr)
  const groupSize = (g) => g.items.length + (g.xr ? g.xr[1] - g.xr[0] : 0);
  // Çekirdek öğeler hemen, genişletilmiş kütüphanenin satırları diskten okununca (≈50 ms) eklenir
  async function fillGroup(ul, g) {
    const from = ul.querySelectorAll('.lib-item').length;
    if (from >= groupSize(g) || ul.dataset.loading) return;
    ul.dataset.loading = '1';
    if (from < g.items.length) ul.insertAdjacentHTML('beforeend', g.items.slice(from).map(([tr, q, hint]) => itemHTML(tr, q, EN ? '' : hint)).join(''));
    if (g.xr && M3D.XL) {
      const wait = document.createElement('li');
      wait.className = 'lib-wait muted';
      wait.textContent = 'Yükleniyor…';
      ul.append(wait);
      const list = await M3D.XL.rows(g.xr[0] + Math.max(0, from - g.items.length), g.xr[1]).catch(() => null);
      wait.remove();
      if (list) ul.insertAdjacentHTML('beforeend', list.map((x) => xlItemHTML(x, '')).join(''));
      else ul.insertAdjacentHTML('beforeend', '<li class="lib-wait muted">Okunamadı.</li>');
    }
    delete ul.dataset.loading;
    markActiveLibraryItem();
  }

  const catTitle = (c) => (EN && c.titleEn) || c.title;
  const catCount = (cat) => cat.groups.reduce((n, g) => n + groupSize(g), 0);
  const catHTML = (cat, ci) => `
        <details class="lib-cat" data-ci="${ci}">
          <summary>${esc(catTitle(cat))} <span class="muted">${num(catCount(cat), 0)}</span></summary>
          <div class="lib-body"></div>
        </details>`;
  const groupHTML = (g, ci, gi) => `
        <details class="lib-group" data-ci="${ci}" data-gi="${gi}">
          <summary class="lib-group-title">${esc((EN && g.titleEn) || g.title)} <span class="muted">${num(groupSize(g), 0)}</span></summary>
          <ul></ul>
        </details>`;
  // Kategori gövdesi: alt bölümler; çok parçalı genişletilmiş sınıflar (ör. 400 grup) tek başlık altında
  function groupsHTML(cat, ci, from = 0) {
    let html = '';
    for (let gi = from; gi < cat.groups.length; gi++) {
      const g = cat.groups[gi];
      if (!g.sec) {
        html += groupHTML(g, ci, gi);
        continue;
      }
      let end = gi;
      let n = 0;
      while (end < cat.groups.length && cat.groups[end].sec === g.sec) n += groupSize(cat.groups[end++]);
      html += `
        <details class="lib-section" data-ci="${ci}" data-g0="${gi}" data-g1="${end}">
          <summary class="lib-group-title">${esc((EN && g.secEn) || g.sec)} <span class="muted">${num(n, 0)}</span></summary>
          <div class="lib-section-body"></div>
        </details>`;
      gi = end - 1;
    }
    return html;
  }
  // Süzgeç ve yapı araması sonuçlarındaki kısa açıklama: kategori adı
  const libHint = (it) => (EN ? T(M3D.LIBRARY[it.ci].title) : it.hint || M3D.LIBRARY[it.ci].title);

  function libCount() {
    return LIB_INDEX.length + (M3D.XL ? M3D.XL.total : 0);
  }
  function renderLibrary() {
    $('#library-count').textContent = `${num(libCount(), 0)} yapı`;
    els.library.innerHTML = M3D.LIBRARY.map(catHTML).join('') + '<div id="lib-results" class="lib-results" hidden></div>';
  }

  /* ---------- Genişletilmiş kütüphane (27 milyon molekül) ----------
   * Veri belleğe alınmaz; adlar ve arama diskten, ayrı iş parçacığında okunur (js/xl.js, electron/xl-db.js).
   * Her grup ilgili kategoriye (İlaçlar, Doğal Ürünler, Biyokimya…) alt bölüm olarak eklenir; aynı adlı
   * alt bölüm varsa onunla birleşir. Moleküller çevrimiçi açılır; internet yoksa SMILES'tan yerelde 3B
   * üretilir. */
  const XL_AT = { starts: null, refs: [] }; // satır → [ci, gi] (ikili arama)
  async function loadXL() {
    let X = null;
    const counter = $('#library-count');
    try {
      if (desktop && desktop.xl) X = await M3D.XLData.load({ call: desktop.xl, english: EN });
    } catch (e) {
      console.warn('Genişletilmiş kütüphane açılamadı:', e);
    }
    if (!X) {
      counter.textContent = `${num(libCount(), 0)} yapı`;
      return;
    }
    const starts = [];
    for (const g of X.groups) {
      let ci = M3D.LIBRARY.findIndex((c) => c.title === g.cat);
      if (ci < 0) {
        // Bilinmeyen kategori adı: yeni kategori, makromoleküllerden önce
        ci = M3D.LIBRARY.findIndex((c) => /^Makromolek/.test(c.title));
        if (ci < 0) ci = M3D.LIBRARY.length;
        M3D.LIBRARY.splice(ci, 0, { title: g.cat || 'Diğer', groups: [] });
        for (const it of LIB_INDEX) if (it.ci >= ci) it.ci++;
        for (const r of XL_AT.refs) if (r[0] >= ci) r[0]++;
        renderLibrary();
      }
      const cat = M3D.LIBRARY[ci];
      let gi = g.sec ? -1 : cat.groups.findIndex((x) => x.title === g.title && !x.xr);
      if (gi >= 0) cat.groups[gi].xr = [g.start, g.end];
      else gi = cat.groups.push({ title: g.title, titleEn: g.titleEn, sec: g.sec, secEn: g.secEn, items: [], xr: [g.start, g.end] }) - 1;
      starts.push(g.start);
      XL_AT.refs.push([ci, gi]);
    }
    XL_AT.starts = Int32Array.from(starts);
    M3D.XL = X;
    // Sayaçlar; önceden açılmış kategori ve alt bölümler yerinde güncellenir
    for (const d of $$('.lib-cat', els.library)) {
      const ci = Number(d.dataset.ci);
      const cat = M3D.LIBRARY[ci];
      d.querySelector(':scope > summary > .muted').textContent = num(catCount(cat), 0);
      const body = d.querySelector('.lib-body');
      if (!body.childElementCount) continue;
      const shown = $$(':scope > .lib-group', body);
      for (const gd of shown) {
        const g = cat.groups[Number(gd.dataset.gi)];
        gd.querySelector(':scope > summary > .muted').textContent = num(groupSize(g), 0);
        const ul = gd.querySelector('ul');
        if (ul.childElementCount) fillGroup(ul, g);
      }
      body.insertAdjacentHTML('beforeend', groupsHTML(cat, ci, shown.length));
    }
    $('#library-count').textContent = `${num(libCount(), 0)} yapı`;
    els.library.dataset.xl = 'ready';
    $('#ss-xl-row').hidden = !Engine;
    $('#ss-xl-count').textContent = num(X.total, 0);
  }

  // Kütüphane kaydı → { tr, q, ci, gi, name } (süzgeç ve yapı araması sonuçları için)
  function xlItem(x) {
    const s = XL_AT.starts;
    let lo = 0;
    let hi = s.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (s[mid] <= x.row) lo = mid;
      else hi = mid - 1;
    }
    const [ci, gi] = XL_AT.refs[lo];
    return { tr: x.name, q: `cid:${x.cid}`, hint: '', ci, gi, name: x.display };
  }
  // Kütüphane anahtarı (cid:/pdb:/ad) → öğe ya da null; çekirdek önce, sonra genişletilmiş kütüphane
  async function libItem(key) {
    const it = libItemNow(key);
    if (it) return it;
    const m = M3D.XL && /^cid:(\d+)$/i.exec(key || '');
    const x = m ? await M3D.XL.get(Number(m[1])).catch(() => null) : null;
    return x ? xlItem(x) : null;
  }
  // Beklemeden: çekirdek kütüphane ve genişletilmiş kütüphanenin önbelleğe alınmış (görülmüş) kayıtları
  function libItemNow(key) {
    const it = key && LIB_BY_KEY.get(key);
    if (it) return { ...it, name: libName(it.tr, it.q) };
    const m = M3D.XL && /^cid:(\d+)$/i.exec(key || '');
    const x = m && M3D.XL.peek(Number(m[1]));
    return x ? xlItem(x) : null;
  }

  // Kategori açılınca grup başlıkları, bölüm açılınca grupları, grup açılınca öğeler
  els.library.addEventListener('toggle', (e) => {
    const d = e.target;
    if (!d.open) return;
    if (d.classList.contains('lib-cat')) {
      const body = d.querySelector('.lib-body');
      if (body.childElementCount) return;
      const ci = Number(d.dataset.ci);
      body.innerHTML = groupsHTML(M3D.LIBRARY[ci], ci);
    } else if (d.classList.contains('lib-section')) {
      const body = d.querySelector('.lib-section-body');
      if (body.childElementCount) return;
      const ci = Number(d.dataset.ci);
      const cat = M3D.LIBRARY[ci];
      let html = '';
      for (let gi = Number(d.dataset.g0); gi < Number(d.dataset.g1); gi++) html += groupHTML(cat.groups[gi], ci, gi);
      body.innerHTML = html;
    } else if (d.classList.contains('lib-group')) {
      const ul = d.querySelector('ul');
      if (ul.childElementCount) return;
      fillGroup(ul, M3D.LIBRARY[Number(d.dataset.ci)].groups[Number(d.dataset.gi)]);
    }
  }, true);

  els.library.addEventListener('click', (e) => {
    const b = e.target.closest('.lib-item');
    if (!b) return;
    els.mode.value = 'auto';
    if (e.shiftKey || e.ctrlKey || e.metaKey) return addQuery(b.dataset.key, 'auto', b.dataset.q);
    loadQuery(b.dataset.key, 'auto', b.dataset.q);
    document.body.classList.remove('lib-open');
  });

  let libFilterTimer = 0;
  let libFilterSeq = 0;
  function runLibFilter() {
    const my = ++libFilterSeq;
    const n = Sources.normalizeKey(els.libFilter.value);
    const box = $('#lib-results');
    const tree = $$('.lib-cat', els.library);
    if (n.length < 2) {
      box.hidden = true;
      tree.forEach((c) => (c.hidden = false));
      return;
    }
    // Önce başı eşleşenler, sonra içinde geçenler (çekirdek kütüphane önce)
    const LIMIT = 300;
    const starts = [];
    const contains = [];
    for (const it of LIB_INDEX) {
      const i = it.norm.indexOf(n);
      if (i === 0) starts.push(it);
      else if (i > 0) contains.push(it);
    }
    const core = (list) => list.slice(0, LIMIT).map((it) => itemHTML(it.tr, it.q, libHint(it)));
    const far = (list) => list.map((x) => xlItemHTML(x, libHint(xlItem(x))));
    // r: genişletilmiş kütüphanenin sonucu (null: henüz aranıyor)
    const show = (r, searching) => {
      const total = starts.length + contains.length + (r ? r.nStarts + r.nContains : 0);
      const shown = core(starts).concat(r ? far(r.starts) : [], core(contains), r ? far(r.contains) : []).slice(0, LIMIT);
      tree.forEach((c) => (c.hidden = true));
      box.hidden = false;
      box.dataset.state = searching ? 'searching' : 'done';
      const wait = searching ? ' · aranıyor…' : '';
      box.innerHTML = total
        ? `<div class="lib-results-count">${num(total, 0)}${r && r.capped ? '+' : ''} sonuç${total > shown.length ? ` · ilk ${shown.length} gösteriliyor` : ''}${wait}</div>
           <ul>${shown.join('')}</ul>`
        : `<div class="lib-results-count">${searching ? 'Aranıyor…' : 'Sonuç yok. Üstteki arama kutusuyla çevrimiçi veritabanında arayabilirsiniz.'}</div>`;
      markActiveLibraryItem();
    };
    show(null, !!M3D.XL);
    if (M3D.XL) {
      M3D.XL.latest(n, LIMIT)
        .then((r) => { if (r && my === libFilterSeq) show(r, false); })
        .catch(() => { if (my === libFilterSeq) show(null, false); });
    }
  }
  els.libFilter.addEventListener('input', () => {
    clearTimeout(libFilterTimer);
    libFilterTimer = setTimeout(runLibFilter, 120);
  });

  function markActiveLibraryItem() {
    const key = current && current.key;
    $$('.lib-item', $('#library-panel')).forEach((b) => b.classList.toggle('active', !!key && b.dataset.key === key));
  }

  /* ---------- Yapı araması: alt yapı (SMILES/SMARTS) ve benzerlik (Morgan + Tanimoto) ----------
   * Kimya iş parçacığı kütüphanedeki küçük molekülleri (data/pack/smiles.json) ilk kullanımda dizinler. */
  const LIB_BY_KEY = new Map();
  for (const it of LIB_INDEX) if (!LIB_BY_KEY.has(it.q)) LIB_BY_KEY.set(it.q, it);

  const SS_EXAMPLES = [
    ['Benzen halkası', 'c1ccccc1'],
    ['Karboksilik asit', 'C(=O)[OX2H1,OX1-]'],
    ['Ester', '[#6][CX3](=O)[OX2][#6]'],
    ['Amit', '[NX3][CX3]=O'],
    ['Primer amin', '[NX3;H2;!$(NC=O)][#6]'],
    ['Fenol', 'c[OX2H]'],
    ['Aldehit', '[CX3H1](=O)[#6]'],
    ['Keton', '[#6][CX3](=O)[#6]'],
    ['İndol', 'c1ccc2[nH]ccc2c1'],
    ['Pürin', 'c1ncc2nc[nH]c2n1'],
    ['β-Laktam', 'O=C1CCN1'],
    ['Steroid iskeleti', '[#6]1~[#6]~[#6]~[#6]2~[#6](~[#6]~1)~[#6]~[#6]~[#6]1~[#6]~2~[#6]~[#6]~[#6]2~[#6]~[#6]~[#6]~[#6]~1~2'],
    ['Fosfat', 'P(=O)(O)O'],
    ['Sülfonamit', 'S(=O)(=O)N'],
  ];
  const SS_HELP = {
    sub: 'Sorgudaki parçayı içeren kütüphane molekülleri listelenir. Açtığınız molekülde eşleşen atomlar 3B\'de mor kabukla vurgulanır.',
    sim: 'Morgan parmak izi (yarıçap 2) ile Tanimoto benzerliği: en benzer 50 molekül (%30 ve üstü).',
  };

  let pendingHL = null; // { key, query }: açılınca vurgulanacak arama eşleşmesi
  async function applyPendingHighlight() {
    $('#ss-clear-hl').hidden = true;
    const hl = pendingHL;
    pendingHL = null;
    if (!hl || !Engine || !current || current.key !== hl.key || current.entry.format !== 'sdf') return;
    const entry = current.entry;
    try {
      const r = await Engine.matchAtoms(entry.data, hl.query);
      if (!current || current.entry !== entry) return;
      if (viewer.setHighlight(r.atoms)) $('#ss-clear-hl').hidden = false;
    } catch {
      /* eşleşme bulunamazsa vurgusuz gösterilir */
    }
  }

  const StructSearch = (() => {
    const input = $('#ss-query');
    const status = $('#ss-status');
    const results = $('#ss-results');
    let mode = 'sub';
    let last = null; // son başarılı arama { mode, query }
    let epoch = 0;
    let warmed = false;
    let scanId = 0; // süren genişletilmiş kütüphane taraması

    function setTab(tab) {
      $$('#library-panel [data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
      $('#pane-library').hidden = tab !== 'library';
      $('#pane-search').hidden = tab !== 'search';
      $('#tree-box').hidden = tab !== 'doc';
      $('#library-panel').classList.toggle('is-doc', tab === 'doc');
      if (M3D.Panels) M3D.Panels.remember({ left: tab });
      if (tab === 'doc' && M3D.SceneTree) M3D.SceneTree.refresh();
      if (tab === 'search') warm();
    }

    function setMode(m) {
      mode = m;
      $$('[data-ssmode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ssmode === m)));
      $('#ss-help').textContent = SS_HELP[m];
      input.placeholder = m === 'sub' ? 'SMILES ya da SMARTS (ör. c1ccccc1)' : 'SMILES (ör. CC(=O)Oc1ccccc1C(=O)O)';
    }

    function warm() {
      if (warmed) return;
      if (!Engine) {
        status.textContent = 'Yapı araması bu ortamda kullanılamıyor (kimya motoru yüklenemedi).';
        return;
      }
      warmed = true;
      const my = epoch;
      if (!last) status.textContent = 'Arama dizini hazırlanıyor (ilk kullanımda bir kez, birkaç saniye)…';
      Engine.warm(true)
        .then((r) => {
          if (my === epoch && !last) status.textContent = `${num(r.size + (M3D.XL ? M3D.XL.total : 0), 0)} molekül aranmaya hazır.`;
        })
        .catch((e) => {
          warmed = false;
          if (my === epoch) status.textContent = `Kimya motoru başlatılamadı: ${e.message}`;
        });
    }

    function reveal() {
      if (window.matchMedia('(max-width: 1180px)').matches) document.body.classList.add('lib-open');
      else if (document.body.classList.contains('lib-collapsed')) {
        document.body.classList.remove('lib-collapsed');
        requestAnimationFrame(() => viewer.v.resize());
      }
    }

    const xlWanted = () => !!($('#ss-xl') && $('#ss-xl').checked && M3D.XL);
    async function stopScan() {
      const id = scanId;
      scanId = 0;
      $('#ss-cancel').hidden = true;
      if (id) await M3D.XL.scanStop(id).catch(() => null);
    }

    async function run(m, query, { label = '', exclude = null } = {}) {
      query = String(query || '').trim();
      setTab('search');
      setMode(m);
      reveal();
      if (!query) {
        status.textContent = 'Bir SMILES ya da SMARTS sorgusu yazın.';
        input.focus();
        return;
      }
      input.value = Sources.ChemText.isMolblock(query) ? '' : query;
      if (!Engine) return;
      const my = ++epoch;
      await stopScan();
      results.innerHTML = '';
      status.textContent = m === 'sub' ? 'Aranıyor…' : 'Benzerlik hesaplanıyor…';
      try {
        let r = m === 'sub' ? await Engine.substructure(query, 300) : await Engine.similar(query, { top: 51, min: 0.3 });
        if (m === 'sim') {
          // Bilgi kartından açıldıysa molekülün kendisi listelenmez
          const self = exclude ? r.hits.filter((h) => h.key === exclude).length : 0;
          r = { total: r.total - self, hits: r.hits.filter((h) => h.key !== exclude).slice(0, 50) };
        }
        if (my !== epoch) return;
        last = { mode: m, query };
        await render(r, m, label);
        if (xlWanted()) await runXL(my, m, query, label, r, exclude);
      } catch (e) {
        if (my === epoch) status.textContent = e.message;
      }
    }

    /* Genişletilmiş kütüphane: ana süreçteki tarayıcı adayları verir, kimya motoru kesin denetler.
     * Sonuçlar geldikçe listeye eklenir; hazırlık ya da bellekte dizin yoktur. */
    async function runXL(my, m, query, label, core, exclude) {
      const MAX = 300;
      let hits = core.hits.slice();
      const simHits = new Map(); // satır → kayıt; benzerlikte ara sonuçlar yinelenmesin
      let scanned = 0;
      let total = core.total;
      const kind = Sources.ChemText.isMolblock(query) || !/[~;&,!$]|\[[^\]]*#/.test(query) ? 'smiles' : 'smarts';
      // Kütüphane kanonik yazımda (aromatik halkalar küçük harf): sorgu da aynı biçime getirilir,
      // yoksa Kekulé yazımı ya da yapı dosyası tarayıcıda eşleşmez
      const text = kind === 'smiles' ? (await Engine.canonical(query).catch(() => null)) || query : query;
      if (my !== epoch) return;
      const id = await M3D.XL.scanStart(m === 'sub' ? { op: 'sub', query: { kind, text } } : { op: 'sim', smiles: text, top: 50, min: 0.3 });
      if (my !== epoch) return M3D.XL.scanStop(id).catch(() => null);
      scanId = id;
      $('#ss-cancel').hidden = false;
      try {
        for (;;) {
          const r = await M3D.XL.scanNext(id, m === 'sub' ? 600 : 1);
          if (my !== epoch || !scanId) return;
          if (m === 'sub' && r.items.length) {
            const list = r.items.map((x) => x[1]);
            const ok = await Engine.verifySub(query, list);
            if (my !== epoch || !scanId) return;
            for (const i of ok) if (hits.length < MAX) hits.push({ key: `cid:${await rowCid(r.items[i][0])}`, row: r.items[i][0] });
            total += ok.length;
          } else if (m === 'sim' && r.items.length) {
            // Kaba puanla seçilenler kesin parmak iziyle yeniden puanlanır (daha önce puanlananlar atlanır)
            const fresh = r.items.filter((x) => !simHits.has(x[0]));
            const list = fresh.map((x) => x[1]);
            const sc = list.length ? await Engine.scoreSim(query, list) : [];
            if (my !== epoch || !scanId) return;
            for (let i = 0; i < list.length; i++) {
              const key = `cid:${await rowCid(fresh[i][0])}`;
              simHits.set(fresh[i][0], sc[i] >= 0.3 && key !== exclude ? { key, score: sc[i], row: fresh[i][0] } : null);
            }
            const far = [...simHits.values()].filter(Boolean);
            far.sort((a, b) => b.score - a.score || a.row - b.row);
            total = core.total + far.length;
            hits = core.hits.concat(far).slice(0, 50);
          }
          scanned = Math.round((100 * r.done) / r.total);
          const done = r.end || hits.length >= MAX;
          await render({ total, hits, more: hits.length >= MAX }, m, label, done ? 0 : scanned);
          if (done) break;
        }
      } finally {
        if (scanId === id) await stopScan();
      }
    }
    // Satır → CID (adı zaten gereken yerde önbellekte)
    const rowCid = async (row) => ((await M3D.XL.byRow([row]))[0] || {}).cid;

    async function render(r, m, label, pct) {
      const n = r.hits.length;
      const what = label ? ` · ${label}` : '';
      const plus = r.more ? '+' : '';
      const note = pct ? ` · genişletilmiş kütüphane taranıyor (%${pct})` : '';
      status.textContent = r.total
        ? `${num(r.total, 0)}${plus} sonuç${r.total > n || plus ? ` · ilk ${n} gösteriliyor` : ''}${what}${note}`
        : `${pct ? 'Aranıyor' : 'Kütüphanede eşleşen molekül yok'}${what}.${note}`;
      const items = await Promise.all(
        r.hits.map(async (h) => {
          const it = await libItem(h.key);
          const name = it ? it.name : h.key;
          const pc = Math.round(h.score * 100);
          const hint = m === 'sim' ? (EN ? `${pc}%` : `%${pc}`) : it ? T(M3D.LIBRARY[it.ci].title) : '';
          return `<li><button type="button" class="lib-item" data-key="${esc(h.key)}" data-q="${esc(name)}"${m === 'sim' ? ` title="Tanimoto benzerliği ${num(h.score, 2)}"` : ''}>
            <span class="lib-name">${esc(name)}</span><span class="lib-hint${m === 'sim' ? ' score' : ''}">${esc(hint)}</span></button></li>`;
        }),
      );
      results.innerHTML = `<ul>${items.join('')}</ul>`;
      markActiveLibraryItem();
    }

    $$('#library-panel [data-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
    $$('[data-ssmode]').forEach((b) =>
      b.addEventListener('click', () => {
        setMode(b.dataset.ssmode);
        if (input.value.trim()) run(mode, input.value);
      }),
    );
    $('#ss-form').addEventListener('submit', (e) => {
      e.preventDefault();
      run(mode, input.value);
    });
    $('#ss-examples').innerHTML = SS_EXAMPLES.map(([t, q]) => `<button type="button" class="chip" data-smarts="${esc(q)}" title="${esc(q)}">${esc(t)}</button>`).join('');
    $('#ss-examples').addEventListener('click', (e) => {
      const b = e.target.closest('[data-smarts]');
      if (b) run('sub', b.dataset.smarts, { label: b.textContent });
    });
    $('#ss-use-current').addEventListener('click', () => {
      const q = current && ((current.descriptors && current.descriptors.smiles) || (current.entry.meta.props || {}).SMILES);
      if (!q) {
        toast(current && current.info.isMacro ? 'Yapı araması küçük moleküller içindir.' : 'Açık molekülün SMILES gösterimi yok.', 'error');
        return;
      }
      input.value = q;
      input.focus();
    });
    $('#ss-clear-hl').addEventListener('click', () => {
      viewer.setHighlight(null);
      $('#ss-clear-hl').hidden = true;
    });
    if (M3D.Panels) setTab(M3D.Panels.state().left); // saklanan sol sekme (Belge, Kütüphane ya da Yapı ara)
    $('#ss-cancel').addEventListener('click', () => {
      stopScan();
      status.textContent += ' · durduruldu';
    });
    results.addEventListener('click', (e) => {
      const b = e.target.closest('.lib-item');
      if (!b) return;
      els.mode.value = 'auto';
      if (e.shiftKey || e.ctrlKey || e.metaKey) return addQuery(b.dataset.key, 'auto', b.dataset.q);
      pendingHL = last && last.mode === 'sub' ? { key: b.dataset.key, query: last.query } : null;
      loadQuery(b.dataset.key, 'auto', b.dataset.q);
      document.body.classList.remove('lib-open');
    });
    $('#ss-xl').addEventListener('change', () => { if (last) run(last.mode, last.query); });
    setMode('sub');
    return { run, setTab };
  })();

  /* ---------- Sahne: karşılaştırma için ek yapılar ve çakıştırma ---------- */
  const sceneResults = new Map(); // ek yapı kimliği → çakıştırma sonucu metni

  function entryLabel(entry) {
    const m = entry.meta || {};
    if (m.label) return m.label;
    if (m.pdbId) return `${m.pdbId} · ${sentenceCase(m.title || '')}`.replace(/ · $/, '');
    return m.title || 'Adsız yapı';
  }

  async function addQuery(query, mode, label) {
    const q = String(query || '').trim();
    if (!q) return toast('Eklenecek molekülün adını, SMILES gösterimini ya da protein kodunu yazın.', 'error');
    if (!current) return loadQuery(q, mode, label);
    setBusy(true, 'Sahneye ekleniyor…');
    try {
      const entry = await Sources.resolve(q, mode || els.mode.value, { label });
      if (label) entry.meta.label = label;
      if (Sources.ChemText.isFlat(entry.data) && entry.format === 'sdf') entry.data = (await Sources.ensure3D(entry)).data;
      const ov = viewer.addOverlay(entry);
      ov.label = entryLabel(entry);
      markDirty();
      renderScene();
      if (M3D.History) M3D.History.push(`${T('Ekle')}: ${ov.label}`, 'add');
      $('#scene-card').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      toast(`${ov.label} sahneye eklendi. Üst üste getirmek için “Çakıştır”.`);
    } catch (e) {
      if (!Sources.isAbort(e)) toast(e.message || 'Eklenemedi.', 'error');
    } finally {
      setBusy(false);
    }
  }

  function renderScene() {
    const card = $('#scene-card');
    const ovs = viewer.overlays;
    if (M3D.SceneTree) M3D.SceneTree.refresh();
    card.hidden = !current || !ovs.length;
    if (card.hidden) {
      $('#scene-list').innerHTML = '';
      return;
    }
    $('#scene-count').textContent = `${ovs.length + 1} yapı`;
    const row = (ov) => {
      const res = sceneResults.get(ov.id);
      return `
        <li class="scene-row${ov.visible ? '' : ' off'}" data-ov="${ov.id}">
          <span class="scene-dot" style="background:${esc(ov.color)}"></span>
          <span class="scene-name">${esc(ov.label)}${res ? `<small class="${res.ok ? 'ok' : 'bad'}">${esc(res.text)}</small>` : ''}</span>
          <span class="scene-btns">
            <button type="button" class="link-btn" data-act="vis">${ov.visible ? 'Gizle' : 'Göster'}</button>
            <button type="button" class="link-btn" data-act="promote" title="Bu yapıyı etkin yap: bilgi kartı ve görünüm ayarları ona uygulanır">Etkin yap</button>
            <button type="button" class="link-btn danger" data-act="remove" title="Sahneden kaldır">Kaldır</button>
          </span>
        </li>`;
    };
    $('#scene-list').innerHTML = `
      <li class="scene-row primary"><span class="scene-dot primary"></span><span class="scene-name">${esc(entryLabel(current.entry))}</span><span class="badge good">etkin</span></li>
      ${ovs.map(row).join('')}`;
  }

  /** b'yi a'nın üstüne oturtan dönüşüm. Yapı: { atoms, isMacro, entry }. → { fit, text } */
  async function fitStructures(a, b) {
    const A = M3D.Align;
    const fmt2 = (x) => num(x, 2);
    if (a.isMacro !== b.isMacro) throw new Error('protein ile küçük molekül çakıştırılamaz');
    let fit;
    let text;
    if (b.isMacro) {
      const { pairs, chainPairs } = A.proteinPairs(a.atoms, b.atoms);
      fit = A.refine(pairs.map((p) => p[1]), pairs.map((p) => p[0]));
      text = `RMSD ${fmt2(fit.rmsd)} Å · ${fit.n}/${fit.total} Cα` +
        (fit.n < fit.total ? ` (tümü ${fmt2(fit.rmsdAll)} Å)` : '') +
        ` · ${chainPairs.map((c) => `${c.b}→${c.a} %${Math.round(c.identity * 100)} özdeş`).join(', ')}`;
    } else {
      if (!Engine) throw new Error('kimya motoru kullanılamıyor');
      if (a.entry.format !== 'sdf' || b.entry.format !== 'sdf') throw new Error('küçük moleküller SDF/MOL biçiminde olmalı');
      const m = await Engine.mcsMap(a.entry.data, b.entry.data);
      const Q = m.a.map((i) => a.atoms[i]);
      for (const bl of m.b) {
        const f = A.superpose(bl.map((i) => b.atoms[i]), Q);
        if (!fit || f.rmsd < fit.rmsd) fit = f;
      }
      text = `RMSD ${fmt2(fit.rmsd)} Å · ${m.atoms} ortak ağır atom`;
    }
    return { fit, text };
  }
  async function alignOverlay(ov) {
    const { fit, text } = await fitStructures({ atoms: viewer.atoms, isMacro: current.info.isMacro, entry: current.entry }, ov);
    viewer.transformOverlay(ov.id, fit);
    ov.entry.transform = M3D.Align.compose(fit, ov.entry.transform);
    return { ok: true, text, rmsd: fit.rmsd };
  }

  /* Yapıları yan yana karşılaştırma (js/multi-view.js): sahnedekiler, bitmiş hesapların son yapıları ve açılan dosyalar */
  let sideSeq = 0;
  function multiEnv() {
    const scene = current ? [{ id: 'scene:0', label: entryLabel(current.entry), entry: current.entry, isMacro: current.info.isMacro, atoms: viewer.atoms }, ...viewer.overlays.map((o) => ({ id: `scene:${o.id}`, label: o.label, entry: o.entry, isMacro: o.isMacro }))] : [];
    return {
      mount: document.body,
      items: scene.map((x) => ({ ...x, group: 'Sahne', isMacro: !!x.isMacro })),
      jobs: async () => (M3D.calcCtl ? M3D.calcCtl.structures() : []),
      addFile: desktop ? async () => {
        const f = await desktop.openFile();
        if (!f) return null;
        const entry = Sources.fromText(f.name, f.text);
        return { id: `file:${++sideSeq}`, group: 'Dosyalar', label: entryLabel(entry), entry };
      } : null,
      fit: async (a, b) => (await fitStructures(a, b)).fit,
      save: saveDrawing,
      toast,
    };
  }

  async function alignScene() {
    if (!viewer.overlays.length) return;
    setBusy(true, 'Çakıştırılıyor…');
    try {
      for (const ov of viewer.overlays) {
        try {
          sceneResults.set(ov.id, await alignOverlay(ov));
        } catch (e) {
          sceneResults.set(ov.id, { ok: false, text: `Çakıştırılamadı: ${e.message}` });
        }
      }
      viewer.reset();
    } finally {
      setBusy(false);
      markDirty();
      renderScene();
    }
  }

  // Ek yapıyı etkin yap: o yapı yeniden açılır, eski etkin yapı ve diğerleri sahneye eklenir
  function promoteOverlay(id) {
    const ov = viewer.overlays.find((o) => o.id === id);
    if (!ov) return;
    const keep = [{ entry: current.entry, label: entryLabel(current.entry), visible: true }].concat(
      viewer.overlays.filter((o) => o.id !== id).map((o) => ({ entry: o.entry, label: o.label, visible: o.visible })),
    );
    sceneResults.clear();
    show(ov.entry, null);
    for (const k of keep) {
      const n = viewer.addOverlay(k.entry);
      n.label = k.label;
      if (!k.visible) viewer.setOverlayVisible(n.id, false);
    }
    renderScene();
  }

  $('#scene-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    const li = e.target.closest('[data-ov]');
    if (!b || !li) return;
    const id = Number(li.dataset.ov);
    const ov = viewer.overlays.find((o) => o.id === id);
    if (!ov) return;
    if (b.dataset.act === 'vis') viewer.setOverlayVisible(id, !ov.visible);
    else if (b.dataset.act === 'remove') {
      viewer.removeOverlay(id);
      sceneResults.delete(id);
    } else if (b.dataset.act === 'promote') return promoteOverlay(id);
    markDirty();
    renderScene();
    if (M3D.History) M3D.History.push(`${T(b.dataset.act === 'remove' ? 'Kaldır' : ov.visible ? 'Göster' : 'Gizle')}: ${ov.label}`, b.dataset.act === 'remove' ? 'edit' : 'hide');
  });
  $('#scene-align').addEventListener('click', alignScene);
  $('#scene-side').addEventListener('click', () => M3D.MultiView.open(multiEnv()));
  $('#scene-clear').addEventListener('click', () => {
    for (const ov of [...viewer.overlays]) viewer.removeOverlay(ov.id);
    sceneResults.clear();
    renderScene();
    if (M3D.History) M3D.History.push(T('Ek yapıları kaldır'), 'edit');
  });

  /* ---------- Proje dosyası (.molview) ve notlar ----------
   * Proje: yapıların verisi (internetsiz açılır), sahne ve çakıştırma, kamera, görünüm ayarları,
   * ölçümler, 2B görünüm ve notlar. JSON; sürüm alanı ileride biçim değişirse diye. */
  const PROJECT_FORMAT = 'molview-project';
  const PROJECT_VERSION = 2; // 2: dossier üst verisi (meta) ve görünen ad (name) eklendi
  const STATE_KEYS = ['rep', 'color', 'uniformColor', 'showH', 'showWater', 'ligands', 'pocket', 'surface', 'surfaceOpacity', 'labels', 'bg', 'axes', 'fog', 'clip', 'fx', 'ortho', 'stereo', 'pub'];
  const DEFAULT_META = { substance: '', cas: '', code: '', owner: '', status: 'taslak', tags: [], description: '' };
  const cloneMeta = (m) => ({ ...DEFAULT_META, ...(m && typeof m === 'object' ? m : {}), tags: Array.isArray(m && m.tags) ? m.tags.slice() : [] });
  const nameOfEntry = (e) => { const mm = (e && e.meta) || {}; return mm.label || mm.title || mm.pdbId || ''; };
  const defaultProjectName = () => (current && nameOfEntry(current.entry)) || 'Adsız proje';
  const project = { path: null, name: null, id: null, docNo: null, meta: null, dirty: false };
  let projectCalcs = []; // projeye kaydedilmiş hesap özetleri (Hesap ekranı › "Projeye kaydet")
  let profiles = []; // projeye kaydedilmiş tepkime enerji profilleri (Hesap ekranı › enerji profili)
  const PROJECT_CALCS_MAX = 200;
  let measureCount = 0;
  const notesEl = $('#notes');

  const worthSaving = () => !!(project.path || notesEl.value.trim() || viewer.measure.items.length || viewer.overlays.length || projectCalcs.length || profiles.length ||
    (reportHere() ? M3D.Report && M3D.Report.hasContent() : heldReports && heldReports.length));

  function markDirty() {
    if (applying) return;
    if (docs) docs.touch();
    if (project.dirty) return syncTitle();
    project.dirty = true;
    syncTitle();
  }

  function syncTitle() {
    const named = project.path || project.name || worthSaving();
    document.title = named ? `${project.name || 'Adsız proje'}${project.dirty ? ' •' : ''} — MolView` : 'MolView';
    if (docs && !applying) docs.refresh();
    if (desktop && desktop.setDirty) desktop.setDirty((project.dirty && worthSaving()) || (!!docs && docs.list.some((r) => r.unsaved))).catch(() => {});
    const n = notesEl.value.trim().length;
    $('#notes-count').textContent = n ? `${num(n, 0)} karakter` : '';
    if (M3D.Report && M3D.Report.refreshStatus) M3D.Report.refreshStatus();
  }

  notesEl.addEventListener('input', markDirty);

  const packEntry = (e) => ({ kind: e.kind, format: e.format, data: e.data, data2d: e.data2d || null, meta: e.meta || {}, transform: e.transform || null });

  /** Etkin sekmenin belgesi: canlı sahne, görünüm, notlar, raporlar ve proje bağı. mem yalnız bellekte kalır. */
  function captureDoc(opts = {}) {
    const state = {};
    for (const k of STATE_KEYS) state[k] = viewer.state[k];
    return {
      v: 1,
      entry: current ? packEntry(current.entry) : null,
      key: (current && current.key) || null,
      query: els.input.value.slice(0, 2000),
      overlays: viewer.overlays.map((o) => ({
        entry: packEntry(o.entry),
        label: o.label || null,
        visible: o.visible,
        result: sceneResults.get(o.id) || null,
      })),
      view: {
        state,
        camera: current ? viewer.v.getView() : null,
        ...(viewer.views.length ? { views: viewer.views } : {}),
        formula: { view: F2.view === '2d' || F2.view === 'split' ? F2.view : '3d', mode: F2.mode, colored: F2.colored },
      },
      measurements: viewer.measurementsForSave(),
      notes: notesEl.value,
      reports: takeReports(opts),
      calcs: projectCalcs,
      ...(profiles.length ? { profiles: profiles.map((p) => JSON.parse(JSON.stringify(p))) } : {}),
      project: { ...project, meta: project.meta ? cloneMeta(project.meta) : null },
      ...(current && current.qm ? { qm: current.qm } : {}),
      ekler: M3D.Extras ? M3D.Extras.pack() : null,
      lang: EN ? 'en' : 'tr',
      mem: { entry: current ? current.entry : null, build: M3D.BuilderUI ? M3D.BuilderUI.getState() : null, extras: M3D.Extras ? M3D.Extras.get() : null, past: M3D.History ? M3D.History.getState() : null },
    };
  }
  const docName = (doc) => ((doc.project && doc.project.name) || (doc.entry && nameOfEntry(doc.entry)) || 'Adsız proje').replace(/\.molview$/i, '');

  /** Proje dosyası. Belge verilmezse etkin sekme; kayıt sırasında değişen raporlar için sürüm oluşturulur. */
  function serializeProject(doc = captureDoc({ commit: true })) {
    const p = doc.project || {};
    return {
      format: PROJECT_FORMAT,
      version: PROJECT_VERSION,
      app: 'MolView',
      saved: new Date().toISOString(),
      name: docName(doc),
      ...(p.id ? { id: p.id } : {}),
      ...(p.docNo ? { docNo: p.docNo } : {}),
      meta: cloneMeta(p.meta),
      primary: { entry: doc.entry, key: doc.key || null },
      overlays: doc.overlays,
      view: doc.view,
      measurements: doc.measurements,
      notes: doc.notes,
      ...(doc.reports && doc.reports.length ? { reports: doc.reports } : {}),
      ...(doc.calcs && doc.calcs.length ? { calcs: doc.calcs } : {}),
      ...(doc.qm ? { qm: doc.qm } : {}),
      ...(doc.ekler || {}), // gruplar, notlar3b, renkler, konformasyonlar, yollar, sunumlar (eski sürümler yok sayar)
    };
  }

  const validEntry = (e) => e && typeof e.data === 'string' && typeof e.format === 'string' && e.data.length > 0;
  // Projedeki hesap kayıtları: kimliği olan nesneler, en çok PROJECT_CALCS_MAX tane, kimlik başına bir kayıt
  function validCalcs(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const c of list) {
      if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !/^[\w.-]{1,80}$/.test(c.id) || seen.has(c.id)) continue;
      seen.add(c.id);
      out.push(c);
      if (out.length >= PROJECT_CALCS_MAX) break;
    }
    return out;
  }

  function openProject(text, filePath, name) {
    let p;
    try {
      p = JSON.parse(text);
    } catch {
      toast('Proje dosyası okunamadı (bozuk ya da eksik).', 'error');
      return false;
    }
    if (!p || p.format !== PROJECT_FORMAT || !p.primary || !validEntry(p.primary.entry)) {
      toast('Bu bir MolView proje dosyası değil.', 'error');
      return false;
    }
    if (p.version > PROJECT_VERSION) toast('Proje daha yeni bir MolView sürümüyle kaydedilmiş; bazı ayrıntılar açılmayabilir.');
    const doc = {
      entry: p.primary.entry,
      key: p.primary.key || null,
      overlays: p.overlays,
      view: p.view,
      measurements: p.measurements,
      notes: p.notes,
      reports: Array.isArray(p.reports) ? p.reports : (p.report && typeof p.report === 'object' ? [p.report] : []),
      calcs: p.calcs,
      qm: p.qm && typeof p.qm === 'object' ? p.qm : null,
      ekler: Object.fromEntries(['gruplar', 'notlar3b', 'renkler', 'konformasyonlar', 'yollar', 'sunumlar', 'etkinSunum', 'diyagramlar', 'etkinDiyagram'].filter((k) => p[k] != null).map((k) => [k, p[k]])),
      project: {
        path: filePath || null,
        name: (name || (filePath ? filePath.split(/[\\/]/).pop() : null) || p.name || 'Proje'),
        id: null, // işletim sisteminden açıldı; çalışma alanı bağı yok (gerekirse sonradan bağlanır)
        docNo: typeof p.docNo === 'string' && p.docNo ? p.docNo.slice(0, 60) : null,
        meta: cloneMeta(p.meta),
        dirty: false,
      },
    };
    if (!openFresh(() => applyDoc(doc, docs && docs.active))) return false; // yapı okunamadı (show iletisini gösterdi)
    toast(`Proje açıldı: ${project.name}`);
    return true;
  }

  /** Sekme başka arayüz dilinde saklandıysa kütüphane adı bu dildeki adıyla değişir. */
  function relabel(p) {
    const lang = EN ? 'en' : 'tr';
    const m = p.entry && p.entry.meta;
    if (!p.lang || p.lang === lang || !m || !m.label) return p;
    const low = m.label.toLowerCase();
    const named = LIB_INDEX.find((x) => x.tr === m.label || x.q === low);
    // Sahne hemen kurulur: beklemeli okuma yapılmaz, bilinmeyen ad olduğu gibi kalır
    const it = libItemNow(p.key) || (named ? libItemNow(named.q) : null) || libItemNow(identOf(p.entry));
    if (!it) return p;
    return { ...p, lang, query: p.query === m.label ? it.name : p.query, entry: { ...p.entry, meta: { ...m, label: it.name } } };
  }

  const BLANK_PROJECT = { path: null, name: null, id: null, docNo: null, meta: null, dirty: false };

  /** Belgeyi sahneye kurar; belge boşsa sahneyi temizler. Yapı okunamazsa false döner ve sahne boş kalır. */
  function applyDoc(doc, id = null) {
    applying++;
    let ok = true;
    let fel = false;
    const p = doc ? (doc.mem && doc.mem.entry ? doc : relabel(doc)) : {};
    try {
      Object.assign(project, BLANK_PROJECT);
      sceneResults.clear();
      fel = els.stage.dataset.view === 'fel';
      if (els.stage.dataset.view !== '3d') setView('3d');
      const has = validEntry(p.entry);
      if (has) {
        const entry = p.mem && p.mem.entry ? p.mem.entry : { ...p.entry, meta: { ...(p.entry.meta || {}) } };
        ok = show(entry, null) !== false;
        if (ok) placeScene(p);
      }
      if (!has || !ok) clearScene();
      els.input.value = typeof p.query === 'string' ? p.query : '';
      notesEl.value = ok && typeof p.notes === 'string' ? p.notes : '';
      if (notesEl.value.trim()) $('#notes-card').open = true;
      placeReports(ok && Array.isArray(p.reports) ? p.reports : [], id);
      projectCalcs = ok ? validCalcs(p.calcs) : [];
      profiles = ok && Array.isArray(p.profiles) ? p.profiles.filter((x) => x && Array.isArray(x.paths)).slice(0, 40) : [];
      if (M3D.calcCtl) M3D.calcCtl.setProjectRecords(projectCalcs);
      if (ok && p.project) Object.assign(project, BLANK_PROJECT, p.project, { meta: p.project.meta ? cloneMeta(p.project.meta) : null });
      if (ok && M3D.BuilderUI) M3D.BuilderUI.setState(p.mem && p.mem.build);
      if (M3D.Extras) M3D.Extras.put(!ok || !has ? null : p.mem && p.mem.extras ? p.mem.extras : M3D.Extras.unpack(p.ekler, viewer.atoms.length));
      if (M3D.History) M3D.History.setState(ok && has && p.mem ? p.mem.past : null);
    } finally {
      applying--;
    }
    measureCount = viewer.measure.items.length;
    if (M3D.History && current && !M3D.History.rows.length) M3D.History.push(`${T('Aç')}: ${entryLabel(current.entry)}`, 'open');
    syncTitle();
    if (fel && ok && current) setView('fel'); // sekme değişince serbest enerji ekranında kalınır; yeni molekül çözümlenir
    return ok;
  }

  /** Projedeki kayıtlı görünümler: sekiz sayılık bakış, kısa ad, küçük resim; bozuk kayıt atlanır. */
  function validViews(list) {
    return (Array.isArray(list) ? list : []).filter((x) => x && Array.isArray(x.view) && x.view.length >= 8 && x.view.every(Number.isFinite)).slice(0, 60)
      .map((x, i) => ({
        id: String(x.id || `v${i}`).slice(0, 40), name: String(x.name || '').slice(0, 80), view: x.view.slice(0, 8),
        state: x.state && typeof x.state === 'object' ? Object.fromEntries(STATE_KEYS.filter((k) => k in x.state).map((k) => [k, x.state[k]])) : {},
        thumb: typeof x.thumb === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(x.thumb) && x.thumb.length < 60000 ? x.thumb : '',
      }));
  }

  /** Sahnenin yapıdan sonrası: ek yapılar, görünüm ayarları, ölçümler, kamera. */
  function placeScene(p) {
    current.key = p.key || null;
    markActiveLibraryItem();
    for (const o of p.overlays || []) {
      if (!validEntry(o.entry)) continue;
      try {
        const ov = viewer.addOverlay({ ...o.entry, meta: { ...(o.entry.meta || {}) } });
        ov.label = o.label || entryLabel(o.entry);
        if (o.result) sceneResults.set(ov.id, o.result);
        if (o.visible === false) viewer.setOverlayVisible(ov.id, false);
      } catch (e) {
        toast(`Sahnedeki bir yapı açılamadı: ${e.message}`, 'error');
      }
    }
    const view = p.view || {};
    const patch = {};
    for (const k of STATE_KEYS) if (view.state && k in view.state) patch[k] = view.state[k];
    viewer.set(patch);
    syncControls();
    renderLegend();
    if (p.qm) applyQM(p.qm);
    for (const m of p.measurements || []) viewer.restoreMeasurement(m.type, m.idx);
    const f = view.formula || {};
    if (f.mode && f.mode !== F2.mode) $(`[data-fmode="${f.mode}"]`)?.click();
    if (typeof f.colored === 'boolean' && f.colored !== F2.colored) $('#formula-color').click();
    if (f.view && f.view !== '3d' && !current.info.isMacro) setView(f.view);
    viewer.views = validViews(view.views);
    if (Array.isArray(view.camera)) viewer.v.setView(view.camera);
    viewer.v.render();
    renderScene();
  }

  /** Boş sekme: sahne ve bilgi paneli temizlenir, başlangıç kutusu görünür. */
  function clearScene() {
    current = null;
    viewer.clear();
    els.stage.classList.add('is-empty');
    els.tip.hidden = true;
    F2.entry = null;
    paper.innerHTML = '';
    fnote.hidden = true;
    els.info.innerHTML = EMPTY_INFO;
    els.comp.innerHTML = '';
    renderSafety();
    renderDrug();
    renderSpectra();
    renderPredict();
    renderAnalytics();
    M3D.ProteinPanel.update(null);
    syncControls();
    renderLegend();
    markActiveLibraryItem();
    renderScene();
    if (M3D.BuilderUI) M3D.BuilderUI.update(null);
    if (M3D.SceneTree) M3D.SceneTree.update(null);
    if (M3D.IxDesigner) M3D.IxDesigner.update();
    if (M3D.Workbench) M3D.Workbench.update(null);
    renderStart();
    if (M3D.felCtl) M3D.felCtl.sceneChanged();
  }
  const EMPTY_INFO = `<div class="info-head"><div class="eyebrow">MolView</div><h2>Bir molekül seçin</h2>
        <p class="subtitle">Üstteki kutuya bir ad, SMILES ya da protein kodu yazın; soldaki kütüphaneden seçin ya da bir yapı dosyası açın.</p></div>`;
  function renderStart() {
    const box = $('#start-recent');
    if (!box) return;
    const list = readRecent();
    box.hidden = !list.length;
    box.innerHTML = list.map((r) => `<button type="button" class="chip" data-recent="${esc(r.query)}" title="${esc(r.label)}">${esc(r.label)}</button>`).join('');
  }

  /* ---------- Molekül sekmeleri (js/docs.js) ----------
   * Rapor ekranı tektir. Kendi penceresinde açıkken başka sekmeye geçilirse yazılan rapor yerinde kalır (reportOwner);
   * etkin sekmenin raporları o sırada heldReports'ta bekler. */
  let reportOwner = null;
  let heldReports = null;
  const reportPinned = () => !!(reportWindow && reportWindow.isShown());
  const reportHere = () => !docs || !reportOwner || reportOwner === docs.active;
  function takeReports(opts) {
    if (!M3D.Report || !M3D.Report.getAll) return [];
    return reportHere() ? M3D.Report.getAll(opts) : heldReports || [];
  }
  function placeReports(list, id) {
    if (!M3D.Report) return;
    if (docs && reportOwner && reportPinned() && docs.get(reportOwner)) {
      heldReports = reportOwner === id ? null : list; // geri dönüldüyse ekrandaki rapor zaten bu sekmenindir
      return;
    }
    reportOwner = id;
    heldReports = null;
    M3D.Report.setAll(list);
  }
  /** Rapor ekranını etkin sekmeye bağlar; önceki sekmenin raporu kendi belgesine yazılır. */
  function rebindReport() {
    if (reportHere() || !M3D.Report) return;
    const reports = M3D.Report.getAll();
    const list = heldReports || [];
    docs.edit(reportOwner, (d) => { d.reports = reports; });
    reportOwner = docs.active;
    heldReports = null;
    M3D.Report.setAll(list);
  }

  function identOf(entry) {
    if (!entry || typeof entry.data !== 'string') return null;
    const m = entry.meta || {};
    if (m.builder) return null; // düzenlenmiş yapı başka hiçbir yapıyla aynı sayılmaz
    if (!m.crystal && entry.format !== 'cif') {
      if (hasPubCid(m.cid)) return `cid:${m.cid}`;
      if (m.pdbId && /^(4|5|6|7|8|9|\d)[A-Za-z0-9]{3}$/.test(m.pdbId)) return `pdb:${m.pdbId.toUpperCase()}`;
    }
    let h = 5381;
    for (let i = 0; i < entry.data.length; i += entry.data.length > 2e5 ? 97 : 1) h = ((h * 33) ^ entry.data.charCodeAt(i)) >>> 0;
    return `x:${entry.format}:${entry.data.length}:${h}`;
  }
  const idents = new WeakMap();
  const identOfCurrent = () => {
    if (!current) return null;
    if (!idents.has(current.entry)) idents.set(current.entry, identOf(current.entry));
    return idents.get(current.entry);
  };

  function describeDoc(doc) {
    const entry = doc ? doc.entry : current && current.entry;
    const p = (doc ? doc.project : project) || {};
    const linked = !!(p.id || p.path);
    const m = (entry && entry.meta) || {};
    const worth = doc
      ? !!(p.path || String(doc.notes || '').trim() || (doc.measurements || []).length || (doc.overlays || []).length || (doc.calcs || []).length || (doc.reports || []).length)
      : worthSaving();
    const name = p.name ? p.name.replace(/\.molview$/i, '') : entry ? entryLabel(entry) : 'Yeni sekme';
    const macro = entry && (entry.kind === 'macro' || m.pdbId);
    return {
      title: name,
      tip: [name, linked && entry && entryLabel(entry) !== name ? entryLabel(entry) : '', p.docNo || p.path || '', M3D.I18N ? M3D.I18N.t(srcLabel(m.source)) : srcLabel(m.source)].filter(Boolean).join('\n'),
      icon: !entry ? 'blank' : linked ? 'project' : m.crystal || entry.format === 'cif' ? 'crystal' : macro ? 'protein' : 'small',
      key: doc ? doc.key || null : (current && current.key) || null,
      ident: doc ? identOf(doc.entry) : identOfCurrent(),
      wsId: p.id || null,
      path: p.path || null,
      blank: !entry && !worth,
      worth,
      dirty: !!p.dirty,
      unsaved: (!!p.dirty && (worth || linked)) || !!(m.builder && !linked),
    };
  }

  const tabsOn = () => !!docs && settings.newTab !== false;
  /** Aynı molekül etkin sekmede mi (yeniden aranınca yerinde yenilenir). */
  function sameAsActive(q, entry) {
    if (!tabsOn() || !current || project.id || project.path) return false;
    return (!!q && current.key === q) || (!!identOfCurrent() && identOfCurrent() === identOf(entry));
  }
  /** Molekül bir sekmede açıksa o sekmeye geçer. Etkin sekmedeyse ve içinde emek varsa yeniden yüklenmez. */
  async function openedTab(q, entry) {
    if (!tabsOn()) return false;
    const id = docs.same(q, entry ? identOf(entry) : null);
    if (!id) return false;
    if (id === docs.active) {
      if (!worthSaving()) return false;
      toast('Bu molekül zaten açık.');
      return true;
    }
    await docs.activate(id);
    return true;
  }
  /** Yeni molekül, dosya ya da proje: boş sekmede ya da yeni sekmede açılır. Ayar "aynı sekmede" ise ve kaydedilmemiş iş yoksa yerinde. */
  function openFresh(load) {
    if (!docs || (settings.newTab === false && !docs.get(docs.active).unsaved)) return load() !== false;
    const fel = F2.view === 'fel';
    const t = docs.fresh();
    const ok = load() !== false;
    if (!ok) t.undo();
    if (ok && fel && current && F2.view !== 'fel') setView('fel'); // serbest enerji ekranındayken açılan molekül orada çözümlenir
    return ok;
  }

  /** Etkin olmayan bir sekmedeki proje: çalışma alanı kaydı (js/workspace.js saveCurrent) bu yüzle çalışır. */
  function tabProject(id) {
    const { doc } = docs.get(id);
    const live = () => (reportOwner === id ? { ...doc, reports: M3D.Report.getAll({ commit: true }) } : doc);
    return {
      state: doc.project,
      serialize: () => serializeProject(live()),
      getMeta: () => cloneMeta(doc.project.meta),
      setWorkspace: (wsId, name, meta, docNo) => docs.edit(id, (d) => {
        Object.assign(d.project, { id: wsId || null, name: name || d.project.name, meta: meta ? cloneMeta(meta) : d.project.meta, docNo: docNo || null, path: null, dirty: false });
      }),
    };
  }
  /** Bir sekmeyi kaydeder: bağlı proje yerinde (arka planda da), bağlı olmayan o sekmeye geçilip dosyaya. */
  async function saveTab(id, opts = {}) {
    if (!docs || id === docs.active) return saveProject(false, opts);
    const r = docs.get(id);
    if (!r) return false;
    if (r.wsId || r.path) {
      await docs.edit(id, () => {}); // belge bellekte değilse okunur
      if (docs.get(id).doc) {
        const P = tabProject(id);
        if (P.state.id && desktop && desktop.workspace && M3D.Workspace && M3D.Workspace.saveCurrent) return M3D.Workspace.saveCurrent({ ...opts, project: P });
        if (P.state.path && desktop) {
          try {
            await desktop.writeFile(P.state.path, JSON.stringify(P.serialize()));
          } catch (e) {
            toast(`Proje kaydedilemedi: ${e.message}`, 'error');
            return false;
          }
          await docs.edit(id, (d) => { d.project.dirty = false; });
          if (!opts.quiet) toast(`Proje kaydedildi: ${P.state.name}`);
          return true;
        }
      }
    }
    await docs.activate(id);
    return saveProject(false, opts);
  }

  function askCloseTab(title) {
    const dlg = $('#tab-close-dialog');
    if (!dlg || dlg.open) return Promise.resolve('cancel');
    $('#tab-close-name').textContent = title;
    dlg.returnValue = 'cancel';
    dlg.showModal();
    return new Promise((res) => dlg.addEventListener('close', () => res(dlg.returnValue || 'cancel'), { once: true }));
  }

  if (M3D.Docs && $('#doc-tabs')) {
    docs = M3D.Docs.create({
      host: $('#doc-tabs'),
      storage: desktop && desktop.docs ? desktop.docs('tabs') : null,
      api: {
        capture: captureDoc,
        apply: applyDoc,
        describe: describeDoc,
        askClose: askCloseTab,
        save: (id) => saveTab(id),
        busy: (on) => setBusy(on, 'Sekme açılıyor…'),
        toast,
        finish: (doc, id) => (id !== docs.active && reportOwner === id && M3D.Report ? { ...doc, reports: M3D.Report.getAll() } : doc),
        closed: (id) => {
          if (reportOwner !== id) return;
          if (id === docs.active || !M3D.Report) { reportOwner = null; return; }
          reportOwner = docs.active;
          const list = heldReports || [];
          heldReports = null;
          M3D.Report.setAll(list);
        },
        focusNew: () => { if (els.stage.dataset.view !== '3d') setView('3d'); els.input.focus(); },
      },
    });
    M3D.docs = docs;
    M3D.flushDocs = async () => { docs.flushSync(); if (M3D.table) M3D.table.flushSync(); return true; };
    window.addEventListener('pagehide', () => docs.flushSync());
    $('#start-pane').addEventListener('click', (e) => {
      const b = e.target.closest('[data-recent], [data-start]');
      if (!b) return;
      if (b.dataset.recent) loadQuery(b.dataset.recent, 'auto', b.textContent.trim());
      else runAction(b.dataset.start);
    });
  }

  async function saveProject(asNew, opts = {}) {
    if (!current) {
      toast('Kaydedilecek bir yapı yok.', 'error');
      return false;
    }
    // Çalışma alanına bağlı projede Ctrl+S doğrudan çalışma alanına kaydeder
    if (!asNew && project.id && desktop && desktop.workspace && M3D.Workspace && M3D.Workspace.saveCurrent) {
      return M3D.Workspace.saveCurrent(opts);
    }
    const text = JSON.stringify(serializeProject());
    const defaultName = (project.name && /\.molview$/i.test(project.name) ? project.name : `${safeName()}.molview`);
    try {
      if (desktop) {
        const saved = project.path && !asNew
          ? await desktop.writeFile(project.path, text)
          : await desktop.saveFile({ defaultName, text, title: 'Projeyi kaydet', filters: [{ name: 'MolView projesi', extensions: ['molview'] }] });
        if (!saved) return false;
        project.path = saved;
        project.name = saved.split(/[\\/]/).pop();
      } else {
        await saveOutput({ name: defaultName, text, filterName: 'MolView projesi', ext: 'molview' });
        project.name = defaultName;
      }
    } catch (e) {
      toast(`Proje kaydedilemedi: ${e.message}`, 'error');
      return false;
    }
    project.dirty = false;
    syncTitle();
    if (!opts.quiet) toast(`Proje kaydedildi: ${project.name}`);
    return true;
  }

  // Rapor düzenleyicisindeki "Kaydet": rapor her zaman projenin altına kaydedilir. Çalışma alanına bağlı
  // projede doğrudan, dosyadan açılmış projede o dosyaya; henüz kaydedilmemiş projede çalışma alanına
  // yeni proje olarak (bilgi formu açılır, 'dialog' döner), çalışma alanı yoksa dosya olarak.
  async function saveForReport(opts = {}) {
    // Rapor başka bir sekmenin projesine aitse o proje kaydedilir; sekme değişmez
    if (!reportHere()) {
      const r = docs.get(reportOwner);
      if (r.wsId || r.path) return saveTab(reportOwner, opts);
      await docs.activate(reportOwner);
    }
    if (!current) { toast('Kaydedilecek bir yapı yok.', 'error'); return false; }
    const wsOk = !!(desktop && desktop.workspace && M3D.Workspace && M3D.Workspace.isAvailable && M3D.Workspace.isAvailable());
    if (project.id && wsOk) return M3D.Workspace.saveCurrent(opts);
    if (project.path) return saveProject(false, opts);
    if (wsOk && M3D.Workspace.saveNew) { M3D.Workspace.saveNew(); return 'dialog'; }
    return saveProject(false, opts);
  }

  // Projeyi açtıktan sonra raporlar: 'gallery' (tüm raporlar ve şablonlar) ya da 'latest' (son rapor düzenleyicide)
  // auto: kullanıcı raporu değil projeyi açtı; rapor kendi penceresindeyse o pencere kendiliğinden öne çıkmaz
  async function showReports(mode = 'gallery', { auto = false } = {}) {
    if (!M3D.Report) return;
    if (auto && reportWindow && reportWindow.wanted()) return;
    await setView('report');
    if (mode === 'latest') M3D.Report.openLatest(); else M3D.Report.showGallery();
  }

  /** Rapor düğmesi ve menüsü: yazılan rapor olduğu gibi kalır, yoksa son rapor, hiç yoksa şablonlar. */
  const openReports = () => { rebindReport(); return openReportScreen(); };
  const openReportScreen = () => (M3D.Report && M3D.Report.isEditing() ? setView('report') : showReports(M3D.Report && M3D.Report.count() ? 'latest' : 'gallery'));

  // Küçük önizleme (thumbnail): 3B görüntüde molekülün kapladığı alanı bulup kırpar ve
  // sahne arka planıyla doldurulmuş 16:9 bir tuvale ortalar (kartlarda boşluksuz, net görünür)
  async function makeThumb({ W = 480, H = 270, maxK = 2.5, src: given = null, type = 'image/png' } = {}) {
    try {
      const src = given || (viewer.screenshot && viewer.screenshot({ paper: true }));
      if (!src) return undefined;
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = src; });
      // 1) Küçük kopyada molekülün sınır kutusu (arka plan = köşe pikseli)
      const s = Math.min(1, 400 / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * s));
      const h = Math.max(1, Math.round(img.height * s));
      const t = document.createElement('canvas'); t.width = w; t.height = h;
      const tg = t.getContext('2d', { willReadFrequently: true });
      tg.drawImage(img, 0, 0, w, h);
      const d = tg.getImageData(0, 0, w, h).data;
      const [r0, g0, b0] = [d[0], d[1], d[2]];
      let x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          if (Math.abs(d[i] - r0) + Math.abs(d[i + 1] - g0) + Math.abs(d[i + 2] - b0) > 30) {
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          }
        }
      }
      if (x1 < 0) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; } // boş sahne: tümü
      const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.14) + 4;
      x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
      x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
      // 2) Asıl çözünürlükten kırp, 16:9 tuvale arka plan rengiyle ortala
      const sx = x0 / s, sy = y0 / s, sw = (x1 - x0 + 1) / s, sh = (y1 - y0 + 1) / s;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      g.fillStyle = `rgb(${r0},${g0},${b0})`;
      g.fillRect(0, 0, W, H);
      const k = Math.min(W / sw, H / sh, maxK); // aşırı büyütme bulanıklaştırır
      const dw = sw * k, dh = sh * k;
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, sx, sy, sw, sh, (W - dw) / 2, (H - dh) / 2, dw, dh);
      return type === 'image/jpeg' ? c.toDataURL('image/jpeg', 0.92) : c.toDataURL('image/png');
    } catch { return undefined; }
  }

  /* ---------- Rapor editörü (js/report.js) için bağlam ---------- */

  // Rapor görüntüsü: yüksek çözünürlüklü yakalama, moleküle kırpılmış 16:10 JPEG
  async function reportShot() {
    if (!current) return '';
    const shot = viewer.capture({ scale: 2, paper: true });
    return (await makeThumb({ W: 1600, H: 1000, maxK: 3, src: shot && shot.url, type: 'image/jpeg' })) || '';
  }
  // 2B çizgi-bağ formülü (SVG veri URI); makromolekülde yok
  async function reportFormula() {
    if (!current || current.info.isMacro) return '';
    const svg = await moleculeSVG(current.entry, '');
    if (!svg) return '';
    return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
  }
  async function ghsImages(codes) {
    await ensureGhsUris().catch(() => {});
    return (codes || []).map((c) => GHS_URI[c] || '');
  }

  async function reportContext() {
    const en = !!(M3D.I18N && M3D.I18N.lang === 'en');
    const L = (tr, enT) => (en ? enT : tr);
    const tr = (t) => (en && M3D.I18N && M3D.I18N.t ? M3D.I18N.t(t) : t);
    const ctx = {
      en,
      company: company(),
      userName: settings.userName || '',
      docNo: project.docNo || '',
      projectName: (project.name || defaultProjectName()).replace(/\.molview$/i, ''),
      meta: cloneMeta(project.meta),
      hasMol: !!current,
      title: '',
      props: [],
      safety: null,
    };
    if (!current) return ctx;
    const { entry, info } = current;
    const m = entry.meta || {};
    const p = m.props || {};
    ctx.title = m.label || (info.isMacro ? sentenceCase(m.title || '') : m.title) || L('Molekül', 'Molecule');
    const add = (k, v, unit = '') => { if (v === undefined || v === null || v === '') return; ctx.props.push([k, `${v}${unit ? ` ${unit}` : ''}`]); };
    if (info.isMacro) {
      add(L('Protein kodu', 'Protein code'), esc(m.pdbId || ''));
      add(L('Başlık', 'Title'), esc(sentenceCase(m.title || '')));
      add(L('Yöntem', 'Method'), esc(tr(C.METHODS[m.method] || m.method || '')));
      add(L('Çözünürlük', 'Resolution'), m.resolution ? num(m.resolution, 2) : '', m.resolution ? 'Å' : '');
      add(L('Zincir / kalıntı / atom', 'Chains / residues / atoms'), `${info.chains.length} / ${num(info.residueCount, 0)} / ${num(info.atomCount, 0)}`);
      add(L('Ligandlar', 'Ligands'), esc(info.ligands.map((l) => `${l.resn}${l.count > 1 ? ` ×${l.count}` : ''}`).join(', ')));
    } else {
      const formula = p.MolecularFormula || (info.hasH ? C.hillFormula(info.elements) : '');
      add(L('Formül', 'Formula'), formula ? formulaHTML(formula) : '');
      add(L('Mol kütlesi', 'Molar mass'), p.MolecularWeight !== undefined ? num(p.MolecularWeight, 2) : info.hasH ? num(C.molarMass(info.elements), 2) : '', 'g/mol');
      add(L('CAS numarası', 'CAS number'), esc(ctx.meta.cas || m.cas || ''));
      add(L('IUPAC adı', 'IUPAC name'), esc(p.IUPACName || ''));
      add('SMILES', p.SMILES ? `<code>${esc(p.SMILES)}</code>` : '');
      add('InChIKey', p.InChIKey ? `<code>${esc(p.InChIKey)}</code>` : '');
      add('XLogP', p.XLogP !== undefined ? num(p.XLogP, 1) : '');
      add('TPSA', p.TPSA !== undefined ? num(p.TPSA, 1) : '', 'Å²');
      add(L('H-bağı verici / alıcı', 'H-bond donors / acceptors'), p.HBondDonorCount !== undefined ? `${p.HBondDonorCount} / ${p.HBondAcceptorCount}` : '');
      add(L('Dönebilen bağ', 'Rotatable bonds'), p.RotatableBondCount);
    }
    const row = safetyRow;
    const S = M3D.Safety;
    if (row && S) {
      const regs = [];
      const cmr = (row.h || []).some((h) => /^H3[456]0/.test(h));
      if (row.reg) regs.push(`${L('KKDİK/REACH kayıtlı', 'REACH registered')} (${row.reg})`);
      if (row.svhc) regs.push(`SVHC${row.svhc.date ? ` · ${row.svhc.date}` : ''}${row.svhc.reason ? ` — ${row.svhc.reason}` : ''}`);
      if (row.rest) regs.push(L('REACH Ek XVII kısıtlı', 'REACH Annex XVII restricted'));
      if (cmr) regs.push(L('KMÜT (CMR)', 'CMR'));
      const transport = [row.un ? `UN ${row.un}` : '', row.dot ? `${L('Sınıf', 'Class')} ${row.dot}` : '', row.flash !== undefined ? `${L('Parlama noktası', 'Flash point')} ${num(row.flash, 0)} °C` : ''].filter(Boolean).join(' · ');
      const sig = row.sig === 'D' ? L('Tehlike', 'Danger') : row.sig === 'W' ? L('Uyarı', 'Warning') : '';
      ctx.safety = {
        pics: row.pic || [],
        signal: sig,
        h: (row.h || []).map((c) => [c, tr(S.hText(c) || '')]),
        p: (row.p || []).map((c) => [c, tr(S.pText(c) || '')]),
        regs,
        transport,
        classes: S.classesOf(row).map((id) => tr(S.className(id))),
        reg: row.reg || '',
        svhc: row.svhc || null,
        rest: !!row.rest,
        cmr,
      };
    }
    return ctx;
  }

  // Test, geliştirici konsolu ve çalışma alanı yöneticisi (js/workspace.js) için
  /** Tepkime enerji profilleri proje belgesinde saklanır (Hesap ekranı yazar, sekme değişince de kalır). */
  M3D.profiles = {
    list: () => profiles.map((p) => JSON.parse(JSON.stringify(p))),
    save: (p) => {
      if (!p || !p.name) return null;
      const i = profiles.findIndex((q) => q.name === p.name);
      const rec = JSON.parse(JSON.stringify({ ...p, savedAt: new Date().toISOString() }));
      if (i >= 0) profiles[i] = rec; else profiles.push(rec);
      if (profiles.length > 40) profiles.shift();
      markDirty();
      return rec;
    },
    remove: (name) => { const i = profiles.findIndex((q) => q.name === name); if (i >= 0) { profiles.splice(i, 1); markDirty(); } },
  };
  M3D.project = {
    serialize: () => serializeProject(),
    open: openProject,
    state: project,
    hasCurrent: () => !!current,
    /** Çalışma alanı projesi bir sekmede açıksa o sekmeye geçer. */
    activateLinked: async (id) => { const t = docs && docs.find((r) => r.wsId === id); if (!t) return false; await docs.activate(t); return true; },
    /** Proje çalışma alanında silindi (rec yok) ya da bilgileri değişti: etkin olmayan sekmelerdeki bağ da güncellenir. */
    relink: (id, rec) => {
      for (const r of docs ? docs.list : []) {
        if (r.wsId !== id || r.id === docs.active) continue;
        docs.edit(r.id, (d) => Object.assign(d.project, rec ? { name: rec.name, meta: cloneMeta(rec.meta), docNo: rec.docNo || null } : { id: null, docNo: null }));
      }
    },
    defaultName: defaultProjectName,
    getMeta: () => cloneMeta(project.meta),
    setMeta: (m) => { project.meta = cloneMeta(m); markDirty(); },
    setWorkspace: (id, name, meta, docNo, opts = {}) => {
      project.id = id || null;
      if (name) project.name = name;
      if (meta) project.meta = cloneMeta(meta);
      if (docNo !== undefined) project.docNo = docNo || null;
      project.path = null;
      if (!opts.keepDirty) project.dirty = false;
      syncTitle();
    },
    makeThumb,
    markDirty,
    saveForReport,
    showReports,
    userName: () => settings.userName || '',
    reportContext,
    reportShot,
    reportFormula,
    ghsImages,
  };
  // Rapor ekranının projesi (js/report.js): raporun bağlı olduğu sekme etkin değilse de doğru projeye yazılır.
  // Molekülün kendisi gerekiyorsa (veri alanları, görüntüler) önce o sekmeye geçilir.
  const toReportTab = async () => { if (!reportHere() && docs.get(reportOwner)) await docs.activate(reportOwner); };
  const onReportTab = (fn) => async (...a) => { await toReportTab(); return fn(...a); };
  M3D.reportProject = {
    get state() { const r = reportHere() ? null : docs.get(reportOwner); return r && r.doc ? r.doc.project : project; },
    markDirty() { if (reportHere()) markDirty(); else docs.edit(reportOwner, (d) => { d.project.dirty = true; }); },
    defaultName: () => { const r = reportHere() ? null : docs.get(reportOwner); return r && r.doc ? docName(r.doc) : defaultProjectName(); },
    userName: () => settings.userName || '',
    reportContext: onReportTab(reportContext),
    reportShot: onReportTab(reportShot),
    reportFormula: onReportTab(reportFormula),
    ghsImages,
    saveForReport,
  };
  // Çalışma alanı yöneticisi (js/workspace.js) arayüz yardımcılarını kullanır
  M3D.ui = { toast, setBusy };
  // Geçmişten molekül aç: rapor/protokol ekranındaysa önce çalışma görünümüne dönülür
  M3D.openQuery = (q) => {
    if (els.stage.dataset.view === 'report' || els.stage.dataset.view === 'protocol') setView(lastWorkView);
    return loadQuery(q);
  };

  /* ---------- Yerel asistanın araçları (js/assistant.js) ----------
   * Uygulama durumuna denetimli erişim: yalnız okuma + kullanıcının istediği molekülü açma.
   * Sorgu boş metinse açık yapı kullanılır. Sonuçlar kısa, Türkçe anahtarlı nesnelerdir. */
  const AT = (() => {
    const isSmiles = (t) => !!(M3D.TableView && M3D.TableView.looksLikeSmiles && M3D.TableView.looksLikeSmiles(t));
    const curName = () => (current ? current.entry.meta.label || current.entry.meta.title || '' : '');
    // Bitmiş bir hesabın UV-Vis, ECD, NMR ya da EPR sonucu (spektrum_goster)
    const NAMES = { uvvis: 'UV-Vis', ecd: 'ECD', nmr: 'NMR', epr: 'EPR' };
    async function electronicSpectrum(kind, what, id) {
      const ctl = M3D.calcCtl;
      const mag = kind === 'nmr' || kind === 'epr';
      const read = (rec) => {
        const xd = rec && rec.state && !rec.error ? (mag ? M3D.CalcMagnetic : M3D.CalcExcited).extract(rec) : null;
        if (!xd) return null;
        if (mag) return xd.kind === kind ? xd : null;
        return xd.done && (kind !== 'ecd' || xd.states.some((s) => s.R_velocity || s.R_length)) ? xd : null;
      };
      let cid = id;
      let rec = cid ? await desktop.qm.get(cid) : null;
      if (cid && (!rec || rec.error || !rec.state)) return { hata: (rec && rec.error) || 'Hesap bulunamadı.' };
      let xd = read(rec);
      if (!cid) {
        const jobs = mag ? [kind] : ['td'];
        const list = ((await desktop.qm.list()) || []).filter((r) => r.status === 'done' && jobs.includes(r.jobType)).sort((p, q) => String(q.finishedAt || '').localeCompare(String(p.finishedAt || '')));
        for (const r of list.slice(0, 12)) {
          rec = await desktop.qm.get(r.id).catch(() => null);
          xd = read(rec);
          if (xd) { cid = r.id; break; }
        }
      }
      if (!xd) return { hata: `${id ? 'Bu hesapta' : 'Bitmiş hesaplarda'} ${NAMES[kind]} sonucu yok. hesap_kur ile kurulabilir (şablon: ${{ uvvis: 'UV-Vis spektrumu', ecd: 'ECD spektrumu', nmr: 'NMR spektrumu', epr: 'EPR spektrumu' }[kind]}).` };
      setView('calc');
      await ctl.open(cid);
      ctl.results().setTab(mag ? 'mag' : 'td');
      const r1 = (x, d) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);
      const out = { kimlik: cid, baslik: rec.state.title || '', tur: NAMES[kind] };
      if (kind === 'nmr') {
        const has = new Set((xd.nmr.shieldings || []).map((s) => s.el));
        const want = /13|karbon|¹³c/.test(what) ? 'C' : /15|14|azot/.test(what) ? 'N' : /19|flor/.test(what) ? 'F' : /31|fosfor/.test(what) ? 'P' : null;
        const el = want && has.has(want) ? want : ['H', 'C', 'F', 'P', 'N'].find((e) => has.has(e)) || [...has][0];
        const { sys, absolute } = M3D.CalcMagnetic.systemOf(xd, el, { average: 'rotor', exchange: 'decoupled', decouple: el === 'H' ? [] : ['H'] });
        const sig = M3D.NmrSim.signals(sys);
        Object.assign(out, { cekirdek: el, olcek: absolute ? 'kayma referansı yok: −σ' : 'aynı düzeyde hesaplanan referansa göre δ (ppm)', sinyaller: sig.slice(0, 30).map((s) => ({ ppm: r1(s.ppm, el === 'H' ? 2 : 1), sayi: s.n, cokluk: s.mult, J_Hz: s.J.map((x) => r1(x.J, 1)), atomlar: s.atoms.map((k) => `${xd.symbols[k]}${k + 1}`).join(', ') })) });
      } else if (kind === 'epr') {
        const e = xd.epr;
        Object.assign(out, { g: e.g ? r1(e.g.iso, 5) : null, g_bilesenleri: e.g && e.g.principal ? e.g.principal.map((v) => r1(v, 5)) : null,
          asiri_ince_yapi_MHz: (e.hfc || []).slice().sort((p, q) => Math.abs(q.iso_MHz) - Math.abs(p.iso_MHz)).slice(0, 12).map((x) => ({ atom: `${x.el}${x.atom + 1}`, izotop: x.isotope, A_iso: r1(x.iso_MHz, 2) })) });
      } else {
        const R = (s) => (Number.isFinite(s.R_velocity) ? s.R_velocity : s.R_length) || 0;
        const orb = xd.step && xd.step.orbitals;
        const homo = xd.reference === 'R' && orb && Number.isInteger(orb.homo) ? orb.homo + 1 : null;
        const size = (s) => (kind === 'ecd' ? Math.abs(R(s)) : s.f || 0);
        out.gecisler = xd.states.filter((s) => s.spin !== 'triplet').sort((p, q) => size(q) - size(p)).slice(0, 10).sort((p, q) => p.E_eV - q.E_eV)
          .map((s) => ({ durum: s.label, nm: r1(s.nm, 1), eV: r1(s.E_eV, 3), f: r1(s.f, 4), ...(kind === 'ecd' ? { R: r1(R(s), 2) } : {}), gecis: (s.transitions || []).slice(0, 2).map((t) => `${M3D.CalcExcited.transLabel(t, homo)} %${Math.round(t.weight)}`).join(', ') }));
        if (kind === 'ecd') out.birim = 'R: 10⁻⁴⁰ cgs; işaret çizilen yapıya ait, ayna eşinde ters';
      }
      out.durum = `Spektrum Hesap ekranının ${mag ? 'NMR ve EPR' : 'Uyarılmış durumlar'} sekmesinde gösteriliyor.`;
      out.not = 'Hesaplamalı sonuçtur; yöntemin hatası göz önünde tutulmalı.';
      return out;
    }
    // Sorgu → kimya motoru girdisi {input, name, cid}
    async function target(q) {
      const t = String(q || '').trim();
      if (!t) {
        if (!current) throw new Error('Açık bir yapı yok.');
        if (current.info.isMacro) throw new Error('Açık yapı bir protein; bu araç küçük moleküller içindir.');
        const m = current.entry.meta || {};
        const p = m.props || {};
        const input = p.SMILES || (/^(sdf|mol)$/i.test(current.entry.format || '') ? current.entry.data : null);
        if (!input) throw new Error('Açık yapının kimyasal gösterimi alınamadı.');
        return { input, name: curName(), cid: m.cid || null };
      }
      if (isSmiles(t)) return { input: t, name: t, cid: null };
      const r = await resolveSmiles(t);
      if (r && r.smiles) return { input: r.smiles, name: r.name || t, cid: r.cid || null };
      // Genişletilmiş kütüphane yoksa/hazır değilse temel kütüphanenin SMILES paketi
      const it = libMatch(t);
      const smi = it ? await libSmiles(it.q) : null;
      if (smi) { const c = await resolveToCid(t); return { input: smi, name: libName(it.q), cid: (c && c.cid) || null }; }
      throw new Error(`"${t}" yerel kütüphanede bulunamadı.`);
    }
    function libMatch(t) {
      const n = Sources.normalizeKey(t);
      if (n.length < 2) return null;
      const nk = (x) => Sources.normalizeKey(String(x || '').replace(/^cid:/i, ''));
      return LIB_INDEX.find((it) => nk(it.tr) === n || nk(it.q) === n) || (n.length >= 4 ? LIB_INDEX.find((it) => nk(it.tr).startsWith(n)) : null) || null;
    }
    let libSmi = null;
    async function libSmiles(q) {
      if (!libSmi) libSmi = fetch('data/pack/smiles.json').then((x) => x.json()).then((j) => new Map(j.items)).catch(() => { libSmi = null; return new Map(); });
      return (await libSmi).get(q) || null;
    }
    const cidOf = async (q) => {
      const t = String(q || '').trim();
      if (!t) return current && !current.info.isMacro ? { cid: current.entry.meta.cid || null, name: curName() } : null;
      const r = await resolveToCid(t);
      return r ? { cid: r.cid, name: r.label || t } : null;
    };
    const safetyOf = async (cid) => (M3D.Safety && cid ? M3D.Safety.get(cid).catch(() => null) : null);
    const hp = (codes, fn) => (codes || []).map((c) => `${c}: ${(M3D.Safety && M3D.Safety[fn](c)) || ''}`.trim());
    const PIC = { GHS01: 'Patlayıcı', GHS02: 'Alevlenir', GHS03: 'Oksitleyici', GHS04: 'Basınçlı gaz', GHS05: 'Aşındırıcı', GHS06: 'Toksik', GHS07: 'Zararlı/tahriş edici', GHS08: 'Ciddi sağlık tehlikesi', GHS09: 'Çevreye zararlı' };
    const needEngine = () => { if (!Engine) throw new Error('Kimya motoru bu bilgisayarda kullanılamıyor.'); return Engine; };
    async function mwOf(q) {
      const t = await target(q);
      const d = await needEngine().descriptors(t.input);
      if (!d || !d.mw) throw new Error('Molekül kütlesi hesaplanamadı.');
      return { ...t, mw: d.mw };
    }
    const round = (x, n = 4) => Number(Number(x).toPrecision(n));
    // Kullanıcı/model yazımı → karşılaştırma anahtarı (büyük-küçük harf, Türkçe karakter, boşluk farkı yok)
    const key = (s) => String(s || '').trim().toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\s_+]+/g, '-').replace(/-+/g, '-');
    const libName = async (k) => { const it = await libItem(k); return it ? it.name : k; };
    const GROUPS = new Map(SS_EXAMPLES.map(([n, q]) => [key(n), q]).concat([
      ['benzen', 'c1ccccc1'], ['aromatik-halka', 'a1aaaaa1'], ['karboksil', 'C(=O)[OX2H1,OX1-]'], ['asit', 'C(=O)[OX2H1,OX1-]'],
      ['amin', '[NX3;!$(NC=O);!$(N=*);!$(N#*)][#6]'], ['alkol', '[CX4][OX2H]'], ['hidroksil', '[#6][OX2H]'], ['eter', '[OD2]([#6])[#6]'],
      ['nitro', '[$([NX3](=O)=O),$([NX3+](=O)[O-])]'], ['nitril', 'C#N'], ['halojen', '[F,Cl,Br,I]'], ['tiyol', '[#6][SX2H]'],
      ['karbonil', '[CX3]=O'], ['alken', 'C=C'], ['alkin', 'C#C'], ['piridin', 'c1ccncc1'], ['sulfonamid', 'S(=O)(=O)N'],
    ]));
    const REP = { 'top-cubuk': 'ballstick', 'top-ve-cubuk': 'ballstick', cubuk: 'stick', tel: 'line', cizgi: 'line', kure: 'spacefill', 'vdw-kure': 'spacefill', 'van-der-waals': 'spacefill', dolgu: 'spacefill', kurdele: 'cartoon', serit: 'cartoon', 'kurdele-yan-zincir': 'cartoon-sc', 'omurga-izi': 'trace', iz: 'trace', ballstick: 'ballstick', stick: 'stick', line: 'line', spacefill: 'spacefill', cartoon: 'cartoon', 'cartoon-sc': 'cartoon-sc', trace: 'trace' };
    const COLOR = { element: 'element', cpk: 'element', 'ikincil-yapi': 'ss', zincir: 'chain', 'amino-asit': 'residue', kalinti: 'residue', polarite: 'polarity', hidrofobiklik: 'hydro', 'b-faktoru': 'bfactor', 'b-faktor': 'bfactor', gokkusagi: 'spectrum', ss: 'ss', chain: 'chain', residue: 'residue', polarity: 'polarity', hydro: 'hydro', bfactor: 'bfactor', spectrum: 'spectrum' };
    const SURF = { yok: 'none', none: 'none', kapali: 'none', 'van-der-waals': 'VDW', vdw: 'VDW', sas: 'SAS', 'cozucu-erisilebilir': 'SAS', molekuler: 'MS', ms: 'MS', ses: 'MS', connolly: 'MS', cam: 'GLASS', glass: 'GLASS', 'cam-yuzey': 'GLASS' };
    const LABEL = { yok: 'none', none: 'none', element: 'element', 'element-sembolu': 'element', numara: 'number', 'atom-numarasi': 'number', number: 'number', kalinti: 'residue', 'kalinti-adi': 'residue', residue: 'residue' };
    const BG = { beyaz: '#ffffff', 'acik-gri': '#f1f4f8', acik: '#f1f4f8', gri: '#3a4150', 'gece-mavisi': '#0b0f17', koyu: '#0b0f17', lacivert: '#0b0f17', siyah: '#000000' };
    const HYD = { goster: true, gosterilsin: true, ac: true, evet: true, gizle: false, gizlensin: false, kapat: false, hayir: false };
    const SCREENS = { '3b': '3d', '3d': '3d', '2b': '2d', '2d': '2d', 'yan-yana': 'split', bolunmus: 'split', cizim: 'draw', 'cizim-tahtasi': 'draw', tablo: 'table', kenetlenme: 'dock', docking: 'dock', 'serbest-enerji': 'fel', fel: 'fel', 'enerji-yuzeyi': 'fel', admet: 'admet', 'ilac-benzerligi': 'admet', toksisite: 'admet', 'emilim': 'admet', rapor: 'report', raporlar: 'report', protokol: 'protocol', protokoller: 'protocol', hesap: 'calc', 'hesap-ekrani': 'calc', hesaplar: 'calc', kuantum: 'calc', calc: 'calc' };
    const toList = (x) => (Array.isArray(x) ? x : String(x || '').split(/[,;\n]/)).map((v) => String(v || '').trim()).filter(Boolean);
    const TPL = { analiz: 'analiz', 'analiz-raporu': 'analiz', arge: 'arge', 'ar-ge': 'arge', 'calisma-notu': 'arge', kk: 'kk', 'kalite-kontrol': 'kk', kalite: 'kk', hesap: 'hesap', 'hesap-raporu': 'hesap', hesaplama: 'hesap', mevzuat: 'mevzuat', 'mevzuat-degerlendirmesi': 'mevzuat', bos: 'blank', blank: 'blank' };
    // Derişim birimleri: g/L üzerinden çevrilir (molar: mol kütlesi; kütle/kütle: çözelti yoğunluğu)
    const U = (label, toGL, fromGL, o = {}) => ({ label, toGL, fromGL, ...o });
    const UNIT = {
      m: U('M', (v, mw) => v * mw, (g, mw) => g / mw, { molar: true }), 'mol-l': U('M', (v, mw) => v * mw, (g, mw) => g / mw, { molar: true }),
      mm: U('mM', (v, mw) => (v * mw) / 1e3, (g, mw) => (g / mw) * 1e3, { molar: true }),
      um: U('µM', (v, mw) => (v * mw) / 1e6, (g, mw) => (g / mw) * 1e6, { molar: true }), 'μm': U('µM', (v, mw) => (v * mw) / 1e6, (g, mw) => (g / mw) * 1e6, { molar: true }),
      'g-l': U('g/L', (v) => v, (g) => g), 'g/l': U('g/L', (v) => v, (g) => g), 'mg-ml': U('mg/mL', (v) => v, (g) => g), 'mg/ml': U('mg/mL', (v) => v, (g) => g),
      'mg-l': U('mg/L', (v) => v / 1e3, (g) => g * 1e3), 'mg/l': U('mg/L', (v) => v / 1e3, (g) => g * 1e3),
      'ug-ml': U('µg/mL', (v) => v / 1e3, (g) => g * 1e3), 'ug/ml': U('µg/mL', (v) => v / 1e3, (g) => g * 1e3), 'μg/ml': U('µg/mL', (v) => v / 1e3, (g) => g * 1e3),
      ppm: U('ppm (mg/kg)', (v, mw, r) => (v * r) / 1e3, (g, mw, r) => (g * 1e3) / r, { dens: true }),
      ppb: U('ppb (µg/kg)', (v, mw, r) => (v * r) / 1e6, (g, mw, r) => (g * 1e6) / r, { dens: true }),
      '%w/v': U('% (a/h)', (v) => v * 10, (g) => g / 10), '%a/h': U('% (a/h)', (v) => v * 10, (g) => g / 10), 'w/v': U('% (a/h)', (v) => v * 10, (g) => g / 10),
      '%w/w': U('% (a/a)', (v, mw, r) => v * 10 * r, (g, mw, r) => g / (10 * r), { dens: true }), '%a/a': U('% (a/a)', (v, mw, r) => v * 10 * r, (g, mw, r) => g / (10 * r), { dens: true }), 'w/w': U('% (a/a)', (v, mw, r) => v * 10 * r, (g, mw, r) => g / (10 * r), { dens: true }),
    };
    const UNIT_NAMES = 'M, mM, µM, g/L, mg/mL, mg/L, µg/mL, ppm, ppb, %w/v, %w/w';
    async function currentSafety() {
      if (!current) return { hata: 'Açık bir yapı yok.' };
      if (current.info.isMacro) return { hata: 'Açık yapı bir protein; bu araç maddeler içindir.' };
      if (!M3D.Safety) return { hata: 'Güvenlik verisi henüz yüklenmedi; birkaç saniye sonra yeniden deneyin.' };
      const cid = current.entry.meta.cid;
      const row = cid ? await safetyOf(cid) : null;
      return row || { hata: 'Bu madde için kayıtlı GHS/CLP sınıflandırması yok (kayıtlarda bulunamadı).' };
    }
    // Protokol araçlarının ortak yardımcıları (Mol'ün verdiği adım listesi → çekirdek biçim)
    const prNk = (t) => String(t || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
    function prCat(C, kategori, fallback = 'other') {
      const q = prNk(kategori);
      if (!q) return fallback;
      return Object.keys(C.CATEGORIES).find((k) => [k, C.CATEGORIES[k].tr, C.CATEGORIES[k].en].some((x) => prNk(x) === q || prNk(x).startsWith(q))) || fallback;
    }
    const prMin = (v) => { const m = parseFloat(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(m) && m > 0 ? Math.max(1, Math.min(10080 * 60, Math.round(m * 60))) : 0; };
    function prStepIn(o) {
      const a = typeof o === 'string' ? { baslik: o } : o && typeof o === 'object' ? o : {};
      const desc = String(a.aciklama || '').trim().slice(0, 4000);
      const head = (String(a.baslik || '').trim() || desc.split(/[,.;:]/)[0].trim()).slice(0, 200);
      if (!head && !desc) return null;
      return { head, desc, sec: prMin(a.sure_dk), dikkat: String(a.dikkat || '').trim().slice(0, 4000) };
    }
    function prNewStep(C, x) {
      const st = C.makeStep(x.head, x.desc);
      if (x.sec) st.blocks.push({ ...C.makeBlock('timer', 'Süre'), seconds: x.sec });
      if (x.dikkat) st.blocks.push({ ...C.makeBlock('caution', 'Dikkat'), body: x.dikkat });
      return st;
    }
    const prMats = (m) => (Array.isArray(m) ? m : String(m || '').split(/\n|;/)).map((x) => String(x || '').trim()).filter(Boolean).slice(0, 100);
    async function prFind(ad) {
      const P = M3D.Protocols;
      if (!P || !M3D.ProtocolCore) return { hata: 'Protokol modülü yüklenemedi.' };
      const q = String(ad || '').trim();
      const p = q ? await P.find(q) : null;
      if (p) return { p };
      // Ad verilmediyse ekranda açık olan protokol
      const openId = !q && P.currentId ? P.currentId() : null;
      const po = openId ? await P.get(openId) : null;
      if (po) return { p: po };
      return { hata: q ? `"${q}" adlı protokol bulunamadı.` : 'Protokol adı gerekli.', mevcut: (await P.list()).slice(0, 20).map((x) => x.title) };
    }

    return {
      async acik_yapi() {
        const meta = cloneMeta(project.meta);
        const out = {
          proje: {
            ad: (project.name || defaultProjectName()).replace(/\.molview$/i, ''),
            belge_no: project.docNo || '',
            durum: meta.status || '', madde: meta.substance || '', cas: meta.cas || '', kod: meta.code || '',
            sorumlu: meta.owner || '', aciklama: meta.description || '', etiketler: meta.tags || [],
            rapor_sayisi: M3D.Report ? M3D.Report.count() : 0,
          },
          molekul: null,
          sahnedeki_diger: viewer.overlays.map((o) => o.label || (o.entry && o.entry.meta && (o.entry.meta.label || o.entry.meta.title)) || '').filter(Boolean),
        };
        if (current) {
          const { entry, info } = current;
          const m = entry.meta || {};
          const p = m.props || {};
          out.molekul = info.isMacro
            ? { tur: 'protein', ad: curName(), kod: m.pdbId || '', baslik: m.title || '', yontem: m.method || '', cozunurluk_A: m.resolution || null, zincir: info.chains.length, kalinti: info.residueCount, ligandlar: info.ligands.map((l) => l.resn) }
            : {
              tur: 'küçük molekül', ad: curName(),
              formul: p.MolecularFormula || (info.hasH ? C.hillFormula(info.elements) : ''),
              mol_kutlesi: p.MolecularWeight !== undefined ? Number(p.MolecularWeight) : (info.hasH ? round(C.molarMass(info.elements), 6) : null),
              smiles: p.SMILES || '', iupac: p.IUPACName || '', inchikey: p.InChIKey || '', cas: meta.cas || m.cas || '',
              xlogp: p.XLogP ?? null, tpsa: p.TPSA ?? null, atom_sayisi: info.atomCount,
            };
        }
        return out;
      },

      async molekul_ara({ sorgu } = {}) {
        const n = Sources.normalizeKey(String(sorgu || ''));
        if (n.length < 2) return { hata: 'En az iki karakterlik bir sorgu yazın.' };
        const out = [];
        const seen = new Set();
        const push = (ad, q) => { if (out.length < 10 && !seen.has(q)) { seen.add(q); out.push({ ad, anahtar: q }); } };
        const exact = await resolveToCid(sorgu);
        if (exact) push(exact.label || cidLabel(exact.cid), `cid:${exact.cid}`);
        for (const it of LIB_INDEX) if (it.norm.startsWith(n)) push(it.tr, it.q);
        if (M3D.XL) {
          const r = await M3D.XL.search(n, 10, { count: false }).catch(() => null);
          if (r) for (const x of r.starts.concat(r.contains)) push(x.name, `cid:${x.cid}`);
        }
        for (const it of LIB_INDEX) if (it.norm.includes(n)) push(it.tr, it.q);
        return out.length ? { sonuclar: out } : { sonuc: 'Yerel kütüphanede eşleşme yok.' };
      },

      async molekul_ac({ sorgu } = {}) {
        const t = String(sorgu || '').trim();
        if (!t) return { hata: 'Açılacak molekülü belirtin.' };
        setView('3d');
        const r = await resolveToCid(t);
        if (r) await loadQuery(`cid:${r.cid}`, 'auto', r.label);
        else if (isSmiles(t)) await loadQuery(`smiles:${t}`, 'smiles');
        else await loadQuery(t, 'auto');
        return current ? { acildi: curName() } : { hata: `"${t}" açılamadı.` };
      },

      async ozellik_hesapla({ sorgu } = {}) {
        const t = await target(sorgu);
        const d = await needEngine().descriptors(t.input);
        if (!d) return { hata: 'Yapı okunamadı.' };
        const lip = (d.mw > 500 ? 1 : 0) + (d.logP > 5 ? 1 : 0) + (d.hbd > 5 ? 1 : 0) + (d.hba > 10 ? 1 : 0);
        let prof = null;
        try { prof = Engine.profileBatch ? (await Engine.profileBatch([{ input: t.input }]))[0] : null; } catch { prof = null; }
        return {
          madde: t.name, smiles: d.smiles, inchikey: d.inchikey, mol_kutlesi: d.mw, kesin_kutle: d.exactMass,
          logP: d.logP, tpsa_A2: d.tpsa, h_bagi_verici: d.hbd, h_bagi_alici: d.hba, donebilen_bag: d.rotatable,
          agir_atom: d.heavyAtoms, halka: d.rings, aromatik_halka: d.aromaticRings, fsp3: d.fsp3, stereomerkez: d.stereocenters,
          lipinski_ihlal: `${lip}/4`,
          ...(prof && typeof prof === 'object' ? { profil: Object.fromEntries(Object.entries(prof).filter(([, v]) => v !== null && typeof v !== 'object').slice(0, 16)) } : {}),
        };
      },

      async admet_tahmin({ sorgu } = {}) {
        const t = await target(sorgu);
        const r = await needEngine().predict(t.input);
        if (!r) return { hata: 'Yapı okunamadı.' };
        return {
          madde: t.name, not: 'Hesaplamalı (kural/QSAR) tahmin; deneysel veri değildir.',
          bagirsak_emilimi: r.admet.giHigh ? 'yüksek olasılık' : 'düşük olasılık',
          kan_beyin_bariyeri: r.admet.bbb ? 'geçiş olası' : 'geçiş düşük olasılık',
          lipinski_ihlal: `${r.admet.lipinskiViol}/4`, veber_oral: r.admet.veberOk ? 'uygun' : 'uygun değil',
          logS_ESOL: r.logS, logKow: r.logKow,
          biyobirikim: r.bioaccum && r.bioaccum.flag ? 'olası (logKow ≥ 4,5)' : 'düşük',
          sucul_akut: r.aquatic || null,
          genotoksisite_uyarilari: (r.genotox || []).map((g) => (typeof g === 'string' ? g : g.name || g.label || g.id)).filter(Boolean),
        };
      },

      async guvenlik_bilgisi({ sorgu } = {}) {
        if (!M3D.Safety) return { hata: 'Güvenlik verisi henüz yüklenmedi; birkaç saniye sonra yeniden deneyin.' };
        const c = await cidOf(sorgu);
        if (!c || !c.cid) return { sonuc: `"${sorgu || curName()}" için güvenlik kaydı bulunamadı.` };
        const row = await safetyOf(c.cid);
        if (!row) return { madde: c.name, sonuc: 'Bu madde için kayıtlı GHS/CLP sınıflandırması yok (kayıtlarda bulunamadı).' };
        const S = M3D.Safety;
        return {
          madde: c.name,
          uyari_kelimesi: S.signal(row.sig) || 'yok',
          isaretler: (row.pic || []).map((p) => `${p} (${PIC[p] || p})`),
          zararlilik_siniflari: S.classesOf(row).map((id) => S.className(id)),
          h_ifadeleri: hp(row.h, 'hText'),
          p_ifadeleri: hp(row.p, 'pText'),
          kkdik_reach_kayit: row.reg || 'kayıtlı değil / bilinmiyor',
          svhc: row.svhc ? `Evet${row.svhc.date ? ` (${row.svhc.date})` : ''}${row.svhc.reason ? ` — ${row.svhc.reason}` : ''}` : 'Hayır',
          ek_xvii_kisitlama: row.rest ? 'Evet' : 'Hayır',
          kmut_cmr: (row.h || []).some((h) => /^H3[456]0/.test(h)) ? 'Evet' : 'Hayır',
          tasimacilik: [row.un ? `UN ${row.un}` : '', row.dot ? `Sınıf ${row.dot}` : ''].filter(Boolean).join(' · ') || 'kayıt yok',
          parlama_noktasi_C: row.flash ?? null,
        };
      },

      async karisim_siniflandir({ bilesenler } = {}) {
        const cls = await ensureMixRules();
        if (!cls) return { hata: 'Sınıflandırma kuralları yüklenemedi.' };
        const list = Array.isArray(bilesenler) ? bilesenler.slice(0, 40) : [];
        if (!list.length) return { hata: 'Bileşen listesi boş.' };
        const comps = [];
        const missing = [];
        for (const b of list) {
          const name = String((b && b.madde) || '').trim();
          const pct = Math.max(0, Math.min(100, Number(b && b.yuzde) || 0));
          const c = name ? await cidOf(name) : null;
          const row = c && c.cid ? await safetyOf(c.cid) : null;
          if (!row) missing.push(name);
          comps.push({ name: (c && c.name) || name, percent: pct, h: row && row.h ? row.h.slice() : [] });
        }
        const r = cls.classify(comps);
        return {
          bilesenler: comps.map((c) => ({ madde: c.name, yuzde: c.percent, h: c.h })),
          toplam_yuzde: r.totalPercent,
          uyari_kelimesi: r.signalText || 'yok',
          isaretler: (r.pictograms || []).map((p) => `${p} (${PIC[p] || p})`),
          siniflar: (r.classes || []).map((x) => x.label || `${x.ep} ${x.cat}`),
          h_ifadeleri: hp(r.h, 'hText'),
          p_ifadeleri: hp(r.p, 'pText'),
          notlar: r.notes || [],
          ...(missing.length ? { kaydi_olmayan: missing } : {}),
        };
      },

      async cozelti_hazirla({ madde, derisim_M, hacim_mL } = {}) {
        const M = Number(derisim_M); const V = Number(hacim_mL);
        if (!(M > 0) || !(V > 0)) return { hata: 'Derişim ve hacim pozitif sayı olmalı.' };
        const t = await mwOf(madde);
        const g = M * (V / 1000) * t.mw;
        return { madde: t.name, mol_kutlesi_g_mol: t.mw, derisim_M: M, hacim_mL: V, mol: round(M * V / 1000), gereken_kutle_g: round(g), gereken_kutle_mg: round(g * 1000), formul: 'm = C × V × M' };
      },

      async seyreltme({ stok_derisim, hedef_derisim, hedef_hacim_mL } = {}) {
        const c1 = Number(stok_derisim); const c2 = Number(hedef_derisim); const v2 = Number(hedef_hacim_mL);
        if (!(c1 > 0) || !(c2 > 0) || !(v2 > 0)) return { hata: 'Değerler pozitif sayı olmalı.' };
        if (c2 > c1) return { hata: 'Hedef derişim stok derişiminden büyük olamaz.' };
        const v1 = (c2 * v2) / c1;
        return { stok_hacmi_mL: round(v1), cozucu_hacmi_mL: round(v2 - v1), formul: 'C1·V1 = C2·V2' };
      },

      async rapor_oku() {
        const r = M3D.Report && M3D.Report.text ? M3D.Report.text() : null;
        return r ? { rapor: r.name, durum: r.status, revizyon: r.rev, metin: r.text, kisaltildi: r.truncated } : { sonuc: 'Projede rapor yok.' };
      },

      async benzer_ara({ sorgu } = {}) {
        const t = await target(sorgu);
        const r = await needEngine().similar(t.input, { top: 12, min: 0.3 });
        const self = (h) => h.score >= 0.999;
        const hits = await Promise.all(r.hits.filter((h) => !self(h)).slice(0, 10).map(async (h) => ({ ad: await libName(h.key), benzerlik: round(h.score, 2) })));
        return hits.length ? { madde: t.name, olcut: 'Tanimoto (0–1)', sonuclar: hits } : { madde: t.name, sonuc: 'Kütüphanede yeterince benzer molekül bulunamadı.' };
      },

      async alt_yapi_ara({ desen } = {}) {
        const raw = String(desen || '').trim();
        if (!raw) return { hata: 'Aranacak alt yapıyı ya da grubu yazın.' };
        const q = GROUPS.get(key(raw)) || GROUPS.get(key(raw).replace(/-(grubu|halkasi)$/, '')) || raw;
        const r = await needEngine().substructure(q, 300);
        const names = await Promise.all(r.hits.slice(0, 10).map((h) => libName(h.key)));
        return { desen: raw, ...(q !== raw ? { smarts: q } : {}), toplam: r.more ? `${r.total}+` : r.total, ornekler: names, ...(r.total ? {} : { sonuc: 'Kütüphanede eşleşen molekül yok.' }) };
      },

      async kutle_spektrumu({ sorgu } = {}) {
        const A = M3D.Analytics;
        if (!A) return { hata: 'Analiz modülü yüklenemedi.' };
        const t = String(sorgu || '').trim();
        let formula = '';
        let name = t;
        let mono = 0;
        if (/^(?:[A-Z][a-z]?\d*)+$/.test(t) && Object.keys(A.parseFormula(t)).every((el) => A.ISO[el])) formula = t;
        else if (!t && current && !current.info.isMacro) {
          const p = current.entry.meta.props || {};
          formula = p.MolecularFormula || (current.info.hasH ? C.hillFormula(current.info.elements) : '');
          name = curName();
        }
        if (formula) mono = A.monoisotopic(A.parseFormula(formula));
        else {
          const d = await mwOf(t);
          name = d.name;
          mono = (await Engine.descriptors(d.input)).exactMass;
        }
        if (!(mono > 0)) return { hata: 'Monoizotopik kütle hesaplanamadı.' };
        const out = {
          madde: name, ...(formula ? { formul: formula } : {}), monoizotopik_kutle_Da: round(mono, 9),
          iyonlar: A.adducts(mono).map((a) => `${a.name} ${a.mz.toFixed(4)}`),
        };
        if (formula) {
          const pk = A.ionPattern(formula, 'M+H', { topN: 6 });
          if (pk.length) out.izotop_deseni_M_H = pk.map((x) => `${x.mz.toFixed(4)} (%${x.rel.toFixed(1)})`);
        }
        return out;
      },

      async depolama_uyumlulugu({ maddeler } = {}) {
        const S = M3D.Safety;
        if (!S) return { hata: 'Güvenlik verisi henüz yüklenmedi; birkaç saniye sonra yeniden deneyin.' };
        const list = (Array.isArray(maddeler) ? maddeler : String(maddeler || '').split(/[,;\n]/)).map((x) => String(x || '').trim()).filter(Boolean).slice(0, 20);
        if (!list.length && current && !current.info.isMacro) list.push('');
        if (list.length < 2) return { hata: 'Karşılaştırmak için en az iki madde yazın.' };
        const items = [];
        const missing = [];
        for (const q of list) {
          const c = await cidOf(q);
          const row = c && c.cid ? await safetyOf(c.cid) : null;
          if (!row) { missing.push(q || curName()); continue; }
          items.push({ name: c.name || q, cls: S.classesOf(row) });
        }
        const sorunlar = [];
        for (let i = 0; i < items.length; i++) {
          for (let j = i + 1; j < items.length; j++) {
            for (const a of items[i].cls) {
              for (const b of items[j].cls) {
                const m = S.incompat(a, b);
                if (m && !sorunlar.some((x) => x.ciftler === `${items[i].name} + ${items[j].name}` && x.neden === m.reason)) {
                  sorunlar.push({ ciftler: `${items[i].name} + ${items[j].name}`, onem: m.severity === 'high' ? 'yüksek' : m.severity === 'medium' ? 'orta' : 'düşük', neden: m.reason });
                }
              }
            }
          }
        }
        return {
          maddeler: items.map((x) => ({ madde: x.name, siniflar: x.cls.map((id) => S.className(id)) })),
          sonuc: sorunlar.length ? `${sorunlar.length} uyumsuzluk bulundu.` : items.length >= 2 ? 'Kayıtlı kurallara göre uyumsuzluk bulunmadı.' : 'Karşılaştırılacak yeterli kayıt yok.',
          uyumsuzluklar: sorunlar.slice(0, 20),
          ...(missing.length ? { kaydi_olmayan: missing } : {}),
        };
      },

      async gorunum_ayarla(a = {}) {
        if (!current) return { hata: 'Açık bir yapı yok.' };
        const patch = {};
        const bad = [];
        const pick = (val, map, field) => {
          const k = key(val);
          if (!k) return undefined;
          if (map[k] !== undefined) return map[k];
          bad.push(`${field}: "${val}"`);
          return undefined;
        };
        const rep = pick(a.gosterim, REP, 'gösterim');
        if (rep && !current.info.isMacro && /^(cartoon|cartoon-sc|trace)$/.test(rep)) bad.push('kurdele ve omurga izi yalnızca proteinler içindir');
        else if (rep) patch.rep = rep;
        const hex = /^#[0-9a-f]{6}$/i.test(String(a.renk || '').trim()) ? String(a.renk).trim() : '';
        if (hex) { patch.color = 'uniform'; patch.uniformColor = hex; } else {
          const col = pick(a.renk, COLOR, 'renk');
          if (col && !current.info.isMacro && !/^(element|spectrum)$/.test(col)) bad.push('bu renklendirme yalnızca proteinler içindir');
          else if (col) patch.color = col;
        }
        const surf = pick(a.yuzey, SURF, 'yüzey');
        if (surf) patch.surface = surf;
        const lab = pick(a.etiket, LABEL, 'etiket');
        if (lab && !(lab === 'residue' && !current.info.isMacro)) patch.labels = lab;
        const bg = pick(a.arka_plan, BG, 'arka plan');
        if (bg) patch.bg = bg;
        const h = pick(a.hidrojen, HYD, 'hidrojen');
        if (h !== undefined) patch.showH = h;
        if (Object.keys(patch).length) { setView(F2.view === '2d' || F2.view === '3d' || F2.view === 'split' ? F2.view : '3d'); update(patch); }
        return Object.keys(patch).length
          ? { uygulandi: Object.keys(patch).map((k) => ({ rep: 'gösterim', color: 'renk', uniformColor: 'tek renk', surface: 'yüzey', labels: 'etiket', bg: 'arka plan', showH: 'hidrojen' })[k]), ...(bad.length ? { uygulanamadi: bad } : {}) }
          : { hata: bad.length ? `Geçersiz değer — ${bad.join('; ')}` : 'Değiştirilecek bir ayar belirtilmedi.' };
      },

      async ekran_degistir({ ekran } = {}) {
        const v = SCREENS[key(ekran)];
        if (!v) return { hata: 'Ekran şunlardan biri olmalı: 3b, 2b, yan-yana, çizim, tablo, yerleştirme, serbest-enerji, admet, hesap, rapor, protokol.' };
        if ((v === '2d' || v === 'split') && (!current || current.info.isMacro)) return { hata: '2B formül yalnızca açık bir küçük molekül için çizilir.' };
        if (v === 'report') await showReports(M3D.Report && M3D.Report.count() ? 'latest' : 'gallery');
        else await setView(v);
        return { acildi: ekran };
      },

      async sahneye_ekle({ sorgu } = {}) {
        const t = String(sorgu || '').trim();
        if (!t) return { hata: 'Eklenecek molekülü belirtin.' };
        const before = viewer.overlays.length;
        const hadCurrent = !!current;
        const r = await resolveToCid(t);
        setView('3d');
        if (r) await addQuery(`cid:${r.cid}`, 'auto', r.label);
        else if (isSmiles(t)) await addQuery(`smiles:${t}`, 'smiles');
        else await addQuery(t, 'auto');
        if (!hadCurrent) return current ? { acildi: curName(), not: 'Açık yapı yoktu; molekül ana yapı olarak açıldı.' } : { hata: `"${t}" açılamadı.` };
        if (viewer.overlays.length <= before) return { hata: `"${t}" sahneye eklenemedi.` };
        return { eklendi: viewer.overlays[viewer.overlays.length - 1].label || t, sahnedekiler: [curName()].concat(viewer.overlays.map((o) => o.label || '')) };
      },

      async cakistir() {
        if (!current) return { hata: 'Açık bir yapı yok.' };
        if (!viewer.overlays.length) return { hata: 'Sahnede çakıştırılacak ikinci bir molekül yok; önce sahneye_ekle ile ekleyin.' };
        await alignScene();
        return { referans: curName(), sonuclar: viewer.overlays.map((o) => ({ molekul: o.label || '', sonuc: (sceneResults.get(o.id) || {}).text || 'sonuç yok' })) };
      },

      async gbf_olustur() {
        const row = await currentSafety();
        if (row.hata) return row;
        sdsChoiceFor(sdsModel(row), safeName());
        return { durum: 'GBF taslağı için biçim seçimi (PDF ya da Word) açıldı; kullanıcı seçince kaydedilecek.' };
      },

      async etiket_olustur() {
        const row = await currentSafety();
        if (row.hata) return row;
        const m = current.entry.meta;
        const structure = await moleculeSVG(current.entry, '');
        genLabel({ productName: m.label || m.title || 'Madde', identity: m.cid ? 'Bileşik no ' + m.cid : '', pics: row.pic || [], signal: M3D.Safety.signal(row.sig), h: row.h || [], p: row.p || [], structure }, safeName());
        return { durum: 'Etiket hazırlanıyor; kaydetme penceresi açılacak.' };
      },

      async disa_aktar({ bicim } = {}) {
        if (!current) return { hata: 'Açık bir yapı yok.' };
        const b = key(bicim);
        if (b === 'png' || b === 'gorsel' || b === 'resim') { saveImage(); return { durum: 'Görüntü kaydetme penceresi açıldı.' }; }
        if (b === 'pdf' || b === 'rapor') { exportPDF(); return { durum: 'Molekül raporu (PDF) hazırlanıyor; kaydetme penceresi açılacak.' }; }
        return { hata: 'Biçim "png" ya da "pdf" olmalı.' };
      },

      async proje_kaydet() {
        if (!current) return { hata: 'Kaydedilecek bir yapı yok.' };
        const ok = await saveProject(false);
        return ok === false ? { hata: 'Proje kaydedilmedi (iptal edildi ya da hata oluştu).' } : { kaydedildi: (project.name || defaultProjectName()).replace(/\.molview$/i, ''), belge_no: project.docNo || '' };
      },

      async proje_ac({ ad } = {}) {
        const q = key(ad);
        if (q.length < 2) return { hata: 'Açılacak projenin adını ya da belge numarasını yazın.' };
        if (!desktop || !desktop.workspace || !M3D.Workspace) return { hata: 'Çalışma alanı bu sürümde kullanılamıyor.' };
        let list = [];
        try { list = await desktop.workspace.list(); } catch { list = []; }
        if (!list.length) return { hata: 'Çalışma alanında proje yok ya da çalışma alanı seçilmedi.' };
        const fields = (r) => [r.name, r.docNo, r.meta && r.meta.substance, r.meta && r.meta.cas, r.meta && r.meta.code].map(key);
        const exact = list.filter((r) => fields(r).some((f) => f && f === q));
        const part = exact.length ? exact : list.filter((r) => fields(r).some((f) => f && f.includes(q)));
        if (!part.length) return { sonuc: `"${ad}" ile eşleşen proje bulunamadı.` };
        if (part.length > 1 && !exact.length) return { sonuc: 'Birden çok proje eşleşti; hangisi?', adaylar: part.slice(0, 8).map((r) => `${r.docNo ? `${r.docNo} · ` : ''}${r.name}`) };
        const rec = part[0];
        await M3D.Workspace.openById(rec.id);
        return { acildi: rec.name, belge_no: rec.docNo || '' };
      },

      async proje_bilgisi_guncelle(a = {}) {
        if (!current) return { hata: 'Açık bir proje yok.' };
        const meta = cloneMeta(project.meta);
        if (meta.status === 'onaylandı') return { hata: 'Proje onaylanmış; bilgileri değiştirilemez.' };
        const map = { madde: 'substance', cas: 'cas', kod: 'code', sorumlu: 'owner', aciklama: 'description' };
        const changed = [];
        for (const [k, f] of Object.entries(map)) {
          const v = String(a[k] ?? '').trim();
          if (v && v !== meta[f]) { meta[f] = v.slice(0, f === 'description' ? 2000 : 200); changed.push(k); }
        }
        const tags = String(a.etiketler ?? '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 20);
        if (tags.length) { meta.tags = tags; changed.push('etiketler'); }
        if (meta.cas && !/^\d{2,7}-\d{2}-\d$/.test(meta.cas)) return { hata: `"${meta.cas}" geçerli bir CAS numarası değil.` };
        if (!changed.length) return { hata: 'Değiştirilecek bir bilgi belirtilmedi.' };
        project.meta = meta;
        markDirty();
        return { guncellendi: changed, not: 'Değişiklik proje kaydedilince kalıcı olur.' };
      },

      async molekul_karsilastir({ maddeler } = {}) {
        const list = toList(maddeler).slice(0, 8);
        if (list.length < 2) return { hata: 'Karşılaştırmak için en az iki madde yazın.' };
        const rows = [];
        const missing = [];
        for (const q of list) {
          try {
            const t = await target(q);
            const d = await needEngine().descriptors(t.input);
            if (!d) { missing.push(q); continue; }
            const lip = (d.mw > 500 ? 1 : 0) + (d.logP > 5 ? 1 : 0) + (d.hbd > 5 ? 1 : 0) + (d.hba > 10 ? 1 : 0);
            rows.push({ madde: t.name, mol_kutlesi: d.mw, logP: d.logP, tpsa_A2: d.tpsa, h_verici: d.hbd, h_alici: d.hba, donebilen_bag: d.rotatable, halka: d.rings, lipinski_ihlal: `${lip}/4` });
          } catch { missing.push(q); }
        }
        if (!rows.length) return { hata: 'Maddelerin hiçbiri yerel kütüphanede bulunamadı.' };
        return { tablo: rows, ...(missing.length ? { bulunamayan: missing } : {}), not: 'Tablo olarak göster.' };
      },

      async derisim_cevir({ deger, kaynak_birim, hedef_birim, madde, yogunluk_g_mL } = {}) {
        const v = Number(deger);
        if (!Number.isFinite(v) || v < 0) return { hata: 'Değer sıfır ya da pozitif bir sayı olmalı.' };
        const from = UNIT[key(kaynak_birim)];
        const to = UNIT[key(hedef_birim)];
        if (!from || !to) return { hata: `Birim şunlardan biri olmalı: ${UNIT_NAMES}.` };
        const rho = Number(yogunluk_g_mL) > 0 ? Number(yogunluk_g_mL) : 1;
        let mw = null;
        let name = '';
        if (from.molar || to.molar) {
          if (!String(madde || '').trim()) return { hata: 'Molar birimler için madde adı gerekir (mol kütlesi).' };
          const t = await mwOf(madde);
          mw = t.mw;
          name = t.name;
        }
        const gL = from.toGL(v, mw, rho);
        const out = to.fromGL(gL, mw, rho);
        return {
          sonuc: `${v} ${from.label} = ${round(out, 5)} ${to.label}`,
          ...(name ? { madde: name, mol_kutlesi_g_mol: mw } : {}),
          ...(from.dens || to.dens ? { yogunluk_g_mL: rho, ...(Number(yogunluk_g_mL) > 0 ? {} : { not: 'Çözelti yoğunluğu verilmediği için 1 g/mL (seyreltik sulu çözelti) alındı.' }) } : {}),
        };
      },

      async kuantum_hesap() {
        if (!current) return { hata: 'Açık bir yapı yok.' };
        if (current.info.isMacro) return { hata: 'Kuantum hesap küçük moleküller içindir.' };
        if (!M3D.QM || !M3D.QM.available()) return { hata: 'Kuantum hesap motoru bu sürümde kullanılamıyor.' };
        const btn = document.querySelector('[data-qm]') || { disabled: false, textContent: '' };
        const r = await runQM(btn);
        if (!r || !r.ok) return { hata: (r && r.error) || 'Hesap tamamlanamadı.' };
        const f = (x, d) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);
        return {
          madde: curName(), yontem: 'yarı-ampirik (GFN2), geometri iyileştirildi',
          toplam_enerji_Eh: f(r.energy, 6), homo_eV: f(r.homo, 2), lumo_eV: f(r.lumo, 2), homo_lumo_araligi_eV: f(r.gap, 2), dipol_D: f(r.dipole, 2),
          not: 'Hesaplamalı tahmindir; kritik çalışmalarda üst düzey yöntemlerle doğrulanmalı.',
        };
      },

      // Hesap ekranı: Mol kurulumu doldurur; başlatma yalnızca kullanıcı isteyince (hesap_baslat)
      async hesap_kur({ is_turu, yontem, fonksiyonel, temel_set, dispersiyon, yuk, cokluk, sablon, cozucu, cozucu_modeli, sicaklik, ozellikler, hacim_verisi } = {}) {
        const ctl = M3D.calcCtl;
        const D = M3D.CalcData;
        if (!ctl || !D) return { hata: 'Hesap ekranı bu sürümde yüklenemedi.' };
        const norm = (x) => key(x).replace(/[()\s,-]/g, '');
        const patch = {};
        if (sablon) {
          const t = D.TEMPLATES.find((x) => norm(x.id) === norm(sablon) || norm(x.name) === norm(sablon));
          if (!t) return { hata: `Şablon bulunamadı. Hazır şablonlar: ${D.TEMPLATES.map((x) => x.name).join(', ')}.` };
          patch.template = t.id;
        }
        if (is_turu) {
          const jp = M3D.CalcGuide.jobFromText(is_turu);
          if (!jp) return { hata: `İş türü tanınmadı: ${is_turu}. Seçenekler: ${D.JOB_TYPES.map((x) => x.label).join(', ')}, UV-Vis, ECD, floresan, optik dönme, spin–yörünge eşleşmesi.` };
          Object.assign(patch, jp);
        }
        let xcFromMethod = null;
        if (yontem) {
          const k = norm(yontem);
          const m = D.METHODS.find((x) => norm(x.key) === k || norm(x.label) === k)
            || (/^(hartreefock|hf|rhf|uhf)$/.test(k) ? D.METHOD.hf : null);
          if (m) patch.method = m.key;
          else {
            const f = D.FUNCTIONALS.find((x) => norm(x.key) === k || norm(x.label) === k);
            if (!f) return { hata: `Yöntem tanınmadı: ${yontem}. Seçenekler: ${D.METHODS.map((x) => x.label).join(', ')} ya da bir DFT fonksiyoneli (ör. B3LYP).` };
            patch.method = 'dft';
            xcFromMethod = f.key;
          }
        }
        const xcName = fonksiyonel || xcFromMethod;
        if (xcName) {
          const f = D.FUNCTIONALS.find((x) => norm(x.key) === norm(xcName) || norm(x.label) === norm(xcName));
          if (!f) return { hata: `Fonksiyonel tanınmadı: ${xcName}. Örnekler: ${D.FUNCTIONALS.slice(0, 12).map((x) => x.label).join(', ')}.` };
          patch.xc = f.key;
          if (!patch.method) patch.method = 'dft';
        }
        if (temel_set) {
          const b = D.BASES.find((x) => norm(x.key) === norm(temel_set) || norm(x.label) === norm(temel_set));
          if (!b) return { hata: `Temel set tanınmadı: ${temel_set}. Örnekler: def2-SVP, def2-TZVP, 6-31G(d), cc-pVDZ.` };
          patch.basis = b.key;
        }
        if (dispersiyon) {
          const k = norm(dispersiyon);
          const d = /^(yok|none|hic)$/.test(k) ? 'none' : /^d4/.test(k) ? 'd4' : /^(d30|d3zero|d3sifir)/.test(k) ? 'd3zero' : /^d3/.test(k) ? 'd3bj' : null;
          if (!d) return { hata: 'Dispersiyon şunlardan biri olmalı: yok, D3(0), D3(BJ), D4.' };
          patch.disp = d;
        }
        if (yuk !== undefined && yuk !== null && yuk !== '') {
          const q = Math.round(Number(yuk));
          if (!Number.isFinite(q) || Math.abs(q) > 20) return { hata: 'Yük −20 ile +20 arasında bir tam sayı olmalı.' };
          patch.charge = q;
        }
        if (cokluk !== undefined && cokluk !== null && cokluk !== '') {
          const m = Math.round(Number(cokluk));
          if (!Number.isFinite(m) || m < 1 || m > 11) return { hata: 'Çokluk 1 ile 11 arasında bir tam sayı olmalı.' };
          patch.mult = m;
        }
        if (sicaklik !== undefined && sicaklik !== null && sicaklik !== '') {
          const T = Number(String(sicaklik).replace(',', '.'));
          if (!(T >= 1 && T <= 10000)) return { hata: 'Sıcaklık 1–10000 K aralığında olmalı.' };
          patch.temperature = T;
        }
        if (Array.isArray(ozellikler) && ozellikler.length) {
          const PK = { hirshfeld: 'hirshfeld', cm5: 'cm5', npa: 'npa', dogal: 'npa', nbo: 'npa', iao: 'iao', mk: 'mk', merzkollman: 'mk', chelpg: 'chelpg', resp: 'resp', mayer: 'mayer', wiberg: 'wiberg', ibo: 'ibo', lewis: 'ibo', cokkutup: 'multipoles', multipol: 'multipoles', kuadrupol: 'multipoles', hacim: 'volume', volume: 'volume', kavramsaldft: 'cdft', cdft: 'cdft', fukui: 'cdft', orbitalkarakteri: 'orbital_character' };
          const want = new Set(D.DEFAULT_PROPERTIES);
          const bad = [];
          for (const o of ozellikler) { const k = PK[norm(o)]; if (k) want.add(k); else bad.push(o); }
          if (bad.length) return { hata: `Özellik tanınmadı: ${bad.join(', ')}. Seçenekler: ${D.PROPERTIES.map((x) => x.label).join(', ')}.` };
          patch.props = [...want];
        }
        if (hacim_verisi) patch.cubes = /^(e|evet|yes|true|1)/i.test(String(hacim_verisi).trim());
        if (cozucu || cozucu_modeli) {
          const fam = M3D.CalcSetup.solventFamily(patch.method || ctl.getModel().method);
          const want = norm(cozucu_modeli || '');
          if (/^(yok|gaz|gazfazi|none|vakum)$/.test(want) || /^(yok|gaz|gazfazi|none|vakum)$/.test(norm(cozucu || ''))) patch.solvent = { model: 'none' };
          else {
            const models = D.SOLVENT_MODELS.filter((m) => m.key !== 'none' && m.families.includes(fam));
            const pref = { ab: 'smd', corr: 'smd', tb: 'alpb', ff: 'alpb', nddo: 'cosmo' }[fam];
            const m = want ? models.find((x) => norm(x.key) === want || norm(x.label) === want) : models.find((x) => x.key === pref) || models[0];
            if (!m) return { hata: `Bu yöntemle kullanılabilen çözücü modelleri: ${models.map((x) => x.label).join(', ') || 'yok'}.` };
            const sv = { model: m.key };
            if (cozucu) {
              const db = M3D.SOLVENTS;
              const q = norm(cozucu);
              const row = db && db.list.find((x) => norm(x.tr) === q || norm(x.en) === q || norm(x.key) === q);
              if (!row) return { hata: `Çözücü tanınmadı: ${cozucu}. Örnekler: su, metanol, asetonitril, DMSO, toluen, kloroform.` };
              sv.name = row.key;
            }
            patch.solvent = sv;
          }
        }
        await setView('calc');
        if (!ctl.molecule()) ctl.refreshMolecule(true);
        const v = ctl.setModel(patch);
        const md = ctl.getModel();
        const est = ctl.estimate();
        return {
          durum: 'Kurulum Hesap ekranında dolduruldu; hesap henüz başlatılmadı.',
          is_turu: (D.JOB[md.jobType] || {}).label || md.jobType,
          yontem: M3D.CalcSetup.methodLabel(md),
          yuk: md.charge, cokluk: md.mult,
          ortam: M3D.CalcSetup.solventOf(md) ? M3D.CalcSetup.solventLabel(M3D.CalcSetup.solventOf(md)) : 'gaz fazı',
          ...(M3D.CalcSetup.hasThermo(md.jobType) ? { sicaklik_K: md.temperature } : {}),
          molekul: ctl.molecule(),
          ...(v.errors.length ? { hatalar: v.errors.map((e) => e.msg) } : {}),
          ...(v.warnings.length ? { uyarilar: v.warnings.map((w) => w.msg) } : {}),
          ...(est ? { tahmini: M3D.CalcSetup.estimateText(est) } : {}),
          motor_hazir: ctl.engineReady(),
          not: 'Başlatmak için kullanıcının onayını al, sonra hesap_baslat çağır.',
        };
      },

      async hesap_rehberi({ amac } = {}) {
        const ctl = M3D.calcCtl;
        const D = M3D.CalcData;
        if (!ctl || !D || !M3D.CalcGuide) return { hata: 'Hesap ekranı bu sürümde yüklenemedi.' };
        if (!ctl.molecule()) ctl.refreshMolecule(false);
        const mol = ctl.molecule();
        const time = (t) => {
          const e = ctl.estimateTemplate ? ctl.estimateTemplate(t.id) : null;
          return e ? { tahmini_sure: M3D.QMUnits.duration(e.seconds) } : {};
        };
        const rows = M3D.CalcGuide.advise(amac);
        return {
          ...(mol ? { molekul: mol } : { not: 'Açık molekül yok; tahmini süre verilemedi.' }),
          oneriler: rows.map((r) => ({
            amac: r.amac, oneri: r.oneri,
            ...(r.sablonlar.length ? { sablonlar: r.sablonlar.map((id) => D.TEMPLATES.find((t) => t.id === id)).filter(Boolean).map((t) => ({ ad: t.name, duzey: t.desc, ...(rows.length <= 3 ? time(t) : {}) })) } : {}),
            ...(r.isler.length ? { is_turleri: r.isler.map((k) => D.JOB[k].label) } : {}),
          })),
          kullanim: 'Şablonu kurmak için hesap_kur (sablon alanı); başlatmayı kullanıcı onaylar.',
        };
      },

      async hesap_baslat({ yine_de } = {}) {
        const ctl = M3D.calcCtl;
        if (!ctl) return { hata: 'Hesap ekranı bu sürümde yüklenemedi.' };
        if (!desktop || !desktop.qm) return { hata: 'Hesap yalnızca masaüstü uygulamasında çalışır.' };
        await setView('calc');
        if (!ctl.molecule()) ctl.refreshMolecule(true);
        if (!ctl.molecule()) return { hata: 'Hesaplanacak molekül yok; önce bir molekül açın.' };
        if (!ctl.engineReady()) return { hata: 'Hesap motoru kurulu değil. Ayarlar › Hesap motorları bölümünden kurulabilir.' };
        const v = ctl.validation();
        if (v.errors.length) return { hata: v.errors.map((e) => e.msg).join(' ') };
        const r = await ctl.submit({ force: /^(evet|e|yes|true|1)$/i.test(String(yine_de ?? '').trim()) });
        if (!r) return { hata: 'Hesap başlatılamadı.' };
        if (r.duplicate) return { durum: 'Aynı molekül ve ayarla bir hesap zaten var; Hesap ekranında açmak ya da yine de başlatmak kullanıcıya soruldu.', kimlik: r.duplicate };
        return { durum: 'Hesap kuyruğa alındı; ilerleme Hesap ekranında canlı görünür.', kimlik: r.id };
      },

      async hesap_durumu() {
        if (!desktop || !desktop.qm) return { hata: 'Hesaplar yalnızca masaüstü uygulamasında çalışır.' };
        const list = await desktop.qm.list();
        if (!Array.isArray(list)) return { hata: 'Hesap listesi okunamadı.' };
        const st = M3D.CalcResults ? M3D.CalcResults.STATUS : {};
        const order = (r) => (['running', 'preparing', 'queued'].includes(r.status) ? 0 : 1);
        const rows = list.slice().sort((a, b) => order(a) - order(b) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).slice(0, 15);
        return {
          toplam: list.length,
          suren: list.filter((r) => r.status === 'running' || r.status === 'preparing').length,
          sirada: list.filter((r) => r.status === 'queued').length,
          hesaplar: rows.map((r) => ({
            kimlik: r.id, baslik: r.title || r.formula || '', yontem: r.label || '', is_turu: r.jobType || '',
            durum: (st[r.status] || {}).label || r.status, olusturuldu: r.createdAt || '',
            ...(r.error ? { hata: r.error.msg || r.error.code || String(r.error) } : {}),
          })),
        };
      },

      async hesap_sonucu({ id } = {}) {
        if (!desktop || !desktop.qm) return { hata: 'Hesaplar yalnızca masaüstü uygulamasında çalışır.' };
        let cid = String(id || '').trim();
        if (!cid) {
          const list = (await desktop.qm.list()) || [];
          const last = list.filter((r) => r.status === 'done').sort((a, b) => String(b.finishedAt || '').localeCompare(String(a.finishedAt || '')))[0];
          if (!last) return { hata: 'Bitmiş bir hesap yok.' };
          cid = last.id;
        }
        const rec = await desktop.qm.get(cid);
        if (!rec || rec.error || !rec.state) return { hata: (rec && rec.error) || 'Hesap bulunamadı.' };
        const R = M3D.CalcResults;
        const st = R.STATUS[rec.state.status] || {};
        const out = { kimlik: cid, baslik: rec.state.title || '', durum: st.label || rec.state.status };
        for (const [k, val] of R.extractInfo(rec)) out[k] = val;
        const vals = {};
        for (const r of R.extractSummary(rec)) vals[r.label] = r.kind === 'energy' ? `${r.value.toFixed(8)} Eh` : `${Number(r.value.toFixed(r.digits || 3))}${r.unit ? ` ${r.unit}` : ''}`;
        if (Object.keys(vals).length) out.sonuclar = vals;
        if (rec.state.error) out.hata_ayrintisi = rec.state.error.msg || rec.state.error.code || String(rec.state.error);
        out.not = 'Hesaplamalı sonuçtur; yöntem ve temel setin sınırları göz önünde tutulmalı.';
        return out;
      },

      async spektrum_goster({ tur, id } = {}) {
        const ctl = M3D.calcCtl;
        if (!ctl || !M3D.CalcVib) return { hata: 'Hesap ekranı bu sürümde yüklenemedi.' };
        if (!desktop || !desktop.qm) return { hata: 'Hesaplar yalnızca masaüstü uygulamasında çalışır.' };
        const V = M3D.CalcVib;
        let cid = String(id || '').trim();
        const what = String(tur || '').toLocaleLowerCase('tr');
        const elec = /nmr/.test(what) ? 'nmr' : /epr|esr/.test(what) ? 'epr' : /ecd|elektronik daire/.test(what) ? 'ecd' : /uv|görünür|soğurma|absor/.test(what) ? 'uvvis' : null;
        if (elec) return electronicSpectrum(elec, what, cid);
        if (!cid) {
          const list = ((await desktop.qm.list()) || []).filter((r) => r.status === 'done' && ['optfreq', 'freq', 'composite', 'vpt2', 'vibronic'].includes(r.jobType));
          const last = list.sort((a, b) => String(b.finishedAt || '').localeCompare(String(a.finishedAt || '')))[0];
          if (!last) return { hata: 'Frekans hesabı yapılmış bitmiş bir hesap yok. hesap_kur ile "iyileştirme + frekans" kurulabilir.' };
          cid = last.id;
        }
        const rec = await desktop.qm.get(cid);
        if (!rec || rec.error || !rec.state) return { hata: (rec && rec.error) || 'Hesap bulunamadı.' };
        const fd = V.extractFreq(rec);
        if (!fd) return { hata: 'Bu hesapta frekans sonucu yok.' };
        const kind = /\broa\b|raman optik/i.test(String(tur || '')) ? 'roa' : /raman/i.test(String(tur || '')) ? 'raman' : /vcd|dikroizm/i.test(String(tur || '')) ? 'vcd' : 'ir';
        if (kind === 'raman' && !fd.raman) return { hata: 'Bu hesapta Raman aktiviteleri yok; frekans ayarlarında "Raman" seçilerek yeniden hesaplanmalı.' };
        if (kind === 'vcd' && !fd.vcd) return { hata: 'Bu hesapta VCD yok; frekans ayarlarında "VCD" seçilerek yeniden hesaplanmalı (HF ya da DFT).' };
        if (kind === 'roa' && !fd.roa) return { hata: 'Bu hesapta ROA yok; frekans ayarlarında "ROA" seçilerek yeniden hesaplanmalı (HF ya da DFT).' };
        if (kind === 'ir' && !fd.ir) return { hata: 'Bu hesapta IR yoğunlukları yok.' };
        await setView('calc');
        await ctl.open(cid);
        ctl.results().showVib(kind);
        const hint = V.scaleHint(fd);
        const scale = (hint && hint.freq) || 1;
        const sticks = V.sticksFor(fd, kind, { scale }).sort((a, b) => Math.abs(b.y) - Math.abs(a.y)).slice(0, 10).sort((a, b) => b.x - a.x);
        const r1 = (x, d) => Number(x.toFixed(d));
        return {
          kimlik: cid, baslik: rec.state.title || '', tur: { ir: 'IR', raman: 'Raman', vcd: 'VCD', roa: 'ROA' }[kind],
          olcek: r1(scale, 4), birim: { ir: 'km/mol', raman: 'Å⁴/amu', vcd: 'R, 10⁻⁴⁴ esu²·cm² (işaret çizilen yapıya ait)', roa: 'geri saçılma, Iᴿ − Iᴸ, 10⁻⁴ Å⁴/amu (işaret çizilen yapıya ait)' }[kind],
          mod_sayisi: fd.freqs.length, sanal_frekans: fd.imaginary || 0,
          tepeler: sticks.map((p) => ({ dalga_sayisi_cm: r1(p.x, 1), siddet: r1(kind === 'vcd' ? fd.vcd[p.i] : p.y, 2), mod: p.i + 1 })),
          durum: 'Spektrum Hesap ekranının Titreşimler sekmesinde gösteriliyor.',
          not: 'Harmonik frekanslar ölçek çarpanıyla düzeltilmiştir; anharmonik etkiler ve çözücü kaymaları yaklaşık kalır.',
        };
      },

      async orbital_goster({ hangi, id } = {}) {
        const ctl = M3D.calcCtl;
        const EL = M3D.CalcElec;
        if (!ctl || !EL) return { hata: 'Hesap ekranı bu sürümde yüklenemedi.' };
        if (!desktop || !desktop.qm) return { hata: 'Hesaplar yalnızca masaüstü uygulamasında çalışır.' };
        // "HOMO-1", "lumo + 2", "beta HOMO", "β LUMO", "MO 7" → küp öğesi (homo-1, lumo+2, b:homo, mo:6)
        const raw = String(hangi || 'HOMO').trim().toLowerCase().replace(/−/g, '-').replace(/\s+/g, ' ');
        const spin = /^(β|beta|b)\b[: ]?/.test(raw) ? 'b' : /^(α|alfa|alpha|a)\b[: ]?/.test(raw) ? 'a' : '';
        const body = raw.replace(/^(β|beta|α|alfa|alpha|a|b)\b[: ]?/, '').replace(/\s/g, '');
        let item = null;
        let m = /^(homo|lumo)([+-]\d{1,3})?$/.exec(body);
        if (m) item = `${m[1]}${m[2] && Number(m[2]) !== 0 ? m[2] : ''}`;
        else if ((m = /^(?:mo|orbital)?(\d{1,5})$/.exec(body)) && Number(m[1]) >= 1) item = `mo:${Number(m[1]) - 1}`;
        if (!item) return { hata: 'Orbital tanınmadı. Örnekler: HOMO, LUMO, HOMO-1, LUMO+2, "beta HOMO", "MO 7".' };
        let cid = String(id || '').trim();
        let rec = null;
        if (cid) rec = await desktop.qm.get(cid);
        else {
          const list = ((await desktop.qm.list()) || []).filter((r) => r.status === 'done').sort((a, b) => String(b.finishedAt || '').localeCompare(String(a.finishedAt || '')));
          for (const r of list.slice(0, 12)) {
            const x = await desktop.qm.get(r.id).catch(() => null);
            const ed = x && x.state ? EL.extractElec(x) : null;
            if (ed && ed.hasOrbitals) { rec = x; cid = r.id; break; }
          }
          if (!rec) return { hata: 'Orbital enerjileri olan bitmiş bir hesap yok.' };
        }
        if (!rec || rec.error || !rec.state) return { hata: (rec && rec.error) || 'Hesap bulunamadı.' };
        const ed = EL.extractElec(rec);
        if (!ed || !ed.hasOrbitals) return { hata: 'Bu hesapta orbital enerjileri yok.' };
        if (ed.openShell) item = `${spin || 'a'}:${item}`; // kapalı kabukta α ve β aynıdır
        const at = EL.indexOfItem(ed.sets, item);
        if (!at) return { hata: `Bu hesapta ${String(hangi || 'HOMO')} yok (orbital sayısı ${ed.sets[0].eps.length}).` };
        await setView('calc');
        await ctl.open(cid);
        const r = await ctl.showOrbital(item);
        const set = at.set;
        const r1 = (x, d) => Number(Number(x).toFixed(d));
        const out = {
          kimlik: cid, baslik: rec.state.title || '', orbital: String(hangi || 'HOMO').toUpperCase(), indeks: at.i + 1,
          spin: ed.openShell ? (set.spin === 'b' ? 'β' : 'α') : 'kapalı kabuk',
          enerji_eV: r1(set.eps[at.i], 3), doluluk: r1(set.occ[at.i] || 0, 2),
        };
        if (set.homo >= 0 && set.lumo >= 0 && set.lumo < set.eps.length) out.homo_lumo_araligi_eV = r1(set.eps[set.lumo] - set.eps[set.homo], 3);
        const ch = set.character && set.character[String(at.i)];
        if (ch && Array.isArray(ch.atoms)) out.atom_katkilari = ch.atoms.slice(0, 4).map(([k, f]) => `${ed.symbols[k]}${k + 1} %${Math.round(100 * f)}`);
        out.yuzey = r && r.surface ? 'Orbital yüzeyi Hesap ekranında gösteriliyor.' : ed.abinit ? `Yüzey gösterilemedi${r && r.error ? `: ${r.error}` : ''}.` : 'Bu yöntemde yalnız enerji düzeyleri var (yüzey HF ve DFT hesaplarında üretilir).';
        out.not = 'Orbital enerjileri yönteme ve temel sete bağlıdır; Koopmans yaklaşımı iyonlaşma enerjisini yalnız kabaca verir.';
        return out;
      },

      async hesap_disa_aktar({ bicim, id } = {}) {
        const ctl = M3D.calcCtl;
        const X = M3D.QmExport;
        if (!ctl || !X) return { hata: 'Hesap ekranı bu sürümde yüklenemedi.' };
        const ALIAS = [
          [/^(gjf|com|gjc|girdi|harici)/, 'gjf'], [/^(xyz|kartezyen)/, 'xyz'], [/^(zmat|zmt|z-?matris)/, 'zmat'], [/^mol$|^mdl/, 'mol'], [/^(sdf|sd)$/, 'sdf'],
          [/^(pdb|ent)$/, 'pdb'], [/^(molden|orbital)/, 'molden'], [/^(fchk|fch|ara)/, 'fchk'], [/^wfn|^dalga/, 'wfn'], [/^(cube|cub|küp|kup|hacim)/, 'cube'], [/^(y[öo]r[üu]nge|traj)/, 'traj'],
        ];
        const raw = String(bicim || '').trim().toLowerCase().replace(/^\./, '');
        const hit = raw ? ALIAS.find(([re]) => re.test(raw)) : null;
        if (raw && !hit) return { hata: 'Biçim tanınmadı. Örnekler: gjf, xyz, zmat, mol, sdf, pdb, yörünge, molden, fchk, wfn, cube.' };
        await setView('calc');
        const cid = String(id || '').trim();
        if (cid) {
          if (!desktop || !desktop.qm) return { hata: 'Kimlikle açma yalnızca masaüstü uygulamasında çalışır.' };
          if (!(await ctl.open(cid))) return { hata: 'Hesap bulunamadı.' };
        }
        const r = await ctl.exportCurrent(hit ? hit[1] : '');
        if (r.error) return { hata: r.error };
        const cur = ctl.current();
        const lab = (k) => (k.startsWith('cube:') ? `Hacim verisi: ${k.slice(5)}` : X.LABEL[k] || k);
        const out = {
          kimlik: cur && cur.state ? cur.state.id : '', baslik: cur && cur.state ? cur.state.title || '' : '',
          secili: lab(r.selected), uygun_bicimler: r.formats.map(lab),
          durum: 'Dışa aktarma penceresi açıldı; kullanıcı önizlemeyi görüp Kaydet ile dosyayı seçer.',
        };
        if (hit && r.selected.split(':')[0] !== (hit[1] === 'cube' ? 'cube' : hit[1])) out.not = 'İstenen biçim bu hesapta üretilemiyor; ilk uygun biçim seçildi.';
        return out;
      },

      async tepkime_enerjisi({ girenler, urunler, molar_standart } = {}) {
        if (!M3D.CalcVib) return { hata: 'Hesap ekranı bu sürümde yüklenemedi.' };
        if (!desktop || !desktop.qm) return { hata: 'Hesaplar yalnızca masaüstü uygulamasında çalışır.' };
        const V = M3D.CalcVib;
        const U = M3D.QMUnits;
        const parse = (list) => (Array.isArray(list) ? list : String(list || '').split(/[+;]/)).map((x) => String(x || '').trim()).filter(Boolean).map((x) => {
          const m = x.match(/^(\d+(?:[.,]\d+)?)\s*[x×*]?\s*(\S+)$/);
          return m ? { coef: Number(m[1].replace(',', '.')), id: m[2] } : { coef: 1, id: x };
        });
        const rs = parse(girenler);
        const ps = parse(urunler);
        if (!rs.length || !ps.length) return { hata: 'En az bir giren ve bir ürün hesap kimliği gerekir (hesap_durumu kimlikleri verir).' };
        if (rs.length + ps.length > 12) return { hata: 'En çok 12 tür.' };
        const load = async (x) => {
          if (!/^c-[\w-]{1,80}$/.test(x.id)) return { ...x, err: `Geçersiz kimlik: ${x.id}` };
          const rec = await desktop.qm.get(x.id).catch(() => null);
          if (!rec || rec.error || !rec.state) return { ...x, err: `Hesap bulunamadı: ${x.id}` };
          if (rec.state.status !== 'done') return { ...x, err: `Hesap bitmemiş: ${x.id}` };
          const sp = V.speciesOf(rec);
          return sp ? { ...x, sp } : { ...x, err: `Hesapta enerji yok: ${x.id}` };
        };
        const R = await Promise.all(rs.map(load));
        const P = await Promise.all(ps.map(load));
        const bad = [...R, ...P].find((x) => x.err);
        if (bad) return { hata: bad.err };
        const out = V.reaction(R, P, { std1M: /^(evet|e|yes|true|1)$/i.test(String(molar_standart ?? '').trim()) });
        const kc = (x) => (x == null ? null : `${U.fmt(U.fromEh(x, 'kcal/mol'), 2)} kcal/mol`);
        const kj = (x) => (x == null ? null : `${U.fmt(U.fromEh(x, 'kJ/mol'), 1)} kJ/mol`);
        const co = (c) => (c === 1 ? '' : `${c} `);
        const eq = `${R.map((x) => co(x.coef) + (x.sp.formula || x.sp.title)).join(' + ')} → ${P.map((x) => co(x.coef) + (x.sp.formula || x.sp.title)).join(' + ')}`;
        return {
          denklem: eq,
          denklesmis: out.balance.ok,
          ...(out.balance.ok ? {} : { fark: out.balance.diff, yuk_farki: out.balance.charge }),
          dE: kc(out.dE), dE_kJ: kj(out.dE),
          ...(out.dE0K != null ? { dE0_0K: kc(out.dE0K) } : {}),
          ...(out.dH != null ? { dH: kc(out.dH), dH_kJ: kj(out.dH) } : {}),
          ...(out.dG != null ? { dG: kc(out.dG), dG_kJ: kj(out.dG) } : {}),
          ...(out.dHof != null ? { dH_olusum_isilarindan: `${U.fmt(out.dHof, 2)} kcal/mol` } : {}),
          ...(out.T ? { sicaklik_K: out.T } : {}),
          ...(out.warnings.length ? { uyarilar: out.warnings } : {}),
          not: 'Δ = Σ ürünler − Σ girenler. Hesaplamalı sonuçtur; bütün türler aynı yöntem ve ortamla hesaplanmalıdır.',
        };
      },

      async kristal_yapi() {
        if (!current || current.info.isMacro) return { hata: 'Açık bir küçük molekül yok.' };
        if (!M3D.COD) return { hata: 'Kristal yapı modülü yüklenemedi.' };
        const btn = document.querySelector('[data-crystal]') || { disabled: false, textContent: '' };
        const r = await runCrystal(btn);
        return r && r.ok ? { durum: 'Deneysel kristal yapısı yüklendi.', acik_yapi: curName() } : { hata: (r && r.error) || 'Kristal yapısı bulunamadı.' };
      },

      async protein_analiz({ ligand } = {}) {
        if (!current || !current.info.isMacro) return { hata: 'Açık bir protein yok.' };
        const P = M3D.Protein;
        const atoms = viewer.atoms || [];
        if (!P || !atoms.length) return { hata: 'Protein atomları okunamadı.' };
        const res = P.residues(atoms);
        const ch = P.chains(res);
        const ligs = P.ligandInstances(atoms);
        const pp = P.phiPsi(res);
        const rs = P.ramachandranSummary(pp);
        const out = {
          protein: curName(), zincirler: ch.slice(0, 12).map((c) => `${c.id || c.chain || '?'} (${(c.residues || c.res || []).length || c.length || ''} kalıntı)`),
          kalinti_sayisi: res.length,
          ligandlar: ligs.filter((l) => !l.ion).slice(0, 12).map((l) => `${l.resn} ${l.chain}${l.resi}`),
          iyonlar: [...new Set(ligs.filter((l) => l.ion).map((l) => l.resn))].slice(0, 10),
          ramachandran: rs,
          tuz_koprusu: P.saltBridges(atoms).length,
        };
        const want = key(ligand);
        const lig = (want && ligs.find((l) => key(l.resn) === want || key(`${l.resn}-${l.chain}${l.resi}`) === want || key(l.key) === want)) || ligs.find((l) => !l.ion);
        if (want && (!lig || key(lig.resn) !== want)) out.uyari = `"${ligand}" ligandı bulunamadı; ${lig ? lig.resn : 'hiçbir'} ligand kullanıldı.`;
        if (lig) {
          const rows = P.pocket(atoms, lig, { cutoff: 4.5 });
          out.cep = {
            ligand: `${lig.resn} ${lig.chain}${lig.resi}`, kalinti_sayisi: rows.length,
            kalintilar: rows.slice(0, 15).map((r) => `${r.resn}${r.resi}${r.chain ? `/${r.chain}` : ''} ${r.d.toFixed(1)} Å${r.types.length ? ` (${r.types.join(', ')})` : ''}`),
            h_bagi: rows.filter((r) => r.types.includes('H-bağı')).length,
          };
        }
        return out;
      },

      async tabloya_ekle({ maddeler } = {}) {
        const list = toList(maddeler).slice(0, 200);
        if (!list.length) return { hata: 'Tabloya eklenecek madde yok.' };
        setView('table');
        tableCtl.addFromText(list.join('\n'));
        setBusy(true, 'Tablo hesaplanıyor…');
        try { await tableCtl.compute(); } finally { setBusy(false); }
        const m = tableCtl.exportData('ozet') || {};
        const head = m.head || [];
        const keep = head.map((h, i) => [h, i]).filter(([h]) => /^(ad|madde|smiles|mol|logp|tpsa|qed|lipinski|ghs|h-?ba|hbd|hba)/i.test(h)).slice(0, 8);
        return {
          eklenen: list.length, tablodaki_satir: m.rows || 0,
          ornek: (m.body || []).slice(0, 10).map((row) => Object.fromEntries(keep.map(([h, i]) => [h, row[i]]))),
          not: 'Sonuçlar Tablo ekranında; oradan Excel/CSV/SDF olarak dışa aktarılabilir.',
        };
      },

      async karisim_gbf({ ad, bilesenler } = {}) {
        const r = await this.karisim_siniflandir({ bilesenler });
        if (r.hata) return r;
        const cls = await ensureMixRules();
        const comps = r.bilesenler.map((c) => ({ name: c.madde, percent: c.yuzde, h: c.h }));
        const name = String(ad || '').trim() || 'Karışım';
        sdsChoiceFor(sdsModelMix(name, comps, cls.classify(comps)), mixSlug(name));
        return { durum: 'Karışım GBF taslağı için biçim seçimi (PDF ya da Word) açıldı.', uyari_kelimesi: r.uyari_kelimesi, siniflar: r.siniflar, ...(r.kaydi_olmayan ? { kaydi_olmayan: r.kaydi_olmayan } : {}) };
      },

      async not_ekle({ metin } = {}) {
        const t = String(metin || '').trim();
        if (!t) return { hata: 'Eklenecek not metni boş.' };
        const stamp = new Date().toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' });
        notesEl.value = `${notesEl.value.replace(/\s+$/, '')}${notesEl.value.trim() ? '\n\n' : ''}[${stamp}] ${t.slice(0, 4000)}`;
        $('#notes-card').open = true;
        markDirty();
        return { durum: 'Not proje notlarına eklendi; proje kaydedilince kalıcı olur.' };
      },

      async rapor_olustur({ sablon } = {}) {
        if (!M3D.Report) return { hata: 'Rapor modülü yüklenemedi.' };
        const k = TPL[key(sablon)] || (key(sablon) ? null : 'blank');
        if (!k) return { hata: 'Şablon şunlardan biri olmalı: analiz, ar-ge, hesap, kalite-kontrol, mevzuat, boş.' };
        await showReports('gallery');
        await new Promise((r) => requestAnimationFrame(() => r()));
        const id = await M3D.Report.create(k);
        if (!id) return { hata: 'Rapor oluşturulamadı.' };
        const r = M3D.Report.list().slice(-1)[0];
        return { olusturuldu: r ? r.name : sablon, not: 'Rapor düzenleyicide açıldı; doldurulacak alanları kullanıcı tamamlar.' };
      },

      async rapor_alanlari() {
        if (!M3D.Report || !M3D.Report.fields) return { hata: 'Rapor modülü yüklenemedi.' };
        if (!M3D.Report.count()) return { sonuc: 'Projede rapor yok; önce rapor_olustur ile bir rapor açın.' };
        if (!M3D.Report.isEditing()) { await showReports('latest'); await new Promise((r) => requestAnimationFrame(() => r())); }
        const cur = M3D.Report.current();
        const list = M3D.Report.fields();
        if (!list.length) return { rapor: cur ? cur.name : '', sonuc: 'Bu raporda doldurulacak köşeli parantezli alan ya da boş bilgi hücresi yok.' };
        return { rapor: cur ? cur.name : '', alan_sayisi: list.length, alanlar: list.slice(0, 60), not: 'Doldurmak için rapor_alanlarini_doldur aracına {no, metin} listesi ver; bilinmeyen alanları atla.' };
      },

      async rapor_alanlarini_doldur({ alanlar } = {}) {
        if (!M3D.Report || !M3D.Report.fillFields) return { hata: 'Rapor modülü yüklenemedi.' };
        const list = Array.isArray(alanlar) ? alanlar.slice(0, 120) : [];
        if (!list.length) return { hata: 'Doldurulacak alan listesi boş.' };
        if (!M3D.Report.isEditing()) { await showReports('latest'); await new Promise((r) => requestAnimationFrame(() => r())); }
        const cur = M3D.Report.current();
        if (cur && cur.status && cur.status !== 'taslak') return { hata: 'Rapor taslak değil (incelemede ya da onaylı); alanlar değiştirilemez.' };
        const r = M3D.Report.fillFields(list);
        return { rapor: cur ? cur.name : '', doldurulan: r.filled, kalan: r.left, not: r.filled ? 'Değişiklikler düzenleyicide; kullanıcı gözden geçirip kaydeder.' : 'Hiçbir alan doldurulmadı (numaralar geçersiz ya da metinler boş).' };
      },

      async toplu_guvenlik({ maddeler } = {}) {
        const S = M3D.Safety;
        if (!S) return { hata: 'Güvenlik verisi henüz yüklenmedi; birkaç saniye sonra yeniden deneyin.' };
        const list = toList(maddeler).slice(0, 30);
        if (!list.length) return { hata: 'Madde listesi boş.' };
        const rows = [];
        const missing = [];
        for (const q of list) {
          const c = await cidOf(q);
          const row = c && c.cid ? await safetyOf(c.cid) : null;
          if (!row) { missing.push(q); continue; }
          const flags = [row.svhc ? 'SVHC' : '', row.rest ? 'Ek XVII' : '', (row.h || []).some((h) => /^H3[456]0/.test(h)) ? 'KMÜT' : ''].filter(Boolean);
          rows.push({
            madde: c.name || q,
            uyari: S.signal(row.sig) || 'yok',
            isaretler: (row.pic || []).join(' ') || '—',
            h: (row.h || []).slice(0, 12).join(' ') || '—',
            ...(flags.length ? { dikkat: flags.join(', ') } : {}),
            ...(row.un ? { un: `UN ${row.un}` } : {}),
          });
        }
        const tehlike = rows.filter((r) => r.uyari === 'Tehlike').length;
        return {
          madde_sayisi: list.length, kaydi_bulunan: rows.length, tehlike_uyarili: tehlike,
          ozet: rows,
          ...(missing.length ? { kaydi_olmayan: missing } : {}),
          not: 'Ayrıntı için guvenlik_bilgisi, birlikte depolama için depolama_uyumlulugu kullanılabilir.',
        };
      },

      async ozellige_gore_ara(a = {}) {
        const crit = { mwMin: a.kutle_min, mwMax: a.kutle_max, logpMin: a.logp_min, logpMax: a.logp_max, tpsaMax: a.tpsa_max, hbdMax: a.hbd_max, hbaMax: a.hba_max };
        const num = (v) => v !== '' && v != null && Number.isFinite(Number(v));
        const sub0 = String(a.alt_yapi || '').trim();
        if (!Object.values(crit).some(num) && !sub0) return { hata: 'En az bir ölçüt verin (kütle, logP, TPSA, H-bağı sayıları ya da alt yapı).' };
        const sub = sub0 ? (GROUPS.get(key(sub0)) || GROUPS.get(key(sub0).replace(/-(grubu|halkasi)$/, '')) || sub0) : '';
        setBusy(true, 'Kütüphane taranıyor…');
        let r;
        try { r = await needEngine().propSearch(crit, { sub, max: Math.max(1, Math.min(25, Number(a.en_fazla) || 12)) }); } finally { setBusy(false); }
        const used = [
          num(a.kutle_min) || num(a.kutle_max) ? `kütle ${num(a.kutle_min) ? a.kutle_min : '…'}–${num(a.kutle_max) ? a.kutle_max : '…'} g/mol` : '',
          num(a.logp_min) || num(a.logp_max) ? `logP ${num(a.logp_min) ? a.logp_min : '…'}–${num(a.logp_max) ? a.logp_max : '…'}` : '',
          num(a.tpsa_max) ? `TPSA ≤ ${a.tpsa_max} Å²` : '', num(a.hbd_max) ? `H-verici ≤ ${a.hbd_max}` : '', num(a.hba_max) ? `H-alıcı ≤ ${a.hba_max}` : '',
          sub0 ? `alt yapı: ${sub0}` : '',
        ].filter(Boolean);
        return {
          olcutler: used, taranan: r.size, eslesen: r.total,
          sonuclar: await Promise.all(r.hits.map(async (h) => ({ ad: await libName(h.key), kutle: h.mw, logP: h.logP, tpsa: h.tpsa, hbd: h.hbd, hba: h.hba }))),
          ...(r.total ? {} : { sonuc: 'Ölçütlere uyan molekül yok; aralıkları genişletmeyi deneyin.' }),
          not: 'Temel kütüphanede tarandı; sonuçlar kütleye göre artan sırada.',
        };
      },

      async calisma_alani_ozeti({ gun } = {}) {
        if (!desktop || !desktop.workspace) return { hata: 'Çalışma alanı bu sürümde kullanılamıyor.' };
        let list = [];
        try { list = await desktop.workspace.list(); } catch { list = []; }
        if (!list.length) return { sonuc: 'Çalışma alanında proje yok ya da çalışma alanı seçilmedi.' };
        const days = Math.max(1, Math.min(365, Math.round(Number(gun) || 7)));
        const since = Date.now() - days * 864e5;
        const t = (r) => new Date(r.modified || 0).getTime() || 0;
        const st = (r) => (r.meta && r.meta.status) || 'taslak';
        const label = { taslak: 'taslak', incelemede: 'incelemede', onaylandı: 'onaylandı', arşiv: 'arşiv' };
        const counts = {};
        for (const r of list) counts[label[st(r)] || st(r)] = (counts[label[st(r)] || st(r)] || 0) + 1;
        const line = (r) => `${r.docNo ? `${r.docNo} · ` : ''}${r.name}${r.folder ? ` (${r.folder})` : ''}`;
        const recent = list.filter((r) => t(r) >= since).sort((a, b) => t(b) - t(a));
        const review = list.filter((r) => st(r) === 'incelemede');
        const day = (r) => new Date(t(r)).toLocaleDateString('tr-TR');
        return {
          toplam_proje: list.length,
          durumlar: counts,
          toplam_rapor: list.reduce((s, r) => s + (r.reportCount || 0), 0),
          [`son_${days}_gunde_degisen`]: recent.length,
          son_degisenler: recent.slice(0, 15).map((r) => `${line(r)} — ${day(r)}${r.reportCount ? `, ${r.reportCount} rapor` : ''}`),
          ...(review.length ? { incelemede_bekleyen: review.slice(0, 15).map(line) } : {}),
          raporsuz_proje: list.filter((r) => !r.reportCount).length,
        };
      },

      // Laboratuvar protokolleri (Protokoller ekranı)
      async protokol_oku({ ad } = {}) {
        const P = M3D.Protocols;
        const C = M3D.ProtocolCore;
        if (!P || !C) return { hata: 'Protokol modülü yüklenemedi.' };
        const cat = (k) => (C.CATEGORIES[k] || C.CATEGORIES.other).tr;
        const q = String(ad || '').trim();
        if (!q) {
          const l = await P.list();
          if (!l.length) return { sonuc: 'Kayıtlı protokol yok.' };
          return {
            toplam: l.length,
            protokoller: l.slice(0, 40).map((x) => `${x.title} — ${cat(x.category)}, ${x.steps} adım${x.finished ? ', tamamlandı' : x.done ? `, ${x.done}/${x.steps} adım yapıldı${x.running ? ' (çalışıyor)' : ''}` : ''}`),
          };
        }
        const p = await P.find(q);
        if (!p) return { hata: `"${q}" adlı protokol bulunamadı.`, mevcut: (await P.list()).slice(0, 20).map((x) => x.title) };
        const run = await P.run(p.id);
        const pr = C.progress(p, run);
        const cut = (t, n) => (t.length > n ? `${t.slice(0, n)}…` : t);
        return {
          ad: p.title,
          kategori: cat(p.category),
          ...(p.description ? { aciklama: cut(p.description, 600) } : {}),
          ...(p.materials.length ? { malzemeler: p.materials.slice(0, 40) } : {}),
          adimlar: C.runOrder(p).slice(0, 60).map((st, i) => {
            const desc = st.description && st.description !== st.title ? `: ${cut(st.description, 300)}` : '';
            const tm = st.blocks.filter((b) => b.kind === 'timer').map((b) => C.durationText(b.seconds, 'tr'));
            const ca = st.blocks.filter((b) => b.kind === 'caution' && b.body).map((b) => cut(b.body, 200));
            return `${i + 1}. ${st.title}${desc}${tm.length ? ` [süre: ${tm.join(', ')}]` : ''}${ca.length ? ` (Dikkat: ${ca.join(' ')})` : ''}${run.done.includes(st.id) ? ' ✓' : ''}`;
          }),
          ilerleme: pr.finished ? 'tamamlandı' : pr.started ? `${pr.done}/${pr.total} adım yapıldı` : 'çalıştırılmadı',
        };
      },
      async protokol_ac({ ad, calistir } = {}) {
        const P = M3D.Protocols;
        if (!P) return { hata: 'Protokol modülü yüklenemedi.' };
        const q = String(ad || '').trim();
        if (!q) { await P.open(null); return { acildi: 'Protokoller ekranı' }; }
        const p = await P.find(q);
        if (!p) return { hata: `"${q}" adlı protokol bulunamadı.`, mevcut: (await P.list()).slice(0, 20).map((x) => x.title) };
        const run = /^(evet|e|yes|true|1|başlat|baslat|çalıştır|calistir)$/i.test(String(calistir || '').trim());
        await P.open(p.id, { run });
        return { acildi: p.title, adim_sayisi: p.steps.length, ...(run ? { calisma: 'başlatıldı; zamanlayıcılar adımlarda' } : {}) };
      },
      async protokol_olustur({ baslik, aciklama, kategori, malzemeler, adimlar } = {}) {
        const P = M3D.Protocols;
        const C = M3D.ProtocolCore;
        if (!P || !C) return { hata: 'Protokol modülü yüklenemedi.' };
        const title = String(baslik || '').trim().slice(0, 200);
        if (!title) return { hata: 'Protokol başlığı gerekli.' };
        const nk = (t) => String(t || '').toLocaleLowerCase('tr').trim();
        const ck = Object.keys(C.CATEGORIES).find((k) => [k, C.CATEGORIES[k].tr, C.CATEGORIES[k].en].some((x) => nk(x) === nk(kategori) || (nk(kategori) && nk(x).startsWith(nk(kategori))))) || 'other';
        const steps = (Array.isArray(adimlar) ? adimlar : []).slice(0, 60).map((a) => {
          const o = typeof a === 'string' ? { baslik: a } : a && typeof a === 'object' ? a : {};
          const desc = String(o.aciklama || '').trim();
          const head = String(o.baslik || '').trim() || desc.split(/[,.;:]/)[0].trim().slice(0, 60);
          if (!head && !desc) return null;
          const st = C.makeStep(head, desc);
          const min = parseFloat(String(o.sure_dk == null ? '' : o.sure_dk).replace(',', '.'));
          if (Number.isFinite(min) && min > 0) st.blocks.push({ ...C.makeBlock('timer', 'Süre'), seconds: Math.max(1, Math.min(10080 * 60, Math.round(min * 60))) });
          const dk = String(o.dikkat || '').trim();
          if (dk) st.blocks.push({ ...C.makeBlock('caution', 'Dikkat'), body: dk.slice(0, 4000) });
          return st;
        }).filter(Boolean);
        if (!steps.length) return { hata: 'En az bir adım gerekli.' };
        const mats = (Array.isArray(malzemeler) ? malzemeler : String(malzemeler || '').split(/\n|;/)).map((m) => String(m || '').trim()).filter(Boolean).slice(0, 100);
        const id = await P.create({ title, description: String(aciklama || '').trim().slice(0, 4000), category: ck, materials: mats, steps });
        await P.open(id);
        return { olusturuldu: title, adim_sayisi: steps.length, sureli_adim: steps.filter((x) => x.blocks.some((b) => b.kind === 'timer')).length, not: 'Protokoller ekranında açıldı; kullanıcı düzenleyip çalıştırabilir.' };
      },
      // Var olan protokolü yeniden yaz (ölçekleme, iyileştirme). Boş alan = değiştirme. Eşleşen adımların kimliği,
      // ek blokları (tablo, madde, bağlantı…) ve çalıştırma işaretleri korunur; değişiklik geri alınabilir.
      async protokol_duzenle({ ad, baslik, aciklama, kategori, malzemeler, adimlar } = {}) {
        const C = M3D.ProtocolCore;
        const f = await prFind(ad);
        if (f.hata) return f;
        const newSteps = (Array.isArray(adimlar) ? adimlar : []).slice(0, 80).map(prStepIn).filter(Boolean);
        const mats = prMats(malzemeler);
        const title = String(baslik || '').trim().slice(0, 200);
        const desc = String(aciklama || '').trim().slice(0, 4000);
        if (!newSteps.length && !mats.length && !title && !desc && !String(kategori || '').trim()) return { hata: 'Değiştirilecek bir şey verilmedi.' };
        const stats = { eklenen: 0, degisen: 0, cikarilan: 0 };
        const p = await M3D.Protocols.molEdit(f.p.id, (w) => {
          const changed = [];
          if (title) w.title = title;
          if (desc) w.description = desc;
          if (String(kategori || '').trim()) w.category = prCat(C, kategori, w.category);
          if (mats.length) w.materials = mats;
          if (newSteps.length) {
            const old = C.runOrder(w);
            const used = new Set();
            const out = newSteps.map((x, i) => {
              let o = old.find((s) => !used.has(s.id) && prNk(s.title) === prNk(x.head));
              if (!o && old.length === newSteps.length && !used.has(old[i].id)) o = old[i];
              if (!o) { const st = prNewStep(C, x); stats.eklenen++; changed.push(st.id); return st; }
              used.add(o.id);
              const st = { ...o, title: x.head || o.title, description: x.desc || (x.head && x.head !== o.title ? '' : o.description), blocks: o.blocks.slice() };
              let diff = st.title !== o.title || st.description !== o.description;
              if (x.sec) {
                const t = st.blocks.find((b) => b.kind === 'timer');
                if (t && t.seconds !== x.sec) { st.blocks[st.blocks.indexOf(t)] = { ...t, seconds: x.sec }; changed.push(t.id); diff = true; }
                else if (!t) { const nb = { ...C.makeBlock('timer', 'Süre'), seconds: x.sec }; st.blocks.push(nb); changed.push(nb.id); diff = true; }
              }
              if (x.dikkat) {
                const c = st.blocks.find((b) => b.kind === 'caution');
                if (c && c.body !== x.dikkat) { st.blocks[st.blocks.indexOf(c)] = { ...c, body: x.dikkat }; changed.push(c.id); diff = true; }
                else if (!c) { const nb = { ...C.makeBlock('caution', 'Dikkat'), body: x.dikkat }; st.blocks.push(nb); changed.push(nb.id); diff = true; }
              }
              if (diff) { stats.degisen++; changed.push(st.id); }
              return st;
            });
            stats.cikarilan = old.filter((s) => !used.has(s.id)).length;
            // Eşleşen adım bölümünde kalır; yeni adım kendinden önceki adımın bölümüne girer
            let g = null;
            w.steps = out.map((st) => { if (old.some((o) => o.id === st.id)) g = st.groupId; else st.groupId = g; return st; });
          }
          return { changed };
        }, () => (newSteps.length ? `${stats.degisen} adım değişti, ${stats.eklenen} eklendi, ${stats.cikarilan} çıkarıldı` : 'protokol bilgileri güncellendi'));
        if (!p) return { hata: 'Protokol güncellenemedi.' };
        if (M3D.Protocols.current && M3D.Protocols.current() !== p.title) await M3D.Protocols.open(p.id);
        return { guncellendi: p.title, adim_sayisi: p.steps.length, ...(newSteps.length ? stats : {}), ...(mats.length ? { malzeme: mats.length } : {}), not: 'Kullanıcı ekrandaki "Geri al" ile değişikliği geri alabilir.' };
      },
      // Belirli adımlara dikkat notu ekle (güvenlik denetimi); aynı metin zaten varsa eklenmez
      async protokol_dikkat_ekle({ ad, uyarilar } = {}) {
        const C = M3D.ProtocolCore;
        const f = await prFind(ad);
        if (f.hata) return f;
        const list = (Array.isArray(uyarilar) ? uyarilar : []).slice(0, 30)
          .map((u) => (u && typeof u === 'object' ? { no: parseInt(String(u.adim_no == null ? '' : u.adim_no), 10), metin: String(u.metin || '').trim().slice(0, 2000) } : null))
          .filter((u) => u && u.metin);
        if (!list.length) return { hata: 'Eklenecek uyarı yok (adim_no ve metin gerekli).' };
        const order = C.runOrder(f.p);
        const added = [];
        const skipped = [];
        const p = await M3D.Protocols.molEdit(f.p.id, (w) => {
          const changed = [];
          const ord = C.runOrder(w);
          for (const u of list) {
            const st = ord[(Number.isFinite(u.no) ? u.no : 0) - 1];
            if (!st) { skipped.push(`${u.no || '?'}: geçersiz adım numarası (1–${ord.length})`); continue; }
            if (st.blocks.some((b) => b.kind === 'caution' && prNk(b.body).includes(prNk(u.metin)))) { skipped.push(`${u.no}: bu uyarı zaten var`); continue; }
            const nb = { ...C.makeBlock('caution', 'Dikkat'), body: u.metin };
            st.blocks.push(nb);
            changed.push(nb.id);
            added.push(`${u.no}. ${st.title}: ${u.metin}`);
          }
          return { changed };
        }, () => `${added.length} güvenlik uyarısı eklendi`);
        if (!p) return { hata: 'Protokol güncellenemedi.' };
        if (!added.length) return { eklenen: 0, ...(skipped.length ? { atlanan: skipped } : {}), adim_sayisi: order.length };
        if (M3D.Protocols.current && M3D.Protocols.current() !== p.title) await M3D.Protocols.open(p.id);
        return { protokol: p.title, eklenen: added.length, eklenenler: added, ...(skipped.length ? { atlanan: skipped } : {}), not: 'Uyarılar ilgili adımlara eklendi; kullanıcı "Geri al" ile kaldırabilir.' };
      },
      // Uygulama kaydı: adım başına tamamlanma saati, geçen süre, planlanan süre, gözlemler ve sapmalar
      async protokol_kaydi({ ad } = {}) {
        const C = M3D.ProtocolCore;
        const f = await prFind(ad);
        if (f.hata) return f;
        const p = f.p;
        const run = await M3D.Protocols.run(p.id);
        if (run.startedAt == null && !run.done.length) return { hata: `"${p.title}" henüz çalıştırılmadı; kayıt yok.` };
        const hm = (t) => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
        const mins = (ms) => Math.round(ms / 6000) / 10;
        const order = C.runOrder(p);
        let prev = run.startedAt;
        const sapmalar = [];
        const adimlar = order.map((s, i) => {
          const planned = s.blocks.filter((b) => b.kind === 'timer').reduce((a, b) => a + (b.seconds || 0), 0);
          const at = run.doneAt[s.id];
          const row = { no: i + 1, adim: s.title };
          if (at) {
            row.tamamlandi = hm(at);
            if (prev != null && at >= prev) {
              const took = at - prev;
              row.gecen_dk = mins(took);
              if (planned) {
                row.planlanan_dk = mins(planned * 1000);
                if (took > planned * 1000 * 1.5 + 120000) sapmalar.push(`${i + 1}. ${s.title}: planlanan ${row.planlanan_dk} dk, geçen ${row.gecen_dk} dk`);
                else if (took < planned * 1000 * 0.5 - 30000) sapmalar.push(`${i + 1}. ${s.title}: planlanan ${row.planlanan_dk} dk, yalnızca ${row.gecen_dk} dk sürdü (bekleme kısa tutulmuş olabilir)`);
              }
            }
            prev = at;
          } else {
            row.tamamlandi = 'hayır';
            if (planned) row.planlanan_dk = mins(planned * 1000);
          }
          const notes = (run.notes[s.id] || []).map((n) => `${hm(n.t)} ${n.text}`);
          if (notes.length) row.gozlemler = notes;
          return row;
        });
        const pr = C.progress(p, run);
        return {
          protokol: p.title,
          durum: pr.finished ? 'tamamlandı' : `${pr.done}/${pr.total} adım tamamlandı${pr.running ? ' (çalışıyor)' : ''}`,
          ...(run.startedAt ? { baslangic: new Date(run.startedAt).toLocaleString('tr-TR') } : {}),
          ...(run.finishedAt ? { bitis: new Date(run.finishedAt).toLocaleString('tr-TR') } : {}),
          calisma_suresi: C.clock(C.runElapsed(run, Date.now()) / 1000),
          adimlar,
          ...(sapmalar.length ? { sapmalar } : {}),
          not: 'Adım süreleri bir önceki adımın tamamlanmasından ölçülür; duraklatmalar dahildir.',
        };
      },


      /* ---------- Bütün ekranlar: yetki listesi, ADMET, yerleştirme, serbest enerji, diyagram ---------- */

      /** Asistanın kendi yetkilerini okuması: hangi ekranda ne yapabilir, hangi sınırla. */
      async neler_yapabilirim({ ekran } = {}) {
        const C = M3D.AssistCaps;
        if (!C) return { hata: 'Yetki listesi yüklenemedi.' };
        const s = C.summary();
        const q = key(ekran || '');
        if (q) {
          const g = s.ekranlar.filter((x) => key(x.ekran).includes(q) || key(x.konu).includes(q));
          if (g.length) return { ekranlar: g, kurallar: s.kurallar };
        }
        return s;
      },

      /** ADMET çalışma ekranı: bütün uç noktaları açık molekül (ya da verilen yapı) için hesaplar. */
      async admet_calisma({ sorgu, ph } = {}) {
        const ctl = M3D.admetCtl;
        if (!ctl) return { hata: 'ADMET ekranı bu sürümde yüklenemedi.' };
        const t = String(sorgu || '').trim();
        if (t && key(t) !== key(curName())) {
          const r = await resolveToCid(t);
          if (r) await loadQuery(`cid:${r.cid}`, 'auto', r.label);
          else if (isSmiles(t)) await loadQuery(`smiles:${t}`, 'smiles');
          else await loadQuery(t, 'auto');
          if (!current) return { hata: `"${t}" açılamadı.` };
        }
        if (!current) return { hata: 'Önce bir molekül açın.' };
        if (current.info.isMacro) return { hata: 'ADMET ekranı küçük moleküller içindir; açık yapı bir biyomolekül.' };
        const p = Number(ph);
        if (Number.isFinite(p) && p >= 0 && p <= 14) ctl.state.ph = p;
        setView('admet');
        await ctl.run();
        const R = ctl.result();
        if (!R) return { hata: ctl.state.error || 'ADMET hesaplanamadı.' };
        const CAT = new Map((M3D.AdmetEndpoints.CATS || []).map((c) => [c.id, c.name]));
        const cats = new Map();
        for (const row of R.rows) {
          const id = CAT.get(row.cat) || row.cat || 'diğer';
          const c = cats.get(id) || { hesaplanan: 0, hesaplanmayan: 0, dikkat: [] };
          if (row.status === 'none') c.hesaplanmayan++;
          else {
            c.hesaplanan++;
            const v = row.text || (row.value != null ? `${row.value}${row.unit ? ` ${row.unit}` : ''}` : '');
            if ((row.flag === 'bad' || row.flag === 'warn') && v) c.dikkat.push(`${row.name}: ${v}`);
          }
          cats.set(id, c);
        }
        const RN = { lipinski: 'Lipinski', veber: 'Veber', egan: 'Egan', ghose: 'Ghose', muegge: 'Muegge', ro3: 'Üç kuralı' };
        const F = M3D.AdmetCore.filters(M3D.AdmetCore.ruleValues(ctl.state.facts));
        return {
          madde: ctl.state.name || '',
          ph: ctl.state.ph,
          uc_noktalar: `${R.counts.computed} hesaplandı, ${R.counts.none} hesaplanmadı (toplam ${R.rows.length})`,
          bolumler: Object.fromEntries([...cats].map(([k2, v]) => [k2, `${v.hesaplanan} hesaplandı${v.hesaplanmayan ? `, ${v.hesaplanmayan} hesaplanmadı` : ''}${v.dikkat.length ? ` · dikkat: ${v.dikkat.slice(0, 4).join('; ')}` : ''}`])),
          kural_suzgecleri: Object.entries(RN).map(([id, nm]) => {
            const r = F[id];
            if (!r) return `${nm}: hesaplanmadı`;
            const u = r.unknown.length ? ` · ${r.unknown.length} ölçüt hesaplanmadı` : '';
            return `${nm}: ${r.ok == null ? 'belirsiz' : r.ok ? 'geçti' : `${r.n} ihlal (${r.viol.join(', ')})`}${u}`;
          }),
          uyarilar: (R.warnings || []).map((w) => (typeof w === 'string' ? w : w.text || '')).filter(Boolean),
          not: 'Değerler hesaplamalı kestirimdir; deneysel ölçüm değildir. Yöntemi olmayan uç noktalar "hesaplanmadı" olarak döner, değer uydurulmaz. Ayrıntı ve model kartları ADMET ekranında açıktır.',
        };
      },

      /** Toplu ADMET taraması: satır başına bir yapı (ad ve SMILES). */
      async admet_toplu({ liste } = {}) {
        const ctl = M3D.admetCtl;
        if (!ctl) return { hata: 'ADMET ekranı bu sürümde yüklenemedi.' };
        const text = Array.isArray(liste) ? liste.join('\n') : String(liste || '').trim();
        if (!text) return { hata: 'Taranacak yapı listesi verin (her satırda bir SMILES ya da ad).' };
        const items = ctl.parseList(text);
        if (!items.length) return { hata: 'Listede okunabilir yapı yok.' };
        if (items.length > 60) return { hata: `Tek seferde en çok 60 yapı taranır; listede ${items.length} var.` };
        setView('admet');
        ctl.state.batch.text = text;
        ctl.state.tab = 'batch';
        await ctl.runBatch();
        const rows = ctl.state.batch.rows;
        const cell = (r, id) => (r.cells[id] && r.cells[id].v != null ? r.cells[id].v : null);
        return {
          taranan: rows.length,
          basarisiz: rows.filter((r) => !r.ok).length,
          satirlar: rows.slice(0, 60).map((r) => (r.ok ? {
            ad: r.name, formul: r.formula,
            kutle: cell(r, 'mw'), logp: cell(r, 'logp'), tpsa: cell(r, 'tpsa'),
            hesaplanan: r.counts ? r.counts.computed : null,
            dikkat: Object.entries(r.cells).filter(([, c]) => c && c.flag === 'bad').map(([k2]) => k2),
          } : { ad: r.name, hata: r.error })),
          not: 'Toplu tarama da kestirimdir; eşiği olmayan uç noktalar renklendirilmez. Tam liste ADMET ekranındaki Toplu sekmesinde, CSV olarak dışa aktarılabilir.',
        };
      },

      /** Yerleştirme: ekranı açar, proteini ve ligandı hazırlar, cep ve arama kutusunu seçer. */
      async yerlestirme_kur({ protein, ligand, ph } = {}) {
        const ctl = M3D.dockCtl;
        if (!ctl) return { hata: 'Yerleştirme ekranı bu sürümde yüklenemedi.' };
        const p = String(protein || '').trim();
        if (p) {
          await loadQuery(p, 'auto');
          if (!current || !current.info.isMacro) return { hata: `"${p}" bir protein olarak açılamadı.` };
        }
        if (!current) return { hata: 'Önce bir protein açın ya da protein kodunu verin.' };
        if (!current.info.isMacro) return { hata: 'Açık yapı protein değil; yerleştirme için önce bir protein açın.' };
        setView('dock');
        const st = ctl._state;
        const pH = Number(ph);
        if (Number.isFinite(pH) && pH > 0 && pH < 14) st.opts.pH = pH;
        if (!st.protein) ctl.useOpenReceptor();
        for (let i = 0; i < 200 && !st.protein; i++) await new Promise((r) => setTimeout(r, 100));
        if (!st.protein) return { hata: 'Protein okunamadı.' };
        if (!st.protein.prepared) await ctl.prepareProtein();
        if (!st.protein.prepared) return { hata: 'Protein hazırlanamadı.' };
        const lg = String(ligand || '').trim();
        if (lg) {
          await ctl.setLigandText(lg, lg.length > 40 ? 'LIG' : lg);
          if (!st.ligand) return { hata: `Ligand hazırlanamadı: "${lg}".` };
        }
        if (!st.pockets.length) await ctl.findPockets();
        const pk = st.pockets;
        const site = st.site;
        const box = st.box;
        return {
          protein: st.protein.name,
          hazirlik: `${st.protein.prepared.atomCount} atom, ${st.protein.prepared.hydrogens} polar hidrojen, ${st.protein.prepared.donors} hidrojen bağı vericisi (pH ${st.opts.pH})`,
          ligand: st.ligand ? `${st.ligand.name}: ${st.ligand.summary.heavy} ağır atom, ${st.ligand.torsions} dönebilen bağ, net yük ${st.ligand.charge}` : 'seçilmedi',
          cepler: pk.slice(0, 5).map((q, i) => `${i + 1}. cep: hacim ${Math.round(q.volume)} Å³, ${q.residues.length} kalıntı`),
          secili_bolge: site ? `hacim ${Math.round(site.volume)} Å³, kalıntılar: ${site.residues.slice(0, 8).join(', ')}` : 'yok',
          arama_kutusu: box ? `${box.sx}×${box.sy}×${box.sz} Å` : 'yok',
          motor: `${st.opts.mode === 'score' ? 'yalnız skor' : st.opts.mode === 'local' ? 'yerel iyileştirme' : 'arama'}, yoğunluk ${st.opts.exhaustiveness}, ${st.opts.numModes} poz`,
          sonraki: st.ligand ? 'Kullanıcı isterse yerlestirme_baslat ile arama başlatılır.' : 'Ligand verilmeden arama başlatılamaz.',
        };
      },

      /** Yerleştirme araması. Dakikalar sürebilir; yalnız kullanıcı isteyince çağrılır. */
      async yerlestirme_baslat({ yogunluk, poz_sayisi, kip } = {}) {
        const ctl = M3D.dockCtl;
        if (!ctl) return { hata: 'Yerleştirme ekranı bu sürümde yüklenemedi.' };
        const st = ctl._state;
        if (!st.protein || !st.protein.prepared) return { hata: 'Önce yerlestirme_kur ile proteini hazırlayın.' };
        if (!st.ligand) return { hata: 'Önce bir ligand hazırlayın (yerlestirme_kur, ligand alanı).' };
        if (!st.box) return { hata: 'Arama kutusu yok; önce bir bölge seçin.' };
        if (st.running) return { hata: 'Bir arama zaten sürüyor.' };
        const e = Number(yogunluk);
        if (Number.isFinite(e) && e >= 1 && e <= 32) st.opts.exhaustiveness = Math.round(e);
        const n = Number(poz_sayisi);
        if (Number.isFinite(n) && n >= 1 && n <= 20) st.opts.numModes = Math.round(n);
        const k = key(kip || '');
        if (k) st.opts.mode = /skor/.test(k) ? 'score' : /yerel|iyilestir/.test(k) ? 'local' : 'dock';
        setView('dock');
        await ctl.run();
        if (!st.result) return { hata: `Arama sonuç vermedi${st.phase ? ` (${st.phase})` : ''}.` };
        const rows = st.rows.slice(0, 5);
        return {
          protein: st.protein.name, ligand: st.ligand.name,
          sure_sn: st.result.ms ? Math.round(st.result.ms / 1000) : null,
          poz_sayisi: st.result.poses.length,
          ...(st.result.cancelled ? { durum: 'Arama iptal edildi; o ana kadarki pozlar listelendi.' } : {}),
          en_iyi_pozlar: rows.map((r, i) => ({
            poz: i + 1, skor: r.score, kume: r.cluster,
            ligand_verimi: r.efficiency != null ? Number(r.efficiency.toFixed(3)) : null,
            kutu_kenarinda: r.edge ? 'evet' : 'hayır',
          })),
          not: 'Skor bir tahmindir: deneysel bağlanma afinitesi ya da biyolojik etkinlik değildir; aynı hedefte farklı ligandlar için ancak kaba bir sıralama verir. Temaslar için yerlestirme_sonuc.',
        };
      },

      /** Pozlar, skorlar ve temaslar; istenirse bir pozu 3B'de seçer. */
      async yerlestirme_sonuc({ poz } = {}) {
        const ctl = M3D.dockCtl;
        if (!ctl) return { hata: 'Yerleştirme ekranı bu sürümde yüklenemedi.' };
        const st = ctl._state;
        if (!st.result) return { hata: 'Henüz bir yerleştirme sonucu yok.' };
        const sc = st.result.score;
        if (sc && !st.result.poses.length) {
          return {
            protein: st.protein ? st.protein.name : '', ligand: st.ligand ? st.ligand.name : '',
            kip: 'yalnız skor (ligand bulunduğu yerde değerlendirildi)',
            skor: Number(sc.total.toFixed(3)), birim: 'kcal/mol',
            terimler: {
              molekuller_arasi: Number(sc.intermolecular.toFixed(3)), molekul_ici: Number(sc.internal.toFixed(3)),
              burulma_cezasi: Number(sc.torsional.toFixed(3)), baglanmamis_durum: Number(sc.unbound.toFixed(3)),
            },
            not: 'Skor bir tahmindir: deneysel bağlanma afinitesi ya da biyolojik etkinlik değildir.',
          };
        }
        const i = Number(poz);
        if (Number.isFinite(i) && i >= 1) {
          setView('dock');
          ctl.selectPose(Math.round(i) - 1);
          await new Promise((r) => setTimeout(r, 50));
        }
        const c = st.contacts;
        const byType = new Map();
        if (c && c.contacts) {
          for (const it of c.contacts) {
            const t = (M3D.IxDetect.TYPES[it.type] && M3D.IxDetect.TYPES[it.type].name) || it.type;
            byType.set(t, (byType.get(t) || 0) + 1);
          }
        }
        const groups = c && c.groups ? c.groups : [];
        return {
          protein: st.protein ? st.protein.name : '', ligand: st.ligand ? st.ligand.name : '',
          secili_poz: st.selected + 1,
          pozlar: st.rows.slice(0, 9).map((r, n) => ({ poz: n + 1, skor: r.score, kume: r.cluster, ligand_verimi: r.efficiency != null ? Number(r.efficiency.toFixed(3)) : null })),
          temaslar: byType.size ? Object.fromEntries(byType) : (st.contactError ? { hata: st.contactError } : {}),
          temas_kalintilari: groups.slice(0, 12).map((g) => g.label).filter(Boolean),
          not: 'Skor bir tahmindir: deneysel bağlanma afinitesi ya da biyolojik etkinlik değildir. Temaslar seçili pozun geometrisinden tanınır, ölçülmüş etkileşim enerjisi değildir.',
        };
      },

      /** Serbest enerji: açık molekülü örnekler ve yüzeyi hesaplar (dosya gerekmez). */
      async serbest_enerji_ornekle({ sicaklik, sure_ps, kare, tohum } = {}) {
        const ctl = M3D.felCtl;
        if (!ctl) return { hata: 'Serbest enerji ekranı bu sürümde yüklenemedi.' };
        if (!current) return { hata: 'Önce bir molekül açın.' };
        if (!ctl.sample) return { hata: 'Bu sürümde açık molekülden örnekleme yok.' };
        const T = Number(sicaklik), ps = Number(sure_ps), nf = Number(kare), sd = Number(tohum);
        setView('fel');
        const r = await ctl.sample({
          T: Number.isFinite(T) && T >= 50 && T <= 1500 ? T : null, // verilmeyen ayar yapıya göre seçilir
          ps: Number.isFinite(ps) && ps > 0 && ps <= 200 ? ps : null,
          frames: Number.isFinite(nf) && nf >= 50 && nf <= 5000 ? nf : null,
          seed: Number.isFinite(sd) ? sd : 1,
        });
        if (!r || r.error) return { hata: (r && r.error) || 'Örnekleme yapılamadı.' };
        const m = r.sampled || {};
        const R = ctl.result();
        return {
          molekul: r.name || curName(),
          ornekleme: `${m.frames || 0} kare, ${m.length != null ? `${m.length} ps` : ''}, T ≈ ${m.meanT != null ? Math.round(m.meanT) : m.T} K, tohum ${m.seed}`,
          motor: m.engine || '',
          degiskenler: R ? R.axes.map((a) => `${a.label}${a.unit ? ` (${a.unit})` : ''}`) : [],
          havza_sayisi: R ? R.basins.length : 0,
          not: m.note || '',
          sonraki: 'Havzalar, paylar ve engeller için serbest_enerji_sonuc.',
        };
      },

      /** Hesaplanmış serbest enerji yüzeyi: havzalar, engeller, denetimler ve kanıtlı yorum. */
      async serbest_enerji_sonuc({ birim } = {}) {
        const ctl = M3D.felCtl;
        if (!ctl) return { hata: 'Serbest enerji ekranı bu sürümde yüklenemedi.' };
        const R = ctl.result();
        if (!R) return { hata: 'Henüz hesaplanmış bir serbest enerji yüzeyi yok. serbest_enerji_ornekle ile açık molekülden üretilir; dosya gerekmez.' };
        const kcal = /kcal/i.test(String(birim || ''));
        const k = kcal ? 1 / 4.184 : 1;
        const unit = kcal ? 'kcal/mol' : 'kJ/mol';
        const f1 = (v, d = 1) => (Number.isFinite(v) ? Number((v * k).toFixed(d)) : null);
        const pos = (b) => R.axes.map((a, i) => `${a.label} = ${Number(b.at[i].toFixed(2))}${a.unit ? ` ${a.unit}` : ''}`).join(', ');
        const checks = M3D.FelInterpret.checks(R);
        const lines = M3D.FelInterpret.interpret(R, { unit, k });
        const s = ctl.state;
        const sampled = (s.sets || []).map((x) => x.sampled).find(Boolean);
        return {
          yontem: R.methodName, sicaklik: `${Math.round(R.T)} K`, birim,
          degiskenler: R.axes.map((a) => `${a.label}${a.unit ? ` (${a.unit})` : ''}`),
          havzalar: R.basins.slice(0, 8).map((b, i) => ({
            ad: b.name, konum: pos(b), pay: `%${Math.round(100 * b.population)}`,
            ...(i ? { dG: f1(b.dG), dG_birim: unit } : {}),
          })),
          engeller: (R.pairs || []).filter((p) => p.a === 0).slice(0, 4).map((p) => (p.barrier == null
            ? `${R.basins[p.a].name} → ${R.basins[p.b].name}: örneklenmiş yol yok`
            : `${R.basins[p.a].name} → ${R.basins[p.b].name}: ${f1(p.barrier)} ${unit} (geri ${f1(p.reverse)})`)),
          denetimler: checks.map((c) => `${c.name}: ${c.value} (${c.ok ? 'geçti' : 'geçmedi'}; ölçüt ${c.rule})`),
          yorum: lines.map((l) => `[${l.kind}] ${l.text}`),
          ...(sampled ? { kaynak: `Kareler dosyadan gelmedi: ${sampled.engine}; ${sampled.note}` } : {}),
          not: 'Sayılar bu veriye ve seçilen değişkenlere bağlıdır. Yüzeyden bağlanma gücü, tepkime düzeneği ya da hız çıkarılmaz.',
        };
      },

      /** Etkileşim diyagramı: açık karmaşık için 2B diyagramı kurar. */
      async diyagram_olustur({ yenile } = {}) {
        const D = M3D.IxDesigner;
        if (!D) return { hata: 'Etkileşim diyagramı bu sürümde yüklenemedi.' };
        if (!current) return { hata: 'Önce bir yapı açın.' };
        setView('3d');
        const made = D.create();
        if (Array.isArray(made) && !made.length && !D.state().sheet) return { hata: 'Bu yapıda çizilecek ligand bulunamadı; bir kalıntı ya da atom seçip yeniden deneyin.' };
        if (/^(evet|e|yes|true|1)$/i.test(String(yenile ?? '').trim())) await D.update({ reset: true });
        for (let i = 0; i < 300; i++) {
          const st = D.state();
          if (st.scene && !st.busy) break;
          await new Promise((r) => setTimeout(r, 100));
        }
        const st = D.state();
        if (!st.scene) return { hata: 'Diyagram hesaplanamadı.' };
        const rows = M3D.IxScene.table(st.scene);
        const byType = new Map();
        for (const r of rows) byType.set(r.type, (byType.get(r.type) || 0) + 1);
        return {
          cizim: st.sheet ? st.sheet.title || 'Diyagram' : '',
          temas_sayisi: rows.length,
          turler: Object.fromEntries(byType),
          kalintilar: [...new Set(rows.map((r) => r.group))].slice(0, 14),
          ...(st.others ? { not_sekme: `${st.others} ligand sekme sınırı yüzünden açılmadı.` } : {}),
          not: 'Temaslar açık yapının geometrisinden tanınır; bağlanma gücü ya da etkinlik çıkarımı yapılmaz. Ayrıntı ve yazdırma diyagram ekranındadır.',
        };
      },

      /** Açık diyagramdaki temasların listesi. */
      async diyagram_oku() {
        const D = M3D.IxDesigner;
        if (!D) return { hata: 'Etkileşim diyagramı bu sürümde yüklenemedi.' };
        const st = D.state();
        if (!st.scene) return { hata: 'Açık bir diyagram yok; diyagram_olustur ile kurulabilir.' };
        const rows = M3D.IxScene.table(st.scene);
        return {
          cizim: st.sheet ? st.sheet.title || 'Diyagram' : '',
          guncel: st.stale ? 'hayır (yapı değişti, yenilenmeli)' : 'evet',
          temaslar: rows.slice(0, 40).map((r) => ({
            tur: r.type, kalinti: r.group, zincir: r.chain || '', ligand_atomu: r.ligand,
            uzaklik_A: r.d != null ? Number(r.d.toFixed(2)) : null, ...(r.angle != null ? { aci: Math.round(r.angle) } : {}),
          })),
          toplam: rows.length,
          not: 'Geometriden tanınan temaslar; ölçülmüş etkileşim enerjisi değildir.',
        };
      },
      // Onaylanan taslağı rapora ekle (asistan panelindeki "Rapora ekle" düğmesi)
      async insertDraft(html) {
        if (!M3D.Report) return false;
        await showReports('latest');
        await new Promise((r) => requestAnimationFrame(() => r()));
        return M3D.Report.insertDraft(html);
      },
      // Mol penceresindeki öneri düğmeleri: açık yapıya, raporlara ve çalışma alanına göre
      quickActions() {
        const out = [];
        const reps = M3D.Report && M3D.Report.count ? M3D.Report.count() : 0;
        if (current && current.info.isMacro) {
          out.push('Bu proteinin bağlanma ceplerini ve ligandlarını incele');
        } else if (current) {
          out.push('Açık yapının tehlike ifadelerini ve işaretlerini özetle');
          out.push('Bu moleküle benzeyen 5 maddeyi bul ve güvenlik özetlerini karşılaştır');
        } else {
          out.push('Kütlesi 150–300 g/mol, logP 1–3 arası ve karboksilik asit grubu taşıyan molekülleri bul');
        }
        if (reps) out.push('Açık raporun boş alanlarını projedeki verilerle doldur');
        else if (current && !current.info.isMacro) out.push('Analiz raporu oluştur ve boş alanlarını doldur');
        if (F2 && F2.view === 'protocol') {
          const pi = M3D.Protocols && M3D.Protocols.currentInfo && M3D.Protocols.currentInfo();
          if (pi && pi.done && pi.done >= pi.total) out.unshift('Açık protokolün uygulama kaydını değerlendir, sapmaları ve gözlemleri özetle');
          else if (pi) out.unshift('Açık protokolü güvenlik açısından denetle, eksik uyarıları adımlara ekle', 'Açık protokolün miktarlarını 2 katına ölçekle');
          else out.unshift('0,1 M NaOH çözeltisi hazırlamak için zamanlayıcılı bir protokol yaz');
        }
        else out.push('Asit-baz titrasyonu için adım adım protokol yaz');
        if (desktop && desktop.workspace) out.push('Çalışma alanında son 7 günde neler değişti, incelemede bekleyen ne var?');
        out.push('Aseton, etanol, hidrojen peroksit ve sülfürik asit için toplu güvenlik özeti çıkar; birlikte depolanabilirler mi?');
        return out.slice(0, 5);
      },
      // Kullanıcı iletisine eklenen kısa bağlam (her turda)
      contextLine() {
        const bits = [];
        const pn = (project.name || '').replace(/\.molview$/i, '');
        if (pn) bits.push(`proje "${pn}"${project.docNo ? ` (${project.docNo})` : ''}`);
        if (current) bits.push(`açık yapı: ${curName() || 'adsız'}${current.info.isMacro ? ' (protein)' : ''}`);
        else bits.push('açık yapı yok');
        if (F2 && F2.view === 'report') bits.push('rapor görünümü açık');
        if (F2 && F2.view === 'protocol') {
          const pi = M3D.Protocols && M3D.Protocols.currentInfo && M3D.Protocols.currentInfo();
          if (!pi) bits.push('protokol ekranı açık');
          else {
            const st = pi.done >= pi.total && pi.total ? 'uygulama tamamlandı' : pi.step ? `${pi.running ? 'çalışıyor' : 'duraklatıldı'}, sıradaki adım ${pi.n}/${pi.total}: "${pi.step}"` : `${pi.total} adım, çalıştırılmadı`;
            bits.push(`protokol ekranı açık: "${pi.title}" (${st})`);
          }
        }
        return bits.join('; ');
      },
      openProject: (id) => (M3D.Workspace && M3D.Workspace.openById ? M3D.Workspace.openById(id) : null),
    };
  })();
  M3D.assistTools = AT;

  /* ---------- Dışa aktar: PNG, STL, GLB, PDF ---------- */
  const exDialog = $('#export-dialog');
  const exStatus = $('#ex-status');
  let exScale = 1; // 0: istenen boyut (genişlik ve nokta/inç)

  function openExportDialog() {
    if (!current) return toast('Önce bir yapı açın.', 'error');
    exStatus.textContent = '';
    paintImageOptions();
    if (!exDialog.open) exDialog.showModal();
  }

  /** Seçilen biçim ve boyut: { format, gray, transparent, scale, width, height, dpi, limited }; geçersiz sayıda null. */
  function imagePlan() {
    const IO = M3D.ImageIO;
    const canvas = viewer.v.getCanvas();
    const format = $('#ex-format').value;
    const o = { format, gray: $('#ex-gray').checked, transparent: IO.FORMATS[format].alpha && $('#ex-transparent').checked };
    if (exScale) {
      const k = Math.max(1, Math.min(exScale, IO.MAX_SIDE / Math.max(canvas.width, canvas.height, 1)));
      return { ...o, scale: k, width: Math.round(canvas.width * k), height: Math.round(canvas.height * k), dpi: Math.round((96 * canvas.width * k) / (canvas.clientWidth || canvas.width)), limited: k < exScale };
    }
    const val = (sel) => Number($(sel).value.trim().replace(',', '.'));
    const dpi = val('#ex-dpi');
    const width = val('#ex-width');
    if (!(dpi >= 36 && dpi <= 2400) || !(width > 0)) return null;
    const s = IO.sizeOf({ width, unit: $('#ex-unit').value, dpi, aspect: canvas.width / canvas.height });
    return s && { ...o, ...s, dpi: Math.round(dpi), scale: Math.max(1, s.width / canvas.width), exact: true };
  }

  function paintImageOptions() {
    const p = imagePlan();
    $('#ex-custom').hidden = !!exScale;
    $('#ex-transparent').disabled = !M3D.ImageIO.FORMATS[$('#ex-format').value].alpha;
    $('#ex-png').disabled = !p;
    for (const sel of ['#ex-width', '#ex-dpi']) $(sel).setAttribute('aria-invalid', String(!p));
    const cm = p && p.exact ? `, ${num((p.width / p.dpi) * 2.54, 1)} × ${num((p.height / p.dpi) * 2.54, 1)} cm` : '';
    $('#ex-size').textContent = !p ? 'Genişlik ve çözünürlük geçerli değil.' : `${p.width} × ${p.height} piksel${cm}${p.limited ? ' (üst sınır)' : ''}`;
  }

  $('#ex-scale').addEventListener('click', (e) => {
    const b = e.target.closest('[data-scale]');
    if (!b) return;
    exScale = Number(b.dataset.scale);
    $$('#ex-scale [data-scale]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    paintImageOptions();
    if (!exScale) $('#ex-width').select();
  });
  for (const sel of ['#ex-format', '#ex-width', '#ex-unit', '#ex-dpi', '#ex-gray', '#ex-transparent']) $(sel).addEventListener('input', paintImageOptions);
  $('#ex-close').addEventListener('click', () => exDialog.close());

  async function saveBinary(name, buffer, filterName, ext) {
    if (desktop) {
      const saved = await desktop.saveFile({ defaultName: name, bytes: new Uint8Array(buffer), filters: [{ name: filterName, extensions: [ext] }] });
      if (saved) toast(`Kaydedildi: ${saved}`);
      return saved;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buffer], { type: 'application/octet-stream' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return name;
  }

  async function exportTask(label, fn) {
    exStatus.textContent = `${label} hazırlanıyor…`;
    setBusy(true, `${label} hazırlanıyor…`);
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    try {
      const msg = await fn();
      exStatus.textContent = msg || '';
    } catch (e) {
      exStatus.textContent = `${label} oluşturulamadı: ${e.message}`;
      toast(exStatus.textContent, 'error');
    } finally {
      setBusy(false);
    }
  }

  $('#ex-png').addEventListener('click', () => {
    const p = imagePlan();
    if (!p) return;
    const label = p.format.toUpperCase();
    exportTask(label, async () => {
      const shot = viewer.capture({ scale: p.scale, transparent: p.transparent, copy: true });
      const r = await M3D.ImageIO.encode(shot.canvas, { ...p, width: p.exact ? p.width : shot.width, height: p.exact ? p.height : shot.height, title: safeName() });
      const saved = await saveBinary(`${safeName()}${p.exact ? `-${r.width}px` : exScale > 1 ? `-${exScale}x` : ''}.${r.ext}`, r.bytes, r.name, r.ext);
      return saved ? `${label}: ${r.width} × ${r.height} piksel${p.exact ? `, ${p.dpi} nokta/inç` : ''}${p.gray ? ', gri tonlama' : ''}${p.transparent ? ', şeffaf arka plan' : ''}.` : '';
    });
  });

  $('#ex-stl').addEventListener('click', () =>
    exportTask('STL', async () => {
      const r = M3D.Export3D.toSTL(M3D.Export3D.collect(viewer.v));
      await saveBinary(`${safeName()}.stl`, r.buffer, 'STL modeli', 'stl');
      const mm = r.sizeMM.map((x) => num(x, 0)).join(' × ');
      return `STL: ${num(r.triangles, 0)} üçgen, ${mm} mm (1 Å = ${num(r.scale, 2)} mm).`;
    }),
  );

  $('#ex-glb').addEventListener('click', () =>
    exportTask('GLB', async () => {
      const r = M3D.Export3D.toGLB(M3D.Export3D.collect(viewer.v), { title: safeName() });
      await saveBinary(`${safeName()}.glb`, r.buffer, 'glTF ikili model', 'glb');
      return `GLB: ${num(r.triangles, 0)} üçgen, ${r.meshes} parça (1 Å = 1 cm).`;
    }),
  );

  $('#ex-pdf').addEventListener('click', () => exportPDF());
  $('#ex-structure').addEventListener('click', exportStructure);
  $('#ex-project').addEventListener('click', () => saveProject(true));

  /* PDF raporu: tek sayfalık (gerekirse çok sayfalı) A4 belge; HTML burada üretilir, masaüstünde
   * görünmez bir pencerede PDF'e basılır, tarayıcıda yazdırma penceresi açılır. */
  async function reportHTML() {
    const { entry, info } = current;
    const m = entry.meta || {};
    const p = m.props || {};
    const c = company();
    const shot = viewer.capture({ scale: 2, paper: true });
    const title = m.label || (info.isMacro ? sentenceCase(m.title || '') : m.title) || 'Molekül';
    const row = (k, v, unit = '') => (v === undefined || v === null || v === '' ? '' : `<tr><th>${esc(k)}</th><td>${v}${unit ? ` ${unit}` : ''}</td></tr>`);
    let props = '';
    let extra = '';
    let formula2d = '';
    if (info.isMacro) {
      props += row('Protein kodu', esc(m.pdbId || ''));
      props += row('Başlık', esc(sentenceCase(m.title || '')));
      props += row('Yöntem', esc(C.METHODS[m.method] || m.method || ''));
      props += row('Çözünürlük', m.resolution ? num(m.resolution, 2) : '', m.resolution ? 'Å' : '');
      props += row('Yayın yılı', esc(m.released || ''));
      props += row('Zincir / kalıntı / atom', `${info.chains.length} / ${num(info.residueCount, 0)} / ${num(info.atomCount, 0)}`);
      props += row('Ligandlar', esc(info.ligands.map((l) => `${l.resn}${l.count > 1 ? ` ×${l.count}` : ''}`).join(', ')));
      const P = M3D.Protein;
      const res = P.residues(viewer.atoms);
      const pp = P.ramachandranSummary(P.phiPsi(res));
      if (pp.scored) props += row('Ramachandran', `%${num((100 * pp.favored) / pp.scored, 1)} tercih edilen · %${num((100 * pp.allowed) / pp.scored, 1)} izinli · ${pp.outliers} aykırı`);
      extra += `<h2>Diziler</h2>${P.chains(res).map((c) => `<p class="seq"><b>Zincir ${esc(c.chain)}</b> (${c.residues.length})<br>${esc(c.sequence.replace(/(.{10})/g, '$1 ').trim())}</p>`).join('')}`;
    } else {
      const formula = p.MolecularFormula || (info.hasH ? C.hillFormula(info.elements) : '');
      props += row('Formül', formula ? formulaHTML(formula) : '');
      props += row('Mol kütlesi', p.MolecularWeight !== undefined ? num(p.MolecularWeight, 2) : info.hasH ? num(C.molarMass(info.elements), 2) : '', 'g/mol');
      props += row('IUPAC adı', esc(p.IUPACName || ''));
      props += row('SMILES', p.SMILES ? `<code>${esc(p.SMILES)}</code>` : '');
      props += row('InChIKey', p.InChIKey ? `<code>${esc(p.InChIKey)}</code>` : '');
      props += row('XLogP', p.XLogP !== undefined ? num(p.XLogP, 1) : '');
      props += row('TPSA', p.TPSA !== undefined ? num(p.TPSA, 1) : '', 'Å²');
      props += row('H-bağı verici / alıcı', p.HBondDonorCount !== undefined ? `${p.HBondDonorCount} / ${p.HBondAcceptorCount}` : '');
      props += row('Dönebilen bağ', p.RotatableBondCount);
      const d = current.descriptors;
      if (d) {
        extra += `<h2>Hesaplanan özellikler</h2><table>${row('logP (Crippen)', num(d.logP, 2))}${row('TPSA', num(d.tpsa, 1), 'Å²')}${row('Halka / aromatik halka', `${d.rings} / ${d.aromaticRings}`)}${row('Fsp³', num(d.fsp3, 2))}${row('Stereomerkez', d.stereocenters)}${row('Molar refraktivite', num(d.mr, 1))}</table>`;
      }
      try {
        const mol = await loadMol(entry);
        if (mol && mol.atoms.length) {
          const a = M3D.Formula2D.render(mol, { mode: 'condensed', colored: false, title });
          const sk = M3D.Formula2D.render(mol, { mode: 'skeletal', colored: false, title });
          formula2d = `<div class="f2"><figure>${a.svg}<figcaption>Açık formül</figcaption></figure><figure>${sk.svg}<figcaption>Çizgi-bağ gösterimi</figcaption></figure></div>`;
        }
      } catch {
        /* 2B formül olmadan devam */
      }
    }
    const ovs = viewer.overlays;
    if (ovs.length) {
      extra += `<h2>Sahne</h2><table>${ovs.map((o) => row(o.label || 'Yapı', esc(sceneResults.get(o.id)?.text || 'çakıştırılmadı'))).join('')}</table>`;
    }
    const meas = viewer.measure.items;
    if (meas.length) {
      const T = { distance: 'Uzaklık', angle: 'Açı', dihedral: 'Dihedral' };
      extra += `<h2>Ölçümler</h2><table>${meas.map((x) => row(`${T[x.type]}: ${x.atoms.join(' – ')}`, esc(x.text))).join('')}</table>`;
    }
    const notes = notesEl.value.trim();
    if (notes) extra += `<h2>Notlar</h2><div class="notes">${esc(notes)}</div>`;
    const src = m.source ? `${esc(srcLabel(m.source))}${hasPubCid(m.cid) ? ` · No ${m.cid}` : ''}${m.pdbId ? ` · ${esc(m.pdbId)}` : ''}` : '';
    const date = new Date().toLocaleString((window.M3D && window.M3D.I18N ? window.M3D.I18N.locale : 'tr-TR'), { dateStyle: 'long', timeStyle: 'short' });
    return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(title)} — MolView raporu</title><style>
      @page { size: A4; }
      body { font: 10.5pt/1.45 'Segoe UI', 'IBM Plex Sans', Arial, sans-serif; color: #16202f; margin: 0; }
      .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #16202f; padding-bottom: 6px; margin-bottom: 14px; }
      .top img { max-height: 44px; max-width: 170px; } .top .co { font-size: 9pt; color: #5b687d; text-align: right; } .top .co b { color: #16202f; font-size: 11pt; display: block; }
      h1 { font-size: 20pt; margin: 0 0 2px; } .src { color: #5b687d; font-size: 9pt; margin: 0 0 12px; }
      h2 { font-size: 11pt; text-transform: uppercase; letter-spacing: .06em; color: #5b687d; margin: 18px 0 6px; border-bottom: 1px solid #d8e0ea; padding-bottom: 3px; }
      .shot-wrap { border: 1px solid #d8e0ea; border-radius: 6px; background: #fbfcfe; padding: 6px; text-align: center; page-break-inside: avoid; }
      .shot { display: block; margin: 0 auto; max-width: 100%; max-height: 105mm; width: auto; object-fit: contain; }
      table { width: 100%; border-collapse: collapse; } th, td { text-align: left; vertical-align: top; padding: 4px 6px; border-bottom: 1px solid #e7edf5; }
      th { width: 34%; font-weight: 500; color: #5b687d; } code { font: 8.5pt Consolas, monospace; word-break: break-all; }
      sub, sup { font-size: .7em; } .f2 { display: flex; gap: 12px; } .f2 figure { flex: 1; margin: 0; text-align: center; border: 1px solid #e7edf5; border-radius: 6px; padding: 6px; }
      .f2 svg { max-width: 100%; height: auto; max-height: 70mm; } figcaption { font-size: 8.5pt; color: #5b687d; }
      .seq { font: 8pt/1.5 Consolas, monospace; word-break: break-all; margin: 4px 0; } .notes { white-space: pre-wrap; }
      footer { margin-top: 18px; font-size: 8pt; color: #5b687d; border-top: 1px solid #d8e0ea; padding-top: 6px; }
    </style></head><body>
      <div class="top"><div>${c.logo ? `<img src="${esc(c.logo)}" alt="">` : `<b style="font-size:13pt">${esc(c.name || 'MolView')}</b>`}</div>
        <div class="co">${c.name && c.logo ? `<b>${esc(c.name)}</b>` : ''}${esc(c.addr)}<br>${esc(date)}</div></div>
      <h1>${esc(title)}</h1>
      <p class="src">${src}</p>
      <div class="shot-wrap"><img class="shot" src="${shot.url}" alt="3B görünüm"></div>
      ${formula2d ? `<h2>2B formül</h2>${formula2d}` : ''}
      <h2>Özellikler</h2><table>${props}</table>
      ${extra}
      <footer>MolView ile oluşturuldu.</footer>
    </body></html>`;
  }

  async function exportPDF() {
    if (!current) return toast('Önce bir yapı açın.', 'error');
    await exportTask('PDF raporu', async () => {
      const html = await reportHTML();
      if (desktop && desktop.exportPDF) {
        const saved = await desktop.exportPDF(html, `${safeName()}-rapor.pdf`);
        if (saved) toast(`PDF raporu kaydedildi: ${saved}`);
        return saved ? `PDF raporu kaydedildi: ${saved}` : '';
      }
      const w = window.open('', '_blank');
      if (!w) throw new Error('Açılır pencere engellendi.');
      w.document.write(html);
      w.document.close();
      w.focus();
      w.print();
      return 'Yazdırma penceresinden “PDF olarak kaydet”i seçin.';
    });
  }

  /* ---------- Güvenlik: uygunluk raporu ve GBF taslağı ---------- */
  function company() {
    return {
      name: settings.compName || '',
      addr: settings.compAddr || '',
      phone: settings.compPhone || '',
      email: settings.compEmail || '',
      emergency: settings.compEmergency || '114',
      logo: settings.compLogo || '',
    };
  }
  async function moleculeSVG(entry, title) {
    try {
      const mol = await loadMol(entry);
      if (mol && mol.atoms.length) return M3D.Formula2D.render(mol, { mode: 'skeletal', colored: false, title }).svg;
    } catch {
      /* 2B olmadan devam */
    }
    return '';
  }
  // GHS etiket öğeleri (ortak): piktogramlar, uyarı kelimesi, H ve P metinleri
  function ghsLabel(row) {
    const S = M3D.Safety;
    return {
      pics: row.pic || [],
      signal: S.signal(row.sig),
      h: (row.h || []).map((c) => `${c}: ${S.hText(c) || ''}`),
      p: (row.p || []).map((c) => `${c}: ${S.pText(c) || ''}`),
    };
  }

  // Dışa aktarılan belgeler (PDF/Word) geçici dizinde üretildiğinden göreli "assets/ghs/*.svg"
  // yolları çözülmez ve piktogramlar görünmez. Bu yüzden SVG'leri bir kez getirip veri-URI olarak
  // gömüyoruz; ghsSrc() ekranda göreli yola, belgede gömülü veri-URI'ye düşer.
  const GHS_ALL = ['GHS01', 'GHS02', 'GHS03', 'GHS04', 'GHS05', 'GHS06', 'GHS07', 'GHS08', 'GHS09'];
  const GHS_URI = {};
  let ghsUriReady = null;
  function ensureGhsUris() {
    if (ghsUriReady) return ghsUriReady;
    ghsUriReady = Promise.all(
      GHS_ALL.map(async (code) => {
        try {
          const res = await fetch(`assets/ghs/${code}.svg`);
          if (!res.ok) return;
          const svg = await res.text();
          GHS_URI[code] = 'data:image/svg+xml,' + encodeURIComponent(svg);
        } catch {
          /* ağ/okuma hatası: göreli yola düşülür */
        }
      })
    );
    return ghsUriReady;
  }
  const ghsSrc = (code) => GHS_URI[code] || `assets/ghs/${code}.svg`;

  async function safetyReportHTML(row) {
    const S = M3D.Safety;
    const m = current.entry.meta;
    const name = m.label || m.title || 'Madde';
    const c = company();
    const lbl = ghsLabel(row);
    const svg = await moleculeSVG(current.entry, name);
    await ensureGhsUris();
    const date = new Date().toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' });
    const cmr = (row.h || []).some((h) => /^H3[456]0/.test(h));
    const regRows = [];
    if (row.reg) regRows.push(['REACH/KKDİK kaydı', `Kayıtlı · EC ${esc(row.reg)}`]);
    if (row.svhc) regRows.push(['Yüksek önem arz eden madde (SVHC)', `Evet${row.svhc.date ? ` · ${esc(row.svhc.date)}` : ''}${row.svhc.reason ? ` · ${esc(row.svhc.reason)}` : ''}`]);
    if (row.rest) regRows.push(['REACH Ek XVII kısıtlaması', 'Kapsamda — kısıtlama koşullarını denetleyin']);
    if (cmr) regRows.push(['KMÜT (kanserojen/mutajen/üreme toksik)', 'H340/H350/H360 kapsamında']);
    const trRows = [];
    if (row.un) trRows.push(['UN numarası', String(row.un)]);
    if (row.dot) trRows.push(['Taşıma tehlike sınıfı', esc(row.dot)]);
    if (row.flash !== undefined) trRows.push(['Parlama noktası', `${num(row.flash, 0)} °C`]);
    const row2 = (k, v) => `<tr><th>${esc(k)}</th><td>${v}</td></tr>`;
    const list = (items) => `<ul class="hp">${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
    return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(name)} — Madde uygunluk raporu</title><style>
      @page { size: A4; margin: 16mm; }
      body { font: 10pt/1.45 'Segoe UI','IBM Plex Sans',Arial,sans-serif; color:#16202f; margin:0; }
      .top { display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid #16202f; padding-bottom:8px; }
      .top .co { font-size:9pt; color:#5b687d; text-align:right; } .top .co b { color:#16202f; font-size:11pt; display:block; }
      .top img { max-height:48px; max-width:180px; }
      h1 { font-size:18pt; margin:14px 0 2px; } .sub { color:#5b687d; font-size:9pt; margin:0 0 10px; }
      h2 { font-size:10.5pt; text-transform:uppercase; letter-spacing:.05em; color:#5b687d; margin:16px 0 6px; border-bottom:1px solid #d8e0ea; padding-bottom:3px; }
      table { width:100%; border-collapse:collapse; } th,td { text-align:left; vertical-align:top; padding:4px 6px; border-bottom:1px solid #e7edf5; }
      th { width:38%; font-weight:500; color:#5b687d; }
      .ghs { display:flex; gap:6px; margin:6px 0; } .ghs img { width:54px; height:54px; }
      .signal { display:inline-block; font-weight:700; padding:3px 12px; border-radius:6px; background:#f6dada; color:#c53030; }
      ul.hp { margin:4px 0; padding-left:18px; } ul.hp li { margin:2px 0; }
      .idrow { display:flex; gap:12px; align-items:flex-start; } .idrow table { flex:1 1 auto; min-width:0; }
      .mol { flex:0 0 52mm; box-sizing:border-box; border:1px solid #e7edf5; border-radius:6px; padding:6px; } .mol svg { display:block; width:100%; height:auto; max-height:46mm; }
      .note { color:#5b687d; font-size:8.5pt; } .sign { margin-top:28px; display:flex; gap:40px; } .sign div { flex:1; border-top:1px solid #16202f; padding-top:4px; font-size:9pt; color:#5b687d; }
      footer { margin-top:16px; border-top:1px solid #d8e0ea; padding-top:6px; font-size:8pt; color:#5b687d; }
    </style></head><body>
      <div class="top"><div>${c.logo ? `<img src="${esc(c.logo)}" alt="">` : `<b style="font-size:13pt">${esc(c.name || '')}</b>`}</div>
        <div class="co">${c.name && c.logo ? `<b>${esc(c.name)}</b>` : ''}${esc(c.addr)}${c.phone ? `<br>Tel: ${esc(c.phone)}` : ''}${c.email ? `<br>${esc(c.email)}` : ''}</div></div>
      <h1>Madde Uygunluk Raporu</h1>
      <p class="sub">${esc(date)}</p>
      <h2>Madde kimliği</h2>
      <div class="idrow">
        <table>
          ${row2('Madde adı', esc(name))}
          ${row2('Bileşik numarası', m.cid ? String(m.cid) : '—')}
          ${row2('EC numarası', row.reg ? esc(row.reg) : row.svhc && row.svhc.ec ? esc(row.svhc.ec) : '—')}
          ${row2('Formül', (m.props && m.props.MolecularFormula) ? formulaHTML(m.props.MolecularFormula) : '—')}
          ${row2('SMILES', m.props && m.props.SMILES ? `<code>${esc(m.props.SMILES)}</code>` : '—')}
        </table>
        ${svg ? `<div class="mol">${svg}<div class="note" style="text-align:center">Çizgi-bağ gösterimi</div></div>` : ''}
      </div>
      <h2>GHS etiket öğeleri</h2>
      ${lbl.pics.length ? `<div class="ghs">${lbl.pics.map((p) => `<img src="${ghsSrc(p)}" alt="${esc(GHS_NAMES[p] || p)}">`).join('')}</div>` : ''}
      ${lbl.signal ? `<p><span class="signal">${esc(lbl.signal)}</span></p>` : ''}
      ${lbl.h.length ? `<p><b>Zararlılık ifadeleri</b></p>${list(lbl.h)}` : '<p class="note">Zararlılık ifadesi kaydı bulunamadı.</p>'}
      ${lbl.p.length ? `<p><b>Önlem ifadeleri</b></p>${list(lbl.p)}` : ''}
      <h2>Mevzuat durumu</h2>
      <table>${regRows.length ? regRows.map(([k, v]) => row2(k, v)).join('') : row2('Kısıtlama/SVHC kaydı', 'Bu listelerde kayıt bulunamadı')}</table>
      ${trRows.length ? `<h2>Taşımacılık ve fiziksel</h2><table>${trRows.map(([k, v]) => row2(k, v)).join('')}</table>` : ''}
      <div class="sign"><div>Hazırlayan</div><div>Onaylayan</div><div>Tarih</div></div>
      <footer>${S.hpNote} Veriler kamuya açık resmî listelerden derlenmiştir ve bilgi amaçlıdır; bağlayıcı sınıflandırma güncel resmî listelerle doğrulanmalıdır.</footer>
    </body></html>`;
  }

  // GBF (16 bölüm) ortak belge modeli — hem PDF hem Word için
  function sdsModel(row) {
    const S = M3D.Safety;
    const m = current.entry.meta;
    const p = m.props || {};
    const name = m.label || m.title || 'Madde';
    const c = company();
    const lbl = ghsLabel(row);
    const todo = 'Doldurulacak';
    const B = [];
    const h2 = (t) => B.push({ type: 'h2', text: t });
    const kv = (items) => B.push({ type: 'kv', items: items.map(([k, v]) => [k, v == null || v === '' ? todo : String(v)]) });
    const par = (t) => B.push({ type: 'p', text: t });

    h2('1. Madde / karışım ve şirket / iş sahibinin tanıtımı');
    kv([['Madde adı', name], ['Bileşik numarası', m.cid || ''], ['EC numarası', row.reg || (row.svhc && row.svhc.ec) || ''], ['Önerilen kullanım', ''], ['Tedarikçi', c.name], ['Adres', c.addr], ['Telefon', c.phone], ['E-posta', c.email], ['Acil durum telefonu', c.emergency]]);

    h2('2. Zararlılık tanımlaması');
    kv([['Uyarı kelimesi', lbl.signal], ['Piktogramlar', lbl.pics.join(', ')]]);
    if (lbl.h.length) { par('Zararlılık ifadeleri:'); lbl.h.forEach((t) => par('• ' + t)); } else par('Zararlılık ifadesi: ' + todo);
    if (lbl.p.length) { par('Önlem ifadeleri:'); lbl.p.forEach((t) => par('• ' + t)); }

    h2('3. Bileşim / içindekiler hakkında bilgi');
    kv([['Madde adı', name], ['EC numarası', row.reg || (row.svhc && row.svhc.ec) || ''], ['CAS numarası', ''], ['Formül', p.MolecularFormula || ''], ['Konsantrasyon', '%100 (saf madde)']]);

    h2('4. İlk yardım önlemleri');
    par('Genel: Şüphe duyulması veya belirti görülmesi halinde tıbbi yardım alınız.');
    par('Soluma: Kişiyi temiz havaya çıkarınız ve rahat nefes alabileceği bir konumda dinlendiriniz.');
    par('Cilt: Kirlenmiş giysileri çıkarınız, cildi bol su ile yıkayınız.');
    par('Göz: Birkaç dakika bol su ile dikkatlice durulayınız; varsa ve kolaysa kontak lensleri çıkarınız.');
    par('Yutma: Ağzı çalkalayınız, kusturmaya çalışmayınız, derhal Zehir Danışma Merkezini (' + c.emergency + ') arayınız.');

    h2('5. Yangınla mücadele önlemleri');
    kv([['Parlama noktası', row.flash !== undefined ? num(row.flash, 0) + ' °C' : ''], ['Uygun söndürücüler', 'Köpük, kuru kimyasal toz, karbondioksit (CO₂)'], ['Özel tehlikeler', (row.h || []).some((h) => /^H2[02]/.test(h)) ? 'Alevlenir; buharları hava ile patlayıcı karışım oluşturabilir' : '']]);

    h2('6. Kaza sonucu yayılmaya karşı önlemler');
    par('Ateşleme kaynaklarını uzaklaştırınız, ortamı havalandırınız, kişisel koruyucu ekipman kullanınız.');
    par('Dökülen madde emici (kum, vermikülit) ile toplanmalı ve mevzuata uygun bertaraf edilmelidir. Kanalizasyona ve çevreye verilmesini önleyiniz.');

    h2('7. Elleçleme ve depolama');
    const cls = S.classesOf(row).map((id) => S.className(id));
    par('Elleçleme: İyi havalandırılan alanda çalışınız; göz, cilt ve giysi temasından kaçınınız.');
    par('Depolama: Kabı sıkıca kapalı ve serin, kuru, iyi havalandırılan yerde saklayınız.' + (cls.length ? ' Depolama sınıfı: ' + cls.join(', ') + '.' : '') + (row.store ? ' ' + row.store : ''));

    h2('8. Maruz kalma kontrolleri / kişisel korunma');
    kv([['Mesleki maruz kalma sınır değeri', ''], ['Solunum koruması', 'Yetersiz havalandırmada uygun maske'], ['El koruması', 'Dirençli koruyucu eldiven'], ['Göz koruması', 'Koruyucu gözlük / yüz siperi']]);

    h2('9. Fiziksel ve kimyasal özellikler');
    kv([['Görünüm', ''], ['Mol kütlesi', p.MolecularWeight !== undefined ? num(p.MolecularWeight, 2) + ' g/mol' : ''], ['Parlama noktası', row.flash !== undefined ? num(row.flash, 0) + ' °C' : ''], ['Suda çözünürlük', ''], ['log P (XLogP)', p.XLogP !== undefined ? num(p.XLogP, 1) : '']]);

    h2('10. Kararlılık ve tepkime');
    par('Kararlılık: Önerilen koşullarda kararlıdır.');
    par('Kaçınılması gereken maddeler: ' + (cls.length ? 'Özellikle ' + cls.join(', ') + ' sınıfı maddelerle temastan kaçınınız. Ayrıntı için depolama uyumluluğu bölümüne bakınız.' : todo));
    if (row.react && row.react.length) par('Kaydedilmiş reaktif gruplar: ' + row.react.join(', ') + '.');

    h2('11. Toksikolojik bilgiler');
    const tox = (row.h || []).filter((h) => /^H3/.test(h)).map((h) => `${h}: ${S.hText(h) || ''}`);
    if (tox.length) tox.forEach((t) => par('• ' + t)); else par(todo);

    h2('12. Ekolojik bilgiler');
    const eco = (row.h || []).filter((h) => /^H4/.test(h)).map((h) => `${h}: ${S.hText(h) || ''}`);
    if (eco.length) eco.forEach((t) => par('• ' + t)); else par('Çevresel zararlılık ifadesi kaydı bulunamadı. ' + todo);

    h2('13. Bertaraf etme bilgileri');
    par('Atıklar ve kaplar, atık yönetimi mevzuatına uygun olarak lisanslı tesislerde bertaraf edilmelidir (P501).');

    h2('14. Taşımacılık bilgileri');
    kv([['UN numarası', row.un || ''], ['Taşıma tehlike sınıfı', row.dot || ''], ['Uygun sevkiyat adı', ''], ['Ambalaj grubu', '']]);

    h2('15. Mevzuat bilgileri');
    const reg = [];
    reg.push(['REACH/KKDİK kaydı', row.reg ? 'Kayıtlı · EC ' + row.reg : '']);
    reg.push(['SVHC (yüksek önem arz eden madde)', row.svhc ? 'Evet' + (row.svhc.date ? ' · ' + row.svhc.date : '') : 'Kayıt bulunamadı']);
    reg.push(['REACH Ek XVII kısıtlaması', row.rest ? 'Kapsamda' : 'Kayıt bulunamadı']);
    kv(reg);
    par('Bu bölüm AB/ECHA kaynaklı listelerden derlenmiştir; KKDİK kapsamındaki güncel ulusal listelerle doğrulanmalıdır.');

    h2('16. Diğer bilgiler');
    par('Bu güvenlik bilgi formu taslağı MolView tarafından, kamuya açık resmî listelerden derlenen verilerle hazırlanmıştır. Taslaktır ve bağlayıcı değildir; SEA/KKDİK yönetmeliklerine göre yetkili kişi tarafından tamamlanmalı ve onaylanmalıdır.');
    if (lbl.h.length) { par('Kullanılan zararlılık ifadelerinin tam metni:'); lbl.h.forEach((t) => par(t)); }

    return { title: `Güvenlik Bilgi Formu (taslak) — ${name}`, name, blocks: B };
  }
  function modelToHTML(model) {
    const c = company();
    const date = new Date().toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' });
    const body = model.blocks
      .map((b) => {
        if (b.type === 'h2') return `<h2>${esc(b.text)}</h2>`;
        if (b.type === 'p') return `<p>${esc(b.text)}</p>`;
        if (b.type === 'kv') return `<table>${b.items.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>`;
        return '';
      })
      .join('');
    return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(model.title)}</title><style>
      @page { size:A4; margin:16mm; }
      body { font:9.5pt/1.4 'Segoe UI','IBM Plex Sans',Arial,sans-serif; color:#16202f; margin:0; }
      .top { display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid #16202f; padding-bottom:6px; }
      .top img { max-height:40px; max-width:150px; } .co { font-size:8.5pt; color:#5b687d; text-align:right; }
      h1 { font-size:16pt; margin:12px 0 2px; } .sub { color:#5b687d; font-size:8.5pt; margin:0 0 6px; }
      h2 { font-size:10pt; color:#1d4ed8; margin:14px 0 4px; } p { margin:3px 0; }
      table { width:100%; border-collapse:collapse; margin:4px 0; } th,td { text-align:left; vertical-align:top; padding:3px 6px; border:1px solid #e7edf5; font-size:9pt; }
      th { width:34%; background:#f1f4f8; font-weight:500; }
      .wm { color:#b91c1c; font-weight:600; } footer { margin-top:14px; border-top:1px solid #d8e0ea; padding-top:6px; font-size:8pt; color:#5b687d; }
    </style></head><body>
      <div class="top"><div>${c.logo ? `<img src="${esc(c.logo)}" alt="">` : `<b>${esc(c.name || '')}</b>`}</div><div class="co">${esc(c.name)}<br>${esc(c.addr)}${c.phone ? `<br>${esc(c.phone)}` : ''}</div></div>
      <h1>${esc(model.title)}</h1>
      <p class="sub"><span class="wm">TASLAK</span> · ${esc(date)}</p>
      ${body}
      <footer>Taslaktır, bağlayıcı değildir; yetkili kişi tarafından tamamlanıp onaylanmalıdır.</footer>
    </body></html>`;
  }

  // Güvenlik ve mevzuat belgesi (uygunluk raporu, GBF, etiket) projenin Raporlar bölümüne eklenir ve proje
  // çalışma alanına kaydedilir. Tam HTML belgesinin gövdesi alınır; rapor düzenleyicisi beyaz listeyle temizler.
  async function archiveSafetyDoc(name, html) {
    if (!M3D.Report || !M3D.Report.upsert || !current) return '';
    const body = new DOMParser().parseFromString(String(html || ''), 'text/html').body;
    body.querySelectorAll('footer').forEach((f) => { const p = document.createElement('p'); p.textContent = f.textContent; f.replaceWith(p); });
    const r = M3D.Report.upsert({ name, html: body.innerHTML, template: 'mevzuat' });
    if (!r) return '';
    const rec = M3D.Workspace && M3D.Workspace.saveAuto ? await M3D.Workspace.saveAuto() : null;
    if (rec) return `“${r.name}” Raporlar'a eklendi; proje çalışma alanına kaydedildi${rec.docNo ? ` (${rec.docNo})` : ''}.`;
    return `“${r.name}” Raporlar'a eklendi; projeyi kaydetmeyi unutmayın.`;
  }
  const joinMsg = (a, b) => [a, b].filter(Boolean).join(' ');

  async function runSafetyTask(label, fn) {
    setBusy(true, `${label} hazırlanıyor…`);
    try {
      const msg = await fn();
      if (msg) toast(msg);
    } catch (e) {
      toast(`${label} oluşturulamadı: ${e.message}`, 'error');
    } finally {
      setBusy(false);
    }
  }
  $('#safety-report').addEventListener('click', () => {
    if (!safetyRow) return;
    runSafetyTask('Uygunluk raporu', async () => {
      const html = await safetyReportHTML(safetyRow);
      const m = current.entry.meta;
      const archName = `Uygunluk raporu — ${m.label || m.title || 'Madde'}`;
      if (desktop && desktop.exportPDF) {
        const saved = await desktop.exportPDF(html, `${safeName()}-uygunluk-raporu.pdf`);
        return joinMsg(saved ? `Uygunluk raporu kaydedildi: ${saved}` : '', await archiveSafetyDoc(archName, html));
      }
      await archiveSafetyDoc(archName, html);
      const w = window.open('', '_blank');
      if (!w) throw new Error('Açılır pencere engellendi.');
      w.document.write(html);
      w.document.close();
      w.print();
      return 'Yazdırma penceresinden “PDF olarak kaydet”i seçin.';
    });
  });
  $('#safety-sds').addEventListener('click', () => {
    if (!safetyRow) return;
    openSdsChoice();
  });
  $('#safety-label').addEventListener('click', async () => {
    if (!safetyRow || !current) return;
    const m = current.entry.meta;
    const name = m.label || m.title || 'Madde';
    const structure = await moleculeSVG(current.entry, '');
    genLabel(
      { productName: name, identity: m.cid ? 'Bileşik no ' + m.cid : '', pics: safetyRow.pic || [], signal: M3D.Safety.signal(safetyRow.sig), h: safetyRow.h || [], p: safetyRow.p || [], structure },
      safeName()
    );
  });
  function openSdsChoice() {
    sdsChoiceFor(sdsModel(safetyRow), safeName());
  }
  // GBF (PDF/Word) seçim diyaloğu — hem madde hem karışım modeli için ortak
  function sdsChoiceFor(model, baseName) {
    const dlg = $('#sds-dialog');
    $('#sds-name').textContent = model.name;
    dlg.returnValue = '';
    dlg.showModal();
    $('#sds-pdf').onclick = () => {
      dlg.close();
      runSafetyTask('GBF taslağı (PDF)', async () => {
        const html = modelToHTML(model);
        if (desktop && desktop.exportPDF) {
          const saved = await desktop.exportPDF(html, `${baseName}-GBF-taslak.pdf`);
          return joinMsg(saved ? `GBF taslağı kaydedildi: ${saved}` : '', await archiveSafetyDoc(`GBF taslağı — ${model.name}`, html));
        }
        await archiveSafetyDoc(`GBF taslağı — ${model.name}`, html);
        const w = window.open('', '_blank');
        if (!w) throw new Error('Açılır pencere engellendi.');
        w.document.write(html);
        w.document.close();
        w.print();
        return 'Yazdırma penceresinden “PDF olarak kaydet”i seçin.';
      });
    };
    $('#sds-word').onclick = () => {
      dlg.close();
      runSafetyTask('GBF taslağı (Word)', async () => {
        const bytes = M3D.Docx.build(model);
        await saveOutput({ name: `${baseName}-GBF-taslak.docx`, bytes, filterName: 'Word belgesi', ext: 'docx' });
        return joinMsg('GBF taslağı (Word) hazırlandı.', await archiveSafetyDoc(`GBF taslağı — ${model.name}`, modelToHTML(model)));
      });
    };
  }

  // SEA uyumlu yazdırılabilir etiket (PDF). data: { productName, pics, signal, h, p, content, identity }
  function labelHTML(data) {
    const c = company();
    const pics = (data.pics || []).map((p) => `<img src="${ghsSrc(p)}" alt="${esc(GHS_NAMES[p] || p)}">`).join('');
    const hli = (data.h || []).map((code) => `<li><b>${esc(code)}</b> ${esc(hpH(code) || '')}</li>`).join('');
    const pli = (data.p || []).map((code) => `<li><b>${esc(code)}</b> ${esc(hpP(code) || '')}</li>`).join('');
    const sigClass = data.signal === 'Tehlike' ? 'danger' : 'warn';
    const supplier = [c.name, c.addr, [c.phone && 'Tel: ' + c.phone, c.email].filter(Boolean).join(' · ')].filter(Boolean);
    return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(data.productName || 'Etiket')} — Etiket</title><style>
      @page { size:A4; margin:12mm; }
      body { font:10pt/1.4 'Segoe UI','IBM Plex Sans',Arial,sans-serif; color:#111; margin:0; }
      .label { border:2.5px solid #111; border-radius:8px; padding:16px 18px; max-width:150mm; margin:0 auto; }
      .lhead { display:flex; justify-content:space-between; align-items:flex-start; gap:14px; }
      .lmain { flex:1 1 auto; min-width:0; } .lstruct { flex:0 0 42mm; box-sizing:border-box; border:1px solid #d8d8d8; border-radius:6px; padding:6px; text-align:center; }
      .lstruct svg { display:block; width:100%; height:auto; max-height:38mm; } .scap { font-size:8pt; color:#777; margin-top:2px; }
      .prod { font-size:17pt; font-weight:700; margin:0 0 2px; } .ident { color:#444; font-size:9pt; margin:0 0 10px; }
      .pics { display:flex; gap:8px; flex-wrap:wrap; margin:10px 0; } .pics img { width:60px; height:60px; }
      .signal { display:inline-block; font-size:14pt; font-weight:800; letter-spacing:.06em; text-transform:uppercase; padding:4px 16px; border-radius:6px; }
      .signal.danger { background:#f6dada; color:#b91c1c; } .signal.warn { background:#fdf0d5; color:#a16207; }
      h3 { font-size:9.5pt; text-transform:uppercase; letter-spacing:.04em; color:#444; margin:14px 0 4px; }
      ul { margin:4px 0; padding-left:16px; } li { margin:2px 0; font-size:9.5pt; }
      .supplier { margin-top:14px; border-top:1px solid #bbb; padding-top:8px; font-size:9pt; color:#333; }
      .content { margin-top:6px; font-size:10pt; }
      .wm { margin-top:10px; font-size:7.5pt; color:#888; }
    </style></head><body>
      <div class="label">
        <div class="lhead">
          <div class="lmain">
            <p class="prod">${esc(data.productName || 'Ürün')}</p>
            ${data.identity ? `<p class="ident">${esc(data.identity)}</p>` : ''}
            ${pics ? `<div class="pics">${pics}</div>` : ''}
            ${data.signal ? `<p><span class="signal ${sigClass}">${esc(data.signal)}</span></p>` : ''}
          </div>
          ${data.structure ? `<div class="lstruct">${data.structure}<div class="scap">Çizgi-bağ gösterimi</div></div>` : ''}
        </div>
        ${hli ? `<h3>Zararlılık ifadeleri</h3><ul>${hli}</ul>` : ''}
        ${pli ? `<h3>Önlem ifadeleri</h3><ul>${pli}</ul>` : ''}
        ${data.content ? `<p class="content"><b>Net miktar:</b> ${esc(data.content)}</p>` : ''}
        <div class="supplier"><b>Tedarikçi</b><br>${supplier.map(esc).join('<br>') || 'Şirket bilgileri Ayarlar’dan girilmeli.'}</div>
        <p class="wm">Bu etiket MolView ile hesaplama yöntemine göre hazırlanmıştır; bağlayıcı değildir, yetkili kişi tarafından SEA/KKDİK’e göre doğrulanmalıdır.</p>
      </div>
    </body></html>`;
  }
  function genLabel(data, baseName) {
    runSafetyTask('Etiket', async () => {
      await ensureGhsUris();
      const html = labelHTML(data);
      const archName = `Etiket — ${data.productName || 'Madde'}`;
      if (desktop && desktop.exportPDF) {
        const saved = await desktop.exportPDF(html, `${baseName}-etiket.pdf`);
        return joinMsg(saved ? `Etiket kaydedildi: ${saved}` : '', await archiveSafetyDoc(archName, html));
      }
      await archiveSafetyDoc(archName, html);
      const w = window.open('', '_blank');
      if (!w) throw new Error('Açılır pencere engellendi.');
      w.document.write(html);
      w.document.close();
      w.print();
      return 'Yazdırma penceresinden “PDF olarak kaydet”i seçin.';
    });
  }

  /* ---------- Depolama uyumluluğu aracı ---------- */
  async function resolveToCid(text) {
    const t = String(text || '').trim();
    if (!t) return null;
    const mm = /^(?:cid:)?(\d+)$/i.exec(t);
    if (mm) return { cid: Number(mm[1]), label: null };
    const n = Sources.normalizeKey(t);
    for (const it of LIB_INDEX) {
      if (Sources.normalizeKey(it.tr) === n) {
        const m = /^cid:(\d+)$/.exec(it.q);
        if (m) return { cid: Number(m[1]), label: it.tr };
      }
    }
    if (M3D.XL) {
      const x = await M3D.XL.find(n).catch(() => null);
      if (x) return { cid: x.cid, label: x.name };
    }
    return null;
  }
  $('#safety-storage').addEventListener('click', () => {
    $('#storage-result').innerHTML = '';
    $('#storage-dialog').showModal();
  });
  $('#storage-run').addEventListener('click', async () => {
    const S = M3D.Safety;
    if (!S) return;
    // Sahnedeki ve etkin molekül + yazılan satırlar
    const items = [];
    const seen = new Set();
    const add = (cid, label) => {
      if (!cid || seen.has(cid)) return;
      seen.add(cid);
      items.push({ cid, label });
    };
    if (current && !current.info.isMacro && current.entry.meta.cid) add(current.entry.meta.cid, current.entry.meta.label || current.entry.meta.title);
    for (const ov of viewer.overlays) if (ov.entry && ov.entry.meta && ov.entry.meta.cid) add(ov.entry.meta.cid, ov.label || ov.entry.meta.title);
    const unresolved = [];
    for (const line of $('#storage-input').value.split('\n')) {
      const t = line.trim();
      if (!t) continue;
      const r = await resolveToCid(t);
      if (r) add(r.cid, r.label || t);
      else unresolved.push(t);
    }
    if (!items.length) {
      $('#storage-result').innerHTML = '<p class="note">Denetlenecek madde yok. Sahneye molekül ekleyin ya da yukarıya ad/numara yazın.</p>';
      return;
    }
    // Her madde için güvenlik sınıfları
    for (const it of items) {
      const row = await S.get(it.cid).catch(() => null);
      it.classes = row ? S.classesOf(row) : [];
      it.label = it.label || cidLabel(it.cid);
    }
    // İkili uyumsuzluklar
    const pairs = [];
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) {
        let worst = null;
        for (const a of items[i].classes)
          for (const b of items[j].classes) {
            const inc = S.incompat(a, b);
            if (inc && (!worst || sev(inc.severity) > sev(worst.severity))) worst = inc;
          }
        if (worst) pairs.push({ a: items[i], b: items[j], inc: worst });
      }
    pairs.sort((x, y) => sev(y.inc.severity) - sev(x.inc.severity));
    const sevTr = { high: 'Yüksek', medium: 'Orta', low: 'Düşük' };
    let html = `<div class="block-label">Maddeler (${items.length})</div><ul class="store-list">${items
      .map((it) => `<li><b>${esc(it.label)}</b> ${it.classes.length ? it.classes.map((c) => `<span class="chip">${esc(S.className(c))}</span>`).join(' ') : '<span class="muted">sınıf bilgisi yok</span>'}</li>`)
      .join('')}</ul>`;
    if (unresolved.length) html += `<p class="note">Çözümlenemeyen: ${esc(unresolved.join(', '))}</p>`;
    if (pairs.length) {
      html += `<div class="block-label" style="margin-top:10px">Uyumsuzluklar (${pairs.length})</div><ul class="store-warn">${pairs
        .map((pr) => `<li class="sev-${pr.inc.severity}"><span class="sev-tag">${sevTr[pr.inc.severity]}</span> <b>${esc(pr.a.label)}</b> × <b>${esc(pr.b.label)}</b><br><span class="muted">${esc(pr.inc.reason)}</span></li>`)
        .join('')}</ul>`;
    } else {
      html += '<p class="note" style="color:var(--good)">Bilinen bir depolama uyumsuzluğu bulunamadı. Yine de GBF’lerdeki özel koşulları denetleyin.</p>';
    }
    $('#storage-result').innerHTML = html;
  });
  const sev = (s) => (s === 'high' ? 3 : s === 'medium' ? 2 : 1);

  /* ---------- Karışım (formülasyon) sınıflandırması ---------- */
  let mixComps = [];
  let mixClassifier = null;
  async function ensureMixRules() {
    if (mixClassifier || !M3D.Mixture) return mixClassifier;
    try {
      const r = await fetch('data/rules/clp-class.json');
      if (!r.ok) throw new Error('clp-class');
      mixClassifier = M3D.Mixture.create(await r.json());
    } catch (e) {
      console.warn('Karışım sınıflandırma kuralları yüklenemedi:', e);
    }
    return mixClassifier;
  }
  const GHS_NAMES = { GHS01: 'Patlayıcı', GHS02: 'Alevlenir', GHS03: 'Oksitleyici', GHS04: 'Basınçlı gaz', GHS05: 'Aşındırıcı', GHS06: 'Toksik', GHS07: 'Zararlı/tahriş edici', GHS08: 'Ciddi sağlık tehlikesi', GHS09: 'Çevreye zararlı' };
  const hpH = (code) => (M3D.Safety ? M3D.Safety.hText(code) : null) || '';
  const hpP = (code) => (M3D.Safety ? M3D.Safety.pText(code) : null) || '';

  function renderMixTable() {
    const el = $('#mix-table');
    if (!el) return;
    if (!mixComps.length) {
      el.innerHTML = '<tr><td class="muted" style="padding:6px 2px">Henüz bileşen eklenmedi.</td></tr>';
      return;
    }
    el.innerHTML =
      '<tr><th>Bileşen</th><th>%</th><th>Zararlılık</th><th aria-label="Kaldır"></th></tr>' +
      mixComps
        .map(
          (c, i) =>
            `<tr><td>${esc(c.name)}</td>` +
            `<td><input type="number" class="mix-row-pct" data-i="${i}" min="0" max="100" step="0.1" value="${c.percent || ''}" aria-label="${esc(c.name)} yüzdesi"></td>` +
            `<td class="mix-h">${c.h && c.h.length ? c.h.map((h) => `<span class="hp-code">${esc(h)}</span>`).join(' ') : '<span class="muted">—</span>'}</td>` +
            `<td><button type="button" class="mix-rm" data-rm="${i}" aria-label="Kaldır">×</button></td></tr>`
        )
        .join('');
    el.querySelectorAll('.mix-row-pct').forEach((inp) =>
      inp.addEventListener('input', () => {
        mixComps[+inp.dataset.i].percent = parseFloat(inp.value) || 0;
        renderMixResult();
      })
    );
    el.querySelectorAll('.mix-rm').forEach((b) =>
      b.addEventListener('click', () => {
        mixComps.splice(+b.dataset.rm, 1);
        renderMixTable();
        renderMixResult();
      })
    );
  }
  function renderMixResult() {
    const el = $('#mix-result');
    if (!el) return;
    if (!mixClassifier) {
      el.innerHTML = '<p class="note">Sınıflandırma kuralları yüklenemedi.</p>';
      return;
    }
    if (!mixComps.some((c) => c.percent > 0)) {
      el.innerHTML = '<p class="note">Sınıflandırma için en az bir bileşene yüzde girin.</p>';
      return;
    }
    const r = mixClassifier.classify(mixComps);
    const chunks = [];
    if (r.pictograms.length)
      chunks.push(`<div class="ghs-row">${r.pictograms.map((c) => `<img src="assets/ghs/${c}.svg" width="46" height="46" alt="${esc(GHS_NAMES[c] || c)}" title="${esc(GHS_NAMES[c] || c)}">`).join('')}</div>`);
    if (r.signal) chunks.push(`<div class="ghs-signal ${r.signal === 'D' ? 'danger' : 'warn'}">${esc(r.signalText)}</div>`);
    if (r.classes.length) {
      const EPL = (M3D.Mixture && M3D.Mixture.EP_LABEL) || {};
      const CATL = (M3D.Mixture && M3D.Mixture.CAT_LABEL) || {};
      chunks.push(
        `<div class="hp-block"><div class="block-label">Tehlike sınıfları</div><ul class="hp-list plain">${r.classes
          .map((c) => `<li><span>${esc(EPL[c.ep] || c.ep)}</span><span class="muted"> · </span><span>${esc(CATL[c.cat] || c.cat)}</span></li>`)
          .join('')}</ul></div>`
      );
    }
    else chunks.push('<p class="note" style="color:var(--good)">Hesaplama yöntemine göre sağlık/çevre sınıflandırması tetiklenmedi. Fiziksel tehlikeler (alevlenirlik vb.) ayrıca değerlendirilmelidir.</p>');
    if (r.h.length)
      chunks.push(`<div class="hp-block"><div class="block-label">Zararlılık ifadeleri</div><ul class="hp-list">${r.h.map((c) => `<li><span class="hp-code">${esc(c)}</span> ${esc(hpH(c) || '—')}</li>`).join('')}</ul></div>`);
    if (r.p.length)
      chunks.push(`<details class="hp-block"><summary><span class="block-label">Önlem ifadeleri</span> <span class="muted">(${r.p.length})</span></summary><ul class="hp-list">${r.p.map((c) => `<li><span class="hp-code">${esc(c)}</span> ${esc(hpP(c) || '—')}</li>`).join('')}</ul></details>`);
    if (r.notes.length) chunks.push(`<ul class="mix-notes">${r.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`);
    el.innerHTML = chunks.join('');
  }
  function addMixComp(name, percent, h) {
    mixComps.push({ name: name, percent: percent || 0, h: h || [] });
    renderMixTable();
    renderMixResult();
  }
  async function mixAddFromQuery(q, pct) {
    const t = String(q || '').trim();
    if (!t) return;
    const r = await resolveToCid(t);
    let name = t;
    let h = [];
    if (r) {
      name = r.label || cidLabel(r.cid);
      if (M3D.Safety) {
        const row = await M3D.Safety.get(r.cid).catch(() => null);
        if (row && row.h) h = row.h.slice();
      }
    }
    addMixComp(name, pct, h);
  }
  const mixBtn = $('#safety-mixture');
  if (mixBtn)
    mixBtn.addEventListener('click', async () => {
      await ensureMixRules();
      if (!mixComps.length && safetyRow && current && current.entry.meta) {
        addMixComp(current.entry.meta.label || current.entry.meta.title || 'Etkin madde', 0, (safetyRow.h || []).slice());
      } else {
        renderMixTable();
        renderMixResult();
      }
      $('#mixture-dialog').showModal();
    });
  const mixAddBtn = $('#mix-add-btn');
  if (mixAddBtn)
    mixAddBtn.addEventListener('click', async () => {
      await mixAddFromQuery($('#mix-input').value, parseFloat($('#mix-pct').value) || 0);
      $('#mix-input').value = '';
      $('#mix-pct').value = '';
      $('#mix-input').focus();
    });
  const mixInput = $('#mix-input');
  if (mixInput)
    mixInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        $('#mix-add-btn').click();
      }
    });
  const mixManualAdd = $('#mix-madd');
  if (mixManualAdd)
    mixManualAdd.addEventListener('click', () => {
      const name = $('#mix-mname').value.trim() || 'Bileşen ' + (mixComps.length + 1);
      const pct = parseFloat($('#mix-mpct').value) || 0;
      const h = $('#mix-mh').value.trim().toUpperCase().split(/[\s,;]+/).filter((x) => /^(H|EUH)\d/.test(x));
      addMixComp(name, pct, h);
      $('#mix-mname').value = '';
      $('#mix-mpct').value = '';
      $('#mix-mh').value = '';
    });
  const mixClear = $('#mix-clear');
  if (mixClear)
    mixClear.addEventListener('click', () => {
      mixComps = [];
      renderMixTable();
      renderMixResult();
    });
  function mixSlug(name) {
    const map = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' };
    return (
      String(name || 'karisim')
        .trim()
        .toLowerCase()
        .replace(/[çğıöşü]/g, (x) => map[x] || x)
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 50) || 'karisim'
    );
  }
  const mixName = () => ($('#mix-name') && $('#mix-name').value.trim()) || 'Karışım';
  // Karışım için 16 bölüm GBF modeli (sdsModel ile aynı blok biçimi)
  function sdsModelMix(name, comps, r) {
    const c = company();
    const todo = 'Doldurulacak';
    const B = [];
    const h2 = (t) => B.push({ type: 'h2', text: t });
    const kv = (items) => B.push({ type: 'kv', items: items.map(([k, v]) => [k, v == null || v === '' ? todo : String(v)]) });
    const par = (t) => B.push({ type: 'p', text: t });

    h2('1. Madde / karışım ve şirket / iş sahibinin tanıtımı');
    kv([['Ürün adı (karışım)', name], ['Ürün tipi', 'Karışım'], ['Önerilen kullanım', ''], ['Tedarikçi', c.name], ['Adres', c.addr], ['Telefon', c.phone], ['E-posta', c.email], ['Acil durum telefonu', c.emergency]]);

    h2('2. Zararlılık tanımlaması');
    kv([['Uyarı kelimesi', r.signalText || todo], ['Piktogramlar', r.pictograms.map((p) => GHS_NAMES[p] || p).join(', ')]]);
    if (r.h.length) { par('Zararlılık ifadeleri:'); r.h.forEach((code) => par('• ' + code + ': ' + (hpH(code) || ''))); } else par('Zararlılık ifadesi: ' + todo);
    if (r.p.length) { par('Önlem ifadeleri:'); r.p.forEach((code) => par('• ' + code + ': ' + (hpP(code) || ''))); }
    par('Sınıflandırma, SEA/CLP hesaplama yöntemiyle bileşenlerin tehlike verilerinden türetilmiştir.');
    if (r.notes && r.notes.length) r.notes.forEach((n) => par('Not: ' + n));

    h2('3. Bileşim / içindekiler hakkında bilgi');
    par('Karışımın bileşenleri ve kütlece konsantrasyonları:');
    comps.forEach((comp) => par('• ' + comp.name + ' — %' + (comp.percent || 0) + ' — ' + (comp.h && comp.h.length ? comp.h.join(', ') : 'sınıflandırma verisi girilmedi')));
    par('CAS/EC numaraları ve varsa özel konsantrasyon sınırları ' + todo.toLowerCase() + '.');

    h2('4. İlk yardım önlemleri');
    par('Genel: Şüphe duyulması veya belirti görülmesi halinde tıbbi yardım alınız.');
    par('Soluma: Kişiyi temiz havaya çıkarınız; rahat nefes alabileceği konumda dinlendiriniz.');
    par('Cilt: Kirlenmiş giysileri çıkarınız, cildi bol su ile yıkayınız.');
    par('Göz: Birkaç dakika bol su ile dikkatlice durulayınız; kolaysa kontak lensleri çıkarınız.');
    par('Yutma: Ağzı çalkalayınız, kusturmaya çalışmayınız, derhal Zehir Danışma Merkezini (' + c.emergency + ') arayınız.');

    h2('5. Yangınla mücadele önlemleri');
    kv([['Uygun söndürücüler', 'Köpük, kuru kimyasal toz, karbondioksit (CO₂)'], ['Özel tehlikeler', r.h.some((h) => /^H22/.test(h)) ? 'Alevlenir bileşen içerebilir' : todo]]);

    h2('6. Kaza sonucu yayılmaya karşı önlemler');
    par('Ateşleme kaynaklarını uzaklaştırınız, ortamı havalandırınız, kişisel koruyucu ekipman kullanınız.');
    par('Dökülen madde emici (kum, vermikülit) ile toplanmalı ve mevzuata uygun bertaraf edilmelidir.' + (r.h.some((h) => /^H41/.test(h)) ? ' Karışım sucul ortam için tehlikelidir; çevreye yayılmasını önleyiniz.' : ' Kanalizasyona ve çevreye verilmesini önleyiniz.'));

    h2('7. Elleçleme ve depolama');
    par('Elleçleme: İyi havalandırılan alanda çalışınız; göz, cilt ve giysi temasından kaçınınız.');
    par('Depolama: Kabı sıkıca kapalı; serin, kuru, iyi havalandırılan yerde saklayınız.');

    h2('8. Maruz kalma kontrolleri / kişisel korunma');
    kv([['Mesleki maruz kalma sınır değeri', ''], ['Solunum koruması', 'Yetersiz havalandırmada uygun maske'], ['El koruması', 'Dirençli koruyucu eldiven'], ['Göz koruması', 'Koruyucu gözlük / yüz siperi']]);

    h2('9. Fiziksel ve kimyasal özellikler');
    kv([['Görünüm', ''], ['Koku', ''], ['pH', ''], ['Parlama noktası', ''], ['Yoğunluk', ''], ['Suda çözünürlük', '']]);

    h2('10. Kararlılık ve tepkime');
    par('Kararlılık: Önerilen koşullarda kararlıdır.');
    par('Kaçınılması gereken durumlar/maddeler: ' + todo + '. Bileşenlerin birbiriyle ve diğer maddelerle uyumluluğu denetlenmelidir.');

    h2('11. Toksikolojik bilgiler');
    const tox = r.h.filter((h) => /^H3/.test(h));
    if (tox.length) tox.forEach((h) => par('• ' + h + ': ' + (hpH(h) || ''))); else par(todo);

    h2('12. Ekolojik bilgiler');
    const eco = r.h.filter((h) => /^H4/.test(h));
    if (eco.length) eco.forEach((h) => par('• ' + h + ': ' + (hpH(h) || ''))); else par('Çevresel zararlılık ifadesi türetilmedi. ' + todo);

    h2('13. Bertaraf etme bilgileri');
    par('Atıklar ve kaplar, atık yönetimi mevzuatına uygun olarak lisanslı tesislerde bertaraf edilmelidir (P501).');

    h2('14. Taşımacılık bilgileri');
    kv([['UN numarası', ''], ['Taşıma tehlike sınıfı', ''], ['Uygun sevkiyat adı', ''], ['Ambalaj grubu', '']]);
    par('Karışımın taşıma sınıflandırması bileşenlerine ve biçimine göre ayrıca belirlenmelidir.');

    h2('15. Mevzuat bilgileri');
    par('Bileşenlerin REACH/KKDİK kaydı, SVHC ve Ek XVII durumu tek tek denetlenmelidir. ' + todo);

    h2('16. Diğer bilgiler');
    par('Bu güvenlik bilgi formu taslağı, karışım bileşenlerinin tehlike verilerinden SEA/CLP hesaplama yöntemiyle hazırlanmıştır. Taslaktır ve bağlayıcı değildir; yetkili kişi tarafından tamamlanmalı ve onaylanmalıdır.');
    if (r.h.length) { par('Kullanılan zararlılık ifadelerinin tam metni:'); r.h.forEach((code) => par(code + ': ' + (hpH(code) || ''))); }

    return { title: `Güvenlik Bilgi Formu (taslak) — ${name}`, name, blocks: B };
  }
  const mixSdsBtn = $('#mix-sds');
  if (mixSdsBtn)
    mixSdsBtn.addEventListener('click', () => {
      if (!mixClassifier) return toast('Sınıflandırma kuralları yüklenemedi.', 'error');
      if (!mixComps.some((x) => x.percent > 0)) return toast('Önce bileşen ve yüzde girin.', 'error');
      const r = mixClassifier.classify(mixComps);
      sdsChoiceFor(sdsModelMix(mixName(), mixComps, r), mixSlug(mixName()));
    });
  const mixLabelBtn = $('#mix-label');
  if (mixLabelBtn)
    mixLabelBtn.addEventListener('click', () => {
      if (!mixClassifier) return toast('Sınıflandırma kuralları yüklenemedi.', 'error');
      if (!mixComps.some((x) => x.percent > 0)) return toast('Önce bileşen ve yüzde girin.', 'error');
      const r = mixClassifier.classify(mixComps);
      genLabel({ productName: mixName(), pics: r.pictograms, signal: r.signalText, h: r.h, p: r.p }, mixSlug(mixName()));
    });

  /* ---------- Toplu analiz tablosu ---------- */
  async function resolveSmiles(text) {
    const t = String(text || '').trim();
    if (M3D.TableView.looksLikeSmiles(t)) return { smiles: t };
    const r = await resolveToCid(t);
    if (r && M3D.XL) {
      const smi = await Sources.xlSmiles(r.cid);
      if (smi) return { smiles: smi, cid: r.cid, name: r.label };
    }
    return null;
  }
  const tableCtl = M3D.TableView.create({
    els: {
      scroll: $('#table-scroll'), sizer: $('#table-sizer'), rows: $('#table-rows'), status: $('#table-status'),
      compute: $('#table-compute'), exportBtn: $('#table-export'), chartsBtn: $('#table-charts'), sarBtn: $('#table-sar'), clear: $('#table-clear'), filter: $('#table-filter-preset'), tabs: $('#table-tabs'),
    },
    storage: desktop && desktop.docs ? desktop.docs('tables') : null,
    resolve: resolveSmiles,
    engine: () => Engine,
    safety: () => M3D.Safety,
    num,
    toast,
    onOpen: (r) => {
      setView('3d');
      if (r.cid) loadQuery(`cid:${r.cid}`, 'auto', r.name);
      else if (r.smiles) loadQuery(`smiles:${r.smiles}`, 'smiles', r.name);
      else if (r.input) showText(`${(r.name || 'molekul').replace(/[^\p{L}\p{N}]+/gu, '-')}.mol`, r.input);
    },
    onOpenCalc: (id) => M3D.calcOpen && M3D.calcOpen(id),
    onChange: () => syncBatch(false),
  });

  M3D.table = tableCtl;
  window.addEventListener('pagehide', () => tableCtl.flushSync());
  tableCtl.restore().catch((e) => console.error(e));
  /** Hesap ekranından tabloya kayıt (js/calc-ui.js). */
  const calcTable = {
    job: (rec) => tableCtl.saveRow({ key: `job:${rec.state.id}`, name: rec.state.title || rec.state.formula || rec.state.id, calcId: rec.state.id, values: M3D.TableSave.summaryValues(rec) }),
    sheet: (o) => { if (!o.rows.length) return Promise.reject(new Error('Kaydedilecek satır yok.')); return tableCtl.saveSheet({ origin: o.origin, name: o.title, head: o.head, rows: o.rows }); },
  };

  /* ---------- Tablodan toplu hesap ---------- */
  const batch = M3D.CalcBatch && desktop && desktop.qm ? M3D.CalcBatch.create({
    table: tableCtl, qm: desktop.qm, engine: () => Engine, resolve: resolveSmiles, toast,
    current: () => (M3D.calcCtl ? M3D.calcCtl.getModel() : null),
    estimate: (m, x) => (M3D.calcCtl ? M3D.calcCtl.estimateFor(m, x) : null),
    ready: async () => { if (!M3D.calcCtl) return false; await M3D.calcCtl.refreshStatus(); return M3D.calcCtl.engineReady(); }, // Hesap ekranı hiç açılmamış olabilir
    onChange: () => syncBatch(),
  }) : null;
  M3D.calcBatch = batch;
  function syncBatch(tell = true) {
    const b = $('#table-qm');
    b.hidden = !batch;
    const st = batch && batch.state();
    const busy = !!(st && st.busy);
    b.hidden = b.hidden || (!busy && tableCtl.sheet.kind !== 'mol');
    b.disabled = !busy && !tableCtl.hasRows();
    b.textContent = busy ? 'Toplu hesabı durdur' : 'Toplu hesap…';
    if (st && tell) batch.say(busy ? `Toplu hesap sürüyor: ${num(st.done, 0)} / ${num(st.total, 0)}${st.failed ? ` · ${num(st.failed, 0)} hata` : ''}` : st.stopped ? 'Toplu hesap durduruldu; biten satırların sonuçları tabloda.' : `Toplu hesap bitti: ${num(st.total - st.failed, 0)} / ${num(st.total, 0)} satır. Durum hücresine tıklayınca hesap açılır.`);
  }
  function batchPlan() {
    const p = batch.plan($('#table-qm-pick').value);
    const t = M3D.CalcData.TEMPLATES.find((x) => x.id === $('#table-qm-pick').value);
    $('#table-qm-desc').textContent = p.error || (t ? t.desc || '' : M3D.CalcSetup.methodLabel(p.model));
    $('#table-qm-time').textContent = p.jobs.length ? `${num(p.jobs.length, 0)} hesap · toplam yaklaşık ${M3D.QMUnits.duration(p.seconds)}` : '';
    const skip = $('#table-qm-skip');
    skip.hidden = !p.skipped.length;
    skip.innerHTML = p.skipped.slice(0, 50).map((s) => `<li><b data-noi18n>${esc(s.row.name || s.row.smiles || String(s.row.id))}</b>: <span>${esc(s.msg)}</span></li>`).join('');
    $('#table-qm-start').disabled = !p.jobs.length;
    return p;
  }
  async function openBatch() {
    const pick = $('#table-qm-pick');
    const keep = pick.value;
    pick.innerHTML = M3D.CalcBatch.PICKS.map((id) => M3D.CalcData.TEMPLATES.find((t) => t.id === id)).filter(Boolean).map((t) => `<option value="${t.id}">${esc(t.name)} · ${esc(M3D.CalcSetup.methodLabel(M3D.CalcBatch.modelFor(t.id)))}</option>`).join('')
      + '<option value="current">Hesap ekranındaki kurulum</option>';
    if (keep) pick.value = keep;
    $('#table-qm-start').disabled = true;
    for (const id of ['desc', 'time']) $(`#table-qm-${id}`).textContent = '';
    $('#table-qm-skip').hidden = true;
    const line = $('#table-qm-rows');
    line.textContent = 'Yapılar hazırlanıyor…';
    const dlg = $('#table-qm-dialog');
    dlg.showModal();
    if (M3D.calcCtl) await M3D.calcCtl.refreshStatus();
    const r = await batch.prepare((k, n) => { line.textContent = `Yapılar hazırlanıyor… ${num(k, 0)} / ${num(n, 0)}`; });
    if (!dlg.open) return;
    const all = tableCtl.viewCount();
    line.textContent = `${num(r.ok, 0)} satırın 3B yapısı hazır${r.bad ? `, ${num(r.bad, 0)} satır atlanacak` : ''}${all > M3D.CalcBatch.MAX ? ` (ilk ${M3D.CalcBatch.MAX} satır alındı)` : ''}. Süzgeç uygulandıysa yalnız görünen satırlar hesaplanır.`;
    batchPlan();
  }
  $('#table-qm').addEventListener('click', () => {
    const st = batch && batch.state();
    if (st && st.busy) batch.stop();
    else if (batch) openBatch().catch((e) => toast(e.message, 'error'));
  });
  $('#table-qm-pick').addEventListener('change', () => batchPlan());
  $('#table-qm-start').addEventListener('click', () => {
    $('#table-qm-dialog').close();
    batch.start($('#table-qm-pick').value).catch((e) => toast(e.message, 'error'));
  });
  $('#table-import').addEventListener('click', () => $('#table-file').click());
  $('#table-file').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) tableCtl.importFile(f);
    e.target.value = '';
  });
  $('#table-paste').addEventListener('click', () => {
    $('#table-paste-input').value = '';
    $('#table-paste-dialog').showModal();
  });
  $('#table-paste-add').addEventListener('click', () => {
    const t = $('#table-paste-input').value;
    $('#table-paste-dialog').close();
    if (t.trim()) tableCtl.addFromText(t);
  });
  $('#table-compute').addEventListener('click', () => {
    setBusy(true, 'Hesaplanıyor…');
    tableCtl.compute().finally(() => setBusy(false));
  });
  $('#table-filter-preset').addEventListener('change', (e) => tableCtl.setFilter(e.target.value));
  $('#table-clear').addEventListener('click', () => { tableCtl.clear(); if (batch) batch.clear(); });
  $('#table-export').addEventListener('click', () => {
    if (!tableCtl.hasRows()) return;
    $('#table-export-dialog').showModal();
  });
  $('#table-charts').addEventListener('click', () => {
    if (!tableCtl.hasRows() || !M3D.TableCharts) return;
    M3D.TableCharts.open({
      doc: document,
      matrix: () => tableCtl.matrix(),
      openRow: (i) => tableCtl.openRow(i),
      canOpen: (i) => tableCtl.canOpen(i),
      save: saveData,
      toSheet: (g) => saveSheetOf({ origin: `tablo|${g.title}`, name: g.title, head: g.head, rows: g.rows }),
    });
  });
  $('#table-doe').addEventListener('click', () => {
    if (!M3D.DoECard) return;
    M3D.DoECard.open({
      doc: document,
      data: () => tableCtl.matrix(),
      sheet: (g) => saveSheetOf(g),
      save: (data, name, kind) => saveData(data, name, kind),
      toast,
      title: () => tableCtl.sheet.name,
    });
  });
  $('#table-sar').addEventListener('click', () => {
    if (!tableCtl.hasRows() || !M3D.SARCard) return;
    if (!M3D.ChemEngine || !M3D.ChemEngine.available()) { toast('SAR çözümlemesi masaüstü uygulamasında çalışır.', 'error'); return; }
    M3D.SARCard.open({
      data: () => tableCtl.sarRows(),
      engine: M3D.ChemEngine,
      pick: (ids) => tableCtl.setPick(ids),
      open: (id) => tableCtl.openId(id),
      toast,
      save: (data, name, kind) => saveData(data, name, kind),
      sheet: (g) => saveSheetOf(g),
      title: () => tableCtl.sheet.name,
    });
  });
  $$('[data-texp]').forEach((b) =>
    b.addEventListener('click', async () => {
      $('#table-export-dialog').close();
      const fmt = b.dataset.texp;
      if (fmt === 'pdf') return exportTablePDF();
      const out = tableCtl.exportData(fmt);
      await saveOutput({ name: `${tableCtl.sheet.name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'analiz'}.${out.ext}`, text: out.text, bytes: out.bytes, filterName: out.name, ext: out.ext });
    }),
  );
  async function exportTablePDF() {
    const out = tableCtl.exportData('pdf');
    const c = company();
    const date = new Date().toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' });
    const head = `<tr>${out.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>`;
    const body = out.body.slice(0, 2000).map((r) => `<tr>${r.map((v) => `<td>${esc(typeof v === 'number' ? num(v, 2) : v)}</td>`).join('')}</tr>`).join('');
    const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(tableCtl.sheet.name)}</title><style>
      @page { size:A4 landscape; margin:12mm; } body { font:7.5pt/1.3 'Segoe UI',Arial,sans-serif; color:#16202f; margin:0; }
      .top { display:flex; justify-content:space-between; border-bottom:2px solid #16202f; padding-bottom:6px; } .top img { max-height:36px; }
      h1 { font-size:14pt; margin:10px 0 2px; } .sub { color:#5b687d; font-size:8pt; margin:0 0 8px; }
      table { width:100%; border-collapse:collapse; } th,td { border:1px solid #e7edf5; padding:2px 4px; text-align:left; white-space:nowrap; }
      th { background:#f1f4f8; } td:nth-child(2) { font-family:monospace; font-size:6.5pt; max-width:50mm; overflow:hidden; text-overflow:ellipsis; }
      footer { margin-top:10px; font-size:7pt; color:#5b687d; }
    </style></head><body>
      <div class="top"><div>${c.logo ? `<img src="${esc(c.logo)}">` : `<b>${esc(c.name || 'MolView')}</b>`}</div><div class="sub">${esc(c.name)}<br>${esc(date)}</div></div>
      <h1>${esc(tableCtl.sheet.name)}</h1><p class="sub">${num(out.rows, 0)} ${tableCtl.sheet.kind === 'data' ? 'satır' : 'molekül'}${out.rows > 2000 ? ' (ilk 2000 gösteriliyor)' : ''}</p>
      <table>${head}${body}</table><footer>MolView ile oluşturuldu. Hesaplanan değerler tahmindir.</footer></body></html>`;
    if (desktop && desktop.exportPDF) {
      const saved = await desktop.exportPDF(html, 'toplu-analiz.pdf');
      if (saved) toast(`PDF kaydedildi: ${saved}`);
    } else {
      const w = window.open('', '_blank');
      if (w) {
        w.document.write(html);
        w.document.close();
        w.print();
      }
    }
  }

  // Pencereleri kapatan düğmeler (CSP satır içi işleyiciye izin vermez)
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-close-dialog]');
    if (b) {
      const dlg = b.closest('dialog');
      if (dlg) dlg.close();
    }
  });

  /* ---------- Yerleştirme (protein-ligand) ---------- */
  const dockCtl = M3D.Dock.create({
    els: {
      pane: $('#dock-pane'), side: $('#dock-side'), viewer: $('#dock-viewer'),
      results: $('#dock-poses'), file: $('#dock-receptor-file'),
    },
    engine: () => Engine,
    dockEngine: M3D.DockEngine,
    getCurrent: () => current,
    toCalc: (cluster, title) => { setView('calc'); return M3D.calcCtl.openCluster(cluster, title); },
    // Pozu ana sahneye alır: hazırlanmış protein yapı olarak açılır, poz ek yapı olur
    toScene: async ({ receptor, pose, name }) => {
      if (receptor) await showEntry({ data: receptor, format: 'pdb', name: `${name} · protein`, meta: {} });
      await setView('3d');
      if (pose) {
        try { viewer.addOverlay({ data: pose, format: 'mol', meta: {} }, { color: '#2aa66b', zoom: false }); } catch (e) { toast(e.message, 'error'); }
      }
    },
    // Poz + protein ile 2B etkileşim diyagramını açar
    toDiagram: async ({ receptor, pose, name }) => {
      if (receptor) await showEntry({ data: receptor, format: 'pdb', name: `${name} · protein`, meta: {} });
      await setView('3d');
      if (pose) { try { viewer.addOverlay({ data: pose, format: 'mol', meta: {} }, { color: '#2aa66b', zoom: false }); } catch { /* ek yapı eklenemedi */ } }
      if (M3D.IxDesigner && M3D.IxDesigner.open) M3D.IxDesigner.open();
    },
    askLigand: () => { $('#dock-ligand-input').value = ''; $('#dock-ligand-dialog').showModal(); },
    askExport: () => $('#dock-export-dialog').showModal(),
    fromDrawing: async () => {
      let text = null;
      try { text = M3D.DrawBoard && M3D.DrawBoard.isOpen() ? await M3D.DrawBoard.molfile() : null; } catch { text = null; }
      if (text && /^\s*\S/.test(text) && /[A-Za-z]/.test(text)) dockCtl.setLigandText(text, 'Çizim');
      else toast('Çizim tahtasında bir yapı yok; önce Çizim ekranında molekülü çizin.', 'error');
    },
    // Koşuyu açık belgenin eklerine yazar (proje dosyasına "yerlestirme" alanı olarak gider)
    saveRun: (rec) => {
      if (!M3D.Extras) return 0;
      let n = 0;
      M3D.Extras.change((x) => {
        const list = [...(x.docks || []), rec].slice(-M3D.Extras.MAX.docks);
        x.docks = M3D.Extras.clean({ docks: list }, viewer.atoms.length || Infinity).docks;
        n = x.docks.length;
      }, 'Yerleştirme kaydı');
      return n;
    },
    toast, setBusy, num, esc, company,
    exportPDF: (html, name) => (desktop && desktop.exportPDF ? desktop.exportPDF(html, name) : Promise.resolve(null)),
    saveOutput,
  });
  M3D.dockCtl = dockCtl; // testler ve betik konsolu için
  $('#dock-receptor-file').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const text = await f.text();
    dockCtl.setReceptor(text, f.name.replace(/\.[^.]+$/, ''));
  });
  $('#dock-ligand-add').addEventListener('click', () => {
    const t = $('#dock-ligand-input').value;
    $('#dock-ligand-dialog').close();
    if (t.trim()) dockCtl.setLigandText(t);
  });
  $$('[data-dexp]').forEach((b) =>
    b.addEventListener('click', () => {
      $('#dock-export-dialog').close();
      const kind = b.dataset.dexp;
      if (kind === 'pdf') dockCtl.exportReport();
      else dockCtl.exportPose(kind);
    }),
  );

  /* ---------- Serbest enerji yüzeyi ---------- */
  const felCtl = M3D.FelStudio.create({
    els: { pane: $('#fel-pane'), file: $('#fel-file') },
    toast, company, saveOutput,
    version: async () => { try { return desktop && desktop.info ? (await desktop.info()).version || '' : ''; } catch { return ''; } },
    getCurrent: () => current,
    getAtoms: () => viewer.atoms || [],
    close: () => setView('3d'),
    find: async (q) => { const ok = await loadQuery(q); if (ok && F2.view !== 'fel') setView('fel'); return !!ok; },
    openFile: async (file) => { const was = current; await loadFile(file); setView('fel'); return !!current && current !== was; },
    exportPDF: (html, name) => (desktop && desktop.exportPDF ? desktop.exportPDF(html, name) : Promise.resolve(null)),
    log: (e) => { if (M3D.Activity) M3D.Activity.log(e); },
    canAsk: () => !!M3D.Assistant, // asistan bu dosyadan sonra yüklenir; düğme çizilirken sorulur
    ask: (text) => { M3D.Assistant.open(); return M3D.Assistant.send(text); },
    toScene: async ({ pdb, name }) => { await showEntry({ data: pdb, format: 'pdb', name, meta: { title: name, felFrame: true } }); await setView('3d'); },
    saved: () => (M3D.Extras ? M3D.Extras.get().fels || [] : []),
    saveRun: (rec) => {
      if (!M3D.Extras) return 0;
      let n = 0;
      M3D.Extras.change((x) => {
        x.fels = M3D.Extras.clean({ fels: [...(x.fels || []), rec].slice(-M3D.Extras.MAX.fels) }, viewer.atoms.length || Infinity).fels;
        n = x.fels.length;
      }, 'Serbest enerji kaydı');
      return n;
    },
  });
  M3D.felCtl = felCtl; // testler ve betik konsolu için

  /* ---------- ADMET çalışma ekranı ---------- */
  const admetCtl = M3D.AdmetStudio.create({
    els: { pane: $('#admet-pane') },
    toast,
    getCurrent: () => current,
    close: () => setView('3d'),
    saveOutput: ({ name, text, filterName }) => saveOutput({ name, text, filterName, ext: (name.split('.').pop() || 'txt') }),
    exportPDF: (html, name) => (desktop && desktop.exportPDF ? desktop.exportPDF(html, name) : Promise.resolve(null)),
    addToReport: (html) => {
      if (!M3D.Report) return false;
      const r = M3D.Report.upsert({ name: `ADMET – ${current ? entryLabel(current.entry) : T('Molekül')}`, html, template: 'admet' });
      if (r) M3D.Report.open(r.id);
      return !!r;
    },
    log: (e) => { if (M3D.Activity) M3D.Activity.log(e); },
  });
  M3D.admetCtl = admetCtl; // testler ve betik konsolu için

  /* ---------- Hesap ekranı (kuantum kimya) ---------- */
  function calcMolecule() {
    if (!current || !viewer.atoms || !viewer.atoms.length || current.info.isMacro) return null;
    const p = (current.entry.meta && current.entry.meta.props) || {};
    const charge = Number.isFinite(+p.Charge) ? Math.round(+p.Charge) : 0;
    const cif = current.entry.format === 'cif' ? current.entry.data : null; // kristal hesabı birim hücreyi buradan alır
    return { atoms: viewer.atoms.map((a) => ({ elem: a.elem, x: a.x, y: a.y, z: a.z })), charge, title: entryLabel(current.entry), ...(cif ? { cif } : {}) };
  }
  async function calcShowStructure(title, xyz, opts = {}) {
    const entry = Sources.fromText('hesap.xyz', xyz);
    entry.meta = { ...entry.meta, source: 'Hesap', title, label: title, props: { Charge: Number(opts.charge) || 0 } };
    if (current && !current.info.isMacro) {
      const ov = viewer.addOverlay(entry);
      ov.label = title;
      markDirty();
      renderScene();
    } else {
      await showEntry(entry);
    }
    setView('3d');
  }
  function calcAddToProject(rec) {
    if (!rec || typeof rec.id !== 'string') return;
    const i = projectCalcs.findIndex((c) => c.id === rec.id);
    if (i >= 0) projectCalcs[i] = rec;
    else {
      if (projectCalcs.length >= PROJECT_CALCS_MAX) {
        toast(`Bir projede en çok ${PROJECT_CALCS_MAX} hesap saklanır.`, 'error');
        return;
      }
      projectCalcs.push(rec);
    }
    markDirty();
    if (M3D.calcCtl) M3D.calcCtl.setProjectRecords(projectCalcs);
    (calcWindow ? calcWindow.toast : toast)(i >= 0 ? 'Projedeki hesap kaydı güncellendi.' : 'Hesap projeye eklendi; projeyi kaydettiğinizde saklanır.');
  }
  const paneBridge = M3D.PaneWindow && desktop && desktop.paneWindows;
  // Ayrı penceredeki ekrandan ana pencereye geçen işler ana pencereyi öne getirir
  if (M3D.Report && $('#report-pane')) {
    reportWindow = paneBridge ? M3D.PaneWindow.create({
      kind: 'report', url: 'rapor.html', label: 'Rapor', failed: 'Rapor penceresi açılamadı.',
      pane: $('#report-pane'), bridge: paneBridge, toast,
      onAdopt: () => M3D.Report.moved(),
      onHome: () => M3D.Report.moved(),
      onKey: (e) => M3D.Report.onKey(e),
      onHidden: () => rebindReport(),
    }) : null;
    M3D.reportWindow = reportWindow;
    /** Rapor ekranını ana pencereye alır ya da yeniden kendi penceresine ayırır. */
    M3D.reportDock = async () => {
      if (!reportWindow || !reportWindow.available()) return;
      await reportWindow.dock(reportWindow.wanted());
      await setView('report');
    };
  }
  if (M3D.CalcUI && $('#calc-pane')) {
    calcWindow = paneBridge ? M3D.PaneWindow.create({
      kind: 'calc', url: 'hesap.html', label: 'Hesap', failed: 'Hesap penceresi açılamadı.',
      pane: $('#calc-pane'), bridge: paneBridge, toast,
      onResize: () => M3D.calcCtl.relayout(),
      onHome: () => M3D.calcCtl.relayout(),
      onFind: () => M3D.calcCtl.results().find(),
      onHidden: () => {
        const n = M3D.calcCtl.jobs().filter((j) => ['queued', 'preparing', 'running'].includes(j.status)).length;
        if (n) toast(`${n} hesap arka planda sürüyor. Hesap sekmesi pencereyi yeniden açar.`);
      },
    }) : null;
    M3D.calcWindow = calcWindow;
    const markOwn = () => document.body.classList.toggle('calc-own-window', !!(calcWindow && calcWindow.wanted()));
    markOwn();
    const toMain = (fn) => (...a) => { if (calcWindow) calcWindow.focusMain(); return fn(...a); };
    M3D.calcCtl = M3D.CalcUI.create({
      window: calcWindow,
      windowHidden: () => !!(calcWindow && calcWindow.isOpen() && !calcWindow.isShown()),
      els: { pane: $('#calc-pane'), setup: $('#calc-setup'), viewer: $('#calc-viewer'), player: $('#calc-player'), results: $('#calc-results'), jobs: $('#calc-jobs') },
      desktop,
      toast: (m, k) => (calcWindow ? calcWindow.toast(m, k) : toast(m, k)),
      getMolecule: calcMolecule,
      showStructure: toMain(calcShowStructure),
      saveOutput,
      table: calcTable,
      setDocked: async (on) => { await calcWindow.dock(on); markOwn(); await setView('calc'); },
      openSettings: toMain(() => {
        openSettings();
        const d = $('#eng-settings');
        if (d) {
          d.open = true;
          d.scrollIntoView({ block: 'nearest' });
        }
      }),
      onJobs: (j) => M3D.Workbench && M3D.Workbench.jobs(j),
      addToProject: calcAddToProject,
      openReport: async (id) => { if (!(reportWindow && reportWindow.wanted()) && calcWindow) calcWindow.focusMain(); await setView('report'); M3D.Report.open(id); },
      openFel: toMain(async (o) => { await setView('fel'); await felCtl.openFrames(o); }),
      openWorkspace: toMain((tab) => M3D.Workspace && M3D.Workspace.open && M3D.Workspace.open({ tab: tab || 'calcs' })),
    });
    M3D.calcCtl.setProjectRecords(projectCalcs);
  }
  // Çalışma Alanı › Hesaplar ve Mol: bir hesabı Hesap ekranında açar (kimlik yoksa yalnızca ekrana geçer)
  /** Çalışma alanından: sonuç tablosu; ids verilirse yalnız o hesaplar. */
  M3D.calcTable = async (ids = null) => { await setView('calc'); if (M3D.calcCtl) M3D.calcCtl.openTable({ ids }); };
  M3D.calcOpen = async (id) => {
    await setView('calc');
    if (id && M3D.calcCtl) M3D.calcCtl.open(id);
  };

  /* ---------- Laboratuvar hesaplayıcıları ---------- */
  const CALC_DEFS = {
    molarity: {
      fields: [['mass', 'Kütle (g)'], ['mw', 'Molekül kütlesi (g/mol)'], ['volume', 'Hacim (L)']],
      run: (v) => {
        const r = M3D.Calc.molarity({ mass: v.mass, mw: v.mw, volume: v.volume });
        return `${num(r.mol, 4)} mol · <b>${num(r.molarity, 4)} mol/L (M)</b>`;
      },
    },
    dilution: {
      fields: [['c1', 'Stok derişim C₁ (M)'], ['v1', 'Stok hacim V₁ (mL)'], ['c2', 'Hedef derişim C₂ (M)'], ['v2', 'Son hacim V₂ (mL)']],
      note: 'Bir alanı boş bırakın; C₁·V₁ = C₂·V₂ ile hesaplanır.',
      run: (v) => {
        const r = M3D.Calc.dilution(v);
        const k = Object.keys(r)[0];
        const names = { c1: 'C₁', v1: 'V₁', c2: 'C₂', v2: 'V₂' };
        const unit = { c1: 'M', c2: 'M', v1: 'mL', v2: 'mL' };
        return k ? `<b>${names[k]} = ${num(r[k], 4)} ${unit[k]}</b>` : 'Bir alanı boş bırakın.';
      },
    },
    solution: {
      fields: [['percent', 'Yüzde (% a/a)'], ['ppm', 'ppm (mg/L)'], ['mw', 'Molekül kütlesi (g/mol)'], ['density', 'Yoğunluk (g/mL)']],
      note: 'Yüzde ya da ppm değerinden derişim (seyreltik sulu çözelti varsayımı).',
      run: (v) => {
        const out = [];
        if (v.percent != null) out.push(`% ${num(v.percent, 2)} → <b>${num(M3D.Calc.percentToMolarity({ percent: v.percent, mw: v.mw, density: v.density || 1 }).molarity, 4)} M</b>`);
        if (v.ppm != null) out.push(`${num(v.ppm, 2)} ppm → <b>${num(M3D.Calc.ppmToMolarity({ ppm: v.ppm, mw: v.mw, density: v.density || 1 }).molarity, 6)} M</b>`);
        return out.join('<br>') || 'Yüzde ya da ppm girin.';
      },
    },
    buffer: {
      fields: [['pKa', 'pKa'], ['acid', 'Asit [HA] derişimi'], ['base', 'Baz [A⁻] derişimi'], ['pH', 'pH (oran için)']],
      note: 'Henderson–Hasselbalch: pH = pKa + log([A⁻]/[HA]). pH girerseniz gereken baz/asit oranı bulunur.',
      run: (v) => {
        if (v.pH != null && v.pKa != null) return `Gereken [A⁻]/[HA] oranı: <b>${num(M3D.Calc.buffer({ pKa: v.pKa, pH: v.pH }).ratio, 3)}</b>`;
        if (v.pKa != null && v.acid != null && v.base != null) return `<b>pH = ${num(M3D.Calc.buffer({ pKa: v.pKa, acid: v.acid, base: v.base }).pH, 2)}</b>`;
        return 'pKa ile asit+baz, ya da pKa+pH girin.';
      },
    },
    yield: {
      fields: [['molA', 'Reaktif A (mol)'], ['coefA', 'A katsayısı'], ['molB', 'Reaktif B (mol)'], ['coefB', 'B katsayısı'], ['mwProduct', 'Ürün MK (g/mol)'], ['actualMass', 'Elde edilen kütle (g)']],
      note: 'Sınırlayıcı reaktif ve kuramsal verim.',
      run: (v) => {
        const r = M3D.Calc.yield_({ molA: v.molA, coefA: v.coefA || 1, molB: v.molB, coefB: v.coefB || 1, coefProduct: 1, mwProduct: v.mwProduct, actualMass: v.actualMass });
        let s = `Sınırlayıcı: <b>${r.limiting === 'A' ? 'A' : 'B'}</b> · Kuramsal ürün: ${num(r.prodMol, 4)} mol`;
        if (r.theoMass) s += ` (${num(r.theoMass, 3)} g)`;
        if (r.yieldPct != null) s += ` · <b>Verim %${num(r.yieldPct, 1)}</b>`;
        return s;
      },
    },
    purity: {
      fields: [['mass', 'Tartılan kütle (g)'], ['purityPct', 'Saflık (%)']],
      note: 'Etken madde kütlesi.',
      run: (v) => `Etken madde: <b>${num(M3D.Calc.purity({ mass: v.mass, purityPct: v.purityPct }).effective, 4)} g</b>`,
    },
  };
  let calcTab = 'molarity';
  function renderCalc() {
    const def = CALC_DEFS[calcTab];
    const mw = current && !current.info.isMacro && current.entry.meta.props && current.entry.meta.props.MolecularWeight;
    $('#calc-form').innerHTML =
      (def.note ? `<p class="pa-note">${esc(def.note)}</p>` : '') +
      def.fields
        .map(([k, label]) => `<label class="pa-field">${esc(label)}<input type="number" step="any" name="${k}"${k === 'mw' && mw ? ` value="${num(mw, 2).replace(',', '.')}"` : ''}></label>`)
        .join('');
    $('#calc-result').innerHTML = '';
  }
  function runCalc() {
    const def = CALC_DEFS[calcTab];
    const v = {};
    for (const el of $('#calc-form').elements) if (el.name && el.value.trim() !== '') v[el.name] = parseFloat(el.value);
    try {
      $('#calc-result').innerHTML = def.run(v);
    } catch {
      $('#calc-result').textContent = 'Değerleri kontrol edin.';
    }
  }
  $('#open-calc').addEventListener('click', () => {
    renderCalc();
    $('#calc-dialog').showModal();
  });
  $('#calc-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-calc]');
    if (!b) return;
    calcTab = b.dataset.calc;
    $$('#calc-tabs [data-calc]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    renderCalc();
  });
  $('#calc-form').addEventListener('input', runCalc);

  /* ---------- Son açılanlar (yalnızca bu tarayıcıda) ---------- */
  const RECENT_KEY = 'molview.recent';
  function readRecent() {
    try {
      return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    } catch {
      return [];
    }
  }
  function addRecent(label, query) {
    const list = readRecent().filter((r) => r.label !== label);
    list.unshift({ label, query });
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 8)));
    } catch {
      /* depolama kapalı olabilir */
    }
    renderRecent();
  }
  function renderRecent() {
    const list = readRecent();
    els.recent.hidden = !list.length;
    els.recent.innerHTML = `<div class="block-label">Son açılanlar</div><div class="chips">${list
      .map((r) => `<button type="button" class="chip" data-recent="${esc(r.query)}" title="${esc(r.label)}">${esc(r.label)}</button>`)
      .join('')}</div>`;
  }
  els.recent.addEventListener('click', (e) => {
    const b = e.target.closest('[data-recent]');
    if (b) loadQuery(b.dataset.recent, 'auto', b.textContent.trim());
  });

  /* ---------- Mobil kütüphane çekmecesi ---------- */
  $('#toggle-library').addEventListener('click', toggleLibrary);
  $('#lib-reopen').addEventListener('click', toggleLibrary);
  $('#lib-scrim').addEventListener('click', () => document.body.classList.remove('lib-open'));

  /* ---------- Klavye kısayolları ---------- */
  document.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '') || !!document.activeElement?.isContentEditable;
    if (e.key === 'Escape') {
      if (viewer.measure.mode) viewer.setMeasureMode(null);
      document.body.classList.remove('lib-open');
    }
    if (e.key === 'F1' && !desktop) {
      e.preventDefault();
      $('#help-dialog').showModal();
    }
    // Masaüstünde bu kısayolları menü karşılar; tarayıcı sürümünde burada
    if (!desktop && (e.ctrlKey || e.metaKey) && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 's') {
        e.preventDefault();
        saveProject(e.shiftKey);
        return;
      }
      if (k === 'e' && e.shiftKey) {
        e.preventDefault();
        openExportDialog();
        return;
      }
      if (k === 'p') {
        e.preventDefault();
        exportPDF();
        return;
      }
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !document.querySelector('dialog[open]') && ['3d', 'split'].includes(els.stage.dataset.view)) {
      const k = e.key.toLowerCase();
      if (k === ';') { e.preventDefault(); actions['tree-find'](); return; }
      if (!typing && !e.shiftKey && (k === 'a' || k === 'g') && current) { e.preventDefault(); if (k === 'a') M3D.Selection.run('all'); else actions['sel-group'](); return; }
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/') {
      e.preventDefault();
      els.input.focus();
      els.input.select();
    } else if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4' || e.key === '5') {
      setView({ 1: '3d', 2: '2d', 3: 'split', 4: 'draw', 5: 'calc' }[e.key]);
    } else if (e.key === 'r' || e.key === 'R') {
      viewer.reset();
    } else if (e.key === 'Delete' && !e.defaultPrevented && current && ['3d', 'split'].includes(els.stage.dataset.view) && !document.querySelector('dialog[open]')) {
      // Ağaç, zaman çizgisi ve sekmeler kendi Delete tuşunu kullanır
      const at = document.activeElement;
      if (at && at.closest('#tree-box, #anim-box, #doctabs, #assets-box, #hist-box')) return;
      if (M3D.Selection.get().length) { e.preventDefault(); $('#ts-delete').click(); }
    } else if (e.key === ' ' && document.activeElement === document.body) {
      e.preventDefault();
      update({ spin: !viewer.state.spin });
    }
  });

  /* ---------- Ayarlar ---------- */
  const SETTINGS_KEY = 'molview.settings';
  const SETTINGS_DEFAULTS = { language: 'tr', smallRep: 'ballstick', macroRep: 'cartoon', background: 'celik', showH: true, startup: 'Kafein', newTab: true, restoreTabs: true, online: true, checkUpdates: true, xl: true, compName: '', compAddr: '', compPhone: '', compEmail: '', compEmergency: '114', compLogo: '', workspaceDir: '', workspaceOnStart: true, docPattern: 'MV-{YYYY}-{NNNN}', userName: '', qmThreads: 0, qmMemMB: 0, qmJobs: 1, qmTempDir: '', qmExtPath: '', qmExtArgs: '{input}', qmMlModel: '', qmMlModelName: '', qmMlBackend: 'auto' };
  let settings = { ...SETTINGS_DEFAULTS };
  const settingsDialog = $('#settings-dialog');
  const settingsForm = $('#settings-form');

  async function loadSettings() {
    try {
      const raw = desktop && desktop.getSettings ? await desktop.getSettings() : JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      settings = { ...SETTINGS_DEFAULTS, ...(raw || {}) };
    } catch {
      settings = { ...SETTINGS_DEFAULTS };
    }
    return applySettings();
  }

  // false dönerse arayüz dili değişti ve sayfa yeniden yükleniyor
  function applySettings() {
    if (M3D.I18N && M3D.I18N.lang !== settings.language) {
      M3D.I18N.setLang(settings.language);
      location.reload();
      return false;
    }
    viewer.prefs = { smallRep: settings.smallRep, macroRep: settings.macroRep, showH: settings.showH };
    Sources.setOnline(settings.online);
    if (viewer.state.bg !== settings.background) {
      viewer.set({ bg: settings.background });
      syncControls();
    }
    return true;
  }

  let pendingLogo = null; // '' kaldır, null değiştirme, dataURL yeni logo
  function openSettings() {
    if (M3D.RenderFx) M3D.RenderFx.panel($('#rfx-box'), { viewer, update });
    if (M3D.StageTools) $('#set-tips').checked = M3D.StageTools.shown('tips');
    for (const el of settingsForm.elements) {
      if (!el.name) continue;
      if (el.type === 'checkbox') el.checked = !!settings[el.name];
      else el.value = settings[el.name] ?? '';
    }
    pendingLogo = null;
    showLogo(settings.compLogo || '');
    if (M3D.EnginesUI) M3D.EnginesUI.fill(settings);
    fillFactsCache();
    settingsTab('gorunum');
    if (!settingsDialog.open) settingsDialog.showModal();
  }

  $('#set-tips').addEventListener('change', (e) => M3D.StageTools && M3D.StageTools.set('tips', e.target.checked));

  /* Ayarlar › Alan: bileşik bilgisi önbelleği (yalnız masaüstünde) */
  function fillFactsCache() {
    const row = $('#facts-cache-row');
    if (!row) return;
    const api = desktop && desktop.facts;
    row.hidden = !api;
    if (!api) return;
    const out = $('#facts-cache-size');
    out.textContent = '…';
    api.size().then((r) => {
      const mb = (r.bytes || 0) / (1024 * 1024);
      out.textContent = r.count ? `${num(mb, mb < 10 ? 1 : 0)} MB · ${r.count} ${T('dosya')}` : T('boş');
    }).catch(() => { out.textContent = '—'; });
  }
  $('#facts-cache-clear') && $('#facts-cache-clear').addEventListener('click', async () => {
    const api = desktop && desktop.facts;
    if (!api) return;
    try {
      if (M3D.FactsNet) await M3D.FactsNet.clear();
      else await api.clear();
      toast('Bileşik bilgisi önbelleği temizlendi.');
    } catch (e) { toast(`Önbellek temizlenemedi: ${(e && e.message) || e}`, 'error'); }
    fillFactsCache();
  });

  // Ayarlar penceresi soldaki bölüm listesiyle gezilir
  function settingsTab(page) {
    const engOff = $('#eng-settings')?.hidden;
    for (const b of settingsDialog.querySelectorAll('.st-nav-item')) {
      if (b.dataset.page === 'motor') b.hidden = !!engOff;
      const on = b.dataset.page === page;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    for (const sec of settingsDialog.querySelectorAll('.st-page')) sec.hidden = sec.dataset.page !== page;
  }
  settingsDialog.addEventListener('click', (e) => {
    const b = e.target.closest('.st-nav-item');
    if (b) settingsTab(b.dataset.page);
  });
  settingsDialog.addEventListener('keydown', (e) => {
    if (!e.target.classList?.contains('st-nav-item')) return;
    const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const tabs = [...settingsDialog.querySelectorAll('.st-nav-item')].filter((b) => !b.hidden);
    const i = tabs.indexOf(e.target);
    const next = tabs[(i + step + tabs.length) % tabs.length];
    settingsTab(next.dataset.page);
    next.focus();
  });
  function showLogo(url) {
    const img = $('#comp-logo-preview');
    img.src = url || '';
    img.hidden = !url;
    $('#comp-logo-clear').hidden = !url;
  }
  $('#comp-logo-btn').addEventListener('click', () => $('#comp-logo-input').click());
  $('#comp-logo-clear').addEventListener('click', () => {
    pendingLogo = '';
    showLogo('');
  });
  $('#comp-logo-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 1048576) return toast('Logo en çok 1 MB olmalı.', 'error');
    const reader = new FileReader();
    reader.onload = () => {
      pendingLogo = String(reader.result);
      showLogo(pendingLogo);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  });

  async function saveSettings() {
    const patch = {};
    for (const el of settingsForm.elements) {
      if (!el.name) continue;
      patch[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim();
    }
    if (pendingLogo !== null) patch.compLogo = pendingLogo;
    if (M3D.EnginesUI) M3D.EnginesUI.collect(patch);
    try {
      if (desktop && desktop.setSettings) settings = { ...SETTINGS_DEFAULTS, ...(await desktop.setSettings(patch)) };
      else {
        settings = { ...settings, ...patch };
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      }
    } catch (e) {
      toast(`Ayarlar kaydedilemedi: ${e.message}`, 'error');
      return;
    }
    settingsDialog.close();
    if (!applySettings()) return;
    if (M3D.calcCtl && M3D.calcCtl.refreshStatus) M3D.calcCtl.refreshStatus(); // harici program tanımı değişmiş olabilir
    if (settings.xl && !M3D.XL) loadXL();
    toast(!settings.xl && M3D.XL ? 'Ayarlar kaydedildi. Genişletilmiş kütüphane uygulama yeniden açılınca kapanır.' : 'Ayarlar kaydedildi.');
  }

  // Hesap motorları: kurulum bitince hızlı kuantum kartı (Mac'te paket kurulunca görünür) yeniden denetlenir
  if (M3D.EnginesUI) {
    M3D.EnginesUI.init({
      toast,
      onChange: async () => {
        if (M3D.QM) await M3D.QM.init().catch(() => {});
        if (current && current.entry) renderInfo();
      },
    });
  }

  $('#open-settings').addEventListener('click', openSettings);
  $('#settings-cancel').addEventListener('click', () => settingsDialog.close());
  $('#settings-save').addEventListener('click', saveSettings);
  settingsForm.addEventListener('submit', (e) => {
    e.preventDefault();
    saveSettings();
  });

  /* ---------- Lisanslar ve kaynaklar ---------- */
  const DATA_SOURCES = [
    ['PubChem (NCBI)', 'Küçük molekül yapıları, özellikler ve açıklamalar. ABD hükümeti eseri; kamu malı (kaynak gösterilerek).', 'https://pubchem.ncbi.nlm.nih.gov/'],
    ['RCSB Protein Data Bank', 'Makromolekül yapıları. PDB verileri CC0 1.0 ile sunulur.', 'https://www.rcsb.org/'],
    ['NCI CACTUS', 'Gerektiğinde SMILES → 3B koordinat dönüşümü (ABD Ulusal Kanser Enstitüsü).', 'https://cactus.nci.nih.gov/'],
    ['Wikidata', 'Kütüphane seçimi ve Türkçe adlar için (ATC kodları, E kodları vb.). CC0 1.0.', 'https://www.wikidata.org/'],
    ['Crystallography Open Database (COD)', 'Deneysel kristal yapılar (CIF). Kayıtlar kamu malıdır; OPTIMADE arayüzü ve kamu malı aynalar üzerinden erişilir, yaygın yapıların bir bölümü uygulamayla çevrimdışı gelir.', 'https://www.crystallography.net/cod/'],
    ['HMDB, DrugBank', 'Kütüphanedeki biyokimya ve ilaç seçkisi için başvuru kaynakları (yalnızca kimlik eşleme).', 'https://hmdb.ca/'],
    ['ChEMBL (EMBL-EBI) — sürüm 37', 'İlaçlar bölümündeki “Klinik ve onaylı ilaçlar” ve “Biyoaktif araştırma bileşikleri” alt bölümlerinin ad, yapı ve klinik geliştirme fazı bilgisi ChEMBL sürüm 37’den derlenmiştir. Lisans: CC-BY 3.0; ChEMBL kimlikleri korunmaktadır. Atıf: Mendez D ve ark., “ChEMBL: towards direct deposition of bioassay data”, Nucleic Acids Res. 2019;47(D1):D930–D940.', 'https://www.ebi.ac.uk/chembl/'],
    ['GHS sınıflandırması ve mevzuat verisi', 'Güvenlik ve mevzuat modülündeki GHS etiket öğeleri, SVHC/Ek XVII durumu, UN numarası ve reaktif grup bilgileri kamuya açık kaynaklardan (uyumlaştırılmış CLP sınıflandırması, Avrupa Kimyasallar Ajansı bildirimleri, Tehlikeli Maddeler Veri Bankası, CAMEO) PubChem üzerinden derlenmiştir; bilgi amaçlıdır.', 'https://pubchem.ncbi.nlm.nih.gov/'],
    ['Türkçe zararlılık (H) ve önlem (P) ifadeleri', 'SEA Yönetmeliği (Maddelerin ve Karışımların Sınıflandırılması, Etiketlenmesi ve Ambalajlanması) terminolojisine göre hazırlanmıştır; resmî metinle doğrulanmalıdır.', 'https://www.mevzuat.gov.tr/'],
    ['Sucul toksisite tahmini yöntemi (ECOSAR)', 'Tahmini zararlılık modülündeki sucul akut toksisite, EPA ECOSAR nötr-organik temel narkoz yaklaşımına dayanır; yöntem kamuya açıktır. Çıktılar in silico tahmindir ve bağlayıcı değildir.', 'https://www.epa.gov/tsca-screening-tools/ecological-structure-activity-relationships-ecosar-predictive-model'],
    ['X ışını saçılma çarpanları (Waasmaier ve Kirfel, 1995)', 'Toz kırınım deseninde kullanılan serbest atom saçılma çarpanlarının katsayıları (DABAX tablosu); kamu malı. Acta Cryst. A51, 416–431 (1995).', 'https://doi.org/10.1107/S0108767394013292'],
    ['Sucul akut tehlike eşikleri (GHS/SEA)', 'LC50/EC50 → sucul akut 1/2/3 kategori eşikleri BM GHS ve SEA Yönetmeliği uyumlaştırılmış ölçütlerine göredir.', 'https://unece.org/about-ghs'],
    ['Genotoksisite yapısal uyarıları (Benigni-Bossa / ISS)', 'Genotoksisite/kanserojenlik yapısal uyarı setinin (SMARTS) temeli Benigni-Bossa / ISS yöntemidir; yayınlanmış ve kamuya açıktır. Yalnızca varlık/yokluk düzeyinde uyarıdır, deneysel doğrulama gerektirir.', 'https://doi.org/10.1021/cr200169a'],
  ];
  let licensesCache = null;
  async function openLicenses() {
    const body = $('#lic-body');
    const dlg = $('#licenses-dialog');
    if (!dlg.open) dlg.showModal();
    body.innerHTML = '<p class="pa-note">Yükleniyor…</p>';
    if (!licensesCache) {
      try {
        const r = await fetch('vendor/licenses.json');
        licensesCache = r.ok ? await r.json() : { packages: [] };
      } catch {
        licensesCache = { packages: [] };
      }
    }
    const pk = licensesCache.packages || [];
    const item = (p) => `<li><details><summary><span>${esc(p.name)} <span class="muted">${esc(p.version || '')}</span></span><span class="muted">${esc(p.license)}</span></summary>${p.url ? `<p class="pa-note" style="margin:2px 6px"><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.url)}</a></p>` : ''}${p.text ? `<pre>${esc(p.text)}</pre>` : ''}</details></li>`;
    const app = pk.filter((p) => p.group !== 'editor');
    const ed = pk.filter((p) => p.group === 'editor');
    body.innerHTML = `
      <h3>Veri kaynakları</h3>
      <ul class="src-list">${DATA_SOURCES.map(([n, d, u]) => `<li><b>${esc(n)}</b> — ${esc(d)} <a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a></li>`).join('')}</ul>
      <h3>Uygulama bileşenleri (${app.length})</h3>
      <ul>${app.map(item).join('') || '<li class="pa-note">Lisans listesi bu kurulumda yok (geliştirici: npm run build:licenses).</li>'}</ul>
      ${ed.length ? `<h3>Çizim tahtası: Ketcher ve bağımlılıkları (${ed.length})</h3><ul>${ed.map(item).join('')}</ul>` : ''}`;
  }
  $('#lic-close').addEventListener('click', () => $('#licenses-dialog').close());

  /* ---------- Başlangıç ---------- */
  renderLibrary();
  renderRecent();
  renderMeasure({ mode: null, picked: 0, need: 0, items: [] });
  syncControls();

  /* ---------- Masaüstü menüsü ve dosya ilişkilendirme ---------- */
  /** Betik konsolu (js/script-card.js): betikler ayrı iş parçacığında, sınırlı bir api ile koşar. */
  function openScriptConsole() {
    if (!M3D.ScriptCard || !M3D.ScriptHost) { toast('Betik konsolu bu ortamda yok.', 'error'); return null; }
    return M3D.ScriptCard.open({
      tools: () => M3D.assistTools,
      table: tableCtl,
      sheet: (g) => saveSheetOf(g),
      confirm: (t) => (M3D.Ask ? M3D.Ask.confirm(t) : Promise.resolve(false)),
      toast,
      storage: desktop && desktop.docs ? desktop.docs('scripts') : null,
      plugins: M3D.Plugins && M3D.Plugins.available() ? M3D.Plugins : null,
    });
  }

  /** pKa ve tautomer penceresi: bağ bilgisi olan bir mol dosyası gerekir. */
  async function openPkaCard() {
    if (!M3D.PkaCard) { toast('Bu araç bu ortamda yok.', 'error'); return null; }
    if (!current) { toast('Önce bir molekül açın.', 'error'); return null; }
    if (current.info && current.info.isMacro) { toast('Bu araç küçük moleküller içindir.', 'error'); return null; }
    let text = /^(sdf|mol)$/i.test(current.entry.format || '') ? current.entry.data : null;
    if (!text) {
      const smiles = (current.descriptors && current.descriptors.smiles) || (current.entry.meta.props || {}).SMILES;
      if (smiles && Engine) { try { text = await Engine.depict2D(smiles); } catch (e) { text = null; } }
    }
    if (!text || !/M {2}END/.test(String(text))) { toast('Bu yapının bağ bilgisi okunamadı.', 'error'); return null; }
    const mol = String(text);
    return M3D.PkaCard.open({
      mol: () => mol,
      title: () => (current ? entryLabel(current.entry) : ''),
      safe: () => safeName(),
      logP: () => (current && current.descriptors && Number.isFinite(current.descriptors.logP) ? current.descriptors.logP : null),
      openText: async (name, body) => { try { await showEntry(Sources.fromText(name, body)); } catch (e) { toast(`Yapı açılamadı: ${(e && e.message) || e}`, 'error'); } },
      toast, save: saveData, sheet: saveSheetOf,
    });
  }

  /** Ham spektrum ve yapı doğrulama penceresi. */
  async function openNmrCard(opts = {}) {
    if (!M3D.NmrCard) { toast('Bu araç bu ortamda yok.', 'error'); return null; }
    const molOf = async (entry, desc) => {
      let text = entry && /^(sdf|mol)$/i.test(entry.format || '') ? entry.data : null;
      if (!text) {
        const smiles = (desc && desc.smiles) || ((entry && entry.meta && entry.meta.props) || {}).SMILES;
        if (smiles && Engine) { try { text = await Engine.depict2D(smiles); } catch (e) { text = null; } }
      }
      return text && /M {2}END/.test(String(text)) ? String(text) : null;
    };
    const mol = current ? await molOf(current.entry, current.descriptors) : null;
    return M3D.NmrCard.open({
      mol: () => mol,
      title: () => (current ? entryLabel(current.entry) : ''),
      safe: () => safeName(),
      /** Açık sekmelerdeki yapılar: toplu sıralama için. */
      candidates: () => {
        const out = [];
        if (mol) out.push({ name: current ? entryLabel(current.entry) : 'Yapı', mol });
        for (const r of docs ? docs.list : []) {
          if (docs && r.id === docs.active) continue;
          const d = r.doc;
          const e = d && ((d.mem && d.mem.entry) || d.entry);
          const data = e && /^(sdf|mol)$/i.test(e.format || '') ? String(e.data) : null;
          if (data && /M {2}END/.test(data)) out.push({ name: r.title || entryLabel(e), mol: data });
        }
        return out;
      },
      toast, save: saveData, sheet: saveSheetOf,
      observed: opts.observed || null, nucleus: opts.nucleus || '1H',
    });
  }

  /** Yapı kurucular penceresi: polimer, dilim/yüzey, çözücü kutusu. */
  function openBuilderCard() {
    if (!M3D.BuilderCard) { toast('Bu araç bu ortamda yok.', 'error'); return null; }
    return M3D.BuilderCard.open({
      crystal: () => { const r = sceneCrystal(); return r && r.c ? r.c : null; },
      molecule: () => {
        if (!current || current.info.isMacro || !viewer.atoms.length) return null;
        return viewer.atoms.map((a) => ({ el: a.elem || a.el, x: a.x, y: a.y, z: a.z }));
      },
      charge: () => (current && current.info && Number.isFinite(current.info.charge) ? current.info.charge : 0),
      title: () => (current ? entryLabel(current.entry) : ''),
      safe: () => safeName(),
      to3D: async (smiles, title) => {
        if (!Engine) throw new Error('Kimya motoru hazır değil.');
        const r = await Engine.to3D(smiles, title || '');
        return r && r.molblock ? r.molblock : null;
      },
      openText: async (name, body) => { try { await showEntry(Sources.fromText(name, body)); } catch (e) { toast(`Yapı açılamadı: ${(e && e.message) || e}`, 'error'); } },
      toast, save: saveData, sheet: saveSheetOf,
    });
  }

  const actions = {
    open: openFileDialog,
    'focus-search': () => {
      els.input.focus();
      els.input.select();
    },
    'save-image': saveImage,
    movie: () => viewMenus.movie(),
    'zoom-area': () => viewMenus.area(),
    'zoom-selection': () => viewMenus.zoomToSelection(),
    'save-view': async () => { const r = await viewMenus.saveView(); if (r) toast(`Görünüm saklandı: ${r.name}`); },
    'info-to-table': () => { if (current) saveInfoToTable(); else toast('Önce bir molekül açın.', 'error'); },
    'script-console': () => openScriptConsole(),
    'pka-card': () => openPkaCard(),
    'builder-card': () => openBuilderCard(),
    'nmr-card': () => openNmrCard(),
    'export-structure': exportStructure,
    reset: () => viewer.reset(),
    spin: () => update({ spin: !viewer.state.spin }),
    'toggle-library': toggleLibrary,
    'sel-group': () => {
      const atoms = M3D.BuilderUI._sel().slice();
      if (!atoms.length) return toast('Önce atom seçin.', 'error');
      let name = '';
      M3D.Extras.change((x) => { name = `${T('Grup')} ${x.groups.length + 1}`; x.groups.push({ id: M3D.Extras.uid('g'), name, atoms }); }, T('Grupla'));
      if (M3D.Panels) M3D.Panels.show('doc');
      if (M3D.SceneTree) M3D.SceneTree.render();
      return toast(`${name}: ${atoms.length} ${T('atom')}`);
    },
    'sel-export': () => exportSelection(),
    'tree-find': () => { M3D.Panels.show('doc'); const q = $('#tree-q'); q.focus(); q.select(); },
    'conf-store': () => {
      if (!current || !viewer.atoms.length) return toast('Önce bir molekül açın.', 'error');
      if (viewer.atoms.length > 20000) return toast('Konum saklama en çok 20 000 atomlu yapılarda çalışır.', 'error');
      let name = '';
      M3D.Extras.change((x) => { name = `${T('Konformasyon')} ${x.confs.length + 1}`; x.confs.push({ id: M3D.Extras.uid('k'), name, xyz: viewer.atoms.flatMap((a) => [a.x, a.y, a.z]) }); }, T('Konumu sakla'));
      return toast(`${name}: ${T('atom konumları belgeye eklendi.')}`);
    },
    news: () => M3D.StageTools.news(),
    tips: () => { if (!['3d', 'split'].includes(els.stage.dataset.view)) setView('3d'); M3D.StageTools.tip(); },
    feedback: () => { window.open('https://github.com/batu-bootless/molview/issues/new', '_blank', 'noopener'); },
    'layout-reset': () => {
      for (const k of ['molview.dock', 'molview.agac', 'molview.yerlesim']) try { localStorage.removeItem(k); } catch { /* depolama kapalı */ }
      M3D.IxDesigner.solo(false);
      for (const k of ['insp', 'hist', 'assets', 'anim', 'doc']) M3D.Panels.show(k);
      M3D.StageTools.reset();
    },
    'fav-ribbon': () => update({ rep: 'cartoon' }),
    'fav-site': () => {
      const r = M3D.Selection.query(viewer.atoms, '5 Å ligand');
      if (!r || !r.length) return toast('Bu yapıda ligand yok.', 'error');
      update({ pocket: true });
      M3D.Selection.set(r);
      return viewMenus.zoomToSelection();
    },
    diagram: () => M3D.IxDesigner.create(),
    'diagram-pane': () => M3D.IxDesigner.toggle(),
    'fav-receptor': () => { const I = M3D.Selection.index(viewer.atoms); M3D.Selection.set(viewer.atoms.map((_a, i) => i).filter((i) => !I.water(i) && !I.lig(i))); },
    shortcuts: () => $('#help-dialog').showModal(),
    settings: openSettings,
    'settings:isleme': () => { openSettings(); settingsTab('isleme'); },
    licenses: openLicenses,
    'view-3d': () => setView('3d'),
    'view-2d': () => setView('2d'),
    'view-split': () => setView('split'),
    'view-draw': () => setView('draw'),
    'view-calc': () => setView('calc'),
    'view-report': () => openReports(),
    // Şeritteki Hesapla: sahnedeki molekül değiştiyse hesaba o alınır
    'calc-setup': async () => { await setView('calc'); if (M3D.calcCtl) { M3D.calcCtl.refreshMolecule(false); M3D.calcCtl.showSetup(); } },
    'calc-results': async () => {
      await setView('calc');
      if (M3D.calcCtl && !(await M3D.calcCtl.openLatest())) M3D.calcWindow && M3D.calcWindow.isShown() ? M3D.calcWindow.toast('Henüz bitmiş hesap yok.') : toast('Henüz bitmiş hesap yok.');
    },
    'calc-all': () => M3D.Workspace && M3D.Workspace.open && M3D.Workspace.open({ tab: 'calcs' }),
    'calc-dock': () => { if (calcWindow && calcWindow.available()) M3D.calcCtl.setDocked(calcWindow.wanted()); },
    'report-dock': () => M3D.reportDock(),
    'toggle-info': () => document.body.classList.toggle('info-collapsed'),
    'coord-tables': () => { if (current && !current.info.isMacro) $('#build-tables').click(); else toast('Önce bir molekül açın.', 'error'); },
    newman: () => { if (current && !current.info.isMacro) M3D.BuilderUI.newman(); else toast('Önce bir molekül açın.', 'error'); },
    'multi-view': () => M3D.MultiView.open(multiEnv()),
    mirror: () => { if (current && !current.info.isMacro) $('#build-mirror').click(); else toast('Önce bir molekül açın.', 'error'); },
    'calc-guide': async () => { await setView('calc'); if (M3D.calcCtl) M3D.calcCtl.guide(); },
    'calc-import': async () => { await setView('calc'); if (M3D.calcCtl) M3D.calcCtl.importFile(); },
    'calc-table': async () => { await setView('calc'); if (M3D.calcCtl) M3D.calcCtl.openTable(); },
    'calc-kinetics': async () => { await setView('calc'); if (M3D.calcCtl) M3D.calcCtl.openKinetics(); },
    'calc-convert': async () => { await setView('calc'); if (M3D.calcCtl) M3D.calcCtl.showConvert(); },
    workspace: () => M3D.Workspace && M3D.Workspace.open && M3D.Workspace.open(),
    'save-project': () => saveProject(false),
    'save-project-as': () => saveProject(true),
    // Kapanışta "Kaydet": bağlı projeler yerinde, etkin sekme dosyaya kaydedilir; öteki sekmeler saklanır ve açılışta geri gelir
    'save-and-close': async () => {
      for (const r of docs ? docs.list : []) if (r.id !== docs.active && r.unsaved && (r.wsId || r.path) && !(await saveTab(r.id, { quiet: true }))) return;
      if (docs && !docs.get(docs.active).unsaved) return desktop.closeWindow();
      if (await saveProject(false)) desktop.closeWindow();
    },
    'tab:new': () => docs && docs.blank(),
    'tab:close': () => docs && docs.close(docs.active),
    'tab:next': () => docs && docs.next(),
    'tab:prev': () => docs && docs.prev(),
    'tab:reopen': () => docs && docs.reopen(),
    'export-dialog': () => openExportDialog(),
    'export-pdf': () => {
      const inReport = els.stage.dataset.view === 'report' || (reportWindow && reportWindow.isShown() && reportWindow.window().document.hasFocus());
      return inReport && M3D.Report && M3D.Report.isEditing() ? M3D.Report.exportPDF() : exportPDF();
    },
  };
  function runAction(a) {
    if (actions[a]) return actions[a]();
    const [k, v] = String(a).split(':');
    if (k === 'calc-job') return actions['calc-setup']().then(() => M3D.calcCtl && M3D.calcCtl.pickJob(v));
    if (k === 'calc-tab') return actions['calc-results']().then(() => M3D.calcCtl && M3D.calcCtl.results().openTab(v));
    return M3D.Workbench ? M3D.Workbench.action(a) : null;
  }
  const viewMenus = M3D.ViewMenus.create({
    viewer, update, toast, run: (a) => runAction(a),
    current: () => current,
    selection: () => { const s = M3D.BuilderUI ? M3D.BuilderUI._sel() : []; return s.length ? s.slice() : viewer.highlight ? [...viewer.highlight] : []; },
    idleTool: () => !viewer.measure.mode && !(M3D.BuilderUI && (M3D.BuilderUI.tool !== 'select' || M3D.BuilderUI.boxing)),
    ensure3d: () => { if (!['3d', 'split'].includes(els.stage.dataset.view)) setView('3d'); },
    touch: (name) => { if (project.path || project.id) markDirty(); else if (docs) docs.touch(); if (name && M3D.History) M3D.History.push(T(name), 'add'); if (M3D.SceneTree) M3D.SceneTree.refresh(); },
    label: safeName,
    save: (f) => saveOutput({ name: f.name, bytes: f.bytes, filterName: f.filter, ext: f.ext }),
  });
  /** Sahnede tek başına açık kristal: { key, cif, c } ya da null (CIF değilse, hücresi okunamıyorsa). */
  const crystals = new WeakMap();
  let crystalSeq = 0;
  function sceneCrystal() {
    if (!current || current.info.isMacro || current.entry.format !== 'cif' || !M3D.Crystal) return null;
    const { entry } = current;
    if (!crystals.has(entry)) {
      let r = null;
      const cif = (entry.meta && entry.meta.cif) || entry.data; // meta.cif: simetri işlemleri ve ısıl titreşimle özgün kayıt
      try { r = { key: ++crystalSeq, cif, c: M3D.Crystal.fromCif(cif) }; } catch { /* hücresi yok */ }
      crystals.set(entry, r);
    }
    return crystals.get(entry);
  }
  const saveSheetOf = async (g) => {
    try {
      const r = await tableCtl.saveSheet({ ...g, name: `${g.name} – ${entryLabel(current.entry)}` });
      toast(r.updated ? `Tablo ekranındaki “${r.sheet}” sayfası güncellendi.` : `Tablo ekranındaki “${r.sheet}” sayfasına kaydedildi.`);
    } catch (e) { toast(`Tabloya kaydedilemedi: ${(e && e.message) || e}`, 'error'); }
  };
  const saveData = (data, name, kind) => (kind === 'dataurl' ? saveOutput({ name, dataUrl: data, filterName: 'PNG görüntüsü', ext: 'png' }) : saveOutput({ name, text: data, filterName: 'CSV tablosu', ext: name.split('.').pop() }));
  // Grafik menüsündeki kaydetme ve "Eğriyi tabloya kaydet" (js/plot-props.js, js/plot-tools.js)
  if (M3D.Plot && M3D.Plot.host && !M3D.Plot.host.save) {
    Object.assign(M3D.Plot.host, {
      save: saveData,
      copy: async (text) => { try { await navigator.clipboard.writeText(text); toast('Veriler kopyalandı.'); } catch { toast('Kopyalanamadı.', 'error'); } },
      toTable: (g) => saveSheetOf({ origin: `plot|${g.title}`, name: g.title, head: g.head, rows: g.rows }),
    });
  }
  if (M3D.CrystalCard) {
    M3D.CrystalCard.create({
      viewer, toast, crystal: sceneCrystal, sheet: saveSheetOf, save: saveData,
      title: () => (current ? entryLabel(current.entry) : ''), safe: () => safeName(),
      rep: (r) => update({ rep: r }),
      openText: async (name, text) => { try { await showEntry(Sources.fromText(name, text)); } catch (e) { toast(`Yapı açılamadı: ${(e && e.message) || e}`, 'error'); } },
    });
  }
  if (M3D.ShapeCards) {
    M3D.ShapeCards.create({
      viewer, toast, current: () => current, crystal: sceneCrystal,
      selection: () => (M3D.BuilderUI ? M3D.BuilderUI._sel() : []),
      values: (v) => saveInfoToTable(v),
      sheet: saveSheetOf,
      savePNG: (c, name) => saveOutput({ name: `${safeName()}-${name}.png`, dataUrl: c.toDataURL('image/png'), filterName: 'PNG görüntüsü', ext: 'png' }),
    });
  }
  if (M3D.Extras) M3D.Extras.init({ viewer, touch: () => markDirty() });
  if (M3D.History) M3D.History.init({ take: takeSnap, put: putSnap });
  if (M3D.IxDesigner) {
    M3D.IxDesigner.init({
      viewer, stage: els.stage, toast, setView, current: () => current, bu: M3D.BuilderUI,
      title: () => (current ? entryLabel(current.entry) : T('Yeni molekül')), safe: () => safeName(),
      save: (f) => saveOutput({ name: f.name, bytes: f.bytes, text: f.text, filterName: f.filter, ext: f.ext }),
      sheet: (g) => saveSheetOf(g),
      report: async (html, name) => {
        if (!M3D.Report) return false;
        const r = M3D.Report.upsert({ name, html, template: 'diyagram' });
        if (r) M3D.Report.open(r.id);
        return !!r;
      },
    });
  }
  if (M3D.Selection) {
    M3D.Selection.init({
      viewer, bu: M3D.BuilderUI, toast,
      idle: () => !!current && !viewer.measure.mode && !M3D.BuilderUI.editing && !M3D.BuilderUI.boxing && M3D.BuilderUI.tool === 'select' && !(M3D.MoveTool && M3D.MoveTool.on),
    });
  }
  if (M3D.ViewCube) M3D.ViewCube.init({ viewer, update });
  if (M3D.MoveTool) {
    M3D.MoveTool.init({
      viewer, bu: M3D.BuilderUI, toast, sync: () => M3D.Workbench && M3D.Workbench.sync(),
      moveOverlay: (o, m) => {
        const flat = { R: m.R, t: m.t };
        viewer.transformOverlay(o.id, flat);
        o.entry.transform = o.entry.transform ? M3D.Align.compose(flat, o.entry.transform) : flat;
        markDirty();
        if (M3D.History) M3D.History.push(`${T('Taşı')}: ${o.label}`, 'edit');
      },
    });
  }
  if (M3D.SceneTree) {
    M3D.SceneTree.init({
      viewer, bu: M3D.BuilderUI, update, title: () => (current ? entryLabel(current.entry) : ''), run: runAction, touch: () => markDirty(),
      view: (r) => viewMenus.goView(r),
      dropView: (r) => { viewer.views = viewer.views.filter((x) => x !== r); markDirty(); if (M3D.History) M3D.History.push(T('Görünümü sil'), 'add'); },
      conf: (c) => M3D.BuilderUI.moveTo(c.xyz.slice(), `${T('Konformasyon')}: ${c.name}`),
      overlay: {
        show(id, on) { viewer.setOverlayVisible(id, on); markDirty(); renderScene(); const o = viewer.overlays.find((x) => x.id === id); if (M3D.History && o) M3D.History.push(`${T(on ? 'Göster' : 'Gizle')}: ${o.label}`, 'hide'); },
        remove(id) { const o = viewer.overlays.find((x) => x.id === id); viewer.removeOverlay(id); sceneResults.delete(id); markDirty(); renderScene(); if (M3D.History && o) M3D.History.push(`${T('Kaldır')}: ${o.label}`, 'edit'); },
      },
    });
  }
  if (M3D.Inspector) {
    M3D.Inspector.init({
      viewer, bu: M3D.BuilderUI, update, toast, current: () => current, title: () => (current ? entryLabel(current.entry) : ''), touch: () => markDirty(),
      view: (r) => viewMenus.goView(r),
      conf: (c) => M3D.BuilderUI.moveTo(c.xyz.slice(), `${T('Konformasyon')}: ${c.name}`),
      overlayShow: (id, on) => { viewer.setOverlayVisible(id, on); markDirty(); renderScene(); },
    });
  }
  if (M3D.Assets) {
    M3D.Assets.init({
      viewer, bu: M3D.BuilderUI, toast, current: () => current, libName,
      load: (q, label) => loadQuery(q, 'auto', label),
      overlay: (entry, label) => { const ov = viewer.addOverlay(entry, { zoom: false }); ov.label = label; markDirty(); renderScene(); if (M3D.History) M3D.History.push(`${T('Ekle')}: ${label}`, 'add'); viewer.keepInView(); },
    });
  }
  if (M3D.AnimUI) {
    M3D.AnimStage.init({ viewer, bu: M3D.BuilderUI });
    M3D.AnimUI.init({
      viewer, bu: M3D.BuilderUI, toast, current: () => current, title: () => (current ? entryLabel(current.entry) : ''), label: safeName,
      thumb: () => { try { return viewMenus.thumbNow(60, 40); } catch { return null; } },
      save: (f) => saveOutput({ name: f.name, bytes: f.bytes, filterName: f.filter, ext: f.ext }),
      source: () => (current ? { format: current.entry.format, text: String(current.entry.data || '') } : null),
      jobs: async () => (desktop && desktop.qm ? (await desktop.qm.list()) || [] : []),
      job: (id) => desktop.qm.get(id),
      readJob: (id, name) => desktop.qm.readFile(id, name, { maxBytes: 200 * 1024 * 1024 }),
    });
  }
  if (M3D.Workbench) {
    M3D.Workbench.init({
      menu: viewMenus.menu, spinning: () => viewer.state.spin, state: () => viewer.state, update,
      run: runAction, toast, setView, fresh: openFresh,
      view: () => els.stage.dataset.view,
      atoms: () => viewer.atoms || [],
      title: () => (current ? entryLabel(current.entry) : ''),
      charge: () => { const q = Number(((current && current.entry.meta && current.entry.meta.props) || {}).Charge); return Number.isFinite(q) ? Math.round(q) : 0; },
      measure: (kind) => {
        if (!kind) { viewer.setMeasureMode(null); viewer.clearMeasurements(); return; }
        if (!['3d', 'split'].includes(els.stage.dataset.view)) setView('3d');
        viewer.setMeasureMode(kind);
      },
      showPanel: () => (M3D.Panels ? M3D.Panels.show('info') : document.body.classList.remove('info-collapsed')),
      recent: () => readRecent(),
      load: (q, label) => loadQuery(q, 'auto', label),
      docs: () => (docs ? docs.list.map((r) => ({ title: r.title || T('Yeni sekme'), active: r.id === docs.active, open: () => docs.activate(r.id) })) : []),
      note: (text, color) => {
        const sel = M3D.BuilderUI._sel();
        M3D.Extras.change((x) => { x.notes.push({ id: M3D.Extras.uid('n'), text, color, hidden: false, atoms: sel.length ? sel.slice() : viewer.atoms.map((_a, i) => i) }); }, `${T('Not ekle')}: ${text.slice(0, 40)}`, 'add');
        if (M3D.SceneTree) M3D.SceneTree.render();
      },
      paths: () => (M3D.AnimUI ? M3D.AnimUI.pathSources() : []),
    });
    if (M3D.StageTools) M3D.StageTools.init({ viewer, run: runAction, toast, showAll: () => { viewer.setAtomsHidden([...viewer.hiddenAtoms], false); if (M3D.History) M3D.History.push(T('Hepsini göster'), 'hide'); if (M3D.SceneTree) M3D.SceneTree.render(); } });
  }
  if (desktop) {
    desktop.onMenu(runAction);
    desktop.onOpenFile((f) => showText(f.name, f.text, f.path));
    if (desktop.onUpdater) {
      desktop.onUpdater((u) => {
        if (!u) return;
        if (u.state === 'checking') toast('Güncelleme denetleniyor…');
        else if (u.state === 'downloading') toast(`Yeni sürüm (MolView ${u.version}) arka planda indiriliyor; hazır olunca haber verilecek.`);
        else if (u.state === 'progress') toast(`Güncelleme indiriliyor: %${u.percent}`);
        else if (u.state === 'installing') toast(`MolView ${u.version} kuruluyor; birkaç dakika sürebilir.`);
        else if (u.state === 'ready') toast(`MolView ${u.version} indirildi; yeniden başlatınca kurulacak.`);
      });
    }
  }

  (async () => {
    if (!(await loadSettings())) return; // dil değişti, yeniden yükleniyor
    if (M3D.QM) await M3D.QM.init().catch(() => {}); // kuantum hesap ikilisi var mı (masaüstü)
    await loadNamesEN();
    if (settings.xl) requestAnimationFrame(() => loadXL()); // ilk çizimden hemen sonra: yalnız başlıklar okunur (veri diskte kalır)
    setTimeout(() => loadSafety(), 800); // güvenlik/mevzuat verisi (küçük) arka planda
    const pending = desktop ? await desktop.takePendingFile().catch(() => null) : null;
    // Önceki oturumun sekmeleri geri gelir; yoksa başlangıç molekülü
    const back = docs ? await docs.restore({ all: settings.restoreTabs !== false }).catch(() => 0) : 0;
    if (docs) docs.start();
    if (pending) showText(pending.name, pending.text, pending.path);
    else if (!back && settings.startup) loadQuery(settings.startup, 'auto');
    else if (!docs && !back) els.info.innerHTML = EMPTY_INFO;
    // Açılışta çalışma alanı: bekleyen dosya yoksa ve kütüphane boş değilse yöneticiyi göster
    if (!pending && M3D.Workspace && M3D.Workspace.openOnStart) M3D.Workspace.openOnStart(settings);
    // Günün ipucu: yapı sahneye gelince ve başka pencere açık değilken (testlerde açılmaz)
    if (M3D.StageTools && !(desktop && desktop.noTour)) setTimeout(() => { if (current && els.stage.dataset.view === '3d' && !document.querySelector('dialog[open]')) M3D.StageTools.startup(); }, 2500);
  })();
})();
