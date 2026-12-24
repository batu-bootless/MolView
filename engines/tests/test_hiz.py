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
from molview_qm.fast import cphf, eig, grad, hess, mag, pcm, resp, ris, scf as fscf, td as ftd, tdgrad  # noqa: E402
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


if __name__ == '__main__':
    unittest.main()
