/*
 * Sağ paneldeki çözümleme kartları: "Sterik çözümleme" (js/steric.js) ve "Halkalar, düzlemler, çokyüzlüler" (js/shape.js).
 * Kart açıkken seçim ya da yapı değiştikçe yenilenir; şekiller viewer.setExtra ile sahneye konur, kart kapanınca kalkar.
 *
 *   M3D.ShapeCards.create({ viewer, current, selection, toast, values(liste), sheet({origin, name, head, rows}), savePNG(canvas, ad) })
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const nf = (x, d = 2) => (Number.isFinite(x) ? x.toLocaleString(M3D.I18N && M3D.I18N.lang === 'en' ? 'en' : 'tr', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−') : '—');
  const SUBS = '₀₁₂₃₄₅₆₇₈₉';
  const pt = (p) => ({ x: p[0], y: p[1], z: p[2] });
  const add = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
  // Tek renkli sıralı dizi (açık → koyu): metale yakın yüzey koyu
  const RAMP = ['#cce3fd', '#b6d5f8', '#9dc8f7', '#84b9f3', '#6aabf1', '#519ced', '#338ced', '#257de0', '#2370cd', '#1b64be', '#1757ac', '#0f4a96', '#0e3d7e'];
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const RGB = RAMP.map(hex);

  function h(tag, attrs, ...kids) {
    const n = root.document.createElement(tag);
    for (const [k, x] of Object.entries(attrs || {})) {
      if (k === 'text') n.textContent = x;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), x);
      else if (k === 'checked' || k === 'disabled' || k === 'value') n[k] = x;
      else if (x !== false && x != null) n.setAttribute(k, x === true ? '' : x);
    }
    n.append(...kids.flat().filter((x) => x != null && x !== false));
    return n;
  }

  function create(o) {
    const { viewer } = o;
    const doc = root.document;
    const St = M3D.Steric;
    const Sh = M3D.Shape;
    const S = { mode: 'metal', center: null, ligand: 'all', dist: null, R: 3.5, k: 1.17, H: false, sphere: true, cone: false }; // sterik kart
    const G = { rings: new Set(), planes: [], poly: null, max: 0, drawPoly: null }; // şekil kartı; drawPoly null: metal varsa çizilir
    let A = []; // {el, x, y, z}
    let nb = [];
    let ext = null; // kristal: A + komşu hücrelerdeki atomlar (yalnız çokyüzlü için)
    let macro = false;
    let sig = '';

    const name = (i) => { if (i >= A.length) return `${ext.atoms[i - A.length].el}′`; const a = viewer.atoms[i]; if (!a) return ''; return macro ? `${(a.atom || a.elem || '').trim()} ${(a.resn || '').trim()}${a.resi ?? ''}${a.chain ? `:${a.chain}` : ''}` : `${A[i].el}${i + 1}`; };
    const formula = (ids) => {
      const n = {};
      for (const i of ids) n[A[i].el] = (n[A[i].el] || 0) + 1;
      const keys = Object.keys(n).sort((a, b) => (a === 'C' ? -2 : b === 'C' ? 2 : a === 'H' ? -1 : b === 'H' ? 1 : a < b ? -1 : 1));
      return keys.map((k) => k + (n[k] > 1 ? String(n[k]).replace(/\d/g, (d) => SUBS[d]) : '')).join('');
    };
    /** Sahnedeki yapı okunur; yapı gerçekten değiştiyse seçimler sıfırlanır. */
    function read() {
      const cur = o.current();
      const list = cur && viewer.model ? viewer.atoms : [];
      macro = !!(cur && cur.info && cur.info.isMacro);
      A = list.map((a) => ({ el: norm(a.elem), x: a.x, y: a.y, z: a.z }));
      const next = `${A.length}|${A.slice(0, 40).map((a) => a.el).join('')}|${cur ? cur.key || '' : ''}`;
      if (next !== sig) {
        sig = next;
        Object.assign(S, { center: null, ligand: 'all', dist: null });
        G.rings.clear(); G.planes = []; G.poly = null; G.max = 0; G.drawPoly = null; ext = null;
      }
      nb = list.map((a, i) => (a.bonds || []).filter((j) => j !== i && A[j]));
      // Bağ listesi metal bağlarını içermeyebilir (CIF, XYZ): metal komşuları uzaklıktan bulunur
      if (A.length <= 3000) A.forEach((a, i) => { if (!Sh.isMetal(a.el)) return; for (const x of Sh.neighbors(A, i)) { if (!nb[i].includes(x.j)) nb[i].push(x.j); if (!nb[x.j].includes(i)) nb[x.j].push(i); } });
    }
    const norm = (e) => { const t = String(e || '').trim(); return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase(); };
    const metals = () => A.map((a, i) => i).filter((i) => Sh.isMetal(A[i].el));

    /* ================= sterik ================= */
    const sBox = doc.querySelector('#steric-body');
    const sCard = doc.querySelector('#steric-card');
    let last = null; // son sonuç (tabloya ve haritaya)

    /** Donör atomun boş yönü: komşu bağların tersinin toplamı. */
    function freeDir(i) {
      const s = [0, 0, 0];
      const c = [A[i].x, A[i].y, A[i].z];
      for (const j of nb[i]) { const v = [A[j].x - c[0], A[j].y - c[1], A[j].z - c[2]]; const L = Math.hypot(...v) || 1; for (let k = 0; k < 3; k++) s[k] -= v[k] / L; }
      const L = Math.hypot(...s);
      if (L > 0.15) return s.map((x) => x / L);
      return nb[i].length > 1 ? Sh.plane(nb[i].map((j) => A[j])).normal : [0, 0, 1];
    }
    const DONOR = ['P', 'As', 'S', 'Se', 'N', 'O'];
    function donors() {
      const sel = o.selection().filter((i) => A[i] && A[i].el !== 'H');
      const out = [];
      for (const el of DONOR) A.forEach((a, i) => { if (a.el === el && nb[i].length < 4) out.push(i); });
      return [...new Set([...sel.slice(-1), ...out])].slice(0, 40);
    }
    function metalSetup() {
      const M = metals();
      const D = M.length ? o.selection().filter((i) => A[i] && A[i].el !== 'H' && !Sh.isMetal(A[i].el)).slice(-1) : donors();
      const opts = [...M.map((i) => [`m${i}`, name(i)]), ...D.map((i) => [`d${i}`, `${T('Sanal metal')} → ${name(i)}`])];
      if (!opts.length) return null;
      if (!opts.some(([v]) => v === S.center)) { S.center = opts[0][0]; S.ligand = 'all'; S.dist = null; }
      const i = Number(S.center.slice(1));
      if (S.center[0] === 'd') {
        const el = A[i].el;
        const d = S.dist || (el === 'P' || el === 'As' || el === 'S' || el === 'Se' ? 2.28 : 2.0);
        const u = freeDir(i);
        const p = add([A[i].x, A[i].y, A[i].z], u, d);
        const seen = new Set([i]);
        const q = [i];
        while (q.length) for (const j of nb[q.pop()]) if (!seen.has(j)) { seen.add(j); q.push(j); }
        return { opts, virtual: true, donor: i, d, apex: p, axis: u.map((x) => -x), ids: [...seen], donors: [i], ligs: [] };
      }
      const c = [A[i].x, A[i].y, A[i].z];
      // Ligandlar: metal çıkarılınca kalan parçalar (başka metaller sınırdır)
      const ligs = [];
      const used = new Set(M);
      for (const j of nb[i]) {
        if (used.has(j)) { const l = ligs.find((x) => x.ids.includes(j)); if (l) l.donors.push(j); continue; }
        const ids = [j];
        used.add(j);
        for (let t = 0; t < ids.length; t++) for (const x of nb[ids[t]]) if (!used.has(x)) { used.add(x); ids.push(x); }
        ligs.push({ ids, donors: [j] });
      }
      if (S.ligand !== 'all' && !ligs[Number(S.ligand)]) S.ligand = 'all';
      const pick = S.ligand === 'all' ? null : ligs[Number(S.ligand)];
      const ids = pick ? pick.ids : ligs.flatMap((l) => l.ids);
      const don = pick ? pick.donors : ligs.flatMap((l) => l.donors);
      let s = [0, 0, 0];
      for (const j of don) { const v = [A[j].x - c[0], A[j].y - c[1], A[j].z - c[2]]; const L = Math.hypot(...v) || 1; s = add(s, v, 1 / L); }
      if (Math.hypot(...s) < 0.2 && don.length) s = [A[don[0]].x - c[0], A[don[0]].y - c[1], A[don[0]].z - c[2]];
      const L = Math.hypot(...s) || 1;
      return { opts, virtual: false, metal: i, apex: c, axis: s.map((x) => x / L), ids, donors: don, ligs, d: don.length === 1 ? Math.hypot(A[don[0]].x - c[0], A[don[0]].y - c[1], A[don[0]].z - c[2]) : null };
    }

    /** Sterik harita: yükseklik 0,5 Å'lık basamaklarla boyanır; basamak sınırları eş yükselti çizgisidir. */
    const STEP = 0.5;
    function drawMap(cv, b, size) {
      const m = b.map;
      const px = Math.round(size * 2);
      cv.width = px; cv.height = px;
      cv.style.width = `${size}px`; cv.style.height = `${size}px`;
      const g = cv.getContext('2d');
      const img = g.createImageData(px, px);
      const n2 = (m.n - 1) / 2;
      const span = Math.max(1, Math.round((2 * m.R) / STEP));
      const at = (ix, iy) => (ix < 0 || iy < 0 || ix >= m.n || iy >= m.n ? NaN : m.values[iy * m.n + ix]);
      const level = new Int16Array(px * px).fill(-2);
      for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
        const fx = ((x + 0.5) / px) * 2 - 1;
        const fy = 1 - ((y + 0.5) / px) * 2;
        if (fx * fx + fy * fy > 1) continue;
        const gx = (fx * m.R) / m.h + n2;
        const gy = (fy * m.R) / m.h + n2;
        const x0 = Math.floor(gx); const y0 = Math.floor(gy);
        let s = 0; let w = 0;
        for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const v = at(x0 + i, y0 + j); if (Number.isNaN(v)) continue; const q = (i ? gx - x0 : 1 - gx + x0) * (j ? gy - y0 : 1 - gy + y0); s += q * v; w += q; }
        level[y * px + x] = w < 0.5 ? -1 : Math.min(span - 1, Math.max(0, Math.floor((s / w + m.R) / STEP)));
      }
      for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
        const L = level[y * px + x];
        if (L === -2) continue;
        const k = (y * px + x) * 4;
        const edge = (x + 1 < px && level[y * px + x + 1] !== L && level[y * px + x + 1] !== -2) || (y + 1 < px && level[(y + 1) * px + x] !== L && level[(y + 1) * px + x] !== -2);
        const c = L < 0 ? [246, 248, 251] : colorAt(L / Math.max(1, span - 1));
        for (let t = 0; t < 3; t++) img.data[k + t] = edge ? c[t] * 0.55 + 255 * 0.45 : c[t];
        img.data[k + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      g.strokeStyle = '#64748b'; g.lineWidth = 2;
      g.beginPath(); g.arc(px / 2, px / 2, px / 2 - 1.5, 0, 2 * Math.PI); g.stroke();
      g.strokeStyle = 'rgba(71, 85, 105, .55)'; g.lineWidth = 1.5; g.setLineDash([6, 5]);
      g.beginPath(); g.moveTo(px / 2, 0); g.lineTo(px / 2, px); g.moveTo(0, px / 2); g.lineTo(px, px / 2); g.stroke(); g.setLineDash([]);
      // Çeyrek yüzdeleri kenarda
      g.font = `600 ${Math.round(px * 0.045)}px "IBM Plex Sans", sans-serif`;
      const spot = { KD: [0.985, 0.045, 'right'], KB: [0.015, 0.045, 'left'], GB: [0.015, 0.985, 'left'], GD: [0.985, 0.985, 'right'] };
      g.fillStyle = '#334155';
      for (const q of b.quadrants) { const [x, y, al] = spot[q.name]; g.textAlign = al; g.fillText(`%${nf(q.percent, 0)}`, x * px, y * px); }
      return cv;
    }
    function colorAt(f) {
      const t = Math.max(0, Math.min(1, f)) * (RGB.length - 1);
      const i = Math.min(RGB.length - 2, Math.floor(t));
      return RGB[i].map((c, k) => c + (RGB[i + 1][k] - c) * (t - i));
    }

    function sceneMetal(m, b, cone) {
      const labels = [];
      return {
        labels,
        draw(v, keep) {
          if (S.sphere) keep(v.addSphere({ center: pt(m.apex), radius: S.R, color: '#14b8a6', opacity: 0.22, quality: 3 }));
          if (m.virtual) { keep(v.addSphere({ center: pt(m.apex), radius: 0.28, color: '#94a3b8' })); labels.push({ text: 'M', at: pt(add(m.apex, m.axis, -0.55)), color: '#475569' }); }
          if (S.cone && cone && cone.angle < 359) {
            const a = (cone.angle * Math.PI) / 360;
            const [e1, e2] = St.frame(cone.axis);
            const L = Math.max(4, ...m.ids.map((i) => Math.hypot(A[i].x - m.apex[0], A[i].y - m.apex[1], A[i].z - m.apex[2]) + 0.6));
            const N = 60;
            const P = [pt(m.apex)];
            const Q = [];
            const nrm = [pt(cone.axis.map((x) => -x))];
            for (let k = 0; k < N; k++) {
              const f = (2 * Math.PI * k) / N;
              const r = [0, 1, 2].map((t) => e1[t] * Math.cos(f) + e2[t] * Math.sin(f));
              P.push(pt([0, 1, 2].map((t) => m.apex[t] + L * (cone.axis[t] * Math.cos(a) + r[t] * Math.sin(a)))));
              nrm.push(pt([0, 1, 2].map((t) => r[t] * Math.cos(a) - cone.axis[t] * Math.sin(a))));
              Q.push(0, 1 + k, 1 + ((k + 1) % N), 0, 1 + ((k + 1) % N), 1 + k);
            }
            keep(v.addCustom({ vertexArr: P, normalArr: nrm, faceArr: Q, color: '#d97706', opacity: 0.28 }));
          }
        },
      };
    }

    function renderMetal(box) {
      const m = metalSetup();
      if (!m) {
        viewer.setExtra('steric', null);
        last = null;
        box.append(h('p', { class: 'pa-note', text: 'Metal ya da donör atom (P, N, S, O) bulunamadı. Metalin bağlanacağı atomu sahnede seçin.' }));
        return;
      }
      const sel = (label, list, value, on, id) => h('label', { class: 'pa-field' }, label, h('select', { id, onchange: (e) => { on(e.target.value); renderSteric(); } }, list.map(([v, t]) => { const x = h('option', { value: v, text: t, 'data-noi18n': true }); x.selected = v === value; return x; })));
      const num = (label, value, min, max, step, on, id) => h('label', { class: 'pa-field' }, label, h('input', { type: 'number', id, min, max, step, value: String(value), onchange: (e) => { const x = Number(e.target.value); if (Number.isFinite(x) && x >= min && x <= max) on(x); renderSteric(); } }));
      box.append(h('div', { class: 'mini-grid' },
        sel('Merkez', m.opts, S.center, (v) => { S.center = v; S.ligand = 'all'; S.dist = null; }, 'steric-center'),
        m.virtual ? num('Metal–donör uzaklığı (Å)', m.d, 1, 4, 0.01, (x) => { S.dist = x; }, 'steric-dist')
          : sel('Ligand', [['all', T('Bütün ligandlar')], ...m.ligs.map((l, k) => [String(k), `${l.donors.map(name).join(', ')} · ${formula(l.ids)}`])], S.ligand, (v) => { S.ligand = v; }, 'steric-lig'),
        num('Küre yarıçapı (Å)', S.R, 2, 8, 0.1, (x) => { S.R = x; }, 'steric-r'),
        num('Yarıçap çarpanı', S.k, 0.8, 1.5, 0.01, (x) => { S.k = x; }, 'steric-k')),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'steric-h', checked: S.H, onchange: (e) => { S.H = e.target.checked; renderSteric(); } }), ' Hidrojenleri hacme kat'));
      const atoms = m.ids.map((i) => A[i]);
      const b = St.buriedVolume({ atoms, center: m.apex, axis: m.axis, radius: S.R, scale: S.k, hydrogens: S.H, mesh: 0.06 });
      const single = m.donors.length === 1;
      const cone = St.coneAngle({ atoms, apex: m.apex });
      const solid = St.solidAngle({ atoms, apex: m.apex });
      let tol = null;
      if (single) {
        const don = m.donors[0];
        const groups = nb[don].filter((j) => j !== m.metal).map((j) => St.fragment(nb.map((L) => L.filter((x) => x !== m.metal)), don, j));
        if (groups.length > 1 && groups.every(Boolean)) tol = St.tolman({ groups: groups.map((g) => g.map((i) => A[i])), apex: m.apex, axis: m.axis });
      }
      const label = m.virtual ? `${name(m.donor)} (M–${A[m.donor].el} ${nf(m.d, 2)} Å)` : `${name(m.metal)}${S.ligand === 'all' ? '' : ` ← ${m.donors.map(name).join(', ')}`}`;
      last = { b, label, values: [[`${T('Gömülü hacim')} (%)`, b.percent], [`${T('Tam koni açısı')} (°)`, cone ? cone.angle : null], [`${T('Tolman koni açısı')} (°)`, tol ? tol.angle : null], [`${T('Katı açı')} (sr)`, solid ? solid.sr : null], [T('Sterik merkez'), label]] };
      const row = (k, v, title) => h('tr', { title }, h('td', { text: k }), h('td', { class: 'num', text: v }));
      box.append(h('table', { class: 'shape-table', id: 'steric-out' }, h('tbody', {},
        row('Gömülü hacim', `%${nf(b.percent, 1)}`, 'Metal çevresindeki kürenin ligandla dolu yüzdesi'),
        row('Boş hacim', `${nf(b.free, 1)} Å³`),
        cone && row('Tam koni açısı', `${nf(cone.angle, 1)}°`, 'Metalden bakınca bütün atom kürelerini saran en küçük koni'),
        tol && row('Tolman koni açısı', `${nf(tol.angle, 1)}°`, 'Sübstitüent yarı açılarının ortalamasının iki katı'),
        solid && row('Katı açı', `${nf(solid.sr, 2)} sr · %${nf(solid.percent, 1)}`, 'Metalin gördüğü kürenin ligandla örtülen bölümü'))));
      const tip = h('div', { class: 'steric-tip', 'data-noi18n': true, text: ' ' });
      const cv = h('canvas', { id: 'steric-map', role: 'img', 'aria-label': `${T('Sterik harita')}: %${nf(b.percent, 1)}` });
      drawMap(cv, b, 232);
      cv.addEventListener('mousemove', (e) => {
        const r = cv.getBoundingClientRect();
        const x = (((e.clientX - r.left) / r.width) * 2 - 1) * S.R;
        const y = (1 - ((e.clientY - r.top) / r.height) * 2) * S.R;
        const n2 = (b.map.n - 1) / 2;
        const v = Math.hypot(x, y) <= S.R ? b.map.values[(Math.round(y / b.map.h) + n2) * b.map.n + Math.round(x / b.map.h) + n2] : NaN;
        tip.textContent = Number.isNaN(v) ? ' ' : `x ${nf(x, 1)} · y ${nf(y, 1)} · ${T('yükseklik')} ${nf(v, 2)} Å`;
      });
      cv.addEventListener('mouseleave', () => { tip.textContent = ' '; });
      const bar = h('div', { class: 'steric-bar', 'aria-hidden': 'true', 'data-noi18n': true }, h('i', { style: `background: linear-gradient(to top, ${RAMP.join(', ')})` }), h('span', { text: `+${nf(S.R, 1)}` }), h('span', { text: '0' }), h('span', { text: `−${nf(S.R, 1)} Å` }));
      box.append(h('div', { class: 'steric-map' }, cv, bar), tip, h('p', { class: 'pa-note', text: 'Harita metalden liganda bakar; koyu bölgeler metale daha yakındır.' }));
      const chk = (key, text) => h('label', { class: 'check' }, h('input', { type: 'checkbox', id: `steric-${key}`, checked: S[key], onchange: (e) => { S[key] = e.target.checked; viewer.setExtra('steric', sceneMetal(m, b, cone)); } }), ` ${text}`);
      box.append(chk('sphere', T('Küreyi 3B\'de göster')), cone && chk('cone', T('Koniyi 3B\'de göster')),
        h('div', { class: 'build-row wrap' }, h('button', { type: 'button', class: 'btn ghost small', id: 'steric-save', text: 'Tabloya kaydet', onclick: () => o.values(last.values) }),
          h('button', { type: 'button', class: 'btn ghost small', id: 'steric-png', text: 'Haritayı kaydet', onclick: () => { const c = doc.createElement('canvas'); drawMap(c, b, 600); o.savePNG(c, T('sterik-harita')); } })));
      viewer.setExtra('steric', sceneMetal(m, b, cone));
    }

    function renderSub(box) {
      const sel = o.selection().filter((i) => A[i]);
      const [i, j] = sel.length === 2 ? sel : [];
      const hint = (t) => { viewer.setExtra('steric', null); last = null; box.append(h('p', { class: 'pa-note', id: 'steric-hint', text: t })); };
      if (sel.length !== 2) { hint('Sahnede iki atom seçin: önce sübstitüentin bağlandığı atom (ör. H ya da halka karbonu), sonra sübstitüentin ilk atomu. Seçim için şeritteki dikdörtgenle seç aracı ya da Düzenle kipi kullanılır.'); return; }
      if (!nb[i].includes(j)) { hint('Seçilen iki atom birbirine bağlı değil.'); return; }
      const ids = St.fragment(nb, i, j);
      if (!ids) { hint('Bu bağ bir halkanın içinde; sübstitüent ayrılamıyor.'); return; }
      const r = St.sterimol({ atoms: ids.map((x) => A[x]), from: A[i], to: A[j] });
      const label = `${name(i)} → ${name(j)} (${formula(ids)})`;
      last = { label, values: [['Sterimol L (Å)', r.L], ['Sterimol B1 (Å)', r.B1], ['Sterimol B5 (Å)', r.B5], [T('Sübstitüent'), label]] };
      const row = (k, v, t) => h('tr', { title: t }, h('td', { text: k, 'data-noi18n': true }), h('td', { class: 'num', text: v }));
      box.append(h('div', { class: 'build-row' }, h('b', { text: label, 'data-noi18n': true }), h('button', { type: 'button', class: 'btn ghost small', id: 'steric-swap', text: 'Yönü çevir', onclick: () => { M3D.BuilderUI.select([j, i]); } })),
        h('table', { class: 'shape-table', id: 'steric-out' }, h('tbody', {},
          row('L', `${nf(r.L, 2)} Å`, T('Bağ ekseni boyunca uzunluk (0,40 Å düzeltme içinde)')), row('B1', `${nf(r.B1, 2)} Å`, T('Eksene dik en küçük genişlik')), row('B5', `${nf(r.B5, 2)} Å`, T('Eksene dik en büyük genişlik')))),
        h('div', { class: 'build-row' }, h('button', { type: 'button', class: 'btn ghost small', id: 'steric-save', text: 'Tabloya kaydet', onclick: () => o.values(last.values) })));
      const arrows = [['L', r.origin, r.axis, r.Lraw, '#2563eb'], ['B1', add(r.origin, r.axis, r.at1), r.u1, r.B1, '#d97706'], ['B5', add(r.origin, r.axis, r.at5), r.u5, r.B5, '#0f766e']];
      viewer.setExtra('steric', {
        labels: arrows.map(([t, p, d, L, color]) => ({ text: t, at: pt(add(p, d, L + 0.25)), color })),
        draw(v, keep) { for (const [, p, d, L, color] of arrows) keep(v.addArrow({ start: pt(p), end: pt(add(p, d, L)), radius: 0.06, mid: 0.85, color })); },
      });
    }

    function renderSteric() {
      if (!sCard) return;
      if (!sCard.open) { viewer.setExtra('steric', null); return; }
      read();
      const focus = doc.activeElement && sBox.contains(doc.activeElement) ? doc.activeElement.id : '';
      sBox.textContent = '';
      if (!A.length) { sBox.append(h('p', { class: 'pa-note', text: 'Önce bir molekül açın.' })); return; }
      const seg = h('div', { class: 'seg-grid', role: 'group' }, [['metal', 'Metal çevresi'], ['sub', 'Sübstitüent (Sterimol)']].map(([v, t]) => h('button', { type: 'button', id: `steric-${v}`, 'aria-pressed': String(S.mode === v), text: t, onclick: () => { S.mode = v; renderSteric(); } })));
      sBox.append(seg);
      if (S.mode === 'metal') renderMetal(sBox); else renderSub(sBox);
      const f = focus && doc.getElementById(focus);
      if (f) f.focus();
    }

    /* ================= halkalar, düzlemler, çokyüzlüler ================= */
    const gBox = doc.querySelector('#shape-body');
    const gCard = doc.querySelector('#shape-card');
    const PLANE_COLORS = ['#2563eb', '#d97706', '#0f766e', '#be185d', '#6d28d9', '#475569'];
    const POLY_COLORS = ['#d97706', '#0f766e', '#be185d', '#6d28d9', '#2563eb', '#475569'];
    let ringList = [];
    let ringSig = '';

    function ringRows() {
      // Büyük yapılarda yalnız küçük moleküllerin (ligand) halkaları
      const keep = macro ? new Set(viewer.atoms.map((a, i) => i).filter((i) => viewer.atoms[i].hetflag)) : null;
      const s = `${sig}|${nb.reduce((n, L) => n + L.length, 0)}`;
      if (s !== ringSig) { ringSig = s; ringList = A.length > 60000 ? [] : Sh.rings(nb.map((L, i) => (Sh.isMetal(A[i].el) || (keep && !keep.has(i)) ? [] : L.filter((j) => !Sh.isMetal(A[j].el) && (!keep || keep.has(j))))), { max: 12, limit: 60 }); }
      return ringList.map((ids, k) => {
        const P = ids.map((i) => A[i]);
        return { key: `r${k}`, ids, plane: Sh.plane(P), puck: Sh.puckering(P) };
      });
    }
    const PLANE_MAX = 6;
    function activePlanes(rows) {
      const out = rows.filter((r) => G.rings.has(r.key)).map((r) => ({ key: r.key, label: `${T('Halka')} ${Number(r.key.slice(1)) + 1}`, ids: r.ids, plane: r.plane }));
      G.planes.forEach((ids, k) => { if (ids.every((i) => A[i])) out.push({ key: `p${k}`, label: `${T('Düzlem')} ${k + 1}`, ids, plane: Sh.plane(ids.map((i) => A[i])) }); });
      return out.slice(0, PLANE_MAX);
    }
    const polyOn = () => (G.drawPoly == null ? metals().length > 0 || !!(o.crystal && o.crystal()) : G.drawPoly);
    /** Kristalde merkezlerin komşu hücrelerdeki komşuları da sayılır: sahnedeki atomların kutusundan 4,5 Å taşan kopyalar. */
    function around() {
      const cr = o.crystal && o.crystal();
      if (!cr) return A;
      if (!ext) {
        const L = cr.c.lattice;
        const lo = ['x', 'y', 'z'].map((k) => Math.min(...A.map((a) => a[k])) - 4.5);
        const hi = ['x', 'y', 'z'].map((k) => Math.max(...A.map((a) => a[k])) + 4.5);
        const cell = M3D.Crystal.cart(cr.c).map((a) => ({ el: a[0], x: a[1], y: a[2], z: a[3] }));
        const seen = new Set(A.map((a) => `${a.x.toFixed(1)},${a.y.toFixed(1)},${a.z.toFixed(1)}`));
        const near = (p) => { for (const i of [-0.05, 0, 0.05]) for (const j of [-0.05, 0, 0.05]) for (const k of [-0.05, 0, 0.05]) if (seen.has(`${(p[0] + i).toFixed(1)},${(p[1] + j).toFixed(1)},${(p[2] + k).toFixed(1)}`)) return true; return false; };
        ext = { atoms: [] };
        const n = L.map((v) => Math.min(6, Math.ceil(5 / Math.hypot(...v)) + 2));
        for (let i = -n[0]; i <= n[0]; i++) for (let j = -n[1]; j <= n[1]; j++) for (let k = -n[2]; k <= n[2]; k++) {
          const t = [0, 1, 2].map((q) => i * L[0][q] + j * L[1][q] + k * L[2][q]);
          cell.forEach((a) => {
            const p = [a.x + t[0], a.y + t[1], a.z + t[2]];
            if (p.some((x, q) => x < lo[q] || x > hi[q]) || near(p)) return;
            seen.add(p.map((x) => x.toFixed(1)).join());
            ext.atoms.push({ el: a.el, x: p[0], y: p[1], z: p[2] });
          });
        }
      }
      return A.concat(ext.atoms);
    }
    function centers() {
      const M = metals();
      const all = !M.length && o.crystal && o.crystal() ? around() : null; // kristalde komşular öteki hücrelerde de olabilir
      const list = M.length ? M : A.length > 400 ? [] : A.map((_, i) => i).filter((i) => A[i].el !== 'H' && (all ? Sh.neighbors(all, i).length : nb[i].length) >= 4);
      return list.slice(0, 400);
    }
    let polys = [];
    function shapeScene(planes) {
      const labels = [];
      return {
        labels,
        draw(v, keep) {
          planes.forEach((p, k) => {
            const color = PLANE_COLORS[k];
            const c = p.plane.center;
            for (const s of M3D.SymElements.quad(v, c, p.plane.normal, p.plane.radius + 0.5, color, 0.24)) keep(s);
            keep(v.addSphere({ center: pt(c), radius: 0.12, color }));
            keep(v.addArrow({ start: pt(c), end: pt(add(c, p.plane.normal, 1.6)), radius: 0.045, mid: 0.8, color }));
            labels.push({ text: p.label, at: pt(add(c, p.plane.normal, 1.95)), color });
          });
          if (planes.length === 2) keep(v.addCylinder({ start: pt(planes[0].plane.center), end: pt(planes[1].plane.center), radius: 0.04, color: '#475569', dashed: true, dashLength: 0.2, gapLength: 0.15, fromCap: 1, toCap: 1 }));
          if (polyOn()) {
            for (const c of polys) {
              const o0 = [A[c.center].x, A[c.center].y, A[c.center].z];
              const P = c.neighbors.map((n) => pt(add(o0, n.v, 1)));
              const color = polyColor(A[c.center].el);
              const edges = new Set();
              for (const f of c.faces) {
                keep(M3D.SymElements.polygon(v, f.ids.map((i) => P[i]), f.normal, color, 0.5));
                f.ids.forEach((a, t) => { const b = f.ids[(t + 1) % f.ids.length]; const key = a < b ? `${a}-${b}` : `${b}-${a}`; if (!edges.has(key)) { edges.add(key); keep(v.addCylinder({ start: P[a], end: P[b], radius: 0.03, color, fromCap: 1, toCap: 1 })); } });
              }
            }
          }
        },
      };
    }
    const polyColor = (el) => { const L = [...new Set(centers().map((i) => A[i].el))]; return POLY_COLORS[Math.max(0, L.indexOf(el)) % POLY_COLORS.length]; };

    function renderShape() {
      if (!gCard) return;
      if (!gCard.open) { viewer.setExtra('shape', null); return; }
      read();
      gBox.textContent = '';
      if (!A.length) { gBox.append(h('p', { class: 'pa-note', text: 'Önce bir molekül açın.' })); return; }
      const rows = ringRows();
      const planes = activePlanes(rows);
      const used = planes.length >= PLANE_MAX;

      // Halkalar
      gBox.append(h('div', { class: 'build-label', text: 'Halkalar' }));
      if (!rows.length) gBox.append(h('p', { class: 'pa-note', text: macro ? 'Ligandlarda halka yok.' : 'Bu yapıda halka yok.' }));
      else {
        const body = h('tbody');
        rows.forEach((r, k) => {
          const p = r.puck;
          const nm = p ? p.name + (p.flap >= 0 ? ` (${name(r.ids[p.flap])})` : '') : 'Düzlemsel';
          const tip = [r.ids.map(name).join(', '), `${T('düzlemden sapma')} ${nf(r.plane.rms, 3)} Å`, p && p.theta != null ? `θ = ${nf(p.theta, 1)}°` : '', p && p.phi[2] != null && p.Q >= 0.1 ? `φ₂ = ${nf(p.phi[2], 1)}°` : ''].filter(Boolean).join(' · ');
          body.append(h('tr', { title: tip, 'data-ring': String(k) },
            h('td', {}, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: G.rings.has(r.key), disabled: used && !G.rings.has(r.key), onchange: (e) => { if (e.target.checked) G.rings.add(r.key); else G.rings.delete(r.key); renderShape(); } }), h('span', { 'data-noi18n': true, text: ` ${T('Halka')} ${k + 1} · ${formula(r.ids)}` }))),
            h('td', {}, h('span', { text: p ? p.name : 'Düzlemsel' }), p && p.flap >= 0 ? h('span', { 'data-noi18n': true, text: ` (${name(r.ids[p.flap])})` }) : null),
            h('td', { class: 'num', text: p ? nf(p.Q, 2) : nf(0, 2) })));
          r.label = nm;
        });
        gBox.append(h('div', { class: 'shape-scroll' }, h('table', { class: 'shape-table', id: 'ring-table' }, h('thead', {}, h('tr', {}, h('th', { text: 'Halka' }), h('th', { text: 'Biçim' }), h('th', { class: 'num', text: 'Q (Å)', title: 'Toplam büzülme genliği' }))), body)));
      }
      // Seçimden düzlem
      const sel = o.selection().filter((i) => A[i]);
      gBox.append(h('div', { class: 'build-row wrap' },
        h('button', { type: 'button', class: 'btn ghost small', id: 'plane-add', disabled: sel.length < 3 || used, text: 'Seçili atomlardan düzlem', title: 'En az üç atom seçin', onclick: () => { G.planes.push(sel.slice()); renderShape(); } }),
        rows.length ? h('button', { type: 'button', class: 'btn ghost small', id: 'ring-save', text: 'Tabloya kaydet', onclick: () => o.sheet({ origin: `ring|${sig}`, name: T('Halkalar'), head: [T('Halka'), T('Atomlar'), T('Biçim'), 'Q (Å)', 'θ (°)', 'φ₂ (°)', `${T('Düzlemden sapma')} (Å)`], rows: rows.map((r, k) => [k + 1, r.ids.map(name).join(' '), T(r.puck ? r.puck.name : 'Düzlemsel'), r.puck ? r.puck.Q : 0, r.puck && r.puck.theta != null ? r.puck.theta : '', r.puck && r.puck.phi[2] != null ? r.puck.phi[2] : '', r.plane.rms]) }) }) : null));
      G.planes.forEach((ids, k) => {
        const p = planes.find((x) => x.key === `p${k}`);
        if (!p) return;
        gBox.append(h('div', { class: 'build-row' }, h('span', { class: 'plane-line', 'data-noi18n': true, title: ids.map(name).join(', '), text: `${p.label}: ${ids.slice(0, 4).map(name).join(', ')}${ids.length > 4 ? '…' : ''} · ${T('sapma')} ${nf(p.plane.rms, 3)} Å` }),
          h('button', { type: 'button', class: 'icon-btn small', title: 'Düzlemi sil', 'aria-label': 'Düzlemi sil', text: '✕', onclick: () => { G.planes.splice(k, 1); renderShape(); } })));
      });
      if (planes.length > 1) {
        const body = h('tbody', { 'data-noi18n': true });
        for (let i = 0; i < planes.length; i++) for (let j = i + 1; j < planes.length; j++) {
          const q = Sh.planePair(planes[i].plane, planes[j].plane);
          body.append(h('tr', { title: [`${T('kayma')} ${nf(q.slip, 2)} Å`, T(q.kind)].filter(Boolean).join(' · ') }, h('td', { text: `${planes[i].label} – ${planes[j].label}` }), h('td', { class: 'num', text: nf(q.angle, 1) }), h('td', { class: 'num', text: nf(q.dist, 2) }), h('td', { class: 'num', text: nf(q.height, 2) })));
          if (q.kind) body.append(h('tr', { class: 'sub' }, h('td', { colspan: '4', text: T(q.kind) })));
        }
        gBox.append(h('table', { class: 'shape-table', id: 'plane-table' }, h('thead', {}, h('tr', {}, h('th', { text: 'Çift' }), h('th', { class: 'num', text: 'Açı (°)' }), h('th', { class: 'num', text: 'Merkez (Å)', title: 'Merkezler arası uzaklık' }), h('th', { class: 'num', text: 'Dik (Å)', title: 'Düzlemler arası dik uzaklık' }))), body));
      }

      // Çokyüzlüler
      const C = centers();
      polys = [];
      gBox.append(h('div', { class: 'build-label shape-gap', text: 'Eşgüdüm çokyüzlüsü' }));
      if (!C.length) gBox.append(h('p', { class: 'pa-note', text: 'En az dört komşusu olan atom yok.' }));
      else {
        const els = [...new Set(C.map((i) => A[i].el))];
        const many = els.filter((e) => C.filter((i) => A[i].el === e).length > 1);
        const opts = [...many.map((e) => [`el:${e}`, `${T('Bütün')} ${e} (${C.filter((i) => A[i].el === e).length})`]), ...C.slice(0, 120).map((i) => [`at:${i}`, name(i)])];
        if (!opts.some(([v]) => v === G.poly)) G.poly = opts[0][0];
        const ids = G.poly.startsWith('el:') ? C.filter((i) => A[i].el === G.poly.slice(3)) : [Number(G.poly.slice(3))];
        const all = around();
        let list = ids.map((i) => Sh.coordination(all, i, { max: G.max })).filter((c) => c.cn > 1);
        // Kristal parçasının kenarındaki eksik çevreler: en sık görülen komşu sayısı esas alınır
        if (list.length > 1) { const n = {}; for (const c of list) n[c.cn] = (n[c.cn] || 0) + 1; const cn = Number(Object.keys(n).sort((a, b) => b * n[b] ** 0.5 - a * n[a] ** 0.5)[0]); list = list.filter((c) => c.cn === cn); }
        polys = list.filter((c) => c.faces.length).slice(0, 150);
        const avg = (f) => { const v = list.map(f).filter((x) => Number.isFinite(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : NaN; };
        const first = list[0];
        const lim = first ? Math.max(1.5, G.max || Math.ceil(first.maxd * 20 + 1) / 20) : 3;
        gBox.append(h('div', { class: 'mini-grid' },
          h('label', { class: 'pa-field' }, 'Merkez', h('select', { id: 'poly-center', onchange: (e) => { G.poly = e.target.value; G.max = 0; renderShape(); } }, opts.map(([v, t]) => { const x = h('option', { value: v, text: t, 'data-noi18n': true }); x.selected = v === G.poly; return x; }))),
          h('label', { class: 'pa-field' }, 'En uzak komşu (Å)', h('input', { type: 'number', id: 'poly-max', min: '1', max: '5', step: '0.05', value: lim.toFixed(2), onchange: (e) => { const x = Number(e.target.value); G.max = x >= 1 && x <= 5 ? x : 0; renderShape(); } }))),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'poly-draw', checked: polyOn(), onchange: (e) => { G.drawPoly = e.target.checked; renderShape(); } }), ' Çokyüzlüyü 3B\'de göster'));
        if (first) {
          const V = [
            ['Biçim', first.shape ? `${T(first.shape.name)}` : '—', first.shapes.map((s) => `${T(s.name)}: ${nf(s.rms, 1)}°`).join(' · ')],
            ['Komşu sayısı', `${first.cn}${list.length > 1 ? ` · ${list.length} ${T('atomda')}` : ''}`, first.neighbors.map((n) => `${name(n.j)} ${nf(n.d, 3)}`).join(' · ')],
            ['Ortalama uzunluk', `${nf(avg((c) => c.mean), 3)} Å`, `${nf(first.min, 3)} – ${nf(first.maxd, 3)} Å`],
            ['İdealden açı sapması', first.shape ? `${nf(avg((c) => c.shape && c.shape.rms), 1)}°` : null],
            ['Hacim', first.volume ? `${nf(avg((c) => c.volume), 2)} Å³` : null],
            ['τ₄ · τ₄′', first.tau4 != null ? `${nf(avg((c) => c.tau4), 3)} · ${nf(avg((c) => c.tau4p), 3)}` : null, '1: tetrahedral, 0: kare düzlem'],
            ['τ₅', first.tau5 != null ? nf(avg((c) => c.tau5), 3) : null, '1: üçgen çift piramit, 0: kare piramit'],
            ['Uzunluk bozulma indeksi', nf(avg((c) => c.distortion), 4)],
            ['Kuadratik uzama', first.elongation ? nf(avg((c) => c.elongation), 4) : null],
            ['Açı varyansı', first.variance != null ? `${nf(avg((c) => c.variance), 2)} (°)²` : null],
            ['Etkin komşu sayısı', nf(avg((c) => c.econ), 2)],
          ].filter((r) => r[1] != null);
          gBox.append(h('table', { class: 'shape-table', id: 'poly-table' }, h('tbody', {}, V.map(([k, v, t]) => h('tr', { title: t || null }, h('td', { text: k }), h('td', { class: 'num', 'data-noi18n': true, text: v }))))),
            h('div', { class: 'build-row' }, h('button', { type: 'button', class: 'btn ghost small', id: 'poly-save', text: 'Tabloya kaydet', onclick: () => o.sheet({
              origin: `poly|${sig}|${G.poly}`, name: `${T('Çokyüzlü')} ${G.poly.startsWith('el:') ? G.poly.slice(3) : name(ids[0])}`,
              head: ['Merkez', 'Biçim', 'Komşu sayısı', 'Ortalama uzunluk', 'İdealden açı sapması', 'Hacim', 'Uzunluk bozulma indeksi', 'Kuadratik uzama', 'Açı varyansı', 'Etkin komşu sayısı'].map(T).concat(['τ₄', 'τ₄′', 'τ₅']),
              rows: list.map((c) => [name(c.center), c.shape ? T(c.shape.name) : '', c.cn, c.mean, c.shape ? c.shape.rms : '', c.volume || '', c.distortion, c.elongation ?? '', c.variance ?? '', c.econ, c.tau4 ?? '', c.tau4p ?? '', c.tau5 ?? '']),
            }) })));
        } else gBox.append(h('p', { class: 'pa-note', text: 'Bu uzaklıkta komşu yok.' }));
      }
      viewer.setExtra('shape', planes.length || (polys.length && polyOn()) ? shapeScene(planes) : null);
    }

    const both = () => { if (sCard && sCard.open) renderSteric(); if (gCard && gCard.open) renderShape(); };
    if (sCard) sCard.addEventListener('toggle', renderSteric);
    if (gCard) gCard.addEventListener('toggle', renderShape);
    let q = 0;
    if (M3D.BuilderUI) M3D.BuilderUI.onChange(() => { if (!q) q = root.setTimeout(() => { q = 0; both(); }, 30); });
    return { refresh: both };
  }

  M3D.ShapeCards = { create };
})(typeof window !== 'undefined' ? window : globalThis);
