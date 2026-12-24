"""HF/DFT gradyanı (yoğunluk uydurmalı, kısıtlı ya da açık kabuk; isteğe bağlı PCM).

J/K ve fonksiyonel terimleri bu paketin çekirdekleriyle, bir elektronlu ve çekirdek terimleri
kitaplığın integralleriyle hesaplanır. Sonuç kitaplığınkiyle aynıdır (ızgara tepkisi iki yanda da yok)."""
import numpy as np

from . import cphf, dfskel, xc


def kernel(mf):
    """dE/dR (atom, 3), Eh/bohr. Kapsam dışıysa cphf.Unsupported."""
    from pyscf.scf import hf
    cphf.check(mf, x2c=True)
    ws = getattr(mf, 'with_solvent', None)
    if ws is not None:
        from . import pcm
        pcm.check(ws)
    base = mf.undo_solvent() if ws is not None else mf
    mol = mf.mol
    cocc, _, eocc, _ = cphf.reference(mf)
    if isinstance(mf, hf.KohnShamDFT) and mf._numint._xc_type(mf.xc) not in (*xc.NVAR, 'HF'):
        raise cphf.Unsupported(mf.xc)
    g = 2.0 / len(cocc)
    dm = g * sum(c @ c.T for c in cocc)
    dme = g * sum((c * e) @ c.T for c, e in zip(cocc, eocc))
    gobj = base.nuc_grad_method()
    hc = gobj.hcore_generator(mol)
    s1 = gobj.get_ovlp(mol)
    de = np.asarray(gobj.grad_nuc(mol), dtype=float).copy()
    for a, (p0, p1) in enumerate(mol.aoslice_by_atom()[:, 2:]):
        de[a] += np.einsum('xij,ij->x', hc(a), dm)
        de[a] -= 2 * np.einsum('xij,ij->x', s1[:, p0:p1], dme[p0:p1])
    ks = cphf.exchange_terms(mf)
    full = sum(c for c, w in ks if not w)
    for hyb, omega, with_j in [(full, 0.0, True)] + [(c, w, False) for c, w in ks if w]:
        de += dfskel.gradient(mol, mf.with_df, cocc, g, hyb, omega, with_j)
    if isinstance(mf, hf.KohnShamDFT) and mf._numint._xc_type(mf.xc) in xc.NVAR:
        de += xc.gradient(mol, mf._numint, mf.xc, mf.grids, cocc)
    if ws is not None:
        de += ws.grad(dm)
    return de
