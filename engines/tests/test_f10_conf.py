"""F10 — konformer araması: çizge ve döner bağlar, halka çevirme, simetri eşdeğerli RMSD, tekilleştirme,
stereokimya denetimi, Boltzmann ağırlıkları; bütan, sikloheksan ve spektrum ortalamaları (gerçek motorla).

Kaynak aralıkları: bütan gauş–anti ΔE 0,5–1,0 kcal/mol (deney 0,67; CCSD(T) elektronik 0,60). İki ayna eşi gauş
olduğundan 298 K'de pay bu aralığa karşılık %46–27'dir (0,67 → %39; 0,60 → %42).
sikloheksan çapraz kayık (twist-boat) 5–7 kcal/mol (deney 5,5).
"""
import itertools
import math
import os
import sys
import unittest
import warnings

import numpy as np

from helpers import mol, run_job

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver'))
warnings.simplefilter('ignore')

from molview_qm import confgen as CG  # noqa: E402

GFN2 = {'method': 'gfn2'}


def _unit(v):
    v = np.asarray(v, dtype=float)
    return v / np.linalg.norm(v)


def with_h(heavy, bonds, nh, r=1.09):
    """sp³ iskelete H ekler: heavy [(el, x, y, z)], nh[i] = atomdaki H sayısı."""
    x = np.array([h[1:] for h in heavy], dtype=float)
    out = [list(h) for h in heavy]
    for i, n in enumerate(nh):
        nb = [b if a == i else a for a, b in bonds if i in (a, b)]
        v = [_unit(x[k] - x[i]) for k in nb]
        if n == 3:
            u = v[0]
            t = np.array([1.0, 0.3, 0.2]) if abs(u[0]) < 0.8 else np.array([0.2, 1.0, 0.3])
            far = [k for a, b in bonds for k in (a, b) if nb[0] in (a, b) and k not in (i, nb[0])]
            if far:
                t = x[far[0]] - x[nb[0]]
            e1 = _unit(t - (t @ u) * u)
            e2 = np.cross(u, e1)
            for k in range(3):
                p = math.pi + 2 * math.pi * k / 3
                d = -u / 3 + math.sqrt(8) / 3 * (math.cos(p) * e1 + math.sin(p) * e2)
                out.append(['H', *(x[i] + r * d)])
        elif n == 2:
            b = -_unit(v[0] + v[1])
            c = _unit(np.cross(v[0], v[1]))
            for s in (1, -1):
                out.append(['H', *(x[i] + r * (b * math.cos(math.radians(54)) + s * c * math.sin(math.radians(54))))])
        elif n == 1:
            out.append(['H', *(x[i] - r * _unit(sum(v)))])
    return out


def chain(n, elements=None):
    """n atomlu anti zincir (iskelet)."""
    el = elements or 'C' * n
    a = math.radians(112 / 2)
    return [[el[k], 1.53 * math.sin(a) * k, 1.53 * math.cos(a) * (k % 2), 0.0] for k in range(n)], [(k, k + 1) for k in range(n - 1)]


def butane():
    h, b = chain(4)
    return with_h(h, b, [3, 2, 2, 3])


def cyclohexane(sub=None):
    """Sandalye; sub: {köşe: 'eq' | 'ax'} → o köşede H yerine CH₃ iskeleti."""
    at, hs = [], []
    for k in range(6):
        s = 1 if k % 2 == 0 else -1
        c, sn = math.cos(math.pi * k / 3), math.sin(math.pi * k / 3)
        p = np.array([1.468 * c, 1.468 * sn, 0.25 * s])
        at.append(['C', *p])
        hs.append(('H', p + 1.10 * np.array([0, 0, s])))
        hs.append(('H', p + 1.10 * _unit([c, sn, -0.33 * s])))
    return at + [[e, *p] for e, p in hs]


def _achiral(g):
    return any(s < 0 for _, s in CG.symmetry_ops(g, CG.Matcher(g)))


def _arr(atoms):
    return [a[0] for a in atoms], np.array([a[1:] for a in atoms], dtype=float)


class Graphs(unittest.TestCase):
    def test_rotors(self):
        s, x = _arr(butane())
        g = CG.Graph(s, x)
        r = CG.rotors(g)
        self.assertEqual([q['bond'] for q in r], [[1, 2]], 'CH₃ dönmeleri atlanır')
        self.assertEqual(r[0]['atoms'], [0, 1, 2, 3])
        self.assertEqual(r[0]['values'], [60.0, 180.0, 300.0])
        self.assertAlmostEqual(abs(CG.dihedral(x, 0, 1, 2, 3)), 180, delta=1e-6)

    def test_ring_bonds_do_not_rotate(self):
        s, x = _arr(cyclohexane())
        g = CG.Graph(s, x)
        self.assertEqual((len(g.ring_bonds), len(g.rings), len(g.rings[0])), (6, 1, 6))
        self.assertEqual(CG.rotors(g), [])
        self.assertEqual(len(CG.flexible_corners(g)), 6)
        self.assertEqual(len(set(g.classes[:6])), 1)

    def test_conjugated_and_amide_bonds(self):
        # Asetamid iskeleti: C–C(=O)–N; amit C–N yalnız istenirse döner
        a = [['C', 0, 0, 0], ['C', 1.52, 0, 0], ['O', 2.13, 1.07, 0], ['N', 2.18, -1.17, 0], ['H', 3.19, -1.19, 0], ['H', 1.68, -2.05, 0],
             ['H', -0.36, 1.03, 0], ['H', -0.37, -0.52, 0.89], ['H', -0.37, -0.52, -0.89]]
        g = CG.Graph(*_arr(a))
        self.assertEqual(CG.rotors(g), [])
        self.assertEqual([r['kind'] for r in CG.rotors(g, amide=True)], [], 'NH₂ ucu eşdeğer: 180° aynı yapı')
        a[4] = ['C', 3.63, -1.21, 0]
        a += [['H', 3.99, -1.7, 0.9], ['H', 3.99, -1.7, -0.9], ['H', 4.0, -0.18, 0]]
        g = CG.Graph(*_arr(a))
        self.assertEqual(CG.rotors(g), [])
        r = CG.rotors(g, amide=True)
        self.assertEqual([(q['kind'], q['values']) for q in r], [('planar', [0.0, 180.0])])

    def test_set_dihedral_keeps_bonds(self):
        s, x = _arr(butane())
        g = CG.Graph(s, x)
        y = CG.set_dihedral(g, x, [0, 1, 2, 3], 63.0)
        self.assertAlmostEqual(CG.dihedral(y, 0, 1, 2, 3), 63.0, places=8)
        for i, j in g.edges():
            self.assertAlmostEqual(np.linalg.norm(y[i] - y[j]), np.linalg.norm(x[i] - x[j]), places=10)

    def test_corner_flip(self):
        s, x = _arr(cyclohexane())
        g = CG.Graph(s, x)
        c = CG.flexible_corners(g)[0]
        y = CG.flip_corner(g, x, c)
        for i, j in g.edges():
            self.assertAlmostEqual(np.linalg.norm(y[i] - y[j]), np.linalg.norm(x[i] - x[j]), places=9)
        self.assertTrue(CG.same_stereo(CG.stereo_signs(g, x), CG.stereo_signs(g, y)))
        z = lambda q, k: q[k][2]  # noqa: E731
        i = c[1]
        self.assertLess(z(x, i) * z(y, i), 0, 'köşe düzlemin öbür yanına geçer')


class Rmsd(unittest.TestCase):
    def setUp(self):
        self.s, self.x = _arr(butane())
        self.g = CG.Graph(self.s, self.x)
        self.m = CG.Matcher(self.g)

    def test_invariance(self):
        rng = np.random.default_rng(3)
        q, _ = np.linalg.qr(rng.normal(size=(3, 3)))
        q *= np.sign(np.linalg.det(q))
        self.assertLess(self.m.rmsd(self.x, self.x @ q + [3, -2, 1]), 1e-6)

    def test_symmetry_equivalents(self):
        """Zincirin iki ucunu değiştirmek RMSD'yi değiştirmez; düz (eşlemesiz) RMSD'de değişirdi."""
        g60 = CG.set_dihedral(self.g, self.x, [0, 1, 2, 3], 60.0)
        rev = g60.copy()
        rev[[0, 1, 2, 3]] = g60[[3, 2, 1, 0]]
        self.assertEqual(len(self.m.perms), 2)
        self.assertLess(self.m.rmsd(g60, rev), 1e-6)

    def test_mirror_images(self):
        p = CG.set_dihedral(self.g, self.x, [0, 1, 2, 3], 60.0)
        n = CG.set_dihedral(self.g, self.x, [0, 1, 2, 3], -60.0)
        self.assertGreater(self.m.rmsd(p, n), 0.3)
        self.assertLess(self.m.rmsd(p, n, mirror=True), 1e-6)
        self.assertEqual([CG.degeneracy(self.m, q, True) for q in (p, self.x)], [2, 1])
        self.assertEqual(CG.degeneracy(self.m, p, False), 1, 'kiral molekülde ayna eşi başka moleküldür')

    def test_brute_force_agreement(self):
        """Çizge özeşlemeleriyle bulunan en küçük RMSD, bütün sınıf içi permütasyonlardakiyle aynı (CF₂Cl₂ benzeri)."""
        s = ['C', 'Cl', 'Cl', 'F', 'F']
        t = np.array([[0, 0, 0], [1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], dtype=float)
        x = t * np.array([[0], [1.02], [1.02], [0.78], [0.78]])
        g = CG.Graph(s, x)
        m = CG.Matcher(g)
        self.assertEqual(len(m.perms), 4)
        y = x + np.random.default_rng(1).normal(scale=0.08, size=x.shape)

        def kabsch(a, b):
            a, b = a - a.mean(0), b - b.mean(0)
            u, sv, vt = np.linalg.svd(b.T @ a)
            sv[2] *= np.sign(np.linalg.det(u) * np.linalg.det(vt))
            return math.sqrt(max(0, ((a * a).sum() + (b * b).sum() - 2 * sv.sum()) / len(a)))
        best = min(kabsch(x, y[[0, *p, *q]]) for p in itertools.permutations((1, 2)) for q in itertools.permutations((3, 4)))
        self.assertAlmostEqual(m.rmsd(x, y), best, places=10)

    def test_superpose(self):
        p = CG.set_dihedral(self.g, self.x, [0, 1, 2, 3], 60.0) + [5, 5, 5]
        y = self.m.superpose(self.x, p)
        i = self.m.idx
        direct = math.sqrt(((y[i] - self.x[i]) ** 2).sum() / len(i))
        rev = math.sqrt(((y[i][::-1] - self.x[i]) ** 2).sum() / len(i))
        self.assertAlmostEqual(min(direct, rev), self.m.rmsd(self.x, p), places=6)

    def test_dedupe(self):
        x = self.x
        p, n = (CG.set_dihedral(self.g, x, [0, 1, 2, 3], v) for v in (63.0, -63.0))
        near = CG.set_dihedral(self.g, x, [0, 1, 2, 3], 66.0)
        rng = np.random.default_rng(0)
        c = [p, x, n, near, x + rng.normal(scale=0.01, size=x.shape)]
        k = CG.dedupe(self.m, c, [0.70, 0.0, 0.70, 0.72, 0.01])
        self.assertEqual([(q['i'], q['n'], q['mirror']) for q in k], [(1, 2, False), (0, 3, True)])
        # Enerjisi farklı benzer yapı ayrı kalır
        k = CG.dedupe(self.m, [x, near, p], [0.0, 0.7, 2.0])
        self.assertEqual(len(k), 3)


class Stereo(unittest.TestCase):
    def test_inverted_centre_detected(self):
        # CHFClBr
        t = np.array([[0, 0, 0], [1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], dtype=float) / math.sqrt(3)
        x = t * np.array([[0], [1.09], [1.35], [1.76], [1.94]])
        g = CG.Graph(['C', 'H', 'F', 'Cl', 'Br'], x)
        self.assertFalse(_achiral(g))
        ref = CG.stereo_signs(g, x)
        self.assertFalse(CG.same_stereo(ref, CG.stereo_signs(g, x * [-1, 1, 1])))
        self.assertTrue(CG.same_stereo(ref, CG.stereo_signs(g, x)))

    def test_achiral_molecules(self):
        """Sikloheksan ve 1,4-difloro türevi akiral; trans-1,2-difloro türevi kiral, cis-1,2 (mezo) akiral."""
        s, x = _arr(cyclohexane())

        def sub(*hs):
            y, e = x.copy(), list(s)
            for h in hs:
                y[h] = x[(h - 6) // 2] + (x[h] - x[(h - 6) // 2]) * 1.27
                e[h] = 'F'
            return CG.Graph(e, y)
        self.assertTrue(_achiral(CG.Graph(s, x)))
        self.assertTrue(_achiral(sub(7, 13)))           # 1,4-diekvatoral
        self.assertFalse(_achiral(sub(7, 9)))           # 1,2-diekvatoral (trans)
        self.assertTrue(_achiral(sub(6, 9)))            # 1,2-aksiyel, ekvatoral (cis)

    def test_exchange_orbits(self):
        """Bütan: CH₃ H'leri tek küme, CH₂ H'leri tek küme. Kiral 2-florobütanda CH₂ H'leri diastereotopik."""
        s, x = _arr(butane())
        g = CG.Graph(s, x)
        ops = CG.symmetry_ops(g, CG.Matcher(g))
        o = CG.orbits(range(g.n), ops, lambda m, a: m[a])
        self.assertEqual(sorted(len(k) for k in o), [2, 2, 4, 6])
        h2 = [k for k in g.nb[1] if s[k] == 'H']
        y = x.copy()
        y[h2[0]] = x[1] + (x[h2[0]] - x[1]) * 1.27
        e = list(s)
        e[h2[0]] = 'F'
        g = CG.Graph(e, y)
        self.assertFalse(_achiral(g))
        o = CG.orbits(range(g.n), CG.symmetry_ops(g, CG.Matcher(g)), lambda m, a: m[a])
        self.assertEqual(sorted(len(k) for k in o), [1] * 8 + [3, 3])

    def test_vinyl_hydrogens_stay_distinct(self):
        """Propen: =CH₂ H'leri (cis, trans) ayrı; etende dört H eşdeğer."""
        a = [['C', 0, 0.667, 0], ['C', 0, -0.667, 0], ['H', 0.93, 1.23, 0], ['H', -0.93, 1.23, 0], ['H', 0.93, -1.23, 0], ['H', -0.93, -1.23, 0]]
        g = CG.Graph(*_arr(a))
        o = CG.orbits(range(6), CG.symmetry_ops(g, CG.Matcher(g)), lambda m, k: m[k])
        self.assertEqual(sorted(len(k) for k in o), [2, 4])
        c = [1.27, -1.45, 0]
        a = a[:4] + [['C', *c], a[5], ['H', 2.1, -0.75, 0], ['H', 1.3, -2.09, 0.88], ['H', 1.3, -2.09, -0.88]]
        g = CG.Graph(*_arr(a))
        o = CG.orbits(range(9), CG.symmetry_ops(g, CG.Matcher(g)), lambda m, k: m[k])
        self.assertEqual(sorted(len(k) for k in o), [1] * 6 + [3])

    def test_double_bond(self):
        a = [['C', 0, 0.667, 0], ['C', 0, -0.667, 0], ['F', 1.12, 1.4, 0], ['H', -0.94, 1.2, 0], ['F', -1.12, -1.4, 0], ['H', 0.94, -1.2, 0]]
        g = CG.Graph(*_arr(a))
        self.assertEqual(CG.rotors(g), [])
        ref = CG.stereo_signs(g, g.x)
        self.assertIn(('d', 0, 1), ref)
        y = g.x.copy()
        y[[4, 5], 0] *= -1
        self.assertFalse(CG.same_stereo(ref, CG.stereo_signs(g, y)))


class Generation(unittest.TestCase):
    def test_systematic_and_random(self):
        h, b = chain(8)
        s, x = _arr(with_h(h, b, [3] + [2] * 6 + [3]))
        g = CG.Graph(s, x)
        r = CG.rotors(g)
        self.assertEqual(len(r), 5)
        a, mode, n = CG.generate(g, r, [], limit=300)
        self.assertEqual((mode, n), ('systematic', 243))
        a1, mode, _ = CG.generate(g, r, [], limit=40, seed=5)
        a2, _, _ = CG.generate(g, r, [], limit=40, seed=5)
        self.assertEqual((mode, len(a1)), ('random', 40))
        self.assertTrue(all(np.array_equal(p, q) for p, q in zip(a1, a2)), 'aynı tohum aynı yapılar')
        self.assertFalse(any(CG.clash(g, q) for q in a1))


class Weights(unittest.TestCase):
    def test_boltzmann(self):
        b = CG.boltzmann([0.0, 0.7], 298.15, [1, 2])
        f = 2 * math.exp(-0.7 / (CG.R_KCAL * 298.15))
        self.assertAlmostEqual(b['weights'][1], f / (1 + f), places=12)
        self.assertAlmostEqual(sum(b['weights']), 1.0, places=12)
        self.assertAlmostEqual(b['dG_conf_kcal'], -CG.R_KCAL * 298.15 * math.log(1 + f), places=12)
        # S = −R Σ p ln(p/g)
        p = b['weights']
        s = -CG.R_KCAL * 1000 * (p[0] * math.log(p[0]) + p[1] * math.log(p[1] / 2))
        self.assertAlmostEqual(b['S_conf_cal'], s, places=9)
        hot = CG.boltzmann([0.0, 0.7], 1e6, [1, 2])['weights']
        self.assertAlmostEqual(hot[1], 2 / 3, delta=1e-3)


def _search(test, atoms, level, options, solvent=None):
    step = {'type': 'conformers', 'level': level, 'options': options}
    if solvent:
        step['solvent'] = solvent
    code, ev, res, d, err = run_job({'molecule': mol(atoms), 'steps': [step]})
    test.assertEqual(code, 0, (res or {}).get('error') or err[-800:])
    return res['steps'][0], ev, d


class Search(unittest.TestCase):
    def test_butane(self):
        s, ev, d = _search(self, butane(), GFN2, {'max_start': 50})
        c = s['conformers']
        self.assertEqual(len(c['list']), 2, c['list'])
        anti, gauche = c['list']
        self.assertAlmostEqual(abs(anti['dihedrals'][0]), 180, delta=2)
        self.assertTrue(55 < abs(gauche['dihedrals'][0]) < 75, gauche)
        self.assertEqual((anti['g'], gauche['g']), (1, 2))
        self.assertTrue(0.5 < gauche['dE_kcal'] < 1.0, gauche)
        # Pay ΔE'den gelir (iki ayna eşi gauş): 0,5–1,0 kcal/mol ↔ %46–27
        f = 2 * math.exp(-gauche['dE_kcal'] / (CG.R_KCAL * 298.15))
        self.assertAlmostEqual(gauche['weight'], f / (1 + f), places=6)
        self.assertEqual(anti['hits'] + gauche['hits'], c['starts'])
        self.assertEqual([x['name'] for x in c['stages']], ['ff', 'tb'])
        self.assertEqual(c['mode'], 'systematic')
        with open(os.path.join(d, 'conformers.xyz'), encoding='utf-8') as f:
            self.assertEqual(f.read().count('konformer'), 2)
        self.assertFalse(os.path.exists(os.path.join(d, 'conf.tmp')))
        self.assertAlmostEqual(s['energy']['total_Eh'], anti['E_Eh'], places=5)
        self.assertEqual({e['stage'] for e in ev if e['ev'] == 'conf'}, {'ff', 'tb'})

    def test_butane_dft(self):
        """DFT düzeyinde iyileştirme; ayna eşi bilgisi ve başlangıç sayısı aşamalar boyunca taşınır."""
        s, _, _ = _search(self, butane(), {'method': 'dft', 'xc': 'b3lyp', 'basis': 'def2-svp', 'disp': 'd3bj'}, {'refine': 'opt'})
        c = s['conformers']
        st = c['stages'][-1]
        self.assertEqual((st['name'], st['mode'], st['in'], st['out']), ('refine', 'opt', 2, 2))
        gauche = c['list'][1]
        self.assertTrue(0.5 < gauche['dE_kcal'] < 1.0, gauche)
        self.assertTrue(0.27 < gauche['weight'] < 0.47, gauche)
        self.assertEqual(gauche['g'], 2)
        self.assertEqual(sum(q['hits'] for q in c['list']), c['starts'])

    def test_cyclohexane(self):
        s, _, _ = _search(self, cyclohexane(), GFN2, {'window': 12.0})
        c = s['conformers']['list']
        self.assertEqual(s['conformers']['rings'], 1)
        self.assertEqual(c[0]['g'], 1, 'sandalye kendi ayna eşidir')
        self.assertTrue(5.0 < c[1]['dE_kcal'] < 7.0, [x['dE_kcal'] for x in c])
        self.assertEqual(c[1]['g'], 2, 'çapraz kayık (D₂) kiraldir')
        self.assertGreater(c[0]['weight'], 0.999)

    def test_free_energy_and_ir(self):
        s, ev, _ = _search(self, butane(), GFN2, {'weights': 'G', 'spectra': ['ir']})
        c = s['conformers']
        self.assertEqual(c['weights'], 'G')
        for r in c['list']:
            self.assertEqual(r['imaginary'], 0)
            self.assertEqual(len(r['ir']['freqs_cm']), 36)
            self.assertEqual(len(r['ir']['ir_kmmol']), 36)
        self.assertTrue(0.5 < c['list'][1]['dG_kcal'] < 1.0, c['list'][1]['dG_kcal'])
        self.assertTrue(0.27 < c['list'][1]['weight'] < 0.47, c['list'][1]['weight'])
        self.assertAlmostEqual(sum(q['weight'] for q in c['list']), 1.0, places=9)
        self.assertIn('freq', {e['stage'] for e in ev if e['ev'] == 'conf'})
        self.assertFalse([e for e in ev if e['ev'] == 'hess'], 'alt hesapların olayları susturulur')

    def test_vcd(self):
        """Hidrojen peroksit (HF/6-31G(d)): konformer başına VCD dönme şiddetleri gelir; ayna eşli topluluk akiral sayılır."""
        s, ev, _ = _search(self, [['O', 0, 0.7, 0], ['O', 0, -0.7, 0], ['H', 0.8, 0.9, 0.5], ['H', -0.8, -0.9, 0.5]],
                           {'method': 'hf', 'basis': '6-31g(d)'}, {'refine': 'opt', 'spectra': ['vcd']})
        c = s['conformers']
        r = c['list'][0]['ir']
        self.assertEqual(len(r['vcd_rot']), 6)
        self.assertGreater(max(abs(v) for v in r['vcd_rot']), 5.0)
        self.assertTrue(c['achiral'])

    def test_dft_refinement_and_spectra(self):
        """1,2-difloroetan (gauş etkisi): DFT tek nokta sıralaması; UV ve NMR her konformer için."""
        h, b = chain(4, 'FCCF')
        for q, v in ((0, 1), (3, 2)):
            p = np.array(h[v][1:]) + (np.array(h[q][1:]) - np.array(h[v][1:])) * (1.39 / 1.53)
            h[q] = [h[q][0], *p]
        atoms = with_h(h, b, [0, 2, 2, 0])
        s, ev, _ = _search(self, atoms, {'method': 'dft', 'xc': 'pbe0', 'basis': '6-31g', 'disp': 'none'},
                           {'refine': 'sp', 'spectra': ['uv', 'nmr'], 'nstates': 3, 'spectra_min_weight': 0.0})
        c = s['conformers']
        self.assertEqual([x['name'] for x in c['stages']], ['ff', 'tb', 'refine'])
        self.assertEqual(len(c['list']), 2)
        self.assertEqual(sorted(x['g'] for x in c['list']), [1, 2])
        for r in c['list']:
            self.assertEqual(len(r['uv']), 3)
            sh = r['nmr']['shieldings']
            self.assertEqual(len(sh), 8)
            for el in 'HCF':        # dört H, iki C ve iki F hızlı değişimde eşdeğer
                self.assertLess(np.ptp([x['iso_avg'] for x in sh if x['el'] == el]), 1e-9)
        self.assertEqual(c['spectra']['n'], 2)
        self.assertIn('H', c['nmr']['refs'])
        self.assertAlmostEqual(s['energy']['total_Eh'], c['list'][0]['E_Eh'], places=6)

    def test_messages(self):
        for o, msg in (({'spectra': ['uv']}, 'HF ya da DFT'), ({'spectra': ['x']}, 'Bilinmeyen spektrum'), ({'max_start': 0}, 'Başlangıç sayısı'),
                       ({'seeds': [[[0, 0, 0]]]}, 'atom sayısı')):
            code, _, res, _, _ = run_job({'molecule': mol(butane()), 'steps': [{'type': 'conformers', 'level': GFN2, 'options': o}]})
            self.assertNotEqual(code, 0)
            self.assertIn(msg, res['error']['msg'])


if __name__ == '__main__':
    unittest.main()
