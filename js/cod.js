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

  const cifUrl = (id) => `${BASE}/${encodeURIComponent(String(id))}.cif`;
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

    let listJson;
    try {
      listJson = JSON.parse(await fetchText(optimadeUrl(formula), signal));
    } catch (e) {
      if (e.network) throw e;
      throw new Error('Kristal yapı araması başarısız oldu.');
    }
    const hits = parseOptimade(listJson);
    if (!hits.length) {
      throw new Error(`Bu formül için (${formula}) deneysel kristal yapı bulunamadı.`);
    }
    // En az atomlu (en basit) hücreyi yeğle; bilgi yoksa ilk kayıt
    hits.sort((x, y) => (x.nsites || 1e9) - (y.nsites || 1e9));
    const hit = hits[0];
    const cif = await fetchText(cifUrl(hit.id), signal);
    const sum = cifSummary(cif);
    return {
      kind: 'auto',
      format: 'cif',
      data: cif,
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
      data: rec.cif,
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
    candidate,
    optimadeUrl,
    cifUrl,
    pageUrl,
    parseOptimade,
    cifSummary,
    crystal,
    offline,
    METALS,
    MAX_ATOMS_HINT,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.COD;
})(typeof window !== 'undefined' ? window : globalThis);
