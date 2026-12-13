"""Sayısal Hessian: analitik gradyanların merkezi farkı.

H[:, k] = (g(x + h e_k) − g(x − h e_k)) / 2h,  adım h = 0.005 Å (yaygın programlardaki varsayılan
mertebede). Aynı yer değiştirmelerde dipol de okunursa atomik kutup tensörü (APT, IR yoğunlukları
için) ek maliyetsiz elde edilir. Her yer değiştirmede 'hess' ilerleme olayı yayınlanır.
"""
import numpy as np

from .. import progress
from ..units import BOHR_ANG

STEP_ANG = 0.005


def numeric(engine, coords_ang, step_ang=STEP_ANG, dipole=True, label='hess'):
    """(H [Eh/Bohr², 3N×3N simetrik], APT [(N,3,3) e] ya da None)."""
    x0 = np.asarray(coords_ang, dtype=float).reshape(-1, 3)
    n3 = x0.size
    hb = step_ang / BOHR_ANG
    h = np.zeros((n3, n3))
    dmu = np.zeros((n3, 3)) if dipole else None
    total = 2 * n3
    done = 0
    progress.emit(label, done=0, total=total)
    for k in range(n3):
        gs, mus = [], []
        for sgn in (1.0, -1.0):
            x = x0.copy().ravel()
            x[k] += sgn * step_ang
            _, g = engine.energy_gradient(x.reshape(-1, 3), need_grad=True)
            gs.append(np.asarray(g, dtype=float).ravel())
            if dipole:
                mu = engine.dipole_au()
                if mu is None:
                    dipole = False
                    dmu = None
                else:
                    mus.append(np.asarray(mu, dtype=float))
            done += 1
            progress.emit(label, done=done, total=total)
        h[:, k] = (gs[0] - gs[1]) / (2 * hb)
        if dipole and len(mus) == 2:
            dmu[k] = (mus[0] - mus[1]) / (2 * hb)
    h = 0.5 * (h + h.T)
    apt = dmu.reshape(-1, 3, 3) if dmu is not None else None
    return h, apt


def numeric_from_gradient(grad_fn, coords_ang, step_ang=STEP_ANG):
    """Yalnız gradyan işlevinden (ör. dispersiyon düzeltmesi) sayısal Hessian; olay yayınlamaz."""
    x0 = np.asarray(coords_ang, dtype=float).reshape(-1, 3)
    n3 = x0.size
    hb = step_ang / BOHR_ANG
    h = np.zeros((n3, n3))
    for k in range(n3):
        x = x0.copy().ravel()
        x[k] += step_ang
        gp = np.asarray(grad_fn(x.reshape(-1, 3)), dtype=float).ravel()
        x[k] -= 2 * step_ang
        gm = np.asarray(grad_fn(x.reshape(-1, 3)), dtype=float).ravel()
        h[:, k] = (gp - gm) / (2 * hb)
    return 0.5 * (h + h.T)
