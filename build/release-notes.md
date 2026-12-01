## MolView 0.9.1

- Kütüphane sayacı, genişletilmiş kütüphane yüklenirken ilerlemeyi gösterir ("10.428 yapı · +1,16 milyon yükleniyor %40"); parçalar aynı anda birkaç tane indirilir

### 0.9.0'daki yenilikler

**Kütüphane 1 milyonu aştı: 1.171.011 yapı**
- Genişletilmiş kütüphane 153.600'den **1.160.583 moleküle** çıktı: en az bir bilimsel makalede geçen bileşikler (önce tıbbi konu başlığı olanlar, sonra makale sayısına göre)
- Hepsi kütüphanenin ilgili bölümlerinde, diğer bölümlerle aynı görünümde: İlaçlar (tedavi sınıfına göre), Doğal Ürünler, Biyokimya, Gıda Kimyası, Tarım ve Çevre Kimyası, Organik Kimya
- Çok büyük sınıflar tek başlık altında harf aralıklarına bölünür (ör. Organik Kimya › Azotlu heterohalkalı bileşikler › "Ab–Am", "Ami–Amo"…)
- Kütüphane süzgeci, arama kutusu ve öneriler 1 milyonun tamamında çalışır; çizilen ya da yazılan SMILES kütüphanede varsa adıyla açılır; internet yokken 3B yapı bilgisayarda hesaplanır

**Hız ve bellek**
- Açılış hızı değişmedi; genişletilmiş kütüphane açılıştan birkaç saniye sonra arka planda yüklenir
- Adlar bellek dostu biçimde tutulur (yaklaşık 300 MB); yapı bilgileri yalnızca gerektiğinde okunur
- Ayarlar › "Genişletilmiş kütüphaneyi yükle" ile kapatılabilir (düşük bellekli bilgisayarlar için)
- Yapı aramasında "Genişletilmiş kütüphanede de ara": dizin parça parça hazırlanır, hazır olan kısımda hemen aranır

İndirme: **MolView-Kurulum-0.9.1.exe** (önerilir, kendini günceller) ya da **MolView-Tasinabilir-0.9.1.exe** (kurulumsuz). Uygulama imzasız olduğu için Windows SmartScreen uyarı gösterebilir: "Ek bilgi › Yine de çalıştır".
