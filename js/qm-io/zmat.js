/*
 * Z-matris (iç koordinatlar) ↔ Kartezyen koordinatlar.
 *
 * Okunan satır biçimleri (boşluk ya da virgülle ayrılmış):
 *   C                         ilk atom
 *   C 1 B1                    bağ: 1. atoma B1 uzaklığında
 *   C 2 B2 1 A1               açı: 2–1 ile A1 derece
 *   C 3 B3 2 A2 1 D1 [0]      dihedral (sondaki 0 isteğe bağlı); 1 ise ikinci açı (iki açılı biçim)
 *   C 0 x y z / C x y z       satır içinde Kartezyen (Å)
 * Başvuru atomları sıra numarası ya da etiketle (C1, H2 …) verilebilir. Değerler sayı, değişken adı ya da
 * eksi işaretli değişken (-D1) olabilir. Değişkenler "Variables:" / "Constants:" başlıklı ya da boş satırla
 * ayrılmış bölümlerde "B1=1.42", "B1 1.42" ya da "B1 = 1.42" biçimindedir.
 *
 * Yerleşim kuralı: ilk atom başlangıç noktasında, ikinci +z ekseninde, üçüncü xz düzleminde.
 * DOM kullanmaz; birim testleri doğrudan sınar.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const DEG = Math.PI / 180;

  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => Math.hypot(a[0], a[1], a[2]);
  const unit = (a) => { const n = norm(a); return n > 0 ? mul(a, 1 / n) : [0, 0, 0]; };

  function distance(p, q) { return norm(sub(p, q)); }
  function angle(p, q, r) {
    const u = unit(sub(p, q));
    const v = unit(sub(r, q));
    return Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) / DEG;
  }
  /** p–q–r–s dihedral açısı (derece, −180…180). */
  function dihedral(p, q, r, s) {
    const b0 = sub(q, p);
    const b1 = sub(r, q);
    const b2 = sub(s, r);
    const n1 = cross(b0, b1);
    const n2 = cross(b1, b2);
    const m1 = cross(n1, unit(b1));
    const x = dot(n1, n2);
    const y = dot(m1, n2);
    // IUPAC işareti: q→r yönünden bakınca q–p bağını r–s ile örtüştüren dönüş saat yönündeyse artı
    return -Math.atan2(y, x) / DEG;
  }

  /** a (bağ ortağı), b (açı), c (dihedral) atomlarına göre yeni atomun konumu (NeRF). */
  function place(a, b, c, r, theta, phi) {
    const abu = unit(sub(a, b));
    let n = cross(sub(b, c), abu);
    if (norm(n) < 1e-10) {
      // c, b, a doğrusal: dihedral tanımsız; dik herhangi bir yön kullanılır
      const t = Math.abs(abu[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      n = cross(t, abu);
    }
    n = unit(n);
    const m = cross(n, abu);
    const th = theta * DEG;
    const ph = phi * DEG;
    const d2 = [-r * Math.cos(th), r * Math.sin(th) * Math.cos(ph), r * Math.sin(th) * Math.sin(ph)];
    return add(a, add(add(mul(abu, d2[0]), mul(m, d2[1])), mul(n, d2[2])));
  }

  const ELEM_RE = /^([A-Z][a-z]?)(?:[-_]?\w*)?$/i;
  /** "C", "C1", "Ca", "c12", "C-CA" (etiketli) → öğe simgesi. Sayıysa (atom numarası) simgeye çevrilir. */
  function elementOf(tok, symbols) {
    const t = String(tok).trim();
    if (/^\d+$/.test(t)) return (symbols && symbols[Number(t) - 1]) || null;
    const m = /^([A-Za-z]{1,2})/.exec(t);
    if (!m) return null;
    const two = m[1].length === 2 ? m[1][0].toUpperCase() + m[1][1].toLowerCase() : null;
    const one = m[1][0].toUpperCase();
    if (two && symbols && symbols.includes(two)) return two;
    if (symbols && symbols.includes(one)) return one;
    return two || one;
  }

  function splitLine(line) {
    return line.replace(/^\s+|\s+$/g, '').split(/[\s,]+/).filter((x) => x.length);
  }

  /** Değişken bölümü satırlarını okur: {ad: değer}. */
  function parseVariables(lines) {
    const vars = {};
    for (const raw of lines) {
      const line = raw.replace(/!.*$/, '').trim();
      if (!line || /^(variables|constants)\s*:?\s*$/i.test(line)) continue;
      const m = /^([A-Za-z_][\w.]*)\s*(?:=\s*|\s+)\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:[eEdD][-+]?\d+)?)/.exec(line);
      if (m) vars[m[1]] = Number(m[2].replace(/[dD]/, 'e'));
    }
    return vars;
  }

  const NUM_RE = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eEdD][-+]?\d+)?$/;
  const isNum = (t) => NUM_RE.test(t);
  const toNum = (t) => Number(String(t).replace(/[dD]/, 'e'));

  /**
   * Z-matris metnini (molekül bölümü: atom satırları, ardından isteğe bağlı değişken bölümleri) çözer.
   * @param {string|string[]} text
   * @param {{symbols?: string[]}} [o] — öğe simgeleri listesi (iki harfli etiketleri ayırmak için)
   * @returns {{atoms: Array<[string, number, number, number]>, zmat: object[], variables: object, cartesian: boolean, warnings: string[]}}
   */
  function parse(text, o = {}) {
    const symbols = o.symbols || (M3D.CalcData && M3D.CalcData.SYMBOLS) || null;
    const lines = Array.isArray(text) ? text.slice() : String(text).replace(/\r/g, '').split('\n');
    const atomLines = [];
    let i = 0;
    while (i < lines.length && !lines[i].trim()) i++;
    for (; i < lines.length; i++) {
      const l = lines[i].replace(/!.*$/, '');
      if (!l.trim()) break;
      if (/^\s*(variables|constants)\s*:?\s*$/i.test(l)) break;
      atomLines.push(l);
    }
    const vars = parseVariables(lines.slice(i));
    const warnings = [];
    const labels = new Map();
    const rows = [];
    const value = (tok, what, line) => {
      if (isNum(tok)) return toNum(tok);
      let t = tok;
      let sign = 1;
      if (t[0] === '-') { sign = -1; t = t.slice(1); } else if (t[0] === '+') t = t.slice(1);
      if (Object.prototype.hasOwnProperty.call(vars, t)) return sign * vars[t];
      throw new Error(`Z-matris: "${line.trim()}" satırında ${what} değeri "${tok}" tanımsız`);
    };
    const ref = (tok, n, line) => {
      if (/^\d+$/.test(tok)) {
        const k = Number(tok) - 1;
        if (k < 0 || k >= n) throw new Error(`Z-matris: "${line.trim()}" satırında başvuru atomu ${tok} henüz tanımlı değil`);
        return k;
      }
      if (labels.has(tok.toLowerCase())) return labels.get(tok.toLowerCase());
      throw new Error(`Z-matris: "${line.trim()}" satırında "${tok}" atom etiketi bulunamadı`);
    };
    let anyCart = false;
    let anyInternal = false;
    for (const line of atomLines) {
      const t = splitLine(line);
      if (!t.length) continue;
      const lab = t[0];
      const sym = elementOf(lab.replace(/\(.*$/, ''), symbols);
      if (!sym) throw new Error(`Z-matris: "${line.trim()}" satırında öğe tanınmadı`);
      const n = rows.length;
      const rest = t.slice(1);
      // Kartezyen: "C x y z" ya da "C 0 x y z" (dondurma bayrağı) — üç sayı ve başvuru değil
      const cart = (rest.length === 3 && rest.every(isNum))
        || (rest.length === 4 && /^(0|-1)$/.test(rest[0]) && rest.slice(1).every((x) => isNum(x) || Object.prototype.hasOwnProperty.call(vars, x.replace(/^[-+]/, ''))));
      const row = { sym, label: lab };
      if (cart) {
        const xs = rest.length === 4 ? rest.slice(1) : rest;
        row.xyz = xs.map((x) => value(x, 'koordinat', line));
        anyCart = true;
      } else {
        if (n >= 1) {
          if (rest.length < 2) throw new Error(`Z-matris: "${line.trim()}" satırında bağ tanımı eksik`);
          row.a = ref(rest[0], n, line); row.r = value(rest[1], 'uzaklık', line);
        }
        if (n >= 2) {
          if (rest.length < 4) throw new Error(`Z-matris: "${line.trim()}" satırında açı tanımı eksik`);
          row.b = ref(rest[2], n, line); row.theta = value(rest[3], 'açı', line);
        }
        if (n >= 3) {
          if (rest.length < 6) throw new Error(`Z-matris: "${line.trim()}" satırında dihedral tanımı eksik`);
          row.c = ref(rest[4], n, line); row.phi = value(rest[5], 'dihedral', line);
          row.kind = rest.length >= 7 ? Number(rest[6]) || 0 : 0;
        }
        if (n >= 1) anyInternal = true;
      }
      labels.set(lab.toLowerCase(), n);
      rows.push(row);
    }
    const atoms = toCartesian(rows, warnings);
    return { atoms, zmat: rows, variables: vars, cartesian: anyCart && !anyInternal, warnings };
  }

  /** İki açılı satır (kind = ±1): yeni atom a'ya bağlı, a–b ile θ ve a–c ile φ açısı yapar. */
  function placeTwoAngles(pa, pb, pc, r, theta, phi, sign) {
    const u1 = unit(sub(pb, pa));
    const u2 = unit(sub(pc, pa));
    const c1 = Math.cos(theta * DEG);
    const c2 = Math.cos(phi * DEG);
    const g = dot(u1, u2);
    const det = 1 - g * g;
    if (det < 1e-12) throw new Error('Z-matris: iki açılı tanımda başvuru atomları doğrusal');
    const alpha = (c1 - g * c2) / det;
    const beta = (c2 - g * c1) / det;
    const v = add(mul(u1, alpha), mul(u2, beta));
    const rest = 1 - dot(v, v);
    if (rest < -1e-8) throw new Error('Z-matris: iki açılı tanım geometrik olarak olanaksız');
    const nrm = unit(cross(u1, u2));
    const d = add(v, mul(nrm, sign * Math.sqrt(Math.max(0, rest))));
    return add(pa, mul(d, r));
  }

  /** İç koordinat satırlarından Kartezyen koordinatlar (Å). */
  function toCartesian(rows, warnings = []) {
    const pos = [];
    rows.forEach((row, n) => {
      if (row.xyz) { pos.push(row.xyz.slice()); return; }
      if (n === 0) { pos.push([0, 0, 0]); return; }
      if (n === 1 || row.b == null) {
        const pa = pos[row.a];
        pos.push([pa[0], pa[1], pa[2] + row.r]);
        return;
      }
      if (n === 2 || row.c == null) {
        const pa = pos[row.a];
        const pb = pos[row.b];
        // b → a ekseni; xz düzleminde, +x yönüne açılır
        const axis = unit(sub(pa, pb));
        // +x'in eksene dik bileşeni (eksen x'e paralelse +y)
        let perp = sub([1, 0, 0], mul(axis, axis[0]));
        if (norm(perp) < 1e-8) perp = sub([0, 1, 0], mul(axis, axis[1]));
        perp = unit(perp);
        const th = row.theta * DEG;
        const d = add(mul(axis, -Math.cos(th)), mul(perp, Math.sin(th)));
        pos.push(add(pa, mul(d, row.r)));
        return;
      }
      if (row.kind === 1 || row.kind === -1) {
        pos.push(placeTwoAngles(pos[row.a], pos[row.b], pos[row.c], row.r, row.theta, row.phi, row.kind));
        return;
      }
      if (Math.abs(row.theta) < 1e-6 || Math.abs(row.theta - 180) < 1e-6) {
        warnings.push(`${n + 1}. atomda açı ${row.theta}°: dihedral tanımsız`);
      }
      pos.push(place(pos[row.a], pos[row.b], pos[row.c], row.r, row.theta, row.phi));
    });
    return rows.map((row, k) => [row.sym, pos[k][0], pos[k][1], pos[k][2]]);
  }

  /**
   * Kartezyen koordinatlardan Z-matris. Her atom için önceki atomlardan en yakını bağ ortağı; açı ve
   * dihedral başvuruları doğrusallığı önleyecek biçimde seçilir.
   * @returns {Array<{sym, a?, r?, b?, theta?, c?, phi?}>}
   */
  function fromCartesian(atoms) {
    const P = atoms.map((a) => [Number(a[1]), Number(a[2]), Number(a[3])]);
    const rows = [];
    const nearest = (i, exclude, maxIdx, ok = () => true) => {
      let best = -1;
      let bd = Infinity;
      for (let j = 0; j < maxIdx; j++) {
        if (exclude.includes(j) || !ok(j)) continue;
        const d = distance(P[i], P[j]);
        if (d < bd) { bd = d; best = j; }
      }
      return best;
    };
    const linear = (p, q, r) => {
      const t = angle(p, q, r);
      return t < 5 || t > 175;
    };
    for (let i = 0; i < P.length; i++) {
      const row = { sym: atoms[i][0] };
      if (i >= 1) {
        const a = nearest(i, [], i);
        row.a = a; row.r = distance(P[i], P[a]);
        if (i >= 2) {
          let b = nearest(a, [a], i, (j) => !linear(P[i], P[a], P[j]));
          if (b < 0) b = nearest(a, [a], i);
          row.b = b; row.theta = angle(P[i], P[a], P[b]);
          if (i >= 3) {
            let c = nearest(b, [a, b], i, (j) => !linear(P[a], P[b], P[j]));
            if (c < 0) c = nearest(b, [a, b], i);
            row.c = c; row.phi = dihedral(P[i], P[a], P[b], P[c]);
          }
        }
      }
      rows.push(row);
    }
    return rows;
  }

  const fmt = (v, d) => {
    const s = v.toFixed(d);
    return s === `-${(0).toFixed(d)}` ? (0).toFixed(d) : s;
  };

  /**
   * Z-matris metni. variables: true → "B1, A1, D1" değişkenleri ve "Variables:" bölümü; false → satır içi değerler.
   * sep: ' ' ya da ','.
   */
  function write(rowsOrAtoms, { variables = true, sep = ' ', digits = 6 } = {}) {
    const rows = rowsOrAtoms.length && Array.isArray(rowsOrAtoms[0]) ? fromCartesian(rowsOrAtoms) : rowsOrAtoms;
    const out = [];
    const vars = [];
    let nb = 0;
    let na = 0;
    let nd = 0;
    const pad = sep === ',' ? '' : ' ';
    rows.forEach((row, i) => {
      const f = [row.sym];
      if (i >= 1) {
        f.push(String(row.a + 1));
        if (variables) { nb++; f.push(`B${nb}`); vars.push([`B${nb}`, fmt(row.r, digits)]); } else f.push(fmt(row.r, digits));
      }
      if (i >= 2) {
        f.push(String(row.b + 1));
        if (variables) { na++; f.push(`A${na}`); vars.push([`A${na}`, fmt(row.theta, digits)]); } else f.push(fmt(row.theta, digits));
      }
      if (i >= 3) {
        f.push(String(row.c + 1));
        if (variables) { nd++; f.push(`D${nd}`); vars.push([`D${nd}`, fmt(row.phi, digits)]); } else f.push(fmt(row.phi, digits));
      }
      out.push(sep === ',' ? f.join(',') : `${pad}${f.map((x, k) => (k === 0 ? x.padEnd(3) : x.padStart(k % 2 ? 4 : 14))).join(' ')}`);
    });
    if (variables && vars.length) {
      out.push(sep === ',' ? ' Variables:' : '');
      for (const [k, v] of vars) out.push(` ${k}=${v}`);
    }
    return out.join('\n');
  }

  /** İki koordinat kümesinin bütün atom çifti uzaklıklarının en büyük farkı (Å); yönelimden bağımsız karşılaştırma. */
  function maxDistanceError(A, B) {
    let mx = 0;
    for (let i = 0; i < A.length; i++) {
      for (let j = i + 1; j < A.length; j++) {
        const d1 = Math.hypot(A[i][1] - A[j][1], A[i][2] - A[j][2], A[i][3] - A[j][3]);
        const d2 = Math.hypot(B[i][1] - B[j][1], B[i][2] - B[j][2], B[i][3] - B[j][3]);
        mx = Math.max(mx, Math.abs(d1 - d2));
      }
    }
    return mx;
  }

  /** Satırlar Z-matris mi (en az bir atom başvurusu içeriyor mu)? */
  function looksLikeZmatrix(lines) {
    const ls = lines.map((l) => l.trim()).filter(Boolean);
    if (ls.length < 2) return false;
    const t1 = splitLine(ls[1]);
    return t1.length >= 2 && t1.length <= 3 && /^\w+$/.test(t1[1]) && !(t1.length === 3 && isNum(t1[1]) && isNum(t1[2]) && t1[1].includes('.'));
  }

  const api = { parse, toCartesian, fromCartesian, write, distance, angle, dihedral, place, maxDistanceError, looksLikeZmatrix, parseVariables, elementOf };
  M3D.ZMat = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
