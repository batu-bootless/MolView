"""QTAIM — elektron yoğunluğunun topolojisi: kritik noktalar, bağ yolları, enerji yoğunlukları.

Sınananlar: (a) türevlerin sayısal türevlerle birebir tutması, (b) kritik noktalarda ∇ρ = 0,
(c) kritik nokta sayılarının Poincaré–Hopf eşitliğini sağlaması, (d) bulunan değerlerin
yayımlanmış aralıklarda olması (su ve benzen), (e) hidrojen bağının kapalı kabuk imzası.

  R. F. W. Bader, Chem. Rev. 91, 893 (1991), doi:10.1021/cr00005a013.
  U. Koch, P. L. A. Popelier, J. Phys. Chem. 99, 9747 (1995), doi:10.1021/j100024a016 —
    hidrojen bağında ρ_BCP 0,002–0,035 au ve ∇²ρ 0,024–0,139 au.
  R. F. W. Bader, T. S. Slee, D. Cremer, E. Kraka, J. Am. Chem. Soc. 105, 5061 (1983) — eliptiklik.
"""
import os
import sys
import unittest

import numpy as np

from helpers import WATER, mol, run_job

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver'))

from molview_qm.props import qtaim  # noqa: E402
from molview_qm.props.cubes import Wavefunction  # noqa: E402

BENZENE = []
for _i in range(6):
    _a = np.pi / 3 * _i
    BENZENE.append(['C', 1.3970 * np.cos(_a), 1.3970 * np.sin(_a), 0.0])
    BENZENE.append(['H', 2.4810 * np.cos(_a), 2.4810 * np.sin(_a), 0.0])

# Verici H'si alıcı O'ya bakan su ikilisi (yaklaşık denge geometrisi)
DIMER = [['O', 0.0, 0.0, 0.0], ['H', 0.0, 0.757, 0.587], ['H', 0.0, -0.757, 0.587],
         ['O', 0.0, 0.0, -2.90], ['H', 0.0, 0.0, -1.95], ['H', 0.0, 0.90, -3.20]]


def wfn(atoms, basis='6-31G*', charge=0, spin=0):
    from pyscf import gto, scf
    m = gto.M(atom=[[a[0], (a[1], a[2], a[3])] for a in atoms], basis=basis, charge=charge, spin=spin, verbose=0)
    mf = (scf.UHF if spin else scf.RHF)(m)
    mf.conv_tol = 1e-11
    mf.kernel()
    return Wavefunction.from_mf(mf)


def by_type(res, kind):
    return [p for p in res['points'] if p['type'] == kind]


class Derivatives(unittest.TestCase):
    """ρ'nun birinci ve ikinci türevleri sayısal türevlerle birebir."""

    def test_gradient_and_hessian_match_finite_difference(self):
        w = wfn(WATER, '6-31G')
        d = qtaim.Density(w.mol, *w.dms())
        pts = np.array([[0.3, 0.2, 0.4], [0.0, 1.0, -0.5], [-0.6, 0.0, 0.9]])
        rho, grad, hess = d.rho_grad_hess(pts)
        h = 1e-4
        for n, p in enumerate(pts):
            for k in range(3):
                e = np.zeros(3)
                e[k] = h
                num = (d.rho([p + e])[0] - d.rho([p - e])[0]) / (2 * h)
                self.assertAlmostEqual(grad[n, k], num, delta=1e-6 * max(1.0, abs(num)))
                for j in range(3):
                    e2 = np.zeros(3)
                    e2[j] = h
                    num2 = (d.rho_grad([p + e2])[1][0, k] - d.rho_grad([p - e2])[1][0, k]) / (2 * h)
                    self.assertAlmostEqual(hess[n, k, j], num2, delta=2e-5 * max(1.0, abs(num2)))

    def test_kinetic_energy_density_matches_orbital_sum(self):
        """G(r) = ½ Σ nᵢ |∇ψᵢ|² — yoğunluk matrisi yolu ile orbital toplamı aynı."""
        w = wfn(WATER, '6-31G')
        d = qtaim.Density(w.mol, *w.dms())
        pts = np.array([[0.0, 0.5, 0.2], [0.2, -0.3, 0.6]])
        ao = w.mol.eval_gto('GTOval_sph_deriv1', pts)
        g = np.zeros(len(pts))
        for k in range(3):
            dmo = ao[1 + k] @ w.mo_coeff
            g += 0.5 * (w.mo_occ * dmo ** 2).sum(axis=1)
        np.testing.assert_allclose(d.kinetic(pts), g, rtol=1e-10, atol=1e-12)


class WaterTopology(unittest.TestCase):
    def setUp(self):
        self.res = qtaim.analyze(wfn(WATER, '6-31G*'))

    def test_counts_and_poincare_hopf(self):
        self.assertEqual(self.res['counts'], {'nucleus': 3, 'bond': 2, 'ring': 0, 'cage': 0})
        self.assertEqual(self.res['poincare_hopf'], 1)
        self.assertNotIn('warnings', self.res)

    def test_gradient_vanishes_at_every_critical_point(self):
        w = wfn(WATER, '6-31G*')
        d = qtaim.Density(w.mol, *w.dms())
        pts = np.array([p['xyz'] for p in self.res['points']])
        _, g = d.rho_grad(pts)
        self.assertLess(np.abs(g).max(), 1e-5)

    def test_bond_critical_point_values(self):
        """O–H bağı: ρ_BCP ≈ 0,36 au, ∇²ρ < 0 (paylaşılan etkileşim), eliptiklik küçük,
        bağ yolu çekirdekler arası uzaklığa eşit (düz yol)."""
        bonds = by_type(self.res, 'bond')
        self.assertEqual(len(bonds), 2)
        for b in bonds:
            self.assertGreater(b['rho'], 0.33)
            self.assertLess(b['rho'], 0.40)
            self.assertLess(b['laplacian'], -1.0)
            self.assertLess(b['H'], 0.0)
            self.assertLess(abs(b['ellipticity']), 0.1)
            self.assertAlmostEqual(b['path_length'], b['distance'], delta=0.01)
            self.assertIn(sorted(b['atoms']), ([0, 1], [0, 2]))   # her bağ yolu O'yu bir H'ye bağlar

    def test_local_virial_relation(self):
        """Her kritik noktada ¼∇²ρ = 2G + V."""
        for p in self.res['points']:
            self.assertAlmostEqual(0.25 * p['laplacian'], 2 * p['G'] + p['V'], delta=1e-9 * max(1.0, abs(p['laplacian'])))
            self.assertAlmostEqual(p['H'], p['G'] + p['V'], delta=1e-12)


class BenzeneTopology(unittest.TestCase):
    def test_ring_critical_point_and_ellipticity(self):
        """Benzen: 12 çekirdek, 12 bağ, 1 halka kritik noktası (Poincaré–Hopf = 1);
        halka noktasında ρ küçük ve ∇²ρ > 0; aromatik C–C bağı C–H'den belirgin eliptik."""
        res = qtaim.analyze(wfn(BENZENE, '6-31G'))
        self.assertEqual(res['counts'], {'nucleus': 12, 'bond': 12, 'ring': 1, 'cage': 0})
        self.assertEqual(res['poincare_hopf'], 1)
        ring = by_type(res, 'ring')[0]
        self.assertLess(ring['rho'], 0.05)
        self.assertGreater(ring['laplacian'], 0.0)
        cc = [b for b in by_type(res, 'bond') if 'H' not in [BENZENE[i][0] for i in b['atoms']]]
        ch = [b for b in by_type(res, 'bond') if 'H' in [BENZENE[i][0] for i in b['atoms']]]
        self.assertEqual((len(cc), len(ch)), (6, 6))
        self.assertGreater(min(b['ellipticity'] for b in cc), 0.05)
        self.assertLess(max(b['ellipticity'] for b in ch), 0.02)
        self.assertGreater(min(b['rho'] for b in cc), 0.25)


class HydrogenBond(unittest.TestCase):
    def test_closed_shell_signature(self):
        """Su ikilisinde beşinci bağ kritik noktası O···H: Koch–Popelier ölçütleri
        (ρ 0,002–0,035 au, ∇²ρ 0,024–0,139 au), H ≈ 0 ve |V|/G ≈ 1."""
        res = qtaim.analyze(wfn(DIMER, '6-31G*'))
        self.assertEqual(res['poincare_hopf'], 1)
        bonds = by_type(res, 'bond')
        self.assertEqual(len(bonds), 5)
        hb = min(bonds, key=lambda b: b['rho'])
        self.assertEqual(sorted(hb['atoms']), [0, 4])
        self.assertTrue(0.002 < hb['rho'] < 0.035, hb['rho'])
        self.assertTrue(0.024 < hb['laplacian'] < 0.139, hb['laplacian'])
        self.assertLess(abs(hb['H']), 0.01)
        self.assertTrue(0.5 < abs(hb['V']) / hb['G'] < 1.5)
        # Bağ yolu iki çekirdeği birleştirir ve kritik noktadan geçer
        path = [p for p in res['paths'] if sorted(p['atoms']) == [0, 4]]
        self.assertEqual(len(path), 1)
        self.assertGreater(len(path[0]['points']), 3)


class JobPath(unittest.TestCase):
    def test_property_in_single_point_job(self):
        """İş akışı: properties: ['qtaim'] → result.steps[0].qtaim."""
        code, ev, res, _, err = run_job({'molecule': mol(), 'steps': [
            {'type': 'sp', 'level': {'method': 'hf', 'basis': '6-31g'}, 'options': {'properties': ['qtaim']}}]})
        self.assertEqual(code, 0, err[-2000:])
        q = res['steps'][0]['qtaim']
        self.assertEqual(q['counts'], {'nucleus': 3, 'bond': 2, 'ring': 0, 'cage': 0})
        self.assertEqual(q['poincare_hopf'], 1)
        self.assertEqual(q['unit'], 'au')

    def test_warning_without_wavefunction(self):
        """Dalga işlevi vermeyen yöntemde (sıkı bağlama) uyarı verilir, iş yine biter."""
        code, ev, res, _, err = run_job({'molecule': mol(), 'steps': [
            {'type': 'sp', 'level': {'method': 'gfn2'}, 'options': {'properties': ['qtaim']}}]})
        self.assertEqual(code, 0, err[-2000:])
        self.assertNotIn('qtaim', res['steps'][0])
        codes = [w['code'] for w in res['steps'][0].get('warnings', [])]
        self.assertIn('W_QTAIM', codes)


if __name__ == '__main__':
    unittest.main()
