# ADMET çalışma ekranı — depo incelemesi ve uygulama planı

Kullanıcının verdiği ana görev belgesi (ADMET Prediction Studio master prompt) bu depoya uyarlanmıştır.
Belge React/TypeScript + Python arka uç varsayıyor; bu depo sade JavaScript (IIFE, `M3D` ad alanı) bir
Electron uygulamasıdır. Mimari, var olan ekran kalıplarına göre yazılır; belgedeki **bilimsel kurallar
aynen** uygulanır.

## 1. Bugün depoda ne var

| Yetenek | Yer | Durum |
|---|---|---|
| RDKit tanımlayıcıları (MW, TPSA, WLOGP=Crippen, HBD/HBA, dönebilen bağ, halka, Fsp³, MR, LabuteASA, kappa/chi, stereomerkez) | `js/chem-core.js: descriptors()` | Hazır |
| QED (Bickerton 2012, ADS parametreleri) | `chem-core.js: qedScore()` | Hazır |
| ESOL çözünürlük (Delaney) | `chem-core.js: profile()/predictHazard()` | Hazır |
| Lipinski, Veber, Egan (emilim), basit KBB sezgiseli | `chem-core.js: predictHazard()` | Hazır, kartta |
| PAINS (480 SMARTS) + QED yapısal uyarıları (116) | `data/rules/alerts.json` | Hazır |
| Genotoksisite uyarıları (Benigni-Bossa/ISS, 18 kural, mekanizmalı) | `chem-core.js: GENOTOX_ALERTS` | Hazır |
| Sucul akut toksisite (EPA ECOSAR temel narkoz) + biyobirikim ön-elemesi | `chem-core.js: aquaticAcute()` | Hazır |
| pKa, mikro-tür, logD(pH), izoelektrik nokta | `js/pka.js` (`PKa.logD`, `PKa.scan`) | Hazır, ADMET'e bağlanacak |
| İlaç benzerliği radar grafiği (6 eksen, Daina 2017 aralıkları) | `js/radar.js` | Hazır, genişletilecek |
| Toplu analiz (CSV/SDF içe aktarma, sütun hesabı, süzme, grafik) | `js/table.js`, `chem-worker.js: profileBatch` | Hazır, ADMET sütunları eklenecek |
| "Tahmini zararlılık ve ADMET" kartı | `js/app.js: renderPredict()`, `#predict-card` | Hazır, ekrana bağlanacak |
| Sayfa kalıbı: sol 3B sahne + sağ sayfa + simge çubukları | `js/fel-studio.js`, `js/ix-designer.js` | Örnek alınacak |

**Sonuç:** Fizikokimyasal ve kural tabanlı katman büyük ölçüde var; eksik olan (a) uç nokta kayıt defteri
ve kanıt (provenance) katmanı, (b) bunları tek ekranda toplayan çalışma alanı, (c) toplu tarama/karşılaştırma
görselleri, (d) dışa aktarma ve model kartları.

## 2. Bilimsel kapsam kararı (en önemli bölüm)

Ana görev belgesinin 2. kuralı: *çalışan model ya da doğrulanmış yöntem yoksa sonuç `Hesaplanmadı`
gösterilir; yer tutucu gerçek sonuç gibi sunulmaz.* Bu uygulamada **eğitilmiş ADMET ML modeli
yoktur**: model ağırlıkları kısıtlı/izinli lisanslarla gelir, kuruluma konmaz ve çevrimiçi servise
kullanıcı verisi gönderilmez. Bu yüzden uç noktalar üç sınıfa ayrılır ve arayüzde **ayrı rozetlerle**
gösterilir:

1. **Doğrudan hesap** (`descriptor`): yapıdan kesin hesaplanır. Belirsizlik yoktur, model sürümü
   kitaplık sürümüdür.
2. **Yayımlanmış kural/denklem** (`rule`, `equation`): katsayıları ve eşikleri yayımlanmış, şeffaf
   yöntem. Her biri kaynağıyla, uygulanabilirlik alanıyla ve yayımlanmış hata payıyla gösterilir.
3. **Model yok** (`unavailable`): uç nokta tanımı, birimi ve neden hesaplanmadığı yazılır. Sayı
   üretilmez, sıfır gösterilmez, renk verilmez.

İlk sürümde hesaplanacaklar (hepsi yayımlanmış ve denetlenebilir):

- **Fizikokimyasal:** formül, kütle (ortalama/tam), ağır atom, atom, bağ, formal yük, HBD, HBA, TPSA,
  WLOGP, molar kırılma, dönebilen bağ, halka, aromatik halka, Fsp³, heteroatom, stereomerkez, LabuteASA,
  QED, ESOL log S, logD(pH) (kendi pKa kestirimimizden), izoelektrik nokta.
- **İlaç benzerliği:** Lipinski, Veber, Ghose, Egan, Muegge, kurşun benzerliği, parça kuralı (Ro3),
  PAINS, yapısal uyarılar, genotoksisite uyarıları, reaktif grup uyarıları.
- **Emilim:** Egan emilim bölgesi, Veber oral uygunluk, deri geçirgenliği log Kp (Potts-Guy).
- **Dağılım:** MSS çok ölçütlü puanı (Wager 2010, 0–6), TPSA/HBD temelli MSS göstergeleri, logD.
- **Metabolizma:** reaktif metabolit uyarıları (yapısal, mekanizmalı).
- **Atılım:** yok (aşağıya bakınız).
- **Toksisite:** genotoksisite uyarıları, sucul akut kategori (ECOSAR), biyobirikim/BCF (Veith regresyonu).

**Model olmadığı için `Hesaplanmadı` kalacaklar** (her biri ekranda nedeniyle listelenir): Caco-2,
MDCK, PAMPA, HIA yüzdesi, biyoyararlanım F, P-gp taşınan/engelleyen, plazma proteinine bağlanma,
VDss, serbest kesir, kan-beyin bariyeri olasılığı, bütün CYP alt tipleri (taşınan/engelleyen),
mikrozomal kararlılık, klirens, yarı ömür, OCT2/OAT/MATE, hERG, DILI, Ames olasılığı, karsinojenite,
LD50, MTD, deri duyarlılaştırma, solunum toksisitesi, Tox21 çekirdek reseptör/stres yanıtı uçları.

Bu liste arayüzde de görünür: kullanıcı neyin neden yok olduğunu görür. Sonraki aşamada, lisansı
uygun ve yeniden dağıtılabilir bir veri kümesiyle kendi modelimizi eğitip eklemek mümkündür; bu
ayrı bir iştir ve doğrulama raporu olmadan açılmaz.

## 3. Mimari

```
js/admet-endpoints.js   Uç nokta kayıt defteri: kimlik, ad, kategori, tür, birim, yöntem, kaynak,
                        eşik + eşiğin kaynağı, risk yönü, uygulanabilirlik alanı tanımı, durum.
js/admet-core.js        Saf hesap: tanımlayıcı + kural + denklem → PredictionResult dizisi
                        (değer, birim, sınıf, belirsizlik, AD, model kimliği/sürümü, uyarılar).
js/admet-studio.js      Ekran: sol molekül özeti (2B yapı, kimlikler, radar), sağ açılır bölümler,
                        üstte durum/sürüm/eylemler. Sayfa kalıbı diyagram/serbest enerji ekranı gibi.
js/admet-charts.js      Radar (genişletilmiş), emilim haritası (WLOGP–TPSA, yayımlanmış eşik çizgileri),
                        uç nokta ısı haritası, toksisite profili, karşılaştırma dağılımı.
js/admet-export.js      CSV, JSON, SDF, rapor bölümü, PDF.
css/admet.css           Ekranın biçimi (yalnız açık tema).
data/rules/admet.json   Yeni SMARTS kümeleri (reaktif metabolit, ek uyarılar) — sürümlü.
```

Hesap iş parçacığı: tek molekül için doğrudan `ChemEngine` çağrıları (milisaniyeler), toplu tarama
için `chem-worker.js: profileBatch` genişletilir (ilerleme, iptal, molekül başına durum).

## 4. Ekran yerleşimi

- Görünüm sekmelerine **ADMET** düğmesi; `#admet-pane`. Açılınca yan paneller gizlenir (diyagram ve
  serbest enerji ekranlarındaki kural), istenirse geri açılır.
- **Sol sütun (320–380 px):** 2B yapı (3B'ye geçilebilir), ad/etiket, kanonik SMILES, InChIKey, formül,
  kütle, formal yük, stereomerkez, girdi kaynağı, doğrulama durumu, radar grafiği, "Çizim tahtasında aç",
  "SMILES kopyala", "SDF indir".
- **Sağ sütun:** kanonik SMILES satırı + CSV; sonra açılır bölümler: Fizikokimyasal, İlaç benzerliği,
  Emilim, Dağılım, Metabolizma, Atılım, Toksisite, Güven ve uygulanabilirlik alanı, Kanıt, Öneriler.
  Her bölüm başlığında "hesaplanan / toplam" sayacı; eksikler ayrı rozet.
- **Satır:** uç nokta adı, sonuç, birim, durum, belirsizlik, AD, model, bilgi ipucu. Tıklanınca kanıt
  çekmecesi (yöntem, kaynak, eşik kaynağı, sınırlar) açılır.
- **Toplu tarama sekmesi:** CSV/SDF içe aktarma, iş kuyruğu, sonuç tablosu, ısı haritası, dağılım
  grafiği, seçim (kement) ve karşılaştırma.

## 5. İş sırası

| Adım | İçerik | Biter |
|---|---|---|
| D1 | Kayıt defteri + çekirdek hesap (`admet-endpoints.js`, `admet-core.js`) ve birim testleri | Uç noktalar metadata ile, kaynaklı |
| D2 | Ekran iskeleti: görünüm düğmesi, pane, sol özet, sağ açılır bölümler, durum rozetleri | Gerçek değerler ekranda |
| D3 | Grafikler: radar, emilim haritası, toksisite profili | Gerçek veriden, eksen ve kaynak yazılı |
| D4 | Toplu tarama, ısı haritası, karşılaştırma, seçim eşzamanlaması | Çoklu bileşik |
| D5 | Dışa aktarma (CSV/JSON/SDF/PDF), rapor bölümü, proje alanı, etkinlik günlüğü | Kanıt korunur |
| D6 | Model kartları ve doğrulama sayfası, "neden hesaplanmadı" listesi | Her sonuçtan erişilir |
| D7 | Çeviri (EN), belgeler (`docs/admet.md`), bütün testler, ekran görüntüleri | Yeşil |

## 6. Kurallar (bu işte de geçerli)

- Arayüzde yabancı program/veritabanı adı geçmez; bilimsel kaynaklar yazar-yıl-dergi olarak anılır
  (uygulamanın başka yerlerinde olduğu gibi).
- Yalnız açık tema. Kırmızı/yeşil yalnız eşiği ve kaynağı belli olan durumlar için; eşik yoksa renk yok.
- Eksik değer sıfır gösterilmez; `0`, `ölçülmedi`, `hesaplanmadı` ve `eşik altı` ayrı durumlardır.
- Sonuçlar tahmindir: deneysel veri, klinik karar ya da ilaç güvenliği sonucu değildir. Bu not kartta,
  CSV başlığında ve raporun en üstünde yazar.
- Yeni bağımlılık yok; kurulum büyümez; model ağırlığı paketlenmez.
