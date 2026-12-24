"""Dış nokta yükler: elektron–yük ve çekirdek–yük etkileşimi ile türevleri (atomik birim).

Yük–yük etkileşimi enerjiye katılmaz: yükler sabit bir çevredir. Yük listesi [[x, y, z, q], …], Å ve e."""
import numpy as np

from ..errors import QMError
from ..units import BOHR_ANG

MAX_POINTS = 200000
MIN_ANG = 0.2
FAR = 1e4                     # Bohr; düzgün alanı veren yük çiftinin uzaklığı


def parse(rows):
    """(yerler Bohr, yükler) ya da None."""
    if rows is None or not len(rows):
        return None
    try:
        a = np.asarray(rows, dtype=float).reshape(len(rows), 4)
    except (TypeError, ValueError) as e:
        raise QMError('E_INPUT', 'Nokta yük satırı x, y, z ve yük (4 sayı) içermeli') from e
    if not np.all(np.isfinite(a)):
        raise QMError('E_INPUT', 'Nokta yük satırında geçersiz sayı var')
    if len(a) > MAX_POINTS:
        raise QMError('E_INPUT', f'En çok {MAX_POINTS} nokta yük verilebilir')
    return a[:, :3] / BOHR_ANG, a[:, 3]


def check(pmol, pc):
    """Yük, çekirdeğin üstüne düşmüşse hesap anlamsızdır."""
    d = np.linalg.norm(pmol.atom_coords()[:, None] - pc[0][None], axis=2)
    if d.size and d.min() * BOHR_ANG < MIN_ANG:
        i, k = np.unravel_index(d.argmin(), d.shape)
        raise QMError('E_INPUT', f'{k + 1}. nokta yük, {i + 1}. atomun {d.min() * BOHR_ANG:.2f} Å yakınında',
                      hint='Yük listesinden moleküle ait atomları çıkarın')


def _blocks(pmol, pc, comp=1):
    n = max(20, int(2e8 / (8 * comp * pmol.nao_nr() ** 2)))
    for p in range(0, len(pc[1]), n):
        yield slice(p, p + n)


def potential_matrix(pmol, pc):
    """Elektronların nokta yüklerle etkileşimi: −Σ q ⟨μ|1/|r − R||ν⟩."""
    v = 0.0
    for s in _blocks(pmol, pc):
        v = v - np.tensordot(pc[1][s], pmol.intor('int1e_grids', hermi=1, grids=pc[0][s]), 1)
    return v


def nuclear_energy(pmol, pc):
    d = np.linalg.norm(pmol.atom_coords()[:, None] - pc[0][None], axis=2)
    return float((pmol.atom_charges()[:, None] * pc[1] / d).sum())


def apply(mf, pmol, pc):
    """Çekirdek Hamiltonyenine ve çekirdek itme enerjisine nokta yük terimlerini ekler."""
    check(pmol, pc)
    h0, n0, v, e = mf.get_hcore, mf.energy_nuc, potential_matrix(pmol, pc), nuclear_energy(pmol, pc)
    mf.get_hcore = lambda mol=None: (h0(mol) if mol is not None else h0()) + v
    mf.energy_nuc = lambda *a, **k: n0() + e
    mf.point_charges = pc


def static(mf):
    """SCF nesnesine bağlı bütün durağan kaynaklar (yerler, yükler) ya da None: nokta yükler ve düzgün dış alan.

    F alanı, ∓FAR uzaklıktaki ±F·FAR²/2 yük çiftidir (molekül boyunda bağıl sapma ~10⁻⁶); ikinci türevler ve GIAO
    terimleri böylece tek yoldan hesaplanır."""
    pc, f = getattr(mf, 'point_charges', None), getattr(mf, 'uniform_field', None)
    if f is None:
        return pc
    n = np.linalg.norm(f)
    u = np.asarray(f) / n
    q = 0.5 * n * FAR ** 2
    far = np.array([-u, u]) * FAR, np.array([q, -q])
    return far if pc is None else (np.vstack([pc[0], far[0]]), np.concatenate([pc[1], far[1]]))


def hessian_parts(pmol, dm, pc):
    """Durağan yüklerin analitik Hessian'a katkısı: (e2 (atom, 3, atom, 3), v1 (3, nao, nao)).

    v1 = ⟨∇μ|V|ν⟩, V = −Σ q/|r − R|; Fock türevi atom a için −v1[μ ∈ a] ve devriğidir."""
    from pyscf import gto
    nat, nao, nb = pmol.natm, pmol.nao_nr(), pmol.nbas
    slices = pmol.aoslice_by_atom()[:, 2:]
    e2, v1, own = np.zeros((nat, 3, nat, 3)), np.zeros((3, nao, nao)), np.zeros((9, nao))
    pair = np.zeros((9, nao, nao))
    for s in _blocks(pmol, pc, 9):
        fake = gto.fakemol_for_charges(pc[0][s])
        full = pmol + fake
        cut = (0, nb, 0, nb, nb, nb + fake.nbas)
        q = pc[1][s]
        v1 -= np.einsum('xijk,k->xij', full.intor('int3c2e_ip1', comp=3, aosym='s1', shls_slice=cut), q)
        own -= np.einsum('xijk,k,ij->xi', full.intor('int3c2e_ipip1', comp=9, aosym='s1', shls_slice=cut), q, dm, optimize=True)
        pair -= np.einsum('xijk,k->xij', full.intor('int3c2e_ipvip1', comp=9, aosym='s1', shls_slice=cut), q)
    pair *= dm
    r = pmol.atom_coords()[:, None] - pc[0][None]
    d = np.linalg.norm(r, axis=2)
    w = pmol.atom_charges()[:, None] * pc[1]
    for a, (p0, p1) in enumerate(slices):
        e2[a, :, a] += 2 * own[:, p0:p1].sum(1).reshape(3, 3)
        e2[a, :, a] += np.einsum('k,kx,ky->xy', 3 * w[a] / d[a] ** 5, r[a], r[a]) - np.eye(3) * (w[a] / d[a] ** 3).sum()
        for b, (q0, q1) in enumerate(slices):
            e2[a, :, b] += 2 * pair[:, p0:p1, q0:q1].sum((1, 2)).reshape(3, 3)
    return e2, v1


def gradient(pmol, dm, pc):
    """(dE/dR atomlar, dE/dR nokta yükler), Eh/Bohr."""
    dm = np.asarray(dm)
    dm = dm if dm.ndim == 2 else dm[0] + dm[1]
    dm = 0.5 * (dm + dm.T)
    nat, npt = pmol.natm, len(pc[1])
    ga, gp = np.zeros((nat, 3)), np.zeros((npt, 3))
    slices = pmol.aoslice_by_atom()[:, 2:]
    for s in _blocks(pmol, pc, 3):
        d = pmol.intor('int1e_grids_ip', grids=pc[0][s])                       # (∇_r μ|1/|r − R||ν): [x, nokta, μ, ν]
        w = np.einsum('xgij,ij->xgi', d, dm)
        # −q ⟨μ|1/|r−R||ν⟩ türevi: ∂μ/∂R_A = −∇μ → atomda +2q; öteleme değişmezliğiyle noktada −2q
        for a, (p0, p1) in enumerate(slices):
            ga[a] += 2 * np.einsum('g,xgi->x', pc[1][s], w[:, :, p0:p1])
        gp[s] -= 2 * pc[1][s][:, None] * w.sum(2).T
    r = pmol.atom_coords()[:, None] - pc[0][None]
    f = -(pmol.atom_charges()[:, None] * pc[1] / np.linalg.norm(r, axis=2) ** 3)[..., None] * r
    return ga + f.sum(1), gp - f.sum(0)
