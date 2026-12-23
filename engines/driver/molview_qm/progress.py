"""İlerleme olayları: stdout'a her satıra bir JSON nesnesi.

Ana süreç satırları okuyup arayüze iletir (IPC qm-progress). Python'un kendi uyarıları ve
motorların ekrana yazdıkları stderr'e yönlendirilir; stdout yalnızca olaylar içindir.
"""
import contextlib
import json
import math
import sys
import time

_out = sys.stdout
_mute = 0
_t0 = time.time()


def _clean(v):
    # NaN/sonsuz JSON'da geçersiz: null yazılır; numpy türleri düz Python'a çevrilir
    if isinstance(v, float):
        return v if math.isfinite(v) else None
    if isinstance(v, dict):
        return {str(k): _clean(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [_clean(x) for x in v]
    if hasattr(v, 'tolist'):
        return _clean(v.tolist())
    if hasattr(v, 'item'):
        return _clean(v.item())
    return v


@contextlib.contextmanager
def muted():
    """Alt hesapların (konformer başına frekans gibi) olaylarını susturur; üst görev kendi olayını yayınlar."""
    global _mute
    _mute += 1
    try:
        yield
    finally:
        _mute -= 1


def emit(ev, **fields):
    if _mute:
        return
    rec = {'ev': ev, 't': round(time.time() - _t0, 3)}
    rec.update(_clean(fields))
    _out.write(json.dumps(rec, ensure_ascii=False) + '\n')
    _out.flush()


def redirect_stdout():
    """Motorların print çıktısını stderr'e yönlendirir; olaylar asıl stdout'tan yazılmaya devam eder."""
    sys.stdout = sys.stderr
