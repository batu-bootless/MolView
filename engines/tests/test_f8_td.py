"""F8 — uyarılmış durumlar: TDA/TDDFT, EOM-CCSD, ADC, ECD, NTO, fark/geçiş yoğunluğu, S1 iyileştirme.

Kaynak aralıkları:
- Formaldehit n→π* (¹A₂): deney dikey ≈ 4,0 eV (Clouthier & Ramsay 1983); B3LYP 3,8–4,1 eV;
  simetri gereği yasak (f ≈ 0).
- Benzen S1 (¹B₂u): B3LYP/def2-SVP TDA 5,51 eV (bu yol haritasında aynı ayarla ölçüldü); deney 4,90 eV.
- Etilen π→π* (V, ¹B₁u): deney 7,66 eV; EOM-CCSD yaygın temel setlerle 7,9–8,2 eV
  (Schreiber ve ark. 2008, J. Chem. Phys. 128, 134110; TBE 7,80).
- Formaldehit S1 minimumu piramittir: düzlem dışı açı ≈ 30–35° (deney 33,6°; Jensen & Bunker 1982).
"""
import math
import os
import sys
import unittest

import numpy as np

from helpers import WATER, mol, run_job

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver'))

from molview_qm.tasks.td import meci_penalty  # noqa: E402

FORM = [['C', 0.0, 0.0, 0.0], ['O', 0.0, 0.0, 1.205], ['H', 0.0, 0.94, -0.587], ['H', 0.0, -0.94, -0.587]]
BENZENE = [['C', 0.0, 1.3970, 0.0], ['C', 1.2098, 0.6985, 0.0], ['C', 1.2098, -0.6985, 0.0],
           ['C', 0.0, -1.3970, 0.0], ['C', -1.2098, -0.6985, 0.0], ['C', -1.2098, 0.6985, 0.0],
           ['H', 0.0, 2.4810, 0.0], ['H', 2.1486, 1.2405, 0.0], ['H', 2.1486, -1.2405, 0.0],
           ['H', 0.0, -2.4810, 0.0], ['H', -2.1486, -1.2405, 0.0], ['H', -2.1486, 1.2405, 0.0]]
ETHYLENE = [['C', 0.0, 0.0, 0.6695], ['C', 0.0, 0.0, -0.6695], ['H', 0.0, 0.9289, 1.2321],
            ['H', 0.0, -0.9289, 1.2321], ['H', 0.0, 0.9289, -1.2321], ['H', 0.0, -0.9289, -1.2321]]
# (R)-metiloksiran (yaklaşık); ayna görüntüsü z → −z ile (S)
OXIRANE = [['C', 0.0, 0.0, 0.0], ['C', 1.47, 0.0, 0.0], ['O', 0.735, 1.23, 0.0], ['C', -0.88, -0.45, 1.15],
           ['H', -0.43, -0.43, -0.91], ['H', 1.90, -0.43, -0.91], ['H', 2.00, 0.20, 0.93],
           ['H', -1.90, -0.10, 0.95], ['H', -0.52, -0.02, 2.09], ['H', -0.88, -1.54, 1.23]]
B3 = {'method': 'dft', 'xc': 'b3lyp', 'basis': 'def2-svp', 'disp': 'none'}
HF = {'method': 'hf', 'basis': '6-31g'}


def _ok(test, code, res, err):
    test.assertEqual(code, 0, (res or {}).get('error') or err[-2000:])


def _td(atoms, level, **opts):
    code, ev, res, d, err = run_job({'molecule': mol(atoms), 'steps': [{'type': 'td', 'level': level, 'options': opts}]})
    return code, ev, res, d, err


def _states(res, spin=None):
    st = res['steps'][0]['excited']['states']
    return [s for s in st if spin is None or s['spin'] == spin]


def _read_cube(path):
    with open(path, encoding='utf-8') as f:
        lines = f.read().split('\n')
    nat, *org = lines[2].split()
    nat = abs(int(nat))
    ax = [lines[3 + k].split() for k in range(3)]
    n = [int(a[0]) for a in ax]
    h = [float(ax[k][1 + k]) for k in range(3)]
    origin = np.array([float(x) for x in org[:3]])
    vals = np.array(' '.join(lines[6 + nat:]).split(), dtype=float).reshape(n)
    return origin, h, n, vals


class TDDFTTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.code, cls.ev, cls.res, cls.dir, cls.err = _td(
            FORM, dict(B3, df=False, scf={'conv': 'tight'}), kind='tddft', nstates=4, spin='both', nto_states=2,
            density_states=[2], cube_grid='medium')

    def test_formaldehyde_n_pi(self):
        _ok(self, self.code, self.res, self.err)
        s1 = _states(self.res, 'singlet')[0]
        self.assertEqual(s1['label'], 'S1')
        self.assertTrue(3.6 <= s1['E_eV'] <= 4.2, s1['E_eV'])
        self.assertLess(s1['f'], 1e-4)
        self.assertAlmostEqual(s1['nm'], 1239.84198 / s1['E_eV'], 6)
        # n (HOMO 8) → π* (LUMO 9)
        self.assertEqual((s1['transitions'][0]['from'], s1['transitions'][0]['to']), (8, 9))
        self.assertGreater(s1['transitions'][0]['weight'], 95)
        t1 = _states(self.res, 'triplet')[0]
        self.assertLess(t1['E_eV'], s1['E_eV'])
        self.assertEqual(t1['f'], 0.0)
        self.assertTrue(any(e['ev'] == 'td' for e in self.ev))

    def test_matches_direct_engine(self):
        from pyscf import dft, gto
        m = gto.M(atom=[[a[0], tuple(a[1:])] for a in FORM], basis='def2-svp', verbose=0)
        mf = dft.RKS(m, xc='b3lyp')
        mf.grids.level = self.res['steps'][0]['level']['grid']
        mf.conv_tol = 1e-10
        mf.run()
        td = mf.TDDFT()
        td.nstates = 4
        td.conv_tol = 1e-7
        td.kernel()
        mine = [s['E_Eh'] for s in _states(self.res, 'singlet')]
        for a, b in zip(mine, td.e):
            self.assertAlmostEqual(a, b, delta=1e-6)
        f = td.oscillator_strength()
        for s, fb in zip(_states(self.res, 'singlet'), f):
            self.assertAlmostEqual(s['f'], fb, delta=1e-6)

    def test_nto_files(self):
        x = self.res['steps'][0]['excited']
        self.assertEqual([n['state'] for n in x['nto']], ['S1', 'S2'])
        self.assertGreater(x['nto'][0]['weights'][0], 0.99)
        self.assertAlmostEqual(sum(x['nto'][0]['weights']), 1.0, delta=1e-3)
        with open(os.path.join(self.dir, 'nto-S1.molden'), encoding='utf-8') as f:
            txt = f.read()
        self.assertIn('[MO]', txt)
        c = x['nto'][0]['cubes']
        _, h, _, hole = _read_cube(os.path.join(self.dir, c['hole']))
        _, _, _, part = _read_cube(os.path.join(self.dir, c['particle']))
        dv = h[0] * h[1] * h[2]
        self.assertAlmostEqual((hole * hole).sum() * dv, 1.0, delta=0.03)   # normlu orbitaller
        self.assertAlmostEqual((part * part).sum() * dv, 1.0, delta=0.03)
        self.assertLess(abs((hole * part).sum() * dv), 0.03)                # birbirine dik

    def test_density_cubes(self):
        x = self.res['steps'][0]['excited']
        names = {c['kind']: c['name'] for c in x['cubes']}
        o, h, n, dr = _read_cube(os.path.join(self.dir, names['diff_density']))
        dv = h[0] * h[1] * h[2]
        self.assertLess(abs(dr.sum() * dv), 0.02)                   # ∫Δρ = 0
        moved = 0.5 * np.abs(dr).sum() * dv
        self.assertTrue(0.5 < moved < 1.2, moved)                   # yaklaşık bir elektron yer değiştirir
        o, h, n, tr = _read_cube(os.path.join(self.dir, names['transition_density']))
        ax = [o[k] + h[k] * np.arange(n[k]) for k in range(3)]
        g = np.meshgrid(*ax, indexing='ij')
        dip = np.array([(tr * g[k]).sum() * dv for k in range(3)])
        ref = np.array(_states(self.res, 'singlet')[1]['tdm_au'])
        # transition_dipole işareti fazdan bağımsız değildir; büyüklük ve doğrultu karşılaştırılır
        self.assertAlmostEqual(abs(dip @ ref) / (np.linalg.norm(dip) * np.linalg.norm(ref)), 1.0, delta=0.02)
        self.assertAlmostEqual(np.linalg.norm(dip), np.linalg.norm(ref), delta=0.05 * np.linalg.norm(ref))


class BenzeneTests(unittest.TestCase):
    def test_tda_s1(self):
        code, ev, res, d, err = _td(BENZENE, dict(B3, df=True), kind='tda', nstates=3, nto_states=0)
        _ok(self, code, res, err)
        s1 = _states(res, 'singlet')[0]
        self.assertAlmostEqual(s1['E_eV'], 5.51, delta=0.01)
        self.assertLess(s1['f'], 1e-4)                               # ¹B₂u: simetri yasak
        self.assertEqual(res['steps'][0]['excited']['method_label'], 'TDA')


class ECDTests(unittest.TestCase):
    def test_enantiomers_opposite_rotatory_strengths(self):
        mirror = [[a[0], a[1], a[2], -a[3]] for a in OXIRANE]
        out = []
        for atoms in (OXIRANE, mirror):
            code, ev, res, d, err = _td(atoms, HF, kind='tda', nstates=4, nto_states=0)
            _ok(self, code, res, err)
            out.append(_states(res, 'singlet'))
        self.assertEqual(out[0][0]['label'], 'S1')
        big = 0
        for a, b in zip(*out):
            self.assertAlmostEqual(a['E_eV'], b['E_eV'], delta=1e-6)
            self.assertAlmostEqual(a['f'], b['f'], delta=1e-8)
            for key in ('R_length', 'R_velocity'):
                self.assertAlmostEqual(a[key], -b[key], delta=1e-4 + 1e-5 * abs(a[key]))
            big = max(big, abs(a['R_velocity']))
        self.assertGreater(big, 0.5)                                 # 10⁻⁴⁰ cgs; gözlenebilir büyüklükte
        self.assertEqual(out[0][0].get('spin'), 'singlet')


class CorrelatedTests(unittest.TestCase):
    def test_ethylene_eom_ccsd(self):
        code, ev, res, d, err = _td(ETHYLENE, {'method': 'hf', 'basis': '6-31+g(d)'}, kind='eom-ccsd', nstates=4)
        _ok(self, code, res, err)
        st = _states(res)
        bright = max(st, key=lambda s: s['f'] or 0)
        self.assertGreater(bright['f'], 0.1)
        self.assertTrue(7.5 <= bright['E_eV'] <= 8.5, bright['E_eV'])
        self.assertEqual(res['steps'][0]['excited']['method_label'], 'EOM-CCSD')

    def test_adc2_matches_direct(self):
        code, ev, res, d, err = _td(WATER, {'method': 'hf', 'basis': '6-31g', 'df': False, 'scf': {'conv': 'tight'}}, kind='adc2', nstates=3)
        _ok(self, code, res, err)
        from pyscf import adc, gto, scf
        m = gto.M(atom=[[a[0], tuple(a[1:])] for a in WATER], basis='6-31g', verbose=0)
        mf = scf.RHF(m)
        mf.conv_tol = 1e-10
        mf.run()
        a = adc.ADC(mf)
        a.verbose = 0
        a.method = 'adc(2)'
        a.method_type = 'ee'
        r = a.kernel(nroots=3)
        for s, e, f in zip(_states(res), r[0], r[2]):
            self.assertAlmostEqual(s['E_Eh'], e, delta=1e-6)
            self.assertAlmostEqual(s['f'], f, delta=1e-6)

    def test_open_shell_unrestricted(self):
        oh = [['O', 0.0, 0.0, 0.0], ['H', 0.0, 0.0, 0.97]]
        code, ev, res, d, err = run_job({'molecule': mol(oh, mult=2), 'steps': [
            {'type': 'td', 'level': {'method': 'hf', 'basis': '6-31g'}, 'options': {'kind': 'tda', 'nstates': 3}}]})
        _ok(self, code, res, err)
        x = res['steps'][0]['excited']
        self.assertEqual(x['spin'], 'unrestricted')
        self.assertEqual(x['states'][0]['label'], 'E1')
        self.assertNotIn('nto', x)


class ValidationTests(unittest.TestCase):
    def _err(self, atoms, level, **opts):
        code, ev, res, d, err = _td(atoms, level, **opts)
        self.assertNotEqual(code, 0)
        return res['error']['code']

    def test_semiempirical_rejected(self):
        self.assertEqual(self._err(WATER, {'method': 'gfn2'}), 'E_UNSUP')

    def test_correlated_needs_hf(self):
        self.assertEqual(self._err(WATER, dict(B3, basis='sto-3g'), kind='eom-ccsd', nstates=2), 'E_UNSUP')

    def test_state_limits(self):
        self.assertEqual(self._err(WATER, HF, nstates=0), 'E_INPUT')
        self.assertEqual(self._err(WATER, HF, kind='adc2', nstates=20), 'E_INPUT')
        self.assertEqual(self._err(WATER, HF, kind='magic'), 'E_INPUT')
        self.assertEqual(self._err(WATER, HF, nstates=3, density_states=[5]), 'E_INPUT')

    def test_solvent_opt_rejected(self):
        code, ev, res, d, err = run_job({'molecule': mol(FORM), 'steps': [
            {'type': 'td', 'level': HF, 'solvent': {'model': 'pcm', 'name': 'water'},
             'options': {'kind': 'tda', 'nstates': 2, 'opt_root': 1}}]})
        self.assertNotEqual(code, 0)
        self.assertEqual(res['error']['code'], 'E_UNSUP')


class SolventTests(unittest.TestCase):
    def test_pcm_nonequilibrium(self):
        code, ev, res, d, err = run_job({'molecule': mol(FORM), 'steps': [
            {'type': 'td', 'level': dict(B3, df=True), 'solvent': {'model': 'pcm', 'name': 'water'},
             'options': {'kind': 'tda', 'nstates': 2, 'nto_states': 0}}]})
        _ok(self, code, res, err)
        x = res['steps'][0]['excited']
        self.assertTrue(x['solvent_nonequilibrium'])
        # n→π* polar çözücüde maviye kayar
        self.assertTrue(3.8 <= _states(res)[0]['E_eV'] <= 4.4)


class ExcitedOptTests(unittest.TestCase):
    def test_formaldehyde_s1_pyramidal(self):
        start = [list(a) for a in FORM]
        start[2][1 + 0] = 0.08          # H'leri düzlem dışına hafifçe it (simetriyi boz)
        start[3][1 + 0] = 0.08
        code, ev, res, d, err = run_job({'molecule': mol(start), 'steps': [
            {'type': 'td', 'level': dict(B3, df=True), 'options': {'kind': 'tda', 'nstates': 5, 'opt_root': 1,
                                                                    'nto_states': 0, 'maxcycles': 80}}]}, timeout=3000)
        _ok(self, code, res, err)
        st = res['steps'][0]
        o = st['excited_opt']
        self.assertTrue(o['converged'])
        a = {k: np.array(st['atoms'][k][1:4]) for k in range(4)}
        # O'nun H–C–H düzlemine göre açısı
        nrm = np.cross(a[2] - a[0], a[3] - a[0])
        nrm /= np.linalg.norm(nrm)
        co = (a[1] - a[0]) / np.linalg.norm(a[1] - a[0])
        oop = 90 - math.degrees(math.acos(abs(co @ nrm)))
        self.assertTrue(20 <= oop <= 45, oop)
        self.assertGreater(np.linalg.norm(a[1] - a[0]), 1.25)          # C–O uzar (π* dolar)
        self.assertLess(o['emission_eV'], o['absorption_eV'])
        self.assertGreater(o['stokes_eV'], 0.3)
        self.assertEqual(o['root'], 1)
        self.assertEqual(len(_states(res)), 5)                         # ara adımlarda daha az durum çözülür, sonuçta hepsi var
        self.assertIn('td-opt.xyz', [f['name'] for f in st['files']] + [o['trajectory']])


class PenaltyTests(unittest.TestCase):
    def test_meci_penalty_derivatives(self):
        for ei, ej in ((-1.0, -0.9), (-1.0, -0.999), (0.0, 0.05)):
            f, di, dj = meci_penalty(ei, ej)
            h = 1e-6
            self.assertAlmostEqual(di, (meci_penalty(ei + h, ej)[0] - meci_penalty(ei - h, ej)[0]) / (2 * h), 5)
            self.assertAlmostEqual(dj, (meci_penalty(ei, ej + h)[0] - meci_penalty(ei, ej - h)[0]) / (2 * h), 5)
        self.assertAlmostEqual(meci_penalty(-1.0, -1.0)[0], -1.0, 12)


if __name__ == '__main__':
    unittest.main()
