# Serbest enerji çalışma alanı: inceleme, kararlar ve aşamalar

İstenen iki belge (çözümleme önerisi ve "FEL Studio" şartnamesi) ile yedi yayın görseli bu işin
ölçütüdür. Bu dosya deponun incelemesini, alınan kararları ve her aşamanın durumunu tutar. Yöntem ve
kullanım için: `serbest-enerji.md`.

## 1 · Depo incelemesi

| Konu | Bulgu | Karar |
|---|---|---|
| Arayüz | Çerçevesiz JavaScript; `M3D` üstünde modüller, `sandbox: true` | Şartnamedeki klasör önerisi yerine aynı düzen: `js/fel-*.js` |
| Arka uç | Python motoru (numpy, scipy, pyscf) isteğe bağlı bir paket; uygulama onsuz da açılır | Çözümleme arayüz tarafında, ayrı iş parçacığında; motor yalnız kendi örneklememiz için |
| 3B görüntüleyici | Ana sahne tek görüntüleyici | Soldaki 3B sahne ayrı örnek; "Sahneye al" ana sahneyi kullanır |
| Grafik | `M3D.Plot` çizgi grafikleri | Kontur ve yüzey için ayrı çizici; 1B eğriler ortak grafikte kalır |
| Proje, rapor, etkinlik | `doc-extra`, `activity`, `saveOutput` var | Yeni kayıt sistemi kurulmadı, bunlara bağlandı |
| Bağımlılık | Kurulum büyümemeli | Yeni bağımlılık yok; XTC, HDF5 ve ZIP yazımı/okuması kendi kodumuz |

## 2 · Mimari

```
 dosyalar ──► fel-io (okuyucular, uyum denetimi)
                │  kare kare
                ▼
             fel-cv (seçim, değişken kayıt defteri, kutu, PCA/TICA)
                │  değişken dizileri (önbellekli)
                ▼
             fel-core (kestirici kayıt defteri) ──► fel-analysis (havza, geçit, yakınsama, belirsizlik)
                └──────────── fel-session (bütün akış) ───────────┘
                                     │  fel-worker / fel-engine: iş parçacığı, ilerleme, iptal
                                     ▼
   fel-studio (ekran) ── fel-figure (2B/3B çizim, SVG) ── fel-mol (yapılar)
        ├── fel-interpret (kanıtlı cümleler, asistan istemi)
        └── fel-export (CSV, JSON, HDF5, rapor, köken)

 hesap ekranı ── calc-bias ──► engines/driver/molview_qm/bias.py ──► COLVAR, HILLS, pencereler, ızgaralar ──► fel-session
```

`fel-io`, `fel-cv`, `fel-core`, `fel-analysis`, `fel-session`, `fel-interpret` ve `fel-export` ekrandan
bağımsızdır; testler bunları doğrudan çalıştırır.

## 3 · Kararlar ve gerekçeleri

- **Kestiriciler kendi kodumuz.** İncelenen kitaplıkların çoğu kopyalamalı lisanslı ya da Python'a
  bağlı. Yayınlanmış bağıntılardan yazıldı, bağımsız yazılımların çıktısıyla sayısal karşılaştırıldı.
  Karşılaştırmada kullanılan dış yazılımlar (PLUMED, MDAnalysis, MDTraj, pymbar, deeptime) yalnız
  fikstür üretti; uygulamayla dağıtılmaz ve kodları alınmadı.
- **Havza sırası payla verilir.** I en kalabalık havzadır, bu yüzden hiçbir `ΔG` eksi çıkmaz. En derin
  nokta ayrı sütunda durur.
- **Engel için "geçiş durumu" denmez.** İki boyutlu izdüşümde geçit, gerçek geçiş durumu olmayabilir.
- **Düzleştirme kapalı, boş alan boş.** Görsellerdeki düz tavan yalnız istenince ve etiketle çizilir.
- **Hız yalnız yansız ve zamanı bilinen yörüngede.**
- **PCA/TICA koşullar için ortak.** Ayrı yönlerle çizilen haritalar karşılaştırılamaz.
- **Varsayılan renkler yayın görsellerindeki mavi→kırmızıdır.** Parlaklığı düzgün artan paletler listede durur.

## 4 · Hedef görseller ve karşılıkları

| Görsel | Uygulamada |
|---|---|
| 1 · 3B yüzey ve taban izdüşümü, ΔG okları; 2B havzalar ve yol; temsilci yapılar | 3B yüzey, 2B harita, Yapılar |
| 2 · İki koşulun tIC haritası, örnek noktaları | 2B harita "Koşullar yan yana" ve "Kareler" |
| 3 · Altı panelli 3B yüzey, düz tavan, ortak renk çubuğu | 3B yüzey, "Boş alanı tavanda göster" |
| 4 · Eğik düzlem, durum yapıları, geçiş süreleri | Durumlar |
| 5 · Rg × RMSD, minimumlardan yapılara çizgiler | Yapılar |
| 6 · İki Q değişkenli kontur, kcal/mol | 2B harita; doğal temas oranı; birim seçimi |
| 7 · Üç yüzey ve yoğunluk karşılaştırması, kenar dağılımları | 3B yüzey ve Karşılaştırma |

## 5 · Aşamalar

| Aşama | Durum |
|---|---|
| Okuyucular ve uyum denetimi | tamam |
| Değişken motoru ve seçim dili | tamam |
| Kestiriciler | tamam |
| Yüzey çözümlemesi, yakınsama, belirsizlik | tamam |
| İş parçacığı, iptal, önbellek | tamam |
| Çizim | tamam |
| Ekran | tamam |
| Dışa aktarma, köken kaydı, proje | tamam |
| Kendi metadinamik, şemsiye ve ABF örneklememiz | tamam (küçük ve orta boy moleküller) |
| Kendiliğinden çözümleme: ad ya da sahnedeki molekül, dosya istemeden | tamam (600 atoma kadar moleküller; uzun protein ve nükleik asitte elastik ağ) |
| Kanıtlı yorum ve asistan bağı | tamam |
| İngilizce arayüz, belgeler, testler | tamam |

## 6 · Uygulanmayanlar

| Konu | Neden |
|---|---|
| Markov durum modeli | Durum ayrıklaştırma ve gecikme süresi doğrulaması ayrı bir iştir |
| FEP, BAR, TI | λ pencerelerinin enerji farkı dosyalarını ister |
| Sıcaklık değiş tokuşu birleştirme | Bütün sıcaklıkların enerji dizileri ve değiş tokuş günlüğü gerekir |
| Derin öğrenmeyle bulunan değişkenler | Eğitim kitaplığı uygulamayla gelmiyor; dışarıda hesaplanan sütun okunur |
| Dizi yöntemi, geçiş yolu örneklemesi | Yeni benzetim döngüsü ister |
| Metadinamikten hız sabiti | Seyrek sapma ve istatistik sınaması ister |
| TPR okuma | İkili ve sürüme bağlı |
| Uzak küme ya da kuyruk çalıştırma | Uygulamada böyle bir bağ yok; düğme de konmadı |
