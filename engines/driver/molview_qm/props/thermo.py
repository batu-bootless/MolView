"""Termokimya: katı dönücü – harmonik salınıcı (RRHO) ve yarı-RRHO.

Bölüşüm fonksiyonları ideal gaz için (NIST CCCBDB'deki ve yaygın programlardaki tanımlar):
  öteleme  q = (2π M kT / h²)^{3/2} · kT / P
  dönme    doğrusal q = kT / (σ h B);  doğrusal olmayan q = √π (kT/h)^{3/2} / (σ √(ABC))
  titreşim her pozitif mod için harmonik salınıcı (sanal modlar dışarıda)
  elektronik S = R ln(çokluk)
Yarı-RRHO:
  entropi  — Grimme, Chem. Eur. J. 18, 9955 (2012): S = w S_HO + (1−w) S_serbest dönücü,
             w = 1 / (1 + (ν0/ν)⁴), μ' = μ B_av / (μ + B_av), μ = h / (8π² c ν)
  entalpi  — Li, Gomes, Sharada, Bell, Head-Gordon, J. Phys. Chem. C 119, 1840 (2015):
             E = w E_HO + (1−w) RT/2 (sıfır nokta enerjisi dahil)
Ölçek: frekans ölçeği ısıl katkılara ve yarı-RRHO ağırlığına, ZPE ölçeği sıfır nokta enerjisine
uygulanır (ikisi 1 iken motorun kendi termokimya işleviyle birebir aynıdır).

Aynı formüller arayüzde js/thermo.js'de de var (T/P değişince anında yeniden hesap); iki uygulama
testle eşitlenir.
"""
import numpy as np

from ..errors import QMError
from ..units import AMU_KG, ATM_PA, BOHR_ANG, BOLTZMANN_J, HARTREE_J, LIGHT_SPEED, PLANCK_J
from .vib import rotational_constants_ghz, rotor_type

BAV_DEFAULT = 1e-44   # kg m², Grimme 2012
FREQ0_DEFAULT = 100.0  # cm⁻¹

# Nokta grubu → dönme simetri sayısı (CCCBDB)
_FIXED_SIGMA = {'C1': 1, 'Ci': 1, 'Cs': 1, 'Coov': 1, 'C∞v': 1, 'SO3': 1, 'Kh': 1,
                'Dooh': 2, 'D∞h': 2, 'T': 12, 'Td': 12, 'Th': 12, 'O': 24, 'Oh': 24, 'I': 60, 'Ih': 60}


def symmetry_number(group):
    g = str(group or 'C1')
    if g in _FIXED_SIGMA:
        return _FIXED_SIGMA[g]
    digits = ''.join(ch for ch in g if ch.isdigit())
    n = int(digits) if digits else 1
    if g[0] == 'C':
        return n
    if g[0] == 'D':
        return 2 * n
    if g[0] == 'S':
        return max(1, n // 2)
    return 1


def point_group(symbols, coords_ang, tol_bohr=5e-3):
    """Nokta grubu (motorun simetri modülüyle; tolerans eniyilenmiş geometrilerdeki gürültüyü kaldırır)."""
    try:
        from pyscf import symm
        from pyscf.symm import geom
    except Exception:  # noqa: BLE001 — motor yoksa simetrisiz say
        return 'C1'
    atoms = [(s, np.asarray(c, dtype=float) / BOHR_ANG) for s, c in zip(symbols, coords_ang)]
    old = geom.TOLERANCE
    try:
        geom.TOLERANCE = tol_bohr
        return symm.detect_symm(atoms)[0]
    except Exception:  # noqa: BLE001 — tespit başarısızsa simetrisiz
        return 'C1'
    finally:
        geom.TOLERANCE = old


def thermo(e0, freqs_cm, masses, coords_ang, mult=1, temperature=298.15, pressure_atm=1.0, sym_number=1,
           qrrho=False, qrrho_enthalpy=False, freq0=FREQ0_DEFAULT, bav=BAV_DEFAULT, freq_scale=1.0, zpe_scale=1.0):
    """Termokimya. Enerjiler Eh, entropi ve ısı sığası Eh/K (molekül başına; mol başına değer = × NA)."""
    T = float(temperature)
    P = float(pressure_atm) * ATM_PA
    if not T > 0:
        raise QMError('E_INPUT', 'Sıcaklık sıfırdan büyük olmalı')
    if not P > 0:
        raise QMError('E_INPUT', 'Basınç sıfırdan büyük olmalı')
    sigma = float(sym_number)
    if not sigma >= 1:
        raise QMError('E_INPUT', 'Simetri sayısı en az 1 olmalı')
    kB, h, c = BOLTZMANN_J, PLANCK_J, LIGHT_SPEED
    R = kB / HARTREE_J  # Eh/K
    m = np.asarray(masses, dtype=float)
    x = np.asarray(coords_ang, dtype=float).reshape(-1, 3) / BOHR_ANG
    out = {'T': T, 'P_atm': float(pressure_atm), 'sym_number': sigma, 'mult': int(mult), 'E0': float(e0),
           'qrrho': bool(qrrho), 'qrrho_enthalpy': bool(qrrho_enthalpy), 'freq0': float(freq0), 'bav': float(bav),
           'freq_scale': float(freq_scale), 'zpe_scale': float(zpe_scale)}
    parts = {}

    parts['elec'] = {'E': 0.0, 'H': 0.0, 'S': R * np.log(max(1, int(mult))), 'Cv': 0.0, 'Cp': 0.0}

    mtot = m.sum() * AMU_KG
    q_tr = (2 * np.pi * mtot * kB * T / h ** 2) ** 1.5 * kB * T / P
    parts['trans'] = {'E': 1.5 * R * T, 'H': 2.5 * R * T, 'S': R * (2.5 + np.log(q_tr)), 'Cv': 1.5 * R, 'Cp': 2.5 * R}

    rot = rotational_constants_ghz(m, x)
    rtype = rotor_type(rot) if len(m) > 1 else 'atom'
    out['rotor'] = rtype
    out['rot_const_ghz'] = [float(v) if np.isfinite(v) else None for v in rot]
    if rtype == 'atom':
        parts['rot'] = {'E': 0.0, 'H': 0.0, 'S': 0.0, 'Cv': 0.0, 'Cp': 0.0}
    elif rtype == 'linear':
        q_rot = kB * T / (sigma * h * rot[1] * 1e9)
        parts['rot'] = {'E': R * T, 'H': R * T, 'S': R * (1 + np.log(q_rot)), 'Cv': R, 'Cp': R}
    else:
        abc = rot * 1e9
        q_rot = (kB * T / h) ** 1.5 * np.sqrt(np.pi) / (sigma * np.sqrt(np.prod(abc)))
        parts['rot'] = {'E': 1.5 * R * T, 'H': 1.5 * R * T, 'S': R * (1.5 + np.log(q_rot)), 'Cv': 1.5 * R, 'Cp': 1.5 * R}

    f = np.asarray(freqs_cm, dtype=float)
    pos = f[f > 0]
    out['n_modes_used'] = int(len(pos))
    out['n_imag_excluded'] = int((f < 0).sum())
    to_k = 100 * c * h / kB                       # cm⁻¹ → K
    th_f = pos * freq_scale * to_k               # ısıl katkılar
    th_z = pos * zpe_scale * to_k                # sıfır nokta
    rt = th_f / T
    ex = np.exp(-rt)
    zpe_i = 0.5 * R * th_z
    s_vib = R * (rt * ex / (1 - ex) - np.log(1 - ex))
    e_vib = zpe_i + R * th_f * ex / (1 - ex)
    cv = R * (ex * rt ** 2 / (1 - ex) ** 2)
    if qrrho or qrrho_enthalpy:
        fs = pos * freq_scale
        w = 1.0 / (1.0 + (float(freq0) / fs) ** 4)
    if qrrho:
        mu = h / (8 * np.pi ** 2 * fs * c * 100)
        mu = mu * bav / (mu + bav)
        s_free = R * (0.5 + 0.5 * np.log(8 * np.pi ** 3 * mu * kB * T / h ** 2))
        s_vib = w * s_vib + (1 - w) * s_free
    if qrrho_enthalpy:
        e_vib = w * e_vib + (1 - w) * 0.5 * R * T
    zpe = float(zpe_i.sum())
    parts['vib'] = {'E': float(e_vib.sum()), 'H': float(e_vib.sum()), 'S': float(s_vib.sum()),
                    'Cv': float(cv.sum()), 'Cp': float(cv.sum())}
    for p in parts.values():
        p['G'] = p['H'] - T * p['S']
        for k in list(p):
            p[k] = float(p[k])
    out['parts'] = parts
    tot = {k: sum(p[k] for p in parts.values()) for k in ('E', 'H', 'S', 'Cv', 'Cp', 'G')}
    out['ZPE'] = zpe
    out['E_0K'] = float(e0) + zpe
    out['U'] = float(e0) + tot['E']
    out['H'] = float(e0) + tot['H']
    out['G'] = float(e0) + tot['G']
    out['S'] = tot['S']
    out['Cv'] = tot['Cv']
    out['Cp'] = tot['Cp']
    # Elektronik enerjiye eklenen düzeltmeler (yaygın çıktılardaki "… correction" satırları)
    out['corr'] = {'zpe': zpe, 'U': tot['E'], 'H': tot['H'], 'G': tot['G']}
    return out
