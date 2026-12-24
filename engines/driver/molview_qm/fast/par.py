"""Blokları iş parçacıklarına dağıtma.

BLAS tek iş parçacıklıdır (job.set_threads); dgemm ve einsum GIL'i bıraktığından bloklar ayrı
iş parçacıklarında neredeyse tam hızlanır. İşlev içinde OpenMP kullanan çağrı yapılmaz.
"""
from concurrent.futures import ThreadPoolExecutor


def nthreads():
    from pyscf import lib
    return max(1, int(lib.num_threads()))


def pmap(fn, items, n=None):
    """fn(item) → sonuçlar, girdi sırasıyla. Hata olduğu gibi yükselir."""
    items = list(items)
    n = min(n or nthreads(), len(items))
    if n <= 1:
        return [fn(x) for x in items]
    with ThreadPoolExecutor(n) as ex:
        return list(ex.map(fn, items))


def _add(o, v):
    o += v


def psum(fn, items, zero, n=None, join=_add):
    """Her iş parçacığı kendi toplayıcısına ekler: fn(item, acc). zero() yeni toplayıcı (dizi listesi) verir."""
    items = list(items)
    n = min(n or nthreads(), max(1, len(items)))
    if n <= 1:
        acc = zero()
        for x in items:
            fn(x, acc)
        return acc
    it = iter(items)
    from threading import Lock
    lock = Lock()

    def work(_):
        acc = zero()
        while True:
            with lock:
                x = next(it, it)
            if x is it:
                return acc
            fn(x, acc)

    with ThreadPoolExecutor(n) as ex:
        accs = list(ex.map(work, range(n)))
    out = accs[0]
    if hasattr(out, 'shape'):
        for a in accs[1:]:
            out += a
        return out
    for a in accs[1:]:
        for o, v in zip(out, a):
            join(o, v)
    return out
