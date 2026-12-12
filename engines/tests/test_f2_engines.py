"""F2 — tek nokta ve iyileştirme: motor sarmalayıcıları, dispersiyon, iyileştirici ve hata kodları.

Her sayısal sonuç ya aynı motorun doğrudan çağrısıyla birebir ya da deneysel/kaynak değerle
karşılaştırılır.
"""
import os
import sys
import unittest

import numpy as np

from helpers import WATER, mol, run_job

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver'))

from molview_qm import progress  # noqa: E402
from molview_qm.disp import chg  # noqa: E402
from molview_qm.engines import make  # noqa: E402
from molview_qm.errors import QMError  # noqa: E402
from molview_qm.geom import Molecule  # noqa: E402
from molview_qm.job import Context  # noqa: E402
from molview_qm.level import FUNCTIONALS, label, normalize  # noqa: E402

BENZENE = [['C', 0.0, 1.3970, 0.0], ['C', 1.2098, 0.6985, 0.0], ['C', 1.2098, -0.6985, 0.0],
           ['C', 0.0, -1.3970, 0.0], ['C', -1.2098, -0.6985, 0.0], ['C', -1.2098, 0.6985, 0.0],
           ['H', 0.0, 2.4810, 0.0], ['H', 2.1486, 1.2405, 0.0], ['H', 2.1486, -1.2405, 0.0],
           ['H', 0.0, -2.4810, 0.0], ['H', -2.1486, -1.2405, 0.0], ['H', -2.1486, 1.2405, 0.0]]


def _ctx():
    import tempfile
    return Context(tempfile.mkdtemp(prefix='mvqm-'), {'resources': {'threads': 2, 'memMB': 2000}})


def _water():
    return Molecule([a[0] for a in WATER], [a[1:] for a in WATER])


class _Quiet(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        progress._out = open(os.devnull, 'w', encoding='utf-8')  # noqa: SIM115 — olaylar bu testlerde gereksiz
        sys.stdout = sys.stderr


class Level(unittest.TestCase):
    def test_labels(self):
        self.assertEqual(label(normalize({'method': 'dft', 'xc': 'b3lyp', 'basis': 'def2-svp', 'disp': 'd3bj'})),
                         'B3LYP-D3(BJ)/def2-SVP')
        self.assertEqual(label(normalize({'method': 'hf', 'basis': '6-31g(d,p)', 'ref': 'u'})), 'UHF/6-31G(d,p)')
        self.assertEqual(label(normalize({'method': 'gfn2'})), 'GFN2')
        self.assertEqual(label(normalize({'method': 'dft', 'xc': 'wb97x-d', 'basis': 'def2-tzvp'})), 'ωB97X-D/def2-TZVP')

    def test_invalid(self):
        for lv, code in [({'method': 'yok'}, 'E_UNSUP'), ({'method': 'dft', 'basis': 'sto-3g'}, 'E_INPUT'),
                         ({'method': 'hf'}, 'E_INPUT'),
                         ({'method': 'dft', 'xc': 'm06-2x', 'basis': 'sto-3g', 'disp': 'd3bj'}, 'E_INPUT'),
                         ({'method': 'hf', 'basis': 'sto-3g', 'grid': 12}, 'E_INPUT')]:
            with self.assertRaises(QMError) as cm:
                normalize(lv)
            self.assertEqual(cm.exception.code, code, lv)

    def test_every_listed_dispersion_exists(self):
        """Arayüzde sunulan her fonksiyonel–dispersiyon çifti parametre kütüphanesinde gerçekten var."""
        from pyscf import gto
        from molview_qm.disp import compute
        pm = gto.M(atom='O 0 0 0.1173; H 0 0.7572 -0.4692; H 0 -0.7572 -0.4692', basis='sto-3g', verbose=0)
        from pyscf.dft import libxc
        for key, f in FUNCTIONALS.items():
            libxc.parse_xc(f[1])  # fonksiyonel adı motorca tanınıyor
            for d in f[2]:
                lv = normalize({'method': 'dft', 'xc': key, 'basis': 'sto-3g', 'disp': d})
                e, g = compute(lv, pm)
                self.assertEqual(g.shape, (3, 3))
                if d != 'none' or f[5] in ('chg', 'd3bj'):
                    self.assertLess(e, 0.0, (key, d))


class Dispersion(unittest.TestCase):
    def test_d3bj_matches_library(self):
        """D3(BJ) düzeltmesi bağımsız parametre kütüphanesi çağrısıyla aynı (üç cisim terimi yok)."""
        from dftd3.interface import DispersionModel, RationalDampingParam
        from pyscf import gto
        from molview_qm.disp import compute
        pm = gto.M(atom=[[a[0], a[1:]] for a in BENZENE], basis='sto-3g', verbose=0)
        e, g = compute(normalize({'method': 'dft', 'xc': 'b3lyp', 'basis': 'sto-3g', 'disp': 'd3bj'}), pm)
        ref = DispersionModel(pm.atom_charges(), pm.atom_coords()).get_dispersion(
            RationalDampingParam(method='b3lyp', atm=False), grad=True)
        self.assertAlmostEqual(e, float(ref['energy']), places=12)
        self.assertLess(abs(g - ref['gradient']).max(), 1e-12)

    def test_chg_gradient_and_value(self):
        """ωB97X-D dispersiyonu: elle hesaplanan iki atom değeri ve sayısal gradyan."""
        r = 3.5 / 0.529177210903
        c6 = 1.75 * 17.34527758
        rr = 2 * 1.452 / 0.529177210903
        self.assertAlmostEqual(chg([6, 6], [[0, 0, 0], [0, 0, r]])[0], -c6 / r ** 6 / (1 + 6 * (r / rr) ** -12), places=14)
        x = np.array([a[1:] for a in BENZENE]) / 0.529177210903
        z = [6] * 6 + [1] * 6
        e, g = chg(z, x)
        h = 1e-5
        for i, k in [(0, 1), (6, 0), (9, 1)]:
            xp, xm = x.copy(), x.copy()
            xp[i, k] += h
            xm[i, k] -= h
            self.assertAlmostEqual((chg(z, xp)[0] - chg(z, xm)[0]) / (2 * h), g[i, k], places=9)
        with self.assertRaises(QMError):
            chg([79, 1], [[0, 0, 0], [0, 0, 3]])


class AbInitio(_Quiet):
    def test_hf_sto3g_reference(self):
        # Kaynak değer (§2): su HF/STO-3G −74.963023 Eh
        eng = make(_ctx(), normalize({'method': 'hf', 'basis': 'sto-3g'}), _water())
        e, g = eng.energy_gradient(_water().coords)
        self.assertAlmostEqual(e, -74.963023, places=6)
        p = eng.properties()
        self.assertAlmostEqual(sum(p['charges']['mulliken']), 0.0, places=8)
        self.assertAlmostEqual(sum(p['charges']['lowdin']), 0.0, places=8)
        self.assertEqual(p['orbitals']['homo'], 4)
        self.assertEqual(p['nbasis'], 7)

    def test_dft_matches_direct_call(self):
        """B3LYP-D3(BJ)/def2-SVP: sarmalayıcı = doğrudan motor çağrısı + bağımsız D3(BJ)."""
        from dftd3.pyscf import energy as d3energy
        from pyscf import dft, gto
        pm = gto.M(atom=[[a[0], a[1:]] for a in WATER], basis='def2-svp', verbose=0)
        mf = dft.RKS(pm)
        mf.xc = 'b3lyp'
        mf.grids.level = 3
        mf.conv_tol = 1e-10
        ref = d3energy(mf).run().e_tot
        lv = normalize({'method': 'dft', 'xc': 'b3lyp', 'basis': 'def2-svp', 'disp': 'd3bj', 'df': False,
                        'scf': {'conv': 'tight'}})
        e, _ = make(_ctx(), lv, _water()).energy_gradient(_water().coords, need_grad=False)
        self.assertAlmostEqual(e, ref, places=8)
        self.assertAlmostEqual(e, -76.35871570664854, places=7)

    def test_gradient_numerical(self):
        eng = make(_ctx(), normalize({'method': 'dft', 'xc': 'pbe', 'basis': 'def2-svp', 'disp': 'd4',
                                      'scf': {'conv': 'verytight'}}), _water())
        x = np.array(_water().coords)
        _, g = eng.energy_gradient(x)
        h = 1e-3
        xp, xm = x.copy(), x.copy()
        xp[0, 2] += h
        xm[0, 2] -= h
        num = (eng.energy(xp) - eng.energy(xm)) / (2 * h / 0.529177210903)
        # DFT ızgarasının gradyana katkısı (ızgara yanıtı) hesaba katılmaz; fark ızgara düzeyi 3'te ~1e-5
        self.assertAlmostEqual(num, g[0, 2], delta=2e-5)

    def test_open_shell(self):
        oh = Molecule(['O', 'H'], [[0, 0, 0], [0, 0, 0.97]], 0, 2)
        eng = make(_ctx(), normalize({'method': 'dft', 'xc': 'b3lyp', 'basis': 'def2-svp'}), oh)
        eng.energy_gradient(oh.coords)
        p = eng.properties()
        self.assertEqual(p['reference'], 'U')
        self.assertAlmostEqual(p['s2']['value'], 0.75, delta=0.01)
        self.assertAlmostEqual(sum(p['spin_density']['mulliken']), 1.0, places=6)
        ro = make(_ctx(), normalize({'method': 'hf', 'basis': 'sto-3g', 'ref': 'ro'}), oh)
        ro.energy_gradient(oh.coords)
        self.assertEqual(ro.properties()['reference'], 'RO')
        with self.assertRaises(QMError) as cm:
            make(_ctx(), normalize({'method': 'hf', 'basis': 'sto-3g', 'ref': 'r'}), oh)
        self.assertEqual(cm.exception.code, 'E_MULT')

    def test_mix_guess_breaks_symmetry(self):
        """Uzamış H₂: karıştırmalı ilk tahminli UHF, RHF'den belirgin biçimde düşük (kırık simetri)."""
        h2 = Molecule(['H', 'H'], [[0, 0, 0], [0, 0, 2.5]])
        r = make(_ctx(), normalize({'method': 'hf', 'basis': 'sto-3g'}), h2).energy(h2.coords)
        u = make(_ctx(), normalize({'method': 'hf', 'basis': 'sto-3g', 'ref': 'u'}), h2).energy(h2.coords)
        m = make(_ctx(), normalize({'method': 'hf', 'basis': 'sto-3g', 'ref': 'u', 'guess': 'mix'}), h2)
        em = m.energy(h2.coords)
        self.assertAlmostEqual(u, r, places=6)  # karıştırma olmadan UHF kapalı kabukta kalır
        self.assertLess(em, r - 0.05)
        self.assertGreater(m.properties()['s2']['value'], 0.5)

    def test_ecp_heavy_element(self):
        hi = Molecule(['H', 'I'], [[0, 0, 0], [0, 0, 1.61]])
        eng = make(_ctx(), normalize({'method': 'hf', 'basis': 'def2-svp'}), hi)
        self.assertIsNotNone(eng.ecp)
        self.assertIn('I', eng.ecp)
        e = eng.energy(hi.coords)
        # İyotun 28 iç elektronu ECP'de: toplam enerji ≈ −297 Eh (tam elektronlu değer ≈ −6918 Eh)
        self.assertGreater(e, -300.0)
        from pyscf import gto, scf
        ref = scf.RHF(gto.M(atom='H 0 0 0; I 0 0 1.61', basis='def2-svp', ecp='def2-svp', verbose=0))
        ref.conv_tol = 1e-10
        self.assertAlmostEqual(e, ref.kernel(), places=7)


class SemiEmpirical(_Quiet):
    def test_gfn2_library_vs_binary(self):
        w = _water()
        a = make(_ctx(), normalize({'method': 'gfn2'}), w)
        b = make(_ctx(), normalize({'method': 'gfn2'}), w, None, {'engine': 'binary'})
        ea, ga = a.energy_gradient(w.coords)
        eb, gb = b.energy_gradient(w.coords)
        self.assertEqual(type(a).__name__, 'TBLiteEngine')
        self.assertEqual(type(b).__name__, 'XtbEngine')
        self.assertAlmostEqual(ea, eb, places=6)
        self.assertAlmostEqual(ea, -5.070371, places=6)  # §2
        self.assertLess(abs(ga - gb).max(), 1e-6)
        pa, pb = a.properties(), b.properties()
        self.assertAlmostEqual(pa['orbitals']['gap_eV'], pb['orbitals']['gap_eV'], places=3)
        self.assertLess(abs(np.array(pa['dipole_D']) - np.array(pb['dipole_D'])).max(), 2e-3)

    def test_pm7_heat_of_formation(self):
        # Deney: ΔHf(su, gaz) = −57.8 kcal/mol; PM7 kaynak değeri −57.790 (§2)
        eng = make(_ctx(), normalize({'method': 'pm7'}), _water())
        e, g = eng.energy_gradient(_water().coords)
        p = eng.properties()
        self.assertAlmostEqual(p['energy']['hof_kcal'], -57.790, delta=0.01)
        self.assertAlmostEqual(e * 627.509474, p['energy']['hof_kcal'], places=6)
        self.assertEqual(p['point_group'], 'C2v')
        self.assertAlmostEqual(sum(p['charges']['mulliken']), 0.0, places=6)

    def test_gradients_numerical(self):
        w = _water()
        x = np.array(w.coords)
        h = 1e-4
        for lv, tol in [({'method': 'gfnff'}, 1e-6), ({'method': 'gfn1'}, 1e-6), ({'method': 'pm6'}, 5e-5)]:
            eng = make(_ctx(), normalize(lv), w)
            _, g = eng.energy_gradient(x)
            xp, xm = x.copy(), x.copy()
            xp[1, 1] += h
            xm[1, 1] -= h
            num = (eng.energy(xp) - eng.energy(xm)) / (2 * h / 0.529177210903)
            self.assertAlmostEqual(num, g[1, 1], delta=tol, msg=lv)


class Jobs(unittest.TestCase):
    """Uçtan uca sürücü işleri (ayrı süreçte run.py)."""

    def test_hf_single_point_job(self):
        code, ev, res, d, err = run_job({'molecule': mol(), 'steps': [
            {'type': 'sp', 'level': {'method': 'hf', 'basis': 'sto-3g'}}]})
        self.assertEqual(code, 0, err)
        st = res['steps'][0]
        self.assertTrue(res['ok'])
        self.assertAlmostEqual(st['energy']['total_Eh'], -74.963023, places=6)
        self.assertEqual(st['method_label'], 'HF/STO-3G')
        self.assertTrue(os.path.isfile(os.path.join(d, 'orbitals.molden')))
        self.assertTrue(os.path.isfile(os.path.join(d, 'final.xyz')))
        self.assertTrue(any(e['ev'] == 'scf' for e in ev))
        self.assertEqual([e['ev'] for e in ev if e['ev'] in ('start', 'done')], ['start', 'done'])

    def test_dft_opt_matches_direct_optimizer(self):
        """B3LYP/def2-SVP su iyileştirmesi: doğrudan motor + iç koordinatlı iyileştirici çağrısıyla aynı sonuç."""
        from pyscf import dft, gto
        from pyscf.geomopt.geometric_solver import optimize as gopt
        pm = gto.M(atom=[[a[0], a[1:]] for a in WATER], basis='def2-svp', verbose=0)
        mf = dft.RKS(pm)
        mf.xc = 'b3lyp'
        mf.grids.level = 3
        mf.conv_tol = 1e-10
        mol_eq = gopt(mf, maxsteps=100)
        mf2 = dft.RKS(mol_eq)
        mf2.xc = 'b3lyp'
        mf2.grids.level = 3
        mf2.conv_tol = 1e-10
        e_ref = mf2.kernel()
        x_ref = mol_eq.atom_coords(unit='Angstrom')

        code, ev, res, d, err = run_job({'molecule': mol(), 'steps': [
            {'type': 'opt', 'level': {'method': 'dft', 'xc': 'b3lyp', 'basis': 'def2-svp', 'df': False,
                                      'scf': {'conv': 'tight'}}}]})
        self.assertEqual(code, 0, err)
        st = res['steps'][0]
        self.assertTrue(st['converged'])
        self.assertAlmostEqual(st['energy']['total_Eh'], e_ref, places=6)
        x = np.array([a[1:] for a in st['atoms']])
        # Geometri: bağ uzunlukları ve açı yönelimden bağımsız karşılaştırılır
        def internals(c):
            r1 = np.linalg.norm(c[1] - c[0])
            r2 = np.linalg.norm(c[2] - c[0])
            cosang = np.dot(c[1] - c[0], c[2] - c[0]) / r1 / r2
            return r1, r2, np.degrees(np.arccos(cosang))
        for a, b in zip(internals(x), internals(x_ref)):
            self.assertAlmostEqual(a, b, delta=2e-4 if a < 10 else 0.02)
        opt_ev = [e for e in ev if e['ev'] == 'opt']
        self.assertEqual(len(opt_ev), st['cycles'])
        self.assertTrue(all(opt_ev[-1]['converged'].values()))
        with open(os.path.join(d, 'traj.xyz'), encoding='utf-8') as f:
            self.assertEqual(f.read().count('cycle '), st['cycles'])

    def test_chain_opt_then_sp_reuses_density(self):
        code, ev, res, d, err = run_job({'molecule': mol(), 'steps': [
            {'type': 'opt', 'level': {'method': 'gfn2'}},
            {'type': 'sp', 'level': {'method': 'hf', 'basis': 'sto-3g'}, 'options': {'forces': True}}]})
        self.assertEqual(code, 0, err)
        a, b = res['steps']
        self.assertTrue(a['converged'])
        self.assertEqual(b['atoms'], a['atoms'])  # ikinci adım iyileşmiş geometriden başladı
        self.assertIn('force_max', b)

    def test_gfnff_benzene_internal_and_native(self):
        for which in ('internal', 'native'):
            code, ev, res, d, err = run_job({'molecule': mol(BENZENE), 'steps': [
                {'type': 'opt', 'level': {'method': 'gfnff'}, 'options': {'optimizer': which}}]})
            self.assertEqual(code, 0, err)
            st = res['steps'][0]
            self.assertTrue(st['converged'], which)
            self.assertEqual(st['optimizer'], which)
            cc = np.linalg.norm(np.array(st['atoms'][0][1:]) - np.array(st['atoms'][1][1:]))
            self.assertAlmostEqual(cc, 1.39, delta=0.03)  # benzen C–C ≈ 1.39–1.40 Å

    def test_pm7_native_opt(self):
        code, ev, res, d, err = run_job({'molecule': mol(), 'steps': [
            {'type': 'opt', 'level': {'method': 'pm7'}, 'options': {'optimizer': 'native'}}]})
        self.assertEqual(code, 0, err)
        st = res['steps'][0]
        self.assertTrue(st['converged'])
        self.assertAlmostEqual(st['energy']['hof_kcal'], -57.80, delta=0.02)
        self.assertTrue(any(e['ev'] == 'opt' and e.get('native') for e in ev))

    def test_opt_not_converged_keeps_partial(self):
        code, ev, res, d, err = run_job({'molecule': mol(BENZENE), 'steps': [
            {'type': 'opt', 'level': {'method': 'gfn2'}, 'options': {'maxcycles': 1, 'convergence': 'verytight'}}]})
        self.assertEqual(code, 1)
        self.assertFalse(res['ok'])
        self.assertEqual(res['error']['code'], 'E_OPT')
        self.assertFalse(res['steps'][0]['converged'])
        self.assertEqual(len(res['steps'][0]['atoms']), 12)
        self.assertEqual([e['code'] for e in ev if e['ev'] == 'error'], ['E_OPT'])

    def test_error_codes(self):
        cases = [
            ({'molecule': mol(), 'steps': [{'type': 'sp', 'level': {'method': 'hf', 'basis': '6-31g*'}}]}, None),
            ({'molecule': mol([['Xe', 0, 0, 0], ['H', 0, 0, 1.7]], charge=1), 'steps': [
                {'type': 'sp', 'level': {'method': 'hf', 'basis': '6-31g*'}}]}, 'E_BASIS'),
            ({'molecule': mol(mult=3, charge=0), 'steps': [{'type': 'sp', 'level': {'method': 'gfn2'}}]}, None),
            ({'molecule': mol(BENZENE), 'steps': [{'type': 'sp', 'level': {
                'method': 'hf', 'basis': 'sto-3g', 'scf': {'maxcycle': 2, 'retry': False, 'conv': 'verytight'},
                'guess': 'atom'}}]}, 'E_SCF'),
            # RM1 demiri kapsamaz (motorun kendi parametre listesi)
            ({'molecule': mol([['Fe', 0, 0, 0], ['C', 0, 0, 1.8], ['O', 0, 0, 2.95]], mult=1), 'steps': [
                {'type': 'sp', 'level': {'method': 'rm1'}}]}, 'E_UNSUP'),
        ]
        for job, code in cases:
            rc, ev, res, d, err = run_job(job)
            errs = [e['code'] for e in ev if e['ev'] == 'error']
            if code is None:
                self.assertEqual(rc, 0, err)
            else:
                self.assertEqual(errs, [code], (job, ev[-3:]))
                self.assertIn('hint', [e for e in ev if e['ev'] == 'error'][0])


if __name__ == '__main__':
    unittest.main()
