# 3B görüntü kalitesi

Sahnedeki modellerin (çubuk, top-çubuk, küre dolgu, kurdele, tel, moleküler yüzey) çizim
kalitesi tek bir yerden yönetilir: `js/render-quality.js` (`M3D.Quality`). Ayar
**Ayarlar › İşleme › Görüntü kalitesi** altındadır ve hemen uygulanır.

## Basamaklar

| Basamak | Ne yapar |
|---|---|
| Standart | 3B kitaplığın kendi varsayılanları (çizim oranı 2×, yüzey ızgarası 2, kıvrım bölüntüsü 10). |
| **Yüksek** (varsayılan) | Küçük moleküllerde çizim oranı 3×, yüzey ızgarası 3,2, kıvrım bölüntüsü 16; ortam gölgesi biraz güçlenir. |
| En yüksek | Küçük moleküllerde çizim oranı 4×, yüzey ızgarası 4 + bir ek yumuşatma geçişi, kıvrım bölüntüsü 20. |

Ayrıca **Netleştirme** kaydıracı (0–100, varsayılan 30) sahnenin üstüne maskeli keskinleştirme
süzgeci uygular.

## Malzeme

Görünen en büyük fark buradadır. 3B kitaplığın gölgelendiricileri yalnız yayınık ışık (Lambert)
hesaplar: parlama yoktur, ışık almayan yüz kararır, kürenin kenarı ortasıyla aynı tonda kalır.
Görüntü bu yüzden mat ve düz durur; çözünürlüğü artırmak bunu değiştirmez.
`js/render-material.js` (`M3D.Material`) kitaplığın program kurucusunu sarar ve gölgelendirici
metnine kendi ışık işlevimizi (`molMat`) ekler:

| Terim | Ne yapar |
|---|---|
| Parlama | Blinn–Phong yansıması: ışık ile bakış yönünün yarı vektörü, üs ile keskinlik. |
| Kenar koyulaşması | Bakış yönüne dik yüzeyler koyulaşır; küre ve kurdele hacimli görünür. |
| Ortam payı | Işık almayan yüz de kendi renginden bir pay alır, simsiyaha düşmez. |
| Cam | Saydam yüzeyde bakış yönüne dik kenarlar daha örtücü olur, yüzey renginin açık tonuna ve en uçta beyaza doğru parlar; parlama noktası da örtücüdür; yüzün ortası saydam kalır. |

| Malzeme | Parlama gücü / üssü | Kenar | Ortam payı | Cam |
|---|---|---|---|---|
| Mat | 0 | 0 | 0 | 0 — kitaplığın kendi gölgelendiricisi, **metin hiç değişmez** (0.56.0 görünümü) |
| Saten | 0,22 / 22 | 0,22 | 0,10 | 0,5 |
| **Parlak** (varsayılan) | 0,55 / 60 | 0,32 | 0,14 | 0,8 |

Yama dört gölgelendiriciye girer: küre (ışın–küre kesişimi), bağ (ışın–silindir kesişimi),
örgü ve çift yüzlü örgü (kurdele, yüzey, şekiller). Örgülerde ışık köşede hesaplandığı için
normal ve ışık yönü parça gölgelendiricisine taşınır; ince kurdele şeridinde küçük parlama
seçilmediği için örgülerde parlama daha geniş, kenar koyulaşması daha güçlüdür (`meshOf`).
Renkler ve ölçek değişmez; yalnız ışık hesabı değişir.

Cam yalnız opaklığı 1'in altındaki örgülerde çalışır (yüzey saydamlığı). `e = 1 − |n·z|` kenara
yakınlıktır (ortada 0, kenarda 1):

| Terim | Formül |
|---|---|
| Kenar örtücülüğü | `molG = cam · e^1,1` |
| Opaklık | `opaklık + (1 − opaklık) · molG` |
| Kenar tonu | yüzey rengi → beyaz, `0,12 + 0,6 · e⁴` kadar; renk `molG` oranında bu tona kayar |
| Parlama | `0,7 · cam · max(n·h, 0)^48`; renge eklenir ve opaklığı en az bu kadar yapar |

Cam malzemede saydam örgüler derinliğe yazmaz ve arka yüzleri gizlenir (`prepare`, her çizimden
önce): ana çizgi ve ortam gölgesi camın ardındaki kurdeleye ve ligandlara düşer, yüzeyin iç
kıvrımları çizgili desen vermez. Mat malzemede ve opak yüzeyde kitaplığın kendi ayarı geri konur.

### Cam yüzey (zincir başına yumuşak zarf)

Yüzey türlerine **Cam (zincir başına yumuşak zarf)** eklendi (`js/glass-surface.js`). Moleküler
yüzey her atom girintisini izler; saydam çizilince girintilerin her biri kenar gibi parlar ve yüzey
benekli görünür. Cam yüzey ayrıntıyı atan yumuşak bir zarftır:

- Her ağır atom yarıçapı R olan bir damla katkısı verir: `f(r) = Σ exp(B · (|r − rᵢ|²/Rᵢ² − 1))`,
  B = −0,45. Yüzey `f = 1` eş değer yüzeyidir: tek atomda tam R'de, sık bölgede dışa doğru şişer.
- Izgara aralığı 1,0 Å, kutu payı 6 Å; katkı 0,01'in altına düştüğü uzaklıkta kesilir. Izgara en çok
  ~2 milyon noktadır; büyük yapıda aralık kendiliğinden büyür. Eş değer yüzeyi kitaplığın kendi eş
  yüzey çizicisi çıkarır ve düzleştirir.
- Makromolekülde su ve yabancı gruplar dışarıda kalır, her zincir ayrı zarftır ve zincir rengini alır
  (tek renk seçiliyse o renk); küçük molekülde tek zarf. Ortadaki opaklık yüzey opaklığının 0,36
  katıdır; kenar örtücülüğü ve parlama malzemeden gelir.
- Ölçüm: 559 ağır atomlu tek zincirde yoğunluk ızgarası 92 bin nokta, 18 ms (Node, bu makinede); eş değer
  yüzeyin çıkarılması buna eklenir.

Güvenlik: kalıplar metinde tam bir kez bulunmazsa o gölgelendiriciye dokunulmaz; örgüde köşe ve
parça yanı birlikte yamanamıyorsa hiçbiri yamanmaz. Program derlenemezse kitaplığın kendi
gölgelendiricisine dönülür, bozuk program önbellekten çıkar ve yama o oturumda kapanır.
Birim testleri yamayı kitaplığın gerçek gölgelendirici metni üzerinde sınar: kitaplık güncellenip
kalıp değişirse test kırılır.

## Yayın sahnesi

Kip menüsündeki **Yayın sahnesi (koyu)** yayın şekillerindeki koyu sahne görünümünü tek tıkla kurar:

| Parça | Ne yapar | Nerede |
|---|---|---|
| Sahne zemini | Ortada açık (#3b3d42), kenarlara doğru koyulaşan (#0e0f11) yuvarlak geçiş; ince titreşim şerit görünmesini önler. Zemin seçicisinde ve Ayarlar › Arka plan'da "Sahne". | `js/render-fx.js` `vig`, `js/viewer.js` `BACKDROPS.sahne` |
| Ana çizgi | Derinlik sıçramasından kontur, **ekran pikseliyle** (varsayılan 1,5 px, koyuluk %85). Kitaplığın çizgisi Å cinsindendir, büyük yapıya uzaktan bakınca incelip kaybolur; işleme zinciri varken onun yerine bu çizilir. Ayar: İşleme › Ortam gölgesi ve ana çizgi. | `js/render-fx.js` `edge`, `js/view-fx.js` |
| Yayın biçemi | Kurdele kalınlığı 0,4 → 0,7 (hacimli şerit); ligand beyaz karbonlu, ince top-çubuk. Kip menüsünde ayrıca açılıp kapanır. | `js/viewer.js` `pub` |
| Zincir renkleri | Sekiz renk: altın, lavanta, zeytin, kızıl, gök mavisi, bakır, çivit, deniz yeşili. Açık ve koyu zeminde renk körlüğü için komşu renk farkı denetlendi (en kötü ΔE 16). | `js/data/chem.js` `CHAIN_PALETTE` |
| Cam yüzey | Saydam yüzey kenarda örtücü, ortada saydam (yukarıdaki Malzeme bölümü). | `js/render-material.js` |

Makromolekülde hazır ayar zincir renklerini ve ligandları da açar, gösterim kurdele değilse
kurdeleye geçer. **Yayın sahnesi ve cam yüzey** buna cam yüzeyi (opaklık %50) ekler. Beyaz zeminli
**Yayın görünümü** olduğu gibi kalır.

## Neyi nasıl değiştiriyor

- **Çizim çözünürlüğü (üst örnekleme).** Sahne, ekrandaki boyutunun katı çözünürlükte çizilip
  küçültülerek gösterilir: kenarlar pürüzsüzleşir, ince çubuklar ve yazılar keskinleşir.
  Çizicinin piksel oranı plandaki değere getirilir (`withPixelRatio`), tuvalin CSS boyutu değişmez.
- **Moleküler yüzey.** 3B kitaplığın yüzey sınıfındaki ızgara çarpanı (varsayılan 2) yükseltilir;
  marching cubes daha sık örneklenir, üçgen ağı sıklaşır. Kafein için ölçülen: ızgara 2'de 683 köşe /
  4.086 üçgen, ızgara 4'te 2.790 köşe / 16.728 üçgen. "En yüksek"te bir ek Laplace yumuşatma
  geçişi uygulanır. Sonda yarıçapı (1,4 Å) ve yüzey tanımı **değişmez**: yalnız örnekleme sıklaşır.
- **Kıvrım (kurdele) bölüntüsü.** Modelin `cartoonQuality` değeri yükselir; kurdele eğrileri
  daha çok parçaya bölünür. Biçem yeniden uygulandığında geçerli olur.
- **Küre bölüntüsü.** Kitaplığın küre çizimi varsayılan bölüntüyle çağrılır (ölçüm imleçleri,
  vurgular, çözümleme simgeleri). Modelin kendi atom ve bağları WebGL2'de zaten piksel bazında
  hesaplanır (imposter), orada bölüntü yoktur.
- **Ortam gölgesi.** Görünüm kipi varsayılan olarak "Yumuşak gölge"dir; kalite basamağı gölgenin
  gücünü ve yarıçapını ölçekler. Yazılımsal çizicide (sanal makine, uzak masaüstü) kip "Sade"
  başlar.
- **Netleştirme.** `js/render-fx.js` içindeki son geçiş: komşu piksellerin ortalaması çıkarılıp
  fark geri eklenir (maskeli keskinleştirme). Zemin dışarıda bırakılır. Parlama ve alan
  derinliğinden sonra çalışır, bu yüzden ekran görüntüsüne ve videoya da girer.

## Sınırlar ve güvenlik kemerleri

- **Sahne büyüdükçe kalite kendiliğinden düşer:** ≤300 atom, ≤3.000, ≤25.000 ve üstü için ayrı
  değerler vardır; 25.000 atomun üstünde bütün değerler varsayılanın altına iner.
- **Arka tampon sınırı:** çizilen piksel sayısı 14 milyonu aşmaz (geniş ekranda oran kırpılır).
- **Yüzey ızgarası sınırı:** ızgara gözü sayısı ~2,5 milyonu aşmaz. Sıklaştırılmış yüzey ana iş
  parçacığında hesaplanır, çünkü kitaplığın yüzey işçisi ayrı bir kopya çalıştırır ve ızgara
  yaması oraya geçmez. Sınırın üstünde kitaplığın kendi işçisi ve varsayılan ızgarası kullanılır.
- **Yazılımsal çizici:** kalite zorlanmaz (oran 1×, varsayılan ızgara, netleştirme kapalı).
- **Dışa aktarma:** yüksek çözünürlüklü görüntü alınırken (`capture`) piksel oranına dokunulmaz.
- **Malzeme** her çizicide açıktır (yazılımsal çizici dahil): piksel başına birkaç işlemdir.

## Kod

| Dosya | Görev |
|---|---|
| `js/render-quality.js` | Plan (saf), kitaplık yamaları, sahneye uygulama, ayarın saklanması (`molview.kalite`). |
| `js/render-material.js` | Malzeme takımları, gölgelendirici yaması (saf), cam, program kurucusunun sarılması, yenileme. |
| `js/render-fx.js` | Netleştirme (`sharp`), ana çizgi (`edge`) ve sahne zemini (`vig`) geçişleri; "Görüntü kalitesi" ayar sayfası. |
| `js/view-menus.js` | "Yayın sahnesi (koyu)" ve "Yayın sahnesi ve cam yüzey" hazır ayarları (`sceneLook`, saf), "Yayın biçemi". |
| `js/glass-surface.js` | Cam yüzey: zincir kümeleri, damla yoğunluğu ızgarası (saf), renk tonu. |
| `tests/unit/glass-surface.test.js` | Kümeler, tek atomda yarıçap, ızgara sırası ve doğrudan toplam, şişme, ızgara sınırı, ton (6 test). |
| `js/viewer.js` | Kalitenin bağlanması, yeniden boyutlama, yüzey hesabının sarılması, vurgu kürelerinin bölüntüsü. |
| `js/view-fx.js` | Ortam gölgesi gücü ve yarıçapı. |
| `tests/unit/render-quality.test.js` | Plan, sınırlar, yamalar (11 test). |
| `tests/unit/render-material.test.js` | Kitaplığın gerçek gölgelendiricileri üzerinde yama, cam, derinlik yazımı, geri dönüş, yenileme (14 test). |
| `tests/e2e/render-quality.spec.js` | Uygulamada: ayar sayfası, çözünürlük, yüzey köşe sayısı, netleştirme, malzeme, yüzey bekleme göstergesi (12 test). |
| `tests/e2e/pub-scene.spec.js` | Uygulamada: yayın sahnesi hazır ayarı, yuvarlak zemin, ana çizgi, yayın biçemi, cam malzeme, zincir başına cam yüzey, zemin seçicileri (6 test). |
