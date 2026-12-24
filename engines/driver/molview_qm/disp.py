"""Dispersiyon düzeltmeleri: D3(0), D3(BJ), D4 ve ωB97X-D'nin kendi (Chai–Head-Gordon) terimi.

Hepsi (enerji Eh, gradyan Eh/Bohr (N,3)) döndürür. D3 üç cisim terimi olmadan (yaygın program
varsayılanı), D4 üç cisim terimiyle (yöntemin özgün tanımı) hesaplanır.
"""
import numpy as np

from .errors import QMError
from .level import DISP_LABEL, DOUBLE_HYBRID, functional

# Grimme D2 (J. Comput. Chem. 27, 1787 (2006)) C6 [J nm⁶ mol⁻¹] ve R0 [Å], H–Xe.
_D2_C6 = [0.14, 0.08, 1.61, 1.61, 3.13, 1.75, 1.23, 0.70, 0.75, 0.63, 5.71, 5.71, 10.79, 9.23, 7.84, 5.57,
          5.07, 4.61, 10.80, 10.80] + [10.80] * 10 + [16.99, 17.10, 16.37, 12.64, 12.47, 12.01, 24.67, 24.67] + \
         [24.67] * 10 + [37.32, 38.71, 38.44, 31.74, 31.50, 29.99]
_D2_R0 = [1.001, 1.012, 0.825, 1.408, 1.485, 1.452, 1.397, 1.342, 1.287, 1.243, 1.144, 1.364, 1.639, 1.716,
          1.705, 1.683, 1.639, 1.595, 1.485, 1.474] + [1.562] * 10 + [1.649, 1.727, 1.760, 1.771, 1.749, 1.727,
                                                                     1.628, 1.606] + [1.639] * 10 + \
         [1.672, 1.804, 1.881, 1.892, 1.892, 1.881]
_C6_AU = 17.34527758  # J nm⁶ mol⁻¹ → Eh Bohr⁶
_ANG = 1.0 / 0.529177210903  # Å → Bohr


def chg(numbers, coords_bohr, a=6.0, s6=1.0):
    """ωB97X-D dispersiyonu (Chai & Head-Gordon, PCCP 10, 6615 (2008)):
    E = −s6 Σ C6ij / R⁶ · 1 / (1 + a (R/Rr)⁻¹²),  C6ij = √(C6i C6j),  Rr = R0i + R0j."""
    z = np.asarray(numbers, dtype=int)
    if z.max() > len(_D2_C6):
        raise QMError('E_UNSUP', 'ωB97X-D dispersiyon parametreleri ksenondan (Z=54) ağır elementleri kapsamıyor',
                      hint='Ağır element için ωB97X-D3(BJ) ya da D3(BJ)/D4 eklenmiş bir fonksiyonel seçin')
    c6 = np.array([_D2_C6[i - 1] for i in z]) * _C6_AU
    r0 = np.array([_D2_R0[i - 1] for i in z]) * _ANG
    x = np.asarray(coords_bohr, dtype=float).reshape(-1, 3)
    n = len(z)
    e = 0.0
    g = np.zeros((n, 3))
    for i in range(n):
        d = x[i] - x[i + 1:]                    # (m,3)
        r = np.sqrt((d * d).sum(1))
        c = np.sqrt(c6[i] * c6[i + 1:])
        rr = r0[i] + r0[i + 1:]
        u = a * (r / rr) ** -12                  # a (R/Rr)^-12
        f = 1.0 / (1.0 + u)
        ep = -s6 * c / r ** 6 * f
        e += ep.sum()
        # dE/dR = s6 C [6 f / R⁷ − f² · 12 u / R⁷]  (−C/R⁶ türevi + sönümleme türevi)
        dedr = s6 * c * (6.0 * f - 12.0 * u * f * f) / r ** 7
        gv = (dedr / r)[:, None] * d
        g[i] += gv.sum(0)
        g[i + 1:] -= gv
    return float(e), g


def _d3(pmol, name, version):
    from dftd3.pyscf import DFTD3Dispersion
    try:
        r = DFTD3Dispersion(pmol, xc=name, version=version, atm=False).kernel()  # (E, grad[, virial])
        e, g = r[0], r[1]
    except Exception as ex:  # noqa: BLE001 — parametre yok
        raise QMError('E_INPUT', f'{name.upper()} için {DISP_LABEL[version]} parametresi yok', detail=ex) from ex
    return float(e), np.asarray(g).reshape(-1, 3)


def _d4(pmol, name):
    from dftd4.pyscf import DFTD4Dispersion
    try:
        r = DFTD4Dispersion(pmol, xc=name, atm=True).kernel()
        e, g = r[0], r[1]
    except Exception as ex:  # noqa: BLE001
        raise QMError('E_INPUT', f'{name.upper()} için D4 parametresi yok', detail=ex) from ex
    return float(e), np.asarray(g).reshape(-1, 3)


def compute(level, pmol):
    """Seçilen düzeltmenin (E, grad). Düzeltme yoksa (0, sıfır) döner."""
    n = pmol.natm
    zero = (0.0, np.zeros((n, 3)))
    real = [i for i in range(n) if not pmol.atom_symbol(i).upper().startswith('GHOST')]
    if len(real) < n:
        # Hayalet atomlar yalnız temel fonksiyon taşır; dispersiyon gerçek atomlardan hesaplanır
        if not real:
            return zero
        sub = _subset(pmol, real)
        e, g = compute(level, sub)
        zero[1][real] = g
        return e, zero[1]
    m = level['method']
    kind = level.get('disp') or 'none'
    if m == 'dft':
        f = functional(level['xc'])
        if f['builtin'] == 'chg':
            return chg([_z(pmol, i) for i in range(n)], pmol.atom_coords())
        if f['builtin'] == 'd3bj':
            return _d3(pmol, f['d3'], 'd3bj')
        name3, name4 = f['d3'], f['d4']
    elif m in DOUBLE_HYBRID:
        name3 = name4 = DOUBLE_HYBRID[m][4]
    else:
        name3 = name4 = 'hf'
    if kind == 'none':
        return zero
    if kind in ('d3bj', 'd3zero'):
        if not name3:
            raise QMError('E_INPUT', f'Bu fonksiyonel için {DISP_LABEL[kind]} parametresi yok')
        return _d3(pmol, name3, kind)
    if kind == 'd4':
        if not name4:
            raise QMError('E_INPUT', 'Bu fonksiyonel için D4 parametresi yok')
        return _d4(pmol, name4)
    raise QMError('E_INPUT', f'Bilinmeyen dispersiyon: {kind}')


def _z(pmol, i):
    # ECP'li atomda atom_charges() çekirdek elektronları düşülmüş yükü verir; dispersiyon gerçek Z ister
    from .geom import Z_OF
    return Z_OF[pmol.atom_pure_symbol(i).lower()]


def _subset(pmol, keep):
    """Yalnız verilen atomları taşıyan küçük molekül (dispersiyon kitaplıkları atom türü ve konum okur)."""
    from pyscf import gto
    x = pmol.atom_coords()
    m = gto.Mole()
    m.atom = [[pmol.atom_pure_symbol(i), tuple(x[i])] for i in keep]
    m.unit = 'Bohr'
    m.basis = {}
    m.verbose = 0
    m.spin = None
    m.charge = 0
    m.build(parse_arg=False)
    return m
