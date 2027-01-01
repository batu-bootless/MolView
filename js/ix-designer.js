/*
 * Etkileşim tasarımcısı: 3B sahnenin sağında açılan 2B diyagram penceresi. Bir ligandın çevresiyle kurduğu etkileşimleri
 * çizer; çizim ile 3B sahne eş çalışır (seçim, yakınlaştırma, simgeler). Her çizim bir sekmedir ve projeyle saklanır.
 *
 *   init(env)            env: { viewer, stage, current, bu, toast, setView, save, png, sheet, report, title, safe }
 *   create()             seçimden, seçim yoksa bütün belgeden çizim üretir (her ligand bir sekme)
 *   open() / close() / toggle()
 *   update()             yapı değişti: açık çizim yeniden hesaplanır, elle taşınan etiketler yerinde kalır
 *   cleanPrefs(ham)      ayarların doğrulanmış hali (saf)
 *
 * Hesap js/ix-scene.js, çizim js/ix-draw.js, pencereler js/ix-dialogs.js, 2B düzenleme js/ix-edit.js içindedir.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const doc = root.document;
  const need = (key, file) => M3D[key] || (typeof require === 'function' ? require(file) : null);
  const X = () => need('IxDetect', './ix-detect.js');
  const D = () => need('IxDraw', './ix-draw.js');
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const num = (v, d = 2) => Number(v).toLocaleString(M3D.I18N ? M3D.I18N.locale : 'tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const KEY = 'molview.diyagram';
  const MAX_TABS = 12;
  const MAX_ATOMS = 250;

  /* ---------- Ayarlar ---------- */
  const RANGE = {
    pocket: [2.5, 8], hbond: [2.4, 5], hbondAngle: [0, 180], halogenGap: [0, 1.5], halogenAngle: [0, 180], ionic: [2.5, 8], metal: [1.5, 4], carbonyl: [2.5, 5],
    ringAtom: [3, 8], ringAtomAngle: [5, 90], piPi: [3, 9], amidePi: [3, 9], amideAmide: [3, 9], clash: [0.1, 1.5], hydrophobic: [3, 7], aromatic: [3, 7], polar: [2.4, 5],
  };
  const DEF = () => ({ types: {}, limits: {}, colors: {}, waters: true, pocket: true, form: 'auto', font: 1 });
  function cleanPrefs(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const out = DEF();
    for (const [k, t] of Object.entries(X().TYPES)) if (r.types && typeof r.types[k] === 'boolean' && r.types[k] !== t.on) out.types[k] = r.types[k];
    for (const [k, v] of Object.entries(X().LIMITS)) {
      const x = r.limits && r.limits[k];
      if (typeof v === 'boolean') { if (typeof x === 'boolean' && x !== v) out.limits[k] = x; } else if (Number.isFinite(x) && RANGE[k] && x >= RANGE[k][0] && x <= RANGE[k][1] && x !== v) out.limits[k] = x;
    }
    const known = new Set([...Object.keys(D().STYLE), ...Object.keys(D().LAYER)]);
    if (r.colors && typeof r.colors === 'object') for (const [k, c] of Object.entries(r.colors)) if (known.has(k) && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c)) out.colors[k] = c.toLowerCase();
    if (typeof r.waters === 'boolean') out.waters = r.waters;
    if (typeof r.pocket === 'boolean') out.pocket = r.pocket;
    if (['auto', 'short', 'chain'].includes(r.form)) out.form = r.form;
    if (Number.isFinite(r.font)) out.font = Math.max(0.7, Math.min(1.6, r.font));
    return out;
  }
  function stored() { try { return cleanPrefs(JSON.parse(root.localStorage.getItem(KEY) || 'null')); } catch { return DEF(); } }
  function store(p) { try { root.localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* depolama kapalı ya da dolu */ } }

  /* ---------- Durum ---------- */
  let env = null;
  let el = null; // { pane, tabs, host, msg, … }
  const scenes = new Map(); // çizim kimliği → { scene, sig, stamp }
  const views = new Map(); // çizim kimliği → { x, y, k, auto }
  let tool = 'select';
  let token = 0; // yapı değişince artar
  let entryOf = null;
  let show3d = true;
  let selAtoms = new Set(); // 3B seçimi (atom dizinleri)
  let busy = 0;
  let others = []; // sekmeye sığmayan ligandlar
  let pin = true;
  let solo = false; // diyagram açıkken ekranda yalnız 3B ve diyagram kalır
  let again = null; // diyagram ekrandan çekilince geri gelen paneller; dönünce yalnız bunlar yeniden gizlenir
  let quiet = false; // kenara kendiliğinden çekildi: paneller yerinden oynamaz

  const extras = () => M3D.Extras.get();
  const list = () => extras().diagrams || [];
  const active = () => list().find((d) => d.id === extras().sheet) || list()[0] || null;
  const atoms = () => env.viewer.atoms;
  const cur = () => { const d = active(); const s = d && scenes.get(d.id); return s ? s.scene : null; };
  const prefsOf = (d) => (d && d.prefs ? cleanPrefs(d.prefs) : stored());
  const isOpen = () => !!el && env.stage.dataset.ix === 'on';
  const uid = () => M3D.Extras.uid('d');

  /** Çizim kaydını değiştirir; ad verilirse geçmişe yazılır. */
  function edit(id, patch, name, merge) {
    M3D.Extras.change((x) => { x.diagrams = x.diagrams.map((d) => (d.id === id ? { ...d, ...patch } : d)); });
    if (name && M3D.History) M3D.History.push(T(name), 'doc', merge ? { merge } : {});
  }

  /* ---------- Çizim üretme ---------- */
  function add(items, name) {
    M3D.Extras.change((x) => {
      x.diagrams = [...x.diagrams, ...items].slice(-M3D.Extras.MAX.diagrams);
      x.sheet = items[0].id;
    }, T(name));
  }
  const nextNo = () => list().reduce((m, d) => Math.max(m, parseInt((/(\d+)\s*$/.exec(d.name) || [])[1], 10) || 0), 0) + 1;
  const fresh = (idx, no) => ({ id: uid(), name: `${env.title()} – ${T('Çizim')} ${no}`, atoms: idx.slice().sort((a, b) => a - b), at: [], xy: [], labels: {}, symbols: {}, hidden: [], legend: null, blank: false, prefs: stored() });

  function create() {
    open();
    if (!env.current()) { env.toast(T('Önce bir yapı açın.'), 'error'); paint(); return []; }
    const picked = env.bu._sel();
    let L = X().ligands(atoms(), picked);
    if (!L.length) {
      note(picked.length ? 'Seçimde çizilecek bir parça yok. Bir ligand ya da kalıntı seçip yeniden deneyin.' : 'Bu yapıda ligand bulunamadı. Bir kalıntı ya da atom seçip “Diyagram”a yeniden basın.');
      return [];
    }
    const heavy = (l) => l.atoms.filter((i) => X().elemOf(atoms()[i]) !== 'H').length;
    const big = L.filter((l) => heavy(l) > MAX_ATOMS);
    L = L.filter((l) => heavy(l) <= MAX_ATOMS);
    if (!L.length) { note(`${T('Seçilen parça çizim için çok büyük')} (${heavy(big[0])} ${T('atom')}). ${T('En çok')} ${MAX_ATOMS} ${T('atom seçin.')}`); return []; }
    const key = (a) => a.slice().sort((x, y) => x - y).join();
    const old = new Map(list().filter((d) => d.atoms.length).map((d) => [key(d.atoms), d]));
    const make = L.filter((l) => !old.has(key(l.atoms)));
    others = make.slice(MAX_TABS);
    if (!make.length) { scenes.delete(old.get(key(L[0].atoms)).id); pick(old.get(key(L[0].atoms)).id); return []; }
    let no = nextNo();
    const items = make.slice(0, MAX_TABS).map((l) => fresh(l.atoms, no++));
    add(items, 'Etkileşim diyagramı');
    if (others.length) env.toast(`${items.length} ${T('çizim açıldı')}; ${others.length} ${T('ligand daha sekmelerin yanındaki listede')}.`);
    return items.map((d) => d.id);
  }
  function openOther(l) {
    others = others.filter((x) => x !== l);
    add([fresh(l.atoms, nextNo())], 'Etkileşim diyagramı');
  }
  function pick(id) {
    if (extras().sheet !== id) M3D.Extras.change((x) => { x.sheet = id; });
    else sync();
  }
  function drop(id) {
    const i = list().findIndex((d) => d.id === id);
    M3D.Extras.change((x) => {
      x.diagrams = x.diagrams.filter((d) => d.id !== id);
      if (x.sheet === id) x.sheet = (x.diagrams[i] || x.diagrams[i - 1] || { id: null }).id;
    }, T('Çizimi kapat'));
    scenes.delete(id);
    views.delete(id);
  }

  /* ---------- Hesap ---------- */
  const sigOf = (d) => JSON.stringify([token, d.atoms, d.at, d.xy, d.prefs || null]);
  /** Çizim kaydından sahne; keep: önceki sahnedeki etiketler yerinde kalır. */
  /**
   * Çizimin atomlarını yapının şu anki haline göre yeniden türetir: proteinde aynı kalıntının bütün atomları,
   * küçük molekülde aynı bağlı parça. Böylece 2B'de eklenen atom çizime girer, silinen çıkar.
   */
  function spread(d) {
    const A = atoms();
    const base = d.atoms.filter((i) => A[i]);
    if (!base.length) return [];
    if (env.current() && env.current().info.isMacro) {
      const key = (a) => `${a.chain || ''}|${a.resi}|${a.icode || ''}|${(a.resn || '').trim()}`;
      // Atom silinince sonraki dizinler kayar: tek atomla temsil edilen kalıntı artık başka bir kalıntı olabilir,
      // bu yüzden yalnız birden çok atomu tutan kalıntılar alınır (tek atomlu ligandda hepsi).
      const count = new Map();
      for (const i of base) { const k = key(A[i]); count.set(k, (count.get(k) || 0) + 1); }
      const keys = new Set([...count].filter(([, n]) => n > 1).map(([k]) => k));
      if (!keys.size) for (const k of count.keys()) keys.add(k);
      const out = [];
      A.forEach((a, i) => { if (keys.has(key(a))) out.push(i); });
      return out.length ? out : base;
    }
    const seen = new Set(base);
    const st = [...base];
    while (st.length) { const i = st.pop(); for (const j of A[i].bonds || []) if (!seen.has(j)) { seen.add(j); st.push(j); } }
    return [...seen].sort((a, b) => a - b);
  }
  async function compute(d, { keep = null, reset = false } = {}) {
    const P = prefsOf(d);
    const A = atoms();
    const heavy = spread(d);
    if (!heavy.length) return null;
    const settings = { limits: P.limits, types: P.types, waters: P.waters, pocket: P.pocket, labelForm: P.form, font: P.font, hidden: new Set(d.hidden) };
    const prep = M3D.IxScene.prepare(A, heavy, settings);
    if (!prep) return null;
    let mol2d = null;
    const E = M3D.ChemEngine;
    if (prep.mol.text && prep.mol.keep.length > 1 && E && E.available()) {
      try { mol2d = M3D.Formula2D.parseMolblock(await E.depict2D(prep.mol.text)); } catch { /* izdüşümle çizilir */ }
    }
    if (d.xy.length && !reset) settings.xy = new Map(d.at.map((i, k) => [i, d.xy[k]]));
    else {
      try { settings.target = env.viewer.v.modelToScreen(prep.result.ligand.xyz.map((p) => ({ x: p[0], y: p[1], z: p[2] }))).map((p) => [p.x, p.y]); } catch { settings.target = null; }
    }
    settings.fixed = { labels: { ...(keep || {}), ...d.labels }, symbols: d.symbols };
    return M3D.IxScene.compose(prep, A, mol2d, settings);
  }
  /** Etkin çizimi günceller; gerekirse hesaplar. */
  async function refresh({ reset = false } = {}) {
    const d = active();
    if (!d || !isOpen()) { paint(); return; }
    const sig = sigOf(d);
    const old = scenes.get(d.id);
    if (old && old.sig === sig && !reset) { settle(d, old.scene); paint(); return; }
    if (!d.atoms.length) { scenes.delete(d.id); paint(); return; }
    const me = ++busy;
    if (!old) note('Çizim hazırlanıyor…', true);
    // Yazı tipi, renk gibi ayarlar değişirken etiketler yerinde kalsın
    const keep = old && !reset ? Object.fromEntries(old.scene.place.labels.map((l) => [l.key, [l.x, l.y]])) : null;
    let scene = null;
    let err = '';
    try { scene = await compute(d, { keep, reset }); } catch (e) { err = (e && e.message) || String(e); }
    if (me !== busy || !active() || active().id !== d.id) return;
    if (!scene) { scenes.delete(d.id); note(err ? `${T('Çizim yapılamadı')}: ${err}` : 'Çizilecek atom kalmadı.'); return; }
    // Yerleşim saklanır: 3B görünüm sonradan değişse de çizim aynı kalır
    const at = scene.ligand.atoms.slice();
    const xy = scene.P.map((p) => [Math.round(p[0] * 1e4) / 1e4, Math.round(p[1] * 1e4) / 1e4]);
    const grown = spread(d);
    const patch = { at, xy, ...(grown.length ? { atoms: grown } : {}), ...(reset ? { labels: {}, symbols: {}, legend: null } : {}) };
    Object.assign(scene, { hiddenSig: d.hidden.join() });
    const next = { ...d, ...patch };
    scenes.set(d.id, { scene, sig: sigOf(next) });
    const x = extras();
    // Sessiz yazım: hesap sonucu geçmişe ayrı satır olarak düşmez
    M3D.Extras.put({ ...x, diagrams: x.diagrams.map((q) => (q.id === d.id ? next : q)) });
    if (M3D.History) M3D.History.amend((s) => ({ ...s, extras: extras() }));
    if (reset) views.delete(d.id);
    paint();
  }
  /** Geri alma, sekme ya da gizleme sonrası: sahne kaydın gösterdiği hale getirilir (yalnız yerleşim). */
  function settle(d, scene) {
    const now = JSON.stringify([d.hidden, d.labels, d.symbols]);
    if (scene.settled === now) return;
    const first = scene.settled === undefined && scene.hiddenSig === d.hidden.join();
    if (!first) M3D.IxScene.relayout(scene, { hidden: new Set(d.hidden), fixed: { labels: d.labels, symbols: d.symbols }, keep: true });
    scene.settled = now;
  }

  /* ---------- Görünüm ---------- */
  const LEG_K = 46; // açıklama kutusunun kendi ölçüsündeki bağ boyu
  function legendBox(scene, d) {
    const S = D().legendSize(scene.rows, T);
    const w = S.w / LEG_K;
    const h = S.h / LEG_K;
    if (!scene.rows.length) return null;
    if (d.legend) return { x: d.legend[0], y: d.legend[1], w, h };
    const b = scene.place.box;
    const { clientWidth: W, clientHeight: H } = el.host;
    // Kâğıdın biçimine göre sağa ya da alta
    const kr = Math.min(W / (b[2] - b[0] + w + 1), H / Math.max(b[3] - b[1], h));
    const kb = Math.min(W / Math.max(b[2] - b[0], w), H / (b[3] - b[1] + h + 1));
    return kr >= kb ? { x: b[2] + 0.7, y: (b[1] + b[3]) / 2 - h / 2, w, h } : { x: (b[0] + b[2]) / 2 - w / 2, y: b[3] + 0.6, w, h };
  }
  function extent(scene, d, legend = true) {
    const b = scene.place.box.slice();
    for (const c of scene.pocket) for (const p of c.pts) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); }
    const l = legend ? legendBox(scene, d) : null;
    if (l) { b[0] = Math.min(b[0], l.x); b[1] = Math.min(b[1], l.y); b[2] = Math.max(b[2], l.x + l.w); b[3] = Math.max(b[3], l.y + l.h); }
    return b;
  }
  const PAD = { l: 52, r: 18, t: 14, b: 54 };
  function fit(d = active()) {
    const scene = cur();
    if (!d || !scene) return;
    const { clientWidth: W, clientHeight: H } = el.host;
    const go = (b) => { const k = Math.min(64, (W - PAD.l - PAD.r) / Math.max(1, b[2] - b[0]), (H - PAD.t - PAD.b) / Math.max(1, b[3] - b[1])); return { k: Math.max(6, k), b }; };
    let r = go(extent(scene, d));
    if (r.k < 19) { const s = go(extent(scene, d, false)); if (s.k > r.k * 1.15) r = s; } // dar pencerede yazı okunsun; açıklama kaydırınca görünür
    const { k, b } = r;
    views.set(d.id, { k, x: PAD.l + (W - PAD.l - PAD.r - (b[2] - b[0]) * k) / 2 - b[0] * k, y: PAD.t + (H - PAD.t - PAD.b - (b[3] - b[1]) * k) / 2 - b[1] * k, auto: true });
  }
  const viewOf = (d) => views.get(d.id);
  function zoom(f, at = null) {
    const d = active();
    const v = d && viewOf(d);
    if (!v) return;
    const p = at || [el.host.clientWidth / 2, el.host.clientHeight / 2];
    const k = Math.max(5, Math.min(400, v.k * f));
    views.set(d.id, { k, x: p[0] - ((p[0] - v.x) * k) / v.k, y: p[1] - ((p[1] - v.y) * k) / v.k, auto: false });
    paint();
  }
  function pan(dx, dy) {
    const d = active();
    const v = d && viewOf(d);
    if (!v) return;
    views.set(d.id, { ...v, x: v.x + dx, y: v.y + dy, auto: false });
    paint();
  }

  /* ---------- Seçim ---------- */
  function selection(scene) {
    const ids = new Set();
    scene.ligand.atoms.forEach((a, i) => { if (selAtoms.has(a)) ids.add(i); });
    const groups = new Set(scene.groups.filter((g) => g.atoms.some((a) => selAtoms.has(a))).map((g) => g.key));
    return { atoms: ids, groups };
  }
  const setSel = (idx, how = 'set') => M3D.Selection.set([...new Set(idx)], how);
  /** Ligand atomu + ona bağlı yazılı hidrojenler */
  function withH(scene, i) {
    const a = scene.ligand.atoms[i];
    return [a, ...((scene.ligand.hAtoms && scene.ligand.hAtoms[i]) || [])];
  }

  /* ---------- İpucu metinleri ---------- */
  function tipsOf(scene) {
    if (scene.tips) return scene.tips;
    const m = new Map();
    const L = scene.ligand;
    const LY = M3D.IxLayout;
    const by = new Map(scene.groups.map((g) => [g.key, g]));
    const where = (a) => (a.kind === 'ring' ? T('halka') : a.kind === 'amide' ? `${T('amit')} ${L.names[L.amides[a.i][0]] || ''}` : L.names[a.i] || L.elems[a.i]);
    for (const c of scene.contacts) {
      const id = `${LY.lineId(c)}|${c.type}`;
      const g = by.get(c.group);
      const t = `${scene.labels[g.key]} · ${T(D().STYLE[c.type].name)} · ${where(c.anchor)}\n${num(c.d)} Å${Number.isFinite(c.angle) ? ` · ${num(c.angle, 0)}°` : ''}${c.part ? ` · ${T(c.part === 'bb' ? 'omurga' : 'yan zincir')}` : ''}`;
      if (!m.has(id)) m.set(id, t);
      const l = LY.lineId(c);
      m.set(l, m.has(l) ? `${m.get(l)}\n${t}` : t);
    }
    for (const g of scene.groups) m.set(g.key, `${scene.labels[g.key]}${g.chain ? ` · ${T('zincir')} ${g.chain}` : ''}\n${T('Liganda uzaklık')}: ${num(g.d)} Å`);
    return (scene.tips = m);
  }

  /* ---------- Çizim ---------- */
  let raf = 0;
  function paint() { if (raf || !el) return; raf = root.requestAnimationFrame(() => { raf = 0; draw(); }); }
  function note(text, wait = false) {
    if (!el) return;
    el.msg.textContent = T(text);
    el.msg.hidden = false;
    el.msg.classList.toggle('wait', wait);
    if (!wait || !cur()) el.sheet.replaceChildren();
    el.pane.classList.toggle('no-scene', true);
    tabs();
    buttons();
    bars();
    scene3d();
  }
  function drawOpts(d, scene, more = {}) {
    const P = prefsOf(d);
    const v = viewOf(d);
    const lb = legendBox(scene, d);
    return { hidden: new Set(d.hidden), colors: P.colors, font: P.font, legend: lb ? { x: v.x + lb.x * v.k, y: v.y + lb.y * v.k, s: v.k / LEG_K } : null, tr: T, ...more };
  }
  function draw() {
    if (!el || !isOpen()) return;
    const d = active();
    const scene = d && cur();
    if (!scene) {
      if (!d) note(env.current() ? 'Bir ligand seçip Ana sayfa › Diyagram’a basın. Seçim yoksa belgedeki bütün ligandlar çizilir.' : 'Diyagram için önce bir yapı açın.');
      else if (d.blank && !d.atoms.length) note('Boş kâğıt: soldan “Ekle”yi seçip tıklayarak molekülü çizin.');
      return;
    }
    el.msg.hidden = true;
    el.pane.classList.remove('no-scene');
    if (!viewOf(d) || viewOf(d).auto) fit(d);
    const v = viewOf(d);
    el.sheet.innerHTML = D().svg(scene, v, drawOpts(d, scene, { width: el.host.clientWidth, height: el.host.clientHeight, selected: selection(scene), pivot: tool === 'add' ? pivotOf(scene) : -1, tips: tipsOf(scene) }));
    tabs();
    buttons();
    bars();
    scene3d();
  }

  /* ---------- Sekmeler, düğmeler, kaydırma çubukları ---------- */
  let tabSig = '';
  function tabs() {
    const items = list();
    const a = active();
    const sig = JSON.stringify([items.map((d) => [d.id, d.name]), a && a.id, others.length]);
    if (sig === tabSig) return;
    tabSig = sig;
    const h = M3D.h;
    el.tabs.replaceChildren(...items.map((d) => h('div', { class: 'ix-tab', role: 'presentation', 'data-id': d.id },
      h('button', { type: 'button', role: 'tab', class: 'ix-tab-name', id: `ixt-${d.id}`, 'aria-selected': String(d === a), tabindex: d === a ? '0' : '-1', title: d.name, text: d.name, onclick: () => pick(d.id) }),
      h('button', { type: 'button', class: 'ix-tab-x', tabindex: '-1', title: T('Çizimi kapat'), 'aria-label': `${T('Çizimi kapat')}: ${d.name}`, text: '×', onclick: () => drop(d.id) }))));
    el.more.hidden = !others.length;
    const on = el.tabs.querySelector('[aria-selected="true"]');
    if (on) on.parentElement.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    arrows();
  }
  function arrows() {
    const over = el.tabs.scrollWidth > el.tabs.clientWidth + 2;
    el.prev.hidden = el.next.hidden = !over;
    el.prev.disabled = el.tabs.scrollLeft < 2;
    el.next.disabled = el.tabs.scrollLeft > el.tabs.scrollWidth - el.tabs.clientWidth - 2;
  }
  function buttons() {
    const s = cur();
    const d = active();
    for (const b of el.bottom.querySelectorAll('button')) b.disabled = !s;
    for (const b of el.left.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
    el.b.clash.disabled = !s || !s.contacts.some((c) => c.type === 'clash');
    el.b.clash.setAttribute('aria-pressed', String(!!s && !d.hidden.includes('clash')));
    el.b.show.setAttribute('aria-pressed', String(show3d));
    el.b.saveTop.disabled = !s;
    el.host.dataset.tool = tool;
  }
  function bars() {
    const d = active();
    const s = cur();
    const v = d && viewOf(d);
    if (!s || !v) { el.hb.hidden = el.vb.hidden = true; return; }
    const b = extent(s, d);
    const one = (bar, lo, hi, size) => {
      const a = Math.min(0, lo);
      const z = Math.max(size, hi);
      const len = z - a;
      bar.hidden = len <= size + 2;
      const thumb = Math.max(28, ((size - 16) * size) / len);
      bar.dataset.ratio = String((len - size) / Math.max(1, size - 16 - thumb));
      const off = 8 + ((size - 16 - thumb) * -a) / Math.max(1, len - size);
      if (bar === el.hb) { bar.style.width = `${thumb}px`; bar.style.left = `${off}px`; } else { bar.style.height = `${thumb}px`; bar.style.top = `${off}px`; }
    };
    one(el.hb, v.x + b[0] * v.k - 12, v.x + b[2] * v.k + 12, el.host.clientWidth);
    one(el.vb, v.y + b[1] * v.k - 12, v.y + b[3] * v.k + 12, el.host.clientHeight);
  }

  /* ---------- 3B sahnedeki simgeler ve çizgiler ---------- */
  const icons = new Map();
  let sig3d = '';
  /** Simgenin 3B etikette kullanılacak resmi (hazır olunca sahne yenilenir) */
  function icon(type, color) {
    const k = `${type}|${color}`;
    if (icons.has(k)) return icons.get(k);
    icons.set(k, null);
    const size = 18;
    const img = new root.Image();
    img.onload = () => {
      const c = doc.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d').drawImage(img, 0, 0, size, size);
      icons.set(k, c);
      sig3d = '';
      root.clearTimeout(icon.t);
      icon.t = root.setTimeout(scene3d, 20);
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size * 2}" height="${size * 2}" viewBox="-12 -12 24 24" font-family="Arial, sans-serif">${D().symbol(type, color)}</svg>`)}`;
    return null;
  }
  function scene3d() {
    if (!env || !env.viewer.model) { sig3d = ''; return; }
    const d = active();
    const s = isOpen() && show3d ? cur() : null;
    const P = d ? prefsOf(d) : null;
    const sig = s ? JSON.stringify([d.id, scenes.get(d.id).sig, d.hidden, P.colors, token]) : '';
    if (sig === sig3d) return;
    sig3d = sig;
    if (!s) { env.viewer.setExtra('diyagram', null); env.viewer.setSticks(null); env.viewer.v.render(); return; }
    const at = new Map(atoms().map((a) => [a.index, a]));
    const off = new Set(d.hidden);
    const mean = (ids) => { const L = ids.map((i) => at.get(i)).filter(Boolean); const n = L.length || 1; return { x: L.reduce((q, a) => q + a.x, 0) / n, y: L.reduce((q, a) => q + a.y, 0) / n, z: L.reduce((q, a) => q + a.z, 0) / n }; };
    const segs = [];
    const labels = [];
    const seen = new Map();
    for (const c of s.contacts) {
      if (off.has(c.type) || (c.part === 'bb' && off.has('bb')) || (c.part === 'sc' && off.has('sc'))) continue;
      const lig = c.anchor.kind === 'ring' ? s.ligand.rings[c.anchor.i] : c.anchor.kind === 'amide' ? [s.ligand.amides[c.anchor.i][0]] : [c.anchor.i];
      const a = mean(lig.map((i) => s.ligand.atoms[i]));
      const b = mean(c.ra && c.ra.length ? c.ra : s.groups.find((g) => g.key === c.group).atoms);
      const line = M3D.IxLayout.lineId(c);
      const n = seen.get(line) || 0;
      seen.set(line, n + 1);
      segs.push([a, b]);
      const img = icon(c.type, D().colorOf({ colors: P.colors }, c.type));
      const t = [0.5, 0.68, 0.32, 0.82, 0.2][n % 5];
      if (img) labels.push({ image: img, at: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t } });
    }
    env.viewer.setExtra('diyagram', {
      draw(v, keep) { const sh = v.addShape({ color: '#5b6675' }); keep(sh); for (const [a, b] of segs) sh.addCylinder({ start: a, end: b, radius: 0.022, color: '#5b6675', fromCap: 1, toCap: 1 }); },
      labels,
    });
    env.viewer.setSticks(env.current().info.isMacro ? new Set(s.groups.flatMap((g) => g.atoms)) : null);
    env.viewer.v.render();
  }

  /* ---------- Olaylar: kâğıt ---------- */
  const near = (e) => { const r = el.host.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const unit = (p) => { const v = viewOf(active()); return [(p[0] - v.x) / v.k, (p[1] - v.y) / v.k]; };
  function target(e) {
    const t = e.target.closest ? e.target.closest('[data-row],[data-legend],[data-symbol],[data-label],[data-line],[data-atom],[data-bond]') : null;
    if (!t || !el.sheet.contains(t)) return null;
    const s = t.dataset;
    if (s.row) return { kind: 'row', id: s.row };
    if (s.legend) return { kind: 'legend' };
    if (s.symbol) return { kind: 'symbol', id: s.symbol };
    if (s.label) return { kind: 'label', id: s.label };
    if (s.line) return { kind: 'line', id: s.line };
    if (s.atom) return { kind: 'atom', id: Number(s.atom) };
    if (s.bond) return { kind: 'bond', id: s.bond.split('-').map(Number) };
    return null;
  }
  let drag = null;
  let lastHit = null; // son işaretçi hedefi: çift tıkta çizim yeniden çizilmiş olabilir
  function down(e) {
    const d = active();
    const s = cur();
    el.host.focus({ preventScroll: true });
    const p = near(e);
    if (!d) return;
    if (!s) { if (e.button === 0 && tool === 'add' && d.blank) addAt(null, [0, 0], e); return; }
    if (e.button === 1 || e.button === 2) { e.preventDefault(); drag = { kind: 'pan', p }; } else if (e.button === 0) {
      const t = target(e);
      lastHit = { t, at: Date.now() };
      if (tool !== 'select' && (!t || !['row', 'legend'].includes(t.kind))) { if (tool === 'add') addAt(t, unit(p), e); else erase(t); return; }
      drag = { kind: t && ['legend', 'row', 'label', 'symbol'].includes(t.kind) ? 'item' : 'box', t, p, from: p, moved: false };
    }
    if (drag) { try { el.host.setPointerCapture(e.pointerId); } catch { /* yoksay */ } }
  }
  function move(e) {
    if (!drag) return;
    const p = near(e);
    const dx = p[0] - drag.p[0];
    const dy = p[1] - drag.p[1];
    if (drag.kind === 'pan') { pan(dx, dy); drag.p = p; drag.moved = true; return; }
    if (!drag.moved && Math.hypot(p[0] - drag.from[0], p[1] - drag.from[1]) < 4) return;
    drag.moved = true;
    const d = active();
    const s = cur();
    const v = viewOf(d);
    if (drag.kind === 'box') {
      Object.assign(el.rubber.style, { left: `${Math.min(p[0], drag.from[0])}px`, top: `${Math.min(p[1], drag.from[1])}px`, width: `${Math.abs(p[0] - drag.from[0])}px`, height: `${Math.abs(p[1] - drag.from[1])}px` });
      el.rubber.hidden = false;
      drag.p = p;
      return;
    }
    v.auto = false;
    const u = [dx / v.k, dy / v.k];
    drag.p = p;
    const { t } = drag;
    if (t.kind === 'legend' || t.kind === 'row') {
      const b = legendBox(s, d);
      drag.legend = [b.x + u[0], b.y + u[1]];
      edit(d.id, { legend: drag.legend });
    } else if (t.kind === 'label') {
      const l = s.place.labels.find((x) => x.key === t.id);
      for (const q of s.place.lines) if (q.group === t.id) {
        // Çizgi üzerindeki simgeler etiketi oranlı izler
        const all = Math.hypot(l.x - q.at[0], l.y - q.at[1]) || 1;
        q.pts = q.pts.map((c) => { const f = Math.min(1, Math.hypot(c[0] - q.at[0], c[1] - q.at[1]) / all); return [c[0] + u[0] * f, c[1] + u[1] * f]; });
        const sy = s.place.symbols.filter((x) => x.line === q.id);
        sy.forEach((x, k) => { [x.x, x.y] = q.pts[k]; });
      }
      l.x += u[0];
      l.y += u[1];
      drag.label = [l.x, l.y];
      paint();
    } else if (t.kind === 'symbol') {
      const y = s.place.symbols.find((x) => x.id === t.id);
      const q = s.place.lines.find((x) => x.id === y.line);
      const k = s.place.symbols.filter((x) => x.line === q.id).indexOf(y);
      y.x += u[0];
      y.y += u[1];
      q.pts[k] = [y.x, y.y];
      drag.symbol = [y.x - y.home[0], y.y - y.home[1]];
      paint();
    }
  }
  function up(e) {
    const g = drag;
    drag = null;
    if (!g || !el) return;
    el.rubber.hidden = true;
    const d = active();
    const s = cur();
    if (!d || !s) return;
    const mod = e.ctrlKey || e.metaKey || e.shiftKey;
    if (g.kind === 'pan') return;
    if (g.kind === 'box' && g.moved) {
      const a = unit([Math.min(g.p[0], g.from[0]), Math.min(g.p[1], g.from[1])]);
      const b = unit([Math.max(g.p[0], g.from[0]), Math.max(g.p[1], g.from[1])]);
      const inside = (x, y) => x >= a[0] && x <= b[0] && y >= a[1] && y <= b[1];
      const idx = s.P.flatMap((p, i) => (inside(p[0], p[1]) ? withH(s, i) : []));
      for (const l of s.place.labels) if (inside(l.x, l.y)) idx.push(...s.groups.find((q) => q.key === l.key).atoms);
      setSel(idx, mod ? 'add' : 'set');
      return;
    }
    if (g.moved) {
      if (g.legend) { edit(d.id, { legend: g.legend }, 'Açıklamayı taşı', `ixl${d.id}`); return; }
      const sig = scenes.get(d.id);
      if (g.label) { edit(d.id, { labels: { ...d.labels, [g.t.id]: g.label } }, 'Etiketi taşı'); }
      if (g.symbol) { s.settled = JSON.stringify([d.hidden, d.labels, { ...d.symbols, [g.t.id]: g.symbol }]); edit(d.id, { symbols: { ...d.symbols, [g.t.id]: g.symbol } }, 'Simgeyi taşı'); }
      if (sig) sig.sig = sigOf(active());
      return;
    }
    click(g.t, mod, s, d);
  }
  function click(t, mod, s, d) {
    if (!t) { if (!mod) setSel([]); return; }
    const how = mod ? 'toggle' : 'set';
    const group = (k) => s.groups.find((g) => g.key === k).atoms;
    if (t.kind === 'row') { toggleRow(t.id); return; }
    if (t.kind === 'legend') return;
    if (t.kind === 'atom') setSel(withH(s, t.id), how);
    else if (t.kind === 'bond') setSel(t.id.map((i) => s.ligand.atoms[i]), how);
    else if (t.kind === 'label') setSel(group(t.id), how);
    else {
      const line = t.kind === 'line' ? t.id : s.place.symbols.find((x) => x.id === t.id).line;
      const type = t.kind === 'symbol' ? t.id.split('|').pop() : null;
      const C = s.contacts.filter((c) => M3D.IxLayout.lineId(c) === line && (!type || c.type === type));
      const a = C[0] && C[0].anchor;
      const lig = !a ? [] : a.kind === 'ring' ? s.ligand.rings[a.i] : a.kind === 'amide' ? s.ligand.amides[a.i] : [a.i];
      setSel([...lig.map((i) => s.ligand.atoms[i]), ...(C[0] ? group(C[0].group) : [])], how);
    }
    void d;
  }
  function dbl(e) {
    // İlk tık çizimi yenilemiş olabilir: o durumda hedef, son işaretçi basışından alınır
    const t = target(e) || (lastHit && Date.now() - lastHit.at < 1200 ? lastHit.t : null);
    const d = active();
    const s = cur();
    if (!s || !t || tool !== 'select') return;
    if (t.kind === 'row') { M3D.IxDialogs.color({ key: t.id, value: D().colorOf({ colors: prefsOf(d).colors }, t.id), name: D().rowName(t.id, T), T }).then((c) => { if (c) setPrefs({ ...prefsOf(d), colors: { ...prefsOf(d).colors, [t.id]: c } }, 'Rengi değiştir'); }); return; }
    const idx = env.bu._sel();
    if (idx.length) env.viewer.zoomToAtoms(idx);
  }
  function wheel(e) {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.006), near(e));
    else pan(e.shiftKey && !e.deltaX ? -e.deltaY : -e.deltaX, e.shiftKey && !e.deltaX ? 0 : -e.deltaY);
  }
  function keys(e) {
    const k = e.key;
    const step = e.shiftKey ? 120 : 30;
    if (e.ctrlKey || e.metaKey) {
      if (k === '+' || k === '=') zoom(1.2); else if (k === '-') zoom(1 / 1.2); else if (k === '0') { fit(); paint(); } else if (k.toLowerCase() === 'a') { const s = cur(); if (s) setSel(s.ligand.atoms.flatMap((_a, i) => withH(s, i))); } else return;
    } else if (k === 'ArrowLeft') pan(step, 0); else if (k === 'ArrowRight') pan(-step, 0); else if (k === 'ArrowUp') pan(0, step); else if (k === 'ArrowDown') pan(0, -step);
    else if (k === 'Escape') { if (tool !== 'select') setTool('select'); else setSel([]); } else if (k === 'Delete' || k === 'Backspace') eraseSel(); else return;
    e.preventDefault();
    e.stopPropagation();
  }

  /* ---------- İşlemler ---------- */
  function toggleRow(k) {
    const d = active();
    if (!d) return;
    const on = d.hidden.includes(k);
    edit(d.id, { hidden: on ? d.hidden.filter((x) => x !== k) : [...d.hidden, k] }, `${T(on ? 'Göster' : 'Gizle')}: ${D().rowName(k, T)}`);
  }
  /** Ayarlar bütün çizimlere uygulanır ve yeni çizimlerin varsayılanı olur. */
  function setPrefs(p, name = 'Diyagram ayarları') {
    const c = cleanPrefs(p);
    store(c);
    M3D.Extras.change((x) => { x.diagrams = x.diagrams.map((d) => ({ ...d, prefs: c })); });
    if (M3D.History && list().length) M3D.History.push(T(name), 'doc');
  }
  /** 3B kamerayı çizimle aynı yöne çevirir: en küçük kareler eşlemesinin dik eksenleri */
  async function align() {
    const s = cur();
    if (!s) return;
    const Q = s.ligand.xyz;
    const n = Q.length;
    const c = [0, 1, 2].map((k) => Q.reduce((t, q) => t + q[k], 0) / n);
    const m = [0, 1].map((k) => s.P.reduce((t, q) => t + q[k], 0) / n);
    const A = [[0.4, 0, 0], [0, 0.4, 0], [0, 0, 0.4]];
    const B = [[0, 0, 0], [0, 0, 0]];
    Q.forEach((q, i) => { const d = [q[0] - c[0], q[1] - c[1], q[2] - c[2]]; const p = [s.P[i][0] - m[0], m[1] - s.P[i][1]]; for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) A[a][b] += d[a] * d[b]; for (let b = 0; b < 2; b++) B[b][a] += d[a] * p[b]; } });
    const solve = (r) => { const M = A.map((row, i) => [...row, r[i]]); for (let i = 0; i < 3; i++) { let j = i; for (let k = i + 1; k < 3; k++) if (Math.abs(M[k][i]) > Math.abs(M[j][i])) j = k; [M[i], M[j]] = [M[j], M[i]]; for (let k = 0; k < 3; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let q = i; q < 4; q++) M[k][q] -= f * M[i][q]; } } return M.map((row, i) => row[3] / row[i]); };
    const norm = (v) => { const l = Math.hypot(...v); return l > 1e-6 ? v.map((x) => x / l) : null; };
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const r0 = norm(solve(B[0]));
    const u0 = norm(solve(B[1]));
    if (r0 && u0) {
      // İki eksen eşit paylaştırılarak dikleştirilir
      const f = dot(r0, u0);
      const right = norm(r0.map((x, i) => x - (f / 2) * u0[i]));
      const t = u0.map((x, i) => x - dot(u0, right) * right[i]);
      const upv = norm(t);
      if (upv) await env.viewer.orient(cross(right, upv), upv, 420);
    }
    env.viewer.zoomToAtoms([...s.ligand.atoms, ...s.groups.filter((g) => s.contacts.some((q) => q.group === g.key)).flatMap((g) => g.atoms)]);
  }
  function setTool(t) {
    tool = t;
    if (!el) return;
    if (t === 'add') fillAdds();
    el.adds.hidden = t !== 'add';
    if (t !== 'add') M3D.IxEdit.pivot = -1;
    buttons();
    paint();
  }

  /* ---------- 2B düzenleme (js/ix-edit.js) ---------- */
  const pivotOf = (scene) => (M3D.IxEdit.pivot >= 0 && scene && M3D.IxEdit.pivot < scene.P.length ? M3D.IxEdit.pivot : -1);
  function result(r) {
    if (!r) return;
    if (r.msg) env.toast(T(r.msg), 'error');
    if (r.done || r.fresh) M3D.IxEdit.pivot = -1;
    if (r.pivot !== undefined || r.done) paint();
  }
  /** Çizim yapının şu anki haliyle hesaplandı mı (düzenleme ancak o zaman doğru atoma gider). */
  function staleNow() {
    const d = active();
    if (!d) return true;
    const s = scenes.get(d.id);
    return !s || s.sig !== sigOf(d);
  }
  function stale() {
    if (!staleNow()) return false;
    env.toast(T('Çizim yenileniyor; bitince yeniden deneyin.'), 'info');
    return true;
  }
  function addAt(t, p, e) {
    const d = active();
    const s = cur();
    if (!s && !(d && d.blank)) return;
    if (s && stale()) return;
    result(M3D.IxEdit.add(env, s, d, t, p, e));
  }
  function erase(t) { const s = cur(); if (s && !stale()) result(M3D.IxEdit.erase(env, s, t)); }
  function eraseSel() { const s = cur(); if (s && tool !== 'add' && !stale()) result(M3D.IxEdit.eraseSel(env, s)); }
  /** Ekleme çubuğunu doldurur (ilk açılışta). */
  function fillAdds() {
    if (el.adds.childElementCount) return;
    el.adds.append(...M3D.IxEdit.tools(env, () => paint()));
  }

  /* ---------- Pencere ---------- */
  const SVGS = {
    head: '<path d="m12 3 7.500 4.300v9.400L12 21l-7.500-4.300V7.300z"/><circle cx="12" cy="12" r="2.200" fill="currentColor"/><path d="M12 12 19.500 7.300M12 12v9M12 12 4.500 7.300" stroke-dasharray="2 2"/>',
    help: '<path d="M9 9.200a3 3 0 1 1 4.200 2.700c-.9.500-1.200 1-1.200 2"/><circle cx="12" cy="17.300" r=".7" fill="currentColor"/>',
    save: '<path d="M5 4h11l3.500 3.500V20H5z"/><path d="M8.500 4v5h6V4M8.500 20v-6h7v6"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.500v2.600M12 17.900v2.600M3.500 12h2.600M17.900 12h2.600M6 6l1.800 1.800M16.200 16.200 18 18M18 6l-1.800 1.800M7.800 16.200 6 18"/><circle cx="12" cy="12" r="5.900"/>',
    pin: '<path d="M8 3.500h8M9.500 3.500v6L7 13h10l-2.500-3.500v-6M12 13v7.500"/>',
    panels: '<rect x="3" y="4.500" width="18" height="15" rx="1.500"/><path d="M9 4.500v15M9 14h12"/>',
    min: '<path d="M5 18h14"/>', max: '<rect x="5" y="5" width="14" height="14" rx="1"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>',
    left: '<path d="m14.500 6-6 6 6 6"/>', right: '<path d="m9.500 6 6 6-6 6"/>', more: '<path d="m6 9.500 6 6 6-6"/>',
    sheet: '<path d="M6 3.500h8l4 4v13H6z"/><path d="M14 3.500V8h4"/>',
    select: '<path d="M4 4h11v9H4z" stroke-dasharray="2.600 2.200"/><path d="m13 10.500 7.500 7.500-3.600.3 1.600 3-1.700.9-1.500-3.100-2.300 2.400z" fill="currentColor"/>',
    add: '<circle cx="6" cy="8" r="2.400"/><circle cx="13" cy="5" r="2"/><circle cx="9" cy="16" r="2.700"/><path d="m8 7 3-1.300M7 10.300l1 3.200"/><path d="M18 12v8M14 16h8" stroke-width="2.200"/>',
    erase: '<path d="m14 4.500 6 6-9.500 9.500h-4L3.500 17z"/><path d="m8.500 10 6 6M10 20h10"/>',
    fit: '<circle cx="10.500" cy="10.500" r="5"/><path d="m14.200 14.200 4 4"/><path d="M3.500 7V3.500H7M17 3.500h3.500V7M20.500 17v3.500H17M7 20.500H3.500V17"/>',
    align: '<path d="M3.500 7V3.500H7M17 3.500h3.500V7M20.500 17v3.500H17M7 20.500H3.500V17"/><circle cx="9" cy="14" r="2.200"/><circle cx="15" cy="9" r="2.200"/><path d="m10.800 12.600 2.500-2.100"/>',
    clash: '<path d="m12 3 1.700 4.700 4.300-2.500-1.500 4.700 5 1.100-4.400 2.500 2.600 4.300-4.800-1.100-1 4.900-2.500-4.400-3.900 3 .8-4.900-5-.7 4.300-2.600-2.500-4.300 4.900 1z" fill="currentColor" fill-opacity=".25"/>',
    refresh: '<path d="M19 12a7 7 0 1 1-2.300-5.200"/><path d="M19.500 3.500v4.300h-4.300"/>',
    pick: '<circle cx="7" cy="7" r="2.700"/><circle cx="15.500" cy="6" r="2"/><path d="m9.700 6.800 3.800-.5M7.800 9.700l1.200 3"/><path d="m11 11 8.500 4-3.700 1.400-1.500 3.700z" fill="currentColor"/>',
    show: '<rect x="3.500" y="4.500" width="7" height="4.500" rx="1"/><rect x="13.500" y="9.800" width="7" height="4.500" rx="1"/><rect x="3.500" y="15" width="7" height="4.500" rx="1"/><path d="M10.500 6.800h4v3M10.500 17.300h4v-3" stroke-dasharray="2 1.700"/>',
  };
  const icn = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${SVGS[k]}</svg>`;
  function build() {
    const h = M3D.h;
    const btn = (k, title, run, cls = 'dk-btn', o = {}) => h('button', { type: 'button', class: cls, 'data-act': k, title: T(title), 'aria-label': T(title), html: icn(o.icon || k), onclick: run, ...(o.at || {}) });
    el = { b: {} };
    el.b.saveTop = btn('save', 'Çizimi kaydet', (e) => saveMenu(e.currentTarget));
    el.b.pin = btn('pin', 'Sabitle: kapalıyken sahneye tıklanınca pencere kenara çekilir', () => { pin = !pin; el.b.pin.setAttribute('aria-pressed', String(pin)); }, 'dk-btn dk-pin', { at: { 'aria-pressed': 'true' } });
    el.b.panels = btn('panels', 'Öbür paneller: gizli olanları göster', (e) => panelMenu(e.currentTarget), 'dk-btn', { at: { 'aria-haspopup': 'menu' } });
    el.b.max = btn('max', 'Bütün alanı kapla', () => maximize(), 'dk-btn', { at: { 'aria-pressed': 'false' } });
    const head = h('header', { class: 'dk-head ix-head' }, h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', html: SVGS.head }), h('h2', { id: 'ix-title', text: T('Etkileşim tasarımcısı') }),
      btn('help', 'Yardım', () => M3D.IxDialogs.help(T)), el.b.saveTop, btn('gear', 'Diyagram ayarları', () => openSettings()), h('span', { class: 'ix-gap' }),
      el.b.panels, el.b.pin, btn('min', 'Kenara çek', () => tuck(true)), el.b.max, btn('x', 'Kapat', () => close()));
    el.tabs = h('div', { class: 'ix-tabs', role: 'tablist', 'aria-label': T('Çizimler') });
    el.tabs.addEventListener('scroll', arrows, { passive: true });
    el.tabs.addEventListener('wheel', (e) => { if (!e.deltaX) { el.tabs.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    el.tabs.addEventListener('keydown', (e) => {
      const L = list();
      const i = L.findIndex((d) => d === active());
      const j = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: L.length - 1 }[e.key];
      if (e.key === 'Delete' && L[i]) { e.preventDefault(); drop(L[i].id); } else if (j != null && L[j]) { e.preventDefault(); pick(L[j].id); tabSig = ''; tabs(); const b = doc.getElementById(`ixt-${L[j].id}`); if (b) b.focus(); }
    });
    el.prev = btn('left', 'Önceki sekmeler', () => { el.tabs.scrollLeft -= 160; });
    el.next = btn('right', 'Sonraki sekmeler', () => { el.tabs.scrollLeft += 160; });
    el.more = btn('more', 'Öbür ligandlar', (e) => { const r = e.currentTarget.getBoundingClientRect(); M3D.ctxMenu(r.left, r.bottom + 2, [{ head: T('Öbür ligandlar') }, ...others.slice(0, 200).map((l) => ({ label: l.label, run: () => openOther(l) }))]); });
    el.more.hidden = true;
    el.sheet = h('div', { class: 'ix-sheet' });
    el.msg = h('p', { class: 'ix-msg', role: 'status', hidden: true });
    el.rubber = h('div', { class: 'ix-rubber', hidden: true });
    el.hb = h('div', { class: 'ix-bar h', hidden: true });
    el.vb = h('div', { class: 'ix-bar v', hidden: true });
    el.host = h('div', { class: 'ix-host', id: 'ix-host', tabindex: '0', role: 'application', 'aria-label': T('Etkileşim diyagramı') }, el.sheet, el.rubber, el.msg, el.hb, el.vb);
    const tl = (k, name, title) => h('button', { type: 'button', class: 'ix-tool', 'data-tool': k, 'aria-pressed': 'false', title: T(title), 'aria-label': T(name), html: icn(k), onclick: () => setTool(k) });
    el.b.sheet = btn('sheet', 'Yeni çizim', (e) => newMenu(e.currentTarget), 'ix-tool');
    el.left = h('div', { class: 'ix-left', role: 'toolbar', 'aria-label': T('Çizim araçları'), 'aria-orientation': 'vertical' }, el.b.sheet,
      tl('select', 'Seç ve taşı', 'Seç ve taşı: tıkla ya da çerçeve çiz; etiketi, simgeyi, açıklamayı sürükle'), tl('add', 'Ekle', 'Atom ya da parça ekle'), tl('erase', 'Sil', 'Atom ya da bağ sil'));
    el.adds = h('div', { class: 'ix-adds', role: 'toolbar', 'aria-label': T('Eklenecek atom ya da parça'), hidden: true });
    const bt = (k, title, run) => (el.b[k] = btn(k, title, run, 'ix-tool'));
    el.bottom = h('div', { class: 'ix-bottom', role: 'toolbar', 'aria-label': T('Diyagram araçları') },
      bt('fit', 'Sığdır (Ctrl+0)', () => { fit(); paint(); }), bt('align', '3B görünümü çizimle hizala', () => align()), bt('save', 'Çizimi kaydet', (e) => saveMenu(e.currentTarget)),
      bt('clash', 'Çakışmaları göster ya da gizle', () => toggleRow('clash')), bt('refresh', 'Yeniden çiz: etkileşimleri ve yerleşimi baştan hesapla', () => refresh({ reset: true })),
      bt('pick', 'Ligandı ve etkileşen kalıntıları 3B’de seç', () => { const s = cur(); if (s) setSel([...s.ligand.atoms.flatMap((_a, i) => withH(s, i)), ...s.groups.flatMap((g) => g.atoms)]); }),
      bt('show', 'Etkileşimleri 3B sahnede göster ya da gizle', () => { show3d = !show3d; buttons(); scene3d(); }));
    el.pane = h('section', { id: 'ix-pane', class: 'ix-pane', 'aria-labelledby': 'ix-title', 'data-noi18n': true },
      head, h('div', { class: 'ix-tabrow' }, el.tabs, el.prev, el.next, el.more), h('div', { class: 'ix-body' }, el.host, el.left, el.adds, el.bottom));
    el.tuck = h('button', { type: 'button', class: 'ix-tuck', title: T('Etkileşim tasarımcısını aç'), onclick: () => tuck(false) }, h('span', { text: T('Diyagram') }));
    env.stage.append(el.pane, el.tuck);
    el.host.addEventListener('pointerdown', down);
    el.host.addEventListener('pointermove', move);
    el.host.addEventListener('pointerup', up);
    el.host.addEventListener('pointercancel', () => { drag = null; el.rubber.hidden = true; });
    el.host.addEventListener('dblclick', dbl);
    el.host.addEventListener('wheel', wheel, { passive: false });
    el.host.addEventListener('contextmenu', (e) => e.preventDefault());
    el.host.addEventListener('keydown', keys);
    for (const bar of [el.hb, el.vb]) {
      let at = null;
      bar.addEventListener('pointerdown', (e) => { e.stopPropagation(); at = bar === el.hb ? e.clientX : e.clientY; bar.setPointerCapture(e.pointerId); });
      bar.addEventListener('pointermove', (e) => { if (at == null) return; const now = bar === el.hb ? e.clientX : e.clientY; const m = -(now - at) * Number(bar.dataset.ratio); at = now; pan(bar === el.hb ? m : 0, bar === el.hb ? 0 : m); });
      bar.addEventListener('pointerup', () => { at = null; });
      bar.addEventListener('pointercancel', () => { at = null; });
    }
    new root.ResizeObserver(() => { arrows(); paint(); }).observe(el.host);
    // Kenar: sürüklenerek genişler, sonuna kadar sürüklenince pencere kenara çekilir
    if (M3D.Resize) {
      el.rz = M3D.Resize.box({
        key: 'ix', cls: 'rz-in rz-ix', axis: 'x', dir: -1, label: T('Diyagram penceresinin kenarı'), controls: 'ix-pane', mount: (n) => el.pane.append(n),
        min: 260, max: () => Math.max(260, env.stage.clientWidth - 220), hideBelow: 150, canShow: false,
        measure: () => el.pane.getBoundingClientRect().width,
        apply: (px) => { if (px == null) env.stage.style.removeProperty('--ix-w'); else env.stage.style.setProperty('--ix-w', `${px}px`); },
        isHidden: () => env.stage.dataset.ix !== 'on', hide: (v) => { if (v) tuck(true); else tuck(false); },
      });
    }
    env.viewer.el.addEventListener('pointerdown', () => { if (!pin && isOpen()) tuck(true, true); }, true);
  }
  /** Diyagram ekrandayken öbür panelleri ve şeridi gizler; kapanınca ya da başka görünüme geçilince geri getirir. */
  function focus() {
    const P = M3D.Panels;
    if (!P || !P.focus) return;
    const { ix, view } = env.stage.dataset;
    if (view === 'fel') return; // serbest enerji ekranı panelleri kendisi yönetir
    const want = solo && view === '3d' && (ix === 'on' || (ix === 'min' && quiet));
    if (want === P.focusing()) return;
    if (want) P.focus(true, again); else again = P.focus(false);
  }
  function setSolo(on) {
    solo = on;
    again = null;
    if (on && M3D.Panels.focusing()) M3D.Panels.focus(true); // sonradan açılanlar da gizlenir
    focus();
  }
  function panelMenu(b) {
    const P = M3D.Panels;
    const W = M3D.Workbench;
    const r = b.getBoundingClientRect();
    const one = (k, label, key) => ({ label, key, checked: P.isOpen(k), run: () => P.toggle(k) });
    M3D.ctxMenu(r.left, r.bottom + 2, [
      P.focused() ? { label: 'Bütün panelleri göster', run: () => setSolo(false) } : { label: 'Yalnız 3B ve diyagram', run: () => setSolo(true) },
      { sep: true },
      { label: 'Araç şeridi', key: 'Ctrl+F1', checked: !W.folded(), run: () => W.fold(!W.folded()) },
      one('doc', 'Belge', 'Alt+1'), one('insp', 'Denetçi', 'Alt+2'), one('info', 'Bilgi'), one('hist', 'Geçmiş', 'Alt+3'), one('assets', 'Varlıklar', 'Alt+4'), one('anim', 'Animatör', 'Alt+7'),
    ]);
  }
  function layout(state) {
    env.stage.dataset.ix = state;
    focus();
    root.requestAnimationFrame(() => { root.dispatchEvent(new root.Event('dock-change')); env.viewer.v.resize(); env.viewer.v.render(); });
    if (M3D.Workbench) M3D.Workbench.sync();
  }
  function open() {
    if (!el) build();
    if (env.stage.dataset.view !== '3d') env.setView('3d');
    const was = isOpen();
    if (!was) { solo = true; again = null; layout('on'); }
    sync();
    return !was;
  }
  function close() { if (!el) return; maximize(false); solo = false; layout(''); sync(); }
  function tuck(on, auto = false) { if (!el) return; if (on) maximize(false); quiet = on && auto; layout(on ? 'min' : 'on'); sync(); }
  function maximize(on = !env.stage.classList.contains('ix-max')) {
    env.stage.classList.toggle('ix-max', on);
    el.b.max.setAttribute('aria-pressed', String(on));
    const d = active();
    if (d && viewOf(d)) viewOf(d).auto = true;
    paint();
  }
  const toggle = () => (isOpen() ? close() : open());

  function newMenu(b) {
    const r = b.getBoundingClientRect();
    const macro = env.current() && env.current().info.isMacro;
    M3D.ctxMenu(r.right + 6, r.top, [
      { head: T('Yeni çizim') },
      { label: 'Seçimden', disabled: !env.bu._sel().length, run: () => create() },
      { label: macro ? 'Belgedeki ligandlardan' : 'Belgedeki molekülden', disabled: !env.current(), run: () => { env.bu.select([]); create(); } },
      { label: 'Boş kâğıt', run: () => { add([{ ...fresh([], nextNo()), blank: true }], 'Yeni çizim'); setTool('add'); } },
    ]);
  }
  function openSettings() {
    const d = active();
    M3D.IxDialogs.settings({ prefs: prefsOf(d), def: DEF(), clean: cleanPrefs, range: RANGE, T }).then((p) => { if (p) { if (list().length) setPrefs(p); else store(cleanPrefs(p)); } });
  }
  /* ---------- Kayıt ---------- */
  const IMG = [['png', 'PNG görüntüsü'], ['jpeg', 'JPEG görüntüsü'], ['bmp', 'BMP görüntüsü'], ['svg', 'SVG vektör çizimi'], ['tiff', 'TIFF görüntüsü'], ['eps', 'EPS vektör görüntüsü']];
  /** Çizimin dosyaya yazılacak SVG'si: ekranın kaydırmasından bağımsız, çevresinde boşluk. */
  function fileSvg(scale = 1) {
    const d = active();
    const scene = cur();
    if (!scene) return null;
    const b = extent(scene, d);
    const k = 46 * scale;
    const pad = 0.4;
    const width = Math.ceil((b[2] - b[0] + 2 * pad) * k);
    const height = Math.ceil((b[3] - b[1] + 2 * pad) * k);
    const view = { k, x: (pad - b[0]) * k, y: (pad - b[1]) * k };
    return { svg: D().svg(scene, view, drawOpts(d, scene, { width, height, legend: legendBox(scene, d) ? { x: view.x + legendBox(scene, d).x * k, y: view.y + legendBox(scene, d).y * k, s: scale } : null })), width, height };
  }
  async function canvasOf(scale) {
    const out = fileSvg(scale);
    const img = new root.Image();
    await new Promise((ok, bad) => { img.onload = ok; img.onerror = () => bad(new Error(T('Çizim görüntüye çevrilemedi.'))); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(out.svg)}`; });
    const c = doc.createElement('canvas');
    c.width = out.width;
    c.height = out.height;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  const fileName = (ext) => `${env.safe()}-${T('diyagram')}.${ext}`.replace(/\s+/g, '-');
  async function saveImage(format) {
    const d = active();
    if (!cur()) return;
    try {
      if (format === 'svg') { const out = fileSvg(1); return env.save({ name: fileName('svg'), text: out.svg, filter: T('SVG vektör çizimi'), ext: 'svg' }); }
      const c = await canvasOf(2);
      if (format === 'bmp') return env.save({ name: fileName('bmp'), bytes: M3D.ImageIO.toBMP(c.getContext('2d').getImageData(0, 0, c.width, c.height)), filter: T('BMP görüntüsü'), ext: 'bmp' });
      const r = await M3D.ImageIO.encode(c, { format, dpi: 300, title: d.name });
      return env.save({ name: fileName(r.ext), bytes: r.bytes, filter: T(r.name), ext: r.ext });
    } catch (e) { env.toast(`${T('Kaydedilemedi')}: ${(e && e.message) || e}`, 'error'); return null; }
  }
  /** Temas listesi: başlık satırı ve satırlar (CSV, tablo ve rapor aynı veriden). */
  function rows() {
    const part = { bb: 'omurga', sc: 'yan zincir' };
    return {
      head: [T('Etkileşim'), T('Grup'), T('Zincir'), T('Ligand atomu'), T('Uzaklık (Å)'), T('Açı (°)'), T('Bölge'), T('Sayı')],
      rows: M3D.IxScene.table(cur(), T).map((r) => [r.type, r.group, r.chain, r.ligand, num(r.d), r.angle == null ? '' : num(r.angle, 0), r.part ? T(part[r.part]) : '', String(r.n)]),
    };
  }
  const csv = () => { const t = rows(); return [t.head, ...t.rows].map((r) => r.map((v) => (/[";\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(';')).join('\n'); };
  async function toReport() {
    const d = active();
    const t = rows();
    const esc = (x) => String(x).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const png = (await canvasOf(2)).toDataURL('image/png');
    const html = `<h2>${esc(d.name)}</h2><p><img src="${png}" alt="${esc(T('Etkileşim diyagramı'))}"></p>`
      + `<table><thead><tr>${t.head.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const ok = await env.report(html, d.name);
    env.toast(ok ? T('Rapora eklendi.') : T('Rapora eklenemedi.'), ok ? undefined : 'error');
  }
  function saveMenu(b) {
    const r = b.getBoundingClientRect();
    const t = cur() ? rows() : null;
    M3D.ctxMenu(Math.max(8, r.left - 150), r.top - 8, [
      { head: T('Çizimi kaydet') },
      ...IMG.map(([k, name]) => ({ label: name, run: () => saveImage(k) })),
      { sep: true },
      { label: 'Temas listesi (CSV)', disabled: !t || !t.rows.length, run: () => env.save({ name: fileName('csv'), text: csv(), filter: T('CSV tablosu'), ext: 'csv' }) },
      { label: 'Tabloya kaydet', disabled: !t || !t.rows.length, run: () => env.sheet({ origin: `diyagram|${active().id}`, name: `${T('Etkileşimler')} – ${active().name}`, head: t.head, rows: t.rows }) },
      { label: 'Rapora ekle', disabled: !t, run: () => toReport() },
    ]);
  }

  /** Kayıt, seçim ya da yapı değişti: pencereyi eşitler. */
  function sync() {
    if (!env || !el) return;
    if (!isOpen()) { scene3d(); return; }
    refresh();
  }
  function update() {
    if (!env) return;
    const c = env.current();
    const e = c ? c.entry : null;
    if (e !== entryOf) { entryOf = e; token++; sig3d = ''; others = []; }
    if (el) root.queueMicrotask(sync);
  }
  function init(o) {
    env = o;
    M3D.Extras.onChange(() => { if (el) sync(); });
    env.bu.onChange(() => {
      const s = new Set(env.bu._sel());
      if (s.size === selAtoms.size && [...s].every((i) => selAtoms.has(i))) return;
      selAtoms = s;
      if (isOpen()) paint();
    });
    if (root.MutationObserver) new root.MutationObserver(() => { if (el) { focus(); if (isOpen() && env.stage.dataset.view === '3d') paint(); } }).observe(env.stage, { attributes: true, attributeFilter: ['data-view'] });
  }

  M3D.IxDesigner = {
    init, create, open, close, toggle, update, cleanPrefs, setTool, align, isOpen, RANGE,
    solo: (on) => { if (el) setSolo(on); },
    get tool() { return tool; },
    /** Testler ve öbür ekranlar için: etkin çizimin sahnesi ve kaydı */
    state: () => ({ open: isOpen(), sheet: active(), scene: cur(), view: active() ? viewOf(active()) : null, show3d, others: others.length, stale: staleNow(), busy: busy > 0 }),
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.IxDesigner;
})(typeof window !== 'undefined' ? window : globalThis);
