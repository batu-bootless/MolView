/*
 * Gerçek (deneysel) kristal yapılar — kamu malı kristal yapı veritabanından (COD).
 *
 * Özellikle anorganik tuz, oksit, kompleks ve minerallerde, kuvvet alanıyla üretilen
 * yaklaşık geometri yerine deneysel kristal koordinatlarını (CIF) getirir.
 *
 * Çevrimiçi erişim OPTIMADE standardı üzerinden yapılır (kimyasal formülle arama):
 *   https://www.crystallography.net/cod/optimade/v1/structures?filter=chemical_formula_reduced="ClNa"
 * Sonuçtaki kayıt kimliğiyle CIF indirilir:
 *   https://www.crystallography.net/cod/<ID>.cif
 *
 * Saf yardımcılar (formül, URL, ayrıştırma, CIF özeti) birim testlerle sınanır; ağ gerektirmez.
 * Marka adı arayüzde görünmez; kaynak Türkçe genel adla ("Kristal yapı veritabanı") gösterilir,
 * atıf yalnızca Lisanslar ekranındadır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const BASE = 'https://www.crystallography.net/cod';
  const OPTIMADE = `${BASE}/optimade/v1/structures`;
  // Kamu malı kristal yapı veritabanı aynası (birincil kesintiye uğradığında yedek; HTTPS).
  // OPTIMADE yerine eski arama arayüzünü (düz kimlik listesi) sunar.
  const MIRROR = 'https://qiserver.ugr.es/cod';
  const TIMEOUT = 30000;
  const MAX_ATOMS_HINT = 2000; // çok büyük hücreler görüntülemede ağır olabilir (bilgi amaçlı)

  // Kristal yapısı önerilen elementler: metal/yarı metal içeren ya da karbonsuz çok bileşenli
  // (tuz/oksit/mineral) yapılar. Organik küçük moleküller için önerilmez (zaten iyi üretiliyor).
  const METALS = new Set([
    'Li', 'Na', 'K', 'Rb', 'Cs', 'Fr', 'Be', 'Mg', 'Ca', 'Sr', 'Ba', 'Ra',
    'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn',
    'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd',
    'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg',
    'Al', 'Ga', 'In', 'Sn', 'Tl', 'Pb', 'Bi', 'Po',
    'La', 'Ce', 'Pr', 'Nd', 'Pm', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb', 'Lu',
    'Ac', 'Th', 'Pa', 'U', 'Np', 'Pu',
  ]);

  function gcd(a, b) {
    a = Math.abs(a);
    b = Math.abs(b);
    while (b) {
      [a, b] = [b, a % b];
    }
    return a || 1;
  }

  /* Element sayımından OPTIMADE "chemical_formula_reduced": elementler alfabetik, oranlar
   * en büyük ortak bölene indirgenir, 1 olan sayı yazılmaz. Örn. {Na:1,Cl:1}→"ClNa",
   * {Cu:1,S:1,O:4}→"CuO4S", {Al:2,O:3}→"Al2O3", {H:2,O:1}→"H2O". */
  function reducedFormula(elements) {
    const entries = Object.entries(elements || {})
      .map(([el, n]) => [el, Math.round(Number(n) || 0)])
      .filter(([, n]) => n > 0);
    if (!entries.length) return '';
    let g = 0;
    for (const [, n] of entries) g = gcd(g, n);
    g = g || 1;
    return entries
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      .map(([el, n]) => el + (n / g > 1 ? n / g : ''))
      .join('');
  }

  /* Hill sıralı, boşluklu formül (aynadaki eski arama arayüzü için): karbon varsa C, H,
   * sonra alfabetik; yoksa tümü alfabetik. Oranlar GCD ile indirgenir, 1 yazılmaz.
   * Örn. {Na:4,Cl:4}->"Cl Na", {Al:2,O:3}->"Al2 O3", {Ca:1,F:2}->"Ca F2". */
  function hillFormula(elements) {
    const entries = Object.entries(elements || {})
      .map(([el, n]) => [el, Math.round(Number(n) || 0)])
      .filter(([, n]) => n > 0);
    if (!entries.length) return '';
    let g = 0;
    for (const [, n] of entries) g = gcd(g, n);
    g = g || 1;
    const hasC = entries.some(([el]) => el === 'C');
    const rank = (el) => (hasC && el === 'C' ? '\x00' : hasC && el === 'H' ? '\x01' : el);
    return entries
      .sort((a, b) => (rank(a[0]) < rank(b[0]) ? -1 : rank(a[0]) > rank(b[0]) ? 1 : 0))
      .map(([el, n]) => el + (n / g > 1 ? n / g : ''))
      .join(' ');
  }

  /* Ayna eski arama arayüzü: düz metin kimlik listesi döndürür (satır başına bir kayıt). */
  const mirrorSearchUrl = (hill) =>
    `${MIRROR}/result.php?formula=${encodeURIComponent(hill)}&format=lst`;

  /* result.php&format=lst düz metni → COD kimlik dizisi (5-8 haneli sayılar). */
  function parseIdList(text) {
    return String(text || '')
      .split(/\s+/)
      .map((s) => s.trim())
      .filter((s) => /^\d{5,8}$/.test(s));
  }

  // Bir yapı için kristal araması anlamlı mı? (anorganik/metal/tuz; makro ya da saf organik değil)
  function candidate(info) {
    if (!info || info.isMacro) return false;
    const els = info.elements || {};
    const keys = Object.keys(els);
    if (keys.length < 2) return false;
    if (keys.some((el) => METALS.has(el))) return true; // metal/kompleks/tuz
    if (!els.C) return true; // karbonsuz çok bileşenli (oksit, tuz, mineral…)
    return false;
  }

  function optimadeUrl(formula, limit = 5) {
    const filter = `chemical_formula_reduced="${formula}"`;
    const params = new URLSearchParams({
      filter,
      response_fields: 'id,chemical_formula_descriptive,chemical_formula_reduced,nelements,nsites',
      page_limit: String(limit),
    });
    return `${OPTIMADE}?${params.toString()}`;
  }

  const cifUrlFrom = (base, id) => `${base}/${encodeURIComponent(String(id))}.cif`;
  const cifUrl = (id) => cifUrlFrom(BASE, id);
  const pageUrl = (id) => `${BASE}/${encodeURIComponent(String(id))}.html`;

  /* OPTIMADE JSON → [{id, descriptive, reduced, nsites}]. Biçimsiz/boş girdide []. */
  function parseOptimade(json) {
    const data = json && Array.isArray(json.data) ? json.data : [];
    const out = [];
    for (const d of data) {
      if (!d) continue;
      const a = d.attributes || {};
      const id = d.id != null ? String(d.id) : a.id != null ? String(a.id) : null;
      if (!id) continue;
      out.push({
        id,
        descriptive: a.chemical_formula_descriptive || null,
        reduced: a.chemical_formula_reduced || null,
        nsites: typeof a.nsites === 'number' ? a.nsites : null,
      });
    }
    return out;
  }

  const firstValue = (cif, tag) => {
    // "_tag değer" ya da "_tag 'değer'" / "_tag "değer"" (tek satır). Döngü (loop_) değerleri atlanır.
    const re = new RegExp(`^\\s*${tag.replace(/[-[\]]/g, '\\$&')}\\s+(?:'([^']*)'|"([^"]*)"|(\\S.*?))\\s*$`, 'im');
    const m = re.exec(cif);
    if (!m) return null;
    const v = (m[1] ?? m[2] ?? m[3] ?? '').trim();
    if (!v || v === '?' || v === '.') return null;
    return v;
  };
  const numVal = (cif, tag) => {
    const v = firstValue(cif, tag);
    if (v == null) return null;
    const n = parseFloat(String(v).replace(/\(\d+\)\s*$/, '')); // belirsizlik "(3)" atılır
    return Number.isFinite(n) ? n : null;
  };

  /* Görüntüleyici (3Dmol) yalnızca eski sözlükteki _symmetry_equiv_pos_as_xyz etiketini okur;
   * COD CIF'lerinin çoğu yeni _space_group_symop_operation_xyz etiketini kullanır. Simetri
   * genişletmenin (birim hücre + koordinasyon) çalışması için etiketi çevir. İçerik değişmez. */
  function cifForDisplay(cif) {
    let t = String(cif || '');
    if (/_space_group_symop_operation_xyz/i.test(t) && !/_symmetry_equiv_pos_as_xyz/i.test(t)) {
      t = t.replace(/_space_group_symop_operation_xyz/gi, '_symmetry_equiv_pos_as_xyz');
    }
    return t;
  }

  // --- Kristal simetri genişletme (saf; ağ gerektirmez) ------------------------------
  // COD CIF'leri genelde asimetrik birim + simetri işlemlerini verir. Görüntüleyici simetri
  // kopyalarını tekilleştirmediğinden, konvansiyonel birim hücreyi burada kendimiz üretiriz:
  // her atom konumu bir kez, hücre içine ([0,1)) sarılmış. Sonuç P1 (açık atomlu) CIF'tir.
  function cifTokenize(line) {
    const out = [];
    const re = /'([^']*)'|"([^"]*)"|(\S+)/g;
    let m;
    while ((m = re.exec(line))) out.push(m[1] != null ? m[1] : m[2] != null ? m[2] : m[3]);
    return out;
  }
  function cifLoops(text) {
    const lines = String(text).split(/\r?\n/);
    const blocks = [];
    for (let i = 0; i < lines.length; i++) {
      if (!/^\s*loop_\s*$/i.test(lines[i])) continue;
      const headers = [];
      let j = i + 1;
      while (j < lines.length && /^\s*_/.test(lines[j])) {
        headers.push(lines[j].trim().split(/\s+/)[0]);
        j++;
      }
      const rows = [];
      for (; j < lines.length; j++) {
        const s = lines[j].trim();
        if (s === '' || /^loop_/i.test(s) || /^_/.test(s) || /^data_/i.test(s) || s[0] === '#') break;
        rows.push(cifTokenize(s));
      }
      blocks.push({ headers, rows });
      i = j - 1;
    }
    return blocks;
  }
  function symFrac(f) {
    if (f === '' || f == null) return 0;
    if (f.indexOf('/') >= 0) {
      const p = f.split('/');
      return Number(p[0]) / Number(p[1]);
    }
    const n = Number(f);
    return Number.isFinite(n) ? n : 0;
  }
  function parseSymComponent(s) {
    let cx = 0;
    let cy = 0;
    let cz = 0;
    let c = 0;
    const toks = s.match(/[+-]?[^+-]+/g) || [];
    for (let tok of toks) {
      let sign = 1;
      if (tok[0] === '+') tok = tok.slice(1);
      else if (tok[0] === '-') {
        sign = -1;
        tok = tok.slice(1);
      }
      if (tok.indexOf('x') >= 0) cx += sign * (tok.replace('x', '') === '' ? 1 : symFrac(tok.replace('x', '')));
      else if (tok.indexOf('y') >= 0) cy += sign * (tok.replace('y', '') === '' ? 1 : symFrac(tok.replace('y', '')));
      else if (tok.indexOf('z') >= 0) cz += sign * (tok.replace('z', '') === '' ? 1 : symFrac(tok.replace('z', '')));
      else c += sign * symFrac(tok);
    }
    return [cx, cy, cz, c];
  }
  function parseSymops(text) {
    const b = cifLoops(text).find((x) =>
      x.headers.some((h) => /_space_group_symop_operation_xyz|_symmetry_equiv_pos_as_xyz/i.test(h))
    );
    if (!b) return [];
    const opIdx = b.headers.findIndex((h) => /operation_xyz|pos_as_xyz/i.test(h));
    const ops = [];
    for (const row of b.rows) {
      let op = opIdx >= 0 && row[opIdx] != null ? row[opIdx] : row[row.length - 1];
      op = String(op).replace(/['"]/g, '').replace(/\s+/g, '').toLowerCase();
      if (/[xyz]/.test(op) && op.split(',').length === 3) ops.push(op);
    }
    return ops;
  }
  function elementOf(sym) {
    if (!sym) return null;
    const m = String(sym).match(/^([A-Za-z]{1,2})/);
    if (!m) return null;
    return m[1][0].toUpperCase() + (m[1][1] ? m[1][1].toLowerCase() : '');
  }
  function parseSites(text) {
    const b = cifLoops(text).find((x) => x.headers.some((h) => /_atom_site_fract_x/i.test(h)));
    if (!b) return [];
    const idx = (re) => b.headers.findIndex((h) => re.test(h));
    const ix = idx(/_atom_site_fract_x/i);
    const iy = idx(/_atom_site_fract_y/i);
    const iz = idx(/_atom_site_fract_z/i);
    const its = idx(/_atom_site_type_symbol/i);
    const il = idx(/_atom_site_label/i);
    if (ix < 0 || iy < 0 || iz < 0) return [];
    const num = (v) => (v == null ? NaN : parseFloat(String(v).replace(/\(\d+\)/, '')));
    const sites = [];
    for (const row of b.rows) {
      const el = elementOf(its >= 0 ? row[its] : il >= 0 ? row[il] : null);
      const x = num(row[ix]);
      const y = num(row[iy]);
      const z = num(row[iz]);
      if (el && Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) sites.push({ el, x, y, z });
    }
    return sites;
  }
  /** CIF'in çözümlemeye yeten özü: hücre, simetri işlemleri, atom yerleri ve ısıl titreşim (yansıma listesi, metinler atılır). */
  function coreCif(cif) {
    const text = String(cif || '');
    const c = cifSummary(text).cell;
    if (!c) return '';
    const q = (v) => (/[\s'"]/.test(v) || v === '' ? `'${String(v).replace(/'/g, '')}'` : v);
    const sg = cifSummary(text).spaceGroup;
    const L = ['data_kristal', ...(sg ? [`_symmetry_space_group_name_H-M ${q(sg)}`] : []), ...['a', 'b', 'c'].map((k) => `_cell_length_${k} ${c[k]}`), ...['alpha', 'beta', 'gamma'].map((k) => `_cell_angle_${k} ${c[k]}`)];
    for (const b of cifLoops(text)) {
      if (!b.headers.some((h) => /_symop_operation_xyz|_equiv_pos_as_xyz|_atom_site_fract_x|_atom_site_aniso_(U|B)_11/i.test(h))) continue;
      L.push('loop_', ...b.headers, ...b.rows.filter((r) => r.length === b.headers.length).map((r) => r.map((v) => q(String(v))).join(' ')));
    }
    return `${L.join('\n')}\n`;
  }
  /* Asimetrik birim + simetri → konvansiyonel birim hücre (tekilleştirilmiş, P1 CIF). */
  function expandCrystal(cif) {
    const text = String(cif || '');
    const cell = cifSummary(text).cell;
    if (!cell) return null;
    const sites = parseSites(text);
    if (!sites.length) return null;
    let ops = parseSymops(text);
    if (!ops.length) ops = ['x,y,z'];
    const compiled = ops.map((op) => op.split(',').map(parseSymComponent));
    const tol = 2e-3;
    const wrap = (v) => {
      let w = v - Math.floor(v); // [0,1)
      if (w > 1 - tol || w < tol) w = 0; // hücre kenarı (≈0 veya ≈1) → 0: tekilleştirme tutarlı
      return w;
    };
    const seen = new Set();
    const out = [];
    for (const s of sites) {
      for (const op of compiled) {
        const nx = wrap(op[0][0] * s.x + op[0][1] * s.y + op[0][2] * s.z + op[0][3]);
        const ny = wrap(op[1][0] * s.x + op[1][1] * s.y + op[1][2] * s.z + op[1][3]);
        const nz = wrap(op[2][0] * s.x + op[2][1] * s.y + op[2][2] * s.z + op[2][3]);
        const key = `${s.el}:${Math.round(nx * 1000)}:${Math.round(ny * 1000)}:${Math.round(nz * 1000)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ el: s.el, x: nx, y: ny, z: nz });
      }
    }
    if (!out.length || out.length > 20000) return null; // güvenlik sınırı
    // Hücre sınırı tamamlama: bir eksende kesir ≈0 ise o eksende +1 (=1.0) kopyasını da ekle.
    // Böylece köşe/kenar atomlarının koordinasyon poliedrleri tam görünür (hücre gösterimi).
    const full = [];
    const seen2 = new Set();
    for (const a of out) {
      const zeros = [];
      if (a.x < tol) zeros.push('x');
      if (a.y < tol) zeros.push('y');
      if (a.z < tol) zeros.push('z');
      const combos = 1 << zeros.length;
      for (let mask = 0; mask < combos; mask++) {
        let x = a.x;
        let y = a.y;
        let z = a.z;
        for (let k = 0; k < zeros.length; k++) {
          if (mask & (1 << k)) {
            if (zeros[k] === 'x') x = 1;
            else if (zeros[k] === 'y') y = 1;
            else z = 1;
          }
        }
        const key = `${a.el}:${Math.round(x * 1000)}:${Math.round(y * 1000)}:${Math.round(z * 1000)}`;
        if (seen2.has(key)) continue;
        seen2.add(key);
        full.push({ el: a.el, x, y, z });
      }
    }
    if (full.length > 20000) return null;
    const L = [
      'data_expanded',
      `_cell_length_a ${cell.a}`,
      `_cell_length_b ${cell.b}`,
      `_cell_length_c ${cell.c}`,
      `_cell_angle_alpha ${cell.alpha}`,
      `_cell_angle_beta ${cell.beta}`,
      `_cell_angle_gamma ${cell.gamma}`,
      "_symmetry_space_group_name_H-M 'P 1'",
      'loop_',
      '_symmetry_equiv_pos_as_xyz',
      "'x, y, z'",
      'loop_',
      '_atom_site_label',
      '_atom_site_type_symbol',
      '_atom_site_fract_x',
      '_atom_site_fract_y',
      '_atom_site_fract_z',
    ];
    const cnt = {};
    for (const a of full) {
      cnt[a.el] = (cnt[a.el] || 0) + 1;
      L.push(`${a.el}${cnt[a.el]} ${a.el} ${a.x.toFixed(5)} ${a.y.toFixed(5)} ${a.z.toFixed(5)}`);
    }
    return L.join('\n') + '\n';
  }

  /* CIF metninden görüntüleme/üstveri özeti (saf; ağ gerektirmez). */
  function cifSummary(cif) {
    const text = String(cif || '');
    const dataBlock = (text.match(/^\s*data_(\S+)/im) || [])[1] || null;
    const a = numVal(text, '_cell_length_a');
    const b = numVal(text, '_cell_length_b');
    const c = numVal(text, '_cell_length_c');
    const alpha = numVal(text, '_cell_angle_alpha');
    const beta = numVal(text, '_cell_angle_beta');
    const gamma = numVal(text, '_cell_angle_gamma');
    return {
      codId:
        firstValue(text, '_cod_database_code') ||
        (dataBlock && /^\d+$/.test(dataBlock) ? dataBlock : null),
      mineral: firstValue(text, '_chemical_name_mineral'),
      nameCommon: firstValue(text, '_chemical_name_common'),
      nameSystematic: firstValue(text, '_chemical_name_systematic'),
      formulaSum: firstValue(text, '_chemical_formula_sum'),
      spaceGroup:
        firstValue(text, '_symmetry_space_group_name_H-M') ||
        firstValue(text, '_space_group_name_H-M_alt'),
      cell: a && b && c ? { a, b, c, alpha: alpha || 90, beta: beta || 90, gamma: gamma || 90 } : null,
    };
  }

  async function fetchText(url, signal) {
    let res;
    try {
      res = await fetch(url, { signal: signal || (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(TIMEOUT) : undefined) });
    } catch (e) {
      const err = new Error('İnternet bağlantısı yok ya da kristal yapı veritabanına ulaşılamadı.');
      err.network = true;
      throw err;
    }
    if (!res.ok) {
      const err = new Error(`Kristal yapı veritabanı yanıt vermedi (${res.status}).`);
      err.status = res.status;
      throw err;
    }
    return res.text();
  }

  /* Çevrimiçi: yapının formülüyle eşleşen deneysel kristal yapıyı getirir.
   * info: viewer.load'dan dönen özet (elements, isMacro…). meta: entry.meta (title…). */
  async function crystal(info, meta = {}, { signal } = {}) {
    const formula = reducedFormula(info && info.elements);
    if (!formula) throw new Error('Formül belirlenemedi.');

    // Önce çevrimdışı paket (varsa), sonra çevrimiçi
    if (M3D.COD.offline) {
      const off = await M3D.COD.offline(formula).catch(() => null);
      if (off) return off;
    }

    let hits = [];
    let base = BASE;
    let responded = false;
    let netErr = null;

    // 1) Birincil OPTIMADE (JSON; nsites en basit hücreyi seçmeye yarar)
    try {
      const json = JSON.parse(await fetchText(optimadeUrl(formula), signal));
      hits = parseOptimade(json);
      responded = true;
    } catch (e) {
      if (e.network) netErr = e; // http/ayrıştırma hatasında da aynaya düşülür
    }

    // 2) Ayna (eski arama arayüzü) — birincil boş döndü ya da erişilemedi
    if (!hits.length) {
      try {
        const ids = parseIdList(await fetchText(mirrorSearchUrl(hillFormula(info && info.elements)), signal));
        responded = true;
        if (ids.length) {
          hits = ids.map((id) => ({ id, nsites: null }));
          base = MIRROR;
        }
      } catch (e) {
        if (e.network && !netErr) netErr = e;
      }
    }

    if (!hits.length) {
      if (!responded && netErr) throw netErr; // her iki kaynağa da ulaşılamadı
      throw new Error(`Bu formül için (${formula}) deneysel kristal yapı bulunamadı.`);
    }

    // En az atomlu (en basit) hücreyi yeğle; bilgi yoksa listedeki ilk (genelde kanonik) kayıt
    hits.sort((x, y) => (x.nsites || 1e9) - (y.nsites || 1e9));
    const hit = hits[0];

    // CIF: önce aramanın çalıştığı kaynaktan, erişilemezse diğerinden
    let cif = null;
    let cifErr = null;
    for (const b of base === MIRROR ? [MIRROR, BASE] : [BASE, MIRROR]) {
      try {
        const txt = await fetchText(cifUrlFrom(b, hit.id), signal);
        if (txt && /data_/.test(txt)) {
          cif = txt;
          break;
        }
      } catch (e) {
        cifErr = e;
      }
    }
    if (!cif) throw cifErr && cifErr.network ? cifErr : new Error('Kristal yapı dosyası indirilemedi.');
    const sum = cifSummary(cif);
    return {
      kind: 'auto',
      format: 'cif',
      data: expandCrystal(cif) || cifForDisplay(cif),
      meta: {
        crystal: true,
        source: 'Kristal yapı veritabanı',
        codId: sum.codId || hit.id,
        url: pageUrl(hit.id),
        title: meta.title || null,
        label: meta.label || null,
        mineral: sum.mineral || sum.nameCommon || null,
        formulaSum: sum.formulaSum || hit.descriptive || null,
        spaceGroup: sum.spaceGroup || null,
        cell: sum.cell || null,
        experimental: true,
        cif: coreCif(cif), // simetri ve ısıl titreşim: veri alanı hücresi doldurulmuş P1 yazımıdır
      },
    };
  }

  /* Çevrimdışı paket (varsa): data/pack/cod.pak — indirgenmiş formül → {id, cif, meta}.
   * Paket yoksa (henüz üretilmediyse) sessizce null döner; özellik çevrimiçi yola düşer. */
  let packPromise;
  function loadPack() {
    if (packPromise !== undefined) return packPromise;
    if (typeof fetch === 'undefined' || (typeof location !== 'undefined' && location.protocol === 'file:')) {
      return (packPromise = Promise.resolve(null));
    }
    packPromise = fetch('data/pack/cod.pak')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    return packPromise;
  }

  async function offline(formula) {
    const pack = await loadPack();
    const rec = pack && pack.records && pack.records[formula];
    if (!rec || !rec.cif) return null;
    const sum = cifSummary(rec.cif);
    return {
      kind: 'auto',
      format: 'cif',
      data: expandCrystal(rec.cif) || cifForDisplay(rec.cif),
      meta: {
        crystal: true,
        source: 'Kristal yapı veritabanı',
        offline: true,
        codId: rec.id || sum.codId || null,
        url: rec.id ? pageUrl(rec.id) : null,
        mineral: sum.mineral || rec.mineral || null,
        formulaSum: sum.formulaSum || null,
        spaceGroup: sum.spaceGroup || null,
        cell: sum.cell || null,
        experimental: true,
      },
    };
  }

  M3D.COD = {
    reducedFormula,
    hillFormula,
    candidate,
    optimadeUrl,
    mirrorSearchUrl,
    parseIdList,
    cifUrl,
    cifUrlFrom,
    pageUrl,
    parseOptimade,
    cifSummary,
    parseSites,
    cifLoops,
    parseSymops,
    parseSymComponent,
    elementOf,
    cifForDisplay,
    coreCif,
    expandCrystal,
    crystal,
    offline,
    METALS,
    MIRROR,
    MAX_ATOMS_HINT,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.COD;
})(typeof window !== 'undefined' ? window : globalThis);
