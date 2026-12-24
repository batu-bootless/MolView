"""Uyarılmış durum denklemlerinin ucuz ön modeli: atom başına en küçük yardımcı tabanla J ve K.

A·X ≈ Δε·X + J − h·K, burada (pq|rs) atom başına bir s (J'de, hidrojen dışında, ayrıca bir p)
Gauss fonksiyonuyla uydurulur: üs α_A = 0,2/R_A², R_A Slater kurallarından atom yarıçapı (n*²/Z_etkin). Değiş–tokuş–
korelasyon çekirdeği atılır. Sonuçta kullanılmaz; yalnız çözücünün başlangıç vektörlerini ve ön koşulunu
verir, böylece tam çarpım sayısı yarıya iner; yakınsayan sonuç aynıdır.
Zhou, Della Sala ve Parker, J. Phys. Chem. Lett. 14, 1968 (2023); Zhou ve Parker, J. Chem. Theory Comput. 20, 6738 (2024).
"""
import numpy as np

from . import cphf, dfjk

THETA = 0.2
_SHELLS = ((1, 's'), (2, 's'), (2, 'p'), (3, 's'), (3, 'p'), (4, 's'), (3, 'd'), (4, 'p'), (5, 's'), (4, 'd'),
           (5, 'p'), (6, 's'), (4, 'f'), (5, 'd'), (6, 'p'), (7, 's'), (5, 'f'), (6, 'd'), (7, 'p'))
_CAP = {'s': 2, 'p': 6, 'd': 10, 'f': 14}
_NSTAR = {1: 1.0, 2: 2.0, 3: 3.0, 4: 3.7, 5: 4.0, 6: 4.2, 7: 4.4}


def slater_radius(z):
    """En dış s/p kabuğunun yarıçapı n*²/Z_etkin (Bohr), Slater'in perdeleme kurallarıyla."""
    left, conf = z, {}
    for n, l in _SHELLS:
        if left <= 0:
            break
        k = min(left, _CAP[l])
        conf[(n, l)] = k
        left -= k
    top = max(n for n, l in conf if l in 's')
    same = conf.get((top, 's'), 0) + conf.get((top, 'p'), 0)
    s = (same - 1) * (0.30 if top == 1 else 0.35)
    for (n, l), k in conf.items():
        if n == top - 1:
            s += 0.85 * k
        elif n < top - 1:
            s += 1.0 * k
    return _NSTAR[top] ** 2 / max(z - s, 0.5)


def basis(mol, p=True):
    from pyscf import gto
    out = {}
    for a in range(mol.natm):
        sym, z = mol.atom_symbol(a), gto.charge(mol.atom_symbol(a))
        if not z or sym in out:
            continue
        e = THETA / slater_radius(z) ** 2
        out[sym] = [[0, [e, 1.0]]] + ([[1, [e, 1.0]]] if p and z > 2 else [])
    return out


class _Op:
    """cphf.Operator'ın J/K arayüzü, en küçük yardımcı tabanla."""

    def __init__(self, mf, cocc, cvir):
        from pyscf import df

        def fitted(p):
            wd = df.DF(mf.mol)
            wd.auxbasis = basis(mf.mol, p)
            wd.verbose, wd.max_memory = 0, mf.max_memory
            return wd.build()
        self.g = 2.0 / len(cocc)
        self.ks = cphf.exchange_terms(mf)
        self.jt = [dfjk.MOTensors(fitted(True), co, cv, vv=False) for co, cv in zip(cocc, cvir)]
        wd = fitted(False) if self.ks else None
        self.tensors = {w: [dfjk.MOTensors(wd, co, cv, w) for co, cv in zip(cocc, cvir)] for _, w in self.ks}
        self.xc, self.in_mo = None, True

    def coulomb(self, xs):
        return dfjk.coulomb(self.jt, xs, self.g)

    exchange = cphf.Operator.exchange


def model(kernel):
    """Kernel ile aynı arayüzde ön model (çekirdek ve çözücü yanıtı olmadan)."""
    from .td import Kernel
    m = Kernel.__new__(Kernel)
    m.mf, m.cocc, m.cvir, m.de, m.shapes = kernel.mf, kernel.cocc, kernel.cvir, kernel.de, kernel.shapes
    m.op = _Op(kernel.mf, kernel.cocc, kernel.cvir)
    m.xc = {'singlet': None, 'triplet': None}
    return m


def shifted_solve(apply, diag, metric, rhs, shifts, tol=0.05, max_cycle=10):
    """(M − s_k·S) z_k ≈ r_k; M bakışımlı (apply), S = metric köşegeni (±1). En küçük kalanlı ortak altuzay."""
    n = len(rhs)
    d = diag[None] - shifts[:, None] * metric[None]
    d = np.where(np.abs(d) < 1e-2, np.where(d < 0, -1e-2, 1e-2), d)
    vs, avs = np.zeros((0, rhs.shape[1])), np.zeros((0, rhs.shape[1]))
    z, r = np.zeros_like(rhs), rhs.copy()
    nr = np.linalg.norm(rhs, axis=1) + 1e-300
    live = np.arange(n)
    for _ in range(max_cycle):
        new = orthonormal(r[live] / d[live], vs)
        if not len(new):
            break
        vs, avs = np.vstack([vs, new]), np.vstack([avs, apply(new)])
        sv = vs * metric
        a, b, c = avs @ avs.T, avs @ sv.T, avs @ rhs.T
        e = sv @ rhs.T
        for k in range(n):
            s = shifts[k]
            g = a - s * (b + b.T) + s * s * np.eye(len(a))                  # S² = 1, taban dik
            y = np.linalg.solve(g + 1e-12 * np.trace(g) / len(g) * np.eye(len(g)), c[:, k] - s * e[:, k])
            z[k] = y @ vs
            r[k] = rhs[k] - y @ avs + s * (y @ sv)
        live = np.flatnonzero(np.linalg.norm(r, axis=1) > tol * nr)
        if not len(live):
            break
    return z


def orthonormal(new, vs, drop=1e-10):
    """new'i vs'ye ve kendi içinde dikleştirir; bağımlı yönleri atar."""
    nn = np.linalg.norm(new, axis=1)
    new = new[nn > 1e-14] / nn[nn > 1e-14, None]
    for _ in range(2):
        new = new - (new @ vs.T) @ vs
    if not len(new):
        return new
    w, u = np.linalg.eigh(new @ new.T)
    keep = w > drop
    if not keep.any():
        return new[:0]
    new = (u[:, keep] / np.sqrt(w[keep])).T @ new
    new = new - (new @ vs.T) @ vs
    return new / np.linalg.norm(new, axis=1)[:, None]
