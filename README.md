# MolView

Organik kimya ve biyokimya için 3 boyutlu molekül görüntüleyici. Windows masaüstü uygulaması (Electron).

Bir molekülün Türkçe ya da İngilizce adını, SMILES gösterimini veya PDB kimliğini yazın; yapı 3B olarak açılır. Döndürebilir, farklı gösterimlerle inceleyebilir, mesafe/açı ölçebilir, görüntüsünü kaydedebilirsiniz.

## Özellikler (v0.2)

- **Arama:** Türkçe ad sözlüğü (kafein, glikoz, hemoglobin…), PubChem adı, SMILES, PubChem CID, PDB kimliği, RCSB ligand kodu (`ligand:HEM`). Yazarken öneri listesi.
- **Örnek kütüphanesi:** 10.442 yapı, 8 kategori: organik kimya (2092), biyokimya (2133), doğal ürünler (1038), gıda kimyası (1030), tarım ve çevre kimyası (1030), ilaçlar (1039), ATC sınıflamalı ilaç rehberi (1030) ve protein / nükleik asit yapıları (1050). Küçük moleküllerin hepsi ve elle seçilmiş 129 PDB yapısı **internetsiz** açılır (`data/pack`); toplu eklenen PDB yapıları RCSB'den çevrimiçi yüklenir.
- **Gösterim:** top-çubuk, çubuk, tel, Van der Waals, kurdele, kurdele + yan zincir, omurga izi.
- **Renklendirme:** element (CPK), ikincil yapı, zincir, amino asit türü, polarite, hidrofobiklik (Kyte–Doolittle), B-faktörü, gökkuşağı, tek renk. Her şema için lejant.
- **Yüzeyler:** Van der Waals, çözücü erişilebilir (SAS), moleküler (SES), opaklık ayarı.
- **Biyokimya araçları:** ligand vurgulama ve yakınlaştırma, bağlanma cebi (ligand çevresi 5 Å), su molekülleri.
- **Ölçüm:** mesafe (Å), bağ açısı, torsiyon açısı.
- **Bilgi paneli:** formül, mol kütlesi, XLogP, TPSA, H-bağı verici/alıcı, Lipinski beş kuralı, IUPAC adı, SMILES; PDB için yöntem, çözünürlük, zincir/kalıntı sayısı.
- **2B formül:** açık formül, tam açık formül, çizgi-bağ gösterimi ve ders kitabı tarzı karşılaştırma tablosu; PNG/SVG olarak kaydetme.
- **Arayüz:** açık tema; 3B, 2B ve yan yana görünüm.
- **Masaüstü:** Türkçe menüler, `.pdb/.sdf/.mol/.mol2/.xyz/.cif` dosyalarına çift tıklayınca açılma, PNG ve yapı dosyası olarak kaydetme, klavye kısayolları (F1).

## Geliştirme

Gereksinim: Node.js 22+.

```bash
npm install
```

```bash
npm start
```

Windows kurulum dosyası (`dist/` klasörüne):

```bash
npm run dist:win
```

GitHub'a gönderilen her değişiklikte `.github/workflows/windows.yml` Windows derlemesini otomatik yapar; dosyalar Actions sekmesinde "MolView-Windows" adıyla indirilebilir. `v0.2.0` gibi bir etiket gönderildiğinde kurulum dosyaları Releases sayfasına da konur.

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
| `npm run vendor` | 3Dmol.js ve yazı tiplerini `vendor/` ve `assets/fonts/` içine kopyalar (bağımlılık sürümü değişince) |
| `npm run fetch:bulk` | Büyük ölçekli genişletme: PubChem bilgi başlıkları (gıda katkı sınıfları, tarım kimyasalları, pestisitler…), Wikidata (HMDB, DrugBank, ATC, doğal ürünler) ve RCSB aramasından her kategoriyi hedef sayıya tamamlar; PubChem literatür sayısına göre sıralar → `tools/library_src/07-toplu.txt` |
| `npm run fetch:wikidata` | Wikidata'dan ATC ilaçları, E kodları ve kimyasal sınıfları çekip `tools/library_src/06-wikidata.txt` dosyasını üretir |
| `npm run build:library` | `tools/library_src/*.txt` listelerinden `js/data/library-ext.js` dosyasını üretir (PubChem'de doğrular, tekrarları ayıklar, Türkçe adları belirler) |
| `npm run build:pack` | Kütüphanedeki tüm yapıları indirip çevrimdışı paketi (`data/pack`) yeniden üretir; daha önce indirilenler önbellekten okunur |
| `python3 tools/validate_library.py` | Kütüphane girdilerini PubChem/RCSB'ye karşı doğrular |

## Proje yapısı

```
electron/        Ana süreç (pencere, menüler, dosya diyalogları) ve güvenli köprü (preload)
index.html       Arayüz iskeleti
css/             Stiller ve yerel yazı tipleri
js/app.js        Arayüz mantığı
js/viewer.js     3Dmol.js üzerinde gösterim, renk, yüzey, etiket ve ölçüm motoru
js/sources.js    PubChem / RCSB / CACTUS / çevrimdışı paket kaynakları
js/data/         Çekirdek kütüphane (elle), üretilen kütüphane (library-ext.js), kimya başvuru verileri
data/pack/       Çevrimdışı yapı paketi
vendor/          3Dmol.js
build/           Uygulama ikonu
tools/           Kütüphane, paket, doğrulama ve varlık kopyalama araçları
tools/library_src/  Kütüphane listeleri: satır başına bir molekül ("sorgu | Türkçe ad | açıklama")
```

## Yol haritası

1. **Molekül çizme ve düzenleme:** 2B çizim tahtası, çizileni anında 3B'ye çevirme, atom/bağ düzenleme.
2. **İleri protein analizi:** amino asit dizi görüntüleyici, hidrojen bağları, Ramachandran grafiği, zincir ve kalıntı seçimi.
3. **Karşılaştırma ve proje:** iki molekülü yan yana veya üst üste görme, oturumu kaydedip açma, rapor ve görsel dışa aktarma.

## Veri kaynakları ve lisanslar

- [PubChem](https://pubchem.ncbi.nlm.nih.gov/) (NCBI), [RCSB Protein Data Bank](https://www.rcsb.org/), [NCI CACTUS](https://cactus.nci.nih.gov/), [Wikidata](https://www.wikidata.org/) (CC0; sınıflar ve Türkçe adlar)
- [3Dmol.js](https://3dmol.csb.pitt.edu/) (BSD-3-Clause, `vendor/3Dmol-LICENSE.txt`)
- IBM Plex Sans/Mono ve Sora yazı tipleri (SIL Open Font License)
