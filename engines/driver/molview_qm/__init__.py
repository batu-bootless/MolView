"""MolView hesap sürücüsü.

Uygulama (Electron ana süreci) bu paketi, isteğe bağlı indirilen hesap motoru paketinin
Python'u ile çalıştırır:  <motor>/python -I <sürücü>/run.py <iş>/job.json
Sürücü yalnızca standart girdi/çıktı ve iş dizini üzerinden konuşur:
  - stdout: her satıra bir JSON ilerleme olayı (progress.py)
  - iş dizini: result.json ve üretilen dosyalar
"""

import os
import sys

DRIVER_VERSION = 1


def _guard_blas():
    """Matris kitaplığının (OpenBLAS) 0.3.34 sürümü, Windows'ta AVX-512'li AMD işlemcilerde (Zen 4 ve 5) matris
    çarpımında çöker: çarpma çekirdeğinin yığınına sığmayan bir blok boyu seçer (OpenBLAS #6013). Sandybridge
    çekirdeği etkilenmez. Windows'un 1. motor paketinde bu sürüm vardı; 2. paket (0.3.33) kurulana dek ya da
    kurulamazsa hesap biraz yavaş ama doğru yürür. Ayar numpy yüklenmeden verilir, işçi süreçlere geçer."""
    if os.name != 'nt' or 'OPENBLAS_CORETYPE' in os.environ:
        return
    try:
        if not any(n.startswith('libopenblas-0.3.34-') for n in os.listdir(os.path.join(sys.prefix, 'conda-meta'))):
            return
        import ctypes
        avx512 = ctypes.windll.kernel32.IsProcessorFeaturePresent(41)
    except (OSError, AttributeError):
        return
    if avx512 and 'AuthenticAMD' in os.environ.get('PROCESSOR_IDENTIFIER', 'AuthenticAMD'):
        os.environ['OPENBLAS_CORETYPE'] = 'Sandybridge'


_guard_blas()

# GPL lisanslı kitaplık modülleri sürücü sürecine hiç yüklenmez (bkz. isolation.py).
from . import isolation as _isolation  # noqa: E402

_isolation.install()
