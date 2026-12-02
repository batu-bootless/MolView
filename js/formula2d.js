/*
 * 2B yapı formülü çizici (SVG), ders kitabı stilinde:
 *   'condensed'  Açık formül       — H₃C—CH₂—OH: her ağır atom etiketli, H'ler gruplara katılır
 *   'full'       Tam açık formül   — bütün atomlar ve bağlar (her H ayrı çizilir)
 *   'skeletal'   Çizgi-bağ gösterimi — karbonlar köşe/uç, yalnızca heteroatomlar yazılır
 *
 * Girdi: 2B koordinatlı MDL molblock (PubChem / CACTUS) ya da 3B atomlardan izdüşüm.
 * DOM kullanmaz; SVG metni üretir.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const VALENCES = { C: [4], N: [3, 5], O: [2], S: [2, 4, 6], P: [3, 5], B: [3], F: [1], Cl: [1], Br: [1], I: [1], Si: [4], Se: [2], As: [3, 5] };
  const COLORS = {
    O: '#d12f2f', N: '#2a4bd7', S: '#b08900', P: '#d9730d', F: '#1f8a4c', Cl: '#1f8a4c', Br: '#9c3b1f',
    I: '#7b2c9e', B: '#b86f6f', Si: '#7d6b4e', Se: '#a07000', Fe: '#c0561c', Mg: '#2b8a3e', Co: '#c2185b',
  };
  const INK = '#151515';
  const FONT = "'IBM Plex Sans', 'Segoe UI', Arial, sans-serif";

  const normEl = (e) => {
    const s = String(e || '').trim();
    return s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '?';
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- Okuma ---------- */
  // Anorganik/koordinasyon: merkez metal + yarıçaplar (2B'de köşeli parantez ve koordinasyon bağları için)
  const COORD_METAL = new Set([
    'Li', 'Na', 'K', 'Rb', 'Cs', 'Be', 'Mg', 'Ca', 'Sr', 'Ba',
    'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd',
    'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Al', 'Ga', 'In', 'Sn', 'Tl', 'Pb', 'Bi',
    'La', 'Ce', 'Pr', 'Nd', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Yb', 'Lu', 'U', 'Th',
  ]);
  const COV_R = { H: 0.31, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57, Na: 1.66, Mg: 1.41, Al: 1.21, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02, K: 2.03, Ca: 1.76, Ti: 1.60, V: 1.53, Cr: 1.39, Mn: 1.39, Fe: 1.32, Co: 1.26, Ni: 1.24, Cu: 1.32, Zn: 1.22, As: 1.19, Se: 1.20, Br: 1.20, Mo: 1.54, Ru: 1.46, Rh: 1.42, Pd: 1.39, Ag: 1.45, Cd: 1.44, Sn: 1.39, Sb: 1.39, Te: 1.38, I: 1.39, Pt: 1.36, Au: 1.36, Hg: 1.32, Pb: 1.46, Bi: 1.48 };
  const covR = (el) => COV_R[el] || 1.3;

  function parseMolblock(text) {
    if (!text) return null;
    const lines = text.split(/\r?\n/);
    const ci = lines.findIndex((l) => /V2000\s*$/.test(l));
    if (ci < 0) return null;
    const na = parseInt(lines[ci].slice(0, 3), 10);
    const nb = parseInt(lines[ci].slice(3, 6), 10);
    const atoms = [];
    const bonds = [];
    const CHG = { 1: 3, 2: 2, 3: 1, 5: -1, 6: -2, 7: -3 };
    for (let i = 0; i < na; i++) {
      const l = lines[ci + 1 + i] || '';
      atoms.push({
        el: normEl(l.slice(31, 34)),
        x: parseFloat(l.slice(0, 10)),
        y: parseFloat(l.slice(10, 20)),
        z: parseFloat(l.slice(20, 30)) || 0,
        charge: CHG[parseInt(l.slice(36, 39), 10)] || 0,
      });
    }
    for (let i = 0; i < nb; i++) {
      const l = lines[ci + 1 + na + i] || '';
      const a = parseInt(l.slice(0, 3), 10) - 1;
      const b = parseInt(l.slice(3, 6), 10) - 1;
      if (atoms[a] && atoms[b]) bonds.push({ a, b, order: parseInt(l.slice(6, 9), 10) || 1, stereo: parseInt(l.slice(9, 12), 10) || 0 });
    }
    for (let i = ci + 1 + na + nb; i < lines.length; i++) {
      const l = lines[i];
      if (l.startsWith('M  END')) break;
      if (l.startsWith('M  CHG')) {
        const t = l.slice(9).trim().split(/\s+/).map(Number);
        for (let k = 0; k + 1 < t.length; k += 2) if (atoms[t[k] - 1]) atoms[t[k] - 1].charge = t[k + 1];
      }
    }
    const is3D = atoms.some((a) => Math.abs(a.z) > 1e-3);
    const mol = { atoms, bonds };
    return is3D ? project(mol) : mol;
  }

  /* 3Dmol atomlarından molekül (dosyadan açılan yapılar için yedek) */
  function fromModelAtoms(list) {
    const idx = new Map(list.map((a, i) => [a.index, i]));
    const atoms = list.map((a) => ({ el: normEl(a.elem), x: a.x, y: a.y, z: a.z, charge: 0 }));
    const bonds = [];
    list.forEach((a, i) => {
      (a.bonds || []).forEach((j, k) => {
        const jj = idx.get(j);
        if (jj !== undefined && jj > i) bonds.push({ a: i, b: jj, order: (a.bondOrder && a.bondOrder[k]) || 1, stereo: 0 });
      });
    });
    return project({ atoms, bonds });
  }

  /* 3B → 2B: en büyük iki ana bileşen düzlemine izdüşüm */
  function project(mol) {
    const P = mol.atoms;
    const n = P.length || 1;
    const c = [0, 1, 2].map((k) => P.reduce((s, a) => s + [a.x, a.y, a.z][k], 0) / n);
    const cov = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const a of P) {
      const d = [a.x - c[0], a.y - c[1], a.z - c[2]];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cov[i][j] += d[i] * d[j];
    }
    const mul = (v) => cov.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
    const nrm = (v) => {
      const l = Math.hypot(...v) || 1;
      return v.map((x) => x / l);
    };
    let e1 = [1, 0.3, 0.1];
    for (let i = 0; i < 60; i++) e1 = nrm(mul(e1));
    let e2 = [0.2, 1, 0.3];
    for (let i = 0; i < 60; i++) {
      e2 = mul(e2);
      const d = e2[0] * e1[0] + e2[1] * e1[1] + e2[2] * e1[2];
      e2 = nrm(e2.map((x, k) => x - d * e1[k]));
    }
    mol.atoms = P.map((a) => {
      const d = [a.x - c[0], a.y - c[1], a.z - c[2]];
      return { ...a, x: d[0] * e1[0] + d[1] * e1[1] + d[2] * e1[2], y: d[0] * e2[0] + d[1] * e2[1] + d[2] * e2[2], z: 0 };
    });
    mol.projected = true;
    return mol;
  }

  /* ---------- Kimyasal yardımcılar ---------- */
  function prepare(mol) {
    const atoms = mol.atoms.map((a, i) => ({ ...a, i, nb: [], h: 0 }));
    const bonds = mol.bonds.map((b) => ({ ...b }));
    for (const b of bonds) {
      atoms[b.a].nb.push(b.b);
      atoms[b.b].nb.push(b.a);
    }
    const isH = (a) => a.el === 'H' || a.el === 'D';
    const hasExplicitH = atoms.some(isH);
    for (const a of atoms) {
      if (isH(a)) continue;
      a.hExplicit = a.nb.filter((j) => isH(atoms[j])).length;
      let implicit = 0;
      if (!hasExplicitH) {
        const sum = bonds.filter((b) => b.a === a.i || b.b === a.i).reduce((s, b) => s + (b.order === 4 ? 1.5 : Math.min(b.order, 3)), 0);
        const vals = VALENCES[a.el];
        if (vals) {
          let base = vals.find((v) => v >= sum - 1e-6) ?? vals[vals.length - 1];
          if (a.charge) base += a.el === 'C' ? -Math.abs(a.charge) : a.charge;
          implicit = Math.max(0, Math.round(base - sum));
        }
      }
      a.h = a.hExplicit + implicit;
    }
    // Ağır atoma bağlı H'ler (yoğun gösterimlerde gizlenir)
    for (const a of atoms) a.hidden = isH(a) && a.nb.length === 1 && !isH(atoms[a.nb[0]]);

    // Ölçek: ağır atomlar arası bağların ortancası = 1
    const lens = bonds
      .filter((b) => !isH(atoms[b.a]) && !isH(atoms[b.b]))
      .map((b) => Math.hypot(atoms[b.a].x - atoms[b.b].x, atoms[b.a].y - atoms[b.b].y))
      .filter((l) => l > 1e-3)
      .sort((x, y) => x - y);
    const med = lens.length ? lens[Math.floor(lens.length / 2)] : 1;
    for (const a of atoms) {
      a.x /= med;
      a.y /= med;
    }
    return { atoms, bonds, hasExplicitH, isH, projected: !!mol.projected };
  }

  /* Bağ bir halkada mı? Halka merkezini döndürür (en kısa alternatif yol) */
  function ringCenter(atoms, bond, isH) {
    const { a, b } = bond;
    const prev = new Map([[a, -1]]);
    const queue = [a];
    while (queue.length) {
      const u = queue.shift();
      if (u === b) break;
      for (const v of atoms[u].nb) {
        if (prev.has(v) || isH(atoms[v])) continue;
        if (u === a && v === b) continue; // doğrudan bağı kullanma
        prev.set(v, u);
        queue.push(v);
      }
    }
    if (!prev.has(b)) return null;
    const path = [];
    for (let v = b; v !== -1; v = prev.get(v)) path.push(v);
    if (path.length > 8) return null;
    return {
      x: path.reduce((s, i) => s + atoms[i].x, 0) / path.length,
      y: path.reduce((s, i) => s + atoms[i].y, 0) / path.length,
    };
  }

  /* Tam açık formülde H'ler veride yoksa boş açılara yerleştir */
  function addImplicitHydrogens(model) {
    const { atoms, bonds } = model;
    const n0 = atoms.length;
    for (let i = 0; i < n0; i++) {
      const a = atoms[i];
      const add = a.h - (a.hExplicit || 0);
      if (model.isH(a) || add <= 0) continue;
      const angs = a.nb.map((j) => Math.atan2(atoms[j].y - a.y, atoms[j].x - a.x));
      for (let k = 0; k < add; k++) {
        let ang;
        if (!angs.length) ang = (k * Math.PI) / 2;
        else {
          const s = [...angs].sort((x, y) => x - y);
          let best = -1;
          let at = 0;
          for (let m = 0; m < s.length; m++) {
            const from = s[m];
            const to = m + 1 < s.length ? s[m + 1] : s[0] + 2 * Math.PI;
            if (to - from > best) {
              best = to - from;
              at = from + (to - from) / 2;
            }
          }
          ang = at;
        }
        angs.push(ang);
        const j = atoms.length;
        atoms.push({ el: 'H', x: a.x + 0.95 * Math.cos(ang), y: a.y + 0.95 * Math.sin(ang), charge: 0, i: j, nb: [i], h: 0, hidden: false });
        a.nb.push(j);
        bonds.push({ a: i, b: j, order: 1, stereo: 0 });
      }
    }
  }

  /* ---------- Etiketler ---------- */
  function chargeText(q) {
    if (!q) return '';
    const s = q > 0 ? '+' : '−';
    return Math.abs(q) > 1 ? `${Math.abs(q)}${s}` : s;
  }

  // Etiket parçaları: [{t, sub?, sup?}] ve H'lerin yönü
  function labelFor(a, atoms, mode, isH) {
    const visibleNb = a.nb.filter((j) => !atoms[j].hidden);
    if (mode === 'full') return { core: a.el, h: 0, dir: 'right', charge: a.charge };
    const h = a.h;
    if (mode === 'skeletal' && a.el === 'C' && visibleNb.length > 0 && !a.charge) return null;
    // H'ler bağların olmadığı tarafa
    let mx = 0;
    let my = 0;
    for (const j of visibleNb) {
      const dx = atoms[j].x - a.x;
      const dy = atoms[j].y - a.y;
      const l = Math.hypot(dx, dy) || 1;
      mx += dx / l;
      my += dy / l;
    }
    let dir = 'right';
    if (visibleNb.length) {
      const fx = -mx;
      const fy = -my; // boş yön (molekül koordinatı: y yukarı)
      if (visibleNb.length === 1 || visibleNb.length > 2 || Math.abs(fx) >= Math.abs(fy) * 0.9) dir = fx < -0.05 ? 'left' : 'right';
      else dir = fy > 0 ? 'up' : 'down';
    }
    return { core: a.el, h: isH(a) ? 0 : h, dir, charge: a.charge };
  }

  /* ---------- Çizim ---------- */
  function render(molIn, opts = {}) {
    const mode = opts.mode || 'condensed';
    const colored = !!opts.colored;
    const model = prepare(molIn);
    if (mode === 'full' && !model.hasExplicitH) addImplicitHydrogens(model);
    const { atoms, bonds, isH } = model;
    if (mode === 'full') {
      for (const a of atoms) {
        if (!isH(a) || a.nb.length !== 1) continue;
        const p = atoms[a.nb[0]];
        const d = Math.hypot(a.x - p.x, a.y - p.y) || 1;
        a.x = p.x + ((a.x - p.x) / d) * 0.95;
        a.y = p.y + ((a.y - p.y) / d) * 0.95;
      }
    }

    const S = mode === 'skeletal' ? 34 : mode === 'full' ? 42 : 50; // bağ uzunluğu (px)
    const FS = 15; // yazı boyutu
    const SUB = 0.72;
    const CW = 0.64 * FS; // karakter genişliği (yaklaşık)
    const visible = (a) => (mode === 'full' ? true : !a.hidden);
    const P = (a) => ({ x: a.x * S, y: -a.y * S });

    // Etiket kutuları
    const labels = new Map();
    for (const a of atoms) {
      if (!visible(a)) continue;
      const lb = labelFor(a, atoms, mode, isH);
      if (!lb) continue;
      const p = P(a);
      const coreW = CW * a.el.length;
      const hText = lb.h ? `H${lb.h > 1 ? lb.h : ''}` : '';
      const hW = lb.h ? CW + (lb.h > 1 ? CW * SUB * String(lb.h).length : 0) : 0;
      const chg = chargeText(lb.charge);
      const chgW = chg ? CW * SUB * chg.length : 0;
      let box = { x0: p.x - coreW / 2, x1: p.x + coreW / 2, y0: p.y - FS * 0.55, y1: p.y + FS * 0.55 };
      if (hText) {
        if (lb.dir === 'right') box.x1 += hW;
        else if (lb.dir === 'left') box.x0 -= hW;
        else if (lb.dir === 'up') box.y0 -= FS * 1.05;
        else box.y1 += FS * 1.05;
      }
      if (chg) box.x1 += chgW;
      labels.set(a.i, { ...lb, p, coreW, hText, hW, chg, box });
    }

    const pad = 3;
    function clip(from, to, atomIdx) {
      const L = labels.get(atomIdx);
      if (!L) return from;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const b = L.box;
      let t = Infinity;
      if (dx > 1e-6) t = Math.min(t, (b.x1 + pad - from.x) / dx);
      if (dx < -1e-6) t = Math.min(t, (b.x0 - pad - from.x) / dx);
      if (dy > 1e-6) t = Math.min(t, (b.y1 + pad - from.y) / dy);
      if (dy < -1e-6) t = Math.min(t, (b.y0 - pad - from.y) / dy);
      if (!isFinite(t) || t >= 1) t = 0.45;
      return { x: from.x + dx * t, y: from.y + dy * t };
    }

    const parts = [];
    const ink = INK;
    const line = (a, b, extra = '') =>
      `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"${extra}/>`;

    for (const bd of bonds) {
      const A = atoms[bd.a];
      const B = atoms[bd.b];
      if (!visible(A) || !visible(B)) continue;
      const pa = P(A);
      const pb = P(B);
      const s = clip(pa, pb, A.i);
      const e = clip(pb, pa, B.i);
      const dx = e.x - s.x;
      const dy = e.y - s.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const order = bd.order === 4 ? 1.5 : bd.order;

      if (order === 1 && (bd.stereo === 1 || bd.stereo === 6)) {
        const w = S * 0.11;
        if (bd.stereo === 1) {
          parts.push(`<polygon points="${s.x.toFixed(1)},${s.y.toFixed(1)} ${(e.x + nx * w).toFixed(1)},${(e.y + ny * w).toFixed(1)} ${(e.x - nx * w).toFixed(1)},${(e.y - ny * w).toFixed(1)}" fill="${ink}" stroke="none"/>`);
        } else {
          const n = 6;
          for (let k = 1; k <= n; k++) {
            const t = k / n;
            const cx = s.x + dx * t;
            const cy = s.y + dy * t;
            parts.push(line({ x: cx + nx * w * t, y: cy + ny * w * t }, { x: cx - nx * w * t, y: cy - ny * w * t }));
          }
        }
        continue;
      }

      const gap = S * 0.17;
      if (order === 1) {
        parts.push(line(s, e));
      } else if (order === 3) {
        const g = gap * 0.9;
        parts.push(line(s, e));
        parts.push(line({ x: s.x + nx * g, y: s.y + ny * g }, { x: e.x + nx * g, y: e.y + ny * g }));
        parts.push(line({ x: s.x - nx * g, y: s.y - ny * g }, { x: e.x - nx * g, y: e.y - ny * g }));
      } else {
        // Çift (ya da aromatik) bağ: halkada iç tarafa kısaltılmış ikinci çizgi
        const ring = ringCenter(atoms, bd, isH);
        const labeledEnd = labels.has(A.i) || labels.has(B.i);
        let side = 0;
        if (ring) {
          const rc = { x: ring.x * S, y: -ring.y * S };
          side = Math.sign((rc.x - s.x) * nx + (rc.y - s.y) * ny) || 1;
        } else if (!labeledEnd) {
          let sum = 0;
          for (const [X, other] of [[A, B], [B, A]]) {
            for (const j of X.nb) {
              if (j === other.i || !visible(atoms[j]) || (mode !== 'full' && isH(atoms[j]))) continue;
              const q = P(atoms[j]);
              sum += (q.x - s.x) * nx + (q.y - s.y) * ny;
            }
          }
          side = Math.sign(sum);
        }
        const dash = order === 1.5 ? ' stroke-dasharray="4 3"' : '';
        if (side === 0) {
          const g = gap / 2;
          parts.push(line({ x: s.x + nx * g, y: s.y + ny * g }, { x: e.x + nx * g, y: e.y + ny * g }));
          parts.push(line({ x: s.x - nx * g, y: s.y - ny * g }, { x: e.x - nx * g, y: e.y - ny * g }, dash));
        } else {
          parts.push(line(s, e));
          const shA = labels.has(A.i) ? 0 : 0.14;
          const shB = labels.has(B.i) ? 0 : 0.14;
          parts.push(
            line(
              { x: s.x + dx * shA + nx * gap * side, y: s.y + dy * shA + ny * gap * side },
              { x: e.x - dx * shB + nx * gap * side, y: e.y - dy * shB + ny * gap * side },
              dash,
            ),
          );
        }
      }
    }

    // Anorganik koordinasyon/iyonik bağlar: metal merkez ile yakın donor/iyon arası (kovalent bağ yoksa)
    const hasMetal = atoms.some((a) => COORD_METAL.has(a.el) && visible(a));
    if (hasMetal) {
      for (const mi of atoms) {
        if (!COORD_METAL.has(mi.el) || !visible(mi)) continue;
        for (const aj of atoms) {
          if (aj === mi || isH(aj) || !visible(aj)) continue;
          if (mi.nb && mi.nb.includes(aj.i)) continue; // zaten kovalent bağlı
          const d = Math.hypot(mi.x - aj.x, mi.y - aj.y, (mi.z || 0) - (aj.z || 0));
          if (d > 0.5 && d < 1.35 * (covR(mi.el) + covR(aj.el))) {
            const s = clip(P(mi), P(aj), mi.i);
            const e = clip(P(aj), P(mi), aj.i);
            parts.push(line(s, e, ' stroke-dasharray="2 3" stroke-width="1.3"'));
          }
        }
      }
    }

    // Etiket metinleri
    const texts = [];
    for (const L of labels.values()) {
      const color = colored ? COLORS[L.core] || ink : ink;
      const { p } = L;
      const base = p.y + FS * 0.36;
      const sub = (n) => (n > 1 ? `<tspan font-size="${(FS * SUB).toFixed(1)}" dy="${(FS * 0.28).toFixed(1)}">${n}</tspan><tspan dy="${(-FS * 0.28).toFixed(1)}"></tspan>` : '');
      const chg = L.chg ? `<tspan font-size="${(FS * SUB).toFixed(1)}" dy="${(-FS * 0.42).toFixed(1)}">${L.chg}</tspan>` : '';
      const h = L.hText ? `H${sub(L.h)}` : '';
      let svgText;
      if (!L.hText || L.dir === 'up' || L.dir === 'down') {
        svgText = `<text x="${p.x.toFixed(1)}" y="${base.toFixed(1)}" text-anchor="middle">${esc(L.core)}${chg}</text>`;
        if (L.hText) {
          const hy = L.dir === 'up' ? base - FS * 1.05 : base + FS * 1.05;
          svgText += `<text x="${(p.x + (L.h > 1 ? CW * SUB * 0.35 : 0)).toFixed(1)}" y="${hy.toFixed(1)}" text-anchor="middle">${h}</text>`;
        }
      } else if (L.dir === 'right') {
        svgText = `<text x="${(p.x - L.coreW / 2).toFixed(1)}" y="${base.toFixed(1)}" text-anchor="start">${esc(L.core)}${h}${chg}</text>`;
      } else {
        svgText = `<text x="${(p.x + L.coreW / 2).toFixed(1)}" y="${base.toFixed(1)}" text-anchor="end">${h}${esc(L.core)}${chg}</text>`;
      }
      texts.push(`<g fill="${color}">${svgText}</g>`);
    }

    // Görünüm kutusu
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const a of atoms) {
      if (!visible(a)) continue;
      const p = P(a);
      const L = labels.get(a.i);
      const b = L ? L.box : { x0: p.x, x1: p.x, y0: p.y, y1: p.y };
      x0 = Math.min(x0, b.x0);
      y0 = Math.min(y0, b.y0);
      x1 = Math.max(x1, b.x1);
      y1 = Math.max(y1, b.y1);
    }
    if (!isFinite(x0)) return { svg: '', width: 0, height: 0, projected: model.projected };

    // Anorganik kompleks/iyon: yapıyı köşeli parantez içine al, toplam yükü sağ üstte göster
    let bracket = '';
    if (hasMetal) {
      const arm = Math.min(14, (y1 - y0) * 0.12 + 4);
      const bx0 = x0 - 7, bx1 = x1 + 7, by0 = y0 - 1, by1 = y1 + 1;
      bracket = `<g stroke="${ink}" stroke-width="1.6" stroke-linecap="round" fill="none">`
        + line({ x: bx0, y: by0 }, { x: bx0, y: by1 }) + line({ x: bx0, y: by0 }, { x: bx0 + arm, y: by0 }) + line({ x: bx0, y: by1 }, { x: bx0 + arm, y: by1 })
        + line({ x: bx1, y: by0 }, { x: bx1, y: by1 }) + line({ x: bx1, y: by0 }, { x: bx1 - arm, y: by0 }) + line({ x: bx1, y: by1 }, { x: bx1 - arm, y: by1 })
        + '</g>';
      const q = atoms.reduce((s, a) => s + (visible(a) ? (a.charge || 0) : 0), 0);
      x0 = bx0;
      x1 = bx1;
      if (q) {
        const qt = (Math.abs(q) > 1 ? Math.abs(q) : '') + (q > 0 ? '+' : '−');
        bracket += `<text x="${(bx1 + 3).toFixed(1)}" y="${(by0 + FS * 0.5).toFixed(1)}" font-family="${FONT}" font-size="${(FS * 0.8).toFixed(1)}" font-weight="600" fill="${ink}" text-anchor="start">${qt}</text>`;
        x1 = bx1 + FS;
      }
    }

    const M = 14;
    const w = x1 - x0 + 2 * M;
    const h = y1 - y0 + 2 * M;
    const title = opts.title ? `<title>${esc(opts.title)}</title>` : '';
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${(x0 - M).toFixed(1)} ${(y0 - M).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}" role="img">` +
      title +
      `<g stroke="${ink}" stroke-width="1.6" stroke-linecap="round" fill="none">${parts.join('')}</g>` +
      bracket +
      `<g font-family="${FONT}" font-size="${FS}" font-weight="500">${texts.join('')}</g></svg>`;
    return { svg, width: w, height: h, projected: model.projected };
  }

  M3D.Formula2D = { parseMolblock, fromModelAtoms, render };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Formula2D;
})(typeof window !== 'undefined' ? window : globalThis);
