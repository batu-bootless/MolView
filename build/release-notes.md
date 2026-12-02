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
