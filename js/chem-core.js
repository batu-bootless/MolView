/*
 * Kimya motorunun saf işlevleri (DOM yok). Hem kimya iş parçacığında (js/chem-worker.js)
 * hem de Node'daki birim testlerinde aynı kod çalışır; kütüphane nesneleri parametre olarak gelir:
 *
 *   OCL  OpenChemLib   SMILES / mol dosyasından 3B konformer + MMFF94s+ enerji küçültme
 *   RD   RDKit.js      2B çizim koordinatları, tanımlayıcılar, Morgan parmak izi,
 *                      alt yapı (SubstructLibrary) ve benzerlik (Tanimoto) araması
 */
(function (root) {
  'use strict';

  const isMolblock = (s) => /M {2}END/.test(s) || /V[23]000/.test(s);

  /* ---------- OpenChemLib: 3B yapı ---------- */

  const MAX_HEAVY = 250;

  /**
   * SMILES ya da mol dosyasından hidrojenli 3B yapı üretir. Birkaç konformer denenir,
   * her biri MMFF94s+ kuvvet alanıyla küçültülür, en düşük enerjili olan seçilir.
   */
  function to3D(OCL, input, { conformers = 8, seed = 7, budgetMs = 4000, title = '' } = {}) {
    const text = String(input || '').trim();
    if (!text) throw new Error('Boş yapı.');
    let mol;
    try {
      mol = isMolblock(text) ? OCL.Molecule.fromMolfile(text) : OCL.Molecule.fromSmiles(text);
    } catch {
      throw new Error('Yapı okunamadı: geçerli bir SMILES ya da mol dosyası değil.');
    }
    const atoms = mol.getAllAtoms();
    if (!atoms) throw new Error('Yapıda atom yok.');
    let heavy = 0;
    for (let i = 0; i < atoms; i++) if (mol.getAtomicNo(i) !== 1) heavy++;
    if (heavy > MAX_HEAVY) throw new Error(`3B yapı üretimi en çok ${MAX_HEAVY} ağır atomlu moleküller içindir.`);

    const started = Date.now();
    const gen = new OCL.ConformerGenerator(seed);
    const minimise = (m) => {
      try {
        const ff = new OCL.ForceFieldMMFF94(m, OCL.ForceFieldMMFF94.MMFF94SPLUS, {});
        ff.minimise({ maxIts: 3000 });
        return ff.getTotalEnergy();
      } catch {
        return null; // kuvvet alanında parametresi olmayan atom (ör. metal): konformer olduğu gibi kalır
      }
    };

    let best = null;
    let bestE = Infinity;
    let tried = 0;
    let minimised = false;
    const work = mol.getCompactCopy();
    if (gen.initializeConformers(work, { maxTorsionSets: conformers * 8 }) !== false) {
      while (tried < conformers) {
        const c = gen.getNextConformerAsMolecule(null);
        if (!c) break;
        tried++;
        const e = minimise(c);
        const score = e === null ? Number.MAX_VALUE : e;
        if (!best || score < bestE) {
          best = c;
          bestE = score;
          minimised = e !== null;
        }
        if (Date.now() - started > budgetMs) break;
      }
    }
    if (!best) {
      best = gen.getOneConformerAsMolecule(mol);
      if (!best) throw new Error('Bu yapı için 3B koordinat üretilemedi.');
      tried = 1;
      const e = minimise(best);
      minimised = e !== null;
      bestE = e === null ? NaN : e;
    }
    if (title) best.setName(String(title).slice(0, 78));
    return {
      molblock: best.toMolfile(),
      energy: minimised ? bestE : null,
      conformers: tried,
      ms: Date.now() - started,
    };
  }

  /**
   * OCL, mol dosyasını okurken atomları yeniden sıralayabilir (H'ler sona). Okunan molekülün her atomunu girdi
   * dosyasındaki sırasına eşler (öğe + koordinat). Döner: ocl dizini → girdi dizini.
   */
  function inputOrder(mol, molblock) {
    const L = String(molblock).replace(/\r/g, '').split('\n');
    const na = parseInt((L[3] || '').slice(0, 3), 10) || 0;
    const src = [];
    if (/V3000/.test(L[3] || '')) {
      let on = false;
      for (const l of L) {
        if (/BEGIN ATOM/.test(l)) { on = true; continue; }
        if (/END ATOM/.test(l)) break;
        if (on) { const f = l.replace(/^M {2}V30 /, '').trim().split(/\s+/); src.push([+f[2], +f[3], +f[4]]); }
      }
    } else {
      for (let k = 0; k < na; k++) { const l = L[4 + k] || ''; src.push([+l.slice(0, 10), +l.slice(10, 20), +l.slice(20, 30)]); }
    }
    const n = mol.getAllAtoms();
    const used = new Set();
    const map = new Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      const x = mol.getAtomX(i), y = mol.getAtomY(i), z = mol.getAtomZ(i);
      let best = -1, bd = Infinity;
      for (let j = 0; j < src.length; j++) {
        if (used.has(j)) continue;
        // OCL mol dosyasının y ve z eksenlerini ters çevirerek okur
        const d = Math.hypot(x - src[j][0], -y - src[j][1], -z - src[j][2]);
        if (d < bd) { bd = d; best = j; }
      }
      if (best < 0 || bd > 1e-2) return null;
      used.add(best);
      map[i] = best;
    }
    return map;
  }

  /**
   * Koordinatları koruyarak MMFF94s+ en küçükleme (3B kurucu "Temizle"). Konformer yeniden üretilmez.
   * Döner: { coords: [[x,y,z]] (girdi sırasıyla), energy, energy0 } — enerjiler kcal/mol.
   */
  function minimize3D(OCL, molblock, { maxIts = 4000 } = {}) {
    const mol = OCL.Molecule.fromMolfile(String(molblock));
    const map = inputOrder(mol, molblock);
    if (!map) throw new Error('Atom sırası eşlenemedi.');
    let ff;
    try {
      ff = new OCL.ForceFieldMMFF94(mol, OCL.ForceFieldMMFF94.MMFF94SPLUS, {});
    } catch {
      throw new Error('Kuvvet alanında bu yapının bazı atomları için parametre yok (ör. metal).');
    }
    const energy0 = ff.getTotalEnergy();
    ff.minimise({ maxIts });
    const energy = ff.getTotalEnergy();
    const coords = new Array(mol.getAllAtoms());
    for (let i = 0; i < mol.getAllAtoms(); i++) coords[map[i]] = [mol.getAtomX(i), -mol.getAtomY(i), -mol.getAtomZ(i)];
    return { coords, energy, energy0 };
  }

  /**
   * Konformer araması için başlangıç yapıları: girdinin stereokimyası korunarak üretilen konformerler (kısa MMFF94s+
   * en küçükleme ile). Döner: { coords: [[[x,y,z]…]…] } — atomlar girdi sırasındadır.
   */
  function conformers(OCL, molblock, { count = 40, seed = 1, budgetMs = 20000 } = {}) {
    const mol = OCL.Molecule.fromMolfile(String(molblock));
    const map = inputOrder(mol, molblock);
    if (!map) throw new Error('Atom sırası eşlenemedi.');
    const n = mol.getAllAtoms();
    const gen = new OCL.ConformerGenerator(seed);
    const started = Date.now();
    const out = [];
    if (gen.initializeConformers(mol, { maxTorsionSets: count * 8 }) === false) return { coords: out };
    while (out.length < count && Date.now() - started < budgetMs) {
      const c = gen.getNextConformerAsMolecule(null);
      if (!c) break;
      if (c.getAllAtoms() !== n) break;
      try { new OCL.ForceFieldMMFF94(c, OCL.ForceFieldMMFF94.MMFF94SPLUS, {}).minimise({ maxIts: 200 }); } catch { /* parametresi olmayan atom: olduğu gibi */ }
      const x = new Array(n);
      for (let i = 0; i < n; i++) x[map[i]] = [c.getAtomX(i), -c.getAtomY(i), -c.getAtomZ(i)];
      if (x.every((p) => p && p.every(Number.isFinite))) out.push(x);
    }
    return { coords: out };
  }

  /** CIP etiketleri: stereo merkezleri (R/S) ve ikili bağlar (E/Z), girdi atom sırasıyla. */
  function stereoLabels(OCL, molblock) {
    const mol = OCL.Molecule.fromMolfile(String(molblock));
    const map = inputOrder(mol, molblock);
    if (!map) throw new Error('Atom sırası eşlenemedi.');
    mol.ensureHelperArrays(OCL.Molecule.cHelperCIP);
    const atoms = [], bonds = [];
    for (let i = 0; i < mol.getAtoms(); i++) {
      const p = mol.getAtomCIPParity(i);
      if (p === 1 || p === 2) atoms.push({ i: map[i], label: mol.isAtomParityPseudo && mol.isAtomParityPseudo(i) ? (p === 1 ? 'r' : 's') : p === 1 ? 'R' : 'S' });
    }
    for (let b = 0; b < mol.getBonds(); b++) {
      const p = mol.getBondCIPParity(b);
      if ((p === 1 || p === 2) && mol.getBondOrder(b) === 2) bonds.push({ a: map[mol.getBondAtom(0, b)], b: map[mol.getBondAtom(1, b)], label: p === 1 ? 'E' : 'Z' });
    }
    atoms.sort((x, y) => x.i - y.i);
    return { atoms, bonds };
  }

  /* ---------- RDKit ---------- */

  const FP_OPTS = JSON.stringify({ radius: 2, nBits: 2048 });
  const FP_BYTES = 256;

  function rdMol(RD, input, { keepH = false } = {}) {
    const text = String(input || '').trim();
    if (!text) return null;
    let m = null;
    try {
      m = isMolblock(text) ? RD.get_mol(text, JSON.stringify({ removeHs: !keepH })) : RD.get_mol(text);
    } catch {
      m = null;
    }
    if (m && typeof m.is_valid === 'function' && !m.is_valid()) {
      m.delete();
      m = null;
    }
    return m;
  }

  function withMol(RD, input, fn, opts) {
    const m = rdMol(RD, input, opts);
    if (!m) throw new Error('Yapı okunamadı.');
    try {
      return fn(m);
    } finally {
      m.delete();
    }
  }

  const round = (x, d) => (typeof x === 'number' && Number.isFinite(x) ? Number(x.toFixed(d)) : null);

  function descriptors(RD, input) {
    return withMol(RD, input, (m) => {
      const d = JSON.parse(m.get_descriptors());
      let inchikey = null;
      try {
        const inchi = m.get_inchi();
        if (inchi) inchikey = RD.get_inchikey_for_inchi(inchi) || null;
      } catch {
        /* InChI bu yapı için üretilemedi */
      }
      return {
        smiles: m.get_smiles(),
        inchikey,
        mw: round(d.amw, 2),
        exactMass: round(d.exactmw, 4),
        logP: round(d.CrippenClogP, 2),
        mr: round(d.CrippenMR, 1),
        tpsa: round(d.tpsa, 1),
        hbd: d.NumHBD,
        hba: d.NumHBA,
        rotatable: d.NumRotatableBonds,
        heavyAtoms: d.NumHeavyAtoms,
        rings: d.NumRings,
        aromaticRings: d.NumAromaticRings,
        heterocycles: d.NumHeterocycles,
        fsp3: round(d.FractionCSP3, 2),
        stereocenters: d.NumAtomStereoCenters,
        amideBonds: d.NumAmideBonds,
      };
    });
  }

  /** Ders kitabı çizimi için 2B koordinatlı mol dosyası (hidrojenler örtük). */
  function depict2D(RD, input) {
    return withMol(RD, input, (m) => {
      m.set_new_coords(true);
      if (typeof m.normalize_depiction === 'function') m.normalize_depiction();
      return m.get_molblock();
    });
  }

  /** Arama sorgusu: önce SMILES (aromatiklik algılanır), olmazsa SMARTS. */
  function queryMol(RD, text) {
    const s = String(text || '').trim();
    if (!s) throw new Error('Bir SMILES ya da SMARTS sorgusu yazın.');
    let q = null;
    // Yalnızca SMARTS'ta olan sözdizimi (~ ; & , ! $( ve köşeli parantez içinde #n) yoksa önce SMILES
    if (!/[~;&,!$]|\[[^\]]*#/.test(s)) q = rdMol(RD, s);
    if (!q) {
      try {
        q = RD.get_qmol(s);
      } catch {
        q = null;
      }
      if (q && typeof q.is_valid === 'function' && !q.is_valid()) {
        q.delete();
        q = null;
      }
    }
    if (!q) throw new Error('Sorgu okunamadı: geçerli bir SMILES ya da SMARTS değil.');
    return q;
  }

  /** Kütüphane dizini: SubstructLibrary + Morgan parmak izleri (aynı sırada). */
  function buildIndex(RD, items) {
    const lib = new RD.SubstructLibrary();
    const canon = new Map(); // kanonik SMILES → ilk anahtar (aynı molekülü kütüphanede tanımak için)
    const keys = [];
    const sizes = [];
    const fps = new Uint8Array(items.length * FP_BYTES);
    for (const [key, smiles] of items) {
      const m = rdMol(RD, smiles);
      if (!m) continue;
      try {
        const fp = m.get_morgan_fp_as_uint8array(FP_OPTS);
        const i = lib.add_mol(m);
        if (i !== keys.length) throw new Error('Dizin sırası bozuldu.');
        fps.set(fp, i * FP_BYTES);
        const can = m.get_smiles();
        if (!canon.has(can)) canon.set(can, key);
        keys.push(key);
        sizes.push(m.get_num_atoms ? m.get_num_atoms() : smiles.length);
      } finally {
        m.delete();
      }
    }
    return { lib, keys, sizes, fps, canon, size: keys.length };
  }

  /**
   * Büyük listeler için hafif dizin (genişletilmiş kütüphane): molekül nesnesi saklanmaz, yalnızca
   * kanonik SMILES (SubstructLibrary kendi ön eleme parmak izini tutar) ve Morgan parmak izi.
   * Her `chunk` molekülde bir iş parçacığı başka iletileri işleyebilsin diye ara verilir.
   */
  async function buildIndexChunked(RD, items, onProgress, chunk = 1000, { canon: keepCanon = true } = {}) {
    const lib = new RD.SubstructLibrary();
    const keys = [];
    const sizes = [];
    const fps = new Uint8Array(items.length * FP_BYTES);
    const canon = new Map();
    for (let n = 0; n < items.length; n++) {
      const [key, smiles] = items[n];
      const m = rdMol(RD, smiles);
      if (m) {
        try {
          const fp = m.get_morgan_fp_as_uint8array(FP_OPTS);
          const i = lib.add_trusted_smiles(smiles);
          if (i === keys.length) {
            fps.set(fp, i * FP_BYTES);
            keys.push(key);
            sizes.push(m.get_num_atoms());
            if (keepCanon) canon.set(smiles, key);
          }
        } catch {
          /* okunamayan yapı atlanır */
        } finally {
          m.delete();
        }
      }
      if ((n + 1) % chunk === 0) {
        if (onProgress) onProgress(n + 1, items.length);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    if (onProgress) onProgress(items.length, items.length);
    return { lib, keys, sizes, fps, canon, size: keys.length };
  }

  /** RDKit kanonik SMILES (stereokimya dahil); okunamazsa null. */
  function canonical(RD, input) {
    const m = rdMol(RD, input);
    if (!m) return null;
    try {
      return m.get_smiles();
    } finally {
      m.delete();
    }
  }

  /** Molekül kütüphanede varsa anahtarı (kanonik SMILES, stereokimya dahil), yoksa null. */
  function identify(RD, index, input) {
    const m = rdMol(RD, input);
    if (!m) return null;
    try {
      return index.canon.get(m.get_smiles()) || null;
    } finally {
      m.delete();
    }
  }

  const POP = new Uint8Array(256);
  for (let i = 1; i < 256; i++) POP[i] = (i & 1) + POP[i >> 1];

  function tanimoto(a, aOff, b, bOff) {
    let both = 0;
    let either = 0;
    for (let k = 0; k < FP_BYTES; k++) {
      const x = a[aOff + k];
      const y = b[bOff + k];
      both += POP[x & y];
      either += POP[x | y];
    }
    return either ? both / either : 0;
  }

  // exact: false → tam sayım yapılmaz, ilk `max` eşleşmede durulur (çok büyük dizinler için hızlı)
  function substructure(RD, index, query, { max = 300, exact = true } = {}) {
    const q = queryMol(RD, query);
    try {
      if (!exact) {
        const hits = JSON.parse(index.lib.get_matches(q, false, 1, max));
        hits.sort((a, b) => index.sizes[a] - index.sizes[b] || a - b);
        return { total: hits.length, more: hits.length >= max, hits: hits.map((i) => ({ key: index.keys[i] })) };
      }
      const total = index.lib.count_matches(q, false, 1);
      const hits = JSON.parse(index.lib.get_matches(q, false, 1, -1));
      // Sorguya en yakın (en küçük) yapılar önce
      hits.sort((a, b) => index.sizes[a] - index.sizes[b] || a - b);
      return { total, hits: hits.slice(0, max).map((i) => ({ key: index.keys[i] })) };
    } finally {
      q.delete();
    }
  }

  function similar(RD, index, input, { top = 20, min = 0.3 } = {}) {
    const fp = withMol(RD, input, (m) => m.get_morgan_fp_as_uint8array(FP_OPTS));
    const scored = [];
    for (let i = 0; i < index.size; i++) {
      const s = tanimoto(fp, 0, index.fps, i * FP_BYTES);
      if (s >= min) scored.push([i, s]);
    }
    scored.sort((a, b) => b[1] - a[1]);
    return { total: scored.length, hits: scored.slice(0, top).map(([i, s]) => ({ key: index.keys[i], score: round(s, 3) })) };
  }

  /** 3B yapıdaki (mol dosyası, hidrojenler korunur) sorgu eşleşmelerinin atom sıraları. */
  function matchAtoms(RD, molblock, query) {
    const q = queryMol(RD, query);
    try {
      return withMol(
        RD,
        molblock,
        (m) => {
          const raw = m.get_substruct_matches(q);
          const list = raw ? JSON.parse(raw) : [];
          const atoms = new Set();
          for (const hit of Array.isArray(list) ? list : [list]) for (const a of hit.atoms || []) atoms.add(a);
          return { matches: Array.isArray(list) ? list.length : 1, atoms: [...atoms].sort((a, b) => a - b) };
        },
        { keepH: true },
      );
    } finally {
      q.delete();
    }
  }

  /**
   * İki 3B mol dosyası arasında ağır atom eşlemesi (çakıştırma için): en büyük ortak alt yapı (MCS)
   * bulunur, A'daki bir eşleşmeye karşı B'deki tüm simetrik eşleşmeler döner (en düşük RMSD'li seçilir).
   * Atom sıraları dosyadaki sıradır (hidrojenler korunur), 3Dmol atom sırasıyla aynıdır.
   */
  function mcsMap(RD, mbA, mbB, { maxMatches = 64, timeout = 5 } = {}) {
    const a = rdMol(RD, mbA);
    const b = rdMol(RD, mbB);
    if (!a || !b) {
      if (a) a.delete();
      if (b) b.delete();
      throw new Error('Yapı okunamadı (çakıştırma SDF/MOL biçiminde küçük moleküller içindir).');
    }
    const list = new RD.MolList();
    let q = null;
    let aH = null;
    let bH = null;
    try {
      list.append(a);
      list.append(b);
      const params = { Timeout: timeout, RingMatchesRingOnly: true, CompleteRingsOnly: true, AtomCompare: 'Elements', BondCompare: 'Order' };
      const mcs = JSON.parse(RD.get_mcs_as_json(list, JSON.stringify(params)));
      if (!mcs.smarts || mcs.numAtoms < 3) throw new Error('İki molekülün ortak alt yapısı çakıştırma için çok küçük (en az 3 atom).');
      q = RD.get_qmol(mcs.smarts);
      aH = rdMol(RD, mbA, { keepH: true });
      bH = rdMol(RD, mbB, { keepH: true });
      const ma = JSON.parse(aH.get_substruct_match(q) || '{}');
      const mb = JSON.parse(bH.get_substruct_matches(q, JSON.stringify({ maxMatches, uniquify: false })) || '[]');
      const listB = (Array.isArray(mb) ? mb : [mb]).map((m) => m.atoms).filter((x) => x && x.length === (ma.atoms || []).length);
      if (!ma.atoms || !listB.length) throw new Error('Ortak alt yapı eşlenemedi.');
      return { atoms: mcs.numAtoms, smarts: mcs.smarts, a: ma.atoms, b: listB, timedOut: !!mcs.canceled };
    } finally {
      for (const m of [a, b, q, aH, bH]) if (m) m.delete();
      list.delete();
    }
  }

  /* ---------- Toplu analiz: ilaç benzerliği (QED), çözünürlük (ESOL), yapısal uyarılar ---------- */
  // QED (Bickerton 2012) ağırlıklı ortalama parametreleri (RDKit QED.py, BSD-3)
  const QED_ADS = {
    MW: [2.817065973, 392.5754953, 290.7489764, 2.419764353, 49.22325677, 65.37051707, 104.9805561],
    ALOGP: [3.172690585, 137.8624751, 2.534937431, 4.581497897, 0.822739154, 0.576295591, 131.3186604],
    HBA: [2.948620388, 160.4605972, 3.615294657, 4.435986202, 0.290141953, 1.300669958, 148.7763046],
    HBD: [1.618662227, 1010.051101, 0.985094388, 1e-9, 0.713820843, 0.920922555, 258.1632616],
    PSA: [1.876861559, 125.2232657, 62.90773554, 87.83366614, 12.01999824, 28.51324732, 104.5686167],
    ROTB: [0.01, 272.4121427, 2.55837997, 1.565547684, 1.271567166, 2.758063707, 105.4420403],
    AROM: [3.21778897, 957.7374108, 2.274627939, 1e-9, 1.317690384, 0.375760881, 312.337261],
    ALERTS: [0.01, 1199.094025, -0.09002883, 1e-9, 0.185904477, 0.875193782, 417.725314],
  };
  const QED_W = { MW: 0.66, ALOGP: 0.46, HBA: 0.05, HBD: 0.61, PSA: 0.06, ROTB: 0.65, AROM: 0.48, ALERTS: 0.95 };
  function adsf(x, p) {
    const exp1 = 1 + Math.exp(-(x - p[2] + p[3] / 2) / p[4]);
    const exp2 = 1 + Math.exp(-(x - p[2] - p[3] / 2) / p[5]);
    return (p[0] + (p[1] / exp1) * (1 - 1 / exp2)) / p[6];
  }
  function qedScore(vals) {
    let wSum = 0;
    let acc = 0;
    for (const k of Object.keys(QED_ADS)) {
      const d = Math.max(adsf(vals[k], QED_ADS[k]), 1e-9);
      acc += QED_W[k] * Math.log(d);
      wSum += QED_W[k];
    }
    return Math.exp(acc / wSum);
  }

  /**
   * Genotoksisite/kanserojenlik yapısal uyarıları (Benigni-Bossa / ISS yöntemi, yayınlanmış SMARTS
   * setinin doğrulanmış bir alt kümesi). Her uyarı mekanizma temellidir; VARLIK/YOKLUK düzeyinde
   * okunur (olasılık skoru değil) ve deneysel doğrulama gerektirir. Kütüphane kanonik SMILES'leri
   * nitro/N-oksit gibi grupları yüklü biçimde yazdığından, iki gösterimi de kapsayan özyinelemeli
   * SMARTS kullanılır.
   */
  const GENOTOX_ALERTS = [
    { s: 'c-[$([NX3](=O)=O),$([NX3+]([O-])=O)]', n: 'Aromatik nitro', mech: 'nitrorediksiyon → nitrenyum/eklenti' },
    { s: '[cX3]-[NX3;H1,H2;!$(NC=[O,S,N]);!$(N[SX4]);!$(N=*);!$(N[a;!c]);!$(NO)]', n: 'Aromatik amin', mech: 'N-hidroksilasyon → nitrenyum iyonu' },
    { s: 'c-[NX3;H1]-[OX2H1]', n: 'Aromatik hidroksilamin', mech: 'nitrenyum öncüsü' },
    { s: 'c-[NX2]=O', n: 'Aromatik nitroso', mech: 'amin/hidroksilamin ara ürünü' },
    { s: '[NX3;!$(N=*)]-[NX2]=O', n: 'N-nitroso', mech: 'α-hidroksilasyon → alkilleyici diazonyum' },
    { s: '[c,C]-[NX2]=[NX2]-[c,C]', n: 'Azo', mech: 'indirgenme → aromatik amin' },
    { s: '[#8;r3]1[#6;r3][#6;r3]1', n: 'Epoksit', mech: 'doğrudan DNA alkilleme' },
    { s: '[#7;r3]1[#6;r3][#6;r3]1', n: 'Aziridin', mech: 'doğrudan DNA alkilleme' },
    { s: '[CX3;H1](=O)[#6X4]', n: 'Alifatik aldehit', mech: 'protein/DNA çapraz bağı' },
    { s: '[#6]=[#6]-[CX3]=[OX1]', n: 'α,β-doymamış karbonil (Michael alıcısı)', mech: 'nükleofil (DNA) ile kovalent katılma' },
    { s: '[CX4;H2,H3]-[Cl,Br,I]', n: 'Alkil halojenür', mech: 'doğrudan alkilleme' },
    { s: 'c-[CX4;H1,H2]-[Cl,Br,I]', n: 'Benzilik halojenür', mech: 'kararlı karbokatyon → alkilleme' },
    { s: '[CX3](=[OX1])[F,Cl,Br,I]', n: 'Açil halojenür', mech: 'güçlü açilleyici' },
    { s: '[CX4]-[OX2]-[SX4](=[OX1])(=[OX1])', n: 'Alkil sülfonat/sülfat esteri', mech: 'alkilleme' },
    { s: '[NX3,SX2]-[CH2]-[CH2]-[Cl,Br,I]', n: 'N/S hardalı', mech: 'çift alkilleyici → çapraz bağ' },
    { s: '[NX3;!$(N=*);!$(N[#6]=[O,S,N]);!$(N~[!#1!#6!#7])]-[NX3;!$(N=*)]', n: 'Hidrazin/hidrazit', mech: 'radikal/diazonyum' },
    { s: '[NX2]=[CX2]=[OX1,SX1]', n: 'İzosiyanat/izotiyosiyanat', mech: 'protein karbamilleme' },
    { s: '[c,C]-[NX1+]#[NX1]', n: 'Diazonyum', mech: 'alkilleyici/aril katyonu' },
  ];

  // Yapısal uyarı/PAINS sorgu derlemesi (bir kez kurulur, yeniden kullanılır)
  function compileSmarts(RD, list) {
    const out = [];
    for (const item of list) {
      const smarts = typeof item === 'string' ? item : item.s;
      let q = null;
      try {
        q = RD.get_qmol(smarts);
        if (q && typeof q.is_valid === 'function' && !q.is_valid()) {
          q.delete();
          q = null;
        }
      } catch {
        q = null;
      }
      if (q) out.push({ q, name: typeof item === 'string' ? '' : item.n, mech: typeof item === 'string' ? '' : item.mech || '' });
    }
    return out;
  }
  function firstHit(mol, compiled) {
    for (const c of compiled) {
      const r = mol.get_substruct_match(c.q);
      if (r && r !== '{}') return c.name || true;
    }
    return null;
  }
  function countHits(mol, compiled) {
    let n = 0;
    for (const c of compiled) {
      const r = mol.get_substruct_match(c.q);
      if (r && r !== '{}') n++;
    }
    return n;
  }
  // Eşleşen tüm uyarıları ad + mekanizmayla döndürür (tahmini genotoksisite için)
  function allHits(mol, compiled) {
    const out = [];
    for (const c of compiled) {
      const r = mol.get_substruct_match(c.q);
      if (r && r !== '{}') out.push({ n: c.name || '', mech: c.mech || '' });
    }
    return out;
  }

  /**
   * Bir molekül için toplu analiz özellikleri. painsQ/alertQ: compileSmarts çıktıları (bir kez kurulup
   * tüm moleküllerde yeniden kullanılır). aromQ: '[a]' derlenmiş sorgusu (aromatik atom sayımı).
   */
  function profile(RD, input, { painsQ = [], alertQ = [], aromQ = null, genotoxQ = [] } = {}) {
    const m = rdMol(RD, input);
    if (!m) return null;
    try {
      const d = JSON.parse(m.get_descriptors());
      const mw = d.amw;
      const clogP = d.CrippenClogP;
      const hba = d.NumHBA;
      const hbd = d.NumHBD;
      const tpsa = d.tpsa;
      const rotb = d.NumRotatableBonds;
      const arom = d.NumAromaticRings;
      const heavy = d.NumHeavyAtoms;
      const alerts = countHits(m, alertQ);
      const pains = firstHit(m, painsQ);
      const qed = qedScore({ MW: mw, ALOGP: clogP, HBA: hba, HBD: hbd, PSA: tpsa, ROTB: rotb, AROM: arom, ALERTS: alerts });
      // ESOL (Delaney) çözünürlük: aromatik oran = aromatik atom / ağır atom
      let aromAtoms = 0;
      if (aromQ) {
        const raw = m.get_substruct_matches(aromQ);
        const list = raw && raw !== '{}' ? JSON.parse(raw) : [];
        aromAtoms = Array.isArray(list) ? list.length : 0;
      }
      const ap = heavy ? aromAtoms / heavy : 0;
      const logS = 0.16 - 0.63 * clogP - 0.0062 * mw + 0.066 * rotb - 0.74 * ap;
      // Lipinski / Veber
      const lipinskiViol = (mw > 500 ? 1 : 0) + (clogP > 5 ? 1 : 0) + (hbd > 5 ? 1 : 0) + (hba > 10 ? 1 : 0);
      const veberOk = rotb <= 10 && tpsa <= 140;
      // Tahmini çevresel/toksikolojik (in silico): sucul akut, biyobirikim, genotoksisite uyarıları
      const aq = aquaticAcute(clogP, mw);
      const genotox = countHits(m, genotoxQ);
      return {
        smiles: m.get_smiles(),
        mw: round(mw, 2),
        clogP: round(clogP, 2),
        tpsa: round(tpsa, 1),
        hbd,
        hba,
        rotb,
        arom,
        heavy,
        fsp3: round(d.FractionCSP3, 2),
        qed: round(qed, 3),
        logS: round(logS, 2),
        lipinskiViol,
        veberOk,
        pains: pains || null,
        alerts,
        aqAcute: aq.ghsAcute ? `Akut ${aq.ghsAcute}` : '',
        bioaccum: Number.isFinite(clogP) && clogP >= 4.5,
        genotox,
      };
    } finally {
      m.delete();
    }
  }

  /* ---------- ADMET ekranı için tek molekül bilgileri ----------
   * js/admet-core.js'in beklediği "facts" nesnesini kurar: RDKit tanımlayıcıları, formül, yük,
   * QED, ESOL log S ve adlarıyla uyarı eşleşmeleri. Hesap yapmaz, yorum katmaz.
   */
  const Z_SYM = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr '
    + 'Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg '
    + 'Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og').split(' ');
  /** Hill sırası: C, H, sonra abecesel. */
  function hillFormula(counts) {
    const keys = Object.keys(counts).filter((k) => counts[k] > 0);
    const rest = keys.filter((k) => k !== 'C' && k !== 'H').sort();
    const order = counts.C ? ['C', ...(counts.H ? ['H'] : []), ...rest] : keys.sort();
    return order.map((k) => k + (counts[k] > 1 ? counts[k] : '')).join('');
  }

  function admetFacts(RD, input, { painsQ = [], alertQ = [], aromQ = null, genotoxQ = [] } = {}) {
    const m = rdMol(RD, input);
    if (!m) return null;
    try {
      const d = JSON.parse(m.get_descriptors());
      // Formül, yük ve bağ sayısı: molekül grafiğinden (örtük hidrojenler dahil)
      const counts = {};
      let charge = 0;
      let hCount = 0;
      let bonds = 0;
      try {
        const j = JSON.parse(m.get_json());
        const mol = (j.molecules && j.molecules[0]) || { atoms: [], bonds: [] };
        for (const a of mol.atoms || []) {
          const z = a.z == null ? 6 : a.z;
          const sym = Z_SYM[z - 1] || '?';
          counts[sym] = (counts[sym] || 0) + 1;
          charge += a.chg || 0;
          hCount += a.impHs || 0;
        }
        bonds = (mol.bonds || []).length + hCount;
        if (hCount) counts.H = (counts.H || 0) + hCount;
      } catch {
        /* grafik okunamadı: formül ve yük boş kalır */
      }
      let inchikey = null;
      try {
        const inchi = m.get_inchi();
        if (inchi) inchikey = RD.get_inchikey_for_inchi(inchi) || null;
      } catch {
        /* bu yapı için InChI üretilemedi */
      }
      let aromAtoms = 0;
      if (aromQ) {
        const raw = m.get_substruct_matches(aromQ);
        const list = raw && raw !== '{}' ? JSON.parse(raw) : [];
        aromAtoms = Array.isArray(list) ? list.length : 0;
      }
      const ap = d.NumHeavyAtoms ? aromAtoms / d.NumHeavyAtoms : 0;
      const logS = 0.16 - 0.63 * d.CrippenClogP - 0.0062 * d.amw + 0.066 * d.NumRotatableBonds - 0.74 * ap;
      const qed = qedScore({
        MW: d.amw, ALOGP: d.CrippenClogP, HBA: d.NumHBA, HBD: d.NumHBD, PSA: d.tpsa,
        ROTB: d.NumRotatableBonds, AROM: d.NumAromaticRings, ALERTS: countHits(m, alertQ),
      });
      let molblock2D = '';
      try {
        m.set_new_coords(true);
        if (typeof m.normalize_depiction === 'function') m.normalize_depiction();
        molblock2D = m.get_molblock();
      } catch {
        /* 2B çizim üretilemedi */
      }
      return {
        smiles: m.get_smiles(),
        inchikey,
        formula: hillFormula(counts),
        charge,
        bonds,
        d,
        qed: round(qed, 3),
        logS: round(logS, 2),
        aromAtoms,
        molblock2D,
        alerts: {
          pains: allHits(m, painsQ).map((x) => x.n).filter(Boolean),
          unwanted: allHits(m, alertQ).map((x) => x.n).filter(Boolean),
          genotox: allHits(m, genotoxQ),
        },
      };
    } finally {
      m.delete();
    }
  }

  /* ---------- Çevrimdışı tahmin (QSAR zararlılık & ADMET, in silico) ----------
   * Yayınlanmış, şeffaf yöntemler; kara kutu ML yok. Girdiler RDKit tanımlayıcılarıdır.
   * Tüm çıktılar TAVSİYE niteliğindedir; uygulanabilirlik alanı sınırlıdır ve yetkili kişi
   * deneysel veriyle doğrulamalıdır. */

  // EPA ECOSAR nötr-organik temel narkoz denklemi (balık 96-s LC50):
  //   log LC50(mmol/L) = -0.85·logKow + 1.58   → LC50(mg/L) = 10^logLC50 · MW
  // GHS/SEA sucul akut: ≤1 → Akut 1, ≤10 → Akut 2, ≤100 → Akut 3, >100 → sınıflandırılmaz (0).
  // Uygulanabilirlik alanı: logKow ≤ 5 (balık narkozu); dışındaysa kategori verilmez (null).
  // Bu TEMEL (minimum) toksisitedir; reaktif/özgül mekanizmalar daha toksik olabilir.
  function aquaticAcute(logKow, mw) {
    const inDomain = Number.isFinite(logKow) && logKow <= 5;
    const logLC50mmol = -0.85 * logKow + 1.58;
    const lc50mgL = Math.pow(10, logLC50mmol) * mw;
    let ghsAcute = null; // null = uygulanabilirlik alanı dışı; 0 = sınıflandırılmaz; 1/2/3 = akut kategori
    if (inDomain && Number.isFinite(lc50mgL)) ghsAcute = lc50mgL <= 1 ? 1 : lc50mgL <= 10 ? 2 : lc50mgL <= 100 ? 3 : 0;
    return { logLC50mmol: round(logLC50mmol, 2), lc50mgL: round(lc50mgL, 3), ghsAcute, inDomain };
  }

  /**
   * Bir madde için in silico zararlılık ve ADMET tahmini. genotoxQ: compileSmarts(GENOTOX_ALERTS)
   * çıktısı; aromQ: '[a]' derlenmiş sorgusu (ESOL aromatik oranı için). Okunamazsa null.
   */
  function predictHazard(RD, input, { genotoxQ = [], aromQ = null } = {}) {
    const m = rdMol(RD, input);
    if (!m) return null;
    try {
      const d = JSON.parse(m.get_descriptors());
      const mw = d.amw;
      const logKow = d.CrippenClogP;
      const tpsa = d.tpsa;
      const hbd = d.NumHBD;
      const hba = d.NumHBA;
      const rotb = d.NumRotatableBonds;
      const heavy = d.NumHeavyAtoms;
      // ESOL (Delaney) çözünürlük
      let aromAtoms = 0;
      if (aromQ) {
        const raw = m.get_substruct_matches(aromQ);
        const list = raw && raw !== '{}' ? JSON.parse(raw) : [];
        aromAtoms = Array.isArray(list) ? list.length : 0;
      }
      const ap = heavy ? aromAtoms / heavy : 0;
      const logS = 0.16 - 0.63 * logKow - 0.0062 * mw + 0.066 * rotb - 0.74 * ap;
      // ADMET (kural tabanlı, yorumlanabilir)
      const lipinskiViol = (mw > 500 ? 1 : 0) + (logKow > 5 ? 1 : 0) + (hbd > 5 ? 1 : 0) + (hba > 10 ? 1 : 0);
      const veberOk = rotb <= 10 && tpsa <= 140;
      const giHigh = tpsa <= 131.6 && logKow <= 5.88; // Egan emilim elipsi (yaklaşık)
      const bbb = tpsa < 90 && mw < 450; // basit kan-beyin bariyeri sezgiseli
      return {
        smiles: m.get_smiles(),
        mw: round(mw, 2),
        logKow: round(logKow, 2),
        logS: round(logS, 2),
        aquatic: aquaticAcute(logKow, mw),
        bioaccum: { logKow: round(logKow, 2), flag: Number.isFinite(logKow) && logKow >= 4.5 },
        genotox: allHits(m, genotoxQ),
        admet: { lipinskiViol, veberOk, giHigh, bbb },
      };
    } finally {
      m.delete();
    }
  }

  /* ---------- Özelliğe göre arama (temel kütüphane) ---------- */
  // Her molekül için bir kez: kütle, logP, TPSA, H-bağı verici/alıcı, dönebilen bağ (sütunlu diziler)
  function buildPropTable(RD, items) {
    const n = items.length;
    const t = { keys: [], size: 0, mw: new Float32Array(n), logP: new Float32Array(n), tpsa: new Float32Array(n), hbd: new Uint8Array(n), hba: new Uint8Array(n), rot: new Uint8Array(n) };
    for (const [key, smiles] of items) {
      const m = rdMol(RD, smiles);
      if (!m) continue;
      try {
        const d = JSON.parse(m.get_descriptors());
        const k = t.size;
        t.keys.push(key);
        t.mw[k] = d.amw;
        t.logP[k] = d.CrippenClogP;
        t.tpsa[k] = d.tpsa;
        t.hbd[k] = Math.min(255, d.NumHBD);
        t.hba[k] = Math.min(255, d.NumHBA);
        t.rot[k] = Math.min(255, d.NumRotatableBonds);
        t.size++;
      } catch {
        /* tanımlayıcı hesaplanamadı */
      } finally {
        m.delete();
      }
    }
    return t;
  }
  // c: { mwMin, mwMax, logpMin, logpMax, tpsaMin, tpsaMax, hbdMax, hbaMax, rotMax } — boş/geçersiz sınır yok sayılır.
  // allow: yalnız bu anahtarlar (alt yapı kesişimi). Sonuçlar kütleye göre artan sırada.
  function propFilter(t, c = {}, { allow = null, max = 20 } = {}) {
    const lim = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
    const R = [
      ['mw', lim(c.mwMin), lim(c.mwMax)], ['logP', lim(c.logpMin), lim(c.logpMax)], ['tpsa', lim(c.tpsaMin), lim(c.tpsaMax)],
      ['hbd', null, lim(c.hbdMax)], ['hba', null, lim(c.hbaMax)], ['rot', null, lim(c.rotMax)],
    ].filter((r) => r[1] != null || r[2] != null);
    const idx = [];
    for (let i = 0; i < t.size; i++) {
      if (allow && !allow.has(t.keys[i])) continue;
      let ok = true;
      for (const [f, lo, hi] of R) {
        const v = t[f][i];
        if ((lo != null && v < lo) || (hi != null && v > hi)) { ok = false; break; }
      }
      if (ok) idx.push(i);
    }
    idx.sort((a, b) => t.mw[a] - t.mw[b]);
    const lim2 = Math.max(1, Math.min(200, Number(max) || 20));
    return {
      total: idx.length,
      criteria: R.length,
      hits: idx.slice(0, lim2).map((i) => ({ key: t.keys[i], mw: round(t.mw[i], 2), logP: round(t.logP[i], 2), tpsa: round(t.tpsa[i], 1), hbd: t.hbd[i], hba: t.hba[i], rot: t.rot[i] })),
    };
  }

  /* ---------- SAR hazırlığı: parçalama ve iskelet (js/sar.js ile) ---------- */
  const SARmod = () => (root.M3D && root.M3D.SAR) || (typeof require === 'function' ? require('./sar.js') : null);

  /**
   * Her girdi için tek kesimli parçalar ve Murcko iskeleti; parça molblock'ları kanonik SMILES'a çevrilir.
   * items: [{ key, input }] → [{ key, ok, smiles, scaffold, heavy, frags: [{ core, r, n }] }]
   */
  function sarPrepare(RD, items, { maxR = 16, minCore = 3, maxFrags = 32 } = {}) {
    const SAR = SARmod();
    const out = [];
    const cache = new Map();
    const canon = (block) => {
      if (cache.has(block)) return cache.get(block);
      let v = null;
      const m = rdMol(RD, block);
      if (m) {
        try { v = m.get_smiles(); } catch { v = null; } finally { m.delete(); }
      }
      cache.set(block, v);
      return v;
    };
    for (const it of items || []) {
      const rec = { key: it.key, ok: false, smiles: null, scaffold: null, heavy: 0, frags: [] };
      const m = rdMol(RD, it.input);
      if (!m) { out.push(rec); continue; }
      let mb = null;
      try {
        rec.smiles = m.get_smiles();
        mb = m.get_molblock();
      } catch { /* geçersiz yapı */ } finally { m.delete(); }
      const g = mb ? SAR.parse(mb) : null;
      if (!g) { out.push(rec); continue; }
      rec.ok = true;
      rec.heavy = g.atoms.filter((a) => a.el !== 'H').length;
      const sc = SAR.murcko(g);
      if (sc.length) rec.scaffold = canon(SAR.block(g, sc, null, 'iskelet'));
      for (const c of SAR.cuts(g, { maxR, minCore }).slice(0, maxFrags)) {
        const core = canon(SAR.block(g, c.core, c.attachCore, 'çekirdek'));
        const r = canon(SAR.block(g, c.r, c.attachR, 'R'));
        if (core && r) rec.frags.push({ core, r, n: c.r.length });
      }
      out.push(rec);
    }
    return out;
  }

  const ChemCore = { isMolblock, to3D, minimize3D, conformers, stereoLabels, inputOrder, rdMol, descriptors, depict2D, queryMol, buildIndex, buildIndexChunked, identify, canonical, tanimoto, substructure, similar, matchAtoms, mcsMap, compileSmarts, profile, qedScore, admetFacts, hillFormula, aquaticAcute, predictHazard, buildPropTable, propFilter, sarPrepare, GENOTOX_ALERTS, FP_BYTES };
  root.ChemCore = ChemCore;
  if (typeof module !== 'undefined' && module.exports) module.exports = ChemCore;
})(typeof self !== 'undefined' ? self : globalThis);
