# Sürüm notu taslağı — bileşik kaydı: ilaç/tıbbi bilgiler ve ölçülmüş spektrumlar

## Yeni

**İlaç ve tıbbi bilgiler kartı.** Açık bileşiğin endikasyonu, ilaç sınıfları, onaylı ürün ve
eşdeğerlik kayıtları, ürün bilgisi, klinik çalışma sayıları, denetime tabi madde bilgisi,
tedavideki kullanımı, geliştirme aşaması (en ileri aşama, ilk onay, temin biçimi, uygulama yolu),
uyarıları, bildirilen ölümcül dozu, toleransı, biyobelirteçleri, etki hedefleri ve etkileşimleri
bilgi panelinde tek bir kartta toplanır. Uzun metinler kırpılır, "devamı" açar; her maddenin
altında kaynağı yazar; metindeki bileşik adları tıklanınca o bileşiği açar. Rapora eklenir,
CSV olarak kaydedilir. **Bilgi amaçlıdır, tıbbi tavsiye değildir**; bu uyarı kartta ve raporda durur.

**Ölçülmüş spektrumlar penceresi.** Yayımlanmış ¹H, ¹³C, ¹⁵N, ¹⁹F, ³¹P ve 2B NMR, GC-MS, MS-MS,
LC-MS, MALDI, IR (FTIR, ATR, buhar fazı), Raman ve UV ölçümleri aile sekmelerinde listelenir.
Seçilen kaydın tepe listesi uygulamanın kendi grafiğiyle çizilir (NMR'de eksen ters, isteğe bağlı
genişletilmiş eğri, 2B kayıtlarda F2–F1 dağılımı) ve **kaynağın spektrum görseli** altında telif
satırıyla gösterilir. "Kestirilenle karşılaştır" ¹H/¹³C kaymalarını yapıdan kestirilenlerle
puanlar; ölçülen kaymalar ham spektrum penceresine gönderilebilir. Görsel, tepe listesi CSV ve
rapor çıktıları var.

**İstek üzerine getirme ve önbellek.** Bilgiler kullanıcı isteyince getirilir ("Açılan her bileşik
için kendiliğinden getir" seçeneğiyle kendiliğinden). Bu bilgisayarda saklanır, ikinci açılışta
ağa çıkılmaz ve internetsizken de açılır. Ayarlar › Alan'da önbellek boyutu ve "Temizle" düğmesi.
Çevrimiçi kaynaklar kapalıyken hiç istek yapılmaz.

**Projede kayıt.** Getirilen bilgilerin özeti (rozetler, bölüm başlıkları, spektrum aileleri ve
sayıları) projeye yazılır; proje yeniden açıldığında kart bunu gösterir. Ham kayıt ve görsel
projeye konmaz.

## Sınırlar

- Kaynağın liste bölümleri (klinik çalışma, ürün ve etkileşim listeleri) ayrı bir tablo ucundan
  geliyordu; o uç kapandığı için bu bölümlerde yalnız kayıt sayısı ve kaydı açan bağlantı görünür.
  Satırlar uydurulmaz.
- Spektrum görselleri kaynağının telifindedir: uygulamayla dağıtılmaz, yalnız istek üzerine
  indirilir ve telif satırıyla gösterilir.
- Kayıt metinleri kaynağın dilindedir; başlıklar ve sayılı değerler Türkçeleştirilir.

Ayrıntılar: `docs/bilesik-bilgi.md`.
