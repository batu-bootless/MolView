"""Öğrenmeli kuvvet alanı motoru: düzey doğrulaması, gradyan tutarlılığı, görev yolu ve hata iletileri.

Gerçek model ağırlığı indirilmez: testler 'stub' arka ucunun analitik potansiyelini kullanır.
Sınanan şey modelin kimyası değil, motor yolunun doğruluğu — gradyan, değişmezlikler, iyileştirme,
sayısal Hessian, havuzda yeniden kurulum ve arka uç yokken verilen ileti.
"""
import os
import sys
import tempfile
import unittest

import numpy as np

from helpers import WATER, mol, run_job

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver'))

from molview_qm import pool  # noqa: E402
from molview_qm.engines import make  # noqa: E402
from molview_qm.errors import QMError  # noqa: E402
from molview_qm.geom import Molecule  # noqa: E402
from molview_qm.job import Context  # noqa: E402
from molview_qm.level import label, normalize  # noqa: E402
from molview_qm.units import BOHR_ANG  # noqa: E402

STUB = {'method': 'mlpot', 'model': {'backend': 'stub'}}


def _ctx():
    return Context(tempfile.mkdtemp(prefix='mvqm-'), {'resources': {'threads': 2, 'memMB': 2000}})


def _water():
    return Molecule([a[0] for a in WATER], [a[1:] for a in WATER])


def _engine(level=None):
    return make(_ctx(), normalize(level or STUB), _water())


class Level(unittest.TestCase):
    def test_model_is_required_and_validated(self):
        """Model tanımı: arka uç kümeden, gerçek arka uçta dosya yolu zorunlu, etiket model adını taşır."""
        lv = normalize({'method': 'mlpot', 'model': {'backend': 'stub', 'name': 'sınama'}})
        self.assertEqual(lv['model'], {'backend': 'stub', 'name': 'sınama'})
        self.assertEqual(label(lv), 'MLP(sınama)')
        self.assertEqual(label(normalize({'method': 'mlpot', 'model': '/yol/model.pt'})), 'MLP(model.pt)')
        for bad, code in (({'backend': 'sihir'}, 'E_INPUT'), ({'backend': 'ase'}, 'E_INPUT'), (None, 'E_INPUT')):
            with self.assertRaises(QMError) as c:
                normalize({'method': 'mlpot', 'model': bad})
            self.assertEqual(c.exception.code, code)
        # Temel set, fonksiyonel ve SCF ayarı bu ailede yok
        self.assertNotIn('basis', lv)
        self.assertNotIn('scf', lv)

    def test_solvent_is_refused(self):
        """Çözücü modeli sessizce yok sayılmaz."""
        with self.assertRaises(QMError) as c:
            make(_ctx(), normalize(STUB), _water(), {'model': 'cpcm', 'name': 'water'})
        self.assertEqual(c.exception.code, 'E_UNSUP')


class Gradient(unittest.TestCase):
    def test_analytic_gradient_matches_finite_difference(self):
        """Analitik gradyan = enerjinin merkezi farkı (adım 1e-4 bohr)."""
        eng = _engine()
        x = np.asarray(_water().coords, dtype=float)
        e, g = eng.energy_gradient(x)
        self.assertTrue(np.isfinite(e))
        h = 1e-4 * BOHR_ANG
        num = np.zeros_like(g)
        for k in range(x.size):
            xp = x.copy().ravel(); xp[k] += h
            xm = x.copy().ravel(); xm[k] -= h
            ep = eng.energy_gradient(xp.reshape(-1, 3), need_grad=False)[0]
            em = eng.energy_gradient(xm.reshape(-1, 3), need_grad=False)[0]
            num.ravel()[k] = (ep - em) / (2 * h / BOHR_ANG)
        self.assertLess(np.abs(g - num).max(), 1e-7)

    def test_energy_is_translation_and_rotation_invariant(self):
        """Öteleme ve dönmede enerji değişmez, gradyan toplamı sıfırdır."""
        eng = _engine()
        x = np.asarray(_water().coords, dtype=float)
        e0, g0 = eng.energy_gradient(x)
        self.assertLess(np.abs(g0.sum(0)).max(), 1e-12)
        e1 = eng.energy_gradient(x + np.array([1.3, -0.7, 2.0]), need_grad=False)[0]
        self.assertAlmostEqual(e0, e1, places=12)
        c, s = np.cos(0.7), np.sin(0.7)
        rot = np.array([[c, -s, 0.0], [s, c, 0.0], [0.0, 0.0, 1.0]])
        e2 = eng.energy_gradient(x @ rot.T, need_grad=False)[0]
        self.assertAlmostEqual(e0, e2, places=12)

    def test_runs_in_worker_processes(self):
        """Motor havuzda yeniden kurulabilir: işçilerdeki gradyan süreç içindekiyle aynı."""
        eng = _engine()
        x = np.asarray(_water().coords, dtype=float)
        pts = [x, x + 0.01, x - 0.01]
        rs = pool.gradients(eng, pts, False, None)
        for p, (e, g, _d) in zip(pts, rs):
            e0, g0 = eng.energy_gradient(p)
            self.assertAlmostEqual(e, e0, places=12)
            self.assertLess(np.abs(np.asarray(g) - g0).max(), 1e-12)


class Jobs(unittest.TestCase):
    def test_single_point_and_optimization(self):
        """sp enerjiyi yazar; opt yakınsar, enerjiyi düşürür ve kuvvetleri sıfıra indirir."""
        code, _ev, res, _d, err = run_job({'molecule': mol(WATER), 'steps': [
            {'type': 'sp', 'level': STUB, 'options': {'forces': True}}]}, timeout=900)
        self.assertEqual(code, 0, err)
        sp = res['steps'][0]
        self.assertEqual(sp['method_label'], 'MLP')
        self.assertEqual(sp['mlpot']['backend'], 'stub')
        self.assertTrue(np.isfinite(sp['energy']['total_Eh']))
        self.assertIn('force_max', sp)
        self.assertTrue(any(w.get('code') == 'W_MLPOT' for w in sp.get('warnings') or []))

        code, _ev, res2, _d, err = run_job({'molecule': mol(WATER), 'steps': [
            {'type': 'opt', 'level': STUB}]}, timeout=1800)
        self.assertEqual(code, 0, err)
        op = res2['steps'][0]
        self.assertTrue(op['converged'])
        self.assertLess(op['energy']['total_Eh'], sp['energy']['total_Eh'])
        self.assertGreater(op['cycles'], 0)

    def test_frequencies_use_the_numeric_hessian(self):
        """Analitik Hessian yok: sayısal yol çalışır, IR yoğunluğu olmadığı açıkça söylenir."""
        code, _ev, res, _d, err = run_job({'molecule': mol(WATER), 'steps': [
            {'type': 'opt', 'level': STUB}, {'type': 'freq', 'level': STUB}]}, timeout=2400)
        self.assertEqual(code, 0, err)
        fr = res['steps'][1]
        self.assertEqual(len(fr['freqs_cm']), 3)                      # 3N − 6
        self.assertTrue(all(np.isfinite(fr['freqs_cm'])))
        self.assertEqual(fr['imaginary'], 0)                          # iyileştirilmiş yapıda minimum
        self.assertTrue(any(w.get('code') == 'W_NO_IR' for w in fr.get('warnings') or []))
        self.assertIn('thermo', fr)


class Missing(unittest.TestCase):
    def test_absent_backend_says_what_to_do(self):
        """Model dosyası ya da arka uç yoksa ileti ne yapılacağını söyler, sessizce başka yönteme düşülmez."""
        eng = make(_ctx(), normalize({'method': 'mlpot', 'model': {'backend': 'onnx', 'path': '/yok/model.onnx'}}), _water())
        with self.assertRaises(QMError) as c:
            eng.energy_gradient(_water().coords)
        self.assertIn(c.exception.code, ('E_INPUT', 'E_ENGINE'))
        self.assertTrue(c.exception.hint or 'bulunamadı' in c.exception.msg)

    def test_model_without_descriptor_is_reported(self):
        """Tanım dosyası olmayan model: eksik olanı söyleyen ileti."""
        d = tempfile.mkdtemp(prefix='mvqm-model-')
        p = os.path.join(d, 'model.pt')
        with open(p, 'wb') as f:
            f.write(b'0')
        eng = make(_ctx(), normalize({'method': 'mlpot', 'model': {'backend': 'ase', 'path': p}}), _water())
        with self.assertRaises(QMError) as c:
            eng.energy_gradient(_water().coords)
        self.assertIn(c.exception.code, ('E_INPUT', 'E_ENGINE'))


if __name__ == '__main__':
    unittest.main()
