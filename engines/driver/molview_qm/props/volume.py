"""Moleküler hacim: elektron yoğunluğunun 0.001 e/bohr³ eş-yüzeyinin içi (Monte Carlo).

Molekülü saran kutuda düzgün rastgele noktalar; yoğunluğu eşikten büyük olanların payı × kutu
hacmi. Standart hata binom dağılımından; tohum sabit olduğundan sonuç yeniden üretilebilir.
Önerilen Onsager boşluk yarıçapı a0 = (3V/4π)^(1/3) + 0.5 Å.
Bader, Carroll, Cheeseman, Chang, JACS 109, 7968 (1987) (0.001 au yüzeyi).
"""
import numpy as np

from ..units import AVOGADRO, BOHR_ANG

ISO = 0.001
MARGIN_BOHR = 7.0
BATCH = 20000


def _rho(mol, dmt, pts):
    from pyscf.dft import numint
    ao = mol.eval_gto('GTOval', pts)
    return numint.eval_rho(mol, ao, dmt)


def molecular_volume(mol, dmt, iso=ISO, seed=12345, rel_err=0.01, min_points=100000, max_points=2000000):
    xyz = mol.atom_coords()
    lo = xyz.min(0) - MARGIN_BOHR
    hi = xyz.max(0) + MARGIN_BOHR
    box = float(np.prod(hi - lo))
    rng = np.random.default_rng(seed)
    n = inside = 0
    while n < max_points:
        pts = lo + (hi - lo) * rng.random((BATCH, 3))
        inside += int((_rho(mol, dmt, pts) > iso).sum())
        n += BATCH
        if n >= min_points and inside > 0:
            p = inside / n
            if np.sqrt(p * (1 - p) / n) * box <= rel_err * p * box:
                break
    p = inside / n
    v = p * box
    err = np.sqrt(p * (1 - p) / n) * box
    v_ang = v * BOHR_ANG ** 3
    cm3 = v_ang * 1e-24 * AVOGADRO
    radius = (3 * v_ang / (4 * np.pi)) ** (1 / 3)
    return {
        'iso_au': iso, 'bohr3': float(v), 'bohr3_err': float(err), 'ang3': float(v_ang),
        'ang3_err': float(err * BOHR_ANG ** 3), 'cm3_mol': float(cm3),
        'cm3_mol_err': float(err * BOHR_ANG ** 3 * 1e-24 * AVOGADRO), 'points': int(n), 'seed': int(seed),
        'onsager_radius_ang': float(radius + 0.5),
    }


def grid_volume(mol, dmt, iso=ISO, spacing=0.2):
    """Aynı hacmin düzgün ızgarada sayımla tahmini (testlerde bağımsız denetim için)."""
    xyz = mol.atom_coords()
    lo = xyz.min(0) - MARGIN_BOHR
    hi = xyz.max(0) + MARGIN_BOHR
    axes = [np.arange(lo[k] + spacing / 2, hi[k], spacing) for k in range(3)]
    gx, gy, gz = np.meshgrid(*axes, indexing='ij')
    pts = np.stack([gx.ravel(), gy.ravel(), gz.ravel()], axis=1)
    count = 0
    for p0 in range(0, len(pts), BATCH * 5):
        count += int((_rho(mol, dmt, pts[p0:p0 + BATCH * 5]) > iso).sum())
    return count * spacing ** 3
