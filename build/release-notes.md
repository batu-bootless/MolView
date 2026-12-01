## MolView 0.11.0

**Yeni: Toplu analiz tablosu (AR-GE taraması)**
İlaç, tarım ilacı, kozmetik ve malzeme AR-GE'si için. Görünüm geçişinde yeni **"Tablo"** çalışma alanı:
- **İçe aktarma:** CSV, **Excel (.xlsx)** ve **SDF** dosyaları, ya da metinden (her satıra bir SMILES/ad/numara). SMILES ve ad sütunları otomatik bulunur; binlerce satır desteklenir.
- **Hesaplama** (bilgisayarda, internetsiz): mol kütlesi, clogP, TPSA, H-bağı verici/alıcı, dönebilen bağ, Fsp³; **ilaç benzerliği QED**, **çözünürlük tahmini (logS)**, **Lipinski ihlali**, **PAINS** (deney girişimi yapan yapılar) ve **yapısal uyarı** sayısı; kütüphanede tanınan maddelerde **tehlike** sütunu.
- **Süzme ve sıralama:** sütun başlığına tıklayarak sıralama; hazır süzgeçler (Lipinski uyumlu, öncü benzeri QED ≥ 0,5, PAINS yok, yapısal uyarı yok). Satıra tıklayınca molekül 3B'de açılır.
- **Dışa aktarma:** hesaplanan sütunlarla **CSV, Excel, SDF** ve şirket logolu **PDF özet**.

QED, kaynak RDKit değerleriyle birebir doğrulanmıştır. Hesaplanan değerler tahmindir.

İndirme: **MolView-Kurulum-0.11.0.exe** (önerilir, kendini günceller) ya da **MolView-Tasinabilir-0.11.0.exe**. Uygulama imzasız olduğu için Windows SmartScreen uyarı gösterebilir: "Ek bilgi › Yine de çalıştır".
