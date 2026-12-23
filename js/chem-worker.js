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

// Gzip'i açıp ham baytları döndürür (JSON.parse yok) — ikili parmak izi paketleri için
async function readPakBytes(rel) {
  const res = await fetch(here(rel));
  if (!res.ok) throw new Error(`${rel} bulunamadı.`);
  let buf = new Uint8Array(await res.arrayBuffer());
  if (buf[0] === 0x48 && buf[1] === 0x34 && buf[2] === 0x73 && buf[3] === 0x49) {
    const bin = atob(new TextDecoder().decode(buf).trim());
    buf = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  }
  if (buf[0] === 0x1f && buf[1] === 0x8b) {
    const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  return buf;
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

// Önceden hesaplanmış yapı arama parmak izleri (xl-fp.pak bildirimi + xl-fp{i}.pak ikili parçalar)
let xlFpP = null;
function xlFp() {
  if (!xlFpP) {
    xlFpP = (async () => {
      const man = await readPak('../data/pack/xl-fp.pak');
      if (!man || !man.chunks || !man.rawLen) throw new Error('xl-fp bildirimi okunamadı');
      const raw = new Uint8Array(man.rawLen);
      let at = 0;
      for (let i = 0; i < man.chunks; i++) {
        const piece = await readPakBytes(`../data/pack/xl-fp${i}.pak`);
        raw.set(piece, at);
        at += piece.length;
      }
      if (at !== man.rawLen) throw new Error(`xl-fp eksik (${at}/${man.rawLen})`);
      if (raw[0] !== 0x58 || raw[1] !== 0x4c || raw[2] !== 0x46 || raw[3] !== 0x31) throw new Error('xl-fp sihri hatalı'); // 'XLF1'
      const ab = raw.buffer;
      const hlen = new DataView(ab, 4, 4).getUint32(0, true);
      const hdr = JSON.parse(new TextDecoder().decode(raw.subarray(8, 8 + hlen)));
      const base = 8 + hlen; // 8'e hizalı
      const view = (name, Ctor) => new Ctor(ab, base + hdr.sec[name][0], hdr.sec[name][1] / Ctor.BYTES_PER_ELEMENT);
      return {
        N: hdr.n,
        MB: hdr.mb,
        cids: view('cids', Int32Array),
        patOff: view('patOff', Uint32Array),
        patBuf: new Uint8Array(ab, base + hdr.sec.patBuf[0], hdr.sec.patBuf[1]),
        morgan: new Uint8Array(ab, base + hdr.sec.morgan[0], hdr.sec.morgan[1]),
      };
    })();
    xlFpP.catch(() => (xlFpP = null));
  }
  return xlFpP;
}

// Yapı arama dizini: önceden hesaplanmış DESEN parmak izlerinden RDKit SubstructLibrary'yi yeniden
// kurar (add_trusted_smiles_and_pattern_fp ≈45 sn; eski get_mol yolu ≈17 dk idi). Parça parça kurulur:
// biten kısımda alt yapı araması hemen çalışır. Benzerlik (Morgan) paket yüklenir yüklenmez hazırdır.
const xlState = { started: false, done: 0, total: 0, ready: false, error: null };
let XL = null; // { lib, cids, morgan, N, MB }
let xlBuild = null;
function xlIndex() {
  if (!xlBuild) {
    xlState.started = true;
    xlState.error = null;
    xlBuild = (async () => {
      const RD = await rdkit();
      const meta = await xlMeta();
      xlState.total = meta.total;
      const fp = await xlFp();
      if (fp.N !== meta.total) throw new Error(`xl-fp satır sayısı uyuşmuyor (${fp.N} ≠ ${meta.total})`);
      const lib = new RD.SubstructLibrary();
      // Benzerlik Morgan parmak izleriyle hemen; alt yapı lib doldukça (büyüyen lib sorgulanabilir)
      XL = { lib, cids: fp.cids, morgan: fp.morgan, N: fp.N, MB: fp.MB };
      const CHUNK = 50000;
      for (let i = 0; i < meta.shards; i++) {
        const shard = await xlShard(i);
        const base = i * meta.shard;
        for (let j = 0; j < shard.length; j++) {
          const row = base + j;
          const pfp = fp.patBuf.subarray(fp.patOff[row], fp.patOff[row + 1]);
          try {
            lib.add_trusted_smiles_and_pattern_fp(shard[j][1], pfp);
          } catch {
            try {
              lib.add_trusted_smiles_and_pattern_fp('C', pfp); // hizayı koru (neredeyse hiç olmaz)
            } catch {
              /* yok */
            }
          }
          if ((row + 1) % CHUNK === 0) {
            xlState.done = row + 1;
            await new Promise((r) => setTimeout(r, 0)); // iş parçacığı başka iletileri işleyebilsin
          }
        }
      }
      // Desen parmak izleri artık lib içinde; büyük ham tamponu bırak (Morgan/CID'leri kopar)
      XL.morgan = fp.morgan.slice();
      XL.cids = fp.cids.slice();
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
  async receptorPdbqt({ pdbText, excludeLigand, keepMetals }) {
    // Reseptör: gerçek koordinatlar korunur (protein); su ve seçili ligand atılır
    return self.M3D.DockPrep.receptorPDBQT(pdbText, { excludeLigand: excludeLigand || null, keepMetals: keepMetals !== false });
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
    const r = Core.substructure(RD, await libraryIndex(), query, { max });
    if (XL && XL.lib && XL.lib.size()) {
      const x = Core.xlSubstructure(RD, XL.lib, XL.cids, query, { max });
      r.total += x.total;
      r.hits = r.hits.concat(x.hits);
      r.more = !!r.more || x.more || r.hits.length > max;
      r.hits = r.hits.slice(0, max);
      r.xlTotal = x.total;
    }
    return { ...r, xl: { ...xlState } };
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
    const r = Core.similar(RD, await libraryIndex(), input, { top, min });
    if (XL && XL.morgan) {
      const x = Core.xlSimilar(RD, { morgan: XL.morgan, MB: XL.MB, N: XL.N, cids: XL.cids }, input, { top, min });
      r.total += x.total;
      r.hits = r.hits
        .concat(x.hits)
        .sort((a, b) => b.score - a.score)
        .slice(0, top);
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
