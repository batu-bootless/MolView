"""F15 — kapsam denetiminde tamamlananlar: çift melez fonksiyoneller, optik dönme, TDA durumları arasında spin–yörünge
eşleşmesi, iyileştirmede başlangıç Hessian'ı.

Başvuru değerleri:
- (S)-metiloksiran, B3LYP/6-31G* geometrisi, B3LYP (GIAO): cc-pVTZ [α]₅₈₉ = −24,5, [α]₃₅₅ = −40,4; cc-pVDZ −49,5 ve −122
  (Tam, Russ, Crawford, J. Chem. Phys. 121, 3550 (2004), Çizelge I ve II).
- Formaldehit B3LYP/TDA/SOMF, cc-pVTZ: ⟨S₀|H|³nπ*⟩ = 62,88, ⟨¹nπ*|H|³ππ*⟩ = 46,10 cm⁻¹ (arXiv:2612.05313, Çizelge 4; ωB97X-D/TZVP geometrisi).
- Argon 3p⁵4s düzeyleri (NIST): ³P₂ 93143,8; ³P₁ 93750,6; ³P₀ 94553,7; ¹P₁ 95399,8 cm⁻¹.
"""
import os
import sys
import tempfile
import unittest

import numpy as np

from helpers import WATER, mol, run_job

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver'))

MOX = [['O', -0.8791, -0.81951, 0.01469], ['C', -1.08362, 0.59356, 0.13881], ['C', 0.18732, -0.0212, 0.549], ['C', 1.43892, 0.07837, -0.28613],
       ['H', -1.81308, 0.89795, 0.89041], ['H', -1.13456, 1.14214, -0.80283], ['H', 0.34774, -0.1707, 1.61964], ['H', 2.02303, -0.84665, -0.21829],
       ['H', 1.18837, 0.24684, -1.33836], ['H', 2.072, 0.90416, 0.06044]]
FORM = [['C', 0.0, 0.0, -0.5296], ['O', 0.0, 0.0, 0.6741], ['H', 0.0, 0.9375, -1.1124], ['H', 0.0, -0.9375, -1.1124]]
H2O2 = [['O', 0.0, 0.725, 0.0], ['O', 0.0, -0.725, 0.0], ['H', 0.51326, 0.89344, 0.80566], ['H', 0.51326, -0.89344, -0.80566]]


def _run(level, steps, atoms, charge=0, mult=1, solvent=None, files=None):
    extra = {'solvent': solvent} if solvent else {}
    return run_job({'molecule': mol(atoms, charge, mult), 'steps': [{'level': level, **extra, **s} for s in steps]}, timeout=900, files=files)


def job(level, steps, atoms, **k):
    code, events, res, d, err = _run(level, steps, atoms, **k)
    if code or res is None:
        raise AssertionError(f'çıkış {code}: {[e for e in events if e.get("ev") == "error"]} {err[-600:]}')
    return res['steps'][-1], res, d


def error(level, steps, atoms, **k):
    code, events, _, _, err = _run(level, steps, atoms, **k)
    return f'{code} {events[-1]} {err[-300:]}'


class DoubleHybrid(unittest.TestCase):
    def reference(self, atoms, mult, key, basis):
        """SCF ve MP2 bileşenleri tam integrallerle, KS orbital enerjileriyle elle."""
        from pyscf import ao2mo, dft, gto

        from molview_qm.level import DOUBLE_HYBRID
        _, xc, (cos, css), _, _ = DOUBLE_HYBRID[key]
        m = gto.M(atom=[(a[0], a[1:]) for a in atoms], basis=basis, spin=mult - 1, verbose=0)
        mf = (dft.UKS if mult > 1 else dft.RKS)(m, xc=xc)
        mf.grids.level = 4
        mf.conv_tol = 1e-10
        e = mf.kernel()
        c, en = (mf.mo_coeff, mf.mo_energy) if mult > 1 else ([mf.mo_coeff] * 2, [mf.mo_energy] * 2)
        n = m.nelec

        def pair(s, r):
            v = ao2mo.general(m, (c[s][:, 1:n[s]], c[s][:, n[s]:], c[r][:, 1:n[r]], c[r][:, n[r]:]), compact=False)
            v = v.reshape(n[s] - 1, -1, n[r] - 1, c[r].shape[1] - n[r])
            d = (en[s][1:n[s], None, None, None] - en[s][None, n[s]:, None, None] + en[r][None, None, 1:n[r], None] - en[r][None, None, None, n[r]:])
            return v, d
        v, d = pair(0, 1)
        eos = (v * v / d).sum()
        ess = 0.0
        for s in (0, 1):
            v, d = pair(s, s)
            ess += .5 * (v * (v - v.transpose(0, 3, 2, 1)) / d).sum()
        return e + cos * eos + css * ess

    def test_energies(self):
        for atoms, mult in ((WATER, 1), ([['O', 0, 0, 0], ['H', 0, 0, 0.97]], 2)):
            for key in ('b2plyp', 'revdsd-pbep86') if mult > 1 else ('b2plyp', 'mpw2plyp', 'b2gp-plyp', 'pbe0-dh', 'dsd-pbep86', 'revdsd-pbep86'):
                s, _, _ = job({'method': key, 'basis': 'def2-svp', 'grid': 4, 'scf': {'conv': 'tight'}}, [{'type': 'sp'}], atoms, mult=mult)
                en = s['energy']
                self.assertAlmostEqual(en['total_Eh'] - en['disp_Eh'], self.reference(atoms, mult, key, 'def2-svp'), delta=5e-5, msg=key)
                self.assertEqual(s['correlation']['reference'], 'UKS' if mult > 1 else 'RKS')
                if key.endswith('pbep86'):
                    self.assertLess(en['disp_Eh'], -1e-6, 'katsayıların birlikte uydurulduğu dispersiyon kendiliğinden eklenir')

    def test_limits(self):
        lv = {'method': 'b2plyp', 'basis': 'def2-svp', 'disp': 'd3bj'}
        self.assertIn('yalnız enerji verir', error(lv, [{'type': 'opt'}], WATER))
        self.assertIn('parametresi yok', error({'method': 'dsd-pbep86', 'basis': 'def2-svp', 'disp': 'd4'}, [{'type': 'sp'}], WATER))
        s, _, _ = job(lv, [{'type': 'sp'}], WATER, solvent={'model': 'smd', 'name': 'water'})
        en = s['energy']
        self.assertAlmostEqual(en['total_Eh'], en['scf_Eh'] + en['corr_Eh'] + en['disp_Eh'] + en['cds_Eh'], delta=1e-9)


class OpticalRotation(unittest.TestCase):
    def rot(self, atoms, level, waves=(589.0, 355.0), **k):
        s, _, _ = job({'method': 'dft', 'xc': 'b3lyp', 'disp': 'none', 'scf': {'conv': 'tight'}, **level},
                      [{'type': 'polar', 'options': {'optrot': True, 'or_wavelengths_nm': list(waves)}}], atoms, **k)
        return [r['specific'] for r in s['polarizability']['optrot']['lines']]

    def test_published(self):
        a, b = self.rot(MOX, {'basis': 'cc-pvtz', 'grid': 4})
        self.assertAlmostEqual(a, -24.5, delta=0.6)
        self.assertAlmostEqual(b, -40.4, delta=1.2)
        a, b = self.rot(MOX, {'basis': 'cc-pvdz', 'grid': 4})
        self.assertAlmostEqual(a, -49.5, delta=0.6)
        self.assertAlmostEqual(b, -122.0, delta=1.5)

    def test_invariance(self):
        lv = {'basis': '6-31g(d)'}
        ref = self.rot(H2O2, lv)
        moved = self.rot([[a[0], a[1] + 4.0, a[2] - 3.0, a[3] + 2.0] for a in H2O2], lv)
        mirror = self.rot([[a[0], -a[1], a[2], a[3]] for a in H2O2], lv)
        self.assertGreater(abs(ref[0]), 5)
        for x, y, z in zip(ref, moved, mirror):
            self.assertAlmostEqual(x, y, delta=0.02 * abs(x))
            self.assertAlmostEqual(x, -z, delta=0.02 * abs(x))
        for x, y in zip(ref, self.rot(H2O2, dict(lv, ref='u'))):
            self.assertAlmostEqual(x, y, delta=0.02 * abs(x))
        self.assertLess(abs(self.rot(WATER, lv)[0]), 0.05, 'akiral molekül')

    def test_unsupported(self):
        st = [{'type': 'polar', 'options': {'optrot': True}}]
        self.assertIn('meta-GGA', error({'method': 'dft', 'xc': 'tpss', 'basis': '6-31g', 'disp': 'none'}, st, H2O2))


class SpinOrbit(unittest.TestCase):
    def soc(self, atoms, level, n):
        s, _, _ = job(level, [{'type': 'td', 'options': {'kind': 'tda', 'nstates': n, 'soc': True, 'nto_states': 0}}], atoms)
        self.assertEqual({x['spin'] for x in s['excited']['states']}, {'singlet', 'triplet'})
        return s['excited']['soc']

    def test_argon_levels(self):
        o = self.soc([['Ar', 0, 0, 0]], {'method': 'dft', 'xc': 'cam-b3lyp', 'basis': 'aug-cc-pvtz', 'disp': 'none'}, 3)
        e = [x['E_cm'] for x in o['levels']]
        self.assertEqual(len(e), 13)
        for a, b in ((1, 5), (6, 8), (10, 12)):                 # ³P₂ (5), ³P₁ (3), ³P₀ (1), ¹P₁ (3)
            self.assertLess(e[b] - e[a], 1.0)
        self.assertAlmostEqual(e[6] - e[1], 606.8, delta=110)
        self.assertAlmostEqual(e[9] - e[1], 1409.9, delta=200)
        self.assertGreater(o['levels'][6]['f'], 1e-3, '³P₁ tekli karışımıyla izinlidir')
        self.assertLess(o['levels'][9]['f'], 1e-8, 'J = 0 → 0 yasaktır')

    def test_formaldehyde(self):
        o = self.soc(FORM, {'method': 'dft', 'xc': 'b3lyp', 'basis': 'cc-pvtz', 'disp': 'none'}, 3)
        p = {(x['a'], x['b']): x['soc_cm'] for x in o['pairs']}
        self.assertAlmostEqual(p['S0', 'T1'], 62.88, delta=1.5)
        self.assertAlmostEqual(p['S1', 'T2'], 46.10, delta=1.5)
        self.assertLess(p['S1', 'T1'], 0.05, 'aynı uzamsal bakışımlı durumlar eşleşmez')
        self.assertLess(p['S0', 'T2'], 0.05)
        ph = o['phosphorescence']
        self.assertTrue(1e-3 < ph['tau_avg_s'] < 1)

    def test_limits(self):
        st = [{'type': 'td', 'options': {'kind': 'tddft', 'soc': True}}]
        self.assertIn('TDA', error({'method': 'dft', 'xc': 'b3lyp', 'basis': '6-31g', 'disp': 'none'}, st, WATER))
        st[0]['options']['kind'] = 'tda'
        self.assertIn('kapalı kabuk', error({'method': 'dft', 'xc': 'b3lyp', 'basis': '6-31g', 'disp': 'none'}, st, [['O', 0, 0, 0], ['H', 0, 0, 0.97]], mult=2))


class StartingHessian(unittest.TestCase):
    def test_opt(self):
        lv = {'method': 'dft', 'xc': 'pbe', 'basis': 'def2-svp', 'disp': 'none', 'scf': {'conv': 'tight'}}
        rough = [['O', 0.0, 0.725, 0.0], ['O', 0.0, -0.725, 0.0], ['H', 0.40, 0.95, 0.80], ['H', 0.45, -0.89, -0.82]]
        out = {}
        for k in ('auto', 'first', 'each'):
            s, _, _ = job(lv, [{'type': 'opt', 'options': {'opt_hessian': k, 'opt_hessian_every': 2, 'convergence': 'tight'}}], rough)
            self.assertTrue(s['converged'])
            self.assertEqual(s['hessian_start'], k)
            out[k] = s['energy']['total_Eh']
        self.assertLess(max(out.values()) - min(out.values()), 2e-6)
        s, r, _ = job(lv, [{'type': 'freq'}, {'type': 'opt', 'options': {'opt_hessian': 'previous'}}], rough)
        self.assertAlmostEqual(s['energy']['total_Eh'], out['auto'], delta=1e-5)

    def test_transition_state(self):
        hcn = [['C', 0.0, 0.0, 0.0], ['N', 0.0, 0.0, 1.19], ['H', 1.10, 0.0, 0.45]]
        lv = {'method': 'dft', 'xc': 'pbe', 'basis': 'def2-svp', 'disp': 'none'}
        e = [job(lv, [{'type': 'ts', 'options': {'ts_hessian': k}}], hcn)[0]['energy']['total_Eh'] for k in ('first', 'each')]
        self.assertAlmostEqual(*e, delta=2e-6)


class FromEarlierJob(unittest.TestCase):
    """Başka bir hesaptan alınan başlangıç: orbitaller (start.h5) ve ikinci türevler (start-hessian.npy)."""

    def test_orbitals(self):
        lv = {'method': 'dft', 'xc': 'pbe0', 'basis': 'def2-tzvp', 'disp': 'none'}
        small, _, d = job({**lv, 'xc': 'pbe', 'basis': 'def2-svp'}, [{'type': 'sp'}], H2O2)
        wfn = {'start.h5': os.path.join(d, 'wfn.h5')}
        moved = [[a, x, y * 1.02, z] for a, x, y, z in H2O2]
        for atoms, k in ((H2O2, {}), (moved, {}), (H2O2, {'charge': 1, 'mult': 2})):
            plain = job(lv, [{'type': 'sp'}], atoms, **k)[0]
            code, events, res, _, err = _run({**lv, 'guess': 'read'}, [{'type': 'sp'}], atoms, files=wfn, **k)
            self.assertEqual(code, 0, err[-400:])
            s = res['steps'][-1]
            self.assertAlmostEqual(s['energy']['total_Eh'], plain['energy']['total_Eh'], delta=2e-7)
            warned = any(e.get('ev') == 'warn' and e.get('code') == 'W_GUESS' for e in events)
            self.assertEqual(warned, bool(k), 'elektron sayısı farklıysa uyarıyla olağan tahmin')
            if not k:
                n = [sum(1 for e in ev if e.get('ev') == 'scf') for ev in (events, _run(lv, [{'type': 'sp'}], atoms)[1])]
                self.assertLessEqual(n[0], n[1])

    def test_hessian(self):
        lv = {'method': 'gfn2'}
        d = job(lv, [{'type': 'freq'}], H2O2)[2]
        code, _, res, _, err = _run(lv, [{'type': 'opt', 'options': {'opt_hessian': 'previous'}}], H2O2, files={'start-hessian.npy': os.path.join(d, 'hessian.npy')})
        self.assertEqual(code, 0, err[-400:])
        self.assertEqual(res['steps'][0]['hessian_start'], 'previous')
        self.assertTrue(res['steps'][0]['converged'])


class AdvancedOptions(unittest.TestCase):
    """Gelişmiş ayarlar sonucu değiştirmeden yakınsamayı değiştirir; Fermi sıcaklığı küçük aralıkta kesirli doluluk verir."""

    def test_scf_controls(self):
        lv = {'method': 'dft', 'xc': 'pbe', 'basis': 'def2-svp', 'disp': 'none'}
        ref = job(lv, [{'type': 'sp'}], WATER)[0]['energy']['total_Eh']
        for scf in ({'levelshift': 0.3}, {'soscf': True}, {'conv': 'tight', 'maxcycle': 60}, {'maxcycle': 2}):  # iki döngüde yakınsamayınca ikinci derece çözücü sürdürür
            e = job({**lv, 'scf': scf}, [{'type': 'sp'}], WATER)[0]['energy']['total_Eh']
            self.assertAlmostEqual(e, ref, delta=3e-7, msg=str(scf))

    def test_fermi_smearing(self):
        h2 = [['H', 0.0, 0.0, 0.0], ['H', 0.0, 0.0, 3.0]]
        lv = {'method': 'dft', 'xc': 'pbe', 'basis': 'def2-svp', 'disp': 'none', 'ref': 'r'}
        e = [job({**lv, 'scf': {'smearing': t}}, [{'type': 'sp'}], h2)[0]['energy']['total_Eh'] for t in (0, 300, 8000)]
        self.assertAlmostEqual(e[1], e[0], delta=1e-6, msg='aralık kT\'den çok büyükken etkisizdir')
        self.assertGreater(e[2], e[0] + 1e-3, 'yüksek sıcaklıkta doluluk karşıt bağa kayar; iç enerji yükselir')

    def test_dispersion_models(self):
        lv = {'method': 'dft', 'xc': 'pbe', 'basis': 'def2-svp'}
        e = {d: job({**lv, 'disp': d}, [{'type': 'sp'}], H2O2)[0]['energy'] for d in ('none', 'd3zero', 'd3bj', 'd4')}
        for d in ('d3zero', 'd3bj', 'd4'):
            shift = e[d]['total_Eh'] - e['none']['total_Eh']
            self.assertLess(shift, -1e-5)
            self.assertAlmostEqual(shift, e[d]['disp_Eh'], delta=1e-7)

    def test_restricted_open_shell(self):
        oh = [['O', 0.0, 0.0, 0.0], ['H', 0.0, 0.0, 0.97]]
        lv = {'method': 'hf', 'basis': 'def2-svp', 'disp': 'none'}
        ro = job({**lv, 'ref': 'ro'}, [{'type': 'opt'}], oh, mult=2)[0]
        u = job({**lv, 'ref': 'u'}, [{'type': 'opt'}], oh, mult=2)[0]
        self.assertTrue(ro['converged'] and u['converged'])
        self.assertGreater(ro['energy']['total_Eh'], u['energy']['total_Eh'])
        self.assertLess(ro['energy']['total_Eh'] - u['energy']['total_Eh'], 0.01)

    def test_higher_algebraic_diagrammatic(self):
        s = job({'method': 'hf', 'basis': 'def2-svp', 'disp': 'none'}, [{'type': 'td', 'options': {'kind': 'adc3', 'nstates': 2}}], WATER)[0]
        self.assertAlmostEqual(s['excited']['states'][0]['E_eV'], 8.3, delta=0.7)


if __name__ == '__main__':
    unittest.main()
