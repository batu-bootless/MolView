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
 * v2 — Türkçe çekirdek + İngilizce ek: İngilizce bölümler (enOff/enBuf/orderEn) kabın SONUNDA.
 * Türkçe arayüzde (english=false) açılışta yalnızca Türkçe çekirdeği kapsayan parçalar açılır
 * (≈yarı veri); İngilizce ek arka planda, açılışı bloklamadan yüklenir. normBuf hem tr hem en
 * normalize metnini taşıdığından ALT DİZGE araması İngilizce adlarda da açılışta çalışır; yalnızca
 * İngilizce tam/ön-ek eşleşmesi (orderEn) ve İngilizce GÖRÜNEN ad (enBuf) ek yüklenene dek ertelenir.
 * english=true ise (İngilizce arayüz) İngilizce ek de açılışta yüklenir.
 *
 * İçerik (kap, gzip açıldıktan sonra): [4B 'XLI1'][4B başlık uzunluğu][başlık JSON][gövde]
 *   cids Int32[n] · dispOff/dispBuf (Türkçe ad) · normOff/normBuf (normalize arama metni:
 *   trNorm (+0x01 enNorm) +0x00) · order Int32[n] (trNorm'a göre) · [İngilizce ek:] enOff/enBuf
 *   (İngilizce ad, farklıysa) · orderEn Int32[m] (enNorm farklı satırlar enNorm'a göre)
 *   Başlık: { v, n, m, enFrom (İngilizce ekin gövde ofseti), freq[256], sec }
 *
 *   const X = await M3D.XLData.load({ readPack, readBytes, normalizeKey, english, onEnReady })
 *   X.total · X.groups[{ cat, title, titleEn, sec, secEn, start, end }] · X.enReady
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

  async function load({ readPack, readBytes, normalizeKey, english = false, onProgress = null, onEnReady = null }) {
    const meta = await readPack('xl');
    if (!meta || meta.v !== 3 || !Array.isArray(meta.groups) || !Array.isArray(meta.classes)) return null;
    const N = meta.total;
    if (N >= SHIFT) throw new Error('Genişletilmiş kütüphane çok büyük.');
    if (onProgress) onProgress(0, N);

    // --- İkili dizini oku ve görünümleri kur ---
    // xl-idx.pak: bildirim (parça sayısı/ham uzunluk). Gövde xl-idx{i}.pak parçalarında (GitHub 100 MB sınırı).
    const man = await readPack('xl-idx');
    if (!man || !man.chunks || !man.rawLen) throw new Error('xl-idx bildirimi okunamadı');
    const chunkSize = man.chunkSize || Math.ceil(man.rawLen / man.chunks);
    const raw = new Uint8Array(man.rawLen);
    const got = new Uint8Array(man.chunks);
    async function getChunk(i) {
      if (got[i]) return;
      const piece = await readBytes(`xl-idx${i}`);
      if (!(piece instanceof Uint8Array)) throw new Error(`xl-idx${i} okunamadı`);
      raw.set(piece, i * chunkSize);
      got[i] = 1;
    }

    // Başlık ilk parçada; önce onu oku ki hangi parçaların Türkçe çekirdeğe yettiğini bilelim.
    await getChunk(0);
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

    // Türkçe arayüzde İngilizce ek bölümler (sonda) açılışta ertelenir; İngilizce arayüzde hemen yüklenir.
    const canDefer = hdr.v >= 2 && typeof hdr.enFrom === 'number';
    const defer = canDefer && !english;
    const trEnd = canDefer ? base + hdr.enFrom : man.rawLen; // raw içinde Türkçe çekirdeğin bittiği bayt
    const trChunks = Math.min(man.chunks, Math.max(1, Math.ceil(trEnd / chunkSize)));
    for (let i = 1; i < trChunks; i++) {
      await getChunk(i);
      if (onProgress) onProgress(Math.floor((N * i) / trChunks), N);
    }
    if (onProgress) onProgress(N, N);

    // --- Türkçe çekirdek görünümleri ---
    const cids = typed('cids', Int32Array);
    const dispOff = typed('dispOff', Uint32Array);
    const dispBuf = u8('dispBuf');
    const normOff = typed('normOff', Uint32Array);
    const normBuf = u8('normBuf');
    const order = typed('order', Int32Array);
    const FREQ = hdr.freq || new Array(256).fill(1);

    // --- İngilizce ek görünümleri (ertelenirse arka planda kurulur) ---
    let enReady = false;
    let enOff = null;
    let enBuf = null;
    let orderEn = null;
    let M = 0;
    function buildEn() {
      enOff = typed('enOff', Uint32Array);
      enBuf = u8('enBuf');
      orderEn = typed('orderEn', Int32Array);
      M = orderEn.length;
      enReady = true;
    }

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
    // Bir satırın normalize tr/en biçimi (normBuf dilimini çözer; normBuf açılışta tam yüklüdür)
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
      get enReady() {
        return enReady;
      },
      cid: (row) => cids[row],
      name: (row) => dec.decode(dispBuf.subarray(dispOff[row], dispOff[row + 1])),
      display(row) {
        return english && enReady && enOff[row + 1] > enOff[row]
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
      // Tam normalize ad eşleşmesi (önce Türkçe, sonra — hazırsa — İngilizce)
      findName(q) {
        if (!q) return -1;
        let lo = lb(order, trNorm, q);
        if (lo < N && trNorm(order[lo]) === q) return order[lo];
        if (enReady) {
          lo = lb(orderEn, enNorm, q);
          if (lo < M && enNorm(orderEn[lo]) === q) return orderEn[lo];
        }
        return -1;
      },
      /**
       * Süzgeç: başı eşleşenler (ön ek, ikili aramayla) ve içinde geçenler (alt dizge, normBuf taraması).
       * count:false → listeler dolunca durur (öneriler için hızlı). contains:false → yalnızca ön ek.
       * Geniş alt dizge sorguları CONTAINS_CAP ile sınırlanır (capped=true).
       * İngilizce ÖN EK yalnızca İngilizce ek hazırsa; İngilizce ALT DİZGE normBuf'tan açılışta da bulunur.
       */
      scan(q, limit = 300, { count = true, contains = true } = {}) {
        q = String(q);
        if (!q) return { starts: [], contains: [], nStarts: 0, nContains: 0, capped: false };
        const starts = [];
        const cont = [];
        const seen = new Uint8Array(N);
        const hi = nextKey(q);
        // Ön ek: order (tr) + (hazırsa) orderEn (en) aralıkları; satır kümesi seen ile tekilleştirilir
        const loT = lb(order, trNorm, q);
        const upT = lb(order, trNorm, hi);
        let nStarts = 0;
        for (let i = loT; i < upT && (count || starts.length < limit); i++) {
          const r = order[i];
          if (!seen[r]) {
            seen[r] = 1;
            nStarts++;
            if (starts.length < limit) starts.push(r);
          }
        }
        if (enReady) {
          const loE = lb(orderEn, enNorm, q);
          const upE = lb(orderEn, enNorm, hi);
          for (let i = loE; i < upE && (count || starts.length < limit); i++) {
            const r = orderEn[i];
            if (!seen[r]) {
              seen[r] = 1;
              nStarts++;
              if (starts.length < limit) starts.push(r);
            }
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

    if (defer) {
      // İngilizce ek: açılışı bloklamadan arka planda yükle, sonra görünümleri kur.
      (async () => {
        try {
          for (let i = trChunks; i < man.chunks; i++) await getChunk(i);
          buildEn();
          if (onEnReady) onEnReady();
        } catch (_e) {
          /* İngilizce ek yüklenemedi; Türkçe çekirdek ve alt dizge araması çalışmaya devam eder. */
        }
      })();
    } else {
      buildEn();
    }
    return X;
  }

  M3D.XLData = { load };
})(typeof window !== 'undefined' ? window : globalThis);
