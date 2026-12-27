/*
 * Belge ağacı: sahnedeki yapının düğümleri (proteinde zincir → kalıntı → omurga ve yan zincir → atom ve bağ; küçük
 * molekülde halkalar, fonksiyonel gruplar, elementler, bağlar), ek yapılar ve belge ekleri (adlı gruplar, notlar,
 * ölçümler, konformasyonlar, yollar, kameralar, sunumlar). Onay kutusu görünürlük, satır seçimdir; yalnız görünen
 * satırlar çizilir.
 *
 *   M3D.SceneTree.init({ viewer, bu, update, title, overlay: { show, remove }, view, conf, dropView, touch, run })
 *   M3D.SceneTree.update(current)   yapı değişti (null: boş sahne)
 *   M3D.SceneTree.refresh()         görünürlük, ek yapı ya da belge ekleri değişti
 *   M3D.SceneTree.focus             atom dışı seçili düğüm { id, kind, ref } (Denetçi bunu gösterir)
 *   M3D.SceneTree.groups(atoms)     fonksiyonel gruplar (saf; birim testli)
 *   M3D.SceneTree.model(atoms, info)  ağaç verisi (saf; birim testli)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const doc = root.document;
  const en = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (s) => (en() ? M3D.I18N.t(s) : s);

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

  /* ---------- düğümler ---------- */
  const NAMES = () => (M3D.CHEM && M3D.CHEM.ELEMENT_NAMES) || {};
  const ICON = {
    doc: '<path d="M6 3.500h8l4 4v13H6z"/><path d="M9 11h6M9 14.500h6"/>',
    model: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="15" r="3"/><path d="m10.300 11 3.400 2.300"/>',
    cat: '<path d="M3.500 6.500h6l2 2.500h9v10h-17z"/>',
    chain: '<path d="M5 6c6 0 1 6 7 6s1 6 7 6"/><circle cx="5" cy="6" r="1.500"/><circle cx="19" cy="18" r="1.500"/>',
    residue: '<circle cx="12" cy="12" r="8"/><path d="M9.500 16V8h3a2.300 2.300 0 0 1 0 4.600h-3m3 0L15 16"/>',
    part: '<circle cx="12" cy="12" r="8"/><path d="M8.500 12h7M12 8.500v7"/>',
    atom: '<circle cx="12" cy="12" r="6.500"/>',
    bond: '<circle cx="6" cy="17" r="2.500"/><circle cx="18" cy="7" r="2.500"/><path d="m8 15.500 8-7"/>',
    ring: '<path d="M12 4.500 18.500 8.200v7.600L12 19.500 5.500 15.800V8.200z"/>',
    group: '<circle cx="7" cy="8" r="2.500"/><circle cx="17" cy="8" r="2.500"/><circle cx="12" cy="17" r="2.500"/><path d="M9.500 8h5M8.300 10.200l2.500 4.600M15.700 10.200l-2.500 4.600"/>',
    camera: '<path d="M3.500 7h11v10h-11zM14.500 10.500l6-3v9l-6-3z"/>',
    note: '<path d="M4 5h16v10H11l-4 4v-4H4z"/>',
    measure: '<path d="M4 16 16 4l4 4L8 20z"/><path d="m8.500 11.500 2 2M11.500 8.500l2 2"/>',
    conf: '<circle cx="9" cy="9" r="4.500"/><circle cx="15" cy="15" r="4.500" stroke-dasharray="2 2"/>',
    path: '<path d="M4 18c4 0 3-12 8-12s4 12 8 12"/>',
    show: '<rect x="3.500" y="5" width="17" height="11.500" rx="1.500"/><path d="M12 16.500V20M8 20.500h8"/>',
    set: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><circle cx="12" cy="12" r="3"/>',
    hit: '<circle cx="10.500" cy="10.500" r="6"/><path d="m15 15 5 5"/>',
  };
  const LOOK = [['all', 'Bütün düğümler'], ['chain', 'Zincirler'], ['residue', 'Kalıntılar'], ['ligand', 'Ligandlar'], ['ring', 'Halkalar'], ['group', 'Fonksiyonel gruplar'], ['atom', 'Atomlar'], ['bond', 'Bağlar'], ['set', 'Adlı gruplar'], ['note', 'Notlar'], ['measure', 'Ölçümler'], ['conf', 'Konformasyonlar'], ['camera', 'Kameralar'], ['show', 'Sunumlar']];

  let env = null;
  let box = null;
  let list = null;
  let cur = null;
  let nodes = [];
  let open = new Map();
  let flat = [];
  let focus = null; // atom dışı seçili düğüm (kamera, not, ek yapı …)
  let at = 0; // klavye odağındaki satır
  let look = 'all';
  let text = '';
  let hits = null;
  const subs = [];
  const RH = 21; // satır yüksekliği (px); css/dock.css ile aynı
  const X = () => (M3D.Extras ? M3D.Extras.get() : null);
  const nf = (v) => v.toLocaleString(en() ? 'en-US' : 'tr-TR');
  const fold = (s) => String(s).toLocaleLowerCase('tr').replace(/ı/g, 'i');

  const aname = (a, i) => (String(a.resn || '').trim() && a.atom ? a.atom : `${elem(a)}${i + 1}`);
  function atomNode(i) {
    const a = env.viewer.atoms[i];
    const el = elem(a);
    return { id: `a${i}`, kind: 'atom', label: `${aname(a, i)} (${T(NAMES()[el] || el)})`, raw: true, atoms: [i], color: el };
  }
  function bondNodes(idx) {
    const A = env.viewer.atoms;
    const I = M3D.Selection.index(A);
    const on = new Set(idx);
    const out = [];
    for (const i of idx) for (const j of I.nb[i]) if (j > i && on.has(j)) out.push({ id: `b${i}-${j}`, kind: 'bond', label: `${aname(A[i], i)} – ${aname(A[j], j)}`, raw: true, atoms: [i, j] });
    return out;
  }
  const inner = (idx) => () => [...idx.map(atomNode), ...bondNodes(idx)];
  /** Ağaç verisini (model) düğüm türleriyle süsler: kalıntı → omurga ve yan zincir → atom ve bağlar. */
  function dress(list0) {
    const I = M3D.Selection.index(env.viewer.atoms);
    const resNode = (n) => {
      const bb = n.atoms.filter((i) => I.bb(i));
      const sc = n.atoms.filter((i) => !I.bb(i));
      return {
        ...n, kind: 'residue', kids: () => (bb.length && sc.length ? [
          { id: `${n.id}/b`, kind: 'part', label: 'Omurga', atoms: bb, kids: inner(bb) },
          { id: `${n.id}/s`, kind: 'part', label: 'Yan zincir', atoms: sc, kids: inner(sc) }] : inner(n.atoms)()),
      };
    };
    return list0.map((c) => {
      const kind = { chains: 'chain', lig: 'ligand', ion: 'ligand', rings: 'ring', groups: 'group', parts: 'part', elements: 'element' }[c.id];
      const kids = c.kids ? () => c.kids().map((k) => {
        if (kind === 'chain') return { ...k, kind: 'chain', kids: () => k.kids().map(resNode) };
        if (kind === 'ligand') return { ...k, kind: 'ligand', kids: k.atoms.length > 1 ? inner(k.atoms) : null };
        if (kind === 'element') return { ...k, kind: 'element', label: T(NAMES()[k.color] || k.label), kids: () => k.atoms.map(atomNode) };
        return { ...k, kind, kids: inner(k.atoms) };
      }) : null;
      return { ...c, kind: 'cat', kids };
    });
  }

  const cap = (id, label, kids, o = {}) => (kids.length ? [{ id, kind: 'cat', label, count: kids.length, atoms: [], kids: () => kids, ...o }] : []);
  /** Belge ekleri: kameralar, adlı gruplar, notlar, ölçümler, konformasyonlar, yollar, sunumlar. */
  function extraNodes() {
    const x = X();
    const V = env.viewer;
    const cams = (V.views || []).map((v) => ({ id: `v${v.id}`, kind: 'camera', ref: v, label: v.name, raw: true, atoms: [] }));
    const ms = ((V.measure && V.measure.items) || []).map((m) => ({ id: `m${m.id}`, kind: 'measure', ref: m, label: `${T({ distance: 'Mesafe', angle: 'Açı', dihedral: 'Dihedral' }[m.type] || 'Ölçüm')}: ${m.text}`, raw: true, atoms: m.idx || [] }));
    if (!x) return cap('cams', 'Kameralar', cams);
    return [
      ...cap('sets', 'Adlı gruplar', x.groups.map((g) => ({ id: `s${g.id}`, kind: 'set', ref: g, list: 'groups', label: g.name, raw: true, count: g.atoms.length, unit: 'atom', atoms: g.atoms, kids: inner(g.atoms) })), { open: true }),
      ...cap('notes', 'Notlar', x.notes.map((m) => ({ id: `n${m.id}`, kind: 'note', ref: m, list: 'notes', label: m.text, raw: true, atoms: m.atoms, swatch: m.color })), { open: true }),
      ...cap('meas', 'Ölçümler', ms, { open: true }),
      ...cap('confs', 'Konformasyonlar', x.confs.map((c) => ({ id: `k${c.id}`, kind: 'conf', ref: c, list: 'confs', label: c.name, raw: true, atoms: [] })), { open: true }),
      ...cap('paths', 'Yollar', x.paths.map((p) => ({ id: `y${p.id}`, kind: 'path', ref: p, list: 'paths', label: p.name, raw: true, count: p.frames.length, unit: 'kare', atoms: [] })), { open: true }),
      ...cap('cams', 'Kameralar', cams, { open: true }),
      ...cap('shows', 'Sunumlar', x.shows.map((s) => ({ id: `p${s.id}`, kind: 'show', ref: s, list: 'shows', label: s.name, raw: true, atoms: [], bold: s.id === x.active })), { open: true }),
    ];
  }
  function top() {
    const V = env.viewer;
    if (!cur) return [];
    return [{
      id: 'doc', kind: 'doc', label: env.title() || T('Belge'), raw: true, atoms: [], open: true, kids: () => [
        { id: 'root', kind: 'model', label: env.title() || T('Yapı'), raw: true, count: V.atoms.length, unit: 'atom', atoms: range(V.atoms.length), open: true, kids: () => nodes },
        ...V.overlays.map((ov) => ({ id: `o${ov.id}`, kind: 'model', ref: ov, label: ov.label || T('Eklenen yapı'), raw: true, overlay: ov.id, swatch: ov.color, count: ov.atoms.length, unit: 'atom', atoms: [] })),
        ...extraNodes(),
      ],
    }];
  }
  /** Bir türdeki bütün düğümler (Bak listesi) ya da ada göre arama. */
  function gather(test, max = 5000) {
    const out = [];
    const walk = (l, deep) => { for (const n of l) { if (out.length >= max) return; if (test(n)) out.push(n); if (n.kids && deep(n)) walk(n.kids(), deep); } };
    const many = env.viewer.atoms.length > 6000;
    walk(top(), (n) => !(many && look !== 'atom' && look !== 'bond' && ['residue', 'part'].includes(n.kind)));
    const seen = new Set();
    return out.filter((n) => (seen.has(n.id) ? false : seen.add(n.id)));
  }
  function name(n) { return n.noun ? (en() ? `${T('Zincir')} ${n.label}` : `${n.label} zinciri`) : n.raw || n.kind === 'element' ? n.label : `${n.lead ? `${n.lead}${en() ? '-' : ' '}` : ''}${T(n.label)}`; }

  /** Sorguya bütünüyle uyan kalıntılar (en çok 500). */
  function hitResidues(l) {
    const I = M3D.Selection.index(env.viewer.atoms);
    const on = new Set(l);
    const keys = [...new Set(l.map((i) => I.resOf[i]))].filter(Boolean).slice(0, 500);
    return keys.map((k) => I.residues.get(k)).filter((r) => r.atoms.every((i) => on.has(i))).map((r) => ({ id: `q${r.chain}${r.resn}${r.resi}`, kind: 'residue', label: `${r.resn} ${r.resi}${r.chain ? `:${r.chain}` : ''}`, raw: true, atoms: r.atoms }));
  }

  function build() {
    flat = [];
    hits = null;
    if (!cur) return;
    if (text || look !== 'all') {
      const q = fold(text);
      let l = gather((n) => (look === 'all' ? n.kind !== 'cat' && n.kind !== 'doc' : n.kind === look) && (!q || fold(name(n)).includes(q)));
      if (text) {
        hits = M3D.Selection.query(env.viewer.atoms, text, { sel: M3D.Selection.get() });
        if (look !== 'all') { /* yalnız ada göre */ } else if (hits && hits.length) l = [{ id: 'hit', kind: 'hit', label: `${T('Sorguya uyan atomlar')}: “${text}”`, raw: true, count: hits.length, unit: 'atom', atoms: hits }, ...hitResidues(hits), ...l.filter((n) => n.kind !== 'atom' || q.length > 1)];
      }
      flat = l.map((n) => ({ n, lv: 1 }));
      return;
    }
    const walk = (l, lv) => { for (const n of l) { flat.push({ n, lv }); if (n.kids && isOpen(n)) walk(n.kids(), lv + 1); } };
    walk(top(), 1);
  }
  const isOpen = (n) => (open.has(n.id) ? open.get(n.id) : !!n.open);

  /** 'on' | 'off' | 'part' | null (görünürlüğü olmayan düğüm) */
  function eyeOf(n) {
    const V = env.viewer;
    if (n.overlay != null) { const o = V.overlays.find((x) => x.id === n.overlay); return o && o.visible ? 'on' : 'off'; }
    if (n.kind === 'note') return n.ref.hidden ? 'off' : 'on';
    if (!n.atoms.length || n.kind === 'measure' || n.kind === 'hit') return null;
    if (n.flag && !V.state[n.flag]) return 'off';
    const H = V.hiddenAtoms;
    if (!H.size) return 'on';
    let k = 0;
    for (const i of n.atoms) if (H.has(i)) k++;
    return k === 0 ? 'on' : k === n.atoms.length ? 'off' : 'part';
  }
  function log(verb, n, kind = 'hide') { if (M3D.History) M3D.History.push(`${T(verb)}: ${name(n)}`, kind); }
  function toggleEye(n) {
    const V = env.viewer;
    const eye = eyeOf(n);
    if (!eye) return;
    const show = eye !== 'on';
    if (n.overlay != null) { env.overlay.show(n.overlay, show); return; }
    if (n.kind === 'note') { M3D.Extras.change((x) => { x.notes = x.notes.map((m) => (m.id === n.ref.id ? { ...m, hidden: !show } : m)); }, `${T(show ? 'Göster' : 'Gizle')}: ${name(n)}`, 'hide'); refresh(); return; }
    if (n.flag && show && !V.state[n.flag]) { V.setAtomsHidden(n.atoms, false); env.update({ [n.flag]: true }); } else if (!show && (n.id === 'water' || n.id === 'eH')) env.update({ [n.flag]: false }); // update geçmişe kendisi yazar
    else { V.setAtomsHidden(n.atoms, !show); log(show ? 'Göster' : 'Gizle', n); }
    refresh();
  }
  function only(n) {
    const V = env.viewer;
    const on = new Set(n.atoms);
    V.setAtomsHidden([...V.hiddenAtoms], false);
    V.setAtomsHidden(range(V.atoms.length).filter((i) => !on.has(i)), true);
    log('Yalnız bunu göster', n);
    refresh();
  }

  /* ---------- seçim ---------- */
  let anchor = -1;
  const ATOMS = (n) => n.atoms.length && n.kind !== 'note' && n.kind !== 'measure';
  function choose(k, ev = {}) {
    const f = flat[k];
    if (!f) return;
    at = k;
    const { n } = f;
    const S = M3D.Selection;
    if (ev.shiftKey && anchor >= 0) {
      const [a, b] = [Math.min(anchor, k), Math.max(anchor, k)];
      S.set(flat.slice(a, b + 1).filter((x) => ATOMS(x.n) && x.n.kind !== 'cat' && x.n.kind !== 'model').flatMap((x) => x.n.atoms));
      setFocus(null);
      return;
    }
    anchor = k;
    if (ATOMS(n)) {
      setFocus(n.kind === 'set' ? n : null, true);
      const now = S.get();
      const same = !ev.ctrlKey && !ev.altKey && now.length === n.atoms.length && n.atoms.every((i) => now.includes(i));
      if (same) S.set([]); else S.set(n.atoms, ev.altKey ? 'sub' : ev.ctrlKey || ev.metaKey ? (selected(n) ? 'sub' : 'add') : 'set');
      return;
    }
    if (n.kind === 'cat') return;
    if (S.get().length) S.set(n.kind === 'note' || n.kind === 'measure' ? n.atoms : []);
    setFocus(n);
  }
  function setFocus(n, quiet) { focus = n && n.kind !== 'doc' ? { id: n.id, kind: n.kind, ref: n.ref, overlay: n.overlay } : null; if (M3D.MoveTool) M3D.MoveTool.target(focus && focus.overlay != null ? focus.overlay : null); if (!quiet) paint(); for (const f of subs) f(focus); }
  let picked = new Set();
  const selected = (n) => (ATOMS(n) && n.kind !== 'cat' ? n.atoms.length <= picked.size && picked.size > 0 && n.atoms.every((i) => picked.has(i)) : !!focus && focus.id === n.id);
  /** Çift tıklama: kamera ve konformasyon uygulanır, sunum açılır, atomlara yaklaşılır. */
  function activate(n) {
    const V = env.viewer;
    if (n.kind === 'camera') env.view(n.ref);
    else if (n.kind === 'conf') env.conf(n.ref);
    else if (n.kind === 'show' && M3D.AnimUI) M3D.AnimUI.pick(n.ref.id);
    else if (n.atoms.length) V.focusAtoms(n.atoms.map((i) => V.atoms[i]).filter(Boolean), { zoom: true });
    else if (n.overlay != null) V.focusAtoms(V.overlays.find((o) => o.id === n.overlay).atoms, { zoom: true });
  }

  /* ---------- ekleri düzenleme ---------- */
  function drop(n) {
    if (n.overlay != null) { env.overlay.remove(n.overlay); return; }
    if (n.kind === 'camera') { env.dropView(n.ref); refresh(); return; }
    if (n.kind === 'measure') { env.viewer.removeMeasurement(n.ref.id); log('Sil', n, 'add'); refresh(); return; }
    if (n.list) {
      M3D.Extras.change((x) => { x[n.list] = x[n.list].filter((y) => y.id !== n.ref.id); if (n.list === 'shows' && x.active === n.ref.id) x.active = x.shows.length ? x.shows[0].id : null; }, `${T('Sil')}: ${name(n)}`, 'doc');
      if (focus && focus.id === n.id) setFocus(null); else refresh();
      return;
    }
    if (ATOMS(n) && n.kind !== 'root') { M3D.Selection.set(n.atoms); M3D.BuilderUI.deleteSel(); }
  }
  function rename(k) {
    const f = flat[k];
    const { n } = f;
    if (!n.list && n.kind !== 'camera') return;
    const r = list.querySelector(`[data-k="${k}"] .st-name`);
    if (!r) return;
    const inp = M3D.h('input', { type: 'text', class: 'st-edit', maxlength: '80', 'aria-label': T('Yeni ad'), prop: { value: n.label } });
    r.replaceChildren(inp);
    inp.focus();
    inp.select();
    let done = false;
    const end = (ok) => {
      if (done) return;
      done = true;
      const v = inp.value.trim();
      if (ok && v && v !== n.label) {
        if (n.kind === 'camera') { n.ref.name = v; env.touch(); } else M3D.Extras.change((x) => { x[n.list] = x[n.list].map((y) => (y.id === n.ref.id ? { ...y, [n.list === 'notes' ? 'text' : 'name']: v } : y)); }, `${T('Yeniden adlandır')}: ${v}`, 'doc');
      }
      refresh();
      list.focus();
    };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); });
    inp.addEventListener('blur', () => end(true));
  }
  const TINTS = [['#d0342c', 'Kırmızı'], ['#e08a1e', 'Turuncu'], ['#e3c21a', 'Sarı'], ['#2b9348', 'Yeşil'], ['#17a2a2', 'Turkuaz'], ['#2563eb', 'Mavi'], ['#7c3aed', 'Mor'], ['#d63384', 'Pembe'], ['#8a94a3', 'Gri'], ['#f5f7fa', 'Beyaz']];
  /** Atomlara elle renk verir; null rengi kaldırır. */
  function tint(atoms, color, label) {
    const on = new Set(atoms);
    M3D.Extras.change((x) => {
      x.tint = x.tint.map((t) => ({ ...t, atoms: t.atoms.filter((i) => !on.has(i)) })).filter((t) => t.atoms.length);
      if (color) { const t = x.tint.find((y) => y.color === color); if (t) t.atoms = [...t.atoms, ...atoms]; else x.tint.push({ color, atoms: atoms.slice() }); }
    }, label || T(color ? 'Renk ver' : 'Rengi kaldır'), 'view');
  }
  function menu(k, e) {
    const f = flat[k];
    if (!f) return;
    const { n } = f;
    const eye = eyeOf(n);
    const it = [{ head: name(n) }];
    if (n.atoms.length || n.overlay != null) it.push({ label: 'Yakınlaş', run: () => activate(n) });
    if (n.kind === 'camera') it.push({ label: 'Bu görünüme geç', run: () => activate(n) });
    if (n.kind === 'conf') it.push({ label: 'Bu konuma geç', run: () => activate(n) });
    if (n.kind === 'show') it.push({ label: 'Animatörde aç', run: () => activate(n) });
    if (eye) it.push({ label: eye === 'on' ? 'Gizle' : 'Göster', key: 'Boşluk', run: () => toggleEye(n) });
    if (ATOMS(n) && n.kind !== 'cat' && n.id !== 'root') {
      it.push({ label: 'Yalnız bunu göster', run: () => only(n) }, { sep: true },
        { label: 'Seçime ekle', key: 'Ctrl', run: () => M3D.Selection.set(n.atoms, 'add') },
        { label: '5 Å çevresini seç', run: () => { M3D.Selection.set(n.atoms); M3D.Selection.run('near', 5); } },
        { label: 'Grupla', key: 'Ctrl+G', run: () => { M3D.Selection.set(n.atoms); env.run('sel-group'); } },
        { label: 'Dışa aktar', run: () => { M3D.Selection.set(n.atoms); env.run('sel-export'); } });
    }
    if (ATOMS(n) && n.kind !== 'cat') it.push({ label: 'Renk ver…', run: () => M3D.ctxMenu(e.clientX, e.clientY, [{ head: T('Renk ver') }, ...TINTS.map(([c, t]) => ({ label: t, run: () => tint(n.atoms, c, `${T('Renk ver')}: ${name(n)}`) })), { sep: true }, { label: 'Rengi kaldır', run: () => tint(n.atoms, null, `${T('Rengi kaldır')}: ${name(n)}`) }]) });
    if (M3D.AnimUI && ATOMS(n) && n.kind !== 'cat') it.push({ sep: true }, { label: 'Animasyon: belir', run: () => { M3D.Selection.set(n.atoms); M3D.AnimUI.effect('appear'); } }, { label: 'Animasyon: döndür', run: () => { M3D.Selection.set(n.atoms); M3D.AnimUI.effect('rotate'); } });
    if (n.list || n.kind === 'camera') it.push({ sep: true }, { label: 'Yeniden adlandır', key: 'F2', run: () => rename(k) });
    if (n.list || n.overlay != null || ['camera', 'measure', 'atom', 'ligand', 'residue', 'group'].includes(n.kind)) it.push({ label: n.overlay != null ? 'Sahneden kaldır' : 'Sil', key: 'Del', run: () => drop(n) });
    if (n.kids) it.push({ sep: true }, { label: isOpen(n) ? 'Kapat' : 'Aç', run: () => flip(n) });
    M3D.ctxMenu(e.clientX, e.clientY, it);
  }

  /* ---------- çizim: yalnız görünen satırlar ---------- */
  function rowEl(k) {
    const { n, lv } = flat[k];
    const h = M3D.h;
    const eye = eyeOf(n);
    const on = selected(n);
    const nm = name(n);
    const ic = n.color && n.kind === 'atom' ? `<circle cx="12" cy="12" r="7" fill="${M3D.elementColorHex ? M3D.elementColorHex(n.color) : '#888'}"/>` : ICON[n.kind] || ICON[{ ligand: 'model', element: 'atom' }[n.kind]] || ICON.cat;
    return h('div', { class: `st-row k-${n.kind}${eye === 'off' ? ' off' : ''}${n.bold ? ' b' : ''}`, role: 'treeitem', id: `st-${k}`, 'data-k': String(k), 'data-id': n.id, 'aria-level': String(lv), 'aria-expanded': n.kids ? String(isOpen(n) && !text && look === 'all') : null, 'aria-selected': String(on), style: `--lv:${lv - 1};top:${k * RH}px`, draggable: n.list ? 'true' : null },
      n.kids && !text && look === 'all' ? h('span', { class: `st-tw${isOpen(n) ? ' open' : ''}`, 'data-act': 'fold', 'aria-hidden': 'true' }) : h('span', { class: 'st-tw none' }),
      eye ? h('button', { type: 'button', class: `st-eye ${eye}`, role: 'checkbox', 'aria-checked': eye === 'part' ? 'mixed' : String(eye === 'on'), 'data-act': 'eye', tabindex: '-1', title: T(eye === 'on' ? 'Gizle' : 'Göster'), 'aria-label': `${T('Görünür')}: ${nm}` }) : null,
      h('i', { class: 'st-ic', 'aria-hidden': 'true', style: n.swatch ? `color:${n.swatch}` : n.kind === 'element' && M3D.elementColorHex ? `--el:${M3D.elementColorHex(n.color)}` : null, html: `<svg viewBox="0 0 24 24">${ic}</svg>` }),
      h('span', { class: 'st-name', text: nm, title: nm }),
      n.count != null && n.kind !== 'atom' ? h('span', { class: 'st-n', text: `${nf(n.count)}${n.unit ? ` ${T(n.unit)}` : ''}` }) : null);
  }
  function paint() {
    if (!list || stale()) return;
    picked = new Set(M3D.Selection.get());
    if (!cur) { list.replaceChildren(M3D.h('p', { class: 'dk-empty', text: T('Sahnede yapı yok.') })); foot(); return; }
    if (!flat.length) { list.replaceChildren(M3D.h('p', { class: 'dk-empty', text: T(text ? 'Eşleşen düğüm yok.' : 'Bu türde düğüm yok.') })); foot(); return; }
    const a = Math.max(0, Math.floor(list.scrollTop / RH) - 6);
    const b = Math.min(flat.length, Math.ceil((list.scrollTop + (list.clientHeight || 400)) / RH) + 6);
    const els = [];
    for (let k = a; k < b; k++) els.push(rowEl(k));
    list.replaceChildren(M3D.h('div', { class: 'st-space', style: `height:${flat.length * RH}px` }, ...els));
    list.setAttribute('aria-activedescendant', `st-${at}`);
    const act = list.querySelector(`#st-${at}`);
    if (act) act.classList.add('at');
    foot();
  }
  function foot() {
    const el = doc.getElementById('tree-sel');
    if (!el) return;
    const d = M3D.Selection.describe(env.viewer.atoms, M3D.Selection.get());
    const fx = focus && flat.find((x) => x.n.id === focus.id);
    el.textContent = d.n ? `${T('Geçerli seçim')}: ${nf(d.n)} ${T(d.unit)}${d.text ? ` (${d.text})` : ''}` : fx ? `${T('Geçerli seçim')}: ${name(fx.n)}` : T('Geçerli seçim: yok');
    el.classList.toggle('on', !!(d.n || fx));
  }
  /** Sahnede tıklanan atomun satırına kaydırır (kapalı dalları açar). */
  function reveal(i) {
    if (!cur || stale() || text || look !== 'all' || box.hidden) return;
    const walk = (l, trail) => {
      for (const n of l) {
        if (!n.atoms.includes(i) && n.kind !== 'doc') continue;
        if (['residue', 'ligand', 'atom'].includes(n.kind) || (n.kind === 'group' && !cur.info.isMacro)) return [...trail, n];
        if (n.kids) { const r = walk(n.kids(), [...trail, n]); if (r) return r; }
      }
      return null;
    };
    const p = walk(top(), []);
    if (!p) return;
    for (const n of p.slice(0, -1)) open.set(n.id, true);
    build();
    const k = flat.findIndex((f) => f.n.id === p[p.length - 1].id);
    if (k >= 0) { at = k; scrollTo(k); }
  }
  function scrollTo(k) {
    const y = k * RH;
    if (y < list.scrollTop) list.scrollTop = y; else if (y + RH > list.scrollTop + list.clientHeight) list.scrollTop = y + RH - list.clientHeight;
  }

  let mdl = null; // ağacın kurulduğu model: yapı değişirken eski düğümler çizilmez
  const stale = () => !!cur && env.viewer.model !== mdl;
  function refresh() {
    if (!box || box.hidden || !env || stale()) return;
    build();
    at = Math.max(0, Math.min(at, flat.length - 1));
    paint();
  }
  function update(current) {
    const same = cur && current && cur.entry === current.entry;
    cur = current || null;
    mdl = env.viewer.model;
    if (!same) { open = new Map(); at = 0; anchor = -1; text = ''; if (box) { box.querySelector('#tree-q').value = ''; } if (list) list.scrollTop = 0; }
    focus = null;
    nodes = cur ? dress(model(env.viewer.atoms, cur.info)) : [];
    if (cur && !cur.info.isMacro && env.viewer.atoms.length <= 3000 && nodes.length) { const b = bondNodes(range(env.viewer.atoms.length)); if (b.length) nodes.push({ id: 'bonds', kind: 'cat', label: 'Bağlar', count: b.length, atoms: range(env.viewer.atoms.length), kids: () => b }); }
    // Zincir rengi, sahnedeki zincir paletiyle aynıdır
    const pal = (M3D.CHEM && M3D.CHEM.CHAIN_PALETTE) || [];
    if (cur && cur.info.isMacro && pal.length) nodes = nodes.map((g) => (g.id === 'chains' ? { ...g, kids: () => g.kids().map((c) => ({ ...c, swatch: pal[c.chain % pal.length] })) } : g));
    looks();
    refresh();
    for (const f of subs) f(null);
  }
  function looks() {
    const s = doc.getElementById('tree-look');
    if (!s) return;
    const macro = !!(cur && cur.info.isMacro);
    const l = LOOK.filter(([k]) => (macro ? !['ring', 'group'].includes(k) : !['chain', 'residue', 'ligand'].includes(k)));
    if (!l.some((x) => x[0] === look)) look = 'all';
    s.replaceChildren(...l.map(([k, t]) => M3D.h('option', { value: k, text: t, prop: { selected: k === look } })));
  }
  function flip(n) { open.set(n.id, !isOpen(n)); refresh(); }

  function init(o) {
    env = { view() {}, conf() {}, dropView() {}, touch() {}, run() {}, ...o };
    box = doc.getElementById('tree-box');
    if (!box) return;
    list = box.querySelector('#scene-tree');
    list.tabIndex = 0;
    const kOf = (e) => { const r = e.target.closest('.st-row'); return r ? Number(r.dataset.k) : -1; };
    list.addEventListener('click', (e) => {
      const k = kOf(e);
      if (k < 0 || e.target.closest('.st-edit')) return;
      const act = e.target.closest('[data-act]');
      at = k;
      if (act && act.dataset.act === 'fold') flip(flat[k].n);
      else if (act && act.dataset.act === 'eye') toggleEye(flat[k].n);
      else choose(k, e);
    });
    list.addEventListener('dblclick', (e) => { const k = kOf(e); if (k < 0 || e.target.closest('[data-act], .st-edit')) return; const { n } = flat[k]; if (n.kind === 'cat' && n.kids) flip(n); else activate(n); });
    list.addEventListener('contextmenu', (e) => { const k = kOf(e); if (k < 0) return; e.preventDefault(); at = k; menu(k, e); });
    list.addEventListener('scroll', () => root.requestAnimationFrame(paint), { passive: true });
    list.addEventListener('keydown', (e) => {
      const f = flat[at];
      if (!f) return;
      const { n } = f;
      const go = (k) => { at = Math.max(0, Math.min(flat.length - 1, k)); scrollTo(at); paint(); };
      const page = Math.max(1, Math.floor(list.clientHeight / RH) - 1);
      if (e.key === 'ArrowDown') go(at + 1);
      else if (e.key === 'ArrowUp') go(at - 1);
      else if (e.key === 'PageDown') go(at + page);
      else if (e.key === 'PageUp') go(at - page);
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(flat.length - 1);
      else if (e.key === 'ArrowRight') { if (n.kids && !isOpen(n)) flip(n); else go(at + 1); }
      else if (e.key === 'ArrowLeft') { if (n.kids && isOpen(n)) flip(n); else { let k = at; while (k > 0 && flat[k].lv >= f.lv) k--; go(k); } }
      else if (e.key === 'Enter') choose(at, e);
      else if (e.key === ' ') toggleEye(n);
      else if (e.key === 'F2') rename(at);
      else if (e.key === 'Delete') drop(n);
      else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) { const r = list.querySelector(`#st-${at}`); const b = (r || list).getBoundingClientRect(); menu(at, { clientX: b.left + 60, clientY: b.bottom }); }
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    // Eklerin sırası sürükleyerek değişir
    let from = null;
    list.addEventListener('dragstart', (e) => { const k = kOf(e); from = k >= 0 && flat[k].n.list ? flat[k].n : null; if (!from) { e.preventDefault(); return; } e.dataTransfer.setData('text/x-dugum', from.id); e.dataTransfer.effectAllowed = 'move'; });
    list.addEventListener('dragover', (e) => { const k = kOf(e); if (from && k >= 0 && flat[k].n.list === from.list) e.preventDefault(); });
    list.addEventListener('drop', (e) => {
      const k = kOf(e);
      if (!from || k < 0 || flat[k].n.list !== from.list || flat[k].n.id === from.id) return;
      e.preventDefault();
      e.stopPropagation();
      const to = flat[k].n.ref.id;
      const { list: key, ref } = from;
      M3D.Extras.change((x) => { const l = x[key].slice(); const i = l.findIndex((y) => y.id === ref.id); const j = l.findIndex((y) => y.id === to); l.splice(j, 0, l.splice(i, 1)[0]); x[key] = l; }, T('Sırayı değiştir'), 'doc');
      from = null;
    });
    list.addEventListener('dragend', () => { from = null; });
    const q = box.querySelector('#tree-q');
    let timer = 0;
    q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { text = q.value.trim(); at = 0; list.scrollTop = 0; refresh(); }, 160); });
    q.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); text = q.value.trim(); refresh(); if (hits && hits.length) M3D.Selection.set(hits); else if (flat.length) choose(0); } else if (e.key === 'Escape' && q.value) { e.stopPropagation(); q.value = ''; text = ''; refresh(); } else if (e.key === 'ArrowDown') { e.preventDefault(); list.focus(); }
    });
    doc.getElementById('tree-look').addEventListener('change', (e) => { look = e.target.value; at = 0; list.scrollTop = 0; refresh(); });
    const all = box.querySelector('#tree-show-all');
    if (all) all.addEventListener('click', () => { if (cur && env.viewer.hiddenAtoms.size) { env.viewer.setAtomsHidden([...env.viewer.hiddenAtoms], false); if (M3D.History) M3D.History.push(T('Hepsini göster'), 'hide'); } refresh(); });
    if (o.bu) o.bu.onChange(() => { if (box.hidden) return; const l = M3D.Selection.get(); if (l.length && focus && focus.kind !== 'set' && focus.kind !== 'note' && focus.kind !== 'measure') setFocus(null, true); paint(); });
    if (M3D.Extras) M3D.Extras.onChange(refresh);
    if (M3D.Panels) M3D.Panels.onChange(() => refresh());
    looks();
    refresh();
  }

  M3D.SceneTree = {
    init, update, refresh, render: refresh, groups, model, reveal, tint, TINTS, eyeOf, toggleEye,
    get focus() { return focus; }, setFocus, onFocus: (f) => subs.push(f),
    nodeOf: (id) => { const f = gather((n) => n.id === id)[0]; return f || null; },
    isOpen: () => M3D.Panels.isOpen('doc'), toggle: () => M3D.Panels.toggle('doc'),
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.SceneTree;
})(typeof window !== 'undefined' ? window : globalThis);
