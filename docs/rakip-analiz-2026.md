# Rakip yazılımlara göre eksikler ve geliştirme adayları

Tarih: 26 Aralık 2026 · Uygulama sürümü: 0.47.2 · Durum: **karar bekliyor** (hiçbir madde başlanmadı)

Bu bir araştırma ve karar belgesidir. İçindeki program adları yalnız bu belgede ve geliştirme
notlarında geçer; **arayüze ve sürüm notlarına yabancı program adı yazılmaz** (kural aynen duruyor).
Rakip programlardan yalnız "hangi özellik var" bilgisi kullanıldı; metin, görsel, kod kopyalanmadı.

---

## 1. Yöntem

1. **Uygulamanın bugünkü kapsamı** `docs/calc-coverage.md` (189 satır, 150+ özellik), motor görev ve
   özellik modülleri (`engines/driver/molview_qm/tasks|props`, 45 dosya) ve arayüz modülleri
   (`js/`, 120 dosya) okunarak çıkarıldı.
2. **Rakip kümesi**, uygulamanın üç cephesine göre seçildi: kuantum kimyası ön yüzleri, moleküler
   görüntüleme/kristalografi, ilaç tasarımı ve kemoinformatik.
3. Eksikler, *zaten yapılmış olanlar düşülerek* çıkarıldı. Daha önce tamamlanan iki büyük küme
   (A1–A13 çözümleme araçları, B1–B19 sekmeler/görüntüleme/yakınsama/grafik) bu belgede **aday
   olarak tekrar edilmedi**.
4. Her aday için uygulanabilirlik, lisans durumu ve emek bu kod tabanına göre değerlendirildi.

## 2. Bugün güçlü olduğumuz yerler (aday listesinde yok)

| Alan | Durum |
|---|---|
| Yöntemler | MM, yarı ampirik, DFTB, HF/DFT, MP2+, bağlaşık kümeler, CASSCF, TD-DFT/EOM, bileşik yöntemler, göreli yöntemler, ONIOM, periyodik (1B/2B/3B) |
| İş türleri | SP, iyileştirme, kısıtlı iyileştirme, geçiş durumu, QST2/3, konik kesişim, frekans, IRC/IRCMax, tarama, polarlanabilirlik, BOMD/ADMP, counterpoise, çok adımlı iş |
| Özellikler | IR/Raman/VCD/ROA, VPT2, vibronik, rezonans Raman, NMR (GIAO/CSGT), spin–spin, duygunluk, EPR, yük çözümlemeleri, NBO, NTO, ESP, ORD/ECD, SOC, tepkinlik tanımlayıcıları |
| Çözücü | IEF-PCM, C-PCM, SMD, dengesiz/duruma özel, açık+örtük |
| Görüntüleme | Yüzeyler ve küpler, küp aritmetiği, simetri öğeleri, sterik çözümleme, çokyüzlü/halka ölçütleri, ısıl elipsoit, Miller düzlemi, toz kırınımı, Newman, stereo, kayıtlı görünümler, film |
| Veri | 27 M molekül gömülü, alt yapı ve benzerlik araması (8–10 kat hızlandırılmış), kristal veri tabanı okuma, tablo/grafik/rapor altyapısı |
| Çözümleme | Yakınsama panosu, yakınsama çalışması, dinamik çözümlemesi, grafiklerde uydurma/tepe/türev/integral, tepkime profili, ilaç benzerliği radarı, kenetlenme (Vina) |

Yani boşluk **klasik kuantum kimyası ön yüzünde değil**. Boşluklar üç yerde: (a) hız/ölçek sıçraması,
(b) ilaç tasarımı ve veri bilimi katmanı, (c) kristal/katı hal ve dalga işlevi topolojisinde
uzmanlaşmış araçlar.

---

## 3. Adaylar

Emek ölçeği: **S** ≈ 1–3 gün · **M** ≈ 1–2 hafta · **L** ≈ 3+ hafta (bu kod tabanında, testler dahil).

### A. Hız ve ölçek sıçraması

| # | Aday | Rakipte | Bizde | Emek |
|---|---|---|---|---|
| **A1** | **Makine öğrenmeli kuvvet alanı katmanı** — DFT'ye yakın doğrulukta, saniyeler mertebesinde iyileştirme, frekans ve dinamik | Materials Studio, Schrödinger, ASE tabanlı ön yüzler, Avogadro eklentileri | yok | L |
| **A2** | **Büyük ölçekli sanal tarama hattı** — 27 M kütüphaneden süzme → konformer → şekil/farmakofor → kenetlenme → yeniden puanlama → eleme tablosu | Maestro, MOE, OpenEye hattı | parçalar var (kütüphane, kenetlenme), hat yok | L |
| **A3** | **Hesap sonucu önbelleği ve parmak izi** — aynı geometri+yöntem daha önce hesaplandıysa anında dönsün | — (çoğu programda yok, bizde doğal avantaj) | yok | S |

**A1 neden en önemli madde:** 2025–2026'da moleküler sistemlerde OMol25 verisiyle eğitilmiş modeller
(MACE-OMol25, UMA-M/S, eSEN-S) geçiş durumu aramasında ve etkileşim enerjilerinde GFN2-xTB ve
AIMNet2'yi belirgin biçimde geçti; geçiş durumu aramasında iyileştirmeyle gradyan sayısı 31,5 →
5,0'a indi. Bizim için anlamı: bugün yarı ampirik düzeyde yaptığımız ön tarama adımları DFT'ye yakın
doğrulukta olur, 1000 atomluk sistemlerde frekans ve dinamik gerçekçi hale gelir, D2/D3 (fonon,
elastik) ve G2 (tepkime ağı) maddeleri ancak bununla mümkün olur.

**Lisans uyarısı (A1 için belirleyici):** MACE *kodu* MIT; ama ağırlıkların lisansı değişiyor —
MACE-MP-0 ilk sürümü MIT, MACE-OFF23 ve MACE-OMAT-0 **Academic Software License** (ticari kullanım
kısıtlı), UMA ağırlıkları **FAIR Chemistry License v1** + kullanım politikası ve indirme kapılı.
Bu yüzden önerilen tasarım: motorda **model-bağımsız bir katman** (ASE benzeri arayüz), kurulumla
gelen yalnız lisansı temiz bir varsayılan (ör. MIT ağırlıklı model), gerisi **"kendi modelini getir"**
akışı — uygulama kapılı ağırlığı asla yeniden dağıtmaz, kullanıcı kendi indirir. Bu, GPL modüllerini
`isolation.py` ile dışarıda tutan mevcut lisans hijyeniyle aynı çizgi.

### B. İlaç tasarımı ve veri bilimi katmanı

| # | Aday | Rakipte | Bizde | Emek |
|---|---|---|---|---|
| **B1** | **Farmakofor modelleme ve tarama** — özellik çıkarımı, sorgu düzenleyici, 3B eşleştirme | Maestro, MOE, LigandScout, Pharmit | yok | M |
| **B2** | **Şekil tabanlı benzerlik** — Gauss örtüşmesiyle hizalama ve puanlama (şekil + özellik rengi) | ROCS, ROSHAMBO | yok (2B benzerlik var) | M |
| **B3** | **Kenetlenme pozlarının yeniden puanlanması** — MM-GBSA tipi, poz kümeleme, etkileşim haritası | Maestro, MOE | yok | M |
| **B4** | **SAR araçları** — eşleşmiş molekül çiftleri, R-grup ayrıştırma, aktivite uçurumları, iskelet ağacı | DataWarrior, Maestro | yok | M |
| **B5** | **Kütüphane haritalama ve kümeleme** — PCA/t-SNE/UMAP, Murcko iskeletleri, çeşitlilik seçimi | DataWarrior, KNIME | yok | M |
| **B6** | **QSAR/ADMET model kurma** — uygulama içinde eğitim, çapraz doğrulama, uygulanabilirlik alanı | DataWarrior, MOE, ticari ADMET paketleri | kural tabanlı radar var, model yok | M |
| **B7** | **Sentezlenebilirlik ve retrosentez** — SA skoru, şablon tabanlı tek adım, çok adımlı ağaç | ASKCOS, AiZynthFinder (ikisi de MIT), ticari paketler | yok | M–L |

**Not:** B1'in açık kaynak karşılıkları çoğunlukla GPL (Pharmit, Pharmer) ya da akademik lisanslı;
bu yüzden şekil örtüşmesi ve farmakofor eşleştirme **kendi kodumuzla** yazılmalı (matematiği
ağır değil: Gauss hacim örtüşmesi + özellik eşleşmesi + hizalama eniyilemesi). B7'de model
dosyaları yüzlerce MB; kurulum zaten 1,17 GB olduğu için **isteğe bağlı indirme** gerekir.

### C. Klasik moleküler dinamik ve çözücü

| # | Aday | Rakipte | Bizde | Emek |
|---|---|---|---|---|
| **C1** | **Klasik kuvvet alanıyla MD** — çözücü kutusu, iyon ekleme, dengeleme, üretim koşusu | Maestro, Materials Studio, CHARMM-GUI + GROMACS/OpenMM | QM dinamiği (BOMD/ADMP) var, klasik MD yok | L |
| **C2** | **Örneklemeli serbest enerji** — metadinamik, şemsiye örneklemesi, bir koordinat boyunca profil | Maestro, Materials Studio | yok | L |
| **C3** | **Bağlanma serbest enerjisi (alşimik)** | Schrödinger FEP+ (sektörün amiral özelliği) | yok | L |

Yörünge çözümlemesi (dengeye geliş, blok hatası, otokorelasyon, RMSF, g(r), RMSD haritası) **zaten
var**; yani C1 yapıldığında çözümleme tarafı hazır. C1 kuvvet alanı atama (parametrizasyon) işini de
getirir — asıl emek orada.

### D. Kristal ve katı hal

| # | Aday | Rakipte | Bizde | Emek |
|---|---|---|---|---|
| **D1** | **Hirshfeld yüzeyi + parmak izi grafiği + boşluk analizi + enerji çerçeveleri** | CrystalExplorer | yok | M |
| **D2** | **Fononlar** — sonlu yer değiştirme, bant/DOS, ısıl özellikler, kristalde IR/Raman | Materials Studio, phonopy tabanlı ön yüzler | yok | M (A1'den sonra) |
| **D3** | **Elastik sabitler ve mekanik özellikler** — gerilim-gerinim, bulk/shear modülü | Materials Studio, VASP ön yüzleri | yok | M (A1'den sonra) |
| **D4** | **Dilim ve yüzey kurucu + adsorpsiyon** — Miller yüzeyinden dilim, vakum, adsorpsiyon bölgesi, iş fonksiyonu | Materials Studio, VESTA + ASE | Miller düzlemi gösterimi var, kurucu yok | M |
| **D5** | **Paketlenme benzerliği ve polimorf karşılaştırma; deneysel toz desenine uydurma** | Mercury | toz deseni benzetimi var, karşılaştırma yok | M |

**D1 neden çekici:** tamamen kendi kendine yeten, görsel olarak çarpıcı ve altyapısı bizde hazır —
promolekül yoğunluğu küresel atom yoğunluklarından, yüzey mevcut küp/marching-cubes makinesiyle,
parmak izi grafiği iki boyutlu histogram, boşluklar procrystal eşyüzeyi. Kristalografi yayınlarında
neredeyse standart hale gelmiş bir analiz; uygulamada hiç yok.

### E. Dalga işlevi ve etkileşim çözümlemesi

| # | Aday | Rakipte | Bizde | Emek |
|---|---|---|---|---|
| **E1** | **QTAIM topolojisi** — kritik noktalar, bağ yolları, BCP'de ρ/∇²ρ/ε, halka ve kafes noktaları, delokalizasyon indisleri | Multiwfn, AIMAll, Chemcraft | alanlar var (ELF, NCI, Laplasyen), topoloji yok | M |
| **E2** | **Enerji ayrıştırma (EDA)** — parçalar arası etkileşimin elektrostatik/Pauli/orbital/dispersiyon bileşenleri | ADF, GAMESS, Multiwfn (IQA) | yok | M |
| **E3** | **Yerel bağ çözümlemesi** — AdNDP, orbital bileşimi, Mayer/Wiberg bağ dereceleri | Multiwfn | NBO ve kısmi bağ derecesi var | S–M |

### F. Spektroskopi ve deneyle eşleştirme

| # | Aday | Rakipte | Bizde | Emek |
|---|---|---|---|---|
| **F1** | **Deneysel spektrumla otomatik eşleştirme ve NMR atama** — kayma→atom ataması, ölçek çarpanı uydurma, benzerlik skoru | GaussSum, ticari NMR paketleri | üst üste bindirme ve karşılaştırma var, atama yok | M |
| **F2** | **Kütle spektrumu parçalanma tahmini (in silico MS/MS)** | ticari MS paketleri, CFM-ID | yok | M |
| **F3** | **Katı hal NMR** — CSA tensörü, MAS kenar bantları, kuadrupolar etkiler | CASTEP/NMR paketleri | izotropik perdeleme var | M |
| **F4** | **Çekirdek seviyesi spektroskopisi (XAS/XPS)** — çekirdek deliği, kenar kayması | ORCA, ADF | yok | M |

### G. Uyarılmış durum ve tepkime keşfi

| # | Aday | Rakipte | Bizde | Emek |
|---|---|---|---|---|
| **G1** | **Doğrusal olmayan dinamik** — yüzey atlamalı dinamik, ISC/floresans ömrü, Marcus parametreleri | Newton-X, SHARC, ADF | konik kesişim ve SOC var, dinamik yok | L |
| **G2** | **Otomatik tepkime ağı keşfi** — kendiliğinden geçiş durumu arama, ürün keşfi, ağ grafiği | GRRM/AFIR, ticari paketler | NEB/QST/IRC var, otomatik keşif yok | L (A1'den sonra M) |

### H. Protein ve biyoyapılar

| # | Aday | Rakipte | Bizde | Emek |
|---|---|---|---|---|
| **H1** | **Yapı hazırlama sihirbazı** — eksik atom/yan zincir tamamlama, protonasyon durumu (pH), rotamer seçimi, mutasyon | Maestro Protein Prep, MOE, ChimeraX | kısmi (kenetlenme hazırlığı var) | M |
| **H2** | **2B ligand–protein etkileşim diyagramı** — H bağı, π istifleme, tuz köprüsü şeması | Maestro, MOE, PoseView | 3B gösterim var, 2B şema yok | S–M |
| **H3** | **Yapı hizalama ve karşılaştırma geliştirmeleri** — çoklu hizalama, zincir eşleme, B faktörü/koruma boyama | ChimeraX, PyMOL | temel hizalama var | M |

### I. İş akışı ve kurumsal yetkinlik

| # | Aday | Rakipte | Bizde | Emek |
|---|---|---|---|---|
| **I1** | **Betik konsolu ve eklenti arayüzü** — uygulama içinden betikle iş kurma, makro kaydı, kendi aracını ekleme | PyMOL, ChimeraX, Maestro, Avogadro | yok | M |
| **I2** | **Küme/HPC gönderimi** — işi uzak kuyruğa yollama, izleme, sonucu geri çekme | Maestro, Materials Studio | yerel kuyruk var | M |
| **I3** | **Yeniden üretilebilirlik paketi** — girdi/çıktı/sürüm/çevre damgası, tek dosyada paylaşılabilir hesap kaydı | AiiDA, ticari ELN tümleşikleri | protokoller ve rapor var | S–M |
| **I4** | **Python API** — motoru dışarıdan çağırma, not defteri kullanımı | ASE, PySCF doğrudan | yok (iç arayüz var) | S–M |

### J. Görsel cila

| # | Aday | Rakipte | Bizde | Emek |
|---|---|---|---|---|
| **J1** | **Zaman çizelgeli animasyon düzenleyici** — anahtar kare, kamera yolu, yayın videosu | ChimeraX, PyMOL, VMD | döndürme/tur videosu var | M |
| **J2** | **Işın izleme kalitesinde kare** — yumuşak gölge zaten var; derinlik alanı, gerçek gölge | ChimeraX, PyMOL | kısmi | M |

---

## 4. Öneri: ilk dalga

Seçim ölçütü: **uygulamanın mevcut güçlü yanlarını çarpan etkisiyle büyütmek**, bağımsız ve
bitirilebilir olmak, lisans riski taşımamak.

| Sıra | Aday | Neden ilk dalgada |
|---|---|---|
| 1 | **A1** makine öğrenmeli kuvvet alanı katmanı | Tek başına en büyük sıçrama; D2, D3, G2'yi açar, her hesabı hızlandırır. Bu oturumun ana teması olan hız isteğinin doğal devamı. |
| 2 | **D1** Hirshfeld/parmak izi/boşluk/enerji çerçeveleri | Altyapı hazır, iki hafta içinde biter, kristalografi tarafında görünür bir eksik kapanır. |
| 3 | **E1** QTAIM topolojisi | Alan hesapları zaten var; kritik nokta arama eklenince bilimsel ağırlığı yüksek bir araç tamamlanır. |
| 4 | **B4 + B5** SAR araçları ve kütüphane haritalama | 27 M molekülü gerçek bir araştırma varlığına çevirir; saf arayüz işi, motor gerekmez, hızlı sonuç. |
| 5 | **I1** betik konsolu ve eklenti arayüzü | "Profesyonel" algısının en belirleyici maddesi; sonraki her özelliği kullanıcı kendi akışına bağlayabilir. |

İkinci dalga önerisi: **B1+B2** (farmakofor + şekil), **A2** (sanal tarama hattı), **C1** (klasik MD),
**F1** (spektrum eşleştirme/atama), **H1+H2** (protein hazırlama ve 2B etkileşim şeması).

## 5. Sınırlar ve riskler

- **Kurulum boyutu:** 1,17 GB. Model ağırlığı, kuvvet alanı parametresi, MS/retrosentez modeli gibi
  büyük veriler **isteğe bağlı indirme** olmalı; kurulumla gelen veri artırılmamalı.
- **Lisans:** GPL kod ve akademik lisanslı ağırlık **paketlenemez**. `isolation.py`'deki GPL engeli
  ve Lisanslar penceresi düzeni aynen korunur. Her yeni bağımlılık için lisans satırı eklenir.
- **Kütüphane kuralları:** patlayıcı/kimyasal savaş ajanı dışlama kuralları (`tools/xl/rules.json`,
  `suz.py`) yeni hiçbir veri kümesinde gevşetilmez.
- **Veri güvenliği:** kullanıcı verisi kurulum klasörüne yazılmaz, güncellemede taşınır; yeni her
  saklama alanı için geri yükleme yolu sınanır.
- **Doğrulama:** her bilimsel araç için bilinen değerlerle birim testi (yayımlanmış referans
  değerler), her ekran için uçtan uca test; Mac ve Windows yalnız CI'da sınanabilir.
- **Arayüz dili:** yabancı program adı arayüze ve sürüm notuna girmez; bilimsel terim ve literatür
  atıfı serbest.

## 6. Kaynaklar

- MLIP temel modelleri ve geçiş durumu başarımı: [Reliable and Efficient Automated Transition-State
  Searches with Machine-Learned Interatomic Potentials](https://arxiv.org/pdf/2604.00405) ·
  [Six Open Questions in MLIP Foundation Models](https://arxiv.org/html/2606.07327v1) ·
  [UMA: A Family of Universal Models for Atoms](https://arxiv.org/pdf/2506.23971v2)
- Kovalent olmayan etkileşimlerde MLIP karşılaştırması:
  [Critical benchmarking of machine-learned interatomic potentials](https://iopscience.iop.org/article/10.1088/2632-2153/aea39f/pdf)
- Kristal iyileştirmede MLIP karşılaştırması:
  [Benchmarking machine learning force fields for geometry optimization of molecular crystals](http://pubs.rsc.org/RA/article-lookup/doi/10.1039/D6RA08562H)
- Model lisansları: [MACE foundation models (ASL/MIT ayrımı)](https://mace-docs.readthedocs.io/en/latest/guide/foundation_models.html) ·
  [fairchem modelleri ve FAIR Chemistry License](https://fair-chem.github.io/models) ·
  [fairchem-core](https://pypi.org/project/fairchem-core/)
- Hirshfeld yüzeyi, parmak izi, boşluk ve enerji çerçeveleri:
  [CrystalExplorer program makalesi (IUCr 2021)](https://journals.iucr.org/j/issues/2021/03/00/oc5008/) ·
  [Hirshfeld yüzeyi, NCI ve etkileşim enerjileriyle paketlenme analizi](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6399703/) ·
  [Boşluk ve enerji çerçevesi örneği](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11223713/)
- Dalga işlevi analizi kapsamı: [Multiwfn hızlı başlangıç](https://glab.cchem.berkeley.edu/mgcf/Multiwfn_quick_start.pdf) ·
  [Multiwfn lisans ve modül listesi](https://github.com/foxtran/MultiWFN)
- Şekil/farmakofor araçları ve lisansları:
  [ROSHAMBO: açık kaynak hizalama ve 3B benzerlik](https://www.cambridge.org/engage/coe/article-details/668d3fd7c9c6a5c07ac37033) ·
  [ROCS (ticari karşılaştırma noktası)](https://eyesopen.com/rocs)
- Retrosentez: [AiZynthFinder (MIT)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7672904/) ·
  [AiZynthFinder 4.0](https://link.springer.com/article/10.1186/s13321-024-00860-x) ·
  [ASKCOS (MIT)](https://arxiv.org/abs/2501.01835v1)
