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
    return Core.substructure(RD, await libraryIndex(), query, { max });
  },
  async similar({ input, top, min }) {
    const RD = await rdkit();
    return Core.similar(RD, await libraryIndex(), input, { top, min });
  },
  async identify({ input }) {
    const RD = await rdkit();
    return Core.identify(RD, await libraryIndex(), input);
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
