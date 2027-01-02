## MolView 0.58.0

**Serbest enerji: belge istemeden, molekülü seçer seçmez**
Serbest enerji ekranı artık dosya istemiyor. Ekran açılınca sahnedeki molekül, üstteki kutuya ad (ya da SMILES, protein kodu) yazılınca o molekül kendiliğinden çözümleniyor: kareler örnekleniyor, değişkenler seçiliyor, yüzey ve bütün parametreler hazır geliyor.
- **Arama satırı ve "Sahnedeki molekül".** Molekül değişince çözümleme kendiliğinden yenileniyor; sekme değiştirmek ya da yeni molekül açmak ekrandan çıkarmıyor.
- **Parametreler sekmesi.** Bütün değişkenlerin ortalaması, sapması ve aralığı tabloda; her satırdan eksen seçilebiliyor. Örneklemenin girdileri (sıcaklık, adım, kare sayısı, tohum, enerji ve sıcaklık kayması) aynı sayfada duruyor.
- **Nasıl örnekleniyor.** Küçük ve orta boy moleküllerde bütün atomlar, yayımlanmış burulma ve van der Waals kurallarıyla; dinamiğin arasına kabul denetimli dönme hamleleri giriyor, böylece burulma havzaları birkaç saniyede doluyor. 20 kalıntıdan uzun protein ve nükleik asitlerde elastik ağ modeli kullanılıyor (nükleik asitte komşuluk yarıçapı 18 Å).
- **Burulma açısı** IUPAC tanımına çekildi: anti 180°, gauche ±60°. Bütanda anti payı, açı dengesine göre %56–68 arasında çıkıyor; bu aralık belgede yazıyor.
- **Süre (bu makinede ölçüldü).** Kafein 3,2 s, aspirin 3,7 s, glukoz 3,9 s; 1BNA 5,9 s; 574 kalıntılı hemoglobin 8,1 s (seçimden yüzeye kadar).
- **Uydurma yok.** Örneklenmiş kümede geçiş hızı ve gerçek zaman ölçeği verilmiyor, nedeni sayfada yazıyor. Çözümlenemeyen yapıda (tek atomlu ya da dönmesi olmayan yapılar) neden açıkça yazılıyor, dosya istenmiyor.
- Dışarıda hesaplanmış yörüngeler, tepe ve pencere dosyaları duruyor; isteğe bağlı bölüme alındı. Projeye kaydedilen çözümleme aynı ayarlarla yeniden örnekleniyor.

**Çalışma ekranları üst çubukta**
Tablo, Yerleştirme, Serbest enerji, ADMET ve Hesap düğmeleri sahnenin üstünden alınıp üst şeritteki sekme satırına, Yardım'ın sağına taşındı. Sahnenin üstünde yalnız görünüm biçimleri kaldı: 3B, 2B formül, 3B + 2B, Çiz.
- Açık ekran dolu düğmeyle gösteriliyor; ekran değiştirmek seçili şerit sekmesini değiştirmiyor.
- Pencere daraldıkça sırayla komut araması simgeye iniyor, geri bildirim yazısı kalkıyor, aralar daralıyor; yine sığmazsa satır kayıyor ve **»** düğmesi sığmayan sekme ve ekranları menüde açıyor.
- Komut paletinde (Ctrl+K) bu düğmeler "Çalışma ekranları" başlığı altında.

**Mac: uygulama kendini güncelliyor**
Mac sürümü bugüne kadar kendini güncellemiyordu; yeni sürüm çıkınca yalnız indirme sayfasını açıyordu. Artık güncelleme uygulamanın içinde yapılıyor: **Güncelle ve yeniden başlat**.
- Yeni paket indiriliyor ve yayımlanan sha512 özetiyle doğrulanıyor; özet tutmazsa kurulmuyor ve dosya siliniyor.
- Disk görüntüsü bağlanıp yeni uygulama kurulunun yanına açılıyor, karantina imi kaldırılıyor ve eskisinin yerine taşınıyor; bir aksilikte eski sürüm geri konuyor.
- İndirme yüzdesi ve kurulum durumu arayüzde görünüyor; bitince "Şimdi yeniden başlat" soruluyor.
- Yer yetmiyorsa (indirme ve uygulama diski ayrı ayrı denetleniyor), uygulama geçici bir kopyadan çalışıyorsa ya da bulunduğu klasöre yazılamıyorsa nedeni yazılıp indirme sayfası açılıyor.
- Yarıda kalan güncellemelerin artıkları açılışta siliniyor. Projeler ve ayarlar uygulama paketinin dışında durduğu için korunuyor.
- **0.57.0 ve öncesi kurulu Mac sürümleri kendilerini güncelleyemez**: bu sürüm bir kez elle kurulmalı, sonrakiler uygulama içinden gelir.

## MolView 0.57.0

**ADMET çalışma ekranı**
Görünüm sekmelerine **ADMET** eklendi: açık molekülün fizikokimyasal özellikleri, ilaç benzerliği süzgeçleri ve emilim, dağılım, metabolizma, atılım, toksisite uç noktaları tek sayfada toplanıyor. Sayfa açıkken öteki paneller gizleniyor, başlıktaki **Ekran** menüsünden geri geliyor.
- **Uydurma sonuç yok.** Her satır ya hesaplanıyor ya da "Hesaplanmadı" görünüyor; hesaplanmayan satırın değeri boş kalıyor ve ayrıntısında nedeni yazıyor. Doğrudan hesaplanan tanımlayıcılar (kütle, TPSA, logP…) öğrenmeli model tahmini diye sunulmuyor, yöntem sütununda "Yapıdan doğrudan hesap" yazıyor.
- **Yöntem kartı.** Satıra tıklayınca nasıl hesaplandığı, kaynağı, birimi, yönü, sınırları, kapsamı ve kapsam dışı durumlar açılıyor. Renkli nokta yalnız eşiği yayımlanmış uç noktalarda çıkıyor.
- **Grafikler.** İlaç benzerliği radarı, yapı süzgeci radarı, emilim haritası ve toksisite profili; her eksen kendi ölçeğinde, eşikler çizgiyle gösteriliyor.
- **Toplu tarama.** Tablodaki ya da kütüphaneden seçilen moleküller taranıyor, ısı haritasında karşılaştırılıyor, süzülüyor ve CSV/rapor olarak dışa aktarılıyor.
- **Uyarı.** Kestirimler deneysel ölçüm, klinik karar ya da ilaç güvenliği sonucu değildir; bu uyarı sayfanın başında ve dışa aktarılan her dosyada yazıyor.

**3B görüntü kalitesi**
Moleküllerin 3B görünümü değişti. Ayarlar › İşleme › **Görüntü kalitesi**: kalite (Standart, Yüksek, En yüksek), **malzeme** (Mat, Saten, Parlak) ve netleştirme.
- **Parlak malzeme (varsayılan).** Küreler, bağlar, kurdeleler ve yüzeyler artık parlıyor: her atomda ışık yansıması var, kenarlar koyulaşıyor, ışık almayan yüz simsiyaha düşmüyor. Önceki sürümlerde çizim yalnız yayınık ışıkla yapıldığından görüntü mat ve düzdü. Renkler ve ölçek değişmedi, yalnız ışık hesabı değişti. Eski görünümü isteyen **Mat**'ı seçebilir; Mat, önceki sürümün çizimini birebir verir.
- Sahne ekrandaki boyutunun 2–4 katı çözünürlükte çizilip küçültülüyor: kenarlar pürüzsüz, ince çubuklar ve yazılar keskin.
- Moleküler yüzeyin ızgarası sıklaşıyor; kafein için köşe sayısı 683'ten 2.790'a, üçgen sayısı 4.086'dan 16.728'e çıkıyor. Sonda yarıçapı ve yüzey tanımı değişmiyor, yalnız örnekleme sıklaşıyor.
- Kurdele bölüntüsü ve küre bölüntüsü yükseliyor, ortam gölgesi varsayılan olarak açık geliyor, son geçişte keskinleştirme süzgeci çalışıyor (ekran görüntüsüne ve videoya da giriyor).
- Sahne büyüdükçe bütün değerler kendiliğinden düşüyor; yazılımsal çizicide (sanal makine, uzak masaüstü) kalite zorlanmıyor.

**Yayın sahnesi**
Şerit › Görünüm › **Kip** menüsünde **Yayın sahnesi (koyu)**: yayın şekillerindeki koyu sahne görünümü tek tıkla kuruluyor.
- **Sahne zemini.** Ortası açık, kenarlara doğru koyulaşan yuvarlak geçiş. Zemin seçicisinde ve Ayarlar › Arka plan'da "Sahne" olarak da var.
- **Ana çizgi artık görünüyor.** Kontur ekran pikseliyle çiziliyor (1,5 px, koyuluk %85; İşleme ayarlarından değişiyor). Önceki çizgi Å cinsindendi, büyük proteinlerde uzaktan bakınca kayboluyordu.
- **Yayın biçemi.** Kalın, hacimli kurdele ve beyaz karbonlu ince top-çubuk ligand; kip menüsünde ayrıca açılıp kapanıyor.
- **Zincir renkleri.** Sekiz yeni renk (altın, lavanta, zeytin, kızıl, gök mavisi, bakır, çivit, deniz yeşili); açık ve koyu zeminde renk körlüğü için komşu renk farkı ölçülerek seçildi. Bütün zincir renklendirmelerinde geçerli.
- **Cam yüzey.** Yüzey türlerine **Cam (zincir başına yumuşak zarf)** eklendi; kip menüsünde **Yayın sahnesi ve cam yüzey** onu da açıyor. Her zincir kendi renginde pürüzsüz, saydam bir zarfla sarılıyor: ortası saydam, kenarı açık tona ve beyaza doğru parlıyor, üstünde parlama noktaları var. İçteki kurdele ve ligand görünüyor, konturu camın ardından da seçiliyor. Öteki saydam yüzeyler de aynı cam malzemeyle çiziliyor (Parlak ve Saten'de; Mat'ta önceki görünüm).
- Beyaz zeminli **Yayın görünümü** olduğu gibi duruyor.

**Yayın şekli**
Her grafiğin menüsünde **Yayın şekli…** var: şekli yazıya, sunuma ya da postere hazır duruma getiriyor.
- **Fiziksel ölçü.** Sütun genişliği (85, 114, 174, 254, 400 mm), çözünürlük (300/600/1200 nokta/inç) ve punto; ekrandaki ile basılan aynı oluyor.
- **Renk.** Altı renklik dizi, yan yana her çift üç renk körlüğü türünde benzetilip ölçülerek seçildi; yedinci eğriye yeni renk üretilmiyor, aynı renkler çizgi deseniyle ayrılıyor. Gri tonlama seçeneği var, gökkuşağı skalası kullanılmıyor.
- **Şekil denetimi.** Yazı ve çizgi puntosu, renk sayısı, eğrilerin renk körlüğündeki ayrımı, kırmızı–yeşil çifti, zemin karşıtlığı, eksen adı ve birimi, gösterge, renk skalası ve panel harfi sayıyla denetleniyor.
- **Çok panelli şekil.** Açık grafikler a/b/c harfleriyle tek şekle diziliyor; SVG (yazılar metin kalıyor), TIFF ya da PNG olarak seçilen genişlikte kaydediliyor.

**Serbest enerjide dosya zorunlu değil**
Ekran artık açık molekülle de çalışıyor: yörünge dosyası yoksa açık yapıdan kareler örnekleniyor, önerilen değişkenlerle yüzey hesaplanıyor. Dosya yükleme yolu olduğu gibi duruyor.

**Asistan bütün ekranlara erişiyor**
Uygulama içindeki asistan (Ctrl+J) okuyabildiği her ekranı okuyor ve kullanıcı isterse işlemi kendisi başlatıyor: molekül açma ve arama, özellik ve güvenlik, ADMET çalışması ve toplu tarama, hesap kurma ve sonuç okuma, yerleştirme kurulumu, serbest enerji, etkileşim diyagramı, tablo, rapor ve görünüm. Yanıtlar yalnız araçtan dönen sayılara dayanıyor; araç sonuç vermediyse "bulunamadı" diyor. Ekranı değiştiren, dosya yazan ya da uzun süren işlemler yalnız açıkça istenince yapılıyor. **neler_yapabilirim** aracı yetki listesini olduğu gibi veriyor.

**Düzeltmeler**
- Yüzey hesaplanırken yüzey kapatılır ya da başka molekül açılırsa "Yüzey hesaplanıyor…" göstergesi ekranda takılı kalıyordu; artık kalkıyor.

**Sınırlar**
- ADMET uç noktaları kestirimdir; eşiği yayımlanmamış uç noktalar renksiz kalır, kapsam dışı yapılarda satır boş görünür.
- Şekil denetimi grafiğin verdiği bilgiyle çalışır: eksen biriminin parantez içinde yazılması beklenir.
- Yüksek görüntü kalitesi ekran kartına yüktür; sahne büyüdükçe kalite kendiliğinden düşer.

Ayrıntılar: `docs/admet.md`, `docs/goruntu-kalitesi.md`, `docs/yayin-sekli.md`, `docs/asistan-yetkileri.md`.

## MolView 0.56.0

**Serbest enerji yüzeyi**
Görünüm sekmelerine **Serbest enerji** eklendi (Biyoloji ve Hesaplama şeritlerinden de açılır). Ekran, etkileşim diyagramı sayfasının düzenindedir: solda 3B sahne, sağda yüzey sayfası, kenarlarda simge çubukları. Ayarlar, sonuçlar, kare dizisi ve öteki paneller istenince açılır; bölmelerin kenarı sürüklenir.
- **Kısa yol.** Yapı ve yörünge dosyasını birlikte seçin, önerilen değişkenleri onaylayın, **Yüzeyi hesapla**'ya basın. Denemek için **Örnek aç**: küçük bir peptit, boşlukta ve örtük suda.
- **Yüzeyden yapıya.** Haritada ya da 3B yüzeyde bir noktaya tıklayınca o noktanın enerjisi yazılır, en yakın karelerin yapısı 3B sahnede açılır. Kareler oynatılır, değişkenlerin dizisi aynı anda ilerler.
- **Gösterimler.** 2B kontur haritası, tabanında izdüşümü olan 3B yüzey, 1B profil, olasılık, havzalara çizgiyle bağlı yapılar, geçiş süreleriyle durum çizimi, koşul karşılaştırması, fark ve belirsizlik haritası, değişken çiftleri.
- **Değişkenler.** RMSD, dönme yarıçapı, uzaklık, açı, burulma, temas, doğal temas oranı, koordinasyon, hidrojen bağı, yol değişkeni, temel bileşenler (PCA, TICA), dosyadaki sütun ve kullanıcı formülü.
- **Yöntemler.** Yansız ve ağırlıklı histogram, metadinamik (tepe toplamı ve kare ağırlığı), şemsiye örnekleme (WHAM, MBAR), uyarlanır sapma kuvveti. Veriye uymayan yöntemin nedeni yazar; uygulanmayan yöntemler listede açıkça belirtilir.
- **Dosyalar.** PDB, mmCIF, GRO, PSF, PRMTOP, XYZ; XTC, TRR, DCD, NetCDF; COLVAR, HILLS, xvg, CSV, pencere listesi ve ortalama kuvvet ızgaraları.
- **Güvenilirlik.** Bağımsız örnek sayısı, iki yarının farkı, aralık sayısına duyarlılık, pencere örtüşmesi ve %95 aralık. Örneklenmemiş alan boş bırakılır, düzleştirme siz açmadıkça yapılmaz. Yorum bölümündeki her cümle dayandığı sayıyı gösterir.
- **Dışa aktarma.** PNG, SVG, PDF, CSV, JSON, HDF5, temsilci yapılar, rapor ve hepsini içeren ZIP; dosya özetleri ve ayarlar kayıtlı olduğundan sonuç yinelenebilir.
- **Dinamikte geliştirilmiş örnekleme.** Hesap ekranındaki moleküler dinamik işine metadinamik, şemsiye pencereleri ve uyarlanır sapma kuvveti eklendi; sonuç tek düğmeyle serbest enerji ekranında açılır.

**İlaç ve tıbbi bilgiler kartı**
Bilgi panelinde açık bileşiğin endikasyonu, ilaç sınıfı, geliştirme aşaması, uygulama yolu, uyarıları, etki hedefleri ve etkileşimleri toplanır; her maddenin altında kaynağı yazar. Rapora eklenir, CSV olarak kaydedilir. **Bilgi amaçlıdır, tıbbi tavsiye değildir.**

**Ölçülmüş spektrumlar penceresi**
Yayımlanmış NMR (¹H, ¹³C, ¹⁵N, ¹⁹F, ³¹P, 2B), kütle, IR, Raman ve UV ölçümleri aile sekmelerinde listelenir. Tepe listesi uygulamanın kendi grafiğiyle çizilir, kaynağın spektrum görseli altında telif satırıyla gösterilir. "Kestirilenle karşılaştır" ölçülen ¹H/¹³C kaymalarını yapıdan kestirilenlerle puanlar.
- Bilgiler siz isteyince getirilir ve bu bilgisayarda saklanır; ikinci açılışta internet gerekmez. Ayarlar › Alan'da önbellek boyutu ve **Temizle** düğmesi vardır. Çevrimiçi kaynaklar kapalıyken istek yapılmaz.

**Sınırlar**
- Serbest enerji yüzeyi bir kestirimdir: seçilen değişkenlere ve örneklemenin yeterliliğine bağlıdır. Engel tek başına hız ya da bağlanma gücü vermez.
- Uygulamanın kendi dinamiği küçük ve orta boy moleküller içindir; büyük proteinler için dışarıda üretilmiş yörünge yüklenir.
- Klinik çalışma, ürün ve etkileşim listelerinde yalnız kayıt sayısı ve kaydı açan bağlantı görünür. Kayıt metinleri kaynağın dilindedir.

Ayrıntılar: `docs/serbest-enerji.md`, `docs/bilesik-bilgi.md`.

## MolView 0.55.0

**Yerleştirme (protein–ligand)**
Biyoloji şeridindeki **Yerleştirme** ekranı on adımlı bir iş akışı oldu: solda adımlar, ortada 3B sahne, sağda pozlar. Ekran açılınca yan paneller gizlenir ve sahne genişler; başka görünüme geçilince geri gelir.
- **1 · Hazırlanmış protein.** PDB'nin özeti çıkar (zincir, su, yabancı grup, kopukluk, metal); zincir, su, yabancı grup ve pH seçilip **Hazırla** denir. Hazırlık polar hidrojenleri standart geometriyle yerleştirir (N–H 1,01 Å, O–H 0,97 Å, S–H 1,34 Å; dönebilen O–H ve NH₃⁺ için 15°'lik tarama), His tautomerini ve Asp/Glu/Lys/Cys durumlarını pH'a göre seçer, yaptığı her şeyi günlüğe yazar. Hidrojeni olmayan bir kristal yapıda protein tarafında hiç hidrojen bağı vericisi yoktur; hazırlıktan sonra bu sayı örnek yapılarda 0 → 43 ve 0 → 94 olur, yani omurga ve yan zincir hidrojen bağları skora ilk kez giriyor. Eski sürümlerin skorları bununla karşılaştırılamaz.
- **2-4 · Ligand, 3B yapı, protonasyon.** Açık molekül, SMILES/ad ya da 2B çizim tahtası; 3B yapı kurulup enerjisi düşürülür, istenirse 2/4/8 halka konformeri denenir; pH'a göre mikro-tür seçilir (karboksil −1, amin +1). pH'a çok yakın merkezler nötr bırakılır ve bu panelde yazar. Ağır atom, dönebilen bağ, kütle ve net yük listelenir.
- **5 · Aktif bölge.** **Cepleri bul** proteini 0,8 Å ızgarayla tarar, gömülü boşlukları hacme göre sıralar ve çeper kalıntılarını listeler; kristal ligandı olan yapılarda bölge doğrudan ondan alınabilir. Seçilen cep sahnede görünür.
- **6 · Arama kutusu.** Kutu sahnede tel çerçeve olarak çizilir; altı yüz tutamağı sürüklenerek büyütülür küçültülür (karşı yüz yerinde kalır, Alt ile iki yüz birden), merkez tutamağı taşır. Hacim, ızgara nokta sayısı ve uyarılar anında güncellenir.
- **7 · Motor.** İki skorlama, üç kip (tam arama, yerel iyileştirme, yalnız skor), titizlik, poz sayısı, enerji aralığı ve tohum; en çok 6 **esnek yan zincir**; ilerleme çubuğu ve **İptal** (iptalde o ana kadarki pozlar listelenir). Yerel iyileştirme ve yalnız skor seçili pozu yeniden puanlar.
- **8 · Pozlar ve skorlar.** Poz, tahmini skor, RMSD alt/üst sınırı, küme ve ligand verimi; seçili poz için moleküller arası, molekül içi ve burulma terimleri ile kutu kenarına uzaklık. Kümeleme simetri düzeltmeli RMSD ile yapılır (benzen halkasının dönmesi 0 Å verir).
- **9 · 3B inceleme.** Poz, ligandın mol dosyasına geri yazılır (bağlar ve apolar hidrojenler korunur), sahnede yeşil görünür; pozlar arasında gezilir, temas çizgileri çizilir, kristal pozla karşılaştırma yeniden yerleştirme RMSD'si olarak yazar. Poz ana sahneye alınır, yapı olarak kaydedilir ya da katmanlı hesaba gönderilir.
- **10 · Etkileşim raporu.** Seçili pozun temasları 17 türle çözümlenir, listelenir, 2B diyagram ekranında çizilir, CSV olarak kaydedilir. PDF rapor hazırlık özetini, bölgeyi, kutuyu, motor ayarlarını, poz tablosunu ve temasları içerir. Koşu projeye kaydedilir.
- **Skor bir tahmindir.** Deneysel bağlanma afinitesi (K_d, K_i, IC50) ya da biyolojik etkinlik değildir; aynı hedefte benzer büyüklükteki ligandlar için kaba bir sıralama verir. Bu not arayüzde, CSV başlığında ve raporun en üstünde yazar.
- Ölçülen yeniden yerleştirme doğruluğu ve süreler, yöntem ve sınırlarla birlikte `docs/yerlestirme.md` dosyasında yazılıdır.
- Motor uygulamayla birlikte gelir, internetsiz ve çok iş parçacıklı çalışır; ek kurulum yoktur.

**Düzeltmeler**
- Kükürt–hidrojen atom türü yanlış yazıldığı için serbest sisteini olan proteinlerde motor iş parçacığı çöküyordu; artık doğru tür yazılıyor ve bu yapılar yerleştirilebiliyor.
- Motor hata verdiğinde ya da iş parçacığı durduğunda artık zaman aşımı beklenmiyor, hata hemen bildiriliyor; zaman sınırı ligandın büyüklüğüne göre ayarlanıyor.
- Protonasyon kimyası: üre, karbamat, amit ve sülfonamit azotları artık baz sayılmıyor; bu yüzden bazı ligandlar yanlış yükle hazırlanıyordu.
- Hesap kuyruğu: uygulama kapanırken işin son durumu diske yazılana kadar bekliyor.
- Görünüm değişiminde arama kutusunun çizgileri geçersiz koordinatla çizilmiyor.
- Dışa aktarma dosya adları ligand adındaki geçersiz imlerden arındırılıyor.

## MolView 0.54.0

**Etkileşim diyagramı**
Ligandın çevresiyle kurduğu etkileşimleri tek tıkla 2B kâğıda çizer. Ana sayfa ve Biyoloji şeridindeki
**Diyagram** düğmesi sahnenin sağında tasarımcıyı açar.
- **17 etkileşim türü:** çakışma, hidrojen bağı, halojen bağı, iyonik etkileşim, metal bağı, karbonil etkileşimi, katyon–π, karbon–π, donör–π, halojen–π, kükürt–π, π–π, amit–π, amit–amit, hidrofobik, aromatik ve polar temas. Her tür kendi simgesi ve rengiyle çizilir; omurga ve yan zincir çizgileri ayrı renktir.
- **Çevre:** ligandın 4,75 Å çevresindeki kalıntılar ve sular etiketlenir, ligandın çözücüye açık yüzeyi mavi lekeyle, cebin sınırı ince eğriyle gösterilir.
- **Her ligand bir sekme:** belgedeki bütün ligandlar için ayrı çizim açılır (seçim varsa yalnız seçilen), 12'den çoğu sekmelerin yanındaki listeden gelir.
- **2B ile 3B birlikte çalışır:** çizimde tıklanan etiket, atom ya da çizgi 3B'de de seçilir (Ctrl ekler), çift tık 3B görünümü oraya yakınlaştırır; aynı simgeler 3B sahnede de görünür, "3B'yi hizala" sahneyi çizimle aynı yöne çevirir.
- **Sade ekran:** diyagram açılınca ekranda yalnız 3B ve diyagram kalır; öbür paneller diyagram başlığındaki menüden ya da pencere kenarından istenince açılır, diyagram kapanınca eski düzen geri gelir.
- **Çizimde düzenleme:** Ekle aracıyla seçili elementi ya da hazır parçayı tıklanan atoma bağlarsınız, Sil aracıyla atom kaldırılır; değişiklik 3B yapıya işlenir ve geri alınabilir. Protein dosyalarında ligand düzenleme PDB biçiminde çalışır.
- **Elle düzen:** etiketler, simgeler ve açıklama kutusu sürüklenir; açıklama satırına tıklamak o türü gizler, çift tıklamak rengini değiştirir (48 hazır renk, tayf, HSV/RGB, saydamlık, HTML kodu).
- **Ayarlar:** tür başına aç/kapa, her türün uzaklık ve açı sınırı, suların gösterimi, cep çizgisi, etiket biçimi, yazı boyu; renkleri sıfırlama ve varsayılana dönme.
- **Kayıt:** PNG, JPEG, BMP, SVG, TIFF ve EPS; temas listesi CSV; "Tabloya kaydet" ve "Rapora ekle". Çizimler proje dosyasında saklanır, açınca yerli yerinde gelir.
- Hidrojeni olmayan kristal yapılarda hidrojen bağları uzaklıktan bulunur; bu davranış ayarlardan kapatılabilir.
- Çizim geometriktir, enerji hesabı değildir.

**Düzeltmeler**
- Beş üyeli aromatik halkalarda bağ mertebesi algısı düzeltildi.
- “Sık kullanılanlar”daki reseptör seçimi artık çalışıyor (su ve ligand dışındaki atomları seçer).
- Sağ sütun kapalıyken Geçmiş ve Varlıklar kısayolları (Alt+3, Alt+4) artık sütunu açar.
- Denetçi: yavaş ekranlarda kutuya yazılan değer, panel o sırada yenilenirse artık silinmiyor.

## MolView 0.53.0

**Yeni ana pencere**
Pencere sekiz bölümden oluşur; her panel iğnelenir, gizlenir ve kenarından sürüklenerek boyutlanır. Düzeniniz saklanır.
- **Araç şeridi:** Ana sayfa, Düzenle, Görselleştirme, Animasyon, Biyoloji, Hesaplama, Uygulamalar, Arayüz ve Yardım sekmeleri; kristal açıkken Kristal sekmesi de gelir. Her aracın altında adı, her grubun altında grup adı yazar. Önceki sürümdeki bütün araçlar yerinde.
- **Komut arama (Ctrl+K):** bütün araçlar adıyla bulunur ve çalıştırılır.
- Şerit ok düğmesiyle, sekmeye çift tıklayarak ya da Ctrl+F1 ile küçülür.

**Belge paneli**
- Açık yapının ağacı: halkalar, fonksiyonel gruplar, elementler, atomlar ve bağlar; proteinde zincirler, kalıntılar, omurga ve yan zincirler, ligandlar, su. Gruplar, notlar, ölçümler, konformasyonlar, kameralar (kayıtlı görünümler) ve sunumlar da buradadır.
- Kutucuk görünürlüğü, ada tıklamak seçimi değiştirir. Ctrl ve Shift ile çoklu seçim, sağ tıkla menü.
- Arama kutusuna sorgu yazılabilir: “zincir A”, “kalıntı 3-20”, “5 Å ligand”, “zincir A ve değil su”.

**Sahne**
- **Seçim süzgeci:** atom, bağ, halka, fonksiyonel grup, molekül, kalıntı, omurga, yan zincir, zincir, ligand ya da su seçin. Ctrl ekler, Alt çıkarır; üst düzey, benzer, bağlı ve çevre seçimi vardır. Delete seçili atomları siler.
- **Parlama (bloom) işlemesi:** görüntünün en parlak yerleri çevresine ışık yayar; geçiş sayısı, eşik ve güç ayarlanır.
- **Alan derinliği, zemin ızgarası ve zemine düşen yumuşak gölge.** Bu efektler görüntü ve video kayıtlarına da girer. Sahnenin köşesinde canlı ölçek çubuğu vardır.
- **Taşı** aracında oklar öteler, halkalar döndürür; **Bük** aracı bağın burulma açısını değiştirir. Izgara ve açı yakalaması vardır.
- **Canlı benzetim:** yapı sahnede hareket eder, atomlar tutulup çekilebilir. Gösterim amaçlıdır; nicel sonuç için hesap araçlarını kullanın.
- Yön küpü, gezinme çubuğu, kenarlarda düzenlenebilir araç şeritleri ve resimli ipucu kartları.

**Animatör**
- Zaman çizgisi, anahtar kareler ve 34 efekt: belirme, kaybolma, atom atom ortaya çıkma, birleştirme, dağıtma, kenetlenme, taşıma, döndürme, yol oynatma, kamera hareketleri ve daha fazlası.
- Bir kez, döngü ve ileri-geri oynatma; 31 hız eğrisi; sürükleyerek zamanlama.
- Sunum video, GIF ya da tek tek kare olarak kaydedilir ve proje dosyasında saklanır.

**Denetçi, Geçmiş ve Varlıklar**
- **Denetçi:** seçimin kimliği, yapısı, konumu ve özellikleri; element, yük, konum, renk ve gösterim buradan değişir. Molekül bilgi kartları yanındaki Bilgi sekmesindedir.
- **Geçmiş:** yaptığınız her işlem adıyla listelenir; satıra tıklayınca belge o ana döner. Ctrl+Z ve Ctrl+Y aynı listeyi kullanır.
- **Varlıklar:** halkalar, fonksiyonel gruplar, amino asitler, nükleozitler, çözücüler ve kütüphane yapıları küçük resimleriyle; çift tıklayın ya da sahneye sürükleyin.

**Durum çubuğu**
- Son işlem ve üzerine gelinen aracın açıklaması solda; atom, elektron ve nokta grubu bilgisi ile gösterim anahtarları sağda.

**Görünüş**
- Paneller kenara yapışık, ince ayraçlı ve düz başlıklı; simgeler iki renkli ve daha büyük.
- Ayarlar bölümlere ayrıldı; “İşleme” bölümünde bütün sahne efektleri bir arada.
- Kısayol listesi konulara ayrıldı ve yeni panellerin kısayolları (Alt+1…8) eklendi.

**Düzeltmeler**
- Mac’te güncelleme denetimi her zaman HTTP 404 hatası veriyordu (0.52.0’da “dosyalar henüz yayımlanmamış” diye görünüyordu); düzeltildi. **Mac kullanıcıları bu sürümü bir kez sürümler sayfasından elle kurmalı**; sonraki sürümler uygulamada bildirilir.
- Güncelleme sunucusu geçici olarak yanıt vermezse yeniden denenir. Yine olmazsa nedeni yazılır ve “İndirme sayfasını aç” düğmesi çıkar.
- Yarıda kalan güncelleme indirmesi artık sessizce bırakılmıyor, bildiriliyor.
- Yardımcı düğmesi (Mol) üst çubuğa taşındı; hesap ekranındaki düğmeleri ve bilgi kutusunu örtmüyor.
- Kenetlenme sahnesi öbür 3B sahnelerle aynı zemini kullanıyor.
- “Son açılanlar”da uzun protein adları tek satırda kalıyor.
- Yazı karşıtlığı bütün ana ekranlarda erişilebilirlik ölçütünü (AA) karşılıyor.
- Büyük proteinlerde çok sayıda atomu seçmek ya da vurgulamak birkaç kat hızlandı.
- İngilizce arayüzde amino asit ve nükleotit adları ile bazı ipuçları Türkçe kalıyordu; çevrildi.

## MolView 0.52.0

**Ham spektrum işleme**
- Çözümleme şeridine "Ham spektrum ve doğrulama…" eklendi. Cihazdan gelen ham NMR verisi (FID) doğrudan okunur: JCAMP-DX NTUPLES sayfaları ya da zaman–gerçek–sanal sütunlu düz metin. İşlenmiş spektrum dosyaları da açılabilir.
- İşleme adımları pencereden ayarlanır: çizgi genişletme (üstel pencere), sıfır doldurma, hızlı Fourier dönüşümü, sabit (ph0) ve birinci derece (ph1) faz düzeltmesi, eşitsiz en küçük karelerle temel çizgi ve referans kaydırması. "Kendiliğinden faz" seçeneği fazı kendisi arar; bulduğu değerler alanlara yazılır, istenirse elle değiştirilebilir.
- Spektrum ppm ekseninde (azalan) çizilir; tepeler gürültü katına ve en küçük tepe oranına göre seçilir, parabolik uç ile alt nokta hassasiyetinde yerleştirilir. Yakın çizgiler tek çokluk olarak toplanır: çizgi sayısından s, d, t, q, quint, sext, sept adları, dd ve dt ayrımı ve J değerleri (Hz) bulunur. Her bölgenin integrali ve bağıl proton payı tabloya yazılır; tablo CSV olarak kaydedilebilir ya da tablo ekranına aktarılabilir.

**Otomatik yapı doğrulama**
- "Doğrulama" sekmesi açık yapının kestirilen kaymalarıyla ölçülen tepeleri karşılaştırır. Kestirim kuantum hesabı gerektirmez: sp³ karbonda Grant–Paul bağıntısı ve hetero atom α/β/γ katkıları, aromatik halkada ipso/orto/meta/para katkıları, karbonil alt türlerine (aldehit, keton, asit, ester, amit) göre temel değerler, aynı karbondaki elektronegatif gruplar için çift düzeltmesi kullanılır; eşdeğer atomlar tek sinyalde toplanır. Tipik sapma ¹H için ±0,3 ppm, ¹³C için ±4 ppm; değişken protonlar (OH, NH) geniş hoşgörüyle değerlendirilir. Kuantum perdeleme sonucunuz varsa kaymaları "elle girilen liste" olarak yapıştırabilirsiniz.
- Eşleştirme en küçük toplam farkı veren atamadır (Macar yöntemi), yani yakın iki sinyal birbirine karışmaz. Sonuç 0–100 arası bir puan ve "uyuyor / kararsız / uymuyor" yargısıdır; ortalama ve en büyük sapma, eşleşen, eksik ve fazla tepe sayısı ile integral uyumu ayrı ayrı görünür. Atama tablosu hangi atomun hangi tepeye düştüğünü, farkını ve proton sayısını gösterir.
- "Açık yapıları sırala" düğmesi sekmelerdeki bütün yapıları aynı spektruma göre puanlar ve en iyiden başlayarak sıralar; birinciyle ikinci arasındaki fark da yazılır. Bütün tablolar CSV olarak kaydedilebilir.

**Düzeltme**
- 0.51.0 yayını, sürüm notları dosyası GitHub'ın 125 000 karakterlik gövde sınırını aştığı için tamamlanamamıştı. Yayın adımı artık gövdeyi yalnız o sürümün bölümünden kuruyor; 0.51.0 ile gelen pKa–tautomer penceresi ve yapı kurucular (polimer, dilim/yüzey ve adsorpsiyon, çözücü kutusu) bu sürümle birlikte geliyor.

## MolView 0.51.0

**pKa, protonasyon durumu ve tautomerler**
- Çözümleme şeridine "pKa ve tautomer…" eklendi. Açık yapıdaki iyonlaşabilir merkezler bulunur ve her biri için pKa kestirilir: grubun temel değeri, aromatik halkaya bağlıysa Hammett σ/σ⁻ katkıları (orto, meta, para ayrı), zincirde uzaklıkla sönen Taft benzeri toplam, amino asitlerde iç yük etkileşimi. Her merkezin katkıları ayrı ayrı tabloda görünür, böylece sayının nereden geldiği okunabilir.
- pH'ı değiştirdiğinizde ortalama yük, baskın tür ve mikro-tür payları anında güncellenir; tür payları pH'a karşı çizilir, izoelektrik nokta ve dağılma katsayısı (logD) hesaplanır.
- Seçtiğiniz merkezin eşlenik asidini ya da bazını tek düğmeyle yeni sekmede açabilirsiniz; termodinamik döngü bölümünde iki yapının kuantum kimyası serbest enerjileriyle mutlak ya da kıyas asidine göre bağıl pKa bulunur.
- Tautomer sekmesi 1,3 ve 1,5 proton göçlerini sayar (keto–enol anahtarı isteğe bağlı), bakışımla eşdeğer olanları ayıklar ve kural tabanlı bir ölçütle sıralar: amit imidik asitten, keto enolden, 2-piridon hidroksipiridinden kararlı çıkar. Kuantum kimyası enerjisi varsa sıralama ona göre yeniden yapılır; baskın tautomer sahnede açılabilir.
- Bütün tablolar CSV olarak kaydedilebilir ya da tablo ekranına yazılabilir.

**Yapı kurucular: polimer, yüzey ve çözücü kutusu**
- Çözümleme şeridine "Yapı kurucular…" eklendi; üç sekmesi var.
- **Polimer**: 17 hazır monomerden (etilen, propilen, stiren, metil metakrilat, laktik asit, etilen tereftalat, dimetilsiloksan ve ötekiler) zincir kurulur. Homopolimer ya da iki monomerle ardışık, blok ve rastgele kopolimer; izotaktik, sindiyotaktik ve ataktik yazım; uç grubu seçimi. Zincirin formülü, kütlesi ve SMILES'i anında görünür, "3B zinciri kur" ile yapı sahnede açılır. Flory–Schulz ya da Schulz–Zimm dağılımıyla Mn, Mw ve dağılım genişliği (Đ) hesaplanır ve eğri çizilir.
- **Dilim ve yüzey**: açık kristalden istediğiniz (hkl) düzleminde dilim kesilir — katman sayısı, iki yüzey arasındaki vakum ve sonlandırma düzlemi seçilir, yüzey normali z eksenine döndürülür. Yüzey alanı, kalınlık ve atom sayısı bildirilir. Üst, köprü ve çukur bölgeler bulunur; H, O, OH, CO, su, amonyak ya da açık moleküldeki yapı seçtiğiniz bölgeye verilen yükseklikte yerleştirilir ve yeni sekmede açılır.
- **Çözücü kutusu**: 20 yaygın çözücüden biri seçilir, hedef yoğunluktan molekül sayısı bulunur ve periyodik kutu çakışmasız doldurulur. Açık molekül varsa çözünen olarak ortaya konur, yükü karşı iyonlarla dengelenir, istenirse ayrıca iyon eklenir. Aynı tohum her zaman aynı kutuyu verir; sonuç sahnede açılır ya da dosyaya kaydedilir.

**Düzeltmeler**
- Yeni sürüm yayımlanırken güncelleme dosyaları henüz yüklenmemişken denetim yapıldığında çıkan ham "HTTP 404" hatası artık anlaşılır bir iletiyle veriliyor: dosyaların henüz yayımlanmadığı söyleniyor ve birkaç dakika sonra yeniden denemeniz öneriliyor.

## MolView 0.50.0

**Kinetik: hız sabitinden tepkime modeline**
- İşler şeridine ve Sonuçlar menüsüne "Kinetik…" eklendi. Bitmiş frekans hesaplarından girenleri, geçiş durumunu ve ürünleri seçtiğinizde geçiş durumu kuramıyla hız sabiti hesaplanır: ΔG‡, ΔH‡, ΔS‡, denge sabiti, yarı ömür ve ters yöndeki hız bir tabloda görünür.
- Standart durum seçilebilir (gaz fazı 1 atm ya da çözeltide 1 M); iki ya da daha çok molekülün birleştiği tepkimelerde derişim düzeltmesi kendiliğinden uygulanır.
- Tünelleme: Wigner düzeltmesi ya da asimetrik Eckart engeli. Küçük sanal frekansta düzeltme bire yaklaşır, engel büyüdükçe parabolik sınıra oturur — ikisi de sınanıyor.
- Sıcaklık taraması k(T) eğrisini çizer; aynı veriden Arrhenius (Eₐ, A) ve Eyring (ΔH‡, ΔS‡) uydurmaları yapılır. Değişimsel kuramda yol boyunca en yüksek serbest enerjili nokta seçilir.
- **Kinetik model**: "2A + B -> C ; k=1e3" gibi satırlarla şema yazılır, tersinir adımlar da yazılabilir. Derişimler zamana göre çözülür (hızlı ve yavaş adımların birlikte bulunduğu katı sistemlerde de kararlı), akı ve duyarlılık tabloları çıkar, deneysel eğri yapıştırılırsa hız sabitleri ona uydurulur.
- **Mikrokanonik (RRKM)**: doğrudan sayımla durum yoğunluğu, enerjiye bağlı k(E) tablosu ve grafiği; engel seçilen yapılardan kendiliğinden gelir.
- Doğruluk: tek moleküllü hız sabiti (k_BT/h)·e^(−ΔG‡/RT) ile birebir aynı çıkıyor, birinci mertebe çözüm analitik sonuçtan 1×10⁻⁶ sapıyor, kütle korunuyor, uydurma sentetik veriden hız sabitini geri buluyor.

**Deney tasarımı ve Bayesçi deney önerisi**
- Tablo şeridine "Deney tasarımı…" eklendi: deneyi kurmak, sonuçları çözümlemek ve sıradakini seçmek için üç sekme.
- **Tasarım**: tam çarpanlı (iki ya da üç düzey), kesirli çarpanlı (üreteçleri yazılır), Plackett–Burman tarama, merkezi birleşik (döndürülebilir ya da yüz ortası), Box–Behnken ve Latin hiperküp. Etkenler sayısal ya da kategorik olabilir; merkez noktası, yineleme, sıranın karıştırılması ve tohum ayarlanır. Tasarım tabloya yazılır ya da CSV kaydedilir; sonuç sütununu doldurup geri dönersiniz.
- **Çözümleme**: yanıt ve etken sütunlarını seçtiğinizde ana etkiler ve etkileşimler büyüklüğe göre sıralanır (Pareto çubukları, anlamlı olanlar koyu), varyans çözümlemesi kareler toplamı, F ve p ile verilir, yanıt yüzeyi çizilir ve denenen aralık içinde en iyi nokta kestirilir. Terim sayısı deney sayısına eşitse hata kestirilemediği açıkça söylenir.
- **Bayesçi öneri**: elinizdeki sonuçlardan Gauss süreci kurulur (uzunluk ölçeği ve gürültü en büyük olabilirlikle seçilir) ve beklenen iyileşme ya da üst güven sınırına göre sıradaki deneyler önerilir — birden çok öneri aynı anda, kategorik etkenler dahil. Her öneri kestirimi ve belirsizliğiyle gelir, tabloya yazılabilir.
- Doğruluk: tasarımların sütunları dik ve dengeli, regresyon bilinen katsayıları geri veriyor, F dağılımı çizelge değerleriyle uyuşuyor, Gauss süreci eğitim noktalarından geçiyor ve öneri döngüsü bilinen en iyiyi on iki adımda buluyor.

## MolView 0.49.1

**Düzeltmeler**
- Büyük bir dosyanın indirilmesi sırasında Durdur'a, istek başlatıldığı anda basıldığında iptal hatası sahipsiz kalıyordu; artık temiz duruyor ve indirme kaldığı yerden sürmeye hazır kalıyor.
- Betik konsolu İngilizce arayüzde tam çevrildi: komut listesindeki açıklamalar, hata iletileri, örnek adları ve betik adı kutusunun ipucu artık İngilizce görünüyor (komut adları betik dili olduğu için olduğu gibi kalır).

## MolView 0.49.0

**Yoğunluk topolojisi (QTAIM): bağlar nerede, ne kadar güçlü**
- Hesap kurulumunda "Yoğunluk topolojisi (QTAIM)" özelliği eklendi. Dalga işlevi veren yöntemlerde (HF, DFT) elektron yoğunluğunun kritik noktaları aranır: çekirdek, bağ, halka ve kafes noktaları.
- Her bağ noktasında yoğunluk ρ, Laplasyen ∇²ρ, eliptiklik ε ile kinetik (G), potansiyel (V) ve toplam (H) enerji yoğunlukları verilir. Bu değerler bağın ne kadar güçlü ve ne türden olduğunu (paylaşımlı mı, kapalı kabuklu mu) sayıyla söyler; hidrojen bağları da bağ noktasıyla görünür.
- Bağ yolları, kritik noktadan çekirdeklere inen en dik yoğunluk yolu olarak hesaplanır ve üç boyutlu görünüme çizilir: noktalar türlerine göre renkli küre, yollar ince çizgi. İsteğe bağlı ρ etiketleri açılabilir.
- Tablo sıralanabilir, CSV olarak kaydedilebilir. Topolojinin eksiksizliği Poincaré–Hopf toplamıyla denetlenir ve sonuç ekranda yazar.
- Doğruluk: suda O–H bağ noktasında ρ = 0,356 a.u., ∇²ρ = −1,94 (literatürle uyumlu); benzende 12 bağ, 12 halka dışı nokta ve 1 halka noktası bulunur, halka noktasında ∇²ρ pozitiftir; C–C bağının eliptikliği C–H'ye göre belirgin yüksektir; su ikilisinde hidrojen bağı kapalı kabuk imzası verir.

**SAR çözümlemesi ve kütüphane haritası**
- Tablo şeridine "SAR…" düğmesi eklendi: bir molekül listesini yapı-etkinlik ilişkisi açısından çözümler.
- **Eşleşmiş çiftler**: halka dışı tek bağlar kesilerek ortak çekirdek ve değişen grup bulunur; aynı çekirdeği paylaşan moleküller eşleştirilir ve seçtiğiniz etkinlik sütunundaki fark yazılır. Satıra tıklayınca molekül açılır.
- **Dönüşümler**: aynı grup değişimini yapan çiftlerin ortalaması, sapması ve aralığı; hangi değişimin seriyi nasıl etkilediği tek tabloda görünür.
- **Uçurumlar**: yapı neredeyse aynıyken değeri eşiğin üstünde değişen çiftler, büyükten küçüğe.
- **Harita**: tablodaki sayısal sütunlardan iki boyutlu harita (temel bileşenler), kümeleme ve siluet ölçütü. Harita üstünde dikdörtgen çizerek seçtiğiniz moleküller tabloyu süzer; "Seçimi kaldır" geri alır. PNG, CSV ve tabloya kaydetme var.
- Parçalama kimya iş parçacığında yapıldığından arayüz donmaz; en çok 2000 satır çözümlenir.

**Betik konsolu ve eklentiler**
- Şeritte (Çıktı › Betik) ve Pencere menüsünde (Ctrl+Shift+B) betik konsolu: birkaç satır yazarak molekül açabilir, özellik toplayabilir, tabloya yazabilir, hesap kurup başlatabilir ve konsolda grafik çizebilirsiniz. Örnek betikler hazır gelir, komut listesi pencereden okunur.
- Betikler kaydedilir ve yeniden açılır; kayıtlar kullanıcı klasöründeki güvenli yazma yoluyla saklanır.
- **İşlemleri kaydet**: uygulamada yaptıklarınız betik satırlarına çevrilir. Betikten yinelenemeyen işlemler satır değil, açıklama olarak yazılır — makro olmayan bir şeyi yapıyormuş gibi görünmez.
- **Eklentiler**: kullanıcı klasöründeki "eklentiler" dizinine bir manifest.json ve bir betik koyan herkes kendi aracını ekleyebilir. Eklentiler listelenir, ilk çalıştırmada onay sorulur ve onay betiğin özetine bağlanır: betik değişirse yeniden sorulur.
- Güvenlik: betikler ayrı bir iş parçacığında koşar; dosya, ağ ve uygulama belleğine erişemez, yalnız tanımlı komut listesini çağırabilir. Her çağrı arayüzde yeniden denetlenir, komut sayısı ve süre sınırlıdır, "Durdur" betiği anında sonlandırır.

## MolView 0.48.0

**Hirshfeld yüzeyi: kristalde moleküller arası temaslar**
- Kristal kartına "Moleküller arası temaslar › Hirshfeld yüzeyi…" eklendi. Açılan pencere üç boyutlu görünümü kapatmaz: yüzey sahnede dururken ayarları değiştirebilir, molekülü döndürebilirsiniz.
- Yüzey, merkez molekülün elektron yoğunluğunun komşularınkine eşit olduğu sınırdır. Renk ölçütü seçilebilir: d_norm (temasın van der Waals toplamına göre kısalığı — hidrojen bağları kırmızı lekeler olarak görünür), en yakın iç ve dış çekirdeğe uzaklık, şekil dizini ve eğrilik. Izgara inceliği ve saydamlık ayarlanır.
- **Parmak izi grafiği**: yüzeyin her noktasındaki iç ve dış uzaklık ikilisinin alan ağırlıklı dağılımı. Paketlenmeye özgü desen (hidrojen bağlarının sivri uçları, halka istiflenmesinin kanatları) doğrudan okunur.
- **Temas yüzdeleri**: yüzeyin ne kadarının hangi element çiftine (H···H, O···H, C···H …) düştüğü tablo olarak verilir; CSV ve tabloya kaydet düğmeleri var.
- **Boşluklar**: hücredeki prokristal boşluklarının hacmi, oranı ve yüzeyi hesaplanır ve çizilir.
- **Enerji çerçevesi**: merkez molekülün temas ettiği komşular bulunur, bakışımla denk olanlar birleştirilir; her çift için etkileşim enerjisi hesap kuyruğunda hesaplanabilir ve kütle merkezleri arasına kalınlığı enerjiyle ölçekli silindirler çizilir. Kafes enerjisi için bir kestirim de verilir.
- Doğruluk: ağırlıkların uzayı tam böldüğü teoremi sınanıyor — üre kristalinde Hirshfeld hacmi 72,52 Å³, hücre hacminin molekül başına düşen payı 72,53 Å³. Serbest atom yoğunluklarının integrali bütün elementlerde elektron sayısını veriyor.
- Yüzey yalnız moleküler kristaller içindir; bağlı ağ ya da iyonik yapıda (kaya tuzu, kuvars gibi) hesaplanmaz ve nedeni söylenir.

**Öğrenmeli kuvvet alanı yöntemi hazırlandı**
- Yöntem listesine "Öğrenmeli kuvvet alanı" eklendi: eğitilmiş bir modelden enerji ve kuvvet alır, böylece iyileştirme, frekans, tarama, tepkime yolu ve dinamik adımlarının tamamı bu yöntemle de çalışır. Frekanslar sayısal Hessian'dan gelir.
- Model dosyası uygulamayla gelmez ve uygulama hiçbir model indirmez: Ayarlar › Hesap motorları › "Öğrenmeli kuvvet alanı modeli" bölümünden kendi modelinizin klasörünü gösterirsiniz; modelin kendi lisansı geçerlidir. Model klasörü seçilmemişse ya da modeli çalıştıracak ek kurulu değilse yöntem hesabı başlatmaz, ne eksik olduğunu söyler.

## MolView 0.47.2

**Benzerlik araması 8-10 kat hızlandı**
- 27 milyon molekülün tamamında benzerlik taraması dört çekirdekli bir bilgisayarda 20 saniye yerine 2-3 saniye sürüyor; en iyi eşleşmeler yarım saniye içinde listeleniyor.
- Pakette artık her molekül için önceden hesaplanmış sekiz baytlık bir çevre damgası var. Tarama, molekülü okumadan önce bu damgadan puanın ulaşabileceği en yüksek değeri çıkarıyor ve eşiğin altında kalan molekülleri hiç açmıyor. Damga bir üst sınır verdiği için eşleşen hiçbir molekül elenmiyor: sonuçlar damgasız taramayla birebir aynı.
- Kurulum dosyası bu veri yüzünden yaklaşık 200 MB büyüdü.

## MolView 0.47.1

**Genişletilmiş kütüphanede arama hızlandı**
- Benzerlik aramasında sonuçlar tarama bitene kadar beklemiyor: en iyi eşleşmeler yarım saniye içinde listeleniyor ve tarama ilerledikçe liste kendiliğinden düzeliyor. Aynı molekülün benzerleri yeniden arandığında sonuç anında geliyor.
- Ada göre aramada çok yaygın sözcükler (metil, fenil, benzoik asit gibi) 2–5 kat daha hızlı; dosyalar işletim sistemi önbelleğinde değilken, yani uygulamanın ilk açılışında, fark daha da büyük. Sonuç sayısı çok yüksek olduğunda "50.000+" biçiminde yazılıyor.
- Son aramaların sonucu saklanıyor: arama kutusunda geri silip yeniden yazınca bekleme olmuyor.
- Yapı araması sorgusu artık kütüphanedeki yazıma çevriliyor: halkaları açık yazılmış SMILES ile ya da doğrudan yapı dosyasıyla yapılan aramalar da eşleşiyor.

## MolView 0.47.0

**Kütüphane 27 milyon moleküle çıktı**
- Uygulamayla birlikte **27.000.000 molekül** hazır geliyor: sonradan indirme, hazırlık ya da bekleme yok. Kurulumdan sonra arama kutusu, kütüphane ağacı ve yapı araması tüm bu moleküllerde çalışır.
- Moleküller eskisi gibi ilgili kategorilere dağıtıldı: ilaçlar tedavi sınıflarına, doğal ürünler alkaloit/flavonoit/glikozit/terpenoit gibi bölümlere, biyokimya peptit/nükleotit/şeker/lipit/steroit, gıda aroma ve katkı, tarım pestisit ve kirletici, karbonsuz bileşikler anorganik kimyaya; azotlu halkalı bileşikler artık yirmi ayrı alt sınıfta (piridinler, pirimidinler, indoller, kinolinler, triazoller…).
- Patlayıcılar, kimyasal silahlar ve benzerleri kütüphane dışında bırakılmaya devam ediyor.

**Hız ve bellek**
- Kütüphane artık belleğe yüklenmiyor: adlar, numaralar ve yapılar diskten, yalnız gereken kadarı okunuyor. Açılışta kütüphane hazır olması bir saniyeden kısa sürüyor ve 27 milyon molekül için ~175 MB bellek yetiyor (eski sürümde 3 milyon molekül için daha fazlası gerekiyordu).
- Ada göre arama 27 milyon molekülde tipik olarak 20–400 ms sürüyor; tam ad araması 20 ms.
- **Yapı araması (alt yapı ve benzerlik) için hazırlık beklemesi kalktı.** Arama hemen başlıyor, sonuçlar bulundukça listeleniyor, istenirse "Aramayı durdur" ile kesiliyor. Tarama bilgisayardaki çekirdeklere dağıtılıyor; eşleşmeler kimya motoruyla kesin olarak doğrulanıyor, benzerlik puanı yeniden hesaplanıyor.
- Uzun sayı önekli adların Türkçeleştirilmesinde çok ender görülen takılma giderildi.

## MolView 0.46.2

- Windows'ta yeni nesil AMD işlemcili bilgisayarlarda (Ryzen 7000 ve sonrası) büyük moleküllerin hesapları yarıda kesilebiliyordu; giderildi. Hesap motoru güncellemeden sonraki ilk açılışta uygulamayla gelen paketten kendiliğinden yenilenir: ek indirme yoktur, birkaç dakika sürer. Kayıtlı hesaplarınıza dokunulmaz.
- VCD ve NMR hesaplarının bazı moleküllerde "Beklenmeyen hata" ile durması giderildi (yoğunluk uydurması kapalı Hartree–Fock hesaplarında, geometriye bağlı olarak görülüyordu).
- Windows'ta dispersiyon düzeltmeli DFT ile konformer araması ve birkaç çekirdeğe bölünen öteki hesaplar hiç bitmeden takılı kalabiliyordu; giderildi.

## MolView 0.46.1

- Video kaydında kare kaybı giderildi: titreşim, yörünge, döndürme ve görünüm turu videoları yavaş bilgisayarda da eksiksiz ve doğru hızda kaydediliyor. Kayıt ayrıca daha kısa sürüyor.

## MolView 0.46.0

**Pencereler ve sekmeler**
- En üstte molekül sekmeleri var: her molekül kendi sekmesinde açılıyor, tıklayınca aradaki geçiş anında oluyor. Her sekmenin yapısı, bakış açısı, ölçümleri, notları, raporu ve geri alma geçmişi ayrı. Sekmeler sürüklenip sıralanıyor, kapatılan geri açılıyor, uygulama yeniden başlayınca geri geliyor (Ctrl+T, Ctrl+W, Ctrl+Tab, Ctrl+Shift+T).
- Tablo ekranında da sekmeler var: birkaç tablo sayfası açılıyor, yeniden adlandırılıyor, aralarında geçiliyor. Sayfalar artık kapatınca kaybolmuyor.
- "Tabloya kaydet" düğmesi: bilgi panelindeki hesaplanan özellikler, hesap sonuçları ve sonuç tabloları tek tıkla Tablo ekranına yazılıyor.
- Hesap ve Rapor ekranları kendiliğinden ayrı pencerede açılıyor. Rapor editörünün üst şeridi tek satıra indi, istenirse tümüyle gizleniyor.
- Rapor, Protokol ve Dosya aç, Çalışma Alanı düğmesinin yanındaki menüye alındı. Şeritte Sonuçlar ve Hesapla yerine Gösterim, Bakış, Çözümleme ve Çıktı araçları var; dar pencerede sığmayanlar "»" menüsünde.

**Yeni görüntüleme araçları**
- Görünüm kipleri: yumuşak gölge ve ana çizgi. Ortografik izdüşüm ve stereo görünüm (yan yana ya da kırmızı–camgöbeği).
- Seçime, dikdörtgen alana ya da çift tıklanan atoma yakınlaşma. Bakışlar adıyla saklanıyor, aralarında yumuşak geçiş yapılıyor; döndürme ve görünüm turu video ya da GIF olarak kaydediliyor.
- Simetri öğeleri 3B'de: dönme eksenleri, ayna düzlemleri ve merkez tek tek açılıp kapatılıyor.
- Sterik çözümleme: gömülü hacim ve çeyrekleri, sterik harita, koni açısı, katı açı ve Sterimol değerleri.
- Halka büzülmesi ve konformasyon adı, düzlemler arası açı ve uzaklık, eşgüdüm çokyüzlüsü ve bozulma ölçütleri.
- Kristaller: hücre doldurma, ısıl elipsoitler, Miller düzlemleri ve benzetimli toz kırınım deseni; deneysel desenle karşılaştırılabiliyor.
- İlaç benzerliği radar grafiği: altı özellik ve ağızdan alınan ilaçlarda sık görülen aralık.

**Yakınsama araçları**
- Yakınsama panosu: her ölçütün eşiğine oranı tek grafikte, hedefe kalan uzaklık, "yavaş", "duraksadı", "salınıyor" gibi bir tanı ve tek tıkla kuruluma uygulanan öneriler. SCF için geometri başına yineleme sayısı da çiziliyor.
- Yakınsama çalışması: temel seti, ızgarayı ya da k noktasını basamak basamak artıran hesap dizisi; sınır değer kestirimi ve hedef duyarlığa yeten en ucuz seçenek.
- Dinamik çözümlemesi: dengeye geliş noktası, ortalama ve hatası, otokorelasyon, atom başına oynaklık (RMSF), radyal dağılım g(r) ve kareler arası RMSD haritası.

**Yeni grafik araçları**
- Bütün grafiklerde "Çözümle": eğri uydurma (doğru, polinom, üstel, kuvvet, Gauss, Lorentz), tepe bulma, türev, integral, düzleştirme ve iki imleçle ölçüm.
- Tepkime enerji profili: çok basamaklı, birkaç yol aynı eksende. Seviyeler hesaplardan ya da elle giriliyor; engeller ve hız belirleyen aralık yazılıyor, profil projeyle birlikte saklanıyor.
- Tablo grafikleri: dağılım ve regresyon, histogram, kutu grafiği, korelasyon haritası ve sütun istatistikleri. Noktaya tıklayınca o satırın molekülü açılıyor.

**Spektrumlar**
- Birkaç hesabın ve deney dosyasının spektrumu tek grafikte: her birine ad, ağırlık, kayma, renk ve çizgi türü verilebiliyor. Ağırlıklar enerjiden Boltzmann payı olarak da hesaplanıyor; birleşik eğri ve deneyle benzerlik gösteriliyor.
- ROA (Raman optik etkinlik) hesabı ve spektrumu eklendi: geri, ileri ve dik saçılma. Raman ve ROA istenen lazer dalga boyunda hesaplanıyor.
- Anharmonik hesapta Raman şiddetleri de var; harmonik ve anharmonik Raman ile VCD aynı grafikte karşılaştırılıyor.
- İzotopolog karşılaştırması: birkaç izotop kümesinin frekansları, kaymaları ve spektrumları yan yana. Yeni hesap gerekmiyor.

**Grafiklerde kolaylıklar**
- Her grafikte dikdörtgenle yakınlaştırma, Shift ile kaydırma, geri alma ve sağ tık menüsü var. Göstergedeki ada tıklamak eğriyi gizliyor.
- Grafik özellikleri penceresi: başlık, eksen adları ve aralıkları, ters eksen, ızgara, eğri rengi, kalınlığı ve türü, sayı biçimi, yazı boyu.
- İyileştirme, tarama, tepkime yolu, bant ve dinamik boyunca seçilen uzaklık, açı ve dihedral grafiğe eklenebiliyor. Gradyan, tepkime kuvveti ve açısal momentum da çizilebiliyor.
- İki koordinatlı tarama döndürülebilen 3B enerji yüzeyi olarak görünüyor; tıklanan nokta o geometriyi açıyor.
- Konformer aramasında enerji grafiği.

**Yüzeyler ve 3B gösterim**
- Yeni yüzeyler: α ve β yoğunluğu, NMR perdeleme yoğunluğu, Laplasyen, elektron yerelleşme işlevi (ELF), indirgenmiş gradyan ve çözücü kovuğu.
- Hesaplanan her veri her yüzeye renk olarak giydirilebiliyor; renk çubuğu, yalnız artı ya da eksi lob, önden kesme ve ızgara ayarı var. Kontur düzlemi 3B sahnede de gösteriliyor.
- Yük, spin, NMR kayması, Fukui değeri, kuvvet, bağ uzunluğu ve bağ derecesi yapının üstünde renk ve etiket olarak görünüyor.
- Titreşimde yapı elle yer değiştirilip yeni molekül olarak açılabiliyor; dipol türevi ok olarak çiziliyor.
- Titreşimler ve bütün yörüngeler GIF, MP4, WebM ya da tek tek kareler olarak kaydediliyor.
- Newman izdüşümü, koordinat eksenleri, derinlik sisi ve önden kesme.
- Yan yana görünüm: birkaç yapı birlikte dönüyor; RMSD ve ortak ölçümler gösteriliyor.
- Dikdörtgenle atom seçimi; seçim bağa, uzaklığa, elemente ve kalıntıya göre genişletilebiliyor.

**Sonuçlar ve kayıt**
- Sonuç tablosu: bitmiş hesapların enerjisi, termokimyası, dipolü ve sınır orbitalleri tek tabloda. Sıralanıyor, süzülüyor, CSV olarak kaydediliyor.
- Hesap günlüğünde arama (Ctrl+F).
- Sahne ve grafikler TIFF, EPS ve JPEG olarak da kaydediliyor; genişlik ve çözünürlük yazılabiliyor, gri tonlama seçilebiliyor.

**Düzeltmeler**
- Sağ paneldeki Tahmini zararlılık, Bul, Simetrileştir, Notlar ve Element bileşimi kartları kapatılınca yeniden açılıyor.
- Grafiğin kenarındaki noktalar yarım çizilmiyor. Çok noktalı eğrilerde işaretler çizgiyi örtmüyor, yakınlaştırınca görünüyor; uzun eksen adı iki satıra bölünüyor.
- Yoğunluğun kontur kesitinde dış çizgiler eksik kalmıyor: düzeyler 0,001'den başlayan alışılmış diziyle çiziliyor.
- 3B sahnedeki yük, uzaklık ve dipol yazıları molekülü örtmüyor.
- İngilizce arayüzde birkaç yanlış çeviri düzeltildi.

## MolView 0.45.1

**Protein cebi hesapları hızlandı**
- Ligand ve çevresindeki kalıntılardan kurulan katmanlı hesapta geometri iyileştirme çok daha kısa sürüyor. Ligandı GFN2 ile hesaplanan 300–570 atomlu beş cepte ölçülen süre, test bilgisayarında (Linux, 4 çekirdek) 10–36 saniye.
- Ligandı DFT ile hesaplanan ceplerde yapı önce hızlı yüzeyde gevşetiliyor, DFT adımları yarıya iniyor. Denenen biotin cebinde süre 4 dakikadan 1,5 dakikaya indi.
- Windows'ta süreler daha uzun olabilir. Hesap ekranındaki tahmin yeni hıza ve Windows'a göre güncellendi.

**Protein cebi daha doğru kuruluyor**
- Metal içeren cepler düzeltildi: metale bağlı histidin, sistein ve tirozin doğru protonlanıyor, hidrojenler metale bakmıyor.
- Hem grubunun bağ düzeni ve yükü, eski ve düşük çözünürlüklü kristal yapılarında da doğru kuruluyor. Demire bağlı yan zincir, gaz ve su hem ile birlikte yüksek katmana alınıyor.
- ATP gibi ligandlara bağlı metal iyonları (Mg²⁺, Mn²⁺, Zn²⁺) ligandla birlikte hesaplanıyor.
- Katman sınırı bir metal bağından geçince metalin yerine hidrojen konmuyor.
- Aspartik proteazlarda yan yana duran iki asidik kalıntının ortak protonu hesaba katılıyor.
- DNA ve RNA içeren ceplerde bazların bağ düzeni ve fosfatların yükü doğru kuruluyor; şeker–fosfat omurgası yerinde tutuluyor.
- Proteine kovalent bağlı şekerlerin ve amin oksitlerin yükü düzeltildi.
- İyileştirme sırasında kalıntıların bütün omurgası kristaldeki yerinde tutuluyor; cebin duvarı artık daha az kayıyor.

**Diğer düzeltmeler**
- Kristal hesaplarında süre ve bellek tahmini daha isabetli.
- Konformer aramasında açılan "Arama ayrıntıları" bölümü, arama sürerken kendiliğinden kapanmıyor.

## MolView 0.45.0

**Hesap artık kendi penceresinde**
- "Hesapla" düğmesi ya da Hesap sekmesi, hesap ekranını ayrı bir pencerede açıyor. Molekül sahnesi ana pencerede açık kalıyor; iki pencere iki ekrana dağıtılabiliyor. Pencerenin yeri ve boyutu hatırlanıyor.
- Hesap penceresini kapatmak süren hesabı durdurmuyor: hesap arka planda devam ediyor, ana pencerenin durum çubuğunda görünüyor ve bitince haber veriliyor. Pencere yeniden açılınca kaldığı yerden geliyor.
- Kurulum sekmelere ayrıldı: İş türü, Yöntem, Çözücü, Özellikler, Sistem ve Gelişmiş. Seçilen işin özeti pencerenin üstünde yazıyor, "Sıfırla" bütün ayarları varsayılana döndürüyor.
- İsteyen hesap ekranını yine ana pencerenin içinde kullanabiliyor: "Ana pencereye yerleştir" ve "Ayrı pencerede aç" düğmeleri arasında geçiliyor.

**Yeni görünüm**
- Üstte bir araç şeridi var: yeni molekül, aç, kaydet, geri al; element, halka, fonksiyonel grup, amino asit; bağ, açı ve dihedral; hidrojen tamamla, atom sil, yapıyı temizle, simetri, ölçüm.
- Halkalar, gruplar ve amino asitler çizimli bir galeriden seçiliyor; sahnedeki hidrojene tıklayınca oraya bağlanıyor. Element periyodik tablodan seçiliyor.
- Bağ, açı ve dihedral araçları: atomlara sırayla tıklayın, değeri kaydırıcıyla ya da yazarak değiştirin; yapı anında güncelleniyor.
- Menüler yeniden düzenlendi: Dosya, Düzen, Oluştur, Görünüm, Hesapla, Sonuçlar, Pencere, Yardım.
- Altta durum çubuğu var: atom ve elektron sayısı, yük, çokluk, nokta grubu ve süren hesaplar.
- 3B sahnenin zemini mavi geçişli oldu. Beyaz ya da başka bir renk Görünüm kutusundan ve Ayarlar'dan seçilebiliyor. Raporlarda ve PDF'te zemin beyaz kalıyor.

**NMR ve EPR hesapları**
- Hesap ekranında iki yeni iş türü: NMR ve EPR (HF ve DFT). Hazır şablonları da var: "NMR spektrumu" ve "EPR spektrumu".
- NMR: kimyasal kaymalar (GIAO), J eşleşmeleri (değme, spin–dipol ve yörünge terimleri ayrı ayrı), isteğe bağlı NICS, manyetik duygunluk ve dört kutup eşleşmesi. Çözücüde de hesaplanıyor (PCM, C-PCM, SMD).
- NMR spektrumu gerçek spin çözümüyle çiziliyor: spektrometre frekansı, çizgi genişliği, CH₃ dönmesi, OH ve NH değişimi seçilebiliyor. Sinyal tablosunda çokluk ve J değerleri, altında makaleye konabilecek hazır satır var. Bir sinyale tıklayınca atomları 3B yapıda işaretleniyor; kaymalar yapının üzerine yazılabiliyor.
- Kayma referansı (TMS ve diğer çekirdeklerin standartları) hesapla aynı düzeyde. Yaygın düzeylerde hazır geliyor, diğerlerinde ilk seferde hesaplanıp saklanıyor. İstenirse kendi referans değeriniz girilebiliyor.
- ¹H ve ¹³C için yayımlanmış doğrusal ölçekleme de seçilebiliyor. Yalnız katsayıların uydurulduğu düzeylerde sunuluyor (ör. B3LYP/def2-TZVP ve SMD kloroform) ve kaynağı yanında yazıyor. ¹⁵N kaymaları sıvı NH₃ ölçeğinde de gösterilebiliyor.
- EPR: g tensörü, aşırı ince yapı (A) tensörleri, çözelti ve toz spektrumu (L, S, X, Q, W bantları).
- Deneysel NMR ya da EPR spektrumu (JCAMP-DX, CSV) hesaplananla üst üste çizilebiliyor. Tablolar CSV, grafikler PNG ve SVG olarak kaydediliyor.
- J ve aşırı ince yapı için yeni temel setler: pcJ-1, pcJ-2, IGLO-II, IGLO-III, aug-cc-pVTZ-J.

**Konformer araması ve topluluk spektrumları**
- Hesap ekranında yeni iş türü: Konformer araması. Dönebilir bağlar ve halka biçimleri taranıyor; yapılar kuvvet alanı ve GFN2 ile eleniyor, istenirse en kararlıları HF, DFT ya da seçilen yöntemle yeniden hesaplanıyor. İki hazır şablonu var.
- Aynı olan yapılar moleküler simetri hesaba katılarak ayıklanıyor; ayna eşi olan biçimler ağırlıkta iki kez sayılıyor. Arama sırasında bağ düzeni ya da stereokimyası değişen yapılar dışarıda bırakılıyor.
- Konformerler sekmesi: ΔE, ΔG, pay, RMSD ve dihedral açıları. Satıra tıklayınca yapı değişiyor, seçilenler üst üste çizilebiliyor, biri tek tıkla ana sahneye alınıyor. Sıcaklık ve ağırlık türü (E ya da G) değişince paylar hemen yenileniyor.
- Boltzmann ortalamalı IR, Raman, UV-Vis, ECD ve NMR spektrumları; istenirse tek tek konformerlerin katkısı da çiziliyor. NMR'da hızlı dönüşen hidrojenlerin kaymaları ve J değerleri birlikte ortalanıyor.
- Bütün konformerler tek XYZ dosyasında, tablo CSV olarak kaydediliyor.

**Yüksek doğruluklu yöntemler**
- Yeni yöntemler: MP2, RI-MP2, SCS-MP2, CCSD ve CCSD(T). Enerji, dipol momenti ve atom yükleri hepsinde; geometri iyileştirme ve frekans MP2, CCSD ve CCSD(T)'de var. Sonuçta korelasyon bileşenleri, T1 ve D1 tanıları ve tek belirleyicinin yetip yetmediğine dair bir yorum yer alıyor.
- Çok başvurulu hesap (CASSCF ve CASCI, isteğe bağlı NEVPT2): bağ kopması, biradikaller, geçiş metalleri ve uyarılmış durumlar için. Aktif uzay, bitmiş bir hesabın Orbitaller sekmesinden işaretlenerek kurulabiliyor; atomik orbital etiketi (ör. Fe 3d), π sistemi ve doğal orbital seçenekleri de var.
- İyonlaşma enerjisi ve elektron ilgisi (EOM-CCSD), fotoelektron spektrumuyla birlikte.
- Etkileşim enerjisi: temel set çakışma hatası (BSSE) counterpoise yöntemiyle düzeltiliyor. Parçalar kendiliğinden bulunuyor ya da elle yazılıyor.
- Bileşik enerji: geometri ve frekans seçilen düzeyde, enerji CCSD(T) tam temel set sınırında; H–Ar elementlerinde standart oluşum entalpisi de veriliyor.
- Kırık simetri: iki manyetik merkez arasındaki eşleşme sabiti J ve spin merdiveni.
- Göreli X2C Hamiltonyeni ve ona uygun bütün elektronlu temel setler. Yeni temel setler: aug-cc-pVQZ, cc-pwCVDZ, cc-pwCVTZ ve sıkı d fonksiyonlu cc-pV(X+d)Z ailesi.
- Temel setler bir pencerede bu moleküldeki fonksiyon sayılarıyla karşılaştırılabiliyor; kendi temel set ya da çekirdek potansiyeli metniniz yapıştırılabiliyor.
- Frekans ve sıfır nokta enerjisi için yayımlanmış ölçek çarpanları artık yaygın fonksiyoneller ve def2 temel setlerinde de öneriliyor.

**Katmanlı hesap (ONIOM)**
- Büyük bir yapının önemli bölgesi (ör. tepkime merkezi ya da ligand) seçilen yöntemle, geri kalanı hızlı bir yöntemle hesaplanıyor. İki ya da üç katman kurulabiliyor; katman bir bağdan geçiyorsa bağ atomu kendiliğinden ekleniyor.
- Katmanlar 3B görüntüden seçilerek, atom numarası yazılarak ya da "Çevresini ekle" ile belirli bir yarıçaptan kuruluyor. Tek nokta, iyileştirme, frekans, tarama, geçiş durumu, tepkime yolu ve dinamik katmanlı yapılabiliyor.
- Mekanik ve elektronik gömme: elektronik gömmede üst katman, çevrenin atom yüklerinin alanında hesaplanıyor.
- Protein cebi: ligand ve çevresindeki kalıntılar hidrojenleri tamamlanmış bir küme olarak tek tıkla hesaba alınıyor. Kenetlenme sonucundaki bir poz da aynı yolla katmanlı hesaba geçiyor.
- HF, DFT ve MP2 hesaplarında dış nokta yükler verilebiliyor (x y z yük listesi).

**Periyodik sistemler: kristal, katman, nanotüp, polimer**
- Hesap ekranında yeni iş türü: Kristal. Yapı bir CIF dosyasından açılabiliyor, hazır kristal türlerinden (elmas, kaya tuzu, çinko sülfür, grafen, MoS₂ …) kurulabiliyor ya da (n,m) nanotüp olarak üretilebiliyor. Süper hücre ve ilkel hücre tek tıkla alınıyor.
- Bant yapısı, durum yoğunluğu (DOS) ve elementlere göre dağılımı, bant aralığı (doğrudan ya da dolaylı) ve manyetik moment. Yüksek simetrili k yolu yapıdan kendiliğinden bulunuyor.
- PBE, PBEsol, r²SCAN gibi fonksiyoneller ve hibritler (HSE06, PBE0). Atom konumları iyileştirilebiliyor; hal denkleminden denge örgü sabiti ve yığın modülü bulunuyor.

**Titreşim spektroskopisi: anharmonik, vibronik, VCD**
- Anharmonik titreşim (VPT2): temel bantlar, üst tonlar ve birleşim bantları şiddetleriyle; rezonanslar, düzeltilmiş sıfır nokta enerjisi ve dönme sabitleri. Harmonik ve anharmonik IR üst üste çiziliyor. 12 atomdan büyük moleküllerde küçük anharmonik terimler kendiliğinden GFN2 ile alınıyor, böylece saatler yerine dakikalar sürüyor; istenirse hepsi seçilen yöntemle hesaplanabiliyor.
- Vibronik spektrum: iki elektronik durumun titreşim yapılı soğurma ve yayın bandı ile fotoelektron bandı (Franck–Condon ve Herzberg–Teller), 0–0 geçişi, ışınımsal ömür ve modların karışım haritası.
- VCD (titreşimsel dairesel dikroizm): frekans ayarlarından seçiliyor. Deneysel VCD eğrisi eklenince çizilen yapıyla mı yoksa ayna eşiyle mi uyuştuğu gösteriliyor; mutlak konfigürasyon tayini için. Konformer aramasında topluluk ortalaması da alınıyor.

**Hesap raporu, toplu hesap ve kılavuz**
- Hesap raporu: bitmiş bir hesaptan tek tıkla düzenli bir belge hazırlanıyor. Yöntem, sonuç tabloları, spektrumlar, uyarılar ve kaynakça içinde; rapor editöründe düzenlenip Word ya da PDF olarak kaydediliyor.
- Toplu hesap: bir listedeki ya da dosyadaki birçok molekül aynı ayarlarla sıraya konuyor, sonuçlar tek tabloda toplanıyor.
- Hesap kılavuzu: amaca göre hangi hesabın seçileceği, yöntemler, temel setler, açık moleküle göre tahmini süreler, sık hatalar ve kaynakça. Yardım menüsünden ya da Hesap ekranındaki Kılavuz düğmesinden açılıyor. İlk kullanımda atlanabilen kısa bir tanıtım turu var.
- Yeni hesaplar: çift melez fonksiyoneller, optik dönme ve spin–yörünge eşleşmesi. Üçünün de hazır şablonu var.
- Bitmiş bir hesabın orbitalleri yeni hesaba ilk tahmin olarak, frekans hesabındaki Hessian da geometri iyileştirmeye başlangıç olarak verilebiliyor.
- Başka hesap programlarının girdi dosyaları içe aktarılırken tarama, geçiş durumu, tepkime yolu, uyarılmış durum ve NMR gibi iş türleri de tanınıyor.

**Hesaplar daha hızlı**
- Bütün iş türleri hızlandırıldı. 4 çekirdekli bir bilgisayarda ölçülen süreler (eski → yeni): benzen B3LYP/def2-SVP enerjisi 12 sn → 3 sn, benzen frekansı 94 sn → 19 sn, aspirinin SMD suda frekansı yaklaşık 55 dk → 5 dk, etilen CCSD(T)/cc-pVTZ 74 sn → 7 sn, benzen CASSCF 144 sn → 18 sn, etanol temel set limiti 5,5 dk → 2,5 dk.
- Büyük moleküller: ara veriler artık yalnız anlamlı atom çiftleri için saklanıyor. 105 atomlu bir yapıda (B3LYP/def2-SVP) diske onlarca GB yazılmıyor, enerji yaklaşık 6,5 dakikada hesaplanıyor.
- Geometri iyileştirme, geçiş durumu yolu ve moleküler dinamik daha az pahalı adım atıyor. Yakınsama ölçütleri aynı; dinamikteki çoklu zaman adımı kapatılabiliyor.
- Dış alan, nokta yük ve örtük çözücü altında frekanslar artık analitik hesaplanıyor.
- Uzun adımlarda ilerleme görünüyor, süre tahminleri yeni ölçümlere göre ayarlandı.
- Hartree–Fock hesaplarında yoğunluk uydurma artık varsayılan. Toplam enerjiler etanolde 0,0001, aspirinde 0,0006 Hartree kadar değişti; frekans farkı 0,5 cm⁻¹'in altında. Tam integralli sonuç için "Yoğunluk uydurma" ayarını kapatın. Eski ve yeni toplam enerjileri aynı karşılaştırmada karıştırmayın.

**Düzeltme: 6-31G(d) gibi temel setlerde enerji farkları**
- Hidrojende kutuplanma fonksiyonu olmayan temel setlerde (ör. 6-31G(d)) ve bazı anyon ve ağır element hesaplarında yoğunluk uydurma hatası beklenenden büyüktü. Bir hidrojen molekülünde yaklaşık 1 kcal/mol, denenen bir tepkimede 3 kcal/mol çıkıyordu; şimdi denenen tepkimelerde 0,05 kcal/mol'ün altında. Bu nedenle toplam enerjiler önceki sürümlerden çok az farklı. Eski ve yeni sonuçları aynı tepkimede karıştırmayın; 6-31G(d) ile alınmış tepkime enerjilerini yenileyin.

**Düzeltme: B3LYP ile üçlü uyarılmış durumlar**
- 0.43.0 – 0.44.1 sürümlerinde kapalı kabuk moleküllerin B3LYP ile hesaplanan üçlü (triplet) uyarılma enerjileri fazla düşük çıkıyordu (denenen küçük moleküllerde 0,05–0,3 eV). Bu düzeltildi. R → U kararlılık analizi de aynı hatadan etkileniyordu. Tekli durumlar, toplam enerjiler, geometriler ve diğer fonksiyoneller etkilenmedi. B3LYP üçlü durum hesaplarınızı yenilemeniz önerilir.

**Diğer düzeltmeler**
- İki uçtan geçiş durumu aramasında ara görüntüler uçlara kayıp bant yakınsamış görünebiliyordu; o zaman engel, tepkime enerjisi kadar çıkıyordu. Görüntüler artık yol boyunca eşit aralıklı tutuluyor.
- Sırada bekleyen hesap varken MolView kapatılırsa, sıradaki hesap arka planda başlayıp uygulama kapandıktan sonra da sürebiliyordu. Artık başlamıyor; bekleyen hesaplar sırada kalıyor ve bir sonraki açılışta sürüyor.
- Hesap hazırlanırken verilen iptal artık yok sayılmıyor. Kapatma penceresinde "İptal" seçilirse süren hesap durdurulmuyor.
- Görünüm düğmeleri bazı pencere genişliklerinde kısa bir an sahnedeki düğmelerin üstüne biniyordu; düzeltildi.

## MolView 0.44.1

**Güncellemede verileriniz korunuyor**
- Kurulum klasörüne konan klasör ve dosyalar (ör. orada açılmış bir çalışma alanı) artık güncellemede silinmiyor. Eski sürüm kaldırılmadan önce kurulum klasörünün yanına taşınıyor, yeni sürüm kurulunca geri konuyor. Uygulama kaldırılırsa da silinmiyor, kurulum klasörünün yanındaki MolView-kullanici-verileri klasöründe kalıyor.
- Çalışma alanı ya da model klasörü kurulum klasörünün içindeyse ilk açılışta kurulum klasörünün yanına taşınıyor (aynı sürücüde, anında) ve nereye taşındığı bildiriliyor. Kurulum klasörü artık çalışma, model ya da geçici klasör olarak seçilemiyor, çünkü her güncellemede silinip yeniden yazılıyor.
- Ayar dosyası yedekli yazılıyor. Güncelleme sırasında yarım kalırsa ayarlar ve çalışma alanı yolu sıfırlanmıyor, yedekten okunuyor.
- Son açılanlar, rapor şablonları, kullanıcı parçaları, hesap ayarları ve kutu yerleşimi kullanıcı klasörüne de yedekleniyor. Bunlar kaybolursa bir sonraki açılışta yedekten geri geliyor.
- Güncellemeden önce bekleyen bütün kayıtlar diske yazılıyor. Kurulum programı da uygulamayı zorla kapatmadan önce kendiliğinden kapanmasını birkaç saniye bekliyor.
- Çalışma alanı boş açılırsa bilinen yerlerde önceki MolView çalışma alanları aranıyor: kurulum klasörünün yanı, sürücü kökü, Belgeler, Masaüstü ve yarım kalmış bir güncellemenin geçici klasörü. Bulunursa açılması öneriliyor. Geçici bir klasörde bulunduysa önce kalıcı bir yere taşınıyor.

## MolView 0.44.0

**Kutular pencere gibi boyutlandırılıyor**
- Kütüphane, sahne ve sağdaki bilgi kutularının kenarı tutulup sürüklenerek genişletilip daraltılabiliyor. Kenarın üzerine gelince ince bir çizgi beliriyor.
- Bir kutu sonuna kadar sürüklenince gizleniyor; sahne boşalan yeri alıyor. Gizli kutunun kenarında kısa bir tutamak kalıyor: tıklayınca ya da dışarı sürükleyince kutu son boyutuyla geri geliyor.
- Aynı kenarlar ekranların içinde de var: 3B + 2B bölmeleri arası (sonuna kadar sürüklenince yalnız 3B ya da yalnız 2B kalıyor), Hesap ekranının kurulum ve sonuç sütunları ile işler listesi, Kenetlenme ayar sütunu, rapor yan paneli ve protokol listesi.
- Kenara çift tıklayınca kutu varsayılan boyutuna dönüyor. Klavyeyle de ayarlanabiliyor: kenar odaktayken ok tuşları boyutlandırıyor, Enter gizleyip gösteriyor.
- Boyutlar ve gizli kutular bir sonraki açılışta da aynı kalıyor.
- "Mol" penceresi açılınca gizli bilgi kutusu kendiliğinden geri geliyor.

**Hesap motoru**
- Kuantum kimya motor paketi 0.43.1'den beri kurulumla birlikte geliyor ve ilk açılışta kendiliğinden hazırlanıyor; bu sürümde de öyle.

## MolView 0.43.1

**Hesap motorları artık kurulumla birlikte geliyor**
- Kuantum kimya motor paketi Windows ve Mac kurulum dosyalarının içinde. Ayrıca indirmeye gerek yok: uygulama ilk açıldığında paketi kendiliğinden doğruluyor, çalışma klasörüne açıyor ve kısa bir sınama hesabıyla denetliyor.
- Bu hazırlık yalnızca ilk açılışta bir kez yapılıyor ve birkaç dakika sürebiliyor; bu sırada Hesap ekranında ve Ayarlar › Hesap motorları'nda ilerleme görünüyor. Hazırlık bitince hesaplar hemen başlatılabiliyor.
- Hazırlık iki kez başarısız olursa yeniden denenmiyor; paket Ayarlar › Hesap motorları'ndan elle kurulabiliyor ya da onarılabiliyor.
- Kurulum dosyaları bu nedenle yaklaşık 200–250 MB büyüdü.

## MolView 0.43.0

**Titreşim frekansları**
- Hesap ekranına iki yeni iş türü: **Frekans** ve **İyileştirme + frekans**. HF ve DFT'de Hessian analitik, öteki yöntemlerde ve örtük çözücülü hesaplarda analitik gradyanların sayısal türeviyle hesaplanıyor.
- IR yoğunlukları (km/mol) her yöntemde; HF ve DFT'de istenirse Raman aktiviteleri ve depolarizasyon oranları.
- Frekans durağan olmayan bir geometride hesaplanırsa uyarı çıkıyor.

**Titreşimler sekmesi**
- Mod tablosu: frekans, IR, Raman, indirgenmiş kütle ve kuvvet sabiti. Satıra tıklayınca ya da ↑/↓ ile mod 3B görünümde canlandırılıyor; genlik, hız ve yer değiştirme okları ayarlanabiliyor.
- Canlandırma **GIF** ya da **WebM** olarak kaydedilebiliyor; mod tablosu CSV olarak dışa aktarılabiliyor.
- IR ve Raman spektrumu: Lorentz/Gauss genişletme, yarı yükseklik genişliği, frekans ölçek çarpanı (yöntem ve temel sete göre önerilen değerle). Tepeye tıklayınca ilgili mod canlanıyor.
- **Deneysel spektrum** üst üste çizilebiliyor: JCAMP-DX (sıkıştırılmış biçimler dahil) ve CSV/TXT dosyaları; virgüllü ondalık ve noktalı virgüllü sütunlar tanınıyor, µm ya da nm eksenli dosyalar cm⁻¹'e çevriliyor.

**Sanal frekans**
- Sanal frekans bulunursa uyarı kartı çıkıyor. **Moddan it ve yeniden iyileştir** geometriyi sanal mod boyunca ±0,1 Å itip yeni bir iyileştirme + frekans hesabı açıyor.

**Termokimya sekmesi**
- Sıfır nokta enerjisi, iç enerji, entalpi, entropi, Gibbs serbest enerjisi ve ısı kapasitesi; öteleme, dönme, titreşim ve elektronik katkılarıyla.
- Sıcaklık, basınç, izotop seçimi (ör. H:2 ile döteryum), frekans ve ZPE ölçek çarpanları, simetri sayısı ve yarı-RRHO düzeltmesi (entropi ve isteğe bağlı entalpi) değiştirilince sonuçlar anında yeniden hesaplanıyor; hesabı yeniden çalıştırmak gerekmiyor. 1 M standart durum dönüşümü de gösteriliyor.
- **Tepkime termokimyası**: bitmiş hesaplardan girenler ve ürünler seçiliyor (katsayılarla); ΔE, ΔE₀, ΔH ve ΔG hesaplanıyor, denklemin atom ve yük denkliği denetleniyor.

**Örtük çözücü**
- HF ve DFT için IEF-PCM, C-PCM, SMD ve ddCOSMO; GFN yöntemleri için ALPB ve GBSA; PM7 ailesi için COSMO.
- 179 çözücü Türkçe adlarıyla ve dielektrik sabitleriyle; listede arama yapılabiliyor. Seçilen yönteme uymayan model önerilen düzeltmeyle bildiriliyor.
- Çözücülü hesaplarda aynı geometride gaz fazı enerjisi de hesaplanıp çözünme serbest enerjisi gösteriliyor.

**Şablonlar, rapor ve Mol**
- Yeni şablonlar: İyileştirme + frekans (B3LYP-D3(BJ)/def2-SVP), Çözücüde iyileştirme + frekans (SMD su), Hızlı frekans (GFN2).
- Rapor › Ekle › Veri blokları: **Termokimya tablosu**, **Titreşim tablosu** ve **Spektrum**; Termokimya ve Titreşimler sekmelerindeki **Rapora ekle** düğmeleri de aynı blokları koyuyor. Bloklar hesap kimliğini taşıyor.
- Mol artık çözücü ve sıcaklıkla hesap kurabiliyor, bir hesabın IR/Raman spektrumunu açıp en şiddetli tepeleri özetleyebiliyor ve seçilen hesaplardan tepkime enerjilerini (ΔE, ΔH, ΔG) hesaplayabiliyor.

**Orbitaller sekmesi**
- α ve β orbitalleri için seviye diyagramı: dolu ve boş düzeyler, HOMO/LUMO vurgusu, dejenere düzeylerin gruplanması, HOMO–LUMO aralığı. Bir düzeye tıklayınca orbital 3B görünümde artı ve eksi fazlı eş-yüzeyiyle çiziliyor.
- Her orbitalin en büyük atom katkıları (s/p/d karakteriyle) listeleniyor.

**Yüzeyler sekmesi**
- Orbital, elektron yoğunluğu, spin yoğunluğu ve elektrostatik potansiyel (ESP) hacim verileri; ızgara kaba, orta ya da ince. Bitmiş bir hesaptan istenen yüzey birkaç saniyede üretiliyor, hesabı yeniden çalıştırmak gerekmiyor.
- Eş-değer, katı/saydam/tel kafes görünüm, saydamlık ve faz renkleri ayarlanabiliyor.
- **ESP haritalı yoğunluk yüzeyi** renk çubuğuyla (kcal/mol), ölçek sınırları ayarlanabiliyor.
- Hacim verisi aritmetiği: fark, toplam ve ölçekleme (ör. HOMO − LUMO ya da iki hesabın yoğunluk farkı).
- **2B kontur kesiti**: üç atomdan ya da bir eksenden geçen düzlem, kayma ve düzey sayısı; PNG ya da SVG olarak kaydediliyor.

**Yükler ve bağlar sekmesi**
- Atom yükleri: Mulliken, Löwdin, Hirshfeld, CM5, doğal nüfus analizi (NPA), içsel atom orbitalleri (IAO), Merz–Kollman (MK), CHelpG ve RESP; ESP uydurmalarında uydurma kalitesi ve uydurulan dipol.
- Bağ dereceleri: Mayer ve Wiberg. İçsel bağ orbitalleriyle bağ, yalın çift ve π orbitali listesi.
- Yükler sahnede etiket ve renk ölçeğiyle gösteriliyor; hidrojen bağları (D–H···A uzaklık ve açısıyla) listelenip sahnede işaretlenebiliyor. Yük ve bağ tabloları CSV olarak dışa aktarılabiliyor.

**Elektrik sekmesi ve yeni iş türleri**
- Dipol, kuadrupol ve oktupol momentleri; dipol oku sahnede.
- **Kutuplanabilirlik**: statik ve istenen dalga boylarında dinamik α (asal değerler, ortalama ve anizotropi), statik birinci hiperkutuplanabilirlik β.
- **Kararlılık analizi**: SCF çözümünün iç ve dış kararlılığı denetleniyor; kararsızsa kararlı çözüme geçiliyor, gerekirse kısıtlı referanstan kısıtsız referansa.
- Sabit dış elektrik alanı; moleküler hacim (0,001 au yoğunluk yüzeyi, hata payıyla); kavramsal DFT tanımlayıcıları (dikey iyonlaşma enerjisi ve elektron ilgisi, kimyasal potansiyel, sertlik, elektrofilisite, yoğunlaştırılmış Fukui fonksiyonları).
- Açık kabuklu hesaplarda ⟨S²⟩, beklenen değeri ve spin kirlenmesi uyarısı.

**Rapor ve Mol**
- Rapor › Ekle › Veri blokları: **Orbital görüntüsü** (sahnedeki orbital yüzeyinin görüntüsüyle) ve **Yük tablosu**.
- Mol bir hesabın orbitalini (ör. HOMO−1, LUMO+2, beta HOMO) Hesap ekranında gösterip enerjisini ve atom katkılarını özetleyebiliyor; hesap kurarken yük yöntemlerini, kutuplanabilirlik ve kararlılık işlerini ve hacim verisi üretimini seçebiliyor.

**Harici dosyalarla birlikte çalışma**
- Hesap ekranında **İçe aktar…**: harici kuantum programı çıktısı (.log/.out), biçimlendirilmiş ara dosya (.fchk), orbital dosyası (.molden), dalga fonksiyonu dosyası (.wfn), hacim verisi (.cube), diğer kuantum programı çıktısı ve çok kareli xyz yörüngesi. İçe aktarılan hesap kendi hesaplarımız gibi gösteriliyor ve **İçe aktarıldı** rozeti taşıyor: özet, iyileştirme adımları, titreşimler ve spektrumlar, termokimya, orbitaller, yükler, uyarılmış durumlar ve günlük. Orbital ve yoğunluk yüzeyleri dosyadaki dalga fonksiyonundan bilgisayarın kendisinde üretiliyor; motor paketi gerekmiyor.
- Harici kuantum programı girdisi (.gjf/.com) kurulum paneline yükleniyor: yöntem, temel set, iş türü, çözücü, yük, çokluk, Kartezyen ya da Z-matris geometri. Karşılığı olmayan anahtar sözcükler tek tek bildiriliyor.
- **Dışa aktar…** (sonuç başlığında): harici program girdisi (Kartezyen ya da Z-matrisli), biçimlendirilmiş ara dosya (enerji, yükler, dipol ve varsa kuvvet sabitleriyle), orbital dosyası, dalga fonksiyonu dosyası, hacim verileri ve son geometri ya da yörünge (xyz). Kaydetmeden önce önizleme ve kopyalama; her dışa aktarma işlem geçmişine yazılıyor.
- **Girdiyi gör** penceresinde yeni **Harici program girdisi** sekmesi: kurulumdaki hesabın eşdeğer girdi dosyası.
- **Biçim dönüştürücü** (Dosya menüsü ve Hesap ekranı): xyz, Z-matris, mol/sdf (V2000 ve V3000), pdb, harici program girdisi ve çıktısı arasında dönüştürme; yük ve çokluk korunuyor, bağlar kovalent yarıçaplardan kuruluyor. Okunan yapı tek tıkla kuruluma alınabiliyor.

**Harici kuantum programı**
- Ayarlar › Hesap motorları'nda kendi kuantum programınızın yolu ve komut kalıbı (ör. `{input}`) tanımlanabiliyor. "Harici program" ile başlatılan hesapta girdi dosyası yazılıyor, program çalıştırılıyor, çıktının son satırları günlükte izleniyor, iş bitince çıktı ayrıştırılıp sonuç ekranında gösteriliyor. İptal ve işlem geçmişi öteki hesaplardaki gibi çalışıyor.
- Mol bir hesabı istenen biçimde dışa aktarabiliyor.

**3B kurucu (Düzenle kartı)**
- 3B sahnede **Düzenle kipi**: sahnede en çok dört atom seçilerek atom ekleme (uygun geometride), öğe değiştirme, silme, bağ derecesi (tek, ikili, üçlü, bağı kaldır), hidrojen ekleme ve silme. Sık kullanılan öğeler ve tam periyodik tablo.
- **Parça kütüphanesi**: 130'u aşkın hazır parça (fonksiyonel gruplar, halkalar, amino asitler, nükleozitler, ligandlar, çözücüler); seçili atoma çakışmasız ve doğru yönde bağlanıyor. Seçili hidrojenden kendi parçanızı kaydedebiliyorsunuz.
- **İç koordinatlar**: iki, üç ya da dört atom seçildiğinde uzaklık, açı ve dihedral okunup değiştirilebiliyor; yalnızca son seçilen atomun tarafı hareket ediyor.
- **Koordinat tabloları**: Kartezyen, Z-matris (değişkenli) ve bağlantı tablosu düzenlenip uygulanabiliyor.
- Kuvvet alanıyla yerinde **temizleme** (MMFF94s+, enerji değişimi gösteriliyor), **ayna görüntüsü** (enantiyomer), sahnede **R/S ve E/Z etiketleri**.
- **Açık çözücü**: molekülün çevresine istenen sayıda çözücü molekülü çakışmasız yerleştiriliyor.
- Protein yapı dosyalarında **kalıntı adı** değiştirme.
- Geri al / yinele (Ctrl+Z, Ctrl+Y); düzenlenen yapı projeye kaydediliyor.

**Simetri**
- **Nokta grubu** tespiti (C1'den Ih'ye, doğrusal moleküller dahil), üç tolerans düzeyi, işlem sayısı ve en büyük sapma.
- **Simetrileştirme**: yapı bulunan nokta grubuna tam olarak oturtuluyor.
- Titreşim tablosunda modların **simetri etiketleri** (indirgenemez gösterimler) ve termokimyada simetri sayısı.

**Tepkime yolları ve dinamik**
- **Kısıtlı iyileştirme**: 3B görüntüde atomlara tıklayarak atom, uzaklık, açı ya da dihedral dondurma; istenirse hedef değere getirme.
- **Tarama**: bir ya da iki koordinatın rijit ya da gevşek taraması; 1B enerji eğrisi, 2B ısı haritası (PNG/CSV), noktaya tıklayınca geometri ve tepeden geçiş durumu araması.
- **Geçiş durumu**: Hessian ile eyer noktası araması ve kendiliğinden frekans; tam olarak bir sanal frekans denetimi.
- **İki uçtan geçiş durumu**: girdi ile ürün (isteğe bağlı geçiş durumu tahminiyle üç uçlu) arasında tırmanan görüntülü elastik bant, en yüksek görüntüden inceltme.
- **Tepkime yolu (IRC)**: iki yöne en dik iniş, uçların iyileştirilmesi, ileri/geri engel ve yol boyunca yansıtılmış frekanslar.
- **Engelli dönücü**: dihedral taramasından Pitzer–Gwinn düzeltmesi (ΔH, ΔS, ΔG, ΔCv).
- **Moleküler dinamik**: hız Verlet; termostatsız, Berendsen ya da stokastik yeniden ölçekleme; sıcaklık, enerji ve RMSD grafikleri, yörünge oynatıcı.
- **Tepkime enerji diyagramı**: bitmiş hesaplardan girenler, geçiş durumları ve ürünler; ΔE/ΔE₀/ΔH/ΔG, SVG/PNG kaydetme ve rapora ekleme.

**Uyarılmış durumlar ve elektronik spektroskopi**
- Yeni iş türü **Uyarılmış durumlar**: TDDFT ve TDA (Hartree–Fock ile TDHF ve CIS), tekli, üçlü ya da ikisi birden, en çok 50 durum; küçük moleküllerde yüksek doğruluklu EOM-CCSD, ADC(2) ve ADC(3). Açık kabukta durumlar kısıtsız hesaplanıyor.
- Çözücüde dikey uyarılmalar dengesiz çözmeyle (yalnız optik dielektrik yanıt) veriliyor.
- **UV-Vis spektrumu** (osilatör şiddetlerinden molar soğurma katsayısı) ve **ECD spektrumu** (hız ve uzunluk ayarında rotasyonel şiddetler); dalga boyu ya da enerji ekseni, çizgi genişliği, deneysel spektrumla üst üste çizim, PNG/SVG/CSV kaydetme.
- **Durum tablosu**: enerji, dalga boyu, osilatör ve rotasyonel şiddet, baskın orbital geçişleri (H → L biçiminde, yüzdeleriyle); spektrumdaki çizgiye tıklayınca durum seçiliyor.
- **Doğal geçiş orbitalleri** (delik ve parçacık yüzeyleri), **fark yoğunluğu** (Δρ) ve **geçiş yoğunluğu** sahnede tek tıkla gösteriliyor; eş-değer ayarlanabiliyor.
- **Uyarılmış durum iyileştirmesi**: durum her adımda örtüşmeyle izleniyor; sonuçta dikey emisyon, Stokes kayması ve adyabatik uyarılma enerjisi.
- **Konik kesişim**: iki durum arasında en düşük enerjili kesişim araması.
- Hazır şablonlar: UV-Vis spektrumu (çözücülü), ECD spektrumu, floresan.

## MolView 0.42.0

**Yeni Hesap ekranı**
- Üst çubuktaki görünüm düğmelerine **Hesap** eklendi (kısayol **Ctrl+5**). Açık molekül kendiliğinden alınıyor; molekül kartındaki **Hesap ekranında aç** da aynı yere götürüyor.
- **Tek nokta enerji** ve **Geometri iyileştirme**; yöntemler: GFN-FF, GFN2, GFN1, PM7, PM6, PM6-D3H4, AM1, PM3, RM1, Hartree–Fock ve DFT (25 fonksiyonel, istenirse herhangi bir fonksiyonel adı).
- 25 temel set (STO-3G'den def2-QZVP'ye, aug-cc-pVTZ dahil); ağır elementlerde def2 ailesi çekirdek potansiyelini kendiliğinden ekliyor. Dispersiyon: D3(0), D3(BJ), D4.
- Başlatmadan önce denetim: yük ve çokluk uyumu, temel setin her elementi kapsayıp kapsamadığı, yöntem için boyut sınırları. Sorun varsa **Başlat** kapalı kalıyor ve nedeni altında yazıyor; çoğu sorun için tek tıkla düzeltme düğmesi var.
- Tahmini süre, bellek ve temel fonksiyon sayısı kurulum değiştikçe güncelleniyor.
- **Gelişmiş** bölümü: SCF ve iyileştirme yakınsama ölçütleri, en çok döngü, seviye kaydırma, ikinci derece SCF, DFT ızgarası, yoğunluk uydurma, ilk tahmin, referans (R/U/RO), iş parçacığı ve bellek.
- **Girdiyi gör**: hesabın okunur özeti, gönderilmeden önce.

**Canlı izleme ve sonuçlar**
- Hesap sürerken döngü, enerji ve SCF ilerlemesi canlı görünüyor; iyileştirmede geometri 3B görünümde adım adım değişiyor.
- **Özet**: toplam enerji (Eₕ, kcal/mol, kJ/mol, eV), HOMO, LUMO, aralık, dipol momenti, uyarılar ve hesap bilgileri.
- **Adımlar**: enerji grafiği (noktaya tıklayınca o geometri), SCF grafiği ve yakınsama ölçütleri tablosu. Grafikler PNG, SVG ve CSV olarak kaydedilebiliyor.
- Kare oynatıcı: önceki / sonraki / oynat, hız ve döngü (Boşluk ve ←/→ tuşlarıyla da).
- **Günlük**: hesabın canlı günlüğü ve iş özeti.
- **Sahneye al** iyileşmiş yapıyı ana 3B sahneye ekliyor; **Projeye kaydet** hesabı proje dosyasına yazıyor; **Rapora ekle** hesap özetini rapora blok olarak koyuyor (Rapor › Ekle › **Hesap özeti** de var).

**İş kuyruğu**
- Hesaplar sıraya giriyor; aynı anda çalışacak hesap sayısı Ayarlar'dan seçiliyor. Sıradaki iş yukarı/aşağı taşınabiliyor.
- **İptal** hesabı hemen durduruyor, dosyalar korunuyor. **Sürdür** yarıda kalan ya da iptal edilen iyileştirmeyi son geometriden devam ettiriyor.
- Uygulama hesap sürerken kapanırsa iş kaybolmuyor; açılışta "yarıda kaldı" olarak görünüyor ve sürdürülebiliyor.
- Aynı molekül ve ayarla ikinci kez başlatınca uyarı çıkıyor; istenirse yine de başlatılabiliyor.
- Hata olursa Türkçe açıklama ve önerilen çözümler gösteriliyor.

**Şablonlar**
- Hazır şablonlar: Hızlı ön iyileştirme, Standart iyileştirme, Doğru tek nokta enerji, Oluşum ısısı, Büyük yapı ön temizliği.
- Kendi kurulumunuzu şablon olarak kaydedip silebilirsiniz.

**Çalışma Alanı ve geçmiş**
- Çalışma Alanı'nda yeni **Hesaplar** sekmesi: arama, durum / yöntem / tarih süzgeçleri, toplu silme; tıklayınca hesap Hesap ekranında açılıyor.
- Hesap gönderme, bitiş, hata ve iptal İşlem geçmişine yazılıyor.

**Mol ile hesap**
- Mol'e "su molekülünü B3LYP/def2-SVP ile iyileştir" gibi bir istekle hesap kurdurabilirsiniz; Mol kurulumu doldurur ve başlatmadan önce onayınızı ister. Süren hesapları ve sonuçları da özetleyebilir.

## MolView 0.41.0

**Hesap motorları**
- **Ayarlar › Hesap motorları** bölümünden kuantum kimya hesap motorlarını tek tıkla kurabilirsiniz. Paket Windows, Mac (Apple işlemcili ve Intel) ve Linux için hazır; indirme yaklaşık 180–230 MB, kurulu boyut yaklaşık 1 GB.
- Kurulum sırasında ilerleme, hız ve kalan süre görünüyor; **Durdur** ile kesilen indirme sonra kaldığı yerden sürüyor.
- İndirilen paket doğrulanıyor ve kurulum bittiğinde motorlar kısa bir deneme hesabıyla sınanıyor. Yarım kalan kurulum hiçbir zaman "hazır" görünmüyor.
- Hesaplar tamamen bu bilgisayarda çalışıyor; hiçbir veri internete gönderilmiyor.
- İnternete bağlı olmayan bilgisayarlar için **Paket dosyasından kur…**: paket dosyasını başka bir bilgisayardan getirip doğrudan kurabilirsiniz.
- Hesaplarda kullanılacak iş parçacığı sayısı, bellek sınırı, aynı anda çalışacak hesap sayısı ve geçici dosya klasörü aynı bölümden ayarlanıyor.
- **Kaldır** motorları diskten siliyor; hesap sonuçlarınız yerinde kalıyor.

**Mac'te de "Geometriyi iyileştir"**
- Hesap motorları kuruluysa molekül kartındaki **Geometriyi iyileştir** Mac'te de çalışıyor.

## MolView 0.40.1

**Mac'te menüler pencerenin sol üstünde**
- Mac sürümünde **Dosya**, **Düzen**, **Görünüm** ve **Yardım** menüleri artık Windows'taki gibi pencerenin sol üstünde yan yana duruyor. Bir menü adına tıklayınca o menü hemen altında açılıyor.
- Menü adları arasında ok tuşlarıyla gezebilir, **Enter** ya da **Aşağı ok** ile menüyü açabilirsiniz.
- Aynı menüler ekranın en üstündeki Mac menü çubuğunda da yerinde duruyor; kısayollar (⌘S, ⌘O, ⌘1…) değişmedi.
- Arayüz dili İngilizceye geçince menü adları da çevriliyor.

**Düzeltme**
- Mol modeli indirilirken **Durdur** indirmenin ilk anında basılırsa bazen dakikalarca etki etmiyordu; artık her zaman hemen duruyor.

## MolView 0.40.0

**Rapor ve Protokol üst çubukta**
- **Rapor** ve **Protokol** düğmeleri artık üst çubukta, **Çalışma Alanı** düğmesinin hemen yanında.
- Açık ekranın düğmesine yeniden basınca çalıştığınız görünüme (3B, çizim, tablo…) geri dönüyorsunuz.

**Çalışma Alanı: her şey tek yerde**
- Çalışma Alanı penceresinin üstünde dört sekme var: **Projeler**, **Raporlar**, **Protokoller**, **Geçmiş**. Sekme adlarının yanında kaç kayıt olduğu yazıyor.
- **Raporlar:** Bütün projelerin raporları proje kartları gibi tek listede. Her kartta rapor adı, durumu, revizyonu, bağlı olduğu proje ve klasör görünüyor. Ada, projeye ya da belge numarasına göre arayabilir, duruma göre süzebilirsiniz. **Aç** projeyi açıp doğrudan o raporu düzenleyicide gösteriyor; **Projeyi aç** projenin rapor sayfasına gidiyor.
- **Protokoller:** Protokoller kategori, adım ilerlemesi ve durumuyla (Hazır, Sürüyor, Tamamlandı) listeleniyor. Karttan protokole geçebilir ya da **Yeni protokol** ile boş bir protokol açabilirsiniz.

**İşlem geçmişi ve etkinlik takvimi**
- **Geçmiş** sekmesi uygulamada yaptığınız işlemleri tarih ve saatleriyle gösteriyor:
  - projeler ve klasörler (oluşturma, kaydetme, açma, taşıma, silme…),
  - raporlar (oluşturma, durum değişikliği, sürüm geri yükleme, belge ekleme),
  - protokoller (başlatma, tamamlama, rapora aktarma, Mol değişiklikleri),
  - açılan moleküller ve dosyalar, kenetlenme ve tablo işlemleri,
  - dışa aktarılan dosyalar ve Mol'e sorulan sorular.
- Üstte yılın **etkinlik takvimi** var. Her kare bir gün; renk koyulaştıkça o gün daha çok işlem yapılmış. Bir güne tıklayınca yalnızca o günün işlemleri listeleniyor.
- Takvimin yanında **Bugün**, **Bu hafta**, **Kesintisiz seri** ve **En yoğun gün** özetleri görünüyor. Birden fazla yılın kaydı varsa yıl seçilebiliyor.
- Liste günlere göre gruplanıyor. Türe göre (Projeler, Raporlar, Protokoller, Moleküller, Dışa aktarma, Mol) süzebilir ve metinle arayabilirsiniz.
- Bir işleme tıklayınca ilgili yere gidiyorsunuz: projeyi, raporu ya da protokolü açıyor, molekülü yeniden yüklüyor.
- Bir proje açıkken yapılan rapor, protokol ve molekül işlemleri o projeye bağlanıyor.
- Kayıtlar çalışma klasörünüzde saklanıyor (`.molview-data/activity`, aylık dosyalar) ve bilgisayarınızdan dışarı çıkmıyor. Ayarlarda kullanıcı adınız yazılıysa her işlemin yanında kimin yaptığı görünüyor.

**Düzeltme**
- Ayarlarda çalışma klasörü olarak içi dolu bir klasör seçildiğinde "alt klasör oluştur / bu klasörü kullan" sorusu yerine hata çıkıyordu; düzeltildi.

## MolView 0.39.0

**Mac sürümü**
- MolView artık Mac'te de çalışıyor. Bu sayfada Mac için iki kurulum dosyası var:
  - **MolView-0.39.0-mac-arm64.dmg**: Apple işlemcili Mac'ler (M1, M2, M3, M4…).
  - **MolView-0.39.0-mac-x64.dmg**: Intel işlemcili Mac'ler.
  - Hangisinin size uygun olduğunu Apple menüsü › **Bu Mac Hakkında** penceresindeki "Yonga" ya da "İşlemci" satırından görebilirsiniz.
- **Kurulum:** .dmg dosyasını açın, MolView'i **Uygulamalar** klasörüne sürükleyin.
- **İlk açılış:** Uygulama henüz Apple onaylı bir geliştirici imzası taşımıyor, bu yüzden Mac ilk açılışta uyarı veriyor. Bu ayarı bir kez yapmanız yeterli:
  - Uyarıyı kapatın.
  - **Sistem Ayarları › Gizlilik ve Güvenlik** bölümünün altındaki **Yine de Aç** düğmesine basın ve onaylayın.
  - "MolView hasarlı" uyarısı çıkarsa Terminal'de şu komutu bir kez çalıştırın: `xattr -cr /Applications/MolView.app`
- **Güncellemeler:** Yeni sürüm çıkınca MolView haber veriyor; **İndir** düğmesi sürüm sayfasını açıyor. Yeni .dmg dosyasındaki MolView'i eskisinin üzerine sürüklemeniz yeterli. Projeleriniz ve ayarlarınız korunuyor.
- **Mac'te olmayan özellik:** kuantum hesap (geometri iyileştirme) şimdilik yalnızca Windows'ta var. Mol dahil diğer bütün özellikler Mac'te de çalışıyor.

**Windows**
- Kurulum dosyası küçüldü. Yapay zekâ motorunun çalışma ortamı pakete iki kez giriyordu; artık bir kez giriyor.

## MolView 0.38.1

**Mol ile protokol artık sohbet penceresinde**
- Protokol yazdırma ayrı bir kutuda değil, doğrudan Mol sohbetinde yapılıyor.
- Protokoller listesindeki **Mol ile protokol yaz** düğmesi Mol penceresini açıyor ve sohbet kutusuna "Şu iş için adım adım protokol yaz: " yazıyor. İşi tamamlayıp Enter'a basmanız yeterli.
- Elinizdeki prosedür metnini de sohbete yapıştırabilirsiniz. Mol metne sadık kalarak adımlara ayırıyor, metinde olmayan adım eklemiyor.
- Mol menüsündeki **Miktarları ölçekle** ve **Bu protokol hakkında sor** da sohbet kutusuna başlangıç metnini yazıyor; hedefi ya da soruyu orada tamamlıyorsunuz.
- Güvenlik denetimi, eksikleri tamamlama, çeviri, kayıt değerlendirmesi ve **Bu adımı Mol'e sor** eskisi gibi doğrudan sohbete gidiyor.

## MolView 0.38.0

**Protokollerde Mol**
- **Mol ile protokol yaz:** Protokoller listesindeki yeni düğmeyle bir kutu açılıyor. İki yolu var:
  - Kısa bir tarif yazın (ör. "250 mL 0,5 M NaCl çözeltisi hazırla"). Mol miktarları hesaplıyor, kimyasalların tehlikelerine bakıyor ve süreli, uyarılı bir protokol yazıyor.
  - Elinizdeki prosedür metnini (makale, SOP, eski protokol) yapıştırın. Mol metni adımlara ayırıyor; bekleme sürelerini zamanlayıcıya, tehlikeleri dikkat notuna çeviriyor. Metinde olmayan adım eklemiyor.
- **Mol menüsü:** açık protokolün araç çubuğunda yeni bir menü var.
  - **Güvenlik denetimi:** maddelerin tehlikeleri ve birlikte kullanım uyumsuzlukları denetleniyor; eksik uyarılar ilgili adımlara ekleniyor.
  - **Miktarları ölçekle:** hedef yazılıyor (ör. "500 mL", "2 katı"); bütün miktarlar yeniden hesaplanıyor.
  - **Eksikleri tamamla:** eksik adımlar (kalibrasyon, kör deneme, temizlik, atık, etiketleme), belirsiz miktar ve koşullar düzeltiliyor.
  - **İngilizce kopya:** protokolün çevirisi yeni bir protokol olarak kaydediliyor.
  - **Uygulama kaydını değerlendir:** adım süreleri planlananla karşılaştırılıyor, gözlemler yorumlanıyor ve rapor için değerlendirme taslağı yazılıyor.
  - **Bu protokol hakkında sor:** Mol protokolü okuyup soruyu yanıtlıyor.
- **Bu adımı Mol'e sor:** çalışırken sıradaki adımın altındaki düğme. Mol o adımda nelere dikkat edileceğini, sık yapılan hataları ve doğru gittiğinin nasıl kontrol edileceğini kısaca anlatıyor.

**Geri alınabilir değişiklikler**
- Mol bir protokolü değiştirince üstte bir bilgi şeridi çıkıyor: ne değiştiği yazıyor ("2 adım değişti, 1 eklendi"), değişen adımlar ve uyarılar mor kenarla gösteriliyor.
- **Geri al** ile protokol tek tıkla önceki hâline dönüyor. **Tamam** ile değişiklik kalıyor.
- Yarım kalan çalıştırmada tamamlanan adımlar, Mol düzenlese de tamamlanmış olarak kalıyor.

**Mol'ün yeni protokol araçları**
- Var olan protokolü düzenleme: adım, miktar, süre ve malzeme değişikliği.
- Adımlara güvenlik uyarısı ekleme. Aynı uyarı ikinci kez eklenmiyor.
- Uygulama kaydını okuma: başlangıç ve bitiş, her adımda geçen ve planlanan süre, gözlemler, belirgin sapmalar.
- Mol açık protokolü ve sıradaki adımı biliyor; soru sorarken protokol adını yazmak gerekmiyor.
- Protokol ekranındaki öneri düğmeleri açık protokole göre değişiyor: güvenlik denetimi ve ölçekleme ya da bitmiş çalıştırmanın değerlendirmesi.

**Düzeltme**
- Protokol araç çubuğu dar pencerede iki satıra inince **Dışa aktar** menüsü kenarda kesiliyordu. Düğmeler artık sağa yaslı kalıyor.

## MolView 0.37.0

**Yeni: Protokoller ekranı**
- Görünüm düğmelerine **Protokol** eklendi. Laboratuvar işlemleri burada adım adım yazılıyor, saklanıyor ve çalıştırılıyor.
- **10 hazır protokol** ile geliyor: katıdan çözelti hazırlama, stoktan seyreltme, asit-baz titrasyonu, yeniden kristallendirme, sıvı-sıvı ekstraksiyon, ince tabaka kromatografisi, geri soğutucuda kaynatma, besiyeri hazırlama ve otoklav, pH metre kalibrasyonu, kimyasal dökülmeye müdahale. Hepsi düzenlenebiliyor; silinenler "Hazır protokoller" ile geri getirilebiliyor.
- Sol listede arama ve kategori süzgeci var. Her satırda adım sayısı, yarım kalan çalıştırmanın ilerlemesi ve "çalışıyor" bilgisi görünüyor.

**Adım adım çalıştırma**
- **Çalıştır** ile saat başlıyor; sıradaki adım **Şimdi** etiketiyle öne çıkıyor ve **Adımı tamamla** ile ilerleniyor. Tamamlanan adımlar saatiyle birlikte katlanıyor. Saat duraklatılabiliyor, duraklamalar süreye eklenmiyor.
- Her adıma **gözlem** yazılabiliyor (Enter ile). Gözlemler ve tamamlanma saatleri kayda geçiyor.
- Yarım kalan çalıştırma uygulama kapansa da korunuyor; açınca kaldığı yerden devam ediliyor.
- **Zamanlayıcılar:** süreli adımlarda zamanlayıcı başlatılıp duraklatılabiliyor. Başka bir ekrana geçince sağ altta kalan süreyi gösteren küçük bir gösterge çıkıyor; tıklanınca protokole dönülüyor. Süre dolunca sesli uyarı ve bildirim veriliyor, **Sustur** ile susturuluyor.

**Tezgâh modu**
- Eldivenle, uzaktan okunacak biçimde tam ekran çalışma: tek adım, büyük yazı, büyük düğmeler.
- Klavye kısayolları: **Enter / Boşluk** adımı tamamlar, **←** geri alır, **T** zamanlayıcıyı başlatır, **N** gözlem kutusuna geçer, **R** adımı sesli okur, **Esc** çıkar.
- **Sesli oku** açıkken her adım (dikkat notları ve süresiyle birlikte) okunuyor. Bilgisayarda Türkçe ses yoksa nasıl ekleneceği gösteriliyor.

**Düzenleme**
- Protokol adı, amacı, kategorisi ve malzeme listesi düzenleniyor. Adımlar taşınabiliyor, çoğaltılabiliyor, silinebiliyor ve **bölümlere** (ör. Hazırlık, Ölçüm) ayrılabiliyor.
- Adımlara blok eklenebiliyor: **zamanlayıcı, kronometre, yapılacak iş, not, dikkat, tablo, madde** (3B açma ve güvenlik kartına tek tıkla geçiş) ve **uygulama bağlantısı** (hesaplayıcılar, güvenlik kartı, karışım sınıflandırması, tablo, raporlar, çizim tahtası).

**Çıktılar**
- **PDF:** şirket adı, hazırlayan, malzemeler, adımlar ve imza satırlarıyla yazdırılabilir protokol.
- **Uygulama kaydını rapora aktar:** başlangıç-bitiş saati, çalışma süresi, uygulayan, her adımın tamamlanma saati ve gözlemleriyle bir kayıt projenin **Raporlar** bölümüne ekleniyor; orada düzenlenip PDF/Word alınabiliyor.
- Metni kopyalama ve **.molprotokol** paylaşım dosyası; başka bir bilgisayarda **İçe aktar…** ile açılıyor.

**Mol ile protokol**
- "0,1 M NaOH çözeltisi hazırlamak için protokol yaz" denince Mol adımları, süreleri ve dikkat notlarıyla bir protokol yazıp Protokoller ekranında açıyor.
- Mol kayıtlı protokolleri listeleyip okuyabiliyor, istenen protokolü açıp çalıştırmayı başlatabiliyor. Protokol menüsündeki "Mol'e sor" ile açık protokol güvenlik ve eksik adımlar açısından gözden geçirtilebiliyor.

**Düzeltme**
- Sahnenin içinde herhangi bir yere tıklamak açık görünümü (çizim, kenetlenme, rapor) gereksiz yere yeniden hazırlıyordu; giderildi.

## MolView 0.36.0

**Raporda Mol**
- Rapor düzenleyicinin şeridinde yeni bir **Mol** sekmesi var. Metin seçip (ya da imleci bir paragrafa koyup) **Düzelt, Kısalt, Genişlet, Resmîleştir, Özetle** düğmelerine basınca Mol önerisini yazmaya başlıyor; yazdıkça önerinin oluştuğu görülüyor.
- Öneri hazır olunca **Değiştir** (seçimin yerine koyar), **Altına ekle** ya da **Kopyala** seçilebiliyor. İstenirse yazma işlemi **Durdur** ile kesiliyor. "Değiştir" ile yapılan değişiklik geri al (Ctrl+Z) ile geri alınabiliyor.
- **Çeviri:** seçili metin tek tıkla İngilizceye ya da Türkçeye çevriliyor; kimya ve mevzuat terimleri doğru karşılıklarıyla kullanılıyor.
- **Alanları doldur:** şablondan açılan raporlardaki köşeli parantezli alanlar ([…]) ve bilgi tablolarındaki boş hücreler, açık yapı, özellikler, güvenlik bilgisi ve proje bilgilerinden doldurulabiliyor. Mol emin olmadığı alanı boş bırakıyor ve hangilerinin kaldığını söylüyor. İncelemedeki ya da onaylı raporlar değiştirilmiyor.
- Mol penceresindeki yeni **Sohbeti rapora aktar** düğmesi bütün soru-yanıtları tarihli bir "çalışma notu" olarak rapora ekliyor.

**Çok adımlı görevler**
- Mol artık "Bu moleküle benzeyen 5 maddeyi bul, güvenlik özetlerini karşılaştır ve rapor taslağı yaz" gibi istekleri adım adım, her adımın sonucunu bir sonrakinde kullanarak yapıyor ve sonunda yapılanları özetliyor.
- **Toplu güvenlik özeti:** 30 maddeye kadar uyarı kelimesi, tehlike işaretleri, H kodları, SVHC / Ek XVII / KMÜT durumu ve UN numarası tek tabloda veriliyor. Kaydı bulunmayan maddeler ayrıca belirtiliyor.
- Mol penceresindeki öneri düğmeleri artık duruma göre değişiyor: açık molekül, protein, projedeki raporlar ve çalışma alanına göre en uygun işler öneriliyor.
- İnternetli kipte tek soruda yapılabilecek adım sayısı artırıldı.

**Akıllı arama ve özet**
- **Özelliğe göre arama:** "Kütlesi 150–300 g/mol, logP 1–3 arası, karboksilik asit grubu taşıyan molekülleri bul" gibi isteklerde kütüphane mol kütlesi, logP, TPSA ve H-bağı verici/alıcı sayısına göre taranıyor; istenirse bir alt yapıyla birlikte. Sonuçlar kütleye göre sıralanıyor. İlk arama birkaç saniye sürüyor, sonrakiler anında.
- **Çalışma alanı özeti:** "Son 7 günde neler değişti, incelemede bekleyen ne var?" sorusuna projelerin durum sayıları, son değişen projeler, incelemede bekleyenler ve rapor sayılarıyla yanıt veriliyor.
- Hafif model seviyelerinde rapor alanlarını doldurma ve toplu güvenlik özeti de kullanılabiliyor.

## MolView 0.35.0

**Güvenlik ve mevzuat belgeleri projeye kaydediliyor**
- Güvenlik ve mevzuat kartında hazırlanan **uygunluk raporu, GBF taslağı (PDF ya da Word) ve etiket**, dosya olarak kaydedilirken projenin **Raporlar** bölümüne de ekleniyor. Bu belgeler orada açılıp düzenlenebiliyor, sürüm geçmişi tutuluyor ve PDF/Word olarak yeniden alınabiliyor.
- Proje aynı anda **çalışma alanına da kaydediliyor**. Proje henüz çalışma alanında değilse seçili klasöre belge numarasıyla ekleniyor; araya pencere açılmıyor.
- Aynı belge yeniden üretilince Raporlar'da yinelenmiyor, taslak rapor güncelleniyor. İncelemedeki ya da onaylanmış bir rapor değiştirilmiyor; yeni rapor açılıyor.
- Karışım GBF'si de açık bir proje varsa aynı şekilde kaydediliyor.

**Mol'e 9 yeni araç daha**
- **Molekül karşılaştırma:** "Aspirin, parasetamol ve ibuprofeni karşılaştır" denince kütle, logP, TPSA, H-bağı ve Lipinski değerleri yan yana tablo hâlinde veriliyor.
- **Derişim çevirme:** M, mM, µM, g/L, mg/mL, mg/L, µg/mL, ppm, ppb, %w/v ve %w/w arasında çeviri yapıyor. Molar birimlerde mol kütlesi, kütle/kütle birimlerinde çözelti yoğunluğu hesaba katılıyor.
- **Kuantum hesap:** açık molekülde enerji, HOMO, LUMO, HOMO–LUMO aralığı ve dipol momenti hesaplanıyor.
- **Kristal yapı:** açık molekülün deneysel kristal yapısı getirilip açılıyor.
- **Protein analizi:** açık proteinin zincirleri, ligandları ve Ramachandran özeti veriliyor; ligand bağlanma cebindeki kalıntılar mesafe ve etkileşim türüyle listeleniyor.
- **Tabloya ekleme:** verilen maddeler Tablo ekranına ekleniyor ve toplu hesap yapılıyor.
- **Karışım GBF'si:** bileşenler ve yüzdelerle karışım önce sınıflandırılıyor, sonra GBF taslağı hazırlanıyor.
- **Proje notu:** tarihli not ekleniyor.
- **Rapor oluşturma:** analiz, Ar-Ge, kalite kontrol ya da mevzuat şablonundan yeni rapor açılıyor.
- Hafif model seviyelerinde (8K bağlam) Mol, yanıt kalitesi ve hızı düşmesin diye en sık kullanılan 20 araçla çalışıyor. Daha güçlü seviyelerde ve internetli kipte bütün araçlar kullanılabiliyor.

## MolView 0.34.0

**Mol uygulamada çok daha fazlasını yapabiliyor (14 yeni araç)**
- **Benzer molekül arama:** "Bu moleküle benzeyen maddeleri bul" denince kütüphanedeki en benzer 10 madde benzerlik puanıyla listeleniyor.
- **Alt yapı arama:** "karboksilik asit", "ester", "fenol", "nitro", "halojen" gibi grup adlarıyla ya da SMILES/SMARTS yazımıyla, o yapıyı içeren maddeler bulunuyor.
- **Kütle spektrumu:** monoizotopik kütle, [M+H]⁺, [M+Na]⁺, [M–H]⁻ gibi iyonların m/z değerleri ve izotop deseni. Ad, formül ya da açık yapıyla çalışıyor.
- **Depolama uyumluluğu:** "Hidrojen peroksit ile aseton aynı dolapta durur mu?" gibi sorularda uyumsuz çiftler önem derecesi ve nedeniyle yazılıyor.
- **Görünüm ayarı:** "Çubuk yap, yüzeyi göster, arka planı siyah yap, hidrojenleri gizle" gibi komutlarla 3B görünüm değişiyor. Tek renk (#rrggbb) de verilebiliyor.
- **Ekran değiştirme:** 3B, 2B, yan yana, çizim, tablo, kenetlenme ve rapor ekranları arasında geçiş.
- **Sahneye ekleme ve çakıştırma:** "Teofilini yanına ekle ve çakıştır" denince ikinci molekül sahneye ekleniyor, üst üste getiriliyor ve RMSD sonucu söyleniyor.
- **GBF ve etiket:** açık madde için GBF taslağı (PDF/Word) ve GHS/CLP ambalaj etiketi hazırlanıyor.
- **Dışa aktarma:** görüntü (PNG) ya da molekül raporu (PDF).
- **Proje işlemleri:** projeyi kaydetme; çalışma alanındaki bir projeyi ad, belge no ya da madde adıyla açma; madde, CAS (doğruluğu denetlenir), kod, sorumlu, açıklama ve etiket bilgilerini güncelleme. Onaylanmış projelerin bilgileri değiştirilmiyor.
- Mol, uygulamada bir şeyi değiştiren işlemleri yalnızca siz istediğinizde yapıyor ve ne yaptığını tek cümleyle söylüyor.
- Genişletilmiş kütüphane henüz hazır değilken de hesap araçları temel kütüphanedeki maddeleri adıyla bulabiliyor.

## MolView 0.33.0

**İnternetli kip için hazır anahtar desteği**
- MolView'a internetli kip için **hazır erişim anahtarı** desteği eklendi. Hazır anahtar sonraki bir güncellemeyle etkinleşecek; o zamana kadar internetli kip için Mol ayarlarından kendi ücretsiz anahtarınızı girin.
- Hazır anahtar etkinleşince model kurulu değilken Mol'ün kurulum ekranındaki "İnternetli kipe geç" bağlantısı tek tıkla sohbeti açacak.
- İsteyen Mol ayarları → İnternetli (hızlı) bölümünden **kendi ücretsiz anahtarını** girebiliyor; o andan sonra kendi anahtarı kullanılıyor. "Hazır anahtara dön" ile yeniden hazır anahtara geçilebiliyor.
- Hazır anahtar tüm kullanıcılar arasında paylaşıldığı için yoğun saatlerde kullanım sınırına takılabilir. Böyle bir durumda kendi ücretsiz anahtarınızı girmeniz önerilir.
- Varsayılan kip yine İnternetsiz (gizli). İnternetli kipte soruların hizmetin sunucularına gönderildiğini unutmayın.

## MolView 0.32.3

**Uygulama içinden güncelleme baştan sona kendiliğinden**
- "Yeniden başlat ve güncelle" dendiğinde MolView kapanıyor, kurulum penceresinde ilerleme görünüyor ve kurulum bitince MolView **kendiliğinden yeniden açılıyor**. Artık "Son" düğmesine basmak gerekmiyor.
- Güncelleme onay iletisi ne olacağını açıkça yazıyor: kapanış, kurulum, yeniden açılış (1–2 dakika). Projeler ve ayarlar korunuyor.
- 0.32.1 ve sonrasından yapılan güncellemelerde kurulum programı kendisini kapatmıyor ve eski sürüm sorunsuz kaldırılıyor (0.32.1'deki düzeltme).

## MolView 0.32.2

**İnternetli kipte yanıtlar çok daha hızlı**
- "Hızlı" kipte modelin yanıttan önceki uzun "düşünme" adımı kapatıldı. Yanıt doğrudan başlıyor; araç kullanan sorularda her tur saniyeler kısalıyor. "Derin düşünme" açıkken düşünme adımı yine kullanılıyor.
- Mol paneli açılınca modellerin ne kadar sürede yanıt verdiği arka planda ölçülüyor. O an en hızlı yanıt veren model seçiliyor; her yanıtta ölçüm güncelleniyor. Yoğun ya da yanıt vermeyen model kendiliğinden geriye düşüyor.

**İnternetsiz kip: çökmeye karşı koruma**
- Model yüklenirken ekran kartı sürücüsü ya da ekran kartı belleği yüzünden motor çökerse Mol kendiliğinden işlemciyle yeniden başlıyor ve bu kararı hatırlıyor. Önceden aynı çökme her açılışta yineleniyordu.
- Model ekran kartına sığmazsa işlemciye geçiliyor.
- Bellek yetmediğinde İngilizce hata yerine ne yapılacağını söyleyen Türkçe bir ileti çıkıyor.

**Kurulum**
- 0.32.1 kurulumunun bitişinde "MolView'u çalıştır" ile açılan uygulama, silinmiş bir geçici klasörü kullanmaya çalışabiliyordu. Bu düzeltildi.

## MolView 0.32.1

**Uygulama içinden güncellemede kapanma sorunu giderildi**
- MolView C: dışındaki bir sürücüye (örneğin D:) kuruluysa, uygulama içinden güncelleme sırasında kurulum programı kendini kapatabiliyordu. Bu durumda eski sürüm silinmiş, yenisi kurulmamış oluyordu. Neden: güncelleme klasörünün adı kurulum klasörünün adıyla başlıyordu ve kurulum programı "açık MolView" ararken kendisini de kapatıyordu.
- Kurulum programı artık yalnızca gerçekten kurulum klasörünün **içinde** çalışan MolView'u kapatıyor, kendisine dokunmuyor.
- Güncelleme klasörünün adı değişti (`Guncelleme-MolView`). Eski klasör ilk açılışta kendiliğinden temizleniyor.
- Eski sürüm kaldırılırken geçici dosyalar kurulumun yapıldığı sürücüde tutuluyor; bu, kaldırma adımını hızlandırıyor ve yarıda kalmasını önlüyor.
- Güncellemeye geçmeden önce Mol'ün yerel motoru düzgünce kapatılıyor; dosyalar kilitli kalmıyor.
- **Güncelleme yarıda kaldıysa:** Bu sürümün kurulum dosyasını **İndirilenler** klasörüne indirip çalıştırın ve aynı klasöre kurun. Projeleriniz, ayarlarınız ve indirdiğiniz modeller korunur.

## MolView 0.32.0

**Mol artık internetli de çalışabiliyor: ücretsiz ve hızlı**
- Mol ayarlarında iki çalışma biçimi var: **İnternetsiz (gizli)** ve **İnternetli (hızlı)**.
- İnternetli kip **ücretsiz** bulut modellerini kullanıyor. Yanıtlar bilgisayarın gücünden bağımsız olarak hızlı geliyor; model indirmek de gerekmiyor.
- Kullanmak için bir kez **ücretsiz erişim anahtarı** gerekiyor: Mol ayarları → İnternetli (hızlı) → "Ücretsiz anahtar al…". Anahtarı yapıştırıp Kaydet'e basın. Anahtar denetlenip bu bilgisayarda, Windows'un şifrelemesiyle saklanıyor; ayar dosyasına yazılmıyor.
- Model kurulu değilse Mol'ün kurulum ekranında "İnternetli kipe geç" bağlantısı çıkıyor.
- Molekül arama, güvenlik bilgisi, hesaplar, belge araması gibi araçlar yine **bu bilgisayarda** çalışıyor. Hizmete yalnızca sonuçları gidiyor.
- Bir model hizmette bulunamazsa ya da yanıt vermezse Mol kendiliğinden sıradaki modele geçiyor. Çalışan modeli hatırlıyor.
- "Derin düşünme" açıkken daha güçlü, akıl yürüten modeller kullanılıyor.
- **Gizlilik:** İnternetli kipte sorularınız, açık yapı ve proje bilgisi ile araç sonuçları hizmetin sunucularına gönderiliyor. Gizli işler için İnternetsiz kipe geçmeniz yeterli. Varsayılan kip İnternetsiz.
- Hizmet ve modellerin kullanım koşulları Lisanslar ve kaynaklar penceresinde yer alıyor.

## MolView 0.31.2

**Mol'ün açılışta hazırlanması saniyelere indi**
- Mol, kurallarını ve araç tanımlarını ilk kez işledikten sonra bu sonucu bilgisayara kaydediyor. Sonraki açılışlarda bu adım yaklaşık 0 saniye sürüyor; önceden her açılışta baştan işleniyordu.
- Model, MolView açılır açılmaz **arka planda** yükleniyor. Mol penceresini açtığınızda genellikle hazır oluyor. Boş bellek azsa bu yapılmıyor; kullanılmazsa 30 dakika sonra bellekten çıkıyor.

**Ekran kartı mı işlemci mi? Artık ölçülüyor**
- Ana karttaki ya da zayıf ekran kartları modeli işlemciden **daha yavaş** çalıştırabiliyor. Mol ilk açılışta ikisinde kısa bir hız ölçümü yapıyor, hızlı olanı seçip hatırlıyor.
- Mol'ün işlem önceliği bir kademe yükseltildi. Windows'un pencere arkasındaki işlemleri yavaş çekirdeklere itmesi azalıyor.

**Yanıt hızı görünüyor**
- Her yanıtın altında süre, **üretim hızı (belirteç/sn)** ve çalıştığı yer (**işlemci** ya da **ekran kartı**) yazıyor. Hâlâ yavaşsa bu satırı bize iletmeniz yeterli.

## MolView 0.31.1

**Bilgisayarda olan model yeniden indirilmiyor**
- **Kurulum programı:** Yeni sürümü elle kurduğunuzda kurulum, modelleri yeniden indirmeyi öneriyordu. Artık önce bilgisayarda hangi modellerin olduğuna bakıyor:
  - **Hafif** (ya da başka bir sohbet modeli) zaten varsa yeni model indirilmez.
  - Yalnızca eksik olan sorulur (ör. sadece Belge araması).
  - Hepsi varsa hiçbir şey sorulmaz.
- **Uygulama açılışı:** Kurulumda "Sonra indir" denmiş bir model, bilgisayarda zaten bir sohbet modeli varsa arka planda indirilmez.
- **Model daha çok yerde aranıyor:**
  - kurulum klasörünün yanındaki ve sürücü kökündeki **MolView-modeller** klasörleri,
  - eski model klasörü,
  - **İndirilenler** klasörü.
  - Adı değişmiş model dosyası da (ör. "… (1).gguf") boyutundan tanınır.
  - Bulunan model model klasörüne taşınır. Aynı sürücüdeyse bu anında olur, kopyalanmaz.
- Model yine de görünmezse: Mol → **Modelleri yönet** → **İçe aktar** ile dosyayı seçin.

## MolView 0.31.0

**Mol artık saniyeler içinde yanıt veriyor**
- **Hızlı kipte düşünme kapalı:** Önceden Mol her soruda yazmaya başlamadan önce uzun süre "düşünüyordu". Hızlı kipte bu adım kaldırıldı; yanıt hemen yazılmaya başlar. Ayrıntılı akıl yürütme isterseniz **Derin** kipi seçin.
- **İlk soru beklemesi bitti:** Mol'ün kuralları ve araç tanımları artık model yüklenir yüklenmez, siz soru yazmadan önce hazırlanıyor. Bu sırada durum satırında kısa bir süre **"Hazırlanıyor…"** görünür.
- **Zayıf ekran kartında işlemci:** Ana karta gömülü ya da belleği az olan ekran kartları modeli işlemciden daha yavaş çalıştırıyordu. Böyle bir kart algılanırsa Mol kendiliğinden işlemciyi kullanır.
- **Daha kısa, öz yanıtlar:** Mol artık en fazla 120 kelimelik ya da kısa bir tabloyla yanıtlıyor; ayrıntıyı yalnızca isterseniz veriyor.
- **Uydurma yok:** Güvenlik, GHS, mevzuat, kütle ve formül sorularında Mol yazmaya başlamadan önce kayıtlara bakıyor. Kayıtta olmayan değeri yazmıyor.

**Yeni seviye: Çok hızlı model (1,3 GB)**
- Ekran kartı olmayan bilgisayarlar için. Hafif modelden yaklaşık 2 kat daha hızlı.
- 6 GB bellek yeterli. Otomatik seçimde ekran kartı yoksa ya da zayıfsa bu seviye önerilir.
- Kurulum programı artık **Çok hızlı model** ve **Belge araması**nı öneriyor (yaklaşık 1,9 GB).
- Var olan kurulumda: Mol → **Modelleri yönet** → **Çok hızlı** → **İndir**. Sonra Mol ayarlarında **Seviye**yi **Çok hızlı** ya da **Otomatik** yapın.

Ölçüm (4 çekirdekli, ekran kartsız test bilgisayarı):

| | Önce | Şimdi |
|---|---|---|
| Hafif model, tek soru | 65–84 sn | ilk harf 1–5 sn, tamamı 18–45 sn |
| Çok hızlı model, tek soru | — | ilk harf 0,4–2 sn, tamamı 8–14 sn |

**Sohbet geçmişi**
- Her sohbet bu bilgisayarda kendiliğinden kaydedilir. Başlıktaki **geçmiş** düğmesiyle eski sohbetler listelenir.
- Sohbetlerde **arama** yapılabilir: başlıkta ve iletilerin içinde arar.
- Eski bir sohbeti açıp **kaldığınız yerden sürdürebilirsiniz**: Mol önceki konuşmayı hatırlar.
- Sohbet **dışa aktarılabilir** (.md ya da .txt), tek tek **silinebilir** ya da tümü temizlenebilir.
- **Yeni sohbet** düğmesiyle temiz bir sayfa açılır.

**Sohbet penceresinde yeni özellikler**
- **Yeniden yanıtla:** Son yanıtı beğenmezseniz Mol'e aynı soruyu yeniden yanıtlatın.
- **Son soruyu düzenle:** Son sorunuzu düzeltip yeniden gönderin.
- **Yanıt süresi:** Her yanıtın altında kaç saniyede yazıldığı görünür.

## MolView 0.30.1

**D:'ye kurulumda artık hiçbir şey C:'ye yazılmıyor**
- **Kurulum programı:** Önceden uygulama paketi önce Windows'un geçici klasörüne (C:) açılıp sonra D:'ye kopyalanıyordu. D:'ye kurulsa bile C:'de birkaç GB boş yer gerekiyordu. Artık paket doğrudan kurulum sürücüsünde açılıyor; geçici klasör (`MolView-kurulum-gecici`) kurulum bitince siliniyor.
- **Mol modelleri:** Modeller artık **her zaman** kurulum sürücüsündeki **MolView-modeller** klasörüne iniyor. C:'de daha önce inmiş bir model olsa bile yeni indirmeler C:'ye gitmiyor.
  - C:'deki eski modeller yeniden indirilmez: kullanılmaya devam eder ve arka planda yeni klasöre **taşınır**, C:'de yer açılır.
  - C:'deki yarım indirmeler silinir.

**Model klasörünü siz seçin**
- Mol penceresinde **Modelleri yönet** altında **Model klasörü** görünür. **Değiştir…** ile istediğiniz klasörü (başka bir sürücüyü de) seçebilirsiniz. **Varsayılan** ile kurulum sürücüsündeki klasöre dönebilirsiniz.
- Klasör değişince inmiş modeller yeni klasöre kendiliğinden taşınır.
- Kurulumdaki indirme penceresi, modellerin **nereye kaydedileceğini** gösterir.
- Yer yetmezse ileti, model klasörünü başka bir sürücüye alabileceğinizi de söyler.

Not: Tarayıcınız kurulum dosyasını (`MolView-Setup-….exe`) indirirken genellikle C:'deki **İndirilenler** klasörüne kaydeder. Bunu tarayıcının indirme ayarından değiştirebilirsiniz.

## MolView 0.30.0

**Mol modelleri kurulumla birlikte iniyor**
- Yeni kurulumda kurulum programı, **Hafif model** ve **Belge araması** modellerinin de indirilmesini önerir (yaklaşık 3,2 GB).
  - Evet derseniz küçük bir **"Mol yapay zekâ hazırlanıyor"** penceresi açılır; iki modelin ilerlemesi ve hızı görünür.
  - İndirme bitince kurulum tamamlanır ve Mol hemen kullanılabilir. Ayrıca bir şey indirmeniz gerekmez.
  - **Sonra indir** derseniz ya da bağlantı koparsa, MolView açıldığında indirme **arka planda, kaldığı yerden** kendiliğinden sürer.
- Güncellemelerde bu soru sorulmaz.

**İndirme artık donmuyor ve çok daha hızlı**
- Model dosyaları artık **4 bağlantıyla, parça parça** iniyor. Denemelerde hız yaklaşık 3 kat arttı.
- Bir bağlantı takılırsa yalnızca o parça yeniden istenir; diğerleri durmadan sürer.
- Kopuşlarda yarım dosya baştan doğrulanmaz; "Doğrulanıyor" aşamasında uzun beklemeler bitti.
- Bağlantı kaç kez koparsa kopsun indirme pes etmez. Yalnızca 5 dakika boyunca hiç veri gelmezse durur; yeniden **İndir** dendiğinde kaldığı yerden devam eder.
- Uygulama kapansa bile ilerleme saklanır; önceki sürümlerde yarım kalan indirmeler de kaldığı yerden sürer.
- **Disk dolarsa** indirme artık sonsuza dek takılı kalmaz. Hangi sürücüde ne kadar yer gerektiği yazılır. İndirme başlamadan önce de boş alan denetlenir.

**Modeller kurulu olduğu sürücüde**
- MolView D: gibi başka bir sürücüye kuruluysa modeller artık C:'ye değil, kurulum klasörünün yanındaki **MolView-modeller** klasörüne iner, örneğin `D:\MolView-modeller`.
- C:'de yarım kalmış model indirmeleri silinir ve yer geri kazanılır. C:'ye daha önce tamamen inmiş bir model varsa yerinde kalır.

### 0.29.2'deki yenilikler
## MolView 0.29.2

**Güncelleme: "yeterli alan yok" hatası düzeltildi**
- MolView D: gibi başka bir sürücüye kurulu olsa da güncelleme C:'yi kullanıyordu. İndirilen kurulum dosyası ve kurulum sırasında açılan geçici dosyalar C:'ye yazılıyordu. Bu yüzden C: doluysa, D:'de yer olsa bile "yeterli alan yok" hatası çıkıyordu.
- Artık güncelleme dosyaları **uygulamanın kurulu olduğu sürücüde** tutulur. Kurulum klasörünün yanında **MolView-guncelleme** klasörü açılır, örneğin `D:\MolView-guncelleme`. İndirme ve kurulumun geçici dosyaları buraya yazılır.
- C:'de daha önce yarım kalmış güncelleme indirmesi varsa silinir ve o yer geri kazanılır.
- **Boş alan denetimi:** İndirmeden önce sürücüdeki boş alan denetlenir. Yer yetmiyorsa hangi sürücüde ne kadar yer gerektiği açıkça yazılır. Dilerseniz yine de denenebilir.
- İndirme sırasında disk dolarsa artık sessizce durmaz; nedenini anlatan bir uyarı çıkar.
- **Not:** Bu düzeltme 0.29.2 kurulduktan sonraki güncellemelerde geçerlidir. 0.29.1'den 0.29.2'ye geçiş eski yöntemle C:'yi kullanır. C:'de yer yoksa 0.29.2 kurulum dosyasını sürümler sayfasından indirip çalıştırın. Kurulumda D:'deki mevcut klasörü seçin; projeleriniz ve ayarlarınız korunur.

### 0.29.1'deki yenilikler
## MolView 0.29.1

**Mol: model indirme hatası düzeltildi**
- İndirme sırasında görülen "İndirme başarısız: … reply was never sent" hatası giderildi. Sorun, bağlantı yarıda takıldığında (veri gelmeyi kesip açık kaldığında) indirmenin sonsuza dek beklemesiydi.
- **Takılma bekçisi:** 45 saniye boyunca veri gelmezse bağlantı kesilir.
- **Otomatik yeniden deneme:** Bağlantı koparsa ya da takılırsa indirme kendiliğinden ve **kaldığı yerden** sürer. En fazla 8 kez denenir, aralar giderek uzar. Bu sırada "Bağlantı koptu, kaldığı yerden yeniden deneniyor (1/8)…" yazısı görünür.
- **Durdur** düğmesi bağlantı takılıyken de hemen çalışır. Yarım dosya saklanır; yeniden **İndir** dendiğinde kaldığı yerden devam eder.
- İndirme artık arka planda yürür. Mol penceresini kapatıp açsanız da ilerleme kaybolmaz.

### 0.29.0'daki yenilikler
## MolView 0.29.0

**Mol: bilgisayarınızda, internetsiz çalışan yapay zekâ**
- Sağ alttaki logolu **Mol** düğmesine (ya da **Ctrl+J**) basın: sohbet penceresi sağdaki kutunun yerinde, kartlarla aynı boyut ve tarzda açılır. Kapattığınızda yapı bilgisi ve güvenlik kartları geri gelir.
- **Tamamen yerel:** Model bu bilgisayarda çalışır; sorularınız, raporlarınız ve belgeleriniz hiçbir yere gönderilmez. Ücretsizdir, hesap ya da abonelik gerekmez. Modeller açık lisanslıdır (Apache-2.0).
- **Üç seviye, otomatik öneri:** Mol bilgisayarınızın belleğine ve ekran kartına bakar ve uygun seviyeyi önerir.
  - **Hafif**: 2,6 GB, 8 GB bellekle çalışır.
  - **Dengeli**: 5,3 GB, 16 GB bellek önerilir.
  - **Güçlü**: 20,6 GB, 32 GB bellek ya da güçlü bir ekran kartı ister.
  - Ekran kartı varsa hızlandırma için kullanılır.
- **Bir kez indirin ya da dosyadan içe aktarın:** Model uygulama içinden indirilir. İndirme yarıda kalırsa kaldığı yerden sürer ve dosya doğrulanır. İnternet erişimi olmayan bilgisayarlarda model dosyası bilgi işlemden alınıp **Dosyadan içe aktar** ile kurulur; yalnızca desteklenen ve doğrulanan modeller kabul edilir.
- **Uygulama verisiyle yanıt verir:** Mol yanıtlarını uygulamanın kendi verisine dayandırır. Kullandığı her adım yanıtın üstünde küçük bir etiketle görünür. Erişebildiği veriler:
  - açık yapı (ad, formül, kütle, CAS)
  - kütüphanede molekül arama ve açma
  - özellik hesabı ve ADMET tahmini
  - **güvenlik ve mevzuat verisi** (H/P ifadeleri, işaretler)
  - karışım sınıflandırması
  - çözelti ve seyreltme hesapları
  - açık rapor
- **Rapor taslağı, onayınızla:** "Rapor için kısa bir güvenlik değerlendirmesi yaz" dediğinizde Mol bir **taslak kartı** gösterir. Taslak, siz **Rapora ekle** demeden rapora girmez. Her yanıtın altında **Kopyala** ve **Rapora ekle** düğmeleri vardır.
- **Çalışma alanında belge araması, kaynaklarıyla:** Mol projelerinizdeki rapor ve notlarda arar. Yanıtta kullandığı belgeleri numaralı **kaynaklar** olarak listeler; kaynağa tıklayınca proje açılır. İsteğe bağlı **belge araması** modeli (0,6 GB) kurulursa eş anlamlı ve farklı ifadeleri de bulur; kurulmazsa anahtar sözcük araması kullanılır.
- Sohbet penceresinde:
  - ortada karşılama ve öneri kartları
  - **Derin düşünme** seçeneği: karmaşık sorularda daha isabetli, ama daha yavaş
  - düşünce sürecini açıp okuyabilme
  - yanıtı **Durdur** ve **Yeni sohbet**
  - ayarlar: seviye, ekran kartı kullanımı, belleği boşaltma, belge dizinini yenileme
- Mol kapatıldıktan 10 dakika sonra model bellekten çıkar; bilgisayar yorulmaz. Model ayrı bir süreçte çalışır; belleği yetmezse ya da kapanırsa uygulama etkilenmez.

Mol hata yapabilir; kritik bilgileri kaynağından doğrulayın. Tehlike ve mevzuat sorularında yanıtı her zaman uygulamanın kayıtlarından verir ve bulamadığında bunu söyler.

### 0.28.0'daki yenilikler
## MolView 0.28.0

**Raporlar artık projenin altında: bir projede birden çok rapor ve şablon sayfaları galerisi**
- Çalışma Alanı'nda bir projede **Aç** dediğinizde proje açılır ve **Rapor** görünümünde projenin raporları ile **bütün şablonlar sayfa olarak** gösterilir. Şablon sayfaları açık yapının 3B görüntüsü, 2B formülü, özellikleri ve proje bilgileri (belge no, hazırlayan, tarih) ile **doldurulmuş hâlde** önizlenir.
- İstediğiniz sayfaya tıklayın: yeni rapor olarak açılır, ilk yönerge seçili gelir ve hemen yazmaya başlarsınız. **Kaydet** ile rapor **o projenin altına** kaydedilir.
- **Düzenle** projenin son raporunu doğrudan düzenleyicide açar. Kartlarda ve listede projenin kaç raporu olduğu (**"2 rapor"**) görünür; Excel doküman listesine rapor adları da yazılır.
- Galeride her rapor küçük sayfa önizlemesi, durum rozeti, revizyon ve tarihle bir kart olarak durur: **Düzenle · Çoğalt · Sil**.

**Word'e benzer ayrıntılı şerit araç çubuğu**
- **Dosya:** Kaydet, sürüm notuyla kaydet, kopya olarak kaydet, şablon olarak kaydet; PDF, Word ve web sayfası (.html) olarak dışa aktarma; belge özellikleri, sürüm geçmişi, otomatik kaydetme.
- **Giriş:** Yapıştır/kes/kopyala, **biçim boyacısı**; **yazı tipi ve boyutu**, yazıyı büyüt/küçült, **büyük/küçük harf** (cümle düzeni, küçük, BÜYÜK, Her Sözcük Büyük), kalın/italik/altı çizili/üstü çizili, alt ve üst simge, **metin vurgu rengi** ve **yazı rengi** (renk paletiyle); madde işaretli ve numaralı listeler, girinti azalt/artır, sola/ortaya/sağa yasla ve iki yana yasla, **satır aralığı**; Normal · Başlık 1–3 · Alıntı stilleri; **Bul ve değiştir**, tümünü seç, geri al/yinele.
- **Ekle:** Sayfa sonu, başlık bloğu, **içindekiler** (başlıklardan otomatik), **tablo ızgarası** (10 sütun × 8 satıra kadar), resim, yapı görüntüsü, özellik tablosu, proje bilgileri, güvenlik özeti, imza bloğu, tarih, saat, **simgeler** (±, °, µ, Å, ≤, ≥, →, α, β…), yatay çizgi.
- **Tablo:** Üste/alta satır, sola/sağa sütun ekleme; satır, sütun ya da tabloyu silme; hücre birleştirme ve bölme; başlık satırı; **hücre gölgelendirme**; kenarlıkları göster/gizle.
- **Düzen:** Dikey/yatay sayfa, dar/normal/geniş kenar boşluğu, sayfa sonu, satır aralığı. **Görünüm:** Yakınlaştırma (%50–200), sayfa genişliği, başlıklarla gezinme bölmesi, sözcük/karakter/sayfa istatistikleri.
- Resme tıklayınca **Resim** sekmesi açılır: genişlik (%25–100), büyüt/küçült, hizalama, silme.
- Klavye kısayolları: Ctrl+F bul, Ctrl+H değiştir, Ctrl+Enter sayfa sonu, Ctrl+] / Ctrl+[ yazı boyutu, Ctrl+E/R/J/L hizalama, tabloda Tab ile hücreler arası geçiş.

**Ayrıntılı kaydetme**
- **Kaydet (Ctrl+S):** Rapor projeyle birlikte çalışma alanına yazılır; proje henüz çalışma alanında değilse proje bilgileri penceresi açılır. Üst çubukta durum her an görünür: *Kaydedildi · 14:32*, *Kaydedilmemiş değişiklikler*, *Projeye kaydedilmedi*.
- **Sürüm geçmişi:** Her kayıtta değişen rapor için bir sürüm (tarih, kaydeden, revizyon ve isteğe bağlı **sürüm notu**) saklanır; son 15 sürüm önizlenebilir ve **geri yüklenebilir**. Geri yüklemeden önceki hâl de sürüm olarak korunur.
- **Belge özellikleri:** Rapor adı, durum (Taslak · İncelemede · Onaylandı · Arşiv), revizyon (**Yeni revizyon** ile bir artırma), hazırlayan, konu, anahtar sözcükler ve açıklama. Değişiklikler başlık bloğuna ve Word belgesinin özelliklerine yansır.
- **Kopya olarak kaydet** aynı projede yeni bir rapor oluşturur; **Şablon olarak kaydet** düzeni "Şablonlarım" altında saklar (yapı görüntüleri, şablondan rapor oluşturulurken açık yapıdan yeniden üretilir).
- **Otomatik kaydetme:** Kapalı ya da 1, 5, 10 dakikada bir (yazarken beklemez).
- **Proje klasörüne doğrudan kaydet:** PDF ya da Word belgesini, kaydetme penceresi açılmadan projenin çalışma alanındaki klasörüne yazar (var olan dosyanın üzerine yazmaz).

**Word ve PDF çıktısı**
- Word belgesine yazı tipi, boyut, renk, vurgu, üstü çizili, girinti, satır aralığı, alıntı, sayfa sonu, hücre rengi, kenarlıksız tablo, iç içe listeler, **yatay sayfa ve kenar boşlukları** ile belge özellikleri (başlık, konu, yazar, anahtar sözcükler, revizyon, durum) aktarılır. Altbilgide belge no ve revizyon yer alır.
- PDF seçilen sayfa yönü ve kenar boşluklarıyla, aynı altbilgiyle üretilir.

Revizyon/onay kilidi, etkinlik geçmişi, ekler ve dossier paketi (ZIP) sonraki sürümlerde gelecek.

### 0.27.0'daki yenilikler
## MolView 0.27.0

**Çalışma Alanı: şirket dosyalama düzenine uygun gerçek klasörler ve belge numarası**
- Projeler artık diskte **gerçek klasörlerde**, okunur adlarla durur: `Müşteri A/Aspirin/MV-2026-0001 Aspirin.molview`. Klasörler Windows Gezgini'nde aynen görünür; yedekleme, paylaşılan sürücü ve şirket arşivi düzeniyle uyumludur.
- **Belge numarası:** Her projeye otomatik ve benzersiz bir belge numarası verilir (varsayılan `MV-{YYYY}-{NNNN}`, sayaç her yıl baştan başlar). Desen **Ayarlar** bölümünden şirketinizin kodlamasına göre değiştirilebilir. Numara kartlarda, listede ve raporlarda görünür.
- **Klasör ağacı:** Sol tarafta iç içe klasörler; üstte yol çubuğu; seçili klasörün alt klasörleri kutucuk olarak. Yeni klasör, yeniden adlandırma, boş klasörü silme, Gezginde açma; projeleri ve klasörleri **sürükle-bırak** ya da **Taşı…** penceresiyle taşıma.
- **Hazır klasör şablonları:** Departmanlar (Ar-Ge, Kalite Kontrol, Mevzuat ve Uygunluk, Üretim, Arşiv) · Madde dossier'ı (KKDİK/REACH bölümleri) · Ar-Ge projesi · Müşteri · Kalite kontrol yılı (12 ay). Klasör adları arayüz diline göre Türkçe ya da İngilizce oluşturulur.
- **Kart ve Liste görünümü:** Liste görünümünde belge no, ad, madde/CAS, durum, sorumlu, klasör ve değişiklik tarihi sütunları; tercih hatırlanır.
- **Toplu işlemler:** Birden çok projeyi seçip tek seferde taşıyın, durumunu değiştirin ya da silin. Silinen projeler geri dönüşüm kutusuna gider.
- **Doküman ana listesi (Excel):** Çalışma alanındaki (ya da seçili klasördeki) tüm projelerin belge no, ad, madde, CAS, iç kod, durum, sorumlu, etiket, rapor ve tarih bilgileriyle tek tıkla Excel listesi.
- Gezginde yapılan taşıma, kopyalama ve yeniden adlandırmalar çalışma alanı açılınca otomatik uzlaştırılır; 0.26 düzenindeki projeler ilk açılışta okunur adlarla yeni düzene taşınır.

**Yeni: Rapor editörü — proje raporu ve çalışma notu**
3B sahnenin üstündeki görünüm düğmelerine **Rapor** eklendi. A4 sayfa üzerinde doğrudan yazıp düzenleyebileceğiniz bir rapor alanı açılır:
- **Hazır şablonlar:** Analiz raporu · Ar-Ge çalışma notu · Kalite kontrol raporu · Mevzuat değerlendirmesi — ya da boş sayfa. Başlık bloğu (şirket adı ve logosu, belge no, revizyon, tarih, durum, hazırlayan, proje), açık yapının **3B görüntüsü ve 2B formülü**, özellik tablosu ve imza bloğu kendiliğinden doldurulur.
- **Biçimlendirme:** Normal metin ve Başlık 1–3, kalın/italik/altı çizili, madde işaretli ve numaralı listeler, tablo (satır/sütun ekle-sil, hücreler arasında Tab ile gezinme), yatay çizgi, geri al/yinele, biçimi temizle.
- **Ekle:** Başlık bloğu, yapı görüntüsü, özellik tablosu, güvenlik özeti (GHS piktogramları, uyarı kelimesi, H/P ifadeleri, mevzuat durumu), dossier bilgileri, imza bloğu (Hazırlayan · Kontrol eden · Onaylayan) ve tarih.
- **PDF ve Word olarak kaydet:** PDF A4 düzeninde, altbilgide belge no ve revizyonla; Word (.docx) çıktısı başlık stilleri, tablolar, resimler, numaralı listeler ve "Sayfa X / Y" altbilgisiyle düzenlenebilir biçimde.
- Rapor **proje dosyasının içinde** saklanır (Ctrl+S ile birlikte kaydedilir); raporu olan projeler çalışma alanında **Rapor** rozetiyle görünür. Başka yerden yapıştırılan içerik güvenlik için temizlenir.
- **Ayarlar** bölümüne eklenen **Adınız soyadınız** alanı raporlarda "Hazırlayan" olarak kullanılır.

**Çalışma Alanı penceresi uygulama penceresine sığar**
- Çalışma Alanı artık ortada sabit boyutlu küçük bir kutu olarak değil, uygulama penceresini her kenardan küçük bir boşlukla dolduran geniş bir pencere olarak açılır; pencere büyütülüp küçültüldükçe onunla birlikte genişler. Geniş ekranlarda daha çok kart ve liste sütunu aynı anda görünür.

**Düzeltmeler**
- Ana pencere aşağı kaydırılınca sayfanın altında küçük bir Çalışma Alanı penceresi görünmesi düzeltildi: kapalı pencere artık yer kaplamaz ve ana pencere kaydırılamaz.
- Dar pencerelerde üstteki görünüm düğmeleri (3B · 2B formül · 3B + 2B · …) 3B araç çubuğunun ve 3B + 2B görünümündeki formül düğmelerinin (Açık formül, Tam açık…) üstüne biniyor, bunlara tıklanamıyordu. Yer yetmediğinde bu çubuklar artık kendiliğinden bir sıra aşağı iner; hiçbir düğme örtülmez.

Revizyon/onay kilidi, etkinlik geçmişi, ekler ve dossier paketi (ZIP) bir sonraki sürümde gelecek.

### 0.26.1'deki yenilikler
## MolView 0.26.1

**Kütüphane kutusu gizlenip açıldığında eski hâliyle geri gelir**
- Kütüphane gizlenip yeniden açıldığında kutu **bıraktığınız gibi** döner: liste aynı kaydırma konumunda, açtığınız bölümler açık, seçili sekme ve arama aynen yerinde. (Önceden yeniden açınca liste en başa dönüyordu.)
- Kutu, kapanırken ve açılırken **aynı şekilde** sola doğru yumuşakça kayar; 3B sahne de bu sırada kesintisiz genişler ve daralır. Hareket azaltma tercihi açıksa geçiş anında olur.
- Sekmeler ve **gizle** düğmesi kutunun üstüne sabitlendi: liste aşağı kaydırılmışken de kutu tek tıkla gizlenebilir.
- Geniş ekranda gizlenip pencere daraltıldığında kütüphane çekmecesi sorunsuz açılır.

### 0.26.0'daki yenilikler
## MolView 0.26.0

**Yeni: Çalışma Alanı — projeleriniz için profesyonel dosya ve dossier yönetimi**
Projeler artık tek tek dosya olarak dağılmak yerine, uygulamanın yönettiği aranabilir bir **çalışma alanında** toplanır. Üst çubuktaki **Çalışma Alanı** düğmesi ya da **Dosya › Çalışma alanı… (Ctrl+Shift+O)** ile açılır:

- **Proje kartları:** Her proje; molekülün küçük 3B önizlemesi, proje adı, madde adı ve CAS numarası, firma iç kodu, sorumlu kişi, son değişiklik tarihi ve etiketleriyle bir kart olarak görünür.
- **Dossier bilgileri:** Her projeye **madde adı, CAS numarası, firma iç kodu, sorumlu kişi, durum, etiketler ve açıklama** girilebilir. Bilgiler proje dosyasının içinde saklanır; proje başka bir bilgisayara taşınsa da kaybolmaz.
- **Durum takibi:** Taslak · İncelemede · Onaylandı · Arşiv — kartlarda renkli rozetle gösterilir.
- **Arama, sıralama, süzme:** Ad, madde, CAS, iç kod, sorumlu ve etiketlerde anında arama; değişiklik tarihine, ada veya duruma göre sıralama; duruma göre süzme.
- **Kart eylemleri:** Aç · Düzenle · Kopyala · Dışa aktar (.molview) · Klasörde göster · Sil (kart içinde onaylı).
- **Yeni proje ve içe aktarma:** Açık yapıyı tek tıkla çalışma alanına kaydedin ya da mevcut `.molview` dosyalarını toplu olarak içe aktarın.
- **Ctrl+S akıllı kaydeder:** Çalışma alanından açılan bir proje Ctrl+S ile doğrudan yerine kaydedilir (dosya penceresi açılmaz), önizlemesi de güncellenir. "Farklı kaydet" her zamanki gibi istediğiniz konuma kaydeder.
- **Çalışma klasörü:** Varsayılan olarak uygulama verisinde tutulur; **Ayarlar** bölümünden konumu değiştirilebilir (ör. yedeklenen ya da paylaşılan bir klasör) ve klasör doğrudan açılabilir. Projeler klasörde sıradan `.molview` dosyalarıdır; klasöre dışarıdan eklenen ya da silinen dosyalar otomatik olarak uzlaştırılır.
- **Açılışta:** Çalışma alanında proje varsa uygulama açılırken yönetici gösterilir (Ayarlar'dan kapatılabilir).

Çalışma alanı masaüstü uygulamasına özeldir ve tümüyle çevrimdışı çalışır. Eski proje dosyaları sorunsuz açılmaya devam eder.

**Arayüz: kütüphane gizleme düğmesi kütüphane kutusunda**
Kütüphaneyi gizleme düğmesi üst çubuktan kaldırılıp kütüphane kutusunun içine, sekmelerin yanına taşındı. Kütüphane gizliyken 3B sahnenin sol üstünde küçük bir **Kütüphaneyi göster** düğmesi belirir (dar ekranlarda kütüphane çekmecesi de bu düğmeyle açılır). **Ctrl+L** kısayolu aynen çalışır.

### 0.25.0'teki yenilikler
## MolView 0.25.0

**Yeni: açılış ekranı**
Uygulama açılırken, ana pencere hazırlanana dek sade bir açılış ekranı görünür:

- Ortada, yan yana ve küçük biçimde **logo ve MolView yazısı**; renksiz (nötr) ve profesyonel bir görünüm.
- Yüzen, yuvarlak köşeli kart; arka planda çok hafif bir doku. Alt yazı yoktur.
- Ana pencere hazır olduğunda kendiliğinden kapanır.

Yalnızca görünüm değişikliğidir; kimya, kütüphane ve veriler aynıdır.

### 0.24.0'teki yenilikler
## MolView 0.24.0

**İlaç ve medikal kütüphane genişledi — klinik/onaylı ilaçlar ve biyoaktif bileşikler eklendi**
İlaçlar bölümüne, açık biyoaktivite verisinden derlenen ve kütüphanede daha önce bulunmayan **8.130 yeni bileşik** katıldı:

- **Klinik ve onaylı ilaçlar:** Klinik geliştirme aşamasındaki veya onaylanmış **3.515** ilaç.
- **Biyoaktif araştırma bileşikleri:** İlaç hedeflerine karşı ölçülmüş etkinliği olan **4.615** adlandırılmış bileşik.
- Tümü **adlarıyla aranabilir, 3B görüntülenebilir** ve tahmini zararlılık/ADMET ile çözümlenebilir; **yapı araması** (benzerlik ve alt yapı) bu bileşikleri de kapsar.
- Yalnızca kütüphanede **olmayan** bileşikler eklendi (zaten mevcut ~31 bin yapı tekrar katılmadı), bu yüzden kurulum boyutu neredeyse değişmedi.

Kaynak ve atıf bilgisi Ayarlar › Lisanslar ekranındadır. Kütüphane tümüyle çevrimdışı çalışmaya devam eder.

### 0.23.0'teki yenilikler
## MolView 0.23.0

**Arayüz tasarımı: kütüphane, 3B sahne ve bilgi panelleri artık ayrı, yuvarlak köşeli yüzen kutular**
Pencerenin üç ana bölümü birbirine yapışık görünmek yerine, sakin bir zemin üzerinde köşeleri yuvarlatılmış, aralarında eşit boşluk bırakılan ayrı kutular olarak yeniden düzenlendi:

- **Ayrı, yuvarlak kutular:** Soldaki **kütüphane** ve ortadaki **3B sahne** birer yüzen kutu; sağdaki bilgi/özellik/analiz kartları da birbirinden ayrı yuvarlak kutular olarak görünür. Aralarındaki boşluk ve köşe yarıçapı tüm bölümlerde tutarlıdır.
- **Her boyutta düzgün yerleşim:** Geniş ekran, dar ekran (kütüphane kenar çekmecesine dönüşür) ve telefon (tek sütun, alt alta) düzenlerinde kutuların yerleşimi gözden geçirildi; **çakışma yok**, kenar boşlukları (telefonun güvenli alan/çentik boşlukları dâhil) her yerde korunur.
- **Kütüphane gizliyken (Ctrl+L)** ve kenar çekmecesi açıkken sahne, soldan tam kenar boşluğuyla hizalanır.

Yalnızca görünüm/yerleşim değişikliğidir; kimya, kütüphane ve veri aynıdır, kurulum boyutu değişmez.

### 0.22.0'deki yenilikler
## MolView 0.22.0

**Yeni: Tahmini zararlılık ve ADMET (in silico) — deneysel veri olmadan da ön değerlendirme**
Bir madde için resmî listelerde kayıt bulunmasa bile, açık yapıdan **cihazda, çevrimdışı** çalışan, yayınlanmış ve şeffaf yöntemlerle bir ön zararlılık/ADMET tahmini üretilir. Veri cihazdan çıkmaz. Güvenlik kartının altında yeni **"Tahmini zararlılık ve ADMET (in silico)"** bölümü, küçük bir molekül açıldığında (SMILES'i varsa) görünür:

- **Sucul toksisite (tahmini):** Nötr-organik temel narkoz denklemiyle (EPA ECOSAR yaklaşımı) balık 96 saatlik LC50 kestirimi ve buna karşılık gelen GHS/SEA **sucul akut 1/2/3** kategorisi. Uygulanabilirlik alanı dışındaki yapılarda (logKow > 5) sayı verilmez. Bu **temel (minimum) toksisitedir**; reaktif maddeler daha toksik olabilir.
- **Biyobirikim (PBT ön-eleme):** logKow ≥ 4,5 için "olası biyobirikimli" bayrağı.
- **Genotoksisite yapısal uyarıları:** Benigni-Bossa / ISS yöntemine dayanan doğrulanmış yapısal uyarı seti (aromatik nitro/amin, epoksit, Michael alıcısı, N-nitroso, hardal, açil/alkil halojenür, hidrazin, izosiyanat…), her biri kısa mekanizma açıklamasıyla.
- **ADMET / fizikokimyasal:** Bağırsak emilimi (Egan), kan-beyin bariyeri sezgiseli, Lipinski/Veber uygunluğu ve sudaki çözünürlük (logS, ESOL).
- **Toplu analiz tablosu:** Üç yeni sütun — sucul akut (tahmini), biyobirikim (tahmini), genotoks uyarı sayısı (tahmini) — ile yüzlerce molekül birlikte taranabilir.

Tüm çıktılar **in silico tahmindir, tavsiye niteliğindedir**; uygulanabilirlik alanı sınırlıdır ve yetkili kişi deneysel veri ve güncel resmî listelerle doğrulamalıdır. Mevzuat beyanı için tek başına kullanılamaz. Yeni veri paketi yoktur; kurulum boyutu değişmez.

### 0.21.0'deki yenilikler
## MolView 0.21.0

**Açılış belirgin biçimde hızlandı — genişletilmiş kütüphane çok daha çabuk hazır**
Her açılışta 3 milyonluk genişletilmiş kütüphanenin "yükleniyor / hazırlanıyor" beklemesi kısaltıldı:

- **Yükleme hemen başlıyor:** Önceki sürümlerde genişletilmiş kütüphanenin yüklenmesi açılıştan 1,5 sn sonra başlıyordu; artık ilk çizimden hemen sonra başlar.
- **Türkçe arayüzde yalnızca gereken veri açılır:** Dizinin İngilizce ad bölümü (yaklaşık dörtte biri) açılışta ertelenip arka planda, uygulamayı bekletmeden yüklenir. Böylece açılışta okunan/açılan veri ~832 MB'den ~617 MB'ye iner ve kütüphane gözle görülür biçimde daha çabuk hazır olur. (İngilizce arayüzde İngilizce veri yine açılışta yüklenir.)
- **Arama açılışta çalışır:** Türkçe çekirdek hazır olur olmaz gezinme, molekül açma, Türkçe adla arama ve **içinde-geçen (alt dizge) aramada İngilizce adlar da** çalışır; yalnızca İngilizce adın tam/baştan eşleşmesi ve listede İngilizce görünen ad, ek birkaç saniye içinde arka planda tamamlanır. Hazır olunca arama kendiliğinden İngilizceyi de kapsar.

Kütüphane tümüyle çevrimdışı çalışmaya devam eder ve kurulum boyutu değişmez; bu sürüm yalnızca açılış/erişim hızını artırır.

### 0.20.1'deki yenilikler
## MolView 0.20.1

**Otomatik güncellemede düzeltmeler ve indirme ilerlemesi**
Güncelleme akışı elden geçirildi; büyük sürümlerde (bu sürümde paketlenen ~400 MB veri gibi) yaşanan takılma ve geri bildirim eksiklikleri giderildi:

- **İndirme ilerlemesi görünüyor:** Güncelleme inerken yüzde olarak ilerleme gösterilir ("Güncelleme indiriliyor: %…"); denetlerken "Güncelleme denetleniyor…", bitince "indirildi; yeniden başlatınca kurulacak" bilgisi verilir. Artık 750 MB'lık bir indirmede ekranda hiçbir şey olmuyormuş gibi görünmez.
- **"Güncellemeleri denetle…" artık her zaman yanıt veriyor:** Zaten güncel olduğunuzda "MolView güncel", hata olduğunda "güncelleme denetlenemedi" penceresi gösterilir. (Önceki sürümlerde elle denetlemede bu pencereler bazen hiç çıkmıyordu; düğme tıklanınca hiçbir şey olmuyormuş gibi görünüyordu.)
- **Daha güvenilir indirme:** Büyük veri değiştiğinde çok sayıda küçük istekle yapılan parçalı (differential) indirme çok yavaşlayıp takılabiliyordu; tek parça tam indirmeye geçildi.

Not: Uygulama hâlâ imzasız olduğundan ilk kurulumda Windows SmartScreen uyarısı çıkabilir ("Ek bilgi › Yine de çalıştır"). Bu sürüm 0.20.0 ile aynı kimya/kütüphane özelliklerini taşır; yalnızca güncelleme deneyimini düzeltir.

### 0.20.0'daki yenilikler
## MolView 0.20.0

**Yapı araması (alt yapı + benzerlik) genişletilmiş kütüphanede artık hazır gelir**
Genişletilmiş kütüphanede (3.084.740 molekül) yapı araması, her açılışta 3 milyon molekülün SMILES'ini sıfırdan RDKit ile ayrıştırıp arama dizini kuruyordu; bu işlem dakikalarca sürüyordu. Bu ağır hesap artık **derleme zamanında bir kez** yapılıp uygulamayla birlikte **önceden hesaplanmış yapı parmak izleri** olarak geliyor:

- **Benzerlik anında:** Molekül benzerliği (Tanimoto) için gereken parmak izleri hazır gelir; genişletilmiş kütüphanede benzer molekül araması, kurulum beklemeden başlar.
- **Alt yapı araması saniyeler içinde hazır:** Alt yapı/SMARTS araması için RDKit arama dizini, önceden hesaplanmış desen parmak izlerinden **saniyeler içinde** yeniden kurulur (önceki dakikalarca süren sıfırdan kurulum yerine). Kurulurken bile hazır olan kısımda arama yapılabilir; tamamlanınca 3 milyon molekülün tamamını kapsar.
- **Tam ve hızlı sonuçlar:** Alt yapı sorguları (çizilen yapı ya da SMARTS) RDKit'in kendi arama motoruyla tam ve eksiksiz çalışır; ilk sonuçlar milisaniyeler içinde gelir.
- **Tümüyle çevrimdışı, uygulamayla yüklü:** Parmak izleri internetten indirilmeden kurulumun içinde gelir; veri değişmez. Parmak izleri (3 milyon molekül için desen + Morgan) uygulamayla paketlendiği için kurulum dosyası yaklaşık 400 MB büyür; "her şey hazır gelsin" tercihinin karşılığıdır.

### 0.19.0'teki yenilikler
## MolView 0.19.0

**3 milyon moleküllük kütüphanede arama artık anında — önceden hazırlanmış dizin**
Genişletilmiş kütüphane (3.084.740 molekül) her açılışta yeniden ayrıştırılıp normalleştiriliyordu; bu hem yavaştı hem de belleği çok kullanıyordu. Bu iş artık **derleme zamanında bir kez** yapılıp uygulamayla birlikte **önceden hesaplanmış ikili arama dizini** olarak geliyor:

- **Anında arama:** Kütüphane açıldığında ada göre arama için dizin kurmaya gerek yok; hazır gelir. Ön ek (baştan) eşleşmesi ikili aramayla neredeyse anında bulunur; alt dizge (içinde geçen) araması tüm kütüphanede hızlıdır. Türkçe ve İngilizce adların ikisi de aranır.
- **Daha hızlı açılış, daha az bellek:** Açılışta artık 3 milyon ad tek tek ayrıştırılıp normalleştirilmiyor; yalnızca hazır dizin okunuyor. Tam aranabilir duruma geçiş belirgin biçimde kısaldı ve bellek kullanımı düştü; açılış sırasında arayüz donmuyor.
- **Tümüyle çevrimdışı, uygulamayla yüklü:** Tüm moleküller internetten indirilmeden, kurulumun içinde gelir. Bu sürüm veriyi değiştirmez; yalnızca yükleme ve arama hızını artırır. (Dizin, uygulamayla birlikte paketlendiği için kurulum boyutu bir miktar büyür.)

### 0.18.4'teki yenilikler
## MolView 0.18.4

**3 milyon moleküllük kütüphane artık açılışta anında hazır**
Genişletilmiş kütüphane (3 milyondan fazla molekül) yüklenirken uygulama uzun süre bekletiyordu. Yükleme yeniden düzenlendi:

- **Anında gezinme:** Kütüphane adları ve yapıları okunur okunmaz liste gezilebilir, molekül açılabilir; ada göre arama için gereken dizin artık açılışı bekletmeden **arka planda** kurulur. Kütüphane sayacı, dizin kurulurken kısa bir "arama dizini %…" bilgisi gösterir ve biter bitmez kaybolur. Dizin dolana kadar yapılan arama o ana kadar hazırlanan kısımda çalışır, dizin tamamlandığında tüm kütüphaneyi kapsar.
- **Daha hızlı ad normalleştirme:** Adların aranabilir biçime çevrilmesi, yalnızca ASCII karakter içeren adlar (kütüphanenin büyük çoğunluğu) için hızlı bir yola alındı; Türkçe/aksanlı adlarda sonuç birebir aynı kalır. Bu sayede dizin kurulumu belirgin biçimde kısaldı.

Kütüphane tümüyle çevrimdışı çalışmaya devam eder; bu değişiklik yalnızca yükleme/erişim hızını artırır, veriyi değiştirmez.

### 0.18.3'teki yenilikler
## MolView 0.18.3

**SEA etiketinde madde yapısı**
Tek madde için hazırlanan yazdırılabilir SEA etiketinde, sağ üstteki boş alana maddenin **2 boyutlu (çizgi-bağ) yapısı** yerleştirildi. Ürün adı, piktogramlar ve uyarı kelimesi solda; molekül yapısı sağ üstte çerçeveli bir kutuda görünür. Karışım etiketinde tek bir yapı olmadığından bu alan yer kaplamaz.

### 0.18.2'deki yenilikler
## MolView 0.18.2

**Rapor ve etiket şablonlarında görsel düzeltmeleri**
Dışa aktarılan belgelerde görseller düzgün görünmüyordu; şablon düzeni elden geçirildi:

- **GHS piktogramları artık PDF'lerde görünüyor:** Madde uygunluk raporu ve SEA etiketi PDF'leri geçici bir dizinde üretildiğinden, piktogramların göreli dosya yolları çözülemiyor ve boş kutular olarak çıkıyordu. Piktogramlar artık belgeye doğrudan gömülüyor (veri-URI), böylece her ortamda eksiksiz görünüyor.
- **Molekül yapısı şablona taşmıyor:** Uygunluk raporunda çizgi-bağ yapısı, metnin üstüne taşabilen "kayan" yerleşimden çıkarılıp madde kimliği tablosunun yanında sabit bir kutuya alındı; bölümler artık birbirine girmiyor.
- **3B görüntü güvenilir biçimde basılıyor:** Bazı ekran kartlarında rapordaki 3B görüntü boş çıkabiliyordu; görüntü tamponu korunarak bu giderildi. 3B görüntü artık çerçeveli, ortalanmış bir kutuda, sayfa taşması olmadan yer alıyor.
- **Kurumsal başlık:** Molekül raporu da diğer belgeler gibi şirket logosu/adıyla başlıyor (Ayarlar › Şirket bilgileri).

### 0.18.1'deki yenilikler
## MolView 0.18.1

**Karışım için tam 16 bölüm güvenlik bilgi formu (GBF) + yazdırılabilir SEA etiketi**
Karışım sınıflandırma aracı, KKDİK kapsamında bir karışımı piyasaya sunarken gereken iki belgeyi doğrudan üretecek biçimde tamamlandı:

- **16 bölümlü karışım GBF taslağı:** "Karışım sınıflandırması" penceresine, hesaplanan sınıfı temel alan tam 16 bölümlü bir güvenlik bilgi formu taslağı (PDF / Word .docx) eklendi. 3. bölüm karışımın bileşenlerini ve kütlece yüzdelerini listeler; 2., 11. ve 12. bölümler hesaplanan zararlılık (H) ve önlem (P) ifadeleriyle, piktogram ve sinyal kelimesiyle doldurulur; kalan bölümler KKDİK/SEA düzenine uygun, yetkili kişinin tamamlayacağı taslak metinle hazırlanır.
- **Yazdırılabilir SEA etiketi (PDF):** Hem tek madde (Güvenlik ve mevzuat kartı › "Etiket") hem de karışım için SEA/CLP uyumlu, yazdırılabilir bir etiket üretilir: ürün adı, GHS piktogramları, sinyal kelimesi, H ve P ifadeleri ve Ayarlar'daki tedarikçi bilgileri tek bir A4 etikette toplanır.

Not: Üretilen GBF ve etiket taslaktır, hesaplama yöntemine dayanır ve bağlayıcı değildir; yetkili kişi tarafından güvenlik bilgi formu ve güncel resmî listelerle doğrulanıp tamamlanmalıdır.

### 0.18.0'daki yenilikler
## MolView 0.18.0

**Karışım (formülasyon) tehlike sınıflandırması — SEA/CLP**
Tek madde değil, bir karışımın tehlike sınıfını bileşenlerinden hesaplayan profesyonel bir araç eklendi (Güvenlik ve mevzuat kartı › "Karışım sınıflandırması"). KKDİK kapsamında güvenlik bilgi formu ve etiket hazırlayan kullanıcılar için:

- **Bileşen girişi:** Formülasyon bileşenleri kütüphaneden (ad / bileşik no / SMILES) seçilip tehlike verisi otomatik çekilir ya da elle (ad + yüzde + H kodları) girilir. Yüzdeler değiştikçe sonuç anında güncellenir.
- **SEA/CLP hesaplama yöntemi:** Akut toksisite ATE toplanabilirliği (100/ATEkar = Σ Ci/ATEi); cilt/göz aşınma-tahrişi ağırlıklı toplama; KMÜT, BHOT (tek/tekrarlı), duyarlılaştırıcılar için genel konsantrasyon sınırları; aspirasyon; sucul çevre için M-katsayılı toplama.
- **Sonuç:** Karışımın GHS piktogramları (önceliklendirilmiş), sinyal kelimesi (Tehlike/Uyarı), tehlike sınıfları, zararlılık (H) ve önerilen önlem (P) ifadeleri; veri eksikliği/varsayım notlarıyla birlikte.

Not: Sonuç hesaplama yöntemine dayalıdır ve bilgi amaçlıdır; bağlayıcı sınıflandırma güvenlik bilgi formu ve güncel resmî listelerle doğrulanmalıdır. Fiziksel tehlikeler (alevlenirlik vb.) ayrıca değerlendirilmelidir.

### 0.17.3'teki yenilikler
## MolView 0.17.3

**Analitik: profesyonel, etkileşimli kütle spektrumu grafiği**
Analitik kartındaki izotop deseni grafiği yeniden tasarlandı; artık gerçek bir kütle spektrumu gibi okunuyor:

- **Etiketli eksenler ve izotop zarfı:** Yatayda m/z, dikeyde bağıl bolluk (%0–100) eksenleri çizilir; molekülün doğal izotop bollukları (M, M+1, M+2…) gerçek oranlarıyla çubuklar hâlinde gösterilir. Baz pik ve moleküler iyon ayrıca işaretlenir.
- **İyon/addükt seçici:** Ana grafik molekülün izotop desenini ([M]⁺•) gösterir; açılır listeden iyon türü seçilerek ([M+H]⁺, [M+Na]⁺, [M+K]⁺, [M+NH₄]⁺, [M+2H]²⁺, [M–H]⁻, [M+Cl]⁻) o addüktün izotop zarfı doğru m/z konumunda görüntülenir. Çok yüklü iyonlarda (ör. [M+2H]²⁺) izotop aralığının daralması doğru biçimde yansır.
- **Pik seçimi ve detay:** Grafikteki bir pike gelince ya da tıklayınca m/z, bağıl bolluk ve pik ataması (moleküler/monoizotopik pik, M+1…) altta gösterilir. Tüm addükt iyonlarının tam m/z değerleri ayrıca "Addükt iyonları (m/z)" tablosunda listelenir.

Not: Değerler tek izotoplu (monoizotopik) kütleye göre hesaplanır; parçalanma (fragmentasyon) desenleri güvenilir biçimde kestirilemediğinden gösterilmez.

### 0.17.2'deki yenilikler
## MolView 0.17.2

**Küçük düzeltmeler ve İngilizce arayüzün tamamlanması**
- **İngilizce arayüz:** İngilizce dil seçiliyken Türkçe kalan metinler çevrildi — araç ipuçları (ör. "Hesaplayıcı", "Molekülün ekran görüntüsü", dosya açma ve kenetlenme düğmeleri), güvenlik/depolama ve kütle spektrumu bilgi notları, toplu analiz ve GBF taslağı açıklamaları, dil seçimindeki "Türkçe" etiketi ve birkaç giriş yer tutucusu. Böylece İngilizce arayüzde Türkçe metin kalmıyor.
- **Kristal birim hücre:** Deneysel kristal yapılarda hücre içeriği üretilirken, hücre sınırındaki (≈0 / ≈1 kesirsel koordinat) atomların tekilleştirilmesi sağlamlaştırıldı; sınır atomları tutarlı biçimde tamamlanıp çakışan kopyalar önleniyor.

Not: Bu sürüm 0.17.1 ile aynı özellikleri taşır; yalnızca arayüz çevirilerini tamamlar ve kristal gösterimini biraz daha sağlamlaştırır.

### 0.17.1'deki yenilikler
## MolView 0.17.1

**Gerçek kristal yapılar: çevrimdışı paket + doğru birim hücre gösterimi**
Bir önceki sürümle gelen "Gerçek kristal yapısı" özelliği belirgin biçimde güçlendirildi:

- **Çevrimdışı kristal paketi:** En yaygın anorganik tuz, oksit ve minerallerin (kaya tuzu, florit, korundum, kuvars, rutil, pirit, kalsit, galen… ~30 yapı) deneysel kristal yapıları artık uygulamayla birlikte geliyor; bu bileşikler için **internet olmadan** gerçek kristal yapı açılır.
- **Doğru birim hücre:** Kristal dosyalarında genelde yalnızca asimetrik birim + simetri işlemleri bulunur. Artık simetri işlemleri uygulanıp birim hücre içeriği eksiksiz üretiliyor (yinelenen konumlar ayıklanır, hücre sınırları tamamlanır). Böylece yapı tek tek atomlar yerine **tam birim hücre** ve doğru koordinasyon poliedrleriyle görünüyor.
- **Daha dayanıklı çevrimiçi erişim:** Birincil veritabanı yanıt vermezse kamu malı aynalar üzerinden deneysel yapı getirilmeye çalışılır.
- Paketteki yapılar, aynı formülün farklı biçimleri arasından tanınan/ortam fazı yeğlenerek seçildi (ör. TiO₂ için rutil, FeS₂ için ortam-basınç piriti). Patlayıcı/kimyasal silah yapıları paketin dışındadır.

Not: Kristal veritabanı kayıtları kamu malıdır (atıf: Yardım › Lisanslar).

### 0.17.0'daki yenilikler
## MolView 0.17.0

**Yeni: Gerçek (deneysel) kristal yapılar**
Anorganik tuz, oksit, mineral ve metal kompleksleri için, hesaplanarak üretilen yaklaşık 3B geometri yerine **deneysel kristal yapıyı** getirebilirsiniz. Böyle bir yapı açıkken bilgi kartında **"Gerçek kristal yapısı"** düğmesi çıkar:

- Düğmeye basınca bileşiğin kimyasal formülüne göre, kamu malı bir kristal yapı veritabanından deneysel yapı (CIF) çevrimiçi bulunur ve 3B görüntüleyiciye yüklenir.
- Birim hücre içeriği, mineral/ad, kimyasal formül, uzay grubu ve hücre boyutları gösterilir; metal–anyon koordinasyon (iyonik) bağları çizilir.
- Kristal yapıların koordinatları deneyseldir; bu yapılarda otomatik "iyon toplama" uygulanmaz (gerçek hücre korunur).

Not: Bu özellik internet bağlantısı gerektirir; bağlantı yoksa ya da bileşiğin formülü için kayıt bulunamazsa anlaşılır bir uyarı verir. Kristal veritabanı kayıtları kamu malıdır (atıf: Yardım › Lisanslar).

### 0.16.1'deki yenilikler
## MolView 0.16.1

**Kod imzalama altyapısı (hazırlık)**
Bu sürüm uygulamanın işleyişini değiştirmez; 0.16.0 ile aynı özellikleri taşır. Arka planda, Windows kurulum ve çalıştırılabilir dosyalarının **dijital imzalanması** için derleme hattı hazırlandı:

- Derleme, bir kod imzalama sertifikası tanımlıysa kurulumu/çalıştırılabilirleri kendiliğinden imzalar; tanımlı değilse eskisi gibi imzasız üretir.
- İmzalama, indirme sırasında görülen Windows SmartScreen / "bilinmeyen yayımcı" uyarılarını azaltır.
- Sertifika edinme, bulut imzalama seçenekleri ve kurulum adımları depoda belgelendi (`build/IMZALAMA.md`).

Not: Uygulama **geçerli bir sertifika sağlanana kadar hâlâ imzasızdır**; SmartScreen uyarısı sürebilir ("Ek bilgi › Yine de çalıştır").

### 0.16.0'daki yenilikler
## MolView 0.16.0

**Yeni: Yarı-ampirik kuantum hesap (geometri iyileştirme + elektronik özellikler)**
Küçük moleküller için artık kuvvet alanının ötesinde gerçek bir kuantum kimya hesabı yapılabiliyor. Bilgi kartındaki **"Geometriyi iyileştir"** düğmesi:

- **Geometri iyileştirme (GFN2):** 3B yapı yarı-ampirik yöntemle optimize edilir ve görüntüleyiciye yüklenir — kuvvet alanıyla üretilen yapıdan daha gerçekçi bağ uzunlukları ve açıları.
- **Elektronik özellikler:** toplam enerji (Eₕ), HOMO ve LUMO enerjileri (eV), HOMO–LUMO aralığı (eV) ve dipol momenti (D).
- **Kısmi yük renklendirme:** Mulliken kısmi yüklerine göre atomları kırmızı (−) → mavi (+) rampasıyla renklendirme seçeneği.
- Hesap bilgisayarda, internetsiz çalışır ve en çok 300 atomluk yapılar içindir. Sonuçlar tahminidir; kritik çalışmalarda üst düzey yöntemlerle doğrulanmalıdır.

Bu özellik yalnızca masaüstü **Windows** (ve Linux) sürümünde bulunur. Hesap motorunun paketlenmesiyle kurulum boyutu bir miktar büyümüştür.

### 0.15.1'deki yenilikler
## MolView 0.15.1

**Anorganik yapılar 3B'de artık gerçekten bütünleşiyor (düzeltme)**
- Tuz ve komplekslerin (ör. bakır sülfat, sodyum klorür, potasyum permanganat) 3B gösterimi düzeltildi. Bu yapıların 3B koordinatları kaynakta iyon/ligand parçaları birbirinden 10 Å'a varan uzaklıkta serpiştirilmiş geldiği için koordinasyon bağları çizilemiyor, yapı "kopuk ayrı moleküller" gibi görünüyordu. Artık merkez atom/iyon ile çevresindeki iyon ve ligandlar otomatik olarak iyonik/koordinasyon temas mesafesine toplanıyor ve aralarına kesikli bağ çiziliyor; yapı tek, bütünleşik bir birim olarak görünüyor.
- 2B açık formülde köşeli parantez `[ ]`, toplam yük ve iyonlar arası kesikli bağlar doğru çiziliyor (organik moleküller etkilenmez).

### 0.15.0'daki yenilikler
## MolView 0.15.0

**Anorganik yapılar ve arayüz iyileştirmeleri**
- **Anorganik / koordinasyon bileşikleri:** merkez metal ile ligand/iyonlar arasındaki etkileşim artık otomatik gösteriliyor. 3B'de tuz ve kompleksler eskisi gibi kopuk durmuyor; metal–donor/iyon arasına kesikli **koordinasyon/iyonik bağlar** çiziliyor. 2B formülde kompleks/iyonlar **köşeli parantez [ ]** içine alınıyor, toplam yük sağ üstte gösteriliyor ve koordinasyon bağları kesikli çiziliyor.
- Sol paneldeki **"Örnek kütüphanesi" başlığı "Moleküller"** oldu.
- **Kütüphane panelini gizleyip açan düğme** artık her ekranda üst çubukta (yalnızca dar ekranda değil).
- Bilgi kartındaki **"Hesaplanan özellikler"** bölümü artık her zaman açık.

İndirme: **MolView-Kurulum-0.15.0.exe** (önerilir, kendini günceller) ya da **MolView-Tasinabilir-0.15.0.exe**. Uygulama imzasız olduğu için Windows SmartScreen uyarı gösterebilir: "Ek bilgi › Yine de çalıştır".

### 0.14.0'daki yenilikler
## MolView 0.14.0

**Kütüphane 3 milyonu aştı + yeni Anorganik Kimya kategorisi**
- Genişletilmiş kütüphane **1,16 milyondan 3.084.740 moleküle** çıkarıldı (çekirdekle birlikte ~3,09 milyon yapı). Kaynak: bilimsel yayınlarda geçen (~2,6M) ve en çok patentli bileşikler.
- Yeni **Anorganik Kimya** kategorisi: metal bileşikleri, tuzlar ve kompleksler + ametal bileşikleri (oksitler, asitler, tuzlar) — toplam ~30 bin yapı. (Önceden karbonsuz bileşikler kütüphaneye hiç alınmıyordu.)
- Gıda kimyası, tarım ve çevre kimyası, ilaç ve diğer kategoriler de büyüdü.
- İçe aktarma hızlandırıldı; adıyla ve SMILES'la arama, yapı araması ve internetsiz 3B üretimi 3 milyonluk kütüphanede de çalışır. Bellek için genişletilmiş kütüphane Ayarlar'dan kapatılabilir.

İndirme: **MolView-Kurulum-0.14.0.exe** (önerilir, kendini günceller) ya da **MolView-Tasinabilir-0.14.0.exe**. Uygulama imzasız olduğu için Windows SmartScreen uyarı gösterebilir: "Ek bilgi › Yine de çalıştır".

### 0.13.1'deki yenilikler
## MolView 0.13.1

- **Düzeltme:** çok sayıda dönebilen bağı olan (dallı) ligandlarda kenetlenme, PDBQT burulma ağacındaki tutarsız dal numaraları yüzünden başarısız oluyordu; düzeltildi. Artık ilaç benzeri karmaşık moleküller (ör. proteaz inhibitörleri) de kenetlenebiliyor.
- **İyileştirme:** kenetlenme motoru artık birden çok çekirdeği kullanıyor (titizlik kopyaları paralel) — büyük/esnek ligandlarda belirgin hızlanma. Çalışma süresi göstergesi eklendi; çok esnek ligandlarda bilgilendirici uyarı.

### 0.13.0'daki yenilikler

**Yeni: Moleküler kenetlenme (docking)**
İlaç ve AR-GE araştırmaları için. Üst çubuktaki görünüm düğmelerinden **"Kenetlenme"** çalışma alanı:

- **Reseptör:** görüntüleyicide açık proteini kullanın ya da bir PDB dosyası açın. Su molekülleri ayıklanır, atomlar AutoDock türlerine eşlenir.
- **Ligand:** açık küçük molekülü kullanın ya da SMILES/ad girin. Ligandın 3B yapısı üretilir, dönebilen bağlardan burulma ağacı çıkarılır.
- **Arama kutusu:** merkez ve boyut elle girilebilir ya da tek düğmeyle reseptöre ortalanır; kutu 3B sahnede saydam olarak gösterilir.
- **Titizlik ayarı** (hızlıdan hassasa) ve ilerleme göstergesi.
- **Sonuç:** bağlanma enerjisine (kcal/mol) göre sıralı poz tablosu; poza tıklayınca 3B sahnede gösterilir. Pozu PDB/PDBQT olarak ya da bütün sonuçları şirket logolu **PDF rapor** olarak dışa aktarın.

Kenetlenme motoru (AutoDock Vina) bilgisayarda, internetsiz, çok iş parçacıklı WebAssembly ile çalışır. Sonuçlar tahminidir ve deneysel doğrulama gerektirir.

### Önceki sürümlerdeki başlıca yenilikler
- **0.12:** Analitik ve kalite kontrol — kütle spektrumu, izotop deseni, addükt tablosu, ppm hatası ve laboratuvar hesaplayıcıları (molarite, seyreltme, tampon, verim, saflık).
- **0.11:** Toplu molekül analizi tablosu — CSV/Excel/SDF içe aktarma, ilaç benzerliği (QED), PAINS/yapısal uyarılar, çözünürlük tahmini, süzme ve dışa aktarma.
- **0.10:** Kimyasal güvenlik ve mevzuat — GHS etiketi, Türkçe H/P ifadeleri, SVHC/kısıtlama rozetleri, taşıma bilgisi, depolama uyumluluğu, madde raporu ve GBF taslağı.

İndirme: **MolView-Kurulum-0.13.1.exe** (önerilir, kendini günceller) ya da **MolView-Tasinabilir-0.13.1.exe**. Uygulama imzasız olduğu için Windows SmartScreen uyarı gösterebilir: "Ek bilgi › Yine de çalıştır".
