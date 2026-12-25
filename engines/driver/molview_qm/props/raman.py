"""Raman aktiviteleri: kutuplanabilirliğin geometriye göre türevleri.

∂α_ij/∂R = −∂²g_R/∂F_i∂F_j: enerji gradyanının dış elektrik alanına göre ikinci türevi. Geometri sabit
kaldığından molekül ne kadar büyük olursa olsun 12 alan noktası yeter; integraller ve ızgara ortaktır.
Alan verilemeyen motorlarda her mod boyunca geometri ±δQ itilir ve kutuplanabilirlik (CPHF/CPKS) hesaplanır:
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
FIELD = 0.004                                # au
MIN_MODES = 6                                # bu kadar ve daha az modda modlar boyunca itmek daha ucuz
DIRECTIONS = ((0, 0), (1, 1), (2, 2), (0, 1), (0, 2), (1, 2))


def invariants(dalpha):
    d = np.asarray(dalpha, dtype=float)
    a = np.trace(d) / 3.0
    g2 = 0.5 * ((d[0, 0] - d[1, 1]) ** 2 + (d[1, 1] - d[2, 2]) ** 2 + (d[2, 2] - d[0, 0]) ** 2
                + 6 * (d[0, 1] ** 2 + d[1, 2] ** 2 + d[0, 2] ** 2))
    return a, g2


def alpha_derivatives(engine, step=FIELD):
    """∂α/∂R (N, 3, 3, 3), Bohr²: gradyanın alana göre ikinci merkezi farkı. engine son hesabı bu geometride yapmış olmalı."""
    total, done = 2 * len(DIRECTIONS) + 1, 0
    progress.emit('raman', done=0, total=total)

    def grad(f):
        nonlocal done
        e = engine.with_field(f, 'raman-field.h5')
        try:
            g = np.asarray(e.energy_gradient(engine.coords, need_grad=True)[1]).reshape(-1, 3)
        finally:
            e.close()
        done += 1
        progress.emit('raman', done=done, total=total)
        return g
    g0 = grad(np.zeros(3))
    out = np.zeros((len(g0), 3, 3, 3))
    for i, j in DIRECTIONS:
        f = np.zeros(3)
        f[i] += step
        if i != j:
            f[j] += step
        d2 = -(grad(f) - 2 * g0 + grad(-f)) / step ** 2
        if i == j:
            out[:, :, i, i] = d2
        else:
            d2 = .5 * (d2 - out[:, :, i, i] - out[:, :, j, j])
            out[:, :, i, j] = out[:, :, j, i] = d2
    return out


def _summary(da):
    """∂α/∂Q (Å²/amu½) → (aktivite, depolarizasyon)."""
    a, g2 = invariants(da)
    den = 45 * a * a + 4 * g2
    return float(45 * a * a + 7 * g2), float(3 * g2 / den) if den > 1e-14 else 0.0


def activities(engine, coords_ang, vib, skip_imaginary=True, tensors=False, force=False):
    """Mod başına (aktivite Å⁴/amu, depolarizasyon oranı); sanal modlarda None.

    tensors: üçüncü değer ∂α/∂R (N, 3, 9) olur (modlar boyunca itilen küçük moleküllerde None; force: onlarda da alan türevi)."""
    if hasattr(engine, 'with_field') and (force or len(vib['freqs_cm']) > MIN_MODES):
        d = alpha_derivatives(engine)
        out = [None if skip_imaginary and w < 0 else _summary(np.einsum('nx,nxij->ij', q, d) * BOHR_ANG ** 2)
               for q, w in zip(vib['norm_mode'], vib['freqs_cm'])]
        r = [o and o[0] for o in out], [o and o[1] for o in out]
        return (*r, d.reshape(len(d), 3, 9)) if tensors else r
    r = activities_by_mode(engine, coords_ang, vib, skip_imaginary)
    return (*r, None) if tensors else r


def activities_by_mode(engine, coords_ang, vib, skip_imaginary=True):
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
        act[i], depol[i] = _summary(da)
    return act, depol
