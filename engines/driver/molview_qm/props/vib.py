"""Harmonik titreşim çözümlemesi.

Kartezyen Hessian (Eh/Bohr²) kütle ağırlıklandırılır, öteleme ve dönme alt uzayı izdüşümle
çıkarılır, kalan uzayda köşegenleştirilir. Sonuç: frekanslar (sanal olanlar eksi işaretli),
normal modlar, indirgenmiş kütleler, kuvvet sabitleri ve dipol türevlerinden IR yoğunlukları.

Yöntem yaygın programlardaki (ve motorun kendi çözümlemesindeki) ile aynıdır; kütleler dışarıdan
verilir (varsayılan: en bol izotop), böylece izotop seçimi frekanslara ve termokimyaya yansır.
"""
import numpy as np

from ..units import AMU_KG, AU2CM, BOHR_ANG, BOHR_M, HARTREE_J, IR_KMMOL

LINDEP = 1e-7                 # izdüşüm sonrası sıfır özdeğer eşiği
ROT_ATOM_GHZ = 1e8            # bütün dönme sabitleri bunun üstündeyse tek atom
LINEAR_TOL = 1e-3             # B − C (GHz) bunun altındaysa doğrusal
SIGN_TOL = 1e-6               # mod yönü: en büyük bileşene bu kadar yakın ilk bileşen (js/thermo.js ile aynı)
HBAR_J = 1.054571817e-34


def center_of_mass(masses, coords_bohr):
    m = np.asarray(masses, dtype=float)
    return np.einsum('z,zx->x', m, coords_bohr) / m.sum()


def inertia(masses, coords_bohr):
    """Kütle merkezine göre eylemsizlik tensörü (amu·Bohr²)."""
    m = np.asarray(masses, dtype=float)
    r = coords_bohr - center_of_mass(m, coords_bohr)
    im = np.einsum('z,zr,zs->rs', m, r, r)
    return np.eye(3) * im.trace() - im


def rotational_constants_ghz(masses, coords_bohr):
    """Artan eylemsizlik momentine göre A ≥ B ≥ C (GHz); sıfır moment için sonsuz."""
    e = np.sort(np.linalg.eigvalsh(inertia(masses, coords_bohr)))
    e[np.abs(e) < 1e-9] = 0.0
    unit = HBAR_J / (4 * np.pi * AMU_KG * BOHR_M ** 2)
    with np.errstate(divide='ignore'):
        return unit / e * 1e-9


def rotor_type(rot_ghz):
    if np.all(rot_ghz > ROT_ATOM_GHZ):
        return 'atom'
    if rot_ghz[0] > ROT_ATOM_GHZ and (rot_ghz[1] - rot_ghz[2]) < LINEAR_TOL:
        return 'linear'
    return 'nonlinear'


def _tr_vectors(masses, coords_bohr, rtype):
    """Kütle ağırlıklı öteleme (3) ve dönme (doğrusalda 2, aksi hâlde 3) vektörleri."""
    m = np.asarray(masses, dtype=float)
    x = coords_bohr - center_of_mass(m, coords_bohr)
    sm = np.sqrt(m)
    vecs = [np.einsum('m,x->mx', sm, e).ravel() for e in np.eye(3)]
    if rtype == 'atom':
        return vecs
    w, axes = np.linalg.eigh(inertia(m, coords_bohr))
    axes = axes[:, ::-1]  # en küçük momentli eksen sonda
    ex, ey, ez = axes.T
    c = x @ axes
    cx, cy, cz = c.T
    rx = sm[:, None] * (cy[:, None] * ez - cz[:, None] * ey)
    ry = sm[:, None] * (cz[:, None] * ex - cx[:, None] * ez)
    rz = sm[:, None] * (cx[:, None] * ey - cy[:, None] * ex)
    rot = [rx.ravel(), ry.ravel()] + ([] if rtype == 'linear' else [rz.ravel()])
    return vecs + rot


def as_matrix(hess):
    """(N,N,3,3) ya da (3N,3N) Hessian → simetrik (3N,3N)."""
    h = np.asarray(hess, dtype=float)
    if h.ndim == 4:
        n = h.shape[0]
        h = h.transpose(0, 2, 1, 3).reshape(3 * n, 3 * n)
    return 0.5 * (h + h.T)


def harmonic(coords_ang, hess, masses, project=True, gradient=None):
    """Harmonik çözümleme.

    coords_ang: (N,3) Å; hess: Eh/Bohr²; masses: amu.
    Dönüş sözlüğü:
      freqs_cm   (nmode,) — sanal frekanslar eksi işaretli
      norm_mode  (nmode, N, 3) — kütle ağırlıksız kartezyen yer değiştirme / birim normal koordinat
                 (Bohr / (Bohr·amu½)); IR ve Raman türevleri bununla alınır
      modes      (nmode, N, 3) — birim uzunluğa normalleştirilmiş kartezyen yer değiştirme (gösterim)
      reduced_mass_amu, force_const_mdyn (mdyn/Å), rotor, rot_const_ghz, n_imag
    gradient (N,3 Eh/Bohr) verilirse kütle ağırlıklı gradyan yönü de izdüşümle çıkarılır (tepkime
    yolu boyunca yansıtılmış frekanslar; Miller–Handy–Adams 1980): bir mod daha az kalır.
    """
    x = np.asarray(coords_ang, dtype=float).reshape(-1, 3) / BOHR_ANG
    m = np.asarray(masses, dtype=float)
    n = len(m)
    h = as_matrix(hess)
    w = np.repeat(m ** -0.5, 3)
    hm = h * w[:, None] * w[None, :]
    rot = rotational_constants_ghz(m, x)
    rtype = rotor_type(rot)
    if n == 1:
        # Tek atom: yalnız öteleme var, titreşim modu yok.
        empty = np.zeros(0)
        return {
            'freqs_cm': empty, 'norm_mode': np.zeros((0, 1, 3)), 'modes': np.zeros((0, 1, 3)),
            'reduced_mass_amu': empty, 'force_const_mdyn': empty, 'eig_au': empty,
            'rotor': rtype, 'rot_const_ghz': rot, 'n_imag': 0,
        }
    if project:
        tr = np.vstack(_tr_vectors(m, x, rtype))
        if gradient is not None:
            gm = np.asarray(gradient, dtype=float).ravel() * w
            if np.linalg.norm(gm) > 1e-10:
                tr = np.vstack([tr, gm / np.linalg.norm(gm)])
        q, _ = np.linalg.qr(tr.T)
        p = np.eye(3 * n) - q @ q.T
        pw, pv = np.linalg.eigh(p)
        b = pv[:, pw > LINDEP]
        k, v = np.linalg.eigh(b.T @ hm @ b)
        v = b @ v
    else:
        k, v = np.linalg.eigh(hm)
    freq = np.sign(k) * np.sqrt(np.abs(k)) * AU2CM
    norm_mode = (w[:, None] * v).T.reshape(-1, n, 3)       # (nmode, N, 3)
    red = 1.0 / np.einsum('izr,izr->i', norm_mode, norm_mode)
    lengths = np.sqrt(np.einsum('izr,izr->i', norm_mode, norm_mode))
    modes = norm_mode / lengths[:, None, None]
    # Gösterim için yön sabitlemesi: en büyük bileşen artı işaretli (çıktılar her çalıştırmada aynı)
    flat = modes.reshape(len(k), -1)
    a = np.abs(flat)
    idx = np.argmax(a >= a.max(1, keepdims=True) - SIGN_TOL, axis=1)
    sgn = np.sign(flat[np.arange(len(k)), idx])
    sgn[sgn == 0] = 1.0
    modes = modes * sgn[:, None, None]
    norm_mode = norm_mode * sgn[:, None, None]
    dyne = 1e-2 * HARTREE_J / BOHR_M ** 2        # Eh/Bohr² → mdyn/Å
    return {
        'freqs_cm': freq,
        'norm_mode': norm_mode,
        'modes': modes,
        'reduced_mass_amu': red,
        'force_const_mdyn': red * k * dyne,
        'eig_au': k,
        'rotor': rtype,
        'rot_const_ghz': rot,
        'n_imag': int((freq < 0).sum()),
    }


def ir_intensities(norm_mode, apt):
    """APT (N,3,3) — apt[A, x, y] = ∂μ_y/∂R_Ax (e) — ile mod başına km/mol."""
    p = np.asarray(apt, dtype=float).reshape(-1, 3)                 # (3N, 3)
    q = np.asarray(norm_mode, dtype=float).reshape(len(norm_mode), p.shape[0])  # (nmode, 3N)
    dq = q @ p                                                        # e / amu½
    return IR_KMMOL * np.einsum('qt,qt->q', dq, dq)


def displaced(coords_ang, mode, amplitude_ang):
    """Mod boyunca (birim uzunluğa normalleştirilmiş kartezyen) en büyük atom yer değiştirmesi
    amplitude_ang olacak şekilde itilmiş geometri."""
    x = np.asarray(coords_ang, dtype=float).reshape(-1, 3)
    d = np.asarray(mode, dtype=float).reshape(-1, 3)
    mx = np.sqrt((d * d).sum(1)).max()
    if mx <= 0:
        return x.copy()
    return x + d * (amplitude_ang / mx)
