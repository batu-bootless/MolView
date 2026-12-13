"""Elektrik çok kutupları: dipol, kuadrupol, oktupol, heksadekapol.

Başlangıç noktası çekirdek yükü merkezidir (dipol ile aynı). Kartezyen (izsiz olmayan) momentler
M_ab… = Σ_A Z_A R_a R_b… − ∫ ρ r_a r_b…; kuadrupol ayrıca Buckingham izsiz biçiminde
Θ_ab = (3 M_ab − δ_ab tr M) / 2 verilir. Birimler: D, D·Å, D·Å², D·Å³ (1 e·a0ⁿ → D·Åⁿ⁻¹).
Buckingham, Q. Rev. Chem. Soc. 13, 183 (1959).
"""
import itertools

import numpy as np

from ..units import AU_DEBYE, BOHR_ANG

ORDERS = {1: 'int1e_r', 2: 'int1e_rr', 3: 'int1e_rrr', 4: 'int1e_rrrr'}
NAMES = {1: 'dipole', 2: 'quadrupole', 3: 'octupole', 4: 'hexadecapole'}


def charge_center(mol):
    z = mol.atom_charges()
    return np.einsum('i,ix->x', z, mol.atom_coords()) / z.sum()


def raw_moments(mol, dmt, origin, max_order=4):
    """{n: tensör (3,)*n} atomik birimde (e·a0ⁿ)."""
    z = mol.atom_charges()
    r = mol.atom_coords() - origin
    out = {}
    with mol.with_common_orig(origin):
        for n in range(1, max_order + 1):
            ints = mol.intor_symmetric(ORDERS[n]) if n <= 2 else mol.intor(ORDERS[n])
            el = np.einsum('xij,ji->x', ints.reshape(3 ** n, *dmt.shape), dmt).reshape((3,) * n)
            nuc = np.zeros((3,) * n)
            for a in range(mol.natm):
                t = r[a]
                for _ in range(n - 1):
                    t = np.multiply.outer(t, r[a])
                nuc += z[a] * t
            out[n] = nuc - el
    return out


def traceless_quadrupole(q):
    return 1.5 * q - 0.5 * np.trace(q) * np.eye(3)


def _unique(t):
    """Simetrik tensörün benzersiz bileşenleri: {'xx': …, 'xy': …}."""
    n = t.ndim
    out = {}
    for idx in itertools.combinations_with_replacement(range(3), n):
        out[''.join('xyz'[i] for i in idx)] = float(t[idx])
    return out


def moments(mol, dmt, origin=None, max_order=4):
    origin = charge_center(mol) if origin is None else np.asarray(origin)
    raw = raw_moments(mol, dmt, origin, max_order)
    res = {'origin': 'nuclear_charge_center', 'origin_ang': (origin * BOHR_ANG).tolist()}
    for n, t in raw.items():
        conv = AU_DEBYE * BOHR_ANG ** (n - 1)
        if n == 1:
            res['dipole'] = {'D': (t * conv).tolist(), 'au': t.tolist(), 'total_D': float(np.linalg.norm(t) * conv)}
            continue
        entry = {'cartesian': _unique(t * conv)}
        if n == 2:
            th = traceless_quadrupole(t) * conv
            w = np.linalg.eigvalsh(th)
            entry['traceless'] = _unique(th)
            entry['principal'] = [float(x) for x in w]
        res[NAMES[n]] = entry
    return res
