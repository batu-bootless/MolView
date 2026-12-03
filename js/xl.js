/*
 * Genişletilmiş kütüphane (~1 milyon molekül): bellek dostu, sütunlu yapı.
 *
 *   data/pack/xl.pak      dizin: sınıflar ve gruplar (satır aralıkları)
 *   data/pack/xl-n{i}.pak adlar: [[cid, tr, en|0], …]   — açılıştan sonra arka planda okunur
 *   data/pack/xl-s{i}.pak SMILES — arayüzde tutulmaz; kimya iş parçacığı gerektiğinde okur
 *
 * Her molekül için nesne üretilmez: CID'ler Int32Array'de, adlar düz dizilerde tutulur; CID → satır
 * ikili aramayla, ad → satır ilk kullanımda kurulan bir Map ile bulunur.
 *
 *   const X = await M3D.XLData.load({ readPack, normalizeKey, english })
 *   X.total · X.groups[{ cat, title, titleEn, sec, secEn, start, end }]
 *   X.rowOf(cid) → satır | -1     X.cid(row)     X.name(row)     X.display(row)
 *   X.findName(normKey) → satır | -1
 *   X.scan(normKey, limit) → { starts, contains, nStarts, nContains }
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const SHIFT = 8388608; // 2^23 — CID·2^23 + satır, Float64 içinde kesin (CID < 2^28, satır < 2^23 ≈ 8,3M)
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const SECTION_MIN = 6; // bu kadar ya da daha çok grubu olan sınıflar tek başlık altında toplanır

  async function load({ readPack, normalizeKey, english = false, onProgress = null, onIndex = null }) {
    const meta = await readPack('xl');
    if (!meta || meta.v !== 3 || !Array.isArray(meta.groups) || !Array.isArray(meta.classes)) return null;
    const N = meta.total;
    if (N >= SHIFT) throw new Error('Genişletilmiş kütüphane çok büyük.');
    if (onProgress) onProgress(0, N);
    const cids = new Int32Array(N);
    const tr = new Array(N);
    const en = english ? new Array(N) : null;

    // Parçalar önden birkaç tane birden indirilir (ağ gecikmesi), sırayla işlenir
    const AHEAD = 3;
    const pending = [];
    const fetchPart = (s) => (s < meta.shards ? readPack(`xl-n${s}`) : null);
    for (let s = 0; s < Math.min(AHEAD, meta.shards); s++) pending.push(fetchPart(s));
    let row = 0;
    for (let s = 0; s < meta.shards; s++) {
      const part = await pending.shift();
      if (s + AHEAD < meta.shards) pending.push(fetchPart(s + AHEAD));
      if (!Array.isArray(part)) throw new Error(`xl-n${s} okunamadı`);
      for (let j = 0; j < part.length; j++, row++) {
        const p = part[j];
        cids[row] = p[0];
        tr[row] = p[1];
        if (en) en[row] = p[2] || p[1];
        if ((j & 8191) === 8191) await tick();
      }
      if (onProgress) onProgress(row, N);
    }
    if (row !== N) throw new Error(`Genişletilmiş kütüphane eksik (${row}/${N}).`);

    // CID → satır: (CID·2^21 + satır) değerleri sıralanır, ikili aramayla bulunur
    const byCid = new Float64Array(N);
    for (let i = 0; i < N; i++) byCid[i] = cids[i] * SHIFT + i;
    byCid.sort();
    await tick();

    // Gruplar (satır aralıkları); çok parçalı sınıflar bir bölüm başlığı altında
    const nParts = new Map();
    for (const g of meta.groups) nParts.set(g.k, (nParts.get(g.k) || 0) + 1);
    const seen = new Map();
    const groups = [];
    let start = 0;
    for (const g of meta.groups) {
      const c = meta.classes[g.k];
      const i = (seen.get(g.k) || 0) + 1;
      seen.set(g.k, i);
      const n = nParts.get(g.k);
      const nested = n >= SECTION_MIN;
      groups.push({
        cat: c.c,
        title: g.r ? `${c.t} (${g.r})` : c.t,
        titleEn: n > 1 ? `${c.e} (${i}/${n})` : c.e,
        sec: nested ? c.t : null,
        secEn: nested ? c.e : null,
        start,
        end: start + g.n,
      });
      start += g.n;
    }

    // Arama dizini (normalize edilmiş adlar) açılışı bloke etmesin diye arka planda, parça parça kurulur.
    // Kütüphanenin tamamı (ad/CID/yapı) hemen gezilebilir ve açılabilir; ada göre arama dizin doldukça
    // kapsamlı hâle gelir (dizin kurulurken yapılan arama, o ana kadar dizinlenmiş kısımda yapılır).
    const norm = new Array(N);
    const normEn = english ? new Array(N) : null;
    let indexed = 0; // dizini kurulmuş satır sayısı
    let names = null; // normalize ad → satır (ilk aramada kurulur)
    let namesAt = -1; // names Map'inin kurulduğu andaki indexed değeri

    const X = {
      total: N,
      groups,
      get indexed() {
        return indexed;
      },
      get searchReady() {
        return indexed >= N;
      },
      cid: (row) => cids[row],
      name: (row) => tr[row],
      display: (row) => (en ? en[row] : tr[row]),
      rowOf(cid) {
        cid = Number(cid);
        let lo = 0;
        let hi = N - 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          const c = Math.floor(byCid[mid] / SHIFT);
          if (c < cid) lo = mid + 1;
          else if (c > cid) hi = mid - 1;
          else return byCid[mid] - c * SHIFT;
        }
        return -1;
      },
      has: (cid) => X.rowOf(cid) >= 0,
      findName(n) {
        if (!names || namesAt !== indexed) {
          names = new Map();
          for (let i = 0; i < indexed; i++) if (!names.has(norm[i])) names.set(norm[i], i);
          if (normEn) for (let i = 0; i < indexed; i++) if (!names.has(normEn[i])) names.set(normEn[i], i);
          namesAt = indexed;
        }
        const r = names.get(n);
        return r === undefined ? -1 : r;
      },
      /**
       * Süzgeç: başı eşleşenler ve içinde geçenler (en çok `limit` satır), toplam sayılarla.
       * count: false → listeler dolunca durur (öneriler için hızlı); contains: false → yalnızca baştan eşleşme.
       * Dizin henüz kurulmadıysa yalnızca dizinlenmiş satırlarda arar.
       */
      scan(n, limit = 300, { count = true, contains: wantContains = true } = {}) {
        const starts = [];
        const contains = [];
        let nStarts = 0;
        let nContains = 0;
        for (let i = 0; i < indexed; i++) {
          if (!count && starts.length >= limit && (!wantContains || contains.length >= limit)) break;
          let k = norm[i].indexOf(n);
          if (normEn && k !== 0) {
            const k2 = normEn[i].indexOf(n);
            if (k2 === 0 || (k < 0 && k2 > 0)) k = k2;
          }
          if (k === 0) {
            if (nStarts++ < limit) starts.push(i);
          } else if (k > 0 && wantContains) {
            if (nContains++ < limit) contains.push(i);
          }
        }
        return { starts, contains, nStarts, nContains };
      },
      // Arama dizinini arka planda kurar; onIndex(done, total) ile ilerleme bildirir.
      async buildIndex(onIndex) {
        for (let i = indexed; i < N; i++) {
          const nk = normalizeKey(tr[i]);
          norm[i] = nk;
          if (normEn) normEn[i] = en[i] === tr[i] ? nk : normalizeKey(en[i]);
          if ((i & 16383) === 16383) {
            indexed = i + 1;
            if (onIndex) onIndex(indexed, N);
            await tick();
          }
        }
        indexed = N;
        names = null; // tam dizinle yeniden kurulsun
        namesAt = -1;
        if (onIndex) onIndex(N, N);
      },
    };
    // Dizini arka planda kurmaya başla (await edilmez: kütüphane hemen döner).
    X.buildIndex(onIndex);
    return X;
  }

  M3D.XLData = { load };
})(typeof window !== 'undefined' ? window : globalThis);
