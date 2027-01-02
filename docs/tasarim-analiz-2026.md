# Arayüz tasarımı: inceleme ve kararlar

27 Aralık 2026 · 0.53.0 için hazırlandı

Bu belge, ana pencerenin 0.53.0 düzeninin **nereden alındığını ve nerede ayrıldığını** kaydeder.
Kural: her karar incelenen programlarda görülen bir kalıba dayanır. Kalıplar (yerleşim, davranış)
alınır; simge, metin, renk ve kod kopyalanmaz. Program adları yalnız bu belgede geçer; arayüze ve
sürüm notuna yazılmaz.

---

## 1. İncelenen programlar

**Asıl örnek: SAMSON (OneAngstrom).** Ana pencerenin sekiz bölümü, animatörü ve işleme efektleri bu
programın düzenini izler. Kendi belgesinden okunan sayfalar
([documentation.samson-connect.net](https://documentation.samson-connect.net/users/latest/first-look/)):
arayüz, seçim, denetçi, geçmiş, kamera, tercihler, işleme efektleri, sunum ve 34 animasyon efektinin
ayrı ayrı sayfaları. Program çalıştırılmadı; kodu ya da görselleri kullanılmadı.

İlk düzen turunda bakılan öbür programlar (şerit, yön küpü, durum çubuğu kalıpları için). Aksi yazılmadıkça her biri için kendi belgesi okundu ve ana penceresinin ekran görüntüsüne bakıldı.

| Program | Alan | Ana pencerede öne çıkan | Kaynak |
|---|---|---|---|
| Autodesk Fusion | Mühendislik tasarımı | Sekmeli araç çubuğu, simgelerin altında grup adı, solda göz düğmeli **tarayıcı ağaç**, sağ üstte **yön küpü**, alt ortada **gezinme çubuğu**, üst çubukta kaydet/geri al | [Fusion arayüzü](https://help.autodesk.com/cloudhelp/ENU/Fusion-GetStarted/files/GS-THE-FUSION-INTERFACE.htm) |
| SAMSON | Moleküler tasarım | Şerit sekmeleri, büyük simge + ad, sekme satırının sağında **komut arama kutusu**, solda belge ağacı, sağda özellik denetçisi, altta görünüm araçları, durum çubuğu | [First look](https://documentation.samson-connect.net/users/latest/first-look/) |
| ChimeraX | Yapısal biyoloji | Sekmeli araç çubuğu, adlı bölümler, sığmayan bölüm için "»", göz sütunlu model paneli, durum satırı | [Toolbar](https://www.cgl.ucsf.edu/chimerax/docs/user/tools/toolbar.html) · [Window](https://www.cgl.ucsf.edu/chimerax/docs/user/window.html) |
| MS Maestro | İlaç ve malzeme modelleme | Solda kayıt ağacı, adlı büyük düğmeler, görev panellerinde arama alanı, durum çubuğunda sayımlar ve **sağ altta gösterim anahtarları** | [Ana pencere](https://sdg26-1.pages.dev/maestro/maestro_user_manual/overview_main_window_matsci.html) |
| Mnova | NMR / analitik | Şerit (Home, View, Molecule, …), pencere başlığında hızlı erişim, **şeridi küçültme**, View sekmesinde panel aç/kapa, bölümlü ayarlar | [Eğitim belgesi (PDF)](https://imserc.northwestern.edu/downloads/nmr-mnova-basic.pdf) |
| Materials Studio | Malzeme | Solda proje ağacı, altında özellik listesi | Ürün veri sayfası |
| SOLIDWORKS | Mühendislik tasarımı | Bağlama göre değişen komut sekmeleri, solda ağaç, görünüm araçları sahnenin üstünde | Yalnız arama özeti (yardım sayfasının metni alınamadı) |

Kural kaynağı olarak ayrıca Microsoft'un [şerit kılavuzu](https://learn.microsoft.com/en-us/windows/win32/uxguide/cmd-ribbons)
kullanıldı: en çok 7 ana sekme, "Home" ilk sekme, her komut **tek** sekmede, seçime bağlı bağlam
sekmesi, bütün komutlar adlı, daralınca önce küçülme sonra taşma, sık komutlar için hızlı erişim.

---

## 2. Sekiz bölüm: karşılıkları

| # | Örnekteki bölüm | MolView'deki karşılığı | Kod |
|---|---|---|---|
| 1 | Menü ve araç şeridi, komut arama | Dokuz sekme: Ana sayfa, Düzenle, Görselleştirme, Animasyon, Biyoloji, Hesaplama, Uygulamalar, Arayüz, Yardım (kristalde ayrıca Kristal); sağlarında çalışma ekranları: Tablo, Yerleştirme, Serbest enerji, ADMET, Hesap; Ctrl+K | `js/workbench.js` |
| 2 | Sahne: seçim süzgeci, yan araç şeritleri, yön küpü, alt çubuk, ölçek, ipucu kartı, işleme efektleri | Hepsi | `js/selection.js`, `js/stage-tools.js`, `js/view-cube.js`, `js/render-fx.js`, `js/move-tool.js`, `js/mini-md.js` |
| 3 | Belge ağacı | Belge paneli (yanında Kütüphane ve Ara sekmeleri) | `js/scene-tree.js` |
| 4 | Geçmiş | Geçmiş paneli; Ctrl+Z/Y aynı liste | `js/history.js` |
| 5 | Denetçi | Denetçi (yanında Bilgi sekmesi: eski bilgi kartlarının tümü) | `js/inspector.js` |
| 6 | Durum çubuğu | Son işlem, araç açıklaması, sayımlar, gösterim anahtarları | `js/workbench.js` |
| 7 | Varlıklar | Varlıklar paneli | `js/assets.js` |
| 8 | Animatör | Zaman çizgisi ve 34 efekt | `js/animator.js`, `js/anim-stage.js`, `js/animator-ui.js` |

Yerleşim ızgarası `js/dock-layout.js` ve `css/dock.css` içindedir:

```
molekül sekmeleri ..................... molekül arama · Göster · Ekle · Çalışma Alanı · Mol · Ayarlar
Ana sayfa Düzenle Görselleştirme … Yardım | Geri bildirim | Komut ara | ^
[ büyük simge + ad, küçük üç sıralı düğmeler, altta grup adı ]
┌ Belge · Kütüphane · Ara ┬ 3B · 2B · 3B+2B · Çiz · Tablo … ───┬ Denetçi · Bilgi ┐
│ ara, bak                │ seçim süzgeci      hızlı erişim    │                 │
│ ağaç                    │ sol şerit            sağ şerit     ├ Geçmiş ─────────┤
│ geçerli seçim           │ yön küpü  gezinme çubuğu  ölçek    │                 │
├ Animatör ───────────────┴──────────────┬ efektler ───────────┼ Varlıklar ──────┤
└ durum çubuğu ──────────────────────────┴─────────────────────┴─────────────────┘
```

---

## 3. Örnekten bilerek ayrılan yerler

| Konu | Örnek | MolView | Neden |
|---|---|---|---|
| Renk | Koyu lacivert | Yalnız açık tema | Kullanıcı kararı |
| Eski çalışma alanları | Yok | Sahnenin üstünde 3B, 2B formül, 3B + 2B, Çiz; şerit sekmelerinin yanında Tablo, Yerleştirme, Serbest enerji, ADMET, Hesap | Var olan hiçbir araç kaybolmaz; ekran seçimi sahneden ayrı |
| Bilgi kartları | Yok | Denetçi'nin yanında Bilgi sekmesi | Aynı neden |
| Panel kısayolları | Ctrl+sayı | Alt+1…8 | Ctrl+sayı burada başka işlere bağlı |
| Benzetim | Seçilebilir kuvvet alanları | Tek, basit görsel benzetim | Nicel iş hesap motorlarındadır; ekranda da böyle yazar |

---

## 4. İşleme efektleri

Efektler, çizicinin görüntüyü ekrana aktardığı son adıma girer; bu yüzden ekran görüntüsü, video ve
stereo da kapsanır. Hepsi kapalıyken görüntü, efektler hiç eklenmemiş gibi pikseli pikseline aynıdır.

- **Parlama:** eşiğin üstündeki parlaklık ayrılır, geçiş sayısı kadar küçültülüp bulanıklaştırılır,
  güç katsayısıyla görüntüye eklenir. Alanlar: Etkin, geçiş sayısı, eşik, güç, Sıfırla.
- **Alan derinliği, zemin ızgarası, zemin gölgesi, derinlik sisi, ortam gölgesi, ana çizgi, ölçek çubuğu.**
- Ayarlar → İşleme sayfasında, sık kullanılanlar Görselleştirme sekmesinde.
- Tarayıcı motoru gerekli çizim özelliğini vermiyorsa efektler kapalı kalır ve nedeni yazılır.

---

## 5. Animatör

- Sunum: başlangıç ve bitiş karesi, kare süresi, bir kez / döngü / ileri-geri.
- 34 efekt altı kümede: Görünürlük, Montaj, Hareket, Yol, Kamera, Sunum. 31 hız eğrisi.
- `evaluate(sunum, kare)` saf bir işlevdir: aynı kare her zaman aynı görüntüyü verir; ileri, geri ve
  atlayarak oynatmada sonuç değişmez.
- Saydamlık ve katı hareket çizim nesnesinde değişir, geometri yeniden üretilmez. Sunum kapanınca
  sahne bire bir geri gelir.
- Sunumlar proje dosyasındaki isteğe bağlı alanlarda saklanır; eski proje dosyaları aynen açılır.

---

## 6. Sınama

- Birim: `animator`, `selection`, `history`, `render-fx`, `mini-md`, `scene-tree`.
- Uçtan uca: `duzen` (bölümler, örtüşme, paneller), `paneller` (süzgeç, geçmiş, denetçi, varlıklar,
  taşıma, protein), `isleme` (parlama, ızgara, gölge, derinlik, kapalıyken aynı görüntü), `animator`
  (efektler, video kaydı, kaydet–aç).
- 1440, 1280, 1120 ve 1024 px genişlikte örtüşme ve taşma; Türkçe ve İngilizce.

---

## 7. Bu sürümde olmayanlar

- Panellerin sürüklenerek başka kenara yerleştirilmesi ya da ayrı pencereye alınması.
- Kullanıcının hız eğrisi çizmesi.
