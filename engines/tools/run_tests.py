"""Motor testlerini dosya başına ayrı süreçte, aynı anda birkaçını çalıştırır: run_tests.py [--jobs N] [test_adı …]

Paketin Python'uyla çağrılır. Bir dosyada süreç çökerse (Windows'ta erişim hatası, Linux'ta geçersiz komut) öbür
dosyaların sonucu yine alınır. Çıkış kodu: hepsi geçtiyse 0.
"""
import argparse
import glob
import os
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

TESTS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'tests')
CRASH = {139: 'bellek erişim hatası', -11: 'bellek erişim hatası', 3221225477: 'bellek erişim hatası', 132: 'geçersiz işlemci komutu',
         -4: 'geçersiz işlemci komutu', 3221225501: 'geçersiz işlemci komutu'}


# Uygulamadaki gibi (job.set_threads): çözücüler matris kitaplığını kendi iş parçacıklarından aynı anda çağırır; kitaplık
# kendi iş parçacıklarını da açarsa Windows'ta çöker ya da takılır. Yalnız bazı test dosyaları bunu kendi ayarlıyor.
ENV = dict(os.environ, OPENBLAS_NUM_THREADS='1')


def run(name):
    t = time.time()
    p = subprocess.run([sys.executable, '-I', '-X', 'utf8', '-X', 'faulthandler', '-m', 'unittest', 'discover', '-s', TESTS, '-p', name + '.py', '-v'],
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding='utf-8', errors='replace', check=False, env=ENV)
    return name, p.returncode, time.time() - t, p.stdout


def main(argv):
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding='utf-8', errors='replace')
    ap = argparse.ArgumentParser()
    ap.add_argument('--jobs', type=int, default=2)
    ap.add_argument('names', nargs='*')
    a = ap.parse_args(argv)
    names = a.names or sorted(os.path.basename(f)[:-3] for f in glob.glob(os.path.join(TESTS, 'test_*.py')))
    missing = [n for n in names if not os.path.isfile(os.path.join(TESTS, n + '.py'))]
    if missing or not names:
        sys.exit(f'test dosyası yok: {", ".join(missing) or TESTS}')
    done = []
    with ThreadPoolExecutor(max(1, a.jobs)) as ex:
        for name, code, s, out in ex.map(run, names):
            print(f'=== {name}\n{out}', flush=True)
            done.append((name, code, s))
    print('=== özet')
    for name, code, s in done:
        print(f"{'geçti ' if code == 0 else 'KALDI '} {name}  {s:.0f} sn" + ('' if code == 0 else f'  çıkış {code} {CRASH.get(code, "")}'))
    return 1 if any(c for _, c, _ in done) else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
