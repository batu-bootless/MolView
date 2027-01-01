/*
 * Bileşik kaydının ilaç ve spektral bölümlerini getirir (masaüstünde ana süreç + önbellek üzerinden,
 * başka ortamda doğrudan) ve js/facts.js ile çözümler.
 *
 *   FactsNet.load(cid, 'drug'|'spectra', { refresh }) → { data, fromCache, fetchedAt, warning, offline }
 *   FactsNet.imageURL(url) → tarayıcıda gösterilebilir adres (blob:); aynı adres için bir kez indirilir
 *   FactsNet.imageBytes(url) → { bytes, mime } (dosyaya kaydetmek için)
 *   FactsNet.findCid({ cid, inchikey, smiles, name }) → no | null
 *   FactsNet.clear() · FactsNet.size() · FactsNet.setBase(url) (testler)
 *
 * Görseller telifli olabilir: yalnız istek üzerine indirilir, kullanıcının kendi önbelleğinde tutulur,
 * uygulamayla dağıtılmaz. Kayıt metinleri düz metindir (js/facts.js süzer).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const F = () => M3D.Facts || (typeof require === 'function' ? require('./facts.js') : null);

  let BASE = 'https://pubchem.ncbi.nlm.nih.gov';
  const HEADINGS = { drug: 'Drug and Medication Information', spectra: 'Spectral Information' };
  const desk = () => (root.desktop && root.desktop.facts ? root.desktop.facts : null);
  const urls = new Map();          // görsel adresi → blob adresi
  const pending = new Map();       // aynı anda iki kez indirilmesin

  function setBase(url) { BASE = String(url || '').replace(/\/$/, '') || BASE; }

  /** Bölümü getirir ve çözümler. */
  async function load(cid, kind, opts = {}) {
    const heading = HEADINGS[kind];
    if (!heading) throw new Error('Bilinmeyen bölüm.');
    const n = Number(cid);
    if (!Number.isFinite(n) || n <= 0) throw new Error('Geçersiz bileşik numarası.');
    let res;
    const d = desk();
    if (d) {
      res = await d.get(n, kind, !!opts.refresh);
    } else {
      const url = `${BASE}/rest/pug_view/data/compound/${n}/JSON?heading=${encodeURIComponent(heading)}`;
      const r = await fetch(url, { headers: { accept: 'application/json' } });
      if (!r.ok) throw new Error(r.status === 404 ? 'Bu bileşik için kayıt yok.' : `Kaynak yanıt vermedi (${r.status}).`);
      res = { json: await r.json(), fromCache: false, fetchedAt: Date.now() };
    }
    if (res && res.json && res.json.Fault) throw new Error('Bu bileşik için kayıt yok.');
    const facts = F();
    const data = kind === 'drug' ? facts.drug(res.json) : facts.spectra(res.json);
    return { data, fromCache: !!res.fromCache, fetchedAt: res.fetchedAt || Date.now(), warning: res.warning || null, offline: !!res.offline };
  }

  async function imageBytes(url) {
    const u = String(url || '');
    const d = desk();
    if (d) {
      const r = await d.image(u);
      return { bytes: r.bytes instanceof Uint8Array ? r.bytes : new Uint8Array(r.bytes || []), mime: r.mime || 'image/png' };
    }
    const r = await fetch(u);
    if (!r.ok) throw new Error(`Görsel alınamadı (${r.status}).`);
    const buf = new Uint8Array(await r.arrayBuffer());
    return { bytes: buf, mime: (r.headers.get('content-type') || 'image/png').split(';')[0].trim() };
  }

  /** Görseli indirir ve gösterilebilir bir adres verir (aynı adres için bir kez). */
  function imageURL(url) {
    const u = String(url || '');
    if (urls.has(u)) return Promise.resolve(urls.get(u));
    if (pending.has(u)) return pending.get(u);
    const job = imageBytes(u).then(({ bytes, mime }) => {
      const blob = new root.Blob([bytes], { type: mime });
      const made = root.URL.createObjectURL(blob);
      urls.set(u, made);
      pending.delete(u);
      return made;
    }).catch((e) => { pending.delete(u); throw e; });
    pending.set(u, job);
    return job;
  }

  /** Açık yapının kayıt numarası; yoksa InChIKey ya da SMILES ile aranır. */
  async function findCid({ cid, inchikey, smiles, name } = {}) {
    const n = Number(cid);
    if (Number.isFinite(n) && n > 0 && n < 200000000) return n;   // kütüphanenin kendi aralığı dışında
    const tries = [];
    if (inchikey) tries.push(`${BASE}/rest/pug/compound/inchikey/${encodeURIComponent(inchikey)}/cids/JSON`);
    if (smiles) tries.push(`${BASE}/rest/pug/compound/smiles/${encodeURIComponent(smiles)}/cids/JSON`);
    if (name) tries.push(`${BASE}/rest/pug/compound/name/${encodeURIComponent(name)}/cids/JSON`);
    for (const url of tries) {
      try {
        const r = await fetch(url, { headers: { accept: 'application/json' } });
        if (!r.ok) continue;
        const j = await r.json();
        const got = j && j.IdentifierList && j.IdentifierList.CID && j.IdentifierList.CID[0];
        if (Number.isFinite(Number(got)) && Number(got) > 0) return Number(got);
      } catch { /* sıradaki */ }
    }
    return null;
  }

  async function clear() {
    for (const u of urls.values()) { try { root.URL.revokeObjectURL(u); } catch { /* yoksay */ } }
    urls.clear();
    const d = desk();
    return d ? d.clear() : { removed: 0 };
  }
  async function size() {
    const d = desk();
    return d ? d.size() : { bytes: 0, count: 0, dir: null };
  }

  M3D.FactsNet = { load, imageURL, imageBytes, findCid, clear, size, setBase, base: () => BASE, _urls: urls };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.FactsNet;
})(typeof window !== 'undefined' ? window : globalThis);
