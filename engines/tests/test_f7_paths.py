"""F7 — tepkime yolları ve dinamik: kısıtlar, tarama, geçiş durumu, IRC, NEB, yansıtılmış frekanslar, MD.

Kaynak aralıkları:
- HCN ⇌ HNC (B3LYP/def2-SVP): geçiş durumunda tek sanal frekans (~1100i cm⁻¹ mertebesi), ileri
  engel ≈ 48 kcal/mol, izomerleşme enerjisi ≈ +15 kcal/mol (deneysel tahmin 14,8 ± 2; Pau & Hehre
  1982; yüksek düzey hesaplar 14–15 kcal/mol, Bowman ve ark. 1993).
- Etan dönme engeli: deney 2,9 kcal/mol (Pitzer 1951); hesaplar 2,5–3,2.
"""
import math
import os
import sys
import unittest

import numpy as np

from helpers import WATER, mol, run_job

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver'))

from molview_qm import constraints as C  # noqa: E402
from molview_qm.errors import QMError  # noqa: E402
from molview_qm.props.vib import harmonic  # noqa: E402
from molview_qm.tasks.md import _csvr_factor  # noqa: E402
from molview_qm.tasks.neb import idpp  # noqa: E402

HCN_TS = [['C', 0.0, 0.0, 0.0], ['N', 1.18, 0.0, 0.0], ['H', 0.55, 1.05, 0.0]]
HCN = [['C', 0.0, 0.0, 0.0], ['N', 1.16, 0.0, 0.0], ['H', -1.07, 0.0, 0.0]]
HNC = [['C', 0.0, 0.0, 0.0], ['N', 1.17, 0.0, 0.0], ['H', 2.17, 0.0, 0.0]]
ETHANE = [['C', 0, 0, 0.7646], ['C', 0, 0, -0.7646], ['H', 1.0188, 0, 1.1604], ['H', -0.5094, 0.8823, 1.1604],
          ['H', -0.5094, -0.8823, 1.1604], ['H', -1.0188, 0, -1.1604], ['H', 0.5094, -0.8823, -1.1604],
          ['H', 0.5094, 0.8823, -1.1604]]
B3 = {'method': 'dft', 'xc': 'b3lyp', 'basis': 'def2-svp', 'disp': 'none'}
GFN2 = {'method': 'gfn2'}


def _ok(test, code, res, err):
    test.assertEqual(code, 0, (res or {}).get('error') or err[-2000:])


def _dist(atoms, i, j):
    a, b = np.array(atoms[i][1:4]), np.array(atoms[j][1:4])
    return float(np.linalg.norm(a - b))


class ConstraintTests(unittest.TestCase):
    def test_parse_and_text(self):
        c = C.parse([{'type': 'distance', 'atoms': [0, 1]}, {'type': 'dihedral', 'atoms': [2, 0, 1, 5], 'value': 60},
                     {'type': 'atom', 'atoms': [3, 4, 5, 7]}], 8)
        t = C.to_text(c)
        self.assertIn('$freeze', t)
        self.assertIn('distance 1 2', t)
        self.assertIn('xyz 4-6,8', t)
        self.assertIn('$set\ndihedral 3 1 2 6 60.000000', t)

    def test_validation(self):
        with self.assertRaises(QMError):
            C.parse([{'type': 'angle', 'atoms': [0, 1]}], 3)
        with self.assertRaises(QMError):
            C.parse([{'type': 'distance', 'atoms': [0, 5]}], 3)
        with self.assertRaises(QMError):
            C.parse([{'type': 'distance', 'atoms': [0, 1], 'value': 50}], 3)
        with self.assertRaises(QMError):
            C.parse([{'type': 'distance', 'atoms': [1, 1]}], 3)

    def test_set_value_changes_only_target(self):
        x = np.array([a[1:4] for a in ETHANE], dtype=float)
        sym = [a[0] for a in ETHANE]
        y = C.set_value(sym, x, 'dihedral', [2, 0, 1, 5], 60.0)
        self.assertAlmostEqual(C.measure(y, 'dihedral', [2, 0, 1, 5]), 60.0, places=6)
        self.assertAlmostEqual(C.measure(y, 'distance', [0, 1]), C.measure(x, 'distance', [0, 1]), places=9)
        for i in (2, 3, 4):  # hareket etmeyen taraf
            np.testing.assert_allclose(y[i], x[i], atol=1e-12)
        y = C.set_value(sym, x, 'distance', [0, 1], 1.70)
        self.assertAlmostEqual(C.measure(y, 'distance', [0, 1]), 1.70, places=9)
        self.assertAlmostEqual(C.measure(y, 'distance', [1, 5]), C.measure(x, 'distance', [1, 5]), places=9)
        y = C.set_value(['O', 'H', 'H'], np.array([a[1:4] for a in WATER]), 'angle', [1, 0, 2], 120.0)
        self.assertAlmostEqual(C.measure(y, 'angle', [1, 0, 2]), 120.0, places=6)

    def test_kabsch(self):
        rng = np.random.default_rng(3)
        x = rng.normal(size=(6, 3))
        th = 0.7
        r = np.array([[math.cos(th), -math.sin(th), 0], [math.sin(th), math.cos(th), 0], [0, 0, 1]])
        y = x @ r.T + [1.0, -2.0, 0.5]
        out, rmsd = C.kabsch(x, y)
        self.assertLess(rmsd, 1e-10)
        np.testing.assert_allclose(out, x, atol=1e-10)


class IdppTests(unittest.TestCase):
    def test_endpoints_and_distances(self):
        xa = np.array([a[1:4] for a in HCN], dtype=float)
        xb = np.array([a[1:4] for a in HNC], dtype=float)
        band = idpp(xa, xb, 5)
        self.assertEqual(len(band), 7)
        np.testing.assert_allclose(band[0], xa)
        np.testing.assert_allclose(band[-1], xb)
        # Ortadaki görüntüde C–N uzaklığı uçların ortalamasına yakın, H hiçbir atomun içine girmiyor
        mid = band[3]
        self.assertAlmostEqual(np.linalg.norm(mid[0] - mid[1]), 1.165, delta=0.05)
        for img in band[1:-1]:
            self.assertGreater(np.linalg.norm(img[2] - img[0]), 0.8)
            self.assertGreater(np.linalg.norm(img[2] - img[1]), 0.8)


class ConstrainedOptTests(unittest.TestCase):
    def test_frozen_angle_and_atom(self):
        cons = [{'type': 'angle', 'atoms': [1, 0, 2], 'value': 120.0}, {'type': 'atom', 'atoms': [0]}]
        code, _ev, res, _d, err = run_job({'molecule': mol(WATER), 'steps': [
            {'type': 'opt', 'level': GFN2, 'options': {'constraints': cons}}]})
        _ok(self, code, res, err)
        st = res['steps'][0]
        self.assertTrue(st['converged'])
        self.assertAlmostEqual(st['constraints'][0]['final'], 120.0, delta=0.05)
        self.assertIsNone(st['constraints'][1]['final'])
        self.assertEqual(st['optimizer'], 'internal')


class ScanTests(unittest.TestCase):
    def test_ethane_rigid_and_relaxed(self):
        coord = {'type': 'dihedral', 'atoms': [2, 0, 1, 5], 'start': 180, 'end': 120, 'points': 3}
        code, _ev, res, _d, err = run_job({'molecule': mol(ETHANE), 'steps': [
            {'type': 'scan', 'level': B3, 'options': {'mode': 'rigid', 'coordinates': [coord]}}]})
        _ok(self, code, res, err)
        sc = res['steps'][0]['scan']
        b = sc['rel_kcal'][2][0] - sc['rel_kcal'][0][0]
        self.assertGreater(b, 2.5)   # deney 2,9 kcal/mol
        self.assertLess(b, 3.4)      # rijit tarama gevşek engelin biraz üstünde kalır
        self.assertEqual([round(m['values'][0], 3) for m in sc['measured']], [180.0, 150.0, 120.0])
        code, ev, res, _d, err = run_job({'molecule': mol(ETHANE), 'steps': [
            {'type': 'scan', 'level': GFN2, 'options': {'mode': 'relaxed', 'coordinates': [coord]}}]})
        _ok(self, code, res, err)
        sc = res['steps'][0]['scan']
        self.assertTrue(all(sc['converged']))
        self.assertEqual(len([e for e in ev if e.get('ev') == 'scan']), 3)
        for m, v in zip(sc['measured'], (180, 150, 120)):
            self.assertAlmostEqual(abs(m['values'][0]), v, delta=0.05)
        self.assertGreater(sc['rel_kcal'][2][0], 2.0)
        self.assertLess(sc['rel_kcal'][2][0], 3.2)

    def test_two_dimensional(self):
        code, _ev, res, _d, err = run_job({'molecule': mol(WATER), 'steps': [
            {'type': 'scan', 'level': GFN2, 'options': {'mode': 'rigid', 'coordinates': [
                {'type': 'distance', 'atoms': [0, 1], 'start': 0.9, 'end': 1.1, 'points': 3},
                {'type': 'angle', 'atoms': [1, 0, 2], 'start': 95, 'end': 115, 'points': 4}]}}]})
        _ok(self, code, res, err)
        sc = res['steps'][0]['scan']
        self.assertEqual(len(sc['energies_Eh']), 3)
        self.assertEqual(len(sc['energies_Eh'][0]), 4)
        for m in sc['measured']:
            self.assertAlmostEqual(m['values'][0], sc['axes'][0]['values'][m['i']], places=6)
            self.assertAlmostEqual(m['values'][1], sc['axes'][1]['values'][m['j']], places=6)

    def test_limits(self):
        code, _ev, res, _d, _err = run_job({'molecule': mol(WATER), 'steps': [
            {'type': 'scan', 'level': GFN2, 'options': {'coordinates': [
                {'type': 'distance', 'atoms': [0, 1], 'end': 1.2, 'points': 300}]}}]})
        self.assertNotEqual(code, 0)
        self.assertEqual(res['error']['code'], 'E_INPUT')


class TransitionStateTests(unittest.TestCase):
    def test_hcn_hnc_dft(self):
        code, ev, res, _d, err = run_job({'molecule': mol(HCN_TS), 'steps': [
            {'type': 'ts', 'level': B3, 'options': {}},
            {'type': 'freq', 'level': '@prev', 'options': {}},
            {'type': 'irc', 'level': '@prev', 'options': {'maxpoints': 40, 'path_freqs': 3}}]}, timeout=3000)
        _ok(self, code, res, err)
        ts, fr, irc = res['steps']
        self.assertTrue(ts['converged'])
        freqs = fr['freqs_cm']
        self.assertEqual(sum(1 for f in freqs if f < 0), 1)
        self.assertGreater(-freqs[0], 900)
        self.assertLess(-freqs[0], 1400)
        p = irc['irc']
        self.assertEqual(p['ts_imaginary'], 1)
        ends = p['ends']
        self.assertTrue(ends['first']['converged'] and ends['last']['converged'])
        # Uçlardan biri HCN (H–C ≈ 1,07 Å), öteki HNC (H–N ≈ 1,00 Å)
        kinds = set()
        for k in ('first', 'last'):
            a = ends[k]['xyz']
            hc, hn = _dist(a, 2, 0), _dist(a, 2, 1)
            kinds.add('HCN' if hc < hn else 'HNC')
            self.assertLess(min(hc, hn), 1.12)
        self.assertEqual(kinds, {'HCN', 'HNC'})
        e = {('HCN' if _dist(ends[k]['xyz'], 2, 0) < _dist(ends[k]['xyz'], 2, 1) else 'HNC'): ends[k]['E_Eh'] for k in ends}
        e_ts = ts['energy']['total_Eh']
        barrier = (e_ts - e['HCN']) * 627.5094740631
        iso = (e['HNC'] - e['HCN']) * 627.5094740631
        self.assertGreater(barrier, 44)
        self.assertLess(barrier, 52)
        self.assertGreater(iso, 13)
        self.assertLess(iso, 17)
        # TS enerjisi yolun tepesiyle aynı
        self.assertAlmostEqual(max(p['energies_Eh']), e_ts, places=6)
        # Yansıtılmış frekanslar: TS dışındaki noktalarda bir mod daha az (3N−6−1 = 2)
        pf = [q for q in p['path_freqs'] if q['index'] != p['ts_index']]
        self.assertTrue(pf)
        for q in pf:
            self.assertTrue(q['projected'])
            self.assertEqual(len(q['freqs_cm']), (4 if q['rotor'] == 'linear' else 3) - 1)
        self.assertTrue(any(e.get('ev') == 'irc' for e in ev))

    def test_neb_matches_ts(self):
        code, ev, res, _d, err = run_job({'molecule': mol(HCN), 'steps': [
            {'type': 'neb', 'level': GFN2, 'options': {'product': HNC, 'images': 7}},
            {'type': 'ts', 'level': '@prev', 'options': {}},
            {'type': 'freq', 'level': '@prev', 'options': {}}]}, timeout=1800)
        _ok(self, code, res, err)
        nb, ts, fr = res['steps']
        n = nb['neb']
        self.assertTrue(n['converged'])
        self.assertTrue(n['climbing'])
        top = n['energies_Eh'][n['highest']]
        self.assertLess(abs(top - ts['energy']['total_Eh']) * 627.5094740631, 3.0)
        self.assertEqual(sum(1 for f in fr['freqs_cm'] if f < 0), 1)
        self.assertTrue(any(e.get('ev') == 'neb' for e in ev))

    def test_neb_rejects_mismatched_product(self):
        code, _ev, res, _d, _err = run_job({'molecule': mol(HCN), 'steps': [
            {'type': 'neb', 'level': GFN2, 'options': {'product': [['N', 0, 0, 0], ['C', 1.17, 0, 0], ['H', 2.2, 0, 0]]}}]})
        self.assertNotEqual(code, 0)
        self.assertEqual(res['error']['code'], 'E_INPUT')


class ProjectedFrequencyTests(unittest.TestCase):
    def test_gradient_projection_removes_one_mode(self):
        x = np.array([a[1:4] for a in WATER], dtype=float)
        rng = np.random.default_rng(1)
        a = rng.normal(size=(9, 9))
        h = a @ a.T
        m = [15.995, 1.008, 1.008]
        g = rng.normal(size=(3, 3))
        g -= g.mean(0)
        self.assertEqual(len(harmonic(x, h, m)['freqs_cm']), 3)
        self.assertEqual(len(harmonic(x, h, m, gradient=g)['freqs_cm']), 2)


class DynamicsTests(unittest.TestCase):
    def test_nve_energy_conservation(self):
        code, ev, res, _d, err = run_job({'molecule': mol(WATER), 'steps': [
            {'type': 'md', 'level': GFN2, 'options': {'thermostat': 'none', 'time_fs': 1000, 'timestep_fs': 0.5,
                                                      'temperature': 300, 'save_every': 10, 'seed': 7}}]})
        _ok(self, code, res, err)
        md = res['steps'][0]['md']
        self.assertEqual(md['steps'], 2000)
        self.assertLess(abs(md['drift_Eh_ps']), 1e-4)
        span = max(md['Etot_Eh']) - min(md['Etot_Eh'])
        self.assertLess(span, 2e-4)
        self.assertTrue(any(e.get('ev') == 'md' for e in ev))
        # Serbest dinamikte toplam açısal momentum korunur
        self.assertGreater(md['L_hbar'][0], 0)
        self.assertLess(max(md['L_hbar']) - min(md['L_hbar']), 0.02 * md['L_hbar'][0] + 0.01)
        # Aynı tohum → aynı yörünge
        code2, _ev2, res2, _d2, err2 = run_job({'molecule': mol(WATER), 'steps': [
            {'type': 'md', 'level': GFN2, 'options': {'thermostat': 'none', 'time_fs': 50, 'timestep_fs': 0.5,
                                                      'temperature': 300, 'save_every': 10, 'seed': 7}}]})
        _ok(self, code2, res2, err2)
        self.assertAlmostEqual(res2['steps'][0]['md']['Etot_Eh'][-1], md['Etot_Eh'][10], places=10)

    def test_multiple_time_steps(self):
        """Çoklu zaman adımı: istenen yöntemin enerjisi korunur, yörünge tek adımlıyla örtüşür, hesap sayısı azalır."""
        out = {}
        for mts in ('off', 'auto'):
            code, _ev, res, _d, err = run_job({'molecule': mol(WATER), 'steps': [
                {'type': 'md', 'level': {'method': 'dft', 'xc': 'pbe', 'basis': 'def2-svp', 'disp': 'none'},
                 'options': {'thermostat': 'none', 'time_fs': 40, 'timestep_fs': 0.5, 'temperature': 300, 'save_every': 4, 'seed': 7, 'mts': mts}}]})
            _ok(self, code, res, err)
            out[mts] = res['steps'][0]['md']
        a, b = out['off'], out['auto']
        self.assertEqual((a['mts'], b['mts']), (1, 4))
        self.assertEqual(a['t_fs'], b['t_fs'])
        self.assertLess(max(b['Etot_Eh']) - min(b['Etot_Eh']), 5e-4)
        self.assertLess(abs(a['Etot_Eh'][0] - b['Etot_Eh'][0]), 1e-7)
        self.assertLess(abs(a['rmsd_ang'][-1] - b['rmsd_ang'][-1]), 0.02)

    def test_csvr_temperature(self):
        code, _ev, res, _d, err = run_job({'molecule': mol(ETHANE), 'steps': [
            {'type': 'md', 'level': GFN2, 'options': {'thermostat': 'csvr', 'time_fs': 10000, 'timestep_fs': 1.0,
                                                      'temperature': 300, 'tau_fs': 20, 'save_every': 5, 'seed': 11}}]},
                                             timeout=1800)
        _ok(self, code, res, err)
        md = res['steps'][0]['md']
        # 21 serbestlik derecesinde anlık sıcaklığın standart sapması ≈ T·√(2/21) ≈ 90 K; ortalama
        # ilk %10 (dengelenme) atlanarak bütün kayıtlar üzerinden alınır
        t = np.asarray(md['T_K'])[len(md['T_K']) // 10:]
        self.assertLess(abs(t.mean() - 300) / 300, 0.10)
        self.assertLess(abs(t.std() - 300 * math.sqrt(2 / 21)) / (300 * math.sqrt(2 / 21)), 0.25)

    def test_csvr_factor_limits(self):
        rng = np.random.default_rng(0)
        # τ → 0: kinetik enerji hedefin dağılımına doğrudan örneklenir; ortalama hedefe eşit
        vals = [_csvr_factor(1.0, 2.0, 30, 1e-9, rng) ** 2 for _ in range(4000)]
        self.assertAlmostEqual(np.mean(vals), 2.0, delta=0.06)
        # τ → ∞: çarpan 1
        self.assertAlmostEqual(_csvr_factor(1.0, 2.0, 30, 1e12, rng), 1.0, places=4)


if __name__ == '__main__':
    unittest.main()
