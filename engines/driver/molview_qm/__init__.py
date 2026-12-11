"""MolView hesap sürücüsü.

Uygulama (Electron ana süreci) bu paketi, isteğe bağlı indirilen hesap motoru paketinin
Python'u ile çalıştırır:  <motor>/python -I <sürücü>/run.py <iş>/job.json
Sürücü yalnızca standart girdi/çıktı ve iş dizini üzerinden konuşur:
  - stdout: her satıra bir JSON ilerleme olayı (progress.py)
  - iş dizini: result.json ve üretilen dosyalar
"""

DRIVER_VERSION = 1
