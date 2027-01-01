/*
 * ADMET uç nokta kayıt defteri (M3D.AdmetEndpoints): her uç noktanın kimliği, kategorisi, birimi,
 * hesap yöntemi, yöntemin kaynağı, eşiği ve eşiğin kaynağı, risk yönü ve uygulanabilirlik alanı.
 *
 *   AdmetEndpoints.CATS       → [{ id, name, info }]
 *   AdmetEndpoints.METHODS    → { id: { name, kind, version, basis, source, limits, scope, outScope } }
 *   AdmetEndpoints.LIST       → [{ id, cat, name, kind, unit, dec, method, risk, info, … }]
 *   AdmetEndpoints.byId(id)   → tanım
 *   AdmetEndpoints.of(cat)    → o kategorinin tanımları
 *
 * Arayüzde hiçbir ad uydurulmaz: her sayı ya doğrudan yapıdan hesaplanır (kind 'desc'), ya
 * yayımlanmış bir kural/denklemdir (kind 'rule' / 'eq'), ya da yöntem yoktur (kind 'none' —
 * ekranda "Hesaplanmadı" ve nedeni yazar). Sıfır, "ölçülmedi" ve "hesaplanmadı" ayrı durumlardır.
 *
 * kind:  desc = yapıdan doğrudan hesap · eq = yayımlanmış denklem · rule = yayımlanmış kural/eşik
 *        none = bu uygulamada yöntem yok (why alanı nedeni yazar)
 * risk:  'high' = yüksek değer kaygı verir · 'low' = düşük değer kaygı verir · null = bağlama bağlı
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const CATS = [
    { id: 'phys', name: 'Fizikokimyasal özellikler', info: 'Yapıdan doğrudan hesaplanan tanımlayıcılar ve yayımlanmış denklemler.' },
    { id: 'med', name: 'İlaç benzerliği ve tıbbi kimya', info: 'Yayımlanmış süzgeçler ve yapısal uyarı kümeleri. Hiçbiri tek başına "ilaç olur/olmaz" hükmü değildir.' },
    { id: 'abs', name: 'Emilim', info: 'Emilimle ilgili uç noktalar. Yalnız yöntemi yayımlanmış olanlar hesaplanır.' },
    { id: 'dist', name: 'Dağılım', info: 'Dokulara dağılım ve merkezî sinir sistemine geçiş.' },
    { id: 'metab', name: 'Metabolizma', info: 'Biyodönüşüm. Enzim alt tipleri için eğitilmiş model gerekir.' },
    { id: 'excr', name: 'Atılım', info: 'Klirens ve atılım uç noktaları.' },
    { id: 'tox', name: 'Toksisite', info: 'Toksikoloji uç noktaları. Uyarılar varlık/yokluk düzeyindedir, olasılık değildir.' },
  ];

  /** Yöntem kartları: sonuç satırından açılır; ekranda kaynak ve sınırlar bundan yazılır. */
  const METHODS = {
    rdkit: {
      name: 'Yapıdan doğrudan hesap',
      kind: 'desc',
      version: 'kimya kitaplığı tanımlayıcıları',
      basis: 'Molekül çizgesinden sayım ve toplama; deneysel veri kullanılmaz.',
      source: 'Tanımlar: Ertl ve ark., J. Med. Chem. 43, 3714 (2000) (TPSA); Wildman ve Crippen, J. Chem. Inf. Comput. Sci. 39, 868 (1999) (logP, molar kırılma); Labute, J. Mol. Graph. Model. 18, 464 (2000) (yüzey).',
      limits: 'Değer, verilen yapının protonasyon ve tautomer biçimine bağlıdır. Tuz/çözücü parçaları ayrılmadıysa sonuç bütün parçaları kapsar.',
      scope: 'Küçük organik moleküller.',
      outScope: 'Organometalik, koordinasyon ve çok büyük yapılarda tanımlayıcılar anlamını yitirebilir.',
    },
    qed: {
      name: 'Nicel ilaç benzerliği (QED)',
      kind: 'eq',
      version: 'ağırlıklı ortalama, 8 özellik',
      basis: 'Sekiz özelliğin arzu edilirlik işlevlerinin ağırlıklı geometrik ortalaması; 0 (düşük) – 1 (yüksek).',
      source: 'Bickerton ve ark., Nature Chem. 4, 90 (2012).',
      limits: 'Pazarlanan ilaçlara benzerliğin kaba ölçüsüdür; klinik başarı olasılığı, etkinlik ya da güvenlik değildir.',
      scope: 'Ağızdan alınan küçük moleküller.',
      outScope: 'Peptit, makrosiklik ve biyolojik moleküller.',
    },
    esol: {
      name: 'Sudaki çözünürlük (log S)',
      kind: 'eq',
      version: 'dört terimli doğrusal model',
      basis: 'log S = 0,16 − 0,63·logP − 0,0062·MK + 0,066·DönB − 0,74·AO (AO: aromatik atom oranı).',
      source: 'Delaney, J. Chem. Inf. Comput. Sci. 44, 1000 (2004).',
      limits: 'Yayımlanmış ortalama mutlak hata ~0,7 log birimi. Tuz, polimorf ve kristal biçimi dikkate alınmaz; içsel (intrinsik) çözünürlüktür, kinetik çözünürlük değildir.',
      scope: 'Nötr küçük organik moleküller, log S −8 … 0 aralığı.',
      outScope: 'İyonik türler, boyalar, yüzey etkin maddeler, çok büyük moleküller.',
    },
    pka: {
      name: 'pKa ve pH\'a bağlı türler',
      kind: 'eq',
      version: 'Hammett–Taft kural tabanlı kestirim',
      basis: 'Her iyonlaşabilir grubun temel pKa değeri, komşu grupların bağ uzaklığına göre sönümlenen elektronik katkılarıyla kaydırılır; logD = logP + log(nötr tür payı).',
      source: 'Hammett, Chem. Rev. 17, 125 (1935); Taft, J. Am. Chem. Soc. 74, 3120 (1952). Uygulama: bu uygulamanın kendi kuralları (pKa ekranı).',
      limits: 'Doğruluk ±1 pKa düzeyindedir. Kesin değer için termodinamik döngüyle kuantum kimyası hesabı gerekir.',
      scope: 'Yaygın asit/baz grupları (karboksil, amin, fenol, imidazol, tetrazol, sülfonamit…).',
      outScope: 'Alışılmadık gruplar, güçlü iç hidrojen bağları, metal bağlayıcılar.',
    },
    lipinski: {
      name: 'Beşler kuralı',
      kind: 'rule',
      version: 'dört ölçüt',
      basis: 'Kütle ≤ 500 g/mol, logP ≤ 5, hidrojen bağı vericisi ≤ 5, alıcısı ≤ 10. En çok bir ihlal beklenir.',
      source: 'Lipinski ve ark., Adv. Drug Deliv. Rev. 23, 3 (1997).',
      limits: 'Ağızdan emilim için kaba bir elemedir; etkin taşınan bileşikler (antibiyotik, vitamin, taşıyıcı substratı) kuralın dışındadır. Geçmek etkinlik ya da güvenlik anlamına gelmez.',
      scope: 'Pasif emilimle ağızdan alınan küçük moleküller.',
      outScope: 'Doğal ürünler, peptitler, etkin taşınan bileşikler.',
    },
    veber: {
      name: 'Ağızdan biyoyararlanım ölçütleri',
      kind: 'rule',
      version: 'iki ölçüt',
      basis: 'Dönebilen bağ ≤ 10 ve TPSA ≤ 140 Å² (ya da hidrojen bağı vericisi + alıcısı ≤ 12).',
      source: 'Veber ve ark., J. Med. Chem. 45, 2615 (2002).',
      limits: 'Sıçanda ağızdan biyoyararlanım verisinden türetilmiştir; tür farkı vardır.',
      scope: 'Ağızdan alınan küçük moleküller.',
      outScope: 'Damardan verilen ve etkin taşınan bileşikler.',
    },
    egan: {
      name: 'Pasif emilim bölgesi',
      kind: 'rule',
      version: 'iki eksenli eşik',
      basis: 'TPSA ≤ 131,6 Å² ve logP ≤ 5,88 olan bileşikler iyi pasif emilim bölgesinde sayılır.',
      source: 'Egan ve ark., J. Med. Chem. 43, 3867 (2000).',
      limits: 'Yalnız pasif geçişi tanımlar; taşıyıcı ve dışa atım pompaları hesaba katılmaz.',
      scope: 'Pasif emilim.',
      outScope: 'Etkin taşınan bileşikler, dışa atım pompası substratları.',
    },
    ghose: {
      name: 'Nitelikli aralık süzgeci',
      kind: 'rule',
      version: 'dört aralık',
      basis: 'Kütle 160–480 g/mol, logP −0,4 … 5,6, molar kırılma 40–130, atom sayısı 20–70.',
      source: 'Ghose ve ark., J. Comb. Chem. 1, 55 (1999).',
      limits: 'Bilinen ilaç kümesinin %80\'ini kapsayan niteleyici aralıklardır; dışında kalmak elenme nedeni değildir.',
      scope: 'Küçük moleküller.',
      outScope: 'Fragman ve makromoleküller.',
    },
    muegge: {
      name: 'İlaç benzeri yapı süzgeci',
      kind: 'rule',
      version: 'dokuz ölçüt',
      basis: 'Kütle 200–600 g/mol, logP −2 … 5, TPSA ≤ 150 Å², halka ≤ 7, karbon > 4, heteroatom > 1, dönebilen bağ ≤ 15, hidrojen bağı alıcısı ≤ 10, vericisi ≤ 5.',
      source: 'Muegge ve ark., J. Med. Chem. 44, 1841 (2001).',
      limits: 'İlaç/ilaç olmayan ayrımı için eğitilmiş bir farmakofor noktası süzgecidir; tek başına karar ölçütü değildir.',
      scope: 'Küçük moleküller.',
      outScope: 'Doğal ürünler, fragmanlar.',
    },
    ro3: {
      name: 'Üçler kuralı (fragman benzerliği)',
      kind: 'rule',
      version: 'dört ölçüt',
      basis: 'Kütle ≤ 300 g/mol, logP ≤ 3, hidrojen bağı vericisi ≤ 3, alıcısı ≤ 3 (dönebilen bağ ≤ 3 önerilir).',
      source: 'Congreve ve ark., Drug Discov. Today 8, 876 (2003).',
      limits: 'Fragman taramaları içindir; kurşun ya da ilaç adayı ölçütü değildir.',
      scope: 'Fragman kütüphaneleri.',
      outScope: 'Geliştirilmiş kurşun bileşikler.',
    },
    alerts: {
      name: 'Yapısal uyarı kümesi',
      kind: 'rule',
      version: 'SMARTS kümesi, sürümlü',
      basis: 'Yayımlanmış alt yapı kalıplarıyla eşleşme; varlık/yokluk düzeyinde okunur.',
      source: 'Yaygın girişim bileşikleri: Baell ve Holloway, J. Med. Chem. 53, 2719 (2010). İstenmeyen gruplar: Bickerton ve ark. (2012) uyarı kümesi.',
      limits: 'Yanlış pozitif ve yanlış negatif verir: bir uyarının bulunması bileşiğin girişim yapacağını, bulunmaması yapmayacağını kanıtlamaz. Deney tasarımıyla doğrulanır.',
      scope: 'Tarama kütüphanelerinin elenmesi.',
      outScope: 'Onaylı ilaçların yeniden değerlendirilmesi (birçok ilaç uyarı taşır).',
    },
    genotox: {
      name: 'Genotoksisite/kanserojenlik yapısal uyarıları',
      kind: 'rule',
      version: 'mekanizma temelli kural kümesi',
      basis: 'DNA ile tepkimeye giren ya da biyoaktivasyonla tepkin ara ürün veren grupların alt yapı kalıpları; her uyarının mekanizması yazılıdır.',
      source: 'Benigni ve Bossa, Mutat. Res. 659, 248 (2008) yönteminin doğrulanmış bir alt kümesi.',
      limits: 'Varlık/yokluk düzeyindedir, olasılık vermez. Deneysel doğrulama (bakteriyel geri mutasyon sınaması vb.) gerekir; uyarı yokluğu güvenlik kanıtı değildir.',
      scope: 'Küçük organik moleküller.',
      outScope: 'Metal bileşikleri, karışımlar, polimerler.',
    },
    mpo: {
      name: 'Merkezî sinir sistemi çok ölçütlü puanı',
      kind: 'eq',
      version: 'altı özellik, 0–6',
      basis: 'logP, logD(7,4), kütle, TPSA, hidrojen bağı vericisi ve en bazik pKa için 0–1 arası arzu edilirlik değerleri toplanır. Kırılma noktaları: logP 3→5, logD 2→4, kütle 360→500, TPSA 20/40–90/120 (tepe), verici 0,5→3,5, pKa 8→10; aralarda doğrusal.',
      source: 'Wager ve ark., ACS Chem. Neurosci. 1, 435 (2010), Tablo 1.',
      limits: 'Puan ≥ 4 pazarlanan merkezî sinir sistemi ilaçlarında sık görülür; beyne geçtiğinin kanıtı değildir. Girdi olarak kullanılan logD ve pKa bu uygulamanın kendi kestirimleridir, bu da puana belirsizlik katar.',
      scope: 'Merkezî sinir sistemi hedefli küçük moleküller.',
      outScope: 'Çevresel etkili ilaçlar, taşıyıcıya bağlı geçiş.',
    },
    skin: {
      name: 'Deri geçirgenliği (log Kp)',
      kind: 'eq',
      version: 'iki terimli doğrusal model',
      basis: 'log Kp (cm/s) = −6,3 + 0,71·logP − 0,0061·MK.',
      source: 'Potts ve Guy, Pharm. Res. 9, 663 (1992).',
      limits: 'Sulu çözeltiden insan derisi üzerinden sonsuz dozda pasif geçiş içindir. Taşıyıcı çözücü, deri bütünlüğü, doz ve tuz biçimi hesaba katılmaz; ölçülen değerlerle arasındaki saçılma büyüktür.',
      scope: 'Küçük, nötr moleküller (yaklaşık MK < 500 g/mol).',
      outScope: 'İyonik türler, büyük moleküller, hasarlı deri, taşıyıcılı formülasyonlar.',
    },
    ecosar: {
      name: 'Sucul akut toksisite (temel narkoz)',
      kind: 'eq',
      version: 'nötr organik temel denklem',
      basis: 'log LC50 (mmol/L) = −0,85·logKow + 1,58 (balık, 96 saat); kütleyle mg/L\'ye çevrilir. Sınıflandırma: ≤1 mg/L akut 1, ≤10 akut 2, ≤100 akut 3.',
      source: 'Çevre koruma kurumunun yayımlanmış ekolojik yapı–etkinlik ilişkisi sınıfları; sınıflandırma ölçütleri küresel uyumlaştırılmış sistemden.',
      limits: 'Bu en düşük (temel) toksisitedir: reaktif ya da özgül etki mekanizması olan maddeler daha toksiktir. Uygulanabilirlik alanı logKow ≤ 5.',
      scope: 'Nötr organik maddeler.',
      outScope: 'Reaktif maddeler, metal bileşikleri, yüzey etkin maddeler, logKow > 5.',
    },
    bioacc: {
      name: 'Biyobirikim ön-elemesi',
      kind: 'rule',
      version: 'tek eşik',
      basis: 'logKow ≥ 4,5 olan maddeler kalıcı/biyobirikimli/toksik değerlendirmesinde biyobirikim bakımından işaretlenir.',
      source: 'Kimyasalların kaydı ve değerlendirilmesine ilişkin mevzuatın biyobirikim ön-eleme ölçütü.',
      limits: 'Ön-elemedir; gerçek biyoyoğunlaşma çarpanı metabolizmaya ve türe bağlıdır, ölçülmelidir.',
      scope: 'Nötr organik maddeler.',
      outScope: 'Metabolize olan, iyonik ve yüzey etkin maddeler.',
    },
  };

  /** Hesaplanamayan uç noktaların ortak nedenleri. */
  const WHY = {
    ml: 'Bu uç nokta için eğitilmiş ve doğrulanmış bir model gerekir. Uygulamaya model ağırlığı paketlenmez ve yapılarınız çevrimiçi bir servise gönderilmez; bu yüzden sayı üretilmez.',
    assay: 'Uç noktanın değeri deney tanımına (hücre hattı, tür, uygulama yolu) bağlıdır. Eğitilmiş model olmadan tek bir sayı vermek yanıltıcı olur.',
  };

  /* ---------------- Uç noktalar ----------------
   * alanlar: id, cat, name, kind, unit, dec, method, risk, info, why (kind 'none' için),
   *          thr (eşik metni), thrSrc (eşiğin kaynağı)
   */
  const LIST = [
    /* --- Fizikokimyasal --- */
    { id: 'formula', cat: 'phys', name: 'Molekül formülü', kind: 'desc', method: 'rdkit', info: 'Atom sayımı (Hill sırası).' },
    { id: 'mw', cat: 'phys', name: 'Molekül kütlesi', kind: 'desc', unit: 'g/mol', dec: 2, method: 'rdkit', info: 'Ortalama izotop kütlesi.' },
    { id: 'exactMass', cat: 'phys', name: 'Tam kütle', kind: 'desc', unit: 'Da', dec: 4, method: 'rdkit', info: 'En bol izotoplarla tek izotopik kütle; kütle spektrumu için.' },
    { id: 'heavyAtoms', cat: 'phys', name: 'Ağır atom sayısı', kind: 'desc', dec: 0, method: 'rdkit', info: 'Hidrojen dışı atomlar.' },
    { id: 'atoms', cat: 'phys', name: 'Toplam atom sayısı', kind: 'desc', dec: 0, method: 'rdkit', info: 'Hidrojenler dahil.' },
    { id: 'bonds', cat: 'phys', name: 'Bağ sayısı', kind: 'desc', dec: 0, method: 'rdkit', info: 'Hidrojenler dahil bağ sayısı.' },
    { id: 'charge', cat: 'phys', name: 'Formal yük', kind: 'desc', dec: 0, method: 'rdkit', info: 'Verilen yapının toplam formal yükü.' },
    { id: 'hbd', cat: 'phys', name: 'Hidrojen bağı vericisi', kind: 'desc', dec: 0, method: 'rdkit', info: 'N–H ve O–H sayısı.' },
    { id: 'hba', cat: 'phys', name: 'Hidrojen bağı alıcısı', kind: 'desc', dec: 0, method: 'rdkit', info: 'Alıcı azot ve oksijen sayısı.' },
    { id: 'tpsa', cat: 'phys', name: 'Kutupsal yüzey alanı (TPSA)', kind: 'desc', unit: 'Å²', dec: 1, method: 'rdkit', info: 'Topolojik kutupsal yüzey alanı; emilim ve geçirgenlikle ilişkilidir.' },
    { id: 'wlogp', cat: 'phys', name: 'Yağ severlik (logP)', kind: 'desc', dec: 2, method: 'rdkit', info: 'Atom katkılarıyla hesaplanan oktanol/su dağılım katsayısı (nötr tür).' },
    { id: 'mr', cat: 'phys', name: 'Molar kırılma', kind: 'desc', dec: 1, method: 'rdkit', info: 'Atom katkılarıyla molar kırılma; hacim ve kutuplanabilirlikle ilişkilidir.' },
    { id: 'rotatable', cat: 'phys', name: 'Dönebilen bağ', kind: 'desc', dec: 0, method: 'rdkit', info: 'Halka dışı tek bağlar (amit bağları sayılmaz).' },
    { id: 'rings', cat: 'phys', name: 'Halka sayısı', kind: 'desc', dec: 0, method: 'rdkit', info: 'En küçük halka kümesi.' },
    { id: 'aromaticRings', cat: 'phys', name: 'Aromatik halka', kind: 'desc', dec: 0, method: 'rdkit', info: 'Aromatik halka sayısı.' },
    { id: 'heterocycles', cat: 'phys', name: 'Heterohalka', kind: 'desc', dec: 0, method: 'rdkit', info: 'Karbon dışı atom içeren halkalar.' },
    { id: 'heteroatoms', cat: 'phys', name: 'Heteroatom', kind: 'desc', dec: 0, method: 'rdkit', info: 'Karbon ve hidrojen dışı atomlar.' },
    { id: 'fsp3', cat: 'phys', name: 'sp³ karbon oranı (Fsp³)', kind: 'desc', dec: 2, method: 'rdkit', info: 'sp³ karbonların toplam karbona oranı; üç boyutluluk ölçüsü.' },
    { id: 'stereocenters', cat: 'phys', name: 'Stereomerkez', kind: 'desc', dec: 0, method: 'rdkit', info: 'Tanımlı stereomerkez sayısı; belirsiz olanlar ayrıca yazılır.' },
    { id: 'labuteASA', cat: 'phys', name: 'Yaklaşık yüzey alanı', kind: 'desc', unit: 'Å²', dec: 1, method: 'rdkit', info: 'Atom katkılarıyla erişilebilir yüzey alanı kestirimi.' },
    { id: 'qed', cat: 'phys', name: 'Nicel ilaç benzerliği (QED)', kind: 'eq', dec: 3, method: 'qed', info: '0–1 arası; pazarlanan ilaçların özellik dağılımına benzerlik. Klinik başarı olasılığı değildir.' },
    { id: 'logS', cat: 'phys', name: 'Sudaki çözünürlük (log S)', kind: 'eq', unit: 'log mol/L', dec: 2, method: 'esol', risk: 'low', info: 'İçsel çözünürlük kestirimi; −4\'ten küçük değerler formülasyonda güçlük işaretidir.' },
    { id: 'solMgL', cat: 'phys', name: 'Çözünürlük (kütlece)', kind: 'eq', unit: 'mg/L', dec: 1, method: 'esol', info: 'log S değerinin molekül kütlesiyle çevrimi: S(mg/L) = 10^logS · MK · 1000.' },
    { id: 'logD', cat: 'phys', name: 'Dağılma katsayısı logD (pH 7,4)', kind: 'eq', dec: 2, method: 'pka', info: 'pH\'ta iyonlaşmayı hesaba katan dağılma katsayısı; logP ile aynı şey değildir.' },
    { id: 'pkaAcid', cat: 'phys', name: 'En asidik pKa', kind: 'eq', dec: 2, method: 'pka', info: 'Kestirilen en düşük pKa\'lı asidik merkez.' },
    { id: 'pkaBase', cat: 'phys', name: 'En bazik pKa', kind: 'eq', dec: 2, method: 'pka', info: 'Kestirilen en yüksek pKa\'lı bazik merkez.' },
    { id: 'pI', cat: 'phys', name: 'İzoelektrik nokta', kind: 'eq', dec: 2, method: 'pka', info: 'Ortalama yükün sıfırlandığı pH.' },

    /* --- İlaç benzerliği ve tıbbi kimya --- */
    { id: 'lipinski', cat: 'med', name: 'Beşler kuralı', kind: 'rule', method: 'lipinski', thr: 'en çok 1 ihlal', thrSrc: 'Lipinski ve ark., 1997', info: 'Kütle, logP, verici ve alıcı sayısı ölçütleri.' },
    { id: 'veber', cat: 'med', name: 'Ağızdan biyoyararlanım ölçütleri', kind: 'rule', method: 'veber', thr: 'dönebilen bağ ≤ 10, TPSA ≤ 140 Å²', thrSrc: 'Veber ve ark., 2002', info: 'Sıçan verisinden türetilmiş iki ölçüt.' },
    { id: 'ghose', cat: 'med', name: 'Nitelikli aralık süzgeci', kind: 'rule', method: 'ghose', thr: 'dört aralığın hepsi', thrSrc: 'Ghose ve ark., 1999', info: 'Kütle, logP, molar kırılma ve atom sayısı aralıkları.' },
    { id: 'egan', cat: 'med', name: 'Pasif emilim bölgesi', kind: 'rule', method: 'egan', thr: 'TPSA ≤ 131,6 Å² ve logP ≤ 5,88', thrSrc: 'Egan ve ark., 2000', info: 'İki eksenli emilim bölgesi.' },
    { id: 'muegge', cat: 'med', name: 'İlaç benzeri yapı süzgeci', kind: 'rule', method: 'muegge', thr: 'dokuz ölçütün hepsi', thrSrc: 'Muegge ve ark., 2001', info: 'Kütle, logP, TPSA, halka, karbon, heteroatom, esneklik ve hidrojen bağı ölçütleri.' },
    { id: 'ro3', cat: 'med', name: 'Üçler kuralı (fragman)', kind: 'rule', method: 'ro3', thr: 'dört ölçütün hepsi', thrSrc: 'Congreve ve ark., 2003', info: 'Fragman taramaları için büyüklük ölçütleri.' },
    { id: 'pains', cat: 'med', name: 'Yaygın girişim uyarısı', kind: 'rule', method: 'alerts', risk: 'high', info: 'Çok sayıda deneyde yanlış pozitif veren alt yapılar.' },
    { id: 'alerts', cat: 'med', name: 'İstenmeyen grup uyarısı', kind: 'rule', method: 'alerts', risk: 'high', info: 'Tarama kütüphanelerinde istenmeyen reaktif/kararsız gruplar.' },
    { id: 'sa', cat: 'med', name: 'Sentetik erişilebilirlik puanı', kind: 'none', why: 'Puan, milyonlarca bileşikten çıkarılmış parça sıklığı tablosu gerektirir; bu tablo kuruluma konmamıştır. Karmaşıklık için halka, stereomerkez ve sp³ oranı değerleri kullanılabilir.', info: 'Yapının sentezlenme güçlüğü kestirimi.' },

    /* --- Emilim --- */
    { id: 'giAbs', cat: 'abs', name: 'Mide-bağırsak emilimi (pasif bölge)', kind: 'rule', method: 'egan', info: 'Pasif emilim bölgesinde olup olmadığı; yüzde değeri değildir.' },
    { id: 'oralOk', cat: 'abs', name: 'Ağızdan alıma uygunluk', kind: 'rule', method: 'veber', info: 'Esneklik ve kutupsal yüzey ölçütleri.' },
    { id: 'skinKp', cat: 'abs', name: 'Deri geçirgenliği (log Kp)', kind: 'eq', unit: 'log cm/s', dec: 2, method: 'skin', risk: 'high', info: 'Sulu çözeltiden deri üzerinden pasif geçiş kestirimi. Daha büyük değer daha hızlı geçiş demektir.' },
    { id: 'caco2', cat: 'abs', name: 'Bağırsak hücre tabakası geçirgenliği', kind: 'none', why: WHY.ml, unit: 'log(10⁻⁶ cm/s)', info: 'Hücre tabakası üzerinden görünür geçirgenlik.' },
    { id: 'mdck', cat: 'abs', name: 'Böbrek hücre tabakası geçirgenliği', kind: 'none', why: WHY.ml, info: 'Hücre tabakası geçirgenliği.' },
    { id: 'pampa', cat: 'abs', name: 'Yapay zar geçirgenliği', kind: 'none', why: WHY.ml, info: 'Yapay zar üzerinden pasif geçiş ölçümü.' },
    { id: 'hia', cat: 'abs', name: 'İnsan bağırsak emilimi (%)', kind: 'none', why: WHY.ml, unit: '%', info: 'Emilen dozun yüzdesi.' },
    { id: 'bioav', cat: 'abs', name: 'Ağızdan biyoyararlanım (F)', kind: 'none', why: WHY.assay, unit: '%', info: 'Sistemik dolaşıma geçen dozun oranı; türe bağlıdır.' },
    { id: 'pgpSub', cat: 'abs', name: 'Dışa atım pompası substratı', kind: 'none', why: WHY.ml, info: 'Dışa atım pompasıyla taşınma.' },
    { id: 'pgpInh', cat: 'abs', name: 'Dışa atım pompası engelleyicisi', kind: 'none', why: WHY.ml, info: 'Pompanın engellenmesi; substrat olmaktan ayrı bir sorudur.' },

    /* --- Dağılım --- */
    { id: 'mpo', cat: 'dist', name: 'Merkezî sinir sistemi çok ölçütlü puanı', kind: 'eq', dec: 2, method: 'mpo', thr: '≥ 4 olumlu', thrSrc: 'Wager ve ark., 2010', info: '0–6 arası altı özelliğin arzu edilirlik toplamı.' },
    { id: 'bbbRule', cat: 'dist', name: 'Beyne geçiş göstergeleri', kind: 'rule', method: 'mpo', info: 'Kutupsal yüzey, verici sayısı ve kütlenin merkezî sinir sistemi ilaçlarında sık görülen aralıklarla karşılaştırılması.' },
    { id: 'ppb', cat: 'dist', name: 'Plazma proteinine bağlanma', kind: 'none', why: WHY.ml, unit: '%', info: 'Plazmada proteine bağlı kesir.' },
    { id: 'fu', cat: 'dist', name: 'Plazmada serbest kesir', kind: 'none', why: WHY.ml, info: 'Bağlanmanın tümleyeni; ayrı bir uç noktadır.' },
    { id: 'vdss', cat: 'dist', name: 'Kararlı durum dağılım hacmi', kind: 'none', why: WHY.ml, unit: 'L/kg', info: 'Dokulara dağılımın ölçüsü.' },
    { id: 'bbbProb', cat: 'dist', name: 'Kan-beyin bariyeri geçiş olasılığı', kind: 'none', why: WHY.ml, info: 'Sınıflandırıcı olasılığı; kalibre edilmiş model gerekir.' },
    { id: 'bpRatio', cat: 'dist', name: 'Kan/plazma oranı', kind: 'none', why: WHY.ml, info: 'Kan ile plazma derişimlerinin oranı.' },

    /* --- Metabolizma --- */
    { id: 'bioact', cat: 'metab', name: 'Biyoaktivasyon uyarıları', kind: 'rule', method: 'genotox', risk: 'high', info: 'Metabolizmayla tepkin ara ürün verebilen gruplar (mekanizmalarıyla listelenir).' },
    { id: 'cyp1a2i', cat: 'metab', name: '1A2 engelleyicisi', kind: 'none', why: WHY.ml, info: 'Enzim engellemesi.' },
    { id: 'cyp2c9i', cat: 'metab', name: '2C9 engelleyicisi', kind: 'none', why: WHY.ml, info: 'Enzim engellemesi.' },
    { id: 'cyp2c19i', cat: 'metab', name: '2C19 engelleyicisi', kind: 'none', why: WHY.ml, info: 'Enzim engellemesi.' },
    { id: 'cyp2d6i', cat: 'metab', name: '2D6 engelleyicisi', kind: 'none', why: WHY.ml, info: 'Enzim engellemesi.' },
    { id: 'cyp3a4i', cat: 'metab', name: '3A4 engelleyicisi', kind: 'none', why: WHY.ml, info: 'Enzim engellemesi.' },
    { id: 'cyp2c9s', cat: 'metab', name: '2C9 substratı', kind: 'none', why: WHY.ml, info: 'Enzimce dönüştürülme; engelleyici olmaktan ayrı sorudur.' },
    { id: 'cyp2d6s', cat: 'metab', name: '2D6 substratı', kind: 'none', why: WHY.ml, info: 'Enzimce dönüştürülme.' },
    { id: 'cyp3a4s', cat: 'metab', name: '3A4 substratı', kind: 'none', why: WHY.ml, info: 'Enzimce dönüştürülme.' },
    { id: 'micStab', cat: 'metab', name: 'Mikrozomal kararlılık', kind: 'none', why: WHY.assay, info: 'Karaciğer mikrozomlarında kalan oran; tür ve süreye bağlıdır.' },
    { id: 'clint', cat: 'metab', name: 'İçsel klirens', kind: 'none', why: WHY.assay, unit: 'µL/dk/mg', info: 'Enzim sistemiyle dönüşüm hızı.' },
    { id: 'metabolites', cat: 'metab', name: 'Metabolit kestirimi', kind: 'none', why: 'Metabolit üretimi ayrı bir tepkime kuralı kümesi ve doğrulama gerektirir; bu sürümde yoktur.', info: 'Olası metabolitlerin yapıları.' },

    /* --- Atılım --- */
    { id: 'cl', cat: 'excr', name: 'Toplam klirens', kind: 'none', why: WHY.ml, unit: 'mL/dk/kg', info: 'Vücuttan uzaklaştırma hızı.' },
    { id: 'clRenal', cat: 'excr', name: 'Böbrek klirensi', kind: 'none', why: WHY.ml, info: 'Böbrek yoluyla atılım hızı.' },
    { id: 'halfLife', cat: 'excr', name: 'Yarı ömür', kind: 'none', why: WHY.assay, unit: 'saat', info: 'Derişimin yarıya inme süresi; türe ve yola bağlıdır.' },
    { id: 'oct2', cat: 'excr', name: 'Böbrek taşıyıcısı substratı', kind: 'none', why: WHY.ml, info: 'Böbrek taşıyıcılarıyla etkileşim.' },
    { id: 'urine', cat: 'excr', name: 'İdrarla atılan kesir', kind: 'none', why: WHY.assay, info: 'Değişmeden idrarla atılan oran.' },

    /* --- Toksisite --- */
    { id: 'genotox', cat: 'tox', name: 'Genotoksisite yapısal uyarıları', kind: 'rule', method: 'genotox', risk: 'high', info: 'Mekanizma temelli uyarılar; varlık/yokluk düzeyinde.' },
    { id: 'aquatic', cat: 'tox', name: 'Sucul akut tehlike kategorisi', kind: 'eq', method: 'ecosar', risk: 'high', thr: 'LC50 ≤ 1 mg/L akut 1; ≤ 10 akut 2; ≤ 100 akut 3', thrSrc: 'küresel uyumlaştırılmış sınıflandırma sınırları', info: 'Temel narkoz kestiriminden küresel uyumlaştırılmış sistem kategorisi.' },
    { id: 'lc50', cat: 'tox', name: 'Balık LC50 (96 saat, tahmini)', kind: 'eq', unit: 'mg/L', dec: 2, method: 'ecosar', risk: 'low', info: 'Temel (en düşük) toksisite kestirimi.' },
    { id: 'bioaccum', cat: 'tox', name: 'Biyobirikim ön-elemesi', kind: 'rule', method: 'bioacc', risk: 'high', thr: 'logKow ≥ 4,5', thrSrc: 'biyobirikim ön-eleme ölçütü', info: 'Yağ severlik eşiğine göre işaretleme.' },
    { id: 'herg', cat: 'tox', name: 'Kalp potasyum kanalı engellemesi', kind: 'none', why: WHY.ml, info: 'Kalp ritmi riskiyle ilişkili kanal engellemesi.' },
    { id: 'ames', cat: 'tox', name: 'Bakteriyel mutajenite olasılığı', kind: 'none', why: 'Olasılık için kalibre edilmiş sınıflandırıcı gerekir. Bunun yerine mekanizma temelli genotoksisite uyarıları listelenir.', info: 'Geri mutasyon sınaması sonucu.' },
    { id: 'dili', cat: 'tox', name: 'İlaca bağlı karaciğer hasarı', kind: 'none', why: WHY.ml, info: 'Karaciğer hasarı sınıflandırması.' },
    { id: 'carcino', cat: 'tox', name: 'Kanserojenite', kind: 'none', why: WHY.assay, info: 'Tür, süre ve deney tanımına bağlı uç nokta.' },
    { id: 'ld50', cat: 'tox', name: 'Akut toksisite LD50', kind: 'none', why: WHY.assay, unit: 'mg/kg', info: 'Tür ve uygulama yoluna bağlıdır; tek bir sayı olarak verilemez.' },
    { id: 'mtd', cat: 'tox', name: 'En yüksek tolere edilen doz', kind: 'none', why: WHY.assay, info: 'Tür, süre ve yola bağlı.' },
    { id: 'skinSens', cat: 'tox', name: 'Deri duyarlılaştırma', kind: 'none', why: WHY.ml, info: 'Alerjik temas yanıtı.' },
    { id: 'respTox', cat: 'tox', name: 'Solunum toksisitesi', kind: 'none', why: WHY.ml, info: 'Solunum yolu yanıtı.' },
    { id: 'cytotox', cat: 'tox', name: 'Hücre toksisitesi', kind: 'none', why: WHY.assay, info: 'Hücre hattına bağlı uç nokta.' },
    { id: 'nr', cat: 'tox', name: 'Çekirdek reseptörü ve stres yanıtı dizisi', kind: 'none', why: 'Bu dizideki on iki deney ucu için ayrı ayrı eğitilmiş ve kalibre edilmiş modeller gerekir; hiçbiri uygulamaya paketlenmemiştir.', info: 'Androjen, östrojen, aril hidrokarbon reseptörleri ve stres yanıtı uçları.' },
  ];

  const MAP = new Map(LIST.map((e) => [e.id, e]));
  const api = {
    CATS,
    METHODS,
    LIST,
    WHY,
    byId: (id) => MAP.get(id) || null,
    of: (cat) => LIST.filter((e) => e.cat === cat),
    /** Bir kategoride hesaplanan ve hesaplanmayan uç nokta sayısı. */
    counts: (cat) => {
      const l = api.of(cat);
      return { total: l.length, none: l.filter((e) => e.kind === 'none').length };
    },
  };

  M3D.AdmetEndpoints = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
