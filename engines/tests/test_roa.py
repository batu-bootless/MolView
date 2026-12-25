"""Lazer dalga boyuna bağlı Raman ve Raman optik etkinliği (molview_qm.props.roa, fast.resp.scattering)."""
import os
import sys
import unittest

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'driver'))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import test_f3_freq as base  # noqa: E402
from molview_qm.level import normalize  # noqa: E402
from molview_qm.props import masses as mass_mod  # noqa: E402
from molview_qm.props import raman, roa  # noqa: E402
from molview_qm.props.vib import harmonic  # noqa: E402
from molview_qm.units import BOHR_ANG  # noqa: E402

H2O2 = [['O', 0.0, 0.70, -0.05], ['O', 0.0, -0.70, -0.05], ['H', 0.82, 0.87, 0.40], ['H', -0.82, -0.87, 0.40]]
W = roa.HC_NM_EH / 532


def engine(atoms, basis='sto-3g', **k):
    lv = {'method': 'hf', 'basis': basis, 'df': True, 'scf': {'conv': 'verytight'}, **k}
    return base.make(base._ctx(), normalize(lv), base._mol(atoms))


def coords(atoms):
    return np.array([a[1:] for a in atoms], dtype=float)


def vibrations(e, atoms):
    e.energy_gradient(coords(atoms), need_grad=False)
    h = e.hessian()[0]
    return harmonic(coords(atoms), h, mass_mod.masses([a[0] for a in atoms]))


class Tensors(unittest.TestCase):
    """α, G' ve A tensörlerinin kendileri."""

    @classmethod
    def setUpClass(cls):
        cls.e = engine(H2O2, '6-31g')
        cls.e.energy_gradient(coords(H2O2), need_grad=False)
        cls.t = cls.e.scattering_au(W, True)

    def test_alpha_and_rotation_agree_with_existing_response(self):
        a, g, _ = roa.split(self.t)
        np.testing.assert_allclose(a, self.e.polarizability_freq_au(W), atol=2e-5)
        np.testing.assert_allclose(g, -W * self.e.optical_rotation_au([W])[0], atol=2e-6)     # β = −G'/ω
        self.assertEqual(self.e.scattering_au(W).shape, (9,))

    def test_quadrupole_tensor_is_traceless_and_symmetric(self):
        q = roa.split(self.t)[2]
        np.testing.assert_allclose(q, q.transpose(0, 2, 1), atol=1e-8)
        np.testing.assert_allclose(np.einsum('abb->a', q), 0, atol=1e-6)

    def test_quadrupole_tensor_from_sum_over_states(self):
        """A = 2 Σ ω_n ⟨0|μ|n⟩⟨n|Θ|0⟩ / (ω_n² − ω²): bütün uyarılmış durumlarla, bağımsız kitaplık çözücüsüyle."""
        e = engine(H2O2)
        e.energy_gradient(coords(H2O2), need_grad=False)
        mf = e._base_mf()  # noqa: SLF001
        mol = mf.mol
        td = mf.TDHF()
        td.verbose = 0
        td.nstates = int((mf.mo_occ > 0).sum() * (mf.mo_occ == 0).sum())
        td.conv_tol = 1e-9
        td.kernel()
        r = mol.intor('int1e_r')
        rr = mol.intor('int1e_rr').reshape(3, 3, *r.shape[1:])
        th = -.5 * (3 * rr - np.einsum('xxpq,yz->yzpq', rr, np.eye(3))).reshape(9, *r.shape[1:])
        co, cv = mf.mo_coeff[:, mf.mo_occ > 0], mf.mo_coeff[:, mf.mo_occ == 0]
        ref_a, ref_q = np.zeros((3, 3)), np.zeros((3, 9))
        for en, (x, y) in zip(td.e, td.xy):
            d = co @ (x + y) @ cv.T * 2
            mu, qn = -np.einsum('xpq,pq->x', r, d), np.einsum('xpq,pq->x', th, d)
            f = 2 * en / (en ** 2 - W ** 2)
            ref_a += f * np.outer(mu, mu)
            ref_q += f * np.outer(mu, qn)
        a, _, q = roa.split(e.scattering_au(W, True))
        np.testing.assert_allclose(a, ref_a, atol=2e-3)
        np.testing.assert_allclose(q.reshape(3, 9), ref_q, atol=4e-3)

    def test_translation(self):
        d = np.array([.3, -.5, .7])
        self.e.energy_gradient(coords(H2O2) + d * BOHR_ANG, need_grad=False)
        moved = self.e.scattering_au(W, True)
        np.testing.assert_allclose(moved, self.t + d @ roa.translation(self.t, W), atol=1e-5)
        same = self.e.scattering_au(W, True, d.tolist())            # molekülle birlikte giden başlangıç noktası
        np.testing.assert_allclose(same, self.t, atol=1e-5)
        self.e.energy_gradient(coords(H2O2), need_grad=False)


class Activities(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.e = engine(H2O2, '6-31g')
        cls.vib = vibrations(cls.e, H2O2)
        cls.d = roa.derivatives(cls.e, coords(H2O2), W, True)
        cls.act, cls.dep, cls.inv = roa.activities(cls.d, cls.vib['norm_mode'], cls.vib['freqs_cm'], W)
        cls.ok = [k for k, f in enumerate(cls.vib['freqs_cm']) if f > 0]
        cls.big = max(abs(roa.backscatter(cls.inv[k])) for k in cls.ok)

    def spectrum(self, e, atoms, vib, **k):
        d = roa.derivatives(e, coords(atoms), W, True, **k)
        a, _, i = roa.activities(d, vib['norm_mode'], vib['freqs_cm'], W)
        return np.array([a[n] for n in self.ok]), np.array([roa.backscatter(i[n]) for n in self.ok])

    def test_enantiomer_changes_sign(self):
        other = [[a[0], -a[1], a[2], a[3]] for a in H2O2]
        e = engine(other, '6-31g')
        a, r = self.spectrum(e, other, vibrations(e, other))
        np.testing.assert_allclose(a, [self.act[n] for n in self.ok], rtol=2e-3, atol=1e-3)
        np.testing.assert_allclose(r, [-roa.backscatter(self.inv[n]) for n in self.ok], atol=5e-3 * self.big)
        self.assertGreater(self.big, 0.1)

    def test_step_halving(self):
        a, r = self.spectrum(self.e, H2O2, self.vib, step_ang=roa.STEP_ANG / 2)
        np.testing.assert_allclose(a, [self.act[n] for n in self.ok], rtol=3e-3, atol=1e-3)
        np.testing.assert_allclose(r, [roa.backscatter(self.inv[n]) for n in self.ok], atol=5e-3 * self.big)

    def test_origin_does_not_matter(self):
        far = [[a[0], a[1] + 9, a[2] - 4, a[3] + 6] for a in H2O2]
        shift = np.array([1.0, 2.0, -3.0])
        # ∂T(O + a)/∂R = ∂T/∂R − a · ∂(öteleme değişimi)/∂R
        moved = np.array([[p - shift @ roa.translation(p, W) for p in q] for q in self.d])
        inv = roa.activities(moved, self.vib['norm_mode'], self.vib['freqs_cm'], W)[2]
        np.testing.assert_allclose([inv[n] for n in self.ok], [self.inv[n] for n in self.ok], atol=1e-6 * self.big)
        self.assertGreater(np.abs(moved - self.d).max(), 1e-2)
        e = engine(far, '6-31g')
        r = self.spectrum(e, far, vibrations(e, far))[1]
        np.testing.assert_allclose(r, [roa.backscatter(self.inv[n]) for n in self.ok], atol=5e-3 * self.big)

    def test_achiral_molecule_has_no_signal(self):
        e = engine(base.WATER, '6-31g')
        vib = vibrations(e, base.WATER)
        d = roa.derivatives(e, coords(base.WATER), W, True)
        for v in roa.activities(d, vib['norm_mode'], vib['freqs_cm'], W)[2]:
            np.testing.assert_allclose(v, 0, atol=2e-4)

    def test_long_wavelength_equals_static(self):
        ref, dep = raman.activities_by_mode(self.e, coords(H2O2), self.vib)
        for w in (0.0, roa.HC_NM_EH / 1e5):
            d = roa.derivatives(self.e, coords(H2O2), w, False)
            a, p, i = roa.activities(d, self.vib['norm_mode'], self.vib['freqs_cm'], w)
            np.testing.assert_allclose([a[n] for n in self.ok], [ref[n] for n in self.ok], rtol=3e-3, atol=2e-3)
            np.testing.assert_allclose([p[n] for n in self.ok], [dep[n] for n in self.ok], atol=3e-3)
            self.assertEqual(i, [None] * len(i))
        self.assertGreater(sum(self.act[n] for n in self.ok), sum(ref[n] for n in self.ok))     # rezonansa yaklaşınca artar

    def test_two_separated_groups(self):
        """Birbirinden uzak iki eksenel grubun kiral dizilişinde αG' = 0 ve β(G')² = β(A)² (iki grup modeli)."""
        t, r = np.radians(40), 0.37
        a = [['H', r, 0, -4.0], ['H', -r, 0, -4.0], ['H', r * np.cos(t), r * np.sin(t), 4.0], ['H', -r * np.cos(t), -r * np.sin(t), 4.0]]
        e = engine(a, '6-31g**')
        d = roa.derivatives(e, coords(a), W, True)
        u1, u2 = np.zeros((4, 3)), np.zeros((4, 3))
        u1[0, 0], u1[1, 0] = .5, -.5
        u2[2], u2[3] = [.5 * np.cos(t), .5 * np.sin(t), 0], [-.5 * np.cos(t), -.5 * np.sin(t), 0]
        for s in (1, -1):
            ag, bg, ba = roa.invariants(np.einsum('nx,nxp->p', u1 + s * u2, d), W)
            self.assertGreater(abs(bg), 1e-2)
            self.assertLess(abs(ag), 5e-3 * abs(bg))
            self.assertAlmostEqual(bg / ba, 1.0, delta=0.02)


class Job(unittest.TestCase):
    LEVEL = {'method': 'hf', 'basis': 'sto-3g', 'df': True}

    def run_job(self, level, opts, atoms=H2O2):
        return base._freq_job(atoms, level, opts)

    def test_roa_job(self):
        code, ev, res, work, err = self.run_job(self.LEVEL, {'roa': True, 'raman_nm': 532})
        self.assertEqual(code, 0, err[-2000:])
        s = res['steps'][0]
        self.assertEqual(s['raman_nm'], 532)
        self.assertEqual(len(s['roa_invariants']), len(s['freqs_cm']))
        for f, a, i in zip(s['freqs_cm'], s['raman_activity'], s['roa_invariants']):
            self.assertEqual(f < 0, i is None)
            self.assertEqual(f < 0, a is None)
        self.assertIn('scatter.npy', [f['name'] for f in s['files']])
        p = [e for e in ev if e.get('ev') == 'raman']
        self.assertEqual((p[-1]['done'], p[-1]['total']), (19, 19))

    def test_raman_with_laser_only(self):
        code, _, res, _, err = self.run_job(self.LEVEL, {'raman': True, 'raman_nm': 785})
        self.assertEqual(code, 0, err[-2000:])
        s = res['steps'][0]
        self.assertIsNone(s['roa_invariants'])
        self.assertTrue(any(s['raman_activity']))

    def test_refusals(self):
        for lv, o in (({'method': 'gfn2'}, {'roa': True}), ({**self.LEVEL, 'df': False}, {'roa': True}), (self.LEVEL, {'roa': True, 'raman_nm': 20})):
            code, ev, *_ = self.run_job(lv, o)
            self.assertNotEqual(code, 0)
            self.assertIn([e for e in ev if e['ev'] == 'error'][-1]['code'], ('E_UNSUP', 'E_INPUT'))


if __name__ == '__main__':
    unittest.main()
