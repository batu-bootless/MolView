"""Sürücü altyapısı: sürüm, yetenek raporu, öz sınama, iş girdisi doğrulaması ve hata olayları."""
import json
import os
import subprocess
import sys
import unittest

from helpers import mol, run_cli, run_job

DRIVER = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'driver')


class DriverBasics(unittest.TestCase):
    def test_version(self):
        r = run_cli('--version')
        self.assertEqual(r.returncode, 0)
        self.assertEqual(json.loads(r.stdout)['driver'], 1)

    def test_capabilities(self):
        r = run_cli('--capabilities')
        self.assertEqual(r.returncode, 0, r.stderr)
        cap = json.loads(r.stdout)
        for k in ('driver', 'pack', 'versions', 'binaries', 'methods', 'dispersion'):
            self.assertIn(k, cap)
        # Paketin bütün bileşenleri bu platformda var olmalı (selftest de doğrular)
        for m in ('gfn2', 'gfn1', 'gfnff', 'pm7', 'hf', 'dft'):
            self.assertIn(m, cap['methods'])
        self.assertEqual(cap['versions']['pyscf'], '2.15.1')
        self.assertTrue(cap['versions']['pyscf_properties'], 'pyscf-properties kurulu olmalı')

    def test_single_thread_pool(self):
        # Matris kitaplığı kendi iş parçacığı havuzunu açarsa hesaplar 5-20 kat yavaşlar: ayar numpy yüklenmeden yapılmalı
        code = ("import os, sys; sys.path.insert(0, sys.argv[1]); from molview_qm import aux_job, job; assert 'numpy' not in sys.modules;"
                "job.set_threads(4); print(os.environ['OMP_NUM_THREADS'], os.environ['OPENBLAS_NUM_THREADS'], os.environ['MKL_NUM_THREADS'])")
        r = subprocess.run([sys.executable, '-I', '-c', code, DRIVER], capture_output=True, encoding='utf-8', errors='replace', timeout=60)
        self.assertEqual(r.stdout.split(), ['4', '1', '1'], r.stderr)

    def test_selftest_full(self):
        r = run_cli('--selftest', '--full')
        res = json.loads(r.stdout)
        self.assertTrue(res['ok'], res)
        self.assertEqual(r.returncode, 0)
        self.assertEqual({t['name'] for t in res['tests']}, {'hf_sto3g', 'gfn2_tblite', 'gfn2_xtb', 'pm7_hof'})


class JobValidation(unittest.TestCase):
    def _err(self, job):
        code, ev, res, _, err = run_job(job)
        self.assertEqual(code, 1, err)
        if res is not None:  # adım sırasında çıkan hatada result.json ok=false ile yazılır
            self.assertFalse(res['ok'])
            self.assertEqual(res['error']['code'], [x for x in ev if x['ev'] == 'error'][0]['code'])
        e = [x for x in ev if x['ev'] == 'error']
        self.assertEqual(len(e), 1, ev)
        return e[0]

    def test_bad_multiplicity(self):
        # Su 10 elektron: çokluk 2 olamaz
        e = self._err({'molecule': mol(mult=2), 'steps': [{'type': 'sp'}]})
        self.assertEqual(e['code'], 'E_MULT')
        self.assertIn('hint', e)

    def test_unknown_element(self):
        e = self._err({'molecule': mol(atoms=[['Xx', 0, 0, 0]]), 'steps': [{'type': 'sp'}]})
        self.assertEqual(e['code'], 'E_INPUT')

    def test_no_steps(self):
        e = self._err({'molecule': mol(), 'steps': []})
        self.assertEqual(e['code'], 'E_INPUT')

    def test_unsupported_type(self):
        e = self._err({'molecule': mol(), 'steps': [{'type': 'yok-boyle-bir-tur'}]})
        self.assertEqual(e['code'], 'E_UNSUP')

    def test_bad_schema(self):
        e = self._err({'schema': 99, 'molecule': mol(), 'steps': [{'type': 'sp'}]})
        self.assertEqual(e['code'], 'E_INPUT')


if __name__ == '__main__':
    unittest.main()
