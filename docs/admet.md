# ADMET çalışma ekranı

Bu ekran, açık moleküle ait fizikokimyasal özellikleri, ilaç benzerliği süzgeçlerini ve emilim,
dağılım, metabolizma, atılım, toksisite (ADMET) uç noktalarını tek sayfada toplar. Görünüm
düğmelerindeki **ADMET** sekmesiyle açılır; sayfa açıkken uygulamanın öteki panelleri gizlenir
(başlıktaki **Ekran** menüsünden geri açılır).

## Temel kural: uydurma sonuç yok

* Her satır **ya hesaplanır ya da "Hesaplanmadı" olarak görünür.** Hesaplanmayan satırın değeri
  boştur (sıfır değil) ve satırın ayrıntısında *neden* hesaplanmadığı yazar.
* Doğrudan hesaplanan tanımlayıcılar (kütle, TPSA, logP…) **makine öğrenmesi tahmini diye
  sunulmaz**; yöntem sütununda "Yapıdan doğrudan hesap" yazar.
* Yayımlanmış denklem ve kurallar kaynaklarıyla birlikte verilir. Satıra tıklayınca açılan
  ayrıntıda yöntem kartı vardır: nasıl hesaplandığı, kaynağı, sınırları, kapsamı ve kapsam dışı
  durumlar.
* Renkli nokta yalnız **eşiği yayımlanmış** uç noktalarda çıkar. Eşiği olmayan satır renksizdir.
* Kestirimler deneysel ölçüm, klinik karar ya da ilaç güvenliği sonucu değildir; sayfanın
  başında bu uyarı sürekli görünür ve dışa aktarılan her dosyaya da yazılır.

## Hesaplanan uç noktalar ve yöntemleri

| Küme | Uç noktalar | Yöntem ve kaynak |
|---|---|---|
| Fizikokimyasal | formül, kütle, tam kütle, atom/bağ sayıları, yük, verici/alıcı, TPSA, logP, molar kırılma, dönebilen bağ, halka ve heteroatom sayıları, Fsp³, stereomerkez, yüzey alanı | Molekül çizgesinden doğrudan hesap |
| İlaç benzerliği | QED | Bickerton ve ark., Nature Chem. 4, 90 (2012) |
| Çözünürlük | log S, mg/L karşılığı | Delaney tipi dört terimli doğrusal model (ortalama mutlak hata ~0,7 log birimi) |
| İyonlaşma | logD (pH), en asidik/en bazik pKa, izoelektrik nokta | Hammett–Taft kural tabanlı kestirim, ±1 pKa |
| Süzgeçler | Beşler kuralı (Lipinski 1997), ağızdan biyoyararlanım ölçütleri (Veber 2002), nitelikli aralık süzgeci (Ghose 1999), pasif emilim bölgesi (Egan 2000), ilaç benzeri yapı süzgeci (Muegge 2001), üçler kuralı (Congreve 2003) | Ölçüt listeleri; ihlal edilen ölçütler ayrıntıda tek tek yazar |
| Uyarılar | yaygın girişim uyarıları, istenmeyen gruplar, genotoksisite/kanserojenlik uyarıları, biyoaktivasyon uyarıları | Yayımlanmış alt yapı kalıpları (`data/rules/alerts.json` ve mekanizma temelli kural kümesi) |
| Emilim | mide-bağırsak pasif bölgesi, ağızdan alıma uygunluk, deri geçirgenliği log Kp | Egan/Veber ölçütleri; Potts ve Guy (1992) iki terimli model |
| Dağılım | merkezî sinir sistemi çok ölçütlü puanı (0–6), beyne geçiş göstergeleri | Wager ve ark., ACS Chem. Neurosci. 1, 435 (2010), Tablo 1 |
| Toksisite | sucul akut kategori, balık LC50, biyobirikim ön-elemesi | Temel narkoz denklemi (logKow ≤ 5 alanı), küresel uyumlaştırılmış sınıflandırma sınırları |

## Hesaplanmayan uç noktalar (ve nedeni)

Aşağıdaki uç noktalar listede görünür ama **sayı üretilmez**:

* **Eğitilmiş model gerektirenler:** bağırsak/böbrek hücre tabakası geçirgenliği, yapay zar
  geçirgenliği, insan bağırsak emilimi, ağızdan biyoyararlanım, dışa atım pompası substratı ve
  engelleyicisi, plazma proteinine bağlanma, serbest kesir, dağılım hacmi, kan-beyin bariyeri
  olasılığı, kan/plazma oranı, bütün enzim alt tipi engelleyici/substrat uçları, mikrozomal
  kararlılık, içsel klirens, toplam ve böbrek klirensi, yarı ömür, böbrek taşıyıcısı, idrarla
  atılan kesir, kalp potasyum kanalı engellemesi, bakteriyel mutajenite olasılığı, karaciğer
  hasarı, kanserojenite, LD50, en yüksek tolere edilen doz, deri duyarlılaştırma, solunum
  toksisitesi, hücre toksisitesi, çekirdek reseptörü dizisi.
  *Neden:* doğrulanmış model ağırlığı kuruluma paketlenmez (lisans ve boyut) ve yapılar çevrimiçi
  bir servise gönderilmez. Kalibre edilmemiş bir sayı üretmek yanıltıcı olurdu.
* **Sentetik erişilebilirlik puanı:** milyonlarca bileşikten çıkarılmış parça sıklığı tablosu
  gerekir; bu tablo kuruluma konmamıştır.
* **Metabolit kestirimi:** ayrı bir tepkime kuralı kümesi ve doğrulama gerekir.
* **Emilim haritasındaki elips bölgeleri:** yayımlanmış elipslerin katsayıları özgün kaynaktan
  doğrulanamadığı için çizilmez; yerine yalnız yayımlanmış eşik çizgileri (TPSA 131,6 / 140 / 90,
  logP 5 / 5,88) gösterilir.

## Ekranın bölümleri

* **Sol sütun — Özet:** yapı standardizasyonu uyarıları (tuz/çözücü parçası, belirsiz stereomerkez,
  yüklü yapı), 2B yapı, ad/formül/SMILES/InChIKey/kütle/yük/stereomerkez ve özellik radarı
  (Daina, Michielin, Zoete 2017 aralıkları) ile açıklamalı gösterge. Eksik değer sıfır sayılmaz,
  eksen boş bırakılır.
* **Sağ sütun üstü:** açık yapının SMILES'i ve hızlı **CSV indir** düğmesi.
* **Sonuç tabloları:** yedi bölüm (fizikokimyasal, ilaç benzerliği, emilim, dağılım, metabolizma,
  atılım, toksisite), her biri renkli başlık bandı taşıyan bir kart. Başlıkta "hesaplanan / toplam"
  sayısı, kaygı ve "hesaplanmadı" rozetleri vardır. Satırlar geniş ekranda iki-üç sütuna yayılır:
  **uç nokta · sonuç · renkli durum noktası · "?" düğmesi.** Satıra (ya da "?" düğmesine) tıklanınca
  — klavyeyle Enter/Boşluk — yöntem kartı açılır.
* **Kural radarları:** Beşler kuralı, ağızdan biyoyararlanım ölçütleri, pasif emilim bölgesi,
  nitelikli aralık süzgeci, ilaç benzeri yapı süzgeci ve üçler kuralı için ayrı radar. Yeşil bant
  ölçütün **yayımlanmış** alt/üst sınırıdır, mavi çokgen molekülün değerleridir; altındaki listede
  her eksenin değeri, aralığı ve uygunluğu (✓/✗) yazar. Değeri olmayan eksen çizilmez.
* **Süzgeçler:** Hepsi · Hesaplananlar · Kaygı verenler · Hesaplanmayanlar, ve uç nokta arama.
* **Grafikler:** emilim haritası (logP–TPSA, yayımlanmış eşik çizgileriyle) ve toksisite özeti.
* **Toplu tarama sekmesi:** satır başına bir yapı (SMILES, isterseniz ad) yapıştırılır ya da
  dosyadan alınır (en çok 500 satır). Her yapı için aynı uç noktalar aynı yöntemlerle hesaplanır;
  sonuç tablosu sütuna göre sıralanır, isteğe bağlı ısı haritası bir sütunun kendi en küçük ve en
  büyük değeri arasında boyar. Okunamayan yapı satırda hata olarak görünür, atlanmaz.
* **pH seçimi:** Ekran menüsünden 7,4 (kan), 6,5 (bağırsak), 2,0 (mide). logD ve pH'a bağlı
  satırlar bu değere göre yeniden hesaplanır.

## Dışa aktarma

* **CSV:** her uç nokta için kimlik, ad, kategori, sonuç, birim, durum, bayrak, uygulanabilirlik
  alanı, yöntem, kaynak, eşik ve (hesaplanmadıysa) neden. Dosyanın başında uyarı notu ve sürüm
  satırı bulunur.
* **JSON:** aynı alanlar, ayrıca ham tanımlayıcılar, yöntem kartları ve sayaçlar.
* **PDF / Rapora ekle:** bölüm bölüm tablolar, hesaplanmayan uç noktaların listesi ve kullanılan
  yöntemlerin kaynakçası.
* **Toplu tarama CSV:** seçilen sütunlarla bütün satırlar.

## Sınırlar

* Yapı standardizasyonu (tuz ayırma, tautomer ve protonasyon seçimi) kullanıcıya bırakılmıştır:
  değerler **verilen** yapı için hesaplanır. Tuz parçaları ayrılmadıysa kütle ve logP bütün
  parçaları kapsar. Bu durumlar sessizce geçilmez: özet sütununun başında uyarı olarak çıkar
  (birden çok parça, belirsiz stereomerkez, yüklü yapı) ve yöntem kartlarında da yazar.
* Stereokimya tanımlayıcı düzeyinde raporlanır (tanımlı/belirsiz stereomerkez sayısı); hesaplanan
  uç noktaların hiçbiri stereoizomerler arasında ayrım yapmaz, çünkü kullanılan yöntemler
  topolojiktir.
* Makromoleküller (protein, nükleik asit) bu ekranın kapsamı dışındadır; açık yapı büyükse ekran
  bunu söyler ve hesap yapmaz.
* Biyolojik etkinlik, hedef bağlanması ve klinik sonuç bu ekranda yoktur.

## Dosyalar

| Dosya | İş |
|---|---|
| `js/admet-endpoints.js` | Uç nokta kayıt defteri: kimlik, kategori, birim, yöntem, eşik, kaynak, "neden hesaplanmadı" |
| `js/admet-core.js` | Saf hesap katmanı: denklemler, kural süzgeçleri, kural radarı sınırları, uygulanabilirlik alanı, satır üretimi |
| `js/admet-studio.js` | Ekran: sol özet, bölümler, ayrıntı, grafikler, toplu tarama, dışa aktarma |
| `css/admet.css` | Ekranın biçimi (yalnız açık tema) |
| `js/chem-core.js` → `admetFacts` | Tanımlayıcı, uyarı ve 2B çizim verisi |
| `js/chem-worker.js` → `admetFacts` | İş parçacığında hesap + pKa merkezleri |

Testler: `tests/unit/admet.test.js` (çekirdek hesap ve kayıt defteri),
`tests/unit/admet-i18n.test.js` (çeviri), `tests/e2e/admet.spec.js` (ekran, dışa aktarma, dil).
