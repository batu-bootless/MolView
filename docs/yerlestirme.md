# Yerleştirme (protein–ligand)

Bu belge uygulamanın yerleştirme çalışma alanının yöntemini, sayılarını ve sınırlarını anlatır.
Arayüzdeki adımlar burada aynı sırayla geçer.

> **Sonuçlar tahmindir.** Yerleştirme skoru deneysel bağlanma afinitesi (K_d, K_i, IC50) ya da
> biyolojik etkinlik değildir. Aynı hedefte, benzer büyüklükteki ligandlar için kaba bir sıralama
> verir; farklı hedefler ya da çok farklı büyüklükteki moleküller arasında karşılaştırılamaz.
> Deneysel doğrulamanın yerini tutmaz.

## 1 · Hazırlanmış protein

PDB okunur ve özeti çıkarılır: zincirler, altloc'lar, kristal suyu, yabancı gruplar, zincir
kopuklukları, eksik yan zincir atomları, metaller. Seçenekler: zincir, altloc (en yüksek işgal),
su (at / cepte kalanlar / koru), yabancı grup, metalleri koru, pH.

**Polar hidrojen neden şart.** Yerleştirme motoru bir ağır atomu ancak komşusunda polar hidrojen
varsa hidrojen bağı **vericisi** sayar. Hidrojensiz bir kristal yapıda bu yüzden protein tarafında
hiç verici bulunmaz: omurga N–H, Lys, Arg, Trp, Ser/Thr/Tyr hidrojen bağları skora hiç girmez.
Hazırlık bu hidrojenleri standart geometriyle yerleştirir:

| Bağ | Uzunluk | Açı / yön |
|---|---|---|
| N–H (omurga) | 1,01 Å | önceki C=O ve CA yönlerinin bileşkesinin tersi (prolinde yok) |
| N–H (yan zincir) | 1,01 Å | Lys NZ üç H tetrahedral, Arg NE/NH düzlemsel, Asn/Gln NH₂ düzlemsel, Trp NE1 halka düzleminde |
| O–H | 0,97 Å | 109,5° (Tyr halka düzleminde), dönebilen O–H 15°'lik taramayla en çok hidrojen bağı veren açıya |
| S–H | 1,34 Å | 109,5° |

Dönebilen O–H ve NH₃⁺ için 24 adımlık (15°) tarama yapılır; her açı, 2,3–3,6 Å uzaklıktaki
alıcılara göre düzgün bir puanla değerlendirilir (keskin açı eşiği yoktur, bu yüzden en iyi açı
komşuluğa göre sürekli değişir). Kristal suları da alıcı sayılır.

**His tautomeri:** ND1 ve NE2 çevresindeki alıcı/verici dağılımına göre HID ya da HIE; iki komşu
alıcı varsa ya da pH düşükse HIP (çift protonlu, +1).

**pH durumları:** Asp/Glu (ASH/GLH), Lys (LYN), Cys (CYM, disülfürde CYX), His (HID/HIE/HIP) ve
N/C uçları seçilen pH'a göre belirlenir; hazırlık günlüğünde tek tek yazar.

Ölçülen etki (hazırlıktan önce → sonra, hidrojen bağı vericisi sayısı): 1AZM 0 → 43, 3POZ 0 → 94,
3S8L 0 → 55. Hazırlık 3POZ için ~13 ms sürer.

## 2-4 · Ligand, 3B yapı, protonasyon

Kaynaklar: açık molekül, SMILES/ad, 2B çizim tahtası, kütüphane. 3B yapı kurulur ve enerjisi
düşürülür; isteğe bağlı 2/4/8 halka konformeri üretilir (hepsi yerleştirilip tek listede birleşir).
pH'a göre mikro-tür seçilir: karboksil −1, alifatik amin +1 vb.; hidrojen sayısı ve biçimsel yük
buna göre düzeltilir. Panelde ağır atom sayısı, dönebilen bağ sayısı, kütle ve net yük görünür.
10'dan çok dönebilen bağda uyarı çıkar.

## 5 · Aktif bölge

Izgara tabanlı cep bulucu (kendi kodumuz): 0,8 Å ızgara, protein atomlarının van der Waals
yarıçapı + 1,4 Å içindeki noktalar dolu sayılır. Boş noktalarda yedi doğrultuda (3 eksen +
4 köşegen) "protein–boşluk–protein" taraması yapılır; en az 5 doğrultuda gömülü olan noktalar cep
sayılır, 6 komşuluklu bağlı bileşen kümelemesiyle ayrılır ve hacme göre sıralanır. Her cebin 5 Å
içindeki çeper kalıntıları listelenir.

Ölçümler: yapay 10 Å kabuk → hacim 1253,9 Å³ (beklenen 1376, −%9), merkez sapması 0,02 Å, 82 ms;
1AZM'de birinci cep kristal ligandının 13/13 atomunu kapsar (51 ms); 3POZ'da 38/38 (68 ms);
10 000 atomlu küresel protein 189 ms.

Kristal ligandı olan yapılarda "Kristal liganddan" düğmesi bölgeyi doğrudan ligandın çevresinden
alır (ligand + 4 Å).

## 6 · Arama kutusu

Izgara aralığı 0,375 Å; nokta sayısı her eksende `ceil(kenar / aralık)`. Kutu sahnede tel çerçeve
olarak görünür; altı yüz tutamağı sürüklenerek büyütülüp küçültülür (karşı yüz yerinde kalır,
Alt ile iki yüz birden, 0,5 Å adım, 6–40 Å sınırı), merkez tutamağı kutuyu taşır. Uyarılar:
hacim > 27 000 Å³ (motorun kendi eşiği), en dar kenar < ligandın en uzun ekseni + 2 Å, ligand
atomu kutu dışında, kutu cebe sığdırılmışın üç katından büyük, öntanımlı olmayan ızgara aralığı.

## 7 · Motor

Gömülü WebAssembly yerleştirme motoru (Apache-2.0, uygulamayla birlikte gelir; ek kurulum yok).
Varsayılanlar: titizlik 8, poz sayısı 9, enerji aralığı 3 kcal/mol, en küçük RMSD 1 Å, ızgara
aralığı 0,375 Å, tohum 42 (yinelenebilirlik için; rastgele de seçilebilir). İş parçacığı sayısı
titizliği aşmayacak şekilde kırpılır.

**Skor terimleri.** Yüzey uzaklığı *d* = *r* − (R₁+R₂) üzerinden beş terim toplanır: iki Gauss
çekimi, itme (d < 0), hidrofobik temas ve hidrojen bağı (verici–alıcı çiftinde). Son skor,
dönebilen bağ sayısına bağlı bir bölenle düzeltilir; panelde "burulma cezası" olarak görünür.
İkinci skorlama seçeneği (arayüzde "yüzey uyumlu") daha dar Gauss ve ayrı yarıçap tablosu kullanır.

**Kipler:** tam arama, yerel iyileştirme (verilen konumdan başlayıp en yakın en düşük noktaya iner),
yalnız skor (kutu gerekmez; terim dökümünü verir).

**Esnek yan zincirler:** seçilen en çok 6 kalıntının yan zinciri ayrı bir dosyada, CA kökünden
başlayan burulma ağacıyla hareketli bırakılır; halka içindeki bağlar dönebilir sayılmaz, omurga
rijit tarafta kalır. Her esnek kalıntı aramayı yavaşlatır.

Arama sürerken ilerleme çubuğu dolar ve iptal edilebilir; iptalde o ana kadar yazılmış pozlar
listelenir.

## 8 · Pozlar ve skorlar

Tabloda poz numarası, **tahmini skor** (kcal/mol), en iyi poza göre RMSD alt/üst sınırı, küme ve
ligand verimi (skor / ağır atom) bulunur. Kümeleme kendi kodumuzdur: ağır atom RMSD'si 2 Å'dan
yakın pozlar aynı kümededir, küme temsilcisi en iyi pozdur. RMSD simetri düzeltmelidir: her atom
aynı elementten en yakın atomla eşlenir (Macar yöntemi), böylece benzen halkasının dönmesi 0 Å
verir. Seçili poz için moleküller arası, molekül içi ve burulma terimleri ile kutu kenarına
uzaklık yazılır; poz kutu kenarına 1 Å'dan yakınsa uyarı çıkar.

## 9 · 3B inceleme

Poz PDBQT'si, hazırlanmış ligandın mol dosyasına geri yazılır: bağlar ve bağ mertebeleri korunur,
apolar hidrojenler komşu atomlardan kurulan yerel çerçeveyle (Kabsch çakıştırması) geri konur
(sapma < 0,05 Å). Böylece sahnede doğru bağlar, 2B diyagramda doğru kimya görünür.

Sahnede: protein kurdele, seçili cep noktaları, kutu, poz (yeşil ek yapı) ve temas çizgileri.
Ok tuşlarıyla pozlar arasında gezilir. Kristal ligandı olan yapılarda poz onunla karşılaştırılır:
**yeniden yerleştirme RMSD'si** (simetri düzeltmeli) panelde yazar; kristal poz sarı olarak sahneye
bindirilebilir.

## 10 · Etkileşim çözümlemesi ve rapor

Seçili poz + hazırlanmış protein, uygulamanın etkileşim tanıma katmanından geçirilir (17 tür:
hidrojen bağı, iyonik, metal, halojen, karbonil, hidrofobik, aromatik, π etkileşimleri, çakışma…).
Temas listesi panelde görünür, 2B diyagram ekranında çizilir, CSV olarak kaydedilir. PDF rapor
hazırlık özetini (hangi zincir, su/yabancı grup, kaç polar hidrojen, kaç verici), bölgeyi, kutuyu,
motor ayarlarını, poz tablosunu ve en iyi pozun temaslarını içerir; en üstte sonuçların tahmin
olduğu uyarısı yazar. Koşu, projeye `yerlestirme` alanı olarak kaydedilir (eski sürümler bu alanı
görmezden gelir).

## Sınırlar

- Skor deneysel afinite değildir; sıralama bile her zaman doğru değildir.
- Protein rijittir (seçili yan zincirler dışında); büyük konformasyon değişimleri modellenmez.
- Çözücü açıkça modellenmez; kristal suları isteğe bağlı tutulur.
- Metal koordinasyonu ve kovalent bağlanma özel olarak ele alınmaz.
- Eksik yan zincir atomları olan kalıntılar hazırlıkta uyarı olarak bildirilir, tamamlanmaz.
- Entropi, tautomer dengesi ve pH etkisi yaklaşık ele alınır.

## Kaynaklar (yöntem)

- Trott, O.; Olson, A. J. *J. Comput. Chem.* **2010**, 31, 455–461 (arama ve skor terimleri).
- Eberhardt, J.; Santos-Martins, D.; Tillack, A. F.; Forli, S. *J. Chem. Inf. Model.* **2021**, 61, 3891–3898.
- Quiroga, R.; Villarreal, M. A. *PLoS ONE* **2016**, 11, e0155183 (ikinci skorlama).
- Hendlich, M.; Rippmann, F.; Barnickel, G. *J. Mol. Graph. Model.* **1997**, 15, 359–363 (cep ızgarası).
- Kabsch, W. *Acta Crystallogr. A* **1976**, 32, 922–923 (çakıştırma).
