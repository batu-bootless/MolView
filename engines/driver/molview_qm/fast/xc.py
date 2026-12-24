"""Değiş–tokuş–korelasyon ızgara terimleri: birinci mertebe yanıt, gradyan ve ikinci türevler.

Izgara, uzayda derli toplu küçük bloklara bölünür; her blokta yalnız sıfırdan farklı temel
fonksiyonları tutulur. Yoğunluk türevleri dolu orbitallerin çarpanlarıyla kurulur, bu yüzden
maliyet temel fonksiyonu sayısının karesiyle değil, dolu orbital sayısıyla çarpımıyla büyür.

Değişken sırası (kitaplıkla aynı): 0 ρ, 1–3 ∇ρ, 4 τ (= ½ Σ|∇φ|²).
"""
import numpy as np

from .par import psum

EPS = 1e-9             # gradyan ve Hessian ızgarasında temel fonksiyonu eleme eşiği (|φ|√w)
TINY = 1e-15            # bundan küçük temel fonksiyonu değerleri sıfır sayılır
KB = 8                 # birlikte işlenen pertürbasyon sayısı
BLK = 56 * 20          # blok başına nokta (tarama tablosunun 56'lık adımının katı)
NVAR = {'LDA': 1, 'GGA': 4, 'MGGA': 5}
NAO = {0: 1, 1: 4, 2: 10, 3: 20}


class Block:
    __slots__ = ('g0', 'g1', 'idx', 'ao')

    def __init__(self, g0, g1, idx, ao):
        self.g0, self.g1, self.idx, self.ao = g0, g1, idx, ao


def _shell_index(mol):
    loc = mol.ao_loc_nr()
    return [np.arange(loc[i], loc[i + 1]) for i in range(mol.nbas)]


def ao_blocks(mol, grids, deriv, dtype=np.float64, chunk=None, eps=0.0, start=0):
    """Blokları parça parça üretir: her adımda bir liste (OpenMP'li AO hesabı burada, çağıranın dışında).

    ao: (yerel AO, bileşen, nokta) — bileşenler bitişik olduğundan tek dgemm bütün türevleri birlikte işler.
    eps > 0: blokta en büyük |φ|·√w değeri eps'in altında kalan temel fonksiyonları atılır (yanıt ızgarası).
    start: ilk nokta (BLK'nın katı)."""
    from pyscf.dft import numint
    from .par import nthreads, pmap
    if grids.coords is None:
        grids.build(with_non0tab=True)
    if grids.non0tab is None:
        grids.non0tab = grids.make_mask(mol, grids.coords)
    shells = _shell_index(mol)
    ng = grids.weights.size
    ncomp, nao = NAO[deriv], mol.nao_nr()
    if chunk is None:
        chunk = max(1, min(8 * nthreads(), int(4e8 / (8.0 * ncomp * nao * BLK))))
    for c0 in range(start, ng, chunk * BLK):
        c1 = min(ng, c0 + chunk * BLK)
        mask = grids.non0tab[c0 // 56:(c1 + 55) // 56]
        ao = numint.eval_ao(mol, grids.coords[c0:c1], deriv=deriv, non0tab=mask, cutoff=grids.cutoff)
        if deriv == 0:
            ao = ao[None]

        def cut(g0):
            g1 = min(c1, g0 + BLK)
            m = grids.non0tab[g0 // 56:(g1 + 55) // 56]
            live = np.flatnonzero((m > 0).any(axis=0))
            if not len(live):
                return None
            idx = np.concatenate([shells[i] for i in live])
            sub = ao[:, g0 - c0:g1 - c0]
            if eps:
                rw = np.sqrt(np.abs(grids.weights[g0:g1]))[:, None]
                idx = idx[np.abs(sub[0][:, idx] * rw).max(axis=0) > eps]
                if not len(idx):
                    return None
            sub = np.array(sub.transpose(2, 0, 1)[idx], dtype=dtype, order='C')
            sub[np.abs(sub) < TINY] = 0          # tek duyarlıkta denormal sayılar işlemciyi çok yavaşlatır
            return Block(g0, g1, idx, sub)
        yield [b for b in pmap(cut, range(c0, c1, BLK)) if b is not None]


def _spin_kernel(fxc):
    """Çekirdeği (sσ, değişken, sσ', değişken, nokta) biçimine getirir; kısıtlıda s = 1."""
    return fxc[None, :, None] if fxc.ndim == 3 else fxc


class Response:
    """fxc·ρ¹ potansiyelinin dolu orbitallere izdüşümü: X (AO×dolu) → V·C (AO×dolu).

    Pertürbe yoğunluk: ρ¹σ = g·(X Cᵀ + C Xᵀ), g = 2 (kısıtlı) ya da 1 (spin başına).
    kernel: kitaplığın cache_xc_kernel çıktısı (kısıtlı: (v, v, nokta); açık kabuk: (2, v, 2, v, nokta))."""

    def __init__(self, mol, grids, xctype, kernel, cocc, dtype=np.float32, cache_mb=2000.0,
                 eps=1e-7):
        self.mol, self.grids, self.xctype = mol, grids, xctype
        self.nv = NVAR[xctype]
        self.deriv = 0 if xctype == 'LDA' else 1
        self.dtype = dtype
        self.cocc = [np.asarray(c, dtype=dtype) for c in cocc]
        self.g = 2.0 / len(cocc)
        self.eps = eps
        if grids.coords is None:
            grids.build(with_non0tab=True)
        self.wf = (_spin_kernel(np.asarray(kernel)) * grids.weights).astype(dtype)
        nao = mol.nao_nr()
        size = NAO[self.deriv] * nao * grids.weights.size * np.dtype(dtype).itemsize / 1e6
        self._cache = None
        self._cacheable = 0.7 * size < cache_mb

    def with_kernel(self, kernel):
        """Aynı ızgara ve temel fonksiyonu değerleriyle başka bir çekirdek."""
        import copy
        new = copy.copy(self)
        new.wf = (_spin_kernel(np.asarray(kernel)) * self.grids.weights).astype(self.dtype)
        if self._cacheable:
            next(self.blocks())
            new._cache = self._cache
        return new

    def blocks(self):
        if self._cache is not None:
            yield self._cache
            return
        keep = [] if self._cacheable else None
        for bs in ao_blocks(self.mol, self.grids, self.deriv, self.dtype, eps=self.eps):
            if keep is None:
                yield bs
            else:
                keep.extend(bs)
        if keep is not None:
            self._cache = keep
            yield keep

    def apply(self, xs, kmax=12):
        """xs: spin başına (n, nao, nocc) dizileri → aynı biçimde V·C."""
        n = xs[0].shape[0]
        xs = [np.asarray(x, dtype=self.dtype) for x in xs]
        out = [np.zeros(x.shape) for x in xs]
        parts = [(i, min(n, i + kmax)) for i in range(0, n, kmax)]

        def zero():
            return [np.zeros(x.shape, dtype=self.dtype) for x in xs]

        for bs in self.blocks():
            for o, a in zip(out, psum(lambda b, acc: [self._block(b, xs, acc, p) for p in parts], bs, zero)):
                o += a
        return out

    def _block(self, b, xs, acc, part):
        nl, nc, ng = b.ao.shape
        ao = b.ao.reshape(nl, nc * ng)
        n = part[1] - part[0]
        nv, ns = self.nv, len(xs)
        rho1 = np.empty((n, ns, nv, ng), dtype=self.dtype)
        phi = []
        for s, x in enumerate(xs):
            no = x.shape[2]
            f = _flush((self.cocc[s][b.idx].T @ ao).reshape(no, nc, ng))     # (dolu, bileşen, nokta)
            phi.append(f)
            r = rho1[:, s]
            if not no:
                r[:] = 0
                continue
            for k0 in range(0, n, KB):
                xl = x[part[0] + k0:min(part[1], part[0] + k0 + KB)][:, b.idx].transpose(0, 2, 1)
                c = (xl.reshape(-1, nl) @ ao).reshape(-1, no, nc, ng)
                for k in range(len(c)):
                    _rho1(f, c[k], nv, r[k0 + k])
            r *= 2 * self.g
        wv = np.einsum('scudg,nudg->nscg', self.wf[..., b.g0:b.g1], rho1)
        for s, x in enumerate(xs):
            if x.shape[2]:
                acc[s][part[0]:part[1], b.idx] += project(ao, phi[s], wv[:, s], nv)


def _rho1(f, c, nv, out):
    """Σ_i φ_i c_i'nin değişkenleri; f, c: (dolu, bileşen, nokta)."""
    e = np.einsum
    e('ig,ig->g', f[:, 0], c[:, 0], out=out[0])
    if nv > 1:
        for x in range(1, 4):
            out[x] = e('ig,ig->g', f[:, x], c[:, 0]) + e('ig,ig->g', f[:, 0], c[:, x])
    if nv > 4:
        out[4] = 0.5 * sum(e('ig,ig->g', f[:, x], c[:, x]) for x in range(1, 4))


def project(ao, phi, wv, nv):
    """Çoklu potansiyelin (n, değişken, nokta) AO×dolu izdüşümü (n, yerel AO, dolu): Σ_g A_μ,c S_i,c.

    KB potansiyel birlikte işlenir: dgemm verimli, ara dizi önbellek ölçeğinde kalır."""
    n, (no, nc, ng) = wv.shape[0], phi.shape
    wv = _flush(wv, 1e-20)
    out = np.empty((n, ao.shape[0], no), dtype=phi.dtype)
    buf = np.empty((min(n, KB), no, nc, ng), dtype=phi.dtype)
    for k0 in range(0, n, KB):
        m = min(n - k0, KB)
        for k in range(m):
            s, w = buf[k], wv[k0 + k]
            if nv == 1:
                np.multiply(phi[:, 0], w[0], out=s[:, 0])
                continue
            np.einsum('icg,cg->ig', phi, w[:4], out=s[:, 0])
            np.multiply(phi[:, :1], w[1:4], out=s[:, 1:])
            if nv > 4:
                s[:, 1:] += phi[:, 1:] * (0.5 * w[4])
        out[k0:k0 + m] = (ao @ buf[:m].reshape(m * no, nc * ng).T).reshape(-1, m, no).transpose(1, 0, 2)
    return out


def _flush(a, eps=1e-15):
    a[np.abs(a) < eps] = 0
    return a


# ---------------------------------------------------------------- gradyan ve ikinci türevler
H1 = np.array([[4, 5, 6], [5, 7, 8], [6, 8, 9]])                               # ∇x∇y bileşen sırası
H3 = {}
for _n, _t in enumerate([(0, 0, 0), (0, 0, 1), (0, 0, 2), (0, 1, 1), (0, 1, 2), (0, 2, 2),
                         (1, 1, 1), (1, 1, 2), (1, 2, 2), (2, 2, 2)]):
    H3[_t] = 10 + _n


def _third(x, y, z):
    return H3[tuple(sorted((x, y, z)))]


def _rho(phi, g, nv):
    """φ (dolu, bileşen, nokta) → spin yoğunluğu değişkenleri (nv, nokta)."""
    out = np.empty((nv, phi.shape[2]))
    out[0] = g * np.einsum('ig,ig->g', phi[:, 0], phi[:, 0])
    if nv > 1:
        for x in range(1, 4):
            out[x] = 2 * g * np.einsum('ig,ig->g', phi[:, 0], phi[:, x])
    if nv > 4:
        out[4] = 0.5 * g * np.einsum('icg,icg->g', phi[:, 1:4], phi[:, 1:4])
    return out


def _atom_slices(idx, a0, a1):
    """Yerel AO dizininin atom aralıkları: [(atom, l0, l1), …]."""
    l0 = np.searchsorted(idx, a0)
    l1 = np.searchsorted(idx, a1)
    return [(a, int(p), int(q)) for a, (p, q) in enumerate(zip(l0, l1)) if q > p]


def _potential_chunks(mol, ni, xc, grids, xctype, cocc, deriv, order):
    """Her parçada (blok, φ'ler, w·vxc, w·fxc) listesi; fonksiyonel OpenMP'li olduğundan ana iş parçacığında."""
    from .par import pmap
    nv, g, ns = NVAR[xctype], 2.0 / len(cocc), len(cocc)
    nc = 1 if nv == 1 else 4
    for bs in ao_blocks(mol, grids, deriv, eps=EPS):
        def dens(b):
            a = b.ao[:, :nc]
            phi = [(c[b.idx].T @ a.reshape(len(b.idx), -1)).reshape(c.shape[1], nc, -1) for c in cocc]
            return phi, [_rho(p, g, nv) for p in phi]
        ds = pmap(dens, bs)
        if not ds:
            continue
        rho = np.concatenate([np.array(r) for _, r in ds], axis=2)
        out = ni.eval_xc_eff(xc, rho[0] if ns == 1 else rho, order, xctype=xctype)
        vxc, fxc = np.asarray(out[1]), out[2]
        vxc = vxc.reshape(ns, nv, -1)
        if order > 1:
            fxc = np.asarray(fxc).reshape(ns, nv, ns, nv, -1)
        res, p = [], 0
        for b, (phi, _) in zip(bs, ds):
            n = b.g1 - b.g0
            w = grids.weights[b.g0:b.g1]
            res.append((b, phi, vxc[..., p:p + n] * w, None if order < 2 else fxc[..., p:p + n] * w))
            p += n
        yield res


def gradient(mol, ni, xc, grids, cocc):
    """∂E_xc/∂R (natm, 3), ızgara ağırlıklarının türevi olmadan (kitaplığın varsayılanı)."""
    xctype = ni._xc_type(xc)
    if xctype == 'HF':
        return np.zeros((mol.natm, 3))
    nv, g = NVAR[xctype], 2.0 / len(cocc)
    aos = mol.aoslice_by_atom()
    ga = np.zeros((3, mol.nao_nr()))

    def one(it, acc):
        b, phis, wvs, _ = it
        a = b.ao
        for phi, wv, c in zip(phis, wvs, cocc):
            if not c.shape[1]:
                continue
            nl, ng = len(b.idx), a.shape[2]
            # P_c = D·A_c ;  Q = Σ_c v_c P_c ;  P0v_c = v_c P_0
            pall = (g * c[b.idx] @ phi.reshape(phi.shape[0], -1)).reshape(nl, -1, ng)
            q = wv[0] * pall[:, 0]
            for x in range(1, min(nv, 4)):
                q += wv[x] * pall[:, x]
            for x in range(3):
                r = np.einsum('mg,mg->m', a[:, 1 + x], q)
                if nv > 1:
                    for y in range(3):
                        h = a[:, H1[x, y]]
                        t = wv[1 + y] * pall[:, 0]
                        if nv > 4:
                            t += 0.5 * wv[4] * pall[:, 1 + y]
                        r += np.einsum('mg,mg->m', h, t)
                acc[0][x, b.idx] += r

    for res in _potential_chunks(mol, ni, xc, grids, xctype, cocc, 1 if nv == 1 else 2, 1):
        ga += psum(one, res, lambda: [np.zeros_like(ga)])[0]
    return -2 * np.add.reduceat(ga, aos[:, 2], axis=1).T


def hessian_parts(mol, ni, xc, grids, cocc):
    """(∂²E_xc|_D (natm, 3, natm, 3), spin başına ∂V_xc/∂R·C (natm·3, nao, dolu)); ağırlık türevi yok."""
    xctype = ni._xc_type(xc)
    natm, nao, ns = mol.natm, mol.nao_nr(), len(cocc)
    e2 = np.zeros((natm, 3, natm, 3))
    h1 = [np.zeros((natm * 3, nao, c.shape[1])) for c in cocc]
    if xctype == 'HF':
        return e2, h1
    nv, g = NVAR[xctype], 2.0 / ns
    aos = mol.aoslice_by_atom()
    a0, a1 = aos[:, 2], aos[:, 3]
    nx = np.zeros((ns, 3, nao, nao))            # N_x[μ, ν] = ∂/∂x(μ üzerinde) V_μν
    cs = [c.astype(np.float32) for c in cocc]   # yalnız çekirdek (fxc) teriminin izdüşümünde

    def one(it, acc):
        b, phis, wvs, wf = it
        a, idx = b.ao, b.idx
        nl, _, ng = a.shape
        nc = 1 if nv == 1 else 4
        at = _atom_slices(idx, a0, a1)
        drho = np.empty((ns, len(at), 3, nv, ng))
        for s, (phi, wv, c) in enumerate(zip(phis, wvs, cocc)):
            if not c.shape[1]:
                drho[s] = 0
                continue
            pall = (g * c[idx] @ phi.reshape(phi.shape[0], -1)).reshape(nl, nc, ng)
            p0 = pall[:, 0]
            q = wv[0] * p0
            for x in range(1, min(nv, 4)):
                q += wv[x] * pall[:, x]
            # --- ∂ρ/∂R (işaretsiz; iki kez kullanıldığı yerde işaret düşer)
            for k, (_a, l0, l1) in enumerate(at):
                d = drho[s, k]
                for x in range(3):
                    ax = a[l0:l1, 1 + x]
                    d[x, 0] = 2 * np.einsum('mg,mg->g', ax, p0[l0:l1])
                    if nv > 1:
                        tau = 0
                        for y in range(3):
                            hxy = a[l0:l1, H1[x, y]]
                            d[x, 1 + y] = 2 * (np.einsum('mg,mg->g', hxy, p0[l0:l1])
                                               + np.einsum('mg,mg->g', ax, pall[l0:l1, 1 + y]))
                            if nv > 4:
                                tau = tau + np.einsum('mg,mg->g', hxy, pall[l0:l1, 1 + y])
                        if nv > 4:
                            d[x, 4] = tau
            # --- aynı atomda iki türev (iki türev de μ üzerinde)
            for x in range(3):
                for y in range(x, 3):
                    r = np.einsum('mg,mg->m', a[:, H1[x, y]], q)
                    if nv > 1:
                        for z in range(3):
                            t = wv[1 + z] * p0
                            if nv > 4:
                                t += 0.5 * wv[4] * pall[:, 1 + z]
                            r += np.einsum('mg,mg->m', a[:, _third(x, y, z)], t)
                    for ia, l0, l1 in at:
                        v = 2 * r[l0:l1].sum()
                        acc[0][ia, x, ia, y] += v
                        if x != y:
                            acc[0][ia, y, ia, x] += v
            # --- türevler μ ve ν üzerinde: S + Sᵀ,  S = 2 Σ D_μν ∫(½v₀∇xμ + Σ v_c∇x∇cμ)∇yν
            left = np.empty((nl, 3, ng))
            for x in range(3):
                left[:, x] = 0.5 * wv[0] * a[:, 1 + x]
                if nv > 1:
                    for z in range(3):
                        left[:, x] += wv[1 + z] * a[:, H1[x, z]]
            mm = left.reshape(-1, ng) @ a[:, 1:4].reshape(-1, ng).T             # (μx, νy)
            if nv > 4:
                for z in range(3):
                    hz = a[:, H1[:, z]].reshape(-1, ng)
                    mm += (0.25 * wv[4] * hz) @ hz.T
            dl = g * c[idx] @ c[idx].T
            mm = mm.reshape(nl, 3, nl, 3) * (2 * dl)[:, None, :, None]
            st = [l0 for _, l0, _ in at]
            mm = np.add.reduceat(np.add.reduceat(mm, st, axis=0), st, axis=2)
            ia = np.array([k for k, _, _ in at])
            mm = mm + mm.transpose(2, 3, 0, 1)
            acc[0][np.ix_(ia, range(3), ia, range(3))] += mm
            # --- N_x: potansiyelin bra türevi
            y0 = wv[0] * a[:, 0]
            for x in range(1, min(nv, 4)):
                y0 += wv[x] * a[:, x]
            for x in range(3):
                n = a[:, 1 + x] @ y0.T
                if nv > 1:
                    t = wv[1] * a[:, H1[x, 0]] + wv[2] * a[:, H1[x, 1]] + wv[3] * a[:, H1[x, 2]]
                    n += t @ a[:, 0].T
                if nv > 4:
                    for z in range(3):
                        n += (0.5 * wv[4] * a[:, H1[x, z]]) @ a[:, 1 + z].T
                acc[1][s, x][np.ix_(idx, idx)] += n
        # --- çekirdek terimi
        ia = np.array([k for k, _, _ in at])
        n = len(at) * 3
        wd = np.einsum('scudg,uaxdg->saxcg', wf, drho)
        e = drho.transpose(1, 2, 0, 3, 4).reshape(n, -1) @ wd.transpose(1, 2, 0, 3, 4).reshape(n, -1).T
        acc[0][np.ix_(ia, range(3), ia, range(3))] += e.reshape(len(at), 3, len(at), 3)
        a4 = np.array(a[:, :nc], dtype=np.float32).reshape(nl, nc * ng)
        rows = (ia[:, None] * 3 + np.arange(3)).ravel()
        for s, c in enumerate(cs):
            if c.shape[1]:
                ph = _flush((c[idx].T @ a4).reshape(c.shape[1], nc, ng))
                v = project(a4, ph, wd[s].reshape(n, nv, ng).astype(np.float32), nv)
                acc[2 + s][np.ix_(rows, idx)] -= v

    def zero():
        return [np.zeros_like(e2), np.zeros_like(nx), *(np.zeros(h.shape, dtype=np.float32) for h in h1)]

    for res in _potential_chunks(mol, ni, xc, grids, xctype, cocc, 2 if nv == 1 else 3, 2):
        acc = psum(one, res, zero)
        e2 += acc[0]
        nx += acc[1]
        for s in range(ns):
            h1[s] += acc[2 + s]
    for s, c in enumerate(cocc):
        nc_ = np.matmul(nx[s], c)                                               # (3, μ, i)
        for at in range(natm):
            sl = slice(a0[at], a1[at])
            h = h1[s][3 * at:3 * at + 3]
            h[:, sl] -= nc_[:, sl]
            h -= np.matmul(nx[s][:, sl].transpose(0, 2, 1), c[sl])
    return e2, h1
