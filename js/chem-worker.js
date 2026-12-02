/*
 * Kimya iş parçacığı (Web Worker): RDKit.js ve OpenChemLib burada, arayüzü dondurmadan çalışır.
 * Mesaj: { id, op, args }  →  yanıt: { id, result } ya da { id, error }
 * Kütüphaneler ilk ihtiyaçta yüklenir; RDKit ~7 MB wasm, OpenChemLib ~2,5 MB.
 */
'use strict';
importScripts('chem-core.js', 'dock-prep.js', '../vendor/rdkit/RDKit_minimal.js');

const here = (p) => new URL(p, self.location.href).href;
let rdP = null;
let oclP = null;
let indexP = null;

function rdkit() {
  if (!rdP) {
    rdP = self.initRDKitModule({ locateFile: (f) => here(`../vendor/rdkit/${f}`) }).then((RD) => {
      try {
        RD.disable_logging(); // geçersiz sorgu uyarıları konsolu doldurmasın
      } catch {
        /* eski sürüm */
      }
      return RD;
    });
  }
  return rdP;
}

function ocl() {
  if (!oclP) {
    oclP = import(here('../vendor/openchemlib/openchemlib.js')).then(async (OCL) => {
      await OCL.Resources.registerFromUrl(here('../vendor/openchemlib/resources.json'));
      return OCL;
    });
  }
  return oclP;
}

function libraryIndex() {
  if (!indexP) {
    indexP = (async () => {
      const [RD, res] = await Promise.all([rdkit(), fetch(here('../data/pack/smiles.json'))]);
      if (!res.ok) throw new Error('Yapı arama dizini (smiles.json) bulunamadı.');
      const { items } = await res.json();
      return self.ChemCore.buildIndex(RD, items);
    })();
    indexP.catch(() => {
      indexP = null;
    });
  }
  return indexP;
}

// Genişletilmiş kütüphane (~1 milyon molekül). SMILES paketleri (xl-s{i}.pak: [[cid, smiles], …])
// yalnızca gerektiğinde okunur: yerel 3B için tek parça, tanıma için hepsi, yapı araması için hepsi.
let xlMetaP = null;
const xlShards = new Map();

async function readPak(rel) {
  const res = await fetch(here(rel));
  if (!res.ok) throw new Error(`${rel} bulunamadı.`);
  let buf = new Uint8Array(await res.arrayBuffer());
  if (buf[0] === 0x48 && buf[1] === 0x34 && buf[2] === 0x73 && buf[3] === 0x49) {
    const bin = atob(new TextDecoder().decode(buf).trim()); // base64'e çevrilmiş gzip (önizleme)
    buf = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  }
  if (buf[0] === 0x1f && buf[1] === 0x8b) {
    const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    return JSON.parse(await new Response(stream).text());
  }
  return JSON.parse(new TextDecoder().decode(buf));
}

function xlMeta() {
  if (!xlMetaP) {
    xlMetaP = readPak('../data/pack/xl.pak');
    xlMetaP.catch(() => (xlMetaP = null));
  }
  return xlMetaP;
}

function xlShard(i) {
  if (!xlShards.has(i)) {
    const p = readPak(`../data/pack/xl-s${i}.pak`);
    xlShards.set(i, p);
    p.catch(() => xlShards.delete(i));
  }
  return xlShards.get(i);
}

// Kanonik SMILES → CID (çizimi ya da SMILES'ı genişletilmiş kütüphanede tanımak için)
let xlCanonP = null;
function xlCanon() {
  if (!xlCanonP) {
    xlCanonP = (async () => {
      const meta = await xlMeta();
      const map = new Map();
      for (let i = 0; i < meta.shards; i++) for (const [cid, smi] of await xlShard(i)) if (!map.has(smi)) map.set(smi, cid);
      return map;
    })();
    xlCanonP.catch(() => (xlCanonP = null));
  }
  return xlCanonP;
}

// Yapı araması dizini: parça parça (100 bin molekül) kurulur; biten parçalarda hemen aranabilir
const xlState = { started: false, done: 0, total: 0, ready: false, error: null };
const xlParts = [];
let xlBuild = null;
function xlIndex() {
  if (!xlBuild) {
    xlState.started = true;
    xlState.error = null;
    xlBuild = (async () => {
      const RD = await rdkit();
      const meta = await xlMeta();
      xlState.total = meta.total;
      for (let i = xlParts.length; i < meta.shards; i++) {
        const items = (await xlShard(i)).map(([cid, smi]) => [`cid:${cid}`, smi]);
        const base = i * meta.shard;
        const part = await self.ChemCore.buildIndexChunked(RD, items, (n) => (xlState.done = base + n), 1000, { canon: false });
        xlParts.push(part);
        xlState.done = base + items.length;
      }
      xlState.done = meta.total;
      xlState.ready = true;
    })();
    xlBuild.catch((e) => {
      xlState.error = String((e && e.message) || e);
      xlState.started = false;
      xlBuild = null;
    });
  }
  return xlBuild;
}

const Core = self.ChemCore;
const OPS = {
  async warm({ index }) {
    await rdkit();
    if (index) return { size: (await libraryIndex()).size };
    return { version: (await rdkit()).version() };
  },
  async to3D({ input, title }) {
    return Core.to3D(await ocl(), input, { title });
  },
  async ligandPdbqt({ input, title }) {
    // Ligand: SMILES ya da mol → temiz 3B konformer → PDBQT (burulma ağacı)
    const molblock = Core.to3D(await ocl(), input, { title }).molblock;
    const r = self.M3D.DockPrep.ligandPDBQT(await rdkit(), molblock, { name: 'LIG' });
    return { pdbqt: r.pdbqt, torsions: r.torsions, molblock };
  },
  async receptorPdbqt({ pdbText, excludeLigand, keepMetals }) {
    // Reseptör: gerçek koordinatlar korunur (protein); su ve seçili ligand atılır
    return self.M3D.DockPrep.receptorPDBQT(pdbText, { excludeLigand: excludeLigand || null, keepMetals: keepMetals !== false });
  },
  async descriptors({ input }) {
    return Core.descriptors(await rdkit(), input);
  },
  async depict2D({ input }) {
    return Core.depict2D(await rdkit(), input);
  },
  async substructure({ query, max }) {
    const RD = await rdkit();
    const r = Core.substructure(RD, await libraryIndex(), query, { max });
    if (xlParts.length) {
      let total = 0;
      let more = false;
      let hits = [];
      for (const part of xlParts) {
        const x = Core.substructure(RD, part, query, { max, exact: false });
        total += x.total;
        more = more || x.more;
        if (hits.length < max) hits = hits.concat(x.hits);
      }
      r.total += total;
      r.more = more;
      r.hits = r.hits.concat(hits).slice(0, max);
      r.xlTotal = total;
    }
    return { ...r, xl: { ...xlState } };
  },
  async similar({ input, top, min }) {
    const RD = await rdkit();
    const r = Core.similar(RD, await libraryIndex(), input, { top, min });
    for (const part of xlParts) {
      const x = Core.similar(RD, part, input, { top, min });
      r.total += x.total;
      r.hits = r.hits.concat(x.hits).sort((a, b) => b.score - a.score).slice(0, top);
    }
    return { ...r, xl: { ...xlState } };
  },
  async xlStart() {
    xlIndex();
    return { ...xlState };
  },
  async xlStatus() {
    return { ...xlState };
  },
  async xlFind({ input }) {
    const smiles = Core.canonical(await rdkit(), input);
    if (!smiles) return null;
    const cid = (await xlCanon()).get(smiles);
    return cid ? { cid, smiles } : null;
  },
  async xlSmiles({ cid, row }) {
    const meta = await xlMeta();
    const i = Math.floor(row / meta.shard);
    if (!(i >= 0 && i < meta.shards)) return null;
    const shard = await xlShard(i);
    const pair = shard[row - i * meta.shard];
    if (pair && pair[0] === cid) return pair[1];
    const hit = shard.find((p) => p[0] === cid);
    return hit ? hit[1] : null;
  },
  async canonical({ input }) {
    return Core.canonical(await rdkit(), input);
  },
  async identify({ input }) {
    const RD = await rdkit();
    const key = Core.identify(RD, await libraryIndex(), input);
    if (key) return key;
    const x = await OPS.xlFind({ input }).catch(() => null);
    return x ? `cid:${x.cid}` : null;
  },
  async mcsMap({ a, b }) {
    return Core.mcsMap(await rdkit(), a, b);
  },
  async matchAtoms({ molblock, query }) {
    return Core.matchAtoms(await rdkit(), molblock, query);
  },
  // Toplu analiz: bir öbek molekülün ilaç benzerliği / uyarı / çözünürlük özellikleri
  async profileBatch({ items }) {
    const RD = await rdkit();
    const q = await alertQueries();
    return items.map((it) => {
      const p = Core.profile(RD, it.input, q);
      return { id: it.id, ok: !!p, ...(p || {}) };
    });
  },
};

// Yapısal uyarı/PAINS sorguları bir kez derlenir
let alertQ = null;
async function alertQueries() {
  if (!alertQ) {
    const RD = await rdkit();
    const res = await fetch(here('../data/rules/alerts.json'));
    if (!res.ok) throw new Error('alerts.json bulunamadı');
    const rules = await res.json();
    alertQ = {
      painsQ: Core.compileSmarts(RD, rules.pains),
      alertQ: Core.compileSmarts(RD, rules.qedAlerts),
      aromQ: RD.get_qmol('[a]'),
    };
  }
  return alertQ;
}

self.onmessage = async (e) => {
  const { id, op, args } = e.data || {};
  try {
    if (!OPS[op]) throw new Error(`Bilinmeyen işlem: ${op}`);
    self.postMessage({ id, result: await OPS[op](args || {}) });
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
