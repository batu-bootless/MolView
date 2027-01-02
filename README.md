# MolView

Organik kimya ve biyokimya için 3 boyutlu molekül görüntüleyici. Windows ve Mac masaüstü uygulaması (Electron).

Bir molekülün Türkçe ya da İngilizce adını, SMILES gösterimini veya PDB kimliğini yazın; yapı 3B olarak açılır. Döndürebilir, farklı gösterimlerle inceleyebilir, mesafe/açı ölçebilir, görüntüsünü kaydedebilirsiniz.

## İndir

[GitHub Releases](https://github.com/batu-bootless/MolView/releases/latest) sayfasından:

- **MolView-Kurulum-x.y.z.exe** — önerilir; yeni sürümleri kendiliğinden indirip kurar.
- **MolView-Tasinabilir-x.y.z.exe** — kurulum gerektirmez (kendini güncellemez).

Uygulama imzasız olduğu için Windows SmartScreen uyarı gösterebilir: "Ek bilgi › Yine de çalıştır".

**Mac:**

- **MolView-x.y.z-mac-arm64.dmg** — Apple işlemcili Mac'ler (M1, M2, M3, M4…).
- **MolView-x.y.z-mac-x64.dmg** — Intel işlemcili Mac'ler.

.dmg dosyasını açıp MolView'i Uygulamalar klasörüne sürükleyin. Uygulama Apple geliştirici imzası taşımadığı için ilk açılışta uyarı çıkar: **Sistem Ayarları › Gizlilik ve Güvenlik › Yine de Aç**. "Hasarlı" uyarısı çıkarsa Terminal'de bir kez `xattr -cr /Applications/MolView.app` çalıştırın. Yeni sürüm çıkınca uygulama haber verir ve **Güncelle ve yeniden başlat** ile kendini günceller: yeni paket indirilir, sha512 özetiyle doğrulanır ve eskisinin yerine kurulur (projeler ve ayarlar korunur). Uygulama Uygulamalar klasöründe değilse ya da oraya yazma izni yoksa bunun yerine indirme sayfası açılır. 0.57.0 ve öncesi kurulu Mac sürümleri kendilerini güncelleyemez; onlarda yeni sürüm bir kez elle kurulmalıdır. Kuantum hesap (xtb) Mac'te şimdilik yok.

## Özellikler (v0.7)

- **Arama:** Türkçe ad sözlüğü (kafein, glikoz, hemoglobin…), PubChem adı, SMILES, PubChem CID, PDB kimliği, RCSB ligand kodu (`ligand:HEM`). Yazarken öneri listesi.
- **Kütüphane: 27.010.428 yapı.** 10.428 yapılık seçki, 9 kategori (organik kimya, **anorganik kimya**, biyokimya, doğal ürünler, gıda kimyası, tarım ve çevre kimyası, ilaçlar, ATC ilaç rehberi, makromoleküller); küçük moleküllerin hepsi ve seçilmiş protein yapıları **internetsiz** açılır (`data/pack`). Bunlara ek olarak **27.000.000 moleküllük genişletilmiş kütüphane** uygulamayla birlikte gelir (literatürde geçen bileşikler, ardından patent sayısına göre sıralanmış patentli bileşikler, sonra adı düzgün olan öteki bileşikler; sonradan indirme yoktur). Moleküller ilgili kategorilere alt bölüm olarak dağıtılmıştır: ilaçlar tedavi sınıfına (MeSH farmakolojik etki), doğal ürünler alkaloit/flavonoit/glikozit/makrolit/terpenoit, biyokimya peptit/nükleotit/şeker/lipit/steroit, gıda aroma/katkı, tarım pestisit/kirletici, **karbonsuz bileşikler anorganik kimyaya (metal/tuz/kompleks, ametal oksit/asit/tuz)**, azotlu halkalılar 20 alt sınıfa, kalanlar organik kimya sınıflarına; çok parçalı sınıflar tek başlık altında harf aralıklarına bölünür. Veri **belleğe yüklenmez**: adlar, dizin, numaralar ve SMILES ayrı bir iş parçacığında diskten, yalnız gereken baytlar okunarak alınır (1,3 GB paket, açılışta ~0,2 sn ve ~175 MB bellek). Ada, SMILES'a ve alt yapı/benzerlik aramasıyla bulunur; yapı araması için hazırlık beklemesi yoktur, sonuçlar bulundukça listelenir. Benzerlik taramasında satır başına 8 baytlık önceden hesaplanmış çevre damgası (`xl-f*.bin`, `tools/xl/parmak.js`) molekülü ayrıştırmadan üst sınır verir: eşiğin altındaki satırlar okunmaz, tam tarama 4 çekirdekte 20 sn yerine 2-3 sn sürer (eşleşen satır elenmez). Ayarlar'dan kapatılabilir.
- **Kimya motoru (internetsiz):** RDKit.js ve OpenChemLib. SMILES ya da 2B mol dosyasından 3B yapı (konformer + MMFF94s+), hesaplanan özellikler, **alt yapı (SMILES/SMARTS) ve benzerlik (Morgan/Tanimoto) araması**; eşleşen atomlar 3B'de vurgulanır. İnternet yokken yazılan SMILES kütüphanede varsa adıyla açılır.
- **Çizim tahtası:** Ketcher (Indigo wasm, tamamen yerel). Çizileni 3B'de göster, kütüphanede ara, açık molekülü düzenle.
- **Analitik ve kalite kontrol:** kütle spektrumu (monoizotopik/ortalama kütle, izotop deseni, addükt iyon tablosu, ppm hatası) ve laboratuvar hesaplayıcıları (molarite, seyreltme, %/ppm, tampon, verim, saflık). İnternetsiz.
- **Toplu analiz tablosu (AR-GE taraması):** CSV / Excel (.xlsx) / SDF içe aktarma; binlerce molekül için ilaç benzerliği (QED), çözünürlük (logS), Lipinski, PAINS ve yapısal uyarı hesabı; sütun sıralama, hazır süzgeçler, CSV/Excel/SDF/PDF dışa aktarma. Hepsi internetsiz.
- **Güvenlik ve mevzuat (KKDİK / REACH / GHS):** açık maddenin GHS etiketi (piktogramlar, uyarı kelimesi, Türkçe H ve P ifadeleri), mevzuat durumu (SVHC, REACH Ek XVII kısıtlaması, KMÜT, kayıt), taşımacılık (UN numarası, sınıf, parlama noktası). 44.608 madde için resmî listelerden derlenmiş veri. **Depolama uyumluluğu** aracı; **madde uygunluk raporu (PDF)** ve **güvenlik bilgi formu (GBF) taslağı (PDF + Word)**; şirket bilgileri ayarları. Bilgi amaçlıdır.
- **Yerleştirme (protein–ligand):** on adımlı iş akışı — proteini hazırla (zincir/su/yabancı grup seçimi, pH’a göre protonasyon, polar hidrojen ekleme: hidrojen bağı vericisi sayısı 0’dan gerçek değerine çıkar), liganda açık molekülden, SMILES/addan ya da 2B çizimden al, 3B yapıya çevir, pH mikro-türünü seç, cepleri tara ya da kristal liganddan bölge al, arama kutusunu sahnede tutamaklarla ayarla, motoru çalıştır (iki skorlama, tam arama / yerel iyileştirme / yalnız skor, en çok 6 esnek yan zincir, iptal), pozları skor, RMSD, küme ve ligand verimiyle listele, en iyi pozu 3B’de temas çizgileriyle incele (kristal pozla karşılaştırma ve yeniden yerleştirme RMSD’si), etkileşimleri çözümleyip raporla (2B diyagram, CSV, PDF, projeye kayıt). Motor uygulamayla birlikte gelir, internetsiz ve çok iş parçacıklı çalışır. Yöntem, sayılar ve sınırlar: `docs/yerlestirme.md`. **Skor bir tahmindir; deneysel bağlanma afinitesi ya da biyolojik etkinlik değildir.**
- **Serbest enerji yüzeyi:** dosya istemez — molekülün adını yazmak ya da sahnede açık olması yeter; kareler, bütün değişkenler, havzalar ve yüzey kendiliğinden hesaplanır (niteliksel tarama olduğu ekranda ve raporda yazar). İsteğe bağlı olarak dışarıda hesaplanmış yörünge ve yapıdan (XTC, TRR, DCD, NetCDF, PDB, GRO …) seçilen bir ya da iki değişkenin (RMSD, dönme yarıçapı, uzaklık, burulma, temas, PCA, TICA, kullanıcı formülü …) serbest enerji yüzeyi — 2B kontur haritası, taban izdüşümlü 3B yüzey, 1B profil, havzalar, paylar, ΔG ve engeller. **Yüzeyde tıklanan noktanın yapısı 3B'de açılır.** Yansız histogram, ağırlıklandırma, metadinamik, şemsiye (WHAM/MBAR) ve uyarlanır sapma kuvveti; blok önyüklemesiyle %95 aralık, yakınsama denetimleri, her cümlesi sayısına bağlı yorum. Koşullar yan yana karşılaştırılır; PNG/SVG/PDF, CSV, JSON, HDF5, rapor ve ZIP çıktısı. Hesap ekranındaki dinamik işine metadinamik, şemsiye ve uyarlanır sapma kuvveti eklendi. Yöntem, doğrulama ve sınırlar: `docs/serbest-enerji.md`. **Yüzey bir kestirimdir; düzgün görünmesi yakınsadığını göstermez.**
- **Bileşik kaydı — ilaç/tıbbi bilgiler ve ölçülmüş spektrumlar:** açık bileşiğin endikasyonu, ilaç sınıfları, onaylı ürün ve eşdeğerlik kayıtları, klinik çalışma sayıları, uyarıları, etki hedefleri, etkileşimleri ve geliştirme aşaması bilgi panelinde bir kartta; yayımlanmış ¹H, ¹³C, 2B NMR, GC-MS/MS-MS/LC-MS/MALDI, IR, Raman ve UV ölçümleri ayrı bir pencerede — aile sekmeleri, kayıt listesi, tepe listesinden çizilen kendi grafiğimiz (genişletilmiş eğri, kestirilenle karşılaştırma) ve **kaynağın spektrum görseli** telif satırıyla. Bilgiler istek üzerine getirilir, bu bilgisayarda saklanır ve internetsizken de açılır; görseller uygulamayla dağıtılmaz. Rapora ve CSV'ye aktarılır. Ayrıntılar ve sınırlar: `docs/bilesik-bilgi.md`. **Bilgi amaçlıdır, tıbbi tavsiye değildir.**
- **ADMET çalışma ekranı:** açık molekül için fizikokimyasal özellikler, ilaç benzerliği süzgeçleri (beşler kuralı, ağızdan biyoyararlanım, nitelikli aralık, pasif emilim bölgesi, ilaç benzeri yapı, üçler kuralı), QED, çözünürlük, pKa/logD, yapısal uyarılar, deri geçirgenliği, merkezî sinir sistemi çok ölçütlü puanı ve sucul toksisite tek sayfada; emilim haritası ve özellik radarıyla. Satıra tıklayınca yöntem kartı açılır: nasıl hesaplandığı, kaynağı, sınırları ve uygulanabilirlik alanı. **Doğrulanmış yöntemi olmayan uç nokta sayı üretmez; "Hesaplanmadı" olarak nedeniyle listelenir.** 500 yapıya kadar toplu tarama, ısı haritası, CSV/JSON/PDF ve rapor çıktısı. Ayrıntılar ve sınırlar: `docs/admet.md`. **Kestirimdir; deneysel ölçüm ya da klinik karar değildir.**
- **Protein analizi:** dizi görüntüleyici (3B ile iki yönlü seçim, FASTA), hidrojen bağları ve tuz köprüleri, Ramachandran grafiği, bağlanma cebi tablosu (etkileşim türleri, CSV).
- **Etkileşim diyagramı:** seçili ligandın (seçim yoksa belgedeki bütün ligandların) çevresiyle kurduğu etkileşimleri 2B kâğıda çizer: 17 etkileşim türü, çözücü erişimi lekesi, cep çizgisi, taşınabilir etiket, simge ve açıklama kutusu. Diyagram açılınca ekranda yalnız 3B ve diyagram kalır, öbür paneller istenince açılır. Her ligand bir sekmedir; 2B ile 3B iki yönlü seçilir, 3B görünüm çizimle hizalanır, aynı simgeler 3B sahnede de görünür. 2B'de atom ve parça eklenip silinebilir (protein içindeki ligandda PDB dosyasına geri yazılır). Tür başına aç/kapa, uzaklık ve açı sınırları, renkler ayarlardan değişir; PNG, JPEG, BMP, SVG, TIFF, EPS, temas listesi CSV, rapora ve tabloya ekleme. Ölçütler ve yöntem: `docs/etkilesim-diyagrami.md`. Geometriktir, enerji hesabı değildir.
- **Karşılaştırma:** birden çok yapıyı sahneye ekleme, çakıştırma ve RMSD (proteinlerde dizi hizalaması + Cα, küçük moleküllerde ortak alt yapı).
- **Gösterim ve renk:** top-çubuk, çubuk, tel, Van der Waals, kurdele, kurdele + yan zincir, omurga izi; element, ikincil yapı, zincir, amino asit türü, polarite, hidrofobiklik, B-faktörü, gökkuşağı, tek renk; VDW/SAS/SES yüzeyleri.
- **2B formül:** açık formül, tam açık formül, çizgi-bağ ve ders kitabı tarzı karşılaştırma tablosu; PNG/SVG.
- **Ölçüm:** mesafe, açı, torsiyon. **Notlar** kartı.
- **Proje ve dışa aktarma:** `.molview` proje dosyası (yapılar, sahne, kamera, ölçümler, notlar); PNG 1×/2×/4× ve şeffaf arka plan, **STL** (3B yazıcı), **GLB** (renkli 3B model), **PDF rapor**.
- **Arayüz:** sekiz bölümlü ana pencere — adları yazan sekmeli araç şeridi, **Belge** ağacı (sorgulu arama), **Denetçi** ve Bilgi, **Geçmiş**, **Varlıklar**, **Animatör**, durum çubuğu ve sahne. Paneller iğnelenir, gizlenir, sürüklenerek boyutlanır; **komut arama (Ctrl+K)**, yön küpü, gezinme çubuğu, resimli ipuçları.
- **Sahne:** on iki seçim süzgeci ve seçim sorguları, **Taşı** ve **Bük** araçları, canlı (görsel) benzetim; işleme efektleri: **parlama (bloom)**, alan derinliği, zemin ızgarası, zemin gölgesi, derinlik sisi, ortam gölgesi, ölçek çubuğu.
- **Animatör:** zaman çizgisi, anahtar kareler, 34 efekt, 31 hız eğrisi; video, GIF ve kare kaydı; sunumlar proje dosyasında saklanır.
- **Uygulama:** ayarlar, Türkçe / İngilizce arayüz, hata günlüğü ve "Hata bildir", lisanslar ekranı, otomatik güncelleme, dosya ilişkilendirme (`.molview`, `.pdb`, `.sdf`, `.mol`, `.mol2`, `.xyz`, `.cif`).
- **Uygulama içi asistan:** bilgisayarda çalışan yapay zekâ; bütün ekranlara erişir ve kullanıcı isterse işlemi kendisi başlatır — molekül açma ve arama, özellik ve güvenlik, ADMET çalışması ve toplu tarama, hesap kurma/başlatma ve sonuç okuma, yerleştirme kurulumu–araması–pozları, açık molekülden serbest enerji örneklemesi ve yüzey okuma, etkileşim diyagramı, rapor ve protokol. Değerler yalnız araç sonuçlarından gelir; hesaplanmayan uç nokta "hesaplanmadı" diye bildirilir, kestirim ile ölçüm ayrılır (`docs/asistan-yetkileri.md`).

- **3B görüntü kalitesi:** yayın sahnesi (koyu yuvarlak zemin, ekran pikseliyle ana çizgi, kalın kurdele, cam yüzey), parlak malzeme (parlama, kenar koyulaşması, ortam payı), üst örnekleme ile keskin çizim, sık ızgaralı moleküler yüzey, yüksek bölüntülü kurdele ve küreler,
  ortam gölgesi ve netleştirme süzgeci; sahne büyüdükçe kendiliğinden ölçeklenir (**Ayarlar › İşleme › Görüntü kalitesi**;
  ayrıntı: [docs/goruntu-kalitesi.md](docs/goruntu-kalitesi.md)).

- **Yayın şekli:** her grafikte sütun genişliği (85 / 114 / 174 / 254 / 400 mm), çözünürlük ve punto ölçüsüne göre biçem;
  renk körlüğünde ölçülmüş altı renklik dizi, şekil denetimi (yazı, çizgi, renk ayrımı, eksen birimi, gösterge, renk skalası)
  ve a/b/c harfli çok panelli şekil kaydı (ayrıntı: [docs/yayin-sekli.md](docs/yayin-sekli.md)).

## Geliştirme

Gereksinim: Node.js 22+.

```bash
npm install
```

```bash
npm run build:editor
```

```bash
npm start
```

`npm install` RDKit.js, OpenChemLib ve 3Dmol.js'i `vendor/` içine kopyalar; `npm run build:editor` çizim tahtasını (`editor/`, Vite + React + Ketcher) `vendor/ketcher/` içine derler ve lisans listesini üretir.

Windows kurulum dosyası (`dist/` klasörüne):

```bash
npm run dist:win
```

GitHub'a gönderilen her değişiklikte `.github/workflows/windows.yml` Windows derlemesini otomatik yapar; dosyalar Actions sekmesinde "MolView-Windows" adıyla indirilebilir. **Yeni sürüm yayınlamak için `package.json` içindeki `version` alanını artırmak yeterli:** o sürüm henüz yayınlanmamışsa derleme GitHub Releases'e kurulum, taşınabilir sürüm ve `latest.yml` (otomatik güncelleme) olarak konur. Sürüm notları `build/release-notes.md`.

### Kod imzalama

Windows iş akışı, kod imzalama sertifikası sırları (`WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD`) tanımlıysa kurulum/çalıştırılabilir dosyaları kendiliğinden imzalar; tanımlı değilse derleme imzasız üretilir (mevcut davranış). İmzalama kullanıcıların gördüğü SmartScreen / "bilinmeyen yayımcı" uyarılarını azaltır. Sertifika edinme, bulut imzalama seçenekleri ve sırları ekleme adımları: [`build/IMZALAMA.md`](build/IMZALAMA.md).

### Testler

```bash
npm test
```

Birim testleri (`tests/unit`, Node'un yerleşik test aracı) kütüphane bütünlüğünü, 2B formül çizicisini, kaynak katmanını ve Türkçe çeviri kurallarını denetler. Uçtan uca testler (`tests/e2e`, Playwright ile gerçek Electron penceresi) uygulamayı açıp Görünüm panelindeki her denetimin görüntüyü değiştirdiğini, kütüphaneyi, 2B görünümü, dosya açmayı ve internetsiz çalışmayı sınar. Linux'ta ekran yoksa: `xvfb-run -a npm run test:e2e`. GitHub'da her gönderimde `.github/workflows/test.yml` ile otomatik çalışır.

### Kütüphaneye molekül eklemek

`tools/library_src/` altındaki uygun `.txt` dosyasına bir satır ekleyin (ör. `naproxen` ya da `ibuprofen | İbuprofen | Ağrı kesici`), sonra:

```bash
npm run build:library
```

```bash
npm run build:pack
```

### Yardımcı araçlar

| Komut | Ne yapar |
|---|---|
| `npm run vendor` | 3Dmol.js, RDKit.js, OpenChemLib ve yazı tiplerini `vendor/` ve `assets/fonts/` içine kopyalar (`npm install` sonrası kendiliğinden) |
| `npm run build:editor` | Çizim tahtasını (Ketcher) derler ve lisans listesini üretir |
| `npm run fetch:bulk` | Büyük ölçekli genişletme: PubChem bilgi başlıkları (gıda katkı sınıfları, tarım kimyasalları, pestisitler…), Wikidata (HMDB, DrugBank, ATC, doğal ürünler) ve RCSB aramasından her kategoriyi hedef sayıya tamamlar; PubChem literatür sayısına göre sıralar → `tools/library_src/07-toplu.txt` |
| `npm run fetch:xl` | Genişletilmiş kütüphanenin ham verisini indirir (toplu bileşik dosyaları, md5 doğrulamalı) → `tools/.cache/xl/raw` |
| `npm run build:xl` | Adayları süzer (tek bileşen, karbonlu, patlayıcı/kimyasal silah dışlama…), farmakolojik etki ve alt yapı kurallarıyla kütüphane bölümlerine dağıtır, hedef sayıya göre seçer ve paketler → `data/pack/xl.pak`, `xl-voc.pak`, `xl-t*.bin` (adlar), `xl-p*.bin` (dizin), `xl-c*.bin` (numaralar), `xl-s*.bin` (SMILES) |
| `npm run fetch:wikidata` | Wikidata'dan ATC ilaçları, E kodları ve kimyasal sınıfları çekip `tools/library_src/06-wikidata.txt` dosyasını üretir |
| `npm run build:library` | `tools/library_src/*.txt` listelerinden `js/data/library-ext.js` dosyasını üretir (PubChem'de doğrular, tekrarları ayıklar, Türkçe adları belirler) |
| `npm run build:pack` | Kütüphanedeki tüm yapıları indirip çevrimdışı paketi (`data/pack`) yeniden üretir; daha önce indirilenler önbellekten okunur |
| `python3 tools/validate_library.py` | Kütüphane girdilerini PubChem/RCSB'ye karşı doğrular |

## Proje yapısı

```
electron/        Ana süreç (pencere, menüler, diyaloglar, ayarlar, günlük, güncelleme, PDF) ve güvenli köprü
index.html       Arayüz iskeleti
css/             Stiller ve yerel yazı tipleri
js/app.js        Arayüz mantığı (arama, bilgi kartı, sahne, proje, dışa aktarma, ayarlar)
js/viewer.js     3Dmol.js üzerinde gösterim, renk, yüzey, etiket, ölçüm, vurgu ve sahne motoru
js/workbench.js  Araç şeridi, komut arama, durum çubuğu
js/dock-layout.js, js/resize.js  Panel ızgarası, iğneleme, boyutlama
js/scene-tree.js, js/inspector.js, js/history.js, js/assets.js  Belge, Denetçi, Geçmiş, Varlıklar panelleri
js/selection.js, js/move-tool.js, js/stage-tools.js, js/view-cube.js  Seçim, Taşı/Bük, sahne şeritleri, yön küpü
js/render-fx.js  Parlama, alan derinliği, ızgara, gölge, ölçek çubuğu
js/animator.js, js/anim-stage.js, js/animator-ui.js  Sunum modeli, sahneye uygulama, zaman çizgisi
js/mini-md.js  Canlı (görsel) benzetim
js/doc-extra.js  Belgeye bağlı gruplar, notlar, renkler, konformasyonlar, sunumlar
js/sources.js    PubChem / RCSB / CACTUS / çevrimdışı paket / yerel kimya motoru kaynakları
js/chem-*.js     Kimya motoru: RDKit.js + OpenChemLib (Web Worker'da)
js/protein*.js   Protein analizi (hesap + panel)
js/ix-*.js       Etkileşim diyagramı: tanıma (ix-detect), çözücü erişimi ve cep (ix-surface), 2B yerleşim (ix-layout), SVG çizim (ix-draw), sahne kurulumu (ix-scene), pencere (ix-designer), çizim araçları (ix-edit), renk/ayar/yardım pencereleri (ix-dialogs)
js/align.js      Çakıştırma (Horn/Kabsch), BLOSUM62 dizi hizalama
js/export3d.js   STL / GLB dışa aktarma
js/draw.js       Çizim tahtası (Ketcher) köprüsü
js/i18n*.js      Türkçe / İngilizce arayüz
editor/          Çizim tahtası alt projesi (Vite + React + Ketcher)
js/data/         Çekirdek kütüphane (elle), üretilen kütüphane (library-ext.js), kimya başvuru verileri
data/pack/       Çevrimdışı yapı paketi
vendor/          3Dmol.js
build/           Uygulama ikonu
tools/           Kütüphane, paket, doğrulama ve varlık kopyalama araçları
tools/library_src/  Kütüphane listeleri: satır başına bir molekül ("sorgu | Türkçe ad | açıklama")
```

## Veri kaynakları ve lisanslar

- [PubChem](https://pubchem.ncbi.nlm.nih.gov/) (NCBI), [RCSB Protein Data Bank](https://www.rcsb.org/), [NCI CACTUS](https://cactus.nci.nih.gov/), [Wikidata](https://www.wikidata.org/) (CC0; sınıflar ve Türkçe adlar)
- [3Dmol.js](https://3dmol.csb.pitt.edu/) (BSD-3-Clause), [RDKit](https://www.rdkit.org/) (BSD-3-Clause), [OpenChemLib](https://github.com/cheminfo/openchemlib-js) (BSD-3-Clause), [Ketcher](https://github.com/epam/ketcher) ve Indigo (Apache-2.0), Electron (MIT)
- Bütün üçüncü taraf lisansları uygulamada: **Yardım › Lisanslar ve kaynaklar**
- IBM Plex Sans/Mono ve Sora yazı tipleri (SIL Open Font License)
