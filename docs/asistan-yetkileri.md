# Asistanın yetkileri

Uygulamanın içindeki asistan (Mol, Ctrl+J) artık bütün ekranlara erişir: okuyabildiği her yerde
okur, kullanıcı isterse işlemi kendisi başlatır ve sonucu olduğu gibi aktarır. Bu belge neyi
yapabildiğini, neyi yapamadığını ve hangi sınırların her yanıtta geçerli olduğunu anlatır.

Tek doğru kaynak `js/assist-caps.js` dosyasındaki yetki haritasıdır. Araç tanımları
(`electron/ai/prompt.js`), arayüz araçları (`js/app.js` içindeki `M3D.assistTools`), ilerleme
etiketleri (`js/assistant.js`) ve betik konsolu (`js/script-api.js`) bu haritayla birlikte
denetlenir: `tests/unit/assist-caps.test.js` biri eksik kalırsa testi kırar.

## Nasıl çalışır

1. Kullanıcı bir şey ister.
2. Asistan ilgili aracı çağırır; araç uygulamanın kendi ekranını ve motorunu kullanır
   (ADMET çekirdeği, yerleştirme motoru, serbest enerji iş parçacığı, etkileşim tanıma…).
3. Yanıt yalnız araçtan dönen sayılara dayanır. Araç sonuç vermediyse asistan "bulunamadı" der.

İşlem yapan araçlar (ekranı değiştiren, dosya yazan ya da dakikalar süren) yalnız kullanıcı
açıkça isteyince çağrılır; asistan ne yaptığını tek cümleyle söyler.

## Ekran ekran yetkiler

Asistan bu listeyi kendisi de okuyabilir: **neler_yapabilirim** aracı aynı tabloyu döndürür.

| Ekran | Okur | Yapar |
|---|---|---|
| Yapı ve kütüphane | açık yapı, arama, benzerlik, alt yapı, özelliğe göre arama, karşılaştırma, protein özeti | molekül açma, sahneye ekleme, çakıştırma, görünüm ayarı, ekran değiştirme, kristal yapı |
| Özellik, güvenlik, karışım | tanımlayıcılar, güvenlik kaydı, toplu güvenlik, karışım sınıfı, depolama uygunluğu, çözelti/seyreltme/derişim, kütle spektrumu | — |
| ADMET | kısa ADMET kartı, toplu tarama | ADMET çalışma ekranını açıp bütün uç noktaları hesaplama |
| Hesap | yöntem önerisi, şablon, kuyruk, sonuç, tepkime enerjisi | iş kurma, iş başlatma, spektrum/orbital gösterme, dışa aktarma |
| Yerleştirme | pozlar, skorlar, kümeler, temaslar | ekranı kurma (protein + ligand + cep + kutu), arama başlatma |
| Serbest enerji | havzalar, paylar, ΔG, engeller, güvenilirlik denetimleri, yorum | açık molekülden örnekleme ve yüzey hesabı (dosya gerekmez) |
| Etkileşim diyagramı | temas listesi (tür, kalıntı, ligand atomu, uzaklık) | diyagramı kurma ve yenileme |
| Rapor, protokol, proje | rapor, boş alanlar, protokol, uygulama kaydı, çalışma alanı özeti ve araması | rapor/protokol oluşturma ve düzenleme, alan doldurma, tabloya ekleme, not, GBF, etiket, dışa aktarma, proje kaydetme/açma |

## Yeni araçlar

| Araç | Ne yapar | Sınırı |
|---|---|---|
| `neler_yapabilirim` | Yetki listesi; tek ekran da sorulabilir | — |
| `admet_calisma` | ADMET ekranını açar, bütün uç noktaları hesaplar; bölüm bölüm özet, kural süzgeçleri, yapı uyarıları | Yöntemi olmayan uç nokta "hesaplanmadı" döner; değer uydurulmaz |
| `admet_toplu` | En çok 60 yapıyı tarar, satır satır döndürür | Aynı sınırlar |
| `yerlestirme_kur` | Ekranı açar, proteini hazırlar (polar H, pH), ligandı hazırlar, cepleri tarar, kutuyu seçer | Arama başlatmaz |
| `yerlestirme_baslat` | Aramayı çalıştırır, ilk pozları döndürür | Dakikalar sürebilir; skor deneysel bağlanma afinitesi ya da etkinlik değildir |
| `yerlestirme_sonuc` | Pozlar, skorlar, kümeler, seçili pozun temasları; istenirse pozu 3B'de seçer | Temaslar geometriden tanınır |
| `serbest_enerji_ornekle` | Açık molekülü uygulama içi yalın kuvvet alanıyla örnekler, yüzeyi hesaplar | Niteliksel tarama: havzaların yeri ve sayısı okunur, engel ve ΔG nicel değildir |
| `serbest_enerji_sonuc` | Havzalar, paylar, ΔG, engeller, denetimler, kanıtlı yorum | Yüzeyden bağlanma gücü ya da tepkime düzeneği çıkarılmaz |
| `diyagram_olustur` | Açık karmaşık için 2B etkileşim diyagramını kurar | Temas tanıma geometriktir |
| `diyagram_oku` | Diyagramdaki temasların listesi | — |

`ekran_degistir` artık `admet`, `yerleştirme` (kenetlenme), `serbest-enerji`, `hesap`, `tablo`,
`rapor`, `protokol`, `çizim`, `3b`, `2b`, `yan-yana` adlarını tanır.

Çok adımlı iş için tek soruda izin verilen araç turu sayısı 16'dan 28'e çıkarıldı: "proteini
hazırla, ligandı yerleştir, pozları oku ve rapora ekle" gibi bir istek tek seferde biter.

## Her yanıtta geçerli kurallar

- Değerler yalnız araç sonuçlarından gelir; araç sonuç vermezse "bulunamadı" denir.
- Kestirim ile ölçüm ayrılır: ADMET, yerleştirme skoru ve örneklenmiş serbest enerji yüzeyi
  kestirimdir; deneysel veri değildir.
- İşlem yapan araçlar kullanıcı istemeden çağrılmaz; yapılan iş tek cümleyle bildirilir.
- Tıbbi, yasal ya da güvenlik kararı verilmez; kaynak ve sınır birlikte yazılır.

## Betik konsolu

Aynı araçlar betik konsolundan da çağrılır:

```js
await api.admetCalisma({ sorgu: 'kafein' });
await api.serbestEnerji.ornekle({ sure_ps: 20, kare: 500 });
await api.serbestEnerji.sonuc({ birim: 'kcal/mol' });
await api.yerlestirme.kur({ ligand: 'CCO' });
await api.diyagram.olustur();
```

## Sınırlar

- Asistan kullanıcı verisini dışarı göndermez; yerel kipte hiçbir istek ağa çıkmaz.
- Silme, üzerine yazma ve yayın gibi geri alınamaz işler için aracı yoktur.
- Hesap motoru kurulu değilse ya da ekran o sürümde yoksa araç açık bir hata döndürür.
