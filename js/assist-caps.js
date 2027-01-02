/*
 * Asistanın yetki haritası (M3D.AssistCaps): hangi ekranda ne yapabilir, hangi araçla, hangi sınırla.
 * Tek doğru kaynak budur: araç listesi (electron/ai/prompt.js), arayüz araçları (M3D.assistTools) ve
 * belge bununla denetlenir. Saf veri + küçük yardımcılar; DOM ve ağ yok.
 *
 *   GROUPS                 → [{ id, ekran, ad, ne, araclar:[{ ad, tur, ozet, sinir? }] }]
 *   list()                 → bütün araçlar düz liste: { ad, tur, grup, ekran, ozet, sinir }
 *   names()                → araç adları
 *   byName(ad)             → bir aracın kaydı
 *   acting()               → uygulamada bir şey değiştiren araçların adları (onay ister)
 *   summary({ lang })      → asistanın "neler yapabilirim" yanıtı için özet ağaç
 *
 * tur: 'oku' (yalnız okur/hesaplar) · 'islem' (uygulamada bir şey değiştirir ya da uzun iş başlatır)
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const GROUPS = [
    {
      id: 'yapi', ekran: '3B ve 2B', ad: 'Yapı ve kütüphane', ne: 'Molekülü bulmak, açmak, okumak ve karşılaştırmak',
      araclar: [
        { ad: 'acik_yapi', tur: 'oku', ozet: 'Açık molekül ve proje bilgisi' },
        { ad: 'molekul_ara', tur: 'oku', ozet: 'Ad, CAS ya da SMILES ile arama' },
        { ad: 'molekul_ac', tur: 'islem', ozet: 'Molekülü 3B görüntüleyicide açar' },
        { ad: 'benzer_ara', tur: 'oku', ozet: 'Parmak izine göre benzer moleküller' },
        { ad: 'alt_yapi_ara', tur: 'oku', ozet: 'Alt yapı (SMARTS) araması' },
        { ad: 'ozellige_gore_ara', tur: 'oku', ozet: 'Kütle, logP, halka gibi ölçütlerle arama' },
        { ad: 'molekul_karsilastir', tur: 'oku', ozet: 'İki molekülün özelliklerini yan yana koyar' },
        { ad: 'kristal_yapi', tur: 'islem', ozet: 'Deneysel kristal yapısını getirir' },
        { ad: 'protein_analiz', tur: 'oku', ozet: 'Zincir, kalıntı, ligand ve ikincil yapı özeti' },
        { ad: 'sahneye_ekle', tur: 'islem', ozet: 'Sahneye ikinci bir yapı ekler' },
        { ad: 'cakistir', tur: 'islem', ozet: 'Açık yapıları çakıştırır (RMSD)' },
        { ad: 'gorunum_ayarla', tur: 'islem', ozet: 'Gösterim, renk, etiket, yüzey ayarları' },
        { ad: 'ekran_degistir', tur: 'islem', ozet: 'Ekranlar arasında geçiş' },
      ],
    },
    {
      id: 'ozellik', ekran: 'Bilgi panelleri', ad: 'Özellik, güvenlik ve karışım', ne: 'Hesaplanan özellikler, güvenlik kaydı, karışım ve çözelti',
      araclar: [
        { ad: 'ozellik_hesapla', tur: 'oku', ozet: 'Kütle, logP, TPSA, pKa, çözünürlük gibi tanımlayıcılar' },
        { ad: 'guvenlik_bilgisi', tur: 'oku', ozet: 'Paketlenmiş güvenlik ve mevzuat kaydı' },
        { ad: 'toplu_guvenlik', tur: 'oku', ozet: 'Birden çok madde için güvenlik özeti' },
        { ad: 'karisim_siniflandir', tur: 'oku', ozet: 'Karışımın sınıflandırması' },
        { ad: 'depolama_uyumlulugu', tur: 'oku', ozet: 'Birlikte depolama uygunluğu' },
        { ad: 'cozelti_hazirla', tur: 'oku', ozet: 'Çözelti hazırlama hesabı' },
        { ad: 'seyreltme', tur: 'oku', ozet: 'Seyreltme hesabı' },
        { ad: 'derisim_cevir', tur: 'oku', ozet: 'Derişim birimi çevirisi' },
        { ad: 'kutle_spektrumu', tur: 'oku', ozet: 'İzotop örüntüsü ve parçalanma' },
      ],
    },
    {
      id: 'admet', ekran: 'ADMET', ad: 'ADMET ve ilaç benzerliği', ne: 'Emilim, dağılım, metabolizma, atılım ve toksisite kestirimleri',
      araclar: [
        { ad: 'admet_tahmin', tur: 'oku', ozet: 'Kısa ADMET özeti (bilgi panelindeki kart)', sinir: 'Hesaplamalı kestirim; deneysel ölçüm değildir.' },
        { ad: 'admet_calisma', tur: 'islem', ozet: 'ADMET çalışma ekranını açar ve bütün uç noktaları hesaplar', sinir: 'Yöntemi olmayan uç noktalar "hesaplanmadı" diye döner; değer uydurulmaz.' },
        { ad: 'admet_toplu', tur: 'oku', ozet: 'Birden çok yapı için ADMET taraması', sinir: 'Aynı sınırlar toplu taramada da geçerlidir.' },
      ],
    },
    {
      id: 'hesap', ekran: 'Hesap', ad: 'Kuantum ve dinamik hesaplar', ne: 'İş kurmak, başlatmak, kuyruğu ve sonuçları okumak',
      araclar: [
        { ad: 'kuantum_hesap', tur: 'oku', ozet: 'Hangi hesabın uygun olduğunu anlatır' },
        { ad: 'hesap_rehberi', tur: 'oku', ozet: 'Soruya uyan hesap şablonunu bulur' },
        { ad: 'hesap_kur', tur: 'islem', ozet: 'Hesap ekranında işi kurar' },
        { ad: 'hesap_baslat', tur: 'islem', ozet: 'Kurulan işi başlatır', sinir: 'Kullanıcı açıkça istemeden çağrılmaz.' },
        { ad: 'hesap_durumu', tur: 'oku', ozet: 'Kuyruk ve ilerleme' },
        { ad: 'hesap_sonucu', tur: 'oku', ozet: 'Biten işin sonuçları' },
        { ad: 'spektrum_goster', tur: 'islem', ozet: 'Hesaplanmış spektrumu açar' },
        { ad: 'orbital_goster', tur: 'islem', ozet: 'Orbital ya da yoğunluk yüzeyini gösterir' },
        { ad: 'tepkime_enerjisi', tur: 'oku', ozet: 'Biten işlerden tepkime enerjisi' },
        { ad: 'hesap_disa_aktar', tur: 'islem', ozet: 'Hesap çıktısını dosyaya yazar' },
      ],
    },
    {
      id: 'yerlestirme', ekran: 'Yerleştirme', ad: 'Yerleştirme (protein–ligand)', ne: 'Protein ve ligandı hazırlamak, bölge seçmek, arama yapmak, pozları okumak',
      araclar: [
        { ad: 'yerlestirme_kur', tur: 'islem', ozet: 'Ekranı açar, açık proteini ve verilen ligandı hazırlar, cep ve kutu seçer' },
        { ad: 'yerlestirme_baslat', tur: 'islem', ozet: 'Aramayı başlatır ve pozları listeler', sinir: 'Kullanıcı açıkça istemeden çağrılmaz; dakikalar sürebilir.' },
        { ad: 'yerlestirme_sonuc', tur: 'oku', ozet: 'Pozlar, skorlar, kümeler ve temaslar', sinir: 'Skor bir tahmindir: deneysel bağlanma afinitesi ya da etkinlik değildir.' },
      ],
    },
    {
      id: 'serbest', ekran: 'Serbest enerji', ad: 'Serbest enerji yüzeyi', ne: 'Açık molekülden örnekleme ya da hazır veriyle yüzey, havza ve engel okuma',
      araclar: [
        { ad: 'serbest_enerji_ornekle', tur: 'islem', ozet: 'Açık molekülü örnekler ve yüzeyi hesaplar (dosya gerekmez)', sinir: 'Uygulama içi yalın kuvvet alanı: niteliksel tarama, nicel değil.' },
        { ad: 'serbest_enerji_sonuc', tur: 'oku', ozet: 'Havzalar, paylar, ΔG, engeller ve güvenilirlik denetimleri' },
      ],
    },
    {
      id: 'diyagram', ekran: 'Etkileşim diyagramı', ad: 'Etkileşim diyagramı', ne: 'Protein–ligand temaslarının 2B diyagramı',
      araclar: [
        { ad: 'diyagram_olustur', tur: 'islem', ozet: 'Açık karmaşık için diyagramı kurar ve ekranı açar' },
        { ad: 'diyagram_oku', tur: 'oku', ozet: 'Diyagramdaki temasların listesi ve özeti' },
      ],
    },
    {
      id: 'belge', ekran: 'Rapor, protokol, proje', ad: 'Belgeler ve çalışma alanı', ne: 'Rapor, protokol, tablo, not, proje ve dışa aktarma',
      araclar: [
        { ad: 'rapor_oku', tur: 'oku', ozet: 'Açık raporu okur' },
        { ad: 'rapor_yaz', tur: 'islem', ozet: 'Rapor taslağı hazırlar (onaya sunulur)' },
        { ad: 'rapor_olustur', tur: 'islem', ozet: 'Şablondan rapor oluşturur' },
        { ad: 'rapor_alanlari', tur: 'oku', ozet: 'Rapordaki boş alanlar' },
        { ad: 'rapor_alanlarini_doldur', tur: 'islem', ozet: 'Rapor alanlarını doldurur' },
        { ad: 'protokol_oku', tur: 'oku', ozet: 'Protokolü okur' },
        { ad: 'protokol_ac', tur: 'islem', ozet: 'Protokolü ekranda açar' },
        { ad: 'protokol_olustur', tur: 'islem', ozet: 'Adım adım protokol yazar' },
        { ad: 'protokol_duzenle', tur: 'islem', ozet: 'Protokol adımını değiştirir' },
        { ad: 'protokol_dikkat_ekle', tur: 'islem', ozet: 'Protokole güvenlik uyarısı ekler' },
        { ad: 'protokol_kaydi', tur: 'oku', ozet: 'Protokolün uygulama kaydı' },
        { ad: 'tabloya_ekle', tur: 'islem', ozet: 'Tabloya satır ekler' },
        { ad: 'not_ekle', tur: 'islem', ozet: 'Belgeye not ekler' },
        { ad: 'gbf_olustur', tur: 'islem', ozet: 'Güvenlik bilgi formu taslağı' },
        { ad: 'karisim_gbf', tur: 'islem', ozet: 'Karışım için güvenlik bilgi formu taslağı' },
        { ad: 'etiket_olustur', tur: 'islem', ozet: 'Etiket taslağı' },
        { ad: 'disa_aktar', tur: 'islem', ozet: 'Yapı ya da görüntü dosyası yazar' },
        { ad: 'proje_kaydet', tur: 'islem', ozet: 'Projeyi kaydeder' },
        { ad: 'proje_ac', tur: 'islem', ozet: 'Proje açar' },
        { ad: 'proje_bilgisi_guncelle', tur: 'islem', ozet: 'Proje bilgilerini günceller' },
        { ad: 'calisma_alani_ozeti', tur: 'oku', ozet: 'Çalışma alanının özeti' },
        { ad: 'calisma_alani_ara', tur: 'oku', ozet: 'Rapor ve notlarda kaynaklı arama' },
      ],
    },
    {
      id: 'yetki', ekran: 'Asistan', ad: 'Yetkiler', ne: 'Asistanın neleri yapabildiğini kendisinin okuması',
      araclar: [
        { ad: 'neler_yapabilirim', tur: 'oku', ozet: 'Ekran ekran yetki listesi ve sınırlar' },
      ],
    },
  ];

  /** Asistanın her yanıtında geçerli olan sınırlar: araç sonucu olmayan değer yazılmaz. */
  const RULES = [
    'Değerler yalnız araç sonuçlarından gelir; araç sonuç vermezse "bulunamadı" denir, sayı uydurulmaz.',
    'Kestirim ile ölçüm ayrılır: ADMET, yerleştirme skoru ve örneklenmiş serbest enerji yüzeyi kestirimdir.',
    'Uygulamada bir şey değiştiren ya da dakikalar süren araçlar (işlem) yalnız kullanıcı isteyince çağrılır.',
    'Yapılan işlem tek cümleyle bildirilir; geri alınabileceği yerlerde nasıl geri alınacağı söylenir.',
    'Tıbbi, yasal ya da güvenlik kararı verilmez; kaynak ve sınır birlikte yazılır.',
  ];

  const list = () => GROUPS.flatMap((g) => g.araclar.map((t) => ({ ...t, grup: g.id, ekran: g.ekran })));
  const names = () => list().map((t) => t.ad);
  const byName = (n) => list().find((t) => t.ad === n) || null;
  const acting = () => list().filter((t) => t.tur === 'islem').map((t) => t.ad);

  /** "Neler yapabilirim" yanıtı: ekran ekran, sınırlarıyla. */
  function summary() {
    return {
      ekranlar: GROUPS.map((g) => ({
        ekran: g.ekran, konu: g.ad, ne: g.ne,
        okur: g.araclar.filter((t) => t.tur === 'oku').map((t) => t.ozet),
        yapar: g.araclar.filter((t) => t.tur === 'islem').map((t) => t.ozet),
        sinirlar: g.araclar.filter((t) => t.sinir).map((t) => t.sinir),
      })),
      arac_sayisi: list().length,
      kurallar: RULES,
    };
  }

  M3D.AssistCaps = { GROUPS, RULES, list, names, byName, acting, summary };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.AssistCaps;
}(typeof globalThis !== 'undefined' ? globalThis : this));
