/*
 * İngilizce kimyasal addan Türkçe ad (kurallı harf çevirisi) — uygulama ve veri araçları ortak kullanır.
 *
 *   Translit.translit(ad)   kural çevirisi: "2-chlorobenzoic acid" → "2-klorobenzoik asit"
 *   Translit.trName(en)     kütüphanede gösterilen Türkçe ad (özgün büyük/küçük harf korunur; kod adlar çevrilmez)
 *   Translit.trToken(söz)   tek sözcüğün çevirisi (arama dizini için)
 *   Translit.sortKey(ad)    alfabetik sıra anahtarı: baştaki konum numaraları ve önekler atlanır
 *
 * Genişletilmiş kütüphane yalnız İngilizce adı saklar; Türkçesi burada türetilir. Kurallar değişirse
 * arama dizinindeki sözcükler de değişir: npm run build:xl ile paket yeniden üretilmelidir.
 */
(function (root) {
  'use strict';

  /* ---------- Türkçe ad ---------- */
  const WORDS = {
    acid: 'asit', anhydride: 'anhidrit', chloride: 'klorür', bromide: 'bromür', iodide: 'iyodür',
    fluoride: 'florür', oxide: 'oksit', dioxide: 'dioksit', hydroxide: 'hidroksit', sulfide: 'sülfür',
    disulfide: 'disülfür', cyanide: 'siyanür', carbonate: 'karbonat', phosphate: 'fosfat', sulfate: 'sülfat',
    nitrate: 'nitrat', acetate: 'asetat', alcohol: 'alkol', ether: 'eter', ketone: 'keton', aldehyde: 'aldehit',
    amide: 'amit', glycol: 'glikol', sodium: 'sodyum', potassium: 'potasyum', calcium: 'kalsiyum',
    magnesium: 'magnezyum', lithium: 'lityum', citrate: 'sitrat', hydrochloride: 'hidroklorür',
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', and: 've',
    cis: 'cis', trans: 'trans', tert: 'tert', sec: 'sec', meso: 'meso', endo: 'endo', exo: 'exo',
    zinc: 'çinko', iron: 'demir', copper: 'bakır', silver: 'gümüş', gold: 'altın', aluminium: 'alüminyum',
    aluminum: 'alüminyum', manganese: 'mangan', barium: 'baryum', strontium: 'stronsiyum', tin: 'kalay',
    lead: 'kurşun', mercury: 'cıva', ammonium: 'amonyum', ferrous: 'demir(II)', ferric: 'demir(III)',
    cupric: 'bakır(II)', cuprous: 'bakır(I)', stannous: 'kalay(II)', sulfite: 'sülfit', bisulfite: 'bisülfit',
    metabisulfite: 'metabisülfit', nitrite: 'nitrit', chlorite: 'klorit', hypochlorite: 'hipoklorit',
    bicarbonate: 'bikarbonat', silicate: 'silikat', sulfate: 'sülfat', bisulfate: 'bisülfat',
    thiosulfate: 'tiyosülfat', peroxide: 'peroksit', hydrogen: 'hidrojen', ponceau: 'ponso',
    // protein adlarında sık geçen kelimeler
    chain: 'zinciri', subunit: 'alt birimi', domain: 'alanı', fragment: 'parçası', heavy: 'ağır', light: 'hafif',
    binding: 'bağlayıcı', human: 'insan', receptor: 'reseptörü', factor: 'faktörü', complex: 'kompleksi',
    inhibitor: 'inhibitörü', putative: 'olası', uncharacterized: 'tanımlanmamış', protein: 'protein',
    of: '', with: 've', from: '', the: '', in: '',
  };

  function translitPart(s) {
    let t = s
      .replace(/qui/g, 'ki').replace(/qu/g, 'ku')
      .replace(/sulf/g, 'sülf') // sülfat, sülfonik, sülfür
      .replace(/^but(?=[aeiy])/, 'büt') // bütan, büten, bütil, bütirik
      .replace(/^succ/, 'süks') // süksinik
      .replace(/iod(?=[aeiou])/g, 'i\u0001od') // iyodo-, triiyodo-
      .replace(/ph/g, 'f')
      .replace(/thi(?=[aeou])/g, 'ti\u0001')
      .replace(/cya/g, 'si\u0001a')
      .replace(/rrh|rh/g, 'r')
      .replace(/th/g, 't')
      .replace(/ch/g, 'k')
      .replace(/sh/g, 'ş')
      .replace(/ck/g, 'k')
      .replace(/cc(?=[eiy])/g, 'ks').replace(/cc/g, 'k')
      .replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k')
      .replace(/x/g, 'ks')
      .replace(/eu/g, 'ö')
      .replace(/ae/g, 'e')
      .replace(/ou/g, 'u')
      .replace(/ium/g, '\u0001um')
      .replace(/w/g, 'v')
      .replace(/iso/g, 'izo')
      .replace(/y/g, 'i')
      .replace(/\u0001/g, 'y');
    t = t
      .replace(/oside$/, 'ozit')
      .replace(/ose$/, 'oz')
      .replace(/ase$/, 'az') // enzimler: kinase → kinaz, protease → proteaz
      .replace(/([aeiou])sine$/, '$1zin')
      .replace(/mide$/, 'mit')
      .replace(/ide$/, 'id')
      .replace(/([^aeiou])e$/, '$1')
      .replace(/([bdfgklmnprstvz])\1/g, '$1');
    return t;
  }

  // Önek parçası: cis-, N,N-, 2,2,4-, α-, (3R,4S)- … Tek tek ve geri izlemesiz taranır; tek bir
  // düzenli ifadeyle (iç içe yineleme) uzun sayı öneklerinde katlanarak yavaşlıyordu.
  const PRE_PART = /^(?:cis|trans|tert|sec|meso|endo|exo|[A-Z]|[\u0391-\u03c9]|[0-9,'′]+|\([^)]*\))/;
  function prefixLen(s) {
    let at = 0;
    for (;;) {
      let j = at;
      for (;;) {
        const m = PRE_PART.exec(s.slice(j));
        if (!m) break;
        j += m[0].length;
      }
      if (j === at || s.charAt(j) !== '-') return at;
      at = j + 1;
    }
  }

  // Kimyasal ad kuralı: önekleri (2,2,4-, N,N-, L-, α-, cis-) atlayıp ilk asıl harfi büyüt
  function capitalizeTr(s) {
    const start = prefixLen(s);
    const rest = s.slice(start);
    const i = rest.search(/[a-zçğıöşüâîû]/);
    if (i < 0 || (i > 0 && /[A-ZÇĞİÖŞÜ]/.test(rest.slice(0, i)))) return s;
    return s.slice(0, start) + rest.slice(0, i) + rest.charAt(i).toLocaleUpperCase('tr') + rest.slice(i + 1);
  }

  function trToken(p) {
    if (!/^[A-Za-z]+$/.test(p)) return p;
    if (p.length <= 2 && p === p.toUpperCase()) return p; // N, O, S, D, L gibi konum/konfigürasyon harfleri
    if (/^[A-Z]{2,}\d*$/.test(p)) return p; // kısaltmalar (DDT, AMP)
    const lw = p.toLowerCase();
    return WORDS[lw] ?? translitPart(lw);
  }

  function translit(name) {
    const out = name
      .split(/(\s+)/)
      .map((w) => {
        if (/^\s+$/.test(w)) return w;
        if (WORDS[w.toLowerCase()]) return WORDS[w.toLowerCase()];
        return w
          .split(/([^A-Za-z]+)/)
          .map(trToken)
          .join('');
      })
      .join('')
      .replace(/\s{2,}/g, ' ')
      .trim();
    return capitalizeTr(out);
  }

  // Türkçeleştirilen adda kelime başlarının büyük/küçük harfini özgün addaki gibi yap
  // ("N-(4-nitrophenyl)" → "N-(4-nitrofenil)", "Nitrofenil" değil)
  function matchCase(orig, tr) {
    const SEP = /([\s\-(),[\]{}:;'′]+)/;
    const a = orig.split(SEP);
    const b = tr.split(SEP);
    if (a.length !== b.length) return tr;
    return b
      .map((w, i) => {
        const o = a[i];
        if (!w || !o || SEP.test(w)) return w;
        const oc = o.charAt(0);
        if (oc === oc.toLowerCase() && oc !== oc.toUpperCase()) return w.charAt(0).toLocaleLowerCase('tr') + w.slice(1);
        return w;
      })
      .join('');
  }

  // Kod biçimli adlar (ICI 145680, SR-141716, L-365,260) Türkçeleştirilmez
  const CODE_LIKE = /^[A-Z][A-Za-z]{0,4}[\s-]?\d[\d,.\-]*[A-Za-z]?$/;

  // Alfabetik sıralama anahtarı: baştaki konum numaraları, stereo ve tek harfli önekler atlanır
  function sortKey(name) {
    let k = name;
    for (let i = 0; i < 4; i++) {
      k = k
        .replace(/^[^\p{L}]+/u, '')
        .replace(/^(?:[NOSLDRZEPC]|alfa|beta|gama|delta|omega|cis|trans|endo|ekzo|exo|sek|ter|tert|izo|neo|nor|bis|tris)(?=[\d,'′]*[-)])[\d,'′]*[-)]+/iu, '')
        .replace(/^[\u0391-\u03c9](?=[\d,'′]*[-)])[\d,'′]*[-)]+/u, '') // α-, β-, Δ9- …
        .replace(/^\([^)]{0,12}\)-?/u, '');
    }
    // Hâlâ harfle başlamıyorsa (Δ(9)-…, (3β,13α)-…, Z,4E)-…): ilk anlamlı sözcüğe atla
    k = k.replace(/^.*?(?=[A-Za-zÇĞİÖŞÜçğıöşü]{3})/su, '');
    return k || name;
  }

  /** Kütüphanede gösterilen Türkçe ad (İngilizce addan). */
  function trName(en) {
    const t = CODE_LIKE.test(en) ? en : matchCase(en, translit(en));
    return t.charAt(0).toLocaleUpperCase('tr') + t.slice(1);
  }

  const Translit = { translit, trName, trToken, sortKey, capitalizeTr, CODE_LIKE };
  root.M3D = root.M3D || {};
  root.M3D.Translit = Translit;
  if (typeof module !== 'undefined' && module.exports) module.exports = Translit;
})(typeof self !== 'undefined' ? self : globalThis);
