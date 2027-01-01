# Sürüm notu taslağı — serbest enerji yüzeyi

## Yeni

**Serbest enerji çalışma alanı.** Yörüngenizi ve yapınızı seçin, bir ya da iki değişken belirleyin;
uygulama serbest enerji yüzeyini, havzaları, aralarındaki engelleri ve payları hesaplar. 2B kontur
haritası, tabanında izdüşümü olan 3B yüzey, 1B profil, olasılık, havzalara çizgiyle bağlı yapılar,
geçiş süreleriyle durum çizimi ve koşul karşılaştırması aynı ekranda. Düzen, etkileşim diyagramı
sayfasıyla aynıdır: solda 3B sahne, sağda yüzey; ayarlar, sonuçlar ve öteki paneller istenince açılır.

**Yüzeydeki noktadan yapıya.** Haritada ya da 3B yüzeyde bir noktaya tıklayınca o noktadaki kareler
3B'de açılır. Kareler oynatılır; değişkenlerin zaman çizgisi aynı anda ilerler.

**Yöntemler.** Yansız histogram, ağırlıklı histogram, metadinamik (tepe toplamı ve kare ağırlığı),
şemsiye örnekleme (WHAM ve MBAR), uyarlanır sapma kuvveti. Veriye uymayan yöntemin nedeni yazar.

**Değişkenler.** RMSD, dönme yarıçapı, uzaklık, açı, burulma, temas, doğal temas oranı, koordinasyon,
hidrojen bağı, yol değişkeni, PCA, TICA, dosyadaki sütun ve kullanıcı formülü.

**Dosyalar.** PDB, mmCIF, GRO, PSF, PRMTOP; XTC, TRR, DCD, NetCDF, çok modelli PDB, GRO ve XYZ; COLVAR,
HILLS, xvg, CSV ve ortalama kuvvet ızgaraları.

**Güvenilirlik.** Bağımsız örnek sayısı, iki yarının farkı, yinelemeler, aralık sayısına duyarlılık,
pencere örtüşmesi ve blok önyüklemesiyle %95 aralık. Yorum bölümündeki her cümle dayandığı sayıyı
gösterir.

**Dinamikte geliştirilmiş örnekleme.** Hesap ekranındaki moleküler dinamik işine metadinamik, şemsiye
pencereleri ve uyarlanır sapma kuvveti eklendi; sonuç tek düğmeyle serbest enerji ekranında açılır.

**Dışa aktarma.** PNG, SVG, PDF, CSV, JSON, HDF5, temsilci yapılar, yöntem bölümlü rapor ve hepsini
içeren ZIP; dosya özetleri ve ayarlar kayıtlı.

Uygulamayla küçük bir örnek gelir: **Örnek aç**.

## Sınırlar

- Yüzey bir kestirimdir; düzgün görünmesi yakınsadığını göstermez. Engel tek başına hız vermez.
- Markov durum modeli, simyasal serbest enerji ve sıcaklık değiş tokuşu birleştirme yoktur.
- Uygulamanın kendi dinamiği küçük ve orta boy moleküller içindir; büyük proteinler için dışarıda
  üretilmiş yörünge yüklenir.

Yöntem, doğrulama ve sorun giderme: `docs/serbest-enerji.md`.
