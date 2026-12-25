/*
 * Simetri öğeleri: nokta grubu işlemlerinden (js/symmetry.js detect) eksen, ayna düzlemi ve merkez; 3B gösterimi.
 *
 *   elements(info) → { axes: [{ n, s, dir, main, label }], planes: [{ normal, type, label }], inversion, linear, groups }
 *     n: dönme mertebesi (∞ doğrusal molekülde), s: aynı eksendeki en yüksek dönme-yansıma mertebesi (0: yok)
 *     groups: arayüzde birlikte açılıp kapanan sınıflar [{ key, label, ids: ['a0', 'p2', 'i'] }]
 *   scene(info, el, seçilenler) → viewer.setExtra() için çizim
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const n = Math.hypot(...a) || 1; return a.map((x) => x / n); };
  const SUB = '₀₁₂₃₄₅₆₇₈₉';
  const sub = (n) => (n === Infinity ? '∞' : String(n).replace(/\d/g, (d) => SUB[d]));
  const same = (a, b) => Math.abs(dot(a, b)) > 0.999;

  function elements(info) {
    const out = { axes: [], planes: [], inversion: false, linear: !!info.linear, groups: [] };
    if (!info || !info.group) return out;
    if (info.linear) {
      if (!info.axes) return out;
      const inv = info.group === 'D∞h';
      out.axes.push({ n: Infinity, s: inv ? Infinity : 0, dir: info.axes.main, main: true });
      out.inversion = inv;
      if (inv) out.planes.push({ normal: info.axes.main, type: 'h' });
    } else {
      const orderOf = (deg) => { for (let n = 2; n <= 24; n++) for (let k = 1; k < n; k++) if (Math.abs(deg - (360 * k) / n) < 1.01) return n; return 1; };
      for (const op of info.ops || []) {
        if (op.kind === 'i') { out.inversion = true; continue; }
        if (op.kind === 'σ') { out.planes.push({ normal: op.axis }); continue; }
        if (op.kind !== 'C' && op.kind !== 'S') continue;
        let a = out.axes.find((x) => same(x.dir, op.axis));
        if (!a) { a = { n: 1, s: 0, dir: op.axis, main: false }; out.axes.push(a); }
        const n = orderOf(op.theta);
        if (op.kind === 'C') a.n = Math.max(a.n, n);
        else a.s = Math.max(a.s, n);
      }
      const main = info.axes && info.axes.main;
      const top = Math.max(1, ...out.axes.map((a) => a.n));
      const cubic = /^[TOI]/.test(info.group);
      if (!cubic && main && top > 1) { const m = out.axes.find((a) => same(a.dir, main)); if (m) m.main = true; }
      const ref = out.axes.find((a) => a.main);
      const c2 = ref ? out.axes.filter((a) => !a.main && Math.abs(dot(a.dir, ref.dir)) < 0.05) : [];
      for (const p of out.planes) {
        if (cubic) {
          const four = info.group === 'Oh' ? out.axes.filter((a) => a.n === 4) : info.group === 'Th' ? out.axes.filter((a) => a.n === 2) : [];
          p.type = info.group === 'Ih' ? '' : four.some((a) => same(a.dir, p.normal)) ? 'h' : 'd';
        } else if (!ref) p.type = '';
        else if (same(p.normal, ref.dir)) p.type = 'h';
        else if (!c2.length) p.type = 'v';
        else p.type = c2.some((a) => Math.abs(dot(a.dir, p.normal)) < 0.02) ? 'v' : 'd';
      }
      // Çift mertebeli Cₙᵥ ve Dₙₕ (n ≥ 4): dikey düzlemler iki sınıftır; çok atom içeren σᵥ, aradakiler σd
      const vert = out.planes.filter((p) => p.type === 'v');
      if (!cubic && ref && ref.n >= 4 && ref.n % 2 === 0 && vert.length === ref.n) {
        const inPlane = (p) => info.pos.filter((r) => Math.abs(dot(r, p.normal)) < 0.15).length;
        const base = vert.reduce((m, p) => (inPlane(p) > inPlane(m) ? p : m));
        for (const p of vert) {
          const deg = (Math.acos(Math.min(1, Math.abs(dot(p.normal, base.normal)))) * 180) / Math.PI;
          if (Math.round(deg / (180 / ref.n)) % 2) p.type = 'd';
        }
      }
      // Yüksek mertebe önce; aynı mertebede ana eksen önde
      out.axes.sort((a, b) => (b.main - a.main) || (b.n - a.n) || (b.s - a.s));
      const rank = { h: 0, v: 1, d: 2, '': 3 };
      out.planes.sort((a, b) => rank[a.type] - rank[b.type]);
    }
    for (const a of out.axes) {
      a.label = a.n > 1 ? `C${sub(a.n)}` : `S${sub(a.s)}`;
      if (a.n > 1 && a.s > a.n) a.label += `, S${sub(a.s)}`;
    }
    for (const p of out.planes) p.label = `σ${p.type === 'h' ? 'ₕ' : p.type === 'v' ? 'ᵥ' : p.type === 'd' ? 'd' : ''}`;
    const add = (key, label, id) => { let g = out.groups.find((x) => x.key === key); if (!g) { g = { key, label, ids: [] }; out.groups.push(g); } g.ids.push(id); };
    out.axes.forEach((a, i) => add(`a${a.label}${a.main ? 'm' : ''}`, `${a.label}${a.main && out.axes.some((b) => b !== a && b.n === a.n) ? ` (${T('ana eksen')})` : ''}`, `a${i}`));
    out.planes.forEach((p, i) => add(`p${p.type}`, p.label, `p${i}`));
    if (out.inversion) add('i', 'i', 'i');
    return out;
  }

  const AXIS_COLOR = { 2: '#15803d', 3: '#c2410c', 4: '#7e22ce', 5: '#0369a1', 6: '#be185d' };
  const PLANE_COLOR = { h: '#0d9488', v: '#2563eb', d: '#9333ea', '': '#2563eb' };

  /** Düzlem dörtgeni (iki yüzü de görünür) ve kenar çizgileri: şekil dizisi döner. */
  function quad(v, c, n, half, color, opacity) {
    const u = unit(cross(n, Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]));
    const w = cross(n, u);
    const P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: c[0] + half * (a * u[0] + b * w[0]), y: c[1] + half * (a * u[1] + b * w[1]), z: c[2] + half * (a * u[2] + b * w[2]) }));
    return [polygon(v, P, n, color, opacity), ...P.map((p, i) => v.addCylinder({ start: p, end: P[(i + 1) % 4], radius: 0.018, color, fromCap: 2, toCap: 2 }))];
  }
  /** Dışbükey çokgen (köşeler sırayla); kalınlıksız, iki yüzlü. */
  function polygon(v, P, n, color, opacity) {
    const up = { x: n[0], y: n[1], z: n[2] };
    const off = (k) => P.map((p) => ({ x: p.x + k * n[0], y: p.y + k * n[1], z: p.z + k * n[2] })); // iki yüz üst üste binince desen oluşmasın
    const dn = { x: -n[0], y: -n[1], z: -n[2] };
    const N = P.length;
    const faces = [];
    for (let i = 1; i < N - 1; i++) faces.push(0, i, i + 1);
    for (let i = 1; i < N - 1; i++) faces.push(N, N + i + 1, N + i);
    return v.addCustom({ vertexArr: off(0.006).concat(off(-0.006)), normalArr: P.map(() => up).concat(P.map(() => dn)), faceArr: faces, color, opacity });
  }

  function scene(info, el, on) {
    const c = info.center;
    const R = Math.max(1.2, ...info.pos.map((p) => Math.hypot(...p))) + 0.9;
    const at = (d, k) => ({ x: c[0] + d[0] * k, y: c[1] + d[1] * k, z: c[2] + d[2] * k });
    const labels = [];
    return {
      labels,
      draw(v, keep) {
        el.axes.forEach((a, i) => {
          if (!on.has(`a${i}`)) return;
          const color = AXIS_COLOR[a.n > 1 ? a.n : a.s] || '#334155';
          const L = R * (a.main ? 1.12 : 1);
          keep(v.addCylinder({ start: at(a.dir, -L), end: at(a.dir, L), radius: a.main ? 0.05 : 0.035, color, fromCap: 2, toCap: 2, dashed: a.n < 2, dashLength: 0.3, gapLength: 0.18 }));
          labels.push({ text: a.label, at: at(a.dir, L + 0.25), color });
        });
        el.planes.forEach((p, i) => {
          if (!on.has(`p${i}`)) return;
          const color = PLANE_COLOR[p.type];
          for (const sh of quad(v, c, p.normal, R * 0.92, color, 0.26)) keep(sh);
        });
        if (on.has('i')) {
          keep(v.addSphere({ center: at([0, 0, 1], 0), radius: 0.2, color: '#db2777' }));
          labels.push({ text: 'i', at: at([0, 0, 1], 0.45), color: '#db2777' });
        }
      },
    };
  }

  /** Simetri kartındaki liste: sınıf başına aç/kapat, tek tek öğe düğmeleri. */
  function panel(box, viewer, info) {
    const el = elements(info);
    const on = new Set();
    box.textContent = '';
    viewer.setExtra('symmetry', null);
    const total = el.axes.length + el.planes.length + (el.inversion ? 1 : 0);
    box.hidden = false;
    const h = (tag, attrs, ...kids) => { const n = root.document.createElement(tag); for (const [k, x] of Object.entries(attrs || {})) if (k === 'text') n.textContent = x; else if (k.startsWith('on')) n.addEventListener(k.slice(2), x); else if (x !== false && x != null) n.setAttribute(k, x === true ? '' : x); n.append(...kids.filter(Boolean)); return n; };
    if (!total) { box.append(h('p', { class: 'pa-note', text: 'Bu yapıda gösterilecek simetri öğesi yok.' })); return el; }
    const paint = () => {
      viewer.setExtra('symmetry', on.size ? scene(info, el, on) : null);
      for (const b of box.querySelectorAll('[data-sid]')) b.setAttribute('aria-pressed', String(on.has(b.dataset.sid)));
      el.groups.forEach((g, i) => { const c = box.querySelector(`[data-sg="${i}"]`); const k = g.ids.filter((x) => on.has(x)).length; c.checked = k === g.ids.length; c.indeterminate = k > 0 && k < g.ids.length; });
      all.textContent = T(on.size === total ? 'Hepsini gizle' : 'Hepsini göster');
    };
    const all = h('button', { type: 'button', class: 'link-btn', id: 'sym-all', onclick: () => { if (on.size === total) on.clear(); else el.groups.forEach((g) => g.ids.forEach((x) => on.add(x))); paint(); } });
    box.append(h('div', { class: 'sym-el-head' }, h('span', { class: 'field-label', text: '3B\'de göster' }), all));
    el.groups.forEach((g, i) => {
      const row = h('div', { class: 'sym-el' },
        h('label', { class: 'check' }, h('input', { type: 'checkbox', 'data-sg': String(i), onchange: (e) => { for (const x of g.ids) if (e.target.checked) on.add(x); else on.delete(x); paint(); } }),
          h('span', { 'data-noi18n': true, text: g.ids.length > 1 ? `${g.ids.length} ${g.label}` : g.label })));
      if (g.ids.length > 1) row.append(h('span', { class: 'sym-chips', 'data-noi18n': true }, ...g.ids.map((id, k) => h('button', { type: 'button', 'data-sid': id, 'aria-label': `${g.label} ${k + 1}`, 'aria-pressed': 'false', text: String(k + 1), onclick: () => { if (on.has(id)) on.delete(id); else on.add(id); paint(); } }))));
      box.append(row);
    });
    if (el.linear) box.append(h('p', { class: 'pa-note', text: 'Doğrusal molekülde ana eksenden geçen sonsuz sayıda düzlem vardır; çizilmez.' }));
    paint();
    return el;
  }

  M3D.SymElements = { elements, scene, panel, quad, polygon };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.SymElements;
})(typeof window !== 'undefined' ? window : globalThis);
