# Etkileşim diyagramı: yöntem ve ölçütler

Bu belge, **Biyoloji › Protein çözümleme › Diyagram** (ve Ana sayfa › Diyagram) aracının ne hesapladığını,
hangi sayısal ölçütleri kullandığını ve bu ölçütlerin nereden geldiğini anlatır. Araç **geometriktir**:
atom konumlarından etkileşim arar, enerji hesabı yapmaz. Sonuçlar bir görüş oluşturmak içindir, kanıt değildir.

## Ne çizilir

| Katman | İçerik |
|---|---|
| Ligand | 2B formül (kimya motorunun `depict2D` çıkışı), 3B duruşa en yakın yönde döndürülür |
| Çözücü erişimi | Ligand atomlarının açık yüzeyi: mavi lekenin çapı atomun açıkta kalan alanıyla büyür |
| Cep çizgisi | Ligandın proteine bakan çevresini izleyen eğri; çözücüye açık yerlerde kesilir |
| Etiketler | Ligandın **4,75 Å** çevresindeki kalıntılar ve sular (kalıntı adı + numara, gerekirse zincir) |
| Çizgiler | Etiket ile ligand atomu/halkası arasındaki temas: kesik çizgi, omurgada camgöbeği, yan zincirde yeşil, ikisi birden dönüşümlü, öteki (su, iyon, başka ligand) siyah |
| Simgeler | Çizgi üzerinde etkileşim türünün simgesi; aynı çift için türler yan yana dizilir |
| Halka noktası | Halka ya da amit merkezine konan, türün renginde nokta |

Açıklama kutusundaki satıra tıklamak o türü gizler ya da gösterir (etiketler kalır, çizgiler yeniden
yönlenir), çift tıklamak rengini değiştirir. Kutu, etiketler ve simgeler sürüklenebilir; yerleri çizimle
birlikte projeye yazılır.

## Etkileşim türleri ve varsayılan sınırlar

Hepsi **Diyagram ayarları** penceresinden tür başına açılıp kapanır; sayılar da oradan değişir.

| Tür | Ölçüt (varsayılan) | Varsayılan |
|---|---|---|
| Çakışma (clash) | van der Waals yarıçapları toplamından **≥ 0,45 Å** fazla örtüşme | açık |
| Hidrojen bağı | donör–alıcı **≤ 3,5 Å**; dosyada hidrojen varsa D–H···A **≥ 90°** | açık |
| Halojen bağı | van der Waals toplamı **+ 0,1 Å**'ye kadar temas ve C–X···A **≥ 120°** | açık |
| İyonik | yüklü gruplar arası **≤ 4,0 Å**; kalıntı–ligand atom çifti başına bir çizgi | açık |
| Metal bağı | metal iyonu – alıcı **≤ 2,8 Å** | açık |
| Karbonil etkileşimi | karbonil karbonu – karbonil oksijeni **≤ 3,6 Å** | açık |
| Katyon–π, karbon–π, donör–π, halojen–π, kükürt–π | atom – halka merkezi **≤ 6,0 Å** ve halka eksenine **≤ 30°** | açık |
| π–π | halka merkezleri **≤ 6,0 Å** (açı koşulu yok) | açık |
| Amit–π | amit merkezi – halka merkezi **≤ 6,0 Å** | açık |
| Amit–amit | iki amit merkezi **≤ 6,0 Å** | açık |
| Hidrofobik temas | apolar atomlar arası **≤ 4,5 Å** | **kapalı** |
| Aromatik temas | aromatik karbonlar arası **≤ 4,0 Å** | **kapalı** |
| Polar temas | polar atomlar arası **≤ 3,5 Å** | **kapalı** |

Son üçü varsayılanda kapalıdır: her ligand için yüzlerce satır üretir ve çizimi okunmaz hale getirir.

**Hidrojensiz dosyalar.** Kristal yapıların çoğunda hidrojen yoktur. Bu durumda hidrojen bağları yalnız
uzaklık ve atom türünden bulunur (`hbondNoH`, varsayılanda açık). Hidrojen eklenmiş dosyalarda açı koşulu
da uygulanır. Ayarlardan kapatılırsa hidrojeni olmayan dosyada hidrojen bağı çizilmez.

## Ölçütler nereden geliyor

- Sayısal sınırlar ve tür tanımları, **yayımlanmış bir açık yöntemden** alınmıştır:
  Jubb, H. C. ve ark., *Arpeggio: A Web Server for Calculating and Visualising Interatomic Interactions in
  Protein Structures*, Journal of Molecular Biology 429 (2017) 365–371. Yöntem ve ölçütler okunmuş, **kodu
  kopyalanmamıştır** (o yazılım GPL-3.0 lisanslıdır; bu dosyadaki kodun tamamı bu projeye özgüdür).
- van der Waals yarıçapları: Bondi, A., *van der Waals Volumes and Radii*, J. Phys. Chem. 68 (1964) 441–451.
- Aromatiklik, halka ve amit algısı, bağ mertebesi: projenin kendi `js/calc-layers.js` ve
  `js/chem-core.js` çözümlemesi.
- **Çözücü erişimi lekesi ve cep çizgisinin hesabı bu projenin kendi yöntemidir**: ticari araçlarda bu iki
  çizimin nasıl üretildiği yayımlanmamıştır. Erişim, 1,4 Å sondalı yüzey örneklemesiyle (protein varken ve
  yokken) bulunur; cep çizgisi, ligand atomlarının proteine bakan yönlerinden geçen ve çözücüye açık
  yerlerde kesilen bir eğridir.

## Doğrulama

- **3POZ** (EGFR kinaz, ligand 03P): etiketlenen 31 kalıntı ve su, bilinen çizimle birebir aynı
  (4,60 Å'deki kalıntı var, 4,93 Å'deki yok). Karbon–π'de LYS 745 (4,90 Å, 27°) var, MET 766 (3,80 Å, 31°)
  yok; donör–π'de ASP 855 N (3,79 Å, 12°) var; π–π'de PHE 856 (5,56 Å) var; halojen bağında LEU 788 O
  (3,23 Å, 160°) var; çakışmada HOH 78 (2,52 Å) var, HOH 18 (2,63 Å) yok.
- **3POZ'daki sülfat iyonu:** yalnız iyonik çizgiler; LYS 913'te 3, ARG 803'te 2.
- **3S8L** (çok kalıntılı peptit ligand): ligand tek çizim olur; amit, katyon–π ve fosfat etkileşimleri.
- **1AZM** (karbonik anhidraz): çinko bağı; aynı çinkoya bağlı azotlar hidrojen bağı sayılmaz.
- Bu üç yapı `tests/fixtures/ix-*.pdb` altında; ölçütlerin sınır içi/dışı davranışı
  `tests/unit/ix-detect.test.js` ve `tests/unit/ix-scene.test.js` ile sınanır.
- **Geniş deneme:** 12 ayrı kristal yapı (1A4W, 1HVR, 1M17, 1OYT, 1STP, 1T4E, 2BSM, 2VTA, 3ERT, 4EY7,
  4HBV, 5P21): bulunan **28 ligandın hepsinde tanıma hata vermeden tamamlandı** (sonuçlar bu yapılarda tek tek
  bir kaynakla karşılaştırılmadı); en yavaş ligandda tanıma 32 ms. 9 002 atomlu yapıda (4EY7) tanıma 18–30 ms,
  çözücü erişimi 2–7 ms.
- Çözücü erişimi beklenen yönde: gömülü ligandda açık alan %8–15 (1HVR XK2 %8, 4EY7 E20 %13), yüzeydeki
  şeker zincirinde %70–74, sülfat iyonunda %55.

## Ekran düzeni

Diyagram açılınca ekranda yalnız 3B sahne ile diyagram kalır: sol ve sağ sütun, Animatör ve araç şeridinin
düğmeleri gizlenir (şerit sekmeleri kalır). İstenen panel diyagram başlığındaki **Öbür paneller** menüsünden,
pencerenin sol ve sağ kenarındaki tutamaktan, Arayüz sekmesinden ya da Alt+1…7 ile açılır. Diyagram kapanınca,
kenara çekilince ya da başka bir görünüme geçilince önceki düzen geri gelir. Bu gizlilik geçicidir, saklanan
panel düzenine yazılmaz.

## Çizimde düzenleme

Ekle ve Sil araçları 2B'de çalışır, değişiklik hep 3B yapıya uygulanır:

- Küçük molekülde kurucunun kendi işlemleri (hidrojenler ve geometri doğru kurulur).
- Protein dosyasındaki ligandda PDB metnine geri yazılır: yeni atom aynı kalıntıya `HETATM` satırı ve
  `CONECT` kaydı olarak eklenir, silinen atomun satırı ve ona bakan `CONECT` kayıtları kaldırılır.
  Bu yüzden düzenleme **yalnız PDB biçimindeki** dosyalarda açıktır; mmCIF açıkken araç uyarı verir.
- Her değişiklikten sonra çizimin atomları yapının yeni halinden türetilir (proteinde aynı kalıntı, küçük
  molekülde aynı bağlı parça), böylece eklenen atom çizime girer, silinen çıkar.
- Geri alma belgenin geçmişindendir (Ctrl+Z).

## Kayıt

Çizim PNG, JPEG, BMP, SVG, TIFF ve EPS olarak kaydedilir (resimler 2× ölçekli tuvalden; dosyadaki
çözünürlük bilgisi 300, BMP'de 72 nokta/inç).
Temas listesi CSV olarak yazılır (tür, grup, zincir, ligand atomu, uzaklık, açı, bölge, sayı) ve aynı veri
"Tabloya kaydet" ile tablo sekmesine, "Rapora ekle" ile rapora blok olarak eklenir. Çizimler `.molview`
proje dosyasında `diyagramlar` alanında saklanır; eski sürümler bu alanı yok sayar.
