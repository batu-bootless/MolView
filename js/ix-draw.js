/*
 * Etkileşim diyagramının SVG üreticisi (DOM yok; ekran, dosyaya kayıt ve testler aynı kodu kullanır).
 *   svg(scene, view, opts)  → SVG metni
 *   symbol(type, colour)    → simgenin SVG parçası (merkez 0,0; yarıçap 10)
 *   legendRows(scene)       → açıklama kutusunun satırları
 * scene: { ligand, P, place: IxLayout.place çıktısı, halo: [yarıçap], pocket: [{pts, closed}], contacts, water: Set }
 * Uzunluk birimi bağ boyudur; view = { x, y, k }: ekran noktası = (x + birim·k).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const need = (key, file) => M3D[key] || (typeof require === 'function' ? require(file) : null);
  const LY = () => need('IxLayout', './ix-layout.js');

  /* ---------- Türler: ad, varsayılan renk, simge biçimi ---------- */
  const STYLE = {
    clash: { name: 'Çakışma', color: '#ff1808', shape: 'burst' },
    hbond: { name: 'Hidrojen bağı', color: '#22b573', shape: 'circle', text: 'H' },
    halogen: { name: 'Halojen bağı', color: '#2f7fc1', shape: 'circle', text: 'X' },
    ionic: { name: 'İyonik etkileşim', color: '#d1202f', shape: 'bolt' },
    metal: { name: 'Metal bağı', color: '#8a5a14', shape: 'diamond', text: 'M' },
    carbonyl: { name: 'Karbonil etkileşimi', color: '#b4541a', shape: 'circle', text: 'O' },
    cationPi: { name: 'Katyon–π etkileşimi', color: '#0f7a2c', shape: 'hex', text: '+' },
    carbonPi: { name: 'Karbon–π etkileşimi', color: '#5a5f68', shape: 'hex', text: 'C' },
    donorPi: { name: 'Donör–π etkileşimi', color: '#3b2fc4', shape: 'hex', text: 'D' },
    halogenPi: { name: 'Halojen–π etkileşimi', color: '#1787a8', shape: 'hex', text: 'X' },
    sulfurPi: { name: 'Kükürt–π etkileşimi', color: '#a37c00', shape: 'hex', text: 'S' },
    piPi: { name: 'π–π etkileşimi', color: '#2f8f1f', shape: 'hex', text: 'π' },
    amidePi: { name: 'Amit–π etkileşimi', color: '#7d1420', shape: 'hex', text: 'Nπ' },
    amideAmide: { name: 'Amit–amit etkileşimi', color: '#14127a', shape: 'circle', text: 'N' },
    hydrophobic: { name: 'Hidrofobik temas', color: '#6f8f2a', shape: 'circle', text: '~' },
    aromatic: { name: 'Aromatik temas', color: '#9a4fb3', shape: 'circle', text: 'A' },
    polar: { name: 'Polar temas', color: '#c76a9a', shape: 'circle', text: 'P' },
  };
  /** Tür dışındaki katmanlar */
  const LAYER = {
    pocket: { name: 'Cep', color: '#1c1f24' },
    halo: { name: 'Çözücü erişimi', color: '#4fa3ff' },
    groups: { name: 'Etkileşen gruplar', color: '#23272e' },
    bb: { name: 'Omurga etkileşimleri', color: '#29a3dc' },
    sc: { name: 'Yan zincir etkileşimleri', color: '#2db556' },
    other: { name: 'Öbür çizgiler', color: '#23272e' },
  };
  const SELECT = '#f08a24';
  const ATOM = { C: '#000000', N: '#1a1ad6', O: '#e8141c', F: '#2fc4b0', Cl: '#22c322', Br: '#a03a1c', I: '#7b2c9e', S: '#b59400', P: '#ff8c1a', B: '#c26b6b', Se: '#b87400', Si: '#8a7350', H: '#555555' };
  const FONT = "'IBM Plex Sans', 'Segoe UI', Arial, sans-serif";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n2 = (v) => (Math.round(v * 100) / 100).toString();
  const atomColor = (el) => ATOM[el] || '#6b4e1f';

  /** Renk: '#rrggbb' ya da '#rrggbbaa' → [renk, saydamlık] */
  function paint(c) { const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(String(c || '')); return m ? [`#${m[1]}`, m[2] ? parseInt(m[2], 16) / 255 : 1] : ['#000000', 1]; }
  const stroke = (c) => { const [h, a] = paint(c); return `stroke="${h}"${a < 1 ? ` stroke-opacity="${n2(a)}"` : ''}`; };
  const fill = (c) => { const [h, a] = paint(c); return `fill="${h}"${a < 1 ? ` fill-opacity="${n2(a)}"` : ''}`; };

  const HEX = [0, 60, 120, 180, 240, 300].map((d) => `${n2(10.6 * Math.cos((d * Math.PI) / 180))},${n2(10.6 * Math.sin((d * Math.PI) / 180))}`).join(' ');
  const BURST = (() => { const out = []; const R = [11, 8.2, 10.4, 8.6, 11.2, 8, 10.6, 8.4]; for (let k = 0; k < 16; k++) { const t = (k * Math.PI) / 8 - 0.3; const r = k % 2 ? 4 : R[k / 2]; out.push(`${n2(r * Math.cos(t))},${n2(r * Math.sin(t))}`); } return out.join(' '); })();

  function symbol(type, color) {
    const s = STYLE[type] || { shape: 'circle', text: '?', color: '#444444' };
    const c = color || s.color;
    const label = (size, y) => `<text x="0" y="${y}" font-size="${size}" text-anchor="middle" ${fill(c)}>${esc(s.text)}</text>`;
    const size = s.text && s.text.length > 1 ? 9.4 : s.text === '+' || s.text === '~' ? 14 : 12;
    const line = `fill="#ffffff" ${stroke(c)} stroke-width="1.5"`;
    if (s.shape === 'burst') return `<polygon points="${BURST}" ${fill(c)}/>`;
    if (s.shape === 'bolt') return `<circle r="8.6" ${line}/><path d="M1.6 -6L-3.6 0.9H-0.5L-1.6 6L3.6 -0.9H0.5Z" ${fill(c)}/>`;
    if (s.shape === 'diamond') return `<path d="M0 -11L11 0L0 11L-11 0Z" ${line} stroke-linejoin="round"/>${label(9.6, 3.5)}`;
    if (s.shape === 'hex') return `<polygon points="${HEX}" ${line} stroke-linejoin="round"/>${label(size, size === 14 ? 4.8 : size < 10 ? 3.3 : 4.3)}`;
    return `<circle r="9.8" ${line}/>${label(size, size === 14 ? 4.8 : 4.3)}`;
  }

  const DEFAULTS = {
    hidden: new Set(), colors: {}, selected: { atoms: new Set(), groups: new Set() }, hoverGroup: null, legend: null, showLegend: true,
    background: true, noClash: false, noLines: false, font: 1, pivot: -1, tips: null,
  };
  const colorOf = (opts, key) => opts.colors?.[key] || STYLE[key]?.color || LAYER[key]?.color || '#000000';

  /** Açıklama satırları: çizimde bulunan katman ve türler, sabit sırayla */
  function legendRows(scene, order) {
    const has = new Set(scene.contacts.map((c) => c.type));
    const parts = new Set(scene.contacts.flatMap((c) => (c.part ? [c.part] : [])));
    const rows = [];
    if (scene.pocket.length) rows.push('pocket');
    if (scene.halo.some((h) => h > 0)) rows.push('halo');
    if (scene.place.labels.length || scene.groupCount) rows.push('groups');
    for (const t of order || Object.keys(STYLE)) if (has.has(t)) rows.push(t);
    if (parts.has('bb')) rows.push('bb');
    if (parts.has('sc')) rows.push('sc');
    return rows;
  }
  const rowName = (k, tr = (s) => s) => tr((STYLE[k] || LAYER[k]).name);

  const LEG = { row: 23, padX: 12, padY: 9, icon: 58, char: 6.5, font: 12 };
  function legendSize(rows, tr) {
    const w = Math.max(0, ...rows.map((k) => rowName(k, tr).length)) * LEG.char + LEG.icon + 2 * LEG.padX;
    return { w: Math.round(w), h: rows.length * LEG.row + 2 * LEG.padY };
  }
  function legendIcon(k, opts) {
    const c = colorOf(opts, k);
    const dash = (col) => `<path d="M-25 0H25" ${stroke(col)} stroke-width="1.6" stroke-dasharray="4 3" fill="none"/>`;
    if (k === 'pocket') return `<path d="M-20 -5C-12 -9 -9 4 0 4S13 5 20 2" ${stroke(c)} stroke-width="1.6" fill="none"/>`;
    if (k === 'halo') return `<circle r="10" fill="url(#ixh)"/>`;
    if (k === 'groups') return `<rect x="-22" y="-8.5" width="44" height="17" rx="4.5" fill="#ffffff" ${stroke(c)} stroke-width="1.2"/><text x="0" y="4" font-size="11" text-anchor="middle" fill="#23272e">RES 1</text>`;
    if (k === 'bb' || k === 'sc') return dash(c);
    const dot = /Pi$|^amideAmide$/.test(k) ? `<circle cx="-24" cy="0" r="2.6" ${fill(c)}/>` : '';
    return `${dash('#23272e')}${dot}<g transform="scale(0.84)">${symbol(k, c)}</g>`;
  }
  function legendSvg(scene, opts, pos, tr) {
    const rows = scene.rows;
    if (!rows.length) return '';
    const S = legendSize(rows, tr);
    let s = `<g data-legend="1" transform="translate(${n2(pos.x)} ${n2(pos.y)})${pos.s && pos.s !== 1 ? ` scale(${n2(pos.s)})` : ''}"><rect data-legend-box="1" width="${S.w}" height="${S.h}" rx="8" fill="#ffffff" stroke="#23272e" stroke-width="1.2"/>`;
    rows.forEach((k, i) => {
      const off = opts.hidden.has(k) || (k === 'clash' && opts.noClash);
      const y = LEG.padY + i * LEG.row + LEG.row / 2;
      s += `<g data-row="${k}"${off ? ' opacity="0.32"' : ''}>${opts.tips ? `<title>${esc(tr(off ? 'Göster (çift tık: renk)' : 'Gizle (çift tık: renk)'))}</title>` : ''}<rect x="4" y="${n2(y - LEG.row / 2)}" width="${S.w - 8}" height="${LEG.row}" rx="4" fill="#ffffff" fill-opacity="0"/>`
        + `<g transform="translate(${LEG.padX + 24} ${n2(y)})">${legendIcon(k, opts)}</g><text x="${LEG.padX + LEG.icon}" y="${n2(y + 4)}" font-size="${LEG.font}" fill="#23272e">${esc(rowName(k, tr))}</text></g>`;
    });
    return `${s}</g>`;
  }

  /* ---------- Ligand ---------- */
  function ligandSvg(scene, view, opts) {
    const L = scene.ligand;
    const { P, named } = scene;
    const k = view.k;
    const X = (p) => [view.x + p[0] * k, view.y + p[1] * k];
    const inRing = (i, j) => { let best = null; for (const r of L.rings) if (r.includes(i) && r.includes(j) && (!best || r.length < best.length)) best = r; return best; };
    const w = Math.max(1, Math.min(3.4, k * 0.05));
    let bonds = '';
    let atoms = '';
    const seg = (a, b, ca, cb) => {
      if (ca === cb) return `<path d="M${n2(a[0])} ${n2(a[1])}L${n2(b[0])} ${n2(b[1])}" stroke="${ca}"/>`;
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      return `<path d="M${n2(a[0])} ${n2(a[1])}L${n2(m[0])} ${n2(m[1])}" stroke="${ca}"/><path d="M${n2(m[0])} ${n2(m[1])}L${n2(b[0])} ${n2(b[1])}" stroke="${cb}"/>`;
    };
    for (const b of L.bonds) {
      let p = X(P[b.a]);
      let q = X(P[b.b]);
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < 1e-6) continue;
      const u = [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
      const cut = (i) => (named.has(i) ? Math.min(d * 0.35, k * 0.25) : 0);
      p = [p[0] + u[0] * cut(b.a), p[1] + u[1] * cut(b.a)];
      q = [q[0] - u[0] * cut(b.b), q[1] - u[1] * cut(b.b)];
      const ca = atomColor(L.elems[b.a]);
      const cb = atomColor(L.elems[b.b]);
      const metal = b.metal ? ' stroke-dasharray="3 3"' : '';
      const o = [-u[1] * k * 0.13, u[0] * k * 0.13];
      let s = '';
      const ring = b.o === 2 || b.o === 1.5 ? inRing(b.a, b.b) : null;
      if ((b.o === 2 || b.o === 1.5) && ring) {
        const c = ring.reduce((t, i) => [t[0] + P[i][0] / ring.length, t[1] + P[i][1] / ring.length], [0, 0]);
        const cc = X(c);
        const side = (cc[0] - p[0]) * o[0] + (cc[1] - p[1]) * o[1] > 0 ? 1 : -1;
        const inset = (i) => (named.has(i) ? 0 : d * 0.13);
        const a2 = [p[0] + u[0] * inset(b.a) + side * o[0] * 1.25, p[1] + u[1] * inset(b.a) + side * o[1] * 1.25];
        const b2 = [q[0] - u[0] * inset(b.b) + side * o[0] * 1.25, q[1] - u[1] * inset(b.b) + side * o[1] * 1.25];
        s = seg(p, q, ca, cb) + (b.o === 1.5 ? `<g stroke-dasharray="4 3">${seg(a2, b2, ca, cb)}</g>` : seg(a2, b2, ca, cb));
      } else if (b.o === 2 || b.o === 1.5) {
        const h = [o[0] * 0.6, o[1] * 0.6];
        s = seg([p[0] + h[0], p[1] + h[1]], [q[0] + h[0], q[1] + h[1]], ca, cb);
        const t = seg([p[0] - h[0], p[1] - h[1]], [q[0] - h[0], q[1] - h[1]], ca, cb);
        s += b.o === 1.5 ? `<g stroke-dasharray="4 3">${t}</g>` : t;
      } else if (b.o === 3) s = seg(p, q, ca, cb) + seg([p[0] + o[0], p[1] + o[1]], [q[0] + o[0], q[1] + o[1]], ca, cb) + seg([p[0] - o[0], p[1] - o[1]], [q[0] - o[0], q[1] - o[1]], ca, cb);
      else s = seg(p, q, ca, cb);
      bonds += `<g data-bond="${b.a}-${b.b}"${metal}>${s}</g>`;
    }
    const fs = Math.max(6, k * LY().SIZE.atomFont);
    P.forEach((p, i) => {
      const [x, y] = X(p);
      let s = '';
      if (named.has(i)) {
        const q = L.charges[i] || 0;
        s = `<text x="${n2(x)}" y="${n2(y + fs * 0.36)}" font-size="${n2(fs)}" text-anchor="middle" fill="${atomColor(L.elems[i])}">${esc(L.elems[i])}</text>`;
        if (q) s += `<text x="${n2(x + fs * (0.36 + 0.3 * (L.elems[i].length - 1)))}" y="${n2(y - fs * 0.1)}" font-size="${n2(fs * 0.7)}" fill="${atomColor(L.elems[i])}">${Math.abs(q) > 1 ? Math.abs(q) : ''}${q > 0 ? '+' : '−'}</text>`;
      }
      if (opts.pivot === i) s += `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(k * 0.28)}" fill="none" stroke="${SELECT}" stroke-width="1.6" stroke-dasharray="3 2"/>`;
      atoms += `<g data-atom="${i}"><circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(k * 0.3)}" fill="#ffffff" fill-opacity="0"/>${s}</g>`;
    });
    // Atomlar ayrı döner: etkileşim çizgilerinin ÜSTÜNDE çizilir (harfler okunur kalsın, tıklama atoma gitsin)
    return { bonds: `<g data-layer="ligand"><g fill="none" stroke-width="${n2(w)}" stroke-linecap="round">${bonds}</g></g>`, atoms: `<g data-layer="atoms">${atoms}</g>` };
  }

  /** Seçili atomların turuncu dış çizgisi: dairelerin ve bağların birleşimi, ortası boş */
  function outline(scene, view, sel) {
    if (!sel.size) return '';
    const k = view.k;
    const X = (p) => [view.x + p[0] * k, view.y + p[1] * k];
    const draw = (w) => {
      let s = '';
      for (const i of sel) { const [x, y] = X(scene.P[i]); s += `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(w)}"/>`; }
      for (const b of scene.ligand.bonds) if (sel.has(b.a) && sel.has(b.b)) { const p = X(scene.P[b.a]); const q = X(scene.P[b.b]); s += `<path d="M${n2(p[0])} ${n2(p[1])}L${n2(q[0])} ${n2(q[1])}" stroke-width="${n2(w * 1.7)}"/>`; }
      return s;
    };
    const r = Math.max(5, k * 0.25);
    return `<g data-layer="select"><g fill="${SELECT}" stroke="${SELECT}" stroke-width="0" stroke-linecap="round">${draw(r + 1.6)}</g><g fill="#fff3e4" stroke="#fff3e4" stroke-width="0" stroke-linecap="round">${draw(r)}</g></g>`;
  }

  /* ---------- Bütün çizim ---------- */
  /**
   * opts.width/height verilirse o ölçüde; tr: çeviri işlevi; tips: kimlik → ipucu metni. Dönen metin tek başına açılabilen bir SVG belgesidir.
   */
  function svg(scene, view, options = {}) {
    const opts = { ...DEFAULTS, ...options };
    const tr = opts.tr || ((s) => s);
    const k = view.k;
    const X = (p) => [view.x + p[0] * k, view.y + p[1] * k];
    const off = (key) => opts.hidden.has(key);
    const tip = (id) => (opts.tips?.has(id) ? `<title>${esc(opts.tips.get(id))}</title>` : '');
    const showLine = (l) => !opts.noLines && l.types.some((t) => !off(t) && !(t === 'clash' && opts.noClash));
    let halo = '';
    if (!off('halo')) scene.halo.forEach((h, i) => { if (h > 0) { const [x, y] = X(scene.P[i]); halo += `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(h * k)}" fill="url(#ixh)"/>`; } });
    let pocket = '';
    if (!off('pocket')) for (const c of scene.pocket) pocket += `<path d="${LY().curve(c.pts.map(X), 1, c.closed)}" fill="none" ${stroke(colorOf(opts, 'pocket'))} stroke-width="${n2(Math.max(1, k * 0.045))}" stroke-linecap="round"/>`;
    const labelAt = new Map(scene.place.labels.map((l) => [l.key, l]));
    let lines = '';
    let dots = '';
    let symbols = '';
    const dotDone = new Set();
    const wLine = Math.max(1, k * 0.04);
    const dash = [n2(k * 0.13), n2(k * 0.1)];
    const gapDash = [n2(k * 0.13), n2(k * 0.33)];
    for (const l of scene.place.lines) {
      const lb = labelAt.get(l.group);
      if (!lb || !showLine(l)) continue;
      const pts = LY().route(l, lb, scene.named).map(X);
      const d = LY().curve(pts);
      const hot = opts.selected.groups.has(l.group) || opts.hoverGroup === l.group;
      const one = (c, extra = '') => `<path d="${d}" fill="none" ${stroke(c)} stroke-width="${n2(wLine * (hot ? 1.6 : 1))}"${extra}/>`;
      const bb = colorOf(opts, 'bb');
      const sc = colorOf(opts, 'sc');
      const pattern = l.part === 'both' && !off('bb') && !off('sc')
        ? one(bb, ` stroke-dasharray="${gapDash.join(' ')}"`) + one(sc, ` stroke-dasharray="${gapDash.join(' ')}" stroke-dashoffset="${n2(-k * 0.23)}"`)
        : one(l.part === 'bb' || (l.part === 'both' && off('sc')) ? bb : l.part ? sc : colorOf(opts, 'other'), ` stroke-dasharray="${dash.join(' ')}"`);
      lines += `<g data-line="${esc(l.id)}">${tip(l.id)}${pattern}<path d="${d}" fill="none" stroke="#ffffff" stroke-opacity="0" stroke-width="9"/></g>`;
      if (l.anchor.kind !== 'atom') {
        const id = `${l.anchor.kind}:${l.anchor.i}`;
        if (!dotDone.has(id)) {
          dotDone.add(id);
          const order = ['amidePi', 'amideAmide', 'donorPi', 'piPi', 'cationPi', 'sulfurPi', 'halogenPi', 'aromatic', 'carbonPi'];
          const all = new Set(scene.place.lines.filter((q) => `${q.anchor.kind}:${q.anchor.i}` === id && labelAt.has(q.group)).flatMap((q) => q.types.filter((t) => !off(t))));
          const t = order.find((o) => all.has(o)) || [...all][0];
          const [x, y] = X(l.at);
          dots += `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(Math.max(2.4, k * 0.1))}" ${fill(colorOf(opts, t))}/>`;
        }
      }
    }
    const shown = new Map(scene.place.lines.filter((l) => labelAt.has(l.group) && showLine(l)).map((l) => [l.id, l]));
    const rs = (k * LY().SIZE.symbol * opts.font) / 10;
    for (const q of scene.place.symbols) {
      if (!shown.has(q.line) || off(q.type) || (q.type === 'clash' && opts.noClash)) continue;
      const [x, y] = X([q.x, q.y]);
      symbols += `<g data-symbol="${esc(q.id)}" transform="translate(${n2(x)} ${n2(y)}) scale(${n2(rs)})">${tip(q.id)}${symbol(q.type, colorOf(opts, q.type))}</g>`;
    }
    let labels = '';
    if (!off('groups')) for (const l of scene.place.labels) {
      const [x, y] = X([l.x, l.y]);
      const sel = opts.selected.groups.has(l.key);
      const c = sel ? SELECT : colorOf(opts, 'groups');
      const w = l.w * k;
      const h = l.h * k;
      labels += `<g data-label="${esc(l.key)}">${tip(l.key)}<rect x="${n2(x - w / 2)}" y="${n2(y - h / 2)}" width="${n2(w)}" height="${n2(h)}" rx="${n2(h * 0.24)}" fill="${sel ? '#fff3e4' : '#ffffff'}" ${stroke(c)} stroke-width="${n2(Math.max(1, k * 0.035))}"/>`
        + `<text x="${n2(x)}" y="${n2(y + k * opts.font * LY().SIZE.font * 0.36)}" font-size="${n2(k * opts.font * LY().SIZE.font)}" text-anchor="middle" ${fill(sel ? SELECT : '#23272e')}>${esc(l.text)}</text></g>`;
    }
    const lig = ligandSvg(scene, view, opts);
    const legend = opts.showLegend && opts.legend ? legendSvg(scene, opts, opts.legend, tr) : '';
    const [hc, ha] = paint(colorOf(opts, 'halo'));
    const W = opts.width || 800;
    const H = opts.height || 600;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(W)}" height="${n2(H)}" viewBox="0 0 ${n2(W)} ${n2(H)}" font-family="${FONT}">`
      + `<defs><radialGradient id="ixh"><stop offset="0" stop-color="${hc}" stop-opacity="${n2(0.85 * ha)}"/><stop offset="0.45" stop-color="${hc}" stop-opacity="${n2(0.42 * ha)}"/><stop offset="1" stop-color="${hc}" stop-opacity="0"/></radialGradient></defs>`
      + (opts.background ? `<rect width="${n2(W)}" height="${n2(H)}" fill="#ffffff"/>` : '')
      + `<g data-layer="halo">${halo}</g>${outline(scene, view, opts.selected.atoms)}<g data-layer="pocket">${pocket}</g>${lig.bonds}<g data-layer="lines">${lines}</g><g data-layer="dots">${dots}</g>${lig.atoms}<g data-layer="labels">${labels}</g><g data-layer="symbols">${symbols}</g>${legend}</svg>`;
  }

  /** Harfi yazılan atomlar: karbon olmayanlar, yüklü ya da bağsız karbonlar */
  function namedAtoms(L) {
    const deg = L.elems.map(() => 0);
    for (const b of L.bonds) { deg[b.a]++; deg[b.b]++; }
    return new Set(L.elems.map((e, i) => (e !== 'C' || L.charges[i] || !deg[i] ? i : -1)).filter((i) => i >= 0));
  }

  M3D.IxDraw = { svg, symbol, legendRows, legendSize, rowName, namedAtoms, colorOf, paint, STYLE, LAYER, SELECT, LEG };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.IxDraw;
})(typeof window !== 'undefined' ? window : globalThis);
