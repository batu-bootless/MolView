"""Raman aktiviteleri: kutuplanabilirlik türevleri, normal mod boyunca merkezi fark.

Her mod için geometri ±δQ itilir, statik kutuplanabilirlik (CPHF/CPKS) hesaplanır:
  α'_i = (α(+δ) − α(−δ)) / 2δ
  a' = tr(α')/3,  γ'² = ½[(α'xx−α'yy)² + (α'yy−α'zz)² + (α'zz−α'xx)² + 6(α'xy² + α'yz² + α'zx²)]
  Aktivite S = 45 a'² + 7 γ'²  (Å⁴/amu),  depolarizasyon ρ = 3γ'² / (45 a'² + 4γ'²)
δ, modun en büyük atom yer değiştirmesi 0.005 Å olacak biçimde seçilir. Lazer dalga boyu ve
sıcaklığa bağlı diferansiyel kesit arayüzde aktiviteden hesaplanır (js/spectrum.js).
"""
import numpy as np

from .. import progress
from ..units import BOHR_ANG

MAX_DISP_ANG = 0.005


def invariants(dalpha):
    d = np.asarray(dalpha, dtype=float)
    a = np.trace(d) / 3.0
    g2 = 0.5 * ((d[0, 0] - d[1, 1]) ** 2 + (d[1, 1] - d[2, 2]) ** 2 + (d[2, 2] - d[0, 0]) ** 2
                + 6 * (d[0, 1] ** 2 + d[1, 2] ** 2 + d[0, 2] ** 2))
    return a, g2


def activities(engine, coords_ang, vib, skip_imaginary=True):
    """Mod başına (aktivite Å⁴/amu, depolarizasyon oranı); sanal modlarda None."""
    x0 = np.asarray(coords_ang, dtype=float).reshape(-1, 3)
    nm = vib['norm_mode']                      # (nmode, N, 3), Bohr / (Bohr·amu½) = 1/amu½
    freqs = vib['freqs_cm']
    todo = [i for i in range(len(freqs)) if not (skip_imaginary and freqs[i] < 0)]
    total = 2 * len(todo)
    progress.emit('raman', done=0, total=total)
    act = [None] * len(freqs)
    depol = [None] * len(freqs)
    done = 0
    for i in todo:
        d = nm[i]                                # kartezyen (Bohr) / birim Q (Bohr·amu½)
        mx = np.sqrt((d * d).sum(1)).max()       # Bohr / (Bohr·amu½)
        dq = (MAX_DISP_ANG / BOHR_ANG) / mx      # Bohr·amu½
        al = []
        for sgn in (1.0, -1.0):
            x = x0 + sgn * dq * d * BOHR_ANG     # Å
            engine.energy_gradient(x, need_grad=False)
            al.append(engine.polarizability_au())
            done += 1
            progress.emit('raman', done=done, total=total)
        da = (al[0] - al[1]) / (2 * dq)          # Bohr³ / (Bohr·amu½) = Bohr² / amu½
        da = da * BOHR_ANG ** 2                  # Å² / amu½
        a, g2 = invariants(da)
        s = 45 * a * a + 7 * g2
        act[i] = float(s)
        den = 45 * a * a + 4 * g2
        depol[i] = float(3 * g2 / den) if den > 1e-14 else 0.0
    return act, depol
