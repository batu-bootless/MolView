/*
 * Genişletilmiş kütüphane (~3 milyon molekül): önceden hesaplanmış İKİLİ arama dizini.
 *
 *   data/pack/xl.pak      dizin: sınıflar ve gruplar (satır aralıkları)
 *   data/pack/xl-idx.pak  önceden hesaplanmış ikili dizin (adlar + normalize arama + sıralama + CID)
 *   data/pack/xl-s{i}.pak SMILES — arayüzde tutulmaz; kimya iş parçacığı gerektiğinde okur
 *
 * Açılışta artık 3M ad JSON olarak AYRIŞTIRILMAZ ve NORMALLEŞTİRİLMEZ (eski yol ≈7 sn, ≈1,5 GB).
 * Tüm bu iş derleme zamanında (tools/build_xl_index.js) bir kez yapılır; burada yalnızca gzip açılır
 * ve tipli-dizi görünümleri kurulur. Kütüphane açılır açılmaz gezilebilir VE aranabilir.
 *
 * İçerik (kap, gzip açıldıktan sonra): [4B 'XLI1'][4B başlık uzunluğu][başlık JSON][gövde]
 *   cids Int32[n] · dispOff/dispBuf (Türkçe ad) · enOff/enBuf (İngilizce ad, farklıysa)
 *   normOff/normBuf (normalize arama metni: trNorm (+0x01 enNorm) +0x00) · order Int32[n] (trNorm'a göre)
 *   orderEn Int32[m] (enNorm farklı satırlar enNorm'a göre) · freq[256] (en nadir çapa baytı için)
 *
 *   const X = await M3D.XLData.load({ readPack, readBytes, normalizeKey, english })
 *   X.total · X.groups[{ cat, title, titleEn, sec, secEn, start, end }]
 *   X.rowOf(cid) → satır | -1     X.cid(row)     X.name(row)     X.display(row)
 *   X.findName(normKey) → satır | -1
 *   X.scan(normKey, limit, { count, contains }) → { starts, contains, nStarts, nContains, capped }
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const SHIFT = 8388608; // 2^23 — CID·2^23 + satır, Float64 içinde kesin (CID < 2^28, satır < 2^23)
  const SECTION_MIN = 6; // bu kadar ya da daha çok grubu olan sınıflar tek başlık altında toplanır
  const CONTAINS_CAP = 2000; // geniş alt dizge sorgularında taramayı sınırlar (çok hızlı kalsın)
  const SEPF = 0x01; // trNorm | enNorm ayracı
  const SEPR = 0x00; // kayıt ayracı

  async function load({ readPack, readBytes, normalizeKey, english = false, onProgress = null }) {
    const meta = await readPack('xl');
    if (!meta || meta.v !== 3 || !Array.isArray(meta.groups) || !Array.isArray(meta.classes)) return null;
    const N = meta.total;
    if (N >= SHIFT) throw new Error('Genişletilmiş kütüphane çok büyük.');
    if (onProgress) onProgress(0, N);

    // --- İkili dizini oku ve görünümleri kur ---
    // xl-idx.pak: bildirim (parça sayısı/ham uzunluk). Gövde xl-idx{i}.pak parçalarında (GitHub 100 MB sınırı).
    const man = await readPack('xl-idx');
    if (!man || !man.chunks || !man.rawLen) throw new Error('xl-idx bildirimi okunamadı');
    let raw = new Uint8Array(man.rawLen);
    let at = 0;
    for (let i = 0; i < man.chunks; i++) {
      const piece = await readBytes(`xl-idx${i}`);
      if (!(piece instanceof Uint8Array)) throw new Error(`xl-idx${i} okunamadı`);
      raw.set(piece, at);
      at += piece.length;
      if (onProgress) onProgress(Math.floor((N * (i + 1)) / man.chunks), N);
    }
    if (at !== man.rawLen) throw new Error(`xl-idx eksik (${at}/${man.rawLen})`);
    const ab = raw.buffer;
    const b0 = raw.byteOffset; // 0 (yeni ayrılmış tampon) → tipli-dizi hizalaması hazır
    if (raw[0] !== 0x58 || raw[1] !== 0x4c || raw[2] !== 0x49 || raw[3] !== 0x31) throw new Error('xl-idx sihri hatalı'); // 'XLI1'
    const hlen = new DataView(ab, b0 + 4, 4).getUint32(0, true);
    const hdr = JSON.parse(new TextDecoder().decode(raw.subarray(8, 8 + hlen)));
    if (hdr.n !== N) throw new Error(`xl-idx satır sayısı uyuşmuyor (${hdr.n} ≠ ${N})`);
    const base = b0 + 8 + hlen; // 8'e hizalı (derleme aracı başlığı ve bölümleri doldurur)
    const sec = hdr.sec;
    const typed = (name, Ctor) => new Ctor(ab, base + sec[name][0], sec[name][1] / Ctor.BYTES_PER_ELEMENT);
    const u8 = (name) => new Uint8Array(ab, base + sec[name][0], sec[name][1]);
    const cids = typed('cids', Int32Array);
    const dispOff = typed('dispOff', Uint32Array);
    const dispBuf = u8('dispBuf');
    const enOff = typed('enOff', Uint32Array);
    const enBuf = u8('enBuf');
    const normOff = typed('normOff', Uint32Array);
    const normBuf = u8('normBuf');
    const order = typed('order', Int32Array);
    const orderEn = typed('orderEn', Int32Array);
    const M = orderEn.length;
    const FREQ = hdr.freq || new Array(256).fill(1);
    if (onProgress) onProgress(N, N);

    // CID → satır: (CID·2^23 + satır) sıralanır, ikili aramayla bulunur
    const byCid = new Float64Array(N);
    for (let i = 0; i < N; i++) byCid[i] = cids[i] * SHIFT + i;
    byCid.sort();

    // Gruplar (satır aralıkları); çok parçalı sınıflar bir bölüm başlığı altında
    const nParts = new Map();
    for (const g of meta.groups) nParts.set(g.k, (nParts.get(g.k) || 0) + 1);
    const seenG = new Map();
    const groups = [];
    let start = 0;
    for (const g of meta.groups) {
      const c = meta.classes[g.k];
      const i = (seenG.get(g.k) || 0) + 1;
      seenG.set(g.k, i);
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

    const dec = new TextDecoder();
    // Bir satırın normalize tr/en biçimi (normBuf dilimini çözer)
    const trNorm = (row) => {
      let s = normOff[row];
      let e = s;
      while (normBuf[e] !== SEPF && normBuf[e] !== SEPR) e++;
      return dec.decode(normBuf.subarray(s, e));
    };
    const enNorm = (row) => {
      let s = normOff[row];
      while (normBuf[s] !== SEPF && normBuf[s] !== SEPR) s++;
      if (normBuf[s] !== SEPF) return ''; // ayrı en yok
      s++;
      let e = s;
      while (normBuf[e] !== SEPR) e++;
      return dec.decode(normBuf.subarray(s, e));
    };
    // order/orderEn üzerinde alt sınır (ilk key(ord[i]) >= q konumu)
    const lb = (ord, key, q) => {
      let lo = 0;
      let hi = ord.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (key(ord[mid]) < q) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    };
    const nextKey = (q) => q.slice(0, -1) + String.fromCharCode(q.charCodeAt(q.length - 1) + 1);

    const X = {
      total: N,
      groups,
      get indexed() {
        return N;
      },
      get searchReady() {
        return true;
      },
      cid: (row) => cids[row],
      name: (row) => dec.decode(dispBuf.subarray(dispOff[row], dispOff[row + 1])),
      display(row) {
        return english && enOff[row + 1] > enOff[row]
          ? dec.decode(enBuf.subarray(enOff[row], enOff[row + 1]))
          : X.name(row);
      },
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
      // Tam normalize ad eşleşmesi (önce Türkçe, sonra İngilizce)
      findName(q) {
        if (!q) return -1;
        let lo = lb(order, trNorm, q);
        if (lo < N && trNorm(order[lo]) === q) return order[lo];
        lo = lb(orderEn, enNorm, q);
        if (lo < M && enNorm(orderEn[lo]) === q) return orderEn[lo];
        return -1;
      },
      /**
       * Süzgeç: başı eşleşenler (ön ek, ikili aramayla) ve içinde geçenler (alt dizge, normBuf taraması).
       * count:false → listeler dolunca durur (öneriler için hızlı). contains:false → yalnızca ön ek.
       * Geniş alt dizge sorguları CONTAINS_CAP ile sınırlanır (capped=true).
       */
      scan(q, limit = 300, { count = true, contains = true } = {}) {
        q = String(q);
        if (!q) return { starts: [], contains: [], nStarts: 0, nContains: 0, capped: false };
        const starts = [];
        const cont = [];
        const seen = new Uint8Array(N);
        const hi = nextKey(q);
        // Ön ek: order (tr) + orderEn (en) aralıkları; satır kümesi seen ile tekilleştirilir
        const loT = lb(order, trNorm, q);
        const upT = lb(order, trNorm, hi);
        const loE = lb(orderEn, enNorm, q);
        const upE = lb(orderEn, enNorm, hi);
        let nStarts = 0;
        for (let i = loT; i < upT && (count || starts.length < limit); i++) {
          const r = order[i];
          if (!seen[r]) {
            seen[r] = 1;
            nStarts++;
            if (starts.length < limit) starts.push(r);
          }
        }
        for (let i = loE; i < upE && (count || starts.length < limit); i++) {
          const r = orderEn[i];
          if (!seen[r]) {
            seen[r] = 1;
            nStarts++;
            if (starts.length < limit) starts.push(r);
          }
        }
        // İçinde geçen: iğnenin en nadir baytını çapa seç, yerel indexOf ile tara, çevresini doğrula
        let nContains = 0;
        let capped = false;
        if (contains) {
          const needle = new TextEncoder().encode(q);
          const nlen = needle.length;
          const last = normBuf.length - nlen;
          let ai = 0;
          for (let i = 1; i < nlen; i++) if (FREQ[needle[i]] < FREQ[needle[ai]]) ai = i;
          const anchor = needle[ai];
          let row = 0;
          let from = normBuf.indexOf(anchor, ai);
          while (from >= 0) {
            if (nContains >= CONTAINS_CAP || (!count && cont.length >= limit)) {
              capped = nContains >= CONTAINS_CAP;
              break;
            }
            const pos = from - ai;
            if (pos >= 0 && pos <= last) {
              let k = 0;
              for (; k < nlen; k++) if (normBuf[pos + k] !== needle[k]) break;
              if (k === nlen) {
                while (row + 1 < N && normOff[row + 1] <= pos) row++;
                if (!seen[row]) {
                  seen[row] = 1;
                  nContains++;
                  if (cont.length < limit) cont.push(row);
                }
              }
            }
            from = normBuf.indexOf(anchor, from + 1);
          }
        }
        return { starts, contains: cont, nStarts, nContains, capped };
      },
    };
    return X;
  }

  M3D.XLData = { load };
})(typeof window !== 'undefined' ? window : globalThis);
