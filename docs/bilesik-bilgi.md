# Bileşik kaydı: ilaç/tıbbi bilgiler ve ölçülmüş spektrumlar

Bu belge, bileşik veritabanındaki kayıt sayfasının **ilaç ve tıbbi bilgiler** ile **spektral bilgi**
bölümlerinin uygulamaya nasıl getirildiğini, nerede göründüğünü, nasıl saklandığını ve sınırlarını
anlatır.

> **Bilgi amaçlıdır, tıbbi tavsiye değildir.** Kart ve rapor, kamuya açık kayıtlardan derlenen
> bilgileri gösterir. Tanı ve tedavi kararları için hekime ve ürünün güncel bilgilerine
> başvurulmalıdır. Uygulama bu bilgileri yorumlamaz, öneriye çevirmez.

## Nerede görünür

| Yer | Ne gösterir |
|---|---|
| Bilgi paneli › **İlaç ve tıbbi bilgiler** | Özet rozetleri, kaynaktaki bütün alt başlıklar, kaynak satırları, tablo bölümlerinde kayıt sayıları |
| Bilgi paneli › **Ölçülmüş spektrumlar** | Aile rozetleri (¹H, ¹³C, 2B, kütle türleri, IR, Raman, UV…) ve kayıt sayıları |
| **Ölçülmüş spektrumlar penceresi** | Aile sekmeleri, kayıt listesi, uygulamanın kendi grafiği, kaynağın görseli, alanlar |
| Şerit › Uygulamalar › Kimya | "İlaç bilgileri" düğmesi |
| Şerit › Uygulamalar › Spektrum | "Ölçülmüş spektrumlar" düğmesi |
| Ayarlar › Alan | Önbellek boyutu ve "Temizle" |

Kart yalnız kayıt numarası olan küçük moleküllerde görünür (makromoleküllerde ve yalnız
kütüphanenin kendi numarasını taşıyan kayıtlarda gizlidir).

## Getirme

Bilgiler **istek üzerine** getirilir: kart ilk açıldığında "Getir" düğmesi durur. "Açılan her
bileşik için kendiliğinden getir" işaretlenirse sonraki bileşiklerde kendiliğinden getirilir; bu
seçim ayarlarda saklanır.

- İstek masaüstünde **ana süreçten** yapılır; sayfanın içerik güvenliği kurallarına takılmaz ve
  önbellek de orada tutulur. Tarayıcı ortamında (birim testleri) aynı arayüz doğrudan istekle çalışır.
- Yalnız ilgili bölüm istenir (başlık süzgeci), tam kayıt değil: ilaç bölümü birkaç on KB,
  spektral bölüm bileşiğe göre 20 KB – 1 MB. Tam kayıt 2,5 MB'a çıkabildiği için süzgeç şarttır.
- Zaman aşımı 20 s, en çok 24 MB JSON ve 8 MB görsel, istekler arasında en az 400 ms.
- Ağ hatasında önbellekteki kopya gösterilir ve kartta uyarı satırı çıkar.
- Ayarlarda **"Çevrimiçi kaynaklar"** kapalıyken hiç istek yapılmaz; yalnız önbellekten okunur ve
  kart bunu açıkça yazar.
- Kayıt numarası olmayan yapılar için numara InChIKey, SMILES ya da adla aranır.

## Önbellek

`userData/onbellek/bilgi/<bölüm>-<no>.json` ve `onbellek/gorsel/<özet><uzantı>`. Kurulum klasörüne
hiçbir şey yazılmaz. Yazma geçici dosya + yeniden adlandırma ile yapılır; bozuk dosya okunamazsa
sessizce yeniden indirilir. 30 günden eski kayıt tazelenir. Üst sınır varsayılan 250 MB
(`factsCacheMB` ayarı); aşılınca **en eski kullanılan** dosyalar silinir. "Temizle" yalnız önbelleği
siler, projelere dokunmaz.

## İlaç ve tıbbi bilgiler kartı

- **Özet rozetleri:** en ileri aşama, ilk onay, temin biçimi, uygulama yolu.
- **Alt başlıklar** kaynaktaki sırayla açılır kapanır kutularda: endikasyon, karaciğer etkileri,
  ilaç sınıfları, onaylı ilaç ve eşdeğerlik kayıtları, ürün bilgisi, klinik çalışmalar, denetime
  tabi madde bilgisi, tedavideki kullanımı, geliştirme özeti, uyarılar, bildirilen ölümcül doz,
  tolerans, biyobelirteçler, etki hedefleri, ilaç–ilaç ve ilaç–besin etkileşimleri, gebelik ve
  emzirme, dönüşümler…
- Uzun metinler üç satıra kırpılır, "devamı" açar. Her maddenin altında **kaynak satırı** vardır.
- Metin içindeki bileşik adları tıklanınca o bileşiği açar; dış bağlantılar tarayıcıda açılır.
- Başlıklar ve alan adları Türkçeye çevrilir; İngilizce arayüzde **kaynağın kendi yazımı** gösterilir.
- Düğmeler: "Yenile" (kaynaktan tazeler), "Rapora ekle" (bölüm + kaynakça + uyarı notu),
  "CSV kaydet" (bölüm, başlık, bilgi, kaynak sütunları).

### Tablo bölümlerinin sınırı

Kaynağın bazı bölümleri (klinik çalışma listeleri, ürün listeleri, etkileşim listeleri) satırları
ayrı bir tablo ucundan veriyordu; **o uç artık kapalı** (404 / robot doğrulaması). Bu yüzden bu
bölümlerde yalnız **kayıt sayısı** ve "kaydı aç" bağlantısı gösterilir. Satırlar uydurulmaz.

## Ölçülmüş spektrumlar

Aileler: ¹H, ¹³C, ¹⁵N, ¹⁹F, ³¹P NMR, 2B ¹H–¹H ve ¹H–¹³C, 1B/2B NMR katalogları, GC-MS, MS-MS,
LC-MS, MALDI, diğer kütle, UV, FTIR, ATR-IR, buhar fazı IR, IR katalogu, Raman, diğer.
Aile başına en çok 200 kayıt tutulur; kart ve pencere toplam sayıyı ayrıca yazar.

**Tepe listeleri** kaynaktaki altı ayrı yazımdan okunur: `3.41, 7.50` (kaymalar),
`33.57:680.00` (kayma:şiddet), `3.42:28.00:1.00` (2B F2:F1:şiddet), `194.0 1 | 109.0 0.99`
(kütle tepe listesi), görsel adresindeki `peaks=` listesi ve UV metnindeki `227 NM (LOG E= 4.3)`.
Şiddet yoksa 1,0 sayılır; en yüksek tepe 100'e ölçeklenir, ham değer de saklanır.

Pencerede:
1. **Kendi grafiğimiz** — tepe listesi varsa çizgi spektrumu (NMR'de eksen ters), isteğe bağlı
   genişletilmiş eğri (Lorentz, ayarlanabilir genişlik), 2B kayıtlarda F2–F1 dağılımı. Grafik
   menüsü (yakınlaştırma, biçim, dışa aktarma) uygulamanın öbür grafikleriyle aynıdır.
2. **Kaynağın görseli** — tıklayınca büyür; altında kaynağın telif satırı ve kaydı açan bağlantı.
3. **Alanlar** — frekans, çözücü, cihaz türü, teknik, çarpışma enerjisi, öncül m/z, kayıt numarası…

Eylemler: "Kestirilenle karşılaştır" (¹H/¹³C: yapıdan kestirilen kaymalarla puan, grafikte ayna
seri), "Ham spektrum penceresine" (ölçülen kaymaları doğrulama sekmesine taşır), "Görseli kaydet",
"Tepe listesi CSV", "Rapora ekle".

## Telif ve lisans

Spektrum görselleri başka kurumların telifindedir (IR/NMR küçük görsellerinde yayıncı telifi,
kütle kayıtlarında CC-BY / CC-BY-NC-SA, Raman'da akademik kaynak). Bu yüzden:

- **Hiçbir görsel uygulamayla dağıtılmaz**, kuruluma konmaz; yalnız kullanıcının isteğiyle indirilir.
- İndirilen görsel yalnız kullanıcının kendi önbelleğinde durur.
- Görselin altında kaynağın telif satırı **aynen** gösterilir; rapora eklenen bölümde de kaynak yazar.
- Görsel isteği her zaman kaynağın görsel ucuna kurulur; kayıttaki adres başka bir sunucuyu
  gösteriyorsa istek oraya gitmez.

## Projede ne saklanır

Proje dosyasına yalnız **özet** yazılır (`bilesikBilgi`): kayıt numarası, başlık, tarih, özet
rozetleri, bölüm başlıkları ve spektrum ailelerinin sayıları. Ham kayıt ve görsel saklanmaz. Proje
yeniden açıldığında kart bu özeti "Bu projede kayıtlı" satırında gösterir; ayrıntı istenince
önbellekten ya da kaynaktan getirilir. Eski projelerde alan yoksa sorun olmaz.

Etkinlik günlüğüne iki olay yazılır: ilaç bilgileri getirildi, ölçülmüş spektrumlar getirildi.

## Sınırlar

- Kapalı tablo ucu yüzünden liste bölümlerinde yalnız sayı görünür (yukarıda).
- Kütüphane ve tablo ekranında satır başına istek yapılmaz: bu bilgiler tek tek açılan bileşikler
  içindir.
- Kaynak, kayıt biçimini değiştirirse bilinmeyen alanlar olduğu gibi gösterilir; bölüm boşsa kart
  "kayıt yok" der. Hiçbir alan zorunlu değildir.
- Metinler kaynağın dilindedir (çoğunlukla İngilizce); uygulama başlıkları ve sayılı değerleri
  Türkçeleştirir, metni çevirmez.
