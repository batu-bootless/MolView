/*
 * Çalışma tezgâhı: üst çubuğun altındaki sekmeli araç şeridi (hızlı erişim, sekmeler, adları yazan gruplar, protein ve
 * kristal için bağlam sekmesi), parça ve element seçicileri, bağ/açı/dihedral kutusu ve alttaki durum çubuğu. Düzenleme işlemlerini js/builder-ui.js yapar; burada yalnız denetimler vardır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const en = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const nf = (v, d) => (en() ? v.toFixed(d) : v.toFixed(d).replace('.', ','));
  const BU = () => M3D.BuilderUI;

  /* ---------- simgeler (24×24, çizgi) ---------- */
  const ICON = {
    new: '<path d="M7 3.5h7l4 4v13H7z"/><path d="M12.5 11v6M9.5 14h6"/>',
    open: '<path d="M3 18.5V6a1.5 1.5 0 0 1 1.5-1.5H9l2 2.5h7A1.5 1.5 0 0 1 19.5 8.500V10"/><path d="M3 18.5 6 10h15.500l-3 8.500z"/>',
    save: '<path d="M5 4h11l3.5 3.500V20H5z"/><path d="M8.5 4v5h6V4M8.5 20v-6h7v6"/>',
    export: '<path d="M12 4v11m0 0-4-4m4 4 4-4M4.5 19.500h15"/>',
    undo: '<path d="M9 7 4.5 11.5 9 16"/><path d="M4.5 11.500H14a5 5 0 0 1 0 10h-2"/>',
    redo: '<path d="m15 7 4.5 4.500L15 16"/><path d="M19.5 11.500H10a5 5 0 0 0 0 10h2"/>',
    select: '<path d="m6 3.5 12.5 7.5-5.5 1.5-2.5 5.500z"/><path d="m13 13 4.5 6.5"/>',
    box: '<path d="M4 4h11v11H4z" stroke-dasharray="2.6 2.2"/><path d="m13 12.500 7.5 3-3.200 1.200-1.300 3.300z" fill="currentColor"/>',
    ring: '<path d="m12 3.5 7.4 4.250v8.500L12 20.500l-7.4-4.250v-8.500z"/><circle cx="12" cy="12" r="4.3"/>',
    group: '<path d="M3 17.5 8.5 14l5.5 3.5"/><path d="M8.5 14V8.5"/><circle cx="8.5" cy="6" r="2.3"/><path d="M17 14.500v6M14 17.500h6" transform="translate(1 -7)"/>',
    residue: '<path d="M3 15c2-6 4-6 6 0s4 6 6 0 4-6 6 0"/><path d="M6 8.500V5M12 21v-2.500M18 8.500V5"/>',
    bond: '<circle cx="5.5" cy="17.5" r="2.5"/><circle cx="18.5" cy="6.5" r="2.5"/><path d="m7.5 15.8 9-7.6"/><path d="m5 10 4-3.500M5 10V7.300M5 10h2.7"/>',
    angle: '<circle cx="5" cy="6" r="2"/><circle cx="7" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M5.4 8l1.3 8M9 18h8"/><path d="M6.3 12.500a5.5 5.5 0 0 1 6 5.2"/>',
    dihedral: '<circle cx="4.5" cy="5" r="2"/><circle cx="8.5" cy="13.5" r="2"/><circle cx="15.5" cy="13.5" r="2"/><circle cx="19.5" cy="5" r="2"/><path d="m5.4 6.8 2.3 5M10.5 13.500h3M16.3 11.800l2.3-5"/><path d="M8.5 19.500c2 1.3 5 1.3 7 0m0 0-.3-2.300m.3 2.3-2.3.2"/>',
    addh: '<path d="M4 6v12M12 6v12M4 12h8M16 12h5M18.5 9.500v5"/>',
    delete: '<circle cx="10" cy="11" r="6"/><path d="M15.5 16.5 20.5 21.500M20.5 16.500l-5 5"/>',
    clean: '<path d="M14.5 3.5 9 12.5"/><path d="M6.5 12.500h7l2 8H4.500z"/><path d="M8 20.500v-3M11.5 20.500v-3"/><path d="M18.5 5v3M17 6.500h3M19.5 11v2"/>',
    sym: '<path d="M12 3v18" stroke-dasharray="2.5 2"/><path d="M9 6.5 3.5 17.500H9zM15 6.500l5.5 11H15z"/>',
    measure: '<path d="m3.5 15.5 12-12 5 5-12 12z"/><path d="m7 12 2 2M10 9l3 3M13 6l2 2"/>',
    style: '<circle cx="7" cy="16.5" r="3.5"/><circle cx="17" cy="7.5" r="3.5" fill="currentColor" fill-opacity="0.25"/><path d="m9.700 14.200 4.600-4.400"/>',
    color: '<path d="M12 3.500a8.500 8.500 0 1 0 0 17c1.600 0 2-1 1.600-2.200-.5-1.500.3-2.800 1.900-2.800h2a3 3 0 0 0 3-3c0-5-3.800-9-8.500-9z"/><circle cx="8" cy="10" r="1" fill="currentColor"/><circle cx="12.500" cy="7.500" r="1" fill="currentColor"/><circle cx="16.500" cy="10.500" r="1" fill="currentColor"/>',
    label: '<path d="M4 5.500h9l7 6.500-7 6.500H4z"/><path d="M7.500 14.500 9.500 9l2 5.500M8.200 12.800h2.600"/>',
    surface: '<path d="M4 13c0-5 3-8.500 7-8.500 3 0 3.500 2 5.500 3s4 2.500 4 6-3 6.500-7.500 6.500S4 18 4 13z"/><path d="M4.500 13.500c3-2 5 1 8 .5s4-3 7.500-2.500" stroke-dasharray="2 2"/>',
    mode: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" fill-opacity="0.35"/><path d="M12 4v16"/>',
    fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><circle cx="12" cy="12" r="3"/>',
    zoom: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.300 15.300 5.200 5.200M10.500 7.800v5.400M7.800 10.500h5.400"/>',
    look: '<path d="M12 13V4m0 9 7 4.500M12 13l-7 4.500"/><path d="m10.300 5.700 1.700-1.700 1.700 1.700M17.700 19l1.300-1.500-.8-2M6.300 19 5 17.500l.8-2"/>',
    views: '<path d="M3.500 7.500h4l1.500-2.500h6l1.500 2.500h4V19h-17z"/><circle cx="12" cy="13" r="3.500"/>',
    spin: '<path d="M4.500 12c0-2.200 3.400-4 7.500-4s7.500 1.800 7.500 4-3.400 4-7.500 4"/><path d="m14 13.500-2.500 2.500 2.500 2.500"/><path d="M12 3.500v3M12 18.500v2" opacity="0.6"/>',
    symel: '<path d="M12 2.500v19" stroke-dasharray="3 2"/><path d="m5 9 9-3 5 9-9 3z" fill="currentColor" fill-opacity="0.15"/><circle cx="12" cy="12" r="1.300" fill="currentColor"/>',
    spectrum2: '<path d="M3 19h18"/><path d="M4 19V9"/><path d="M8 19V5"/><path d="M12 19v-8"/><path d="M16 19V7"/><path d="M20 19v-5"/><circle cx="8" cy="3.200" r="1.400"/>',
    builder: '<path d="M3 20.5h18"/><path d="M5 20.5v-6h4v6"/><path d="M10.5 20.5V9h4v11.500"/><circle cx="17.500" cy="6.500" r="2.200"/><path d="M17.500 8.700v11.800"/>',
    pka: '<path d="M4 19.5h16"/><path d="M6 19.5V8.5a2.5 2.5 0 0 1 5 0v11"/><path d="M13.5 13.5h6"/><path d="M16.5 10.5v6"/>',
    steric: '<circle cx="12" cy="13" r="7.500" stroke-dasharray="2.600 2"/><circle cx="12" cy="13" r="2"/><circle cx="16" cy="9" r="3" fill="currentColor" fill-opacity="0.25"/><circle cx="8" cy="8.500" r="2.500" fill="currentColor" fill-opacity="0.25"/>',
    crystal: '<path d="m12 3 7.500 4.300v9.400L12 21l-7.500-4.300V7.300z"/><path d="M12 12v9M12 12l7.500-4.700M12 12 4.500 7.300"/><circle cx="12" cy="12" r="1.600" fill="currentColor"/>',
    shape: '<path d="m12 3 8 7-3 9H7l-3-9z"/><path d="M12 3v9m0 0 8-2m-8 2-8-2m8 2 5 7m-5-7-5 7"/>',
    newman: '<circle cx="12" cy="12" r="5.500"/><path d="M12 12V3.500M12 12l-7 4M12 12l7 4M9.300 7.200 7 3.500M17.500 12h4M9.300 16.800 7 20.500"/>',
    multi: '<rect x="3.500" y="5" width="8" height="14" rx="1.500"/><rect x="12.500" y="5" width="8" height="14" rx="1.500"/>',
    profile: '<path d="M4 4v16h16"/><path d="M6.500 15h2.500l2.500-8H14l2 5h3.500"/>',
    script: '<path d="M8 4.5H6.5A1.5 1.5 0 0 0 5 6v12a1.5 1.5 0 0 0 1.5 1.5H8"/><path d="M16 4.5h1.5A1.5 1.5 0 0 1 19 6v12a1.5 1.5 0 0 1-1.5 1.5H16"/><path d="m10.5 9.5-2 2.5 2 2.5M13.5 9.5l2 2.5-2 2.5"/>',
    totable: '<rect x="3.500" y="5" width="12" height="13" rx="1.500"/><path d="M3.500 9.500h12M3.500 13.700h12M9.500 5v13M20 9v7m0 0-2.300-2.300M20 16l2.300-2.300" transform="translate(-1 0)"/>',
    image: '<rect x="3.500" y="5" width="17" height="14" rx="2"/><path d="m4.500 17 5-5 3.500 3.500 2.500-2.500 4 4"/><circle cx="15.500" cy="9.500" r="1.400"/>',
    movie: '<rect x="3.500" y="6" width="12" height="12" rx="2"/><path d="m15.500 10.500 5-3v9l-5-3z"/>',
    more: '<path d="m6 6 6 6-6 6M12 6l6 6-6 6"/>',
    plib: '<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><path d="M9.500 4.500v15"/><path d="M5.500 8h2M5.500 11h2M5.500 14h2"/>',
    pinfo: '<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><path d="M14.500 4.500v15"/><path d="M16.500 8h2M16.500 11h2M16.500 14h2"/>',
    ptree: '<path d="M5 4v14.500h4M5 10h4"/><rect x="9" y="7.500" width="11" height="5" rx="1.200"/><rect x="9" y="16" width="11" height="5" rx="1.200"/><rect x="3" y="3" width="8" height="3" rx="1"/>',
    pcube: '<path d="m12 3 8 4.500v9L12 21l-8-4.500v-9z"/><path d="M12 12v9M12 12l8-4.500M12 12 4 7.500"/>',
    compute: '<path d="M7 4.500v15l12-7.500z" fill="currentColor"/>',
    lastresult: '<path d="M4 4v16h16"/><path d="m7 15 3.500-5 3 3 5-7"/>',
    job_sp: '<path d="M4 20h16"/><circle cx="12" cy="11" r="3" fill="currentColor"/><path d="M12 3v2.500M12 16.500V19M4 11h2.500M17.500 11H20"/>',
    job_opt: '<path d="M4 5c2 10 5 13.500 8 13.500S18 15 20 5"/><circle cx="12" cy="16" r="2.200" fill="currentColor"/>',
    job_optfreq: '<path d="M3 12h2.500l2-6 3.500 13 3.500-13 2.500 6H21"/>',
    job_td: '<path d="M4 4v16h16"/><path d="M6 17c3 0 3-9 5.500-9S14 15 16 15s2 2 4 2"/>',
    job_nmr: '<path d="M3 19h18"/><path d="M6 19v-6M9 19V6M11 19V9M15 19V4M18 19v-8"/>',
    job_ts: '<path d="M3 18c4 0 5-12 9-12s4 8 9 8"/><circle cx="12" cy="6" r="2" fill="currentColor"/>',
    job_conformers: '<path d="m4 8 4-3 4 3 4-3 4 3"/><path d="m4 14 4-3 4 3 4 3 4-3" stroke-dasharray="2.400 2"/><path d="m4 20 4-3 4 3 4-3 4 3" opacity="0.55"/>',
    dock: '<path d="M4 6c0 9 3 13 8 13s8-4 8-13h-4c0 4-1 6-4 6s-4-2-4-6z"/><circle cx="12" cy="5.500" r="2.500" fill="currentColor"/>',
    calcs: '<rect x="4" y="4" width="16" height="4.500" rx="1.200"/><rect x="4" y="10" width="16" height="4.500" rx="1.200"/><rect x="4" y="16" width="16" height="4.500" rx="1.200"/>',
    calctable: '<rect x="3.500" y="4.500" width="17" height="15" rx="1.500"/><path d="M3.500 9.500h17M3.500 14.500h17M10 4.500v15"/>',
    kinetics: '<path d="M4 4v16h16"/><path d="M6 7c2 8 5 10 13 10"/><path d="M6 17c4 0 5-9 13-9" stroke-dasharray="2.400 2"/>',
    calcimport: '<path d="M7 3.500h7l4 4v13H7z"/><path d="M12.500 9v7m0 0-3-3m3 3 3-3"/>',
    convert: '<path d="M4 8h13m0 0-3.500-3.500M17 8l-3.500 3.500"/><path d="M20 16H7m0 0 3.500-3.500M7 16l3.500 3.500"/>',
    table: '<rect x="3.500" y="4.500" width="17" height="15" rx="1.500"/><path d="M3.500 9.500h17M9 9.500v10M15 9.500v10M3.500 14.500h17"/>',
    report: '<path d="M7 3.500h7l4 4v13H7z"/><path d="M9.500 12h6M9.500 15.500h6M14 3.500V8h4"/>',
    protocol: '<path d="M9.500 3.500h5M10.500 3.500v5.200l-5 8.800a2 2 0 0 0 1.800 3h9.400a2 2 0 0 0 1.800-3l-5-8.800V3.500"/><path d="M8 14.500h8"/>',
    water: '<path d="M12 3.500c4 5 6 7.800 6 11a6 6 0 0 1-12 0c0-3.200 2-6 6-11z"/><path d="M9.500 15a2.500 2.500 0 0 0 2.500 2.500"/>',
    predict: '<path d="M12 3.500v17M5 7l14 0"/><path d="m5 7-2.500 6.500h5zM19 7l-2.500 6.500h5z"/><path d="M8 20.500h8"/>',
    safety: '<path d="m12 3.500 7.500 3v5.500c0 4.500-3 7.300-7.500 8.500-4.500-1.200-7.500-4-7.500-8.500V6.500z"/><path d="m9 12 2.200 2.200L15.200 10"/>',
    mass: '<path d="M3 19.500h18"/><path d="M5.500 19.500v-4M8.500 19.500v-8M12 19.500v-15M15 19.500v-6M18.500 19.500v-10"/>',
    mirror: '<path d="M12 3v18" stroke-dasharray="2.500 2"/><path d="M9 7 4 12l5 5zM15 7l5 5-5 5z"/>',
    coords: '<path d="M7 17V5M7 17h12M7 17l-3.500 3.500"/><path d="m5 7 2-2 2 2M17 15l2 2-2 2"/><circle cx="13.500" cy="10.500" r="1.800" fill="currentColor"/>',
  };
  const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;

  const doc = root.document;
  function h(tag, attrs = {}, ...kids) {
    const n = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.flat().filter((x) => x != null));
    return n;
  }

  /* ---------- parça küçük resmi ---------- */
  const HET = { N: '#1d4ed8', O: '#c81e1e', S: '#8a6d00', F: '#15803d', Cl: '#15803d', Br: '#9a3412', I: '#6d28d9', P: '#c2410c', B: '#b45309', Si: '#8a6d3b' };
  const SUBS = '₀₁₂₃₄₅₆₇₈₉';
  const sub = (n) => (n > 1 ? String(n).replace(/\d/g, (d) => SUBS[d]) : '');
  /** Parçanın 3B koordinatlarını en geniş göründüğü düzleme izdüşürüp çizgi formülü çizer; mavi nokta bağlanma yeridir. */
  function sketch(f, W = 64, H = 48) {
    const at = f.atoms;
    const nb = at.map(() => []);
    for (const [a, b] of f.bonds) { nb[a].push(b); nb[b].push(a); }
    const heavy = at.map((a, i) => i).filter((i) => at[i][0] !== 'H');
    const nH = (i) => nb[i].filter((j) => at[j][0] === 'H' && j !== f.leaving).length;
    if (heavy.length === 1) {
      const e = at[heavy[0]][0];
      const n = nH(heavy[0]);
      return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="M6 ${H / 2}H20" stroke="#5b687d" stroke-width="1.8"/><circle cx="6" cy="${H / 2}" r="3" fill="#2563eb"/><text x="23" y="${H / 2 + 5}" font-size="15" font-weight="600" fill="${HET[e] || '#16202f'}">${e}${n ? `H${sub(n)}` : ''}</text></svg>`;
    }
    const pts = heavy.map((i) => at[i].slice(1));
    const c = [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);
    const rel = (i) => [0, 1, 2].map((k) => at[i][k + 1] - c[k]);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const spread = (d) => heavy.reduce((s, i) => s + dot(rel(i), d) ** 2, 0);
    let normal = [0, 0, 1];
    let best = Infinity;
    for (let k = 0; k < 200; k++) {
      const z = 1 - (k + 0.5) / 200;
      const r = Math.sqrt(1 - z * z);
      const d = [r * Math.cos(2.399963 * k), r * Math.sin(2.399963 * k), z];
      const s = spread(d);
      if (s < best) { best = s; normal = d; }
    }
    const ref = Math.abs(normal[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
    const e1 = unit(cross(normal, ref));
    const e2 = cross(normal, e1);
    let ux = e1;
    let uy = e2;
    best = -1;
    for (let k = 0; k < 36; k++) {
      const t = (k * Math.PI) / 36;
      const d = e1.map((x, i) => x * Math.cos(t) + e2[i] * Math.sin(t));
      const s = spread(d);
      if (s > best + 1e-9) { best = s; ux = d; uy = e1.map((x, i) => -x * Math.sin(t) + e2[i] * Math.cos(t)); }
    }
    const show = [...heavy, f.leaving].filter((i) => i != null && at[i]);
    if (dot(rel(f.leaving), ux) > 0) { ux = ux.map((x) => -x); uy = uy.map((x) => -x); } // bağlanma yeri solda
    const xy = new Map(show.map((i) => [i, [dot(rel(i), ux), -dot(rel(i), uy)]]));
    const xs = [...xy.values()].map((p) => p[0]);
    const ys = [...xy.values()].map((p) => p[1]);
    const w = Math.max(...xs) - Math.min(...xs) || 1;
    const hh = Math.max(...ys) - Math.min(...ys) || 1;
    const s = Math.min((W - 16) / w, (H - 14) / hh, 15);
    const mx = (Math.max(...xs) + Math.min(...xs)) / 2;
    const my = (Math.max(...ys) + Math.min(...ys)) / 2;
    const P = (i) => { const p = xy.get(i); return [W / 2 + (p[0] - mx) * s, H / 2 + (p[1] - my) * s]; };
    const n1 = (v) => v.toFixed(1);
    let out = '';
    for (const [a, b, o] of f.bonds) {
      if (!xy.has(a) || !xy.has(b)) continue;
      const [x1, y1] = P(a);
      const [x2, y2] = P(b);
      const L = Math.hypot(x2 - x1, y2 - y1) || 1;
      const ox = (-(y2 - y1) / L) * 1.7;
      const oy = ((x2 - x1) / L) * 1.7;
      for (const k of o === 2 ? [-1, 1] : o === 3 ? [-1.5, 0, 1.5] : [0]) out += `M${n1(x1 + ox * k)} ${n1(y1 + oy * k)}L${n1(x2 + ox * k)} ${n1(y2 + oy * k)}`;
    }
    let tx = '';
    for (const i of heavy) {
      const e = at[i][0];
      if (e === 'C') continue;
      const [x, y] = P(i);
      const k = nH(i);
      const lab = `${e}${k ? `H${sub(k)}` : ''}`;
      tx += `<rect x="${n1(x - 3.6 * lab.length)}" y="${n1(y - 5)}" width="${n1(7.2 * lab.length)}" height="10" fill="#fff"/><text x="${n1(x)}" y="${n1(y + 3.5)}" font-size="10" font-weight="600" text-anchor="middle" fill="${HET[e] || '#16202f'}">${lab}</text>`;
    }
    const [lx, ly] = P(f.leaving);
    return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${out}" stroke="#39465a" stroke-width="1.3" fill="none" stroke-linecap="round"/>${tx}<circle cx="${n1(lx)}" cy="${n1(ly)}" r="2.8" fill="#2563eb"/></svg>`;
  }

  /* ---------- durum ---------- */
  let ctx = null;
  let strip = null;
  let pop = null;
  let popFor = null;
  let ic = null;
  let hint = null;
  let bar = null;
  const btns = {};
  const pickedFrag = { ring: 'benz', group: 'me', residue: 'ala' }; // her seçicide son seçilen parça
  let fragKind = null; // etkin parça aracını hangi düğme açtı
  let jobs = { running: 0, queued: 0 };
  let current = null;

  const GROUPS = { ring: ['ring'], group: ['func', 'ligand', 'user'], residue: ['amino', 'nucleo'] };
  const TITLES = { ring: 'Halkalar', group: 'Gruplar ve ligandlar', residue: 'Amino asitler ve nükleozitler' };

  /**
   * Şerit düğmesi. o: { title, name (düğmenin altındaki kısa ad), run, menu, tool, glyph, icon, size: 'lg' }
   * Adı olan düğme simge + ad olarak çizilir; şerit daralınca grup yalnız simgeye iner (.sm).
   */
  function button(key, o) {
    const b = h('button', { type: 'button', class: `ts-btn${o.name ? ' has-name' : ''}${o.cls ? ` ${o.cls}` : ''}`, id: `ts-${key}`, title: o.title, 'aria-label': o.label || o.title, 'aria-haspopup': o.menu ? 'dialog' : null, 'aria-pressed': o.tool ? 'false' : null, onclick: o.run });
    b.innerHTML = `<span class="ts-ic">${o.glyph ? `<span class="ts-glyph" data-noi18n>${o.glyph}</span>` : svg(o.icon || key)}</span>${o.name ? '<span class="ts-name"></span>' : ''}${o.menu ? '<svg class="ts-caret" viewBox="0 0 10 10" aria-hidden="true"><path d="m2 3.5 3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>' : ''}`;
    if (o.name) b.querySelector('.ts-name').textContent = o.name;
    btns[key] = b;
    return b;
  }

  /* ---------- sekmeler ---------- */
  const PREF = 'molview.serit';
  function prefs(patch) {
    let p = {};
    try { p = JSON.parse(root.localStorage.getItem(PREF) || '{}') || {}; } catch { /* bozuk kayıt: varsayılan */ }
    if (!patch) return p;
    p = { ...p, ...patch };
    try { root.localStorage.setItem(PREF, JSON.stringify(p)); } catch { /* depolama kapalı ya da dolu */ }
    return p;
  }
  let body = null; // grupların durduğu satır
  let tabbar = null;
  const panels = {};
  const tabs = {};
  let tab = 'home';

  /** Şerit sekmesi açar. Küçültülmüş şeritte gruplar sahnenin üstünde geçici açılır. */
  function showTab(id, { focus = false, peek = true } = {}) {
    if (!panels[id] || tabs[id].hidden) return;
    const was = tab;
    tab = id;
    for (const k of Object.keys(panels)) {
      panels[k].hidden = k !== id;
      tabs[k].setAttribute('aria-selected', String(k === id));
      tabs[k].tabIndex = k === id ? 0 : -1;
    }
    if (was !== id) closePop();
    if (strip.classList.contains('rb-min')) strip.classList.toggle('rb-peek', peek);
    panels[id].append(btns.more.closest('.ts-group'));
    foldW = -1;
    fold();
    if (focus) tabs[id].focus();
  }
  /** Düğmenin bulunduğu sekmeyi öne getirir (menü, palet ve kısayoldan açılan seçiciler için). */
  function reveal(b) {
    const p = b.closest('.rb-panel');
    if (p && p.dataset.rb !== tab) showTab(p.dataset.rb);
    else if (strip.classList.contains('rb-min')) { strip.classList.add('rb-peek'); foldW = -1; fold(); }
  }
  function minimize(on) {
    strip.classList.toggle('rb-min', on);
    strip.classList.remove('rb-peek');
    const m = strip.querySelector('#rb-min');
    m.setAttribute('aria-expanded', String(!on));
    m.title = T(on ? 'Şeridi aç (Ctrl+F1)' : 'Şeridi küçült (Ctrl+F1)');
    m.setAttribute('aria-label', T(on ? 'Şeridi aç' : 'Şeridi küçült'));
    prefs({ min: on });
    foldW = -1;
    fold();
  }
  /** Açılır/kapanır pencere bölümleri (Görünüm sekmesindeki "Paneller"). */
  const PANES = {
    lib: { get: () => (root.matchMedia('(max-width: 1180px)').matches ? doc.body.classList.contains('lib-open') : !doc.body.classList.contains('lib-collapsed')), run: () => ctx.run('toggle-library') },
    info: { get: () => !doc.body.classList.contains('info-collapsed'), run: () => ctx.run('toggle-info') },
    tree: { get: () => !!(M3D.SceneTree && M3D.SceneTree.isOpen()), run: () => M3D.SceneTree && M3D.SceneTree.toggle() },
    cube: { get: () => !!(M3D.ViewCube && M3D.ViewCube.isShown()), run: () => M3D.ViewCube && M3D.ViewCube.toggle() },
  };

  function build() {
    const act = (a) => () => ctx.run(a);
    const tool = (name) => () => useTool(name);
    const g = (label, ...kids) => h('div', { class: 'ts-group', role: 'group', 'aria-label': label }, h('div', { class: 'ts-row' }, ...kids), h('span', { class: 'ts-cap', 'aria-hidden': 'true', text: label }));
    const card = (sel, none) => () => { const c = doc.querySelector(sel); if (!c || c.hidden) ctx.toast(T(none), 'info'); else openCard(sel); };
    const pane = (k, name, title, icon) => button(`p-${k}`, { name, title, icon, tool: true, run: () => { PANES[k].run(); sync(); } });
    const click = (sel) => () => { const b = doc.querySelector(sel); ctx.showPanel(); if (b) b.click(); };
    // Kristal kartındaki denetimi şeritten kullanır; kart açılır ki ayarı (olasılık, hkl, tekrar) görünsün
    const crystal = (sel, none) => () => {
      const b = doc.querySelector(sel);
      if (!b) { ctx.toast(T(none), 'info'); return; }
      openCard('#crystal-card');
      b.click();
    };
    const analysis = (k) => () => { openCard('#protein-card'); click(`#pa-tabs [data-pa="${k}"]`)(); };
    const set = (patch) => () => { if (!['3d', 'split'].includes(ctx.view())) ctx.setView('3d'); ctx.update(typeof patch === 'function' ? patch() : patch); };

    const qat = h('div', { class: 'rb-qat', role: 'group', 'aria-label': 'Hızlı erişim' },
      button('new', { title: 'Yeni molekül: seçili parça ya da elementle boş sahnede başla', run: () => startNew() }),
      button('open', { title: 'Yapı dosyası ya da proje aç (Ctrl+O)', run: act('open') }),
      button('save', { title: 'Projeyi kaydet (Ctrl+S)', run: act('save-project') }),
      button('undo', { title: 'Düzenlemeyi geri al (Ctrl+Z)', run: () => BU().undo() }),
      button('redo', { title: 'Düzenlemeyi yinele (Ctrl+Y)', run: () => BU().redo() }));

    const TABS = [
      ['home', 'Ana sayfa', [
        g('Seçim',
          button('select', { name: 'Seç', title: 'Seç ve incele: atoma tıklayınca bilgisi görünür (Esc)', tool: true, run: tool('select') }),
          button('box', { name: 'Alan seç', title: 'Dikdörtgenle seç: sürükleyerek atom seçer (Shift ekler, Ctrl çıkarır)', tool: true, run: () => useTool('box') })),
        g('Yapı ekle',
          button('element', { name: 'Element', glyph: 'C', title: 'Element: atomu seçtiğiniz elemente çevirir', menu: true, tool: true, run: () => openPop('element') }),
          button('ring', { name: 'Halka', title: 'Halka ekle', menu: true, tool: true, run: () => openPop('ring') }),
          button('group', { name: 'Grup', title: 'Fonksiyonel grup ya da ligand ekle', menu: true, tool: true, run: () => openPop('group') }),
          button('residue', { name: 'Kalıntı', title: 'Amino asit ya da nükleozit ekle', menu: true, tool: true, run: () => openPop('residue') })),
        g('Düzenle',
          button('addh', { name: 'H ekle', title: 'Eksik hidrojenleri tamamla', run: () => edit(() => BU().hydrogens(true)) }),
          button('delete', { name: 'Sil', title: 'Atom sil: tıklanan atomu ve hidrojenlerini siler', tool: true, run: tool('delete') }),
          button('clean', { name: 'Yapıyı düzelt', title: 'Düzelt: yapıyı kuvvet alanıyla iyileştirir', run: () => edit(() => BU().clean()) })),
        g('Geometri',
          button('measure', { name: 'Ölç', title: 'Mesafe, açı ya da dihedral ölç', menu: true, run: () => openPop('measure') }),
          button('bond', { name: 'Bağ', title: 'Bağ: iki atom seçip uzunluğu ve bağ derecesini değiştir', tool: true, run: tool('bond') }),
          button('angle', { name: 'Açı', title: 'Açı: üç atom seçip açıyı değiştir', tool: true, run: tool('angle') }),
          button('dihedral', { name: 'Dihedral', title: 'Dihedral: dört atom seçip burulma açısını değiştir', tool: true, run: tool('dihedral') })),
        g('Gösterim',
          button('style', { name: 'Stil', title: 'Gösterim biçimi: top-çubuk, çubuk, tel, dolu küre, kurdele', menu: true, run: () => openPop('style') }),
          button('color', { name: 'Renk', title: 'Renklendirme ve zemin', menu: true, run: () => openPop('color') }),
          button('label', { name: 'Etiket', title: 'Atom etiketleri', menu: true, run: () => openPop('label') }),
          button('surface', { name: 'Yüzey', title: 'Moleküler yüzey', menu: true, run: () => openPop('surface') })),
        g('Hesap',
          button('compute', { name: 'Hesapla', cls: 'ts-main', title: 'Hesapla: açık molekül için hesap kur ve çalıştır', run: act('calc-setup') }),
          button('lastresult', { name: 'Sonuç', title: 'Son hesap sonucunu aç', run: act('calc-results') })),
      ]],
      ['view', 'Görünüm', [
        g('Bakış',
          button('fit', { name: 'Sığdır', title: 'Bütün yapıyı ekrana sığdır (R)', run: act('reset') }),
          button('zoom', { name: 'Yakınlaş', title: 'Yakınlaş: seçime, çizilen alana, liganda', menu: true, run: () => openPop('zoom') }),
          button('look', { name: 'Yön', title: 'Eksen boyunca bak', menu: true, run: () => openPop('look') }),
          button('views', { name: 'Kayıtlı', title: 'Kayıtlı görünümler', menu: true, run: () => openPop('views') })),
        g('Görüntü',
          button('mode', { name: 'Kip', title: 'Görünüm kipi: yumuşak gölge, ana çizgi, yayın, izdüşüm, stereo', menu: true, run: () => openPop('mode') }),
          button('spin', { name: 'Döndür', title: 'Kendi çevresinde döndür (Boşluk)', tool: true, run: act('spin') })),
        g('Karşılaştır',
          button('multi', { name: 'Yan yana', title: 'Yan yana görünüm: yapıları birlikte döndürerek karşılaştır', run: act('multi-view') }),
          button('newman', { name: 'Newman', title: 'Newman izdüşümü: iki ya da dört atom seçin', run: act('newman') })),
        g('Paneller',
          pane('lib', 'Kütüphane', 'Kütüphane panelini göster ya da gizle (Ctrl+L)', 'plib'),
          pane('tree', 'Yapı ağacı', 'Yapı ağacını göster ya da gizle', 'ptree'),
          pane('info', 'Bilgi', 'Bilgi panelini göster ya da gizle (Ctrl+Shift+L)', 'pinfo'),
          pane('cube', 'Yön küpü', 'Yön küpünü göster ya da gizle', 'pcube')),
      ]],
      ['analyze', 'Çözümleme', [
        g('Yapı',
          button('sym', { name: 'Simetri', title: 'Simetri: nokta grubu ve simetrileştirme', run: () => openCard('#sym-card') }),
          button('symel', { name: 'Simetri öğeleri', title: 'Simetri öğeleri: eksenleri, düzlemleri ve merkezi 3B\'de göster', run: () => openCard('#sym-card') }),
          button('shape', { name: 'Halka ve çokyüzlü', title: 'Halkalar, düzlemler ve eşgüdüm çokyüzlüleri', run: () => openCard('#shape-card') }),
          button('steric', { name: 'Sterik', title: 'Sterik çözümleme: gömülü hacim, sterik harita, koni açısı, Sterimol', run: () => openCard('#steric-card') })),
        g('Kimya',
          button('pka', { name: 'pKa ve tautomer', title: 'pKa ve tautomer: iyonlaşabilir merkezler, pH\'a göre yük ve mikro-tür dağılımı, tautomer sıralaması', run: act('pka-card') }),
          button('predict', { name: 'ADMET', title: 'Tahmini zararlılık ve ADMET', run: card('#predict-card', 'Bu yapı için tahmin yok.') }),
          button('safety', { name: 'Güvenlik', title: 'Güvenlik ve mevzuat', run: card('#safety-card', 'Bu yapı için güvenlik kaydı yok.') })),
        g('Spektrum',
          button('spectrum2', { name: 'Ham spektrum', title: 'Ham spektrum ve doğrulama: ölçülen NMR verisini işler, tepe ve integral listesi çıkarır, yapıyla karşılaştırıp puanlar', run: act('nmr-card') }),
          button('mass', { name: 'Kütle', title: 'Kütle spektrumu ve analitik hesaplayıcılar', run: card('#analytics-card', 'Önce bir molekül açın.') })),
        g('Modelleme',
          button('builder', { name: 'Yapı kurucular', title: 'Yapı kurucular: polimer zinciri, dilim (yüzey) ve adsorpsiyon, çözücü kutusu', run: act('builder-card') }),
          button('mirror', { name: 'Ayna görüntüsü', title: 'Molekülün ayna görüntüsünü al', run: act('mirror') }),
          button('coords', { name: 'Koordinatlar', title: 'Kartezyen koordinatlar ve Z-matrisi', run: act('coord-tables') })),
      ]],
      ['compute', 'Hesaplama', [
        g('Yeni hesap',
          ...[['sp', 'Tek nokta', 'Tek nokta enerji'], ['opt', 'İyileştir', 'Geometri iyileştirme'], ['optfreq', 'Frekans', 'İyileştirme ve frekans'], ['td', 'UV-Vis', 'Uyarılmış durumlar (UV-Vis)'], ['nmr', 'NMR', 'NMR perdelemesi ve kimyasal kayma'], ['ts', 'Geçiş durumu', 'Geçiş durumu araması'], ['conformers', 'Konformer', 'Konformer araması']]
            .map(([k, name, title]) => button(`job-${k}`, { name, title, icon: `job_${k}`, run: act(`calc-job:${k}`) }))),
        g('Yerleştirme',
          button('dock', { name: 'Kenetlenme', title: 'Moleküler kenetlenme: ligandı protein cebine yerleştir', run: () => ctx.setView('dock') })),
        g('Sonuçlar',
          button('calcs', { name: 'Tüm hesaplar', title: 'Bütün hesapların listesi', run: act('calc-all') }),
          button('calctable', { name: 'Sonuç tablosu', title: 'İşler arası sonuç tablosu', run: act('calc-table') }),
          button('kinetics', { name: 'Hız ve kinetik', title: 'Kinetik: hız sabiti, tünelleme ve kinetik model', run: act('calc-kinetics') })),
        g('Dosya',
          button('calcimport', { name: 'İçe aktar', title: 'Harici hesap dosyasını içe aktar', run: act('calc-import') }),
          button('convert', { name: 'Dönüştür', title: 'Biçim dönüştürücü', run: act('calc-convert') })),
      ]],
      ['output', 'Veri ve çıktı', [
        g('Tablo',
          button('table', { name: 'Tablo aç', title: 'Toplu molekül analizi: CSV/Excel/SDF içe aktar, özellik hesapla, süz', run: () => ctx.setView('table') }),
          button('totable', { name: 'Tabloya kaydet', title: 'Molekülün hesaplanan değerlerini tabloya kaydet', run: act('info-to-table') })),
        g('Belge',
          button('report', { name: 'Rapor', title: 'Proje raporu ve çalışma notu', run: act('view-report') }),
          button('protocol', { name: 'Protokol', title: 'Laboratuvar protokolleri', run: () => ctx.setView('protocol') })),
        g('Kaydet',
          button('image', { name: 'Görüntü', title: 'Görüntü olarak kaydet', run: act('save-image') }),
          button('movie', { name: 'Video', title: 'Döndürme ya da görünüm turu videosu', run: act('movie') }),
          button('export', { name: 'Dışa aktar', title: 'Dışa aktar (Ctrl+Shift+E)', run: act('export-dialog') })),
        g('Betikler',
          button('script', { name: 'Betik', title: 'Betik konsolu: küçük betiklerle uygulamayı sür, eklentileri çalıştır', run: act('script-console') })),
      ]],
      ['protein', 'Protein', [
        g('Gösterim',
          button('m-cartoon', { name: 'Kurdele', icon: 'residue', title: 'Kurdele gösterimi', run: set({ rep: 'cartoon' }) }),
          button('m-side', { name: 'Yan zincir', icon: 'group', title: 'Kurdele ve yan zincirler', run: set({ rep: 'cartoon-sc' }) }),
          button('m-trace', { name: 'Omurga izi', icon: 'profile', title: 'Omurga izi gösterimi', run: set({ rep: 'trace' }) })),
        g('Renk',
          button('m-ss', { name: 'İkincil yapı', icon: 'color', title: 'İkincil yapıya göre renklendir', run: set({ color: 'ss' }) }),
          button('m-chain', { name: 'Zincir', icon: 'multi', title: 'Zincire göre renklendir', run: set({ color: 'chain' }) }),
          button('m-hydro', { name: 'Hidrofobiklik', icon: 'surface', title: 'Hidrofobikliğe göre renklendir', run: set({ color: 'hydro' }) })),
        g('Göster',
          button('m-lig', { name: 'Ligand', icon: 'ring', title: 'Ligandları göster ya da gizle', tool: true, run: set(() => ({ ligands: !ctx.state().ligands })) }),
          button('m-water', { name: 'Su', icon: 'water', title: 'Su moleküllerini göster ya da gizle', tool: true, run: set(() => ({ showWater: !ctx.state().showWater })) }),
          button('m-pocket', { name: 'Cep', icon: 'steric', title: 'Ligand cebini göster ya da gizle', tool: true, run: set(() => ({ pocket: !ctx.state().pocket })) })),
        g('Protein çözümleme',
          button('m-seq', { name: 'Dizi', icon: 'totable', title: 'Amino asit dizisi', run: analysis('seq') }),
          button('m-ix', { name: 'Etkileşim', icon: 'bond', title: 'Etkileşimler: hidrojen bağları ve tuz köprüleri', run: analysis('ix') }),
          button('m-rama', { name: 'Ramachandran', icon: 'spectrum2', title: 'Ramachandran grafiği', run: analysis('rama') }),
          button('m-find', { name: 'Cep ara', icon: 'zoom', title: 'Bağlanma cebi araması', run: analysis('pocket') })),
      ], 'macro'],
      ['crystal', 'Kristal', [
        g('Kristal',
          button('crystal', { name: 'Birim hücre', title: 'Kristal: birim hücre, ısıl elipsoit, Miller düzlemi, toz deseni', run: () => (doc.querySelector('#crystal-card').hidden ? ctx.toast('Bu araçlar için bir kristal yapı (CIF) açın.', 'error') : openCard('#crystal-card')) }),
          button('x-fill', { name: 'Hücreyi doldur', icon: 'cube', title: 'Simetriyi uygulayıp hücreyi karttaki tekrar sayısıyla doldurur ve yeni sekmede açar', run: crystal('#cr-super') }),
          button('x-poly', { name: 'Çokyüzlü', icon: 'shape', title: 'Eşgüdüm çokyüzlüleri', run: () => openCard('#shape-card') })),
        g('Kristal gösterimi',
          button('x-ell', { name: 'Elipsoit', icon: 'steric', title: 'Isıl elipsoitleri göster ya da gizle', run: crystal('#cr-ell', 'Bu dosyada ısıl titreşim değerleri yok.') }),
          button('x-hkl', { name: 'Miller düzlemi', icon: 'mirror', title: 'Kartta yazan (hkl) indisli örgü düzlemini sahneye ekler', run: crystal('#cr-plane') })),
        g('Kristal çözümleme',
          button('x-xrd', { name: 'Toz deseni', icon: 'spectrum2', title: 'Hesaplanan toz kırınım deseni', run: crystal('#cr-powder') }),
          button('x-hirsh', { name: 'Temas yüzeyi', icon: 'surface', title: 'Hirshfeld yüzeyi: komşu moleküllerle temaslar, parmak izi grafiği, boşluklar', run: crystal('#cr-hirshfeld') }),
          button('x-slab', { name: 'Yüzey dilimi', icon: 'builder', title: 'Dilim (yüzey) ve adsorpsiyon kurucu', run: act('builder-card') })),
      ], 'crystal'],
    ];

    tabbar = h('div', { class: 'rb-tabs', role: 'tablist', 'aria-label': 'Şerit sekmeleri' });
    body = h('div', { class: 'rb-body' });
    for (const [id, name, groups, when] of TABS) {
      tabs[id] = h('button', { type: 'button', role: 'tab', class: `rb-tab${when ? ' rb-ctx' : ''}`, id: `rb-tab-${id}`, 'aria-controls': `rb-${id}`, 'aria-selected': 'false', tabindex: '-1', hidden: !!when, text: name });
      tabs[id].addEventListener('click', () => {
        if (id === tab && strip.classList.contains('rb-peek')) { strip.classList.remove('rb-peek'); return; }
        showTab(id);
      });
      tabs[id].addEventListener('dblclick', () => minimize(!strip.classList.contains('rb-min')));
      panels[id] = h('div', { class: 'rb-panel', role: 'tabpanel', id: `rb-${id}`, 'data-rb': id, 'aria-labelledby': `rb-tab-${id}`, hidden: true }, ...groups);
      tabbar.append(tabs[id]);
      body.append(panels[id]);
    }
    tabbar.addEventListener('keydown', (e) => {
      const list = Object.keys(tabs).filter((k) => !tabs[k].hidden);
      const i = list.indexOf(tab);
      const to = { ArrowRight: list[(i + 1) % list.length], ArrowLeft: list[(i - 1 + list.length) % list.length], Home: list[0], End: list[list.length - 1] }[e.key];
      if (!to || !e.target.closest('[role="tab"]')) return;
      e.preventDefault();
      showTab(to, { focus: true });
    });
    const more = h('div', { class: 'ts-group ts-more', hidden: true }, h('div', { class: 'ts-row' }, button('more', { title: 'Sığmayan araçlar', menu: true, run: () => openPop('more') })));
    const min = h('button', { type: 'button', class: 'rb-ico', id: 'rb-min', html: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 14.500 6-6 6 6"/></svg>', onclick: () => minimize(!strip.classList.contains('rb-min')) });
    const tail = h('div', { class: 'rb-tail' });
    const find = doc.getElementById('open-palette'); // komut arama kutusu sekme satırının sağında
    if (find) tail.append(find);
    tail.append(min);
    strip.append(h('div', { class: 'rb-head' }, qat, tabbar, tail), body);
    panels.home.append(more);
    if (root.ResizeObserver) new root.ResizeObserver(fold).observe(strip);
    showTab('home', { peek: false });
    minimize(!!prefs().min);
  }

  /* Dar pencerede sağdan başlayarak önce düğme adları kalkar (yalnız simge), yetmezse düğmeler "»" menüsüne geçer */
  let folded = [];
  let foldW = -1;
  function fold() {
    const W = strip.clientWidth;
    if (!W || W === foldW) return;
    foldW = W;
    closePop();
    const panel = panels[tab];
    const more = btns.more.closest('.ts-group');
    const groups = [...panel.querySelectorAll('.ts-group:not(.ts-more)')];
    const all = groups.flatMap((g) => [...g.querySelectorAll('.ts-btn')]);
    for (const b of all) b.hidden = false;
    for (const g of groups) { g.hidden = false; g.classList.remove('sm'); }
    more.hidden = true;
    folded = [];
    if (!panel.clientWidth) return; // küçültülmüş şerit
    const over = () => panel.scrollWidth > panel.clientWidth + 1;
    for (let i = groups.length - 1; i >= 0 && over(); i--) groups[i].classList.add('sm');
    if (!over()) return;
    more.hidden = false;
    for (let i = all.length - 1; i > 0 && over(); i--) {
      all[i].hidden = true;
      folded.unshift(all[i]);
      const own = all[i].closest('.ts-group');
      if (own.querySelectorAll('.ts-btn:not([hidden])').length === 0) own.hidden = true;
    }
  }

  /* ---------- araçlar ---------- */
  const usable = () => {
    if (current && current.info && current.info.isMacro) { ctx.toast(T('Kurucu araçları küçük moleküllerde çalışır; önce bir molekül açın ya da Yeni molekül deyin.'), 'error'); return false; }
    return true;
  };
  function useTool(name, o) {
    closePop();
    if (name === 'box') {
      if (ctx.view() !== '3d' && ctx.view() !== 'split') ctx.setView('3d');
      const card = doc.getElementById('build-card');
      if (BU().boxSelect() && card && !card.open) openCard('#build-card');
      return;
    }
    if (ctx.view() !== '3d' && ctx.view() !== 'split' && name !== 'select') ctx.setView('3d');
    if (name !== 'select' && !current) { BU().startWith(o || {}); }
    if (!BU().setTool(BU().tool === name && !o ? 'select' : name, o)) return;
    if (name !== 'fragment') fragKind = null;
    sync();
  }
  /** Araçtan çıkar; dikdörtgen seçimde seçilen atomlar kalır. */
  const leave = () => (BU().boxing ? BU().boxSelect(false) : useTool('select'));
  /** Seçime bağlı olmayan düzenleme (H tamamla, temizle): düzenleme kipi açık değilse de çalışır. */
  function edit(fn) {
    if (!current) { ctx.toast(T('Önce bir molekül açın.'), 'error'); return; }
    if (usable()) fn();
  }
  function startNew() {
    closePop();
    if (ctx.view() !== '3d' && ctx.view() !== 'split') ctx.setView('3d');
    const t = BU().tool;
    const opt = t === 'fragment' && fragKind ? { frag: pickedFrag[fragKind] } : { el: BU().element === 'H' ? 'C' : BU().element };
    if (ctx.fresh) ctx.fresh(() => BU().startWith(opt)); else BU().startWith(opt); // yeni molekül yeni sekmede
    ctx.toast(T('Yeni molekül hazır. Halka, grup ya da element seçip bir hidrojene tıklayarak büyütün.'), 'info');
  }
  function openCard(sel) {
    ctx.showPanel();
    const c = doc.querySelector(sel);
    if (!c) return;
    c.open = true;
    c.scrollIntoView({ block: 'start', behavior: 'smooth' });
    c.classList.add('flash');
    setTimeout(() => c.classList.remove('flash'), 1200);
  }

  /* ---------- açılır seçiciler ---------- */
  function closePop() {
    if (!pop || pop.hidden) return;
    pop.hidden = true;
    if (popFor) popFor.setAttribute('aria-expanded', 'false');
    popFor = null;
  }
  function openPop(kind) {
    const b = btns[kind];
    if (popFor === b) { closePop(); return; }
    closePop();
    if (kind !== 'more') reveal(b);
    if ((kind === 'element' || GROUPS[kind]) && !usable()) return;
    pop.textContent = '';
    pop.className = `ts-pop ts-pop-${kind}`;
    if (kind === 'element') fillElements();
    else if (kind === 'measure') fillMeasure();
    else if (kind === 'more') fillMore();
    else if (GROUPS[kind]) fillFrags(kind);
    else ctx.menu(kind, pop, { h, close: closePop, item });
    pop.hidden = false;
    popFor = b;
    b.setAttribute('aria-expanded', 'true');
    place();
    const first = pop.querySelector('[aria-pressed="true"], [aria-checked="true"], button');
    if (first) first.focus({ preventScroll: true });
  }
  /** Açık seçiciyi düğmesinin altına yerleştirir (düğme "»" içindeyse onun altına). */
  function place() {
    const r = (popFor.hidden || popFor.closest('.ts-group').hidden ? btns.more : popFor).getBoundingClientRect();
    pop.style.top = `${Math.round(r.bottom + 6)}px`;
    pop.style.left = `${Math.round(Math.max(8, Math.min(r.left, root.innerWidth - pop.offsetWidth - 8)))}px`;
  }
  /** Menü satırı. checked verilirse seçim işareti gösterir. */
  function item(label, run, o = {}) {
    return h('button', { type: 'button', class: `ts-item${o.muted ? ' muted' : ''}${o.checked != null ? ' ts-check' : ''}`, role: o.checked != null ? (o.radio ? 'radio' : 'checkbox') : null, 'aria-checked': o.checked != null ? String(!!o.checked) : null, disabled: !!o.disabled, title: o.title, ...(o.attrs || {}), onclick: (e) => { if (!o.keep) closePop(); run(e); } },
      h('span', { text: label }), o.key ? h('kbd', { 'data-noi18n': true, text: o.key }) : null);
  }
  function fillMore() {
    pop.setAttribute('aria-label', T('Sığmayan araçlar'));
    for (const b of folded) {
      const it = h('button', { type: 'button', class: 'ts-item ts-more-item', disabled: b.disabled, 'aria-pressed': b.getAttribute('aria-pressed'), onclick: () => { closePop(); b.click(); } });
      const ic2 = b.querySelector('.ts-ic > svg');
      it.innerHTML = ic2 ? ic2.outerHTML : `<span class="ts-glyph" data-noi18n>${b.querySelector('.ts-glyph').textContent}</span>`;
      it.append(h('span', { text: b.title.split(/: | \(/)[0] }));
      pop.append(it);
    }
  }
  function fillElements() {
    const names = (M3D.CHEM && M3D.CHEM.ELEMENT_NAMES) || {};
    pop.setAttribute('aria-label', T('Element seç'));
    const blocks = (i, col) => (col < 2 ? 's' : col >= 12 ? 'p' : 'd');
    const grid = h('div', { class: 'ts-pt', 'data-noi18n': true });
    BU().PT.forEach((e, i) => {
      if (!e) { grid.append(h('span')); return; }
      grid.append(h('button', { type: 'button', 'data-el': e, 'data-block': blocks(i, i % 18), title: T(names[e] || e), 'aria-pressed': String(BU().tool === 'element' && BU().element === e), text: e, onclick: () => useTool('element', { el: e }) }));
    });
    pop.append(h('p', { class: 'ts-pop-h', text: 'Element seçin, sonra değiştirmek istediğiniz atoma tıklayın' }), grid);
  }
  function fillFrags(kind) {
    pop.setAttribute('aria-label', T(TITLES[kind]));
    const all = BU().fragments();
    pop.append(h('p', { class: 'ts-pop-h', text: 'Parçayı seçin, sonra bağlanacağı hidrojene tıklayın' }));
    const box = h('div', { class: 'ts-frags' });
    for (const id of GROUPS[kind]) {
      const g = all.find((x) => x.id === id);
      if (!g || !g.items.length) continue;
      if (GROUPS[kind].length > 1) box.append(h('h4', { 'data-noi18n': true, text: BU().fragName(g) }));
      const grid = h('div', { class: 'ts-frag-grid' });
      for (const f of g.items) {
        const b = h('button', { type: 'button', class: 'ts-frag', 'data-frag': f.id, 'data-noi18n': true, title: BU().fragName(f), 'aria-pressed': String(BU().tool === 'fragment' && pickedFrag[kind] === f.id), onclick: () => { pickedFrag[kind] = f.id; fragKind = kind; useTool('fragment', { frag: f.id }); } });
        b.innerHTML = sketch(f);
        b.append(h('span', { text: BU().fragName(f) }));
        grid.append(b);
      }
      box.append(grid);
    }
    pop.append(box);
  }
  function fillMeasure() {
    pop.setAttribute('aria-label', T('Ölçüm türü'));
    for (const [k, t] of [['distance', 'Mesafe (iki atom)'], ['angle', 'Açı (üç atom)'], ['dihedral', 'Dihedral (dört atom)']]) {
      pop.append(h('button', { type: 'button', class: 'ts-item', text: t, onclick: () => { closePop(); if (BU().tool !== 'select') useTool('select'); ctx.measure(k); } }));
    }
    pop.append(h('button', { type: 'button', class: 'ts-item muted', text: 'Ölçümleri temizle', onclick: () => { closePop(); ctx.measure(null); } }));
  }

  /* ---------- bağ / açı / dihedral kutusu ---------- */
  const IC = {
    bond: { title: 'Bağ', unit: 'Å', min: 0.6, max: 4, step: 0.01, d: 3 },
    angle: { title: 'Açı', unit: '°', min: 1, max: 179, step: 0.5, d: 1 },
    dihedral: { title: 'Dihedral', unit: '°', min: -180, max: 180, step: 1, d: 1 },
  };
  let icKey = '';
  let icStart = 0;
  let icRaf = 0;
  function syncIc() {
    const g = BU().geometry();
    if (!g) { ic.hidden = true; icKey = ''; return; }
    const c = IC[g.kind];
    const key = `${g.kind}:${g.names.join('-')}`;
    if (key !== icKey) {
      icKey = key;
      icStart = g.value;
      const range = h('input', { type: 'range', id: 'ic-range', min: c.min, max: c.max, step: c.step, 'aria-label': `${T(c.title)} (${c.unit})` });
      const num = h('input', { type: 'number', id: 'ic-num', min: c.min, max: c.max, step: c.step, 'aria-label': `${T(c.title)} (${c.unit})` });
      const set = (v, keep) => BU().setGeometry(Math.max(c.min, Math.min(c.max, v)), keep);
      range.addEventListener('input', () => {
        num.value = Number(range.value).toFixed(c.d);
        if (icRaf) return;
        icRaf = root.requestAnimationFrame(() => { icRaf = 0; if (range.isConnected) set(Number(range.value), false); });
      });
      range.addEventListener('change', () => { if (icRaf) { root.cancelAnimationFrame(icRaf); icRaf = 0; } set(Number(range.value), true); });
      num.addEventListener('change', () => { const v = Number(num.value); if (Number.isFinite(v)) set(v, true); });
      ic.textContent = '';
      ic.append(
        h('div', { class: 'ic-head' }, h('b', { text: c.title }), h('span', { class: 'mono', 'data-noi18n': true, text: g.names.join(' – ') }),
          h('button', { type: 'button', class: 'icon-btn small', title: 'Kapat', 'aria-label': 'Kapat', text: '✕', onclick: () => useTool('select') })));
      if (g.kind === 'bond') {
        ic.append(h('div', { class: 'seg ic-orders', role: 'group', 'aria-label': 'Bağ derecesi' }, ...[[0, 'Yok'], [1, 'Tek'], [2, 'İkili'], [3, 'Üçlü'], [4, 'Aromatik']].map(([o, t]) => h('button', { type: 'button', 'data-o': String(o), text: t, onclick: () => BU().bondOrder(o) }))));
      }
      ic.append(h('div', { class: 'ic-row' }, range, num, h('span', { class: 'muted', 'data-noi18n': true, text: c.unit })),
        h('div', { class: 'ic-foot' }, h('span', { class: 'muted', id: 'ic-was' }), h('button', { type: 'button', class: 'btn ghost small', text: 'İlk değer', onclick: () => set(icStart, true) }), h('button', { type: 'button', class: 'btn primary small', text: 'Tamam', onclick: () => useTool('select') })));
      ic.querySelector('#ic-was').textContent = `${T('İlk değer')}: ${nf(icStart, c.d)} ${c.unit}`;
      ic.hidden = false;
    }
    ic.querySelector('#ic-range').value = String(g.value);
    const num = ic.querySelector('#ic-num');
    if (doc.activeElement !== num) num.value = g.value.toFixed(c.d);
    for (const b of ic.querySelectorAll('[data-o]')) b.setAttribute('aria-pressed', String(Number(b.dataset.o) === g.order));
  }

  /* ---------- durum çubuğu ---------- */
  const SPIN = ['', 'singlet', 'dublet', 'triplet'];
  function elementOf(e) { const s = String(e || '').replace(/[^A-Za-z]/g, ''); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); }
  function renderBar() {
    const left = bar.querySelector('.sb-info');
    left.textContent = '';
    const item = (t, cls = '', o = {}) => left.append(h('span', { class: `sb-item ${cls}`, 'data-noi18n': true, ...o, text: o.html ? null : t }));
    if (!current) { item(T('Molekül yok'), 'muted'); } else {
      const { info } = current;
      const atoms = ctx.atoms();
      item(ctx.title(), 'sb-name');
      if (info.isMacro) {
        item(`${atoms.length.toLocaleString(en() ? 'en-US' : 'tr-TR')} ${T('atom')}`);
        if (info.residueCount) item(`${info.residueCount} ${T('kalıntı')}`);
        if (info.chains) item(`${info.chains.length} ${T('zincir')}`);
      } else {
        const Z = (M3D.CalcData && M3D.CalcData.Z) || {};
        const q = ctx.charge();
        const ne = atoms.reduce((s, a) => s + (Z[elementOf(a.elem)] || 0), 0) - q;
        item(`${atoms.length} ${T('atom')}`);
        if (ne > 0) item(`${ne} ${T('elektron')}`);
        item(`${q === 0 ? T('nötr') : `${T('yük')} ${q > 0 ? '+' : '−'}${Math.abs(q)}`}, ${T(SPIN[ne % 2 === 0 ? 1 : 2])}`);
        const s = BU() && BU().symmetry();
        if (s) item('', '', { html: `${T('nokta grubu')} ${s.html}`, title: T('Simetri: nokta grubu') });
      }
    }
    const n = jobs.running + jobs.queued;
    const j = bar.querySelector('#sb-jobs');
    j.hidden = !n;
    if (n) j.querySelector('span').textContent = jobs.running ? `${jobs.running} hesap sürüyor${jobs.queued ? `, ${jobs.queued} sırada` : ''}` : `${jobs.queued} hesap sırada`;
  }

  /* ---------- bağlam sekmeleri ve durum çubuğu anahtarları ---------- */
  /** Protein ve Kristal sekmeleri yalnız böyle bir yapı açıkken görünür. */
  function syncTabs() {
    const cr = doc.querySelector('#crystal-card');
    const show = { protein: !!(current && current.info && current.info.isMacro), crystal: !!(current && cr && !cr.hidden) };
    for (const [k, on] of Object.entries(show)) {
      tabs[k].hidden = !on;
      if (!on && tab === k) showTab('home', { peek: false });
    }
  }
  // Durum çubuğunun sağındaki hızlı gösterim anahtarları
  const TOGGLES = [
    ['h', 'H', 'Hidrojenleri göster ya da gizle', (s) => s.showH, (s) => ({ showH: !s.showH })],
    ['lab', 'Etiket', 'Atom etiketlerini göster ya da gizle', (s) => s.labels && s.labels !== 'none', (s) => ({ labels: s.labels && s.labels !== 'none' ? 'none' : 'number' })],
    ['surf', 'Yüzey', 'Moleküler yüzeyi göster ya da gizle', (s) => s.surface && s.surface !== 'none', (s) => ({ surface: s.surface && s.surface !== 'none' ? 'none' : 'VDW' })],
    ['axes', 'Eksen', 'Koordinat eksenlerini göster ya da gizle', (s) => s.axes, (s) => ({ axes: !s.axes })],
    ['fog', 'Derinlik', 'Derinlik sisini aç ya da kapat', (s) => s.fog > 0, (s) => ({ fog: s.fog > 0 ? 0 : 60 })],
    ['ortho', 'Ortografik', 'Ortografik izdüşüme geç ya da perspektife dön', (s) => s.ortho, (s) => ({ ortho: !s.ortho })],
  ];
  function buildToggles() {
    return h('div', { class: 'sb-toggles', role: 'group', 'aria-label': 'Hızlı gösterim' },
      ...TOGGLES.map(([k, name, title, , next]) => h('button', { type: 'button', class: 'sb-tg', id: `sb-${k}`, title, 'aria-pressed': 'false', text: name, onclick: () => { if (!['3d', 'split'].includes(ctx.view())) ctx.setView('3d'); ctx.update(next(ctx.state())); } })));
  }
  function syncToggles(st) {
    for (const [k, , , on] of TOGGLES) { const b = bar.querySelector(`#sb-${k}`); if (b) { b.setAttribute('aria-pressed', String(!!on(st))); b.disabled = !current || (k === 'h' && !!current.info && !current.info.hasH); } }
  }

  /* ---------- eşitleme ---------- */
  function hintText() {
    const t = BU().tool;
    if (BU().boxing) return T('Sürükleyerek seçin · Shift ekler, Ctrl çıkarır · sağ tuş döndürür');
    if (t === 'element') return `${T('Element')}: ${BU().element} · ${T('değiştirilecek atoma tıklayın')}`;
    if (t === 'fragment') { const f = BU().fragment(pickedFrag[fragKind || 'group']); return `${f ? BU().fragName(f) : T('Parça')} · ${T('bağlanacağı hidrojene tıklayın')}`; }
    if (t === 'delete') return T('Silinecek atoma tıklayın');
    const n = BU()._sel().length;
    if (t === 'bond') return `${T('Bağın iki atomuna tıklayın')} (${n}/2)`;
    if (t === 'angle') return `${T('Açının üç atomuna sırayla tıklayın')} (${n}/3)`;
    if (t === 'dihedral') return `${T('Dihedralin dört atomuna sırayla tıklayın')} (${n}/4)`;
    return '';
  }
  function sync() {
    if (!strip) return;
    const t = BU().tool;
    const on = { select: t === 'select' && !BU().boxing, box: BU().boxing, element: t === 'element', bond: t === 'bond', angle: t === 'angle', dihedral: t === 'dihedral', delete: t === 'delete' };
    for (const k of ['ring', 'group', 'residue']) on[k] = t === 'fragment' && fragKind === k;
    for (const [k, v] of Object.entries(on)) if (btns[k]) btns[k].setAttribute('aria-pressed', String(!!v));
    btns.element.querySelector('.ts-glyph').textContent = BU().element;
    const hist = BU().history();
    btns.undo.disabled = !hist.undo;
    btns.redo.disabled = !hist.redo;
    if (ctx.spinning) btns.spin.setAttribute('aria-pressed', String(!!ctx.spinning()));
    for (const k of Object.keys(PANES)) btns[`p-${k}`].setAttribute('aria-pressed', String(PANES[k].get()));
    const st = ctx.state ? ctx.state() : {};
    for (const [k, key] of [['m-lig', 'ligands'], ['m-water', 'showWater'], ['m-pocket', 'pocket']]) btns[k].setAttribute('aria-pressed', String(!!st[key]));
    syncTabs();
    syncToggles(st);
    const text = hintText();
    hint.hidden = !text;
    hint.querySelector('span').textContent = text;
    syncIc();
    renderBar();
  }

  /**
   * o: { run(eylem), toast, view(), setView(v), atoms(), title(), charge(), measure(kind|null), showPanel() }
   */
  function init(o) {
    ctx = o;
    strip = doc.getElementById('toolstrip');
    bar = doc.getElementById('statusbar');
    if (!strip || !bar || !BU()) { strip = null; return; }
    pop = h('div', { class: 'ts-pop', role: 'dialog', hidden: true });
    doc.body.append(pop);
    const stage = doc.getElementById('stage');
    ic = h('div', { class: 'ic-pop', id: 'ic-pop', role: 'dialog', 'aria-label': 'Geometriyi değiştir', hidden: true });
    hint = h('div', { class: 'tool-hint', id: 'tool-hint', role: 'status', hidden: true }, h('span', { 'data-noi18n': true }), h('kbd', { text: 'Esc' }), h('button', { type: 'button', class: 'link-btn', text: 'Bırak', onclick: leave }));
    stage.append(ic, hint);
    build();
    bar.append(h('div', { class: 'sb-info' }), h('span', { class: 'sb-space' }),
      h('button', { type: 'button', class: 'sb-jobs', id: 'sb-jobs', title: 'Hesap penceresini aç', hidden: true, onclick: () => ctx.run('view-calc') }, h('i', { class: 'sb-spin', 'aria-hidden': 'true' }), h('span')), buildToggles());
    BU().onChange(sync);
    doc.addEventListener('pointerdown', (e) => {
      if (pop.hidden || pop.contains(e.target) || (popFor && popFor.contains(e.target))) return;
      closePop();
    }, true);
    // Küçültülmüş şerit: geçici açılan gruplar dışarı tıklanınca kapanır
    doc.addEventListener('pointerdown', (e) => {
      if (strip.classList.contains('rb-peek') && !strip.contains(e.target) && !pop.contains(e.target)) strip.classList.remove('rb-peek');
    }, true);
    doc.addEventListener('keydown', (e) => {
      if (e.key === 'F1' && (e.ctrlKey || e.metaKey) && !doc.querySelector('dialog[open]')) { e.preventDefault(); minimize(!strip.classList.contains('rb-min')); return; }
      if (e.key !== 'Escape' || doc.querySelector('dialog[open]')) return;
      if (!pop.hidden) { const b = popFor; closePop(); if (b) b.focus(); } else if (BU().boxing || BU().tool !== 'select') leave();
    });
    root.addEventListener('resize', closePop);
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(() => { foldW = -1; fold(); });
    if (root.MutationObserver) {
      const watch = new root.MutationObserver(() => sync());
      const cr = doc.querySelector('#crystal-card');
      if (cr) watch.observe(cr, { attributes: true, attributeFilter: ['hidden'] });
      watch.observe(doc.body, { attributes: true, attributeFilter: ['class'] });
    }
    sync();
  }

  M3D.Workbench = {
    init,
    update(cur) { current = cur || null; if (strip) sync(); },
    jobs(j) { jobs = { running: j.running || 0, queued: j.queued || 0 }; if (strip) renderBar(); },
    /** Menüden gelen araç eylemleri: tool:bond, pick:ring, edit:clean … */
    action(a) {
      if (!strip) return false;
      const [k, v] = String(a).split(':');
      if (k === 'tool') useTool(v);
      else if (k === 'pick') openPop(v);
      else if (k === 'edit') {
        if (v === 'new') startNew();
        else if (v === 'addh') edit(() => BU().hydrogens(true));
        else if (v === 'remh') edit(() => BU().hydrogens(false));
        else if (v === 'clean') edit(() => BU().clean());
        else if (v === 'sym') openCard('#sym-card');
        else if (v === 'card') openCard('#build-card');
        else return false;
      } else if (k === 'card') openCard(`#${v}`);
      else return false;
      return true;
    },
    sync() { if (strip) sync(); },
    /** Şerit sekmesi: 'home' | 'view' | 'analyze' | 'compute' | 'output' | 'protein' | 'crystal' */
    tab(id) { if (strip && id) showTab(id); return tab; },
    _sketch: sketch,
  };
})(typeof window !== 'undefined' ? window : globalThis);
