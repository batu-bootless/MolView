"""Sınama arka ucu: analitik çift potansiyeli (gerçek kimya değildir).

E = Σ_{i<j} ε [ (r0/r)¹² − 2(r0/r)⁶ ],  r0 = kovalent yarıçapların toplamı · 1,15,  ε = 50 mEh.
ε kimyasal bağ mertebesindedir: iyileştirme ölçütleri (mutlak kuvvet eşikleri) anlamlı kalsın diye.
Gradyanı kapalı biçimde verilir; öteleme ve dönme değişmezdir (gradyan toplamı sıfır). Amacı:
motor yolunun (iyileştirme, frekans, dinamik, havuz) model dosyası olmadan sınanabilmesi.
"""
import numpy as np

from ..geom import COVALENT
from ..units import BOHR_ANG

EPS = 5e-2          # Eh — bağ mertebesinde derinlik (gradyan eşikleri anlamlı olsun)
SCALE = 1.15        # r0 = SCALE · (r_i + r_j)


def _r0(numbers):
    r = np.array([COVALENT[z - 1] if 0 < z <= len(COVALENT) else 1.7 for z in numbers]) / BOHR_ANG
    return SCALE * (r[:, None] + r[None, :])


class StubCalc:
    def __init__(self, model=None):
        self.info = {'backend': 'stub', 'model': (model or {}).get('name') or 'sınama potansiyeli', 'unit': 'Eh'}
        self._z = None
        self._r0 = None

    def compute(self, numbers, coords_bohr, charge=0, spin=0, need_grad=True):
        x = np.asarray(coords_bohr, dtype=float).reshape(-1, 3)
        z = np.asarray(numbers, dtype=int)
        if self._z is None or len(self._z) != len(z) or np.any(self._z != z):
            self._z, self._r0 = z, _r0(z)
        d = x[:, None, :] - x[None, :, :]
        r = np.linalg.norm(d, axis=2)
        iu = np.triu_indices(len(z), 1)
        rr = r[iu]
        if np.any(rr < 1e-6):
            from ..errors import QMError
            raise QMError('E_INPUT', 'İki atom üst üste', hint='Yapıyı düzeltin')
        t = (self._r0[iu] / rr) ** 6
        e = float(EPS * np.sum(t * t - 2 * t))
        if not need_grad:
            return e, None
        # dE/dr = −12ε/r · (t² − t)
        dedr = -12 * EPS * (t * t - t) / rr
        g = np.zeros_like(x)
        u = d[iu] / rr[:, None]
        np.add.at(g, iu[0], dedr[:, None] * u)
        np.add.at(g, iu[1], -dedr[:, None] * u)
        return e, g
