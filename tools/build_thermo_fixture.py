"""tests/fixtures/qm/thermo_fixture.json üretici: Python ve JS termokimya/titreşim uygulamalarını eşitler.

Çalıştırma (motor paketinin Python'uyla):
    <motor>/bin/python -I tools/build_thermo_fixture.py

Gerçek hesaplar (HF/STO-3G ve GFN2; iyileştirme + frekans) sürücüyle çalıştırılır; Hessian, dipol
türevleri ve geometri dosyaya yazılır. Beklenen sonuçlar aynı girdilerden props/vib.py ve
props/thermo.py ile hesaplanır. tests/unit/thermo.test.js js/thermo.js'i bu değerlerle,
engines/tests/test_f3_freq.py ise Python kodunu yine bu değerlerle sınar (ikisi birlikte JS = Python).
"""
import json
import os
import subprocess
import sys
import tempfile

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DRIVER = os.path.join(ROOT, 'engines', 'driver', 'run.py')
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'qm', 'thermo_fixture.json')
sys.path.insert(0, os.path.join(ROOT, 'engines', 'driver'))

from molview_qm.props import masses as mass_mod  # noqa: E402
from molview_qm.props.thermo import thermo  # noqa: E402
from molview_qm.props.vib import harmonic, ir_intensities  # noqa: E402

HF = {'method': 'hf', 'basis': 'sto-3g', 'df': False, 'scf': {'conv': 'verytight'}}
GFN2 = {'method': 'gfn2'}

CASES = [
    ('water', HF, True, [['O', 0, 0, 0.1173], ['H', 0, 0.7572, -0.4692], ['H', 0, -0.7572, -0.4692]], 1,
     [{}, {'1': 2, '2': 2}, {'1': 2}, {'0': 18}]),
    ('formaldehyde', HF, True, [['C', 0, 0, -0.5297], ['O', 0, 0, 0.6747], ['H', 0, 0.9365, -1.1189], ['H', 0, -0.9365, -1.1189]], 1,
     [{}, {'0': 13}]),
    ('co2', HF, True, [['C', 0, 0, 0], ['O', 0, 0, 1.16], ['O', 0, 0, -1.16]], 1, [{}, {'1': 18}]),
    # Düzlemsel NH3: tam olarak bir sanal mod (şemsiye) — termokimyada dışarıda bırakılır
    ('nh3_planar', HF, False, [['N', 0, 0, 0], ['H', 1.0, 0, 0], ['H', -0.5, 0.8660254, 0], ['H', -0.5, -0.8660254, 0]], 1, [{}]),
    # Etan (GFN2, sayısal Hessian): düşük frekanslı burulma yarı-RRHO'yu sınar
    ('ethane', GFN2, True, [['C', 0, 0, 0.765], ['C', 0, 0, -0.765], ['H', 1.018, 0, 1.16], ['H', -0.509, 0.8816, 1.16],
                            ['H', -0.509, -0.8816, 1.16], ['H', -1.018, 0, -1.16], ['H', 0.509, -0.8816, -1.16],
                            ['H', 0.509, 0.8816, -1.16]], 1, [{}, {'2': 2, '3': 2, '4': 2}]),
    # Üçlü O2 (doğrusal, çokluk 3)
    ('o2_triplet', GFN2, True, [['O', 0, 0, 0.6], ['O', 0, 0, -0.6]], 3, [{}]),
    ('argon', GFN2, False, [['Ar', 0, 0, 0]], 1, [{}]),
]

THERMO_OPTS = [
    {'temperature': 298.15, 'pressure_atm': 1.0},
    {'temperature': 350.0, 'pressure_atm': 2.0, 'qrrho': True},
    {'temperature': 150.0, 'pressure_atm': 1.0, 'qrrho': True, 'qrrho_enthalpy': True, 'freq0': 500.0,
     'freq_scale': 0.95, 'zpe_scale': 0.97, 'sym_number': 1},
    {'temperature': 1000.0, 'pressure_atm': 0.1, 'qrrho': True, 'bav': 2e-44, 'sym_number': 6},
]


def run(atoms, level, mult, opt):
    d = tempfile.mkdtemp(prefix='mvfix-')
    steps = ([{'type': 'opt', 'level': level, 'options': {'convergence': 'tight'}}] if opt else []) + \
        [{'type': 'freq', 'level': '@prev' if opt else level}]
    job = {'schema': 1, 'molecule': {'atoms': atoms, 'charge': 0, 'mult': mult, 'units': 'angstrom'},
           'steps': steps, 'resources': {'threads': 2, 'memMB': 2000}}
    with open(os.path.join(d, 'job.json'), 'w', encoding='utf-8') as f:
        json.dump(job, f)
    r = subprocess.run([sys.executable, '-I', DRIVER, os.path.join(d, 'job.json')], capture_output=True,
                       encoding='utf-8', errors='replace', check=False)
    if r.returncode != 0:
        raise SystemExit(f'Hesap başarısız: {r.stderr[-2000:]}')
    with open(os.path.join(d, 'result.json'), encoding='utf-8') as f:
        res = json.load(f)
    st = res['steps'][-1]
    with open(os.path.join(d, 'modes.json'), encoding='utf-8') as f:
        modes = json.load(f)
    h = np.load(os.path.join(d, 'hessian.npy'))
    apt_p = os.path.join(d, 'apt.npy')
    apt = np.load(apt_p) if os.path.exists(apt_p) else None
    return st, modes, h, apt


def arr(a):
    a = np.asarray(a, dtype=float)
    return {'shape': list(a.shape), 'data': a.ravel().tolist()}


def expected(symbols, coords, mult, e0, h, apt, isotopes):
    m = mass_mod.masses(symbols, isotopes)
    vib = harmonic(coords, h, m)
    ir = ir_intensities(vib['norm_mode'], apt) if apt is not None and len(vib['freqs_cm']) else None
    th = []
    for o in THERMO_OPTS:
        opts = dict(o)
        opts.setdefault('sym_number', 2)
        out = thermo(e0, vib['freqs_cm'], m, coords, mult=mult, **opts)
        th.append({'opts': dict(opts, mult=mult), 'out': out})
    rot = [float(v) if np.isfinite(v) else None for v in vib['rot_const_ghz']]
    return {
        'isotopes': isotopes, 'masses': m,
        'harmonic': {'freqs': vib['freqs_cm'].tolist(), 'reduced_mass': vib['reduced_mass_amu'].tolist(),
                     'force_const': vib['force_const_mdyn'].tolist(), 'rotor': vib['rotor'], 'rot_const_ghz': rot,
                     'n_imag': vib['n_imag'], 'modes': vib['modes'].reshape(len(vib['freqs_cm']), 3 * len(symbols)).tolist(),
                     'ir': ir.tolist() if ir is not None else None},
        'thermo': th,
    }


def main():
    cases = []
    for name, level, opt, atoms, mult, iso_list in CASES:
        st, modes, h, apt = run(atoms, level, mult, opt)
        symbols = modes['symbols']
        coords = modes['coords']
        e0 = st['thermo']['E0']
        case = {'name': name, 'level': level, 'symbols': symbols, 'coords': coords, 'mult': mult, 'e0': e0,
                'hessian': arr(h), 'apt': arr(apt) if apt is not None else None,
                'driver': {'freqs_cm': st['freqs_cm'], 'ir_kmmol': st['ir_kmmol']},
                'variants': [expected(symbols, coords, mult, e0, h, apt, iso) for iso in iso_list]}
        cases.append(case)
        print(f'{name}: {len(st["freqs_cm"])} mod')
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump({'schema': 1, 'generated_by': 'tools/build_thermo_fixture.py', 'cases': cases}, f, separators=(',', ':'))
    print(f'→ {OUT} ({os.path.getsize(OUT) // 1024} KB)')


if __name__ == '__main__':
    main()
