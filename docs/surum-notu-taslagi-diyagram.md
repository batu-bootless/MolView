# Sürüm notu taslağı — Etkileşim diyagramı

> Bu dosya taslaktır. Yayın istendiğinde bu metin `build/release-notes.md` dosyasının başına
> yeni sürüm başlığıyla eklenir; sürüm numarası bu işte **değiştirilmedi**.

**Etkileşim diyagramı**
Ligandın çevresiyle kurduğu etkileşimleri tek tıkla 2B kâğıda çizer. Ana sayfa ve Biyoloji şeridindeki
**Diyagram** düğmesi sahnenin sağında tasarımcıyı açar.
- **17 etkileşim türü:** çakışma, hidrojen bağı, halojen bağı, iyonik etkileşim, metal bağı, karbonil
  etkileşimi, katyon–π, karbon–π, donör–π, halojen–π, kükürt–π, π–π, amit–π, amit–amit, hidrofobik,
  aromatik ve polar temas. Her tür kendi simgesi ve rengiyle çizilir; omurga ve yan zincir çizgileri ayrı renktir.
- **Çevre:** ligandın 4,75 Å çevresindeki kalıntılar ve sular etiketlenir, ligandın çözücüye açık yüzeyi
  mavi lekeyle, cebin sınırı ince eğriyle gösterilir.
- **Her ligand bir sekme:** belgedeki bütün ligandlar için ayrı çizim açılır (seçim varsa yalnız seçilen),
  12'den çoğu sekmelerin yanındaki listeden gelir.
- **2B ile 3B birlikte çalışır:** çizimde tıklanan etiket, atom ya da çizgi 3B'de de seçilir (Ctrl ekler),
  çift tık 3B görünümü oraya yakınlaştırır; aynı simgeler 3B sahnede de görünür, "3B'yi hizala" sahneyi
  çizimle aynı yöne çevirir.
- **Sade ekran:** diyagram açılınca ekranda yalnız 3B ve diyagram kalır; öbür paneller diyagram başlığındaki
  menüden ya da pencere kenarından istenince açılır, diyagram kapanınca eski düzen geri gelir.
- **Çizimde düzenleme:** Ekle aracıyla seçili elementi ya da hazır parçayı tıklanan atoma bağlarsınız,
  Sil aracıyla atom kaldırılır; değişiklik 3B yapıya işlenir ve geri alınabilir. Protein dosyalarında
  ligand düzenleme PDB biçiminde çalışır.
- **Elle düzen:** etiketler, simgeler ve açıklama kutusu sürüklenir; açıklama satırına tıklamak o türü
  gizler, çift tıklamak rengini değiştirir (48 hazır renk, tayf, HSV/RGB, saydamlık, HTML kodu).
- **Ayarlar:** tür başına aç/kapa, her türün uzaklık ve açı sınırı, suların gösterimi, cep çizgisi,
  etiket biçimi, yazı boyu; renkleri sıfırlama ve varsayılana dönme.
- **Kayıt:** PNG, JPEG, BMP, SVG, TIFF ve EPS; temas listesi CSV; "Tabloya kaydet" ve "Rapora ekle".
  Çizimler proje dosyasında saklanır, açınca yerli yerinde gelir.
- Hidrojeni olmayan kristal yapılarda hidrojen bağları uzaklıktan bulunur; bu davranış ayarlardan kapatılabilir.
- Çizim geometriktir, enerji hesabı değildir.

**Düzeltmeler**
- Beş üyeli aromatik halkalarda bağ mertebesi algısı düzeltildi.
- “Sık kullanılanlar”daki reseptör seçimi artık çalışıyor (su ve ligand dışındaki atomları seçer).
- Sağ sütun kapalıyken Geçmiş ve Varlıklar kısayolları (Alt+3, Alt+4) artık sütunu açar.
