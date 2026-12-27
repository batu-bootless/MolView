/*
 * Yapı ağacı: sahnedeki yapının bileşenleri (halkalar, fonksiyonel gruplar, elementler; proteinde zincirler,
 * ligandlar, iyonlar, su) ve eklenen yapılar. Her satırda göz: gizle/göster. Satıra tıklamak o parçayı vurgular.
 *
 *   M3D.SceneTree.init({ viewer, update, title, overlay: { show(id, açık), remove(id), promote(id) } })
 *   M3D.SceneTree.update(current)   yapı değişti (null: boş sahne)
 *   M3D.SceneTree.refresh()         görünürlük ya da eklenen yapılar değişti
 *   M3D.SceneTree.groups(atoms)     fonksiyonel gruplar (saf; birim testli)
 *   M3D.SceneTree.model(atoms, info)  ağaç verisi (saf; birim testli)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const doc = root.document;
  const en = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (s) => (en() ? M3D.I18N.t(s) : s);
  const KEY = 'molview.agac';
  const MAX = 1200; // bir düğümün altında en çok gösterilen satır

  const elem = (a) => { const s = String(a.elem || '').replace(/[^A-Za-z]/g, ''); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); };
  const range = (n) => Array.from({ length: n }, (_, i) => i);

  /* ---------- fonksiyonel gruplar ---------- */
  /** atoms: [{ elem, index, bonds: [dizin], bondOrder: [n] }] → [{ name, atoms: [dizin] }] */
  function groups(atoms) {
    const E = atoms.map(elem);
    const nb = atoms.map((a) => (a.bonds || []).map((j, k) => ({ j, o: Number((a.bondOrder || [])[k]) || 1 })));
    const of = (i, el, o) => nb[i].filter((b) => E[b.j] === el && (o == null || b.o === o)).map((b) => b.j);
    const hs = (i) => of(i, 'H');
    const heavy = (i) => nb[i].filter((b) => E[b.j] !== 'H').length;
    const used = new Set();
    const out = [];
    const add = (name, idx) => { idx.forEach((i) => used.add(i)); out.push({ name, atoms: [...new Set(idx)] }); };
    for (let i = 0; i < atoms.length; i++) {
      if (E[i] === 'N' && of(i, 'O').length >= 2 && of(i, 'O').every((o) => heavy(o) === 1) && of(i, 'C').length) add('Nitro', [i, ...of(i, 'O')]);
      else if (E[i] === 'S' && of(i, 'O', 2).length === 2) add(of(i, 'N').length ? 'Sülfonamit' : 'Sülfonil', [i, ...of(i, 'O'), ...of(i, 'N')]);
      else if (E[i] === 'P' && of(i, 'O').length >= 3) add('Fosfat', [i, ...of(i, 'O')]);
      else if (E[i] === 'C' && of(i, 'N', 3).length) add('Nitril', [i, ...of(i, 'N', 3)]);
    }
    for (let i = 0; i < atoms.length; i++) {
      if (E[i] !== 'C' || used.has(i)) continue;
      const [o] = of(i, 'O', 2);
      if (o == null || used.has(o)) continue;
      const single = nb[i].filter((b) => b.j !== o);
      const O1 = single.filter((b) => E[b.j] === 'O').map((b) => b.j);
      const N1 = single.filter((b) => E[b.j] === 'N').map((b) => b.j);
      const X = single.filter((b) => ['F', 'Cl', 'Br', 'I'].includes(E[b.j])).map((b) => b.j);
      if (O1.length && N1.length) add('Karbamat', [i, o, ...O1, ...N1]);
      else if (O1.length > 1) add('Karbonat', [i, o, ...O1]);
      else if (O1.length) add(heavy(O1[0]) > 1 ? 'Ester' : hs(O1[0]).length ? 'Karboksilik asit' : 'Karboksilat', [i, o, O1[0], ...hs(O1[0])]);
      else if (N1.length > 1) add('Üre', [i, o, ...N1]);
      else if (N1.length) add('Amit', [i, o, N1[0]]);
      else if (X.length) add('Asit halojenür', [i, o, X[0]]);
      else if (hs(i).length) add('Aldehit', [i, o, ...hs(i)]);
      else if (of(i, 'C').length === 2) add('Keton', [i, o]);
    }
    const arom = (i) => nb[i].some((b) => b.o === 2 || b.o === 1.5 || b.o === 4);
    // Halkadaki azotun iki komşusu da çift bağlıysa (imidazol, indol) amin değil, aromatik azottur
    const ringN = (i, c) => {
      if (c.length < 2 || c.filter(arom).length < 2) return false;
      let layer = [c[0]];
      const seen = new Set([i, c[0]]);
      for (let d = 0; d < 7 && layer.length; d++) layer = layer.flatMap((u) => nb[u].map((b) => b.j).filter((j) => !seen.has(j) && seen.add(j)));
      return c.slice(1).some((j) => seen.has(j));
    };
    for (let i = 0; i < atoms.length; i++) {
      if (used.has(i)) continue;
      const c = of(i, 'C');
      if (E[i] === 'O' && c.length === 1 && hs(i).length) add(arom(c[0]) ? 'Fenol / enol' : 'Hidroksil', [i, ...hs(i)]);
      else if (E[i] === 'O' && c.length === 2) add('Eter', [i]);
      else if (E[i] === 'S' && c.length === 1 && hs(i).length) add('Tiyol', [i, ...hs(i)]);
      else if (E[i] === 'S' && c.length === 2) add('Tiyoeter', [i]);
      else if (E[i] === 'N' && c.length && !arom(i) && !ringN(i, c)) add('Amin', [i, ...hs(i)]);
      else if (['F', 'Cl', 'Br', 'I'].includes(E[i]) && c.length === 1) add('Halojen', [i]);
    }
    return out;
  }

  /* ---------- ağaç verisi ---------- */
  // Düğüm: { id, label, noun?, count, atoms, color?, kids?: () => düğümler, kind }
  function model(atoms, info) {
    const res = [];
    const cap = (id, label, kids, o = {}) => { if (kids.length) res.push({ id, label, count: kids.length, atoms: kids.flatMap((k) => k.atoms), kids: () => kids, ...o }); };
    const atomNode = (i) => ({ id: `a${i}`, label: `${elem(atoms[i])}${i + 1}`, raw: true, count: null, atoms: [i], color: elem(atoms[i]) });
    if (info && info.isMacro) {
      const chains = new Map();
      const lig = new Map();
      const water = [];
      const W = (M3D.CHEM && M3D.CHEM.WATER) || new Set(['HOH', 'WAT', 'H2O', 'DOD', 'TIP3', 'TIP']);
      atoms.forEach((a, i) => {
        const rn = String(a.resn || '').trim().toUpperCase();
        if (W.has(rn)) { water.push(i); return; }
        if (a.hetflag) {
          const k = `${rn}|${a.chain}|${a.resi}`;
          if (!lig.has(k)) lig.set(k, { rn, chain: a.chain, resi: a.resi, atoms: [] });
          lig.get(k).atoms.push(i);
          return;
        }
        if (!chains.has(a.chain)) chains.set(a.chain, new Map());
        const R = chains.get(a.chain);
        const k = `${rn}${a.resi}${a.icode && String(a.icode).trim() ? a.icode : ''}`;
        if (!R.has(k)) R.set(k, []);
        R.get(k).push(i);
      });
      const cs = [...chains].map(([c, R], n) => ({ id: `c${c}`, chain: n, label: c || '–', noun: 'zincir', count: R.size, unit: 'kalıntı', atoms: [...R.values()].flat(), kids: () => [...R].map(([name, idx]) => ({ id: `c${c}r${name}`, label: name, raw: true, count: null, atoms: idx })) }));
      cap('chains', 'Zincirler', cs, { open: true });
      const L = [...lig.values()];
      const node = (l) => ({ id: `l${l.rn}${l.chain}${l.resi}`, label: `${l.rn} ${l.resi}${l.chain ? `:${l.chain}` : ''}`, raw: true, count: null, atoms: l.atoms });
      cap('lig', 'Ligandlar', L.filter((l) => l.atoms.length > 1).map(node), { open: true, flag: 'ligands' });
      cap('ion', 'İyonlar', L.filter((l) => l.atoms.length === 1).map(node), { flag: 'ligands' });
      if (water.length) res.push({ id: 'water', label: 'Su', count: water.length, atoms: water, flag: 'showWater' });
      return res;
    }
    const pos = new Map(atoms.map((a, i) => [a.index != null ? a.index : i, i]));
    const nb = atoms.map((a) => (a.bonds || []).map((j) => pos.get(j)).filter((j) => j != null));
    // Bağlı olmayan parçalar (tuz, kompleks, kristal)
    const seen = new Int32Array(atoms.length).fill(-1);
    const parts = [];
    for (let i = 0; i < atoms.length; i++) {
      if (seen[i] >= 0) continue;
      const q = [i];
      seen[i] = parts.length;
      for (let k = 0; k < q.length; k++) for (const j of nb[q[k]]) if (seen[j] < 0) { seen[j] = parts.length; q.push(j); }
      parts.push(q);
    }
    const formula = (idx) => { const n = {}; for (const i of idx) n[elem(atoms[i])] = (n[elem(atoms[i])] || 0) + 1; const o = Object.keys(n).sort((x, y) => (x === 'C' ? -2 : x === 'H' ? -1 : 0) - (y === 'C' ? -2 : y === 'H' ? -1 : 0) || x.localeCompare(y)); return o.map((e) => e + (n[e] > 1 ? n[e] : '')).join(''); };
    if (parts.length > 1 && parts.length <= 200) cap('parts', 'Bileşenler', parts.map((idx, i) => ({ id: `p${i}`, label: formula(idx), raw: true, count: idx.length, unit: 'atom', atoms: idx })), { open: parts.length < 7 });
    if (atoms.length <= 400) {
      const rings = M3D.Shape && M3D.Shape.rings ? M3D.Shape.rings(nb) : [];
      cap('rings', 'Halkalar', rings.map((r, i) => ({ id: `r${i}`, label: 'üyeli halka', lead: `${r.length}`, count: null, atoms: r })), { open: true });
      cap('groups', 'Fonksiyonel gruplar', groups(atoms.map((a, i) => ({ elem: a.elem, bonds: nb[i], bondOrder: a.bondOrder }))).map((g, i) => ({ id: `g${i}`, label: g.name, count: null, atoms: g.atoms })), { open: true });
    }
    const by = new Map();
    atoms.forEach((a, i) => { const e = elem(a); if (!by.has(e)) by.set(e, []); by.get(e).push(i); });
    const order = [...by.keys()].sort((x, y) => (x === 'C' ? -1 : y === 'C' ? 1 : x === 'H' ? -1 : y === 'H' ? 1 : x.localeCompare(y)));
    cap('elements', 'Elementler', order.map((e) => ({ id: `e${e}`, label: e, raw: true, color: e, count: by.get(e).length, atoms: by.get(e), flag: e === 'H' ? 'showH' : null, kids: () => by.get(e).map(atomNode) })), { open: true });
    return res;
  }

  /* ---------- çizim ---------- */
  let env = null;
  let box = null;
  let list = null;
  let cur = null;
  let nodes = [];
  let open = new Map();
  let sel = null;
  let shown = true;
  let rows = new Map(); // satır kimliği → düğüm

  const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4l16 16"/><path d="M9.500 5.900A9.800 9.800 0 0 1 12 5.500c6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-3 3.700M6.300 7.700A16.500 16.500 0 0 0 2.500 12S6 18.500 12 18.500c1.400 0 2.700-.4 3.800-.9"/></svg>';

  function h(tag, attrs = {}, ...kids) {
    const n = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.filter((x) => x != null));
    return n;
  }

  /** 'on' | 'off' | 'part' */
  function eyeOf(n) {
    const V = env.viewer;
    if (n.overlay != null) { const o = V.overlays.find((x) => x.id === n.overlay); return o && o.visible ? 'on' : 'off'; }
    if (n.flag && !V.state[n.flag]) return 'off';
    const H = V.hiddenAtoms;
    if (!H.size) return 'on';
    let k = 0;
    for (const i of n.atoms) if (H.has(i)) k++;
    return k === 0 ? 'on' : k === n.atoms.length ? 'off' : 'part';
  }
  function toggleEye(n) {
    const V = env.viewer;
    const show = eyeOf(n) !== 'on';
    if (n.overlay != null) { env.overlay.show(n.overlay, show); return; }
    if (show) {
      V.setAtomsHidden(n.atoms, false);
      if (n.flag && !V.state[n.flag]) env.update({ [n.flag]: true });
    } else if (n.id === 'water' || n.id === 'eH') env.update({ [n.flag]: false });
    else V.setAtomsHidden(n.atoms, true);
    refresh();
  }
  function choose(n) {
    const V = env.viewer;
    if (n.overlay != null) return;
    if (sel === n.id) { sel = null; V.setHighlight(null); } else {
      sel = n.id;
      const at = n.atoms.map((i) => V.atoms[i]).filter(Boolean);
      if (n.id === 'root') { sel = null; V.setHighlight(null); V.reset(); } else V.focusAtoms(at, { zoom: !!(cur && cur.info.isMacro) });
    }
    for (const r of list.querySelectorAll('.st-row')) r.setAttribute('aria-selected', String(r.dataset.id === sel));
  }

  const nf = (v) => v.toLocaleString(en() ? 'en-US' : 'tr-TR');
  function row(n, level) {
    const kids = !!n.kids;
    const on = open.has(n.id) ? open.get(n.id) : !!n.open;
    const eye = eyeOf(n);
    rows.set(n.id, n);
    const name = n.noun ? (en() ? `${T('Zincir')} ${n.label}` : `${n.label} zinciri`) : n.raw ? n.label : `${n.lead ? `${n.lead}${en() ? '-' : ' '}` : ''}${T(n.label)}`;
    const el = h('div', { class: `st-row${eye === 'off' ? ' off' : ''}`, role: 'treeitem', tabindex: '-1', 'data-id': n.id, 'aria-level': String(level), 'aria-expanded': kids ? String(on) : null, 'aria-selected': String(sel === n.id), style: `--lv:${level - 1}` },
      kids ? h('span', { class: 'st-tw', 'data-act': 'fold', 'aria-hidden': 'true', html: '<svg viewBox="0 0 10 10"><path d="m3 1.500 4 3.500-4 3.500" fill="none" stroke="currentColor" stroke-width="1.500"/></svg>' }) : h('span', { class: 'st-tw' }),
      h('button', { type: 'button', class: `st-eye ${eye}`, 'data-act': 'eye', tabindex: '-1', title: T(eye === 'on' ? 'Gizle' : 'Göster'), 'aria-label': `${T(eye === 'on' ? 'Gizle' : 'Göster')}: ${name}`, html: eye === 'off' ? EYE_OFF : EYE }),
      n.color || n.swatch ? h('i', { class: 'st-dot', style: `background:${n.swatch || (M3D.elementColorHex ? M3D.elementColorHex(n.color) : '#888')}` }) : null,
      h('span', { class: 'st-name', text: name, title: name }),
      n.overlay != null ? h('button', { type: 'button', class: 'st-x', 'data-act': 'remove', tabindex: '-1', title: T('Sahneden kaldır'), 'aria-label': T('Sahneden kaldır'), text: '×' }) : null,
      n.count != null ? h('span', { class: 'st-n', text: `${nf(n.count)}${n.unit ? ` ${T(n.unit)}` : ''}` }) : null);
    list.append(el);
    if (!kids || !on) return;
    const K = n.kids();
    K.slice(0, MAX).forEach((k) => row(k, level + 1));
    if (K.length > MAX) list.append(h('div', { class: 'st-more', style: `--lv:${level}`, text: `… ${nf(K.length - MAX)} ${T('satır daha')}` }));
  }

  function refresh() {
    if (!box || !shown) return;
    const top = list.scrollTop;
    const foc = doc.activeElement && list.contains(doc.activeElement) ? doc.activeElement.closest('.st-row') : null;
    const fid = foc && foc.dataset.id;
    list.textContent = '';
    rows = new Map();
    if (!cur) { list.append(h('p', { class: 'st-empty', text: T('Sahnede yapı yok.') })); return; }
    const V = env.viewer;
    const rootNode = { id: 'root', label: env.title() || T('Yapı'), raw: true, count: V.atoms.length, unit: 'atom', atoms: range(V.atoms.length), open: true, kids: () => nodes };
    row(rootNode, 1);
    for (const ov of V.overlays) row({ id: `o${ov.id}`, label: ov.label || T('Eklenen yapı'), raw: true, overlay: ov.id, swatch: ov.color, count: ov.atoms.length, unit: 'atom', atoms: [] }, 1);
    const back = (fid && list.querySelector(`[data-id="${root.CSS.escape(fid)}"]`)) || list.querySelector('.st-row');
    if (back) { back.tabIndex = 0; if (fid) back.focus({ preventScroll: true }); }
    list.scrollTop = top;
  }

  function update(current) {
    const same = cur && current && cur.entry === current.entry;
    cur = current || null;
    if (!same) { open = new Map(); }
    sel = null;
    nodes = cur ? model(env.viewer.atoms, cur.info) : [];
    // Zincir rengi, sahnedeki zincir paletiyle aynıdır
    const pal = (M3D.CHEM && M3D.CHEM.CHAIN_PALETTE) || [];
    if (cur && cur.info.isMacro && pal.length) for (const g of nodes) if (g.id === 'chains') for (const c of g.kids()) c.swatch = pal[c.chain % pal.length];
    refresh();
  }

  function apply() {
    if (!box) return;
    doc.body.classList.toggle('tree-off', !shown);
    box.hidden = !shown;
    if (shown) refresh();
  }
  function setOpen(v) {
    shown = !!v;
    try { root.localStorage.setItem(KEY, shown ? '1' : '0'); } catch { /* depolama kapalı */ }
    apply();
  }

  function init(o) {
    env = o;
    box = doc.getElementById('tree-box');
    if (!box) return;
    list = box.querySelector('#scene-tree');
    try { shown = root.localStorage.getItem(KEY) !== '0'; } catch { shown = true; }
    const flip = (n) => { open.set(n.id, !(open.has(n.id) ? open.get(n.id) : !!n.open)); refresh(); };
    list.addEventListener('click', (e) => {
      const r = e.target.closest('.st-row');
      const n = r && rows.get(r.dataset.id);
      if (!n) return;
      const act = e.target.closest('[data-act]');
      if (act && act.dataset.act === 'fold') flip(n);
      else if (act && act.dataset.act === 'eye') toggleEye(n);
      else if (act && act.dataset.act === 'remove') env.overlay.remove(n.overlay);
      else choose(n);
    });
    list.addEventListener('dblclick', (e) => { const r = e.target.closest('.st-row'); const n = r && rows.get(r.dataset.id); if (n && n.kids && !e.target.closest('[data-act]')) flip(n); });
    list.addEventListener('keydown', (e) => {
      const r = e.target.closest('.st-row');
      const n = r && rows.get(r.dataset.id);
      if (!n) return;
      const all = [...list.querySelectorAll('.st-row')];
      const i = all.indexOf(r);
      const go = (t) => { if (t) { r.tabIndex = -1; t.tabIndex = 0; t.focus(); } };
      const isOpen = r.getAttribute('aria-expanded') === 'true';
      if (e.key === 'ArrowDown') go(all[i + 1]);
      else if (e.key === 'ArrowUp') go(all[i - 1]);
      else if (e.key === 'ArrowRight') { if (n.kids && !isOpen) flip(n); else go(all[i + 1]); }
      else if (e.key === 'ArrowLeft') { if (n.kids && isOpen) flip(n); else go(all.slice(0, i).reverse().find((x) => Number(x.getAttribute('aria-level')) < Number(r.getAttribute('aria-level')))); }
      else if (e.key === 'Enter') choose(n);
      else if (e.key === ' ') toggleEye(n);
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    const x = box.querySelector('#tree-close');
    if (x) x.addEventListener('click', () => { setOpen(false); if (M3D.Workbench) M3D.Workbench.sync(); });
    const all = box.querySelector('#tree-show-all');
    if (all) all.addEventListener('click', () => { if (cur) { env.viewer.setAtomsHidden([...env.viewer.hiddenAtoms], false); refresh(); } });
    apply();
  }

  M3D.SceneTree = { init, update, refresh, groups, model, isOpen: () => shown, toggle: () => setOpen(!shown) };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.SceneTree;
})(typeof window !== 'undefined' ? window : globalThis);
