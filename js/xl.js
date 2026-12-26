/*
 * Genişletilmiş kütüphane (27 milyon molekül) — arayüz tarafı.
 *
 * Veri belleğe yüklenmez: ada göre arama ve satır okuma ana süreçteki iş parçacığında, diskten yapılır
 * (electron/xl-db.js). Buradaki bütün okumalar bu yüzden eşzamansızdır; arayüz arama sırasında donmaz.
 * Görülen moleküllerin adları küçük bir önbellekte tutulur (peek).
 *
 *   const X = await M3D.XLData.load({ call, english })     call(işlem, bilgi) → Promise (window.desktop.xl)
 *   X.total · X.groups[{ cat, title, titleEn, sec, secEn, start, end }]
 *   Molekül kaydı: { row, cid, name (Türkçe), en, display (arayüz dilinde) }
 *   X.rows(a, b) · X.byRow([satır]) · X.byCid([cid]) · X.get(cid) · X.find(ad) · X.smiles(satır)
 *   X.search(metin, limit, { count, contains }) → { starts, contains, nStarts, nContains, capped }
 *   X.latest(metin, limit)                      → aynı; yenisi gelince eskisi null döner (süzgeç kutusu)
 *   X.peek(cid) → kayıt | null (önbellekten, hemen)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const SECTION_MIN = 6; // bu kadar ya da daha çok grubu olan sınıflar tek başlık altında toplanır
  const CACHE = 20000;

  function groupsOf(meta) {
    const nParts = new Map();
    for (const g of meta.groups) nParts.set(g.k, (nParts.get(g.k) || 0) + 1);
    const seen = new Map();
    let start = 0;
    return meta.groups.map((g) => {
      const c = meta.classes[g.k];
      const i = (seen.get(g.k) || 0) + 1;
      seen.set(g.k, i);
      const n = nParts.get(g.k);
      const nested = n >= SECTION_MIN;
      const out = {
        cat: c.c,
        title: g.r ? `${c.t} (${g.r})` : c.t,
        titleEn: n > 1 ? `${c.e} (${i}/${n})` : c.e,
        sec: nested ? c.t : null,
        secEn: nested ? c.e : null,
        start,
        end: start + g.n,
      };
      start += g.n;
      return out;
    });
  }

  async function load({ call, english = false }) {
    const meta = await call('meta');
    if (!meta || meta.v !== 4 || !Array.isArray(meta.groups)) return null;
    const cache = new Map();
    const rec = (a) => {
      if (!a) return null;
      const r = { row: a[0], cid: a[1], name: a[2], en: a[3], display: english ? a[3] : a[2] };
      if (cache.size >= CACHE) for (const k of cache.keys()) { cache.delete(k); if (cache.size < CACHE * 0.9) break; }
      cache.set(r.cid, r);
      return r;
    };
    const results = (r) => ({ ...r, starts: r.starts.map(rec), contains: r.contains.map(rec) });

    // Süzgeç: aynı anda tek arama; beklerken yazılanlardan yalnız sonuncusu çalışır
    let busy = false;
    let seq = 0;
    let waiting = null;
    async function latest(q, limit) {
      const my = ++seq;
      if (busy) {
        if (waiting) waiting(false);
        if (!(await new Promise((r) => { waiting = r; }))) return null;
      }
      busy = true;
      try {
        const out = results(await call('search', { q, limit, count: true, contains: true }));
        return my === seq ? out : null; // arama sürerken yenisi yazıldıysa sonucu atla
      } finally {
        busy = false;
        const w = waiting;
        waiting = null;
        if (w) w(true);
      }
    }

    const X = {
      total: meta.total,
      groups: groupsOf(meta),
      rows: async (from, to) => (await call('rows', { from, to })).map(rec),
      byRow: async (rows) => (rows.length ? (await call('byRow', { rows })).map(rec) : []),
      byCid: async (cids) => (cids.length ? (await call('byCid', { cids: cids.map(Number) })).map(rec) : []),
      get: async (cid) => cache.get(Number(cid)) || (await X.byCid([cid]))[0],
      find: async (q) => (q ? rec(await call('find', { q })) : null),
      search: async (q, limit = 300, { count = true, contains = true } = {}) => results(await call('search', { q, limit, count, contains })),
      latest,
      smiles: (row) => call('smiles', { row }),
      locate: (smiles) => call('locate', { smiles }),
      // Yapı taraması: başlat → sonuçları parça parça al → durdur (electron/xl-scan.js)
      scanStart: (spec) => call('scanStart', spec),
      scanNext: (id, max) => call('scanNext', { id, max }),
      scanStop: (id) => call('scanStop', { id }),
      peek: (cid) => cache.get(Number(cid)) || null,
    };
    return X;
  }

  M3D.XLData = { load };
})(typeof window !== 'undefined' ? window : globalThis);
