"""Elektrostatik potansiyel (ESP) ve ESP'ye uydurulmuş atom yükleri.

Noktalar:
  MK (Merz–Kollman): her atomun çevresinde 1.4, 1.6, 1.8, 2.0 × vdW yarıçaplı küre katmanları,
     yüzey yoğunluğu 1 nokta/Å²; başka bir atomun aynı ölçekli küresi içinde kalanlar atılır.
     Singh ve Kollman, J. Comput. Chem. 5, 129 (1984); Besler, Merz, Kollman, JCC 11, 431 (1990).
  CHelpG: 0.3 Å aralıklı küp ızgara; vdW yarıçapı içindekiler ve en yakın çekirdekten 2.8 Å'den
     uzaktakiler atılır. Breneman ve Wiberg, J. Comput. Chem. 11, 361 (1990).
Uydurma: toplam yük (isteğe bağlı dipol de) Lagrange çarpanlarıyla kısıtlı en küçük kareler.
RESP: ağır atomlarda hiperbolik sınırlama (a = 0.0005, b = 0.1; birinci aşama),
     Bayly, Cieplak, Cornell, Kollman, J. Phys. Chem. 97, 10269 (1993).
"""
import numpy as np

from ..units import ANG_BOHR, AU_DEBYE, BOHR_ANG

# Merz–Kollman yarıçapları (Å); listede olmayanlar için vdW (Bondi/UFF) yarıçapı
MK_RADII = {'H': 1.20, 'C': 1.50, 'N': 1.50, 'O': 1.40, 'F': 1.35, 'P': 1.80, 'S': 1.75, 'Cl': 1.70,
            'Na': 1.57, 'Mg': 1.36, 'Si': 2.10, 'K': 2.03, 'Ca': 1.74, 'Br': 1.85, 'I': 1.98}
# CHelpG (Breneman–Wiberg) yarıçapları (Å); diğerleri 2.0
CHELPG_RADII = {'H': 1.45, 'He': 1.45, 'Li': 1.5, 'Be': 1.5, 'B': 1.5, 'C': 1.5, 'N': 1.7, 'O': 1.7,
                'F': 1.7, 'Ne': 1.7}
MK_LAYERS = (1.4, 1.6, 1.8, 2.0)
MK_DENSITY = 1.0     # nokta / Å²
CHELPG_SPACING = 0.3  # Å
CHELPG_RMAX = 2.8     # Å
RESP_A, RESP_B = 0.0005, 0.1
MAX_POINTS = 400000


def _vdw_ang(sym):
    from pyscf.data import radii
    from pyscf.data.elements import charge
    z = charge(sym)
    r = radii.VDW[z] * BOHR_ANG if z < len(radii.VDW) else 2.0
    return float(r) if np.isfinite(r) and r > 0 else 2.0


def _sphere(n):
    """Birim kürede n noktalı altın oran sarmalı (düzgün dağılım, belirlenimci)."""
    i = np.arange(n) + 0.5
    phi = np.arccos(1 - 2 * i / n)
    theta = np.pi * (1 + 5 ** 0.5) * i
    return np.stack([np.cos(theta) * np.sin(phi), np.sin(theta) * np.sin(phi), np.cos(phi)], axis=1)


def mk_points(symbols, coords_ang, layers=MK_LAYERS, density=MK_DENSITY):
    xyz = np.asarray(coords_ang, dtype=float)
    r0 = np.array([MK_RADII.get(s, _vdw_ang(s)) for s in symbols])
    pts = []
    for scale in layers:
        r = r0 * scale
        for a in range(len(symbols)):
            n = max(8, int(np.ceil(4 * np.pi * r[a] ** 2 * density)))
            p = xyz[a] + r[a] * _sphere(n)
            d = np.linalg.norm(p[:, None, :] - xyz[None, :, :], axis=2)
            keep = np.all(d >= r[None, :] - 1e-9, axis=1)
            pts.append(p[keep])
    return np.concatenate(pts) if pts else np.zeros((0, 3))


def chelpg_points(symbols, coords_ang, spacing=CHELPG_SPACING, rmax=CHELPG_RMAX):
    xyz = np.asarray(coords_ang, dtype=float)
    r0 = np.array([CHELPG_RADII.get(s, 2.0) for s in symbols])
    lo = xyz.min(0) - rmax
    hi = xyz.max(0) + rmax
    axes = [np.arange(lo[k], hi[k] + 1e-9, spacing) for k in range(3)]
    gx, gy, gz = np.meshgrid(*axes, indexing='ij')
    grid = np.stack([gx.ravel(), gy.ravel(), gz.ravel()], axis=1)
    keep = []
    for p0 in range(0, len(grid), 20000):
        g = grid[p0:p0 + 20000]
        d = np.linalg.norm(g[:, None, :] - xyz[None, :, :], axis=2)
        ok = np.all(d >= r0[None, :], axis=1) & (d.min(1) <= rmax)
        keep.append(g[ok])
    return np.concatenate(keep)


def potential(mol, dmt, pts_bohr, chunk=None):
    """Noktalarda ESP (Eh/e): çekirdek katkısı − elektron yoğunluğu katkısı."""
    pts = np.asarray(pts_bohr, dtype=float).reshape(-1, 3)
    z = mol.atom_charges()
    r = mol.atom_coords()
    v = np.zeros(len(pts))
    for a in range(mol.natm):
        v += z[a] / np.linalg.norm(pts - r[a], axis=1)
    nao = mol.nao_nr()
    if chunk is None:
        chunk = max(16, int(1.5e8 / (8 * nao * nao)))
    for p0 in range(0, len(pts), chunk):
        ints = mol.intor('int1e_grids', grids=np.ascontiguousarray(pts[p0:p0 + chunk]))
        v[p0:p0 + chunk] -= np.einsum('gij,ij->g', ints, dmt)
    return v


def fit(coords_bohr, pts_bohr, v, total_charge, dipole_au=None, restrain=None, origin=None):
    """Kısıtlı en küçük kareler: Σ_i (V_i − Σ_A q_A / r_iA)² en küçük, Σ q = Q (ve istenirse dipol).

    restrain: (maske, a, b) ise hiperbolik RESP sınırlaması (yinelemeli)."""
    xyz = np.asarray(coords_bohr, dtype=float)
    n = len(xyz)
    inv = 1.0 / np.linalg.norm(np.asarray(pts_bohr)[:, None, :] - xyz[None, :, :], axis=2)
    a_mat = inv.T @ inv
    b_vec = inv.T @ v
    cons = [np.ones(n)]
    rhs = [float(total_charge)]
    if dipole_au is not None:
        o = np.zeros(3) if origin is None else np.asarray(origin)
        for k in range(3):
            cons.append(xyz[:, k] - o[k])
            rhs.append(float(dipole_au[k]))
    c = np.array(cons)
    m = len(cons)

    def solve(extra_diag):
        big = np.zeros((n + m, n + m))
        big[:n, :n] = a_mat + np.diag(extra_diag)
        big[:n, n:] = c.T
        big[n:, :n] = c
        rhs_full = np.concatenate([b_vec, rhs])
        sol = np.linalg.lstsq(big, rhs_full, rcond=None)[0]
        return sol[:n]

    q = solve(np.zeros(n))
    iters = 0
    if restrain is not None:
        mask, ra, rb = restrain
        for iters in range(1, 101):
            extra = np.where(mask, ra / np.sqrt(q * q + rb * rb), 0.0)
            q_new = solve(extra)
            if np.max(np.abs(q_new - q)) < 1e-6:
                q = q_new
                break
            q = q_new
    resid = v - inv @ q
    rrms = float(np.sqrt((resid ** 2).sum() / (v ** 2).sum())) if np.any(v) else 0.0
    return q, {'rms_au': float(np.sqrt((resid ** 2).mean())), 'rrms': rrms, 'iterations': iters}


def esp_charges(mol, dmt, symbols, coords_ang, schemes, center_bohr, dipole_constraint=False, dipole_au=None):
    """İstenen ESP yük şemaları: {'mk': {...}, 'chelpg': {...}, 'resp': {...}}."""
    out = {}
    xyz_b = np.asarray(coords_ang, dtype=float) * ANG_BOHR
    q_tot = float(mol.charge)
    cache = {}
    for sch in schemes:
        base = 'mk' if sch in ('mk', 'resp') else 'chelpg'
        if base not in cache:
            pts = mk_points(symbols, coords_ang) if base == 'mk' else chelpg_points(symbols, coords_ang)
            if len(pts) > MAX_POINTS:
                idx = np.random.default_rng(7).choice(len(pts), MAX_POINTS, replace=False)
                pts = pts[np.sort(idx)]
            pb = pts * ANG_BOHR
            cache[base] = (pb, potential(mol, dmt, pb))
        pb, v = cache[base]
        mu = dipole_au if (dipole_constraint and dipole_au is not None) else None
        restrain = None
        if sch == 'resp':
            restrain = (np.array([s != 'H' for s in symbols]), RESP_A, RESP_B)
        q, info = fit(xyz_b, pb, v, q_tot, dipole_au=mu, restrain=restrain, origin=center_bohr)
        mu_fit = ((xyz_b - center_bohr) * q[:, None]).sum(0) * AU_DEBYE
        out[sch] = {'charges': [float(x) for x in q], 'npoints': int(len(pb)), 'rrms': info['rrms'],
                    'rms_au': info['rms_au'], 'dipole_D': [float(x) for x in mu_fit],
                    'dipole_constrained': mu is not None}
        if sch == 'resp':
            out[sch]['iterations'] = info['iterations']
    return out
