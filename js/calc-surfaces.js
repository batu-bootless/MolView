/*
 * Yüzey araçları: her hacim verisini her yüzeye giydirme (renk ölçeği, aralık, yüzeydeki en az/en çok), tek lob,
 * önden/arkadan kesme, çözücü kovuğu ve kontur düzleminin 3B görüntüsü.
 *
 * Saf işlevler: paletteColor, rgbNumber, scaleCSS, parseLevels, cavityField, nearestIndex, discs (DOM'suz sınanır).
 * Kartlar calc-elec.js'den çağrılır: api = {elecState, loadCube, syncScene, scheduleSync, labelOf}.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const C = () => M3D.Cube || (typeof require === 'function' ? require('./cube.js') : null);
  const fmt = (v, d) => M3D.QMUnits.fmt(v, d);
  const B = 0.529177210903;

  // Uçlar ve orta renk; sapmalı ölçekte orta 0'dadır
  const PALETTES = {
    rwb: { label: 'Kırmızı – beyaz – mavi', stops: [[202, 32, 39], [247, 247, 247], [33, 102, 190]] },
    bwr: { label: 'Mavi – beyaz – kırmızı', stops: [[33, 102, 190], [247, 247, 247], [202, 32, 39]] },
    seq: { label: 'Açık – koyu mavi', stops: [[222, 235, 247], [66, 146, 198], [8, 48, 107]] },
  };
  /** Ortanın değeri: aralık 0'ı içeriyorsa ve ölçek sapmalıysa 0, değilse tam orta. */
  const middle = (key, lo, hi) => (key !== 'seq' && lo < 0 && hi > 0 ? 0 : (lo + hi) / 2);
  function paletteColor(key, v, lo, hi) {
    const [a, m, b] = (PALETTES[key] || PALETTES.rwb).stops;
    const mid = middle(key, lo, hi);
    const x = Math.max(Math.min(lo, hi), Math.min(Math.max(lo, hi), Number.isFinite(v) ? v : mid));
    const [p, q, t] = x <= mid ? [a, m, mid === lo ? 1 : (x - lo) / (mid - lo)] : [m, b, (x - mid) / (hi - mid)];
    return p.map((c, i) => Math.round(c + (q[i] - c) * t));
  }
  const rgbNumber = (c) => (c[0] << 16) | (c[1] << 8) | c[2];
  const rgbUnit = (c) => ({ r: c[0] / 255, g: c[1] / 255, b: c[2] / 255 });
  function scaleCSS(key, lo, hi) {
    const [a, m, b] = (PALETTES[key] || PALETTES.rwb).stops.map((c) => `rgb(${c.join(',')})`);
    return `linear-gradient(90deg, ${a} 0%, ${m} ${((100 * (middle(key, lo, hi) - lo)) / (hi - lo)).toFixed(1)}%, ${b} 100%)`;
  }

  /** "0.01, ±0.05; -0.1" → sıralı, yinelenmeyen düzeyler; geçersizse null. */
  function parseLevels(text) {
    const out = new Set();
    for (const t of String(text || '').trim().replace(/(\d),(\d)/g, '$1.$2').split(/[;,\s]+/).filter(Boolean)) {
      const m = /^(±|\+-|\+\/-)?\s*([-+]?[\d.]+(?:e[-+]?\d+)?)$/i.exec(t);
      if (!m || !Number.isFinite(Number(m[2]))) return null;
      const v = Number(m[2]);
      out.add(v);
      if (m[1]) out.add(-v);
    }
    return [...out].sort((a, b) => a - b).slice(0, 60);
  }

  /** Kovuk için işaretli uzaklık alanı (küp biçiminde): f = max_a(R_a − |r − r_a|), yüzey f = 0. atoms, radii Å. */
  function cavityField(atoms, radii, h = 0.28) {
    const lo = [1, 2, 3].map((k) => Math.min(...atoms.map((a, i) => a[k] - radii[i])) - 2 * h);
    const hi = [1, 2, 3].map((k) => Math.max(...atoms.map((a, i) => a[k] + radii[i])) + 2 * h);
    let step = h;
    const count = (s) => lo.map((l, k) => Math.ceil((hi[k] - l) / s) + 1);
    while (count(step).reduce((a, b) => a * b, 1) > 1.2e6) step *= 1.15;
    const n = count(step);
    const data = new Float32Array(n[0] * n[1] * n[2]).fill(-9);
    atoms.forEach((a, m) => {
      const R = radii[m];
      const r2 = [1, 2, 3].map((k) => [Math.max(0, Math.floor((a[k] - R - 2 * step - lo[k - 1]) / step)), Math.min(n[k - 1] - 1, Math.ceil((a[k] + R + 2 * step - lo[k - 1]) / step))]);
      for (let i = r2[0][0]; i <= r2[0][1]; i++) for (let j = r2[1][0]; j <= r2[1][1]; j++) for (let k = r2[2][0]; k <= r2[2][1]; k++) {
        const f = R - Math.hypot(lo[0] + i * step - a[1], lo[1] + j * step - a[2], lo[2] + k * step - a[3]);
        const q = (i * n[1] + j) * n[2] + k;
        if (f > data[q]) data[q] = f;
      }
    });
    return { title: 'kovuk', comment: '', origin: lo.map((x) => x / B), axes: [0, 1, 2].map((k) => [0, 1, 2].map((e) => (e === k ? step / B : 0))), n, atoms: [], data, ids: null, nsets: 1 };
  }

  /** En yakın noktanın sırası (hücre listesiyle; noktalar Å). */
  function nearestIndex(points, cell = 1.2) {
    const key = (a, b, c) => `${a},${b},${c}`;
    const grid = new Map();
    points.forEach((p, i) => { const k = key(...p.map((x) => Math.floor(x / cell))); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
    return (x, y, z) => {
      const c = [x, y, z].map((v) => Math.floor(v / cell));
      let best = -1; let bd = Infinity;
      for (let r = 1; r <= 4 && best < 0; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let d = -r; d <= r; d++) {
        for (const i of grid.get(key(c[0] + a, c[1] + b, c[2] + d)) || []) {
          const p = points[i];
          const e = (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2;
          if (e < bd) { bd = e; best = i; }
        }
      }
      return best;
    };
  }

  /** Yüzey öğeleri küçük altıgenler olarak: {vertexArr, normalArr, faceArr, color} (3B kitaplığının özel ağ biçimi). */
  function discs(points, normals, areas, colors, scale = 0.55) {
    const V = []; const N = []; const F = []; const K = [];
    points.forEach((p, i) => {
      const n = normals[i];
      const a = Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
      let u = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]];
      const l = Math.hypot(...u) || 1;
      u = u.map((x) => x / l);
      const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
      const r = Math.max(0.035, scale * Math.sqrt(Math.max(0, areas[i]) / Math.PI));
      const b = V.length;
      const nn = { x: n[0], y: n[1], z: n[2] };
      V.push({ x: p[0], y: p[1], z: p[2] }); N.push(nn); K.push(colors[i]);
      for (let k = 0; k < 6; k++) {
        const c = r * Math.cos((k * Math.PI) / 3); const s = r * Math.sin((k * Math.PI) / 3);
        V.push({ x: p[0] + c * u[0] + s * w[0], y: p[1] + c * u[1] + s * w[1], z: p[2] + c * u[2] + s * w[2] }); N.push(nn); K.push(colors[i]);
        F.push(b, b + 1 + k, b + 1 + ((k + 1) % 6));
      }
    });
    return { vertexArr: V, normalArr: N, faceArr: F, colorArr: K };
  }

  /** Ağı köşe sayısı sınırlı parçalara böler (çizim dizinleri 16 bit). */
  function chunks(mesh, max = 60000) {
    if (mesh.vertexArr.length <= max) return [mesh];
    const out = [];
    let cur = null; let ids = null;
    const start = () => { cur = { vertexArr: [], normalArr: [], faceArr: [], colorArr: [] }; ids = new Map(); out.push(cur); };
    start();
    for (let f = 0; f < mesh.faceArr.length; f += 3) {
      if (cur.vertexArr.length > max - 3) start();
      for (let k = 0; k < 3; k++) {
        const i = mesh.faceArr[f + k];
        if (!ids.has(i)) { ids.set(i, cur.vertexArr.length); cur.vertexArr.push(mesh.vertexArr[i]); cur.normalArr.push(mesh.normalArr[i]); cur.colorArr.push(mesh.colorArr[i]); }
        cur.faceArr.push(ids.get(i));
      }
    }
    return out;
  }

  /** Kovuk noktalarının renkleri: atoma, yüzey yüküne göre ya da tek renk → [r, g, b] (0–255). */
  function cavityColors(d, color, range, elementHex) {
    const hex = (s) => { const n = parseInt(String(s).replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    if (color === 'charge') return d.q.map((q, i) => paletteColor('rwb', q / Math.max(1e-3, d.area[i]), -range, range));
    if (color === 'atom') return d.atom.map((a) => hex(elementHex(a)));
    return d.q.map(() => [96, 165, 250]);
  }
  const cavityMesh = (d, cols) => discs(d.points, d.normals, d.area, cols.map(rgbUnit));
  /** Sürekli kovuk yüzeyi: uzaklık alanı ve en yakın öğenin rengi. atoms: [[sym, x, y, z]] Å. */
  function cavityVolume(d, cols, atoms) {
    const R = atoms.map(() => 1.2);
    d.points.forEach((p, i) => { const a = atoms[d.atom[i]]; if (a) R[d.atom[i]] = Math.hypot(p[0] - a[1], p[1] - a[2], p[2] - a[3]); });
    const near = nearestIndex(d.points);
    const num = cols.map(rgbNumber);
    return { cube: cavityField(atoms, R), colorAt: (x, y, z) => { const i = near(x, y, z); return i < 0 ? 0xcbd5e1 : num[i]; } };
  }

  /* ---------- Kartlar ---------- */

  /** Renk çubuğu: uçlar, sıfır ve yüzeydeki en az/en çok. */
  function colorBar(h, { palette, lo, hi, unit = 'au', stats = null, digits = 3 }) {
    const z = lo < 0 && hi > 0 ? (100 * -lo) / (hi - lo) : null;
    return h('div', { class: 'calc-map-bar', role: 'img', 'aria-label': `${fmt(lo, digits)} … ${fmt(hi, digits)} ${unit}` },
      h('div', { class: 'calc-map-grad', style: `background:${scaleCSS(palette, lo, hi)}` }),
      h('div', { class: 'calc-map-ticks' }, h('span', { text: `${fmt(lo, digits)}` }), z != null && z > 12 && z < 88 ? h('span', { class: 'zero', style: `left:${z.toFixed(1)}%`, text: '0' }) : null, h('span', { text: `${fmt(hi, digits)} ${unit}` })),
      stats ? h('p', { class: 'calc-note muted calc-map-stats', text: `Yüzeyde en az ${fmt(stats.min, 4)} · en çok ${fmt(stats.max, 4)} · ortalama ${fmt(stats.mean, 4)} ${unit}` }) : null);
  }

  const DIGITS = (r) => (r >= 100 ? 0 : r >= 10 ? 1 : r >= 1 ? 2 : r >= 0.01 ? 3 : 4);
  /** Giydirme denetimi: hangi veriyle, hangi aralıkta, hangi renklerle. */
  function mapControls(env, api, s, base, all) {
    const { h } = env;
    const es = api.elecState(env);
    const entOf = (n) => env.cache.get(n) || es.surf.derived.find((d) => d.name === n) || null;
    const wrap = h('div', { class: 'calc-surf-map' });
    const sel = h('select', { class: 'table-select', 'aria-label': 'Yüzeyi renklendiren veri', 'data-surf': 'map' }, h('option', { value: '', text: 'Tek renk' }),
      all.filter((c) => c.name !== s.name).map((c) => h('option', { value: c.name, selected: c.name === s.mapName, text: c.derived ? c.item : api.labelOf(c.item) })));
    sel.addEventListener('change', async () => {
      s.mapName = sel.value || null;
      s.lo = s.hi = null;
      if (s.mapName && !entOf(s.mapName)) { try { await api.loadCube(env, s.mapName); } catch (e) { s.mapName = null; es.surf.error = `${e.message || e}`; } }
      if (s.mapName) { s.style = s.style === 'transparent' ? 'solid' : s.style; autoRange(env, api, s, base); }
      api.syncScene(env);
      env.rerender();
    });
    wrap.append(h('label', { class: 'calc-unit' }, 'Renklendir ', sel));
    const m = s.mapName && entOf(s.mapName);
    if (!m || !base) return wrap;
    if (s.lo == null) autoRange(env, api, s, base);
    const num = (key, label) => h('input', {
      type: 'number', class: 'calc-num', step: 'any', value: String(+s[key].toPrecision(4)), 'aria-label': label, 'data-surf': key,
      onchange: (e) => { const v = Number(e.target.value); const o = key === 'lo' ? s.hi : s.lo; if (Number.isFinite(v) && (key === 'lo' ? v < o : v > o)) { s[key] = v; api.syncScene(env); } env.rerender(); },
    });
    const pal = h('select', { class: 'table-select', 'aria-label': 'Renk ölçeği', 'data-surf': 'palette', onchange: (e) => { s.palette = e.target.value; api.syncScene(env); env.rerender(); } },
      Object.entries(PALETTES).map(([k, p]) => h('option', { value: k, text: p.label, selected: k === s.palette })));
    wrap.append(h('label', { class: 'calc-unit' }, 'En az ', num('lo', 'Renk ölçeğinin alt sınırı')), h('label', { class: 'calc-unit' }, 'En çok ', num('hi', 'Renk ölçeğinin üst sınırı')),
      h('button', { type: 'button', class: 'btn ghost small', text: 'Otomatik', title: 'Yüzeydeki en az ve en çok değere göre', 'data-surf': 'auto', onclick: () => { autoRange(env, api, s, base); api.syncScene(env); env.rerender(); } }), pal);
    return h('div', {}, wrap, colorBar(h, { palette: s.palette, lo: s.lo, hi: s.hi, unit: unitOf(m.kind), stats: surfaceStats(s, base, m), digits: DIGITS(s.hi - s.lo) }));
  }
  const unitOf = (kind) => ({ shield: 'ppm/bohr³', elf: '', rdg: '' }[kind] ?? 'au');

  const statCache = new WeakMap();
  /** Eş-değer yüzeyindeki en az/en çok (giydirilen veride). */
  function surfaceStats(s, base, m) {
    if (!base.cube || !m.cube) return null;
    const key = `${s.iso}|${s.lobe || 'both'}|${s.signed ? 1 : 0}`;
    let c = statCache.get(m.cube);
    if (!c) statCache.set(m.cube, (c = new Map()));
    const k = `${base.name}|${key}`;
    if (!c.has(k)) c.set(k, C().onSurface(base.cube, s.signed ? (s.lobe === 'pos' ? [s.iso] : s.lobe === 'neg' ? [-s.iso] : [s.iso, -s.iso]) : [s.iso], m.cube));
    return c.get(k);
  }
  function autoRange(env, api, s, base) {
    const es = api.elecState(env);
    const m = env.cache.get(s.mapName) || es.surf.derived.find((d) => d.name === s.mapName);
    const st = m && base && surfaceStats(s, base, m);
    let lo = st ? st.min : m.stats.min; let hi = st ? st.max : m.stats.max;
    if (m.kind === 'signl2') { lo = -0.04; hi = 0.04; s.palette = 'bwr'; } else if (lo < 0 && hi > 0) { hi = Math.max(-lo, hi); lo = -hi; s.palette = s.palette && s.palette !== 'seq' ? s.palette : 'rwb'; } else s.palette = 'seq';
    if (!(hi > lo)) hi = lo + 1e-6;
    s.lo = +lo.toPrecision(3); s.hi = +hi.toPrecision(3);
    if (!(s.hi > s.lo)) { s.lo = lo; s.hi = hi; }
  }

  /** Önden ve arkadan kesme sürgüleri (bütün sahne). */
  function clipCard(env, api) {
    const { h } = env;
    const es = api.elecState(env);
    const cl = (es.clip = es.clip || { near: 0, far: 0 });
    const rng = (key, label) => h('label', { class: 'calc-unit' }, `${label} `, h('input', { type: 'range', min: '0', max: '100', step: '1', value: String(Math.round(cl[key] * 100)), 'aria-label': label, 'data-clip': key, oninput: (e) => { cl[key] = Number(e.target.value) / 100; api.scheduleSync(env); } }));
    return h('div', { class: 'calc-row calc-clip' }, rng('near', 'Önden kes'), rng('far', 'Arkadan kes'),
      h('button', { type: 'button', class: 'btn ghost small', text: 'Kesmeyi kaldır', onclick: () => { cl.near = cl.far = 0; api.syncScene(env); env.rerender(); } }));
  }

  /** Çözücü kovuğu kartı. */
  function cavityCard(env, api) {
    const { h } = env;
    const es = api.elecState(env);
    const cv = (es.cavity = es.cavity || { on: false, style: 'points', color: 'atom', opacity: 0.6, data: null });
    const files = (env.rec.files || []).map((f) => (typeof f === 'string' ? f : f.name));
    if (!files.includes('cavity.json')) return null;
    const box = h('div', { class: 'calc-cavity' }, h('h4', { text: 'Çözücü kovuğu' }));
    const load = async () => { if (!cv.data) cv.data = JSON.parse(await env.readCube('cavity.json')); };
    const on = h('input', { type: 'checkbox', checked: cv.on, 'data-cavity': 'on', onchange: async (e) => {
      cv.on = e.target.checked;
      if (cv.on) { try { await load(); } catch (err) { cv.on = false; es.surf.error = `${err.message || err}`; } }
      api.syncScene(env);
      env.rerender();
    } });
    const pick = (key, label, list) => h('select', { class: 'table-select', 'aria-label': label, 'data-cavity': key, onchange: (e) => { cv[key] = e.target.value; api.syncScene(env); env.rerender(); } }, list.map(([v, t]) => h('option', { value: v, text: t, selected: v === cv[key] })));
    const row = h('div', { class: 'calc-row' }, h('label', { class: 'calc-check' }, on, h('span', { text: 'Göster' })),
      pick('style', 'Kovuk görünümü', [['points', 'Noktalar'], ['wire', 'Tel kafes'], ['transparent', 'Saydam'], ['solid', 'Katı']]),
      pick('color', 'Kovuk rengi', [['atom', 'Atoma göre'], ['charge', 'Yüzey yüküne göre'], ['plain', 'Tek renk']]));
    if (cv.style === 'transparent') row.append(h('label', { class: 'calc-unit' }, 'Opaklık ', h('input', { type: 'range', min: '0.1', max: '1', step: '0.05', value: String(cv.opacity), 'aria-label': 'Kovuk saydamlığı', oninput: (e) => { cv.opacity = Number(e.target.value); api.scheduleSync(env); } })));
    box.append(row);
    if (cv.on && cv.data) {
      const d = cv.data;
      if (cv.color === 'charge') { const r = chargeRange(d); box.append(colorBar(h, { palette: 'rwb', lo: -r, hi: r, unit: 'e/Å²', digits: 4 })); }
      box.append(h('p', { class: 'calc-note muted', text: `Alan ${fmt(d.area_A2, 1)} Å² · hacim ${fmt(d.volume_A3, 1)} Å³ · ${d.n} yüzey öğesi · ε ${fmt(d.eps, 2)} · toplam yüzey yükü ${fmt(d.q_total, 4)} e` }));
      if (d.model === 'default') box.append(h('p', { class: 'calc-note muted', text: 'Hesap gaz fazında yapıldı; kovuk suyun dielektrik sabitiyle örnek olarak kuruldu.' }));
      if (env.saveOutput) box.append(h('div', { class: 'calc-export' }, h('button', { type: 'button', class: 'btn ghost small', text: 'Yüzey öğeleri (CSV)', onclick: () => env.saveOutput(cavityCSV(d, env.ed.symbols), `${env.base}-kovuk.csv`, 'text') })));
    }
    return box;
  }
  function chargeRange(d) {
    const v = d.q.map((q, i) => Math.abs(q / Math.max(1e-3, d.area[i]))).sort((a, b) => a - b);
    return Math.max(1e-4, v[Math.floor(0.98 * (v.length - 1))] || 0);
  }
  function cavityCSV(d, symbols) {
    return `atom,x_A,y_A,z_A,alan_A2,yuk_e\n${d.points.map((p, i) => [`${(symbols || [])[d.atom[i]] || ''}${d.atom[i] + 1}`, ...p, d.area[i], d.q[i]].join(',')).join('\n')}\n`;
  }
  /** Sahneye gidecek kovuk. */
  function cavityScene(env, api) {
    const cv = api.elecState(env).cavity;
    if (!cv || !cv.on || !cv.data) return null;
    return { key: env.rec.state.id, data: cv.data, style: cv.style, color: cv.color, opacity: cv.opacity, range: chargeRange(cv.data) };
  }

  /** Kontur düzlemi sahne verisi: düzey başına çizgiler (Å) ve isteğe bağlı renkli düzlem ağı. */
  function planeScene(sl, levels, { fill = false, range = null, palette = 'rwb', res = 70, width = 0.05 } = {}) {
    const P = sl.plane;
    const at = (a, b) => ({ x: (P.center[0] + a * P.u[0] + b * P.v[0]) * B, y: (P.center[1] + a * P.u[1] + b * P.v[1]) * B, z: (P.center[2] + a * P.u[2] + b * P.v[2]) * B });
    const g = (x) => -sl.half + x * sl.step;
    // Çizgiler düzlemde ince şeritler olarak: her parça bir dörtgen (çizgi kalınlığı ekran kartına bağlı kalmaz)
    const lines = { vertexArr: [], normalArr: [], faceArr: [], colorArr: [] };
    const nrm = { x: P.normal[0], y: P.normal[1], z: P.normal[2] };
    const w = width / (2 * B);
    let segs = 0;
    for (const lv of levels) {
      const col = rgbUnit(lv < 0 ? [220, 38, 38] : lv > 0 ? [37, 99, 235] : [71, 85, 105]);
      C().contour(sl.values, sl.n, lv).forEach(([x1, y1, x2, y2], k) => {
        if (lv < 0 && k % 3 === 2) return; // eksi düzeyler kesikli
        const p = [g(x1), g(y1)]; const q = [g(x2), g(y2)];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (l < 1e-9) return;
        const t = [(-(q[1] - p[1]) / l) * w, ((q[0] - p[0]) / l) * w];
        const b = lines.vertexArr.length;
        lines.vertexArr.push(at(p[0] + t[0], p[1] + t[1]), at(p[0] - t[0], p[1] - t[1]), at(q[0] - t[0], q[1] - t[1]), at(q[0] + t[0], q[1] + t[1]));
        for (let i = 0; i < 4; i++) { lines.normalArr.push(nrm); lines.colorArr.push(col); }
        lines.faceArr.push(b, b + 1, b + 2, b, b + 2, b + 3);
        segs++;
      });
    }
    let mesh = null;
    if (fill) {
      // Renk aralığı: kesitteki |değer|lerin %97'lik dilimi (çekirdek yakınındaki sivri uçlar ölçeği bastırmasın)
      const abs = Float32Array.from(sl.values, Math.abs).sort();
      const r = range || Math.max(1e-6, abs[Math.floor(0.97 * (abs.length - 1))]);
      const n = Math.min(res, sl.n);
      const V = []; const K = []; const F = [];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const xi = (i * (sl.n - 1)) / (n - 1); const yj = (j * (sl.n - 1)) / (n - 1);
        V.push(at(g(xi), g(yj)));
        K.push(rgbUnit(paletteColor(palette, sl.values[Math.round(yj) * sl.n + Math.round(xi)], -r, r)));
        if (i < n - 1 && j < n - 1) { const q = j * n + i; F.push(q, q + 1, q + n, q + 1, q + n + 1, q + n); }
      }
      const nn = { x: P.normal[0], y: P.normal[1], z: P.normal[2] };
      mesh = { vertexArr: V, normalArr: V.map(() => nn), faceArr: F, colorArr: K };
    }
    return { segs, lines: segs ? lines : null, mesh, corners: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(a * sl.half, b * sl.half)) };
  }

  M3D.CalcSurfaces = {
    PALETTES, paletteColor, rgbNumber, scaleCSS, parseLevels, cavityField, nearestIndex, discs, chunks, cavityColors, cavityMesh, cavityVolume, colorBar, mapControls, surfaceStats, autoRange, clipCard, cavityCard, cavityScene, cavityCSV, planeScene,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcSurfaces;
})(typeof window !== 'undefined' ? window : globalThis);
