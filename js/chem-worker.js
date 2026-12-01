/*
 * Kimya iş parçacığı (Web Worker): RDKit.js ve OpenChemLib burada, arayüzü dondurmadan çalışır.
 * Mesaj: { id, op, args }  →  yanıt: { id, result } ya da { id, error }
 * Kütüphaneler ilk ihtiyaçta yüklenir; RDKit ~7 MB wasm, OpenChemLib ~2,5 MB.
 */
'use strict';
importScripts('chem-core.js', '../vendor/rdkit/RDKit_minimal.js');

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

// Genişletilmiş kütüphane (data/pack/xl.pak, ~150 bin molekül): istek üzerine arka planda dizinlenir
let xlP = null;
const xlState = { started: false, done: 0, total: 0, ready: false, error: null };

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

function xlIndex() {
  if (!xlP) {
    xlState.started = true;
    xlState.error = null;
    xlP = (async () => {
      const RD = await rdkit();
      const data = await readPak('../data/pack/xl.pak');
      const items = data.rows.map((r) => [`cid:${r[0]}`, r[3]]);
      xlState.total = items.length;
      const idx = await self.ChemCore.buildIndexChunked(RD, items, (n) => (xlState.done = n));
      xlState.ready = true;
      return idx;
    })();
    xlP.catch((e) => {
      xlState.error = String((e && e.message) || e);
      xlState.started = false;
      xlP = null;
    });
  }
  return xlP;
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
  async descriptors({ input }) {
    return Core.descriptors(await rdkit(), input);
  },
  async depict2D({ input }) {
    return Core.depict2D(await rdkit(), input);
  },
  async substructure({ query, max }) {
    const RD = await rdkit();
    const r = Core.substructure(RD, await libraryIndex(), query, { max });
    if (xlState.ready) {
      const x = Core.substructure(RD, await xlP, query, { max, exact: false });
      r.total += x.total;
      r.more = x.more;
      r.hits = r.hits.concat(x.hits).slice(0, max);
      r.xlTotal = x.total;
    }
    return { ...r, xl: { ...xlState } };
  },
  async similar({ input, top, min }) {
    const RD = await rdkit();
    const r = Core.similar(RD, await libraryIndex(), input, { top, min });
    if (xlState.ready) {
      const x = Core.similar(RD, await xlP, input, { top, min });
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
  async canonical({ input }) {
    return Core.canonical(await rdkit(), input);
  },
  async identify({ input }) {
    const RD = await rdkit();
    return Core.identify(RD, await libraryIndex(), input) || (xlState.ready ? Core.identify(RD, await xlP, input) : null);
  },
  async mcsMap({ a, b }) {
    return Core.mcsMap(await rdkit(), a, b);
  },
  async matchAtoms({ molblock, query }) {
    return Core.matchAtoms(await rdkit(), molblock, query);
  },
};

self.onmessage = async (e) => {
  const { id, op, args } = e.data || {};
  try {
    if (!OPS[op]) throw new Error(`Bilinmeyen işlem: ${op}`);
    self.postMessage({ id, result: await OPS[op](args || {}) });
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
