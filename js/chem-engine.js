/*
 * Kimya motoru (arayüz tarafı): js/chem-worker.js iş parçacığına söz (Promise) tabanlı erişim.
 *
 *   ChemEngine.to3D(smiles|molblock, title)   → { molblock, energy, conformers, ms }
 *   ChemEngine.minimize3D(molblock)            → { coords, energy, energy0 } (koordinatı koruyan MMFF94s+)
 *   ChemEngine.conformers(molblock, count)     → { coords: [[[x,y,z]…]…] } (konformer araması başlangıçları)
 *   ChemEngine.stereoLabels(molblock)          → { atoms:[{i,label}], bonds:[{a,b,label}] } (CIP)
 *   ChemEngine.depict2D(smiles|molblock)       → 2B mol dosyası
 *   ChemEngine.descriptors(smiles|molblock)    → { mw, logP, tpsa, hbd, hba, ... }
 *   ChemEngine.predict(smiles|molblock)        → { aquatic, bioaccum, genotox, admet, logS } (in silico tahmin)
 *   ChemEngine.admetFacts(input, pH)           → ADMET ekranının girdisi (tanımlayıcı, uyarı, pKa)
 *   ChemEngine.substructure(query, max)        → { total, hits: [{ key }] }
 *   ChemEngine.similar(smiles|molblock, opts)  → { total, hits: [{ key, score }] }
 *   ChemEngine.matchAtoms(molblock, query)     → { matches, atoms: [atom sırası] }
 *   ChemEngine.identify(smiles|molblock)       → kütüphane anahtarı ya da null
 *   ChemEngine.mcsMap(molblockA, molblockB)    → { atoms, a: [sıra], b: [[sıra], …] } (çakıştırma)
 *   ChemEngine.sarPrepare([{key,input}])       → { items: [{ key, smiles, scaffold, frags: [{core, r, n}] }] } (SAR)
 *   ChemEngine.verifySub(sorgu, [SMILES])      → kesin eşleşenlerin sıraları (genişletilmiş kütüphane adayları)
 *   ChemEngine.scoreSim(smiles, [SMILES])      → aday başına Tanimoto benzerliği
 *
 * İş parçacığı ilk çağrıda oluşur. Yanıt vermezse (ör. çok büyük bir molekül) sonlandırılıp
 * yeniden başlatılır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const TIMEOUT = { admetFacts: 60000, sarPrepare: 180000, to3D: 60000, conformers: 60000, minimize3D: 60000, stereoLabels: 30000, substructure: 90000, similar: 90000, propSearch: 120000, identify: 120000, verifySub: 120000, scoreSim: 120000, profileBatch: 120000, warm: 90000, ligandPdbqt: 60000, receptorPdbqt: 60000, prepareReceptor: 60000, inspectReceptor: 30000, prepareLigand: 90000, findPockets: 60000 };
  let worker = null;
  let seq = 0;
  const pending = new Map();

  function available() {
    return typeof Worker !== 'undefined' && typeof location !== 'undefined' && /^(molview|https?):$/.test(location.protocol);
  }

  function failAll(message) {
    for (const p of pending.values()) {
      clearTimeout(p.timer);
      p.reject(new Error(message));
    }
    pending.clear();
  }

  function restart(message) {
    if (worker) worker.terminate();
    worker = null;
    failAll(message);
  }

  function getWorker() {
    if (worker) return worker;
    worker = new Worker('js/chem-worker.js');
    worker.onmessage = (e) => {
      const { id, result, error } = e.data || {};
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      clearTimeout(p.timer);
      if (error) p.reject(new Error(error));
      else p.resolve(result);
    };
    worker.onerror = (e) => {
      e.preventDefault();
      restart(`Kimya motoru başlatılamadı${e.message ? `: ${e.message}` : '.'}`);
    };
    return worker;
  }

  function call(op, args) {
    if (!available()) return Promise.reject(new Error('Kimya motoru bu ortamda kullanılamıyor.'));
    const w = getWorker();
    const id = ++seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!pending.has(id)) return;
        restart('Kimya motoru zamanında yanıt vermedi; işlem iptal edildi.');
      }, TIMEOUT[op] || 30000);
      pending.set(id, { resolve, reject, timer });
      w.postMessage({ id, op, args });
    });
  }

  M3D.ChemEngine = {
    available,
    warm: (index = false) => call('warm', { index }),
    to3D: (input, title) => call('to3D', { input, title }),
    conformers: (molblock, count = 40) => call('conformers', { molblock, count }),
    minimize3D: (molblock, maxIts = 4000) => call('minimize3D', { molblock, maxIts }),
    stereoLabels: (molblock) => call('stereoLabels', { molblock }),
    depict2D: (input) => call('depict2D', { input }),
    descriptors: (input) => call('descriptors', { input }),
    predict: (input) => call('predict', { input }),
    admetFacts: (input, ph = 7.4) => call('admetFacts', { input, ph }),
    substructure: (query, max = 300) => call('substructure', { query, max }),
    similar: (input, { top = 20, min = 0.3 } = {}) => call('similar', { input, top, min }),
    propSearch: (crit, { sub = '', max = 20 } = {}) => call('propSearch', { crit, sub, max }),
    matchAtoms: (molblock, query) => call('matchAtoms', { molblock, query }),
    identify: (input) => call('identify', { input }),
    canonical: (input) => call('canonical', { input }),
    verifySub: (query, list) => call('verifySub', { query, list }),
    scoreSim: (input, list) => call('scoreSim', { input, list }),
    profileBatch: (items) => call('profileBatch', { items }),
    sarPrepare: (items, opts = {}) => call('sarPrepare', { items, opts }),
    mcsMap: (a, b) => call('mcsMap', { a, b }),
    ligandPdbqt: (input, title) => call('ligandPdbqt', { input, title }),
    receptorPdbqt: (pdbText, opts = {}) => call('receptorPdbqt', { pdbText, ...opts }),
    prepareLigand: (input, opts = {}) => call('prepareLigand', { input, ...opts }),
    findPockets: (atoms, opts = {}) => call('findPockets', { atoms, opts }),
    inspectReceptor: (pdbText) => call('inspectReceptor', { pdbText }),
    prepareReceptor: (pdbText, opts = {}) => call('prepareReceptor', { pdbText, opts }),
  };
})(typeof window !== 'undefined' ? window : globalThis);
