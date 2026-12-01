/*
 * Güvenlik ve mevzuat verisi (data/pack/safety*.pak) + Türkçe H/P metinleri (data/rules/hp-tr.json)
 * + depolama uyumluluğu kuralları (data/rules/reactivity.json).
 *
 * Veri yalnızca kütüphanedeki moleküller için vardır; CID → satır ikili aramayla bulunur, parçalar
 * ihtiyaç oldukça okunur. Kayıt alanları (hepsi isteğe bağlı):
 *   pic [GHS kodları] · sig 'D'|'W' · h [H/EUH kodları] · p [P kodları] · clp 1 (uyumlaştırılmış)
 *   svhc {ec,reason,date} · rest 1 (Ek XVII) · reg EC no · un sayı · dot sınıf · flash °C
 *   react [grup adları] · store metin
 *
 *   const S = await M3D.SafetyData.load({ readPack, fetchJSON })
 *   await S.get(cid) → kayıt | null      S.has(cid)
 *   S.hText(code) · S.pText(code)        S.signal('D') → 'Tehlike'
 *   S.classesOf(kayıt) → [sınıf id]      S.incompat(idA, idB) → {severity, reason} | null
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  async function load({ readPack, fetchJSON }) {
    const meta = await readPack('safety');
    if (!meta || meta.v !== 1 || !Array.isArray(meta.cids)) return null;
    const cids = Int32Array.from(meta.cids);
    const [hp, react] = await Promise.all([fetchJSON('data/rules/hp-tr.json'), fetchJSON('data/rules/reactivity.json')]);
    const shards = new Map();

    function rowIndex(cid) {
      cid = Number(cid);
      let lo = 0;
      let hi = cids.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (cids[mid] < cid) lo = mid + 1;
        else if (cids[mid] > cid) hi = mid - 1;
        else return mid;
      }
      return -1;
    }
    function shardOf(i) {
      const s = Math.floor(i / meta.shard);
      if (!shards.has(s)) shards.set(s, readPack(`safety-${s}`));
      return shards.get(s).then((list) => list[i - s * meta.shard]);
    }

    const hText = (code) => hp.H[code] || hp.EUH[code] || null;
    // Birleşik P kodları (P301+P310…) sözlükte yoksa parçalarının metninden oluşturulur
    const pText = (code) => {
      if (hp.P[code]) return hp.P[code];
      const parts = code.replace(/\[.*?\]/g, '').split('+').map((c) => c.trim());
      const texts = parts.map((c) => hp.P[c]).filter(Boolean);
      return texts.length ? texts.join(' ') : null;
    };

    const byId = new Map(react.classes.map((c) => [c.id, c]));
    // GHS verisinden depolama sınıfları (SMARTS gerektirmez; veri olan moleküller için yeterli)
    function classesOf(row) {
      if (!row) return [];
      const out = new Set();
      const pics = new Set(row.pic || []);
      const hs = new Set(row.h || []);
      for (const c of react.classes) {
        if ((c.ghsPictogram || []).some((p) => pics.has(p))) out.add(c.id);
        else if ((c.h || []).some((h) => hs.has(h))) out.add(c.id);
        else if ((c.euh || []).some((e) => hs.has(e))) out.add(c.id);
      }
      // Reaktif grup adlarından kaba eşleme (CAMEO → kendi sınıflarımız)
      for (const g of row.react || []) {
        const n = g.toLowerCase();
        if (/\bacid/.test(n) && !/amino/.test(n)) out.add('acid');
        if (/\bbase|amine|hydroxide|caustic/.test(n)) out.add('base');
        if (/oxidi[sz]/.test(n)) out.add('ox');
        if (/water|water-react/.test(n)) out.add('watreact');
        if (/peroxide/.test(n)) out.add('perox');
        if (/cyanide|sulfide/.test(n)) out.add('cyanide');
      }
      return [...out];
    }
    const incompat = (a, b) => {
      for (const m of react.matrix) if ((m.a === a && m.b === b) || (m.a === b && m.b === a)) return m;
      return null;
    };

    return {
      total: meta.total,
      has: (cid) => rowIndex(cid) >= 0,
      async get(cid) {
        const i = rowIndex(cid);
        return i < 0 ? null : (await shardOf(i)) || null;
      },
      hText,
      pText,
      signal: (s) => (s === 'D' ? 'Tehlike' : s === 'W' ? 'Uyarı' : ''),
      classes: react.classes,
      className: (id) => (byId.get(id) ? byId.get(id).tr : id),
      classesOf,
      incompat,
      hpNote: hp.note,
    };
  }

  M3D.SafetyData = { load };
})(typeof window !== 'undefined' ? window : globalThis);
