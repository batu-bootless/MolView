"""Motor paketi öz sınaması.

  --quick : su HF/STO-3G (≈1–3 sn). Uygulama kurulum sonunda bunu çalıştırır.
  --full  : + su GFN2 (iki ayrı uygulamayla, birbirini doğrular) + su PM7 oluşum ısısı.
            CI (engines.yml) her platformda paketlemeden sonra bunu çalıştırır.
Kaynak değerler, aynı geometride bu paketin linux-64 kurulumuyla ölçüldü (2026-12-11);
PM7 su ΔHf deneysel −57.8 kcal/mol ile de uyumludur.
"""
import os
import re
import subprocess
import tempfile
import time

from .paths import bin_path, child_env

WATER = [('O', 0.0, 0.0, 0.1173), ('H', 0.0, 0.7572, -0.4692), ('H', 0.0, -0.7572, -0.4692)]
REF = {
    'hf_sto3g': -74.963023138,   # Eh
    'gfn2': -5.070370765,        # Eh
    'pm7_hof': -57.79007,        # kcal/mol
}
TOL = {'hf_sto3g': 1e-6, 'gfn2': 1e-6, 'pm7_hof': 0.01}


def _water_str():
    return '; '.join(f'{e} {x} {y} {z}' for e, x, y, z in WATER)


def t_hf():
    from pyscf import gto, scf
    m = gto.M(atom=_water_str(), basis='sto-3g', verbose=0)
    return float(scf.RHF(m).kernel()), REF['hf_sto3g'], TOL['hf_sto3g']


def t_gfn2_tblite():
    import numpy as np
    from tblite.interface import Calculator
    from .units import ANG_BOHR
    num = np.array([8, 1, 1])
    xyz = np.array([[x, y, z] for _, x, y, z in WATER]) * ANG_BOHR
    c = Calculator('GFN2-xTB', num, xyz)
    c.set('verbosity', 0)
    return float(c.singlepoint().get('energy')), REF['gfn2'], TOL['gfn2']


def _run(cmd, cwd, timeout=120):
    return subprocess.run(cmd, cwd=cwd, env=child_env(1), capture_output=True, encoding='utf-8', errors='replace', timeout=timeout, check=False)


def t_gfn2_xtb():
    exe = bin_path('xtb')
    if not exe:
        raise RuntimeError('xtb ikilisi yok')
    with tempfile.TemporaryDirectory() as d:
        with open(os.path.join(d, 'mol.xyz'), 'w', encoding='utf-8') as f:
            f.write(f'{len(WATER)}\n\n' + '\n'.join(f'{e} {x} {y} {z}' for e, x, y, z in WATER) + '\n')
        # Enerji ekran çıktısından (12 basamak) okunur: bazı Windows yapıları ayrıntılı çıktı dosyası yazmaz
        r = _run([exe, 'mol.xyz', '--gfn', '2', '--grad'], d)
        m = re.findall(r'TOTAL ENERGY\s+(-?\d+\.\d+)\s+Eh', r.stdout or '')
        if not m:
            files = ', '.join(sorted(os.listdir(d)))
            raise RuntimeError(f'xtb çıktısı okunamadı (çıkış {r.returncode}; dosyalar: {files}): {(r.stdout or "")[-300:]} {(r.stderr or "")[-300:]}')
        e = float(m[-1])
        if not os.path.isfile(os.path.join(d, 'gradient')):
            raise RuntimeError(f'xtb gradyan dosyası yazmadı (dosyalar: {", ".join(sorted(os.listdir(d)))})')
    return e, REF['gfn2'], TOL['gfn2']


def t_pm7():
    exe = bin_path('mopac')
    if not exe:
        raise RuntimeError('mopac ikilisi yok')
    with tempfile.TemporaryDirectory() as d:
        body = 'PM7 1SCF\nsu\n\n' + '\n'.join(f'{e} {x} 0 {y} 0 {z} 0' for e, x, y, z in WATER) + '\n'
        with open(os.path.join(d, 'w.mop'), 'w', encoding='utf-8') as f:
            f.write(body)
        _run([exe, 'w.mop'], d)
        try:
            with open(os.path.join(d, 'w.out'), encoding='utf-8', errors='replace') as f:
                txt = f.read()
        except OSError as err:
            raise RuntimeError('mopac çıktısı yok') from err
        m = re.search(r'FINAL HEAT OF FORMATION\s*=\s*(-?\d+\.\d+)\s*KCAL/MOL', txt)
        if not m:
            raise RuntimeError('oluşum ısısı bulunamadı')
    return float(m.group(1)), REF['pm7_hof'], TOL['pm7_hof']


QUICK = [('hf_sto3g', t_hf)]
FULL = QUICK + [('gfn2_tblite', t_gfn2_tblite), ('gfn2_xtb', t_gfn2_xtb), ('pm7_hof', t_pm7)]


def run(full=False):
    out = []
    for name, fn in (FULL if full else QUICK):
        t0 = time.time()
        rec = {'name': name}
        try:
            val, ref, tol = fn()
            rec.update(value=val, ref=ref, tol=tol, ok=abs(val - ref) <= tol)
        except Exception as e:  # noqa: BLE001 — her alt sınama kendi hatasını raporlar
            rec.update(ok=False, error=f'{type(e).__name__}: {e}')
        rec['ms'] = int((time.time() - t0) * 1000)
        out.append(rec)
    return {'ok': all(r['ok'] for r in out), 'tests': out}
