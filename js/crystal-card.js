/*
 * Sağ paneldeki "Kristal" kartı: birim hücre, süper hücre, ısıl elipsoitler, Miller düzlemleri ve toz kırınım deseni.
 * Kart yalnız CIF kristali açıkken görünür. Hesap: js/xrd.js, js/crystal.js. Şekiller viewer.setExtra ile çizilir ve
 * kart kapalıyken de durur.
 *
 *   M3D.CrystalCard.create({ viewer, crystal() → { key, cif, c } | null, toast, sheet, save(veri, ad, tür), openText(ad, metin), title() })
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const nf = (x, d = 2) => (Number.isFinite(x) ? x.toLocaleString(M3D.I18N && M3D.I18N.lang === 'en' ? 'en' : 'tr', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−') : '—');
  const COLORS = ['#2563eb', '#d97706', '#0f766e', '#be185d', '#6d28d9', '#475569'];
  const AXES = [['a', '#be123c'], ['b', '#0f766e'], ['c', '#2563eb']];
  const ELLIPSOID_MAX = 1500;
  const pt = (p) => ({ x: p[0], y: p[1], z: p[2] });
  const hklText = (h) => h.map((x) => (x < 0 ? `${Math.abs(x)}\u0305` : String(x))).join(h.some((x) => Math.abs(x) > 9) ? ' ' : '');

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

  /** Birim küre: enlem-boylam ağı (köşe yönleri ve üçgenler). */
  const BALL = (() => {
    const V = []; const F = [];
    const la = 10; const lo = 18;
    for (let i = 0; i <= la; i++) for (let j = 0; j < lo; j++) { const t = (Math.PI * i) / la; const f = (2 * Math.PI * j) / lo; V.push([Math.sin(t) * Math.cos(f), Math.sin(t) * Math.sin(f), Math.cos(t)]); }
    for (let i = 0; i < la; i++) for (let j = 0; j < lo; j++) { const a = i * lo + j; const b = i * lo + ((j + 1) % lo); F.push(a, a + lo, b, b, a + lo, b + lo); }
    return { V, F };
  })();

  function create(o) {
    const { viewer } = o;
    const doc = root.document;
    const K = M3D.Crystal;
    const X = M3D.Xrd;
    const card = doc.querySelector('#crystal-card');
    const box = doc.querySelector('#crystal-body');
    const S = { cell: true, ell: false, prob: 0.5, rep: null, planes: [], hkl: [1, 0, 0], reps: [1, 1, 1] };
    let cur = null; // { key, cif, c }
    let sites = null;

    const siteList = () => { if (!sites) { try { sites = X.sites(cur.cif); } catch { sites = []; } } return sites; };

    /* ---------- 3B ---------- */
    function drawCell() {
      if (!S.cell || !cur) { viewer.setExtra('cell', null); return; }
      const L = cur.c.lattice;
      const labels = AXES.map(([n, color], k) => { const v = L[k]; const l = Math.hypot(...v); return { text: n, at: pt(v.map((x) => x * (1 + 0.45 / l))), color }; });
      viewer.setExtra('cell', {
        labels,
        draw(v, keep) {
          for (const [a, b] of K.edges(L)) {
            const k = Math.hypot(...a) < 1e-9 ? L.findIndex((q) => Math.hypot(q[0] - b[0], q[1] - b[1], q[2] - b[2]) < 1e-6) : -1;
            keep(v.addCylinder({ start: pt(a), end: pt(b), radius: k >= 0 ? 0.045 : 0.025, color: k >= 0 ? AXES[k][1] : '#94a3b8', fromCap: 1, toCap: 1 }));
          }
        },
      });
    }
    /** Sahnedeki atomların hücredeki yeri: her atom için sites() satırı ya da null. */
    function match() {
      const I = inverse(cur.c.lattice);
      const by = new Map();
      siteList().forEach((s) => { const k = s.el; if (!by.has(k)) by.set(k, []); by.get(k).push(s); });
      return viewer.atoms.map((a) => {
        const f = [0, 1, 2].map((k) => a.x * I[0][k] + a.y * I[1][k] + a.z * I[2][k]);
        const el = M3D.CHEM ? M3D.CHEM.normElem(a.elem) : a.elem;
        return (by.get(el === 'D' ? 'H' : el) || []).find((s) => [0, 1, 2].every((k) => { const d = s.f[k] - f[k]; return Math.abs(d - Math.round(d)) < 0.012; })) || null;
      });
    }
    function inverse(L) { const R = X.recip(L); return [0, 1, 2].map((i) => [0, 1, 2].map((j) => R[j][i])); }
    let ellInfo = null;
    function drawEllipsoids() {
      ellInfo = null;
      const on = S.ell && cur && viewer.atoms.length <= ELLIPSOID_MAX;
      if (!on) {
        viewer.setExtra('ellipsoid', null);
        if (S.rep) { const r = S.rep; S.rep = null; o.rep(r); }
        return;
      }
      if (!S.rep) { S.rep = viewer.state.rep; o.rep('line'); }
      const m = match();
      const mesh = new Map(); // renk → ağ
      const ring = { v: [], n: [], f: [] };
      let aniso = 0; let iso = 0; let bad = 0;
      const stick = viewer.atoms.flatMap((a, i) => (a.bonds || []).filter((j) => j > i).map((j) => [i, j]));
      viewer.atoms.forEach((a, i) => {
        const s = m[i];
        if (!s || !s.U) return;
        const e = X.ellipsoid(s.U, S.prob);
        if (!e.ok) { bad++; return; }
        if (s.aniso) aniso++; else iso++;
        const color = M3D.elementColorHex(M3D.CHEM.normElem(a.elem));
        if (!mesh.has(color)) mesh.set(color, { v: [], n: [], f: [] });
        const q = mesh.get(color);
        const base = q.v.length;
        const [e1, e2, e3] = e.axes;
        const at = (d, k = 1) => pt([0, 1, 2].map((t) => [a.x, a.y, a.z][t] + k * (d[0] * e.r[0] * e1[t] + d[1] * e.r[1] * e2[t] + d[2] * e.r[2] * e3[t])));
        const nrm = (d) => { const w = [0, 1, 2].map((t) => (d[0] / e.r[0]) * e1[t] + (d[1] / e.r[1]) * e2[t] + (d[2] / e.r[2]) * e3[t]); const l = Math.hypot(...w) || 1; return pt(w.map((x) => x / l)); };
        for (const d of BALL.V) { q.v.push(at(d)); q.n.push(nrm(d)); }
        const hand = e1[0] * (e2[1] * e3[2] - e2[2] * e3[1]) - e1[1] * (e2[0] * e3[2] - e2[2] * e3[0]) + e1[2] * (e2[0] * e3[1] - e2[1] * e3[0]) > 0;
        for (let t = 0; t < BALL.F.length; t += 3) { const [x, y, z] = BALL.F.slice(t, t + 3); q.f.push(base + x, base + (hand ? y : z), base + (hand ? z : y)); }
        // Asal düzlemlerin çemberleri: ince koyu şerit
        if (s.aniso) for (let p = 0; p < 3; p++) {
          const N = 36; const b0 = ring.v.length; const w = 0.05;
          for (let t = 0; t < N; t++) {
            const f = (2 * Math.PI * t) / N;
            for (const side of [-w, w]) { const d = [0, 0, 0]; d[(p + 1) % 3] = Math.cos(f) * Math.sqrt(1 - w * w); d[(p + 2) % 3] = Math.sin(f) * Math.sqrt(1 - w * w); d[p] = side; ring.v.push(at(d, 1.012)); ring.n.push(nrm(d)); }
            const c0 = b0 + 2 * t; const c1 = b0 + 2 * ((t + 1) % N);
            ring.f.push(c0, c1, c0 + 1, c1, c1 + 1, c0 + 1, c0, c0 + 1, c1, c1, c0 + 1, c1 + 1);
          }
        }
      });
      ellInfo = { aniso, iso, bad, none: m.filter((s) => !s || !s.U).length };
      viewer.setExtra('ellipsoid', {
        draw(v, keep) {
          for (const [i, j] of stick) { const a = viewer.atoms[i]; const b = viewer.atoms[j]; keep(v.addCylinder({ start: { x: a.x, y: a.y, z: a.z }, end: { x: b.x, y: b.y, z: b.z }, radius: 0.045, color: '#cbd5e1', fromCap: 1, toCap: 1 })); }
          for (const [color, q] of mesh) keep(v.addCustom({ vertexArr: q.v, normalArr: q.n, faceArr: q.f, color }));
          if (ring.v.length) keep(v.addCustom({ vertexArr: ring.v, normalArr: ring.n, faceArr: ring.f, color: '#1e293b' }));
        },
      });
    }
    function drawPlanes() {
      if (!cur || !S.planes.length) { viewer.setExtra('miller', null); return; }
      const L = cur.c.lattice;
      const labels = [];
      viewer.setExtra('miller', {
        labels,
        draw(v, keep) {
          S.planes.forEach((p, k) => {
            if (!p.on) return;
            const color = COLORS[k % COLORS.length];
            const all = X.planeOrders(p.hkl).map((n) => ({ n, q: X.planeInCell(L, p.hkl, n) })).filter((x) => x.q);
            // Tek düzlem: başlangıç noktasına en yakın olan (n = 1; kesmiyorsa hücredeki ilk düzlem)
            const list = p.all ? all : [all.find((x) => x.n === 1) || all.find((x) => x.n !== 0) || all[0]].filter(Boolean);
            for (const { q } of list) {
              keep(M3D.SymElements.polygon(v, q.points.map(pt), q.normal, color, 0.38));
              q.points.forEach((a, i) => { const b = q.points[(i + 1) % q.points.length]; keep(v.addCylinder({ start: pt(a), end: pt(b), radius: 0.022, color, fromCap: 1, toCap: 1 })); });
            }
            if (list[0]) labels.push({ text: `(${hklText(p.hkl)})`, at: pt(list[0].q.center), color });
          });
        },
      });
    }
    const drawAll = () => { drawCell(); drawEllipsoids(); drawPlanes(); };

    /* ---------- Kart ---------- */
    const chk = (id, on, text, fn) => h('label', { class: 'check' }, h('input', { type: 'checkbox', id, checked: on, onchange: (e) => fn(e.target.checked) }), h('span', { text }));
    const row = (k, v, title) => h('tr', { title }, h('td', { text: k }), h('td', { class: 'num', 'data-noi18n': true, text: v }));
    function render() {
      box.textContent = '';
      if (!cur) return;
      const { c } = cur;
      const k = cellOf(c.lattice);
      const vol = Math.abs(det(c.lattice));
      let rho = NaN;
      try { rho = K.density(c, M3D.CHEM.ATOMIC_MASS); } catch { /* kütlesi bilinmeyen element */ }
      box.append(h('table', { class: 'shape-table', id: 'cell-table' }, h('tbody', {},
        row('a · b · c (Å)', `${nf(k.a, 3)} · ${nf(k.b, 3)} · ${nf(k.c, 3)}`),
        row('α · β · γ (°)', `${nf(k.alpha, 1)} · ${nf(k.beta, 1)} · ${nf(k.gamma, 1)}`),
        c.spaceGroup && row('Uzay grubu', c.spaceGroup),
        row('Hücre hacmi', `${nf(vol, 1)} Å³`), row('Yoğunluk', `${nf(rho, 3)} g/cm³`), row('Hücredeki atom', String(c.atoms.length)))),
      chk('cr-cell', S.cell, 'Birim hücreyi göster', (v) => { S.cell = v; drawCell(); }));

      // Süper hücre
      const reps = [0, 1, 2].map((i) => h('input', { type: 'number', min: '1', max: '9', step: '1', value: String(S.reps[i]), 'aria-label': `${T('Hücre tekrarı')} ${'abc'[i]}`, 'data-noi18n': true, onchange: (e) => { S.reps[i] = Math.max(1, Math.min(9, Math.round(Number(e.target.value)) || 1)); e.target.value = S.reps[i]; } }));
      box.append(h('div', { class: 'build-row' }, h('span', { class: 'cr-reps' }, reps[0], '×', reps[1], '×', reps[2]),
        h('button', { type: 'button', class: 'btn ghost small', id: 'cr-super', text: 'Hücreyi doldur', title: 'Simetriyi uygulayıp hücreyi bu kadar tekrarlar ve yeni sekmede açar', onclick: () => {
          try {
            const name = `${o.title().replace(/\.cif$/i, '')} ${S.reps.join('×')}`;
            o.openText(`${name.replace(/[^\p{L}\p{N}×._-]+/gu, '_')}.cif`, X.expandCif(cur.cif, S.reps, { title: name }));
          } catch (e) { o.toast(e.message, 'error'); }
        } })));

      // Isıl elipsoitler
      box.append(h('div', { class: 'build-label shape-gap', text: 'Isıl elipsoitler' }));
      const has = siteList().some((s) => s.U);
      if (!has) box.append(h('p', { class: 'pa-note', id: 'cr-ell-none', text: 'Bu dosyada ısıl titreşim değerleri yok.' }));
      else {
        const pick = h('select', { id: 'cr-prob', 'aria-label': 'Olasılık', onchange: (e) => { S.prob = Number(e.target.value); drawEllipsoids(); } }, [0.3, 0.5, 0.7, 0.9].map((p) => { const x = h('option', { value: String(p), text: `%${p * 100}`, 'data-noi18n': true }); x.selected = p === S.prob; return x; }));
        const note = h('p', { class: 'pa-note', id: 'cr-ell-note', 'data-noi18n': true });
        const say = () => { note.textContent = ellInfo ? [ellInfo.aniso ? `${ellInfo.aniso} ${T('atom yöne bağlı')}` : '', ellInfo.iso ? `${ellInfo.iso} ${T('atom eş yönlü')}` : '', ellInfo.none ? `${ellInfo.none} ${T('atomda değer yok')}` : '', ellInfo.bad ? `${ellInfo.bad} ${T('atomun değeri fiziksel değil')}` : ''].filter(Boolean).join(' · ') : ''; note.hidden = !note.textContent; };
        box.append(h('div', { class: 'build-row' }, chk('cr-ell', S.ell, 'Elipsoitleri göster', (v) => { S.ell = v; drawEllipsoids(); say(); }), pick), note);
        say();
      }

      // Miller düzlemleri
      box.append(h('div', { class: 'build-label shape-gap', text: 'Örgü düzlemleri (Miller)' }));
      const inp = [0, 1, 2].map((i) => h('input', { type: 'number', step: '1', min: '-20', max: '20', value: String(S.hkl[i]), 'aria-label': 'hkl'[i], 'data-noi18n': true, id: `cr-${'hkl'[i]}`, onchange: (e) => { S.hkl[i] = Math.max(-20, Math.min(20, Math.round(Number(e.target.value)) || 0)); e.target.value = S.hkl[i]; } }));
      box.append(h('div', { class: 'build-row' }, h('span', { class: 'cr-reps' }, inp), h('button', { type: 'button', class: 'btn ghost small', id: 'cr-plane', text: 'Düzlem ekle', onclick: () => {
        const hkl = inp.map((x) => Math.round(Number(x.value)) || 0);
        if (!hkl.some(Boolean)) { o.toast('En az bir indis sıfırdan farklı olmalı.', 'error'); return; }
        if (S.planes.some((p) => p.hkl.join() === hkl.join())) return;
        if (S.planes.length >= COLORS.length) { o.toast(`En çok ${COLORS.length} düzlem gösterilebilir.`, 'error'); return; }
        S.planes.push({ hkl, on: true, all: false }); drawPlanes(); render();
      } })));
      if (S.planes.length) {
        const body = h('tbody');
        S.planes.forEach((p, i) => body.append(h('tr', { 'data-plane': p.hkl.join(' ') },
          h('td', {}, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: p.on, 'aria-label': 'Göster', onchange: (e) => { p.on = e.target.checked; drawPlanes(); } }), h('i', { class: 'cr-dot', style: `background:${COLORS[i % COLORS.length]}` }), h('span', { 'data-noi18n': true, text: `(${hklText(p.hkl)})` }))),
          h('td', { class: 'num', text: nf(X.dSpacing(c.lattice, p.hkl), 3) }),
          h('td', {}, h('label', { class: 'check', title: 'Hücreden geçen paralel düzlemlerin hepsi' }, h('input', { type: 'checkbox', checked: p.all, 'aria-label': 'Hücreden geçen paralel düzlemlerin hepsi', onchange: (e) => { p.all = e.target.checked; drawPlanes(); } }), h('span', { text: 'hepsi' }))),
          h('td', { class: 'num' }, h('button', { type: 'button', class: 'icon-btn small', title: 'Düzlemi sil', 'aria-label': 'Düzlemi sil', text: '✕', onclick: () => { S.planes.splice(i, 1); drawPlanes(); render(); } })))));
        box.append(h('table', { class: 'shape-table', id: 'miller-table' }, h('thead', {}, h('tr', {}, h('th', { text: 'Düzlem' }), h('th', { class: 'num', text: 'd (Å)' }), h('th'), h('th'))), body));
        if (S.planes.length > 1) {
          const t = [];
          for (let i = 0; i < S.planes.length; i++) for (let j = i + 1; j < S.planes.length; j++) t.push(`(${hklText(S.planes[i].hkl)})∧(${hklText(S.planes[j].hkl)}) ${nf(X.planeAngle(c.lattice, S.planes[i].hkl, S.planes[j].hkl), 2)}°`);
          box.append(h('p', { class: 'pa-note', id: 'miller-angles', 'data-noi18n': true, text: t.join(' · ') }));
        }
      }

      // Toz deseni
      box.append(h('div', { class: 'build-label shape-gap', text: 'Toz kırınımı' }), h('button', { type: 'button', class: 'btn ghost small', id: 'cr-powder', text: 'Toz deseni hesapla…', onclick: openPowder }));

      // Moleküller arası temaslar (Hirshfeld yüzeyi, parmak izi, boşluklar, enerji çerçevesi)
      box.append(h('div', { class: 'build-label shape-gap', text: 'Moleküller arası temaslar' }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'cr-hirshfeld', text: 'Hirshfeld yüzeyi…', title: 'Komşu moleküllerle temas yüzeyi, parmak izi grafiği, boşluklar ve enerji çerçevesi', onclick: openHirshfeld }));
    }
    const det = (L) => L[0][0] * (L[1][1] * L[2][2] - L[1][2] * L[2][1]) - L[0][1] * (L[1][0] * L[2][2] - L[1][2] * L[2][0]) + L[0][2] * (L[1][0] * L[2][1] - L[1][1] * L[2][0]);
    const cellOf = K.cellOf;

    /* ---------- Toz deseni penceresi ---------- */
    const P = { src: 'CuKa1', lam: 1.54056, from: 5, to: 90, fwhm: 0.15, ka2: false, B: 0.5 };
    let dlg = null;
    function openPowder() {
      if (dlg || !cur) return dlg;
      const mine = cur;
      const list = siteList();
      const name = o.title();
      let exp = null; // deney deseni
      let res = null;
      const num = (key, label, min, max, step, title) => h('label', { class: 'pa-field', title }, h('span', { text: label }), h('input', { type: 'number', min, max, step, value: String(P[key]), 'data-xrd': key, onchange: (e) => { const x = Number(e.target.value); if (Number.isFinite(x) && x >= min && x <= max) P[key] = x; else e.target.value = P[key]; if (key === 'lam') { P.src = 'own'; src.value = 'own'; } calc(); } }));
      const src = h('select', { 'data-xrd': 'src', onchange: () => { P.src = src.value; const r = X.LAMBDA.find((x) => x[0] === P.src); if (r) { P.lam = r[2]; lamIn.querySelector('input').value = String(r[2]); } calc(); } }, [...X.LAMBDA.map(([id, t, l]) => [id, `${T(t)} · ${nf(l, 5)} Å`]), ['own', T('Başka dalga boyu')]].map(([v, t]) => { const x = h('option', { value: v, text: t, 'data-noi18n': true }); x.selected = v === P.src; return x; }));
      const lamIn = num('lam', 'Dalga boyu (Å)', 0.1, 5, 0.00001);
      const ka2 = h('input', { type: 'checkbox', 'data-xrd': 'ka2', checked: P.ka2, onchange: () => { P.ka2 = ka2.checked; calc(); } });
      const noU = !list.some((s) => s.U);
      const plotBox = h('div', { class: 'xrd-plot' });
      const note = h('p', { class: 'pa-note', 'data-noi18n': true });
      const tbody = h('tbody', { 'data-noi18n': true });
      const file = h('input', { type: 'file', hidden: true, accept: '.xy,.xye,.csv,.txt,.dat,.jdx,.dx', 'aria-label': 'Deney deseni dosyası', onchange: async () => {
        const f = file.files[0];
        file.value = '';
        if (!f) return;
        try {
          const text = await f.text();
          const sp = M3D.Spectrum.parseSpectrum(text.replace(/^[ \t]*(#|!|\/\/).*$/gm, '').replace(/^\s+/, ''), f.name);
          const m = Math.max(...sp.y);
          if (!(m > 0)) throw new Error('boş');
          const lo = Math.min(...sp.y);
          exp = { name: f.name, x: Array.from(sp.x), y: Array.from(sp.y, (v) => (100 * (v - lo)) / (m - lo || 1)) };
          calc();
        } catch { o.toast('Desen dosyası okunamadı: iki sütun (2θ, şiddet) olmalı.', 'error'); }
      } });
      let plot = null;
      function calc() {
        P.to = Math.max(P.to, P.from + 1);
        const r = X.LAMBDA.find((x) => x[0] === P.src);
        const l2 = P.ka2 && r && r[3] ? r[3] : null;
        ka2.disabled = !(r && r[3]);
        res = X.powder({ lattice: mine.c.lattice, sites: list, lambda: P.lam, from: P.from, to: P.to, B: P.B });
        const end = res.cut ? res.to : P.to;
        const y = X.pattern(res.peaks, { from: P.from, to: end, step: Math.min(0.02, P.fwhm / 6), fwhm: P.fwhm, lambda: P.lam, lambda2: l2 });
        const series = [{ name: T('Hesaplanan desen'), x: y.x, y: y.y, color: '#2563eb', markers: false, pickable: false },
          { name: T('Yansımalar'), x: res.peaks.map((p) => p.tt), y: res.peaks.map((p) => p.I), sticks: true, line: false, markers: false, color: '#d97706', labels: res.peaks.map((p) => `(${hklText([p.h, p.k, p.l])})`) }];
        plotBox.dataset.exp = exp ? exp.name : '';
        if (exp) series.push({ name: exp.name, x: exp.x, y: exp.y, color: '#0f766e', markers: false, pickable: false });
        const opts = { key: 'xrd', xLabel: '2θ (°)', yLabel: T('Göreli şiddet (%)'), series, xMin: P.from, xMax: end, yMin: 0, yMax: 105, ariaLabel: T('Toz kırınım deseni'), onPick: (s, i) => { if (s === 1) mark(i); } };
        if (plot) plot.update(opts); else plot = M3D.Plot.create(plotBox, opts);
        tbody.textContent = '';
        res.peaks.slice(0, 400).forEach((p, i) => tbody.append(h('tr', { 'data-i': String(i) }, h('td', { title: p.other.length > 1 ? p.other.join(', ') : null, text: hklText([p.h, p.k, p.l]) + (p.other.length > 1 ? ' +' : '') }), h('td', { class: 'num', text: nf(p.tt, 3) }), h('td', { class: 'num', text: nf(p.d, 4) }), h('td', { class: 'num', text: nf(p.I, 1) }), h('td', { class: 'num', text: String(p.mult) }))));
        const say = [`${res.peaks.length} ${T('yansıma')}`];
        if (res.cut) say.push(`${T('Hücre çok büyük olduğundan desen şu açıya kadar hesaplandı')}: ${nf(res.to, 1)}°`);
        if (res.missing.length) say.push(`${T('Saçılma çarpanı bilinmeyen element katılmadı')}: ${res.missing.join(', ')}`);
        if (noU) say.push(T('Dosyada ısıl titreşim yok; B değeri bütün atomlara uygulandı'));
        note.textContent = say.join(' · ');
      }
      function mark(i) {
        for (const r of tbody.querySelectorAll('.on')) r.classList.remove('on');
        const r = tbody.querySelector(`[data-i="${i}"]`);
        if (r) { r.classList.add('on'); r.scrollIntoView({ block: 'nearest' }); }
      }
      tbody.addEventListener('click', (e) => { const r = e.target.closest('tr'); if (r) { mark(Number(r.dataset.i)); plot.setHighlight(1, Number(r.dataset.i)); } });
      const rows = () => res.peaks.map((p) => [p.h, p.k, p.l, p.tt, p.d, p.I, p.mult]);
      dlg = h('dialog', { class: 'export-dialog xrd-dialog', 'aria-labelledby': 'xrd-title' },
        h('h2', { id: 'xrd-title' }, h('span', { text: 'Toz kırınım deseni' }), ' ', h('small', { 'data-noi18n': true, text: name })),
        h('div', { class: 'xrd-top' }, h('label', { class: 'pa-field' }, h('span', { text: 'Işın' }), src), lamIn, num('from', '2θ başlangıç (°)', 0.5, 170, 0.5), num('to', '2θ bitiş (°)', 2, 179, 0.5), num('fwhm', 'Tepe genişliği (°)', 0.01, 3, 0.01, 'Yarı yükseklikteki tam genişlik'),
          noU ? num('B', 'B (Å²)', 0, 20, 0.1, 'Bütün atomlara uygulanan eş yönlü ısıl titreşim') : null, h('label', { class: 'check' }, ka2, h('span', { text: 'Kα₂ dahil' }))),
        h('div', { class: 'xrd-body' }, plotBox, h('div', { class: 'xrd-table' }, h('table', { class: 'shape-table' }, h('thead', {}, h('tr', {}, h('th', { text: 'hkl', 'data-noi18n': true }), h('th', { class: 'num', text: '2θ (°)' }), h('th', { class: 'num', text: 'd (Å)' }), h('th', { class: 'num', text: 'I (%)' }), h('th', { class: 'num', text: 'm', title: 'Çokluk: aynı açıya düşen yansıma sayısı' }))), tbody))),
        note,
        h('div', { class: 'shot-actions' },
          h('button', { type: 'button', class: 'btn ghost small', text: 'Deney deseni ekle…', title: 'İki sütunlu dosyayı (2θ, şiddet) hesaplananla üst üste çizer', onclick: () => file.click() }), file,
          h('button', { type: 'button', class: 'btn ghost small', text: 'PNG', onclick: () => o.save(plot.toPNG(2, 1100, 520), `${o.safe()}-toz-deseni.png`, 'dataurl') }),
          h('button', { type: 'button', class: 'btn ghost small', text: 'CSV', onclick: () => o.save(`h,k,l,2theta,d,I,mult\n${rows().map((r) => r.map((x) => (Number.isInteger(x) ? x : x.toFixed(5))).join(',')).join('\n')}\n`, `${o.safe()}-yansimalar.csv`, 'text') }),
          h('button', { type: 'button', class: 'btn ghost small', id: 'xrd-save', text: 'Tabloya kaydet', onclick: () => o.sheet({ origin: `xrd|${mine.key}|${P.lam}`, name: T('Toz deseni'), head: ['h', 'k', 'l', '2θ (°)', 'd (Å)', 'I (%)', T('Çokluk')], rows: rows() }) }),
          h('span', { class: 'nw-space' }), h('button', { type: 'button', class: 'btn primary small', text: 'Kapat', onclick: () => dlg.close() })));
      dlg.addEventListener('close', () => { if (plot) plot.destroy(); dlg.remove(); dlg = null; });
      doc.body.append(dlg);
      dlg.showModal();
      calc();
      return dlg;
    }

    /** Hirshfeld penceresi: hesap js/hirshfeld.js'de, çizim viewer.setExtra ile. */
    function openHirshfeld() {
      if (!cur || !M3D.HirshfeldCard) return null;
      return M3D.HirshfeldCard.open({
        viewer, crystal: cur, toast: o.toast, save: o.save, sheet: o.sheet, title: o.title, safe: o.safe,
        qm: root.desktop && root.desktop.qm ? root.desktop.qm : null,
      });
    }

    /** Sahne değişti: kristal mi, aynı kristal mi? */
    function refresh() {
      const next = o.crystal();
      const same = next && cur && next.key === cur.key;
      if (!same) { S.planes = []; S.ell = false; S.rep = null; sites = null; }
      cur = next;
      card.hidden = !cur;
      if (!cur) return;
      // Yapı yeniden yüklendiyse şekiller silinmiştir
      if (!same || !viewer.extras.has('cell')) { S.rep = null; drawAll(); }
      if (!same || !box.childElementCount) render();
    }
    if (M3D.BuilderUI) M3D.BuilderUI.onChange(refresh);
    refresh();
    return { refresh, openPowder, openHirshfeld, isOn: () => !!cur };
  }

  M3D.CrystalCard = { create, hklText };
})(typeof window !== 'undefined' ? window : globalThis);
