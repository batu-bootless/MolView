/* 3B kurucu arayüzü: sağ paneldeki "Düzenle" ve "Simetri" kartları, periyodik tablo ve koordinat tabloları.
 * Çekirdek işlemler js/builder3d.js'de (M3D.Build), nokta grubu js/symmetry.js'de (M3D.Symmetry).
 * app.js init({viewer, getCurrent, apply, toast, save}) ile bağlar; atom tıklamaları picked(atom, olay) ile gelir.
 * Atom seçimi (dikdörtgen, genişletme) düzenleme kipi kapalıyken ve proteinlerde de çalışır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const $ = (s) => document.querySelector(s);
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const B = () => M3D.Build;
  const nf = (v, d) => (M3D.I18N && M3D.I18N.lang === 'en' ? v.toFixed(d) : v.toFixed(d).replace('.', ','));
  const USER_KEY = 'molview.userFragments';
  const MAX_ATOMS = 2000;

  const PT = [
    'H', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'He',
    'Li', 'Be', '', '', '', '', '', '', '', '', '', '', 'B', 'C', 'N', 'O', 'F', 'Ne',
    'Na', 'Mg', '', '', '', '', '', '', '', '', '', '', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar',
    'K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr',
    'Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn', 'Sb', 'Te', 'I', 'Xe',
    'Cs', 'Ba', 'La', 'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn',
  ];

  let ctx = null;
  let editing = false;
  let hist = null; // geri al yığını: küçük molekülde model, makromolekülde PDB metni
  let token = 0; // kurucunun ürettiği girdileri tanımak için
  let macro = false;
  let sel = [];
  let element = 'C';
  let stereoOn = false;
  let stereoSeq = 0;
  let coordTab = 'cart';
  // Araç şeridi (js/workbench.js): tıklanan atoma doğrudan uygulanan araç
  let tool = 'select';
  let autoEdit = false; // düzenleme kipini araç açtıysa araç bırakılınca kapanır
  const listeners = new Set();
  const PICKS = { bond: 2, angle: 3, dihedral: 4 };

  /* ---------- model ↔ sahne ---------- */
  function currentModel() {
    if (hist && !macro) return hist.current;
    const cur = ctx.getCurrent();
    const v = ctx.viewer;
    if (!cur || !v.model) return B().empty();
    const e = cur.entry;
    if (/^(sdf|mol)$/i.test(e.format || '') && /V[23]000/.test(String(e.data).split(/\r?\n/)[3] || '')) {
      const m = B().fromMolblock(String(e.data).split(/^\$\$\$\$/m)[0]);
      if (m.atoms.length === v.atoms.length) return { ...m, title: titleOf(cur) || m.title };
    }
    // Diğer biçimler: görüntüleyicinin atomları ve bağları (dizinler sahneyle aynı)
    const m = B().empty(titleOf(cur));
    for (const a of v.atoms) m.atoms.push({ el: normEl(a.elem), x: a.x, y: a.y, z: a.z, charge: a.formalCharge || 0 });
    v.atoms.forEach((a, i) => {
      (a.bonds || []).forEach((j, k) => { if (j > i) m.bonds.push({ a: i, b: j, o: (a.bondOrder && a.bondOrder[k]) || 1 }); });
    });
    return m;
  }
  const normEl = (e) => { const s = String(e || '').replace(/[^A-Za-z]/g, ''); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); };
  const titleOf = (cur) => { const m = (cur && cur.entry && cur.entry.meta) || {}; return m.label || m.title || ''; };

  function entryOf(m) {
    let mb = B().toMolblock(m);
    // Bütünüyle düzlemsel yapı, açılışta "2B çizim" sayılıp yeniden üretilmesin
    if (m.atoms.length > 1 && m.atoms.every((a) => Math.abs(a.z) < 5e-5)) {
      const mm = B().clone(m);
      mm.atoms[0].z = 1e-4;
      mb = B().toMolblock(mm);
    }
    return {
      kind: 'small',
      format: 'sdf',
      data: `${mb}$$$$\n`,
      meta: { source: T('3B kurucu'), title: m.title || T('Düzenlenen yapı'), label: m.title || T('Düzenlenen yapı'), builder: token, formula: B().formula(m) },
    };
  }

  function render(m, { keepSel = false } = {}) {
    const v = ctx.viewer;
    let view = null;
    try { view = v.v && v.model ? v.v.getView() : null; } catch { view = null; }
    token += 1;
    ctx.apply(entryOf(m));
    if (view) { try { v.v.setView(view); v.v.render(); } catch { /* yoksay */ } }
    if (!keepSel) sel = [];
    sel = sel.filter((i) => i < m.atoms.length);
    v.setHighlight(sel);
    refreshStereo(m);
    updateUI();
    detectSym();
  }

  /** Yapıyı değiştirir: geri alınabilir adım, sahnenin yenilenmesi ve belge geçmişindeki satır (name). */
  function commit(m, { keepSel = false, status = '', name = 'Yapıyı düzenle' } = {}) {
    if (!hist) hist = B().history(currentModel());
    const old = hist.current;
    hist.push(m);
    render(m, { keepSel });
    if (M3D.Extras && old && old.atoms && !M3D.Extras.empty(M3D.Extras.get())) M3D.Extras.put(M3D.Extras.remap(M3D.Extras.get(), old.atoms, m.atoms));
    if (M3D.History) M3D.History.push(T(name), 'edit');
    setStatus(status);
  }

  /* ---------- seçim ---------- */
  const picking = () => editing || !!box;
  function picked(atom, ev) {
    const v = ctx.viewer;
    if (!picking()) {
      // Olağan kip: tıklama, seçim süzgecine göre seçer (js/selection.js); protein panelindeki dizi de işaretlenir
      if (M3D.Selection && v.model && atom.model === v.model.getID()) M3D.Selection.click(atom.index, ev);
      return false;
    }
    if (M3D.Selection) M3D.Selection.touch();
    if (!v.model || atom.model !== v.model.getID()) return true;
    const i = atom.index;
    if (tool !== 'select' && !macro) { toolPick(i); return true; }
    const k = sel.indexOf(i);
    if (k >= 0) sel.splice(k, 1);
    // Bağ, açı ve dihedral için sıradan tıklama son dört atomu tutar; Shift ile ya da dikdörtgen kipinde sınır yoktur
    else { sel.push(i); if (sel.length === 5 && !box && !(ev && ev.shiftKey)) sel.shift(); }
    v.setHighlight(sel);
    updateUI();
    return true;
  }

  function setSel(list) {
    sel = list.slice();
    ctx.viewer.setHighlight(sel);
    updateUI();
  }
  /** Seçim işlemleri için yapı: proteinde kalıntı bilgisiyle, küçük molekülde kurucunun modeli. */
  function selModel() {
    if (!macro) return currentModel();
    const at = ctx.viewer.atoms;
    return {
      atoms: at.map((a) => ({ el: normEl(a.elem), x: a.x, y: a.y, z: a.z, res: [a.chain, a.resi, a.icode, a.resn].join('|') })),
      bonds: at.flatMap((a, i) => (a.bonds || []).filter((j) => j > i).map((j) => ({ a: i, b: j, o: 1 }))),
    };
  }
  /** Seçimi genişletir (js/builder3d.js grow); sahnede gizli olan atomlar seçilmez. */
  function growSel(how) {
    const v = ctx.viewer;
    if (!v.atoms.length) return;
    const dist = Number(String($('#sel-dist').value).replace(',', '.'));
    setSel(B().grow(selModel(), sel, how, { dist, whole: macro }).filter((i) => v.isVisible(v.atoms[i])));
  }

  /* Dikdörtgenle seçim: sahnenin üstünde olayları alan katman. Sağ tuş ve tekerlek sahneye geçirilir. */
  let box = null;
  function boxSelect(on) {
    const want = on === undefined ? !box : !!on;
    if (!want) {
      if (box) { box.remove(); box = null; updateUI(); }
      return false;
    }
    if (box) return true;
    const v = ctx.viewer;
    if (!ctx.getCurrent() || !v.atoms.length) { ctx.toast(T('Önce bir molekül açın.'), 'error'); return false; }
    if (tool !== 'select') setTool('select');
    v.setMeasureMode(null);
    const layer = document.createElement('div');
    layer.className = 'box-layer';
    layer.id = 'box-layer';
    const rect = document.createElement('div');
    rect.className = 'box-rect';
    rect.hidden = true;
    layer.append(rect);
    const pass = (type, e) => v.v.getCanvas().dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: e.clientX, clientY: e.clientY, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey }));
    let from = null; // { x, y } sol tuşla başlayan dikdörtgen
    let turning = false; // sağ tuş: sahneyi döndürür
    const isDrag = (e) => Math.hypot(e.clientX - from.x, e.clientY - from.y) >= 4;
    layer.addEventListener('pointerdown', (e) => {
      layer.setPointerCapture(e.pointerId);
      if (e.button === 0) from = { x: e.clientX, y: e.clientY };
      else { turning = true; pass('mousedown', e); }
      e.preventDefault();
    });
    layer.addEventListener('pointermove', (e) => {
      if (turning) { pass('mousemove', e); return; }
      if (!from) return;
      const r = layer.getBoundingClientRect();
      rect.hidden = !isDrag(e);
      Object.assign(rect.style, { left: `${Math.min(from.x, e.clientX) - r.left}px`, top: `${Math.min(from.y, e.clientY) - r.top}px`, width: `${Math.abs(e.clientX - from.x)}px`, height: `${Math.abs(e.clientY - from.y)}px` });
    });
    layer.addEventListener('pointerup', (e) => {
      if (turning) { turning = false; pass('mouseup', e); return; }
      if (!from) return;
      rect.hidden = true;
      if (!isDrag(e)) { from = null; pass('mousedown', e); pass('mouseup', e); return; } // tek atom: sahnenin kendi tıklaması
      const [x, y] = [root.scrollX, root.scrollY];
      const raw = B().inBox(v.screenPoints(), { x0: from.x + x, y0: from.y + y, x1: e.clientX + x, y1: e.clientY + y });
      from = null;
      const f = M3D.Selection ? M3D.Selection.filter : 'all';
      const inside = f === 'all' || f === 'atom' || f === 'bond' ? raw : [...new Set(raw.flatMap((i) => M3D.Selection.expand(v.atoms, i, f)))];
      const hit = new Set(inside);
      if (e.ctrlKey || e.metaKey) setSel(sel.filter((i) => !hit.has(i)));
      else if (e.shiftKey) setSel([...sel, ...inside.filter((i) => !sel.includes(i))]);
      else setSel(inside);
    });
    layer.addEventListener('pointercancel', () => { from = null; turning = false; rect.hidden = true; });
    layer.addEventListener('contextmenu', (e) => e.preventDefault());
    layer.addEventListener('wheel', (e) => { e.preventDefault(); v.v.getCanvas().dispatchEvent(new WheelEvent('wheel', e)); }, { passive: false });
    v.el.append(layer);
    box = layer;
    updateUI();
    return true;
  }

  /** Newman izdüşümü (js/newman.js). ids: bağın iki ya da dihedralin dört atomu; verilmezse seçim. */
  function newman(ids) {
    const pick = ids || (sel.length === 2 || sel.length === 4 ? sel.slice() : []);
    return M3D.Newman.open({ model: currentModel, viewer: ctx.viewer, commit: (m, status) => commit(m, { keepSel: true, status, name: 'Dihedrali değiştir' }), save: ctx.save, toast: ctx.toast }, pick);
  }

  function toolPick(i) {
    const n = PICKS[tool];
    if (n) {
      if (sel.length >= n) sel = [];
      const k = sel.indexOf(i);
      if (k >= 0) sel.splice(k, 1); else sel.push(i);
      ctx.viewer.setHighlight(sel);
      updateUI();
      return;
    }
    sel = [i];
    if (tool === 'element') {
      const m = currentModel();
      if (m.atoms[i].el === element) { sel = []; return; }
      setElementOp();
    } else if (tool === 'fragment') fragOp();
    else if (tool === 'delete') deleteOp();
    else if (tool === 'addh') hydrogensOp(true);
    if (tool !== 'fragment') { sel = []; ctx.viewer.setHighlight([]); updateUI(); }
  }

  /**
   * Araç seçer: 'select' | 'element' | 'fragment' | 'delete' | 'addh' | 'bond' | 'angle' | 'dihedral'.
   * o.el (element aracı), o.frag (parça kimliği). Araç bu yapıda kullanılamıyorsa false döner.
   */
  function setTool(name, o = {}) {
    boxSelect(false);
    if (name !== 'select') {
      const cur = ctx.getCurrent();
      if (cur && cur.info && cur.info.isMacro) { ctx.toast(T('Kurucu araçları küçük moleküllerde çalışır; önce bir molekül açın ya da Yeni molekül deyin.'), 'error'); return false; }
      if (o.el) chooseElement(o.el);
      if (!editing) { fillFragments(); setEditing(true); if (!editing) return false; autoEdit = true; }
      if (o.frag) { $('#build-frag').value = o.frag; syncFragDel(); }
    }
    tool = name;
    sel = [];
    ctx.viewer.setHighlight([]);
    if (name === 'select' && autoEdit) { autoEdit = false; setEditing(false); }
    document.body.classList.toggle('build-tool', name !== 'select');
    updateUI();
    return true;
  }
  /** Bağ, açı ve dihedral aracında seçimin ölçüsü: {kind, names, value, order} ya da null. */
  function geometry() {
    const n = PICKS[tool];
    if (!editing || macro || !n || sel.length !== n) return null;
    const m = currentModel();
    const [i, j, k, l] = sel;
    const value = n === 2 ? B().distance(m, i, j) : n === 3 ? B().angle(m, i, j, k) : B().dihedral(m, i, j, k, l);
    const bi = n === 2 ? B().bondIndex(m, i, j) : -1;
    return { kind: tool, names: sel.map((x) => label(m, x)), value, order: bi >= 0 ? m.bonds[bi].o : 0 };
  }
  function withValue(val) {
    const m = currentModel();
    const [i, j, k, l] = sel;
    return sel.length === 2 ? B().setDistance(m, i, j, val) : sel.length === 3 ? B().setAngle(m, i, j, k, val) : B().setDihedral(m, i, j, k, l, val);
  }
  /** Değeri sahnede gösterir; `keep` verilirse geri alınabilir bir adım olarak işler. */
  function setGeometry(val, keep) {
    if (!geometry() || !Number.isFinite(val)) return;
    const out = withValue(val);
    if (keep) commit(out, { keepSel: true, name: { bond: 'Bağ uzunluğunu değiştir', angle: 'Açıyı değiştir', dihedral: 'Dihedrali değiştir' }[tool] || 'Geometriyi değiştir' });
    else ctx.viewer.previewCoords(out.atoms);
  }
  /** Seçili parçayı ya da elementi yeni bir molekül olarak başlatır (boş sahne). */
  function startWith(o = {}) {
    const m0 = B().empty(T('Yeni yapı'));
    let m;
    const f = o.frag ? findFrag(o.frag) : null;
    if (f) m = B().addMolecule(m0, f).model;
    else m = B().addHydrogens(B().addAtom(m0, -1, o.el || 'C').model);
    macro = false;
    hist = B().history(m);
    render(m);
    if (M3D.History) M3D.History.push(T('Yeni molekül'), 'open');
  }

  function label(m, i) { return `${m.atoms[i].el}${i + 1}`; }

  function updateUI() {
    renderCard();
    for (const fn of listeners) fn();
  }
  function renderCard() {
    const m = macro ? null : (hist ? hist.current : null) || (editing ? currentModel() : null);
    $('#build-undo').disabled = !(hist && hist.canUndo);
    $('#build-redo').disabled = !(hist && hist.canRedo);
    renderSel();
    const selEl = $('#build-sel');
    if (!editing) return;
    if (macro) {
      const v = ctx.viewer;
      const a = sel.length ? v.atoms[sel[sel.length - 1]] : null;
      $('#build-res').hidden = !a;
      if (a) {
        $('#build-res-name').value = (a.resn || '').trim();
        if (sel.length === 1) selEl.textContent = `${T('Seçili kalıntı')}: ${(a.resn || '').trim()} ${a.resi}${a.chain ? `:${a.chain}` : ''}`;
      } else selEl.textContent = T('Kalıntı adını değiştirmek için sahnede bir atoma tıklayın.');
      return;
    }
    const ic = $('#build-ic');
    ic.hidden = !(sel.length >= 2 && sel.length <= 4 && m);
    if (!ic.hidden) {
      const [lab, step, val] = sel.length === 2 ? ['Uzaklık (Å)', 0.01, B().distance(m, sel[0], sel[1])]
        : sel.length === 3 ? ['Açı (°)', 0.1, B().angle(m, sel[0], sel[1], sel[2])]
          : ['Dihedral (°)', 0.1, B().dihedral(m, sel[0], sel[1], sel[2], sel[3])];
      $('#build-ic-label').textContent = T(lab);
      const inp = $('#build-ic-val');
      inp.step = String(step);
      if (document.activeElement !== inp) inp.value = val.toFixed(sel.length === 2 ? 3 : 2);
    }
  }

  /** Seçim bölümü: düzenleme kipi kapalıyken de görünür. */
  function renderSel() {
    const cur = ctx.getCurrent();
    const at = ctx.viewer.atoms;
    const n = sel.length;
    $('#build-select').hidden = !cur;
    $('#sel-more').hidden = !n;
    $('#sel-none').disabled = !n;
    $('#sel-box').setAttribute('aria-pressed', String(!!box));
    document.querySelectorAll('#build-select [data-grow="residue"]').forEach((b) => { b.hidden = !macro; });
    const list = n <= 8 ? sel.map((i) => (at[i] ? `${normEl(at[i].elem)}${i + 1}` : '')).join(', ') : B().rangeText(sel);
    $('#build-sel').textContent = n ? (n <= 4 ? `${T('Seçili')}: ${list}` : `${n} ${T('atom seçili')}: ${list.length > 90 ? `${list.slice(0, 88)}…` : list}`)
      : T(picking() && !box ? 'Seçim yok. Atomlara tıklayın (dörtten çok atom için Shift ile) ya da dikdörtgenle seçin.' : 'Seçim yok. Dikdörtgenle seçin ya da düzenle kipinde atomlara tıklayın.');
  }

  function setStatus(t) { $('#build-status').textContent = t || ''; }
  function need(n, msg) {
    if (sel.length !== n) { ctx.toast(T(msg), 'error'); return false; }
    return true;
  }

  /* ---------- düzenleme işlemleri ---------- */
  function addAtomOp() {
    let m = currentModel();
    const Bd = B();
    if (!sel.length) {
      const r = Bd.addAtom(m, -1, element);
      const out = Bd.addHydrogens(r.model, [r.index]);
      sel = [r.index];
      return commit(out, { keepSel: true, name: 'Atom ekle' });
    }
    const i = sel[sel.length - 1];
    if (m.atoms[i].el === 'H' && Bd.neighbors(m, i).length === 1) {
      if (element === 'H') return;
      m = Bd.setElement(m, i, element);
      sel = [i];
      return commit(Bd.addHydrogens(m, [i]), { keepSel: true, name: 'Atom ekle' });
    }
    if (element === 'H') { const r = Bd.addAtom(m, i, 'H'); sel = [r.index]; return commit(r.model, { keepSel: true, name: 'Atom ekle' }); }
    const frag = { atoms: [[element, 0, 0, 0], ['H', -1, 0, 0]], bonds: [[0, 1, 1]], anchor: 0, leaving: 1 };
    const r = Bd.attachFragment(m, i, frag);
    const k = r.added[0];
    sel = [k];
    commit(Bd.addHydrogens(r.model, [k]), { keepSel: true, name: 'Atom ekle' });
  }

  function setElementOp() {
    if (!sel.length) return ctx.toast(T('Önce bir ya da daha çok atom seçin.'), 'error');
    let m = currentModel();
    for (const i of sel) m = B().setElement(m, i, element);
    const r = B().fixHydrogens(m, sel);
    sel = sel.map((i) => r.map.get(i)).filter((i) => i != null);
    commit(r.model, { keepSel: true, name: 'Elementi değiştir' });
  }

  function deleteOp() {
    if (!sel.length) return ctx.toast(T('Önce silinecek atomları seçin.'), 'error');
    const m = currentModel();
    const del = new Set(sel);
    // ağır atomla birlikte yalnızca ona bağlı uç hidrojenler gider
    for (const i of sel) if (m.atoms[i].el !== 'H') for (const k of B().neighbors(m, i)) if (m.atoms[k].el === 'H' && B().neighbors(m, k).length === 1) del.add(k);
    if (del.size >= m.atoms.length) return ctx.toast(T('Yapıda en az bir atom kalmalı.'), 'error');
    commit(B().deleteAtoms(m, [...del]), { name: 'Atom sil' });
  }

  function bondOp(o) {
    if (!need(2, 'Bağ için iki atom seçin.')) return;
    const [a, b] = sel;
    const m0 = currentModel();
    if (o > 0 && B().bondIndex(m0, a, b) < 0 && B().distance(m0, a, b) > 3.5) return ctx.toast(T('Bu iki atom bağ kurmak için çok uzak.'), 'error');
    const r = B().fixHydrogens(B().setBondOrder(m0, a, b, o), [a, b]);
    sel = [r.map.get(a), r.map.get(b)].filter((i) => i != null);
    commit(r.model, { keepSel: true, name: o ? 'Bağ derecesini değiştir' : 'Bağı kaldır' });
  }

  function icOp() {
    const val = Number(String($('#build-ic-val').value).replace(',', '.'));
    if (!Number.isFinite(val)) return;
    const m = currentModel();
    const [i, j, k, l] = sel;
    let out;
    if (sel.length === 2) {
      if (val < 0.3 || val > 20) return ctx.toast(T('Uzaklık 0,3–20 Å arasında olmalı.'), 'error');
      out = B().setDistance(m, i, j, val);
    } else if (sel.length === 3) {
      if (val <= 0 || val >= 180) return ctx.toast(T('Açı 0–180° arasında olmalı.'), 'error');
      out = B().setAngle(m, i, j, k, val);
    } else if (sel.length === 4) out = B().setDihedral(m, i, j, k, l, val);
    else return;
    commit(out, { keepSel: true, name: 'Geometriyi değiştir' });
  }

  function hydrogensOp(add) {
    const m = currentModel();
    const heavy = sel.filter((i) => m.atoms[i].el !== 'H');
    const list = heavy.length ? heavy : null;
    if (add) return commit(B().addHydrogens(m, list || undefined), { name: 'Hidrojen ekle' });
    const out = B().removeHydrogens(m, list || undefined);
    if (!out.atoms.length) return undefined;
    return commit(out, { name: 'Hidrojenleri çıkar' });
  }

  async function cleanOp() {
    const E = M3D.ChemEngine;
    if (!E || !E.available || !E.available()) return ctx.toast(T('Kimya motoru bu ortamda kullanılamıyor.'), 'error');
    const m = currentModel();
    setStatus(T('Temizleniyor…'));
    try {
      const r = await E.minimize3D(B().toMolblock(m));
      const out = B().clone(m);
      r.coords.forEach((c, i) => { if (out.atoms[i]) { out.atoms[i].x = c[0]; out.atoms[i].y = c[1]; out.atoms[i].z = c[2]; } });
      commit(out, { keepSel: true, name: 'Yapıyı iyileştir', status: `${T('Kuvvet alanı enerjisi')}: ${nf(r.energy0, 1)} → ${nf(r.energy, 1)} kcal/mol` });
    } catch (e) {
      setStatus('');
      ctx.toast(e.message || T('Temizleme başarısız.'), 'error');
    }
  }

  /* ---------- parçalar ---------- */
  function userFragments() {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || '[]').filter((f) => f && Array.isArray(f.atoms)); } catch { return []; }
  }
  function saveUserFragments(list) {
    try { localStorage.setItem(USER_KEY, JSON.stringify(list)); return true; } catch { return false; }
  }
  function allFragments() {
    const groups = (M3D.FRAGMENTS || []).filter((g) => g.id !== 'solv');
    const user = userFragments();
    return user.length ? [...groups, { id: 'user', name: 'Benim parçalarım', en: 'My fragments', items: user }] : groups;
  }
  function findFrag(id) {
    for (const g of [...allFragments(), ...(M3D.FRAGMENTS || [])]) for (const f of g.items) if (f.id === id) return f;
    return null;
  }
  const fragName = (x) => (M3D.I18N && M3D.I18N.lang === 'en' && x.en ? x.en : x.name);
  function fillFragments() {
    const s = $('#build-frag');
    const prev = s.value;
    s.innerHTML = allFragments().map((g) => `<optgroup label="${esc(fragName(g))}">${g.items.map((f) => `<option value="${esc(f.id)}">${esc(fragName(f))}</option>`).join('')}</optgroup>`).join('');
    if (prev && findFrag(prev)) s.value = prev;
    const solv = (M3D.FRAGMENTS || []).find((g) => g.id === 'solv');
    $('#build-solv').innerHTML = solv ? solv.items.map((f) => `<option value="${esc(f.id)}">${esc(fragName(f))}</option>`).join('') : '';
    syncFragDel();
  }
  function syncFragDel() { $('#build-frag-del').hidden = !String($('#build-frag').value).startsWith('u-'); }
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function fragOp() {
    const f = findFrag($('#build-frag').value);
    if (!f) return;
    const m = currentModel();
    if (sel.length === 1) {
      const r = B().attachFragment(m, sel[0], f);
      sel = [];
      commit(r.model, { name: `${T('Ekle')}: ${fragName(f)}`, status: `${fragName(f)} ${T('bağlandı')}.` });
      return ctx.viewer.keepInView();
    }
    const r = B().addMolecule(m, f);
    commit(r.model, { name: `${T('Ekle')}: ${fragName(f)}`, status: `${fragName(f)} ${T('sahneye eklendi')}.` });
    return ctx.viewer.keepInView();
  }

  /** Varlıklar paneli: parçayı seçili hidrojene bağlar ya da (at verilirse o noktaya) ayrı molekül olarak ekler. */
  function fragAdd(f, { at = null, hydrogen = -1 } = {}) {
    const cur = ctx.getCurrent();
    if (cur && cur.info.isMacro) return false;
    const name = `${T('Ekle')}: ${fragName(f)}`;
    if (!cur) {
      macro = false;
      const m = B().addMolecule(B().empty(fragName(f)), f).model;
      hist = B().history(m);
      render(m);
      if (M3D.History) M3D.History.push(name, 'open');
      return true;
    }
    const m = currentModel();
    if (m.atoms.length + f.atoms.length > MAX_ATOMS) { ctx.toast(T('Düzenleme en çok 2000 atomlu yapılar içindir.'), 'error'); return false; }
    if (hydrogen >= 0 && f.leaving != null) {
      const r = B().attachFragment(m, hydrogen, f);
      sel = [];
      commit(r.model, { name, status: `${fragName(f)} ${T('bağlandı')}.` });
      ctx.viewer.keepInView();
      return true;
    }
    const r = B().addMolecule(m, f);
    if (at) {
      const c = [0, 0, 0];
      for (const i of r.added) { const a = r.model.atoms[i]; c[0] += a.x / r.added.length; c[1] += a.y / r.added.length; c[2] += a.z / r.added.length; }
      for (const i of r.added) { const a = r.model.atoms[i]; a.x += at.x - c[0]; a.y += at.y - c[1]; a.z += at.z - c[2]; }
    }
    sel = r.added.slice();
    commit(r.model, { name, keepSel: true, status: `${fragName(f)} ${T('sahneye eklendi')}.` });
    ctx.viewer.keepInView();
    return true;
  }

  function fragSaveOp() {
    const m = currentModel();
    if (sel.length !== 1 || m.atoms[sel[0]].el !== 'H' || B().neighbors(m, sel[0]).length !== 1) {
      return ctx.toast(T('Bağlanma noktası olacak tek bir hidrojen seçin.'), 'error');
    }
    const h = sel[0];
    const user = userFragments();
    const name = `${m.title || B().formula(m)} (${user.length + 1})`;
    const f = {
      id: `u-${Date.now().toString(36)}`, name, en: name,
      atoms: m.atoms.map((a) => [a.el, +a.x.toFixed(4), +a.y.toFixed(4), +a.z.toFixed(4)]),
      bonds: m.bonds.map((b) => [b.a, b.b, b.o]),
      anchor: B().neighbors(m, h)[0], leaving: h,
    };
    if (m.atoms.some((a) => a.charge)) f.charges = m.atoms.map((a) => a.charge || 0);
    user.push(f);
    if (!saveUserFragments(user)) return ctx.toast(T('Parça kaydedilemedi.'), 'error');
    fillFragments();
    $('#build-frag').value = f.id;
    syncFragDel();
    setStatus(`${T('Parça kaydedildi')}: ${name}`);
    if (M3D.Assets) M3D.Assets.refresh();
  }

  function fragDelOp() {
    const id = $('#build-frag').value;
    saveUserFragments(userFragments().filter((f) => f.id !== id));
    fillFragments();
  }

  function solvOp() {
    const f = findFrag($('#build-solv').value);
    const n = Math.max(1, Math.min(200, Math.round(Number($('#build-solv-n').value) || 0)));
    if (!f) return;
    const m = currentModel();
    if (m.atoms.length + n * f.atoms.length > MAX_ATOMS) return ctx.toast(T('Çok fazla atom: daha az çözücü molekülü seçin.'), 'error');
    const r = B().solvate(m, f, n, { seed: 7 + (hist ? hist.current.atoms.length : 0) });
    commit(r.model, { name: 'Çözücü ekle', status: `${r.placed}/${r.requested} ${T('çözücü molekülü yerleştirildi')}.` });
  }

  /** Seçili atomların biçimsel yükü. */
  function setCharge(q) {
    if (!sel.length) return ctx.toast(T('Önce atom seçin.'), 'info');
    const m = B().clone(currentModel());
    for (const i of sel) if (m.atoms[i]) m.atoms[i].charge = q;
    return commit(m, { keepSel: true, name: `${T('Yük')}: ${q > 0 ? '+' : q < 0 ? '−' : ''}${Math.abs(q)}` });
  }

  /* ---------- R/S, E/Z ---------- */
  async function refreshStereo(m) {
    const v = ctx.viewer;
    const my = ++stereoSeq;
    if (!stereoOn || macro || !m || !m.atoms.length) { v.setTags(null); return; }
    const E = M3D.ChemEngine;
    if (!E || !E.available || !E.available()) { v.setTags(null); return; }
    try {
      const r = await E.stereoLabels(B().toMolblock(m));
      if (my !== stereoSeq) return;
      const tags = [...r.atoms.map((a) => ({ i: a.i, text: a.label })), ...r.bonds.map((b) => ({ i: b.a, j: b.b, text: b.label }))];
      v.setTags(tags);
      setStatus(tags.length ? '' : T('Stereo merkezi ya da E/Z bağı yok.'));
    } catch (e) {
      if (my === stereoSeq) { v.setTags(null); setStatus(e.message || ''); }
    }
  }

  /* ---------- kalıntı adı (makromolekül) ---------- */
  function residueOp() {
    const v = ctx.viewer;
    const a = sel.length ? v.atoms[sel[sel.length - 1]] : null;
    const name = String($('#build-res-name').value || '').trim().toUpperCase();
    if (!a || !/^[A-Z0-9]{1,3}$/.test(name)) return ctx.toast(T('Kalıntı adı 1–3 harf ya da rakam olmalı.'), 'error');
    const cur = ctx.getCurrent();
    if (!cur || !/^pdb$/i.test(cur.entry.format || '')) return ctx.toast(T('Kalıntı adı yalnızca protein yapı dosyalarında değiştirilebilir.'), 'error');
    if (!hist) hist = B().history(cur.entry.data);
    const resi = String(a.resi).trim();
    const chain = String(a.chain || '').trim();
    let n = 0;
    const text = String(cur.entry.data).split('\n').map((l) => {
      if (!/^(ATOM {2}|HETATM)/.test(l)) return l;
      if (l.slice(22, 26).trim() !== resi || l.slice(21, 22).trim() !== chain) return l;
      n += 1;
      return `${l.slice(0, 17)}${name.padStart(3)}${l.slice(20)}`;
    }).join('\n');
    if (!n) return;
    hist.push(text);
    applyMacro(text);
    setStatus(`${n} ${T('atomun kalıntı adı değişti')}.`);
  }
  function applyMacro(text) {
    const cur = ctx.getCurrent();
    token += 1;
    const e = { ...cur.entry, data: text, meta: { ...cur.entry.meta, builder: token } };
    let view = null;
    try { view = ctx.viewer.v.getView(); } catch { view = null; }
    ctx.apply(e);
    if (view) { try { ctx.viewer.v.setView(view); ctx.viewer.v.render(); } catch { /* yoksay */ } }
    sel = [];
    updateUI();
  }

  /* ---------- geri al ---------- */
  function undoOp(redo) {
    if (!hist) return;
    const v = redo ? hist.redo() : hist.undo();
    if (v == null) return;
    if (macro) applyMacro(v);
    else render(v);
    if (M3D.History) M3D.History.seek((r) => r.snap.model === v || (!r.snap.model && !hist.canUndo));
  }
  /** Belge geçmişi: verilen modeli (küçük molekül) ya da protein metnini yeniden sahneye koyar. */
  function restore(m) {
    const text = typeof m === 'string';
    if (!hist || !hist.goto(m)) hist = B().history(m);
    macro = text;
    if (text) applyMacro(m); else render(m);
  }
  /**
   * Atomların yeni konumlarını yapıya işler (Taşı, Bük, benzetim, yol). xyz: [[x, y, z], …] ya da düz dizi.
   * Proteinde yalnız PDB biçimi yazılabilir; yazılamazsa false döner.
   */
  /* ---------- Protein dosyasındaki ligandı düzenleme (yalnız PDB) ---------- */
  const COL = { ser: [6, 11], name: [12, 16], resn: [17, 20], chain: [21, 22], resi: [22, 26], icode: [26, 27], xyz: [30, 54], el: [76, 78] };
  const cut = (l, k) => l.slice(COL[k][0], COL[k][1]).trim();
  const isAtom = (l) => /^(ATOM {2}|HETATM)/.test(l);
  /** Atom satırı yazar (PDB sütunları). */
  function pdbLine(a) {
    const nm = a.name.length >= 4 ? a.name.slice(0, 4) : ` ${a.name.padEnd(3)}`;
    const n = (v) => v.toFixed(3).padStart(8).slice(0, 8);
    return `HETATM${String(a.serial).padStart(5)} ${nm}${(a.alt || ' ')}${a.resn.padStart(3)} ${(a.chain || ' ').slice(0, 1)}${String(a.resi).padStart(4)}${a.icode || ' '}   ${n(a.x)}${n(a.y)}${n(a.z)}  1.00  0.00          ${a.el.toUpperCase().padStart(2)}  `;
  }
  /**
   * Protein (PDB) dosyasındaki ligandı düzenler; sahnedeki atom dizinleriyle çalışır:
   *   del: [dizin]                                silinecek atomlar (bağlı uç hidrojenleriyle)
   *   add: [{ el, x, y, z, bond: [dizin|yeniNo] }] eklenecek atomlar (yeniNo: aynı çağrıdaki öteki yeni atom, -1-k)
   *   set: [{ i: dizin, el }]                      elementi değişen atomlar
   * Dönen: true (yazıldı) ya da false (biçim uygun değil).
   */
  function editMacro({ del = [], add = [], set = [] } = {}, name = 'Yapıyı düzenle') {
    const cur = ctx.getCurrent();
    if (!cur) return false;
    if (!/^pdb$/i.test(cur.entry.format || '')) { ctx.toast(T('Ligand yalnız PDB biçimindeki protein dosyalarında düzenlenebilir. Dosyayı PDB olarak kaydedip yeniden açın.'), 'error'); return false; }
    const at = ctx.viewer.atoms;
    const gone = new Set();
    for (const i of del) {
      if (!at[i]) continue;
      gone.add(at[i].serial);
      if (normEl(at[i].elem) !== 'H') for (const j of at[i].bonds || []) if (at[j] && normEl(at[j].elem) === 'H' && (at[j].bonds || []).length === 1) gone.add(at[j].serial);
    }
    const host = add.length ? at[add.find((a) => (a.bond || []).some((b) => b >= 0)) ? add.find((a) => (a.bond || []).some((b) => b >= 0)).bond.find((b) => b >= 0) : -1] : null;
    const byEl = new Map(set.map((x) => [at[x.i] && at[x.i].serial, normEl(x.el)]));
    const lines = String(cur.entry.data).split('\n');
    let maxSer = 0;
    let last = -1; // ligandın son satırı
    const used = new Set();
    lines.forEach((l, k) => {
      if (!isAtom(l)) return;
      const ser = parseInt(l.slice(6, 11), 10);
      if (ser > maxSer) maxSer = ser;
      if (host && cut(l, 'chain') === (host.chain || '').trim() && cut(l, 'resi') === String(host.resi) && cut(l, 'resn') === (host.resn || '').trim()) { last = k; used.add(cut(l, 'name')); }
    });
    if (add.length && last < 0) { ctx.toast(T('Eklenecek yer bulunamadı.'), 'error'); return false; }
    const fresh = [];
    add.forEach((a, k) => {
      const el = normEl(a.el);
      let n = 1;
      let nm = `${el.toUpperCase()}${n}`;
      while (used.has(nm)) nm = `${el.toUpperCase()}${++n}`;
      used.add(nm);
      fresh.push({ ...a, el, name: nm, serial: ++maxSer, resn: (host.resn || 'LIG').trim(), chain: host.chain, resi: host.resi, icode: (host.icode || ' ') });
    });
    const serOf = (b) => (b >= 0 ? (at[b] ? at[b].serial : null) : (fresh[-1 - b] ? fresh[-1 - b].serial : null));
    const conect = [];
    fresh.forEach((a) => { for (const b of a.bond || []) { const s = serOf(b); if (s && !gone.has(s)) conect.push(`CONECT${String(a.serial).padStart(5)}${String(s).padStart(5)}`); } });
    const out = [];
    lines.forEach((l, k) => {
      if (isAtom(l)) {
        const ser = parseInt(l.slice(6, 11), 10);
        if (gone.has(ser)) return;
        const el = byEl.get(ser);
        // Element değişince atom adı da yeni elementle yazılır (ad, sahnedeki etiketi verir)
        if (el) { const nm = `${el.toUpperCase()}${cut(l, 'name').replace(/^[A-Za-z]+/, '') || ''}`.slice(0, 4); l = `${l.slice(0, 12)}${(nm.length >= 4 ? nm : ` ${nm.padEnd(3)}`)}${l.slice(16, 76)}${el.toUpperCase().padStart(2)}${l.slice(78)}`; }
      } else if (/^CONECT/.test(l)) {
        const nums = (l.slice(6).match(/.{1,5}/g) || []).map((x) => parseInt(x, 10)).filter((x) => Number.isFinite(x) && !gone.has(x));
        if (nums.length < 2) return;
        l = `CONECT${nums.map((x) => String(x).padStart(5)).join('')}`;
      }
      out.push(l);
      if (k === last) for (const a of fresh) out.push(pdbLine(a));
    });
    const text = `${out.join('\n').replace(/\nEND\s*$/, '')}\n${conect.join('\n')}${conect.length ? '\n' : ''}END\n`;
    if (!hist) hist = B().history(cur.entry.data);
    macro = true;
    hist.push(text);
    applyMacro(text);
    if (M3D.History) M3D.History.push(T(name), 'edit');
    return true;
  }

  function moveTo(xyz, name = 'Taşı', o = {}) {
    const at = (i) => (Array.isArray(xyz[0]) ? xyz[i] : [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]]);
    const cur = ctx.getCurrent();
    if (!cur) return false;
    if (!cur.info.isMacro) {
      const m = B().clone(currentModel());
      m.atoms.forEach((a, i) => { [a.x, a.y, a.z] = at(i); });
      commit(m, { keepSel: true, name, ...o });
      return true;
    }
    if (!/^pdb$/i.test(cur.entry.format || '')) { ctx.toast(T('Atom konumu yalnız PDB biçimindeki protein dosyalarında değiştirilebilir.'), 'error'); return false; }
    const by = new Map();
    ctx.viewer.atoms.forEach((a, i) => { if (!by.has(a.serial)) by.set(a.serial, i); });
    const num = (v) => v.toFixed(3).padStart(8).slice(0, 8);
    let done = false;
    const text = String(cur.entry.data).split('\n').map((l) => {
      if (/^ENDMDL/.test(l)) done = true;
      if (done || !/^(ATOM {2}|HETATM)/.test(l)) return l;
      const i = by.get(parseInt(l.slice(6, 11), 10));
      return i == null ? l : l.slice(0, 30) + at(i).map(num).join('') + l.slice(54);
    }).join('\n');
    const keep = sel.slice();
    if (!hist) hist = B().history(cur.entry.data);
    macro = true;
    hist.push(text);
    applyMacro(text);
    setSel(keep);
    if (M3D.History) M3D.History.push(T(name), 'edit');
    return true;
  }

  /* ---------- kip ---------- */
  function setEditing(on) {
    if (!on && tool !== 'select') { tool = 'select'; autoEdit = false; document.body.classList.remove('build-tool'); }
    const cur = ctx.getCurrent();
    if (on && cur && cur.info && cur.info.isMacro && !/^pdb$/i.test(cur.entry.format || '')) {
      ctx.toast(T('Bu büyük yapı düzenlenemez; yalnızca protein yapı dosyalarında kalıntı adları değiştirilebilir.'), 'error');
      on = false;
    }
    if (on && cur && !cur.info.isMacro && ctx.viewer.atoms.length > MAX_ATOMS) {
      ctx.toast(T('Düzenleme en çok 2000 atomlu yapılar içindir.'), 'error');
      on = false;
    }
    editing = !!on;
    const btn = $('#build-toggle');
    btn.setAttribute('aria-pressed', String(editing));
    btn.textContent = editing ? T('Düzenle kipini kapat') : T('Düzenle kipini aç');
    $('#build-body').hidden = !editing;
    document.body.classList.toggle('build-mode', editing);
    if (editing) {
      ctx.viewer.setMeasureMode(null);
      document.querySelectorAll('#measure-tools button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      macro = !!(cur && cur.info && cur.info.isMacro);
      document.querySelectorAll('#build-body .build-sec').forEach((s) => { s.hidden = macro ? s.id !== 'build-res' : s.id === 'build-res' || (s.id === 'build-ic' && sel.length < 2); });
      if (!cur) { hist = B().history(B().empty()); commit(methane(), { name: 'Yeni molekül' }); }
      fillFragments();
    } else {
      sel = [];
      ctx.viewer.setHighlight([]);
    }
    updateUI();
  }

  function methane() {
    const r = B().addAtom(B().empty(T('Yeni yapı')), -1, 'C');
    return B().addHydrogens(r.model);
  }

  /** app.show() sonrası: kurucunun dışından yeni yapı geldiyse geçmişi sıfırla */
  function update(cur) {
    const mine = cur && cur.entry && cur.entry.meta && cur.entry.meta.builder === token && token > 0;
    if (!mine) {
      hist = null;
      sel = [];
      macro = !!(cur && cur.info && cur.info.isMacro);
      if (macro && tool !== 'select') setTool('select');
      if (editing) setEditing(true);
      if (stereoOn && !macro) refreshStereo(currentModel());
      detectSym();
    }
    if (!cur) boxSelect(false);
    updateUI();
  }

  /* ---------- periyodik tablo ---------- */
  function buildPT() {
    const g = $('#pt-grid');
    if (g.childElementCount) return;
    g.innerHTML = PT.map((e) => (e ? `<button type="button" data-el="${e}" title="${esc((M3D.CHEM && M3D.CHEM.ELEMENT_NAMES && M3D.CHEM.ELEMENT_NAMES[e]) || e)}">${e}</button>` : '<span></span>')).join('');
  }
  function chooseElement(el) {
    element = el;
    document.querySelectorAll('#build-elements [data-el]').forEach((b) => b.classList.toggle('on', b.dataset.el === el));
    const ptBtn = $('#build-pt');
    const inPalette = !!document.querySelector(`#build-elements [data-el="${el}"]`);
    ptBtn.textContent = inPalette ? '⋯' : el;
    ptBtn.classList.toggle('on', !inPalette);
  }

  /* ---------- koordinat tabloları ---------- */
  const HELP = {
    cart: 'Her satırda öğe ve x, y, z (Å). Atom sayısı değişmezse bağlar korunur; değişirse uzaklıklardan yeniden kurulur.',
    zmat: 'Z-matris: öğe, bağ ortağı, uzaklık, açı ortağı, açı, dihedral ortağı, dihedral. Değişkenler kullanılabilir.',
    conn: 'Her satırda atom1 atom2 bağ derecesi (1, 2, 3; 4 = aromatik). Numaralar 1\'den başlar.',
  };
  function coordText(m, tab) {
    if (tab === 'cart') return m.atoms.map((a) => `${a.el.padEnd(3)}${a.x.toFixed(6).padStart(13)}${a.y.toFixed(6).padStart(13)}${a.z.toFixed(6).padStart(13)}`).join('\n');
    if (tab === 'zmat') return M3D.ZMat ? M3D.ZMat.write(m.atoms.map((a) => [a.el, a.x, a.y, a.z]), { variables: false, digits: 4 }) : '';
    return m.bonds.map((b) => `${String(b.a + 1).padStart(4)} ${String(b.b + 1).padStart(4)}  ${b.o}`).join('\n');
  }
  function showCoordTab(tab) {
    coordTab = tab;
    document.querySelectorAll('#coord-tabs [data-ct]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ct === tab)));
    $('#coord-help').textContent = T(HELP[tab]);
    $('#coord-text').value = coordText(currentModel(), tab);
    $('#coord-err').hidden = true;
  }
  function coordApply() {
    const err = $('#coord-err');
    err.hidden = true;
    const m = currentModel();
    const text = $('#coord-text').value;
    try {
      let out;
      if (coordTab === 'conn') {
        out = B().clone(m);
        out.bonds = [];
        const seen = new Set();
        text.split(/\r?\n/).forEach((l, k) => {
          const f = l.trim().split(/[\s,;]+/).filter(Boolean);
          if (!f.length) return;
          const [a, b, o = 1] = f.map(Number);
          if (![a, b, o].every(Number.isInteger) || a < 1 || b < 1 || a > m.atoms.length || b > m.atoms.length || a === b || o < 1 || o > 4) throw new Error(`${T('Satır')} ${k + 1}: ${T('geçersiz bağ')}`);
          const key = a < b ? `${a}-${b}` : `${b}-${a}`;
          if (seen.has(key)) return;
          seen.add(key);
          out.bonds.push({ a: a - 1, b: b - 1, o });
        });
      } else {
        let atoms;
        if (coordTab === 'zmat') {
          if (!M3D.ZMat) throw new Error('Z-matris okuyucusu yok');
          const z = M3D.ZMat.parse(text);
          atoms = z.atoms;
        } else {
          atoms = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l, k) => {
            const f = l.split(/[\s,;]+/);
            const xyz = f.slice(1, 4).map((v) => Number(v));
            if (f.length < 4 || !xyz.every(Number.isFinite) || !/^[A-Za-z]{1,3}$/.test(f[0])) throw new Error(`${T('Satır')} ${k + 1}: ${T('öğe ve üç koordinat bekleniyor')}`);
            return [normEl(f[0]), ...xyz];
          });
        }
        if (!atoms.length) throw new Error(T('Atom yok.'));
        if (atoms.length > MAX_ATOMS) throw new Error(T('Düzenleme en çok 2000 atomlu yapılar içindir.'));
        const same = atoms.length === m.atoms.length && atoms.every((a, i) => a[0] === m.atoms[i].el);
        if (same) {
          out = B().clone(m);
          atoms.forEach((a, i) => Object.assign(out.atoms[i], { x: +a[1], y: +a[2], z: +a[3] }));
        } else out = { ...B().fromAtoms(atoms), title: m.title };
      }
      if (!hist) hist = B().history(m);
      commit(out, { name: 'Koordinatları düzenle' });
      showCoordTab(coordTab);
    } catch (e) {
      err.textContent = e.message || String(e);
      err.hidden = false;
    }
  }

  /* ---------- simetri ---------- */
  let symInfo = null;
  function symAtoms() {
    const cur = ctx.getCurrent();
    if (!cur || !ctx.viewer.model || (cur.info && cur.info.isMacro)) return null;
    if (ctx.viewer.atoms.length > 500) return null;
    const m = currentModel();
    return m.atoms.length ? m : null;
  }
  function detectSym() {
    detectSymCard();
    for (const fn of listeners) fn();
  }
  function detectSymCard() {
    const S = M3D.Symmetry;
    const card = $('#sym-card');
    if (!S || !card) return;
    symInfo = null;
    const box = $('#sym-elements');
    box.hidden = true;
    ctx.viewer.setExtra('symmetry', null);
    const m = symAtoms();
    const g = $('#sym-group');
    const d = $('#sym-detail');
    $('#sym-apply').disabled = !m;
    if (!m) { g.textContent = '—'; d.textContent = ''; $('#sym-note').textContent = ctx.getCurrent() ? T('Nokta grubu 500 atoma kadar olan küçük moleküllerde bulunur.') : ''; return; }
    try {
      const tol = Number($('#sym-tol').value) || 0.1;
      const r = S.detect(m.atoms.map((a) => [a.el, a.x, a.y, a.z]), { tol });
      symInfo = { r, tol };
      g.innerHTML = prettyGroup(r.group);
      d.textContent = `· ${r.order != null ? `${r.order} ${T('işlem')}` : ''}${r.sigma ? ` · σ = ${r.sigma}` : ''}`;
      const dev = S.deviation(m.atoms.map((a) => [a.el, a.x, a.y, a.z]), r);
      $('#sym-note').textContent = Number.isFinite(dev) && dev > 1e-4 ? `${T('En büyük sapma')}: ${nf(dev, 4)} Å` : '';
      if (card.open) M3D.SymElements.panel(box, ctx.viewer, r);
    } catch (e) {
      g.textContent = '—';
      d.textContent = '';
      $('#sym-note').textContent = e.message || '';
    }
  }
  function prettyGroup(gr) {
    return esc(String(gr)).replace(/^([A-Z])(∞|\d+)?([a-z]+)?$/, (_, a, n, s) => `${a}${n ? `<sub>${n}${s || ''}</sub>` : s ? `<sub>${s}</sub>` : ''}`);
  }
  function symApply() {
    const S = M3D.Symmetry;
    const m = symAtoms();
    if (!S || !m) return;
    const tol = Number($('#sym-tol').value) || 0.1;
    try {
      const r = S.symmetrize(m.atoms.map((a) => [a.el, a.x, a.y, a.z]), { tol });
      const out = B().clone(m);
      r.atoms.forEach((a, i) => Object.assign(out.atoms[i], { x: a.x, y: a.y, z: a.z }));
      if (!hist) hist = B().history(m);
      commit(out, { keepSel: true, name: 'Simetrileştir' });
      $('#sym-note').textContent = `${T('Simetrileştirildi')}: ${prettyText(r.group)} · ${T('en büyük kayma')} ${nf(r.maxShift, 4)} Å`;
    } catch (e) {
      ctx.toast(e.message || T('Simetrileştirme başarısız.'), 'error');
    }
  }
  const prettyText = (g) => String(g);

  /* ---------- bağlama ---------- */
  function init(o) {
    ctx = o;
    const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
    on('#build-toggle', 'click', () => setEditing(!editing));
    on('#build-new', 'click', () => {
      const start = () => { hist = B().history(B().empty()); macro = false; if (!editing) setEditing(true); commit(methane(), { name: 'Yeni molekül' }); };
      if (ctx.fresh) ctx.fresh(start); else start();
    });
    on('#build-undo', 'click', () => undoOp(false));
    on('#build-redo', 'click', () => undoOp(true));
    on('#build-elements', 'click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'build-pt') { buildPT(); $('#pt-dialog').showModal(); return; }
      chooseElement(b.dataset.el);
    });
    on('#pt-grid', 'click', (e) => {
      const b = e.target.closest('button[data-el]');
      if (!b) return;
      chooseElement(b.dataset.el);
      $('#pt-dialog').close();
    });
    on('#build-add', 'click', addAtomOp);
    on('#build-setel', 'click', setElementOp);
    on('#build-del', 'click', deleteOp);
    on('#build-bond', 'click', (e) => { const b = e.target.closest('button[data-o]'); if (b) bondOp(Number(b.dataset.o)); });
    on('#build-frag-add', 'click', fragOp);
    on('#build-frag', 'change', syncFragDel);
    on('#build-frag-save', 'click', fragSaveOp);
    on('#build-frag-del', 'click', fragDelOp);
    on('#build-ic-set', 'click', icOp);
    on('#build-ic-val', 'keydown', (e) => { if (e.key === 'Enter') icOp(); });
    on('#build-addh', 'click', () => hydrogensOp(true));
    on('#build-remh', 'click', () => hydrogensOp(false));
    on('#build-clean', 'click', cleanOp);
    on('#build-mirror', 'click', () => commit(B().mirror(currentModel()), { keepSel: true, name: 'Ayna görüntüsü' }));
    on('#build-stereo', 'change', (e) => { stereoOn = e.target.checked; refreshStereo(macro ? null : currentModel()); });
    on('#sel-box', 'click', () => boxSelect());
    on('#sel-none', 'click', () => setSel([]));
    on('#build-select', 'click', (e) => { const b = e.target.closest('[data-grow]'); if (b) growSel(b.dataset.grow); });
    on('#sel-dist', 'keydown', (e) => { if (e.key === 'Enter') growSel('near'); });
    on('#sel-zoom', 'click', () => ctx.viewer.zoomToAtoms(sel));
    on('#sel-copy', 'click', async () => {
      try { await navigator.clipboard.writeText(B().rangeText(sel)); ctx.toast(T('Atom numaraları kopyalandı.')); } catch { ctx.toast(T('Kopyalanamadı.'), 'error'); }
    });
    on('#build-newman', 'click', () => newman());
    on('#build-solv-add', 'click', solvOp);
    on('#build-res-set', 'click', residueOp);
    on('#build-tables', 'click', () => { showCoordTab('cart'); $('#coord-dialog').showModal(); });
    on('#coord-tabs', 'click', (e) => { const b = e.target.closest('[data-ct]'); if (b) showCoordTab(b.dataset.ct); });
    on('#coord-apply', 'click', coordApply);
    on('#sym-detect', 'click', detectSym);
    on('#sym-tol', 'change', detectSym);
    on('#sym-apply', 'click', symApply);
    on('#sym-card', 'toggle', () => { if ($('#sym-card').open) detectSym(); });
    document.addEventListener('keydown', (e) => {
      if (!(editing || hist || (M3D.History && M3D.History.rows.length)) || !(e.ctrlKey || e.metaKey)) return;
      if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable], dialog')) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); if (M3D.History) M3D.History.undo(); else undoOp(false); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); if (M3D.History) M3D.History.redo(); else undoOp(true); }
    });
    if (M3D.I18N && M3D.I18N.lang === 'en') fillFragments();
  }

  M3D.BuilderUI = {
    init, picked, update, get editing() { return editing; },
    model: () => currentModel(),
    boxSelect, get boxing() { return !!box; }, grow: growSel, select: setSel, newman,
    setTool, get tool() { return tool; }, get element() { return element; },
    geometry, setGeometry, bondOrder: bondOp, startWith, commit, restore, moveTo, editMacro, pdbLine, setCharge, addFragment: fragAdd, deleteSel: deleteOp, setElement(el) { if (el) chooseElement(el); setElementOp(); }, addAtom(el) { if (el) chooseElement(el); addAtomOp(); },
    undo: () => undoOp(false), redo: () => undoOp(true), hydrogens: hydrogensOp, clean: cleanOp,
    history: () => ({ undo: !!(hist && hist.canUndo), redo: !!(hist && hist.canRedo) }),
    /** Molekül sekmeleri: geri alma geçmişi sekmeyle birlikte saklanır ve geri konur. */
    getState: () => ({ hist, macro }),
    /** Belge geçmişinde ilk hale dönülünce yapı geçmişi de başa alınır (ileri alınabilsin). */
    rewind(h) { if (!h) return; while (h.canUndo) h.undo(); hist = h; macro = typeof h.current === 'string'; sel = []; updateUI(); },
    setState(s) { hist = (s && s.hist) || null; if (s && s.hist) macro = !!s.macro; sel = []; updateUI(); },
    symmetry: () => (symInfo ? { html: prettyGroup(symInfo.r.group), text: String(symInfo.r.group) } : null),
    fragments: allFragments, fragment: findFrag, fragName, PT, saveFragment: fragSaveOp,
    removeFragment(id) { saveUserFragments(userFragments().filter((f) => f.id !== id)); fillFragments(); },
    onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    currentModel: () => currentModel(), _sel: () => sel.slice(),
  };
})(typeof window !== 'undefined' ? window : globalThis);
