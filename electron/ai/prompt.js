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
6. Tahmin araçlarının (ADMET, zararlılık) sonucunun hesaplamalı tahmin olduğunu belirt. Tıbbi tavsiye verme. Ham JSON gösterme.`;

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
    name: 'calisma_alani_ara',
    description: 'Çalışma alanı raporları ve notlarında kaynaklı arama.',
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
