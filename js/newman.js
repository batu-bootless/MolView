/*
 * Newman izdüşümü: seçilen bağın ekseni boyunca bakış. Öndeki atomun bağları ortadan, arkadakinin bağları çemberden çıkar.
 * Açılar izleyiciye göre saat yönünde ölçülür; arka − ön açısı dihedral açının kendisidir (işaretiyle).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const B = () => M3D.Build || (typeof require === 'function' ? require('./builder3d.js') : null);
  const DEG = 180 / Math.PI;
  const LINEAR = 0.1; // sin; eksen üzerindeki komşu izdüşümde görünmez
  const SUBS = '₀₁₂₃₄₅₆₇₈₉';
  const Z = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe'.split(' ');

  const V = (a) => [a.x, a.y, a.z];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => Math.hypot(a[0], a[1], a[2]);
  const scl = (a, k) => a.map((x) => x * k);
  const unit = (a) => { const n = norm(a); return n > 1e-9 ? scl(a, 1 / n) : null; };
  const wrap = (x) => { let y = x % 360; if (y > 180) y -= 360; if (y <= -180) y += 360; return y; };

  /** Komşu grubun kısa adı: C ve üç H → CH₃. */
  function groupLabel(m, i, from) {
    const el = m.atoms[i].el;
    if (el === 'H') return 'H';
    const h = B().neighbors(m, i).filter((k) => k !== from && m.atoms[k].el === 'H' && B().neighbors(m, k).length === 1).length;
    return `${el}${h ? `H${h > 1 ? String(h).replace(/\d/g, (d) => SUBS[d]) : ''}` : ''}`;
  }

  /**
   * j: öndeki, k: arkadaki atom. → { length, up, right, axis, front, back } ; front/back: [{ i, el, label, angle }] (derece, saat yönünde).
   */
  function project(m, j, k) {
    const J = V(m.atoms[j]);
    const axis = unit(sub(V(m.atoms[k]), J));
    if (!axis) return null;
    const flat = (p, q) => { const d = sub(V(m.atoms[p]), V(m.atoms[q])); const w = sub(d, scl(axis, dot(d, axis))); return norm(w) > LINEAR * norm(d) ? unit(w) : null; };
    const side = (c, o) => B().neighbors(m, c).filter((i) => i !== o).map((i) => ({ i, el: m.atoms[i].el, label: groupLabel(m, i, c), dir: flat(i, c) })).filter((s) => s.dir)
      .sort((a, b) => Z.indexOf(b.el) - Z.indexOf(a.el) || a.i - b.i);
    const front = side(j, k);
    const back = side(k, j);
    let up = (front[0] || back[0] || {}).dir;
    if (!up) { const t = Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]; up = unit(sub(t, scl(axis, dot(t, axis)))); }
    const right = cross(axis, up);
    const put = (s) => ({ i: s.i, el: s.el, label: s.label, angle: ((Math.atan2(dot(s.dir, right), dot(s.dir, up)) * DEG) + 360) % 360 });
    return { j, k, length: norm(sub(V(m.atoms[k]), J)), axis, up, right, front: front.map(put), back: back.map(put) };
  }

  /** Ön–arka grup çiftlerinin dihedral açıları; ağır atomlar önce. */
  function pairs(p) {
    return p.front.flatMap((a) => p.back.map((b) => ({ i: a.i, l: b.i, a: a.label, b: b.label, angle: wrap(b.angle - a.angle) })))
      .sort((x, y) => (x.a === 'H') + (x.b === 'H') - (y.a === 'H') - (y.b === 'H'));
  }
  /** Klyne–Prelog adı. */
  function klyne(angle) {
    const a = Math.round(Math.abs(wrap(angle)) * 10) / 10; // gösterilen değerle aynı yuvarlama
    return a < 30 ? 'sinperiplanar (örtük)' : a < 90 ? 'sinklinal (gauche)' : a < 150 ? 'antiklinal' : 'antiperiplanar (anti)';
  }
  /** Bütün gruplara göre: en yakın ön–arka açısı küçükse örtük, büyükse çapraz. */
  function shape(p) {
    const q = pairs(p);
    if (!q.length) return '';
    const min = Math.min(...q.map((x) => Math.abs(x.angle)));
    return min < 15 ? 'Örtük konformasyon' : min >= 40 ? 'Çapraz konformasyon' : 'Ara konformasyon';
  }

  /** İki ucunda da başka komşu olan bağlar. Önce halka dışı tek bağlar, onların içinde iki ucunda da ağır atom olanlar. */
  function bondList(m) {
    const out = [];
    for (const b of m.bonds) {
      if (B().neighbors(m, b.a).length < 2 || B().neighbors(m, b.b).length < 2) continue;
      const p = project(m, b.a, b.b);
      if (!p || !p.front.length || !p.back.length) continue;
      const heavy = [[b.a, b.b], [b.b, b.a]].every(([x, y]) => B().neighbors(m, x).some((i) => i !== y && m.atoms[i].el !== 'H'));
      out.push({ j: b.a, k: b.b, order: b.o, ring: B().inRing(m, b.a, b.b), heavy });
    }
    return out.sort((x, y) => (x.ring - y.ring) || (x.order - y.order) || (y.heavy - x.heavy) || x.j - y.j || x.k - y.k);
  }

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const at = (deg, r, c) => [c + r * Math.sin(deg / DEG), c - r * Math.cos(deg / DEG)];
  const f1 = (x) => x.toFixed(1);

  /** SVG metni. o: { size, numbers } (numbers: grup adının yanında atom numarası) */
  function svg(p, o = {}) {
    const W = o.size || 340;
    const c = W / 2;
    const R0 = W * 0.17;
    const R1 = W * 0.33;
    // Üst üste gelen ön ve arka bağın yazıları iki yana açılır; bağ çizgileri gerçek açılarında kalır
    const GAP = 17;
    const shift = (s, others, sign) => {
      const d = others.map((q) => wrap(q.angle - s.angle)).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
      if (d == null || Math.abs(d) >= GAP) return 0;
      return ((Math.abs(d) < 1e-6 ? sign : -Math.sign(d)) * (GAP - Math.abs(d))) / 2;
    };
    const text = (s, others, sign, cls) => {
      const a = s.angle + shift(s, others, sign);
      const [x, y] = at(a, W * 0.39, c);
      const [u, v] = at(a, W * (0.436 + 0.026 * Math.abs(Math.sin(a / DEG))), c);
      return `<text x="${f1(x)}" y="${f1(y)}" class="${cls}" text-anchor="middle" dominant-baseline="central">${esc(s.label)}</text>${o.numbers === false ? '' : `<text x="${f1(u)}" y="${f1(v)}" class="nn" text-anchor="middle" dominant-baseline="central">${s.i + 1}</text>`}`;
    };
    const out = [];
    for (const s of p.back) {
      const [x0, y0] = at(s.angle, R0, c);
      const [x1, y1] = at(s.angle, R1, c);
      out.push(`<line x1="${f1(x0)}" y1="${f1(y0)}" x2="${f1(x1)}" y2="${f1(y1)}" stroke="#7c8aa0" stroke-width="3" stroke-linecap="round"/>`);
    }
    out.push(`<circle cx="${c}" cy="${c}" r="${f1(R0)}" fill="#ffffff" stroke="#7c8aa0" stroke-width="3"/>`);
    for (const s of p.front) {
      const [x1, y1] = at(s.angle, R1, c);
      out.push(`<line x1="${c}" y1="${c}" x2="${f1(x1)}" y2="${f1(y1)}" stroke="#1d4ed8" stroke-width="3.6" stroke-linecap="round"/>`);
    }
    out.push(`<circle cx="${c}" cy="${c}" r="4.5" fill="#1d4ed8"/>`);
    out.push(...p.back.map((s) => text(s, p.front, 1, 'nb')), ...p.front.map((s) => text(s, p.back, -1, 'nf')));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" width="${W}" height="${W}" role="img" aria-label="${esc(o.title || 'Newman')}"><style>text{font:600 ${f1(W * 0.044)}px "IBM Plex Sans",Arial,sans-serif}.nf{fill:#1d3a8a}.nb{fill:#4b5768}.nn{font-size:${f1(W * 0.032)}px;font-weight:400;fill:#7c8aa0}</style><rect width="${W}" height="${W}" fill="#ffffff"/>${out.join('')}</svg>`;
  }

  /* ---------- pencere ---------- */
  let dlg = null;
  /**
   * env: { model(), viewer, commit(model, not), save(veri, ad, tür), toast }
   * sel: seçili atomlar (2: bağ, 4: dihedral) ya da boş (ilk dönebilen bağ).
   */
  function open(env, sel = []) {
    const doc = root.document;
    const m0 = env.model();
    const list = m0 && m0.atoms.length ? bondList(m0) : [];
    if (!list.length) { env.toast(T('Newman izdüşümü için iki ucunda da başka atom bulunan bir bağ gerekir.'), 'error'); return null; }
    const h = (tag, attrs = {}, ...kids) => {
      const n = doc.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'text') n.textContent = v; else if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
      }
      n.append(...kids.flat().filter((x) => x != null));
      return n;
    };
    const [a, b] = sel.length === 4 ? [sel[1], sel[2]] : sel;
    let cur = list.find((x) => (x.j === a && x.k === b) || (x.j === b && x.k === a));
    if (sel.length >= 2 && !cur) env.toast(T('Seçilen atomlar arasında uygun bir bağ yok; ilk dönebilen bağ gösteriliyor.'), 'error');
    cur = cur ? { ...cur, j: a, k: b } : { ...list[0] };
    let ends = sel.length === 4 && cur.j === sel[1] ? [sel[0], sel[3]] : null;
    let m = m0;
    let saved = false;
    let moved = false;
    if (dlg) dlg.remove();
    const name = (i) => `${m0.atoms[i].el}${i + 1}`;
    const num = (x, d = 1) => (M3D.I18N && M3D.I18N.lang === 'en' ? x.toFixed(d) : x.toFixed(d).replace('.', ',')).replace('-', '−');
    const bondSel = h('select', { 'aria-label': 'Bakılan bağ' }, list.map((x, i) => h('option', { value: String(i), 'data-noi18n': true, text: `${name(x.j)}–${name(x.k)}${x.order > 1 && x.order < 4 ? ` (${x.order === 2 ? '═' : '≡'})` : ''}${x.ring ? ` · ${T('halka')}` : ''}` })));
    bondSel.value = String(list.findIndex((x) => (x.j === cur.j && x.k === cur.k) || (x.j === cur.k && x.k === cur.j)));
    const pic = h('div', { class: 'newman-pic' });
    const info = h('p', { class: 'newman-shape', role: 'status' });
    const table = h('tbody');
    const slide = h('input', { type: 'range', min: '-180', max: '180', step: '1', 'aria-label': 'Dihedral açı' });
    const val = h('output', { class: 'mono' });
    const nums = h('input', { type: 'checkbox', checked: true });
    const apply = h('button', { type: 'button', class: 'btn primary small', text: 'Uygula', disabled: true });
    let p = null;
    let text = '';
    const base = () => `newman-${name(cur.j)}-${name(cur.k)}`;
    function draw() {
      p = project(m, cur.j, cur.k);
      const q = pairs(p);
      if (!ends || !q.some((x) => x.i === ends[0] && x.l === ends[1])) ends = [q[0].i, q[0].l];
      const main = q.find((x) => x.i === ends[0] && x.l === ends[1]);
      text = svg(p, { numbers: nums.checked, title: `Newman ${name(cur.j)}–${name(cur.k)}` });
      pic.innerHTML = text;
      info.textContent = `${T(shape(p))} · ${name(cur.j)}–${name(cur.k)} ${num(p.length, 3)} Å`;
      if (doc.activeElement !== slide) slide.value = String(Math.round(main.angle));
      val.textContent = `${num(main.angle)}°`;
      slide.disabled = !!cur.ring;
      slide.title = cur.ring ? T('Halkadaki bağ döndürülemez') : '';
      table.replaceChildren(...q.map((x) => h('tr', { class: x === main ? 'on' : null, tabindex: '0', onclick: () => pick(x), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(x); } } },
        h('td', { 'data-noi18n': true, text: `${name(x.i)}–${name(cur.j)}–${name(cur.k)}–${name(x.l)}` }), h('td', { class: 'num', text: `${num(x.angle)}°` }), h('td', { class: 'muted', text: klyne(x.angle) }))));
      apply.disabled = !moved;
    }
    const pick = (x) => { ends = [x.i, x.l]; draw(); };
    slide.addEventListener('input', () => {
      m = B().setDihedral(m0, ends[0], cur.j, cur.k, ends[1], Number(slide.value));
      moved = true;
      env.viewer.previewCoords(m.atoms);
      draw();
    });
    const back = () => { if (moved) { m = m0; moved = false; env.viewer.previewCoords(m0.atoms); } };
    bondSel.addEventListener('change', () => { back(); const x = list[Number(bondSel.value)]; cur = { ...x }; ends = null; draw(); });
    nums.addEventListener('change', draw);
    apply.addEventListener('click', () => { saved = true; dlg.close(); env.commit(m, T('Dihedral açı değiştirildi.')); });
    dlg = h('dialog', { class: 'export-dialog newman-dialog', 'aria-labelledby': 'newman-title' },
      h('h2', { id: 'newman-title', text: 'Newman izdüşümü' }),
      h('div', { class: 'newman-top' }, h('label', {}, h('span', { text: 'Bakılan bağ' }), bondSel),
        h('button', { type: 'button', class: 'btn ghost small', text: 'Önü ve arkayı değiştir', onclick: () => { cur = { ...cur, j: cur.k, k: cur.j }; ends = ends && [ends[1], ends[0]]; draw(); } }),
        h('button', { type: 'button', class: 'btn ghost small', text: '3B’de bu yönden bak', onclick: () => env.viewer.lookAlong(m.atoms[cur.j], m.atoms[cur.k], p.up) }),
        h('label', { class: 'check' }, nums, h('span', { text: 'Atom numaraları' }))),
      h('div', { class: 'newman-body' }, pic,
        h('div', { class: 'newman-side' }, info,
          h('label', { class: 'newman-rot' }, h('span', { text: 'Dihedral açı' }), slide, val),
          h('div', { class: 'newman-table' }, h('table', { 'aria-label': 'Dihedral açılar' }, h('thead', {}, h('tr', {}, h('th', { text: 'Atomlar' }), h('th', { class: 'num', text: 'Açı' }), h('th', { text: 'Konformasyon' }))), table)))),
      h('div', { class: 'shot-actions' },
        h('button', { type: 'button', class: 'btn ghost small', text: 'PNG', onclick: async () => env.save(await raster(text, 3), `${base()}.png`, 'dataurl') }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'SVG', onclick: () => env.save(text, `${base()}.svg`, 'text') }),
        h('span', { class: 'nw-space' }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'Kapat', onclick: () => dlg.close() }), apply));
    dlg.addEventListener('close', () => { if (!saved) back(); dlg.remove(); dlg = null; });
    doc.body.append(dlg);
    draw();
    dlg.showModal();
    return dlg;
  }

  /** SVG metni → PNG veri adresi. */
  function raster(text, k) {
    return new Promise((ok, no) => {
      const img = new root.Image();
      img.onload = () => {
        const c = root.document.createElement('canvas');
        c.width = img.width * k;
        c.height = img.height * k;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        ok(c.toDataURL('image/png'));
      };
      img.onerror = () => no(new Error('SVG'));
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
    });
  }

  M3D.Newman = { project, pairs, klyne, shape, bondList, groupLabel, svg, open };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Newman;
})(typeof window !== 'undefined' ? window : globalThis);
