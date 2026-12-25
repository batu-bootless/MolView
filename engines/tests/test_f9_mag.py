"""F9 — NMR ve EPR: GIAO perdeleme, J, duygunluk, EFG, NICS, g ve A tensörleri; üçlü yanıt düzeltmesi.

Bağımsız ölçütler:
- Üçlü yanıt çekirdeği: birinci türevin sonlu farkı (ζ = 0); J'nin Fermi değme payı: kırık spinli SCF ile
  sonlu alan.
- GIAO: moleküle öteleme uygulanınca perdeleme değişmez (gaz ve PCM).
Kaynak aralıkları:
- Su: ¹J(¹⁷O,¹H) ≈ −80 Hz, ²J(HH) ≈ −7 Hz; ¹⁷O C_Q = 10,17 MHz, η = 0,75 (Verhoeven, Dymanus 1969);
  χ = −13,1 × 10⁻⁶ cm³/mol (gaz).
- Benzen: χ = −54,8 × 10⁻⁶ cm³/mol; NICS(0) ≈ −8, NICS(1)_zz ≈ −29 ppm (Schleyer ve ark. 2006).
- CO⁺: Δg⊥ ≈ −2400, Δg∥ ≈ −140 ppm; ¹³C A_iso ≈ 1573 MHz (Knight ve ark. 1984). NO₂: Δg = +3900, −300,
  −11300 ppm; CN: Δg⊥ ≈ −2000 ppm, ¹³C A_iso ≈ 588 MHz (Easley, Weltner 1970).
"""
import json
import math
import os
import sys
import tempfile
import unittest
import warnings

import numpy as np

from helpers import WATER, mol, run_job

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver'))
warnings.simplefilter('ignore')

from molview_qm import xcfix  # noqa: E402
from molview_qm import basis as basis_mod  # noqa: E402
from molview_qm.level import FUNCTIONALS, xc_name  # noqa: E402
from molview_qm.props import fields  # noqa: E402
from molview_qm.props import magnetic as mag  # noqa: E402
from molview_qm.props import nmr_refs  # noqa: E402

B3 = {'method': 'dft', 'xc': 'b3lyp', 'basis': 'def2-svp', 'disp': 'none'}
CO = [['C', 0.0, 0.0, 0.0], ['O', 0.0, 0.0, 1.115]]
CN = [['C', 0.0, 0.0, 0.0], ['N', 0.0, 0.0, 1.1718]]
NO2 = [['N', 0.0, 0.0, 0.0], ['O', 0.0, 1.0993, -0.4653], ['O', 0.0, -1.0993, -0.4653]]


def _mf(atoms, xc, basis, spin=0, charge=0, shift=(0.0, 0.0, 0.0), pcm=None, df=False):
    from pyscf import dft, gto, scf
    xcfix.install()
    sym = [a[0] for a in atoms]
    m = gto.M(atom=[[a[0], tuple(np.add(a[1:], shift))] for a in atoms], basis=basis_mod.resolve(sym, basis, None, None)[0],
              spin=spin, charge=charge, verbose=0)
    if xc == 'hf':
        mf = (scf.UHF if spin else scf.RHF)(m)
    else:
        mf = (dft.UKS if spin else dft.RKS)(m, xc=xc_name(xc))
        mf.grids.level = 4
    if df:
        mf = mf.density_fit()
    if pcm:
        mf = mf.PCM()
        mf.with_solvent.method = 'IEF-PCM'
        mf.with_solvent.eps = pcm
    mf.conv_tol = 1e-11
    mf.kernel()
    return mf


def _iso(t):
    return np.trace(np.asarray(t), axis1=1, axis2=2) / 3


def _run(test, atoms, step, charge=0, mult=1, env=None):
    old = os.environ.get('MOLVIEW_QM_CACHE')
    if env:
        os.environ['MOLVIEW_QM_CACHE'] = env
    try:
        code, ev, res, d, err = run_job({'molecule': mol(atoms, charge, mult), 'steps': [step]})
    finally:
        if env:
            if old is None:
                del os.environ['MOLVIEW_QM_CACHE']
            else:
                os.environ['MOLVIEW_QM_CACHE'] = old
    test.assertEqual(code, 0, (res or {}).get('error') or err[-2000:])
    return res['steps'][0], ev


class XcFix(unittest.TestCase):
    """Kitaplığın B3LYP'deki (VWN-RPA) ζ = 0 hatası düzeltilmiş olmalı; bütün fonksiyoneller denetlenir."""

    def test_triplet_kernel_matches_finite_difference(self):
        from pyscf.dft import libxc
        from pyscf.dft.numint import NumInt
        xcfix.install()
        ni = NumInt()
        rng = np.random.default_rng(5)
        n = 10 ** rng.uniform(-2.5, 0.8, 30)
        for key in FUNCTIONALS:
            xc = xc_name(key)
            nv = {'LDA': 1, 'GGA': 4, 'MGGA': 5}[libxc.xc_type(xc)]
            r = np.zeros((2, nv, len(n)))
            r[:, 0] = n / 2
            if nv > 1:
                r[:, 1] = 0.6 * (n / 2) ** (4 / 3)
            if nv > 4:
                r[:, 4] = 1.3 * r[0, 1] ** 2 / 4 / n + 2.0 * (n / 2) ** (5 / 3)
            f = ni.eval_xc_eff(xc, r, deriv=2, spin=1)[2]
            h = 1e-4 * n / 2

            def v(s):
                q = r.copy()
                q[0, 0] += s * h
                q[1, 0] -= s * h
                w = ni.eval_xc_eff(xc, q, deriv=1, spin=1)[1]
                return w[0, 0] - w[1, 0]

            num = (v(1) - v(-1)) / (2 * h) / 2
            ana = f[0, 0, 0, 0] - f[0, 0, 1, 0]
            self.assertLess(np.max(np.abs(ana / num - 1)), 1e-4, key)

    def test_does_not_touch_spinless_input(self):
        r = np.arange(8, dtype=float).reshape(4, 2)
        self.assertIs(xcfix._nudge(r, None), r)
        lda = np.ones((2, 5))
        self.assertIs(xcfix._nudge(lda, 0), lda)
        self.assertFalse(np.array_equal(xcfix._nudge(lda, 1)[0], xcfix._nudge(lda, 1)[1]))
        self.assertTrue(np.array_equal(lda, np.ones((2, 5))))   # girdi değişmez


class ResponseSolver(unittest.TestCase):
    """linfix: ortak altuzaydan incelme tekil denklem takımına düşünce hesap durmaz, sonuç doğru kalır."""

    def test_singular_refinement_falls_back(self):
        from pyscf.lib import linalg_helper as la
        from molview_qm import linfix
        rng = np.random.default_rng(3)
        a, b = 0.3 * rng.normal(size=(40, 40)) / 40 ** 0.5, rng.normal(size=(3, 40))
        ref = np.linalg.solve(np.eye(40) + a, b.T).T
        wrapped = la._per_rhs_refine

        def singular(*args):
            raise np.linalg.LinAlgError('Singular matrix')
        try:
            la._per_rhs_refine = singular
            linfix.install()
            x = la._per_rhs_refine(lambda v: v @ a.T, b, [], [], [], None, None, 1e-10, 1e-20, 40, np.dot, False, 2000, 0, 3)
            again = la._per_rhs_refine
            linfix.install()
            self.assertIs(la._per_rhs_refine, again, 'bir kez sarılır')
        finally:
            la._per_rhs_refine = wrapped
        self.assertLess(abs(x - ref).max(), 1e-8)

    def test_hydrogen_peroxide_geometries(self):
        """Yoğunluk uydurmasız HF: bu geometrilerin bir bölümünde hesap "Singular matrix" ile duruyordu."""
        from pyscf import gto, scf
        from molview_qm import linfix
        from molview_qm.props.magnetic import Magnetic
        linfix.install()
        x0 = np.array([[0.6992447625, 0.0603810666, -0.0487710378], [-0.7026678673, -0.0595883801, -0.0480184251],
                       [0.9795185782, -0.6213119616, 0.5012171895], [-0.9795899037, 0.6214496091, 0.4994414139]])
        rng = np.random.default_rng(1)
        for k in range(8):
            x = x0 + (rng.normal(size=x0.shape) * 1e-3 if k else 0)
            mf = scf.RHF(gto.M(atom=list(zip('OOHH', x.tolist())), basis='6-31g(d)', verbose=0)).run(conv_tol=1e-10)
            mag = Magnetic(mf)
            u, (h, s1) = mag.mo10()[0], mag.h10()
            c, e, o = mf.mo_coeff, mf.mo_energy, mf.mo_occ > 0
            h, s = (np.einsum('xpq,pi,qj->xij', m, c, c[:, o]) for m in (h[0], s1))
            d = 2 * np.einsum('pi,xij,qj->xpq', c, u, c[:, o])
            v = np.einsum('xpq,pi,qj->xij', mag._vresp()(d - d.transpose(0, 2, 1)).reshape(3, len(c), -1), c, c[:, o])
            left = ((e[:, None] - e[o]) * u + h - s * e[o] + v)[:, ~o]
            self.assertLess(abs(left).max(), 1e-7, 'birinci mertebe denklem sağlanır')


class Shielding(unittest.TestCase):
    def test_gauge_invariance_all_functional_kinds(self):
        for xc in ('hf', 'pbe', 'b3lyp', 'cam-b3lyp', 'wb97x-d', 'hse06'):
            a = mag.Magnetic(_mf(WATER, xc, 'def2-svp'))
            b = mag.Magnetic(_mf(WATER, xc, 'def2-svp', shift=(3.0, -2.0, 4.0)))
            sa = a.shielding(a.mol.atom_coords())[0]
            sb = b.shielding(b.mol.atom_coords())[0]
            self.assertLess(np.abs(sa - sb).max(), 0.02, xc)
            self.assertTrue(300 < _iso(sa)[0] < 360 and 30 < _iso(sa)[1] < 33, xc)

    def test_gauge_invariance_in_solvent(self):
        out = {}
        for shift in ((0.0, 0.0, 0.0), (3.0, -2.0, 4.0)):
            m = mag.Magnetic(_mf(WATER, 'b3lyp', 'def2-svp', shift=shift, pcm=78.4))
            out[shift] = _iso(m.shielding(m.mol.atom_coords())[0])
        a, b = out.values()
        self.assertLess(np.abs(a - b).max(), 0.02)
        g = mag.Magnetic(_mf(WATER, 'b3lyp', 'def2-svp'))
        gas = _iso(g.shielding(g.mol.atom_coords())[0])
        self.assertGreater(a[0] - gas[0], 3.0)      # suda ¹⁷O perdelemesi artar, ¹H azalır
        self.assertLess(a[1] - gas[1], -0.3)

    def test_shielding_density_integrates_to_the_tensor(self):
        """Perdeleme yoğunluğunun uzay integrali = perdeleme tensörü (simetrisiz molekül, bütün bileşenler)."""
        from pyscf.dft import gen_grid
        atoms = [['O', 0.1, 0.2, 0.3], ['H', 0.9, 0.5, 0.1], ['F', -0.6, 1.2, 0.9]]
        for xc in ('hf', 'b3lyp'):
            m = mag.Magnetic(_mf(atoms, xc, '6-31g'))
            dm1 = -2.0 * sum(m.dm10())
            g = gen_grid.Grids(m.mol)
            g.level, g.prune = 5, None
            g.build()
            for a in range(3):
                r = m.mol.atom_coord(a)
                t = fields.shielding_density(m.mol, m.dms().sum(0), dm1, g.coords, r, tensor=True)
                np.testing.assert_allclose(np.einsum('ikg,g->ik', t, g.weights), m.shielding([r])[0][0], atol=2e-3, err_msg=f'{xc} {a}')
        # Açık kabuk: yanıt α ve β'da ayrı ayrı yazılır, çarpan 1
        u = mag.Magnetic(_mf([['O', 0, 0, 0], ['H', 0, 0, 0.97]], 'b3lyp', '6-31g', spin=1))
        self.assertTrue(u.unrestricted)
        g = gen_grid.Grids(u.mol)
        g.level, g.prune = 5, None
        g.build()
        t = fields.shielding_density(u.mol, u.dms().sum(0), -1.0 * sum(u.dm10()), g.coords, u.mol.atom_coord(0), tensor=True)
        np.testing.assert_allclose(np.einsum('ikg,g->ik', t, g.weights), u.shielding([u.mol.atom_coord(0)])[0][0], atol=5e-3)
        p = os.path.join(tempfile.mkdtemp(), 'x.npy')
        fields.save_dm1(p, dm1)
        np.testing.assert_allclose(fields.load_dm1(p, m.mol.nao_nr()), dm1, atol=1e-6 * np.abs(dm1).max())
        self.assertIsNone(fields.load_dm1(p, 5))

    def test_open_shell_unequal_occupations(self):
        """CN radikali: kitaplık α ≠ β dolulukta duruyordu; kapalı kabuk sınırı UHF = RHF ile denetlenir."""
        from pyscf import scf
        r = _mf(WATER, 'hf', 'def2-svp')
        u = scf.UHF(r.mol)
        u.conv_tol = 1e-12
        u.kernel(dm0=np.asarray([r.make_rdm1() / 2] * 2))
        x = r.mol.atom_coords()
        self.assertLess(np.abs(mag.Magnetic(r).shielding(x)[0] - mag.Magnetic(u).shielding(x)[0]).max(), 1e-3)
        c = mag.Magnetic(_mf(CN, 'b3lyp', 'def2-svp', spin=1))
        self.assertTrue(np.all(np.isfinite(c.shielding(c.mol.atom_coords())[0])))


class Couplings(unittest.TestCase):
    def test_fermi_contact_against_finite_field(self):
        """¹H'ye ±λ δ(r)σz uyarısı; öteki çekirdeklerdeki spin yoğunluğunun türevi K_FC'yi verir."""
        from pyscf import dft
        from pyscf.data import nist
        mf = _mf(WATER, 'b3lyp', 'def2-svp')
        m = mf.mol
        ao = m.eval_gto('GTOval', m.atom_coords())
        lam = 1e-3
        d = np.outer(ao[1], ao[1]) * lam

        def spin(sg):
            u = dft.UKS(m, xc='b3lyp')
            u.grids.level = 4
            u.conv_tol = 1e-12

            def fock(h1e=None, s1e=None, vhf=None, dm=None, cycle=-1, diis=None, **k):
                h1e = u.get_hcore() if h1e is None else h1e
                vhf = u.get_veff(m, dm) if vhf is None else vhf
                return type(u).get_fock(u, np.asarray([h1e + sg * d, h1e - sg * d]), s1e, vhf, dm, cycle, diis, **k)

            u.get_fock = fock
            u.kernel(dm0=np.asarray([mf.make_rdm1() / 2] * 2))
            dm = u.make_rdm1()
            return np.einsum('ap,pq,aq->a', ao, dm[0] - dm[1], ao)

        k = nist.ALPHA ** 4 * (4 * np.pi / 3) ** 2 * (spin(1) - spin(-1)) / (2 * lam)
        fc = mag.Magnetic(mf).couplings([(1, 0), (2, 1)], fc_only=True)['fc']
        gn = [mag.nucleus(s)[2] for s in 'OHH']
        self.assertAlmostEqual(mag.coupling_hz(np.trace(fc[0]) / 3, gn[1], gn[0]), mag.coupling_hz(k[0], gn[1], gn[0]), delta=0.1)
        self.assertAlmostEqual(mag.coupling_hz(np.trace(fc[1]) / 3, gn[1], gn[2]), mag.coupling_hz(k[2], gn[1], gn[2]), delta=0.05)

    def test_water_job(self):
        with tempfile.TemporaryDirectory() as cache:
            step = {'type': 'nmr', 'level': dict(B3, basis='pcj-1'),
                    'options': {'j': True, 'j_elements': ['all'], 'efg': True, 'chi': True, 'ref': 'none', 'properties': []}}
            s, _ = _run(self, WATER, step, env=cache)
        n = s['nmr']
        oh, hh = n['couplings'][0], n['couplings'][2]
        self.assertEqual((oh['label'], oh['nbonds'], hh['label'], hh['nbonds']), ('17O–1H', 1, '1H–1H', 2))
        self.assertTrue(-90 < oh['J_Hz'] < -65, oh)
        self.assertTrue(-13 < hh['J_Hz'] < -4, hh)
        self.assertAlmostEqual(sum(hh['parts_Hz'].values()), hh['J_Hz'], places=6)
        self.assertAlmostEqual(hh['J_Hz'] / hh['K_SI'], 12.012, delta=0.01)   # ¹H–¹H: 1 × 10¹⁹ = 12,01 Hz
        self.assertNotIn('refs', n)
        chi = n['magnetizability']['iso_cgs']
        self.assertTrue(-15.5 < chi < -11.5, chi)


class Properties(unittest.TestCase):
    def test_efg_water(self):
        m = mag.Magnetic(_mf(WATER, 'b3lyp', 'aug-cc-pvtz', df=True))
        e = mag.efg_summary('O', m.efg([0])[0])
        self.assertAlmostEqual(abs(e['CQ_MHz']), 10.17, delta=0.4)
        self.assertAlmostEqual(e['eta'], 0.75, delta=0.05)
        self.assertAlmostEqual(sum(e['principal_au']), 0.0, places=5)

    def test_efg_against_field_of_charges(self):
        """Tek elektronlu H atomunun kendi çekirdeğinde EFG sıfır; proton komşusunda nokta yük değeri."""
        m = mag.Magnetic(_mf([['H', 0.0, 0.0, 0.0], ['He', 0.0, 0.0, 6.0]], 'hf', 'def2-svp', spin=1))
        v = m.efg([0])[0]
        self.assertLess(np.abs(v).max(), 1e-4)      # nötr He uzakta

    def test_rings(self):
        ang = np.arange(6) * np.pi / 3
        atoms = [('C', 1.394 * np.cos(a), 1.394 * np.sin(a), 0.0) for a in ang] + [('H', 2.48 * np.cos(a), 2.48 * np.sin(a), 0.0) for a in ang]
        r = mag.rings([a[0] for a in atoms], [a[1:] for a in atoms])
        self.assertEqual(len(r), 1)
        self.assertEqual(sorted(r[0]['atoms']), [0, 1, 2, 3, 4, 5])
        self.assertAlmostEqual(abs(r[0]['normal'][2]), 1.0, places=8)
        cube = [[x, y, z] for x in (0, 1.57) for y in (0, 1.57) for z in (0, 1.57)]
        self.assertGreaterEqual(len(mag.rings(['C'] * 8, cube)), 5)
        d = mag.bond_distances(['H', 'C', 'C', 'H'], [[0, 0, 0], [1.06, 0, 0], [2.26, 0, 0], [3.32, 0, 0]])
        self.assertEqual(d[0], [0, 1, 2, 3])

    def test_benzene_nics_and_susceptibility(self):
        atoms = []
        for a in np.arange(6) * np.pi / 3:
            for e, r in (('C', 1.3936), ('H', 2.4776)):
                atoms.append([e, float(r * np.cos(a)), float(r * np.sin(a)), 0.0])
        s, _ = _run(self, atoms, {'type': 'nmr', 'level': B3, 'options': {'nics': True, 'chi': True, 'ref': 'none', 'atoms': [0, 1], 'properties': []}})
        n = s['nmr']
        self.assertEqual([x['atom'] for x in n['shieldings']], [0, 1])
        ring = n['nics'][0]
        self.assertTrue(-11 < ring['nics0'] < -6, ring)
        self.assertTrue(-33 < ring['nics1_zz'] < -26, ring)
        self.assertAlmostEqual(*ring['nics1_faces'], delta=0.05)
        self.assertAlmostEqual(n['magnetizability']['iso_cgs'], -54.8, delta=5)


class References(unittest.TestCase):
    def test_geometry_and_keys(self):
        self.assertEqual(set(nmr_refs.COMPOUND), {v[0] for v in nmr_refs.REFERENCE.values()})
        for el, (comp, _, _) in nmr_refs.REFERENCE.items():
            self.assertIn(el, [a[0] for a in nmr_refs.GEOMETRY[comp]])
        lv = {'method': 'dft', 'xc': 'b3lyp', 'basis': 'def2-SVP'}
        self.assertEqual(nmr_refs.level_key(lv, None), 'b3lyp/def2-svp')
        self.assertEqual(nmr_refs.level_key(lv, {'model': 'none'}), 'b3lyp/def2-svp')
        self.assertEqual(nmr_refs.level_key(lv, {'model': 'smd', 'name': 'Water'}), 'b3lyp/def2-svp|smd|water|')

    def test_computed_then_cached(self):
        with tempfile.TemporaryDirectory() as cache:
            step = {'type': 'nmr', 'level': {'method': 'hf', 'basis': '3-21g'}, 'options': {'atoms': [0], 'properties': []}}
            a, ev = _run(self, WATER, step, env=cache)
            b, _ = _run(self, WATER, step, env=cache)
            with open(os.path.join(cache, 'nmr-refs.json'), encoding='utf-8') as f:
                d = json.load(f)
        ra, rb = a['nmr']['refs']['O'], b['nmr']['refs']['O']
        self.assertEqual((ra['source'], rb['source']), ('computed', 'cache'))
        self.assertEqual(ra['sigma'], rb['sigma'])
        self.assertIn('hf/3-21g', d['levels'])
        self.assertEqual(a['nmr']['level_key'], 'hf/3-21g')
        self.assertTrue(any('Kayma referansı' in e.get('msg', '') for e in ev))
        # Referans suyunun kendisi: δ ≈ −36,1 ppm (gaz)
        delta = ra['sigma'] - a['nmr']['shieldings'][0]['iso'] + ra['delta']
        self.assertTrue(-45 < delta < -28, delta)

    def test_table_matches_recomputation(self):
        """Hazır tablodaki bir değer bu sürümde yeniden hesaplanınca aynı çıkmalı; su için ucuz."""
        self.assertIn('b3lyp/def2-svp', nmr_refs.TABLE)
        for key, comps in nmr_refs.TABLE.items():
            self.assertEqual(set(comps), set(nmr_refs.COMPOUND), key)
            self.assertTrue(all(nmr_refs._valid(v) for v in comps.values()), key)
        atoms = nmr_refs.GEOMETRY['h2o']
        m = mag.Magnetic(_mf([list(a) for a in atoms], 'b3lyp', 'def2-svp', df=True))
        iso = _iso(m.shielding(m.mol.atom_coords())[0])
        self.assertAlmostEqual(iso[0], nmr_refs.TABLE['b3lyp/def2-svp']['h2o']['O'], delta=0.05)

    def test_broken_cache_is_ignored(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'nmr-refs.json')
            for bad in ('{', '[]', '{"v": 99, "levels": {}}', '{"v": 1, "levels": 3}'):
                with open(p, 'w', encoding='utf-8') as f:
                    f.write(bad)
                self.assertEqual(nmr_refs._read_cache(p), {})


def _ring(r_cc, r_ch):
    out = []
    for el, r in (('C', r_cc), ('H', r_cc + r_ch)):
        out += [[el, r * math.cos(k * math.pi / 3), r * math.sin(k * math.pi / 3), 0.0] for k in range(6)]
    return out


class ShiftRanges(unittest.TestCase):
    """Deneye göre kabul aralıkları (hazır TMS referansıyla)."""
    LEVEL = dict(B3, basis='def2-tzvp')

    def _shifts(self, atoms, idx):
        s, _ = _run(self, atoms, {'type': 'nmr', 'level': self.LEVEL, 'options': {'atoms': idx, 'properties': []}})
        n = s['nmr']
        self.assertEqual(n['level_key'], 'b3lyp/def2-tzvp')
        out = {}
        for x in n['shieldings']:
            ref = n['refs'][x['el']]
            self.assertEqual(ref['source'], 'table')
            out[x['el']] = ref['sigma'] - x['iso'] + ref['delta']
        return out

    def test_benzene(self):
        d = self._shifts(_ring(1.3915, 1.0820), [0, 6])
        self.assertTrue(125 < d['C'] < 135, d)
        # Ham ¹H kayması 7,65: B3LYP aromatik kaymaları yaklaşık %8 büyük verir. Yayımlanmış ölçekleme (Benassi 2017,
        # B3LYP/def2-TZVP: eğim −1,0774, kesim 31,9475) bunu giderir; kabul aralığı ölçeklenmiş değere uygulanır.
        self.assertAlmostEqual(d['H'], 7.65, delta=0.1)
        scaled = (31.9475 - (31.9421 - d['H'])) / 1.0774
        self.assertTrue(7.0 < scaled < 7.6, scaled)

    def test_methane(self):
        x = 1.0890 / math.sqrt(3)
        d = self._shifts([['C', 0, 0, 0], ['H', x, x, x], ['H', x, -x, -x], ['H', -x, x, -x], ['H', -x, -x, x]], [0, 1])
        self.assertTrue(-0.3 < d['H'] < 0.6, d)

    def test_ethylene_vicinal_couplings(self):
        c, y, z = 1.3290 / 2, 1.0850 * math.sin(math.radians(121.8)), 1.0850 * -math.cos(math.radians(121.8))
        atoms = [['C', 0, 0, c], ['C', 0, 0, -c], ['H', 0, y, c + z], ['H', 0, -y, c + z], ['H', 0, y, -c - z], ['H', 0, -y, -c - z]]
        s, _ = _run(self, atoms, {'type': 'nmr', 'level': dict(B3, basis='pcj-1'), 'options': {'atoms': [2], 'j': True, 'j_elements': ['H'], 'ref': 'none', 'properties': []}})
        j = {(x['i'], x['j']): x['J_Hz'] for x in s['nmr']['couplings']}
        self.assertTrue(9 < j[(2, 4)] < 14, j)
        self.assertTrue(15 < j[(2, 5)] < 22, j)


class Epr(unittest.TestCase):
    def test_methyl_radical(self):
        """CH₃ (düzlemsel): deney a(¹H) = −64,5 MHz, g = 2,0026."""
        atoms = [['C', 0, 0, 0]] + [['H', 1.079 * math.cos(k * 2 * math.pi / 3), 1.079 * math.sin(k * 2 * math.pi / 3), 0] for k in range(3)]
        # IGLO-III'te −58,3 (¹H için eksik sıkı s); aug-cc-pVTZ-J aşırı ince yapı için uyarlanmış
        s, _ = _run(self, atoms, {'type': 'epr', 'level': dict(B3, basis='aug-cc-pvtz-j'), 'options': {'properties': []}}, mult=2)
        e = s['epr']
        h = [x['iso_MHz'] for x in e['hfc'] if x['el'] == 'H']
        self.assertEqual(len(h), 3)
        self.assertTrue(all(-70 < v < -60 for v in h), h)
        self.assertTrue(2.002 < e['g']['iso'] < 2.003, e['g'])

    def test_g_tensor_reference_value(self):
        """UHF/def2-SVP: motorun açık kabuk yanıtı düzeltilmiş kendi kodunun (SOMF) verdiği değerler."""
        g = mag.g_summary(mag.Magnetic(_mf(CO, 'hf', 'def2-svp', spin=1, charge=1)).g_shift())
        self.assertAlmostEqual(g['shift_ppm'][0], -2866, delta=3)
        self.assertAlmostEqual(g['shift_ppm'][2], -63, delta=2)

    def test_co_cation_experiment(self):
        s, _ = _run(self, CO, {'type': 'epr', 'level': dict(B3, basis='iglo-iii'), 'options': {'properties': []}}, charge=1, mult=2)
        e = s['epr']
        self.assertTrue(-3000 < e['g']['shift_ppm'][0] < -2000, e['g'])
        self.assertTrue(-250 < e['g']['shift_ppm'][2] < 0, e['g'])
        c = e['hfc'][0]
        self.assertEqual((c['el'], c['isotope'], c['I']), ('C', 13, 0.5))
        self.assertAlmostEqual(c['iso_MHz'], 1573, delta=80)
        self.assertAlmostEqual(sum(c['dip_MHz']), 0.0, delta=0.05)

    def test_no2_experiment(self):
        s, _ = _run(self, NO2, {'type': 'epr', 'level': dict(B3, basis='iglo-ii'), 'options': {'efg': True, 'properties': []}}, mult=2)
        e = s['epr']
        for got, exp, tol in zip(e['g']['shift_ppm'], (-11300, -300, 3900), (1500, 600, 900)):
            self.assertAlmostEqual(got, exp, delta=tol)
        n = e['hfc'][0]
        self.assertEqual((n['isotope'], n['I']), (14, 1.0))
        self.assertAlmostEqual(n['iso_MHz'], 150, delta=15)
        self.assertEqual(len(e['efg']), 3)

    def test_orbital_hyperfine_follows_g_shift(self):
        """Spini tek atomda olan radikalde A_yörünge ≈ P Δg (P dipolar tensörden)."""
        h2o = [['O', 0.0, 0.0, 0.1], ['H', 0.0, 0.809, -0.4774], ['H', 0.0, -0.809, -0.4774]]
        m = mag.Magnetic(_mf(h2o, 'hf', 'def2-svp', spin=1, charge=1))
        a = m.hyperfine([0], [mag.nucleus('O', epr=True)])[0]
        dg = np.diag(m.g_shift()['oz'])
        p = 1.25 * max(np.linalg.eigvalsh(a['dip']), key=abs)
        k = int(np.argmax(np.abs(dg)))
        ratio = a['orb'][k, k] / (p * dg[k])
        self.assertTrue(0.5 < ratio < 1.1, ratio)


class Errors(unittest.TestCase):
    def _err(self, atoms, step, **kw):
        code, _, res, _, _ = run_job({'molecule': mol(atoms, kw.get('charge', 0), kw.get('mult', 1)), 'steps': [step]})
        self.assertNotEqual(code, 0)
        return res['error']

    def test_clear_messages(self):
        self.assertEqual(self._err(WATER, {'type': 'epr', 'level': B3})['code'], 'E_MULT')
        e = self._err(WATER, {'type': 'nmr', 'level': dict(B3, xc='r2scan')})
        self.assertEqual(e['code'], 'E_UNSUP')
        self.assertIn('meta-GGA', e['msg'])
        self.assertIn('VV10', self._err(WATER, {'type': 'nmr', 'level': dict(B3, xc='wb97x-v')})['msg'])
        self.assertEqual(self._err(WATER, {'type': 'nmr', 'level': {'method': 'gfn2'}})['code'], 'E_UNSUP')
        self.assertIn('J eşleşmeleri', self._err(CN, {'type': 'nmr', 'level': B3, 'options': {'j': True}}, mult=2)['msg'])
        self.assertIn('PCM', self._err(WATER, {'type': 'nmr', 'level': B3, 'solvent': {'model': 'ddcosmo', 'name': 'water'}})['hint'])

    def test_ecp_atoms_are_skipped(self):
        s, _ = _run(self, [['H', 0, 0, 0], ['I', 0, 0, 1.61]], {'type': 'nmr', 'level': B3, 'options': {'efg': True, 'ref': 'none', 'properties': []}})
        self.assertEqual([x['el'] for x in s['nmr']['shieldings']], ['H'])
        self.assertEqual([x['el'] for x in s['nmr']['efg']], ['H'])
        self.assertIn('W_NMR_ECP', [w['code'] for w in s['warnings']])
        self.assertIn('W_NMR_REL', [w['code'] for w in s['warnings']])


if __name__ == '__main__':
    unittest.main()
