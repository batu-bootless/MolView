"""Uyarılmış durum denklemlerinin (CIS/TDA, TDHF/TDDFT) hızlı matris–vektör çarpımı.

Kitaplığın Davidson çözücüsü ve son işlemleri aynen kullanılır; yalnız A·X (ve B·X) çarpımı
moleküler orbital tabanındaki tensörlerle (cphf.Operator) kurulur:
    A·X = Δε·X + J[X] − h·K₁[X] + f_xc[X],     B·X = J[X] − h·K₂[X] + f_xc[X]
Üçlü durumda J ve çözücü yanıtı yoktur, çekirdek f_αα − f_αβ'dir. Çekirdek, yanıt ızgarasında
(SCF düzeyi − 2) hesaplanır.
"""
import types

import numpy as np

from . import cphf, pcm


def _solvent(td):
    ws = getattr(td, 'with_solvent', None)
    if ws is None:
        return None
    if ws.equilibrium_solvation:
        ws = td._scf.with_solvent
    pcm.check(ws)
    if not ws._intermediates:
        ws.build()
    return ws


class Kernel:
    """Bir referans için tekli ve üçlü yanıt çarpımları; üç merkezli tensörler ikisinde ortaktır."""

    def __init__(self, mf, grids=None):
        cphf.check(mf)
        self.mf = mf
        self.cocc, self.cvir, eo, ev = cphf.reference(mf)
        if any(not c.shape[1] for c in self.cocc + self.cvir):
            raise cphf.Unsupported('boş spin kanalı')
        self.op = cphf.Operator(mf, self.cocc, self.cvir, grids=grids)
        self.xc = {'singlet': self.op.xc}
        self.de = np.concatenate([(b[None] - a[:, None]).ravel() for a, b in zip(eo, ev)])      # (dolu, boş)
        self.shapes = [(c.shape[1], v.shape[1]) for c, v in zip(self.cocc, self.cvir)]

    def unpack(self, z):
        """(n, Σ dolu·boş) → spin başına (n, boş, dolu)."""
        out, p = [], 0
        for o, v in self.shapes:
            out.append(z[:, p:p + o * v].reshape(-1, o, v).transpose(0, 2, 1))
            p += o * v
        return out

    def pack(self, xs):
        return np.concatenate([x.transpose(0, 2, 1).reshape(len(x), -1) for x in xs], axis=1)

    def local(self, zs, spin, ws):
        """J + f_xc + çözücü: bakışımlı yoğunluk ρ¹ = g(S Cᵀ + C Sᵀ), S = zs."""
        ss = self.unpack(zs)
        op = self.op
        if spin == 'triplet':
            out = [np.zeros(s.shape) for s in ss]
            if 'triplet' not in self.xc:
                self.xc['triplet'] = op.triplet_response()
        else:
            out = [np.asarray(v, dtype=float) for v in cphf.dfjk.coulomb(op.tensors[0.0], ss, op.g)]
        if self.xc[spin] is not None:
            for o, v in zip(out, op.xc_part(ss, self.xc[spin])):
                o += v
        if ws is not None and spin != 'triplet':
            for o, v in zip(out, pcm.Response(ws, self.cocc, self.cvir, op.g).apply(ss)):
                o += v
        return self.pack(out)

    def exchange(self, x, y):
        """h·(K₁[x] + K₂[y])."""
        if not self.op.ks:
            return 0.0
        return self.pack(self.op.exchange(self.unpack(x), False if y is None else self.unpack(y)))

    def tda(self, spin='singlet', ws=None):
        def vind(zs):
            zs = np.asarray(zs).reshape(-1, self.de.size)
            return zs * self.de + self.local(0.5 * zs, spin, ws) - self.exchange(zs, None)
        return vind, self.de.copy()

    def tdhf(self, spin='singlet', ws=None):
        def vind(xys):
            xys = np.asarray(xys).reshape(-1, 2, self.de.size)
            x, y = xys[:, 0], xys[:, 1]
            loc = self.local(0.5 * (x + y), spin, ws)
            n = len(x)
            top = bot = 0.0
            if self.op.ks:
                k = self.exchange(np.concatenate([x, y]), np.concatenate([y, x]))
                top, bot = k[:n], k[n:]
            return np.concatenate([x * self.de + loc - top, -(y * self.de + loc - bot)], axis=1)
        return vind, np.concatenate([self.de, -self.de])

    def casida(self, spin='singlet', ws=None):
        d = np.sqrt(self.de)

        def vind(zs):
            zs = np.asarray(zs).reshape(-1, self.de.size)
            return (self.local(zs * d, spin, ws) + zs * self.de * d) * d
        return vind, self.de ** 2


def speed_up(td, kernel=None):
    """td.gen_vind yerine hızlı çarpımı koyar; kapsam dışıysa cphf.Unsupported. → Kernel (yeniden kullanılabilir)"""
    from pyscf.tdscf import rks, uks, rhf, uhf
    if td.frozen is not None or td.wfnsym is not None:
        raise cphf.Unsupported('donmuş orbital ya da simetri')
    ws = _solvent(td)
    k = kernel if kernel is not None else Kernel(td._scf)
    if len(k.cocc) == 1 and (k.de <= 0).any():
        raise cphf.Unsupported('orbital sırası')
    spin = 'triplet' if getattr(td, 'singlet', True) is False else 'singlet'
    if isinstance(td, (rks.CasidaTDDFT, uks.CasidaTDDFT)):
        if (k.de <= 0).any():
            raise cphf.Unsupported('orbital sırası')
        make = k.casida
    elif isinstance(td, (rhf.TDHF, uhf.TDHF)):
        make = k.tdhf
    else:
        make = k.tda
    td.gen_vind = types.MethodType(lambda self, mf=None: make(spin, ws), td)
    return k
