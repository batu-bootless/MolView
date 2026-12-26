/*
 * Yapı araması sorgusu → ön eleme planı (electron/xl-scan.wasm için). Saf JavaScript.
 *
 * Plan yalnız GEREKLİ koşulları taşır: tanınmayan her SMARTS ölçütü "fark etmez" sayılır. Böylece plan
 * eşleşen bir molekülü asla elemez; geçenleri kimya motoru kesin olarak denetler.
 *
 *   compile({ kind: 'smiles' | 'smarts', text }) → { atoms: [{ mask, charge, h, d, x, r, iso, from, bond, close }], full } | null
 *   write(plan, exports)  → planı tarayıcının belleğine yazar
 */
'use strict';

const SYM = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' ');
const Z = new Map(SYM.map((s, i) => [s, i + 1]));
const AROM = new Map([['b', 5], ['c', 6], ['n', 7], ['o', 8], ['p', 15], ['s', 16], ['as', 33], ['se', 34], ['te', 52], ['si', 14]]);
const FULL = (1n << 256n) - 1n;
const LOW = (1n << 128n) - 1n;
const HIGH = FULL ^ LOW;
const bit = (n) => 1n << BigInt(n);
const both = (z) => bit(z) | bit(z + 128);
const B = { '-': 1, '=': 2, '#': 4, ':': 8 };
const ANY = 31;

class Unsupported extends Error {}

/* ---------- atom ölçütleri ---------- */
// Tek ölçüt → { mask, charge?, h?, d?, x?, r? }; sınırlayamadığı ölçüt için boş nesne
function primitive(s, i, smiles) {
  const num = (j) => {
    let k = j;
    while (/\d/.test(s[k] || '')) k++;
    return [k > j ? Number(s.slice(j, k)) : null, k];
  };
  const c = s[i];
  if (c === '$') { // $(…): ilk atomu bu atomdur
    let depth = 0;
    let k = i + 1;
    do {
      if (s[k] === '(') depth++;
      else if (s[k] === ')') depth--;
      k++;
      if (k > s.length) throw new Unsupported('ayraç');
    } while (depth);
    const inner = firstAtom(s.slice(i + 2, k - 1));
    return [inner, k];
  }
  if (c === '*') return [smiles ? { mask: both(0) } : {}, i + 1]; // SMILES sorgusunda * yalnız * ile eşleşir
  if (c === '#') {
    const [n, k] = num(i + 1);
    if (n === null || n > 118) return [{}, k];
    return [{ mask: both(n) }, k];
  }
  if (/\d/.test(c)) { // izotop
    const [n, k] = num(i);
    return [n ? { iso: 1 } : {}, k];
  }
  if (c === '+' || c === '-') {
    let k = i + 1;
    let n = 1;
    if (/\d/.test(s[k] || '')) [n, k] = num(k);
    else while (s[k] === c) { n++; k++; }
    return [{ charge: c === '+' ? n : -n }, k];
  }
  if (c === '@') { // kiralite
    let k = i + 1;
    while (s[k] === '@' || s[k] === '?') k++;
    const m = /^(TH|AL|SP|TB|OH)\d+/.exec(s.slice(k));
    return [{}, k + (m ? m[0].length : 0)];
  }
  if (c === ':') return [{}, num(i + 1)[1]]; // atom eşleme numarası
  // İki harfli element (Cl, Br, Na…): SMARTS'ta da önce iki harfliye bakılır
  const two = s.slice(i, i + 2);
  if (/^[A-Z][a-z]$/.test(two) && Z.has(two)) return [{ mask: smiles ? both(Z.get(two)) : bit(Z.get(two)) }, i + 2];
  if (/^[a-z]{2}$/.test(two) && AROM.has(two)) return [{ mask: smiles ? both(AROM.get(two)) : bit(AROM.get(two) + 128) }, i + 2];
  if (!smiles) {
    if (c === 'A') return [{ mask: LOW }, i + 1];
    if (c === 'a') return [{ mask: HIGH }, i + 1];
    if (/[DXHhvRrxkzZ^d]/.test(c)) {
      const [n, k] = num(i + 1);
      if (s[k] === '{') { // aralık: D{2-4}
        const e = s.indexOf('}', k);
        if (e < 0) throw new Unsupported('aralık');
        return [{}, e + 1];
      }
      if (c === 'D') return [{ d: n === null ? 1 : n }, k];
      if (c === 'X') return [{ x: n === null ? 1 : n }, k];
      if (c === 'H') return [n === null && atomH(s, i) ? { mask: both(1) } : { h: n === null ? 1 : n }, k];
      if (c === 'R') return [n === 0 ? { r: 0 } : { r: 1 }, k];
      if (c === 'r') return [n === 0 ? { r: 0 } : { r: 1 }, k];
      return [{}, k];
    }
  } else if (c === 'H') {
    if (i === 0) return [{ mask: both(1) }, 1];
    return [{}, num(i + 1)[1]]; // SMILES sorgusunda H sayısı ölçüt değildir
  }
  if (Z.has(c)) return [{ mask: smiles ? both(Z.get(c)) : bit(Z.get(c)) }, i + 1];
  if (AROM.has(c)) return [{ mask: smiles ? both(AROM.get(c)) : bit(AROM.get(c) + 128) }, i + 1];
  throw new Unsupported(`ölçüt ${c}`);
}
// [H], [2H], [H+]: hidrojen atomunun kendisi
const atomH = (s, i) => /^\d*$/.test(s.slice(0, i)) && /^H([+-]\d*)?(:\d+)?$/.test(s.slice(i));

const KEYS = ['charge', 'h', 'd', 'x', 'r', 'iso'];
const and = (a, b) => {
  const o = { mask: (a.mask ?? FULL) & (b.mask ?? FULL) };
  for (const k of KEYS) {
    if (a[k] !== undefined && b[k] !== undefined && a[k] !== b[k]) o.mask = 0n;
    o[k] = a[k] !== undefined ? a[k] : b[k];
  }
  return o;
};
const or = (a, b) => {
  const o = { mask: (a.mask ?? FULL) | (b.mask ?? FULL) };
  for (const k of KEYS) if (a[k] === b[k]) o[k] = a[k];
  return o;
};
function not(a) {
  const keys = KEYS.filter((k) => a[k] !== undefined);
  // Yalnız atom türü ölçütünün tersi bilinir ($(…) için kullanılmaz)
  if (!keys.length && a.mask !== undefined) return { mask: FULL ^ a.mask };
  if (keys.length === 1 && keys[0] === 'r' && a.mask === undefined) return { r: 1 - a.r };
  return {};
}

// Köşeli ayracın içi: ';' < ',' < '&' (ve bitişik) < '!'
function bracket(s, smiles) {
  let low = {};
  let alt = null;
  let cur = {};
  let i = 0;
  const flushOr = () => { alt = alt ? or(alt, cur) : cur; cur = {}; };
  while (i < s.length) {
    const c = s[i];
    if (c === ';') { flushOr(); low = and(low, alt); alt = null; i++; continue; }
    if (c === ',') { flushOr(); i++; continue; }
    if (c === '&') { i++; continue; }
    let neg = false;
    while (s[i] === '!') { neg = !neg; i++; }
    const rec = s[i] === '$';
    const [p, k] = primitive(s, i, smiles);
    if (k <= i) throw new Unsupported('ölçüt');
    i = k;
    cur = and(cur, neg ? (rec ? {} : not(p)) : p);
  }
  flushOr();
  return and(low, alt);
}

/* ---------- bağlar ---------- */
function bondExpr(s) {
  // ';' < ',' < '&' < '!'
  const one = (t) => {
    let m = ANY;
    let i = 0;
    while (i < t.length) {
      let neg = false;
      while (t[i] === '!') { neg = !neg; i++; }
      const c = t[i++];
      if (c === '&') continue;
      if (c === '-' && t[i] === '>') { i++; m &= 16; continue; }
      if (c === '<' && t[i] === '-') { i++; m &= 16; continue; }
      if (c === '/' || c === '\\') { if (t[i] === '?') i++; m &= neg ? ANY : 1 | 8; continue; }
      if (B[c]) m &= neg ? ANY ^ B[c] : B[c] | 16;
      else if (c !== '~' && c !== '@') throw new Unsupported(`bağ ${c}`);
    }
    return m;
  };
  return s.split(';').reduce((m, x) => m & x.split(',').reduce((n, y) => n | one(y), 0), ANY);
}

/* ---------- ayrıştırma ---------- */
function parse(text, smiles) {
  const atoms = [];
  const bonds = [];
  const stack = [];
  const ring = new Map();
  let prev = -1;
  let bond = '';
  let i = 0;
  const implicit = (a, b) => {
    // SMILES: iki aromatik atom arası aromatik, değilse tek bağ. SMARTS: tek ya da aromatik
    if (!smiles) return 1 | 8 | 16;
    return atoms[a].arom && atoms[b].arom ? 8 | 16 : 1 | 16;
  };
  const add = (a, arom) => {
    a.arom = arom;
    atoms.push(a);
    const n = atoms.length - 1;
    if (prev >= 0) bonds.push([prev, n, bond ? bondExpr(bond) : implicit(prev, n)]);
    prev = n;
    bond = '';
  };
  while (i < text.length) {
    const c = text[i];
    if (c === '[') {
      let k = i + 1;
      let d = 0; // özyineli $(…) içinde köşeli ayraç olabilir
      while (k < text.length && !(text[k] === ']' && !d)) {
        if (text[k] === '[') d++;
        else if (text[k] === ']') d--;
        k++;
      }
      if (k >= text.length) throw new Unsupported('ayraç');
      const inner = text.slice(i + 1, k);
      add(bracket(inner, smiles), /^\d*[a-z]/.test(inner));
      i = k + 1;
    } else if (/[A-Za-z*]/.test(c)) {
      const two = text.slice(i, i + 2);
      if (two === 'Cl' || two === 'Br') { add({ mask: smiles ? both(Z.get(two)) : bit(Z.get(two)) }, false); i += 2; continue; }
      if (c !== '*' && !'BCNOPSFIbcnopsAa'.includes(c)) throw new Unsupported(`atom ${c}`);
      const [p] = primitive(c, 0, smiles);
      add(p, /[a-z]/.test(c));
      i++;
    } else if (/\d/.test(c) || c === '%') {
      let n;
      if (c === '%' && text[i + 1] === '(') { const e = text.indexOf(')', i); n = text.slice(i + 2, e); i = e + 1; }
      else if (c === '%') { n = text.slice(i + 1, i + 3); i += 3; }
      else { n = c; i++; }
      n = Number(n);
      if (ring.has(n)) {
        const [a, bt] = ring.get(n);
        ring.delete(n);
        const t = bond || bt;
        bonds.push([a, prev, t ? bondExpr(t) : implicit(a, prev)]);
      } else ring.set(n, [prev, bond]);
      bond = '';
    } else if (c === '(') { stack.push(prev); i++; } else if (c === ')') { prev = stack.pop(); if (prev === undefined) prev = -1; i++; } else if (c === '.') { prev = -1; bond = ''; i++; } else if (/[-=#:~@!&,;/\\<>$?]/.test(c)) { bond += c; i++; } else throw new Unsupported(`simge ${c}`);
  }
  if (ring.size) throw new Unsupported('halka');
  return { atoms, bonds };
}
function firstAtom(text) {
  const g = parse(text, false);
  const { mask, charge, h, d, x, r, iso } = g.atoms[0] || {};
  return { mask, charge, h, d, x, r, iso };
}

/** Sorguyu tarama planına çevirir; plan çıkarılamazsa null (o zaman her satır denetlenir). */
function compile({ kind, text }) {
  const smiles = kind === 'smiles';
  let g;
  try {
    g = parse(String(text).trim(), smiles);
  } catch (e) {
    if (e instanceof Unsupported) return null;
    throw e;
  }
  // Kütüphanede hidrojenler örtüktür: sorgudaki H atomları plana girmez
  const isH = (a) => (a.mask ?? FULL) === both(1) || a.mask === bit(1);
  const keep = g.atoms.map((a) => !isH(a));
  if (keep.filter(Boolean).length > 256) return null;
  const adj = g.atoms.map(() => []);
  for (const [a, b, m] of g.bonds) if (keep[a] && keep[b]) { adj[a].push([b, m]); adj[b].push([a, m]); }
  // Seçicilik: en seyrek element önce (organik moleküllerde yaklaşık bolluk)
  const FREQ = new Map([[6, 1000], [8, 160], [7, 130], [9, 25], [16, 20], [17, 15], [35, 4], [53, 1], [15, 1], [14, 1]]);
  const weight = (a) => {
    const m = a.mask ?? FULL;
    let w = 0;
    for (const [z, f] of FREQ) if (m & both(z)) w += f;
    return w + 1 - (a.charge ? 0.5 : 0);
  };
  const order = [];
  const at = new Map();
  while (order.length < keep.filter(Boolean).length) {
    // Bağlı olanlardan halka kapatan/en seyrek; yoksa yeni parçanın en seyrek atomu
    let best = -1;
    let score = Infinity;
    for (let a = 0; a < g.atoms.length; a++) {
      if (!keep[a] || at.has(a)) continue;
      const links = adj[a].filter(([b]) => at.has(b)).length;
      const s = weight(g.atoms[a]) - adj[a].length * 0.1 + (order.length ? (links ? (links > 1 ? -5000 : 0) : 1e6) : 0);
      if (s < score) { score = s; best = a; }
    }
    at.set(best, order.length);
    order.push(best);
  }
  let full = false;
  const atoms = order.map((a, k) => {
    const q = g.atoms[a];
    const links = adj[a].filter(([b]) => at.get(b) < k).map(([b, m]) => [at.get(b), m]);
    if (links.length > 8) return null;
    if ([q.h, q.d, q.x, q.r].some((v) => v !== undefined)) full = true;
    return { mask: q.mask ?? FULL, charge: q.charge ?? 127, h: q.h ?? -1, d: q.d ?? -1, x: q.x ?? -1, r: q.r ?? -1, iso: q.iso ?? 0, from: links.length ? links[0][0] : -1, bond: links.length ? links[0][1] : 0, close: links.slice(1) };
  });
  if (atoms.includes(null)) return null;
  // Hızlı sayım kümeleri: en çok 8 ayrı atom türü kümesi (en seyrekleri)
  const sets = new Map();
  for (const a of atoms) if (a.mask !== FULL) sets.set(a.mask, 0);
  for (const m of sets.keys()) sets.set(m, atoms.filter((a) => (a.mask & ~m) === 0n).length);
  const nH = keep.filter((k) => !k).length;
  if (nH) sets.set(both(1), nH); // açık H atomu isteyen sorgu yalnız açık H yazılmış yapıda eşleşebilir
  const lanes = [...sets].sort((a, b) => weight({ mask: a[0] }) - weight({ mask: b[0] })).slice(0, 8);
  return { atoms, full, lanes };
}

const QBYTES = 32 + 4 * 9 + 4 * 14;
/** Planı tarayıcının belleğine yazar (x: WebAssembly dışa aktarımları). */
function write(plan, x) {
  const v = new DataView(x.memory.buffer);
  let p = x.qptr();
  for (const a of plan.atoms) {
    for (let i = 0; i < 8; i++) v.setUint32(p + 4 * i, Number((a.mask >> BigInt(32 * i)) & 0xffffffffn), true);
    [a.charge, a.h, a.d, a.x, a.r, a.iso, a.from, a.bond, a.close.length, ...a.close.flat()].forEach((n, i) => v.setInt32(p + 32 + 4 * i, n, true));
    p += QBYTES;
  }
  const inc = x.incptr();
  const need = x.needptr();
  for (let l = 0; l < 2; l++) {
    const L = plan.lanes.slice(4 * l, 4 * l + 4);
    v.setBigUint64(need + 8 * l, L.reduce((s, [, n], i) => s | (BigInt(n) << BigInt(16 * i)), 0n), true);
    for (let t = 0; t < 256; t++) {
      let w = 0n;
      L.forEach(([m], i) => { if (m & bit(t)) w |= 1n << BigInt(16 * i); });
      v.setBigUint64(inc + 8 * (256 * l + t), w, true);
    }
  }
  x.setq(plan.atoms.length, plan.full ? 1 : 0);
}

module.exports = { compile, write };
