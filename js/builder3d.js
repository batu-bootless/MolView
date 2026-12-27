/* 3B kurucu çekirdeği: molekül modeli ve düzenleme işlemleri (arayüzden bağımsız, birim testli).
 *
 * Model: { atoms: [{el, x, y, z, charge}], bonds: [{a, b, o}], title }
 * Bütün işlemler yeni bir model döndürür (girdi değişmez); geri al/yinele yığını bu sayede basittir.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const CONV = () => M3D.QmConvert || (typeof require === 'function' ? require('./qm-io/convert.js') : null);

  /* ---------- vektör ---------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const scl = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.sqrt(dot(a, a));
  const unit = (a) => { const n = len(a); return n > 1e-9 ? scl(a, 1 / n) : null; };
  const P = (a) => [a.x, a.y, a.z];
  const DEG = Math.PI / 180;
  function perp(u) {
    const t = Math.abs(u[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    return unit(cross(u, t));
  }
  /** Rodrigues: v'yi birim eksen u etrafında θ döndür */
  function rotate(v, u, th) {
    const c = Math.cos(th), s = Math.sin(th);
    return add(add(scl(v, c), scl(cross(u, v), s)), scl(u, dot(u, v) * (1 - c)));
  }

  /* ---------- öğe verisi ---------- */
  const VALENCE = { H: 1, He: 0, Li: 1, Be: 2, B: 3, C: 4, N: 3, O: 2, F: 1, Ne: 0, Na: 1, Mg: 2, Al: 3, Si: 4, P: 3, S: 2, Cl: 1, Ar: 0, K: 1, Ca: 2, Ga: 3, Ge: 4, As: 3, Se: 2, Br: 1, Kr: 0, Rb: 1, Sr: 2, In: 3, Sn: 4, Sb: 3, Te: 2, I: 1, Xe: 0 };
  const normEl = (t) => {
    const s = String(t || '').replace(/[^A-Za-z]/g, '');
    return s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : 'X';
  };
  const rcov = (el) => { const c = CONV(); return c && c.rcov ? c.rcov(el) : el === 'H' ? 0.31 : 0.76; };
  function bondLength(e1, e2, o = 1) {
    const d = rcov(e1) + rcov(e2);
    return o === 3 ? d - 0.22 : o === 2 ? d - 0.13 : o === 1.5 ? d - 0.07 : d;
  }

  /* ---------- model ---------- */
  const clone = (m) => ({ title: m.title || '', atoms: m.atoms.map((a) => ({ ...a })), bonds: m.bonds.map((b) => ({ ...b })) });
  function empty(title = '') { return { title, atoms: [], bonds: [] }; }
  function neighbors(m, i) {
    const out = [];
    for (const b of m.bonds) { if (b.a === i) out.push(b.b); else if (b.b === i) out.push(b.a); }
    return out;
  }
  const bondIndex = (m, i, j) => m.bonds.findIndex((b) => (b.a === i && b.b === j) || (b.a === j && b.b === i));
  const bondOrderSum = (m, i) => m.bonds.reduce((s, b) => s + (b.a === i || b.b === i ? (b.o === 4 ? 1.5 : b.o) : 0), 0);
  function maxOrder(m, i) { return m.bonds.reduce((s, b) => (b.a === i || b.b === i ? Math.max(s, b.o) : s), 0); }

  /** Değerliğe göre eksik hidrojen sayısı (yük değerliği ayarlar: N⁺ 4, O⁻ 1, C⁻ 3…) */
  function implicitH(m, i) {
    const a = m.atoms[i];
    if (!a || a.el === 'H') return 0;
    let v = VALENCE[a.el];
    if (v == null) return 0;
    const q = a.charge || 0;
    if (q) {
      if (a.el === 'C') v -= Math.abs(q);
      else if (['N', 'P', 'O', 'S', 'Se', 'As'].includes(a.el)) v += q;
      else if (a.el === 'B') v -= q;
      else v -= Math.abs(q);
    }
    // hipervalent S/P: bağ sayısı ilk değerliği aşmışsa üst değerlik
    let s = bondOrderSum(m, i);
    if (s > v && (a.el === 'S' || a.el === 'Se' || a.el === 'Te')) v = s > 4 ? 6 : 4;
    if (s > v && (a.el === 'P' || a.el === 'As')) v = 5;
    if (s > v && ['Cl', 'Br', 'I'].includes(a.el)) v = s > 5 ? 7 : s > 3 ? 5 : 3;
    s = Math.round(s);
    return Math.max(0, v - s);
  }

  /** Atomun hibritleşmesine göre ideal açı */
  function idealAngle(m, i) {
    const mo = maxOrder(m, i);
    // sp: üçlü bağ ya da iki ikili bağ (allen, CO2)
    if (mo === 3 || countDouble(m, i) >= 2) return 180;
    if (mo === 2 || mo === 4) return 120;
    return 109.47;
  }
  const countDouble = (m, i) => m.bonds.filter((b) => (b.a === i || b.b === i) && b.o === 2).length;

  /**
   * i atomuna yeni bir bağ için ideal yön (birim vektör). Var olan komşulara göre VSEPR:
   * 0 komşu: +x; 1: ideal açıda, komşunun komşusuna anti; 2: düzlemsel/dörtyüzlü; 3: kalan dörtyüzlü köşe;
   * ≥4: komşulara en uzak yön (küre örneklemesi).
   */
  function freeDirection(m, i, ang) {
    const A = P(m.atoms[i]);
    const nb = neighbors(m, i);
    const us = nb.map((j) => unit(sub(P(m.atoms[j]), A))).filter(Boolean);
    const theta = (ang || idealAngle(m, i)) * DEG;
    if (!us.length) return [1, 0, 0];
    if (us.length === 1) {
      const u = us[0];
      // komşunun öteki komşusuna göre anti yerleşim
      const j = nb[0];
      const far = neighbors(m, j).filter((k) => k !== i).map((k) => sub(P(m.atoms[k]), P(m.atoms[j])));
      let p = null;
      if (far.length) { const f = far[0]; p = unit(sub(f, scl(u, dot(f, u)))); if (p) p = scl(p, -1); }
      if (theta >= Math.PI - 1e-6) return scl(u, -1);
      // sp2 komşunun düzlemini koru: p, komşunun komşusunun düzleminde ve ona anti
      if (!p) p = perp(u);
      return unit(add(scl(u, Math.cos(theta)), scl(p, Math.sin(theta))));
    }
    if (us.length === 2) {
      const bis = unit(scl(add(us[0], us[1]), -1));
      const n = unit(cross(us[0], us[1]));
      if (!bis) return n || perp(us[0]);
      if (Math.abs(theta - 120 * DEG) < 0.05 || !n) return bis;
      if (theta >= Math.PI - 1e-6) return bis;
      // dörtyüzlü: iki boş köşe ±n tarafında
      const half = 54.735 * DEG;
      return unit(add(scl(bis, Math.cos(half)), scl(n, Math.sin(half))));
    }
    if (us.length === 3) {
      const s = add(add(us[0], us[1]), us[2]);
      const d = unit(scl(s, -1));
      if (d && len(s) > 0.3) return d;
      return unit(cross(sub(us[1], us[0]), sub(us[2], us[0]))) || perp(us[0]);
    }
    // ≥4 komşu: Fibonacci küresinde komşulara en uzak nokta
    let best = null, bestMin = -Infinity;
    const N = 240;
    for (let k = 0; k < N; k++) {
      const z = 1 - (2 * (k + 0.5)) / N, r = Math.sqrt(1 - z * z), ph = k * 2.399963229728653;
      const v = [r * Math.cos(ph), r * Math.sin(ph), z];
      const mn = Math.min(...us.map((u) => Math.acos(Math.max(-1, Math.min(1, dot(u, v))))));
      if (mn > bestMin) { bestMin = mn; best = v; }
    }
    return best;
  }

  /* ---------- düzenleme işlemleri ---------- */
  /** i atomuna bağlı yeni atom; i < 0 ise boş sahneye (ya da merkeze) yerleşir. Döner: {model, index} */
  function addAtom(m0, i, el, { order = 1, charge = 0 } = {}) {
    const m = clone(m0);
    el = normEl(el);
    if (i == null || i < 0 || !m.atoms[i]) {
      const c = m.atoms.length ? centroid(m) : [0, 0, 0];
      const off = m.atoms.length ? [maxExtent(m) + 2, 0, 0] : [0, 0, 0];
      m.atoms.push({ el, x: c[0] + off[0], y: c[1] + off[1], z: c[2] + off[2], charge });
      return { model: m, index: m.atoms.length - 1 };
    }
    const d = freeDirection(m, i);
    const r = bondLength(m.atoms[i].el, el, order);
    const p = add(P(m.atoms[i]), scl(d, r));
    m.atoms.push({ el, x: p[0], y: p[1], z: p[2], charge });
    const k = m.atoms.length - 1;
    m.bonds.push({ a: i, b: k, o: order });
    return { model: m, index: k };
  }
  function centroid(m) {
    const n = m.atoms.length || 1;
    return [0, 1, 2].map((k) => m.atoms.reduce((s, a) => s + P(a)[k], 0) / n);
  }
  function maxExtent(m) {
    const c = centroid(m);
    return Math.max(0, ...m.atoms.map((a) => len(sub(P(a), c))));
  }

  /** Atomları siler (dizin listesi); bağlar yeniden numaralanır */
  function deleteAtoms(m0, list) {
    const del = new Set([].concat(list));
    const map = new Map();
    const atoms = [];
    m0.atoms.forEach((a, i) => { if (!del.has(i)) { map.set(i, atoms.length); atoms.push({ ...a }); } });
    const bonds = m0.bonds.filter((b) => map.has(b.a) && map.has(b.b)).map((b) => ({ a: map.get(b.a), b: map.get(b.b), o: b.o }));
    return { title: m0.title || '', atoms, bonds };
  }

  /** deleteAtoms + eski→yeni dizin eşlemi (silinenler eşlemde yok) */
  function deleteAtomsMap(m0, list) {
    const del = new Set([].concat(list));
    const map = new Map();
    let n = 0;
    m0.atoms.forEach((_, i) => { if (!del.has(i)) map.set(i, n++); });
    return { model: deleteAtoms(m0, [...del]), map };
  }

  /**
   * Listedeki ağır atomların hidrojenlerini değerliğe göre yeniden kurar (bağ derecesi ya da öğe değişince).
   * Döner: {model, map} — map eski ağır atom dizinlerini yeni dizinlere eşler.
   */
  function fixHydrogens(m0, list) {
    const heavy = [].concat(list).filter((i) => m0.atoms[i] && m0.atoms[i].el !== 'H');
    const hs = [];
    for (const i of heavy) for (const k of neighbors(m0, i)) if (m0.atoms[k].el === 'H' && neighbors(m0, k).length === 1) hs.push(k);
    const { model, map } = deleteAtomsMap(m0, hs);
    return { model: addHydrogens(model, heavy.map((i) => map.get(i))), map };
  }

  /** Öğe değiştir; bağ uzunlukları yeni öğeye uyarlanır (uç atomsa) */
  function setElement(m0, i, el) {
    const m = clone(m0);
    el = normEl(el);
    m.atoms[i].el = el;
    const nb = neighbors(m, i);
    if (nb.length === 1) {
      const j = nb[0];
      const b = m.bonds[bondIndex(m, i, j)];
      return setDistance(m, j, i, bondLength(m.atoms[j].el, el, b.o));
    }
    return m;
  }

  /** Bağ derecesi (0: bağı sil, 1–3, 4: aromatik); bağ yoksa kurulur */
  function setBondOrder(m0, i, j, o) {
    const m = clone(m0);
    const k = bondIndex(m, i, j);
    if (o === 0) { if (k >= 0) m.bonds.splice(k, 1); return m; }
    if (k >= 0) m.bonds[k].o = o; else m.bonds.push({ a: i, b: j, o });
    return m;
  }

  function setCharge(m0, i, q) {
    const m = clone(m0);
    m.atoms[i].charge = q;
    return m;
  }

  /** Değerliği tamamlayan hidrojenleri ekler (list verilmezse bütün ağır atomlar) */
  function addHydrogens(m0, list) {
    let m = clone(m0);
    const targets = list ? [].concat(list) : m.atoms.map((_, i) => i);
    for (const i of targets) {
      if (!m.atoms[i] || m.atoms[i].el === 'H') continue;
      let n = implicitH(m, i);
      while (n-- > 0) m = addAtom(m, i, 'H').model;
    }
    return m;
  }

  /** Hidrojenleri siler (list: yalnızca bu ağır atomlara bağlı olanlar; verilmezse tümü) */
  function removeHydrogens(m0, list) {
    const set = list ? new Set([].concat(list)) : null;
    const del = [];
    m0.atoms.forEach((a, i) => {
      if (a.el !== 'H') return;
      if (!set) { del.push(i); return; }
      if (set.has(i) || neighbors(m0, i).some((j) => set.has(j))) del.push(i);
    });
    return deleteAtoms(m0, del);
  }

  /**
   * from–to bağının "to" tarafındaki atomlar (from'dan geçmeden ulaşılanlar).
   * Bağ bir halkadaysa null (taraf ayrılamaz).
   */
  function side(m, from, to) {
    const seen = new Set([to]);
    const stack = [to];
    while (stack.length) {
      const x = stack.pop();
      for (const y of neighbors(m, x)) {
        if (x === to && y === from) continue;
        if (y === from) return null; // halka
        if (!seen.has(y)) { seen.add(y); stack.push(y); }
      }
    }
    return [...seen];
  }
  /** Bağ bir halkada mı (kesilince iki ucu birbirine bağlı kalır). */
  const inRing = (m, a, b) => side(m, a, b) === null;

  /* ---------- atom seçimi ---------- */
  /**
   * Seçimi genişletir. how: 'all' | 'invert' | 'bonds' (komşu atomlar) | 'fragment' (bağlı bileşen) | 'element' (aynı elementten hepsi)
   * | 'residue' (aynı kalıntı; atomlarda res alanı) | 'near' (o.dist Å içindekiler; o.whole: kalıntı bütün alınır) | 'heavy' (hidrojenler düşer).
   */
  function grow(m, sel, how, o = {}) {
    const n = m.atoms.length;
    const on = new Set(sel);
    const every = (f) => m.atoms.map((_a, i) => i).filter(f);
    if (how === 'all') return every(() => true);
    if (how === 'invert') return every((i) => !on.has(i));
    if (how === 'heavy') return [...on].filter((i) => m.atoms[i].el !== 'H').sort((a, b) => a - b);
    if (how === 'element') { const els = new Set(sel.map((i) => m.atoms[i].el)); return every((i) => els.has(m.atoms[i].el)); }
    const residues = (set) => { const r = new Set([...set].map((i) => m.atoms[i].res).filter((x) => x != null)); return every((i) => set.has(i) || r.has(m.atoms[i].res)); };
    if (how === 'residue') return residues(on);
    if (how === 'near') {
      const d = Number(o.dist) > 0 ? Number(o.dist) : 3;
      // Büyük yapıda bütün çiftlere bakmamak için kenarı d olan hücreler
      const cell = new Map();
      const key = (a, x = 0, y = 0, z = 0) => `${Math.floor(a.x / d) + x},${Math.floor(a.y / d) + y},${Math.floor(a.z / d) + z}`;
      m.atoms.forEach((a, i) => { const k = key(a); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); });
      const out = new Set(on);
      for (const i of on) {
        const a = m.atoms[i];
        for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
          for (const j of cell.get(key(a, x, y, z)) || []) {
            const b = m.atoms[j];
            if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 <= d * d) out.add(j);
          }
        }
      }
      return o.whole ? residues(out) : [...out].sort((p, q) => p - q);
    }
    const nb = Array.from({ length: n }, () => []);
    for (const b of m.bonds) { nb[b.a].push(b.b); nb[b.b].push(b.a); }
    const out = new Set(on);
    let edge = [...on];
    do {
      const next = [];
      for (const i of edge) for (const j of nb[i]) if (!out.has(j)) { out.add(j); next.push(j); }
      edge = next;
    } while (how === 'fragment' && edge.length);
    return [...out].sort((a, b) => a - b);
  }
  /** Ekran noktalarından dikdörtgenin içinde kalanların dizinleri. */
  function inBox(points, r) {
    const x0 = Math.min(r.x0, r.x1), x1 = Math.max(r.x0, r.x1), y0 = Math.min(r.y0, r.y1), y1 = Math.max(r.y0, r.y1);
    return points.map((p, i) => (p && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 ? i : -1)).filter((i) => i >= 0);
  }
  /** 1'den başlayan numara listesi: [0, 1, 2, 7] → "1-3, 8" (iş penceresindeki atom listelerinin biçimi). */
  function rangeText(sel) {
    const v = [...new Set(sel)].sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < v.length; i++) {
      const s = i;
      while (i + 1 < v.length && v[i + 1] === v[i] + 1) i++;
      out.push(i - s >= 2 ? `${v[s] + 1}-${v[i] + 1}` : v.slice(s, i + 1).map((x) => x + 1).join(', '));
    }
    return out.join(', ');
  }

  /** Hareket edecek taraf: önce "to" tarafı; halkadaysa yalnızca "to" atomu (ve ona bağlı hidrojenler) */
  function movable(m, from, to) {
    const s = side(m, from, to);
    if (s) return s;
    return [to, ...neighbors(m, to).filter((k) => k !== from && m.atoms[k].el === 'H' && neighbors(m, k).length === 1)];
  }

  function distance(m, i, j) { return len(sub(P(m.atoms[i]), P(m.atoms[j]))); }
  function angle(m, i, j, k) {
    const u = unit(sub(P(m.atoms[i]), P(m.atoms[j]))), v = unit(sub(P(m.atoms[k]), P(m.atoms[j])));
    return Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) / DEG;
  }
  function dihedral(m, i, j, k, l) {
    const p = [i, j, k, l].map((x) => P(m.atoms[x]));
    const b0 = sub(p[0], p[1]), b1 = unit(sub(p[2], p[1])), b2 = sub(p[3], p[2]);
    const v = sub(b0, scl(b1, dot(b0, b1))), w = sub(b2, scl(b1, dot(b2, b1)));
    return Math.atan2(dot(cross(b1, v), w), dot(v, w)) / DEG;
  }

  function moveSet(m, idx, fn) {
    for (const k of idx) { const q = fn(P(m.atoms[k])); m.atoms[k].x = q[0]; m.atoms[k].y = q[1]; m.atoms[k].z = q[2]; }
  }
  /** i–j uzaklığını d yapar; j tarafı hareket eder */
  function setDistance(m0, i, j, d) {
    const m = clone(m0);
    const u = unit(sub(P(m.atoms[j]), P(m.atoms[i]))) || [1, 0, 0];
    const delta = scl(u, d - distance(m, i, j));
    moveSet(m, movable(m, i, j), (q) => add(q, delta));
    return m;
  }
  /** i–j–k açısını θ yapar; k tarafı j etrafında döner */
  function setAngle(m0, i, j, k, deg) {
    const m = clone(m0);
    const J = P(m.atoms[j]);
    const u = sub(P(m.atoms[i]), J), v = sub(P(m.atoms[k]), J);
    const ax = unit(cross(u, v)) || perp(unit(u) || [1, 0, 0]);
    const d = (deg - angle(m, i, j, k)) * DEG;
    const ids = movable(m, j, k).filter((x) => x !== i);
    moveSet(m, ids, (q) => add(J, rotate(sub(q, J), ax, d)));
    return m;
  }
  /** i–j–k–l dihedralini φ yapar; k tarafı (l ile birlikte) j–k ekseni etrafında döner */
  function setDihedral(m0, i, j, k, l, deg) {
    const m = clone(m0);
    const J = P(m.atoms[j]), K = P(m.atoms[k]);
    const ax = unit(sub(K, J));
    if (!ax) return m;
    const d = (deg - dihedral(m, i, j, k, l)) * DEG;
    let ids = side(m, j, k);
    if (!ids) ids = movable(m, k, l);
    ids = ids.filter((x) => x !== j && x !== i);
    moveSet(m, ids, (q) => add(K, rotate(sub(q, K), ax, d)));
    return m;
  }

  /** Ayna görüntüsü (x → −x): enantiyomer */
  function mirror(m0) {
    const m = clone(m0);
    const c = centroid(m);
    m.atoms.forEach((a) => { a.x = 2 * c[0] - a.x; });
    return m;
  }

  /**
   * Parça bağlama. frag: {atoms:[[el,x,y,z]], bonds:[[a,b,o]], anchor, leaving}
   * anchor: parçanın bağlanan atomu, leaving: anchor'a bağlı ve atılacak yer tutucu (H).
   * at: hedef atom. Hedef H ise o H parçayla değiştirilir; ağır atomsa ona bağlı bir H değiştirilir
   * (H yoksa boş bir yöne bağlanır). Parça bağ ekseni etrafında çakışmayı en aza indirecek açıda döndürülür.
   * Döner: {model, added: [yeni atom dizinleri]}
   */
  function attachFragment(m0, at, frag) {
    let m = clone(m0);
    let host = at, hRemove = -1;
    if (m.atoms[at] && m.atoms[at].el === 'H' && neighbors(m, at).length === 1) { hRemove = at; host = neighbors(m, at)[0]; }
    else if (m.atoms[at]) {
      const hs = neighbors(m, at).filter((k) => m.atoms[k].el === 'H');
      if (hs.length) hRemove = hs[hs.length - 1];
    }
    const H = m.atoms[host] ? P(m.atoms[host]) : [0, 0, 0];
    let dir;
    if (hRemove >= 0) dir = unit(sub(P(m.atoms[hRemove]), H));
    else if (m.atoms[host]) dir = freeDirection(m, host);
    else dir = [1, 0, 0];
    // parça koordinatları: anchor başa, anchor→leaving yönü −dir'e hizalanır
    const fa = frag.atoms.map((a) => [a[0], +a[1], +a[2], +a[3]]);
    const A = fa[frag.anchor].slice(1);
    let fl = frag.leaving != null ? unit(sub(fa[frag.leaving].slice(1), A)) : null;
    if (!fl) fl = [-1, 0, 0];
    // fl'yi −dir'e götüren döndürme
    const target = scl(dir, -1);
    const R = alignRot(fl, target);
    const anchorEl = fa[frag.anchor][0];
    const blen = m.atoms[host] ? bondLength(m.atoms[host].el, anchorEl, 1) : 0;
    const base = add(H, scl(dir, blen));
    const keep = fa.map((_, k) => k).filter((k) => k !== frag.leaving);
    // ikinci burulma: anchor–(ilk ağır komşu) bağının ötesi döndürülebilir (halka değilse)
    const fnb = (k) => frag.bonds.filter((b) => b[0] === k || b[1] === k).map((b) => (b[0] === k ? b[1] : b[0]));
    const k2 = fnb(frag.anchor).find((k) => k !== frag.leaving && fa[k][0] !== 'H');
    let beyond = null;
    if (k2 != null) {
      const seen = new Set([k2]), st = [k2];
      while (st.length && beyond !== false) {
        const x = st.pop();
        for (const y of fnb(x)) {
          if (x === k2 && y === frag.anchor) continue;
          if (y === frag.anchor) { beyond = false; break; }
          if (!seen.has(y)) { seen.add(y); st.push(y); }
        }
      }
      if (beyond !== false) beyond = seen;
    }
    const ax2 = beyond ? unit(sub(fa[k2].slice(1), A)) : null;
    const placed = (phi, psi) => keep.map((k) => {
      let v = sub(fa[k].slice(1), A);
      if (psi && beyond && beyond.has(k) && ax2) { const o = sub(fa[k2].slice(1), A); v = add(o, rotate(sub(v, o), ax2, psi)); }
      return add(base, rotate(R(v), dir, phi));
    });
    // çakışma: parçanın atomları ile kalan atomlar (ve parçanın kendi döndürülen kısmı) arasındaki en küçük uzaklığı büyüt
    const others = m.atoms.map((a, i) => i).filter((i) => i !== hRemove && i !== host).map((i) => P(m.atoms[i]));
    const movedIdx = beyond ? keep.map((k, n) => (beyond.has(k) ? n : -1)).filter((n) => n >= 0) : [];
    const fixedIdx = beyond ? keep.map((k, n) => (!beyond.has(k) && k !== k2 ? n : -1)).filter((n) => n >= 0) : [];
    const score = (pts) => {
      let mn = Infinity;
      for (const p of pts) for (const q of others) mn = Math.min(mn, len(sub(p, q)));
      for (const i of movedIdx) for (const j of fixedIdx) if (j !== keep.indexOf(frag.anchor)) mn = Math.min(mn, len(sub(pts[i], pts[j])) + 0.5);
      return mn;
    };
    let bestPhi = 0, bestPsi = 0, bestScore = score(placed(0, 0));
    const psis = beyond && ax2 ? [0, 60, 120, 180, 240, 300] : [0];
    for (const ps of psis) for (let s = 0; s < 24; s++) {
      const phi = (s * 15) * DEG, psi = ps * DEG;
      const sc = score(placed(phi, psi));
      if (sc > bestScore + 1e-6) { bestScore = sc; bestPhi = phi; bestPsi = psi; }
    }
    const pts = placed(bestPhi, bestPsi);
    const offset = m.atoms.length;
    const map = new Map();
    keep.forEach((k, n) => { map.set(k, offset + n); m.atoms.push({ el: fa[k][0], x: pts[n][0], y: pts[n][1], z: pts[n][2], charge: (frag.charges && frag.charges[k]) || 0 }); });
    for (const [a, b, o] of frag.bonds) if (map.has(a) && map.has(b)) m.bonds.push({ a: map.get(a), b: map.get(b), o: o || 1 });
    if (m0.atoms[host]) m.bonds.push({ a: host, b: map.get(frag.anchor), o: 1 });
    const added = keep.map((k) => map.get(k));
    if (hRemove >= 0) {
      m = deleteAtoms(m, [hRemove]);
      for (let n = 0; n < added.length; n++) if (added[n] > hRemove) added[n]--;
    }
    return { model: m, added };
  }
  /** a birim vektörünü b'ye götüren döndürme işlevi */
  function alignRot(a, b) {
    const ua = unit(a), ub = unit(b);
    const c = dot(ua, ub);
    if (c > 1 - 1e-9) return (v) => v.slice();
    if (c < -1 + 1e-9) { const p = perp(ua); return (v) => rotate(v, p, Math.PI); }
    const ax = unit(cross(ua, ub));
    const th = Math.acos(Math.max(-1, Math.min(1, c)));
    return (v) => rotate(v, ax, th);
  }

  /** Bütün bir molekülü (parça kütüphanesindeki tam molekül) sahneye ekler: mevcut yapının yanına */
  function addMolecule(m0, frag, offset) {
    const m = clone(m0);
    const fa = frag.atoms.map((a) => [a[0], +a[1], +a[2], +a[3]]);
    const fc = [0, 1, 2].map((k) => fa.reduce((s, a) => s + a[k + 1], 0) / fa.length);
    const shift = offset || (m.atoms.length ? add(sub(centroid(m), fc), [maxExtent(m) + 3, 0, 0]) : scl(fc, -1));
    const base = m.atoms.length;
    fa.forEach((a, k) => m.atoms.push({ el: a[0], x: a[1] + shift[0], y: a[2] + shift[1], z: a[3] + shift[2], charge: (frag.charges && frag.charges[k]) || 0 }));
    for (const [a, b, o] of frag.bonds) m.bonds.push({ a: base + a, b: base + b, o: o || 1 });
    return { model: m, added: fa.map((_, k) => base + k) };
  }

  /* ---------- açık çözücü ---------- */
  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  function randomRotation(r) {
    // tekdüze rastgele kuaterniyon (Shoemake)
    const u1 = r(), u2 = r(), u3 = r();
    const q = [Math.sqrt(1 - u1) * Math.sin(2 * Math.PI * u2), Math.sqrt(1 - u1) * Math.cos(2 * Math.PI * u2), Math.sqrt(u1) * Math.sin(2 * Math.PI * u3), Math.sqrt(u1) * Math.cos(2 * Math.PI * u3)];
    const [x, y, z, w] = q;
    return (v) => [
      (1 - 2 * (y * y + z * z)) * v[0] + 2 * (x * y - z * w) * v[1] + 2 * (x * z + y * w) * v[2],
      2 * (x * y + z * w) * v[0] + (1 - 2 * (x * x + z * z)) * v[1] + 2 * (y * z - x * w) * v[2],
      2 * (x * z - y * w) * v[0] + 2 * (y * z + x * w) * v[1] + (1 - 2 * (x * x + y * y)) * v[2],
    ];
  }
  /**
   * Çözünen çevresine n çözücü molekülü yerleştirir: rastgele konum ve yönelim (tohumlu), her atom çiftinde
   * en az minDist (Å, ağır atomlar arası; H içeren çiftte 0,75 katı). Yerleşemeyenler sayılır.
   * Döner: {model, placed, requested, added}
   */
  function solvate(m0, solvent, n, { seed = 7, shell = 4.0, minDist = 2.6, tries = 400 } = {}) {
    let m = clone(m0);
    const r = rng(seed);
    const sa = solvent.atoms.map((a) => [a[0], +a[1], +a[2], +a[3]]);
    const sc = [0, 1, 2].map((k) => sa.reduce((s, a) => s + a[k + 1], 0) / sa.length);
    const rel = sa.map((a) => [a[0], a[1] - sc[0], a[2] - sc[1], a[3] - sc[2]]);
    const solRad = Math.max(...rel.map((a) => len(a.slice(1))));
    const c = m.atoms.length ? centroid(m) : [0, 0, 0];
    const R0 = (m.atoms.length ? maxExtent(m) : 0) + solRad + minDist;
    const added = [];
    let placed = 0;
    const tooClose = (pts) => {
      for (const p of pts) {
        for (const a of m.atoms) {
          const d = len(sub(p.r, P(a)));
          const lim = p.el === 'H' || a.el === 'H' ? minDist * 0.75 : minDist;
          if (d < lim) return true;
        }
      }
      return false;
    };
    for (let s = 0; s < n; s++) {
      let ok = false;
      for (let t = 0; t < tries && !ok; t++) {
        // kabuk: çözünen yarıçapının ötesinde [R0, R0 + shell + büyüme]
        const grow = Math.floor(placed / 8) * 1.5;
        const rad = R0 + r() * (shell + grow);
        const z = 2 * r() - 1, ph = 2 * Math.PI * r(), q = Math.sqrt(1 - z * z);
        const ctr = add(c, scl([q * Math.cos(ph), q * Math.sin(ph), z], rad));
        const rot = randomRotation(r);
        const pts = rel.map((a) => ({ el: a[0], r: add(ctr, rot(a.slice(1))) }));
        // çözüneni boşta bırakmamak için en yakın çözünen atomuna uzaklık ≤ minDist + shell
        if (tooClose(pts)) continue;
        const base = m.atoms.length;
        pts.forEach((p) => m.atoms.push({ el: p.el, x: p.r[0], y: p.r[1], z: p.r[2], charge: 0 }));
        for (const [a, b, o] of solvent.bonds) m.bonds.push({ a: base + a, b: base + b, o: o || 1 });
        pts.forEach((_, k) => added.push(base + k));
        ok = true;
        placed++;
      }
    }
    m = { ...m };
    return { model: m, placed, requested: n, added };
  }

  /* ---------- dönüşümler ---------- */
  /** Mol dosyası (V2000 ya da V3000) → model */
  function fromMolblock(text) {
    const L = String(text || '').replace(/\r/g, '').split('\n');
    const title = (L[0] || '').trim();
    const counts = L[3] || '';
    const m = empty(title);
    if (/V3000/.test(counts)) {
      let mode = '';
      for (const raw of L.slice(4)) {
        const l = raw.replace(/^M {2}V30 /, '').trim();
        if (/^BEGIN ATOM/.test(l)) { mode = 'a'; continue; }
        if (/^BEGIN BOND/.test(l)) { mode = 'b'; continue; }
        if (/^END/.test(l)) { mode = ''; continue; }
        const f = l.split(/\s+/);
        if (mode === 'a' && f.length >= 5) {
          const chg = /CHG=(-?\d+)/.exec(l);
          m.atoms.push({ el: normEl(f[1]), x: +f[2], y: +f[3], z: +f[4], charge: chg ? +chg[1] : 0 });
        } else if (mode === 'b' && f.length >= 4) m.bonds.push({ a: +f[2] - 1, b: +f[3] - 1, o: +f[1] });
      }
      return m;
    }
    const na = parseInt(counts.slice(0, 3), 10) || 0, nb = parseInt(counts.slice(3, 6), 10) || 0;
    const CHG = { 1: 3, 2: 2, 3: 1, 5: -1, 6: -2, 7: -3 };
    for (let k = 0; k < na; k++) {
      const l = L[4 + k] || '';
      const code = parseInt(l.slice(36, 39), 10) || 0;
      m.atoms.push({ el: normEl(l.slice(31, 34)), x: +l.slice(0, 10), y: +l.slice(10, 20), z: +l.slice(20, 30), charge: CHG[code] || 0 });
    }
    for (let k = 0; k < nb; k++) {
      const l = L[4 + na + k] || '';
      m.bonds.push({ a: parseInt(l.slice(0, 3), 10) - 1, b: parseInt(l.slice(3, 6), 10) - 1, o: parseInt(l.slice(6, 9), 10) || 1 });
    }
    // M  CHG satırları atom bloğundaki yükü geçersiz kılar
    let chgSeen = false;
    for (const l of L.slice(4 + na + nb)) {
      if (/^M {2}END/.test(l)) break;
      if (/^M {2}CHG/.test(l)) {
        if (!chgSeen) { m.atoms.forEach((a) => { a.charge = 0; }); chgSeen = true; }
        const f = l.trim().split(/\s+/).slice(3);
        for (let k = 0; k + 1 < f.length; k += 2) { const a = m.atoms[+f[k] - 1]; if (a) a.charge = +f[k + 1]; }
      }
    }
    return m;
  }

  /** Model → V2000 mol dosyası (999 atom/bağ üstünde V3000) */
  function toMolblock(m) {
    const f = (v) => v.toFixed(4).padStart(10);
    const head = [(m.title || '').slice(0, 78), '  MolView 3D', ''];
    if (m.atoms.length > 999 || m.bonds.length > 999) {
      const out = [...head, '  0  0  0     0  0            999 V3000', 'M  V30 BEGIN CTAB', `M  V30 COUNTS ${m.atoms.length} ${m.bonds.length} 0 0 0`, 'M  V30 BEGIN ATOM'];
      m.atoms.forEach((a, i) => out.push(`M  V30 ${i + 1} ${a.el} ${a.x.toFixed(4)} ${a.y.toFixed(4)} ${a.z.toFixed(4)} 0${a.charge ? ` CHG=${a.charge}` : ''}`));
      out.push('M  V30 END ATOM', 'M  V30 BEGIN BOND');
      m.bonds.forEach((b, i) => out.push(`M  V30 ${i + 1} ${b.o} ${b.a + 1} ${b.b + 1}`));
      out.push('M  V30 END BOND', 'M  V30 END CTAB', 'M  END');
      return `${out.join('\n')}\n`;
    }
    const out = [...head, `${String(m.atoms.length).padStart(3)}${String(m.bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`];
    for (const a of m.atoms) out.push(`${f(a.x)}${f(a.y)}${f(a.z)} ${a.el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`);
    for (const b of m.bonds) out.push(`${String(b.a + 1).padStart(3)}${String(b.b + 1).padStart(3)}${String(b.o).padStart(3)}  0`);
    const ch = m.atoms.map((a, i) => [i + 1, a.charge || 0]).filter((x) => x[1]);
    for (let k = 0; k < ch.length; k += 8) {
      const part = ch.slice(k, k + 8);
      out.push(`M  CHG${String(part.length).padStart(3)}${part.map(([i, q]) => `${String(i).padStart(4)}${String(q).padStart(4)}`).join('')}`);
    }
    out.push('M  END');
    return `${out.join('\n')}\n`;
  }

  /** Atom listesinden (xyz, pdb…) model: bağlar kovalent yarıçaplardan (tek bağ) */
  function fromAtoms(atoms, title = '') {
    const m = empty(title);
    for (const a of atoms) {
      if (Array.isArray(a)) m.atoms.push({ el: normEl(a[0]), x: +a[1], y: +a[2], z: +a[3], charge: 0 });
      else m.atoms.push({ el: normEl(a.el || a.elem || a.symbol), x: +a.x, y: +a.y, z: +a.z, charge: +(a.charge || 0) || 0 });
    }
    const c = CONV();
    if (c && c.bondsOf) {
      for (const b of c.bondsOf(m.atoms.map((a) => [a.el, a.x, a.y, a.z]))) {
        const [i, j, o] = Array.isArray(b) ? b : [b.a, b.b, b.o];
        m.bonds.push({ a: i, b: j, o: o || 1 });
      }
    }
    return m;
  }

  function toXYZ(m) {
    return `${m.atoms.length}\n${m.title || ''}\n${m.atoms.map((a) => `${a.el.padEnd(3)}${a.x.toFixed(6).padStart(13)}${a.y.toFixed(6).padStart(13)}${a.z.toFixed(6).padStart(13)}`).join('\n')}\n`;
  }
  function formula(m) {
    const cnt = {};
    for (const a of m.atoms) cnt[a.el] = (cnt[a.el] || 0) + 1;
    const keys = Object.keys(cnt);
    const order = cnt.C ? ['C', 'H', ...keys.filter((k) => k !== 'C' && k !== 'H').sort()] : keys.sort();
    return order.filter((k) => cnt[k]).map((k) => `${k}${cnt[k] > 1 ? cnt[k] : ''}`).join('');
  }
  function netCharge(m) { return m.atoms.reduce((s, a) => s + (a.charge || 0), 0); }

  /** Değerlik denetimi: [{i, el, have, want}] (eksik ya da fazla bağlı atomlar) */
  function valenceIssues(m) {
    const out = [];
    m.atoms.forEach((a, i) => {
      if (VALENCE[a.el] == null) return;
      const ih = implicitH(m, i);
      if (ih > 0 && a.el !== 'H') out.push({ i, el: a.el, missing: ih });
      if (a.el === 'H' && neighbors(m, i).length > 1) out.push({ i, el: a.el, extra: neighbors(m, i).length - 1 });
    });
    return out;
  }

  /* ---------- geri al / yinele ---------- */
  function history(initial, limit = 100) {
    const undo = [], redo = [];
    let cur = initial;
    return {
      get current() { return cur; },
      push(m) { undo.push(cur); if (undo.length > limit) undo.shift(); redo.length = 0; cur = m; return cur; },
      undo() { if (!undo.length) return null; redo.push(cur); cur = undo.pop(); return cur; },
      redo() { if (!redo.length) return null; undo.push(cur); cur = redo.pop(); return cur; },
      get canUndo() { return undo.length > 0; },
      get canRedo() { return redo.length > 0; },
      reset(m) { undo.length = 0; redo.length = 0; cur = m; },
      /** Verilen modele (aynı nesne) gider; geçmişte yoksa null. */
      goto(m) {
        if (cur === m) return cur;
        if (undo.includes(m)) { while (cur !== m) { redo.push(cur); cur = undo.pop(); } return cur; }
        if (redo.includes(m)) { while (cur !== m) { undo.push(cur); cur = redo.pop(); } return cur; }
        return null;
      },
    };
  }

  M3D.Build = {
    VALENCE, empty, clone, neighbors, bondIndex, implicitH, freeDirection, bondLength,
    addAtom, deleteAtoms, deleteAtomsMap, fixHydrogens, setElement, setBondOrder, setCharge, addHydrogens, removeHydrogens,
    side, movable, inRing, grow, inBox, rangeText, distance, angle, dihedral, setDistance, setAngle, setDihedral, mirror,
    attachFragment, addMolecule, solvate, fromMolblock, toMolblock, fromAtoms, toXYZ, formula, netCharge, valenceIssues, history,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Build;
})(typeof window !== 'undefined' ? window : globalThis);
