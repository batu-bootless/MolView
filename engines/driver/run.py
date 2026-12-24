"""MolView hesap sürücüsü giriş noktası.

Kullanım (motor paketinin Python'uyla, yalıtılmış kipte):
  python -I run.py --version
  python -I run.py --capabilities
  python -I run.py --selftest [--full]
  python -I run.py <iş-dizini>/job.json
  python -I run.py --aux <iş-dizini>/aux-<ad>.json   (bitmiş hesaptan küp vb. ek çıktı)
Çıkış kodu: 0 başarı, 1 hesap hatası (stdout'ta 'error' olayı), 2 kullanım hatası.
"""
import json
import os
import sys
import warnings

# Özellik modüllerinin "deneme aşamasında" uyarıları günlüğü doldurur; sonuçlar testlerle doğrulanır.
warnings.filterwarnings('ignore', message=r'Module .* (is under testing|is not fully tested)')

# Windows'ta boru çıktısı yerel kod sayfasıyla (cp1252) açılır; Türkçe karakterler için UTF-8'e çevrilir.
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding='utf-8', errors='replace')
    except (AttributeError, ValueError):
        pass

# -I kipi betik dizinini sys.path'e eklemez: sürücü paketini biz ekleriz
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from molview_qm import DRIVER_VERSION  # noqa: E402
from molview_qm import progress  # noqa: E402
from molview_qm.errors import QMError  # noqa: E402


def _print(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + '\n')
    sys.stdout.flush()


def main(argv):
    if not argv or argv[0] in ('-h', '--help'):
        sys.stderr.write(__doc__)
        return 2
    if argv[0] == '--version':
        _print({'driver': DRIVER_VERSION})
        return 0
    if argv[0] == '--capabilities':
        from molview_qm.capabilities import report
        _print(report())
        return 0
    if argv[0] == '--worker':       # molview_qm.pool: üst sürücü sürecinin yardımcısı
        from molview_qm.pool import worker_main
        worker_main()
        return 0
    if argv[0] == '--selftest':
        from molview_qm.selftest import run
        res = run(full='--full' in argv)
        _print(res)
        return 0 if res['ok'] else 1
    out = sys.stdout
    progress.redirect_stdout()  # motorların print çıktısı stderr'e
    try:
        if argv[0] == '--aux':
            if len(argv) < 2:
                sys.stderr.write(__doc__)
                return 2
            from molview_qm.aux_job import run_aux
            run_aux(argv[1])
            return 0
        from molview_qm.job import run_job  # iş yürütücüsü
        run_job(argv[0])
        return 0
    except QMError as e:
        progress.emit('error', **e.to_dict())
        return 1
    except KeyboardInterrupt:
        progress.emit('error', **QMError('E_CANCEL').to_dict())
        return 1
    except MemoryError:
        progress.emit('error', **QMError('E_MEM').to_dict())
        return 1
    except Exception as e:  # noqa: BLE001 — beklenmeyen her hata olay olarak bildirilir
        import traceback
        progress.emit('error', **QMError('E_INTERNAL', detail=traceback.format_exc()).to_dict())
        return 1
    finally:
        sys.stdout = out


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
