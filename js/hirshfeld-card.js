/*
 * "Hirshfeld yüzeyi" penceresi: yüzeyi üç boyutta çizer, parmak izi grafiğini ve temas yüzdelerini
 * gösterir, prokristal boşluklarını ve enerji çerçevesini hesaplar.
 * Hesap: js/hirshfeld.js (saf), js/frameworks.js (saf). Şekiller viewer.setExtra ile çizilir.
 *
 *   M3D.HirshfeldCard.open({ viewer, crystal, toast, save, sheet, title, safe, qm })
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const nf = (x, d = 2) => (Number.isFinite(x) ? x.toLocaleString(M3D.I18N && M3D.I18N.lang === 'en' ? 'en' : 'tr', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−') : '—');
  const MAX_ATOMS = 400;         // merkez molekül bundan büyükse yüzey hesaplanmaz (ağ yapılar)

  const PROPS = [
    ['dnorm', 'd_norm', 'rwb', 'Temasın van der Waals toplamına göre kısalığı: kırmızı kısa, mavi uzun'],
    ['di', 'dᵢ (Å)', 'seq', 'Yüzeyden en yakın iç çekirdeğe uzaklık'],
    ['de', 'dₑ (Å)', 'seq', 'Yüzeyden en yakın dış çekirdeğe uzaklık'],
    ['shape', 'Şekil dizini', 'rwb', 'Yüzeyin yerel biçimi: −1 çukur, +1 tümsek'],
    ['curved', 'Eğrilik', 'seq', 'Yüzeyin düzlükten sapması: düz bölgeler koyu değil'],
  ];
  const STEPS = [['0.25', 'Kaba (0,25 Å)'], ['0.18', 'Orta (0,18 Å)'], ['0.12', 'İnce (0,12 Å)']];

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

  let dlg = null;

  function open(o) {
    if (dlg) { dlg.show(); return dlg; }
    const doc = root.document;
    const H = M3D.Hirshfeld;
    const F = M3D.Frameworks;
    const SF = M3D.CalcSurfaces;
    const viewer = o.viewer;
    const cur = o.crystal;
    const S = { prop: 'dnorm', step: 0.18, surface: true, voids: false, iso: 0.002, opacity: 0.75, tab: 'fp', scale: 0.004, level: null };
    let surf = null; let cl = null; let cur3 = null; let voidRes = null; let fail = '';
    let rows = [];        // temas satırları
    let pairs = [];       // enerji çerçevesi satırları
    let plotCv = null;

    /* ---------- Hesap ---------- */
    function build() {
      cl = H.cluster(cur.c, { reps: 2 });
      if (cl.inside.length > MAX_ATOMS) return { error: 'Bu yapı moleküler kristal değil (bağlı ağ ya da iyonik): Hirshfeld yüzeyi moleküler kristaller içindir.' };
      surf = H.surface(cl.inside, cl.outside, { step: S.step });
      rows = H.contacts(surf.diEl, surf.deEl, surf.areas);
      cur3 = null;
      return {};
    }
    const curvature = () => { if (!cur3) cur3 = H.curvature(surf); return cur3; };

    function values() {
      if (S.prop === 'di') return surf.di;
      if (S.prop === 'de') return surf.de;
      if (S.prop === 'shape') return curvature().shape;
      if (S.prop === 'curved') return curvature().curved;
      return surf.dnorm;
    }
    function range(v) {
      let lo = Infinity; let hi = -Infinity;
      for (const x of v) { if (!Number.isFinite(x)) continue; if (x < lo) lo = x; if (x > hi) hi = x; }
      if (S.prop === 'dnorm') { const m = Math.max(Math.abs(lo), Math.abs(hi)); return [-m, m]; }
      if (S.prop === 'shape') return [-1, 1];
      return [lo, hi];
    }

    /* ---------- 3B ---------- */
    function draw() {
      if (!surf || !S.surface) { viewer.setExtra('hirshfeld', null); } else {
        const v = values(); const [lo, hi] = range(v);
        const pal = (PROPS.find((p) => p[0] === S.prop) || [])[2] || 'rwb';
        const colors = [];
        for (let i = 0; i < surf.mesh.nv; i++) { const c = SF.paletteColor(pal, v[i], lo, hi); colors.push({ r: c[0] / 255, g: c[1] / 255, b: c[2] / 255 }); }
        const mesh = M3D.IsoMesh.toMesh(surf.mesh, M3D.IsoMesh.normals(surf.mesh), colors);
        viewer.setExtra('hirshfeld', { draw(vv, keep) { for (const m of SF.chunks(mesh)) keep(vv.addCustom({ ...m, color: m.colorArr, opacity: S.opacity })); } });
      }
      if (!S.voids || !voidRes) viewer.setExtra('hirshfeld-void', null);
      else {
        const m = M3D.IsoMesh.toMesh(voidRes.mesh, M3D.IsoMesh.normals(voidRes.mesh), null);
        viewer.setExtra('hirshfeld-void', { draw(vv, keep) { for (const q of SF.chunks(m)) keep(vv.addCustom({ vertexArr: q.vertexArr, normalArr: q.normalArr, faceArr: q.faceArr, color: '#f59e0b', opacity: 0.45 })); } });
      }
      drawFrames();
    }
    function drawFrames() {
      const sh = S.tab === 'fw' && pairs.length ? F.shapes(pairs, cl.pick, { scale: S.scale }) : [];
      if (!sh.length) { viewer.setExtra('hirshfeld-frame', null); return; }
      viewer.setExtra('hirshfeld-frame', { draw(vv, keep) { for (const c of sh) keep(vv.addCylinder({ start: c.start, end: c.end, radius: c.radius, color: c.color, fromCap: 1, toCap: 1 })); } });
    }

    /* ---------- Parmak izi ---------- */
    function drawFingerprint() {
      if (!plotCv || !surf) return;
      const fp = H.fingerprint(surf.di, surf.de, surf.areas);
      const px = 2; const pad = 34; const foot = 30;
      const w = fp.size * px + pad + 8;
      plotCv.width = w; plotCv.height = fp.size * px + 8 + foot;
      const g = plotCv.getContext('2d');
      const css = getComputedStyle(doc.body);
      const ink = css.getPropertyValue('--ink') || '#0f172a';
      const hgt = plotCv.height;
      g.fillStyle = css.getPropertyValue('--card') || '#ffffff';
      g.fillRect(0, 0, w, hgt);
      const scale = (c) => (c > 0 ? Math.log1p((c / fp.max) * 40) / Math.log1p(40) : 0);
      for (let i = 0; i < fp.size; i++) for (let j = 0; j < fp.size; j++) {
        const c = fp.counts[i * fp.size + j];
        if (!(c > 0)) continue;
        const t = scale(c);
        const col = SF.paletteColor('seq', t, 0, 1);
        g.fillStyle = `rgb(${col.join(',')})`;
        g.fillRect(pad + i * px, hgt - foot - (j + 1) * px, px, px);
      }
      // Eksenler
      g.strokeStyle = ink; g.globalAlpha = 0.5; g.lineWidth = 1;
      g.beginPath(); g.moveTo(pad - 0.5, 8); g.lineTo(pad - 0.5, hgt - foot + 0.5); g.lineTo(w - 8, hgt - foot + 0.5); g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = ink; g.font = '11px system-ui, sans-serif'; g.textAlign = 'center';
      for (let t = Math.ceil(fp.lo * 2) / 2; t <= fp.hi; t += 0.5) {
        const p = pad + ((t - fp.lo) / fp.bin) * px;
        g.fillText(nf(t, 1), p, hgt - foot + 14);
        g.save(); g.translate(pad - 10, hgt - foot - ((t - fp.lo) / fp.bin) * px); g.textAlign = 'right'; g.fillText(nf(t, 1), 0, 4); g.restore();
      }
      g.textAlign = 'right';
      g.fillText('dᵢ (Å) →', w - 10, hgt - 6);
      g.save(); g.translate(13, 8 + (hgt - foot - 8) / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText('dₑ (Å) →', 0, 0); g.restore();
      plotCv.dataset.total = fp.total.toFixed(2);
    }

    /* ---------- Arayüz ---------- */
    const stat = h('p', { class: 'pa-note', id: 'hs-stat', 'data-noi18n': true });
    const body = h('div', { class: 'hs-body' });
    const note = h('p', { class: 'pa-note', id: 'hs-note' });
    const busy = h('p', { class: 'pa-note', id: 'hs-busy', hidden: true, text: 'Hesaplanıyor…' });

    function render() {
      body.textContent = '';
      if (!surf) return;
      if (S.tab === 'fp') {
        plotCv = h('canvas', { id: 'hs-fingerprint', 'aria-label': T('Parmak izi grafiği'), role: 'img' });
        const tb = h('tbody', { 'data-noi18n': true });
        rows.slice(0, 24).forEach((r) => tb.append(h('tr', {},
          h('td', { text: r.pair }), h('td', { class: 'num', text: nf(r.area, 2) }), h('td', { class: 'num', text: `%${nf(r.percent, 1)}` }))));
        body.append(h('div', { class: 'hs-plot' }, plotCv),
          h('div', { class: 'hs-table' }, h('table', { class: 'shape-table', id: 'hs-contacts' },
            h('thead', {}, h('tr', {}, h('th', { text: 'Temas' }), h('th', { class: 'num', text: 'Alan (Å²)' }), h('th', { class: 'num', text: 'Pay' }))), tb)));
        drawFingerprint();
      } else {
        const tb = h('tbody', { 'data-noi18n': true });
        pairs.forEach((r) => tb.append(h('tr', { 'data-pair': String(r.index + 1) },
          h('td', { text: String(r.index + 1) }), h('td', { text: r.formula }), h('td', { class: 'num', text: `×${r.mult}` }),
          h('td', { class: 'num', text: nf(r.R, 2) }), h('td', { class: 'num', text: nf(r.closest, 2) }),
          h('td', { class: 'num', text: Number.isFinite(r.energy) ? nf(r.energy, 1) : '—' }))));
        const lat = F.lattice(pairs);
        body.append(h('div', { class: 'hs-table wide' }, h('table', { class: 'shape-table', id: 'hs-pairs' },
          h('thead', {}, h('tr', {}, h('th', { text: 'No' }), h('th', { text: 'Komşu' }), h('th', { class: 'num', text: 'Çokluk' }),
            h('th', { class: 'num', text: 'R (Å)', title: 'Kütle merkezleri arası uzaklık' }), h('th', { class: 'num', text: 'En kısa temas (Å)' }),
            h('th', { class: 'num', text: 'E (kJ/mol)' }))), tb),
        lat ? h('p', { class: 'pa-note', id: 'hs-lattice', 'data-noi18n': true, text: `${T('Kafes enerjisi kestirimi')}: ${nf(lat.value, 1)} kJ/mol · ${lat.pairs}/${pairs.length} ${T('çift hesaplandı')}` }) : null));
      }
    }

    function stats() {
      if (!surf) { stat.textContent = ''; return; }
      const parts = [`${T('Alan')} ${nf(surf.area, 1)} Å²`, `${T('hacim')} ${nf(surf.volume, 1)} Å³`,
        `${T('Hirshfeld hacmi')} ${nf(surf.weightVolume, 1)} Å³`, `${T('küresellik')} ${nf(surf.globularity, 3)}`,
        `${T('köşe')} ${surf.mesh.nv}`, `${T('ızgara')} ${nf(surf.step, 2)} Å`];
      if (voidRes) parts.push(`${T('boşluk')} ${nf(voidRes.volume, 1)} Å³ (%${nf(100 * voidRes.fraction, 1)})`);
      stat.textContent = parts.join(' · ');
    }

    const propSel = h('select', { id: 'hs-prop', onchange: (e) => { S.prop = e.target.value; draw(); describe(); } },
      PROPS.map(([k, label, , tip]) => { const x = h('option', { value: k, text: T(label), title: T(tip), 'data-noi18n': k === 'dnorm' || k === 'di' || k === 'de' }); x.selected = k === S.prop; return x; }));
    const stepSel = h('select', { id: 'hs-step', onchange: (e) => { S.step = Number(e.target.value); recompute(); } },
      STEPS.map(([v, label]) => { const x = h('option', { value: v, text: T(label) }); x.selected = Number(v) === S.step; return x; }));
    const showCb = h('input', { type: 'checkbox', id: 'hs-show', checked: S.surface, onchange: (e) => { S.surface = e.target.checked; draw(); } });
    const opSel = h('select', { id: 'hs-opacity', onchange: (e) => { S.opacity = Number(e.target.value); draw(); } },
      [['1', 'Opak'], ['0.75', 'Hafif saydam'], ['0.45', 'Saydam']].map(([v, label]) => { const x = h('option', { value: v, text: T(label) }); x.selected = Number(v) === S.opacity; return x; }));
    const voidCb = h('input', { type: 'checkbox', id: 'hs-voids', checked: S.voids, onchange: async (e) => {
      S.voids = e.target.checked;
      if (S.voids && !voidRes) { busy.hidden = false; await tick(); try { voidRes = H.voids(cl.block, { lattice: cur.c.lattice }, { iso: S.iso, step: Math.max(0.18, S.step) , cellVolume: M3D.Crystal.volume(cur.c) }); } catch (err) { o.toast(String(err.message || err), 'error'); } busy.hidden = true; }
      stats(); draw();
    } });

    function describe() {
      if (!surf) { note.textContent = fail ? T(fail) : ''; return; }
      const p = PROPS.find((x) => x[0] === S.prop);
      const v = surf ? values() : null;
      const r = v ? range(v) : null;
      note.textContent = p ? `${T(p[3])}${r ? ` · ${T('ölçek')} ${nf(r[0], 2)} … ${nf(r[1], 2)}` : ''}` : '';
    }
    const tick = () => new Promise((res) => root.requestAnimationFrame(() => root.setTimeout(res, 0)));

    async function recompute() {
      busy.hidden = false; await tick();
      try {
        voidRes = null; if (voidCb) voidCb.checked = false; S.voids = false;
        fail = '';
        const r = build();
        if (r.error) { surf = null; fail = r.error; o.toast(r.error, 'error'); }
      } catch (err) { surf = null; fail = `Hirshfeld yüzeyi hesaplanamadı: ${err.message || err}`; o.toast(fail, 'error'); }
      busy.hidden = true;
      if (surf) { pairs = F.pairs(cl.pick, cl.molecules.filter((m) => m.formula === cl.pick.formula), { touch: 4.0, max: 24 }); }
      stats(); render(); describe(); draw();
    }

    /* ---------- Enerji çerçevesi ---------- */
    const qm = o.qm || null;
    const runBtn = h('button', { type: 'button', class: 'btn ghost small', id: 'hs-run', text: 'Enerjileri hesapla…', onclick: runEnergies });
    const prog = h('span', { class: 'pa-note', id: 'hs-prog', 'data-noi18n': true });
    async function runEnergies() {
      if (!qm) { o.toast('Enerji çerçevesi masaüstü uygulamasında hesaplanır.', 'error'); return; }
      if (!pairs.length) return;
      runBtn.disabled = true;
      const level = S.level || { method: 'gfn2', solvent: null };
      try {
        const name = o.title ? o.title() : 'kristal';
        prog.textContent = `${T('tek molekül')}…`;
        const eA = await runOne(F.monomerJob(cl.pick, level, name));
        let done = 0;
        for (const p of pairs) {
          const list = F.jobs(cl.pick, p, level, `${name} · ${p.index + 1}`);
          const eAB = await runOne(list[0].spec);
          const eB = list[1] ? await runOne(list[1].spec) : eA;
          p.energy = F.interaction(eAB, eA, eB);
          prog.textContent = `${++done}/${pairs.length}`;
          render(); drawFrames();
        }
        prog.textContent = T('bitti');
      } catch (err) {
        o.toast(`Etkileşim enerjisi hesaplanamadı: ${err.message || err}`, 'error');
        prog.textContent = '';
      }
      runBtn.disabled = false;
    }
    /** Bir tekil nokta hesabı: kuyruğa verir, bitmesini bekler, toplam enerjiyi döndürür (Eh). */
    async function runOne(spec) {
      const r = await qm.submit(spec);
      if (!r || r.error) throw new Error(r && r.error ? r.error : 'iş kuyruğa alınamadı');
      for (let i = 0; i < 100000; i++) {
        const rec = await qm.get(r.id);
        const st = rec && rec.state ? rec.state : null;
        if (st && ['error', 'cancelled', 'interrupted'].includes(st.status)) throw new Error((st.error && st.error.msg) || st.status);
        if (st && st.status === 'done') {
          const e = st.summary ? st.summary.energy : null;
          if (!Number.isFinite(e)) throw new Error('sonuçta enerji yok');
          return e;
        }
        await new Promise((res) => root.setTimeout(res, 700));
      }
      throw new Error('hesap çok uzun sürdü');
    }

    /* ---------- Pencere ---------- */
    const tabBtn = (key, label) => h('button', { type: 'button', class: `btn ghost small${S.tab === key ? ' on' : ''}`, 'data-tab': key, text: label, onclick: () => { S.tab = key; for (const b of dlg.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === key); render(); draw(); } });
    const csvText = () => (S.tab === 'fp' ? H.csv(surf, rows) : F.csv(pairs, cl.pick));
    dlg = h('dialog', { class: 'export-dialog hs-dialog', 'aria-labelledby': 'hs-title' },
      h('h2', { id: 'hs-title' }, h('span', { text: 'Hirshfeld yüzeyi' }), ' ', h('small', { 'data-noi18n': true, text: o.title ? o.title() : '' })),
      h('div', { class: 'hs-top' },
        h('label', { class: 'pa-field' }, h('span', { text: 'Renk' }), propSel),
        h('label', { class: 'pa-field' }, h('span', { text: 'Izgara' }), stepSel),
        h('label', { class: 'check' }, showCb, h('span', { text: 'Yüzeyi göster' })),
        h('label', { class: 'pa-field' }, h('span', { text: 'Saydamlık' }), opSel),
        h('label', { class: 'check', title: 'Prokristal yoğunluğu 0,002 a.u. eşiğinin altında kalan bölge' }, voidCb, h('span', { text: 'Boşluklar' })),
        h('span', { class: 'nw-space' }), tabBtn('fp', T('Parmak izi')), tabBtn('fw', T('Enerji çerçevesi'))),
      stat, busy, body, note,
      h('div', { class: 'shot-actions' },
        runBtn, prog,
        h('button', { type: 'button', class: 'btn ghost small', id: 'hs-png', text: 'PNG', onclick: () => { if (plotCv) o.save(plotCv.toDataURL('image/png'), `${o.safe()}-parmak-izi.png`, 'dataurl'); } }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'hs-csv', text: 'CSV', onclick: () => o.save(`${csvText()}\n`, `${o.safe()}-hirshfeld.csv`, 'text') }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'hs-sheet', text: 'Tabloya kaydet', onclick: () => {
          if (S.tab === 'fp') o.sheet({ origin: `hirshfeld|${cur.key}`, name: T('Hirshfeld temasları'), head: [T('Temas'), T('Alan (Å²)'), T('Pay (%)')], rows: rows.map((r) => [r.pair, r.area, r.percent]) });
          else o.sheet({ origin: `hirshfeld-fw|${cur.key}`, name: T('Enerji çerçevesi'), head: [T('No'), T('Komşu'), T('Çokluk'), 'R (Å)', T('En kısa temas (Å)'), 'E (kJ/mol)'], rows: pairs.map((r) => [r.index + 1, r.formula, r.mult, r.R, r.closest, Number.isFinite(r.energy) ? r.energy : null]) });
        } }),
        h('span', { class: 'nw-space' }), h('button', { type: 'button', class: 'btn primary small', text: 'Kapat', onclick: () => dlg.close() })));
    dlg.addEventListener('close', () => {
      viewer.setExtra('hirshfeld', null); viewer.setExtra('hirshfeld-void', null); viewer.setExtra('hirshfeld-frame', null);
      dlg.remove(); dlg = null;
    });
    doc.body.append(dlg);
    dlg.show();                       // kipsiz: üç boyutlu görünüm açık kalır
    recompute();
    return dlg;
  }

  M3D.HirshfeldCard = { open, PROPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.HirshfeldCard;
})(typeof window !== 'undefined' ? window : globalThis);
