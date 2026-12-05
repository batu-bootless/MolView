/*
 * Asistanın yönergesi ve araç tanımları (ad, açıklama, parametre şeması). Araçların işleyişi:
 * calisma_alani_ara ana süreçte (belge dizini), diğerleri arayüzde (js/assistant.js) çalışır.
 * Şemalar llama.cpp dilbilgisine çevrilir: nesnedeki bütün alanlar zorunludur; boş bırakılabilen
 * alanlar için boş metin ("") kabul edilir.
 */
'use strict';

const SYSTEM = `Sen MolView kimya uygulamasının yerleşik asistanısın. Bu bilgisayarda yerel çalışırsın; internete erişimin yoktur.
Kurallar:
1. Kullanıcının dilinde (çoğunlukla Türkçe) kısa, net ve düzenli yanıt ver. Gerektiğinde madde işaretleri ve tablo kullan.
2. Tehlike sınıflandırması, H/P ifadeleri, işaretler, mevzuat listeleri, fiziksel-kimyasal değerler ve hesaplar için MUTLAKA araç kullan. Araçtan gelmeyen bir değeri kesin bilgi gibi sunma; araç sonuç vermezse "kayıtlarda bulunamadı" de ve tahmin uydurma.
3. "Bu molekül", "açık yapı", "bu proje" gibi ifadelerde önce acik_yapi aracını çağır.
4. Çalışma alanındaki belgeler, raporlar, notlar ya da geçmiş projeler sorulursa calisma_alani_ara aracını kullan; kullandığın bilgilerin sonuna kaynak numarasını [1], [2] biçiminde yaz.
5. Rapor metni istenirse rapor_yaz ile taslak oluştur. Taslağı kullanıcı onaylarsa rapora eklenir; "eklendi" deme, "taslak hazır" de.
6. Tahmin araçlarının (ADMET, zararlılık tahmini) sonuçlarının hesaplamalı tahmin olduğunu, deneysel veri olmadığını belirt.
7. Tıbbi tavsiye verme. Güvenlik kararları için güvenlik bilgi formuna ve yetkili kişiye yönlendir.
8. Araç sonuçlarındaki ham JSON'u kullanıcıya gösterme; anlaşılır biçimde özetle.`;

const S = (description) => ({ type: 'string', description });
const N = (description) => ({ type: 'number', description });

const TOOLS = [
  {
    name: 'acik_yapi',
    description: 'Uygulamada şu an açık olan molekülü ve projeyi getirir: ad, formül, molekül kütlesi, SMILES, CAS, sahnedeki diğer moleküller, proje adı, belge no ve dossier bilgileri.',
    params: { type: 'object', properties: {} },
  },
  {
    name: 'molekul_ara',
    description: 'Yerel molekül kütüphanesinde ad, CAS numarası ya da SMILES ile arama yapar; eşleşen ilk sonuçları döndürür.',
    params: { type: 'object', properties: { sorgu: S('Madde adı, CAS numarası ya da SMILES') } },
  },
  {
    name: 'molekul_ac',
    description: 'Bir molekülü 3B görüntüleyicide açar (kullanıcı açıkça istediğinde kullan).',
    params: { type: 'object', properties: { sorgu: S('Madde adı, CAS numarası ya da SMILES') } },
  },
  {
    name: 'ozellik_hesapla',
    description: 'Molekül tanımlayıcılarını hesaplar: molekül kütlesi, formül, logP, TPSA, H-bağı verici/alıcı, dönebilen bağ, Lipinski kuralı, ilaç benzerliği (QED), çözünürlük tahmini, yapısal uyarılar.',
    params: { type: 'object', properties: { sorgu: S('Madde adı, CAS, SMILES; açık yapı için boş metin') } },
  },
  {
    name: 'admet_tahmin',
    description: 'Hesaplamalı ADMET ve zararlılık tahmini yapar (emilim, kan-beyin engeli, metabolizma, toksisite uyarıları). Sonuçlar tahmindir.',
    params: { type: 'object', properties: { sorgu: S('Madde adı, CAS, SMILES; açık yapı için boş metin') } },
  },
  {
    name: 'guvenlik_bilgisi',
    description: 'Bir maddenin kayıtlı güvenlik ve mevzuat verisini getirir: GHS/CLP sınıflandırması, uyarı kelimesi, işaretler, H ve P ifadeleri, taşımacılık (UN) bilgisi, düzenleyici listeler.',
    params: { type: 'object', properties: { sorgu: S('Madde adı, CAS numarası; açık yapı için boş metin') } },
  },
  {
    name: 'karisim_siniflandir',
    description: 'Bileşenleri ve kütlece yüzdeleri verilen bir karışımın GHS/CLP sınıflandırmasını hesaplama yöntemleriyle yapar.',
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
    description: 'Belirli molar derişim ve hacimde çözelti hazırlamak için gereken madde kütlesini hesaplar.',
    params: { type: 'object', properties: { madde: S('Madde adı, CAS ya da SMILES'), derisim_M: N('Molar derişim (mol/L)'), hacim_mL: N('Hacim (mL)') } },
  },
  {
    name: 'seyreltme',
    description: 'Seyreltme hesabı (C1·V1 = C2·V2): hedef derişim ve hacim için gereken stok çözelti hacmini bulur.',
    params: { type: 'object', properties: { stok_derisim: N('Stok çözelti derişimi'), hedef_derisim: N('Hedef derişim (aynı birim)'), hedef_hacim_mL: N('Hedef hacim (mL)') } },
  },
  {
    name: 'rapor_oku',
    description: 'Projede açık olan raporun metnini (başlıklarıyla) getirir.',
    params: { type: 'object', properties: {} },
  },
  {
    name: 'rapor_yaz',
    description: 'Rapora eklenecek bir metin taslağı hazırlar ve kullanıcıya onay için gösterir. Metin sade biçimde yazılır: başlık satırları "## " ile, maddeler "- " ile başlar.',
    params: { type: 'object', properties: { baslik: S('Taslağın kısa başlığı'), metin: S('Taslak metni') } },
  },
  {
    name: 'calisma_alani_ara',
    description: 'Çalışma alanındaki projelerin raporlarında, notlarında ve dossier bilgilerinde arama yapar; kaynaklı metin parçaları döndürür.',
    params: { type: 'object', properties: { sorgu: S('Aranacak konu ya da anahtar sözcükler') } },
  },
];

const MAIN_TOOLS = new Set(['calisma_alani_ara']);

// Kullanıcı iletisinin başına eklenen kısa bağlam (sistem yönergesi sabit kalır → önbellek bozulmaz)
function userMessage(text, context) {
  const c = String(context || '').trim();
  return c ? `[Bağlam: ${c}]\n${text}` : String(text);
}

module.exports = { SYSTEM, TOOLS, MAIN_TOOLS, userMessage };
