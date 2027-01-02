# Yayın şekli biçemi

Grafikleri yazıya, sunuma ya da postere hazır duruma getiren biçem, denetim ve kayıt katmanı.
Her grafiğin menüsünde (sağ tık ya da köşedeki düğme) **Yayın şekli…** ile açılır.

Kaynak: `js/fig-style.js` (saf çekirdek) ve `js/fig-panel.js` (pencere).

## Neden

Ekranda iyi görünen bir grafik 85 mm genişliğe küçültülünce okunmaz olur: yazı 4 puntoya düşer,
ince çizgiler kaybolur, altı çeşit renk baskıda ya da renk körlüğünde birbirine karışır. Bu katman
ölçüyü **fiziksel** tutar: genişlik mm, yazı ve çizgi punto (1 pt = 1/72 inç). Yerleşim 96 px/inç
kurulur; aynı kural görüntü kaydında da geçerli olduğu için ekrandaki ile basılan aynı olur.

## Pencere

| Bölüm | Ne yapar |
|---|---|
| **Ölçü** | Genişlik (tek sütun 85 mm, bir buçuk sütun 114 mm, çift sütun 174 mm, sunum 254 mm, poster 400 mm), çözünürlük (300/600/1200 nokta/inç), taban yazı puntosu. Altında şeklin mm, piksel ve punto karşılığı yazar. |
| **Biçem** | Renk düzeni (renk körlüğüne dayanıklı dizi / gri tonlama / grafiğin kendi renkleri), ızgara. "Biçemi uygula" grafiği değiştirir, "Geri al" eski görünümü döndürür. |
| **Şekil denetimi** | Aşağıdaki kuralları sayıyla denetler; her satır iyi / uyarı / sorun olarak işaretlenir. |
| **Paneller** | Açık grafikleri şekle ekler, a/b/c harflerini verir, sütun sayısını seçer. |
| **Kayıt** | Tek ya da çok panelli şekli TIFF, PNG ya da SVG olarak, seçilen mm genişlik ve çözünürlükte kaydeder. |

## Denetim kuralları

| Kural | Ölçüt |
|---|---|
| Yazı | Seçilen genişlikte punto karşılığı: 5 puntonun altı sorun, 6 puntonun altı uyarı. |
| Çizgi | 0,25 puntonun altı uyarı (baskıda kaybolur). |
| Renk sayısı | Altıdan çok eğri: çizgi deseni varsa uyarı, yoksa sorun (ayrı panel ya da desen gerekir). |
| Renk körlüğü | Yan yana iki eğrinin üç renk körlüğü türünde benzetilmiş OKLab uzaklığı: ΔE < 6 sorun, < 8 uyarı. |
| Uzak çiftler | Yan yana olmayan iki eğri ΔE < 6 ise uyarı: doğrudan etiket ya da ayrı panel. |
| Kırmızı–yeşil | İkisi birlikte kullanılıyorsa uyarı: karşıt anlam yalnız renge bırakılmaz. |
| Karşıtlık | Zemine karşı 3:1 altındaki renkler uyarı verir (etiket ya da veri çizelgesi gerekir). |
| Eksen | Adı olmayan eksen sorun, birimi görünmeyen eksen uyarı. |
| Gösterge | Birden çok adlandırılmış eğri varken gösterge kapalıysa uyarı. |
| Renk skalası | Gökkuşağı/jet skalası sorun: büyüklüğü yanlış okutur. |
| Panel | Çok panelli şekilde harf yoksa uyarı. |

## Renkler

Altı renk: `#0072b2` `#d55e00` `#009e73` `#8a6d00` `#b3126c` `#a05ac4`.
Sıra rastgele değil: yan yana her çift, üç renk körlüğü türünde (protan, deutan, tritan)
benzetilip OKLab'de ölçüldü; en yakın komşu çift ΔE 10,9. Hepsinin beyaz zemine karşıtlığı
3:1 üstünde ve hiçbiri gri görünmüyor. Yedinci eğriye **yeni renk üretilmez**: aynı altı renk
çizgi deseniyle (düz, kesik, noktalı, kesik-nokta) ikinci bir ayrım kazanır.

Sıralı skala tek renktendir (açıktan koyuya, `SEQ`), ayrışan skala iki renk ve nötr gri ortadır
(`DIV`). Gökkuşağı skalası hiçbir yerde kullanılmaz.

## Çok panelli şekil

`FigStyle.compose(paneller, {cols, plan, harf})` panelleri ızgaraya dizer, her panelin soluna
kalın harf koyar ve iki çıktı verir: iç içe SVG (vektör; panellerin kendi yazıları metin kalır)
ve tuval (TIFF/PNG için). Şeklin toplam genişliği seçilen sütun genişliğidir; hücre genişliği
sütun sayısına göre bölünür, böylece paneller basıldığında da aynı ölçüdedir.

## Sınırlar

- Denetim grafiğin verdiği bilgiyle çalışır: eksen biriminin parantez içinde yazılması beklenir
  ("Enerji (kJ/mol)"). Birimsiz büyüklükler için "(birimsiz)" yazmak uyarıyı kaldırır.
- Çok panelli kayıtta EPS yoktur (EPS tek grafikte, grafik menüsündeki görüntü kaydında).
- Biçem uygulandığında grafiğin kendi renk seçimleri değişir; "Geri al" ile dönülür, pencere
  kapatılsa bile grafik menüsündeki "Görünümü sıfırla" aynı işi görür.

## Kaynak ve testler

| Dosya | Görev |
|---|---|
| `js/fig-style.js` | Ölçü planı, renk araçları (OKLab, renk körlüğü benzetimi, karşıtlık), dizi, denetim, çok panelli birleştirme. |
| `js/fig-panel.js` | "Yayın şekli" penceresi, panel toplama, kayıt. |
| `js/plot-props.js` | Grafik menüsündeki "Yayın şekli…" girişi. |
| `tests/unit/fig-style.test.js` | Plan, sınırlar, dizi, renk araçları, denetim kuralları, birleştirme (11 test). |
| `tests/e2e/fig-style.spec.js` | Uygulamada: pencere, ölçü satırı, denetim satırları, biçem uygulama/geri alma, SVG ve TIFF kaydı, panel harfleri (7 test). |
