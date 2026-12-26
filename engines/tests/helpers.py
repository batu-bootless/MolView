"""Sürücü testleri için yardımcılar: run.py'yi paketin Python'uyla ayrı süreçte çalıştırır."""
import json
import os
import shutil
import subprocess
import sys
import tempfile

DRIVER = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'driver', 'run.py')
WATER = [['O', 0.0, 0.0, 0.1173], ['H', 0.0, 0.7572, -0.4692], ['H', 0.0, -0.7572, -0.4692]]


def run_cli(*args, timeout=600):
    r = subprocess.run([sys.executable, '-I', DRIVER, *args], capture_output=True, encoding='utf-8', errors='replace', timeout=timeout, check=False)
    return r


def run_job(job, timeout=1800, files=None):
    """job sözlüğünü geçici dizinde çalıştırır → (çıkış kodu, olaylar, result veya None, dizin)."""
    d = tempfile.mkdtemp(prefix='mvqm-')
    job = dict({'schema': 1, 'resources': {'threads': 2, 'memMB': 2000}}, **job)
    for name, src in (files or {}).items():  # iş klasörüne önceden konan dosyalar (başlangıç orbitalleri, Hessian)
        shutil.copyfile(src, os.path.join(d, name))
    p = os.path.join(d, 'job.json')
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(job, f)
    r = run_cli(p, timeout=timeout)
    events = []
    for line in r.stdout.splitlines():
        line = line.strip()
        if line.startswith('{'):
            events.append(json.loads(line))
    # Beklenmeyen hata sonuç dosyası bırakmaz, yalnız olay olarak bildirilir: testin iletisinde görünsün
    fail = [e for e in events if e.get('ev') == 'error']
    if fail:
        r.stderr += '\n' + json.dumps(fail[-1], ensure_ascii=False)[-3000:]
    res = None
    rp = os.path.join(d, 'result.json')
    if os.path.exists(rp):
        with open(rp, encoding='utf-8') as f:
            res = json.load(f)
    return r.returncode, events, res, d, r.stderr


def mol(atoms=None, charge=0, mult=1):
    return {'atoms': atoms or WATER, 'charge': charge, 'mult': mult, 'units': 'angstrom'}
