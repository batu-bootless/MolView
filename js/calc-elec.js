/*
 * Hesap sonuçları: Orbitaller · Yüzeyler · Yükler ve bağlar · Elektrik sekmeleri (elektronik yapı).
 *
 * Saf veri işlevleri (extractElec, orbitalSets, levelRows, levelDiagramSVG, hbonds, chargeColor, *Rows, *CSV,
 * contourSVG …) DOM kullanmaz; birim testleri doğrudan sınar. Hacim verisi (küp) js/cube.js ile okunur.
 *
 * Sekme çizicileri (renderOrbitals, renderSurfaces, renderCharges, renderElectric) calc-results.js'nin panelinde
 * çağrılır; 3B sahne katmanları (yüzeyler, yük renkleri ve etiketleri, dipol oku, hidrojen bağları), küp üretimi ve
 * dosya kaydetme env üzerinden (calc-ui.js) yapılır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const C = () => M3D.Cube || (typeof require === 'function' ? require('./cube.js') : null);
  const U = () => M3D.QMUnits;

  const EH_EV = 27.211386245988;
  const KCAL = 627.5094740631;
  const AU_ANG3 = 0.529177210903 ** 3;
  const DEG_TOL_EV = 0.01; // dejenerelik: bu kadar yakın enerjiler aynı düzey sayılır
  const Z = { H: 1, He: 2, Li: 3, Be: 4, B: 5, C: 6, N: 7, O: 8, F: 9, Ne: 10, Na: 11, Mg: 12, Al: 13, Si: 14, P: 15, S: 16, Cl: 17, Ar: 18, K: 19, Ca: 20, Br: 35, I: 53 };
  const T = (tr, en) => (M3D.I18N && M3D.I18N.lang === 'en' ? en : tr);

  const SCHEMES = [
    { key: 'mulliken', label: 'Mulliken', note: 'Temel sete çok duyarlı; yalnız eğilim için' },
    { key: 'lowdin', label: 'Löwdin', note: 'Simetrik ortogonal temelde nüfus' },
    { key: 'hirshfeld', label: 'Hirshfeld', note: 'Serbest atom yoğunluklarıyla paylaşım; küçük değerler verir' },
    { key: 'cm5', label: 'CM5', note: 'Hirshfeld + deneysel dipollere uydurulmuş düzeltme' },
    { key: 'npa', label: 'NPA', note: 'Doğal nüfus analizi (doğal atom orbitalleri)' },
    { key: 'iao', label: 'IAO', note: 'İçsel atom orbitalleriyle nüfus' },
    { key: 'mk', label: 'MK', note: 'Merz–Kollman noktalarında ESP uydurma' },
    { key: 'chelpg', label: 'CHelpG', note: 'Düzenli ızgarada ESP uydurma' },
    { key: 'resp', label: 'RESP', note: 'Kısıtlı ESP uydurma (kuvvet alanı yükleri)' },
  ];
  const SCHEME_LABEL = Object.fromEntries(SCHEMES.map((s) => [s.key, s.label]));

  /* ---------- Saf veri işlevleri ---------- */

  const steps = (result) => ((result && result.steps) || []).filter((s) => s && s.ok !== false);
  /** Bir alanın son geçtiği adım (çok adımlı işte özellikler farklı adımlarda olabilir). */
  function lastWith(result, key) {
    const s = steps(result);
    for (let i = s.length - 1; i >= 0; i--) if (s[i][key] != null) return s[i];
    return null;
  }

  /** Orbital kümeleri: kapalı kabukta tek küme, açık kabukta α ve β. eV cinsinden enerjiler. */
  function orbitalSets(orb) {
    if (!orb || typeof orb !== 'object') return [];
    const one = (b, spin, character) => {
      if (!b) return null;
      const eps = Array.isArray(b.eps_Eh) ? b.eps_Eh.map((x) => x * EH_EV) : Array.isArray(b.eps_eV) ? b.eps_eV.slice() : null;
      if (!eps || !eps.length) return null;
      const occ = Array.isArray(b.occ) ? b.occ.slice() : eps.map(() => 0);
      let homo = Number.isInteger(b.homo) ? b.homo : -1;
      if (homo < 0) occ.forEach((o, i) => { if (o > 1e-6) homo = i; });
      let lumo = Number.isInteger(b.lumo) ? b.lumo : -1;
      if (lumo < 0) lumo = occ.findIndex((o, i) => i > homo && o <= 1e-6);
      return { spin, eps, occ, homo, lumo: lumo >= 0 && lumo < eps.length ? lumo : -1, character: character || null, natural: !!orb.natural };
    };
    if (orb.spin === 'unrestricted' || orb.alpha) {
      const ch = orb.character || {};
      return [one(orb.alpha, 'a', ch.alpha), one(orb.beta, 'b', ch.beta)].filter(Boolean);
    }
    const s = one(orb, null, orb.character);
    return s ? [s] : [];
  }

  /** Orbitalin küp öğesi adı: HOMO'ya göre (homo, homo-2, lumo+1); açık kabukta a:/b: ön ekiyle. */
  function itemFor(set, i) {
    const pre = set.spin ? `${set.spin}:` : '';
    if (set.natural) return `mo:${i + 1}`; // kesirli dolulukta HOMO/LUMO adı belirsizdir
    if (set.homo >= 0 && i <= set.homo) return `${pre}homo${i < set.homo ? `-${set.homo - i}` : ''}`;
    if (set.lumo >= 0 && i >= set.lumo) return `${pre}lumo${i > set.lumo ? `+${i - set.lumo}` : ''}`;
    return `${pre}mo:${i}`;
  }

  /** Küp öğesinden orbital dizini (küme verilmişse). */
  function indexOfItem(sets, item) {
    const m = /^(?:(a|b):)?(homo|lumo)([+-]\d+)?$|^(?:(a|b):)?mo:(\d+)$/.exec(String(item || ''));
    if (!m) return null;
    const spin = m[1] || m[4] || null;
    const set = sets.find((s) => s.spin === spin) || (spin ? null : sets[0]);
    if (!set) return null;
    if (m[5] != null) return { set, i: Number(m[5]) };
    const base = m[2] === 'homo' ? set.homo : set.lumo;
    if (base < 0) return null;
    const i = base + Number(m[3] || 0);
    return i >= 0 && i < set.eps.length ? { set, i } : null;
  }

  /** Pencere içindeki düzeyler (HOMO−w … LUMO+w), dejenere gruplar işaretli. */
  function levelRows(set, { window = 6 } = {}) {
    if (!set) return [];
    const top = set.homo >= 0 ? set.homo : -1;
    const lo = Math.max(0, top - window + 1);
    const hi = Math.min(set.eps.length - 1, (set.lumo >= 0 ? set.lumo : top + 1) + window - 1);
    const rows = [];
    for (let i = lo; i <= hi; i++) {
      rows.push({ i, e: set.eps[i], occ: set.occ[i] || 0, homo: i === set.homo, lumo: i === set.lumo, item: itemFor(set, i), char: set.character ? set.character[String(i)] || null : null });
    }
    // Dejenere gruplar: ardışık ve DEG_TOL_EV içinde
    let g = 0;
    for (let k = 0; k < rows.length; k++) {
      if (k > 0 && Math.abs(rows[k].e - rows[k - 1].e) < DEG_TOL_EV) rows[k].group = rows[k - 1].group;
      else rows[k].group = g++;
    }
    const size = {};
    for (const r of rows) size[r.group] = (size[r.group] || 0) + 1;
    const pos = {};
    for (const r of rows) { r.deg = size[r.group]; r.slot = (pos[r.group] = (pos[r.group] ?? -1) + 1); }
    return rows;
  }

  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const minus = (s) => String(s).replace(/^-/, '−');

  /**
   * Seviye diyagramı (SVG metni): her küme bir sütun, dolu düzeyler koyu, boş düzeyler açık; HOMO/LUMO etiketli,
   * aralık oku; dejenere düzeyler yan yana. Çizgiler data-item taşır (tıklanınca o orbitalin yüzeyi).
   */
  function levelDiagramSVG(sets, { window = 6, width = 340, height = 420, selected = null, fmt = (v, d = 2) => v.toFixed(d) } = {}) {
    const cols = sets.map((s) => ({ set: s, rows: levelRows(s, { window }) })).filter((c) => c.rows.length);
    if (!cols.length) return '';
    const all = cols.flatMap((c) => c.rows.map((r) => r.e));
    let lo = Math.min(...all);
    let hi = Math.max(...all);
    if (hi - lo < 1) { lo -= 0.5; hi += 0.5; }
    const pad = 0.06 * (hi - lo);
    lo -= pad; hi += pad;
    const mt = 14; const mb = 22; const ml = 46; const mr = 10;
    const ph = height - mt - mb;
    const y = (e) => mt + ((hi - e) / (hi - lo)) * ph;
    const colW = (width - ml - mr) / cols.length;
    const out = [];
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" class="calc-levels" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(T('Orbital enerji düzeyleri (eV)', 'Orbital energy levels (eV)'))}">`);
    out.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`);
    // Eksen ve ızgara
    const step = niceStep((hi - lo) / 6);
    out.push(`<line x1="${ml}" y1="${mt}" x2="${ml}" y2="${mt + ph}" stroke="#94a3b8" stroke-width="1"/>`);
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) {
      const yy = y(v).toFixed(1);
      out.push(`<line x1="${ml - 4}" y1="${yy}" x2="${width - mr}" y2="${yy}" stroke="#e2e8f0" stroke-width="1"/>`);
      out.push(`<text x="${ml - 6}" y="${(+yy + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="#475569">${esc(minus(fmt(Math.abs(v) < 1e-9 ? 0 : v, step < 1 ? 1 : 0)))}</text>`);
    }
    out.push(`<text x="12" y="${(mt + ph / 2).toFixed(1)}" font-size="10" fill="#475569" text-anchor="middle" transform="rotate(-90 12 ${(mt + ph / 2).toFixed(1)})">E (eV)</text>`);
    cols.forEach((c, ci) => {
      const x0 = ml + ci * colW;
      const cx = x0 + colW / 2;
      if (c.set.spin) out.push(`<text x="${cx.toFixed(1)}" y="${height - 6}" text-anchor="middle" font-size="11" font-weight="600" fill="#0f172a">${c.set.spin === 'a' ? 'α' : 'β'}</text>`);
      const lw = Math.min(46, colW * 0.42);
      for (const r of c.rows) {
        const gw = r.deg > 1 ? Math.min(lw, (colW * 0.62) / r.deg) : lw;
        const total = r.deg * gw + (r.deg - 1) * 4;
        const xa = cx - total / 2 + r.slot * (gw + 4);
        const yy = y(r.e).toFixed(1);
        const occd = r.occ > 1e-6;
        const sel = selected && r.item === selected;
        const col = sel ? '#db2777' : occd ? '#1e3a8a' : '#94a3b8';
        out.push(`<g class="lvl" data-item="${esc(r.item)}" data-index="${r.i}" style="cursor:pointer"><title>${esc(`${itemLabelShort(r.item)} · ${fmt(r.e, 3)} eV · ${T('doluluk', 'occupation')} ${fmt(r.occ, 2)}`)}</title>`
          + `<rect x="${(xa - 2).toFixed(1)}" y="${(+yy - 5).toFixed(1)}" width="${(gw + 4).toFixed(1)}" height="10" fill="transparent"/>`
          + `<line x1="${xa.toFixed(1)}" y1="${yy}" x2="${(xa + gw).toFixed(1)}" y2="${yy}" stroke="${col}" stroke-width="${sel ? 3.2 : 2.2}"/>`);
        if (occd) {
          // Elektron okları: kapalı kabukta ↑↓, açık kabukta tek ok
          const n = c.set.spin ? 1 : r.occ > 1.5 ? 2 : 1;
          for (let k = 0; k < n; k++) {
            const ax = xa + gw / 2 + (n === 2 ? (k ? 4 : -4) : 0);
            const up = c.set.spin ? c.set.spin === 'a' : k === 0;
            out.push(`<path d="M${ax.toFixed(1)} ${(+yy + (up ? 4 : -4)).toFixed(1)} L${ax.toFixed(1)} ${(+yy + (up ? -4 : 4)).toFixed(1)}" stroke="${col}" stroke-width="1.1" marker-end="url(#ea)"/>`);
          }
        }
        out.push('</g>');
        if (r.homo || r.lumo) {
          out.push(`<text x="${(xa + total + 6).toFixed(1)}" y="${(+yy + 3.5).toFixed(1)}" font-size="10" fill="#0f172a">${r.homo ? 'HOMO' : 'LUMO'}</text>`);
        }
      }
      const h = c.rows.find((r) => r.homo);
      const l = c.rows.find((r) => r.lumo);
      if (h && l) {
        const gx = (cx - lw / 2 - 10).toFixed(1);
        out.push(`<line x1="${gx}" y1="${y(h.e).toFixed(1)}" x2="${gx}" y2="${y(l.e).toFixed(1)}" stroke="#16a34a" stroke-width="1" stroke-dasharray="3 2"/>`);
        out.push(`<text x="${(+gx - 3).toFixed(1)}" y="${((y(h.e) + y(l.e)) / 2 + 3).toFixed(1)}" font-size="9.5" fill="#15803d" text-anchor="end">${esc(fmt(l.e - h.e, 2))}</text>`);
      }
    });
    out.push('<defs><marker id="ea" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0 L6 3 L0 6 z" fill="#1e3a8a"/></marker></defs>');
    out.push('</svg>');
    return out.join('');
  }
  function niceStep(raw) {
    const p = 10 ** Math.floor(Math.log10(raw || 1));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  function itemLabelShort(item) {
    return C() ? C().itemLabel(item, T('tr', 'en')) : item;
  }

  /** Bir adımdaki elektronik yapı verisi (son geçerli değerler, adımlar arasında birleşik). */
  function extractElec(rec) {
    const res = rec && rec.result;
    if (!res || !Array.isArray(res.steps)) return null;
    const pick = (k) => { const s = lastWith(res, k); return s ? s[k] : null; };
    const geo = lastWith(res, 'atoms');
    const atoms = geo && Array.isArray(geo.atoms) ? geo.atoms : null;
    const orbStep = lastWith(res, 'orbitals');
    const sets = orbitalSets(orbStep && orbStep.orbitals);
    const level = (orbStep || geo || {}).level || {};
    const method = String(level.method || '').toLowerCase();
    // İçe aktarılan sonuçta yüzeyler dosyanın kendi dalga fonksiyonundan (orbital dosyası ya da .wfn) burada üretilir
    const imported = res.driver === 'import';
    const localWfn = imported && steps(res).some((s) => s.orbitals_file || s.wfn_file);
    const importedCubes = imported && steps(res).some((s) => Array.isArray(s.cubes) && s.cubes.length);
    // Korelasyonlu yöntemlerde orbitaller HF orbitalleridir; CASSCF'te doğal orbitaller saklanır
    const CR = M3D.CalcCorr || (typeof require === 'function' ? require('./calc-corr.js') : null);
    const abinit = (CR ? CR.usesBasis(method) : method === 'hf' || method === 'dft') || localWfn || importedCubes;
    const wfn = steps(res).some((s) => s.wavefunction_file) || (Array.isArray(rec.files) && rec.files.includes('wfn.h5')) || localWfn;
    const occupiedOnly = imported && !!(orbStep && orbStep.orbitals && orbStep.orbitals.occupied_only);
    // Aynı geometride hesaplanmış adımların yük şemaları, bağ dereceleri ve ESP uydurmaları birleşir
    // (ör. tek nokta + kutuplanabilirlik + kararlılık zinciri); aynı anahtarda son adım geçerlidir.
    const same = steps(res).filter((s) => sameGeometry(s.atoms, atoms));
    const merged = (k) => { let o = null; for (const s of same) if (s[k] && typeof s[k] === 'object') o = { ...(o || {}), ...s[k] }; return o || pick(k); };
    const charges = merged('charges') || null;
    const cubes = [];
    for (const s of steps(res)) for (const c of s.cubes || []) if (!cubes.some((x) => x.name === c.name)) cubes.push(c);
    const s2 = pick('s2');
    const out = {
      atoms, symbols: atoms ? atoms.map((a) => a[0]) : [], sets, abinit, wavefunction: !!wfn, imported, localWfn, occupiedOnly,
      openShell: sets.length > 1, methodLabel: (orbStep || geo || {}).method_label || '',
      natural: !!(orbStep && orbStep.orbitals && orbStep.orbitals.natural), basis: String(level.basis || '').toLowerCase(),
      activeRange: (orbStep && orbStep.orbitals && orbStep.orbitals.active) || null,
      charges, spinDensity: pick('spin_density'), bonds: merged('bond_orders'), valence: merged('valence'),
      espFit: merged('esp_fit'), ibo: pick('ibo'), multipoles: pick('multipoles'),
      dipole: pick('dipole_D'), dipoleOrigin: pick('dipole_origin'),
      polar: pick('polarizability'), volume: pick('volume'), cdft: pick('cdft'), qtaim: pick('qtaim'), stability: pick('stability'),
      s2: s2 == null ? null : typeof s2 === 'object' ? s2 : { value: s2 },
      field: pick('field_au') || pick('field'), cubes,
    };
    out.hasOrbitals = sets.length > 0;
    out.hasCharges = !!(charges && Object.keys(charges).length);
    out.hasElectric = !!(out.multipoles || out.polar || out.volume || out.cdft || out.qtaim || (Array.isArray(out.dipole) && out.dipole.length === 3));
    return out;
  }

  function sameGeometry(a, b, tol = 1e-5) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((x, i) => x[0] === b[i][0] && Math.abs(x[1] - b[i][1]) < tol && Math.abs(x[2] - b[i][2]) < tol && Math.abs(x[3] - b[i][3]) < tol);
  }

  /** Yük şemaları, sürücünün verdiği sırayla değil sabit sırayla. */
  function chargeSchemes(charges) {
    if (!charges) return [];
    return SCHEMES.filter((s) => Array.isArray(charges[s.key])).concat(
      Object.keys(charges).filter((k) => !SCHEME_LABEL[k] && Array.isArray(charges[k])).map((k) => ({ key: k, label: k, note: '' })));
  }

  /** Kırmızı (eksi) – açık gri – mavi (artı); range: |q| için doygunluk. */
  function chargeColor(q, range = 1) {
    const t = Math.max(-1, Math.min(1, (Number(q) || 0) / (range > 0 ? range : 1)));
    const base = [229, 231, 235];
    const end = t < 0 ? [220, 38, 38] : [37, 99, 235];
    const a = Math.abs(t);
    const c = base.map((b, k) => Math.round(b + (end[k] - b) * a));
    return `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}`;
  }
  /** Renk ölçeği aralığı: en büyük |q| (en az 0.1), 0.05'e yuvarlanmış. */
  function chargeRange(values) {
    const m = Math.max(0.1, ...values.map((x) => Math.abs(Number(x) || 0)));
    return Math.ceil(m / 0.05) * 0.05;
  }

  function chargesCSV(ed, keys = null) {
    const sch = chargeSchemes(ed.charges).filter((s) => !keys || keys.includes(s.key));
    const sp = ed.spinDensity ? Object.keys(ed.spinDensity) : [];
    const head = ['atom', 'element', ...sch.map((s) => s.label), ...sp.map((k) => `spin_${k}`)];
    const lines = [head.join(',')];
    ed.symbols.forEach((sym, i) => {
      lines.push([i + 1, sym, ...sch.map((s) => fixed(ed.charges[s.key][i], 6)), ...sp.map((k) => fixed(ed.spinDensity[k][i], 6))].join(','));
    });
    lines.push(['', 'toplam', ...sch.map((s) => fixed(sum(ed.charges[s.key]), 6)), ...sp.map((k) => fixed(sum(ed.spinDensity[k]), 6))].join(','));
    return `${lines.join('\n')}\n`;
  }
  const sum = (a) => (a || []).reduce((s, x) => s + (Number(x) || 0), 0);
  const fixed = (v, d) => (Number.isFinite(Number(v)) ? Number(v).toFixed(d) : '');

  /** Bağ dereceleri tablosu: [{i, j, a, b, dist, mayer, wiberg}] (atom çiftine göre birleşik). */
  function bondRows(ed, { min = 0.1 } = {}) {
    const m = new Map();
    const add = (list, key) => {
      for (const [i, j, v] of list || []) {
        const k = `${Math.min(i, j)}-${Math.max(i, j)}`;
        if (!m.has(k)) m.set(k, { i: Math.min(i, j), j: Math.max(i, j) });
        m.get(k)[key] = v;
      }
    };
    add(ed.bonds && ed.bonds.mayer, 'mayer');
    add(ed.bonds && ed.bonds.wiberg, 'wiberg');
    const rows = [...m.values()].filter((r) => Math.max(r.mayer || 0, r.wiberg || 0) >= min);
    for (const r of rows) {
      r.a = ed.symbols[r.i];
      r.b = ed.symbols[r.j];
      if (ed.atoms) { const p = ed.atoms[r.i]; const q = ed.atoms[r.j]; r.dist = Math.hypot(p[1] - q[1], p[2] - q[2], p[3] - q[3]); }
    }
    return rows.sort((x, y) => x.i - y.i || x.j - y.j);
  }
  function bondsCSV(ed) {
    const rows = bondRows(ed, { min: 0 });
    const lines = ['atom1,atom2,element1,element2,distance_A,mayer,wiberg'];
    for (const r of rows) lines.push([r.i + 1, r.j + 1, r.a, r.b, fixed(r.dist, 4), fixed(r.mayer, 4), fixed(r.wiberg, 4)].join(','));
    return `${lines.join('\n')}\n`;
  }

  /** IBO özeti: bağlar (kutuplanma ile), yalın çiftler, iç kabuk ve çok merkezli orbitaller. */
  function iboSummary(ed) {
    const ibo = ed.ibo;
    if (!ibo || !Array.isArray(ibo.orbitals)) return null;
    const lab = (i) => `${ed.symbols[i] || '?'}${i + 1}`;
    const spinW = (o) => (o.spin === 'ab' ? 2 : 1);
    const bonds = new Map();
    const lone = new Map();
    const multi = [];
    let core = 0;
    for (const o of ibo.orbitals) {
      if (o.kind === 'core') { core += spinW(o); continue; }
      if (o.kind === 'lone') { const a = o.atoms[0]; lone.set(a, (lone.get(a) || 0) + spinW(o) / 2); continue; }
      if (o.kind === 'bond') {
        const [i, j] = [...o.atoms].sort((x, y) => x - y);
        const k = `${i}-${j}`;
        const ci = (o.contrib || []).find((c) => c[0] === i);
        const e = bonds.get(k) || { i, j, n: 0, pol: [] };
        e.n += spinW(o) / 2;
        if (ci) e.pol.push(ci[1]);
        bonds.set(k, e);
        continue;
      }
      multi.push({ atoms: o.atoms.map(lab), contrib: o.contrib });
    }
    const bondList = [...bonds.values()].map((b) => ({ ...b, label: `${lab(b.i)}–${lab(b.j)}`, polarization: b.pol.length ? b.pol.reduce((s, x) => s + x, 0) / b.pol.length : null }));
    return {
      counts: ibo.counts || null, core, truncated: !!ibo.truncated,
      bonds: bondList.sort((x, y) => x.i - y.i || x.j - y.j),
      lonePairs: [...lone.entries()].filter(([, n]) => n > 0).map(([a, n]) => ({ atom: a, label: lab(a), n })),
      multi,
    };
  }

  /** Hidrojen bağları D–H···A (D, A ∈ N, O, F): H···A ≤ maxHA Å, D–H···A açısı ≥ minAngle°. */
  function hbonds(atoms, { maxHA = 2.5, minAngle = 120, dh = 1.25 } = {}) {
    if (!Array.isArray(atoms)) return [];
    const EN = new Set(['N', 'O', 'F']);
    const d = (p, q) => Math.hypot(p[1] - q[1], p[2] - q[2], p[3] - q[3]);
    const out = [];
    atoms.forEach((h, hi) => {
      if (h[0] !== 'H') return;
      let don = -1;
      let best = dh;
      atoms.forEach((a, ai) => { if (EN.has(a[0])) { const r = d(a, h); if (r < best) { best = r; don = ai; } } });
      if (don < 0) return;
      atoms.forEach((a, ai) => {
        if (ai === don || !EN.has(a[0])) return;
        const r = d(h, a);
        if (r > maxHA || r < 1.2) return;
        const D = atoms[don];
        const u = [D[1] - h[1], D[2] - h[2], D[3] - h[3]];
        const v = [a[1] - h[1], a[2] - h[2], a[3] - h[3]];
        const cos = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v));
        const ang = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
        if (ang >= minAngle) out.push({ d: don, h: hi, a: ai, dist: r, angle: ang });
      });
    });
    return out.sort((x, y) => x.dist - y.dist);
  }

  /** Çekirdek yükü merkezi (Å): dipolün başlangıç noktası. */
  function chargeCenter(atoms) {
    let zs = 0;
    const c = [0, 0, 0];
    for (const a of atoms || []) {
      const z = Z[a[0]] || 6;
      zs += z;
      for (let k = 0; k < 3; k++) c[k] += z * a[k + 1];
    }
    return zs ? c.map((x) => x / zs) : c;
  }

  /** Dipol oku: çekirdek yükü merkezinden μ yönünde (− → +), 1 D = scale Å, en çok 4 Å. */
  function dipoleArrow(atoms, mu, { scale = 0.6 } = {}) {
    if (!Array.isArray(mu) || mu.length !== 3) return null;
    const m = Math.hypot(...mu);
    if (!(m > 1e-3)) return null;
    const c = chargeCenter(atoms);
    const L = Math.min(4, Math.max(0.6, scale * m));
    const u = mu.map((x) => x / m);
    return { start: c, end: c.map((x, k) => x + L * u[k]), total: m };
  }

  const AX = ['x', 'y', 'z'];
  /** Çok kutup tabloları: [{title, unit, rows:[[ad, değer]]}]. */
  function multipoleRows(mp, dipoleD) {
    const out = [];
    const dip = mp && mp.dipole ? mp.dipole.D : dipoleD;
    if (Array.isArray(dip)) {
      out.push({ key: 'dipole', title: 'Dipol momenti', unit: 'D', rows: [...AX.map((a, k) => [a, dip[k]]), ['|μ|', Math.hypot(...dip)]] });
    }
    if (!mp) return out;
    const q = mp.quadrupole;
    if (q && q.traceless) {
      out.push({ key: 'quad', title: 'Kuadrupol (izsiz, Buckingham)', unit: 'D·Å', rows: ['xx', 'yy', 'zz', 'xy', 'xz', 'yz'].map((k) => [k, q.traceless[k]]) });
      if (Array.isArray(q.principal)) out.push({ key: 'quadp', title: 'Kuadrupol asal değerleri', unit: 'D·Å', rows: q.principal.map((v, i) => [`Θ${i + 1}`, v]) });
    }
    if (q && q.cartesian) out.push({ key: 'quadc', title: 'Kuadrupol (Kartezyen)', unit: 'D·Å', rows: ['xx', 'yy', 'zz', 'xy', 'xz', 'yz'].map((k) => [k, q.cartesian[k]]) });
    const big = (o, title, unit, key) => {
      if (!o || !o.cartesian) return;
      out.push({ key, title, unit, rows: Object.entries(o.cartesian).map(([k, v]) => [k, v]) });
    };
    big(mp.octupole, 'Oktupol (Kartezyen)', 'D·Å²', 'oct');
    big(mp.hexadecapole, 'Heksadekapol (Kartezyen)', 'D·Å³', 'hex');
    return out;
  }

  /** Kutuplanabilirlik özet satırları. */
  function polarRows(p) {
    if (!p) return [];
    const rows = [];
    const a = p.alpha;
    if (a) {
      rows.push({ key: 'alpha_iso', label: 'Ortalama kutuplanabilirlik ⟨α⟩', au: a.iso_au, si: a.iso_ang3, siUnit: 'Å³' });
      rows.push({ key: 'alpha_aniso', label: 'Anizotropi Δα', au: a.aniso_au, si: a.aniso_ang3, siUnit: 'Å³' });
      if (Array.isArray(a.principal_au)) a.principal_au.forEach((v, i) => rows.push({ key: `alpha_p${i}`, label: `Asal değer α${i + 1}`, au: v, si: v * AU_ANG3, siUnit: 'Å³' }));
    }
    for (const d of p.alpha_dynamic || []) {
      rows.push({ key: `alpha_w${d.wavelength_nm}`, label: `⟨α(ω)⟩, λ = ${fmtN(d.wavelength_nm, 0)} nm`, au: d.iso_au, si: d.iso_ang3, siUnit: 'Å³' });
    }
    if (p.beta) {
      rows.push({ key: 'beta_tot', label: 'Birinci hiperkutuplanabilirlik β (toplam)', au: p.beta.total_au, si: p.beta.total_esu30, siUnit: '10⁻³⁰ esu' });
      if (p.beta.parallel_au != null) rows.push({ key: 'beta_par', label: 'β∥ (dipol yönünde)', au: p.beta.parallel_au, si: p.beta.parallel_esu30, siUnit: '10⁻³⁰ esu' });
    }
    if (p.gamma) rows.push({ key: 'gamma', label: 'İkinci hiperkutuplanabilirlik ⟨γ⟩', au: p.gamma.average_au, si: p.gamma.average_esu36, siUnit: '10⁻³⁶ esu' });
    return rows.filter((r) => Number.isFinite(r.au));
  }
  // Yuvarlanınca sıfır olan küçük eksi değerler "−0,000" yazılmaz
  const zero = (v, d) => (Math.abs(Number(v)) < 0.5 * 10 ** -d ? 0 : Number(v));
  const fmtN = (v, d) => (U() ? U().fmt(zero(v, d), d) : zero(v, d).toFixed(d));

  /** Kavramsal DFT satırları. */
  function cdftRows(c) {
    if (!c) return [];
    const r = [
      ['IP', 'Dikey iyonlaşma enerjisi (IP)', c.IP_eV],
      ['EA', 'Dikey elektron ilgisi (EA)', c.EA_eV],
      ['mu', 'Kimyasal potansiyel μ = −(IP + EA)/2', c.mu_eV],
      ['chi', 'Elektronegatiflik χ = −μ', c.chi_eV],
      ['eta', 'Kimyasal sertlik η = IP − EA', c.eta_eV],
      ['omega', 'Elektrofilisite ω = μ²/(2η)', c.omega_eV],
    ].filter(([, , v]) => Number.isFinite(v)).map(([key, label, v]) => ({ key, label, value: v, unit: 'eV' }));
    if (Number.isFinite(c.S_per_eV)) r.push({ key: 'S', label: 'Yumuşaklık S = 1/η', value: c.S_per_eV, unit: 'eV⁻¹' });
    return r;
  }

  /** Kararlılık açıklaması. Sürücü: {initial_Eh, steps:[{kind internal|external, ref, E_before, E_after}],
   *  internal_stable, external_stable (R dışında null olabilir), final_Eh, reference, switched?: 'R→U'}. */
  function stabilityText(stab) {
    if (!stab) return null;
    const st = Array.isArray(stab.steps) ? stab.steps : [];
    const switched = !!stab.switched || st.some((x) => x && x.kind === 'external');
    const fixedInt = st.some((x) => x && x.kind === 'internal');
    const ok = stab.internal_stable !== false && stab.external_stable !== false;
    const dE = Number.isFinite(stab.initial_Eh) && Number.isFinite(stab.final_Eh) ? (stab.final_Eh - stab.initial_Eh) * KCAL : null;
    const dEtxt = dE != null && Math.abs(dE) >= 0.005 ? ` (ΔE = ${minus(fmtN(dE, 2))} kcal/mol)` : '';
    const ext = stab.external_stable == null ? T(' (dış kararlılık sınanmadı)', ' (external stability not tested)') : '';
    let msg;
    if (switched) {
      msg = T(`Kısıtlı (R) çözüm dış kararsızdı; daha düşük enerjili kısıtsız (U) çözüme geçildi${dEtxt}.`,
        `The restricted (R) solution was externally unstable; the lower-energy unrestricted (U) solution was taken${dEtxt}.`);
      if (stab.internal_stable === false) msg += T(' Yeni çözüm de iç kararsız.', ' The new solution is also internally unstable.');
    } else if (fixedInt && stab.internal_stable !== false) {
      msg = T(`Dalga işlevi iç kararsızdı; aynı referansta (${stab.reference || ''}) daha düşük enerjili çözüme geçildi${dEtxt}.`,
        `The wavefunction was internally unstable; the lower-energy solution with the same reference (${stab.reference || ''}) was taken${dEtxt}.`);
    } else if (ok) {
      msg = stab.external_stable == null ? T(`Dalga işlevi iç kararlı${ext}.`, `The wavefunction is internally stable${ext}.`)
        : T('Dalga işlevi kararlı (iç ve dış kararlılık).', 'The wavefunction is stable (internal and external).');
    } else {
      const which = [stab.internal_stable === false ? T('iç', 'internal') : null, stab.external_stable === false ? T('dış', 'external') : null].filter(Boolean).join(T(' ve ', ' and '));
      msg = T(`Dalga işlevi kararsız (${which}); kararlı çözüme geçilmedi. Kararlılık seçeneklerinde "geç" açıkken yeniden çalıştırın.`,
        `The wavefunction is unstable (${which}); no stable solution was taken. Run again with "follow" enabled in the stability options.`);
    }
    return { ok: ok || ((switched || fixedInt) && stab.internal_stable !== false), switched, internalFixed: fixedInt, msg, reference: stab.reference || null, dE_kcal: dE };
  }

  /** Küp için varsayılan eş-değer. */
  function defaultIso(kind) {
    return { orbital: 0.03, density: 0.02, spin: 0.004, esp: 0.05, esp_mapped: 0.002, calc: 0.01, diff: 0.004, lap: 0.2, elf: 0.85, rdg: 0.5, signl2: 0.02, shield: 0.5 }[kind] || 0.02;
  }
  /** İşaretli veri: iki yüzey (±). */
  const signed = (kind) => /^(orbital|spin|esp|diff|calc|lap|shield|signl2)$/.test(kind);
  const SF = () => M3D.CalcSurfaces;
  const P3 = () => M3D.CalcProps3D;
  /** Yüzey kartlarının (calc-surfaces.js) kullandığı işlevler. */
  const surfApi = () => ({ elecState, loadCube, syncScene, scheduleSync, labelOf: itemLabelShort });

  /** Üretilebilecek küp öğeleri (HOMO/LUMO çevresi; açık kabukta α/β ve spin). */
  function cubeChoices(ed) {
    const out = [];
    for (const s of ed.sets) {
      const pre = s.spin ? `${s.spin}:` : '';
      const sp = s.spin ? (s.spin === 'a' ? 'α ' : 'β ') : '';
      const its = ed.occupiedOnly ? ['homo-2', 'homo-1', 'homo'] : ['homo-1', 'homo', 'lumo', 'lumo+1'];
      if (s.natural) { for (let i = Math.max(0, s.homo - 1); i <= Math.min(s.eps.length - 1, s.homo + 2); i++) out.push({ item: `mo:${i + 1}`, label: `MO ${i + 1}`, kind: 'orbital' }); continue; }
      for (const it of its) out.push({ item: `${pre}${it}`, label: `${sp}${it.toUpperCase().replace('-', '−')}`, kind: 'orbital' });
    }
    out.push({ item: 'density', label: 'Elektron yoğunluğu', kind: 'density' });
    if (ed.openShell) out.push({ item: 'spin', label: 'Spin yoğunluğu', kind: 'spin' }, { item: 'density_a', label: 'α yoğunluğu', kind: 'density' }, { item: 'density_b', label: 'β yoğunluğu', kind: 'density' });
    // Elektrostatik potansiyel çekirdek ve iki elektronlu integraller ister: yalnız hesap motoruyla
    if (!ed.localWfn) {
      out.push({ item: 'esp', label: 'Elektrostatik potansiyel', kind: 'esp' });
      out.push({ item: 'esp_mapped', label: 'Yoğunluk yüzeyinde ESP (harita)', kind: 'esp_mapped' });
      out.push({ item: 'lap', label: 'Yoğunluğun Laplasyeni', kind: 'lap' });
      out.push({ item: 'elf', label: 'Elektron yerleşimi (ELF)', kind: 'elf' });
      out.push({ item: 'rdg', label: 'Zayıf etkileşimler (indirgenmiş gradyan)', kind: 'rdg' });
      out.push({ item: 'cavity', label: 'Çözücü kovuğu', kind: 'cavity' });
    }
    return out;
  }

  /** 2B kontur SVG'si: slice = Cube.slice çıktısı; düzeyler pozitif mavi, negatif kırmızı (kesikli). */
  function contourSVG(sl, levels, { size = 420, atomLabels = null, title = '' } = {}) {
    const Cb = C();
    const sc = size / (sl.n - 1);
    const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${esc(title || T('Kontur kesiti', 'Contour slice'))}">`, `<rect width="${size}" height="${size}" fill="#ffffff"/>`];
    for (const lv of levels) {
      const segs = Cb.contour(sl.values, sl.n, lv);
      if (!segs.length) continue;
      const col = lv < 0 ? '#dc2626' : '#2563eb';
      // y ekseni yukarı: satır j → size − j·sc
      const d = segs.map(([x1, y1, x2, y2]) => `M${(x1 * sc).toFixed(1)} ${(size - y1 * sc).toFixed(1)}L${(x2 * sc).toFixed(1)} ${(size - y2 * sc).toFixed(1)}`).join('');
      out.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="1"${lv < 0 ? ' stroke-dasharray="4 2"' : ''}/>`);
    }
    const toPx = (a, b) => [((a + sl.half) / (2 * sl.half)) * size, size - ((b + sl.half) / (2 * sl.half)) * size];
    for (const at of sl.atoms) {
      if (at.dist > 1.0) continue;
      const [x, y] = toPx(at.a, at.b);
      if (x < 0 || y < 0 || x > size || y > size) continue;
      const lab = atomLabels ? atomLabels[at.k] : String(at.z);
      out.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="#0f172a"/><text x="${(x + 5).toFixed(1)}" y="${(y - 4).toFixed(1)}" font-size="10" fill="#0f172a">${esc(lab)}</text>`);
    }
    out.push('</svg>');
    return out.join('');
  }

  /* ---------- Rapor blokları ---------- */

  function chargeTableHTML(ed, keys = null) {
    const sch = chargeSchemes(ed.charges).filter((s) => !keys || keys.includes(s.key));
    if (!sch.length) return '';
    const head = `<tr><th>${esc(T('Atom', 'Atom'))}</th>${sch.map((s) => `<th>${esc(s.label)}</th>`).join('')}</tr>`;
    const body = ed.symbols.map((sym, i) => `<tr><td>${esc(sym)}${i + 1}</td>${sch.map((s) => `<td style="text-align:right">${esc(minus(fmtN(ed.charges[s.key][i], 4)))}</td>`).join('')}</tr>`).join('');
    const tot = `<tr><td><b>${esc(T('Toplam', 'Total'))}</b></td>${sch.map((s) => `<td style="text-align:right"><b>${esc(minus(fmtN(sum(ed.charges[s.key]), 4)))}</b></td>`).join('')}</tr>`;
    return `<table class="rp-table"><thead>${head}</thead><tbody>${body}${tot}</tbody></table>`;
  }
  function chargesBlock(rec, keys = null) {
    const ed = extractElec(rec);
    if (!ed || !ed.hasCharges) return '';
    const s = (rec && rec.state) || {};
    return `<h3>${esc(T('Atom yükleri', 'Atomic charges'))}: ${esc(s.title || s.formula || '')}</h3><p class="rp-muted">${esc(ed.methodLabel || s.label || '')} · ${esc(T('yükler e (temel yük) birimindedir', 'charges in units of e'))}</p>${chargeTableHTML(ed, keys)}`;
  }
  function orbitalBlock(rec, { item, pngDataUrl = null, iso = null } = {}) {
    const ed = extractElec(rec);
    if (!ed) return '';
    const s = (rec && rec.state) || {};
    const at = indexOfItem(ed.sets, item);
    const lines = [];
    if (at) lines.push(`${esc(itemLabelShort(item))} · E = ${esc(minus(fmtN(at.set.eps[at.i], 3)))} eV · ${esc(T('doluluk', 'occupation'))} ${esc(fmtN(at.set.occ[at.i] || 0, 2))}`);
    if (iso) lines.push(`${esc(T('eş-değer', 'isovalue'))} ±${esc(fmtN(iso, 3))} au`);
    const gap = ed.sets[0] && ed.sets[0].homo >= 0 && ed.sets[0].lumo >= 0 ? ed.sets[0].eps[ed.sets[0].lumo] - ed.sets[0].eps[ed.sets[0].homo] : null;
    if (gap != null && !ed.openShell) lines.push(`HOMO–LUMO ${esc(T('aralığı', 'gap'))} ${esc(fmtN(gap, 3))} eV`);
    const img = pngDataUrl ? `<p><img src="${esc(pngDataUrl)}" alt="${esc(itemLabelShort(item))}" style="max-width:100%"></p>` : '';
    return `<h3>${esc(T('Orbital görüntüsü', 'Orbital image'))}: ${esc(s.title || s.formula || '')}</h3>${img}<p class="rp-muted">${esc(ed.methodLabel || s.label || '')}<br>${lines.join('<br>')}</p>`;
  }

  /* ---------- Sekme çizicileri ---------- */

  const fmt = (v, d) => (U() ? minus(U().fmt(zero(v, d), d)) : String(v));
  function elecState(env) {
    const st = env.st;
    if (!st.elec) {
      st.elec = {
        window: 6, selected: null,
        p3: P3() ? P3().defaults() : null,
        surf: { grid: 'medium', want: new Set(['homo', 'lumo']), busy: false, progress: '', error: '', shown: new Map(), derived: [] },
        contour: { cube: null, plane: 'xy', offset: 0, atoms: '1,2,3', levels: 8, normal: '0,0,1', list: '', in3d: false, fill: false, scene: null },
        clip: { near: 0, far: 0 }, cavity: null,
        dipole: false, hb: false,
        qt: { points: false, paths: false, labels: false },
      };
    }
    return st.elec;
  }

  /** Yoğunluk topolojisi (QTAIM) bölümü: özet, 3B anahtarları, kritik nokta tablosu, CSV. */
  function qtaimCard(box, env, q) {
    const { h } = env;
    const es = elecState(env);
    const rows = P3().qtaimRows(q, env.ed.symbols);
    const c = q.counts || {};
    const upd = (key, val) => { es.qt[key] = val; syncScene(env); env.rerender(); };
    const check = (key, label, title) => h('label', { class: 'calc-check', title: title || null },
      h('input', { type: 'checkbox', checked: !!es.qt[key], 'data-qt': key, onchange: (e) => upd(key, e.target.checked) }), h('span', { text: label }));
    box.append(h('h4', { text: 'Yoğunluk topolojisi (QTAIM)' }));
    box.append(h('p', { class: 'calc-note muted', id: 'qt-counts',
      text: T(`Çekirdek ${c.nucleus || 0} · bağ ${c.bond || 0} · halka ${c.ring || 0} · kafes ${c.cage || 0}; Poincaré–Hopf toplamı ${q.poincare_hopf}.`,
        `Nuclear ${c.nucleus || 0} · bond ${c.bond || 0} · ring ${c.ring || 0} · cage ${c.cage || 0}; Poincaré–Hopf sum ${q.poincare_hopf}.`) }));
    if (q.poincare_hopf !== 1) box.append(h('p', { class: 'calc-note warn', text: T('Poincaré–Hopf toplamı 1 değil: bazı kritik noktalar bulunamamış olabilir.', 'The Poincaré–Hopf sum is not 1: some critical points may be missing.') }));
    box.append(h('div', { class: 'calc-row' }, check('points', 'Kritik noktalar', 'Bağ, halka ve kafes noktaları 3B görünümde küre olarak'), check('paths', 'Bağ yolları', 'Bağ kritik noktasından çekirdeklere inen yoğunluk yolu'),
      es.qt.points ? check('labels', 'ρ değerleri') : null,
      h('button', { type: 'button', class: 'btn ghost small', id: 'qt-csv', text: 'Topoloji CSV', onclick: () => env.saveOutput && env.saveOutput(P3().qtaimCSV(q, env.ed.symbols), `${env.base}-topoloji.csv`, 'text') })));
    if (rows.length) {
      box.append(h('div', { class: 'calc-scroll' }, h('table', { class: 'calc-table', id: 'qt-table' },
        h('thead', {}, h('tr', {}, h('th', { text: 'Tür' }), h('th', { text: 'Atomlar' }),
          h('th', { class: 'num', title: 'Kritik noktadaki elektron yoğunluğu (e/bohr³)', text: 'ρ' }),
          h('th', { class: 'num', title: 'Yoğunluğun Laplasyeni; eksi ise paylaşılan (kovalent), artı ise kapalı kabuk etkileşimi', text: '∇²ρ' }),
          h('th', { class: 'num', title: 'Eliptiklik λ₁/λ₂ − 1; sıfıra yakın değer silindirik bağ', text: 'ε' }),
          h('th', { class: 'num', title: 'Toplam enerji yoğunluğu H = G + V; eksi ise bağda paylaşım var', text: 'H' }),
          h('th', { class: 'num', title: '|V|/G oranı; 1\'in altı kapalı kabuk, 2\'nin üstü kovalent', text: '|V|/G' }),
          h('th', { class: 'num', title: 'Bağ yolunun uzunluğu', text: 'Yol (Å)' }),
          h('th', { class: 'num', title: 'Çekirdekler arası doğrudan uzaklık; yoldan kısa ise bağ yolu bükülmüş demektir', text: 'r (Å)' }))),
        h('tbody', {}, rows.map((r) => h('tr', {},
          h('th', { text: r.kind }), h('td', { text: r.atoms || '—' }),
          h('td', { class: 'num', text: fmt(r.rho, 4) }), h('td', { class: 'num', text: fmt(r.laplacian, 4) }),
          h('td', { class: 'num', text: r.ellipticity == null ? '—' : fmt(r.ellipticity, 3) }),
          h('td', { class: 'num', text: fmt(r.H, 4) }), h('td', { class: 'num', text: r.ratio == null ? '—' : fmt(r.ratio, 2) }),
          h('td', { class: 'num', text: r.path == null ? '—' : fmt(r.path, 3) }), h('td', { class: 'num', text: r.distance == null ? '—' : fmt(r.distance, 3) })))))));
      box.append(h('p', { class: 'calc-note muted', text: T('Büyüklükler atom biriminde. ∇²ρ < 0 ve H < 0 paylaşılan (kovalent) bağı, ∇²ρ > 0 ile H ≈ 0 kapalı kabuk etkileşimini (hidrojen bağı, iyonik) gösterir. Bağ yolu çekirdekler arası uzaklıktan uzunsa bağ bükülmüştür.', 'Values in atomic units. ∇²ρ < 0 with H < 0 marks a shared (covalent) bond; ∇²ρ > 0 with H ≈ 0 a closed-shell interaction (hydrogen bond, ionic). A bond path longer than the internuclear distance means a bent bond.') }));
    }
  }

  function sec(h, title, extra = null) {
    return h('div', { class: 'calc-sec-head' }, h('h4', { text: title }), extra);
  }

  /* Orbitaller */
  function renderOrbitals(box, env) {
    const { h } = env;
    const ed = env.ed;
    const es = elecState(env);
    if (!ed.hasOrbitals) { box.append(h('p', { class: 'muted', text: 'Bu hesapta orbital enerjileri yok.' })); return; }
    const winSel = h('select', { class: 'table-select', 'aria-label': 'Gösterilen orbital sayısı', onchange: (e) => { es.window = Number(e.target.value) || 6; env.rerender(); } },
      [4, 6, 10, 16].map((n) => h('option', { value: String(n), selected: n === es.window, text: `HOMO−${n - 1} … LUMO+${n - 1}` })));
    box.append(sec(h, 'Orbital enerji düzeyleri', h('label', { class: 'calc-unit' }, 'Pencere ', winSel)));
    const wrap = h('div', { class: 'calc-levels-wrap' });
    const svgHost = h('div', { class: 'calc-levels-svg' });
    svgHost.innerHTML = levelDiagramSVG(ed.sets, { window: es.window, selected: es.selected, fmt: (v, d) => fmt(v, d) });
    svgHost.addEventListener('click', (e) => {
      const g = e.target.closest && e.target.closest('[data-item]');
      if (!g) return;
      selectOrbital(env, g.getAttribute('data-item'));
    });
    wrap.append(svgHost);
    box.append(wrap);
    const s0 = ed.sets[0];
    if (ed.natural) box.append(h('p', { class: 'calc-note muted', text: 'Doğal orbitaller: aktif uzayda kesirli doluluk olağandır; düzeyler etkin Fock işlecinin köşegen değerleridir.' }));
    else if (!ed.openShell && s0.homo >= 0 && s0.lumo >= 0) {
      box.append(h('p', { class: 'calc-note' }, h('b', { text: 'HOMO–LUMO aralığı: ' }), `${fmt(s0.eps[s0.lumo] - s0.eps[s0.homo], 3)} eV`));
    }
    // Tablo (erişilebilir eşdeğer + karakter)
    const t = h('table', { class: 'calc-table calc-orb-table' });
    // Aktif uzay seçimi: işaretlenen orbitallerle çok başvurulu hesap kurulur (kısıtlı referans, kayıtlı dalga işlevi)
    const canCas = !ed.openShell && ed.abinit && ed.wavefunction && !ed.imported && !!env.onAction && !!env.cubes;
    es.active = es.active || new Set();
    const casBar = h('div', { class: 'calc-inline calc-cas-pick' });
    const occOf = (n) => Math.round(Number(s0.occ[n - 1]) || 0);
    const drawCas = () => {
      casBar.textContent = '';
      const list = [...es.active].sort((a, b) => a - b);
      const nel = list.reduce((q, n) => q + occOf(n), 0);
      casBar.append(h('span', { class: 'muted', text: list.length ? `Aktif uzay: ${list.length} orbital, ${nel} elektron` : 'Aktif uzay için orbitalleri işaretleyin (çok başvurulu hesap).' }));
      if (list.length) {
        casBar.append(h('button', { type: 'button', class: 'btn primary small', text: 'CASSCF kur…', title: 'Seçilen orbitaller ve bu hesabın dalga işleviyle CASSCF kurulumu hazırlar', onclick: () => env.onAction('casscf', env.rec, { orbitals: list, nel, basis: ed.basis }) }),
          h('button', { type: 'button', class: 'btn ghost small', text: 'Temizle', onclick: () => { es.active.clear(); env.rerender(); } }));
      }
    };
    t.append(h('thead', {}, h('tr', {}, canCas ? h('th', { text: 'Aktif', title: 'Aktif uzaya al' }) : null, h('th', { text: 'Orbital' }), ed.openShell ? h('th', { text: 'Spin' }) : null, h('th', { class: 'num', text: 'E (eV)' }), h('th', { class: 'num', text: 'Doluluk' }), h('th', { text: 'Karakter' }), h('th', { text: '' }))));
    const tb = h('tbody');
    for (const set of ed.sets) {
      for (const r of levelRows(set, { window: es.window }).reverse()) {
        const ch = r.char ? `${r.char.atoms.map(([a, w]) => `${ed.symbols[a] || '?'}${a + 1} ${Math.round(w * 100)}%`).join(', ')} · ${r.char.l}` : '';
        const tr = h('tr', { class: [r.item === es.selected ? 'sel' : '', r.homo || r.lumo ? 'fr' : ''].filter(Boolean).join(' ') || null, 'data-item': r.item },
          canCas ? h('td', {}, h('input', { type: 'checkbox', 'data-active': String(r.i + 1), 'aria-label': `${itemLabelShort(r.item)} aktif uzaya`, checked: es.active.has(r.i + 1), onchange: (e) => { if (e.target.checked) es.active.add(r.i + 1); else es.active.delete(r.i + 1); drawCas(); } })) : null,
          h('th', { title: T(`Orbital no ${r.i + 1}`, `Orbital no. ${r.i + 1}`) }, `${itemLabelShort(r.item)}${r.deg > 1 ? ` (${r.deg}×)` : ''}`, ' ', h('span', { class: 'muted calc-orb-no', text: String(r.i + 1) })),
          ed.openShell ? h('td', { text: set.spin === 'a' ? 'α' : 'β' }) : null,
          h('td', { class: 'num', text: fmt(r.e, 3) }),
          h('td', { class: 'num', text: fmt(r.occ, 2) }),
          h('td', { class: 'muted', text: ch }),
          h('td', {}, canSurface(env) ? h('button', { type: 'button', class: 'btn ghost small', text: 'Yüzey', title: 'Bu orbitalin yüzeyini 3B görüntüleyicide göster', onclick: () => selectOrbital(env, r.item) }) : null));
        tb.append(tr);
      }
    }
    t.append(tb);
    box.append(h('h4', { text: 'Orbitaller' }), t);
    if (canCas) { drawCas(); box.append(casBar); }
    if (!ed.abinit) box.append(h('p', { class: 'calc-note muted', text: 'Orbital yüzeyleri HF, DFT ve korelasyonlu hesaplarda üretilir; bu yöntemde yalnız enerji düzeyleri gösterilir.' }));
    else if (!canSurface(env)) box.append(h('p', { class: 'calc-note muted', text: 'Orbital yüzeyleri masaüstü uygulamasında, kaydedilmiş dalga işlevinden üretilir.' }));
    else box.append(h('p', { class: 'calc-note muted', text: 'Bir düzeye ya da Yüzey düğmesine tıklayın: orbital hesaplanıp görüntüleyicide gösterilir. Ayrıntılı ayarlar Yüzeyler sekmesindedir.' }));
    surfStatus(box, env);
  }

  function canSurface(env) {
    return !!(env.ed.abinit && env.ed.wavefunction && env.cubes);
  }

  /** Orbital seç: küp hazırsa göster, değilse üret ve göster (aynı türden diğer orbitaller gizlenir). */
  async function selectOrbital(env, item) {
    const es = elecState(env);
    es.selected = item;
    if (!canSurface(env)) { env.rerender(); return; }
    const name = C().nameFromItem(item);
    for (const [n, s] of es.surf.shown) if (s.kind === 'orbital' && n !== name) s.visible = false;
    if (!haveCube(env, name)) {
      env.rerender();
      const ok = await generate(env, [item]);
      if (!ok) return;
    }
    await showCube(env, name, { visible: true });
    env.rerender();
  }

  function haveCube(env, name) {
    return (env.rec.files || []).includes(name) || env.ed.cubes.some((c) => c.name === name) || (env.auxCubes || []).some((c) => c.name === name);
  }

  /** Küp üretimi (yardımcı iş). */
  async function generate(env, items) {
    const es = elecState(env);
    if (!env.cubes || es.surf.busy) return false;
    es.surf.busy = true;
    es.surf.error = '';
    es.surf.progress = T('Hacim verisi hazırlanıyor…', 'Preparing volume data…');
    env.rerender();
    try {
      const r = await env.cubes({ items, grid: es.surf.grid === 'custom' ? { spacing: es.surf.spacing, margin: es.surf.margin } : es.surf.grid });
      if (r && r.error) throw Object.assign(new Error(String(r.error)), { code: r.code });
      for (const c of (r && r.cubes) || []) {
        if (!env.auxCubes.some((x) => x.name === c.name)) env.auxCubes.push(c);
        else Object.assign(env.auxCubes.find((x) => x.name === c.name), c);
        env.cache.delete(c.name); // yeniden üretildiyse eskiyi at
        if (c.kind === 'cavity') es.cavity = null;
        if (!Array.isArray(env.rec.files)) env.rec.files = [];
        if (!env.rec.files.includes(c.name)) env.rec.files.push(c.name);
      }
      return true;
    } catch (e) {
      es.surf.error = e.code === 'E_CANCEL' ? T('Yüzey üretimi iptal edildi.', 'Surface generation was cancelled.') : `${e.message || e}`;
      return false;
    } finally {
      es.surf.busy = false;
      es.surf.progress = '';
      env.rerender();
    }
  }

  /** Küpü okur (önbellekli) ve sahnede gösterir. */
  async function loadCube(env, name) {
    if (env.cache.has(name)) return env.cache.get(name);
    if (!env.readCube) throw new Error(T('Hacim verisi okunamıyor', 'Volume data cannot be read'));
    const text = await env.readCube(name);
    if (typeof text !== 'string') throw new Error((text && text.error) || T('Hacim dosyası okunamadı', 'The volume file could not be read'));
    const cube = C().parse(text);
    const stats = C().stats(cube, { nonzero: /esp_mapped/.test(name) });
    const item = C().itemFromName(name) || name;
    const meta = [...env.ed.cubes, ...env.auxCubes].find((c) => c.name === name) || null;
    const ent = { name, text, cube, stats, item, kind: C().kindOf(item), meta };
    env.cache.set(name, ent);
    return ent;
  }

  async function showCube(env, name, patch = {}) {
    const es = elecState(env);
    let s;
    try {
      const ent = await loadCube(env, name);
      if (ent.kind === 'rdg' && haveCube(env, 'cube-signl2.cube')) await loadCube(env, 'cube-signl2.cube');
      s = es.surf.shown.get(name);
      if (!s) {
        s = { name, kind: ent.kind, item: ent.item, visible: true, iso: defaultIso(ent.kind), style: ent.kind === 'orbital' ? 'solid' : 'transparent', opacity: 0.75, colorPos: '#2563eb', colorNeg: '#dc2626', range: null, signed: signed(ent.kind), lobe: 'both', mapName: null, lo: null, hi: null, palette: 'rwb' };
        if (ent.kind === 'rdg' && env.cache.has('cube-signl2.cube')) {
          Object.assign(s, { mapName: 'cube-signl2.cube', style: 'solid' });
          SF().autoRange(env, surfApi(), s, ent);
        }
        if (ent.kind === 'esp_mapped') { s.range = Math.min(0.1, Math.max(0.01, Math.round(Math.max(Math.abs(ent.stats.min), Math.abs(ent.stats.max)) * 0.8 * 1000) / 1000)); s.opacity = 0.9; s.style = 'solid'; }
        es.surf.shown.set(name, s);
      }
      Object.assign(s, typeof patch === 'function' ? patch() : patch);
      syncScene(env);
    } catch (e) {
      es.surf.error = `${e.message || e}`;
    }
    return s;
  }

  /** Sahneye gönderilecek yüzey listesi. ESP haritası yoğunluk küpü üzerinde çizilir. */
  function sceneSurfaces(env) {
    const es = elecState(env);
    const list = [];
    for (const s of es.surf.shown.values()) {
      if (!s.visible) continue;
      const ent = env.cache.get(s.name) || (es.surf.derived.find((d) => d.name === s.name) || null);
      if (!ent) continue;
      const base = { key: `${env.rec.state.id}|${s.name}`, text: ent.text, kind: s.kind, iso: s.iso, style: s.style, opacity: s.opacity, colorPos: s.colorPos, colorNeg: s.colorNeg, signed: signed(s.kind), lobe: s.lobe || 'both' };
      if (s.kind === 'esp_mapped') {
        const dens = env.cache.get('cube-density.cube');
        if (!dens) continue;
        list.push({ ...base, key: `${base.key}|map`, text: dens.text, signed: false, map: { key: `${base.key}|esp`, text: ent.text, range: s.range } });
      } else {
        const m = s.mapName && s.lo != null && (env.cache.get(s.mapName) || es.surf.derived.find((d) => d.name === s.mapName));
        list.push(m ? { ...base, map: { cube: m.cube, lo: s.lo, hi: s.hi, palette: s.palette } } : base);
      }
    }
    return list;
  }

  function syncScene(env) {
    if (!env.scene) return;
    const es = elecState(env);
    // Önbellekten düşmüş (başka hesaba geçilip dönülmüş) görünür yüzeyler yeniden okunur
    es.failed = es.failed || new Set();
    const missing = [...es.surf.shown.values()].filter((s) => s.visible && !env.cache.has(s.name) && !es.failed.has(s.name) && !es.surf.derived.some((d) => d.name === s.name)).map((s) => s.name);
    for (const s of es.surf.shown.values()) if (s.visible && s.mapName && !env.cache.has(s.mapName) && !es.failed.has(s.mapName) && !es.surf.derived.some((d) => d.name === s.mapName)) missing.push(s.mapName);
    if ([...es.surf.shown.values()].some((s) => s.visible && s.kind === 'esp_mapped') && !env.cache.has('cube-density.cube') && !es.failed.has('cube-density.cube')) missing.push('cube-density.cube');
    if (missing.length && env.readCube && !es.reloading) {
      es.reloading = true;
      Promise.all(missing.map((n) => loadCube(env, n).catch(() => { es.failed.add(n); })))
        .then(() => { es.reloading = false; syncScene(env); });
    }
    env.scene.set('surfaces', sceneSurfaces(env));
    env.scene.set('clip', es.clip.near > 0 || es.clip.far > 0 ? { ...es.clip } : null);
    env.scene.set('cavity', SF() ? SF().cavityScene(env, surfApi()) : null);
    env.scene.set('plane', es.contour.in3d ? es.contour.scene : null);
    if (es.p3) {
      const { atoms } = env.ed;
      const L = P3().layers(es.p3, P3().atomProps(env.ed, env.rec.result), es.p3.bondLabels || es.p3.bondColors ? P3().bondProps(env.ed) : [], atoms || []);
      env.scene.set('charges', L.charges);
      env.scene.set('bonds', L.bonds);
      const g = es.p3.forces ? P3().gradientOf(env.rec.result) : null;
      env.scene.set('vectors', g && atoms && g.length === atoms.length ? P3().vectorArrows(atoms, g, es.p3.forceScale) : null);
    }
    const mu = env.ed.multipoles && env.ed.multipoles.dipole ? env.ed.multipoles.dipole.D : env.ed.dipole;
    env.scene.set('dipole', es.dipole && Array.isArray(mu) ? { mu, ...(es.p3 ? es.p3.mu : {}) } : null);
    env.scene.set('hbonds', es.hb ? { on: true } : null);
    env.scene.set('qtaim', es.qt && (es.qt.points || es.qt.paths) && env.ed.qtaim && P3() ? P3().qtaimScene(env.ed.qtaim, es.qt) : null);
    env.scene.apply();
  }

  function surfStatus(box, env) {
    const { h } = env;
    const es = elecState(env);
    if (es.surf.busy) {
      box.append(h('div', { class: 'calc-live', role: 'status', 'aria-live': 'polite' }, h('span', { class: 'calc-aux-progress', text: es.surf.progress || T('Hacim verisi hazırlanıyor…', 'Preparing volume data…') }), ' ',
        env.cancelCubes ? h('button', { type: 'button', class: 'btn ghost small', text: 'İptal', onclick: () => env.cancelCubes() }) : null));
    }
    if (es.surf.error) box.append(h('div', { class: 'calc-error', role: 'alert' }, h('b', { text: 'Yüzey üretilemedi' }), h('p', { text: es.surf.error })));
  }

  /* Yüzeyler */
  function renderSurfaces(box, env) {
    const { h } = env;
    const ed = env.ed;
    const es = elecState(env);
    if (!ed.abinit) { box.append(h('p', { class: 'muted', text: 'Yüzeyler (orbital, yoğunluk, elektrostatik potansiyel) HF, DFT ve korelasyonlu hesaplarda üretilir.' })); return; }
    // Üretim
    if (canSurface(env)) {
      const choices = cubeChoices(ed);
      const checks = h('div', { class: 'calc-cube-choices', role: 'group', 'aria-label': 'Üretilecek hacim verileri' },
        choices.map((c) => {
          const cb = h('input', { type: 'checkbox', value: c.item, checked: es.surf.want.has(c.item), onchange: (e) => { if (e.target.checked) es.surf.want.add(c.item); else es.surf.want.delete(c.item); } });
          return h('label', { class: 'calc-check' }, cb, h('span', { text: c.label }));
        }));
      const custom = h('input', { type: 'text', class: 'calc-input', placeholder: 'ör. mo:7, homo-3, b:lumo', 'aria-label': 'Ek orbitaller (virgülle)', value: es.surf.custom || '', oninput: (e) => { es.surf.custom = e.target.value; } });
      const grid = h('select', { class: 'table-select', 'aria-label': 'Izgara çözünürlüğü', onchange: (e) => { es.surf.grid = e.target.value; env.rerender(); } },
        [['coarse', 'Kaba (0,40 bohr)'], ['medium', 'Orta (0,25 bohr)'], ['fine', 'İnce (0,15 bohr)'], ['custom', 'Elle']].map(([v, l]) => h('option', { value: v, selected: v === es.surf.grid, text: l })));
      const gridCustom = es.surf.grid === 'custom' ? customGrid(env) : null;
      const shieldSel = (env.rec.files || []).includes('nmr-dm1.npy') ? h('label', { class: 'calc-unit' }, 'NMR perdeleme yoğunluğu ',
        h('select', { class: 'table-select', 'aria-label': 'Perdeleme yoğunluğu üretilecek atom', 'data-surf': 'shield', onchange: (e) => { es.surf.shieldAtom = Number(e.target.value) || 0; } },
          h('option', { value: '0', text: '—' }), ed.symbols.map((s, i) => h('option', { value: String(i + 1), text: `${s}${i + 1}`, selected: es.surf.shieldAtom === i + 1 })))) : null;
      const go = h('button', {
        type: 'button', class: 'btn primary small', text: 'Üret', disabled: es.surf.busy,
        onclick: async () => {
          const extra = String(es.surf.custom || '').split(/[,\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
          const bad = extra.filter((x) => !C().ITEM_RE.test(x));
          if (bad.length) { es.surf.error = T(`Geçersiz orbital: ${bad.join(', ')}`, `Invalid orbital: ${bad.join(', ')}`); env.rerender(); return; }
          let items = [...es.surf.want, ...extra];
          if (es.surf.shieldAtom) items.push(`shield:${es.surf.shieldAtom}`);
          if (items.includes('esp_mapped') && !items.includes('density')) items.push('density');
          if (items.includes('rdg') && !items.includes('signl2')) items.push('signl2');
          items = [...new Set(items)].slice(0, 24);
          if (!items.length) return;
          // Üretim ve yükleme sürerken satırlar kullanılabilir: o arada açılan ya da kapatılan yüzeyin seçimi korunur
          const touched = (es.surf.touched = new Set());
          const ok = await generate(env, items);
          const lead = items.find((it) => it !== 'cavity' && it !== 'signl2');
          if (ok) {
            for (const it of items) {
              if (it === 'cavity' || it === 'signl2' || (it === 'density' && items.includes('esp_mapped'))) continue;
              const name = C().nameFromItem(it);
              await showCube(env, name, () => (touched.has(name) ? {} : { visible: it === lead || it === 'esp_mapped' }));
              if (it === lead) env.rerender();
            }
          }
          if (es.surf.touched === touched) es.surf.touched = null;
          env.rerender();
        },
      });
      box.append(sec(h, 'Hacim verisi üret'), checks,
        h('div', { class: 'calc-row' }, h('label', { class: 'calc-unit' }, 'Ek orbitaller ', custom), h('label', { class: 'calc-unit' }, 'Izgara ', grid), gridCustom, shieldSel, go),
        h('p', { class: 'calc-note muted', text: ed.localWfn
          ? 'Küpler içe aktarılan dosyadaki dalga fonksiyonundan bu bilgisayarda üretilir ve hesap klasöründe saklanır. Elektrostatik potansiyel için hesabı hesap motoruyla yeniden yapın.'
          : 'Küpler kaydedilmiş dalga işlevinden üretilir ve hesap klasöründe saklanır. İnce ızgara büyük moleküllerde dakikalar sürebilir.' }));
    } else if (!env.cubes) {
      box.append(h('p', { class: 'calc-note muted', text: 'Yüzey üretimi masaüstü uygulamasında çalışır.' }));
    } else if (!ed.wavefunction) {
      box.append(h('p', { class: 'calc-note muted', text: 'Bu hesapta kaydedilmiş dalga işlevi yok; yüzey üretmek için hesabı yeniden çalıştırın.' }));
    }
    surfStatus(box, env);
    // Mevcut küpler
    const names = [...new Set([...(env.rec.files || []).filter((f) => /^cube-.+\.cube$/.test(f)), ...ed.cubes.map((c) => c.name), ...env.auxCubes.map((c) => c.name)])].filter((n) => /^cube-/.test(n));
    const all = [...names.map((n) => ({ name: n, item: C().itemFromName(n) || n, derived: false })), ...es.surf.derived.map((d) => ({ name: d.name, item: d.label, derived: true }))];
    if (all.length) {
      box.append(sec(h, 'Yüzeyler', h('span', { class: 'muted', text: `${all.length} ${T('hacim verisi', 'volume data sets')}` })));
      const list = h('div', { class: 'calc-surf-list' });
      for (const c of all) list.append(surfRow(env, c, all));
      box.append(list, SF().clipCard(env, surfApi()));
      if (all.some((c) => /esp_mapped/.test(c.name))) box.append(espLegend(env));
      box.append(arithmetic(env, all));
      box.append(contourPanel(env, all));
    } else if (canSurface(env) && !(env.rec.files || []).includes('cavity.json')) {
      box.append(h('p', { class: 'muted', text: 'Henüz hacim verisi yok. Yukarıdan seçip Üret\'e basın.' }));
    }
    const cav = SF().cavityCard(env, surfApi());
    if (cav) box.append(cav);
  }

  /** Elle ızgara: aralık ve kenar payı (bohr) ile kestirilen nokta sayısı. */
  function customGrid(env) {
    const { h } = env;
    const es = elecState(env);
    const sf = es.surf;
    if (!sf.spacing) { sf.spacing = 0.2; sf.margin = 6; }
    const note = h('span', { class: 'muted', 'data-surf': 'grid-note' });
    const upd = () => {
      const at = env.ed.atoms || [];
      const n = [1, 2, 3].map((k) => Math.ceil(((at.length ? Math.max(...at.map((a) => a[k])) - Math.min(...at.map((a) => a[k])) : 0) / C().BOHR_ANG + 2 * sf.margin) / sf.spacing) + 1);
      const tot = n[0] * n[1] * n[2];
      note.textContent = `${n.join(' × ')} = ${fmt(tot / 1e6, 2)} ${T('milyon nokta', 'million points')}${tot > 5e6 ? ` ${T('(sınır 5 milyon)', '(limit 5 million)')}` : ''}`;
      note.classList.toggle('warn', tot > 5e6);
    };
    const inp = (key, label, min, max, step) => h('input', { type: 'number', class: 'calc-num', min: String(min), max: String(max), step: String(step), value: String(sf[key]), 'aria-label': label, 'data-surf': key, oninput: (e) => { const v = Number(e.target.value); if (v >= min && v <= max) { sf[key] = v; upd(); } } });
    upd();
    return h('span', { class: 'calc-row' }, h('label', { class: 'calc-unit' }, 'Adım ', inp('spacing', 'Izgara aralığı (bohr)', 0.03, 1.5, 0.01), ' bohr'), h('label', { class: 'calc-unit' }, 'Kenar payı ', inp('margin', 'Izgara kenar payı (bohr)', 1, 20, 0.5), ' bohr'), note);
  }

  function surfRow(env, c, all) {
    const { h } = env;
    const es = elecState(env);
    const s = es.surf.shown.get(c.name);
    const kind = c.derived ? (es.surf.derived.find((d) => d.name === c.name) || {}).kind || 'calc' : C().kindOf(c.item);
    const label = c.derived ? c.item : itemLabelShort(c.item);
    const vis = h('input', {
      type: 'checkbox', checked: !!(s && s.visible), 'aria-label': `${label}: göster`,
      onchange: async (e) => {
        if (es.surf.touched) es.surf.touched.add(c.name);
        if (c.derived) { const d = es.surf.derived.find((x) => x.name === c.name); if (!es.surf.shown.has(c.name)) es.surf.shown.set(c.name, d.view); es.surf.shown.get(c.name).visible = e.target.checked; syncScene(env); env.rerender(); return; }
        if (kind === 'esp_mapped' && e.target.checked && !env.cache.has('cube-density.cube')) {
          try { await loadCube(env, 'cube-density.cube'); } catch { es.surf.error = T('ESP haritası için yoğunluk küpü gerekir; Elektron yoğunluğunu da üretin.', 'The ESP map needs the density cube; generate the electron density too.'); env.rerender(); return; }
        }
        await showCube(env, c.name, { visible: e.target.checked });
        env.rerender();
      },
    });
    const row = h('div', { class: 'calc-surf-row', 'data-name': c.name }, h('label', { class: 'calc-check' }, vis, h('b', { text: label })));
    const ent = env.cache.get(c.name) || (c.derived ? es.surf.derived.find((d) => d.name === c.name) : null);
    if (ent && ent.stats) row.append(h('span', { class: 'muted calc-surf-range', text: `${fmt(ent.stats.min, 4)} … ${fmt(ent.stats.max, 4)}` }));
    if (s) {
      const isoIn = h('input', { type: 'range', min: '0', max: '1000', step: '1', value: String(isoToSlider(s.iso, kind)), 'aria-label': `${label}: eş-değer` });
      const isoTxt = h('input', { type: 'number', class: 'calc-num', step: 'any', min: '0', value: String(s.iso), 'aria-label': `${label}: eş-değer (au)` });
      isoIn.addEventListener('input', () => { s.iso = sliderToIso(Number(isoIn.value), kind); isoTxt.value = String(+s.iso.toPrecision(3)); scheduleSync(env); });
      isoTxt.addEventListener('change', () => { const v = Math.abs(Number(isoTxt.value)); if (v > 0) { s.iso = v; isoIn.value = String(isoToSlider(v, kind)); syncScene(env); } });
      const style = h('select', { class: 'table-select', 'aria-label': `${label}: görünüm`, onchange: (e) => { s.style = e.target.value; syncScene(env); } },
        [['solid', 'Katı'], ['transparent', 'Saydam'], ['wire', 'Tel kafes']].map(([v, l]) => h('option', { value: v, selected: v === s.style, text: l })));
      const lobe = signed(kind) ? h('select', { class: 'table-select', 'aria-label': `${label}: ${T('loblar', 'lobes')}`, 'data-surf': 'lobe', onchange: (e) => { s.lobe = e.target.value; if (s.mapName) SF().autoRange(env, surfApi(), s, ent); syncScene(env); env.rerender(); } },
        [['both', 'İki lob'], ['pos', 'Yalnız +'], ['neg', 'Yalnız −']].map(([v, l]) => h('option', { value: v, selected: v === (s.lobe || 'both'), text: l }))) : null;
      const ctl = h('div', { class: 'calc-surf-ctl' }, h('label', { class: 'calc-unit' }, kind === 'esp_mapped' ? 'Yoğunluk eş-değeri ' : 'Eş-değer ', isoIn, isoTxt), style, lobe);
      if (kind !== 'esp_mapped') {
        const cp = h('input', { type: 'color', value: s.colorPos, 'aria-label': `${label}: ${signed(kind) ? 'artı faz rengi' : 'renk'}`, oninput: (e) => { s.colorPos = e.target.value; scheduleSync(env); } });
        ctl.append(cp);
        if (signed(kind)) ctl.append(h('input', { type: 'color', value: s.colorNeg, 'aria-label': `${label}: eksi faz rengi`, oninput: (e) => { s.colorNeg = e.target.value; scheduleSync(env); } }));
      } else {
        const rIn = h('input', { type: 'number', class: 'calc-num', step: '0.005', min: '0.001', value: String(s.range), 'aria-label': 'ESP renk ölçeği sınırı (au)', onchange: (e) => { const v = Math.abs(Number(e.target.value)); if (v > 0) { s.range = v; syncScene(env); env.rerender(); } } });
        ctl.append(h('label', { class: 'calc-unit' }, 'Ölçek ± ', rIn, ' au'));
      }
      if (s.style !== 'solid') {
        const op = h('input', { type: 'range', min: '0.1', max: '1', step: '0.05', value: String(s.opacity), 'aria-label': `${label}: saydamlık`, oninput: (e) => { s.opacity = Number(e.target.value); scheduleSync(env); } });
        ctl.append(h('label', { class: 'calc-unit' }, 'Opaklık ', op));
      }
      row.append(ctl);
      if (kind !== 'esp_mapped' && ent && ent.cube) row.append(SF().mapControls(env, surfApi(), s, ent, all));
    }
    if (env.saveOutput && ent && ent.text) row.append(h('button', { type: 'button', class: 'btn ghost small', text: '.cube', title: 'Hacim verisini kaydet', onclick: () => env.saveOutput(ent.text, c.derived ? `${c.name}` : c.name, 'text') }));
    if (env.reportOrbital && kind === 'orbital' && s && s.visible) row.append(h('button', { type: 'button', class: 'btn ghost small', text: 'Rapora ekle', title: 'Görüntüleyicideki orbital görüntüsünü rapora ekle', onclick: () => env.reportOrbital(c.item, s.iso) }));
    return row;
  }
  // Eş-değer kaydırıcısı logaritmik: 1e-4 … 0.5 au
  // (yerleşim işlevinde 1'e, indirgenmiş gradyanda 2'ye, Laplasyende 20'ye, perdeleme yoğunluğunda 100'e dek)
  const ISO_TOP = { elf: 1, rdg: 2, lap: 20, shield: 100 };
  const isoSpan = (kind) => { const hi = Math.log10(ISO_TOP[kind] || 0.5); return [ISO_TOP[kind] ? hi - 3 : -4, hi]; };
  function isoToSlider(v, kind) { const [a, b] = isoSpan(kind); return Math.round(((Math.max(a, Math.min(b, Math.log10(Math.max(1e-12, v)))) - a) / (b - a)) * 1000); }
  function sliderToIso(x, kind) { const [a, b] = isoSpan(kind); return 10 ** (a + (x / 1000) * (b - a)); }
  let syncTimer = null;
  function scheduleSync(env) {
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { syncTimer = null; syncScene(env); }, 120);
  }

  function espLegend(env) {
    const { h } = env;
    const es = elecState(env);
    const s = [...es.surf.shown.values()].find((x) => x.kind === 'esp_mapped');
    const r = s ? s.range : 0.05;
    return h('div', { class: 'calc-esp-legend', role: 'img', 'aria-label': T(`ESP renk ölçeği: kırmızı −${fmt(r, 3)} au, mavi +${fmt(r, 3)} au`, `ESP colour scale: red −${fmt(r, 3)} au, blue +${fmt(r, 3)} au`) },
      h('div', { class: 'calc-esp-bar' }),
      h('div', { class: 'calc-esp-ticks' },
        h('span', { text: `−${fmt(r, 3)} au (${fmt(-r * KCAL, 1)} kcal/mol)` }),
        h('span', { text: '0' }),
        h('span', { text: `+${fmt(r, 3)} au (+${fmt(r * KCAL, 1)})` })),
      h('p', { class: 'calc-note muted', text: 'Kırmızı: elektronca zengin (elektrofil saldırısına açık) bölgeler · Mavi: elektronca fakir bölgeler.' }));
  }

  /** Küp aritmetiği: A op B ya da k·A; sonuç yeni bir hacim verisi olarak listeye eklenir. */
  function arithmetic(env, all) {
    const { h } = env;
    const es = elecState(env);
    const opts = () => all.map((c) => h('option', { value: c.name, text: c.derived ? c.item : itemLabelShort(c.item) }));
    const a = h('select', { class: 'table-select', 'aria-label': 'Birinci hacim verisi' }, opts());
    const op = h('select', { class: 'table-select', 'aria-label': 'İşlem' },
      [['sub', 'A − B'], ['add', 'A + B'], ['mul', 'A × B'], ['scale', 'k · A'], ['square', 'A²'], ['abs', '|A|']].map(([v, l]) => h('option', { value: v, text: l })));
    const b = h('select', { class: 'table-select', 'aria-label': 'İkinci hacim verisi' }, opts());
    if (all[1]) b.value = all[1].name;
    const k = h('input', { type: 'number', class: 'calc-num', step: 'any', value: '1', 'aria-label': 'Çarpan k' });
    const msg = h('span', { class: 'muted', 'aria-live': 'polite' });
    const run = h('button', {
      type: 'button', class: 'btn ghost small', text: 'Hesapla',
      onclick: async () => {
        msg.textContent = '';
        try {
          const get = async (n) => { const d = es.surf.derived.find((x) => x.name === n); return d ? d.cube : (await loadCube(env, n)).cube; };
          const A = await get(a.value);
          const two = ['sub', 'add', 'mul'].includes(op.value);
          const B = two ? await get(b.value) : null;
          if (two && !C().sameGrid(A, B)) throw new Error(T('İki hacim verisi aynı ızgarada değil (aynı ızgara çözünürlüğüyle üretin)', 'The two volume data sets are not on the same grid (generate them with the same resolution)'));
          const labA = all.find((x) => x.name === a.value);
          const labB = all.find((x) => x.name === b.value);
          const la = labA.derived ? labA.item : itemLabelShort(labA.item);
          const lb = labB ? (labB.derived ? labB.item : itemLabelShort(labB.item)) : '';
          const label = { sub: `${la} − ${lb}`, add: `${la} + ${lb}`, mul: `${la} × ${lb}`, scale: `${k.value} · ${la}`, square: `(${la})²`, abs: `|${la}|` }[op.value];
          const res = C().combine(A, B, op.value, { k: Number(k.value) || 1, title: 'MolView', comment: label });
          const n = es.surf.derived.length + 1;
          const name = `cube-calc_${n}.cube`;
          const kind = op.value === 'sub' ? 'diff' : op.value === 'square' || op.value === 'abs' ? 'density' : 'calc';
          const text = C().write(res);
          const stats = C().stats(res);
          const view = { name, kind, item: label, visible: true, iso: defaultIso(kind), style: 'transparent', opacity: 0.75, colorPos: '#16a34a', colorNeg: '#f59e0b', range: null, signed: signed(kind), lobe: 'both', mapName: null, lo: null, hi: null, palette: 'rwb' };
          es.surf.derived.push({ name, label, kind, cube: res, text, stats, view });
          es.surf.shown.set(name, view);
          syncScene(env);
          env.rerender();
        } catch (e) { msg.textContent = String(e.message || e); }
      },
    });
    return h('div', { class: 'calc-arith' }, h('h4', { text: 'Küp aritmetiği' }),
      h('div', { class: 'calc-row' }, h('label', { class: 'calc-unit' }, 'A ', a), op, h('label', { class: 'calc-unit' }, 'B ', b), h('label', { class: 'calc-unit' }, 'k ', k), run, msg),
      h('p', { class: 'calc-note muted', text: 'Fark yoğunluğu, orbital karesi ya da ölçekleme; sonuç listeye eklenir ve .cube olarak kaydedilebilir.' }));
  }

  let planeId = 0;
  /** 2B kontur kesiti: düzlem üç atomla, eksenle ya da dik vektörle; istenirse 3B sahnede de çizilir. */
  function contourPanel(env, all) {
    const { h } = env;
    const es = elecState(env);
    const cs = es.contour;
    if (!cs.cube || !all.some((c) => c.name === cs.cube)) cs.cube = all[0].name;
    const cube = h('select', { class: 'table-select', 'aria-label': 'Kesit alınacak hacim verisi', onchange: (e) => { cs.cube = e.target.value; } },
      all.map((c) => h('option', { value: c.name, selected: c.name === cs.cube, text: c.derived ? c.item : itemLabelShort(c.item) })));
    const plane = h('select', { class: 'table-select', 'aria-label': 'Kesit düzlemi', onchange: (e) => { cs.plane = e.target.value; env.rerender(); } },
      [['xy', 'xy düzlemi'], ['xz', 'xz düzlemi'], ['yz', 'yz düzlemi'], ['atoms', 'Üç atomdan'], ['normal', 'Dik vektörden']].map(([v, l]) => h('option', { value: v, selected: v === cs.plane, text: l })));
    const atomsIn = cs.plane === 'normal'
      ? h('input', { type: 'text', class: 'calc-input short', value: cs.normal, 'aria-label': 'Düzleme dik vektör (ör. 1,1,0)', 'data-contour': 'normal', oninput: (e) => { cs.normal = e.target.value; } })
      : h('input', { type: 'text', class: 'calc-input short', value: cs.atoms, disabled: cs.plane !== 'atoms', 'aria-label': 'Düzlemi tanımlayan üç atom (ör. 1,2,3)', oninput: (e) => { cs.atoms = e.target.value; } });
    const listIn = h('input', { type: 'text', class: 'calc-input', value: cs.list, placeholder: T('otomatik — ör. ±0.01 ±0.05 0.1', 'automatic — e.g. ±0.01 ±0.05 0.1'), 'aria-label': 'Eş değer listesi (au)', 'data-contour': 'levels', oninput: (e) => { cs.list = e.target.value; } });
    const chk = (key, label) => h('label', { class: 'calc-check' }, h('input', { type: 'checkbox', checked: cs[key], 'data-contour': key, onchange: (e) => { cs[key] = e.target.checked; if (cs.in3d || key === 'in3d') drawIt(); } }), h('span', { text: label }));
    const off = h('input', { type: 'number', class: 'calc-num', step: '0.1', value: String(cs.offset), 'aria-label': 'Düzlem kayması (Å)', oninput: (e) => { cs.offset = Number(e.target.value) || 0; } });
    const nlev = h('select', { class: 'table-select', 'aria-label': 'Kontur düzeyi sayısı', onchange: (e) => { cs.levels = Number(e.target.value); } },
      [4, 6, 8].map((n) => h('option', { value: String(n), selected: n === cs.levels, text: `${n * 2} ${T('düzey', 'levels')}` })));
    const host = h('div', { class: 'calc-contour' });
    const msg = h('span', { class: 'muted', 'aria-live': 'polite' });
    let lastSVG = cs.svg || '';
    if (lastSVG) host.innerHTML = lastSVG;
    const drawIt = async () => {
      msg.textContent = '';
      try {
        const d = es.surf.derived.find((x) => x.name === cs.cube);
        const ent = d || await loadCube(env, cs.cube);
        const cb = ent.cube;
        let pl;
        if (cs.plane === 'atoms') {
          const ix = String(cs.atoms).split(/[,\s]+/).map((x) => Number(x) - 1).filter((x) => Number.isInteger(x));
          if (ix.length !== 3 || ix.some((x) => x < 0 || x >= cb.atoms.length) || new Set(ix).size !== 3) throw new Error(T('Üç farklı atom numarası girin (ör. 1,2,3)', 'Enter three different atom numbers (e.g. 1,2,3)'));
          const P = ix.map((i) => [cb.atoms[i].x, cb.atoms[i].y, cb.atoms[i].zc]);
          pl = C().planeFromPoints(...P);
          if (!pl) throw new Error(T('Bu üç atom bir doğru üzerinde; düzlem tanımlanamıyor', 'These three atoms are collinear; no plane can be defined'));
          if (cs.offset) pl.center = pl.center.map((x, k) => x + (cs.offset / C().BOHR_ANG) * pl.normal[k]);
        } else if (cs.plane === 'normal') {
          const nv = String(cs.normal).trim().split(/[,;\s]+/).map(Number);
          if (nv.length !== 3 || !nv.every(Number.isFinite) || Math.hypot(...nv) < 1e-9) throw new Error(T('Dik vektör için üç sayı girin (ör. 1,1,0)', 'Enter three numbers for the normal vector (e.g. 1,1,0)'));
          pl = C().planeFromNormal(cb, nv, cs.offset / C().BOHR_ANG);
        } else pl = C().planeFromAxis(cb, cs.plane, cs.offset / C().BOHR_ANG);
        const sl = C().slice(cb, pl, { res: 180 });
        const kind = d ? (d.kind === 'diff' ? 'diff' : 'orbital') : ent.kind;
        const own = String(cs.list).trim() ? SF().parseLevels(cs.list) : null;
        if (String(cs.list).trim() && (!own || !own.length)) throw new Error(T('Eş değer listesi sayılardan oluşmalı (ör. ±0.01 ±0.05 0.1)', 'The level list must contain numbers (e.g. ±0.01 ±0.05 0.1)'));
        const levels = own || C().contourLevels(kind === 'calc' ? 'orbital' : kind, { count: cs.levels });
        const labels = env.ed.symbols.length === cb.atoms.length ? env.ed.symbols.map((s, i) => `${s}${i + 1}`) : null;
        lastSVG = contourSVG(sl, levels, { size: 420, atomLabels: labels, title: d ? d.label : itemLabelShort(ent.item) });
        cs.svg = lastSVG;
        host.innerHTML = lastSVG;
        cs.scene = cs.in3d ? { key: `${env.rec.state.id}|${++planeId}`, ...SF().planeScene(sl, levels, { fill: cs.fill }) } : null;
        syncScene(env);
      } catch (e) { msg.textContent = String(e.message || e); }
    };
    const save = async (k) => {
      if (!lastSVG || !env.saveOutput) return;
      if (k === 'svg') await env.saveOutput(lastSVG, `${env.base}-kontur.svg`, 'text');
      else if (env.svgToPNG) await env.saveOutput(await env.svgToPNG(lastSVG, 840, 840), `${env.base}-kontur.png`, 'dataurl');
    };
    return h('div', { class: 'calc-contour-panel' }, h('h4', { text: '2B kontur kesiti' }),
      h('div', { class: 'calc-row' }, cube, plane, atomsIn, h('label', { class: 'calc-unit' }, 'Kayma ', off, ' Å'), nlev,
        h('button', { type: 'button', class: 'btn ghost small', text: 'Çiz', onclick: drawIt }), msg),
      h('div', { class: 'calc-row' }, h('label', { class: 'calc-unit' }, 'Eş değerler (au) ', listIn), chk('in3d', '3B sahnede göster'), chk('fill', 'Düzlemi renklendir')),
      host,
      h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Kesiti kaydet:' }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'PNG', onclick: () => save('png') }),
        h('button', { type: 'button', class: 'btn ghost small', text: 'SVG', onclick: () => save('svg') })),
      h('p', { class: 'calc-note muted', text: 'Mavi düz çizgiler pozitif, kırmızı kesikli çizgiler negatif değerlerdir; düzleme 1 bohr\'dan yakın atomlar işaretlenir.' }));
  }

  /* Yükler ve bağlar */
  function renderCharges(box, env) {
    const { h } = env;
    const ed = env.ed;
    const es = elecState(env);
    const sch = chargeSchemes(ed.charges);
    if (!sch.length) { box.append(h('p', { class: 'muted', text: 'Bu hesapta atom yükü yok.' })); return; }
    box.append(sec(h, 'Atom yükleri'));
    if (es.p3) box.append(P3().card(env, es.p3, P3().atomProps(ed, env.rec.result), P3().bondProps(ed), { sync: () => syncScene(env), rerender: () => env.rerender() }));
    const sp = ed.spinDensity ? Object.keys(ed.spinDensity).filter((k) => Array.isArray(ed.spinDensity[k])) : [];
    const t = h('table', { class: 'calc-table calc-q-table' });
    t.append(h('thead', {}, h('tr', {}, h('th', { text: 'Atom' }), sch.map((s) => h('th', { class: 'num', title: s.note, text: s.label })), sp.map((k) => h('th', { class: 'num', title: 'Atom spin nüfusu (α − β)', text: `Spin (${SCHEME_LABEL[k] || k})` })))));
    const tb = h('tbody');
    ed.symbols.forEach((sym, i) => {
      tb.append(h('tr', {}, h('th', { text: `${sym}${i + 1}` }),
        sch.map((s) => h('td', { class: 'num', text: fmt(ed.charges[s.key][i], 4) })),
        sp.map((k) => h('td', { class: 'num', text: fmt(ed.spinDensity[k][i], 4) }))));
    });
    tb.append(h('tr', { class: 'sum' }, h('th', { text: 'Toplam' }), sch.map((s) => h('td', { class: 'num', text: fmt(sum(ed.charges[s.key]), 4) })), sp.map((k) => h('td', { class: 'num', text: fmt(sum(ed.spinDensity[k]), 4) }))));
    t.append(tb);
    box.append(h('div', { class: 'calc-scroll' }, t));
    box.append(h('p', { class: 'calc-note muted', text: 'Yükler e (temel yük) birimindedir. Şemalar farklı tanımlara dayanır; karşılaştırmayı aynı şema içinde yapın. Sütun başlıklarının üzerine gelince açıklama görünür.' }));
    if (ed.espFit) {
      const rows = Object.entries(ed.espFit);
      box.append(h('h4', { text: 'ESP uydurma kalitesi' }), h('table', { class: 'calc-table' },
        h('thead', {}, h('tr', {}, h('th', { text: 'Şema' }), h('th', { class: 'num', text: 'Nokta' }), h('th', { class: 'num', text: 'RMS (au)' }), h('th', { class: 'num', text: 'RRMS' }), h('th', { class: 'num', text: '|μ| uydurma (D)' }))),
        h('tbody', {}, rows.map(([k, f]) => h('tr', {}, h('th', { text: `${SCHEME_LABEL[k] || k}${f.dipole_constrained ? ' · dipol kısıtlı' : ''}` }), h('td', { class: 'num', text: String(f.npoints) }), h('td', { class: 'num', text: U().sci(f.rms_au, 2) }), h('td', { class: 'num', text: fmt(f.rrms, 3) }), h('td', { class: 'num', text: Array.isArray(f.dipole_D) ? fmt(Math.hypot(...f.dipole_D), 3) : '—' }))))));
    }
    // Bağ dereceleri
    const br = bondRows(ed);
    if (br.length) {
      const hasM = br.some((r) => r.mayer != null);
      const hasW = br.some((r) => r.wiberg != null);
      box.append(h('h4', { text: 'Bağ dereceleri' }), h('div', { class: 'calc-scroll' }, h('table', { class: 'calc-table' },
        h('thead', {}, h('tr', {}, h('th', { text: 'Bağ' }), h('th', { class: 'num', text: 'Uzaklık (Å)' }), hasM ? h('th', { class: 'num', text: 'Mayer' }) : null, hasW ? h('th', { class: 'num', text: 'Wiberg' }) : null)),
        h('tbody', {}, br.map((r) => h('tr', {}, h('th', { text: `${r.a}${r.i + 1}–${r.b}${r.j + 1}` }), h('td', { class: 'num', text: fmt(r.dist, 3) }), hasM ? h('td', { class: 'num', text: r.mayer != null ? fmt(r.mayer, 3) : '—' }) : null, hasW ? h('td', { class: 'num', text: r.wiberg != null ? fmt(r.wiberg, 3) : '—' }) : null))))));
      if (ed.valence) {
        const keys = Object.keys(ed.valence);
        box.append(h('details', { class: 'calc-details' }, h('summary', { text: 'Atom değerlikleri (bağ derecesi toplamları)' }), h('table', { class: 'calc-table' },
          h('thead', {}, h('tr', {}, h('th', { text: 'Atom' }), keys.map((k) => h('th', { class: 'num', text: k === 'mayer' ? 'Mayer' : k === 'wiberg' ? 'Wiberg' : k })))),
          h('tbody', {}, ed.symbols.map((s, i) => h('tr', {}, h('th', { text: `${s}${i + 1}` }), keys.map((k) => h('td', { class: 'num', text: fmt(ed.valence[k][i], 3) }))))))));
      }
      box.append(h('p', { class: 'calc-note muted', text: 'Mayer bağ dereceleri yoğunluk ve örtüşme matrislerinden; Wiberg dereceleri doğal atom orbitali temelinde (yarı-ampirik yöntemlerde kendi temellerinde) hesaplanır. Tek bağ ≈ 1, çift bağ ≈ 2.' }));
    }
    const ib = iboSummary(ed);
    if (ib) {
      const c = ib.counts || {};
      box.append(h('h4', { text: 'Yerelleşmiş bağ orbitalleri (Lewis yapısı)' }),
        h('p', {}, T(`${c.bond || 0} bağ orbitali · ${c.lone || 0} yalın çift · ${c.core || 0} iç kabuk${c.multi ? ` · ${c.multi} çok merkezli` : ''}`, `${c.bond || 0} bond orbitals · ${c.lone || 0} lone pairs · ${c.core || 0} core${c.multi ? ` · ${c.multi} multi-centre` : ''}`)));
      if (ib.bonds.length) {
        box.append(h('table', { class: 'calc-table' },
          h('thead', {}, h('tr', {}, h('th', { text: 'Bağ' }), h('th', { class: 'num', text: 'Elektron çifti' }), h('th', { class: 'num', text: 'Birinci atom payı' }))),
          h('tbody', {}, ib.bonds.map((b) => h('tr', {}, h('th', { text: b.label }), h('td', { class: 'num', text: fmt(b.n, 1) }), h('td', { class: 'num', text: b.polarization != null ? `${fmt(100 * b.polarization, 1)} %` : '—' }))))));
      }
      if (ib.lonePairs.length) box.append(h('p', {}, h('b', { text: 'Yalın çiftler: ' }), ib.lonePairs.map((l) => `${l.label} ${fmt(l.n, 0)}`).join(' · ')));
      if (ib.multi.length) box.append(h('p', { class: 'muted' }, h('b', { text: 'Çok merkezli orbitaller: ' }), ib.multi.map((m) => m.atoms.join('–')).join(' · ')));
      if (ib.truncated) box.append(h('p', { class: 'calc-note muted', text: 'Liste kısaltıldı (çok sayıda orbital).' }));
      box.append(h('p', { class: 'calc-note muted', text: 'İçsel bağ orbitalleri (IBO) dolu orbitallerin yerelleştirilmesiyle bulunur; iki merkezli olanlar bağ, tek merkezli olanlar yalın çifttir. Kutuplanma birinci atomun elektron payıdır.' }));
    }
    // H-bağları
    const hb = hbonds(ed.atoms);
    const hbCb = h('input', { type: 'checkbox', checked: es.hb, onchange: (e) => { es.hb = e.target.checked; syncScene(env); } });
    box.append(h('h4', { text: 'Hidrojen bağları' }));
    if (hb.length) {
      box.append(h('label', { class: 'calc-check' }, hbCb, h('span', { text: 'Sahnede göster' })),
        h('table', { class: 'calc-table' }, h('thead', {}, h('tr', {}, h('th', { text: 'D–H···A' }), h('th', { class: 'num', text: 'H···A (Å)' }), h('th', { class: 'num', text: 'Açı (°)' }))),
          h('tbody', {}, hb.map((b) => h('tr', {}, h('th', { text: `${ed.symbols[b.d]}${b.d + 1}–H${b.h + 1}···${ed.symbols[b.a]}${b.a + 1}` }), h('td', { class: 'num', text: fmt(b.dist, 3) }), h('td', { class: 'num', text: fmt(b.angle, 1) }))))));
    } else box.append(h('p', { class: 'muted', text: 'Hidrojen bağı bulunmadı (H···A ≤ 2,5 Å, D–H···A ≥ 120°; D, A: N, O, F).' }));
    const csv = h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Tabloları kaydet:' }),
      h('button', { type: 'button', class: 'btn ghost small', text: 'Yükler CSV', onclick: () => env.saveOutput && env.saveOutput(chargesCSV(ed), `${env.base}-yukler.csv`, 'text') }),
      br.length ? h('button', { type: 'button', class: 'btn ghost small', text: 'Bağlar CSV', onclick: () => env.saveOutput && env.saveOutput(bondsCSV(ed), `${env.base}-baglar.csv`, 'text') }) : null,
      env.onAction ? h('button', { type: 'button', class: 'btn ghost small', text: 'Rapora ekle', title: 'Yük tablosunu rapora blok olarak ekle', onclick: () => env.onAction('reportCharges', env.rec, sch.map((s) => s.key)) }) : null);
    box.append(csv);
  }

  /** Optik dönme: [α] (derece·cm³·dm⁻¹·g⁻¹) tablosu ve dağılım eğrisi (ORD). */
  const optrotLines = (o) => ((o && o.lines) || []).filter((r) => Number.isFinite(r.specific)).sort((a, b) => b.wavelength_nm - a.wavelength_nm);
  const optrotCSV = (o) => ['lambda_nm;ozgul_donme;molar_donme;beta_au', ...optrotLines(o).map((r) => [r.wavelength_nm, r.specific, r.molar, r.beta_au].join(';'))].join('\n') + '\n';
  const OR_AXES = { xLabel: 'Dalga boyu (nm)', yLabel: '[α] (° cm³ dm⁻¹ g⁻¹)' };
  function optrotCard(box, env, o) {
    const { h } = env;
    const list = optrotLines(o);
    if (!list.length) return;
    box.append(h('h4', { text: 'Optik dönme' }));
    if (list.length > 2 && M3D.Plot) {
      const holder = h('div', { class: 'calc-plot calc-optrot-plot' });
      box.append(holder);
      const up = list.slice().reverse();
      const plot = M3D.Plot.create(holder, { ...OR_AXES, series: [{ name: '[α]', x: up.map((r) => r.wavelength_nm), y: up.map((r) => r.specific), markers: true }], ariaLabel: 'Optik dönme dağılımı (ORD)' });
      if (env.addPlot) env.addPlot(plot);
    }
    box.append(h('table', { class: 'calc-table calc-optrot' },
      h('thead', {}, h('tr', {}, h('th', { text: 'λ (nm)' }), h('th', { class: 'num', text: '[α] (° cm³ dm⁻¹ g⁻¹)' }), h('th', { class: 'num', text: '[φ] (° cm² dmol⁻¹)' }))),
      h('tbody', {}, list.map((r) => h('tr', {}, h('th', { text: fmt(r.wavelength_nm, 1) }), h('td', { class: 'num', text: fmt(r.specific, 2) }), h('td', { class: 'num', text: fmt(r.molar, 2) }))))),
    h('p', { class: 'calc-note', hidden: list.some((r) => Math.abs(r.specific) >= 0.05), text: 'Dönme sıfır: molekül akiral (ya da bu geometride bakışımlı).' }),
    h('p', { class: 'calc-note muted', text: 'Artı değer sağa (+), eksi değer sola (−) çevirmedir. Tek geometrinin değeridir: esnek moleküllerde konformerlerin Boltzmann ortalaması alınmalı, küçük değerlerin (yaklaşık ±20) işareti temkinle yorumlanmalıdır.' }),
    h('div', { class: 'calc-export' }, h('span', { class: 'muted', text: 'Optik dönme:' }),
      h('button', { type: 'button', class: 'btn ghost small', text: 'CSV', onclick: () => env.saveOutput && env.saveOutput(optrotCSV(o), `${env.base}-optik-donme.csv`, 'text') })));
  }

  /* Elektrik özellikler */
  function renderElectric(box, env) {
    const { h } = env;
    const ed = env.ed;
    const es = elecState(env);
    const mrows = multipoleRows(ed.multipoles, ed.dipole);
    const dip = mrows.find((r) => r.key === 'dipole');
    if (dip) {
      const cb = h('input', { type: 'checkbox', checked: es.dipole, onchange: (e) => { es.dipole = e.target.checked; syncScene(env); env.rerender(); } });
      box.append(sec(h, 'Dipol momenti', h('label', { class: 'calc-check' }, cb, h('span', { text: 'Sahnede ok' }))));
      if (es.dipole && es.p3) box.append(P3().dipoleControls(env, es.p3, { sync: () => syncScene(env) }));
      const tot = dip.rows[3][1];
      box.append(h('p', { class: 'calc-big' }, h('b', { text: `${fmt(tot, 3)} D` }), h('span', { class: 'muted', text: ` · ${fmt(tot / 2.541746473, 4)} au · ${fmt(tot * 3.33564, 2)} × 10⁻³⁰ C·m` })),
        h('p', { class: 'muted', text: `x ${fmt(dip.rows[0][1], 4)} · y ${fmt(dip.rows[1][1], 4)} · z ${fmt(dip.rows[2][1], 4)} D` }),
        h('p', { class: 'calc-note muted', text: 'Ok fizik uzlaşımında eksi uçtan artı uca doğrudur; başlangıcı, ölçeği ve yönü değiştirilebilir.' }));
    }
    for (const t of mrows.filter((r) => r.key !== 'dipole')) {
      const big = t.rows.length > 6;
      const tbl = h('table', { class: 'calc-table calc-mp' }, h('tbody', {}, t.rows.map(([k, v]) => h('tr', {}, h('th', { text: k }), h('td', { class: 'num', text: fmt(v, 4) })))));
      if (big || t.key === 'quadc') box.append(h('details', { class: 'calc-details' }, h('summary', { text: `${t.title} (${t.unit})` }), tbl));
      else box.append(h('h4', { text: `${t.title} (${t.unit})` }), tbl);
    }
    const pr = polarRows(ed.polar);
    if (pr.length) {
      box.append(h('h4', { text: 'Kutuplanabilirlik ve hiperkutuplanabilirlik' }), h('table', { class: 'calc-table' },
        h('thead', {}, h('tr', {}, h('th', { text: '' }), h('th', { class: 'num', text: 'au' }), h('th', { class: 'num', text: 'Birim' }), h('th', { class: 'num', text: '' }))),
        h('tbody', {}, pr.map((r) => h('tr', {}, h('th', { text: r.label }), h('td', { class: 'num', text: fmt(r.au, 3) }), h('td', { class: 'num', text: Number.isFinite(r.si) ? fmt(r.si, 4) : '—' }), h('td', { class: 'unit', text: r.siUnit }))))));
      const m = ed.polar.method || {};
      const how = [m.alpha ? `α: ${m.alpha === 'analytic' ? T('analitik yanıt', 'analytic response') : T('sonlu alan', 'finite field')}` : null, m.beta ? `β: ${m.beta === 'analytic' ? T('analitik', 'analytic') : T('sonlu alan', 'finite field')}` : null, m.gamma ? `γ: ${T('sonlu alan', 'finite field')}` : null].filter(Boolean).join(' · ');
      if (how) box.append(h('p', { class: 'calc-note muted', text: how }));
      if (ed.polar.alpha && Array.isArray(ed.polar.alpha.tensor_au)) {
        const tt = ed.polar.alpha.tensor_au;
        box.append(h('details', { class: 'calc-details' }, h('summary', { text: 'α tensörü (au)' }), h('table', { class: 'calc-table calc-mp' },
          h('thead', {}, h('tr', {}, h('th', { text: '' }), AX.map((a) => h('th', { class: 'num', text: a })))),
          h('tbody', {}, tt.map((row, i) => h('tr', {}, h('th', { text: AX[i] }), row.map((v) => h('td', { class: 'num', text: fmt(v, 4) }))))))));
      }
      box.append(h('p', { class: 'calc-note muted', text: '1 au α = 0,1482 Å³; β ve γ için esu dönüşümü Gauss birimleriyle yapılır. Doğrusal olmayan optik karşılaştırmalarında aynı uzlaşımı (β∥, toplam β) kullanın.' }));
    }
    if (ed.polar && ed.polar.optrot) optrotCard(box, env, ed.polar.optrot);
    if (ed.volume) {
      const v = ed.volume;
      box.append(h('h4', { text: 'Moleküler hacim' }), h('table', { class: 'calc-table' }, h('tbody', {},
        h('tr', {}, h('th', { text: 'Hacim' }), h('td', { class: 'num', text: `${fmt(v.ang3, 2)} ± ${fmt(v.ang3_err, 2)} Å³` })),
        h('tr', {}, h('th', { text: 'Molar hacim' }), h('td', { class: 'num', text: `${fmt(v.cm3_mol, 2)} ± ${fmt(v.cm3_mol_err, 2)} cm³/mol` })),
        Number.isFinite(v.onsager_radius_ang) ? h('tr', {}, h('th', { text: 'Önerilen boşluk yarıçapı (a₀)' }), h('td', { class: 'num', text: `${fmt(v.onsager_radius_ang, 2)} Å` })) : null)),
      h('p', { class: 'calc-note muted', text: T(`${fmt(v.iso_au, 3)} au yoğunluk eş-yüzeyinin içi; ${v.points} noktalı Monte Carlo tümlevi (tohum ${v.seed}), belirsizlik 1σ.`, `Inside the ${fmt(v.iso_au, 3)} au density isosurface; Monte Carlo integration with ${v.points} points (seed ${v.seed}), 1σ uncertainty.`) }));
    }
    if (ed.cdft) {
      const rows = cdftRows(ed.cdft);
      box.append(h('h4', { text: 'Kavramsal DFT tanımlayıcıları' }), h('table', { class: 'calc-table' }, h('tbody', {}, rows.map((r) => h('tr', {}, h('th', { text: r.label }), h('td', { class: 'num', text: `${fmt(r.value, 3)} ${r.unit}` }))))));
      const k = ed.cdft.koopmans;
      if (k && Number.isFinite(k.IP_eV)) box.append(h('p', { class: 'calc-note muted', text: T(`Koopmans yaklaşımıyla: IP ≈ −ε(HOMO) = ${fmt(k.IP_eV, 2)} eV, EA ≈ −ε(LUMO) = ${fmt(k.EA_eV, 2)} eV.`, `Koopmans approximation: IP ≈ −ε(HOMO) = ${fmt(k.IP_eV, 2)} eV, EA ≈ −ε(LUMO) = ${fmt(k.EA_eV, 2)} eV.`) }));
      const f = ed.cdft.fukui;
      if (f && Array.isArray(f.f_plus)) {
        box.append(h('h4', { text: 'Yoğunlaştırılmış Fukui işlevleri' }), h('div', { class: 'calc-scroll' }, h('table', { class: 'calc-table' },
          h('thead', {}, h('tr', {}, h('th', { text: 'Atom' }), h('th', { class: 'num', title: 'Nükleofil saldırısına yatkınlık', text: 'f⁺' }), h('th', { class: 'num', title: 'Elektrofil saldırısına yatkınlık', text: 'f⁻' }), h('th', { class: 'num', title: 'Radikal saldırısına yatkınlık', text: 'f⁰' }), h('th', { class: 'num', title: 'Çift tanımlayıcı Δf = f⁺ − f⁻', text: 'Δf' }), h('th', { class: 'num', title: 'Yerel elektrofilisite ω·f⁺', text: 'ωₖ (eV)' }))),
          h('tbody', {}, ed.symbols.map((s, i) => h('tr', {}, h('th', { text: `${s}${i + 1}` }), ['f_plus', 'f_minus', 'f_zero', 'dual', 'omega_local_eV'].map((key) => h('td', { class: 'num', text: Array.isArray(f[key]) ? fmt(f[key][i], 3) : '—' }))))))),
        h('p', { class: 'calc-note muted', text: 'ΔSCF ile N, N+1 ve N−1 elektronlu hesaplardan; atom katkıları Hirshfeld yükleriyle. En büyük f⁺ nükleofilin, en büyük f⁻ elektrofilin saldıracağı atomu gösterir.' }));
      }
    }
    if (ed.qtaim && P3()) qtaimCard(box, env, ed.qtaim);
    if (!dip && !mrows.length && !pr.length && !ed.volume && !ed.cdft && !ed.qtaim) box.append(h('p', { class: 'muted', text: 'Bu hesapta elektrik özellik yok. Kurulumda Özellikler bölümünden çok kutupları, hacmi ya da kavramsal DFT\'yi seçin; kutuplanabilirlik için iş türünü Kutuplanabilirlik yapın.' }));
  }

  const api = {
    SCHEMES, orbitalSets, itemFor, indexOfItem, levelRows, levelDiagramSVG, extractElec, chargeSchemes, chargeColor, chargeRange,
    chargesCSV, bondRows, bondsCSV, iboSummary, hbonds, chargeCenter, dipoleArrow, multipoleRows, polarRows, optrotLines, optrotCSV, OR_AXES, cdftRows, qtaimCard, stabilityText,
    defaultIso, cubeChoices, contourSVG, chargeTableHTML, chargesBlock, orbitalBlock, isoToSlider, sliderToIso,
    renderOrbitals, renderSurfaces, renderCharges, renderElectric, selectOrbital, syncScene, elecState,
  };
  M3D.CalcElec = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
