/*
 * Kimya iş parçacığı (Web Worker): RDKit.js ve OpenChemLib burada, arayüzü dondurmadan çalışır.
 * Mesaj: { id, op, args }  →  yanıt: { id, result } ya da { id, error }
 * Kütüphaneler ilk ihtiyaçta yüklenir; RDKit ~7 MB wasm, OpenChemLib ~2,5 MB.
 */
'use strict';
importScripts('sar.js', 'chem-core.js', 'pka.js', 'prep-protein.js', 'prep-ligand.js', 'pocket.js', 'dock-prep.js', '../vendor/rdkit/RDKit_minimal.js');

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

/* Genişletilmiş kütüphane (27 milyon molekül): veri burada tutulmaz. Ana süreçteki tarayıcı
 * (electron/xl-scan.js) aday SMILES'ları verir, buradaki işlemler kesin denetimi yapar. */
let subQ = null; // son derlenen alt yapı sorgusu { text, q }
function subQuery(RD, query) {
  if (subQ && subQ.text === query) return subQ.q;
  if (subQ) subQ.q.delete();
  subQ = { text: query, q: Core.queryMol(RD, query) };
  return subQ.q;
}

// Özelliğe göre arama tablosu: temel kütüphanedeki her molekülün tanımlayıcıları (ilk aramada bir kez)
let propP = null;
function propTable() {
  if (!propP) {
    propP = (async () => {
      const [RD, res] = await Promise.all([rdkit(), fetch(here('../data/pack/smiles.json'))]);
      if (!res.ok) throw new Error('Arama dizini (smiles.json) bulunamadı.');
      const { items } = await res.json();
      return self.ChemCore.buildPropTable(RD, items);
    })();
    propP.catch(() => {
      propP = null;
    });
  }
  return propP;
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
  async conformers({ molblock, count }) {
    return Core.conformers(await ocl(), molblock, { count });
  },
  async minimize3D({ molblock, maxIts }) {
    return Core.minimize3D(await ocl(), molblock, { maxIts });
  },
  async stereoLabels({ molblock }) {
    return Core.stereoLabels(await ocl(), molblock);
  },
  async ligandPdbqt({ input, title }) {
    // Ligand: SMILES ya da mol → temiz 3B konformer → PDBQT (burulma ağacı)
    const molblock = Core.to3D(await ocl(), input, { title }).molblock;
    const r = self.M3D.DockPrep.ligandPDBQT(await rdkit(), molblock, { name: 'LIG' });
    return { pdbqt: r.pdbqt, torsions: r.torsions, molblock };
  },
  /**
   * Ligand hazırlama: 3B yapı → pH'a göre mikro-tür → PDBQT (+ istenirse halka konformerleri).
   * pH verilmezse protonasyon değiştirilmez, yalnız merkezler bildirilir.
   */
  async prepareLigand({ input, title, pH, confs }) {
    const OCL = await ocl();
    const PL = self.M3D.PrepLigand;
    const base = Core.to3D(OCL, input, { title: title || 'LIG' }).molblock;
    const prot = Number.isFinite(pH)
      ? PL.protonate(base, { pH })
      : { molblock: base, charge: PL.summary(base).charge, changes: [], sites: PL.microstate(base, 7.4).sites };
    const RD = await rdkit();
    const main = self.M3D.DockPrep.ligandPDBQT(RD, prot.molblock, { name: 'LIG' });
    const out = {
      molblock: prot.molblock, pdbqt: main.pdbqt, torsions: main.torsions, atomMap: main.atomMap,
      charge: prot.charge, changes: prot.changes, sites: prot.sites, summary: PL.summary(prot.molblock),
      conformers: [],
    };
    const want = Math.max(0, Math.min(8, Number(confs) || 0));
    if (want > 1) {
      const { coords } = Core.conformers(OCL, prot.molblock, { count: want, budgetMs: 6000 });
      for (const c of coords.slice(0, want)) {
        try {
          const mb = PL.withCoords(prot.molblock, c);
          out.conformers.push({ molblock: mb, pdbqt: self.M3D.DockPrep.ligandPDBQT(RD, mb, { name: 'LIG' }).pdbqt });
        } catch { /* bu konformer atlanır */ }
      }
    }
    return out;
  },
  async receptorPdbqt({ pdbText, excludeLigand, keepMetals, keepWaters, keepHetero }) {
    // Reseptör: gerçek koordinatlar korunur (protein); su ve seçili ligand atılır
    return self.M3D.DockPrep.receptorPDBQT(pdbText, {
      excludeLigand: excludeLigand || null,
      keepMetals: keepMetals !== false,
      keepWaters: keepWaters === true,
      keepHetero: keepHetero === true,
    });
  },
  // Cep taraması: ağır iş parçacığında, 10 000 atomda ~0,2 sn
  async findPockets({ atoms, opts }) {
    return self.M3D.Pocket.find(atoms, opts || {}).map((s) => ({ ...s, points: s.points }));
  },
  // Protein dosyasının içeriği: zincirler, sular, yabancı gruplar, metaller, eksik atomlar, kopukluklar
  async inspectReceptor({ pdbText }) {
    return self.M3D.PrepProtein.inspect(pdbText);
  },
  /**
   * Reseptör hazırlama: zincir/altloc/su seçimi, pH'a göre kalıntı durumları, polar hidrojen ve PDBQT.
   * donors: HD taşıyan ağır atom sayısı — hidrojensiz reseptörde motor hiç H-bağı vericisi görmez.
   */
  async prepareReceptor({ pdbText, opts }) {
    const o = opts || {};
    const prep = self.M3D.PrepProtein.prepare(pdbText, o);
    const r = self.M3D.DockPrep.receptorPDBQT(prep.pdb, {
      excludeLigand: o.excludeLigand || null,
      keepMetals: o.keepMetals !== false,
      keepWaters: o.waters === 'keep' || o.waters === 'pocket',
      keepHetero: o.hetero === 'keep' || !!o.keepLigand,
    });
    return {
      pdb: prep.pdb, log: prep.log, states: prep.states, counts: prep.counts,
      pdbqt: r.pdbqt, atomCount: r.atomCount, donors: r.donors, hydrogens: r.hydrogens,
    };
  },
  async sarPrepare({ items, opts }) {
    return { items: Core.sarPrepare(await rdkit(), items, opts || {}) };
  },
  async descriptors({ input }) {
    return Core.descriptors(await rdkit(), input);
  },
  async predict({ input }) {
    const RD = await rdkit();
    const q = await alertQueries();
    return Core.predictHazard(RD, input, { genotoxQ: q.genotoxQ, aromQ: q.aromQ });
  },
  async depict2D({ input }) {
    return Core.depict2D(await rdkit(), input);
  },
  async substructure({ query, max }) {
    const RD = await rdkit();
    return Core.substructure(RD, await libraryIndex(), query, { max });
  },
  // Genişletilmiş kütüphanenin ön elemesinden geçen adayların kesin denetimi: eşleşenlerin sıraları
  async verifySub({ query, list }) {
    const RD = await rdkit();
    const q = subQuery(RD, query);
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const m = Core.rdMol(RD, list[i]);
      if (!m) continue;
      try {
        if (m.get_substruct_match(q) !== '{}') out.push(i);
      } catch {
        /* sorgu bu yapıda denenemedi */
      }
      m.delete();
    }
    return out;
  },
  // Aday SMILES'ların kesin Tanimoto benzerliği (çekirdek kütüphaneyle aynı parmak izi)
  async scoreSim({ input, list }) {
    const RD = await rdkit();
    const qfp = await OPS.fpOf({ input });
    const out = new Array(list.length).fill(0);
    for (let i = 0; i < list.length; i++) {
      const m = Core.rdMol(RD, list[i]);
      if (!m) continue;
      try {
        const f = m.get_morgan_fp_as_uint8array(JSON.stringify({ radius: 2, nBits: Core.FP_BYTES * 8 }));
        out[i] = Math.round(Core.tanimoto(qfp, 0, f, 0) * 1000) / 1000;
      } catch {
        /* parmak izi üretilemedi */
      }
      m.delete();
    }
    return out;
  },
  async fpOf({ input }) {
    const RD = await rdkit();
    const m = Core.rdMol(RD, input);
    if (!m) throw new Error('Yapı okunamadı.');
    try {
      return new Uint8Array(m.get_morgan_fp_as_uint8array(JSON.stringify({ radius: 2, nBits: Core.FP_BYTES * 8 })));
    } finally {
      m.delete();
    }
  },
  async propSearch({ crit, sub, max }) {
    const RD = await rdkit();
    const t = await propTable();
    let allow = null;
    if (sub) {
      const r = Core.substructure(RD, await libraryIndex(), sub, { max: t.size });
      allow = new Set(r.hits.map((h) => h.key));
    }
    return { ...Core.propFilter(t, crit || {}, { allow, max }), size: t.size, ...(sub ? { subTotal: allow.size } : {}) };
  },
  async similar({ input, top, min }) {
    const RD = await rdkit();
    return Core.similar(RD, await libraryIndex(), input, { top, min });
  },
  async canonical({ input }) {
    return Core.canonical(await rdkit(), input);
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
  // ADMET ekranı: tek molekülün tanımlayıcıları, uyarıları ve pKa merkezleri
  async admetFacts({ input, ph = 7.4 }) {
    const RD = await rdkit();
    const q = await alertQueries();
    const f = Core.admetFacts(RD, input, q);
    if (!f) return null;
    f.pka = null;
    try {
      const PKa = self.M3D && self.M3D.Pka;
      if (PKa && f.molblock2D) {
        const g = PKa.graph(f.molblock2D);
        const sites = PKa.sites(g).map((s) => ({ i: s.i, kind: s.kind, group: s.group, pka: s.pka, label: s.label }));
        const acids = sites.filter((s) => s.kind === 'asit');
        const bases = sites.filter((s) => s.kind === 'baz');
        f.pka = {
          sites,
          logD: PKa.logD(f.d.CrippenClogP, PKa.sites(g), ph),
          pI: PKa.pI(PKa.sites(g)),
          acid: acids.length ? Math.min(...acids.map((s) => s.pka)) : null,
          base: bases.length ? Math.max(...bases.map((s) => s.pka)) : null,
        };
      }
    } catch {
      /* pKa kestirilemedi: satırlar "hesaplanmadı" kalır */
    }
    return f;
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
      genotoxQ: Core.compileSmarts(RD, Core.GENOTOX_ALERTS),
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
