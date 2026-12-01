/*
 * Veri kaynakları: sorguyu çözümler ve 3B yapı verisini getirir.
 *
 *   PubChem        küçük moleküller (ad, SMILES, CID) + özellikler
 *   NCI CACTUS     PubChem'de 3B konformeri olmayanlar için 3B koordinat üretimi
 *   RCSB PDB       proteinler, nükleik asitler, kompleksler
 *   RCSB Ligand    kofaktör/ligandların ideal 3B koordinatları
 *   Veri paketi    data/pack/ altındaki çevrimdışı kopyalar (kütüphane öğeleri)
 *
 * Tarayıcıda ve Node'da (veri paketi üretimi için) çalışır; DOM kullanmaz.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const PUG = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
  const PUBCHEM_AUTOCOMPLETE = 'https://pubchem.ncbi.nlm.nih.gov/rest/autocomplete/compound';
  const RCSB_FILES = 'https://files.rcsb.org/download';
  const RCSB_LIGANDS = 'https://files.rcsb.org/ligands/download';
  const RCSB_ENTRY = 'https://data.rcsb.org/rest/v1/core/entry';
  const RCSB_CHEMCOMP = 'https://data.rcsb.org/rest/v1/core/chemcomp';
  const CACTUS = 'https://cactus.nci.nih.gov/chemical/structure';

  const PROPS = [
    'Title', 'IUPACName', 'MolecularFormula', 'MolecularWeight', 'ExactMass', 'SMILES',
    'InChIKey', 'XLogP', 'TPSA', 'HBondDonorCount', 'HBondAcceptorCount',
    'RotatableBondCount', 'Charge', 'HeavyAtomCount',
  ];

  const PDB_ID_RE = /^[1-9][a-z0-9]{3}$/i;

  class LookupError extends Error {
    constructor(message, { notFound = false, network = false } = {}) {
      super(message);
      this.name = 'LookupError';
      this.notFound = notFound;
      this.network = network;
    }
  }

  const isAbort = (e) => e && e.name === 'AbortError';

  const TIMEOUT_MS = 30000;
  function withTimeout(signal) {
    if (typeof AbortSignal === 'undefined' || !AbortSignal.timeout) return signal;
    const t = AbortSignal.timeout(TIMEOUT_MS);
    return signal && AbortSignal.any ? AbortSignal.any([signal, t]) : signal || t;
  }

  async function http(url, { signal, method = 'GET', body } = {}) {
    let res;
    try {
      res = await fetch(url, { signal: withTimeout(signal), method, body });
    } catch (err) {
      if (signal && signal.aborted) throw err; // kullanıcı yeni bir arama başlattı
      if (err && err.name === 'TimeoutError') {
        throw new LookupError('Veri kaynağı yanıt vermedi (30 sn). Birazdan tekrar deneyin.', { network: true });
      }
      if (isAbort(err)) throw err;
      throw new LookupError('Veri kaynağına ulaşılamadı. İnternet bağlantınızı kontrol edin.', { network: true });
    }
    if (res.status === 404 || res.status === 400) {
      throw new LookupError('Bulunamadı.', { notFound: true });
    }
    if (res.status === 429 || res.status === 503) {
      throw new LookupError('Sunucu şu anda yoğun. Birkaç saniye sonra tekrar deneyin.');
    }
    if (!res.ok) throw new LookupError(`Sunucu hatası (${res.status}).`);
    return res;
  }
  const getJSON = async (url, opts) => (await http(url, opts)).json();
  const getText = async (url, opts) => (await http(url, opts)).text();

  /* ---------- Türkçe sözlük ---------- */

  function normalizeKey(s) {
    return String(s)
      .toLocaleLowerCase('tr')
      .replace(/ı/g, 'i')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[’'`]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function capitalizeTr(s) {
    return s ? s.charAt(0).toLocaleUpperCase('tr') + s.slice(1) : s;
  }

  let DICT = null; // normalize edilmiş anahtar → { query, label }
  function dictionary() {
    if (DICT) return DICT;
    DICT = new Map();
    const add = (key, query, label) => {
      const k = normalizeKey(key);
      if (k && !DICT.has(k)) DICT.set(k, { query, label });
    };
    for (const cat of M3D.LIBRARY || []) {
      for (const g of cat.groups) {
        for (const [tr, q] of g.items) {
          add(tr, q, tr);
          const m = tr.match(/^(.*?)\s*\((.*)\)\s*$/);
          if (m) {
            add(m[1], q, tr);
            add(m[2], q, tr);
          }
        }
      }
    }
    for (const [k, q] of Object.entries(M3D.EXTRA_SYNONYMS || {})) add(k, q, capitalizeTr(k));
    return DICT;
  }

  function lookupDict(text) {
    return dictionary().get(normalizeKey(text)) || null;
  }

  function suggestLocal(text, limit = 6) {
    const n = normalizeKey(text);
    if (!n) return [];
    const starts = [];
    const contains = [];
    const seen = new Set();
    for (const [k, v] of dictionary()) {
      if (seen.has(v.query)) continue;
      if (k.startsWith(n)) {
        starts.push(v);
        seen.add(v.query);
      } else if (n.length >= 3 && k.includes(n)) {
        contains.push(v);
        seen.add(v.query);
      }
    }
    return starts.concat(contains).slice(0, limit);
  }

  /* ---------- Sorgu türü tahmini ---------- */

  const SMILES_CHARS = /^[A-Za-z0-9@+\-[\]()\\/%=#$.:*]+$/;
  function looksLikeSmiles(q) {
    if (/\s/.test(q) || !SMILES_CHARS.test(q)) return false;
    if (/[=#[\]()@\\/]/.test(q)) return true;
    return /^(?:Cl|Br|[BCNOPSFI]|[cnops]|\d|[-+])+$/.test(q);
  }
  const canBeSmiles = (q) => !/\s/.test(q) && SMILES_CHARS.test(q);

  /* ---------- Çevrimdışı veri paketi ---------- */

  let packIndex; // undefined: henüz denenmedi, null: yok
  const PACK_BASE = 'data/pack/';
  async function loadPackIndex() {
    if (packIndex !== undefined) return packIndex;
    if (typeof location === 'undefined' || location.protocol === 'file:') return (packIndex = null);
    try {
      const res = await fetch(PACK_BASE + 'index.json');
      packIndex = res.ok ? await res.json() : null;
    } catch {
      packIndex = null;
    }
    return packIndex;
  }

  // Parçalar (sNNN.json) ihtiyaç oldukça okunur; son birkaçı bellekte tutulur
  const shardCache = new Map();
  function loadShard(name) {
    if (shardCache.has(name)) return shardCache.get(name);
    const p = fetch(`${PACK_BASE}${name}.pak`)
      .then(async (r) => {
        if (!r.ok) return null;
        let buf = new Uint8Array(await r.arrayBuffer());
        // "H4sI…": base64 metne çevrilmiş gzip (yalnızca metin sunan ortamlar, ör. önizleme sayfası)
        if (buf[0] === 0x48 && buf[1] === 0x34 && buf[2] === 0x73 && buf[3] === 0x49) {
          const bin = atob(new TextDecoder().decode(buf).trim());
          buf = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        }
        let text;
        if (buf[0] === 0x1f && buf[1] === 0x8b) {
          // gzip: tarayıcının yerleşik açıcısıyla
          const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
          text = await new Response(stream).text();
        } else {
          text = new TextDecoder().decode(buf);
        }
        return JSON.parse(text);
      })
      .catch(() => null);
    shardCache.set(name, p);
    if (shardCache.size > 8) shardCache.delete(shardCache.keys().next().value);
    return p;
  }

  async function fromPack(key) {
    const idx = await loadPackIndex();
    const ref = idx && idx.entries[key.toLowerCase()];
    if (!ref) return null;
    const shard = await loadShard(ref.s);
    const rec = shard && shard[ref.id];
    if (!rec) return null;
    return { kind: ref.kind, format: ref.format, data: rec.data, data2d: rec.d2 || null, meta: { ...rec.meta, offline: true } };
  }

  async function packTitles() {
    const idx = await loadPackIndex();
    return idx ? idx.titles || [] : [];
  }

  /* ---------- PubChem ---------- */

  async function cactus3D(smiles, signal) {
    const url = `${CACTUS}/${encodeURIComponent(smiles)}/file?format=sdf&get3d=true`;
    const text = await getText(url, { signal });
    if (!/V2000|V3000/.test(text) || !/M {2}END/.test(text)) {
      throw new LookupError('3B koordinat üretilemedi.', { notFound: true });
    }
    return text;
  }

  async function loadCID(cid, { signal, label } = {}) {
    cid = Number(cid);
    if (!Number.isInteger(cid) || cid <= 0) throw new LookupError('Geçersiz PubChem CID.', { notFound: true });
    const base = `${PUG}/compound/cid/${cid}`;
    const [propsR, sdfR, descR] = await Promise.allSettled([
      getJSON(`${base}/property/${PROPS.join(',')}/JSON`, { signal }),
      getText(`${base}/record/SDF?record_type=3d`, { signal }),
      getJSON(`${base}/description/JSON`, { signal }),
    ]);
    for (const r of [propsR, sdfR, descR]) if (r.status === 'rejected' && isAbort(r.reason)) throw r.reason;
    if (propsR.status === 'rejected') {
      if (propsR.reason.notFound) throw new LookupError(`PubChem'de CID ${cid} bulunamadı.`, { notFound: true });
      throw propsR.reason;
    }
    const props = propsR.value.PropertyTable.Properties[0];

    let sdf;
    let conformer;
    if (sdfR.status === 'fulfilled') {
      sdf = sdfR.value;
      conformer = 'pubchem3d';
    } else {
      try {
        sdf = await cactus3D(props.SMILES, signal);
        conformer = 'generated';
      } catch (e) {
        if (isAbort(e)) throw e;
        sdf = await getText(`${base}/record/SDF?record_type=2d`, { signal });
        conformer = '2d';
      }
    }

    let description = null;
    if (descR.status === 'fulfilled') {
      const info = (descR.value.InformationList?.Information || []).find((i) => i.Description);
      if (info) description = { text: info.Description, source: info.DescriptionSourceName || '' };
    }

    return {
      kind: 'small',
      format: 'sdf',
      data: sdf,
      meta: {
        source: 'PubChem',
        cid,
        title: props.Title || `CID ${cid}`,
        label: label || null,
        props,
        description,
        conformer,
        url: `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}`,
      },
    };
  }

  async function loadName(name, opts = {}) {
    const d = await getJSON(`${PUG}/compound/name/cids/JSON`, {
      signal: opts.signal,
      method: 'POST',
      body: new URLSearchParams({ name }),
    });
    const cid = d?.IdentifierList?.CID?.[0];
    if (!cid) throw new LookupError('Bulunamadı.', { notFound: true });
    return loadCID(cid, opts);
  }

  async function loadSmiles(smiles, { signal, label } = {}) {
    const d = await getJSON(`${PUG}/compound/smiles/cids/JSON`, {
      signal,
      method: 'POST',
      body: new URLSearchParams({ smiles }),
    });
    const cid = d?.IdentifierList?.CID?.[0] || 0;
    if (cid) return loadCID(cid, { signal, label });
    // PubChem'de kayıtlı değil: 3B koordinatları CACTUS ile üret
    const sdf = await cactus3D(smiles, signal);
    return {
      kind: 'small',
      format: 'sdf',
      data: sdf,
      meta: { source: 'NCI CACTUS', title: label || smiles, label: label || null, props: { SMILES: smiles }, conformer: 'generated' },
    };
  }

  /* ---------- RCSB ---------- */

  async function loadPDB(id, { signal, label } = {}) {
    id = String(id).trim().toUpperCase();
    if (!/^[0-9][A-Z0-9]{3}$/.test(id)) {
      throw new LookupError('PDB kimliği 4 karakterden oluşur ve rakamla başlar (ör. 4HHB).', { notFound: true });
    }
    const infoP = getJSON(`${RCSB_ENTRY}/${id}`, { signal }).catch((e) => {
      if (isAbort(e)) throw e;
      return null;
    });
    let data;
    let format = 'pdb';
    try {
      data = await getText(`${RCSB_FILES}/${id}.pdb`, { signal });
    } catch (e) {
      if (!e.notFound) throw e;
      try {
        data = await getText(`${RCSB_FILES}/${id}.cif`, { signal });
        format = 'cif';
      } catch (e2) {
        if (e2.notFound) throw new LookupError(`PDB'de “${id}” kimlikli bir yapı bulunamadı.`, { notFound: true });
        throw e2;
      }
    }
    const info = await infoP;
    const ei = info?.rcsb_entry_info || {};
    return {
      kind: 'macro',
      format,
      data,
      meta: {
        source: 'RCSB PDB',
        pdbId: id,
        title: info?.struct?.title || id,
        label: label || null,
        method: info?.exptl?.[0]?.method || null,
        resolution: ei.resolution_combined?.[0] ?? null,
        released: info?.rcsb_accession_info?.initial_release_date?.slice(0, 4) || null,
        keywords: info?.struct_keywords?.pdbx_keywords || null,
        citation: info?.rcsb_primary_citation?.title || null,
        journal: info?.rcsb_primary_citation?.rcsb_journal_abbrev || null,
        url: `https://www.rcsb.org/structure/${id}`,
      },
    };
  }

  async function loadLigand(code, { signal, label } = {}) {
    code = String(code).trim().toUpperCase();
    const [sdfR, infoR] = await Promise.allSettled([
      getText(`${RCSB_LIGANDS}/${code}_ideal.sdf`, { signal }),
      getJSON(`${RCSB_CHEMCOMP}/${code}`, { signal }),
    ]);
    for (const r of [sdfR, infoR]) if (r.status === 'rejected' && isAbort(r.reason)) throw r.reason;
    if (sdfR.status === 'rejected') {
      if (sdfR.reason.notFound) throw new LookupError(`“${code}” ligand kodu bulunamadı.`, { notFound: true });
      throw sdfR.reason;
    }
    const cc = infoR.status === 'fulfilled' ? infoR.value.chem_comp || {} : {};
    const desc = infoR.status === 'fulfilled' ? infoR.value.rcsb_chem_comp_descriptor || {} : {};
    return {
      kind: 'small',
      format: 'sdf',
      data: sdfR.value,
      meta: {
        source: 'RCSB Ligand',
        ligandId: code,
        title: cc.name ? capitalizeTr(cc.name.toLowerCase()) : code,
        label: label || null,
        props: {
          MolecularFormula: cc.formula ? cc.formula.replace(/\s+/g, '') : undefined,
          MolecularWeight: cc.formula_weight ?? undefined,
          SMILES: desc.smiles_stereo || desc.smiles || undefined,
          InChIKey: desc.in_ch_ikey || undefined,
        },
        conformer: 'ideal',
        url: `https://www.rcsb.org/ligand/${code}`,
      },
    };
  }

  /* ---------- Yerel dosya ---------- */

  const FILE_FORMATS = {
    pdb: 'pdb', ent: 'pdb', sdf: 'sdf', sd: 'sdf', mol: 'sdf', mol2: 'mol2',
    xyz: 'xyz', cif: 'cif', mmcif: 'cif', pqr: 'pqr', gro: 'gro',
  };

  function fromText(name, data) {
    const ext = (String(name).split('.').pop() || '').toLowerCase();
    const format = FILE_FORMATS[ext];
    if (!format) {
      throw new LookupError(`“.${ext}” biçimi desteklenmiyor. PDB, SDF, MOL, MOL2, XYZ veya CIF dosyası seçin.`);
    }
    return { kind: 'auto', format, data, meta: { source: 'Yerel dosya', title: name } };
  }

  async function loadFile(file) {
    fromText(file.name, ''); // biçimi okumadan önce doğrula
    return fromText(file.name, await file.text());
  }

  /* ---------- Ana çözümleyici ---------- */

  const PREFIXES = { pdb: 'pdb', cid: 'cid', smiles: 'smiles', ligand: 'ligand', name: 'name', ad: 'name' };

  async function resolve(input, mode = 'auto', { signal, label: forcedLabel } = {}) {
    let q = String(input || '').trim();
    if (!q) throw new LookupError('Bir molekül adı, SMILES veya PDB kimliği yazın.');
    let label = forcedLabel || null;

    const pre = q.match(/^(pdb|cid|smiles|ligand|name|ad)\s*:\s*(.+)$/i);
    if (pre) {
      mode = PREFIXES[pre[1].toLowerCase()];
      q = pre[2].trim();
    }

    if (mode === 'auto' || mode === 'name') {
      const hit = lookupDict(q);
      if (hit) {
        label = label || hit.label;
        const sub = hit.query.match(/^(pdb|ligand|cid):(.+)$/i);
        if (sub) {
          mode = sub[1].toLowerCase();
          q = sub[2];
        } else {
          mode = 'name';
          q = hit.query;
        }
      }
    }

    if (mode === 'auto') {
      if (PDB_ID_RE.test(q) && /[a-z]/i.test(q)) mode = 'pdb';
      else if (/^\d+$/.test(q)) mode = 'cid';
    }

    // Önce çevrimdışı paket (kütüphane öğeleri anında açılır)
    const packKey = { pdb: `pdb:${q}`, ligand: `ligand:${q}`, cid: `cid:${q}` }[mode] || q;
    const packed = await fromPack(packKey).catch(() => null);
    if (packed) {
      if (label) packed.meta.label = label;
      return packed;
    }

    const opts = { signal, label };
    const tryLive = async (fn) => {
      try {
        return await fn(q, opts);
      } catch (e) {
        if (e.network && (await loadPackIndex())) {
          throw new LookupError(
            'Canlı veri kaynaklarına bu ortamdan erişilemiyor. Şimdilik yalnızca örnek kütüphanesindeki yapılar açılabilir.',
            { network: true },
          );
        }
        throw e;
      }
    };

    switch (mode) {
      case 'pdb': return tryLive(loadPDB);
      case 'ligand': return tryLive(loadLigand);
      case 'cid': return tryLive(loadCID);
      case 'smiles': return tryLive(loadSmiles);
      case 'name':
        try {
          return await tryLive(loadName);
        } catch (e) {
          if (e.notFound) throw notFoundError(input);
          throw e;
        }
      default: break;
    }

    // Otomatik: SMILES gibi görünüyorsa önce SMILES, değilse önce ad
    const order = looksLikeSmiles(q) ? [loadSmiles, loadName] : canBeSmiles(q) ? [loadName, loadSmiles] : [loadName];
    for (const fn of order) {
      try {
        return await tryLive(fn);
      } catch (e) {
        if (isAbort(e) || !e.notFound) throw e;
      }
    }
    throw notFoundError(input);
  }

  function notFoundError(input) {
    return new LookupError(
      `“${String(input).trim()}” bulunamadı. İngilizce adını (ör. caffeine), SMILES gösterimini veya PDB kimliğini deneyin.`,
      { notFound: true },
    );
  }

  async function autocomplete(term, { signal } = {}) {
    const t = term.trim();
    const local = suggestLocal(t, 6);
    let remote = [];
    if (t.length >= 3 && !looksLikeSmiles(t) && !PDB_ID_RE.test(t)) {
      try {
        const d = await getJSON(`${PUBCHEM_AUTOCOMPLETE}/${encodeURIComponent(t)}/json?limit=8`, { signal });
        remote = d?.dictionary_terms?.compound || [];
      } catch (e) {
        if (isAbort(e)) throw e;
        // Canlı öneri yoksa paket başlıklarıyla devam et
        const n = normalizeKey(t);
        remote = (await packTitles()).filter((x) => normalizeKey(x).includes(n)).slice(0, 8);
      }
    }
    const localQueries = new Set(local.map((l) => normalizeKey(l.query)));
    remote = remote.filter((r) => !localQueries.has(normalizeKey(r)));
    return { local, remote };
  }

  /* Açık formül çizimi için 2B koordinatlar (yoksa null; arayüz 3B'den izdüşüme düşer) */
  async function load2D(entry, { signal } = {}) {
    if (entry.data2d) return entry.data2d;
    const m = entry.meta || {};
    const p = m.props || {};
    const tries = [];
    if (m.cid) tries.push(`${PUG}/compound/cid/${m.cid}/record/SDF?record_type=2d`);
    if (p.InChIKey) tries.push(`${PUG}/compound/inchikey/${encodeURIComponent(p.InChIKey)}/record/SDF?record_type=2d`);
    if (p.SMILES) tries.push(`${CACTUS}/${encodeURIComponent(p.SMILES)}/file?format=sdf`);
    for (const url of tries) {
      try {
        const text = await getText(url, { signal });
        if (/V2000/.test(text)) return (entry.data2d = text);
      } catch (e) {
        if (isAbort(e)) throw e;
      }
    }
    return null;
  }

  M3D.Sources = {
    load2D,
    resolve, autocomplete, loadFile, fromText, loadCID, loadName, loadSmiles, loadPDB, loadLigand,
    lookupDict, normalizeKey, looksLikeSmiles, LookupError, isAbort,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Sources;
})(typeof window !== 'undefined' ? window : globalThis);
