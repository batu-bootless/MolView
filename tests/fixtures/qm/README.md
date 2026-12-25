# Kuantum hesap test verileri

## `ext/` — dış programların örnek girdi ve çıktıları

Bu klasördeki dosyalar **cclib** projesinin örnek veri deposundan alınmıştır:

- Kaynak: <https://github.com/cclib/cclib> (`data/` klasörü), commit `f372c13e55322f336d2aef887bf3d1f05d2b920d`
- Lisans: BSD 3-Clause — metni `ext/LICENSE-cclib-data.txt`
- Telif: © the cclib development team

Dosyalar değiştirilmeden kopyalanmış, büyük olanlar yalnız gzip ile sıkıştırılmıştır (`.gz`). Testler `zlib.gunzipSync` ile açar.

| Klasör | cclib'deki yeri | İçerik |
|---|---|---|
| `ext/g16/` | `data/Gaussian/basicGaussian16/` | girdiler (`.gjf`, `.com`, `.in`) ve çıktılar (`.log`, `.out`) |
| `ext/fchk/` | `data/FChk/basicGaussian16/` | biçimlendirilmiş ara dosyalar (`.fchk`) |
| `ext/orca5/` | `data/ORCA/basicORCA5.0/` | diğer kuantum programı çıktıları (`.out`) |

MolView'un okuyucuları (`js/qm-io/*.js`) yalnız bu açık lisanslı örneklerle geliştirildi ve sınandı. Beklenen değerler
dosya metninden ve cclib 1.8.1'in aynı dosyalardan okuduğu değerlerden alındı; testlerde her değerin yanında yazılıdır.

## `gto/` — orbital dosyaları ve temel fonksiyon değerleri

MolView'un kendi kuantum motoruyla üretildi (`tools/make_gto_fixtures.py`). Her örnek için motorun yazdığı orbital
dosyası (`.molden.gz`) ve tohumlu rastgele noktalarda motorun kendi değerlendiricisiyle hesaplanmış orbital, yoğunluk
ve spin değerleri (`.json.gz`; kinetik enerji izi iz(P·T) dahil) vardır. `js/gto.js` bu değerlerle nokta nokta
karşılaştırılır. Küresel kapalı kabuk örnekleri için motorun ilkel açılımlı dosya yazıcısının çıktısı (`.wfn.gz`) ve
`water-631gs-5d` için hesap sürücüsünün küp üreticisiyle yazılmış HOMO ve yoğunluk küpleri (`*-homo.cube.gz`,
`*-density.cube.gz`; aralık 0.5 bohr) de bulunur.

## Diğer dosyalar

`freq_*`, `thermo_fixture.json`, `water-*` vb. MolView'un kendi hesap sürücüsünün çıktılarıdır (F3–F4 testleri).

`sym_modes.json`: H₂O, NH₃, CH₄, BF₃, benzen, SF₆ ve çapraz etan için HF/STO-3G normal modları (simetrik, iyileştirilmemiş geometrilerde; MolView'un kuantum motoruyla hesaplandı). Simetri etiketi testinde mod dağılımları ders kitabı değerleriyle karşılaştırılır.

`vib-results.json`: anharmonik (formaldehit, B3LYP/def2-SVP) ve vibronik adımların (glioksal S₁, adyabatik Hessian + Herzberg–Teller; suyun iyonlaşması) sürücü çıktısı; `vibronic_file` alanı aynı işin `vibronic.json` dosyasıdır.

`vcd-methyloxirane.json`: (R)-metiloksiran, B3LYP/def2-SVP frekans ve VCD işinin sürücü çıktısı (Hessian, atomik kutup ve eksenel tensörler, dönme şiddetleri).

`roa-methyloxirane.json`: aynı molekülün 532 nm Raman ve ROA işi: aktiviteler, depolarizasyon, ROA değişmezleri ve saçılma tensörlerinin geometriye göre türevleri (30 × 45).

`anharm-raman.json`: formaldehitin (`vib-results.json` ile aynı geometri ve düzey) anharmonik Raman şiddetleri; `bands` satırları [aktivite, depolarizasyon], bant sırası aynıdır.
