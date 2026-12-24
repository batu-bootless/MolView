"""Yoğunluk uydurmalı J/K enerjisinin çekirdek konumlarına göre birinci ve ikinci türevleri.

E_J = ½ bᵀV⁻¹b (b_P = Σ D_μν(μν|P)),  E_K = −½ g·h Σ_σij B_ijᵀV⁻¹B_ij (B_ij = (ij|P), h: tam değişim payı).
c = V⁻¹b yazılırsa, yoğunluk sabitken
    ∂E   = b^a·c − ½ cᵀV^a c
    ∂²E  = b^ab·c − ½ cᵀV^ab c + (b^a − V^a c)ᵀ V⁻¹ (b^b − V^b c)
Yardımcı temel türevleri öteleme değişmezliğiyle (∇_P = −∇_μ − ∇_ν) öteki integrallerden alınır; böylece
yalnız (∇μ ν|P), (∇∇μ ν|P) ve (∇μ ∇ν|P) hesaplanır.
"""
import numpy as np
import scipy.linalg

from .dfjk import _split, cderi_blocks
from .par import nthreads, pmap

XY = [(x, y) for x in range(3) for y in range(3)]


class Metric:
    """V = (P|Q) ayrıştırması: V⁻¹ = MᵀM, M = low (Cholesky'de L⁻¹, gerekirse özdeğer yolu); kitaplıkla aynı."""

    def __init__(self, mol, auxmol):
        from pyscf.df import incore
        v = auxmol.intor('int2c2e', hermi=1)
        try:
            # Üçgen çözücü yerine açık ters: scipy'nin sarmalayıcıları iş parçacıklarında sıraya giriyor
            low = scipy.linalg.cholesky(v, lower=True)
            self.low, self.cd = np.tril(scipy.linalg.lapack.dtrtri(low, lower=1)[0]), True
        except scipy.linalg.LinAlgError:
            self.low, self.cd = incore._eig_decompose(mol, v, incore.LINEAR_DEP_THR), False

    def _par(self, f, b):
        m = b.shape[1]
        out = pmap(lambda r: f(b[:, r[0]:r[1]]), _split(m, nthreads()))
        return np.concatenate(out, axis=1) if len(out) > 1 else out[0]

    def fwd(self, b):
        """M b, burada V⁻¹ = MᵀM."""
        return self._par(lambda x: self.low @ x, b.reshape(b.shape[0], -1))

    def back(self, y):
        """Mᵀ y."""
        return self._par(lambda x: self.low.T @ x, y.reshape(y.shape[0], -1))


class _Ints:
    """Üç merkezli türev integralleri; dizi (bileşen, P, ν, μ), türevli birinci fonksiyon son eksende."""

    def __init__(self, mol, auxmol, name):
        from pyscf.df.grad.rhf import _int3c_wrapper
        self.nb = mol.nbas
        self.get = _int3c_wrapper(mol, auxmol, name, 's1')

    def __call__(self, s0, s1):
        a = self.get((0, self.nb, 0, self.nb, s0, s1))
        return a.transpose(0, 3, 2, 1)


def _aux_ranges(auxmol, nmax):
    loc = auxmol.ao_loc_nr()
    out, s0 = [], 0
    for s in range(1, auxmol.nbas + 1):
        if s == auxmol.nbas or loc[s + 1] - loc[s0] > nmax:
            out.append((s0, s, int(loc[s0]), int(loc[s])))
            s0 = s
    return out


class Fit:
    """Dolu orbitallerin uydurma katsayıları: c_P (J) ve spin başına C_P,ij; istenirse C_P,μj."""

    def __init__(self, mol, with_df, cocc, g, omega=0.0, half=False):
        from pyscf import lib
        self.mol, self.g, self.cocc = mol, g, cocc
        self.auxmol = with_df.auxmol
        self.metric = Metric(mol, self.auxmol)
        nao = mol.nao_nr()
        self.naux, nq = self.auxmol.nao_nr(), self.metric.low.shape[0]
        loo = [np.empty((nq, c.shape[1], c.shape[1])) for c in cocc]
        room = Room(with_df, 4 * self.naux * nao * sum(c.shape[1] for c in cocc)) if half else None
        self.room = room
        lho = [room.array((nq, nao, c.shape[1])) for c in cocc] if half else None
        p = 0
        for tril in cderi_blocks(with_df, omega, max(8, int(3e8 / (8.0 * nao * nao)))):
            nb = tril.shape[0]
            full = lib.unpack_tril(tril).reshape(nb * nao, nao)
            for s, c in enumerate(cocc):
                h = lib.dot(full, c).reshape(nb, nao, -1)
                loo[s][p:p + nb] = np.matmul(c.T, h)
                if half:
                    lho[s][p:p + nb] = h
            p += nb
        self.c = self.metric.back(sum(g * np.einsum('pii->p', x) for x in loo)[:, None])[:, 0]
        self.cij = [self.metric.back(x).reshape(self.naux, x.shape[1], x.shape[2]) for x in loo]
        self.cmj = None
        if half:
            self.cmj = []
            for s in range(len(cocc)):
                x = lho[s]
                lho[s] = None
                same = self.metric.low.shape[0] == self.naux
                y = x if same else room.array((self.naux, *x.shape[1:]))
                xx, yy = x.reshape(len(x), -1), y.reshape(self.naux, -1)
                size = max(256, xx.shape[1] // (8 * nthreads()) + 1)

                def back(r):
                    yy[:, r[0]:r[1]] = self.metric.low.T @ xx[:, r[0]:r[1]]
                pmap(back, [(a, min(xx.shape[1], a + size)) for a in range(0, xx.shape[1], size)])
                self.cmj.append(y)


class Room:
    """Büyük ara diziler: bellek yeterse çift, daralırsa tek duyarlıkta; hiç sığmazsa geçici dosyada."""

    def __init__(self, with_df, elements):
        from pyscf import lib
        left = 0.8 * (with_df.max_memory - lib.current_memory()[0]) * 1e6
        self.dtype = np.float64 if 8 * elements < left else np.float32
        self.disk = 4 * elements > left
        self.files = []

    def array(self, shape):
        if not self.disk or not np.prod(shape):
            return np.empty(shape, dtype=self.dtype)
        import tempfile
        from pyscf import lib
        f = tempfile.TemporaryFile(dir=lib.param.TMPDIR)
        self.files.append(f)
        return np.asarray(np.memmap(f, dtype=self.dtype, mode='w+', shape=tuple(shape)))


def _reduce(a, starts, axis):
    return np.add.reduceat(a, starts, axis=axis)


def _atoms(mol):
    s = mol.aoslice_by_atom()
    return s[:, 2], s[:, 3]


def gradient(mol, with_df, cocc, g, hyb, omega=0.0, with_j=True):
    """∂(E_J + E_K)/∂R (natm, 3); hyb·E_K, omega > 0 ise uzun erimli çekirdekle."""
    from . import sparse
    with _env(with_df, omega) as wd:
        return sparse.gradient(mol, wd, cocc, g, hyb, with_j)


def _gamma(fit):
    from pyscf import lib
    out = 0
    for x in fit.cij:
        y = x.reshape(fit.naux, -1)
        out = out + lib.dot(y, y.T)
    return out


class _env:
    """Uzun erimli çekirdekte molekül ve yardımcı temelin ω'sını geçici olarak kurar."""

    def __init__(self, with_df, omega):
        self.df, self.cm = with_df, with_df.range_coulomb(omega) if omega else None

    def __enter__(self):
        return self.cm.__enter__() if self.cm else self.df

    def __exit__(self, *a):
        if self.cm:
            self.cm.__exit__(*a)


def hessian_parts(mol, with_df, cocc, g, hyb, omega=0.0, with_j=True, batch_mb=400.0):
    """(∂²E_JK|_D (natm, 3, natm, 3), spin başına ∂F_JK/∂R·C (natm·3, nao, dolu)).

    F_JK = J − h·K; türev, yoğunluk (orbital katsayıları) sabitken alınır."""
    from pyscf import lib
    natm, nao = mol.natm, mol.nao_nr()
    with _env(with_df, omega):
        fit = Fit(mol, with_df, cocc, g, omega, half=True)
        aux, naux, metric = fit.auxmol, fit.naux, fit.metric
        a0, a1 = _atoms(mol)
        x0, x1 = _atoms(aux)
        patom = np.repeat(np.arange(natm), x1 - x0)
        c = fit.c if with_j else np.zeros(naux)
        ns = len(cocc)
        e2 = np.zeros((natm, 3, natm, 3))
        h1 = [np.zeros((natm, 3, nao, co.shape[1])) for co in cocc]
        gg = [fit.room.array((3, naux, co.shape[1], nao)) for co in cocc]           # G[x,P,j,μ] = Σ_ν C_νj(∇xμ ν|P)
        t1 = np.zeros((3, naux, natm))                                          # Σ_{μ∈A,ν} D(∇xμ ν|P)
        nj = np.zeros((3, nao, nao))                                            # Σ_P (∇xμ ν|P) c_P  → [x, ν, μ]
        get = _Ints(mol, aux, 'int3c2e_ip1')
        th = nthreads()
        for s0, s1, p0, p1 in _aux_ranges(aux, max(16, int(2.4e8 / (24.0 * nao * nao)))):
            ints = get(s0, s1)

            def one(r):
                a, b = r
                pp = slice(p0 + a, p0 + b)
                cc = c[pp]
                ib = ints[:, a:b]
                out_nj = np.tensordot(ib, cc, axes=(1, 0)) if with_j else 0
                t = 0
                hh = []
                for s, co in enumerate(cocc):
                    no = co.shape[1]
                    gt = np.matmul(co.T, ib)                                    # (3, B, j, μ)
                    gg[s][:, pp] = gt
                    if with_j:
                        t = t + g * np.einsum('xpjm,mj->xpm', gt, co)
                    hs = np.zeros((natm, 3, nao, no))
                    cij = fit.cij[s][pp].reshape(-1, no)                        # (B·j, i)
                    for at in range(natm):
                        # H^A[x, P, j, ν] = Σ_{μ∈A} C_μj (∇xμ ν|P)
                        ha = np.matmul(ib[..., a0[at]:a1[at]], co[a0[at]:a1[at]])        # (3, B, ν, j)
                        for x in range(3):
                            hx = ha[x].transpose(1, 0, 2).reshape(nao, -1)      # (ν, B·j)
                            if hyb:
                                hs[at, x] += hyb * (hx @ cij)                   # −(−h) K terim b
                            for q0, q1 in _runs(patom[pp]):
                                q = patom[p0 + a + q0]
                                sl = slice(q0 * no, q1 * no)
                                if hyb:
                                    hs[q, x] -= hyb * (hx[:, sl] @ cij[sl])     # P∈q
                                if with_j:
                                    hs[q, x] += np.einsum('pmi,p->mi', ha[x][q0:q1], cc[q0:q1])
                    for q0, q1 in _runs(patom[pp]):
                        q = patom[p0 + a + q0]
                        for x in range(3):
                            gx = gt[x, q0:q1]                                   # (B, j, μ)
                            if hyb:
                                hs[q, x] -= hyb * (gx.reshape(-1, nao).T @ cij[q0 * no:q1 * no])
                            if with_j:
                                hs[q, x] += np.einsum('pim,p->mi', gx, cc[q0:q1])
                    if hyb:
                        for x in range(3):
                            kg = gt[x].reshape(-1, nao).T @ cij
                            for at in range(natm):
                                hs[at, x, a0[at]:a1[at]] += hyb * kg[a0[at]:a1[at]]
                    hh.append(hs)
                if with_j:
                    t1[:, pp] = _reduce(t, a0, 2)
                return out_nj, hh
            for x, hh in pmap(one, _split(p1 - p0, th)):
                if with_j:
                    nj += x
                for s in range(ns):
                    h1[s] += hh[s]
            ints = None
        if with_j:
            for s, co in enumerate(cocc):
                full = np.matmul(nj.transpose(0, 2, 1), co)                     # (3, μ, i): Σ_ν (∇μ ν)c C_νi
                for at in range(natm):
                    sl = slice(a0[at], a1[at])
                    h1[s][at][:, sl] -= full[:, sl]
                    h1[s][at] -= np.matmul(nj[:, :, sl], co[sl])

        # --- iki merkezli birinci türev
        v1 = aux.intor('int2c2e_ip1')                                           # (∇xP|Q)

        def v1c(cc):
            """Σ_Q V^a_PQ cc_Q → (natm, 3, P, …); V^a = −[P∈A](∇P|Q) − [Q∈A](∇Q|P)."""
            k = cc.shape[1]
            out = np.zeros((natm, 3, naux, k))

            def f(at):
                sl = slice(x0[at], x1[at])
                for x in range(3):
                    out[at, x] -= v1[x, sl].T @ cc[sl]
                    out[at, x, sl] -= v1[x, sl] @ cc
            pmap(f, range(natm))
            return out

        # --- J yanıtı
        if with_j:
            r = -2 * t1.transpose(2, 0, 1)                                      # (A, x, P)
            tot = 2 * t1.sum(2)
            for at in range(natm):
                r[at][:, x0[at]:x1[at]] += tot[:, x0[at]:x1[at]]
            r = r - v1c(c[:, None])[..., 0]
            y = metric.fwd(r.reshape(3 * natm, naux).T)
            e2 += (y.T @ y).reshape(natm, 3, natm, 3)
            ca = metric.back(y).T.reshape(natm, 3, naux)                        # c^a
            # (μi|P) c^a_P = Σ (V⁻¹(μi|·))_Q r^a_Q
            for s in range(ns):
                k = cocc[s].shape[1]
                h1[s] += _dot(r.reshape(-1, naux), fit.cmj[s].reshape(naux, -1)).reshape(natm, 3, nao, k)
            ca = None  # noqa: F841

        # --- K yanıtı, dolu orbital demetleriyle
        if hyb:
            for s, co in enumerate(cocc):
                no = co.shape[1]
                if not no:
                    continue
                nb = max(1, min(no, int(batch_mb * 1e6 / (8.0 * 3 * natm * naux * no))))
                cq = fit.room.array((nao, naux * no))                           # (μ, P·j)
                cq[:] = fit.cmj[s].transpose(1, 0, 2).reshape(nao, naux * no)
                fit.cmj[s] = None
                for i0 in range(0, no, nb):
                    i1 = min(no, i0 + nb)
                    m = i1 - i0
                    rr = np.empty((natm, 3, naux, no, m))                       # R[a, P, j, i]

                    def build(at):
                        sl = slice(a0[at], a1[at])
                        for x in range(3):
                            q = np.matmul(gg[s][x][:, :, sl], co[sl, i0:i1])    # Σ_μ C_μi G[P,j,μ] → (P, j, i)
                            q2 = np.matmul(gg[s][x][:, i0:i1, sl], co[sl])      # (P, i, j)
                            rr[at, x] = -(q + q2.transpose(0, 2, 1))
                    pmap(build, range(natm))
                    tot = -rr.sum(0)                                            # (3, P, j, i)
                    rr -= v1c(fit.cij[s][:, :, i0:i1].reshape(naux, -1)).reshape(natm, 3, naux, no, m)
                    for at in range(natm):
                        rr[at][:, x0[at]:x1[at]] += tot[:, x0[at]:x1[at]]
                    tot = None

                    def proj(k):
                        return cq @ rr[k // 3, k % 3].reshape(naux * no, m)
                    for k, v in enumerate(pmap(proj, range(3 * natm))):
                        h1[s][k // 3, k % 3, :, i0:i1] -= hyb * v
                    # Σ_ij: j < i0 iki kez sayılır (bakışım), j ∈ [i0, i1) kare blok bir kez
                    for j0, j1, w in ((0, i0, 2.0), (i0, i1, 1.0)):
                        if j1 <= j0:
                            continue
                        yy = rr[:, :, :, j0:j1].reshape(3 * natm, naux, -1).transpose(1, 0, 2).reshape(naux, -1)
                        yy = metric.fwd(yy)
                        yy = yy.reshape(yy.shape[0], 3 * natm, -1).transpose(1, 0, 2).reshape(3 * natm, -1)
                        e2 -= w * g * hyb * lib.dot(yy, yy.T).reshape(natm, 3, natm, 3)
                    rr = yy = None
                cq = None
        fit.cmj = gg = None

        # --- ikinci türev integralleri × Γ
        x1p = np.zeros((9, naux, natm))
        x2p = np.zeros((9, naux, natm, natm))
        g1, g2 = _Ints(mol, aux, 'int3c2e_ipip1'), _Ints(mol, aux, 'int3c2e_ipvip1')
        dm = g * sum(co @ co.T for co in cocc)
        for s0, s1, p0, p1 in _aux_ranges(aux, max(8, int(3e8 / (72.0 * nao * nao)))):
            i1a, i2a = g1(s0, s1), None

            def gam(a, b):
                ga = dm[None] * c[p0 + a:p0 + b, None, None] if with_j else 0
                if hyb:
                    for s, co in enumerate(cocc):
                        ga = ga - g * hyb * np.matmul(co, np.matmul(fit.cij[s][p0 + a:p0 + b], co.T))
                return ga

            def f1(r):
                a, b = r
                ga = gam(a, b)
                for k in range(9):
                    x1p[k, p0 + a:p0 + b] = _reduce(np.einsum('pnm,pnm->pm', i1a[k, a:b], ga), a0, 1)

            def f2(r):
                a, b = r
                ga = gam(a, b)
                for k in range(9):
                    x2p[k, p0 + a:p0 + b] = _reduce(_reduce(i2a[k, a:b] * ga, a0, 1), a0, 2)
            pmap(f1, _split(p1 - p0, th))
            i1a = None
            i2a = g2(s0, s1)
            pmap(f2, _split(p1 - p0, th))
            i2a = None
        ar = np.arange(natm)
        x2m = x2p.sum(2)                                                        # (9, P, A): ν üzerinden toplam
        for k, (x, y) in enumerate(XY):
            e2[ar, x, ar, y] += 2 * x1p[k].sum(0)
            e2[:, x, :, y] += 2 * x2p[k].sum(0).T                               # [ν∈B, μ∈A] → [A, B]
            n = -2 * _reduce(x1p[k] + x2m[k], x0, 0)                            # [C, A]
            e2[:, x, :, y] += n.T
            e2[:, y, :, x] += n
            cc = 2 * x1p[k].sum(1) + x2m[k].sum(1) + x2m[3 * y + x].sum(1)
            e2[ar, x, ar, y] += _reduce(cc, x0, 0)
        v2 = aux.intor('int2c2e_ipip1').reshape(9, naux, naux)
        gm = np.outer(c, c)
        if hyb:
            gm = gm - g * hyb * _gamma(fit)
        for k, (x, y) in enumerate(XY):
            q = _reduce(_reduce(v2[k] * gm, x0, 0), x0, 1)                      # [A, B] = Σ γ(∇∇P|Q)
            e2[:, x, :, y] += q
            e2[ar, x, ar, y] -= q.sum(1)
    return e2, [h.reshape(3 * natm, nao, -1) for h in h1]


def _dot(a, b):
    """a @ b, sütun bloklarında (b tek duyarlıkta olabilir)."""
    out = np.empty((a.shape[0], b.shape[1]))
    n = max(256, b.shape[1] // (4 * nthreads()) + 1)

    def f(k):
        out[:, k:k + n] = a @ b[:, k:k + n]
    pmap(f, range(0, b.shape[1], n))
    return out


def _runs(a):
    """Eşit komşu değerlerin aralıkları."""
    if not len(a):
        return []
    cut = np.flatnonzero(np.diff(a)) + 1
    e = [0, *cut.tolist(), len(a)]
    return list(zip(e[:-1], e[1:]))
