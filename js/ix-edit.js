/*
 * Etkileşim diyagramında 2B çizim: atom ve parça ekleme, silme, bağlanma atomu (pivot).
 * Değişiklik hep 3B yapıda yapılır (küçük molekülde kurucu modeli, protein içindeki ligandda PDB metni);
 * diyagram sonra yeniden hesaplanır. Böylece 2B ile 3B hiç ayrışmaz.
 *
 *   tools(env)                   ekleme çubuğunun düğmeleri
 *   add(env, scene, target, pt)  tıklanan yere ekler
 *   erase(env, scene, target)    atomu ya da bağı siler
 *   eraseSel(env, scene)         seçili ligand atomlarını siler
 *   place(scene, p)              2B noktanın 3B karşılığı (en küçük kareler düzlemi)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const B = () => M3D.Build;
  const BU = () => M3D.BuilderUI;

  let element = 'C';
  let frag = '';
  let pivot = -1; // 2B atom dizini: eklemeler buradan başlar

  const QUICK = ['C', 'N', 'O', 'S', 'P', 'F', 'Cl', 'Br', 'I', 'H'];

  /** Çizimdeki 2B düzlemin 3B karşılığı: p = c + u·x + v·y (en küçük kareler). */
  function place(scene, p) {
    const P = scene.P;
    const Q = scene.ligand.xyz;
    const n = Q.length;
    if (!n) return [0, 0, 0];
    if (n < 3) return [Q[0][0] + (p[0] - P[0][0]), Q[0][1] - (p[1] - P[0][1]), Q[0][2]];
    const m = [0, 1].map((k) => P.reduce((s, q) => s + q[k], 0) / n);
    const c = [0, 1, 2].map((k) => Q.reduce((s, q) => s + q[k], 0) / n);
    let a = 0;
    let b = 0;
    let d = 0;
    const g = [[0, 0, 0], [0, 0, 0]];
    P.forEach((q, i) => {
      const x = q[0] - m[0];
      const y = q[1] - m[1];
      a += x * x; b += x * y; d += y * y;
      for (let k = 0; k < 3; k++) { g[0][k] += x * (Q[i][k] - c[k]); g[1][k] += y * (Q[i][k] - c[k]); }
    });
    const det = a * d - b * b;
    if (Math.abs(det) < 1e-9) return c;
    const u = [0, 1, 2].map((k) => (d * g[0][k] - b * g[1][k]) / det);
    const v = [0, 1, 2].map((k) => (a * g[1][k] - b * g[0][k]) / det);
    const x = p[0] - m[0];
    const y = p[1] - m[1];
    return [0, 1, 2].map((k) => c[k] + u[k] * x + v[k] * y);
  }

  /** Ligand protein dosyasının içinde mi (o zaman PDB metnine yazılır). */
  const inMacro = (env) => !!(env.current() && env.current().info.isMacro);
  const fragOf = () => (frag ? BU().fragment(frag) : null);

  /** Yeni atomun yeri: komşusu olmayan yönde, bağ boyu uzaklıkta (3B). */
  function freeSpot(env, host, el) {
    const at = env.viewer.atoms;
    const h = at[host];
    const P = [h.x, h.y, h.z];
    const nb = (h.bonds || []).map((j) => at[j]).filter(Boolean).map((a) => [a.x - P[0], a.y - P[1], a.z - P[2]]);
    const len = (q) => Math.hypot(q[0], q[1], q[2]) || 1;
    let dir = [1, 0, 0];
    if (nb.length) {
      const s = nb.reduce((q, w) => [q[0] + w[0] / len(w), q[1] + w[1] / len(w), q[2] + w[2] / len(w)], [0, 0, 0]);
      const L = Math.hypot(...s);
      dir = L > 0.2 ? s.map((q) => -q / L) : (() => { const w = nb[0]; const t = Math.abs(w[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]; const c = [w[1] * t[2] - w[2] * t[1], w[2] * t[0] - w[0] * t[2], w[0] * t[1] - w[1] * t[0]]; const n = len(c); return c.map((q) => q / n); })();
    }
    const bond = ({ H: 1.0, C: 1.5, N: 1.45, O: 1.4, S: 1.8, P: 1.8, F: 1.35, Cl: 1.75, Br: 1.9, I: 2.1 }[el] || 1.6);
    return [P[0] + dir[0] * bond, P[1] + dir[1] * bond, P[2] + dir[2] * bond];
  }

  /** Protein içindeki ligandda: parçanın atomlarını hostun boş yönüne taşıyıp yazar. */
  function macroFragment(env, host, f) {
    const spot = freeSpot(env, host, f.atoms[f.anchor][0]);
    const A = f.atoms[f.anchor].slice(1).map(Number);
    const keep = f.atoms.map((_a, k) => k).filter((k) => k !== f.leaving);
    const idx = new Map(keep.map((k, n) => [k, n]));
    const add = keep.map((k) => {
      const a = f.atoms[k];
      return { el: a[0], x: spot[0] + (a[1] - A[0]), y: spot[1] + (a[2] - A[1]), z: spot[2] + (a[3] - A[2]), bond: [] };
    });
    add[idx.get(f.anchor)].bond.push(host);
    for (const [i, j] of f.bonds) if (idx.has(i) && idx.has(j)) add[idx.get(j)].bond.push(-1 - idx.get(i));
    return BU().editMacro({ add }, `${T('Ekle')}: ${BU().fragName(f)}`);
  }

  /** Seçili element ya da parçayı ekler. target: tıklanan öğe, pt: 2B nokta. */
  function add(env, scene, d, target, pt, ev) {
    const f = fragOf();
    const host2d = target && target.kind === 'atom' ? target.id : pivot >= 0 && scene ? pivot : -1;
    if (ev && (ev.ctrlKey || ev.metaKey)) {
      if (target && target.kind === 'atom') { pivot = pivot === target.id ? -1 : target.id; return { pivot }; }
      pivot = -1;
      return { pivot };
    }
    // Boş kâğıt ya da boşluğa tıklama: yeni molekül
    if (host2d < 0) {
      if (!d || (!d.blank && scene)) return { msg: 'Eklemek için bir atoma tıklayın; yeni molekül için boş kâğıt açın.' };
      if (env.current() && env.current().info.isMacro) return { msg: 'Protein açıkken yeni molekül çizilemez; önce boş bir sekme açın.' };
      BU().startWith(f ? { frag: f.id } : { el: element });
      return { fresh: true };
    }
    const host = scene.ligand.atoms[host2d];
    if (host == null) return { msg: 'Bu atom artık yapıda yok.' };
    if (inMacro(env)) {
      const ok = f ? macroFragment(env, host, f) : BU().editMacro({ add: [{ el: element, ...xyz(freeSpot(env, host, element)), bond: [host] }] }, `${T('Ekle')}: ${element}`);
      return ok ? { done: true } : {};
    }
    // Küçük molekül: kurucunun kendi işlemleri (hidrojenler ve geometri doğru kurulur)
    BU().select([host]);
    if (f) BU().addFragment(f, { hydrogen: host });
    else BU().addAtom(element);
    return { done: true };
  }
  const xyz = (p) => ({ x: p[0], y: p[1], z: p[2] });

  function erase(env, scene, target) {
    if (!target) return {};
    if (target.kind === 'bond') return { msg: 'Bağ silmek için Düzenle şeridindeki Bağ aracını kullanın.' };
    if (target.kind !== 'atom') return {};
    const i = scene.ligand.atoms[target.id];
    if (i == null) return {};
    if (scene.ligand.atoms.length < 2) return { msg: 'Yapıda en az bir atom kalmalı.' };
    if (inMacro(env)) return BU().editMacro({ del: [i] }, T('Atom sil')) ? { done: true } : {};
    BU().select([i]);
    BU().deleteSel();
    return { done: true };
  }
  function eraseSel(env, scene) {
    const on = new Set(scene.ligand.atoms);
    const sel = BU()._sel().filter((i) => on.has(i));
    if (!sel.length) return { msg: 'Önce silinecek atomları seçin.' };
    if (sel.length >= scene.ligand.atoms.length) return { msg: 'Yapıda en az bir atom kalmalı.' };
    if (inMacro(env)) return BU().editMacro({ del: sel }, T('Atom sil')) ? { done: true } : {};
    BU().select(sel);
    BU().deleteSel();
    return { done: true };
  }

  /** Ekleme çubuğu: hızlı elementler, bütün elementler ve parça listesi. */
  function tools(env, onChange) {
    const h = M3D.h;
    const el = (e) => h('button', { type: 'button', class: 'ix-tool ix-el', 'data-el': e, 'aria-pressed': String(!frag && element === e), title: `${T('Eklenecek element')}: ${e}`, text: e, onclick: () => { element = e; frag = ''; pick.value = ''; sync(); onChange(); } });
    const btns = QUICK.map(el);
    const more = h('button', { type: 'button', class: 'ix-tool ix-el', id: 'ix-more-el', title: T('Bütün elementler'), text: '…', onclick: (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      M3D.ctxMenu(r.left, r.bottom + 2, [{ head: T('Element') }, ...[...new Set(BU().PT.filter(Boolean))].map((x) => ({ label: x, checked: !frag && element === x, run: () => { element = x; frag = ''; pick.value = ''; sync(); onChange(); } }))]);
    } });
    const pick = h('select', { id: 'ix-frag', 'aria-label': T('Eklenecek parça'), onchange: (e) => { frag = e.target.value; sync(); onChange(); } },
      h('option', { value: '', text: T('Parça yok (tek atom)') }),
      ...BU().fragments().map((g) => h('optgroup', { label: BU().fragName(g) }, ...g.items.map((f) => h('option', { value: f.id, text: BU().fragName(f) })))));
    function sync() { for (const b of btns) b.setAttribute('aria-pressed', String(!frag && element === b.dataset.el)); }
    return [...btns, more, pick];
  }

  M3D.IxEdit = {
    tools, add, erase, eraseSel, place, freeSpot,
    get element() { return element; }, get frag() { return frag; },
    get pivot() { return pivot; }, set pivot(v) { pivot = v; },
    reset() { pivot = -1; },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.IxEdit;
})(typeof window !== 'undefined' ? window : globalThis);
