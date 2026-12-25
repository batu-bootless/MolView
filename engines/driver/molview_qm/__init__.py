"""MolView hesap sürücüsü.

Uygulama (Electron ana süreci) bu paketi, isteğe bağlı indirilen hesap motoru paketinin
Python'u ile çalıştırır:  <motor>/python -I <sürücü>/run.py <iş>/job.json
Sürücü yalnızca standart girdi/çıktı ve iş dizini üzerinden konuşur:
  - stdout: her satıra bir JSON ilerleme olayı (progress.py)
  - iş dizini: result.json ve üretilen dosyalar
"""

import os

DRIVER_VERSION = 1


def _guard_blas():
    """Matris kitaplığının (OpenBLAS) 0.3.34 sürümü, Windows'ta AVX-512'li AMD işlemcilerde (Zen 4 ve 5) matris
    çarpımında çöker: 1 MB L2 önbellek görünce çarpma çekirdeğinin yığınına sığmayan bir blok boyu seçer
    (OpenBLAS #6013). Önbellek 512 KB bildirilince o seçim yapılmaz. Motor paketi 1 bu sürümle yayımlandı;
    paket yeniden indirilmeden düzelsin diye ayar burada, numpy yüklenmeden verilir ve işçi süreçlere geçer."""
    if os.name == 'nt':
        os.environ.setdefault('OPENBLAS_L2_SIZE', '512')


_guard_blas()

# GPL lisanslı kitaplık modülleri sürücü sürecine hiç yüklenmez (bkz. isolation.py).
from . import isolation as _isolation  # noqa: E402

_isolation.install()
