"""Analitik HF/DFT Hessian'ı (yoğunluk uydurmalı, kısıtlı ya da açık kabuk; isteğe bağlı PCM/SMD)."""
import numpy as np

from ..props import ptchg
from . import cphf, dfskel, xc


def _one_electron(mf, cocc, eocc, g):
    """Bir elektronlu ve örtüşme terimleri: (e2, spin başına h1·C (3N, nao, dolu), S¹·C (3N, nao, dolu))."""
    from pyscf.hessian import rhf as rh
    mol = mf.mol
    natm, nao = mol.natm, mol.nao_nr()
    aos = mol.aoslice_by_atom()
    dm = g * sum(c @ c.T for c in cocc)
    dme = g * sum((c * e) @ c.T for c, e in zip(cocc, eocc))
    s1aa, s1ab, s1a = rh.get_ovlp(mol)
    e2 = np.zeros((natm, 3, natm, 3))
    pc, v1 = ptchg.static(mf), 0.0                           # dış nokta yükler ve düzgün alan
    if pc is not None:
        e2, v1 = ptchg.hessian_parts(mol, dm, pc)
    base = getattr(mf, 'undo_solvent', lambda: mf)()
    get = rh.HessianBase.hcore_generator(_Hcore(base), mol)
    for i in range(natm):
        p0, p1 = aos[i, 2:]
        e2[i, :, i] -= 2 * np.einsum('xypq,pq->xy', s1aa[:, :, p0:p1], dme[p0:p1])
        for j in range(i + 1):
            q0, q1 = aos[j, 2:]
            t = np.einsum('xypq,pq->xy', get(i, j), dm) - 2 * np.einsum('xypq,pq->xy', s1ab[:, :, p0:p1, q0:q1], dme[p0:p1, q0:q1])
            e2[i, :, j] += t
            if i != j:
                e2[j, :, i] += t.T
    hc = base.nuc_grad_method().hcore_generator(mol)
    h1 = [np.empty((3 * natm, nao, c.shape[1])) for c in cocc]
    s1 = [np.empty((3 * natm, nao, c.shape[1])) for c in cocc]
    for a in range(natm):
        p0, p1 = aos[a, 2:]
        h = hc(a)
        if pc is not None:
            v = np.zeros_like(h)
            v[:, p0:p1] = v1[:, p0:p1]
            h = h - v - v.transpose(0, 2, 1)
        s = np.zeros((3, nao, nao))
        s[:, p0:p1] += s1a[:, p0:p1]
        s[:, :, p0:p1] += s1a[:, p0:p1].transpose(0, 2, 1)
        for k, c in enumerate(cocc):
            h1[k][3 * a:3 * a + 3] = np.matmul(h, c)
            s1[k][3 * a:3 * a + 3] = np.matmul(s, c)
    return e2, h1, s1


class _Hcore:
    """Kitaplığın çekirdek Hamiltonyeni ikinci türev üreticisine gereken en küçük arabirim."""

    def __init__(self, mf):
        from pyscf.hessian import rhf as rh
        self.base, self.mol = mf, mf.mol
        self.get_hcore = lambda mol=None: rh.get_hcore(mol or mf.mol)


def kernel(mf, grids=None, tol=1e-6, progress=None):
    """(H (natm, natm, 3, 3), mo1): mo1 atom başına (3, nao, dolu) — açık kabukta (α, β) listeleri.

    mf: yakınsamış RHF/UHF/RKS/UKS (yoğunluk uydurmalı). Kapsam dışıysa cphf.Unsupported.
    Dispersiyon burada yoktur (motor ayrıca ekler)."""
    from pyscf.scf import hf
    from pyscf.hessian import rhf as rh
    cphf.check(mf)
    solvent = getattr(mf, 'with_solvent', None)
    if solvent is not None:
        from . import pcm
        pcm.check(solvent)
    say = progress or (lambda *a: None)
    mol = mf.mol
    natm = mol.natm
    cocc, cvir, eocc, evir = cphf.reference(mf)
    g = 2.0 / len(cocc)
    ks = cphf.exchange_terms(mf)

    e2, h1, s1 = _one_electron(mf, cocc, eocc, g)
    say('iskelet', 0.05)
    full = sum(c for c, w in ks if not w)
    for hyb, omega, with_j in [(full, 0.0, True)] + [(c, w, False) for c, w in ks if w]:
        e, h = dfskel.hessian_parts(mol, mf.with_df, cocc, g, hyb, omega, with_j)
        e2 += e
        for a, b in zip(h1, h):
            a += b
    say('iskelet', 0.2)
    if isinstance(mf, hf.KohnShamDFT):
        e, h = xc.hessian_parts(mol, mf._numint, mf.xc, mf.grids, cocc)
        e2 += e
        for a, b in zip(h1, h):
            a += b
    say('iskelet', 0.4)
    op = cphf.Operator(mf, cocc, cvir, grids=grids)
    if solvent is not None:
        dm = g * sum(c @ c.T for c in cocc)
        e, dq = pcm.hessian(solvent, dm)
        e2 += e.transpose(0, 2, 1, 3)
        for a, b in zip(h1, pcm.fock_derivative(solvent, dq, cocc)):
            a += b
        op.pcm = pcm.Response(solvent, cocc, cvir, g)
        say('iskelet', 0.45)

    # dolu–dolu blok: U_ij = −½ S¹_ij
    s1oo = [np.matmul(c.T, s) for c, s in zip(cocc, s1)]
    xoo = [np.matmul(c, -0.5 * s) for c, s in zip(cocc, s1oo)]
    voo = op.apply_ao(xoo)
    b = [np.matmul(cv.T, h - s * e + v) for cv, h, s, e, v in zip(cvir, h1, s1, eocc, voo)]
    evo = [ev[:, None] - eo for ev, eo in zip(evir, eocc)]
    u, _ = cphf.solve(op, evo, b, tol=tol, progress=lambda it, err: say('cphf', 0.45 + 0.5 * min(1.0, it / 10)))
    mo1 = [np.matmul(cv, x) + xo for cv, x, xo in zip(cvir, u, xoo)]
    # Yanıt terimi: H_ab += 2g Σ (h1_a − S¹_a ε)·U_b − g Σ S¹_a,ij ε¹_b,ij
    vfin = op.apply_ao([np.matmul(cv, x) for cv, x in zip(cvir, u)])
    resp = np.zeros((3 * natm, 3 * natm))
    for co, h, s, so, e, m1, v0, v1 in zip(cocc, h1, s1, s1oo, eocc, mo1, voo, vfin):
        n, k = co.shape
        if not k:
            continue
        e1 = np.matmul(co.T, h - s * e + v0 + v1) - 0.5 * so * (e[:, None] - e)
        resp += 2 * g * ((h - s * e).reshape(3 * natm, -1) @ m1.reshape(3 * natm, -1).T)
        resp -= g * (so.reshape(3 * natm, -1) @ e1.reshape(3 * natm, -1).T)
    e2 += resp.reshape(natm, 3, natm, 3)
    h4 = e2.transpose(0, 2, 1, 3)
    h4 = 0.5 * (h4 + h4.transpose(1, 0, 3, 2)) + rh.hess_nuc(mol)
    nm = [[m[3 * a:3 * a + 3] for a in range(natm)] for m in mo1]
    say('cphf', 1.0)
    return h4, (nm[0] if len(nm) == 1 else (nm[0], nm[1]))
