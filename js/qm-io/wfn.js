/*
 * İlkel açılımlı dalga fonksiyonu dosyası (.wfn; AIM ve yoğunluk çözümleme programlarının ortak girdisi).
 *
 * Biçim: başlık; "<GTO türü> n MOL ORBITALS m PRIMITIVES k NUCLEI" satırı; çekirdek satırları (konum bohr, çekirdek
 * yükü); her ilkelin merkezi, türü (1 s, 2–4 p, 5–10 d, 11–20 f, 21–35 g, 36–56 h) ve üssü; her orbital için doluluk,
 * enerji ve ilkel katsayıları; "END DATA"; toplam enerji ve virial oranı (−V/T). İlkeller normalize edilmemiş
 * x^a·y^b·z^c·exp(−α r²) biçimindedir: küresel kabuklar kartezyene açılır, daraltma ve norm katsayılara katılır.
 * Yalnız dolu orbitaller yazılır (yoğunluk çözümlemesi için yeterli; açık kabukta önce α, sonra β).
 *
 * write(wfn, {energy, title, virial}) → metin.  wfn: {atoms [sym, x, y, z] Å, shells (gto.js), order, mos{alpha[,beta]}}
 * parse(text) → {title, atoms, centers, types, exps, mos, energy, virial}.  toBasis(parsed) → gto.js temel kümesi
 * (ilkel başına bir fonksiyon); orbital ve yoğunluk ızgarası gto.js evalGrid ile aynen üretilir.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const GTO = () => M3D.GTO || require('../gto.js');
  const B = 0.529177210903;
  const EL = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr '
    + 'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta '
    + 'W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr').split(' ');

  // Tür numaraları kabuk başına sözlük sırasındaki kartezyen bileşenlere (xx, xy, xz, yy, yz, zz, …) karşılık gelir.
  const TYPE_MAP = [
    [1],
    [2, 3, 4],
    [5, 8, 9, 6, 10, 7],
    [11, 14, 15, 17, 20, 18, 12, 16, 19, 13],
    [21, 24, 25, 30, 33, 31, 26, 34, 35, 28, 22, 27, 32, 29, 23],
    [56, 55, 54, 53, 52, 51, 50, 49, 48, 47, 46, 45, 44, 43, 42, 41, 40, 39, 38, 37, 36],
  ];
  const TYPES = {}; // tür → [lx, ly, lz]
  const TYPE_OF = {}; // 'lx,ly,lz' → tür
  TYPE_MAP.forEach((row, l) => {
    const cart = [];
    for (let lx = l; lx >= 0; lx--) for (let ly = l - lx; ly >= 0; ly--) cart.push([lx, ly, l - lx - ly]);
    row.forEach((t, k) => { TYPES[t] = cart[k]; TYPE_OF[cart[k].join(',')] = t; });
  });

  /** Fortran D biçimi: 0.ddddddD±ee (genişlik w, d basamak). */
  function fd(v, w, d) {
    if (!Number.isFinite(v) || v === 0) return `0.${'0'.repeat(d)}D+00`.padStart(w);
    const neg = v < 0;
    let a = Math.abs(v);
    let e = Math.floor(Math.log10(a)) + 1;
    let m = Math.round((a / 10 ** e) * 10 ** d);
    if (m >= 10 ** d) { m /= 10; e += 1; }
    if (m < 10 ** (d - 1)) { m *= 10; e -= 1; }
    a = String(Math.round(m)).padStart(d, '0');
    const es = `${e < 0 ? '-' : '+'}${String(Math.abs(e)).padStart(2, '0')}`;
    return `${neg ? '-' : ''}0.${a}D${es}`.padStart(w);
  }
  const num = (s) => Number(String(s).replace(/[dD]/, 'e'));
  const NUM_RE = /[-+]?\d*\.\d+(?:[EeDd][-+]?\d+)?/g;

  /** gto.js temel kümesinin ilkel açılımı: her (kabuk, ilkel, tek terim) bir wfn ilkeli. */
  function primitives(basis, atomOf) {
    const prims = []; // {center, type, exp, terms: [{k: bileşen, c}]}
    for (const sh of basis.shells) {
      const monos = new Map();
      sh.comps.forEach((terms, k) => {
        for (const t of terms) {
          const key = t.e.join(',');
          if (!monos.has(key)) monos.set(key, []);
          monos.get(key).push({ k: sh.off + k, c: t.c });
        }
      });
      const keys = [...monos.keys()].sort((x, y) => TYPE_OF[x] - TYPE_OF[y]);
      for (let p = 0; p < sh.exps.length; p++) {
        for (const key of keys) {
          if (TYPE_OF[key] == null) throw new Error('i ve üstü kabuklar .wfn biçiminde yazılamaz');
          prims.push({ center: atomOf(sh), type: TYPE_OF[key], exp: sh.exps[p], terms: monos.get(key).map((t) => ({ k: t.k, c: t.c * sh.rc[p] })) });
        }
      }
    }
    return prims;
  }

  /**
   * @param {{atoms: Array, shells: Array, order?: string, mos: {alpha: Array, beta?: Array}, charges?: number[]}} wfn
   * @param {{energy?: number, title?: string, virial?: number, kinetic?: number, method?: string}} o
   */
  function write(wfn, o = {}) {
    const G = GTO();
    const basis = G.makeBasis(wfn.shells, wfn.order || 'gaussian');
    const atomsB = wfn.atoms.map((a) => [a[1] / B, a[2] / B, a[3] / B]);
    const atomOf = (sh) => {
      if (Number.isInteger(sh.atom)) return sh.atom + 1;
      let best = 0;
      let bd = Infinity;
      atomsB.forEach((p, i) => { const d = (p[0] - sh.center[0]) ** 2 + (p[1] - sh.center[1]) ** 2 + (p[2] - sh.center[2]) ** 2; if (d < bd) { bd = d; best = i; } });
      return best + 1;
    };
    const prims = primitives(basis, atomOf);
    const mos = [];
    for (const spin of ['alpha', 'beta']) for (const m of (wfn.mos && wfn.mos[spin]) || []) if (m.occ > 1e-10) mos.push(m);
    if (!mos.length) throw new Error('Dalga fonksiyonunda dolu orbital yok');
    // Virial oranı: −V/T = −(E − T)/T; T analitik kinetik enerji integralinden
    let virial = o.virial;
    if (virial == null && Number.isFinite(o.energy)) {
      const T = o.kinetic != null ? o.kinetic : G.traceProduct(G.densityMatrix(mos, basis.nbf), G.kinetic(basis));
      virial = T > 0 ? -(o.energy - T) / T : 0;
    }
    const out = [];
    out.push(String(o.title || 'MolView').replace(/[\r\n]+/g, ' ').slice(0, 80));
    // Satır başındaki sözcük biçimin temel fonksiyon türü alanıdır (Gauss tipi fonksiyonlar)
    out.push(`GAUSSIAN${String(mos.length).padStart(15)} MOL ORBITALS${String(prims.length).padStart(7)} PRIMITIVES${String(wfn.atoms.length).padStart(9)} NUCLEI`);
    const zOf = (s) => (typeof s === 'number' ? s : EL.indexOf(String(s).replace(/[^A-Za-z]/g, '').replace(/^(.)(.*)$/, (m, a, b) => a.toUpperCase() + b.toLowerCase())) + 1);
    wfn.atoms.forEach((a, i) => {
      const z = zOf(a[0]);
      const q = wfn.nuclearCharges ? wfn.nuclearCharges[i] : z;
      const sym = (typeof a[0] === 'number' ? EL[a[0] - 1] : String(a[0])).padEnd(2);
      out.push(`  ${sym}${String(i + 1).padStart(4)}    (CENTRE${String(i + 1).padStart(3)}) ${atomsB[i].map((v) => v.toFixed(8).padStart(12)).join('')}  CHARGE =${q.toFixed(1).padStart(5)}`);
    });
    for (let i = 0; i < prims.length; i += 20) out.push(`CENTRE ASSIGNMENTS  ${prims.slice(i, i + 20).map((p) => String(p.center).padStart(3)).join('')}`);
    for (let i = 0; i < prims.length; i += 20) out.push(`TYPE ASSIGNMENTS    ${prims.slice(i, i + 20).map((p) => String(p.type).padStart(3)).join('')}`);
    for (let i = 0; i < prims.length; i += 5) out.push(`EXPONENTS ${prims.slice(i, i + 5).map((p) => fd(p.exp, 14, 7)).join('')}`);
    mos.forEach((m, n) => {
      out.push(`MO${String(n + 1).padStart(5)}     MO 0.0        OCC NO =${m.occ.toFixed(7).padStart(13)}  ORB. ENERGY =${(Number.isFinite(m.E) ? m.E : 0).toFixed(6).padStart(12)}`);
      const cs = prims.map((p) => { let v = 0; for (const t of p.terms) v += t.c * m.c[t.k]; return v; });
      for (let i = 0; i < cs.length; i += 5) out.push(cs.slice(i, i + 5).map((v) => fd(v, 16, 8)).join(''));
    });
    out.push('END DATA');
    out.push(` TOTAL ENERGY =${(Number.isFinite(o.energy) ? o.energy : 0).toFixed(12).padStart(22)} THE VIRIAL(-V/T)=${(Number.isFinite(virial) ? virial : 0).toFixed(8).padStart(13)}`);
    return `${out.join('\n')}\n`;
  }

  /** Okuma: biçimin sabit sütunlu ve boşluklu yazımlarının ikisini de tanır. */
  function parse(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    const head = lines.findIndex((l) => /MOL ORBITALS/i.test(l) && /PRIMITIVES/i.test(l));
    if (head < 0) throw new Error('Dosya .wfn biçimine benzemiyor (orbital/ilkel sayısı satırı yok)');
    const hm = lines[head].match(/(\d+)\s*MOL ORBITALS\s*(\d+)\s*PRIMITIVES\s*(\d+)\s*NUCLEI/i);
    if (!hm) throw new Error('Orbital/ilkel/çekirdek sayıları okunamadı');
    const nmo = +hm[1];
    const nprim = +hm[2];
    const nat = +hm[3];
    const title = head > 0 ? lines[head - 1].trim() : '';
    const atoms = [];
    const charges = [];
    let i = head + 1;
    for (let a = 0; a < nat; a++, i++) {
      const l = lines[i] || '';
      const m = l.match(/^\s*([A-Za-z]{1,3})[^(]*\(CENTRE\s*\d+\)(.*?)CHARGE\s*=\s*([-\d.]+)/i);
      if (!m) throw new Error(`${i + 1}. satırda çekirdek bekleniyordu`);
      const xyz = (m[2].match(NUM_RE) || []).map(num);
      if (xyz.length < 3) throw new Error(`${i + 1}. satırda çekirdek konumu okunamadı`);
      const sym = m[1].replace(/^(.)(.*)$/, (s, p, q) => p.toUpperCase() + q.toLowerCase()).replace(/\d+$/, '');
      atoms.push([EL.includes(sym) ? sym : EL[Math.round(num(m[3])) - 1] || 'X', xyz[0] * B, xyz[1] * B, xyz[2] * B]);
      charges.push(num(m[3]));
    }
    const centers = [];
    const types = [];
    const exps = [];
    const fixed3 = (s) => { const out = []; const t = s.replace(/\s+$/, ''); for (let k = 0; k < t.length; k += 3) { const v = t.slice(k, k + 3).trim(); if (v) out.push(+v); } return out; };
    while (i < lines.length && centers.length < nprim && /^CENTRE ASSIGNMENTS/i.test(lines[i])) centers.push(...fixed3(lines[i++].slice(20)));
    while (i < lines.length && types.length < nprim && /^TYPE ASSIGNMENTS/i.test(lines[i])) types.push(...fixed3(lines[i++].slice(20)));
    while (i < lines.length && exps.length < nprim && /^EXPONENTS/i.test(lines[i])) exps.push(...(lines[i++].slice(9).match(NUM_RE) || []).map(num));
    if (centers.length !== nprim || types.length !== nprim || exps.length !== nprim) throw new Error(`İlkel bilgisi eksik (${nprim} bekleniyordu)`);
    for (const t of types) if (!TYPES[t]) throw new Error(`Bilinmeyen ilkel türü: ${t}`);
    const mos = [];
    while (i < lines.length && mos.length < nmo) {
      const l = lines[i++];
      if (!/^\s*MO\s*\d+/i.test(l)) continue;
      const om = l.match(/OCC\s*NO\s*=\s*([-+\d.EeDd]+)/i);
      const em = l.match(/ENERGY\s*=\s*([-+\d.EeDd]+)/i);
      const c = new Float64Array(nprim);
      let k = 0;
      while (k < nprim && i < lines.length) {
        const v = lines[i++].match(NUM_RE) || [];
        for (const s of v) if (k < nprim) c[k++] = num(s);
      }
      if (k < nprim) throw new Error(`${mos.length + 1}. orbitalin katsayıları eksik`);
      mos.push({ occ: om ? num(om[1]) : 0, E: em ? num(em[1]) : 0, c });
    }
    if (mos.length !== nmo) throw new Error(`${nmo} orbital bekleniyordu, ${mos.length} bulundu`);
    let energy = null;
    let virial = null;
    for (; i < lines.length; i++) {
      const em = lines[i].match(/ENERGY\s*=\s*([-+\d.EeDd]+)/i);
      if (em) energy = num(em[1]);
      const vm = lines[i].match(/VIRIAL\s*\(-V\/T\)\s*=\s*([-+\d.EeDd]+)/i);
      if (vm) virial = num(vm[1]);
    }
    // Açık kabuk: dolulukların hepsi ≤ 1 ve enerji sırası bir yerde baştan başlıyorsa ikinci kısım β
    const open = mos.every((m) => m.occ <= 1 + 1e-8);
    if (open) {
      let split = mos.length;
      for (let k = 1; k < mos.length; k++) if (mos[k].E < mos[k - 1].E - 1e-8) { split = k; break; }
      mos.forEach((m, k) => { m.spin = k < split ? 'alpha' : 'beta'; });
    } else mos.forEach((m) => { m.spin = 'alpha'; });
    return { title, atoms, nuclearCharges: charges, centers, types, exps, mos, energy, virial, nprim };
  }

  /** Okunan dosyadan gto.js temel kümesi: her ilkel tek bileşenli bir fonksiyon, katsayılar doğrudan. */
  function toBasis(p) {
    const shells = p.exps.map((a, k) => {
      const e = TYPES[p.types[k]];
      const l = e[0] + e[1] + e[2];
      const at = p.atoms[p.centers[k] - 1];
      return {
        l, pure: false, center: [at[1] / B, at[2] / B, at[3] / B], exps: Float64Array.of(a), rc: Float64Array.of(1),
        comps: [[{ e, c: 1 }]], off: k, atom: p.centers[k] - 1, r2cut: (27.6 + 2 * l * 2.3) / a,
      };
    });
    return { shells, nbf: p.nprim, order: 'primitive' };
  }

  const api = { write, parse, toBasis, primitives, TYPES, TYPE_OF, fd };
  M3D.Wfn = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
