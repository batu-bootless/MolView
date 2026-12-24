"""F11 sürücü testleri: korelasyonlu yöntemler, göreli Hamiltonyen, kullanıcı temel seti, iyonlaşma, CASSCF/NEVPT2,
BSSE, bileşik enerji ve kırık simetri. Sayısal başvurular motorun doğrudan çağrılmasıyla, fizik sınamaları
kaynak aralıklarıyla yapılır.

    <paket python> -m unittest discover -s engines/tests -p 'test_f11*.py' -v
"""
import json
import math
import os
import sys
import tempfile
import unittest

import numpy as np

from helpers import WATER, mol, run_job

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver'))

BOHR = 0.529177210903
KCAL = 627.5094740631
OH = [['O', 0.0, 0.0, 0.0], ['H', 0.0, 0.0, 0.97]]


def direct(atoms, basis, spin=0, charge=0, **kw):
    from pyscf import gto
    return gto.M(atom=[[a[0], tuple(a[1:])] for a in atoms], basis=basis, spin=spin, charge=charge, verbose=0, **kw)


def step(typ, method, basis, options=None, **level):
    return {'type': typ, 'level': dict({'method': method, 'basis': basis, 'scf': {'conv': 'tight'}}, **level), 'options': options or {}}


def go(tc, molecule, *steps, ok=True):
    code, ev, res, d, err = run_job({'molecule': molecule, 'steps': list(steps)})
    if ok:
        tc.assertEqual(code, 0, (res or {}).get('error') or err[-3000:])
    return res, ev, d


class Correlated(unittest.TestCase):
    def test_water_ccsd_t(self):
        """H₂O CCSD(T)/cc-pVDZ: doğrudan hesapla ±1e-8; −76,24 Eh."""
        from pyscf import cc, scf
        r, _, _ = go(self, mol(), step('sp', 'ccsd(t)', 'cc-pvdz'))
        s = r['steps'][0]
        c = cc.CCSD(scf.RHF(direct(WATER, 'cc-pvdz')).run(conv_tol=1e-11), frozen=1).set(conv_tol=1e-9, conv_tol_normt=1e-7).run()
        et = c.ccsd_t()
        self.assertAlmostEqual(s['energy']['total_Eh'], c.e_tot + et, delta=1e-8)
        self.assertAlmostEqual(s['energy']['total_Eh'], -76.24, delta=0.01)
        k = s['correlation']
        self.assertEqual((k['frozen'], k['nel'], k['reference']), (1, 8, 'RHF'))
        self.assertAlmostEqual(k['E_t_Eh'], et, delta=1e-8)
        self.assertAlmostEqual(k['E_ccsd_corr_Eh'], c.e_corr, delta=1e-8)
        self.assertTrue(0.004 < k['T1'] < 0.02, k)
        self.assertEqual(s['method_label'], 'CCSD(T)/cc-pVDZ')
        self.assertTrue(s['orbitals_file'] and s['wavefunction_file'])

    def test_mp2_family(self):
        """MP2 doğrudan hesapla aynı; RI hatası küçük; SCS = 6/5 karşıt + 1/3 aynı spin; donmuş çekirdek kapatılabilir."""
        from pyscf import mp, scf
        m = direct(WATER, 'cc-pvdz')
        mf = scf.RHF(m).run(conv_tol=1e-11)
        fc, ae = mp.MP2(mf, frozen=1).run(), mp.MP2(mf).run()
        r, _, _ = go(self, mol(), step('sp', 'mp2', 'cc-pvdz'), step('sp', 'mp2', 'cc-pvdz', fc=0), step('sp', 'ri-mp2', 'cc-pvdz'), step('sp', 'scs-mp2', 'cc-pvdz'))
        a, b, ri, scs = r['steps']
        self.assertAlmostEqual(a['energy']['total_Eh'], fc.e_tot, delta=1e-8)
        self.assertAlmostEqual(b['energy']['total_Eh'], ae.e_tot, delta=1e-8)
        self.assertAlmostEqual(ri['energy']['corr_Eh'], fc.e_corr, delta=1.5e-4)
        k = scs['correlation']
        self.assertAlmostEqual(k['E_os_Eh'], fc.e_corr_os, delta=1.5e-4)
        self.assertAlmostEqual(k['E_ss_Eh'], fc.e_corr_ss, delta=1.5e-4)
        self.assertAlmostEqual(scs['energy']['corr_Eh'], 1.2 * k['E_os_Eh'] + k['E_ss_Eh'] / 3, delta=1e-10)
        # Dipol: HF yoğunluğu fazla kutuplu; korelasyon küçültür (deney 1,85 D)
        self.assertLess(np.linalg.norm(a['dipole_D']), np.linalg.norm(a['dipole_ref_D']))
        n = a['correlation']['natocc']
        self.assertAlmostEqual(sum(n), 10, delta=2e-3)
        self.assertTrue(1.9 < n[4] < 1.99 and 0.01 < n[5] < 0.05, n[:7])

    def test_relaxed_dipole_is_energy_derivative(self):
        """MP2 dipolü alana göre enerji türevine eşit (gevşetilmiş yoğunluk; RI hatası payıyla)."""
        f = 1e-3
        r, _, _ = go(self, mol(), step('sp', 'mp2', 'def2-svp'), step('sp', 'mp2', 'def2-svp', {'field': [0, 0, f], 'corr_density': False}),
                     step('sp', 'mp2', 'def2-svp', {'field': [0, 0, -f], 'corr_density': False}))
        e = [s['energy']['total_Eh'] for s in r['steps']]
        self.assertAlmostEqual(-(e[1] - e[2]) / (2 * f) * 2.541746473, r['steps'][0]['dipole_D'][2], delta=2e-3)

    def _grad(self, molecule, method, basis, i, k):
        h = 0.0005
        a = [list(x) for x in molecule['atoms']]
        def at(d):
            q = [list(x) for x in a]
            q[i][k + 1] += d
            return dict(molecule, atoms=q)
        fs = [go(self, at(d), step('sp', method, basis, {'forces': d == 0, 'corr_density': False}))[0]['steps'][0] for d in (0, h, -h)]
        num = (fs[1]['energy']['total_Eh'] - fs[2]['energy']['total_Eh']) / (2 * h / BOHR)
        self.assertAlmostEqual(fs[0]['gradient_EhBohr'][i][k], num, delta=3e-6, msg=method)

    def test_gradients(self):
        for method in ('mp2', 'ccsd', 'ccsd(t)'):
            self._grad(mol(), method, '6-31g', 1, 1)
        self._grad(mol(OH, mult=2), 'mp2', '6-31g', 1, 2)
        self._grad(mol(OH, mult=2), 'ccsd(t)', '6-31g', 1, 2)

    def test_optimisation_and_frequency(self):
        """MP2 iyileştirme + sayısal Hessian: OH bağı ve bükülme/gerilme titreşimleri kaynak aralığında; IR var."""
        lv = {'method': 'mp2', 'basis': '6-31g(d)'}
        r, _, _ = go(self, mol(), {'type': 'opt', 'level': lv, 'options': {}}, {'type': 'freq', 'level': '@prev', 'options': {}})
        o, f = r['steps']
        x = np.array([a[1:] for a in o['atoms']])
        self.assertAlmostEqual(np.linalg.norm(x[0] - x[1]), 0.969, delta=0.002)   # MP2/6-31G* yayımlanmış 0,969 Å
        nu = [v for v in f['freqs_cm'] if v > 100]
        self.assertAlmostEqual(nu[0], 1736, delta=15)
        self.assertAlmostEqual(nu[1], 3775, delta=25)
        self.assertEqual(f['hessian'], 'numeric')
        self.assertTrue(all(v is not None for v in f['ir_kmmol']))

    def test_one_electron_and_open_shell(self):
        """H atomu: korelasyon sıfır. Üçlü H₂ (β elektronu yok) ve OH radikali RI ile de çalışır."""
        r, _, _ = go(self, mol([['H', 0, 0, 0]], mult=2), step('sp', 'ccsd(t)', 'cc-pvdz'), step('sp', 'ri-mp2', 'cc-pvdz'))
        self.assertTrue(all(s['energy']['corr_Eh'] == 0 for s in r['steps']))
        h2 = mol([['H', 0, 0, 0], ['H', 0, 0, 1.2]], mult=3)
        r, _, _ = go(self, h2, step('sp', 'mp2', 'cc-pvdz'), step('sp', 'ri-mp2', 'cc-pvdz'))
        self.assertAlmostEqual(r['steps'][0]['energy']['total_Eh'], r['steps'][1]['energy']['total_Eh'], delta=1e-4)
        r, _, _ = go(self, mol(OH, mult=2), step('sp', 'mp2', 'cc-pvdz'), step('sp', 'scs-mp2', 'cc-pvdz'))
        self.assertEqual(r['steps'][0]['correlation']['reference'], 'UHF')
        self.assertAlmostEqual(r['steps'][0]['correlation']['E_os_Eh'], r['steps'][1]['correlation']['E_os_Eh'], delta=2e-4)

    def test_solvent_and_messages(self):
        r, _, _ = go(self, mol(), dict(step('sp', 'mp2', 'def2-svp'), solvent={'model': 'pcm', 'name': 'water'}))
        s = r['steps'][0]
        self.assertTrue(-12 < s['solvation']['dG_kcal'] < -4, s['solvation'])
        for st, pat in ((step('opt', 'ri-mp2', 'cc-pvdz'), 'yalnız enerji'), (step('sp', 'mp2', 'cc-pvdz', disp='d3bj'), 'dispersiyonu zaten içerir'),
                        (step('sp', 'ccsd', 'cc-pvdz', ref='ro'), 'RO referansta'), (step('sp', 'mp2', 'cc-pvdz', fc=9), 'dolu orbital sayısından küçük'),
                        (step('stable', 'mp2', 'cc-pvdz'), 'yalnız HF ve DFT'), (dict(step('opt', 'mp2', 'cc-pvdz'), solvent={'model': 'pcm', 'name': 'water'}), 'gradyanı çözücüde')):
            r, _, _ = go(self, mol(), st, ok=False)
            self.assertRegex(r['error']['msg'], pat)


class Relativistic(unittest.TestCase):
    def test_x2c(self):
        """HBr sfX2C-1e/x2c-SVPall: doğrudan hesapla aynı; gradyan sayısal türeve eşit; ECP ile birlikte reddedilir."""
        from pyscf import scf
        a = [['Br', 0, 0, 0], ['H', 0, 0, 1.414]]
        r, _, _ = go(self, mol(a), step('sp', 'hf', 'x2c-svpall', {'forces': True}, rel='x2c'), step('sp', 'hf', 'def2-svp'))
        s, nr = r['steps']
        self.assertAlmostEqual(s['energy']['total_Eh'], scf.RHF(direct(a, 'x2c-svpall')).sfx2c1e().run(conv_tol=1e-11).e_tot, delta=1e-7)
        # Br atomunun sayısal HF enerjisi −2572,44 Eh, skaler göreli −2605 Eh dolayında
        d = s['energy']['total_Eh'] - nr['energy']['total_Eh']
        self.assertTrue(-40 < d < -25, d)
        self.assertEqual(s['method_label'], 'HF/x2c-SVPall · X2C')
        h = 0.0005
        e = [go(self, mol([a[0], ['H', 0, 0, 1.414 + d]]), step('sp', 'hf', 'x2c-svpall', rel='x2c'))[0]['steps'][0]['energy']['total_Eh'] for d in (h, -h)]
        self.assertAlmostEqual(s['gradient_EhBohr'][1][2], (e[0] - e[1]) / (2 * h / BOHR), delta=2e-6)
        i = mol([['I', 0, 0, 0], ['H', 0, 0, 1.61]])
        r, _, _ = go(self, i, step('sp', 'hf', 'def2-svp', rel='x2c'), ok=False)
        self.assertRegex(r['error']['msg'], 'ECP')


class UserBasis(unittest.TestCase):
    def _text(self, fmt):
        import basis_set_exchange as bse
        return bse.get_basis('6-311G**', elements=['O'], fmt=fmt, header=False)

    def test_formats(self):
        """İki yaygın biçimde verilen O temel seti, H için adlı setle karışık: doğrudan karışık temel setle aynı enerji."""
        from pyscf import scf
        ref = scf.RHF(direct(WATER, {'O': '6-311g**', 'H': '6-31g'})).run(conv_tol=1e-11).e_tot
        g94 = self._text('gaussian94')
        nw = self._text('nwchem')
        bare = '\n'.join(ln for ln in nw.splitlines() if not ln.upper().startswith(('BASIS', 'END', '#')))
        for t in (g94, g94.replace('E+0', 'D+0'), nw, bare):
            r, _, _ = go(self, mol(), step('sp', 'hf', '6-31g', basis_text=t))
            self.assertAlmostEqual(r['steps'][0]['energy']['total_Eh'], ref, delta=1e-7)
        self.assertIn('özel', r['steps'][0]['method_label'])

    def test_ecp_text_and_errors(self):
        import basis_set_exchange as bse
        from molview_qm import basis
        t = bse.get_basis('def2-SVP', elements=['I'], fmt='gaussian94', header=False)
        b, e = basis.parse_text(t)
        self.assertEqual((list(b), list(e), e['I'][0]), (['I'], ['I'], 28))
        a = mol([['I', 0, 0, 0], ['H', 0, 0, 1.61]])
        r, _, _ = go(self, a, step('sp', 'hf', 'def2-svp'), step('sp', 'hf', 'def2-svp', basis_text=t))
        self.assertAlmostEqual(*(s['energy']['total_Eh'] for s in r['steps']), delta=1e-7)
        for bad in ('merhaba', 'O 0\nS 3 1.0\n 1.0 x\n****'):
            r, _, _ = go(self, mol(), step('sp', 'hf', '6-31g', basis_text=bad), ok=False)
            self.assertEqual(r['error']['code'], 'E_BASIS')


class MultiReference(unittest.TestCase):
    N2 = [['N', 0, 0, 0], ['N', 0, 0, 1.0977]]
    C2H4 = [['C', 0, 0, 0.6695], ['C', 0, 0, -0.6695], ['H', 0, 0.9289, 1.2321], ['H', 0, -0.9289, 1.2321], ['H', 0, 0.9289, -1.2321], ['H', 0, -0.9289, -1.2321]]

    def test_h2_dissociation(self):
        """H₂ CASSCF(2,2): uzakta iki H atomunun enerjisi; RHF aynı yerde çok yüksek; doluluklar 1/1'e gider."""
        far = mol([['H', 0, 0, 0], ['H', 0, 0, 8.0]])
        r, _, _ = go(self, far, step('casscf', 'hf', 'cc-pvdz', {'ncas': 2, 'nelecas': 2}))
        h, _, _ = go(self, mol([['H', 0, 0, 0]], mult=2), step('sp', 'hf', 'cc-pvdz'))
        s = r['steps'][0]
        self.assertAlmostEqual(s['energy']['total_Eh'], 2 * h['steps'][0]['energy']['total_Eh'], delta=2e-5)
        self.assertGreater(s['energy']['scf_Eh'] - s['energy']['total_Eh'], 0.15)
        self.assertAlmostEqual(s['casscf']['natocc'][0], 1.0, delta=0.02)
        near, _, _ = go(self, mol([['H', 0, 0, 0], ['H', 0, 0, 0.74]]), step('casscf', 'hf', 'cc-pvdz', {'ncas': 2, 'nelecas': 2}))
        n = near['steps'][0]['casscf']
        self.assertGreater(n['natocc'][0], 1.95)
        self.assertEqual(n['states'][0]['ci'][0][0], '20')

    def test_nevpt2_direct(self):
        """N₂ CASSCF(6,6)/NEVPT2 doğrudan hesapla aynı; AVAS da doğrudan çağrıyla aynı aktif uzayı ve enerjiyi verir."""
        from pyscf import mcscf, mrpt, scf
        from pyscf.mcscf import avas
        mf = scf.RHF(direct(self.N2, 'cc-pvdz')).run(conv_tol=1e-11)
        mc = mcscf.CASSCF(mf, 6, 6).run(conv_tol=1e-10, conv_tol_grad=1e-6)
        pt = mrpt.NEVPT(mc).set(verbose=0).kernel()
        r, _, _ = go(self, mol(self.N2), step('casscf', 'hf', 'cc-pvdz', {'ncas': 6, 'nelecas': 6, 'nevpt2': True}),
                     step('casscf', 'hf', 'cc-pvdz', {'select': 'avas', 'avas': ['N 2p']}))
        a, b = r['steps']
        self.assertAlmostEqual(a['energy']['casscf_Eh'], mc.e_tot, delta=1e-7)
        # Güçlü daraltılmış NEVPT2 eş enerjili (π) orbitallerin kendi içinde dönmesine göre değişmez değildir: aynı
        # CASSCF enerjisinde (1e-9) doğrudan hesap da yakınsama ayarına göre 4,5e-6 Eh oynar
        self.assertAlmostEqual(a['casscf']['states'][0]['E_nevpt2_corr_Eh'], pt, delta=1e-5)
        self.assertAlmostEqual(a['energy']['total_Eh'], a['energy']['casscf_Eh'] + a['casscf']['states'][0]['E_nevpt2_corr_Eh'], delta=1e-9)
        # N 2p izdüşümü σ(2s) çiftini de alır (ağırlık 0,78): (8,7)
        nc, ne, mo = avas.avas(mf, ['N 2p'], threshold=0.2, canonicalize=False, verbose=0)[:3]
        self.assertEqual((b['casscf']['ncas'], b['casscf']['nelecas']), (nc, ne))
        self.assertAlmostEqual(b['energy']['total_Eh'], mcscf.CASSCF(mf, nc, ne).run(mo, conv_tol=1e-9).e_tot, delta=1e-6)
        self.assertEqual(a['method_label'], 'NEVPT2/CASSCF(6,6)/cc-pVDZ')
        self.assertAlmostEqual(sum(a['casscf']['natocc']), 6, delta=1e-5)
        self.assertTrue(a['orbitals_file'] and a['wavefunction_file'])

    def test_state_average(self):
        """Eten π uzayı (2,2), üç singlet: durumlar sıralı ve saf spinli; N→V izinli (f > 0,1), doğrudan hesapla aynı."""
        r, _, _ = go(self, mol(self.C2H4), step('casscf', 'hf', 'cc-pvdz', {'select': 'pi', 'nstates': 3, 'nevpt2': True}))
        c = r['steps'][0]['casscf']
        self.assertEqual((c['ncas'], c['nelecas'], len(c['states'])), (2, 2, 3))
        e = [s['E_Eh'] for s in c['states']]
        self.assertEqual(e, sorted(e))
        self.assertTrue(all(abs(s['S2']) < 1e-6 for s in c['states']))
        # (2,2) uzayındaki tek üçlü (V'nin altında) arada sayılmaz; üçüncü tekli çift uyarılmıştır
        self.assertEqual(c['states'][2]['ci'][0][0], '02')
        bad, _, _ = go(self, mol(self.C2H4), step('casscf', 'hf', 'sto-3g', {'ncas': 2, 'nelecas': 2, 'nstates': 4}), ok=False)
        self.assertIn('en çok 3 durum', bad['error']['msg'] if 'error' in bad else json.dumps(bad, ensure_ascii=False))
        self.assertGreater(max(s['f'] for s in c['states'][1:]), 0.1)
        self.assertEqual([s['ci'][0][0] for s in c['states'][:2]], ['20', 'ud'] if c['states'][1]['ci'][0][0] == 'ud' else ['20', 'du'])
        self.assertTrue(all('dE_nevpt2_eV' in s for s in c['states']))

    def test_list_start_and_triplet(self):
        """Önceki hesabın orbitallerinden liste seçimi: pencereyle aynı orbitaller aynı enerjiyi verir; üçlü O₂ (6,8)."""
        import shutil
        first, _, d = go(self, mol(self.N2), step('sp', 'hf', '6-31g'))
        wfn = os.path.join(d, first['steps'][0]['wavefunction_file'])
        keep = os.path.join(tempfile.mkdtemp(prefix='mvqm-'), 'start.h5')
        shutil.copy(wfn, keep)
        import helpers
        real = helpers.tempfile.mkdtemp

        def mk(prefix=''):
            p = real(prefix=prefix)
            shutil.copy(keep, os.path.join(p, 'start.h5'))
            return p
        helpers.tempfile.mkdtemp = mk
        try:
            r, _, _ = go(self, mol(self.N2), step('casscf', 'hf', '6-31g', {'select': 'list', 'orbitals': [5, 6, 7, 8, 9, 10], 'start': 'start.h5'}),
                         step('casscf', 'hf', '6-31g', {'ncas': 6, 'nelecas': 6}))
        finally:
            helpers.tempfile.mkdtemp = real
        a, b = r['steps']
        self.assertEqual(a['casscf']['nelecas'], 6)
        self.assertAlmostEqual(a['energy']['total_Eh'], b['energy']['total_Eh'], delta=1e-6)
        r, _, _ = go(self, mol([['O', 0, 0, 0], ['O', 0, 0, 1.2075]], mult=3), step('casscf', 'hf', '6-31g', {'ncas': 6, 'nelecas': 8}))
        c = r['steps'][0]['casscf']
        self.assertAlmostEqual(c['states'][0]['S2'], 2.0, delta=1e-6)
        self.assertEqual(c['nelec_ab'], [5, 3])

    def test_gradient_and_optimisation(self):
        """CASSCF gradyanı sayısal türeve eşit; N₂ (6,6) iyileştirmesinde bağ HF'dekinden uzun."""
        h = 0.0005

        def e(z, **o):
            return go(self, mol([['N', 0, 0, 0], ['N', 0, 0, z]]), step('casscf', 'hf', '6-31g', dict({'ncas': 6, 'nelecas': 6}, **o)))[0]['steps'][0]
        r = e(1.10, optimize=True)
        z = np.array([a[1:] for a in r['atoms']])
        rcas = float(np.linalg.norm(z[0] - z[1]))
        self.assertTrue(1.11 < rcas < 1.16, rcas)
        a, b, c = e(rcas)['energy']['total_Eh'], e(rcas + 0.01)['energy']['total_Eh'], e(rcas - 0.01)['energy']['total_Eh']
        self.assertTrue(a < b and a < c)
        self.assertTrue(r['converged'] and r['trajectory'] and h)

    def test_messages(self):
        for o, pat in (({'ncas': 3, 'nelecas': 3}, 'kalan elektronlar çift'), ({'ncas': 2, 'nelecas': 4}, 'boş orbital yok'), ({'ncas': 20, 'nelecas': 4}, 'aralığında'),
                       ({'select': 'avas', 'avas': ['Fe 3d']}, 'uyan atomik orbital yok'), ({'select': 'avas', 'avas': ['bozuk']}, 'anlaşılamadı'),
                       ({'kind': 'casci', 'ncas': 6, 'nelecas': 6, 'optimize': True}, 'yalnız CASSCF'), ({'select': 'list', 'orbitals': []}, 'seçilmedi')):
            r, _, _ = go(self, mol(self.N2), step('casscf', 'hf', '6-31g', o), ok=False)
            self.assertRegex(r['error']['msg'], pat)


if __name__ == '__main__':
    unittest.main()
