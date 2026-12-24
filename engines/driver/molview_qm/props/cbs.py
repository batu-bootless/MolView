"""Tam temel set (CBS) ekstrapolasyonu ve atomlaşma yoluyla oluşum entalpisi.

HF:  E(X) = E_CBS + B·exp(−α·X), α = 1,63 (Halkier ve ark., Chem. Phys. Lett. 302, 437 (1999))
Korelasyon: E(X) = E_CBS + A·X⁻³ (Helgaker ve ark., J. Chem. Phys. 106, 9639 (1997); Halkier ve ark.,
Chem. Phys. Lett. 286, 243 (1998))

Atomların deneysel ΔfH°(0 K) değerleri ve elementlerin H(298)−H(0) farkları: Curtiss, Raghavachari, Redfern ve Pople,
J. Chem. Phys. 106, 1063 (1997), Tablo I (kaynağı NIST-JANAF çizelgeleri). Atomik spin–yörünge düzeltmeleri:
Curtiss ve ark., J. Chem. Phys. 109, 7764 (1998) (deneysel ince yapı ağırlıklı ortalamaları).
"""
import math

ALPHA_HF = 1.63
CARD = {'dz': 2, 'tz': 3, 'qz': 4, '5z': 5}

# Element: (çokluk, ΔfH°(0 K) kcal/mol, H298−H0 kcal/mol [elementin standart hâli], spin–yörünge mEh)
ATOMS = {
    'H': (2, 51.63, 1.01, 0.0), 'He': (1, 0.0, 1.48, 0.0),
    'Li': (2, 37.69, 1.10, 0.0), 'Be': (1, 76.48, 0.46, 0.0), 'B': (2, 136.2, 0.29, -0.05), 'C': (3, 169.98, 0.25, -0.14),
    'N': (4, 112.53, 1.04, 0.0), 'O': (3, 58.99, 1.04, -0.36), 'F': (2, 18.47, 1.05, -0.61), 'Ne': (1, 0.0, 1.48, 0.0),
    'Na': (2, 25.69, 1.54, 0.0), 'Mg': (1, 34.87, 1.19, 0.0), 'Al': (2, 78.23, 1.08, -0.34), 'Si': (3, 106.6, 0.76, -0.68),
    'P': (4, 75.42, 1.28, 0.0), 'S': (3, 65.66, 1.05, -0.89), 'Cl': (2, 28.59, 1.10, -1.34), 'Ar': (1, 0.0, 1.48, 0.0),
}


def hf_cbs(ex, ey, x, y, alpha=ALPHA_HF):
    """İki noktalı üstel ekstrapolasyon (x < y kardinal sayılar)."""
    a, b = math.exp(-alpha * x), math.exp(-alpha * y)
    return (ex * b - ey * a) / (b - a)


def corr_cbs(ex, ey, x, y):
    """İki noktalı X⁻³ ekstrapolasyonu."""
    return (y ** 3 * ey - x ** 3 * ex) / (y ** 3 - x ** 3)


def formation(symbols, e_atoms, e0_mol, dh_mol):
    """Atomlaşma yoluyla oluşum entalpisi (kcal/mol).

    e_atoms: element → toplam enerji (Eh, spin–yörünge dahil); e0_mol: E + ZPE (Eh); dh_mol: H(298) − H(0) (kcal/mol)."""
    from ..units import HARTREE_KCAL
    d0 = (sum(e_atoms[s] for s in symbols) - e0_mol) * HARTREE_KCAL
    h0 = sum(ATOMS[s][1] for s in symbols) - d0
    h298 = h0 + dh_mol - sum(ATOMS[s][2] for s in symbols)
    return {'D0_kcal': d0, 'dHf0_kcal': h0, 'dHf298_kcal': h298}
