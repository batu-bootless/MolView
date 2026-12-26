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

    def test_metal_bonds_are_not_capped(self):
        """Mg²⁺–O eşgüdüm bağı katman sınırında kalınca verici oksijene bağ atomu konmaz; C–C ve Al–O kapatılır."""
        from molview_qm.engines.oniom_eng import cut_bonds
        wat = [['O', 2.05, 0, 0], ['H', 2.63, 0.77, 0], ['H', 2.63, -0.77, 0]]
        mol = Molecule(['Mg'] + [a[0] for a in wat], [[0, 0, 0]] + [a[1:] for a in wat], 2)
        self.assertEqual(cut_bonds(mol, [1, 2, 3]), [])
        self.assertEqual(cut_bonds(mol, [0]), [])
        al = Molecule(['Al'] + [a[0] for a in wat], [[0, 0, 0]] + [[a[1] - 0.2, *a[2:]] for a in wat], 3)
        self.assertEqual(cut_bonds(al, [1, 2, 3]), [(1, 0)])
        e = engine({'method': 'gfn2', 'oniom': {'high': [2, 3, 4], 'low_level': {'method': 'gfnff'}, 'charge': 0}}, [['Mg', 0, 0, 0]] + wat, charge=2)
        self.assertEqual(e.high.natoms, 3)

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
        # APT'nin sayısal karşılığı dipolün sonlu farkıdır ve kendi hatası adıma göre %0,3 (0,005 Å) ile
        # %1,5 (0,0025 Å) arasında değişir; işlemcinin matris kitaplığı da son hanelere karışır. Bu yüzden
        # ölçüt APT'nin büyüklüğüne göredir: katmanlar yanlış birleştirilirse sapma onlarca yüzde olur.
        self.assertGreater(np.abs(apt).max(), 0.1)
        self.assertLess(np.abs(apt - dip).max(), 0.03 * np.abs(apt).max())
        self.assertLess(np.abs(h.reshape(12, 3, 12, 3).sum(2)).max(), 1e-3)          # öteleme değişmezliği

    def test_hessian_terms_are_summed_with_signs_and_mapping(self):
        """Katmanların Hessian ve APT'leri çıkarmalı formülle, parça eşlemesiyle toplanır (kesin eşitlik).

        Yukarıdaki sayısal karşılaştırma yöntemin kendi hatasıyla sınırlı; burada katmanların döndürdüğü
        matrisler kaydedilip birleştirme makinenin aritmetiğinden bağımsız olarak denetlenir.
        """
        from molview_qm.props import hessian
        e = engine(layered(HF, {'method': 'gfn2'}))
        x = np.array(e.mol.coords)
        e.energy_gradient(x)
        seen, real = [], hessian.numeric
        engines = [t[1] for t in e.terms] + [e.high]

        def spy(eng, fn):
            def go(*a, **k):
                r = fn(*a, **k)
                seen.append((eng, r))
                return r
            return go
        olds = {}
        for eng in engines:
            if getattr(eng, 'hessian', None):
                olds[eng] = eng.hessian
                eng.hessian = spy(eng, eng.hessian)
        hessian.numeric = lambda eng, *a, **k: seen.append((eng, real(eng, *a, **k))) or seen[-1][1]
        try:
            h, apt = e.hessian()
        finally:
            hessian.numeric = real
            for eng, fn in olds.items():
                eng.hessian = fn

        got = dict((id(eng), r) for eng, r in seen)
        self.assertEqual(len(got), len(engines))                       # her katman bir kez soruldu
        he = np.zeros_like(h)
        ae = np.zeros_like(apt)
        for sign, eng, part in [(s, g, p) for s, g, p, _ in e.terms] + [(1, e.high, e.model)]:
            a, d = got[id(eng)]
            he += sign * (part.hessian(a) if part else a)
            ae += sign * (np.tensordot(part.t.T, d, 1) if part else d)
        np.testing.assert_allclose(h, he, atol=1e-12)
        np.testing.assert_allclose(apt, ae, atol=1e-12)
        self.assertEqual(sorted(s for s, _, _, _ in e.terms), [-1, 1])  # düşük düzey: gerçek sistem eksi model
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


def chain(n=18, noise=0.10):
    """Uzamış CH3–(CH2)n−1–OH zinciri, atomları rastgele kaydırılmış. 1: O, 2: OH hidrojeni, 3: C1, 4–5: C1'in hidrojenleri."""
    c = np.array([[1.27 * k, 0.42 * (-1) ** k, 0.0] for k in range(-1, n)])         # c[0]: O, c[1]: C1 …
    c[0] = c[1] + (c[0] - c[1]) * 1.42 / np.linalg.norm(c[0] - c[1])
    atoms = [['O', *c[0]], ['H', *(c[0] + [-0.45, 0.85, 0.0])]]
    for k in range(1, n + 1):
        up = np.sign(c[k][1])
        atoms += [['C', *c[k]], ['H', *(c[k] + [0, 0.63 * up, 0.89])], ['H', *(c[k] + [0, 0.63 * up, -0.89])]]
    atoms.append(['H', *(c[n] + [0.89, -0.63 * np.sign(c[n][1]), 0.0])])
    rng = np.random.default_rng(4)
    return [[e, *(np.array(r) + noise * rng.uniform(-1, 1, 3)).tolist()] for e, *r in atoms]


class Environment(unittest.TestCase):
    """Çevrenin kuvvet alanında gevşetilmesi: süreç içi kitaplık, ön koşullu iniş, mikro yineleme."""

    @classmethod
    def setUpClass(cls):
        cls.atoms = chain()
        cls.x = np.array([a[1:] for a in cls.atoms], dtype=float)

    def test_library_gives_the_same_surface_as_the_program(self):
        from molview_qm.engines import xtb_eng
        a, b = engine({'method': 'gfnff'}, self.atoms), engine({'method': 'gfnff'}, self.atoms)
        b.ff = False                                        # hep program
        rng = np.random.default_rng(1)
        for k in range(3):
            y = self.x + 0.03 * k * rng.normal(size=self.x.shape)
            (ea, ga), (eb, gb) = a.energy_gradient(y), b.energy_gradient(y)
            self.assertAlmostEqual(ea, eb, delta=1e-7)
            np.testing.assert_allclose(ga, gb, atol=1e-6)
        if xtb_eng.lib_path('xtb'):
            self.assertTrue(a.ff)
        np.testing.assert_allclose(a.dipole_au(), b.dipole_au(), atol=2e-3)     # son noktanın dipolü, ilkinin değil
        np.testing.assert_allclose(a.properties()['charges']['eeq'], b.properties()['charges']['eeq'], atol=1e-6)

    def test_library_failure_falls_back_to_the_program(self):
        e = engine({'method': 'gfnff'}, self.atoms)
        want = e.energy_gradient(self.x)[0]

        def broken(_):
            raise RuntimeError('kitaplık hatası')
        e.ff = broken
        self.assertAlmostEqual(e.energy_gradient(self.x)[0], want, delta=1e-7)
        self.assertIs(e.ff, False)

    def test_model_hessian_is_symmetric_positive_and_blockwise(self):
        from molview_qm.fast import relax
        z = [a[0] for a in self.atoms]
        n = len(z)
        full = relax.model_hessian(z, self.x, np.arange(n))
        np.testing.assert_allclose(full, full.T, atol=1e-12)
        w = np.linalg.eigvalsh(full)
        self.assertGreater(w[0], 0.9 * relax.FLOOR)
        self.assertLess((w < 1.1 * relax.FLOOR).sum(), 10)  # yalnız öteleme, dönme ve yakını tabanda
        env = np.arange(10, n, 2)
        pick = (3 * env[:, None] + np.arange(3)).ravel()
        np.testing.assert_allclose(relax.model_hessian(z, self.x, env), full[np.ix_(pick, pick)], atol=1e-12)

    def test_relax_beats_plain_descent(self):
        """Aynı ölçüte, düz L-BFGS'nin adımlarının en çok %70'iyle iner; ortam dışı atomlar yerinde kalır."""
        from scipy.optimize import minimize
        from molview_qm.fast import relax
        env = np.arange(10, len(self.atoms))
        goal, h = 1.5e-4, 0.529177210903
        e = engine({'method': 'gfnff'}, self.atoms)
        x, _, g, calls, ok = relax.minimize(e.energy_gradient, self.x, env, [a[0] for a in self.atoms], goal)
        self.assertTrue(ok)
        self.assertLess(np.abs(g[env]).max(), goal)
        np.testing.assert_array_equal(x[:10], self.x[:10])
        count = [0]

        def fun(v):
            y = self.x.copy()
            y[env] = v.reshape(-1, 3)
            en, gr = e.energy_gradient(y)
            count[0] += 1
            return en, gr[env].ravel() / h
        minimize(fun, self.x[env].ravel(), jac=True, method='L-BFGS-B', options={'maxiter': 600, 'maxfun': 600, 'gtol': goal / h, 'ftol': 1e-14, 'maxcor': 20})
        self.assertLess(calls, 0.7 * count[0])

    def test_expensive_layer_learns_the_difference(self):
        """DFT yüksek katman GFN2'nin yüzeyi üzerinden iner: aynı en küçük nokta, daha az yüksek düzey gradyan."""
        from molview_qm import oniom_opt, optimizer
        lv = layered({'method': 'dft', 'xc': 'pbe', 'basis': 'sto-3g'}, {'method': 'gfnff'}, [1, 2, 3, 4, 5])
        mol = Molecule([a[0] for a in self.atoms], self.x.tolist())
        out = []
        for learn in (True, False):
            e = engine(lv, self.atoms)
            keep = optimizer.LEARN_ATOMS
            optimizer.LEARN_ATOMS = keep if learn else 0
            try:
                ok, x, n, en = oniom_opt.run(e, e.ctx, mol, 'normal', 80, [{'type': 'atom', 'atoms': [len(self.atoms) - 1], 'value': None}], optimizer.Trajectory(e.ctx, mol))
            finally:
                optimizer.LEARN_ATOMS = keep
            self.assertTrue(ok)
            np.testing.assert_array_equal(x[-1], self.x[-1])        # dondurulan atom
            en2, g = e.energy_gradient(x)
            self.assertAlmostEqual(en2, en[-1], delta=1e-7)
            self.assertLess(np.abs(g[:-1]).max(), optimizer.CRITERIA['normal'][2])
            out.append((en2, n))
        self.assertAlmostEqual(out[0][0], out[1][0], delta=2e-4)
        self.assertLess(out[0][1], out[1][1])

    def test_cheap_layers_descend_together(self):
        """Bütün katmanlar ucuzsa atomlar birlikte iner: ölçütler sağlanır, dondurulan atom kımıldamaz, mikro yinelemeyle aynı en küçük nokta."""
        from unittest import mock
        from molview_qm import oniom_opt, optimizer
        from molview_qm.errors import QMError
        lv = layered({'method': 'gfn2'}, {'method': 'gfnff'}, [1, 2, 3, 4, 5])
        mol = Molecule([a[0] for a in self.atoms], self.x.tolist())
        fixed = [{'type': 'atom', 'atoms': [len(self.atoms) - 1], 'value': None}]
        go = lambda e: oniom_opt.run(e, e.ctx, mol, 'normal', 120, fixed, optimizer.Trajectory(e.ctx, mol))   # noqa: E731
        e = engine(lv, self.atoms)
        with mock.patch.object(optimizer, 'run_internal', side_effect=AssertionError('mikro yinelemeye düşmemeli')):
            ok, x, _, en = go(e)
        self.assertTrue(ok)
        np.testing.assert_array_equal(x[-1], self.x[-1])
        en2, g = e.energy_gradient(x)
        self.assertAlmostEqual(en2, en[-1], delta=1e-7)
        self.assertLess(np.sqrt((g[:-1] ** 2).sum(1)).max(), optimizer.CRITERIA['normal'][2])
        with mock.patch.object(oniom_opt, '_cheap_everywhere', return_value=False):
            ok, _, _, ref = go(engine(lv, self.atoms))
        self.assertTrue(ok)
        self.assertAlmostEqual(en[-1], ref[-1], delta=2e-4)
        # Bir adımda elektronik çözüm yakınsamazsa olağan yol son noktadan sürer
        e, real, count = engine(lv, self.atoms), None, [0]
        real = e.energy_gradient

        def flaky(c, need_grad=True):
            count[0] += 1
            if count[0] == 6:
                raise QMError('E_SCF')
            return real(c, need_grad)
        e.energy_gradient = flaky
        ok, _, _, en3 = go(e)
        self.assertTrue(ok)
        self.assertGreater(count[0], 6)
        self.assertAlmostEqual(en3[-1], ref[-1], delta=2e-4)

    def test_events_stay_clean(self):
        """Kitaplığın ekrana yazdığı tablo olay akışına karışmaz: stdout'un her satırı JSON'dur."""
        import json
        import subprocess
        d = tempfile.mkdtemp(prefix='oniom-')
        lv = {'method': 'gfn2', 'oniom': {'high': [1, 2, 3, 4, 5], 'low_level': {'method': 'gfnff'}}}
        with open(os.path.join(d, 'job.json'), 'w', encoding='utf-8') as f:
            json.dump({'schema': 1, 'resources': {'threads': 2, 'memMB': 2000}, 'molecule': {'atoms': self.atoms, 'charge': 0, 'mult': 1},
                       'steps': [{'type': 'opt', 'level': lv, 'options': {'maxcycles': 60}}]}, f)
        run = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver', 'run.py')
        r = subprocess.run([sys.executable, '-I', run, os.path.join(d, 'job.json')], capture_output=True, encoding='utf-8', timeout=300, check=False)
        self.assertEqual(r.returncode, 0, r.stdout[-800:] + r.stderr[-800:])
        ev = [json.loads(x) for x in r.stdout.splitlines() if x.strip()]
        self.assertEqual(ev[-1]['ev'], 'done')
        with open(os.path.join(d, 'result.json'), encoding='utf-8') as f:
            st = json.load(f)['steps'][-1]
        self.assertTrue(st['converged'])
        self.assertEqual(st['optimizer'], 'micro')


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
