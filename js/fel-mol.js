/*
 * Serbest enerji stüdyosunun yapı görüntüleyicisi: yüzeyden seçilen kareleri gösterir, atlas için küçük resim üretir.
 *
 *   FelMol.create(kapsayıcı)            → { show(o), image(o), resize, clear, destroy }
 *     show({ struct, xyz:[Float32Array…], mode, region, keep })   ilk kare belirgin, kalanlar saydam
 *     image({ … , w, h })               → PNG veri adresi (ekran dışı tek görüntüleyici; yönü show ile aynı)
 *   FelMol.pdb(struct, kareler, { skip }) → PDB metni (birden çok karede MODEL kayıtları)
 *   FelMol.moving(struct, A, B)         → iki yapı arasında yer değiştiren kalıntıların atomları (Uint8Array) ve adları
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const WATER = new Set(['HOH', 'WAT', 'H2O', 'DOD', 'TIP3', 'TIP', 'SOL', 'TIP4', 'SPC', 'SPCE', 'T3P', 'T4P']);
  const CALM = '#94a3b8'; const MOVE = '#7c3aed';
  const cas = (s) => s.atoms.reduce((n, a) => n + (a.atom === 'CA' && !a.hetflag ? 1 : 0), 0);
  const isWater = (a) => WATER.has(String(a.resn || '').toUpperCase());

  /** Sabit sütunlu PDB; 99 999'dan büyük atom ve 9999'dan büyük kalıntı numaraları başa sarar. */
  function pdb(s, frames, { skip = null } = {}) {
    const out = []; const many = frames.length > 1;
    frames.forEach((x, m) => {
      if (many) out.push(`MODEL     ${String(m + 1).padStart(4)}`);
      for (let i = 0; i < s.atoms.length; i++) {
        const a = s.atoms[i]; if (skip && skip(a)) continue; const nm = String(a.atom || a.elem).slice(0, 4); const n4 = nm.length < 4 && a.elem.length < 2 ? ` ${nm}`.padEnd(4) : nm.padEnd(4);
        out.push(`${a.hetflag || !a.resn ? 'HETATM' : 'ATOM  '}${String((i + 1) % 100000).padStart(5)} ${n4} ${String(a.resn || 'MOL').slice(0, 3).padStart(3)} ${(a.chain || ' ').slice(0, 1)}${String((((a.resi || 1) % 10000) + 10000) % 10000).padStart(4)}    ${[0, 1, 2].map((c) => x[3 * i + c].toFixed(3).padStart(8)).join('')}  1.00  0.00          ${a.elem.toUpperCase().padStart(2)}`);
      }
      out.push(many ? 'ENDMDL' : 'TER');
    });
    out.push('END'); return `${out.join('\n')}\n`;
  }

  /** Aynı başvuruya hizalı iki yapıda kalıntı (küçük molekülde atom) başına yer değiştirme. */
  function moving(s, A, B, { min = 1.5 } = {}) {
    const G = new Map(); const big = cas(s) >= 4;
    s.atoms.forEach((a, i) => { if (a.elem === 'H' || isWater(a)) return; const k = big ? `${a.resn} ${a.resi}${a.chain ? `:${a.chain}` : ''}` : `${a.elem}${i + 1}`; if (!G.has(k)) G.set(k, []); G.get(k).push(i); });
    const L = [...G.entries()].map(([name, at]) => { let d = 0; for (const i of at) for (let c = 0; c < 3; c++) d += (A[3 * i + c] - B[3 * i + c]) ** 2; return { name, at, d: Math.sqrt(d / at.length) }; });
    const m = L.reduce((t, q) => t + q.d, 0) / Math.max(1, L.length); const sd = Math.sqrt(L.reduce((t, q) => t + (q.d - m) ** 2, 0) / Math.max(1, L.length)); const cut = Math.max(min, m + 0.5 * sd); const mask = new Uint8Array(s.atoms.length); const names = [];
    for (const q of L) if (q.d >= cut) { names.push(q.name); for (const i of q.at) mask[i] = 1; }
    return { mask, names, cut, max: L.length ? Math.max(...L.map((q) => q.d)) : 0 };
  }

  function create(el) {
    const doc = el.ownerDocument; let v = null; let off = null; let count = 0; let last = null;
    /** Ekrandaki sahnenin zemini saydamdır (rengini CSS verir); küçük resimler beyaz zeminlidir. */
    const make = (host, alpha) => { const q = root.$3Dmol.createViewer(host, { backgroundColor: 'white', backgroundAlpha: alpha, antialias: true, preserveDrawingBuffer: true }); q.setBackgroundColor(0xffffff, alpha); return q; };
    /** Yapı dar ve yüksek alanda da kenarlara taşmaz. */
    const fit = (q, ar) => { q.zoomTo(); q.zoom(Math.min(1, Math.max(0.35, ar)) * 0.94); };
    const live = () => (v = v || make(el, 0));
    /** Modelleri kurar; kare başına bir model. Değişen bölge, kimlik numarasıyla (serial) boyanır. */
    function fill(q, o) {
      q.removeAllModels(); q.removeAllShapes(); q.removeAllLabels(); const s = o.struct; const big = cas(s) >= 4; const skip = s.atoms.length > 1500 ? isWater : null; const reg = o.region;
      o.xyz.slice(0, o.max || 12).forEach((x, k) => {
        const m = q.addModel(pdb(s, [x], { skip }), 'pdb', { keepH: true }); const op = k ? 0.22 : 1; const thin = k ? 0.05 : 0.15;
        if (s.bonds && s.bonds.length && !skip) { const L = m.selectedAtoms({}); if (L.length === s.atoms.length) { for (const a of L) { a.bonds = []; a.bondOrder = []; } for (const [i, j] of s.bonds) { L[i].bonds.push(L[j].index); L[i].bondOrder.push(1); L[j].bonds.push(L[i].index); L[j].bondOrder.push(1); } } }
        const col = o.mode === 'region' && reg ? { colorfunc: (a) => (reg[a.serial - 1] ? MOVE : CALM) } : o.mode === 'chain' ? { colorscheme: 'chain' } : o.mode === 'elem' ? {} : { color: 'spectrum' };
        if (big) { m.setStyle({}, { cartoon: { ...(o.mode === 'elem' ? { color: '#8fb3d9' } : col), opacity: op } }); m.setStyle({ hetflag: true }, { stick: { radius: thin, colorscheme: 'greenCarbon', opacity: k ? 0.35 : 1 } }); if (!skip) m.setStyle({ resn: [...WATER] }, { line: { opacity: 0.4 } }); } else m.setStyle({}, { stick: { radius: thin, opacity: k ? 0.3 : 1, ...(o.mode === 'region' ? col : { colorscheme: 'Jmol' }) }, ...(k ? {} : { sphere: { scale: 0.22, ...(o.mode === 'region' ? col : { colorscheme: 'Jmol' }) } }) });
      });
      return o.xyz.length;
    }
    return {
      viewer: live,
      show(o) { const q = live(); const view = count && o.keep !== false && last === o.struct ? q.getView() : null; fill(q, o); if (view) q.setView(view); else fit(q, el.clientWidth / Math.max(1, el.clientHeight)); count++; last = o.struct; q.render(); el.dataset.shown = String(count); },
      image(o) {
        const w = o.w || 340; const h = o.h || 300; if (!off) { const d = doc.createElement('div'); d.className = 'fel-offscreen'; d.style.cssText = `position:absolute;left:-4000px;top:0;width:${w}px;height:${h}px`; doc.body.append(d); off = { d, v: make(d, 1) }; }
        fill(off.v, { ...o, max: o.max || 8 }); off.v.zoomTo(); if (v && count && last === o.struct) { const a = v.getView(); const b = off.v.getView(); for (let i = 4; i < 8; i++) b[i] = a[i]; off.v.setView(b); } off.v.zoom(1.15); off.v.render(); return { image: off.v.pngURI(), iw: w, ih: h };
      },
      png: () => (v ? v.pngURI() : null), clear() { if (v) { v.removeAllModels(); v.render(); } last = null; count = 0; delete el.dataset.shown; }, resize() { if (v) { v.resize(); v.render(); } }, zoom() { if (v) { fit(v, el.clientWidth / Math.max(1, el.clientHeight)); v.render(); } },
      destroy() { if (off) { off.d.remove(); off = null; } },
    };
  }

  M3D.FelMol = { create, pdb, moving, isWater };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.FelMol;
})(typeof window !== 'undefined' ? window : globalThis);
