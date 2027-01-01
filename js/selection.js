/*
 * Seçim: süzgeçler, seçim komutları ve sorgular. Seçili atomların tek kaynağı js/builder-ui.js'tir (küçük molekül ve
 * protein); burada tıklamanın hangi atomlara genişleyeceği, "bağlı / benzer / üst düzey" gibi komutlar ve "5 Å ligand"
 * gibi sorgular vardır.
 *
 *   index(atoms)                  komşuluk, kalıntı, zincir, bileşen ve halka dizini (atom dizisi başına bir kez)
 *   expand(atoms, i, süzgeç, j)   tıklanan atomu süzgece göre genişletir (j: bağ süzgecinde öteki uç)
 *   query(atoms, metin, ctx)      sorgu → atom dizinleri; anlaşılmazsa null (ctx.sel: şu anki seçim)
 *   level(atoms, sel, yön)        üst (+1) ya da alt (−1) düzey seçim
 *   init({ viewer, bu, toast })   arayüze bağlar; click(i, olay), run(komut), filter
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const en = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (s) => (en() ? M3D.I18N.t(s) : s);

  const elem = (a) => { const s = String(a.elem || a.el || '').replace(/[^A-Za-z]/g, ''); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); };
  const WATER = new Set(['HOH', 'WAT', 'H2O', 'DOD', 'TIP3', 'TIP', 'SOL']);
  const rn = (a) => String(a.resn || '').trim().toUpperCase();
  const an = (a) => String(a.atom || '').trim().toUpperCase();
  const BB = new Set(['N', 'CA', 'C', 'O', 'OXT', 'H', 'HA', 'HA2', 'HA3', 'H1', 'H2', 'H3', 'P', 'OP1', 'OP2', 'O1P', 'O2P', "O5'", "C5'", "C4'", "O4'", "C3'", "O3'", "C2'", "O2'", "C1'"]);
  const METALS = new Set('Li Na K Rb Cs Be Mg Ca Sr Ba Al Ga In Tl Sn Pb Bi Sc Ti V Cr Mn Fe Co Ni Cu Zn Y Zr Nb Mo Tc Ru Rh Pd Ag Cd Hf Ta W Re Os Ir Pt Au Hg La Ce Pr Nd Sm Eu Gd Tb Dy Ho Er Tm Yb Lu U Th'.split(' '));

  // [kimlik, ad, simge, yalnız protein]
  const FILTERS = [
    ['all', 'Atom ve bağ', 'atombond'], ['atom', 'Atom', 'atom'], ['bond', 'Bağ', 'bond'], ['ring', 'Halka', 'ring'], ['group', 'Fonksiyonel grup', 'group'], ['molecule', 'Molekül', 'mol'],
    ['residue', 'Kalıntı', 'residue', 1], ['backbone', 'Omurga', 'residue', 1], ['sidechain', 'Yan zincir', 'group', 1], ['chain', 'Zincir', 'chain', 1], ['ligand', 'Ligand', 'ring', 1], ['water', 'Su', 'water', 1],
  ];

  const cache = new WeakMap();
  function index(atoms) {
    const old = cache.get(atoms);
    if (old && old.n === atoms.length) return old;
    const pos = new Map(atoms.map((a, i) => [a.index != null ? a.index : i, i]));
    const nb = atoms.map((a) => (a.bonds || []).map((j) => pos.get(j)).filter((j) => j != null));
    const comp = new Int32Array(atoms.length).fill(-1);
    const comps = [];
    for (let i = 0; i < atoms.length; i++) {
      if (comp[i] >= 0) continue;
      const q = [i];
      comp[i] = comps.length;
      for (let k = 0; k < q.length; k++) for (const j of nb[q[k]]) if (comp[j] < 0) { comp[j] = comps.length; q.push(j); }
      comps.push(q.sort((x, y) => x - y));
    }
    const resOf = new Array(atoms.length).fill(null);
    const residues = new Map();
    const chains = new Map();
    atoms.forEach((a, i) => {
      if (!rn(a)) return;
      const k = `${a.chain || ''}|${a.resi}|${a.icode || ''}|${rn(a)}`;
      resOf[i] = k;
      if (!residues.has(k)) residues.set(k, { key: k, resn: rn(a), resi: a.resi, chain: a.chain || '', het: !!a.hetflag, atoms: [] });
      residues.get(k).atoms.push(i);
      if (a.hetflag) return;
      const c = a.chain || '';
      if (!chains.has(c)) chains.set(c, []);
      chains.get(c).push(i);
    });
    let rings = null;
    const out = {
      n: atoms.length, nb, comp, comps, resOf, residues, chains,
      get rings() { if (!rings) rings = atoms.length <= 3000 && M3D.Shape && M3D.Shape.rings ? M3D.Shape.rings(nb) : []; return rings; },
      water: (i) => WATER.has(rn(atoms[i])),
      lig: (i) => !!atoms[i].hetflag && !WATER.has(rn(atoms[i])),
      bb: (i) => !!rn(atoms[i]) && !atoms[i].hetflag && BB.has(an(atoms[i])),
      groups: null,
    };
    cache.set(atoms, out);
    return out;
  }
  const uniq = (l) => [...new Set(l)].sort((a, b) => a - b);

  function groupsOf(atoms, I) {
    if (I.groups) return I.groups;
    I.groups = atoms.length <= 1500 && M3D.SceneTree ? M3D.SceneTree.groups(atoms.map((a, i) => ({ elem: elem(a), bonds: I.nb[i], bondOrder: a.bondOrder }))) : [];
    return I.groups;
  }

  /** Tıklanan atomun süzgece göre seçeceği atomlar; süzgece uymuyorsa boş dizi. */
  function expand(atoms, i, filter, j = -1) {
    const I = index(atoms);
    const res = I.resOf[i] ? I.residues.get(I.resOf[i]).atoms : null;
    switch (filter) {
      case 'bond': {
        const k = j >= 0 ? j : I.nb[i][0];
        return k == null ? [] : uniq([i, k]);
      }
      case 'residue': return res ? res.slice() : [];
      case 'backbone': return res && !atoms[i].hetflag ? res.filter((k) => I.bb(k)) : [];
      case 'sidechain': return res && !atoms[i].hetflag ? res.filter((k) => !I.bb(k)) : [];
      case 'chain': return atoms[i].hetflag ? [] : (I.chains.get(atoms[i].chain || '') || []).slice();
      case 'molecule': return I.comps[I.comp[i]].slice();
      case 'ring': { const r = I.rings.filter((x) => x.includes(i)).sort((a, b) => a.length - b.length)[0]; return r ? uniq(r) : []; }
      case 'group': { const g = groupsOf(atoms, I).find((x) => x.atoms.includes(i)); return g ? uniq(g.atoms) : []; }
      case 'ligand': return I.lig(i) ? (res || [i]).slice() : [];
      case 'water': return I.water(i) ? (res || [i]).slice() : [];
      default: return [i];
    }
  }

  /** Üst düzey: atom → halka/grup ya da kalıntı → zincir/molekül → tümü. Alt düzey: bir önceki basamağın iç atomları. */
  function level(atoms, sel, dir) {
    if (!sel.length) return [];
    const I = index(atoms);
    const poly = sel.some((i) => I.resOf[i]);
    const steps = poly ? ['all', 'residue', 'chain', 'molecule'] : ['all', 'group', 'ring', 'molecule'];
    const grown = (f) => uniq(sel.flatMap((i) => { const e = expand(atoms, i, f); return e.length ? e : [i]; }));
    if (dir > 0) {
      for (const f of steps) { const g = grown(f); if (g.length > sel.length) return g; }
      return atoms.map((_a, i) => i);
    }
    const heavy = sel.filter((i) => elem(atoms[i]) !== 'H');
    if (poly) {
      const back = sel.filter((i) => I.bb(i));
      if (sel.some((i) => !I.bb(i)) && back.length) return sel.filter((i) => !I.bb(i));
    }
    if (heavy.length && heavy.length < sel.length) return heavy;
    return sel.length > 1 ? [sel[0]] : sel.slice();
  }

  function near(atoms, from, d) {
    const cell = new Map();
    const key = (a, x = 0, y = 0, z = 0) => `${Math.floor(a.x / d) + x},${Math.floor(a.y / d) + y},${Math.floor(a.z / d) + z}`;
    atoms.forEach((a, i) => { const k = key(a); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); });
    const out = new Set();
    for (const i of from) {
      const a = atoms[i];
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const j of cell.get(key(a, x, y, z)) || []) if ((atoms[j].x - a.x) ** 2 + (atoms[j].y - a.y) ** 2 + (atoms[j].z - a.z) ** 2 <= d * d) out.add(j);
    }
    return uniq(out);
  }

  /* ---------- sorgu ---------- */
  const fold = (s) => String(s || '').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/[şŞ]/g, 's').replace(/[ğĞ]/g, 'g').replace(/[üÜ]/g, 'u').replace(/[öÖ]/g, 'o').replace(/[çÇ]/g, 'c').trim();
  const OR = new Set(['ya da', 'veya', 'or', '|', ',']);
  const AND = new Set(['ve', 'and', '&']);
  const NOT = new Set(['degil', 'not', '!']);
  function lex(text) {
    const s = String(text).replace(/(\d),(\d+\s*(?:å|angstrom|a\b))/gi, '$1.$2').replace(/ya da/gi, 'veya').replace(/yan zincir/gi, 'yanzincir').replace(/side chain/gi, 'yanzincir').replace(/([(),|&!])/g, ' $1 ').replace(/(\d)\s*(Å|å|angstrom)/gi, '$1 Å');
    return s.split(/\s+/).filter(Boolean);
  }
  /** "zincir A ve kalıntı 3-20", "5 Å ligand", "element N", "PHE", "CA", "omurga değil" … → dizinler ya da null */
  function query(atoms, text, ctx = {}) {
    const tk = lex(text);
    if (!tk.length) return null;
    const I = index(atoms);
    let p = 0;
    let bad = false;
    const pick = (f) => { const r = new Set(); atoms.forEach((a, i) => { if (f(a, i)) r.add(i); }); return r; };
    const nums = (s) => { const m = /^(-?\d+)(?:[-–:](-?\d+))?$/.exec(s || ''); return m ? [Number(m[1]), m[2] != null ? Number(m[2]) : Number(m[1])] : null; };
    function term() {
      const raw = tk[p];
      if (raw == null) { bad = true; return new Set(); }
      const w = fold(raw);
      if (NOT.has(w)) { p++; const s = term(); return pick((_a, i) => !s.has(i)); }
      if (raw === '(') { p++; const s = or(); if (tk[p] === ')') p++; else bad = true; return s; }
      p++;
      if (/^\d+([.,]\d+)?$/.test(raw) && /^(å|a|angstrom)$/i.test(tk[p] || '')) {
        const d = Number(raw.replace(',', '.'));
        p++;
        if (['icinde', 'yakin', 'within', 'of', 'cevre'].includes(fold(tk[p]))) p++;
        const s = term();
        return new Set(d > 0 ? near(atoms, s, d) : s);
      }
      switch (w) {
        case 'tumu': case 'hepsi': case 'all': return pick(() => true);
        case 'secim': case 'secili': case 'selection': case 'selected': return new Set(ctx.sel || []);
        case 'zincir': case 'chain': { const c = tk[p++]; if (c == null) { bad = true; return new Set(); } return pick((a, i) => !!I.resOf[i] && fold(a.chain) === fold(c)); }
        case 'kalinti': case 'residue': case 'resi': case 'resn': {
          const v = tk[p++];
          const r = nums(v);
          if (r) return pick((a, i) => !!I.resOf[i] && !I.water(i) && a.resi >= Math.min(...r) && a.resi <= Math.max(...r));
          if (v == null) { bad = true; return new Set(); }
          return pick((a) => rn(a) === v.toUpperCase());
        }
        case 'atom': { const v = tk[p++]; const r = nums(v); if (r) return pick((_a, i) => i + 1 >= Math.min(...r) && i + 1 <= Math.max(...r)); return byName(v); }
        case 'ad': case 'name': { const v = tk[p++]; if (v == null) { bad = true; return new Set(); } const names = new Set(v.toUpperCase().split('+')); return pick((a) => names.has(an(a))); } // yalnız atom adı: "ad CA", "ad N+CA+C"
        case 'no': case 'index': case 'serial': { // sıra numaraları: "no 5+7+9-12"
          const v = tk[p++]; const on = new Set();
          for (const q of String(v || '').split('+')) { const r = nums(q); if (!r || Math.abs(r[1] - r[0]) > atoms.length) { bad = true; return new Set(); } for (let i = Math.min(...r); i <= Math.max(...r); i++) on.add(i - 1); }
          return pick((_a, i) => on.has(i));
        }
        case 'element': case 'elem': { const v = tk[p++]; if (v == null) { bad = true; return new Set(); } return pick((a) => elem(a).toLowerCase() === v.toLowerCase()); }
        case 'omurga': case 'backbone': return pick((_a, i) => I.bb(i));
        case 'yanzincir': case 'sidechain': return pick((a, i) => !!I.resOf[i] && !a.hetflag && !I.bb(i));
        case 'su': case 'water': return pick((_a, i) => I.water(i));
        case 'ligand': case 'ligands': case 'ligandlar': return pick((a, i) => I.lig(i) && I.residues.get(I.resOf[i]) && I.residues.get(I.resOf[i]).atoms.length > 1);
        case 'iyon': case 'ion': case 'iyonlar': return pick((_a, i) => I.lig(i) && I.residues.get(I.resOf[i]) && I.residues.get(I.resOf[i]).atoms.length === 1);
        case 'protein': case 'polimer': return pick((a, i) => !!I.resOf[i] && !a.hetflag);
        case 'metal': return pick((a) => METALS.has(elem(a)));
        case 'hidrojen': case 'hydrogen': return pick((a) => elem(a) === 'H');
        case 'agir': case 'heavy': return pick((a) => elem(a) !== 'H');
        case 'halka': case 'ring': case 'rings': return new Set(I.rings.flat());
        default: return byName(raw);
      }
    }
    function byName(v) {
      if (v == null) { bad = true; return new Set(); }
      const up = v.toUpperCase();
      const el = pick((a) => elem(a) === (up.charAt(0) + up.slice(1).toLowerCase()));
      const residue = pick((a) => rn(a) === up);
      if (residue.size) { const r = nums(tk[p]); if (r) { p++; return pick((a) => rn(a) === up && a.resi >= Math.min(...r) && a.resi <= Math.max(...r)); } return residue; }
      const name = pick((a) => an(a) === up && up !== elem(a).toUpperCase());
      if (name.size) return name;
      if (el.size) return el;
      const m = /^([A-Za-z]{1,2})(\d+)$/.exec(v);
      if (m) { const i = Number(m[2]) - 1; if (atoms[i] && elem(atoms[i]).toLowerCase() === m[1].toLowerCase()) return new Set([i]); }
      const mr = /^([A-Za-z]{2,3})(\d+)$/.exec(v);
      if (mr) { const s = pick((a) => rn(a) === mr[1].toUpperCase() && a.resi === Number(mr[2])); if (s.size) return s; }
      const g = groupsOf(atoms, I).filter((x) => fold(x.name) === fold(v) || fold(T(x.name)) === fold(v));
      if (g.length) return new Set(g.flatMap((x) => x.atoms));
      bad = true;
      return new Set();
    }
    function and() {
      let s = term();
      for (;;) {
        const w = fold(tk[p]);
        if (tk[p] == null || tk[p] === ')' || OR.has(w)) return s;
        if (NOT.has(w) && (tk[p + 1] == null || OR.has(fold(tk[p + 1])) || AND.has(fold(tk[p + 1])) || tk[p + 1] === ')')) { p++; const k = s; s = pick((_a, i) => !k.has(i)); continue; } // "su değil"
        if (AND.has(w)) p++;
        const t = term();
        s = new Set([...s].filter((i) => t.has(i)));
      }
    }
    function or() {
      let s = and();
      while (tk[p] != null && OR.has(fold(tk[p]))) { p++; const t = and(); s = new Set([...s, ...t]); }
      return s;
    }
    const s = or();
    if (bad || p < tk.length) return null;
    return uniq(s);
  }

  /** Aynı türden atomlar: aynı element, aynı komşu elementler ve (proteinde) aynı atom adı. */
  function similar(atoms, sel) {
    const I = index(atoms);
    const sig = (i) => `${elem(atoms[i])}|${atoms[i].resn && !atoms[i].hetflag ? `${rn(atoms[i])}.${an(atoms[i])}` : I.nb[i].map((j) => elem(atoms[j])).sort().join('')}`;
    const on = new Set(sel.map(sig));
    return atoms.map((_a, i) => i).filter((i) => on.has(sig(i)));
  }

  /** Seçimin kısa adı: "3 kalıntı", "12 atom", "PHE 3". */
  function describe(atoms, sel) {
    if (!sel.length) return { n: 0, unit: 'düğüm', text: '' };
    const I = index(atoms);
    const on = new Set(sel);
    const keys = new Set(sel.map((i) => I.resOf[i]));
    if (!keys.has(null) && [...keys].every((k) => I.residues.get(k).atoms.every((i) => on.has(i)))) {
      const R = [...keys].map((k) => I.residues.get(k));
      return { n: R.length, unit: 'kalıntı', text: R.length === 1 ? `${R[0].resn} ${R[0].resi}` : '', residues: R };
    }
    return { n: sel.length, unit: 'atom', text: sel.length === 1 ? label(atoms, sel[0]) : '' };
  }
  function label(atoms, i) {
    const a = atoms[i];
    if (!a) return '';
    if (rn(a)) return `${a.atom || elem(a)} · ${rn(a)} ${a.resi}${a.chain ? `:${a.chain}` : ''}`;
    return `${elem(a)}${i + 1}`;
  }

  /* ---------- arayüz ---------- */
  let env = null;
  let filter = 'all';
  const subs = [];
  const KEY = 'molview.suzgec';
  const get = () => (env && env.bu ? env.bu._sel() : []);
  const A = () => env.viewer.atoms;
  const shown = (l) => l.filter((i) => A()[i] && env.viewer.isVisible(A()[i]));
  function set(list, how = 'set') {
    const now = get();
    const on = new Set(now);
    let out;
    if (how === 'add') out = [...now, ...list.filter((i) => !on.has(i))];
    else if (how === 'sub') { const d = new Set(list); out = now.filter((i) => !d.has(i)); }
    else if (how === 'toggle') { const all = list.every((i) => on.has(i)); const d = new Set(list); out = all ? now.filter((i) => !d.has(i)) : [...now, ...list.filter((i) => !on.has(i))]; }
    else out = list.slice();
    env.bu.select(out);
  }
  /** Bağ süzgecinde imlece en yakın bağın öteki ucu. */
  function otherEnd(i, ev) {
    const nb = index(A()).nb[i];
    if (!ev || !nb.length) return nb.length ? nb[0] : -1;
    const pts = env.viewer.v.modelToScreen([i, ...nb].map((k) => ({ x: A()[k].x, y: A()[k].y, z: A()[k].z })));
    const x = ev.pageX != null ? ev.pageX : ev.x;
    const y = ev.pageY != null ? ev.pageY : ev.y;
    let best = 0;
    let bd = Infinity;
    for (let k = 0; k < nb.length; k++) {
      const [p, q] = [pts[0], pts[k + 1]];
      const l = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 || 1;
      const t = Math.max(0, Math.min(1, ((x - p.x) * (q.x - p.x) + (y - p.y) * (q.y - p.y)) / l));
      const d = Math.hypot(p.x + t * (q.x - p.x) - x, p.y + t * (q.y - p.y) - y);
      if (d < bd) { bd = d; best = k; }
    }
    return nb[best];
  }
  function click(i, ev) {
    const list = expand(A(), i, filter, filter === 'bond' ? otherEnd(i, ev) : -1);
    if (!list.length) { env.toast(`${T('Bu atom süzgece uymuyor')}: ${T(FILTERS.find((f) => f[0] === filter)[1])}`, 'info'); return; }
    const mod = ev && (ev.ctrlKey || ev.metaKey || ev.shiftKey);
    const now = get();
    const same = !mod && now.length === list.length && list.every((k) => now.includes(k));
    if (ev && ev.altKey) set(list, 'sub');
    else if (mod) set(list, 'toggle');
    else set(same ? [] : list);
    if (!same && M3D.SceneTree && M3D.SceneTree.reveal) M3D.SceneTree.reveal(i);
  }
  const RUN = {
    all: () => set(shown(A().map((_a, i) => i))),
    none: () => set([]),
    invert: () => { const on = new Set(get()); set(shown(A().map((_a, i) => i).filter((i) => !on.has(i)))); },
    up: () => set(shown(level(A(), get(), 1))),
    down: () => set(level(A(), get(), -1)),
    linked: () => { const I = index(A()); set(uniq(get().flatMap((i) => [i, ...I.nb[i]]))); },
    molecule: () => { const I = index(A()); set(uniq([...new Set(get().map((i) => I.comp[i]))].flatMap((c) => I.comps[c]))); },
    similar: () => set(shown(similar(A(), get()))),
    near: (d = 5) => set(shown(near(A(), get(), Number(d) || 5))),
  };
  function run(cmd, arg) {
    if (!env || !A().length) { if (env) env.toast(T('Önce bir molekül açın.'), 'error'); return; }
    if (!['all', 'none', 'invert'].includes(cmd) && !get().length) { env.toast(T('Önce atom seçin.'), 'info'); return; }
    if (RUN[cmd]) RUN[cmd](arg);
  }
  function setFilter(f) {
    if (!FILTERS.some((x) => x[0] === f)) return;
    filter = f;
    try { root.localStorage.setItem(KEY, f); } catch { /* depolama kapalı */ }
    for (const fn of subs) fn(f);
  }
  function init(o) {
    env = o;
    try { const f = root.localStorage.getItem(KEY); if (FILTERS.some((x) => x[0] === f)) filter = f; } catch { /* depolama kapalı */ }
    // Boşluğa tıklamak seçimi kaldırır (araç, ölçüm ya da dikdörtgen seçim yokken)
    let down = null;
    o.viewer.el.addEventListener('pointerdown', (e) => { down = e.button === 0 ? { x: e.clientX, y: e.clientY, k: picks } : null; }, true);
    o.viewer.el.addEventListener('click', (e) => {
      const d = down;
      down = null;
      if (!d || d.k !== picks || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4 || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) return;
      if (o.idle() && get().length) set([]);
    });
  }
  let picks = 0;

  M3D.Selection = {
    FILTERS, index, expand, level, near, query, similar, describe, label, elem,
    init, get, set, click(i, ev) { picks++; click(i, ev); }, touch() { picks++; }, run,
    get filter() { return filter; }, setFilter, onFilter: (f) => subs.push(f),
    find(text) { const r = query(A(), text, { sel: get() }); if (r) set(shown(r)); return r; },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Selection;
})(typeof window !== 'undefined' ? window : globalThis);
