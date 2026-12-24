"""SCF döngüsünün ağır iki parçası: ızgara terimi (FastNumInt) ve yoğunluk uydurmalı J/K (FastDF).

Denklemler ve tamsayı ızgara kitaplığınkiyle aynıdır. Farklar: temel fonksiyonlarının ızgaradaki
değerleri SCF boyunca bellekte kalır (sığmazsa her adımda hesaplanır); çarpımlar küçük bloklar
halinde iş parçacıklarına dağıtılır. Kapsam dışındaki çağrılar kitaplığın kendi yoluna gider.
"""
import numpy as np
from pyscf import df, gto, lib
from pyscf.df import addons
from pyscf.dft import numint

from . import sparse
from .dfskel import Metric
from .par import nthreads, pmap, psum
from .xc import NVAR, Block, ao_blocks

SPARSE_MB = 1500       # tam üç merkezli tensör bundan büyükse seyrek saklama denenir (MB)
SCF_EPS = 1e-11        # SCF ızgarasında temel fonksiyonu eleme eşiği (|φ|√w)


class FastNumInt(numint.NumInt):
    _store = None

    def release(self):
        self._store = None

    def nr_rks(self, mol, grids, xc_code, dms, relativity=0, hermi=1, max_memory=2000, verbose=None):
        if self._covers(xc_code, dms, hermi, 2):
            n, e, v = self._veff(mol, grids, xc_code, np.asarray(dms)[None])
            return n[0], e, v[0]
        return super().nr_rks(mol, grids, xc_code, dms, relativity, hermi, max_memory, verbose)

    def nr_uks(self, mol, grids, xc_code, dms, relativity=0, hermi=1, max_memory=2000, verbose=None):
        if self._covers(xc_code, dms, hermi, 3) and len(dms) == 2:
            return self._veff(mol, grids, xc_code, np.asarray(dms))
        return super().nr_uks(mol, grids, xc_code, dms, relativity, hermi, max_memory, verbose)

    def _covers(self, xc_code, dms, hermi, ndim):
        if not isinstance(dms, np.ndarray) or dms.ndim != ndim or dms.dtype != np.float64 or hermi != 1:
            return False
        if self._xc_type(xc_code) not in NVAR:
            return False
        return not any(x in str(xc_code).upper() for x in ('CC06', 'CS', 'BR89', 'MK00'))

    def _chunks(self, mol, grids, deriv):
        """Blok listeleri: sığdığı kadarı bellekte kalır, ızgaranın geri kalanı her çağrıda yeniden hesaplanır."""
        if grids.coords is None:
            grids.build(with_non0tab=True)
        st, ng = self._store, grids.weights.size
        if st is not None and st[0] is grids.coords and st[1] is mol and st[2] >= deriv:
            yield st[3]
            if st[4] < ng:
                yield from ao_blocks(mol, grids, deriv, eps=SCF_EPS, start=st[4])
            return
        self._store = None
        left = mol.max_memory - lib.current_memory()[0]
        room = max(0.0, max(min(0.3 * mol.max_memory, 0.5 * left), left - 1200.0)) * 1e6
        keep, used, small, end, full = [], 0, False, 0, False
        for bs in ao_blocks(mol, grids, deriv, eps=SCF_EPS):
            yield bs
            size = sum(b.ao.nbytes for b in bs)
            if full or not bs:
                continue
            if used + size > room and not small:
                # Çift duyarlıkta sığmayan değerler tek duyarlıkta saklanır; çarpımlar yine çift duyarlıktadır
                small, used = True, used // 2
                for b in keep:
                    b.ao = b.ao.astype(np.float32)
            if small:
                size //= 2
                bs = [Block(b.g0, b.g1, b.idx, b.ao.astype(np.float32)) for b in bs]
            full = used + size > room
            if not full:
                keep.extend(bs)
                used += size
                end = bs[-1].g1
        if not full:
            end = ng
        if keep:
            self._store = (grids.coords, mol, deriv, keep, end)

    def _veff(self, mol, grids, xc_code, dms):
        t = self._xc_type(xc_code)
        nv = NVAR[t]
        ns, nao = len(dms), dms.shape[-1]
        nelec, exc, vmat = np.zeros(ns), 0.0, np.zeros((ns, nao, nao))
        dms = [0.5 * (d + d.T) for d in dms]
        for bs in self._chunks(mol, grids, 0 if nv == 1 else 1):
            if not bs:
                continue
            at, n = {}, 0
            for b in bs:                                   # atlanan bloklar olabilir: yoğun dizi
                at[b.g0] = n
                n += b.g1 - b.g0
            rho = np.empty((ns, nv, n))
            w = np.empty(n)

            def dens(b):
                p = slice(at[b.g0], at[b.g0] + b.g1 - b.g0)
                w[p] = grids.weights[b.g0:b.g1]
                ao = b.ao.astype(float, copy=False)
                nl, nc, ng = ao.shape
                for s in range(ns):
                    d = dms[s][b.idx[:, None], b.idx]
                    r = rho[s][:, p]
                    if nv == 5:
                        c = (d @ ao.reshape(nl, -1)).reshape(ao.shape)
                        np.einsum('acg,ag->cg', ao, c[:, 0], out=r[:4])
                        r[4] = 0.5 * np.einsum('acg,acg->g', ao[:, 1:], c[:, 1:])
                    else:
                        c = d @ ao[:, 0]
                        np.einsum('acg,ag->cg', ao[:, :nv], c, out=r)
                    r[1:4] *= 2
            pmap(dens, bs)
            r = rho[:, 0] if nv == 1 else rho
            ex, vx = self.eval_xc_eff(xc_code, r[0] if ns == 1 else r, deriv=1, xctype=t, spin=ns - 1)[:2]
            den = rho[:, 0] * w
            nelec += den.sum(axis=1)
            exc += float(den.sum(axis=0) @ ex)
            wv = np.asarray(vx).reshape(ns, nv, n) * w
            wv[:, 0] *= 0.5                                 # sonda V + Vᵀ alınır
            if nv == 5:
                wv[:, 4] *= 0.25

            def pot(b, acc):
                p = slice(at[b.g0], at[b.g0] + b.g1 - b.g0)
                ao = b.ao.astype(float, copy=False)
                nl, nc, ng = ao.shape
                for s in range(ns):
                    f = wv[s][:, p]
                    a = np.einsum('acg,cg->ag', ao[:, :min(nv, 4)], f[:4])
                    m = ao[:, 0] @ a.T
                    if nv == 5:
                        x = ao[:, 1:].reshape(nl, -1)
                        m += x @ (ao[:, 1:] * f[4]).reshape(nl, -1).T
                    acc[s][b.idx[:, None], b.idx] += m
            for o, a in zip(vmat, psum(pot, bs, lambda: [np.zeros((nao, nao)) for _ in range(ns)])):
                o += a
        return nelec, exc, vmat + vmat.transpose(0, 2, 1)


class FastDF(df.DF):
    _sparse = None                                          # büyük molekülde seyrek tensör (sparse.py)

    def reset(self, mol=None):
        self._sparse = None
        return super().reset(mol)

    def build(self):
        mol = self.mol
        if self._sparse is not None:
            return self
        if self._cderi is not None or isinstance(self._cderi_to_save, str) or mol.cart:
            return super().build()
        self.check_sanity()
        auxmol = self.auxmol = addons.make_auxmol(mol, self.auxbasis)
        nao, naux = mol.nao_nr(), auxmol.nao_nr()
        npair = nao * (nao + 1) // 2
        if auxmol.cart:
            return super().build()
        left, dense = self.max_memory - lib.current_memory()[0], npair * naux * 8 / 1e6
        if dense > min(0.75 * left, SPARSE_MB):
            sp = sparse.SparseCderi(mol, auxmol, Metric(mol, auxmol))
            if dense > 0.75 * left or sp.megabytes() < sparse.WORTH * dense:
                self._sparse = sp.fill(on_disk=sp.megabytes() > 0.75 * left)
                return self
        self._cderi = _three_center(mol, auxmol)
        return self

    def loop(self, blksize=None):
        if self._cderi is None and self._sparse is None:
            self.build()
        return self._sparse.loop(blksize) if self._sparse is not None else super().loop(blksize)

    def get_naoaux(self):
        return self._sparse.naux if self._sparse is not None else super().get_naoaux()

    def get_jk(self, dm, hermi=1, with_j=True, with_k=True, direct_scf_tol=1e-13, omega=None):
        if not omega:
            if self._cderi is None and self._sparse is None:
                self.build()
            tag = _tagged(dm, hermi) if with_k else dm
            if self._sparse is not None and hermi == 1 and not np.iscomplexobj(dm):
                if not with_k and np.ndim(dm) in (2, 3):
                    return self._sparse.jk(tag, with_j, False)
                if getattr(tag, 'mo_coeff', None) is not None:
                    return self._sparse.jk(tag, with_j, with_k)
        return super().get_jk(_tagged(dm, hermi) if with_k else dm, hermi, with_j, with_k, direct_scf_tol, omega)


def _three_center(mol, auxmol):
    """L⁻¹(P|pq), (naux, nao(nao+1)/2)."""
    from pyscf.df.outcore import _guess_shell_ranges
    met = Metric(mol, auxmol)
    naux = met.low.shape[0]
    name = gto.moleintor.ascint3(mol._add_suffix('int3c2e'))
    atm, bas, env = gto.mole.conc_env(mol._atm, mol._bas, mol._env, auxmol._atm, auxmol._bas, auxmol._env)
    loc = gto.moleintor.make_loc(bas, name)
    nao = mol.nao_nr()
    out = np.empty((naux, nao * (nao + 1) // 2))
    opt = gto.moleintor.make_cintopt(atm, bas, env, name)
    p = 0
    for b0, b1, n in _guess_shell_ranges(mol, max(int(3e8 / 8 / auxmol.nao_nr()), nao), 's2ij'):
        v = gto.moleintor.getints3c(name, atm, bas, env, (b0, b1, 0, mol.nbas, mol.nbas, mol.nbas + auxmol.nbas),
                                    1, 's2ij', loc, opt)
        v = v.reshape(n, -1, order='F' if v.flags.f_contiguous else 'C')

        def one(r):
            out[:, p + r[0]:p + r[1]] = met.low @ v[r[0]:r[1]].T
        m = max(64, n // (4 * nthreads()) + 1)
        pmap(one, [(i, min(n, i + m)) for i in range(0, n, m)])
        p += n
    return out


def _tagged(dm, hermi):
    """Orbital etiketi olmayan bakışımlı, artı tanımlı yoğunluğa çarpanlarını ekler (K dolu orbitallerle kurulur)."""
    if getattr(dm, 'mo_coeff', None) is not None or hermi != 1:
        return dm
    d = np.asarray(dm)
    if np.iscomplexobj(d) or d.ndim not in (2, 3) or (d.ndim == 3 and len(d) != 2):
        return dm
    if abs(d - d.swapaxes(-1, -2)).max() > 1e-10:
        return dm
    w, u = np.linalg.eigh(d)
    if w.min() < -1e-10:
        return dm
    return lib.tag_array(d, mo_coeff=u, mo_occ=np.where(w > 1e-13, w, 0.0))


def speed_up(mf):
    """SCF nesnesinin ızgara ve J/K yolunu hızlı sürümle değiştirir (aynı denklemler)."""
    from pyscf.scf import hf
    if isinstance(mf, hf.KohnShamDFT) and type(mf._numint) is numint.NumInt:
        ni = FastNumInt()
        ni.__dict__.update(mf._numint.__dict__)
        mf._numint = ni
    wd = getattr(mf, 'with_df', None)
    if type(wd) is df.DF:
        wd.__class__ = FastDF
    return mf


def prepare(mf):
    """Üç merkezli tensörü ızgara değerlerinden önce kurar: bellek önce ona ayrılsın."""
    wd = getattr(mf, 'with_df', None)
    if isinstance(wd, FastDF) and wd._cderi is None and wd._sparse is None:
        wd.build()
