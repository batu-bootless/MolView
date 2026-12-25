/*
 * Yol boyunca özellikler: iyileştirme, tarama, tepkime yolu, bant ve dinamikte kare kare değişen büyüklükler
 * (uzaklık, açı, dihedral, RMSD, dönme yarıçapı ve hesabın kendi yazdığı diziler).
 *
 *   values(kareler, tanım) → sayı dizisi · unwrap(açılar) · reactionForce(s, E) · card(kutu, env, seçenekler)
 *
 * tanım: {type: 'distance'|'angle'|'dihedral'|'rmsd'|'rgyr'|'x:<anahtar>', atoms: [0'dan sıra]}
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const PA = () => M3D.CalcPaths || (typeof require === 'function' ? require('./calc-paths.js') : null);
  const U = () => M3D.QMUnits || (typeof require === 'function' ? require('./qm-units.js') : null);

  const NEED = { distance: 2, angle: 3, dihedral: 4 };
  const TYPES = [
    { key: 'distance', label: 'Uzaklık', unit: 'Å' }, { key: 'angle', label: 'Açı', unit: '°' }, { key: 'dihedral', label: 'Dihedral', unit: '°' },
    { key: 'rmsd', label: 'RMSD (ilk kareye göre)', unit: 'Å' }, { key: 'rgyr', label: 'Dönme yarıçapı', unit: 'Å' },
  ];

  /** ±180° sıçramaları giderilmiş açı dizisi. */
  function unwrap(list) {
    let off = 0;
    return list.map((v, i) => {
      if (i > 0 && Number.isFinite(v) && Number.isFinite(list[i - 1])) {
        const d = v - list[i - 1];
        if (d > 180) off -= 360;
        else if (d < -180) off += 360;
      }
      return v + off;
    });
  }

  function gyration(atoms) {
    const n = atoms.length || 1;
    const c = [1, 2, 3].map((k) => atoms.reduce((s, a) => s + a[k], 0) / n);
    return Math.sqrt(atoms.reduce((s, a) => s + (a[1] - c[0]) ** 2 + (a[2] - c[1]) ** 2 + (a[3] - c[2]) ** 2, 0) / n);
  }

  function values(frames, def) {
    const at = (f, fn) => (f && f.length ? fn(f) : NaN);
    if (def.type === 'rmsd') { const f0 = frames.find((f) => f && f.length); return frames.map((f) => at(f, (x) => PA().kabschRmsd(f0, x))); }
    if (def.type === 'rgyr') return frames.map((f) => at(f, gyration));
    const v = frames.map((f) => at(f, (x) => (def.atoms.every((i) => i < x.length) ? PA().measure(x, def.type, def.atoms) : NaN)));
    return def.type === 'dihedral' ? unwrap(v) : v;
  }

  /** Tepkime kuvveti F = −dE/ds; eşit aralıklı olmayan noktalarda üç nokta farkı. */
  function reactionForce(s, E) {
    const n = Math.min(s.length, E.length);
    return Array.from({ length: n }, (_, i) => {
      if (n < 2) return NaN;
      if (i === 0) return -(E[1] - E[0]) / (s[1] - s[0]);
      if (i === n - 1) return -(E[n - 1] - E[n - 2]) / (s[n - 1] - s[n - 2]);
      const a = s[i] - s[i - 1]; const b = s[i + 1] - s[i];
      return -((E[i + 1] - E[i]) * a / b + (E[i] - E[i - 1]) * b / a) / (a + b);
    });
  }

  const defKey = (d) => `${d.type}|${(d.atoms || []).join(',')}`;

  /**
   * env: {h, st, addPlot, saveOutput, toast, selection?() → seçili atomlar}
   * o: {frames() → Promise<kareler>, x, xLabel, integerX, extra: [{key, label, unit, y}], symbols, onPick(i), base, sel, tipX}
   */
  function card(box, env, o) {
    const { h } = env;
    const st = (env.st.track = env.st.track || { defs: [], type: 'distance', open: false });
    const extra = (o.extra || []).filter((e) => e.y && e.y.some(Number.isFinite));
    const unitOf = (d) => (d.type.startsWith('x:') ? (extra.find((e) => `x:${e.key}` === d.type) || {}).unit : TYPES.find((t) => t.key === d.type).unit);
    const names = (d) => (d.atoms || []).map((i) => `${(o.symbols || [])[i] || ''}${i + 1}`).join('–');
    const tr = (s) => (M3D.I18N && M3D.I18N.t ? M3D.I18N.t(s) : s);
    const label = (d) => {
      if (d.type.startsWith('x:')) return (extra.find((e) => `x:${e.key}` === d.type) || {}).label;
      const t = TYPES.find((q) => q.key === d.type).label;
      return NEED[d.type] ? `${tr(t)} ${names(d)}` : t;
    };
    const det = h('details', { class: 'calc-sub calc-track', open: st.open });
    det.append(h('summary', { text: 'Yol boyunca özellikler' }));
    const sel = h('select', { 'aria-label': 'Özellik', 'data-track': 'type' }, [...TYPES, ...extra.map((e) => ({ key: `x:${e.key}`, label: e.label }))].map((t) => h('option', { value: t.key, text: t.label, selected: t.key === st.type })));
    const inp = h('input', { type: 'text', class: 'calc-track-atoms', 'aria-label': 'Atom numaraları', 'data-track': 'atoms' });
    const take = h('button', { type: 'button', class: 'btn ghost small', text: 'Seçili atomlar', title: '3B görüntüde tıklanan atomları alır' });
    const add = h('button', { type: 'button', class: 'btn small', text: 'Grafiğe ekle', 'data-track': 'add' });
    const chips = h('div', { class: 'calc-track-chips' });
    const plots = h('div', { class: 'calc-track-plots' });
    const msg = h('p', { class: 'calc-note muted', 'aria-live': 'polite' });
    const syncType = () => {
      const n = NEED[sel.value];
      st.type = sel.value;
      inp.hidden = !n; take.hidden = !n || !env.selection;
      if (n) inp.placeholder = Array.from({ length: n }, (_, i) => i + 1).join(' ');
    };
    sel.addEventListener('change', syncType);
    take.addEventListener('click', () => {
      const p = (env.selection && env.selection()) || [];
      if (p.length < 2) { msg.textContent = 'Önce 3B görüntüde 2, 3 ya da 4 atoma tıklayın.'; return; }
      sel.value = { 2: 'distance', 3: 'angle', 4: 'dihedral' }[p.length];
      syncType();
      inp.value = p.map((i) => i + 1).join(' ');
      addDef();
    });
    function addDef() {
      msg.textContent = '';
      const type = sel.value;
      const d = { type, atoms: [] };
      if (NEED[type]) {
        const r = PA().parseAtoms(inp.value, (o.symbols || []).length || null);
        if (r.error) { msg.textContent = r.error; return; }
        if (r.atoms.length !== NEED[type]) { msg.textContent = `${NEED[type]} atom numarası yazın.`; return; }
        d.atoms = r.atoms;
      }
      if (!st.defs.some((q) => defKey(q) === defKey(d))) st.defs.push(d);
      paint();
    }
    add.addEventListener('click', addDef);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') addDef(); });
    let live = [];
    let turn = 0;
    async function paint() {
      const me = ++turn;
      const usable = st.defs.filter((d) => !d.type.startsWith('x:') || extra.some((e) => `x:${e.key}` === d.type));
      chips.textContent = '';
      for (const d of usable) {
        chips.append(h('span', { class: 'calc-track-chip', 'data-track-def': defKey(d) }, h('span', { text: label(d) }),
          h('button', { type: 'button', 'aria-label': 'Kaldır', title: 'Kaldır', text: '×', onclick: () => { st.defs = st.defs.filter((q) => q !== d); paint(); } })));
      }
      let fr = null;
      if (usable.some((d) => !d.type.startsWith('x:'))) {
        fr = await o.frames();
        if (me !== turn) return;
        if (!fr) { msg.textContent = 'Kareler okunamadı.'; fr = []; }
      }
      for (const p of live) p.destroy();
      live = [];
      plots.textContent = '';
      // Birimi ayrı olan büyüklükler ayrı grafiklerde
      const by = new Map();
      for (const d of usable) { const u = unitOf(d); if (!by.has(u)) by.set(u, []); by.get(u).push(d); }
      for (const [u, list] of by) {
        const holder = h('div', { class: 'calc-plot small', 'data-track-unit': u });
        plots.append(holder);
        const series = list.map((d) => {
          const y = d.type.startsWith('x:') ? extra.find((e) => `x:${e.key}` === d.type).y : values(fr, d);
          return { name: label(d), x: o.x.slice(0, y.length), y, markers: y.length <= 60 };
        });
        const plot = M3D.Plot.create(holder, {
          key: `track-${u}`, xLabel: o.xLabel, yLabel: list.length === 1 ? `${label(list[0])} (${u})` : u, integerX: !!o.integerX, series,
          ariaLabel: `${list.map(label).join(', ')} (${u})`, highlight: o.sel != null && o.sel() != null ? { s: 0, i: o.sel() } : null,
          tipX: o.tipX || null, tipY: (v, _i, s) => `${series[s].name}: ${U().fmt(v, u === '°' ? 1 : 3)} ${u}`, onPick: (_s, i) => o.onPick && o.onPick(i),
        });
        live.push(plot);
        env.addPlot(plot);
        if (env.saveOutput) {
          plots.append(h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Grafiği kaydet:' }), ['png', 'svg', 'csv'].map((k) => h('button', {
            type: 'button', class: 'btn ghost small', text: k.toUpperCase(), onclick: () => {
              const nm = `${o.base || 'yol'}-${{ Å: 'uzunluk', '°': 'aci' }[u] || 'ozellik'}.${k}`;
              return env.saveOutput(k === 'png' ? plot.toPNG(2) : k === 'svg' ? plot.toSVG() : plot.toCSV(), nm, k === 'png' ? 'dataurl' : 'text');
            } }))));
        }
      }
    }
    det.append(h('div', { class: 'calc-track-ctl' }, sel, inp, take, add), chips, msg, plots);
    det.addEventListener('toggle', () => { st.open = det.open; if (det.open && !live.length && st.defs.length) paint(); });
    syncType();
    box.append(det);
    if (st.open && st.defs.length) paint();
    return det;
  }

  M3D.CalcTrack = { values, unwrap, reactionForce, gyration, card, TYPES };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.CalcTrack;
})(typeof window !== 'undefined' ? window : globalThis);
