"""Sayısal Hessian: analitik gradyanların merkezi farkı.

H[:, k] = (g(x + h e_k) − g(x − h e_k)) / 2h,  adım h = 0.005 Å (yaygın programlardaki varsayılan
mertebede). Aynı yer değiştirmelerde dipol de okunursa atomik kutup tensörü (APT, IR yoğunlukları
için) ek maliyetsiz elde edilir. Her yer değiştirmede 'hess' ilerleme olayı yayınlanır. Noktalar bağımsız
olduğundan uzun hesaplarda ayrı süreçlere dağıtılır (molview_qm.pool).
"""
import numpy as np

from .. import pool, progress
from ..units import BOHR_ANG

STEP_ANG = 0.005


def numeric(engine, coords_ang, step_ang=STEP_ANG, dipole=True, label='hess'):
    """(H [Eh/Bohr², 3N×3N simetrik], APT [(N,3,3) e] ya da None)."""
    x0 = np.asarray(coords_ang, dtype=float).reshape(-1, 3)
    n3 = x0.size
    hb = step_ang / BOHR_ANG
    points = []
    for k in range(n3):
        for sgn in (1.0, -1.0):
            x = x0.copy().ravel()
            x[k] += sgn * step_ang
            points.append(x.reshape(-1, 3))
    done = [0]

    def step():
        done[0] += 1
        progress.emit(label, done=done[0], total=len(points))
    progress.emit(label, done=0, total=len(points))
    rs = pool.gradients(engine, points, dipole, step)
    h = np.array([(rs[2 * k][1] - rs[2 * k + 1][1]).ravel() for k in range(n3)]) / (2 * hb)
    apt = None
    if dipole and all(r[2] is not None for r in rs):
        apt = np.array([rs[2 * k][2] - rs[2 * k + 1][2] for k in range(n3)]).reshape(-1, 3, 3) / (2 * hb)
    return 0.5 * (h + h.T), apt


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
