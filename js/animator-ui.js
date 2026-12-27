/*
 * Animatör paneli: oynatma düğmeleri, zaman çizgisi (cetvel, renkli bantlar, sürüklenen anahtar kareler) ve efekt listesi.
 * Sunum belgeye bağlıdır (M3D.Extras), her değişiklik geçmişe yazılır; seçili efektin alanları Denetçi'de görünür.
 *
 *   M3D.AnimUI.init({ viewer, bu, current, title, toast, save, label, thumb, source, jobs, job, readJob })
 *   add() / pick(id) / effect(tür, { at, target }) / toggle() / demo() / exportDialog() / pathSources() / path(id)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const doc = root.document;
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const A = () => M3D.Animator;
  const ST = () => M3D.AnimStage;
  const KEY = 'molview.animator';
  const FX = 'application/x-molview-effect';
  const LEFT = 8;
  const ROW = 24;
  const ROW_CAM = 40;
  let opts = { size: 1, list: false, az: false, cats: [], autokey: true, camera: true };
  try { const o = JSON.parse(root.localStorage.getItem(KEY) || 'null'); if (o && typeof o === 'object') opts = { ...opts, size: [0, 1, 2].includes(o.size) ? o.size : 1, list: !!o.list, az: !!o.az, cats: Array.isArray(o.cats) ? o.cats.filter((c) => typeof c === 'string') : [], autokey: o.autokey !== false, camera: o.camera !== false }; } catch { /* bozuk kayıt */ }
  const keep = () => { try { root.localStorage.setItem(KEY, JSON.stringify(opts)); } catch { /* depolama kapalı */ } };

  let env = null;
  let box = null;
  let F = 1; // oynatma çizgisi (oynarken kesirli)
  let view = { from: -20, ppf: 3 };
  let fitted = false;
  let sel = null; // { id, key }
  let draft = null; // sürükleme sürerken gösterilen sunum
  let play = null;
  let q = '';
  const $ = (s) => box.querySelector(s);
  const h = (...a) => M3D.h(...a);
  const nf = (v, d = 3) => Number(v).toLocaleString(M3D.I18N && M3D.I18N.lang === 'en' ? 'en-US' : 'tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = {
    grid: '<path d="M4 4v16h16M4 9h11v11M9.500 20V4H20v11"/><circle cx="15" cy="9" r="1.800"/>', angle: '<path d="M4 19h16M4 19 15 5M11 10a7 7 0 0 1 4.500 9"/>', add: '<rect x="3.500" y="6" width="13" height="12" rx="1.500"/><path d="M19.500 12v7M16 15.500h7M3.500 9.500h13"/>',
    first: '<path d="M6 5v14M19 5.500 9.500 12 19 18.500z"/>', prev: '<path d="M16.500 5.500 7 12l9.500 6.500z"/>', back: '<path d="M18 4.500 6 12l12 7.500z" fill="currentColor"/>', play: '<path d="M6 4.500 18 12 6 19.500z" fill="currentColor"/>', stop: '<path d="M7 5v14M16 5v14" stroke-width="3.500"/>', next: '<path d="m7.500 5.500 9.500 6.500-9.500 6.500z"/>', last: '<path d="M18 5v14M5 5.500 14.500 12 5 18.500z"/>',
    out: '<rect x="3.500" y="6.500" width="12" height="11" rx="1.500"/><path d="m15.500 10.500 5-3v9l-5-3z"/>', fit: '<path d="M4 6v12M20 6v12M7 12h10M9.500 9 6.500 12l3 3M14.500 9l3 3-3 3"/>', zin: '<circle cx="10.500" cy="10.500" r="6"/><path d="m15 15 5 5M8 10.500h5M10.500 8v5"/>', zout: '<circle cx="10.500" cy="10.500" r="6"/><path d="m15 15 5 5M8 10.500h5"/>',
    gear: '<path d="M14.500 5.500a4.200 4.200 0 0 0-5 5.300L4 16.300 7.700 20l5.500-5.500a4.200 4.200 0 0 0 5.300-5l-2.600 2.600-2.900-.900-.900-2.900z"/>', az: '<path d="M4 11 7 4l3 7M5 9h4M4.500 14h5L4.500 20h5M16 4v15M12.500 16l3.500 3.500 3.500-3.500"/>', minus: '<path d="M6 12h12"/>', plus: '<path d="M6 12h12M12 6v12"/>', list: '<path d="M9 6.500h11M9 12h11M9 17.500h11"/><circle cx="5" cy="6.500" r="1"/><circle cx="5" cy="12" r="1"/><circle cx="5" cy="17.500" r="1"/>',
    vis: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>', asm: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><rect x="9" y="9" width="6" height="6"/>', move: '<path d="M12 3v18M3 12h18M9.500 5.500 12 3l2.500 2.500M9.500 18.500 12 21l2.500-2.500M5.500 9.500 3 12l2.500 2.500M18.500 9.500 21 12l-2.500 2.500"/>', path: '<path d="M4 18C8 4 13 22 20 6"/><circle cx="4" cy="18" r="1.800"/><circle cx="20" cy="6" r="1.800"/>', cam: '<rect x="3.500" y="6.500" width="12" height="11" rx="1.500"/><path d="m15.500 10.500 5-3v9l-5-3z"/>', pres: '<rect x="3.500" y="4.500" width="17" height="11" rx="1.200"/><path d="M12 15.500v3M8 20.500l4-2 4 2"/>',
  };
  const COLOR = { vis: '#1d9a6c', asm: '#6d5bd0', move: '#2f6fd6', path: '#0e8ea3', cam: '#e08a1e', pres: '#66758c' };

  /* ---------- efekt küçük resimleri ---------- */
  function glyph(type) {
    const mol = (x, y, k = 1, o = 1) => `<g transform="translate(${x} ${y}) scale(${k})" opacity="${o}"><path d="M-9 4 0-4 9 4" fill="none" stroke="#dfe7f1" stroke-width="3"/><circle cx="-9" cy="4" r="4.600" fill="#d9362b"/><circle cx="0" cy="-4" r="5.600" fill="#76808e"/><circle cx="9" cy="4" r="4.600" fill="#2f5fe0"/></g>`;
    const ar = (d, c = '#ffd36b') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>`;
    const cam = (x, y, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-8" y="-5" width="11" height="10" rx="1.500" fill="#ffb347"/><path d="m3-2 5-3v10l-5-3z" fill="#ffb347"/></g>`;
    const D = {
      appear: mol(14, 24, 0.8, 0.2) + mol(32, 24, 0.9, 0.55) + mol(50, 24), disappear: mol(14, 24) + mol(32, 24, 0.9, 0.5) + mol(50, 24, 0.8, 0.18),
      reveal: mol(32, 24, 1.3, 0.25) + '<circle cx="20.300" cy="29" r="6" fill="#d9362b"/><circle cx="32" cy="18.800" r="7.300" fill="#76808e"/>', conceal: mol(32, 24, 1.3, 0.25) + '<circle cx="43.700" cy="29" r="6" fill="#2f5fe0"/>',
      show: mol(44, 24, 1.1) + '<path d="M12 12v22" stroke="#ffd36b" stroke-width="2" stroke-dasharray="3 3"/>' + ar('M17 23h10M23 19l4 4-4 4'), hide: mol(20, 24, 1.1) + ar('M36 23h10M42 19l4 4-4 4') + '<path d="M52 12v22" stroke="#ffd36b" stroke-width="2" stroke-dasharray="3 3"/>',
      shown: mol(32, 22, 1.2) + ar('M12 38h40', '#54d6a0'), hidden: mol(32, 22, 1.2, 0.22) + ar('M12 38h40', '#ff8478'),
      flash: '<circle cx="32" cy="23" r="17" fill="#ffd54a" opacity=".55"/>' + mol(32, 24, 1.1) + ar('M32 2v4M32 40v4M12 23H8M56 23h-4M17 9l3 3M47 9l-3 3'), pulse: mol(32, 18, 1) + ar('M8 38h12l4-8 5 13 5-9 3 4h19', '#8fe3ff'),
      assemble: mol(32, 24, 0.9) + ar('M8 8l9 6M17 9v5h-5M56 8l-9 6M47 9v5h5M8 40l9-6M12 34h5v5M56 40l-9-6M52 34h-5v5'), disassemble: mol(32, 24, 0.9) + ar('M17 14 8 8M8 13V8h5M47 14l9-6M56 13V8h-5M17 34l-9 6M8 35v5h5M47 34l9 6M56 35v5h-5'),
      dock: '<path d="M36 6h20v36H36V32c8 0 8-16 0-16z" fill="#7f93ad"/>' + mol(17, 24, 0.75) + ar('M26 24h9M31 20l4 4-4 4'), undock: '<path d="M36 6h20v36H36V32c8 0 8-16 0-16z" fill="#7f93ad"/>' + mol(17, 24, 0.75) + ar('M35 24h-9M30 20l-4 4 4 4'),
      hold: mol(32, 22, 1.1) + '<rect x="25" y="32" width="14" height="10" rx="1.500" fill="#ffd36b"/><path d="M28 32v-3a4 4 0 0 1 8 0v3" fill="none" stroke="#ffd36b" stroke-width="2"/>', move: mol(17, 30, 0.8, 0.45) + mol(47, 17, 0.9) + ar('M24 24l12-6M32 16l5 1.500-2 5'),
      rock: mol(32, 26, 1.1) + ar('M14 14C24 4 40 4 50 14M14 8v6h6M50 8v6h-6'), rotate: mol(32, 24, 1) + ar('M14 24a18 15 0 1 1 5 11M14 33l5 2 2-6'), simulate: mol(32, 24, 1) + ar('M15 13q3-4 6 0M43 13q3-4 6 0M15 37q3 4 6 0M43 37q3 4 6 0M30 8q3-4 6 0', '#ff9d8a'),
      play: ar('M8 34C20 6 40 44 54 12', '#8fe3ff') + mol(42, 26, 0.75) + '<path d="m10 8 9 5-9 5z" fill="#ffd36b"/>', reverse: ar('M8 34C20 6 40 44 54 12', '#8fe3ff') + mol(20, 21, 0.75) + '<path d="m54 32-9 5 9 5z" fill="#ffd36b"/>', record: ar('M8 34C20 6 40 44 54 12', '#8fe3ff') + mol(32, 26, 0.7) + '<circle cx="14" cy="12" r="5" fill="#ff5a4d"/>',
      'cam-move': cam(14, 34) + cam(48, 14) + ar('M24 31c10-1 12-6 14-11M34 21l4-2 3 4'), 'cam-hold': cam(30, 24) + '<path d="M44 18v12M49 18v12" stroke="#ffd36b" stroke-width="3"/>', 'cam-orbit': mol(32, 22, 0.7) + '<ellipse cx="32" cy="24" rx="24" ry="13" fill="none" stroke="#ffd36b" stroke-width="2" stroke-dasharray="4 3"/>' + cam(12, 34, -30),
      'cam-zoom': mol(26, 21, 0.7) + '<circle cx="26" cy="21" r="14" fill="none" stroke="#ffb347" stroke-width="3"/><path d="m36 31 10 10" stroke="#ffb347" stroke-width="4" stroke-linecap="round"/>', 'cam-dolly': cam(14, 24) + mol(52, 24, 0.7) + ar('M24 24h14M33 19l5 5-5 5'), 'cam-truck': cam(32, 18) + ar('M10 36h44M15 31l-5 5 5 5M49 31l5 5-5 5'), 'cam-pedestal': cam(24, 24) + ar('M46 6v36M41 11l5-5 5 5M41 37l5 5 5-5'),
      'cam-look': cam(12, 34, -20) + mol(46, 18, 0.8) + ar('M22 29l12-6') + '<circle cx="46" cy="18" r="13" fill="none" stroke="#ffd36b" stroke-width="1.800" stroke-dasharray="3 3"/>', 'cam-follow': cam(14, 34) + mol(28, 14, 0.6, 0.45) + mol(48, 16, 0.75) + ar('M24 34h22M41 29l5 5-5 5'),
      background: '<path d="M0 0h64v48z" fill="#101a2b"/><path d="M0 0v48h64z" fill="#8dabc7"/>' + mol(32, 24, 1), pause: '<rect x="21" y="12" width="7" height="24" rx="1.500" fill="#ffd36b"/><rect x="36" y="12" width="7" height="24" rx="1.500" fill="#ffd36b"/>', stop: '<rect x="21" y="13" width="22" height="22" rx="2" fill="#ff8478"/>',
    };
    return `<svg viewBox="0 0 64 48" aria-hidden="true"><rect width="64" height="48" fill="#4d6786"/>${D[type] || mol(32, 24)}</svg>`;
  }

  /* ---------- sunumlar ---------- */
  const shows = () => M3D.Extras.get().shows;
  const saved = () => { const x = M3D.Extras.get(); return x.shows.find((s) => s.id === x.active) || x.shows[0] || null; };
  const cur = () => draft || saved();
  const item = () => { const s = cur(); return (s && sel && s.items.find((i) => i.id === sel.id)) || null; };
  const short = () => String(env.title() || '').split(' · ')[0];
  const need = () => { if (env.viewer.model && env.current()) return true; env.toast(T('Önce bir molekül açın.'), 'error'); return false; };
  function edit(fn, name, { merge = null } = {}) {
    const s = saved();
    if (!s) return;
    draft = null;
    M3D.Extras.change((x) => { x.shows = x.shows.map((y) => (y.id === s.id ? fn(y) : y)); }, null);
    if (name) M3D.History.push(name, 'anim', merge ? { merge } : undefined);
  }
  const editItem = (id, fn, name, o) => edit((s) => ({ ...s, items: s.items.map((i) => (i.id === id ? fn(i) : i)) }), name, o);
  function add(name = null) {
    if (!need() || full()) return null;
    const s = A().blank(name || `${T('Sunum')} ${shows().length + 1}`, viewNow());
    M3D.Extras.change((x) => { x.shows.push(s); x.active = s.id; }, `${T('Yeni sunum ekle')}: ${s.name}`, 'anim');
    sel = null;
    F = s.begin;
    fit();
    return s;
  }
  const full = () => { if (shows().length < M3D.Extras.MAX.shows) return false; env.toast(`${T('Bir belgede en çok bu kadar sunum olabilir')}: ${M3D.Extras.MAX.shows}`, 'error'); return true; };
  function pick(id) {
    if (!shows().some((s) => s.id === id)) return;
    stop();
    ST().close();
    M3D.Extras.change((x) => { x.active = id; }, null);
    sel = null;
    F = saved().begin;
    M3D.Panels.show('anim');
    fit();
  }
  const viewNow = () => env.viewer.v.getView().slice(0, 8);

  /* ---------- hedefler ---------- */
  const repName = (r) => T((A().REPS.find((x) => x[0] === r) || ['', ''])[1]);
  function targetNow() {
    const idx = env.bu._sel();
    const f = M3D.SceneTree && M3D.SceneTree.focus;
    if (f && f.kind === 'model' && f.overlay != null) { const o = env.viewer.overlays.find((x) => x.id === f.overlay); if (o) return { kind: 'overlay', atoms: null, id: o.id, rep: '', label: o.label || T('Ek yapı') }; }
    if (idx.length && idx.length < env.viewer.atoms.length) return { kind: 'atoms', atoms: idx.slice().sort((a, b) => a - b), id: null, rep: '', label: labelOf(idx) };
    return { kind: 'all', atoms: null, id: null, rep: '', label: short() };
  }
  function labelOf(idx) {
    const d = M3D.Selection.describe(env.viewer.atoms, idx);
    return d.text || `${d.n} ${T(d.unit)}`;
  }
  /** Hedef listesi: [değer, ad, hedef] */
  function targets() {
    const at = env.viewer.atoms;
    const S = M3D.Selection.index(at);
    const out = [['all', short(), { kind: 'all', atoms: null, id: null, label: short() }]];
    const push = (k, label, atoms) => { if (atoms.length) out.push([k, label, { kind: 'atoms', atoms, id: null, label }]); };
    const s = env.bu._sel();
    if (s.length) push('sel', `${T('Seçim')}: ${labelOf(s)}`, s.slice().sort((a, b) => a - b));
    if (S.chains.size > 1) for (const [c, x] of S.chains) push(`c${c}`, T(`Zincir ${c || '–'}`), (x.atoms || x).slice());
    for (const r of S.residues.values()) if (at[r.atoms[0]].hetflag && !/^(HOH|WAT|DOD)$/.test(r.resn) && out.length < 60) push(`l${r.chain}${r.resi}${r.resn}`, `${T('Ligand')} ${r.resn} ${r.resi}`, r.atoms.slice());
    if (S.comps.length > 1 && S.comps.length < 30 && !(env.viewer.info && env.viewer.info.isMacro)) S.comps.forEach((c, i) => push(`k${i}`, `${T('Bileşen')} ${i + 1}`, c.slice()));
    for (const g of M3D.Extras.get().groups) push(`g${g.id}`, `${T('Grup')}: ${g.name}`, g.atoms.slice());
    for (const o of env.viewer.overlays) out.push([`o${o.id}`, `${T('Ek yapı')}: ${o.label || ''}`, { kind: 'overlay', atoms: null, id: o.id, label: o.label || T('Ek yapı') }]);
    return out;
  }
  function nameOf(it) {
    const t = A().TYPES[it.type];
    if (it.name) return it.name;
    if (!it.target) return T(t.name);
    return `${it.target.label || short()}${it.target.rep ? ` (${repName(it.target.rep)})` : ''}: ${T(t.name)}`;
  }

  /* ---------- efekt ekleme ---------- */
  function effect(type, { at = null, target = null, params = null } = {}) {
    if (!need()) return null;
    const t = A().TYPES[type];
    if (!t) return null;
    if (!saved()) add();
    stop();
    M3D.Panels.show('anim');
    const s = saved();
    const f = at == null ? Math.round(F) : Math.round(at);
    const tg = t.target ? { rep: '', ...(target || targetNow()) } : null;
    if ((type === 'play' || type === 'reverse') && !pathList().length) { env.toast(T('Önce bir yol ekleyin: Animasyon sekmesi › Yol al.'), 'info'); return null; }
    const now = viewNow();
    const from = ST().active && ST().frame != null ? now : s.view || now;
    const it = A().make(type, s, f, tg, { view: now, from, params, thumb: t.cat === 'cam' && A().KEYED.has(type) ? env.thumb() : null });
    edit((x) => ({ ...x, view: x.view || now, items: x.items.concat([it]) }), `${T('Efekt ekle')}: ${nameOf(it)}`);
    select(it.id, null);
    if (!s.items.length) fit();
    if (type.startsWith('cam-') && s.items.every((i) => !i.type.startsWith('cam-'))) M3D.Workbench.message(T('Bitiş anahtarına tıklayıp görünümü çevirin: kamera o anahtara işlenir.'));
    scrollTo(it);
    return it;
  }
  const remove = (id) => { const s = saved(); const it = s && s.items.find((i) => i.id === id); if (!it) return; if (sel && sel.id === id) sel = null; edit((x) => ({ ...x, items: x.items.filter((i) => i.id !== id) }), `${T('Efekti sil')}: ${nameOf(it)}`); };
  function removeKey(id, k) {
    const it = saved().items.find((i) => i.id === id);
    if (!it || !A().MULTI.has(it.type) || it.keys.length <= 2) return remove(id);
    sel = { id, key: null };
    return editItem(id, (x) => ({ ...x, keys: x.keys.filter((_y, j) => j !== k) }), T('Anahtar kareyi sil'));
  }
  function addKey(id, f) {
    const s = saved();
    const it = s.items.find((i) => i.id === id);
    if (!it || !A().MULTI.has(it.type)) return;
    const a = A().act({ ...it }, f);
    const v = it.type === 'cam-move' ? (a && a.a ? M3D.ViewFx.mixView(a.a, a.b, a.t) : viewNow()) : a && a.a ? { t: [0, 1, 2].map((k) => a.a.t[k] + (a.b.t[k] - a.a.t[k]) * a.t), r: [0, 1, 2].map((k) => a.a.r[k] + (a.b.r[k] - a.a.r[k]) * a.t) } : { t: [0, 0, 0], r: [0, 0, 0] };
    const keys = it.keys.concat([{ f: Math.round(f), v }]).sort((x, y) => x.f - y.f);
    sel = { id, key: keys.findIndex((k) => k.f === Math.round(f)) };
    editItem(id, (x) => ({ ...x, keys }), T('Anahtar kare ekle'));
    goto(f);
  }
  function setView(id, k, name = 'Kamera anahtarını ayarla') {
    const v = viewNow();
    const p = env.thumb();
    editItem(id, (x) => ({ ...x, keys: x.keys.map((y, j) => (j === k ? { ...y, v, ...(p ? { p } : {}) } : y)) }), T(name), { merge: `kam-${id}-${k}` });
  }
  function dup(id) { const it = saved().items.find((i) => i.id === id); if (!it) return; const c = { ...it, id: A().uid('e'), keys: it.keys.map((k) => ({ ...k })), params: { ...it.params } }; edit((s) => { const l = s.items.slice(); l.splice(l.findIndex((i) => i.id === id) + 1, 0, c); return { ...s, items: l }; }, `${T('Efekti çoğalt')}: ${nameOf(it)}`); select(c.id, null); }
  function order(id, d) { edit((s) => { const l = s.items.slice(); const i = l.findIndex((x) => x.id === id); const j = Math.max(0, Math.min(l.length - 1, i + d)); const [x] = l.splice(i, 1); l.splice(j, 0, x); return { ...s, items: l }; }, T('Efekt sırasını değiştir')); }

  function select(id, key = null) {
    sel = id ? { id, key } : null;
    if (M3D.SceneTree && M3D.SceneTree.setFocus && id) M3D.SceneTree.setFocus(null);
    draw();
    M3D.Inspector.refresh();
  }

  /* ---------- oynatma ---------- */
  function show(f, o) {
    const s = cur();
    if (!s || !env.viewer.model) return;
    if (!ST().active && !ST().open(s)) return;
    ST().set(f, { free: !opts.camera || (o && o.free) });
  }
  function goto(f, o) {
    const s = cur();
    if (!s) return;
    F = f;
    if (s.items.some((i) => i.on !== false)) show(F, o); else if (ST().active) ST().close();
    head();
  }
  function stop() {
    if (!play) return;
    root.cancelAnimationFrame(play.raf);
    play = null;
    F = Math.round(F);
    head();
    if (M3D.Workbench) M3D.Workbench.sync();
  }
  function start(dir = 1) {
    const s = saved();
    if (!need() || !s) return;
    if (!s.items.length) { env.toast(T('Sunumda efekt yok: sağdaki listeden bir efekte çift tıklayın.'), 'info'); return; }
    if (dir > 0 && F >= s.end) F = s.begin;
    if (dir < 0 && F <= s.begin) F = s.end;
    F = Math.max(s.begin, Math.min(s.end, F));
    play = { dir, t: root.performance.now(), wait: 0, raf: 0, seen: new Set() };
    show(F);
    head();
    if (M3D.Workbench) M3D.Workbench.sync();
    play.raf = root.requestAnimationFrame(tick);
  }
  function tick(t) {
    if (!play) return;
    const s = saved();
    if (!s || !ST().active) { stop(); return; }
    let dt = Math.min(0.25, (t - play.t) / 1000);
    play.t = t;
    if (play.wait === Infinity) { play.raf = root.requestAnimationFrame(tick); return; }
    if (play.wait > 0) { play.wait -= dt; if (play.wait > 0) { play.raf = root.requestAnimationFrame(tick); return; } dt = -play.wait; play.wait = 0; }
    const f0 = F;
    let f1 = F + (play.dir * dt) / s.dt;
    const ev = A().flow(s, f0, f1);
    if (ev) { f1 = ev.f; }
    const [lo, hi] = [s.begin, s.end];
    let end = false;
    if (f1 >= hi && play.dir > 0) { if (s.mode === 'loop') f1 = lo + ((f1 - hi) % (hi - lo)); else if (s.mode === 'bounce') { f1 = hi; play.dir = -1; } else { f1 = hi; end = true; } } else if (f1 <= lo && play.dir < 0) { if (s.mode === 'loop') f1 = hi - ((lo - f1) % (hi - lo)); else if (s.mode === 'bounce') { f1 = lo; play.dir = 1; } else { f1 = lo; end = true; } }
    F = f1;
    ST().set(F, { free: !opts.camera });
    recordPaths(s, f0, f1);
    head();
    if (ev && ev.stop) end = true; else if (ev) { play.wait = ev.sec > 0 ? ev.sec : Infinity; if (!(ev.sec > 0)) M3D.Workbench.message(T('Duraklatıldı: sürdürmek için Boşluk.')); }
    if (end) { stop(); return; }
    play.raf = root.requestAnimationFrame(tick);
  }
  function toggle() {
    if (play && play.wait === Infinity) { play.wait = 0; return; }
    if (play) stop(); else start(1);
  }
  /** Yol kaydet: oynatma aralığın sonunu geçince hareket belgeye yol olarak yazılır (aynı efekt aynı yolu yeniler). */
  function recordPaths(s, f0, f1) {
    for (const it of s.items) if (it.type === 'record' && it.on !== false && !play.seen.has(it.id) && f1 >= f0 && f0 < it.keys[1].f && f1 >= it.keys[1].f) { play.seen.add(it.id); record(it.id); }
  }
  function record(id) {
    const s = saved();
    const it = s.items.find((i) => i.id === id);
    if (!it || it.target.kind === 'overlay') return;
    if (env.viewer.atoms.length > 5000) { env.toast(T('Yol en çok 5000 atomlu yapılarda kaydedilir.'), 'error'); return; }
    const frames = ST().sample(s, it, 300);
    const had = M3D.Extras.get().paths.some((p) => p.id === `kayit-${id}`);
    M3D.Extras.change((x) => { const p = { id: `kayit-${id}`, name: `${T('Kaydedilen yol')}: ${s.name}`, frames }; x.paths = x.paths.filter((y) => y.id !== p.id).concat([p]); }, had ? null : T('Yol kaydet'), 'doc');
    M3D.Workbench.message(`${T('Yol saklandı')}: ${frames.length} ${T('kare')}`);
  }

  /* ---------- yollar ---------- */
  const confPath = () => { const c = M3D.Extras.get().confs.filter((x) => x.xyz.length === env.viewer.atoms.length * 3); return c.length > 1 ? { id: 'confs', name: T('Saklanan konformasyonlar'), frames: c.map((x) => x.xyz) } : null; };
  function path(id) {
    if (id === 'confs' || (!id && !M3D.Extras.get().paths.length)) return confPath();
    return M3D.Extras.get().paths.find((p) => p.id === id) || null;
  }
  const pathList = () => [...M3D.Extras.get().paths.map((p) => [p.id, p.name]), ...(confPath() ? [['confs', T('Saklanan konformasyonlar')]] : [])];
  function savePath(name, frames) {
    const n = env.viewer.atoms.length * 3;
    const ok = frames.filter((f) => f.length === n);
    if (ok.length < 2) { env.toast(T('Yoldaki atom sayısı açık yapıyla uyuşmuyor.'), 'error'); return null; }
    const id = M3D.Extras.uid('y');
    M3D.Extras.change((x) => { x.paths.push({ id, name, frames: ok }); }, `${T('Yol ekle')}: ${name}`, 'doc');
    M3D.Workbench.message(`${T('Yol eklendi')}: ${name}, ${ok.length} ${T('kare')}`);
    if (M3D.SceneTree) M3D.SceneTree.render();
    return id;
  }
  function pathSources() {
    const out = [];
    const c = confPath();
    out.push({ name: `${T('Saklanan konformasyonlar')}${c ? ` (${c.frames.length})` : ''}`, off: !c, run: () => savePath(T('Konformasyonlar'), c.frames) });
    const src = env.source();
    const m = src ? framesOf(src.format, src.text) : [];
    out.push({ name: `${T('Dosyadaki öbür modeller')}${m.length > 1 ? ` (${m.length})` : ''}`, off: m.length < 2, run: () => savePath(T('Dosyadaki modeller'), m) });
    out.push({ name: T('Yörünge dosyası…'), off: !env.viewer.model, run: pickFile });
    for (const j of jobs) out.push({ name: `${T('Hesap')}: ${j.title || j.formula || j.id}`, off: !env.viewer.model, run: () => jobPath(j) });
    loadJobs();
    return out;
  }
  /** Biten hesaplar: menü bir öncekinin listesiyle hemen açılır, liste arkada tazelenir. */
  const JOB = /(^|[^a-z])(opt|optfreq|ts|irc|neb|md|scan|conf)/;
  let jobs = [];
  async function loadJobs() { try { jobs = (await env.jobs()).filter((j) => j.status === 'done' && JOB.test(String(j.jobType || ''))).sort((a, b) => String(b.finishedAt || '').localeCompare(String(a.finishedAt || ''))).slice(0, 8); } catch { jobs = []; } }
  async function jobPath(j) {
    try {
      const r = await env.job(j.id);
      const names = [];
      const walk = (o, d) => { if (!o || typeof o !== 'object' || d > 7) return; for (const [k, v] of Object.entries(o)) { if (k === 'trajectory' && typeof v === 'string' && v) names.push(v); else if (typeof v === 'object') walk(v, d + 1); } };
      walk(r && r.state, 0);
      if (!names.length) throw new Error(T('Bu hesapta yörünge yok.'));
      savePath(j.title || j.formula || T('Hesap'), parseXyz(await env.readJob(j.id, names[0])));
    } catch (e) { env.toast(String((e && e.message) || e), 'error'); }
  }
  function pickFile() {
    const i = h('input', { type: 'file', accept: '.xyz,.pdb,.ent,.sdf,.mol' });
    i.addEventListener('change', async () => {
      const f = i.files && i.files[0];
      if (!f) return;
      const fr = framesOf(f.name.split('.').pop().toLowerCase(), await f.text());
      if (fr.length < 2) env.toast(T('Dosyada yörünge bulunamadı.'), 'error'); else savePath(f.name.replace(/\.[^.]+$/, ''), fr);
    });
    i.click();
  }
  /** Çok modelli metinden kareler: XYZ, PDB (MODEL) ve SDF. */
  function framesOf(format, text) {
    if (format === 'xyz') return parseXyz(text);
    if (format === 'pdb' || format === 'ent') return String(text).split(/^ENDMDL.*$/m).map((b) => { const f = []; for (const l of b.split(/\r?\n/)) if (/^(ATOM  |HETATM)/.test(l)) f.push(+l.slice(30, 38), +l.slice(38, 46), +l.slice(46, 54)); return f; }).filter((f) => f.length && f.every(Number.isFinite));
    if (format === 'sdf' || format === 'mol') return String(text).split(/^\$\$\$\$.*$/m).map((b) => { const L = b.replace(/^\r?\n/, '').split(/\r?\n/); const n = parseInt((L[3] || '').slice(0, 3), 10); const f = []; for (let k = 0; k < n && L[4 + k]; k++) f.push(+L[4 + k].slice(0, 10), +L[4 + k].slice(10, 20), +L[4 + k].slice(20, 30)); return f; }).filter((f) => f.length && f.every(Number.isFinite));
    return [];
  }
  function parseXyz(t) {
    const L = String(t).split(/\r?\n/);
    const out = [];
    for (let i = 0; i < L.length;) {
      const n = parseInt(L[i], 10);
      if (!(n > 0) || i + 2 + n > L.length) { i++; continue; }
      const f = [];
      for (let k = 0; k < n; k++) { const p = L[i + 2 + k].trim().split(/\s+/); f.push(+p[1], +p[2], +p[3]); }
      if (f.every(Number.isFinite)) out.push(f);
      i += n + 2;
    }
    return out;
  }

  /* ---------- örnek sunum ---------- */
  function demo() {
    if (!need() || full()) return;
    const macro = env.viewer.info && env.viewer.info.isMacro;
    const s = A().blank(T('Örnek sunum'), viewNow());
    const title = short();
    const all = (rep = '') => ({ kind: 'all', atoms: null, id: null, rep, label: title });
    const mk = (type, f, tg, keys, params = {}) => { const it = A().make(type, s, f, tg, { view: s.view, from: s.view, params }); if (keys) it.keys = it.keys.map((k, i) => ({ ...k, f: keys[i] })); s.items.push(it); };
    if (macro) {
      mk('cam-orbit', 1, null, [1, 180]);
      mk('appear', 1, all('cartoon'), [-10, 1, 50, 190]);
      mk('conceal', 1, all(), [-10, 30, 110, 190], { order: 'index' });
      mk('appear', 60, all('stick'), [-10, 60, 110, 190]);
      mk('appear', 110, all('spacefill'), [-10, 120, 170, 190]);
    } else {
      mk('cam-orbit', 1, null, [1, 180]);
      mk('assemble', 1, all(), [1, 70], { unit: 'atom', dist: 9 });
      mk('appear', 90, all('spacefill'), [-10, 90, 120, 190]);
      mk('disappear', 140, all('spacefill'), [140, 140, 170, 190]);
      mk('flash', 74, all(), [72, 78, 84, 96]);
    }
    M3D.Extras.change((x) => { x.shows.push(s); x.active = s.id; }, `${T('Yeni sunum ekle')}: ${s.name}`, 'anim');
    sel = null;
    F = 1;
    M3D.Panels.show('anim');
    fit();
    start(1);
  }

  /* ---------- dışa aktarma ---------- */
  let dlg = null;
  function exportDialog() {
    const s = saved();
    if (!need()) return;
    if (!s || !s.items.length) { env.toast(T('Sunumda efekt yok: sağdaki listeden bir efekte çift tıklayın.'), 'info'); return; }
    stop();
    if (dlg) dlg.remove();
    const types = (M3D.GIF.videoTypes ? M3D.GIF.videoTypes() : []).map((t) => [t, `${t.toUpperCase()} video`]);
    const field = (label, n) => h('label', { class: 'pa-field' }, label, n);
    const selct = (name, list, def) => h('select', { name }, ...list.map(([v, t]) => h('option', { value: v, text: t, prop: { selected: v === def } })));
    const sec = (s.end - s.begin) * s.dt;
    dlg = h('dialog', { id: 'anim-export', class: 'mini-dialog', 'aria-labelledby': 'anim-export-t', 'data-noi18n': true });
    const fm = h('form', { method: 'dialog' }, h('div', { class: 'mini-head' }, h('h2', { id: 'anim-export-t', text: T('Sunumu dışa aktar') }), h('button', { type: 'button', class: 'icon-btn small', 'aria-label': T('Kapat'), text: '✕', onclick: () => dlg.close() })),
      h('div', { class: 'mini-grid' },
        field(T('Biçim'), selct('format', [...types, ['gif', T('GIF (rapora eklenebilir)')], ['png', T('PNG kareleri (ZIP)')]], types.length ? types[0][0] : 'gif')),
        field(T('Kare hızı'), selct('fps', [['12', '12'], ['25', '25'], ['30', '30'], ['60', '60']].map(([a, b]) => [a, `${b} ${T('kare/s')}`]), types.length ? '30' : '12')),
        field(T('Genişlik (piksel)'), selct('width', ['480', '640', '960', '1280', '1920'].map((x) => [x, x]), types.length ? '1280' : '480')),
        field(T('Süre (saniye)'), h('input', { name: 'sec', type: 'number', min: '0.2', max: '120', step: '0.1', value: String(Number(sec.toFixed(2))) })),
        field(T('Filigran (sağ altta yazı)'), h('input', { name: 'mark', type: 'text', maxlength: '80', value: s.watermark })),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'bounce', prop: { checked: s.mode === 'bounce' } }), ` ${T('Sona gelince geri sar')}`)),
      h('p', { class: 'pa-note', 'data-info': true }), h('progress', { max: '1', value: '0', hidden: true }),
      h('div', { class: 'mini-foot' }, h('button', { type: 'button', class: 'btn ghost', 'data-stop': true, text: T('Vazgeç'), onclick: () => { if (busy) halt = true; else dlg.close(); } }), h('button', { type: 'button', class: 'btn primary', 'data-go': true, text: T('Kaydet'), onclick: () => go() })));
    dlg.append(fm);
    doc.body.append(dlg);
    const f = fm.elements;
    let busy = false;
    let halt = false;
    const list = () => {
      const fps = Number(f.fps.value);
      const n = Math.max(2, Math.min(1800, Math.round(Math.max(0.2, Math.min(120, Number(f.sec.value) || sec)) * fps)));
      const l = Array.from({ length: n }, (_, i) => s.begin + ((s.end - s.begin) * i) / (n - 1));
      return { fps, l: f.bounce.checked ? l.concat(l.slice(1, -1).reverse()) : l };
    };
    const info = () => { const p = list(); fm.querySelector('[data-info]').textContent = `${p.l.length} ${T('kare')} · ${nf(p.l.length / p.fps, 1)} s`; };
    fm.addEventListener('input', info);
    f.format.addEventListener('change', () => { if (f.format.value === 'gif') { f.fps.value = '12'; f.width.value = '480'; } else { f.fps.value = '30'; f.width.value = '1280'; } info(); });
    info();
    const mark = (g, w, hh, text) => { if (!text) return; const px = Math.max(12, Math.round(w / 56)); g.font = `600 ${px}px 'IBM Plex Sans', sans-serif`; g.textAlign = 'right'; g.textBaseline = 'bottom'; g.lineWidth = px / 6; g.strokeStyle = 'rgb(255 255 255 / 0.75)'; g.fillStyle = 'rgb(20 32 52 / 0.85)'; g.strokeText(text, w - px, hh - px * 0.8); g.fillText(text, w - px, hh - px * 0.8); };
    const shot = (fr, W, text) => {
      ST().set(fr);
      const src = env.viewer.v.getCanvas();
      const { canvas } = env.viewer.capture({ copy: true, scale: Math.max(1, W / src.width) });
      const c = doc.createElement('canvas');
      c.width = W - (W % 2);
      const hh = Math.round((canvas.height * c.width) / canvas.width);
      c.height = hh - (hh % 2);
      const g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingQuality = 'high';
      g.drawImage(canvas, 0, 0, c.width, c.height);
      mark(g, c.width, c.height, text);
      return c;
    };
    async function go() {
      const p = list();
      const W = Number(f.width.value);
      const type = f.format.value;
      const text = f.mark.value.trim();
      if (text !== s.watermark) edit((x) => ({ ...x, watermark: text }), null);
      const name = `${env.label()}-${s.name}`.replace(/[^\p{L}\p{N}_-]+/gu, '-');
      const bar = fm.querySelector('progress');
      busy = true;
      halt = false;
      for (const e of fm.elements) if (!e.matches('[data-stop], .icon-btn')) e.disabled = true;
      bar.hidden = false;
      const was = opts.camera;
      const pause = () => new Promise((r) => setTimeout(r, 0));
      let out = null;
      try {
        ST().open(saved());
        if (type === 'gif' || type === 'png') {
          const shots = [];
          const files = [];
          for (let i = 0; i < p.l.length && !halt && dlg.open; i++) {
            const c = shot(p.l[i], W, text);
            if (type === 'gif') shots.push({ width: c.width, height: c.height, delay: 1000 / p.fps, data: c.getContext('2d').getImageData(0, 0, c.width, c.height).data });
            else { const b = await new Promise((r) => c.toBlob(r, 'image/png')); files.push([`${name}-${String(i + 1).padStart(4, '0')}.png`, new Uint8Array(await b.arrayBuffer())]); }
            bar.value = (i + 1) / p.l.length;
            if (i % 3 === 0) await pause();
          }
          if (!halt && dlg.open) out = type === 'gif' ? { name: `${name}.gif`, ext: 'gif', filter: T('GIF animasyonu'), bytes: M3D.GIF.encode(shots, { loop: 0, maxColors: 256, background: [255, 255, 255] }) } : { name: `${name}.zip`, ext: 'zip', filter: 'ZIP', bytes: M3D.Docx.zip(files) };
        } else {
          const first = shot(p.l[0], W, text);
          const c = doc.createElement('canvas');
          c.width = first.width;
          c.height = first.height;
          const g = c.getContext('2d');
          const blob = await M3D.GIF.recordVideo(c, { type, fps: p.fps, frames: p.l.length, bitrate: Math.max(4e6, c.width * c.height * 6), draw: (i) => { if (halt || !dlg.open) throw new Error('durduruldu'); g.drawImage(shot(p.l[i], W, text), 0, 0); bar.value = (i + 1) / p.l.length; } });
          out = { name: `${name}.${type}`, ext: type, filter: `${type.toUpperCase()} video`, bytes: new Uint8Array(await blob.arrayBuffer()) };
        }
      } catch (e) { if (!halt && dlg.open) env.toast(`${T('Kayıt yapılamadı')}: ${e.message}`, 'error'); }
      opts.camera = was;
      busy = false;
      ST().close();
      for (const e of fm.elements) e.disabled = false;
      bar.hidden = true;
      if (out) { dlg.close(); await env.save(out); }
    }
    dlg.addEventListener('close', () => { halt = true; });
    dlg.showModal();
  }

  /* ---------- zaman çizgisi ---------- */
  const X = (f) => LEFT + (f - view.from) * view.ppf;
  const frameAt = (x) => view.from + (x - LEFT) / view.ppf;
  const tl = () => $('.an-tl');
  const width = () => Math.max(60, tl().clientWidth);
  function extent(s) { let a = s.begin; let b = s.end; for (const i of s.items) for (const k of i.keys) { a = Math.min(a, k.f); b = Math.max(b, k.f); } return [a, b]; }
  function fit() {
    const s = cur();
    if (!s || !box) { draw(); return; }
    const [a, b] = extent(s);
    const pad = Math.max(4, (b - a) * 0.05);
    view.ppf = Math.max(0.05, Math.min(40, (width() - 2 * LEFT) / (b - a + 2 * pad)));
    view.from = a - pad;
    draw();
  }
  function zoom(k, x = width() / 2) { const f = frameAt(x); view.ppf = Math.max(0.05, Math.min(60, view.ppf * k)); view.from = f - (x - LEFT) / view.ppf; draw(); }
  const nice = (min) => { const p = 10 ** Math.floor(Math.log10(min)); return [1, 2, 5, 10].map((m) => m * p).find((v) => v >= min) || 10 * p; };
  const rowH = (it) => (A().KEYED.has(it.type) && it.type.startsWith('cam') && it.keys.some((k) => k.p) ? ROW_CAM : ROW);
  /** Bandın rengi: gizli kırmızı, görünür yeşil; aradaki geçiş renk geçişiyle görünür. */
  function band(it) {
    const k = it.keys.map((x) => x.f);
    const [a, b] = [k[0], k[k.length - 1]];
    const R = '#d2473c';
    const G = '#2c9e63';
    const at = (f) => `${b > a ? (((f - a) / (b - a)) * 100).toFixed(2) : 0}%`;
    const S = { appear: [[R, k[0]], [R, k[1]], [G, k[2]], [G, k[3]]], reveal: [[R, k[0]], [R, k[1]], [G, k[2]], [G, k[3]]], disappear: [[G, k[0]], [G, k[1]], [R, k[2]], [R, k[3]]], conceal: [[G, k[0]], [G, k[1]], [R, k[2]], [R, k[3]]], show: [[R, k[0]], [R, k[1]], [G, k[1]], [G, k[2]]], hide: [[G, k[0]], [G, k[1]], [R, k[1]], [R, k[2]]], shown: [[G, a], [G, b]], hidden: [[R, a], [R, b]], pulse: [[G, k[0]], [R, k[1]], [G, k[2]], [R, k[3]], [G, k[4]]], flash: [[G, k[0]], ['#e8b520', k[1]], ['#e8b520', k[2]], [G, k[3]]] }[it.type];
    if (S) return `linear-gradient(90deg, ${S.map(([c, f]) => `${c} ${at(f)}`).join(', ')})`;
    if (it.type === 'background') return `linear-gradient(90deg, ${it.params.from}, ${it.params.to})`;
    return COLOR[A().TYPES[it.type].cat];
  }
  const keyColor = (it, j) => { const n = it.keys.length; const v = { appear: [0, 0, 1, 1], reveal: [0, 0, 1, 1], disappear: [1, 1, 0, 0], conceal: [1, 1, 0, 0], show: [0, 1, 1], hide: [1, 0, 0], shown: [1, 1], hidden: [0, 0], pulse: [1, 0, 1, 0, 1], flash: [1, 2, 2, 1] }[it.type]; return v && n === v.length ? ['#d2473c', '#2c9e63', '#e8b520'][v[j]] : COLOR[A().TYPES[it.type].cat]; };

  function ruler() {
    const s = cur();
    const W = width();
    const step = nice(56 / view.ppf);
    const sub = step / (String(step / 5).length > 5 ? 2 : 5);
    let t = '';
    for (let f = Math.ceil(view.from / sub) * sub; X(f) < W; f += sub) {
      const x = X(f).toFixed(1);
      const main = Math.abs(f / step - Math.round(f / step)) < 1e-6;
      t += `<path d="M${x} ${main ? 11 : 16}V22"/>${main ? `<text x="${x}" y="9">${Math.round(f * 100) / 100}</text>` : ''}`;
    }
    const rng = s ? `<rect x="${X(s.begin).toFixed(1)}" y="0" width="${((s.end - s.begin) * view.ppf).toFixed(1)}" height="22" class="an-range"/>` : '';
    $('.an-ruler').innerHTML = `<svg width="${W}" height="22" aria-hidden="true">${rng}${t}</svg><i class="an-bub" id="an-bub"></i>`;
  }
  function draw() {
    if (!box || !box.querySelector('.an-tl')) return;
    const s = cur();
    const on = !!s;
    doc.getElementById('anim-title').textContent = s ? `${T('Animatör')} - ${s.name}` : T('Animatör');
    const S = $('#an-show');
    S.replaceChildren(...(shows().length ? shows().map((x) => h('option', { value: x.id, text: x.name, prop: { selected: s && x.id === s.id } })) : [h('option', { value: '', text: T('Sunum yok') })]));
    S.disabled = !on;
    for (const id of ['an-mode', 'an-first', 'an-prev', 'an-back', 'an-play', 'an-next', 'an-last', 'an-frame', 'an-dt', 'an-export', 'an-fit', 'an-zin', 'an-zout', 'an-begin', 'an-end', 'an-opts']) $(`#${id}`).disabled = !on;
    if (s) { $('#an-mode').value = s.mode; for (const [id, v] of [['an-dt', s.dt], ['an-begin', s.begin], ['an-end', s.end]]) if (doc.activeElement !== $(`#${id}`)) $(`#${id}`).value = String(v); }
    $('#an-grid').value = String(M3D.Snap.grid);
    $('#an-angle').value = String(M3D.Snap.angle);
    ruler();
    const rows = $('.an-rows');
    const top = rows.scrollTop;
    const W = width();
    const step = nice(56 / view.ppf);
    rows.style.setProperty('--g0', `${X(Math.ceil(view.from / step) * step)}px`);
    rows.style.setProperty('--g', `${step * view.ppf}px`);
    if (!on || !s.items.length) {
      rows.replaceChildren(h('p', { class: 'dk-empty an-empty', text: T(env.viewer.model ? 'Sağdaki listeden bir efekte çift tıklayın ya da efekti buraya sürükleyin. Seçim varsa efekt yalnız seçili atomlara uygulanır.' : 'Sunum hazırlamak için bir molekül açın.') }));
      head();
      return;
    }
    let y = 2;
    const els = [];
    for (const it of s.items) {
      const H = rowH(it);
      const k = it.keys;
      const x0 = X(k[0].f);
      const x1 = X(k[k.length - 1].f);
      const me = sel && sel.id === it.id;
      const row = h('div', { class: `an-row${me ? ' at' : ''}${it.on === false ? ' off' : ''}`, role: 'option', 'aria-selected': String(!!me), 'aria-label': `${nameOf(it)}, ${T('kare')} ${k[0].f}–${k[k.length - 1].f}`, 'data-id': it.id, style: `top:${y}px;height:${H}px` },
        h('div', { class: 'an-band', style: `left:${x0.toFixed(1)}px;width:${Math.max(3, x1 - x0).toFixed(1)}px;background:${band(it)}` }),
        H === ROW_CAM ? k.map((q1, j) => (q1.p ? h('img', { class: 'an-thumb', alt: '', src: q1.p, draggable: 'false', style: `left:${(X(q1.f) + (j === k.length - 1 && j ? -50 : 8)).toFixed(1)}px` }) : null)) : null,
        labelEl(nameOf(it), k.map((q1) => X(q1.f)), H === ROW_CAM ? k.map((q1) => !!q1.p) : [], W),
        k.map((q1, j) => h('i', { class: `an-key${me && sel.key === j ? ' at' : ''}`, 'data-key': j, title: `${T(A().TYPES[it.type].keys[Math.min(j, A().TYPES[it.type].keys.length - 1)])}: ${q1.f}`, style: `left:${X(q1.f).toFixed(1)}px;--kc:${keyColor(it, j)}` })));
      els.push(row);
      y += H + 2;
    }
    rows.replaceChildren(h('div', { class: 'an-space', style: `height:${y + 10}px` }, ...els, h('i', { class: 'an-line' })));
    rows.scrollTop = top;
    hbar();
    head();
  }
  /** Efektin adı: iki anahtar arasında yer varsa bandın üstünde, yoksa bandın sağında ya da solunda; anahtarların üstüne binmez. */
  let pen = null;
  function labelEl(text, x, pics, W) {
    if (!pen) { pen = doc.createElement('canvas').getContext('2d'); pen.font = '11.5px "IBM Plex Sans", sans-serif'; }
    const w = Math.min(230, pen.measureText(text).width + 16);
    const n = x.length;
    let big = [0, 0];
    for (let i = 0; i < n - 1; i++) {
      const a = Math.max(x[i] + 9 + (pics[i] && i < n - 1 ? 46 : 0), 4);
      const b = Math.min(x[i + 1] - 9 - (pics[n - 1] && i === n - 2 ? 46 : 0), W - 4);
      if (b - a >= w) return h('span', { class: 'an-label', text, style: `left:${a.toFixed(1)}px;max-width:230px` });
      if (b - a > big[1]) big = [a, b - a];
    }
    if (big[1] >= 90) return h('span', { class: 'an-label', text, style: `left:${big[0].toFixed(1)}px;max-width:${big[1].toFixed(0)}px` });
    const right = Math.max(x[n - 1] + 9, 4);
    if (right + w < W || x[0] - 9 < w) return h('span', { class: 'an-label out', text, style: `left:${Math.min(right, W - 40).toFixed(1)}px;max-width:${Math.max(36, W - right - 4).toFixed(0)}px` });
    return h('span', { class: 'an-label out', text, style: `left:${(x[0] - 9 - w).toFixed(1)}px` });
  }
  function hbar() {
    const s = cur();
    const [a, b] = extent(s);
    const W = width();
    const lo = Math.min(a - 20, view.from);
    const hi = Math.max(b + 20, frameAt(W));
    const t = $('.an-hb i');
    t.style.left = `${((view.from - lo) / (hi - lo)) * 100}%`;
    t.style.width = `${Math.max(4, ((frameAt(W) - view.from) / (hi - lo)) * 100)}%`;
    t._r = hi - lo;
  }
  /** Oynatma çizgisi, kare kutusu ve düğmeler (oynarken her karede yalnız bunlar değişir). */
  function head() {
    if (!box) return;
    const s = cur();
    const b = $('#an-bub');
    const f = Math.round(F);
    if (b) { b.hidden = !s; b.textContent = String(f); b.style.left = `${X(F).toFixed(1)}px`; }
    const l = $('.an-line');
    if (l) l.style.left = `${X(F).toFixed(1)}px`;
    const n = $('#an-frame');
    if (n && doc.activeElement !== n) n.value = s ? String(f) : '';
    const p = $('#an-play');
    const pb = $('#an-back');
    const st = play ? play.dir : 0;
    if (p.dataset.s !== String(st)) { p.dataset.s = String(st); p.innerHTML = svg(st > 0 ? I.stop : I.play); pb.innerHTML = svg(st < 0 ? I.stop : I.back); p.setAttribute('aria-pressed', String(st > 0)); pb.setAttribute('aria-pressed', String(st < 0)); }
    box.classList.toggle('playing', !!play);
    const c = doc.getElementById('anim-chip');
    if (c) { c.hidden = !ST().active; if (!c.hidden) c.querySelector('span').textContent = `${T('Sunum')}: ${s ? s.name : ''} · ${T('Kare')} ${f}`; }
  }
  function scrollTo(it) { const r = $(`.an-row[data-id="${it.id}"]`); if (r) r.scrollIntoView({ block: 'nearest' }); }

  /* ---------- fare ve klavye ---------- */
  const snap = (f) => Math.round(f);
  function drag(e, move, up) {
    const mv = (ev) => move(ev);
    const end = (ev) => { root.removeEventListener('pointermove', mv); root.removeEventListener('pointerup', end); root.removeEventListener('pointercancel', end); up(ev); };
    root.addEventListener('pointermove', mv);
    root.addEventListener('pointerup', end);
    root.addEventListener('pointercancel', end);
    e.preventDefault();
  }
  const xIn = (e) => e.clientX - tl().getBoundingClientRect().left;
  function onRuler(e) {
    if (e.button || !cur()) return;
    stop();
    const go = (ev) => goto(snap(frameAt(xIn(ev))));
    go(e);
    drag(e, go, () => {});
  }
  function onRows(e) {
    const row = e.target.closest('.an-row');
    $('.an-rows').focus({ preventScroll: true });
    if (e.button === 1 || (e.button === 0 && !row)) { // boşluk: zaman çizgisini kaydırır
      const x0 = e.clientX;
      const f0 = view.from;
      let moved = false;
      drag(e, (ev) => { moved = moved || Math.abs(ev.clientX - x0) > 3; view.from = f0 - (ev.clientX - x0) / view.ppf; draw(); }, () => { if (!moved && e.button === 0) select(null); });
      return;
    }
    if (e.button !== 0 || !row) return;
    const id = row.dataset.id;
    const kEl = e.target.closest('.an-key');
    const key = kEl ? Number(kEl.dataset.key) : null;
    select(id, key);
    const s = saved();
    const it = s.items.find((i) => i.id === id);
    const x0 = e.clientX;
    let next = null;
    drag(e, (ev) => {
      const d = (ev.clientX - x0) / view.ppf;
      if (!next && Math.abs(ev.clientX - x0) < 3) return;
      next = key == null ? A().shift(it, d) : A().setKey(it, key, it.keys[key].f + d);
      draft = { ...s, items: s.items.map((i) => (i.id === id ? next : i)) };
      draw();
      if (ST().active) { ST().refresh(draft); }
    }, () => {
      draft = null;
      if (next && JSON.stringify(next.keys.map((k) => k.f)) !== JSON.stringify(it.keys.map((k) => k.f))) { editItem(id, () => next, key == null ? T('Efekti taşı') : T('Anahtar kareyi taşı')); if (key != null) goto(next.keys[key].f); } else { if (key != null && !next) goto(it.keys[key].f); draw(); }
    });
  }
  function onMenu(e) {
    e.preventDefault();
    const row = e.target.closest('.an-row');
    const f = Math.round(frameAt(xIn(e)));
    if (!cur()) return;
    if (!row) {
      M3D.ctxMenu(e.clientX, e.clientY, [{ label: T('Başlangıcı buraya al'), run: () => bounds({ begin: f }) }, { label: T('Bitişi buraya al'), run: () => bounds({ end: f }) }, { sep: true }, { label: T('Tümünü sığdır'), run: fit }, { label: T('Sunumu dışa aktar…'), run: exportDialog }]);
      return;
    }
    const id = row.dataset.id;
    const kEl = e.target.closest('.an-key');
    const key = kEl ? Number(kEl.dataset.key) : null;
    select(id, key);
    const it = saved().items.find((i) => i.id === id);
    const cam = A().KEYED.has(it.type) && it.type.startsWith('cam');
    M3D.ctxMenu(e.clientX, e.clientY, [
      { head: nameOf(it) },
      key != null ? { label: T('Bu kareye git'), run: () => goto(it.keys[key].f) } : null,
      cam && key != null && it.keys[key].v !== undefined ? { label: T('Şu anki görünümü bu anahtara yaz'), run: () => setView(id, key) } : null,
      A().MULTI.has(it.type) ? { label: `${T('Anahtar kare ekle')}: ${f}`, disabled: it.keys.some((k) => k.f === f) || f < it.keys[0].f || f > it.keys[it.keys.length - 1].f, run: () => addKey(id, f) } : null,
      A().MULTI.has(it.type) && key != null && it.keys.length > 2 ? { label: T('Anahtar kareyi sil'), run: () => removeKey(id, key) } : null,
      { sep: true },
      { label: T('Etkin'), checked: it.on !== false, run: () => editItem(id, (x) => ({ ...x, on: x.on === false }), `${T(it.on === false ? 'Efekti aç' : 'Efekti kapat')}: ${nameOf(it)}`) },
      it.target ? { label: T('Hedefi seç'), run: () => { ST().close(); M3D.Selection.set(it.target.atoms || env.viewer.atoms.map((_a, i) => i)); } } : null,
      { label: T('Çoğalt'), key: 'Ctrl+D', run: () => dup(id) },
      { label: T('Yukarı taşı'), key: 'Alt+↑', run: () => order(id, -1) }, { label: T('Aşağı taşı'), key: 'Alt+↓', run: () => order(id, 1) },
      { sep: true }, { label: T('Sil'), key: 'Del', run: () => remove(id) },
    ]);
  }
  function onWheel(e) {
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.18 : 1 / 1.18, xIn(e)); } else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); view.from += (e.deltaX || e.deltaY) / view.ppf; draw(); }
  }
  function onKey(e) {
    const s = cur();
    if (!s || e.target.matches('input, select, textarea')) return;
    const it = item();
    const go = (f) => { stop(); goto(f); };
    const K = {
      ' ': () => toggle(), ArrowLeft: () => go(Math.round(F) - (e.shiftKey ? 10 : 1)), ArrowRight: () => go(Math.round(F) + (e.shiftKey ? 10 : 1)), Home: () => go(s.begin), End: () => go(s.end),
      Delete: () => { if (it) { if (sel.key != null && A().MULTI.has(it.type)) removeKey(it.id, sel.key); else remove(it.id); } },
      ArrowUp: () => { if (e.altKey && it) order(it.id, -1); else step(-1); }, ArrowDown: () => { if (e.altKey && it) order(it.id, 1); else step(1); },
      d: () => { if ((e.ctrlKey || e.metaKey) && it) dup(it.id); }, Escape: () => { if (ST().active) { stop(); ST().close(); head(); } else select(null); },
    };
    const step = (d) => { const l = s.items; if (!l.length) return; const i = l.findIndex((x) => sel && x.id === sel.id); const n = l[Math.max(0, Math.min(l.length - 1, i + d))]; select(n.id, null); scrollTo(n); };
    if (K[e.key]) { e.preventDefault(); e.stopPropagation(); K[e.key](); }
  }
  function bounds({ begin = null, end = null }) {
    const s = saved();
    const b = begin == null ? s.begin : Math.round(begin);
    const e = end == null ? s.end : Math.round(end);
    if (!Number.isFinite(b) || !Number.isFinite(e) || e <= b) { env.toast(T('Bitiş karesi başlangıçtan büyük olmalı.'), 'error'); draw(); return; }
    edit((x) => ({ ...x, begin: b, end: e }), T('Sunum aralığını değiştir'));
  }

  /* ---------- efekt paneli ---------- */
  function drawFx() {
    const g = $('.an-fx-grid');
    g.classList.toggle('list', opts.list);
    g.style.setProperty('--as', `${[40, 50, 82][opts.size]}px`);
    const f = q.toLocaleLowerCase('tr');
    let l = Object.values(A().TYPES).filter((t) => (!opts.cats.length || opts.cats.includes(t.cat)) && (!f || `${T(t.name)} ${T(t.desc)}`.toLocaleLowerCase('tr').includes(f)));
    if (opts.az) l = l.slice().sort((a, b) => T(a.name).localeCompare(T(b.name), M3D.I18N && M3D.I18N.lang === 'en' ? 'en' : 'tr'));
    g.replaceChildren(...(l.length ? l.map((t, i) => h('div', { class: 'as-item an-fx', role: 'option', tabindex: i ? '-1' : '0', 'data-fx': t.id, title: `${T(t.name)}: ${T(t.desc)}`, draggable: 'true', 'aria-selected': 'false',
      onclick: (e) => { for (const n of g.children) n.setAttribute('aria-selected', String(n === e.currentTarget)); e.currentTarget.focus({ preventScroll: true }); }, ondblclick: () => effect(t.id),
      ondragstart: (e) => { e.dataTransfer.setData(FX, t.id); e.dataTransfer.effectAllowed = 'copy'; } },
      h('span', { class: 'as-pic', html: glyph(t.id) }), h('span', { class: 'as-name', text: T(t.name) }))) : [h('p', { class: 'dk-empty', text: T('Eşleşen efekt yok.') })]));
    for (const [c] of A().CATS) $(`#an-cat-${c}`).setAttribute('aria-pressed', String(opts.cats.includes(c)));
    $('#an-az').setAttribute('aria-pressed', String(opts.az));
    $('#an-list').setAttribute('aria-pressed', String(opts.list));
    $('#an-less').disabled = opts.size === 0;
    $('#an-more').disabled = opts.size === 2;
  }
  function fxKeys(e) {
    const l = [...$('.an-fx-grid').querySelectorAll('.an-fx')];
    const i = l.indexOf(doc.activeElement);
    if (i < 0) return;
    const k = l.findIndex((n) => n.offsetTop > l[0].offsetTop);
    const c = opts.list || k < 1 ? 1 : k;
    const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: c, ArrowUp: -c }[e.key];
    if (d) { e.preventDefault(); const n = l[Math.max(0, Math.min(l.length - 1, i + d))]; l[i].tabIndex = -1; n.tabIndex = 0; n.click(); } else if (e.key === 'Enter') { e.preventDefault(); effect(l[i].dataset.fx); }
  }

  /* ---------- Denetçi: seçili efekt ---------- */
  function inspect() {
    const it = item();
    if (!it) return null;
    const t = A().TYPES[it.type];
    const id = it.id;
    const set = (p, name = 'Efekti düzenle', k = '') => editItem(id, (x) => ({ ...x, ...p }), `${T(name)}: ${nameOf(it)}`, { merge: `${id}${k}` });
    const par = (k, v) => set({ params: { ...it.params, [k]: v } }, 'Efekti düzenle', k);
    const field = (p) => {
      const o = { id: `fx-${p.id}`, label: p.label, value: it.params[p.id], set: (v) => par(p.id, v) };
      if (p.type === 'path') return { ...o, type: 'select', options: [['', T('İlk yol')], ...pathList()] };
      if (p.type === 'conf') return { ...o, type: 'select', options: [['', T('Açık yapının konumu')], ...M3D.Extras.get().confs.map((c) => [c.id, c.name])] };
      return { ...o, type: p.type, min: p.min, max: p.max, step: p.step, unit: p.unit, options: p.options, fixed: true };
    };
    const S = [{ id: 'kimlik', title: 'Kimlik', rows: [{ id: 'ad', label: 'Ad', type: 'text', value: nameOf(it), set: (v) => set({ name: v.trim() || undefined }, 'Yeniden adlandır') }, { id: 'tur', label: 'Tür', type: 'ro', value: T(t.name), hint: t.desc }, { id: 'on', label: 'Etkin', type: 'check', value: it.on !== false, set: (v) => set({ on: v }) }] }];
    if (it.target) {
      const L = targets();
      const now = L.find(([, , x]) => A().sameTarget({ ...x, rep: '' }, { ...it.target, rep: '' }));
      S.push({ id: 'hedef', title: 'Hedef', rows: [
        { id: 'tgt', label: 'Hedef', type: 'select', value: now ? now[0] : 'now', options: [...(now ? [] : [['now', it.target.label || `${(it.target.atoms || []).length} ${T('atom')}`]]), ...L.map(([k, n]) => [k, n])], set: (v) => { const x = L.find((y) => y[0] === v); if (x) set({ target: { ...x[2], rep: x[2].kind === 'overlay' ? '' : it.target.rep || '', label: x[2].label }, name: undefined }, 'Hedefi değiştir'); } },
        it.target.kind !== 'overlay' ? { id: 'rep', label: 'Gösterim', type: 'select', value: it.target.rep || '', options: A().REPS.filter((r) => r[0] !== 'cartoon' || (env.viewer.info && env.viewer.info.isMacro)), hint: 'Seçilen gösterim sahneye ayrı bir katman olarak eklenir', set: (v) => set({ target: { ...it.target, rep: v } }, 'Gösterimi değiştir') } : null,
        { id: 'n', label: 'Atom', type: 'ro', value: String((it.target.atoms || env.viewer.atoms).length) }] });
    }
    const extra = [];
    if (it.type === 'record') extra.push({ id: 'rec', type: 'button', label: 'Yolu şimdi kaydet', run: () => record(id) });
    if (t.params.length || extra.length) S.push({ id: 'efekt', title: 'Efekt', rows: [...t.params.map(field), ...extra] });
    const time = [];
    if (A().EASED.has(it.type)) time.push({ id: 'ease', label: 'Hız eğrisi', type: 'select', value: it.ease, options: A().EASES, set: (v) => set({ ease: v }, 'Hız eğrisini değiştir') });
    it.keys.forEach((k, j) => {
      time.push({ id: `k${j}`, label: t.keys.length === it.keys.length ? t.keys[j] : `${T('Anahtar')} ${j + 1}`, raw: t.keys.length !== it.keys.length, type: 'num', step: 1, value: k.f, unit: T('kare'), set: (v) => editItem(id, (x) => A().setKey(x, j, v), T('Anahtar kareyi taşı'), { merge: `${id}k${j}` }) });
      if (it.type.startsWith('cam') && k.v !== undefined) time.push({ id: `v${j}`, type: 'button', label: j ? 'Şu anki görünümü bitişe yaz' : 'Şu anki görünümü başa yaz', run: () => setView(id, j) });
    });
    S.push({ id: 'zaman', title: 'Anahtar kareler', rows: time });
    if (it.type === 'move') it.keys.forEach((k, j) => {
      const v = k.v || { t: [0, 0, 0], r: [0, 0, 0] };
      const put = (p) => editItem(id, (x) => ({ ...x, keys: x.keys.map((y, i) => (i === j ? { ...y, v: { ...v, ...p } } : y)) }), T('Taşımayı değiştir'), { merge: `${id}m${j}` });
      S.push({ id: `yer${j}`, title: `${T('Yer')}: ${k.f}. ${T('kare')}`, rows: [
        ...['x', 'y', 'z'].map((c, i) => ({ id: `mt${j}${c}`, label: `${T('Kayma')} ${c}`, raw: true, type: 'num', step: 0.5, unit: 'Å', value: v.t[i], set: (n) => put({ t: v.t.map((o, m) => (m === i ? n : o)) }) })),
        ...['x', 'y', 'z'].map((c, i) => ({ id: `mr${j}${c}`, label: `${T('Dönme')} ${c}`, raw: true, type: 'num', step: 15, unit: '°', value: v.r[i], set: (n) => put({ r: v.r.map((o, m) => (m === i ? n : o)) }) })),
        M3D.Extras.get().confs.length ? { id: `mc${j}`, label: 'Konformasyon', type: 'select', value: v.conf || '', options: [['', T('Açık yapı')], ...M3D.Extras.get().confs.map((c) => [c.id, c.name])], set: (n) => put({ conf: n || undefined }) } : null] });
    });
    return { title: `${T('Efekt')} (1)`, sections: S };
  }

  /* ---------- kurulum ---------- */
  function optsMenu(e) {
    const s = saved();
    const r = e.currentTarget.getBoundingClientRect();
    M3D.ctxMenu(r.right - 240, r.bottom + 2, [
      { label: T('Örnek sunum ekle'), run: demo }, { sep: true },
      { label: T('Yeniden adlandır…'), run: () => { M3D.Inspector.refresh(); if (M3D.SceneTree) M3D.SceneTree.render(); rename(); } },
      { label: T('Sunumu çoğalt'), run: () => { if (full()) return; const c = { ...s, id: A().uid('s'), name: `${s.name} (2)`, items: s.items.map((i) => ({ ...i, id: A().uid('e') })) }; M3D.Extras.change((x) => { x.shows.push(c); x.active = c.id; }, `${T('Sunumu çoğalt')}: ${s.name}`, 'anim'); } },
      { label: T('Sunumu sil'), run: () => { stop(); ST().close(); sel = null; M3D.Extras.change((x) => { x.shows = x.shows.filter((y) => y.id !== s.id); x.active = x.shows.length ? x.shows[0].id : null; }, `${T('Sunumu sil')}: ${s.name}`, 'anim'); } },
      { sep: true },
      { label: T('Başlangıç görünümünü şimdiki yap'), run: () => edit((x) => ({ ...x, view: viewNow() }), T('Başlangıç görünümünü değiştir')) },
      { label: T('Kamera efektlerini uygula'), checked: opts.camera, run: () => { opts.camera = !opts.camera; keep(); if (ST().active) goto(F); } },
      { label: T('Görünüm değişince seçili kamera anahtarını güncelle'), checked: opts.autokey, run: () => { opts.autokey = !opts.autokey; keep(); } },
      { sep: true }, { label: T('Düzenlemeye dön'), key: 'Esc', disabled: !ST().active, run: () => { stop(); ST().close(); head(); } },
    ]);
  }
  function rename() {
    const s = saved();
    const S = $('#an-show');
    const i = h('input', { type: 'text', class: 'dk-in an-name', maxlength: '80', prop: { value: s.name } });
    let done = false;
    const end = (ok) => { if (done) return; done = true; const v = i.value.trim(); i.replaceWith(S); if (ok && v && v !== s.name) edit((x) => ({ ...x, name: v }), `${T('Yeniden adlandır')}: ${v}`); };
    i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); });
    i.addEventListener('blur', () => end(true));
    S.replaceWith(i);
    i.focus();
    i.select();
  }
  function init(o) {
    env = o;
    box = doc.getElementById('anim-body');
    if (!box) return;
    const b = (id, ic, name, run, cls = '') => h('button', { type: 'button', class: `dk-btn ${cls}`, id, title: T(name), 'aria-label': T(name), html: svg(I[ic]), onclick: run });
    const num = (id, name, run, a = {}) => h('input', { type: 'number', id, class: 'dk-in an-num', title: T(name), 'aria-label': T(name), ...a, onchange: (e) => { const v = Number(String(e.target.value).replace(',', '.')); if (Number.isFinite(v)) run(v); e.target.blur(); draw(); } });
    const snapSel = (id, ic, name, list, get, set) => h('label', { class: 'an-snap', title: T(name) }, h('span', { html: svg(I[ic]) }), h('select', { id, class: 'dk-in', 'aria-label': T(name), onchange: (e) => { M3D.Snap.set({ [set]: Number(e.target.value) }); } }, ...list.map(([v, t]) => h('option', { value: String(v), text: t, prop: { selected: v === get } }))));
    const sep = () => h('i', { class: 'an-sep' });
    const to = (f) => { stop(); goto(f); };
    box.append(
      h('div', { class: 'an-bar', role: 'toolbar', 'aria-label': T('Animatör') },
        snapSel('an-grid', 'grid', 'Izgaraya yakala (Taşı aracı)', [[0, T('Kapalı')], ...M3D.Snap.GRID.filter((v) => v).map((v) => [v, `${nf(v, v < 1 ? (v * 10) % 1 ? 2 : 1 : 0)} Å`])], M3D.Snap.grid, 'grid'),
        snapSel('an-angle', 'angle', 'Açıya yakala (Taşı ve Bük araçları)', [[0, T('Kapalı')], ...M3D.Snap.ANGLE.filter((v) => v).map((v) => [v, `${v}°`])], M3D.Snap.angle, 'angle'), sep(),
        b('an-add', 'add', 'Yeni sunum ekle', () => add()), h('select', { id: 'an-show', class: 'dk-in', title: T('Sunum'), 'aria-label': T('Sunum'), onchange: (e) => pick(e.target.value) }),
        h('select', { id: 'an-mode', class: 'dk-in', title: T('Yineleme'), 'aria-label': T('Yineleme'), onchange: (e) => edit((s) => ({ ...s, mode: e.target.value }), T('Yinelemeyi değiştir')) }, ...[['once', 'Bir kez'], ['loop', 'Döngü'], ['bounce', 'İleri geri']].map(([v, t]) => h('option', { value: v, text: T(t) }))), sep(),
        b('an-first', 'first', 'Başa git (Home)', () => to(cur().begin)), b('an-prev', 'prev', 'Önceki kare (←)', () => to(Math.round(F) - 1)), b('an-back', 'back', 'Geriye oynat', () => { if (play) stop(); else start(-1); }, 'an-go'),
        num('an-frame', 'Kare', (v) => to(Math.round(v))),
        b('an-play', 'play', 'Oynat ya da durdur (Boşluk)', toggle, 'an-go'), b('an-next', 'next', 'Sonraki kare (→)', () => to(Math.round(F) + 1)), b('an-last', 'last', 'Sona git (End)', () => to(cur().end)), sep(),
        h('label', { class: 'an-dt' }, num('an-dt', 'Bir karenin süresi (saniye)', (v) => { if (v > 0) edit((s) => ({ ...s, dt: Math.max(0.001, Math.min(1, v)) }), T('Kare süresini değiştir')); }, { step: '0.001', min: '0.001', max: '1' }), h('span', { text: 's' })),
        b('an-export', 'out', 'Sunumu video, GIF ya da kareler olarak dışa aktar', exportDialog), sep(),
        b('an-fit', 'fit', 'Zaman çizgisini sığdır', fit), b('an-zin', 'zin', 'Zaman çizgisinde yakınlaş (Ctrl + tekerlek)', () => zoom(1.4)), b('an-zout', 'zout', 'Zaman çizgisinde uzaklaş', () => zoom(1 / 1.4)), h('span', { class: 'dk-space' }),
        h('label', { class: 'an-lim' }, `${T('Başlangıç')} `, num('an-begin', 'Başlangıç karesi', (v) => bounds({ begin: v }), { step: '1' })), h('label', { class: 'an-lim' }, `${T('Bitiş')} `, num('an-end', 'Bitiş karesi', (v) => bounds({ end: v }), { step: '1' })), b('an-opts', 'gear', 'Sunum seçenekleri', optsMenu)),
      h('div', { class: 'an-main' },
        h('div', { class: 'an-tl' }, h('div', { class: 'an-ruler', title: T('Kareler arasında gezmek için sürükleyin'), onpointerdown: onRuler }), h('div', { class: 'an-rows', tabindex: '0', role: 'listbox', 'aria-label': T('Efektler'), onpointerdown: onRows, oncontextmenu: onMenu }), h('div', { class: 'an-hb' }, h('i'))),
        h('div', { class: 'an-fxs' },
          h('div', { class: 'an-cats' }, b('an-az', 'az', 'Ada göre sırala', () => { opts.az = !opts.az; keep(); drawFx(); }), ...A().CATS.map(([c, n]) => b(`an-cat-${c}`, c, n, () => { opts.cats = opts.cats.includes(c) ? opts.cats.filter((x) => x !== c) : [c]; keep(); drawFx(); }, 'an-cat'))),
          h('input', { type: 'search', id: 'an-q', class: 'dk-in', placeholder: T('Efekt ara…'), 'aria-label': T('Efekt ara'), oninput: (e) => { q = e.target.value.trim(); drawFx(); } }),
          h('div', { class: 'as-grid an-fx-grid', role: 'listbox', 'aria-label': T('Efektler'), onkeydown: fxKeys }),
          h('div', { class: 'as-bar' }, b('an-less', 'minus', 'Resimleri küçült', () => { opts.size--; keep(); drawFx(); }), b('an-more', 'plus', 'Resimleri büyüt', () => { opts.size++; keep(); drawFx(); }), h('span', { class: 'dk-space' }), b('an-list', 'list', 'Liste görünümü', () => { opts.list = !opts.list; keep(); drawFx(); })))));
    const t = tl();
    t.addEventListener('wheel', onWheel, { passive: false });
    $('.an-rows').addEventListener('keydown', onKey);
    t.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes(FX)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    t.addEventListener('drop', (e) => { const id = e.dataTransfer.getData(FX); if (!id) return; e.preventDefault(); e.stopPropagation(); effect(id, { at: Math.max(saved() ? saved().begin : 1, Math.round(frameAt(xIn(e)))) }); });
    $('.an-hb').addEventListener('pointerdown', (e) => { if (!cur()) return; const th = $('.an-hb i'); const W = $('.an-hb').clientWidth; const f0 = view.from; const r = th._r || 200; const x0 = e.clientX; drag(e, (ev) => { view.from = f0 + ((ev.clientX - x0) / W) * r; draw(); }, () => {}); });
    const stage = doc.getElementById('stage');
    if (stage) stage.append(h('div', { class: 'anim-chip', id: 'anim-chip', hidden: true, 'data-noi18n': true }, h('span'), h('button', { type: 'button', class: 'link-btn', id: 'anim-exit', text: T('Düzenlemeye dön'), onclick: () => { stop(); ST().close(); head(); } })));
    drawFx();
    draw();
    loadJobs();
    // Belge ya da sunum değişince
    M3D.Extras.onChange(() => { const s = saved(); if (sel && (!s || !s.items.some((i) => i.id === sel.id))) sel = null; if (ST().active) { if (s && s.items.length) ST().refresh(s); else { stop(); ST().close(); } } const id = s && s.id; if (id !== lastId) { lastId = id; F = s ? s.begin : 1; fitted = false; } if (!fitted && s) { fitted = true; fit(); } else draw(); });
    let lastId = null;
    // Yapı ya da seçim değişince düzenlemeye dönülür
    let sig = '';
    o.bu.onChange(() => { const n = `${o.bu._sel().join()}`; const m = o.viewer.model; if (n === sig && m === lastM) return; const c = m !== lastM; sig = n; lastM = m; if (n || c) { if (sel) { sel = null; draw(); } if (ST().active) { stop(); ST().close(); } } if (c) draw(); head(); });
    let lastM = null;
    if (M3D.SceneTree) M3D.SceneTree.onFocus((f) => { if (f && sel) { sel = null; draw(); } });
    M3D.Snap.onChange(draw);
    ST().onChange(() => head());
    M3D.Panels.onChange(() => { if (M3D.Panels.isOpen('anim')) { if (!fitted && saved()) { fitted = true; fit(); } else draw(); } else stop(); });
    M3D.Inspector.provide(() => (M3D.Panels.isOpen('anim') ? inspect() : null));
    new root.ResizeObserver(() => draw()).observe(t);
    // Kamera anahtarı seçiliyken görünüm çevrilince anahtar güncellenir
    let timer = 0;
    const auto = () => { root.clearTimeout(timer); timer = root.setTimeout(() => { const it = item(); if (play || !opts.autokey || !it || sel.key == null || !ST().active || !it.type.startsWith('cam') || !A().KEYED.has(it.type)) return; const k = it.keys[sel.key]; if (!k || k.v === undefined || k.f !== Math.round(F)) return; const v = viewNow(); if (v.some((x, i) => Math.abs(x - k.v[i]) > 1e-3)) { setView(it.id, sel.key); M3D.Workbench.message(T('Kamera anahtarı güncellendi')); } }, 260); };
    o.viewer.el.addEventListener('pointerup', auto);
    o.viewer.el.addEventListener('wheel', auto, { passive: true });
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ST().active && !doc.querySelector('dialog[open], .ctx-menu') && !box.contains(e.target)) { stop(); ST().close(); head(); } });
  }

  M3D.AnimUI = {
    init, add: (name) => add(typeof name === 'string' ? name : null), pick, effect, toggle, demo, exportDialog, pathSources, path, savePath, record, goto, stop, start, fit,
    get playing() { return !!play; }, get frame() { return F; }, get show() { return saved(); }, get selected() { return item(); }, select, removeEffect: remove, addKey, setView, relabel: () => { drawFx(); draw(); },
  };
})(typeof window !== 'undefined' ? window : globalThis);
