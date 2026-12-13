/*
 * Orbital dosyası (.molden) okuma ve yazma.
 *
 * Bölümler: [Atoms] (AU|Angs), [GTO] (atom başına kabuklar: "s 3 1.00" + "üs katsayı"; "sp" kabuğunda iki
 * katsayı), [5D] [5D7F] [5D10F] [7F] [9G] küresel/kartezyen bayrakları, [MO] (Sym=, Ene=, Spin=, Occup= ve
 * "sıra katsayı" satırları). Kartezyen fonksiyonlar tek tek normalizedir; bileşen sırası js/gto.js ORDERS.molden.
 *
 * parse(text) → { atoms: [[sym, x, y, z] Å], shells (gto.js biçimi, bohr), pureD, pureF, pureG, nbf,
 *                  mos: [{sym, E, spin, occ, c: Float64Array}] }
 * write({atoms, shells, mos, title}) → metin
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const B = 0.529177210903;
  const L = { s: 0, p: 1, d: 2, f: 3, g: 4, h: 5 };
  const EL = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr '
    + 'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu '
    + 'Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn').split(' ');
  const num = (s) => Number(String(s).replace(/[dD]/, 'e'));
  const ncomp = (l, pure) => (pure && l >= 2 ? 2 * l + 1 : ((l + 1) * (l + 2)) / 2);

  function parse(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    if (!/\[molden format\]/i.test(lines.slice(0, 5).join('\n')) && !/\[GTO\]/i.test(text)) throw new Error('Dosya bir orbital dosyasına benzemiyor');
    const sec = [];
    lines.forEach((l, i) => { const m = /^\s*\[([^\]]+)\]\s*(.*)$/.exec(l); if (m) sec.push({ name: m[1].trim().toLowerCase(), arg: m[2].trim(), i }); });
    const body = (s) => { const k = sec.indexOf(s); const end = k + 1 < sec.length ? sec[k + 1].i : lines.length; return lines.slice(s.i + 1, end); };
    const flags = new Set(sec.map((s) => s.name));
    const pureD = flags.has('5d') || flags.has('5d7f') || flags.has('5d10f');
    const pureF = flags.has('7f') || flags.has('5d7f') || (flags.has('5d') && !flags.has('5d10f'));
    const pureG = flags.has('9g');
    const atSec = sec.find((s) => s.name === 'atoms');
    if (!atSec) throw new Error('Orbital dosyasında [Atoms] bölümü yok');
    const au = /au/i.test(atSec.arg);
    const atoms = [];
    for (const l of body(atSec)) {
      const t = l.trim().split(/\s+/);
      if (t.length < 6) continue;
      const z = Number(t[2]);
      const sym = EL[z - 1] || t[0].replace(/\d+$/, '');
      const xyz = t.slice(3, 6).map(num).map((v) => (au ? v * B : v));
      atoms.push([sym, xyz[0], xyz[1], xyz[2], Number(t[1])]);
    }
    // Sıra numarasına göre (dosya sırası atom numarasından farklı olabilir)
    const byNo = new Map(atoms.map((a, i) => [a[4], i]));
    const gto = sec.find((s) => s.name === 'gto');
    if (!gto) throw new Error('Orbital dosyasında [GTO] bölümü yok');
    const shells = [];
    const gl = body(gto);
    let cur = -1;
    for (let k = 0; k < gl.length; k++) {
      const t = gl[k].trim().split(/\s+/);
      if (!t[0]) continue;
      if (/^\d+$/.test(t[0]) && (t.length === 1 || /^0$/.test(t[1] || ''))) { cur = byNo.has(Number(t[0])) ? byNo.get(Number(t[0])) : Number(t[0]) - 1; continue; }
      const typ = t[0].toLowerCase();
      if (!(typ in L) && typ !== 'sp') continue;
      const np = Number(t[1]);
      const scale = t[2] != null ? num(t[2]) || 1 : 1;
      const exps = [];
      const cs = [];
      const cp = [];
      for (let q = 0; q < np; q++) {
        const v = gl[++k].trim().split(/\s+/).map(num);
        exps.push(v[0] * scale * scale);
        cs.push(v[1]);
        if (typ === 'sp') cp.push(v[2]);
      }
      if (cur < 0 || !atoms[cur]) throw new Error('Orbital dosyasında kabuk hangi atoma ait belli değil');
      const center = atoms[cur].slice(1, 4).map((v) => v / B);
      if (typ === 'sp') {
        shells.push({ l: 0, pure: false, center, exps: exps.slice(), coefs: cs, atom: cur });
        shells.push({ l: 1, pure: false, center, exps, coefs: cp, atom: cur });
      } else {
        const l = L[typ];
        shells.push({ l, pure: (l === 2 && pureD) || (l === 3 && pureF) || (l === 4 && pureG) || (l >= 5), center, exps, coefs: cs, atom: cur });
      }
    }
    const nbf = shells.reduce((s, sh) => s + ncomp(sh.l, sh.pure), 0);
    const moSec = sec.find((s) => s.name === 'mo');
    const mos = [];
    if (moSec) {
      let mo = null;
      const fresh = () => { mo = { sym: '', E: NaN, spin: 'alpha', occ: 0, c: new Float64Array(nbf), n: 0, hasSym: false }; mos.push(mo); return mo; };
      for (const l of body(moSec)) {
        let m;
        if ((m = /^\s*Sym\s*=\s*(.*)$/i.exec(l))) { if (!mo || mo.n || mo.hasSym) fresh(); mo.sym = m[1].trim(); mo.hasSym = true; continue; }
        if ((m = /^\s*Ene\s*=\s*(\S+)/i.exec(l))) { if (!mo || mo.n || Number.isFinite(mo.E)) fresh(); mo.E = num(m[1]); continue; }
        if ((m = /^\s*Spin\s*=\s*(\S+)/i.exec(l))) { if (!mo || mo.n) fresh(); mo.spin = /beta/i.test(m[1]) ? 'beta' : 'alpha'; continue; }
        if ((m = /^\s*Occup\s*=\s*(\S+)/i.exec(l))) { if (!mo || mo.n) fresh(); mo.occ = num(m[1]); continue; }
        if (mo && (m = /^\s*(\d+)\s+(\S+)\s*$/.exec(l))) {
          const i = Number(m[1]) - 1;
          if (i >= 0 && i < nbf) { mo.c[i] = num(m[2]); mo.n++; }
        }
      }
      for (const o of mos) { delete o.n; delete o.hasSym; }
    }
    return { atoms: atoms.map((a) => a.slice(0, 4)), shells, pureD, pureF, pureG, nbf, mos, order: 'molden' };
  }

  const f = (v, w = 20, d = 10) => (Number.isFinite(v) ? v.toExponential(d).replace('e', 'E') : '0.0').padStart(w);

  /**
   * Yazma: shells gto.js biçiminde (bohr merkezli, atom dizinli); mos c katsayıları molden bileşen sırasında.
   * @param {{atoms: Array, shells: Array, mos: Array, title?: string}} o
   */
  function write(o) {
    const out = ['[Molden Format]', '[Title]', String(o.title || 'MolView').replace(/[\r\n]+/g, ' '), '[Atoms] AU'];
    const zOf = (s) => EL.indexOf(s) + 1;
    o.atoms.forEach((a, i) => out.push(`${a[0].padEnd(3)}${String(i + 1).padStart(5)}${String(zOf(a[0])).padStart(5)}${f(a[1] / B)}${f(a[2] / B)}${f(a[3] / B)}`));
    out.push('[GTO]');
    const pure = { 2: null, 3: null, 4: null };
    for (let i = 0; i < o.atoms.length; i++) {
      out.push(`${i + 1} 0`);
      for (const sh of o.shells.filter((s) => s.atom === i)) {
        if (sh.l >= 2) {
          if (pure[sh.l] == null) pure[sh.l] = !!sh.pure;
          else if (pure[sh.l] !== !!sh.pure) throw new Error('Aynı açısal momentumda hem küresel hem kartezyen kabuk molden biçiminde yazılamaz');
        }
        if (sh.l > 4) throw new Error('h ve üstü kabuklar orbital dosyasına yazılamaz');
        out.push(` ${'spdfg'[sh.l]} ${sh.exps.length} 1.00`);
        sh.exps.forEach((e, k) => out.push(`${f(e)}${f(sh.coefs[k])}`));
      }
      out.push('');
    }
    if (pure[2] && pure[3] !== false) out.push('[5D7F]');
    else if (pure[2] && pure[3] === false) out.push('[5D10F]');
    else if (pure[2] === false && pure[3]) out.push('[7F]');
    if (pure[4]) out.push('[9G]');
    out.push('[MO]');
    for (const mo of o.mos || []) {
      out.push(` Sym= ${mo.sym || 'A'}`, ` Ene= ${f(mo.E, 0, 10).trim()}`, ` Spin= ${mo.spin === 'beta' ? 'Beta' : 'Alpha'}`, ` Occup= ${Number(mo.occ || 0).toFixed(6)}`);
      for (let i = 0; i < mo.c.length; i++) out.push(`${String(i + 1).padStart(5)} ${f(mo.c[i], 0, 12).trim()}`);
    }
    return `${out.join('\n')}\n`;
  }

  /**
   * Okunan orbital dosyasından ortak dalga fonksiyonu nesnesi (yazıcılar için): orbitaller spinlere ayrılır,
   * elektron sayıları dolulukların toplamından; yük çekirdek yüklerinden (çekirdek potansiyeli varsa dosyada
   * bulunmadığından elle düzeltilmelidir).
   */
  function toWavefunction(md) {
    const alpha = md.mos.filter((o) => o.spin !== 'beta');
    const beta = md.mos.filter((o) => o.spin === 'beta');
    const sum = (l) => l.reduce((s, o) => s + (o.occ || 0), 0);
    const unres = beta.length > 0;
    const nalpha = unres ? Math.round(sum(alpha)) : alpha.filter((o) => o.occ > 0.5).length;
    const nbeta = unres ? Math.round(sum(beta)) : alpha.filter((o) => o.occ > 1.5).length;
    const Z = md.atoms.reduce((s, a) => s + (EL.indexOf(a[0]) + 1), 0);
    return {
      atoms: md.atoms.map((a) => a.slice(0, 4)), shells: md.shells, order: 'molden', nbf: md.nbf,
      mos: unres ? { alpha, beta } : { alpha }, nalpha, nbeta, charge: Z - nalpha - nbeta, mult: nalpha - nbeta + 1,
    };
  }

  const api = { parse, write, ncomp, toWavefunction };
  M3D.Molden = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
