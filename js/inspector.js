/*
 * Denetçi: seçili düğümün öznitelikleri (Kimlik, Düğüm, Özellikler, Protein, Yapı, Konum, Bağ …). Üstteki kutu
 * öznitelikleri süzer. Düzenlenebilen alanlar yapıya işlenir ve geçmişe yazılır; seçim yoksa belgenin özeti görünür.
 *
 *   M3D.Inspector.init({ viewer, bu, title, current })
 *   M3D.Inspector.refresh()
 *   M3D.Inspector.provide(f)            f() → bölümler | null (animatör seçili efektin alanlarını böyle verir)
 *   M3D.Inspector.SCALES, hydro(ölçek, kalıntı)   hidrofobiklik ölçekleri (saf)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const doc = root.document;

  const AA = ['ALA', 'ARG', 'ASN', 'ASP', 'CYS', 'GLN', 'GLU', 'GLY', 'HIS', 'ILE', 'LEU', 'LYS', 'MET', 'PHE', 'PRO', 'SER', 'THR', 'TRP', 'TYR', 'VAL'];
  /** Yayımlanmış ölçekler, AA sırasıyla; w: büyük değer daha hidrofobik mi (+1) hidrofilik mi (−1). */
  const SCALES = [
    { id: 'kd', name: 'Kyte, Doolittle, 1982', w: 1, unit: '', v: [1.8, -4.5, -3.5, -3.5, 2.5, -3.5, -3.5, -0.4, -3.2, 4.5, 3.8, -3.9, 1.9, 2.8, -1.6, -0.8, -0.7, -0.9, -1.3, 4.2] },
    { id: 'hw', name: 'Hopp, Woods, 1981', w: -1, unit: '', v: [-0.5, 3, 0.2, 3, -1, 0.2, 3, 0, -0.5, -1.8, -1.8, 3, -1.3, -2.5, 0, 0.3, -0.4, -3.4, -2.3, -1.5] },
    { id: 'ei', name: 'Eisenberg ve ark., 1984', w: 1, unit: '', v: [0.62, -2.53, -0.78, -0.9, 0.29, -0.85, -0.74, 0.48, -0.4, 1.38, 1.06, -1.5, 0.64, 1.19, 0.12, -0.18, -0.05, 0.81, 0.26, 1.08] },
    { id: 'ges', name: 'Engelman, Steitz, Goldman, 1986', w: 1, unit: 'kcal/mol', v: [1.6, -12.3, -4.8, -9.2, 2, -4.1, -8.2, 1, -3, 3.1, 2.8, -8.8, 3.4, 3.7, -0.2, 0.6, 1.2, 1.9, -0.7, 2.6] },
    { id: 'wwi', name: 'Wimley, White, 1996 (arayüz)', w: -1, unit: 'kcal/mol', v: [0.17, 0.81, 0.42, 1.23, -0.24, 0.58, 2.02, 0.01, 0.17, -0.31, -0.56, 0.99, -0.23, -1.13, 0.45, 0.13, 0.14, -1.85, -0.94, 0.07] },
    { id: 'wwo', name: 'Wimley, White, 1996 (oktanol)', w: -1, unit: 'kcal/mol', v: [0.5, 1.81, 0.85, 3.64, -0.02, 0.77, 3.63, 1.15, 0.11, -1.12, -1.25, 2.8, -0.67, -1.71, 0.14, 0.46, 0.25, -2.09, -0.71, -0.46] },
  ];
  const ALIAS = { MSE: 'MET', HSD: 'HIS', HSE: 'HIS', HSP: 'HIS', HID: 'HIS', HIE: 'HIS', HIP: 'HIS', CYX: 'CYS' };
  function hydro(id, resn) {
    const s = SCALES.find((x) => x.id === id) || SCALES[0];
    const k = AA.indexOf(ALIAS[resn] || resn);
    return k < 0 ? null : s.v[k];
  }
  const CHARGE = { ASP: -1, GLU: -1, LYS: 1, ARG: 1 };
  const KIND = { ASP: 'Asidik', GLU: 'Asidik', LYS: 'Bazik', ARG: 'Bazik', HIS: 'Bazik (zayıf)', SER: 'Polar', THR: 'Polar', ASN: 'Polar', GLN: 'Polar', CYS: 'Polar', TYR: 'Polar', GLY: 'Apolar', ALA: 'Apolar', VAL: 'Apolar', LEU: 'Apolar', ILE: 'Apolar', PRO: 'Apolar', MET: 'Apolar', PHE: 'Apolar', TRP: 'Apolar' };

  const KEY = 'molview.denetci';
  let opts = { scale: 'kd', rel: false, shut: {} };
  try { const o = JSON.parse(root.localStorage.getItem(KEY) || 'null'); if (o && typeof o === 'object') opts = { scale: SCALES.some((s) => s.id === o.scale) ? o.scale : 'kd', rel: !!o.rel, shut: o.shut && typeof o.shut === 'object' ? o.shut : {} }; } catch { /* bozuk kayıt */ }
  const keep = () => { try { root.localStorage.setItem(KEY, JSON.stringify(opts)); } catch { /* depolama kapalı */ } };

  let env = null;
  let box = null;
  let q = '';
  let provider = null;
  const nf = (v, d = 2) => (Number.isFinite(v) ? v.toLocaleString(M3D.I18N ? M3D.I18N.locale : 'tr-TR', { maximumFractionDigits: d }) : '—');
  const C = () => M3D.CHEM || {};
  const ro = (id, label, value, o = {}) => ({ id, label, type: 'ro', value, ...o });

  /* ---------- atom kümesinin ölçüleri ---------- */
  function measureOf(atoms, idx) {
    const S = M3D.Selection;
    const W = C().ATOMIC_MASS || {};
    const n = {};
    let mass = 0;
    const c = [0, 0, 0];
    for (const i of idx) { const a = atoms[i]; const e = S.elem(a); n[e] = (n[e] || 0) + 1; mass += Number(W[e]) || 0; c[0] += a.x; c[1] += a.y; c[2] += a.z; }
    const mid = c.map((v) => v / Math.max(1, idx.length));
    let r2 = 0;
    for (const i of idx) { const a = atoms[i]; r2 += (a.x - mid[0]) ** 2 + (a.y - mid[1]) ** 2 + (a.z - mid[2]) ** 2; }
    const order = Object.keys(n).sort((x, y) => (x === 'C' ? -2 : x === 'H' ? -1 : 0) - (y === 'C' ? -2 : y === 'H' ? -1 : 0) || x.localeCompare(y));
    const sub = (v) => String(v).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[d]);
    return { mass, mid, rg: Math.sqrt(r2 / Math.max(1, idx.length)), formula: order.map((e) => e + (n[e] > 1 ? sub(n[e]) : '')).join(''), heavy: idx.filter((i) => S.elem(atoms[i]) !== 'H').length };
  }

  /* ---------- düzenleme ---------- */
  const A = () => env.viewer.atoms;
  function shift(idx, d, name) {
    const on = new Set(idx);
    env.bu.moveTo(A().flatMap((a, i) => (on.has(i) ? [a.x + d[0], a.y + d[1], a.z + d[2]] : [a.x, a.y, a.z])), name || 'Konumu değiştir');
  }
  /** Bağ uzunluğu, açı ya da dihedral: atomların küçük tarafı taşınır. */
  function geom(sel, value) {
    const B = M3D.Build;
    const m = env.bu.model();
    const out = sel.length === 2 ? B.setDistance(m, ...sel, value) : sel.length === 3 ? B.setAngle(m, ...sel, value) : B.setDihedral(m, ...sel, value);
    env.bu.commit(out, { keepSel: true, name: ['Bağ uzunluğunu değiştir', 'Açıyı değiştir', 'Dihedrali değiştir'][sel.length - 2] });
  }

  /* ---------- bölümler ---------- */
  function nodeRows(idx, label) {
    const V = env.viewer;
    const hid = idx.filter((i) => V.hiddenAtoms.has(i)).length;
    const X = M3D.Extras ? M3D.Extras.get() : { tint: [] };
    const t = X.tint.find((x) => x.atoms.includes(idx[0]));
    return [
      { id: 'vis', label: 'Görünür', type: 'check', value: !hid, mixed: hid > 0 && hid < idx.length, set: (v) => { V.setAtomsHidden(idx, !v); M3D.History.push(`${T(v ? 'Göster' : 'Gizle')}: ${label}`, 'hide'); M3D.SceneTree.refresh(); refresh(); } },
      { id: 'tint', label: 'Renk', type: 'color', value: t ? t.color : null, set: (v) => { M3D.SceneTree.tint(idx, v, `${T(v ? 'Renk ver' : 'Rengi kaldır')}: ${label}`); refresh(); } },
    ];
  }
  function posRows(idx, m) {
    const rel = opts.rel;
    return [
      { id: 'rel', label: 'Göreli konum', type: 'check', value: rel, hint: 'Açıkken yazılan değer şu anki konuma eklenir', set: (v) => { opts.rel = v; keep(); refresh(); } },
      ...['x', 'y', 'z'].map((k, i) => ({ id: `p${k}`, label: k, raw: true, type: 'num', unit: 'Å', step: 0.1, value: rel ? 0 : Number(m.mid[i].toFixed(3)), set: (v) => { const d = [0, 0, 0]; d[i] = opts.rel ? v : v - m.mid[i]; if (Math.abs(d[i]) > 1e-6) shift(idx, d); } })),
    ];
  }
  function residueSections(R, idx) {
    const at = A();
    const r = R[0];
    const rn = String(r.resn || '').toUpperCase();
    const one = R.length === 1;
    const m = measureOf(at, idx);
    const V = env.viewer;
    const vals = R.map((x) => hydro(opts.scale, String(x.resn).toUpperCase())).filter((v) => v != null);
    const s = SCALES.find((x) => x.id === opts.scale);
    const I = M3D.Selection.index(at);
    const near = (d) => { // zincirdeki komşu kalıntı
      const all = [...I.residues.values()].filter((x) => (x.chain || '') === (r.chain || '') && !at[x.atoms[0]].hetflag === !at[r.atoms[0]].hetflag);
      const k = all.findIndex((x) => x.atoms[0] === r.atoms[0]);
      const t = all[k + d];
      if (t) { M3D.Selection.set(t.atoms); M3D.SceneTree.reveal(t.atoms[0]); }
    };
    const out = [{ id: 'kimlik', title: 'Kimlik', rows: [ro('ad', 'Ad', one ? `${rn} ${r.resi}` : `${R.length} ${T('kalıntı')}`), ro('tur', 'Tür', T(at[r.atoms[0]].hetflag ? 'Ligand' : KIND[ALIAS[rn] || rn] ? 'Amino asit' : 'Kalıntı'))] },
      { id: 'dugum', title: 'Düğüm', rows: nodeRows(idx, one ? `${rn} ${r.resi}` : `${R.length} ${T('kalıntı')}`) }];
    if (vals.length) {
      out.push({
        id: 'ozellik', title: 'Özellikler', rows: [
          ro('hyd', one ? 'Hidrofobiklik' : 'Ortalama hidrofobiklik', `${nf(vals.reduce((a, b) => a + b, 0) / vals.length)}${s.unit ? ` ${s.unit}` : ''}`, { hint: s.w > 0 ? 'Büyük değer daha hidrofobik' : 'Küçük değer daha hidrofobik' }),
          { id: 'scale', label: 'Hidrofobiklik ölçeği', type: 'select', value: opts.scale, options: SCALES.map((x) => [x.id, x.name]), set: (v) => { opts.scale = v; keep(); refresh(); } },
          ro('yuk', 'Yan zincir yükü (pH 7)', (() => { const c = R.reduce((a, x) => a + (CHARGE[ALIAS[String(x.resn).toUpperCase()] || String(x.resn).toUpperCase()] || 0), 0); return c > 0 ? `+${c}` : String(c).replace('-', '−'); })()),
          one ? ro('pol', 'Yan zincir polaritesi', T(KIND[ALIAS[rn] || rn] || '—')) : null,
        ],
      });
    }
    const ch = [...new Set(R.map((x) => x.chain || '–'))];
    const rows = [ro('zincir', 'Zincir', ch.join(', '), { raw: true })];
    if (one) rows.push({ id: 'resi', label: 'Kalıntı sıra numarası', type: 'step', value: String(r.resi), prev: () => near(-1), next: () => near(1), jump: (v) => { const l = M3D.Selection.query(at, `${T('zincir')} ${r.chain || ''} ve ${T('kalıntı')} ${v}`) || []; if (l.length) M3D.Selection.set(l); }, hint: 'Oklar zincirdeki önceki ya da sonraki kalıntıya geçer' });
    if (one && M3D.Protein && !at[r.atoms[0]].hetflag && at.length < 30000) {
      const p = angles().find((x) => (x.res.chain || '') === (r.chain || '') && String(x.res.resi) === String(r.resi));
      if (p) rows.push(ro('phi', 'φ', Number.isFinite(p.phi) ? `${nf(p.phi, 1)}°` : '—', { raw: true }), ro('psi', 'ψ', Number.isFinite(p.psi) ? `${nf(p.psi, 1)}°` : '—', { raw: true }));
    }
    const ss = at[r.atoms[0]].ss;
    if (one && !at[r.atoms[0]].hetflag) rows.push(ro('ss', 'İkincil yapı', T(ss === 'h' ? 'Sarmal' : ss === 's' ? 'Tabaka' : 'Kıvrım')));
    const b = idx.map((i) => Number(at[i].b)).filter(Number.isFinite);
    if (b.length) rows.push(ro('b', 'Ortalama B faktörü', `${nf(b.reduce((x, y) => x + y, 0) / b.length, 1)} Å²`));
    out.push({ id: 'protein', title: V.info && V.info.isMacro ? 'Protein' : 'Kalıntı', rows },
      { id: 'yapi', title: 'Yapı', rows: [one ? ro('rt', 'Kalıntı türü', T(((C().AMINO || {})[rn] || [])[0] || (C().NUCLEIC || {})[rn] || rn)) : null, ro('n', 'Atom', nf(idx.length, 0)), ro('hv', 'Ağır atom', nf(m.heavy, 0)), ro('f', 'Formül', m.formula, { raw: true }), ro('mk', 'Kütle', `${nf(m.mass)} g/mol`), one ? null : ro('rg', 'Dönme yarıçapı', `${nf(m.rg)} Å`)] },
      { id: 'konum', title: 'Konum', rows: posRows(idx, m) });
    return { title: `${T('Kalıntı')} (${R.length})`, sections: out };
  }
  let ang = null;
  function angles() {
    const at = A();
    if (ang && ang.at === at) return ang.list;
    let l = [];
    try { l = M3D.Protein.phiPsi(M3D.Protein.residues(at)); } catch { /* eksik omurga */ }
    ang = { at, list: l };
    return l;
  }
  function atomSections(idx) {
    const at = A();
    const macro = env.viewer.info && env.viewer.info.isMacro;
    const m = measureOf(at, idx);
    const S = M3D.Selection;
    const lab = idx.length === 1 ? S.label(at, idx[0]) : `${idx.length} ${T('atom')}`;
    const out = [];
    if (idx.length === 1) {
      const a = at[idx[0]];
      const el = S.elem(a);
      const q0 = macro ? null : (env.bu.model().atoms[idx[0]] || {}).charge || 0;
      const nb = S.index(at).nb[idx[0]];
      out.push({ id: 'kimlik', title: 'Kimlik', rows: [ro('ad', 'Ad', a.resn && a.atom ? a.atom : `${el}${idx[0] + 1}`, { raw: true }), ro('sira', 'Sıra', `${idx[0] + 1} / ${at.length}`, { raw: true })] },
        { id: 'dugum', title: 'Düğüm', rows: nodeRows(idx, lab) },
        { id: 'ozellik', title: 'Özellikler', rows: [
          macro ? ro('el', 'Element', T((C().ELEMENT_NAMES || {})[el] || el)) : { id: 'el', label: 'Element', type: 'select', value: el, options: [...new Set([el, 'H', 'B', 'C', 'N', 'O', 'F', 'Si', 'P', 'S', 'Cl', 'Br', 'I'])].map((e) => [e, `${e} – ${T((C().ELEMENT_NAMES || {})[e] || e)}`]), set: (v) => env.bu.setElement(v) },
          macro ? null : { id: 'q', label: 'Biçimsel yük', type: 'num', step: 1, min: -4, max: 4, value: q0, set: (v) => env.bu.setCharge(Math.round(v)) },
          ro('nb', 'Bağlı atom', String(nb.length)), ro('w', 'Atom kütlesi', `${nf(m.mass, 3)} g/mol`),
          Number.isFinite(Number(a.b)) && macro ? ro('b', 'B faktörü', `${nf(Number(a.b), 1)} Å²`) : null] });
      if (String(a.resn || '').trim()) out.push({ id: 'protein', title: 'Protein', rows: [ro('res', 'Kalıntı', `${a.resn} ${a.resi}`, { raw: true }), ro('zincir', 'Zincir', a.chain || '–', { raw: true })] });
    } else {
      out.push({ id: 'kimlik', title: 'Kimlik', rows: [ro('ad', 'Seçim', lab)] }, { id: 'dugum', title: 'Düğüm', rows: nodeRows(idx, lab) },
        { id: 'yapi', title: 'Yapı', rows: [ro('f', 'Formül', m.formula, { raw: true }), ro('hv', 'Ağır atom', nf(m.heavy, 0)), ro('mk', 'Kütle', `${nf(m.mass)} g/mol`), ro('rg', 'Dönme yarıçapı', `${nf(m.rg)} Å`)] });
    }
    // İki, üç ya da dört atom: uzunluk, açı, dihedral
    if (idx.length >= 2 && idx.length <= 4) {
      const P = { atoms: idx.map((i) => at[i]) };
      const B = M3D.Build;
      const k = idx.length;
      const v = k === 2 ? B.distance(P, 0, 1) : k === 3 ? B.angle(P, 0, 1, 2) : B.dihedral(P, 0, 1, 2, 3);
      const rows = [];
      if (!macro && k === 2) {
        const bi = B.bondIndex(env.bu.model(), idx[0], idx[1]);
        rows.push({ id: 'ord', label: 'Bağ derecesi', type: 'select', value: String(bi >= 0 ? env.bu.model().bonds[bi].o : 0), options: [['0', 'Bağ yok'], ['1', 'Tekli'], ['2', 'İkili'], ['3', 'Üçlü'], ['4', 'Aromatik']], set: (o) => env.bu.bondOrder(Number(o)) });
      }
      const g = { id: 'geo', label: ['Uzunluk', 'Açı', 'Dihedral'][k - 2], type: macro ? 'ro' : 'num', step: k === 2 ? 0.01 : 1, unit: k === 2 ? 'Å' : '°', value: macro ? `${nf(v, k === 2 ? 3 : 1)} ${k === 2 ? 'Å' : '°'}` : Number(v.toFixed(k === 2 ? 3 : 1)), set: (x) => geom(idx, x) };
      rows.push(g);
      out.push({ id: 'bag', title: k === 2 ? 'Bağ' : 'Geometri', rows });
    }
    out.push({ id: 'konum', title: idx.length > 1 ? 'Konum (merkez)' : 'Konum', rows: posRows(idx, m) });
    return { title: `${T('Atom')} (${idx.length})`, sections: out };
  }
  const swap = (key, id, p, name) => { M3D.Extras.change((x) => { x[key] = x[key].map((y) => (y.id === id ? { ...y, ...p } : y)); }, name, 'doc'); refresh(); };
  function nodeSections(f) {
    const n = f.ref;
    const X = M3D.Extras.get();
    const V = env.viewer;
    const nameRow = (key, label = 'Ad', k = 'name') => ({ id: 'ad', label, type: 'text', value: n[k], set: (v) => { if (v.trim()) swap(key, n.id, { [k]: v.trim() }, `${T('Yeniden adlandır')}: ${v.trim()}`); } });
    if (f.kind === 'model' && f.overlay != null) {
      const o = V.overlays.find((x) => x.id === f.overlay);
      if (!o) return null;
      const m = measureOf(o.atoms, o.atoms.map((_a, i) => i));
      return { title: `${T('Ek yapı')} (1)`, sections: [{ id: 'kimlik', title: 'Kimlik', rows: [ro('ad', 'Ad', o.label, { raw: true })] },
        { id: 'dugum', title: 'Düğüm', rows: [{ id: 'vis', label: 'Görünür', type: 'check', value: o.visible, set: (v) => { env.overlayShow(o.id, v); refresh(); } }, ro('renk', 'Renk', o.color, { swatch: o.color, raw: true })] },
        { id: 'yapi', title: 'Yapı', rows: [ro('n', 'Atom', nf(o.atoms.length, 0)), ro('f', 'Formül', m.formula, { raw: true }), ro('mk', 'Kütle', `${nf(m.mass)} g/mol`)] },
        { id: 'konum', title: 'Konum (merkez)', rows: [...['x', 'y', 'z'].map((k, i) => ro(`p${k}`, k, `${nf(m.mid[i], 3)} Å`, { raw: true })), { id: 'go', type: 'button', label: 'Taşı aracıyla yerleştir', run: () => { M3D.MoveTool.target(o.id); M3D.MoveTool.set('move'); } }] }] };
    }
    const fresh = (key) => X[key].find((y) => y.id === n.id);
    if (f.kind === 'note') {
      const c = fresh('notes');
      if (!c) return null;
      return { title: `${T('Not')} (1)`, sections: [{ id: 'kimlik', title: 'Kimlik', rows: [{ id: 'txt', label: 'Metin', type: 'text', value: c.text, set: (v) => { if (v.trim()) swap('notes', c.id, { text: v.trim() }, T('Notu düzenle')); } }] },
        { id: 'dugum', title: 'Düğüm', rows: [{ id: 'vis', label: 'Görünür', type: 'check', value: !c.hidden, set: (v) => swap('notes', c.id, { hidden: !v }, T(v ? 'Göster' : 'Gizle')) }, { id: 'renk', label: 'Renk', type: 'color', value: c.color, fixed: true, set: (v) => swap('notes', c.id, { color: v }, T('Notu düzenle')) }, ro('n', 'Bağlı atom', nf(c.atoms.length, 0))] }] };
    }
    if (f.kind === 'conf') {
      const c = fresh('confs');
      if (!c) return null;
      const at = A();
      let rms = null;
      if (c.xyz.length === at.length * 3 && at.length > 2) { try { rms = M3D.Align.superpose(at.map((_a, i) => ({ x: c.xyz[3 * i], y: c.xyz[3 * i + 1], z: c.xyz[3 * i + 2] })), at).rmsd; } catch { rms = null; } }
      return { title: `${T('Konformasyon')} (1)`, sections: [{ id: 'kimlik', title: 'Kimlik', rows: [nameRow('confs')] }, { id: 'yapi', title: 'Yapı', rows: [ro('n', 'Atom', nf(c.xyz.length / 3, 0)), ro('rms', 'Şu anki yapıya RMSD', rms == null ? '—' : `${nf(rms, 3)} Å`), { id: 'go', type: 'button', label: 'Bu konuma geç', run: () => env.conf(c) }] }] };
    }
    if (f.kind === 'path') { const p = fresh('paths'); return p && { title: `${T('Yol')} (1)`, sections: [{ id: 'kimlik', title: 'Kimlik', rows: [nameRow('paths')] }, { id: 'yapi', title: 'Yapı', rows: [ro('n', 'Atom', nf(p.frames[0].length / 3, 0)), ro('k', 'Kare', nf(p.frames.length, 0))] }] }; }
    if (f.kind === 'set') return null;
    if (f.kind === 'camera') {
      const v = n.view;
      return { title: `${T('Kamera')} (1)`, sections: [{ id: 'kimlik', title: 'Kimlik', rows: [{ id: 'ad', label: 'Ad', type: 'text', value: n.name, set: (t) => { if (t.trim()) { n.name = t.trim(); env.touch(); M3D.SceneTree.refresh(); } } }] },
        { id: 'kamera', title: 'Kamera', rows: [ro('uz', 'Uzaklık', `${nf(150 - v[3], 1)} Å`), ...['x', 'y', 'z'].map((k, i) => ro(`h${k}`, `${T('Hedef')} ${k}`, `${nf(-v[i], 2)} Å`, { raw: true })), ro('iz', 'İzdüşüm', T(n.state && n.state.ortho ? 'Ortografik' : 'Perspektif')),
          { id: 'go', type: 'button', label: 'Bu görünüme geç', run: () => env.view(n) }] }] };
    }
    if (f.kind === 'show') {
      const s = fresh('shows');
      return s && { title: `${T('Sunum')} (1)`, sections: [{ id: 'kimlik', title: 'Kimlik', rows: [nameRow('shows')] }, { id: 'yapi', title: 'Sunum', rows: [ro('k', 'Efekt', nf(s.items.length, 0)), ro('fr', 'Kare', nf(s.end - s.begin + 1, 0)), ro('sn', 'Süre', `${nf((s.end - s.begin) * s.dt, 2)} s`), { id: 'go', type: 'button', label: 'Animatörde aç', run: () => M3D.AnimUI.pick(s.id) }] }] };
    }
    return null;
  }
  function docSections() {
    const cur = env.current();
    if (!cur) return null;
    const at = A();
    const V = env.viewer;
    const I = V.info || cur.info;
    const m = measureOf(at, at.map((_a, i) => i));
    const rows = [ro('f', 'Formül', m.formula, { raw: true }), ro('n', 'Atom', nf(at.length, 0)), ro('mk', 'Kütle', `${nf(m.mass)} g/mol`)];
    if (I.isMacro) { const S = M3D.Selection.index(at); rows.push(ro('z', 'Zincir', nf(S.chains.size, 0)), ro('r', 'Kalıntı', nf([...S.residues.values()].filter((r) => !at[r.atoms[0]].hetflag).length, 0))); }
    rows.push(ro('rg', 'Dönme yarıçapı', `${nf(m.rg)} Å`));
    const st = V.state;
    const reps = [['ballstick', 'Top-çubuk'], ['stick', 'Çubuk'], ['line', 'Tel'], ['spacefill', 'Van der Waals'], ...(I.isMacro ? [['cartoon', 'Kurdele'], ['cartoon-sc', 'Kurdele + yan zincir'], ['trace', 'Omurga izi']] : [])];
    return { title: `${T('Belge')} (1)`, sections: [{ id: 'kimlik', title: 'Kimlik', rows: [ro('ad', 'Ad', env.title(), { raw: true }), ro('bicim', 'Biçim', String(cur.entry.format || '').toUpperCase(), { raw: true })] },
      { id: 'yapi', title: 'Yapı', rows },
      { id: 'gosterim', title: 'Gösterim', rows: [{ id: 'rep', label: 'Biçim', type: 'select', value: V.effectiveRep(), options: reps, set: (v) => env.update({ rep: v }) }, { id: 'hh', label: 'Hidrojenler', type: 'check', value: !!st.showH, set: (v) => env.update({ showH: v }) }, { id: 'fog', label: 'Derinlik sisi', type: 'num', min: 0, max: 100, step: 5, value: st.fog || 0, set: (v) => env.update({ fog: v }) }, { id: 'ortho', label: 'Ortografik izdüşüm', type: 'check', value: !!st.ortho, set: (v) => env.update({ ortho: v }) }] },
      { id: 'ek', title: 'Belge ekleri', rows: [['groups', 'Adlı grup'], ['notes', 'Not'], ['confs', 'Konformasyon'], ['shows', 'Sunum']].map(([k, t]) => ro(k, t, nf(M3D.Extras.get()[k].length, 0))).concat([ro('cam', 'Kamera', nf((V.views || []).length, 0))]) }] };
  }

  /** Gösterilecek bölümler: { title, sections: [{ id, title, rows }] } ya da null. */
  function content() {
    if (!env || !env.current()) return null;
    const p = provider && provider();
    if (p) return p;
    const idx = M3D.Selection.get();
    const f = M3D.SceneTree ? M3D.SceneTree.focus : null;
    if (f && f.kind !== 'set') { const r = nodeSections(f); if (r) return r; }
    if (!idx.length) return docSections();
    const at = A();
    const d = M3D.Selection.describe(at, idx);
    if (d.residues && d.residues.length) return residueSections(d.residues, idx);
    return atomSections(idx);
  }

  /* ---------- çizim ---------- */
  function field(r) {
    const h = M3D.h;
    const id = `in-${r.id}`;
    const num = (v) => Number(String(v).replace(',', '.'));
    const guard = (fn) => (e) => { if (drawing) return; try { fn(e); } catch (x) { env.toast(String((x && x.message) || x), 'error'); refresh(); } };
    switch (r.type) {
      case 'text': return h('input', { type: 'text', id, class: 'dk-in', maxlength: '200', prop: { value: r.value }, onchange: guard((e) => r.set(e.target.value)) });
      case 'num': return h('span', { class: 'in-num' }, h('input', { type: 'number', id, class: 'dk-in', step: r.step || 'any', min: r.min, max: r.max, prop: { value: String(r.value) }, onchange: guard((e) => { const v = num(e.target.value); if (Number.isFinite(v)) r.set(Math.max(r.min ?? -Infinity, Math.min(r.max ?? Infinity, v))); }) }), r.unit ? h('span', { class: 'muted', text: r.unit }) : null);
      case 'select': return h('select', { id, class: 'dk-in', onchange: guard((e) => r.set(e.target.value)) }, ...r.options.map(([v, t]) => h('option', { value: v, text: T(t), prop: { selected: v === r.value } })));
      case 'check': return h('input', { type: 'checkbox', id, class: 'in-ck', prop: { checked: !!r.value, indeterminate: !!r.mixed }, onchange: guard((e) => r.set(e.target.checked)) });
      case 'color': return h('span', { class: 'in-num' }, h('input', { type: 'color', id, class: 'in-color', prop: { value: r.value || '#8a94a3' }, onchange: guard((e) => r.set(e.target.value)) }), r.value && !r.fixed ? h('button', { type: 'button', class: 'dk-btn', title: T('Rengi kaldır'), 'aria-label': T('Rengi kaldır'), text: '✕', onclick: () => r.set(null) }) : h('span', { class: 'muted', text: r.value ? '' : T('Kendiliğinden') }));
      case 'step': return h('span', { class: 'in-num' }, h('button', { type: 'button', class: 'dk-btn', id: `${id}-prev`, title: T('Önceki'), 'aria-label': T('Önceki'), text: '‹', onclick: r.prev }), h('input', { type: 'text', id, class: 'dk-in', prop: { value: r.value }, onchange: (e) => r.jump(e.target.value) }), h('button', { type: 'button', class: 'dk-btn', id: `${id}-next`, title: T('Sonraki'), 'aria-label': T('Sonraki'), text: '›', onclick: r.next }));
      default: return h('span', { class: 'in-ro', id }, r.swatch ? h('i', { class: 'st-dot', style: `background:${r.swatch}` }) : null, String(r.value ?? '—'));
    }
  }
  let timer = 0;
  // Bir kutuya yazılırken gelen yenileme, yazılan değeri silmesin diye değer girilene ya da kutudan çıkılana kadar bekler
  let typing = null; // yazılmakta olan kutu
  let late = false; // bekleyen yenileme
  let drawing = false; // kutular değiştirilirken gelen change/blur olayları değeri uygulamaz
  let shown = '';
  const target = () => { const l = M3D.Selection.get(); return `${l.length}:${l[0]}:${l[l.length - 1]}`; };
  function settle() {
    typing = null;
    if (late) { late = false; refresh(); }
  }
  function refresh() {
    if (!box || box.hidden) return;
    if (timer) return;
    timer = root.requestAnimationFrame(() => { timer = 0; draw(); });
  }
  function draw() {
    const body = box.querySelector('.in-body');
    const now = target();
    if (typing && doc.activeElement === typing && body.contains(typing) && now === shown) { late = true; return; }
    typing = null;
    late = false;
    shown = now;
    drawing = true;
    try { paint(body); } finally { drawing = false; }
  }
  function paint(body) {
    const act = doc.activeElement && body.contains(doc.activeElement) ? doc.activeElement.id : null;
    const top = body.scrollTop;
    let c = null;
    try { c = content(); } catch (e) { console.error(e); }
    box.querySelector('.in-title').textContent = c ? c.title : '';
    if (!c) { body.replaceChildren(M3D.h('p', { class: 'dk-empty', text: T('Seçili düğüm yok.') })); return; }
    const f = q.toLocaleLowerCase('tr');
    const els = [];
    for (const s of c.sections) {
      let rows = s.rows.filter(Boolean);
      if (f) rows = rows.filter((r) => `${T(s.title)} ${T(r.label)}`.toLocaleLowerCase('tr').includes(f));
      if (!rows.length) continue;
      const open = f ? true : !opts.shut[s.id];
      els.push(M3D.h('section', { class: 'in-sec', 'data-sec': s.id }, M3D.h('button', { type: 'button', class: 'in-head', 'aria-expanded': String(open), onclick: () => { opts.shut[s.id] = open; keep(); draw(); } }, M3D.h('i', { class: `st-tw${open ? ' open' : ''}`, 'aria-hidden': 'true' }), M3D.h('span', { text: T(s.title) })),
        open ? M3D.h('div', { class: 'in-rows' }, ...rows.map((r) => (r.type === 'button' ? M3D.h('div', { class: 'in-row wide' }, M3D.h('button', { type: 'button', class: 'btn ghost small', id: `in-${r.id}`, text: T(r.label), onclick: r.run })) : M3D.h('div', { class: 'in-row', title: r.hint ? T(r.hint) : null }, M3D.h('label', { for: `in-${r.id}`, text: T(r.label) }), field(r))))) : null));
    }
    body.replaceChildren(...(els.length ? els : [M3D.h('p', { class: 'dk-empty', text: T('Eşleşen öznitelik yok.') })]));
    body.scrollTop = top;
    if (act) { const e = doc.getElementById(act); if (e) e.focus({ preventScroll: true }); }
  }

  function init(o) {
    env = o;
    box = doc.getElementById('insp-pane');
    if (!box) return;
    const h = M3D.h;
    const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
    box.append(h('div', { class: 'in-top' },
      h('button', { type: 'button', class: 'dk-btn', id: 'in-fold', title: T('Bölümleri aç ya da kapat'), 'aria-label': T('Bölümleri aç ya da kapat'), html: svg('<path d="M5 6h14M5 12h14M5 18h14"/><path d="m16 9 2.500-3L21 9"/>'), onclick: () => { const c = content(); if (!c) return; const any = c.sections.some((s) => !opts.shut[s.id]); for (const s of c.sections) opts.shut[s.id] = any; keep(); draw(); } }),
      h('button', { type: 'button', class: 'dk-btn', id: 'in-copy', title: T('Öznitelikleri kopyala'), 'aria-label': T('Öznitelikleri kopyala'), html: svg('<rect x="8" y="8" width="11" height="12" rx="1.500"/><path d="M5 16V5.500A1.500 1.500 0 0 1 6.500 4H15"/>'), onclick: () => { const c = content(); if (c) root.navigator.clipboard.writeText(c.sections.map((s) => `${T(s.title)}\n${s.rows.filter((r) => r && r.type !== 'button').map((r) => `  ${T(r.label)}\t${r.value ?? ''}`).join('\n')}`).join('\n')).then(() => env.toast(T('Öznitelikler kopyalandı.')), () => env.toast(T('Kopyalanamadı.'), 'error')); } }),
      h('input', { type: 'search', id: 'in-q', class: 'dk-in', placeholder: T('Öznitelik süz…'), 'aria-label': T('Öznitelik süz'), oninput: (e) => { q = e.target.value.trim(); draw(); } })),
      h('div', { class: 'in-title' }), h('div', { class: 'in-body' }));
    const body = box.querySelector('.in-body');
    body.addEventListener('input', (e) => { if (!drawing && /^(text|number)$/.test(e.target.type)) typing = e.target; }, true);
    body.addEventListener('change', () => { if (!drawing) settle(); }, true);
    body.addEventListener('focusout', (e) => { if (!drawing && e.target === typing) settle(); });
    o.bu.onChange(refresh);
    if (M3D.SceneTree) M3D.SceneTree.onFocus(refresh);
    if (M3D.Extras) M3D.Extras.onChange(refresh);
    if (M3D.Panels) M3D.Panels.onChange(refresh);
    if (M3D.History) M3D.History.onChange(refresh);
    refresh();
  }

  M3D.Inspector = { init, refresh, content, SCALES, hydro, AA, provide(f) { provider = f; }, relabel: draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Inspector;
})(typeof window !== 'undefined' ? window : globalThis);
