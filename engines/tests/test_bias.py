"""Kolektif değişken sapması: çözümsel türevler, bilinen yüzeyli oyuncak molekül ve gerçek motorla uçtan uca dosyalar."""
import math
import os
import sys
import unittest

import numpy as np

from helpers import DRIVER, mol, run_job

sys.path.insert(0, os.path.dirname(DRIVER))
from molview_qm.bias import CV, EH_KJ, TO_AU, Bias  # noqa: E402
from molview_qm.errors import QMError  # noqa: E402
from molview_qm.tasks.md import simulate  # noqa: E402

GFN2 = {'method': 'gfn2'}
M4 = np.array([12.0, 12.0, 12.0, 12.0])
CHAIN = np.array([[1.35, 0.55, 0.0], [0.0, 0.0, 0.0], [0.0, 0.0, 1.53], [-1.2, 0.7, 2.05]])
T = 300.0
KT = 0.00831446261815324 * T
# F(φ) = V(φ): dihedralin Jacobi çarpanı φ'den bağımsızdır, bağ ve açı terimleri φ ile bağlaşmaz
A3, A1 = 9.0, 2.5


def lines(d, name):
    with open(os.path.join(d, name), encoding='utf-8') as f:
        return f.read().splitlines()


def vphi(d):
    r = np.radians(d)
    return 0.5 * A3 * (1 + np.cos(3 * r)) + A1 * (1 - np.cos(r - 0.6))


TERMS = [(CV({'type': 'distance', 'atoms': a}, 4, M4), 800.0, 1.53) for a in ([0, 1], [1, 2], [2, 3])] + \
        [(CV({'type': 'angle', 'atoms': a}, 4, M4), 150.0 / (180 / math.pi) ** 2, 112.0) for a in ([0, 1, 2], [1, 2, 3])]
PHI = CV({'type': 'dihedral', 'atoms': [0, 1, 2, 3]}, 4, M4)


def toy(x):
    e, g = 0.0, np.zeros((4, 3))
    for c, k, s0 in TERMS:
        s, ds = c.value(x)
        e += 0.5 * k * (s - s0) ** 2
        g[c.idx] += k * (s - s0) * ds
    p, dp = PHI.value(x)
    r = math.radians(p)
    e += vphi(p)
    g[PHI.idx] += (-1.5 * A3 * math.sin(3 * r) + A1 * math.sin(r - 0.6)) * math.pi / 180 * dp
    return e / EH_KJ, g * TO_AU


def sim(spec, nsteps, seed=3, dt=2.0):
    rng = np.random.default_rng(seed)
    v = rng.normal(size=(4, 3)) * 0.004
    v -= v.mean(0)
    b = Bias(spec, 4, M4, T, dt, CHAIN)
    simulate(CHAIN, v, M4, toy, None, dt=dt, inner=1, nsteps=nsteps, every=20, T0=T, thermostat='csvr', tau=50.0, ndof=9, rng=rng, bias=b,
             on_frame=lambda *_a: None)
    return b


def rms_from_exact(mid, F, cut=12.0):
    ref = vphi(mid)
    ref = ref - ref.min()
    ok = np.isfinite(F) & (ref < cut)
    d = F[ok] - ref[ok]
    return float(np.std(d))


class BiasTests(unittest.TestCase):
    def test_gradients(self):
        rng = np.random.default_rng(1)
        m = rng.uniform(1, 30, 9)
        for spec in ({'type': 'distance', 'atoms': [0, 5]}, {'type': 'angle', 'atoms': [2, 7, 1]}, {'type': 'dihedral', 'atoms': [3, 0, 8, 4]},
                     {'type': 'rg', 'atoms': [0, 1, 2, 3, 4, 5]}, {'type': 'coordination', 'atoms': [0, 1], 'atoms2': [4, 5, 6], 'r0': 2.2}):
            c = CV(spec, 9, m)
            for _ in range(5):
                x = rng.uniform(-2.5, 2.5, (9, 3))
                _s, g = c.value(x)
                num = np.zeros_like(g)
                for i, a in enumerate(c.idx):
                    for q in range(3):
                        y, z = x.copy(), x.copy()
                        y[a, q] += 1e-5
                        z[a, q] -= 1e-5
                        num[i, q] = c.wrap(c.value(y)[0] - c.value(z)[0]) / 2e-5
                self.assertLess(np.abs(num - g).max(), 2e-4 * max(1, np.abs(g).max()), spec['type'])
                self.assertLess(np.abs(g.sum(0)).max(), 1e-8 * max(1, np.abs(g).max()))  # ötelemeyle değişmez

    def test_dihedral_sign(self):
        # IUPAC: uzak bağ saat yönünde dönükse artı (uygulamanın ölçümüyle aynı)
        from molview_qm.constraints import measure
        for x in (CHAIN, CHAIN * [1, -1, 1], np.random.default_rng(4).normal(size=(4, 3))):
            self.assertAlmostEqual(PHI.value(x)[0], measure(x, 'dihedral', [0, 1, 2, 3]), places=6)

    def test_switch_at_r0(self):
        c = CV({'type': 'coordination', 'atoms': [0], 'atoms2': [1], 'r0': 2.5}, 2, [1, 1])
        self.assertAlmostEqual(c.value(np.array([[0, 0, 0], [0, 0, 2.5]]))[0], 0.5, places=12)

    def test_metadynamics_recovers_surface(self):
        b = sim({'kind': 'metad', 'cvs': [{'type': 'dihedral', 'atoms': [0, 1, 2, 3]}], 'height': 1.0, 'sigma': [12], 'biasfactor': 8, 'pace_fs': 200}, 200000)
        mid = np.arange(-177.5, 180, 5.0)
        H = np.array(b.hills)
        d = mid[:, None] - H[None, :, 1]
        d -= 360 * np.round(d / 360)
        F = -(H[:, 2] * np.exp(-0.5 * (d / 12.0) ** 2)).sum(1)
        self.assertLess(rms_from_exact(mid, F), 1.0)
        self.assertLess(H[-1, 2], 0.5 * H[0, 2])          # iyi ayarlı: tepeler küçülür
        self.assertAlmostEqual(H[0, 2], 1.0 * 8 / 7, places=9)

    def test_umbrella_mean_force(self):
        C = [float(c) for c in range(-180, 180, 15)]
        b = sim({'kind': 'umbrella', 'cvs': [{'type': 'dihedral', 'atoms': [0, 1, 2, 3]}], 'centers': C, 'k': [200], 'equil': 0.2}, 24 * 4000)
        self.assertEqual(len(b.windows), 24)
        # Şemsiye bütünleme: pencere ortalamasındaki ortalama kuvvet −k (⟨φ⟩ − φ0)
        s, f = [], []
        for c, w in zip(C, b.windows):
            self.assertAlmostEqual(len(w), 1600, delta=2)
            q = np.array(w)[:, 1] - c
            q -= 360 * np.round(q / 360)
            s.append(c + q.mean())
            f.append(-b.k[0] * q.mean())
        s, f = np.array(s), np.array(f)
        F = np.concatenate([[0], np.cumsum(0.5 * (f[1:] + f[:-1]) * np.diff(s))])
        self.assertLess(rms_from_exact(s, F), 1.2)

    def test_abf_recovers_surface(self):
        b = sim({'kind': 'abf', 'cvs': [{'type': 'dihedral', 'atoms': [0, 1, 2, 3]}], 'bins': 72, 'full': 100}, 70000)
        self.assertEqual(int((b.num > 0).sum()), 72)
        mid = b.lo + (np.arange(72) + 0.5) * b.width
        g = b.sum / b.num
        g = g - g.mean()                                   # periyodik: bir turda toplam iş sıfır
        F = np.cumsum(g) * b.width - 0.5 * g * b.width
        self.assertLess(rms_from_exact(mid, F), 1.0)

    def test_abf_distance_jacobian(self):
        # Serbest iki atom: A(r) = −2 kT ln r → dA/dr = −2kT/r (kuvvet yokken yalnız ıraksama terimi)
        b = Bias({'kind': 'abf', 'cvs': [{'type': 'distance', 'atoms': [0, 1], 'lo': 1, 'hi': 5}]}, 2, [3.0, 17.0], T, 1.0, np.array([[0, 0, 0], [1.1, 1.5, 0.7]]))
        x = np.array([[0.2, 0, 0], [1.1, 1.5, 0.7]])
        self.assertAlmostEqual(b.mean_force(x, np.zeros((2, 3))), -2 * b.kT / np.linalg.norm(x[1] - x[0]), places=5)

    def test_bad_input(self):
        ok = {'type': 'distance', 'atoms': [0, 1]}
        for spec, part in (({'kind': 'metad', 'cvs': []}, 'değişken'), ({'kind': 'x', 'cvs': [ok]}, 'Bilinmeyen'), ({'kind': 'abf', 'cvs': [ok]}, 'sınır'),
                           ({'kind': 'abf', 'cvs': [ok, ok]}, 'tek'), ({'kind': 'umbrella', 'cvs': [ok], 'centers': []}, 'pencere'),
                           ({'kind': 'metad', 'cvs': [{'type': 'distance', 'atoms': [0, 9]}]}, 'atom'), ({'kind': 'metad', 'cvs': [{**ok, 'lo': 3, 'hi': 2}]}, 'üst sınır'),
                           ({'kind': 'metad', 'cvs': [ok], 'height': 'abc'}, 'sayı'), ({'kind': 'metad', 'cvs': [{'type': 'coordination', 'atoms': [0], 'atoms2': [0]}]}, 'ortak')):
            with self.assertRaises(QMError) as e:
                Bias(spec, 4, M4, T, 1.0, CHAIN)
            self.assertIn(part, str(e.exception))

    def _run(self, bias, **o):
        hooh = [('O', 0.0, 0.73, 0.0), ('O', 0.0, -0.73, 0.0), ('H', 0.83, 0.9, 0.45), ('H', -0.83, -0.9, 0.45)]
        return run_job({'molecule': mol(hooh), 'steps': [{'type': 'md', 'level': GFN2, 'options': {
            'thermostat': 'csvr', 'time_fs': 400, 'timestep_fs': 1.0, 'temperature': 400, 'save_every': 5, 'seed': 5, 'bias': bias, **o}}]})

    def test_engine_files(self):
        cv = [{'type': 'dihedral', 'atoms': [2, 0, 1, 3], 'name': 'HOOH'}]
        code, ev, res, d, err = self._run({'kind': 'metad', 'cvs': cv, 'height': 2, 'sigma': [10], 'biasfactor': 10, 'pace_fs': 20})
        self.assertEqual(code, 0, err)
        md = res['steps'][0]['md']
        self.assertEqual((md['bias']['hills'], len(md['bias']['values']), len(md['t_fs'])), (20, 81, 81))
        L = lines(d, 'hills.dat')
        self.assertEqual(L[0], '#! FIELDS time HOOH sigma_HOOH height biasf')
        self.assertIn('#! SET min_HOOH -180', L)
        self.assertEqual(len([q for q in L if q[0] != '#']), 20)
        self.assertTrue(any(e.get('ev') == 'md' and 'cv' in e for e in ev))
        col = [q.split() for q in lines(d, 'colvar.dat') if q[0] != '#']
        self.assertEqual(len(col), 81)
        self.assertAlmostEqual(float(col[-1][0]), 0.4, places=6)
        self.assertEqual({f['name'] for f in res['steps'][0]['files']} & {'hills.dat', 'colvar.dat'}, {'hills.dat', 'colvar.dat'})
        code, _ev, res, d, err = self._run({'kind': 'umbrella', 'cvs': cv, 'centers': [90, 120, 150], 'k': [300]}, time_fs=100)
        self.assertEqual(code, 0, err)
        self.assertEqual(res['steps'][0]['md']['steps'], 300)
        W = [q.split() for q in lines(d, 'pencereler.dat') if q[0] != '#']
        self.assertEqual([w[0] for w in W], ['pencere-001.dat', 'pencere-002.dat', 'pencere-003.dat'])
        self.assertAlmostEqual(float(W[0][2]), 300 * (math.pi / 180) ** 2, places=6)
        code, _ev, res, d, err = self._run({'kind': 'abf', 'cvs': cv, 'bins': 36})
        self.assertEqual(code, 0, err)
        self.assertEqual(res['steps'][0]['md']['bias']['samples'], 400)
        self.assertEqual(len(lines(d, 'abf.grad')), 3 + 36)

    def test_engine_refuses_nve(self):
        code, _ev, _res, _d, err = self._run({'kind': 'metad', 'cvs': [{'type': 'distance', 'atoms': [0, 1]}]}, thermostat='none')
        self.assertNotEqual(code, 0)


if __name__ == '__main__':
    unittest.main()
