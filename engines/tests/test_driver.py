"""Sürücü altyapısı: sürüm, yetenek raporu, öz sınama, iş girdisi doğrulaması ve hata olayları."""
import json
import os
import subprocess
import sys
import unittest

from helpers import mol, run_cli, run_job

DRIVER = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'driver')
sys.path.insert(0, DRIVER)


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

    def test_old_blas_guard(self):
        """Windows'un 1. paketindeki matris kitaplığı AVX-512'li AMD işlemcide çöker: yalnız o durumda sağlam çekirdek seçilir."""
        import tempfile
        from unittest import mock
        import molview_qm

        def core(name='nt', lib='0.3.34', avx512=1, cpu='AMD64 Family 25 Model 97 Stepping 2, AuthenticAMD', **env):
            kernel = mock.Mock()
            kernel.kernel32.IsProcessorFeaturePresent.return_value = avx512
            with tempfile.TemporaryDirectory() as d:
                os.mkdir(os.path.join(d, 'conda-meta'))
                open(os.path.join(d, 'conda-meta', f'libopenblas-{lib}-pthreads_h0_0.json'), 'w').close()
                fake = mock.Mock(path=os.path, listdir=os.listdir, environ=dict(env, PROCESSOR_IDENTIFIER=cpu))
                fake.name = name
                with mock.patch.object(molview_qm, 'os', fake), mock.patch.object(sys, 'prefix', d), \
                        mock.patch('ctypes.windll', kernel, create=True):
                    molview_qm._guard_blas()
                return fake.environ.get('OPENBLAS_CORETYPE')
        self.assertEqual(core(), 'Sandybridge')
        self.assertIsNone(core(name='posix'))
        self.assertIsNone(core(lib='0.3.33'), 'yenilenmiş pakette tam hız')
        self.assertIsNone(core(avx512=0))
        self.assertIsNone(core(cpu='Intel64 Family 6 Model 207 Stepping 2, GenuineIntel'))
        self.assertEqual(core(OPENBLAS_CORETYPE='Haswell'), 'Haswell', 'elle verilen ayara dokunulmaz')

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
