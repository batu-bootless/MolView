"""F11 sürücü testleri, ikinci dosya: iyonlaşma/elektron ilgisi, BSSE, CBS bileşik enerji ve kırık simetri.

    <paket python> -m unittest discover -s engines/tests -p 'test_f11*.py' -v
"""
import math
import unittest

import numpy as np

from helpers import mol
from test_f11_corr import KCAL, direct, go, step

EV = 27.211386245988
WATER_OPT = [['O', 0.0, 0.0, 0.1173], ['H', 0.0, 0.7572, -0.4692], ['H', 0.0, -0.7572, -0.4692]]
# Su dimeri (Cs), S22 kümesinin geometrisi (Jurecka ve ark., PCCP 8, 1985 (2006)); CCSD(T)/CBS etkileşim enerjisi −5,02 kcal/mol
DIMER = [['O', -1.551007, -0.114520, 0.0], ['H', -1.934259, 0.762503, 0.0], ['H', -0.599677, 0.040712, 0.0],
         ['O', 1.350625, 0.111469, 0.0], ['H', 1.680398, -0.373741, -0.758561], ['H', 1.680398, -0.373741, 0.758561]]


class Ionization(unittest.TestCase):
    def test_water(self):
        """H₂O dikey IP'leri (deney 12,6 / 14,8 / 18,6 eV): sıralı, doğrudan hesapla aynı, tek delik ağırlığı > 0,9."""
        from pyscf import cc, scf
        r, _, _ = go(self, mol(), step('ipea', 'ccsd', 'cc-pvdz', {'nip': 3, 'nea': 1}))
        d = r['steps'][0]['ipea']
        c = cc.CCSD(scf.RHF(direct(WATER_OPT, 'cc-pvdz')).run(conv_tol=1e-11), frozen=1).set(verbose=0, conv_tol=1e-9, conv_tol_normt=1e-7).run()
        ip = [x * EV for x in c.ipccsd(nroots=3)[0]]
        self.assertTrue(np.allclose([q['E_eV'] for q in d['ip']], ip, atol=2e-4), (d['ip'], ip))
        self.assertAlmostEqual(d['ea'][0]['E_eV'], -float(c.eaccsd(nroots=1)[0]) * EV, delta=2e-4)
        self.assertTrue(all(0.9 < q['weight'] <= 1 for q in d['ip']), d['ip'])
        self.assertEqual([q['orbitals'][0]['mo'] for q in d['ip']], [5, 4, 3])
        self.assertEqual(d['ea'][0]['orbitals'][0]['mo'], 6)
        # Koopmans yüksek, ΔSCF düşük tahmin verir
        self.assertGreater(d['ip'][0]['orbitals'][0]['koopmans_eV'], d['ip'][0]['E_eV'])
        self.assertTrue(10 < d['delta']['ip']['E_eV'] < d['ip'][0]['E_eV'] + 0.5, d['delta'])
        self.assertEqual(d['delta']['ip']['mult'], 2)

    def test_augmented_first_ip_and_radical(self):
        """H₂O EOM-IP-CCSD/aug-cc-pVDZ birinci IP deneye (12,62 eV) 0,3 eV yakın; OH radikalinde de çalışır."""
        r, _, _ = go(self, mol(), step('ipea', 'ccsd', 'aug-cc-pvdz', {'nip': 1, 'nea': 0, 'delta': False}))
        self.assertAlmostEqual(r['steps'][0]['ipea']['ip'][0]['E_eV'], 12.62, delta=0.3)
        r, _, _ = go(self, mol([['O', 0, 0, 0], ['H', 0, 0, 0.97]], mult=2), step('ipea', 'ccsd', 'cc-pvdz', {'nip': 2, 'nea': 1}))
        d = r['steps'][0]['ipea']
        self.assertTrue(12 < d['ip'][0]['E_eV'] < 13.5, d)      # deney 13,0 eV (³Σ⁻)
        self.assertEqual(d['ip'][0]['orbitals'][0]['spin'], 'β')
        self.assertEqual(d['delta']['ip']['mult'], 3)

    def test_messages(self):
        for st, pat in ((step('ipea', 'mp2', 'cc-pvdz'), 'CCSD düzeyinde'), (step('ipea', 'ccsd', 'cc-pvdz', {'nip': 0, 'nea': 0}), 'En az bir'),
                        (step('ipea', 'ccsd', 'cc-pvdz', {'nip': 99}), '0–30')):
            r, _, _ = go(self, mol(), st, ok=False)
            self.assertRegex(r['error']['msg'], pat)


class Counterpoise(unittest.TestCase):
    def test_water_dimer(self):
        """Su dimeri MP2/aug-cc-pVTZ: CP etkileşim enerjisi −4,3 … −5,4 kcal/mol; BSSE pozitif; parçalar kendiliğinden bulunur."""
        r, _, _ = go(self, mol(DIMER), step('bsse', 'ri-mp2', 'aug-cc-pvtz', df=True))
        b = r['steps'][0]['bsse']
        self.assertTrue(-5.4 < b['dE_cp_kcal'] < -4.3, b)
        self.assertTrue(0.1 < b['bsse_kcal'] < 1.0, b['bsse_kcal'])
        self.assertAlmostEqual(b['dE_cp_kcal'] - b['dE_raw_kcal'], b['bsse_kcal'], delta=1e-9)
        self.assertEqual([f['atoms'] for f in b['fragments']], [[1, 2, 3], [4, 5, 6]])
        self.assertAlmostEqual(sum(f['bsse_kcal'] for f in b['fragments']), b['bsse_kcal'], delta=1e-9)

    def test_direct_and_dispersion(self):
        """Hayalet atomlu parça enerjisi doğrudan hesapla aynı; dispersiyon yalnız gerçek atomlardan; büyük BSSE küçük sette."""
        from pyscf import gto, scf
        r, _, _ = go(self, mol(DIMER), step('bsse', 'hf', '6-31g'))
        b = r['steps'][0]['bsse']
        g = gto.M(atom=[[('GHOST-' if i > 2 else '') + a[0], tuple(a[1:])] for i, a in enumerate(DIMER)], basis='6-31g', verbose=0)
        self.assertAlmostEqual(b['fragments'][0]['E_full_Eh'], scf.RHF(g).run(conv_tol=1e-11).e_tot, delta=1e-7)
        self.assertGreater(b['bsse_kcal'], 0.5)
        r, _, _ = go(self, mol(DIMER), step('bsse', 'dft', 'def2-svp', xc='pbe', disp='d3bj'), step('bsse', 'dft', 'def2-svp', xc='pbe'))
        a, c = (s['bsse'] for s in r['steps'])
        d = a['dE_cp_kcal'] - c['dE_cp_kcal']
        self.assertTrue(-1.5 < d < -0.1, d)
        self.assertAlmostEqual(a['bsse_kcal'], c['bsse_kcal'], delta=1e-3)

    def test_ions_relax_and_errors(self):
        """Na⁺…H₂O: yüklü parça, gevşeme enerjisi ≥ 0, bağlanma ≈ −24 kcal/mol (deney ΔH ≈ −24); tanım hataları."""
        a = [['O', 0, 0, 0], ['H', 0, 0.76, 0.59], ['H', 0, -0.76, 0.59], ['Na', 0, 0, -2.25]]
        fr = [{'atoms': [1, 2, 3], 'charge': 0, 'mult': 1}, {'atoms': [4], 'charge': 1, 'mult': 1}]
        r, _, _ = go(self, mol(a, charge=1), step('bsse', 'hf', 'def2-tzvp', {'fragments': fr, 'relax': True}))
        b = r['steps'][0]['bsse']
        self.assertGreaterEqual(b['deformation_kcal'], -1e-6)
        self.assertTrue(-28 < b['binding_cp_kcal'] < -20, b)
        self.assertAlmostEqual(b['binding_cp_kcal'], b['dE_cp_kcal'] + b['deformation_kcal'], delta=1e-9)
        for o, pat in ((fr[:1], 'En az iki'), ([fr[0], {'atoms': [4], 'charge': 0, 'mult': 2}], 'yüklerinin toplamı'),
                       ([{'atoms': [1, 2]}, {'atoms': [2, 3, 4]}], 'birden çok parçada'), ([{'atoms': [1, 2]}, {'atoms': [3]}], 'hiçbir parçada')):
            r, _, _ = go(self, mol(a, charge=1), step('bsse', 'hf', '6-31g', {'fragments': o}), ok=False)
            self.assertRegex(r['error']['msg'], pat)
        r, _, _ = go(self, mol(), step('bsse', 'hf', '6-31g'), ok=False)
        self.assertRegex(r['error']['msg'], 'tek parça')

    def test_corrected_optimisation(self):
        """CP düzeltilmiş yüzeyde O···O uzaklığı düzeltilmemiş iyileştirmedekinden uzun (HF/6-31G)."""
        r, _, _ = go(self, mol(DIMER), step('bsse', 'hf', '6-31g', {'optimize': True, 'convergence': 'loose'}), step('opt', 'hf', '6-31g', {'convergence': 'loose'}))
        d = []
        for s in r['steps']:
            x = np.array([a[1:] for a in s['atoms']])
            d.append(float(np.linalg.norm(x[0] - x[3])))
        self.assertGreater(d[0], d[1] + 0.005, d)
        self.assertTrue(r['steps'][0]['converged'] and r['steps'][0]['trajectory'])


class Composite(unittest.TestCase):
    def test_formulas(self):
        """Ekstrapolasyon formülleri el hesabıyla: üretilen değerlerden sınır geri bulunur; atom tablosu bütün."""
        from molview_qm.props import cbs
        e = [-76.0 + 0.5 * math.exp(-1.63 * x) for x in (3, 4)]
        self.assertAlmostEqual(cbs.hf_cbs(*e, 3, 4), -76.0, delta=1e-12)
        c = [-0.3 + 0.27 / x ** 3 for x in (2, 3)]
        self.assertAlmostEqual(cbs.corr_cbs(*c, 2, 3), -0.3, delta=1e-12)
        self.assertAlmostEqual(cbs.corr_cbs(-0.2, -0.25, 3, 4), (64 * -0.25 - 27 * -0.2) / 37, delta=1e-14)
        self.assertEqual(len(cbs.ATOMS), 18)
        # H₂: D0 = 103,27 kcal/mol (deney) ve H298−H0 = 2,02 → ΔfH° = 0
        eh = -0.5
        f = cbs.formation(['H', 'H'], {'H': eh}, 2 * eh - 103.26 / KCAL, 2.02)
        self.assertAlmostEqual(f['dHf0_kcal'], 0.0, delta=0.02)
        self.assertAlmostEqual(f['dHf298_kcal'], 0.0, delta=0.02)

    def test_water(self):
        """H₂O ΔfH°(298 K): deney −57,80 kcal/mol; CCSD(T)/CBS(T,Q) ±1 kcal/mol, küçük tarif ±2,5 kcal/mol."""
        r, _, _ = go(self, mol(), step('composite', 'dft', 'def2-tzvp', {'scheme': 'tq', 'zpe_scale': 0.985}, xc='b3lyp', disp='d3bj'),
                     step('composite', 'dft', 'def2-tzvp', {'scheme': 'dt', 'optimize': False, 'zpe_scale': 0.985}, xc='b3lyp', disp='d3bj'))
        a, b = r['steps']
        self.assertAlmostEqual(a['composite']['dHf298_kcal'], -57.80, delta=1.0)
        self.assertAlmostEqual(b['composite']['dHf298_kcal'], -57.80, delta=2.5)
        c = a['composite']
        self.assertTrue(-76.40 < c['E_Eh'] < -76.35, c['E_Eh'])     # donmuş çekirdek CBS sınırı ≈ −76,376 Eh
        self.assertAlmostEqual(a['thermo']['E0'], c['E_Eh'], delta=1e-10)
        self.assertAlmostEqual(a['thermo']['H'], c['H_Eh'], delta=1e-10)
        self.assertAlmostEqual(a['energy']['total_Eh'], c['E_Eh'], delta=1e-12)
        self.assertEqual([s['basis'] for s in c['molecule']['steps']], ['cc-pVTZ', 'cc-pVQZ'])
        self.assertIn('CCSD(T)/CBS(T,Q)', a['method_label'])
        self.assertEqual(len(a['freqs_cm']), 3)

    def test_second_row_and_mp2_scheme(self):
        """HCl: sıkı d'li setler seçilir; MP2 tarifi de deneye (−22,06 kcal/mol) 2 kcal/mol içinde."""
        r, _, _ = go(self, mol([['H', 0, 0, 1.28], ['Cl', 0, 0, 0]]), step('composite', 'dft', 'def2-tzvp', {'scheme': 'mp2-t', 'zpe_scale': 0.985}, xc='b3lyp', disp='d3bj'))
        c = r['steps'][0]['composite']
        self.assertAlmostEqual(c['dHf298_kcal'], -22.06, delta=2.0)
        self.assertEqual(c['molecule']['steps'][0]['basis'], 'cc-pV(T+d)Z')
        self.assertAlmostEqual(c['atoms']['Cl']['so_Eh'], -1.34e-3, delta=1e-9)


class BrokenSymmetry(unittest.TestCase):
    def test_h2(self):
        """Uzamış H₂ (2,2 Å): ⟨S²⟩ ≈ 1, spinler ±1'e yakın, J < 0; iki başlangıç aynı çözüme gider; J formülü elle."""
        a = mol([['H', 0, 0, 0], ['H', 0, 0, 2.6]])
        fr = [{'atoms': [1], 'charge': 0, 'mult': 2}, {'atoms': [2], 'charge': 0, 'mult': 2, 'flip': True}]
        r, _, _ = go(self, a, step('bs', 'dft', 'def2-svp', {'flip': [2]}, xc='b3lyp'), step('bs', 'dft', 'def2-svp', {'start': 'fragments', 'fragments': fr}, xc='b3lyp'))
        x, y = (s['bs'] for s in r['steps'])
        self.assertAlmostEqual(x['S2_BS'], 1.0, delta=0.12)
        self.assertAlmostEqual(x['S2_HS'], 2.0, delta=0.02)
        self.assertAlmostEqual(x['E_BS_Eh'], y['E_BS_Eh'], delta=1e-7)
        self.assertAlmostEqual(x['spins_BS'][0], -x['spins_BS'][1], delta=1e-3)
        self.assertGreater(x['spins_BS'][0], 0.8)
        j = -(x['E_HS_Eh'] - x['E_BS_Eh']) / (x['S2_HS'] - x['S2_BS'])
        self.assertLess(j, 0)
        self.assertAlmostEqual(x['J_cm'], j * 219474.6313632, delta=1e-3)
        # Ĥ = −2J S₁·S₂: tekli–üçlü aralığı 2J
        self.assertAlmostEqual(x['ladder'][1]['E_cm'], -2 * x['J_cm'], delta=1e-6)
        self.assertLess(x['E_LS_Eh'], x['E_BS_Eh'])

    def test_collapse_and_messages(self):
        """Denge uzaklığında H₂ kapalı kabuğa düşer ve bu bildirilir; geçersiz girdiler açıklanır."""
        a = mol([['H', 0, 0, 0], ['H', 0, 0, 0.75]])
        r, _, _ = go(self, a, step('bs', 'dft', 'def2-svp', {'flip': [2]}, xc='b3lyp'))
        s = r['steps'][0]
        self.assertTrue(s['bs']['collapsed'])
        self.assertIn('W_BS', [w['code'] for w in s['warnings']])
        for o, pat in (({}, 'ters çevrilecek'), ({'flip': [1, 2]}, 'ters çevrilecek'), ({'flip': [1], 'hs_mult': 2}, 'çift sayı')):
            r, _, _ = go(self, a, step('bs', 'dft', 'def2-svp', o, xc='b3lyp'), ok=False)
            self.assertRegex(r['error']['msg'], pat)


if __name__ == '__main__':
    unittest.main()
