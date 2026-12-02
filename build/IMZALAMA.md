# Windows kod imzalama kılavuzu

Bu belge, MolView'in Windows kurulum ve çalıştırılabilir dosyalarının **dijital olarak
imzalanmasını** anlatır. İmzalama, kullanıcıların uygulamayı indirip çalıştırırken gördüğü
**SmartScreen / "Bilinmeyen yayımcı"** uyarılarını azaltır ve dosyanın MolView tarafından
üretildiğini, indirildikten sonra değiştirilmediğini doğrular.

> **Durum:** İmzalama hattı (CI) ve bu belge hazırdır. Gerçek imzalama ancak geçerli bir
> **kod imzalama sertifikası** sağlandığında etkinleşir. Sertifika sağlanana kadar derleme
> eskisi gibi **imzasız** üretilmeye devam eder (hiçbir regresyon yoktur). Sertifika gizli
> bilgidir ve **depoya konmaz**; yalnızca GitHub gizli değişkenlerinde (secrets) tutulur.

---

## 1. Nasıl çalışır (hat)

`.github/workflows/windows.yml` içindeki derleme adımı şu iki ortam değişkenini okur:

| Ortam değişkeni        | Kaynak (GitHub secret)      | İçerik                                   |
|------------------------|-----------------------------|------------------------------------------|
| `CSC_LINK`             | `WIN_CSC_LINK`              | `.pfx` sertifikasının **base64** metni   |
| `CSC_KEY_PASSWORD`     | `WIN_CSC_KEY_PASSWORD`      | `.pfx` dosyasının parolası               |

- **Sırlar tanımlıysa:** electron-builder derleme sırasında kurulumu ve `.exe`'leri
  kendiliğinden imzalar.
- **Sırlar tanımlı değilse:** değişkenler boş kalır, imzalama atlanır, derleme imzasız
  üretilir. Yani sertifika gelmeden önce de her şey çalışmaya devam eder.

Kodda ek bir değişiklik gerekmez; yalnızca aşağıdaki iki gizli değişkeni eklemek yeterlidir.

---

## 2. Sertifika edinme

Kod imzalama sertifikaları iki türdür:

- **OV (Organization Validated):** Kuruluş doğrulamalı. Daha ucuz. SmartScreen itibarı
  **zamanla** (indirme sayısı arttıkça) oluşur — ilk sürümlerde uyarı görülebilir.
- **EV (Extended Validation):** Genişletilmiş doğrulama. SmartScreen itibarı **anında**
  gelir, ancak sertifika bir **donanım jetonu / HSM** üzerinde tutulmak zorundadır.

> **Önemli:** 1 Haziran 2023'ten sonra verilen tüm OV ve EV kod imzalama sertifikaları,
> sağlayıcıların politikası gereği **donanım jetonu veya bulut HSM** üzerinde saklanır.
> Bu nedenle çıplak `.pfx` dosyası çoğu yeni sertifikada **artık verilmez**, ve klasik
> "base64 .pfx → GitHub secret" yöntemi doğrudan kullanılamayabilir. Aşağıdaki pratik
> yollara bakın.

### Pratik CI yolları (jeton CI'da takılamadığı için)

CI makinesine fiziksel USB jeton takılamaz. Bu yüzden sürekli tümleştirmede imzalamak için:

1. **Azure Trusted Signing** (önerilen, bulut tabanlı): Microsoft'un bulut imzalama
   hizmeti. Sertifika Azure'da HSM'de durur; CI, kısa ömürlü bir kimlikle imzalar.
   electron-builder bunu `@electron/windows-sign` üzerinden destekler. Aylık düşük ücret.
2. **SignPath.io / SignPath Foundation:** Açık kaynak projeler için **ücretsiz** imzalama
   sağlayabilen bir hizmet (başvuru ve onay gerekir). Bulutta imzalar; CI'dan API ile çağrılır.
3. **Bulut HSM + sağlayıcının imzalama aracı:** Sertifika sağlayıcısının (ör. kurumsal CA)
   bulut imzalama aracını CI adımına eklemek.

Eski (1 Haziran 2023 öncesi) bir OV `.pfx` dosyanız **varsa**, aşağıdaki klasik yöntem
olduğu gibi çalışır.

---

## 3. Klasik yöntem: `.pfx` → base64 → GitHub secret

Elinizde parolalı bir `.pfx` dosyası varsa:

**1) `.pfx` dosyasını base64'e çevirin**

Windows PowerShell:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("sertifika.pfx")) | Set-Content -NoNewline sertifika.b64
```

Linux / macOS:

```bash
base64 -w0 sertifika.pfx > sertifika.b64
```

**2) GitHub deposuna gizli değişkenleri ekleyin**

Depo → **Settings → Secrets and variables → Actions → New repository secret**:

- `WIN_CSC_LINK` → `sertifika.b64` dosyasının içeriği (tek satır base64).
- `WIN_CSC_KEY_PASSWORD` → `.pfx` parolası.

**3) Yeni bir sürüm derleyin**

`package.json` sürümünü artırıp `main`'e gönderin. Windows iş akışı sırları görünce
imzalı üretir. Başka değişiklik gerekmez.

> Sertifikayı, base64 metnini veya parolayı **asla** depoya, koda, PR'a veya bu belgeye
> yazmayın. Yalnızca GitHub secrets'ta tutun.

---

## 4. İmzayı doğrulama

İmzalı bir `.exe` üzerinde (imzalayan makinede ya da Windows'ta):

```powershell
signtool verify /pa /v MolView-Kurulum-x.y.z.exe
```

Ya da dosyaya sağ tık → **Özellikler → Dijital İmzalar** sekmesi.

İmza geçerliyse yayımcı adı ve bir **zaman damgası** görünür. Zaman damgası, sertifikanın
süresi dolsa bile imzanın geçerli kalmasını sağlar; electron-builder varsayılan olarak bir
RFC 3161 zaman damgası sunucusu kullanır.

---

## 5. İmzalamadan sonra SmartScreen

- **OV:** Uyarı hemen kaybolmayabilir; yeterli indirme/itibar biriktikçe azalır.
- **EV / Azure Trusted Signing:** İtibar genellikle çok daha hızlı gelir.
- İmzalama, dosyanın kaynağını ve bütünlüğünü doğrular; itibar ayrı bir süreçtir.

---

## 6. Özet kontrol listesi

- [ ] Kod imzalama sertifikası edinildi (OV/EV veya Azure Trusted Signing / SignPath).
- [ ] CI'da imzalama yöntemi seçildi (klasik `.pfx` secret ya da bulut imzalama).
- [ ] `WIN_CSC_LINK` ve `WIN_CSC_KEY_PASSWORD` (klasik yol) GitHub secrets'a eklendi.
- [ ] Yeni sürüm derlendi; `signtool verify` imzayı onayladı.
- [ ] README ve sürüm notundaki "imzasız" uyarısı kaldırıldı.
