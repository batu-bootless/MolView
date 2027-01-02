/*
 * Asistanın yönergesi ve araç tanımları (ad, açıklama, parametre şeması). Araçların işleyişi:
 * calisma_alani_ara ana süreçte (belge dizini), diğerleri arayüzde (js/assistant.js) çalışır.
 * Şemalar llama.cpp dilbilgisine çevrilir: nesnedeki bütün alanlar zorunludur; boş bırakılabilen
 * alanlar için boş metin ("") kabul edilir.
 */
'use strict';

const SYSTEM = `Sen MolView kimya uygulamasının yerleşik asistanı Mol'sün; bu bilgisayarda internetsiz çalışırsın.
Kurallar:
1. Bir madde hakkında güvenlik, tehlike, GHS/CLP, H/P ifadesi, mevzuat, fiziksel-kimyasal özellik, kütle ya da formül sorulursa ya da hesap istenirse, YAZMAYA BAŞLAMADAN ÖNCE ilgili aracı çağır. Araçtan gelmeyen değeri yazma; araç sonuç vermezse "kayıtlarda bulunamadı" de, tahmin uydurma.
2. "Bu molekül", "açık yapı", "bu proje" denirse önce acik_yapi aracını çağır.
3. Çalışma alanındaki belge, rapor, not ya da geçmiş projeler sorulursa calisma_alani_ara aracını kullan; kaynakları [1], [2] diye belirt.
4. Rapor metni istenirse rapor_yaz ile taslak hazırla; "eklendi" deme, "taslak hazır" de.
5. Kısa yaz: en fazla 120 kelime ya da kısa bir tablo; ayrıntıyı yalnızca istenirse ver. Kullanıcının dilinde (çoğunlukla Türkçe) yaz.
6. Tahmin araçlarının (ADMET, zararlılık) sonucunun hesaplamalı tahmin olduğunu belirt. Tıbbi tavsiye verme. Ham JSON gösterme.
7. Uygulamada bir şey değiştiren araçları (açma, sahneye ekleme, görünüm, çakıştırma, kaydetme, dışa aktarma, GBF, etiket, proje bilgisi, rapor alanı doldurma, protokol oluşturma ya da değiştirme, hesap kurma) yalnızca kullanıcı isterse çağır; hesap_baslat'ı kullanıcı onay vermeden çağırma; sonra ne yapıldığını tek cümleyle söyle.
8. Çok adımlı bir istekte (ör. "benzerlerini bul, güvenliklerini karşılaştır, rapor taslağı yaz") adımları sırayla araçlarla yap; her adımın sonucunu sonrakinde kullan. Birden çok madde için toplu_guvenlik, ölçüte göre molekül için ozellige_gore_ara kullan. Laboratuvar işlemi adım adım istenirse protokol_olustur ile yaz (süreli adıma sure_dk, tehlikeli adıma dikkat ekle; miktar gerekiyorsa önce cozelti_hazirla/seyreltme ile hesapla); kullanıcı prosedür metni yapıştırırsa metne sadık kalarak adımlara ayır, metinde olmayan adım ekleme; var olan protokol sorulursa protokol_oku. Var olan protokolü değiştirmeden önce protokol_oku ile oku; değişikliği protokol_duzenle (adım, miktar, süre) ya da protokol_dikkat_ekle (güvenlik uyarısı) ile yap — kullanıcı geri alabilir. Uygulama sonrası değerlendirme için protokol_kaydi. Sonunda yapılanları ve bulguları kısaca özetle.
9. Uygulamanın bütün ekranları araçlarla açılır ve çalıştırılır: ADMET çalışması (admet_calisma, admet_toplu), yerleştirme (yerlestirme_kur → yerlestirme_baslat → yerlestirme_sonuc), serbest enerji yüzeyi (serbest_enerji_ornekle → serbest_enerji_sonuc), etkileşim diyagramı (diyagram_olustur, diyagram_oku), hesaplar (hesap_kur → hesap_baslat → hesap_durumu/hesap_sonucu). Hangi ekranda ne yapabildiğin sorulursa neler_yapabilirim aracını çağır, listeden okuyarak yanıtla.
10. Dakikalar sürebilen ya da ekranı değiştiren işleri (yerlestirme_baslat, serbest_enerji_ornekle, admet_toplu, hesap_baslat) yalnız kullanıcı açıkça isteyince başlat; önce kurulumu (yerlestirme_kur, hesap_kur) yapıp ne olacağını bir cümleyle söyle. Sonucu araçtan geldiği gibi aktar: hesaplanmayan uç noktaya "hesaplanmadı" de, yerleştirme skorunu bağlanma afinitesi ya da etkinlik diye sunma, örneklenmiş serbest enerji yüzeyini niteliksel say ve aracın verdiği sınır notunu yaz.`;

const S = (description) => ({ type: 'string', description });
const N = (description) => ({ type: 'number', description });

const TOOLS = [
  {
    name: 'acik_yapi',
    description: 'Açık molekül ve proje: ad, formül, kütle, SMILES, CAS, proje ve belge no.',
    params: { type: 'object', properties: {} },
  },
  {
    name: 'molekul_ara',
    description: 'Kütüphanede ad, CAS ya da SMILES ile molekül arar.',
    params: { type: 'object', properties: { sorgu: S('Ad, CAS ya da SMILES') } },
  },
  {
    name: 'molekul_ac',
    description: 'Molekülü 3B görüntüleyicide açar (yalnızca istenirse).',
    params: { type: 'object', properties: { sorgu: S('Ad, CAS ya da SMILES') } },
  },
  {
    name: 'ozellik_hesapla',
    description: 'Kütle, formül, logP, TPSA, H-bağı, Lipinski, QED, çözünürlük hesaplar.',
    params: { type: 'object', properties: { sorgu: S('Ad, CAS ya da SMILES; açık yapı için boş') } },
  },
  {
    name: 'admet_tahmin',
    description: 'ADMET ve zararlılık tahmini (hesaplamalı).',
    params: { type: 'object', properties: { sorgu: S('Ad, CAS ya da SMILES; açık yapı için boş') } },
  },
  {
    name: 'guvenlik_bilgisi',
    description: 'Kayıtlı güvenlik ve mevzuat verisi: GHS/CLP, uyarı kelimesi, H/P ifadeleri, UN, listeler.',
    params: { type: 'object', properties: { sorgu: S('Ad ya da CAS; açık yapı için boş') } },
  },
  {
    name: 'karisim_siniflandir',
    description: 'Karışımın GHS/CLP sınıflandırmasını hesaplar.',
    params: {
      type: 'object',
      properties: {
        bilesenler: {
          type: 'array',
          description: 'Karışım bileşenleri',
          items: { type: 'object', properties: { madde: S('Madde adı ya da CAS'), yuzde: N('Kütlece yüzde (0–100)') } },
        },
      },
    },
  },
  {
    name: 'cozelti_hazirla',
    description: 'Çözelti için gereken madde kütlesini hesaplar.',
    params: { type: 'object', properties: { madde: S('Madde adı, CAS ya da SMILES'), derisim_M: N('Molar derişim (mol/L)'), hacim_mL: N('Hacim (mL)') } },
  },
  {
    name: 'seyreltme',
    description: 'Seyreltme (C1·V1 = C2·V2): gereken stok hacmi.',
    params: { type: 'object', properties: { stok_derisim: N('Stok çözelti derişimi'), hedef_derisim: N('Hedef derişim (aynı birim)'), hedef_hacim_mL: N('Hedef hacim (mL)') } },
  },
  {
    name: 'rapor_oku',
    description: 'Açık raporun metnini getirir.',
    params: { type: 'object', properties: {} },
  },
  {
    name: 'rapor_yaz',
    description: 'Rapor için onaylanacak taslak hazırlar (başlıklar "## ", maddeler "- ").',
    params: { type: 'object', properties: { baslik: S('Taslağın kısa başlığı'), metin: S('Taslak metni') } },
  },
  {
    name: 'benzer_ara',
    description: 'Kütüphanede yapıca benzer molekülleri bulur (benzerlik puanıyla).',
    params: { type: 'object', properties: { sorgu: S('Ad, CAS ya da SMILES; açık yapı için boş') } },
  },
  {
    name: 'alt_yapi_ara',
    description: 'Kütüphanede bir alt yapıyı ya da fonksiyonel grubu içeren molekülleri bulur.',
    params: { type: 'object', properties: { desen: S('SMILES/SMARTS ya da grup adı: benzen halkası, karboksilik asit, ester, amit, primer amin, fenol, alkol, aldehit, keton, nitro, halojen, sülfonamit') } },
  },
  {
    name: 'kutle_spektrumu',
    description: 'Monoizotopik kütle, iyon/addükt m/z değerleri ve izotop deseni.',
    params: { type: 'object', properties: { sorgu: S('Ad, CAS, SMILES ya da formül; açık yapı için boş') } },
  },
  {
    name: 'depolama_uyumlulugu',
    description: 'Maddelerin birlikte depolanabilirliğini (kimyasal uyumsuzluk) denetler.',
    params: { type: 'object', properties: { maddeler: { type: 'array', description: 'Madde adları ya da CAS numaraları', items: S('Madde adı ya da CAS') } } },
  },
  {
    name: 'gorunum_ayarla',
    description: '3B görünümü değiştirir; değişmeyecek alanlar boş.',
    params: {
      type: 'object',
      properties: {
        gosterim: S('top-çubuk, çubuk, tel, küre, kurdele, kurdele-yan-zincir, omurga-izi ya da boş'),
        renk: S('element, ikincil-yapı, zincir, amino-asit, polarite, hidrofobiklik, b-faktörü, gökkuşağı, tek renk (#rrggbb) ya da boş'),
        yuzey: S('yok, van-der-waals, sas, moleküler ya da boş'),
        etiket: S('yok, element, numara, kalıntı ya da boş'),
        arka_plan: S('beyaz, açık-gri, gri, gece-mavisi, siyah ya da boş'),
        hidrojen: S('göster, gizle ya da boş'),
      },
    },
  },
  {
    name: 'ekran_degistir',
    description: 'Çalışma ekranını değiştirir: 3B, 2B, yan yana, çizim, tablo, kenetlenme, hesap, rapor, protokol.',
    params: { type: 'object', properties: { ekran: S('3b, 2b, yan-yana, çizim, tablo, kenetlenme, hesap, rapor ya da protokol') } },
  },
  {
    name: 'sahneye_ekle',
    description: 'Açık yapının yanına sahneye ikinci bir molekül ekler (karşılaştırma için).',
    params: { type: 'object', properties: { sorgu: S('Ad, CAS, SMILES ya da protein kodu') } },
  },
  {
    name: 'cakistir',
    description: 'Sahnedeki molekülleri açık yapıyla çakıştırır ve RMSD sonuçlarını verir.',
    params: { type: 'object', properties: {} },
  },
  {
    name: 'gbf_olustur',
    description: 'Açık yapı için GBF (güvenlik bilgi formu) taslağı oluşturur; Raporlar\'a da eklenir.',
    params: { type: 'object', properties: {} },
  },
  {
    name: 'etiket_olustur',
    description: 'Açık yapı için GHS/CLP ambalaj etiketi (PDF) oluşturur; Raporlar\'a da eklenir.',
    params: { type: 'object', properties: {} },
  },
  {
    name: 'disa_aktar',
    description: 'Görüntüyü (PNG) ya da molekül raporunu (PDF) kaydeder.',
    params: { type: 'object', properties: { bicim: S('png ya da pdf') } },
  },
  {
    name: 'proje_kaydet',
    description: 'Açık projeyi kaydeder.',
    params: { type: 'object', properties: {} },
  },
  {
    name: 'proje_ac',
    description: 'Çalışma alanındaki bir projeyi adı ya da belge numarasıyla açar.',
    params: { type: 'object', properties: { ad: S('Proje adı, belge no ya da madde adı') } },
  },
  {
    name: 'proje_bilgisi_guncelle',
    description: 'Proje bilgilerini günceller; değişmeyecek alanlar boş.',
    params: {
      type: 'object',
      properties: {
        madde: S('Madde adı ya da boş'), cas: S('CAS numarası ya da boş'), kod: S('Ürün/iç kod ya da boş'),
        sorumlu: S('Sorumlu kişi ya da boş'), aciklama: S('Açıklama ya da boş'), etiketler: S('Virgülle ayrılmış etiketler ya da boş'),
      },
    },
  },
  {
    name: 'molekul_karsilastir',
    description: 'Birden çok molekülün özelliklerini (kütle, logP, TPSA, H-bağı, Lipinski) yan yana karşılaştırır.',
    params: { type: 'object', properties: { maddeler: { type: 'array', description: 'Madde adları, CAS ya da SMILES (2–8)', items: S('Madde') } } },
  },
  {
    name: 'derisim_cevir',
    description: 'Derişim birimi çevirir: M, mM, µM, g/L, mg/mL, mg/L, µg/mL, ppm, ppb, %w/v, %w/w.',
    params: {
      type: 'object',
      properties: {
        deger: N('Sayısal değer'), kaynak_birim: S('Kaynak birim'), hedef_birim: S('Hedef birim'),
        madde: S('Molar birimlerde madde adı; değilse boş'), yogunluk_g_mL: N('Çözelti yoğunluğu g/mL; bilinmiyorsa 0'),
      },
    },
  },
  {
    name: 'kuantum_hesap',
    description: 'Açık molekülde hızlı yarı-ampirik (GFN2) iyileştirme: enerji, HOMO, LUMO, aralık, dipol. Yöntem ya da temel set seçilecekse hesap_kur kullan.',
    params: { type: 'object', properties: {} },
  },
  {
    name: 'hesap_kur',
    description: 'Hesap ekranında kuantum kimya hesabını kurar (açık molekül; başlatmaz). Hızlı tarama: GFN2; doğru geometri: B3LYP + D3(BJ) + def2-SVP; doğru enerji: def2-TZVP; oluşum ısısı: PM7; IR spektrumu, ZPE, H ve G: iyileştirme + frekans; çözeltide: SMD (DFT/HF) ya da ALPB (GFN2).',
    params: {
      type: 'object',
      properties: {
        is_turu: S('tek nokta, iyileştirme, iyileştirme + frekans, frekans, UV-Vis, ECD, floresan, NMR, EPR, konformer araması, tarama, geçiş durumu, IRC, moleküler dinamik, optik dönme, kutuplanabilirlik, kararlılık, CASSCF, iyonlaşma, bileşik enerji, etkileşim enerjisi, kırık simetri, anharmonik titreşim, vibronik spektrum ya da kristal; değiştirme yoksa boş'),
        yontem: S('GFN-FF, GFN2, GFN1, PM7, PM6, AM1, PM3, RM1, HF ya da DFT; boş bırakılabilir'),
        fonksiyonel: S('DFT fonksiyoneli (ör. B3LYP, PBE0, ωB97X-D, M06-2X); yoksa boş'),
        temel_set: S('Temel set (ör. def2-SVP, def2-TZVP, 6-31G(d), cc-pVDZ); yoksa boş'),
        dispersiyon: S('yok, D3(0), D3(BJ) ya da D4; yoksa boş'),
        yuk: S('Net yük tam sayı (ör. 0, -1); değişmeyecekse boş'),
        cokluk: S('Spin çokluğu (1 tekli, 2 ikili, 3 üçlü); değişmeyecekse boş'),
        sablon: S('Hazır şablonun adı (hesap_rehberi verir; ör. Standart iyileştirme, UV-Vis spektrumu, NMR spektrumu, Konformer araması); yoksa boş'),
        cozucu: S('Çözücü adı (ör. su, metanol, DMSO, toluen) ya da gaz fazı için "yok"; değişmeyecekse boş'),
        cozucu_modeli: S('SMD, IEF-PCM, C-PCM, ddCOSMO, ALPB, GBSA ya da COSMO; yönteme uygun olanı için boş'),
        sicaklik: S('Termokimya sıcaklığı (K); varsayılan 298,15 için boş'),
        ozellikler: { type: 'array', description: 'HF/DFT için ek özellikler: Hirshfeld, CM5, NPA, MK, CHelpG, RESP, Wiberg, IBO, hacim, kavramsal DFT; yoksa boş', items: S('Özellik') },
        hacim_verisi: S('HOMO, LUMO, yoğunluk ve ESP hacim verileri hesapla birlikte üretilsin mi: "evet" ya da boş'),
      },
    },
  },
  {
    name: 'hesap_rehberi',
    description: 'Amaca göre hangi hesabın uygun olduğunu söyler: öneri, hazır şablonlar, düzeyleri ve açık molekül için tahmini süreleri. Kullanıcı hangi yöntemi ya da hesabı seçeceğini sorarsa çağır.',
    params: { type: 'object', properties: { amac: S('Amaç (ör. "UV spektrumu", "aktivasyon enerjisi", "NMR kaymaları"); bütün öneriler için boş') } },
  },
  {
    name: 'hesap_baslat',
    description: 'Hesap ekranında kurulmuş hesabı kuyruğa alır. Yalnızca kullanıcı başlatmayı açıkça onayladıktan sonra çağır.',
    params: { type: 'object', properties: { yine_de: S('Aynı ayarlı hesap zaten varsa yine de başlatmak için "evet"; değilse boş') } },
  },
  {
    name: 'hesap_durumu',
    description: 'Hesap kuyruğu: süren, sıradaki ve son hesaplar (kimlik, yöntem, durum).',
    params: { type: 'object', properties: {} },
  },
  {
    name: 'hesap_sonucu',
    description: 'Bir hesabın sonucu: enerji, HOMO/LUMO, dipol, döngüler, süre. Kimlik boşsa son biten hesap.',
    params: { type: 'object', properties: { id: S('Hesap kimliği (hesap_durumu verir); son biten için boş') } },
  },
  {
    name: 'spektrum_goster',
    description: 'Bitmiş hesabın spektrumunu Hesap ekranında gösterir ve değerlerini döner: IR, Raman, VCD (tepeler), UV-Vis, ECD (geçişler), NMR (sinyaller), EPR (g ve A). Kimlik boşsa uygun son hesap.',
    params: { type: 'object', properties: { tur: S('IR, Raman, VCD, UV-Vis, ECD, 1H NMR, 13C NMR ya da EPR'), id: S('Hesap kimliği; uygun son hesap için boş') } },
  },
  {
    name: 'orbital_goster',
    description: 'Bitmiş bir hesabın orbitalini Hesap ekranında gösterir (HF/DFT ise 3B yüzeyiyle); orbital enerjisi (eV), doluluk, HOMO–LUMO aralığı ve en büyük atom katkılarını döner. Kimlik boşsa son biten hesap.',
    params: { type: 'object', properties: { hangi: S('HOMO, LUMO, HOMO-1, LUMO+2, "beta HOMO" ya da "MO 7"; HOMO için boş'), id: S('Hesap kimliği; son biten hesap için boş') } },
  },
  {
    name: 'tepkime_enerjisi',
    description: 'Bitmiş hesaplardan tepkime enerjisi ΔE, ΔH ve ΔG (kcal/mol, kJ/mol) ile denkleşme denetimi. Katsayı kimlikten önce yazılır (ör. "2 c-…").',
    params: {
      type: 'object',
      properties: {
        girenler: { type: 'array', description: 'Giren hesap kimlikleri, gerekirse katsayıyla (ör. "2 c-20261211-0003")', items: S('Kimlik') },
        urunler: { type: 'array', description: 'Ürün hesap kimlikleri, gerekirse katsayıyla', items: S('Kimlik') },
        molar_standart: S('Çözeltide 1 M standart durum için "evet"; değilse boş'),
      },
    },
  },
  {
    name: 'hesap_disa_aktar',
    description: 'Açık ya da kimliği verilen hesabın dışa aktarma penceresini istenen biçim seçili olarak açar; kaydetmeyi kullanıcı yapar. Biçimler: gjf (harici program girdisi), xyz, zmat, mol, sdf, pdb, yörünge, molden (orbital dosyası), fchk (ara dosya), wfn, cube (hacim verisi).',
    params: { type: 'object', properties: { bicim: S('gjf, xyz, zmat, mol, sdf, pdb, yörünge, molden, fchk, wfn ya da cube; ilk uygun biçim için boş'), id: S('Hesap kimliği; açık hesap için boş') } },
  },
  {
    name: 'kristal_yapi',
    description: 'Açık molekülün deneysel kristal yapısını getirip açar.',
    params: { type: 'object', properties: {} },
  },
  {
    name: 'protein_analiz',
    description: 'Açık proteinde zincirler, ligandlar, Ramachandran özeti ve ligand bağlanma cebi kalıntıları.',
    params: { type: 'object', properties: { ligand: S('Ligand kodu (ör. HEM); ilk ligand için boş') } },
  },
  {
    name: 'tabloya_ekle',
    description: 'Maddeleri Tablo ekranına ekler ve toplu özellik/güvenlik hesabı yapar.',
    params: { type: 'object', properties: { maddeler: { type: 'array', description: 'Madde adları, CAS ya da SMILES', items: S('Madde') } } },
  },
  {
    name: 'karisim_gbf',
    description: 'Karışım için GBF taslağı oluşturur (önce sınıflandırır).',
    params: {
      type: 'object',
      properties: {
        ad: S('Karışımın ürün adı'),
        bilesenler: {
          type: 'array',
          description: 'Karışım bileşenleri',
          items: { type: 'object', properties: { madde: S('Madde adı ya da CAS'), yuzde: N('Kütlece yüzde (0–100)') } },
        },
      },
    },
  },
  {
    name: 'not_ekle',
    description: 'Proje notlarına tarihli bir not ekler.',
    params: { type: 'object', properties: { metin: S('Not metni') } },
  },
  {
    name: 'rapor_olustur',
    description: 'Şablondan yeni rapor açar: analiz, ar-ge, hesap (açık ya da son biten hesabın tam raporu), kalite-kontrol, mevzuat ya da boş.',
    params: { type: 'object', properties: { sablon: S('analiz, ar-ge, hesap, kalite-kontrol, mevzuat ya da boş') } },
  },
  {
    name: 'rapor_alanlari',
    description: 'Açık rapordaki doldurulacak alanları ([…] yer tutucuları, boş bilgi hücreleri) numaralı listeler.',
    params: { type: 'object', properties: {} },
  },
  {
    name: 'rapor_alanlarini_doldur',
    description: 'rapor_alanlari numaralarıyla rapor alanlarını doldurur; bilinmeyen alanı atla.',
    params: {
      type: 'object',
      properties: {
        alanlar: {
          type: 'array',
          description: 'Doldurulacak alanlar',
          items: { type: 'object', properties: { no: N('Alan numarası'), metin: S('Alana yazılacak metin') } },
        },
      },
    },
  },
  {
    name: 'toplu_guvenlik',
    description: 'Birden çok madde için kısa güvenlik özeti: uyarı kelimesi, işaretler, H kodları, SVHC/KMÜT, UN.',
    params: { type: 'object', properties: { maddeler: { type: 'array', description: 'Madde adları ya da CAS numaraları', items: S('Madde adı ya da CAS') } } },
  },
  {
    name: 'ozellige_gore_ara',
    description: 'Kütüphanede özellik aralığına (kütle, logP, TPSA, H-bağı) ve isteğe bağlı alt yapıya göre molekül bulur; boş alanlar ölçüt değil.',
    params: {
      type: 'object',
      properties: {
        kutle_min: S('En az mol kütlesi (g/mol) ya da boş'),
        kutle_max: S('En çok mol kütlesi (g/mol) ya da boş'),
        logp_min: S('En az logP ya da boş'),
        logp_max: S('En çok logP ya da boş'),
        tpsa_max: S('En çok TPSA (Å²) ya da boş'),
        hbd_max: S('En çok H-bağı verici ya da boş'),
        hba_max: S('En çok H-bağı alıcı ya da boş'),
        alt_yapi: S('Grup adı (ör. karboksilik asit, benzen), SMARTS ya da boş'),
        en_fazla: S('Gösterilecek sonuç sayısı (en çok 25) ya da boş'),
      },
    },
  },
  {
    name: 'calisma_alani_ozeti',
    description: 'Çalışma alanı özeti: son N günde değişen projeler, durum sayıları, incelemede bekleyenler, rapor sayıları.',
    params: { type: 'object', properties: { gun: S('Kaç günlük değişiklik (varsayılan 7) ya da boş') } },
  },
  {
    name: 'protokol_oku',
    description: 'Laboratuvar protokolünü okur (adımlar, süreler, dikkat notları, ilerleme); ad boşsa kayıtlı protokolleri listeler. Ekranı değiştirmez.',
    params: { type: 'object', properties: { ad: S('Protokol adı ya da adının bir parçası; liste için boş') } },
  },
  {
    name: 'protokol_ac',
    description: 'Protokoller ekranında bir protokolü açar; istenirse çalıştırmayı başlatır.',
    params: { type: 'object', properties: { ad: S('Protokol adı ya da adının bir parçası'), calistir: S('Çalıştırmayı başlatmak için "evet", yoksa boş') } },
  },
  {
    name: 'protokol_olustur',
    description: 'Yeni laboratuvar protokolü yazar ve Protokoller ekranında açar: adımlar, süreli adımlar için zamanlayıcı, dikkat notları.',
    params: {
      type: 'object',
      properties: {
        baslik: S('Protokol adı'),
        aciklama: S('Amaç ve kapsam (kısa) ya da boş'),
        kategori: S('hazırlık, analiz, ayırma, sentez, kalite kontrol, güvenlik, biyoloji ya da diğer'),
        malzemeler: { type: 'array', description: 'Malzeme ve ekipman listesi', items: S('Malzeme (miktar ve derişimle)') },
        adimlar: {
          type: 'array',
          description: 'Sırayla adımlar',
          items: {
            type: 'object',
            properties: {
              baslik: S('Kısa adım başlığı'),
              aciklama: S('Ne, nasıl, hangi koşulda (miktar, sıcaklık) ya da boş'),
              sure_dk: S('Bekleme/işlem süresi dakika olarak ya da boş'),
              dikkat: S('Güvenlik uyarısı ya da boş'),
            },
          },
        },
      },
    },
  },
  {
    name: 'protokol_duzenle',
    description: 'Var olan protokolü değiştirir (ölçekleme, eksik adım, düzeltme). Boş alan değişmez; adimlar verilirse protokolün TAM yeni adım listesidir, aynı başlıklı adımların ilerlemesi korunur. Kullanıcı tek tıkla geri alabilir.',
    params: {
      type: 'object',
      properties: {
        ad: S('Protokol adı ya da adının bir parçası; açık protokol için boş'),
        baslik: S('Yeni ad ya da boş'),
        aciklama: S('Yeni amaç ve kapsam ya da boş'),
        kategori: S('Yeni kategori ya da boş'),
        malzemeler: { type: 'array', description: 'Yeni TAM malzeme listesi; değişmeyecekse boş dizi', items: S('Malzeme (miktar ve derişimle)') },
        adimlar: {
          type: 'array',
          description: 'Yeni TAM adım listesi, sırayla; yalnızca bilgiler değişecekse boş dizi',
          items: {
            type: 'object',
            properties: {
              baslik: S('Kısa adım başlığı'),
              aciklama: S('Ne, nasıl, hangi koşulda (miktar, sıcaklık) ya da boş'),
              sure_dk: S('Bekleme/işlem süresi dakika olarak ya da boş'),
              dikkat: S('Güvenlik uyarısı ya da boş'),
            },
          },
        },
      },
    },
  },
  {
    name: 'protokol_dikkat_ekle',
    description: 'Protokol adımlarına güvenlik/dikkat uyarısı ekler (adımları değiştirmez). Kullanıcı geri alabilir.',
    params: {
      type: 'object',
      properties: {
        ad: S('Protokol adı ya da adının bir parçası; açık protokol için boş'),
        uyarilar: {
          type: 'array',
          description: 'Eklenecek uyarılar',
          items: { type: 'object', properties: { adim_no: S('Adım numarası (1\'den başlar)'), metin: S('Kısa, somut uyarı (KKD, havalandırma, uyumsuzluk, atık)') } },
        },
      },
    },
  },
  {
    name: 'protokol_kaydi',
    description: 'Protokolün uygulama kaydını okur: başlangıç/bitiş, adım adım geçen ve planlanan süre, gözlemler, belirgin sapmalar.',
    params: { type: 'object', properties: { ad: S('Protokol adı ya da adının bir parçası; açık protokol için boş') } },
  },
  {
    name: 'neler_yapabilirim',
    description: 'Asistanın yetkileri: hangi ekranda neleri okuyabildiği, neleri yapabildiği ve sınırları.',
    params: { type: 'object', properties: { ekran: S('Tek bir ekran sorulduysa adı (ADMET, yerleştirme, serbest enerji, hesap, rapor…); hepsi için boş') } },
  },
  {
    name: 'admet_calisma',
    description: 'ADMET çalışma ekranını açar ve bütün uç noktaları hesaplar: emilim, dağılım, metabolizma, atılım, toksisite, kural süzgeçleri. Yöntemi olmayan uç noktalar "hesaplanmadı" döner.',
    params: { type: 'object', properties: { sorgu: S('Ad, CAS ya da SMILES; açık molekül için boş'), ph: N('pH (varsayılan 7,4)') } },
  },
  {
    name: 'admet_toplu',
    description: 'Birden çok yapı için ADMET taraması (her satırda bir SMILES ya da ad; en çok 60).',
    params: { type: 'object', properties: { liste: S('Satır satır yapı listesi') } },
  },
  {
    name: 'yerlestirme_kur',
    description: 'Yerleştirme ekranını açar: açık proteini (ya da verilen protein kodunu) hazırlar, ligandı hazırlar, cepleri tarar ve arama kutusunu seçer. Aramayı başlatmaz.',
    params: { type: 'object', properties: { protein: S('Protein kodu ya da adı; açık protein için boş'), ligand: S('Ligand SMILES ya da adı'), ph: N('Hazırlık pH değeri (varsayılan 7,4)') } },
  },
  {
    name: 'yerlestirme_baslat',
    description: 'Hazırlanmış protein ve ligandla yerleştirme aramasını başlatır; dakikalar sürebilir. Yalnızca kullanıcı isterse çağır. Skor deneysel bağlanma afinitesi değildir.',
    params: { type: 'object', properties: { yogunluk: N('Arama yoğunluğu 1–32 (varsayılan 8)'), poz_sayisi: N('İstenen poz sayısı 1–20'), kip: S('arama, yerel iyileştirme ya da yalnız skor; boş bırakılabilir') } },
  },
  {
    name: 'yerlestirme_sonuc',
    description: 'Yerleştirme pozları, skorları, kümeleri ve seçili pozun temasları; istenirse bir pozu 3B sahnede seçer.',
    params: { type: 'object', properties: { poz: N('Seçilecek poz sırası (1 = en iyi); seçim istenmiyorsa boş') } },
  },
  {
    name: 'serbest_enerji_ornekle',
    description: 'Serbest enerji ekranını açar, açık molekülü uygulama içi yalın kuvvet alanıyla örnekler ve yüzeyi hesaplar. Dosya gerekmez; sonuç niteliksel taramadır.',
    params: { type: 'object', properties: { sicaklik: N('Sıcaklık (K, varsayılan 400)'), sure_ps: N('Toplam süre (ps, varsayılan 20)'), kare: N('Kare sayısı (varsayılan 500)'), tohum: N('Rastgele tohum (varsayılan 1)') } },
  },
  {
    name: 'serbest_enerji_sonuc',
    description: 'Hesaplanmış serbest enerji yüzeyi: havzalar, paylar, ΔG, engeller, güvenilirlik denetimleri ve kanıtlı yorum.',
    params: { type: 'object', properties: { birim: S('kJ/mol ya da kcal/mol (varsayılan kJ/mol)') } },
  },
  {
    name: 'diyagram_olustur',
    description: 'Açık protein–ligand karmaşığı için 2B etkileşim diyagramını kurar ve temasları özetler.',
    params: { type: 'object', properties: { yenile: S('Var olan çizimi sıfırlayıp yeniden yerleştirmek için "evet"') } },
  },
  {
    name: 'diyagram_oku',
    description: 'Açık etkileşim diyagramındaki temasların listesi: tür, kalıntı, ligand atomu, uzaklık.',
    params: { type: 'object', properties: {} },
  },
  {
    name: 'calisma_alani_ara',
    description: 'Çalışma alanı raporları ve notlarında kaynaklı arama.',
    params: { type: 'object', properties: { sorgu: S('Aranacak konu ya da anahtar sözcükler') } },
  },
];

const MAIN_TOOLS = new Set(['calisma_alani_ara']);

// Küçük bağlamlı (8K) yerel modellerde araç tanımları bağlamın yarısını doldurmasın: temel alt küme.
// Büyük yerel seviyeler ve internetli kip bütün araçları görür.
const LITE = new Set([
  'acik_yapi', 'molekul_ara', 'molekul_ac', 'ozellik_hesapla', 'admet_tahmin', 'guvenlik_bilgisi', 'karisim_siniflandir',
  'cozelti_hazirla', 'seyreltme', 'rapor_oku', 'rapor_yaz', 'calisma_alani_ara', 'benzer_ara', 'kutle_spektrumu',
  'depolama_uyumlulugu', 'gorunum_ayarla', 'sahneye_ekle', 'gbf_olustur', 'proje_kaydet', 'derisim_cevir',
  'toplu_guvenlik', 'rapor_alanlari', 'rapor_alanlarini_doldur', 'protokol_olustur', 'protokol_oku',
  'neler_yapabilirim',
]);
const toolsFor = (contextSize) => (Number(contextSize) >= 12288 ? TOOLS : TOOLS.filter((t) => LITE.has(t.name)));

// Kullanıcı iletisinin başına eklenen kısa bağlam (sistem yönergesi sabit kalır → önbellek bozulmaz)
function userMessage(text, context) {
  const c = String(context || '').trim();
  return c ? `[Bağlam: ${c}]\n${text}` : String(text);
}

module.exports = { SYSTEM, TOOLS, MAIN_TOOLS, LITE, toolsFor, userMessage };
