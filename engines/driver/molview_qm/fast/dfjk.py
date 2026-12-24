"""Yoğunluk uydurmalı J/K yanıtı, moleküler orbital tabanında.

Üç merkezli tensör L_P,pq = Σ (V^-1/2)_PQ (Q|pq) kitaplıktan alınır ve bir kez dolu/boş orbitallere
dönüştürülür. X (boş×dolu) için
    J:  v_ai = 2g Σ_P L_P,ai Σ_bj L_P,bj X_bj          (g: spin başına doluluk)
    K₁: v_ai = Σ (ab|ij) X_bj        K₂: v_ai = Σ (aj|ib) X_bj
Yinelemelerde tek duyarlık kullanılır (bağıl hata ≈ 1e-7; denklem çözücünün eşiğinin altında).
"""
import numpy as np

from .par import nthreads, pmap, psum


def _unpack(tril, n, out=None):
    """(B, n(n+1)/2) → (B, n, n); GIL'siz iş parçacığında çalışabilsin diye saf numpy."""
    i, j = np.tril_indices(n)
    full = np.empty((tril.shape[0], n, n), dtype=tril.dtype)
    full[:, i, j] = tril
    full[:, j, i] = tril
    return full


def cderi_blocks(with_df, omega=0.0, nmax=None):
    """Sıkıştırılmış (P, μν) blokları; omega > 0 ise uzun erimli çekirdekle."""
    if omega:
        with with_df.range_coulomb(omega) as rsh:
            yield from rsh.loop(nmax)
    else:
        yield from with_df.loop(nmax)


class MOTensors:
    """Bir spin için L_P,ij (dolu–dolu), L_P,ai (boş–dolu) ve L_P,ab (boş–boş) tensörleri."""

    def __init__(self, with_df, cocc, cvir, omega=0.0, vv=True, dtype=np.float32):
        from pyscf import lib
        self.no, self.nv = cocc.shape[1], cvir.shape[1]
        self.dtype = dtype
        nao, no, nv = cocc.shape[0], self.no, self.nv
        c = np.hstack([cocc, cvir]) if vv else cocc
        oo, vo, vvs = [], [], []
        for tril in cderi_blocks(with_df, omega, max(8, int(3e8 / (8.0 * nao * nao)))):
            nb = tril.shape[0]
            full = lib.unpack_tril(tril)                                    # (B, nao, nao)
            half = lib.dot(full.reshape(nb * nao, nao), c).reshape(nb, nao, -1)
            ho = half[:, :, :no]

            def rows(r):
                a, b = r
                h = ho[a:b].transpose(1, 0, 2).reshape(nao, -1)             # (nao, B·dolu)
                ov = cvir.T @ h
                o2 = cocc.T @ h
                return (o2.reshape(no, b - a, no).transpose(1, 0, 2).astype(dtype),
                        ov.reshape(nv, b - a, no).transpose(1, 0, 2).astype(dtype),
                        np.matmul(cvir.T, half[a:b, :, no:]).astype(dtype) if vv else None)
            for x, y, z in pmap(rows, _split(nb, nthreads())):
                oo.append(x)
                vo.append(y)
                if vv:
                    vvs.append(z)
        self.oo = np.concatenate(oo)
        self.vo = np.concatenate(vo)
        self.ov = self.vo.transpose(0, 2, 1).copy() if vv else None         # (P, i, a)
        self.vv = np.concatenate(vvs) if vv else None
        self.naux = self.oo.shape[0]


def _split(n, k):
    k = max(1, min(k, n))
    e = [n * i // k for i in range(k + 1)]
    return [(a, b) for a, b in zip(e[:-1], e[1:]) if b > a]


def vv_megabytes(with_df, nvir, dtype=np.float32):
    return with_df.get_naoaux() * nvir * nvir * np.dtype(dtype).itemsize / 1e6


def coulomb(ts, xs, g):
    """2g Σ_σ' (ai|bj) X^σ'_bj → spin başına (n, nv, no); bütün spinlerde aynı ρ_P."""
    n = xs[0].shape[0]
    rho = 0
    for t, x in zip(ts, xs):
        if t.no and t.nv:
            rho = rho + x.reshape(n, -1).astype(t.dtype) @ t.vo.reshape(t.naux, -1).T
    out = []
    for t in ts:
        v = pmap(lambda r, t=t: rho[r[0]:r[1]] @ t.vo.reshape(t.naux, -1), _split(n, nthreads()))
        out.append((2 * g * np.concatenate(v)).reshape(n, t.nv, t.no))
    return out


def exchange(t, x1, x2=None, blk=16, kmax=16):
    """K₁[x1] + K₂[x2] (n, nv, no); x2 verilmezse x1 (bakışımlı yanıt), False ise yalnız K₁.

    Ara diziler, son ve en büyük çarpımda devrik kopya gerekmeyecek sırada kurulur:
        K₁: T_P,b,(k i) = Σ_j X^k_bj L_P,ji ;  v = Σ_(P b) L_(P b),a T        (L_P bakışımlı)
        K₂: Y_P,j,(k i) = Σ_b X^k_bj L_P,bi ;  v = Σ_(P j) L_(P j),a Y"""
    n, nv, no = x1.shape
    if not (nv and no):
        return np.zeros((n, nv, no))
    x1 = np.asarray(x1, dtype=t.dtype)
    x2 = x1 if x2 is None else x2
    if x2 is not False:
        x2 = np.asarray(x2, dtype=t.dtype)
    ks = [(k, min(n, k + kmax)) for k in range(0, n, kmax)]
    left = [x1[a:b].transpose(1, 0, 2).reshape(-1, no) for a, b in ks]                               # (b k, j)
    right = None if x2 is False else [x2[a:b].transpose(2, 0, 1).reshape(-1, nv) for a, b in ks]     # (j k, b)
    jobs = [(p, min(t.naux, p + blk), k) for p in range(0, t.naux, blk) for k in range(len(ks))]

    def work(job, acc):
        p0, p1, k = job
        b, (k0, k1) = p1 - p0, ks[k]
        m = k1 - k0
        tt = np.matmul(left[k], t.oo[p0:p1])                                                         # (P, b k, i)
        v = t.vv[p0:p1].reshape(b * nv, nv).T @ tt.reshape(b * nv, m * no)
        if x2 is not False:
            y = np.matmul(right[k], t.ov[p0:p1].transpose(0, 2, 1))                                  # (P, j k, i)
            v += t.ov[p0:p1].reshape(b * no, nv).T @ y.reshape(b * no, m * no)
        acc[0][k][...] += v

    out = psum(work, jobs, lambda: [[np.zeros((nv, (b - a) * no), dtype=t.dtype) for a, b in ks]], join=_add_lists)[0]
    return np.concatenate([v.reshape(nv, b - a, no).transpose(1, 0, 2) for v, (a, b) in zip(out, ks)]).astype(float)


def _add_lists(o, v):
    for a, b in zip(o, v):
        a += b


def jk_ao(with_df, cocc, xs, g, ks, x2=None, with_j=True):
    """AO×dolu izdüşümü (çift duyarlık): J[dm¹]·C ve ks = [(katsayı, omega), …] için Σ katsayı·(K₁[X]+K₂[X2])·C.

    x2: None ise xs, False ise K₂ yok.
    xs: spin başına (n, nao, dolu); dm¹σ = g (X Cᵀ + C Xᵀ). Dönen: (J listesi, K listesi)."""
    from pyscf import lib
    n, nao = xs[0].shape[0], xs[0].shape[1]
    vj = [np.zeros_like(x, dtype=float) for x in xs]
    vk = [np.zeros_like(x, dtype=float) for x in xs]
    x2 = xs if x2 is None else x2
    omegas = sorted({*((0.0,) if with_j else ()), *(w for c, w in ks if c)})
    size = max(4, int(2.5e8 / (8.0 * nao * max(nao, n * max(c.shape[1] for c in cocc)))))
    for w in omegas:
        c = sum(cc for cc, ww in ks if ww == w)
        for tril in cderi_blocks(with_df, w, size):
            nb = tril.shape[0]
            full = lib.unpack_tril(tril)
            half = [lib.dot(full.reshape(nb * nao, nao), co).reshape(nb, nao, -1) for co in cocc]   # L_μi
            if not w and with_j:
                rho = sum(x.reshape(n, -1) @ h.reshape(nb, -1).T for x, h in zip(xs, half))
                for s, h in enumerate(half):
                    vj[s] += 2 * g * (rho @ h.reshape(nb, -1)).reshape(xs[s].shape)
            if not c:
                continue
            for s, (co, x, h) in enumerate(zip(cocc, xs, half)):
                no = co.shape[1]
                if not no:
                    continue
                loo = np.matmul(co.T, h)                                    # (B, j, i)
                lt = h.transpose(1, 0, 2).reshape(nao, nb * no)

                def one(k, x=x, h=h, loo=loo, lt=lt, no=no, z=x2 and x2[s]):
                    m = (full.reshape(nb * nao, nao) @ x[k]).reshape(nb, nao, no)
                    v = m.transpose(1, 0, 2).reshape(nao, nb * no) @ loo.reshape(nb * no, no)
                    if z is False:
                        return v
                    y = np.matmul(z[k].T, h)                                # (B, j, i)
                    return v + lt @ y.reshape(nb * no, no)
                for k, v in enumerate(pmap(one, range(n))):
                    vk[s][k] += c * v
    return vj, vk
