# İkinci tur: yeni rakip yazılım kümesi ve geliştirme adayları

Tarih: 27 Aralık 2026 · Uygulama sürümü: 0.49.1 · Durum: **karar bekliyor** (hiçbir madde başlanmadı)

Bu, `docs/rakip-analiz-2026.md` belgesinin devamıdır. İlk belge üç cepheye bakmıştı: kuantum kimyası
ön yüzleri, moleküler görüntüleme/kristalografi, ilaç tasarımı ve kemoinformatik. Bu belge
**o kümeye girmeyen yazılımlara** bakar: analitik kimya veri işleme, kinetik ve tepkime mühendisliği,
fiziksel özellik ve süreç kimyası, iyonlaşma/tür tahmini, yapı kurucular, yapay zekâ destekli
tasarım, otomatik keşif, veri kaynakları ve deney tasarımı.

Kural aynen duruyor: **program adları yalnız bu belgede ve geliştirme notlarında geçer**; arayüze ve
sürüm notlarına yabancı program adı yazılmaz. Rakiplerden yalnız "hangi özellik var" bilgisi
alınmıştır; metin, görsel, kod kopyalanmamıştır.

---

## 1. İlk belgeden bu yana ne yapıldı

| İlk belgedeki madde | Durum |
|---|---|
| A1 Öğrenmeli kuvvet alanı katmanı | **Yapıldı** (0.48.0) — model-bağımsız motor, "kendi modelini getir" |
| D1 Hirshfeld yüzeyi, parmak izi, boşluk, enerji çerçeveleri | **Yapıldı** (0.48.0) |
| E1 QTAIM topolojisi | **Yapıldı** (0.49.0) |
| B4 SAR araçları + B5 kütüphane haritalama | **Yapıldı** (0.49.0) |
| I1 Betik konsolu ve eklenti arayüzü | **Yapıldı** (0.49.0) |

İlk belgeden **bekleyenler** (bu belgede tekrar edilmedi, hâlâ geçerli adaylar): A2 sanal tarama
hattı, A3 hesap önbelleği, B1 farmakofor, B2 şekil benzerliği, B3 poz yeniden puanlama, B6 QSAR
model kurma, B7 retrosentez, C1–C3 klasik MD ve serbest enerji, D2 fonon, D3 elastik sabitler,
D4 dilim/yüzey kurucu, D5 polimorf karşılaştırma, E2 enerji ayrıştırma, E3 yerel bağ çözümlemesi,
F1–F4 spektroskopi eşleştirme/katı hal NMR/XAS, G1 yüzey atlamalı dinamik, G2 tepkime ağı keşfi,
H1–H3 protein araçları, I2 HPC, I3 yeniden üretilebilirlik paketi, I4 Python API, J1–J2 görsel cila.

## 2. Bu turda bakılan yeni rakip kümeleri

| Cephe | Bakılan yazılım türü |
|---|---|
| Analitik veri işleme | NMR işleme ve otomatik yapı doğrulama (Mnova/Mnova Verify, TopSpin), MS kimlik tayini (SIRIUS/CSI:FingerID, mzMine), yapı aydınlatma (CASE: ACD/Structure Elucidator) |
| Kinetik | TST/VTST hız sabiti araçları (KiSThelP), master denklem çözücüleri (MESMER), kinetik model çözümü (Cantera, COPASI) |
| Süreç ve fiziksel özellik | Çözücü taraması ve aktiflik katsayısı (COSMOtherm, openCOSMO-RS 24a, OpenSPGen), grup katkısı tahmini (Joback tabanlı araçlar, UNIFAC, MLPROP) |
| İyonlaşma ve tür | pKa ve protonasyon durumu (Epik 7, ACD, Chemaxon; açık: MolGpKa, pKaSolver, QupKake, Uni-pKa/AcepKa) |
| Yapı kurucular | Membran/polimer/nanoyapı/çok bileşenli kurucular (CHARMM-GUI Multicomponent Assembler, Polymer Builder, Nanomaterial Modeler), polimer bilişimi (Polymer Genome, PolyNet, PolyGraphPy, PolyMon) |
| Yapay zekâ destekli tasarım | Ko-katlama ve afinite (Boltz-2, MIT lisansı), üretken tasarım, retrosentez (AiZynthFinder 4, ASKCOS 2026.x, MIT), serbest enerji (OpenFE) |
| Otomatik keşif | Tepkime ağı keşfi ve ağ arayüzü (SCINE Chemoton + Heron), kristal yapı tahmini (BOMLIP-CSP, CSP-MACE) |
| Veri ve birlikte çalışabilirlik | Açık veri API'leri (OPTIMADE, Materials Project, NOMAD), görüntüden yapı tanıma (DECIMER, MolScribe, OSRA) |
| Deney tarafı | Deney tasarımı ve Bayesçi optimizasyon (EDBO+, RoboChem-Flex), ELN (Chemotion, ticari paketler) |

Yöntem: her cephe için 2025–2026 yayınları ve ürün sayfaları tarandı; adaylar **bizde zaten olan**
düşülerek çıkarıldı (ör. kenetlenme, kütle spektrumu benzetimi, izotop deseni, spektrum
karşılaştırma, termokimya, yörünge çözümlemesi, protokoller, rapor, çalışma alanı zaten var).

---

## 3. Adaylar

Emek ölçeği: **S** ≈ 1–3 gün · **M** ≈ 1–2 hafta · **L** ≈ 3+ hafta (bu kod tabanında, testler dahil).
Risk sütunu: lisans, veri boyutu ya da bilimsel doğrulama zorluğu.

### K. Analitik veri işleme ve deneyle eşleştirme

| # | Aday | Rakipte | Bizde | Emek | Risk |
|---|---|---|---|---|---|
| **K1** | **Ham NMR verisi işleme** — FID/JCAMP-DX okuma, Fourier, faz ve temel çizgi düzeltme, integral, tepe seçimi, çoklu yapı | Mnova, TopSpin | yalnız benzetim ve karşılaştırma var | M | düşük |
| **K2** | **Otomatik yapı doğrulama ve skor** — önerilen yapı ile ölçülen spektrumun uyumunu puanla, atamayı göster, toplu kuyruk (yüz molekülü tek seferde) | Mnova Verify | yok | M | düşük (tahmin motoru bizde) |
| **K3** | **Yapı aydınlatma (aday üretme)** — formül + spektrum verisinden aday yapı üret ve sırala | ACD/Structure Elucidator; MS tarafında SIRIUS+CSI:FingerID | yok | L | orta (arama uzayı, doğrulama) |
| **K4** | **MS/MS parçalanma ağacı ve kütüphane eşleştirme** — ölçülen MS/MS'ten formül ve aday yapı | SIRIUS 4+ (AGPL, ticari abonelik) | kütle spektrumu benzetimi ve izotop deseni var | M–L | orta (eğitim verisi yok; kural tabanlı yol seçilir) |
| **K5** | **qNMR miktar tayini** — iç standartla saflık/derişim, belirsizlik | Mnova qNMR eklentisi | laboratuvar hesaplayıcıları var | S–M | düşük |

**Neden önemli:** uygulama bugün hesap tarafında güçlü, **ölçüm tarafında** zayıf. K1+K2 birlikte,
"hesapladım → ölçtüm → uyuyor mu?" döngüsünü kapatır; bu, deneyci kullanıcı için en görünür eksik.

### L. Kinetik ve tepkime mühendisliği

| # | Aday | Rakipte | Bizde | Emek | Risk |
|---|---|---|---|---|---|
| **L1** | **Hız sabiti hesabı** — TST, VTST, Eckart/Wigner tünelleme, RRKM; sıcaklığa göre k(T), Arrhenius/Eyring uydurma, aktivasyon parametreleri | KiSThelP | geçiş durumu, IRC, frekans ve termokimya var; hız sabiti yok | M | düşük |
| **L2** | **Master denklem** — çok kuyulu sistemde basınca bağlı k(T,P), düşük basınç limiti, çarpışma modeli | MESMER | yok | M–L | orta (sayısal kararlılık) |
| **L3** | **Kinetik model çözümü** — hesaplanan hız sabitleriyle derişim–zaman eğrisi, duyarlılık ve akı çözümlemesi, deneysel eğriye uydurma | Cantera, COPASI, ticari süreç paketleri | yok | M | düşük |
| **L4** | **Mikrokinetik (yüzey)** — yüzey tepkimeleri, kapsama, dönüşüm sıklığı | CatMAP, Zacros | yok | L | orta (periyodik yüzey verisi gerekir) |

**Neden çekici:** L1+L3 **yeni motor işi gerektirmez** — bugün ürettiğimiz frekans, termokimya ve
geçiş durumu verisinin üstüne oturur. Rakiplerde bu ayrı bir program; bizde tek pencere olur.

### M. Fiziksel özellik ve süreç kimyası

| # | Aday | Rakipte | Bizde | Emek | Risk |
|---|---|---|---|---|---|
| **M1** | **σ-profil ve çözücü taraması** — COSMO yüzey yüklerinden σ-profil, aktiflik katsayısı, çözünürlük, dağılım katsayısı, 100+ çözücüde sıralama | COSMOtherm; açık: openCOSMO-RS 24a, OpenSPGen | PCM/SMD var, çözücü taraması yok | L | orta (parametre seti ve doğrulama) |
| **M2** | **Grup katkısı özellik tahmini** — kaynama/erime noktası, kritik sabitler, buhar basıncı, viskozite, parlama noktası | Joback tabanlı araçlar, süreç simülatörleri | yok | S–M | düşük (yöntemler yayımlanmış) |
| **M3** | **Karışım dengesi** — aktiflik katsayısıyla sıvı–buhar dengesi, azeotrop, karışabilirlik | UNIFAC tabanlı araçlar | karışım güvenlik sınıflandırması var | M | düşük |
| **M4** | **Kristalleşme ve çözünürlük eğrisi** — sıcaklığa göre çözünürlük, çözücü seçimi, ideal çözünürlük + düzeltme | ticari katı hal paketleri | tek noktalı çözünürlük tahmini var | M | orta |

### N. İyonlaşma, tür ve dağılım

| # | Aday | Rakipte | Bizde | Emek | Risk |
|---|---|---|---|---|---|
| **N1** | **pKa tahmini** — hızlı (kural/parça tabanlı) + doğru (QM termodinamik döngü: optimizasyon + çözücü + serbest enerji) | Epik 7, ACD, Chemaxon; açık: MolGpKa, QupKake, Uni-pKa | yok | M | düşük (QM yolu bizde hazır) |
| **N2** | **Protonasyon durumu ve mikro-tür dağılımı** — pH'a göre baskın tür, yük dağılım eğrisi, kenetlenme ve hesaba doğru türle girme | Epik, AcepKa (3 M'den çok mikro-tür) | yok | M | düşük |
| **N3** | **Tautomer sayımı ve sıralama** — kural tabanlı üretim, QM ile enerji sıralaması, baskın tautomerle devam | Epik, ticari paketler | yok | M | düşük |
| **N4** | **logD ve pH'a bağlı dağılım** | ticari ADMET paketleri | logP var | S | düşük |

**Neden önemli:** pKa ve tautomer, hem ilaç tarafının hem de hesap doğruluğunun **sessiz hatası**:
yanlış protonasyonla yapılan her hesap yanlıştır. Bizde bugün bu adım hiç yok.

### O. Yapı kurucular

| # | Aday | Rakipte | Bizde | Emek | Risk |
|---|---|---|---|---|---|
| **O1** | **Polimer kurucu** — monomerden zincir, taktisite, molekül ağırlığı dağılımı, çapraz bağ, amorf hücre | CHARMM-GUI Polymer Builder, ticari malzeme paketleri | yok | M | düşük |
| **O2** | **Dilim/yüzey kurucu + adsorpsiyon** (ilk belgede D4) — Miller yüzeyinden dilim, vakum, bölge tarama, iş fonksiyonu | ticari malzeme paketleri | Miller düzlemi gösterimi var | M | düşük |
| **O3** | **Çözücü kutusu ve paketleme** — kutu doldurma, iyon ekleme, yoğunluk hedefi, periyodik kutu | CHARMM-GUI, paketleme araçları | yok | M | düşük (klasik MD'siz de işe yarar: küme hesapları) |
| **O4** | **Nanoyapı kurucu** — nanotüp, fulleren, nanoparçacık, kenar doyurma | ticari paketler, CHARMM-GUI Nanomaterial Modeler | nanotüp kısmen (periyodik tarafta) | S–M | düşük |
| **O5** | **Membran ve biyoyapı kurucu** | CHARMM-GUI Membrane/Bicelle Builder | yok | L | orta (lipit kütüphanesi gerekir) |

### P. Yapay zekâ destekli tasarım (hepsi "kendi modelini getir" çizgisinde)

| # | Aday | Rakipte | Bizde | Emek | Risk |
|---|---|---|---|---|---|
| **P1** | **Ko-katlama ve afinite tahmini** — protein+ligand yapısı ve bağlanma puanı | Boltz-2 (MIT; ağırlık ve kod açık), ticari paketler | kenetlenme var | M (arayüz) + ağırlık kullanıcıdan | orta (GPU ve 1 GB+ ağırlık; kurulum dosyasına konmaz) |
| **P2** | **Üretken molekül tasarımı** — hedefe göre yeni molekül üretimi, çok amaçlı puanlama | REINVENT ve benzerleri | yok | M–L | orta (model ağırlığı; dışlama kuralları şart) |
| **P3** | **Retrosentez** (ilk belgede B7) | AiZynthFinder 4, ASKCOS 2026.x (MIT) | yok | M–L | orta (şablon ve satın alınabilirlik verisi, yüzlerce MB) |
| **P4** | **Sentezlenebilirlik puanı** | çoğu paket | yok | S | düşük (yayımlanmış puanlama) |

**Uyarı:** P1–P3'te kurulum dosyası büyütülmez; ağırlık ve veri **isteğe bağlı ek paket** ya da
kullanıcının kendi dosyası olur. Üretken tasarımda `tools/xl/rules.json` dışlama kuralları
üretilen her moleküle de uygulanır.

### R. Otomatik keşif, iş akışı ve yeniden üretilebilirlik

| # | Aday | Rakipte | Bizde | Emek | Risk |
|---|---|---|---|---|---|
| **R1** | **Tepkime ağı keşfi + ağ arayüzü** — kendiliğinden geçiş durumu arama, ağda yol seçme, keşfi "direksiyondan" yönlendirme, protokolü dosyaya alma | SCINE Chemoton + Heron | NEB/QST/IRC var, keşif yok | L (öğrenmeli kuvvet alanı sayesinde artık gerçekçi) | orta |
| **R2** | **Kristal yapı tahmini** — üretim, sıralama, öğrenmeli potansiyelle eleme, polimorf havuzu | BOMLIP-CSP, CSP-MACE (2026 yayınları), ticari paketler | kristal okuma ve çözümleme var | L | yüksek (hesap maliyeti) |
| **R3** | **Python API ve not defteri** (ilk belgede I4) — betik konsolu geldiğine göre maliyeti düştü | ASE tabanlı akışlar | betik konsolu var (uygulama içi) | S–M | düşük |
| **R4** | **HPC/küme gönderimi** (I2) | ticari paketler | yerel kuyruk var | M | orta (SSH/zamanlayıcı çeşitliliği) |
| **R5** | **Yeniden üretilebilirlik paketi** (I3) — girdi/çıktı/sürüm/çevre damgası tek dosyada | iş akışı motorları | protokol ve rapor var | S–M | düşük |

### S. Veri kaynakları ve birlikte çalışabilirlik

| # | Aday | Rakipte | Bizde | Emek | Risk |
|---|---|---|---|---|---|
| **S1** | **Görüntüden yapı tanıma (OCSR)** — makaledeki/ekran görüntüsündeki yapıyı çizime ve SMILES'e çevir | DECIMER, MolScribe, OSRA | yok | M | orta (doğruluk %60–93; ya ağırlık gerekir ya klasik vektör yolu) |
| **S2** | **Açık veri API'leri** — malzeme ve yapı veri tabanlarından isteğe bağlı çevrimiçi arama (OPTIMADE benzeri ortak arayüz) | malzeme paketleri | kristal veri tabanı okuma var, çevrimdışı | S–M | düşük (çevrimdışı çalışma bozulmamalı) |
| **S3** | **Dosya biçimi genişletme** — eksik giriş/çıkış biçimleri, toplu dönüştürücü | her paket | geniş ama tam değil | S | düşük |
| **S4** | **PDF/makale eki okuma** — ekten yapı ve tablo çıkarma | ticari ELN'ler | yok | M | orta |

### T. Deney tasarımı ve laboratuvar tarafı

| # | Aday | Rakipte | Bizde | Emek | Risk |
|---|---|---|---|---|---|
| **T1** | **Deney tasarımı (DoE)** — tam/kesirli faktöriyel, merkezi bileşik, Latin hiperküp; etki ve etkileşim grafikleri | istatistik paketleri, süreç kimyası araçları | yok | S–M | düşük (saf matematik) |
| **T2** | **Bayesçi deney optimizasyonu** — kategorik + sürekli değişkenle sıradaki deneyi öner, belirsizlik göster, toplu öneri | EDBO+, kendi kendine süren laboratuvar yazılımları | yok | M | düşük |
| **T3** | **Kalibrasyon ve belirsizlik** — doğrusal/ağırlıklı regresyon, LOD/LOQ, geri kazanım | analitik paketler | grafik uydurma var | S | düşük |
| **T4** | **Numune ve parti kaydı** | ELN'ler | çalışma alanı, protokol, rapor var | M | düşük (kapsam riski) |

---

## 4. Öneri: E dalgası (beş madde)

Seçim ölçütü, ilk belgedekiyle aynı: **mevcut güçlü yanları çarpan etkisiyle büyütmek**, bağımsız
bitirilebilir olmak, lisans ve veri boyutu riski taşımamak. Üçü "bizde zaten duran veriyi işe
çeviren" maddeler; ikisi yeni bir kullanıcı kitlesi açıyor.

| Sıra | Madde | Neden | Emek |
|---|---|---|---|
| **E1** | **L1 + L3 Kinetik paketi** — hız sabiti (TST/VTST/tünelleme/RRKM), k(T) eğrisi, Arrhenius/Eyring uydurma, kinetik model çözümü ve deneysel eğriye uydurma | Yeni motor işi yok: frekans + termokimya + geçiş durumu verisi hazır. Rakiplerde ayrı program; bizde tek pencere. Tepkime profili düzenleyicisiyle doğrudan birleşir. | M |
| **E2** | **N1–N3 pKa, protonasyon durumu, tautomer** | Hesap doğruluğunun sessiz hatası; ilaç ve çözelti kimyası için zorunlu adım. Hızlı (kural) + doğru (QM döngüsü) iki yol, ikisi de bizde yapılabilir. | M |
| **E3** | **K1 + K2 Ham spektrum işleme ve otomatik yapı doğrulama** | "Hesapladım → ölçtüm → uyuyor mu?" döngüsünü kapatır; NMR tahmin motoru zaten bizde, eksik olan ham veri okuma ve puanlama. Deneyci kullanıcı için en görünür kazanç. | M–L |
| **E4** | **O1 + O2 + O3 Yapı kurucular** (polimer, dilim/yüzey + adsorpsiyon, çözücü kutusu) | Öğrenmeli kuvvet alanı geldiği için bu sistemler artık hesaplanabilir; kurucular olmadan o güç kullanılamıyor. Malzeme tarafını açar. | M |
| **E5** | **T1 + T2 Deney tasarımı ve Bayesçi optimizasyon** | Saf matematik, bağımlılık yok, tablo ve grafik altyapısı hazır. Laboratuvar kullanıcısına doğrudan değer; rakiplerin çoğunda bu ayrı bir istatistik paketi. | S–M |

**Sürüm planı önerisi:** 0.50.0 → E1 + E5 · 0.51.0 → E2 + E4 · 0.52.0 → E3.

**Alternatif ağır dalga** (daha çarpıcı ama daha riskli): R1 tepkime ağı keşfi + M1 σ-profil çözücü
taraması + A2 sanal tarama hattı. Üçü de L; biri bile tek başına bir sürüm demek.

**Hızlı kazanımlar** (bir dalgaya sığdırılabilir, her biri S): M2 grup katkısı özellik tahmini,
N4 logD, P4 sentezlenebilirlik puanı, R5 yeniden üretilebilirlik damgası, S3 dosya biçimleri,
T3 kalibrasyon, A3 hesap önbelleği.

---

## 5. Sınırlar ve riskler

- **Lisans:** Üretken tasarım, retrosentez ve ko-katlama modellerinin **ağırlıkları** paketlenmez;
  kod MIT olsa bile ağırlığın lisansı ayrıdır. Çizgi, öğrenmeli kuvvet alanındaki çizginin aynısı:
  model-bağımsız katman + "kendi modelini getir". GPL kod (ör. bazı MS ve farmakofor araçları)
  alınmaz; `isolation.py` engeli korunur.
- **Veri boyutu:** Kurulum zaten 1,17 GB. Retrosentez şablonları, spektrum kütüphaneleri ve model
  ağırlıkları yalnız **isteğe bağlı ek paket** olabilir.
- **Çevrimdışı çalışma:** S2'deki çevrimiçi aramalar varsayılan kapalı olmalı; uygulamanın
  internetsiz çalışma sözü bozulmaz.
- **Bilimsel doğrulama:** Her madde yayımlanmış değerle sınanmalı — hız sabitleri için literatürdeki
  Arrhenius parametreleri, pKa için ölçülmüş set, σ-profil için bilinen dağılım katsayıları,
  DoE için sentetik yanıt yüzeyi.
- **Kapsam riski:** T4 (numune/parti kaydı) ve S4 (makale eki okuma) uygulamayı laboratuvar
  bilişim sistemine doğru çeker; bu, bugünkü odağı dağıtabilir — önerilmiyor.
- **Güvenlik:** Üretilen ya da içe aktarılan her molekül, mevcut dışlama kurallarından geçer.

## 6. Kaynaklar

2025–2026 yayınları ve ürün belgeleri (erişim: 27 Aralık 2026):

- Kinetik: KiSThelP (J. Comput. Chem. 2014, 35, 82; DOI 10.1002/jcc.23470), MESMER master denklem
  çözücüsü; 2026 tarihli TMC-1 kinetik çalışması iki aracı birlikte kullanıyor (arXiv:2604.21892).
- pKa: "Benchmark of pKa prediction methods", J. Chem. Inf. Model. 2026 (ACD, Chemaxon, Epik,
  MolGpKa, pKaSolver, QupKake, Uni-pKa); Uni-pKa/AcepKa (arXiv:2604.00841); Epik 7 (ChemRxiv 2023).
- Çözücü/σ-profil: openCOSMO-RS 24a (arXiv:2407.03434), OpenSPGen (Digital Discovery 2025,
  DOI 10.1039/d5dd00087d), MLPROP (arXiv:2504.05970).
- Analitik: Mnova Verify ürün sayfası (puanlama ve toplu kip), SIRIUS 4 (Nat. Methods 2019,
  DOI 10.1038/s41592-019-0344-8) ve COSMIC güven puanı (Nat. Methods 2022).
- Kurucular: CHARMM-GUI Multicomponent Assembler (Nat. Commun. 2024, DOI 10.1038/s41467-024-49700-4),
  Polymer Builder, Bicelle Builder (2025).
- Yapay zekâ: Boltz-2 (MIT lisansı, kod ve ağırlık açık; FEP+ ölçütünde OpenFE'ye yakın, ~1000 kat
  hızlı), OpenFE (açık kaynak RBFE araç takımı), AiZynthFinder 4 (J. Cheminform. 2024,
  DOI 10.1186/s13321-024-00860-x), ASKCOS 2026.01/04/07 sürüm notları (MIT).
- Keşif: SCINE Heron (arXiv:2406.09541) ve SCINE genel (arXiv:2403.02865).
- Kristal yapı tahmini: BOMLIP-CSP (Digital Discovery 2026, DOI 10.1039/d6dd00016a),
  CSP-MACE (arXiv:2605.28905), evrensel potansiyel ölçütü (arXiv:2602.23515).
- Polimer: PolyGraphPy (arXiv:2606.06415), PolyMon (arXiv:2603.13303), PolyNet (Nottingham, 2026).
- Deney tasarımı: "Bayesian optimization for chemical reactions" (Chem. Soc. Rev. 2026,
  DOI 10.1039/d5cs00962f), EDBO+ (JACS 2022), RoboChem-Flex (Nat. Synth. 2026).
- Görüntüden yapı: DECIMER.ai, MolScribe (arXiv:2205.14311), OSRA; patent görüntüsü ölçütü
  (Digital Discovery 2024, DOI 10.1039/d3dd00228d).

Not: bazı alanlarda 2026 sürüm notlarına doğrudan erişilemedi (ör. SIRIUS'un son sürümü,
openCOSMO-RS'in 2026 sürümü). Bu maddelerde yazılanlar en son erişilebilen yayına dayanıyor;
uygulama kararını etkileyecek bir şey değil, çünkü hiçbirinin kodu alınmayacak.
