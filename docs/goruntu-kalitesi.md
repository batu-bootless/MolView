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

## Kod

| Dosya | Görev |
|---|---|
| `js/render-quality.js` | Plan (saf), kitaplık yamaları, sahneye uygulama, ayarın saklanması (`molview.kalite`). |
| `js/render-fx.js` | Netleştirme geçişi (`sharp` gölgelendiricisi) ve "Görüntü kalitesi" ayar sayfası. |
| `js/viewer.js` | Kalitenin bağlanması, yeniden boyutlama, yüzey hesabının sarılması, vurgu kürelerinin bölüntüsü. |
| `js/view-fx.js` | Ortam gölgesi gücü ve yarıçapı. |
| `tests/unit/render-quality.test.js` | Plan, sınırlar, yamalar (11 test). |
| `tests/e2e/render-quality.spec.js` | Uygulamada: ayar sayfası, çözünürlük, yüzey köşe sayısı, netleştirme (8 test). |
