# Sürüm notu taslağı — Yerleştirme (protein–ligand)

> Taslaktır; yayımlanınca `build/release-notes.md` dosyasına taşınır. Sürüm numarası bu işte değişmedi.

**Yerleştirme çalışma alanı yenilendi**
Biyoloji şeridindeki **Yerleştirme** ekranı artık on adımlı bir iş akışı: ekran solda adımlar,
ortada 3B sahne, sağda pozlar olmak üzere üç sütun.

- **1 · Hazırlanmış protein.** PDB'nin özeti çıkar (zincir, su, yabancı grup, kopukluk, metal);
  zincir, su, yabancı grup ve pH seçilip **Hazırla** denir. Hazırlık polar hidrojenleri standart
  geometriyle yerleştirir (N–H 1,01 Å, O–H 0,97 Å, S–H 1,34 Å; dönebilen O–H ve NH₃⁺ için 15°'lik
  tarama), His tautomerini ve Asp/Glu/Lys/Cys durumlarını pH'a göre seçer, yaptığı her şeyi
  günlüğe yazar. **Bu önemli:** hidrojeni olmayan bir kristal yapıda protein tarafında hiç
  hidrojen bağı vericisi yoktur; hazırlıktan sonra bu sayı 1AZM'de 0 → 43, 3POZ'da 0 → 94 olur,
  yani omurga ve yan zincir hidrojen bağları skora ilk kez giriyor. Eski sürümlerin skorları
  bununla karşılaştırılamaz.
- **2-4 · Ligand, 3B yapı, protonasyon.** Açık molekül, SMILES/ad ya da 2B çizim tahtası; 3B yapı
  kurulup enerjisi düşürülür, istenirse 2/4/8 halka konformeri denenir; pH'a göre mikro-tür
  seçilir (karboksil −1, amin +1). Panelde ağır atom, dönebilen bağ, kütle ve net yük yazar.
- **5 · Aktif bölge.** **Cepleri bul** proteini 0,8 Å ızgarayla tarar, gömülü boşlukları hacme göre
  sıralar ve çeper kalıntılarını listeler; kristal ligandı olan yapılarda bölge doğrudan ondan
  alınabilir. Seçilen cep sahnede noktalarla görünür.
- **6 · Arama kutusu.** Kutu sahnede tel çerçeve olarak çizilir; altı yüz tutamağı sürüklenerek
  büyütülür küçültülür (karşı yüz yerinde kalır, Alt ile iki yüz birden), merkez tutamağı taşır.
  Hacim, ızgara nokta sayısı ve uyarılar (çok büyük kutu, dar kenar, cebe göre aşırı hacim)
  anında güncellenir.
- **7 · Motor.** İki skorlama, üç kip (tam arama, yerel iyileştirme, yalnız skor), titizlik, poz
  sayısı, enerji aralığı ve tohum; en çok 6 **esnek yan zincir**; ilerleme çubuğu ve **İptal**
  (iptalde o ana kadarki pozlar listelenir). Yerel iyileştirme ve yalnız skor ligandı bulunduğu
  yerde değerlendirir: bu iki kip seçili pozu yeniden puanlar. Motor hata verirse ya da iş
  parçacığı durursa bekleme olmadan bildirilir; zaman sınırı ligandın büyüklüğüne göre ayarlanır.
- **8 · Pozlar ve skorlar.** Poz, tahmini skor, RMSD alt/üst sınırı, küme ve ligand verimi;
  seçili poz için moleküller arası, molekül içi ve burulma terimleri ile kutu kenarına uzaklık.
  Kümeleme simetri düzeltmeli RMSD ile yapılır (benzen halkasının dönmesi 0 Å verir).
- **9 · 3B inceleme.** Poz, ligandın mol dosyasına geri yazılır (bağlar ve apolar hidrojenler
  korunur), sahnede yeşil olarak görünür; ok tuşlarıyla pozlar arasında gezilir, temas çizgileri
  çizilir, kristal pozla karşılaştırma **yeniden yerleştirme RMSD'si** olarak yazar ve kristal poz
  sarı olarak sahneye bindirilebilir. Poz ana sahneye alınır, yapı olarak kaydedilir ya da
  katmanlı hesaba gönderilir.
- **10 · Etkileşim raporu.** Seçili pozun temasları 17 türle çözümlenir, listelenir, 2B diyagram
  ekranında çizilir, CSV olarak kaydedilir. PDF rapor hazırlık özetini, bölgeyi, kutuyu, motor
  ayarlarını, poz tablosunu ve temasları içerir. Koşu projeye kaydedilir.

**Skor bir tahmindir.** Deneysel bağlanma afinitesi (K_d, K_i, IC50) ya da biyolojik etkinlik
değildir; aynı hedefte benzer büyüklükteki ligandlar için kaba bir sıralama verir. Bu not
arayüzde, CSV başlığında ve raporun en üstünde yazar. Yöntem, ölçülen sayılar ve sınırlar:
`docs/yerlestirme.md`.

**Ekran düzeni.** Yerleştirme açılınca yan paneller gizlenir ve 3B sahne genişler; başka bir
görünüme geçilince paneller geri gelir. Poz seçildiğinde sahne pozun çevresine yaklaşır.

**Motor** uygulamayla birlikte gelir, internetsiz ve çok iş parçacıklı çalışır; ek kurulum yoktur.
