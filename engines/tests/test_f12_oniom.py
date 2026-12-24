"""Katmanlı hesap (ONIOM) ve dış nokta yükler: aynı düzeyde tam hesaba eşitlik, sayısal türev, bağ atomu, gömme."""
import os
import sys
import tempfile
import unittest

os.environ.setdefault('OMP_NUM_THREADS', '2')
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import numpy as np  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver'))

from molview_qm import job, progress  # noqa: E402
from molview_qm.engines import make  # noqa: E402
from molview_qm.engines.oniom_eng import Part, g_factor  # noqa: E402
from molview_qm.errors import QMError  # noqa: E402
from molview_qm.geom import Molecule  # noqa: E402
from molview_qm.job import Context  # noqa: E402
from molview_qm.level import label, normalize  # noqa: E402

progress._mute = True
# CH3–CH2–CH2–OH (1-propanol): 1–3 C, 4 O, 5–12 H
PROPANOL = [['C', -1.892, -0.170, 0.02], ['C', -0.500, 0.450, -0.03], ['C', 0.560, -0.630, 0.02], ['O', 1.850, -0.040, -0.05],
            ['H', -2.655, 0.610, -0.03], ['H', -2.040, -0.740, 0.94], ['H', -2.040, -0.850, -0.82], ['H', -0.380, 1.030, -0.95],
            ['H', -0.370, 1.140, 0.81], ['H', 0.450, -1.330, -0.82], ['H', 0.470, -1.210, 0.95], ['H', 2.500, -0.750, 0.02]]
HF = {'method': 'hf', 'basis': 'sto-3g', 'scf': {'conv': 'tight'}}
HEAD = [3, 4, 10, 11, 12]            # CH2OH


def engine(level, atoms=PROPANOL, solvent=None, options=None, charge=0):
    mol = Molecule([a[0] for a in atoms], [a[1:] for a in atoms], charge)
    ctx = Context(tempfile.mkdtemp(prefix='oniom-'), {'resources': {'threads': int(os.environ['OMP_NUM_THREADS']), 'memMB': 2000}})
    return make(ctx, normalize(level), mol, solvent, options or {})


def layered(high, low, atoms=HEAD, **o):
    return dict(high, oniom={'high': atoms, 'low_level': low, **o})


def numeric(e, x, picks, h=1e-3):
    out = []
    for a, c in picks:
        v = []
        for s in (1, -1):
            y = x.copy()
            y[a, c] += s * h * 0.529177210903
            v.append(e.energy_gradient(y, need_grad=False)[0])
        out.append((v[0] - v[1]) / (2 * h))
    return np.array(out)


class Layers(unittest.TestCase):
    def test_link_atoms(self):
        """Bağ atomu iki sınır atomunu birleştiren doğru üzerinde, g = (r_C + r_H)/(r_C + r_C) uzaklıkta."""
        mol = Molecule([a[0] for a in PROPANOL], [a[1:] for a in PROPANOL])
        p = Part(mol, [i - 1 for i in HEAD], 0, 1, 'yüksek')
        self.assertEqual(p.links, [(2, 1)])
        self.assertAlmostEqual(p.g[0], (0.76 + 0.31) / (2 * 0.76), delta=1e-12)
        x = np.array(mol.coords)
        h = np.array(p.mol.coords)[-1]
        np.testing.assert_allclose(h, x[2] + g_factor(6, 6) * (x[1] - x[2]), atol=1e-12)
        self.assertEqual(p.mol.symbols, ['C', 'O', 'H', 'H', 'H', 'H'])
        self.assertAlmostEqual(np.linalg.norm(h - x[2]), 1.07, delta=0.03)

    def test_same_level_equals_full_calculation(self):
        """Bütün katmanlar aynı yöntemdeyse enerji ve gradyan tam hesabınkidir (iki ve üç katman)."""
        for lv, low in ((HF, HF), ({'method': 'gfn2'}, {'method': 'gfn2'})):
            ref = engine(lv)
            x = np.array(ref.mol.coords)
            e0, g0 = ref.energy_gradient(x)
            for extra in ({}, {'atoms': [4, 12], 'mid': [3, 10, 11], 'mid_level': low}):
                with self.subTest(level=lv['method'], layers=2 + bool(extra)):
                    e, g = engine(layered(lv, low, **extra)).energy_gradient(x)
                    self.assertAlmostEqual(e, e0, delta=1e-8)
                    self.assertLess(np.abs(g - g0).max(), 1e-6)

    def test_gradient_matches_numeric(self):
        """Bağ atomu payı ve elektronik gömmede çevre atomlarına düşen kuvvet dahil."""
        picks = [(1, 0), (2, 1), (3, 0), (0, 2), (8, 1)]
        for name, lv in (('2 katman', layered(HF, {'method': 'gfn2'})),
                         ('3 katman', layered(HF, {'method': 'gfnff'}, atoms=[4, 12], mid=[3, 10, 11], mid_level={'method': 'gfn2'})),
                         ('gömme', layered(HF, {'method': 'gfn2'}, embed='charge'))):
            with self.subTest(name):
                e = engine(lv)
                x = np.array(e.mol.coords)
                g = e.energy_gradient(x)[1]
                n = numeric(e, x, picks)
                self.assertLess(np.abs(n - np.array([g[a, c] for a, c in picks])).max(), 1e-5)
                self.assertLess(np.abs(g.sum(0)).max(), 1e-5)

    def test_electronic_embedding_uses_point_charges(self):
        """Yüksek katman enerjisi, aynı yüklerle doğrudan nokta yük hesabının enerjisi; sınır yükü komşulara kayar."""
        from pyscf import gto, qmmm, scf
        q = [0.1, -0.2, 0.05, -0.6, 0.02, 0.03, 0.04, 0.05, 0.06, 0.02, 0.03, 0.4]
        e = engine(layered(HF, {'method': 'gfn2'}, embed='charge', charges=q))
        x = np.array(e.mol.coords)
        e.energy_gradient(x, need_grad=False)
        # model: C3 O4 H10 H11 H12; sınır atomu C2 → komşuları C1, H8, H9
        self.assertEqual(len(e.shifted), 6)
        np.testing.assert_allclose(e.shifted, [0.1 - 0.2 / 3, 0.02, 0.03, 0.04, 0.05 - 0.2 / 3, 0.06 - 0.2 / 3], atol=1e-12)
        m = gto.M(atom=[[s, tuple(c)] for s, c in zip(e.model.mol.symbols, e.model.coords(x))], basis='sto-3g', verbose=0)
        mf = qmmm.mm_charge(scf.RHF(m), x[[0, 4, 5, 6, 7, 8]], e.shifted).run(conv_tol=1e-12)
        self.assertAlmostEqual(e.energies['high'], mf.e_tot, delta=1e-8)

    def test_hessian_is_assembled_from_layers(self):
        from molview_qm.props import hessian
        e = engine(layered(HF, {'method': 'gfn2'}))
        x = np.array(e.mol.coords)
        e.energy_gradient(x)
        h, apt = e.hessian()
        num, dip = hessian.numeric(e, x, dipole=True)
        self.assertLess(np.abs(h - num).max(), 2e-3)
        self.assertLess(np.abs(apt - dip).max(), 5e-3)
        self.assertLess(np.abs(h.reshape(12, 3, 12, 3).sum(2)).max(), 1e-3)          # öteleme değişmezliği
        self.assertIsNone(engine(layered(HF, {'method': 'gfn2'}, embed='charge')).hessian())

    def test_pool_memory_counts_the_layer_only(self):
        """Paralel işçi sayısı: temel set yalnız yüksek katman (bağ atomu dahil) için sayılır."""
        from molview_qm import pool
        mol = Molecule([a[0] for a in PROPANOL], [a[1:] for a in PROPANOL], 0)
        high = {'method': 'dft', 'xc': 'b3lyp', 'basis': 'def2-svp'}
        lay = normalize(layered(high, {'method': 'gfnff'}))
        head = Part(mol, [i - 1 for i in HEAD], 0, 1, 'high').mol
        self.assertEqual(pool.basis_size(mol, lay), pool.basis_size(head, normalize(high)))
        self.assertAlmostEqual(pool.memory_mb(mol, lay), pool.memory_mb(head, normalize(high)) + 300.0)
        two = normalize(layered(high, high))
        self.assertGreater(pool.memory_mb(mol, two), pool.memory_mb(mol, normalize(high)))

    def test_errors(self):
        for lv, pat in ((layered(HF, {'method': 'gfn2'}, atoms=[]), 'Yüksek katmanda'), (layered(HF, {'method': 'gfn2'}, atoms=list(range(1, 13))), 'Düşük katmanda atom kalmadı'),
                        (layered(HF, {'method': 'gfn2'}, mid=[4], mid_level={'method': 'gfn2'}), 'iki katmanda'), (layered(HF, {'method': 'gfn2'}, mult=2), 'çokluğu olmaz'),
                        (layered({'method': 'gfn2'}, {'method': 'gfnff'}, embed='charge'), 'Elektronik gömme'), (layered(HF, {'method': 'gfn2'}, embed='x'), 'gömme türü')):
            with self.subTest(pat), self.assertRaisesRegex(QMError, pat):
                engine(lv)
        self.assertEqual(label(normalize(layered(HF, {'method': 'gfnff'}, mid=[3], mid_level={'method': 'gfn2'}, embed='charge', atoms=[4, 12]))), 'ONIOM(HF/STO-3G : GFN2 : GFN-FF)-EE')


class PointCharges(unittest.TestCase):
    ROWS = [[2.5, 0.3, 0.2, -0.8], [3.1, 0.9, 0.1, 0.4], [-2.2, 1.0, -0.5, 0.35]]
    WATER = [['O', 0, 0, .1173], ['H', 0, .7572, -.4692], ['H', 0, -.7572, -.4692]]

    def test_energy_and_gradient(self):
        from pyscf import gto, qmmm, scf
        a = np.array(self.ROWS)
        m = gto.M(atom=[[s, c] for s, *c in self.WATER], basis='sto-3g', verbose=0)
        mf = qmmm.mm_charge(scf.RHF(m), a[:, :3], a[:, 3]).run(conv_tol=1e-12)
        e = engine(HF, self.WATER, options={'point_charges': self.ROWS})
        en, g = e.energy_gradient(np.array(e.mol.coords))
        self.assertAlmostEqual(en, mf.e_tot, delta=1e-9)
        grad = mf.nuc_grad_method()
        grad.verbose = 0
        self.assertLess(np.abs(g - grad.kernel()).max(), 5e-7)              # iki SCF'nin yakınsama artığı
        self.assertLess(np.abs(g.sum(0) + e.charge_forces().sum(0)).max(), 1e-8)
        self.assertEqual(e.properties()['point_charges']['n'], 3)
        self.assertIn('nokta yük', e.analytic_hessian_reason())               # yoğunluk uydurmasız HF

    def test_analytic_hessian(self):
        """Nokta yüklerle ve düzgün alanda analitik Hessian, dipol türevleri = analitik gradyanların sayısal türevi."""
        from molview_qm.props import hessian
        for lv, opts in ((dict(HF, df=True), {'point_charges': self.ROWS}),
                         ({'method': 'dft', 'xc': 'pbe0', 'basis': 'def2-svp', 'grid': 4, 'scf': {'conv': 'tight'}}, {'field': [0.004, -0.006, 0.009], 'point_charges': self.ROWS})):
            with self.subTest(level=lv['method']):
                e = engine(lv, self.WATER, options=opts)
                x = np.array(e.mol.coords)
                e.energy_gradient(x)
                self.assertIsNone(e.analytic_hessian_reason())
                h, apt = e.hessian()
                num, dip = hessian.numeric(e, x, dipole=True)
                self.assertLess(np.abs(h - num).max(), 2e-4 if lv['method'] == 'dft' else 1e-4)
                self.assertLess(np.abs(np.reshape(apt, (-1, 3)) - np.reshape(dip, (-1, 3))).max(), 2e-3)

    def test_magnetic_response_includes_charges(self):
        """Yük potansiyelinin GIAO türevi: çekirdek konumlarına çekirdek yükleri konunca kitaplığın çekirdek terimine eşit; EFG'ye katkı q(3zz − r²)/r⁵."""
        from molview_qm.props.magnetic import Magnetic
        e = engine(HF, self.WATER, options={'point_charges': [[0, 0, 3.1173, 0.5]]})
        e.energy_gradient(np.array(e.mol.coords), need_grad=False)
        m = Magnetic(e._base_mf())
        ref = -m.mol.intor_asymmetric('int1e_ignuc', 3)
        self.assertLess(np.abs(m._charge_h10(m.mol.atom_coords(), m.mol.atom_charges()) - ref).max(), 1e-9)
        self.assertGreater(np.abs(m._point_h10()).max(), 1e-4)
        v = m.efg([0])[0]
        m.mf.point_charges = None
        self.assertAlmostEqual((v - m.efg([0])[0])[2, 2], 2 * 0.5 / (3 / 0.529177210903) ** 3, delta=1e-10)

    def test_excited_state_gradient_includes_external_terms(self):
        """Uyarılmış durum ve taban durum–uyarılmış durum ceza işlevi: nokta yük ve dış alan kuvvetleri sayısal türeve eşit."""
        from molview_qm.tasks.td import ExcitedEngine
        lv = {'method': 'dft', 'xc': 'camb3lyp', 'basis': 'def2-svp', 'disp': 'none', 'grid': 5, 'scf': {'conv': 'tight'}}
        for opts, pair in (({'point_charges': self.ROWS}, None), ({'field': [0.0, 0.004, -0.006]}, None), ({'point_charges': self.ROWS}, (0, 1))):
            with self.subTest(opts=list(opts), pair=pair):
                x = np.array([a[1:] for a in self.WATER])
                e = ExcitedEngine(engine(lv, self.WATER, options=opts), 'dft', 'tda', 1, 3, pair)
                g = e.energy_gradient(x)[1]
                for (a, c), v in zip([(0, 2), (1, 1)], numeric(e, x, [(0, 2), (1, 1)], 2e-3)):
                    self.assertAlmostEqual(g[a, c], v, delta=3e-4 if pair else 8e-5)      # ceza işlevi ızgara artığını büyütür

    def test_errors(self):
        near = [[0, 0, 0.12, 1.0]]
        with self.assertRaisesRegex(QMError, 'yakınında'):
            engine(HF, self.WATER, options={'point_charges': near}).energy_gradient([c for _, *c in self.WATER])
        with self.assertRaisesRegex(QMError, '4 sayı'):
            engine(HF, self.WATER, options={'point_charges': [[1, 2, 3]]})
        with self.assertRaisesRegex(QMError, 'örtük çözücüyle'):
            engine(HF, self.WATER, solvent={'model': 'pcm', 'name': 'water'}, options={'point_charges': self.ROWS})


class Jobs(unittest.TestCase):
    def run_job(self, *steps):
        import json
        d = tempfile.mkdtemp(prefix='oniom-is-')
        with open(os.path.join(d, 'job.json'), 'w', encoding='utf-8') as f:
            json.dump({'schema': 1, 'title': 't', 'molecule': {'atoms': PROPANOL, 'charge': 0, 'mult': 1}, 'steps': list(steps), 'resources': {'threads': 2, 'memMB': 2000}}, f)
        try:
            job.run_job(os.path.join(d, 'job.json'))
        except QMError:
            pass                                                               # hata result.json'dadır
        with open(os.path.join(d, 'result.json'), encoding='utf-8') as f:
            return json.load(f)

    def test_optimize_and_frequencies(self):
        lv = layered({'method': 'hf', 'basis': 'sto-3g'}, {'method': 'gfn2'})
        r = self.run_job({'type': 'opt', 'level': lv, 'options': {'convergence': 'tight'}}, {'type': 'freq', 'level': '@prev', 'options': {}})
        self.assertTrue(r['ok'], r)
        a, b = r['steps']
        self.assertEqual(a['method_label'], 'ONIOM(HF/STO-3G : GFN2)')
        self.assertEqual(a['oniom']['links'], [{'inner': 3, 'outer': 2, 'g': round(g_factor(6, 6), 5)}])
        k = a['oniom']['energies_Eh']
        self.assertAlmostEqual(k['real'] - k['model-low'] + k['high'], a['energy']['total_Eh'], delta=1e-9)
        self.assertFalse([f for f in b['freqs_cm'] if f < 0])
        self.assertEqual(len(b['freqs_cm']), 30)

    def test_unsupported_task(self):
        r = self.run_job({'type': 'polar', 'level': layered({'method': 'hf', 'basis': 'sto-3g'}, {'method': 'gfn2'}), 'options': {}})
        self.assertFalse(r['ok'])
        self.assertIn('ONIOM', r['error']['msg'])


if __name__ == '__main__':
    unittest.main()
