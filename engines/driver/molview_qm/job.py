"""İş yürütücüsü: job.json'u okur, doğrular, adımları sırayla çalıştırır, result.json yazar.

Adım türleri molview_qm.tasks altındaki modüllerce kaydedilir (TASKS sözlüğü). Bir adım
'level': '@prev' ile önceki adımın düzeyini ve son geometrisini devralır (çok adımlı iş).
"""
import json
import os
import time

from . import DRIVER_VERSION, progress
from .errors import QMError
from .geom import Molecule

TASKS = {}  # tür → işlev(ctx, step, mol) → (step_result, mol)


def task(name):
    def deco(fn):
        TASKS[name] = fn
        return fn
    return deco


def _load_tasks():
    # Görev modülleri kendini @task ile kaydeder; eksik modül o türü "desteklenmiyor" yapar
    import importlib
    import pkgutil
    pkg = importlib.import_module('molview_qm.tasks')
    for m in pkgutil.iter_modules(pkg.__path__):
        importlib.import_module(f'molview_qm.tasks.{m.name}')


class Context:
    def __init__(self, workdir, job):
        self.workdir = workdir
        self.job = job
        res = job.get('resources') or {}
        self.threads = max(1, int(res.get('threads') or 1))
        self.mem_mb = max(500, int(res.get('memMB') or 2000))
        self.prev_level = None       # önceki adımın düzeyi (yoğunluk yeniden kullanımı için)
        self.prev_level_same = False
        self.prev_chk = None

    def path(self, name):
        p = os.path.abspath(os.path.join(self.workdir, name))
        if not p.startswith(os.path.abspath(self.workdir) + os.sep):
            raise QMError('E_INPUT', 'Geçersiz dosya adı')
        return p


def set_threads(n):
    """İş parçacıkları yalnız hesap motorunun havuzunda (OpenMP). Matris kitaplığı kendi havuzunu da açarsa iki havuz
    birbirini meşgul bekler ve hesap 5-20 kat yavaşlar (4 çekirdekte ölçüldü: B3LYP, CCSD, GFN2). numpy yüklenmeden çağrılır."""
    os.environ['OMP_NUM_THREADS'] = str(n)
    for k in ('OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS', 'VECLIB_MAXIMUM_THREADS'):
        os.environ[k] = '1'
    # İş parçacıkları birbirini kısa süre meşgul, sonra uyuyarak bekler. Varsayılan uzun meşgul bekleme, bilgisayarda
    # başka program çalışırken kısa paralel bölümleri 40-400 kat yavaşlatıyordu (GFN2, 9 atom: 877 ms → 21 ms).
    os.environ.setdefault('GOMP_SPINCOUNT', '30000')
    os.environ.setdefault('KMP_BLOCKTIME', '1')


def _apply_resources(ctx):
    set_threads(ctx.threads)
    os.environ['PYSCF_MAX_MEMORY'] = str(ctx.mem_mb)
    os.environ.setdefault('PYSCF_TMPDIR', ctx.workdir)
    try:
        from pyscf import lib
        lib.num_threads(ctx.threads)
    except Exception:  # noqa: BLE001 — pyscf'siz yöntemler için önemsiz
        pass


def run_job(job_path):
    job_path = os.path.abspath(job_path)
    workdir = os.path.dirname(job_path)
    try:
        with open(job_path, encoding='utf-8') as f:
            job = json.load(f)
    except (OSError, ValueError) as e:
        raise QMError('E_INPUT', 'İş dosyası okunamadı', detail=e) from e
    if job.get('schema') != 1:
        raise QMError('E_INPUT', 'Desteklenmeyen iş dosyası sürümü')
    steps = job.get('steps') or []
    if not steps:
        raise QMError('E_INPUT', 'İşte adım yok')
    mol = Molecule.from_job(job.get('molecule') or {})
    ctx = Context(workdir, job)
    _apply_resources(ctx)
    _load_tasks()

    t0 = time.time()
    results = []
    prev_level = None
    error = None
    try:
        for i, step in enumerate(steps):
            typ = step.get('type')
            if typ not in TASKS:
                raise QMError('E_UNSUP', f'Bu sürümde desteklenmeyen iş türü: {typ}')
            if step.get('level') == '@prev':
                step = dict(step, level=prev_level)
            progress.emit('start', step=i, nsteps=len(steps), type=typ)
            try:
                res, mol = TASKS[typ](ctx, step, mol)
            except QMError as e:
                if e.partial is not None:
                    e.partial['type'] = typ
                    e.partial['ok'] = False
                    results.append(e.partial)
                raise
            res['type'] = typ
            res['ok'] = True
            results.append(res)
            prev_level = step.get('level')
            progress.emit('done', step=i, ok=True)
    except QMError as e:
        error = e
    except KeyboardInterrupt:
        error = QMError('E_CANCEL')
    except MemoryError:
        error = QMError('E_MEM')

    out = {
        'schema': 1, 'ok': error is None, 'driver': DRIVER_VERSION,
        'steps': results,
        'timing_s': round(time.time() - t0, 2),
    }
    if error is not None:
        out['error'] = error.to_dict()
    try:
        from .capabilities import report
        cap = report()
        out['engine'] = {'pack': cap.get('pack'), 'versions': cap.get('versions')}
    except Exception:  # noqa: BLE001
        pass
    tmp = ctx.path('result.json.tmp')
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(progress._clean(out), f, ensure_ascii=False, indent=1)
    os.replace(tmp, ctx.path('result.json'))
    if error is not None:
        raise error
    return out
