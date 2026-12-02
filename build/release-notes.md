## MolView 0.12.1

- Düzeltme: güvenlik, tablo ve hesaplayıcı pencerelerindeki "Kapat/Vazgeç" düğmeleri uygulama güvenlik ilkesi (CSP) nedeniyle çalışmıyordu; düzeltildi

### 0.12.0'daki yenilikler

**Yeni: Analitik ve kalite kontrol araçları**
Analitik ve KK laboratuvarları için. Açık bir küçük molekülde bilgi kartının altında **"Analitik"** kartı:
- **Kütle spektrumu:** tek izotoplu (monoizotopik) ve ortalama kütle, **izotop deseni** grafiği (klor/brom imzaları dahil), **addükt iyon tablosu** (ESI+: [M+H]⁺, [M+Na]⁺, [M+K]⁺, [M+NH₄]⁺, [2M+H]⁺, [M+2H]²⁺…; ESI−: [M−H]⁻, [M+Cl]⁻, [M+HCOO]⁻…) dört ondalıklı m/z ile
- **ppm hatası:** ölçülen m/z'yi girin, seçili addükte göre kütle doğruluğu hesaplansın

**Laboratuvar hesaplayıcıları** (Analitik kartından açılır)
- Molarite (kütle ↔ derişim; açık molekülün kütlesi hazır gelir)
- Seyreltme (C₁·V₁ = C₂·V₂)
- Yüzde / ppm → derişim
- Tampon (Henderson–Hasselbalch)
- Verim (sınırlayıcı reaktif, kuramsal verim)
- Saflık düzeltmesi

Tüm hesaplar internetsiz ve bilgisayarda yapılır. Değerler cihaz ve koşullara göre değişebilir.

İndirme: **MolView-Kurulum-0.12.1.exe** (önerilir, kendini günceller) ya da **MolView-Tasinabilir-0.12.1.exe**. Uygulama imzasız olduğu için Windows SmartScreen uyarı gösterebilir: "Ek bilgi › Yine de çalıştır".
