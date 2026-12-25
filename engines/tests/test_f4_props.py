"""F4 — elektronik yapı: yükler, bağ dereceleri, yerel orbitaller, çok kutuplar, kutuplanabilirlik,
kararlılık, hacim, kavramsal DFT, dış alan ve hacim verisi (küp) dosyaları.

Her sayısal sonuç iki yoldan sınanır: (a) aynı motorun doğrudan çağrısı ya da bağımsız bir sayısal
yol ile birebir, (b) yayımlanmış değer ya da fiziksel sınır (kaynak yorumda).
"""
import json
import os
import sys
import tempfile
import unittest

import numpy as np

from helpers import WATER, mol, run_cli, run_job

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver'))

from molview_qm import progress  # noqa: E402
from molview_qm.engines import make  # noqa: E402
from molview_qm.errors import QMError  # noqa: E402
from molview_qm.geom import Molecule  # noqa: E402
from molview_qm.job import Context  # noqa: E402
from molview_qm.level import normalize  # noqa: E402
from molview_qm.props import fields  # noqa: E402
from molview_qm.props import cubes as cube_mod  # noqa: E402
from molview_qm.props import esp as esp_mod  # noqa: E402
from molview_qm.props import multipoles as mp_mod  # noqa: E402
from molview_qm.props import population as pop  # noqa: E402
from molview_qm.props import volume as vol_mod  # noqa: E402
from molview_qm.units import ANG_BOHR, AU_DEBYE as EBOHR_DEBYE  # noqa: E402

N2 = [['N', 0.0, 0.0, 0.0], ['N', 0.0, 0.0, 1.0977]]
H2 = [['H', 0.0, 0.0, 0.0], ['H', 0.0, 0.0, 0.7414]]
H2_STRETCHED = [['H', 0.0, 0.0, 0.0], ['H', 0.0, 0.0, 2.5]]
ETHYLENE = [['C', 0, 0, 0.6650], ['C', 0, 0, -0.6650], ['H', 0, 0.9236, 1.2398], ['H', 0, -0.9236, 1.2398],
            ['H', 0, 0.9236, -1.2398], ['H', 0, -0.9236, -1.2398]]
OH = [['O', 0.0, 0.0, 0.0], ['H', 0.0, 0.0, 0.97]]
NH4 = [['N', 0, 0, 0], ['H', 0.5900, 0.5900, 0.5900], ['H', -0.5900, -0.5900, 0.5900],
       ['H', -0.5900, 0.5900, -0.5900], ['H', 0.5900, -0.5900, -0.5900]]
CO2 = [['C', 0.0, 0.0, 0.0], ['O', 0.0, 0.0, 1.16], ['O', 0.0, 0.0, -1.16]]
ALL_CHARGES = ['hirshfeld', 'cm5', 'npa', 'iao', 'mk', 'chelpg', 'resp']


def _ctx():
    return Context(tempfile.mkdtemp(prefix='mvqm-'), {'resources': {'threads': 2, 'memMB': 2000}})


def _mol(atoms, charge=0, mult=1):
    return Molecule([a[0] for a in atoms], [a[1:] for a in atoms], charge=charge, mult=mult)


def _pyscf_mol(atoms, basis, charge=0, spin=0):
    from pyscf import gto
    return gto.M(atom=[[a[0], a[1:]] for a in atoms], basis=basis, charge=charge, spin=spin, verbose=0)


def _engine(atoms, lv, options=None, charge=0, mult=1):
    m = _mol(atoms, charge, mult)
    eng = make(_ctx(), normalize(dict({'df': False, 'scf': {'conv': 'verytight'}}, **lv)), m, None, options or {})
    eng.energy_gradient(m.coords, need_grad=False)
    return eng


def _props(atoms, lv, props, charge=0, mult=1, **opts):
    eng = _engine(atoms, lv, dict({'properties': props}, **opts), charge, mult)
    try:
        return eng, eng.properties()
    finally:
        eng.close()


class _Quiet(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        progress._out = open(os.devnull, 'w', encoding='utf-8')  # noqa: SIM115 — olaylar bu testlerde gereksiz
        sys.stdout = sys.stderr


# --------------------------------------------------------------------------------------------
# Nüfus çözümlemeleri
# --------------------------------------------------------------------------------------------
class Charges(_Quiet):
    def test_every_scheme_sums_to_net_charge(self):
        """Her yük yönteminde atom yüklerinin toplamı = molekülün net yükü (±1e-6), kapalı ve açık kabukta."""
        cases = [(WATER, 0, 1), (NH4, 1, 1), (OH, 0, 2), (OH, -1, 1)]
        for atoms, q, m in cases:
            _, p = _props(atoms, {'method': 'hf', 'basis': '6-31g*'}, ALL_CHARGES, charge=q, mult=m)
            for k, v in p['charges'].items():
                self.assertAlmostEqual(sum(v), q, delta=1e-6, msg=f'{k} q={q} m={m}')
            self.assertEqual(set(p['charges']), {'mulliken', 'lowdin', *ALL_CHARGES})
            if m > 1:
                for k, v in p['spin_density'].items():
                    self.assertAlmostEqual(sum(v), m - 1, delta=1e-5, msg=f'spin {k}')

    def test_mulliken_lowdin_match_direct(self):
        from pyscf import scf
        _, p = _props(OH, {'method': 'hf', 'basis': '6-31g*'}, [], mult=2)
        mf = scf.UHF(_pyscf_mol(OH, '6-31g*', spin=1))
        mf.conv_tol = 1e-12
        mf.kernel()
        _, q = mf.mulliken_pop(verbose=0)
        np.testing.assert_allclose(p['charges']['mulliken'], q, atol=1e-6)
        s = mf.get_ovlp()
        from pyscf.lo import orth
        c = orth.lowdin(s)
        dm = mf.make_rdm1()
        # Löwdin: q_A = Z_A − Σ_{μ∈A} (S^½ P S^½)_μμ
        sh = np.linalg.inv(c)
        pop_ao = np.diag(sh @ (dm[0] + dm[1]) @ sh.T)
        ref = mf.mol.atom_charges() - np.bincount([lab[0] for lab in mf.mol.ao_labels(fmt=False)], weights=pop_ao)
        np.testing.assert_allclose(p['charges']['lowdin'], ref, atol=1e-6)

    def test_hirshfeld_and_cm5_match_direct(self):
        """Hirshfeld ve CM5 = aynı motorun doğrudan çağrısı; su CM5 nokta yük dipolü 1,6–2,1 D.

        CM5, deneysel gaz fazı dipollerini yeniden üretecek biçimde parametrelenmiştir
        (Marenich, Jerome, Cramer, Truhlar, J. Chem. Theory Comput. 8, 527 (2012)); su: 1,85 D deney."""
        from pyscf import dft, scf
        from pyscf.scf import hirshfeld as hf_mod
        _, p = _props(WATER, {'method': 'hf', 'basis': '6-31g*'}, ['hirshfeld', 'cm5'])
        pm = _pyscf_mol(WATER, '6-31g*')
        mf = scf.RHF(pm)
        mf.conv_tol = 1e-12
        mf.kernel()
        g = dft.gen_grid.Grids(pm)
        g.level = pop.HIRSHFELD_GRID
        g.build()
        raw = hf_mod.hirshfeld_charges(pm, mf.make_rdm1(), grids=g, verbose=0)
        # Izgara integral hatası düzeltmesi: nüfuslar N/ΣN_A ile ölçeklenir (fark ızgara hatası kadar küçük)
        n = pm.atom_charges() - raw
        qh = pm.atom_charges() - n * pm.nelectron / n.sum()
        np.testing.assert_allclose(p['charges']['hirshfeld'], qh, atol=1e-6)
        np.testing.assert_allclose(qh, raw, atol=1e-4)
        q5 = hf_mod.cm5_charges(pm, hirshfeld=qh)
        np.testing.assert_allclose(p['charges']['cm5'], q5, atol=1e-6)
        x = np.array([a[1:] for a in WATER])
        mu = np.linalg.norm(np.asarray(p['charges']['cm5']) @ x) * ANG_BOHR * EBOHR_DEBYE
        self.assertTrue(1.6 < mu < 2.1, mu)
        # Hirshfeld yükleri bilinen biçimde küçüktür: O −0,3 dolayı
        self.assertTrue(-0.45 < p['charges']['hirshfeld'][0] < -0.25, p['charges']['hirshfeld'])

    def test_npa_matches_direct_nao(self):
        """NPA = doğal atomik orbital tabanında köşegen nüfus (doğrudan lo.nao ile); su HF O −0,9 … −1,0.

        Reed, Weinstock, Weinhold, J. Chem. Phys. 83, 735 (1985): su NPA O yükü HF'de ≈ −0,9."""
        from pyscf import scf
        from pyscf.lo import nao
        _, p = _props(WATER, {'method': 'hf', 'basis': '6-31g*'}, ['npa'])
        pm = _pyscf_mol(WATER, '6-31g*')
        mf = scf.RHF(pm)
        mf.conv_tol = 1e-12
        mf.kernel()
        s = mf.get_ovlp()
        c = nao.nao(pm, mf, s)
        ci = np.linalg.solve(c, np.eye(c.shape[0]))
        occ = np.diag(ci @ mf.make_rdm1() @ ci.T)
        ref = pm.atom_charges() - np.bincount([lab[0] for lab in pm.ao_labels(fmt=False)], weights=occ)
        np.testing.assert_allclose(p['charges']['npa'], ref, atol=1e-6)
        self.assertTrue(-1.05 < ref[0] < -0.85, ref)

    def test_esp_fit_dipole(self):
        """MK/CHelpG: kısıtsız uydurmanın dipolü QM dipolüne yakın (±0,1 D); dipol kısıtlı uydurmada tam (±1e-4 D).

        Su HF/6-31G* MK yükü O ≈ −0,8 (Besler, Merz, Kollman, J. Comput. Chem. 11, 431 (1990))."""
        for constrained in (False, True):
            _, p = _props(WATER, {'method': 'hf', 'basis': '6-31g*'}, ['mk', 'chelpg', 'resp'],
                          esp_dipole_constraint=constrained)
            mu = np.asarray(p['dipole_D'])
            for k in ('mk', 'chelpg', 'resp'):
                fit = p['esp_fit'][k]
                d = np.linalg.norm(np.asarray(fit['dipole_D']) - mu)
                self.assertLess(d, 1e-4 if constrained else 0.1, f'{k} kısıt={constrained} fark={d}')
                self.assertEqual(fit['dipole_constrained'], constrained)
                self.assertLess(fit['rrms'], 0.2)
                # Uydurulan yükler, uydurma noktalarındaki gerçek potansiyeli yeniden üretmeli
                self.assertGreater(fit['npoints'], 100)
            self.assertTrue(-0.9 < p['charges']['mk'][0] < -0.7, p['charges']['mk'])
            # RESP kısıtı ağır atom yükünü sıfıra doğru çeker
            self.assertLessEqual(abs(p['charges']['resp'][0]), abs(p['charges']['mk'][0]) + 1e-9)

    def test_esp_potential_matches_direct(self):
        """ESP = çekirdek terimi − ∫ρ/|r−R| (aynı motorun cubegen.mep yolu ile karşılaştırma) ve uzakta dipol limiti."""
        from pyscf import scf
        pm = _pyscf_mol(WATER, '6-31g*')
        mf = scf.RHF(pm)
        mf.conv_tol = 1e-12
        mf.kernel()
        dm = mf.make_rdm1()
        rng = np.random.default_rng(3)
        pts = rng.normal(scale=3.0, size=(40, 3)) + np.array([0, 0, 0.5])
        pts = pts[np.min(np.linalg.norm(pts[:, None] - pm.atom_coords()[None], axis=2), axis=1) > 1.0]
        v = esp_mod.potential(pm, dm, pts)
        ref = []
        for r in pts:
            with pm.with_rinv_origin(r):
                vel = np.einsum('ij,ij', pm.intor('int1e_rinv'), dm)
            vnuc = sum(z / np.linalg.norm(r - x) for z, x in zip(pm.atom_charges(), pm.atom_coords()))
            ref.append(vnuc - vel)
        np.testing.assert_allclose(v, ref, atol=1e-9)
        far = np.array([[0.0, 0.0, 60.0]])
        mu = mf.dip_moment(unit='AU', verbose=0)
        c = mp_mod.charge_center(pm)
        r = far[0] - c
        vd = mu @ r / np.linalg.norm(r) ** 3
        self.assertAlmostEqual(esp_mod.potential(pm, dm, far)[0], vd, delta=abs(vd) * 0.02)

    def test_semiempirical_requests_are_harmless(self):
        """Yarı-ampirik yöntemde ab initio analizler istenirse iş bozulmaz; yükler ve bağ dereceleri gelir."""
        code, ev, res, _, err = run_job({'molecule': mol(), 'steps': [
            {'type': 'sp', 'level': {'method': 'gfn2'}, 'options': {'properties': ALL_CHARGES + ['ibo', 'volume']}}]})
        self.assertEqual(code, 0, err[-2000:])
        st = res['steps'][0]
        self.assertAlmostEqual(sum(st['charges']['mulliken']), 0.0, delta=1e-6)
        self.assertEqual(len(st['bond_orders']['wiberg']), 2)

    def test_mopac_bond_orders(self):
        """NDDO bağ dereceleri: su O–H ≈ 0,9 (PM7), atom değerliği ≈ 2 ve 1."""
        code, ev, res, _, err = run_job({'molecule': mol(), 'steps': [{'type': 'sp', 'level': {'method': 'pm7'}}]})
        self.assertEqual(code, 0, err[-2000:])
        st = res['steps'][0]
        bo = st['bond_orders']['wiberg']
        self.assertEqual([b[:2] for b in bo], [[0, 1], [0, 2]])
        for b in bo:
            self.assertTrue(0.8 < b[2] < 1.0, bo)
        self.assertTrue(1.6 < st['valence']['wiberg'][0] < 2.0)


# --------------------------------------------------------------------------------------------
# Bağ dereceleri ve yerel orbitaller
# --------------------------------------------------------------------------------------------
class Bonds(_Quiet):
    def test_mayer_matches_independent_formula(self):
        """Mayer B_AB = Σ_{μ∈A,ν∈B} (PS)_μν (PS)_νμ (kapalı kabuk), bağımsız numpy hesabıyla."""
        from pyscf import scf
        _, p = _props(ETHYLENE, {'method': 'hf', 'basis': '6-31g*'}, ['mayer'])
        pm = _pyscf_mol(ETHYLENE, '6-31g*')
        mf = scf.RHF(pm)
        mf.conv_tol = 1e-12
        mf.kernel()
        ps = mf.make_rdm1() @ mf.get_ovlp()
        sl = pm.aoslice_by_atom()
        b = np.zeros((pm.natm, pm.natm))
        for a in range(pm.natm):
            for c in range(pm.natm):
                if a != c:
                    i, j = slice(*sl[a, 2:]), slice(*sl[c, 2:])
                    b[a, c] = np.einsum('ij,ji', ps[i, j], ps[j, i])
        ours = {(x, y): v for x, y, v in p['bond_orders']['mayer']}
        for (x, y), v in ours.items():
            self.assertAlmostEqual(v, b[x, y], delta=1e-4)
        # C=C çift bağ, C–H tekli
        self.assertTrue(1.85 < ours[(0, 1)] < 2.15, ours)
        self.assertTrue(0.85 < ours[(0, 2)] < 1.05, ours)

    def test_h2_and_n2(self):
        """H₂ en küçük tabanda Mayer = 1 (tam); N₂ Wiberg (NAO) ≈ 3."""
        _, p = _props(H2, {'method': 'hf', 'basis': 'sto-3g'}, ['mayer'])
        self.assertAlmostEqual(p['bond_orders']['mayer'][0][2], 1.0, delta=1e-4)
        _, p = _props(N2, {'method': 'hf', 'basis': '6-31g*'}, ['wiberg', 'mayer'])
        self.assertTrue(2.8 < p['bond_orders']['wiberg'][0][2] < 3.1, p['bond_orders'])
        self.assertTrue(2.6 < p['bond_orders']['mayer'][0][2] < 3.2, p['bond_orders'])

    def test_open_shell_mayer(self):
        """Açık kabukta Mayer: B = Σ[(PS)(PS) + (PˢS)(PˢS)], P = Pᵅ + Pᵝ, Pˢ = Pᵅ − Pᵝ (Mayer, Chem. Phys. Lett.
        97, 270 (1983)), bağımsız numpy hesabıyla; OH radikalinin O–H derecesi sudakine yakın (±0,1)."""
        from pyscf import scf
        _, p = _props(OH, {'method': 'hf', 'basis': '6-31g*'}, ['mayer'], mult=2)
        pm = _pyscf_mol(OH, '6-31g*', spin=1)
        mf = scf.UHF(pm)
        mf.conv_tol = 1e-12
        mf.kernel()
        s = mf.get_ovlp()
        da, db = mf.make_rdm1()
        ps, pss = (da + db) @ s, (da - db) @ s
        sl = pm.aoslice_by_atom()
        i, j = slice(*sl[0, 2:]), slice(*sl[1, 2:])
        b = np.einsum('ij,ji', ps[i, j], ps[j, i]) + np.einsum('ij,ji', pss[i, j], pss[j, i])
        self.assertAlmostEqual(p['bond_orders']['mayer'][0][2], b, delta=1e-4)
        _, w = _props(WATER, {'method': 'hf', 'basis': '6-31g*'}, ['mayer'])
        self.assertAlmostEqual(b, w['bond_orders']['mayer'][0][2], delta=0.1)

    def test_ibo_lewis_structures(self):
        """IBO'lar Lewis yapısını verir: su 2 bağ + 2 yalın çift + 1 iç kabuk; N₂ üçlü bağ; etilen C=C;
        OH radikali 2,5 yalın çift (α 3 + β 2, her biri yarım)."""
        cases = [
            (WATER, 1, {'core': 1, 'lone': 2, 'bond': 2}, {(0, 1): 1.0, (0, 2): 1.0}, [2.0, 0.0, 0.0]),
            (N2, 1, {'core': 2, 'lone': 2, 'bond': 3}, {(0, 1): 3.0}, [1.0, 1.0]),
            (ETHYLENE, 1, {'core': 2, 'lone': 0, 'bond': 6}, {(0, 1): 2.0, (0, 2): 1.0, (1, 4): 1.0}, None),
            (OH, 2, {'core': 2, 'lone': 5, 'bond': 2}, {(0, 1): 1.0}, [2.5, 0.0]),
        ]
        for atoms, mult, counts, bonds, lone in cases:
            _, p = _props(atoms, {'method': 'hf', 'basis': '6-31g*'}, ['ibo'], mult=mult)
            r = p['ibo']
            for k, n in counts.items():
                self.assertEqual(r['counts'][k], n, (atoms[0][0], r['counts']))
            got = {(a, b): n for a, b, n in r['bonds']}
            for k, n in bonds.items():
                self.assertAlmostEqual(got[k], n, delta=1e-9, msg=str(got))
            if lone:
                self.assertEqual(r['lone_pairs'], lone)
            for o in r['orbitals']:
                self.assertAlmostEqual(sum(c for _, c in o['contrib']), 1.0, delta=0.1)

    def test_orbital_character(self):
        """Orbital karakteri: su 1a1 tamamen O 1s; her MO'da atom payları toplamı 1."""
        _, p = _props(WATER, {'method': 'hf', 'basis': '6-31g*'}, ['orbital_character'])
        ch = p['orbitals']['character']
        self.assertEqual(ch['0']['l'], 's')
        self.assertEqual(ch['0']['atoms'][0][0], 0)
        self.assertGreater(ch['0']['atoms'][0][1], 0.99)
        homo = p['orbitals']['homo']
        self.assertEqual(ch[str(homo)]['l'], 'p')  # su HOMO'su 1b1: O 2p yalın çift
        self.assertGreater(ch[str(homo)]['atoms'][0][1], 0.9)
        for v in ch.values():
            self.assertAlmostEqual(sum(v['l_frac']), 1.0, delta=0.02)


# --------------------------------------------------------------------------------------------
# Çok kutuplar
# --------------------------------------------------------------------------------------------
class Multipoles(_Quiet):
    def test_matches_numeric_integration(self):
        """Kartezyen kuadrupol ve oktupol = yoğunluğun sayısal ızgarada integrali (±1e-4 D·Åⁿ⁻¹)."""
        from pyscf import dft, scf
        from pyscf.dft import numint
        pm = _pyscf_mol(WATER, '6-31g*')
        mf = scf.RHF(pm)
        mf.conv_tol = 1e-12
        mf.kernel()
        dm = mf.make_rdm1()
        o = mp_mod.charge_center(pm)
        r = mp_mod.moments(pm, dm, o)
        g = dft.gen_grid.Grids(pm)
        g.level = 6
        g.build()
        rho = numint.eval_rho(pm, numint.eval_ao(pm, g.coords), dm)
        x = g.coords - o
        z = pm.atom_charges()
        xn = pm.atom_coords() - o
        conv2 = EBOHR_DEBYE / ANG_BOHR      # e·bohr² → D·Å
        conv3 = EBOHR_DEBYE / ANG_BOHR ** 2
        ax = 'xyz'
        for i in range(3):
            for j in range(i, 3):
                num = (z * xn[:, i] * xn[:, j]).sum() - (g.weights * rho * x[:, i] * x[:, j]).sum()
                self.assertAlmostEqual(r['quadrupole']['cartesian'][ax[i] + ax[j]], num * conv2, delta=1e-4)
        num = (z * xn[:, 2] ** 3).sum() - (g.weights * rho * x[:, 2] ** 3).sum()
        self.assertAlmostEqual(r['octupole']['cartesian']['zzz'], num * conv3, delta=1e-4)
        t = r['quadrupole']['traceless']
        self.assertAlmostEqual(t['xx'] + t['yy'] + t['zz'], 0.0, delta=1e-10)
        np.testing.assert_allclose(r['dipole']['au'], mf.dip_moment(unit='AU', origin=o, verbose=0), atol=1e-8)

    def test_co2_quadrupole(self):
        """CO₂ Θ_zz (Buckingham, izsiz): deney −4,3 ± 0,2 D·Å (Graham ve ark., Mol. Phys. 93, 49 (1998));
        HF/6-31G* tipik olarak −4 ile −5,5 D·Å arası; dipol sıfır."""
        _, p = _props(CO2, {'method': 'hf', 'basis': '6-31g*'}, ['multipoles'])
        m = p['multipoles']
        self.assertLess(m['dipole']['total_D'], 1e-6)
        tzz = m['quadrupole']['traceless']['zz']
        self.assertTrue(-5.5 < tzz < -3.5, tzz)
        self.assertAlmostEqual(m['quadrupole']['traceless']['xx'], -tzz / 2, delta=1e-8)


# --------------------------------------------------------------------------------------------
# Dış elektrik alanı ve kutuplanabilirlik
# --------------------------------------------------------------------------------------------
class Field(_Quiet):
    F = [0.01, -0.02, 0.015]
    ATOMS = [['O', 0.0, 0.05, 0.1173], ['H', 0.0, 0.7572, -0.4692], ['H', 0.02, -0.7772, -0.4692]]
    LV = {'method': 'hf', 'basis': '6-31g'}

    def test_gradient_matches_finite_difference(self):
        """Dış alanda analitik gradyan = enerjinin merkezi farkı (±2e-6 Eh/bohr)."""
        eng = _engine(self.ATOMS, self.LV, {'field': self.F})
        try:
            x0 = np.array([a[1:] for a in self.ATOMS], dtype=float)
            _, g = eng.energy_gradient(x0)
            h = 1e-3
            fd = np.zeros_like(g)
            for a in range(3):
                for k in range(3):
                    xp, xm = x0.copy(), x0.copy()
                    xp[a, k] += h
                    xm[a, k] -= h
                    fd[a, k] = (eng.energy_gradient(xp, need_grad=False)[0]
                                - eng.energy_gradient(xm, need_grad=False)[0]) / (2 * h * ANG_BOHR)
            np.testing.assert_allclose(g, fd, atol=2e-6)
        finally:
            eng.close()

    def test_dipole_is_minus_energy_derivative(self):
        """μ = −∂E/∂F (Hellmann–Feynman) ve α = ∂μ/∂F = analitik kutuplanabilirlik."""
        f0 = np.array(self.F)
        h = 1e-4
        de, dmu = [], []
        for k in range(3):
            es, mus = [], []
            for s in (1, -1):
                f = f0.copy()
                f[k] += s * h
                eng, p = _props(self.ATOMS, self.LV, ['multipoles'], field=f.tolist())
                es.append(p['energy']['total_Eh'])
                mus.append(np.array(p['multipoles']['dipole']['au']))
            de.append((es[0] - es[1]) / (2 * h))
            dmu.append((mus[0] - mus[1]) / (2 * h))
        _, p = _props(self.ATOMS, self.LV, ['multipoles'], field=self.F)
        np.testing.assert_allclose(-np.array(de), p['multipoles']['dipole']['au'], atol=2e-6)
        self.assertEqual(p['field_au'], self.F)
        alpha_ff = np.array(dmu).T
        eng = _engine(self.ATOMS, self.LV, {'field': self.F})
        try:
            np.testing.assert_allclose(eng.polarizability_au(), alpha_ff, atol=2e-3)
        finally:
            eng.close()

    def test_field_limit(self):
        with self.assertRaises(QMError) as cm:
            _engine(WATER, self.LV, {'field': [0.0, 0.0, 0.2]})
        self.assertEqual(cm.exception.code, 'E_INPUT')


class Polar(_Quiet):
    def _polar(self, lv, options):
        code, ev, res, _, err = run_job({'molecule': mol(), 'steps': [{'type': 'polar', 'level': lv, 'options': options}]})
        self.assertEqual(code, 0, err[-2000:])
        return res['steps'][0]['polarizability']

    def test_hf_beta_finite_field_equals_analytic(self):
        """HF: α'nın sonlu alan türeviyle bulunan β = analitik β (±%0,1); α(ω→0) = statik α; α(ω) normal
        dağınımla artar. Su HF/6-31G* α_iso ≈ 4,8 au (temel set eksikliği; deney 9,6 au, aug-cc-pVTZ HF ≈ 8,5)."""
        lv = {'method': 'hf', 'basis': '6-31g*'}
        a = self._polar(lv, {'beta': True, 'wavelengths_nm': [100000, 1064, 532]})
        b = self._polar(lv, {'beta': True, 'gamma': True})
        self.assertEqual(a['method'], {'alpha': 'analytic', 'beta': 'analytic'})
        self.assertEqual(b['method']['beta'], 'finite_field')
        np.testing.assert_allclose(b['beta']['tensor_au'], a['beta']['tensor_au'], atol=2e-3 * abs(a['beta']['total_au']))
        self.assertTrue(4.4 < a['alpha']['iso_au'] < 5.2, a['alpha']['iso_au'])
        dyn = a['alpha_dynamic']
        self.assertAlmostEqual(dyn[0]['iso_au'], a['alpha']['iso_au'], delta=1e-4)
        self.assertLess(dyn[0]['iso_au'], dyn[1]['iso_au'])
        self.assertLess(dyn[1]['iso_au'], dyn[2]['iso_au'])
        g = b['gamma']
        np.testing.assert_allclose(g['iijj_au'], np.transpose(g['iijj_au']), atol=1e-6)
        self.assertGreater(g['average_au'], 0)

    def test_polar_errors(self):
        code, ev, res, _, err = run_job({'molecule': mol(), 'steps': [
            {'type': 'polar', 'level': {'method': 'gfn2'}, 'options': {}}]})
        self.assertNotEqual(code, 0)
        self.assertIn('E_UNSUP', [e.get('code') for e in ev if e['ev'] == 'error'])
        code, ev, res, _, err = run_job({'molecule': mol(), 'steps': [
            {'type': 'polar', 'level': {'method': 'hf', 'basis': 'sto-3g'}, 'options': {'wavelengths_nm': [10]}}]})
        self.assertIn('E_INPUT', [e.get('code') for e in ev if e['ev'] == 'error'])


# --------------------------------------------------------------------------------------------
# SCF kararlılığı
# --------------------------------------------------------------------------------------------
class Stability(_Quiet):
    def test_stretched_h2_switches_to_uhf(self):
        """H₂ 2,5 Å'de RHF dış kararsızdır (Coulson–Fischer noktası ≈ 1,2 Å); geçişten sonra UHF enerjisi
        doğrudan UHF (kırık simetri tahminiyle) çözümüyle aynı."""
        from pyscf import scf
        code, ev, res, _, err = run_job({'molecule': mol(H2_STRETCHED), 'steps': [
            {'type': 'stable', 'level': {'method': 'hf', 'basis': '6-31g'}, 'options': {}}]})
        self.assertEqual(code, 0, err[-2000:])
        st = res['steps'][0]
        s = st['stability']
        self.assertFalse(s['external_stable'])
        self.assertEqual(s['switched'], 'R→U')
        self.assertEqual(st['reference'], 'U')
        self.assertLess(s['final_Eh'], s['initial_Eh'] - 0.05)
        self.assertIn('W_STAB_SWITCH', [e.get('code') for e in ev if e['ev'] == 'warn'])
        pm = _pyscf_mol(H2_STRETCHED, '6-31g')
        mf = scf.UHF(pm)
        dma, dmb = mf.get_init_guess()
        dma[0, 0] += 0.3
        dmb[-1, -1] += 0.3
        mf.conv_tol = 1e-12
        e = mf.kernel(dm0=(dma, dmb))
        self.assertLess(mf.spin_square()[0], 1.1)
        self.assertAlmostEqual(s['final_Eh'], e, delta=1e-6)

    def test_equilibrium_h2_is_stable(self):
        code, ev, res, _, err = run_job({'molecule': mol(H2), 'steps': [
            {'type': 'stable', 'level': {'method': 'hf', 'basis': '6-31g'}, 'options': {}}]})
        self.assertEqual(code, 0, err[-2000:])
        s = res['steps'][0]['stability']
        self.assertTrue(s['internal_stable'])
        self.assertTrue(s['external_stable'])
        self.assertIsNone(s.get('switched'))
        self.assertEqual(res['steps'][0]['reference'], 'R')


# --------------------------------------------------------------------------------------------
# Moleküler hacim
# --------------------------------------------------------------------------------------------
class Volume(_Quiet):
    def test_reproducible_and_matches_grid(self):
        """Aynı tohumla aynı sonuç; Monte Carlo hacmi bağımsız düzgün ızgara hacmiyle 3σ (+%1) içinde."""
        from pyscf import scf
        pm = _pyscf_mol(WATER, '6-31g*')
        mf = scf.RHF(pm)
        mf.kernel()
        dm = mf.make_rdm1()
        a = vol_mod.molecular_volume(pm, dm)
        b = vol_mod.molecular_volume(pm, dm)
        self.assertEqual(a['bohr3'], b['bohr3'])
        c = vol_mod.molecular_volume(pm, dm, seed=7)
        self.assertNotEqual(a['bohr3'], c['bohr3'])
        g = vol_mod.grid_volume(pm, dm, spacing=0.15)
        self.assertLess(abs(a['bohr3'] - g), 3 * a['bohr3_err'] + 0.01 * g)
        self.assertLessEqual(a['bohr3_err'] / a['bohr3'], 0.0101)
        self.assertAlmostEqual(a['cm3_mol'], a['ang3'] * 0.6022140760, delta=1e-6)
        # 0,001 au eş-yüzeyi içindeki su hacmi: ≈ 20–30 Å³ (sıvı suyun molekül başına hacmi 30 Å³)
        self.assertTrue(20 < a['ang3'] < 30, a['ang3'])


# --------------------------------------------------------------------------------------------
# Kavramsal DFT
# --------------------------------------------------------------------------------------------
class ConceptualDFT(_Quiet):
    def test_descriptors_match_delta_scf(self):
        """IP = E(N−1) − E(N), EA = E(N) − E(N+1) (doğrudan UHF hesaplarıyla); η = I − A, μ = −(I + A)/2,
        ω = μ²/2η; yoğunlaştırılmış Fukui işlevleri birin toplamıdır."""
        from pyscf import scf
        code, ev, res, _, err = run_job({'molecule': mol(), 'steps': [
            {'type': 'sp', 'level': {'method': 'hf', 'basis': '6-31g*'}, 'options': {'properties': ['cdft']}}]})
        self.assertEqual(code, 0, err[-2000:])
        st = res['steps'][0]
        c = st['cdft']
        e = {}
        for q, sp in ((0, 0), (1, 1), (-1, 1)):
            pm = _pyscf_mol(WATER, '6-31g*', charge=q, spin=sp)
            mf = (scf.UHF if sp else scf.RHF)(pm)
            mf.conv_tol = 1e-11
            e[q] = mf.kernel()
        ev_ = 27.211386245988
        self.assertAlmostEqual(c['IP_eV'], (e[1] - e[0]) * ev_, delta=1e-4)
        self.assertAlmostEqual(c['EA_eV'], (e[0] - e[-1]) * ev_, delta=1e-4)
        i, a = c['IP_eV'], c['EA_eV']
        self.assertAlmostEqual(c['eta_eV'], i - a, delta=1e-9)
        self.assertAlmostEqual(c['mu_eV'], -(i + a) / 2, delta=1e-9)
        self.assertAlmostEqual(c['omega_eV'], c['mu_eV'] ** 2 / (2 * c['eta_eV']), delta=1e-9)
        for k in ('f_plus', 'f_minus', 'f_zero'):
            self.assertAlmostEqual(sum(c['fukui'][k]), 1.0, delta=1e-5, msg=k)
        self.assertAlmostEqual(sum(c['fukui']['dual']), 0.0, delta=1e-5)
        # Suyun f⁻'si (elektrofil saldırısı) oksijende yoğunlaşır
        self.assertGreater(c['fukui']['f_minus'][0], 0.5)
        # Koopmans: −ε_HOMO; su HF/6-31G* ≈ 13,5 eV (deney dikey IP 12,6 eV)
        self.assertTrue(12.5 < c['koopmans']['IP_eV'] < 14.5)


# --------------------------------------------------------------------------------------------
# Hacim verisi (küp) dosyaları ve yardımcı iş
# --------------------------------------------------------------------------------------------
def read_cube(path):
    with open(path, encoding='ascii') as f:
        lines = f.read().split('\n')
    n_at, *org = lines[2].split()
    n_at = int(n_at)
    axes = [lines[3 + k].split() for k in range(3)]
    n = [int(a[0]) for a in axes]
    h = [float(axes[k][1 + k]) for k in range(3)]
    atoms = [lines[6 + i].split() for i in range(abs(n_at))]
    vals = np.array(' '.join(lines[6 + abs(n_at):]).split(), dtype=float)
    return {'title': lines[0], 'what': lines[1], 'origin': np.array(org, dtype=float), 'n': n, 'h': h,
            'atoms': atoms, 'values': vals.reshape(n)}


class Cubes(_Quiet):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        from pyscf import scf
        cls.pm = _pyscf_mol(WATER, '6-31g*')
        cls.mf = scf.RHF(cls.pm)
        cls.mf.conv_tol = 1e-12
        cls.mf.kernel()
        cls.dir = tempfile.mkdtemp(prefix='mvcube-')
        cls.wfn = cube_mod.Wavefunction.from_mf(cls.mf)
        cls.out = cube_mod.generate(cls.wfn, ['homo', 'lumo+1', 'mo:0', 'density', 'esp', 'esp_mapped'], 'medium',
                                    lambda n: os.path.join(cls.dir, n), title='Su HF/6-31G*')

    def test_format_and_round_trip(self):
        """Küp biçimi: başlık, atom satırları (Z, yük, konum), satırda en çok 6 değer; okunan değerler = motorun
        aynı noktalardaki doğrudan değerlendirmesi."""
        c = read_cube(os.path.join(self.dir, 'cube-homo.cube'))
        self.assertEqual(c['title'], 'Su HF/6-31G*')
        self.assertEqual([int(a[0]) for a in c['atoms']], [8, 1, 1])
        np.testing.assert_allclose([[float(x) for x in a[2:]] for a in c['atoms']], self.pm.atom_coords(), atol=1e-6)
        with open(os.path.join(self.dir, 'cube-homo.cube'), encoding='ascii') as f:
            body = f.read().split('\n')[9:]
        self.assertTrue(all(len(ln.split()) <= 6 for ln in body))
        g = cube_mod.Grid(c['origin'], c['h'][0], c['n'])
        pts = g.points()
        rng = np.random.default_rng(1)
        sel = rng.choice(len(pts), 500, replace=False)
        homo = self.mf.mo_occ.nonzero()[0].max()
        ref = self.pm.eval_gto('GTOval', pts[sel]) @ self.mf.mo_coeff[:, homo]
        np.testing.assert_allclose(c['values'].ravel()[sel], ref, atol=2e-5 * max(1.0, np.abs(ref).max()))
        e = next(x for x in self.out if x['item'] == 'homo')
        self.assertEqual(e['index'], homo)
        self.assertAlmostEqual(e['eps_Eh'], self.mf.mo_energy[homo], delta=1e-10)
        self.assertEqual(e['occ'], 2.0)
        self.assertEqual(next(x for x in self.out if x['item'] == 'lumo+1')['index'], homo + 2)

    def test_integrals(self):
        """Değerlik orbitallerinde ∫|ψ|² = 1 ve iç kabuksuz H₂'de ∫ρ = 2 (ızgara toplamı, ±%2).

        0,25 bohr aralıklı düzgün ızgara iç kabuk (O 1s, yarıçap ≈ 0,1 bohr) uçlarını çözemez; bu, her
        küp dosyası için geçerlidir. Bu yüzden iç kabuk orbitali yalnız biçim ve konum için sınanır."""
        for name in ('cube-homo.cube', 'cube-lumop1.cube'):
            c = read_cube(os.path.join(self.dir, name))
            self.assertAlmostEqual((c['values'] ** 2).sum() * c['h'][0] ** 3, 1.0, delta=0.02, msg=name)
        core = read_cube(os.path.join(self.dir, 'cube-mo_0.cube'))
        k = np.unravel_index(np.abs(core['values']).argmax(), core['values'].shape)
        at = core['origin'] + np.array(k) * core['h'][0]
        self.assertLess(np.linalg.norm(at - self.pm.atom_coords()[0]), core['h'][0] * 0.9)
        from pyscf import scf
        pm = _pyscf_mol(H2, '6-31g*')
        mf = scf.RHF(pm)
        mf.kernel()
        d = tempfile.mkdtemp(prefix='mvcube-')
        cube_mod.generate(cube_mod.Wavefunction.from_mf(mf), ['density'], 'medium', lambda n: os.path.join(d, n))
        c = read_cube(os.path.join(d, 'cube-density.cube'))
        self.assertAlmostEqual(c['values'].sum() * c['h'][0] ** 3, 2.0, delta=0.04)

    def test_esp_and_mapped(self):
        """Tam ESP küpü = doğrudan potansiyel; haritalı ESP yalnız yoğunluk kabuğunda sıfırdan farklı ve orada
        tam ESP ile aynı; su ESP'si O tarafında negatif, H tarafında pozitif."""
        esp = read_cube(os.path.join(self.dir, 'cube-esp.cube'))['values'].ravel()
        mapped = read_cube(os.path.join(self.dir, 'cube-esp_mapped.cube'))['values'].ravel()
        rho = read_cube(os.path.join(self.dir, 'cube-density.cube'))['values'].ravel()
        inside = (rho > 1.2e-4) & (rho < 0.8e-2)
        outside = (rho < 0.8e-4) | (rho > 1.2e-2)
        self.assertTrue(np.all(mapped[outside] == 0))
        np.testing.assert_allclose(mapped[inside], esp[inside], rtol=1e-4, atol=1e-6)
        e = next(x for x in self.out if x['item'] == 'esp_mapped')
        self.assertLess(e['min'], -0.02)
        self.assertGreater(e['max'], 0.02)

    def test_resolution_and_limits(self):
        g = cube_mod.make_grid(self.pm, 'fine')
        self.assertLessEqual(g.size, cube_mod.MAX_POINTS['fine'] * 1.05)
        big = _pyscf_mol([['C', 10.0 * i, 0, 0] for i in range(6)], 'sto-3g', spin=0)
        g = cube_mod.make_grid(big, 'coarse')
        self.assertLessEqual(g.size, cube_mod.MAX_POINTS['coarse'] * 1.05)
        for bad in ('homo+x', 'mo:', 'density2', 'c:homo', '../x'):
            with self.assertRaises(QMError):
                cube_mod.generate(self.wfn, [bad], 'coarse', lambda n: os.path.join(self.dir, n))
        with self.assertRaises(QMError):
            cube_mod.generate(self.wfn, ['lumo+500'], 'coarse', lambda n: os.path.join(self.dir, n))
        self.assertEqual(cube_mod._file_name('a:homo-1'), 'cube-a_homom1.cube')
        self.assertEqual(cube_mod._file_name('lumo+2'), 'cube-lumop2.cube')

    def test_custom_grid(self):
        g = cube_mod.make_grid(self.pm, {'spacing': 0.5, 'margin': 4})
        self.assertAlmostEqual(g.h, 0.5)
        np.testing.assert_allclose(g.origin, self.pm.atom_coords().min(0) - 4)
        for bad in ({'spacing': 0.01, 'margin': 4}, {'spacing': 'x'}, {'spacing': 0.03, 'margin': 20}, {}):
            with self.assertRaises(QMError):
                cube_mod.make_grid(self.pm, bad)

    def test_density_fields(self):
        """Laplasyen ve λ₂: yoğunluğun sonlu farkı; ELF: düzgün elektron gazı paydası, tek orbitalli sistemde 1;
        indirgenmiş gradyan doğrudan tanımdan; ∫∇²ρ = 0; α + β = toplam."""
        from pyscf import dft, scf
        pm, mf = self.pm, self.mf
        dm = mf.make_rdm1()
        rng = np.random.default_rng(3)
        pts = pm.atom_coords()[rng.integers(0, 3, 60)] + rng.normal(scale=1.2, size=(60, 3))
        f = fields.density_fields(pm, dm / 2, dm / 2, pts, ['lap', 'elf', 'rdg', 'signl2'])

        def rho(x):
            ao = pm.eval_gto('GTOval', x)
            return np.einsum('gi,ij,gj->g', ao, dm, ao)
        e = np.eye(3)
        r0 = rho(pts)

        def second(h):
            hess = np.empty((60, 3, 3))
            for i in range(3):
                for j in range(3):
                    hess[:, i, j] = (rho(pts + h * (e[i] + e[j])) - rho(pts + h * (e[i] - e[j])) - rho(pts - h * (e[i] - e[j]))
                                     + rho(pts - h * (e[i] + e[j]))) / (4 * h * h)
            return hess
        h = 1e-3
        hess = (4 * second(h) - second(2 * h)) / 3              # Richardson: h² hatası gider
        away = np.min(np.linalg.norm(pts[:, None] - pm.atom_coords()[None], axis=2), axis=1) > 0.4
        np.testing.assert_allclose(f['lap'][away], np.trace(hess, axis1=1, axis2=2)[away], atol=2e-4)
        np.testing.assert_allclose(f['signl2'][away], (np.sign(np.linalg.eigvalsh(hess)[:, 1]) * r0)[away], atol=1e-9)
        g = np.array([(rho(pts + h * e[i]) - rho(pts - h * e[i])) / (2 * h) for i in range(3)])
        s = np.linalg.norm(g, axis=0) / (2 * (3 * np.pi ** 2) ** (1 / 3) * r0 ** (4 / 3))
        low = r0 < 0.05
        np.testing.assert_allclose(f['rdg'][low], np.minimum(s[low], fields.RDG_MAX), rtol=1e-4)
        self.assertTrue(np.all(f['rdg'][~low] == fields.RDG_MAX))
        self.assertTrue(np.all((f['elf'] >= 0) & (f['elf'] <= 1)))
        h2 = scf.RHF(_pyscf_mol(H2, '6-31g*'))
        h2.kernel()
        d2 = h2.make_rdm1()
        one = fields.density_fields(h2.mol, d2 / 2, d2 / 2, h2.mol.atom_coords() + 0.3, ['elf'])['elf']
        np.testing.assert_allclose(one, 1.0, atol=1e-6)
        # Uzakta tek orbital kalsa da ELF sıfıra iner (ρ = 10⁻³'te 0,5): boşlukta hayalet yüzey çıkmaz
        ray = h2.mol.atom_coords()[0] + np.linspace(0.5, 9, 30)[:, None] * np.array([0.6, 0.8, 0.0])
        ao = h2.mol.eval_gto('GTOval', ray)
        r1 = np.einsum('gi,ij,gj->g', ao, d2, ao)
        for a, b in ((d2 / 2, d2 / 2), (d2 / 2, d2 / 2 + 1e-14)):
            np.testing.assert_allclose(fields.density_fields(h2.mol, a, b, ray, ['elf'])['elf'],
                                       np.where(r1 > 1e-6, 1 / (1 + (fields.ELF_RHO / r1) ** (10 / 3)), 0), atol=1e-6)
        grids = dft.gen_grid.Grids(pm)
        grids.level = 5
        grids.build()
        lap = fields.density_fields(pm, dm / 2, dm / 2, grids.coords, ['lap'])['lap']
        self.assertAlmostEqual(float(lap @ grids.weights), 0.0, delta=5e-3)

    def test_new_cube_items(self):
        from pyscf import scf
        mf = scf.UHF(_pyscf_mol(OH, '6-31g*', spin=1))
        mf.kernel()
        d = tempfile.mkdtemp(prefix='mvcube-')
        out = cube_mod.generate(cube_mod.Wavefunction.from_mf(mf), ['density', 'density_a', 'density_b', 'spin', 'elf', 'rdg', 'signl2', 'lap'],
                                'coarse', lambda n: os.path.join(d, n))
        v = {o['item']: read_cube(os.path.join(d, o['name']))['values'] for o in out}
        np.testing.assert_allclose(v['density_a'] + v['density_b'], v['density'], atol=2e-5 * v['density'].max())
        np.testing.assert_allclose(v['density_a'] - v['density_b'], v['spin'], atol=2e-5 * v['density'].max())
        self.assertEqual([o['kind'] for o in out], ['density', 'density', 'density', 'spin', 'elf', 'rdg', 'signl2', 'lap'])
        with self.assertRaises(QMError):
            cube_mod.generate(cube_mod.Wavefunction.from_mf(mf), ['shield:1'], 'coarse', lambda n: os.path.join(d, n))

    def test_cavity(self):
        """Kovuk: tek atomda küre (alan, hacim); iyonda yüzey yükü −Q(1 − 1/ε) (C-PCM, Gauss yasası); suda atom alanları toplamı."""
        from pyscf import scf
        d = tempfile.mkdtemp(prefix='mvcube-')
        na = scf.RHF(_pyscf_mol([['Na', 0.3, 0, 0]], 'sto-3g', charge=1))
        na.kernel()
        e = cube_mod.generate(cube_mod.Wavefunction.from_mf(na), ['cavity'], 'coarse', lambda n: os.path.join(d, n), solvent={'model': 'cpcm', 'eps': 10.0})[0]
        r = (e['area_A2'] / (4 * np.pi)) ** 0.5
        self.assertAlmostEqual(e['volume_A3'], 4 / 3 * np.pi * r ** 3, delta=1e-3 * e['volume_A3'])
        self.assertAlmostEqual(e['q_total'], -(1 - 1 / 10), delta=2e-3)
        w = cube_mod.generate(self.wfn, ['cavity', 'density'], 'coarse', lambda n: os.path.join(d, n))
        self.assertEqual([x['kind'] for x in w], ['cavity', 'density'])
        with open(os.path.join(d, 'cavity.json'), encoding='utf-8') as f:
            c = json.load(f)
        self.assertEqual(len(c['points']), c['n'])
        self.assertAlmostEqual(sum(c['area_atom_A2']), c['area_A2'], delta=1e-2)
        self.assertAlmostEqual(sum(c['area']), c['area_A2'], delta=1e-2)
        self.assertAlmostEqual(c['q_total'], 0.0, delta=0.05)

    def test_unrestricted_orbitals_and_spin(self):
        """Açık kabukta α/β orbitalleri ayrı seçilir; spin yoğunluğunun integrali = Nα − Nβ."""
        from pyscf import scf
        pm = _pyscf_mol(OH, '6-31g*', spin=1)
        mf = scf.UHF(pm)
        mf.kernel()
        d = tempfile.mkdtemp(prefix='mvcube-')
        out = cube_mod.generate(cube_mod.Wavefunction.from_mf(mf), ['a:homo', 'b:lumo', 'spin'], 'medium',
                                lambda n: os.path.join(d, n))
        self.assertEqual([o['spin'] for o in out[:2]], ['a', 'b'])
        self.assertEqual(out[0]['index'], 4)
        self.assertEqual(out[1]['index'], 4)
        c = read_cube(os.path.join(d, 'cube-spin.cube'))
        self.assertAlmostEqual(c['values'].sum() * c['h'][0] ** 3, 1.0, delta=0.02)

    def test_chk_round_trip(self):
        d = tempfile.mkdtemp(prefix='mvcube-')
        p = os.path.join(d, 'wfn.h5')
        self.wfn.dump(p, self.mf.e_tot)
        w = cube_mod.Wavefunction.from_chk(p)
        np.testing.assert_allclose(w.mo_coeff, self.mf.mo_coeff, atol=0)
        np.testing.assert_allclose(w.mo_energy, self.mf.mo_energy, atol=0)

    def test_job_cubes_and_aux(self):
        """Hesap içinde küp üretimi ve sonradan yardımcı işle (--aux) kaydedilmiş dalga işlevinden üretim:
        iki yolun küpleri aynı."""
        code, ev, res, d, err = run_job({'molecule': mol(), 'steps': [
            {'type': 'sp', 'level': {'method': 'hf', 'basis': 'sto-3g'},
             'options': {'cubes': ['homo', 'density'], 'cube_grid': 'coarse'}}]})
        self.assertEqual(code, 0, err[-2000:])
        st = res['steps'][0]
        self.assertEqual([c['name'] for c in st['cubes']], ['cube-homo.cube', 'cube-density.cube'])
        self.assertIn({'name': 'wfn.h5', 'kind': 'wavefunction'}, st['files'])
        first = read_cube(os.path.join(d, 'cube-homo.cube'))['values']
        os.remove(os.path.join(d, 'cube-homo.cube'))
        req = os.path.join(d, 'aux-cubes.json')
        with open(req, 'w', encoding='utf-8') as f:
            json.dump({'schema': 1, 'kind': 'cubes', 'items': ['homo', 'lumo'], 'grid': 'coarse',
                       'wavefunction': 'wfn.h5', 'resources': {'threads': 1, 'memMB': 1000}}, f)
        r = run_cli('--aux', req)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        evs = [json.loads(x) for x in r.stdout.splitlines() if x.startswith('{')]
        aux = [e for e in evs if e['ev'] == 'aux']
        self.assertEqual(len(aux), 1)
        self.assertTrue(aux[0]['ok'])
        with open(os.path.join(d, 'aux-cubes.result.json'), encoding='utf-8') as f:
            rr = json.load(f)
        self.assertEqual([c['name'] for c in rr['cubes']], ['cube-homo.cube', 'cube-lumo.cube'])
        again = read_cube(os.path.join(d, 'cube-homo.cube'))['values']
        np.testing.assert_allclose(again, first, atol=1e-12)
        # Dalga işlevi olmayan dizin ve dizin dışı dosya adı reddedilir
        bad = os.path.join(tempfile.mkdtemp(), 'aux.json')
        with open(bad, 'w', encoding='utf-8') as f:
            json.dump({'schema': 1, 'kind': 'cubes', 'items': ['homo'], 'wavefunction': '../wfn.h5'}, f)
        r = run_cli('--aux', bad)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('E_INPUT', r.stdout)

    def test_full_property_job(self):
        """Bütün analizler tek işte: her biri sonuçta yer alır, uyarı çıkmaz, dosyalar listelenir."""
        props = ALL_CHARGES + ['mayer', 'wiberg', 'ibo', 'multipoles', 'orbital_character', 'volume']
        code, ev, res, d, err = run_job({'molecule': mol(), 'steps': [
            {'type': 'sp', 'level': {'method': 'dft', 'xc': 'b3lyp', 'basis': '6-31g*'},
             'options': {'properties': props}}]})
        self.assertEqual(code, 0, err[-2000:])
        st = res['steps'][0]
        self.assertFalse([e for e in ev if e['ev'] == 'warn'])
        for k in ('charges', 'bond_orders', 'valence', 'esp_fit', 'multipoles', 'ibo', 'volume'):
            self.assertIn(k, st)
        self.assertEqual(set(st['bond_orders']), {'mayer', 'wiberg'})
        self.assertIn('character', st['orbitals'])
        self.assertTrue(os.path.exists(os.path.join(d, 'wfn.h5')))


class Capabilities(unittest.TestCase):
    def test_report_lists_f4(self):
        r = run_cli('--capabilities')
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        cap = json.loads(r.stdout)
        self.assertIn('polar', cap['jobs'])
        self.assertIn('stable', cap['jobs'])
        p = cap['properties']
        for k in ('hirshfeld', 'cm5', 'npa', 'mk', 'chelpg', 'resp', 'mayer', 'wiberg', 'ibo', 'volume', 'cdft'):
            self.assertIn(k, p['ab_initio'])
        self.assertEqual(p['cube_grids'], ['coarse', 'medium', 'fine'])
        self.assertEqual(p['field_max_au'], 0.05)


if __name__ == '__main__':
    unittest.main()
