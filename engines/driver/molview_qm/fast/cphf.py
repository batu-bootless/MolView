"""Birleşik pertürbasyonlu SCF denklemleri (CPHF/CPKS): (Δε + v)U = −h¹, dolu–boş bloğunda.

Yanıt işlemcisi J/K'yi MO tabanındaki üç merkezli tensörlerden (dfjk), fonksiyonel çekirdeğini daha
seyrek bir ızgaradan (xc), örtük çözücünün yanıtını yüzey yükü matrisinden (pcm) kurar. Seyrek ızgara
yalnız yanıtta kullanılır; enerji, gradyan ve iskelet türevleri tam ızgaradadır.
"""
import numpy as np

from . import dfjk
from .xc import NVAR, Response


class Unsupported(Exception):
    """Hızlı yolun kapsamı dışında; çağıran kitaplığın yolunu kullanır."""


def reference(mf):
    """(cocc, cvir, e_occ, e_vir) listeleri (kısıtlı: 1, açık kabuk: 2 öğe)."""
    c, occ, e = np.asarray(mf.mo_coeff), np.asarray(mf.mo_occ), np.asarray(mf.mo_energy)
    if c.ndim == 2:
        c, occ, e = c[None], occ[None], e[None]
        if not np.all((occ == 0) | (occ == 2)):
            raise Unsupported('doluluk')
    elif not np.all((occ == 0) | (occ == 1)):
        raise Unsupported('doluluk')
    if np.iscomplexobj(c):
        raise Unsupported('karmaşık orbital')
    return ([ci[:, o > 0] for ci, o in zip(c, occ)], [ci[:, o == 0] for ci, o in zip(c, occ)],
            [ei[o > 0] for ei, o in zip(e, occ)], [ei[o == 0] for ei, o in zip(e, occ)])


def check(mf, x2c=False):
    """Hızlı yol bu hesapta kullanılabilir mi? Değilse Unsupported."""
    from pyscf import df
    from pyscf.scf import hf, rohf, ghf
    if isinstance(mf, (rohf.ROHF, ghf.GHF)):
        raise Unsupported('referans')
    wd = getattr(mf, 'with_df', None)
    from .scf import FastDF
    if type(wd) not in (df.DF, FastDF) or getattr(mf, 'only_dfj', False):
        raise Unsupported('yoğunluk uydurması yok')
    if (getattr(mf, 'with_x2c', None) and not x2c) or mf.mol._pseudo:
        raise Unsupported('göreli ya da yalancı potansiyel')
    if mf.mol.symmetry:
        raise Unsupported('simetri')
    if isinstance(mf, hf.KohnShamDFT) and mf.do_nlc():
        raise Unsupported('yerel olmayan korelasyon')
    if wd._cderi is None and getattr(wd, '_sparse', None) is None:
        wd.build()


def exchange_terms(mf):
    """[(katsayı, omega)]: K = Σ katsayı·K(omega); omega 0 tam, > 0 uzun erimli çekirdek."""
    from pyscf.scf import hf
    if not isinstance(mf, hf.KohnShamDFT):
        return [(1.0, 0.0)]
    ni = mf._numint
    if not ni.is_hybrid_xc(mf.xc):
        return []
    omega, alpha, hyb = ni.rsh_and_hybrid_coeff(mf.xc, spin=mf.mol.spin)
    out = [(float(hyb), 0.0)] if hyb else []
    if omega and alpha != hyb:
        out.append((float(alpha - hyb), float(omega)))
    return out


def response_grid(mf):
    """Yanıt ızgarası: düzey = SCF düzeyi − 2 (en az 1); 90° altı açısal seçim kitaplığın budamasıyla."""
    from pyscf.dft import gen_grid
    g = gen_grid.Grids(mf.mol)
    g.level = max(1, min(mf.grids.level, max(1, mf.grids.level - 2)))
    g.prune = mf.grids.prune
    g.verbose = 0
    g.build(with_non0tab=True)
    return g


class Operator:
    """X (boş×dolu) → v_ai = J − h·K + f_xc (+ çözücü)."""

    def __init__(self, mf, cocc, cvir, vv=True, grids=None, spin_kernel=None):
        from pyscf.scf import hf
        self.mf, self.cocc, self.cvir = mf, cocc, cvir
        self.g = 2.0 / len(cocc)
        self.ks = exchange_terms(mf)
        self.with_df = mf.with_df
        nv = max(c.shape[1] for c in cvir)
        sets = max(1, len({w for _, w in self.ks if w} | {0.0}))
        need = sets * len(cocc) * dfjk.vv_megabytes(self.with_df, nv)
        self.in_mo = bool(self.ks) and need < 0.55 * mf.max_memory
        self.tensors = {}
        for w in sorted({0.0} | {w for _, w in self.ks}):
            use = any(ww == w for _, ww in self.ks) and self.in_mo
            if w and not use:
                continue
            self.tensors[w] = [dfjk.MOTensors(self.with_df, co, cv, w, vv=use) for co, cv in zip(cocc, cvir)]
        self.xc = None
        if isinstance(mf, hf.KohnShamDFT):
            ni = mf._numint
            t = ni._xc_type(mf.xc)
            if t in NVAR:
                if grids is None:
                    grids = response_grid(mf)
                if spin_kernel is None:
                    spin_kernel = 0 if len(cocc) == 1 else 1
                k = ni.cache_xc_kernel(mf.mol, grids, mf.xc, mf.mo_coeff, mf.mo_occ, spin_kernel)[2]
                self.kernel, self.grids, self.xctype = k, grids, t
                self.xc = Response(mf.mol, grids, t, k, cocc, cache_mb=0.25 * mf.max_memory)
            elif t != 'HF':
                raise Unsupported(t)
        self.pcm = None

    def triplet_response(self):
        """Kapalı kabukta üçlü uyarılmanın çekirdeği: ½(f_αα − f_αβ)."""
        if self.xc is None:
            return None
        mf = self.mf
        k = mf._numint.cache_xc_kernel(mf.mol, self.grids, mf.xc, mf.mo_coeff, mf.mo_occ, 1)[2]
        return self.xc.with_kernel(0.5 * (k[0, :, 0] - k[0, :, 1]))

    def coulomb(self, xs):
        return dfjk.coulomb(self.tensors[0.0], xs, self.g)

    def xc_part(self, xs, xc=None):
        ax = [np.matmul(cv, x) for cv, x in zip(self.cvir, xs)]
        return [np.matmul(cv.T, v) for cv, v in zip(self.cvir, (xc or self.xc).apply(ax))]

    def exchange(self, xs, x2=None):
        """Σ h·(K₁[x] + K₂[x2]); x2 None ise x, False ise yalnız K₁."""
        if self.ks and not self.in_mo:
            ax = [np.matmul(cv, x) for cv, x in zip(self.cvir, xs)]
            a2 = x2 if x2 is None or x2 is False else [np.matmul(cv, x) for cv, x in zip(self.cvir, x2)]
            vk = dfjk.jk_ao(self.with_df, self.cocc, ax, self.g, self.ks, a2, with_j=False)[1]
            return [np.matmul(cv.T, k) for cv, k in zip(self.cvir, vk)]
        out = [np.zeros(x.shape) for x in xs]
        for c, w in self.ks:
            for s, x in enumerate(xs):
                if not x.size:
                    continue
                out[s] += c * dfjk.exchange(self.tensors[w][s], x, x2 if x2 is None or x2 is False else x2[s])
        return out

    def apply(self, xs):
        if self.ks and not self.in_mo:
            ax = [np.matmul(cv, x) for cv, x in zip(self.cvir, xs)]
            vj, vk = dfjk.jk_ao(self.with_df, self.cocc, ax, self.g, self.ks)
            out = [np.matmul(cv.T, j - k) for cv, j, k in zip(self.cvir, vj, vk)]
        else:
            out = [np.asarray(v, dtype=float) for v in self.coulomb(xs)]
            if self.ks:
                for o, k in zip(out, self.exchange(xs)):
                    o -= k
        if self.xc is not None:
            for o, v in zip(out, self.xc_part(xs)):
                o += v
        if self.pcm is not None:
            for o, v in zip(out, self.pcm.apply(xs)):
                o += v
        return out

    def apply_ao(self, xs):
        """X (AO×dolu, herhangi bir çarpan) → V·C (AO×dolu); J/K çift duyarlıkta."""
        vj, vk = dfjk.jk_ao(self.with_df, self.cocc, xs, self.g, self.ks)
        out = [j - k for j, k in zip(vj, vk)]
        if self.xc is not None:
            for o, v in zip(out, self.xc.apply(xs)):
                o += v
        if self.pcm is not None:
            for o, v in zip(out, self.pcm.apply_ao(xs)):
                o += v
        return out


def _pack(xs):
    return np.concatenate([x.reshape(x.shape[0], -1) for x in xs], axis=1)


def _unpack(v, shapes):
    out, p = [], 0
    for a, b in shapes:
        out.append(v[:, p:p + a * b].reshape(-1, a, b))
        p += a * b
    return out


def solve(op, evo, rhs, tol=1e-6, max_cycle=40, progress=None):
    """(Δε + v)U = −rhs; rhs ve U spin başına (n, boş, dolu). Bütün sağ taraflar ortak Krylov altuzayında.

    Kalan, Δε ile ölçeklenmiş denklemin kalanıdır; yakınsayan sağ taraflar altuzayı artık büyütmez."""
    shapes = [e.shape for e in evo]
    d = np.concatenate([e.ravel() for e in evo])
    b = -_pack(rhs) / d
    n, dim = b.shape
    vs, avs = np.zeros((0, dim)), np.zeros((0, dim))
    x = np.zeros_like(b)
    r = b.copy()
    scale = np.maximum(np.linalg.norm(b, axis=1), 1e-3)
    best = None
    for it in range(max_cycle):
        res = np.linalg.norm(r, axis=1)
        err = float((res / scale).max()) if n else 0.0
        if progress:
            progress(it, err)
        if err < tol:
            return _unpack(x, shapes), it
        if best is not None and err > 0.7 * best and it > 6 and err < 50 * tol:
            return _unpack(x, shapes), it                 # tek duyarlık tabanı: daha fazla iyileşmiyor
        best = err if best is None else min(best, err)
        new = r[res / scale > 0.3 * tol]
        for _ in range(2):
            new = new - (new @ vs.T) @ vs
        # dik taban: küçük (doğrusal bağımlı) yönler atılır
        nn = np.linalg.norm(new, axis=1)
        new = new[nn > 1e-14] / nn[nn > 1e-14, None]
        w, u = np.linalg.eigh(new @ new.T)
        keep = w > 1e-10 * max(w.max(), 1e-300)
        new = (u[:, keep] / np.sqrt(w[keep])).T @ new
        new = new - (new @ vs.T) @ vs
        new /= np.linalg.norm(new, axis=1)[:, None]
        av = new + _pack(op.apply(_unpack(new, shapes))) / d
        vs, avs = np.vstack([vs, new]), np.vstack([avs, av])
        c = np.linalg.solve(vs @ avs.T, vs @ b.T)
        x = c.T @ vs
        r = b - c.T @ avs
    return _unpack(x, shapes), max_cycle
