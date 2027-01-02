# Serbest enerji yüzeyi

Bir molekülün hangi biçimlerde ne kadar durduğunu, biçimler arasındaki enerji farkını ve aradaki
engeli yörüngeden hesaplayan çalışma alanı. Bu belge kullanımı, yöntemi, sayıları ve sınırları
anlatır.

> **Yüzey bir kestirimdir.** Seçilen değişkenlere ve örneklemenin yeterliliğine bağlıdır. Düzgün
> görünen bir yüzey yakınsamış demek değildir. Buradaki engel, yüzey üzerindeki en alçak geçidin
> yüksekliğidir; tek başına hız ya da bağlanma gücü vermez.

## 1 · Hızlı başlangıç

1. Üstteki **Serbest enerji** düğmesine basın. Sahnede açık olan molekül **kendiliğinden** çözümlenir:
   kareler örneklenir, değişkenler çıkarılır, yüzey, havzalar ve parametreler hazır gelir. Dosya istenmez.
2. Başka bir molekül için adını, SMILES yazımını ya da protein kodunu üstteki kutuya yazıp **Bul ve
   çözümle**'ye basın. Sahnede başka bir molekül açmak da yeterlidir; çözümleme yenilenir.
3. Haritada bir noktaya tıklayın. O noktanın değeri sayfanın altına yazılır, en yakın karelerin yapısı
   soldaki 3B sahnede açılır. **Sahneye al** yapıyı uygulamanın ana 3B görünümüne taşır.
4. Sağ çubuktaki **Parametreler** hesaplanan bütün değişkenleri (ortalama, sapma, en küçük, en büyük) ve
   örneklemenin girdilerini gösterir. **X** ve **Y** düğmeleri eksenleri değiştirip yüzeyi yeniden hesaplar.
5. **Veri › Örnekleme ayarları…** aynı molekülü başka sıcaklıkta örnekler; sonuçlar yan yana kalır.
6. Dışarıda hesaplanmış bir koşu isteğe bağlıdır: **Veri › Dışarıda hesaplanmış koşu** altından ya da
   dosyaları sayfaya bırakarak eklenir. Örnek peptit de buradadır.

Yalnız 3B sahne ve yüzey sayfası görünür; öteki paneller sayfa başlığındaki **Öbür paneller** düğmesinden
açılır.

Ekran, etkileşim diyagramı sayfasıyla aynı düzendedir. Ayarlar ve sonuçlar istenince açılır.

| Bölge | Ne var |
|---|---|
| 3B sahne (solda) | Seçilen karelerin yapısı; renklendirme, topluluk, sahneye al, PDB kaydı |
| Sayfa başlığı | Yardım, dışa aktar, ayarlar, durum satırı; öbür paneller, sabitle, kenara çek, bütün alanı kapla, kapat |
| Sekmeler | 2B harita, 3B yüzey, 1B profil, olasılık, yapılar, durumlar, karşılaştırma, fark ve ±, çiftler |
| Sol çubuk | Veri, kolektif değişkenler, yöntem, koşullar ve ızgara, kareler, gelişmiş; en altta **hesapla** |
| Arama satırı | Molekül adı, SMILES ya da protein kodu; sahnedeki molekülü çözümle |
| Sağ çubuk | Havzalar (sayısıyla), parametreler, engeller, güvenilirlik (uyarı sayısıyla), yorum, kalıntı profili |
| Alt çubuk | O gösterimin araçları: sığdır, dışa aktar, renk ölçeği, çizgiler, havza sınırı, yol, kareler … |
| Oynatma çubuğu | Kare numarası ve zaman, oynat, ileri, geri; sağdaki düğme değişkenlerin kare boyunca dizisini açar |

Çubuktaki düğmeye ikinci kez basmak çekmeceyi kapatır. Sayfanın, çekmecelerin ve kare dizisinin kenarı
sürüklenir; sonuna kadar sürüklenen bölme gizlenir, çift tık ilk boyutuna döndürür. İki çekmece birden
sığmıyorsa son açılan kalır. **Sabitle** kapalıyken 3B sahneye tıklamak sayfayı kenara çeker.

## 2 · Kendiliğinden çözümleme: dosya gerekmez

Kareler uygulamanın içinde üretilir; dosya okunmaz, yazılmaz. Model yapıya göre seçilir.

| Yapı | Model | Kare | Eksenler |
|---|---|---|---|
| Küçük molekül, 600 atoma kadar | Yalın kuvvet alanı, bütün atomlar | 12 000 (≤ 30 atom) … 500 (> 250 atom) | En çok değişen iki burulma |
| Protein ve nükleik asit, 20 kalıntıdan uzun | Elastik ağ, kalıntı başına bir nokta | 1500 ya da 800 | RMSD × dönme yarıçapı |

Varsayılan sıcaklık 300 K, tohum 1'dir. Aynı tohum aynı kareleri verir. **Durdur** o ana kadarki kareleri
kullanır. Aynı molekül ekrana ikinci kez geldiğinde sonuç bellekten açılır.

**Küçük moleküller.** Langevin sıcaklık denetimli dinamik adımlarının arasına, dönebilen bağlarda Metropolis
ölçütlü dönme hamleleri girer; böylece dar engeller kısa sürede aşılır. Bağ ve açı dengeleri açık yapıdan alınır,
burulma ve van der Waals terimleri yayımlanmış genel kurallardandır (*J. Phys. Chem.* 1990, 94, 8897). Burulma
açıları IUPAC tanımıyladır: anti 180°.

Denetim: n-bütanda 300 K'de sonuç başlangıç yapısından bağımsızdır, iki gauche kolu eşit çıkar ve anti biçim
baskındır. Anti payı açık yapının C–C–C açısına bağlı olarak 0,56 (112°) ile 0,68 (109,5°) arasındadır; bu oynama
yüzeyin neden nicel okunmadığını gösterir. Tohumlar arası fark yaklaşık 0,01'dir.

**Protein ve nükleik asit.** Her kalıntı bir noktadır (Cα ya da C4′); yakın noktalar eşit sertlikte yaylarla
bağlanır (1 kcal/mol·Å², kesme 12 Å; nükleik asitte 18 Å; *Biophys. J.* 2001, 80, 505). Model doğal yapının
çevresindeki ortak hareketleri verir. Açılma, katlanma, yan zincir, ligand ve çözücü modelde yoktur; bu yüzden tek
ana havza beklenir. 3B sahnede noktaların hareketi omurga atomlarına taşınarak çizilir.

**Değişkenler.** Küçük molekülde 12'ye kadar burulma, dönme yarıçapı, en uzak ağır atom çiftinin uzaklığı ve açık
yapıdan RMSD hesaplanır. Halka içi bağlar ve çift bağlar sayılmaz. Ağır atomları döndüren bağ yoksa (kafein gibi)
yüzey metil gibi uç grupların dönmesini gösterir ve bu yazılır. Proteinde RMSD, dönme yarıçapı, uçtan uca uzaklık
ve 300 noktaya kadar ilk iki ana bileşen hesaplanır.

**Sınırlar ekranda ve raporda aynen yazar.** Bu yüzeyler nitelikseldir: çözücü yoktur, yük ve elektronik etkiler
hesaba katılmaz. Havzaların yeri ve sayısı okunur; engel yüksekliği, nüfus ve ΔG nicel değildir. Kare sırası gerçek
zaman olmadığından geçiş hızı verilmez. Nicel yüzey için Hesap ekranındaki dinamik (iyi ayarlı metadinamik, şemsiye
örnekleme, ABF) kullanılır; sonucu tek düğmeyle bu ekrana gelir.

Üç atomdan kısa parçalar ve 600 atomdan büyük, protein ya da nükleik asit olmayan yapılar çözümlenmez; nedeni
sayfada yazar. Köken kaydına ve rapora model, sıcaklık, adım, süre, kayıt aralığı, denge adımı, tohum ve kabul edilen
dönme hamleleri yazılır. Projeye kaydedilen yüzey açılırken aynı ayarlarla yeniden örneklenir.

## 3 · Dosya biçimleri

| Tür | Okunan |
|---|---|
| Yapı (topoloji) | PDB, mmCIF, GRO, PSF, PRMTOP, XYZ |
| Yörünge | XTC, TRR, DCD, NetCDF (klasik), çok modelli PDB, çok kareli GRO ve XYZ |
| Değişken dizisi | COLVAR, xvg, CSV ve boşlukla ayrılmış sütunlar |
| Sapma | HILLS, şemsiye pencere listesi, ortalama kuvvet ve sayım ızgaraları (`.grad`, `.count`) |

- Yapı ile yörüngenin atom sayısı ve sırası karşılaştırılır; uyuşmazsa hesap başlamaz. Bağ uzunlukları
  sıranın bozuk olduğunu gösteriyorsa bu ayrıca yazılır.
- TPR okunmaz: ikili ve sürüme bağlıdır. Aynı sistemi GRO ya da PDB olarak kaydedin.
- Dosyadan **kod çalıştırılmaz**; bozuk ya da yarım dosya açık bir iletiyle reddedilir, yalnız sonu
  eksikse tam kareler kullanılır ve bu yazılır.
- Yörünge belleğe bütünüyle alınmaz, kare kare okunur. Aynı değişken ve aynı dosya için hesaplanan
  dizi saklanır; yalnız ızgarayı ya da sıcaklığı değiştirmek yörüngeyi yeniden okutmaz.

**Şemsiye pencere listesi** her satırda dosya adı, merkez ve yay sabiti ister; iki değişkende
merkez ve yay sabiti ikişer tanedir. Yay sabiti `U = ½ k (s − s₀)²` tanımındadır.

```
# dosya           merkez   yay sabiti
pencere-001.dat   0.50     1000
pencere-002.dat   0.60     1000
```

## 4 · Kolektif değişkenler

Bir ya da iki değişken yüzeyin ekseni olur; daha fazlası tanımlanıp **Çiftler** sekmesinde bütün
ikilileriyle karşılaştırılabilir.

| Değişken | Not |
|---|---|
| RMSD | Hizalama atomları ile ölçülen atomlar ayrı seçilebilir |
| Dönme yarıçapı | Kütle ağırlıklı ya da geometrik merkez |
| Uzaklık, en kısa uzaklık, ligand–protein uzaklığı | Kutu varsa en yakın görüntü |
| Açı, burulma açısı | Burulma −180° ile 180° arasında periyodiktir |
| Temas sayısı, koordinasyon sayısı, hidrojen bağı sayısı | Ölçütler değiştirilebilir |
| Doğal temas oranı | Açık ve kapalı başvuruyla iki ayrı Q tanımlanabilir |
| Yol değişkeni (s ve z) | Başvuru karelerinin sırası verilir |
| Temel bileşen (PCA), zaman gecikmeli bileşen (TICA) | Boyut indirgemedir; yüzey izdüşümün olasılığından kestirilir |
| Dosyadaki sütun | COLVAR, xvg ya da CSV sütunu |
| Kullanıcı formülü | Yalnız sayılar, `cv1 cv2 …` ve listedeki matematik fonksiyonları; kod çalışmaz |

**RMSF bir değişken değildir:** kare başına değil kalıntı başına bir sayı verir, bu yüzden yüzey ekseni
olamaz. Sağ çubuktaki **Profil** bölümünde temas sıklığı haritasıyla birlikte gösterilir.

**Seçim dili.** `ad CA` · `zincir A ve kalıntı 3-20` · `no 5+7` · `ligand` · `protein ve ağır` ·
`omurga` · `5 Å ligand`. Sayıdaki `no` atomun dosyadaki sırasıdır, `ad` atom adıdır. İngilizce
karşılıkları da anlaşılır: `name CA`, `chain A and resi 3-20`, `serial 5+7`, `protein and heavy`.
Alanın altında kaç atom seçildiği yazar.

**Birden çok koşul.** PCA ve TICA yönleri bütün koşulların birleşik verisinden bulunur; ızgara ve renk
ölçeği de ortaktır. Ayrı ayrı hesaplanmış yönlerle çizilen haritalar karşılaştırılamaz.

## 5 · Yöntemler

Bütün yüzeyler `F(s) = −k_BT ln p(s) + C` bağıntısından gelir; `C`, en düşük değer sıfır olacak
biçimde seçilir. `R = 8,31446261815324 J mol⁻¹ K⁻¹`; 1 kcal = 4,184 kJ.

| Yöntem | Gereken veri | Kestirici |
|---|---|---|
| Boltzmann histogramı | Yansız yörünge | `p = N_i / (N Δs)` |
| Ağırlıklı histogram | Yörünge ve sapma enerjisi ya da ağırlık | `w_t = exp(V_t / k_BT)`, `N_eff = (Σw)² / Σw²` |
| Metadinamik, tepe toplamı | HILLS | `F = −γ/(γ−1) · V(s, t_son)`; ayarsızda `F = −V` |
| Metadinamik, kare ağırlığı | HILLS ve değişken dizisi | `w_t = exp{[V(s_t,t) − c(t)] / k_BT}` |
| Şemsiye, WHAM | Pencere listesi ve diziler | Öz-tutarlı pencere serbest enerjileri, ızgarada |
| Şemsiye, MBAR | Pencere listesi ve diziler | Aynı denklemler, ızgarasız |
| Uyarlanır sapma kuvveti (ABF) | Ortalama kuvvet ve sayım ızgaraları | `F = ∫ ⟨∂U/∂s⟩ ds`; iki boyutta en küçük kareler |

Seçili veriyle kullanılamayan yöntemin nedeni **Yöntem uygunluğu** penceresinde yazar.

**Uygulanmayanlar** aynı pencerede `UYGULANMADI` diye durur: Markov durum modeli; simyasal yöntemler
(FEP, BAR, TI); sıcaklık değiş tokuşu birleştirme; derin öğrenmeyle değişken bulma; dizi yöntemi ve
geçiş yolu örneklemesi; metadinamikten hız sabiti.

### Yansız yörünge

Sıcaklık, benzetimin yapıldığı sıcaklık olmalıdır; yörünge dosyasında yazmaz. Örneklenmemiş aralık
**boş** kalır: sıfır sayılmaz, komşudan türetilmez. Baştaki dengelenmemiş kareler atılabilir, her *n*.
kare alınabilir; ikisi de rapora geçer.

### Metadinamik

- Sapma çarpanı HILLS dosyasından okunur. İyi ayarlı koşuda dosyadaki yükseklikler `γ/(γ−1)` çarpanını
  taşır; tepe toplamı buna göre ölçeklenir.
- Ayarsız metadinamikte sapma durulmaz. Ekran bunu uyarı olarak yazar.
- Kare ağırlığı yalnız iyi ayarlı koşuda verilir ve yansız olmayan *başka* bir değişkene yüzey
  çizmenin yoludur.
- Sapmalı veriyle düz histogram seçilirse sonuç sapmalı dağılımdır; ekran bunu açıkça yazar.

### Şemsiye örnekleme

Her pencerenin merkezi, yay sabiti ve sıcaklığı bilinmelidir; biri eksikse hesap yapılmaz. Pencere
dağılımları, örtüşme ve bağımsız örnek sayıları sağ çubuktaki **Güvenilirlik** bölümündedir. Birbirine bağlanmayan
pencereler için hata iletisi çıkar, çünkü aralarındaki fark belirlenemez.

### Kendi örneklemenizi üretmek

Hesap ekranındaki **Moleküler dinamik** işinde "Geliştirilmiş örnekleme" bölümü metadinamik, şemsiye
pencereleri ve uyarlanır sapma kuvvetini uygulamanın kendi motorunda çalıştırır. Biten işte **Serbest
enerji ekranında aç** düğmesi dosyaları ve kareleri doğrudan buraya getirir. Küçük ve orta boy
moleküller içindir; büyük proteinler için dışarıda üretilmiş yörüngeyi yükleyin.

## 6 · Minimum, havza ve engel

- **Havza:** yüzey düşükten yükseğe doldurulur; iki çukur en alçak geçitte birleşir. Derinliği `kT`'den (değiştirilebilir)
  ya da sayım gürültüsünden (2σ) az olan çukur komşusuna katılır. Birkaç karelik adalar havza sayılmaz
  ve kaç tane oldukları yazılır.
- **Sıra:** I en kalabalık havzadır. `ΔG = −kT ln(p / p_I)` havzanın **toplam** payından gelir.
  `F min` ayrı sütundadır; en derin nokta en kalabalık havzada olmayabilir.
- **Engel:** en yüksek noktası en alçak olan ızgara yolunun yüksekliği. Bu bir geçiş durumu değildir.
  Geçitte 5 kareden az varsa değer kırmızı yazılır. Örneklenmemiş alanla ayrılmış havzalar arasında
  engel **verilmez**.
- **Geçişler:** yalnız yansız ve zamanı bilinen yörüngede, gözlenen geçişlerden ortalama bekleme süresi
  ve %95 aralık. Sapmalı koşuda süre ve hız yazılmaz.

## 7 · Yakınsama ve belirsizlik

Denetimler yakınsamayı kanıtlamaz; bilinen bozulma işaretlerini arar.

| Denetim | Eşik |
|---|---|
| Bağımsız örnek sayısı (ilişki süresinden) | en az 50 |
| Etkin örnek (ağırlıklar) | en az 100 |
| İki yarının farkı (RMS) | `kT` altında |
| Yalnız bir yarıda görülen alan | en çok %25 |
| Havzalar arası geçiş | en az 10 |
| Yinelemeler arası en büyük fark | `2 kT` altında |
| Aralık sayısına duyarlılık | havzalar 4 ızgaranın en az 3'ünde yeniden bulunmalı |
| En zayıf pencere örtüşmesi | en az %5 |
| Son tepelerin yüksekliği / ilkler | en çok %30 |

**± ve %95 aralık** blok önyüklemesinden gelir: blok boyu ilişki süresinden seçilir, tohum sabittir ve
rapora yazılır. Aynı ayarlarla sonuç aynı çıkar. Örneklenmemiş bir havzanın belirsizliğini bu yöntem
göremez; en iyi sınama bağımsız yinelemelerdir.

## 8 · Görseller

- Düzleştirme **kapalı** gelir. Açılırsa şeklin altında ve raporda σ değeriyle yazar. Havza ve engeller
  ekranda görünen (düzleştirilmiş) yüzeyden bulunur; ham değerler CSV'de ayrı sütundadır.
- Örneklenmemiş alan beyazdır. "Boş alanı tavanda göster" seçeneği 3B yüzeyde bu alanı düz bir tavan
  olarak çizer ve altına bunun örneklenmemiş olduğunu yazar.
- Renk çubuğu, eksen adı ve birimi, yöntem, sıcaklık, kare sayısı ve "en düşük değer = 0" her şekilde
  durur. Yan yana haritalar aynı renk ölçeğini kullanır.
- **Yapılar** sekmesi havzaları temsilci yapılarına çizgiyle bağlar; **Durumlar** sekmesi yüzeyi eğik
  düzlemde, geçiş süreleriyle gösterir; **Karşılaştırma** koşulların yoğunluk eğrilerini üst üste çizer.

## 9 · Yorum

Cümleler yalnız hesaplanmış sayılardan kurulur ve üç türe ayrılır: **gözlem**, **sınır**, **olasılık**.
Her cümlenin altındaki "Kanıtı göster", dayandığı değeri, yöntemi, değişkeni ve sıcaklığı açar.
Mekanizma, bağlanma gücü, geçiş durumu ya da yakınsama iddiası üretilmez; kaynak uydurulmaz.

"Asistana yorumlat…" aynı kanıt listesini uygulamanın asistanına verir. Yapı, yörünge ve dosya adı
gönderilmez. Asistanın yanıtı hesap sonucu değildir, denetlenmelidir.

## 10 · Dışa aktarma ve yineleme

| Çıktı | İçerik |
|---|---|
| PNG, SVG, PDF | Açık olan şekil; PNG en az 2400 piksel genişliktedir, SVG ve PDF vektördür |
| CSV | Yüzey, havzalar, engeller, kare dizisi, geçişler |
| JSON | Ayarlar, köken kaydı ve sonuçlar |
| HDF5 | Bütün ızgaralar |
| PDB | Havzaların temsilci yapıları |
| Rapor (PDF, Markdown) | Yöntem bölümü, şekil, tablolar, denetimler, uyarılar |
| ZIP | Hepsi |

Köken kaydında dosya adları ve SHA-256 özetleri, atom ve kare sayıları, değişken tanımları, yöntem,
sıcaklık, birim, ızgara, kare aralığı ve adımı, atılan kareler, tohum, uyarılar, tarih ve uygulama
sürümü vardır. **Projeye kaydet** ayarları ve özeti projeye yazar (yörünge dosyası projeye girmez);
aynı dosyalar yeniden seçilince aynı ayarlarla hesaplanır.

## 11 · Sorun giderme

| İleti ya da durum | Yapılacak |
|---|---|
| "Yapı dosyası bekleniyor" | Yörünge yapıyı içermez; PDB, GRO, PSF ya da PRMTOP ekleyin |
| Atom sayısı uyuşmuyor | Yörüngeyle aynı atomları içeren yapıyı verin (suyu silinmiş yörüngeye suyu silinmiş yapı) |
| Molekül kutu sınırında parçalı | Uygulama bağları izleyip birleştirir; yapıda bağ yoksa hücre bilgisini ve yapıyı denetleyin |
| Aralıkların çoğunda az kare | Aralık sayısını azaltın ya da örneklemeyi uzatın |
| PCA/TICA için bellek iletisi | Önerilen kare adımını girin ya da seçimi `ad CA`'ya daraltın |
| Satır sayısı ile kare sayısı uyuşmuyor | Sütunlu dosya ve yörünge aynı aralıkla yazılmış olmalı; zaman sütunu varsa eşleme zamana göre yapılır |
| İki koşulun haritası farklı eksende | İki koşulu aynı hesapta seçin; eksenler ortak kurulur |

## 12 · Sınırlar

- En çok iki değişkenli yüzey; üç ve daha çok değişken ikililer olarak karşılaştırılır.
- Ağır atom ve hidrojen sayıları verilen dosyadan gelir; eksik atom tamamlanmaz.
- Kutu sınırında birleştirme bağlarla yapılır; birden çok zincirin ortak bütünleşmesi denenmez.
- Engel ve yol, seçilen değişkenlere bağlıdır; yanlış değişken iki ayrı durumu tek havza gösterebilir.
- Çizim, bir eksende en çok yüz dolayında aralık için uygundur; daha ince ızgara CSV ya da HDF5'ten alınabilir.

## 13 · Yeni değişken ya da yöntem eklemek

Değişkenler `js/fel-cv.js`, kestiriciler `js/fel-core.js` içindeki kayıt defterlerindedir. Arayüz
listeyi bu defterlerden çizer; ayrı ekran kodu gerekmez.

```js
M3D.FelCV.register({
  id: 'uc_uca', name: 'Uçtan uca uzaklık', group: 'Uzaklık', unit: 'Å',
  sels: [{ id: 'a', label: 'Atomlar', def: 'ad CA' }], params: [],
  about: 'İlk ve son seçili atom arasındaki uzaklık.',
  make(top, d) {
    const A = M3D.FelCV.resolve(top, d.sels.a, 'Atomlar'); const i = 3 * A[0]; const j = 3 * A[A.length - 1];
    return { atoms: A, eval: ({ xyz }) => Math.hypot(xyz[i] - xyz[j], xyz[i + 1] - xyz[j + 1], xyz[i + 2] - xyz[j + 2]) };
  },
});
```

`make` yapıyı denetler ve kare başına tek sayı döndüren `eval` verir; birim Å ve derecedir. Periyodik
değişken `periodic: [alt, üst]` bildirir. Hesap iş parçacığında çalıştığından, yeni tür dosyası hem
`index.html`'e hem `js/fel-worker.js` listesine eklenir. Kestirici aynı düzende `check` (eksik veri
açık hata verir), `run` ve isteğe bağlı `diagnostics` taşır. Kullanıcının yüklediği dosyadan tür eklenmez.

## 14 · Doğrulama

`tests/unit/fel-*.test.js`, `tests/unit/calc-bias.test.js`, `engines/tests/test_bias.py` ve
`tests/e2e/fel.spec.js` içindedir; rastgele sayılar sabit tohumludur.

| Sınama | Ölçüt |
|---|---|
| Bir boyutlu Gauss dağılımı → parabol | her noktada 0,06 kJ/mol |
| İki boyutlu Gauss karışımı → iki kuyu | fark 0,25 kJ/mol içinde |
| ±180° çevresinde burulma | tek havza, sınırda kopma yok |
| Çift kuyunun minimumu, farkı ve engeli | çözümsel değere 0,01 kJ/mol |
| Bilinen hızlı iki durumlu zincir | geçiş sayısı %4, gerçek süre %95 aralığın içinde |
| Önyükleme aralığı | 40 bağımsız yinelemenin saçılmasının 0,5–2 katı |
| Metadinamik tepe toplamı (1B, 2B) | bağımsız yazılımla en büyük fark < 0,002 kJ/mol |
| `V(s,t)` ve `c(t)` ile kare ağırlığı | bağımsız yazılımla < 0,02 kJ/mol |
| MBAR pencere serbest enerjileri | bağımsız kitaplıkla < 10⁻⁵ kT |
| WHAM ile MBAR | birbirine 0,5 kJ/mol, bilinen yüzeye 0,6 kJ/mol (karesel ortalama) |
| RMSD, dönme yarıçapı, burulma, temas, koordinasyon | bağımsız kitaplıkla 0,001 Å ve 0,02° |
| PCA ve TICA | özdeğer 10⁻³ ve 2·10⁻⁴, zaman ölçeği %2 |
| XTC, TRR, DCD, NetCDF okuyucuları | iki bağımsız kitaplığın yazdığı dosyalar, biçimin duyarlığında |
| Kendi metadinamik, şemsiye ve ABF motorumuz | yüzeyi bilinen oyuncak molekülde 1,0–1,2 kJ/mol |

**Uygulamayla gelen örnek** asetil-alanin-metilamittir (22 atom). Uygulamanın motorundaki GFN-FF kuvvet
alanıyla 300 K'de üretildi: boşlukta 8 ns ve örtük suda iki ayrı 4 ns koşu, ilk 200 ps atıldı, 2 ps'de
bir kare. Bir yöntem örneğidir; deneysel ya da yayımlanmış bir yüzey değildir ve su koşulunda dengelenmesi
sınırlıdır.

## Kaynaklar

- A. Laio, M. Parrinello, *Proc. Natl. Acad. Sci. U.S.A.* **99**, 12562 (2002). doi:10.1073/pnas.202427399
- A. Barducci, G. Bussi, M. Parrinello, *Phys. Rev. Lett.* **100**, 020603 (2008). doi:10.1103/PhysRevLett.100.020603
- G. M. Torrie, J. P. Valleau, *J. Comput. Phys.* **23**, 187 (1977). doi:10.1016/0021-9991(77)90121-8
- E. Darve, A. Pohorille, *J. Chem. Phys.* **115**, 9169 (2001). doi:10.1063/1.1410978
- G. Ciccotti, R. Kapral, E. Vanden-Eijnden, *ChemPhysChem* **6**, 1809 (2005). doi:10.1002/cphc.200400669
