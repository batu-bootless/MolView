"""Manyetik yanıt: GIAO Fock türevi, sanal (antisimetrik) ve üçlü (gerçek) uyarı yanıt denklemleri.

GIAO: ∂⟨μ|V|ν⟩/∂B yerel potansiyelde ½[(R_μ − R_ν) × ⟨μ|r V|ν⟩] biçimindedir; bu yüzden fonksiyonel
katkısı için temel fonksiyonlarının ek türevi gerekmez, üç matris yeter. İki elektronlu bölümde
(μν)^B|P) integralleri yoğunluk uydurmasıyla kullanılır.
"""
import numpy as np

from . import cphf, dfjk
from .dfskel import Fit, Metric, _aux_ranges, _env
from .par import nthreads, pmap, psum
from .xc import NVAR, _potential_chunks


def _center_cross(mol, m):
    """½ (R_μ − R_ν) × M_μν."""
    r = mol.atom_coords()[np.concatenate([[mol.bas_atom(b)] * (n1 - n0) for b, (n0, n1) in
                                          enumerate(zip(mol.ao_loc_nr()[:-1], mol.ao_loc_nr()[1:]))]).astype(int)]
    d = (r[:, None] - r[None]).transpose(2, 0, 1)
    return 0.5 * np.stack([d[1] * m[2] - d[2] * m[1], d[2] * m[0] - d[0] * m[2], d[0] * m[1] - d[1] * m[0]])


def vxc_giao(mol, ni, xc, grids, cocc):
    """Spin başına ∂V_xc/∂B'nin sanal bölümü (3, nao, nao)."""
    t = ni._xc_type(xc)
    if t == 'HF':
        return [0.0 for _ in cocc]
    if t not in ('LDA', 'GGA'):
        raise cphf.Unsupported(t)
    ns, nao, nv = len(cocc), mol.nao_nr(), NVAR[t]
    out = np.zeros((ns, 3, nao, nao))
    coords = grids.coords

    def one(it, acc):
        b, _, vw, _ = it
        r = coords[b.g0:b.g1].T
        ao = b.ao
        ix = np.ix_(b.idx, b.idx)
        for s in range(ns):
            w = vw[s]
            for k in range(3):
                a = 0.5 * (w[0] * r[k] + (w[1 + k] if nv > 1 else 0.0)) * ao[:, 0]
                if nv > 1:
                    a += np.einsum('icg,cg->ig', ao[:, 1:4], w[1:4] * r[k])
                acc[0][s, k][ix] += ao[:, 0] @ a.T
    for its in _potential_chunks(mol, ni, xc, grids, t, cocc, 0 if t == 'LDA' else 1, 1):
        out += psum(one, its, lambda: [np.zeros((ns, 3, nao, nao))])[0]
    out += out.transpose(0, 1, 3, 2)
    return [_center_cross(mol, m) for m in out]


def jk_giao(mol, with_df, cocc, g, omega=0.0, with_j=True, with_k=True):
    """(J, [Kσ]): ((μν)^B|λσ) integrallerinin yoğunlukla büzülmesi, yoğunluk uydurmalı; kitaplık işaretiyle."""
    nao = mol.nao_nr()
    vj, vk = np.zeros((3, nao, nao)), [np.zeros((3, nao, nao)) for _ in cocc]
    with _env(with_df, omega):
        fit = Fit(mol, with_df, cocc, g, omega, half=with_k)
        aux = fit.auxmol
        pm = mol + aux
        name = mol._add_suffix('int3c2e_ig1')
        nb = mol.nbas
        for s0, s1, p0, p1 in _aux_ranges(aux, max(16, int(2.4e8 / (24.0 * nao * nao)))):
            v = pm.intor(name, comp=3, aosym='s1', shls_slice=(0, nb, 0, nb, nb + s0, nb + s1))  # (3, μ, ν, P)
            if with_j:
                vj += v @ fit.c[p0:p1]
            if with_k:
                def one(r, acc):
                    a, b = r
                    t = v[:, :, :, a:b]
                    for s, co in enumerate(cocc):
                        if co.shape[1]:
                            h = np.matmul(t.transpose(0, 1, 3, 2), co).reshape(3, nao, -1)              # (3, μ, P·i)
                            acc[s] += np.matmul(h, fit.cmj[s][p0 + a:p0 + b].transpose(0, 2, 1).reshape(-1, nao))
                rs = dfjk._split(p1 - p0, 2 * nthreads())
                for k, x in zip(vk, psum(one, rs, lambda: [np.zeros((3, nao, nao)) for _ in cocc])):
                    k += x
    return -vj, [-g * (k - k.transpose(0, 2, 1)) for k in vk]


def somf_two_electron(mol, cocc, g):
    """Spin–yörünge ortalama alanının iki elektronlu bölümü, J − 3/2 (K − Kᵀ), yoğunluk uydurmalı (3, nao, nao).

    J_μν = Σ (∇μ×∇ν|λσ) D_λσ ,  K_μν = Σ (∇μ×∇λ|σν) D_λσ ,  D = g Σ_s c_s c_sᵀ. Uydurulan yalnız ikinci elektronun
    yoğunluğudur. Çekirdek yakınındaki çarpımlar belirleyici olduğundan yörünge setinden türetilen set kullanılır
    (dört merkezli hesaba göre bağıl sapma ≤ 2·10⁻⁴; evrensel sette 6·10⁻³'e çıkıyor)."""
    from pyscf import df, gto

    from .. import auxset
    aux = df.make_auxmol(mol, {a: auxset._derived(a, gto.charge(a), b) for a, b in mol._basis.items()})  # noqa: SLF001
    metric, nao, nb, pm = Metric(mol, aux), mol.nao_nr(), mol.nbas, mol + aux
    c = np.sqrt(g) * np.concatenate(cocc, axis=1)
    ranges = _aux_ranges(aux, max(16, int(2.4e8 / (24.0 * nao * nao))))
    half = np.empty((aux.nao_nr(), nao, c.shape[1]))

    def cut(name, s0, s1, **k):
        return pm.intor(mol._add_suffix(name), aosym='s1', shls_slice=(0, nb, 0, nb, nb + s0, nb + s1), **k)
    for s0, s1, p0, p1 in ranges:
        v = cut('int3c2e', s0, s1)                                                              # (μ, ν, P)

        def first(r, v=v, p0=p0):
            half[p0 + r[0]:p0 + r[1]] = np.matmul(v[:, :, r[0]:r[1]].transpose(2, 0, 1), c)
        pmap(first, dfjk._split(p1 - p0, 2 * nthreads()))
    fit = metric.back(metric.fwd(half)).reshape(half.shape)                                     # V⁻¹ (P|μi)
    rho = np.einsum('pmi,mi->p', fit, c)
    j, k = np.zeros((3, nao, nao)), np.zeros((3, nao, nao))
    for s0, s1, p0, p1 in ranges:
        v = cut('int3c2e_pvxp1', s0, s1, comp=3)                                                # (3, μ, ν, P)
        j += v @ rho[p0:p1]

        def second(r, acc, v=v, p0=p0):
            h = np.matmul(v[:, :, :, r[0]:r[1]].transpose(0, 1, 3, 2), c).reshape(3, nao, -1)   # (3, μ, P·i)
            acc += np.matmul(h, fit[p0 + r[0]:p0 + r[1]].transpose(0, 2, 1).reshape(-1, nao))
        k += psum(second, dfjk._split(p1 - p0, 2 * nthreads()), lambda: np.zeros((3, nao, nao)))
    return j - 1.5 * (k - k.transpose(0, 2, 1))


def fock_giao(mf):
    """∂F/∂B'nin sanal bölümü, spin başına (3, nao, nao)."""
    from pyscf.scf import hf
    cphf.check(mf)
    mol = mf.mol
    cocc = cphf.reference(mf)[0]
    g = 2.0 / len(cocc)
    h = -.5 * mol.intor('int1e_giao_irjxp', 3) - mol.intor_asymmetric('int1e_ignuc', 3) - mol.intor('int1e_igkin', 3)
    if mol.has_ecp():
        h = h - mol.intor_asymmetric('ECPscalar_ignuc', 3)
    ks = cphf.exchange_terms(mf)
    full = [c for c, w in ks if not w]
    j, k = jk_giao(mol, mf.with_df, cocc, g, with_k=bool(full))
    # kısıtlıda K toplam yoğunluktandır: F = h + J − ½hK
    pre = 1.0 / g
    out = [h + j - (pre * full[0] * x if full else 0.0) for x in k]
    for c, w in ks:
        if w:
            for o, x in zip(out, jk_giao(mol, mf.with_df, cocc, g, w, with_j=False)[1]):
                o -= pre * c * x
    if isinstance(mf, hf.KohnShamDFT):
        for o, v in zip(out, vxc_giao(mol, mf._numint, mf.xc, mf.grids, cocc)):
            o += v
    return out


def magnetic_rhs(op, cocc, cvir, eo, h1, s1=None):
    """Sanal uyarının boş×dolu sağ tarafı ve dolu–dolu bölümü (−½s), spin başına."""
    rhs, oo = [], []
    for s, (co, cv, e) in enumerate(zip(cocc, cvir, eo)):
        h = np.matmul(np.matmul(cv.T, h1[s]), co)
        if s1 is not None:
            sco = np.matmul(s1, co)
            h = h - np.matmul(cv.T, sco) * e
            oo.append(-.5 * np.matmul(co.T, sco))
        else:
            oo.append(np.zeros((len(h), co.shape[1], co.shape[1])))
        rhs.append(h)
    if s1 is not None and op.ks:
        ax = [np.matmul(c, x) for c, x in zip(cocc, oo)]
        vk = dfjk.jk_ao(op.with_df, cocc, ax, op.g, op.ks, [-x for x in ax], with_j=False)[1]
        rhs = [r - np.matmul(cv.T, k) for r, cv, k in zip(rhs, cvir, vk)]
    return rhs, oo


class Responder:
    """Dışarıdan verilen h¹ için birinci mertebe orbitaller (boş×dolu). Üç merkezli tensörler bir kez kurulur."""

    def __init__(self, mf):
        cphf.check(mf)
        self.mf = mf
        self.cocc, self.cvir, self.eo, self.ev = cphf.reference(mf)
        if any(not c.shape[1] for c in self.cocc + self.cvir):
            raise cphf.Unsupported('boş spin kanalı')
        self.op = cphf.Operator(mf, self.cocc, self.cvir)
        self.de = [b[:, None] - a[None] for a, b in zip(self.eo, self.ev)]
        self._triplet = None

    def imaginary(self, h1, s1=None, tol=1e-6):
        """h1: spin başına (n, nao, nao) antisimetrik; s1 (n, nao, nao). → spin başına (n, nmo, dolu), dolu–dolu bölüm −½s."""
        op = self.op
        rhs, oo = magnetic_rhs(op, self.cocc, self.cvir, self.eo, h1, s1)

        class Anti:
            @staticmethod
            def apply(xs):
                return [-k for k in op.exchange(xs, [-x for x in xs])] if op.ks else [np.zeros(x.shape) for x in xs]
        u = cphf.solve(Anti, self.de, rhs, tol)[0]
        return [np.concatenate([a, b], axis=1) for a, b in zip(oo, u)]

    def triplet(self, h1, tol=1e-6):
        """Kapalı kabukta spin bağımlı gerçek uyarı: h1 (n, boş, dolu) → U."""
        op = self.op
        if self._triplet is None:
            self._triplet = (op.triplet_response(),)
        xc = self._triplet[0]

        class Trip:
            @staticmethod
            def apply(xs):
                out = [-k for k in op.exchange(xs)] if op.ks else [np.zeros(x.shape) for x in xs]
                if xc is not None:
                    out = [o + v for o, v in zip(out, op.xc_part(xs, xc))]
                return out
        return cphf.solve(Trip, self.de, [h1], tol)[0][0]


# ---------------------------------------------------------------- J eşleşmeleri
SYM6 = ((0, 0), (0, 1), (0, 2), (1, 1), (1, 2), (2, 2))


def couplings(resp, pairs, spin_dipole=True, fc_only=False):
    """İndirgenmiş eşleşme tensörleri K (au, α⁴ dahil): dict(fc, sd, pso, dso). Ramsey terimleri; nokta çekirdek."""
    from pyscf.data import nist
    mf, mol = resp.mf, resp.mf.mol
    co, cv = resp.cocc[0], resp.cvir[0]
    atoms = sorted({a for p in pairs for a in p})
    pos = {a: k for k, a in enumerate(atoms)}
    n = len(atoms)
    ao = mol.eval_gto('GTOval', mol.atom_coords()[atoms])
    hfc = (8 * np.pi / 3 * .5) * np.einsum('ka,ki->kai', ao @ cv, ao @ co)
    h = [hfc]
    i, j = [pos[p[0]] for p in pairs], [pos[p[1]] for p in pairs]
    a4 = nist.ALPHA ** 4
    eye = np.eye(3)
    if spin_dipole and not fc_only:
        sd = []
        for k, a in enumerate(atoms):
            with mol.with_rinv_origin(mol.atom_coord(a)):
                x = mol.intor('int1e_sa01sp', 12).reshape(3, 4, *[mol.nao_nr()] * 2)[:, :3]
            for p, q in SYM6:
                m = -.5 * (cv.T @ (x[p, q] + x[p, q].T) @ co)
                sd.append(m - hfc[k] if p == q else m)
        h.append(np.asarray(sd))
    u = resp.triplet(np.concatenate(h))
    fc = 4 * a4 * np.einsum('kai,lai->kl', hfc, u[:n])[i, j]
    out = {'fc': fc[:, None, None] * eye}
    if fc_only:
        return out
    if spin_dipole:
        full = np.zeros((2, n, 3, 3, *hfc.shape[1:]))
        for t, (f, s) in zip(full, ((hfc, h[1]), (u[:n], u[n:]))):
            for c, (p, q) in enumerate(SYM6):
                t[:, p, q] = t[:, q, p] = s[c::6]
        ssd = np.einsum('kxwai,lywai->klxy', full[0], full[1], optimize=True)
        cross = np.einsum('kai,lxyai->klxy', hfc, full[1], optimize=True) + np.einsum('kxyai,lai->klxy', full[0], u[:n], optimize=True)
        out['sd'] = 4 * a4 * (ssd + cross)[i, j]
    pso = []
    for a in atoms:
        with mol.with_rinv_origin(mol.atom_coord(a)):
            pso.extend(-mol.intor_asymmetric('int1e_prinvxp', 3))
    pso = np.asarray(pso)
    w = resp.imaginary([pso])[0][:, co.shape[1]:].reshape(n, 3, *hfc.shape[1:])
    hp = np.matmul(np.matmul(cv.T, pso), co).reshape(w.shape)
    out['pso'] = 4 * a4 * np.einsum('kxai,lyai->klxy', hp, w, optimize=True)[i, j]
    out['dso'] = a4 * _dso(mol, mf.make_rdm1(), pairs)
    return out


def _dso(mol, dm, pairs):
    from pyscf.prop.ssc.rhf import dso_integral
    out = []
    for a, b in pairs:
        x = -np.einsum('xyij,ji->xy', dso_integral(mol, mol.atom_coord(a), mol.atom_coord(b)), dm)
        out.append(x - x.trace() * np.eye(3))
    return np.asarray(out)
