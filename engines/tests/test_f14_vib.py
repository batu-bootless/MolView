"""İleri titreşim: VPT2 formülleri model potansiyellerin değişimsel çözümüne karşı, moleküllerde deneysel temel frekanslar; Franck–Condon sınırları."""
import itertools
import math
import os
import sys
import time
import unittest

os.environ.setdefault('OMP_NUM_THREADS', '2')
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import numpy as np  # noqa: E402

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver'))

import helpers  # noqa: E402
from helpers import run_job  # noqa: E402
from molview_qm import progress  # noqa: E402
from molview_qm.props import vibronic as W  # noqa: E402
from molview_qm.props import vpt2 as V  # noqa: E402
from molview_qm.tasks import vpt2 as vpt2_task  # noqa: E402

progress._mute = True


def model(w, lam=1.0, seed=3, zeta=True):
    """Rastgele küçük anharmonik alan: φ₃ ~ λ, φ₄ ~ λ², dönme λ²."""
    n, rng = len(w), np.random.default_rng(seed)
    f3 = np.zeros((n,) * 3)
    f4 = np.zeros((n,) * 4)
    for t in itertools.combinations_with_replacement(range(n), 3):
        x = rng.normal() * 150 * lam
        for p in set(itertools.permutations(t)):
            f3[p] = x
    for t in itertools.combinations_with_replacement(range(n), 4):
        x = rng.normal() * 60 * lam ** 2 if len(set(t)) < 4 else 0.0
        for p in set(itertools.permutations(t)):
            f4[p] = x
    q4 = np.einsum('iijk->ijk', f4)
    z = np.zeros((3, n, n))
    if zeta:
        for a in range(3):
            m = rng.normal(size=(n, n)) * 0.6
            z[a] = m - m.T
    d1, d2 = rng.normal(size=(n, 3)), rng.normal(size=(n, n, 3)) * 0.1 * lam
    d2 = 0.5 * (d2 + d2.transpose(1, 0, 2))
    d3 = rng.normal(size=(n, n, 3)) * 0.03 * lam ** 2
    return f3, f4, q4, z, np.array([27.0, 14.0, 9.0]) * lam ** 2, d1, d2, d3


def exact(w, f3, f4, z, rot, d1, d2, d3, top=14):
    """Aynı Hamiltoniyen'in harmonik salınıcı tabanında köşegenleştirilmesi: enerjiler, geçiş dipolleri ve en benzer durumlar."""
    n = len(w)
    big = [s for s in itertools.product(range(top + 4), repeat=n) if sum(s) <= top + 3]
    at = {s: k for k, s in enumerate(big)}
    q, p = [np.zeros((len(big),) * 2) for _ in range(n)], [np.zeros((len(big),) * 2) for _ in range(n)]
    for s, k in at.items():
        for i in range(n):
            t = s[:i] + (s[i] + 1,) + s[i + 1:]
            if t in at:
                x = math.sqrt((s[i] + 1) / 2)
                q[i][at[t], k] = q[i][k, at[t]] = x
                p[i][at[t], k], p[i][k, at[t]] = x, -x          # p/i
    h = np.diag([sum((v + 0.5) * x for v, x in zip(s, w)) for s in big])
    for i, j in itertools.product(range(n), repeat=2):
        qq = q[i] @ q[j]
        for k in range(n):
            h += f3[i, j, k] / 6 * qq @ q[k]
            for m in range(n):
                if f4[i, j, k, m]:
                    h += f4[i, j, k, m] / 24 * qq @ (q[k] @ q[m])
    for a in range(3):
        pi = sum(z[a][i, j] * math.sqrt(w[j] / w[i]) * q[i] @ p[j] for i in range(n) for j in range(n))
        h -= rot[a] * pi @ pi
    h -= 0.25 * sum(rot) * np.eye(len(big))
    mu = []
    for x in range(3):
        m = sum(d1[i, x] * q[i] for i in range(n)) + 0.5 * sum(d2[i, j, x] * q[i] @ q[j] for i in range(n) for j in range(n))
        for i in range(n):
            for j in range(n):
                m = m + d3[i, j, x] * (1 / 6 if i == j else 0.5) * q[i] @ q[j] @ q[j]
        mu.append(m)
    use = [k for s, k in at.items() if sum(s) <= top]
    h = 0.5 * (h + h.T)[np.ix_(use, use)]
    e, c = np.linalg.eigh(h)
    mu = np.array([c[:, 0] @ m[np.ix_(use, use)] @ c for m in mu]).T
    pick = {}
    for s in [tuple(int(i == j) for j in range(n)) for i in range(n)] + [tuple((a == i) + (b == i) for i in range(n)) for a in range(n) for b in range(a, n)]:
        k = int(np.argmax(np.abs(c[use.index(at[s])])))
        pick[tuple(i for i in range(n) for _ in range(s[i]))] = (e[k] - e[0], mu[k])
    return e[0], pick


class Model(unittest.TestCase):
    def test_second_order(self):
        """Enerji ve geçiş dipollerinin hatası λ⁴ ile küçülür: ikinci mertebe tam ve doğru katsayılarla."""
        w = np.array([1000.0, 1530.0, 3270.0])
        err = []
        for lam in (0.2, 0.1):
            f3, f4, q4, z, rot, d1, d2, d3 = model(w, lam)
            f = V.Field(w, f3, q4, z, rot, d1, d2, d3)
            self.assertFalse(f.fermi)
            e0, ref = exact(w, f3, f4, z, rot, d1, d2, d3, 9)
            sol = f.solve()
            mu = f.moments()
            de = [f.zero_point() - e0] + [x['cm'] - ref[x['state']][0] for x in sol]
            dm = [min(np.abs(s * mu[x['index']] - ref[x['state']][1]).max() for s in (1, -1)) for x in sol if len(x['state']) == 1]
            d2q = [min(np.abs(s * mu[x['index']] - ref[x['state']][1]).max() for s in (1, -1)) for x in sol if len(x['state']) == 2]
            err.append((np.abs(de).max(), max(dm), max(d2q)))
        self.assertLess(err[0][0], 0.5)
        self.assertGreater(err[0][0] / err[1][0], 10)         # λ⁴: 16
        self.assertGreater(err[0][1] / err[1][1], 10)         # temel geçişler λ⁴ (ikinci mertebeye kadar tam)
        self.assertGreater(err[0][2] / err[1][2], 6)          # üst tonlar λ³ (birinci mertebeye kadar tam)

    def test_surface(self):
        """Dokuz bileşenli yüzey (kutuplanabilirlik) dipolle aynı bağıntıdan geçer; türevler yer değiştirmelerden geri gelir."""
        w = np.array([1000.0, 1530.0, 3270.0])
        f3, _, q4, z, rot, d1, d2, d3 = model(w, 0.2)
        f = V.Field(w, f3, q4, z, rot, d1, d2, d3)
        f.solve()
        wide = f.moments(tuple(np.concatenate([d, 2 * d, -d], axis=-1) for d in (d1, d2, d3)))
        mu = f.moments()
        np.testing.assert_allclose(wide, np.concatenate([mu, 2 * mu, -mu], axis=1), atol=1e-12)
        s = np.random.default_rng(1).normal(size=(3, 3))                               # 3 mod, 1 "atom"
        dq = np.full(3, 0.05)
        back = np.linalg.inv(s / np.sqrt(w / V.EH_CM)[:, None])

        def at(k, h):                                        # q_k = h iken kartezyen türevler: P_j + P_jk h + ½ P_jkk h²
            return back @ (d1 + (0 if k is None else d2[:, k] * h + 0.5 * d3[:, k] * h * h))
        got = V.surface(w, s, at(None, 0), [at(k, 0.05) for k in range(3)], [at(k, -0.05) for k in range(3)], dq)
        for x, y in zip(got, (d1, d2, d3)):
            np.testing.assert_allclose(x, y, atol=1e-9)

    def test_spectators(self):
        """Bağlaşımsız 40 mod eklemek üç modun sonuçlarını değiştirmez (boyut tutarlılığı) ve süreyi saniyelerde bırakır."""
        w = np.array([1000.0, 1530.0, 3270.0])
        f3, f4, q4, z, rot, d1, d2, d3 = model(w, 0.2)
        a = V.Field(w, f3, q4, z, rot, d1, d2, d3)
        small = {x['state']: (x['cm'], np.abs(m)) for x, m in ((x, a.moments()[x['index']]) for x in a.solve())}
        n, k = 43, 3
        big = [np.zeros((n,) * 3), np.zeros((n,) * 3), np.zeros((3, n, n)), np.zeros((n, 3)), np.zeros((n, n, 3)), np.zeros((n, n, 3))]
        big[0][:k, :k, :k], big[1][:k, :k, :k], big[2][:, :k, :k], big[3][:k], big[4][:k, :k], big[5][:k, :k] = f3, q4, z, d1, d2, d3
        t = time.time()
        b = V.Field(np.concatenate([w, 5000 + 211.0 * np.arange(n - k)]), big[0], big[1], big[2], rot, *big[3:])
        sol = {x['state']: x for x in b.solve()}
        mu = b.moments()
        self.assertLess(time.time() - t, 20)
        for s, (cm, m) in small.items():
            self.assertAlmostEqual(sol[s]['cm'], cm, delta=1e-8, msg=str(s))
            self.assertLess(np.abs(np.abs(mu[sol[s]['index']]) - m).max(), 1e-10, str(s))

    def test_resonance(self):
        """Fermi rezonansı (2ω₁ ≈ ω₂): değişimsel sonuca yakın, rezonanssız formül ise bozuk."""
        w = np.array([1000.0, 2012.0, 3300.0])
        f3, f4, q4, z, rot, d1, d2, d3 = model(w, 0.35, seed=5)
        for p in set(itertools.permutations((0, 0, 1))):
            f3[p] = 130.0
        f = V.Field(w, f3, q4, z, rot, d1, d2, d3)
        self.assertIn((0, 0, 1), f.fermi)
        e0, ref = exact(w, f3, f4, z, rot, d1, d2, d3, 11)
        for x in f.solve():
            if x['state'] in ((0, 0), (1,), (0,), (2,)):
                self.assertAlmostEqual(x['cm'], ref[x['state']][0], delta=1.5, msg=str(x))
        two = [x for x in f.solve() if x['state'] in ((0, 0), (1,))]
        self.assertTrue(all(len(x['mix']) > 1 for x in two))

    def test_close_stretches(self):
        """Yakın iki gerilme (3100 ve 3140 cm⁻¹): 2ν₁, ν₁+ν₂, 2ν₂ üçlüsünün etkileşimi değişimsel sonuçla aynı."""
        w = np.array([1500.0, 3100.0, 3140.0])
        f3, f4, q4, z, rot, d1, d2, d3 = model(w, 0.2, seed=8)
        for p in set(itertools.permutations((1, 1, 2, 2))):
            f4[p] = 40.0
        q4 = np.einsum('iijk->ijk', f4)
        f = V.Field(w, f3, q4, z, rot, d1, d2, d3)
        e0, ref = exact(w, f3, f4, z, rot, d1, d2, d3, 10)
        got = sorted(x['cm'] for x in f.solve() if x['state'] in ((1, 1), (1, 2), (2, 2)))
        want = sorted(ref[s][0] for s in ((1, 1), (1, 2), (2, 2)))
        for a, b in zip(got, want):
            self.assertAlmostEqual(a, b, delta=1.0, msg=f'{got} {want}')
        self.assertTrue(f.pairs)


def surfaces(n, seed=1, mix=0.35, size=1.0):
    """İki harmonik yüzey: frekanslar 500–3000 cm⁻¹, Duschinsky dönmesi, kaymalar ve geçiş dipolü türevleri."""
    rng = np.random.default_rng(seed)
    w0 = np.sort(rng.uniform(500, 3000, n)) / W.EH_CM
    w1 = w0 * rng.uniform(0.8, 1.05, n)
    a = rng.normal(size=(n, n)) * mix
    j = np.linalg.qr(np.eye(n) + a - a.T)[0]
    j = j * np.sign(np.diag(j))[:, None]
    k = rng.normal(size=n) * size / np.sqrt(w1)
    return w0, w1, j, k, rng.normal(size=3), rng.normal(size=(n, 3)) * np.sqrt(w0)[:, None] * 0.4


class Vibronic(unittest.TestCase):
    def test_poisson(self):
        """Yalnız kayma: |⟨0|n⟩|² = e^{−S} S^n/n! (S = ωK²/2)."""
        w = np.array([1400.0 / W.EH_CM])
        for s in (0.3, 1.0, 4.2):
            f = W.Sticks(w, w, np.eye(1), np.array([math.sqrt(2 * s / w[0])]), np.array([1.0, 0, 0]))
            for n in range(12):
                self.assertAlmostEqual(f.fc(((0, n),) if n else ()) ** 2, math.exp(-s) * s ** n / math.factorial(n), delta=1e-10)

    def test_identity(self):
        """Aynı yüzey: yalnız 0–0; Duschinsky matrisi aynı geometride birim, döndürülmüş geometride de."""
        w = np.array([500.0, 1500.0]) / W.EH_CM
        f = W.Sticks(w, w, np.eye(2), np.zeros(2), np.array([0, 1.0, 0]))
        out, part = f.run(1.0)
        self.assertEqual([v for v, _ in out], [()])
        self.assertAlmostEqual(part, 1, delta=1e-12)
        rng = np.random.default_rng(4)
        m, x = np.array([16.0, 1.0, 1.0]) * 1822.9, rng.normal(size=(3, 3)) * 2
        x -= m @ x / m.sum()
        q = np.linalg.qr(rng.normal(size=(9, 9)))[0].T.reshape(9, 3, 3)
        tr = [np.sqrt(m)[:, None] * e for e in np.eye(3)] + [np.sqrt(m)[:, None] * np.cross(e, x) for e in np.eye(3)]
        p = np.linalg.qr(np.array([t.ravel() for t in tr]).T)[0]
        l = np.linalg.qr((np.eye(9) - p @ p.T) @ q.reshape(9, 9)[:3].T)[0].T.reshape(3, 3, 3)
        v = l / np.sqrt(m)[None, :, None]
        c, s = math.cos(0.7), math.sin(0.7)
        r = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
        j, k, det, _ = W.duschinsky(v, x, v @ r, x @ r + 1.5, m)
        self.assertLess(np.abs(j - np.eye(3)).max(), 1e-10)
        self.assertLess(np.abs(k).max(), 1e-9)
        self.assertAlmostEqual(det, 1, delta=1e-10)

    def test_two_ways(self):
        """Zaman bağımlı bant biçimi ile tek tek geçişlerin toplamı aynı (Duschinsky + Herzberg–Teller, soğurma ve yayın)."""
        w0, w1, j, k, mu0, mu1 = surfaces(3)
        de, sig = 30000 / W.EH_CM, 60 / W.EH_CM
        for em in (False, True):
            a = (w1, w0, *W.reverse(j, k, mu0, mu1)) if em else (w0, w1, j, k, mu0, mu1)
            sgn = -1 if em else 1
            zero = de + 0.5 * (w1.sum() - w0.sum())
            grid = zero + sgn * np.linspace(-1500, 14000, 500) / W.EH_CM
            st = W.Sticks(a[0], a[1], a[2], a[3], a[4], a[5])
            tot = W.total_strength(a[0], a[2], a[3], a[4], a[5])
            out, part = st.run(tot, keep=100000, cut=1e-12, quanta=40)
            self.assertGreater(part, 0.999)
            ref = sum(y * np.exp(-0.5 * ((grid - zero - sgn * sum(q * a[1][i] for i, q in v)) / sig) ** 2) for v, y in out) / (sig * math.sqrt(2 * math.pi))
            got = W.lineshape(*a[:4], de, grid, a[4], a[5], sigma=sig, emission=em)
            self.assertLess(np.abs(got - ref).max(), 2e-3 * ref.max(), f'yayın {em}')

    def test_temperature(self):
        """Isıl dağılım: tek modda bütün sıcak bantların toplamı (300–2000 K)."""
        w0, w1 = np.array([700.0]) / W.EH_CM, np.array([600.0]) / W.EH_CM
        k, mu0, mu1 = np.array([1.1 / math.sqrt(w1[0])]), np.array([1.0, 0, 0]), np.array([[0.3, 0.1, 0]]) * math.sqrt(w0[0])
        q = np.linspace(-9, 9, 4001) / math.sqrt(w1[0])
        h = q[1] - q[0]

        def states(w, x, n):
            y = math.sqrt(w) * x
            psi = [(w / math.pi) ** 0.25 * np.exp(-0.5 * y * y)]
            psi.append(math.sqrt(2) * y * psi[0])
            for i in range(2, n):
                psi.append(math.sqrt(2 / i) * y * psi[-1] - math.sqrt((i - 1) / i) * psi[-2])
            return np.array(psi)
        a, b = states(w0[0], q, 30), states(w1[0], q + k[0], 40)
        mu = mu0[None] + q[:, None] * mu1
        m = np.einsum('ig,fg,gx->ifx', a, b, mu) * h
        sig, zero = 50 / W.EH_CM, 0.0
        grid = np.linspace(-6000, 9000, 400) / W.EH_CM
        for t in (300.0, 1200.0):
            beta = 1 / (W.KB_EH * t)
            pop = np.exp(-beta * w0[0] * np.arange(30))
            pop /= pop.sum()
            e = w1[0] * (np.arange(40) + 0.5)[None] - w0[0] * (np.arange(30) + 0.5)[:, None] + zero
            s = pop[:, None] * (m ** 2).sum(axis=2)
            ref = np.array([(s * np.exp(-0.5 * ((g - e) / sig) ** 2)).sum() for g in grid]) / (sig * math.sqrt(2 * math.pi))
            got = W.lineshape(w0, w1, np.eye(1), k, zero, grid, mu0, mu1, temperature=t, sigma=sig)
            self.assertLess(np.abs(got - ref).max(), 1e-6 * ref.max() + 1e-9, t)


LEVEL = {'method': 'dft', 'xc': 'b3lyp', 'basis': 'def2-svp'}


def peroxide(tau, roo=1.388, roh=0.942, ang=102.9):
    """H₂O₂; tau > 0: (P) sarmal."""
    a, t = math.radians(ang), math.radians(tau) / 2
    h = [[roh * math.sin(a) * math.cos(f), roh * math.sin(a) * math.sin(f), s * (roo / 2 - roh * math.cos(a))] for s, f in ((-1, -t), (1, t))]
    return [['O', 0, 0, -roo / 2], ['O', 0, 0, roo / 2], ['H', *h[0]], ['H', *h[1]]]


class Vcd(unittest.TestCase):
    def scf(self, atoms, unit='Angstrom', xc=None, spin=0, charge=0, basis='6-31g'):
        from pyscf import dft, gto, scf
        m = gto.M(atom=atoms, unit=unit, basis=basis, spin=spin, charge=charge, verbose=0)
        mf = (dft.UKS if spin else dft.RKS)(m, xc=xc) if xc else (scf.UHF if spin else scf.RHF)(m)
        mf = mf.density_fit(auxbasis='def2-universal-jkfit')
        mf.conv_tol, mf.conv_tol_grad = 1e-12, 1e-8
        mf.kernel()
        return m, mf

    def tensors(self, mf):
        from molview_qm.fast import hess
        from molview_qm.props import vcd
        from molview_qm.props.magnetic import Magnetic
        mag = Magnetic(mf)
        mo1 = hess.kernel(mf, tol=1e-8)[1]
        return vcd.axial_tensors(mag, mo1 if mag.unrestricted else [mo1]), mag

    def test_numeric(self):
        """Atomik eksenel tensör = yer değiştirmiş geometride yakınsamış dalga işleviyle örtüşmenin sayısal türevi."""
        from pyscf import gto
        from molview_qm.props.vcd import EPS
        m, mf = self.scf(peroxide(100))
        g, mag = self.tensors(mf)
        co, x0 = mf.mo_coeff[:, mf.mo_occ > 0], m.atom_coords()
        ctr = np.concatenate([np.tile(x0[a], (p1 - p0, 1)) for a, (_, _, p0, p1) in enumerate(m.aoslice_by_atom())])
        cb = np.einsum('pq,xqi->xpi', mf.mo_coeff, mag.mo10()[0])
        for a, k in ((1, 0), (2, 1), (3, 2)):
            v, h = [], 2e-3
            for s in (h, -h, 2 * h, -2 * h):
                x = x0.copy()
                x[a, k] += s
                m2, mf2 = self.scf([[m.atom_symbol(i), q.tolist()] for i, q in enumerate(x)], 'Bohr')
                c2 = mf2.mo_coeff[:, mf2.mo_occ > 0]
                ov = gto.intor_cross('int1e_ovlp', m, m2)
                lon = -0.5 * np.einsum('bgd,mg,dmn->bmn', EPS, ctr, gto.intor_cross('int1e_r', m, m2))
                o = co.T @ ov @ c2
                b = np.einsum('bmn,mi,nj->bij', lon, co, c2) + np.einsum('bmi,mn,nj->bij', cb, ov, c2)
                v.append(2 * np.linalg.det(o) ** 2 * np.einsum('bij,ji->b', b, np.linalg.inv(o)))
            ref = 2 * (8 * (v[0] - v[1]) - (v[2] - v[3])) / (12 * h) + 0.5 * m.atom_charge(a) * np.einsum('bg,g->b', EPS[:, :, k], x0[a])
            self.assertLess(np.abs(ref - g[a, k]).max(), 2e-5, f'{a} {k}')

    def test_rotational_g(self):
        """Dönen molekülün manyetik momenti: CO'nun ölçülen dönme g çarpanı −0,269; açık kabuk yolu kapalı kabukla aynı."""
        w = np.array([12.0, 15.9949])
        z = 1.1283 * w[1] / w.sum()                              # kütle merkezi başlangıçta
        m, mf = self.scf([['C', [0, 0, -z]], ['O', [0, 0, 1.1283 - z]]], xc='b3lyp', basis='def2-tzvp')
        x, g = m.atom_coords(), self.tensors(mf)[0]
        mu = np.einsum('ac,acb->b', np.cross([1.0, 0, 0], x), g)[0]
        self.assertAlmostEqual(mu * 2 * 1836.15267 / (V.AMU_ME * w @ x[:, 2] ** 2), -0.269, delta=0.03)
        u = self.tensors(mf.to_uks())[0]
        self.assertLess(np.abs(u - g).max(), 1e-4)

    def test_published(self):
        """(P)-H₂O₂, HF/aug-cc-pVDZ: yayımlanmış GIAO dönme şiddetleri (arXiv:2601.02343, Çizelge 2); (M) sarmalda işaret döner."""
        lv = {'method': 'hf', 'basis': 'aug-cc-pvdz', 'df': True}
        steps = [{'type': 'opt', 'level': lv, 'options': {'convergence': 'verytight'}}, {'type': 'freq', 'level': lv, 'options': {'vcd': True}}]
        ref = [217.985, -3.140, 24.037, -17.153, -17.905, 2.713]
        for sign in (1, -1):
            code, _, res, d, err = run_job({'molecule': helpers.mol(peroxide(111 * sign)), 'steps': steps, 'resources': {'threads': 4, 'memMB': 3000}})
            self.assertEqual(code, 0, err[-2000:])
            r = res['steps'][-1]['vcd_rot']
            for a, b in zip(r, ref):
                self.assertAlmostEqual(sign * a, b, delta=0.25 + 0.015 * abs(b), msg=str(r))
            self.assertTrue(os.path.exists(os.path.join(d, 'aat.npy')))




class Jobs(unittest.TestCase):
    def last(self, mol, steps, threads=4):
        code, _, res, _, err = run_job({'molecule': mol, 'steps': steps, 'resources': {'threads': threads, 'memMB': 3000}})
        self.assertEqual(code, 0, err[-2000:])
        return res['steps'][-1]

    def refuse(self, mol, step, code):
        _, ev, _, _, err = run_job({'molecule': mol, 'steps': [step]})
        self.assertEqual([e['code'] for e in ev if e['ev'] == 'error'], [code], err[-500:])

    def test_water_vpt2(self):
        """Su, B3LYP/def2-TZVP: ölçülen temel frekanslar 3657, 1595 ve 3756 cm⁻¹; B₀ 27,88 / 14,51 / 9,28 cm⁻¹."""
        lv = {'method': 'dft', 'xc': 'b3lyp', 'basis': 'def2-tzvp'}
        r = self.last(helpers.mol(), [{'type': 'opt', 'level': lv, 'options': {'convergence': 'tight'}}, {'type': 'vpt2', 'level': lv}])
        a = r['anharm']
        cm = {tuple(b['modes']): b['cm'] for b in a['bands']}
        for state, exp, tol in (((1,), 1595, 40), ((2,), 3657, 60), ((3,), 3756, 60), ((1, 1), 3152, 80)):
            self.assertAlmostEqual(cm[state], exp, delta=tol, msg=str(state))
        self.assertTrue(50 < a['zpe_harm_cm'] - a['zpe_cm'] < 100, a['zpe_cm'])
        self.assertAlmostEqual(a['thermo']['corr']['zpe'] * V.EH_CM, a['zpe_cm'], delta=0.01)
        for got, exp in zip(sorted(a['rot']['B0_cm'], reverse=True), (27.88, 14.51, 9.28)):
            self.assertAlmostEqual(got, exp, delta=0.03 * exp)
        self.assertEqual(len(a['bands']), 9)
        self.assertGreater(a['mirrored'], 0)

    def test_lower_level_field(self):
        """Melez alan: harmonik bölüm aynı; üçüncü ve dördüncü türevler def2-SVP ya da GFN2 ile alınınca temel bantlar yakın kalır."""
        lv = {'method': 'dft', 'xc': 'b3lyp', 'basis': 'def2-tzvp'}
        opt = {'type': 'opt', 'level': lv, 'options': {'convergence': 'tight'}}
        r = {k: self.last(helpers.mol(), [opt, {'type': 'vpt2', 'level': lv, 'options': {'vpt2_field': k}}])['anharm'] for k in ('auto', 'small', 'gfn2')}
        self.assertIsNone(r['auto']['field'])                        # 3 mod: seçilen düzey
        self.assertEqual((r['small']['field'], r['gfn2']['field']), ('B3LYP/def2-SVP', 'GFN2'))
        for k, tol in (('small', 25), ('gfn2', 60)):
            self.assertEqual(r[k]['hessians'], r['auto']['hessians'] + 1)
            for x, y in zip(r['auto']['bands'][:3], r[k]['bands'][:3]):
                self.assertEqual(x['modes'], y['modes'])
                self.assertAlmostEqual(x['harm'], y['harm'], delta=0.05)
                self.assertAlmostEqual(x['cm'], y['cm'], delta=tol, msg=k)
        lv = {'method': 'gfn2'}
        self.assertIsNone(vpt2_task.lower_level(lv, 'gfn2', 99))
        self.refuse(helpers.mol(), {'type': 'vpt2', 'level': LEVEL, 'options': {'vpt2_field': 'pm7'}}, 'E_INPUT')

    def test_raman(self):
        """Anharmonik Raman: bakışımlı ve bakışımsız yol aynı; temel bantların şiddeti harmoniğe yakın; hızlı alanda α doğrusal alınır."""
        lv = {'method': 'hf', 'basis': '6-31g', 'df': True}
        opt = {'type': 'opt', 'level': lv, 'options': {'convergence': 'verytight'}}
        r = [self.last(helpers.mol(), [opt, {'type': 'vpt2', 'level': lv, 'options': dict(o, raman=True, vcd=True)}]) for o in ({}, {'isotopes': {'0': 16}}, {'vpt2_field': 'gfn2'})]
        a, b, c = (x['anharm'] for x in r)
        self.assertEqual([x['raman_curved'] for x in (a, b, c)], [True, True, False])
        self.assertLess(max(abs(v) for v in r[0]['vcd_rot']), 1e-3)                    # akiral
        for x, y in zip(a['bands'], b['bands']):
            self.assertAlmostEqual(x['raman'], y['raman'], delta=0.02 + 0.01 * y['raman'], msg=f'{x} {y}')
        harm = r[0]['raman_activity']
        for q in (a, c):
            one = {x['modes'][0]: x for x in q['bands'] if len(x['modes']) == 1}
            for i in (2, 3):                                 # OH gerilmeleri: anharmonik düzeltme küçük
                self.assertAlmostEqual(one[i]['raman'], harm[i - 1], delta=0.15 * harm[i - 1])
                self.assertAlmostEqual(one[i]['depol'], r[0]['raman_depol'][i - 1], delta=0.05)
        self.assertGreater(max(x['raman'] for x in a['bands'] if len(x['modes']) == 2), 0.05)

    def test_mirror(self):
        """Bakışımla elde edilen − yönü hesaplananla aynı; izotop verilince (aynı kütle bile olsa) bakışım kullanılmaz."""
        lv = {'method': 'gfn2'}
        opt = {'type': 'opt', 'level': lv, 'options': {'convergence': 'verytight'}}
        a = self.last(helpers.mol(), [opt, {'type': 'vpt2', 'level': lv}])['anharm']
        b = self.last(helpers.mol(), [opt, {'type': 'vpt2', 'level': lv, 'options': {'isotopes': {'0': 16}}}])['anharm']
        self.assertGreater(a['mirrored'], 0)
        self.assertEqual(b['mirrored'], 0)
        for x, y in zip(a['bands'], b['bands']):
            self.assertAlmostEqual(x['cm'], y['cm'], delta=0.3, msg=f'{x} {y}')

    def test_photoelectron(self):
        """Suyun ilk iyonlaşması (ölçülen 0–0: 12,62 eV); üç model birbirine yakın, geçiş payları bire tamamlanır."""
        w = [[a, *x] for a, *x in (('O', 0, 0, 0.1187), ('H', 0, 0.7575, -0.4747), ('H', 0, -0.7575, -0.4747))]
        zero = {}
        for m in ('vg', 'vh', 'ah'):
            v = self.last(helpers.mol(w), [{'type': 'vibronic', 'level': LEVEL, 'options': {'final': 'charge', 'final_state': {'charge': 1, 'mult': 2}, 'model': m, 'temperature': 0}}])['vibronic']
            b = v['bands']['absorption']
            zero[m] = v['zero_eV']
            self.assertGreater(b['part'], 0.999)
            self.assertGreater(b['lines'][0]['share'], 0.6, m)       # bağ yapmayan elektron: 0–0 baskın
            area = np.trapezoid(b['y'], b['nu'])
            self.assertAlmostEqual(area, 1, delta=5e-3, msg=m)
            if m != 'ah':                                        # açılım noktası taban durumun geometrisi
                self.assertAlmostEqual(v['adiabatic_eV'], v['vertical_eV'] - b['reorg_cm'] / 8065.544, delta=1e-4)
        self.assertLess(max(zero.values()) - min(zero.values()), 0.12, zero)
        self.assertAlmostEqual(zero['ah'], 12.62, delta=0.5)         # def2-SVP iyonlaşmayı düşük verir (def2-TZVP: 12,51)

    def test_excited(self):
        """CO A¹Π: iyileştirilmiş son durum, soğurma ve yayın (ölçülen Te 8,07 eV, ωe 1518 cm⁻¹, ömür 9,7 ns)."""
        lv = {'method': 'dft', 'xc': 'cam-b3lyp', 'basis': 'def2-svp'}
        co = [['C', 0, 0, 0], ['O', 0, 0, 1.1258]]
        v = self.last(helpers.mol(co), [{'type': 'vibronic', 'level': lv, 'options': {'model': 'ah', 'band': 'both', 'temperature': 0, 'opt_root': 1}}])['vibronic']
        a, e = v['bands']['absorption'], v['bands']['emission']
        self.assertAlmostEqual(v['zero_eV'], 8.03, delta=0.2)
        self.assertAlmostEqual(v['freqs_final'][0], 1518, delta=130)
        self.assertLess(v['vertical_eV'], v['zero_eV'])
        self.assertAlmostEqual(a['zero_cm'], e['zero_cm'], delta=0.1)
        self.assertGreater(a['peak_cm'], a['zero_cm'])
        self.assertLess(e['peak_cm'], e['zero_cm'])
        self.assertTrue(5 < v['lifetime_ns'] < 15, v['lifetime_ns'])
        self.assertAlmostEqual(v['band_f'], v['strength_f'] * a['nu'][int(np.argmax(np.cumsum(a['y']) > 0.5 * np.sum(a['y'])))] / 8065.544 / v['vertical_eV'], delta=0.1 * v['strength_f'])
        self.assertGreater(min(a['part'], e['part']), 0.999)

    def test_refused(self):
        w = {'type': 'vibronic', 'level': LEVEL}
        self.refuse(helpers.mol(), dict(w, solvent={'model': 'ddcosmo', 'eps': 78.4}), 'E_UNSUP')
        self.refuse(helpers.mol(), dict(w, options={'field': [0, 0, 0.001]}), 'E_UNSUP')
        self.refuse(helpers.mol(), dict(w, options={'final': 'charge', 'final_state': {'charge': 1, 'mult': 1}}), 'E_MULT')
        self.refuse(helpers.mol(), dict(w, options={'final': 'charge', 'final_state': {'charge': 0, 'mult': 1}}), 'E_INPUT')
        self.refuse(helpers.mol(), {'type': 'vibronic', 'level': {'method': 'gfn2'}}, 'E_UNSUP')
        bent = [['C', 0, 0, 0], ['O', 0, 0, 1.2], ['O', 0, 0, -1.2], ['H', 0, 0, 2.4]]
        self.refuse(helpers.mol(bent, mult=2), {'type': 'vpt2', 'level': {'method': 'gfn2'}}, 'E_INPUT')


if __name__ == '__main__':
    unittest.main()
