"""Uyarılmış durum özdeğer çözücüleri (blok Davidson): TDA'nın bakışımlı ve TDDFT'nin eşli problemi.

TDDFT, p = X+Y ve q = X−Y ile (A+B)p = ωq, (A−B)q = ωp biçiminde, p ve q için ayrı dik altuzaylarda
çözülür; en küçük ω'lar bu altuzaylarda da üst sınırdır (Thouless ilkesi). Ön koşul ve başlangıç
vektörleri ucuz modelden (ris.py) gelir. A±B'nin altuzaydaki izdüşümü artı tanımlı değilse
(kararsız referans) Unstable yükselir; çağıran kitaplığın genel çözücüsünü kullanır.
"""
import numpy as np

from .ris import orthonormal, shifted_solve

STALL = 20                      # tek duyarlık tabanında kabul edilen en büyük kalan / eşik


class Unstable(Exception):
    pass


def _space_limit(dim, nroots, mem_mb):
    return max(6 * nroots, min(dim, int(0.2 * mem_mb * 1e6 / (8.0 * 4 * dim))))


class _Watch:
    """Yakınsama izleyicisi: kalan artık küçülmüyorsa (tek duyarlık tabanı) durdurur."""

    def __init__(self, tol):
        self.tol, self.best, self.bad = tol, np.inf, 0

    def stop(self, rn):
        m = rn.max()
        self.bad = 0 if m < 0.7 * self.best else self.bad + 1
        self.best = min(self.best, m)
        return self.bad >= 3 and m < STALL * self.tol


def tda(apply, x0, nroots, precond, tol, max_cycle=60, thr=1e-3, mem_mb=4000):
    """A x = ωx, ω > thr. → (yakınsadı mı, ω, x)"""
    dim = x0.shape[1]
    limit, watch = _space_limit(dim, nroots, mem_mb), _Watch(tol)
    vs, avs, new = np.zeros((0, dim)), np.zeros((0, dim)), x0
    e, x, conv = np.zeros(0), np.zeros((0, dim)), np.zeros(0, bool)
    for _ in range(max_cycle):
        new = orthonormal(new, vs)
        if not len(new):
            break
        vs, avs = np.vstack([vs, new]), np.vstack([avs, apply(new)])
        h = vs @ avs.T
        w, u = np.linalg.eigh(.5 * (h + h.T))
        pick = np.flatnonzero(w > thr)[:nroots]
        e, x, ax = w[pick], u[:, pick].T @ vs, u[:, pick].T @ avs
        r = ax - e[:, None] * x
        rn = np.linalg.norm(r, axis=1)
        conv = rn < tol
        if len(pick) and conv.all():
            break
        if len(pick) and watch.stop(rn):
            conv = rn < STALL * tol
            break
        new = precond(r[~conv], e[~conv])
        if len(vs) + len(new) > limit:
            k = u[:, :min(len(w), pick[-1] + 1 + nroots // 2)] if len(pick) else u[:, :nroots]
            vs, avs = k.T @ vs, k.T @ avs
    return conv, e, x


def paired(apply, p0, q0, nroots, precond, tol, max_cycle=60, mem_mb=4000):
    """(A+B)p = ωq, (A−B)q = ωp. apply(p, q) → ((A+B)p, (A−B)q). → (yakınsadı mı, ω, p, q), pᵀq = 1"""
    dim = p0.shape[1]
    limit, watch = _space_limit(dim, nroots, mem_mb / 2), _Watch(tol)
    z = np.zeros((0, dim))
    ps, aps, qs, aqs, np_, nq = z, z, z, z, p0, q0
    e, p, q, conv = np.zeros(0), z, z, np.zeros(0, bool)
    for _ in range(max_cycle):
        np_, nq = orthonormal(np_, ps), orthonormal(nq, qs)
        n = max(len(np_), len(nq))
        if not n:
            break
        pad = [np.vstack([a, np.zeros((n - len(a), dim))]) for a in (np_, nq)]
        ap, aq = apply(*pad)
        ps, aps = np.vstack([ps, np_]), np.vstack([aps, ap[:len(np_)]])
        qs, aqs = np.vstack([qs, nq]), np.vstack([aqs, aq[:len(nq)]])
        m, k, s = ps @ aps.T, qs @ aqs.T, ps @ qs.T
        try:
            lm, lk = np.linalg.cholesky(.5 * (m + m.T)), np.linalg.cholesky(.5 * (k + k.T))
        except np.linalg.LinAlgError as err:
            raise Unstable from err
        # Lm⁻¹ S Lk⁻ᵀ = U σ Vᵀ ;  ω = 1/σ
        t = np.linalg.solve(lm, np.linalg.solve(lk, s.T).T)
        u, sg, vt = np.linalg.svd(t, full_matrices=False)
        good = sg > 1e-8
        u, sg, vt = u[:, good][:, :nroots], sg[good][:nroots], vt[good][:nroots]
        a, b = np.linalg.solve(lm.T, u) / np.sqrt(sg), np.linalg.solve(lk.T, vt.T) / np.sqrt(sg)
        e, p, q = 1 / sg, a.T @ ps, b.T @ qs
        rp, rq = a.T @ aps - e[:, None] * q, b.T @ aqs - e[:, None] * p
        rn = np.sqrt(.5 * ((rp ** 2).sum(1) + (rq ** 2).sum(1)))
        conv = rn < tol
        if conv.all():
            break
        if watch.stop(rn):
            conv = rn < STALL * tol
            break
        np_, nq = precond(rp[~conv], rq[~conv], e[~conv])
        if max(len(ps), len(qs)) + len(np_) > limit:
            ps, aps, qs, aqs = _collapse(a, ps, aps) + _collapse(b, qs, aqs)
    return conv, e, p, q


def _collapse(a, vs, avs):
    w, _ = np.linalg.qr(a)
    return w.T @ vs, w.T @ avs


# ---------------------------------------------------------------- ön koşullu çözüm
def _start(de, n):
    idx = np.argsort(de, kind='stable')[:min(n, de.size)]
    v = np.zeros((len(idx), de.size))
    v[np.arange(len(idx)), idx] = 1
    return v


def _diag(d):
    return np.where(np.abs(d) < 1e-3, np.where(d < 0, -1e-3, 1e-3), d)


def solve_tda(kernel, model, spin, ws, nroots, tol, x0=None, thr=1e-3):
    de = kernel.de
    nroots = min(nroots, de.size)
    mem = kernel.mf.max_memory
    rough = model.tda(spin)[0]
    if x0 is None:
        extra = min(de.size, nroots + 3)
        x0 = tda(rough, _start(de, 2 * nroots + 5), extra, lambda r, w: r / _diag(de - w[:, None]), 1e-3, 25, thr, mem)[2]
    one = np.ones_like(de)
    return tda(kernel.tda(spin, ws)[0], x0, nroots, lambda r, w: shifted_solve(rough, de, one, r, w), tol, thr=thr, mem_mb=mem)


def solve_paired(kernel, model, spin, ws, nroots, tol, x0=None):
    """x0: (x, y) dizileri. → (yakınsadı mı, ω, X, Y), ‖X‖² − ‖Y‖² = 1"""
    de = kernel.de
    n, mem = de.size, kernel.mf.max_memory
    nroots = min(nroots, n)

    def product(k, w):
        vind = k.tdhf(spin, w)[0]

        def f(p, q):
            v = vind(np.concatenate([.5 * (p + q), .5 * (p - q)], axis=1))
            return v[:, :n] - v[:, n:], v[:, :n] + v[:, n:]
        return f, vind

    rough, rvind = product(model, None)

    def cheap(rp, rq, w):
        dx, dy = .5 * (rp + rq) / _diag(de - w[:, None]), .5 * (rp - rq) / (de + w[:, None])
        return dx + dy, dx - dy

    def sym(xy):
        v = rvind(xy)
        v[:, n:] *= -1
        return v
    dd, metric = np.concatenate([de, de]), np.concatenate([np.ones(n), -np.ones(n)])

    def precond(rp, rq, w):
        z = shifted_solve(sym, dd, metric, np.concatenate([.5 * (rp + rq), .5 * (rp - rq)], axis=1), w)
        return z[:, :n] + z[:, n:], z[:, :n] - z[:, n:]
    if x0 is None:
        s = _start(de, 2 * nroots + 5)
        try:
            p0, q0 = paired(rough, s, s, min(n, nroots + 3), cheap, 1e-3, 25, mem)[2:]
        except Unstable:
            p0 = q0 = s[:nroots + 3]
    elif isinstance(x0, tuple):
        p0, q0 = x0[0] + x0[1], x0[0] - x0[1]
    else:
        p0 = q0 = x0
    conv, e, p, q = paired(product(kernel, ws)[0], p0, q0, nroots, precond, tol, mem_mb=mem)
    return conv, e, .5 * (p + q), .5 * (p - q)
