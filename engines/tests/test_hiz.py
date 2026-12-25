"""Hızlı çekirdekler (molview_qm/fast): her biri kitaplığın kendi yoluyla, tam köşegenleştirmeyle ya da
sayısal türevle karşılaştırılır. Yanıt ızgarası farkını ayırmak için çekirdekler tam ızgarayla da sınanır.
Örtük çözücünün ikinci türevi yalnız sayısal türevle karşılaştırılır (molview_qm/isolation.py)."""
import os
import sys
import tempfile
import unittest

os.environ.setdefault('OMP_NUM_THREADS', '2')
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import numpy as np  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver'))

from molview_qm import progress, xcfix  # noqa: E402
from molview_qm.engines import make  # noqa: E402
from molview_qm.fast import cphf, eig, grad, hess, pcm, resp, ris, scf as fscf, td as ftd, tdgrad  # noqa: E402
from molview_qm.geom import Molecule  # noqa: E402
from molview_qm.job import Context  # noqa: E402
from molview_qm.level import normalize  # noqa: E402
from molview_qm.units import HARTREE_EV  # noqa: E402

progress._mute = True
xcfix.install()
WATER = 'O 0 0 .1173; H 0 .7572 -.4692; H 0 -.7572 -.4692'
CH2O = 'C 0 0 -.5296; O 0 0 .6743; H 0 .9377 -1.1155; H .05 -.9377 -1.1155'
WB = 'hyb_gga_xc_wb97x_d'


def reference(xc, atoms=WATER, basis='def2-svp', spin=0, charge=None, solvent=None, geom=None, fast=True, tol=1e-11):
    from pyscf import dft, gto, scf
    m = gto.M(atom=atoms, basis=basis, spin=spin, charge=(1 if spin else 0) if charge is None else charge, verbose=0)
    if geom is not None:
        m = m.set_geom_(geom, unit='Bohr', inplace=False)
    if xc == 'hf':
        mf = scf.UHF(m) if spin else scf.RHF(m)
    else:
        mf = dft.UKS(m, xc=xc) if spin else dft.RKS(m, xc=xc)
    mf = mf.density_fit()
    if fast:
        fscf.speed_up(mf)
    if solvent:
        mf = mf.PCM()
        mf.with_solvent.method, mf.with_solvent.eps = solvent, 78.36
        pcm.speed_up(mf.with_solvent)
    mf.conv_tol, mf.conv_tol_grad = tol, 1e-8
    mf.kernel()
    return mf


def engine(level, atoms=WATER, solvent=None, mem=4000):
    a = [q.split() for q in atoms.split(';')]
    mol = Molecule([q[0] for q in a], [[float(v) for v in q[1:]] for q in a])
    ctx = Context(tempfile.mkdtemp(prefix='hiz-'), {'resources': {'threads': int(os.environ['OMP_NUM_THREADS']), 'memMB': mem}})
    return make(ctx, normalize(level), mol, solvent, {})


def close(a, b):
    return float(np.abs(np.asarray(a) - np.asarray(b)).max())


class Scf(unittest.TestCase):
    def test_energy_and_gradient_match_library(self):
        for xc, spin in (('b3lyp', 0), ('camb3lyp', 0), ('pbe', 1), ('r2scan', 1), (WB, 0), ('hf', 1), ('svwn', 0)):
            with self.subTest(xc=xc, spin=spin):
                a, b = reference(xc, spin=spin), reference(xc, spin=spin, fast=False)
                self.assertAlmostEqual(a.e_tot, b.e_tot, delta=2e-8)
                self.assertLess(close(grad.kernel(a), b.nuc_grad_method().kernel()), 3e-6)


class Hessian(unittest.TestCase):
    def test_gas_phase_matches_library(self):
        for xc, spin in (('b3lyp', 0), ('pbe0', 1), ('camb3lyp', 0)):
            with self.subTest(xc=xc):
                mf = reference(xc, spin=spin)
                ref = mf.Hessian().kernel()
                self.assertLess(close(hess.kernel(mf, mf.grids)[0], ref), 1e-5)
                self.assertLess(close(hess.kernel(mf)[0], ref), 1.5e-4)          # seyrek yanıt ızgarası

    def test_solvent_matches_numerical_derivative(self):
        for xc, method, spin in (('hf', 'IEF-PCM', 0), ('hf', 'C-PCM', 1)):
            with self.subTest(method=method):
                mf = reference(xc, spin=spin, solvent=method)
                h = hess.kernel(mf)[0]
                x0, d = mf.mol.atom_coords(), 1e-3
                for a, c in ((0, 2), (1, 1)):
                    g = []
                    for s in (1, -1):
                        x = x0.copy()
                        x[a, c] += s * d
                        g.append(grad.kernel(reference(xc, spin=spin, solvent=method, geom=x)))
                    self.assertLess(close((g[0] - g[1]) / (2 * d), h[a, :, c]), 2e-6)


class LargeMolecules(unittest.TestCase):
    """Seyrek üç merkezli tensör ve ona bağlı J/K, gradyan; bellekte ya da geçici dosyada tam tensörle aynı."""

    def test_sparse_tensor_matches_dense(self):
        from unittest import mock

        from molview_qm.fast import scf as fast_scf, sparse
        geom = [(s, (x + 4.5 * k, y, z)) for k in range(3) for s, (x, y, z) in
                (('O', (0.0, 0.0, 0.0)), ('H', (0.0, 0.76, 0.59)), ('H', (0.1, -0.75, 0.6)))]
        from pyscf import dft, gto
        for spin, xc in ((0, 'b3lyp'), (2, 'camb3lyp')):
            mol = gto.M(atom=geom, basis='def2-svp', spin=spin, verbose=0)
            out = []
            for big, disk in ((1e9, False), (0, False), (0, True)):
                fill = sparse.SparseCderi.fill
                with mock.patch.object(fast_scf, 'SPARSE_MB', big), mock.patch.object(sparse, 'WORTH', 99), \
                        mock.patch.object(sparse.SparseCderi, 'fill', lambda t, on_disk=False, d=disk, f=fill: f(t, d)):
                    mf = (dft.UKS if spin else dft.RKS)(mol, xc=xc).density_fit(auxbasis='def2-universal-jkfit')
                    mf.conv_tol, mf.grids.level = 1e-11, 0
                    fast_scf.speed_up(mf)
                    fast_scf.prepare(mf)
                    if out:
                        mf.kernel(dm0=out[0][2])
                    else:
                        mf.kernel()
                    self.assertEqual(mf.with_df._sparse is not None, big == 0)
                    out.append((mf.e_tot, grad.kernel(mf), mf.make_rdm1()))
            for e, g, _ in out[1:]:
                self.assertLess(abs(e - out[0][0]), 2e-8)
                self.assertLess(close(g, out[0][1]), 5e-7)

    def test_hessian_with_small_memory(self):
        """Dar bellekte ara diziler tek duyarlığa ya da dosyaya geçer; sonuç değişmez."""
        from unittest import mock

        from molview_qm.fast import dfskel
        mf = reference('b3lyp')
        h = hess.kernel(mf)[0]

        class Tight(dfskel.Room):
            def __init__(self, *a):
                super().__init__(*a)
                self.dtype, self.disk = np.float32, True
        with mock.patch.object(dfskel, 'Room', Tight):
            self.assertLess(close(hess.kernel(mf)[0], h), 2e-6)


class ExcitedStates(unittest.TestCase):
    def matrices(self, mf, spin='singlet'):
        """Kitaplığın çarpımıyla kurulan tam matrisler (birim vektörler üzerinde)."""
        from pyscf.scf import hf
        from pyscf.tdscf import rhf, rks, uhf, uks
        dft, u = isinstance(mf, hf.KohnShamDFT), np.ndim(mf.mo_occ) == 2
        mod = (uks if dft else uhf) if u else (rks if dft else rhf)
        out = {}
        for kind, cls in (('tda', mod.TDA), ('tddft', mod.TDDFT if dft else mod.TDHF)):
            td = cls(mf)
            td.verbose, td.singlet = 0, spin == 'singlet'
            v, d = td.gen_vind(mf)
            m = np.asarray(v(np.eye(d.size)))
            w = np.sort(np.linalg.eigvals(m).real)
            out[kind] = w[w > 1e-3]
        return out

    def test_all_roots_found_against_full_diagonalisation(self):
        # Açık kabuk HF örneğinde kitaplığın yinelemeli çözücüsü 4. kökü atlıyor; tam köşegenleştirme ölçüttür
        for xc, spin, kinds in (('hf', 1, ('singlet',)), ('hf', 0, ('singlet', 'triplet')), ('b3lyp', 0, ('singlet', 'triplet')),
                                ('pbe', 1, ('singlet',))):
            mf = reference(xc, spin=spin, basis='6-31g')
            k = ftd.Kernel(mf, grids=getattr(mf, 'grids', None))
            md = ris.model(k)
            for s in kinds:
                with self.subTest(xc=xc, spin=spin, durum=s):
                    ref = self.matrices(mf, s)
                    conv, e, _ = eig.solve_tda(k, md, s, None, 6, 1e-5)
                    self.assertTrue(conv.all())
                    self.assertLess(close(e, ref['tda'][:6]) * HARTREE_EV, 2e-5)
                    conv, e, x, y = eig.solve_paired(k, md, s, None, 6, 1e-5)
                    self.assertTrue(conv.all())
                    self.assertLess(close(e, ref['tddft'][:6]) * HARTREE_EV, 2e-5)
                    np.testing.assert_allclose((x ** 2).sum(1) - (y ** 2).sum(1), 1.0, atol=1e-8)

    def test_solvent_strengths_and_response_grid(self):
        from molview_qm.tasks.td import _td_object
        mf = reference('b3lyp', solvent='IEF-PCM')
        for kind in ('tda', 'tddft'):
            r = []
            for fast in (False, True):
                td = _td_object(mf, 'dft', kind, True, 5, noneq=True)
                td.verbose = 0
                if fast:
                    ftd.speed_up(td)
                td.kernel()
                r.append((td.e, td.oscillator_strength()))
            self.assertLess(close(r[0][0], r[1][0]) * HARTREE_EV, 5e-4)
            self.assertLess(close(r[0][1], r[1][1]), 2e-4)

    def test_unstable_reference_falls_back(self):
        # Gerilmiş H₂: A+B üçlüde artı tanımlı değil; çözücü bunu fark edip genel yola bırakır
        mf = reference('hf', atoms='H 0 0 0; H 0 0 2.5')
        k = ftd.Kernel(mf)
        with self.assertRaises(eig.Unstable):
            eig.solve_paired(k, ris.model(k), 'triplet', None, 2, 1e-5)

    def test_gradient_matches_numerical_derivative(self):
        from molview_qm.tasks.td import _td_object

        def run(xc, kind, x=None):
            mf = reference(xc, atoms=CH2O, geom=x)
            td = _td_object(mf, 'hf' if xc == 'hf' else 'dft', kind, True, 3, noneq=False)
            k = ftd.speed_up(td)
            td.conv_tol = 2e-6
            td.kernel()
            return mf, td, k
        for xc, kind in (('hf', 'tddft'), ('camb3lyp', 'tda'), ('pbe', 'tddft')):
            with self.subTest(xc=xc, kind=kind):
                mf, td, k = run(xc, kind)
                g = tdgrad.kernel(td, 1, k)
                self.assertLess(np.abs(g.sum(0)).max(), 1e-4)                      # öteleme değişmezliği (ızgara)
                x0, d, e = mf.mol.atom_coords(), 2e-3, []
                for s in (1, -1):
                    x = x0.copy()
                    x[0, 2] += s * d
                    m2, t2, _ = run(xc, kind, x)
                    e.append(m2.e_tot + t2.e[0])
                self.assertAlmostEqual((e[0] - e[1]) / (2 * d), g[0, 2], delta=5e-5)


class Magnetic(unittest.TestCase):
    def test_shielding_and_couplings_match_library(self):
        from molview_qm.props.magnetic import Magnetic as Mag
        for xc, spin in (('b3lyp', 0), ('hf', 0), ('pbe0', 1)):
            with self.subTest(xc=xc):
                mf = reference(xc, spin=spin)
                fast, slow = Mag(mf), Mag(mf)
                slow._fast = (None,)                                              # kitaplığın yolu
                self.assertIsNotNone(fast._responder())
                pts = mf.mol.atom_coords()
                a, b = [np.einsum('kii->k', m.shielding(pts)[0]) / 3 for m in (fast, slow)]
                self.assertLess(close(a, b), 0.06)                               # ppm; GIAO J/K yoğunluk uydurmalı
                if spin:
                    continue
                ja, jb = fast.couplings([(0, 1), (1, 2)]), slow.couplings([(0, 1), (1, 2)])
                for k in jb:
                    ta, tb = np.einsum('kii->k', ja[k]), np.einsum('kii->k', jb[k])
                    self.assertLess(close(ta, tb), 2e-3 * np.abs(tb).max() + 1e-9, k)


class SpinOrbitMeanField(unittest.TestCase):
    def test_two_electron_part_matches_four_centre_integrals(self):
        from pyscf import gto, scf
        from pyscf.prop.gtensor import uhf as lib_g

        from molview_qm.fast import mag
        for atoms, spin in ((CH2O, 0), ('N 0 0 0; O 0 0 1.2; O 1.1 0 -.5', 1)):
            m = gto.M(atom=atoms, basis='cc-pvdz', spin=spin, verbose=0)
            mf = (scf.UHF if spin else scf.RHF)(m).density_fit().run()
            c, o = (mf.mo_coeff, mf.mo_occ) if spin else ([mf.mo_coeff], [mf.mo_occ])
            d = np.asarray(mf.make_rdm1()) if spin else np.asarray([mf.make_rdm1() / 2] * 2)
            j, k = lib_g.get_jk(m, d)
            k = k.sum(0)
            ref = j.sum(0) - .75 * (k - k.transpose(0, 2, 1))
            v = mag.somf_two_electron(m, [x[:, y > 0] for x, y in zip(c, o)], 1.0 if spin else 2.0)
            self.assertLess(close(ref, v) / np.abs(ref).max(), 5e-4)
            mo = [np.einsum('pi,xpq,qj->xij', c[0][:, 3:], x, c[0][:, 3:]) for x in (ref - v, ref)]       # çekirdek dışı orbitaller
            self.assertLess(np.abs(mo[0]).max(), 1e-3 * np.abs(mo[1]).max())


class AuxiliarySet(unittest.TestCase):
    def test_derived_set_for_relativistic_and_heavy_all_electron(self):
        """Göreli hesapta yardımcı set yörünge setinden türetilir; enerji tam integrallerle 0,1 mEh içinde aynıdır."""
        from pyscf import dft, gto
        atoms = 'Br 0 0 0; H 0 0 1.414'
        e = engine({'method': 'dft', 'xc': 'pbe0', 'basis': 'x2c-svpall', 'disp': 'none', 'rel': 'x2c', 'scf': {'conv': 'tight'}}, atoms)
        v = e.energy_gradient(e.mol.coords, need_grad=False)[0]
        mf = dft.RKS(gto.M(atom=atoms, basis='x2c-svpall', verbose=0), xc='pbe0').sfx2c1e()
        mf.grids.level = 5
        self.assertAlmostEqual(v, mf.run(conv_tol=1e-10).e_tot, delta=2e-4)


class Response(unittest.TestCase):
    def test_polarizability_matches_library(self):
        from pyscf.prop.polarizability import rhf as lib_r, uhf as lib_u
        for xc, spin, solvent in (('b3lyp', 0, None), ('hf', 1, None), ('pbe', 0, 'IEF-PCM')):
            with self.subTest(xc=xc):
                mf = reference(xc, spin=spin, solvent=solvent)
                p = (lib_u if spin else lib_r).Polarizability(mf)
                p.verbose, p.max_cycle_cphf, p.conv_tol = 0, 100, 1e-10
                a = resp.polarizability(mf, (0.0, 0.05))
                self.assertLess(close(a[0], p.polarizability()), 5e-4)
                self.assertLess(close(a[1], p.polarizability_with_freq(freq=0.05)), 1e-3)

    def test_stability_verdicts(self):
        stable = reference('b3lyp')
        self.assertTrue(resp.internal_stability(stable)[0])
        self.assertTrue(resp.restricted_to_unrestricted(stable)[0])
        # Gerilmiş H₂: kısıtlı çözüm kırık simetriye kararsız; izlenen yön enerjiyi düşürür
        for xc in ('hf', 'b3lyp'):
            with self.subTest(xc=xc):
                mf = reference(xc, atoms='H 0 0 0; H 0 0 2.5')
                ok, mo, e = resp.restricted_to_unrestricted(mf)
                self.assertFalse(ok)
                self.assertLess(e, 0)
                u = (mf.to_uks() if xc != 'hf' else mf.to_uhf()).newton()          # DIIS eyer noktasına dönebilir
                u.kernel(mo, u.mo_occ)
                self.assertLess(u.e_tot, mf.e_tot - 1e-3)

    def test_raman_field_derivative_matches_mode_displacement(self):
        from molview_qm.props import raman
        from molview_qm.props.vib import harmonic
        atoms = [a.split() for a in CH2O.split(';')]
        mol = Molecule([a[0] for a in atoms], [[float(v) for v in a[1:]] for a in atoms], charge=0, mult=1)
        ctx = Context(tempfile.mkdtemp(prefix='mvqm-'), {'resources': {'threads': 2, 'memMB': 2000}})
        e = make(ctx, normalize({'method': 'dft', 'xc': 'pbe', 'basis': 'sto-3g', 'df': True, 'scf': {'conv': 'verytight'}}), mol, None, {})
        e.energy_gradient(mol.coords, need_grad=False)
        vib = harmonic(mol.coords, e.hessian()[0], [12.0, 15.99491462, 1.00782503, 1.00782503])
        a = raman.activities_by_mode(e, mol.coords, vib)[0]
        e.energy_gradient(mol.coords, need_grad=False)
        keep, raman.MIN_MODES = raman.MIN_MODES, 0
        try:
            b = raman.activities(e, mol.coords, vib)[0]
        finally:
            raman.MIN_MODES = keep
        a, b = [np.array([v for v in x if v is not None], dtype=float) for x in (a, b)]
        self.assertLess(close(a, b), 0.02 * a.max())


class Scope(unittest.TestCase):
    def test_out_of_scope_is_refused(self):
        from pyscf import dft, gto, scf
        m = gto.M(atom=WATER, basis='sto-3g', verbose=0)
        for mf in (scf.RHF(m), dft.RKS(m, xc='wb97x-v').density_fit(), scf.RHF(m).x2c().density_fit()):
            with self.assertRaises(cphf.Unsupported):
                cphf.check(mf)

    def test_minimal_auxiliary_radii(self):
        # n*²/Z_etkin (Slater): H 0,529, C 0,651, O 0,465, Cl 0,781 Å
        for z, r in ((1, 0.5292), (6, 0.6513), (8, 0.4652), (17, 0.7808)):
            self.assertAlmostEqual(ris.slater_radius(z) * 0.529177, r, places=3)


class CoupledCluster(unittest.TestCase):
    def test_energies_match_library(self):
        """Aynı yardımcı temelle kitaplığın CCSD ve (T) enerjisi."""
        from pyscf import cc, df, gto, scf
        from molview_qm.fast import cc as fcc
        for atoms, frozen in ((WATER, 1), (CH2O, 2)):
            with self.subTest(atoms=atoms[:2]):
                m = gto.M(atom=atoms, basis='cc-pvdz', verbose=0)
                mf = scf.RHF(m).density_fit(auxbasis=df.make_auxbasis(m, mp2fit=True)).run(conv_tol=1e-11)
                c = cc.CCSD(mf, frozen=frozen).set(conv_tol=1e-9, conv_tol_normt=1e-7, verbose=0)
                er = c.ao2mo()
                c.kernel(eris=er)
                ints = fcc.Integrals(mf.with_df, mf.mo_coeff[:, frozen:], mf.mo_energy[frozen:], m.nelectron // 2 - frozen)
                o = fcc.RCCSD(ints, 2000)
                o.kernel()
                self.assertTrue(o.converged)
                self.assertAlmostEqual(o.emp2, c.emp2, delta=1e-7)
                self.assertAlmostEqual(o.e_corr, c.e_corr, delta=5e-7)
                self.assertLess(close(o.t1, c.t1), 2e-5)
                et = c.ccsd_t(eris=er)
                self.assertAlmostEqual(fcc.triples(ints, o.t1, o.t2, 2000), et, delta=1e-7)
                self.assertAlmostEqual(fcc.triples(ints, o.t1, o.t2, 1), et, delta=1e-7)                 # dilimler tek tek (az bellek)
                o.ladder, o.mem_mb = fcc.Ladder(ints, 0), 0                                              # integraller saklanmadan
                r1, r2 = o.residual(o.t1, o.t2)
                self.assertLess(max(np.abs(r1).max(), np.abs(r2).max()), 1e-4)

    def test_engine_uses_near_exact_integrals(self):
        """Motorun hızlı yolu: tam integralli CCSD(T)'den farkı molekül başına 0,05 mEh'nin altında."""
        from pyscf import cc, gto, scf
        from molview_qm.fast import cc as fcc
        self.assertEqual(fcc.auxiliary('aug-cc-pVDZ', ['H', 'O'])[1], 'aug-cc-pvtz-ri')
        self.assertEqual(fcc.auxiliary('def2-tzvp', ['Fe'])[1], 'def2-qzvpp-ri')
        self.assertIsNone(fcc.auxiliary('cc-pvqz', ['H']))
        m = gto.M(atom=CH2O, basis='cc-pvtz', verbose=0)
        c = cc.CCSD(scf.RHF(m).run(conv_tol=1e-10), frozen=2).set(conv_tol=1e-8, verbose=0).run()
        e = engine({'method': 'ccsd(t)', 'basis': 'cc-pvtz'}, CH2O)
        t = e.energy_gradient(e.mol.coords, need_grad=False)[0]
        self.assertEqual((e.corr['integrals'], e.corr['auxbasis']), ('df', 'cc-pvqz-ri'))
        self.assertAlmostEqual(t, c.e_tot + c.ccsd_t(), delta=5e-5)

    def test_active_space_orbital_step(self):
        """CASSCF'in orbital tabanındaki integralleri ve küçük adım J/K'sı kitaplıkla aynı."""
        from pyscf import gto, mcscf, scf
        from molview_qm.fast import cas
        m = gto.M(atom=CH2O, basis='def2-svp', verbose=0)
        mf = scf.RHF(m).density_fit().run(conv_tol=1e-10)
        a, b = mcscf.CASSCF(mf, 4, 4), mcscf.CASSCF(mf, 4, 4)
        self.assertTrue(cas.speed_up(b, 4000))
        self.assertFalse(cas.speed_up(mcscf.CASSCF(mf, 4, 4), 1))
        x, y = a.ao2mo(mf.mo_coeff), b.ao2mo(mf.mo_coeff)
        for k in ('ppaa', 'papa', 'vhf_c', 'j_pc', 'k_pc'):
            self.assertLess(close(getattr(x, k)[:], getattr(y, k)), 1e-10)
        rng = np.random.default_rng(1)
        k, d = rng.normal(size=(m.nao, m.nao)), rng.normal(size=(4, 4))
        k, d = k - k.T, d + d.T
        for p, q in zip(a.update_jk_in_ah(mf.mo_coeff, k, d, x), b.update_jk_in_ah(mf.mo_coeff, k, d, y)):
            self.assertLess(close(p, q), 1e-10)
        dm = rng.normal(size=(2, m.nao, m.nao))
        dm = dm + dm.transpose(0, 2, 1)
        for p, q in zip(a.get_jk(m, dm), b.get_jk(m, dm)):
            self.assertLess(close(p, q), 1e-9)
        self.assertAlmostEqual(a.kernel()[0], b.kernel()[0], delta=1e-7)


class Geometry(unittest.TestCase):
    """Yapı aramaları: daha az adım, aynı durağan nokta."""

    def test_same_geometry_is_not_solved_twice(self):
        e = engine({'method': 'dft', 'xc': 'pbe', 'basis': 'sto-3g'})
        n = []
        run = e._run_scf
        e._run_scf = lambda x: n.append(1) or run(x)
        x = np.array(e.mol.coords, dtype=float)
        a = e.energy_gradient(x, need_grad=False)[0]
        b, g = e.energy_gradient(x, need_grad=True)
        self.assertEqual((len(n), a), (1, b))
        x[1, 1] += 0.05                                   # dizi yerinde değişirse yeni geometridir
        c, h = e.energy_gradient(x, need_grad=True)
        self.assertEqual(len(n), 2)
        self.assertGreater(abs(c - b), 1e-5)
        self.assertGreater(close(g, h), 1e-4)

    def test_cheap_start_reaches_the_same_minimum(self):
        from molview_qm import optimizer
        bad = 'C 0 0 -.60; O 0 0 .80; H 0 1.05 -1.10; H .05 -.95 -1.25'
        out = []
        for smart in (True, False):
            e = engine({'method': 'hf', 'basis': 'sto-3g'}, bad)
            run = optimizer.run_smart if smart else optimizer.run_internal
            ok, x, n, en = run(e, e.ctx, e.mol, 'tight', 60, emit=False)
            self.assertTrue(ok)
            out.append((en[-1], n))
        self.assertAlmostEqual(out[0][0], out[1][0], delta=1e-6)
        self.assertLessEqual(out[0][1], out[1][1])

    def test_pool_matches_serial_hessian(self):
        from molview_qm import pool
        from molview_qm.props import hessian
        out, seen, saved, fan = [], [], (pool.MIN_GAIN_S, pool.size), pool.Pool.map
        try:
            pool.MIN_GAIN_S = 0
            pool.Pool.map = lambda self, *a, **k: seen.append(len(self.workers)) or fan(self, *a, **k)
            for n in (2, 1):
                pool.size = lambda *a, n=n, **k: n
                e = engine({'method': 'dft', 'xc': 'pbe', 'basis': 'sto-3g', 'scf': {'conv': 'tight'}})
                out.append(hessian.numeric(e, e.mol.coords, dipole=True))
        finally:
            (pool.MIN_GAIN_S, pool.size), pool.Pool.map = saved, fan
        self.assertEqual(seen, [2])
        self.assertLess(close(out[0][0], out[1][0]), 1e-4)
        self.assertLess(close(out[0][1], out[1][1]), 1e-3)

    def test_pool_reports_item_errors(self):
        from molview_qm import pool
        from molview_qm.errors import QMError
        e = engine({'method': 'hf', 'basis': 'sto-3g'})
        level, good = dict(e.level), pool.molecule(e.mol)
        cmd = {'cmd': 'opt', 'level': level, 'solvent': None, 'options': {}, 'conv': None, 'maxcycles': 1}
        with_pool = pool.Pool(e.ctx, 2)
        try:
            r = with_pool.map([dict(cmd, molecule=good), dict(cmd, molecule=dict(good, mult=2)), dict(cmd, molecule=good)])
        finally:
            with_pool.close()
        self.assertIsInstance(r[1], QMError)
        self.assertAlmostEqual(r[0]['E'], r[2]['E'], delta=1e-8)
        self.assertAlmostEqual(r[0]['E'], e.energy_gradient(e.mol.coords, need_grad=False)[0], delta=1e-7)

    def test_pool_worker_loads_fortran_libraries(self):
        """İşçi komut beklerken sonradan yüklenen Fortran kitaplıkları (D3, GFN) standart girdiyi sorgular: Windows'ta
        dinleyicinin süren okuması bitene dek, yani sonsuza kadar beklerdi."""
        import threading
        from molview_qm import pool
        for level in ({'method': 'dft', 'xc': 'pbe', 'basis': 'sto-3g', 'disp': 'd3bj'}, {'method': 'gfn2'}):
            e = engine(level)
            workers = pool.Pool(e.ctx, 1, pool.describe(e))
            late = threading.Timer(180, workers.workers[0].p.kill)
            late.start()
            try:
                r = workers.map([{'cmd': 'grad', 'x': np.asarray(e.mol.coords).tolist(), 'grad': True}])[0]
            except pool.Broken:
                self.fail(f"{level['method']}: işçi süreç yanıt vermedi")
            finally:
                late.cancel()
                workers.close()
            self.assertAlmostEqual(r['E'], float(e.energy_gradient(e.mol.coords)[0]), delta=1e-6)

    def test_band_barrier(self):
        """HCN → HNC, GFN2: yarı-Newton bant FIRE ile aynı engeli çok daha az adımda bulur (açı taraması: 73 kcal/mol)."""
        from molview_qm import constraints
        from molview_qm.tasks import neb
        e = engine({'method': 'gfn2'}, 'C 0 0 0; N 1.1433 0 0; H -1.0660 0 0')
        xa = np.array(e.mol.coords)
        xb, _ = constraints.kabsch(xa, np.array([[0, 0, 0], [1.1587, 0, 0], [2.1573, 0, 0]]))
        band = [np.array(b) for b in neb.idpp(xa, xb, 7)]

        def evaluate(xs):
            return [e.energy_gradient(x, need_grad=True) for x in xs]
        ends = evaluate([band[0], band[-1]])
        out = []
        for newton in (True, False):
            h = [neb._curvature(e, x) for x in band[1:-1]] if newton else None
            _, en, ok, n, ci, _, _ = neb.relax_band([b.copy() for b in band], ends, evaluate, 0.1, 0.05, 600, True, h, None)
            self.assertTrue(ok)
            self.assertIsNotNone(ci)
            out.append(((en.max() - en[0]) * 627.5095, n))
        self.assertAlmostEqual(out[0][0], 73.15, delta=0.3)
        self.assertAlmostEqual(out[0][0], out[1][0], delta=0.3)
        self.assertLess(out[0][1], 40)
        self.assertLess(out[0][1], out[1][1])

    def test_learned_difference_interpolates(self):
        """Bilinen bir çift gerilim toplamını öğrenir: noktada birebir, yanında yakın; gradyanı kendi enerjisinin türevidir."""
        from molview_qm.fast.surrogate import Difference
        rng = np.random.default_rng(0)
        x0 = np.array([[0, 0, 0], [1.8, 0, 0], [-.5, 1.75, 0], [5.4, .3, .2], [5.9, 1.6, 1.2], [6.0, -1.5, .4]])

        def truth(x):
            e, g = 0.0, np.zeros_like(x)
            for i in range(6):
                for j in range(i + 1, 6):
                    d = x[i] - x[j]
                    r = np.linalg.norm(d)
                    k = .05 if r < 2.4 else .003
                    e += k * (r - 1.9) + .5 * k * (r - 1.9) ** 2
                    g[i] += (k + k * (r - 1.9)) * d / r
                    g[j] -= (k + k * (r - 1.9)) * d / r
            return e, g
        m = Difference(['O', 'H', 'H', 'O', 'H', 'H'], x0)
        for k in range(5):
            x = x0 + rng.normal(0, .15 / (k + 1), x0.shape)
            m.add(x, *truth(x))
        e, g = m.value(x)
        self.assertAlmostEqual(e, truth(x)[0], delta=2e-5)
        self.assertLess(close(g, truth(x)[1]), 2e-5)
        v = rng.normal(size=x.shape)
        v /= np.linalg.norm(v)
        z = x + .1 * v
        num = (m.value(z + 1e-3 * v)[0] - m.value(z - 1e-3 * v)[0]) / 2e-3
        self.assertAlmostEqual(num, (m.value(z)[1] * v).sum(), delta=1e-6)
        self.assertAlmostEqual(num, (truth(z)[1] * v).sum(), delta=2e-3)

    def test_learned_optimisation_needs_fewer_steps(self):
        """Etanol, sıkı ölçüt: aynı minimum, belirgin biçimde az gradyan; taramada öğrenilen fark sonraki noktaya taşınır."""
        from molview_qm import optimizer
        bad = ('C -1.20 -.22 .05; C .05 .60 .00; O 1.15 -.30 -.06; H -1.25 -.92 -.85; H -2.10 .42 -.02; H -1.22 -.80 .95; '
               'H .10 1.25 .90; H .02 1.25 -.90; H 1.95 .25 .05')
        out, memory = [], {}
        for smart in (True, False):                       # ucuz bir yöntem (GFN1) pahalı düzeyin yerine geçer
            e = engine({'method': 'gfn1'}, bad)
            run = optimizer.run_smart if smart else optimizer.run_internal
            ok, x, n, en = run(e, e.ctx, e.mol, 'tight', 80, emit=False, **({'memory': memory, 'method': 'hf'} if smart else {}))
            self.assertTrue(ok)
            out.append((en[-1], n))
        self.assertLess(out[0][0], out[1][0] + 2e-6)
        self.assertLess(1.5 * out[0][1], out[1][1])
        self.assertEqual(len(memory['diff'].pts), out[0][1])

    def test_saddle_is_left(self):
        """Düzlemsel amonyak durağan ama eyerdir: en alt kip gerçek düzeyde aranır. Piramit yapıda aranacak yön yoktur."""
        from molview_qm import optimizer
        from molview_qm.fast.surrogate import Difference
        from molview_qm.units import BOHR_ANG
        for z in (0.0, 0.35):
            e = engine({'method': 'hf', 'basis': 'sto-3g', 'df': True, 'scf': {'conv': 'tight'}},
                       f'N 0 0 {z}; H 1.0 0 0; H -.5 .8660254 0; H -.5 -.8660254 0')
            cheap = optimizer.cheap_engine(e.ctx, e.mol, 'hf')
            ok, x, _, _ = optimizer.run_internal(e, e.ctx, e.mol, 'tight', 40, emit=False)
            self.assertTrue(ok)
            en, g = e.energy_gradient(x)
            el, gl = cheap.energy_gradient(x)
            d = Difference(e.mol.symbols, x / BOHR_ANG)
            d.add(x / BOHR_ANG, en - el, g - gl)
            y = optimizer._downhill(e, cheap, d, x, g, e.mol.symbols)
            if z:
                self.assertIsNone(y)
            else:
                self.assertGreater(np.linalg.svd(y - y.mean(0))[1][2], 0.05)
                self.assertLess(e.energy_gradient(y, need_grad=False)[0], en)
        self.assertEqual(optimizer._fragments(Molecule(['O', 'H', 'H'] * 2, [[0, 0, 0], [.96, 0, 0], [-.24, .93, 0], [0, 0, 3], [.96, 0, 3], [-.24, .93, 3]])), 2)

    def test_learned_band(self):
        """HCN → HNC, pahalı düzey yerine GFN1: öğrenen bant olağan bandın engelini birkaç turda bulur."""
        from molview_qm import constraints, optimizer
        from molview_qm.tasks import neb
        e = engine({'method': 'gfn1'}, 'C 0 0 0; N 1.18 0 0; H -1.09 0 0')
        cheap = engine({'method': 'gfn2'}, 'C 0 0 0; N 1.18 0 0; H -1.09 0 0')
        a = optimizer.run_internal(e, e.ctx, e.mol, 'tight', 40, emit=False)[1]
        b = optimizer.run_internal(e, e.ctx, e.mol.with_coords([[0, 0, 0], [1.19, 0, 0], [2.20, 0, 0]]), 'tight', 40, emit=False)[1]
        band = [np.array(x) for x in neb.idpp(a, constraints.kabsch(a, b)[0], 7)]

        def evaluate(xs):
            return [e.energy_gradient(x, need_grad=True) for x in xs]
        ends = evaluate([band[0], band[-1]])
        h = [neb._curvature(cheap, x) for x in band[1:-1]]
        r = neb.learned_band(cheap, e.mol.symbols, [x.copy() for x in band], ends, evaluate, 0.1, 0.05, 200, True, [x.copy() for x in h])
        self.assertIsNotNone(r)
        _, en, ok, n, ci, _, _ = r
        s = neb.relax_band([x.copy() for x in band], ends, evaluate, 0.1, 0.05, 200, True, h, None)
        self.assertTrue(ok and s[2])
        self.assertAlmostEqual((en.max() - en[0]) * 627.5095, (s[1].max() - s[1][0]) * 627.5095, delta=0.3)
        self.assertLess(n, s[3])

    def test_transition_state_renews_a_stalled_hessian(self):
        """Malonaldehitte H aktarımı: kaba tahminden tek sanal frekanslı noktaya."""
        from molview_qm import optimizer
        from molview_qm.props import hessian
        from molview_qm.props import masses
        from molview_qm.props.vib import harmonic
        atoms = ('C -1.1900 -.3700 0; C 0 -1.0700 0; C 1.1900 -.3700 0; O -1.2100 .9200 0; O 1.2100 .9200 0; H 0 1.1500 0; '
                 'H 0 -2.1500 0; H -2.1300 -.9200 0; H 2.1300 -.9200 0')
        e = engine({'method': 'gfn2'}, atoms)
        seen = []

        def renew(x):
            seen.append(1)
            return hessian.numeric(e, x, dipole=False)[0]
        ok, x, n, _ = optimizer.run_ts(e, e.ctx, e.mol, 'normal', 60, renew(e.mol.coords), renew)
        self.assertTrue(ok)
        self.assertLess(n, 25)
        f = harmonic(x, renew(x), masses.masses(e.mol.symbols, None))['freqs_cm']
        self.assertEqual(sum(1 for v in f if v < 0), 1)

    def test_range_separated_solvation_energy(self):
        """Uzun erimli değişimli fonksiyonelde gaz fazı başvurusu, çözücülü hesabın tensörlerini kendi molekülüyle kullanır."""
        from molview_qm.tasks.common import solvation_energy
        e = engine({'method': 'dft', 'xc': 'camb3lyp', 'basis': 'sto-3g', 'disp': 'none'}, solvent={'model': 'pcm', 'name': 'water'})
        res = {'energy': {'total_Eh': e.energy_gradient(e.mol.coords, need_grad=False)[0]}}
        solvation_energy(e, e.ctx, e.mol, e.level, res)
        self.assertTrue(-15 < res['solvation']['dG_kcal'] < 0, res)


if __name__ == '__main__':
    unittest.main()
