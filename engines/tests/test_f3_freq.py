"""F3 — titreşim frekansları, IR/Raman, termokimya ve örtük çözücü.

Her sayısal sonuç iki yoldan sınanır: (a) aynı motorun doğrudan çağrısıyla birebir, (b) deney
ya da yayımlanmış değerle (kaynak yorumda). Uzun süren benzen testi MOLVIEW_SLOW_TESTS=1 ile açılır.
"""
import os
import sys
import tempfile
import unittest

import numpy as np

from helpers import WATER, mol, run_job

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver'))

from molview_qm import progress, solvent  # noqa: E402
from molview_qm.engines import make  # noqa: E402
from molview_qm.errors import QMError  # noqa: E402
from molview_qm.geom import Molecule  # noqa: E402
from molview_qm.job import Context  # noqa: E402
from molview_qm.level import normalize  # noqa: E402
from molview_qm.props import masses as mass_mod  # noqa: E402
from molview_qm.props import raman as raman_mod  # noqa: E402
from molview_qm.props import smd_cds  # noqa: E402
from molview_qm.props.thermo import point_group, symmetry_number, thermo  # noqa: E402
from molview_qm.props.vib import harmonic, ir_intensities  # noqa: E402
from molview_qm.units import AVOGADRO, HARTREE_J, IR_KMMOL  # noqa: E402

SLOW = os.environ.get('MOLVIEW_SLOW_TESTS') == '1'

FORMALDEHYDE = [['C', 0.0, 0.0, -0.5296], ['O', 0.0, 0.0, 0.6743], ['H', 0.0, 0.9377, -1.1155],
                ['H', 0.0, -0.9377, -1.1155]]
NH2 = [['N', 0.0, 0.0, 0.1443], ['H', 0.0, 0.8011, -0.5050], ['H', 0.0, -0.8011, -0.5050]]
BENZENE = [['C', 0.0, 1.3970, 0.0], ['C', 1.2098, 0.6985, 0.0], ['C', 1.2098, -0.6985, 0.0],
           ['C', 0.0, -1.3970, 0.0], ['C', -1.2098, -0.6985, 0.0], ['C', -1.2098, 0.6985, 0.0],
           ['H', 0.0, 2.4810, 0.0], ['H', 2.1486, 1.2405, 0.0], ['H', 2.1486, -1.2405, 0.0],
           ['H', 0.0, -2.4810, 0.0], ['H', -2.1486, -1.2405, 0.0], ['H', -2.1486, 1.2405, 0.0]]
NH3_PLANAR = [['N', 0.0, 0.0, 0.0], ['H', 1.012, 0.0, 0.0], ['H', -0.506, 0.8764, 0.0], ['H', -0.506, -0.8764, 0.0]]
METHANE = [['C', 0, 0, 0], ['H', 0.6291, 0.6291, 0.6291], ['H', -0.6291, -0.6291, 0.6291],
           ['H', -0.6291, 0.6291, -0.6291], ['H', 0.6291, -0.6291, -0.6291]]
CO2 = [['C', 0.0, 0.0, 0.0], ['O', 0.0, 0.0, 1.16], ['O', 0.0, 0.0, -1.16]]
CJ_MOL_K = HARTREE_J * AVOGADRO   # Eh/K (molekül başına) → J/(mol·K)


def _ctx():
    return Context(tempfile.mkdtemp(prefix='mvqm-'), {'resources': {'threads': 2, 'memMB': 2000}})


def _mol(atoms, charge=0, mult=1):
    return Molecule([a[0] for a in atoms], [a[1:] for a in atoms], charge=charge, mult=mult)


def _pyscf_mol(atoms, basis, spin=0):
    from pyscf import gto
    return gto.M(atom=[[a[0], a[1:]] for a in atoms], basis=basis, spin=spin, verbose=0)


def _freq_job(atoms, level, options=None, solvent_spec=None, charge=0, mult=1, steps=None):
    st = steps or [{'type': 'freq', 'level': level, 'options': options or {}}]
    if solvent_spec:
        for s in st:
            s['solvent'] = solvent_spec
    code, ev, res, d, err = run_job({'molecule': mol(atoms, charge, mult), 'steps': st})
    return code, ev, res, d, err


class _Quiet(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        progress._out = open(os.devnull, 'w', encoding='utf-8')  # noqa: SIM115 — olaylar bu testlerde gereksiz
        sys.stdout = sys.stderr


# --------------------------------------------------------------------------------------------
# Harmonik çözümleme ve IR: doğrudan motor çağrısıyla birebir
# --------------------------------------------------------------------------------------------
class Harmonic(_Quiet):
    def test_matches_direct_harmonic_analysis(self):
        """Aynı Hessian'dan frekans, indirgenmiş kütle ve kuvvet sabiti = motorun kendi çözümlemesi."""
        from pyscf import scf
        from pyscf.hessian import thermo as pthermo
        pm = _pyscf_mol(FORMALDEHYDE, 'sto-3g')
        mf = scf.RHF(pm).run(conv_tol=1e-12)
        h = mf.Hessian().kernel()
        m = np.array(mass_mod.masses([a[0] for a in FORMALDEHYDE]))
        ref = pthermo.harmonic_analysis(pm, h, mass=m)
        ours = harmonic([a[1:] for a in FORMALDEHYDE], h, m)
        np.testing.assert_allclose(ours['freqs_cm'], ref['freq_wavenumber'].real, atol=1e-6)
        np.testing.assert_allclose(ours['reduced_mass_amu'], ref['reduced_mass'], rtol=1e-8)
        np.testing.assert_allclose(ours['force_const_mdyn'], ref['force_const_dyne'], rtol=1e-6)
        # Normal mod vektörleri işaret dışında aynı
        for a, b in zip(ours['norm_mode'], ref['norm_mode']):
            s = np.sign((a * b).sum())
            np.testing.assert_allclose(a, s * b, atol=1e-8)

    def test_single_atom_has_no_modes(self):
        v = harmonic([[0, 0, 0]], np.zeros((3, 3)), [39.9623831237])
        self.assertEqual(len(v['freqs_cm']), 0)
        self.assertEqual(v['n_imag'], 0)

    def test_ir_unit_constant(self):
        # 974.8801 km/mol per e²/amu (CODATA 2018 sabitlerinden)
        self.assertAlmostEqual(IR_KMMOL, 974.88011, places=4)


class AnalyticHessian(_Quiet):
    def _cmp_direct(self, atoms, lv, direct):
        eng = make(_ctx(), normalize(lv), _mol(atoms))
        eng.energy_gradient(_mol(atoms).coords, need_grad=False)
        h, apt = eng.hessian()
        mf, h_ref = direct()
        np.testing.assert_allclose(h, h_ref.transpose(0, 2, 1, 3).reshape(h.shape), atol=2e-7)
        return eng, h, apt, mf

    def test_rhf_hessian_and_apt_match_direct(self):
        from pyscf import scf
        from pyscf.prop.infrared import rhf as irr

        def direct():
            mf = scf.RHF(_pyscf_mol(WATER, 'sto-3g')).run(conv_tol=1e-12)
            return mf, mf.Hessian().kernel()
        _, _, apt, mf = self._cmp_direct(WATER, {'method': 'hf', 'basis': 'sto-3g', 'df': False,
                                                 'scf': {'conv': 'verytight'}}, direct)
        ref = irr.Infrared(mf)
        ref.verbose = 0
        ref.kernel()
        np.testing.assert_allclose(apt, ref.de, atol=1e-6)
        # Akustik toplam kuralı: sum_A APT_A = Q·I (yüksüz su: 0)
        np.testing.assert_allclose(apt.sum(0), np.zeros((3, 3)), atol=1e-5)

    def test_uhf_apt_matches_direct(self):
        from pyscf import scf
        from pyscf.prop.infrared import uhf as iru
        eng = make(_ctx(), normalize({'method': 'hf', 'basis': 'sto-3g', 'df': False, 'scf': {'conv': 'verytight'}}),
                   _mol(NH2, mult=2))
        eng.energy_gradient(_mol(NH2, mult=2).coords, need_grad=False)
        _, apt = eng.hessian()
        mf = scf.UHF(_pyscf_mol(NH2, 'sto-3g', spin=1)).run(conv_tol=1e-12)
        ref = iru.Infrared(mf)
        ref.verbose = 0
        ref.kernel()
        np.testing.assert_allclose(apt, ref.de, atol=1e-6)

    def test_dft_frequencies_match_direct(self):
        """B3LYP/def2-SVP su ve formaldehit: sürücü frekansları = doğrudan Hessian + harmonik çözümleme."""
        from pyscf import dft
        from pyscf.hessian import thermo as pthermo
        for atoms in (WATER, FORMALDEHYDE):
            pm = _pyscf_mol(atoms, 'def2-svp')
            mf = dft.RKS(pm)
            mf.xc = 'b3lyp'
            mf.grids.level = 3
            mf.conv_tol = 1e-12
            mf.run()
            h = mf.Hessian().kernel()
            m = np.array(mass_mod.masses([a[0] for a in atoms]))
            ref = pthermo.harmonic_analysis(pm, h, mass=m)['freq_wavenumber'].real
            code, _, res, _, err = _freq_job(atoms, {'method': 'dft', 'xc': 'b3lyp', 'basis': 'def2-svp', 'df': False,
                                                     'scf': {'conv': 'verytight'}})
            self.assertEqual(code, 0, err[-2000:])
            st = res['steps'][0]
            self.assertEqual(st['hessian'], 'analytic')
            np.testing.assert_allclose(st['freqs_cm'], ref, atol=0.1)

    def test_numeric_matches_analytic(self):
        lv = {'method': 'hf', 'basis': '6-31g*', 'df': False, 'scf': {'conv': 'verytight'}}
        _, _, ra, _, err = _freq_job(WATER, lv, {'hessian': 'analytic'})
        self.assertIsNotNone(ra, err[-2000:])
        _, ev, rn, _, err = _freq_job(WATER, lv, {'hessian': 'numeric'})
        self.assertIsNotNone(rn, err[-2000:])
        a, n = ra['steps'][0], rn['steps'][0]
        self.assertEqual(n['hessian'], 'numeric')
        np.testing.assert_allclose(n['freqs_cm'], a['freqs_cm'], atol=2.0)
        np.testing.assert_allclose(n['ir_kmmol'], a['ir_kmmol'], rtol=1e-2, atol=0.05)
        hess = [e for e in ev if e.get('ev') == 'hess']
        self.assertTrue(hess and hess[-1]['done'] == hess[-1]['total'] == 18)


# --------------------------------------------------------------------------------------------
# Termokimya
# --------------------------------------------------------------------------------------------
class Thermo(_Quiet):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        from pyscf import scf
        pm = _pyscf_mol(FORMALDEHYDE, 'sto-3g')
        mf = scf.RHF(pm).run(conv_tol=1e-12)
        cls.pm, cls.mf, cls.h = pm, mf, mf.Hessian().kernel()

    def _ours(self, **kw):
        from pyscf.hessian import thermo as pthermo
        m = self.pm.atom_mass_list(isotope_avg=True)     # motorun termokimyası ortalama kütle kullanır
        v = pthermo.harmonic_analysis(self.pm, self.h, mass=m)
        group = point_group([a[0] for a in FORMALDEHYDE], [a[1:] for a in FORMALDEHYDE])
        ours = thermo(self.mf.e_tot, v['freq_wavenumber'].real, m, [a[1:] for a in FORMALDEHYDE],
                      sym_number=symmetry_number(group), **kw)
        return v, ours

    def test_matches_direct_rrho_and_qrrho(self):
        from pyscf.hessian import thermo as pthermo
        for qr, qh in ((False, False), (True, False), (True, True)):
            v, ours = self._ours(temperature=350.0, pressure_atm=2.0, qrrho=qr, qrrho_enthalpy=qh)
            ref = pthermo.thermo(self.mf, v['freq_au'], 350.0, 2.0 * 101325.0, qrrho=qr, qrrho_enthalpy=qh)
            self.assertAlmostEqual(ours['ZPE'], ref['ZPE'][0], places=8)
            self.assertAlmostEqual(ours['H'], ref['H_tot'][0], places=6)
            self.assertAlmostEqual(ours['G'], ref['G_tot'][0], places=6)
            self.assertAlmostEqual(ours['S'], ref['S_tot'][0], places=9)
            self.assertAlmostEqual(ours['Cv'], ref['Cv_tot'][0], places=9)

    def test_qrrho_hand_example(self):
        """Tek bir 50 cm⁻¹ modu: S = w·S_harm + (1−w)·S_serbest, w = 1/(1+(ν0/ν)^4) (Grimme 2012)."""
        kB, h, c, T = 1.380649e-23, 6.62607015e-34, 2.99792458e10, 298.15
        nu = 50.0
        x = h * c * nu / (kB * T)
        s_harm = kB * (x / np.expm1(x) - np.log1p(-np.exp(-x)))
        mu = h / (8 * np.pi ** 2 * c * nu)
        mu_eff = mu * 1e-44 / (mu + 1e-44)
        s_free = kB * (0.5 + np.log(np.sqrt(8 * np.pi ** 3 * mu_eff * kB * T / h ** 2)))
        w = 1.0 / (1.0 + (100.0 / nu) ** 4)
        expect = (w * s_harm + (1 - w) * s_free) / HARTREE_J
        coords = [[0, 0, 0], [0, 0, 1.0]]
        a = thermo(0.0, [nu], [1.0, 1.0], coords, qrrho=True)
        b = thermo(0.0, [nu], [1.0, 1.0], coords, qrrho=False)
        self.assertAlmostEqual(a['parts']['vib']['S'], expect, places=14)
        self.assertAlmostEqual(b['parts']['vib']['S'], s_harm / HARTREE_J, places=14)

    def test_argon_sackur_tetrode(self):
        """Ar, 298.15 K, 1 bar: S° = 154.846 J/(mol·K) (NIST-JANAF)."""
        th = thermo(0.0, [], [39.9623831237], [[0, 0, 0]], pressure_atm=1e5 / 101325.0)
        self.assertEqual(th['rotor'], 'atom')
        self.assertAlmostEqual(th['S'] * CJ_MOL_K, 154.846, delta=0.01)

    def test_water_standard_entropy(self):
        """H₂O, B3LYP/def2-SVP frekanslarıyla S°(298 K, 1 bar) ≈ 188.83 J/(mol·K) (NIST-JANAF), ±1.5."""
        code, _, res, _, err = _freq_job(WATER, {'method': 'dft', 'xc': 'b3lyp', 'basis': 'def2-svp'},
                                         {'pressure': 1e5 / 101325.0})
        self.assertEqual(code, 0, err[-2000:])
        th = res['steps'][0]['thermo']
        self.assertEqual(th['point_group'], 'C2v')
        self.assertEqual(th['sym_number'], 2)
        self.assertAlmostEqual(th['S'] * CJ_MOL_K, 188.83, delta=1.5)

    def test_symmetry_numbers(self):
        cases = {
            'C2v': WATER, 'C3v': [['N', 0, 0, 0.1173], ['H', 0, 0.9377, -0.2738], ['H', 0.8121, -0.4689, -0.2738],
                                  ['H', -0.8121, -0.4689, -0.2738]],
            'D6h': BENZENE, 'Dooh': CO2,
            'Td': [['C', 0, 0, 0], ['H', 0.6291, 0.6291, 0.6291], ['H', -0.6291, -0.6291, 0.6291],
                   ['H', -0.6291, 0.6291, -0.6291], ['H', 0.6291, -0.6291, -0.6291]],
        }
        expect = {'C2v': 2, 'C3v': 3, 'D6h': 12, 'Dooh': 2, 'Td': 12}
        for g, atoms in cases.items():
            got = point_group([a[0] for a in atoms], [a[1:] for a in atoms])
            self.assertEqual(got, g)
            self.assertEqual(symmetry_number(got), expect[g])
        self.assertEqual(symmetry_number('C1'), 1)
        self.assertEqual(symmetry_number('Oh'), 24)
        self.assertEqual(symmetry_number('S4'), 2)

    def test_scale_factors(self):
        _, a = self._ours(freq_scale=0.9614, zpe_scale=0.9806)
        _, b = self._ours()
        self.assertAlmostEqual(a['ZPE'], 0.9806 * b['ZPE'], places=12)


# --------------------------------------------------------------------------------------------
# İzotoplar
# --------------------------------------------------------------------------------------------
class Isotopes(_Quiet):
    def test_d2o_frequencies(self):
        from pyscf import scf
        from pyscf.hessian import thermo as pthermo
        pm = _pyscf_mol(WATER, 'sto-3g')
        mf = scf.RHF(pm).run(conv_tol=1e-12)
        h = mf.Hessian().kernel()
        m_d = np.array([15.99491461957, 2.01410177812, 2.01410177812])
        ref = pthermo.harmonic_analysis(pm, h, mass=m_d)['freq_wavenumber'].real
        code, _, res, _, err = _freq_job(WATER, {'method': 'hf', 'basis': 'sto-3g', 'df': False,
                                                 'scf': {'conv': 'verytight'}},
                                         {'isotopes': {'1': 2, '2': 2}})
        self.assertEqual(code, 0, err[-2000:])
        st = res['steps'][0]
        np.testing.assert_allclose(st['masses_amu'], m_d, atol=1e-8)
        np.testing.assert_allclose(st['freqs_cm'], ref, atol=1e-3)
        self.assertEqual(st['isotopes'], {'1': 2, '2': 2})

    def test_invalid_isotope(self):
        with self.assertRaises(QMError) as cm:
            mass_mod.masses(['O', 'H', 'H'], {0: 3})
        self.assertIn(cm.exception.code, ('E_INPUT', 'E_UNSUP'))
        code, ev, _, _, _ = _freq_job(WATER, {'method': 'gfn2'}, {'isotopes': {'0': 3}})
        self.assertNotEqual(code, 0)
        self.assertIn(next(e for e in ev if e.get('ev') == 'error')['code'], ('E_INPUT', 'E_UNSUP'))

    def test_js_isotope_table_matches_driver(self):
        """Arayüzdeki izotop tablosu (js/data/isotopes.js) sürücünün tablosundan üretilmiş hâliyle aynı."""
        import importlib.util
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        spec = importlib.util.spec_from_file_location('build_isotopes', os.path.join(root, 'tools', 'build_isotopes.py'))
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        self.assertEqual(mod.load_table(), mass_mod.ISOTOPES)
        with open(mod.OUT, encoding='utf-8') as f:
            self.assertEqual(f.read(), mod.render(mass_mod.ISOTOPES),
                             'js/data/isotopes.js eski: python3 -I tools/build_isotopes.py çalıştırın')


    def test_thermo_fixture_matches_python(self):
        """tests/fixtures/qm/thermo_fixture.json (js/thermo.js'in sınandığı değerler) bugünkü Python koduyla aynı."""
        import json
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        with open(os.path.join(root, 'tests', 'fixtures', 'qm', 'thermo_fixture.json'), encoding='utf-8') as f:
            fix = json.load(f)
        self.assertGreaterEqual(len(fix['cases']), 7)
        for c in fix['cases']:
            h = np.asarray(c['hessian']['data']).reshape(c['hessian']['shape'])
            apt = np.asarray(c['apt']['data']).reshape(c['apt']['shape']) if c['apt'] else None
            for v in c['variants']:
                m = mass_mod.masses(c['symbols'], v['isotopes'])
                self.assertEqual(m, v['masses'])
                vib = harmonic(c['coords'], h, m)
                np.testing.assert_allclose(vib['freqs_cm'], v['harmonic']['freqs'], rtol=1e-10, atol=1e-7,
                                           err_msg='thermo_fixture.json eski: tools/build_thermo_fixture.py çalıştırın')
                if v['harmonic']['ir'] is not None:
                    np.testing.assert_allclose(ir_intensities(vib['norm_mode'], apt), v['harmonic']['ir'], rtol=1e-7, atol=1e-7)
                for t in v['thermo']:
                    out = thermo(c['e0'], vib['freqs_cm'], m, c['coords'], **t['opts'])
                    for k in ('ZPE', 'U', 'H', 'G', 'S', 'Cv', 'Cp'):
                        self.assertAlmostEqual(out[k], t['out'][k], delta=1e-10 * max(1.0, abs(t['out'][k])), msg=f"{c['name']} {k}")


# --------------------------------------------------------------------------------------------
# Yarı-ampirik, kuvvet alanı, sayısal Hessian ve uyarılar
# --------------------------------------------------------------------------------------------
class SemiEmpirical(_Quiet):
    def test_gfn2_water_opt_freq_chain(self):
        steps = [{'type': 'opt', 'level': {'method': 'gfn2'}, 'options': {'convergence': 'tight'}},
                 {'type': 'freq', 'level': '@prev', 'options': {}}]
        code, ev, res, _, err = _freq_job(WATER, None, steps=steps)
        self.assertEqual(code, 0, err[-2000:])
        st = res['steps'][1]
        self.assertEqual(st['hessian'], 'numeric')
        self.assertEqual(st['imaginary'], 0)
        self.assertFalse(any(w['code'] == 'W_NONSTATIONARY' for w in st.get('warnings', [])))
        f = st['freqs_cm']
        self.assertEqual(len(f), 3)
        # GFN2 suyu: bükülme ≈1550–1600, gerilmeler ≈3600–3700 cm⁻¹ (deney temel frekansları 1595/3657/3756)
        self.assertTrue(1450 < f[0] < 1700 and 3450 < f[1] < 3800 and 3450 < f[2] < 3850, f)
        self.assertTrue(all(i > 0 for i in st['ir_kmmol']))

    def test_planar_ammonia_has_one_imaginary(self):
        code, ev, res, _, err = _freq_job(NH3_PLANAR, {'method': 'gfn2'})
        self.assertEqual(code, 0, err[-2000:])
        st = res['steps'][0]
        self.assertEqual(st['imaginary'], 1)
        w = next(w for w in st['warnings'] if w['code'] == 'W_IMAG')
        self.assertLess(w['imag_cm'][0], -300)
        self.assertTrue(any(e.get('ev') == 'warn' and e.get('code') == 'W_IMAG' for e in ev))

    def test_linear_co2(self):
        code, _, res, _, err = _freq_job(CO2, {'method': 'gfn2'})
        self.assertEqual(code, 0, err[-2000:])
        st = res['steps'][0]
        self.assertEqual(st['rotor'], 'linear')
        self.assertEqual(len(st['freqs_cm']), 4)
        self.assertEqual(st['thermo']['sym_number'], 2)
        # Bükülme iki katlı
        self.assertAlmostEqual(st['freqs_cm'][0], st['freqs_cm'][1], delta=0.5)

    def test_single_atom(self):
        code, _, res, _, err = _freq_job([['Ar', 0.0, 0.0, 0.0]], {'method': 'gfn2'})
        self.assertEqual(code, 0, err[-2000:])
        st = res['steps'][0]
        self.assertEqual(st['freqs_cm'], [])
        self.assertEqual(st['thermo']['rotor'], 'atom')

    def test_gfnff_and_pm7(self):
        for lv in ({'method': 'gfnff'}, {'method': 'pm7'}):
            code, _, res, _, err = _freq_job(FORMALDEHYDE, lv)
            self.assertEqual(code, 0, err[-2000:])
            st = res['steps'][0]
            self.assertEqual(len(st['freqs_cm']), 6)
            self.assertEqual(st['hessian'], 'numeric')
            if lv['method'] == 'pm7':
                self.assertTrue(any(w['code'] == 'W_THERMO_HOF' for w in st['warnings']))

    def test_numeric_hessian_matches_gradient_differences(self):
        """Sayısal Hessian simetrik ve analitik gradyanın merkezi farkıyla aynı (GFN2)."""
        from molview_qm.props import hessian as hm
        eng = make(_ctx(), normalize({'method': 'gfn2'}), _mol(WATER))
        x = _mol(WATER).coords
        h, apt = hm.numeric(eng, x)
        np.testing.assert_allclose(h, h.T, atol=1e-10)
        self.assertEqual(apt.shape, (3, 3, 3))
        # GFN2 yükleri yüksüz molekülde sıfıra toplanır → APT toplamı ≈ 0
        np.testing.assert_allclose(apt.sum(0), np.zeros((3, 3)), atol=2e-3)

    def test_error_codes(self):
        for lv, opts in (({'method': 'gfn2'}, {'raman': True}), ({'method': 'gfn2'}, {'hessian': 'analytic'}),
                         ({'method': 'hf', 'basis': 'sto-3g'}, {'hessian': 'bilinmeyen'})):
            code, ev, _, _, _ = _freq_job(WATER, lv, opts)
            self.assertNotEqual(code, 0)
            err = next(e for e in ev if e.get('ev') == 'error')
            self.assertIn(err['code'], ('E_UNSUP', 'E_INPUT'))


# --------------------------------------------------------------------------------------------
# Raman
# --------------------------------------------------------------------------------------------
class Raman(_Quiet):
    def test_polarizability_matches_finite_field(self):
        """CPHF kutuplanabilirliği = sonlu alanda dipolün sayısal türevi (HF/6-31G*)."""
        from pyscf import scf
        eng = make(_ctx(), normalize({'method': 'hf', 'basis': '6-31g*', 'df': False, 'scf': {'conv': 'verytight'}}),
                   _mol(WATER))
        eng.energy_gradient(_mol(WATER).coords, need_grad=False)
        alpha = eng.polarizability_au()
        pm = _pyscf_mol(WATER, '6-31g*')
        r = pm.intor('int1e_r')
        h0 = pm.intor('int1e_kin') + pm.intor('int1e_nuc')
        f = 1e-4
        ff = np.zeros((3, 3))
        for k in range(3):
            mu = []
            for s in (+1, -1):
                mf = scf.RHF(pm)
                mf.conv_tol = 1e-13
                mf.get_hcore = lambda *a, s=s, k=k: h0 + s * f * r[k]
                mf.kernel()
                mu.append(mf.dip_moment(unit='AU', verbose=0))
            ff[:, k] = (mu[0] - mu[1]) / (2 * f)   # H = H0 + F·r → μ(F) = μ0 + αF
        np.testing.assert_allclose(alpha, ff, atol=2e-3)

    def test_water_activities(self):
        code, ev, res, _, err = _freq_job(WATER, {'method': 'hf', 'basis': '6-31g*', 'df': False,
                                                  'scf': {'conv': 'verytight'}}, {'raman': True})
        self.assertEqual(code, 0, err[-2000:])
        st = res['steps'][0]
        act, dep = st['raman_activity'], st['raman_depol']
        self.assertEqual(len(act), 3)
        self.assertTrue(all(a > 0 for a in act))
        # Antisimetrik gerilme (B2, en yüksek frekans) tam simetrik olmayan mod: ρ = 0.75
        self.assertAlmostEqual(dep[2], 0.75, places=3)
        # Tam simetrik modlar (A1): ρ < 0.75
        self.assertLess(dep[0], 0.75)
        self.assertLess(dep[1], 0.75)
        rm = [e for e in ev if e.get('ev') == 'raman']
        self.assertEqual(rm[-1]['done'], rm[-1]['total'])

    def test_step_halving_is_stable(self):
        eng = make(_ctx(), normalize({'method': 'hf', 'basis': '6-31g*', 'df': False, 'scf': {'conv': 'verytight'}}),
                   _mol(WATER))
        x = _mol(WATER).coords
        eng.energy_gradient(x, need_grad=False)
        h, _ = eng.hessian()
        vib = harmonic(x, h, mass_mod.masses(['O', 'H', 'H']))
        a1, _ = raman_mod.activities(eng, x, vib)
        old = raman_mod.MAX_DISP_ANG
        try:
            raman_mod.MAX_DISP_ANG = old / 2
            a2, _ = raman_mod.activities(eng, x, vib)
        finally:
            raman_mod.MAX_DISP_ANG = old
        np.testing.assert_allclose(a2, a1, rtol=2e-3)

    def test_invariants(self):
        a, g2 = raman_mod.invariants(np.diag([1.0, 1.0, 1.0]))
        self.assertAlmostEqual(a, 1.0)
        self.assertAlmostEqual(g2, 0.0)
        a, g2 = raman_mod.invariants(np.array([[0, 1.0, 0], [1.0, 0, 0], [0, 0, 0]]))
        self.assertAlmostEqual(a, 0.0)
        self.assertAlmostEqual(g2, 3.0)


# --------------------------------------------------------------------------------------------
# Örtük çözücü
# --------------------------------------------------------------------------------------------
class Solvent(_Quiet):
    def test_resolve_rules(self):
        self.assertIsNone(solvent.resolve(None, 'ab_initio'))
        self.assertIsNone(solvent.resolve({'model': 'none'}, 'ab_initio'))
        s = solvent.resolve({'model': 'pcm', 'name': 'Water'}, 'ab_initio')
        self.assertEqual(s['name'], 'water')
        self.assertAlmostEqual(s['eps'], 78.3553, places=4)
        self.assertAlmostEqual(solvent.resolve({'model': 'cpcm', 'eps': 10.0}, 'ab_initio')['eps'], 10.0)
        self.assertEqual(solvent.resolve({'model': 'alpb', 'name': 'dichloromethane'}, 'tb')['engine_name'], 'ch2cl2')
        for spec, fam in (({'model': 'smd', 'eps': 10.0}, 'ab_initio'), ({'model': 'smd'}, 'tb'),
                          ({'model': 'cosmo', 'name': 'water'}, 'ab_initio'), ({'model': 'gbsa', 'name': 'phenol'}, 'tb'),
                          ({'model': 'pcm', 'name': 'yok-boyle-cozucu'}, 'ab_initio'), ({'model': 'pcm', 'eps': 0.5}, 'ab_initio')):
            with self.assertRaises(QMError, msg=str(spec)):
                solvent.resolve(spec, fam)

    def test_pcm_matches_direct(self):
        from pyscf import scf
        for model, method in (('pcm', 'IEF-PCM'), ('cpcm', 'C-PCM')):
            mf = scf.RHF(_pyscf_mol(WATER, '6-31g*')).PCM()
            mf.with_solvent.method = method
            mf.with_solvent.eps = 78.3553
            mf.with_solvent.verbose = 0
            ref = mf.run(conv_tol=1e-12).e_tot
            eng = make(_ctx(), normalize({'method': 'hf', 'basis': '6-31g*', 'df': False, 'scf': {'conv': 'verytight'}}),
                       _mol(WATER), {'model': model, 'name': 'water'})
            e, _ = eng.energy_gradient(_mol(WATER).coords, need_grad=False)
            self.assertAlmostEqual(e, ref, places=8)

    def test_smd_water_solvation(self):
        """B3LYP/6-31G(d) SMD(su), su molekülü, gaz geometrisinde dikey ΔG_çöz.

        (a) SMD'nin derlenmiş özgün uygulamasıyla aynı ayarda: −8.1835 kcal/mol (±0.02);
        (b) deney −6.31 kcal/mol (Marenich vd. 2009 veri kümesi), model hatası payıyla ±2.0.
        """
        lv = {'method': 'dft', 'xc': 'b3lyp', 'basis': '6-31g*', 'df': False, 'scf': {'conv': 'verytight'}}
        code, _, res, _, err = run_job({'molecule': mol(), 'steps': [
            {'type': 'sp', 'level': lv, 'solvent': {'model': 'smd', 'name': 'water'}}]})
        self.assertEqual(code, 0, err[-2000:])
        st = res['steps'][0]
        self.assertEqual(st['solvation']['kind'], 'total')
        dg = st['solvation']['dG_kcal']
        self.assertAlmostEqual(dg, -8.1835, delta=0.02)
        self.assertAlmostEqual(dg, -6.31, delta=2.0)
        self.assertEqual(st['solvent']['model'], 'smd')

    def test_smd_cds_reference_values(self):
        """CDS terimi, özgün uygulamayla aynı geometride (kcal/mol, ±0.05)."""
        from pyscf.solvent._solvent_data import solvent_db
        ref = [  # (çözücü, molekül, CDS kcal/mol) — derlenmiş özgün uygulamanın değerleri
            ('water', 'methanol', 2.5364), ('water', 'acetonitrile', 3.9679), ('water', 'nitromethane', 4.9528),
            ('water', 'benzene', 2.6876), ('toluene', 'methanol', -0.3068), ('toluene', 'h2o2', -1.7278),
            ('ethanol', 'formamide', 2.8593), ('dimethylsulfoxide', 'h3po4', -3.3321),
            ('chloroform', 'ch3cl', -0.8994), ('ethanol', 'tma', -0.6468),
        ]
        geo = _smd_test_geometries()
        for solv, name, e_ref in ref:
            z, x = geo[name]
            e, g, _ = smd_cds.cds(z, x, solvent_db[solv], solv == 'water')
            self.assertAlmostEqual(e, e_ref, delta=0.05, msg=f'{solv}/{name}')

    def test_smd_cds_gradient(self):
        from pyscf.solvent._solvent_data import solvent_db
        z, x = _smd_test_geometries()['tma']
        for solv in ('water', 'ethanol'):
            e, g, _ = smd_cds.cds(z, x, solvent_db[solv], solv == 'water')
            h = 1e-4
            fd = np.zeros_like(x)
            for a in range(len(z)):
                for k in range(3):
                    xp, xm = x.copy(), x.copy()
                    xp[a, k] += h
                    xm[a, k] -= h
                    fd[a, k] = (smd_cds.cds(z, xp, solvent_db[solv], solv == 'water', gradient=False)[0]
                                - smd_cds.cds(z, xm, solvent_db[solv], solv == 'water', gradient=False)[0]) / (2 * h)
            np.testing.assert_allclose(g, fd, atol=1e-5)
            np.testing.assert_allclose(g.sum(0), 0.0, atol=1e-10)   # öteleme değişmezliği

    def test_smd_single_atom_area(self):
        """Tek atom: alan = 4π(r + 0.40)², CDS = σ·alan (C, su: 129.74 cal mol⁻¹ Å⁻²)."""
        from pyscf.solvent._solvent_data import solvent_db
        e, _, area = smd_cds.cds([6], np.zeros((1, 3)), solvent_db['water'], True)
        self.assertAlmostEqual(area[0], 4 * np.pi * 2.10 ** 2, places=8)
        self.assertAlmostEqual(e, 129.74 * 4 * np.pi * 2.10 ** 2 / 1000, places=8)

    def test_solvent_hessian_numeric_matches_analytic_reference(self):
        """Örtük çözücülü Hessian analitik gradyanların sayısal türevi; HF/6-31G su.

        Karşılaştırma değerleri kitaplığın kendi analitik PCM ve SMD Hessian'ıyla (aynı ayar, aynı CDS)
        bir kez hesaplanmıştır: sayısal türevin hatası ±1 cm⁻¹ içinde kalmalı."""
        lv = {'method': 'hf', 'basis': '6-31g', 'df': False, 'scf': {'conv': 'verytight'}}
        ref = {'pcm': (1798.6122, 3912.8457, 3999.4523), 'smd': (1799.7545, 3910.8416, 3993.6007)}
        for model, sv in (('pcm', {'model': 'pcm', 'eps': 78.3553}), ('smd', {'model': 'smd', 'name': 'water'})):
            code, _, res, _, err = _freq_job(WATER, lv, {'solvation_energy': False}, solvent_spec=sv)
            self.assertEqual(code, 0, err[-2000:])
            st = res['steps'][0]
            self.assertEqual(st['hessian'], 'numeric')
            self.assertIn('sayısal türev', st['hessian_note'])
            np.testing.assert_allclose(st['freqs_cm'], ref[model], atol=1.0, err_msg=model)
        code, ev, _, _, _ = _freq_job(WATER, lv, {'hessian': 'analytic', 'solvation_energy': False},
                                      solvent_spec={'model': 'pcm', 'name': 'water'})
        self.assertNotEqual(code, 0)
        self.assertEqual(next(e for e in ev if e.get('ev') == 'error')['code'], 'E_UNSUP')

    def test_smd_electrostatics_match_reference(self):
        """SMD = IEF-PCM + SMD Coulomb yarıçapları (590 nokta/küre) + CDS.

        Elektrostatik kısmın kaynağı: kitaplığın kendi SMD uygulamasıyla aynı geometri ve ayarda bir kez
        hesaplanmış değerler (Eh, ±1e-8). Üç durum: suda su (O yarıçapı 1.52 Å), toluende metanol
        (α = 0 → O yarıçapı 2.294 Å) ve kloroformda bromometan (SMD18 Br yarıçapı)."""
        meoh = [['C', -0.0466, 0.6626, 0.0], ['O', -0.0466, -0.7577, 0.0], ['H', -1.0828, 0.9811, 0.0],
                ['H', 0.4428, 1.0745, 0.8924], ['H', 0.4428, 1.0745, -0.8924], ['H', 0.8659, -1.0711, 0.0]]
        ch3br = [['C', 0, 0, -0.9475], ['Br', 0, 0, 0.9875], ['H', 0, 1.0283, -1.2939],
                 ['H', 0.8905, -0.5141, -1.2939], ['H', -0.8905, -0.5141, -1.2939]]
        hf = {'method': 'hf', 'basis': '6-31g*', 'df': False, 'scf': {'conv': 'verytight'}}
        b3 = {'method': 'dft', 'xc': 'b3lyp', 'basis': '6-31g*', 'df': False, 'grid': 3, 'disp': 'none',
              'scf': {'conv': 'verytight'}}
        cases = ((WATER, 'water', b3, -76.4221480636778), (meoh, 'toluene', hf, -115.03596161371489),
                 (ch3br, 'chloroform', hf, -2611.717319405003))
        for atoms, solv, lv, e_ref in cases:
            eng = make(_ctx(), normalize(lv), _mol(atoms), {'model': 'smd', 'name': solv}, {})
            e, _ = eng.energy_gradient(_mol(atoms).coords, need_grad=False)
            self.assertAlmostEqual(e - eng.e_cds, e_ref, delta=1e-8, msg=solv)
            self.assertNotEqual(eng.e_cds, 0.0)
        r = smd_cds.coulomb_radii_ang(0.0)
        self.assertAlmostEqual(r[8], 1.52 + 1.8 * 0.43, places=12)
        self.assertAlmostEqual(smd_cds.coulomb_radii_ang(0.82)[8], 1.52, places=12)
        self.assertEqual((r[1], r[6], r[7], r[35], r[53]), (1.20, 1.85, 1.89, 2.60, 2.74))

    def test_smd_gradient_matches_finite_difference(self):
        """SMD toplam gradyanı (elektrostatik + CDS) = enerjinin merkezi farkı (±2e-6 Eh/bohr)."""
        from molview_qm.units import ANG_BOHR
        lv = normalize({'method': 'hf', 'basis': 'sto-3g', 'df': False, 'scf': {'conv': 'verytight'}})
        m = _mol([['O', 0.0, 0.05, 0.1173], ['H', 0.0, 0.7572, -0.4692], ['H', 0.02, -0.7772, -0.4692]])
        eng = make(_ctx(), lv, m, {'model': 'smd', 'name': 'ethanol'}, {})
        x0 = np.array(m.coords, dtype=float)
        _, g = eng.energy_gradient(x0)
        h = 1e-3  # Å
        fd = np.zeros_like(g)
        for a in range(3):
            for k in range(3):
                xp, xm = x0.copy(), x0.copy()
                xp[a, k] += h
                xm[a, k] -= h
                fd[a, k] = (eng.energy_gradient(xp, need_grad=False)[0]
                            - eng.energy_gradient(xm, need_grad=False)[0]) / (2 * h * ANG_BOHR)
        np.testing.assert_allclose(g, fd, atol=2e-6)

    def test_no_gpl_module_loaded(self):
        """Sürücü süreci, kitaplığın GPL lisanslı çözücü modüllerini hiç yüklemez (SMD, PCM, Hessian)."""
        import subprocess
        import json
        code = (
            'import json, sys, tempfile\n'
            f'sys.path.insert(0, {os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "driver")!r})\n'
            'from molview_qm import isolation\n'
            'from molview_qm.job import run_job\n'
            'from molview_qm import progress\n'
            'progress.redirect_stdout()\n'
            'd = tempfile.mkdtemp()\n'
            'lv = {"method": "hf", "basis": "sto-3g", "df": False}\n'
            'job = {"schema": 1, "resources": {"threads": 2, "memMB": 2000}, "molecule": {"atoms": '
            '[["O", 0, 0, 0.1173], ["H", 0, 0.7572, -0.4692], ["H", 0, -0.7572, -0.4692]], "charge": 0, "mult": 1}, '
            '"steps": [{"type": "opt", "level": lv, "solvent": {"model": "smd", "name": "water"}}, '
            '{"type": "freq", "level": lv, "solvent": {"model": "pcm", "name": "water"}, "options": {"raman": True}}, '
            '{"type": "sp", "level": lv, "solvent": {"model": "ddcosmo", "name": "water"}}]}\n'
            'open(d + "/job.json", "w").write(json.dumps(job))\n'
            'run_job(d + "/job.json")\n'
            'sys.stderr.write("GPL=" + json.dumps(isolation.loaded_gpl_modules()) + "\\n")\n'
        )
        # Denetimin kendisi: tarayıcı gerçek GPL başlığını tanıyor mu (pakette dosya duruyor)
        import importlib.util
        from molview_qm import isolation
        spec = importlib.util.find_spec('pyscf')
        smd_py = os.path.join(os.path.dirname(spec.origin), 'solvent', 'smd.py')
        if os.path.exists(smd_py):
            self.assertTrue(isolation._is_gpl(smd_py))
        self.assertFalse(isolation._is_gpl(os.path.join(os.path.dirname(spec.origin), 'solvent', 'pcm.py')))
        py = sys.executable
        r = subprocess.run([py, '-I', '-X', 'utf8', '-c', code], capture_output=True, encoding='utf-8', errors='replace', timeout=1200)
        line = [x for x in r.stderr.splitlines() if x.startswith('GPL=')]
        self.assertTrue(line, r.stderr[-3000:])
        self.assertEqual(json.loads(line[-1][4:]), [])

    def test_alpb_water(self):
        """GFN2/ALPB(su): sürücü = doğrudan kitaplık çağrısı = ikili program (iki bağımsız uygulama).

        Modelin kendi değeri su molekülü için −9.07 kcal/mol (deney −6.31; modelin bu molekülde bilinen
        sapması). Eğilim denetimi: su ve benzen suda çözünmeyi sever (ΔG < 0), metan sevmez (ΔG > 0;
        deney +2.0)."""
        from tblite.interface import Calculator
        from molview_qm.units import ANG_BOHR
        nums = np.array([8, 1, 1])
        xyz = np.array([a[1:] for a in WATER]) * ANG_BOHR
        c = Calculator('GFN2-xTB', nums, xyz)
        c.set('verbosity', 0)
        c.add('alpb-solvation', 'water')
        e_ref = c.singlepoint().get('energy')
        sv = {'model': 'alpb', 'name': 'water'}
        dg = {}
        for name, atoms in (('water', WATER), ('benzene', BENZENE), ('methane', METHANE)):
            for engine in ('library', 'binary'):
                code, _, res, _, err = run_job({'molecule': mol(atoms), 'steps': [
                    {'type': 'sp', 'level': {'method': 'gfn2'}, 'options': {'engine': engine}, 'solvent': sv}]})
                self.assertEqual(code, 0, err[-2000:])
                st = res['steps'][0]
                if name == 'water' and engine == 'library':
                    self.assertAlmostEqual(st['energy']['total_Eh'], e_ref, places=8)
                dg[name, engine] = st['solvation']['dG_kcal']
            self.assertAlmostEqual(dg[name, 'library'], dg[name, 'binary'], delta=1e-3)
        self.assertAlmostEqual(dg['water', 'library'], -9.072, delta=0.01)
        self.assertLess(dg['water', 'library'], -3.0)
        self.assertLess(dg['benzene', 'library'], 0.0)
        self.assertGreater(dg['methane', 'library'], 0.0)

    def test_gbsa_and_binary_alpb(self):
        for lv, sv in (({'method': 'gfn2'}, {'model': 'gbsa', 'name': 'benzene'}),
                       ({'method': 'gfnff'}, {'model': 'alpb', 'name': 'water'})):
            code, _, res, _, err = run_job({'molecule': mol(), 'steps': [{'type': 'sp', 'level': lv, 'solvent': sv}]})
            self.assertEqual(code, 0, err[-2000:])
            self.assertLess(res['steps'][0]['solvation']['dG_kcal'], 0.0)

    def test_mopac_cosmo(self):
        """PM7/COSMO(ε=78.36) su: oluşum ısısı gazdan düşük (elektrostatik çözme −3 ile −12 kcal/mol)."""
        code, _, res, _, err = run_job({'molecule': mol(), 'steps': [
            {'type': 'sp', 'level': {'method': 'pm7'}, 'solvent': {'model': 'cosmo', 'name': 'water'}}]})
        self.assertEqual(code, 0, err[-2000:])
        dg = res['steps'][0]['solvation']['dG_kcal']
        self.assertTrue(-12.0 < dg < -3.0, dg)
        self.assertEqual(res['steps'][0]['solvation']['kind'], 'electrostatic')

    def test_js_solvent_table_matches_engine(self):
        """Arayüzdeki çözücü listesi (js/data/solvents.js) = motorun SMD tablosu + sürücünün ALPB/GBSA eşlemesi."""
        import json
        import re
        from pyscf.solvent._solvent_data import solvent_db
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        with open(os.path.join(root, 'js', 'data', 'solvents.js'), encoding='utf-8') as f:
            rows = [json.loads(m) for m in re.findall(r'^\s+(\{"key".*\}),?$', f.read(), re.M)]
        self.assertEqual(sorted(r['key'] for r in rows), sorted(k for k in solvent_db if k))
        for r in rows:
            self.assertAlmostEqual(r['eps'], solvent_db[r['key']][5], places=4)
            self.assertEqual(r['alpb'], r['key'] in solvent.ALPB)
            self.assertEqual(r['gbsa'], r['key'] in solvent.GBSA)
            self.assertTrue(r['tr'])

    def test_wrong_family_errors(self):
        for lv, sv in (({'method': 'gfn2'}, {'model': 'smd', 'name': 'water'}),
                       ({'method': 'hf', 'basis': 'sto-3g'}, {'model': 'alpb', 'name': 'water'}),
                       ({'method': 'pm7'}, {'model': 'pcm', 'name': 'water'})):
            code, ev, _, _, _ = run_job({'molecule': mol(), 'steps': [{'type': 'sp', 'level': lv, 'solvent': sv}]})
            self.assertNotEqual(code, 0)
            self.assertEqual(next(e for e in ev if e.get('ev') == 'error')['code'], 'E_UNSUP')


def _smd_test_geometries():
    """CDS başvuru değerlerinin hesaplandığı geometriler (Å)."""
    def methyl(c, away, b=1.09):
        a = np.array(away, float)
        a /= np.linalg.norm(a)
        p = np.cross(a, [0.3, 0.5, 0.8])
        p /= np.linalg.norm(p)
        q = np.cross(a, p)
        t = np.radians(70.5)
        return [np.array(c) + b * (-a * np.cos(t) + np.sin(t) * (np.cos(2 * np.pi * k / 3) * p
                                                                  + np.sin(2 * np.pi * k / 3) * q)) for k in range(3)]
    g = {}
    g['methanol'] = [(6, (0, 0, 0)), (8, (1.43, 0, 0)), (1, (1.75, 0.9, 0))] + [(1, h) for h in methyl((0, 0, 0), (1, 0, 0))]
    g['acetonitrile'] = [(6, (0, 0, 0)), (6, (1.46, 0, 0)), (7, (2.62, 0, 0))] + [(1, h) for h in methyl((0, 0, 0), (1, 0, 0))]
    g['nitromethane'] = ([(6, (0, 0, 0)), (7, (1.49, 0, 0)), (8, (2.08, 1.07, 0)), (8, (2.08, -1.07, 0))]
                         + [(1, h) for h in methyl((0, 0, 0), (1, 0, 0))])
    g['formamide'] = [(6, (0, 0, 0)), (8, (-0.6, 1.05, 0)), (7, (1.36, 0, 0)), (1, (-0.55, -0.95, 0)),
                      (1, (1.9, 0.85, 0)), (1, (1.86, -0.88, 0))]
    g['h2o2'] = [(8, (0, 0.73, 0)), (8, (0, -0.73, 0)), (1, (0.9, 0.9, 0.3)), (1, (-0.9, -0.9, 0.3))]
    g['h3po4'] = [(15, (0, 0, 0)), (8, (0, 0, 1.48)), (8, (1.5, 0, -0.5)), (8, (-0.75, 1.3, -0.5)),
                  (8, (-0.75, -1.3, -0.5)), (1, (2.2, 0.6, -0.3)), (1, (-1.6, 1.4, -0.1)), (1, (-0.3, -2.1, -0.3))]
    g['ch3cl'] = [(6, (0, 0, 0)), (17, (1.78, 0, 0))] + [(1, h) for h in methyl((0, 0, 0), (1, 0, 0))]
    ang = np.radians(np.arange(6) * 60)
    g['benzene'] = ([(6, (1.39 * np.cos(a), 1.39 * np.sin(a), 0)) for a in ang]
                    + [(1, (2.48 * np.cos(a), 2.48 * np.sin(a), 0)) for a in ang])
    g['tma'] = [(7, (0, 0, 0.35))]
    for a in np.radians([0, 120, 240]):
        c = (1.45 * np.cos(a), 1.45 * np.sin(a), -0.1)
        g['tma'].append((6, c))
    for a in np.radians([0, 120, 240]):
        c = (1.45 * np.cos(a), 1.45 * np.sin(a), -0.1)
        g['tma'] += [(1, h) for h in methyl(c, (-np.cos(a), -np.sin(a), 0.3))]
    return {k: (np.array([a for a, _ in v]), np.array([p for _, p in v], dtype=float)) for k, v in g.items()}


@unittest.skipUnless(SLOW, 'uzun test: MOLVIEW_SLOW_TESTS=1')
class Slow(_Quiet):
    def test_benzene_lowest_mode(self):
        """B3LYP/def2-SVP benzen, ölçülen başvuru 406.7 cm⁻¹ (iki katlı e2u), ±0.5."""
        code, _, res, _, err = _freq_job(BENZENE, {'method': 'dft', 'xc': 'b3lyp', 'basis': 'def2-svp'})
        self.assertEqual(code, 0, err[-2000:])
        f = res['steps'][0]['freqs_cm']
        self.assertAlmostEqual(f[0], 406.7, delta=0.5)
        self.assertAlmostEqual(f[1], 406.7, delta=0.5)
        self.assertEqual(res['steps'][0]['thermo']['point_group'], 'D6h')


if __name__ == '__main__':
    unittest.main()
