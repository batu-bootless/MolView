"""Geçici tanı: CI çekirdeğinin işlevlerini yavaş ama saf numpy karşılığıyla karşılaştırır. Kullanım: cekirdek.py <deney>"""
import faulthandler, os, sys, time
faulthandler.enable()
import numpy as np
from pyscf import ao2mo, fci, gto, lib, mcscf, mrpt, scf
from pyscf.fci import cistring, direct_spin0, direct_spin1, fci_slow
what = sys.argv[1]
print('deney', what, 'OMP', os.environ.get('OMP_NUM_THREADS'), 'lib threads', lib.num_threads(), flush=True)
rng = np.random.default_rng(1)
def ham(n):
    h = rng.random((n, n)); h = h + h.T
    e = rng.random((n * (n + 1) // 2,) * 2); e = e + e.T
    return h, e
t = time.time()
if what.startswith('fci'):
    n, ne = int(what[3:].split('x')[0]), int(what[3:].split('x')[1])
    h, e = ham(n)
    na = cistring.num_strings(n, ne // 2)
    c = rng.random((na, na)); c = c + c.T
    li = cistring.gen_linkstr_index(range(n), ne // 2)
    lt = cistring.gen_linkstr_index_trilidx(range(n), ne // 2)
    print('link ok', li.shape, lt.shape, li.dtype, flush=True)
    ab = direct_spin1.absorb_h1e(h, e, n, ne, .5)
    ref = fci_slow.contract_2e(ao2mo.restore(1, ab, n), c, n, ne)
    for nm, f in (('spin1.2e', lambda: direct_spin1.contract_2e(ab, c, n, ne)), ('spin0.2e', lambda: direct_spin0.contract_2e(ab, c, n, ne))):
        for k in range(5):
            print(nm, k, float(abs(f() - ref).max()), flush=True)
    r1 = fci_slow.contract_1e(h, c, n, ne)
    print('spin1.1e', float(abs(direct_spin1.contract_1e(h, c, n, ne) - r1).max()), flush=True)
    print('hdiag', float(abs(direct_spin1.make_hdiag(h, e, n, ne)).max()), flush=True)
    dm1, dm2 = direct_spin1.make_rdm12(c / np.linalg.norm(c), n, ne)
    s1, s2 = fci_slow.make_rdm12(c / np.linalg.norm(c), n, ne)
    print('rdm', float(abs(dm1 - s1).max()), float(abs(dm2 - s2).max()), flush=True)
    for nm, m in (('spin1', direct_spin1), ('spin0', direct_spin0)):
        print(nm, 'kernel', m.kernel(h, e, n, ne, conv_tol=1e-11)[0], flush=True)
    dms = fci.rdm.make_dm1234('FCI4pdm_kern_sf', c, c, n, ne) if n <= 7 else None
    print('dm1234 ok', None if dms is None else dms[3].shape, flush=True)
else:
    m = gto.M(atom='N 0 0 0; N 0 0 1.1', basis='cc-pvdz', verbose=4)
    mf = scf.RHF(m).run(conv_tol=1e-11)
    mc = mcscf.CASSCF(mf, 6, 6)
    mc.run(conv_tol=1e-10, conv_tol_grad=1e-6)
    print('CASSCF', mc.converged, mc.e_tot, flush=True)
    if what == 'nevpt':
        print('NEVPT2', mrpt.NEVPT(mc).kernel(), flush=True)
print('bitti', what, round(time.time() - t, 1), 'sn', flush=True)
