# Arayüz tasarımı: rakip incelemesi ve kararlar

27 Aralık 2026 · 0.53.0 için hazırlandı

Bu belge, ana pencerenin 0.53.0 düzeninin **hangi programdan hangi kalıbın alındığını** kaydeder.
Kural: her karar incelenen programlarda görülen bir kalıba dayanır; hangisinde görüldüğü §2'deki
tabloda yazar. Kalıplar (düzen, davranış) alınır; simge, metin, renk ve kod kopyalanmaz.

---

## 1. İncelenen programlar

Aksi yazılmadıkça her biri için kendi belgesi okundu ve ana penceresinin ekran görüntüsüne bakıldı.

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

## 2. Kalıp karşılaştırması ve karar

✓ incelenen belgede ya da ekran görüntüsünde görüldü · – görülmedi (programda olmadığı anlamına gelmez)

| Kalıp | Fusion | SAMSON | ChimeraX | Maestro | Mnova | 0.52.0 | Karar (0.53.0) |
|---|---|---|---|---|---|---|---|
| Sekmeli araç şeridi | ✓ | ✓ | ✓ | – | ✓ | tek satır, 40'tan çok adsız simge | **Alındı**: 5 ana sekme |
| Simgenin altında ad ya da grubun altında grup adı | ✓ | ✓ | ✓ | ✓ | ✓ | yok | **Alındı**: ikisi de |
| Bağlam sekmesi (şerit kılavuzunda da var) | ✓ | – | – | – | – | yok | **Alındı**: Protein, Kristal |
| Hızlı erişim (kılavuzda da var) | ✓ | – | – | – | ✓ | şeridin içinde | **Alındı**: sekmelerin solunda |
| Komut arama kutusu | – | ✓ | – | ✓ | – | yok | **Alındı**: sekmelerin sağında, Ctrl+K |
| Şeridi küçültme | – | – | – | – | ✓ | yok | **Alındı**: ok düğmesi, çift tıklama, Ctrl+F1 |
| Yapı ağacı, görünürlük düğmesi | ✓ | ✓ | ✓ | ✓ | – | yok | **Alındı**: kütüphanenin altında |
| Yön küpü | ✓ | ✓ | – | – | – | yok | **Alındı**: sahnenin sağ üstünde |
| Sahne altında gezinme çubuğu | ✓ | ✓ | – | – | – | sağ üstte, 5 düğme | **Alındı**: alt ortada, yaklaş/uzaklaş ve izdüşüm eklendi |
| Alt çubukta gösterim anahtarları | – | – | – | ✓ | – | yalnız yazı | **Alındı**: H, etiket, yüzey, eksen, derinlik, ortografik |
| Özellik listesi (Materials Studio'da da var) | – | ✓ | – | – | – | iki sütunlu kutucuklar | **Alındı** |
| Kenara yapışık düz paneller | ✓ | ✓ | ✓ | ✓ | ✓ | yuvarlak, gölgeli kartlar | **Alındı** |
| Yardımcı, sahneyi örtmeyen sabit yerde | ✓ | – | – | – | – | sahnenin üstünde yüzen düğme | **Alındı**: üst çubukta |
| Bölümlü ayarlar | – | – | – | – | ✓ | tek uzun liste | **Alındı** |
| Sağ tık halka menüsü | ✓ | – | – | – | – | düz sağ tık menüsü | Alınmadı: düz menü yeterli |
| Zaman çizelgesi | ✓ | – | – | – | – | – | Alınmadı: geri al/yinele karşılıyor |

---

## 3. Uygulanan düzen

```
belge sekmeleri
logo · molekül arama · çalışma alanı · Mol · ayarlar
hızlı erişim | Ana sayfa  Görünüm  Çözümleme  Hesaplama  Veri ve çıktı  (Protein) (Kristal) | komut ara | ^
[ büyük simge + ad ] … gruplar, altında grup adı
┌ kütüphane ───┬ 3B · 2B · 3B+2B · Çiz · Tablo … ─┬ özellik listesi ┐
│              │ gösterge              yön küpü   │ ve açılır       │
├ yapı ağacı ──┤                                  │ kartlar         │
│ göz · ad · n │        gezinme çubuğu            │                 │
└──────────────┴──────────────────────────────────┴─────────────────┘
ad · atom · elektron · nokta grubu                 H Etiket Yüzey Eksen Derinlik Ortografik
```

- **Şerit** (`js/workbench.js`): her komut tek sekmede. Dar pencerede gruplar sağdan başlayarak iki
  sıra küçük simgeye iner; o da sığmazsa düğmeler "»" menüsüne geçer. Menüden ya da komut
  aramasından açılan bir seçici, düğmesinin sekmesini de öne getirir.
- **Yapı ağacı** (`js/scene-tree.js`): küçük molekülde bileşenler, halkalar, fonksiyonel gruplar,
  elementler → atomlar; proteinde zincirler → kalıntılar, ligandlar, iyonlar, su; ayrıca sahneye
  eklenen yapılar. Göz gizler/gösterir, ad vurgular. Hidrojen, su ve ligand gözleri görünüm
  ayarıyla aynı değeri kullanır.
- **Yön küpü** (`js/view-cube.js`): yüz = düz bakış, köşe = eğik bakış, sürükleme = döndürme, ev =
  önden bakıp sığdırma. Ekran görüntüsüne ve rapora girmez.
- **Görünüş** (`css/workbench.css`, "Ana pencere, 2026 düzeni"): paneller 4 px ayraçla yan yana,
  köşe yarıçapı 3–4 px, gölge yalnız açılır kutularda; mavi yalnız etkin durumda. Şerit simgeleri
  iki renkli: gövde koyu, eylem mavi.

**Tema:** yalnız açık tema.

---

## 4. Tarama ve sınama

- Altı ana ekran (3B, 2B formül, çizim, tablo, kenetlenme, hesap) tek tek ölçüldü: yazı karşıtlığı
  AA eşiğinin altında öğe 0, kutusundan taşan yazı 0.
- 1440, 1280, 1120 ve 1000 px genişlikte şerit ölçüldü; hiçbirinde yatay taşma yok.
- Bu taramada bulunup düzeltilenler: yüzen yardımcı düğmesi hesap ekranındaki "Dönüştür…"
  düğmesini örtüyordu; uzun protein adı "Son açılanlar"da beş satıra çıkıyordu; kenetlenme sahnesi
  koyu zeminde kalmıştı; komut aramada bazı açıklamalar kısayol gibi görünüyordu.
- Testler: `tests/e2e/duzen.spec.js` (şerit, ağaç, küp, gezinme çubuğu, bağlam sekmesi),
  `tests/unit/scene-tree.test.js` (fonksiyonel gruplar, ağaç verisi, küp dönüşümü).

---

## 5. Sonraki adımlar (bu sürümde yok)

- Kullanıcının kendi hızlı erişim düğmelerini seçmesi.
- Panellerin sürüklenerek başka kenara yerleştirilmesi.
- Ağaçta çoklu seçim ve seçime göre renk/biçim verme.
