"""Periyodik hesap: kütüphane karşılaştırması, sayısal kuvvetler, iki düzeyli ızgara, bantlar, hal denklemi, iş akışı."""
import os
import sys
import unittest

os.environ.setdefault('OMP_NUM_THREADS', '2')
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import numpy as np  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver'))

from pyscf.pbc import gto  # noqa: E402

from helpers import run_job  # noqa: E402
from molview_qm import progress  # noqa: E402
from molview_qm.fast import pbc as P  # noqa: E402

progress._mute = True
EV = 27.211386245988
DZ, SZ = 'gth-dzvp-molopt-sr', 'gth-szv-molopt-sr'


def fcc(a):
    return np.array([[0, a / 2, a / 2], [a / 2, 0, a / 2], [a / 2, a / 2, 0]])


def cell(lat, atoms, basis=DZ, ke=None, precision=1e-8):
    q = gto.M(a=lat, atom=atoms, basis=basis, pseudo='gth-pbe', unit='A', verbose=0)
    top = max(q.bas_exp(i).max() for i in range(q.nbas))
    return gto.M(a=lat, atom=atoms, basis=basis, pseudo='gth-pbe', ke_cutoff=ke or 32 * top, unit='A', verbose=0, precision=precision)


def silicon(shift=0.0, a=5.431, **o):
    return cell(fcc(a), [['Si', (0, 0, 0)], ['Si', (a / 4 + shift, a / 4, a / 4)]], **o)


def diamond(**o):
    a = 3.567
    return cell(fcc(a), [['C', (0, 0, 0)], ['C', (a / 4,) * 3]], **o)


def chain(dy=0.0, width=12.0):
    """Trans-poliasetilen benzeri C2H2 zinciri, eksen a."""
    y = width / 2
    return cell(np.diag([2.46, width, width]), [['C', (0, y + 0.33 + dy, y)], ['C', (1.23, y - 0.33, y)], ['H', (0, y + 1.42, y)], ['H', (1.23, y - 1.42, y)]])


class Solver(unittest.TestCase):
    def test_library(self):
        """Aynı ızgara, temel set ve k ağında LDA ve PBE enerjisi kütüphanenin düzgün ızgaralı çözümüyle aynı."""
        from pyscf.pbc import dft
        for c, xc, k in ((silicon(ke=60, basis=SZ), 'pbe', (2, 2, 2)), (diamond(ke=140, basis=SZ), 'lda,vwn', (2, 2, 2))):
            s = P.Solver(P.Box(c, 3), xc, k, conv=1e-9)
            c.mesh = s.box.mesh
            ref = dft.KRKS(c, c.make_kpts(k)).set(xc=xc, conv_tol=1e-10).kernel()
            self.assertAlmostEqual(s.kernel(), ref, delta=5e-8, msg=xc)

    def test_exact_exchange(self):
        """HF, PBE0 ve HSE06 (elmas, 2×2×2): kütüphanenin tam değişim değerleri."""
        for xc, ref in (('hf', -10.90768575), ('pbe0', -11.24227393), ('hse06', -11.23619256)):
            s = P.Solver(P.Box(diamond(ke=80, basis=SZ), 3), xc, (2, 2, 2), conv=1e-8)
            self.assertAlmostEqual(s.kernel(), ref, delta=2e-5, msg=xc)

    def test_two_levels(self):
        """Yumuşak ve keskin çarpımların ayrı ızgaraları tek ızgarayla aynı enerjiyi, kuvveti ve bantları verir."""
        c, out = chain(0.05, 10.0), []
        k = np.array([[0.0, 0, 0], [0.13, 0, 0], [0.37, 0, 0], [0.5, 0, 0]])
        split = P.split
        try:
            for one in (False, True):
                P.split = (lambda b, *a: [P.Term(b.mesh, b.cell)]) if one else split
                # Bellek dar olunca tek ızgara tek duyarlığa geçip erken durur (bantlarda 1e-5 oynar): kıyas çift duyarlıkla
                s = P.Solver(P.Box(c, 1), 'pbe', (4, 1, 1), conv=1e-8, max_memory=12000)
                self.assertEqual((len(s.ao.levels) == 1, s.ao.single), (one, False))
                out.append((s.kernel(), s.gradient(), s.bands(k)[0][:, :5]))
        finally:
            P.split = split
        self.assertAlmostEqual(out[0][0], out[1][0], delta=5e-7)
        self.assertLess(np.abs(out[0][1] - out[1][1]).max(), 5e-6)
        self.assertLess(np.abs(out[0][2] - out[1][2]).max(), 5e-6)

    def numeric(self, make, dim, xc, k, atom, axis, h=0.004, tol=3e-5, **o):
        """Kuvvet ile enerjinin merkezî farkı."""
        s = P.Solver(P.Box(make(0.0), dim), xc, k, conv=1e-10, **o)
        s.kernel()
        g = s.gradient()
        e = [P.Solver(P.Box(make(d), dim), xc, k, conv=1e-8, **o).kernel() for d in (h, -h)]
        self.assertAlmostEqual(g[atom, axis], (e[0] - e[1]) / (2 * h / 0.529177210903), delta=tol, msg=f'{xc} {dim}')
        self.assertLess(np.abs(g.sum(axis=0)).max(), 1e-3)

    def test_forces(self):
        """Yer değiştirmiş silisyum (PBE, r²SCAN, HSE06), zincir: analitik kuvvet = sayısal türev."""
        for xc in ('pbe', 'r2scan'):
            self.numeric(lambda d: silicon(0.12 + d), 3, xc, (2, 2, 2), 1, 0)
        self.numeric(lambda d: silicon(0.12 + d, basis=SZ), 3, 'hse06', (2, 1, 1), 1, 0)
        self.numeric(lambda d: chain(0.04 + d), 1, 'pbe', (3, 1, 1), 0, 1)

    def test_bands_paths(self):
        """Bant yolunun iki kuruluşu (öteleme toplamı, k başına ızgara) aynı özdeğerleri verir; ağ noktalarında SCF özdeğerleri çıkar."""
        for xc in ('pbe', 'r2scan'):
            s = P.Solver(P.Box(silicon(), 3), xc, (3, 3, 3), conv=1e-7)
            s.kernel()
            k = np.linspace([0, 0, 0], [0.5, 0.31, 0.17], 6)
            v, vt = s.pot[:2]
            t, f = s.hopping(v, vt)
            a = np.einsum('kt,stmn->skmn', np.exp(2j * np.pi * k @ t.T), f)
            a = 0.5 * (a + a.conj().swapaxes(-1, -2))
            b = s.matrices(v, vt, P.Pairs(s.box, k @ s.box.b, s.deriv, 4000, False, s.ao.levels))
            self.assertLess(np.abs(a - b).max(), 5e-6, xc)
            e = s.bands(s.k.k)[0]
            self.assertLess(max(np.abs(e[i][:6] - s.e[0][i][:6]).max() for i in range(len(s.k.k))), 5e-6)

    def test_symmetry(self):
        """Bakışımla azaltılmış k ağı, azaltılmamış hesapla aynı enerjiyi verir."""
        e = []
        for sym in (True, False):
            s = P.Solver(P.Box(silicon(ke=60), 3, sym), 'pbe', (4, 4, 4), conv=1e-8)
            e.append(s.kernel())
            self.assertEqual(len(s.k.w), 8 if sym else 36)
        self.assertAlmostEqual(*e, delta=1e-7)


def job(lat, atoms, dim=3, level=None, **o):
    lv = {'method': 'dft', 'xc': 'pbe', 'basis': DZ, 'disp': 'none', **(level or {})}
    return {'molecule': {'atoms': atoms, 'charge': 0, 'mult': 1, 'units': 'angstrom'}, 'steps': [{'type': 'pbc', 'level': lv, 'options': {'cell': {'lattice': np.asarray(lat).tolist(), 'dim': dim}, 'kmesh': [4, 4, 4], **o}}]}


SI = [['Si', 0, 0, 0], ['Si', 1.35775, 1.35775, 1.35775]]


class Jobs(unittest.TestCase):
    def run_ok(self, j):
        code, ev, res, _, err = run_job(j)
        self.assertEqual(code, 0, (ev[-2:], err[-800:]))
        return res['steps'][0]

    def test_silicon(self):
        """Silisyum: PBE'nin dolaylı bant aralığı 0,4–0,8 eV, değerlik bandı tepesi Γ'da; durum yoğunluğu 8 elektron taşır."""
        path = [[{'label': 'L', 'k': [0.5, 0.5, 0.5]}, {'label': 'Γ', 'k': [0, 0, 0]}, {'label': 'X', 'k': [0, 0.5, 0.5]}]]
        r = self.run_ok(job(fcc(5.431), SI, bands={'path': path, 'points': 20}, dos={'kmesh': [6, 6, 6]}, forces=True))
        p = r['pbc']
        self.assertTrue(0.4 < p['gap']['value_eV'] < 0.8, p['gap'])
        self.assertFalse(p['gap']['direct'])
        self.assertEqual(p['gap']['vbm_at'], 'Γ')
        self.assertTrue(p['gap']['cbm_at'].startswith('Γ–X'), p['gap'])
        self.assertAlmostEqual(p['gap']['direct_eV'], 2.6, delta=0.15)
        self.assertEqual(p['nops'], 48)
        self.assertLess(np.abs(np.array(r['gradient_EhBohr'])).max(), 1e-4)
        d = p['dos']
        full = sum(w * d['cap'] for w, k in zip(d['w'], d['E'][0]) for e in k if e is not None and e < p['ref_eV'] + 0.05)
        self.assertAlmostEqual(full, 8, delta=1e-6)
        self.assertAlmostEqual(sum(d['w']), 1, delta=1e-9)

    def test_equation_of_state(self):
        """Silisyum hal denklemi: a ≈ 5,46 Å, B₀ 85–95 GPa (PBE)."""
        r = self.run_ok(job(fcc(5.40), [['Si', 0, 0, 0], ['Si', 1.35, 1.35, 1.35]], relax='cell'))
        p = r['pbc']
        self.assertAlmostEqual((4 * p['volume_A3']) ** (1 / 3), 5.465, delta=0.02)
        self.assertTrue(85 < p['eos']['modulus'] < 95, p['eos']['modulus'])

    def test_relax(self):
        """Yerinden oynatılmış atom bakışımlı konumuna döner."""
        r = self.run_ok(job(fcc(5.431), [SI[0], ['Si', 1.40, 1.33, 1.37]], relax='atoms', kmesh=[2, 2, 2], convergence='tight'))
        x = np.array([a[1:] for a in r['atoms']])
        d = np.sort(np.linalg.norm((x[1] - x[0])[None] - np.array([[0, 0, 0], [0, 2.7155, 2.7155], [2.7155, 0, 2.7155], [2.7155, 2.7155, 0]]), axis=1))
        self.assertLess(np.ptp(d), 0.01, d)
        self.assertTrue(r['pbc']['opt']['converged'])

    def test_iron(self):
        """Demir (bcc): metal, moment 2,0–2,6 μB."""
        a = 2.87 / 2
        r = self.run_ok(job([[-a, a, a], [a, -a, a], [a, a, -a]], [['Fe', 0, 0, 0]], kmesh=[8, 8, 8], moments=[2.5]))
        self.assertTrue(r['pbc']['metal'])
        self.assertTrue(2.0 < r['pbc']['total_moment'] < 2.6, r['pbc']['total_moment'])

    def test_graphene(self):
        """Grafen: K noktasında değen bantlar, aralık yok."""
        a = 2.461
        lat = [[a, 0, 0], [-a / 2, a * 3 ** 0.5 / 2, 0], [0, 0, 15]]
        path = [[{'label': 'Γ', 'k': [0, 0, 0]}, {'label': 'K', 'k': [1 / 3, 1 / 3, 0]}, {'label': 'M', 'k': [0.5, 0, 0]}]]
        r = self.run_ok(job(lat, [['C', 0, 0, 7.5], ['C', 0, a / 3 ** 0.5, 7.5]], dim=2, kmesh=[9, 9, 1], bands={'path': path, 'points': 12}))
        b = r['pbc']['bands']
        i = next(j for j, k in enumerate(b['k']) if np.allclose(k, [1 / 3, 1 / 3, 0]))
        e = sorted(x for x in b['E'][0][i] if x is not None)
        self.assertLess(e[4] - e[3], 0.02)

    def test_errors(self):
        """Eksik hücre, uygun olmayan yöntem ve katmanda perdelenmemiş değişim anlaşılır hata verir."""
        for j in (job(fcc(5.431), SI, level={'method': 'ccsd', 'xc': None}), job(np.diag([2.5, 2.5, 15]), [['C', 0, 0, 7]], dim=2, level={'xc': 'pbe0'}, kmesh=[2, 2, 1]), job(np.zeros((3, 3)), SI)):
            code, ev, _, _, _ = run_job(j)
            self.assertNotEqual(code, 0)
            self.assertTrue(any(e['ev'] == 'error' and e.get('msg') for e in ev), ev[-2:])


if __name__ == '__main__':
    unittest.main()
